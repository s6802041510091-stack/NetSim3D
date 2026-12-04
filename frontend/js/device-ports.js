/* Shared device catalog and cable allocation for the editor and Network Engine. */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DevicePorts = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const types = {
    router: "Router", switch: "Switch", pc: "Computer", laptop: "Notebook",
    server: "Server", access: "Access Point", printer: "Network Printer",
  };
  const hosts = ["pc", "laptop", "server", "printer"];
  const lan = (count, poe = 0) => Array.from({ length: count }, (_, index) => ({
    id: "lan" + (index + 1), label: "LAN " + (index + 1), kind: "lan", poe: index < poe,
  }));
  const router = [...lan(4), { id: "wan", label: "WAN", kind: "wan" }];
  // Fiber-optic ports (SFP) for backbone cables between buildings.
  const sfp = (count) => Array.from({ length: count }, (_, index) => ({ id: "sfp" + (index + 1), label: "SFP " + (index + 1) + " · ใยแก้ว", kind: "sfp" }));
  const models = [
    { id: "router-wifi", type: "router", name: "Wi-Fi Router", short: "Wi-Fi", wifi: "ap", ports: router },
    { id: "router-wired", type: "router", name: "Router มีสาย", short: "มีสาย", ports: router },
    { id: "switch-8", type: "switch", name: "Switch 8 พอร์ต", short: "8 พอร์ต", ports: lan(8) },
    { id: "switch-16", type: "switch", name: "Switch 16 พอร์ต", short: "16 พอร์ต", ports: lan(16) },
    { id: "switch-24", type: "switch", name: "Switch 24 พอร์ต", short: "24 พอร์ต", ports: lan(24) },
    { id: "switch-poe-8", type: "switch", name: "PoE Switch 8 พอร์ต", short: "8 พอร์ต PoE", ports: lan(8, 4) },
    { id: "switch-8-sfp", type: "switch", name: "Switch 8 พอร์ต + SFP 2", short: "8 + SFP", ports: [...lan(8), ...sfp(2)] },
    { id: "switch-24-sfp", type: "switch", name: "Switch 24 พอร์ต + SFP 2", short: "24 + SFP", ports: [...lan(24), ...sfp(2)] },
    { id: "pc", type: "pc", name: "Computer", ports: lan(1) },
    { id: "laptop", type: "laptop", name: "Notebook", wifi: "client", ports: lan(1) },
    { id: "server", type: "server", name: "Server", ports: lan(1) },
    { id: "access", type: "access", name: "Access Point", wifi: "ap", ports: [{ id: "lan1", label: "LAN 1 · Uplink", kind: "lan", poeIn: true }] },
    { id: "printer-wired", type: "printer", name: "Network Printer มีสาย", short: "มีสาย", ports: lan(1) },
    { id: "printer-wifi", type: "printer", name: "Network Printer Wi-Fi", short: "Wi-Fi", wifi: "client", ports: lan(1) },
  ];
  const byType = Object.fromEntries(Object.keys(types).map((type) => [type, models.filter((m) => m.type === type)]));
  const byId = new Map(models.map((m) => [m.id, m]));

  function modelOf(node) {
    const model = byId.get(node?.model);
    if (model?.type === node?.type) return model;
    // An older switch had no explicitly configured port count.
    return node?.type === "switch" ? byId.get("switch-24") : byType[node?.type]?.[0];
  }

  // "fiber" (optical fiber, SFP ports) or "utp" (twisted pair, RJ-45 ports).
  const mediaOf = (link) => (link?.media === "fiber" ? "fiber" : "utp");

  function allocate(nodes, links) {
    const devices = new Map(nodes.map((n) => [String(n.id), modelOf(n)]));
    const used = new Map(nodes.map((n) => [String(n.id), new Map()]));
    const results = Array(links.length).fill(null);
    const assign = (link, index, legacy) => {
      const a = String(link.a), b = String(link.b);
      if (a === b || !devices.get(a) || !devices.get(b)) return;
      const usedA = used.get(a), usedB = used.get(b);
      const aPort = devices.get(a).ports.find((p) => legacy ? p.kind === "lan" && !usedA.has(p.id) : p.id === link.aPort);
      const bPort = devices.get(b).ports.find((p) => legacy ? p.kind === "lan" && !usedB.has(p.id) : p.id === link.bPort);
      if (!aPort || !bPort) {
        results[index] = { error: legacy ? "PORT_FULL" : "PORT_INVALID" };
        return;
      }
      if (usedA.has(aPort.id) || usedB.has(bPort.id)) {
        results[index] = { error: "PORT_OCCUPIED" };
        return;
      }
      const media = mediaOf(link);
      if ((aPort.kind === "sfp") !== (media === "fiber") || (bPort.kind === "sfp") !== (media === "fiber")) {
        results[index] = { error: "MEDIA_MISMATCH" };
        return;
      }
      usedA.set(aPort.id, { linkIndex: index, peer: b, peerPort: bPort.id });
      usedB.set(bPort.id, { linkIndex: index, peer: a, peerPort: aPort.id });
      results[index] = { aPort: aPort.id, bPort: bPort.id, wan: aPort.kind === "wan" || bPort.kind === "wan", media };
    };

    const legacy = new Map();
    links.forEach((link, index) => {
      if (!link || link.kind === "wireless") return;
      if (link.aPort != null || link.bPort != null) assign(link, index, false);
      else {
        const key = JSON.stringify([String(link.a), String(link.b)].sort());
        if (!legacy.has(key)) legacy.set(key, index);
      }
    });
    for (const index of legacy.values()) assign(links[index], index, true);
    return { used, results };
  }

  return { types, hosts, byType, modelOf, allocate, mediaOf };
});
