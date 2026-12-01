'use strict';
// Missions shown in Mission Control: four built in (advisor, 30 Nov 2026) and
// the ones teachers create. A mission is data: its scene (frontend/js/scenes.js),
// starting Workspace, criteria with points (content/rules.js) and, for
// troubleshooting, faults planted at random on each attempt (content/faults.js).
const rules = require('./rules');
const faults = require('./faults');
const scenes = require('../../../frontend/js/scenes.js');
const points = require('../../../frontend/js/mission-points.js');

const dev = (id, type, name, x, y, extra = {}) => ({ id, type, name, x, y, w: 110, h: 88, ...extra });
// A device in a room of the college scene, dx / dy from the room's corner.
const devIn = (id, type, name, room, dx, dy, extra = {}) => {
  const p = scenes.inArea('college', room, dx, dy);
  return dev(id, type, name, p.x, p.y, extra);
};
const cable = (a, b) => ({ a, b, kind: 'cable' });
const wireless = (a, b) => ({ a, b, kind: 'wireless' });
const rule = (id, kind, points, params = {}) => ({ id, kind, params, points });
const lan = (n) => ({ ip: `192.168.1.${n}`, mask: '255.255.255.0', gateway: '192.168.1.1', dns: '192.168.1.1' });

// Scoring defaults; a teacher's mission can change them.
const PASS_MARK = 50;
const HINT_PENALTY = 5; // points per hint, at most 30 in all

