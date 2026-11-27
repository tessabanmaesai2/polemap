/**
 * ------------------------------------------------------------------
 * POLE MAP — Executive Excel (.xlsx) Report Service (ExcelJS)
 * Official Thai Municipal Styling (TH Sarabun New, Navy Banner,
 * Full Borders, Zebra Rows, Color-Coded Status Pills, Natural
 * Community -> Pole Code Sorting, Real =SUM() Formulas, Frozen
 * Headers, AutoFilter, and Print-Ready A4 Landscape Setup).
 * ------------------------------------------------------------------
 */
const ExcelJS = require('exceljs');
const { POLES_FILE } = require('../config.cjs');
const { getThaiNow, parseThaiTimestamp, readJson } = require('../utils/core.cjs');
const { getUserDisplayNameMap, resolveDisplayName } = require('../users/userService.cjs');
const { normalizePoleStatus, MAINTENANCE_ACTIONS, summarizeMaintenanceLogs } = require('./poleService.cjs');

const OFFICIAL_COMMUNITIES = [
  'แม่สาย หมู่ 1', 'ดอยเวา หมู่ 2', 'เวียงพาน หมู่ 3',
  'ป่ายางผาแตก หมู่ 10', 'เหมืองแดง หมู่ 2', 'ป่ายางชุม หมู่ 6',
  'เกาะทราย หมู่ 7', 'ป่ายาง หมู่ 8', 'ไม้ลุงขน หมู่ 10',
  'ดอยงาม หมู่ 2'
];

const THAI_MONTH_NAMES = [
  'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'
];

const REPORT_TYPE_META = {
  master: {
    label: 'รายงานทะเบียนจุดติดตั้งอุปกรณ์ทั้งหมด',
    filePrefix: 'POLE_MAP_Master'
  },
  repair_queue: {
    label: 'รายงานแจ้งซ่อม / รอซ่อมบำรุง',
    filePrefix: 'POLE_MAP_RepairQueue'
  },
  maintenance_history: {
    label: 'รายงานประวัติการซ่อมบำรุง เปลี่ยนใหม่ และปรับสถานะ',
    filePrefix: 'POLE_MAP_MaintenanceLog'
  },
  degraded_missing: {
    label: 'รายงานอุปกรณ์ซ่อมไม่ได้ (พัง/เสื่อมสภาพ) และสูญหาย',
    filePrefix: 'POLE_MAP_UnrepairableMissing'
  },
  executive_kpi: {
    label: 'รายงานสรุปผู้บริหารและสถิติ KPI รายชุมชน',
    filePrefix: 'POLE_MAP_ExecutiveKPI'
  },
  custom: {
    label: 'รายงานกำหนดเองตามตัวกรอง',
    filePrefix: 'POLE_MAP_Custom'
  }
};

const COLUMN_DEFS = [
  { key: 'pole_code', header: 'รหัสเสา', minW: 11, maxW: 15, align: 'center' },
  { key: 'community', header: 'ชุมชน', minW: 18, maxW: 25, align: 'left' },
  { key: 'name', header: 'ชื่อจุดติดตั้ง / เป้าหมาย', minW: 22, maxW: 36, align: 'left' },
  { key: 'device_type', header: 'ประเภทอุปกรณ์', minW: 15, maxW: 22, align: 'center' },
  { key: 'location_type', header: 'ตำแหน่งติดตั้ง', minW: 15, maxW: 22, align: 'center' },
  { key: 'status', header: 'สถานะปัจจุบัน', minW: 14, maxW: 16, align: 'center', isStatus: true },
  { key: 'coordinates', header: 'พิกัด GPS', minW: 22, maxW: 28, align: 'center' },
  { key: 'note', header: 'หมายเหตุ / จุดสังเกต', minW: 20, maxW: 38, align: 'left' },
  { key: 'photo_status', header: 'รูปภาพประกอบ', minW: 14, maxW: 18, align: 'center' },
  { key: 'repair_counts', header: 'ประวัติซ่อม (แจ้ง/เสร็จ/เปลี่ยน)', minW: 20, maxW: 28, align: 'center' },
  { key: 'last_repair_reported', header: 'แจ้งซ่อมล่าสุด (วัน-เวลา / ผู้แจ้ง)', minW: 24, maxW: 32, align: 'left' },
  { key: 'last_repair_done', header: 'ซ่อมเสร็จล่าสุด (วัน-เวลา / ผู้บันทึก)', minW: 24, maxW: 32, align: 'left' },
  { key: 'last_replaced', header: 'เปลี่ยนใหม่ล่าสุด (วัน-เวลา / ผู้บันทึก)', minW: 24, maxW: 32, align: 'left' },
  { key: 'created_info', header: 'ผู้สำรวจครั้งแรก', minW: 15, maxW: 22, align: 'center' },
  { key: 'created_at', header: 'วันที่สำรวจ (พ.ศ.)', minW: 18, maxW: 22, align: 'center' },
  { key: 'updated_info', header: 'ผู้แก้ไขล่าสุด', minW: 15, maxW: 22, align: 'center' },
  { key: 'updated_at', header: 'วันที่แก้ไขล่าสุด (พ.ศ.)', minW: 18, maxW: 22, align: 'center' }
];

const ALLOWED_COLUMN_KEYS = new Set(COLUMN_DEFS.map(c => c.key));
const DEFAULT_COLUMN_KEYS = [
  'pole_code', 'community', 'name', 'device_type', 'location_type',
  'status', 'coordinates', 'note', 'photo_status', 'created_info', 'created_at'
];

// Official Thai Government Font & Municipal Palette
const FONT_NAME = 'TH Sarabun New';
const COLOR_NAVY = 'FF0B3B8C';
const COLOR_BLUE_SUB = 'FF1E3A8A';
const COLOR_SKY_BG = 'FFEBF3FF';
const COLOR_SECTION_BG = 'FFDCEAFE';
const COLOR_TOTAL_BG = 'FFE0ECFF';
const COLOR_ZEBRA = 'FFF8FAFC';
const COLOR_WHITE = 'FFFFFFFF';
const COLOR_BORDER = 'FFCBD5E1';
const COLOR_BORDER_DARK = 'FF0B3B8C';
const COLOR_TEXT = 'FF0F172A';
const COLOR_MUTED = 'FF475569';

const THIN_BORDER = {
  top: { style: 'thin', color: { argb: COLOR_BORDER } },
  left: { style: 'thin', color: { argb: COLOR_BORDER } },
  bottom: { style: 'thin', color: { argb: COLOR_BORDER } },
  right: { style: 'thin', color: { argb: COLOR_BORDER } }
};

