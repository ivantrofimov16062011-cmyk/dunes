// Проверки физики машины без графики: node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';

await RAPIER.init();
const { PhysicsWorld } = await import('../src/world/physicsWorld.js');
const { Vehicle } = await import('../src/car/vehicle.js');
const { heightAt } = await import('../src/world/height.js');
const { CARS, buildParams, computeStats } = await import('../src/car/cars.js');
const RAID = buildParams(CARS[0], {});

function sim({ flat = false, x = 0, z = 0, params = RAID }, seconds, inputFn) {
  const pw = new PhysicsWorld();
  if (flat) {
    pw.update = () => {};
    const ground = pw.world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setTranslation(0, heightAt(0, 0) - 1, 0));
    pw.terrainHandles.add(ground.handle); // ровный песок
  } else pw.update({ x, y: 0, z });
  const v = new Vehicle(pw, { x, z, yaw: 0 }, params);
  const trace = [];
  for (let i = 0; i < seconds * 60; i++) {
    const t = i / 60;
    pw.update(v.body.translation());
    Object.assign(v.input, { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false }, inputFn(t, v));
    v.step(1 / 60, null);
    pw.world.step();
    const p = v.body.translation();
    trace.push({ t, speed: v.speed, y: p.y, ground: heightAt(p.x, p.z), gear: v.gear, upY: upY(v) });
  }
  return { v, trace };
}
function upY(v) { const r = v.body.rotation(); return 1 - 2 * (r.x * r.x + r.z * r.z); }

test('машина спокойно встаёт на колёса и не проваливается', () => {
  const { v, trace } = sim({}, 3, () => ({}));
  const last = trace.at(-1);
  assert.ok(v.wheelContact.every(Boolean), 'все 4 колеса на земле');
  assert.ok(last.y - last.ground > 0.5 && last.y - last.ground < 1.1, `высота кузова ${(last.y - last.ground).toFixed(2)}`);
  assert.ok(Math.abs(last.speed) < 0.3, 'стоит на месте');
  assert.ok(last.upY > 0.97, 'стоит ровно');
});

test('разгон 0–100 км/ч быстрее 9 с, максималка > 140 км/ч', () => {
  const { trace } = sim({ flat: true }, 25, () => ({ throttle: 1 }));
  const hit = trace.find((s) => s.speed * 3.6 >= 100);
  assert.ok(hit, 'дошли до 100');
  assert.ok(hit.t < 9, `0-100 за ${hit.t.toFixed(1)} с`);
  const max = Math.max(...trace.map((s) => s.speed)) * 3.6;
  assert.ok(max > 140 && max < 230, `максималка ${max.toFixed(0)}`);
  assert.ok(Math.max(...trace.map((s) => s.gear)) >= 4, 'коробка переключается');
});

test('тормоз останавливает машину с 90 км/ч меньше чем за 6 с', () => {
  let tb = null;
  const { trace } = sim({ flat: true }, 16, (t, v) => {
    if (tb === null && v.speed * 3.6 >= 90) tb = t;
    return tb === null ? { throttle: 1 } : { brake: 1 };
  });
  const stop = trace.find((s) => tb !== null && s.t > tb && s.speed < 0.5);
  assert.ok(stop, 'остановились');
  assert.ok(stop.t - tb < 6, `тормозной путь по времени ${(stop.t - tb).toFixed(1)} с`);
});

test('задний ход ограничен по скорости', () => {
  const { trace } = sim({ flat: true }, 8, () => ({ brake: 1 }));
  const min = Math.min(...trace.map((s) => s.speed)) * 3.6;
  assert.ok(min < -10 && min > -45, `задний ход ${min.toFixed(0)} км/ч`);
});

test('поворот: машина меняет курс и не переворачивается', () => {
  const { v, trace } = sim({ flat: true }, 10, (t, veh) => ({ throttle: veh.speed < 12 ? 0.7 : 0.1, steer: t > 3 ? 1 : 0 }));
  assert.ok(trace.every((s) => s.upY > 0.8), 'не перевернулась');
  const r = v.body.rotation();
  const yaw = Math.atan2(2 * (r.w * r.y + r.x * r.z), 1 - 2 * (r.y * r.y + r.x * r.x));
  assert.ok(Math.abs(yaw) > 0.5, 'курс изменился');
});

test('спущенные шины дают больше сцепления на песке', () => {
  const run = (p) => sim({ flat: true }, 4, (t, v) => { if (t === 0) v.setTirePressure(p); return { throttle: 1 }; });
  const hard = run(2.6), soft = run(1.0);
  assert.equal(soft.v.wheelSurface[0], 0, 'едем по песку');
  const dist = (r) => r.trace.reduce((a, s) => a + s.speed / 60, 0);
  assert.ok(dist(soft) > dist(hard), `спущенные ${dist(soft).toFixed(1)} м против накачанных ${dist(hard).toFixed(1)} м`);
});

test('физика не «взрывается» при езде по дюнам', () => {
  const { trace } = sim({}, 20, (t) => ({ throttle: 1, steer: Math.sin(t * 0.7) * 0.6 }));
  for (const s of trace) {
    assert.ok(Number.isFinite(s.y) && Number.isFinite(s.speed), 'числа конечны');
    assert.ok(s.y - s.ground > -1.5, 'не проваливаемся сквозь песок');
    assert.ok(Math.abs(s.speed) < 80, 'нет безумных скоростей');
  }
});

for (const car of CARS) {
  test(`${car.name}: стоит, едет и не разваливается на дюнах`, () => {
    const params = buildParams(car, {});
    const settle = sim({ params }, 3, () => ({}));
    assert.ok(settle.v.wheelContact.every(Boolean), 'все колёса на земле');
    assert.ok(settle.trace.at(-1).upY > 0.97, 'стоит ровно');
    const { trace } = sim({ params }, 15, (t) => ({ throttle: 1, steer: Math.sin(t * 0.7) * 0.5 }));
    for (const s of trace) {
      assert.ok(Number.isFinite(s.y) && s.y - s.ground > -1.5, 'не проваливается');
      assert.ok(Math.abs(s.speed) < 80, 'без безумных скоростей');
    }
    assert.ok(Math.max(...trace.map((s) => s.speed)) > 8, 'реально едет');
  });
}

test('у машин разные характеристики', () => {
  const st = Object.fromEntries(CARS.map((c) => [c.id, computeStats(buildParams(c, {}))]));
  assert.ok(st.gt.top > st.truck.top, 'купе быстрее грузовика');
  assert.ok(st.buggy.offroad > st.gt.offroad, 'багги проходимее купе');
  assert.ok(st.gt.handling > st.truck.handling, 'купе управляемее грузовика');
});

test('тюнинг двигателя ускоряет разгон, облегчение снижает массу', () => {
  const t100 = (tune) => {
    const { trace } = sim({ flat: true, params: buildParams(CARS[0], tune) }, 15, () => ({ throttle: 1 }));
    return trace.find((s) => s.speed * 3.6 >= 100)?.t ?? 99;
  };
  const stock = t100({}), tuned = t100({ engine: 3, turbo: 1, weight: 2 });
  assert.ok(tuned < stock - 0.5, `сток ${stock.toFixed(1)} с, тюнинг ${tuned.toFixed(1)} с`);
  assert.ok(buildParams(CARS[0], { weight: 2 }).mass < CARS[0].mass);
});
