// Пропсы мира (камни, кусты, деревья, фонари…) — инстансинг по блокам 256 м с двумя уровнями детализации.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { propsInCell, PROP_CELL } from './height.js';
import { rockGeometry } from './rockShapes.js';
import { patchMaterial, atmo } from './atmosphere.js';
import { GLSL_NOISE } from './glsl.js';
import { mulberry32 } from './noise.js';
import { loadImpostor } from './impostors.js';
import { createRockMaterial, rockLayer } from './groundMaterial.js';

// какие пропсы заменяются фото-деревьями (импосторами) и их высота при масштабе 1
const IMPOSTORS = {
  taiga: { pine: [['fir_tree_01', 15]], pineSnow: [['fir_tree_01', 15]], birch: [['tree_small_02', 9]] },
  jungle: { jtree: [['jacaranda_tree', 17], ['island_tree_01', 11], ['island_tree_02', 10]], fern: [['fern_02', 1.1]], bush: [['fern_02', 1.5], ['shrub_01', 0.9]] },
  moscow: { linden: [['island_tree_02', 10], ['island_tree_01', 11]] },
  desert: { bush: [['wild_rooibos_bush', 1.3, [2.4, 2.0, 1.45]], ['wild_rooibos_bush', 1.0, [2.4, 2.0, 1.45]], ['wild_rooibos_bush', 1.6, [2.4, 2.0, 1.45]], ['quiver_tree_01', 3.2]] },
};

const BLOCK = 256;
const CELLS = BLOCK / PROP_CELL;

// ---------- геометрии с цветами вершин ----------
function colored(geo, c) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const col = new Float32Array(g.attributes.position.count * 3);
  const cc = new THREE.Color(c);
  for (let i = 0; i < col.length; i += 3) { col[i] = cc.r; col[i + 1] = cc.g; col[i + 2] = cc.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}
function merge(list) { const m = mergeGeometries(list); m.computeVertexNormals(); return m; }

