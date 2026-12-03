// Машины, их характеристики и тюнинг.

export const DRIVE = {
  '2WD': { name: '2WD', label: '2WD — задний привод', front: 0, low: false },
  '4H': { name: '4H', label: '4H — полный привод', front: 0.45, low: false },
  '4L': { name: '4L', label: '4L — понижающая', front: 0.45, low: true },
  'AWD': { name: 'AWD', label: 'AWD — постоянный полный', front: 0.4, low: false },
};

// Шины: множители сцепления по поверхностям и сопротивления качению на песке
export const TIRES = [
  { id: 'AT', name: 'Всесезонные', sand: 1.0, gravel: 1.0, rock: 1.0, crr: 1.0, mud: 1.0, snow: 1.0, road: 1.0 },
  { id: 'SAND', name: 'Песчаные', sand: 1.22, gravel: 0.86, rock: 0.82, crr: 0.72, mud: 0.85, snow: 0.9, road: 0.85 },
  { id: 'MT', name: 'Грязевые', sand: 1.08, gravel: 1.1, rock: 1.12, crr: 1.12, mud: 1.35, snow: 1.15, road: 0.92 },
  { id: 'ROAD', name: 'Дорожные', sand: 0.8, gravel: 1.18, rock: 1.22, crr: 1.35, mud: 0.7, snow: 0.72, road: 1.25 },
  { id: 'SEMI', name: 'Полуслики', sand: 0.72, gravel: 1.1, rock: 1.25, crr: 1.45, mud: 0.6, snow: 0.6, road: 1.36 },
  { id: 'SLICK', name: 'Слики', sand: 0.6, gravel: 0.95, rock: 1.2, crr: 1.55, mud: 0.45, snow: 0.4, road: 1.48 },
  { id: 'WINTER', name: 'Зимние шипы', sand: 0.9, gravel: 1.05, rock: 1.0, crr: 1.1, mud: 1.15, snow: 1.55, road: 0.95, ice: 3.2 },
];

// Детали (покупаются в гараже). group — вкладка гаража.
export const TUNING = [
  { key: 'engine', group: 'engine', name: 'Прошивка', options: ['Сток', 'Stage 1', 'Stage 2', 'Stage 3'], hint: 'Мощность +12 / +25 / +40%' },
  { key: 'intake', group: 'engine', name: 'Впуск', options: ['Сток', 'Спорт', 'Холодный'], hint: 'Мощность +4 / +7%' },
  { key: 'exhaust', group: 'engine', name: 'Выхлоп', options: ['Сток', 'Спорт', 'Прямоток', 'Гоночный'], hint: 'Мощность до +9%, громче, с хлопками' },
  { key: 'turbo', group: 'engine', name: 'Наддув', options: ['Нет', 'Малая турбина', 'Большая турбина', 'Битурбо', 'Компрессор'], hint: 'Малая — подхват с низов, большая — мощь с ямой, компрессор — без задержки и с воем' },
  { key: 'revs', group: 'engine', name: 'Отсечка', options: ['Сток', '+500', '+1000'], hint: 'Крутится выше — дольше на передаче' },
  { key: 'cooling', group: 'engine', name: 'Охлаждение', options: ['Сток', 'Интеркулер', 'Интеркулер + масло'], hint: 'В жару (пустыня, джунгли) мотор не теряет мощность' },
  { key: 'nitro', group: 'engine', name: 'Нитро', options: ['Малый', 'Стандарт', 'Большой'], hint: 'Объём баллона' },
  { key: 'gearbox', group: 'trans', name: 'Коробка', options: ['Сток', '5 ст. длинная', '6 ст. спорт', '7 ст. гоночная'], hint: 'Число передач и скорость переключения' },
  { key: 'clutch', group: 'trans', name: 'Сцепление', options: ['Сток', 'Лёгкий маховик', 'Гоночное'], hint: 'Мотор быстрее набирает обороты, быстрее переключения' },
  { key: 'diff', group: 'trans', name: 'Дифференциал', options: ['Открытый', 'Самоблок', 'Блокированный'], hint: 'Самоблок — тянет, даже если колесо в воздухе; блок — для бездорожья и дрифта' },
  { key: 'susp', group: 'chassis', name: 'Подвеска', options: ['Спорт', 'Стандарт', 'Ралли'], hint: 'Спорт — ниже и жёстче, ралли — выше и мягче' },
  { key: 'tires', group: 'chassis', name: 'Шины', options: TIRES.map((t) => t.name), hint: 'Слики — лучшие на асфальте, шипы — на снегу и льду' },
  { key: 'tireWidth', group: 'chassis', name: 'Ширина шин', options: ['Узкие', 'Стандарт', 'Широкие'], hint: 'Широкие держат асфальт, узкие режут грязь и снег' },
  { key: 'rims', group: 'chassis', name: 'Размер колёс', options: ['Сток', '+1 дюйм', '+2 дюйма'], hint: 'Больше клиренс и максималка, медленнее разгон' },
  { key: 'brakes', group: 'chassis', name: 'Тормоза', options: ['Стандарт', 'Спорт', 'Гоночные', 'Карбон-керамика'], hint: 'Сила торможения +30 / +55 / +80%' },
  { key: 'weight', group: 'chassis', name: 'Облегчение', options: ['Нет', '−5%', '−10%', '−15%', '−20%'], hint: 'Легче — быстрее разгон и тормоза' },
  { key: 'cage', group: 'chassis', name: 'Каркас', options: ['Нет', 'Каркас безопасности'], hint: 'Жёстче кузов: точнее руль, +30 кг' },
  { key: 'splitter', group: 'aero', name: 'Сплиттер', options: ['Нет', 'Сплиттер', 'Гоночный'], hint: 'Прижим передней оси' },
  { key: 'wing', group: 'aero', name: 'Антикрыло', options: ['Нет', 'Спойлер', 'Антикрыло', 'Гоночное'], hint: 'Прижим задней оси, но больше сопротивление воздуха' },
];

