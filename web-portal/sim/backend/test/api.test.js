'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { open } = require('../src/db');
const { createApp, missionScore } = require('../src/app');
const missions = require('../src/content/missions');
const faults = require('../src/content/faults');

const dev = (id, type, name, extra = {}) => ({ id, type, name, x: 0, y: 0, w: 110, h: 88, ...extra });
const cable = (a, b) => ({ a, b, kind: 'cable' });
const wifi = (a, b) => ({ a, b, kind: 'wireless' });
const pcCfg = (n) => ({ ip: `192.168.1.${n}`, mask: '255.255.255.0', gateway: '192.168.1.1' });

const at = (x, y) => ({ x, y });
const dhcpHost = (id, type, name, x, y, extra = {}) => ({ ...dev(id, type, name, { dhcp: true, ip: '', mask: '255.255.255.0', ...extra }), ...at(x, y) });

// A correct solution for each built-in mission (what a learner should end up with).
const SOLUTIONS = {
  // One classroom: Router + Switch, 4 PCs on cables, the teacher's Notebook on the Router's Wi-Fi.
  'select-devices': () => {
    const air = { wifi: true, ssid: 'Lab', password: 'labpass99' };
    const pcs = [1, 2, 3, 4].map((i) => ({ ...dev('p' + i, 'pc', 'PC-0' + i, pcCfg(10 + i)), ...at(60 + (i - 1) * 140, 230) }));
    return {
      scene: 'lab1',
      nodes: [
        { ...dev('r1', 'router', 'Router', { ip: '192.168.1.1', mask: '255.255.255.0', dhcpServer: true, ...air }), ...at(60, 50) },
        { ...dev('s1', 'switch', 'Switch'), ...at(260, 50) },
        ...pcs,
        dhcpHost('l1', 'laptop', 'NB ครู', 460, 410, air),
      ],
      links: [cable('r1', 's1'), ...pcs.map((p) => cable('s1', p.id)), wifi('r1', 'l1')],
    };
  },
  // The starting network as it was before its faults were planted.
  troubleshoot: () => structuredClone(missions.byId('troubleshoot').template),
  // Two rooms: the given room 1 plus a Switch and 3 PCs in room 2, the Switches joined.
  'router-setup': () => {
    const ws = structuredClone(missions.byId('router-setup').template);
    const pcs = [1, 2, 3].map((i) => dhcpHost('p2' + i, 'pc', 'PC-20' + i, 600 + (i - 1) * 140, 240));
    ws.nodes.push({ ...dev('s2', 'switch', 'Switch ห้อง 2'), ...at(620, 40) }, ...pcs);
    ws.links.push(cable('s1', 's2'), ...pcs.map((p) => cable('s2', p.id)));
    return ws;
  },
  // Two buildings: the given IT network plus a Switch and a PC in each room of the academic building.
  'multi-room': () => {
    const ws = structuredClone(missions.byId('multi-room').template);
    const office = require('../../frontend/js/scenes.js').inArea('college', 'academic-office', 40, 40);
    const registration = require('../../frontend/js/scenes.js').inArea('college', 'registration', 40, 200);
    ws.nodes.push({ ...dev('sa', 'switch', 'Switch อาคารวิชาการ'), ...at(office.x, office.y) },
      dhcpHost('pa1', 'pc', 'PC วิชาการ', office.x, office.y + 200), dhcpHost('pa2', 'pc', 'PC ทะเบียน', registration.x, registration.y));
    ws.links.push(cable('s1', 'sa'), cable('sa', 'pa1'), cable('sa', 'pa2'));
    return ws;
  },
};

test('every mission: start fails, solution passes with full points', () => {
  for (const m of missions.MISSIONS) {
    const start = missions.startWorkspace(m, 7).workspace;
    assert.equal(missions.runChecks(m, start).passed, false, `${m.id} start should not pass`);
    const solved = missions.runChecks(m, SOLUTIONS[m.id]());
    assert.deepEqual(solved.results.filter((r) => !r.pass), [], `${m.id} solution should pass`);
    assert.equal(solved.earned, 100, `${m.id} points add up to 100`);
  }
});

test('troubleshooting: 2 faults per attempt, each kind breaks a criterion', () => {
  const m = missions.byId('troubleshoot');
  for (let seed = 1; seed <= 20; seed++) {
    const { faults: planted } = missions.startWorkspace(m, seed);
    assert.equal(planted.length, 2, `seed ${seed}: ${planted.length} faults`);
    assert.equal(new Set(planted.map((x) => x.deviceId)).size, planted.length, 'one fault per device');
  }
  for (const kind of m.faults.kinds) {
    const { workspace, faults: one } = faults.plant(m.template, { min: 1, max: 1, kinds: [kind] }, 3);
    assert.equal(one.length, 1, `${kind} applies to this network`);
    assert.equal(missions.runChecks(m, workspace).passed, false, `${kind} must be caught by a criterion`);
  }
});

