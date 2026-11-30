// Ориентиры открытого мира: оазис, руины, заправка, каменная арка, самолёт, лагерь.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LANDMARKS, landmarkBaseY, heightAt, oasisWater, waters, worldId } from './height.js';
import { moscowBuilders } from './moscowBuild.js';
import { patchMaterial, patchFog, atmo } from './atmosphere.js';
import { createNoise2D, mulberry32 } from './noise.js';
import { GLSL_NOISE } from './glsl.js';

const std = (p, key) => patchMaterial(new THREE.MeshStandardMaterial(p), Object.assign(() => {}, { key }));

function cleanG(g) {
  const n = g.index ? g.toNonIndexed() : g;
  if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
  for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k);
  return n;
}
function merged(list, mat, cast = true) {
  const m = new THREE.Mesh(mergeGeometries(list.map(cleanG)), mat);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}

function sandstoneMat() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const extra = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP2;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWP2 = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP2;\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float n = fbm4(vWP2.xz * 0.6 + vWP2.y * 0.9);
        vec3 c = mix(vec3(0.62, 0.42, 0.25), vec3(0.78, 0.6, 0.4), n);
        c *= 0.8 + 0.2 * vnoise(vWP2.xy * 7.0 + vWP2.z * 3.0);
        c = mix(c, vec3(0.32, 0.2, 0.12), smoothstep(0.7, 0.95, vnoise(vWP2.xz * 2.0 + vWP2.y)) * 0.4);
        diffuseColor.rgb *= c;`);
  };
  extra.key = 'sandstone';
  return patchMaterial(mat, extra);
}

export function waterMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x0f3a3a, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.88, envMapIntensity: 1.4 });
  mat.onBeforeCompile = (shader) => {
    patchFog(shader);
    shader.uniforms.uTime = atmo.uTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uTime; varying vec3 vWW;\n${GLSL_NOISE}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec2 p = vWW.xz;
          float e = 0.15;
          float h0 = vnoise(p * 0.9 + uTime * 0.25) + 0.5 * vnoise(p * 2.3 - uTime * 0.4);
          float hx = vnoise((p + vec2(e, 0.0)) * 0.9 + uTime * 0.25) + 0.5 * vnoise((p + vec2(e, 0.0)) * 2.3 - uTime * 0.4);
          float hz = vnoise((p + vec2(0.0, e)) * 0.9 + uTime * 0.25) + 0.5 * vnoise((p + vec2(0.0, e)) * 2.3 - uTime * 0.4);
          vec3 wn = normalize(vec3(-(hx - h0) / e * 0.08, 1.0, -(hz - h0) / e * 0.08));
          normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
        }`);
  };
  mat.customProgramCacheKey = () => 'water';
  return mat;
}

function palm(rnd, mats) {
  const g = new THREE.Group();
  const h = 7 + rnd() * 5;
  const lean = new THREE.Vector3(rnd() - 0.5, 0, rnd() - 0.5).normalize().multiplyScalar(1.5 + rnd() * 2);
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean.x * 0.2, h * 0.55, lean.z * 0.2), new THREE.Vector3(lean.x, h, lean.z));
  const trunk = new THREE.TubeGeometry(curve, 24, 0.22, 8, false);
  // «чешуйки» ствола
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const ring = Math.floor(i / 9);
    const bump = (ring % 2) * 0.03;
    const t = ring / 24;
    const c = curve.getPoint(t);
    const v = new THREE.Vector3().fromBufferAttribute(pos, i).sub(c);
    v.multiplyScalar((1.15 - t * 0.35) + bump * 3);
    pos.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
  }
  trunk.computeVertexNormals();
  const tm = new THREE.Mesh(trunk, mats.trunk);
  tm.castShadow = true; tm.receiveShadow = true;
  g.add(tm);
  const top = curve.getPoint(1);
  const fronds = [];
  const nF = 11;
  for (let i = 0; i < nF; i++) {
    const a = (i / nF) * Math.PI * 2 + rnd() * 0.3;
    const len = 3.6 + rnd() * 1.4;
    const segs = 10;
    const verts = [], idx = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.55 + 0.05;
      const x = t * len, y = 0.6 * t * len * (1 - t * 1.4) - t * t * 0.8;
      verts.push(x, y, -w, x, y + 0.12, 0, x, y, w);
      if (s < segs) {
        const b = s * 3;
        idx.push(b, b + 3, b + 1, b + 1, b + 3, b + 4, b + 1, b + 4, b + 2, b + 2, b + 4, b + 5);
      }
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    fg.setIndex(idx);
    fg.computeVertexNormals();
    fg.rotateX((rnd() - 0.5) * 0.3);
    fg.rotateZ(-0.1 - rnd() * 0.35);
    fg.rotateY(a);
    fg.translate(top.x, top.y, top.z);
    fronds.push(fg);
  }
  const fm = new THREE.Mesh(mergeGeometries(fronds.map((f) => { f.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(f.attributes.position.count * 2), 2)); return f; })), mats.frond);
  fm.castShadow = true;
  g.add(fm);
  // финики
  const dates = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35, 1), mats.dates);
  dates.position.copy(top).add(new THREE.Vector3(0, -0.35, 0));
  g.add(dates);
  return { group: g, height: h };
}