// Настройки (бесплатные, ползунки)
export const SLIDERS = [
  { key: 'finalMul', group: 'trans', name: 'Главная пара', min: 0.8, max: 1.25, step: 0.01, def: 1, left: 'максималка', right: 'разгон', fmt: (v) => '×' + v.toFixed(2) },
  { key: 'awdFront', group: 'trans', name: 'Тяга на перед', min: 0.1, max: 0.7, step: 0.05, def: null, awd: true, left: 'занос', right: 'устойчивость', fmt: (v) => Math.round(v * 100) + '%' },
  { key: 'height', group: 'chassis', name: 'Клиренс', min: -0.08, max: 0.12, step: 0.01, def: 0, left: 'ниже', right: 'выше', fmt: (v) => (v >= 0 ? '+' : '') + Math.round(v * 100) + ' см' },
  { key: 'stiff', group: 'chassis', name: 'Пружины', min: 0.6, max: 1.6, step: 0.05, def: 1, left: 'мягче', right: 'жёстче', fmt: (v) => '×' + v.toFixed(2) },
  { key: 'damp', group: 'chassis', name: 'Амортизаторы', min: 0.6, max: 1.6, step: 0.05, def: 1, left: 'мягче', right: 'жёстче', fmt: (v) => '×' + v.toFixed(2) },
  { key: 'arbF', group: 'chassis', name: 'Стабилизатор перед', min: 0, max: 2, step: 0.1, def: 1, left: 'крен', right: 'недоворот', fmt: (v) => '×' + v.toFixed(1) },
  { key: 'arbR', group: 'chassis', name: 'Стабилизатор зад', min: 0, max: 2, step: 0.1, def: 1, left: 'крен', right: 'занос', fmt: (v) => '×' + v.toFixed(1) },
  { key: 'camber', group: 'chassis', name: 'Развал', min: -3.5, max: 0, step: 0.1, def: -0.8, left: 'поворот', right: 'прямая', fmt: (v) => v.toFixed(1) + '°' },
  { key: 'toe', group: 'chassis', name: 'Схождение', min: -0.4, max: 0.4, step: 0.05, def: 0, left: 'острый руль', right: 'стабильность', fmt: (v) => (v >= 0 ? '+' : '') + v.toFixed(2) + '°' },
  { key: 'bias', group: 'chassis', name: 'Баланс тормозов', min: 0.4, max: 0.75, step: 0.01, def: 0.58, left: 'зад', right: 'перед', fmt: (v) => Math.round(v * 100) + '% перед' },
  { key: 'wingAngle', group: 'aero', name: 'Угол антикрыла', min: 0, max: 1, step: 0.05, def: 0.5, left: 'скорость', right: 'прижим', fmt: (v) => Math.round(v * 30) + '°' },
];

export const RIMS = [
  { name: 'Бронза', color: 0x3b3227 },
  { name: 'Чёрный', color: 0x161616 },
  { name: 'Серебро', color: 0xb9bec4 },
  { name: 'Золото', color: 0x9a7420 },
  { name: 'Белый', color: 0xdedbd2 },
  { name: 'Красный', color: 0x8e1712 },
];

