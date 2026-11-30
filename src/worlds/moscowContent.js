// События Москвы: гонки по Садовому кольцу и набережным, радары на проспектах, дрифт на Красной площади, доставки.
import { LANDMARKS, GARDEN, AVENUES, RIVER, RIVER_HALF, roadInfo, riverDist, spawn } from './moscow.js';
import { mulberry32 } from '../world/noise.js';

// ближайшая точка на дороге
function snap(x, z) {
  let best = { x, z, s: -1 };
  for (let r = 0; r <= 150; r += r < 30 ? 3 : 6) for (let a = 0; a < 16; a++) {
    if (best.s > 0.5 && r > 30) break;
    const px = x + Math.cos(a / 16 * Math.PI * 2) * r, pz = z + Math.sin(a / 16 * Math.PI * 2) * r;
    const ri = roadInfo(px, pz);
    const s = ri.road - r * 0.002;
    if (s > best.s && riverDist(px, pz) > RIVER_HALF + 6) best = { x: px, z: pz, s };
    if (r === 0 && ri.road > 0.9) return [px, pz];
  }
  return [best.x, best.z];
}
const ring = (a0, a1, step = 8) => {
  const pts = [];
  const n = Math.ceil(Math.abs(a1 - a0) / step);
  for (let i = 0; i <= n; i++) {
    const a = (a0 + (a1 - a0) * i / n) * Math.PI / 180;
    pts.push([GARDEN.x + Math.cos(a) * GARDEN.r, GARDEN.z + Math.sin(a) * GARDEN.r]);
  }
  return pts;
};
const lerp = ([ax, az], [bx, bz], t) => [ax + (bx - ax) * t, az + (bz - az) * t];
function along(seg, t0, t1, n) { const out = []; for (let i = 0; i <= n; i++) out.push(lerp(seg[0], seg[1], t0 + (t1 - t0) * i / n)); return out; }
// набережная: смещение от русла на (RIVER_HALF + 14)
function embankment(i0, i1, side) {
  const out = [];
  for (let i = i0; i < i1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1];
    const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len * side, nz = (bx - ax) / len * side;
    const D = RIVER_HALF + 14;
    for (let t = 0.1; t < 0.95; t += 0.2) out.push([ax + (bx - ax) * t + nx * D, az + (bz - az) * t + nz * D]);
  }
  return out;
}

