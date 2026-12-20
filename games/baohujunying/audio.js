/* 保护军营：Web Audio 合成音效 */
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
    gain.gain.setValueAtTime(vol || 0.1, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(actx.destination);
    osc.start(t);
    osc.stop(t + dur);
  }

  function noise(dur, vol, filterFreq) {
    if (!actx || muted) return;
    const t = actx.currentTime;
    const len = Math.floor(actx.sampleRate * dur);
    const buffer = actx.createBuffer(1, len, actx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = actx.createBufferSource();
    src.buffer = buffer;
    const filter = actx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq || 800, t);
    const gain = actx.createGain();
    gain.gain.setValueAtTime(vol || 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(actx.destination);
    src.start(t);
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

  root.BHJYSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    toggleMuted() { muted = !muted; return muted; },
    click: throttled('click', () => tone(600, 0.08, 'square', 0.08)),
    place: () => melody([300, 450], 0.08, 'triangle', 0.12),
    mgShot: throttled('mg', () => { noise(0.06, 0.07, 2000); tone(900, 0.05, 'square', 0.04); }),
    rifleShot: throttled('rifle', () => tone(700, 0.08, 'sawtooth', 0.08, 300)),
    cannonShot: throttled('cannon', () => { noise(0.25, 0.18, 500); tone(120, 0.2, 'sawtooth', 0.12, 60); }),
    explode: throttled('explode', () => { noise(0.4, 0.25, 400); tone(80, 0.35, 'sawtooth', 0.15, 40); }),
    laserShot: throttled('laser', () => tone(1200, 0.25, 'sawtooth', 0.1, 200)),
    coin: () => melody([880, 1320], 0.07, 'square', 0.08),
    win: () => melody([523, 659, 784, 1047], 0.15, 'triangle', 0.15),
    lose: () => melody([400, 300, 200, 120], 0.2, 'sawtooth', 0.15)
  };
})(typeof window !== 'undefined' ? window : globalThis);
