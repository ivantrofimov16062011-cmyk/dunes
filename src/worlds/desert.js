// Процедурный рельеф: поля барханов, равнины с гравием, столовые горы и ориентиры.
// Модуль общий для главного потока и воркера — функция высоты детерминирована.
import { createNoise2D, hash2 } from '../world/noise.js';

const nWarpA = createNoise2D(11), nWarpB = createNoise2D(12), nBase = createNoise2D(13);
const nField = createNoise2D(14), nCurve = createNoise2D(15), nAmp = createNoise2D(16);
const nSmall = createNoise2D(17), nMesa = createNoise2D(18), nRock = createNoise2D(19);

// Направление ветра (куда дует) — от него зависит ориентация дюн и ряби.
const wl = Math.hypot(0.86, 0.5);
export const WIND_X = 0.86 / wl, WIND_Z = 0.5 / wl;

const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const smoothstep = (a, b, x) => sm((x - a) / (b - a));

function dune(p, crest) {
  return p < crest ? sm(p / crest) : 1 - sm((p - crest) / (1 - crest));
}

export const LANDMARKS = [
  { id: 'start', name: 'Старт', x: 0, z: 0, r: 45, hidden: true },
  { id: 'oasis', name: 'Оазис «Звезда»', x: 820, z: 560, r: 130, kind: 'oasis', icon: '🌴' },
  { id: 'ruins', name: 'Древние руины', x: -1180, z: 380, r: 115, kind: 'ruins', icon: '🏛' },
  { id: 'station', name: 'Заброшенная заправка', x: 420, z: -1320, r: 85, kind: 'station', icon: '⛽' },
  { id: 'arch', name: 'Каменная арка', x: -760, z: -980, r: 95, kind: 'arch', icon: '🪨' },
  { id: 'wreck', name: 'Брошенный самолёт', x: 1650, z: -620, r: 90, kind: 'wreck', icon: '✈' },
  { id: 'camp', name: 'Лагерь кочевников', x: -260, z: 1450, r: 80, kind: 'camp', icon: '⛺' },
];

function mesaAt(x, z, out) {
  // Столовые горы: одна на ячейку 1400 м с вероятностью.
  const C = 1400;
  const cx = Math.floor(x / C), cz = Math.floor(z / C);
  let add = 0, rock = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const ix = cx + dx, iz = cz + dz;
    if (hash2(ix, iz, 3) < 0.45) continue;
    const mx = (ix + 0.2 + 0.6 * hash2(ix, iz, 4)) * C;
    const mz = (iz + 0.2 + 0.6 * hash2(ix, iz, 5)) * C;
    if (Math.hypot(mx, mz) < 500) continue;
    let near = false;
    for (const l of LANDMARKS) if (Math.hypot(mx - l.x, mz - l.z) < l.r + 420) { near = true; break; }
    if (near) continue;
    const R = 70 + 170 * hash2(ix, iz, 6);
    const H = 35 + 85 * hash2(ix, iz, 7);
    const ddx = x - mx, ddz = z - mz;
    const d0 = Math.hypot(ddx, ddz);
    if (d0 > R * 1.9 + 120) continue;
    const ang = Math.atan2(ddz, ddx);
    const rr = R * (1 + 0.28 * nMesa(Math.cos(ang) * 1.7 + ix * 3.1, Math.sin(ang) * 1.7 + iz * 2.3)
      + 0.08 * nMesa(x * 0.02, z * 0.02));
    const top = 1 - smoothstep(rr - 10, rr + 5, d0);
    const talus = (1 - smoothstep(rr, rr + 90, d0)) ** 2 * 0.3;
    const terrace = 1 - smoothstep(rr * 0.55 - 6, rr * 0.55 + 3, d0);
    const hgt = H * (top * 0.82 + terrace * top * 0.18) + H * talus * (1 - top);
    add = Math.max(add, hgt + top * 1.5 * nMesa(x * 0.03, z * 0.03));
    rock = Math.max(rock, Math.max(top, talus * 2.2));
  }
  out.rock = Math.min(1, rock);
  return add;
}

const tmp = { rock: 0 };

