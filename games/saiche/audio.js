/* 赛车风云：Web Audio 合成音效，无外部音频文件 */
(function (root) {
  'use strict';

  let actx = null;
  let muted = false;
  const lastPlayed = new Map();
  const MIN_GAP = 0.06;

  function tone(freq, dur, type, vol, slide, delay) {
    if (!actx || muted) return;
    const t = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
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

  root.SCSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(660, 0.06, 'square', 0.05)),
    tick: () => tone(440, 0.1, 'square', 0.07),
    go: () => tone(880, 0.25, 'square', 0.09),
    boost: throttled('boost', () => tone(320, 0.35, 'sawtooth', 0.08, 380)),
    fast: throttled('fast', () => melody([660, 990], 0.08, 'sine', 0.09)),
    slow: throttled('slow', () => melody([392, 262], 0.1, 'sine', 0.09)),
    blocked: throttled('blocked', () => tone(140, 0.12, 'square', 0.08, -50)),
    shield: throttled('shield', () => melody([784, 1046, 1318], 0.06, 'sine', 0.07)),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.18, 'sine', 0.1)
  };
})(typeof window !== 'undefined' ? window : globalThis);
