// Проверки миров: рельеф без дыр, старт и события не в воде и не внутри домов.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../src/world/height.js';
import { worldMeta } from '../src/worlds/meta.js';

for (const id of ['desert', 'taiga', 'jungle', 'moscow']) {
  test(`мир ${id}: рельеф конечный, старт на суше`, () => {
    H.setWorld(id);
    const s = {};
    for (let x = -2500; x <= 2500; x += 125) for (let z = -2500; z <= 2500; z += 125) {
      const h = H.terrainSample(x, z, s);
      assert.ok(Number.isFinite(h), `${id} ${x},${z}`);
    }
    const sp = H.spawnPoint();
    const water = worldMeta(id).water;
    if (water !== null) assert.ok(H.heightAt(sp.x, sp.z) > water + 0.5, 'старт не в воде');
  });
}

test('Москва: события и артефакты не в реке и не внутри домов', async () => {
  H.setWorld('moscow');
  const M = H.WORLD_MODULES.moscow;
  const { buildMoscowContent } = await import('../src/worlds/moscowContent.js');
  const { sprint, flatSpot } = await import('../src/adventure/content.js');
  const c = buildMoscowContent({ sprint, flatSpot });
  const pts = [...c.events.map((e) => [e.id, e.x, e.z]), ...c.artifacts.map((a) => [a.id, a.x, a.z])];
  for (const e of c.events) if (e.steps) for (const [i, s] of e.steps.entries()) pts.push([`${e.id}@${i}`, s.x, s.z]);
  for (const e of c.events) if (e.gates) for (const [i, g] of e.gates.entries()) pts.push([`${e.id}#${i}`, g.x, g.z]);
  for (const [id, x, z] of pts) {
    assert.ok(M.riverDist(x, z) > M.RIVER_HALF + 3 || M.onBridge(x, z), `${id} в реке`);
    const bx = Math.floor(x / M.BLD_CELL), bz = Math.floor(z / M.BLD_CELL);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      for (const b of M.buildingsInCell(bx + dx, bz + dz)) {
        const inside = Math.abs(x - b.x) < b.w / 2 + 1 && Math.abs(z - b.z) < b.d / 2 + 1;
        assert.ok(!inside, `${id} внутри дома`);
      }
    }
  }
});
