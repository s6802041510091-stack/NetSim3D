'use strict';
// Mission criteria the teacher picks from (no code to write): each kind has
// parameters, a Thai label built from them, and a test over the analysed
// network. A mission lists criteria as { id, kind, params, points }.
// The context a test gets: { ws, net, analysis, scene } (scene = frontend/js/scenes.js).
const engine = require('../engine/network');
const ipv4 = require('../engine/ip');
const scenes = require('../../../frontend/js/scenes.js');
const ports = require('../../../frontend/js/device-ports');

const TYPE = { router: 'Router', switch: 'Switch', pc: 'Computer', laptop: 'Notebook', server: 'Server', access: 'Access Point', printer: 'Network Printer', host: 'เครื่องลูกข่าย', client: 'Computer และ Notebook', wifi: 'Router/Access Point' };
const HOSTS = engine.HOST_TYPES;
const DEVICE_TYPES = engine.DEVICE_TYPES;

const matches = (n, type) => (type === 'host' ? HOSTS.includes(n.type) : type === 'client' ? ['pc', 'laptop'].includes(n.type) : type === 'wifi' ? ports.modelOf(n).wifi === 'ap' : n.type === type);
const cfg = (c, n) => c.net.config.get(n.id);
const posOf = (c, n) => (c.ws.nodes || []).find((x) => String(x.id) === n.id) || {};
const areaId = (c, n) => scenes.areaOf(c.scene, posOf(c, n))?.id || null;
// A "room" in a criterion is a room (or corridor) of the scene, or on the college
// scene a whole building: its rooms and its hall.
const inPlace = (c, n, place) => {
  const id = areaId(c, n);
  if (id === place) return true;
  const b = scenes.get(c.scene).buildings?.find((x) => x.id === place);
  return !!b && !!id && (id === b.id + '-hall' || b.rooms.some(([r]) => r === id));
};
const pick = (c, type, room) => c.net.nodes.filter((n) => matches(n, type) && (!room || inPlace(c, n, room)));
const cabled = (c, n) => c.net.links.some((l) => l.ok && l.kind === 'cable' && (l.a === n.id || l.b === n.id));
const router = (c) => c.net.nodes.find((n) => n.type === 'router' && cfg(c, n)?.valid);
const roomName = (scene, id) => {
  const s = scenes.get(scene);
  const b = s.buildings?.find((x) => x.id === id);
  return b ? `ทั้ง${b.name}` : s.areas.find((a) => a.id === id)?.name || id;
};
// The DHCP range of the Router serving a device's network: [first, last] as numbers, or null.
const poolOf = (c, n) => {
  const seg = c.net.segmentOf.get(n.id);
  const r = c.net.nodes.find((x) => x.type === 'router' && x.dhcpServer && c.net.segmentOf.get(x.id) === seg && cfg(c, x)?.valid);
  if (!r) return null;
  const rc = cfg(c, r);
  const net = ipv4.networkOf(rc.ip, rc.mask);
  return [net + r.dhcpStart, Math.min(ipv4.broadcastOf(rc.ip, rc.mask) - 1, net + Math.max(r.dhcpStart, r.dhcpEnd))];
};
const inRoom = (scene, room) => (room ? ` ใน${roomName(scene, room)}` : '');
const roomOnly = (scene, room) => roomName(scene, room);
const all = (list, f) => list.length > 0 && list.every(f);
// "lab1,lab2" (a criterion's places) -> ["lab1", "lab2"]
const placeList = (v) => String(v || '').split(',').map((x) => x.trim()).filter(Boolean);
// A ping target: "router", a device id, or "type:<type>" (every device of that type).
const targets = (c, to) => {
  if (to === 'router') return [router(c)].filter(Boolean);
  if (String(to).startsWith('type:')) return pick(c, String(to).slice(5));
  return [c.net.byId.get(to)].filter(Boolean);
};
const targetName = (m, to) => {
  if (to === 'router') return 'Router';
  if (String(to).startsWith('type:')) return `${TYPE[String(to).slice(5)]} ทุกตัว`;
  return (m.template?.nodes || []).find((n) => n.id === to)?.name || to;
};

