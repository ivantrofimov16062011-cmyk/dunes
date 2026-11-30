// Мир «Тайга»: горы со снегом, грязные долины, лесовозные дороги, реки, замёрзшее озеро и хвойный лес.
import { createNoise2D, hash2 } from '../world/noise.js';

const nBase = createNoise2D(201), nMtn = createNoise2D(202), nRiver = createNoise2D(203), nWarp = createNoise2D(204);
const nSnow = createNoise2D(205), nWet = createNoise2D(206), nForest = createNoise2D(207), nSmall = createNoise2D(208);

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const smoothstep = (a, b, x) => sm((x - a) / (b - a));
export const SURFACE = { SAND: 0, GRAVEL: 1, ROCK: 2, MUD: 3, SNOW: 4, ASPHALT: 5, GRASS: 6, WATER: 7, ICE: 8 };
export const windDir = [0.6, -0.8];
export const WATER_LEVEL = 0;
export const spawn = { x: 0, z: 0 };

export const LANDMARKS = [
  { id: 'start', name: 'Лесной лагерь', x: 0, z: 0, r: 55, hidden: true },
  { id: 'sawmill', name: 'Лесопилка', x: 720, z: -420, r: 80, kind: 'sawmill', icon: '🪵' },
  { id: 'tower', name: 'Ретранслятор', x: -900, z: -760, r: 50, kind: 'tower', icon: '📡' },
  { id: 'mine', name: 'Заброшенная шахта', x: -640, z: 940, r: 70, kind: 'mine', icon: '⛏' },
  { id: 'meteo', name: 'Метеостанция', x: -1350, z: 120, r: 55, kind: 'meteo', icon: '🌡' },
  { id: 'geo', name: 'Лагерь геологов', x: 1500, z: -1250, r: 60, kind: 'geo', icon: '⛺' },
  { id: 'lake', name: 'Ледяное озеро', x: 1250, z: 380, r: 230, kind: 'lake', icon: '🧊' },
];
const lm = (id) => LANDMARKS.find((l) => l.id === id);

// сеть лесовозных дорог: лагерь → ориентиры, с изгибами
const ROADS = [
  [[0, 0], [180, -90], [420, -260], [720, -420]],
  [[0, 0], [-260, -220], [-560, -520], [-900, -760]],
  [[0, 0], [-160, 320], [-380, 640], [-640, 940]],
  [[0, 0], [-420, 60], [-900, 140], [-1350, 120]],
  [[720, -420], [1000, -700], [1260, -1000], [1500, -1250]],
  [[0, 0], [380, 160], [800, 300], [1020, 360]],
  [[-640, 940], [-1000, 560], [-1350, 120]],
];
const SEGS = [];
for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) SEGS.push([r[i][0], r[i][1], r[i + 1][0], r[i + 1][1]]);

