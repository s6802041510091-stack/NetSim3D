// Points of a mission's criteria, shared by the teacher's editor and the backend.
// A teacher writes steps (what to do, in order) and may give each step points;
// a step left blank shares what is left of 100 equally with the other blank
// steps, and inside a step its criteria share the step's points equally
// (a criterion with its own points keeps them). With no steps, the criteria
// themselves share 100 the same way. Totals are whole numbers that add up exactly.
//   Browser: window.MissionPoints      Node: require("../../frontend/js/mission-points.js")
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.MissionPoints = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const TOTAL = 100;
  const isSet = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

  // Split `amount` into `count` whole numbers that differ by at most 1 (the first get the extra).
  function share(amount, count) {
    if (count <= 0) return [];
    const base = Math.floor(amount / count);
    return Array.from({ length: count }, (_, i) => base + (i < amount - base * count ? 1 : 0));
  }

  // Fixed values keep theirs; the blank ones share what is left of `total`.
  function fill(values, total) {
    const fixed = values.reduce((n, v) => n + (isSet(v) ? Math.max(0, Math.round(Number(v))) : 0), 0);
    const blanks = values.filter((v) => !isSet(v)).length;
    const parts = share(Math.max(0, total - fixed), blanks);
    let next = 0;
    return values.map((v) => (isSet(v) ? Math.max(0, Math.round(Number(v))) : parts[next++]));
  }

  // The step a criterion belongs to: its own if valid, else the last step.
  const stepOf = (rule, steps) => (Number.isInteger(rule.step) && rule.step >= 0 && rule.step < steps.length ? rule.step : steps.length - 1);

  // Returns { rules: [...with points], steps: [...with points and rule indexes], total }.
  // Steps without criteria are instructions only and get no points.
  function resolve(mission) {
    const rules = (mission.rules || []).map((r) => ({ ...r }));
    const steps = (mission.steps || []).map((s) => ({ ...s, rules: [] }));
    if (!steps.length) {
      fill(rules.map((r) => r.points), TOTAL).forEach((p, i) => (rules[i].points = p));
      return { rules, steps, total: rules.reduce((n, r) => n + r.points, 0) };
    }
    rules.forEach((r, i) => {
      r.step = stepOf(r, steps);
      steps[r.step].rules.push(i);
    });
    const scored = steps.filter((s) => s.rules.length);
    fill(scored.map((s) => s.points), TOTAL).forEach((p, i) => (scored[i].points = p));
    for (const s of steps) {
      if (!s.rules.length) {
        s.points = 0;
        continue;
      }
      fill(s.rules.map((i) => rules[i].points), s.points).forEach((p, k) => (rules[s.rules[k]].points = p));
      // Criteria with their own points may not add up to the step's: the step shows what they make.
      s.points = s.rules.reduce((n, i) => n + rules[i].points, 0);
    }
    return { rules, steps, total: rules.reduce((n, r) => n + r.points, 0) };
  }

  return { TOTAL, share, fill, resolve, isSet };
});
