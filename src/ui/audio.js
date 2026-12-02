// Звук на WebAudio: мотор (физическая модель в AudioWorklet), песок, ветер, гудок, турбо, удары, радио.
import engineWorkletUrl from './engineWorklet.js?url';
import { ENGINE_PROFILES, tuneProfile } from './engineProfiles.js';
export const STATIONS = ['Выкл', 'Караван FM', 'Ночная дюна', 'Пульс 4x4'];

export class AudioEngine {
  constructor() { this.ready = false; this.station = 1; this.volume = 0.8; this.mix = { engine: 1, sfx: 1, music: 1 }; this.profile = 'raid'; this.lastGear = 1; this.lastThr = 0; }

  async start() {
    if (this.ready || this.starting) return;
    this.starting = true;
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    this.master.connect(comp).connect(ctx.destination);

    // общий шум
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.5 + b * 2; }
    this.noiseBuf = buf;
    const noise = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };

    // шины: мотор, эффекты, музыка
    this.engineBus = ctx.createGain(); this.engineBus.gain.value = this.mix.engine; this.engineBus.connect(this.master);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.mix.sfx; this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.mix.music; this.musicBus.connect(this.master);
    // мотор: физическая модель
    try {
      await ctx.audioWorklet.addModule(engineWorkletUrl);
      this.engine = new AudioWorkletNode(ctx, 'engine-processor', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: this.profileData() });
      this.engineTone = ctx.createBiquadFilter(); this.engineTone.type = 'lowpass'; this.engineTone.frequency.value = 9000;
      this.engine.connect(this.engineTone).connect(this.engineBus);
    } catch (e) { console.warn('Звук мотора недоступен', e); }
    // впуск: шипение воздуха на газу
    const intake = noise(); const iF = ctx.createBiquadFilter(); iF.type = 'bandpass'; iF.frequency.value = 1400; iF.Q.value = 0.9;
    this.intakeGain = ctx.createGain(); this.intakeGain.gain.value = 0;
    intake.connect(iF).connect(this.intakeGain).connect(this.engineBus);
    // сброс давления турбины
    this.blowGain = ctx.createGain(); this.blowGain.gain.value = 0;
    const bn = noise(); const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 3200; bf.Q.value = 0.8;
    bn.connect(bf).connect(this.blowGain).connect(this.sfxBus);

    // песок / шины
    const tn = noise();
    this.tFilter = ctx.createBiquadFilter(); this.tFilter.type = 'bandpass'; this.tFilter.frequency.value = 1100; this.tFilter.Q.value = 0.7;
    this.tGain = ctx.createGain(); this.tGain.gain.value = 0;
    tn.connect(this.tFilter).connect(this.tGain).connect(this.sfxBus);
    // ветер
    const wn = noise();
    this.wFilter = ctx.createBiquadFilter(); this.wFilter.type = 'lowpass'; this.wFilter.frequency.value = 400; this.wFilter.Q.value = 3;
    this.wGain = ctx.createGain(); this.wGain.gain.value = 0;
    wn.connect(this.wFilter).connect(this.wGain).connect(this.sfxBus);
    // гудок
    this.hornGain = ctx.createGain(); this.hornGain.gain.value = 0;
    const hf = ctx.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 1800;
    for (const f of [392, 494]) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f; o.connect(hf); o.start(); }
    hf.connect(this.hornGain).connect(this.sfxBus);
    // турбо-свист нитро
    this.turbo = ctx.createOscillator(); this.turbo.type = 'sine'; this.turbo.frequency.value = 2000;
    this.turboGain = ctx.createGain(); this.turboGain.gain.value = 0;
    this.turbo.connect(this.turboGain).connect(this.sfxBus); this.turbo.start();
    const nn = noise(); const nf = ctx.createBiquadFilter(); nf.type = 'highpass'; nf.frequency.value = 2500;
    this.nitroHiss = ctx.createGain(); this.nitroHiss.gain.value = 0;
    nn.connect(nf).connect(this.nitroHiss).connect(this.sfxBus);

    // радио
    this.radioBus = ctx.createGain(); this.radioBus.gain.value = 0.35;
    const rf = ctx.createBiquadFilter(); rf.type = 'peaking'; rf.frequency.value = 2500; rf.gain.value = 3;
    this.radioBus.connect(rf).connect(this.musicBus);
    this.nextNote = ctx.currentTime + 0.1;
    this.step = 0;
    this.ready = true;
    this.starting = false;
  }

  setEngine(model, mods = {}) {
    this.profile = model;
    this.mods = mods;
    if (this.engine) this.engine.port.postMessage(this.profileData());
  }
  profileData() { return tuneProfile(ENGINE_PROFILES[this.profile] || ENGINE_PROFILES.raid, this.mods || {}); }

  setMix(mix) {
    Object.assign(this.mix, mix);
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.engineBus.gain.setTargetAtTime(this.mix.engine, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.mix.sfx, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.mix.music, t, 0.05);
  }

  setStation(i) { this.station = i; if (this.ctx) this.nextNote = this.ctx.currentTime + 0.05; }

  thump(strength) {
    if (!this.ready || strength < 0.05) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 180;
    const g = ctx.createGain(); g.gain.setValueAtTime(Math.min(1.2, strength), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    s.connect(f).connect(g).connect(this.sfxBus); s.start(t, Math.random()); s.stop(t + 0.4);
  }

  update(dt, st) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const k = 0.05;
    const inside = st.inside ? 0.72 : 1;
    let thr = st.throttle;
    // переключение передачи: короткий провал газа
    if (st.gear !== this.lastGear) { if (st.gear > this.lastGear && this.lastGear > 0) this.shiftT = t + 0.13; this.lastGear = st.gear; }
    if (this.shiftT && t < this.shiftT) thr = 0.04;
    if (this.engine) {
      const P = this.engine.parameters;
      P.get('rpm').setTargetAtTime(st.rpm, t, 0.02);
      P.get('throttle').setTargetAtTime(thr, t, 0.03);
      P.get('boost').setTargetAtTime(st.turbo ? thr * Math.min(1, st.rpm / st.redline * 1.3) : 0, t, 0.25);
      P.get('gain').setTargetAtTime(0.55 * inside, t, 0.05);
      this.engineTone.frequency.setTargetAtTime(st.inside ? 2600 : 9000, t, 0.1);
    }
    // свист сброса турбины, когда резко отпустили газ
    if (st.turbo && this.lastThr > 0.7 && st.throttle < 0.15 && st.rpm > st.redline * 0.45) {
      this.blowGain.gain.cancelScheduledValues(t);
      this.blowGain.gain.setValueAtTime(0.09, t);
      this.blowGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.45);
    }
    this.lastThr = st.throttle;
    this.intakeGain.gain.setTargetAtTime(st.throttle * 0.05 * (st.rpm / st.redline), t, k);
    const roll = Math.min(1, st.speed / 30);
    this.tGain.gain.setTargetAtTime((st.slip * 0.35 + roll * (st.gravel ? 0.12 : 0.05)) * (st.contact ? 1 : 0) * inside, t, 0.06);
    this.tFilter.frequency.setTargetAtTime(st.gravel ? 2200 : 900 + st.slip * 600, t, 0.1);
    const wind = Math.min(1, st.storm * 0.9 + roll * 0.25);
    this.wGain.gain.setTargetAtTime(wind * (st.inside ? 0.18 : 0.3), t, 0.3);
    this.wFilter.frequency.setTargetAtTime(300 + st.storm * 700 + roll * 500 + Math.sin(t * 0.7) * 120, t, 0.3);
    this.hornGain.gain.setTargetAtTime(st.horn ? 0.16 : 0, t, 0.02);
    const spool = st.turbo ? st.throttle * Math.min(1, st.rpm / st.redline * 1.4) : 0;
    this.turboGain.gain.setTargetAtTime(st.nitro ? 0.03 : spool * 0.012, t, 0.08);
    this.turbo.frequency.setTargetAtTime(st.nitro ? 3200 : 1400 + spool * 2600, t, 0.2);
    this.nitroHiss.gain.setTargetAtTime(st.nitro ? 0.08 : 0, t, 0.05);
    this.radioBus.gain.setTargetAtTime(st.inside ? 0.45 : 0.25, t, 0.2);
    this.scheduleRadio();
  }

  // ---------------- радио: процедурная музыка ----------------
  pluck(time, freq, dur = 0.5, vol = 0.25, type = 'triangle', cutoff = 2400) {
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = freq * 1.003;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff, time); f.frequency.exponentialRampToValueAtTime(300, time + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, time); g.gain.exponentialRampToValueAtTime(vol, time + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    const g2 = ctx.createGain(); g2.gain.value = 0.3;
    o.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(this.radioBus);
    o.start(time); o2.start(time); o.stop(time + dur + 0.05); o2.stop(time + dur + 0.05);
  }
  pad(time, freqs, dur, vol = 0.05) {
    const ctx = this.ctx;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, time); g.gain.linearRampToValueAtTime(vol, time + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, time + dur);
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
    f.connect(g).connect(this.radioBus);
    for (const fr of freqs) for (const det of [-4, 4]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = det;
      o.connect(f); o.start(time); o.stop(time + dur + 0.05);
    }
  }
  drum(time, kind, vol = 0.4) {
    const ctx = this.ctx;
    if (kind === 'dum' || kind === 'kick') {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(kind === 'kick' ? 140 : 110, time); o.frequency.exponentialRampToValueAtTime(45, time + 0.18);
      const g = ctx.createGain(); g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.3);
      o.connect(g).connect(this.radioBus); o.start(time); o.stop(time + 0.32);
    } else {
      const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = kind === 'hat' ? 'highpass' : 'bandpass'; f.frequency.value = kind === 'hat' ? 7000 : 2600; f.Q.value = 1.2;
      const g = ctx.createGain(); const d = kind === 'hat' ? 0.05 : 0.09;
      g.gain.setValueAtTime(vol * 0.6, time); g.gain.exponentialRampToValueAtTime(0.001, time + d);
      s.connect(f).connect(g).connect(this.radioBus); s.start(time, Math.random() * 1.5); s.stop(time + d + 0.02);
    }
  }

  scheduleRadio() {
    if (this.station === 0) return;
    const ctx = this.ctx;
    while (this.nextNote < ctx.currentTime + 0.2) {
      const t = this.nextNote, s = this.step++;
      if (this.station === 1) {
        // хиджаз: D Eb F# G A Bb C, ритм «дум-тек»
        const bpm = 96, st = 60 / bpm / 2;
        const scale = [146.8, 155.6, 185.0, 196.0, 220.0, 233.1, 261.6, 293.7, 311.1, 370.0];
        const pat = ['dum', null, 'tek', 'tek', 'dum', null, 'tek', null];
        const p = pat[s % 8]; if (p) this.drum(t, p, 0.35);
        if (s % 16 === 0) this.pluck(t, 73.4, 2.2, 0.18, 'sine', 400);
        const motif = [0, 1, 2, 3, 4, 3, 2, 1, 4, 5, 6, 7, 6, 4, 2, 1];
        if (s % 2 === 0 || Math.random() < 0.3) {
          const phrase = Math.floor(s / 32) % 4;
          const n = motif[(s + phrase * 3) % 16] + (phrase === 2 ? 2 : 0);
          this.pluck(t, scale[Math.min(9, n)], 0.45, 0.16, 'triangle', 2600);
        }
        this.nextNote += st;
      } else if (this.station === 2) {
        const bpm = 72, st = 60 / bpm / 2;
        const chords = [[110, 130.8, 164.8], [87.3, 110, 130.8], [98, 123.5, 146.8], [82.4, 103.8, 123.5]];
        const c = chords[Math.floor(s / 16) % 4];
        if (s % 16 === 0) this.pad(t, c, st * 16, 0.035);
        if (s % 4 === 0) this.drum(t, 'kick', 0.25);
        if (s % 8 === 4) this.drum(t, 'tek', 0.2);
        if (s % 2 === 1) this.drum(t, 'hat', 0.08);
        const arp = [c[0] * 2, c[1] * 2, c[2] * 2, c[1] * 4];
        if (s % 2 === 0) this.pluck(t, arp[(s / 2) % 4], 0.7, 0.07, 'sine', 1800);
        this.nextNote += st;
      } else {
        const bpm = 124, st = 60 / bpm / 4;
        if (s % 4 === 0) this.drum(t, 'kick', 0.45);
        if (s % 8 === 4) this.drum(t, 'tek', 0.3);
        if (s % 2 === 1) this.drum(t, 'hat', 0.12);
        const bass = [55, 55, 65.4, 55, 73.4, 55, 65.4, 49];
        if (s % 2 === 0) this.pluck(t, bass[(s / 2) % 8], 0.18, 0.2, 'sawtooth', 900);
        if (s % 32 === 0) this.pad(t, [220, 261.6, 329.6], st * 32, 0.025);
        if (s % 8 === 6) this.pluck(t, [440, 523.3, 659.3, 587.3][(s / 8 | 0) % 4], 0.25, 0.06, 'square', 3000);
        this.nextNote += st;
      }
    }
  }
}