export const CARS = [
  {
    id: 'raid', name: 'Бархан Raid', brand: 'BARKHAN', number: '27', kind: 'Внедорожник',
    desc: 'Рейдовый внедорожник: надёжный, крепкий, хорош везде.',
    model: 'raid', paint: 0,
    mass: 1900, inertia: [3700, 4000, 1000], com: [0, -0.32, 0.08],
    colliders: [{ h: [0.98, 0.36, 2.25], p: [0, 0.18, 0.02] }, { h: [0.86, 0.36, 1.15], p: [0, 0.86, -0.25] }],
    wheels: [[0.86, 1.42], [-0.86, 1.42], [0.86, -1.48], [-0.86, -1.48]], wheelR: 0.43, wheelW: 0.34,
    susp: { rest: 0.42, travel: 0.34, stiff: 24, comp: 2.2, relax: 3.0 },
    engine: { peak: 560, peakRpm: 3600, width: 3400, idle: 850, redline: 6300 },
    gears: [3.9, 2.4, 1.62, 1.2, 0.94, 0.76], reverse: 3.6, final: 4.1, lowRange: 2.5,
    drive: ['2WD', '4H', '4L'], defaultDrive: 1, tires: 0,
    drag: 0.82, brake: 75, steer: 0.62, antiRoll: 26000, nitro: 9000,
    sound: { mult: 3, cut: 1, gain: 1 },
    cockpit: [0.43, 1.12, -0.12], hood: [0, 1.38, 0.9], exhaust: [0.6, -0.12, -2.48], cam: 1,
  },
  {
    id: 'buggy', name: 'Скорпион', brand: 'SCORPION', number: '11', kind: 'Багги',
    desc: 'Лёгкий багги с длинноходной подвеской. Летает по дюнам, но только задний привод.',
    model: 'buggy', paint: 5,
    mass: 950, inertia: [1100, 1250, 380], com: [0, -0.18, -0.15],
    colliders: [{ h: [0.78, 0.3, 1.95], p: [0, 0.12, -0.1] }, { h: [0.66, 0.38, 0.75], p: [0, 0.82, -0.15] }],
    wheels: [[0.92, 1.4], [-0.92, 1.4], [0.92, -1.42], [-0.92, -1.42]], wheelR: 0.42, wheelW: 0.32,
    susp: { rest: 0.6, travel: 0.46, stiff: 15, comp: 1.7, relax: 2.4 },
    engine: { peak: 270, peakRpm: 5600, width: 3600, idle: 1100, redline: 7900 },
    gears: [3.2, 2.2, 1.65, 1.35, 1.15], reverse: 3.4, final: 6.0, lowRange: 1,
    drive: ['2WD'], defaultDrive: 0, tires: 1,
    drag: 0.62, brake: 42, steer: 0.68, antiRoll: 9000, nitro: 5200,
    sound: { mult: 2, cut: 1.5, gain: 0.9 },
    cockpit: [0.33, 0.98, -0.2], hood: [0, 1.45, 0.35], exhaust: [0.25, 0.7, -2.15], cam: 0.9,
  },
  {
    id: 'truck', name: 'Мамонт 4x4', brand: 'MAMMOTH', number: '404', kind: 'Экспедиционный грузовик',
    stockTurbo: true,
    desc: 'Тяжёлый дизельный грузовик-дом на огромных колёсах. Медленный, но пройдёт всё.',
    model: 'truck', paint: 4,
    mass: 3600, inertia: [13500, 13000, 3500], com: [0, -0.2, 0.1],
    colliders: [{ h: [1.15, 0.5, 3.25], p: [0, 0.45, 0] }, { h: [1.12, 0.72, 3.1], p: [0, 1.7, -0.1] }],
    wheels: [[1.0, 1.95], [-1.0, 1.95], [1.0, -1.75], [-1.0, -1.75]], wheelR: 0.56, wheelW: 0.42,
    susp: { rest: 0.5, travel: 0.38, stiff: 22, comp: 2.4, relax: 3.2 },
    engine: { peak: 1200, peakRpm: 1800, width: 2100, idle: 650, redline: 3700 },
    gears: [4.8, 2.9, 1.9, 1.4, 1.0, 0.8], reverse: 4.5, final: 4.6, lowRange: 2.7,
    drive: ['2WD', '4H', '4L'], defaultDrive: 1, tires: 2,
    drag: 2.0, brake: 145, steer: 0.55, antiRoll: 60000, nitro: 15000,
    sound: { mult: 2, cut: 0.6, gain: 1.15 },
    cockpit: [0.5, 1.62, 2.25], hood: [0, 2.25, 2.9], exhaust: [-1.05, 2.35, 1.0], cam: 1.45,
  },
  {
    id: 'gt', name: 'Мираж GT', brand: 'MIRAGE', number: '7', kind: 'Ралли-купе',
    stockTurbo: true,
    desc: 'Быстрое полноприводное купе. Летит по твёрдому, но низкое — в рыхлом песке ему тяжело.',
    model: 'gt', paint: 2,
    mass: 1350, inertia: [2300, 2500, 600], com: [0, -0.2, 0],
    colliders: [{ h: [0.95, 0.27, 2.2], p: [0, 0.1, 0] }, { h: [0.74, 0.25, 0.95], p: [0, 0.6, -0.3] }],
    wheels: [[0.86, 1.36], [-0.86, 1.36], [0.86, -1.36], [-0.86, -1.36]], wheelR: 0.38, wheelW: 0.3,
    susp: { rest: 0.3, travel: 0.24, stiff: 34, comp: 2.4, relax: 3.2 },
    engine: { peak: 500, peakRpm: 4800, width: 3700, idle: 900, redline: 7800 },
    gears: [3.4, 2.3, 1.75, 1.38, 1.12, 0.92], reverse: 3.4, final: 5.0, lowRange: 1,
    drive: ['AWD'], defaultDrive: 0, tires: 3,
    drag: 0.7, brake: 70, steer: 0.6, antiRoll: 24000, nitro: 8000,
    sound: { mult: 3, cut: 1.7, gain: 0.95 },
    cockpit: [0.38, 0.82, -0.35], hood: [0, 0.95, 0.85], exhaust: [0.35, -0.08, -2.3], cam: 0.85,
  },
  {
    id: 'trophy', name: 'Сайгак Трофи', brand: 'SAIGAK', number: '88', kind: 'Трофи-трак',
    desc: 'Пикап для пустынных марафонов: длинная подвеска, V8 и бешеная скорость по дюнам.',
    model: 'trophy', paint: 7,
    mass: 2300, inertia: [5200, 5600, 1400], com: [0, -0.3, -0.1],
    colliders: [{ h: [1.0, 0.38, 2.6], p: [0, 0.25, 0] }, { h: [0.85, 0.38, 0.9], p: [0, 0.95, 0.15] }],
    wheels: [[0.98, 1.6], [-0.98, 1.6], [0.98, -1.6], [-0.98, -1.6]], wheelR: 0.47, wheelW: 0.36,
    susp: { rest: 0.62, travel: 0.5, stiff: 16, comp: 1.9, relax: 2.6 },
    engine: { peak: 720, peakRpm: 4200, width: 3600, idle: 800, redline: 6800 },
    gears: [3.3, 2.2, 1.6, 1.25, 1.0, 0.82], reverse: 3.4, final: 4.0, lowRange: 2.3,
    drive: ['2WD', '4H', '4L'], defaultDrive: 0, tires: 1,
    drag: 1.0, brake: 90, steer: 0.6, antiRoll: 22000, nitro: 10000,
    sound: { mult: 3, cut: 1, gain: 1 },
    cockpit: [0.45, 1.32, 0.05], hood: [0, 1.58, 1.0], exhaust: [0.7, 0.2, -2.75], cam: 1.12,
  },
  {
    id: 'hatch', name: 'Искра R5', brand: 'ISKRA', number: '5', kind: 'Ралли-хэтчбек',
    stockTurbo: true,
    desc: 'Маленький полноприводный хэтчбек с турбомотором. Вёрткий, лёгкий, обожает гравий.',
    model: 'hatch', paint: 1,
    mass: 1180, inertia: [1700, 1900, 450], com: [0, -0.2, 0.1],
    colliders: [{ h: [0.88, 0.3, 1.95], p: [0, 0.12, 0] }, { h: [0.75, 0.3, 0.9], p: [0, 0.62, -0.3] }],
    wheels: [[0.8, 1.25], [-0.8, 1.25], [0.8, -1.25], [-0.8, -1.25]], wheelR: 0.36, wheelW: 0.26,
    susp: { rest: 0.32, travel: 0.26, stiff: 30, comp: 2.4, relax: 3.2 },
    engine: { peak: 430, peakRpm: 4300, width: 3500, idle: 950, redline: 7800 },
    gears: [3.2, 2.2, 1.7, 1.36, 1.12, 0.95], reverse: 3.3, final: 4.6, lowRange: 1,
    drive: ['AWD'], defaultDrive: 0, tires: 0,
    drag: 0.62, brake: 62, steer: 0.66, antiRoll: 20000, nitro: 6500,
    sound: { mult: 2, cut: 1.6, gain: 0.9 },
    cockpit: [0.36, 0.9, -0.2], hood: [0, 1.0, 0.75], exhaust: [0.3, -0.1, -2.05], cam: 0.82,
  },
  {
    id: 'monster', name: 'Голиаф', brand: 'GOLIATH', number: '1', kind: 'Монстр-трак',
    desc: 'Колёса в человеческий рост и 1700 Н·м. Переезжает всё, что видит. Высокий — береги от опрокидывания.',
    model: 'monster', paint: 5,
    mass: 4200, inertia: [9500, 9000, 4200], com: [0, -0.15, 0],
    colliders: [{ h: [1.1, 0.45, 2.4], p: [0, 0.95, 0] }, { h: [0.85, 0.35, 0.9], p: [0, 1.7, 0.1] }],
    wheels: [[1.25, 1.55], [-1.25, 1.55], [1.25, -1.55], [-1.25, -1.55]], wheelR: 0.86, wheelW: 0.68,
    susp: { rest: 0.75, travel: 0.6, stiff: 12, comp: 1.8, relax: 2.4 },
    engine: { peak: 2050, peakRpm: 3800, width: 3400, idle: 900, redline: 6200 },
    gears: [2.9, 1.9, 1.35, 1.0], reverse: 3.0, final: 4.6, lowRange: 2.0,
    drive: ['4H', '4L'], defaultDrive: 0, tires: 2,
    drag: 1.6, brake: 160, steer: 0.55, antiRoll: 50000, nitro: 16000,
    sound: { mult: 3, cut: 0.8, gain: 1.1 },
    cockpit: [0.4, 2.05, 0.35], hood: [0, 2.35, 1.2], exhaust: [0.55, 2.35, -0.4], cam: 1.6,
  },
  {
    id: 'hauler', name: 'Тайга 6×6', brand: 'TAIGA', number: '66', kind: 'Тягач 6×6',
    desc: 'Шесть ведущих колёс, понижайка и дизель-гигант. Для грязи, снега и тяжёлых грузов.',
    model: 'hauler', paint: 4,
    mass: 6500, inertia: [26000, 25000, 6000], com: [0, -0.1, 0.3],
    colliders: [{ h: [1.2, 0.55, 3.6], p: [0, 0.55, 0] }, { h: [1.15, 0.6, 1.0], p: [0, 1.65, 2.4] }],
    wheels: [[1.08, 2.55], [-1.08, 2.55], [1.08, -0.9], [-1.08, -0.9], [1.08, -2.4], [-1.08, -2.4]], wheelR: 0.62, wheelW: 0.5,
    susp: { rest: 0.5, travel: 0.36, stiff: 22, comp: 2.6, relax: 3.4 },
    engine: { peak: 2400, peakRpm: 1500, width: 1800, idle: 600, redline: 2800 },
    gears: [6.0, 3.8, 2.4, 1.6, 1.15, 0.86], reverse: 5.5, final: 5.2, lowRange: 2.8,
    drive: ['2WD', '4H', '4L'], defaultDrive: 1, tires: 2,
    drag: 2.6, brake: 260, steer: 0.5, antiRoll: 90000, nitro: 20000,
    sound: { mult: 2, cut: 0.5, gain: 1.2 },
    cockpit: [0.55, 2.08, 3.0], hood: [0, 2.65, 3.5], exhaust: [-1.15, 2.95, 1.7], cam: 1.7,
  },
  {
    id: 'super', name: 'Сокол SR', brand: 'SOKOL', number: '10', kind: 'Суперкар',
    desc: 'Среднемоторный суперкар с атмосферным V10 на 8700 об/мин. Около 340 км/ч, пронзительный вой мотора. Только для асфальта и твёрдого грунта.',
    model: 'super', paint: 1,
    mass: 1450, inertia: [2100, 2400, 560], com: [0, -0.25, -0.15],
    colliders: [{ h: [0.98, 0.25, 2.3], p: [0, 0.08, 0] }, { h: [0.6, 0.2, 0.7], p: [0, 0.55, -0.2] }],
    wheels: [[0.9, 1.42], [-0.9, 1.42], [0.92, -1.34], [-0.92, -1.34]], wheelR: 0.36, wheelW: 0.3,
    susp: { rest: 0.26, travel: 0.16, stiff: 48, comp: 3.0, relax: 3.6 },
    engine: { peak: 620, peakRpm: 6500, width: 4800, idle: 1000, redline: 8700 },
    gears: [3.1, 2.2, 1.7, 1.36, 1.12, 0.94, 0.8], reverse: 3.2, final: 4.0, lowRange: 1,
    drive: ['AWD'], defaultDrive: 0, tires: 3,
    drag: 0.42, downforce: 0.55, linDamp: 0.003, brake: 95, steer: 0.55, antiRoll: 30000, nitro: 12000,
    sound: { mult: 3, cut: 1.7, gain: 0.95 },
    cockpit: [0.36, 0.6, -0.25], hood: [0, 0.72, 0.8], exhaust: [0.12, 0.02, -2.4], cam: 0.85,
  },
  {
    id: 'gtv12', name: 'Стрела V12', brand: 'STRELA', number: '12', kind: 'Гран-туризмо V12',
    desc: 'Длинный капот и V12 спереди, задний привод. Около 360 км/ч и бархатный рёв. Зад любит срываться в занос.',
    model: 'gtv12', paint: 4,
    mass: 1700, inertia: [2600, 2900, 650], com: [0, -0.25, 0.1],
    colliders: [{ h: [0.95, 0.28, 2.4], p: [0, 0.12, 0] }, { h: [0.65, 0.22, 0.7], p: [0, 0.62, -0.6] }],
    wheels: [[0.88, 1.55], [-0.88, 1.55], [0.9, -1.32], [-0.9, -1.32]], wheelR: 0.37, wheelW: 0.3,
    susp: { rest: 0.27, travel: 0.17, stiff: 44, comp: 2.8, relax: 3.4 },
    engine: { peak: 720, peakRpm: 5800, width: 5000, idle: 850, redline: 8000 },
    gears: [3.3, 2.3, 1.75, 1.38, 1.12, 0.92, 0.78], reverse: 3.3, final: 3.4, lowRange: 1,
    drive: ['2WD'], defaultDrive: 0, tires: 3,
    drag: 0.37, downforce: 0.45, linDamp: 0.003, brake: 100, steer: 0.55, antiRoll: 30000, nitro: 13000,
    sound: { mult: 3, cut: 1.7, gain: 0.95 },
    cockpit: [0.38, 0.72, -0.4], hood: [0, 0.82, 0.9], exhaust: [0.48, 0.02, -2.45], cam: 0.88,
  },
  {
    id: 'hyper', name: 'Комета X', brand: 'KOMETA', number: '1', kind: 'Гиперкар',
    stockTurbo: true,
    desc: 'Самая быстрая машина игры: W16 с четырьмя турбинами, около 1000 л.с., полный привод и огромное антикрыло. Больше 400 км/ч.',
    model: 'hyper', paint: 0,
    mass: 1650, inertia: [2400, 2700, 620], com: [0, -0.28, -0.1],
    colliders: [{ h: [1.0, 0.24, 2.4], p: [0, 0.06, 0] }, { h: [0.5, 0.18, 0.6], p: [0, 0.5, -0.1] }],
    wheels: [[0.94, 1.5], [-0.94, 1.5], [0.96, -1.42], [-0.96, -1.42]], wheelR: 0.37, wheelW: 0.33,
    susp: { rest: 0.25, travel: 0.15, stiff: 52, comp: 3.2, relax: 3.8 },
    engine: { peak: 1100, peakRpm: 5000, width: 5600, idle: 900, redline: 7200 },
    gears: [3.2, 2.2, 1.65, 1.3, 1.06, 0.88, 0.74], reverse: 3.2, final: 3.1, lowRange: 1,
    drive: ['AWD'], defaultDrive: 0, tires: 3,
    drag: 0.33, downforce: 0.8, linDamp: 0.003, brake: 120, steer: 0.52, antiRoll: 34000, nitro: 16000,
    sound: { mult: 3, cut: 1.7, gain: 1.0 },
    cockpit: [0.36, 0.56, -0.2], hood: [0, 0.68, 0.9], exhaust: [0, 0.02, -2.5], cam: 0.85,
  },
];

