/**
 * ------------------------------------------------------------------
 * POLE MAP — Executive Excel Export Studio (ARC-003 / DEC-031)
 * Action-first clean UX matching #page-kpi, requires Staff Login,
 * 6 report templates, clean <select> filters + sort order,
 * collapsible advanced Sheet/Column drawer, and sorted row picker.
 * ------------------------------------------------------------------
 */
(function () {
  'use strict';

  var OFFICIAL_COMMUNITIES = [
    'แม่สาย หมู่ 1', 'ดอยเวา หมู่ 2', 'เวียงพาน หมู่ 3',
    'ป่ายางผาแตก หมู่ 10', 'เหมืองแดง หมู่ 2', 'ป่ายางชุม หมู่ 6',
    'เกาะทราย หมู่ 7', 'ป่ายาง หมู่ 8', 'ไม้ลุงขน หมู่ 10',
    'ดอยงาม หมู่ 2'
  ];

  var DEFAULT_DEVICE_TYPES = [
    'ลำโพง', 'ลำโพงไร้สาย', 'กล้องวงจรปิด', 'เครื่องขยายเสียง', 'เซิฟเวอร์วงจรปิด'
  ];

  var DEFAULT_LOCATION_TYPES = [
    'เสาไฟ', 'เสาอื่นๆ', 'อาคาร/ห้องควบคุม', 'ศาลาชุมชน', 'อื่นๆ'
  ];

  var THAI_MONTHS = [
    { num: 1, short: 'ม.ค.', full: 'มกราคม' },
    { num: 2, short: 'ก.พ.', full: 'กุมภาพันธ์' },
    { num: 3, short: 'มี.ค.', full: 'มีนาคม' },
    { num: 4, short: 'เม.ย.', full: 'เมษายน' },
    { num: 5, short: 'พ.ค.', full: 'พฤษภาคม' },
    { num: 6, short: 'มิ.ย.', full: 'มิถุนายน' },
    { num: 7, short: 'ก.ค.', full: 'กรกฎาคม' },
    { num: 8, short: 'ส.ค.', full: 'สิงหาคม' },
    { num: 9, short: 'ก.ย.', full: 'กันยายน' },
    { num: 10, short: 'ต.ค.', full: 'ตุลาคม' },
    { num: 11, short: 'พ.ย.', full: 'พฤศจิกายน' },
    { num: 12, short: 'ธ.ค.', full: 'ธันวาคม' }
  ];

  var REPORT_DESC_MAP = {
    master: 'รายงานทะเบียนจุดติดตั้งทั้งหมด — ชีตสรุปภาพรวม + รายการละเอียด เรียงตามชุมชนและรหัสเสา (พร้อมพิมพ์ A4 แนวนอน)',
    repair_queue: 'รายงานแจ้งซ่อม / รอซ่อมบำรุง — คัดเฉพาะจุดชำรุด (ยังซ่อมได้) พร้อมวัน-เวลาแจ้ง ผู้แจ้ง อาการ และชีตประวัติซ่อม',
    maintenance_history: 'รายงานประวัติซ่อม-เปลี่ยนใหม่ — รวมชีตประวัติเรียงวัน-เวลา แจ้งซ่อม / ซ่อมเสร็จ / เปลี่ยนใหม่ / ซ่อมไม่ได้ (เสื่อมสภาพ)',
    degraded_missing: 'รายงานซ่อมไม่ได้ / สูญหาย — คัดเฉพาะจุดที่พังถาวร ซ่อมไม่ได้ (เสื่อมสภาพ) และสูญหาย เพื่อจัดซื้อเปลี่ยนใหม่/จำหน่าย',
    executive_kpi: 'รายงานสรุปผู้บริหาร (KPI) — เน้นชีตสรุปภาพรวม อัตราความพร้อม ยอดซ่อมสะสม และเปรียบเทียบรายชุมชน',
    custom: 'รายงานกำหนดเอง — เปิดครบทั้ง 3 ชีต และเลือกปรับแต่งคอลัมน์/ตัวกรองได้อิสระ'
  };

  var MAINT_LABEL_MAP = {
    report_repair: 'แจ้งซ่อม (ชำรุด)',
    repair_done: 'ซ่อมเสร็จแล้ว',
    replace_new: 'เปลี่ยนใหม่',
    degraded: 'ซ่อมไม่ได้ (เสื่อมสภาพ)',
    mark_missing: 'สูญหาย'
  };

  var EXPORT_COLUMNS = [
    { key: 'pole_code', label: 'รหัสเสา', defaultOn: true },
    { key: 'community', label: 'ชุมชน', defaultOn: true },
    { key: 'name', label: 'ชื่อจุดติดตั้ง', defaultOn: true },
    { key: 'device_type', label: 'ประเภทอุปกรณ์', defaultOn: true },
    { key: 'location_type', label: 'ตำแหน่งติดตั้ง', defaultOn: true },
    { key: 'status', label: 'สถานะปัจจุบัน', defaultOn: true },
    { key: 'coordinates', label: 'พิกัด GPS', defaultOn: true },
    { key: 'note', label: 'หมายเหตุ', defaultOn: true },
    { key: 'photo_status', label: 'รูปภาพประกอบ', defaultOn: true },
    { key: 'repair_counts', label: 'ประวัติซ่อม (ครั้ง)', defaultOn: false },
    { key: 'last_repair_reported', label: 'แจ้งซ่อมล่าสุด', defaultOn: false },
    { key: 'last_repair_done', label: 'ซ่อมเสร็จล่าสุด', defaultOn: false },
    { key: 'last_replaced', label: 'เปลี่ยนใหม่ล่าสุด', defaultOn: false },
    { key: 'created_info', label: 'ผู้สำรวจครั้งแรก', defaultOn: true },
    { key: 'created_at', label: 'วันที่สำรวจ (พ.ศ.)', defaultOn: true },
    { key: 'updated_info', label: 'ผู้แก้ไขล่าสุด', defaultOn: false },
    { key: 'updated_at', label: 'วันที่แก้ไขล่าสุด', defaultOn: false }
  ];

  var isFile = window.location.protocol === 'file:';
  var API_BASE = isFile
    ? 'http://127.0.0.1:3406/polemap/api'
    : (window.location.pathname.startsWith('/polemap') ? '/polemap/api' : '/api');

  var printData = [];
  var printInitialized = false;
  var previewLimit = 30;
  var lastFiltered = [];
  var lastDownloadBlobUrl = null;
  var lastDownloadFilename = '';
  var selectedReportType = 'master';
  var onlyWithHistory = false;
  var excludedIds = {};

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function normalizeLocationType(loc) {
    if (!loc || loc === 'เสา (Pole)' || loc === 'เสาเทศบาล') return 'เสาไฟ';
    return String(loc).trim();
  }

  function normalizeDeviceType(dev) {
    return dev ? String(dev).trim() : 'ลำโพง';
  }

  function normalizeStatus(st) {
    var s = st ? String(st).trim() : 'ใช้งานได้';
    return s === 'เสื่อมสภาพ' ? 'ซ่อมไม่ได้' : s;
  }

  function normalizeCommunity(comm) {
    return comm ? String(comm).trim() : 'ไม่ระบุชุมชน';
  }

  function extractPoleCodeNum(code) {
    var m = String(code || '').match(/(\d+)/);
    return m ? parseInt(m[1], 10) : 999999;
  }

  function getCommunityRank(comm) {
    var idx = OFFICIAL_COMMUNITIES.indexOf(comm);
    return idx === -1 ? 999 : idx;
  }

  function getStatusSeverityRank(st) {
    var s = normalizeStatus(st);
    if (s === 'ซ่อมไม่ได้') return 0;
    if (s === 'ชำรุด') return 1;
    if (s === 'สูญหาย') return 2;
    return 3;
  }

  function parseThaiDateParts(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.trim();
    if (!s) return null;
    var day = 0, month = 0, year = 0;

    var m1 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m1) {
      day = parseInt(m1[1], 10);
      month = parseInt(m1[2], 10);
      year = parseInt(m1[3], 10);
    } else {
      var m2 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (!m2) return null;
      year = parseInt(m2[1], 10);
      month = parseInt(m2[2], 10);
      day = parseInt(m2[3], 10);
    }
    if (year > 0 && year < 2400) year += 543;
    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2400) return null;
    return { day: day, month: month, yearBE: year, sortVal: (year * 10000) + (month * 100) + day };
  }

  function getItemDates(item, mode) {
    var c = parseThaiDateParts(item.created_at || '');
    var u = parseThaiDateParts(item.updated_at || '');
    if (mode === 'updated') return u ? [u] : [];
    if (mode === 'any') {
      var arr = [];
      if (c) arr.push(c);
      if (u) arr.push(u);
      return arr;
    }
    if (mode === 'maintenance') {
      var logs = Array.isArray(item.maintenance_logs) ? item.maintenance_logs : [];
      return logs.map(function (l) { return parseThaiDateParts(l.timestamp || l.recorded_at || ''); }).filter(Boolean);
    }
    if (c) return [c];
    if (u) return [u];
    return [];
  }

  function getDaysInThaiMonth(yearBE, monthNum) {
    if (!monthNum) return 31;
    var yearCE = yearBE ? (yearBE - 543) : 2024;
    return new Date(yearCE, monthNum, 0).getDate();
  }

  function getMonthShort(mNum) {
    var m = THAI_MONTHS[mNum - 1];
    return m ? m.short : String(mNum);
  }

  function populateSelectPreserve(selectEl, defaultLabel, items) {
    if (!selectEl) return;
    var prev = selectEl.value;
    selectEl.innerHTML = '';
    selectEl.add(new Option(defaultLabel, ''));
    items.forEach(function (it) {
      var val = typeof it === 'object' ? it.value : it;
      var lbl = typeof it === 'object' ? it.label : it;
      selectEl.add(new Option(lbl, val));
    });
    if (prev && Array.prototype.some.call(selectEl.options, function (o) { return o.value === prev; })) {
      selectEl.value = prev;
    }
  }

  /* ========================================================================
     1. COLLAPSIBLE PANELS (FILTER BAR & ADVANCED SHEETS/COLUMNS DRAWER)
     ======================================================================== */
  window.togglePrintFilterPanel = function (ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    var bar = document.getElementById('print-filter-bar');
    var btn = document.getElementById('btn-toggle-print-filter');
    if (!bar || !btn) return;
    var collapsed = bar.classList.toggle('is-collapsed');
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    btn.innerHTML = collapsed
      ? '<i class="fas fa-sliders"></i> แสดงตัวกรอง'
      : '<i class="fas fa-chevron-up toggle-chevron"></i> ซ่อนตัวกรอง';
    updatePrintFilterSummary();
  };

  window.togglePrintAdvancedPanel = function (ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    var bar = document.getElementById('print-advanced-bar');
    var btn = document.getElementById('btn-toggle-print-adv');
    if (!bar || !btn) return;
    var collapsed = bar.classList.toggle('is-collapsed');
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    btn.innerHTML = collapsed
      ? '<i class="fas fa-sliders"></i> ปรับแต่งชีต/คอลัมน์'
      : '<i class="fas fa-chevron-up toggle-chevron"></i> ซ่อนตั้งค่า';
  };

  function updateAdvancedSummaryBadge() {
    var badge = document.getElementById('print-adv-summary');
    if (!badge) return;
    var sheets = [];
    if ((document.getElementById('print-sheet-summary') || {}).checked) sheets.push('สรุปภาพรวม');
    if ((document.getElementById('print-sheet-detail') || {}).checked) sheets.push('รายละเอียด');
    if ((document.getElementById('print-sheet-history') || {}).checked) sheets.push('ประวัติซ่อม');
    var colCount = document.querySelectorAll('.print-col-chk:checked').length;
    badge.textContent = (sheets.length > 0 ? sheets.join(' + ') : 'ยังไม่เลือกชีต') + ' • ' + colCount + ' คอลัมน์';
  }

  /* ========================================================================
     2. SMART REPORT TYPE PRESETS (6 CLEAN PILLS)
     ======================================================================== */
  function setCheckedColumns(keyList) {
    var set = {};
    keyList.forEach(function (k) { set[k] = true; });
    Array.prototype.forEach.call(document.querySelectorAll('.print-col-chk'), function (chk) {
      chk.checked = Boolean(set[chk.value]);
    });
  }

  function setSheetToggles(summaryOn, detailOn, historyOn) {
    var s1 = document.getElementById('print-sheet-summary');
    var s2 = document.getElementById('print-sheet-detail');
    var s3 = document.getElementById('print-sheet-history');
    if (s1) s1.checked = Boolean(summaryOn);
    if (s2) s2.checked = Boolean(detailOn);
    if (s3) s3.checked = Boolean(historyOn);
  }

  window.selectPrintReportType = function (typeKey) {
    selectedReportType = typeKey || 'master';
    Array.prototype.forEach.call(document.querySelectorAll('.print-rtype-pill'), function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-report-type') === selectedReportType);
    });

    onlyWithHistory = false;
    excludedIds = {};
    previewLimit = 30;

    var stEl = document.getElementById('print-filter-status');
    var dfEl = document.getElementById('print-filter-date-field');
    var maEl = document.getElementById('print-filter-maint');
    if (stEl) stEl.value = '';
    if (dfEl) dfEl.value = 'created';
    if (maEl) maEl.value = '';

    if (selectedReportType === 'master') {
      setSheetToggles(true, true, false);
      window.setPrintColumnsPreset('default');
    } else if (selectedReportType === 'repair_queue') {
      if (stEl) stEl.value = 'ชำรุด';
      setSheetToggles(true, true, true);
      setCheckedColumns(['pole_code', 'community', 'name', 'device_type', 'location_type', 'status', 'coordinates', 'note', 'repair_counts', 'last_repair_reported']);
    } else if (selectedReportType === 'maintenance_history') {
      onlyWithHistory = true;
      if (dfEl) dfEl.value = 'maintenance';
      setSheetToggles(true, true, true);
      setCheckedColumns(['pole_code', 'community', 'name', 'device_type', 'status', 'repair_counts', 'last_repair_reported', 'last_repair_done', 'last_replaced']);
    } else if (selectedReportType === 'degraded_missing') {
      if (stEl) stEl.value = '__DEGRADED_MISSING__';
      setSheetToggles(true, true, true);
      setCheckedColumns(['pole_code', 'community', 'name', 'device_type', 'location_type', 'status', 'coordinates', 'note', 'repair_counts', 'updated_info', 'updated_at']);
    } else if (selectedReportType === 'executive_kpi') {
      setSheetToggles(true, false, false);
      window.setPrintColumnsPreset('default');
    } else if (selectedReportType === 'custom') {
      setSheetToggles(true, true, true);
      window.setPrintColumnsPreset('all');
      var advBar = document.getElementById('print-advanced-bar');
      if (advBar && advBar.classList.contains('is-collapsed')) {
        window.togglePrintAdvancedPanel();
      }
    }

    var descEl = document.getElementById('print-rtype-desc-text');
    if (descEl) {
      descEl.textContent = REPORT_DESC_MAP[selectedReportType] || REPORT_DESC_MAP.master;
    }

    updateAdvancedSummaryBadge();
    window.renderPrintPreview();
  };

  /* ========================================================================
     3. DROPDOWN BUILDERS & COLUMN CHECKBOXES
     ======================================================================== */
  function rebuildPrintOptions() {
    var commList = OFFICIAL_COMMUNITIES.slice();
    var devList = DEFAULT_DEVICE_TYPES.slice();
    var locList = DEFAULT_LOCATION_TYPES.slice();
    var yearSet = {};

    printData.forEach(function (item) {
      var c = normalizeCommunity(item.community);
      if (commList.indexOf(c) === -1) commList.push(c);
      var d = normalizeDeviceType(item.device_type);
      if (devList.indexOf(d) === -1) devList.push(d);
      var l = normalizeLocationType(item.location_type);
      if (locList.indexOf(l) === -1) locList.push(l);

      var cd = parseThaiDateParts(item.created_at || '');
      if (cd) yearSet[cd.yearBE] = true;
      var ud = parseThaiDateParts(item.updated_at || '');
      if (ud) yearSet[ud.yearBE] = true;
      if (Array.isArray(item.maintenance_logs)) {
        item.maintenance_logs.forEach(function (lg) {
          var md = parseThaiDateParts(lg.timestamp || lg.recorded_at || '');
          if (md) yearSet[md.yearBE] = true;
        });
      }
    });

    var years = Object.keys(yearSet).map(Number).sort(function (a, b) { return b - a; });
    if (years.length === 0) years.push(new Date().getFullYear() + 543);

    populateSelectPreserve(document.getElementById('print-filter-community'), 'ชุมชน: ทั้งหมด', commList);
    populateSelectPreserve(document.getElementById('print-filter-device'), 'ประเภทอุปกรณ์: ทั้งหมด', devList);
    populateSelectPreserve(document.getElementById('print-filter-location'), 'ตำแหน่งติดตั้ง: ทั้งหมด', locList);
    populateSelectPreserve(
      document.getElementById('print-filter-year'),
      'ปี (พ.ศ.): ทั้งหมด',
      years.map(function (y) { return { value: String(y), label: 'พ.ศ. ' + y }; })
    );
    populateSelectPreserve(
      document.getElementById('print-filter-month'),
      'เดือน: ทั้งหมด',
      THAI_MONTHS.map(function (m) {
        return { value: String(m.num), label: m.full + ' (' + String(m.num).padStart(2, '0') + ')' };
      })
    );
    refreshPrintDayOptions();
  }

  function refreshPrintDayOptions() {
    var yEl = document.getElementById('print-filter-year');
    var mEl = document.getElementById('print-filter-month');
    var dEl = document.getElementById('print-filter-day');
    if (!dEl) return;
    var yr = yEl && yEl.value ? parseInt(yEl.value, 10) : 0;
    var mo = mEl && mEl.value ? parseInt(mEl.value, 10) : 0;
    var maxDays = getDaysInThaiMonth(yr, mo);
    var days = [];
    for (var i = 1; i <= maxDays; i++) {
      days.push({ value: String(i), label: 'วันที่ ' + i });
    }
    populateSelectPreserve(dEl, 'วัน: ทั้งหมด', days);
  }

  function buildColumnCheckboxes() {
    var wrap = document.getElementById('print-columns-grid');
    if (!wrap || wrap.children.length > 0) return;
    wrap.innerHTML = EXPORT_COLUMNS.map(function (col) {
      return '<label class="print-check-item">' +
        '<input type="checkbox" class="print-col-chk" value="' + col.key + '"' + (col.defaultOn ? ' checked' : '') + '>' +
        '<span>' + escapeHtml(col.label) + '</span>' +
      '</label>';
    }).join('');

    Array.prototype.forEach.call(wrap.querySelectorAll('.print-col-chk'), function (chk) {
      chk.addEventListener('change', updateAdvancedSummaryBadge);
    });
  }

  window.setPrintColumnsPreset = function (mode) {
    Array.prototype.forEach.call(document.querySelectorAll('.print-col-chk'), function (chk) {
      if (mode === 'all') {
        chk.checked = true;
      } else {
        var def = EXPORT_COLUMNS.find(function (c) { return c.key === chk.value; });
        chk.checked = def ? def.defaultOn : true;
      }
    });
    updateAdvancedSummaryBadge();
  };

  /* ========================================================================
     4. FILTER, SORT & SUMMARY EVALUATION
     ======================================================================== */
  function getPrintFilterPayload() {
    var commVal = (document.getElementById('print-filter-community') || {}).value || '';
    var devVal = (document.getElementById('print-filter-device') || {}).value || '';
    var statVal = (document.getElementById('print-filter-status') || {}).value || '';
    var locVal = (document.getElementById('print-filter-location') || {}).value || '';
    var maintVal = (document.getElementById('print-filter-maint') || {}).value || '';

    var statuses = [];
    if (statVal === '__DEGRADED_MISSING__') statuses = ['ซ่อมไม่ได้', 'สูญหาย'];
    else if (statVal === '__UNUSABLE_ALL__') statuses = ['ชำรุด', 'ซ่อมไม่ได้', 'สูญหาย'];
    else if (statVal) statuses = [statVal];

    return {
      reportType: selectedReportType,
      onlyWithHistory: onlyWithHistory,
      sortBy: (document.getElementById('print-sort-by') || {}).value || 'community_code',
      search: ((document.getElementById('print-search') || {}).value || '').trim(),
      communities: commVal ? [commVal] : [],
      deviceTypes: devVal ? [devVal] : [],
      statuses: statuses,
      locationTypes: locVal ? [locVal] : [],
      maintenanceActions: maintVal ? [maintVal] : [],
      photoFilter: (document.getElementById('print-filter-photo') || {}).value || 'all',
      year: (document.getElementById('print-filter-year') || {}).value || '',
      month: (document.getElementById('print-filter-month') || {}).value || '',
      day: (document.getElementById('print-filter-day') || {}).value || '',
      dateField: (document.getElementById('print-filter-date-field') || {}).value || 'created'
    };
  }

  function updatePrintFilterSummary() {
    var f = getPrintFilterPayload();
    var chips = [];
    if (f.search) chips.push({ icon: 'fa-magnifying-glass', text: 'คำค้น: ' + f.search });
    if (f.communities.length > 0) chips.push({ icon: 'fa-map-pin', text: 'ชุมชน: ' + f.communities.join(', ') });
    if (f.deviceTypes.length > 0) chips.push({ icon: 'fa-tower-broadcast', text: 'อุปกรณ์: ' + f.deviceTypes.join(', ') });
    if (f.statuses.length > 0) chips.push({ icon: 'fa-heart-pulse', text: 'สถานะ: ' + f.statuses.join(', ') });
    if (f.locationTypes.length > 0) chips.push({ icon: 'fa-thumbtack', text: 'ตำแหน่ง: ' + f.locationTypes.join(', ') });
    if (f.maintenanceActions.length > 0) {
      chips.push({ icon: 'fa-screwdriver-wrench', text: 'ประวัติ: ' + (MAINT_LABEL_MAP[f.maintenanceActions[0]] || f.maintenanceActions[0]) });
    }
    if (f.onlyWithHistory) chips.push({ icon: 'fa-clock-rotate-left', text: 'เฉพาะมีประวัติซ่อม' });
    if (f.photoFilter === 'with_photo') chips.push({ icon: 'fa-camera', text: 'มีรูปภาพแล้ว' });
    else if (f.photoFilter === 'without_photo') chips.push({ icon: 'fa-camera', text: 'ยังไม่มีรูปภาพ' });
    if (f.year) chips.push({ icon: 'fa-calendar', text: 'พ.ศ. ' + f.year });
    if (f.month) chips.push({ icon: 'fa-calendar-days', text: 'เดือน: ' + getMonthShort(parseInt(f.month, 10)) });
    if (f.day) chips.push({ icon: 'fa-calendar-day', text: 'วันที่ ' + f.day });
    if (f.dateField === 'updated') chips.push({ icon: 'fa-clock-rotate-left', text: 'อ้างอิง: วันที่แก้ไขล่าสุด' });
    else if (f.dateField === 'maintenance') chips.push({ icon: 'fa-screwdriver-wrench', text: 'อ้างอิง: วันที่ซ่อมบำรุง' });

    var badge = document.getElementById('print-filter-active-badge');
    var resetBtn = document.getElementById('btn-reset-print-filter');
    var strip = document.getElementById('print-filter-chips');

    if (badge) {
      badge.textContent = 'กรองอยู่ ' + chips.length;
      badge.classList.toggle('is-visible', chips.length > 0);
    }
    if (resetBtn) {
      resetBtn.classList.toggle('is-visible', chips.length > 0);
    }
    if (strip) {
      if (chips.length > 0) {
        strip.innerHTML = chips.map(function (c) {
          return '<span class="filter-chip"><i class="fas ' + c.icon + '"></i>' + escapeHtml(c.text) + '</span>';
        }).join('');
        strip.classList.add('has-chips');
      } else {
        strip.innerHTML = '';
        strip.classList.remove('has-chips');
      }
    }
  }

  function sortItemsClient(list, sortBy) {
    var mode = sortBy || 'community_code';
    return list.slice().sort(function (a, b) {
      var cA = normalizeCommunity(a.community);
      var cB = normalizeCommunity(b.community);
      var numA = extractPoleCodeNum(a.pole_code);
      var numB = extractPoleCodeNum(b.pole_code);

      if (mode === 'pole_code') {
        if (numA !== numB) return numA - numB;
        return String(a.name || '').localeCompare(String(b.name || ''), 'th', { numeric: true });
      }
      if (mode === 'status') {
        var sA = getStatusSeverityRank(normalizeStatus(a.status));
        var sB = getStatusSeverityRank(normalizeStatus(b.status));
        if (sA !== sB) return sA - sB;
        if (getCommunityRank(cA) !== getCommunityRank(cB)) return getCommunityRank(cA) - getCommunityRank(cB);
        return numA - numB;
      }
      if (mode === 'date_desc') {
        var dA = parseThaiDateParts(a.created_at || a.updated_at || '');
        var dB = parseThaiDateParts(b.created_at || b.updated_at || '');
        var vA = dA ? dA.sortVal : 0;
        var vB = dB ? dB.sortVal : 0;
        if (vA !== vB) return vB - vA;
        return numA - numB;
      }
      var rA = getCommunityRank(cA);
      var rB = getCommunityRank(cB);
      if (rA !== rB) return rA - rB;
      var cmp = cA.localeCompare(cB, 'th', { numeric: true });
      if (cmp !== 0) return cmp;
      if (numA !== numB) return numA - numB;
      return String(a.name || '').localeCompare(String(b.name || ''), 'th', { numeric: true });
    });
  }

  function filterPrintItems(f) {
    var q = f.search.toLowerCase();
    var targetYear = f.year ? parseInt(f.year, 10) : 0;
    var targetMonth = f.month ? parseInt(f.month, 10) : 0;
    var targetDay = f.day ? parseInt(f.day, 10) : 0;
    var hasDateFilter = Boolean(targetYear || targetMonth || targetDay);

    var filtered = printData.filter(function (item) {
      var comm = normalizeCommunity(item.community);
      var dev = normalizeDeviceType(item.device_type);
      var st = normalizeStatus(item.status);
      var loc = normalizeLocationType(item.location_type);
      var hasPhoto = Boolean(item.Image || item.image || item.image_url);
      var logs = Array.isArray(item.maintenance_logs) ? item.maintenance_logs : [];

      if (f.communities.length > 0 && f.communities.indexOf(comm) === -1) return false;
      if (f.deviceTypes.length > 0 && f.deviceTypes.indexOf(dev) === -1) return false;
      if (f.statuses.length > 0 && f.statuses.indexOf(st) === -1) return false;
      if (f.locationTypes.length > 0 && f.locationTypes.indexOf(loc) === -1) return false;
      if (f.photoFilter === 'with_photo' && !hasPhoto) return false;
      if (f.photoFilter === 'without_photo' && hasPhoto) return false;

      if (f.onlyWithHistory && logs.length === 0) return false;
      if (f.maintenanceActions.length > 0) {
        var hasAct = logs.some(function (l) { return f.maintenanceActions.indexOf(String(l.action || '')) !== -1; });
        if (!hasAct) return false;
      }

      if (hasDateFilter || f.dateField === 'updated' || f.dateField === 'maintenance') {
        var dates = getItemDates(item, f.dateField);
        if (dates.length === 0) return false;
        if (hasDateFilter) {
          var matched = dates.some(function (dt) {
            if (targetYear && dt.yearBE !== targetYear) return false;
            if (targetMonth && dt.month !== targetMonth) return false;
            if (targetDay && dt.day !== targetDay) return false;
            return true;
          });
          if (!matched) return false;
        }
      }

      if (q) {
        var creator = item.created_by_name || (typeof window.getSafeUserName === 'function' ? window.getSafeUserName(item.created_by) : '');
        var logHay = logs.map(function (l) { return (l.action_label || '') + ' ' + (l.note || '') + ' ' + (l.actor_name || ''); }).join(' ');
        var hay = [item.pole_code, item.name, comm, dev, loc, st, item.note, creator, logHay].join(' ').toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    return sortItemsClient(filtered, f.sortBy);
  }

  function getSelectedItemsFromFiltered(filtered) {
    return filtered.filter(function (item) {
      return !excludedIds[String(item.id)];
    });
  }

  /* ========================================================================
     5. LIVE HERO COUNTER & PREVIEW TABLE
     ======================================================================== */
  window.renderPrintPreview = function () {
    try {
      var f = getPrintFilterPayload();
      updatePrintFilterSummary();
      updateAdvancedSummaryBadge();

      var filtered = filterPrintItems(f);
      lastFiltered = filtered;

      var selected = getSelectedItemsFromFiltered(filtered);
      var okCount = 0, degradedCount = 0, brokenCount = 0, missingCount = 0;
      var commSet = {};
      selected.forEach(function (it) {
        var st = normalizeStatus(it.status);
        if (st === 'ใช้งานได้') okCount++;
        else if (st === 'ชำรุด') brokenCount++;
        else if (st === 'ซ่อมไม่ได้') degradedCount++;
        else if (st === 'สูญหาย') missingCount++;
        commSet[normalizeCommunity(it.community)] = true;
      });

      var countPill = document.getElementById('print-hero-count-pill');
      if (countPill) {
        countPill.textContent = selected.length === filtered.length
          ? 'พร้อมส่งออก ' + selected.length.toLocaleString('th-TH') + ' รายการ'
          : 'เลือก ' + selected.length.toLocaleString('th-TH') + ' / ' + filtered.length.toLocaleString('th-TH') + ' รายการ';
      }

      var pillsEl = document.getElementById('print-export-stat-pills');
      if (pillsEl) {
        pillsEl.innerHTML =
          '<span class="print-stat-dot s-comm">' + Object.keys(commSet).length + ' ชุมชน</span>' +
          '<span class="print-stat-dot s-ok">ใช้งานได้ ' + okCount.toLocaleString('th-TH') + '</span>' +
          '<span class="print-stat-dot s-bad">ชำรุด ' + brokenCount.toLocaleString('th-TH') + '</span>' +
          '<span class="print-stat-dot s-degraded">ซ่อมไม่ได้ ' + degradedCount.toLocaleString('th-TH') + '</span>' +
          '<span class="print-stat-dot s-miss">สูญหาย ' + missingCount.toLocaleString('th-TH') + '</span>';
      }

      var btnExport = document.getElementById('btn-export-excel');
      if (btnExport) {
        btnExport.disabled = selected.length === 0;
      }

      var masterChk = document.getElementById('print-check-all');
      if (masterChk) {
        masterChk.checked = filtered.length > 0 && selected.length === filtered.length;
        masterChk.indeterminate = selected.length > 0 && selected.length < filtered.length;
      }

      var previewMeta = document.getElementById('print-preview-meta');
      if (previewMeta) {
        var shown = Math.min(previewLimit, filtered.length);
        previewMeta.textContent = filtered.length > 0
          ? 'แสดงตัวอย่าง ' + shown.toLocaleString('th-TH') + ' จาก ' + filtered.length.toLocaleString('th-TH') + ' รายการ (ติ๊กเลือกไว้ ' + selected.length.toLocaleString('th-TH') + ' รายการ)'
          : 'ไม่พบข้อมูลตามเงื่อนไขตัวกรองที่เลือก';
      }

      var tbody = document.getElementById('print-preview-tbody');
      if (!tbody) return;

      if (filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="kpi-table-empty">ไม่พบข้อมูลตามเงื่อนไขตัวกรองที่เลือก</td></tr>';
      } else {
        var slice = filtered.slice(0, previewLimit);
        tbody.innerHTML = slice.map(function (item, idx) {
          var idStr = String(item.id);
          var isChecked = !excludedIds[idStr];
          var st = normalizeStatus(item.status);
          var stCls = st === 'ใช้งานได้' ? 'st-ok' : (st === 'ชำรุด' ? 'st-bad' : (st === 'ซ่อมไม่ได้' ? 'st-degraded' : 'st-miss'));
          var dateShort = (item.created_at || '-').split(' ')[0];
          return '<tr>' +
            '<td class="col-chk"><input type="checkbox" class="print-row-chk" data-id="' + escapeHtml(idStr) + '"' + (isChecked ? ' checked' : '') + '></td>' +
            '<td>' + (idx + 1) + '</td>' +
            '<td>' + escapeHtml(item.pole_code || '-') + '</td>' +
            '<td class="comm-name-cell">' + escapeHtml(item.name || '-') + '</td>' +
            '<td>' + escapeHtml(normalizeCommunity(item.community)) + '</td>' +
            '<td><span class="kpi-dev-tag">' + escapeHtml(normalizeDeviceType(item.device_type)) + '</span></td>' +
            '<td><span class="print-status-badge ' + stCls + '">' + escapeHtml(st) + '</span></td>' +
            '<td>' + escapeHtml(dateShort) + '</td>' +
          '</tr>';
        }).join('');

        Array.prototype.forEach.call(tbody.querySelectorAll('.print-row-chk'), function (chk) {
          chk.addEventListener('change', function () {
            var idStr = chk.getAttribute('data-id');
            if (chk.checked) delete excludedIds[idStr];
            else excludedIds[idStr] = true;
            window.renderPrintPreview();
          });
        });
      }

      var moreWrap = document.getElementById('print-load-more-wrap');
      if (moreWrap) {
        moreWrap.classList.toggle('is-visible', filtered.length > previewLimit);
      }
    } catch (err) {
      console.error('Print preview render error:', err);
    }
  };

  window.toggleAllPrintRows = function (checked) {
    if (checked) {
      lastFiltered.forEach(function (it) { delete excludedIds[String(it.id)]; });
    } else {
      lastFiltered.forEach(function (it) { excludedIds[String(it.id)] = true; });
    }
    window.renderPrintPreview();
  };

  window.showMorePrintPreview = function (all) {
    previewLimit = all ? Math.max(lastFiltered.length, 500) : (previewLimit + 50);
    window.renderPrintPreview();
  };

  window.onPrintDateFilterChange = function () {
    refreshPrintDayOptions();
    excludedIds = {};
    previewLimit = 30;
    window.renderPrintPreview();
  };

  window.resetPrintFilters = function (ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    onlyWithHistory = false;
    excludedIds = {};
    previewLimit = 30;

    [
      'print-search', 'print-filter-community', 'print-filter-device',
      'print-filter-status', 'print-filter-location', 'print-filter-maint',
      'print-filter-year', 'print-filter-month', 'print-filter-day'
    ].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '';
    });

    var ph = document.getElementById('print-filter-photo');
    if (ph) ph.value = 'all';
    var df = document.getElementById('print-filter-date-field');
    if (df) df.value = 'created';
    var sb = document.getElementById('print-sort-by');
    if (sb) sb.value = 'community_code';

    refreshPrintDayOptions();
    window.selectPrintReportType('master');
  };

  window.copyKpiFiltersToPrint = function () {
    onlyWithHistory = false;
    excludedIds = {};
    previewLimit = 30;

    var pairs = [
      ['kpi-filter-community', 'print-filter-community'],
      ['kpi-filter-device-type', 'print-filter-device'],
      ['kpi-filter-status', 'print-filter-status'],
      ['kpi-filter-location-type', 'print-filter-location'],
      ['kpi-filter-year', 'print-filter-year'],
      ['kpi-filter-month', 'print-filter-month'],
      ['kpi-filter-date-field', 'print-filter-date-field']
    ];
    pairs.forEach(function (pair) {
      var src = document.getElementById(pair[0]);
      var dst = document.getElementById(pair[1]);
      if (src && dst) dst.value = src.value;
    });
    refreshPrintDayOptions();
    var kDay = document.getElementById('kpi-filter-day');
    var pDay = document.getElementById('print-filter-day');
    if (kDay && pDay) pDay.value = kDay.value;

    window.renderPrintPreview();
    if (typeof window.showToast === 'function') {
      window.showToast('ดึงตัวกรองจากหน้า KPI เรียบร้อยแล้ว');
    }
  };

  /* ========================================================================
     6. AUTHENTICATED EXCEL (.XLSX) DOWNLOAD ENGINE
     ======================================================================== */
  function triggerBlobDownload(url, filename) {
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'POLE_MAP_Report.xlsx';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { a.remove(); }, 100);
  }

  window.clearPrintExportCache = function () {
    if (lastDownloadBlobUrl) {
      try { URL.revokeObjectURL(lastDownloadBlobUrl); } catch (_) {}
      lastDownloadBlobUrl = null;
    }
    lastDownloadFilename = '';
    var box = document.getElementById('export-success-box');
    if (box) box.classList.remove('is-visible');
  };

  window.redownloadLastExcel = function () {
    var tok = sessionStorage.getItem('polemap_token') || localStorage.getItem('polemap_token') || '';
    if ((typeof currentUser === 'undefined' || !currentUser) || !tok) {
      if (typeof window.showToast === 'function') window.showToast('กรุณาเข้าสู่ระบบก่อนดาวน์โหลดรายงาน');
      if (typeof window.openLoginModal === 'function') window.openLoginModal();
      return;
    }
    if (!lastDownloadBlobUrl || !lastDownloadFilename) {
      window.exportPoleMapExcel();
      return;
    }
    triggerBlobDownload(lastDownloadBlobUrl, lastDownloadFilename);
  };

  window.exportPoleMapExcel = async function () {
    var token = sessionStorage.getItem('polemap_token') || localStorage.getItem('polemap_token') || '';
    if ((typeof currentUser === 'undefined' || !currentUser) || !token) {
      if (typeof window.showToast === 'function') {
        window.showToast('กรุณา Login เจ้าหน้าที่ก่อนส่งออกไฟล์รายงาน Excel');
      }
      if (typeof window.openLoginModal === 'function') {
        window.openLoginModal();
      }
      return;
    }

    var selected = getSelectedItemsFromFiltered(lastFiltered);
    if (selected.length === 0) {
      if (typeof Swal !== 'undefined') {
        Swal.fire({ icon: 'warning', title: 'ไม่มีรายการที่เลือก', text: 'กรุณาเลือกข้อมูลอย่างน้อย 1 รายการก่อนส่งออกเป็นไฟล์ Excel' });
      }
      return;
    }

    var includeSummary = (document.getElementById('print-sheet-summary') || {}).checked !== false;
    var includeDetail = (document.getElementById('print-sheet-detail') || {}).checked !== false;
    var includeHistory = Boolean((document.getElementById('print-sheet-history') || {}).checked);

    if (!includeSummary && !includeDetail && !includeHistory) {
      if (typeof Swal !== 'undefined') {
        Swal.fire({ icon: 'warning', title: 'กรุณาเลือกชีตอย่างน้อย 1 ชีต', text: 'เลือกชีต "สรุปภาพรวม", "รายการรายละเอียด" หรือ "ประวัติการซ่อมบำรุง"' });
      }
      return;
    }

    var selectedCols = [];
    Array.prototype.forEach.call(document.querySelectorAll('.print-col-chk:checked'), function (chk) {
      selectedCols.push(chk.value);
    });
    if (includeDetail && selectedCols.length === 0) {
      if (typeof Swal !== 'undefined') {
        Swal.fire({ icon: 'warning', title: 'กรุณาเลือกคอลัมน์อย่างน้อย 1 คอลัมน์', text: 'เลือกข้อมูลคอลัมน์ที่ต้องการแสดงในชีตรายละเอียด' });
      }
      return;
    }

    var payload = getPrintFilterPayload();
    payload.sheets = { summary: includeSummary, detail: includeDetail, history: includeHistory };
    payload.columns = selectedCols;
    if (selected.length < lastFiltered.length) {
      payload.selectedIds = selected.map(function (it) { return String(it.id); });
    }

    var btn = document.getElementById('btn-export-excel');
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> กำลังจัดรูปแบบไฟล์ Excel...';
    }

    try {
      var res = await fetch(API_BASE + '/reports/export-excel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': 'Bearer ' + token
        },
        body: JSON.stringify(payload)
      });

      if (res.status === 401) {
        if (typeof window.openLoginModal === 'function') window.openLoginModal();
        throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้งก่อนส่งออกไฟล์ Excel');
      }

      if (!res.ok) {
        var errMsg = 'ไม่สามารถสร้างไฟล์ Excel ได้';
        try {
          var errJson = await res.json();
          if (errJson && errJson.error) errMsg = errJson.error;
        } catch (_) {}
        throw new Error(errMsg);
      }

      var blob = await res.blob();
      var disp = res.headers.get('Content-Disposition') || '';
      var matchFn = disp.match(/filename="?([^"]+)"?/i);
      var filename = res.headers.get('X-Export-Filename') || (matchFn && matchFn[1]) || 'POLE_MAP_Report.xlsx';
      var countHeader = res.headers.get('X-Export-Count') || String(selected.length);

      if (lastDownloadBlobUrl) {
        try { URL.revokeObjectURL(lastDownloadBlobUrl); } catch (_) {}
      }
      lastDownloadBlobUrl = URL.createObjectURL(blob);
      lastDownloadFilename = filename;

      triggerBlobDownload(lastDownloadBlobUrl, filename);

      var box = document.getElementById('export-success-box');
      var info = document.getElementById('export-success-info');
      if (info) {
        info.innerHTML = '<i class="fas fa-circle-check"></i> สร้างไฟล์ <strong>' + escapeHtml(filename) + '</strong> (' + Number(countHeader).toLocaleString('th-TH') + ' รายการ) เรียบร้อยแล้ว';
      }
      if (box) box.classList.add('is-visible');

      if (typeof window.showToast === 'function') {
        window.showToast('ดาวน์โหลดไฟล์ Excel (' + countHeader + ' รายการ) เรียบร้อยแล้ว');
      }
    } catch (err) {
      console.error('Export Excel error:', err);
      if (typeof Swal !== 'undefined') {
        Swal.fire({ icon: 'error', title: 'ส่งออก Excel ไม่สำเร็จ', text: err.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ' });
      }
    } finally {
      if (btn) {
        btn.disabled = getSelectedItemsFromFiltered(lastFiltered).length === 0;
        btn.innerHTML = '<i class="fas fa-file-excel"></i> ส่งออกไฟล์ Excel (.xlsx)';
      }
    }
  };

  window.generateReport = window.exportPoleMapExcel;

  /* ========================================================================
     7. DATA SYNC & TAB LIFECYCLE
     ======================================================================== */
  window.syncPoleMapPrintData = function (data) {
    printData = Array.isArray(data) ? data.slice() : [];
    buildColumnCheckboxes();
    rebuildPrintOptions();
    window.renderPrintPreview();
  };

  window.onPrintTabShown = function () {
    if (!printInitialized) initPrintBindings();
    if (printData.length === 0 && typeof allData !== 'undefined' && Array.isArray(allData) && allData.length > 0) {
      window.syncPoleMapPrintData(allData);
    } else {
      window.renderPrintPreview();
    }
  };

  function initPrintBindings() {
    if (printInitialized) return;
    printInitialized = true;
    buildColumnCheckboxes();

    var searchEl = document.getElementById('print-search');
    if (searchEl) {
      searchEl.addEventListener('input', function () {
        excludedIds = {};
        previewLimit = 30;
        window.renderPrintPreview();
      });
    }

    [
      'print-filter-community', 'print-filter-device', 'print-filter-status',
      'print-filter-location', 'print-filter-maint', 'print-filter-photo',
      'print-filter-day', 'print-filter-date-field', 'print-sort-by'
    ].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('change', function () {
          excludedIds = {};
          previewLimit = 30;
          window.renderPrintPreview();
        });
      }
    });

    ['print-filter-year', 'print-filter-month'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', window.onPrintDateFilterChange);
    });

    ['print-sheet-summary', 'print-sheet-detail', 'print-sheet-history'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', updateAdvancedSummaryBadge);
    });

    updateAdvancedSummaryBadge();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPrintBindings);
  } else {
    initPrintBindings();
  }
})();