// kind -> { title (for the teacher's list), params: [{ key, label, input }], label(p, mission), test(c, p) }
// input: 'type' | 'room' | 'number' | 'text' | 'target' | 'ipmode'
const KINDS = {
  count: {
    title: 'มีอุปกรณ์อย่างน้อย N ตัว',
    params: [{ key: 'type', label: 'อุปกรณ์', input: 'type' }, { key: 'min', label: 'อย่างน้อย', input: 'number' }, { key: 'room', label: 'ในห้อง (เว้นได้)', input: 'room' }],
    label: (p, m) => `มี ${TYPE[p.type]} อย่างน้อย ${p.min} ตัว${inRoom(m.scene, p.room)}`,
    test: (c, p) => pick(c, p.type, p.room).length >= Number(p.min || 1),
  },
  max: {
    title: 'ใช้อุปกรณ์ไม่เกิน N ตัว (ไม่ใช้เกินจำเป็น)',
    params: [{ key: 'type', label: 'อุปกรณ์', input: 'type' }, { key: 'max', label: 'ไม่เกิน', input: 'number' }],
    label: (p) => (Number(p.max) === 0 ? `ไม่ใช้ ${TYPE[p.type]} (ไม่จำเป็นในงานนี้)` : `ใช้ ${TYPE[p.type]} ไม่เกิน ${p.max} ตัว`),
    // Only once something is placed: an empty network earns nothing.
    test: (c, p) => c.net.nodes.length > (c.mission.template?.nodes || []).length && pick(c, p.type).length <= Number(p.max || 0),
  },
  placed: {
    title: 'วางอุปกรณ์ทุกตัวในห้องที่กำหนด',
    params: [{ key: 'type', label: 'อุปกรณ์', input: 'type' }, { key: 'room', label: 'ห้อง', input: 'room' }],
    label: (p, m) => `${TYPE[p.type]} ทุกตัวอยู่ใน${roomOnly(m.scene, p.room)}`,
    test: (c, p) => all(pick(c, p.type), (n) => inPlace(c, n, p.room)),
  },
  ports: {
    title: 'มี Switch ที่มีพอร์ตอย่างน้อย N พอร์ต',
    params: [{ key: 'min', label: 'อย่างน้อยกี่พอร์ต', input: 'number' }, { key: 'room', label: 'ในห้อง (เว้นได้)', input: 'room' }],
    label: (p, m) => `มี Switch ขนาด ${p.min} พอร์ตขึ้นไป${inRoom(m.scene, p.room)}`,
    test: (c, p) => pick(c, 'switch', p.room).some((n) => ports.modelOf(n).ports.length >= Number(p.min || 1)),
  },
  cabled: {
    title: 'อุปกรณ์ทุกตัวต่อสาย LAN',
    params: [{ key: 'type', label: 'อุปกรณ์', input: 'type' }, { key: 'room', label: 'ในห้อง (เว้นได้)', input: 'room' }],
    label: (p, m) => `${TYPE[p.type]} ทุกตัว${inRoom(m.scene, p.room)} ต่อสาย LAN`,
    test: (c, p) => all(pick(c, p.type, p.room), (n) => cabled(c, n)),
  },
  link: {
    title: 'อุปกรณ์สองชนิดต่อสาย LAN ถึงกัน',
    params: [{ key: 'a', label: 'อุปกรณ์', input: 'type' }, { key: 'b', label: 'ต่อกับ', input: 'type' }],
    label: (p) => `${TYPE[p.a]} ต่อสาย LAN กับ ${TYPE[p.b]}`,
    test: (c, p) => c.net.links.some((l) => l.ok && l.kind === 'cable' && [[l.a, l.b], [l.b, l.a]].some(([x, y]) => matches(c.net.byId.get(x), p.a) && matches(c.net.byId.get(y), p.b))),
  },
  roomLink: {
    title: 'อุปกรณ์ในห้องต่อสายถึงอุปกรณ์ปลายทาง',
    params: [{ key: 'a', label: 'อุปกรณ์ต้นทาง', input: 'type' }, { key: 'roomA', label: 'ห้องต้นทาง', input: 'room' }, { key: 'b', label: 'อุปกรณ์ปลายทาง', input: 'type' }, { key: 'roomB', label: 'ห้องปลายทาง', input: 'room' }],
    label: (p, m) => `${TYPE[p.a]}${inRoom(m.scene, p.roomA)} ต่อสาย LAN ตรงถึง ${TYPE[p.b]}${inRoom(m.scene, p.roomB)}`,
    test: (c, p) => {
      const from = pick(c, p.a, p.roomA);
      const to = new Set(pick(c, p.b, p.roomB).map((n) => n.id));
      return all(from, (n) => c.net.links.some((l) => l.ok && l.kind === 'cable' &&
        ((l.a === n.id && to.has(l.b)) || (l.b === n.id && to.has(l.a)))));
    },
  },
  wifiJoin: {
    title: 'Notebook เชื่อม Wi-Fi อย่างน้อย N เครื่อง',
    params: [{ key: 'min', label: 'อย่างน้อย', input: 'number' }, { key: 'ssid', label: 'ชื่อ Wi-Fi (เว้นได้)', input: 'text' }],
    label: (p) => `Notebook อย่างน้อย ${p.min} เครื่องเชื่อม Wi-Fi${p.ssid ? ` ชื่อ "${p.ssid}"` : ''}`,
    test: (c, p) => pick(c, 'laptop').filter((n) => c.net.links.some((l) => l.ok && l.kind === 'wireless' && (l.a === n.id || l.b === n.id)) && (!p.ssid || n.ssid === p.ssid)).length >= Number(p.min || 1),
  },
  ssid: {
    title: 'Wi-Fi ใช้ชื่อ (SSID) ที่กำหนด',
    params: [{ key: 'ssid', label: 'ชื่อ Wi-Fi', input: 'text' }],
    label: (p) => `Router/Access Point กระจาย Wi-Fi ชื่อ "${p.ssid}"`,
    test: (c, p) => pick(c, 'wifi').some((n) => n.wifi && n.ssid === p.ssid),
  },
  wifiPassword: {
    title: 'รหัสผ่าน Wi-Fi ปลอดภัย',
    params: [],
    label: () => 'รหัสผ่าน Wi-Fi ยาวอย่างน้อย 8 ตัวและไม่ใช่ค่าเริ่มต้น',
    test: (c) => all(pick(c, 'wifi').filter((n) => n.wifi), (n) => n.password.length >= 8 && n.password !== engine.DEFAULT_WIFI_PASSWORD),
  },
  gateway: {
    title: 'Default Gateway เป็น IP ของ Router',
    params: [{ key: 'type', label: 'เครื่อง', input: 'type' }],
    label: (p) => `${TYPE[p.type]} ทุกเครื่องใช้ Default Gateway เป็น IP ของ Router`,
    test: (c, p) => { const r = router(c); return !!r && all(pick(c, p.type), (n) => cfg(c, n).gateway === cfg(c, r).ip); },
  },
  ipMode: {
    title: 'รับ IP แบบอัตโนมัติ (DHCP) หรือกำหนดเอง (Static)',
    params: [{ key: 'type', label: 'เครื่อง', input: 'type' }, { key: 'mode', label: 'แบบ', input: 'ipmode' }],
    label: (p) => `${TYPE[p.type]} ทุกเครื่อง${p.mode === 'dhcp' ? 'รับ IP อัตโนมัติ (DHCP)' : 'ใช้ IP แบบกำหนดเอง (Static) ที่ถูกต้อง'}`,
    test: (c, p) => all(pick(c, p.type), (n) => (p.mode === 'dhcp' ? cfg(c, n).source === 'dhcp' : !n.dhcp && cfg(c, n).valid)),
  },
  staticIp: {
    title: 'ใช้ IP คงที่ (Static) อยู่นอกช่วงที่ DHCP แจก',
    params: [{ key: 'type', label: 'อุปกรณ์', input: 'type' }, { key: 'ip', label: 'IP ที่กำหนด (เว้นได้)', input: 'text' }],
    label: (p) => `${TYPE[p.type]} ใช้ IP คงที่${p.ip ? ` ${p.ip}` : ''} ที่อยู่นอกช่วงที่ DHCP แจก`,
    test: (c, p) => all(pick(c, p.type), (n) => {
      const nc = cfg(c, n);
      if (n.dhcp || !nc?.valid || (p.ip && n.ip !== p.ip)) return false;
      const pool = poolOf(c, n);
      const at = ipv4.parseIp(n.ip);
      return !pool || at < pool[0] || at > pool[1];
    }),
  },
  routerIp: {
    title: 'Router ใช้ IP และ Subnet Mask ที่กำหนด',
    params: [{ key: 'ip', label: 'IP ของ Router', input: 'text' }, { key: 'mask', label: 'Subnet Mask', input: 'text' }],
    label: (p) => `Router ใช้ IP ${p.ip} และ Subnet Mask ${p.mask || '255.255.255.0'}`,
    test: (c, p) => pick(c, 'router').some((n) => n.ip === p.ip && n.mask === (p.mask || '255.255.255.0')),
  },
  routerDhcp: {
    title: 'Router เปิด DHCP (และช่วงแจก IP ที่กำหนด)',
    params: [{ key: 'start', label: 'เริ่มแจกที่เลข (เว้นได้)', input: 'number' }, { key: 'end', label: 'แจกถึงเลข (เว้นได้)', input: 'number' }],
    label: (p) => `Router เปิด DHCP Server${p.start ? ` แจก IP ตั้งแต่ .${p.start}` : ''}${p.end ? ` ถึง .${p.end}` : ''}`,
    test: (c, p) => pick(c, 'router').some((n) => n.dhcpServer && (!p.start || n.dhcpStart === Number(p.start)) && (!p.end || n.dhcpEnd === Number(p.end))),
  },
  dns: {
    title: 'ตั้ง DNS Server ให้เครื่อง',
    params: [{ key: 'type', label: 'เครื่อง', input: 'type' }],
    label: (p) => `${TYPE[p.type]} ทุกเครื่องมี DNS Server ที่ใช้งานได้`,
    test: (c, p) => all(pick(c, p.type), (n) => !!cfg(c, n).dns && engine.resolve(c.net, n.id, engine.hostnameOf(n)).code !== 'DNS_UNREACHABLE' && engine.resolve(c.net, n.id, engine.hostnameOf(n)).code !== 'NO_DNS'),
  },
  noIssues: {
    title: 'ไม่มีข้อผิดพลาดในเครือข่าย',
    params: [],
    label: () => 'ไม่มีข้อผิดพลาดในเครือข่าย (IP ไม่ซ้ำ ถูกวง ตั้งค่าครบ)',
    test: (c) => c.net.nodes.length > 0 && !c.analysis.issues.some((i) => i.severity === 'error'), // an empty network earns nothing
  },
  ping: {
    title: 'Ping ถึงปลายทางได้',
    params: [{ key: 'type', label: 'จากเครื่อง', input: 'type' }, { key: 'to', label: 'ถึง', input: 'target' }],
    label: (p, m) => `${TYPE[p.type]} ทุกเครื่อง Ping ถึง ${targetName(m, p.to)} ได้`,
    test: (c, p) => {
      const to = targets(c, p.to);
      return to.length > 0 && all(pick(c, p.type), (n) => to.every((t) => t.id === n.id || engine.ping(c.ws, n.id, t.id, 1, c.net).ok));
    },
  },
  resolve: {
    title: 'เรียกชื่อเครื่องได้ (DNS)',
    params: [{ key: 'type', label: 'จากเครื่อง', input: 'type' }, { key: 'to', label: 'ชื่อของ', input: 'target' }],
    label: (p, m) => `${TYPE[p.type]} ทุกเครื่องเรียกชื่อ ${targetName(m, p.to)} ได้ (DNS)`,
    test: (c, p) => {
      const to = targets(c, p.to);
      return to.length > 0 && all(pick(c, p.type).filter((n) => !to.includes(n)), (n) => to.every((t) => engine.resolve(c.net, n.id, engine.hostnameOf(t)).ok));
    },
  },
  inPlaces: {
    title: 'อุปกรณ์ที่เพิ่มทุกชิ้นอยู่ในสถานที่ของภารกิจ',
    params: [{ key: 'places', label: 'สถานที่', input: 'places' }],
    label: (p, m) => `อุปกรณ์ที่เพิ่มทุกชิ้นอยู่ใน${placeList(p.places).map((id) => roomName(m.scene, id)).join(' หรือ ') || 'สถานที่ของภารกิจ'}`,
    test: (c, p, m) => {
      const given = new Set((m.template?.nodes || []).map((n) => String(n.id)));
      const places = placeList(p.places);
      return places.length > 0 && all(c.net.nodes.filter((n) => !given.has(n.id)), (n) => places.some((place) => inPlace(c, n, place)));
    },
  },
  keep: {
    title: 'อุปกรณ์เดิมของโจทย์ยังอยู่ครบ (ห้ามลบทิ้ง)',
    params: [],
    label: () => 'อุปกรณ์เดิมของโจทย์ยังอยู่ครบ (แก้ไข ไม่ใช่ลบทิ้ง)',
    test: (c, p, m) => (m.template?.nodes || []).every((n) => c.net.byId.get(String(n.id))?.type === n.type),
  },
};

