// Звук мотора на «физической» модели: вспышки в цилиндрах → выпускные трубы (резонаторы)
// → глушитель → корпус. Работает в отдельном аудиопотоке (AudioWorklet), сэмпл в сэмпл.

class EngineProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'rpm', defaultValue: 800, minValue: 0, maxValue: 12000, automationRate: 'k-rate' },
      { name: 'throttle', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'boost', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'gain', defaultValue: 0, minValue: 0, maxValue: 4, automationRate: 'k-rate' },
    ];
  }

  constructor(options) {
    super();
    this.phase = 0;
    this.seed = 12345;
    this.rpmS = 800; this.thrS = 0;
    this.lp1 = 0; this.lp2 = 0; this.hp = 0; this.hpIn = 0;
    this.bp1 = 0; this.bp2 = 0;
    this.clickEnv = 0; this.popEnv = 0; this.popNoise = 0;
    this.whine = 0;
    this.overT = 0;
    this.setCfg(options && options.processorOptions ? options.processorOptions : {});
    this.port.onmessage = (e) => this.setCfg(e.data);
  }

  rand() { this.seed = (this.seed * 1664525 + 1013904223) >>> 0; return this.seed / 4294967296; }

  setCfg(c) {
    const sr = sampleRate;
    const d = {
      banks: [{ offsets: [0, 0.25, 0.5, 0.75], amps: [1, 1, 1, 1], pipeMs: 3.2, fb: 0.55, damp: 0.35 }],
      pulseMs: 2.2, noise: 0.35, muffler: 900, mufflerThrottle: 1800, body: 110, bodyQ: 0.18, bodyMix: 0.35,
      drive: 1.6, clatter: 0, popChance: 0.0, jitter: 0.012, whine: 0, idle: 800, redline: 6500, level: 1,
    };
    this.cfg = Object.assign(d, c || {});
    this.banks = this.cfg.banks.map((b) => {
      const len = Math.max(8, Math.round(sr * b.pipeMs / 1000));
      return { ...b, buf: new Float32Array(len + 2), w: 0, len, env: 0, lp: 0, amp: 1 };
    });
    this.envDecay = Math.exp(-1 / (sr * this.cfg.pulseMs / 1000));
    this.clickDecay = Math.exp(-1 / (sr * 0.00035));
    this.popDecay = Math.exp(-1 / (sr * 0.018));
  }

  process(inputs, outputs, params) {
    const out = outputs[0];
    const ch0 = out[0];
    if (!ch0) return true;
    const N = ch0.length, sr = sampleRate, c = this.cfg;
    const rpmT = params.rpm[0], thrT = params.throttle[0], boost = params.boost[0], gain = params.gain[0];
    const banks = this.banks;
    const twoPiSr = 2 * Math.PI / sr;
    for (let n = 0; n < N; n++) {
      // сглаживание параметров (без щелчков)
      this.rpmS += (rpmT - this.rpmS) * 0.0015;
      this.thrS += (thrT - this.thrS) * 0.003;
      const rpm = Math.max(200, this.rpmS), thr = this.thrS;
      const load = 0.22 + 0.78 * thr;
      // 4-тактный цикл = 2 оборота коленвала
      const inc = rpm / 120 / sr * (1 + (this.rand() - 0.5) * c.jitter);
      const prev = this.phase;
      let ph = prev + inc;
      const wrapped = ph >= 1;
      if (wrapped) ph -= 1;
      this.phase = ph;
      const overrun = thr < 0.06 && rpm > c.idle * 2.6;
      this.overT = overrun ? this.overT + 1 / sr : 0;
      for (let b = 0; b < banks.length; b++) {
        const bk = banks[b];
        const off = bk.offsets;
        for (let k = 0; k < off.length; k++) {
          const o = off[k];
          const hit = wrapped ? (o > prev || o <= ph) : (o > prev && o <= ph);
          if (!hit) continue;
          let a = load * bk.amps[k] * (0.85 + this.rand() * 0.3);
          if (overrun) {
            a *= 0.35;
            // хлопки — только первые ~1.2 с после сброса газа и чаще на высоких оборотах
            const pc = c.popChance * Math.max(0, 1 - this.overT / 1.2) * Math.min(1, rpm / c.redline * 1.4);
            if (this.popEnv < 0.05 && this.rand() < pc) { this.popEnv = 0.5 + this.rand() * 0.5; }
          }
          // пропуски на холостых — «живой» мотор
          if (rpm < c.idle * 1.3 && this.rand() < 0.04) a *= 0.4;
          bk.env = Math.max(bk.env, a);
          if (c.clatter > 0) this.clickEnv = Math.max(this.clickEnv, c.clatter * (0.6 + 0.4 * load));
        }
      }
      // сигнал по банкам: импульс давления + шум → резонанс трубы
      let sum = 0;
      for (let b = 0; b < banks.length; b++) {
        const bk = banks[b];
        const nz = this.rand() * 2 - 1;
        const x = bk.env * (1 - c.noise + c.noise * nz);
        bk.env *= this.envDecay;
        const r = (bk.w + 1) % bk.len;
        const delayed = bk.buf[r];
        bk.lp += bk.damp * (delayed - bk.lp);
        const y = x + bk.fb * bk.lp;
        bk.buf[bk.w] = y;
        bk.w = r;
        sum += y;
      }
      sum /= Math.sqrt(banks.length);
      // хлопки на сбросе газа
      if (this.popEnv > 0.001) {
        this.popNoise = this.popNoise * 0.6 + (this.rand() * 2 - 1) * 0.4;
        sum += this.popNoise * this.popEnv * 1.4;
        this.popEnv *= this.popDecay;
      }
      // глушитель: 2 полюса НЧ, открывается с газом
      const fc = Math.min(sr * 0.45, c.muffler + c.mufflerThrottle * thr + rpm * 0.12);
      const g = 1 - Math.exp(-twoPiSr * fc);
      this.lp1 += g * (sum - this.lp1);
      this.lp2 += g * (this.lp1 - this.lp2);
      let s = this.lp2 * (1 - c.bodyMix) + this.lp1 * c.bodyMix * 0.5;
      // резонанс кузова/трубы (полосовой SVF)
      const f = 2 * Math.sin(Math.PI * Math.min(0.2, c.body / sr));
      this.bp2 += f * this.bp1;
      const hpv = s - this.bp2 - c.bodyQ * this.bp1;
      this.bp1 += f * hpv;
      s += this.bp1 * c.bodyMix;
      // стук дизеля
      if (this.clickEnv > 0.001) {
        s += (this.rand() * 2 - 1) * this.clickEnv * 0.5;
        this.clickEnv *= this.clickDecay;
      }
      // вой турбины / шестерён
      if (c.whine > 0) {
        this.whine += twoPiSr * (rpm * 0.9 + 1200 * boost);
        s += Math.sin(this.whine) * c.whine * (0.15 + boost) * 0.05;
      }
      // DC-фильтр и мягкое ограничение
      const hpOut = s - this.hpIn + 0.995 * this.hp;
      this.hpIn = s; this.hp = hpOut;
      const v = Math.tanh(hpOut * c.drive) * gain * c.level;
      for (let ch = 0; ch < out.length; ch++) out[ch][n] = v;
    }
    return true;
  }
}

registerProcessor('engine-processor', EngineProcessor);
