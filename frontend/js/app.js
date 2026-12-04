
let windows = [],
  active = null,
  zTop = 10,
  winSeq = 0,
  packetTransfer = null;
const layer = document.querySelector("#windowLayer"),
  desktop = document.querySelector("#desktop");
// Network fields (mask, gateway, dns, dhcp, password, dhcpServer) are read by the backend Network Engine.
// See docs/DATA-FORMAT.md.
const seed = [
  {
    id: "r1",
    type: "router",
    name: "Router หลัก",
    ip: "192.168.1.1",
    mask: "255.255.255.0",
    dhcpServer: true,
    x: 390,
    y: 55,
    w: 110,
    h: 88,
    wifi: true,
    ssid: "CAI-Classroom",
    password: "classroom123",
  },
  { id: "s1", type: "switch", model: "switch-8", name: "Switch ห้องเรียน", ip: "", x: 390, y: 180, w: 110, h: 88 },
  {
    id: "p1",
    type: "pc",
    name: "PC-01",
    ip: "192.168.1.11",
    mask: "255.255.255.0",
    gateway: "192.168.1.1",
    dns: "192.168.1.1",
    x: 120,
    y: 190,
    w: 110,
    h: 88,
  },
  {
    id: "l1",
    type: "laptop",
    name: "Notebook-01",
    ip: "192.168.1.21",
    mask: "255.255.255.0",
    gateway: "192.168.1.1",
    dns: "192.168.1.1",
    // Keep inside the default canvas (~530px wide in a 900px window).
    x: 180,
    y: 340,
    w: 110,
    h: 88,
    wifi: true,
    ssid: "CAI-Classroom",
    password: "classroom123",
  },
];
const HOST_TYPES = DevicePorts.hosts;
function markDirty(w) {
  if (!w) return;
  w.dirty = true;
  window.CAI?.onChange(w);
}
function showDevicePalette() {
  return Object.entries(DevicePorts.byType).map(([type, models]) => {
    const picker = models.length > 1
      ? `<select data-model-for="${type}" aria-label="รุ่น ${DevicePorts.types[type]}">${models.map((m) => `<option value="${m.id}" title="${m.name}">${m.short}</option>`).join("")}</select>`
      : "";
    return `<div class="device-catalog-item"><button class="side-device" draggable="true" data-type="${type}" title="เพิ่ม ${DevicePorts.types[type]}"><span class="mini-product" aria-hidden="true"></span>${DevicePorts.types[type]}</button>${picker}</div>`;
  }).join("");
}
function newWorkspace(saved) {
  const id = "ws" + ++winSeq,
    offset = (windows.length % 4) * 28,
    state = {
      id,
      name: saved?.name || `Classroom Workspace ${winSeq}`,
      nodes: structuredClone(saved?.nodes || seed),
      links: structuredClone(
        saved?.links || [
          { a: "r1", b: "s1", kind: "cable" },
          { a: "s1", b: "p1", kind: "cable" },
          { a: "r1", b: "l1", kind: "wireless" },
        ],
      ),
      notes: structuredClone(saved?.notes || []),
      strokes: structuredClone(saved?.strokes || []),
      selected: null,
      history: [],
      zoom: 1,
      wire: null,
      mode: "select",
      packetFrom: null,
      wifiFrom: null,
      serverId: saved?.serverId || null,
      missionId: saved?.missionId || null,
      // The floor plan (frontend/js/scenes.js); missions bring their own.
      scene: saved?.scene || window.defaultSceneId || "lab1",
      scale: 1,
      attemptId: saved?.missionAttemptId || saved?.attemptId || null,
      dirty: false,
      analysis: null,
    };
  const { results } = DevicePorts.allocate(state.nodes, state.links);
  // Record deterministically assigned ports on older cables as soon as a Workspace opens.
  state.links = state.links.map((link, i) => {
    const assignment = results[i];
    return assignment && !assignment.error ? { ...link, aPort: assignment.aPort, bPort: assignment.bPort } : link;
  });
  const el = document.createElement("section");
  el.className = "workspace";
  el.dataset.id = id;
  el.style.left = 12 + offset + "px";
  el.style.top = 10 + offset + "px";
  el.innerHTML = `<header class="titlebar"><div class="traffic"><button class="close"></button><button class="min"></button><button class="max"></button></div><div class="window-title">${esc(state.name)}</div><div class="window-state"><button class="test-window">ทดสอบเครือข่าย</button><button class="test-window mission-check" hidden>🎯 ตรวจภารกิจ</button></div></header><div class="window-body"><aside class="tool-sidebar"><div class="side-heading">ฉาก</div><select class="scene-select" data-scene-select title="เลือกฉาก (จำนวนห้อง)"></select><div class="campus-controls" hidden><div class="side-heading">มุมมองวิทยาลัย</div><div class="campus-views" role="group" aria-label="มุมมองแผนที่วิทยาลัย"></div></div><div class="side-heading">อุปกรณ์</div><div class="device-grid">${showDevicePalette()}</div><div class="side-heading tool-heading">เครื่องมือ</div><div class="side-tools"><div class="tool-cluster"><span class="tool-cluster-title">จัดวางและเชื่อมต่อ</span><button class="side-tool active" data-tool="select"><span class="tool-glyph" aria-hidden="true">↖</span><span class="tool-label">เลือกและย้าย</span></button><button class="side-tool" data-tool="wire"><span class="tool-glyph" aria-hidden="true">⌁</span><span class="tool-label">เชื่อมสาย LAN</span></button><button class="side-tool" data-tool="wifi"><span class="tool-glyph" aria-hidden="true">◔</span><span class="tool-label">เชื่อม Wi-Fi</span></button><button class="side-tool" data-wifi-settings><span class="tool-glyph" aria-hidden="true">⚙</span><span class="tool-label">ตั้งค่า Wi-Fi</span></button></div><div class="tool-cluster compact-tools"><span class="tool-cluster-title">อธิบายแผนผัง</span><button class="side-tool" data-tool="note"><span class="tool-glyph" aria-hidden="true">▰</span><span class="tool-label">โน้ต</span></button><button class="side-tool" data-tool="marker"><span class="tool-glyph" aria-hidden="true">✎</span><span class="tool-label">มาร์คเกอร์</span></button></div><div class="tool-cluster packet-cluster"><span class="tool-cluster-title">ทดสอบการสื่อสาร</span><button class="side-tool packet-tool" data-tool="packet"><span class="tool-glyph" aria-hidden="true">✉</span><span class="tool-copy"><span class="tool-label">ส่งแพ็กเก็ต</span><small>ต้นทาง → ปลายทาง</small></span><span class="tool-badge">TEST</span></button></div><button class="side-tool undo-tool" data-tool="undo"><span class="tool-glyph" aria-hidden="true">↶</span><span class="tool-label">ย้อนกลับ</span></button></div></aside><main class="canvas"><div class="room-tabs" role="toolbar" aria-label="ห้องในฉากนี้"></div><div class="canvas-view"><div class="canvas-sizer"><div class="canvas-scene"><div class="floorplan-holder"></div><div class="room-highlight" hidden></div><div class="campus-entrances"></div><svg class="wires"></svg><svg class="marker-layer"></svg></div></div></div><div class="campus-nav" hidden></div><div class="canvas-tip" data-step="พร้อมใช้งาน">ดับเบิลคลิกอุปกรณ์เพื่อเปิดการตั้งค่า</div></main><aside class="inspector"><h2 class="panel-title">ภาพรวมเครือข่าย</h2><div class="overview"><div class="stat"><strong data-count="devices">0</strong><span>อุปกรณ์</span></div><div class="stat"><strong data-count="links">0</strong><span>การเชื่อมต่อ</span></div></div><div class="net-status" data-net-status></div><div class="mission-panel" hidden></div></aside></div>`;
  [
    [".close", "ปิดหน้าต่าง"],
    [".min", "ย่อหน้าต่างลงแถบเครื่องมือ"],
    [".max", "ขยายหรือคืนขนาดหน้าต่าง"],
  ].forEach(([selector, label]) => {
    const button = el.querySelector(selector);
    button.setAttribute("aria-label", label);
    button.title = label;
  });
  el.querySelectorAll(".side-tool").forEach((button) => {
    if (button.querySelector(".tool-glyph")) return;
    const text = button.textContent.trim();
    const separator = text.indexOf(" ");
    if (separator < 0) return;
    const glyph = document.createElement("span");
    glyph.className = "tool-glyph";
    glyph.setAttribute("aria-hidden", "true");
    glyph.textContent = text.slice(0, separator);
    const label = document.createElement("span");
    label.className = "tool-label";
    label.textContent = text.slice(separator + 1);
    button.replaceChildren(glyph, label);
  });
  layer.appendChild(el);
  fitInLayer(el);
  makeResizable(el);
  state.el = el;
  windows.push(state);
  bindWorkspace(state);
  focusWindow(state);
  drawScene(state);
  new ResizeObserver(() => applyView(state)).observe(el.querySelector(".canvas-view"));
  render(state);
  syncMinimizedDock();
  return state;
}
// On small screens (e.g. 1024px) a new window's default position pushes its right edge, and the
// title-bar buttons, off screen: narrow it (CSS min-width still applies, so the cascade offset is kept),
// then slide it left if it still does not fit.
function fitInLayer(el, margin = 8) {
  const room = layer.clientWidth - margin;
  if (el.offsetLeft + el.offsetWidth <= room) return;
  el.style.width = room - el.offsetLeft + "px";
  if (el.offsetLeft + el.offsetWidth > room) el.style.left = Math.max(margin, room - el.offsetWidth) + "px";
}
// Resize a window by dragging any of its edges or corners (8 invisible strips
// along the frame). It stays inside #windowLayer and keeps the CSS minimum
// size; the Workspace's ResizeObserver then refits its floor plan.
function makeResizable(el) {
  for (const edge of ["n", "s", "e", "w", "ne", "nw", "se", "sw"]) {
    const h = document.createElement("div");
    h.className = "win-resize";
    h.dataset.edge = edge;
    h.setAttribute("aria-hidden", "true");
    el.appendChild(h);
    // No text selection while dragging the frame.
    h.addEventListener("mousedown", (e) => e.preventDefault());
    h.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || el.classList.contains("maximized")) return;
      e.preventDefault();
      e.stopPropagation();
      window.getSelection()?.removeAllRanges();
      // The narrowest the window can be without cutting off its panels: squeeze it
      // for a moment and read how wide its contents still need to be.
      const keepWidth = el.style.width;
      el.style.width = "0px";
      const contentMin = (el.querySelector(".window-body")?.scrollWidth || 0) + (el.offsetWidth - el.clientWidth);
      el.style.width = keepWidth;
      const css = getComputedStyle(el),
        minW = Math.max(parseFloat(css.minWidth) || 320, contentMin),
        minH = parseFloat(css.minHeight) || 240,
        room = layer.getBoundingClientRect(),
        start = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
      el.classList.add("resizing");
      h.setPointerCapture(e.pointerId);
      const move = (ev) => {
        const dx = ev.clientX - start.x,
          dy = ev.clientY - start.y;
        let { left, top, w, h: ht } = start;
        if (edge.includes("e")) w = Math.min(room.width - left, Math.max(minW, start.w + dx));
        if (edge.includes("s")) ht = Math.min(room.height - top, Math.max(minH, start.h + dy));
        if (edge.includes("w")) {
          // The right edge stays put: the left edge moves, never past the layer or the minimum width.
          left = Math.max(0, Math.min(start.left + start.w - minW, start.left + dx));
          w = start.left + start.w - left;
        }
        if (edge.includes("n")) {
          top = Math.max(0, Math.min(start.top + start.h - minH, start.top + dy));
          ht = start.top + start.h - top;
        }
        Object.assign(el.style, { left: left + "px", top: top + "px", width: w + "px", height: ht + "px" });
      };
      const up = () => {
        el.classList.remove("resizing");
        h.removeEventListener("pointermove", move);
        h.removeEventListener("pointerup", up);
        h.removeEventListener("pointercancel", up);
      };
      h.addEventListener("pointermove", move);
      h.addEventListener("pointerup", up);
      h.addEventListener("pointercancel", up);
    });
  }
}
// Same when the browser window is made smaller after windows are already open.
let fitTimer;
window.addEventListener("resize", () => {
  clearTimeout(fitTimer);
  fitTimer = setTimeout(() => {
    layer.querySelectorAll(".workspace, .desktop-app-window").forEach((el) => {
      if (!el.classList.contains("maximized") && !el.classList.contains("minimized")) fitInLayer(el);
    });
  }, 150);
});

