/* 坦克大作战：Web Audio 合成音效（炮击、爆炸、履带、拾取、激光、胜负号角） */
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
    osc.type = type || 'square';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(24, freq + slide), t + dur);
    gain.gain.setValueAtTime(vol || 0.08, t);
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
    filter.frequency.value = freq || 800;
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
    notes.forEach((f, i) => tone(f, step * 1.7, type || 'triangle', vol || 0.09, 0, i * step));

  root.TBSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(520, 0.06, 'square', 0.045)),
    // 玩家主炮：低沉炮声，激光更尖锐
    fire: throttled('fire', () => { tone(190, 0.12, 'square', 0.07, -110); noise(0.1, 0.05, 600); }),
    laser: throttled('laser', () => tone(880, 0.16, 'sawtooth', 0.06, 520)),
    enemyFire: throttled('enemyFire', () => tone(150, 0.1, 'square', 0.05, -70)),
    brick: throttled('brick', () => noise(0.08, 0.06, 480)),
    steel: throttled('steel', () => { tone(320, 0.08, 'square', 0.05, 120); noise(0.05, 0.04, 1600); }),
    hit: throttled('hit', () => tone(260, 0.07, 'triangle', 0.05, -80)),
    explode: throttled('explode', () => { noise(0.4, 0.14, 360); tone(90, 0.34, 'sawtooth', 0.09, -55); }),
    hurt: throttled('hurt', () => { tone(140, 0.18, 'sawtooth', 0.08, -60); noise(0.12, 0.07, 500); }),
    pickup: throttled('pickup', () => melody([660, 990], 0.07, 'sine', 0.08)),
    power: throttled('power', () => melody([523, 784, 1046], 0.07, 'triangle', 0.08)),
    emp: throttled('emp', () => { tone(1200, 0.3, 'sine', 0.07, -900); noise(0.2, 0.05, 2400); }),
    shield: throttled('shield', () => melody([440, 554, 659], 0.08, 'triangle', 0.07)),
    ult: () => { noise(0.5, 0.13, 300); melody([392, 523, 659, 784], 0.09, 'square', 0.07); },
    laserWarn: throttled('laserWarn', () => tone(1040, 0.12, 'sine', 0.05)),
    laserFire: throttled('laserFire', () => { tone(1560, 0.3, 'sawtooth', 0.07, -700); noise(0.25, 0.06, 2000); }),
    denied: throttled('denied', () => tone(120, 0.09, 'square', 0.05, -30)),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.16, 'sawtooth', 0.08)
  };
})(typeof window !== 'undefined' ? window : globalThis);
