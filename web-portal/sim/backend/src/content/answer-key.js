'use strict';
// A teacher builds the finished network; this turns it into criteria, grouped
// into suggested steps the teacher can reword, reorder and score:
//   1 place the devices, 2 run the cables, 3 Wi-Fi, 4 settings, 5 test.
// Only what changed from the starting network is asked for, and every criterion
// is checked to pass on the teacher's own network before it is suggested.
const engine = require('../engine/network');
const scenes = require('../../../frontend/js/scenes.js');
const rules = require('./rules');

const DEFAULT_SSID = 'CAI-Classroom';
const MAX_RULES = 30;
const STEPS = [
  'วางอุปกรณ์ให้ครบในสถานที่ที่กำหนด',
  'ต่อสาย LAN ระหว่างอุปกรณ์',
  'เชื่อมต่อ Wi-Fi',
  'ตั้งค่า IP และ Router',
  'ทดสอบการเชื่อมต่อ',
];

const pairKey = (l) => JSON.stringify([[String(l.a), String(l.b)].sort(), l.kind === 'wireless' ? 'wireless' : 'cable']);

function fromAnswer({ scene, places = [], start = { nodes: [], links: [] }, answer }) {
  const sc = scenes.get(scene);
  const ws = { scene: sc.id, nodes: answer.nodes || [], links: answer.links || [] };
  const net = engine.build(ws);
  const analysis = engine.analyze(ws);
  const pos = new Map(ws.nodes.map((n) => [String(n.id), n]));
  const areaOf = (n) => scenes.areaOf(sc, pos.get(n.id) || {})?.id || '';
  const before = new Map((start.nodes || []).map((n) => [String(n.id), n]));
  const fresh = net.nodes.filter((n) => !before.has(n.id));
  const oldLinks = new Set((start.links || []).map(pairKey));
  const out = [];
  const add = (step, kind, params = {}) => out.push({ step, kind, params, points: null });

  // 1. Devices, room by room ("at least" what the teacher placed).
  const groups = new Map();
  for (const n of fresh) {
    const key = `${areaOf(n)}|${n.type}`;
    groups.set(key, (groups.get(key) || 0) + 1);
  }
  const counts = [...groups].map(([key, min]) => {
    const [room, type] = key.split('|');
    return { type, min, ...(room ? { room } : {}) };
  });
  counts.forEach((p) => add(0, 'count', p));
  const routers = net.nodes.filter((n) => n.type === 'router').length;
  if (routers === 1 && fresh.some((n) => n.type === 'router')) add(0, 'max', { type: 'router', max: 1 });
  if (places.length && fresh.length) add(0, 'inPlaces', { places: places.join(',') });

  // 2. New cables: each from the end farther from the Router to the nearer one,
  // e.g. "Computer in lab 2 to a Switch in lab 2", "Switch in lab 2 to a Switch in lab 1".
  const hops = new Map();
  const queue = net.nodes.filter((n) => n.type === 'router').map((n) => n.id);
  queue.forEach((id) => hops.set(id, 0));
  while (queue.length) {
    const id = queue.shift();
    for (const e of net.adjacency.get(id) || []) {
      if (!hops.has(e.to)) {
        hops.set(e.to, hops.get(id) + 1);
        queue.push(e.to);
      }
    }
  }
  const far = (n) => (hops.has(n.id) ? hops.get(n.id) : Infinity);
  const seen = new Set();
  for (const l of net.links) {
    if (l.kind === 'wireless' || !l.ok || oldLinks.has(pairKey(l))) continue;
    let [a, b] = [net.byId.get(l.a), net.byId.get(l.b)];
    if (far(b) > far(a) || (far(b) === far(a) && !before.has(b.id) && before.has(a.id))) [a, b] = [b, a];
    const params = { a: a.type, b: b.type, ...(areaOf(a) ? { roomA: areaOf(a) } : {}), ...(areaOf(b) ? { roomB: areaOf(b) } : {}) };
    const key = JSON.stringify(params);
    if (seen.has(key)) continue;
    seen.add(key);
    add(1, 'roomLink', params);
  }

  // 3. Wi-Fi: Notebooks that joined, the network name and a changed password.
  const joined = fresh.filter((n) => n.type === 'laptop' && net.links.some((l) => l.ok && l.kind === 'wireless' && (l.a === n.id || l.b === n.id)));
  if (joined.length) {
    const names = new Set(joined.map((n) => n.ssid));
    add(2, 'wifiJoin', { min: joined.length, ...(names.size === 1 ? { ssid: [...names][0] } : {}) });
  }
  const aps = net.nodes.filter((n) => n.wifi && ['router', 'access'].includes(n.type) && (!before.has(n.id) || before.get(n.id).ssid !== n.ssid || before.get(n.id).password !== n.password));
  for (const ssid of new Set(aps.map((n) => n.ssid).filter((s) => s && s !== DEFAULT_SSID))) add(2, 'ssid', { ssid });
  if (aps.some((n) => n.password && n.password !== engine.DEFAULT_WIFI_PASSWORD)) add(2, 'wifiPassword');

  // 4. Settings that differ from a new device's defaults or from the start.
  for (const r of net.nodes.filter((n) => n.type === 'router')) {
    const was = before.get(r.id);
    if ((was && (was.ip !== r.ip || (was.mask || '255.255.255.0') !== r.mask)) || (!was && r.ip !== '192.168.1.1')) add(3, 'routerIp', { ip: r.ip, mask: r.mask });
    if (r.dhcpServer && ((was && (was.dhcpServer === false || (was.dhcpStart ?? 100) !== r.dhcpStart)) || (!was && r.dhcpStart !== 100))) add(3, 'routerDhcp', { start: r.dhcpStart });
  }
  const clients = fresh.filter((n) => n.type === 'pc' || n.type === 'laptop');
  if (clients.length && clients.every((n) => n.dhcp)) add(3, 'ipMode', { type: 'client', mode: 'dhcp' });
  else if (clients.length && clients.every((n) => !n.dhcp)) add(3, 'gateway', { type: 'client' });
  for (const type of ['printer', 'server']) {
    const fixed = fresh.filter((n) => n.type === type && !n.dhcp);
    if (fixed.length) add(3, 'staticIp', { type, ...(fixed.length === 1 ? { ip: fixed[0].ip } : {}) });
  }

  // 5. Tests: nothing broken, everything reaches the Router, nothing given was deleted.
  if (net.nodes.some((n) => n.type === 'router')) add(4, 'ping', { type: 'host', to: 'router' });
  if (!analysis.issues.some((i) => i.severity === 'error')) add(4, 'noIssues');
  if (before.size) add(4, 'keep');

  // Keep only criteria the teacher's own network passes; too many room counts
  // become one count per device type.
  const mission = { scene: sc.id, template: { nodes: start.nodes || [], links: start.links || [] } };
  const passes = (r) => rules.grade({ ...mission, rules: [{ id: 'x', points: 1, ...r }] }, ws).results[0].pass;
  let list = out.filter(passes);
  if (list.length > MAX_RULES) {
    const byType = new Map();
    for (const p of counts) byType.set(p.type, (byType.get(p.type) || 0) + p.min);
    list = [...[...byType].map(([type, min]) => ({ step: 0, kind: 'count', params: { type, min }, points: null })), ...list.filter((r) => r.kind !== 'count')].filter(passes);
  }
  list = list.slice(0, MAX_RULES);

  // Steps that ended up with no criteria are left out.
  const used = [...new Set(list.map((r) => r.step))].sort((x, y) => x - y);
  const steps = used.map((i) => ({ text: STEPS[i], points: null }));
  return { steps, rules: list.map((r, i) => ({ id: `r${i + 1}`, ...r, step: used.indexOf(r.step) })) };
}

module.exports = { fromAnswer, STEPS };
