// Compact fade and slide when a workspace is minimized or restored.
// Public API: WindowMotion.minimize(el, targetRect, done), WindowMotion.restore(el, fromRect, done),
// WindowMotion.cancel(el). Uses the Web Animations API; skipped when the user prefers reduced motion.
(() => {
  const DURATION = 170;
  const EASING = "cubic-bezier(0.32, 0, 0.18, 1)";
  const running = new WeakMap(); // element → Animation

  const reduceMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function framesFor(el, target) {
    const box = el.getBoundingClientRect();
    const dx = clamp(target.left + target.width / 2 - box.left - box.width / 2, -36, 36);
    const dy = clamp(target.top + target.height / 2 - box.top - box.height / 2, -28, 28);
    return [
      { transform: "translate(0, 0) scale(1)", opacity: 1 },
      { transform: "translate(" + dx + "px, " + dy + "px) scale(.97)", opacity: 0 },
    ];
  }

  function play(el, rect, reverse, done) {
    cancel(el);
    if (!rect || !el.animate || reduceMotion()) {
      done?.();
      return null;
    }
    const frames = framesFor(el, rect);
    el.classList.add("window-animating");
    const animation = el.animate(reverse ? frames.reverse() : frames, {
      duration: DURATION,
      easing: reverse ? "cubic-bezier(0.2, 0.8, 0.3, 1)" : EASING,
      fill: "forwards",
    });
    running.set(el, animation);
    const finish = () => {
      if (running.get(el) !== animation) return;
      running.delete(el);
      done?.();
      // Drop the animation's fill only after the caller has applied the final state (hidden or shown).
      animation.cancel();
      el.classList.remove("window-animating");
    };
    animation.onfinish = finish;
    // The finish event only fires on a rendered frame; if the tab is hidden mid-animation, finish anyway
    // so the window never gets stuck half-minimized. `finish` ignores the second call.
    setTimeout(finish, DURATION + 120);
    return animation;
  }

  function cancel(el) {
    const animation = running.get(el);
    if (!animation) return;
    running.delete(el);
    animation.cancel();
    el.classList.remove("window-animating");
  }

  window.WindowMotion = {
    minimize: (el, targetRect, done) => play(el, targetRect, false, done),
    restore: (el, fromRect, done) => play(el, fromRect, true, done),
    cancel,
    isRunning: (el) => running.has(el),
  };
})();