test('mission shortcuts are rejected', () => {
  const failed = (id, ws) => missions.runChecks(missions.byId(id), ws).results.filter((r) => !r.pass).map((r) => r.id);
  // select-devices: an extra Server is not needed.
  const extra = SOLUTIONS['select-devices']();
  extra.nodes.push({ ...dev('x', 'server', 'Server', pcCfg(50)), ...at(400, 50) });
  assert.ok(failed('select-devices', extra).includes('no-server'));
  // troubleshoot: deleting a broken PC is not a fix.
  const t = SOLUTIONS.troubleshoot();
  const deleted = { nodes: t.nodes.filter((n) => n.id !== 'p1'), links: t.links.filter((l) => l.b !== 'p1') };
  assert.deepEqual(failed('troubleshoot', deleted), ['keep']);
  // Two rooms: room 2's Switch must join room 1's Switch; room 2's PCs must use DHCP.
  const toRouter = SOLUTIONS['router-setup']();
  toRouter.links = toRouter.links.map((l) => (l.a === 's1' && l.b === 's2' ? cable('r1', 's2') : l));
  assert.deepEqual(failed('router-setup', toRouter), ['uplink']);
  const fixed = SOLUTIONS['router-setup']();
  fixed.nodes.filter((n) => n.id.startsWith('p2')).forEach((n, i) => Object.assign(n, { dhcp: false, ...pcCfg(30 + i) }));
  assert.deepEqual(failed('router-setup', fixed), ['dhcp']);
  // Two buildings: the new Switch belongs in the academic building, its PCs on that Switch.
  const misplaced = SOLUTIONS['multi-room']();
  misplaced.links = misplaced.links.map((l) => (l.a === 'sa' && l.b === 'pa2' ? cable('s2', 'pa2') : l));
  assert.deepEqual(failed('multi-room', misplaced), ['pc-link']);
  const noBackbone = SOLUTIONS['multi-room']();
  noBackbone.links = noBackbone.links.filter((l) => !(l.a === 's1' && l.b === 'sa'));
  assert.deepEqual(failed('multi-room', noBackbone), ['backbone', 'dhcp', 'ping'], 'no DHCP reply without the backbone');
});

test('criteria: Switch size, LAN port, fixed IP outside DHCP', () => {
  const rules = require('../src/content/rules');
  const grade = (rule, ws) => rules.grade({ scene: 'lab1', template: { nodes: [] }, rules: [{ id: 'x', points: 100, ...rule }] }, ws).results[0].pass;
  const net = (extra = {}) => ({
    scene: 'lab1',
    nodes: [
      { ...dev('r1', 'router', 'Router', { ip: '192.168.1.1', dhcpServer: true, dhcpStart: 100 }), ...at(60, 50) },
      { ...dev('s1', 'switch', 'Switch', { model: 'switch-16' }), ...at(260, 50) },
      { ...dev('pr', 'printer', 'Printer', pcCfg(20)), ...at(260, 250) },
    ],
    links: [cable('r1', 's1'), cable('s1', 'pr')],
    ...extra,
  });
  assert.equal(grade({ kind: 'ports', params: { min: 16 } }, net()), true);
  const small = net();
  small.nodes[1].model = 'switch-8';
  assert.equal(grade({ kind: 'ports', params: { min: 16 } }, small), false);
  // A Switch on the Router's WAN port is not linked to the LAN.
  assert.equal(grade({ kind: 'link', params: { a: 'router', b: 'switch' } }, net()), true);
  const wan = net();
  wan.links[0] = { a: 'r1', aPort: 'wan', b: 's1', bPort: 'lan1', kind: 'cable' };
  assert.equal(grade({ kind: 'link', params: { a: 'router', b: 'switch' } }, wan), false);
  // A shared printer: a fixed IP outside .100–.254, not one the Router may hand out.
  const fixed = { kind: 'staticIp', params: { type: 'printer', ip: '192.168.1.20' } };
  assert.equal(grade(fixed, net()), true);
  const inPool = net();
  inPool.nodes[2].ip = '192.168.1.150';
  assert.equal(grade({ kind: 'staticIp', params: { type: 'printer' } }, inPool), false);
  const auto = net();
  Object.assign(auto.nodes[2], { dhcp: true, ip: '' });
  assert.equal(grade(fixed, auto), false);
});

