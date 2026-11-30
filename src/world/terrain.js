// Стриминг чанков рельефа вокруг игрока с уровнями детализации.
import * as THREE from 'three';
import TerrainWorker from './terrainWorker.js?worker&inline';
import { createSandMaterial } from './sandMaterial.js';
import { createGroundMaterial } from './groundMaterial.js';
import { worldId } from './height.js';

export const CHUNK = 256;
const indexCache = new Map();

function buildIndex(n) {
  if (indexCache.has(n)) return indexCache.get(n);
  const idx = [];
  const r = n + 1;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * r + i, b = a + 1, c = a + r, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const V = r * r;
  for (let e = 0; e < 4; e++) {
    const base = V + e * r;
    const edge = [(k) => k, (k) => n * r + k, (k) => k * r, (k) => k * r + n][e];
    for (let k = 0; k < n; k++) {
      const t0 = edge(k), t1 = edge(k + 1), s0 = base + k, s1 = base + k + 1;
      idx.push(t0, s0, t1, t1, s0, s1, t0, t1, s0, t1, s1, s0); // обе стороны
    }
  }
  const attr = new THREE.BufferAttribute(V + 4 * r > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1);
  indexCache.set(n, attr);
  return attr;
}

export class Terrain {
  constructor(scene, quality) {
    this.scene = scene;
    this.material = worldId === 'desert' ? createSandMaterial() : createGroundMaterial(worldId);
    this.chunks = new Map();
    this.radius = quality.terrainRadius;
    this.workers = [];
    this.queue = [];
    this.inflight = new Map();
    const nw = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 2));
    for (let i = 0; i < nw; i++) {
      const w = new TerrainWorker();
      w.onmessage = (e) => this.onChunk(e.data, w);
      w.busy = false;
      this.workers.push(w);
    }
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pendingCount = 0;
  }

  lodFor(dist) {
    if (dist < CHUNK * 1.1) return 128;
    if (dist < CHUNK * 2.6) return 64;
    if (dist < CHUNK * 5) return 32;
    return 16;
  }

  update(focus) {
    const cx = Math.floor(focus.x / CHUNK), cz = Math.floor(focus.z / CHUNK);
    const R = this.radius;
    const want = new Map();
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const ix = cx + dx, iz = cz + dz;
      const mx = (ix + 0.5) * CHUNK, mz = (iz + 0.5) * CHUNK;
      const dist = Math.max(0, Math.hypot(mx - focus.x, mz - focus.z) - CHUNK * 0.5);
      if (dist > R * CHUNK) continue;
      want.set(`${ix},${iz}`, { ix, iz, n: this.lodFor(dist), dist });
    }
    // удалить лишние
    for (const [key, ch] of this.chunks) {
      if (!want.has(key)) {
        this.group.remove(ch.mesh);
        ch.mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }
    // запросы
    this.queue.length = 0;
    for (const [key, w] of want) {
      const ch = this.chunks.get(key);
      if ((!ch || ch.n !== w.n) && this.inflight.get(key) !== w.n) this.queue.push({ key, ...w });
    }
    this.queue.sort((a, b) => a.dist - b.dist);
    this.pendingCount = this.queue.length + this.inflight.size;
    this.pump();
  }

  pump() {
    for (const w of this.workers) {
      if (w.busy || this.queue.length === 0) continue;
      const job = this.queue.shift();
      w.busy = true;
      this.inflight.set(job.key, job.n);
      w.postMessage({ key: job.key, x0: job.ix * CHUNK, z0: job.iz * CHUNK, size: CHUNK, n: job.n, world: worldId });
    }
  }

  onChunk(d, worker) {
    worker.busy = false;
    if (this.inflight.get(d.key) === d.n) this.inflight.delete(d.key);
    const [ix, iz] = d.key.split(',').map(Number);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
    geo.setAttribute('soil', new THREE.BufferAttribute(d.soil, 4));
    geo.setIndex(buildIndex(d.n));
    geo.boundingBox = new THREE.Box3(new THREE.Vector3(0, d.minY, 0), new THREE.Vector3(CHUNK, d.maxY, CHUNK));
    geo.boundingSphere = new THREE.Sphere();
    geo.boundingBox.getBoundingSphere(geo.boundingSphere);
    const mesh = new THREE.Mesh(geo, this.material);
    mesh.position.set(ix * CHUNK, 0, iz * CHUNK);
    mesh.receiveShadow = true;
    mesh.castShadow = d.n >= 64;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    const old = this.chunks.get(d.key);
    if (old) { this.group.remove(old.mesh); old.mesh.geometry.dispose(); }
    this.group.add(mesh);
    this.chunks.set(d.key, { mesh, n: d.n });
    this.pump();
  }

  get ready() { return this.inflight.size === 0 && this.queue.length === 0; }
}