const HEADER_BORDER = {
  top: { style: 'medium', color: { argb: COLOR_BORDER_DARK } },
  left: { style: 'thin', color: { argb: 'FF3B66B3' } },
  bottom: { style: 'medium', color: { argb: COLOR_BORDER_DARK } },
  right: { style: 'thin', color: { argb: 'FF3B66B3' } }
};

const TOTAL_BORDER = {
  top: { style: 'thin', color: { argb: COLOR_BORDER_DARK } },
  left: { style: 'thin', color: { argb: COLOR_BORDER } },
  bottom: { style: 'double', color: { argb: COLOR_BORDER_DARK } },
  right: { style: 'thin', color: { argb: COLOR_BORDER } }
};

const STATUS_STYLE_MAP = {
  'ใช้งานได้': { fill: 'FFDCFCE7', font: 'FF15803D' },
  'ชำรุด': { fill: 'FFFEF3C7', font: 'FFB45309' },
  'ซ่อมไม่ได้': { fill: 'FFFEE2E2', font: 'FF991B1B' },
  'สูญหาย': { fill: 'FFE2E8F0', font: 'FF475569' }
};

const ACTION_STYLE_MAP = {
  'แจ้งซ่อม': { fill: 'FFFEF3C7', font: 'FFB45309' },
  'ซ่อมเสร็จแล้ว': { fill: 'FFDCFCE7', font: 'FF15803D' },
  'เปลี่ยนใหม่': { fill: 'FFDBEAFE', font: 'FF1D4ED8' },
  'ซ่อมไม่ได้ (เสื่อมสภาพ)': { fill: 'FFFEE2E2', font: 'FF991B1B' },
  'เสื่อมสภาพ': { fill: 'FFFEE2E2', font: 'FF991B1B' },
  'สูญหาย': { fill: 'FFE2E8F0', font: 'FF475569' }
};

function sanitizeExcelCell(val) {
  if (val === null || val === undefined) return '';
  if (typeof val === 'number' || typeof val === 'boolean') return val;
  const s = String(val).replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  if (/^[=+\-@\t]/.test(s) && !/^-?\d+(\.\d+)?(\s*,\s*-?\d+(\.\d+)?)?$/.test(s)) {
    return "'" + s;
  }
  return s;
}

function normalizeLocationType(loc) {
  if (!loc || loc === 'เสา (Pole)' || loc === 'เสาเทศบาล') return 'เสาไฟ';
  return String(loc).trim();
}

function normalizeDeviceType(dev) {
  return dev ? String(dev).trim() : 'ลำโพง';
}

function normalizeStatus(st) {
  return normalizePoleStatus(st);
}

function normalizeCommunity(comm) {
  return comm ? String(comm).trim() : 'ไม่ระบุชุมชน';
}

function extractPoleCodeNum(code) {
  const m = String(code || '').match(/(\d+)/);
  return m ? parseInt(m[1], 10) : 999999;
}

function compareNaturalThai(a, b) {
  return String(a || '').localeCompare(String(b || ''), 'th', { numeric: true, sensitivity: 'base' });
}

function getCommunityRank(comm) {
  const idx = OFFICIAL_COMMUNITIES.indexOf(comm);
  return idx === -1 ? 999 : idx;
}

function getStatusSeverityRank(st) {
  const s = normalizeStatus(st);
  if (s === 'ซ่อมไม่ได้') return 0;
  if (s === 'ชำรุด') return 1;
  if (s === 'สูญหาย') return 2;
  return 3;
}

function sortPolesForReport(poles, sortBy) {
  const list = poles.slice();
  const mode = String(sortBy || 'community_code');

  list.sort((a, b) => {
    const cA = normalizeCommunity(a.community);
    const cB = normalizeCommunity(b.community);
    const numA = extractPoleCodeNum(a.pole_code);
    const numB = extractPoleCodeNum(b.pole_code);

    if (mode === 'pole_code') {
      if (numA !== numB) return numA - numB;
      return compareNaturalThai(a.name, b.name);
    }
    if (mode === 'status') {
      const rA = getStatusSeverityRank(normalizeStatus(a.status));
      const rB = getStatusSeverityRank(normalizeStatus(b.status));
      if (rA !== rB) return rA - rB;
      if (getCommunityRank(cA) !== getCommunityRank(cB)) return getCommunityRank(cA) - getCommunityRank(cB);
      return numA - numB;
    }
    if (mode === 'date_desc') {
      const tA = parseThaiTimestamp(a.created_at || a.updated_at || '');
      const tB = parseThaiTimestamp(b.created_at || b.updated_at || '');
      if (tA !== tB) return tB - tA;
      return numA - numB;
    }
    // Default: Official Community order -> Natural Pole Code -> Natural Name
    const rA = getCommunityRank(cA);
    const rB = getCommunityRank(cB);
    if (rA !== rB) return rA - rB;
    const cmpComm = compareNaturalThai(cA, cB);
    if (cmpComm !== 0) return cmpComm;
    if (numA !== numB) return numA - numB;
    return compareNaturalThai(a.name, b.name);
  });

  return list;
}

function parseThaiDateParts(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  let day = 0, month = 0, year = 0;

  const m1 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m1) {
    day = parseInt(m1[1], 10);
    month = parseInt(m1[2], 10);
    year = parseInt(m1[3], 10);
  } else {
    const m2 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m2) return null;
    year = parseInt(m2[1], 10);
    month = parseInt(m2[2], 10);
    day = parseInt(m2[3], 10);
  }

  if (year > 0 && year < 2400) year += 543;
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2400) return null;
  return { day, month, yearBE: year };
}

function matchesDateParts(dt, targetYear, targetMonth, targetDay) {
  if (!dt) return false;
  if (targetYear && dt.yearBE !== targetYear) return false;
  if (targetMonth && dt.month !== targetMonth) return false;
  if (targetDay && dt.day !== targetDay) return false;
  return true;
}

function getItemDates(item, dateField) {
  const c = parseThaiDateParts(item.created_at || '');
  const u = parseThaiDateParts(item.updated_at || '');
  if (dateField === 'updated') return u ? [u] : [];
  if (dateField === 'any') {
    const out = [];
    if (c) out.push(c);
    if (u) out.push(u);
    return out;
  }
  if (dateField === 'maintenance') {
    const logs = Array.isArray(item.maintenance_logs) ? item.maintenance_logs : [];
    return logs.map(l => parseThaiDateParts(l.timestamp || l.recorded_at || '')).filter(Boolean);
  }
  if (c) return [c];
  if (u) return [u];
  return [];
}

function toCleanArray(val) {
  if (!Array.isArray(val)) return [];
  return val.map(v => String(v || '').trim()).filter(Boolean);
}

