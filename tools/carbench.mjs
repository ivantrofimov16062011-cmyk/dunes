import RAPIER from '@dimforge/rapier3d-compat';
await RAPIER.init();
const { PhysicsWorld } = await import('../src/world/physicsWorld.js');
const { Vehicle } = await import('../src/car/vehicle.js');
const { CARS, buildParams, computeStats } = await import('../src/car/cars.js');
const { heightAt } = await import('../src/world/height.js');
function sim(p, flat, sec, fn) {
  const pw = new PhysicsWorld();
  if (flat) { pw.update = () => {}; const g = pw.world.createCollider(RAPIER.ColliderDesc.cuboid(5000, 1, 5000).setTranslation(0, heightAt(0, 0) - 1, 0)); if (flat === true) pw.terrainHandles.add(g.handle); }
  else pw.update({ x: 0, y: 0, z: 0 });
  const v = new Vehicle(pw, { x: 0, z: 0 }, p);
  let t100 = null, max = 0, minUp = 1, ride = 0;
  for (let i = 0; i < sec * 60; i++) {
    const t = i / 60; pw.update(v.body.translation()); Object.assign(v.input, { throttle: 0, brake: 0, steer: 0 }, fn(t, v)); v.step(1 / 60, null); pw.world.step();
    if (t100 === null && v.speed * 3.6 > 100) t100 = t; max = Math.max(max, v.speed * 3.6);
    const r = v.body.rotation(); minUp = Math.min(minUp, 1 - 2 * (r.x * r.x + r.z * r.z));
    if (i === 179) { const pp = v.body.translation(); ride = pp.y - heightAt(pp.x, pp.z); }
  }
  return { t100, max, minUp, ride };
}
for (const c of CARS) {
  const p = buildParams(c, {});
  const st = computeStats(p);
  const flat = sim(p, true, 30, () => ({ throttle: 1 }));
  const hard = sim(p, 'hard', process.env.LONG ? 60 : 30, () => ({ throttle: 1 }));
  const dune = sim(p, false, 20, (t) => ({ throttle: 1, steer: Math.sin(t * 0.7) * 0.5 }));
  console.log(c.id.padEnd(6), `hp=${st.hp.toFixed(0)} estTop=${st.top.toFixed(0)}`, `bars s${st.speed.toFixed(1)} a${st.accel.toFixed(1)} o${st.offroad.toFixed(1)} h${st.handling.toFixed(1)}`,
    `| flat: 0-100 ${flat.t100?.toFixed(1)}s max ${flat.max.toFixed(0)} ride ${flat.ride.toFixed(2)} | hard 0-100 ${hard.t100?.toFixed(1)}s max ${hard.max.toFixed(0)} | dunes max ${dune.max.toFixed(0)} minUp ${dune.minUp.toFixed(2)}`);
}