export function buildMoscowContent({ sprint }) {
  const L = (id) => LANDMARKS.find((l) => l.id === id);
  const K = L('kremlin'), R = L('redsq'), C = L('mcity'), U = L('msu'), T = L('tower'), B = L('bolshoi'), KT = L('kotel');
  const S = (pts) => pts.map(([x, z]) => snap(x, z));
  const ev = [];
  ev.push(sprint('ms_s1', 'Садовое кольцо', 'Полкруга по главному кольцу Москвы — 16 полос и ни одного светофора.', S(ring(90, -90, 8)), 301, 0, 160));
  ev.push(sprint('ms_s2', 'Ночные набережные', 'Вдоль Москвы-реки мимо Кремля и высотки.', S(embankment(2, 7, -1)), 302, 0, 150));
  ev.push(sprint('ms_s3', 'К Москва-Сити', 'По проспекту прямо к небоскрёбам.', S(along(AVENUES[1], 0.05, 1, 6)), 303, 0, 160));
  ev.push(sprint('ms_s4', 'На Воробьёвы горы', 'Проспект к высотке на холмах. Финиш — у смотровой.', S(along(AVENUES[2], 0.05, 1, 6)), 304, 0, 160));
  ev.push(sprint('ms_s5', 'Северный проспект', 'Длинная прямая к телебашне. Жми газ в пол!', S(along(AVENUES[0], 0.05, 1, 8)), 305, 0, 160));
  ev.push(sprint('ms_s6', 'Восточный рывок', 'От Таганки на восток по широкому проспекту.', S(along(AVENUES[3], 0.08, 0.9, 6)), 306, 0, 160));
  // радары на проспектах — по направлению дороги
  const traps = [[AVENUES[0], 0.45, 'Тверской'], [AVENUES[1], 0.55, 'Кутузовский'], [AVENUES[3], 0.5, 'Восточный'], [AVENUES[5], 0.4, 'Южный']];
  traps.forEach(([seg, t, nm], i) => {
    const [x, z] = snap(...lerp(seg[0], seg[1], t));
    const yaw = Math.atan2(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]);
    ev.push({ id: 'ms_trap' + i, type: 'speedtrap', name: `Радар «${nm}»`, desc: 'Камера на проспекте — пронесись мимо как можно быстрее.', x, z, yaw, medals: [120, 160, 200] });
  });
  // Садовое кольцо тоже с радаром
  {
    const [x, z] = snap(GARDEN.x + GARDEN.r, GARDEN.z);
    ev.push({ id: 'ms_trap4', type: 'speedtrap', name: 'Радар «Садовое»', desc: 'Самая быстрая камера города.', x, z, yaw: Math.PI, medals: [110, 150, 190] });
  }
  ev.push({ id: 'ms_drift', type: 'drift', name: 'Дрифт на Красной площади', desc: 'Брусчатка, Кремль и собор вокруг. 40 секунд заносов!', x: R.x, z: R.z, yaw: Math.PI, r: 95, time: 40, medals: [3500, 7500, 12500] });
  ev.push({ id: 'ms_drift2', type: 'drift', name: 'Дрифт в Москва-Сити', desc: 'Крутись между небоскрёбами.', x: C.x, z: C.z, yaw: 0, r: 80, time: 40, medals: [3000, 6500, 11000] });
  // трамплины на широких проспектах
  [[AVENUES[2], 0.55, 'Лужники'], [AVENUES[4], 0.6, 'Шаболовка']].forEach(([seg, t, nm], i) => {
    const [x, z] = snap(...lerp(seg[0], seg[1], t));
    const yaw = Math.atan2(seg[1][0] - seg[0][0], seg[1][1] - seg[0][1]);
    ev.push({ id: 'ms_jump' + i, type: 'jump', name: `Трамплин «${nm}»`, desc: 'Разгонись по проспекту и прыгни как можно дальше.', x, z, yaw, medals: [25, 40, 60] });
  });
  const tourist = { x: R.x + 20, z: R.z + 60 };
  ev.push({ id: 'ms_ex_tour', type: 'expedition', name: 'Экскурсия для туриста', x: spawn.x + 30, z: spawn.z - 30, reward: 9000, xp: 1500, showTourist: true,
    desc: 'Турист заблудился у Красной площади. Забери его и отвези на смотровую площадку Воробьёвых гор.',
    steps: [
      { x: tourist.x, z: tourist.z, r: 25, stop: true, text: 'Турист в машине: «Wow, Кремль! Теперь на смотровую!»' },
      { x: U.x + 30, z: U.z - 90, r: 35, text: 'Турист: «Какой вид на город! Спасибо, это лучший день!»' },
    ] });
  ev.push({ id: 'ms_ex_city', type: 'expedition', name: 'Срочные документы', x: B.x + 30, z: B.z + 60, reward: 10000, xp: 1700, timeLimit: 300,
    desc: 'Банку в Москва-Сити срочно нужны документы из центра. 5 минут!',
    steps: [
      { x: K.x - 140, z: K.z - 230, r: 25, stop: true, text: 'Папка с документами у тебя. Гони в Сити!' },
      { x: C.x, z: C.z, r: 40, text: 'Банкир: «Успели за минуту до закрытия сделки! Держи премию».' },
    ] });
  ev.push({ id: 'ms_ex_tv', type: 'expedition', name: 'Деталь для телебашни', x: KT.x - 30, z: KT.z - 60, reward: 11000, xp: 1900, timeLimit: 420,
    desc: 'На телебашне сломался передатчик. Забери деталь у высотки на набережной и довези за 7 минут.',
    steps: [
      { x: KT.x, z: KT.z - 70, r: 25, stop: true, text: 'Деталь погружена. Теперь на север, к телебашне!' },
      { x: T.x, z: T.z + 70, r: 35, text: 'Инженер: «Эфир спасён! Вся Москва снова смотрит телевизор».' },
    ] });
  const rnd = mulberry32(929);
  const artifacts = [];
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, d = 200 + Math.pow(rnd(), 0.8) * 2100;
    const [x, z] = snap(spawn.x + Math.cos(a) * d, spawn.z + Math.sin(a) * d);
    artifacts.push({ id: 'ms_art' + i, x, z, name: ['Значок ГТО', 'Билет в метро', 'Матрёшка', 'Открытка', 'Жетон'][i % 5] });
  }
  return { events: ev, artifacts, hub: { x: spawn.x, z: spawn.z, garage: { x: spawn.x - 24, z: spawn.z + 12 } }, tourist };
}