test('criteria can name a whole building on the college scene', () => {
  const rules = require('../src/content/rules');
  const m = { scene: 'college', template: { nodes: [] }, rules: [
    { id: 'it', kind: 'count', params: { type: 'pc', min: 4, room: 'it' }, points: 50 },
    { id: 'admin', kind: 'count', params: { type: 'pc', min: 1, room: 'admin' }, points: 50 },
  ] };
  const result = rules.grade(m, SOLUTIONS['multi-room']());
  assert.deepEqual(result.results.map((r) => [r.id, r.pass]), [['it', true], ['admin', false]]);
  assert.match(result.results[0].label, /ทั้งแผนกเทคโนโลยีสารสนเทศ/);
});

test('points: criteria passed, less 5 per hint (at most 30)', () => {
  const m = missions.byId('select-devices');
  assert.equal(missions.score(m, 100, 100, 0), 100);
  assert.equal(missions.score(m, 60, 100, 1), 55);
  assert.equal(missions.score(m, 50, 100, 20), 20);
  assert.equal(missions.score(m, 10, 100, 9), 0);
});

test('mission score', () => {
  assert.equal(missionScore(0, 0), 100);
  assert.equal(missionScore(2, 1), 75);
  assert.equal(missionScore(50, 50), 40);
});

// ---------- HTTP ----------

async function withServer(fn) {
  const db = await open(':memory:');
  const app = await createApp(db, { teacherPassword: 'pw-teacher' });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const client = () => {
    let cookie = '';
    return async (method, url, body) => {
      const res = await fetch(base + url, {
        method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      });
      const set = res.headers.get('set-cookie');
      if (set) cookie = set.split(';')[0];
      const text = await res.text();
      let json = null;
      try { json = JSON.parse(text); } catch { /* CSV or HTML */ }
      return { status: res.status, body: json, text, headers: res.headers };
    };
  };
  try { await fn(client, base, db); } finally { server.close(); db.close(); }
}

test('auth, workspaces and ownership', () => withServer(async (client) => {
  const a = client(), b = client();
  assert.equal((await a('GET', '/api/workspaces')).status, 401);
  assert.equal((await a('POST', '/api/auth/student', { studentId: 'bad id!', name: 'X Y' })).status, 400);
  assert.equal((await a('POST', '/api/auth/student', { studentId: 'teacher', name: 'Hacker' })).status, 400);
  const login = await a('POST', '/api/auth/student', { studentId: '65001', name: 'สมชาย ใจดี' });
  assert.equal(login.status, 200);
  assert.equal((await a('GET', '/api/me')).body.user.studentId, '65001');
  await b('POST', '/api/auth/student', { studentId: '65002', name: 'สมหญิง เก่ง' });

  const data = { nodes: [dev('p1', 'pc', 'PC-01', pcCfg(11))], links: [], notes: [], strokes: [] };
  const created = await a('POST', '/api/workspaces', { name: 'งานแรก', data });
  assert.equal(created.status, 201);
  const id = created.body.workspace.id;
  assert.equal((await a('GET', '/api/workspaces')).body.workspaces.length, 1);
  assert.equal((await b('GET', `/api/workspaces/${id}`)).status, 404); // other student cannot read it
  assert.equal((await b('DELETE', `/api/workspaces/${id}`)).status, 404);
  const updated = await a('PUT', `/api/workspaces/${id}`, { name: 'งานแก้แล้ว' });
  assert.equal(updated.body.workspace.name, 'งานแก้แล้ว');
  assert.equal(updated.body.workspace.data.nodes[0].name, 'PC-01');
  assert.equal((await a('POST', '/api/workspaces', { name: 'x', data: { nodes: 'nope' } })).status, 400);
  assert.equal((await a('DELETE', `/api/workspaces/${id}`)).status, 200);
  assert.equal((await a('GET', '/api/workspaces')).body.workspaces.length, 0);

  assert.equal((await a('POST', '/api/auth/logout')).status, 200);
  assert.equal((await a('GET', '/api/workspaces')).status, 401);
}));

