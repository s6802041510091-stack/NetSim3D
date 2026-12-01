'use strict';
// Faults "planted" in a working network for troubleshooting missions: each
// attempt gets its own random 2–3, every one findable with the learner's
// tools (network test, Ping, Terminal) and within ปวช.3 knowledge.
// A fault changes one device of the starting Workspace and returns its id.

const HOSTS = ['pc', 'laptop', 'server'];
const isStaticHost = (n) => HOSTS.includes(n.type) && !n.dhcp && n.ip;
const networkOf = (ip) => ip.split('.').slice(0, 3).join('.');
// A cable between a Router and this Switch, with no ports chosen yet.
const uplink = (ws, l, sw) => l.kind !== 'wireless' && l.aPort == null && l.bPort == null &&
  [l.a, l.b].includes(sw.id) && ws.nodes.find((x) => x.id === (l.a === sw.id ? l.b : l.a))?.type === 'router';

const FAULTS = {
  dupIp: {
    label: 'IP Address ซ้ำกับอีกเครื่อง',
    pick: (ws) => ws.nodes.filter((n) => n.type === 'pc' && isStaticHost(n)),
    apply: (ws, n) => {
      const other = ws.nodes.find((x) => x !== n && isStaticHost(x) && x.type === 'pc');
      n.ip = other.ip;
    },
  },
  wrongSubnet: {
    label: 'IP Address อยู่คนละวงเครือข่าย',
    pick: (ws) => ws.nodes.filter(isStaticHost),
    apply: (ws, n) => {
      const [a, b, , d] = n.ip.split('.');
      n.ip = `${a}.${b}.20.${d}`;
    },
  },
  wrongGateway: {
    label: 'Default Gateway ไม่ใช่ IP ของ Router',
    pick: (ws) => ws.nodes.filter(isStaticHost),
    apply: (ws, n) => {
      n.gateway = `${networkOf(n.ip)}.254`;
    },
  },
  noDns: {
    label: 'ไม่ได้ตั้ง DNS Server',
    pick: (ws) => ws.nodes.filter((n) => isStaticHost(n) && n.type !== 'server'),
    apply: (ws, n) => {
      n.dns = '';
    },
  },
  unplugged: {
    label: 'สาย LAN หลุด',
    pick: (ws) => ws.nodes.filter((n) => n.type === 'pc' && ws.links.some((l) => l.kind === 'cable' && (l.a === n.id || l.b === n.id))),
    apply: (ws, n) => {
      ws.links = ws.links.filter((l) => !(l.kind === 'cable' && (l.a === n.id || l.b === n.id)));
    },
  },
  wifiPassword: {
    label: 'รหัสผ่าน Wi-Fi ของ Notebook ไม่ตรงกับ Access Point',
    pick: (ws) => ws.nodes.filter((n) => n.type === 'laptop' && n.wifi),
    apply: (ws, n) => {
      n.password = 'wrong-pass';
    },
  },
  wanPort: {
    label: 'สายจาก Router ไปยัง Switch เสียบพอร์ต WAN แทนพอร์ต LAN',
    pick: (ws) => ws.nodes.filter((n) => n.type === 'switch' && ws.links.some((l) => uplink(ws, l, n))),
    apply: (ws, n) => {
      const l = ws.links.find((x) => uplink(ws, x, n));
      const routerFirst = l.a !== n.id;
      // Ports given on this cable only; the others keep finding free LAN ports.
      l.aPort = routerFirst ? 'wan' : 'lan1';
      l.bPort = routerFirst ? 'lan1' : 'wan';
    },
  },
  dhcpOff: {
    label: 'DHCP Server ของ Router ถูกปิด (เครื่องที่รับ IP อัตโนมัติได้ 169.254.x.x)',
    pick: (ws) => (ws.nodes.some((n) => HOSTS.includes(n.type) && n.dhcp) ? ws.nodes.filter((n) => n.type === 'router' && n.dhcpServer !== false) : []),
    apply: (ws, n) => {
      n.dhcpServer = false;
    },
  },
};

// Small deterministic random numbers, so an attempt's faults can be rebuilt from its seed.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A copy of `template` with `min`–`max` faults of the given kinds, each on a
// different device. Returns { workspace, faults: [{ kind, label, deviceId, device }] }.
function plant(template, { min = 2, max = 3, kinds = Object.keys(FAULTS) } = {}, seed = Date.now()) {
  const ws = structuredClone(template);
  ws.links = ws.links || [];
  const rnd = random(seed);
  const want = min + Math.floor(rnd() * (max - min + 1));
  const pool = kinds.filter((k) => FAULTS[k]).sort(() => rnd() - 0.5);
  const used = new Set();
  const faults = [];
  for (const kind of pool) {
    if (faults.length >= want) break;
    const choices = FAULTS[kind].pick(ws).filter((n) => !used.has(n.id));
    if (!choices.length) continue;
    const n = choices[Math.floor(rnd() * choices.length)];
    FAULTS[kind].apply(ws, n);
    used.add(n.id);
    faults.push({ kind, label: FAULTS[kind].label, deviceId: n.id, device: n.name });
  }
  return { workspace: ws, faults };
}

const catalog = () => Object.entries(FAULTS).map(([kind, f]) => ({ kind, label: f.label }));

module.exports = { FAULTS, plant, catalog };
