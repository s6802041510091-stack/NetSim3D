'use strict';
const path = require('path');
const crypto = require('crypto');
const express = require('express');
const engine = require('./engine/network');
const missions = require('./content/missions');
const rules = require('./content/rules');
const answerKey = require('./content/answer-key');
const faultKinds = require('./content/faults');
// Floor plans, shared with the frontend so both agree on where each room is.
const scenes = require('../../frontend/js/scenes.js');
const lessons = require('./content/lessons');
const { QUIZZES, SURVEY, publicQuiz } = require('./content/quizzes');
const stats = require('./stats');

const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend');
const COOKIE = 'cainet_session';
const SESSION_DAYS = 7;
const MAX_WORKSPACES = 100;
const STUDENT_ID_RE = /^[A-Za-z0-9._-]{1,20}$/;

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
// Wraps a handler so thrown errors (sync or async) reach the error middleware.
const h = (fn) => (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return decodeURIComponent(v.join('='));
  }
  return null;
}

function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

function medalFor(score) {
  return score >= 90 ? 'gold' : score >= 75 ? 'silver' : 'bronze';
}

// The first release's formula (failed checks and hints, 40–100). Missions now
// score by the points of the criteria passed (content/missions.js score()).
function missionScore(failedChecks, hints) {
  return Math.max(40, 100 - Math.min(40, failedChecks * 10) - Math.min(30, hints * 5));
}

function workspaceInput(body) {
  const ws = body && typeof body.workspace === 'object' && body.workspace ? body.workspace : null;
  if (!ws) fail(400, 'ต้องส่งข้อมูล workspace มาด้วย');
  return ws;
}

