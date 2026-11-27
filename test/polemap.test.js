const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'polemap_test_'));
const tmpData = path.join(tmpRoot, 'data');
const tmpUploads = path.join(tmpRoot, 'uploads');
fs.mkdirSync(tmpData, { recursive: true });
fs.mkdirSync(tmpUploads, { recursive: true });

process.env.POLEMAP_DATA_DIR = tmpData;
process.env.POLEMAP_UPLOADS_DIR = tmpUploads;
process.env.POLEMAP_SEC_LOGS_FILE = path.join(tmpData, 'security_logs.json');
process.env.MASTER_KEY = 'thedatazero';
process.env.MASTER_PASSWORD = 'test-polemap-master-pass';
process.env.CORS_ORIGINS = 'https://maesaios.com,http://localhost:3406';

const { createApp } = require('../server.cjs');
const { resetRadarStateForTests } = require('../src/security/radar.cjs');

let srv;
let base;

test.before(async () => {
  const app = createApp();
  srv = await new Promise(r => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
  base = `http://127.0.0.1:${srv.address().port}`;
});

test.after(async () => {
  if (srv) await new Promise(r => srv.close(r));
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

test('no hardcoded passwords or shortcut PIN remain in server.cjs / src/', () => {
  const files = [
    path.join(__dirname, '..', 'server.cjs'),
    path.join(__dirname, '..', 'docker-compose.yml'),
    path.join(__dirname, '..', 'src', 'config.cjs'),
    path.join(__dirname, '..', 'src', 'auth', 'auth.cjs')
  ];
  const legacyPin = ['1984', '2528'].join('');
  for (const f of files) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.equal(txt.includes(legacyPin), false, `${f} must not contain hardcoded PIN/password`);
  }
});

test('public read endpoints and modular frontend assets serve 200 OK', async () => {
  resetRadarStateForTests();
  for (const p of ['/polemap/', '/polemap/manage', '/polemap/back', '/polemap/public/css/index.css', '/polemap/public/css/kpi.css', '/polemap/public/css/print.css', '/polemap/public/css/maintenance.css', '/polemap/public/js/index.js', '/polemap/public/js/kpi.js', '/polemap/public/js/print.js', '/polemap/public/js/maintenance.js', '/polemap/public/css/manage.css', '/polemap/public/js/manage.js', '/polemap/public/css/back.css', '/polemap/public/js/back.js', '/polemap/api/poles', '/polemap/api/reports/summary', '/polemap/api/health']) {
    const res = await fetch(`${base}${p}`);
    assert.equal(res.status, 200, `Expected 200 for ${p}`);
  }
  const indexHtml = await fetch(`${base}/polemap/`).then(r => r.text());
  for (const token of ['list-filter-bar', 'btn-toggle-list-filter', 'nav-kpi', 'page-kpi', 'kpi-filter-bar', 'btn-toggle-kpi-filter', 'kpi-chart-status-pie', 'kpi-chart-device-pie', 'kpi-chart-comm-bar', 'kpi-chart-time-bar', 'kpi-table-device-scope', 'print-report-type-grid', 'print-filter-bar', 'btn-export-excel', 'print-sheet-history', 'print-preview-tbody', 'maintenance-action-panel', 'maintenance-history-box', 'ซ่อมไม่ได้', 'เสื่อมสภาพ', 'public/css/kpi.css', 'public/js/kpi.js', 'public/css/print.css', 'public/js/print.js', 'public/css/maintenance.css', 'public/js/maintenance.js']) {
    assert.ok(indexHtml.includes(token), `index.html must include ${token}`);
  }
  assert.equal(indexHtml.includes('Google Sheets'), false, 'index.html must not contain legacy Google Sheets text');
  assert.equal(indexHtml.includes('Google Drive'), false, 'index.html must not contain legacy Google Drive text');

  const summaryRes = await fetch(`${base}/polemap/api/reports/summary`).then(r => r.json());
  assert.equal(summaryRes.success, true);
  assert.equal(summaryRes.url, undefined, 'reports/summary must not redirect to /manage or /back');
});

test('maintenance lifecycle API enforces 401, maps 5 actions to 4 statuses, hides raw actor, and exports 3-sheet Excel', async () => {
  resetRadarStateForTests();
  const XLSX = require('xlsx');

  // 1. Anonymous caller blocked with 401 on maintenance & excel export
  const anonMaint = await fetch(`${base}/polemap/api/poles/fake-id/maintenance`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'report_repair' })
  });
  assert.equal(anonMaint.status, 401);

  const anonExport = await fetch(`${base}/polemap/api/reports/export-excel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(anonExport.status, 401);

  // 2. Login as Master Key -> create pole -> run maintenance lifecycle actions
  const saLogin = await fetch(`${base}/polemap/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'thedatazero', password: 'test-polemap-master-pass', gate: 'back' })
  }).then(r => r.json());

  const p1 = await fetch(`${base}/polemap/api/poles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saLogin.token}` },
    body: JSON.stringify({
      name: 'ลำโพงทดสอบซ่อมบำรุง',
      community: 'แม่สาย หมู่ 1',
      device_type: 'ลำโพง',
      status: 'ใช้งานได้',
      note: '=HYPERLINK("http://evil")',
      coordinates: '20.431,99.881'
    })
  }).then(r => r.json());

  const expectedTransitions = [
    ['report_repair', 'ชำรุด', 'สายขาด ไม่มีเสียง'],
    ['repair_done', 'ใช้งานได้', 'ต่อสายใหม่เรียบร้อย'],
    ['degraded', 'ซ่อมไม่ได้', 'บอร์ดไหม้/เสื่อมสภาพ ซ่อมไม่ได้'],
    ['replace_new', 'ใช้งานได้', 'เปลี่ยนดอกลำโพงใหม่'],
    ['mark_missing', 'สูญหาย', 'ตรวจไม่พบอุปกรณ์']
  ];

  for (const [action, expectedStatus, note] of expectedTransitions) {
    const r = await fetch(`${base}/polemap/api/poles/${p1.id}/maintenance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saLogin.token}` },
      body: JSON.stringify({ action, note })
    }).then(x => x.json());
    assert.equal(r.success, true);
    assert.equal(r.data.status, expectedStatus);
    assert.equal(r.log.actor, undefined, 'Public maintenance log must not expose raw actor username');
    assert.ok(r.log.actor_name, 'Maintenance log must include display name');
    assert.ok(r.log.timestamp.includes('/25'), 'Maintenance log must include Thai B.E. timestamp');
  }

  // Verify counters via public GET /poles/:id
  const fetched = await fetch(`${base}/polemap/api/poles/${p1.id}`).then(r => r.json());
  assert.equal(fetched.data.maintenance_summary.total_count, 5);
  assert.equal(fetched.data.maintenance_summary.repair_report_count, 1);
  assert.equal(fetched.data.maintenance_summary.repair_done_count, 1);
  assert.equal(fetched.data.maintenance_summary.replace_count, 1);
  assert.equal(fetched.data.maintenance_summary.degraded_count, 1);
  assert.equal(fetched.data.maintenance_summary.missing_count, 1);
  assert.equal(fetched.data.maintenance_logs[0].actor, undefined);

  // 3. Export 3-sheet ExcelJS Executive Workbook (Summary + Detail + Maintenance History) & verify styles + sorting + formula sanitization
  const ExcelJS = require('exceljs');
  const expRes = await fetch(`${base}/polemap/api/reports/export-excel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saLogin.token}` },
    body: JSON.stringify({
      reportType: 'maintenance_history',
      communities: ['แม่สาย หมู่ 1'],
      deviceTypes: ['ลำโพง'],
      onlyWithHistory: true,
      sheets: { summary: true, detail: true, history: true },
      columns: ['pole_code', 'community', 'name', 'device_type', 'status', 'note', 'repair_counts', 'last_repair_reported', 'last_repair_done']
    })
  });
  assert.equal(expRes.status, 200);
  assert.ok((expRes.headers.get('content-type') || '').includes('spreadsheetml.sheet'));
  assert.equal(expRes.headers.get('x-export-count'), '1');
  assert.equal(expRes.headers.get('x-export-events-count'), '5');

  const buf = Buffer.from(await expRes.arrayBuffer());
  assert.equal(buf[0], 0x50);
  assert.equal(buf[1], 0x4b);

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf);
  assert.deepEqual(wb.worksheets.map(w => w.name), ['สรุปภาพรวม', 'รายการรายละเอียด', 'ประวัติการซ่อมบำรุง']);

  const detailWs = wb.getWorksheet('รายการรายละเอียด');
  assert.equal(detailWs.getCell('A1').font.name, 'TH Sarabun New', 'Excel must use TH Sarabun New font');
  assert.equal(detailWs.getRow(5).getCell(1).value, 'ลำดับ', 'Header must be on row 5 below official banner');
  assert.equal(detailWs.getRow(5).getCell(1).font.bold, true, 'Header row must be bold');
  assert.ok(detailWs.autoFilter, 'Detail sheet must have Excel AutoFilter enabled');
  assert.equal(detailWs.getRow(6).getCell(4).value, 'ลำโพงทดสอบซ่อมบำรุง');
  assert.ok(String(detailWs.getRow(6).getCell(7).value).startsWith("'="), 'Excel formula injection must be neutralized');

  const historyWs = wb.getWorksheet('ประวัติการซ่อมบำรุง');
  assert.equal(historyWs.getRow(5).getCell(2).value, 'วัน-เวลา (พ.ศ.)');
  assert.equal(historyWs.getRow(10).getCell(1).value, 5, 'All 5 maintenance events must appear on rows 6..10');

  // Empty filter returns clean 400
  const emptyRes = await fetch(`${base}/polemap/api/reports/export-excel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saLogin.token}` },
    body: JSON.stringify({ deviceTypes: ['กล้องวงจรปิด'] })
  });
  assert.equal(emptyRes.status, 400);

  await fetch(`${base}/polemap/api/poles/${p1.id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${saLogin.token}` } });
});

