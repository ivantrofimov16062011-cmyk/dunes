// Мир «Джунгли»: холмы, реки с пляжами, грязевые тропы, плато с водопадом, храмы.
import { createNoise2D, hash2 } from '../world/noise.js';

const nBase = createNoise2D(501), nHill = createNoise2D(502), nRiver = createNoise2D(503), nWarp = createNoise2D(504);
const nWet = createNoise2D(505), nForest = createNoise2D(506), nSmall = createNoise2D(507);
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const smoothstep = (a, b, x) => sm((x - a) / (b - a));
export const SURFACE = { SAND: 0, GRAVEL: 1, ROCK: 2, MUD: 3, SNOW: 4, ASPHALT: 5, GRASS: 6, WATER: 7, ICE: 8 };
export const windDir = [0.3, 0.95];
export const spawn = { x: 0, z: 0 };

export const LANDMARKS = [
  { id: 'start', name: 'Лагерь фестиваля', x: 0, z: 0, r: 55, hidden: true },
  { id: 'temple', name: 'Храм Солнца', x: 820, z: -560, r: 95, kind: 'temple', icon: '🛕' },
  { id: 'falls', name: 'Водопад Тумана', x: -900, z: -650, r: 90, kind: 'falls', icon: '💧' },
  { id: 'heads', name: 'Каменные головы', x: -700, z: 820, r: 70, kind: 'heads', icon: '🗿' },
  { id: 'rcamp', name: 'Лагерь исследователей', x: 600, z: 900, r: 60, kind: 'rcamp', icon: '⛺' },
  { id: 'boat', name: 'Затонувший катер', x: 1400, z: 150, r: 50, kind: 'boat', icon: '🚤' },
];
const lm = (id) => LANDMARKS.find((l) => l.id === id);

const TRAILS = [
  [[0, 0], [260, -160], [560, -380], [820, -560]],
  [[0, 0], [-300, -200], [-620, -480], [-900, -650]],
  [[0, 0], [-220, 300], [-480, 600], [-700, 820]],
  [[0, 0], [200, 330], [420, 650], [600, 900]],
  [[820, -560], [1100, -250], [1400, 150]],
  [[600, 900], [1000, 550], [1400, 150]],
];
const SEGS = [];
for (const r of TRAILS) for (let i = 0; i < r.length - 1; i++) SEGS.push([r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]]);
function trailDist(x, z) {
  const wx = x + nWarp(x * 0.006, z * 0.006) * 22, wz = z + nWarp(x * 0.006 + 9, z * 0.006) * 22;
  let best = 1e9;
  for (const [ax, az, bx, bz] of SEGS) {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz)));
    const ex = ax + dx * t - wx, ez = az + dz * t - wz;
    best = Math.min(best, ex * ex + ez * ez);
  }
  return Math.sqrt(best);
}

function raw(x, z, s) {
  const d0 = Math.hypot(x, z);
  let h = 10 + nBase(x * 0.0018, z * 0.0018) * 16 + nBase(x * 0.006 + 2, z * 0.006) * 4;
  // холмы
  let m = 0, a = 1, f = 0.0025;
  for (let i = 0; i < 3; i++) { const n = nHill(x * f, z * f); m += (1 - Math.sqrt(n * n + 0.05)) * a; a *= 0.45; f *= 2.1; }
  h += Math.max(0, m - 0.55) * 45;
  // плато с обрывом у водопада
  const F = LANDMARKS[2];
  const df = Math.hypot(x - F.x - 120, z - F.z - 60);
  const plateau = 1 - smoothstep(150, 175, df);
  h = h * (1 - plateau) + 38 * plateau;
  // реки
  const rv = Math.abs(nRiver(x * 0.0009 + nWarp(x * 0.002, z * 0.002) * 0.3, z * 0.0009));
  const near = smoothstep(90, 200, d0);
  const valley = Math.max(smoothstep(0.015, 0.35, rv), 1 - near);
  h = 1.2 + (h - 1.2) * valley;
  const river = (1 - smoothstep(0.012, 0.045, rv)) * near;
  h = h * (1 - river) + (-2.6) * river;
  h += nSmall(x * 0.06, z * 0.06) * 0.3 + nSmall(x * 0.17, z * 0.17) * 0.1;
  if (s) { s.rv = rv; s.wet = (1 - smoothstep(0.01, 0.09, rv)) * near; s.plateau = plateau; }
  return h;
}

const lmT = new Map();
function lmTarget(l) {
  let t = lmT.get(l.id);
  if (t === undefined) {
    let sum = 0;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; sum += raw(l.x + Math.cos(a) * l.r * 0.4, l.z + Math.sin(a) * l.r * 0.4, null); }
    t = Math.max(3, sum / 10);
    if (l.id === 'boat') t = 0.6;
    lmT.set(l.id, t);
  }
  return t;
}
export function landmarkBaseY(id) { const l = lm(id); return l ? lmTarget(l) : 0; }