// ================= Scenes =================
function sceneOf(w) {
  return window.Scenes ? Scenes.get(w.scene) : { id: "lab1", width: 700, height: 560, areas: [] };
}
function campusPhoto(w, scene = sceneOf(w)) {
  return scene.buildings && !w.buildingId ? Scenes.CAMPUS_VIEWS[w.campusView || "top"] : null;
}
function loadCampusPicture(w, url) {
  w.campusImages ??= new Map();
  if (!w.campusImages.has(url)) {
    const image = new Image();
    image.src = url;
    w.campusImages.set(url, image.decode().then(() => true, () => {
      w.campusImages.delete(url);
      return false;
    }));
  }
  return w.campusImages.get(url);
}
function drawScene(w) {
  const sc = sceneOf(w);
  w.scene = sc.id;
  const building = sc.buildings?.find((b) => b.id === w.buildingId);
  const photo = campusPhoto(w, sc);
  if (sc.buildings) Object.values(Scenes.CAMPUS_VIEWS).forEach((view) => loadCampusPicture(w, view.image));
  const canvas = w.el.querySelector(".canvas");
  canvas.classList.toggle("campus-overview", !!photo);
  const art = canvas.querySelector(".floorplan-holder");
  if (building) art.innerHTML = Scenes.campusInteriorSvg(sc, building);
  else if (photo) art.innerHTML = Scenes.campusSvg(sc, photo) + `<svg class="floorplan campus-backbone" width="${sc.width}" height="${sc.height}" viewBox="0 0 ${sc.width} ${sc.height}" aria-hidden="true"></svg>`;
  else art.innerHTML = window.Scenes ? Scenes.scenePhotoSvg(sc) : "";
  if (!photo) art.insertAdjacentHTML("beforeend", sc.areas.filter((a) => a.decor && (!building || buildingOf(sc, { x: a.x, y: a.y, w: a.w, h: a.h })?.id === building.id)).map((a) => `<div class="decor-veil" style="left:${a.x}px;top:${a.y}px;width:${a.w}px;height:${a.h}px"><span>${esc(a.name)} · ฉากประกอบ</span></div>`).join(""));
  const controls = w.el.querySelector(".campus-controls");
  controls.hidden = !sc.buildings;
  controls.querySelector(".campus-views").innerHTML = sc.buildings ? Object.entries(Scenes.CAMPUS_VIEWS).map(([id, view]) =>
    `<button type="button" data-campus-view="${id}" aria-pressed="${photo === view}">${view.label}</button>`).join("") : "";
  const nav = canvas.querySelector(".campus-nav");
  nav.hidden = !building;
  nav.innerHTML = building ? `<button type="button" data-campus-back>← แผนที่วิทยาลัย</button><strong>${esc(building.name)}</strong>` : "";
  const entrances = canvas.querySelector(".campus-entrances");
  entrances.innerHTML = photo ? sc.buildings.map((b) => {
    const roof = Scenes.campusRoof(sc, photo, b.id);
    return `<button type="button" data-building="${b.id}" style="left:${roof.x}px;top:${roof.y}px;width:${roof.w}px;height:${roof.h}px;--building-width:${b.w}" title="เปิดแปลนห้อง${esc(b.name)}"><span class="campus-building-label">${esc(b.name)}<span class="campus-building-status" data-building-status="${b.id}"></span></span></button>`;
  }).join("") : "";
  const changeCampusView = (id, buildingId = "") => {
    w.campusView = id;
    w.buildingId = buildingId;
    w.el.querySelectorAll(".packet-route,.packet-hop").forEach((el) => el.remove());
    drawScene(w);
    render(w);
    canvas.querySelector(".canvas-view").scrollTo(0, 0);
    const focusTarget = buildingId ? nav.querySelector("[data-campus-back]") : controls.querySelector("[data-campus-view=" + id + "]");
    focusTarget?.focus({ preventScroll: true });
    if (buildingId && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      canvas.querySelector(".canvas-sizer").animate(
        [{ transform: "scale(.86)", opacity: 0 }, { transform: "none", opacity: 1 }],
        { duration: 320, easing: "cubic-bezier(.2,.7,.2,1)" },
      );
    }
  };
  // Leaving the map: fly towards the building (its middle comes to the centre
  // of the canvas while growing), then the rooms take over. Resolves when done.
  const zoomIntoBuilding = (button) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return { done: Promise.resolve(), stop() {} };
    const sizer = canvas.querySelector(".canvas-sizer"),
      viewBox = canvas.querySelector(".canvas-view").getBoundingClientRect(),
      box = sizer.getBoundingClientRect(),
      roof = button.getBoundingClientRect(),
      cx = roof.left + roof.width / 2,
      cy = roof.top + roof.height / 2,
      grow = Math.min(6, Math.max(2.2, 0.8 * Math.min(viewBox.width / Math.max(roof.width, 1), viewBox.height / Math.max(roof.height, 1)))),
      dx = viewBox.left + viewBox.width / 2 - cx,
      dy = viewBox.top + viewBox.height / 2 - cy;
    sizer.style.transformOrigin = `${cx - box.left}px ${cy - box.top}px`;
    const flight = sizer.animate(
      [
        { transform: "none", opacity: 1 },
        { transform: `translate(${dx}px, ${dy}px) scale(${grow})`, opacity: 0.85, offset: 0.8 },
        { transform: `translate(${dx}px, ${dy}px) scale(${grow * 1.15})`, opacity: 0 },
      ],
      { duration: 560, easing: "cubic-bezier(.55,0,.8,.45)", fill: "forwards" },
    );
    return {
      done: flight.finished.catch(() => {}),
      stop() {
        flight.cancel();
        sizer.style.transformOrigin = "";
      },
    };
  };
  nav.querySelector("[data-campus-back]")?.addEventListener("click", () => changeCampusView(w.campusView || "top"));
  const openCampusPicture = async (button, image, view, buildingId) => {
    w.el.querySelectorAll("[data-building][aria-busy],[data-campus-view][aria-busy]").forEach((pending) => pending.removeAttribute("aria-busy"));
    if (button.getAttribute("aria-pressed") === "true") return;
    button.setAttribute("aria-busy", "true");
    const flight = buildingId ? zoomIntoBuilding(button) : null;
    const [loaded] = await Promise.all([loadCampusPicture(w, image), flight?.done]);
    // A later click or a scene change can supersede a pending picture.
    if (!button.isConnected || !button.hasAttribute("aria-busy")) return flight?.stop();
    button.removeAttribute("aria-busy");
    flight?.stop();
    if (loaded) changeCampusView(view, buildingId);
    else toast("โหลดภาพมุมมองวิทยาลัยไม่ได้");
  };
  controls.querySelectorAll("[data-campus-view]").forEach((button) => (button.onclick = () => {
    const id = button.dataset.campusView;
    openCampusPicture(button, Scenes.CAMPUS_VIEWS[id].image, id);
  }));
  entrances.querySelectorAll("[data-building]").forEach((button) => {
    const building = sc.buildings.find((b) => b.id === button.dataset.building);
    const image = Scenes.campusInteriorImage(building);
    const preload = () => loadCampusPicture(w, image);
    button.addEventListener("pointerenter", preload, { once: true });
    button.addEventListener("focus", preload, { once: true });
    // A decor building opens too, to look around; its rooms take no devices.
    button.onclick = () => {
      if (building.decor) toast(`${building.name}เป็นฉากประกอบ เข้าไปดูได้ แต่วางอุปกรณ์ไม่ได้`);
      openCampusPicture(button, image, w.campusView || "top", building.id);
    };
  });
  const scene = w.el.querySelector(".canvas-scene");
  scene.style.width = sc.width + "px";
  scene.style.height = sc.height + "px";
  const pick = w.el.querySelector("[data-scene-select]");
  if (pick && window.Scenes) {
    pick.innerHTML = Scenes.SCENES.map((x) => `<option value="${x.id}" ${x.id === sc.id ? "selected" : ""}>${x.buildings ? "5 อาคาร" : x.rooms + " ห้อง"} · ${esc(x.name)}</option>`).join("");
    // A mission's floor plan is part of the mission.
    pick.disabled = !!w.missionId;
  }
  renderRoomTabs(w, sc, building, photo);
  // Where the Workspace is (the building, or the scene), beside the window's name.
  w.el.querySelector(".window-title").dataset.place = building ? building.name : sc.name;
  applyView(w);
}
// ================= College map =================
// On the map of the whole college devices are hidden (they belong to the rooms
// inside each building); every building shows how many it has and whether any
// has a problem. Click a building to go in and work on them.
function onCampusMap(w) {
  return !!(sceneOf(w).buildings && !w.buildingId);
}
// The building a device stands in, by the room under the middle of its picture.
function buildingOf(sc, n) {
  const area = window.Scenes ? Scenes.areaOf(sc, n) : null;
  return area ? sc.buildings?.find((b) => area.id === b.id + "-hall" || b.rooms.some(([id]) => id === area.id)) || null : null;
}
function updateBuildingStatus(w) {
  const sc = sceneOf(w);
  const tags = w.el.querySelectorAll("[data-building-status]");
  if (!sc.buildings || !tags.length) return;
  const status = new Map((w.analysis?.devices || []).map((d) => [d.id, d.status]));
  tags.forEach((tag) => {
    if (sc.buildings.find((b) => b.id === tag.dataset.buildingStatus)?.decor) {
      tag.className = "campus-building-status decor";
      tag.textContent = "ฉากประกอบ";
      return;
    }
    const inside = w.nodes.filter((n) => buildingOf(sc, n)?.id === tag.dataset.buildingStatus);
    const problems = inside.filter((n) => status.has(n.id) && status.get(n.id) !== "ok").length;
    tag.className = "campus-building-status" + (!inside.length ? " empty" : problems ? " bad" : w.analysis ? " good" : "");
    tag.textContent = !inside.length
      ? "ยังไม่มีอุปกรณ์"
      : `${inside.length} อุปกรณ์ · ${problems ? `มีปัญหา ${problems}` : w.analysis ? "พร้อมใช้งาน" : "ยังไม่ได้ตรวจ"}`;
  });
}
// Cables between buildings, drawn on the map from roof to roof (devices are
// hidden there, so this is how a learner sees that two buildings are linked).
function updateBackbone(w) {
  const layer = w.el.querySelector(".campus-backbone");
  const sc = sceneOf(w), photo = campusPhoto(w, sc);
  if (!layer || !photo) return;
  const pairs = new Map();
  const fiber = new Set();
  for (const l of w.links) {
    if (l.kind === "wireless") continue;
    const a = buildingOf(sc, w.nodes.find((n) => n.id === l.a) || {}), b = buildingOf(sc, w.nodes.find((n) => n.id === l.b) || {});
    if (!a || !b || a === b) continue;
    const key = [a.id, b.id].sort().join("|");
    pairs.set(key, (pairs.get(key) || 0) + 1);
    if (l.media === "fiber") fiber.add(key);
  }
  const mid = (id) => {
    const r = Scenes.campusRoof(sc, photo, id);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  };
  layer.innerHTML = [...pairs].map(([key, count]) => {
    const [a, b] = key.split("|").map(mid);
    const label = count > 1 ? `<g transform="translate(${(a.x + b.x) / 2} ${(a.y + b.y) / 2})"><g class="backbone-tag"><rect x="-34" y="-13" width="68" height="26" rx="13" class="backbone-badge"/><text text-anchor="middle" dy="5">สาย ${count} เส้น</text></g></g>` : "";
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="backbone-casing"/><line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" class="backbone-line${fiber.has(key) ? " fiber" : ""}"/>${label}`;
  }).join("");
}
// While a cable waits for its other end on the college scene, say where it starts
// and that the other end may be in another building.
function cableTip(w) {
  const sc = sceneOf(w);
  const source = w.cableFrom && w.nodes.find((n) => n.id === w.cableFrom.id);
  if (!sc.buildings || !source) return;
  const from = buildingOf(sc, source);
  const tip = w.el.querySelector(".canvas-tip");
  tip.dataset.step = "กำลังเดินสาย";
  tip.textContent = onCampusMap(w)
    ? `สายจาก ${source.name} (${from?.name || "-"}) · คลิกอาคารปลายทาง แล้วคลิกอุปกรณ์ที่จะต่อ`
    : from && from.id !== w.buildingId
      ? `สายจาก ${source.name} (${from.name}) · คลิกอุปกรณ์ปลายทางในอาคารนี้`
      : `สายจาก ${source.name} · คลิกอุปกรณ์ปลายทาง หรือกลับแผนที่วิทยาลัยเพื่อต่อไปอาคารอื่น`;
}
// Room names live in a tab bar above the floor plan, not on it: point at a tab
// to outline that room, click it to zoom to it; "ทั้งหมด" shows the whole plan.
// Inside a college building the bar also has the way back to the map.
function renderRoomTabs(w, sc, building, photo) {
  const canvas = w.el.querySelector(".canvas"),
    bar = canvas.querySelector(".room-tabs"),
    mark = canvas.querySelector(".room-highlight");
  // Rooms only: corridors get no tab (devices can still go there).
  const areas = photo
    ? []
    : (building ? building.rooms.map(([id]) => sc.areas.find((a) => a.id === id)).filter(Boolean) : sc.areas).filter((a) => a.kind !== "corridor" && !a.decor);
  if (!areas.some((a) => a.id === w.roomFocus)) w.roomFocus = null;
  mark.hidden = true;
  canvas.classList.toggle("has-room-tabs", areas.length > 0 || !!building);
  if (!areas.length && !building) {
    bar.innerHTML = "";
    return;
  }
  // How many devices each room has, shown on its tab.
  const count = new Map();
  for (const n of w.nodes) {
    const id = Scenes.areaOf(sc, n)?.id;
    if (id) count.set(id, (count.get(id) || 0) + 1);
  }
  // During a mission only its rooms and rooms already in use get a tab; the others go in a menu.
  const focus = missionRoomIds(w, sc);
  let main = focus ? areas.filter((a) => focus.has(a.id) || count.has(a.id)) : areas;
  if (!main.length) main = areas;
  const more = areas.filter((a) => !main.includes(a));
  const back = building ? `<button type="button" class="room-tab back" data-room-back>← แผนที่วิทยาลัย</button>` : "";
  const all = areas.length > 1 ? `<button type="button" class="room-tab" data-room-tab="" aria-pressed="${!w.roomFocus}">ทั้งหมด</button>` : "";
  const badge = (a) => (count.get(a.id) ? `<span class="room-count" title="อุปกรณ์ในห้องนี้">${count.get(a.id)}</span>` : "");
  bar.innerHTML =
    back + all +
    main.map((a) => `<button type="button" class="room-tab" data-room-tab="${a.id}" aria-pressed="${areas.length === 1 || w.roomFocus === a.id}">${esc(a.name)}${badge(a)}</button>`).join("") +
    (more.length ? `<select class="room-more" aria-label="ห้องอื่นที่ไม่อยู่ในภารกิจ"><option value="">ห้องอื่น (${more.length})</option>${more.map((a) => `<option value="${a.id}" ${w.roomFocus === a.id ? "selected" : ""}>${esc(a.name)}${count.get(a.id) ? ` · ${count.get(a.id)}` : ""}</option>`).join("")}</select>` : "");
  bar.querySelector("[data-room-back]")?.addEventListener("click", () => canvas.querySelector("[data-campus-back]")?.click());
  const menu = bar.querySelector(".room-more");
  if (menu) menu.onchange = () => focusRoom(w, areas.find((a) => a.id === menu.value) || null);
  bar.querySelectorAll("[data-room-tab]").forEach((tab) => {
    const area = areas.find((a) => a.id === tab.dataset.roomTab);
    const show = () => {
      if (!area) return;
      Object.assign(mark.style, { left: area.x + "px", top: area.y + "px", width: area.w + "px", height: area.h + "px" });
      mark.hidden = false;
    };
    const hide = () => outlineRoom(w);
    tab.addEventListener("pointerenter", show);
    tab.addEventListener("focus", show);
    tab.addEventListener("pointerleave", hide);
    tab.addEventListener("blur", hide);
    tab.onclick = () => focusRoom(w, areas.length > 1 ? area : null);
  });
  outlineRoom(w);
}
// The chosen room stays outlined on the plan (none for "ทั้งหมด").
function outlineRoom(w) {
  const mark = w.el.querySelector(".room-highlight");
  if (mark) mark.hidden = true;
}
// The rooms of the mission on this Workspace (a student's mission or the teacher's
// draft), or null when there is none: then every room gets a tab.
function missionRoomIds(w, sc) {
  if (w.missionDraft) {
    const ids = new Set();
    for (const p of w.missionDraft.places || []) {
      const b = sc.buildings?.find((x) => x.id === p);
      if (b) b.rooms.forEach(([id]) => ids.add(id));
      else ids.add(p);
    }
    return ids.size ? ids : null;
  }
  return w.mission?.rooms?.length ? new Set(w.mission.rooms) : null;
}
// The tab bar follows the devices (counts, rooms coming into use).
function refreshRoomTabs(w) {
  const sc = sceneOf(w);
  if (!w.el.querySelector(".room-tabs")) return;
  const before = w.el.querySelector(".room-tabs").offsetHeight;
  renderRoomTabs(w, sc, sc.buildings?.find((b) => b.id === w.buildingId), campusPhoto(w, sc));
  if (w.el.querySelector(".room-tabs").offsetHeight !== before) applyView(w);
}
// Choose a room: the view shows only that room, fitted to the window (null: the whole plan).
function focusRoom(w, area) {
  w.roomFocus = area?.id || null;
  outlineRoom(w);
  applyView(w);
  w.el.querySelectorAll("[data-room-tab]").forEach((t) => t.setAttribute("aria-pressed", String((t.dataset.roomTab || null) === w.roomFocus)));
  const menu = w.el.querySelector(".room-more");
  if (menu) menu.value = [...menu.options].some((o) => o.value === w.roomFocus) ? w.roomFocus : "";
}
// What the canvas shows: the chosen room (a little margin around it), else the
// building, else the whole plan. It always fits the window, whatever its size.
function viewFrame(w) {
  const sc = sceneOf(w),
    building = sc.buildings?.find((b) => b.id === w.buildingId),
    outer = building || { x: 0, y: 0, w: sc.width, h: sc.height },
    room = w.roomFocus && sc.areas.find((a) => a.id === w.roomFocus),
    m = 14;
  if (!room) return { ...outer, clip: !!building };
  const x = Math.max(outer.x, room.x - m), y = Math.max(outer.y, room.y - m);
  return { x, y, w: Math.min(outer.x + outer.w, room.x + room.w + m) - x, h: Math.min(outer.y + outer.h, room.y + room.h + m) - y, clip: true };
}
// Fit the frame in the canvas: the scene never zooms freely, in every scene and mission.
function applyView(w) {
  // The tab bar's height (it grows with the text size) is where the plan starts.
  const tabs = w.el.querySelector(".room-tabs");
  if (tabs) w.el.querySelector(".canvas").style.setProperty("--room-tabs-h", (tabs.offsetHeight || 0) + "px");
  const view = w.el.querySelector(".canvas-view");
  if (!view || !view.clientWidth) return;
  const frame = viewFrame(w),
    fit = Math.min(view.clientWidth / frame.w, view.clientHeight / frame.h);
  w.zoom = 1;
  w.scale = Math.max(0.1, fit);
  const sizer = w.el.querySelector(".canvas-sizer");
  sizer.style.width = frame.w * w.scale + "px";
  sizer.style.height = frame.h * w.scale + "px";
  sizer.classList.toggle("building-frame", frame.clip);
  const layer = w.el.querySelector(".canvas-scene");
  layer.style.transform = `scale(${w.scale}) translate(${-frame.x}px, ${-frame.y}px)`;

  layer.style.setProperty("--entrance-scale", 1 / w.scale);
  layer.style.setProperty("--scene-scale", w.scale);
  // Building tags near the edge of the map are moved back inside it.
  const edges = sizer.getBoundingClientRect();
  layer.querySelectorAll(".campus-building-label").forEach((tag) => {
    tag.style.setProperty("--nudge", "0px");
    const r = tag.getBoundingClientRect(),
      over = Math.max(0, r.right - (edges.right - 6)) || -Math.max(0, edges.left + 6 - r.left);
    if (over) tag.style.setProperty("--nudge", `${-over / w.scale}px`);
  });
}
// A pointer position in Workspace coordinates (the ones node.x / node.y use).
function toCanvas(w, e) {
  const r = w.el.querySelector(".canvas-scene").getBoundingClientRect();
  return { x: (e.clientX - r.left) / w.scale, y: (e.clientY - r.top) / w.scale };
}
function scenePoint(w, point, fromPhoto = false) {
  const scene = sceneOf(w);
  const photo = campusPhoto(w, scene);
  return photo ? Scenes.campusPoint(scene, photo, point, fromPhoto) : point;
}
function toScene(w, e) {
  return scenePoint(w, toCanvas(w, e), true);
}
function placeItem(w, el, n, width = n.w, height = n.h) {
  const p = scenePoint(w, { x: n.x + width / 2, y: n.y + height / 2 });
  el.style.left = p.x - width / 2 + "px";
  el.style.top = p.y - height / 2 + "px";
}
function clampToScene(w, n, width = n.w, height = n.h) {
  const f = viewFrame(w);
  n.x = Math.max(f.x, Math.min(f.x + f.w - width, n.x));
  n.y = Math.max(f.y, Math.min(f.y + f.h - height, n.y));
}
// Where a new device goes: the middle of what the canvas shows now.
function visibleSpot(w) {
  const view = w.el.querySelector(".canvas-view"),
    r = view.getBoundingClientRect();
  const p = toScene(w, { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 });
  return { x: p.x - 55, y: p.y - 44 };
}
function setScene(w, id) {
  if (!window.Scenes || w.missionId || id === w.scene) return;
  snapshot(w);
  w.buildingId = null;
  w.roomFocus = null; // the new scene opens on its whole plan
  w.scene = Scenes.get(id).id;
  w.nodes.forEach((n) => clampToScene(w, n));
  w.notes.forEach((n) => clampToScene(w, n, 130, 105));
  const moved = gatherIntoBuildings(w);
  drawScene(w);
  render(w);
  toast(`เปลี่ยนฉากเป็น ${Scenes.get(id).name}${moved ? ` · ย้ายอุปกรณ์ ${moved} ชิ้นที่อยู่นอกอาคารไปไว้ใน${sceneOf(w).buildings.find((b) => !b.decor).name}` : ""}`);
}
// On the college scene a device must be in a building (the map hides devices):
// any left between buildings goes into the rooms of the first building, in a
// grid, filling one room before the next. Returns how many were moved.
function gatherIntoBuildings(w) {
  const sc = sceneOf(w);
  if (!sc.buildings) return 0;
  const lost = w.nodes.filter((n) => !buildingOf(sc, n));
  if (!lost.length) return 0;
  const home = sc.buildings.find((b) => !b.decor);
  const rooms = home.rooms.map(([id]) => sc.areas.find((a) => a.id === id)).filter((a) => a && !a.decor);
  // The first free place, room by room, scanning every 15 px: a device fits
  // where its picture does not overlap any other (rooms are small).
  const placed = w.nodes.filter((n) => !lost.includes(n));
  const free = (x, y, n) => placed.every((p) => Math.abs(p.x - x) >= (p.w + n.w) / 2 + 6 || Math.abs(p.y - y) >= (p.h + n.h) / 2 + 6);
  lost.forEach((n, i) => {
    let spot = null;
    for (const area of rooms) {
      for (let y = area.y + 10; !spot && y + n.h <= area.y + area.h - 5; y += 15) {
        for (let x = area.x + 10; x + n.w <= area.x + area.w - 5; x += 15) {
          if (free(x, y, n)) {
            spot = { x, y };
            break;
          }
        }
      }
      if (spot) break;
    }
    // The building is full: stack the extra ones, slightly offset, in its first room.
    spot ||= { x: rooms[0].x + 10 + (i % 5) * 12, y: rooms[0].y + 10 + (i % 5) * 12 };
    n.x = spot.x;
    n.y = spot.y;
    placed.push(n);
  });
  return lost.length;
}
// The room a device stands in (by the middle of its picture).
function roomName(w, n) {
  const area = window.Scenes ? Scenes.areaOf(sceneOf(w), n) : null;
  return area ? area.name : "";
}
function bindWorkspace(w) {
  const el = w.el,
    bar = el.querySelector(".titlebar");
  el.addEventListener("pointerdown", () => focusWindow(w));
  let moving = false,
    ox = 0,
    oy = 0;
  bar.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    moving = true;
    const r = el.getBoundingClientRect();
    ox = e.clientX - r.left;
    oy = e.clientY - r.top;
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener("pointermove", (e) => {
    if (!moving || el.classList.contains("maximized")) return;
    const lr = layer.getBoundingClientRect();
    el.style.left = Math.max(0, Math.min(lr.width - el.offsetWidth, e.clientX - lr.left - ox)) + "px";
    el.style.top = Math.max(0, Math.min(lr.height - el.offsetHeight, e.clientY - lr.top - oy)) + "px";
  });
  bar.addEventListener("pointerup", () => (moving = false));
  // Double-click the title bar to maximize or restore, as on a desktop.
  bar.addEventListener("dblclick", (e) => {
    if (!e.target.closest("button")) el.classList.toggle("maximized");
  });
  el.querySelector(".close").onclick = () => closeWorkspace(w);
  el.querySelector(".min").onclick = () => minimizeWorkspace(w);
  el.querySelector(".max").onclick = () => el.classList.toggle("maximized");
  el.querySelector(".test-window").onclick = () => testNetwork(w);
  el.querySelector(".mission-check").onclick = () => window.CAI?.checkMission(w);
  el.querySelectorAll("[data-tool]").forEach((b) => (b.onclick = () => toolCommand(w, b.dataset.tool)));
  el.querySelector("[data-scene-select]").onchange = (e) => setScene(w, e.target.value);
  el.querySelectorAll(".side-device").forEach((b) => {
    b.ondragstart = (e) => {
      e.dataTransfer.setData("text/device", b.dataset.type);
      e.dataTransfer.setData("text/device-model", selectedModel(w, b.dataset.type));
    };
    b.onclick = () => {
      const p = visibleSpot(w);
      addDevice(w, b.dataset.type, p.x, p.y);
    };
  });
  const c = el.querySelector(".canvas");
  c.addEventListener("dragover", (e) => e.preventDefault());
  c.addEventListener("drop", (e) => {
    e.preventDefault();
    const t = e.dataTransfer.getData("text/device");
    if (!t) return;
    const p = toScene(w, e);
    addDevice(w, t, p.x - 55, p.y - 44, e.dataTransfer.getData("text/device-model"));
  });
  bindCanvasTools(w, c);
}
function bindDeviceSettings(w, el) {
  el.querySelector("[data-field=name]").onchange = (e) => {
    const n = getSelected(w);
    if (n) {
      snapshot(w);
      n.name = e.target.value.trim() || n.name;
      render(w);
    }
  };
  // Network settings of the selected device.
  ["ip", "mask", "gateway", "dns"].forEach((f) => {
    el.querySelector(`[data-field=${f}]`).onchange = (e) => {
      const n = getSelected(w);
      if (!n) return;
      snapshot(w);
      n[f] = e.target.value.trim();
      render(w);
    };
  });
  el.querySelector("[data-field=dhcp]").onchange = (e) => {
    const n = getSelected(w);
    if (!n) return;
    snapshot(w);
    n.dhcp = e.target.value === "dhcp";
    render(w);
    toast(n.dhcp ? `${n.name} จะรับ IP อัตโนมัติจาก Router` : `${n.name} ใช้ IP ที่กำหนดเอง`);
  };
  el.querySelector("[data-router-settings]").onclick = () => showRouterSettings(w, getSelected(w));
  el.querySelectorAll("[data-size]").forEach(
    (b) => (b.onclick = () => resizeSelected(w, b.dataset.size === "up" ? 1.18 : 0.84)),
  );
  el.querySelector(".delete").onclick = () => deleteSelected(w);
  el.querySelector("[data-connect-port]").onclick = () => {
    const n = getSelected(w);
    if (!n) return;
    el.close();
    chooseDevicePort(w, n);
  };
}
const dockButtonRect = (w) => document.querySelector(`#minimizedArea [data-ws-id="${w.id}"]`)?.getBoundingClientRect();
function focusWindow(w) {
  active = w;
  const wasHidden = w.el.classList.contains("minimized") || w.el.classList.contains("minimizing");
  // Restoring from the Dock: grow back out of its Dock icon (read the icon's position before it is removed).
  const from = wasHidden ? dockButtonRect(w) : null;
  window.WindowMotion?.cancel(w.el);
  w.el.classList.remove("minimized", "minimizing");
  w.el.style.zIndex = ++zTop;
  syncMinimizedDock();
  if (from) window.WindowMotion?.restore(w.el, from);
}
function minimizeWorkspace(w) {
  if (w.el.classList.contains("minimized") || w.el.classList.contains("minimizing")) return;
  // Put the Dock icon in place first so the window can shrink into it, then hide the window.
  w.el.classList.add("minimizing");
  if (active === w) active = windows.find((x) => !x.el.classList.contains("minimized") && !x.el.classList.contains("minimizing")) || null;
  syncMinimizedDock();
  const hide = () => {
    w.el.classList.remove("minimizing");
    w.el.classList.add("minimized");
  };
  if (window.WindowMotion) window.WindowMotion.minimize(w.el, dockButtonRect(w), hide);
  else hide();
}
function closeWorkspace(w, force) {
  if (!force && w.dirty && window.CAI) return window.CAI.confirmClose(w);
  w.el.remove();
  windows = windows.filter((x) => x !== w);
  active = windows.find((x) => !x.el.classList.contains("minimized")) || null;
  if (active) focusWindow(active);
  syncMinimizedDock();
}
function syncMinimizedDock() {
  const area = document.querySelector("#minimizedArea");
  area.innerHTML = "";
  windows
    .filter((w) => w.el.classList.contains("minimized") || w.el.classList.contains("minimizing"))
    .forEach((w, i) => {
      const b = document.createElement("button");
      b.className = "minimized-app";
      b.dataset.wsId = w.id;
      b.title = w.name;
      b.textContent = String(i + 1);
      b.onclick = () => focusWindow(w);
      area.appendChild(b);
    });
  window.DesktopWindows?.renderMinimized(area);
}
window.syncMinimizedDock = syncMinimizedDock;
window.nextDesktopZ = () => ++zTop;
function snapshot(w) {
  w.history.push(JSON.stringify({ nodes: w.nodes, links: w.links, notes: w.notes, strokes: w.strokes }));
  if (w.history.length > 30) w.history.shift();
  markDirty(w);
}
function getSelected(w) {
  return w.nodes.find((n) => n.id === w.selected);
}
function esc(s) {
  return String(s).replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
function render(w) {
  const scene = w.el.querySelector(".canvas-scene");
  scene.querySelectorAll(".node,.note").forEach((n) => n.remove());
  w.nodes.forEach((n) => {
    const d = document.createElement("div");
    const st = w.analysis?.devices.find((x) => x.id === n.id);
    d.className =
      "node" +
      (w.selected === n.id ? " active" : "") +
      (n.wifi ? " wifi-on" : "") +
      (st && st.status !== "ok" ? " st-" + st.status : "");
    d.dataset.id = n.id;
    d.dataset.type = n.type;
    d.tabIndex = 0;
    d.setAttribute("aria-label", n.name);
    Object.assign(d.style, { width: n.w + "px", height: n.h + "px" });
    placeItem(w, d, n);
    const shownIp = n.dhcp ? (st?.ip ? st.ip : "DHCP") : n.ip;
    d.innerHTML = `<span class="product"></span><span class="node-name">${esc(n.name)}</span>${shownIp ? `<span class="node-ip">${esc(shownIp)}</span>` : ""}<button class="port" type="button" aria-label="เลือกพอร์ตเสียบสาย" title="เลือกพอร์ต หรือ ลากสายไปยังอุปกรณ์ปลายทาง"></button><span class="resize-device"></span>`;
    scene.appendChild(d);
    bindNode(w, d, n);
  });
  w.notes.forEach((note) => renderNote(w, scene, note));
  drawLinks(w);
  drawMarkers(w);
  updateWorkspace(w);
  updateBuildingStatus(w);
  updateBackbone(w);
  cableTip(w);
  refreshRoomTabs(w);
}
function center(n) {
  return { x: n.x + n.w / 2, y: n.y + n.h / 2 };
}
function canvasCenter(w, n) {
  return scenePoint(w, center(n));
}
function drawLinks(w) {
  const svg = w.el.querySelector(".wires");
  const { results } = DevicePorts.allocate(w.nodes, w.links);
  let h = w.links
    .map((l, i) => {
      const a = w.nodes.find((n) => n.id === l.a),
        b = w.nodes.find((n) => n.id === l.b);
      if (!a || !b) return "";
      const p = canvasCenter(w, a),
        q = canvasCenter(w, b),
        m = (p.x + q.x) / 2;
      return `<path data-link-index="${i}" class="wire${l.kind === "wireless" ? " wireless" : results[i]?.wan ? " wan" : results[i]?.error ? " invalid" : ""}${l.media === "fiber" ? " fiber" : ""}${w.selectedLink === i ? " selected" : ""}" d="M${p.x} ${p.y} C${m} ${p.y},${m} ${q.y},${q.x} ${q.y}"/>`;
    })
    .join("");
  const wiredSource = w.wire && w.nodes.find((n) => n.id === w.wire.from);
  if (wiredSource) {
    const a = wiredSource,
      p = canvasCenter(w, a),
      q = w.wire,
      m = (p.x + q.x) / 2;
    h += `<path class="wire-preview" d="M${p.x} ${p.y} C${m} ${p.y},${m} ${q.y},${q.x} ${q.y}"/>`;
  }
  svg.innerHTML = h;
}
function selectLink(w, i, e) {
  if (!w?.links[i]) return;
  focusWindow(w);
  w.selectedLink = i;
  w.selected = null;
  w.el.querySelectorAll(".node").forEach((x) => x.classList.remove("active"));
  drawLinks(w);
  updateWorkspace(w);
  const c = w.el.querySelector(".canvas"),
    cr = c.getBoundingClientRect(),
    link = w.links[i],
    a = w.nodes.find((n) => n.id === link.a),
    b = w.nodes.find((n) => n.id === link.b);
  let box = c.querySelector(".link-actions");
  if (!box) {
    box = document.createElement("div");
    box.className = "link-actions";
    box.innerHTML = '<strong></strong><button type="button">ลบการเชื่อมต่อ</button>';
    c.appendChild(box);
    box.querySelector("button").onclick = () => deleteSelectedLink(w);
  }
  const assignment = DevicePorts.allocate(w.nodes, w.links).results[i];
  const connection = link.kind === "wireless" ? "Wi-Fi" : assignment?.wan ? "WAN" : "LAN";
  const end = (node, portId) => [node?.name, DevicePorts.modelOf(node)?.ports.find((p) => p.id === portId)?.label].filter(Boolean).join(" · ");
  box.querySelector("strong").textContent = `${connection} · ${end(a, assignment?.aPort)} ↔ ${end(b, assignment?.bPort)}`;
  box.style.left = Math.max(100, Math.min(cr.width - 100, e.clientX - cr.left)) + "px";
  box.style.top = Math.max(65, Math.min(cr.height - 20, e.clientY - cr.top)) + "px";
  box.classList.add("show");
  toast("เลือกเส้นแล้ว — กดปุ่มลบหรือ Delete");
}
function deleteSelectedLink(w) {
  if (!w || !Number.isInteger(w.selectedLink) || !w.links[w.selectedLink]) return;
  snapshot(w);
  w.links.splice(w.selectedLink, 1);
  w.selectedLink = null;
  w.el.querySelector(".link-actions")?.classList.remove("show");
  drawLinks(w);
  updateWorkspace(w);
  toast("ลบการเชื่อมต่อแล้ว");
}
function clearLinkSelection(w) {
  if (!w) return;
  w.selectedLink = null;
  w.el.querySelector(".link-actions")?.classList.remove("show");
  drawLinks(w);
}
function chooseDevicePort(w, node) {
  const source = w.nodes.find((n) => n.id === w.cableFrom?.id);
  if (source && source !== node) showCablePorts(w, source, node, w.cableFrom.port);
  else showCablePorts(w, node);
}

function showCablePorts(w, source, target, sourcePort) {
  const { used } = DevicePorts.allocate(w.nodes, w.links);
  const hasSfp = (node) => DevicePorts.modelOf(node).ports.some((p) => p.kind === "sfp");
  let media = w.cableFrom?.media || (hasSfp(source) && (!target || hasSfp(target)) ? "fiber" : "utp");
  const portSelect = (node, name, current) => {
    const occupied = used.get(String(node.id));
    return `<label>${name} · ${esc(node.name)}
      <select name="${name === "ต้นทาง" ? "source" : "target"}" required>
        <option value="">เลือกพอร์ต</option>
        ${DevicePorts.modelOf(node).ports.filter((p) => (p.kind === "sfp") === (media === "fiber")).map((p) => {
          const busy = occupied?.get(p.id);
          const peer = busy && w.nodes.find((n) => n.id === busy.peer);
          const status = busy ? " · ใช้แล้ว" + (peer ? " (" + peer.name + ")" : "") : " · ว่าง";
          return `<option value="${p.id}" ${busy ? "disabled" : ""} ${current === p.id && !busy ? "selected" : ""}>${esc(portLabel(p) + status)}</option>`;
        }).join("")}
      </select></label>`;
  };
  const mediaPick = `<fieldset class="cable-media"><legend>ชนิดสาย</legend><label><input type="radio" name="media" value="utp" ${media === "utp" ? "checked" : ""}> สาย UTP (RJ-45) · ไม่เกิน 100 ม.</label><label><input type="radio" name="media" value="fiber" ${media === "fiber" ? "checked" : ""}> สายใยแก้วนำแสง (SFP) · ใช้ระหว่างอาคาร</label></fieldset>`;
  showDialog(target ? "เลือกพอร์ตทั้งสองฝั่ง" : "เลือกพอร์ตต้นทาง", `<form class="cable-form">
    ${mediaPick}<div data-port-picks>${portSelect(source, "ต้นทาง", sourcePort)}${target ? portSelect(target, "ปลายทาง") : ""}</div>
    <p class="hint-line">สาย UTP เสียบพอร์ต LAN (พอร์ต WAN แยกจาก LAN) ส่วนสายใยแก้วเสียบพอร์ต SFP ของ Switch ทั้งสองฝั่ง · Wi-Fi ใช้เครื่องมือเชื่อม Wi-Fi</p>
    <div class="dialog-actions"><button type="button" data-cable-cancel>ยกเลิก</button><button type="submit" class="primary-btn">${target ? "เสียบสาย" : "เลือกปลายทาง"}</button></div>
    </form>`, { noClose: true });
  const dialog = document.querySelector("#dialog");
  const form = dialog.querySelector(".cable-form");
  form.querySelector("[data-cable-cancel]").onclick = () => dialog.close();
  form.querySelectorAll("[name=media]").forEach((r) => (r.onchange = () => {
    media = r.value;
    form.querySelector("[data-port-picks]").innerHTML = portSelect(source, "ต้นทาง") + (target ? portSelect(target, "ปลายทาง") : "");
  }));
  form.onsubmit = (event) => {
    event.preventDefault();
    const aPort = form.elements.source.value;
    if (!target) {
      toolCommand(w, "wire");
      w.cableFrom = { id: source.id, port: aPort, media };
      dialog.close();
      toast("เลือกอุปกรณ์ปลายทาง");
      cableTip(w);
      return;
    }
    const link = { a: source.id, aPort, b: target.id, bPort: form.elements.target.value, kind: "cable", ...(media === "fiber" ? { media } : {}) };
    const assigned = DevicePorts.allocate(w.nodes, [...w.links, link]).results.at(-1);
    if (!assigned || assigned.error) return toast(assigned?.error === "MEDIA_MISMATCH" ? "สายใยแก้วต้องเสียบพอร์ต SFP ทั้งสองฝั่ง" : "พอร์ตไม่ว่างหรือไม่ถูกต้อง");
    snapshot(w);
    w.links.push(link);
    toolCommand(w, "select");
    dialog.close();
    render(w);
    toast(media === "fiber" ? "เสียบสายใยแก้วนำแสงแล้ว" : assigned.wan ? "เสียบสายที่ WAN แล้ว · แยกจากวง LAN" : "เสียบสาย LAN แล้ว");
  };
}

function portLabel(port) {
  return port.label + (port.poe ? " · PoE" : port.poeIn ? " · รับ PoE" : "");
}

function renderDevicePorts(w, n, target) {
  const model = DevicePorts.modelOf(n);
  if (!model) { target.replaceChildren(); return; }
  const open = target.dataset.nodeId === String(n.id) ? target.querySelector("details")?.open : model.ports.length <= 5;
  target.dataset.nodeId = n.id;
  const occupied = DevicePorts.allocate(w.nodes, w.links).used.get(String(n.id));
  const summary = model.ports.length - occupied.size;
  target.innerHTML = `<details ${open ? "open" : ""}>
    <summary>${esc(model.name)} · ว่าง ${summary}/${model.ports.length}</summary>
    <ul>${model.ports.map((p) => {
      const plugged = occupied.get(p.id);
      const peer = plugged && w.nodes.find((node) => node.id === plugged.peer);
      const peerPort = peer && DevicePorts.modelOf(peer).ports.find((port) => port.id === plugged.peerPort);
      const status = plugged ? ["ใช้แล้ว", peer?.name, peerPort?.label].filter(Boolean).join(" · ") : "ว่าง";
      const unplug = plugged ? `<button type="button" data-unplug="${plugged.linkIndex}" aria-label="ถอดสายที่ ${esc(portLabel(p))}">ถอด</button>` : "";
      return `<li><span>${esc(portLabel(p))}</span><small class="${plugged ? "used" : "free"}">${esc(status)}</small>${unplug}</li>`;
    }).join("")}</ul></details>
    ${model.wifi ? `<div class="wifi-port-state">Wi-Fi · ${n.wifi ? "เปิด" : "ปิด"} · ${model.wifi === "ap" ? "กระจายสัญญาณ" : "รับสัญญาณ"}</div>` : ""}`;
  target.querySelectorAll("[data-unplug]").forEach((button) => (button.onclick = () => {
    w.selectedLink = Number(button.dataset.unplug);
    deleteSelectedLink(w);
  }));
}

function bindNode(w, el, n) {
  let move = false,
    from = null,
    dragged = false,
    pressX = 0,
    pressY = 0,
    resize = false,
    dx = 0,
    dy = 0,
    sw = 0,
    sh = 0,
    sx = 0,
    sy = 0;
  el.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    focusWindow(w);
    clearLinkSelection(w);
    if (w.mode === "packet" || packetTransfer) {
      e.stopPropagation();
      handlePacketClick(w, n);
      return;
    }
    if (w.mode === "wifi") {
      e.stopPropagation();
      handleWifiClick(w, n);
      return;
    }
    if (e.target.classList.contains("port") || e.target.classList.contains("resize-device")) return;
    if (w.mode === "wire") {
      e.stopPropagation();
      chooseDevicePort(w, n);
      return;
    }
    move = true;
    dragged = false;
    pressX = e.clientX;
    pressY = e.clientY;
    from = { x: n.x, y: n.y };
    selectDevice(w, n);
    const p = toCanvas(w, e), anchor = canvasCenter(w, n);
    dx = p.x - anchor.x;
    dy = p.y - anchor.y;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!move) return;
    if (!dragged) {
      if (e.clientX === pressX && e.clientY === pressY) return;
      snapshot(w);
      dragged = true;
    }
    const p = toCanvas(w, e), next = scenePoint(w, { x: p.x - dx, y: p.y - dy }, true);
    n.x = next.x - n.w / 2;
    n.y = next.y - n.h / 2;
    clampToScene(w, n);
    placeItem(w, el, n);
    drawLinks(w);
  });
  const endMove = () => {
    if (move && dragged && Scenes.isDecor(sceneOf(w), n)) {
      toast(`${Scenes.areaOf(sceneOf(w), n).name}เป็นฉากประกอบ วางอุปกรณ์ไม่ได้`);
      Object.assign(n, from);
      placeItem(w, el, n);
      drawLinks(w);
    }
    if (move && dragged) updateWorkspace(w);
    move = false;
  };
  el.addEventListener("pointerup", endMove);
  el.addEventListener("pointercancel", endMove);
  el.addEventListener("dblclick", (e) => {
    if (w.mode === "select" && !packetTransfer && !dragged && !e.target.closest(".port,.resize-device")) {
      openDeviceSettings(w, n.id);
    }
  });
  el.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    showDeviceMenu(w, n, el, e);
  });
  el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" || e.target !== el) return;
    e.preventDefault();
    openDeviceSettings(w, n.id);
  });
  const rh = el.querySelector(".resize-device");
  rh.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    snapshot(w);
    resize = true;
    sw = n.w;
    sh = n.h;
    sx = e.clientX;
    sy = e.clientY;
    rh.setPointerCapture(e.pointerId);
  });
  rh.addEventListener("pointermove", (e) => {
    if (!resize) return;
    n.w = Math.max(75, Math.min(220, sw + (e.clientX - sx) / w.scale));
    n.h = Math.max(60, Math.min(176, sh + (e.clientY - sy) / w.scale));
    el.style.width = n.w + "px";
    el.style.height = n.h + "px";
    placeItem(w, el, n);
    drawLinks(w);
  });
  rh.addEventListener("pointerup", () => {
    resize = false;
    updateWorkspace(w);
  });
  const port = el.querySelector(".port");
  port.onclick = (event) => {
    if (event.detail === 0) chooseDevicePort(w, n);
  };
  port.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    focusWindow(w);
    const p = canvasCenter(w, n);
    w.wire = { from: n.id, x: p.x, y: p.y };
    const controller = new AbortController();
    const opts = { signal: controller.signal };
    window.addEventListener("pointermove", (event) => {
      if (event.pointerId !== e.pointerId) return;
      Object.assign(w.wire, toCanvas(w, event));
      drawLinks(w);
    }, opts);
    const end = (event) => {
      if (event.pointerId !== e.pointerId) return;
      controller.abort();
      w.wire = null;
      drawLinks(w);
      if (event.type === "pointercancel") return;
      const element = document.elementFromPoint(event.clientX, event.clientY)?.closest(".node");
      const target = element?.closest(".workspace") === w.el && w.nodes.find((x) => x.id === element.dataset.id);
      if (target && target !== n) showCablePorts(w, n, target);
      else if (Math.hypot(event.clientX - e.clientX, event.clientY - e.clientY) < 9) chooseDevicePort(w, n);
    };
    window.addEventListener("pointerup", end, opts);
    window.addEventListener("pointercancel", end, opts);
  });
}
function renderNote(w, scene, n) {
  const el = document.createElement("div");
  el.className = "note";
  placeItem(w, el, n, 130, 105);
  el.innerHTML = `<textarea placeholder="พิมพ์โน้ต...">${esc(n.text)}</textarea>`;
  scene.appendChild(el);
  const ta = el.querySelector("textarea");
  ta.oninput = () => {
    n.text = ta.value;
    markDirty(w);
  };
  let drag = false,
    dx = 0,
    dy = 0;
  el.addEventListener("pointerdown", (e) => {
    if (e.target === ta) return;
    drag = true;
    const p = toCanvas(w, e), anchor = scenePoint(w, { x: n.x + 65, y: n.y + 52.5 });
    dx = p.x - anchor.x;
    dy = p.y - anchor.y;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const p = toCanvas(w, e), next = scenePoint(w, { x: p.x - dx, y: p.y - dy }, true);
    n.x = next.x - 65;
    n.y = next.y - 52.5;
    clampToScene(w, n, 130, 105);
    placeItem(w, el, n, 130, 105);
  });
  el.addEventListener("pointerup", () => (drag = false));
}
function drawMarkers(w) {
  w.el.querySelector(".marker-layer").innerHTML = w.strokes.map((stroke) => {
    const points = stroke.map(([x, y]) => {
      const p = scenePoint(w, { x, y });
      return `${p.x},${p.y}`;
    }).join(" ");
    return `<polyline class="marker-stroke" points="${points}"/>`;
  }).join("");
}
function bindCanvasTools(w, c) {
  let drawing = false,
    stroke = null;
  c.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (w.mode === "note" && !e.target.closest(".node,.note")) {
      const p = toScene(w, e);
      snapshot(w);
      w.notes.push({ id: "note" + Date.now(), x: p.x - 65, y: p.y - 52, text: "" });
      render(w);
      toolCommand(w, "select");
      return;
    }
    if (w.mode === "marker" && !e.target.closest(".node,.note")) {
      snapshot(w);
      drawing = true;
      const p = toScene(w, e);
      stroke = [[p.x, p.y]];
      w.strokes.push(stroke);
      c.setPointerCapture(e.pointerId);
      drawMarkers(w);
    }
  });
  c.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const p = toScene(w, e);
    stroke.push([p.x, p.y]);
    drawMarkers(w);
  });
  c.addEventListener("pointerup", () => (drawing = false));
}
function handlePacketClick(w, n) {
  if (!packetTransfer) {
    packetTransfer = { w, n };
    w.packetFrom = n.id;
    w.el.querySelectorAll(".node").forEach((x) => x.classList.toggle("packet-source", x.dataset.id === n.id));
    windows.forEach((v) => {
      const tip = v.el.querySelector(".canvas-tip");
      v.el.classList.add("packet-targeting");
      tip.dataset.step = "2 จาก 2 · เลือกปลายทาง";
      tip.textContent = `ต้นทาง: ${n.name} (${w.name}) — คลิกอุปกรณ์ปลายทาง`;
    });
    toast("เลือกอุปกรณ์ปลายทางในหน้าต่างเดิมหรือ Workspace อื่น");
  } else {
    const source = packetTransfer;
    if (source.w === w && source.n.id === n.id) return toast("กรุณาเลือกอุปกรณ์ปลายทางคนละเครื่อง");
    packetTransfer = null;
    source.w.packetFrom = null;
    windows.forEach((v) => {
      v.el.classList.remove("packet-mode", "packet-targeting");
      v.el.querySelectorAll(".node").forEach((x) => x.classList.remove("packet-source"));
      const tip = v.el.querySelector(".canvas-tip");
      tip.dataset.step = "พร้อมใช้งาน";
      tip.textContent = "เลือกเครื่องมือส่งแพ็กเก็ตเพื่อทดสอบการสื่อสาร";
    });
    if (source.w === w) (window.CAI ? window.CAI.sendPacket(w, source.n, n) : animatePacket(w, source.n, n));
    else animateCrossPacket(source.w, source.n, w, n);
    toolCommand(source.w, "select");
  }
}
function animatePacket(w, a, b) {
  const scene = w.el.querySelector(".canvas-scene"),
    p = canvasCenter(w, a),
    q = canvasCenter(w, b),
    route = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
    env = document.createElement("div");
  route.classList.add("packet-route");
  route.setAttribute("viewBox", `0 0 ${scene.clientWidth} ${scene.clientHeight}`);
  route.setAttribute("preserveAspectRatio", "none");
  route.innerHTML = `<polyline class="packet-route-glow" points="${p.x},${p.y} ${q.x},${q.y}"></polyline><polyline class="packet-route-flow" points="${p.x},${p.y} ${q.x},${q.y}"></polyline>`;
  scene.appendChild(route);
  env.className = "packet packet-hop packet-moving";
  env.innerHTML = '<span class="packet-symbol">✉</span><span class="packet-label">กำลังส่ง</span>';
  env.style.left = p.x + "px";
  env.style.top = p.y + "px";
  scene.appendChild(env);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      env.style.left = q.x + "px";
      env.style.top = q.y + "px";
    }),
  );
  setTimeout(() => {
    env.classList.remove("packet-moving");
    env.classList.add("packet-success");
    env.querySelector(".packet-symbol").textContent = "✓";
    env.querySelector(".packet-label").textContent = "ถึงปลายทางแล้ว";
    const bEl = w.el.querySelector(`.node[data-id="${b.id}"]`);
    if (bEl) {
      bEl.classList.add("pulse-node");
      setTimeout(() => bEl.classList.remove("pulse-node"), 1100);
    }
    toast(`ส่ง Packet จาก ${a.name} ไป ${b.name} สำเร็จ`);
    setTimeout(() => {
      env.remove();
      route.classList.add("packet-route-out");
      setTimeout(() => route.remove(), 220);
    }, 650);
  }, 1050);
}
function animateCrossPacket(fromW, a, toW, b) {
  const aEl = fromW.el.querySelector(`.node[data-id="${a.id}"]`),
    bEl = toW.el.querySelector(`.node[data-id="${b.id}"]`);
  if (!aEl || !bEl) return toast("ไม่พบอุปกรณ์ต้นทางหรือปลายทาง");
  const dr = desktop.getBoundingClientRect(),
    ar = aEl.getBoundingClientRect(),
    br = bEl.getBoundingClientRect(),
    env = document.createElement("div"),
    route = document.createElement("div"),
    startX = ar.left - dr.left + ar.width / 2,
    startY = ar.top - dr.top + ar.height / 2,
    endX = br.left - dr.left + br.width / 2,
    endY = br.top - dr.top + br.height / 2,
    distance = Math.hypot(endX - startX, endY - startY),
    angle = Math.atan2(endY - startY, endX - startX) * (180 / Math.PI);
  route.className = "cross-packet-route";
  route.style.left = startX + "px";
  route.style.top = startY + "px";
  route.style.width = distance + "px";
  route.style.transform = `rotate(${angle}deg)`;
  desktop.appendChild(route);
  env.className = "cross-packet";
  env.textContent = "✉";
  env.style.left = startX - 12 + "px";
  env.style.top = startY - 12 + "px";
  desktop.appendChild(env);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      env.style.left = endX - 12 + "px";
      env.style.top = endY - 12 + "px";
      env.style.transform = "rotate(8deg) scale(1.15)";
    }),
  );
  setTimeout(() => {
    env.remove();
    route.remove();
    focusWindow(toW);
    bEl.classList.add("pulse-node");
    setTimeout(() => bEl.classList.remove("pulse-node"), 1100);
    // Each workspace is its own network with no cable between them, so the packet cannot arrive.
    showDialog(
      "ส่ง Packet ไม่สำเร็จ",
      `<p><b>${esc(a.name)}</b> [${esc(fromW.name)}] → <b>${esc(b.name)}</b> [${esc(toW.name)}]</p><p>แต่ละ Workspace คือเครือข่ายแยกกัน ไม่มีสายหรือ Wi-Fi เชื่อมถึงกัน Packet จึงไปไม่ถึงปลายทาง</p><p class="hint-line">💡 ลองส่ง Packet ระหว่างเครื่องใน Workspace เดียวกัน</p>`,
    );
  }, 1550);
}
function handleWifiClick(w, n) {
  const role = DevicePorts.modelOf(n).wifi;
  if (!role) return toast("อุปกรณ์รุ่นนี้ใช้สาย LAN");
  if (!w.wifiFrom) {
    w.wifiFrom = n.id;
    toast("เลือกอุปกรณ์ปลายทางสำหรับ Wi-Fi");
  } else if (w.wifiFrom !== n.id) {
    const from = w.nodes.find((x) => x.id === w.wifiFrom);
    if (!from) {
      w.wifiFrom = null;
      return handleWifiClick(w, n);
    }
    const fromRole = DevicePorts.modelOf(from).wifi;
    if (fromRole === role) return toast("เลือกตัวกระจาย Wi-Fi และเครื่องลูกข่ายอย่างละหนึ่งตัว");
    if (
      !w.links.some(
        (l) => ((l.a === from.id && l.b === n.id) || (l.a === n.id && l.b === from.id)) && l.kind === "wireless",
      )
    ) {
      snapshot(w);
      from.wifi = true;
      n.wifi = true;
      // The client joins the network broadcast by the Router / Access Point side.
      const ap = role === "ap" ? n : from,
        client = ap === from ? n : from;
      ap.ssid = ap.ssid || "CAI-Classroom";
      if (ap.password === undefined) ap.password = "classroom123";
      client.ssid = ap.ssid;
      client.password = ap.password;
      w.links.push({ a: from.id, b: n.id, kind: "wireless" });
      toast(`เชื่อมต่อ ${from.name} กับ ${n.name} ผ่าน Wi-Fi แล้ว`);
    }
    w.wifiFrom = null;
    toolCommand(w, "select");
    render(w);
  }
}
function showRouterSettings(w, router, initial = "LAN", devices = []) {
  const sections = {
    LAN: [["IP Address", "ip", router.ip || ""], ["Subnet Mask", "mask", router.mask ?? "255.255.255.0"]],
    DHCP: [["เปิด DHCP Server", "dhcpServer", router.dhcpServer !== false, "checkbox"], ["เริ่มแจก IP ที่เลขท้าย", "dhcpStart", router.dhcpStart || 100, "number"], ["แจก IP ถึงเลขท้าย", "dhcpEnd", router.dhcpEnd || 254, "number"]],
    Wireless: [["เปิด Wi-Fi", "wifi", !!router.wifi, "checkbox"], ["ชื่อเครือข่าย (SSID)", "ssid", router.ssid || ""], ["รหัสผ่าน Wi-Fi", "password", router.password ?? "classroom123", "password"]],
  };
  const field = ([label, name, value, type = "text"]) => "<label>" + label + " <input name=" + name + " type=" + type +
    (type === "checkbox" ? (value ? " checked" : "") : " value=\"" + esc(value) + "\"") +
    (type === "number" ? (name === "dhcpEnd" ? " min=2 max=254" : " min=2 max=250") : "") + "></label>";
  if (!DevicePorts.modelOf(router).wifi) delete sections.Wireless;
  const tabs = Object.keys(sections);
  const options = devices.filter((n) => n !== router).map((n) => "<option value=\"" + esc(n.id) + "\">" + esc(n.name) + "</option>").join("");
  showDialog("ตั้งค่า " + router.name, '<form class="router-settings"><div class="router-tabs">' +
    tabs.map((tab) => "<button type=button data-tab=" + tab + ">" + tab + "</button>").join("") + "</div>" +
    tabs.map((tab) => "<section data-page=" + tab + ">" + sections[tab].map(field).join("") +
      (tab === "Wireless" ? '<label>แสดงรหัสผ่าน <input type="checkbox" data-reveal></label>' +
        (options ? '<label>อุปกรณ์ Wi-Fi เครื่องอื่น <select data-other><option value="">เลือกอุปกรณ์</option>' + options + "</select></label>" : "") : "") + "</section>").join("") +
    '<div class="dialog-actions"><button type="button" data-cancel>ยกเลิก</button><button class="primary-btn">บันทึกการตั้งค่า</button></div></form>', { noClose: true });
  const form = document.querySelector(".router-settings");
  const activate = (tab) => {
    form.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.tab === tab)));
    form.querySelectorAll("[data-page]").forEach((p) => (p.hidden = p.dataset.page !== tab));
  };
  activate(tabs.includes(initial) ? initial : "LAN");
  form.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = () => activate(b.dataset.tab)));
  form.querySelector("[data-reveal]")?.addEventListener("change", (e) => (form.elements.password.type = e.target.checked ? "text" : "password"));
  form.querySelector("[data-other]")?.addEventListener("change", (e) => {
    if (!e.target.value) return;
    w.selected = e.target.value;
    render(w);
    showWifiPanel(w);
  });
  const close = () => document.querySelector("#dialog").close();
  form.querySelector("[data-cancel]").onclick = close;
  form.addEventListener("invalid", () => activate("DHCP"), true);
  form.onsubmit = (e) => {
    e.preventDefault();
    const f = form.elements;
    snapshot(w);
    Object.assign(router, { ip: f.ip.value.trim(), mask: f.mask.value.trim(),
      dhcpServer: f.dhcpServer.checked, dhcpStart: Number(f.dhcpStart.value) || 100, dhcpEnd: Math.max(Number(f.dhcpStart.value) || 100, Number(f.dhcpEnd.value) || 254) });
    if (f.wifi) Object.assign(router, { wifi: f.wifi.checked, ssid: f.ssid.value.trim(), password: f.password.value });
    render(w);
    close();
    toast("บันทึกการตั้งค่า Router แล้ว");
  };
}
function showWifiPanel(w) {
  if (!w) return toast("เปิด Workspace ก่อน");
  const selected = getSelected(w),
    devices = w.nodes.filter((n) => DevicePorts.modelOf(n)?.wifi),
    current = selected && devices.includes(selected) ? selected : devices[0];
  if (!current) return showDialog("Wi-Fi", "เพิ่ม Router, Access Point หรือ Notebook ก่อน");
  if (current.type === "router") return showRouterSettings(w, current, "Wireless", devices);
  showDialog(
    "Wi-Fi Settings",
    `<div class="wifi-panel"><label>อุปกรณ์</label><select id="wifiDevice">${devices.map((d) => `<option value="${esc(d.id)}" ${d === current ? "selected" : ""}>${esc(d.name)}${DevicePorts.modelOf(d).wifi === "client" ? " (เครื่องลูกข่าย)" : " (ตัวกระจายสัญญาณ)"}</option>`).join("")}</select><label>สถานะ</label><select id="wifiEnabled"><option value="on" ${current.wifi ? "selected" : ""}>เปิด Wi-Fi</option><option value="off" ${!current.wifi ? "selected" : ""}>ปิด Wi-Fi</option></select><label>${DevicePorts.modelOf(current).wifi === "client" ? "เชื่อมต่อกับ Wi-Fi ชื่อ (SSID)" : "ชื่อเครือข่ายที่กระจาย (SSID)"}</label><input id="wifiSsid" list="wifiSsidList" value="${esc(current.ssid || "CAI-Classroom")}"><datalist id="wifiSsidList">${[...new Set(w.nodes.filter((d) => DevicePorts.modelOf(d)?.wifi === "ap" && d.ssid).map((d) => d.ssid))].map((s) => `<option value="${esc(s)}">`).join("")}</datalist><label>รหัสผ่าน Wi-Fi</label><div class="pw-field"><input id="wifiPassword" type="password" value="${esc(current.password ?? "classroom123")}"><button type="button" class="pw-toggle" id="wifiPwToggle" aria-label="แสดงรหัสผ่าน" aria-pressed="false" title="แสดงรหัสผ่าน">👁</button></div><div class="wifi-row"><button id="saveWifi">บันทึกการตั้งค่า</button><button id="startWifiLink">เชื่อมต่ออุปกรณ์</button></div></div>`,
  );
  setTimeout(() => {
    document.querySelector("#wifiDevice")?.addEventListener("change", (e) => {
      w.selected = e.target.value;
      render(w);
      showWifiPanel(w);
    });
    // Show/hide the Wi-Fi password so learners can check what they typed.
    document.querySelector("#wifiPwToggle").onclick = (e) => {
      const input = document.querySelector("#wifiPassword"),
        show = input.type === "password",
        label = show ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน";
      input.type = show ? "text" : "password";
      e.currentTarget.setAttribute("aria-pressed", String(show));
      e.currentTarget.setAttribute("aria-label", label);
      e.currentTarget.title = label;
      input.focus();
    };
    document.querySelector("#saveWifi").onclick = () => {
      snapshot(w);
      current.wifi = document.querySelector("#wifiEnabled").value === "on";
      current.ssid = document.querySelector("#wifiSsid").value.trim() || "CAI-Classroom";
      current.password = document.querySelector("#wifiPassword").value;
      render(w);
      document.querySelector("#dialog").close();
      toast("บันทึกการตั้งค่า Wi-Fi แล้ว");
    };
    document.querySelector("#startWifiLink").onclick = () => {
      document.querySelector("#dialog").close();
      toolCommand(w, "wifi");
    };
  }, 0);
}
function showAboutNet() {
  showDialog(
    "About Net Desktop",
    `<div class="about-card"><div class="about-n">N</div><div class="about-title">Net Desktop</div><div class="about-meta">Version 2.0 — Navi Edition<br>Workspace Memory: ${windows.length} Window(s)<br>Network Engine: Classroom Simulator</div><p>© 2026 CAI Net Learning Lab</p></div>`,
  );
}
// First 192.168.1.x address not used in this workspace (Routers prefer .1).
function freeIp(w, type) {
  const used = new Set(w.nodes.map((n) => n.ip));
  const start = type === "router" ? 1 : 10 + w.nodes.length;
  for (let k = 0; k < 254; k++) {
    const ip = `192.168.1.${((start - 1 + k) % 254) + 1}`;
    if (!used.has(ip)) return ip;
  }
  return "";
}
function selectedModel(w, type) {
  return w.el.querySelector(`[data-model-for="${type}"]`)?.value || DevicePorts.byType[type]?.[0]?.id;
}
function addDevice(w, type, x, y, modelId) {
  if (!w) return toast("เปิด Workspace ก่อน");
  if (onCampusMap(w)) return toast("กดเลือกอาคารก่อน แล้ววางอุปกรณ์ในห้องของอาคารนั้น");
  const variants = DevicePorts.byType[type];
  if (!Array.isArray(variants)) return;
  const model = variants.find((option) => option.id === (modelId || selectedModel(w, type))) || variants[0];
  const sc = sceneOf(w);
  if (Scenes.isDecor(sc, { x, y, w: 110, h: 88 })) return toast(`${Scenes.areaOf(sc, { x, y, w: 110, h: 88 }).name}เป็นฉากประกอบ วางอุปกรณ์ได้เฉพาะห้องเรียน ห้องประชุม ห้องครู และสำนักงาน`);
  snapshot(w);
  const wifi = !!model.wifi,
    layer2 = type === "switch" || type === "access",
    n = {
      id: "n" + Date.now() + Math.random(),
      type,
      model: model.id,
      name: model.name,
      // Switches and Access Points work at Layer 2 and need no IP.
      ip: layer2 ? "" : freeIp(w, type),
      mask: "255.255.255.0",
      gateway: "",
      dns: "",
      x: Math.max(0, Math.min(sc.width - 110, x)),
      y: Math.max(0, Math.min(sc.height - 88, y)),
      w: 110,
      h: 88,
      wifi,
      ssid: wifi ? "CAI-Classroom" : "",
    };
  if (wifi) n.password = "classroom123";
  if (type === "router") n.dhcpServer = true;
  w.nodes.push(n);
  w.selected = n.id;
  render(w);
  toast("เพิ่มอุปกรณ์แล้ว");
}
function resizeSelected(w, k) {
  const n = getSelected(w);
  if (!n) return;
  snapshot(w);
  n.w = Math.max(75, Math.min(220, n.w * k));
  n.h = Math.max(60, Math.min(176, n.h * k));
  render(w);
}
function deleteSelected(w) {
  if (!w?.selected) return;
  snapshot(w);
  w.nodes = w.nodes.filter((n) => n.id !== w.selected);
  w.links = w.links.filter((l) => l.a !== w.selected && l.b !== w.selected);
  w.selected = null;
  render(w);
}
function updateWorkspace(w) {
  w.el.querySelector("[data-count=devices]").textContent = w.nodes.length;
  w.el.querySelector("[data-count=links]").textContent = w.links.length;
  window.CAI?.scheduleAnalysis(w);
  const settings = getDeviceSettings(w);
  if (!settings) return;
  const n = getSelected(w);
  if (n) renderDeviceSettings(w, n, settings);
  else settings.close();
}

