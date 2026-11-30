// События Джунглей.
import { LANDMARKS } from './jungle.js';
import { mulberry32 } from '../world/noise.js';

export function buildJungleContent({ sprint, flatSpot }) {
  const L = (id) => LANDMARKS.find((l) => l.id === id);
  const T = L('temple'), F = L('falls'), H = L('heads'), R = L('rcamp'), B = L('boat');
  const events = [];
  events.push(sprint('jg_s1', 'Тропа к храму', 'Грязная тропа через сельву к Храму Солнца.', [[30, -20], [260, -160], [560, -380], [T.x - 70, T.z + 60]], 201));
  events.push(sprint('jg_s2', 'Гонка к водопаду', 'Броды и корни — к Водопаду Тумана.', [[-30, -30], [-300, -200], [-620, -480], [F.x + 60, F.z + 40]], 202));
  events.push(sprint('jg_s3', 'Путь каменных голов', 'Сквозь лес к древним статуям.', [[-30, 30], [-220, 300], [-480, 600], [H.x + 50, H.z - 50]], 203));
  events.push(sprint('jg_s4', 'Речной маршрут', 'От храма к затонувшему катеру вдоль реки.', [[T.x + 60, T.z + 40], [1100, -250], [B.x - 60, B.z - 30]], 204));
  events.push(sprint('jg_s5', 'Экспедиционный спринт', 'От лагеря исследователей к катеру.', [[R.x + 40, R.z - 40], [1000, 550], [B.x - 40, B.z + 50]], 205));
  [[200, 330, 221], [-300, -200, 222], [1100, -250, 223]].forEach(([x, z, s], i) => {
    const f = flatSpot(x, z, 60, s);
    events.push({ id: 'jg_trap' + i, type: 'speedtrap', name: `Радар «${['Ягуар', 'Тукан', 'Анаконда'][i]}»`, desc: 'Пролети мимо камеры как можно быстрее.', x: f.x, z: f.z, yaw: f.yaw, medals: [75, 100, 125] });
  });
  const beach = flatSpot(1200, 300, 200, 231);
  events.push({ id: 'jg_drift', type: 'drift', name: 'Дрифт на пляже', desc: 'Песчаный берег реки — заносы 40 секунд!', x: beach.x, z: beach.z, yaw: beach.yaw, r: 70, time: 40, medals: [2500, 5500, 9500] });
  [[350, 120, 241], [-450, 380, 242], [700, 500, 243]].forEach(([x, z, s], i) => {
    const f = flatSpot(x, z, 200, s);
    events.push({ id: 'jg_jump' + i, type: 'jump', name: `Трамплин «${['Обезьяна', 'Колибри', 'Кайман'][i]}»`, desc: 'Перелети через заросли!', x: f.x, z: f.z, yaw: f.yaw, medals: [25, 42, 65] });
  });
  const lost = { x: -380, z: 980 };
  events.push({ id: 'jg_ex_idol', type: 'expedition', name: 'Золотой идол', x: R.x - 40, z: R.z - 50, reward: 10000, xp: 1700, showBlackbox: true,
    desc: 'Профессор: «В Храме Солнца спрятан золотой идол. Найди его у подножия храма и привези в лагерь!»',
    steps: [
      { x: T.x, z: T.z + 30, r: 22, stop: true, text: 'Идол у тебя! Скорее в лагерь, пока не начался ливень.' },
      { x: R.x, z: R.z, r: 30, text: 'Профессор: «Фантастика! Это открытие века!»' },
    ] });
  events.push({ id: 'jg_ex_lost', type: 'expedition', name: 'Пропавший фотограф', x: 40, z: 40, reward: 8500, xp: 1400, showTourist: true, timeLimit: 480,
    desc: 'Фотограф ушёл снимать каменные головы и не вернулся. Найди его машину за 8 минут.',
    steps: [
      { x: lost.x, z: lost.z, r: 22, stop: true, text: 'Нашёлся! Застрял в грязи. Довези его до лагеря исследователей.' },
      { x: R.x, z: R.z, r: 30, text: 'Фотограф: «Я снял тут ягуара! Но больше один не поеду…»' },
    ] });
  events.push({ id: 'jg_ex_water', type: 'expedition', name: 'Проба воды', x: -60, z: -40, reward: 9000, xp: 1500,
    desc: 'Учёным нужна проба воды из-под Водопада Тумана. Привези её в лагерь исследователей.',
    steps: [
      { x: F.x - 20, z: F.z - 10, r: 35, stop: true, text: 'Проба взята. Вези её к учёным.' },
      { x: R.x, z: R.z, r: 30, text: 'Учёный: «Чистейшая вода! Спасибо за смелость».' },
    ] });
  const rnd = mulberry32(929);
  const artifacts = [];
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, d = 250 + Math.pow(rnd(), 0.8) * 2000;
    artifacts.push({ id: 'jg_art' + i, x: Math.cos(a) * d, z: Math.sin(a) * d, name: ['Нефритовая маска', 'Золотая лягушка', 'Каменный календарь', 'Ритуальный нож', 'Перо кецаля'][i % 5] });
  }
  return { events, artifacts, hub: { x: 0, z: 0, garage: { x: -22, z: -14 } }, tourist: lost, blackbox: { x: T.x, z: T.z + 30 } };
}
