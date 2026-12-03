// Трафик Москвы: машины едут, держат дистанцию, тормозят перед игроком, разлетаются от сильного удара.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

await RAPIER.init();
const H = await import('../src/world/height.js');
H.setWorld('moscow');
const { PhysicsWorld } = await import('../src/world/physicsWorld.js');
const { Traffic } = await import('../src/world/traffic.js');
const { CARS, buildParams } = await import('../src/car/cars.js');
const M = H.WORLD_MODULES.moscow;

function setup(n) {
  const scene = new THREE.Scene();
  const physics = new PhysicsWorld(null);
  const makeModel = (id) => ({ spec: buildParams(CARS.find((c) => c.id === id), {}), model: { root: new THREE.Group(), wheels: [], applyLook() {} } });
  const tr = new Traffic({ scene, physics, routes: M.trafficRoutes(), makeModel });
  tr.setDensity(n);
  return { tr, physics };
}
const step = (tr, physics, player, vel, sec) => {
  for (let i = 0; i < sec * 60; i++) { tr.update(1 / 60, player, vel); physics.world.step(); }
};

test('машины появляются вокруг игрока и едут', () => {
  const { tr, physics } = setup(20);
  const player = { x: 1290, z: -250 };
  step(tr, physics, player, { x: 0, z: 0 }, 3);
  assert.ok(tr.cars.length >= 18, `машин ${tr.cars.length}`);
  for (const c of tr.cars) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.z));
  assert.ok(tr.cars.some((c) => c.v > 5), 'кто-то едет');
});

test('в одной полосе машины не въезжают друг в друга', () => {
  const { tr, physics } = setup(40);
  const player = { x: 150, z: 900 };
  step(tr, physics, player, { x: 0, z: 0 }, 20);
  for (const a of tr.cars) for (const b of tr.cars) {
    if (a === b || a.route !== b.route || a.lane !== b.lane || a.crashed || b.crashed) continue;
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 3, 'две машины в одной точке полосы');
  }
});

test('на однополосной улице машина останавливается за игроком', () => {
  const { tr, physics } = setup(0);
  tr.setDensity(1);
  const route = tr.routes.find((r) => r.speed === 11 && r.total > 400);
  const P = tr.sample(route, 300, {});
  const off = route.offsets[0];
  const player = { x: P.x - P.dz * off, z: P.z + P.dx * off };
  // ставим машину вручную на 150 м раньше игрока
  tr.spawn = function () {
    const { model, spec } = this.getModel('hatch');
    const Q = this.sample(route, 150, {});
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(Q.x, 2, Q.z));
    this.cars.push({ id: 1, carId: 'hatch', spec, model, body, route, lane: 0, s: 150, lat: off, x: Q.x, z: Q.z, y: 2, v: 11, vmax: 11, wait: 0, crashed: 0, spin: 0 });
  };
  step(tr, physics, player, { x: 0, z: 0 }, 25);
  const c = tr.cars[0];
  assert.ok(c, 'машина есть');
  const d = Math.hypot(c.x - player.x, c.z - player.z);
  assert.ok(d > 5 && d < 20, `остановилась в ${d.toFixed(1)} м`);
  assert.ok(c.v < 1, 'стоит');
});

test('сильный удар — машина трафика становится физической', () => {
  const { tr, physics } = setup(10);
  const player = { x: 1290, z: -250 };
  step(tr, physics, player, { x: 0, z: 0 }, 2);
  const c = tr.cars.find((x) => !x.crashed);
  step(tr, physics, { x: c.x, z: c.z + 0.5 }, { x: 0, z: 30 }, 0.1);
  assert.ok(tr.cars.some((x) => x.crashed), 'есть разбитая машина');
});

test('на проспекте машина объезжает стоящего игрока по соседней полосе', () => {
  const { tr, physics } = setup(0);
  tr.setDensity(1);
  const route = tr.routes.find((r) => r.speed === 20);
  const P = tr.sample(route, 300, {});
  const off = route.offsets[0];
  const player = { x: P.x - P.dz * off, z: P.z + P.dx * off };
  tr.spawn = function () {
    if (this.cars.length) return;
    const { model, spec } = this.getModel('hatch');
    const Q = this.sample(route, 150, {});
    const body = physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(Q.x, 2, Q.z));
    this.cars.push({ id: 1, carId: 'hatch', spec, model, body, route, lane: 0, s: 150, lat: off, x: Q.x, z: Q.z, y: 2, v: 18, vmax: 18, wait: 0, crashed: 0, spin: 0 });
  };
  step(tr, physics, player, { x: 0, z: 0 }, 30);
  assert.ok(tr.cars[0].s > 320, 'проехала мимо');
});
