/* 几何弹球：Web Audio 合成音效 */
(function (root) {
  'use strict';

  let actx = null;
  let muted = false;
  const lastPlayed = new Map();
  const MIN_GAP = 0.045;

  function tone(freq, dur, type, vol, slide, delay) {
    if (!actx || muted) return;
    const t = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(36, freq + slide), t + dur);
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

  root.GBSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(620, 0.06, 'square', 0.05)),
    launch: () => melody([440, 660, 880], 0.05, 'triangle', 0.07),
    wall: throttled('wall', () => tone(300, 0.05, 'square', 0.035, 80)),
    hit: throttled('hit', () => tone(520, 0.06, 'square', 0.05, 120)),
    break: throttled('break', () => { tone(720, 0.08, 'triangle', 0.07, 240); tone(360, 0.1, 'sine', 0.05, -80, 0.03); }),
    pickup: () => melody([523, 659, 784, 1046], 0.07, 'sine', 0.09),
    laser: () => { tone(900, 0.25, 'sawtooth', 0.09, -620); tone(1400, 0.2, 'square', 0.05, -900, 0.04); },
    bomb: () => { tone(110, 0.35, 'sawtooth', 0.12, -60); tone(70, 0.4, 'square', 0.09, -30, 0.02); },
    turn: throttled('turn', () => tone(240, 0.12, 'triangle', 0.05, -50)),
    over: () => melody([440, 370, 294, 220], 0.18, 'sine', 0.1)
  };
})(typeof window !== 'undefined' ? window : globalThis);
