// Описание миров: название, атмосфера, погода, вода, цвета пыли.
export const WORLDS = [
  {
    id: 'desert', name: 'Пустыня Бархан', icon: '🏜', desc: 'Барханы, руины, оазис и песчаные бури.',
    atmo: {}, storm: 'sand', stormName: 'песчаная буря', water: null,
    dust: { 0: 0xc8996a, 1: 0x9a8670, 2: 0x8a7a6a }, tracks: 0x6b4426, map: [[120, 230], [80, 160], [45, 95]],
  },
  {
    id: 'taiga', name: 'Тайга', icon: '🌲', desc: 'Снег, глубокая грязь, лесовозные дороги и ледяное озеро. Нужны полный привод и лебёдка.',
    atmo: { dayFog: [0.62, 0.66, 0.72], dayHorizon: [0.66, 0.7, 0.76], dayZenith: [0.22, 0.34, 0.55], stormCol: [0.78, 0.8, 0.84], stormDensity: 0.03, fogMul: 1.5, startTime: 11.5 },
    storm: 'snow', stormName: 'метель', water: 0,
    dust: { 3: 0x3d2c1c, 4: 0xe8eef5, 6: 0x5a4a30, 8: 0xdfe8f0, 7: 0xa8c0cc }, tracks: 0x2a1d12, map: [[150, 230], [150, 235], [140, 240]],
  },
  {
    id: 'jungle', name: 'Джунгли', icon: '🌴', desc: 'Влажный лес, реки, водопады и древние храмы. Тропические ливни.',
    atmo: { dayFog: [0.5, 0.6, 0.52], dayHorizon: [0.6, 0.68, 0.64], dayZenith: [0.18, 0.36, 0.6], stormCol: [0.36, 0.42, 0.4], stormDensity: 0.022, fogMul: 2.0, startTime: 9.5 },
    storm: 'rain', stormName: 'тропический ливень', water: 0,
    dust: { 3: 0x4a3420, 0: 0xc8b088, 6: 0x3a4a22, 7: 0xa0c0c0 }, tracks: 0x2e2012, map: [[40, 120], [80, 170], [30, 70]],
  },
  {
    id: 'moscow', name: 'Москва', icon: '🏙', desc: 'Кремль, Красная площадь, набережные, высотки и Москва-Сити.',
    atmo: { dayFog: [0.6, 0.62, 0.66], dayHorizon: [0.64, 0.67, 0.72], dayZenith: [0.2, 0.33, 0.58], stormCol: [0.42, 0.44, 0.48], stormDensity: 0.012, fogMul: 1.3, startTime: 17.3 },
    storm: 'rain', stormName: 'дождь', water: -3,
    dust: { 5: 0x55585c, 6: 0x4a4030 }, tracks: 0x1a1a1a, map: [[90, 150], [95, 150], [95, 150]],
  },
];
export const worldMeta = (id) => WORLDS.find((w) => w.id === id) || WORLDS[0];
export const SURFACE_NAMES = ['песок', 'гравий', 'скала', 'грязь', 'снег', 'асфальт', 'трава', 'вода', 'лёд'];