function getDeviceSettings(w) {
  const dialog = document.querySelector("#deviceSettingsDialog");
  return dialog.open && dialog.dataset.workspaceId === w.id ? dialog : null;
}

function selectDevice(w, n) {
  w.selected = n.id;
  w.el.querySelectorAll(".node").forEach((el) => el.classList.toggle("active", el.dataset.id === n.id));
}

function openDeviceSettings(w, id) {
  const n = w.nodes.find((node) => node.id === id);
  if (!n || !w.el.isConnected) return;
  focusWindow(w);
  clearLinkSelection(w);
  selectDevice(w, n);
  const dialog = document.querySelector("#deviceSettingsDialog");
  dialog.dataset.workspaceId = w.id;
  bindDeviceSettings(w, dialog);
  renderDeviceSettings(w, n, dialog);
  dialog.querySelector(".dialog-body").scrollTop = 0;
  const node = Array.from(w.el.querySelectorAll(".node")).find((el) => el.dataset.id === id);
  node?.focus({ preventScroll: true });
  dialog.showModal();
}

function showDeviceMenu(w, n, el, event) {
  const menu = document.querySelector("#deviceContextMenu");
  const button = menu.querySelector("button");
  const fromKeyboard = !event.clientX && !event.clientY;
  const rect = el.getBoundingClientRect();
  const x = fromKeyboard ? rect.left : event.clientX;
  const y = fromKeyboard ? rect.bottom : event.clientY;
  el.focus({ preventScroll: true });
  menu.style.left = "0px";
  menu.style.top = "0px";
  menu.showPopover();
  menu.style.left = Math.max(4, Math.min(x, document.documentElement.clientWidth - menu.offsetWidth - 4)) + "px";
  menu.style.top = Math.max(4, Math.min(y, document.documentElement.clientHeight - menu.offsetHeight - 4)) + "px";
  button.onclick = () => {
    menu.hidePopover();
    openDeviceSettings(w, n.id);
  };
  button.focus({ preventScroll: true });
}