function filterPolesForReport(poles, opts, nameMap) {
  const search = String(opts.search || '').trim().toLowerCase();
  const communities = toCleanArray(opts.communities);
  const deviceTypes = toCleanArray(opts.deviceTypes);
  const statuses = toCleanArray(opts.statuses).map(normalizeStatus);
  const locationTypes = toCleanArray(opts.locationTypes);
  const maintenanceActions = toCleanArray(opts.maintenanceActions);
  const selectedIds = toCleanArray(opts.selectedIds);
  const selectedIdSet = selectedIds.length > 0 ? new Set(selectedIds) : null;
  const photoFilter = String(opts.photoFilter || 'all').trim();
  const targetYear = opts.year ? parseInt(opts.year, 10) : 0;
  const targetMonth = opts.month ? parseInt(opts.month, 10) : 0;
  const targetDay = opts.day ? parseInt(opts.day, 10) : 0;
  const dateField = ['created', 'updated', 'any', 'maintenance'].includes(opts.dateField) ? opts.dateField : 'created';
  const hasDateFilter = Boolean(targetYear || targetMonth || targetDay);
  const onlyWithHistory = Boolean(opts.onlyWithHistory);

  const matched = poles.filter(pole => {
    if (selectedIdSet && !selectedIdSet.has(String(pole.id))) return false;

    const comm = normalizeCommunity(pole.community);
    const dev = normalizeDeviceType(pole.device_type);
    const st = normalizeStatus(pole.status);
    const loc = normalizeLocationType(pole.location_type);
    const hasPhoto = Boolean(pole.image || pole.image_url);
    const logs = Array.isArray(pole.maintenance_logs) ? pole.maintenance_logs : [];

    if (communities.length > 0 && !communities.includes(comm)) return false;
    if (deviceTypes.length > 0 && !deviceTypes.includes(dev)) return false;
    if (statuses.length > 0 && !statuses.includes(st)) return false;
    if (locationTypes.length > 0 && !locationTypes.includes(loc)) return false;
    if (photoFilter === 'with_photo' && !hasPhoto) return false;
    if (photoFilter === 'without_photo' && hasPhoto) return false;

    if (onlyWithHistory && logs.length === 0) return false;
    if (maintenanceActions.length > 0) {
      const hasMatchingAction = logs.some(l => maintenanceActions.includes(String(l.action || '')));
      if (!hasMatchingAction) return false;
    }

    if (hasDateFilter || dateField === 'updated' || dateField === 'maintenance') {
      const dates = getItemDates(pole, dateField);
      if (dates.length === 0) return false;
      if (hasDateFilter) {
        const dtHit = dates.some(dt => matchesDateParts(dt, targetYear, targetMonth, targetDay));
        if (!dtHit) return false;
      }
    }

    if (search) {
      const creatorName = pole.created_by ? resolveDisplayName(pole.created_by, nameMap) : '';
      const editorName = pole.updated_by ? resolveDisplayName(pole.updated_by, nameMap) : '';
      const logHay = logs.map(l => {
        const aName = l.actor ? resolveDisplayName(l.actor, nameMap) : (l.actor_name || '');
        return `${l.action_label || ''} ${l.note || ''} ${aName}`;
      }).join(' ');
      const hay = [
        pole.pole_code, pole.name, comm, dev, loc, st, pole.note, creatorName, editorName, logHay
      ].join(' ').toLowerCase();
      if (!hay.includes(search)) return false;
    }

    return true;
  });

  return sortPolesForReport(matched, opts.sortBy);
}

function collectMaintenanceHistoryRows(filtered, opts, nameMap) {
  const maintenanceActions = toCleanArray(opts.maintenanceActions);
  const targetYear = opts.year ? parseInt(opts.year, 10) : 0;
  const targetMonth = opts.month ? parseInt(opts.month, 10) : 0;
  const targetDay = opts.day ? parseInt(opts.day, 10) : 0;
  const filterByEventDate = (opts.dateField === 'maintenance') && Boolean(targetYear || targetMonth || targetDay);

  const events = [];
  filtered.forEach(pole => {
    const { publicLogs } = summarizeMaintenanceLogs(pole.maintenance_logs, nameMap);
    publicLogs.forEach(log => {
      if (maintenanceActions.length > 0 && !maintenanceActions.includes(log.action)) return;
      if (filterByEventDate) {
        const dt = parseThaiDateParts(log.timestamp || log.recorded_at || '');
        if (!matchesDateParts(dt, targetYear, targetMonth, targetDay)) return;
      }
      events.push({
        pole_code: pole.pole_code || '-',
        name: pole.name || '-',
        community: normalizeCommunity(pole.community),
        device_type: normalizeDeviceType(pole.device_type),
        timestamp: log.timestamp || '-',
        sortTs: parseThaiTimestamp(log.timestamp || log.recorded_at || ''),
        action_label: log.action_label,
        prev_status: log.prev_status || '-',
        new_status: log.new_status || '-',
        note: log.note || '-',
        actor_name: log.actor_name || 'เจ้าหน้าที่'
      });
    });
  });

  events.sort((a, b) => b.sortTs - a.sortTs);
  return events;
}

function buildFilterSummaryText(opts) {
  const parts = [];
  const comms = toCleanArray(opts.communities);
  const devs = toCleanArray(opts.deviceTypes);
  const stats = toCleanArray(opts.statuses);
  const locs = toCleanArray(opts.locationTypes);
  const acts = toCleanArray(opts.maintenanceActions);
  const selectedIds = toCleanArray(opts.selectedIds);

  parts.push('ชุมชน: ' + (comms.length > 0 ? comms.join(', ') : 'ทั้งหมด'));
  parts.push('ประเภทอุปกรณ์: ' + (devs.length > 0 ? devs.join(', ') : 'ทั้งหมด'));
  parts.push('สถานะ: ' + (stats.length > 0 ? stats.join(', ') : 'ทั้งหมด'));
  if (locs.length > 0) parts.push('ตำแหน่งติดตั้ง: ' + locs.join(', '));
  if (acts.length > 0) {
    const labels = acts.map(k => (MAINTENANCE_ACTIONS[k] ? MAINTENANCE_ACTIONS[k].label : k));
    parts.push('ประวัติซ่อมบำรุง: ' + labels.join(', '));
  }
  if (opts.photoFilter === 'with_photo') parts.push('รูปภาพ: มีรูปภาพแล้ว');
  else if (opts.photoFilter === 'without_photo') parts.push('รูปภาพ: ยังไม่มีรูปภาพ');

  if (opts.year || opts.month || opts.day) {
    const dBits = [];
    if (opts.day) dBits.push('วันที่ ' + opts.day);
    if (opts.month) dBits.push('เดือน' + (THAI_MONTH_NAMES[parseInt(opts.month, 10) - 1] || opts.month));
    if (opts.year) dBits.push('พ.ศ. ' + opts.year);
    const refLbl = opts.dateField === 'updated'
      ? 'วันที่แก้ไขล่าสุด'
      : (opts.dateField === 'maintenance' ? 'วันที่ซ่อมบำรุง' : (opts.dateField === 'any' ? 'วันที่สำรวจหรือแก้ไข' : 'วันที่สำรวจ'));
    parts.push('ช่วงเวลา (' + refLbl + '): ' + dBits.join(' '));
  }
  if (opts.search && String(opts.search).trim()) {
    parts.push('คำค้นหา: "' + String(opts.search).trim() + '"');
  }
  if (selectedIds.length > 0) {
    parts.push('เลือกรายการเฉพาะ (' + selectedIds.length + ' จุด)');
  }
  return parts.join('  •  ');
}

