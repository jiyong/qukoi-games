/* 逆向推箱子：Web Audio 合成音效（脚步、推拉摩擦、传送带、裂纹塌陷、提示、胜利） */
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

  root.NXSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(540, 0.06, 'square', 0.045)),
    step: throttled('step', () => tone(240, 0.045, 'triangle', 0.035, 30)),
    // 木箱推动：短促木质钝响
    push: throttled('push', () => { tone(150, 0.1, 'square', 0.05, -40); noise(0.06, 0.04, 500); }),
    // 拉箱：持续摩擦感
    pull: throttled('pull', () => { noise(0.14, 0.06, 720); tone(120, 0.12, 'sawtooth', 0.045, -45); }),
    // 铁箱拖动：更沉的金属摩擦
    iron: throttled('iron', () => { noise(0.16, 0.07, 380); tone(90, 0.14, 'sawtooth', 0.05, -30); }),
    // 传送带运走：上行叮咚
    exit: () => melody([659, 880, 1175], 0.07, 'sine', 0.08),
    // 裂纹塌陷
    crack: throttled('crack', () => { noise(0.22, 0.12, 520); tone(180, 0.18, 'sawtooth', 0.06, -110); }),
    // 无效操作：低沉闷响
    denied: throttled('denied', () => tone(130, 0.09, 'square', 0.05, -40)),
    undo: throttled('undo', () => tone(420, 0.07, 'triangle', 0.05, -120)),
    win: () => melody([523, 659, 784, 1046, 1318], 0.11)
  };
})(typeof window !== 'undefined' ? window : globalThis);
