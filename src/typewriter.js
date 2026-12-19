// Toont een binnenkomend antwoord vloeiend, letter voor letter, in plaats van in brokken.
// Loopt sneller als er veel tekst klaarstaat, zodat het nooit achterloopt.
export function createTypewriter(onUpdate, { instant = false } = {}) {
  let target = '', shown = 0, frame = null, done = false, finishResolve = null, stopped = false;
  const raf = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : cb => setTimeout(() => cb(Date.now()), 16);
  const caf = typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : clearTimeout;
  function tick() {
    frame = null;
    if (stopped) return;
    const backlog = target.length - shown;
    if (backlog > 0) {
      const step = instant ? backlog : Math.max(1, Math.min(60, Math.ceil(backlog / 14)));
      shown += step;
      // Niet midden in een emoji of samengesteld teken stoppen.
      if (shown < target.length && /[\uDC00-\uDFFF]/.test(target[shown])) shown++;
      onUpdate(target.slice(0, shown));
    }
    if (shown < target.length) frame = raf(tick);
    else if (done && finishResolve) { finishResolve(target); finishResolve = null; }
  }
  return {
    push(text) { target = text; if (!frame && !stopped) frame = raf(tick); },
    finish(text) {
      target = text; done = true;
      return new Promise(resolve => { finishResolve = resolve; if (!frame && !stopped) frame = raf(tick); });
    },
    stop() { stopped = true; if (frame) caf(frame); frame = null; if (finishResolve) { finishResolve(target); finishResolve = null; } }
  };
}