function colIndexToLetter(colIdx) {
  let n = colIdx;
  let letter = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function estimateThaiTextWidth(str) {
  const s = String(str || '');
  // Exclude Thai combining vowels/tone marks from horizontal char count
  const stripped = s.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '');
  let maxLine = 0;
  stripped.split('\n').forEach(line => {
    if (line.length > maxLine) maxLine = line.length;
  });
  return Math.ceil(maxLine * 1.15) + 4;
}

function calcAutoRowHeight(values, colWidths, minH = 24) {
  let maxLines = 1;
  values.forEach((v, idx) => {
    if (v === null || v === undefined) return;
    const s = String(v);
    if (!s) return;
    const w = Math.max(8, (colWidths[idx] || 16) - 3);
    const lines = s.split('\n').reduce((acc, part) => {
      const stripped = part.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, '');
      return acc + Math.max(1, Math.ceil((stripped.length * 1.05) / w));
    }, 0);
    if (lines > maxLines) maxLines = lines;
  });
  return Math.max(minH, maxLines * 19 + 6);
}

function applyOfficialBanner(ws, colCount, title, subtitle, metaLine) {
  const lastCol = colIndexToLetter(colCount);

  ws.mergeCells(`A1:${lastCol}1`);
  const c1 = ws.getCell('A1');
  c1.value = title;
  c1.font = { name: FONT_NAME, size: 18, bold: true, color: { argb: COLOR_WHITE } };
  c1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_NAVY } };
  c1.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  ws.getRow(1).height = 36;

  ws.mergeCells(`A2:${lastCol}2`);
  const c2 = ws.getCell('A2');
  c2.value = subtitle;
  c2.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR_BLUE_SUB } };
  c2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_SKY_BG } };
  c2.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
  ws.getRow(2).height = 24;

  ws.mergeCells(`A3:${lastCol}3`);
  const c3 = ws.getCell('A3');
  c3.value = sanitizeExcelCell(metaLine);
  c3.font = { name: FONT_NAME, size: 12, italic: false, color: { argb: COLOR_MUTED } };
  c3.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_ZEBRA } };
  c3.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
  for (let i = 1; i <= colCount; i++) {
    ws.getRow(3).getCell(i).border = { bottom: { style: 'thin', color: { argb: COLOR_BORDER } } };
  }
  ws.getRow(3).height = metaLine.length > 110 ? 34 : 23;

  ws.getRow(4).height = 8;
}

function configurePrintA4Landscape(ws, titleRowsEnd) {
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.35, right: 0.35, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 }
  };
  if (titleRowsEnd) {
    ws.pageSetup.printTitlesRow = `1:${titleRowsEnd}`;
  }
  ws.headerFooter = {
    oddFooter: '&Lเทศบาลตำบลแม่สาย (POLE MAP)&Rหน้า &P / &N'
  };
}

function styleTableHeaderRow(row, colCount) {
  row.height = 30;
  for (let i = 1; i <= colCount; i++) {
    const cell = row.getCell(i);
    cell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR_WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_NAVY } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = HEADER_BORDER;
  }
}

function addSectionHeading(ws, rowIdx, colCount, text) {
  const lastCol = colIndexToLetter(colCount);
  ws.mergeCells(`A${rowIdx}:${lastCol}${rowIdx}`);
  const cell = ws.getCell(`A${rowIdx}`);
  cell.value = text;
  cell.font = { name: FONT_NAME, size: 15, bold: true, color: { argb: COLOR_BLUE_SUB } };
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_SECTION_BG } };
  cell.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
  for (let i = 1; i <= colCount; i++) {
    ws.getRow(rowIdx).getCell(i).border = {
      top: { style: 'thin', color: { argb: COLOR_BORDER_DARK } },
      bottom: { style: 'thin', color: { argb: COLOR_BORDER_DARK } },
      left: i === 1 ? { style: 'thin', color: { argb: COLOR_BORDER_DARK } } : undefined,
      right: i === colCount ? { style: 'thin', color: { argb: COLOR_BORDER_DARK } } : undefined
    };
  }
  ws.getRow(rowIdx).height = 26;
}

