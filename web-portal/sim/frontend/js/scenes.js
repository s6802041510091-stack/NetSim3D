// Floor plans the Workspace is drawn on: 1, 2 and 3 rooms of a college's IT
// department, and a 4-room office. Shared by the frontend (drawn as SVG behind
// the devices) and the backend (which room a device is in, for mission checks),
// so both always agree on where each room is.
//   Browser: window.Scenes      Node: require("../../frontend/js/scenes.js")
// Coordinates are the Workspace's own (the same as each device's x / y / w / h);
// the canvas scales the whole plan to fit its window.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Scenes = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const room = (id, name, kind, x, y, w, h, extra = {}) => ({ id, name, kind, x, y, w, h, ...extra });

  // Rooms are [id, name, kind, decor]: a decor room is only part of the picture (no devices).
  // widths / roomH / hallH: each room's width, the rooms' and the hall's height, in
  // Workspace units, about the size of the other scenes' rooms (a device is 110 x 88)
  // and in the proportions of the building's interior photo (CAMPUS_INTERIORS).
  const BUILDINGS = [
    [{ id: "admin", name: "อาคารอำนวยการ", rooms: [["admin-office", "สำนักงาน", "director"], ["server", "ห้อง Server", "server", true]], widths: [520, 560], roomH: 680, hallH: 200 },
      { id: "academic", name: "อาคารวิชาการ", rooms: [["academic-office", "งานวิชาการ", "office"], ["registration", "งานทะเบียนและวัดผล", "office"]], widths: [545, 545], roomH: 650, hallH: 240 },
      { id: "it", name: "แผนกเทคโนโลยีสารสนเทศ", rooms: [["it-lab1", "ห้องปฏิบัติการ 1", "lab"], ["it-lab2", "ห้องปฏิบัติการ 2", "lab"], ["it-staff", "ห้องพักครูแผนก", "office"]], widths: [560, 545, 272], roomH: 555, hallH: 160 }],
    [{ id: "workshop", name: "อาคารช่างอุตสาหกรรม", rooms: [["automotive", "โรงฝึกงานช่างยนต์", "office", true], ["electrical", "โรงฝึกงานช่างไฟฟ้า", "office", true]], widths: [545, 545], roomH: 760, hallH: 130 },
      { id: "library", name: "อาคารกิจกรรมและห้องสมุด", rooms: [["activities", "ห้องประชุม", "meeting"], ["library-room", "ห้องสมุด", "office", true]], widths: [545, 545], roomH: 690, hallH: 200 }],
  ];
  const GAP = 40;
  const buildings = [];
  let rowY = 50;
  for (const row of BUILDINGS) {
    let x = GAP;
    let rowH = 0;
    for (const b of row) {
      const w = b.widths.reduce((n, v) => n + v, 0) + 10 * (b.widths.length - 1) + 20;
      const h = 60 + b.roomH + 10 + b.hallH + 10;
      buildings.push({ ...b, x, y: rowY, w, h, decor: b.rooms.every((r) => r[3]) });
      x += w + GAP;
      rowH = Math.max(rowH, h);
    }
    rowY += rowH + GAP;
  }
  const collegeAreas = buildings.flatMap((b) => {
    let x = b.x + 10;
    return [
      ...b.rooms.map(([id, name, kind, decor], i) => {
        const a = room(id, name, kind, x, b.y + 60, b.widths[i], b.roomH, { door: "bottom", ...(decor ? { decor: true } : {}) });
        x += b.widths[i] + 10;
        return a;
      }),
      room(b.id + "-hall", b.id === "it" ? "พื้นที่ส่วนกลางแผนก IT" : "ทางเดิน " + b.name, "corridor", b.x + 10, b.y + 60 + b.roomH + 10, b.w - 20, b.hallH, b.decor ? { decor: true } : {}),
    ];
  });
  // The map is the campus photo stretched over the whole scene: keep its 2 : 1 shape.
  const COLLEGE_W = Math.max(...buildings.map((b) => b.x + b.w)) + GAP;
  const COLLEGE_H = Math.max(rowY, Math.round(COLLEGE_W / 2));
  const SCENES = [
    {
      id: "lab1",
      rooms: 1,
      name: "ห้องปฏิบัติการคอมพิวเตอร์ 1 ห้อง",
      summary: "ห้องแล็บคอมพิวเตอร์และมุมตู้เครือข่าย",
      width: 700,
      height: 560,
      areas: [room("lab", "ห้องปฏิบัติการคอมพิวเตอร์", "lab", 10, 10, 680, 540, { rack: true, door: "right" })],
    },
    {
      id: "floor2",
      rooms: 2,
      name: "ห้องเรียน + ห้อง Server",
      summary: "ห้องปฏิบัติการคอมพิวเตอร์ 1 ห้อง และห้อง Server",
      width: 1100,
      height: 620,
      areas: [
        room("lab", "ห้องปฏิบัติการคอมพิวเตอร์", "lab", 10, 10, 700, 480, { door: "bottom" }),
        room("server", "ห้อง Server", "server", 720, 10, 370, 480, { door: "bottom", decor: true }),
        room("hall", "ทางเดิน", "corridor", 10, 500, 1080, 110),
      ],
    },
    {
      id: "labs2",
      rooms: 2,
      name: "ห้องเรียน 2 ห้อง",
      summary: "ห้องปฏิบัติการคอมพิวเตอร์ 2 ห้องติดกัน",
      width: 1150,
      height: 640,
      areas: [
        room("lab1", "ห้องปฏิบัติการคอมพิวเตอร์ 1", "lab", 10, 10, 560, 500, { door: "bottom" }),
        room("lab2", "ห้องปฏิบัติการคอมพิวเตอร์ 2", "lab", 580, 10, 560, 500, { door: "bottom" }),
        room("hall", "ทางเดิน", "corridor", 10, 520, 1130, 110),
      ],
    },
    {
      id: "floor3",
      rooms: 3,
      name: "ห้องเรียน 2 ห้อง + ห้อง Server",
      summary: "ห้องปฏิบัติการคอมพิวเตอร์ 2 ห้อง และห้อง Server",
      width: 1380,
      height: 640,
      areas: [
        room("lab1", "ห้องปฏิบัติการคอมพิวเตอร์ 1", "lab", 10, 10, 560, 500, { door: "bottom" }),
        room("lab2", "ห้องปฏิบัติการคอมพิวเตอร์ 2", "lab", 580, 10, 560, 500, { door: "bottom" }),
        room("server", "ห้อง Server", "server", 1150, 10, 220, 500, { door: "bottom", decor: true }),
        room("hall", "ทางเดิน", "corridor", 10, 520, 1360, 110),
      ],
    },
    {
      id: "labs3",
      rooms: 3,
      name: "ห้องเรียน 3 ห้อง",
      summary: "ห้องปฏิบัติการคอมพิวเตอร์ 3 ห้องติดกัน",
      width: 1720,
      height: 640,
      areas: [
        room("lab1", "ห้องปฏิบัติการคอมพิวเตอร์ 1", "lab", 10, 10, 560, 500, { door: "bottom" }),
        room("lab2", "ห้องปฏิบัติการคอมพิวเตอร์ 2", "lab", 580, 10, 560, 500, { door: "bottom" }),
        room("lab3", "ห้องปฏิบัติการคอมพิวเตอร์ 3", "lab", 1150, 10, 560, 500, { door: "bottom" }),
        room("hall", "ทางเดิน", "corridor", 10, 520, 1700, 110),
      ],
    },
    {
      id: "office4",
      rooms: 4,
      name: "สำนักงาน (อาคารอำนวยการ) 4 ห้อง",
      summary: "ห้องผู้อำนวยการ ห้องประชุม งานทะเบียน และงานการเงิน",
      width: 1220,
      height: 740,
      areas: [
        room("director", "ห้องผู้อำนวยการ", "director", 10, 10, 720, 330, { door: "bottom" }),
        room("meeting", "ห้องประชุม", "meeting", 740, 10, 470, 330, { door: "bottom" }),
        room("hall", "ทางเดิน", "corridor", 10, 350, 1200, 90),
        room("registrar", "งานทะเบียน", "office", 10, 450, 595, 280, { door: "top" }),
        room("finance", "งานการเงินและบัญชี", "office", 615, 450, 595, 280, { door: "top" }),
      ],
    },
  ];
  SCENES.push({ id: "college", name: "วิทยาลัยทั้งหมด", rooms: 11, summary: "แผนที่ 5 อาคาร · คลิกชื่ออาคารเพื่อดูห้อง", width: Math.max(COLLEGE_W, COLLEGE_H * 2), height: COLLEGE_H, areas: collegeAreas, buildings });

  // Building footprints on the two campus photographs, in image pixels.
  // Workspace positions stay in the scene coordinates above.
  const SCENE_PHOTOS = {
    lab1: { width: 1402, height: 1122, rows: [] },
    floor2: { width: 1672, height: 941, rows: [744], boundaries: [495],
      columns: [{ source: [1072], target: [715] }] },
    floor3: { width: 1840, height: 855, rows: [680], boundaries: [515],
      columns: [{ source: [771, 1463], target: [575, 1145] }] },
    // Cut from floor3's photo: [source x from, to, scene x from, to] for each piece of a row.
    labs2: { image: "floor3", width: 1840, height: 855, rows: [680], boundaries: [515],
      pieces: [[0, 771, 0, 575], [771, 1463, 575, 1150]] },
    labs3: { image: "floor3", width: 1840, height: 855, rows: [680], boundaries: [515],
      pieces: [[0, 771, 0, 575], [771, 1463, 575, 1148], [771, 1463, 1148, 1720]] },
    office4: { width: 1585, height: 992, rows: [449, 605], boundaries: [345, 445],
      columns: [{ source: [950], target: [730] }, null, { source: [771], target: [610] }] },
  };
  const CAMPUS_VIEWS = {
    top: {
      label: "Top View", image: "assets/campus/top.webp",
      roofs: { admin: [188, 465, 303, 166], academic: [404, 91, 811, 128], it: [1376, 62, 237, 178],
        workshop: [186, 52, 116, 211], library: [1321, 309, 145, 425] },
    },
    oblique: {
      label: "2.5D", image: "assets/campus/oblique.webp",
      roofs: { admin: [151, 422, 353, 246], academic: [410, 95, 794, 209], it: [1372, 59, 216, 210],
        workshop: [175, 142, 130, 155], library: [1349, 365, 128, 250] },
    },
  };
  // Where the interior photo crosses each dividing wall and the shared hall.
  const CAMPUS_INTERIORS = {
    admin: { width: 1391, height: 1131, walls: [658], hall: 875 },
    academic: { width: 1390, height: 1132, walls: [697], hall: 832 },
    it: { width: 1741, height: 903, walls: [708, 1397], hall: 700 },
    workshop: { width: 1391, height: 1131, walls: [689], hall: 956 },
    library: { width: 1391, height: 1131, walls: [698], hall: 877 },
  };
  const campusInteriorImage = (building) => `assets/campus/inside-${building.id}.webp`;
  const PHOTO_WIDTH = 1774;
  const PHOTO_HEIGHT = 887;

  function campusRoof(scene, view, id) {
    const [x, y, w, h] = view.roofs[id];
    return { x: x * scene.width / PHOTO_WIDTH, y: y * scene.height / PHOTO_HEIGHT,
      w: w * scene.width / PHOTO_WIDTH, h: h * scene.height / PHOTO_HEIGHT };
  }

  function contains(box, point) {
    return point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;
  }

  function mapPoint(point, from, to) {
    return { x: to.x + (point.x - from.x) * to.w / from.w,
      y: to.y + (point.y - from.y) * to.h / from.h };
  }

  function campusPoint(scene, view, point, fromPhoto = false) {
    for (const building of scene.buildings) {
      const roof = campusRoof(scene, view, building.id);
      const from = fromPhoto ? roof : building;
      if (contains(from, point)) return mapPoint(point, from, fromPhoto ? building : roof);
    }
    if (fromPhoto) {
      // An exterior drop should stay outside the logical buildings, even where
      // the old workspace coordinates happen to overlap a building.
      const building = scene.buildings.find((b) => contains(b, point));
      if (building) {
        const edgePoints = [
          { x: building.x - 1, y: point.y }, { x: building.x + building.w + 1, y: point.y },
          { x: point.x, y: building.y - 1 }, { x: point.x, y: building.y + building.h + 1 },
        ];
        return edgePoints.reduce((nearest, end) =>
          Math.abs(end.x - point.x) + Math.abs(end.y - point.y) <
          Math.abs(nearest.x - point.x) + Math.abs(nearest.y - point.y) ? end : nearest);
      }
    }
    return point;
  }

  function campusSvg(scene, view) {
    const { width, height } = scene;
    return `<svg class="floorplan" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><image href="${view.image}" width="${width}" height="${height}" preserveAspectRatio="none"/></svg>`;
  }
  const DEFAULT = "lab1";

  function get(id) {
    return SCENES.find((s) => s.id === id) || SCENES.find((s) => s.id === DEFAULT);
  }

  // The area (room or corridor) at a point, or null outside every area.
  function areaAt(scene, x, y) {
    const s = typeof scene === "string" ? get(scene) : scene;
    return s.areas.find((a) => x >= a.x && x <= a.x + a.w && y >= a.y && y <= a.y + a.h) || null;
  }

  // A point in a room, dx / dy from its top-left corner (for mission set-ups and tests).
  function inArea(scene, id, dx = 0, dy = 0) {
    const a = get(scene).areas.find((x) => x.id === id);
    return { x: a.x + dx, y: a.y + dy };
  }

  // Decor: part of the picture only (server rooms, workshops, the library).
  function isDecor(scene, node) {
    return !!areaOf(scene, node)?.decor;
  }

  // The area a device stands in: where the middle of its picture is.
  function areaOf(scene, node) {
    return areaAt(scene, (node.x || 0) + (node.w || 110) / 2, (node.y || 0) + (node.h || 88) / 2);
  }


  // Top-down floor art stays in Workspace coordinates, independently of the devices.
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const rect = (x, y, w, h, fill, extra = "") => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`;
  const line = (x1, y1, x2, y2, stroke, width = 1) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${stroke}" stroke-width="${width}"/>`;
  const circle = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
  const path = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${extra}/>`;
  const at = (x, y, art, angle = 0, scale = 1) => `<g transform="translate(${x} ${y}) rotate(${angle}) scale(${scale})">${art}</g>`;

  const tile = (width, height, base, grout) => rect(0, 0, width, height, base) +
    rect(0, 0, width / 2, height / 2, "#fff", 'opacity=".09"') +
    rect(width / 2, height / 2, width / 2, height / 2, "#fff", 'opacity=".09"') +
    path(`M0 ${height / 2}H${width} M0 ${height}H${width} M${width / 2} 0V${height} M${width} 0V${height}`, "none", `stroke="${grout}" stroke-width=".65"`);

  const wood = (base, alternate, grain) => rect(0, 0, 114, 42, base) +
    rect(0, 14, 114, 14, alternate) +
    path("M0 14H114 M0 28H114 M0 42H114 M57 0V14 M27 14V28 M89 28V42", "none", `stroke="${grain}" stroke-width=".75" opacity=".58"`) +
    path("M6 5q23 -1 40 0m32 14q14 1 32 0M8 36q31 -1 53 0", "none", `stroke="${grain}" stroke-width=".5" opacity=".5"`);

  const FLOOR_MATERIALS = {
    oak: [114, 42, wood("#e9dfce", "#e4d8c5", "#cbbb9d")],
    pale: [114, 42, wood("#e0e6e6", "#dbe3e4", "#bac9cb")],
    office: [114, 42, wood("#e6d6c0", "#e0cdb3", "#c4ae90")],
    cream: [84, 84, tile(84, 84, "#ece7db", "#c8bfae")],
    raised: [62, 62, tile(62, 62, "#cbd2d6", "#a6b2b9")],
    concrete: [92, 92, tile(92, 92, "#d9d9d2", "#b7b9af")],
    pavers: [56, 40, rect(0, 0, 56, 40, "#d1cec1") + path("M0 20H56 M0 40H56 M0 0V20 M28 20V40 M56 0V20", "none", 'stroke="#bfbcb0" stroke-width=".8"')],
  };

  let renderId = 0;
  function materials() {
    const prefix = `floor-${++renderId}`;
    const fill = (id) => `url(#${prefix}-${id})`;
    const textures = Object.entries(FLOOR_MATERIALS).map(([name, [w, h, art]]) =>
      `<pattern id="${prefix}-${name}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${art}</pattern>`,
    ).join("");
    const gloss = `<linearGradient id="${prefix}-light" x2="85%" y2="100%"><stop stop-color="#fff9e7" stop-opacity=".63"/><stop offset=".68" stop-color="#fff" stop-opacity="0"/></linearGradient>`;
    return { fill, defs: `<defs>${textures}${gloss}</defs>` };
  }

  function shadow(x, y, w, h, radius = 4) {
    return rect(x + 2, y + 3, w + 4, h + 3, "#253942", `rx="${radius}" opacity=".075" class="floor-shadow"`) +
      rect(x + 2, y + 2, w, h, "#253942", `rx="${radius}" opacity=".13"`);
  }

  function chair(color = "#74919e") {
    return shadow(0, 0, 24, 23, 8) +
      rect(2, 0, 20, 20, color, 'rx="7" stroke="#526a70" stroke-width=".8"') +
      rect(0, 15, 24, 8, "#526b74", 'rx="4"') +
      line(5, 17, 19, 17, "#b1c4c6");
  }

  function plant(x, y, size = 1) {
    const pot = `<ellipse cx="3" cy="4" rx="13" ry="11" fill="#253942" opacity=".15"/>` +
      circle(0, 0, 10, "#e5ded0") + circle(0, 0, 7, "#88745e");
    const leaves = [[-4, -4, "#647e5e"], [3, -5, "#8da379"], [5, 3, "#5d775d"], [-5, 4, "#80946a"], [0, 0, "#a2ae7b"]]
      .map(([x, y, color]) => circle(x, y, 4, color)).join("");
    return at(x, y, pot + leaves, 0, size);
  }

  function desk(w, top = "#c9a885", seat = "#74919e") {
    const mid = w / 2;
    return shadow(0, 0, w, 38) +
      rect(0, 0, w, 38, top, 'rx="4" stroke="#9c836c" stroke-width=".75"') +
      line(3, 33, w - 3, 33, "#ad8e6f") + line(4, 4, w - 4, 4, "#e8d6bb") +
      rect(mid - 7, 9, 14, 8, "#747c80", 'rx="2"') +
      rect(mid - 17, 6, 34, 7, "#34464e", 'rx="2"') +
      line(mid - 14, 7.5, mid + 14, 7.5, "#899ca1") +
      rect(mid - 13, 22, 23, 8, "#e1ded2", 'rx="1.5" stroke="#9a9e96" stroke-width=".5"') +
      line(mid - 10, 25, mid + 7, 25, "#adb4ad") + line(mid - 10, 27, mid + 7, 27, "#adb4ad") +
      rect(mid + 13, 23, 5, 7, "#d9ded9", 'rx="2.5"') + at(mid - 12, 43, chair(seat));
  }

  function cabinet(w, h, fill = "#a29078") {
    return shadow(0, 0, w, h) + rect(0, 0, w, h, fill, 'rx="3" stroke="#867b6b" stroke-width=".75"') +
      line(3, 3, w - 3, 3, "#e0d7c4") + line(w / 2, 3, w / 2, h - 3, "#716b5f") +
      line(7, h - 4, w / 2 - 5, h - 4, "#dedace", 1.5) + line(w / 2 + 5, h - 4, w - 7, h - 4, "#dedace", 1.5);
  }

  function sofa(w) {
    return shadow(0, 0, w, 36, 8) + rect(0, 0, w, 36, "#73847e", 'rx="8"') +
      rect(6, 8, w - 12, 24, "#99a7a0", 'rx="5"') +
      line(w / 3, 9, w / 3, 31, "#7d8d87") + line(w * 2 / 3, 9, w * 2 / 3, 31, "#7d8d87") +
      rect(9, 13, 14, 13, "#c8ab81", 'rx="3" transform="rotate(-9 16 20)"') +
      rect(w - 22, 13, 13, 13, "#d8d0ba", 'rx="3"');
  }

  function table(w, h) {
    return shadow(0, 0, w, h, 9) + rect(0, 0, w, h, "#c3aa87", 'rx="9" stroke="#a08b70" stroke-width=".8"') +
      rect(4, 4, w - 8, h - 8, "#d6bf9e", 'rx="6"');
  }

  function rack(w = 43, h = 64) {
    let vents = "";
    for (let i = 0; i < 5; i++) vents += line(7, 13 + i * 5, w - 7, 13 + i * 5, "#66777e", 1.5);
    return shadow(0, 0, w, h) + rect(0, 0, w, h, "#46585f", 'rx="3" stroke="#293d46"') +
      rect(4, 5, w - 8, h - 14, "#35464d", 'rx="2"') + vents +
      rect(3, h - 11, w - 6, 7, "#65747b", 'rx="1"') +
      circle(9, h - 7.5, 1.4, "#b2c5a7") + circle(14, h - 7.5, 1.4, "#8fb9c8");
  }

  function drawLab(a, scene) {
    const compact = a.w < 400;
    const count = scene.id === "lab1" ? 3 : 2;
    const w = compact ? 45 : scene.id === "lab1" ? 69 : 66;
    const inset = compact ? 15 : 30;
    const group = (w + 7) * count - 7;
    const rows = compact ? 2 : scene.id === "lab1" ? 4 : 3;
    const seat = a.id.endsWith("2") ? "#8f9e84" : "#799aa5";
    const desktop = desk(w, "#cdb393", seat);
    const board = Math.min(175, a.w * .48);
    let art = shadow((a.w - board) / 2, 11, board, 12) +
      rect((a.w - board) / 2, 11, board, 12, "#f4f5e9", 'rx="2" stroke="#9aa9a7"') +
      line((a.w - board) / 2 + 5, 20, (a.w + board) / 2 - 5, 20, "#ced5ce");
    const teacherDesk = compact ? 62 : 96;
    art += at((a.w - teacherDesk) / 2, compact ? 42 : 58, desk(teacherDesk, "#bd9f7a", seat), 0, compact ? .80 : 1);
    for (let i = 0; i < rows; i++) {
      const y = (compact ? 114 : 151) + i * (compact ? 66 : scene.id === "lab1" ? 83 : 87);
      for (const left of [inset, a.w - inset - group]) {
        const start = compact && left !== inset ? a.w - inset - (group * .80) : left;
        for (let j = 0; j < count; j++) art += at(start + j * (w + 7) * (compact ? .80 : 1), y, desktop, 0, compact ? .80 : 1);
      }
    }
    if (a.rack) art += at(a.w - 70, 48, rack(40, 56));
    if (!compact) art += at(25, a.h - 50, cabinet(84, 24, "#bba78a"));
    return art + plant(a.w - 29, a.h - 28);
  }

  function drawServer(a) {
    const compact = a.w < 300;
    const count = compact ? 2 : a.w < 400 ? 3 : 4;
    const w = compact ? 37 : 43;
    const y = compact ? 68 : 78;
    const start = (a.w - count * w - (count - 1) * 12) / 2;
    let art = "";
    for (let i = 0; i < count; i++) {
      art += at(start + i * (w + 12), y, rack(w, 64));
      if (a.h > 300) art += at(start + i * (w + 12), y + 106, rack(w, 60));
    }
    art += rect(a.w - 18, a.h * .40, 12, 67, "#f1f3eb", 'rx="3" stroke="#a9b4b9"') +
      line(a.w - 13, a.h * .40 + 8, a.w - 13, a.h * .40 + 59, "#9baaad");
    const strip = (a.w - 62) / 2;
    art += rect(strip, a.h - 17, 62, 7, "#c8b884", 'rx="1" opacity=".72"');
    for (let i = 0; i < 7; i++) art += line(strip + i * 9, a.h - 10, strip + i * 9 + 5, a.h - 16, "#7e7c6a");
    return art + at(17, a.h - 51, cabinet(59, 24, "#93a1a5"));
  }

  function drawOffice(a) {
    const compact = a.w < 400;
    const reception = a.id === "registrar" || a.id === "registration";
    let art = "";
    if (reception) {
      const counter = compact ? 110 : 206;
      art += at(a.w - counter - 24, 103, table(counter, 31)) +
        at(a.w - 74, 149, chair()) + at(a.w - counter + 1, 149, chair());
    } else {
      const seats = compact ? 2 : 4;
      for (let i = 0; i < seats; i++) art += at(26 + (i % 2) * (compact ? 90 : 105), 62 + Math.floor(i / 2) * 90,
        desk(compact ? 67 : 83, "#c4a987", a.id === "finance" ? "#859584" : "#74919e"));
      if (!compact) art += at(a.w - 170, 92, table(125, 62)) + at(a.w - 144, 65, chair()) + at(a.w - 93, 65, chair());
    }
    return art + at(25, a.h - 41, cabinet(compact ? 88 : 131, 24)) +
      plant(a.w - 25, a.h - 28);
  }

  function drawDirector(a) {
    const wide = a.w > 400;
    const x = wide ? 42 : 21;
    const lounge = wide ? a.w - 197 : a.w - 123;
    return at(x, 71, desk(wide ? 130 : 98, "#b18b68", "#688185")) +
      at(x, a.h - 49, cabinet(wide ? 125 : 77, 27)) +
      rect(lounge - 11, 120, wide ? 156 : 118, 99, "#d1c3a9", 'rx="5" opacity=".62"') +
      at(lounge, 114, sofa(wide ? 132 : 99)) +
      at(lounge + 19, 172, table(wide ? 94 : 64, 31)) + plant(a.w - 22, a.h - 26);
  }

  function drawLibrary(a) {
    if (a.id === "activities") return at(24, 83, table(139, 65)) + at(50, 55, chair()) +
      at(110, 55, chair()) + at(75, 176, chair()) + at(204, 86, cabinet(32, 104)) + plant(225, 222);
    let art = "";
    const books = ["#9b7463", "#999a73", "#658895", "#c6b186", "#b8aea0"];
    for (const x of [22, 63]) {
      art += at(x, 58, cabinet(27, 128, "#bfa17f"));
      for (let i = 0; i < 14; i++) art += rect(x + 4 + i % 3, 64 + i * 8, 18 - i % 4, 5.5, books[i % books.length], 'rx="1"');
    }
    return art + at(138, 91, table(81, 64)) + at(166, 63, chair()) + at(189, 181, chair(), 180) +
      at(107, a.h - 37, cabinet(50, 18)) + plant(228, 225);
  }

  function drawWorkshop(a) {
    const vehicle = shadow(0, 0, 45, 110, 16) +
      rect(0, 0, 45, 110, "#8d9fa8", 'rx="14" stroke="#5f737c"') +
      rect(4, 25, 37, 57, "#526e78", 'rx="8"') + rect(10, 38, 25, 30, "#a8b8bd", 'rx="3"') +
      line(6, 12, 38, 12, "#cbd2ce", 3) + line(6, 97, 38, 97, "#ac766c", 3);
    let art = at(17, 52, cabinet(69, 25, "#8a9999")) + at(149, 52, cabinet(88, 25, "#8a9999"));
    if (a.id === "automotive") {
      art += rect(27, 91, 102, 139, "#c2c3b9", 'rx="4" stroke="#ae9e69" stroke-width="2" stroke-dasharray="8 5"') +
        at(54, 105, vehicle) + at(157, 109, cabinet(70, 29));
    } else {
      art += at(25, 112, desk(77, "#a8b6b5")) + at(139, 112, desk(77, "#a8b6b5")) +
        at(29, 203, cabinet(58, 27, "#9fabaa"));
    }
    return art;
  }

  function drawCorridor(a) {
    const bench = cabinet(72, 18, "#ad9b80");
    return line(12, a.h - 12, a.w - 12, a.h - 12, "#c5b69b", 3) +
      at(a.w - 120, a.h - 38, bench) + plant(a.w - 28, a.h - 28) +
      (a.id === "it-hall" ? at(69, a.h - 38, bench) : "");
  }

  const ROOM_ART = {
    lab: [drawLab, "oak"], server: [drawServer, "raised"], office: [drawOffice, "cream"],
    director: [drawDirector, "office"], corridor: [drawCorridor, "cream"], meeting: [drawLibrary, "office"],
  };

  function styleFor(a, scene) {
    if (["automotive", "electrical"].includes(a.id)) return [drawWorkshop, "concrete"];
    if (["library-room", "activities"].includes(a.id)) return [drawLibrary, "office"];
    if (a.kind === "lab" && (scene.id === "floor2" || a.id.endsWith("2"))) return [drawLab, "pale"];
    return ROOM_ART[a.kind];
  }

  function windows(a) {
    if (a.kind === "server" || a.kind === "corridor") return "";
    const width = Math.min(85, (a.w - 58) / 3);
    return [18, a.w - width - 18].map((x) =>
      rect(x, 0, width, 9, "#a0b8bd", 'rx="1" stroke="#687e85" stroke-width="1"') +
      line(x + 2, 2, x + width - 2, 2, "#eef6f1") + line(x + width / 2, 1, x + width / 2, 8, "#70858b"),
    ).join("");
  }

  const DOOR = 48;
  function doorway(a) {
    if (!a.door) return "";
    const hinge = a.w / 2 - DOOR / 2;
    const placement = {
      bottom: [hinge, a.h, 0],
      top: [hinge + DOOR, 0, 180],
      right: [a.w, a.h - 120, -90],
    }[a.door];
    const art = rect(0, -5, DOOR, 11, "#d2c1a5") + line(0, -4, DOOR, -4, "#efe5d2", 2) +
      path(`M${DOOR} 0A${DOOR} ${DOOR} 0 0 0 0 -${DOOR}`, "none", 'stroke="#8e8474" stroke-width="1" opacity=".62"') +
      rect(-1, -DOOR, 4, DOOR, "#a28362", 'rx="1"') + line(2, -DOOR + 3, 2, -4, "#e5d0aa") +
      circle(3, -DOOR + 7, 2, "#737f7d");
    return at(placement[0], placement[1], art, placement[2]);
  }

  function roomArt(a, scene, fill) {
    const [furniture, floor] = styleFor(a, scene);
    const inset = a.kind === "corridor" ? 4 : 7;
    const surfaces = shadow(0, 0, a.w, a.h) + rect(0, 0, a.w, a.h, "#819295", 'rx="2"') +
      rect(2, 2, a.w - 4, a.h - 4, "#acb6b4", 'rx="1"') +
      rect(inset, inset, a.w - 2 * inset, a.h - 2 * inset, fill(floor)) +
      rect(inset, inset, a.w - 2 * inset, a.h - 2 * inset, fill("light")) +
      line(inset, inset + 1, a.w - inset, inset + 1, "#f6f2e7", 2) +
      line(inset, a.h - inset, a.w - inset, a.h - inset, "#9ea6a1");
    return at(a.x, a.y, surfaces + furniture(a, scene) + windows(a) + doorway(a));
  }

  function tree(x, y, scale) {
    const art = `<ellipse cx="9" cy="12" rx="31" ry="23" fill="#445b4a" opacity=".16"/>` +
      circle(0, 0, 27, "#829775") + circle(-9, -5, 17, "#93a681") +
      circle(9, 6, 15, "#77936f") + circle(4, -9, 14, "#a6b390") +
      circle(-10, 3, 11, "#9bad85");
    return at(x, y, art, 0, scale);
  }

  function roof(b) {
    const { x, y, w, h } = b;
    const palette = {
      admin: ["#99796d", "#ba9a8a", "#826458"], academic: ["#87949c", "#a6b1b4", "#697982"],
      it: ["#788f9b", "#a1b6be", "#627a85"], workshop: ["#947e6d", "#b6a28e", "#7e6c5c"],
      library: ["#7e9183", "#a4b2a2", "#647a70"],
    };
    const [base, light, dark] = palette[b.id];
    const inset = 18;
    const ridge = Math.round(h * .48);
    let art = shadow(0, 0, w, h, 12) + rect(0, 0, w, h, "#e3dccb", 'rx="10" stroke="#bfbca8" stroke-width="2"') +
      rect(inset, inset, w - 2 * inset, h - 2 * inset, base, 'rx="4"') +
      path(`M${inset} ${inset}H${w - inset}L${w - 88} ${ridge}H88Z`, light) +
      path(`M${inset} ${h - inset}H${w - inset}L${w - 88} ${ridge}H88Z`, dark) +
      line(88, ridge, w - 88, ridge, "#ddd9c8", 3) +
      rect(w / 2 - 48, h - 39, 96, 43, light, 'rx="4" stroke="#e4dbca" stroke-width="3"') +
      rect(w / 2 - 37, h - 12, 74, 15, "#73827b", 'rx="2"');
    if (b.id === "it") {
      art += rect(41, 39, w - 82, h - 91, "#9cabad", 'rx="4" stroke="#5c7682" stroke-width="6"') +
        rect(49, 47, w - 98, h - 107, "#aab8b8", 'rx="2" stroke="#c6cdca" stroke-width="3"') +
        line(58, 109, w - 58, 109, "#8a9b9d", 2) + line(58, 268, w - 58, 268, "#8a9b9d", 2) +
        rect(w / 2 - 53, h - 86, 106, 49, "#708591", 'rx="3" stroke="#c1cdca" stroke-width="4"');
      for (let i = 0; i < 5; i++) art += line(86 + i * 135, 115, 86 + i * 135, 263, "#96a7a8");
    }
    if (b.id === "workshop") {
      for (let i = 0; i < 3; i++) {
        const top = 57 + i * 94;
        art += rect(45, top, w - 90, 59, light, 'rx="3" stroke="#907a68" stroke-width="2"') +
          rect(45, top + 33, w - 90, 27, base, 'rx="2"') + line(45, top + 31, w - 45, top + 31, "#cbbaaa", 3);
      }
    }
    const vents = b.id === "it" ? [177, 365, 552] : b.id === "workshop" ? [] : [140, w - 182];
    for (const v of vents) art += at(v, ridge - 52, cabinet(43, 24, "#aeb2a8"));
    if (b.id === "admin" || b.id === "library") art += rect(w / 2 - 40, 81, 80, 36, "#a8bdc0", 'rx="3" stroke="#e1ddd0" stroke-width="2"');
    return at(x, y, art);
  }

  function campus(scene, fill) {
    const terrain = rect(0, 0, scene.width, scene.height, "#c8d1b8") + rect(0, 0, scene.width, scene.height, fill("light"));
    const paving = [
      [30, 491, 2030, 69], [570, 50, 61, 442], [1149, 50, 61, 442],
      [548, 552, 72, 30], [1135, 552, 72, 30], [1455, 620, 526, 330], [56, 641, 206, 318],
    ].map(([x, y, w, h]) => rect(x, y, w, h, fill("pavers"), 'rx="12" stroke="#b7b9a7" stroke-width="2"')).join("");
    const gardens = rect(1500, 663, 431, 243, "#aeba9c", 'rx="22" stroke="#e4dfc8" stroke-width="8"') +
      rect(1663, 710, 103, 125, fill("pavers"), 'rx="13"') +
      circle(1715, 775, 37, "#dfe3d1") + circle(1715, 775, 29, "#91b4b6") + circle(1715, 775, 14, "#afc8c4") +
      rect(76, 657, 162, 264, "#a9aaa1", 'rx="6"') +
      [695, 738, 781, 824, 867].map((y) => line(94, y, 153, y, "#dbdbcc", 2)).join("");
    const trees = [[33, 587, .8], [98, 584, .9], [203, 588, .8], [294, 982, .8], [598, 39, .62],
      [599, 162, .60], [599, 316, .61], [1179, 44, .62], [1179, 169, .6], [1179, 316, .60],
      [895, 1030, .8], [1475, 617, .81], [1565, 720, 1.11], [1860, 713, 1.03], [1584, 855, .86],
      [1855, 856, .97], [1996, 637, .83], [2008, 905, .9], [1956, 1008, 1], [1560, 1012, .89]]
      .map(([x, y, s]) => tree(x, y, s)).join("");
    return terrain + paving + gardens + scene.buildings.map(roof).join("") + trees;
  }

  function doorThresholds(scene) {
    return scene.areas.filter((a) => a.door && a.door !== "right").map((a) => {
      const x = a.x + a.w / 2 - DOOR / 2;
      const y = a.door === "bottom" ? a.y + a.h : a.y - 11;
      return rect(x, y, DOOR, 11, "#d7cbb5");
    }).join("");
  }


  // Register the walls and corridors in a photograph to the mission floor plan.
  function photoBands(image, { width, height }, fromY, toY, columns) {
    const content = `<image href="${image}" width="${width}" height="${height}" />`;
    let picture = "";
    for (let row = 0; row < fromY.length - 1; row++) {
      const [fromX, toX] = columns[row];
      for (let col = 0; col < fromX.length - 1; col++) {
        const source = [fromX[col], fromY[row], fromX[col + 1] - fromX[col], fromY[row + 1] - fromY[row]].join(" ");
        picture += `<svg x="${toX[col]}" y="${toY[row]}" width="${toX[col + 1] - toX[col]}" height="${toY[row + 1] - toY[row]}" viewBox="${source}" overflow="hidden" preserveAspectRatio="none">${content}</svg>`;
      }
    }
    return picture;
  }

  // A scene put together from pieces of another scene's photo (a piece may repeat).
  function photoPieces(photo, fromY, toY) {
    const content = `<image href="assets/scenes/${photo.image}.webp" width="${photo.width}" height="${photo.height}" />`;
    let picture = "";
    for (let row = 0; row < fromY.length - 1; row++) {
      for (const [sx0, sx1, tx0, tx1] of photo.pieces) {
        const source = [sx0, fromY[row], sx1 - sx0, fromY[row + 1] - fromY[row]].join(" ");
        picture += `<svg x="${tx0}" y="${toY[row]}" width="${tx1 - tx0}" height="${toY[row + 1] - toY[row]}" viewBox="${source}" overflow="hidden" preserveAspectRatio="none">${content}</svg>`;
      }
    }
    return picture;
  }

  function scenePhotoSvg(scene) {
    const photo = SCENE_PHOTOS[scene.id];
    if (!photo) return toSvg(scene);
    const fromY = [0, ...photo.rows, photo.height];
    const toY = [0, ...(photo.boundaries || []), scene.height];
    const columns = fromY.slice(1).map((_, i) => {
      const stops = photo.columns?.[i];
      return [[0, ...(stops?.source || []), photo.width], [0, ...(stops?.target || []), scene.width]];
    });
    const image = `assets/scenes/${photo.image || scene.id}.webp`;
    const picture = photo.pieces ? photoPieces(photo, fromY, toY) : photoBands(image, photo, fromY, toY, columns);
    return `<svg class="floorplan" data-scene-photo="${scene.id}" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}" aria-hidden="true">${picture}</svg>`;
  }

  function campusInteriorSvg(scene, building) {
    const photo = CAMPUS_INTERIORS[building.id];
    const spaces = building.rooms.map(([id]) => scene.areas.find((area) => area.id === id));
    const corridor = scene.areas.find((area) => area.id === building.id + "-hall");
    const first = spaces[0];
    const fromX = [0, ...photo.walls, photo.width];
    const toX = [first.x - 4, ...spaces.slice(1).map((area) => area.x - 5), corridor.x + corridor.w + 4];
    const fromY = [0, photo.hall, photo.height];
    const toY = [first.y - 4, corridor.y - 5, corridor.y + corridor.h + 4];
    const picture = photoBands(campusInteriorImage(building), photo, fromY, toY, [[fromX, toX], [fromX, toX]]);
    const base = rect(building.x, building.y, building.w, building.h, "#cad3d1");
    return `<svg class="floorplan" data-building-interior="${building.id}" width="${scene.width}" height="${scene.height}" viewBox="0 0 ${scene.width} ${scene.height}" aria-hidden="true">${base}${picture}</svg>`;
  }

  function toSvg(scene, overview = false) {
    const s = typeof scene === "string" ? get(scene) : scene;
    const { fill, defs } = materials();
    const map = overview && s.buildings;
    let body = map ? campus(s, fill) : rect(0, 0, s.width, s.height, "#afbbba");
    if (!map) {
      for (const b of s.buildings || []) {
        body += rect(b.x, b.y, b.w, b.h, "#a8b5ab", 'rx="9" stroke="#7f958b" stroke-width="4"');
        body += rect(b.x + 10, b.y + 10, b.w - 20, 45, "#d9dfd3", 'rx="5"');
      }
      body += doorThresholds(s) + s.areas.map((a) => roomArt(a, s, fill)).join("");
    }
    return `<svg class="floorplan" xmlns="http://www.w3.org/2000/svg" width="${s.width}" height="${s.height}" viewBox="0 0 ${s.width} ${s.height}" aria-hidden="true">${defs}${body}</svg>`;
  }

  return { SCENES, DEFAULT, CAMPUS_VIEWS, get, areaAt, areaOf, isDecor, inArea, toSvg, campusRoof, campusPoint, campusSvg, scenePhotoSvg, campusInteriorImage, campusInteriorSvg };
});
