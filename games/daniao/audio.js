/* 方块打鸟：Web Audio 合成音效 */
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

  root.DNSfx = {
    unlock() {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!actx && AC) actx = new AC();
      if (actx && actx.state === 'suspended') actx.resume();
    },
    setMuted(v) { muted = !!v; },
    isMuted: () => muted,
    click: throttled('click', () => tone(620, 0.06, 'square', 0.05)),
    buy: () => melody([523, 784], 0.08, 'sine', 0.09),
    upgrade: () => melody([523, 659, 880], 0.08, 'sine', 0.09),
    place: () => melody([392, 523, 784], 0.07, 'triangle', 0.09),
    launch: () => { tone(320, 0.16, 'sawtooth', 0.09, 260); tone(160, 0.12, 'square', 0.05, 120, 0.02); },
    turret: throttled('turret', () => { tone(240, 0.1, 'square', 0.06, 180); tone(120, 0.08, 'sawtooth', 0.05, 80, 0.01); }),
    dive: throttled('dive', () => tone(720, 0.22, 'sine', 0.07, -420)),
    hit: throttled('hit', () => tone(420, 0.07, 'square', 0.05, -120)),
    crit: () => tone(880, 0.16, 'sawtooth', 0.1, 440),
    stun: throttled('stun', () => tone(980, 0.1, 'sine', 0.06, -300)),
    kill: throttled('kill', () => melody([784, 988], 0.06, 'triangle', 0.07)),
    breach: () => tone(140, 0.32, 'sawtooth', 0.12, -80),
    win: () => melody([523, 659, 784, 1046, 1318], 0.12),
    lose: () => melody([392, 330, 262, 196], 0.2, 'sine', 0.1)
  };
})(typeof window !== 'undefined' ? window : globalThis);
