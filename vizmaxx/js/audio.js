/* VizMaxx audio engine: one source at a time -> preamp -> 10-band EQ -> analyser -> speakers / recorder.
   Also holds the built-in demo track, synthesised live with Web Audio. */
window.VZA = (() => {
  const EQF = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  let ctx = null, pre, eq = [], analyser, monitor, recDest;
  let cur = null, volume = 0.8, eqOn = true, gains = new Array(10).fill(0), preDb = 0;
  const elSources = new Map();

  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    pre = ctx.createGain();
    eq = EQF.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === EQF.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f;
      b.Q.value = 1.2;
      return b;
    });
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.72;
    monitor = ctx.createGain();
    monitor.gain.value = volume;
    recDest = ctx.createMediaStreamDestination();
    let n = pre;
    for (const b of eq) { n.connect(b); n = b; }
    n.connect(analyser);
    analyser.connect(monitor);
    monitor.connect(ctx.destination);
    analyser.connect(recDest);
    pre.gain.value = Math.pow(10, preDb / 20);
    applyEQ();
    return ctx;
  }
  function resume() {
    ensure();
    if (ctx.state !== 'running') ctx.resume().catch(() => {});
  }
  function applyEQ() {
    if (!ctx) return;
    eq.forEach((b, i) => { b.gain.value = eqOn ? gains[i] : 0; });
  }
  function stop() {
    if (cur) { try { cur.stop(); } catch (e) { /* already gone */ } }
    cur = null;
    if (monitor) monitor.gain.value = volume;
  }

  function useElement(el) {
    resume();
    if (cur && cur.el === el) return;
    stop();
    let s = elSources.get(el);
    if (!s) { s = ctx.createMediaElementSource(el); elSources.set(el, s); }
    s.connect(pre);
    cur = { kind: 'file', el, stop() { s.disconnect(); el.pause(); } };
  }

  async function useMic() {
    resume();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    stop();
    const s = ctx.createMediaStreamSource(stream);
    s.connect(pre);
    monitor.gain.value = 0; // never play the mic back into the room
    cur = { kind: 'mic', started: performance.now(), stop() { s.disconnect(); stream.getTracks().forEach(t => t.stop()); } };
  }

  function useDemo() {
    resume();
    stop();
    const d = makeDemo();
    cur = { kind: 'demo', started: performance.now(), stop: d.stop };
  }

  /** A source that lives outside Web Audio, such as the Android app's phone audio. */
  function useExternal(kind, stopFn) {
    stop();
    cur = { kind, started: performance.now(), stop: stopFn || (() => {}) };
  }
  /** Forget the current source without stopping it (it already ended on its own). */
  function release() {
    cur = null;
    if (monitor) monitor.gain.value = volume;
  }

  /* ---------- Demo track: an original 124 BPM synth groove, built note by note ---------- */
  function makeDemo() {
    const out = ctx.createGain();
    out.gain.value = 0.55;
    out.connect(pre);
    const bpm = 124, s16 = 60 / bpm / 4;
    const delay = ctx.createDelay(1);
    delay.delayTime.value = s16 * 3;
    const fbk = ctx.createGain(); fbk.gain.value = 0.38;
    const dlp = ctx.createBiquadFilter(); dlp.type = 'lowpass'; dlp.frequency.value = 2800;
    delay.connect(dlp); dlp.connect(fbk); fbk.connect(delay); dlp.connect(out);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const ch = noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;

    const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
    // root, then chord tones: Am - F - C - G with colour notes
    const prog = [[45, 57, 60, 64, 71], [41, 57, 60, 65, 69], [48, 55, 60, 64, 67], [43, 55, 59, 62, 69]];
    const env = (g, t, a, peak, dec) => {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
    };
    const kick = t => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(165, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      env(g, t, 0.003, 1, 0.38);
      o.connect(g); g.connect(out);
      o.start(t); o.stop(t + 0.45);
    };
    const hit = (t, type, freq, peak, dec, q = 1) => {
      const s = ctx.createBufferSource(); s.buffer = noise;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = ctx.createGain(); env(g, t, 0.002, peak, dec);
      s.connect(f); f.connect(g); g.connect(out);
      s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
    };
    const bass = (t, m, len) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 7;
      f.frequency.setValueAtTime(180, t);
      f.frequency.exponentialRampToValueAtTime(1200 + Math.random() * 1200, t + 0.02);
      f.frequency.exponentialRampToValueAtTime(160, t + len);
      const g = ctx.createGain(); env(g, t, 0.005, 0.3, len);
      o.connect(f); f.connect(g); g.connect(out);
      o.start(t); o.stop(t + len + 0.05);
    };
    const pluck = (t, m) => {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = mtof(m);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass';
      f.frequency.setValueAtTime(4200, t); f.frequency.exponentialRampToValueAtTime(380, t + 0.2);
      const g = ctx.createGain(); env(g, t, 0.003, 0.08, 0.22);
      o.connect(f); f.connect(g); g.connect(out); g.connect(delay);
      o.start(t); o.stop(t + 0.3);
    };
    const pad = (t, notes, len) => {
      for (const m of notes) for (const det of [-9, 8]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(m); o.detune.value = det;
        const f = ctx.createBiquadFilter(); f.type = 'lowpass';
        f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(2000, t + len * 0.5); f.frequency.linearRampToValueAtTime(600, t + len);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.022, t + 0.4);
        g.gain.setValueAtTime(0.022, t + len - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len);
        o.connect(f); f.connect(g); g.connect(out);
        o.start(t); o.stop(t + len + 0.05);
      }
    };
    const bassPat = [1, 0, 1, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1];
    const arp = [0, 1, 2, 3, 2, 1, 3, 0];
    const sched = (i, t) => {
      const bar = Math.floor(i / 16), s = i % 16, sec = Math.floor(bar / 8) % 4;
      const c = prog[bar % 4];
      const brk = sec === 2 && bar % 8 < 4;
      if (s === 0) pad(t, c.slice(1), s16 * 16);
      if (!brk && s % 4 === 0) kick(t);
      if (s % 4 === 2) hit(t, 'highpass', 8000, sec === 0 ? 0.1 : 0.18, 0.05);
      if (sec >= 1 && s % 2 === 1) hit(t, 'highpass', 10000, 0.05, 0.03);
      if (!brk && (s === 4 || s === 12)) hit(t, 'bandpass', 1600, 0.45, 0.16, 0.8);
      if (brk && bar % 8 === 3) hit(t, 'bandpass', 500 + s * 400, 0.05 + s * 0.012, 0.1, 2);
      if (!brk && bassPat[s]) bass(t, c[0] - 12 + (s === 7 || s === 15 ? 12 : 0), s16 * 0.9);
      if ((sec !== 0 || bar % 2) && (s % 2 === 0 || sec === 3)) pluck(t, c[1 + arp[s % 8]] + 12 + (sec === 3 && s >= 8 ? 12 : 0));
    };
    let step = 0, next = ctx.currentTime + 0.08;
    const timer = setInterval(() => {
      while (next < ctx.currentTime + 0.15) { sched(step, next); next += s16; step++; }
    }, 25);
    return {
      stop() {
        clearInterval(timer);
        out.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        setTimeout(() => out.disconnect(), 400);
      }
    };
  }

  /* Magnitude response of the whole EQ, for the curve drawing. */
  function response(freqs) {
    ensure();
    const total = new Float32Array(freqs.length).fill(1);
    const mag = new Float32Array(freqs.length), ph = new Float32Array(freqs.length);
    for (const b of eq) {
      b.getFrequencyResponse(freqs, mag, ph);
      for (let i = 0; i < mag.length; i++) total[i] *= mag[i];
    }
    return total;
  }

  return {
    EQF, ensure, resume, stop, useElement, useMic, useDemo, useExternal, release, response,
    get ctx() { return ctx; },
    get analyser() { return analyser; },
    get kind() { return cur ? cur.kind : null; },
    get started() { return cur ? cur.started : 0; },
    get running() { return !!ctx && ctx.state === 'running'; },
    recStream() { ensure(); return recDest.stream; },
    suspend() { if (ctx) ctx.suspend(); },
    setEQ(i, db) { gains[i] = db; applyEQ(); },
    setEQAll(a) { gains = a.slice(); applyEQ(); },
    setEQOn(b) { eqOn = b; applyEQ(); },
    setPreamp(db) { preDb = db; if (pre) pre.gain.value = Math.pow(10, db / 20); },
    setVolume(v) { volume = v; if (monitor && (!cur || cur.kind !== 'mic')) monitor.gain.value = v; }
  };
})();
