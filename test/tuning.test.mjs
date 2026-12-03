// Тюнинг: детали и настройки дают ожидаемый эффект, старые сохранения не ломаются.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CARS, buildParams, computeStats, torqueAt, TUNING, SLIDERS, tuneFor } from '../src/car/cars.js';

const gt = CARS.find((c) => c.id === 'gt');
const st = (t) => computeStats(buildParams(gt, t));

test('прошивка, впуск и выхлоп добавляют мощность', () => {
  assert.ok(st({ engine: 3 }).hp > st({}).hp * 1.35);
  assert.ok(st({ intake: 2, exhaust: 3 }).hp > st({}).hp * 1.12);
});
test('большая турбина: яма на низах, мощь на верхах', () => {
  const p0 = buildParams(gt, {}), pb = buildParams(gt, { turbo: 2 }), ps = buildParams(gt, { turbo: 1 });
  const lo = p0.engine.idle * 1.8, hi = p0.engine.redline * 0.85;
  assert.ok(torqueAt(ps, lo) > torqueAt(pb, lo), 'малая турбина подхватывает раньше');
  assert.ok(torqueAt(pb, hi) > torqueAt(ps, hi), 'большая сильнее на верхах');
});
test('коробки: 5, 6 и 7 передач, гоночная переключается быстрее', () => {
  assert.equal(buildParams(gt, { gearbox: 1 }).gears.length, 5);
  assert.equal(buildParams(gt, { gearbox: 3 }).gears.length, 7);
  assert.ok(buildParams(gt, { gearbox: 3, clutch: 2 }).shiftTime < buildParams(gt, {}).shiftTime / 2);
});
test('антикрыло: больше прижим, ниже максималка', () => {
  const a = st({}), b = st({ wing: 3, wingAngle: 1 });
  assert.ok(b.dfKg > a.dfKg + 50);
  assert.ok(b.top < a.top);
});
test('слики лучше на асфальте, шипы — на снегу', () => {
  const slick = buildParams(gt, { tires: 5 }).tire, winter = buildParams(gt, { tires: 6 }).tire, at = buildParams(gt, { tires: 0 }).tire;
  assert.ok(slick.road > at.road && slick.snow < at.snow);
  assert.ok(winter.snow > at.snow && winter.ice > 1);
});
test('облегчение снижает массу, каркас добавляет', () => {
  assert.ok(buildParams(gt, { weight: 4 }).mass < gt.mass * 0.85);
  assert.ok(buildParams(gt, { cage: 1 }).mass > gt.mass);
});
test('старые сохранения: лишние ключи игнорируются, значения в пределах', () => {
  const t = tuneFor(gt, { gearing: 2, turbo: 1, brakes: 9, camber: -99 });
  assert.equal(t.turbo, 1);
  assert.equal(t.brakes, 3);
  assert.equal(t.camber, -3.5);
  for (const T of TUNING) assert.ok(Number.isInteger(t[T.key]));
  for (const S of SLIDERS) if (S.def !== null) assert.ok(Number.isFinite(t[S.key]));
});
test('у всех машин тюнинг на максимум даёт конечные цифры', () => {
  const max = {};
  for (const T of TUNING) max[T.key] = T.options.length - 1;
  for (const c of CARS) {
    const s = computeStats(buildParams(c, max));
    assert.ok(Number.isFinite(s.hp) && Number.isFinite(s.top) && Number.isFinite(s.t100), c.id);
  }
});

test('тюнинг выхлопа не затирает координаты трубы (нужны для пламени нитро)', () => {
  for (const c of CARS) {
    const p = buildParams(c, { exhaust: 3 });
    assert.ok(Array.isArray(p.exhaust) && p.exhaust.length === 3, c.id);
    assert.equal(p.exhaustLvl, 3);
  }
});
