// Несколько базовых форм камней: общая геометрия для графики и физики.
import * as THREE from 'three';
import { createNoise2D } from './noise.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const noise = createNoise2D(77);
const shapes = [];

function makeRock(seed) {
  let g = new THREE.IcosahedronGeometry(1, 3);
  g.deleteAttribute('uv');
  g.deleteAttribute('normal');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = noise(v.x * 1.3 + seed * 7, v.y * 1.3 + v.z) * 0.28 + noise(v.z * 3.1 + seed, v.x * 3.1 - v.y) * 0.1;
    let r = 1 + n;
    // грани/сколы
    const flat = Math.max(0, v.y - 0.45 - seed * 0.05);
    v.multiplyScalar(r);
    v.y -= flat * 0.6;
    v.x *= 1 + seed * 0.15;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

for (let i = 0; i < 4; i++) shapes.push(makeRock(i));

export function rockGeometry(t) { return shapes[t % shapes.length]; }

const hullCache = new Map();
export function rockHullPoints(t, s, sy) {
  const g = shapes[t % shapes.length];
  const key = t;
  let base = hullCache.get(key);
  if (!base) {
    // упрощённые точки для выпуклой оболочки
    const p = g.attributes.position;
    const pts = [];
    for (let i = 0; i < p.count; i += 3) pts.push(p.getX(i), p.getY(i), p.getZ(i));
    base = new Float32Array(pts);
    hullCache.set(key, base);
  }
  const out = new Float32Array(base.length);
  for (let i = 0; i < base.length; i += 3) { out[i] = base[i] * s; out[i + 1] = base[i + 1] * s * sy; out[i + 2] = base[i + 2] * s; }
  return out;
}