function buildSummaryWorksheet(wb, filtered, opts, generatedAt, nameMap, reportMeta, exportedByName) {
  const ws = wb.addWorksheet('สรุปภาพรวม', {
    views: [{ state: 'frozen', ySplit: 3, showGridLines: true }]
  });

  const colCount = 9;
  const colWidths = [8, 26, 28, 12, 12, 12, 13, 11, 14];
  colWidths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  applyOfficialBanner(
    ws,
    colCount,
    reportMeta.label,
    'เทศบาลตำบลแม่สาย อำเภอแม่สาย จังหวัดเชียงราย  •  ระบบแผนที่เสาและอุปกรณ์ดิจิทัล (POLE MAP)',
    `วันที่ออกรายงาน (พ.ศ.): ${generatedAt}  |  ผู้ออกรายงาน: ${exportedByName}  |  เงื่อนไข: ${buildFilterSummaryText(opts)}`
  );

  // Aggregate data
  const total = filtered.length;
  let okCount = 0, degradedCount = 0, brokenCount = 0, missingCount = 0, withPhoto = 0;
  let sumRepairReports = 0, sumRepairDone = 0, sumReplaced = 0, sumDegradedEvents = 0, sumMissingEvents = 0;
  const byType = {};
  const byCommunity = {};

  filtered.forEach(p => {
    const st = normalizeStatus(p.status);
    if (st === 'ใช้งานได้') okCount++;
    else if (st === 'ชำรุด') brokenCount++;
    else if (st === 'ซ่อมไม่ได้') degradedCount++;
    else if (st === 'สูญหาย') missingCount++;
    if (p.image || p.image_url) withPhoto++;

    const { summary } = summarizeMaintenanceLogs(p.maintenance_logs, nameMap);
    sumRepairReports += summary.repair_report_count;
    sumRepairDone += summary.repair_done_count;
    sumReplaced += summary.replace_count;
    sumDegradedEvents += summary.degraded_count;
    sumMissingEvents += summary.missing_count;

    const dev = normalizeDeviceType(p.device_type);
    if (!byType[dev]) byType[dev] = { total: 0, ok: 0, broken: 0, degraded: 0, missing: 0 };
    byType[dev].total++;
    if (st === 'ใช้งานได้') byType[dev].ok++;
    else if (st === 'ชำรุด') byType[dev].broken++;
    else if (st === 'ซ่อมไม่ได้') byType[dev].degraded++;
    else if (st === 'สูญหาย') byType[dev].missing++;

    const comm = normalizeCommunity(p.community);
    if (!byCommunity[comm]) {
      byCommunity[comm] = { total: 0, ok: 0, broken: 0, degraded: 0, missing: 0, repairs: 0, devices: {} };
    }
    byCommunity[comm].total++;
    if (st === 'ใช้งานได้') byCommunity[comm].ok++;
    else if (st === 'ชำรุด') byCommunity[comm].broken++;
    else if (st === 'ซ่อมไม่ได้') byCommunity[comm].degraded++;
    else if (st === 'สูญหาย') byCommunity[comm].missing++;
    byCommunity[comm].repairs += summary.repair_report_count;
    byCommunity[comm].devices[dev] = (byCommunity[comm].devices[dev] || 0) + 1;
  });

  let r = 5;

  // SECTION 1: Executive Overview (9-col aligned strip)
  addSectionHeading(ws, r++, colCount, '1. สรุปภาพรวมสถานะอุปกรณ์และสถิติการซ่อมบำรุง');
  const ovHead = ws.getRow(r++);
  ovHead.values = [
    'ลำดับ', 'รายการตัวชี้วัด', 'รายละเอียด', 'จำนวน', 'หน่วย', 'สัดส่วน (%)', 'สถิติซ่อมบำรุงสะสม', 'จำนวน (ครั้ง)', 'หมายเหตุ'
  ];
  styleTableHeaderRow(ovHead, colCount);

  const pctVal = n => (total > 0 ? n / total : 0);
  const overviewPairs = [
    [1, 'จุดติดตั้งทั้งหมดตามตัวกรอง', 'รวมทุกชุมชนและประเภทที่เลือก', total, 'จุด', total > 0 ? 1 : 0, 'แจ้งซ่อมสะสม', sumRepairReports, 'ครั้ง'],
    [2, 'สถานะ: ใช้งานได้', 'พร้อมใช้งานตามปกติ', okCount, 'จุด', pctVal(okCount), 'ซ่อมเสร็จแล้วสะสม', sumRepairDone, 'ครั้ง'],
    [3, 'สถานะ: ชำรุด', 'ขัดข้อง / รอซ่อมบำรุง (ซ่อมแซมได้)', brokenCount, 'จุด', pctVal(brokenCount), 'เปลี่ยนอุปกรณ์ใหม่สะสม', sumReplaced, 'ครั้ง'],
    [4, 'สถานะ: ซ่อมไม่ได้', 'พังถาวร / เสื่อมสภาพจนใช้งานไม่ได้ (รอเปลี่ยนใหม่/จำหน่าย)', degradedCount, 'จุด', pctVal(degradedCount), 'บันทึกซ่อมไม่ได้ (เสื่อมสภาพ)', sumDegradedEvents, 'ครั้ง'],
    [5, 'สถานะ: สูญหาย', 'ตรวจสอบไม่พบอุปกรณ์', missingCount, 'จุด', pctVal(missingCount), 'แจ้งสูญหายสะสม', sumMissingEvents, 'ครั้ง'],
    [6, 'ความครบถ้วนภาพถ่ายประกอบ', `มีภาพ ${withPhoto} จุด / ไม่มีภาพ ${total - withPhoto} จุด`, withPhoto, 'จุด', pctVal(withPhoto), 'รวมประวัติการบันทึกทั้งหมด', sumRepairReports + sumRepairDone + sumReplaced + sumDegradedEvents + sumMissingEvents, 'ครั้ง']
  ];

  overviewPairs.forEach((vals, idx) => {
    const row = ws.getRow(r++);
    row.values = vals;
    row.height = 24;
    const isZebra = idx % 2 === 1;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT_NAME, size: 14, bold: c === 2 || c === 4 || c === 8, color: { argb: COLOR_TEXT } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isZebra ? COLOR_ZEBRA : COLOR_WHITE } };
      cell.border = THIN_BORDER;
      if (c === 1 || c === 5 || c === 9) cell.alignment = { horizontal: 'center', vertical: 'middle' };
      else if (c === 4 || c === 6 || c === 8) cell.alignment = { horizontal: 'right', vertical: 'middle' };
      else cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    }
    row.getCell(4).numFmt = '#,##0';
    row.getCell(6).numFmt = '0.0%';
    row.getCell(8).numFmt = '#,##0';

    if (idx === 1) { row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } }; row.getCell(2).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF15803D' } }; }
    if (idx === 2) { row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } }; row.getCell(2).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FFB45309' } }; }
    if (idx === 3) { row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } }; row.getCell(2).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF991B1B' } }; }
    if (idx === 4) { row.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } }; row.getCell(2).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF475569' } }; }
  });

  r++; // spacer row

  // SECTION 2: Equipment Type Breakdown (9-col aligned)
  addSectionHeading(ws, r++, colCount, '2. สรุปจำนวนอุปกรณ์แยกตามประเภทอุปกรณ์');
  const devHead = ws.getRow(r++);
  devHead.values = ['ลำดับ', 'ประเภทอุปกรณ์', 'หมายเหตุหมวดหมู่', 'ทั้งหมด', 'ใช้งานได้', 'ชำรุด', 'ซ่อมไม่ได้', 'สูญหาย', 'ความพร้อม (%)'];
  styleTableHeaderRow(devHead, colCount);

  const devStartRow = r;
  const devEntries = Object.entries(byType).sort((a, b) => b[1].total - a[1].total || compareNaturalThai(a[0], b[0]));
  devEntries.forEach(([dev, info], idx) => {
    const row = ws.getRow(r++);
    row.values = [
      idx + 1,
      sanitizeExcelCell(dev),
      `สัดส่วน ${total > 0 ? ((info.total / total) * 100).toFixed(1) : '0.0'}% ของทั้งหมด`,
      info.total,
      info.ok,
      info.broken,
      info.degraded,
      info.missing,
      info.total > 0 ? { formula: `E${row.number}/D${row.number}`, result: info.ok / info.total } : 0
    ];
    row.height = 24;
    const isZebra = idx % 2 === 1;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT_NAME, size: 14, bold: c === 2 || c === 4, color: { argb: COLOR_TEXT } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isZebra ? COLOR_ZEBRA : COLOR_WHITE } };
      cell.border = THIN_BORDER;
      cell.alignment = { horizontal: c === 1 ? 'center' : (c <= 3 ? 'left' : 'right'), vertical: 'middle', wrapText: true };
    }
    for (let c = 4; c <= 8; c++) row.getCell(c).numFmt = '#,##0';
    row.getCell(9).numFmt = '0.0%';
  });
  const devEndRow = r - 1;

  if (devEntries.length > 0) {
    const totRow = ws.getRow(r++);
    totRow.values = [
      '', 'รวมทุกประเภทอุปกรณ์', '',
      { formula: `SUM(D${devStartRow}:D${devEndRow})`, result: total },
      { formula: `SUM(E${devStartRow}:E${devEndRow})`, result: okCount },
      { formula: `SUM(F${devStartRow}:F${devEndRow})`, result: brokenCount },
      { formula: `SUM(G${devStartRow}:G${devEndRow})`, result: degradedCount },
      { formula: `SUM(H${devStartRow}:H${devEndRow})`, result: missingCount },
      total > 0 ? { formula: `E${totRow.number}/D${totRow.number}`, result: okCount / total } : 0
    ];
    totRow.height = 26;
    for (let c = 1; c <= colCount; c++) {
      const cell = totRow.getCell(c);
      cell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR_BLUE_SUB } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TOTAL_BG } };
      cell.border = TOTAL_BORDER;
      cell.alignment = { horizontal: c <= 3 ? 'left' : 'right', vertical: 'middle' };
    }
    for (let c = 4; c <= 8; c++) totRow.getCell(c).numFmt = '#,##0';
    totRow.getCell(9).numFmt = '0.0%';
  }

  r++; // spacer row

  // SECTION 3: Community Comparison Table (9-col aligned)
  addSectionHeading(ws, r++, colCount, '3. ตารางสรุปเปรียบเทียบรายชุมชน (เรียงตามจำนวนจุดติดตั้ง)');
  const commHead = ws.getRow(r++);
  commHead.values = ['ลำดับ', 'ชุมชน', 'ประเภทอุปกรณ์ที่พบ', 'ทั้งหมด', 'ใช้งานได้', 'ชำรุด', 'ซ่อมไม่ได้', 'สูญหาย', 'ความพร้อม (%)'];
  styleTableHeaderRow(commHead, colCount);

  const commStartRow = r;
  const commEntries = Object.entries(byCommunity).sort((a, b) => b[1].total - a[1].total || getCommunityRank(a[0]) - getCommunityRank(b[0]));
  commEntries.forEach(([comm, info], idx) => {
    const devSummary = Object.entries(info.devices)
      .sort((a, b) => b[1] - a[1])
      .map(([d, c]) => `${d} (${c})`)
      .join(', ');
    const row = ws.getRow(r++);
    row.values = [
      idx + 1,
      sanitizeExcelCell(comm),
      sanitizeExcelCell(devSummary),
      info.total,
      info.ok,
      info.broken,
      info.degraded,
      info.missing,
      info.total > 0 ? { formula: `E${row.number}/D${row.number}`, result: info.ok / info.total } : 0
    ];
    row.height = calcAutoRowHeight([idx + 1, comm, devSummary], colWidths, 24);
    const isZebra = idx % 2 === 1;
    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      cell.font = { name: FONT_NAME, size: 14, bold: c === 2 || c === 4, color: { argb: COLOR_TEXT } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isZebra ? COLOR_ZEBRA : COLOR_WHITE } };
      cell.border = THIN_BORDER;
      cell.alignment = { horizontal: c === 1 ? 'center' : (c <= 3 ? 'left' : 'right'), vertical: 'middle', wrapText: true };
    }
    for (let c = 4; c <= 8; c++) row.getCell(c).numFmt = '#,##0';
    row.getCell(9).numFmt = '0.0%';
    if (info.ok > 0) row.getCell(5).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF15803D' } };
    if (info.broken > 0) row.getCell(6).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FFB45309' } };
    if (info.degraded > 0) row.getCell(7).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: 'FF991B1B' } };
  });
  const commEndRow = r - 1;

  if (commEntries.length > 0) {
    const totRow = ws.getRow(r++);
    totRow.values = [
      '', `รวมทั้งหมด (${commEntries.length} ชุมชน)`, '',
      { formula: `SUM(D${commStartRow}:D${commEndRow})`, result: total },
      { formula: `SUM(E${commStartRow}:E${commEndRow})`, result: okCount },
      { formula: `SUM(F${commStartRow}:F${commEndRow})`, result: brokenCount },
      { formula: `SUM(G${commStartRow}:G${commEndRow})`, result: degradedCount },
      { formula: `SUM(H${commStartRow}:H${commEndRow})`, result: missingCount },
      total > 0 ? { formula: `E${totRow.number}/D${totRow.number}`, result: okCount / total } : 0
    ];
    totRow.height = 26;
    for (let c = 1; c <= colCount; c++) {
      const cell = totRow.getCell(c);
      cell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR_BLUE_SUB } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TOTAL_BG } };
      cell.border = TOTAL_BORDER;
      cell.alignment = { horizontal: c <= 3 ? 'left' : 'right', vertical: 'middle' };
    }
    for (let c = 4; c <= 8; c++) totRow.getCell(c).numFmt = '#,##0';
    totRow.getCell(9).numFmt = '0.0%';
  }

  configurePrintA4Landscape(ws, 3);
  return ws;
}