test('strict CORS blocks evil origin and allows https://maesaios.com', async () => {
  const evil = await fetch(`${base}/polemap/api/poles`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' }
  });
  assert.equal(evil.status, 403);
  assert.equal(evil.headers.get('access-control-allow-origin'), null);

  const good = await fetch(`${base}/polemap/api/poles`, {
    method: 'OPTIONS',
    headers: { Origin: 'https://maesaios.com', 'Access-Control-Request-Method': 'GET' }
  });
  assert.equal(good.status, 204);
  assert.equal(good.headers.get('access-control-allow-origin'), 'https://maesaios.com');
});

test('anonymous callers are blocked with 401 on pole mutations, user management, and security logs', async () => {
  resetRadarStateForTests();
  const protectedEndpoints = [
    ['POST', '/polemap/api/poles', { name: 'x', coordinates: '20.4,99.8' }],
    ['PUT', '/polemap/api/poles/123', { name: 'x' }],
    ['DELETE', '/polemap/api/poles/123'],
    ['GET', '/polemap/api/superadmin/users'],
    ['POST', '/polemap/api/superadmin/users', { username: 'hacker', password: '123' }],
    ['GET', '/polemap/api/users'],
    ['GET', '/polemap/api/security/logs'],
    ['DELETE', '/polemap/api/security/logs'],
    ['POST', '/polemap/api/security/unban-ip', { ip: '1.2.3.4' }]
  ];
  for (const [method, url, body] of protectedEndpoints) {
    const res = await fetch(`${base}${url}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(res.status, 401, `Expected 401 for anonymous ${method} ${url}`);
  }
});

test('DEC-027: staff/admin can CRUD poles with valid PNG magic bytes, but gets 403 on /superadmin & /security', async () => {
  resetRadarStateForTests();

  // 1. Login as Master Key -> create staff account
  const saLogin = await fetch(`${base}/polemap/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'thedatazero', password: 'test-polemap-master-pass', gate: 'back' })
  }).then(r => r.json());
  assert.equal(saLogin.success, true);
  assert.ok(saLogin.token.includes('.'));

  const createStaff = await fetch(`${base}/polemap/api/superadmin/users`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saLogin.token}` },
    body: JSON.stringify({ username: 'staff1', password: 'staffpass123', name: 'เจ้าหน้าที่ 1', role: 'admin' })
  }).then(r => r.json());
  assert.equal(createStaff.success, true);

  // 2. Staff blocked from /back login gate and /superadmin & /security APIs
  const backGateBlock = await fetch(`${base}/polemap/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'staff1', password: 'staffpass123', gate: 'back' })
  });
  assert.equal(backGateBlock.status, 403);

  const staffLogin = await fetch(`${base}/polemap/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'staff1', password: 'staffpass123' })
  }).then(r => r.json());
  assert.equal(staffLogin.success, true);

  const forbiddenUsers = await fetch(`${base}/polemap/api/superadmin/users`, {
    headers: { Authorization: `Bearer ${staffLogin.token}` }
  });
  assert.equal(forbiddenUsers.status, 403);

  const forbiddenLogs = await fetch(`${base}/polemap/api/security/logs`, {
    headers: { Authorization: `Bearer ${staffLogin.token}` }
  });
  assert.equal(forbiddenLogs.status, 403);

  // 3. Magic Bytes image check: reject fake PHP payload disguised as data:image/png
  const fakeImgRes = await fetch(`${base}/polemap/api/poles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffLogin.token}` },
    body: JSON.stringify({
      name: 'เสาปลอม',
      coordinates: '20.43,99.88',
      image: 'data:image/png;base64,' + Buffer.from('<?php system($_GET["c"]); ?>').toString('base64')
    })
  });
  assert.equal(fakeImgRes.status, 400);

  // 4. Valid 1x1 PNG magic bytes succeeds, update preserves created_by, delete cleans up
  const validPngB64 = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52
  ]).toString('base64');

  const createdPole = await fetch(`${base}/polemap/api/poles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffLogin.token}` },
    body: JSON.stringify({
      name: 'จุดทดสอบ 1',
      community: 'แม่สาย หมู่ 1',
      device_type: 'ลำโพง',
      coordinates: '20.431,99.881',
      image: `data:image/png;base64,${validPngB64}`
    })
  }).then(r => r.json());
  assert.equal(createdPole.success, true);
  assert.equal(createdPole.data.created_by, 'staff1');
  assert.ok(createdPole.data.image.endsWith('.png'));

  const updatedPole = await fetch(`${base}/polemap/api/poles/${createdPole.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${saLogin.token}` },
    body: JSON.stringify({ name: 'จุดทดสอบ 1 (แก้ไข)' })
  }).then(r => r.json());
  assert.equal(updatedPole.success, true);
  assert.equal(updatedPole.data.created_by, 'staff1');
  assert.equal(updatedPole.data.updated_by, 'thedatazero');

  const delPole = await fetch(`${base}/polemap/api/poles/${createdPole.id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${staffLogin.token}` }
  }).then(r => r.json());
  assert.equal(delPole.success, true);
});

test('404/401 sweep triggers automatic 429 IP ban and logs CRITICAL alert', async () => {
  resetRadarStateForTests();
  for (let i = 0; i < 20; i++) {
    const r = await fetch(`${base}/polemap/api/unknown-scan-${i}`);
    assert.equal(r.status, 404);
  }
  const blocked = await fetch(`${base}/polemap/api/health`);
  assert.equal(blocked.status, 429);
  resetRadarStateForTests();
});
