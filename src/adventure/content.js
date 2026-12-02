// Содержимое приключения: события, экспедиции, артефакты, цены.
import { heightAt, LANDMARKS, worldId } from '../world/height.js';
import { buildTaigaContent } from '../worlds/taigaContent.js';
import { buildJungleContent } from '../worlds/jungleContent.js';
import { buildMoscowContent } from '../worlds/moscowContent.js';
import { mulberry32 } from '../world/noise.js';

export const PRICES = {
  cars: { raid: 0, buggy: 22000, truck: 30000, gt: 42000, trophy: 28000, hatch: 18000, monster: 55000, hauler: 48000, super: 120000, gtv12: 160000, hyper: 250000 },
  // цена за каждый вариант тюнинга (индекс варианта → цена); 0 — бесплатно/стоковое
  parts: {
    engine: [0, 4000, 9000, 16000], intake: [0, 1500, 3000], exhaust: [0, 1800, 3500, 6000], turbo: [0, 6000, 9000, 12000, 8000],
    revs: [0, 2500, 5000], cooling: [0, 2000, 3500], nitro: [1000, 0, 4000],
    gearbox: [0, 3000, 5500, 9000], clutch: [0, 2000, 4000], diff: [0, 2500, 3000],
    susp: [3000, 0, 3500], tires: [2000, 2500, 2500, 2000, 3500, 5000, 3000], tireWidth: [500, 0, 1500], rims: [0, 1500, 3000],
    brakes: [0, 2500, 5000, 9000], weight: [0, 3000, 6000, 10000, 15000], cage: [0, 3000],
    splitter: [0, 2000, 4000], wing: [0, 1500, 3500, 6000],
  },
};

const lm = (id) => LANDMARKS.find((l) => l.id === id);

// поиск ровного места рядом с точкой (для радаров, трамплинов, дрифт-зон)
export function flatSpot(x, z, radius = 200, seed = 1) {
  const rnd = mulberry32(seed);
  let best = { x, z, yaw: 0, slope: 1e9 };
  for (let i = 0; i < 120; i++) {
    const px = x + (rnd() - 0.5) * 2 * radius, pz = z + (rnd() - 0.5) * 2 * radius;
    const yaw = rnd() * Math.PI * 2;
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    let s = 0, h0 = heightAt(px, pz);
    for (let d = -60; d <= 60; d += 15) s += Math.abs(heightAt(px + dx * d, pz + dz * d) - h0);
    for (let d = -12; d <= 12; d += 6) s += Math.abs(heightAt(px - dz * d, pz + dx * d) - h0) * 1.5;
    if (s < best.slope) best = { x: px, z: pz, yaw, slope: s };
  }
  return best;
}

function gatesAlong(points, spacing = 140, seed = 3, wiggle = 50) {
  const rnd = mulberry32(seed);
  const gates = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(len / spacing));
    for (let k = 1; k <= n; k++) {
      const t = k / n;
      const nx = -(bz - az) / len, nz = (bx - ax) / len;
      const wig = (i === points.length - 2 && k === n) ? 0 : (rnd() - 0.5) * wiggle;
      const x = ax + (bx - ax) * t + nx * wig, z = az + (bz - az) * t + nz * wig;
      gates.push({ x, z });
    }
  }
  for (let i = 0; i < gates.length; i++) {
    const a = i === 0 ? { x: points[0][0], z: points[0][1] } : gates[i - 1], b = gates[i];
    b.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  }
  return gates;
}

function routeLen(start, gates) {
  let L = 0, p = start;
  for (const g of gates) { L += Math.hypot(g.x - p.x, g.z - p.z); p = g; }
  return L;
}

export function sprint(id, name, desc, pts, seed, wiggle = 50, spacing = 140) {
  const start = { x: pts[0][0], z: pts[0][1], yaw: Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) };
  const gates = gatesAlong(pts, spacing, seed, wiggle);
  const L = routeLen(start, gates);
  return { id, type: 'sprint', name, desc, ...start, gates, length: L,
    medals: [Math.round(L / 13 + 8), Math.round(L / 16.5 + 5), Math.round(L / 20.5 + 3)] }; // бронза, серебро, золото (сек)
}

