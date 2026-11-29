// Камни и сухие кусты вокруг игрока (инстансинг по чанкам).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rocksInCell, bushesInCell, PROP_CELL } from './height.js';
import { rockGeometry } from './rockShapes.js';
import { patchMaterial } from './atmosphere.js';
import { GLSL_NOISE } from './glsl.js';
import { mulberry32 } from './noise.js';

const BLOCK = 256; // размер блока пропсов
const CELLS = BLOCK / PROP_CELL;

function bushGeometry() {
  const rnd = mulberry32(5);
  const parts = [];
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, tilt = 0.35 + rnd() * 0.7, len = 0.5 + rnd() * 0.7;
    const g = new THREE.CylinderGeometry(0.008, 0.022, len, 4, 1);
    g.translate(0, len / 2, 0);
    g.rotateZ(tilt); g.rotateY(a);
    parts.push(g);
    // ветки второго порядка
    for (let k = 0; k < 2; k++) {
      const l2 = len * 0.45;
      const g2 = new THREE.CylinderGeometry(0.004, 0.01, l2, 3, 1);
      g2.translate(0, l2 / 2, 0);
      g2.rotateZ(tilt + 0.6 * (k ? 1 : -1)); g2.rotateY(a + (k ? 0.5 : -0.5));
      const tip = new THREE.Vector3(0, len * (0.5 + 0.3 * k), 0).applyEuler(new THREE.Euler(0, 0, tilt)).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
      g2.translate(tip.x, tip.y, tip.z);
      parts.push(g2);
    }
  }
  for (let i = 0; i < 10; i++) {
    const g = new THREE.IcosahedronGeometry(0.09 + rnd() * 0.08, 0);
    const a = rnd() * Math.PI * 2, r = 0.2 + rnd() * 0.45;
    g.translate(Math.cos(a) * r, 0.35 + rnd() * 0.45, Math.sin(a) * r);
    parts.push(g);
  }
  const clean = parts.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; });
  const m = mergeGeometries(clean);
  m.computeVertexNormals();
  return m;
}

function rockMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0 });
  const extra = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRP = position * 3.0;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRP;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float n = fbm4(vRP.xz + vRP.y) ;
        float n2 = vnoise(vRP.xy * 4.0 + vRP.z * 2.0);
        vec3 base = mix(vec3(0.3, 0.14, 0.07), vec3(0.55, 0.34, 0.2), n);
        base = mix(base, vec3(0.12, 0.07, 0.05), smoothstep(0.65, 0.9, n2) * 0.5);
        // пыль на верхушке
        base = mix(base, vec3(0.75, 0.5, 0.28), smoothstep(0.4, 0.95, vNormal.y * 0.5 + 0.5) * 0.35);
        diffuseColor.rgb *= base;`);
  };
  extra.key = 'rock';
  return patchMaterial(mat, extra);
}

export class Props {
  constructor(scene, quality) {
    this.scene = scene;
    this.radius = quality.propRadius;
    this.blocks = new Map();
    this.rockMat = rockMaterial();
    this.bushMat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x6e5a3c, roughness: 0.95 }));
    this.bushGeo = bushGeometry();
    this.queue = [];
  }

  buildBlock(bx, bz) {
    const rocks = [[], [], [], []], bushes = [];
    for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) {
      const cx = bx * CELLS + i, cz = bz * CELLS + j;
      for (const r of rocksInCell(cx, cz)) rocks[r.t].push(r);
      for (const b of bushesInCell(cx, cz)) bushes.push(b);
    }
    const group = new THREE.Group();
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const col = new THREE.Color();
    rocks.forEach((list, t) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(rockGeometry(t), this.rockMat, list.length);
      list.forEach((r, k) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r.ry);
        m.compose(p.set(r.x, r.y, r.z), q, s.set(r.s, r.s * r.sy, r.s));
        im.setMatrixAt(k, m);
        col.setHSL(0.05 + (k % 5) * 0.006, 0.4, 0.75 + (k % 3) * 0.08);
        im.setColorAt(k, col);
      });
      im.castShadow = true; im.receiveShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    });
    if (bushes.length) {
      const im = new THREE.InstancedMesh(this.bushGeo, this.bushMat, bushes.length);
      bushes.forEach((b, k) => {
        q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b.ry);
        m.compose(p.set(b.x, b.y - 0.05, b.z), q, s.setScalar(b.s));
        im.setMatrixAt(k, m);
        col.setHSL(0.09 + (k % 4) * 0.02, 0.3, 0.6 + (k % 3) * 0.12);
        im.setColorAt(k, col);
      });
      im.castShadow = true;
      im.computeBoundingSphere();
      group.add(im);
    }
    return group;
  }

  update(focus) {
    const bx = Math.floor(focus.x / BLOCK), bz = Math.floor(focus.z / BLOCK);
    const R = this.radius;
    const want = new Set();
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) want.add(`${bx + dx},${bz + dz}`);
    for (const [k, g] of this.blocks) if (!want.has(k)) {
      this.scene.remove(g);
      g.traverse((o) => { if (o.isInstancedMesh) o.dispose(); });
      this.blocks.delete(k);
    }
    // по одному блоку за кадр — без рывков
    const missing = [...want].filter((k) => !this.blocks.has(k));
    if (missing.length) {
      missing.sort((a, b) => {
        const [ax, az] = a.split(',').map(Number), [cx, cz] = b.split(',').map(Number);
        return Math.hypot(ax - bx, az - bz) - Math.hypot(cx - bx, cz - bz);
      });
      const [x, z] = missing[0].split(',').map(Number);
      const g = this.buildBlock(x, z);
      this.scene.add(g);
      this.blocks.set(missing[0], g);
    }
    return missing.length;
  }
}
