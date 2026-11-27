/**
 * ------------------------------------------------------------------
 * POLE MAP — Maintenance Actions, Mandatory Confirmation Popup &
 * History Timeline Module (ARC-003 / DEC-031)
 * ------------------------------------------------------------------
 */
(function () {
  'use strict';

  var isFile = window.location.protocol === 'file:';
  var API_BASE = isFile
    ? 'http://127.0.0.1:3406/polemap/api'
    : (window.location.pathname.startsWith('/polemap') ? '/polemap/api' : '/api');

  var ACTION_META = {
    report_repair: {
      label: 'แจ้งซ่อม',
      newStatus: 'ชำรุด',
      icon: 'fa-screwdriver-wrench',
      swalIcon: 'question',
      btnColor: '#d97706',
      logClass: 'l-repair',
      placeholder: 'ระบุอาการเสียที่รอซ่อม เช่น ไม่มีเสียง, สายขาด, เสาเอียง...'
    },
    repair_done: {
      label: 'ซ่อมเสร็จแล้ว',
      newStatus: 'ใช้งานได้',
      icon: 'fa-circle-check',
      swalIcon: 'question',
      btnColor: '#198754',
      logClass: 'l-done',
      placeholder: 'ระบุรายละเอียดการซ่อม เช่น เปลี่ยนสายใหม่, ทดสอบเสียงปกติ...'
    },
    replace_new: {
      label: 'เปลี่ยนใหม่',
      newStatus: 'ใช้งานได้',
      icon: 'fa-arrows-rotate',
      swalIcon: 'question',
      btnColor: '#0d6efd',
      logClass: 'l-replace',
      placeholder: 'ระบุรุ่น/รายละเอียดอุปกรณ์ใหม่ที่ติดตั้งทดแทน...'
    },
    degraded: {
      label: 'ซ่อมไม่ได้ (เสื่อมสภาพ)',
      newStatus: 'ซ่อมไม่ได้',
      icon: 'fa-ban',
      swalIcon: 'warning',
      btnColor: '#b91c1c',
      logClass: 'l-degraded',
      placeholder: 'ระบุอาการพังถาวร/เสื่อมสภาพที่ซ่อมไม่ได้ เช่น บอร์ดไหม้, ผุพังตามอายุ, ซ่อมไม่คุ้ม รอเปลี่ยนใหม่...'
    },
    mark_missing: {
      label: 'แจ้งสูญหาย',
      newStatus: 'สูญหาย',
      icon: 'fa-circle-question',
      swalIcon: 'warning',
      btnColor: '#6c757d',
      logClass: 'l-missing',
      placeholder: 'ระบุรายละเอียด/สาเหตุการสูญหาย...'
    }
  };

  function normalizeStatus(st) {
    var s = String(st || '').trim();
    if (!s) return 'ใช้งานได้';
    if (s === 'เสื่อมสภาพ') return 'ซ่อมไม่ได้';
    return s;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getStatusPillClass(status) {
    var s = normalizeStatus(status);
    if (s === 'ใช้งานได้') return 's-ok';
    if (s === 'ชำรุด') return 's-bad';
    if (s === 'ซ่อมไม่ได้') return 's-degraded';
    return 's-miss';
  }

  function formatCurrentThaiDateTime() {
    var now = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(now.getDate()) + '/' + pad(now.getMonth() + 1) + '/' + (now.getFullYear() + 543) +
      ' ' + pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
  }

  function getLocalDateTimeInputValue() {
    var now = new Date();
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate()) +
      'T' + pad(now.getHours()) + ':' + pad(now.getMinutes());
  }

  window.getStatusColorVar = function (status) {
    var s = normalizeStatus(status);
    if (s === 'ใช้งานได้') return 'var(--success)';
    if (s === 'ชำรุด') return 'var(--broken-warn-dark, #d97706)';
    if (s === 'ซ่อมไม่ได้') return 'var(--degraded-dark, #b91c1c)';
    return 'var(--gray)';
  };

  window.getStatusMarkerColor = function (status) {
    var s = normalizeStatus(status);
    if (s === 'ใช้งานได้') return 'green';
    if (s === 'ชำรุด') return 'orange';
    if (s === 'ซ่อมไม่ได้') return 'red';
    return 'grey';
  };

  /**
   * Render maintenance action panel (Staff only) & history timeline inside #detail-modal
   */
  window.renderDetailMaintenanceSection = function (item, user) {
    var actionPanel = document.getElementById('maintenance-action-panel');
    if (actionPanel) {
      actionPanel.classList.toggle('is-visible', Boolean(user));
    }

    var countBadge = document.getElementById('maint-total-badge');
    var countersWrap = document.getElementById('maint-counters-strip');
    var timelineEl = document.getElementById('maint-timeline-list');
    if (!timelineEl) return;

    var logs = (item && Array.isArray(item.maintenance_logs)) ? item.maintenance_logs : [];
    var summary = (item && item.maintenance_summary) ? item.maintenance_summary : {
      repair_report_count: 0,
      repair_done_count: 0,
      replace_count: 0,
      degraded_count: 0,
      missing_count: 0,
      total_count: logs.length
    };

    if (countBadge) {
      countBadge.textContent = summary.total_count + ' รายการ';
    }

    if (countersWrap) {
      var pills = [];
      if (summary.repair_report_count > 0) pills.push('<span class="maint-counter-pill c-repair">แจ้งซ่อม ' + summary.repair_report_count + '</span>');
      if (summary.repair_done_count > 0) pills.push('<span class="maint-counter-pill c-done">ซ่อมเสร็จ ' + summary.repair_done_count + '</span>');
      if (summary.replace_count > 0) pills.push('<span class="maint-counter-pill c-replace">เปลี่ยนใหม่ ' + summary.replace_count + '</span>');
      if (summary.degraded_count > 0) pills.push('<span class="maint-counter-pill c-degraded">ซ่อมไม่ได้ ' + summary.degraded_count + '</span>');
      if (summary.missing_count > 0) pills.push('<span class="maint-counter-pill c-missing">สูญหาย ' + summary.missing_count + '</span>');
      countersWrap.innerHTML = pills.length > 0
        ? pills.join('')
        : '<span class="maint-counter-pill">ยังไม่มีประวัติแจ้งซ่อม / เปลี่ยนสถานะ</span>';
    }

    if (logs.length === 0) {
      timelineEl.innerHTML = '<div class="maint-empty-text">ยังไม่มีประวัติการซ่อมบำรุงสำหรับจุดติดตั้งนี้</div>';
      return;
    }

    timelineEl.innerHTML = logs.map(function (log) {
      var meta = ACTION_META[log.action] || { logClass: 'l-replace', label: log.action_label || 'อัปเดตสถานะ' };
      var statusMove = (log.prev_status && log.new_status)
        ? (escapeHtml(log.prev_status) + ' ➔ <strong>' + escapeHtml(log.new_status) + '</strong>')
        : escapeHtml(log.new_status || '');
      var noteHtml = log.note
        ? '<div class="maint-log-note"><i class="fas fa-note-sticky"></i> ' + escapeHtml(log.note) + '</div>'
        : '';

      return '<div class="maint-log-item ' + meta.logClass + '">' +
        '<div class="maint-log-top">' +
          '<span class="maint-log-action">' + escapeHtml(log.action_label || meta.label) + '</span>' +
          '<span class="maint-log-time">' + escapeHtml(log.timestamp || '-') + '</span>' +
        '</div>' +
        '<div class="maint-log-meta">ผู้บันทึก: <strong>' + escapeHtml(log.actor_name || 'เจ้าหน้าที่') + '</strong>' +
          (statusMove ? ' • สถานะ: ' + statusMove : '') +
        '</div>' +
        noteHtml +
      '</div>';
    }).join('');
  };

  /**
   * ALWAYS shows a confirmation popup before recording any maintenance action
   * to prevent accidental taps.
   */
  window.confirmMaintenanceAction = function (actionKey) {
    var meta = ACTION_META[actionKey];
    if (!meta) return;

    if (typeof currentUser === 'undefined' || !currentUser) {
      if (typeof window.showToast === 'function') {
        window.showToast('กรุณาเข้าสู่ระบบเจ้าหน้าที่ก่อนบันทึกการซ่อมบำรุง');
      }
      if (typeof window.openLoginModal === 'function') {
        window.openLoginModal();
      }
      return;
    }

    if (typeof currentItem === 'undefined' || !currentItem || !currentItem.id) {
      return;
    }

    var item = currentItem;
    var actorDisplay = currentUser.name || (typeof window.getSafeUserName === 'function' ? window.getSafeUserName(currentUser.username) : currentUser.username);
    var curStatus = normalizeStatus(item.status);
    var nowThai = formatCurrentThaiDateTime();
    var defaultDtLocal = getLocalDateTimeInputValue();

    Swal.fire({
      title: 'ยืนยันการบันทึก "' + meta.label + '" ?',
      icon: meta.swalIcon || 'question',
      html:
        '<div class="maint-confirm-box">' +
          '<div class="maint-confirm-summary">' +
            '<div><strong>จุดติดตั้ง:</strong> ' + escapeHtml(item.name) + ' (' + escapeHtml(item.community || '-') + ')</div>' +
            '<div><strong>ผู้แจ้ง / ผู้บันทึก:</strong> ' + escapeHtml(actorDisplay) + '</div>' +
            '<div><strong>เวลาปัจจุบัน (พ.ศ.):</strong> ' + escapeHtml(nowThai) + '</div>' +
            '<div class="maint-status-flow">' +
              '<span>เปลี่ยนสถานะ:</span>' +
              '<span class="maint-pill-status ' + getStatusPillClass(curStatus) + '">' + escapeHtml(curStatus) + '</span>' +
              '<i class="fas fa-arrow-right"></i>' +
              '<span class="maint-pill-status ' + getStatusPillClass(meta.newStatus) + '">' + escapeHtml(meta.newStatus) + '</span>' +
            '</div>' +
          '</div>' +
          '<div>' +
            '<label class="maint-confirm-label" for="swal-maint-note">รายละเอียด / อาการ / การดำเนินการ</label>' +
            '<textarea id="swal-maint-note" class="maint-confirm-input" rows="3" placeholder="' + escapeHtml(meta.placeholder) + '"></textarea>' +
          '</div>' +
          '<div>' +
            '<label class="maint-confirm-label" for="swal-maint-dt">ระบุวัน-เวลาเกิดเหตุ (ค่าเริ่มต้นคือเวลาปัจจุบัน)</label>' +
            '<input type="datetime-local" id="swal-maint-dt" class="maint-confirm-input" value="' + escapeHtml(defaultDtLocal) + '">' +
            '<div class="maint-confirm-hint">ระบบจะแปลงและบันทึกเป็นปี พ.ศ. อัตโนมัติ (หากไม่แก้ไขจะใช้เวลาปัจจุบันทันที)</div>' +
          '</div>' +
        '</div>',
      showCancelButton: true,
      confirmButtonColor: meta.btnColor,
      cancelButtonColor: '#64748b',
      confirmButtonText: '<i class="fas ' + meta.icon + '"></i> ยืนยัน "' + meta.label + '"',
      cancelButtonText: 'ยกเลิก',
      focusCancel: true,
      preConfirm: function () {
        var noteEl = document.getElementById('swal-maint-note');
        var dtEl = document.getElementById('swal-maint-dt');
        var dtVal = dtEl ? dtEl.value : '';
        return {
          note: noteEl ? noteEl.value.trim() : '',
          timestamp: (dtVal && dtVal !== defaultDtLocal) ? dtVal : ''
        };
      }
    }).then(function (result) {
      if (!result.isConfirmed) return;
      submitMaintenanceAction(item.id, actionKey, result.value || {});
    });
  };

  async function submitMaintenanceAction(poleId, actionKey, formVal) {
    var token = sessionStorage.getItem('polemap_token') || localStorage.getItem('polemap_token') || '';
    if (!token) {
      Swal.fire({ icon: 'warning', title: 'เซสชันหมดอายุ', text: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง' });
      return;
    }

    Swal.fire({
      title: 'กำลังบันทึกประวัติ...',
      text: 'กรุณารอสักครู่',
      allowOutsideClick: false,
      didOpen: function () { Swal.showLoading(); }
    });

    try {
      var res = await fetch(API_BASE + '/poles/' + encodeURIComponent(poleId) + '/maintenance', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify({
          action: actionKey,
          note: formVal.note || '',
          timestamp: formVal.timestamp || ''
        })
      });

      var json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'ไม่สามารถบันทึกประวัติได้');
      }

      // Update active item & detail view live
      if (json.data && typeof currentItem !== 'undefined' && currentItem && currentItem.id === poleId) {
        currentItem.status = json.data.status;
        currentItem.Status = json.data.status;
        currentItem.updated_at = json.data.updated_at;
        currentItem.updated_by = json.data.updated_by;
        currentItem.updated_by_name = json.data.updated_by_name;
        currentItem.maintenance_logs = json.data.maintenance_logs || [];
        currentItem.maintenance_summary = json.data.maintenance_summary || null;

        if (typeof window.openDetail === 'function') {
          window.openDetail(currentItem);
        }
      }

      if (typeof loadMasterData === 'function') {
        loadMasterData();
      }

      Swal.fire({
        icon: 'success',
        title: 'บันทึกสำเร็จ!',
        text: json.message || 'บันทึกประวัติและอัปเดตสถานะเรียบร้อยแล้ว',
        timer: 1800,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'บันทึกไม่สำเร็จ',
        text: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ'
      });
    }
  }
})();