let CACHE = null;
export function buildContent() {
  if (CACHE) return CACHE;
  if (worldId === 'taiga') return (CACHE = finalize(buildTaigaContent({ sprint, flatSpot })));
  if (worldId === 'jungle') return (CACHE = finalize(buildJungleContent({ sprint, flatSpot })));
  if (worldId === 'moscow') return (CACHE = finalize(buildMoscowContent({ sprint, flatSpot })));
  return (CACHE = finalize(buildDesertContent()));
}
function finalize(c) { for (const e of c.events) e.y = heightAt(e.x, e.z); return c; }

function buildDesertContent() {
  const O = lm('oasis'), R = lm('ruins'), S = lm('station'), A = lm('arch'), W = lm('wreck'), C = lm('camp');
  const events = [];
  events.push(sprint('s_oasis', 'Спринт к оазису', 'Ворота через барханы от фестиваля до оазиса.', [[40, 30], [300, 160], [560, 420], [O.x - 120, O.z - 40]], 11));
  events.push(sprint('s_ruins', 'Тропа руин', 'Вдоль гребней дюн к древним колоннам.', [[-60, 60], [-380, 240], [-760, 300], [R.x + 140, R.z - 20]], 12));
  events.push(sprint('s_station', 'Заправочный рывок', 'Быстрый маршрут по гравийным равнинам.', [[30, -60], [180, -480], [320, -900], [S.x - 30, S.z + 120]], 13));
  events.push(sprint('s_arch', 'Сквозь арку', 'От руин к каменной арке. Не сбейся с курса!', [[R.x + 60, R.z - 120], [-1050, -200], [-880, -620], [A.x + 30, A.z + 120]], 14));
  events.push(sprint('s_wreck', 'Курс на самолёт', 'Длинный спринт через песчаное море.', [[O.x + 140, O.z - 60], [1250, 250], [1500, -250], [W.x - 100, W.z + 60]], 15));
  events.push(sprint('s_camp', 'Ночной караван', 'К лагерю кочевников по высоким дюнам.', [[-120, 160], [-200, 600], [-320, 1050], [C.x + 60, C.z - 100]], 16));

  const traps = [[250, -250, 21], [-500, -300, 22], [1100, 900, 23], [700, -900, 24], [-900, 800, 25]];
  traps.forEach(([x, z, s], i) => {
    const f = flatSpot(x, z, 220, s);
    events.push({ id: 'trap' + i, type: 'speedtrap', name: `Радар «${['Мираж', 'Сокол', 'Самум', 'Хамсин', 'Сирокко'][i]}»`, desc: 'Пролети мимо камеры как можно быстрее.', x: f.x, z: f.z, yaw: f.yaw, medals: [100, 130, 160] });
  });
  const drifts = [[-150, -150, 31], [600, 250, 32], [-700, -1250, 33]];
  drifts.forEach(([x, z, s], i) => {
    const f = flatSpot(x, z, 200, s);
    events.push({ id: 'drift' + i, type: 'drift', name: `Дрифт-зона ${['«Песчаный вихрь»', '«Пальмовая петля»', '«Красный каньон»'][i]}`, desc: 'Набери очки заносом за 40 секунд, не выезжая из зоны.', x: f.x, z: f.z, yaw: f.yaw, r: 75, time: 40, medals: [2500, 5500, 9500] });
  });
  const jumps = [[150, 450, 41], [-450, -650, 42], [1250, -300, 43], [-950, 1150, 44]];
  jumps.forEach(([x, z, s], i) => {
    const f = flatSpot(x, z, 220, s);
    events.push({ id: 'jump' + i, type: 'jump', name: `Трамплин «${['Верблюд', 'Скорпион', 'Ястреб', 'Звезда'][i]}»`, desc: 'Разгонись и прыгни как можно дальше.', x: f.x, z: f.z, yaw: f.yaw, medals: [25, 42, 65] });
  });

  // экспедиции — истории из нескольких шагов
  const tourist = flatSpot(-300, -1500, 200, 51);
  const black = { x: W.x + 70, z: W.z - 40 };
  // семантика шагов: text показывается, когда игрок ДОЕХАЛ до точки шага
  events.push({ id: 'ex_caravan', type: 'expedition', name: 'Пропавший караван', x: C.x - 40, z: C.z - 90, reward: 9000, xp: 1500,
    desc: 'Старейшина: «Буря увела наш караван на запад, к высоким дюнам. Ищи следы у одинокой скалы».',
    steps: [
      { x: -650, z: 1250, r: 28, text: 'Следы верблюдов! Они ведут дальше на север…' },
      { x: -1100, z: 1500, r: 28, text: 'Брошенная поклажа. Караван где-то совсем рядом, за барханом.' },
      { x: -1300, z: 1900, r: 32, text: 'Караван найден, все живы! Возвращайся в лагерь с доброй вестью.' },
      { x: C.x, z: C.z, r: 32, text: 'Старейшина: «Ты вернул нам надежду. Возьми это в знак благодарности».' },
    ] });
  events.push({ id: 'ex_water', type: 'expedition', name: 'Вода для лагеря', x: C.x + 50, z: C.z - 60, reward: 7000, xp: 1200, timeLimit: 360,
    desc: 'В лагере кончилась вода. Набери её в оазисе (остановись у воды) и привези за 6 минут.',
    steps: [
      { x: O.x, z: O.z, r: 45, stop: true, text: 'Канистры полны! Скорее обратно в лагерь.' },
      { x: C.x, z: C.z, r: 32, text: 'Кочевники: «Спасибо, путник! Теперь мы переживём жару».' },
    ] });
  events.push({ id: 'ex_tourist', type: 'expedition', name: 'Турист в беде', x: S.x + 40, z: S.z + 60, reward: 8000, xp: 1400, timeLimit: 480,
    desc: 'Сигнал SOS у столовых гор на юго-западе. Найди застрявшую машину и остановись рядом.',
    steps: [
      { x: tourist.x, z: tourist.z, r: 25, stop: true, text: 'Турист на тросе! Довези его до заправки — там есть механик.' },
      { x: S.x, z: S.z, r: 32, text: 'Турист: «Я думал, мне конец! Спасибо, вот всё, что у меня есть».' },
    ] });
  events.push({ id: 'ex_blackbox', type: 'expedition', name: 'Чёрный ящик', x: W.x - 60, z: W.z + 80, reward: 10000, xp: 1800,
    desc: 'Говорят, бортовой самописец всё ещё лежит в песке у хвоста самолёта. Найди его.',
    steps: [
      { x: black.x, z: black.z, r: 18, stop: true, text: 'Самописец у тебя! Учёные ждут его в древних руинах.' },
      { x: R.x, z: R.z, r: 38, text: 'Учёный: «Невероятно! Он ответит на все вопросы. Вы настоящий исследователь».' },
    ] });

  // артефакты по пустыне
  const rnd = mulberry32(777);
  const artifacts = [];
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, d = 250 + Math.pow(rnd(), 0.8) * 2100;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    artifacts.push({ id: 'art' + i, x, z, name: ['Скарабей', 'Древняя монета', 'Бронзовая лампа', 'Глиняная табличка', 'Амулет'][i % 5] });
  }

  for (const e of events) if (e.id === 'ex_tourist') e.showTourist = true; else if (e.id === 'ex_blackbox') e.showBlackbox = true;
  return { events, artifacts, hub: { x: 0, z: 0, garage: { x: -22, z: -14 } }, tourist, blackbox: { x: lm('wreck').x + 70, z: lm('wreck').z - 40 } };
}

export const TYPE_INFO = {
  sprint: { label: 'Спринт', color: 0xffa640, icon: '🏁' },
  speedtrap: { label: 'Радар скорости', color: 0x4fc3ff, icon: '📸' },
  drift: { label: 'Дрифт-зона', color: 0xff5ac8, icon: '🌀' },
  jump: { label: 'Трамплин', color: 0x7dff7a, icon: '🪂' },
  expedition: { label: 'Экспедиция', color: 0xffe066, icon: '🧭' },
};
