// Мир «Москва»: центр города в уменьшенном масштабе — Кремль, Красная площадь, река с набережными,
// Садовое кольцо, проспекты, кварталы, Москва-Сити, высотка на холмах, телебашня.
import { createNoise2D, hash2 } from '../world/noise.js';

const nBase = createNoise2D(901);
const sm = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
export const smoothstep = (a, b, x) => sm((x - a) / (b - a));
export const SURFACE = { SAND: 0, GRAVEL: 1, ROCK: 2, MUD: 3, SNOW: 4, ASPHALT: 5, GRASS: 6, WATER: 7, ICE: 8 };
export const windDir = [0.8, 0.6];
export const spawn = { x: 60, z: 215, yaw: Math.PI };
export const WATER_LEVEL = -3;

// ---------- география ----------
export const RIVER = [[-2600, -700], [-1900, -420], [-1300, -120], [-700, -40], [-150, -30], [320, -40], [750, 60], [1100, 360], [1450, 800], [2600, 1050]];
export const RIVER_HALF = 55;
export const KREMLIN = [[-200, -150], [310, -150], [320, -400], [120, -540], [-150, -350]];
export const RED_SQ = { x0: 335, x1: 410, z0: -450, z1: -170 };
export const MANEGE = { x0: -170, x1: 30, z0: -620, z1: -520 };
export const GARDEN = { x: 150, z: -250, r: 1150, w: 17 };
export const BOULEVARD = { x: 150, z: -250, r: 640, w: 12 };
export const AVENUES = [
  [[-20, -540], [-1100, -2500]], [[-200, -430], [-1600, -620]], [[-120, 60], [-1300, 1250]],
  [[440, -280], [2500, -480]], [[400, -660], [900, -2500]], [[520, 120], [1900, 2100]], [[-1600, -620], [-2600, -900]],
];
export const BRIDGES = [{ x: -170, z: -32, ang: 0 }, { x: 440, z: -18, ang: 0.05 }, { x: -1240, z: -110, ang: -0.35 }, { x: 1000, z: 270, ang: 0.75 }];
export const PARKS = [{ x: 60, z: 215, r: 72 }, { x: -330, z: 330, r: 230, name: 'Парк' }, { x: 560, z: -60, r: 80 }, { x: -1430, z: 980, r: 420 }, { x: 900, z: -1100, r: 180 }];
export const CITY_ZONE = { x: -1760, z: -640, r: 230 };

export const LANDMARKS = [
  { id: 'start', name: 'Парк у реки', x: 60, z: 215, r: 40, hidden: true },
  { id: 'kremlin', name: 'Кремль', x: 60, z: -330, r: 280, kind: 'kremlin', icon: '🏰', flat: true },
  { id: 'redsq', name: 'Красная площадь', x: 372, z: -310, r: 140, kind: 'redsq', icon: '⭐', flat: true },
  { id: 'basil', name: 'Покровский собор', x: 366, z: -140, r: 28, kind: 'basil', icon: '⛪', flat: true },
  { id: 'bolshoi', name: 'Театральная площадь', x: 430, z: -640, r: 70, kind: 'bolshoi', icon: '🎭', flat: true },
  { id: 'mcity', name: 'Москва-Сити', x: -1760, z: -640, r: 230, kind: 'mcity', icon: '🏙', flat: true },
  { id: 'msu', name: 'Высотка на Воробьёвых горах', x: -1430, z: 980, r: 150, kind: 'msu', icon: '🏛', flat: true },
  { id: 'tower', name: 'Телебашня', x: 320, z: -2300, r: 60, kind: 'tvtower', icon: '🗼', flat: true },
  { id: 'kotel', name: 'Высотка на набережной', x: 880, z: 30, r: 70, kind: 'kotel', icon: '🏢', flat: true },
];

