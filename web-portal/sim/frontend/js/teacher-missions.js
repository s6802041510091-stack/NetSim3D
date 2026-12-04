// Teacher mode on the desktop: create, edit, test and publish missions.
// Creating one goes in order (the panel beside the Workspace shows where you are):
//   1 class, scene, places (one or more rooms) and the devices students may use;
//   2 optionally a starting network; 3 the finished network, which becomes the
//   answer key (backend content/answer-key.js suggests steps and criteria);
//   4 the teacher's own steps with points — blank points are shared out so the
//   total is 100 (mission-points.js); 5 try, save and publish.
// "เกณฑ์แบบละเอียด" still edits every criterion by hand (backend content/rules.js).
(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const close = () => $("#dialog").open && $("#dialog").close();
  const fail = (e) => toast(e.message || "เกิดข้อผิดพลาด");
  const P = window.MissionPoints;
  const DEVICE_TYPES = Object.keys(DevicePorts.types);
  const CLASS_RE = /^[A-Za-z0-9-]{0,32}$/;
  let meta = null; // GET api/teacher/missions: missions, builtIn, kinds, faults, scenes, types, classes

  const typeName = (id) => meta.types.find((t) => t.id === id)?.name || id;
  const sceneOf = (id) => meta.scenes.find((s) => s.id === id) || meta.scenes[0];
  const kindOf = (kind) => meta.kinds.find((k) => k.kind === kind);
  const totalPoints = (d) => P.resolve(d).total;
  const placeName = (scene, id) => sceneOf(scene).rooms.find((r) => r.id === id)?.name.replace(/^ทั้ง/, "") || id;
  const placeNames = (d) => (d.places || []).map((id) => placeName(d.scene, id)).join(", ");
  const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(cur ?? "") === String(v) ? "selected" : ""}>${esc(label)}</option>`;
  const clone = (x) => structuredClone(x);

  async function refresh() {
    meta = await api.teacherMissions();
    return meta;
  }

  // ---------------------------------------------------------------- list
  async function open() {
    try {
      await refresh();
    } catch (e) {
      return fail(e);
    }
    const row = (m) =>
      `<div class="tm-row"><div><b>${esc(m.title)}</b><span class="tm-badge ${m.published ? "on" : ""}">${m.published ? "เผยแพร่แล้ว" : "ฉบับร่าง"}</span><br><small>👥 ${m.classCode ? "ห้อง " + esc(m.classCode) : "ทุกห้อง"} · 🏫 ${esc(sceneOf(m.scene).name)}${m.places?.length ? ` (${esc(placeNames(m))})` : ""} · ${m.steps?.length ? `${m.steps.length} ขั้นตอน · ` : ""}เกณฑ์ ${m.rules.length} ข้อ ${totalPoints(m)} คะแนน · ผ่านที่ ${m.passMark}${m.faults ? ` · สุ่มจุดเสีย ${m.faults.min}–${m.faults.max} จุด` : ""}</small></div><div class="tm-actions"><button data-edit="${m.id}">แก้ไข</button><button data-pub="${m.id}">${m.published ? "ซ่อน" : "เผยแพร่"}</button><button data-del="${m.id}">ลบ</button></div></div>`;
    showDialog(
      "🎯 จัดการภารกิจ (โหมดครู)",
      `<p class="hint-line">สร้างภารกิจให้นักเรียนในห้องของคุณ: เลือกสถานที่และอุปกรณ์ วางเครือข่ายที่ถูกต้องเป็นเฉลย แล้วระบบสร้างเกณฑ์ตรวจและเฉลี่ยคะแนนให้ ภารกิจที่เผยแพร่แล้วจะขึ้นใน Mission Control ของนักเรียนต่อจากภารกิจในระบบ</p>
       <div class="dialog-actions" style="justify-content:flex-start;gap:8px;flex-wrap:wrap"><button class="primary-btn" id="tmNew">＋ สร้างภารกิจใหม่</button>
       <select id="tmCopyFrom">${meta.builtIn.map((m) => `<option value="${m.id}">ภารกิจในระบบ ${m.order}: ${esc(m.title)}</option>`).join("")}</select><button id="tmCopy">คัดลอกมาแก้</button></div>
       <div class="tm-list">${meta.missions.length ? meta.missions.map(row).join("") : '<p class="hint-line">ยังไม่มีภารกิจที่ครูสร้าง</p>'}</div>`,
      { wide: true },
    );
    $("#tmNew").onclick = () => setup(blank());
    $("#tmCopy").onclick = () => {
      const src = clone(meta.builtIn.find((m) => m.id === $("#tmCopyFrom").value));
      edit({ ...pickDraft(src), title: `${src.title} (ฉบับครู)` });
    };
    document.querySelectorAll("[data-edit]").forEach((b) => (b.onclick = () => edit(pickDraft(meta.missions.find((m) => m.id === b.dataset.edit)))));
    document.querySelectorAll("[data-pub]").forEach(
      (b) =>
        (b.onclick = async () => {
          const m = meta.missions.find((x) => x.id === b.dataset.pub);
          try {
            await api.publishMission(m.id, !m.published);
            toast(m.published ? "ซ่อนภารกิจแล้ว" : "เผยแพร่ภารกิจแล้ว");
            open();
          } catch (e) {
            fail(e);
          }
        }),
    );
    document.querySelectorAll("[data-del]").forEach(
      (b) =>
        (b.onclick = async () => {
          const m = meta.missions.find((x) => x.id === b.dataset.del);
          if (!confirm(`ลบภารกิจ "${m.title}"? ผลที่นักเรียนเคยทำจะยังอยู่ แต่ภารกิจจะหายจากรายการ`)) return;
          try {
            await api.deleteMission(m.id);
            open();
          } catch (e) {
            fail(e);
          }
        }),
    );
  }

  const blank = () => ({
    id: null, title: "", summary: "", story: "", scene: window.defaultSceneId || "lab1", places: [], allowed: [...DEVICE_TYPES],
    template: { nodes: [], links: [] }, answer: null, steps: [], faults: null, passMark: 50, hintPenalty: 5, rules: [], classCode: "",
  });
  const pickDraft = (m) => ({
    id: m.builtIn ? null : m.id, title: m.title, summary: m.summary || "", story: m.story || "", scene: m.scene,
    places: Array.isArray(m.places) ? [...m.places] : [], allowed: Array.isArray(m.allowed) ? [...m.allowed] : [...DEVICE_TYPES],
    template: clone(m.template || { nodes: [], links: [] }), answer: m.answer ? clone(m.answer) : null,
    steps: clone(m.steps || []).map((s) => ({ text: s.text || "", points: s.points ?? null })), faults: m.faults ? { ...m.faults } : null,
    passMark: m.passMark ?? 50, hintPenalty: m.hintPenalty ?? 5, rules: clone(m.rules || []), classCode: m.classCode || "",
  });

  // ---------------------------------------------------------------- 1. setup
  // Who gets the mission, where it happens and with which devices.
  function setup(d, w = null) {
    const draw = () => {
      const sc = sceneOf(d.scene);
      showDialog(
        w ? "🧭 สถานที่และอุปกรณ์ของภารกิจ" : "🧭 สร้างภารกิจใหม่ · ขั้นที่ 1 สถานที่และอุปกรณ์",
        `<div class="tm-form">
          <label for="tsTitle">ชื่อภารกิจ</label><input id="tsTitle" value="${esc(d.title)}" maxlength="100" placeholder="เช่น ต่อเครือข่ายห้องประชุม">
          <div class="tm-grid2"><div><label for="tsClass">ให้นักเรียนห้อง (เว้นว่าง = ทุกห้อง)</label><input id="tsClass" list="tsClasses" value="${esc(d.classCode || "")}" maxlength="32" placeholder="เช่น IT-3A"><datalist id="tsClasses">${(meta.classes || []).map((c) => `<option value="${esc(c)}">`).join("")}</datalist></div>
          <div><label for="tsScene">ฉาก</label><select id="tsScene">${meta.scenes.map((s) => opt(s.id, s.name, d.scene)).join("")}</select></div></div>
          <label>สถานที่ทำภารกิจ (เลือกได้มากกว่า 1)</label>
          <div class="tm-places">${sc.rooms.map((r) => `<label class="${r.fits ? "" : "tm-building"}"><input type="checkbox" data-place="${esc(r.id)}" ${d.places.includes(r.id) ? "checked" : ""}> ${esc(r.name)}${r.fits ? ` <small>วางได้ราว ${r.fits} ชิ้น</small>` : ""}</label>`).join("")}</div>
          <label>อุปกรณ์ที่นักเรียนใช้ได้ <button type="button" class="tm-link" id="tsAll">เลือกทั้งหมด</button> <button type="button" class="tm-link" id="tsNone">ไม่เลือก</button></label>
          <div class="tm-types">${DEVICE_TYPES.map((t) => `<label><input type="checkbox" data-allow="${t}" ${d.allowed.includes(t) ? "checked" : ""}> ${esc(typeName(t))}</label>`).join("")}</div>
          <label for="tsStory">โจทย์ (เล่าสถานการณ์สั้น ๆ ส่วนขั้นตอนเขียนแยกได้ภายหลัง)</label><textarea id="tsStory" maxlength="2000" placeholder="เช่น ห้องประชุมใหม่ต้องการ Computer 3 เครื่องและ Wi-Fi สำหรับผู้เข้าประชุม">${esc(d.story)}</textarea>
          <div class="tm-grid2"><div><label for="tsPass">คะแนนผ่าน</label><input id="tsPass" type="number" min="0" max="100" value="${d.passMark}"></div><div><label for="tsHint">หักต่อคำใบ้</label><input id="tsHint" type="number" min="0" max="30" value="${d.hintPenalty}"></div></div>
          <div class="dialog-actions"><button type="button" id="tsCancel">ยกเลิก</button> <button type="button" class="primary-btn" id="tsOk">${w ? "ตกลง" : "ถัดไป: วางเครือข่าย →"}</button></div>
        </div>`,
        { wide: true, noClose: true },
      );
      const gather = () => {
        d.title = $("#tsTitle").value.trim();
        d.classCode = $("#tsClass").value.trim().toUpperCase();
        d.scene = $("#tsScene").value;
        d.places = [...document.querySelectorAll("[data-place]:checked")].map((x) => x.dataset.place);
        d.allowed = [...document.querySelectorAll("[data-allow]:checked")].map((x) => x.dataset.allow);
        d.story = $("#tsStory").value.trim();
        d.passMark = Number($("#tsPass").value) || 0;
        d.hintPenalty = Number($("#tsHint").value) || 0;
      };
      $("#tsScene").onchange = () => {
        gather();
        d.places = [];
        draw();
      };
      $("#tsAll").onclick = () => document.querySelectorAll("[data-allow]").forEach((x) => (x.checked = true));
      $("#tsNone").onclick = () => document.querySelectorAll("[data-allow]").forEach((x) => (x.checked = false));
      $("#tsCancel").onclick = close;
      $("#tsOk").onclick = () => {
        gather();
        const problem = !d.title ? ["#tsTitle", "ตั้งชื่อภารกิจก่อน"]
          : !CLASS_RE.test(d.classCode) ? ["#tsClass", "รหัสห้องเรียนใช้ตัวอักษรอังกฤษ ตัวเลข หรือขีดกลาง"]
          : !d.places.length ? ["[data-place]", "เลือกสถานที่ทำภารกิจอย่างน้อย 1 แห่ง"]
          : !d.allowed.length ? ["[data-allow]", "เลือกอุปกรณ์ที่นักเรียนใช้ได้อย่างน้อย 1 ชนิด"] : null;
        if (problem) {
          toast(problem[1]);
          return $(problem[0])?.focus();
        }
        if (!d.summary) d.summary = `${sceneOf(d.scene).name}: ${placeNames(d)}`.slice(0, 160);
        if (!w) return edit(d, true);
        applyScene(w);
        renderPanel(w);
        close();
      };
    };
    draw();
  }

  // The Workspace follows the draft's scene.
  function applyScene(w) {
    const d = w.missionDraft;
    w.name = `แก้ไขภารกิจ: ${d.title || "ภารกิจใหม่"}`;
    w.el.querySelector(".window-title").textContent = w.name;
    if (w.scene === d.scene) return;
    w.buildingId = null;
    w.roomFocus = null;
    w.scene = d.scene;
    w.nodes.forEach((n) => clampToScene(w, n));
    drawScene(w);
    render(w);
  }

  // ---------------------------------------------------------------- the Workspace
  // The mission opens as a Workspace on its scene, showing its starting network.
  function edit(draft, fresh = false) {
    close();
    const w = newWorkspace({ name: `แก้ไขภารกิจ: ${draft.title || "ภารกิจใหม่"}`, scene: draft.scene, nodes: clone(draft.template.nodes), links: clone(draft.template.links) });
    w.missionDraft = draft;
    w.el.classList.add("maximized");
    w.el.querySelector(".window-title").textContent = w.name;
    renderPanel(w);
    if (fresh) toast(`วางเครือข่ายที่ถูกต้องใน${placeNames(draft)} แล้วกด "✅ ใช้ที่เห็นเป็นเฉลย"`);
  }

  // Replaces what the Workspace shows (undo brings the previous one back).
  function show(w, ws) {
    snapshot(w);
    w.nodes = clone(ws.nodes);
    w.links = clone(ws.links);
    w.selected = null;
    w.analysis = null;
    render(w);
  }

  function renderPanel(w) {
    const d = w.missionDraft;
    const panel = w.el.querySelector(".mission-panel");
    const r = P.resolve(d);
    const n = d.template.nodes.length;
    panel.hidden = false;
    panel.innerHTML = `<h2 class="panel-title">✏️ สร้างภารกิจ</h2><div class="mp-title">${esc(d.title || "ภารกิจใหม่ (ยังไม่ได้ตั้งชื่อ)")}</div>
      <div class="mp-points">👥 ${d.classCode ? "ห้อง " + esc(d.classCode) : "ทุกห้อง"} · 🏫 ${esc(placeNames(d) || "ยังไม่เลือกสถานที่")}${d.id ? "" : " · ยังไม่ได้บันทึก"}</div>
      <ol class="tm-stages">
        <li class="${d.places.length ? "done" : ""}"><b>สถานที่และอุปกรณ์</b><small>อุปกรณ์ที่ใช้ได้ ${d.allowed.length} ชนิด</small><button class="small-btn" data-act="setup">แก้ไข</button></li>
        <li class="${n ? "done" : ""}"><b>เครือข่ายเริ่มต้น <span>(ถ้ามี)</span></b><small>${n ? `มีให้ ${n} อุปกรณ์` : "เริ่มจากห้องว่าง ข้ามขั้นนี้ได้"}</small><button class="small-btn" data-act="start">📌 ใช้ที่เห็นเป็นจุดเริ่มต้น</button>${n ? '<button class="small-btn" data-act="show-start">แสดง</button>' : ""}</li>
        <li class="${d.answer ? "done" : "now"}"><b>เครือข่ายเฉลย</b><small>${d.answer ? `${d.answer.nodes.length} อุปกรณ์ · ระบบสร้างเกณฑ์จากเฉลยนี้` : "วางและตั้งค่าให้ถูกต้องครบ แล้วกดปุ่มนี้"}</small><button class="small-btn" data-act="answer">✅ ใช้ที่เห็นเป็นเฉลย</button>${d.answer ? '<button class="small-btn" data-act="show-answer">แสดง</button>' : ""}</li>
        <li class="${d.rules.length ? "done" : ""}"><b>ขั้นตอนและคะแนน</b><small>${d.steps.length} ขั้นตอน · เกณฑ์ ${d.rules.length} ข้อ · รวม <b class="${r.total === 100 ? "" : "tm-total bad"}">${r.total}</b> คะแนน</small><button class="small-btn" data-act="steps">✏️ แก้ไข</button></li>
        <li><b>ทดลองและบันทึก</b><small>ตรวจเครือข่ายที่เห็นด้วยเกณฑ์ของภารกิจ</small><button class="small-btn" data-act="try">🧪 ทดลองตรวจ</button></li>
      </ol>
      <div class="size-row"><button class="small-btn" data-act="advanced">⚙️ เกณฑ์แบบละเอียด</button></div>
      <button class="small-btn mp-submit" data-act="save">💾 บันทึก</button>
      <button class="small-btn tm-publish" data-act="publish">🚀 บันทึกและเผยแพร่</button>`;
    const acts = {
      setup: () => setup(d, w),
      start: () => {
        d.template = { nodes: clone(w.nodes), links: clone(w.links) };
        renderPanel(w);
        toast(`เก็บเป็นจุดเริ่มต้นแล้ว (${d.template.nodes.length} อุปกรณ์) — ต่อไปวางเครือข่ายเฉลยต่อจากนี้`);
      },
      "show-start": () => show(w, d.template),
      "show-answer": () => show(w, d.answer),
      answer: () => useAnswer(w),
      steps: () => stepsForm(w),
      try: () => tryIt(w),
      advanced: () => form(w),
      save: () => save(w),
      publish: () => save(w, true),
    };
    panel.querySelectorAll("[data-act]").forEach((b) => (b.onclick = acts[b.dataset.act]));
  }

  // ---------------------------------------------------------------- 3. answer key
  async function useAnswer(w) {
    const d = w.missionDraft;
    if (!w.nodes.length) return toast("วางเครือข่ายที่ถูกต้องก่อน แล้วค่อยกดใช้เป็นเฉลย");
    const given = new Set(d.template.nodes.map((n) => String(n.id)));
    const sc = Scenes.get(d.scene);
    const inPlace = (n) => {
      const area = Scenes.areaOf(sc, n)?.id;
      return d.places.some((p) => p === area || sc.buildings?.some((b) => b.id === p && (area === b.id + "-hall" || b.rooms.some(([id]) => id === area))));
    };
    const outside = w.nodes.filter((n) => !given.has(String(n.id)) && !inPlace(n));
    if (d.rules.length && !confirm("สร้างขั้นตอนและเกณฑ์ใหม่จากเครือข่ายนี้? ขั้นตอนและเกณฑ์เดิมจะถูกแทนที่")) return;
    let res;
    try {
      res = await api.answerKey({ scene: d.scene, places: d.places, start: d.template, answer: { nodes: w.nodes, links: w.links } });
    } catch (e) {
      return fail(e);
    }
    if (!res.rules.length) return toast("เครือข่ายนี้ยังเหมือนจุดเริ่มต้น เพิ่มหรือแก้อุปกรณ์ให้เป็นคำตอบก่อน");
    d.answer = { nodes: clone(w.nodes), links: clone(w.links) };
    d.steps = res.steps;
    d.rules = res.rules.map(({ label, ...r }) => r);
    renderPanel(w);
    if (outside.length) toast(`มีอุปกรณ์ใหม่ ${outside.length} ชิ้นอยู่นอกสถานที่ที่เลือก จึงไม่มีเกณฑ์ "อยู่ในสถานที่"`);
    stepsForm(w, res.rules.map((r) => r.label));
  }

  // ---------------------------------------------------------------- 4. steps and points
  // The teacher's own steps, each with the criteria that check it. Points left
  // blank are shared out so the total is 100.
  async function stepsForm(w, knownLabels = null) {
    const d = w.missionDraft;
    const work = { steps: clone(d.steps), rules: clone(d.rules) };
    let labels = knownLabels;
    if (!labels) {
      try {
        labels = (await api.previewCriteria({ scene: d.scene, nodes: [...d.template.nodes, ...(d.answer?.nodes || []), ...w.nodes], rules: work.rules })).labels;
      } catch {
        labels = work.rules.map((r) => kindOf(r.kind)?.title || r.kind);
      }
    }
    // Every criterion names its step explicitly while the steps are being moved around.
    const pin = () => {
      const r = P.resolve(work);
      if (work.steps.length) work.rules.forEach((x, i) => (x.step = r.rules[i].step));
      return r;
    };
    const gather = () => {
      document.querySelectorAll(".tm-step[data-step]").forEach((sec) => {
        const s = work.steps[Number(sec.dataset.step)];
        s.text = sec.querySelector("[data-text]").value.trim();
        const v = sec.querySelector("[data-points]").value;
        s.points = v === "" ? null : Math.max(0, Math.min(100, Math.round(Number(v)) || 0));
      });
    };
    const total = () => {
      gather();
      const r = P.resolve(work);
      $("#tsTotal").textContent = `รวม ${r.total} คะแนน${r.total === 100 ? "" : " (ควรรวมได้ 100 — ลองกดเฉลี่ยคะแนน)"}`;
      $("#tsTotal").classList.toggle("bad", r.total !== 100);
      document.querySelectorAll(".tm-step[data-step]").forEach((sec) => {
        const i = Number(sec.dataset.step);
        sec.querySelector("[data-points]").placeholder = `${r.steps[i].points} (เฉลี่ย)`;
        sec.querySelectorAll("[data-rule]").forEach((li) => (li.querySelector(".mp-pt").textContent = `${r.rules[Number(li.dataset.rule)].points} คะแนน`));
      });
    };
    const draw = () => {
      const r = pin();
      showDialog(
        "✏️ ขั้นตอนและคะแนน",
        `<p class="hint-line">เขียนขั้นตอนตามที่อยากให้นักเรียนทำ ใต้แต่ละขั้นตอนคือเกณฑ์ที่ระบบตรวจ (สร้างจากเฉลย) · เว้นช่องคะแนนว่างไว้ ระบบจะเฉลี่ยคะแนนที่เหลือให้ครบ 100 และแบ่งให้เกณฑ์ในขั้นตอนเท่า ๆ กัน</p>
        <div class="tm-steps">${work.steps.length ? work.steps.map((s, i) => `<section class="tm-step" data-step="${i}">
          <header><b>ขั้นตอนที่ ${i + 1}</b><label>คะแนน <input type="number" data-points min="0" max="100" value="${P.isSet(s.points) ? s.points : ""}" placeholder="${r.steps[i].points} (เฉลี่ย)"></label>
          <button type="button" data-up ${i ? "" : "disabled"} aria-label="เลื่อนขึ้น">↑</button><button type="button" data-down ${i < work.steps.length - 1 ? "" : "disabled"} aria-label="เลื่อนลง">↓</button><button type="button" data-del title="ลบขั้นตอนนี้ (เกณฑ์ย้ายไปขั้นตอนข้างเคียง)">✕</button></header>
          <textarea data-text maxlength="300" placeholder="สิ่งที่นักเรียนต้องทำในขั้นตอนนี้">${esc(s.text)}</textarea>
          <ul class="tm-step-checks">${r.steps[i].rules.map((k) => `<li data-rule="${k}"><span>${esc(labels[k] || work.rules[k].kind)}</span><span class="mp-pt">${r.rules[k].points} คะแนน</span><select data-move aria-label="ย้ายไปขั้นตอนอื่น">${work.steps.map((_, j) => opt(j, `ขั้นตอนที่ ${j + 1}`, i)).join("")}</select><button type="button" data-drop title="ลบเกณฑ์นี้">✕</button></li>`).join("") || '<li class="hint-line">ไม่มีเกณฑ์ตรวจ — เป็นคำอธิบายอย่างเดียว ไม่มีคะแนน</li>'}</ul>
        </section>`).join("") : `<p class="hint-line">ยังไม่มีขั้นตอน${work.rules.length ? ` · มีเกณฑ์ ${work.rules.length} ข้อ กด "เพิ่มขั้นตอน" แล้วเกณฑ์ทั้งหมดจะอยู่ในขั้นตอนนั้น` : ' · กลับไปวางเครือข่ายแล้วกด "✅ ใช้ที่เห็นเป็นเฉลย" ระบบจะสร้างให้'}</p>`}</div>
        <div class="dialog-actions tm-steps-actions"><button type="button" id="tsAdd">＋ เพิ่มขั้นตอน</button><button type="button" id="tsAvg">⚖️ เฉลี่ยคะแนนทั้งหมด</button><span class="tm-total" id="tsTotal" aria-live="polite"></span></div>
        <div class="dialog-actions"><button type="button" id="tsCancel">ยกเลิก</button> <button type="button" class="primary-btn" id="tsOk">ตกลง</button></div>`,
        { wide: true, noClose: true },
      );
      const redraw = (change) => () => {
        gather();
        change();
        draw();
      };
      document.querySelectorAll(".tm-step[data-step]").forEach((sec) => {
        const i = Number(sec.dataset.step);
        const swap = (j) => {
          [work.steps[i], work.steps[j]] = [work.steps[j], work.steps[i]];
          work.rules.forEach((x) => (x.step = x.step === i ? j : x.step === j ? i : x.step));
        };
        sec.querySelector("[data-up]").onclick = redraw(() => swap(i - 1));
        sec.querySelector("[data-down]").onclick = redraw(() => swap(i + 1));
        sec.querySelector("[data-del]").onclick = redraw(() => {
          work.steps.splice(i, 1);
          work.rules.forEach((x) => {
            if (!work.steps.length) delete x.step;
            else if (x.step > i || (x.step === i && i > 0)) x.step -= 1;
          });
        });
        sec.querySelectorAll("[data-rule]").forEach((li) => {
          const k = Number(li.dataset.rule);
          li.querySelector("[data-move]").onchange = redraw(() => (work.rules[k].step = Number(li.querySelector("[data-move]").value)));
          li.querySelector("[data-drop]").onclick = redraw(() => {
            work.rules.splice(k, 1);
            labels.splice(k, 1);
          });
        });
      });
      document.querySelectorAll("[data-points], [data-text]").forEach((x) => (x.oninput = total));
      $("#tsAdd").onclick = redraw(() => work.steps.push({ text: "", points: null }));
      $("#tsAvg").onclick = redraw(() => {
        work.steps.forEach((s) => (s.points = null));
        work.rules.forEach((x) => (x.points = null));
      });
      $("#tsCancel").onclick = close;
      $("#tsOk").onclick = () => {
        gather();
        const empty = work.steps.findIndex((s) => !s.text);
        if (empty >= 0) {
          toast(`เขียนคำอธิบายของขั้นตอนที่ ${empty + 1}`);
          return document.querySelectorAll("[data-text]")[empty].focus();
        }
        d.steps = work.steps;
        d.rules = work.rules;
        renderPanel(w);
        close();
      };
      total();
    };
    draw();
  }

  // ---------------------------------------------------------------- advanced
  // Every criterion by hand: kind, parameters, points (blank = shared out) and step.
  function form(w) {
    const d = w.missionDraft;
    const sc = sceneOf(d.scene);
    const targets = () => [
      ["router", "Router"],
      ...meta.types.filter((t) => t.id !== "host" && t.id !== "wifi" && t.id !== "client").map((t) => [`type:${t.id}`, `${t.name} ทุกตัว`]),
      ...[...d.template.nodes, ...(d.answer?.nodes || []), ...w.nodes].filter((n, i, a) => a.findIndex((x) => x.id === n.id) === i).map((n) => [n.id, `เครื่อง: ${n.name}`]),
    ];
    const input = (p, value) => {
      const name = `data-p="${p.key}"`;
      if (p.input === "type") return `<select ${name} title="${esc(p.label)}">${meta.types.map((t) => opt(t.id, t.name, value)).join("")}</select>`;
      if (p.input === "room") return `<select ${name} title="${esc(p.label)}">${opt("", "ทุกห้อง", value)}${sc.rooms.map((r) => opt(r.id, r.fits ? `${r.name} (วางได้ราว ${r.fits} ชิ้น)` : r.name, value)).join("")}</select>`;
      if (p.input === "places") {
        const chosen = String(value || d.places.join(",")).split(",");
        return `<select ${name} multiple size="3" title="${esc(p.label)} (กด Ctrl เพื่อเลือกหลายที่)">${sc.rooms.map((r) => `<option value="${esc(r.id)}" ${chosen.includes(r.id) ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select>`;
      }
      if (p.input === "ipmode") return `<select ${name}>${opt("dhcp", "อัตโนมัติ (DHCP)", value)}${opt("static", "กำหนดเอง (Static)", value)}</select>`;
      if (p.input === "target") return `<select ${name} title="${esc(p.label)}">${targets().map(([v, l]) => opt(v, l, value)).join("")}</select>`;
      if (p.input === "number") return `<input ${name} type="number" min="0" max="250" value="${esc(value ?? "")}" placeholder="${esc(p.label)}" title="${esc(p.label)}">`;
      return `<input ${name} value="${esc(value ?? "")}" placeholder="${esc(p.label)}" title="${esc(p.label)}">`;
    };
    const ruleRow = (r, i) => {
      const k = kindOf(r.kind) || meta.kinds[0];
      const step = d.steps.length ? `<select data-stepsel aria-label="อยู่ในขั้นตอน">${d.steps.map((_, j) => opt(j, `ขั้นตอนที่ ${j + 1}`, Number.isInteger(r.step) && r.step < d.steps.length ? r.step : d.steps.length - 1)).join("")}</select>` : "";
      return `<div class="tm-rule" data-rule="${i}"><select data-kind aria-label="ชนิดเกณฑ์">${meta.kinds.map((x) => opt(x.kind, x.title, k.kind)).join("")}</select><div class="tm-params">${k.params.map((p) => input(p, r.params?.[p.key])).join("") || '<small class="hint-line">ไม่มีค่าที่ต้องกำหนด</small>'}</div><input data-points type="number" min="0" max="100" value="${P.isSet(r.points) ? r.points : ""}" placeholder="อัตโนมัติ" title="คะแนน (เว้นว่าง = ระบบเฉลี่ยให้)"><button type="button" data-drop="${i}" title="ลบเกณฑ์นี้">✕</button><div class="tm-order">${step}<button type="button" draggable="true" data-grip title="ลากเพื่อเรียงเกณฑ์">↕</button><button type="button" data-move="-1" aria-label="เลื่อนขึ้น">↑</button><button type="button" data-move="1" aria-label="เลื่อนลง">↓</button><output data-preview></output></div></div>`;
    };
    showDialog(
      "⚙️ เกณฑ์แบบละเอียด",
      `<div class="tm-form">
        <label>ชื่อภารกิจ</label><input id="tmTitle" value="${esc(d.title)}" maxlength="100" placeholder="เช่น ต่อเครือข่ายห้องประชุม">
        <label>สรุปสั้น ๆ (บนการ์ดภารกิจ)</label><input id="tmSummary" value="${esc(d.summary)}" maxlength="160">
        <label>โจทย์ (เรื่องราวและสิ่งที่ต้องทำ)</label><textarea id="tmStory" maxlength="2000">${esc(d.story)}</textarea>
        <div class="tm-grid2"><div><label>ฉาก</label><select id="tmScene">${meta.scenes.map((s) => opt(s.id, s.name, d.scene)).join("")}</select></div>
        <div class="tm-grid2"><div><label>คะแนนผ่าน</label><input id="tmPass" type="number" min="0" max="100" value="${d.passMark}"></div><div><label>หักต่อคำใบ้</label><input id="tmHint" type="number" min="0" max="30" value="${d.hintPenalty}"></div></div></div>
        <label for="tmClass">รหัสห้องเรียน (เว้นว่างเพื่อเผยแพร่ทุกห้อง)</label><input id="tmClass" list="tmClasses" value="${esc(d.classCode || "")}" maxlength="32" placeholder="เช่น IT-3A"><datalist id="tmClasses">${(meta.classes || []).map((c) => `<option value="${esc(c)}">`).join("")}</datalist>
        <label>อุปกรณ์ที่นักเรียนใช้ได้</label><div class="tm-types">${DEVICE_TYPES.map((t) => `<label><input type="checkbox" data-allow="${t}" ${d.allowed.includes(t) ? "checked" : ""}> ${esc(typeName(t))}</label>`).join("")}</div>
        <label><input type="checkbox" id="tmFaults" ${d.faults ? "checked" : ""} style="width:auto"> สุ่มวางจุดเสียในเครือข่ายเริ่มต้น (ภารกิจแก้ปัญหา: แต่ละคนได้ไม่เหมือนกัน)</label>
        <div class="tm-grid2"><div><label>จำนวนจุดเสีย อย่างน้อย</label><input id="tmFMin" type="number" min="1" max="5" value="${d.faults?.min ?? 2}"></div><div><label>อย่างมาก</label><input id="tmFMax" type="number" min="1" max="5" value="${d.faults?.max ?? 3}"></div></div>
        <div class="tm-types">${meta.faults.map((f) => `<label><input type="checkbox" data-fault="${f.kind}" ${!d.faults?.kinds || d.faults.kinds.includes(f.kind) ? "checked" : ""}> ${esc(f.label)}</label>`).join("")}</div>
        <label>เกณฑ์ตรวจและคะแนน <small>(เว้นคะแนนว่าง = ระบบเฉลี่ยให้)</small> <span class="tm-total" id="tmTotal" aria-live="polite"></span></label>
        <div class="tm-rules" id="tmRules">${d.rules.map(ruleRow).join("")}</div>
        <button type="button" id="tmAddRule">＋ เพิ่มเกณฑ์</button>
        <div class="dialog-actions"><button type="button" id="tmCancel">ยกเลิก</button> <button type="button" class="primary-btn" id="tmOk">ตกลง</button></div>
      </div>`,
      { wide: true, noClose: true },
    );
    const readRule = (row) => {
      const params = {};
      row.querySelectorAll("[data-p]").forEach((x) => {
        if (x.multiple) {
          const list = [...x.selectedOptions].map((o) => o.value);
          if (list.length) params[x.dataset.p] = list.join(",");
        } else if (x.value !== "") params[x.dataset.p] = x.type === "number" ? Number(x.value) : x.value;
      });
      const old = d.rules[Number(row.dataset.rule)] || {};
      const points = row.querySelector("[data-points]").value;
      const stepSel = row.querySelector("[data-stepsel]");
      return { ...(old.id ? { id: old.id } : {}), kind: row.querySelector("[data-kind]").value, params, points: points === "" ? null : Number(points) || 0, ...(stepSel ? { step: Number(stepSel.value) } : {}) };
    };
    const showTotal = () => {
      const t = P.resolve({ steps: d.steps, rules: [...document.querySelectorAll("#tmRules [data-rule]")].map(readRule) }).total;
      $("#tmTotal").textContent = `รวม ${t} คะแนน${t === 100 ? "" : " (ควรรวมได้ 100)"}`;
      $("#tmTotal").classList.toggle("bad", t !== 100);
    };
    // Read the form back into the draft (also before redrawing it).
    const gather = () => {
      d.classCode = $("#tmClass").value.trim();
      d.title = $("#tmTitle").value.trim();
      d.summary = $("#tmSummary").value.trim();
      d.story = $("#tmStory").value.trim();
      d.scene = $("#tmScene").value;
      d.passMark = Number($("#tmPass").value) || 0;
      d.hintPenalty = Number($("#tmHint").value) || 0;
      d.allowed = [...document.querySelectorAll("[data-allow]:checked")].map((x) => x.dataset.allow);
      d.faults = $("#tmFaults").checked
        ? { min: Number($("#tmFMin").value) || 1, max: Number($("#tmFMax").value) || 1, kinds: [...document.querySelectorAll("[data-fault]:checked")].map((x) => x.dataset.fault) }
        : null;
      d.rules = [...document.querySelectorAll("#tmRules [data-rule]")].map(readRule);
    };
    const list = $("#tmRules");
    let previewTimer, revision = 0;
    const preview = () => {
      clearTimeout(previewTimer);
      const serial = ++revision;
      previewTimer = setTimeout(async () => {
        if (!list.isConnected) return;
        const rows = [...list.querySelectorAll("[data-rule]")];
        const rules = rows.map(readRule);
        try {
          const { labels } = await api.previewCriteria({ scene: $("#tmScene").value, nodes: [...d.template.nodes, ...(d.answer?.nodes || []), ...w.nodes], rules });
          if (serial === revision && list.isConnected) rows.forEach((row, i) => (row.querySelector("[data-preview]").textContent = labels[i] || ""));
        } catch {
          if (serial === revision && list.isConnected) rows.forEach((row) => (row.querySelector("[data-preview]").textContent = "โหลดตัวอย่างเกณฑ์ไม่ได้"));
        }
        if (list.isConnected) showTotal();
      }, 120);
    };
    const move = (from, to) => {
      if (from === to || to < 0 || to >= list.children.length) return;
      gather();
      const [rule] = d.rules.splice(from, 1);
      d.rules.splice(to, 0, rule);
      form(w);
      $("#tmRules").children[to]?.querySelector("[data-grip]").focus();
    };
    list.querySelectorAll("[data-rule]").forEach((row, i) => {
      row.querySelector("[data-grip]").ondragstart = (e) => {
        e.dataTransfer.setData("application/x-net-rule", String(i));
        e.dataTransfer.effectAllowed = "move";
      };
      row.ondragover = (e) => { if (e.dataTransfer.types.includes("application/x-net-rule")) e.preventDefault(); };
      row.ondrop = (e) => {
        const position = e.dataTransfer.getData("application/x-net-rule");
        if (position === "") return;
        e.preventDefault();
        move(Number(position), i);
      };
      row.querySelectorAll("[data-move]").forEach((b) => {
        const to = i + Number(b.dataset.move);
        b.disabled = to < 0 || to >= list.children.length;
        b.onclick = () => move(i, to);
      });
    });
    list.addEventListener("input", preview);
    list.addEventListener("change", preview);
    preview();
    const redraw = () => {
      gather();
      form(w);
    };
    document.querySelectorAll("#tmRules [data-kind]").forEach((s) => (s.onchange = () => {
      gather();
      const rule = d.rules[Number(s.closest("[data-rule]").dataset.rule)];
      rule.params = {};
      form(w);
    }));
    document.querySelectorAll("#tmRules [data-drop]").forEach(
      (b) =>
        (b.onclick = () => {
          gather();
          d.rules.splice(Number(b.dataset.drop), 1);
          form(w);
        }),
    );
    $("#tmScene").onchange = redraw; // the room lists follow the scene
    $("#tmAddRule").onclick = () => {
      gather();
      d.rules.push({ kind: "count", params: { type: "pc", min: 1 }, points: null, ...(d.steps.length ? { step: d.steps.length - 1 } : {}) });
      form(w);
    };
    $("#tmCancel").onclick = close;
    $("#tmOk").onclick = () => {
      if (!CLASS_RE.test($("#tmClass").value.trim())) {
        toast("รหัสห้องเรียนใช้ตัวอักษรอังกฤษ ตัวเลข หรือขีดกลาง");
        $("#tmClass").focus();
        return;
      }
      gather();
      const rooms = new Set(sceneOf(d.scene).rooms.map((r) => r.id));
      d.places = d.places.filter((p) => rooms.has(p));
      applyScene(w);
      renderPanel(w);
      close();
    };
    showTotal();
  }

  // ---------------------------------------------------------------- 5. try and save
  // Grade what the Workspace shows now against the draft's criteria.
  async function tryIt(w) {
    const d = w.missionDraft;
    if (!d.rules.length) return toast('ยังไม่มีเกณฑ์ตรวจ — วางเครือข่ายเฉลยแล้วกด "✅ ใช้ที่เห็นเป็นเฉลย"');
    let res;
    try {
      res = await api.tryMission(d, { nodes: w.nodes, links: w.links, scene: w.scene });
    } catch (e) {
      return fail(e);
    }
    const steps = P.resolve(d).steps;
    const item = (r) => `<li class="${r.pass ? "pass" : "fail"}">${r.pass ? "✓" : "✗"} ${esc(r.label)} (${r.points})</li>`;
    const body = steps.length
      ? steps.map((s, i) => `<b>ขั้นตอนที่ ${i + 1}: ${esc(s.text)}</b><ul class="tm-try">${s.rules.map((k) => item(res.results[k])).join("") || "<li>ไม่มีเกณฑ์ตรวจ</li>"}</ul>`).join("")
      : `<ul class="tm-try">${res.results.map(item).join("")}</ul>`;
    showDialog(
      "🧪 ทดลองตรวจ",
      `<p>เครือข่ายที่เห็นได้ <b>${res.score}</b> คะแนน (${res.earned}/${res.total})</p>${body}<p class="hint-line">เฉลยควรได้ 100 คะแนน และจุดเริ่มต้นควรได้น้อย ลองกด "แสดง" ที่จุดเริ่มต้นแล้วทดลองตรวจอีกครั้ง</p>`,
    );
  }

  async function save(w, publish = false) {
    const d = w.missionDraft;
    if (!d.title) return setup(d, w), toast("ตั้งชื่อภารกิจก่อน");
    if (!d.rules.length) return toast('ยังไม่มีเกณฑ์ตรวจ — วางเครือข่ายเฉลยแล้วกด "✅ ใช้ที่เห็นเป็นเฉลย"');
    const body = { ...d };
    delete body.id;
    try {
      const res = d.id ? await api.updateMission(d.id, body) : await api.createMission(body);
      d.id = res.mission.id;
      d.rules = res.mission.rules;
      d.steps = res.mission.steps || [];
      let published = res.mission.published;
      if (publish && !published) published = (await api.publishMission(d.id, true)).mission.published;
      w.dirty = false;
      renderPanel(w);
      toast(published ? `บันทึกแล้ว — นักเรียน${d.classCode ? `ห้อง ${d.classCode}` : "ทุกห้อง"}เห็นภารกิจนี้ใน Mission Control` : "บันทึกเป็นฉบับร่างแล้ว — เผยแพร่ได้ที่ปุ่ม 🚀 หรือ 'จัดการภารกิจ'");
      await refresh();
    } catch (e) {
      fail(e);
    }
  }

  window.TeacherMissions = { open };
})();