test('engine endpoints and assistant', () => withServer(async (client) => {
  const a = client();
  await a('POST', '/api/auth/student', { studentId: 's1', name: 'Test User' });
  const ws = { nodes: [dev('r1', 'router', 'Router', { ip: '192.168.1.1' }), dev('p1', 'pc', 'PC-01', pcCfg(11)), dev('p2', 'pc', 'PC-02', pcCfg(11))], links: [cable('r1', 'p1'), cable('r1', 'p2')] };
  const an = await a('POST', '/api/engine/analyze', { workspace: ws });
  assert.equal(an.body.issues[0].code, 'DUPLICATE_IP');
  assert.equal((await a('POST', '/api/engine/ping', { workspace: ws, from: 'r1', to: '192.168.1.11' })).body.code, 'IP_CONFLICT');
  assert.equal((await a('POST', '/api/engine/ping', { workspace: ws })).status, 400);
  assert.match((await a('POST', '/api/engine/exec', { workspace: ws, device: 'p1', command: 'ipconfig' })).body.lines.join('\n'), /192\.168\.1\.11/);
  assert.ok((await a('POST', '/api/engine/traceroute', { workspace: ws, from: 'p1', to: '192.168.1.1' })).body.lines.length > 0);
  const h1 = await a('POST', '/api/assistant/hint', { workspace: ws, level: 1 });
  assert.equal(h1.body.hasProblem, true);
  assert.deepEqual(h1.body.highlight, []);
  const h2 = await a('POST', '/api/assistant/hint', { workspace: ws, level: 2 });
  assert.deepEqual(h2.body.highlight.sort(), ['p1', 'p2']);
  assert.equal((await a('POST', '/api/engine/analyze', '{bad json')).status, 400);
  assert.equal((await a('GET', '/api/nothing')).status, 404);
}));

test('mission flow: start → check → hint → pass, and submit with partial points', () => withServer(async (client) => {
  const a = client();
  await a('POST', '/api/auth/student', { studentId: 's1', name: 'Test User' });
  const list = await a('GET', '/api/missions');
  assert.deepEqual(list.body.missions.map((m) => m.id), ['select-devices', 'troubleshoot', 'router-setup', 'multi-room']);
  assert.equal(list.body.missions[0].checks.reduce((n, c) => n + c.points, 0), 100);
  const start = await a('POST', '/api/missions/select-devices/start');
  const { attemptId, template } = start.body;
  assert.equal(template.scene, 'lab1');
  const c1 = await a('POST', '/api/missions/select-devices/check', { attemptId, workspace: template });
  assert.equal(c1.body.passed, false);
  assert.equal(c1.body.finished, false);
  assert.equal(c1.body.score, null);
  await a('POST', '/api/assistant/hint', { workspace: template, attemptId, level: 1 });
  const solved = SOLUTIONS['select-devices']();
  const c2 = await a('POST', '/api/missions/select-devices/check', { attemptId, workspace: solved });
  assert.equal(c2.body.passed, true);
  assert.equal(c2.body.score, 95); // full points, 1 hint
  assert.equal(c2.body.medal, 'gold');
  // Re-checking after finishing keeps the score; handing it in again is refused.
  assert.equal((await a('POST', '/api/missions/select-devices/check', { attemptId, workspace: template })).body.score, 95);
  assert.equal((await a('POST', '/api/missions/select-devices/submit', { attemptId, workspace: template })).status, 409);
  const after = await a('GET', '/api/missions');
  assert.equal(after.body.missions[0].passed, true);
  assert.equal(after.body.missions[0].bestScore, 95);

  // Mission 2 handed in as it starts: only the criteria its faults leave alone count.
  const t2 = (await a('POST', '/api/missions/troubleshoot/start')).body;
  const sub = await a('POST', '/api/missions/troubleshoot/submit', { attemptId: t2.attemptId, workspace: t2.template });
  assert.equal(sub.status, 200);
  assert.ok(sub.body.score < 100 && sub.body.score === sub.body.earned);
  assert.equal(sub.body.passed, sub.body.score >= 50);
  // Another student cannot use these attempts.
  const b = client();
  await b('POST', '/api/auth/student', { studentId: 's2', name: 'Other User' });
  assert.equal((await b('POST', '/api/missions/select-devices/check', { attemptId, workspace: solved })).status, 404);
}));