function segDist(x, z, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(ax + dx * t - x, az + dz * t - z);
}
export function riverDist(x, z) {
  let d = 1e9;
  for (let i = 0; i < RIVER.length - 1; i++) d = Math.min(d, segDist(x, z, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]));
  return d;
}
// мосты там, где Садовое кольцо и проспекты пересекают реку
(function autoBridges() {
  const add = (x, z, dx, dz) => {
    if (BRIDGES.some((b) => Math.hypot(b.x - x, b.z - z) < 120)) return;
    BRIDGES.push({ x, z, ang: Math.atan2(-dx, dz) });
  };
  const scan = (pt, n) => {
    let run = null;
    for (let i = 0; i <= n; i++) {
      const [x, z, dx, dz] = pt(i / n);
      const inR = riverDist(x, z) < RIVER_HALF;
      if (inR && !run) run = { a: i };
      if (!inR && run) { const m = pt((run.a + i) / 2 / n); add(m[0], m[1], m[2], m[3]); run = null; }
    }
  };
  scan((t) => { const a = t * Math.PI * 2; return [GARDEN.x + Math.cos(a) * GARDEN.r, GARDEN.z + Math.sin(a) * GARDEN.r, -Math.sin(a), Math.cos(a)]; }, 4000);
  for (const [[ax, az], [bx, bz]] of AVENUES) {
    const L = Math.hypot(bx - ax, bz - az);
    scan((t) => [ax + (bx - ax) * t, az + (bz - az) * t, (bx - ax) / L, (bz - az) / L], Math.ceil(L / 2));
  }
})();
export function onBridge(x, z) {
  return BRIDGES.some((b) => {
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    const lx = (x - b.x) * ca + (z - b.z) * sa, lz = -(x - b.x) * sa + (z - b.z) * ca;
    return Math.abs(lx) < 11 && Math.abs(lz) < 130;
  });
}
export function insidePoly(x, z, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
function polyDist(x, z, poly) {
  let d = 1e9;
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; d = Math.min(d, segDist(x, z, a[0], a[1], b[0], b[1])); }
  return d;
}
const inRect = (x, z, r, pad = 0) => x > r.x0 - pad && x < r.x1 + pad && z > r.z0 - pad && z < r.z1 + pad;

// дорожная сеть: возвращает {road (0..1 асфальт), side (тротуар)}
const GRID = 170;
export function roadInfo(x, z) {
  let d = 1e9, w = 7;
  const rd = riverDist(x, z);
  // Садовое и Бульварное кольца
  const dg = Math.abs(Math.hypot(x - GARDEN.x, z - GARDEN.z) - GARDEN.r);
  if (dg < d) { d = dg; w = GARDEN.w; }
  const db = Math.abs(Math.hypot(x - BOULEVARD.x, z - BOULEVARD.z) - BOULEVARD.r);
  if (db < d && z < -80 + (x > 600 ? 300 : 0)) { d = db; w = BOULEVARD.w; }
  // проспекты
  for (const [[ax, az], [bx, bz]] of AVENUES) { const da = segDist(x, z, ax, az, bx, bz); if (da < d) { d = da; w = 15; } }
  // набережные
  const de = Math.abs(rd - (RIVER_HALF + 14));
  if (de < d) { d = de; w = 9; }
  // мосты
  for (const b of BRIDGES) {
    const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
    const lx = (x - b.x) * ca + (z - b.z) * sa, lz = -(x - b.x) * sa + (z - b.z) * ca;
    if (Math.abs(lz) < 130) { const dd = Math.abs(lx); if (dd < d) { d = dd; w = 11; } }
  }
  // сетка переулков (не в особых зонах)
  const special = insideSpecial(x, z);
  if (!special && rd > RIVER_HALF + 20) {
    const gx = Math.abs(((x % GRID) + GRID) % GRID - GRID / 2), gz = Math.abs(((z % GRID) + GRID) % GRID - GRID / 2);
    const dgr = Math.min(GRID / 2 - gx, GRID / 2 - gz);
    if (dgr < d) { d = dgr; w = 6.5; }
  }
  const road = 1 - smoothstep(w - 0.6, w + 0.6, d);
  const side = (1 - smoothstep(w + 4.5, w + 5.2, d)) * (1 - road);
  return { road, side, d, w };
}
function insideSpecial(x, z) {
  if (insidePoly(x, z, KREMLIN) || inRect(x, z, RED_SQ, 10) || inRect(x, z, MANEGE, 10)) return true;
  for (const p of PARKS) if (Math.hypot(x - p.x, z - p.z) < p.r) return true;
  if (Math.hypot(x - CITY_ZONE.x, z - CITY_ZONE.z) < CITY_ZONE.r) return true;
  return false;
}

