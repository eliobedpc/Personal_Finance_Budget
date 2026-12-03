// Stefan: Final project motion layer (shared by the dashboard and the analysis page).
// Native browser APIs only: requestAnimationFrame, IntersectionObserver, CSS keyframes.
//
// Timings (validated interaction thesis):
//   count-up in the intro ........ 900 ms, 120 ms apart, ease-out
//   gauge sweep in the intro ..... 1100 ms, ease-out
//   intro exit ................... 350 ms, ease-in
//   cards settling in ............ 420 ms, 60 ms stagger, ease-out (12 px rise + fade)
//   bars growing on scroll-in .... 600 ms, ease-out
//   numbers/bars after an edit ... 400 ms, ease-out
// Reduced motion: final values at once, no movement, no intro.

(function () {
  const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => reduceQuery.matches;

  // cubic-bezier solver so JS tweens use the same curve as the CSS.
  function bezier(x1, y1, x2, y2) {
    const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
    const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
    const sx = t => ((ax * t + bx) * t + cx) * t;
    const sy = t => ((ay * t + by) * t + cy) * t;
    const dx = t => (3 * ax * t + 2 * bx) * t + cx;
    return x => {
      let t = x;
      for (let i = 0; i < 8; i++) {
        const err = sx(t) - x; const d = dx(t);
        if (Math.abs(err) < 1e-5 || !d) break;
        t -= err / d;
      }
      return sy(Math.min(1, Math.max(0, t)));
    };
  }
  const easeOut = bezier(0.22, 1, 0.36, 1);

  // Tween a value over time; returns a cancel function.
  function tween(duration, onFrame, onDone) {
    if (reduced() || duration <= 0) { onFrame(1); if (onDone) onDone(); return () => {}; }
    let frame = 0; const start = performance.now();
    const step = now => {
      const t = Math.min((now - start) / duration, 1);
      onFrame(easeOut(t));
      if (t < 1) frame = requestAnimationFrame(step); else if (onDone) onDone();
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }

  // Animate a number shown in an element from its last value to a new one.
  // format(value) returns the text to display.
  function number(el, to, format, duration = 400) {
    if (!el) return;
    const target = Number(to);
    if (!Number.isFinite(target)) return;
    if (el._cancelTween) el._cancelTween();
    const from = Number.isFinite(el._numValue) ? el._numValue : 0;
    el._numValue = target;
    if (from === target) { el.textContent = format(target); return; }
    el._cancelTween = tween(duration, p => { el.textContent = format(from + (target - from) * p); });
  }

  // Scroll reveal: elements with .reveal settle in when they enter the viewport.
  // Content stays visible if this script never runs (the hiding class lives on <html>).
  // Same list as the hidden-state selector in styles.css (search "REVEAL LIST").
  const REVEAL = 'main > .intro, .stats > article, .tip-ticker, .intel-head, main .panel, .pipeline, .block-head';
  let observer = null;
  function observe(root = document) {
    root.querySelectorAll(REVEAL).forEach(el => el.classList.add('reveal'));
    const items = root.querySelectorAll('.reveal:not(.in)');
    if (reduced() || !('IntersectionObserver' in window)) {
      items.forEach(el => { el.classList.add('in', 'settled'); countUp(el); });
      return;
    }
    if (!observer) {
      observer = new IntersectionObserver(entries => {
        // Everything that comes into view together settles in one after another, 60 ms apart.
        entries.filter(entry => entry.isIntersecting).forEach((entry, order) => {
          entry.target.style.setProperty('--i', Math.min(order, 8));
          show(entry.target);
          observer.unobserve(entry.target);
        });
      }, {rootMargin: '0px 0px -8% 0px', threshold: 0.08});
    }
    items.forEach(el => observer.observe(el));
  }

  // Reveal one element now. After the first reveal, later redraws use the 400 ms "edit" speed.
  function show(el) {
    if (el.classList.contains('in')) return;
    el.classList.add('in');
    countUp(el);
    const index = Number(el.style.getPropertyValue('--i')) || 0;
    setTimeout(() => el.classList.add('settled'), 1000 + index * 60);
  }

  // Elements carrying data-count count up the first time their section is revealed.
  function countUp(root) {
    root.querySelectorAll('[data-count]').forEach(el => {
      const decimals = Number(el.dataset.decimals || 0);
      const prefix = el.dataset.prefix || '';
      const suffix = el.dataset.suffix || '';
      const fmt = v => prefix + v.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals}) + suffix;
      el._numValue = 0;
      number(el, Number(el.dataset.count), fmt, 600);
    });
  }

  // Hide everything again so it can settle in a second time (used by "Replay intro").
  function rewind() {
    document.querySelectorAll('.reveal').forEach(el => {
      el.classList.remove('in', 'settled');
      if (observer) observer.unobserve(el);
    });
  }

  window.Motion = {reduced, tween, number, observe, show, rewind, easeOut};

  document.addEventListener('DOMContentLoaded', () => {
    // When the intro plays it holds the first screen back and releases it itself.
    if (!document.documentElement.classList.contains('intro-on')) observe();
  });
})();