test('teacher missions: create, try, publish, play', () => withServer(async (client) => {
  const t = client();
  await t('POST', '/api/auth/teacher', { password: 'pw-teacher' });
  const editor = (await t('GET', '/api/teacher/missions')).body;
  assert.ok(editor.kinds.some((k) => k.kind === 'ping') && editor.faults.length >= 5 && editor.scenes.length === 7);
  assert.equal(editor.builtIn.length, 4);
  const mission = {
    title: 'ห้องประชุมใหม่', story: 'ต่อ Computer 2 เครื่อง', scene: 'lab1', passMark: 60,
    template: { nodes: [{ ...dev('r1', 'router', 'Router', { ip: '192.168.1.1', mask: '255.255.255.0' }), x: 300, y: 60 }], links: [] },
    rules: [
      { kind: 'count', params: { type: 'pc', min: 2 }, points: 40 },
      { kind: 'ping', params: { type: 'pc', to: 'router' }, points: 60 },
      { kind: 'nope', params: {}, points: 10 },
    ],
  };
  assert.equal((await t('POST', '/api/teacher/missions', { ...mission, rules: [] })).status, 400);
  const made = await t('POST', '/api/teacher/missions', mission);
  assert.equal(made.status, 201);
  assert.equal(made.body.mission.rules.length, 2, 'unknown kinds are dropped');
  const id = made.body.mission.id;
  // Trying the criteria on a solution scores it in full.
  const pcs = [dev('p1', 'pc', 'PC-01', pcCfg(11)), dev('p2', 'pc', 'PC-02', pcCfg(12))];
  const ws = { nodes: [...mission.template.nodes, ...pcs], links: [cable('r1', 'p1'), cable('r1', 'p2')] };
  assert.equal((await t('POST', '/api/teacher/missions/try', { mission, workspace: ws })).body.score, 100);

  const a = client();
  await a('POST', '/api/auth/student', { studentId: 's9', name: 'Test User' });
  assert.ok(!(await a('GET', '/api/missions')).body.missions.some((m) => m.id === id), 'drafts are hidden');
  assert.equal((await a('GET', '/api/teacher/missions')).status, 403);
  await t('POST', `/api/teacher/missions/${id}/publish`, { published: true });
  const listed = (await a('GET', '/api/missions')).body.missions.find((m) => m.id === id);
  assert.equal(listed.unlocked, true, "teachers' missions are open");
  const run = (await a('POST', `/api/missions/${id}/start`)).body;
  const done = await a('POST', `/api/missions/${id}/submit`, { attemptId: run.attemptId, workspace: { ...ws, nodes: [...ws.nodes.slice(0, 2)] } });
  // 1 PC: "2 PCs" fails, "ping" passes: 60 points, which is the pass mark.
  assert.deepEqual([done.body.score, done.body.passed], [60, true]);
  // Editing and deleting.
  assert.equal((await t('PUT', `/api/teacher/missions/${id}`, { ...mission, title: 'ห้องประชุม 2' })).body.mission.title, 'ห้องประชุม 2');
  assert.equal((await t('DELETE', `/api/teacher/missions/${id}`)).status, 200);
  assert.ok(!(await a('GET', '/api/missions')).body.missions.some((m) => m.id === id));
}));

test('class codes restrict missions and teacher reports retain hidden attempts', () => withServer(async (client) => {
  const t = client();
  await t('POST', '/api/auth/teacher', { password: 'pw-teacher' });
  const source = missions.byId('troubleshoot');
  const draft = { ...source, title: 'ภารกิจห้อง IT-3A', classCode: 'it-3a' };
  const preview = await t('POST', '/api/teacher/criteria-preview', { scene: draft.scene, rules: draft.rules, nodes: draft.template.nodes });
  assert.deepEqual(preview.body.labels, missions.publicMission(source).checks.map((r) => r.label));
  const { mission } = (await t('POST', '/api/teacher/missions', draft)).body;
  assert.equal(mission.classCode, 'IT-3A');
  await t('POST', '/api/teacher/missions/' + mission.id + '/publish', { published: true });
  const enrolled = client(), other = client();
  await enrolled('POST', '/api/auth/student', { studentId: 'in', name: 'Test In', classCode: 'it-3a' });
  await other('POST', '/api/auth/student', { studentId: 'out', name: 'Test Out', classCode: 'IT-3B' });
  const route = '/api/missions/' + mission.id;
  assert.equal((await other('POST', route + '/start')).status, 404);
  assert.equal((await other('GET', '/api/missions')).body.missions.length, 4);
  assert.equal((await enrolled('GET', '/api/progress')).body.missionsTotal, 5);
  const started = await enrolled('POST', route + '/start');
  assert.equal(started.status, 201);
  assert.equal((await other('POST', route + '/check', { attemptId: started.body.attemptId })).status, 404);
  const submitted = await enrolled('POST', route + '/submit', { attemptId: started.body.attemptId, workspace: { nodes: [], links: [] } });
  assert.ok(submitted.body.score < mission.passMark);
  await t('POST', '/api/teacher/missions/' + mission.id + '/publish', { published: false });
  const summary = (await t('GET', '/api/teacher/summary')).body;
  const learner = summary.students.find((s) => s.studentId === 'in');
  assert.equal(learner.reportingScores[mission.id], submitted.body.score);
  assert.ok(learner.faultAttempts[0].faults.length >= 2);
}));

