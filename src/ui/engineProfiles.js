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
};