function raw(x, z) {
  let h = 2 + nBase(x * 0.0012, z * 0.0012) * 2.2 + nBase(x * 0.004, z * 0.004) * 0.6;
  // Воробьёвы горы
  const dm = Math.hypot(x + 1430, z - 980);
  h += (1 - smoothstep(250, 700, dm)) * 24;
  return h;
}

const lmT = new Map();
export function landmarkBaseY(id) {
  const l = LANDMARKS.find((v) => v.id === id);
  if (!l) return 0;
  if (!lmT.has(id)) lmT.set(id, raw(l.x, l.z));
  return lmT.get(id);
}

export function terrainSample(x, z, s) {
  let h = raw(x, z);
  // ровные площадки у ориентиров
  for (const l of LANDMARKS) {
    if (!l.flat) continue;
    const d = Math.hypot(x - l.x, z - l.z), R = l.r * 1.4;
    if (d > R) continue;
    const m = 1 - smoothstep(l.r * 0.9, R, d);
    h += (landmarkBaseY(l.id) - h) * m;
  }
  // река: русло и вертикальные набережные
  const rd = riverDist(x, z);
  if (rd < RIVER_HALF + 3) {
    const k = smoothstep(RIVER_HALF + 3, RIVER_HALF, rd);
    h = h * (1 - k) + -7 * k;
  }
  const ri = roadInfo(x, z);
  // дороги чуть ниже тротуаров (бордюр)
  h -= ri.road * 0.12;
  if (s) {
    s.road = ri.road;
    s.side = ri.side;
    let plaza = 0;
    if (inRect(x, z, RED_SQ) || inRect(x, z, MANEGE)) plaza = 1;
    if (insidePoly(x, z, KREMLIN)) plaza = 0.9;
    if (Math.hypot(x - CITY_ZONE.x, z - CITY_ZONE.z) < CITY_ZONE.r * 0.9) s.side = Math.max(s.side, 1 - ri.road);
    if (rd < RIVER_HALF + 3) { plaza = 1; ri.road = 0; s.road = 0; s.side = 0; }
    s.plaza = plaza * (1 - ri.road);
    s.grass = 1 - Math.max(ri.road, s.side, s.plaza);
    s.rock = 0; s.gravel = 0; s.mud = 0; s.snow = 0; s.lake = 0;
  }
  return h;
}
export function heightAt(x, z) { return terrainSample(x, z, null); }
export function surfaceOf(s) {
  if (s.road > 0.5 || s.plaza > 0.5 || s.side > 0.5) return SURFACE.ASPHALT;
  return SURFACE.GRASS;
}
export function soilChannels(s, out, o) { out[o] = s.road; out[o + 1] = s.side; out[o + 2] = s.grass; out[o + 3] = s.plaza; }

