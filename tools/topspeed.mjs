// Разгон одной машины на ровном твёрдом покрытии: скорость, передача, обороты по времени.
// node tools/topspeed.mjs hyper [секунд]
import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const { PhysicsWorld } = await import('../src/world/physicsWorld.js');
const { Vehicle } = await import('../src/car/vehicle.js');
const { CARS, buildParams } = await import('../src/car/cars.js');
const id = process.argv[2] || 'hyper', sec = +(process.argv[3] || 60);
const p = buildParams(CARS.find((c) => c.id === id), process.argv[4] ? JSON.parse(process.argv[4]) : {});
const pw = new PhysicsWorld();
pw.update = () => {};
pw.world.createCollider(RAPIER.ColliderDesc.cuboid(20000, 1, 20000).setTranslation(0, -1, 0));
const v = new Vehicle(pw, { x: 0, z: 0 }, p);
let t100 = null, t200 = null, t300 = null;
for (let i = 0; i < sec * 60; i++) {
  const t = i / 60;
  Object.assign(v.input, { throttle: 1, brake: 0, steer: 0 });
  v.step(1 / 60, null); pw.world.step();
  const k = v.speed * 3.6;
  if (t100 === null && k > 100) t100 = t; if (t200 === null && k > 200) t200 = t; if (t300 === null && k > 300) t300 = t;
  if (i % 300 === 0) console.log(`t=${t.toFixed(0)}s ${k.toFixed(0)} км/ч, передача ${v.gear}, ${v.rpm.toFixed(0)} об/мин`);
}
console.log(`0-100 ${t100?.toFixed(1)} с, 0-200 ${t200?.toFixed(1)} с, 0-300 ${t300?.toFixed(1)} с, итог ${(v.speed * 3.6).toFixed(0)} км/ч`);
