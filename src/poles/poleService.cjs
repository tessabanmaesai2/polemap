const crypto = require('crypto');
const { POLES_FILE } = require('../config.cjs');
const { getThaiNow, readJson, writeJsonAtomic } = require('../utils/core.cjs');
const { getUserDisplayNameMap, resolveDisplayName } = require('../users/userService.cjs');
const { safeDeleteUpload, saveBase64Image } = require('./uploadService.cjs');

function normalizePoleStatus(status) {
  const s = String(status || '').trim();
  if (!s) return 'ใช้งานได้';
  if (s === 'เสื่อมสภาพ') return 'ซ่อมไม่ได้';
  return s;
}

const MAINTENANCE_ACTIONS = {
  report_repair: { action: 'report_repair', label: 'แจ้งซ่อม', status: 'ชำรุด' },
  repair_done: { action: 'repair_done', label: 'ซ่อมเสร็จแล้ว', status: 'ใช้งานได้' },
  replace_new: { action: 'replace_new', label: 'เปลี่ยนใหม่', status: 'ใช้งานได้' },
  degraded: { action: 'degraded', label: 'ซ่อมไม่ได้ (เสื่อมสภาพ)', status: 'ซ่อมไม่ได้' },
  mark_missing: { action: 'mark_missing', label: 'สูญหาย', status: 'สูญหาย' }
};

function mapStatusToActionKey(status) {
  const s = normalizePoleStatus(status);
  if (s === 'ชำรุด') return 'report_repair';
  if (s === 'ซ่อมไม่ได้') return 'degraded';
  if (s === 'สูญหาย') return 'mark_missing';
  return 'repair_done';
}

function normalizeCustomThaiTimestamp(raw) {
  if (!raw || typeof raw !== 'string') return '';
  const s = raw.trim();
  if (!s) return '';
  // Accept explicit DD/MM/YYYY HH:mm[:ss]
  const mThai = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (mThai) {
    const dd = String(parseInt(mThai[1], 10)).padStart(2, '0');
    const mm = String(parseInt(mThai[2], 10)).padStart(2, '0');
    let yyyy = parseInt(mThai[3], 10);
    if (yyyy > 0 && yyyy < 2400) yyyy += 543;
    const hh = String(parseInt(mThai[4] || '0', 10)).padStart(2, '0');
    const mi = String(parseInt(mThai[5] || '0', 10)).padStart(2, '0');
    const ss = String(parseInt(mThai[6] || '0', 10)).padStart(2, '0');
    return `${dd}/${mm}/${yyyy} ${hh}:${mi}:${ss}`;
  }
  // Accept HTML datetime-local (YYYY-MM-DDTHH:mm[:ss])
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/);
  if (mIso) {
    let yyyy = parseInt(mIso[1], 10);
    if (yyyy > 0 && yyyy < 2400) yyyy += 543;
    return `${mIso[3]}/${mIso[2]}/${yyyy} ${mIso[4]}:${mIso[5]}:${mIso[6] || '00'}`;
  }
  return '';
}