// ---------- здания ----------
export const BLD_CELL = 85;
const PALETTE_OLD = [0xe8d49a, 0xe9b8a8, 0xbcd6c0, 0xf0ece0, 0xd8c08a, 0xc9d8e8, 0xe6c8a0];
const PALETTE_STALIN = [0xd8cdb6, 0xc8b89a, 0xe2d6bc, 0xb8a888];
const PALETTE_PANEL = [0xe0e0dc, 0xd6d2c8, 0xc8ccd0, 0xe8e0cc, 0xd0d8dc];
const bcache = new Map();
export function buildingsInCell(cx, cz) {
  const key = cx * 100003 + cz;
  if (bcache.has(key)) return bcache.get(key);
  const out = [];
  const x0 = (cx + 0.5) * BLD_CELL, z0 = (cz + 0.5) * BLD_CELL;
  const dC = Math.hypot(x0 - GARDEN.x, z0 - GARDEN.z);
  if (dC < 2700 && !insideSpecial(x0, z0) && riverDist(x0, z0) > RIVER_HALF + 32) {
    let nearLm = false;
    for (const l of LANDMARKS) if (l.kind && Math.hypot(x0 - l.x, z0 - l.z) < l.r + 25) nearLm = true;
    if (!nearLm) {
      const n = hash2(cx, cz, 11) < 0.35 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const type = dC < 760 ? 0 : dC < 1300 ? (hash2(cx, cz, 12) < 0.4 ? 1 : 2) : 2;
        let w = 22 + hash2(cx, cz, 20 + i) * 26, d = 16 + hash2(cx, cz, 30 + i) * 22;
        if (n === 2) { w *= 0.7; d *= 0.8; }
        const ox = n === 2 ? (i ? 18 : -18) : (hash2(cx, cz, 40) - 0.5) * 10;
        const oz = (hash2(cx, cz, 50 + i) - 0.5) * 10;
        const x = x0 + ox, z = z0 + oz;
        // не на дороге
        let ok = true;
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) {
          const ri = roadInfo(x + sx * w / 2, z + sz * d / 2);
          if (ri.road > 0.05 || ri.d < ri.w + 2.5) { ok = false; break; }
          if (riverDist(x + sx * w / 2, z + sz * d / 2) < RIVER_HALF + 20) { ok = false; break; }
        }
        if (!ok) continue;
        const floors = type === 0 ? 4 + Math.floor(hash2(cx, cz, 60 + i) * 4) : type === 1 ? 8 + Math.floor(hash2(cx, cz, 60 + i) * 5) : 9 + Math.floor(hash2(cx, cz, 60 + i) * 9);
        const pal = type === 0 ? PALETTE_OLD : type === 1 ? PALETTE_STALIN : PALETTE_PANEL;
        out.push({ x, z, y: raw(x, z) - 0.5, w, d, h: floors * 3.1 + 1.5, type, color: pal[Math.floor(hash2(cx, cz, 70 + i) * pal.length)], seed: hash2(cx, cz, 80 + i) });
      }
    }
  }
  bcache.set(key, out);
  if (bcache.size > 6000) bcache.clear();
  return out;
}

// ---------- пропсы: фонари и липы ----------
const pcache = new Map();
export function propsInCell(cx, cz) {
  const key = cx * 100003 + cz;
  if (pcache.has(key)) return pcache.get(key);
  const out = [];
  const C = 32;
  // фонари вдоль дорог: пробуем точки в ячейке
  for (let i = 0; i < 3; i++) {
    const x = (cx + hash2(cx, cz, 910 + i)) * C, z = (cz + hash2(cx, cz, 920 + i)) * C;
    const ri = roadInfo(x, z);
    if (Math.abs(ri.d - (ri.w + 2.2)) < 1.4 && riverDist(x, z) > RIVER_HALF + 2) {
      // смотрим на дорогу: градиент расстояния
      const e = 1.5;
      const gx = roadInfo(x + e, z).d - roadInfo(x - e, z).d, gz = roadInfo(x, z + e).d - roadInfo(x, z - e).d;
      out.push({ kind: 'lamp', x, y: raw(x, z) - 0.1, z, s: 1, ry: Math.atan2(-gx, -gz) });
    }
  }
  // деревья в парках и на бульварах
  let tree = 0;
  for (const p of PARKS) if (Math.hypot((cx + 0.5) * C - p.x, (cz + 0.5) * C - p.z) < p.r) tree = 4;
  const db = Math.abs(Math.hypot((cx + 0.5) * C - BOULEVARD.x, (cz + 0.5) * C - BOULEVARD.z) - BOULEVARD.r);
  if (db < 30) tree = Math.max(tree, 2);
  if (insidePoly((cx + 0.5) * C, (cz + 0.5) * C, KREMLIN)) tree = 1;
  for (let i = 0; i < tree; i++) {
    const x = (cx + hash2(cx, cz, 930 + i)) * C, z = (cz + hash2(cx, cz, 940 + i)) * C;
    const ri = roadInfo(x, z);
    if (ri.road > 0.05 || ri.side > 0.5 || inRect(x, z, RED_SQ, 5) || Math.hypot(x - spawn.x, z - spawn.z) < 48) continue;
    out.push({ kind: 'linden', x, y: raw(x, z) - 0.2, z, s: 0.8 + hash2(cx, cz, 950 + i) * 0.5, ry: hash2(cx, cz, 960 + i) * 6.28 });
  }
  pcache.set(key, out);
  if (pcache.size > 6000) pcache.clear();
  return out;
}