const tmp = {};
export function terrainSample(x, z, s) {
  let h = raw(x, z, tmp);
  for (const l of LANDMARKS) {
    if (l.id === 'falls') continue;
    const d = Math.hypot(x - l.x, z - l.z), R = l.r * 1.7;
    if (d > R) continue;
    const m = 1 - smoothstep(l.r * 0.6, R, d);
    h += (lmTarget(l) - h) * m;
  }
  const td = trailDist(x, z);
  const trail = 1 - smoothstep(3, 6, td);
  if (trail > 0) {
    const hs = (raw(x + 6, z, null) + raw(x - 6, z, null) + raw(x, z + 6, null) + raw(x, z - 6, null)) * 0.25;
    h = h * (1 - trail * 0.7) + Math.max(hs, 0.6) * trail * 0.7;
  }
  if (s) {
    const beach = (1 - smoothstep(0.4, 1.8, h)) * (1 - smoothstep(0, 0.6, trail));
    s.sand = beach;
    s.mud = Math.max(trail * 0.9, tmp.wet * 0.7 * (1 - beach), smoothstep(0.55, 0.85, nWet(x * 0.012, z * 0.012) * 0.5 + 0.5) * 0.8) * smoothstep(20, 60, Math.hypot(x, z));
    s.rock = 0;
    s.road = trail;
    s.snow = 0; s.lake = 0; s.gravel = 0;
  }
  return h;
}
export function heightAt(x, z) { return terrainSample(x, z, null); }
export function surfaceOf(s) {
  if (s.sand > 0.55) return SURFACE.SAND;
  if (s.mud > 0.5) return SURFACE.MUD;
  return SURFACE.GRASS;
}
export function soilChannels(s, out, o) { out[o] = s.mud; out[o + 1] = s.sand; out[o + 2] = 0; out[o + 3] = s.road; }

const sT = {};
function nearLm(x, z, pad) { for (const l of LANDMARKS) if (Math.hypot(x - l.x, z - l.z) < l.r + pad) return true; return false; }
const cache = new Map();
export function propsInCell(cx, cz) {
  const key = cx * 100003 + cz;
  if (cache.has(key)) return cache.get(key);
  const out = [];
  const C = 32;
  const forest = 0.55 + 0.45 * nForest(cx * 0.1, cz * 0.1);
  const n = Math.floor(forest * 4.5 * hash2(cx, cz, 601) + forest * 1.5);
  for (let i = 0; i < n; i++) {
    const x = (cx + hash2(cx, cz, 610 + i)) * C, z = (cz + hash2(cx, cz, 630 + i)) * C;
    if (nearLm(x, z, 10)) continue;
    const y = terrainSample(x, z, sT);
    if (sT.road > 0.1 || y < 0.2) continue;
    const palm = sT.sand > 0.2 || hash2(cx, cz, 650 + i) < 0.2;
    out.push({ kind: palm ? 'palm' : 'jtree', x, y: y - 0.2, z, s: (palm ? 0.8 : 0.75) + hash2(cx, cz, 670 + i) * 0.55, ry: hash2(cx, cz, 690 + i) * 6.28 });
  }
  const nf = Math.floor(hash2(cx, cz, 701) * 9 * forest);
  for (let i = 0; i < nf; i++) {
    const x = (cx + hash2(cx, cz, 710 + i)) * C, z = (cz + hash2(cx, cz, 730 + i)) * C;
    if (nearLm(x, z, 4)) continue;
    const y = terrainSample(x, z, sT);
    if (sT.road > 0.2 || y < 0.3) continue;
    out.push({ kind: hash2(cx, cz, 750 + i) < 0.7 ? 'fern' : 'bush', x, y: y - 0.05, z, s: 0.7 + hash2(cx, cz, 770 + i) * 0.9, ry: hash2(cx, cz, 790 + i) * 6.28 });
  }
  const nr = Math.floor(hash2(cx, cz, 801) * 1.6);
  for (let i = 0; i < nr; i++) {
    const x = (cx + hash2(cx, cz, 810 + i)) * C, z = (cz + hash2(cx, cz, 820 + i)) * C;
    if (nearLm(x, z, 6)) continue;
    const y = terrainSample(x, z, sT);
    if (sT.road > 0.2) continue;
    const s = 0.4 + hash2(cx, cz, 830 + i) ** 2 * 2;
    out.push({ kind: 'rock' + Math.floor(hash2(cx, cz, 840 + i) * 4), t: Math.floor(hash2(cx, cz, 840 + i) * 4), x, y: y - s * 0.25, z, s, sy: 0.6 + 0.4 * hash2(cx, cz, 850 + i), ry: hash2(cx, cz, 860 + i) * 6.28 });
  }
  if (cache.size > 4000) cache.clear();
  cache.set(key, out);
  return out;
}
export function collidersInCell(cx, cz) {
  const out = [];
  for (const p of propsInCell(cx, cz)) {
    if (p.kind === 'jtree') out.push({ type: 'tree', x: p.x, y: p.y, z: p.z, r: 0.7 * p.s, h: 10 * p.s });
    else if (p.kind === 'palm') out.push({ type: 'tree', x: p.x, y: p.y, z: p.z, r: 0.25 * p.s, h: 6 * p.s });
    else if (p.kind.startsWith('rock') && p.s >= 0.5) out.push({ type: 'rock', ...p });
  }
  return out;
}
export function waters() { return []; }
export function oasisWater() { return { x: 1e9, z: 1e9, y: -1e9, r: 0 }; }
