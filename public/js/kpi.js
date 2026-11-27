/**
 * ------------------------------------------------------------------
 * POLE MAP — Collapsible Filter & KPI Dashboard Module (ARC-003)
 * Charts: Pie/Doughnut (Status & Device/Location) + Comparative Bars
 * Supports Thai B.E. Date Filtering (Year / Month / Day) & Responsive UI
 * ------------------------------------------------------------------
 */
(function () {
  'use strict';

  var DEFAULT_COMMUNITIES = [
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

  var STATUS_LIST = ['ใช้งานได้', 'ชำรุด', 'ซ่อมไม่ได้', 'สูญหาย'];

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

  var STATUS_COLORS = {
    'ใช้งานได้': '#198754',
    'ชำรุด': '#f59e0b',
    'ซ่อมไม่ได้': '#b91c1c',
    'สูญหาย': '#6c757d'
  };

  var PALETTE = [
    '#0d6efd', '#198754', '#f59e0b', '#7c3aed', '#06b6d4',
    '#ec4899', '#ef4444', '#14b8a6', '#6366f1', '#84cc16'
  ];

  var kpiData = [];
  var kpiInitialized = false;
  var pieSecondaryMode = 'device';   // 'device' | 'location'
  var commBarMode = 'status';        // 'status' | 'device'
  var timeGranularity = 'auto';      // 'auto' | 'month' | 'day' | 'year'
  var resizeTimer = null;

  // Chart.js instances kept globally to update in-place without memory leaks
  var charts = {
    statusPie: null,
    devicePie: null,
    commBar: null,
    timeBar: null
  };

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

  /**
   * Parse Thai B.E. timestamp ("17/02/2569 15:44:53") or ISO date ("2026-02-17...")
   * Returns { day, month, yearBE, ymKey, dayKey, sortVal } or null
   */
  function parseThaiDateParts(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var s = raw.trim();
    if (!s) return null;

    var day = 0, month = 0, year = 0;

    // Pattern 1: DD/MM/YYYY [HH:mm:ss]
    var m1 = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m1) {
      day = parseInt(m1[1], 10);
      month = parseInt(m1[2], 10);
      year = parseInt(m1[3], 10);
    } else {
      // Pattern 2: YYYY-MM-DD
      var m2 = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (m2) {
        year = parseInt(m2[1], 10);
        month = parseInt(m2[2], 10);
        day = parseInt(m2[3], 10);
      } else {
        return null;
      }
    }

    if (year > 0 && year < 2400) year += 543;
    if (month < 1 || month > 12 || day < 1 || day > 31 || year < 2400) return null;

    var mm = String(month).padStart(2, '0');
    var dd = String(day).padStart(2, '0');
    return {
      day: day,
      month: month,
      yearBE: year,
      ymKey: year + '-' + mm,
      dayKey: year + '-' + mm + '-' + dd,
      sortVal: (year * 10000) + (month * 100) + day
    };
  }

  function getItemDates(item, mode) {
    var c = parseThaiDateParts(item.created_at || '');
    var u = parseThaiDateParts(item.updated_at || '');
    if (mode === 'updated') return u ? [u] : [];
    if (mode === 'any') {
      var list = [];
      if (c) list.push(c);
      if (u) list.push(u);
      return list;
    }
    // Default 'created': fallback to updated if created is missing
    if (c) return [c];
    if (u) return [u];
    return [];
  }

  function getMonthMeta(mNum) {
    return THAI_MONTHS[mNum - 1] || { num: mNum, short: String(mNum), full: String(mNum) };
  }

  function formatShortYm(ymKey) {
    var parts = ymKey.split('-');
    var yr = parts[0] || '';
    var mNum = parseInt(parts[1], 10);
    var mMeta = getMonthMeta(mNum);
    return mMeta.short + ' ' + yr.slice(-2);
  }

  function formatShortDay(dayKey) {
    var parts = dayKey.split('-');
    var mNum = parseInt(parts[1], 10);
    var dNum = parseInt(parts[2], 10);
    return dNum + ' ' + getMonthMeta(mNum).short;
  }

  function getDaysInThaiMonth(yearBE, monthNum) {
    if (!monthNum) return 31;
    var yearCE = yearBE ? (yearBE - 543) : 2024; // leap-safe when year unspecified
    return new Date(yearCE, monthNum, 0).getDate();
  }

  function shortCommunityLabel(name) {
    return String(name || '').replace(/\s+หมู่\s*/g, ' ม.');
  }

  /* ========================================================================
     1. COLLAPSIBLE FILTER BAR CONTROLLER (Works for #list-filter-bar & #kpi-filter-bar)
     ======================================================================== */
  window.toggleFilterPanel = function (panelKey, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    var barId = panelKey === 'kpi' ? 'kpi-filter-bar' : 'list-filter-bar';
    var btnId = panelKey === 'kpi' ? 'btn-toggle-kpi-filter' : 'btn-toggle-list-filter';
    var bar = document.getElementById(barId);
    var btn = document.getElementById(btnId);
    if (!bar || !btn) return;

    var collapsed = bar.classList.toggle('is-collapsed');
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');

    if (collapsed) {
      btn.innerHTML = '<i class="fas fa-sliders"></i> แสดงตัวกรอง';
    } else {
      btn.innerHTML = '<i class="fas fa-chevron-up toggle-chevron"></i> ซ่อนตัวกรอง';
    }

    if (panelKey === 'list') {
      window.updateListFilterSummary();
      if (typeof map !== 'undefined' && map) {
        setTimeout(function () { map.invalidateSize(); }, 220);
      }
    } else {
      updateKpiFilterSummary();
    }
  };

  window.resetListFilters = function (ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    var ids = ['search-input', 'filter-status', 'filter-community', 'filter-device-type'];
    ids.forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '';
    });
    if (typeof window.renderListView === 'function') {
      window.renderListView();
    } else if (typeof renderListView === 'function') {
      renderListView();
    }
    window.updateListFilterSummary();
  };

  window.updateListFilterSummary = function () {
    var qEl = document.getElementById('search-input');
    var stEl = document.getElementById('filter-status');
    var cmEl = document.getElementById('filter-community');
    var dvEl = document.getElementById('filter-device-type');

    var chips = [];
    if (qEl && qEl.value.trim()) chips.push({ icon: 'fa-magnifying-glass', text: 'คำค้น: ' + qEl.value.trim() });
    if (stEl && stEl.value) chips.push({ icon: 'fa-heart-pulse', text: 'สถานะ: ' + stEl.value });
    if (cmEl && cmEl.value) chips.push({ icon: 'fa-map-pin', text: 'ชุมชน: ' + cmEl.value });
    if (dvEl && dvEl.value) chips.push({ icon: 'fa-tower-broadcast', text: 'อุปกรณ์: ' + dvEl.value });

    var badge = document.getElementById('list-filter-active-badge');
    var resetBtn = document.getElementById('btn-reset-list-filter');
    var strip = document.getElementById('list-filter-chips');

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
  };

  /* ========================================================================
     2. KPI FILTER OPTIONS & STATE
     ======================================================================== */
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

  function rebuildKpiFilterOptions() {
    var commList = DEFAULT_COMMUNITIES.slice();
    var devList = DEFAULT_DEVICE_TYPES.slice();
    var locList = DEFAULT_LOCATION_TYPES.slice();
    var yearSet = {};

    kpiData.forEach(function (item) {
      var c = normalizeCommunity(item.community);
      if (commList.indexOf(c) === -1) commList.push(c);

      var d = normalizeDeviceType(item.device_type);
      if (devList.indexOf(d) === -1) devList.push(d);

      var l = normalizeLocationType(item.location_type);
      if (locList.indexOf(l) === -1) locList.push(l);

      var cDate = parseThaiDateParts(item.created_at || '');
      if (cDate) yearSet[cDate.yearBE] = true;
      var uDate = parseThaiDateParts(item.updated_at || '');
      if (uDate) yearSet[uDate.yearBE] = true;
    });

    var years = Object.keys(yearSet).map(Number).sort(function (a, b) { return b - a; });
    if (years.length === 0) {
      years.push(new Date().getFullYear() + 543);
    }

    populateSelectPreserve(document.getElementById('kpi-filter-community'), 'ชุมชน: ทั้งหมด', commList);
    populateSelectPreserve(document.getElementById('kpi-filter-device-type'), 'ประเภทอุปกรณ์: ทั้งหมด', devList);
    populateSelectPreserve(document.getElementById('kpi-filter-location-type'), 'ตำแหน่งติดตั้ง: ทั้งหมด', locList);
    populateSelectPreserve(
      document.getElementById('kpi-filter-year'),
      'ปี (พ.ศ.): ทั้งหมด',
      years.map(function (y) { return { value: String(y), label: 'พ.ศ. ' + y }; })
    );
    populateSelectPreserve(
      document.getElementById('kpi-filter-month'),
      'เดือน: ทั้งหมด',
      THAI_MONTHS.map(function (m) {
        return { value: String(m.num), label: m.full + ' (' + String(m.num).padStart(2, '0') + ')' };
      })
    );
    refreshDayOptions();
  }

  function refreshDayOptions() {
    var yEl = document.getElementById('kpi-filter-year');
    var mEl = document.getElementById('kpi-filter-month');
    var dEl = document.getElementById('kpi-filter-day');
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

  function getKpiFilterState() {
    return {
      community: (document.getElementById('kpi-filter-community') || {}).value || '',
      deviceType: (document.getElementById('kpi-filter-device-type') || {}).value || '',
      status: (document.getElementById('kpi-filter-status') || {}).value || '',
      locationType: (document.getElementById('kpi-filter-location-type') || {}).value || '',
      year: (document.getElementById('kpi-filter-year') || {}).value || '',
      month: (document.getElementById('kpi-filter-month') || {}).value || '',
      day: (document.getElementById('kpi-filter-day') || {}).value || '',
      dateField: (document.getElementById('kpi-filter-date-field') || {}).value || 'created'
    };
  }

  function updateKpiFilterSummary() {
    var f = getKpiFilterState();
    var chips = [];
    if (f.community) chips.push({ icon: 'fa-map-pin', text: 'ชุมชน: ' + f.community });
    if (f.deviceType) chips.push({ icon: 'fa-tower-broadcast', text: 'ประเภท: ' + f.deviceType });
    if (f.status) chips.push({ icon: 'fa-heart-pulse', text: 'สถานะ: ' + f.status });
    if (f.locationType) chips.push({ icon: 'fa-thumbtack', text: 'ตำแหน่ง: ' + f.locationType });
    if (f.year) chips.push({ icon: 'fa-calendar', text: 'พ.ศ. ' + f.year });
    if (f.month) chips.push({ icon: 'fa-calendar-days', text: 'เดือน: ' + getMonthMeta(parseInt(f.month, 10)).short });
    if (f.day) chips.push({ icon: 'fa-calendar-day', text: 'วันที่ ' + f.day });
    if (f.dateField === 'updated') chips.push({ icon: 'fa-clock-rotate-left', text: 'อ้างอิง: วันที่แก้ไขล่าสุด' });
    else if (f.dateField === 'any') chips.push({ icon: 'fa-clock', text: 'อ้างอิง: สำรวจหรือแก้ไข' });

    var badge = document.getElementById('kpi-filter-active-badge');
    var resetBtn = document.getElementById('btn-reset-kpi-filter');
    var strip = document.getElementById('kpi-filter-chips');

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

  function filterKpiItems(f) {
    var targetYear = f.year ? parseInt(f.year, 10) : 0;
    var targetMonth = f.month ? parseInt(f.month, 10) : 0;
    var targetDay = f.day ? parseInt(f.day, 10) : 0;
    var hasDateFilter = Boolean(targetYear || targetMonth || targetDay);

    return kpiData.filter(function (item) {
      if (f.community && normalizeCommunity(item.community) !== f.community) return false;
      if (f.deviceType && normalizeDeviceType(item.device_type) !== f.deviceType) return false;
      if (f.status && normalizeStatus(item.status) !== f.status) return false;
      if (f.locationType && normalizeLocationType(item.location_type) !== f.locationType) return false;

      if (hasDateFilter || f.dateField === 'updated') {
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
      return true;
    });
  }

  /* ========================================================================
     3. KPI METRIC CARDS & SUMMARY TABLE RENDERING
     ======================================================================== */
  function renderKpiMetrics(filtered) {
    var totalAll = kpiData.length;
    var total = filtered.length;
    var okCount = 0;
    var degradedCount = 0;
    var brokenCount = 0;
    var missingCount = 0;
    var withPhoto = 0;
    var commMap = {};

    filtered.forEach(function (item) {
      var st = normalizeStatus(item.status);
      if (st === 'ใช้งานได้') okCount++;
      else if (st === 'ชำรุด') brokenCount++;
      else if (st === 'ซ่อมไม่ได้') degradedCount++;
      else if (st === 'สูญหาย') missingCount++;

      if (item.Image || item.image || item.image_url) withPhoto++;

      var c = normalizeCommunity(item.community);
      commMap[c] = (commMap[c] || 0) + 1;
    });

    var commCount = Object.keys(commMap).length;
    var topCommName = '-';
    var topCommCount = 0;
    Object.keys(commMap).forEach(function (c) {
      if (commMap[c] > topCommCount) {
        topCommCount = commMap[c];
        topCommName = c;
      }
    });

    var readiness = total > 0 ? Math.round((okCount / total) * 1000) / 10 : 0;
    var issueCount = degradedCount + brokenCount + missingCount;
    var photoPct = total > 0 ? Math.round((withPhoto / total) * 1000) / 10 : 0;
    var sharePct = totalAll > 0 ? Math.round((total / totalAll) * 1000) / 10 : 0;

    var elTotal = document.getElementById('kpi-val-total');
    var elTotalSub = document.getElementById('kpi-sub-total');
    if (elTotal) elTotal.textContent = total.toLocaleString('th-TH');
    if (elTotalSub) {
      elTotalSub.textContent = 'จากทั้งหมด ' + totalAll.toLocaleString('th-TH') + ' จุด (' + sharePct + '%) • ' + commCount + ' ชุมชน';
    }

    var elReady = document.getElementById('kpi-val-readiness');
    var elReadySub = document.getElementById('kpi-sub-readiness');
    if (elReady) {
      elReady.textContent = total > 0 ? readiness + '%' : '0%';
      elReady.className = 'kpi-stat-value ' + (total === 0 ? 'val-primary' : (readiness >= 90 ? 'val-success' : (readiness >= 70 ? 'val-warning' : 'val-danger')));
    }
    if (elReadySub) {
      elReadySub.textContent = 'ใช้งานได้ ' + okCount.toLocaleString('th-TH') + ' จาก ' + total.toLocaleString('th-TH') + ' จุดติดตั้ง';
    }

    var elIssues = document.getElementById('kpi-val-issues');
    var elIssuesSub = document.getElementById('kpi-sub-issues');
    if (elIssues) {
      elIssues.textContent = issueCount.toLocaleString('th-TH');
      elIssues.className = 'kpi-stat-value ' + (issueCount > 0 ? 'val-danger' : 'val-success');
    }
    if (elIssuesSub) {
      elIssuesSub.textContent = 'ชำรุด ' + brokenCount.toLocaleString('th-TH') + ' • ซ่อมไม่ได้ ' + degradedCount.toLocaleString('th-TH') + ' • สูญหาย ' + missingCount.toLocaleString('th-TH');
    }

    var elPhoto = document.getElementById('kpi-val-photo');
    var elPhotoSub = document.getElementById('kpi-sub-photo');
    if (elPhoto) {
      elPhoto.textContent = total > 0 ? photoPct + '%' : '0%';
    }
    if (elPhotoSub) {
      elPhotoSub.textContent = total > 0
        ? 'มีภาพ ' + withPhoto + '/' + total + ' • สูงสุด: ' + shortCommunityLabel(topCommName) + ' (' + topCommCount + ')'
        : 'ไม่มีรายการตามเงื่อนไขที่เลือก';
    }

    var scopeEl = document.getElementById('kpi-scope-summary');
    if (scopeEl) {
      scopeEl.innerHTML = 'แสดงข้อมูล <strong>' + total.toLocaleString('th-TH') + '</strong> จาก ' + totalAll.toLocaleString('th-TH') + ' จุดติดตั้ง';
    }
  }

  function renderCommunityTable(filtered, filterState) {
    var tbody = document.getElementById('kpi-comm-tbody');
    var scopePill = document.getElementById('kpi-table-device-scope');
    if (!tbody) return;

    var selectedDevice = (filterState && filterState.deviceType) ? filterState.deviceType : '';

    // Collect distinct device types present in filtered rows for clear scope label
    var presentDevicesMap = {};
    filtered.forEach(function (item) {
      var d = normalizeDeviceType(item.device_type);
      presentDevicesMap[d] = (presentDevicesMap[d] || 0) + 1;
    });
    var presentDevices = Object.keys(presentDevicesMap).sort(function (a, b) {
      return presentDevicesMap[b] - presentDevicesMap[a];
    });

    if (scopePill) {
      if (selectedDevice) {
        scopePill.classList.add('is-filtered');
        scopePill.innerHTML = '<i class="fas fa-tower-broadcast"></i> กำลังเทียบอุปกรณ์: <strong>' + escapeHtml(selectedDevice) + '</strong>';
      } else {
        scopePill.classList.remove('is-filtered');
        var listSuffix = presentDevices.length > 0 ? ' (' + presentDevices.join(', ') + ')' : '';
        scopePill.innerHTML = '<i class="fas fa-layer-group"></i> กำลังเทียบอุปกรณ์: <strong>ทุกประเภทอุปกรณ์</strong>' + escapeHtml(listSuffix);
      }
    }

    if (filtered.length === 0) {
      var emptyMsg = selectedDevice
        ? 'ไม่พบข้อมูลอุปกรณ์ "' + escapeHtml(selectedDevice) + '" ตามเงื่อนไขตัวกรองที่เลือก'
        : 'ไม่พบข้อมูลตามเงื่อนไขตัวกรองที่เลือก';
      tbody.innerHTML = '<tr><td colspan="8" class="kpi-table-empty">' + emptyMsg + '</td></tr>';
      return;
    }

    var rowsMap = {};
    filtered.forEach(function (item) {
      var c = normalizeCommunity(item.community);
      if (!rowsMap[c]) {
        rowsMap[c] = { name: c, total: 0, ok: 0, degraded: 0, broken: 0, missing: 0, devices: {} };
      }
      rowsMap[c].total++;
      var dev = normalizeDeviceType(item.device_type);
      rowsMap[c].devices[dev] = (rowsMap[c].devices[dev] || 0) + 1;
      var st = normalizeStatus(item.status);
      if (st === 'ใช้งานได้') rowsMap[c].ok++;
      else if (st === 'ชำรุด') rowsMap[c].broken++;
      else if (st === 'ซ่อมไม่ได้') rowsMap[c].degraded++;
      else if (st === 'สูญหาย') rowsMap[c].missing++;
    });

    var rows = Object.keys(rowsMap).map(function (k) { return rowsMap[k]; })
      .sort(function (a, b) { return b.total - a.total || a.name.localeCompare(b.name, 'th'); });

    tbody.innerHTML = rows.map(function (r) {
      var rate = r.total > 0 ? Math.round((r.ok / r.total) * 1000) / 10 : 0;
      var fillCls = rate >= 90 ? '' : (rate >= 70 ? ' is-warn' : ' is-low');
      var devKeys = Object.keys(r.devices).sort(function (a, b) { return r.devices[b] - r.devices[a]; });
      var devHtml = selectedDevice
        ? '<span class="kpi-dev-tag">' + escapeHtml(selectedDevice) + '</span>'
        : '<div class="kpi-dev-tags">' + devKeys.map(function (d) {
            return '<span class="kpi-dev-tag">' + escapeHtml(d) + ' (' + r.devices[d].toLocaleString('th-TH') + ')</span>';
          }).join('') + '</div>';

      return '<tr data-comm="' + escapeHtml(r.name) + '">' +
        '<td class="comm-name-cell">' + escapeHtml(r.name) + '</td>' +
        '<td>' + devHtml + '</td>' +
        '<td class="num"><strong>' + r.total.toLocaleString('th-TH') + '</strong></td>' +
        '<td class="num kpi-pill-ok">' + r.ok.toLocaleString('th-TH') + '</td>' +
        '<td class="num kpi-pill-bad">' + r.broken.toLocaleString('th-TH') + '</td>' +
        '<td class="num kpi-pill-degraded">' + r.degraded.toLocaleString('th-TH') + '</td>' +
        '<td class="num kpi-pill-miss">' + r.missing.toLocaleString('th-TH') + '</td>' +
        '<td class="num">' +
          '<span class="kpi-rate-bar-wrap">' +
            '<span class="kpi-rate-track"><span class="kpi-rate-fill' + fillCls + '" style="width:' + Math.min(100, rate) + '%"></span></span>' +
            '<span>' + rate + '%</span>' +
          '</span>' +
        '</td>' +
      '</tr>';
    }).join('');

    // Tap a community row to toggle filter for that community
    Array.prototype.forEach.call(tbody.querySelectorAll('tr[data-comm]'), function (tr) {
      tr.addEventListener('click', function () {
        var cSel = document.getElementById('kpi-filter-community');
        if (!cSel) return;
        var clicked = tr.getAttribute('data-comm') || '';
        cSel.value = (cSel.value === clicked) ? '' : clicked;
        window.renderKpiDashboard();
      });
    });
  }

  /* ========================================================================
     4. CHART.JS RENDERERS (In-Place Update, Zero Memory Leak, Responsive)
     ======================================================================== */
  function toggleEmptyOverlay(emptyId, isEmpty, message) {
    var el = document.getElementById(emptyId);
    if (!el) return;
    el.classList.toggle('is-visible', Boolean(isEmpty));
    if (message) {
      var span = el.querySelector('span');
      if (span) span.textContent = message;
    }
  }

  function renderHtmlPieLegend(legendId, labels, values, colors) {
    var el = document.getElementById(legendId);
    if (!el) return;
    var sum = values.reduce(function (acc, v) { return acc + v; }, 0);
    if (sum === 0 || labels.length === 0) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = labels.map(function (lbl, idx) {
      var v = values[idx] || 0;
      var pct = sum > 0 ? ((v / sum) * 100).toFixed(1) : '0.0';
      return '<div class="kpi-legend-row">' +
        '<span class="kpi-legend-left">' +
          '<span class="kpi-legend-dot" style="background:' + colors[idx] + '"></span>' +
          '<span class="kpi-legend-name">' + escapeHtml(lbl) + '</span>' +
        '</span>' +
        '<span class="kpi-legend-val">' + v.toLocaleString('th-TH') + ' จุด<span class="kpi-legend-pct">(' + pct + '%)</span></span>' +
      '</div>';
    }).join('');
  }

  function upsertPieChart(chartKey, canvasId, emptyId, legendId, labels, values, colors) {
    var sum = values.reduce(function (acc, v) { return acc + v; }, 0);
    renderHtmlPieLegend(legendId, labels, values, colors);

    if (typeof Chart === 'undefined') {
      toggleEmptyOverlay(emptyId, true, 'ไม่สามารถโหลดไลบรารีกราฟ (กรุณาตรวจสอบอินเทอร์เน็ต)');
      return;
    }
    if (sum === 0) {
      toggleEmptyOverlay(emptyId, true, 'ไม่พบข้อมูลตามเงื่อนไขที่เลือก');
      if (charts[chartKey]) {
        charts[chartKey].data.labels = [];
        charts[chartKey].data.datasets[0].data = [];
        charts[chartKey].update('none');
      }
      return;
    }
    toggleEmptyOverlay(emptyId, false);

    var canvas = document.getElementById(canvasId);
    if (!canvas) return;

    var sliceBorderWidth = values.length > 1 ? 2 : 0;

    if (!charts[chartKey]) {
      charts[chartKey] = new Chart(canvas.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: labels,
          datasets: [{
            data: values,
            backgroundColor: colors,
            borderColor: '#ffffff',
            borderWidth: sliceBorderWidth,
            hoverOffset: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '56%',
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              titleFont: { family: 'Kanit', size: 13 },
              bodyFont: { family: 'Kanit', size: 12 },
              padding: 10,
              callbacks: {
                label: function (ctx) {
                  var total = ctx.dataset.data.reduce(function (a, b) { return a + b; }, 0);
                  var val = ctx.parsed || 0;
                  var pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0.0';
                  return ' ' + ctx.label + ': ' + val.toLocaleString('th-TH') + ' จุด (' + pct + '%)';
                }
              }
            }
          }
        }
      });
    } else {
      charts[chartKey].data.labels = labels;
      charts[chartKey].data.datasets[0].data = values;
      charts[chartKey].data.datasets[0].backgroundColor = colors;
      charts[chartKey].data.datasets[0].borderWidth = sliceBorderWidth;
      charts[chartKey].update();
    }
  }

  function renderStatusPieChart(filtered) {
    var counts = { 'ใช้งานได้': 0, 'ชำรุด': 0, 'ซ่อมไม่ได้': 0, 'สูญหาย': 0 };
    filtered.forEach(function (item) {
      var st = normalizeStatus(item.status);
      counts[st] = (counts[st] || 0) + 1;
    });

    var labels = [];
    var values = [];
    var colors = [];
    Object.keys(counts).forEach(function (k, idx) {
      if (counts[k] > 0) {
        labels.push(k);
        values.push(counts[k]);
        colors.push(STATUS_COLORS[k] || PALETTE[idx % PALETTE.length]);
      }
    });

    upsertPieChart('statusPie', 'kpi-chart-status-pie', 'kpi-empty-status-pie', 'kpi-legend-status-pie', labels, values, colors);
  }

  function renderDeviceOrLocationPieChart(filtered) {
    var counts = {};
    filtered.forEach(function (item) {
      var key = pieSecondaryMode === 'location'
        ? normalizeLocationType(item.location_type)
        : normalizeDeviceType(item.device_type);
      counts[key] = (counts[key] || 0) + 1;
    });

    var entries = Object.keys(counts)
      .map(function (k) { return { label: k, val: counts[k] }; })
      .sort(function (a, b) { return b.val - a.val; });

    var labels = entries.map(function (e) { return e.label; });
    var values = entries.map(function (e) { return e.val; });
    var colors = entries.map(function (_, idx) { return PALETTE[idx % PALETTE.length]; });

    var titleEl = document.getElementById('kpi-pie2-title');
    if (titleEl) {
      titleEl.innerHTML = pieSecondaryMode === 'location'
        ? '<i class="fas fa-chart-pie"></i> สัดส่วนตำแหน่งติดตั้ง'
        : '<i class="fas fa-chart-pie"></i> สัดส่วนประเภทอุปกรณ์';
    }

    upsertPieChart('devicePie', 'kpi-chart-device-pie', 'kpi-empty-device-pie', 'kpi-legend-device-pie', labels, values, colors);
  }

  function renderCommunityComparisonBar(filtered) {
    var canvas = document.getElementById('kpi-chart-comm-bar');
    var wrap = document.getElementById('kpi-wrap-comm-bar');
    if (!canvas) return;

    if (typeof Chart === 'undefined') {
      toggleEmptyOverlay('kpi-empty-comm-bar', true, 'ไม่สามารถโหลดไลบรารีกราฟ (กรุณาตรวจสอบอินเทอร์เน็ต)');
      return;
    }
    if (filtered.length === 0) {
      toggleEmptyOverlay('kpi-empty-comm-bar', true, 'ไม่พบข้อมูลตามเงื่อนไขที่เลือก');
      if (charts.commBar) {
        charts.commBar.data.labels = [];
        charts.commBar.data.datasets = [];
        charts.commBar.update('none');
      }
      return;
    }
    toggleEmptyOverlay('kpi-empty-comm-bar', false);

    // Aggregate per community
    var commTotals = {};
    var commSeries = {};
    var seriesKeysSet = {};

    filtered.forEach(function (item) {
      var c = normalizeCommunity(item.community);
      var sKey = commBarMode === 'device' ? normalizeDeviceType(item.device_type) : normalizeStatus(item.status);
      commTotals[c] = (commTotals[c] || 0) + 1;
      if (!commSeries[c]) commSeries[c] = {};
      commSeries[c][sKey] = (commSeries[c][sKey] || 0) + 1;
      seriesKeysSet[sKey] = true;
    });

    var sortedComms = Object.keys(commTotals).sort(function (a, b) {
      return commTotals[b] - commTotals[a] || a.localeCompare(b, 'th');
    });

    var seriesKeys = commBarMode === 'device'
      ? DEFAULT_DEVICE_TYPES.filter(function (d) { return seriesKeysSet[d]; }).concat(
          Object.keys(seriesKeysSet).filter(function (k) { return DEFAULT_DEVICE_TYPES.indexOf(k) === -1; })
        )
      : STATUS_LIST.filter(function (s) { return seriesKeysSet[s]; }).concat(
          Object.keys(seriesKeysSet).filter(function (k) { return STATUS_LIST.indexOf(k) === -1; })
        );

    var labels = sortedComms.map(shortCommunityLabel);
    var datasets = seriesKeys.map(function (sKey, idx) {
      var color = commBarMode === 'status'
        ? (STATUS_COLORS[sKey] || PALETTE[idx % PALETTE.length])
        : PALETTE[idx % PALETTE.length];
      return {
        label: sKey,
        data: sortedComms.map(function (c) { return (commSeries[c] && commSeries[c][sKey]) || 0; }),
        backgroundColor: color,
        borderRadius: 5,
        maxBarThickness: 22
      };
    });

    // Dynamic height so Thai community labels never overlap on mobile portrait or landscape
    if (wrap) {
      var minH = window.innerHeight <= 500 ? 220 : 260;
      var dynH = Math.max(minH, sortedComms.length * 32 + 54);
      wrap.style.height = dynH + 'px';
    }

    if (!charts.commBar) {
      charts.commBar = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: { labels: labels, datasets: datasets },
        options: {
          indexAxis: 'y',
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              stacked: true,
              beginAtZero: true,
              ticks: { precision: 0, font: { family: 'Kanit', size: 11 } },
              grid: { color: '#f1f5f9' }
            },
            y: {
              stacked: true,
              ticks: { font: { family: 'Kanit', size: 11.5 }, color: '#334155' },
              grid: { display: false }
            }
          },
          plugins: {
            legend: {
              position: 'top',
              labels: { boxWidth: 11, boxHeight: 11, usePointStyle: true, pointStyle: 'circle', font: { family: 'Kanit', size: 11.5 } }
            },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              titleFont: { family: 'Kanit', size: 13 },
              bodyFont: { family: 'Kanit', size: 12 },
              callbacks: {
                title: function (items) {
                  var i = items[0] ? items[0].dataIndex : 0;
                  return sortedComms[i] || '';
                },
                label: function (ctx) {
                  return ' ' + ctx.dataset.label + ': ' + (ctx.parsed.x || 0).toLocaleString('th-TH') + ' จุด';
                }
              }
            }
          }
        }
      });
    } else {
      charts.commBar.data.labels = labels;
      charts.commBar.data.datasets = datasets;
      charts.commBar.options.plugins.tooltip.callbacks.title = function (items) {
        var i = items[0] ? items[0].dataIndex : 0;
        return sortedComms[i] || '';
      };
      charts.commBar.update();
    }
  }

  function renderTimelineComparisonBar(filtered, filterState) {
    var canvas = document.getElementById('kpi-chart-time-bar');
    if (!canvas) return;

    if (typeof Chart === 'undefined') {
      toggleEmptyOverlay('kpi-empty-time-bar', true, 'ไม่สามารถโหลดไลบรารีกราฟ (กรุณาตรวจสอบอินเทอร์เน็ต)');
      return;
    }

    // Choose effective bucket granularity
    var gran = timeGranularity;
    if (gran === 'auto') {
      gran = filterState.month ? 'day' : 'month';
    }

    var buckets = {};
    var seriesSet = {};
    var datedCount = 0;

    filtered.forEach(function (item) {
      var dates = getItemDates(item, filterState.dateField);
      if (dates.length === 0) return;
      var dt = dates[0];
      datedCount++;

      var bKey = gran === 'year'
        ? String(dt.yearBE)
        : (gran === 'day' ? dt.dayKey : dt.ymKey);

      var sKey = normalizeDeviceType(item.device_type);
      if (!buckets[bKey]) buckets[bKey] = {};
      buckets[bKey][sKey] = (buckets[bKey][sKey] || 0) + 1;
      seriesSet[sKey] = true;
    });

    var sortedKeys = Object.keys(buckets).sort();
    var subEl = document.getElementById('kpi-time-sub');
    if (subEl) {
      var granLbl = gran === 'year' ? 'รายปี พ.ศ.' : (gran === 'day' ? 'รายวัน' : 'รายเดือน พ.ศ.');
      var refLbl = filterState.dateField === 'updated' ? 'วันที่แก้ไขล่าสุด' : 'วันที่สำรวจ/บันทึก';
      subEl.textContent = 'เปรียบเทียบจำนวนอุปกรณ์ (' + granLbl + ' • อ้างอิง' + refLbl + ')';
    }

    if (datedCount === 0 || sortedKeys.length === 0) {
      toggleEmptyOverlay('kpi-empty-time-bar', true, 'ไม่พบข้อมูลวันที่ตามเงื่อนไขที่เลือก');
      if (charts.timeBar) {
        charts.timeBar.data.labels = [];
        charts.timeBar.data.datasets = [];
        charts.timeBar.update('none');
      }
      return;
    }
    toggleEmptyOverlay('kpi-empty-time-bar', false);

    var labels = sortedKeys.map(function (k) {
      if (gran === 'year') return 'พ.ศ. ' + k;
      if (gran === 'day') return formatShortDay(k);
      return formatShortYm(k);
    });

    var seriesKeys = DEFAULT_DEVICE_TYPES.filter(function (d) { return seriesSet[d]; }).concat(
      Object.keys(seriesSet).filter(function (k) { return DEFAULT_DEVICE_TYPES.indexOf(k) === -1; })
    );

    var datasets = seriesKeys.map(function (sKey, idx) {
      return {
        label: sKey,
        data: sortedKeys.map(function (bKey) { return (buckets[bKey] && buckets[bKey][sKey]) || 0; }),
        backgroundColor: PALETTE[idx % PALETTE.length],
        borderRadius: 6,
        maxBarThickness: 36
      };
    });

    if (!charts.timeBar) {
      charts.timeBar = new Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: { labels: labels, datasets: datasets },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          scales: {
            x: {
              stacked: true,
              ticks: { font: { family: 'Kanit', size: 11 }, maxRotation: 40, autoSkip: true },
              grid: { display: false }
            },
            y: {
              stacked: true,
              beginAtZero: true,
              ticks: { precision: 0, font: { family: 'Kanit', size: 11 } },
              grid: { color: '#f1f5f9' }
            }
          },
          plugins: {
            legend: {
              position: 'top',
              labels: { boxWidth: 11, boxHeight: 11, usePointStyle: true, pointStyle: 'circle', font: { family: 'Kanit', size: 11.5 } }
            },
            tooltip: {
              backgroundColor: 'rgba(15, 23, 42, 0.92)',
              titleFont: { family: 'Kanit', size: 13 },
              bodyFont: { family: 'Kanit', size: 12 },
              callbacks: {
                label: function (ctx) {
                  return ' ' + ctx.dataset.label + ': ' + (ctx.parsed.y || 0).toLocaleString('th-TH') + ' จุด';
                }
              }
            }
          }
        }
      });
    } else {
      charts.timeBar.data.labels = labels;
      charts.timeBar.data.datasets = datasets;
      charts.timeBar.update();
    }
  }

  /* ========================================================================
     5. PUBLIC INTERACTION HANDLERS & TAB LIFECYCLE
     ======================================================================== */
  window.renderKpiDashboard = function () {
    try {
      var filterState = getKpiFilterState();
      updateKpiFilterSummary();
      var filtered = filterKpiItems(filterState);

      renderKpiMetrics(filtered);
      renderCommunityTable(filtered, filterState);

      var kpiPage = document.getElementById('page-kpi');
      var isVisible = kpiPage && kpiPage.classList.contains('active');
      if (isVisible) {
        renderStatusPieChart(filtered);
        renderDeviceOrLocationPieChart(filtered);
        renderCommunityComparisonBar(filtered);
        renderTimelineComparisonBar(filtered, filterState);
      }
    } catch (err) {
      console.error('KPI render error:', err);
    }
  };

  window.onKpiDateFilterChange = function () {
    refreshDayOptions();
    window.renderKpiDashboard();
  };

  window.resetKpiFilters = function (ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    [
      'kpi-filter-community',
      'kpi-filter-device-type',
      'kpi-filter-status',
      'kpi-filter-location-type',
      'kpi-filter-year',
      'kpi-filter-month',
      'kpi-filter-day'
    ].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.value = '';
    });
    var df = document.getElementById('kpi-filter-date-field');
    if (df) df.value = 'created';
    refreshDayOptions();
    window.renderKpiDashboard();
  };

  window.setKpiPie2Mode = function (mode) {
    pieSecondaryMode = mode === 'location' ? 'location' : 'device';
    var bDev = document.getElementById('btn-pie2-device');
    var bLoc = document.getElementById('btn-pie2-location');
    if (bDev) bDev.classList.toggle('active', pieSecondaryMode === 'device');
    if (bLoc) bLoc.classList.toggle('active', pieSecondaryMode === 'location');
    window.renderKpiDashboard();
  };

  window.setKpiCommBarMode = function (mode) {
    commBarMode = mode === 'device' ? 'device' : 'status';
    var bSt = document.getElementById('btn-commbar-status');
    var bDv = document.getElementById('btn-commbar-device');
    if (bSt) bSt.classList.toggle('active', commBarMode === 'status');
    if (bDv) bDv.classList.toggle('active', commBarMode === 'device');
    window.renderKpiDashboard();
  };

  window.setKpiTimeGranularity = function (gran) {
    timeGranularity = gran || 'auto';
    ['auto', 'month', 'day', 'year'].forEach(function (g) {
      var btn = document.getElementById('btn-time-' + g);
      if (btn) btn.classList.toggle('active', timeGranularity === g);
    });
    window.renderKpiDashboard();
  };

  window.applyKpiFiltersToMapList = function () {
    var f = getKpiFilterState();
    var st = document.getElementById('filter-status');
    var cm = document.getElementById('filter-community');
    var dv = document.getElementById('filter-device-type');
    var sq = document.getElementById('search-input');

    if (st) st.value = f.status;
    if (cm) cm.value = f.community;
    if (dv) dv.value = f.deviceType;
    if (sq) sq.value = '';

    if (typeof window.switchPage === 'function') {
      window.switchPage('list', document.getElementById('nav-list'));
    }
    if (typeof window.renderListView === 'function') {
      window.renderListView();
    } else if (typeof renderListView === 'function') {
      renderListView();
    }
    window.updateListFilterSummary();
    if (typeof window.showToast === 'function') {
      window.showToast('ซิงค์ตัวกรองไปยังหน้ารายการและแผนที่แล้ว');
    }
  };

  window.syncPoleMapKpiData = function (data) {
    kpiData = Array.isArray(data) ? data.slice() : [];
    rebuildKpiFilterOptions();
    window.renderKpiDashboard();
  };

  window.onKpiTabShown = function () {
    if (!kpiInitialized) {
      initKpiBindings();
    }
    if (kpiData.length === 0 && typeof allData !== 'undefined' && Array.isArray(allData) && allData.length > 0) {
      kpiData = allData.slice();
      rebuildKpiFilterOptions();
    }
    requestAnimationFrame(function () {
      window.renderKpiDashboard();
      Object.keys(charts).forEach(function (k) {
        if (charts[k]) charts[k].resize();
      });
    });
  };

  function initKpiBindings() {
    if (kpiInitialized) return;
    kpiInitialized = true;

    [
      'kpi-filter-community',
      'kpi-filter-device-type',
      'kpi-filter-status',
      'kpi-filter-location-type',
      'kpi-filter-day',
      'kpi-filter-date-field'
    ].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', window.renderKpiDashboard);
    });

    ['kpi-filter-year', 'kpi-filter-month'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('change', window.onKpiDateFilterChange);
    });

    function handleViewportResize() {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        var kpiPage = document.getElementById('page-kpi');
        if (kpiPage && kpiPage.classList.contains('active')) {
          window.renderKpiDashboard();
          Object.keys(charts).forEach(function (k) {
            if (charts[k]) charts[k].resize();
          });
        }
      }, 160);
    }

    window.addEventListener('resize', handleViewportResize);
    window.addEventListener('orientationchange', handleViewportResize);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initKpiBindings);
  } else {
    initKpiBindings();
  }
})();