function roadDist(x, z) {
  // волнистость дороги
  const wx = x + nWarp(x * 0.004, z * 0.004) * 18, wz = z + nWarp(x * 0.004 + 9, z * 0.004) * 18;
  let best = 1e9;
  for (const [ax, az, bx, bz] of SEGS) {
    const dx = bx - ax, dz = bz - az;
    const t = Math.max(0, Math.min(1, ((wx - ax) * dx + (wz - az) * dz) / (dx * dx + dz * dz)));
    const ex = ax + dx * t - wx, ez = az + dz * t - wz;
    const d = ex * ex + ez * ez;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

const nMask = createNoise2D(209);
function raw(x, z, s) {
  // холмистая основа
  let h = 12 + nBase(x * 0.0016, z * 0.0016) * 18 + nBase(x * 0.005 + 3, z * 0.005) * 5;
  // горные хребты: только в отдельных районах и не у лагеря, гребни скруглены
  const dist0 = Math.hypot(x, z);
  const mask = smoothstep(0.05, 0.55, nMask(x * 0.00045, z * 0.00045) * 0.5 + 0.5) * smoothstep(250, 650, dist0);
  let m = 0, a = 1, f = 0.0008;
  for (let i = 0; i < 3; i++) { const n = nMtn(x * f, z * f); const r = 1 - Math.sqrt(n * n + 0.03); m += r * r * a; a *= 0.35; f *= 2.0; }
  h += Math.max(0, m - 0.4) * 70 * mask;
  // реки по линиям нуля шума
  const rv = Math.abs(nRiver(x * 0.0008 + nWarp(x * 0.002, z * 0.002) * 0.25, z * 0.0008));
  const river = (1 - smoothstep(0.015, 0.06, rv)) * smoothstep(90, 200, Math.hypot(x, z));
  const valley = Math.max(smoothstep(0.012, 0.42, rv), 1 - smoothstep(90, 200, Math.hypot(x, z)));
  h = 1.5 + (h - 1.5) * valley;
  h += nSmall(x * 0.05, z * 0.05) * 0.35 + nSmall(x * 0.15, z * 0.15) * 0.12;
  h = h * (1 - river) + (-3.0) * river;
  if (s) { s.wet = Math.max(river, 1 - smoothstep(0, 0.1, rv)) * smoothstep(60, 140, Math.hypot(x, z)); s.rv = rv; }
  return h;
}

const lmT = new Map();
function lmTarget(l) {
  let t = lmT.get(l.id);
  if (t === undefined) {
    let sum = 0;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; sum += raw(l.x + Math.cos(a) * l.r * 0.4, l.z + Math.sin(a) * l.r * 0.4, null); }
    t = Math.max(6, sum / 10);
    if (l.id === 'tower') t = Math.max(t, 45);
    lmT.set(l.id, t);
  }
  return t;
}
export function landmarkBaseY(id) { const l = lm(id); return l ? (l.kind === 'lake' ? ICE_Y : lmTarget(l)) : 0; }
const ICE_Y = 0.45;

const tmp = { wet: 0, rv: 1 };
export function terrainSample(x, z, s) {
  const o = s || {};
  let h = raw(x, z, tmp);
  // ориентиры: ровные площадки, озеро — чаша со льдом
  for (const l of LANDMARKS) {
    const dx = x - l.x, dz = z - l.z, d = Math.hypot(dx, dz);
    if (l.kind === 'lake') {
      if (d < l.r * 1.5) {
        const bowl = 1 - smoothstep(l.r * 0.7, l.r * 1.45, d);
        h = h * (1 - bowl) + (ICE_Y - 2.5) * bowl;
      }
      continue;
    }
    const R = l.r * 1.7;
    if (d > R) continue;
    const m = 1 - smoothstep(l.r * 0.6, R, d);
    h += (lmTarget(l) - h) * m;
  }
  // дороги: сглаживаем и прижимаем к местности
  const rd = roadDist(x, z);
  const road = 1 - smoothstep(3.5, 6.5, rd);
  if (road > 0) {
    const hs = (raw(x + 6, z, null) + raw(x - 6, z, null) + raw(x, z + 6, null) + raw(x, z - 6, null)) * 0.25;
    h = h * (1 - road * 0.7) + Math.max(hs, 1) * road * 0.7;
    // колея
    h -= road * 0.15 * (0.5 + 0.5 * Math.sin(rd * 1.6));
  }
  if (s) {
    const hgt = h;
    const snowN = nSnow(x * 0.004, z * 0.004) * 12 + nSnow(x * 0.03, z * 0.03) * 3;
    o.snow = smoothstep(22, 34, hgt + snowN) * (1 - road * 0.5);
    o.mud = smoothstep(25, 70, Math.hypot(x, z)) * Math.max(tmp.wet * 0.9, road * 0.85, (1 - smoothstep(4, 9, hgt)) * smoothstep(0.2, 0.6, nWet(x * 0.01, z * 0.01) * 0.5 + 0.5)) * (1 - o.snow * 0.7);
    o.rock = 0;
    o.road = road;
    o.gravel = 0;
    o.lake = 0;
    const L = LANDMARKS[6];
    if (Math.hypot(x - L.x, z - L.z) < L.r * 0.8) o.lake = 1;
  }
  return h;
}
export function heightAt(x, z) { return terrainSample(x, z, null); }

export function surfaceOf(s) {
  if (s.lake > 0.5) return SURFACE.ICE;
  if (s.snow > 0.55) return SURFACE.SNOW;
  if (s.mud > 0.5) return SURFACE.MUD;
  if (s.rock > 0.5) return SURFACE.ROCK;
  return SURFACE.GRASS;
}
export function soilChannels(s, out, o) { out[o] = s.snow; out[o + 1] = s.mud; out[o + 2] = s.road; out[o + 3] = s.lake; }

// ---------- лес и камни ----------
const sT = {};
function nearLm(x, z, pad) { for (const l of LANDMARKS) if (Math.hypot(x - l.x, z - l.z) < l.r + pad) return true; return false; }
const cellCache = new Map();
export function propsInCell(cx, cz) {
  const key = cx * 100003 + cz;
  const c = cellCache.get(key);
  if (c) return c;
  const out = [];
  const C = 32;
  const forest = 0.5 + 0.5 * nForest(cx * 0.12, cz * 0.12);
  const n = Math.floor(forest * 7 * hash2(cx, cz, 301) + forest * 3);
  for (let i = 0; i < n; i++) {
    const x = (cx + hash2(cx, cz, 310 + i)) * C, z = (cz + hash2(cx, cz, 330 + i)) * C;
    if (nearLm(x, z, 8)) continue;
    const y = terrainSample(x, z, sT);
    if (sT.road > 0.15 || y < 0.3 || sT.lake > 0) continue;
    const birch = sT.snow < 0.3 && hash2(cx, cz, 350 + i) < 0.25;
    const s = 0.7 + hash2(cx, cz, 370 + i) * 0.7;
    out.push({ kind: birch ? 'birch' : 'pine', x, y: y - 0.2, z, s, ry: hash2(cx, cz, 390 + i) * 6.28, snowy: sT.snow });
  }
  const nr = Math.floor(hash2(cx, cz, 401) * 2.2);
  for (let i = 0; i < nr; i++) {
    const x = (cx + hash2(cx, cz, 410 + i)) * C, z = (cz + hash2(cx, cz, 420 + i)) * C;
    if (nearLm(x, z, 6)) continue;
    const y = terrainSample(x, z, sT);
    if (sT.road > 0.2) continue;
    const s = 0.4 + hash2(cx, cz, 430 + i) ** 2 * 2.2;
    out.push({ kind: 'rock' + Math.floor(hash2(cx, cz, 440 + i) * 4), t: Math.floor(hash2(cx, cz, 440 + i) * 4), x, y: y - s * 0.25, z, s, sy: 0.6 + 0.4 * hash2(cx, cz, 450 + i), ry: hash2(cx, cz, 460 + i) * 6.28 });
  }
  if (cellCache.size > 4000) cellCache.clear();
  cellCache.set(key, out);
  return out;
}
export function collidersInCell(cx, cz) {
  const out = [];
  for (const p of propsInCell(cx, cz)) {
    if (p.kind === 'pine' || p.kind === 'birch') out.push({ type: 'tree', x: p.x, y: p.y, z: p.z, r: 0.22 * p.s + 0.12, h: 7 * p.s, ry: 0 });
    else if (p.s >= 0.5) out.push({ type: 'rock', ...p });
  }
  return out;
}
export function waters() { const L = lm('lake'); return [{ x: L.x, z: L.z, y: ICE_Y, r: L.r * 0.8, ice: true }]; }
export function oasisWater() { return { x: 1e9, z: 1e9, y: -1e9, r: 0 }; }