test('teacher login is locked after 10 wrong passwords', () => withServer(async (client) => {
  const t = client();
  for (let i = 0; i < 10; i++) assert.equal((await t('POST', '/api/auth/teacher', { password: 'wrong' + i })).status, 401);
  const locked = await t('POST', '/api/auth/teacher', { password: 'pw-teacher' });
  assert.equal(locked.status, 429); // even the right password waits until the lock ends
  assert.match(locked.body.error, /รอ \d+ นาที/);
}));

test('a correct teacher password resets the failure count', () => withServer(async (client) => {
  const t = client();
  for (let i = 0; i < 9; i++) await t('POST', '/api/auth/teacher', { password: 'wrong' });
  assert.equal((await t('POST', '/api/auth/teacher', { password: 'pw-teacher' })).status, 200);
  for (let i = 0; i < 9; i++) assert.equal((await t('POST', '/api/auth/teacher', { password: 'wrong' })).status, 401);
}));

test('static files do not query the database', () => withServer(async (client, base, db) => {
  let queries = 0;
  for (const k of ['get', 'all', 'run']) { const f = db[k]; db[k] = (...a) => { queries++; return f(...a); }; }
  for (const p of ['/', '/css/style.css', '/js/app.js']) {
    const res = await fetch(base + p);
    assert.equal(res.status, 200, p);
    await res.arrayBuffer();
  }
  assert.equal(queries, 0);
  const a = client();
  await a('POST', '/api/auth/student', { studentId: 's1', name: 'Test User' });
  queries = 0;
  assert.equal((await a('GET', '/api/me')).body.user.studentId, 's1');
  assert.ok(queries > 0); // API calls still look up the session
}));

test('missions unlock in order; lessons are tracked', () => withServer(async (client) => {
  const a = client();
  await a('POST', '/api/auth/student', { studentId: 's1', name: 'Test User' });
  let list = (await a('GET', '/api/missions')).body.missions;
  assert.deepEqual(list.map((m) => m.unlocked), [true, false, false, false]);
  assert.equal(list[1].requires, 'select-devices');
  assert.equal(list[0].lesson.id, 'lan');
  // Skipping ahead through the API is refused.
  const skip = await a('POST', '/api/missions/troubleshoot/start');
  assert.equal(skip.status, 403);
  assert.match(skip.body.error, /ภารกิจที่ 1/);

  // Lessons: list, read content, mark as read (twice is fine).
  const lessons = (await a('GET', '/api/lessons')).body.lessons;
  assert.equal(lessons.length, 4);
  assert.ok(lessons.every((l) => l.read === false));
  const one = await a('GET', '/api/lessons/ip');
  assert.ok(one.body.lesson.sections.length > 0);
  assert.equal((await a('GET', '/api/lessons/nope')).status, 404);
  assert.equal((await a('POST', '/api/lessons/ip/read')).status, 200);
  assert.equal((await a('POST', '/api/lessons/ip/read')).status, 200);
  assert.equal((await a('GET', '/api/progress')).body.lessonsRead, 1);

  // Pass mission 1 → mission 2 unlocks.
  const { attemptId } = (await a('POST', '/api/missions/select-devices/start')).body;
  await a('POST', '/api/missions/select-devices/check', { attemptId, workspace: SOLUTIONS['select-devices']() });
  list = (await a('GET', '/api/missions')).body.missions;
  assert.deepEqual(list.map((m) => m.unlocked), [true, true, false, false]);
  assert.equal((await a('POST', '/api/missions/troubleshoot/start')).status, 201);
  // A passed mission can always be replayed.
  assert.equal((await a('POST', '/api/missions/select-devices/start')).status, 201);

  const t = client();
  await t('POST', '/api/auth/teacher', { password: 'pw-teacher' });
  assert.equal((await t('GET', '/api/teacher/summary')).body.students[0].lessonsRead, 1);
}));

test('every lesson links to an existing mission, and lessons follow the missions\' order', () => {
  const lessons = require('../src/content/lessons');
  const orders = lessons.LESSONS.map((l) => missions.byId(l.mission)?.order);
  assert.ok(orders.every(Boolean), 'every lesson has its mission');
  assert.deepEqual([...orders].sort((a, b) => a - b), orders);
});