function rawHeight(x, z, soilOut) {
  const wx = x + 90 * nWarpA(x * 0.0011, z * 0.0011) + 22 * nWarpA(x * 0.004 + 7, z * 0.004);
  const wz = z + 90 * nWarpB(x * 0.0011, z * 0.0011) + 22 * nWarpB(x * 0.004, z * 0.004 + 3);
  const along = wx * WIND_X + wz * WIND_Z;
  const across = -wx * WIND_Z + wz * WIND_X;

  const f = nField(x * 0.00035, z * 0.00035) * 0.75 + nField(x * 0.0013 + 5, z * 0.0013) * 0.25;
  const field = smoothstep(-0.5, 0.3, f);

  // Главные поперечные дюны
  const u1 = along / 210 + 0.55 * nCurve(across * 0.0032, along * 0.001);
  const row = Math.floor(u1);
  const p1 = u1 - row;
  const a1 = (3 + 24 * field) * (0.5 + 0.5 * (0.5 + 0.5 * nAmp(across * 0.0045, row * 1.73)));
  let h = a1 * dune(p1, 0.74);

  // Вторичные косые дюны
  const ang = 0.62, ca = Math.cos(ang), sa = Math.sin(ang);
  const along2 = along * ca + across * sa, across2 = -along * sa + across * ca;
  const u2 = along2 / 74 + 0.4 * nCurve(across2 * 0.009 + 40, along2 * 0.003);
  const row2 = Math.floor(u2);
  const a2 = (0.8 + 5.5 * field) * (0.5 + 0.5 * nAmp(across2 * 0.01 + 9, row2 * 2.1));
  h += a2 * dune(u2 - row2, 0.68);

  // Крупные холмы основы
  h += 32 * nBase(x * 0.00017, z * 0.00017) + 9 * nBase(x * 0.0008 + 3, z * 0.0008 - 4);

  // Мелкие неровности — для работы подвески
  const smallAmp = 0.25 + 0.45 * (1 - field);
  h += smallAmp * (nSmall(x * 0.045, z * 0.045) + 0.4 * nSmall(x * 0.13 + 2, z * 0.13));

  // Столовые горы
  h += mesaAt(x, z, tmp);

  if (soilOut) {
    const gravel = (1 - field) * smoothstep(-0.2, 0.5, nRock(x * 0.003, z * 0.003) * 0.6 + 0.4 - field * 0.3);
    soilOut.gravel = Math.min(1, gravel + tmp.rock * 0.3);
    soilOut.rock = tmp.rock;
  }
  return h;
}

const lmTarget = new Map();
function landmarkTarget(l) {
  let t = lmTarget.get(l.id);
  if (t === undefined) {
    // средняя высота по окружности — чтобы площадка не висела над дюнами
    let s = 0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s += rawHeight(l.x + Math.cos(a) * l.r * 0.5, l.z + Math.sin(a) * l.r * 0.5, null);
    }
    t = s / 12;
    lmTarget.set(l.id, t);
  }
  return t;
}

export function landmarkBaseY(id) {
  const l = LANDMARKS.find((v) => v.id === id);
  return l ? landmarkTarget(l) : 0;
}

const soilTmp = { gravel: 0, rock: 0 };

export function terrainSample(x, z, soilOut) {
  let h = rawHeight(x, z, soilOut || soilTmp);
  for (let i = 0; i < LANDMARKS.length; i++) {
    const l = LANDMARKS[i];
    const dx = x - l.x, dz = z - l.z;
    const d2 = dx * dx + dz * dz;
    const R = l.r * 1.6;
    if (d2 > R * R) continue;
    const d = Math.sqrt(d2);
    const t = landmarkTarget(l);
    const m = 1 - smoothstep(l.r * 0.55, R, d);
    h = h + (t - h) * m;
    if (l.kind === 'oasis') {
      const bowl = 1 - smoothstep(0, l.r * 0.42, d);
      h -= 5.5 * bowl * bowl * (3 - 2 * bowl) * 0.9;
      if (soilOut) soilOut.gravel *= 1 - m;
    } else if (soilOut && l.kind !== undefined) {
      soilOut.gravel = Math.max(soilOut.gravel * (1 - m), m * 0.55);
    }
  }
  return h;
}