function bushGeometry() {
  const rnd = mulberry32(5);
  const parts = [];
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, tilt = 0.35 + rnd() * 0.7, len = 0.5 + rnd() * 0.7;
    const g = new THREE.CylinderGeometry(0.008, 0.022, len, 4, 1); g.translate(0, len / 2, 0); g.rotateZ(tilt); g.rotateY(a);
    parts.push(colored(g, 0xffffff));
  }
  for (let i = 0; i < 10; i++) {
    const g = new THREE.IcosahedronGeometry(0.09 + rnd() * 0.08, 0);
    const a = rnd() * Math.PI * 2, r = 0.2 + rnd() * 0.45;
    g.translate(Math.cos(a) * r, 0.35 + rnd() * 0.45, Math.sin(a) * r);
    parts.push(colored(g, 0xffffff));
  }
  return merge(parts);
}
function pineGeometry(snow, lod) {
  const parts = [colored(new THREE.CylinderGeometry(0.12, 0.2, 2.2, lod ? 4 : 7).translate(0, 1.1, 0), 0x3a2a1c)];
  const tiers = lod ? 2 : 5;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const r = 1.9 * (1 - t * 0.78), h = 2.4 * (1 - t * 0.35);
    const g = new THREE.ConeGeometry(r, h, lod ? 5 : 9, 1); g.translate(0, 1.5 + t * 6.2 + h / 2, 0);
    if (!lod) { const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k); p.setX(k, p.getX(k) * (1 + Math.sin(k * 1.7) * 0.12)); p.setY(k, y + Math.sin(k * 2.3) * 0.08); } }
    parts.push(colored(g, i % 2 ? 0x1c3a1f : 0x173219));
    if (snow && !lod) {
      const s = new THREE.ConeGeometry(r * 0.85, h * 0.45, 9, 1); s.translate(0, 1.5 + t * 6.2 + h * 0.78, 0);
      parts.push(colored(s, 0xe6edf4));
    }
  }
  return merge(parts);
}
function birchGeometry(lod) {
  const parts = [colored(new THREE.CylinderGeometry(0.08, 0.13, 6, lod ? 4 : 7).translate(0, 3, 0), 0xe8e4dc)];
  if (!lod) for (let i = 0; i < 6; i++) parts.push(colored(new THREE.CylinderGeometry(0.135, 0.135, 0.12, 7).translate(0, 0.8 + i * 0.85, 0), 0x222222));
  const rnd = mulberry32(9);
  for (let i = 0; i < (lod ? 2 : 6); i++) {
    const g = new THREE.IcosahedronGeometry(0.9 + rnd() * 0.6, lod ? 0 : 1);
    g.translate((rnd() - 0.5) * 1.6, 4.8 + rnd() * 2.2, (rnd() - 0.5) * 1.6);
    parts.push(colored(g, i % 2 ? 0x4f7a22 : 0x648a2a));
  }
  return merge(parts);
}
function palmGeometry(lod) {
  const parts = [];
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.4, 4, 0), new THREE.Vector3(1.2, 8, 0.3));
  parts.push(colored(new THREE.TubeGeometry(curve, lod ? 4 : 10, 0.22, lod ? 4 : 7, false), 0x5a4632));
  const top = curve.getPoint(1);
  for (let i = 0; i < (lod ? 5 : 10); i++) {
    const a = i / (lod ? 5 : 10) * Math.PI * 2;
    const f = new THREE.PlaneGeometry(4.2, 0.9, lod ? 1 : 4, 1);
    f.translate(2.1, 0, 0); f.rotateX(Math.PI / 2);
    const p = f.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setY(k, -x * x * 0.08); }
    f.rotateY(a); f.translate(top.x, top.y, top.z);
    parts.push(colored(f, 0x2f6a1e));
  }
  return merge(parts);
}
function jungleTreeGeometry(lod) {
  const rnd = mulberry32(17);
  const parts = [colored(new THREE.CylinderGeometry(0.4, 0.75, 12, lod ? 5 : 9).translate(0, 6, 0), 0x4a3a28)];
  if (!lod) for (let i = 0; i < 5; i++) { // корни-доски
    const b = new THREE.BoxGeometry(0.1, 1.4, 0.8).translate(0, 0.7, 0.55); b.rotateY(i / 5 * Math.PI * 2);
    parts.push(colored(b, 0x4a3a28));
  }
  for (let i = 0; i < (lod ? 3 : 9); i++) {
    const g = new THREE.IcosahedronGeometry(2.4 + rnd() * 1.6, lod ? 0 : 1);
    g.scale(1, 0.65, 1);
    g.translate((rnd() - 0.5) * 6, 11 + rnd() * 3.5, (rnd() - 0.5) * 6);
    parts.push(colored(g, [0x1f4a14, 0x2a5a18, 0x183c10][i % 3]));
  }
  return merge(parts);
}
function fernGeometry() {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const f = new THREE.PlaneGeometry(1.4, 0.35, 3, 1); f.translate(0.7, 0, 0); f.rotateX(Math.PI / 2);
    const p = f.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k); p.setY(k, 0.6 * x - x * x * 0.35); }
    f.rotateY(i / 8 * Math.PI * 2);
    parts.push(colored(f, 0x3a7a22));
  }
  return merge(parts);
}
function lindenGeometry(lod) {
  const rnd = mulberry32(23);
  const parts = [colored(new THREE.CylinderGeometry(0.16, 0.25, 4, lod ? 4 : 7).translate(0, 2, 0), 0x3d3226)];
  for (let i = 0; i < (lod ? 2 : 6); i++) {
    const g = new THREE.IcosahedronGeometry(1.4 + rnd() * 0.7, lod ? 0 : 1);
    g.translate((rnd() - 0.5) * 1.8, 4.6 + rnd() * 1.8, (rnd() - 0.5) * 1.8);
    parts.push(colored(g, i % 2 ? 0x2d5a1c : 0x3a6a22));
  }
  return merge(parts);
}
function lampGeometry() {
  return merge([
    colored(new THREE.CylinderGeometry(0.06, 0.1, 7, 8).translate(0, 3.5, 0), 0x2a2c30),
    colored(new THREE.BoxGeometry(0.08, 0.08, 1.6).translate(0, 7, 0.75), 0x2a2c30),
    colored(new THREE.BoxGeometry(0.35, 0.12, 0.6).translate(0, 6.92, 1.4), 0xfff2cc),
  ]);
}

