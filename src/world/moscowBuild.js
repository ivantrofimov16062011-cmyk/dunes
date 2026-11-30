// Москва: Кремль, Красная площадь, собор, высотки, Москва-Сити, телебашня, мосты, набережные и городские кварталы.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { heightAt } from './height.js';
import { patchMaterial, atmo } from './atmosphere.js';
import { GLSL_NOISE } from './glsl.js';
import { mulberry32 } from './noise.js';
import { KREMLIN, BRIDGES, RIVER, RIVER_HALF, riverDist, roadInfo, buildingsInCell, BLD_CELL } from '../worlds/moscow.js';

const TAU = Math.PI * 2;
// здания-ориентиры, которые рисуются вместе с кварталами (с окнами)
const EXTRA_BLD = [];
const extraBld = (x, z, w, d, h, color, type = 0) => EXTRA_BLD.push({ x, z, y: heightAt(x, z) - 0.5, w, d, h, color, type, seed: (x * 0.013 + z * 0.007) % 1, lm: true });

function cleanG(g) {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  return n;
}
function mesh(list, mat, cast = true) {
  if (!list.length) return new THREE.Group();
  const m = new THREE.Mesh(mergeGeometries(list.map(cleanG)), mat);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}
const box = (w, h, d, x = 0, y = 0, z = 0, ry = 0) => {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  return g.translate(x, y + h / 2, z);
};
const cyl = (rt, rb, h, seg, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(rt, rb, h, seg).translate(x, y + h / 2, z);
const pyramid = (r, h, x, y, z, seg = 4) => new THREE.ConeGeometry(r, h, seg).rotateY(seg === 4 ? Math.PI / 4 : 0).translate(x, y + h / 2, z);

// луковичная глава
function onion(r, x, y, z) {
  const pts = [[0, 0], [r * 0.85, 0], [r * 1.12, r * 0.45], [r * 1.12, r * 0.9], [r * 0.8, r * 1.45], [r * 0.35, r * 1.85], [r * 0.1, r * 2.2], [r * 0.05, r * 2.6], [0, r * 2.7]]
    .map(([a, b]) => new THREE.Vector2(a, b));
  return new THREE.LatheGeometry(pts, 20).translate(x, y, z);
}
function star(s, x, y, z) {
  const sh = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * TAU + Math.PI / 2, rr = i % 2 ? s * 0.42 : s;
    i ? sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: s * 0.25, bevelEnabled: false }).translate(0, 0, -s * 0.125);
  return g.translate(x, y, z);
}

// стекло небоскрёба: полосы перекрытий + окна, которые ночью горят
function glassMat(color, rough = 0.1) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.85, envMapIntensity: 1.5 });
  const extra = (shader) => {
    shader.uniforms.uNight = atmo.uNight;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNight; varying vec3 vGW;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float fl = fract(vGW.y / 4.0);
        float band = smoothstep(0.0, 0.06, fl) * (1.0 - smoothstep(0.78, 0.86, fl));
        diffuseColor.rgb *= mix(0.35, 1.0, band);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.7, roughnessFactor, band);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec2 cid = floor(vec2((vGW.x + vGW.z) / 3.0, vGW.y / 4.0));
          float lit = step(0.62, hash12(cid + 7.0));
          totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * lit * band * uNight * 1.6;
        }`);
  };
  extra.key = 'mglass';
  return patchMaterial(mat, extra);
}

// кирпич / штукатурка с лёгкой неоднородностью
function stoneMat(color, key, rough = 0.85, brick = false) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: rough });
  const extra = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vSW;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float n = vnoise(vSW.xz * 0.3 + vSW.y * 0.2);
        diffuseColor.rgb *= 0.88 + 0.2 * n;
        ${brick ? `
        vec2 bp = vec2((vSW.x + vSW.z) / 0.5, vSW.y / 0.18);
        bp.x += step(1.0, mod(floor(bp.y), 2.0)) * 0.5;
        vec2 bf = fract(bp);
        float mortar = 1.0 - smoothstep(0.0, 0.08, bf.y) * smoothstep(0.0, 0.05, bf.x);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.45, 0.4), mortar * 0.35);` : ''}`);
  };
  extra.key = key;
  return patchMaterial(mat, extra);
}

