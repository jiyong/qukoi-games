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
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol || 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur);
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

  const melody = (notes, step, type, vol) => notes.forEach((f, i) => tone(f, step * 1.6, type || 'triangle', vol || 0.1, 0, i * step));

  root.NTSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!ctx && AC) ctx = new AC();
      if (ctx && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    reveal: throttled('reveal', () => tone(600, 0.1, 'sine', 0.06, 200)),
    kill: throttled('kill', () => melody([523, 784], 0.06, 'triangle', 0.08)),
    damage: () => { tone(200, 0.15, 'sawtooth', 0.1, -80); tone(150, 0.2, 'square', 0.08, -40, 0.05); },
    shieldBlock: throttled('shield', () => tone(800, 0.08, 'sine', 0.05, -200)),
    skill: throttled('skill', () => melody([440, 660, 880], 0.05, 'sine', 0.06)),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.18, 'sine', 0.1),
  };
})(window);