export const DEFAULT_TUNE = {
  engine: 0, intake: 0, exhaust: 0, turbo: 0, revs: 0, cooling: 0, nitro: 1,
  gearbox: 0, clutch: 0, diff: 0,
  susp: 1, tires: null, tireWidth: 1, rims: 0, brakes: 0, weight: 0, cage: 0,
  splitter: 0, wing: 0,
};
for (const s of SLIDERS) DEFAULT_TUNE[s.key] = s.def;

export function tuneFor(car, saved) {
  const t = { ...DEFAULT_TUNE, ...(saved || {}) };
  if (t.tires === null || t.tires === undefined) t.tires = car.tires;
  for (const T of TUNING) t[T.key] = Math.max(0, Math.min(T.options.length - 1, t[T.key] | 0));
  for (const S of SLIDERS) if (t[S.key] !== null && t[S.key] !== undefined) t[S.key] = Math.max(S.min, Math.min(S.max, +t[S.key]));
  return t;
}

// ряд передач: от первой до последней геометрически
function gearSet(first, last, n) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(+(first * Math.pow(last / first, i / (n - 1))).toFixed(3));
  return out;
}

// Итоговые параметры машины с учётом тюнинга
export function buildParams(car, tune) {
  const t = tuneFor(car, tune);
  const engMul = [1, 1.12, 1.25, 1.4][t.engine] * [1, 1.04, 1.07][t.intake] * [1, 1.03, 1.06, 1.09][t.exhaust];
  const massMul = [1, 0.95, 0.9, 0.85, 0.8][t.weight];
  const p = structuredClone(car);
  const extra = (t.cage ? 30 : 0) + [0, 4, 8, 11][t.wing] + [0, 3, 5][t.splitter] - [0, 4, 8, 12][t.exhaust]
    - [0, 0, 4, 12][t.brakes] + [-4 * car.wheels.length / 4, 0, 8 * car.wheels.length / 4][t.tireWidth] + [0, 6, 12][t.rims];
  p.mass = car.mass * massMul + extra;
  p.inertia = car.inertia.map((v) => v * (p.mass / car.mass));
  p.engine.peak = car.engine.peak * engMul;
  p.engine.redline = car.engine.redline + [0, 500, 1000][t.revs] + (t.engine === 3 ? 300 : 0);
  p.induction = t.turbo;
  p.turbo = (t.turbo >= 1 && t.turbo <= 3) || !!car.stockTurbo;
  p.heatLoss = [0.08, 0.04, 0][t.cooling];
  // коробка
  const g0 = car.gears[0], gl = car.gears.at(-1);
  p.gears = [car.gears, gearSet(g0 * 0.95, gl * 0.9, 5), gearSet(g0 * 1.04, gl, 6), gearSet(g0 * 1.08, gl * 0.96, 7)][t.gearbox];
  p.shiftTime = [0.45, 0.4, 0.3, 0.18][t.gearbox] * [1, 0.9, 0.7][t.clutch];
  p.rpmRate = [12, 17, 22][t.clutch];
  p.final = car.final * t.finalMul;
  p.diff = t.diff;
  p.awdFront = t.awdFront;
  // подвеска
  const s = [{ rest: -0.08, stiff: 1.3, travel: -0.05, ar: 1.35 }, { rest: 0, stiff: 1, travel: 0, ar: 1 }, { rest: 0.09, stiff: 0.8, travel: 0.1, ar: 0.8 }][t.susp];
  p.susp.rest = Math.max(0.16, car.susp.rest + s.rest + t.height);
  p.susp.stiff = car.susp.stiff * s.stiff * t.stiff;
  p.susp.travel = Math.max(0.1, car.susp.travel + s.travel);
  p.susp.comp = car.susp.comp * t.damp;
  p.susp.relax = car.susp.relax * t.damp;
  const ar = car.antiRoll * s.ar * massMul * (t.cage ? 1.12 : 1);
  p.antiRoll = ar;
  p.arFront = ar * t.arbF;
  p.arRear = ar * t.arbR;
  p.camber = t.camber;
  p.toe = t.toe;
  // шины и колёса
  const tire = { ...TIRES[t.tires] };
  const wHard = [0.95, 1, 1.07][t.tireWidth], wSoft = [1.07, 1, 0.94][t.tireWidth];
  for (const k of ['road', 'rock', 'gravel']) tire[k] *= wHard;
  for (const k of ['mud', 'snow']) tire[k] *= wSoft;
  tire.crr *= [0.92, 1, 1.1][t.tireWidth];
  p.tire = tire;
  p.wheelScale = [1, 1.035, 1.07][t.rims];
  p.wheelR = car.wheelR * p.wheelScale;
  p.steerResp = (t.cage ? 1.06 : 1) * [1, 1.03, 1.06][t.rims];
  // тормоза
  p.brake = car.brake * massMul * [1, 1.3, 1.55, 1.8][t.brakes];
  p.brakeBias = t.bias;
  p.nitroCap = [0.65, 1, 1.5][t.nitro];
  // аэродинамика: прижим перед/зад (Н на (м/с)²) и сопротивление
  const base = car.downforce || 0;
  const wingK = 0.4 + 1.2 * t.wingAngle;
  p.dfFront = base * 0.45 + [0, 0.1, 0.22][t.splitter];
  p.dfRear = base * 0.55 + [0, 0.12, 0.32, 0.55][t.wing] * (t.wing ? wingK : 1);
  p.downforce = p.dfFront + p.dfRear;
  p.drag = car.drag + [0, 0.006, 0.014][t.splitter] + [0, 0.008, 0.025, 0.045][t.wing] * (t.wing ? 0.5 + t.wingAngle : 1);
  p.exhaustLvl = t.exhaust; // не путать с p.exhaust — это координаты выхлопной трубы
  p.tune = t;
  return p;
}