async function createApp(db, options = {}) {
  const teacherPassword = options.teacherPassword || process.env.TEACHER_PASSWORD || 'teacher1234';
  const app = express();
  app.disable('x-powered-by');
  // Render and similar hosts sit behind a proxy that terminates HTTPS.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  // Reserved teacher account.
  await db.run("INSERT OR IGNORE INTO users (student_id, name, role) VALUES ('teacher', 'ครูผู้สอน', 'teacher')");

  // Teachers' missions live in the database; the missions module keeps a copy.
  const customOut = (r) => ({ ...JSON.parse(r.data), id: `t${r.id}`, published: !!r.published, createdAt: r.created_at, updatedAt: r.updated_at });
  const reloadCustom = async () => missions.setCustom((await db.all('SELECT * FROM custom_missions ORDER BY id')).map(customOut));
  await reloadCustom();

  const classCode = (value) => {
    const code = String(value ?? '').trim().toUpperCase();
    if (code && !/^[A-Z0-9-]{1,32}$/.test(code)) fail(400, 'รหัสห้องเรียนใช้ตัวอักษรอังกฤษ ตัวเลข หรือขีดกลางได้สูงสุด 32 ตัว');
    return code;
  };
  const visibleMissions = (req) => missions.MISSIONS.filter((m) => !m.classCode || req.user.role === 'teacher' || m.classCode === req.user.classCode);
  const visibleMission = (req, id) => visibleMissions(req).find((m) => m.id === id);
  // ----- Session handling -----
  const startSession = async (req, res, userId, code = "") => {
    const token = crypto.randomBytes(32).toString('hex');
    await db.run(`INSERT INTO sessions (token, user_id, expires_at, class_code) VALUES (?, ?, datetime('now', '+${SESSION_DAYS} days'), ?)`, token, userId, code);
    await db.run("UPDATE users SET last_login = datetime('now') WHERE id = ?", userId);
    const secure = req.secure ? '; Secure' : '';
    res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`);
  };

  // Only API calls need the session (static files would otherwise cost a database query each).
  app.use('/api', h(async (req, _res, next) => {
    const token = readCookie(req, COOKIE);
    req.user = token
      ? (await db.get(`SELECT u.id, u.student_id AS studentId, u.name, u.role, s.class_code AS classCode FROM sessions s JOIN users u ON u.id = s.user_id
                       WHERE s.token = ? AND s.expires_at > datetime('now')`, token)) || null
      : null;
    req.token = token;
    next();
  }));
  const auth = (req, _res, next) => (req.user ? next() : next(new HttpError(401, 'กรุณาเข้าสู่ระบบก่อน')));
  const teacherOnly = (req, _res, next) => (req.user?.role === 'teacher' ? next() : next(new HttpError(403, 'สำหรับครูผู้สอนเท่านั้น')));

  // ----- Auth -----
  app.post('/api/auth/student', h(async (req, res) => {
    const studentId = String(req.body?.studentId || '').trim();
    const name = String(req.body?.name || '').trim().replace(/\s+/g, ' ');
    if (!STUDENT_ID_RE.test(studentId)) fail(400, 'รหัสนักเรียนต้องเป็นตัวอักษรอังกฤษหรือตัวเลข 1–20 ตัว');
    if (studentId.toLowerCase() === 'teacher') fail(400, 'รหัสนี้สงวนไว้สำหรับครู');
    if (name.length < 2 || name.length > 80) fail(400, 'กรุณากรอกชื่อ-นามสกุล (2–80 ตัวอักษร)');
    const code = classCode(req.body?.classCode);
    let user = await db.get('SELECT id, role FROM users WHERE student_id = ?', studentId);
    if (user) await db.run('UPDATE users SET name = ? WHERE id = ?', name, user.id);
    else user = { id: (await db.run('INSERT INTO users (student_id, name) VALUES (?, ?)', studentId, name)).lastInsertRowid };
    await startSession(req, res, user.id, code);
    res.json({ user: { id: Number(user.id), studentId, name, role: 'student', classCode: code } });
  }));

  // Slow down password guessing: after LOGIN_MAX_FAILS wrong passwords from one address, wait LOGIN_LOCK_MS.
  const LOGIN_MAX_FAILS = 10;
  const LOGIN_LOCK_MS = 15 * 60 * 1000;
  const loginFails = new Map(); // ip -> { count, until }
  app.post('/api/auth/teacher', h(async (req, res) => {
    const now = Date.now();
    const entry = loginFails.get(req.ip);
    if (entry && entry.until > now) fail(429, `ใส่รหัสผ่านผิดหลายครั้งเกินไป กรุณารอ ${Math.ceil((entry.until - now) / 60000)} นาทีแล้วลองใหม่`);
    if (!safeEqual(req.body?.password || '', teacherPassword)) {
      const lockExpired = entry && entry.until && entry.until <= now;
      const count = (entry && !lockExpired ? entry.count : 0) + 1;
      loginFails.set(req.ip, { count, until: count >= LOGIN_MAX_FAILS ? now + LOGIN_LOCK_MS : 0 });
      if (loginFails.size > 10000) loginFails.clear();
      fail(401, 'รหัสผ่านไม่ถูกต้อง');
    }
    loginFails.delete(req.ip);
    const t = await db.get("SELECT id, student_id AS studentId, name, role FROM users WHERE student_id = 'teacher'");
    await startSession(req, res, t.id);
    res.json({ user: t });
  }));

  app.post('/api/auth/logout', h(async (req, res) => {
    if (req.token) await db.run('DELETE FROM sessions WHERE token = ?', req.token);
    res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
    res.json({ ok: true });
  }));

  app.get('/api/me', (req, res) => res.json({ user: req.user }));

  // ----- Workspaces -----
  const ownWorkspace = async (req) => {
    const row = await db.get('SELECT * FROM workspaces WHERE id = ? AND user_id = ?', Number(req.params.id), req.user.id);
    if (!row) fail(404, 'ไม่พบ Workspace นี้');
    return row;
  };
  const wsOut = (r, withData = true) => ({
    id: r.id, name: r.name, missionId: r.mission_id, createdAt: r.created_at, updatedAt: r.updated_at,
    ...(withData ? { data: JSON.parse(r.data) } : {}),
  });
  const cleanData = (d) => {
    if (!d || typeof d !== 'object' || !Array.isArray(d.nodes)) fail(400, 'รูปแบบ Workspace ไม่ถูกต้อง');
    const keep = { nodes: d.nodes, links: Array.isArray(d.links) ? d.links : [], notes: Array.isArray(d.notes) ? d.notes : [], strokes: Array.isArray(d.strokes) ? d.strokes : [] };
    if (d.missionAttemptId) keep.missionAttemptId = Number(d.missionAttemptId) || null;
    // The floor plan: only names the scenes file knows.
    // A removed scene's work opens on the scene that replaced it (scenes.js RENAMED).
    if (typeof d.scene === 'string' && (scenes.get(d.scene).id === d.scene || scenes.RENAMED[d.scene])) keep.scene = scenes.get(d.scene).id;
    const json = JSON.stringify(keep);
    if (json.length > 1_000_000) fail(413, 'Workspace ใหญ่เกินไป');
    return json;
  };

  app.get('/api/workspaces', auth, h(async (req, res) => {
    const rows = await db.all('SELECT id, name, mission_id, created_at, updated_at FROM workspaces WHERE user_id = ? ORDER BY updated_at DESC', req.user.id);
    res.json({ workspaces: rows.map((r) => wsOut(r, false)) });
  }));
  app.post('/api/workspaces', auth, h(async (req, res) => {
    const count = (await db.get('SELECT COUNT(*) AS n FROM workspaces WHERE user_id = ?', req.user.id)).n;
    if (count >= MAX_WORKSPACES) fail(400, `บันทึกได้สูงสุด ${MAX_WORKSPACES} Workspace กรุณาลบงานเก่าก่อน`);
    const name = String(req.body?.name || 'Workspace').trim().slice(0, 80) || 'Workspace';
    const missionId = req.body?.missionId && visibleMission(req, req.body.missionId) ? req.body.missionId : null;
    const info = await db.run('INSERT INTO workspaces (user_id, name, data, mission_id) VALUES (?, ?, ?, ?)', req.user.id, name, cleanData(req.body?.data), missionId);
    res.status(201).json({ workspace: wsOut(await db.get('SELECT * FROM workspaces WHERE id = ?', info.lastInsertRowid)) });
  }));
  app.get('/api/workspaces/:id', auth, h(async (req, res) => res.json({ workspace: wsOut(await ownWorkspace(req)) })));
  app.put('/api/workspaces/:id', auth, h(async (req, res) => {
    const row = await ownWorkspace(req);
    const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 80) || row.name : row.name;
    const data = req.body?.data !== undefined ? cleanData(req.body.data) : row.data;
    await db.run("UPDATE workspaces SET name = ?, data = ?, updated_at = datetime('now') WHERE id = ?", name, data, row.id);
    res.json({ workspace: wsOut(await db.get('SELECT * FROM workspaces WHERE id = ?', row.id)) });
  }));
  app.delete('/api/workspaces/:id', auth, h(async (req, res) => {
    await db.run('DELETE FROM workspaces WHERE id = ?', (await ownWorkspace(req)).id);
    res.json({ ok: true });
  }));

  // ----- Network engine -----
  app.post('/api/engine/analyze', auth, h((req, res) => res.json(engine.analyze(workspaceInput(req.body)))));
  app.post('/api/engine/ping', auth, h((req, res) => {
    const { from, to, count } = req.body || {};
    if (!from || !to) fail(400, 'ต้องระบุเครื่องต้นทาง (from) และปลายทาง (to)');
    res.json(engine.ping(workspaceInput(req.body), String(from), String(to), count));
  }));
  app.post('/api/engine/traceroute', auth, h((req, res) => {
    const { from, to } = req.body || {};
    if (!from || !to) fail(400, 'ต้องระบุเครื่องต้นทาง (from) และปลายทาง (to)');
    res.json(engine.traceroute(workspaceInput(req.body), String(from), String(to)));
  }));
  app.post('/api/engine/exec', auth, h((req, res) => {
    const { device, command } = req.body || {};
    if (!device) fail(400, 'ต้องระบุเครื่องที่ใช้รันคำสั่ง (device)');
    res.json(engine.exec(workspaceInput(req.body), String(device), String(command || '').slice(0, 200)));
  }));

  // ----- CAI Assistant (rule-based, 3 hint levels) -----
  const ownAttempt = async (userId, attemptId, missionId) => {
    if (!attemptId) return null;
    const a = await db.get('SELECT * FROM mission_attempts WHERE id = ? AND user_id = ?', Number(attemptId), userId);
    if (!a || (missionId && a.mission_id !== missionId)) fail(404, 'ไม่พบการทำภารกิจนี้');
    return a;
  };
  app.post('/api/assistant/hint', auth, h(async (req, res) => {
    const ws = workspaceInput(req.body);
    const level = Math.min(Math.max(parseInt(req.body.level, 10) || 1, 1), 3);
    const analysis = engine.analyze(ws);
    const attempt = await ownAttempt(req.user.id, req.body.attemptId);
    let target = analysis.issues[0];
    let text;
    if (target) {
      text = target.hints[level - 1];
    } else if (attempt && !attempt.passed) {
      // Network is clean but the mission is not done: point at the first unmet mission condition.
      const m = visibleMission(req, attempt.mission_id);
      const unmet = missions.runChecks(m, ws).results.find((r) => !r.pass);
      if (unmet) {
        target = { code: 'MISSION', deviceIds: [] };
        text = ['เครือข่ายยังไม่มีข้อผิดพลาด แต่ภารกิจยังไม่ครบ', `เงื่อนไขที่ยังไม่ผ่าน: ${unmet.label}`, `ทำให้ครบเงื่อนไข "${unmet.label}" แล้วกด "ตรวจภารกิจ" อีกครั้ง`][level - 1];
      }
    }
    if (attempt && target && !attempt.passed) await db.run('UPDATE mission_attempts SET hints = hints + 1 WHERE id = ?', attempt.id);
    res.json({
      level,
      hasProblem: !!target,
      text: text || 'เยี่ยมมาก! ไม่พบปัญหาในเครือข่ายนี้ ลองใช้ Network Utility หรือ Terminal ทดสอบ ping ดูได้เลย',
      code: target?.code || null,
      highlight: level >= 2 && target ? target.deviceIds : [],
      remaining: analysis.issues.length,
    });
  }));

  // ----- Missions -----
  const progressFor = async (userId) => {
    const rows = await db.all(`SELECT mission_id, COUNT(*) AS attempts, MAX(passed) AS passed, MAX(score) AS best
                               FROM mission_attempts WHERE user_id = ? GROUP BY mission_id`, userId);
    return new Map(rows.map((r) => [r.mission_id, r]));
  };
  // Missions open in order: mission N needs mission N−1 passed.
  const previousMission = (m) => missions.MISSIONS.find((x) => x.order === m.order - 1);
  const isUnlocked = (m, prog) => {
    if (!m.builtIn) return true;
    const prev = previousMission(m);
    return !prev || !!prog.get(prev.id)?.passed;
  };
  const lessonsRead = async (userId) => new Set((await db.all('SELECT lesson_id FROM lesson_reads WHERE user_id = ?', userId)).map((r) => r.lesson_id));

  app.get('/api/missions', auth, h(async (req, res) => {
    const prog = await progressFor(req.user.id);
    const read = await lessonsRead(req.user.id);
    res.json({
      missions: visibleMissions(req).map((m) => {
        const p = prog.get(m.id);
        const lesson = lessons.forMission(m.id);
        return {
          ...missions.publicMission(m), attempts: p?.attempts || 0, passed: !!p?.passed, bestScore: p?.best ?? null, medal: p?.best != null ? medalFor(p.best) : null,
          unlocked: isUnlocked(m, prog), requires: previousMission(m)?.id || null,
          lesson: lesson ? { ...lessons.summary(lesson), read: read.has(lesson.id) } : null,
        };
      }),
    });
  }));
  app.post('/api/missions/:id/start', auth, h(async (req, res) => {
    const m = visibleMission(req, req.params.id) || fail(404, 'ไม่พบภารกิจนี้');
    if (!isUnlocked(m, await progressFor(req.user.id))) fail(403, `ต้องผ่านภารกิจที่ ${m.order - 1} ก่อน จึงจะเริ่มภารกิจนี้ได้`);
    // Troubleshooting missions plant their faults afresh for every attempt.
    const { workspace, faults } = missions.startWorkspace(m, crypto.randomInt(2 ** 31));
    const attemptId = (await db.run('INSERT INTO mission_attempts (user_id, mission_id, faults) VALUES (?, ?, ?)', req.user.id, m.id, JSON.stringify(faults))).lastInsertRowid;
    res.status(201).json({ attemptId, mission: missions.publicMission(m), template: workspace });
  }));
  app.post('/api/missions/:id/check', auth, h(async (req, res) => {
    const m = visibleMission(req, req.params.id) || fail(404, 'ไม่พบภารกิจนี้');
    const attempt = (await ownAttempt(req.user.id, req.body?.attemptId, m.id)) || fail(400, 'ต้องเริ่มภารกิจก่อน (attemptId)');
    const result = missions.runChecks(m, workspaceInput(req.body));
    let { score, passed } = attempt;
    const mistakes = JSON.parse(attempt.mistakes);
    if (!attempt.finished_at) {
      for (const r of result.results) if (!r.pass) mistakes[r.id] = (mistakes[r.id] || 0) + 1;
      for (const i of result.analysis.issues) mistakes['issue:' + i.code] = (mistakes['issue:' + i.code] || 0) + 1;
      // Everything right: the mission is done, with the full points less the hints used.
      if (result.passed) {
        score = missions.score(m, result.earned, result.total, attempt.hints);
        passed = score >= m.passMark ? 1 : 0;
        await db.run("UPDATE mission_attempts SET checks = checks + 1, passed = ?, score = ?, finished_at = datetime('now'), mistakes = ? WHERE id = ?", passed, score, JSON.stringify(mistakes), attempt.id);
      } else {
        await db.run('UPDATE mission_attempts SET checks = checks + 1, mistakes = ? WHERE id = ?', JSON.stringify(mistakes), attempt.id);
      }
    }
    const fresh = await db.get('SELECT checks, hints, started_at, finished_at FROM mission_attempts WHERE id = ?', attempt.id);
    res.json({
      passed: fresh.finished_at ? !!passed : result.passed, results: result.results, earned: result.earned, total: result.total,
      issues: result.analysis.issues.map((i) => ({ code: i.code, severity: i.severity, message: i.message, deviceIds: i.deviceIds })),
      finished: !!fresh.finished_at, score: fresh.finished_at ? score : null, medal: fresh.finished_at && passed ? medalFor(score) : null,
      passMark: m.passMark, checks: fresh.checks, hints: fresh.hints, quiz: m.quiz,
    });
  }));
  // Hand the mission in as it is: the points of the criteria passed, less the hints.
  app.post('/api/missions/:id/submit', auth, h(async (req, res) => {
    const m = visibleMission(req, req.params.id) || fail(404, 'ไม่พบภารกิจนี้');
    const attempt = (await ownAttempt(req.user.id, req.body?.attemptId, m.id)) || fail(400, 'ต้องเริ่มภารกิจก่อน (attemptId)');
    if (attempt.finished_at) fail(409, 'ส่งภารกิจนี้ไปแล้ว เริ่มภารกิจใหม่เพื่อทำอีกครั้ง');
    const result = missions.runChecks(m, workspaceInput(req.body));
    const score = missions.score(m, result.earned, result.total, attempt.hints);
    const passed = score >= m.passMark ? 1 : 0;
    const mistakes = JSON.parse(attempt.mistakes);
    for (const r of result.results) if (!r.pass) mistakes[r.id] = (mistakes[r.id] || 0) + 1;
    await db.run("UPDATE mission_attempts SET passed = ?, score = ?, finished_at = datetime('now'), mistakes = ? WHERE id = ?", passed, score, JSON.stringify(mistakes), attempt.id);
    res.json({
      passed: !!passed, score, medal: passed ? medalFor(score) : null, passMark: m.passMark,
      results: result.results, earned: result.earned, total: result.total, hints: attempt.hints, quiz: m.quiz,
    });
  }));

  // ----- Lessons -----
  app.get('/api/lessons', auth, h(async (req, res) => {
    const read = await lessonsRead(req.user.id);
    res.json({ lessons: lessons.LESSONS.map((l) => ({ ...lessons.summary(l), read: read.has(l.id) })) });
  }));
  app.get('/api/lessons/:id', auth, h(async (req, res) => {
    const l = lessons.byId(req.params.id) || fail(404, 'ไม่พบบทเรียนนี้');
    res.json({ lesson: l, read: (await lessonsRead(req.user.id)).has(l.id) });
  }));
  app.post('/api/lessons/:id/read', auth, h(async (req, res) => {
    const l = lessons.byId(req.params.id) || fail(404, 'ไม่พบบทเรียนนี้');
    await db.run('INSERT OR IGNORE INTO lesson_reads (user_id, lesson_id) VALUES (?, ?)', req.user.id, l.id);
    res.json({ ok: true });
  }));

  // ----- Quizzes -----
  app.get('/api/quizzes/:id', auth, h(async (req, res) => {
    const quiz = QUIZZES[req.params.id] || fail(404, 'ไม่พบแบบทดสอบนี้');
    const last = await db.get('SELECT score, total, created_at FROM quiz_results WHERE user_id = ? AND quiz_id = ? ORDER BY id DESC LIMIT 1', req.user.id, quiz.id);
    res.json({ quiz: publicQuiz(quiz), lastResult: last || null });
  }));
  app.post('/api/quizzes/:id/submit', auth, h(async (req, res) => {
    const quiz = QUIZZES[req.params.id] || fail(404, 'ไม่พบแบบทดสอบนี้');
    const answers = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : fail(400, 'ต้องส่งคำตอบ (answers)');
    const results = quiz.questions.map((q) => {
      const chosen = Number.isInteger(answers[q.id]) ? answers[q.id] : null;
      return { id: q.id, chosen, correct: chosen === q.answer, answer: q.answer, explain: q.explain };
    });
    const score = results.filter((r) => r.correct).length;
    const seconds = Number.isFinite(req.body.seconds) ? Math.max(0, Math.round(req.body.seconds)) : null;
    await db.run('INSERT INTO quiz_results (user_id, quiz_id, score, total, answers, seconds) VALUES (?, ?, ?, ?, ?, ?)',
      req.user.id, quiz.id, score, results.length, JSON.stringify(results.map((r) => [r.id, r.chosen])), seconds);
    res.json({ score, total: results.length, percent: Math.round((score / results.length) * 100), results });
  }));

  // ----- Survey -----
  app.get('/api/survey', auth, h(async (req, res) => {
    const done = !!(await db.get('SELECT 1 FROM survey_responses WHERE user_id = ?', req.user.id));
    res.json({ survey: SURVEY, done });
  }));
  app.post('/api/survey', auth, h(async (req, res) => {
    const answers = Array.isArray(req.body?.answers) ? req.body.answers : fail(400, 'ต้องส่งคำตอบ (answers)');
    if (answers.length !== SURVEY.items.length || !answers.every((a) => Number.isInteger(a) && a >= 1 && a <= 5)) fail(400, 'กรุณาตอบให้ครบทุกข้อ (1–5)');
    const comment = String(req.body.comment || '').trim().slice(0, 1000);
    await db.run(`INSERT INTO survey_responses (user_id, answers, comment) VALUES (?, ?, ?)
                  ON CONFLICT(user_id) DO UPDATE SET answers = excluded.answers, comment = excluded.comment, created_at = datetime('now')`,
    req.user.id, JSON.stringify(answers), comment);
    res.json({ ok: true });
  }));

  // ----- Learner progress (for the desktop) -----
  app.get('/api/progress', auth, h(async (req, res) => {
    const done = async (id) => !!(await db.get('SELECT 1 FROM quiz_results WHERE user_id = ? AND quiz_id = ?', req.user.id, id));
    const prog = await progressFor(req.user.id);
    res.json({
      pretest: await done('pretest'), posttest: await done('posttest'),
      survey: !!(await db.get('SELECT 1 FROM survey_responses WHERE user_id = ?', req.user.id)),
      missionsPassed: visibleMissions(req).filter((m) => prog.get(m.id)?.passed).length,
      missionsTotal: visibleMissions(req).length,
      lessonsRead: (await lessonsRead(req.user.id)).size,
      lessonsTotal: lessons.LESSONS.length,
    });
  }));

  // ----- Teacher -----
  app.get('/api/teacher/summary', auth, teacherOnly, h(async (req, res) => res.json(await stats.summary(db))));
  app.get('/api/teacher/export.csv', auth, teacherOnly, h(async (req, res) => {
    const body = await stats.csv(db);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cai-net-results.csv"');
    res.send('﻿' + body);
  }));
  app.delete('/api/teacher/students/:id', auth, teacherOnly, h(async (req, res) => {
    const id = Number(req.params.id);
    const student = await db.get("SELECT id FROM users WHERE id = ? AND role = 'student'", id);
    if (!student) fail(404, 'ไม่พบนักเรียนคนนี้');
    // Delete related rows explicitly: foreign-key cascades are not guaranteed on every libSQL connection.
    for (const table of ['sessions', 'workspaces', 'mission_attempts', 'quiz_results', 'survey_responses', 'lesson_reads']) {
      await db.run(`DELETE FROM ${table} WHERE user_id = ?`, id);
    }
    await db.run('DELETE FROM users WHERE id = ?', id);
    res.json({ ok: true });
  }));

  // ----- Teacher: missions -----
  const cleanMission = (b) => {
    const title = String(b?.title || '').trim().slice(0, 100) || fail(400, 'ต้องมีชื่อภารกิจ');
    const ruleList = (Array.isArray(b?.rules) ? b.rules : []).slice(0, 30).map(rules.cleanRule).filter(Boolean);
    if (!ruleList.length) fail(400, 'ต้องมีเกณฑ์ตรวจอย่างน้อย 1 ข้อ');
    const ids = new Set();
    for (const r of ruleList) { while (ids.has(r.id)) r.id += 'x'; ids.add(r.id); }
    const template = b?.template && Array.isArray(b.template.nodes) ? { nodes: b.template.nodes.slice(0, 200), links: Array.isArray(b.template.links) ? b.template.links.slice(0, 500) : [] } : { nodes: [], links: [] };
    const scene = scenes.get(b?.scene).id;
    const num = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
    let faults = null;
    if (b?.faults && Number(b.faults.max) > 0) {
      const kinds = (Array.isArray(b.faults.kinds) ? b.faults.kinds : []).filter((k) => faultKinds.FAULTS[k]);
      const max = num(b.faults.max, 1, 5, 2);
      faults = { min: num(b.faults.min, 1, max, 1), max, ...(kinds.length ? { kinds } : {}) };
    }
    // Places: rooms (or whole buildings) of the scene where the mission happens.
    const sc = scenes.get(scene);
    const placeIds = new Set([...sc.areas.filter((a) => !a.decor).map((a) => a.id), ...(sc.buildings || []).filter((x) => !x.decor).map((x) => x.id)]);
    const places = [...new Set((Array.isArray(b?.places) ? b.places : []).map(String))].filter((id) => placeIds.has(id)).slice(0, 20);
    // The teacher's own steps; blank points are shared out (frontend/js/mission-points.js).
    const steps = (Array.isArray(b?.steps) ? b.steps : []).slice(0, 15).map((s) => {
      const p = Math.round(Number(s?.points));
      return { text: String(s?.text || '').trim().slice(0, 300), points: s?.points === null || s?.points === undefined || s?.points === '' || !Number.isFinite(p) ? null : Math.min(100, Math.max(0, p)) };
    });
    ruleList.forEach((r) => { if (r.step !== undefined && r.step >= steps.length) delete r.step; });
    const answer = b?.answer && Array.isArray(b.answer.nodes) ? { nodes: b.answer.nodes.slice(0, 200), links: Array.isArray(b.answer.links) ? b.answer.links.slice(0, 500) : [] } : null;
    const data = {
      title, summary: String(b?.summary || '').trim().slice(0, 160), story: String(b?.story || '').trim().slice(0, 2000),
      scene, allowed: (Array.isArray(b?.allowed) ? b.allowed : []).filter((t) => engine.DEVICE_TYPES.includes(t)),
      template, rules: ruleList, faults, classCode: classCode(b?.classCode), places, steps, answer,
      passMark: num(b?.passMark, 0, 100, missions.PASS_MARK), hintPenalty: num(b?.hintPenalty, 0, 30, missions.HINT_PENALTY),
    };
    const json = JSON.stringify(data);
    if (json.length > 1_000_000) fail(413, 'ภารกิจใหญ่เกินไป');
    return json;
  };
  const customRow = async (req) => (await db.get('SELECT * FROM custom_missions WHERE id = ?', Number(String(req.params.id).replace(/^t/, '')))) || fail(404, 'ไม่พบภารกิจนี้');
  // Everything the mission editor needs: the teacher's missions, the built-in ones
  // (to copy from), and the lists of criteria, faults and scenes to choose from.
  app.get('/api/teacher/missions', auth, teacherOnly, h(async (req, res) => {
    const own = (await db.all('SELECT * FROM custom_missions ORDER BY id')).map(customOut);
    res.json({
      missions: own.map((m) => ({ ...m, ruleLabels: m.rules.map((r) => rules.label(r, m)) })),
      builtIn: missions.BUILT_IN.map((m) => ({ ...structuredClone(m), ruleLabels: m.rules.map((r) => rules.label(r, m)) })),
      kinds: rules.catalog(), faults: faultKinds.catalog(),
      // On the college scene a criterion can name a whole building as well as a room.
      // Decor rooms and buildings are left out: devices cannot go there.
      scenes: scenes.SCENES.map((s) => ({ id: s.id, name: s.name, rooms: [...s.areas.filter((a) => !a.decor).map((a) => ({ id: a.id, name: a.name, fits: Math.max(1, Math.floor((a.w - 10) / 120)) * Math.max(1, Math.floor((a.h - 10) / 98)) })), ...(s.buildings || []).filter((b) => !b.decor).map((b) => ({ id: b.id, name: `ทั้ง${b.name}` }))] })),
      types: Object.entries(rules.TYPE).map(([id, name]) => ({ id, name })),
      // Class codes in use, offered when the teacher picks who gets a mission.
      classes: [...new Set([...(await db.all("SELECT DISTINCT class_code AS c FROM sessions WHERE class_code != ''")).map((r) => r.c), ...own.map((m) => m.classCode).filter(Boolean)])].sort(),
    });
  }));
  app.post('/api/teacher/criteria-preview', auth, teacherOnly, (req, res) => {
    const draft = req.body || {};
    const mission = { scene: scenes.get(draft.scene).id, template: { nodes: Array.isArray(draft.nodes) ? draft.nodes.slice(0, 200) : [] } };
    const labels = (Array.isArray(draft.rules) ? draft.rules : []).slice(0, 30).map((r, i) => {
      const rule = rules.cleanRule(r, i);
      return rule ? rules.label(rule, mission) : '';
    });
    res.json({ labels });
  });
  app.post('/api/teacher/missions', auth, teacherOnly, h(async (req, res) => {
    const info = await db.run('INSERT INTO custom_missions (data) VALUES (?)', cleanMission(req.body));
    await reloadCustom();
    res.status(201).json({ mission: customOut(await db.get('SELECT * FROM custom_missions WHERE id = ?', info.lastInsertRowid)) });
  }));
  app.put('/api/teacher/missions/:id', auth, teacherOnly, h(async (req, res) => {
    const row = await customRow(req);
    await db.run("UPDATE custom_missions SET data = ?, updated_at = datetime('now') WHERE id = ?", cleanMission(req.body), row.id);
    await reloadCustom();
    res.json({ mission: customOut(await db.get('SELECT * FROM custom_missions WHERE id = ?', row.id)) });
  }));
  app.post('/api/teacher/missions/:id/publish', auth, teacherOnly, h(async (req, res) => {
    const row = await customRow(req);
    await db.run("UPDATE custom_missions SET published = ?, updated_at = datetime('now') WHERE id = ?", req.body?.published ? 1 : 0, row.id);
    await reloadCustom();
    res.json({ mission: customOut(await db.get('SELECT * FROM custom_missions WHERE id = ?', row.id)) });
  }));
  app.delete('/api/teacher/missions/:id', auth, teacherOnly, h(async (req, res) => {
    const row = await customRow(req);
    await db.run('DELETE FROM custom_missions WHERE id = ?', row.id);
    await reloadCustom();
    res.json({ ok: true });
  }));
  // The teacher's finished network becomes the answer key: criteria grouped into
  // suggested steps, each one checked to pass on that network (content/answer-key.js).
  app.post('/api/teacher/missions/from-answer', auth, teacherOnly, h(async (req, res) => {
    const b = req.body || {};
    const scene = scenes.get(b.scene).id;
    const ws = (v) => ({ nodes: Array.isArray(v?.nodes) ? v.nodes.slice(0, 200) : [], links: Array.isArray(v?.links) ? v.links.slice(0, 500) : [] });
    const key = answerKey.fromAnswer({ scene, places: Array.isArray(b.places) ? b.places.slice(0, 20).map(String) : [], start: ws(b.start), answer: ws(b.answer) });
    const m = { scene, template: ws(b.start) };
    res.json({ steps: key.steps, rules: key.rules.map((r) => ({ ...r, label: rules.label(r, m) })) });
  }));
  // Try a mission's criteria on a Workspace (the editor's "ทดลองตรวจ").
  app.post('/api/teacher/missions/try', auth, teacherOnly, h(async (req, res) => {
    const m = missions.withPoints(JSON.parse(cleanMission(req.body?.mission)));
    const result = missions.runChecks(m, workspaceInput(req.body));
    res.json({ passed: result.passed, results: result.results, earned: result.earned, total: result.total, score: missions.score(m, result.earned, result.total, 0) });
  }));

  // ----- Errors & static files -----
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'ไม่พบ API นี้')));
  app.use(express.static(FRONTEND_DIR));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    const status = err.status || (err.type === 'entity.parse.failed' ? 400 : err.type === 'entity.too.large' ? 413 : 500);
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'เกิดข้อผิดพลาดในเซิร์ฟเวอร์' : err.message || 'คำขอไม่ถูกต้อง' });
  });
  return app;
}

module.exports = { createApp, missionScore, medalFor };
