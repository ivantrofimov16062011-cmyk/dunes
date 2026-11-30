// Физический мир Rapier: участки рельефа (heightfield) и камни подгружаются вокруг машины.
import RAPIER from '@dimforge/rapier3d-compat';
import { heightAt, collidersInCell, PROP_CELL, worldId } from './height.js';
import { rockHullPoints } from './rockShapes.js';

export const PCHUNK = 64;
const PRES = 64; // 1 м на клетку

export class PhysicsWorld {
  constructor(worker = null) {
    this.worker = worker;
    this.pending = new Set();
    if (worker) worker.addEventListener('message', (e) => {
      if (e.data.type !== 'phys') return;
      this.pending.delete(e.data.key);
      if (this.chunks.has(e.data.key) || !this.wanted || !this.wanted.has(e.data.key)) return;
      const [x, z] = e.data.key.split(',').map(Number);
      this.chunks.set(e.data.key, this.makeCollider(x, z, e.data.h));
    });
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
    this.chunks = new Map();
    this.rockCells = new Map();
    this.terrainHandles = new Set();
    this.trees = new Map(); // для лебёдки
    this.pendingT = new Map();
  }

  // если фон не успел за 0.25 с, а участок уже под колёсами — строим сразу
  pendingSince(k) { return performance.now() - (this.pendingT.get(k) || 0) > 250; }

  isTerrain(col) { return this.terrainHandles.has(col.handle); }

  buildChunk(ix, iz) {
    const N = PRES;
    const h = new Float32Array((N + 1) * (N + 1));
    const x0 = ix * PCHUNK, z0 = iz * PCHUNK, step = PCHUNK / N;
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) {
      h[i + j * (N + 1)] = heightAt(x0 + j * step, z0 + i * step);
    }
    return this.makeCollider(ix, iz, h);
  }

  makeCollider(ix, iz, h) {
    const N = PRES, x0 = ix * PCHUNK, z0 = iz * PCHUNK;
    const desc = RAPIER.ColliderDesc.heightfield(N, N, h, { x: PCHUNK, y: 1, z: PCHUNK })
      .setTranslation(x0 + PCHUNK / 2, 0, z0 + PCHUNK / 2)
      .setFriction(0.9);
    const col = this.world.createCollider(desc);
    this.terrainHandles.add(col.handle);
    return col;
  }

  // extraFoci — другие машины (соперники), вокруг которых тоже нужна земля
  update(pos) {
    const foci = [pos, ...(this.extraFoci || [])];
    // ядро 3×3 нужно сразу, кольцо 5×5 готовим заранее в фоне
    const core = new Set(), want = new Set();
    for (const f of foci) {
      const cx = Math.floor(f.x / PCHUNK), cz = Math.floor(f.z / PCHUNK);
      for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
        const k = `${cx + dx},${cz + dz}`;
        want.add(k);
        if (Math.abs(dx) <= 1 && Math.abs(dz) <= 1) core.add(k);
      }
    }
    this.wanted = want;
    for (const [k, col] of this.chunks) if (!want.has(k)) { this.terrainHandles.delete(col.handle); this.world.removeCollider(col, false); this.chunks.delete(k); }
    for (const k of want) {
      if (this.chunks.has(k)) continue;
      const [x, z] = k.split(',').map(Number);
      if (core.has(k) && (!this.worker || !this.pending.has(k) || this.pendingSince(k))) {
        this.pending.delete(k);
        this.chunks.set(k, this.buildChunk(x, z));
      } else if (this.worker && !this.pending.has(k)) {
        this.pending.add(k);
        this.pendingT.set(k, performance.now());
        this.worker.postMessage({ type: 'phys', key: k, x0: x * PCHUNK, z0: z * PCHUNK, size: PCHUNK, n: PRES, world: worldId });
      }
    }
    // камни в радиусе ~80 м
    const R = 3;
    const wantR = new Set();
    for (const f of foci) {
      const rc = Math.floor(f.x / PROP_CELL), rz = Math.floor(f.z / PROP_CELL);
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) wantR.add(`${rc + dx},${rz + dz}`);
    }
    for (const [k, cols] of this.rockCells) if (!wantR.has(k)) { for (const c of cols) { this.trees.delete(c.handle); this.world.removeCollider(c, false); } this.rockCells.delete(k); }
    for (const k of wantR) if (!this.rockCells.has(k)) {
      const [x, z] = k.split(',').map(Number);
      const cols = [];
      for (const r of collidersInCell(x, z)) {
        let desc = null;
        const rot = { x: 0, y: Math.sin((r.ry || 0) / 2), z: 0, w: Math.cos((r.ry || 0) / 2) };
        if (r.type === 'rock') {
          desc = RAPIER.ColliderDesc.convexHull(rockHullPoints(r.t, r.s, r.sy));
          if (desc) desc.setTranslation(r.x, r.y, r.z);
        } else if (r.type === 'tree') {
          desc = RAPIER.ColliderDesc.cylinder(r.h / 2, r.r).setTranslation(r.x, r.y + r.h / 2, r.z);
        } else if (r.type === 'box') {
          desc = RAPIER.ColliderDesc.cuboid(r.hx, r.hy, r.hz).setTranslation(r.x, r.y + r.hy, r.z);
        }
        if (!desc) continue;
        desc.setRotation(rot).setFriction(r.type === 'box' ? 0.5 : 0.8);
        const col = this.world.createCollider(desc);
        if (r.type === 'tree') this.trees.set(col.handle, r);
        cols.push(col);
      }
      this.rockCells.set(k, cols);
    }
  }

  addStatic(desc) { return this.world.createCollider(desc); }
}