export function collidersInCell(cx, cz) {
  const out = [];
  for (const p of propsInCell(cx, cz)) {
    if (p.kind === 'linden') out.push({ type: 'tree', x: p.x, y: p.y, z: p.z, r: 0.3 * p.s, h: 4 });
    if (p.kind === 'lamp') out.push({ type: 'tree', x: p.x, y: p.y, z: p.z, r: 0.12, h: 7 });
  }
  // здания, чей центр в этой 32-метровой ячейке
  const C = 32;
  const bx = Math.floor(((cx + 0.5) * C) / BLD_CELL), bz = Math.floor(((cz + 0.5) * C) / BLD_CELL);
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    for (const b of buildingsInCell(bx + dx, bz + dz)) {
      if (Math.floor(b.x / C) !== cx || Math.floor(b.z / C) !== cz) continue;
      out.push({ type: 'box', x: b.x, y: b.y, z: b.z, hx: b.w / 2, hy: b.h / 2, hz: b.d / 2, ry: 0 });
    }
  }
  return out;
}
export function waters() { return []; }
export function oasisWater() { return { x: 1e9, z: 1e9, y: -1e9, r: 0 }; }

// ---------- маршруты трафика ----------
// Каждый маршрут — ломаная по оси дороги в одну сторону; offsets — смещения полос вправо от оси (правостороннее движение).
let ROUTES = null;
export function trafficRoutes() {
  if (ROUTES) return ROUTES;
  const R = [];
  const both = (pts, closed, offsets, speed) => {
    if (pts.length < 2) return;
    R.push({ pts, closed, offsets, speed });
    R.push({ pts: [...pts].reverse(), closed, offsets, speed });
  };
  // Садовое кольцо
  const ring = [];
  for (let i = 0; i < 120; i++) { const a = i / 120 * Math.PI * 2; ring.push([GARDEN.x + Math.cos(a) * GARDEN.r, GARDEN.z + Math.sin(a) * GARDEN.r]); }
  both(ring, true, [4.5, 10], 19);
  // проспекты
  for (const [a, b] of AVENUES) both([a, b], false, [4, 9.5], 20);
  // разбиение линии на куски, лежащие на дороге
  const runs = (a, b, step, ok) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(L / step), out = [];
    let cur = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
      if (ok(x, z)) cur.push([x, z]);
      else { if (cur.length > 1) out.push(cur); cur = []; }
    }
    if (cur.length > 1) out.push(cur);
    return out.filter((r) => Math.hypot(r.at(-1)[0] - r[0][0], r.at(-1)[1] - r[0][1]) > 120).map((r) => [r[0], r.at(-1)]);
  };
  // набережные
  for (let i = 0; i < RIVER.length - 1; i++) {
    const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1];
    const len = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / len, nz = (bx - ax) / len, D = RIVER_HALF + 14;
    for (const s of [1, -1]) {
      const a = [ax + nx * D * s, az + nz * D * s], b = [bx + nx * D * s, bz + nz * D * s];
      for (const r of runs(a, b, 8, (x, z) => roadInfo(x, z).road > 0.5 && riverDist(x, z) > RIVER_HALF + 8)) both(r, false, [3.5], 15);
    }
  }
  // переулки сетки
  const okStreet = (x, z) => roadInfo(x, z).road > 0.5 && !insideSpecial(x, z) && riverDist(x, z) > RIVER_HALF + 20;
  for (let k = -15; k <= 15; k++) {
    for (const r of runs([k * GRID, -2550], [k * GRID, 2550], 10, okStreet)) both(r, false, [2.6], 11);
    for (const r of runs([-2550, k * GRID], [2550, k * GRID], 10, okStreet)) both(r, false, [2.6], 11);
  }
  for (const r of R) {
    r.len = [0];
    const n = r.pts.length + (r.closed ? 1 : 0);
    for (let i = 1; i < n; i++) { const a = r.pts[i - 1], b = r.pts[i % r.pts.length]; r.len.push(r.len[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    r.total = r.len.at(-1);
  }
  ROUTES = R;
  return R;
}
