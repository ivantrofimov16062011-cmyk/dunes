// Голоса моторов. offsets — момент вспышки цилиндра в 4-тактном цикле (0..1 = 720° коленвала),
// banks — отдельные выпускные трубы (у V-образных моторов неравномерные интервалы дают «бульканье»).
export const ENGINE_PROFILES = {
  // Бархан: V8 с крестообразным валом — низкое неровное урчание
  raid: {
    banks: [
      { offsets: [0, 0.125, 0.375, 0.625], amps: [1, 0.95, 1, 0.9], pipeMs: 4.3, fb: 0.56, damp: 0.3 },
      { offsets: [0.25, 0.5, 0.75, 0.875], amps: [0.95, 1, 0.92, 1], pipeMs: 4.8, fb: 0.54, damp: 0.32 },
    ],
    pulseMs: 2.6, noise: 0.3, muffler: 420, mufflerThrottle: 1500, body: 92, bodyQ: 0.2, bodyMix: 0.42,
    drive: 1.9, clatter: 0, popChance: 0.03, jitter: 0.014, whine: 0, idle: 850, redline: 6300, level: 1.0,
  },
  // Скорпион: оппозитная четвёрка с неравными коллекторами — хриплое «бу-бу-бу»
  buggy: {
    banks: [
      { offsets: [0, 0.5], amps: [1, 0.86], pipeMs: 2.5, fb: 0.5, damp: 0.46 },
      { offsets: [0.27, 0.77], amps: [0.92, 1], pipeMs: 3.0, fb: 0.48, damp: 0.5 },
    ],
    pulseMs: 1.7, noise: 0.42, muffler: 900, mufflerThrottle: 2800, body: 150, bodyQ: 0.25, bodyMix: 0.3,
    drive: 2.5, clatter: 0, popChance: 0.05, jitter: 0.02, whine: 0, idle: 1100, redline: 7900, level: 0.9,
  },
  // Мамонт: рядная дизельная шестёрка с турбиной — глухой бас и стук форсунок
  truck: {
    banks: [{ offsets: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], amps: [1, 0.97, 1, 0.95, 1, 0.98], pipeMs: 6.8, fb: 0.6, damp: 0.22 }],
    pulseMs: 3.4, noise: 0.22, muffler: 300, mufflerThrottle: 900, body: 68, bodyQ: 0.18, bodyMix: 0.5,
    drive: 1.5, clatter: 0.55, popChance: 0, jitter: 0.01, whine: 0.22, idle: 650, redline: 3700, level: 1.1,
  },
  // Мираж: V6 с турбиной — резкий, звонкий на высоких оборотах, свист и хлопки
  gt: {
    banks: [
      { offsets: [0, 1 / 3, 2 / 3], amps: [1, 0.97, 1], pipeMs: 2.7, fb: 0.46, damp: 0.42 },
      { offsets: [1 / 6, 0.5, 5 / 6], amps: [0.97, 1, 0.96], pipeMs: 2.95, fb: 0.46, damp: 0.42 },
    ],
    pulseMs: 1.6, noise: 0.33, muffler: 800, mufflerThrottle: 3200, body: 135, bodyQ: 0.22, bodyMix: 0.32,
    drive: 2.1, clatter: 0, popChance: 0.06, jitter: 0.01, whine: 0.55, idle: 900, redline: 7800, level: 0.95,
  },
  // Сайгак: большой V8 с прямоточным выхлопом — громкий и раскатистый
  trophy: {
    banks: [
      { offsets: [0, 0.125, 0.375, 0.625], amps: [1, 0.92, 1, 0.94], pipeMs: 3.8, fb: 0.5, damp: 0.38 },
      { offsets: [0.25, 0.5, 0.75, 0.875], amps: [0.95, 1, 0.9, 1], pipeMs: 4.1, fb: 0.5, damp: 0.4 },
    ],
    pulseMs: 2.3, noise: 0.36, muffler: 650, mufflerThrottle: 2600, body: 105, bodyQ: 0.2, bodyMix: 0.36,
    drive: 2.3, clatter: 0, popChance: 0.07, jitter: 0.015, whine: 0, idle: 800, redline: 6800, level: 1.0,
  },
  // Искра: рядная турбо-четвёрка — звонкая, с хлопками и свистом
  hatch: {
    banks: [{ offsets: [0, 0.25, 0.5, 0.75], amps: [1, 0.95, 1, 0.97], pipeMs: 2.1, fb: 0.44, damp: 0.5 }],
    pulseMs: 1.4, noise: 0.4, muffler: 1000, mufflerThrottle: 3400, body: 170, bodyQ: 0.25, bodyMix: 0.3,
    drive: 2.4, clatter: 0, popChance: 0.09, jitter: 0.012, whine: 0.7, idle: 950, redline: 7800, level: 0.85,
  },
  // Голиаф: огромный V8 с нагнетателем — бас и вой компрессора
  monster: {
    banks: [
      { offsets: [0, 0.125, 0.375, 0.625], amps: [1, 0.9, 1, 0.92], pipeMs: 5.0, fb: 0.58, damp: 0.28 },
      { offsets: [0.25, 0.5, 0.75, 0.875], amps: [0.93, 1, 0.9, 1], pipeMs: 5.4, fb: 0.56, damp: 0.3 },
    ],
    pulseMs: 2.9, noise: 0.3, muffler: 360, mufflerThrottle: 1800, body: 80, bodyQ: 0.18, bodyMix: 0.45,
    drive: 2.2, clatter: 0, popChance: 0.05, jitter: 0.016, whine: 0.8, idle: 900, redline: 6200, level: 1.15,
  },
  // Тайга: V8-дизель грузовика — тяжёлый низкий гул и стук
  hauler: {
    banks: [
      { offsets: [0, 0.125, 0.375, 0.625], amps: [1, 0.97, 1, 0.96], pipeMs: 8.0, fb: 0.62, damp: 0.2 },
      { offsets: [0.25, 0.5, 0.75, 0.875], amps: [0.97, 1, 0.95, 1], pipeMs: 8.6, fb: 0.6, damp: 0.2 },
    ],
    pulseMs: 3.8, noise: 0.2, muffler: 260, mufflerThrottle: 700, body: 58, bodyQ: 0.16, bodyMix: 0.55,
    drive: 1.5, clatter: 0.7, popChance: 0, jitter: 0.008, whine: 0.3, idle: 600, redline: 2800, level: 1.2,
  },
  // Сокол SR: атмосферный V10, равномерные вспышки каждые 72° — пронзительный вой до 8700 об/мин
  super: {
    banks: [
      { offsets: [0, 0.2, 0.4, 0.6, 0.8], amps: [1, 0.96, 1, 0.97, 1], pipeMs: 2.2, fb: 0.42, damp: 0.5 },
      { offsets: [0.1, 0.3, 0.5, 0.7, 0.9], amps: [0.97, 1, 0.95, 1, 0.96], pipeMs: 2.35, fb: 0.42, damp: 0.5 },
    ],
    pulseMs: 1.25, noise: 0.3, muffler: 1300, mufflerThrottle: 4600, body: 190, bodyQ: 0.24, bodyMix: 0.28,
    drive: 2.7, clatter: 0, popChance: 0.08, jitter: 0.008, whine: 0.05, idle: 1000, redline: 8700, level: 0.95,
  },
  // Стрела: V12 — 12 ровных вспышек, бархатный и плотный звук, на верхах — «пение»
  gtv12: {
    banks: [
      { offsets: [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6], amps: [1, 0.97, 1, 0.96, 1, 0.98], pipeMs: 2.7, fb: 0.46, damp: 0.44 },
      { offsets: [1 / 12, 3 / 12, 5 / 12, 7 / 12, 9 / 12, 11 / 12], amps: [0.98, 1, 0.97, 1, 0.96, 1], pipeMs: 2.9, fb: 0.46, damp: 0.44 },
    ],
    pulseMs: 1.5, noise: 0.24, muffler: 1000, mufflerThrottle: 3900, body: 160, bodyQ: 0.22, bodyMix: 0.32,
    drive: 2.2, clatter: 0, popChance: 0.05, jitter: 0.006, whine: 0, idle: 850, redline: 8000, level: 1.0,
  },
  // Комета X: W16 с четырьмя турбинами — низкий мощный гул, свист турбин и «пшик» сброса
  hyper: {
    banks: [
      { offsets: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], amps: [1, 0.95, 1, 0.94, 1, 0.96, 1, 0.95], pipeMs: 3.4, fb: 0.52, damp: 0.36 },
      { offsets: [0.0625, 0.1875, 0.3125, 0.4375, 0.5625, 0.6875, 0.8125, 0.9375], amps: [0.96, 1, 0.95, 1, 0.94, 1, 0.97, 1], pipeMs: 3.7, fb: 0.5, damp: 0.38 },
    ],
    pulseMs: 2.0, noise: 0.3, muffler: 520, mufflerThrottle: 2300, body: 100, bodyQ: 0.2, bodyMix: 0.42,
    drive: 2.1, clatter: 0, popChance: 0.04, jitter: 0.01, whine: 1.0, idle: 900, redline: 7200, level: 1.1,
  },
};

// тюнинг меняет голос: выхлоп громче и звонче, с хлопками; турбины свистят, компрессор воет
export function tuneProfile(base, mods = {}) {
  const p = structuredClone(base);
  const e = mods.exhaust || 0, ind = mods.induction || 0;
  p.muffler *= [1, 1.25, 1.6, 1.9][e];
  p.mufflerThrottle *= [1, 1.15, 1.35, 1.5][e];
  p.level *= [1, 1.1, 1.22, 1.3][e];
  p.noise *= [1, 1.08, 1.18, 1.28][e];
  p.popChance += [0, 0.03, 0.08, 0.12][e];
  p.bodyMix *= [1, 0.95, 0.85, 0.78][e];
  if (ind) p.whine = Math.max(p.whine, [0, 0.6, 0.85, 0.75, 1.3][ind]);
  return p;
}
