(function (root) {
  'use strict';

  let ctx = null;
  let muted = false;
  const lastPlayed = new Map();
  const MIN_GAP = 0.06;

  function tone(freq, dur, type, vol, slide, delay) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol || 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  function throttled(name, fn) {
    return (...args) => {
      if (!ctx) return;
      const now = ctx.currentTime;
      if (now - (lastPlayed.get(name) || 0) < MIN_GAP) return;
      lastPlayed.set(name, now);
      fn(...args);
    };
  }

  const melody = (notes, step, type, vol) => notes.forEach((f, i) => tone(f, step * 1.6, type || 'triangle', vol || 0.12, 0, i * step));

  root.CDSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!ctx && AC) ctx = new AC();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    fire: throttled('fire', (form) => {
      if (form === 'robot') tone(880, 0.08, 'sawtooth', 0.06, -400);
      else tone(200, 0.15, 'square', 0.07, 100);
    }),
    kill: throttled('kill', () => tone(300, 0.12, 'triangle', 0.08, 200)),
    hit: () => { tone(150, 0.2, 'sawtooth', 0.1, -80); tone(100, 0.25, 'square', 0.08, -40, 0.05); },
    coreHit: () => { tone(80, 0.3, 'sawtooth', 0.12, -40); tone(60, 0.4, 'square', 0.1, -20, 0.1); },
    transform: () => melody([440, 660, 880, 1100], 0.05, 'sawtooth', 0.06),
    missile: () => tone(600, 0.3, 'sine', 0.06, -300),
    shield: () => tone(1200, 0.4, 'sine', 0.05, -600),
    phase2: () => { tone(100, 0.5, 'sawtooth', 0.1, 100); tone(80, 0.6, 'square', 0.08, 50, 0.2); },
    wave: () => melody([392, 392, 523], 0.1, 'square', 0.06),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.18, 'sine', 0.12),
  };
})(window);
