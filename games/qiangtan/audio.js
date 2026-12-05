/* 抢滩登陆战：Web Audio 合成音效（机枪、火箭、爆炸、金属拦截等） */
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
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq + slide), t + dur);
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

  root.QTSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(560, 0.06, 'square', 0.05)),
    // 重机枪点射：高频噪声噼啪 + 短促机械音
    mg: throttled('mg', () => { noise(0.06, 0.07, 2600); tone(220, 0.05, 'square', 0.04, -90); }),
    // 火箭筒：尾焰喷射 + 低沉飞出
    rpg: throttled('rpg', () => { noise(0.3, 0.12, 700); tone(150, 0.28, 'sawtooth', 0.09, -110); }),
    explode: throttled('explode', () => { noise(0.55, 0.15, 480); tone(110, 0.45, 'sawtooth', 0.13, -80); tone(60, 0.32, 'square', 0.07, -35, 0.04); }),
    hit: throttled('hit', () => tone(320, 0.05, 'square', 0.04, -100)),
    kill: throttled('kill', () => melody([520, 700], 0.05, 'triangle', 0.05)),
    // 凌空击爆敌弹：金属叮声
    intercept: throttled('intercept', () => tone(1180, 0.09, 'sine', 0.06, 320)),
    enemyFire: throttled('enemyFire', () => { noise(0.08, 0.035, 1400); tone(180, 0.07, 'square', 0.03, -60); }),
    bunkerHit: throttled('bunkerHit', () => { noise(0.4, 0.13, 620); tone(95, 0.32, 'sawtooth', 0.12, -60); }),
    overheat: throttled('overheat', () => { tone(680, 0.12, 'sawtooth', 0.07, 220); noise(0.2, 0.05, 3200); }),
    craftLand: throttled('craftLand', () => { noise(0.25, 0.08, 500); tone(140, 0.2, 'square', 0.05, -50); }),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.2, 'sine', 0.1)
  };
})(typeof window !== 'undefined' ? window : globalThis);