// фонарь: светится только плафон (самый светлый цвет вершин), ночью
function lampMaterial() {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const extra = (shader) => {
    shader.uniforms.uNight = atmo.uNight;
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += step(0.9, vColor.r) * vec3(1.0, 0.82, 0.55) * (0.2 + 7.0 * uNight);');
  };
  extra.key = 'lamp';
  return patchMaterial(mat, extra);
}

function rockMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  const extra = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = position * 3.0;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vRP;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float n = fbm4(vRP.xz + vRP.y);
        float n2 = vnoise(vRP.xy * 4.0 + vRP.z * 2.0);
        vec3 base = mix(vec3(0.3, 0.14, 0.07), vec3(0.55, 0.34, 0.2), n);
        base = mix(base, vec3(0.12, 0.07, 0.05), smoothstep(0.65, 0.9, n2) * 0.5);
        base = mix(base, vec3(0.75, 0.5, 0.28), smoothstep(0.4, 0.95, vNormal.y * 0.5 + 0.5) * 0.35);
        diffuseColor.rgb *= base;`);
  };
  extra.key = 'rock';
  return patchMaterial(mat, extra);
}

export class Props {
  constructor(scene, quality, world = 'desert', groundTex = null) {
    this.scene = scene;
    this.radius = quality.propRadius;
    this.world = world;
    this.blocks = new Map();
    // камни: фото-текстура скал мира, если она загружена; иначе — процедурный материал
    this.photoRock = !!(groundTex && rockLayer(world) >= 0);
    let rockMat;
    if (this.photoRock) rockMat = createRockMaterial(world, groundTex);
    else { rockMat = rockMaterial(); if (world !== 'desert') rockMat.color.set(world === 'taiga' ? 0x8a8f95 : 0x9a9a7a); }
    const vc = (rough = 0.9, extra = {}) => patchMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, ...extra }));
    const leaf = vc(0.8, { side: THREE.DoubleSide });
    this.kinds = {
      bush: { geo: [bushGeometry(), bushGeometry()], mat: patchMaterial(new THREE.MeshStandardMaterial({ color: 0x6e5a3c, roughness: 0.95 })), shadow: true },
      pine: { geo: [pineGeometry(false, false), pineGeometry(false, true)], mat: vc(0.85), shadow: true },
      pineSnow: { geo: [pineGeometry(true, false), pineGeometry(true, true)], mat: vc(0.8), shadow: true },
      birch: { geo: [birchGeometry(false), birchGeometry(true)], mat: vc(0.85), shadow: true },
      palm: { geo: [palmGeometry(false), palmGeometry(true)], mat: leaf, shadow: true },
      jtree: { geo: [jungleTreeGeometry(false), jungleTreeGeometry(true)], mat: vc(0.85), shadow: true },
      fern: { geo: [fernGeometry(), fernGeometry()], mat: leaf, shadow: false, near: true },
      linden: { geo: [lindenGeometry(false), lindenGeometry(true)], mat: vc(0.85), shadow: true },
      lamp: { geo: [lampGeometry(), lampGeometry()], mat: lampMaterial(), shadow: true, near: true },
    };
    for (let t = 0; t < 4; t++) this.kinds['rock' + t] = { geo: [rockGeometry(t), rockGeometry(t)], mat: rockMat, shadow: true, rock: true };
    this.lampMat = this.kinds.lamp.mat;
  }

  // заменяет процедурные деревья на фото-деревья; при ошибке загрузки остаются старые
  async loadImpostors(renderer) {
    const map = IMPOSTORS[this.world] || {};
    const cache = new Map();
    const get = (name, tint) => { const key = name + (tint || ''); if (!cache.has(key)) cache.set(key, loadImpostor(name, renderer, { tint })); return cache.get(key); };
    try {
      for (const [kind, list] of Object.entries(map)) {
        const imps = await Promise.all(list.map(([n, , t]) => get(n, t)));
        if (this.kinds[kind]) this.kinds[kind] = { ...this.kinds[kind], imp: imps.map((k, i) => ({ k, h: list[i][1] })) };
      }
    } catch (e) { console.warn('импосторы не загрузились', e); }
  }

  buildBlock(bx, bz, lod) {
    const byKind = new Map();
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      for (const p of propsInCell(bx * CELLS + i, bz * CELLS + j)) {
        let k = p.kind;
        if (k === 'pine' && p.snowy > 0.45) k = 'pineSnow';
        const def = this.kinds[k];
        if (!def || (lod && def.near)) continue;
        if (!byKind.has(k)) byKind.set(k, []);
        byKind.get(k).push(p);
      }
    }
    const group = new THREE.Group();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pos = new THREE.Vector3(), col = new THREE.Color();
    for (const [k, list] of byKind) {
      const def = this.kinds[k];
      if (def.imp) {
        const per = def.imp.map(() => []);
        for (const p of list) {
          const v = Math.floor(Math.abs(Math.sin(p.x * 0.731 + p.z * 1.37) * 1000)) % def.imp.length;
          per[v].push({ x: p.x, y: p.y - 0.15, z: p.z, h: def.imp[v].h * p.s, ry: p.ry || (p.x * 0.37 + p.z * 0.11), snowy: k === 'pineSnow' ? Math.min(1, (p.snowy || 0.6) * 1.2) : 0 });
        }
        per.forEach((l, i) => { if (l.length) group.add(def.imp[i].k.mesh(l)); });
        continue;
      }
      const im = new THREE.InstancedMesh(def.geo[lod ? 1 : 0], def.mat, list.length);
      list.forEach((p, n) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), p.ry || 0);
        const sy = def.rock ? p.s * (p.sy || 1) : p.s;
        m.compose(pos.set(p.x, p.y, p.z), q, s.set(p.s, sy, p.s));
        im.setMatrixAt(n, m);
        if ((def.rock && !this.photoRock) || k === 'bush') { col.setHSL(0.05 + (n % 5) * 0.006, 0.3, 0.75 + (n % 3) * 0.08); im.setColorAt(n, col); }
      });
      im.castShadow = def.shadow && !lod;
      im.receiveShadow = !lod;
      im.computeBoundingSphere();
      group.add(im);
    }
    return group;
  }

  update(focus) {
    const bx = Math.floor(focus.x / BLOCK), bz = Math.floor(focus.z / BLOCK);
    const R = this.radius;
    const want = new Map();
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const lod = Math.max(Math.abs(dx), Math.abs(dz)) > 1 ? 1 : 0;
      want.set(`${bx + dx},${bz + dz}`, lod);
    }
    for (const [k, b] of this.blocks) if (!want.has(k)) {
      this.scene.remove(b.g);
      b.g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isImpostor) o.geometry.dispose(); });
      this.blocks.delete(k);
    }
    // по одному блоку за кадр — без рывков; сначала ближние
    const todo = [...want].filter(([k, lod]) => !this.blocks.has(k) || this.blocks.get(k).lod !== lod);
    if (todo.length) {
      todo.sort((a, b) => {
        const [ax, az] = a[0].split(',').map(Number), [cx, cz] = b[0].split(',').map(Number);
        return Math.hypot(ax - bx, az - bz) - Math.hypot(cx - bx, cz - bz);
      });
      const [key, lod] = todo[0];
      const [x, z] = key.split(',').map(Number);
      const g = this.buildBlock(x, z, lod);
      const old = this.blocks.get(key);
      if (old) { this.scene.remove(old.g); old.g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else if (o.isImpostor) o.geometry.dispose(); }); }
      this.scene.add(g);
      this.blocks.set(key, { g, lod });
    }
    return todo.length;
  }
}