export function heightAt(x, z) {
  return terrainSample(x, z, null);
}

// Вода оазиса
export function oasisWater() {
  const l = LANDMARKS.find((v) => v.id === 'oasis');
  return { x: l.x, z: l.z, y: landmarkTarget(l) - 2.6, r: l.r * 0.36 };
}

// ---------- Россыпь камней и кустов (детерминированно по ячейкам) ----------
export const PROP_CELL = 32;
const sTmp = { gravel: 0, rock: 0 };

function nearLandmark(x, z, pad) {
  for (const l of LANDMARKS) {
    const dx = x - l.x, dz = z - l.z;
    if (dx * dx + dz * dz < (l.r + pad) * (l.r + pad)) return true;
  }
  return false;
}

export function rocksInCell(cx, cz) {
  const out = [];
  const x0 = (cx + 0.5) * PROP_CELL, z0 = (cz + 0.5) * PROP_CELL;
  terrainSample(x0, z0, sTmp);
  const density = sTmp.gravel * 1.1 + sTmp.rock * 2.2 + 0.05;
  const count = Math.floor(density * 2.2 * hash2(cx, cz, 21) + hash2(cx, cz, 22) * density);
  for (let i = 0; i < count; i++) {
    const x = (cx + hash2(cx, cz, 30 + i)) * PROP_CELL;
    const z = (cz + hash2(cx, cz, 40 + i)) * PROP_CELL;
    if (nearLandmark(x, z, 10)) continue;
    const big = hash2(cx, cz, 50 + i);
    const s = big > 0.93 ? 1.6 + 2.2 * hash2(cx, cz, 60 + i) : 0.25 + 0.9 * hash2(cx, cz, 60 + i) ** 2;
    out.push({
      x, z, y: heightAt(x, z) - s * 0.25, s,
      ry: hash2(cx, cz, 70 + i) * Math.PI * 2,
      t: Math.floor(hash2(cx, cz, 80 + i) * 4),
      sy: 0.55 + 0.45 * hash2(cx, cz, 90 + i),
    });
  }
  return out;
}

export function bushesInCell(cx, cz) {
  const out = [];
  const x0 = (cx + 0.5) * PROP_CELL, z0 = (cz + 0.5) * PROP_CELL;
  terrainSample(x0, z0, sTmp);
  const density = 0.25 + sTmp.gravel * 1.4;
  const count = Math.floor(density * 2.5 * hash2(cx, cz, 121));
  for (let i = 0; i < count; i++) {
    const x = (cx + hash2(cx, cz, 130 + i)) * PROP_CELL;
    const z = (cz + hash2(cx, cz, 140 + i)) * PROP_CELL;
    if (nearLandmark(x, z, 5)) continue;
    out.push({ x, z, y: heightAt(x, z), s: 0.5 + 0.9 * hash2(cx, cz, 150 + i), ry: hash2(cx, cz, 160 + i) * 6.283 });
  }
  return out;
}

// ---------- общий интерфейс мира ----------
export const SURFACE = { SAND: 0, GRAVEL: 1, ROCK: 2, MUD: 3, SNOW: 4, ASPHALT: 5, GRASS: 6, WATER: 7 };
export function surfaceOf(s) { return s.rock > 0.5 ? 2 : s.gravel > 0.45 ? 1 : 0; }
export function soilChannels(s, out, o) { out[o] = s.gravel; out[o + 1] = s.rock; out[o + 2] = 0; out[o + 3] = 0; }
export function propsInCell(cx, cz) {
  const out = [];
  for (const r of rocksInCell(cx, cz)) out.push({ kind: 'rock' + r.t, ...r });
  for (const b of bushesInCell(cx, cz)) out.push({ kind: 'bush', ...b });
  return out;
}
export function collidersInCell(cx, cz) {
  return rocksInCell(cx, cz).filter((r) => r.s >= 0.35).map((r) => ({ type: 'rock', ...r }));
}
export function waters() { return [oasisWater()]; }
export const spawn = { x: 0, z: 0 };
export const windDir = [WIND_X, WIND_Z];