// One story in the IT department, growing one step at a time (user, 1 Dec 2026):
// 1. set up one classroom, 2. fix that classroom, 3. join a second room in the
// same building, 4. take the network to a building that has none yet.
// The ids stay as they were so existing attempts and lessons still point here.
const BUILT_IN = [
  {
    id: 'select-devices',
    order: 1,
    title: 'ติดตั้งเครือข่ายห้องปฏิบัติการ',
    summary: 'เลือกอุปกรณ์และต่อเครือข่ายในห้องเรียน 1 ห้อง',
    story:
      'ห้องปฏิบัติการคอมพิวเตอร์ของแผนกเทคโนโลยีสารสนเทศยังไม่มีเครือข่าย ให้เลือกอุปกรณ์ที่ทำหน้าที่แจก IP และเชื่อมเครือข่าย (Router) ' +
      'อุปกรณ์ศูนย์กลางสำหรับต่อสาย LAN (Switch) แล้ววาง Computer อย่างน้อย 4 เครื่องต่อสาย LAN ทุกเครื่อง ' +
      'และให้ Notebook ของครู 1 เครื่องใช้ Wi-Fi ใช้เฉพาะอุปกรณ์ที่จำเป็น แล้วทดสอบให้ทุกเครื่อง Ping ถึง Router ได้',
    scene: 'lab1',
    allowed: ['router', 'switch', 'pc', 'laptop', 'server', 'access'],
    quiz: 'm-lan-basic',
    template: { nodes: [], links: [] },
    rules: [
      rule('one-router', 'max', 10, { type: 'router', max: 1 }),
      rule('no-server', 'max', 5, { type: 'server', max: 0 }),
      rule('switch', 'count', 10, { type: 'switch', min: 1 }),
      rule('uplink', 'link', 15, { a: 'router', b: 'switch' }),
      rule('pcs', 'count', 15, { type: 'pc', min: 4 }),
      rule('wired', 'cabled', 15, { type: 'pc' }),
      rule('wifi', 'wifiJoin', 15, { min: 1 }),
      rule('ping', 'ping', 15, { type: 'host', to: 'router' }),
    ],
  },
  {
    id: 'troubleshoot',
    order: 2,
    title: 'แก้ปัญหาเครือข่ายห้องปฏิบัติการ',
    summary: 'หาจุดเสีย 2 จุดในห้องเดิมแล้วแก้ให้ใช้งานได้',
    story:
      'หลังติดตั้งเครือข่ายห้องปฏิบัติการไปแล้ว นักเรียนแจ้งว่าบางเครื่องใช้งานเครือข่ายไม่ได้ เครือข่ายนี้มีจุดเสีย 2 จุด (แต่ละคนได้ไม่เหมือนกัน) ' +
      'ใช้ปุ่ม "ทดสอบเครือข่าย" Ping และ Terminal (ipconfig) หาจุดเสีย แล้วแก้ไขให้ทุกเครื่อง Ping ถึง Router ได้ และ Notebook เชื่อม Wi-Fi ได้ ห้ามลบอุปกรณ์เดิมทิ้ง',
    scene: 'lab1',
    allowed: [],
    quiz: 'm-fix-ip',
    // Faults the learner can find with the tools of this room (no DNS server here).
    faults: { min: 2, max: 2, kinds: ['dupIp', 'wrongSubnet', 'wrongGateway', 'unplugged', 'wifiPassword', 'wanPort', 'dhcpOff'] },
    template: {
      nodes: [
        dev('r1', 'router', 'Router', 60, 50, { ip: '192.168.1.1', mask: '255.255.255.0', dhcpServer: true, dhcpStart: 100, wifi: true, ssid: 'IT-Lab', password: 'itlab2569' }),
        dev('s1', 'switch', 'Switch', 260, 50, { ip: '' }),
        dev('p1', 'pc', 'PC-01', 60, 230, lan(11)),
        dev('p2', 'pc', 'PC-02', 210, 230, lan(12)),
        dev('p3', 'pc', 'PC-03', 360, 230, lan(13)),
        dev('p4', 'pc', 'PC-04', 510, 230, lan(14)),
        dev('l1', 'laptop', 'Notebook ครู', 460, 410, { dhcp: true, ip: '', mask: '255.255.255.0', wifi: true, ssid: 'IT-Lab', password: 'itlab2569' }),
      ],
      links: [cable('r1', 's1'), cable('s1', 'p1'), cable('s1', 'p2'), cable('s1', 'p3'), cable('s1', 'p4'), wireless('r1', 'l1')],
    },
    rules: [
      rule('keep', 'keep', 10),
      rule('clean', 'noIssues', 25),
      rule('gateway', 'gateway', 20, { type: 'host' }),
      rule('ping-router', 'ping', 30, { type: 'host', to: 'router' }),
      rule('wifi', 'wifiJoin', 15, { min: 1 }),
    ],
  },
  {
    id: 'router-setup',
    order: 3,
    title: 'เชื่อมเครือข่าย 2 ห้อง',
    summary: 'ต่อเครือข่ายห้องปฏิบัติการ 1 ไปยังห้องปฏิบัติการ 2 ในอาคารเดียวกัน',
    story:
      'แผนกเปิดห้องปฏิบัติการ 2 ข้างห้องเดิม ห้องปฏิบัติการ 1 มีเครือข่ายใช้งานได้แล้ว (Router, Switch และ Computer 4 เครื่อง) ' +
      'ให้วาง Switch ในห้องปฏิบัติการ 2 ต่อสาย LAN เข้ากับ Switch ของห้องปฏิบัติการ 1 แล้ววาง Computer อย่างน้อย 3 เครื่องในห้องปฏิบัติการ 2 ต่อเข้ากับ Switch ของห้อง ' +
      'ทุกเครื่องรับ IP อัตโนมัติ (DHCP) จาก Router ตัวเดิม แล้วทดสอบให้ทุกเครื่อง Ping ถึง Router และถึง PC-101 ในห้องปฏิบัติการ 1 ได้',
    scene: 'labs2',
    allowed: ['switch', 'pc', 'laptop', 'access'],
    quiz: 'm-dhcp-server',
    template: {
      nodes: [
        dev('r1', 'router', 'Router', 40, 40, { ip: '192.168.1.1', mask: '255.255.255.0', dhcpServer: true, dhcpStart: 100 }),
        dev('s1', 'switch', 'Switch ห้อง 1', 240, 40, { ip: '' }),
        ...[1, 2, 3, 4].map((i) => dev('p1' + i, 'pc', 'PC-10' + i, 40 + (i - 1) * 130, 240, { dhcp: true, ip: '', mask: '255.255.255.0' })),
      ],
      links: [cable('r1', 's1'), ...[1, 2, 3, 4].map((i) => cable('s1', 'p1' + i))],
    },
    rules: [
      rule('keep', 'keep', 10),
      rule('switch2', 'count', 10, { type: 'switch', min: 1, room: 'lab2' }),
      rule('uplink', 'roomLink', 20, { a: 'switch', roomA: 'lab2', b: 'switch', roomB: 'lab1' }),
      rule('pcs2', 'count', 10, { type: 'pc', min: 3, room: 'lab2' }),
      rule('pcs2-link', 'roomLink', 15, { a: 'pc', roomA: 'lab2', b: 'switch', roomB: 'lab2' }),
      rule('dhcp', 'ipMode', 10, { type: 'client', mode: 'dhcp' }),
      rule('ping-router', 'ping', 15, { type: 'host', to: 'router' }),
      rule('ping-room1', 'ping', 10, { type: 'pc', to: 'p11' }),
    ],
  },
  {
    id: 'multi-room',
    order: 4,
    title: 'เชื่อมเครือข่ายไปอีกอาคาร',
    summary: 'ติดตั้งเครือข่ายอาคารวิชาการ แล้วต่อสายจากแผนก IT',
    story:
      'แผนกเทคโนโลยีสารสนเทศมีเครือข่าย 2 ห้องที่ใช้งานได้แล้ว แต่อาคารวิชาการข้าง ๆ ยังไม่มีเครือข่ายเลย ' +
      'ให้วาง Switch ในอาคารวิชาการ แล้วเดินสาย LAN ข้ามอาคารจาก Switch ของแผนก IT มายัง Switch ตัวนี้ ' +
      'วาง Computer อย่างน้อย 1 เครื่องในงานวิชาการ และ 1 เครื่องในงานทะเบียนและวัดผล ต่อเข้ากับ Switch ของอาคาร ' +
      'ทุกเครื่องรับ IP อัตโนมัติ (DHCP) จาก Router ตัวเดิม แล้วทดสอบให้ทุกเครื่อง Ping ถึง Router ได้ ' +
      '(เดินสายข้ามอาคาร: เลือกพอร์ตต้นทางในอาคารหนึ่ง กลับแผนที่วิทยาลัย แล้วเข้าอาคารปลายทางเพื่อเลือกอุปกรณ์)',
    scene: 'college',
    allowed: ['switch', 'pc', 'laptop', 'access'],
    template: {
      nodes: [
        devIn('r1', 'router', 'Router', 'it-lab1', 40, 40, { ip: '192.168.1.1', mask: '255.255.255.0', dhcpServer: true, dhcpStart: 100 }),
        devIn('s1', 'switch', 'Switch ห้อง 1', 'it-lab1', 220, 40, { ip: '' }),
        devIn('p11', 'pc', 'PC-101', 'it-lab1', 40, 260, { dhcp: true, ip: '', mask: '255.255.255.0' }),
        devIn('p12', 'pc', 'PC-102', 'it-lab1', 220, 260, { dhcp: true, ip: '', mask: '255.255.255.0' }),
        devIn('s2', 'switch', 'Switch ห้อง 2', 'it-lab2', 220, 40, { ip: '' }),
        devIn('p21', 'pc', 'PC-201', 'it-lab2', 40, 260, { dhcp: true, ip: '', mask: '255.255.255.0' }),
        devIn('p22', 'pc', 'PC-202', 'it-lab2', 220, 260, { dhcp: true, ip: '', mask: '255.255.255.0' }),
      ],
      links: [cable('r1', 's1'), cable('s1', 'p11'), cable('s1', 'p12'), cable('s1', 's2'), cable('s2', 'p21'), cable('s2', 'p22')],
    },
    rules: [
      rule('keep', 'keep', 10),
      rule('switch', 'count', 10, { type: 'switch', min: 1, room: 'academic' }),
      rule('backbone', 'roomLink', 20, { a: 'switch', roomA: 'academic', b: 'switch', roomB: 'it' }),
      rule('pc-academic', 'count', 10, { type: 'pc', min: 1, room: 'academic-office' }),
      rule('pc-registration', 'count', 10, { type: 'pc', min: 1, room: 'registration' }),
      rule('pc-link', 'roomLink', 10, { a: 'pc', roomA: 'academic', b: 'switch', roomB: 'academic' }),
      rule('dhcp', 'ipMode', 10, { type: 'client', mode: 'dhcp' }),
      rule('ping', 'ping', 20, { type: 'host', to: 'router' }),
    ],
  },
].map((m) => ({ passMark: PASS_MARK, hintPenalty: HINT_PENALTY, builtIn: true, ...m }));