function renderDeviceSettings(w, n, box) {
  box.querySelector("#deviceSettingsTitle").textContent = "ตั้งค่า " + n.name;
  const preview = box.querySelector(".preview-device");
  preview.dataset.type = n.type;
  box.querySelector("[data-field=name]").value = n.name;
  renderDevicePorts(w, n, box.querySelector("[data-device-ports]"));
  const room = roomName(w, n);
  box.querySelector("[data-device-room]").textContent = room ? `อยู่ใน: ${room}` : "อยู่นอกห้อง";
  const st = w.analysis?.devices.find((x) => x.id === n.id),
    isHost = HOST_TYPES.includes(n.type),
    ipInput = box.querySelector("[data-field=ip]");
  box.querySelectorAll("[data-for=host]").forEach((f) => (f.hidden = !isHost));
  box.querySelectorAll("[data-for=router]").forEach((f) => (f.hidden = n.type !== "router"));
  box.querySelector("[data-field=dhcp]").value = n.dhcp ? "dhcp" : "manual";
  for (const f of ["ip", "mask"]) box.querySelector("[data-field=" + f + "]").parentElement.hidden = n.type === "router";
  // DHCP clients show the leased address read-only.
  ipInput.disabled = !!n.dhcp;
  ipInput.value = n.dhcp ? st?.ip || "" : n.ip || "";
  ipInput.placeholder = n.dhcp ? "รอรับจาก DHCP…" : n.type === "switch" || n.type === "access" ? "ไม่จำเป็น (Layer 2)" : "เช่น 192.168.1.20";
  ["mask", "gateway", "dns"].forEach((f) => {
    const input = box.querySelector(`[data-field=${f}]`);
    input.disabled = !!n.dhcp;
    input.value = n.dhcp ? st?.[f] || "" : n[f] || (f === "mask" && n.ip ? "255.255.255.0" : "");
  });
  window.CAI?.renderDeviceStatus(w, n, box);
}
function toolCommand(w, cmd) {
  if (!w) return;
  if (cmd === "undo") {
    const p = w.history.pop();
    if (p) {
      const s = JSON.parse(p);
      w.nodes = s.nodes;
      w.links = s.links;
      w.notes = s.notes || [];
      w.strokes = s.strokes || [];
      w.selected = null;
      render(w);
    }
  } else {
    w.mode = cmd;
    w.packetFrom = null;
    w.wifiFrom = null;
    w.cableFrom = null;
    w.el.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b.dataset.tool === cmd));
    w.el.classList.toggle("packet-mode", cmd === "packet");
    w.el.classList.remove("packet-targeting");
    const tips = {
      wire: "เลือกอุปกรณ์ แล้วเลือกพอร์ต LAN หรือ WAN",
      wifi: "คลิกอุปกรณ์ต้นทาง แล้วคลิกปลายทางเพื่อเชื่อม Wi-Fi",
      note: "คลิกพื้นที่เพื่อวางโน้ต",
      marker: "ลากบนพื้นที่เพื่อวาดมาร์คเกอร์",
      packet: "คลิกอุปกรณ์ต้นทางเพื่อเริ่มส่งแพ็กเก็ต",
      select: "โหมดเลือกและย้าย",
    };
    const tip = w.el.querySelector(".canvas-tip");
    tip.dataset.step = cmd === "packet" ? "1 จาก 2 · เลือกต้นทาง" : "เครื่องมือที่เลือก";
    tip.textContent = tips[cmd] || tips.select;
    toast(tips[cmd] || tips.select);
  }
}
function testNetwork(w) {
  if (!w) return;
  if (window.CAI) return window.CAI.testNetwork(w);
  const isolated = w.nodes.filter((n) => !w.links.some((l) => l.a === n.id || l.b === n.id)),
    wireless = w.links.filter((l) => l.kind === "wireless").length;
  isolated.forEach((n) => {
    const el = w.el.querySelector(`.node[data-id="${n.id}"]`);
    if (el) el.classList.add("pulse-node");
  });
  toast(
    isolated.length
      ? `พบ ${isolated.length} อุปกรณ์ที่ยังไม่ได้เชื่อมต่อ`
      : `ทดสอบผ่าน: ${w.nodes.length} อุปกรณ์ · Wi-Fi ${wireless} จุดเชื่อมต่อ`,
  );
}
document.querySelector("[data-open=workspace]").onclick = () => newWorkspace();
document.querySelector("[data-action=help]").onclick = () =>
  showDialog(
    "วิธีใช้งาน",
    "เลือกอุปกรณ์จาก Sidebar ภายใน Workspace<br>ใช้เส้นทึบสำหรับสาย LAN และเส้นประสำหรับ Wi-Fi<br>คลิกเส้นเชื่อมต่อเพื่อเลือกและลบเป็นรายเส้น<br>ใช้โน้ต มาร์คเกอร์ และ Send Packet เพื่ออธิบายการสื่อสาร",
  );