function summarizeMaintenanceLogs(rawLogs, nameMap) {
  const logs = Array.isArray(rawLogs) ? rawLogs : [];
  const summary = {
    repair_report_count: 0,
    repair_done_count: 0,
    replace_count: 0,
    degraded_count: 0,
    missing_count: 0,
    total_count: logs.length,
    last_repair_reported_at: '',
    last_repair_reported_by: '',
    last_repair_done_at: '',
    last_repair_done_by: '',
    last_replaced_at: '',
    last_replaced_by: '',
    last_degraded_at: '',
    last_degraded_by: '',
    last_missing_at: '',
    last_missing_by: '',
    last_event_action: '',
    last_event_label: '',
    last_event_at: '',
    last_event_by: ''
  };

  const publicLogs = logs.map((entry, idx) => {
    const def = MAINTENANCE_ACTIONS[entry.action] || null;
    const actorName = entry.actor
      ? resolveDisplayName(entry.actor, nameMap)
      : (entry.actor_name || 'เจ้าหน้าที่');
    const rawLabel = entry.action_label || (def ? def.label : String(entry.action || 'อัปเดตสถานะ'));
    const label = (entry.action === 'degraded' && rawLabel === 'เสื่อมสภาพ')
      ? MAINTENANCE_ACTIONS.degraded.label
      : rawLabel;
    const ts = entry.timestamp || entry.recorded_at || '';

    if (idx === 0) {
      summary.last_event_action = entry.action || '';
      summary.last_event_label = label;
      summary.last_event_at = ts;
      summary.last_event_by = actorName;
    }

    if (entry.action === 'report_repair') {
      summary.repair_report_count++;
      if (!summary.last_repair_reported_at) {
        summary.last_repair_reported_at = ts;
        summary.last_repair_reported_by = actorName;
      }
    } else if (entry.action === 'repair_done') {
      summary.repair_done_count++;
      if (!summary.last_repair_done_at) {
        summary.last_repair_done_at = ts;
        summary.last_repair_done_by = actorName;
      }
    } else if (entry.action === 'replace_new') {
      summary.replace_count++;
      if (!summary.last_replaced_at) {
        summary.last_replaced_at = ts;
        summary.last_replaced_by = actorName;
      }
    } else if (entry.action === 'degraded') {
      summary.degraded_count++;
      if (!summary.last_degraded_at) {
        summary.last_degraded_at = ts;
        summary.last_degraded_by = actorName;
      }
    } else if (entry.action === 'mark_missing') {
      summary.missing_count++;
      if (!summary.last_missing_at) {
        summary.last_missing_at = ts;
        summary.last_missing_by = actorName;
      }
    }

    // Public-safe log entry: NEVER expose raw login username (actor)
    return {
      id: entry.id || '',
      action: entry.action || '',
      action_label: label,
      prev_status: entry.prev_status ? normalizePoleStatus(entry.prev_status) : '',
      new_status: entry.new_status ? normalizePoleStatus(entry.new_status) : '',
      note: entry.note || '',
      actor_name: actorName,
      timestamp: ts,
      recorded_at: entry.recorded_at || ts
    };
  });

  return { publicLogs, summary };
}

function enrichPoleDisplayNames(pole, nameMap) {
  const { publicLogs, summary } = summarizeMaintenanceLogs(pole.maintenance_logs, nameMap);
  return {
    ...pole,
    status: normalizePoleStatus(pole.status),
    created_by_name: pole.created_by ? resolveDisplayName(pole.created_by, nameMap) : '',
    updated_by_name: pole.updated_by ? resolveDisplayName(pole.updated_by, nameMap) : '',
    maintenance_logs: publicLogs,
    maintenance_summary: summary
  };
}

function handleGetPoles(req, res) {
  const poles = readJson(POLES_FILE, []);
  const nameMap = getUserDisplayNameMap();
  const enriched = poles.map(p => enrichPoleDisplayNames(p, nameMap));
  res.json({ success: true, count: enriched.length, data: enriched });
}

function handleGetSinglePole(req, res) {
  const { id } = req.params;
  const poles = readJson(POLES_FILE, []);
  const pole = poles.find(p => p.id === id);
  if (!pole) return res.status(404).json({ success: false, error: 'ไม่พบข้อมูลจุดติดตั้ง' });
  const nameMap = getUserDisplayNameMap();
  res.json({ success: true, data: enrichPoleDisplayNames(pole, nameMap) });
}