// Teachers' missions (published or not), kept in step with the custom_missions table.
let custom = [];
// A teacher's mission as students get it: blank points shared out (mission-points.js),
// each step with the indexes of its criteria.
function withPoints(m) {
  if (m.builtIn) return m;
  const r = points.resolve(m);
  return { ...m, rules: r.rules, steps: r.steps };
}
const setCustom = (list) => {
  custom = list.map(withPoints);
};
// Built-in first, then teachers' published missions in the order they were made.
const all = () => [...BUILT_IN, ...custom.filter((m) => m.published).map((m, i) => ({ ...m, order: BUILT_IN.length + i + 1 }))];
const byId = (id) => all().find((m) => m.id === id) || null;

// The Workspace a learner starts from, with this attempt's faults planted.
function startWorkspace(m, seed) {
  const template = { scene: m.scene, ...structuredClone(m.template) };
  if (!m.faults) return { workspace: template, faults: [] };
  return faults.plant(template, m.faults, seed);
}

const runChecks = (m, ws) => rules.grade(m, ws);

// 0–100 from the criteria passed, less the hints used.
function score(m, earned, total, hints) {
  const base = total > 0 ? Math.round((earned / total) * 100) : 0;
  return Math.max(0, base - Math.min(30, (hints || 0) * (m.hintPenalty ?? HINT_PENALTY)));
}