document.querySelector("#wifiStatus").onclick = () => showWifiPanel(active);
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-wifi-settings]");
  if (b) {
    const el = b.closest(".workspace"),
      w = windows.find((x) => x.el === el);
    showWifiPanel(w);
  }
  const path = e.target.closest("path.wire[data-link-index]");
  if (path) {
    e.stopPropagation();
    const el = path.closest(".workspace"),
      w = windows.find((x) => x.el === el);
    selectLink(w, Number(path.dataset.linkIndex), e);
  }
});
document.querySelectorAll("[data-menu]").forEach(
  (b) =>
    (b.onclick = (e) => {
      e.stopPropagation();
      const m = document.querySelector("#menu-" + b.dataset.menu),
        r = b.getBoundingClientRect(),
        was = m.classList.contains("open");
      closeMenus();
      if (!was) {
        m.style.left = r.left + "px";
        m.classList.add("open");
        b.classList.add("open");
      }
    }),
);
document.addEventListener("pointerdown", (e) => {
  if (!e.target.closest(".dropdown") && !e.target.closest("[data-menu]")) closeMenus();
});
function closeMenus() {
  document.querySelectorAll(".dropdown,[data-menu]").forEach((x) => x.classList.remove("open"));
}
document.querySelectorAll(".dropdown button").forEach(
  (b) =>
    (b.onclick = () => {
      command(b.dataset.cmd);
      closeMenus();
    }),
);
function command(cmd) {
  if (cmd === "new") newWorkspace();
  if (cmd === "save" && active) window.CAI?.save(active);
  if (cmd === "export" && active) {
    const blob = new Blob(
        [
          JSON.stringify(
            {
              name: active.name,
              nodes: active.nodes,
              links: active.links,
              notes: active.notes,
              strokes: active.strokes,
            },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
      a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "net-desktop-workspace.json";
    a.click();
    URL.revokeObjectURL(a.href);
  }
  if (cmd === "close" && active) closeWorkspace(active);
  if (cmd === "details" && active) editDetails(active);
  if (cmd === "undo") toolCommand(active, "undo");
  if (cmd === "clear" && active) {
    snapshot(active);
    active.nodes = [];
    active.links = [];
    active.notes = [];
    active.strokes = [];
    active.selected = null;
    render(active);
  }
  if (cmd === "tile") tileWindows();
  if (cmd === "zoomIn" && active) setZoom(active, 0.1);
  if (cmd === "zoomOut" && active) setZoom(active, -0.1);
  if (cmd === "resetView" && active) {
    active.zoom = 1;
    applyView(active);
  }
  if (cmd === "fullscreen" && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
  if (cmd === "addRouter" && active) addDevice(active, "router", visibleSpot(active).x, visibleSpot(active).y);
  if (cmd === "addSwitch" && active) addDevice(active, "switch", visibleSpot(active).x, visibleSpot(active).y);
  if (cmd === "addPc" && active) addDevice(active, "pc", visibleSpot(active).x, visibleSpot(active).y);
  if (cmd === "addLaptop" && active) addDevice(active, "laptop", visibleSpot(active).x, visibleSpot(active).y);
  if (cmd === "addAccess" && active) addDevice(active, "access", visibleSpot(active).x, visibleSpot(active).y);
  if (cmd === "wire") toolCommand(active, "wire");
  if (cmd === "wifi") toolCommand(active, "wifi");
  if (cmd === "wifiSettings") showWifiPanel(active);
  if (cmd === "test") testNetwork(active);
  if (cmd === "guide")
    showDialog(
      "Net Desktop Help",
      "เลือกอุปกรณ์จาก Sidebar ของ Workspace<br>ใช้ Connect Cable สำหรับสาย LAN หรือ Connect Wi-Fi สำหรับไร้สาย<br>เลือก Send Packet แล้วคลิกต้นทางและปลายทาง",
    );
  if (cmd === "encyclopedia") window.NetKnowledge?.open();
  if (cmd === "shortcuts")
    showDialog(
      "Keyboard Shortcuts",
      "⌘/Ctrl + N — Workspace ใหม่<br>⌘/Ctrl + S — บันทึก<br>⌘/Ctrl + Z — ย้อนกลับ<br>⌘/Ctrl + W — ปิด Workspace",
    );
  if (cmd === "aboutNet") showAboutNet();
  if (cmd === "systemInfo")
    showDialog(
      "System Information",
      `Net Desktop 2.0 — Navi Edition<br>Workspace ที่เปิด: ${windows.length}<br>อุปกรณ์ทั้งหมด: ${windows.reduce((n, w) => n + w.nodes.length, 0)}<br>รองรับ LAN, Wi-Fi, Packet และหลายหน้าต่าง`,
    );
  if (cmd === "preferences") window.NetWallpapers ? showAppearance() : showWifiPanel(active);
  window.CAI?.command(cmd);
}
// The scene always fits its window (no zoom); kept for old menu commands.
function setZoom(w) {
  applyView(w);
  toast("ฉากแสดงเต็มหน้าต่างเสมอ ขยายหน้าต่างเพื่อให้ฉากใหญ่ขึ้น");
}
function tileWindows() {
  const vis = windows.filter((w) => !w.el.classList.contains("minimized")),
    cols = Math.ceil(Math.sqrt(vis.length)),
    rows = Math.ceil(vis.length / cols),
    W = layer.clientWidth / cols,
    H = layer.clientHeight / rows;
  vis.forEach((w, i) => {
    w.el.classList.remove("maximized");
    w.el.style.left = (i % cols) * W + 4 + "px";
    w.el.style.top = Math.floor(i / cols) * H + 4 + "px";
    w.el.style.width = W - 8 + "px";
    w.el.style.height = H - 8 + "px";
  });
}
function editDetails(w) {
  showDialog(
    "Workspace Details",
    `<label>ชื่อ Workspace</label><input id="dialogName" value="${esc(w.name)}" style="width:100%;height:34px;margin-top:6px"><div class="dialog-actions"><button id="saveDetails">บันทึก</button></div>`,
  );
  setTimeout(
    () =>
      (document.querySelector("#saveDetails").onclick = () => {
        w.name = document.querySelector("#dialogName").value.trim() || w.name;
        w.el.querySelector(".window-title").textContent = w.name;
        markDirty(w);
        document.querySelector("#dialog").close();
      }),
    0,
  );
}
document.querySelector("[data-dock=workspace]").onclick = () => {
  const hidden = windows.find((w) => w.el.classList.contains("minimized"));
  hidden ? focusWindow(hidden) : newWorkspace();
};
document.querySelector("[data-dock=encyclopedia]").onclick = () => window.NetKnowledge?.open();
document.querySelector("[data-dock=lessons]").onclick = () => window.CAI?.missionControl();
document.querySelector("[data-dock=files]").onclick = () => window.CAI?.openFinder();
document.querySelector("[data-dock=settings]").onclick = showAppearance;
// A new text size changes the room tab bar height: refit the floor plan below it.
window.addEventListener("textsizechange", () => windows.forEach((w) => applyView(w)));
// Settings (the dock's ตั้งค่า): text size and wallpaper, both remembered in this browser.
function showAppearance() {
  const sizes = window.NetTextSize;
  const walls = window.NetWallpapers;
  const sizeSection = sizes
    ? `<h3 class="settings-heading">ขนาดตัวอักษร</h3><p class="hint-line">เลือกขนาดที่อ่านสบาย ใช้กับทุกหน้าต่างและหน้าครู</p><div class="text-size-options">${sizes.levels.map((l) =>
        `<button type="button" class="text-size-option" data-text-size="${l.id}" aria-pressed="${sizes.get() === l.id}"><span class="text-size-sample" style="font-size:${Math.round(22 * l.factor)}px">กขค Aa</span><span>${l.name}</span></button>`).join("")}</div>`
    : "";
  const wallSection = walls
    ? `<h3 class="settings-heading">วอลเปเปอร์</h3><div class="wallpaper-options">${walls.options.map((wallpaper) =>
        `<button type="button" class="wallpaper-option" data-wallpaper-choice="${wallpaper.id}" aria-pressed="${walls.get() === wallpaper.id}"><img src="${wallpaper.image}" alt=""><span>${wallpaper.name}</span></button>`).join("")}</div>`
    : "";
  showDialog("ตั้งค่า", `<div class="settings-page">${sizeSection}${wallSection}</div>`, { wide: true });
  const sizeButtons = document.querySelectorAll("#dialog [data-text-size]");
  sizeButtons.forEach((button) => (button.onclick = () => {
    sizes.set(button.dataset.textSize);
    sizeButtons.forEach((option) => option.setAttribute("aria-pressed", String(option === button)));
  }));
  if (!walls) return;
  const { set } = walls;
  const buttons = document.querySelectorAll("#dialog [data-wallpaper-choice]");
  buttons.forEach((button) => (button.onclick = () => {
    set(button.dataset.wallpaperChoice);
    buttons.forEach((option) => option.setAttribute("aria-pressed", String(option === button)));
  }));
}
document.querySelector("[data-dock=trash]").onclick = () => {
  if (!active) return toast("เปิด Workspace ก่อน");
  showDialog(
    "ล้าง Workspace",
    `ต้องการลบอุปกรณ์ สาย โน้ต และมาร์คเกอร์ทั้งหมดใน "${esc(active.name)}" ใช่ไหม?<br><small>กด ⌘/Ctrl + Z เพื่อย้อนกลับได้</small><div class="dialog-actions"><button id="confirmTrash" class="danger-btn">ล้างทั้งหมด</button></div>`,
  );
  document.querySelector("#confirmTrash").onclick = () => {
    document.querySelector("#dialog").close();
    command("clear");
    toast("ล้าง Workspace แล้ว");
  };
};
document.querySelector("#assistantDock").onclick = () => window.CAI?.assistant(active);
// opts.wide: wider window; opts.noClose: caller supplies its own buttons.
function showDialog(title, html, opts = {}) {
  const d = document.querySelector("#dialog");
  if (d.open) d.close();
  d.className = "dialog" + (opts.wide ? " wide" : "") + (opts.app ? ` ${opts.app}` : "");
  document.querySelector("#dialogTitle").textContent = title;
  document.querySelector("#dialogBody").innerHTML =
    html +
    (opts.noClose
      ? ""
      : '<div class="dialog-actions"><button onclick="document.querySelector(\'#dialog\').close()">ปิด</button></div>');
  d.showModal();
}
function toast(s) {
  const t = document.querySelector("#toast");
  t.textContent = s;
  // The toast is a popover so it is drawn above modal dialogs (which live in the top layer).
  // Re-opening it moves it to the top of the stack, above a dialog opened after it.
  if (t.showPopover) {
    if (t.matches(":popover-open")) t.hidePopover();
    t.showPopover();
  }
  t.classList.add("show");
  clearTimeout(t.timer);
  t.timer = setTimeout(() => {
    t.classList.remove("show");
    t.timer = setTimeout(() => t.matches?.(":popover-open") && t.hidePopover(), 250);
  }, 1800);
}
function updateClock() {
  document.querySelector("#clock").textContent = new Intl.DateTimeFormat("th-TH", {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
}
updateClock();
setInterval(updateClock, 30000);
document.addEventListener("keydown", (e) => {
  // While a dialog is open, keys belong to the dialog (e.g. Backspace must not delete a cable behind it).
  if (document.querySelector("dialog[open], #deviceContextMenu:popover-open")) return;
  if (
    (e.key === "Delete" || e.key === "Backspace") &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.target.matches("input,textarea,select")
  ) {
    e.preventDefault();
    deleteSelectedLink(active);
    return;
  }
  if (e.key === "Escape" && active) {
    clearLinkSelection(active);
    return;
  }
  if (!(e.ctrlKey || e.metaKey)) return;
  if (e.key.toLowerCase() === "n") {
    e.preventDefault();
    newWorkspace();
  }
  if (e.key.toLowerCase() === "s") {
    e.preventDefault();
    command("save");
  }
  // In a text field Ctrl+Z undoes the typing, not the network.
  if (e.key.toLowerCase() === "z" && !e.target.matches("input,textarea,select")) {
    e.preventDefault();
    command("undo");
  }
  if (e.key.toLowerCase() === "w") {
    e.preventDefault();
    command("close");
  }
});
newWorkspace();
if (document.modelContext?.registerTool) {
  const life = new AbortController(),
    reg = (t) => Promise.resolve(document.modelContext.registerTool(t, { signal: life.signal })).catch(() => {});
  reg({
    name: "create_workspace",
    title: "สร้าง Workspace",
    description: "เปิดหน้าต่างจำลองเครือข่ายใหม่",
    inputSchema: { type: "object", properties: { name: { type: "string" } }, additionalProperties: false },
    annotations: { readOnlyHint: false, untrustedContentHint: false },
    execute: (i) => {
      const w = newWorkspace(i);
      return { id: w.id, name: w.name };
    },
  });
  reg({
    name: "get_desktop_state",
    title: "ดูสถานะ Desktop",
    description: "อ่าน Workspace และจำนวนอุปกรณ์ทั้งหมด",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, untrustedContentHint: false },
    execute: () => ({
      workspaces: windows.map((w) => ({ id: w.id, name: w.name, devices: w.nodes.length, links: w.links.length })),
    }),
  });
}
