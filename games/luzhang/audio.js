/* 路障拦截车：Web Audio 合成音效 */
(function (root) {
  'use strict';

  let actx = null;
  let muted = false;
  const lastPlayed = new Map();
  const MIN_GAP = 0.05;

  function tone(freq, dur, type, vol, slide, delay) {
    if (!actx || muted) return;
    const t = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(32, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol || 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(actx.destination);
    osc.start(t); osc.stop(t + dur);
  }

  function throttled(name, fn) {
    return (...args) => {
      if (!actx) return;
      const now = actx.currentTime;
      if (now - (lastPlayed.get(name) || 0) < MIN_GAP) return;
      lastPlayed.set(name, now);
      fn(...args);
    };
  }

  const melody = (notes, step, type, vol) =>
    notes.forEach((f, i) => tone(f, step * 1.5, type || 'triangle', vol || 0.09, 0, i * step));

  root.LZSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(620, 0.06, 'square', 0.05)),
    strike: throttled('strike', () => { tone(300, 0.09, 'square', 0.07, -140); tone(150, 0.08, 'sawtooth', 0.05, -60, 0.01); }),
    truckHit: throttled('truckHit', () => { tone(180, 0.12, 'sawtooth', 0.08, -70); tone(90, 0.1, 'square', 0.05, -30, 0.01); }),
    explode: () => {
      tone(200, 0.4, 'sawtooth', 0.13, -150);
      tone(90, 0.35, 'square', 0.09, -50, 0.02);
      tone(420, 0.18, 'triangle', 0.06, -300);
    },
    warn: () => tone(760, 0.3, 'sine', 0.08, -460),
    back: () => melody([440, 660], 0.09, 'sine', 0.09),
    kill: throttled('kill', () => melody([660, 880], 0.05, 'triangle', 0.06)),
    crash: throttled('crash', () => { tone(130, 0.3, 'sawtooth', 0.12, -70); tone(70, 0.25, 'square', 0.07, -30, 0.02); }),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.2, 'sine', 0.1)
  };
})(typeof window !== 'undefined' ? window : globalThis);