// The rooms a mission is about: those its criteria and places name (a building
// counts as its rooms) and those its starting devices stand in. The Workspace
// gives these rooms tabs; corridors are left out.
function missionRooms(m) {
  const s = scenes.get(m.scene);
  const ids = new Set();
  const addPlace = (id) => {
    const b = s.buildings?.find((x) => x.id === id);
    if (b) b.rooms.forEach(([r]) => ids.add(r));
    else ids.add(id);
  };
  for (const r of m.rules || []) {
    const p = r.params || {};
    [p.room, p.roomA, p.roomB].filter(Boolean).forEach((id) => (s.buildings?.some((b) => b.id === id) ? null : ids.add(id)));
    String(p.places || '').split(',').filter(Boolean).forEach(addPlace);
  }
  (m.places || []).forEach(addPlace);
  for (const n of m.template?.nodes || []) {
    const a = scenes.areaOf(s, n);
    if (a) ids.add(a.id);
  }
  return [...ids].filter((id) => s.areas.some((a) => a.id === id && a.kind !== 'corridor' && !a.decor));
}
const placeName = (scene, id) => {
  const s = scenes.get(scene);
  const b = s.buildings?.find((x) => x.id === id);
  return b ? b.name : s.areas.find((a) => a.id === id)?.name || id;
};
const publicMission = (m) => ({
  id: m.id, order: m.order, title: m.title, summary: m.summary, story: m.story, allowed: m.allowed, quiz: m.quiz || null,
  scene: m.scene, sceneName: scenes.get(m.scene).name, passMark: m.passMark, hintPenalty: m.hintPenalty, builtIn: !!m.builtIn,
  faults: m.faults ? { min: m.faults.min, max: m.faults.max } : null,
  checks: (m.rules || []).map((r) => ({ id: r.id, label: rules.label(r, m), points: r.points })),
  // A teacher's own steps, each with the criteria that check it.
  steps: (m.steps || []).map((s) => ({ text: s.text, points: s.points, checks: (s.rules || []).map((i) => m.rules[i]?.id).filter(Boolean) })),
  places: (m.places || []).map((id) => placeName(m.scene, id)),
  rooms: missionRooms(m),
});

module.exports = {
  BUILT_IN, get REPORT_MISSIONS() { return [...BUILT_IN, ...custom]; }, get MISSIONS() { return all(); }, byId, setCustom, withPoints, missionRooms, startWorkspace, runChecks, score, publicMission, PASS_MARK, HINT_PENALTY,
};
