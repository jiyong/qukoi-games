/* 激光接水管：Web Audio 合成音效 */
(function (root) {
  'use strict';

  let actx = null;
  let muted = false;
  const lastPlayed = new Map();
  const MIN_GAP = 0.05;

  function tone(freq, dur, type, vol, slideTo, delay) {
    if (!actx || muted) return;
    const t = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t + dur);
    gain.gain.setValueAtTime(vol || 0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(actx.destination);
    osc.start(t);
    osc.stop(t + dur);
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
    notes.forEach((f, i) => tone(f, step * 1.5, type || 'triangle', vol || 0.1, null, i * step));

  root.LPSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    toggleMuted() { muted = !muted; return muted; },
    click: throttled('click', () => tone(500, 0.06, 'square', 0.06)),
    rotate: throttled('rotate', () => tone(420, 0.08, 'triangle', 0.08, 520)),
    undo: throttled('undo', () => tone(500, 0.1, 'sine', 0.07, 320)),
    reset: () => melody([400, 350, 300], 0.07, 'sine', 0.07),
    connect: throttled('connect', () => tone(880, 0.12, 'sine', 0.07, 1100)),
    win: () => melody([523, 659, 784, 1047, 1318], 0.13, 'triangle', 0.12)
  };
})(typeof window !== 'undefined' ? window : globalThis);