test('quizzes, survey and teacher reports', () => withServer(async (client) => {
  const a = client();
  await a('POST', '/api/auth/student', { studentId: '65001', name: 'สมชาย ใจดี' });
  const quiz = await a('GET', '/api/quizzes/pretest');
  assert.equal(quiz.body.quiz.questions.length, 10);
  assert.equal(quiz.body.quiz.questions[0].answer, undefined); // answers stay on the server
  const sub = await a('POST', '/api/quizzes/pretest/submit', { answers: { q1: 1, q2: 2, q3: 0 }, seconds: 90 });
  assert.equal(sub.body.score, 2);
  assert.equal(sub.body.results[2].explain.length > 0, true);
  const all = Object.fromEntries((await a('GET', '/api/quizzes/posttest')).body.quiz.questions.map((q) => [q.id, null]));
  const post = await a('POST', '/api/quizzes/posttest/submit', { answers: { ...all, q1: 1, q2: 2, q3: 2, q4: 1, q5: 1, q6: 1, q7: 0, q8: 1 } });
  assert.equal(post.body.percent, 80);
  assert.equal((await a('GET', '/api/quizzes/nope')).status, 404);

  assert.equal((await a('POST', '/api/survey', { answers: [5, 5, 4] })).status, 400);
  assert.equal((await a('POST', '/api/survey', { answers: [5, 5, 4, 4, 5, 5, 4, 5], comment: 'สนุกมาก' })).status, 200);
  const prog = await a('GET', '/api/progress');
  assert.deepEqual([prog.body.pretest, prog.body.posttest, prog.body.survey], [true, true, true]);

  assert.equal((await a('GET', '/api/teacher/summary')).status, 403);
  const t = client();
  assert.equal((await t('POST', '/api/auth/teacher', { password: 'wrong' })).status, 401);
  assert.equal((await t('POST', '/api/auth/teacher', { password: 'pw-teacher' })).status, 200);
  const sum = await t('GET', '/api/teacher/summary');
  assert.equal(sum.body.totals.students, 1);
  assert.equal(sum.body.students[0].pretest, 20);
  assert.equal(sum.body.students[0].posttest, 80);
  assert.equal(sum.body.totals.E2, 80);
  assert.equal(sum.body.survey.items[0].mean, 5);
  assert.equal(sum.body.survey.overallMean, 4.63);
  const csv = await t('GET', '/api/teacher/export.csv');
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.match(csv.text, /65001,สมชาย ใจดี,20,80,60/);
  assert.equal((await t('DELETE', `/api/teacher/students/${sum.body.students[0].id}`)).status, 200);
  assert.equal((await t('GET', '/api/teacher/summary')).body.totals.students, 0);
  assert.equal((await t('DELETE', `/api/teacher/students/${sum.body.students[0].id}`)).status, 404);
  // The old session is gone and logging in again with the same ID starts from scratch.
  assert.equal((await a('GET', '/api/progress')).status, 401);
  await a('POST', '/api/auth/student', { studentId: '65001', name: 'สมชาย ใจดี' });
  const fresh = (await a('GET', '/api/progress')).body;
  assert.deepEqual([fresh.pretest, fresh.posttest, fresh.survey, fresh.lessonsRead], [false, false, false, 0]);
  assert.equal((await t('GET', '/api/teacher/summary')).body.survey.n, 0);
}));

test('mission points: blank steps and criteria share what is left of 100', () => {
  const P = require('../../frontend/js/mission-points.js');
  // Three steps, none scored: 34 + 33 + 33; inside a step, equal shares.
  const r = P.resolve({ steps: [{ text: 'a' }, { text: 'b' }, { text: 'c' }], rules: [{ step: 0 }, { step: 0 }, { step: 1 }, { step: 2 }, { step: 2 }, { step: 2 }] });
  assert.deepEqual(r.steps.map((s) => s.points), [34, 33, 33]);
  assert.deepEqual(r.rules.map((x) => x.points), [17, 17, 33, 11, 11, 11]);
  assert.equal(r.total, 100);
  // A step with its own points keeps them; a step with no criteria is an instruction only.
  const fixed = P.resolve({ steps: [{ text: 'a', points: 50 }, { text: 'read' }, { text: 'c' }], rules: [{ step: 0 }, { step: 2, points: 10 }, { step: 2 }] });
  assert.deepEqual(fixed.steps.map((s) => s.points), [50, 0, 50]);
  assert.deepEqual(fixed.rules.map((x) => x.points), [50, 10, 40]);
  // Without steps the criteria share 100; ones with points keep them.
  assert.deepEqual(P.resolve({ rules: [{ points: 40 }, {}, {}, {}] }).rules.map((x) => x.points), [40, 20, 20, 20]);
});

