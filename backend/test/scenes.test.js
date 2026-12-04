'use strict';
// Floor plans (frontend/js/scenes.js), shared by the frontend and the backend.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const scenes = require('../../frontend/js/scenes.js');
const { open } = require('../src/db');
const { createApp } = require('../src/app');

test('scenes: every area inside the plan and none overlapping', () => {
  assert.deepEqual(scenes.SCENES.map((s) => s.rooms), [1, 2, 3, 4, 11]);
  for (const s of scenes.SCENES) {
    const rooms = s.areas.filter((a) => a.kind !== 'corridor');
    assert.equal(rooms.length, s.rooms, `${s.id}: ${s.rooms} rooms`);
    for (const a of s.areas) {
      assert.ok(a.x >= 0 && a.y >= 0 && a.x + a.w <= s.width && a.y + a.h <= s.height, `${s.id}/${a.id} inside the plan`);
      for (const b of s.areas) {
        if (a === b) continue;
        const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
        assert.ok(apart, `${s.id}: ${a.id} and ${b.id} must not overlap`);
      }
    }
    assert.match(scenes.toSvg(s), new RegExp(`^<svg class="floorplan"[^>]*width="${s.width}" height="${s.height}"`));
  }
  assert.equal(scenes.get('college').buildings.length, 5);
  assert.doesNotMatch(scenes.toSvg('college', true), /floor-room-label/);
  assert.equal(scenes.get('nope').id, scenes.DEFAULT, 'unknown names fall back to the 1-room scene');
});

test('campus cameras place the same rooms on their corresponding buildings', () => {
  const campus = scenes.get('college');
  for (const view of Object.values(scenes.CAMPUS_VIEWS)) {
    assert.ok(fs.existsSync(path.join(__dirname, '../../frontend', view.image)));
    assert.ok(scenes.campusSvg(campus, view).includes(view.image));
    for (const building of campus.buildings) {
      const roof = scenes.campusRoof(campus, view, building.id);
      const position = { x: building.x + building.w * 0.32, y: building.y + building.h * 0.55 };
      const displayed = scenes.campusPoint(campus, view, position);
      assert.ok(displayed.x > roof.x && displayed.x < roof.x + roof.w);
      assert.ok(displayed.y > roof.y && displayed.y < roof.y + roof.h);
      const restored = scenes.campusPoint(campus, view, displayed, true);
      assert.ok(Math.abs(restored.x - position.x) < 1e-8 && Math.abs(restored.y - position.y) < 1e-8);
      assert.equal(scenes.areaAt(campus, restored.x, restored.y), scenes.areaAt(campus, position.x, position.y));
    }
  }
});

test('campus interiors show the same registered rooms as the mission coordinates', () => {
  const campus = scenes.get('college');
  for (const b of campus.buildings) {
    const image = scenes.campusInteriorImage(b);
    assert.ok(fs.existsSync(path.join(__dirname, '../../frontend', image)));
    const svg = scenes.campusInteriorSvg(campus, b);
    assert.ok(svg.includes(image));
    // Room names are in the tab bar above the plan (app.js renderRoomTabs), not drawn on it.
    assert.doesNotMatch(svg, /floor-room-label/);
    for (const [id, label] of b.rooms) {
      const area = campus.areas.find((a) => a.id === id);
      assert.equal(scenes.areaAt(campus, area.x + area.w / 2, area.y + area.h / 2)?.id, id);
      assert.ok(area.name && label, `${id} has a name for its tab`);
    }
  }
});

test('standard workspaces use the chosen photographs; room names are left for the tab bar', () => {
  for (const scene of scenes.SCENES.filter((s) => !s.buildings)) {
    // A scene may be cut from another scene's photo (classrooms only: from the 3-room one).
    const svg = scenes.scenePhotoSvg(scene);
    assert.match(svg, new RegExp('data-scene-photo="' + scene.id + '"'));
    const image = svg.match(/href="(assets\/scenes\/[a-z0-9]+\.webp)"/)?.[1];
    assert.ok(image && fs.existsSync(path.join(__dirname, '../../frontend', image)), scene.id + ' uses a photo that exists');
    assert.doesNotMatch(svg, /floor-room-label/);
    assert.ok(scene.areas.every((a) => a.name), 'every room has a name for its tab');
  }
});

test('scenes: a device is in the room under the middle of its picture', () => {
  const office = scenes.get('office4');
  const meeting = office.areas.find((a) => a.id === 'meeting');
  const inMeeting = { x: meeting.x + 20, y: meeting.y + 40, w: 110, h: 88 };
  assert.equal(scenes.areaOf(office, inMeeting).id, 'meeting');
  // Mostly over the wall line, but its middle is in the corridor.
  const hall = office.areas.find((a) => a.id === 'hall');
  assert.equal(scenes.areaOf(office, { x: 300, y: hall.y + hall.h / 2 - 44, w: 110, h: 88 }).id, 'hall');
  assert.equal(scenes.areaAt(office, 2, 2), null, 'outside every room');
});

test('workspaces keep a known scene and drop an unknown one', async () => {
  const db = await open(':memory:');
  const app = await createApp(db, { teacherPassword: 'pw-teacher' });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return res.json();
  };
  try {
    await call('POST', '/api/auth/student', { studentId: '65009', name: 'ทดสอบ ฉาก' });
    const known = await call('POST', '/api/workspaces', { name: 'สำนักงาน', data: { nodes: [], scene: 'office4' } });
    assert.equal(known.workspace.data.scene, 'office4');
    const unknown = await call('POST', '/api/workspaces', { name: 'แปลก', data: { nodes: [], scene: '<script>' } });
    assert.equal(unknown.workspace.data.scene, undefined);
  } finally {
    server.close();
    db.close();
  }
});

test('decor rooms: server rooms, workshops and the library are part of the picture only', () => {
  const decor = (id) => scenes.get(id).areas.filter((a) => a.decor).map((a) => a.id);
  // The "+ ห้อง Server" scenes were removed: their saved work opens on the classrooms-only ones.
  assert.equal(scenes.get('floor2').id, 'labs2');
  assert.equal(scenes.get('floor3').id, 'labs3');
  assert.deepEqual(decor('office4'), [], 'the office has a meeting room instead of a server room');
  assert.deepEqual(decor('labs3'), []);
  const college = scenes.get('college');
  assert.deepEqual(decor('college'), ['automotive', 'electrical', 'workshop-hall', 'library-room']);
  assert.equal(college.areas.find((a) => a.id === 'admin-class').name, 'ห้องเรียน', 'the admin building has a classroom, no server room');
  assert.deepEqual(college.buildings.filter((b) => b.decor).map((b) => b.id), ['workshop']);
  assert.equal(college.areas.find((a) => a.id === 'activities').name, 'ห้องประชุม');
  const garage = college.areas.find((a) => a.id === 'automotive');
  assert.equal(scenes.isDecor(college, { x: garage.x + 20, y: garage.y + 20, w: 110, h: 88 }), true);
  assert.equal(scenes.isDecor(college, { ...scenes.inArea('college', 'it-lab1', 40, 40), w: 110, h: 88 }), false);
});