function buildDetailWorksheet(wb, filtered, requestedCols, opts, generatedAt, nameMap, reportMeta, exportedByName) {
  const validCols = (Array.isArray(requestedCols) ? requestedCols : DEFAULT_COLUMN_KEYS)
    .filter(k => ALLOWED_COLUMN_KEYS.has(k));
  const selectedKeys = validCols.length > 0 ? validCols : DEFAULT_COLUMN_KEYS;
  const colDefs = selectedKeys.map(k => COLUMN_DEFS.find(d => d.key === k));
  const colCount = colDefs.length + 1; // + ลำดับ

  const ws = wb.addWorksheet('รายการรายละเอียด', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }]
  });

  applyOfficialBanner(
    ws,
    colCount,
    `${reportMeta.label} — รายการจุดติดตั้งละเอียด`,
    `เทศบาลตำบลแม่สาย อำเภอแม่สาย จังหวัดเชียงราย  •  จำนวนข้อมูลทั้งหมด ${filtered.length.toLocaleString('th-TH')} รายการ`,
    `วันที่ออกรายงาน (พ.ศ.): ${generatedAt}  |  ผู้ออกรายงาน: ${exportedByName}  |  เงื่อนไข: ${buildFilterSummaryText(opts)}`
  );

  // Header row (Row 5)
  const headers = ['ลำดับ', ...colDefs.map(d => d.header)];
  const headerRow = ws.getRow(5);
  headerRow.values = headers;
  styleTableHeaderRow(headerRow, colCount);

  // Track max text width per column for auto-fitting
  const widths = [8, ...colDefs.map(d => Math.max(d.minW, estimateThaiTextWidth(d.header)))];

  const rowsData = filtered.map((pole, idx) => {
    const creatorName = pole.created_by ? resolveDisplayName(pole.created_by, nameMap) : '-';
    const editorName = pole.updated_by ? resolveDisplayName(pole.updated_by, nameMap) : '-';
    const coords = pole.coordinates || (pole.lat && pole.lng ? `${pole.lat},${pole.lng}` : '');
    const hasPhoto = Boolean(pole.image || pole.image_url);
    const { summary } = summarizeMaintenanceLogs(pole.maintenance_logs, nameMap);

    const vals = [idx + 1];
    selectedKeys.forEach((k, ci) => {
      let v = '';
      switch (k) {
        case 'pole_code': v = sanitizeExcelCell(pole.pole_code || '-'); break;
        case 'community': v = sanitizeExcelCell(normalizeCommunity(pole.community)); break;
        case 'name': v = sanitizeExcelCell(pole.name || '-'); break;
        case 'device_type': v = sanitizeExcelCell(normalizeDeviceType(pole.device_type)); break;
        case 'location_type': v = sanitizeExcelCell(normalizeLocationType(pole.location_type)); break;
        case 'status': v = sanitizeExcelCell(normalizeStatus(pole.status)); break;
        case 'coordinates': v = sanitizeExcelCell(coords || '-'); break;
        case 'note': v = sanitizeExcelCell(pole.note || '-'); break;
        case 'photo_status': v = hasPhoto ? 'มีรูปภาพแล้ว' : 'ยังไม่มีรูปภาพ'; break;
        case 'repair_counts':
          v = summary.total_count > 0
            ? `แจ้ง ${summary.repair_report_count} / เสร็จ ${summary.repair_done_count} / เปลี่ยน ${summary.replace_count}`
            : '-';
          break;
        case 'last_repair_reported':
          v = summary.last_repair_reported_at
            ? sanitizeExcelCell(`${summary.last_repair_reported_at} (${summary.last_repair_reported_by})`)
            : '-';
          break;
        case 'last_repair_done':
          v = summary.last_repair_done_at
            ? sanitizeExcelCell(`${summary.last_repair_done_at} (${summary.last_repair_done_by})`)
            : '-';
          break;
        case 'last_replaced':
          v = summary.last_replaced_at
            ? sanitizeExcelCell(`${summary.last_replaced_at} (${summary.last_replaced_by})`)
            : '-';
          break;
        case 'created_info': v = sanitizeExcelCell(creatorName); break;
        case 'created_at': v = sanitizeExcelCell(pole.created_at || '-'); break;
        case 'updated_info': v = sanitizeExcelCell(editorName); break;
        case 'updated_at': v = sanitizeExcelCell(pole.updated_at || '-'); break;
        default: v = '';
      }
      vals.push(v);
      const def = colDefs[ci];
      const est = estimateThaiTextWidth(v);
      widths[ci + 1] = Math.min(def.maxW, Math.max(widths[ci + 1], est));
    });
    return vals;
  });

  // Apply column widths before computing auto row heights
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  rowsData.forEach((vals, idx) => {
    const row = ws.getRow(6 + idx);
    row.values = vals;
    row.height = calcAutoRowHeight(vals, widths, 24);
    const isZebra = idx % 2 === 1;

    for (let c = 1; c <= colCount; c++) {
      const cell = row.getCell(c);
      const def = c === 1 ? { align: 'center' } : colDefs[c - 2];
      cell.font = { name: FONT_NAME, size: 14, color: { argb: COLOR_TEXT } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isZebra ? COLOR_ZEBRA : COLOR_WHITE } };
      cell.alignment = { horizontal: def.align || 'left', vertical: 'middle', wrapText: true };
      cell.border = THIN_BORDER;

      if (def.isStatus && STATUS_STYLE_MAP[vals[c - 1]]) {
        const stStyle = STATUS_STYLE_MAP[vals[c - 1]];
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: stStyle.fill } };
        cell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: stStyle.font } };
      }
    }
    row.getCell(1).numFmt = '#,##0';
  });

  // Total Footer Row
  const footerRowNum = 6 + rowsData.length;
  const footerRow = ws.getRow(footerRowNum);
  footerRow.height = 26;
  footerRow.getCell(1).value = 'รวม';
  footerRow.getCell(2).value = `ทั้งหมด ${filtered.length.toLocaleString('th-TH')} รายการ`;
  for (let c = 1; c <= colCount; c++) {
    const cell = footerRow.getCell(c);
    cell.font = { name: FONT_NAME, size: 14, bold: true, color: { argb: COLOR_BLUE_SUB } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_TOTAL_BG } };
    cell.border = TOTAL_BORDER;
    cell.alignment = { horizontal: c === 1 ? 'center' : 'left', vertical: 'middle' };
  }

  // Enable Excel AutoFilter on Table Header Row 5
  const lastColLetter = colIndexToLetter(colCount);
  ws.autoFilter = `A5:${lastColLetter}5`;

  configurePrintA4Landscape(ws, 5);
  return ws;
}

