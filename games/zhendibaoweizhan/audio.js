/* 阵地保卫战：Web Audio 合成音效 */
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

  root.ZDSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(620, 0.06, 'square', 0.05)),
    gun: throttled('gun', () => tone(880, 0.05, 'square', 0.035, -260)),
    cannon: () => tone(180, 0.22, 'sawtooth', 0.1, -90),
    blast: throttled('blast', () => { tone(120, 0.3, 'sawtooth', 0.12, -70); tone(70, 0.35, 'square', 0.08, -30, 0.02); }),
    ult: () => melody([392, 523, 659, 880, 1175, 1568], 0.07, 'sine', 0.1),
    towerHit: throttled('towerHit', () => tone(240, 0.08, 'square', 0.05, 60)),
    towerDown: () => { tone(200, 0.4, 'sawtooth', 0.1, -130); },
    towerUp: () => melody([523, 784], 0.09, 'sine', 0.08),
    spawn: throttled('spawn', () => tone(150, 0.12, 'triangle', 0.04, -40)),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.2, 'sine', 0.1)
  };
})(typeof window !== 'undefined' ? window : globalThis);