// полосатые главы Покровского собора
function stripeMat(c1, c2, key, twist = 1.5) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45, metalness: 0.1 });
  const extra = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOP;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float a = atan(vOP.z, vOP.x) / 6.2831853;
        float s = step(0.5, fract(a * 8.0 + vOP.y * ${twist.toFixed(2)}));
        diffuseColor.rgb *= mix(vec3(${c1}), vec3(${c2}), s);`);
  };
  extra.key = key;
  return patchMaterial(mat, extra);
}
const rgb = (hex) => { const c = new THREE.Color(hex); return `${c.r.toFixed(3)}, ${c.g.toFixed(3)}, ${c.b.toFixed(3)}`; };

export const moscowBuilders = {
  mmats() {
    if (this._mm) return this._mm;
    const std = (p, key) => patchMaterial(new THREE.MeshStandardMaterial(p), Object.assign(() => {}, { key }));
    this._mm = {
      brick: stoneMat(0xa0382a, 'mbrick', 0.85, true),
      brickDark: stoneMat(0x7a2a20, 'mbrick2', 0.85, true),
      white: stoneMat(0xeae6dc, 'mwhite', 0.8),
      cream: stoneMat(0xe8d9b0, 'mcream', 0.8),
      yellow: stoneMat(0xe6c878, 'myellow', 0.8),
      concrete: stoneMat(0xc8c4bc, 'mconc', 0.9),
      granite: stoneMat(0x6a5e58, 'mgran', 0.7),
      green: std({ color: 0x3e6e50, roughness: 0.55, metalness: 0.3 }, 'mgreen'),
      gold: std({ color: 0xe0b050, roughness: 0.22, metalness: 1.0 }, 'mgold'),
      silver: std({ color: 0xd0d4d8, roughness: 0.25, metalness: 1.0 }, 'msilver'),
      dark: std({ color: 0x2a2624, roughness: 0.6 }, 'mdark'),
      steel: std({ color: 0x5a6068, roughness: 0.4, metalness: 0.8 }, 'msteel'),
      redStar: new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 2.5, roughness: 0.3 }),
      clock: std({ color: 0xf0ece0, roughness: 0.5 }, 'mclock'),
      asphalt: std({ color: 0x3a3c40, roughness: 0.9 }, 'masph'),
      white2: std({ color: 0xf4f2ee, roughness: 0.6 }, 'mwhite2'),
      red: std({ color: 0xc8302a, roughness: 0.6 }, 'mred'),
    };
    return this._mm;
  },
  // коллайдер-коробка с произвольным поворотом
  boxQ(x, y, z, hx, hy, hz, q) {
    this.physics.addStatic(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setFriction(0.7));
  },
  // мировые → локальные координаты группы
  loc(g, x, z) { return [x - g.position.x, heightAt(x, z) - g.position.y, z - g.position.z]; },

  // ---------------- Кремль ----------------
  kremlin(g, l, y) {
    const M = this.mmats();
    const walls = [], merl = [], roofs = [], gold = [], whites = [];
    const H = 11, T = 4.5;
    const gates = [{ edge: 0, t: 0.51 }, { edge: 1, t: 0.2 }];
    const towerAt = [];
    for (let i = 0; i < KREMLIN.length; i++) {
      const [ax, az] = KREMLIN[i], [bx, bz] = KREMLIN[(i + 1) % KREMLIN.length];
      const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
      const ry = Math.atan2(-dz, dx);
      const gate = gates.find((q) => q.edge === i);
      const pieces = gate ? [[0, gate.t * len - 6], [gate.t * len + 6, len]] : [[0, len]];
      for (const [s0, s1] of pieces) {
        const n = Math.ceil((s1 - s0) / 40);
        for (let k = 0; k < n; k++) {
          const a = s0 + (s1 - s0) * k / n, b = s0 + (s1 - s0) * (k + 1) / n, m = (a + b) / 2, L = b - a;
          const wx = ax + dx * m, wz = az + dz * m;
          const [lx, ly, lz] = this.loc(g, wx, wz);
          walls.push(box(L + 0.2, H + 2, T, lx, ly - 2, lz, ry));
          this.box(wx, heightAt(wx, wz) + H / 2, wz, L / 2, H / 2 + 1, T / 2, ry);
          // зубцы «ласточкин хвост»
          for (let q = 1; q < L / 2.6; q++) {
            const s = a + q * 2.6, mx = ax + dx * s, mz = az + dz * s;
            const [px, py, pz] = this.loc(g, mx, mz);
            const mg = new THREE.BoxGeometry(1.3, 2.2, 0.7);
            mg.rotateY(ry); mg.translate(px, py + H + 1.1, pz);
            merl.push(mg);
          }
        }
      }
      if (gate) towerAt.push({ x: ax + dx * gate.t * len, z: az + dz * gate.t * len, ry, kind: i === 1 ? 'spasskaya' : 'gate' });
      towerAt.push({ x: ax, z: az, ry, kind: 'round' });
      const nMid = Math.floor(len / 130);
      for (let k = 1; k <= nMid; k++) {
        const t = k / (nMid + 1);
        if (gate && Math.abs(t - gate.t) < 0.12) continue;
        towerAt.push({ x: ax + dx * t * len, z: az + dz * t * len, ry, kind: 'square' });
      }
    }
    for (const t of towerAt) {
      const [lx, ly, lz] = this.loc(g, t.x, t.z);
      const wy = heightAt(t.x, t.z);
      if (t.kind === 'round') {
        walls.push(cyl(6.5, 7, 20, 20, lx, ly - 2, lz));
        for (let q = 0; q < 16; q++) { const a = q / 16 * TAU; merl.push(box(1.3, 2.2, 0.8, lx + Math.cos(a) * 6.2, ly + 18, lz + Math.sin(a) * 6.2, -a)); }
        whites.push(cyl(4, 4, 6, 12, lx, ly + 18, lz));
        roofs.push(new THREE.ConeGeometry(5, 14, 12).translate(lx, ly + 24 + 7, lz));
        gold.push(new THREE.SphereGeometry(0.7, 10, 8).translate(lx, ly + 38.5, lz));
        this.cyl(t.x, wy + 10, t.z, 10, 7);
      } else if (t.kind === 'square') {
        walls.push(box(10, 22, 10, lx, ly - 2, lz, t.ry));
        walls.push(box(7, 7, 7, lx, ly + 20, lz, t.ry));
        roofs.push(pyramid(5.6, 13, lx, ly + 27, lz));
        gold.push(new THREE.SphereGeometry(0.6, 10, 8).translate(lx, ly + 40.5, lz));
        this.box(t.x, wy + 10, t.z, 5, 11, 5, t.ry);
      } else {
        // проездная башня: арка 7×8 м
        const big = t.kind === 'spasskaya';
        const W = big ? 13 : 11, Hb = big ? 26 : 20;
        const ca = Math.cos(t.ry), sa = Math.sin(t.ry);
        // боковые пилоны вдоль стены (локальная ось X башни = вдоль стены)
        for (const s of [-1, 1]) {
          const off = (W / 2 + 3.5) / 2 * s;
          const px = lx + ca * off, pz = lz - sa * off;
          walls.push(box((W - 7) / 2, Hb, W, px, ly - 1, pz, t.ry));
          this.box(t.x + ca * off, wy + Hb / 2, t.z - sa * off, (W - 7) / 4, Hb / 2, W / 2, t.ry);
        }
        walls.push(box(W, Hb - 8, W, lx, ly + 8, lz, t.ry));
        this.box(t.x, wy + 8 + (Hb - 8) / 2, t.z, W / 2, (Hb - 8) / 2, W / 2, t.ry);
        let top = ly + Hb;
        if (big) {
          walls.push(box(10, 12, 10, lx, top, lz, t.ry));
          // часы на обе стороны
          for (const s of [-1, 1]) {
            const c = new THREE.CircleGeometry(3.2, 32);
            c.rotateY(t.ry + (s > 0 ? Math.PI / 2 : -Math.PI / 2));
            const nx = -sa * s * 5.05, nz = -ca * s * 5.05;
            c.translate(lx + nx, top + 6.5, lz + nz);
            whites.push(c);
            const hand = new THREE.BoxGeometry(0.3, 2.6, 0.1).translate(0, 1.1, 0); hand.rotateZ(0.6); hand.rotateY(t.ry + (s > 0 ? Math.PI / 2 : -Math.PI / 2));
            hand.translate(lx + nx * 1.01, top + 6.5, lz + nz * 1.01); gold.push(hand);
          }
          top += 12;
          whites.push(cyl(3.6, 4.2, 8, 8, lx, top, lz));
          top += 8;
          roofs.push(new THREE.ConeGeometry(4, 20, 8).translate(lx, top + 10, lz));
          top += 20;
        } else {
          roofs.push(pyramid(6.5, 14, lx, top, lz));
          top += 14;
        }
        const st = new THREE.Mesh(star(big ? 2.6 : 1.8, 0, 0, 0), M.redStar);
        st.position.set(lx, top + (big ? 2.4 : 1.6), lz); st.rotation.y = t.ry + Math.PI / 2;
        g.add(st);
      }
    }
    g.add(mesh(walls, M.brick));
    g.add(mesh(merl, M.brick, false));
    g.add(mesh(roofs, M.green));
    g.add(mesh(gold, M.gold, false));
    g.add(mesh(whites, M.white2, false));

    // внутри: колокольня Ивана Великого, соборы, дворец, сенат
    const ins = { white: [], gold: [], silver: [], cream: [], yellow: [], green: [] };
    const at = (x, z) => this.loc(g, x, z);
    {
      const [x, yy, z] = at(140, -330);
      ins.white.push(cyl(6.5, 7, 22, 8, x, yy, z), cyl(5.2, 5.8, 15, 8, x, yy + 22, z), cyl(4.2, 4.6, 12, 8, x, yy + 37, z), cyl(3.2, 3.4, 7, 12, x, yy + 49, z));
      ins.gold.push(onion(3.1, x, yy + 56, z), cyl(0.15, 0.15, 4, 6, x, yy + 64, z));
      this.cyl(140, heightAt(140, -330) + 15, -330, 15, 7);
    }
    for (const [cx, cz, w, d, m] of [[70, -300, 26, 22, 'gold'], [80, -380, 22, 18, 'gold'], [180, -270, 20, 18, 'silver']]) {
      const [x, yy, z] = at(cx, cz);
      ins.white.push(box(w, 16, d, x, yy, z));
      ins.green.push(box(w + 0.6, 0.6, d + 0.6, x, yy + 16, z));
      const domes = [[0, 0, 3.4], [-w * 0.28, -d * 0.28, 2.4], [w * 0.28, -d * 0.28, 2.4], [-w * 0.28, d * 0.28, 2.4], [w * 0.28, d * 0.28, 2.4]];
      for (const [ox, oz, r] of domes) {
        ins.white.push(cyl(r * 0.85, r * 0.85, r * 2.2, 16, x + ox, yy + 16, z + oz));
        ins[m].push(onion(r, x + ox, yy + 16 + r * 2.2, z + oz), cyl(0.12, 0.12, 3, 6, x + ox, yy + 16 + r * 4.9, z + oz));
      }
      this.box(cx, heightAt(cx, cz) + 8, cz, w / 2, 8, d / 2);
    }
    {
      // Большой Кремлёвский дворец вдоль южной стены
      const [x, yy, z] = at(-40, -205);
      extraBld(-40, -205, 130, 34, 24, 0xeadcb0);
      for (let k = 0; k < 26; k++) ins.white.push(box(1.2, 18, 0.6, x - 62 + k * 5, yy + 3, z + 17.2));
      ins.green.push(box(132, 1, 36, x, yy + 24, z), pyramid(9, 10, x, yy + 25, z));
      ins.gold.push(new THREE.SphereGeometry(0.8, 10, 8).translate(x, yy + 35.5, z));
      this.box(-40, heightAt(-40, -205) + 12, -205, 65, 12, 17);
      // Сенат — жёлтый с зелёным куполом
      const [sx, sy, sz] = at(180, -450);
      ins.yellow.push(box(90, 20, 26, sx, sy, sz, 0.5));
      ins.green.push(new THREE.SphereGeometry(10, 20, 10, 0, TAU, 0, Math.PI / 2).translate(sx, sy + 20, sz));
      ins.white.push(cyl(9.6, 10, 4, 20, sx, sy + 16.5, sz));
      this.box(180, heightAt(180, -450) + 10, -450, 45, 10, 13, 0.5);
    }
    g.add(mesh(ins.white, M.white));
    g.add(mesh(ins.gold, M.gold, false));
    g.add(mesh(ins.silver, M.silver, false));
    g.add(mesh(ins.cream, M.cream));
    g.add(mesh(ins.yellow, M.yellow));
    g.add(mesh(ins.green, M.green));
    // флаг над сенатом
    const flag = new THREE.Group();
    const [fx, fy, fz] = at(180, -450);
    flag.position.set(fx, fy + 30, fz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 8, 6), M.steel); pole.position.y = 4; flag.add(pole);
    ['white2', 'steelBlue', 'red'].forEach((k, i) => {
      const mat = k === 'steelBlue' ? new THREE.MeshStandardMaterial({ color: 0x1c4fb0, roughness: 0.8, side: THREE.DoubleSide }) : new THREE.MeshStandardMaterial({ color: k === 'red' ? 0xc8302a : 0xf4f2ee, roughness: 0.8, side: THREE.DoubleSide });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1), mat); p.position.set(2.25, 7.5 - i, 0); flag.add(p);
    });
    g.add(flag);
  },

  // ---------------- Красная площадь ----------------
  redsq(g, l, y) {
    const M = this.mmats();
    const at = (x, z) => this.loc(g, x, z);
    // ГУМ
    {
      const [x, yy, z] = at(428, -310);
      extraBld(428, -310, 30, 240, 18, 0xe8dcc8);
      const roof = [], body = [];
      for (let k = 0; k < 12; k++) {
        const zz = z - 110 + k * 20;
        roof.push(new THREE.CylinderGeometry(3.2, 3.2, 26, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2).translate(x, yy + 18, zz));
        body.push(box(1.2, 3, 8, x - 15.4, yy + 18, zz));
      }
      roof.push(cyl(3, 3.5, 6, 12, x - 10, yy + 18, z), new THREE.SphereGeometry(3, 16, 8, 0, TAU, 0, Math.PI / 2).translate(x - 10, yy + 24, z));
      g.add(mesh(body, M.cream));
      g.add(mesh(roof, glassMat(0x9ab0a8, 0.2)));
      this.box(428, heightAt(428, -310) + 9, -310, 15, 9, 120);
    }
    // Исторический музей
    {
      const [x, yy, z] = at(372, -478);
      extraBld(372, -478, 56, 28, 20, 0xb04a38);
      const b = [];
      const tops = [];
      for (const [ox, oz, h] of [[-20, 12, 34], [20, 12, 34], [-24, -12, 26], [24, -12, 26], [0, 12, 30]]) {
        b.push(box(5, h, 5, x + ox, yy, z + oz));
        tops.push(pyramid(3.4, 9, x + ox, yy + h, z + oz));
      }
      g.add(mesh(b, M.brickDark));
      g.add(mesh(tops, M.silver));
      this.box(372, heightAt(372, -478) + 10, -478, 28, 10, 14);
    }
    // Мавзолей у стены
    {
      const [x, yy, z] = at(334, -310);
      const st = [box(14, 3, 22, x, yy, z), box(10.5, 2.6, 17, x, yy + 3, z), box(7.5, 2.2, 12, x, yy + 5.6, z), box(5, 2, 8, x, yy + 7.8, z)];
      g.add(mesh(st, M.granite));
      this.box(334, heightAt(334, -310) + 5, -310, 7, 5, 11);
    }
    // ёлочки у стены
    const fir = [];
    for (let k = 0; k < 14; k++) {
      const zz = -420 + k * 18;
      if (Math.abs(zz + 310) < 18 || Math.abs(zz + 200) < 12) continue;
      const [x, yy, z] = at(326, zz);
      fir.push(new THREE.ConeGeometry(1.6, 7, 8).translate(x, yy + 3.5, z));
    }
    g.add(mesh(fir, new THREE.MeshStandardMaterial({ color: 0x1e3a24, roughness: 0.9 })));
  },

  // ---------------- Покровский собор ----------------
  basil(g, l, y) {
    const M = this.mmats();
    const body = [box(30, 9, 30, 0, -1, 0)];
    const white = [];
    body.push(cyl(7.5, 7.5, 18, 8, 0, 8, 0));
    body.push(new THREE.ConeGeometry(6.2, 22, 8).translate(0, 26 + 11, 0));
    for (let k = 0; k < 8; k++) white.push(new THREE.BoxGeometry(0.5, 20, 0.5).translate(Math.cos(k / 8 * TAU) * 6.2, 36, Math.sin(k / 8 * TAU) * 6.2));
    g.add(mesh(body, M.brick));
    g.add(mesh(white, M.white2, false));
    const top = new THREE.Mesh(onion(1.4, 0, 48, 0), M.gold); g.add(top);
    const domeMats = [
      stripeMat(rgb(0xd03a2a), rgb(0x2e8a4a), 'dm1', 1.8), stripeMat(rgb(0x2a6ac8), rgb(0xf0f0f0), 'dm2', 1.2),
      stripeMat(rgb(0xe8c040), rgb(0x2e8a4a), 'dm3', 2.0), stripeMat(rgb(0xd03a2a), rgb(0xf0e0a0), 'dm4', 0.0),
      stripeMat(rgb(0x2e8a4a), rgb(0xe8c040), 'dm5', 1.4), stripeMat(rgb(0xd03a2a), rgb(0x2a6ac8), 'dm6', 1.6),
    ];
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU + Math.PI / 8, big = k % 2 === 0;
      const rr = big ? 11 : 9, cx = Math.cos(a) * rr, cz = Math.sin(a) * rr;
      const h = big ? 17 : 13, r = big ? 3.2 : 2.4;
      g.add(mesh([cyl(r * 1.1, r * 1.25, h, 8, cx, 6, cz)], M.brick));
      g.add(mesh([cyl(r * 0.85, r * 0.85, r * 1.2, 12, cx, 6 + h, cz)], M.white2, false));
      const d = new THREE.Mesh(onion(r, 0, 0, 0), domeMats[k % domeMats.length]);
      d.position.set(cx, 6 + h + r * 1.2, cz); d.castShadow = true; g.add(d);
      g.add(mesh([cyl(0.1, 0.1, 2.5, 6, cx, 6 + h + r * 3.8, cz)], M.gold, false));
    }
    this.box(l.x, y + 10, l.z, 15, 10, 15);
  },

  // ---------------- Театральная площадь ----------------
  bolshoi(g, l, y) {
    const M = this.mmats();
    extraBld(l.x, l.z - 2, 50, 40, 22, 0xe8dcb8);
    const b = [box(50, 1.5, 40, 0, 21, -2)];
    const w = [box(36, 3, 10, 0, -1, 22)];
    for (let k = 0; k < 8; k++) w.push(cyl(0.9, 1.0, 15, 12, -15.75 + k * 4.5, 2, 23));
    const ped = new THREE.CylinderGeometry(8, 8, 36, 3).rotateZ(Math.PI / 2).rotateY(Math.PI / 2);
    ped.rotateZ(0); ped.scale(1, 0.55, 0.55).translate(0, 19.5, 23);
    w.push(box(36, 2.5, 10, 0, 17, 23), ped);
    g.add(mesh(b, M.cream));
    g.add(mesh(w, M.white));
    const q = new THREE.Mesh(box(5, 3, 3, 0, 23, 26), M.steel); g.add(q);
    this.box(l.x, y + 11, l.z - 2, 25, 12, 20);
    this.box(l.x, y + 10, l.z + 23, 18, 10, 5);
    // фонтан
    const f = mesh([cyl(9, 9, 0.8, 32, 0, 0, 50), cyl(1.2, 1.6, 3, 16, 0, 0.8, 50)], M.granite);
    g.add(f);
    this.cyl(l.x, y + 0.5, l.z + 50, 0.6, 9);
  },

  // ---------------- Москва-Сити ----------------
  mcity(g, l, y) {
    const M = this.mmats();
    const rnd = mulberry32(77);
    const towers = [
      { k: 'fed', h: 190, r: 15, c: 0x8aa8c8 }, { k: 'merc', h: 175, r: 15, c: 0xb08a50 }, { k: 'evo', h: 150, r: 13, c: 0x6a8aa8 },
      { k: 'oko', h: 185, r: 14, c: 0x405870 }, { k: 'box', h: 140, r: 16, c: 0x7898b0 }, { k: 'cap', h: 160, r: 13, c: 0x6a7a8a },
      { k: 'box', h: 110, r: 14, c: 0x9ab0c0 }, { k: 'cyl', h: 125, r: 12, c: 0x506878 }, { k: 'box', h: 90, r: 15, c: 0x8090a0 },
      { k: 'oko', h: 120, r: 12, c: 0x405870 },
    ];
    let placed = 0;
    const spots = [];
    for (let tries = 0; tries < 600 && placed < towers.length; tries++) {
      const a = rnd() * TAU, d = 30 + rnd() * 170;
      const wx = l.x + Math.cos(a) * d, wz = l.z + Math.sin(a) * d;
      const T = towers[placed];
      const ri = roadInfo(wx, wz);
      if (ri.d < ri.w + T.r * 1.5 + 4) continue;
      if (riverDist(wx, wz) < RIVER_HALF + T.r * 1.5 + 8) continue;
      if (spots.some((s) => Math.hypot(s.x - wx, s.z - wz) < s.r * 1.5 + T.r * 1.5 + 10)) continue;
      spots.push({ x: wx, z: wz, r: T.r });
      placed++;
      const mat = glassMat(T.c, 0.08);
      const lx = wx - l.x, lz = wz - l.z, ly = heightAt(wx, wz) - y - 0.5;
      const parts = [];
      const R = T.r;
      if (T.k === 'fed') {
        parts.push(cyl(R, R, T.h, 3, lx - R * 0.6, ly, lz), cyl(R * 0.9, R * 0.9, T.h * 0.7, 3, lx + R * 0.7, ly, lz + R * 0.4));
        g.add(mesh([cyl(0.6, 1.5, 40, 8, lx - R * 0.6, ly + T.h, lz)], M.silver));
      } else if (T.k === 'merc') {
        const gg = new THREE.CylinderGeometry(R * 0.7, R * 1.05, T.h, 4, 1).rotateY(Math.PI / 4).translate(lx, ly + T.h / 2, lz);
        parts.push(gg);
      } else if (T.k === 'evo') {
        const gg = new THREE.BoxGeometry(R * 1.5, T.h, R * 1.5, 1, 40, 1);
        const p = gg.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const yy = p.getY(i) / T.h + 0.5, ang = yy * Math.PI * 0.9;
          const x = p.getX(i), z = p.getZ(i);
          p.setXYZ(i, x * Math.cos(ang) - z * Math.sin(ang), p.getY(i), x * Math.sin(ang) + z * Math.cos(ang));
        }
        gg.computeVertexNormals();
        parts.push(gg.translate(lx, ly + T.h / 2, lz));
      } else if (T.k === 'oko') {
        parts.push(box(R * 1.4, T.h, R * 1.4, lx, ly, lz), box(R, T.h * 0.6, R, lx + R * 1.3, ly, lz + R * 0.2));
      } else if (T.k === 'cap') {
        let hh = 0;
        for (let k = 0; k < 6; k++) { const s = T.h / 6; parts.push(box(R * 1.4, s, R * 1.2, lx + (k % 2) * 3 - 1.5, ly + hh, lz, k * 0.12)); hh += s; }
      } else if (T.k === 'cyl') {
        parts.push(cyl(R, R, T.h, 32, lx, ly, lz));
      } else {
        parts.push(box(R * 1.6, T.h, R * 1.2, lx, ly, lz, rnd()));
      }
      g.add(mesh(parts, mat));
      // огни на крыше
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6), M.redStar);
      beacon.position.set(lx, ly + T.h + 1, lz); g.add(beacon);
      this.box(wx, heightAt(wx, wz) + T.h / 2, wz, R * 1.1, T.h / 2, R * 1.1);
    }
    // стилобат-площадь между башнями
    this.mcityPlaced = spots;
  },

  // ---------------- высотки ----------------
  stalinTower(g, lx, ly, lz, s, mat, wings) {
    const M = this.mmats();
    const b = [], tops = [], gold = [];
    let hh = 0;
    const tiers = [[40, 40, 34], [28, 28, 26], [20, 20, 22], [14, 14, 16], [10, 10, 10]];
    for (const [w, d, h] of tiers) { b.push(box(w * s, h * s, d * s, lx, ly + hh, lz)); hh += h * s; }
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      b.push(box(4 * s, 8 * s, 4 * s, lx + ox * 12 * s, ly + 60 * s, lz + oz * 12 * s));
      tops.push(pyramid(2.8 * s, 6 * s, lx + ox * 12 * s, ly + 68 * s, lz + oz * 12 * s));
    }
    tops.push(new THREE.ConeGeometry(4.5 * s, 34 * s, 8).translate(lx, ly + hh + 17 * s, lz));
    gold.push(new THREE.SphereGeometry(1.5 * s, 12, 8).translate(lx, ly + hh + 35 * s, lz));
    if (wings) {
      for (const sx of [-1, 1]) {
        b.push(box(46 * s, 30 * s, 22 * s, lx + sx * 43 * s, ly, lz));
        b.push(box(12 * s, 18 * s, 12 * s, lx + sx * 62 * s, ly + 30 * s, lz));
        tops.push(new THREE.ConeGeometry(3 * s, 16 * s, 8).translate(lx + sx * 62 * s, ly + 56 * s, lz));
      }
    }
    g.add(mesh(b, mat));
    g.add(mesh(tops, M.gold));
    const st = new THREE.Mesh(star(3.4 * s, 0, 0, 0), M.redStar);
    st.position.set(lx, ly + hh + 40 * s, lz); g.add(st);
    return hh + 40 * s;
  },
  msu(g, l, y) {
    const M = this.mmats();
    this.stalinTower(g, 0, -0.5, 0, 1.25, M.cream, true);
    this.box(l.x, y + 30, l.z, 25, 30, 25);
    for (const sx of [-1, 1]) this.box(l.x + sx * 54, y + 19, l.z, 29, 19, 14);
    // смотровая площадка-парапет на краю горы
    const rail = [];
    for (let k = 0; k < 20; k++) rail.push(box(1, 1, 0.4, -40 + k * 4, 0, -75));
    g.add(mesh(rail, M.granite));
  },
  kotel(g, l, y) {
    const M = this.mmats();
    this.stalinTower(g, 0, -0.5, 0, 0.95, M.cream, true);
    this.box(l.x, y + 22, l.z, 19, 22, 19);
    for (const sx of [-1, 1]) this.box(l.x + sx * 41, y + 14, l.z, 22, 14, 11);
  },

  // ---------------- телебашня ----------------
  tvtower(g, l, y) {
    const M = this.mmats();
    const legs = [];
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU;
      const lg = new THREE.BoxGeometry(4, 66, 6).translate(0, 33, 0);
      lg.rotateZ(-0.38); lg.translate(22, 0, 0); lg.rotateY(-a);
      legs.push(lg);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, -0.38, 'YXZ'));
      const c = new THREE.Vector3(0, 33, 0).applyEuler(new THREE.Euler(0, 0, -0.38)).add(new THREE.Vector3(22, 0, 0)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      this.boxQ(l.x + c.x, y + c.y, l.z + c.z, 2, 33, 3, q);
    }
    const shaft = [cyl(4, 9, 200, 24, 0, 56, 0), cyl(9.5, 9.5, 2, 24, 0, 56, 0)];
    g.add(mesh([...legs, ...shaft], M.concrete));
    const pod = [cyl(14, 14, 14, 32, 0, 196, 0), cyl(10, 15, 3, 32, 0, 210, 0)];
    g.add(mesh(pod, glassMat(0x30404c, 0.15)));
    const ant = [];
    for (let k = 0; k < 9; k++) ant.push(cyl(2.4 - k * 0.2, 2.6 - k * 0.2, 10, 12, 0, 256 + k * 10, 0));
    g.add(mesh(ant.filter((_, i) => i % 2 === 0), M.red));
    g.add(mesh(ant.filter((_, i) => i % 2 === 1), M.white2));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), M.redStar.clone()); tip.position.y = 347; g.add(tip);
    this.towerTip = tip;
  },

  // ---------------- мосты, набережные, кварталы ----------------
  buildCity() {
    const M = this.mmats();
    const deck = [], rails = [], arches = [], piers = [];
    for (const b of BRIDGES) {
      const ax = -Math.sin(b.ang), az = Math.cos(b.ang);
      const end = (sgn) => { let t = 0; while (riverDist(b.x + ax * t * sgn, b.z + az * t * sgn) < RIVER_HALF + 6 && t < 300) t += 1; return t * sgn; };
      const t0 = end(-1), t1 = end(1);
      const A = { x: b.x + ax * t0, z: b.z + az * t0 }, B = { x: b.x + ax * t1, z: b.z + az * t1 };
      A.y = heightAt(A.x, A.z); B.y = heightAt(B.x, B.z);
      const L = t1 - t0, mx = (A.x + B.x) / 2, mz = (A.z + B.z) / 2, my = (A.y + B.y) / 2;
      const yaw = Math.atan2(ax, az), pitch = -Math.atan2(B.y - A.y, L);
      const e = new THREE.Euler(pitch, yaw, 0, 'YXZ');
      const q = new THREE.Quaternion().setFromEuler(e);
      const W = 22, TH = 1.4;
      const mk = (geo, list) => { geo.applyQuaternion(q); geo.translate(mx, my, mz); list.push(geo); };
      mk(new THREE.BoxGeometry(W, TH, L + 0.5).translate(0, -TH / 2, 0), deck);
      for (const s of [-1, 1]) mk(new THREE.BoxGeometry(0.5, 1.2, L).translate(s * (W / 2 - 0.25), 0.6, 0), rails);
      const off = new THREE.Vector3(0, -TH / 2, 0).applyQuaternion(q);
      this.boxQ(mx + off.x, my + off.y, mz + off.z, W / 2, TH / 2, L / 2 + 0.25, q);
      for (const s of [-1, 1]) {
        const o = new THREE.Vector3(s * (W / 2 - 0.25), 0.6, 0).applyQuaternion(q);
        this.boxQ(mx + o.x, my + o.y, mz + o.z, 0.25, 0.6, L / 2, q);
      }
      // арки над пролётом (у двух мостов) или опоры
      if (BRIDGES.indexOf(b) % 2 === 0) {
        for (const s of [-1, 1]) {
          const curve = [];
          for (let k = 0; k <= 24; k++) {
            const t = k / 24, z = (t - 0.5) * L * 0.9, h = Math.sin(t * Math.PI) * 16;
            curve.push(new THREE.Vector3(s * (W / 2 + 0.6), h, z));
          }
          const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve), 40, 0.7, 6, false);
          mk(tube, arches);
          for (let k = 1; k < 12; k++) {
            const t = k / 12, z = (t - 0.5) * L * 0.9, h = Math.sin(t * Math.PI) * 16;
            mk(new THREE.BoxGeometry(0.2, h, 0.2).translate(s * (W / 2 + 0.6), h / 2, z), arches);
          }
        }
      } else {
        for (const f of [-0.25, 0.25]) mk(new THREE.BoxGeometry(W * 0.7, 12, 4).translate(0, -TH - 6, f * L), piers);
      }
    }
    if (deck.length) {
      this.scene.add(mesh(deck, M.asphalt));
      this.scene.add(mesh(rails, M.granite, false));
      if (arches.length) this.scene.add(mesh(arches, M.steel));
      if (piers.length) this.scene.add(mesh(piers, M.granite));
    }
    // гранитный парапет набережных
    const par = [];
    const nearBridge = (x, z) => BRIDGES.some((b) => {
      const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
      const lx = (x - b.x) * ca + (z - b.z) * sa, lz = -(x - b.x) * sa + (z - b.z) * ca;
      return Math.abs(lx) < 13 && Math.abs(lz) < 140;
    });
    const D = RIVER_HALF + 3.4;
    for (let i = 0; i < RIVER.length - 1; i++) {
      const [ax, az] = RIVER[i], [bx, bz] = RIVER[i + 1];
      const len = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / len, dz = (bz - az) / len;
      const nx = -dz, nz = dx, ry = Math.atan2(-dz, dx);
      for (const s of [-1, 1]) {
        for (let t = 0; t < len; t += 12) {
          const m = Math.min(t + 6, len - 0.1);
          const x = ax + dx * m + nx * D * s, z = az + dz * m + nz * D * s;
          const rd = riverDist(x, z);
          if (rd < D - 1 || rd > D + 1.5 || nearBridge(x, z)) continue;
          const h = heightAt(x, z);
          par.push(box(12.2, 1.6, 0.6, x, h - 0.6, z, ry));
          this.box(x, h + 0.5, z, 6.1, 0.5, 0.3, ry);
        }
      }
    }
    if (par.length) this.scene.add(mesh(par, M.granite, false));
    this.city = new CityBuildings(this.scene);
  },
};

// ---------------- кварталы: тысячи домов одним InstancedMesh ----------------
export class CityBuildings {
  constructor(scene) {
    const list = [];
    const R = Math.ceil(2800 / BLD_CELL);
    for (let cz = -R; cz <= R; cz++) for (let cx = -R; cx <= R; cx++) {
      for (const b of buildingsInCell(cx, cz)) {
        list.push(b);
        if (b.type === 1 && b.h > 30) list.push({ ...b, y: b.y + b.h, w: b.w * 0.55, d: b.d * 0.55, h: b.h * 0.3, extra: true });
      }
    }
    list.push(...EXTRA_BLD);
    const geo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const extra = (shader) => {
      shader.uniforms.uNight = atmo.uNight;
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aInfo; varying vec3 vInfo; varying vec3 vBW; varying vec3 vBN;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          vInfo = aInfo;
          vBW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
          vBN = normalize(mat3(instanceMatrix) * objectNormal);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uNight; varying vec3 vInfo; varying vec3 vBW; varying vec3 vBN;\n${GLSL_NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float type = vInfo.x;
          float roof = step(0.5, vBN.y);
          float u = dot(vBW.xz, vec2(-vBN.z, vBN.x));
          float fh = type < 0.5 ? 3.6 : 3.1;
          float fw = type < 0.5 ? 3.6 : (type < 1.5 ? 3.2 : 2.8);
          float yy = vBW.y - vInfo.z;
          vec2 cell = vec2(u / fw, yy / fh);
          vec2 f = fract(cell); vec2 id = floor(cell);
          float ww = type < 0.5 ? 0.42 : (type < 1.5 ? 0.45 : 0.55);
          float wh = type < 0.5 ? 0.58 : 0.55;
          float shop = step(yy, 4.2) * step(0.5, type < 1.5 ? 1.0 : 0.0);
          float win = step(abs(f.x - 0.5), ww * 0.5) * step(abs(f.y - 0.55), wh * 0.5);
          win = mix(win, step(abs(f.x - 0.5), 0.42) * step(0.15, yy) * step(yy, 3.6), shop);
          win *= (1.0 - roof) * step(1.0, yy);
          float seam = type > 1.5 ? max(1.0 - smoothstep(0.0, 0.03, f.y), 1.0 - smoothstep(0.0, 0.02, abs(f.x - 0.02))) : 0.0;
          float n = vnoise(vBW.xz * 0.15 + vBW.y * 0.1);
          vec3 wall = diffuseColor.rgb * (0.86 + 0.18 * n) * (1.0 - seam * 0.25);
          // карниз и цоколь
          wall *= mix(1.0, 0.75, step(yy, 1.0));
          vec3 glass = vec3(0.10, 0.13, 0.16);
          vec3 rc = vec3(0.24, 0.25, 0.26) * (0.85 + 0.3 * n);
          diffuseColor.rgb = mix(mix(wall, glass, win), rc, roof);
          float wlit = win * step(0.58, hash12(id + vInfo.y * 913.0)) * (0.6 + 0.4 * hash12(id.yx + 3.0));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.12, win);')
        .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.6, win);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.8, 0.52) * wlit * uNight * 1.4 + vec3(1.0, 0.85, 0.6) * shop * win * step(0.5, hash12(id + 17.0)) * uNight * 0.3;');
    };
    extra.key = 'cityb';
    patchMaterial(mat, extra);
    const inst = new THREE.InstancedMesh(geo, mat, list.length);
    const info = new Float32Array(list.length * 3);
    const m4 = new THREE.Matrix4(), col = new THREE.Color();
    list.forEach((b, i) => {
      m4.makeScale(b.w, b.h, b.d).setPosition(b.x, b.y, b.z);
      inst.setMatrixAt(i, m4);
      inst.setColorAt(i, col.set(b.color));
      info[i * 3] = b.type; info[i * 3 + 1] = b.seed; info[i * 3 + 2] = b.extra ? b.y - 30 : b.y + 0.5;
    });
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
    inst.castShadow = true; inst.receiveShadow = true;
    inst.computeBoundingSphere();
    scene.add(inst);
    this.mesh = inst;
    this.count = list.length;
  }
}