function buildMaintenanceHistoryWorksheet(wb, events, opts, generatedAt, reportMeta, exportedByName) {
  const headers = [
    'ลำดับ', 'วัน-เวลา (พ.ศ.)', 'ประเภทเหตุการณ์', 'รหัสเสา', 'ชื่อจุดติดตั้ง',
    'ชุมชน', 'ประเภทอุปกรณ์', 'สถานะเดิม', 'สถานะใหม่', 'รายละเอียด / อาการ', 'ผู้แจ้ง / ผู้บันทึก'
  ];
  const colCount = headers.length;
  const widths = [8, 20, 16, 12, 28, 22, 16, 13, 13, 32, 18];

  const ws = wb.addWorksheet('ประวัติการซ่อมบำรุง', {
    views: [{ state: 'frozen', ySplit: 5, showGridLines: true }]
  });
  widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  applyOfficialBanner(
    ws,
    colCount,
    `${reportMeta.label} — ประวัติการซ่อมบำรุงและปรับสถานะ`,
    `เทศบาลตำบลแม่สาย อำเภอแม่สาย จังหวัดเชียงราย  •  บันทึกเหตุการณ์ทั้งหมด ${events.length.toLocaleString('th-TH')} รายการ`,
    `วันที่ออกรายงาน (พ.ศ.): ${generatedAt}  |  ผู้ออกรายงาน: ${exportedByName}  |  เงื่อนไข: ${buildFilterSummaryText(opts)}`
  );

  const headerRow = ws.getRow(5);
  headerRow.values = headers;
  styleTableHeaderRow(headerRow, colCount);

  if (events.length === 0) {
    ws.mergeCells(`A6:${colIndexToLetter(colCount)}6`);
    const cell = ws.getCell('A6');
    cell.value = 'ยังไม่มีประวัติการแจ้งซ่อม ซ่อมเสร็จ เปลี่ยนใหม่ หรือปรับสถานะ ในชุดข้อมูลที่เลือก';
    cell.font = { name: FONT_NAME, size: 14, italic: true, color: { argb: COLOR_MUTED } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    ws.getRow(6).height = 28;
    for (let c = 1; c <= colCount; c++) ws.getRow(6).getCell(c).border = THIN_BORDER;
  } else {
    events.forEach((ev, idx) => {
      const row = ws.getRow(6 + idx);
      const vals = [
        idx + 1,
        sanitizeExcelCell(ev.timestamp),
        sanitizeExcelCell(ev.action_label),
        sanitizeExcelCell(ev.pole_code),
        sanitizeExcelCell(ev.name),
        sanitizeExcelCell(ev.community),
        sanitizeExcelCell(ev.device_type),
        sanitizeExcelCell(ev.prev_status),
        sanitizeExcelCell(ev.new_status),
        sanitizeExcelCell(ev.note),
        sanitizeExcelCell(ev.actor_name)
      ];
      row.values = vals;
      row.height = calcAutoRowHeight(vals, widths, 24);
      const isZebra = idx % 2 === 1;

      for (let c = 1; c <= colCount; c++) {
        const cell = row.getCell(c);
        const alignCenter = [1, 2, 3, 4, 7, 8, 9, 11].includes(c);
        cell.font = { name: FONT_NAME, size: 14, color: { argb: COLOR_TEXT } };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: isZebra ? COLOR_ZEBRA : COLOR_WHITE } };
        cell.alignment = { horizontal: alignCenter ? 'center' : 'left', vertical: 'middle', wrapText: true };
        cell.border = THIN_BORDER;
      }
      if (ACTION_STYLE_MAP[vals[2]]) {
        const st = ACTION_STYLE_MAP[vals[2]];
        row.getCell(3).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
        row.getCell(3).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: st.font } };
      }
      if (STATUS_STYLE_MAP[vals[8]]) {
        const st = STATUS_STYLE_MAP[vals[8]];
        row.getCell(9).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: st.fill } };
        row.getCell(9).font = { name: FONT_NAME, size: 14, bold: true, color: { argb: st.font } };
      }
    });
  }

  ws.autoFilter = `A5:${colIndexToLetter(colCount)}5`;
  configurePrintA4Landscape(ws, 5);
  return ws;
}