test('answer key: a teacher-built network becomes steps and criteria that it passes', () => {
  const answerKey = require('../src/content/answer-key');
  // Mission 3's room 1 as the start, the teacher's finished second room as the answer.
  const start = missions.byId('router-setup').template;
  const answer = SOLUTIONS['router-setup']();
  const key = answerKey.fromAnswer({ scene: 'floor3', places: ['lab2'], start, answer });
  assert.ok(key.steps.length >= 3 && key.steps.every((s) => s.text && s.points === null));
  const kinds = key.rules.map((r) => r.kind);
  for (const kind of ['count', 'inPlaces', 'roomLink', 'ipMode', 'ping', 'keep']) assert.ok(kinds.includes(kind), kind);
  const mission = missions.withPoints({ scene: 'floor3', template: start, steps: key.steps, rules: key.rules });
  const solved = missions.runChecks(mission, answer);
  assert.equal(solved.earned, 100, 'the answer itself scores 100');
  assert.equal(missions.runChecks(mission, start).passed, false, 'the start does not pass');
  // A device left outside the chosen places loses the "in places" criterion.
  const stray = SOLUTIONS['router-setup']();
  stray.nodes.find((n) => n.id === 'p23').x = 1200; // in the server room
  assert.ok(missions.runChecks(mission, stray).results.some((r) => !r.pass && r.label.includes('อุปกรณ์ที่เพิ่ม')));
});

test('teacher builder: answer key, steps with averaged points, class only', () => withServer(async (client) => {
  const t = client();
  await t('POST', '/api/auth/teacher', { password: 'pw-teacher' });
  // One room: the teacher places a Router, a Switch and 3 PCs, and lets the system write the criteria.
  const answer = {
    nodes: [
      { ...dev('r1', 'router', 'Router', { ip: '192.168.1.1', mask: '255.255.255.0', dhcpServer: true }), ...at(60, 50) },
      { ...dev('s1', 'switch', 'Switch'), ...at(260, 50) },
      ...[1, 2, 3].map((i) => dhcpHost('p' + i, 'pc', 'PC-0' + i, 60 + (i - 1) * 150, 250)),
    ],
    links: [cable('r1', 's1'), ...[1, 2, 3].map((i) => cable('s1', 'p' + i))],
  };
  const key = (await t('POST', '/api/teacher/missions/from-answer', { scene: 'lab1', places: ['lab'], start: { nodes: [], links: [] }, answer })).body;
  assert.ok(key.rules.every((r) => r.label && r.points === null));
  // The teacher rewords the steps, gives the first one 40 points and adds an instruction-only step.
  const steps = [{ ...key.steps[0], text: 'วาง Router, Switch และ Computer 3 เครื่อง', points: 40 }, ...key.steps.slice(1), { text: 'บันทึกผลการ Ping ลงสมุด', points: null }];
  const draft = { title: 'ห้องเรียนของครู', scene: 'lab1', places: ['lab', 'nowhere'], classCode: 'it-2a', steps, rules: key.rules.map(({ label, ...r }) => r), answer, allowed: ['router', 'switch', 'pc'] };
  const { mission } = (await t('POST', '/api/teacher/missions', draft)).body;
  assert.deepEqual(mission.places, ['lab'], 'unknown places are dropped');
  assert.equal(mission.steps.length, steps.length);
  assert.ok(mission.answer.nodes.length === 5);
  const editor = (await t('GET', '/api/teacher/missions')).body;
  assert.ok(editor.classes.includes('IT-2A'), 'class codes in use are offered');
  await t('POST', `/api/teacher/missions/${mission.id}/publish`, { published: true });
  // Only that class sees it; the steps carry their points (40 + the rest shared, total 100).
  const mine = client(), other = client();
  await mine('POST', '/api/auth/student', { studentId: 'c1', name: 'Test In', classCode: 'IT-2A' });
  await other('POST', '/api/auth/student', { studentId: 'c2', name: 'Test Out', classCode: 'IT-2B' });
  assert.ok(!(await other('GET', '/api/missions')).body.missions.some((m) => m.id === mission.id));
  const shown = (await mine('GET', '/api/missions')).body.missions.find((m) => m.id === mission.id);
  assert.equal(shown.steps[0].points, 40);
  assert.equal(shown.steps.at(-1).points, 0, 'a step with no criteria has no points');
  assert.equal(shown.steps.reduce((n, s) => n + s.points, 0), 100);
  assert.equal(shown.checks.reduce((n, c) => n + c.points, 0), 100);
  assert.deepEqual(shown.places, ['ห้องปฏิบัติการคอมพิวเตอร์']);
  // The teacher's own network scores 100 for a student.
  const run = (await mine('POST', `/api/missions/${mission.id}/start`)).body;
  const done = await mine('POST', `/api/missions/${mission.id}/check`, { attemptId: run.attemptId, workspace: answer });
  assert.equal(done.body.passed, true);
  assert.equal(done.body.score, 100);
}));
