/* 一笔画修路工：Web Audio 合成音效（铺路音阶、回退、拒绝、加油、汽笛通车） */
(function (root) {
  'use strict';

  let actx = null;
  let muted = false;
  const lastPlayed = new Map();
  const MIN_GAP = 0.04;

  // C 大调两个八度的铺路音阶，连铺时逐格升高
  const SCALE = [
    262, 294, 330, 349, 392, 440, 494,
    523, 587, 659, 698, 784, 880, 988, 1046
  ];

  function tone(freq, dur, type, vol, slide, delay) {
    if (!actx || muted) return;
    const t = actx.currentTime + (delay || 0);
    const osc = actx.createOscillator();
    const gain = actx.createGain();
    osc.type = type || 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq + slide), t + dur);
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
    notes.forEach((f, i) => tone(f, step * 1.6, type || 'triangle', vol || 0.09, 0, i * step));

  root.OSSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(540, 0.06, 'square', 0.045)),
    // 铺路：随连铺格数升高的清脆音阶 + 轻微碎石声
    pave: throttled('pave', (step) => {
      const f = SCALE[Math.min(SCALE.length - 1, Math.max(0, (step || 0) - 1))];
      tone(f, 0.09, 'triangle', 0.07);
      noise(0.05, 0.025, 1400);
    }),
    // 水泥第二层：略沉
    pave2: throttled('pave2', (step) => {
      const f = SCALE[Math.min(SCALE.length - 1, Math.max(0, (step || 0) - 1))];
      tone(f * 0.75, 0.1, 'square', 0.05);
      noise(0.07, 0.04, 800);
    }),
    undo: throttled('undo', () => tone(420, 0.07, 'triangle', 0.05, -120)),
    denied: throttled('denied', () => tone(130, 0.09, 'square', 0.05, -40)),
    // 加油站补油：上扬两连音
    fuel: () => melody([440, 660, 880], 0.06, 'sine', 0.08),
    // 提示
    hint: () => melody([784, 988], 0.08, 'sine', 0.06),
    // 通车汽笛 + 庆祝音阶
    win: () => {
      tone(392, 0.18, 'sawtooth', 0.06);
      tone(523, 0.18, 'sawtooth', 0.06, 0, 0.02);
      melody([523, 659, 784, 1046, 1318], 0.11, 'triangle', 0.09, 0.25);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