function torqueAt(p, rpm) {
  const e = p.engine;
  const x = (rpm - e.peakRpm) / e.width;
  let tq = e.peak * Math.max(0.42, 1 - x * x * 0.75);
  const ss = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  const ind = p.induction ?? (p.turbo ? 1 : 0);
  if (ind === 1) tq *= 1 + 0.2 * ss(e.idle * 1.4, e.redline * 0.38, rpm);
  else if (ind === 2) tq *= 1 + 0.42 * ss(e.redline * 0.4, e.redline * 0.66, rpm);
  else if (ind === 3) tq *= 1 + 0.33 * ss(e.idle * 1.4, e.redline * 0.48, rpm);
  else if (ind === 4) tq *= 1 + 0.24 * (0.4 + 0.6 * rpm / e.redline);
  return tq;
}
export { torqueAt };

// Оценка характеристик для шкал в гараже (0–10)
export function computeStats(p) {
  let power = 0;
  for (let r = p.engine.idle; r <= p.engine.redline; r += 50) power = Math.max(power, torqueAt(p, r) * r * Math.PI / 30);
  const kw = power / 1000;
  const top = Math.min(
    p.engine.redline / (p.gears.at(-1) * p.final) / 60 * 2 * Math.PI * p.wheelR,
    solveTop(power * 0.85, p.drag, p.mass),
  ) * 3.6;
  const clr = 10 * clamp01(0.32 * (p.tire.sand - 0.7) / 0.55 + 0.34 * clamp01((p.susp.rest + p.wheelR - 0.6) / 0.55)
    + 0.14 * (p.drive.includes('4L') ? 1 : p.drive.includes('AWD') || p.drive.includes('4H') ? 0.5 : 0.15) + 0.2 * clamp01(kw / (p.mass / 1000) / 220));
  const grip = (p.tire.gravel + p.tire.road) / 2 * (1 + 0.05 * Math.min(2.5, Math.abs(p.camber || 0)));
  const aero = Math.min(1, (p.downforce || 0) * 3086 / (p.mass * 9.81)); // прижим на 200 км/ч относительно веса
  const hand = 10 * clamp01(0.3 * (1 - (p.mass - 800) / 3200) + 0.25 * clamp01((p.susp.stiff - 10) / 30) + 0.3 * clamp01((grip - 0.75) / 0.6) + 0.15 * aero);
  return {
    kw, hp: kw * 1.36, top, t100: est0to100(p), dfKg: (p.downforce || 0) * 3086 / 9.81,
    speed: Math.min(10, top / 42),
    accel: Math.min(10, kw / (p.mass / 1000) / 45),
    offroad: clr, handling: hand,
  };
}
// грубая оценка разгона 0–100 км/ч на асфальте (для гаража)
function est0to100(p) {
  const share = p.drive.includes('AWD') || p.drive.includes('4H') ? 1 : 0.55;
  const mu = 1.2 * (p.tire.road || 1) * 0.85;
  let v = 0.1, t = 0, gear = 0, shifts = 0;
  const r = p.wheelR, E = p.engine;
  while (v < 27.78 && t < 30) {
    let best = 0, bg = gear;
    for (let g = gear; g < p.gears.length; g++) {
      const rpm = Math.max(E.idle, v / r * 60 / (2 * Math.PI) * p.gears[g] * p.final);
      if (rpm > E.redline) continue;
      const f = torqueAt(p, rpm) * p.gears[g] * p.final * 0.85 / r;
      if (f > best) { best = f; bg = g; }
      break;
    }
    if (best === 0 && gear < p.gears.length - 1) { gear++; shifts++; t += (p.shiftTime || 0.45) * 0.6; continue; }
    gear = bg;
    const F = Math.min(best, mu * share * p.mass * 9.81) - p.drag * v * v;
    v += F / p.mass * 0.01; t += 0.01;
  }
  return t;
}
function solveTop(P, drag, mass) {
  let lo = 0, hi = 150;
  for (let i = 0; i < 40; i++) { const v = (lo + hi) / 2; if ((drag * v * v + 0.035 * mass * 9.81) * v > P) hi = v; else lo = v; }
  return lo;
}
const clamp01 = (x) => Math.max(0, Math.min(1, x));