const label = (rule, mission) => {
  const kind = KINDS[rule.kind];
  return kind ? kind.label(rule.params || {}, mission) : rule.kind;
};

// Runs every criterion of a mission over a Workspace.
function grade(mission, ws) {
  const net = engine.build(ws);
  const analysis = engine.analyze(ws);
  const c = { ws, net, analysis, scene: mission.scene || scenes.DEFAULT, mission };
  const results = (mission.rules || []).map((r) => {
    let pass = false;
    try {
      pass = !!KINDS[r.kind]?.test(c, r.params || {}, mission);
    } catch {
      pass = false;
    }
    return { id: r.id, label: label(r, mission), pass, points: Number(r.points) || 0 };
  });
  const total = results.reduce((s, r) => s + r.points, 0);
  const earned = results.reduce((s, r) => s + (r.pass ? r.points : 0), 0);
  return { passed: results.length > 0 && results.every((r) => r.pass), results, earned, total, analysis };
}

// A rule the teacher sent: known kind, known parameter keys only, sane values.
function cleanRule(r, i) {
  const kind = r && Object.hasOwn(KINDS, r.kind) ? r.kind : null;
  if (!kind) return null;
  const params = {};
  for (const p of KINDS[kind].params) {
    const v = r.params?.[p.key];
    if (v === undefined || v === null || v === '') continue;
    if (p.input === 'type') { if ([...DEVICE_TYPES, 'host', 'client', 'wifi'].includes(v)) params[p.key] = v; }
    else if (p.input === 'number') { const n = Math.round(Number(v)); if (Number.isFinite(n) && n >= 0 && n <= 250) params[p.key] = n; }
    else if (p.input === 'ipmode') { if (['dhcp', 'static'].includes(v)) params[p.key] = v; }
    else if (p.input === 'places') { const list = placeList(Array.isArray(v) ? v.join(',') : v).filter((x) => /^[a-z0-9-]{1,30}$/.test(x)).slice(0, 20); if (list.length) params[p.key] = list.join(','); }
    else params[p.key] = String(v).trim().slice(0, 60);
  }
  const blank = r.points === null || r.points === undefined || r.points === '';
  const points = Math.round(Number(r.points));
  const step = Math.round(Number(r.step));
  return {
    id: String(r.id || `r${i + 1}`).slice(0, 20), kind, params,
    points: blank ? null : Number.isFinite(points) && points >= 0 && points <= 100 ? points : 0,
    ...(r.step !== undefined && r.step !== null && Number.isInteger(step) && step >= 0 && step < 20 ? { step } : {}),
  };
}

// What the teacher's editor needs to build its forms.
const catalog = () => Object.entries(KINDS).map(([kind, k]) => ({ kind, title: k.title, params: k.params }));

module.exports = { KINDS, TYPE, grade, label, cleanRule, catalog, placeList };
