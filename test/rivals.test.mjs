// Соперники проходят спринт: едут по воротам и финишируют (без графики).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';

await RAPIER.init();
const { PhysicsWorld } = await import('../src/world/physicsWorld.js');
const { RivalRace } = await import('../src/adventure/rivals.js');
const { buildContent } = await import('../src/adventure/content.js');

test('соперники доезжают спринт до финиша', () => {
  const ev = buildContent().events.find((e) => e.id === 's_oasis');
  const pw = new PhysicsWorld();
  pw.update({ x: ev.x, y: 0, z: ev.z });
  const race = new RivalRace({ scene: null, physics: pw, ev, makeModel: null, playerCarId: 'raid', seed: 1, count: 3 });
  pw.extraFoci = race.foci;
  race.running = true;
  const dt = 1 / 60;
  let maxGate = 0, recoveries = 0;
  const origRecover = race.recover.bind(race);
  race.recover = (r) => { recoveries++; origRecover(r); };
  for (let i = 0; i < 60 * 240 && race.finishOrder.length < 3; i++) {
    pw.extraFoci = race.foci;
    pw.update(race.rivals[0].curPos);
    // «игрок» идёт средним темпом — для резиновой ленты
    race.step(dt, Math.min(ev.gates.length, i * dt / 9));
    pw.world.step();
    race.afterStep();
    maxGate = Math.max(...race.rivals.map((r) => r.gate));
  }
  const times = race.rivals.map((r) => r.finished);
  console.log('gates', ev.gates.length, 'finish times', times.map((t) => t && t.toFixed(1)), 'recoveries', recoveries);
  assert.ok(race.finishOrder.length >= 2, `финишировали ${race.finishOrder.length} из 3 (макс. ворота ${maxGate}/${ev.gates.length})`);
  const best = Math.min(...times.filter((t) => t !== null));
  assert.ok(best > ev.medals[2] * 0.6 && best < ev.medals[0] * 1.8, `время лидера ${best.toFixed(1)} с при медалях ${ev.medals.join('/')}`);
});
