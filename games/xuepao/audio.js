/* 雪原炮击：Web Audio 合成音效 */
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

  function noise(dur, vol, freq) {
    if (!actx || muted) return;
    const len = Math.floor(actx.sampleRate * dur);
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = actx.createBufferSource();
    src.buffer = buf;
    const filter = actx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq || 900;
    const gain = actx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(actx.destination);
    src.start();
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

  root.XPSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(620, 0.06, 'square', 0.05)),
    snow: throttled('snow', () => tone(880, 0.08, 'sine', 0.05, -260)),
    flame: throttled('flame', () => { noise(0.22, 0.09, 1200); tone(180, 0.18, 'sawtooth', 0.05, -90); }),
    bombToss: throttled('bombToss', () => tone(240, 0.18, 'square', 0.06, -80)),
    explode: throttled('explode', () => { noise(0.5, 0.14, 500); tone(120, 0.42, 'sawtooth', 0.12, -80); tone(70, 0.3, 'square', 0.07, -40, 0.03); }),
    hit: throttled('hit', () => tone(360, 0.07, 'square', 0.05, -120)),
    burn: throttled('burn', () => noise(0.12, 0.04, 1600)),
    kill: throttled('kill', () => melody([660, 880], 0.05, 'triangle', 0.06)),
    summon: throttled('summon', () => { tone(150, 0.4, 'sawtooth', 0.08, 60); tone(90, 0.35, 'square', 0.06, 30, 0.05); }),
    crash: throttled('crash', () => { noise(0.3, 0.12, 700); tone(130, 0.28, 'sawtooth', 0.11, -70); }),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.2, 'sine', 0.1)
  };
})(typeof window !== 'undefined' ? window : globalThis);
