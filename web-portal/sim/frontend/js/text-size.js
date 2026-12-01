// Text size (Settings → ขนาดตัวอักษร): small, normal, large or extra large.
// The stylesheets set font sizes in px in many places, so a root font size or
// page zoom would not work (zoom also breaks layouts sized to the screen).
// Instead every px font size in the page's own stylesheets is multiplied by
// the chosen factor; the layout itself stays as it is. Remembered per browser.
(() => {
  const LEVELS = [
    { id: "small", name: "เล็ก", factor: 0.9 },
    { id: "normal", name: "ปกติ", factor: 1 },
    { id: "large", name: "ใหญ่", factor: 1.15 },
    { id: "xlarge", name: "ใหญ่มาก", factor: 1.3 },
  ];
  const key = "netdesktop.textSize";
  const original = new WeakMap(); // rule -> its own px font size (or null)
  const columns = new WeakMap(); // .window-body rule -> its own grid-template-columns
  let current = "normal";

  const rulesOf = (list, out = []) => {
    for (const rule of list) {
      if (rule.style) out.push(rule);
      if (rule.cssRules) rulesOf(rule.cssRules, out);
    }
    return out;
  };

  function scale(factor) {
    for (const sheet of document.styleSheets) {
      let rules;
      try {
        rules = sheet.cssRules; // other sites' stylesheets cannot be read: skipped
      } catch {
        continue;
      }
      for (const rule of rulesOf(rules)) {
        if (!original.has(rule)) {
          const size = rule.style.getPropertyValue("font-size").trim();
          original.set(rule, /^[\d.]+px$/.test(size) ? parseFloat(size) : null);
        }
        const px = original.get(rule);
        if (px != null) rule.style.setProperty("font-size", `${Math.round(px * factor * 100) / 100}px`, rule.style.getPropertyPriority("font-size"));
        // A Workspace's side panels widen with the text, so labels are not cut
        // or broken mid-word; the floor plan between them stays flexible.
        if (rule.selectorText?.includes(".window-body") && rule.style.gridTemplateColumns) {
          if (!columns.has(rule)) columns.set(rule, rule.style.gridTemplateColumns);
          rule.style.gridTemplateColumns = columns.get(rule).replace(/([\d.]+)px/g, (_, n) => `${Math.round(n * factor)}px`);
        }
      }
    }
  }

  function set(id) {
    const level = LEVELS.find((l) => l.id === id) || LEVELS[1];
    current = level.id;
    scale(level.factor);
    document.documentElement.style.setProperty("--text-scale", level.factor);
    document.documentElement.dataset.textSize = level.id;
    document.querySelectorAll("[data-text-size-select]").forEach((select) => (select.value = current));
    try {
      localStorage.setItem(key, current);
    } catch {
      /* Still applies to this page. */
    }
    window.dispatchEvent(new CustomEvent("textsizechange", { detail: level }));
  }

  document.querySelectorAll("[data-text-size-select]").forEach((select) => {
    LEVELS.forEach(({ id, name }) => select.add(new Option(name, id)));
    select.onchange = () => set(select.value);
  });
  try {
    current = localStorage.getItem(key) || current;
  } catch {
    /* Normal size. */
  }
  set(current);
  window.NetTextSize = { levels: LEVELS, get: () => current, factor: () => (LEVELS.find((l) => l.id === current) || LEVELS[1]).factor, set };
})();