export class Landmarks {
  constructor(scene, physics) {
    this.scene = scene;
    this.physics = physics;
    this.lights = [];
    this.mats = {
      stone: sandstoneMat(),
      trunk: std({ color: 0x5a4632, roughness: 0.95 }, 'trunk'),
      frond: std({ color: 0x3f5a1e, roughness: 0.75, side: THREE.DoubleSide }, 'frond'),
      dates: std({ color: 0x6a3510, roughness: 0.6 }, 'dates'),
      grass: std({ color: 0x5b6b2a, roughness: 0.9 }, 'grass'),
      metal: std({ color: 0x8a8f93, roughness: 0.45, metalness: 0.8 }, 'metalL'),
      rust: std({ color: 0x6b3a20, roughness: 0.85, metalness: 0.4 }, 'rust'),
      paintRed: std({ color: 0xa3261c, roughness: 0.6, metalness: 0.2 }, 'pred'),
      white: std({ color: 0xd8d2c4, roughness: 0.8 }, 'white'),
      dark: std({ color: 0x1a1a1a, roughness: 0.4, metalness: 0.2 }, 'darkL'),
      fabricA: std({ color: 0x7a2a1a, roughness: 0.95, side: THREE.DoubleSide }, 'fabA'),
      fabricB: std({ color: 0xc8b48a, roughness: 0.95, side: THREE.DoubleSide }, 'fabB'),
      wood: std({ color: 0x4a3220, roughness: 0.9 }, 'wood'),
      ember: new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xff5a10, emissiveIntensity: 6 }),
    };
    for (const l of LANDMARKS) {
      if (!l.kind) continue;
      const g = new THREE.Group();
      const y = landmarkBaseY(l.id);
      g.position.set(l.x, y, l.z);
      if (this[l.kind]) this[l.kind](g, l, y);
      scene.add(g);
    }
    if (worldId === 'moscow') this.buildCity();
  }

  box(x, y, z, hx, hy, hz, rotY = 0) {
    const d = RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z)
      .setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) }).setFriction(0.7);
    this.physics.addStatic(d);
  }
  cyl(x, y, z, hh, r) { this.physics.addStatic(RAPIER.ColliderDesc.cylinder(hh, r).setTranslation(x, y, z)); }

  oasis(g, l, y) {
    const w = oasisWater();
    const water = new THREE.Mesh(new THREE.CircleGeometry(w.r, 64), waterMaterial());
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, w.y - y, 0);
    water.receiveShadow = true;
    g.add(water);
    // вода — тормозит машину (мягкий сенсор не нужен: просто мелко)
    const rnd = mulberry32(42);
    for (let i = 0; i < 14; i++) {
      const a = rnd() * Math.PI * 2, r = w.r + 4 + rnd() * 22;
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      const p = palm(rnd, this.mats);
      const gy = heightAt(l.x + px, l.z + pz) - y;
      p.group.position.set(px, gy - 0.2, pz);
      p.group.rotation.y = rnd() * 6;
      g.add(p.group);
      this.cyl(l.x + px, y + gy + 2, l.z + pz, 2.2, 0.3);
    }
    // трава у воды
    const blades = [];
    for (let i = 0; i < 900; i++) {
      const a = rnd() * Math.PI * 2, r = w.r - 1 + rnd() * 14;
      const px = Math.cos(a) * r, pz = Math.sin(a) * r;
      const h = 0.4 + rnd() * 0.9;
      const c = new THREE.ConeGeometry(0.05, h, 3, 1);
      c.translate(0, h / 2, 0);
      c.rotateZ((rnd() - 0.5) * 0.6); c.rotateX((rnd() - 0.5) * 0.6);
      c.translate(px, heightAt(l.x + px, l.z + pz) - y - 0.05, pz);
      blades.push(c);
    }
    g.add(merged(blades, this.mats.grass, false));
  }

  ruins(g, l, y) {
    const rnd = mulberry32(7);
    const stones = [];
    // колоннада
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 9; i++) {
        const x = -28 + i * 7, z = row * 18 - 9;
        const broken = rnd() < 0.4;
        const h = broken ? 2 + rnd() * 5 : 9.5;
        const col = new THREE.CylinderGeometry(0.85, 0.95, h, 48, 6);
        const p = col.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const ang = Math.atan2(p.getZ(k), p.getX(k));
          const f = 1 - 0.035 * Math.pow(Math.abs(Math.sin(ang * 8)), 0.5);
          p.setX(k, p.getX(k) * f); p.setZ(k, p.getZ(k) * f);
        }
        col.computeVertexNormals();
        col.translate(x, h / 2 + 0.6, z);
        stones.push(col);
        stones.push(new THREE.BoxGeometry(2.2, 0.6, 2.2).translate(x, 0.3, z));
        if (!broken) stones.push(new THREE.BoxGeometry(2.1, 0.5, 2.1).translate(x, h + 0.85, z));
        this.cyl(l.x + x, y + h / 2, l.z + z, h / 2 + 0.6, 1.0);
        if (broken && rnd() < 0.7) {
          // упавший кусок
          const fl = new THREE.CylinderGeometry(0.85, 0.85, 3 + rnd() * 2, 16);
          fl.rotateZ(Math.PI / 2); fl.rotateY(rnd() * 3);
          fl.translate(x + (rnd() - 0.5) * 6, 0.7, z + (row ? 3 : -3) + rnd() * 2);
          stones.push(fl);
        }
      }
    }
    // антаблемент на целых колоннах
    stones.push(new THREE.BoxGeometry(22, 1.4, 2.4).translate(14, 10.9, 9));
    // стены из блоков
    for (let i = 0; i < 40; i++) {
      const wx = -34 + (i % 10) * 3.2, wy = Math.floor(i / 10) * 1.6, wz = 24;
      if (wy > 0 && rnd() < 0.35) continue;
      stones.push(new THREE.BoxGeometry(3.1, 1.55, 1.6).translate(wx + (rnd() - 0.5) * 0.2, wy + 0.78, wz + (rnd() - 0.5) * 0.3));
    }
    this.box(l.x - 19.6, y + 3, l.z + 24, 16.5, 3.2, 0.8);
    // арка-ворота
    stones.push(new THREE.BoxGeometry(2.4, 8, 2.4).translate(18, 4, 24));
    stones.push(new THREE.BoxGeometry(2.4, 8, 2.4).translate(28, 4, 24));
    const arch = new THREE.TorusGeometry(5, 1.2, 10, 24, Math.PI);
    arch.translate(23, 8, 24);
    stones.push(arch);
    this.box(l.x + 18, y + 4, l.z + 24, 1.2, 4, 1.2);
    this.box(l.x + 28, y + 4, l.z + 24, 1.2, 4, 1.2);
    // ступени-платформа
    stones.push(new THREE.BoxGeometry(66, 0.6, 30).translate(0, -0.25, 0));
    g.add(merged(stones, this.mats.stone));
    this.box(l.x, y - 0.25, l.z, 33, 0.3, 15);
  }

  station(g, l, y) {
    const M = this.mats;
    // навес
    g.add(merged([new THREE.BoxGeometry(16, 0.8, 9).translate(0, 5.6, 0)], M.white));
    g.add(merged([new THREE.BoxGeometry(16.2, 0.25, 9.2).translate(0, 5.1, 0)], M.paintRed));
    const pillars = [];
    for (const px of [-6.5, 6.5]) for (const pz of [-3, 3]) {
      pillars.push(new THREE.BoxGeometry(0.5, 5.2, 0.5).translate(px, 2.6, pz));
      this.box(l.x + px, y + 2.6, l.z + pz, 0.25, 2.6, 0.25);
    }
    g.add(merged(pillars, M.metal));
    // колонки
    for (const px of [-3, 3]) {
      g.add(merged([new THREE.BoxGeometry(0.9, 1.8, 0.6).translate(px, 0.9, 0)], M.paintRed));
      g.add(merged([new THREE.BoxGeometry(0.6, 0.4, 0.62).translate(px, 1.4, 0)], M.dark));
      this.box(l.x + px, y + 0.9, l.z, 0.45, 0.9, 0.3);
    }
    g.add(merged([new THREE.BoxGeometry(10, 0.3, 3).translate(0, 0.15, 0)], M.stone));
    // магазин
    g.add(merged([new THREE.BoxGeometry(12, 4, 7).translate(0, 2, -14)], M.white));
    g.add(merged([new THREE.BoxGeometry(12.4, 0.3, 7.4).translate(0, 4.1, -14)], M.rust));
    g.add(merged([new THREE.BoxGeometry(4, 1.6, 0.1).translate(-2.5, 2.2, -10.45), new THREE.BoxGeometry(1.4, 2.6, 0.1).translate(3, 1.3, -10.45)], M.dark));
    this.box(l.x, y + 2, l.z - 14, 6, 2, 3.5);
    // вывеска
    const c = document.createElement('canvas'); c.width = 512; c.height = 256;
    const cx = c.getContext('2d');
    cx.fillStyle = '#e8e0cc'; cx.fillRect(0, 0, 512, 256);
    cx.fillStyle = '#a3261c'; cx.fillRect(0, 0, 512, 60); cx.fillRect(0, 196, 512, 60);
    cx.fillStyle = '#222'; cx.font = 'bold 92px Helvetica, Arial'; cx.textAlign = 'center'; cx.fillText('ТОПЛИВО', 256, 160);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.BoxGeometry(5, 2.5, 0.2), [M.rust, M.rust, M.rust, M.rust, patchMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 })), M.rust]);
    sign.position.set(11, 8, 4); sign.rotation.z = 0.06; sign.castShadow = true;
    g.add(sign);
    g.add(merged([new THREE.CylinderGeometry(0.2, 0.2, 7, 8).translate(11, 3.5, 4)], M.rust));
    this.cyl(l.x + 11, y + 3.5, l.z + 4, 3.5, 0.25);
    // ржавая машина
    const wreck = [new THREE.BoxGeometry(1.8, 0.8, 4.2).translate(0, 0.5, 0), new THREE.BoxGeometry(1.6, 0.6, 2).translate(0, 1.2, -0.3)];
    const wm = merged(wreck, M.rust);
    wm.position.set(-12, 0, -4); wm.rotation.set(0.05, 0.6, 0.12);
    g.add(wm);
    this.box(l.x - 12, y + 0.7, l.z - 4, 0.9, 0.7, 2.1, 0.6);
    g.add(merged([new THREE.BoxGeometry(30, 0.15, 26).translate(0, -0.1, -5)], M.dark, false));
  }

  arch(g, l, y) {
    const noise = createNoise2D(99);
    const geo = new THREE.TorusGeometry(22, 5.5, 18, 48, Math.PI);
    const p = geo.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n = noise(v.x * 0.12, v.y * 0.12 + v.z * 0.1) * 1.8 + noise(v.x * 0.4, v.y * 0.4) * 0.5;
      v.multiplyScalar(1 + n * 0.03);
      v.z *= 1.5;
      v.z += n * 0.8;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    geo.translate(0, -2, 0);
    const mesh = new THREE.Mesh(geo, this.mats.stone);
    mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh);
    // столбы арки — физика из выпуклых кусков
    for (let k = 0; k < 10; k++) {
      const a0 = (k / 10) * Math.PI, a1 = ((k + 1) / 10) * Math.PI;
      const pts = [];
      for (const a of [a0, a1]) for (let s = 0; s < 8; s++) {
        const b = (s / 8) * Math.PI * 2;
        const r = 22 + Math.cos(b) * 5.2;
        pts.push(Math.cos(a) * r, Math.sin(a) * r - 2, Math.sin(b) * 5.2 * 1.5);
      }
      const d = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
      if (d) this.physics.addStatic(d.setTranslation(l.x, y, l.z));
    }
    // валуны вокруг
    const rnd = mulberry32(3);
    const rocks = [];
    for (let i = 0; i < 14; i++) {
      const r = new THREE.IcosahedronGeometry(1.5 + rnd() * 3.5, 1);
      const a = rnd() * 6.28, d = 30 + rnd() * 30;
      r.scale(1, 0.6 + rnd() * 0.4, 1);
      r.translate(Math.cos(a) * d, 0, Math.sin(a) * d);
      rocks.push(r);
    }
    g.add(merged(rocks, this.mats.stone));
  }

  wreck(g, l, y) {
    const M = this.mats;
    const f = new THREE.CylinderGeometry(1.5, 1.1, 14, 20, 4, true);
    f.rotateX(Math.PI / 2);
    const nose = new THREE.SphereGeometry(1.5, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    nose.rotateX(Math.PI / 2); nose.translate(0, 0, 7);
    const fus = merged([f, nose], M.metal);
    fus.position.set(0, 1.0, 0); fus.rotation.set(0.04, 0.3, 0.18);
    g.add(fus);
    this.box(l.x, y + 1.2, l.z, 1.5, 1.4, 7, 0.3);
    const wing = merged([new THREE.BoxGeometry(9, 0.25, 2.6).translate(-5.8, 0.3, 1)], M.metal);
    wing.rotation.set(0, 0.3, -0.08);
    g.add(wing);
    this.box(l.x - 5, y + 0.3, l.z + 2.4, 4.5, 0.3, 1.3, 0.3);
    const wing2 = merged([new THREE.BoxGeometry(6, 0.25, 2.4)], M.metal);
    wing2.position.set(9, 0.15, -5); wing2.rotation.set(0.3, 1.2, 0.2);
    g.add(wing2);
    const tail = merged([new THREE.BoxGeometry(0.25, 3.2, 2.2).translate(0, 1.6, 0), new THREE.BoxGeometry(4.5, 0.2, 1.6)], M.paintRed);
    tail.position.set(-3, 0.5, -12); tail.rotation.set(0.5, 0.9, 1.1);
    g.add(tail);
    this.box(l.x - 3, y + 1, l.z - 12, 1.2, 1.2, 1.2);
    const prop = merged([new THREE.BoxGeometry(0.2, 3.6, 0.3), new THREE.BoxGeometry(3.6, 0.2, 0.3)], M.dark);
    prop.position.set(0.8, 1.6, 8.3); prop.rotation.set(0.2, 0.3, 0.6);
    g.add(prop);
  }

  camp(g, l, y) {
    const M = this.mats;
    const rnd = mulberry32(11);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.3, d = 14 + rnd() * 6;
      const tent = new THREE.ConeGeometry(4 + rnd() * 1.5, 3.2 + rnd(), 6, 1, true);
      tent.translate(0, 1.6, 0);
      const t = merged([tent], i % 2 ? M.fabricA : M.fabricB);
      t.position.set(Math.cos(a) * d, heightAt(l.x + Math.cos(a) * d, l.z + Math.sin(a) * d) - y, Math.sin(a) * d);
      t.rotation.y = rnd() * 3;
      t.scale.set(1, 1, 0.75);
      g.add(t);
      this.cyl(l.x + t.position.x, y + t.position.y + 1.5, l.z + t.position.z, 1.5, 3.2);
    }
    // костёр
    const logs = [];
    for (let i = 0; i < 6; i++) {
      const c = new THREE.CylinderGeometry(0.1, 0.12, 1.4, 6);
      c.rotateZ(Math.PI / 2 - 0.4); c.rotateY((i / 6) * Math.PI * 2); c.translate(0, 0.25, 0);
      logs.push(c);
    }
    g.add(merged(logs, M.wood));
    const stones = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      stones.push(new THREE.IcosahedronGeometry(0.28, 0).translate(Math.cos(a) * 1.1, 0.1, Math.sin(a) * 1.1));
    }
    g.add(merged(stones, M.stone));
    const ember = new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), M.ember);
    ember.scale.y = 0.4; ember.position.y = 0.15;
    g.add(ember);
    const fire = new THREE.PointLight(0xff7a2a, 0, 28, 2);
    fire.position.set(0, 1.2, 0);
    g.add(fire);
    this.fire = fire;
    this.ember = ember;
    // ковры и ящики
    g.add(merged([new THREE.PlaneGeometry(4, 2.5).rotateX(-Math.PI / 2).translate(4, 0.05, 2)], M.fabricA, false));
    g.add(merged([new THREE.BoxGeometry(1, 0.8, 0.8).translate(-4, 0.4, 3), new THREE.BoxGeometry(0.8, 0.6, 0.8).translate(-4.6, 0.3, 4.2)], M.wood));
  }

  // ================= ТАЙГА =================
  logPile(g, x, z, n = 6, rotY = 0) {
    const logs = [];
    let k = 0;
    for (let row = 0; row < 3; row++) for (let i = 0; i < n - row; i++, k++) {
      const c = new THREE.CylinderGeometry(0.3, 0.3, 6, 12);
      c.rotateX(Math.PI / 2);
      c.translate((i - (n - row - 1) / 2) * 0.62, 0.3 + row * 0.54, 0);
      logs.push(c);
    }
    const m = merged(logs, this.mats.wood);
    m.position.set(x, heightAt(g.position.x + x, g.position.z + z) - g.position.y, z); m.rotation.y = rotY;
    g.add(m);
    this.box(g.position.x + x, g.position.y + m.position.y + 0.9, g.position.z + z, n * 0.31, 0.9, 3, rotY);
  }

  sawmill(g, l, y) {
    const M = this.mats;
    const shed = merged([new THREE.BoxGeometry(18, 6, 10).translate(0, 3, 0)], M.wood);
    g.add(shed);
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(7.5, 7.5, 19, 3, 1), M.rust);
    roof.rotation.z = Math.PI / 2; roof.rotation.x = Math.PI / 6; roof.position.y = 7.5; roof.scale.set(1, 1, 0.6); roof.castShadow = true;
    g.add(roof);
    this.box(l.x, y + 3, l.z, 9, 3, 5);
    const blade = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.06, 32), M.metal);
    blade.rotation.z = Math.PI / 2; blade.position.set(0, 2.2, 5.6); g.add(blade);
    for (let i = 0; i < 4; i++) this.logPile(g, -14 + i * 9, 14, 6 - (i % 2));
    g.add(merged([new THREE.BoxGeometry(2, 0.3, 14).translate(10, 1.2, 12)], M.metal));
    const chimney = merged([new THREE.CylinderGeometry(0.5, 0.6, 9, 12).translate(-7, 4.5, -3)], M.rust);
    g.add(chimney);
  }

  tower(g, l, y) {
    const M = this.mats;
    const parts = [];
    const H = 42;
    for (let k = 0; k < 4; k++) {
      const a = k / 4 * Math.PI * 2 + Math.PI / 4;
      const p0 = new THREE.Vector3(Math.cos(a) * 3.5, 0, Math.sin(a) * 3.5), p1 = new THREE.Vector3(Math.cos(a) * 0.6, H, Math.sin(a) * 0.6);
      const d = p1.clone().sub(p0); const c = new THREE.CylinderGeometry(0.12, 0.12, d.length(), 6);
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()));
      c.translate((p0.x + p1.x) / 2, H / 2, (p0.z + p1.z) / 2);
      parts.push(c);
    }
    for (let i = 1; i < 10; i++) {
      const t = i / 10, r = 3.5 * (1 - t) + 0.6 * t;
      parts.push(new THREE.TorusGeometry(r * 1.41, 0.07, 4, 4).rotateX(Math.PI / 2).rotateY(Math.PI / 4).translate(0, t * H, 0));
    }
    g.add(merged(parts, M.paintRed));
    for (const [hh, ang] of [[30, 0.4], [36, 2.2]]) {
      const dish = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3), M.white);
      dish.position.set(Math.cos(ang) * 1.2, hh, Math.sin(ang) * 1.2); dish.rotation.set(Math.PI / 2, 0, ang); g.add(dish);
    }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff2010, emissiveIntensity: 6 }));
    lamp.position.y = H + 0.5; g.add(lamp);
    this.towerLamp = lamp;
    g.add(merged([new THREE.BoxGeometry(5, 3, 4).translate(8, 1.5, 0)], M.white));
    this.box(l.x + 8, y + 1.5, l.z, 2.5, 1.5, 2);
    this.cyl(l.x, y + H / 2, l.z, H / 2, 2.2);
  }

  mine(g, l, y) {
    const M = this.mats;
    // склон-холм с порталом
    const hill = new THREE.Mesh(new THREE.SphereGeometry(22, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.stone);
    hill.scale.set(1.3, 0.55, 1); hill.position.set(0, -1, -18); hill.castShadow = true; hill.receiveShadow = true; g.add(hill);
    const portal = [new THREE.BoxGeometry(0.5, 5, 0.5).translate(-2.5, 2.5, 3), new THREE.BoxGeometry(0.5, 5, 0.5).translate(2.5, 2.5, 3), new THREE.BoxGeometry(6, 0.6, 0.6).translate(0, 5, 3)];
    g.add(merged(portal, M.wood));
    const dark = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ color: 0x050403 }));
    dark.position.set(0, 2.4, 2.9); g.add(dark);
    const rails = [];
    for (let i = 0; i < 14; i++) rails.push(new THREE.BoxGeometry(2, 0.12, 0.25).translate(0, 0.06, 3 + i * 1.2));
    rails.push(new THREE.BoxGeometry(0.1, 0.12, 17).translate(-0.6, 0.15, 11), new THREE.BoxGeometry(0.1, 0.12, 17).translate(0.6, 0.15, 11));
    g.add(merged(rails, M.rust));
    for (const zz of [8, 13]) {
      const cart = merged([new THREE.BoxGeometry(1.6, 1, 2).translate(0, 0.8, zz)], M.rust);
      g.add(cart);
      this.box(l.x, y + 0.8, l.z + zz, 0.8, 0.6, 1);
    }
    this.box(l.x, y + 4, l.z - 18, 26, 4, 20);
  }

  meteo(g, l, y) {
    const M = this.mats;
    g.add(merged([new THREE.BoxGeometry(7, 3.2, 5).translate(0, 1.6, 0)], M.white));
    const roof = new THREE.Mesh(new THREE.ConeGeometry(5.2, 2, 4), M.paintRed); roof.position.y = 4.2; roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.75); g.add(roof);
    this.box(l.x, y + 1.6, l.z, 3.5, 1.6, 2.5);
    g.add(merged([new THREE.CylinderGeometry(0.08, 0.08, 10, 8).translate(9, 5, 0)], M.metal));
    for (let i = 0; i < 3; i++) {
      const cup = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.metal);
      cup.position.set(9 + Math.cos(i * 2.1) * 0.6, 10.2, Math.sin(i * 2.1) * 0.6); g.add(cup);
    }
    g.add(merged([new THREE.BoxGeometry(1.2, 1.2, 1.2).translate(-7, 1.6, 3), new THREE.BoxGeometry(0.1, 1, 0.1).translate(-7, 0.5, 3)], M.white));
    const fence = [];
    for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; fence.push(new THREE.BoxGeometry(0.1, 1.2, 0.1).translate(Math.cos(a) * 14, 0.6, Math.sin(a) * 14)); }
    g.add(merged(fence, M.wood));
  }

  geo(g, l, y) {
    const M = this.mats;
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2;
      const t = merged([new THREE.ConeGeometry(2.6, 2.6, 4, 1, true).translate(0, 1.3, 0)], i % 2 ? M.fabricA : M.fabricB);
      t.position.set(Math.cos(a) * 12, 0, Math.sin(a) * 12); t.rotation.y = a; g.add(t);
      this.cyl(l.x + Math.cos(a) * 12, y + 1.3, l.z + Math.sin(a) * 12, 1.3, 2);
    }
    // буровая вышка
    const rig = [];
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) rig.push(new THREE.CylinderGeometry(0.1, 0.1, 12, 6).translate(sx * 1.2, 6, sz * 1.2));
    for (let h = 2; h < 12; h += 2.5) rig.push(new THREE.BoxGeometry(2.6, 0.12, 2.6).translate(0, h, 0));
    g.add(merged(rig, M.paintRed));
    this.box(l.x, y + 6, l.z, 1.4, 6, 1.4);
    this.logPile(g, 8, -6, 4, 0.6);
  }

  lake(g, l, y) {
    const w = waters()[0];
    const ice = new THREE.Mesh(new THREE.CircleGeometry(w.r, 96), new THREE.MeshPhysicalMaterial({ color: 0xb8d4e0, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.15, envMapIntensity: 1.3 }));
    ice.material.onBeforeCompile = patchFog;
    ice.rotation.x = -Math.PI / 2;
    ice.position.y = w.y - y + 0.02;
    ice.receiveShadow = true;
    g.add(ice);
    const col = this.physics.addStatic(RAPIER.ColliderDesc.cylinder(1, w.r).setTranslation(w.x, w.y - 1, w.z).setFriction(0.15));
    this.physics.terrainHandles.add(col.handle);
    // рыбацкие домики на льду
    for (let i = 0; i < 3; i++) {
      const a = 0.8 + i * 1.9, d = w.r * 0.55;
      const hut = merged([new THREE.BoxGeometry(2.4, 2.2, 2.4).translate(0, 1.1, 0)], i % 2 ? this.mats.paintRed : this.mats.wood);
      hut.position.set(Math.cos(a) * d, w.y - y, Math.sin(a) * d); g.add(hut);
      this.box(w.x + Math.cos(a) * d, w.y + 1.1, w.z + Math.sin(a) * d, 1.2, 1.1, 1.2);
    }
  }

  // ================= ДЖУНГЛИ =================
  mossMat() {
    if (!this._moss) {
      this._moss = sandstoneMat();
      this._moss.color.set(0x9aa47a);
    }
    return this._moss;
  }

  temple(g, l, y) {
    const mat = this.mossMat();
    const parts = [];
    const tiers = 6;
    for (let i = 0; i < tiers; i++) {
      const w = 44 - i * 6.5, h = 3.4;
      parts.push(new THREE.BoxGeometry(w, h, w).translate(0, h / 2 + i * h, 0));
      this.box(l.x, y + h / 2 + i * h, l.z, w / 2, h / 2, w / 2);
    }
    // лестница
    for (let k = 0; k < 30; k++) parts.push(new THREE.BoxGeometry(6, 0.68, 1.2).translate(0, 0.34 + k * 0.68, 22 - k * 0.75));
    // святилище наверху
    const topY = tiers * 3.4;
    parts.push(new THREE.BoxGeometry(9, 5, 9).translate(0, topY + 2.5, 0));
    parts.push(new THREE.BoxGeometry(11, 1, 11).translate(0, topY + 5.5, 0));
    for (const sx of [-1, 1]) parts.push(new THREE.BoxGeometry(1.2, 4, 1.2).translate(sx * 2.4, topY + 2, 4.6));
    g.add(merged(parts, mat));
    const door = new THREE.Mesh(new THREE.PlaneGeometry(3, 3.4), new THREE.MeshBasicMaterial({ color: 0x050403 }));
    door.position.set(0, topY + 1.7, 4.52); g.add(door);
    // факелы
    for (const sx of [-1, 1]) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8), this.mats.ember); f.position.set(sx * 5, topY + 1.2, 5.5); g.add(f);
    }
    // лианы
    const vines = [];
    for (let i = 0; i < 40; i++) {
      const a = i / 40 * Math.PI * 2, r = 20 + (i % 3) * 3, len = 2 + (i % 5);
      vines.push(new THREE.BoxGeometry(0.08, len, 0.08).translate(Math.cos(a) * r, 3.4 * (1 + (i % 3)) - len / 2, Math.sin(a) * r));
    }
    g.add(merged(vines, this.mats.grass, false));
  }

  falls(g, l, y) {
    // точка обрыва плато
    const C = { x: l.x + 120, z: l.z + 60 };
    const dx = l.x - C.x, dz = l.z - C.z, dl = Math.hypot(dx, dz);
    const ux = dx / dl, uz = dz / dl;
    const E = { x: C.x + ux * 163, z: C.z + uz * 163 };
    const top = heightAt(C.x, C.z), base = heightAt(E.x + ux * 30, E.z + uz * 30);
    const H = Math.max(8, top - base);
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(14, H, 1, 1), new THREE.ShaderMaterial({
      uniforms: { uTime: atmo.uTime },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ float s = h(vec2(floor(vUv.x * 40.0), 1.0)); float y = fract(vUv.y * 3.0 + uTime * (1.2 + s));
          float streak = smoothstep(0.0, 0.3, y) * smoothstep(1.0, 0.6, y);
          float a = (0.45 + 0.4 * streak) * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
          gl_FragColor = vec4(mix(vec3(0.55, 0.7, 0.75), vec3(0.95), streak) * 1.2, a); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
    wf.position.set(E.x - l.x + ux * 2, base + H / 2 - y, E.z - l.z + uz * 2);
    wf.rotation.y = Math.atan2(ux, uz);
    g.add(wf);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(16, 48), waterMaterial());
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(E.x - l.x + ux * 14, base - y + 0.12, E.z - l.z + uz * 14);
    g.add(pool);
    this.fallsPos = new THREE.Vector3(E.x, base, E.z);
  }

  heads(g, l, y) {
    const mat = this.mossMat();
    for (let i = 0; i < 4; i++) {
      const a = i / 4 * Math.PI * 2 + 0.4, d = 16;
      const head = new THREE.Group();
      const skull = new THREE.Mesh(new THREE.SphereGeometry(3.2, 20, 14), mat); skull.scale.set(1, 1.25, 0.95); skull.position.y = 4; head.add(skull);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.8, 1.4), mat); nose.position.set(0, 3.6, 2.9); head.add(nose);
      const lips = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 1), mat); lips.position.set(0, 2.2, 2.7); head.add(lips);
      for (const sx of [-1, 1]) { const e = new THREE.Mesh(new THREE.BoxGeometry(1, 0.4, 0.6), new THREE.MeshStandardMaterial({ color: 0x222018 })); e.position.set(sx * 1.2, 4.9, 2.85); head.add(e); }
      const helm = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.4, 1.4, 20), mat); helm.position.y = 6.8; head.add(helm);
      head.position.set(Math.cos(a) * d, -0.8, Math.sin(a) * d);
      head.rotation.y = -a + Math.PI / 2 + Math.PI;
      head.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(head);
      this.cyl(l.x + Math.cos(a) * d, y + 3.5, l.z + Math.sin(a) * d, 3.5, 3.1);
    }
  }

  rcamp(g, l, y) {
    const M = this.mats;
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2;
      const t = merged([new THREE.BoxGeometry(5, 2.4, 3.6).translate(0, 1.2, 0)], i % 2 ? M.fabricB : M.grass);
      t.position.set(Math.cos(a) * 13, 0, Math.sin(a) * 13); t.rotation.y = a; g.add(t);
      this.box(l.x + Math.cos(a) * 13, y + 1.2, l.z + Math.sin(a) * 13, 2.5, 1.2, 1.8, a);
    }
    g.add(merged([new THREE.CylinderGeometry(0.06, 0.06, 14, 6).translate(6, 7, -6)], M.metal));
    g.add(merged([new THREE.BoxGeometry(1.4, 1, 0.9).translate(-5, 0.5, 6)], M.paintRed));
    g.add(merged([new THREE.BoxGeometry(6, 0.15, 3).translate(0, 1.6, 0), new THREE.BoxGeometry(0.15, 1.6, 0.15).translate(-2.8, 0.8, -1.3), new THREE.BoxGeometry(0.15, 1.6, 0.15).translate(2.8, 0.8, 1.3)], M.wood));
  }

  boat(g, l, y) {
    const M = this.mats;
    const hull = merged([new THREE.BoxGeometry(4, 2, 12).translate(0, 1, 0), new THREE.CylinderGeometry(0.1, 2, 4, 4, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 4).translate(0, 1, 8)], M.white);
    hull.rotation.set(0.12, 0.6, 0.25); hull.position.y = -0.6; g.add(hull);
    const cab = merged([new THREE.BoxGeometry(3, 2, 4).translate(0, 3, -1)], M.paintRed);
    cab.rotation.copy(hull.rotation); cab.position.y = -0.6; g.add(cab);
    this.box(l.x, y + 0.6, l.z, 2, 1.2, 6, 0.6);
  }

  update(t, night) {
    if (this.towerTip) this.towerTip.material.emissiveIntensity = (t % 2) < 0.3 ? 8 : 1;
    if (this.towerLamp) this.towerLamp.material.emissiveIntensity = (t % 1.5) < 0.2 ? 10 : 1 + night * 2;
    if (this.fire) {
      const fl = 0.75 + 0.25 * Math.sin(t * 13) * Math.sin(t * 7.3 + 1);
      this.fire.intensity = (6 + 30 * night) * fl;
      this.mats.ember.emissiveIntensity = 3 + 5 * fl;
    }
  }
}
Object.assign(Landmarks.prototype, moscowBuilders);
