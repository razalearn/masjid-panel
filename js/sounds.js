/* Masjid OS — notification sounds. Built-in sounds are synthesised with the Web Audio API (no files, work offline);
   uploaded MP3s (e.g. the masjid's own adhan) play from /media/. */
'use strict';

const Sounds = (() => {
  let ctx = null, master = null, fileAudio = null;
  const ac = () => {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      master.connect(comp); comp.connect(ctx.destination);
    }
    return ctx;
  };

  // a bell-like strike: fundamental + inharmonic partials with exponential decay
  function strike(t, freq, dur, vol, partials = [[1, 1], [2.01, 0.35], [3.02, 0.18], [4.17, 0.08]]) {
    for (const [mult, g] of partials) {
      const o = ctx.createOscillator(), e = ctx.createGain();
      o.type = 'sine'; o.frequency.value = freq * mult;
      e.gain.setValueAtTime(0.0001, t);
      e.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * g), t + 0.012);
      e.gain.exponentialRampToValueAtTime(0.0001, t + dur / Math.sqrt(mult));
      o.connect(e); e.connect(master);
      o.start(t); o.stop(t + dur + 0.1);
    }
  }
  function tone(t, freq, dur, vol, type = 'sine') {
    const o = ctx.createOscillator(), e = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    e.gain.setValueAtTime(0.0001, t);
    e.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    e.gain.setValueAtTime(vol, t + Math.max(0.03, dur - 0.08));
    e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }

  // [id, i18n label key, length in seconds, player]
  const LIB = [
    ['chime', 'sChime', 2.4, (t, v) => { strike(t, 880, 2.2, v * 0.55); strike(t + 0.32, 1318.5, 2.0, v * 0.45); }],
    ['bell', 'sBell', 3.6, (t, v) => strike(t, 392, 3.5, v * 0.7, [[1, 1], [2.0, 0.5], [2.76, 0.32], [5.4, 0.12], [8.9, 0.05]])],
    ['dingdong', 'sDingdong', 2.6, (t, v) => { strike(t, 659.25, 1.8, v * 0.6); strike(t + 0.6, 523.25, 2.0, v * 0.6); }],
    ['beeps', 'sBeeps', 1.1, (t, v) => { for (let i = 0; i < 3; i++) tone(t + i * 0.34, 988, 0.2, v * 0.35); }],
    ['rise', 'sRise', 2.2, (t, v) => [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => strike(t + i * 0.2, f, 1.5, v * 0.42))],
    ['tone', 'sTone', 1.6, (t, v) => tone(t, 740, 1.5, v * 0.4)],
    ['melody', 'sNasheed', 3.4, (t, v) => [[587.33, 0], [659.25, .35], [698.46, .7], [880, 1.05], [783.99, 1.6], [698.46, 2.0]]
      .forEach(([f, d]) => strike(t + d, f, 1.4, v * 0.4))],
  ];
  const byId = id => LIB.find(s => s[0] === id);

  function stop() {
    if (fileAudio) { fileAudio.pause(); fileAudio = null; }
  }
  /** Play a sound. id: built-in id or an uploaded file URL. opts: { volume 0..1, repeat } */
  async function play(id, { volume = 0.8, repeat = 1 } = {}) {
    if (!id || id === 'none') return;
    repeat = Math.max(1, +repeat || 1);
    volume = Math.min(1, Math.max(0, +volume));
    if (/^(\/media\/|https?:)/.test(id)) {
      stop();
      let left = repeat;
      const a = fileAudio = new Audio(id);
      a.volume = volume;
      a.addEventListener('ended', () => { if (--left > 0 && fileAudio === a) { a.currentTime = 0; a.play().catch(() => {}); } });
      return a.play().catch(() => {});
    }
    const s = byId(id);
    if (!s) return;
    const c = ac();
    if (c.state === 'suspended') { try { await c.resume(); } catch {} }
    master.gain.value = 1;
    let t = c.currentTime + 0.05;
    for (let r = 0; r < repeat; r++) { s[3](t, volume); t += s[2] + 0.35; }
  }
  // browsers allow audio only after a user action; the first key press unlocks it
  const unlock = () => { try { const c = ac(); if (c.state === 'suspended') c.resume(); } catch {} };
  ['keydown', 'click', 'touchstart'].forEach(ev => document.addEventListener(ev, unlock, { once: true, capture: true }));

  return { list: LIB.map(s => [s[0], s[1]]), play, stop };
})();
