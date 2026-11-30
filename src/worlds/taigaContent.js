// События Тайги: снежные ралли, радары на лесовозках, дрифт на льду, трамплины, грузовые экспедиции.
import { LANDMARKS } from './taiga.js';
import { mulberry32 } from '../world/noise.js';

export function buildTaigaContent({ sprint, flatSpot }) {
  const L = (id) => LANDMARKS.find((l) => l.id === id);
  const S = L('sawmill'), T = L('tower'), M = L('mine'), Me = L('meteo'), G = L('geo'), K = L('lake');
  const events = [];
  events.push(sprint('tg_s1', 'Лесовозная гонка', 'По грязной дороге от лагеря к лесопилке.', [[30, 20], [180, -90], [420, -260], [S.x - 60, S.z + 40]], 101));
  events.push(sprint('tg_s2', 'Снежный перевал', 'Вверх к ретранслятору — скользко и круто.', [[-40, -30], [-260, -220], [-560, -520], [T.x + 50, T.z + 60]], 102));
  events.push(sprint('tg_s3', 'Шахтёрский тракт', 'Через лес и броды к старой шахте.', [[-20, 40], [-160, 320], [-380, 640], [M.x + 30, M.z - 60]], 103));
  events.push(sprint('tg_s4', 'Северный маршрут', 'Длинная трасса от метеостанции к шахте.', [[Me.x + 50, Me.z + 20], [-1000, 560], [M.x - 40, M.z - 50]], 104));
  events.push(sprint('tg_s5', 'Геологическая тропа', 'От лесопилки к лагерю геологов.', [[S.x + 50, S.z - 40], [1000, -700], [1260, -1000], [G.x - 40, G.z + 40]], 105));
  [[380, 160, 121], [-420, 60, 122], [1000, -700, 123], [-160, 320, 124]].forEach(([x, z, s], i) => {
    const f = flatSpot(x, z, 60, s);
    events.push({ id: 'tg_trap' + i, type: 'speedtrap', name: `Радар «${['Кедр', 'Соболь', 'Буран', 'Лось'][i]}»`, desc: 'Пролети мимо камеры как можно быстрее.', x: f.x, z: f.z, yaw: f.yaw, medals: [70, 95, 120] });
  });
  events.push({ id: 'tg_drift', type: 'drift', name: 'Дрифт на льду', desc: 'Ледяное озеро — идеальное место для заносов. 40 секунд!', x: K.x, z: K.z, yaw: 0, r: 110, time: 40, medals: [3500, 7500, 12500] });
  [[260, 520, 131], [-760, -200, 132]].forEach(([x, z, s], i) => {
    const f = flatSpot(x, z, 200, s);
    events.push({ id: 'tg_jump' + i, type: 'jump', name: `Трамплин «${['Медведь', 'Рысь'][i]}»`, desc: 'Разгонись по снегу и прыгни как можно дальше.', x: f.x, z: f.z, yaw: f.yaw, medals: [20, 35, 55] });
  });
  const stuck = { x: -420, z: 760 };
  events.push({ id: 'tg_ex_logs', type: 'expedition', name: 'Лес для лесопилки', x: 40, z: -30, reward: 9000, xp: 1500, timeLimit: 600,
    desc: 'Бригадир: «Лесопилка встала! Забери брёвна на лесосеке у северного склона и привези к нам за 10 минут». Лучше взять тягач 6×6.',
    steps: [
      { x: -560, z: -520, r: 30, stop: true, text: 'Брёвна погружены. Осторожно — тяжёлый груз! Вези на лесопилку.' },
      { x: S.x, z: S.z, r: 35, text: 'Бригадир: «Вот это рейс! Пилы снова работают».' },
    ] });
  events.push({ id: 'tg_ex_stuck', type: 'expedition', name: 'Застрявший лесовоз', x: -40, z: 60, reward: 8500, xp: 1400, showTourist: true,
    desc: 'Водитель лесовоза застрял в грязи по дороге к шахте. Найди его и останься рядом, чтобы зацепить трос.',
    steps: [
      { x: stuck.x, z: stuck.z, r: 22, stop: true, text: 'Трос зацеплен! Отбуксируй лесовоз обратно в лагерь.' },
      { x: 0, z: 0, r: 35, text: 'Водитель: «Без тебя я бы до весны там стоял! Держи на бензин».' },
    ] });
  events.push({ id: 'tg_ex_radio', type: 'expedition', name: 'Связь с большой землёй', x: Me.x + 40, z: Me.z - 30, reward: 11000, xp: 1900,
    desc: 'Метеорологи потеряли связь. Поднимись к ретранслятору на горе и перезапусти его.',
    steps: [
      { x: T.x, z: T.z, r: 30, stop: true, text: 'Ретранслятор перезапущен, огонёк мигает! Возвращайся к метеорологам.' },
      { x: Me.x, z: Me.z, r: 30, text: 'Метеоролог: «Связь есть! И прогноз — метель к ночи. Спасибо тебе!»' },
    ] });
  events.push({ id: 'tg_ex_geo', type: 'expedition', name: 'Припасы геологам', x: 60, z: 40, reward: 10000, xp: 1700, timeLimit: 540,
    desc: 'У геологов кончаются продукты, а с севера идёт метель. Довези припасы за 9 минут.',
    steps: [
      { x: S.x, z: S.z, r: 35, stop: true, text: 'Ящики с припасами загружены на лесопилке. Теперь — к геологам!' },
      { x: G.x, z: G.z, r: 32, text: 'Геологи: «Ура, тушёнка! Ты наш герой».' },
    ] });
  const rnd = mulberry32(919);
  const artifacts = [];
  for (let i = 0; i < 30; i++) {
    const a = rnd() * Math.PI * 2, d = 250 + Math.pow(rnd(), 0.8) * 2000;
    artifacts.push({ id: 'tg_art' + i, x: Math.cos(a) * d, z: Math.sin(a) * d, name: ['Старая рация', 'Компас', 'Ледоруб', 'Карта геологов', 'Фонарь'][i % 5] });
  }
  return { events, artifacts, hub: { x: 0, z: 0, garage: { x: -22, z: -14 } }, tourist: stuck };
}