function buildReportFilename(prefix) {
  const now = new Date();
  const bkk = new Date(now.getTime() + (7 * 3600 * 1000));
  const pad = n => String(n).padStart(2, '0');
  const yBE = bkk.getUTCFullYear() + 543;
  const stamp = `${yBE}${pad(bkk.getUTCMonth() + 1)}${pad(bkk.getUTCDate())}_${pad(bkk.getUTCHours())}${pad(bkk.getUTCMinutes())}`;
  return `${prefix || 'POLE_MAP_Report'}_${stamp}.xlsx`;
}

async function handleExportExcel(req, res) {
  try {
    const opts = (req.body && typeof req.body === 'object') ? req.body : {};
    const reportType = REPORT_TYPE_META[opts.reportType] ? opts.reportType : 'master';
    const reportMeta = REPORT_TYPE_META[reportType];

    const poles = readJson(POLES_FILE, []);
    const nameMap = getUserDisplayNameMap();
    const filtered = filterPolesForReport(poles, opts, nameMap);

    if (filtered.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'ไม่พบข้อมูลตามเงื่อนไขที่เลือก กรุณาปรับตัวกรองก่อนส่งออกไฟล์ Excel'
      });
    }

    const sheetsOpt = (opts.sheets && typeof opts.sheets === 'object') ? opts.sheets : {};
    let includeSummary = sheetsOpt.summary !== false;
    let includeDetail = sheetsOpt.detail !== false;
    let includeHistory = Boolean(sheetsOpt.history);
    if (!includeSummary && !includeDetail && !includeHistory) {
      includeDetail = true;
    }

    const historyEvents = includeHistory ? collectMaintenanceHistoryRows(filtered, opts, nameMap) : [];
    const generatedAt = getThaiNow();
    const exportedByName = req.user ? resolveDisplayName(req.user, nameMap) : 'เจ้าหน้าที่';

    const wb = new ExcelJS.Workbook();
    wb.creator = 'เทศบาลตำบลแม่สาย (POLE MAP)';
    wb.created = new Date();
    wb.modified = new Date();

    if (includeSummary) {
      buildSummaryWorksheet(wb, filtered, opts, generatedAt, nameMap, reportMeta, exportedByName);
    }
    if (includeDetail) {
      buildDetailWorksheet(wb, filtered, opts.columns, opts, generatedAt, nameMap, reportMeta, exportedByName);
    }
    if (includeHistory) {
      buildMaintenanceHistoryWorksheet(wb, historyEvents, opts, generatedAt, reportMeta, exportedByName);
    }

    const buffer = Buffer.from(await wb.xlsx.writeBuffer());
    const filename = buildReportFilename(reportMeta.filePrefix);

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Export-Count', String(filtered.length));
    res.setHeader('X-Export-Events-Count', String(historyEvents.length));
    res.setHeader('X-Export-Filename', filename);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  } catch (err) {
    console.error('[ERROR] handleExportExcel:', err.message);
    res.status(500).json({ success: false, error: 'ไม่สามารถสร้างไฟล์ Excel ได้: ' + err.message });
  }
}

module.exports = {
  handleExportExcel,
  filterPolesForReport,
  sortPolesForReport,
  collectMaintenanceHistoryRows,
  sanitizeExcelCell,
  COLUMN_DEFS,
  REPORT_TYPE_META
};