function handleCreatePole(req, res) {
  try {
    const body = req.body || {};
    const name = body.name || body.Name;
    const coords = body.coordinates || body.Coordinates || (body.lat && body.lng ? `${body.lat},${body.lng}` : '');
    if (!name || !coords) {
      return res.status(400).json({ success: false, error: 'กรุณากรอกชื่อจุดติดตั้งและพิกัด GPS' });
    }

    let lat = parseFloat(body.lat || body.Lat);
    let lng = parseFloat(body.lng || body.Lng);
    if ((!lat || !lng) && coords) {
      const parts = String(coords).split(',');
      if (parts.length === 2) {
        lat = parseFloat(parts[0].trim());
        lng = parseFloat(parts[1].trim());
      }
    }

    let savedImagePath = '';
    const imgPayload = body.image || body.Image || body.imageBase64;
    if (imgPayload) {
      try {
        savedImagePath = saveBase64Image(imgPayload) || '';
      } catch (e) {
        return res.status(400).json({ success: false, error: e.message || 'รูปภาพไม่ถูกต้อง' });
      }
    }

    const actor = req.user || body.created_by || body.user || body.updated_by || 'admin';
    const thaiNow = getThaiNow();

    let locType = body.location_type || 'เสาไฟ';
    if (locType === 'เสา (Pole)' || locType === 'เสาเทศบาล') locType = 'เสาไฟ';

    const poles = readJson(POLES_FILE, []);
    const newPole = {
      id: body.id || body.ID || crypto.randomUUID(),
      pole_code: body.pole_code || ('MS-' + String(poles.length + 1).padStart(3, '0')),
      community: String(body.community || body.Community || 'ไม่ระบุชุมชน').trim(),
      name: String(name).trim(),
      device_type: body.device_type || 'ลำโพง',
      location_type: locType,
      note: String(body.note || body.Note || '').trim(),
      status: normalizePoleStatus(body.status || body.Status || 'ใช้งานได้'),
      lat: lat || 0,
      lng: lng || 0,
      coordinates: String(coords || `${lat},${lng}`).trim(),
      image: savedImagePath,
      image_url: savedImagePath ? (`/polemap/${savedImagePath}`) : '',
      created_at: thaiNow,
      created_by: String(actor).trim(),
      updated_at: '',
      updated_by: ''
    };

    poles.unshift(newPole);
    writeJsonAtomic(POLES_FILE, poles);
    const nameMap = getUserDisplayNameMap();
    const enrichedNew = enrichPoleDisplayNames(newPole, nameMap);

    res.json({
      success: true,
      message: 'เพิ่มจุดติดตั้งสำเร็จ',
      id: enrichedNew.id,
      image: enrichedNew.image_url,
      created_at: enrichedNew.created_at,
      created_by: enrichedNew.created_by,
      created_by_name: enrichedNew.created_by_name,
      updatedAt: enrichedNew.created_at,
      updatedBy: enrichedNew.created_by_name,
      data: enrichedNew
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function handleUpdatePole(req, res) {
  try {
    const { id } = req.params;
    const body = req.body || {};

    const poles = readJson(POLES_FILE, []);
    const index = poles.findIndex(p => p.id === id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: 'ไม่พบจุดติดตั้งที่ต้องการแก้ไข' });
    }

    const existing = poles[index];
    let newImagePath = existing.image;

    const imgPayload = body.image !== undefined ? body.image : (body.imageBase64 !== undefined ? body.imageBase64 : body.Image);
    if (imgPayload && typeof imgPayload === 'string' && !imgPayload.startsWith('uploads/') && !imgPayload.startsWith('/polemap/uploads/') && !imgPayload.startsWith('http')) {
      try {
        const saved = saveBase64Image(imgPayload);
        if (saved) {
          if (existing.image && existing.image !== saved) {
            safeDeleteUpload(existing.image);
          }
          newImagePath = saved;
        }
      } catch (e) {
        return res.status(400).json({ success: false, error: e.message || 'อัปโหลดภาพไม่สำเร็จ' });
      }
    } else if ((imgPayload === '' || body.removeImage === true) && existing.image && (body.removeImage === true || body.Image === '' || body.image === '')) {
      safeDeleteUpload(existing.image);
      newImagePath = '';
    }

    const coords = body.coordinates !== undefined ? String(body.coordinates).trim() : (body.Coordinates !== undefined ? String(body.Coordinates).trim() : existing.coordinates);
    let lat = existing.lat;
    let lng = existing.lng;
    if (coords) {
      const parts = coords.split(',');
      if (parts.length === 2) {
        lat = parseFloat(parts[0].trim());
        lng = parseFloat(parts[1].trim());
      }
    }

    const editor = req.user || body.updated_by || body.user || 'admin';
    const thaiNow = getThaiNow();

    let locType = body.location_type !== undefined ? body.location_type : (existing.location_type || 'เสาไฟ');
    if (locType === 'เสา (Pole)' || locType === 'เสาเทศบาล') locType = 'เสาไฟ';

    const prevStatus = normalizePoleStatus(existing.status);
    const nextStatus = normalizePoleStatus(
      body.status !== undefined ? body.status : (body.Status !== undefined ? body.Status : prevStatus)
    );
    const existingLogs = Array.isArray(existing.maintenance_logs) ? existing.maintenance_logs.slice() : [];

    // Automatically log status transitions done through the Edit form so no history is lost
    if (nextStatus && nextStatus !== prevStatus) {
      const mappedKey = mapStatusToActionKey(nextStatus);
      const actionDef = MAINTENANCE_ACTIONS[mappedKey];
      existingLogs.unshift({
        id: crypto.randomUUID(),
        action: actionDef.action,
        action_label: actionDef.label,
        prev_status: prevStatus,
        new_status: nextStatus,
        note: String(body.note !== undefined ? body.note : (body.Note !== undefined ? body.Note : '')).trim() || 'เปลี่ยนสถานะจากหน้าแก้ไขข้อมูล',
        actor: String(editor).trim(),
        timestamp: thaiNow,
        recorded_at: thaiNow
      });
    }

    const updatedPole = {
      ...existing,
      community: body.community !== undefined ? String(body.community).trim() : (body.Community !== undefined ? String(body.Community).trim() : existing.community),
      name: body.name !== undefined ? String(body.name).trim() : (body.Name !== undefined ? String(body.Name).trim() : existing.name),
      device_type: body.device_type !== undefined ? body.device_type : (existing.device_type || 'ลำโพง'),
      location_type: locType,
      note: body.note !== undefined ? String(body.note).trim() : (body.Note !== undefined ? String(body.Note).trim() : existing.note),
      status: nextStatus,
      lat,
      lng,
      coordinates: coords,
      image: newImagePath,
      image_url: newImagePath ? (`/polemap/${newImagePath}`) : '',
      created_at: existing.created_at || existing.updated_at || thaiNow,
      created_by: existing.created_by || existing.updated_by || 'admin',
      updated_at: thaiNow,
      updated_by: String(editor).trim(),
      maintenance_logs: existingLogs
    };

    poles[index] = updatedPole;
    writeJsonAtomic(POLES_FILE, poles);
    const nameMap = getUserDisplayNameMap();
    const enrichedUpdated = enrichPoleDisplayNames(updatedPole, nameMap);

    res.json({
      success: true,
      message: 'บันทึกการแก้ไขสำเร็จ',
      id: enrichedUpdated.id,
      image: enrichedUpdated.image_url,
      updated_at: enrichedUpdated.updated_at,
      updated_by: enrichedUpdated.updated_by,
      updated_by_name: enrichedUpdated.updated_by_name,
      created_by_name: enrichedUpdated.created_by_name,
      updatedAt: enrichedUpdated.updated_at,
      updatedBy: enrichedUpdated.updated_by_name,
      data: enrichedUpdated
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function handleDeletePole(req, res) {
  try {
    const { id } = req.params;
    const poles = readJson(POLES_FILE, []);
    const index = poles.findIndex(p => p.id === id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: 'ไม่พบจุดติดตั้งที่ต้องการลบ' });
    }

    const [removed] = poles.splice(index, 1);
    if (removed.image) {
      safeDeleteUpload(removed.image);
    }

    writeJsonAtomic(POLES_FILE, poles);
    res.json({ success: true, msg: 'ลบจุดติดตั้งและไฟล์ภาพเรียบร้อยแล้ว', message: 'ลบจุดติดตั้งและไฟล์ภาพเรียบร้อยแล้ว' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function handleMaintenanceAction(req, res) {
  try {
    const { id } = req.params;
    const body = req.body || {};
    const actionKey = String(body.action || '').trim();
    const actionDef = MAINTENANCE_ACTIONS[actionKey];
    if (!actionDef) {
      return res.status(400).json({ success: false, error: 'ประเภทการดำเนินการซ่อมบำรุงไม่ถูกต้อง' });
    }

    const poles = readJson(POLES_FILE, []);
    const index = poles.findIndex(p => p.id === id);
    if (index === -1) {
      return res.status(404).json({ success: false, error: 'ไม่พบจุดติดตั้งที่ต้องการบันทึกประวัติ' });
    }

    const existing = poles[index];
    const actor = String(req.user || 'admin').trim();
    const recordedNow = getThaiNow();
    const eventTimestamp = normalizeCustomThaiTimestamp(body.timestamp || body.event_time) || recordedNow;
    const noteText = String(body.note || '').trim().slice(0, 500);

    const logEntry = {
      id: crypto.randomUUID(),
      action: actionDef.action,
      action_label: actionDef.label,
      prev_status: normalizePoleStatus(existing.status),
      new_status: actionDef.status,
      note: noteText,
      actor,
      timestamp: eventTimestamp,
      recorded_at: recordedNow
    };

    const nextLogs = Array.isArray(existing.maintenance_logs) ? existing.maintenance_logs.slice() : [];
    nextLogs.unshift(logEntry);

    const updatedPole = {
      ...existing,
      status: actionDef.status,
      updated_at: recordedNow,
      updated_by: actor,
      maintenance_logs: nextLogs
    };

    poles[index] = updatedPole;
    writeJsonAtomic(POLES_FILE, poles);

    const nameMap = getUserDisplayNameMap();
    const enriched = enrichPoleDisplayNames(updatedPole, nameMap);

    res.json({
      success: true,
      message: `บันทึก "${actionDef.label}" เรียบร้อยแล้ว (สถานะ: ${actionDef.status})`,
      log: enriched.maintenance_logs[0],
      data: enriched
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
}

function handleSummary(req, res) {
  const poles = readJson(POLES_FILE, []);
  const byStatus = { 'ใช้งานได้': 0, 'ชำรุด': 0, 'ซ่อมไม่ได้': 0, 'สูญหาย': 0 };
  const byType = {};
  const byLocation = {};
  const byCommunity = {};

  poles.forEach(p => {
    const s = normalizePoleStatus(p.status);
    byStatus[s] = (byStatus[s] || 0) + 1;

    const t = p.device_type || 'ลำโพง';
    byType[t] = (byType[t] || 0) + 1;

    const loc = p.location_type || 'เสาไฟ';
    byLocation[loc] = (byLocation[loc] || 0) + 1;

    const c = p.community || 'ไม่ระบุชุมชน';
    byCommunity[c] = (byCommunity[c] || 0) + 1;
  });

  res.json({
    success: true,
    total: poles.length,
    byStatus,
    byType,
    byLocation,
    byCommunity,
    generated_at: getThaiNow(),
    msg: `สรุปข้อมูลทั้งสิ้น ${poles.length} จุดติดตั้ง (ณ ${getThaiNow()})`
  });
}

module.exports = {
  normalizePoleStatus,
  MAINTENANCE_ACTIONS,
  summarizeMaintenanceLogs,
  handleGetPoles,
  handleGetSinglePole,
  handleCreatePole,
  handleUpdatePole,
  handleDeletePole,
  handleMaintenanceAction,
  handleSummary
};
