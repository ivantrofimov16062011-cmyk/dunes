// Процедурная 3D-модель внедорожника «Бархан»: кузов, стёкла, свет, колёса, салон.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { patchFog } from '../world/atmosphere.js';
import { PAINTS_LIST } from './paints.js';
import { RIMS } from './cars.js';
import { GLSL_NOISE } from '../world/glsl.js';

export const PAINTS = PAINTS_LIST;
// покрытия краски
export const FINISHES = [
  { name: 'Глянец', metal: 0.55, rough: 0.32, cc: 1, ccr: 0.06 },
  { name: 'Металлик', metal: 0.9, rough: 0.22, cc: 1, ccr: 0.04 },
  { name: 'Матовый', metal: 0.15, rough: 0.72, cc: 0, ccr: 0.5 },
  { name: 'Хром', metal: 1, rough: 0.06, cc: 1, ccr: 0.02 },
  { name: 'Хамелеон', metal: 0.6, rough: 0.2, cc: 1, ccr: 0.04, irid: 1 },
];
const HEAD_COLORS = [0xfff3dc, 0xffffff, 0xdde8ff, 0xffd36a];
const NEON_COLORS = [0, 0x2a7bff, 0xff2a3a, 0x2aff7a, 0xb040ff, 0xff8a1a, 0xf0f4ff];

function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const dirtUniform = { value: 0 };

function makeMat(Ctor, params, dirtAmt = 1, key = '') {
  const m = new Ctor(params);
  if (key === 'paint') m.userData.u = { uStripe: { value: 0 }, uStripeCol: { value: new THREE.Color(0xffffff) }, uStripeY: { value: new THREE.Vector2(0.1, 0.2) } };
  m.onBeforeCompile = (shader) => {
    patchFog(shader);
    shader.uniforms.uDirt = dirtUniform;
    shader.uniforms.uDirtAmt = { value: dirtAmt };
    if (m.userData.u) Object.assign(shader.uniforms, m.userData.u);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLocal; varying vec3 vLocalN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocal = position; vLocalN = normal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vLocal; varying vec3 vLocalN; uniform float uDirt; uniform float uDirtAmt; float gDirt;\n${key === 'paint' ? 'uniform float uStripe; uniform vec3 uStripeCol; uniform vec2 uStripeY;' : ''}\n${GLSL_NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        ${key === 'paint' ? `{
          float sm = 0.0;
          if (uStripe > 0.5 && uStripe < 1.5) sm = (1.0 - step(0.075, abs(abs(vLocal.x) - 0.2))) * step(-0.3, vLocalN.y);
          else if (uStripe > 1.5 && uStripe < 2.5) sm = (1.0 - step(0.24, abs(vLocal.x))) * step(-0.3, vLocalN.y);
          else if (uStripe > 2.5) sm = step(0.55, abs(vLocalN.x)) * step(uStripeY.x, vLocal.y) * step(vLocal.y, uStripeY.y);
          diffuseColor.rgb = mix(diffuseColor.rgb, uStripeCol, sm);
        }` : ''}
        {
          float n = fbm4(vLocal.xz * 3.0 + vLocal.y * 2.0);
          float low = 1.0 - smoothstep(-0.25, 0.75, vLocal.y + n * 0.35);
          gDirt = clamp(uDirt * uDirtAmt * (low * 1.2 + 0.18) * (0.6 + 0.8 * n), 0.0, 0.92);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55, 0.37, 0.2) * (0.85 + 0.3 * n), gDirt);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, gDirt);');
    if (shader.fragmentShader.includes('material.clearcoat = clearcoat;')) {
      shader.fragmentShader = shader.fragmentShader.replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * (1.0 - gDirt);');
    }
  };
  m.customProgramCacheKey = () => 'car-' + key + dirtAmt;
  return m;
}

function bar(a, b, r, seg = 10) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  const mid = a.clone().addScaledVector(dir, 0.5);
  g.translate(mid.x, mid.y, mid.z);
  return g;
}

function quad(p0, p1, p2, p3) {
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array([...p0.toArray(), ...p1.toArray(), ...p2.toArray(), ...p0.toArray(), ...p2.toArray(), ...p3.toArray()]);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1]), 2));
  g.computeVertexNormals();
  return g;
}

const V = (x, y, z) => new THREE.Vector3(x, y, z);

function box(w, h, d, x, y, z, r = 0.02, rx = 0, ry = 0, rz = 0) {
  const g = r > 0 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) g.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return g;
}

function clean(g) {
  // приводим к одному набору атрибутов для слияния
  let geo = g.index ? g.toNonIndexed() : g;
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
  if (!geo.attributes.normal) geo.computeVertexNormals();
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
  return geo;
}

class Batch {
  constructor() { this.parts = new Map(); }
  add(mat, geo) { if (!this.parts.has(mat)) this.parts.set(mat, []); this.parts.get(mat).push(clean(geo)); }
  build(group, { cast = true, receive = true } = {}) {
    for (const [mat, geos] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(geos, false), mat);
      m.castShadow = cast && !mat.transparent; m.receiveShadow = receive;
      group.add(m);
    }
  }
}

function decalTexture(brand = 'BARKHAN') {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.clearRect(0, 0, 1024, 256);
  // полосы
  const grad = g.createLinearGradient(0, 0, 1024, 0);
  grad.addColorStop(0, 'rgba(255,140,40,0)');
  grad.addColorStop(0.15, 'rgba(255,140,40,1)');
  grad.addColorStop(1, 'rgba(255,190,60,1)');
  g.fillStyle = grad;
  g.beginPath(); g.moveTo(0, 170); g.lineTo(1024, 120); g.lineTo(1024, 150); g.lineTo(0, 200); g.fill();
  g.fillStyle = 'rgba(30,30,30,0.95)';
  g.beginPath(); g.moveTo(0, 210); g.lineTo(1024, 160); g.lineTo(1024, 170); g.lineTo(0, 220); g.fill();
  g.font = 'bold italic 92px Helvetica, Arial, sans-serif';
  g.fillStyle = 'rgba(255,255,255,0.95)';
  g.fillText(brand, 980 - g.measureText(brand).width, 100);
  g.font = 'bold 40px Helvetica, Arial, sans-serif';
  g.fillStyle = 'rgba(255,160,50,1)';
  g.fillText('RAID 4x4', 830, 40 + 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

function numberTexture(num = '27') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f2efe6'; g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.fill();
  g.lineWidth = 10; g.strokeStyle = '#111'; g.stroke();
  g.fillStyle = '#111'; g.font = `bold ${num.length > 2 ? 110 : 150}px Helvetica, Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(num, 128, 138);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// ---------------- колесо ----------------
function makeWheel(mats, radius = 0.43, width = 0.34, brakes = true, rimRatio = 0.6) {
  const group = new THREE.Group();
  const spin = new THREE.Group();
  group.add(spin);
  // шина: профиль вращения
  const pts = [];
  const rIn = radius * rimRatio, hw = width / 2;
  const k = radius / 0.43;
  pts.push(new THREE.Vector2(rIn, -hw * 0.82));
  pts.push(new THREE.Vector2(rIn + 0.03, -hw * 0.95));
  for (let i = 0; i <= 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - 0.06 + Math.cos(a) * 0.06, -hw + 0.06 + Math.sin(a) * 0.06));
  }
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(radius - 0.06 + Math.cos(a) * 0.06, hw - 0.06 + Math.sin(a) * 0.06));
  }
  pts.push(new THREE.Vector2(rIn + 0.03, hw * 0.95));
  pts.push(new THREE.Vector2(rIn, hw * 0.82));
  const tire = new THREE.LatheGeometry(pts, 48);
  tire.rotateZ(Math.PI / 2);
  // протектор: блоки «грязевой» резины
  const treads = [];
  const N = Math.round(26 * k);
  for (let i = 0; i < N; i++) {
    for (let s = -1; s <= 1; s += 2) {
      const a = (i / N) * Math.PI * 2 + (s > 0 ? Math.PI / N : 0);
      const b = new RoundedBoxGeometry(width * 0.38, 0.04 * k, 0.085 * k, 1, 0.012);
      b.rotateY(s * 0.25);
      b.translate(s * width * 0.25, radius + 0.008, 0);
      b.rotateX(a);
      treads.push(b);
      // боковые грунтозацепы
      const lug = new RoundedBoxGeometry(0.05, 0.05, 0.07, 1, 0.01);
      lug.translate(s * (hw - 0.01), radius - 0.03, 0);
      lug.rotateX(a + (s > 0 ? Math.PI / N : 0));
      if (i % 2 === 0) treads.push(lug);
    }
  }
  const tireGeo = mergeGeometries([clean(tire), ...treads.map(clean)]);
  const tireMesh = new THREE.Mesh(tireGeo, mats.tire);
  tireMesh.castShadow = true; tireMesh.receiveShadow = true;
  spin.add(tireMesh);
  // диск типа beadlock
  const rim = [];
  const outer = new THREE.CylinderGeometry(rIn + 0.005, rIn + 0.005, width * 0.78, 32, 1, true);
  outer.rotateZ(Math.PI / 2);
  rim.push(outer);
  const ring = new THREE.TorusGeometry(rIn - 0.01, 0.022, 8, 40);
  ring.rotateY(Math.PI / 2); ring.translate(hw * 0.78, 0, 0);
  rim.push(ring);
  const face = new THREE.CylinderGeometry(rIn - 0.03, rIn - 0.03, 0.02, 32);
  face.rotateZ(Math.PI / 2); face.translate(hw * 0.35, 0, 0);
  const faceArr = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sp = new RoundedBoxGeometry(0.05 * k, rIn * 0.78, 0.06 * k, 1, 0.015);
    sp.translate(0, rIn * 0.47, 0); sp.rotateX(a); sp.translate(hw * 0.5, 0, 0);
    faceArr.push(sp);
  }
  const hub = new THREE.CylinderGeometry(0.075 * k, 0.09 * k, 0.08, 20);
  hub.rotateZ(Math.PI / 2); hub.translate(hw * 0.55, 0, 0);
  const rimGeo = mergeGeometries([...rim, ...faceArr, hub].map(clean));
  const rimMesh = new THREE.Mesh(rimGeo, mats.rim);
  rimMesh.castShadow = true;
  spin.add(rimMesh);
  // болты
  const bolts = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const b = new THREE.CylinderGeometry(0.009, 0.009, 0.02, 6);
    b.rotateZ(Math.PI / 2); b.translate(hw * 0.8, Math.cos(a) * (rIn - 0.012), Math.sin(a) * (rIn - 0.012));
    bolts.push(b);
  }
  spin.add(new THREE.Mesh(mergeGeometries(bolts.map(clean)), mats.chrome));
  // тормоз (не крутится)
  if (brakes) {
    const disc = new THREE.CylinderGeometry(rIn * 0.67, rIn * 0.67, 0.025, 28);
    disc.rotateZ(Math.PI / 2);
    spin.add(new THREE.Mesh(disc, mats.metalDark));
  }
  if (brakes) group.add(new THREE.Mesh(box(0.08, 0.1 * k, 0.16 * k, 0.0, rIn * 0.52, 0.05, 0.02), mats.caliper));
  return { group, spin };
}


// ======================= общие детали =======================
function headlight(B, m, x, y, z, r = 0.11) {
  const ring = new THREE.TorusGeometry(r, r * 0.13, 8, 32); ring.translate(x, y, z);
  B.add(m.drl, ring);
  const refl = new THREE.CircleGeometry(r * 0.9, 32); refl.translate(x, y, z - 0.005);
  B.add(m.headEmit, refl);
  const lens = new THREE.SphereGeometry(r * 1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.35);
  lens.rotateX(Math.PI / 2); lens.scale(1, 1, 0.5); lens.translate(x, y, z - 0.02);
  B.add(m.headLens, lens);
}
function sideDecals(B, m, halfW, y, z, len = 3.6, h = 0.9, numY = 0.38, numZ = 0.25) {
  for (const sx of [1, -1]) {
    const decal = new THREE.PlaneGeometry(len, h);
    decal.rotateY(sx * Math.PI / 2);
    if (sx < 0) { const uv = decal.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, 1 - uv.getX(i)); }
    decal.translate(sx * halfW, y, z);
    B.add(m.decal, decal);
    const num = new THREE.CircleGeometry(0.2, 32);
    num.rotateY(sx * Math.PI / 2);
    num.translate(sx * (halfW + 0.005), numY, numZ);
    B.add(m.number, num);
  }
}
function lightbar(B, m, y, z, w = 1.4, n = 8) {
  B.add(m.metalDark, box(w, 0.1, 0.1, 0, y, z, 0.02));
  for (let i = 0; i < n; i++) {
    const c = new THREE.CircleGeometry(0.04, 16);
    c.translate(-w * 0.43 + i * (w * 0.86 / (n - 1)), y, z + 0.055);
    B.add(m.lightbar, c);
  }
}
function steeringWheel(m, x, y, z, tilt = -0.45, r = 0.18) {
  const sw = new THREE.Group();
  const rimG = new THREE.TorusGeometry(r, 0.018, 8, 32);
  const hubG = new THREE.CylinderGeometry(0.05, 0.05, 0.04, 16); hubG.rotateX(Math.PI / 2);
  const sp1 = box(r * 1.9, 0.03, 0.02, 0, 0, 0, 0.008);
  const sp2 = box(0.03, r, 0.02, 0, -r / 2, 0, 0.008);
  sw.add(new THREE.Mesh(mergeGeometries([rimG, hubG, sp1, sp2].map(clean)), m.interior));
  sw.position.set(x, y, z);
  sw.rotation.x = tilt;
  return sw;
}
function wipers(model, m, pivots, yb, zb, yt, zt) {
  const list = [];
  for (const [px, len] of pivots) {
    const p = new THREE.Group();
    p.position.set(px, yb + 0.03, zb - 0.03);
    const tilt = new THREE.Group();
    tilt.rotation.x = -Math.atan2(zb - zt, yt - yb) + Math.PI / 2;
    p.add(tilt);
    const arm = new THREE.Group();
    tilt.add(arm);
    arm.add(new THREE.Mesh(box(len, 0.015, 0.02, -len / 2, 0, 0, 0.004), m.plastic));
    model.root.add(p);
    list.push(arm);
  }
  return list;
}
function bodyShape(points, arches, bottom, ar, ay) {
  // points: контур сверху (от переднего низа к заднему низу), arches: z центров арок
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    const p = points[i];
    if (p.length === 4) s.quadraticCurveTo(p[0], p[1], p[2], p[3]); else s.lineTo(p[0], p[1]);
  }
  const a = Math.asin(Math.max(-1, Math.min(1, (bottom - ay) / ar)));
  const dz = Math.sqrt(Math.max(0, ar * ar - (bottom - ay) ** 2));
  for (const zc of [...arches].sort((x, y) => x - y)) {
    s.lineTo(zc - dz, bottom);
    s.absarc(zc, ay, ar, Math.PI - a, a, true);
  }
  s.lineTo(points[0][0], points[0][1]);
  return s;
}
function extrudeBody(shape, W, bevel = 0.06) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: W - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: 5, curveSegments: 28 });
  g.rotateY(-Math.PI / 2);
  g.translate((W - bevel * 2) / 2, 0, 0);
  return g;
}

// ======================= БАРХАН RAID =======================
function buildRaid(model, m, B) {
  const W = 1.92;
  const archF = 1.42, archR = -1.48, ay = -0.3, ar = 0.63, bottom = -0.12;
  const shape = bodyShape([[2.12, bottom], [2.26, 0.12], [2.25, 0.44], [2.24, 0.53, 2.12, 0.55], [1.0, 0.64], [-2.08, 0.66], [-2.22, 0.66, -2.24, 0.55], [-2.27, 0.02], [-2.26, bottom, -2.16, bottom]], [archF, archR], bottom, ar, ay);
  B.add(m.paint, extrudeBody(shape, W));
  B.add(m.paint, box(1.2, 0.06, 1.05, 0, 0.64, 1.55, 0.03, -0.075, 0, 0));
  B.add(m.plastic, box(1.7, 0.08, 4.0, 0, -0.08, 0, 0.02));
  const yb = 0.66, yr = 1.24, half = W / 2 - 0.05, halfTop = 0.84;
  const zWsB = 0.98, zWsT = 0.28, zB = -0.52, zRT = -1.98, zRB = -2.12, pil = 0.045;
  for (const sx of [1, -1]) {
    B.add(m.paint, bar(V(sx * half, yb, zWsB), V(sx * halfTop, yr, zWsT), pil));
    B.add(m.paint, bar(V(sx * half * 0.995, yb, zB), V(sx * halfTop, yr, zB + 0.05), pil * 1.6));
    B.add(m.paint, bar(V(sx * half, yb, zRB + 0.06), V(sx * halfTop, yr, zRT), pil * 1.8));
    B.add(m.glass, quad(V(sx * (half - 0.01), yb + 0.02, zWsB - 0.06), V(sx * (half - 0.01), yb + 0.02, zB + 0.05), V(sx * (halfTop - 0.01), yr - 0.04, zB + 0.08), V(sx * (halfTop - 0.01), yr - 0.04, zWsT - 0.02)));
    B.add(m.glass, quad(V(sx * (half - 0.01), yb + 0.02, zB - 0.06), V(sx * (half - 0.01), yb + 0.02, zRB + 0.12), V(sx * (halfTop - 0.01), yr - 0.04, zRT + 0.06), V(sx * (halfTop - 0.01), yr - 0.04, zB - 0.02)));
    B.add(m.plastic, bar(V(sx * (half + 0.005), yb + 0.01, zWsB - 0.05), V(sx * (half + 0.005), yb + 0.01, zRB + 0.1), 0.018, 6));
    B.add(m.plastic, bar(V(sx * (half - 0.02), yb + 0.08, zWsB - 0.12), V(sx * (half + 0.16), yb + 0.12, zWsB - 0.16), 0.02, 6));
    B.add(m.paint, box(0.07, 0.15, 0.22, sx * (half + 0.2), yb + 0.15, zWsB - 0.18, 0.03));
    B.add(m.plastic, box(0.03, 0.035, 0.16, sx * (W / 2 + 0.005), 0.5, 0.3, 0.01));
    B.add(m.plastic, box(0.03, 0.035, 0.16, sx * (W / 2 + 0.005), 0.5, -0.85, 0.01));
    B.add(m.metalDark, bar(V(sx * (W / 2 + 0.06), -0.1, 0.72), V(sx * (W / 2 + 0.06), -0.1, -0.8), 0.045));
    for (const zc of [archF, archR]) {
      const flare = new THREE.TorusGeometry(ar + 0.04, 0.055, 8, 28, Math.PI * 0.82);
      flare.scale(1, 1, 1.9); flare.rotateZ(Math.PI * 0.09); flare.rotateY(Math.PI / 2);
      flare.translate(sx * (W / 2 + 0.01), ay, zc);
      B.add(m.plastic, flare);
    }
    B.add(m.plastic, box(0.26, 0.3, 0.02, sx * 0.83, -0.25, archR - 0.62, 0.01));
    B.add(m.metalDark, bar(V(sx * 0.42, 0.1, 2.41), V(sx * 0.42, 0.52, 2.33), 0.032));
    const hook = new THREE.TorusGeometry(0.045, 0.016, 8, 16); hook.rotateY(Math.PI / 2); hook.translate(sx * 0.62, 0.0, 2.43);
    B.add(m.caliper, hook);
    headlight(B, m, sx * 0.7, 0.38, 2.29);
    B.add(m.amber, box(0.14, 0.05, 0.03, sx * 0.83, 0.2, 2.28, 0.01));
    const fog = new THREE.CylinderGeometry(0.055, 0.055, 0.06, 20); fog.rotateX(Math.PI / 2); fog.translate(sx * 0.55, 0.0, 2.43);
    B.add(m.headEmit, fog);
    B.add(m.tail, box(0.07, 0.36, 0.12, sx * 0.93, 0.36, -2.24, 0.02));
    B.add(m.reverse, box(0.07, 0.08, 0.1, sx * 0.93, 0.13, -2.25, 0.02));
  }
  sideDecals(B, m, W / 2 + 0.065, 0.16, -0.25);
  B.add(m.paint, box(halfTop * 2 + 0.08, 0.07, zWsT - zRT + 0.1, 0, yr + 0.02, (zWsT + zRT) / 2, 0.035));
  B.add(m.glass, quad(V(-half + 0.04, yb + 0.02, zWsB - 0.02), V(half - 0.04, yb + 0.02, zWsB - 0.02), V(halfTop - 0.03, yr - 0.02, zWsT + 0.02), V(-halfTop + 0.03, yr - 0.02, zWsT + 0.02)));
  B.add(m.glass, quad(V(half - 0.06, yb + 0.03, zRB + 0.02), V(-half + 0.06, yb + 0.03, zRB + 0.02), V(-halfTop + 0.05, yr - 0.03, zRT - 0.02), V(halfTop - 0.05, yr - 0.03, zRT - 0.02)));
  B.add(m.plastic, box(W - 0.15, 0.04, 0.12, 0, yb + 0.01, zWsB + 0.02, 0.015));
  B.add(m.metalDark, box(2.0, 0.26, 0.24, 0, 0.0, 2.3, 0.05));
  B.add(m.metalDark, box(1.3, 0.12, 0.2, 0, -0.18, 2.24, 0.04));
  B.add(m.plastic, box(0.5, 0.16, 0.14, 0, 0.02, 2.44, 0.03));
  B.add(m.metalDark, bar(V(-0.42, 0.52, 2.33), V(0.42, 0.52, 2.33), 0.032));
  B.add(m.plastic, box(1.08, 0.3, 0.06, 0, 0.32, 2.27, 0.02));
  for (let i = 0; i < 4; i++) B.add(m.metalDark, box(1.0, 0.025, 0.04, 0, 0.22 + i * 0.065, 2.3, 0.008));
  B.add(m.plastic, bar(V(-0.98, 0.3, 1.25), V(-0.98, 0.66, 1.18), 0.05));
  B.add(m.plastic, bar(V(-0.98, 0.66, 1.18), V(-0.9, 1.22, 0.42), 0.05));
  B.add(m.plastic, box(0.14, 0.14, 0.18, -0.9, 1.27, 0.42, 0.04));
  B.add(m.metalDark, box(2.0, 0.22, 0.2, 0, 0.0, -2.32, 0.05));
  B.add(m.metalDark, box(0.12, 0.08, 0.25, 0, -0.08, -2.45, 0.02));
  B.add(m.metalDark, bar(V(0.6, -0.12, -2.3), V(0.6, -0.12, -2.45), 0.04));
  const ry = yr + 0.14;
  for (const sx of [1, -1]) {
    B.add(m.metalDark, bar(V(sx * 0.8, ry, 0.15), V(sx * 0.8, ry, -1.9), 0.022));
    for (const zz of [0.1, -0.8, -1.85]) B.add(m.metalDark, bar(V(sx * 0.8, yr + 0.05, zz), V(sx * 0.8, ry, zz), 0.02));
    B.add(m.orange, box(0.34, 0.04, 1.15, sx * 0.4, ry + 0.04, -1.25, 0.012));
    for (let i = 0; i < 9; i++) B.add(m.orange, box(0.3, 0.03, 0.04, sx * 0.4, ry + 0.07, -0.75 - i * 0.11, 0.006));
  }
  for (let i = 0; i < 6; i++) B.add(m.metalDark, bar(V(-0.8, ry, 0.15 - i * 0.41), V(0.8, ry, 0.15 - i * 0.41), 0.018));
  B.add(m.paint, box(0.5, 0.32, 0.18, 0.0, ry + 0.18, -0.35, 0.04));
  B.add(m.metalDark, box(0.52, 0.3, 0.2, 0.0, ry + 0.17, -0.12, 0.04));
  B.add(m.plastic, bar(V(0.75, 0.62, 0.9), V(0.75, 1.9, 0.75), 0.006, 4));
  lightbar(B, m, 1.33, 0.32);
  // салон
  B.add(m.interior, box(1.76, 0.18, 0.42, 0, 0.66, 0.74, 0.05));
  B.add(m.interior, box(1.76, 0.5, 0.05, 0, 0.4, 0.95, 0.01));
  B.add(m.interior, box(0.3, 0.32, 1.1, 0, 0.32, 0.05, 0.04));
  for (const sx of [1, -1]) {
    B.add(m.interior, box(0.05, 0.55, 3.9, sx * 0.88, 0.36, -0.55, 0.01));
    B.add(m.seat, box(0.55, 0.14, 0.55, sx * 0.43, 0.27, -0.05, 0.05));
    B.add(m.seat, box(0.52, 0.7, 0.14, sx * 0.43, 0.62, -0.36, 0.06, 0.18, 0, 0));
    B.add(m.seat, box(0.32, 0.18, 0.1, sx * 0.43, 1.03, -0.44, 0.04, 0.18, 0, 0));
  }
  B.add(m.seat, box(1.5, 0.5, 0.14, 0, 0.52, -1.25, 0.06, 0.12, 0, 0));
  B.add(m.interior, box(1.7, 0.03, 2.3, 0, yr - 0.02, -0.85, 0.01));
  model.steeringWheel = steeringWheel(m, 0.43, 0.82, 0.55);
  model.root.add(model.steeringWheel);
  model.wipers = wipers(model, m, [[0.45, 0.62], [-0.25, 0.62]], yb, zWsB, yr, zWsT);
  const spare = makeWheel(m, 0.43, 0.34, false);
  spare.group.rotation.y = -Math.PI / 2; spare.group.position.set(0, 0.45, -2.48);
  model.root.add(spare.group);
  return { head: [0, 0.4, 2.2], headDrop: -0.6, bar: [0, 1.35, 0.4], tail: [0, 0.35, -2.5], reverse: [0, 0.2, -2.6] };
}

// ======================= СКОРПИОН (багги) =======================
function buildBuggy(model, m, B) {
  // днище и боковые понтоны
  B.add(m.metalDark, box(1.36, 0.06, 3.3, 0, -0.14, -0.15, 0.02));
  for (const sx of [1, -1]) {
    B.add(m.paint, box(0.3, 0.34, 1.55, sx * 0.66, 0.04, -0.2, 0.1));
    B.add(m.plastic, box(0.31, 0.06, 1.5, sx * 0.66, -0.12, -0.2, 0.02));
  }
  // нос — клин
  const nose = bodyShape([[0.75, -0.12], [2.05, -0.05], [2.18, 0.12], [2.1, 0.24, 1.75, 0.34], [0.95, 0.5], [0.75, 0.48]], [], -0.12, 1, -5);
  B.add(m.paint, extrudeBody(nose, 1.32, 0.05));
  // задняя палуба и мотор
  const deck = bodyShape([[-0.75, -0.1], [-0.75, 0.42], [-1.4, 0.5], [-2.05, 0.38], [-2.18, 0.15], [-2.12, -0.1]], [], -0.1, 1, -5);
  B.add(m.paint, extrudeBody(deck, 1.3, 0.05));
  B.add(m.metalDark, box(0.7, 0.32, 0.6, 0, 0.62, -1.35, 0.06));      // двигатель
  B.add(m.plastic, box(0.55, 0.14, 0.4, 0, 0.84, -1.3, 0.04));        // воздухозаборник
  for (const sx of [1, -1]) {
    B.add(m.chrome, bar(V(sx * 0.25, 0.52, -1.55), V(sx * 0.25, 0.72, -2.1), 0.045));
    B.add(m.chrome, bar(V(sx * 0.25, 0.72, -2.1), V(sx * 0.25, 0.74, -2.2), 0.05));
  }
  // каркас безопасности
  const T = (a, b, r = 0.028) => B.add(m.metalDark, bar(a, b, r));
  const P = (a, b, r = 0.032) => B.add(m.paint, bar(a, b, r));
  for (const sx of [1, -1]) {
    P(V(sx * 0.62, 0.42, 0.8), V(sx * 0.52, 1.25, 0.3));         // передняя стойка
    P(V(sx * 0.66, -0.1, -0.62), V(sx * 0.56, 1.3, -0.62));        // главная дуга
    P(V(sx * 0.52, 1.25, 0.3), V(sx * 0.56, 1.3, -0.62));          // крыша
    T(V(sx * 0.56, 1.3, -0.62), V(sx * 0.5, 0.45, -2.05));         // задние раскосы
    T(V(sx * 0.52, 1.25, 0.3), V(sx * 0.5, 0.35, 1.95));           // к носу
    T(V(sx * 0.66, 0.2, 0.7), V(sx * 0.66, 0.2, -0.62), 0.025);    // боковая защита
    T(V(sx * 0.7, 0.12, 1.4), V(sx * 0.5, 0.35, 1.95), 0.022);
    // передние щитки над колёсами
    B.add(m.plastic, box(0.36, 0.03, 0.75, sx * 0.92, 0.28, 1.42, 0.01, 0.08, 0, sx * -0.18));
    B.add(m.plastic, box(0.36, 0.03, 0.8, sx * 0.92, 0.32, -1.42, 0.01, -0.06, 0, sx * -0.18));
    // рычаги подвески (декор)
    T(V(sx * 0.6, -0.05, 1.25), V(sx * 0.82, -0.3, 1.4), 0.03);
    T(V(sx * 0.6, -0.05, 1.6), V(sx * 0.82, -0.3, 1.4), 0.03);
    T(V(sx * 0.6, -0.05, -1.2), V(sx * 0.82, -0.3, -1.42), 0.03);
    // фары-«глаза» на передних стойках
    headlight(B, m, sx * 0.38, 0.55, 1.88, 0.09);
    B.add(m.tail, box(0.12, 0.08, 0.05, sx * 0.5, 0.3, -2.17, 0.01));
    B.add(m.reverse, box(0.06, 0.06, 0.05, sx * 0.35, 0.3, -2.17, 0.01));
    // сиденья-ковши
    B.add(m.seat, box(0.46, 0.12, 0.5, sx * 0.33, 0.02, -0.15, 0.05));
    B.add(m.seat, box(0.46, 0.72, 0.12, sx * 0.33, 0.42, -0.45, 0.06, 0.2, 0, 0));
    B.add(m.orange, bar(V(sx * 0.33, 0.78, -0.48), V(sx * 0.33, 0.1, -0.05), 0.02, 6)); // ремни
  }
  T(V(-0.56, 1.3, -0.62), V(0.56, 1.3, -0.62));
  T(V(-0.52, 1.25, 0.3), V(0.52, 1.25, 0.3));
  T(V(-0.6, 0.0, -0.62), V(0.56, 1.3, -0.62), 0.024);
  T(V(-0.5, 0.35, 1.95), V(0.5, 0.35, 1.95), 0.03);
  lightbar(B, m, 1.36, 0.28, 1.0, 6);
  // панель и руль
  B.add(m.interior, box(1.0, 0.2, 0.25, 0, 0.45, 0.68, 0.04, 0.3, 0, 0));
  model.steeringWheel = steeringWheel(m, 0.33, 0.62, 0.42, -0.6, 0.16);
  model.root.add(model.steeringWheel);
  // флаг на антенне
  B.add(m.plastic, bar(V(-0.55, 1.3, -0.62), V(-0.62, 2.9, -0.8), 0.008, 4));
  const flag = new THREE.PlaneGeometry(0.35, 0.22); flag.rotateY(Math.PI / 2); flag.translate(-0.62, 2.8, -0.98);
  B.add(m.orangeFlag, flag);
  // запаска за сиденьями
  const spare = makeWheel(m, 0.4, 0.3, false);
  spare.group.position.set(0, 0.62, -0.85); spare.group.rotation.y = Math.PI / 2; spare.group.rotation.z = 0.3;
  model.root.add(spare.group);
  sideDecals(B, m, 0.815, 0.06, -0.2, 1.5, 0.38, 0.06, 0.38);
  return { head: [0, 0.55, 1.9], headDrop: -0.8, bar: [0, 1.4, 0.3], tail: [0, 0.3, -2.25], reverse: [0, 0.25, -2.3] };
}

// ======================= МАМОНТ (грузовик) =======================
function buildTruck(model, m, B) {
  // рама
  for (const sx of [1, -1]) B.add(m.metalDark, box(0.16, 0.26, 6.3, sx * 0.52, -0.15, 0, 0.02));
  B.add(m.metalDark, box(1.2, 0.2, 0.2, 0, -0.15, 0, 0.02));
  // кабина (над передней осью)
  const cz0 = 1.15, cz1 = 3.15, cy0 = 0.35, cy1 = 2.05, cw = 2.25;
  const cab = bodyShape([[cz1, cy0], [cz1 + 0.05, 1.15], [cz1 - 0.12, cy1 - 0.08, cz1 - 0.35, cy1], [cz0, cy1], [cz0, cy0]], [], cy0, 1, -5);
  B.add(m.paint, extrudeBody(cab, cw, 0.08));
  // стёкла кабины
  const gx = cw / 2 + 0.005, wy0 = 1.2, wy1 = 1.92;
  B.add(m.glass, quad(V(-0.98, wy0, cz1 + 0.04), V(0.98, wy0, cz1 + 0.04), V(0.95, wy1, cz1 - 0.26), V(-0.95, wy1, cz1 - 0.26)));
  for (const sx of [1, -1]) {
    B.add(m.glass, quad(V(sx * gx, wy0, cz1 - 0.15), V(sx * gx, wy0, cz0 + 0.95), V(sx * gx, wy1, cz0 + 0.95), V(sx * gx, wy1, cz1 - 0.38)));
    B.add(m.plastic, box(0.03, 0.04, 0.2, sx * (gx + 0.01), 1.0, cz0 + 0.8, 0.01));        // ручка
    B.add(m.plastic, bar(V(sx * gx, 1.6, cz1 - 0.2), V(sx * (gx + 0.3), 1.6, cz1 - 0.25), 0.02, 6));
    B.add(m.plastic, box(0.06, 0.32, 0.18, sx * (gx + 0.32), 1.55, cz1 - 0.25, 0.03));   // зеркало
    B.add(m.metalDark, box(0.35, 0.05, 0.25, sx * (gx - 0.05), 0.42, cz0 + 0.6, 0.01));   // ступенька
  }
  // решётка, бампер, лебёдка, фары
  B.add(m.plastic, box(1.5, 0.55, 0.05, 0, 0.75, cz1 + 0.06, 0.02));
  for (let i = 0; i < 5; i++) B.add(m.chrome, box(1.4, 0.03, 0.04, 0, 0.55 + i * 0.1, cz1 + 0.09, 0.008));
  B.add(m.metalDark, box(2.4, 0.38, 0.32, 0, 0.12, cz1 + 0.2, 0.05));
  B.add(m.plastic, box(0.7, 0.22, 0.18, 0, 0.12, cz1 + 0.42, 0.04));
  for (const sx of [1, -1]) {
    headlight(B, m, sx * 0.86, 0.72, cz1 + 0.09, 0.13);
    B.add(m.amber, box(0.16, 0.08, 0.04, sx * 0.86, 0.52, cz1 + 0.08, 0.01));
    const fog = new THREE.CylinderGeometry(0.07, 0.07, 0.06, 20); fog.rotateX(Math.PI / 2); fog.translate(sx * 0.7, 0.12, cz1 + 0.37);
    B.add(m.headEmit, fog);
  }
  lightbar(B, m, cy1 + 0.1, cz1 - 0.4, 1.8, 10);
  // шноркель
  B.add(m.plastic, bar(V(-1.15, 0.6, cz0 + 0.3), V(-1.15, 2.4, cz0 + 0.3), 0.07));
  B.add(m.plastic, box(0.18, 0.18, 0.25, -1.15, 2.45, cz0 + 0.4, 0.05));
  // жилой модуль
  const bz0 = -3.2, bz1 = 0.95, by0 = 0.45, by1 = 2.45, bw = 2.3;
  B.add(m.camper, box(bw, by1 - by0, bz1 - bz0, 0, (by0 + by1) / 2, (bz0 + bz1) / 2, 0.12));
  B.add(m.paint, box(bw + 0.02, 0.18, bz1 - bz0 + 0.02, 0, by0 + 0.3, (bz0 + bz1) / 2, 0.04)); // полоса
  for (const sx of [1, -1]) {
    for (const wz of [-0.2, -2.2]) B.add(m.glass, quad(V(sx * (bw / 2 + 0.005), 1.35, wz + 0.45), V(sx * (bw / 2 + 0.005), 1.35, wz - 0.45), V(sx * (bw / 2 + 0.005), 1.95, wz - 0.45), V(sx * (bw / 2 + 0.005), 1.95, wz + 0.45)).applyMatrix4(new THREE.Matrix4().makeScale(1, 1, 1)));
    // крылья
    for (const zc of [1.95, -1.75]) {
      B.add(m.plastic, box(0.5, 0.06, 1.45, sx * 1.07, zc > 0 ? 0.32 : 0.5, zc, 0.02));
      B.add(m.plastic, box(0.48, 0.45, 0.03, sx * 1.07, zc > 0 ? 0.1 : 0.27, zc - 0.73, 0.01));
    }
  }
  B.add(m.metalDark, box(0.7, 1.6, 0.04, 0.4, 1.25, bz0 - 0.01, 0.01)); // дверь
  for (let i = 0; i < 7; i++) B.add(m.metalDark, box(0.36, 0.025, 0.04, -0.65, 0.6 + i * 0.28, bz0 - 0.06, 0.005)); // лестница
  for (const sx of [1, -1]) B.add(m.metalDark, bar(V(-0.65 + sx * 0.18, 0.5, bz0 - 0.06), V(-0.65 + sx * 0.18, by1 + 0.3, bz0 - 0.06), 0.02, 6));
  B.add(m.metalDark, box(1.4, 0.08, 1.0, 0, by1 + 0.04, -0.8, 0.02));  // люк
  // сзади: бампер и фонари
  B.add(m.metalDark, box(2.3, 0.25, 0.22, 0, 0.18, bz0 - 0.1, 0.04));
  for (const sx of [1, -1]) {
    B.add(m.tail, box(0.12, 0.3, 0.06, sx * 1.0, 0.55, bz0 - 0.03, 0.02));
    B.add(m.reverse, box(0.12, 0.08, 0.06, sx * 0.82, 0.48, bz0 - 0.03, 0.02));
  }
  // салон кабины
  B.add(m.interior, box(2.0, 0.25, 0.4, 0, 1.12, cz1 - 0.35, 0.04));
  for (const sx of [1, -1]) {
    B.add(m.seat, box(0.55, 0.14, 0.55, sx * 0.5, 0.95, cz0 + 0.85, 0.05));
    B.add(m.seat, box(0.55, 0.75, 0.14, sx * 0.5, 1.33, cz0 + 0.55, 0.06, 0.15, 0, 0));
    B.add(m.interior, box(0.05, 0.75, 1.8, sx * (cw / 2 - 0.08), 0.85, (cz0 + cz1) / 2, 0.01));
  }
  B.add(m.interior, box(2.1, 1.6, 0.05, 0, 1.2, cz0 + 0.05, 0.01));
  model.steeringWheel = steeringWheel(m, 0.5, 1.38, cz1 - 0.55, -0.9, 0.22);
  model.root.add(model.steeringWheel);
  model.wipers = wipers(model, m, [[0.9, 0.85], [-0.05, 0.85]], wy0 - 0.03, cz1 + 0.06, wy1, cz1 - 0.26);
  const spare = makeWheel(m, 0.56, 0.42, false);
  spare.group.rotation.y = -Math.PI / 2; spare.group.position.set(0.6, 1.5, bz0 - 0.3);
  model.root.add(spare.group);
  sideDecals(B, m, bw / 2 + 0.01, 0.95, -1.2, 3.4, 0.85, 1.05, 0.55);
  return { head: [0, 0.75, 3.2], headDrop: -0.8, bar: [0, 2.2, 2.8], tail: [0, 0.6, -3.4], reverse: [0, 0.5, -3.5] };
}

// ======================= МИРАЖ GT (ралли-купе) =======================
function buildGT(model, m, B) {
  const W = 1.86;
  const archF = 1.36, archR = -1.36, ay = -0.32, ar = 0.56, bottom = -0.2;
  const shape = bodyShape([[2.15, bottom], [2.3, -0.05], [2.3, 0.1, 2.2, 0.2], [1.6, 0.34], [0.85, 0.42], [-1.0, 0.45], [-2.0, 0.42], [-2.22, 0.36, -2.25, 0.2], [-2.25, -0.05], [-2.2, bottom]], [archF, archR], bottom, ar, ay);
  B.add(m.paint, extrudeBody(shape, W, 0.08));
  // расширители арок (кузовные)
  for (const sx of [1, -1]) for (const zc of [archF, archR]) {
    const f = new THREE.TorusGeometry(ar + 0.06, 0.085, 10, 28, Math.PI * 0.9);
    f.scale(1, 1, 1.6); f.rotateZ(Math.PI * 0.05); f.rotateY(Math.PI / 2); f.translate(sx * (W / 2 - 0.02), ay, zc);
    B.add(m.paint, f);
  }
  // кабина
  const yb = 0.44, yr = 0.98, half = W / 2 - 0.08, halfTop = 0.66;
  const zWsB = 0.8, zWsT = -0.05, zRT = -0.75, zRB = -1.75;
  for (const sx of [1, -1]) {
    B.add(m.paint, bar(V(sx * half, yb, zWsB), V(sx * halfTop, yr, zWsT), 0.04));
    B.add(m.paint, bar(V(sx * half, yb, -0.55), V(sx * halfTop, yr, -0.45), 0.05));
    B.add(m.paint, bar(V(sx * half, yb, zRB), V(sx * halfTop, yr, zRT), 0.06));
    B.add(m.glass, quad(V(sx * (half - 0.01), yb + 0.02, zWsB - 0.05), V(sx * (half - 0.01), yb + 0.02, -0.5), V(sx * (halfTop - 0.01), yr - 0.03, -0.42), V(sx * (halfTop - 0.01), yr - 0.03, zWsT - 0.02)));
    B.add(m.glass, quad(V(sx * (half - 0.01), yb + 0.02, -0.62), V(sx * (half - 0.01), yb + 0.02, zRB + 0.15), V(sx * (halfTop - 0.01), yr - 0.04, zRT - 0.05), V(sx * (halfTop - 0.01), yr - 0.04, -0.5)));
    B.add(m.paint, box(0.07, 0.11, 0.2, sx * (half + 0.13), yb + 0.12, zWsB - 0.12, 0.03));
    B.add(m.plastic, bar(V(sx * (half - 0.02), yb + 0.08, zWsB - 0.1), V(sx * (half + 0.1), yb + 0.11, zWsB - 0.12), 0.015, 6));
    // пороги, сплиттер, брызговики
    B.add(m.plastic, box(0.1, 0.1, 1.5, sx * (W / 2 + 0.01), -0.15, 0, 0.03));
    B.add(m.plastic, box(0.3, 0.25, 0.02, sx * 0.8, -0.3, archR - 0.58, 0.01));
    // фары-полоски и фонари
    B.add(m.drl, box(0.42, 0.04, 0.05, sx * 0.62, 0.2, 2.22, 0.015, 0, sx * -0.25, 0));
    B.add(m.headEmit, box(0.3, 0.08, 0.04, sx * 0.62, 0.13, 2.24, 0.02, 0, sx * -0.25, 0));
    const fog = new THREE.CylinderGeometry(0.08, 0.08, 0.06, 20); fog.rotateX(Math.PI / 2); fog.translate(sx * 0.32, -0.02, 2.33);
    B.add(m.headEmit, fog);
    B.add(m.amber, box(0.12, 0.03, 0.03, sx * 0.84, 0.25, 2.12, 0.01));
    B.add(m.reverse, box(0.08, 0.05, 0.03, sx * 0.3, 0.05, -2.27, 0.01));
    // стойки антикрыла
    B.add(m.metalDark, box(0.04, 0.32, 0.2, sx * 0.6, 0.6, -2.0, 0.01));
  }
  B.add(m.tail, box(1.6, 0.06, 0.04, 0, 0.3, -2.26, 0.015));
  B.add(m.paint, box(halfTop * 2 + 0.06, 0.06, zWsT - zRT + 0.1, 0, yr + 0.01, (zWsT + zRT) / 2, 0.03));
  B.add(m.glass, quad(V(-half + 0.04, yb + 0.02, zWsB - 0.02), V(half - 0.04, yb + 0.02, zWsB - 0.02), V(halfTop - 0.03, yr - 0.02, zWsT + 0.02), V(-halfTop + 0.03, yr - 0.02, zWsT + 0.02)));
  B.add(m.glass, quad(V(half - 0.06, yb + 0.03, zRB + 0.02), V(-half + 0.06, yb + 0.03, zRB + 0.02), V(-halfTop + 0.05, yr - 0.03, zRT - 0.02), V(halfTop - 0.05, yr - 0.03, zRT - 0.02)));
  B.add(m.paint, box(1.7, 0.04, 0.42, 0, 0.8, -2.05, 0.02, 0.08, 0, 0));       // антикрыло
  for (const sx of [1, -1]) B.add(m.paint, box(0.03, 0.18, 0.46, sx * 0.86, 0.78, -2.05, 0.01));
  B.add(m.plastic, box(1.9, 0.05, 0.3, 0, -0.18, 2.3, 0.02));                  // сплиттер
  B.add(m.plastic, box(0.9, 0.06, 0.4, 0, 0.36, 1.3, 0.03, -0.1, 0, 0));        // воздухозаборник капота
  B.add(m.plastic, box(0.36, 0.12, 0.4, 0, yr + 0.08, -0.05, 0.04));            // шнорхель на крыше
  B.add(m.plastic, box(1.0, 0.14, 0.05, 0, 0.0, 2.29, 0.02));                   // решётка
  for (let i = 0; i < 5; i++) B.add(m.plastic, box(0.03, 0.12, 0.3, -0.5 + i * 0.25, -0.15, -2.15, 0.005)); // диффузор
  B.add(m.chrome, bar(V(0.35, -0.08, -2.15), V(0.35, -0.08, -2.32), 0.05));
  B.add(m.chrome, bar(V(0.48, -0.08, -2.15), V(0.48, -0.08, -2.32), 0.05));
  lightbar(B, m, yr + 0.06, zWsT + 0.08, 1.0, 6);
  // салон
  B.add(m.interior, box(1.6, 0.15, 0.4, 0, 0.5, 0.6, 0.05));
  B.add(m.interior, box(1.6, 0.45, 0.05, 0, 0.25, 0.8, 0.01));
  for (const sx of [1, -1]) {
    B.add(m.seat, box(0.48, 0.12, 0.5, sx * 0.38, 0.08, -0.4, 0.05));
    B.add(m.seat, box(0.46, 0.68, 0.12, sx * 0.38, 0.42, -0.7, 0.06, 0.22, 0, 0));
    B.add(m.interior, box(0.05, 0.45, 3.2, sx * 0.84, 0.2, -0.3, 0.01));
  }
  B.add(m.interior, box(1.4, 0.03, 0.8, 0, yr - 0.02, -0.4, 0.01));
  for (const sx of [1, -1]) B.add(m.metalDark, bar(V(sx * 0.6, 0.1, -1.0), V(sx * 0.6, yr - 0.05, -0.7), 0.025)); // каркас
  model.steeringWheel = steeringWheel(m, 0.38, 0.58, 0.42, -0.5, 0.17);
  model.root.add(model.steeringWheel);
  model.wipers = wipers(model, m, [[0.42, 0.55], [-0.2, 0.55]], yb, zWsB, yr, zWsT);
  sideDecals(B, m, W / 2 + 0.005, 0.12, -0.05, 3.4, 0.7, 0.26, 0.15);
  return { head: [0, 0.2, 2.2], headDrop: -0.5, bar: [0, yr + 0.1, 0.05], tail: [0, 0.3, -2.4], reverse: [0, 0.1, -2.45] };
}

const BUILDERS = { raid: buildRaid, buggy: buildBuggy, truck: buildTruck, gt: buildGT };

// ---------- детальные модели из Blender (public/models/*.glb) ----------
const GLB_CFG = {
  raid: {
    lights: { head: [0, 0.4, 2.2], headDrop: -0.6, bar: [0, 1.36, 0.4], tail: [0, 0.35, -2.5], reverse: [0, 0.2, -2.6] },
    steer: [[0.43, 0.82, 0.55], -0.45], wipers: [[[0.45, 0.62], [-0.25, 0.62]], 0.665, 0.96, 1.265, 0.3],
  },
  buggy: {
    lights: { head: [0, 0.32, 2.0], headDrop: -0.8, bar: [0, 1.4, 0.3], tail: [0, 0.3, -2.25], reverse: [0, 0.25, -2.3] },
    steer: [[0.33, 0.62, 0.42], -0.6], wipers: null,
  },
  truck: {
    lights: { head: [0, 0.75, 3.25], headDrop: -0.8, bar: [0, 2.2, 2.9], tail: [0, 0.6, -3.4], reverse: [0, 0.5, -3.5] },
    steer: [[0.5, 1.38, 2.63], -0.9], wipers: [[[0.9, 0.85], [-0.05, 0.85]], 1.2, 3.22, 1.9, 3.08],
  },
  gt: {
    lights: { head: [0, 0.18, 2.25], headDrop: -0.5, bar: [0, 0.6, 1.75], tail: [0, 0.3, -2.4], reverse: [0, 0.1, -2.45] },
    steer: [[0.38, 0.58, 0.42], -0.5], wipers: [[[0.42, 0.55], [-0.2, 0.55]], 0.47, 0.74, 0.95, 0.02],
  },
  trophy: {
    lights: { head: [0, 0.52, 2.95], headDrop: -0.6, bar: [0, 1.6, 0.45], tail: [0, 0.55, -2.95], reverse: [0, 0.3, -2.95] },
    steer: [[0.45, 1.12, 0.5], -0.45], wipers: [[[0.45, 0.65], [-0.25, 0.65]], 0.9, 0.98, 1.45, 0.34],
  },
  hatch: {
    lights: { head: [0, 0.2, 2.02], headDrop: -0.5, bar: [0, 0.15, 2.1], tail: [0, 0.7, -2.0], reverse: [0, 0.4, -2.0] },
    steer: [[0.36, 0.6, 0.38], -0.5], wipers: [[[0.4, 0.55], [-0.2, 0.55]], 0.53, 0.6, 1.05, -0.08],
  },
  monster: {
    lights: { head: [0, 1.27, 2.68], headDrop: -1.2, bar: [0, 2.35, 0.4], tail: [0, 1.3, -2.85], reverse: [0, 1.0, -2.85] },
    steer: [[0.45, 1.85, 0.45], -0.45], wipers: [[[0.45, 0.65], [-0.25, 0.65]], 1.6, 0.93, 2.17, 0.27],
  },
  hauler: {
    lights: { head: [0, 1.15, 3.85], headDrop: -1.0, bar: [0, 2.62, 3.45], tail: [0, 0.55, -3.95], reverse: [0, 0.45, -3.95] },
    steer: [[0.52, 1.85, 3.2], -0.9], wipers: [[[0.9, 0.85], [-0.05, 0.85]], 1.62, 3.78, 2.32, 3.6],
  },
};
Object.assign(GLB_CFG, {
  super: { lights: { head: [0, 0.06, 2.3], headDrop: -0.5, bar: [0, 0.4, 1.9], tail: [0, 0.33, -2.4], reverse: [0, 0.23, -2.42] }, steer: [[0.36, 0.48, 0.3], -0.55], wipers: null },
  gtv12: { lights: { head: [0, 0.16, 2.38], headDrop: -0.5, bar: [0, 0.5, 1.9], tail: [0, 0.4, -2.45], reverse: [0, 0.3, -2.47] }, steer: [[0.38, 0.6, 0.15], -0.5], wipers: null },
  hyper: { lights: { head: [0, 0.04, 2.42], headDrop: -0.5, bar: [0, 0.38, 2.0], tail: [0, 0.3, -2.5], reverse: [0, 0.2, -2.52] }, steer: [[0.36, 0.44, 0.35], -0.55], wipers: null },
});
const GLB = {};
export async function loadCarModels(ids, onProgress) {
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(ids.map(async (id) => {
    try {
      const g = await loader.loadAsync(`./models/${id}.glb`);
      const pick = (n) => g.scene.getObjectByName(n);
      GLB[id] = { body: pick('Body'), wheel: pick('Wheel'), brake: pick('Brake'), steer: pick('SteeringWheel') };
      g.scene.traverse((o) => { if (o.isMesh) o.geometry.userData.shared = true; });
    } catch (e) {
      console.warn('Модель не загрузилась, используем упрощённую:', id, e);
    }
    onProgress && onProgress(++done / ids.length);
  }));
}

export class CarModel {
  // opts.lite — машина трафика: без фар-прожекторов и точечных огней (дёшево рисовать)
  constructor(spec, look = {}, opts = {}) {
    this.spec = spec;
    this.lite = !!opts.lite;
    this.root = new THREE.Group();
    const paint = PAINTS[(look.paint ?? spec.paint) % PAINTS.length].color;
    const rim = RIMS[(look.rim ?? 0) % RIMS.length].color;
    const m = this.mats = {
      paint: makeMat(THREE.MeshPhysicalMaterial, { color: paint, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 }, 1, 'paint'),
      camper: makeMat(THREE.MeshPhysicalMaterial, { color: 0xe6e0d2, metalness: 0.1, roughness: 0.5, clearcoat: 0.6, clearcoatRoughness: 0.2 }, 1, 'camper'),
      plastic: makeMat(THREE.MeshStandardMaterial, { color: 0x17181a, roughness: 0.72, metalness: 0.0 }, 1.3, 'plastic'),
      metalDark: makeMat(THREE.MeshStandardMaterial, { color: 0x2b2d30, roughness: 0.42, metalness: 0.85 }, 1.2, 'metalDark'),
      chrome: makeMat(THREE.MeshStandardMaterial, { color: 0xcfd3d6, roughness: 0.12, metalness: 1.0 }, 0.4, 'chrome'),
      rim: makeMat(THREE.MeshStandardMaterial, { color: rim, roughness: 0.32, metalness: 0.9 }, 1.1, 'rim'),
      tire: makeMat(THREE.MeshStandardMaterial, { color: 0x121212, roughness: 0.92, metalness: 0.0 }, 1.6, 'tire'),
      caliper: makeMat(THREE.MeshStandardMaterial, { color: 0xd0401a, roughness: 0.4, metalness: 0.3 }, 0.8, 'cal'),
      orange: makeMat(THREE.MeshStandardMaterial, { color: 0xff7a1a, roughness: 0.55, metalness: 0.0 }, 0.8, 'orange'),
      interior: makeMat(THREE.MeshStandardMaterial, { color: 0x1d1c1b, roughness: 0.85 }, 0.15, 'int'),
      seat: makeMat(THREE.MeshStandardMaterial, { color: 0x3a2a20, roughness: 0.7 }, 0.1, 'seat'),
      glass: new THREE.MeshPhysicalMaterial({ color: 0x0b0f12, metalness: 0, roughness: 0.03, transparent: true, opacity: 0.38, envMapIntensity: 1.6, side: THREE.DoubleSide, depthWrite: false }),
      headLens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.5, clearcoat: 1 }),
      headEmit: new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff3dc, emissiveIntensity: 0.0, roughness: 0.3 }),
      drl: new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xe8f2ff, emissiveIntensity: 2.5 }),
      tail: new THREE.MeshStandardMaterial({ color: 0x400505, emissive: 0xff1a0a, emissiveIntensity: 0.6, roughness: 0.25 }),
      reverse: new THREE.MeshStandardMaterial({ color: 0x555555, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.25 }),
      lightbar: new THREE.MeshStandardMaterial({ color: 0x202020, emissive: 0xfff6e0, emissiveIntensity: 0, roughness: 0.3 }),
      amber: new THREE.MeshStandardMaterial({ color: 0x5a3000, emissive: 0xff8a00, emissiveIntensity: 0, roughness: 0.3 }),
      orangeFlag: new THREE.MeshStandardMaterial({ color: 0xff6a00, roughness: 0.8, side: THREE.DoubleSide, emissive: 0x401800 }),
    };
    for (const k of ['glass', 'headLens']) m[k].onBeforeCompile = patchFog;
    m.decal = makeMat(THREE.MeshStandardMaterial, { map: decalTexture(spec.brand), transparent: true, roughness: 0.35, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }, 1, 'decal');
    m.number = makeMat(THREE.MeshStandardMaterial, { map: numberTexture(spec.number), roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }, 1, 'num');

    m.rubber = makeMat(THREE.MeshStandardMaterial, { color: 0x0e0e0f, roughness: 0.85 }, 1.4, 'rubber');
    m.grille = makeMat(THREE.MeshStandardMaterial, { color: 0x0b0b0c, roughness: 0.5, metalness: 0.6 }, 1, 'grille');
    m.gauge = new THREE.MeshStandardMaterial({ color: 0x080808, emissive: 0xffb060, emissiveIntensity: 0.25, roughness: 0.3 });
    m.screen = new THREE.MeshStandardMaterial({ color: 0x050a10, emissive: 0x3070a0, emissiveIntensity: 0.35, roughness: 0.15 });

    this.wipers = [];
    this.steeringWheel = null;
    const glb = GLB[spec.model];
    let cfg;
    if (glb && glb.body) {
      cfg = this.buildFromGLB(glb, GLB_CFG[spec.model]);
    } else {
      const B = new Batch();
      cfg = (BUILDERS[spec.model] || buildRaid)(this, m, B);
      B.build(this.root);
      this.buildWheels();
    }
    this.buildLights(cfg);
    // габариты кузова без колёс и руля
    const skip = new Set([...this.wheels.map((w) => w.steer), this.steeringWheel].filter(Boolean));
    this.bodyParts = this.root.children.filter((c) => !skip.has(c) && !c.isLight && (c.isMesh || c.isGroup));
    this.bodyBox = new THREE.Box3();
    for (const c of this.bodyParts) this.bodyBox.expandByObject(c);
    this.addAero();
    this.applyLook(look);
    this.wiperAngle = 0; this.wiperPhase = 0;
  }

  applyMats(obj) {
    const m = this.mats;
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const name = o.material && o.material.name;
      o.material = m[name] || m.plastic;
      o.castShadow = !o.material.transparent;
      o.receiveShadow = true;
    });
    return obj;
  }

  buildFromGLB(glb, cfg) {
    const s = this.spec, m = this.mats;
    for (const k of ['decal', 'number']) { m[k].map.flipY = false; m[k].map.needsUpdate = true; }
    this.root.add(this.applyMats(glb.body.clone()));
    this.wheels = [];
    for (const [x, z] of s.wheels) {
      const steer = new THREE.Group();
      steer.position.set(x, -0.02 - s.susp.rest, z);
      const holder = new THREE.Group();
      if (x < 0) holder.rotation.y = Math.PI;
      const spin = new THREE.Group();
      spin.add(this.applyMats(glb.wheel.clone()));
      holder.add(spin);
      if (glb.brake) holder.add(this.applyMats(glb.brake.clone()));
      holder.scale.setScalar(s.wheelScale || 1);
      steer.add(holder);
      this.root.add(steer);
      this.wheels.push({ steer, spin, side: x > 0 ? 1 : -1 });
    }
    if (glb.steer) {
      const sw = new THREE.Group();
      const inner = this.applyMats(glb.steer.clone());
      inner.position.set(0, 0, 0);
      sw.add(inner);
      sw.position.set(...cfg.steer[0]);
      sw.rotation.x = cfg.steer[1];
      this.steeringWheel = sw;
      this.root.add(sw);
    }
    if (cfg.wipers) {
      const [piv, yb, zb, yt, zt] = cfg.wipers;
      this.wipers = wipers(this, m, piv, yb, zb, yt, zt);
    }
    return cfg.lights;
  }

  buildWheels() {
    const s = this.spec;
    this.wheels = [];
    for (const [x, z] of s.wheels) {
      const w = makeWheel(this.mats, s.wheelR, s.wheelW, true, s.model === 'gt' ? 0.66 : s.model === 'truck' ? 0.55 : 0.6);
      const steer = new THREE.Group();
      steer.position.set(x, -0.02 - s.susp.rest, z);
      steer.add(w.group);
      if (x < 0) w.group.rotation.y = Math.PI;
      this.root.add(steer);
      this.wheels.push({ steer, spin: w.spin, side: x > 0 ? 1 : -1 });
    }
  }

  buildLights(cfg) {
    const root = this.root;
    this.headSpot = new THREE.SpotLight(0xfff1dc, 0, 90, 0.52, 0.45, 1.6);
    this.headSpot.position.set(...cfg.head);
    this.headSpot.target.position.set(0, cfg.head[1] + cfg.headDrop - 0.3, cfg.head[2] + 14);
    this.headCfg = cfg;
    if (!this.lite) root.add(this.headSpot, this.headSpot.target);
    this.barSpot = new THREE.SpotLight(0xfff6e8, 0, 140, 0.85, 0.6, 1.4);
    this.barSpot.position.set(...cfg.bar);
    this.barSpot.target.position.set(0, -0.4, cfg.bar[2] + 22);
    if (!this.lite) root.add(this.barSpot, this.barSpot.target);
    this.tailLight = new THREE.PointLight(0xff2010, 0, 7, 2);
    this.tailLight.position.set(...cfg.tail);
    if (!this.lite) root.add(this.tailLight);
    this.reverseLight = new THREE.PointLight(0xffffff, 0, 9, 2);
    this.reverseLight.position.set(...cfg.reverse);
    if (!this.lite) root.add(this.reverseLight);
  }

  setShadowedHeadlights(on) {
    this.headSpot.castShadow = on;
    this.headSpot.shadow.mapSize.set(512, 512);
    this.headSpot.shadow.bias = -0.0008;
  }

  // антикрыло / спойлер и сплиттер по тюнингу
  addAero() {
    const t = this.spec.tune || {}, bb = this.bodyBox, m = this.mats;
    if (!t.wing && !t.splitter) return;
    const W = bb.max.x - bb.min.x;
    const rc = new THREE.Raycaster();
    const deckAt = (z) => {
      rc.set(new THREE.Vector3(0, bb.max.y + 1, z), new THREE.Vector3(0, -1, 0));
      const hit = rc.intersectObjects(this.bodyParts, true)[0];
      return hit ? hit.point.y : bb.max.y * 0.6;
    };
    const add = (geo, mat, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; this.root.add(o); return o; };
    if (t.wing === 1) {
      const z = bb.min.z + 0.16, y = deckAt(z);
      add(new RoundedBoxGeometry(W * 0.82, 0.04, 0.2, 2, 0.015), m.paint, 0, y + 0.05, z, -0.25);
    } else if (t.wing >= 2) {
      const z = bb.min.z + 0.3, y = deckAt(z), race = t.wing === 3;
      const h = race ? 0.34 : 0.24, span = Math.min(W * (race ? 0.98 : 0.86), 2.0), chord = race ? 0.4 : 0.3;
      const mat = race ? m.plastic : m.paint;
      const ang = -0.05 - 0.25 * (t.wingAngle ?? 0.5);
      add(new RoundedBoxGeometry(span, 0.045, chord, 2, 0.015), mat, 0, y + h, z - 0.05, ang);
      for (const sx of [-0.3, 0.3]) add(new THREE.BoxGeometry(0.03, h, 0.12), m.metalDark, sx * span, y + h / 2, z);
      if (race) for (const sx of [-0.5, 0.5]) add(new THREE.BoxGeometry(0.02, 0.2, chord + 0.08), mat, sx * span, y + h - 0.02, z - 0.05);
    }
    if (t.splitter) {
      const race = t.splitter === 2;
      add(new THREE.BoxGeometry(W * (race ? 0.98 : 0.9), 0.025, race ? 0.34 : 0.22), m.plastic, 0, bb.min.y + 0.04, bb.max.z - 0.02);
    }
  }

  // внешний вид: цвет, покрытие, полосы, номер, тонировка, фары, неон, диски
  applyLook(look = {}) {
    const m = this.mats, s = this.spec, bb = this.bodyBox;
    const color = look.paintHex != null ? look.paintHex : PAINTS[(look.paint ?? s.paint) % PAINTS.length].color;
    const f = FINISHES[look.finish ?? 0] || FINISHES[0];
    Object.assign(m.paint, { metalness: f.metal, roughness: f.rough, clearcoat: f.cc, clearcoatRoughness: f.ccr, iridescence: f.irid || 0, iridescenceIOR: 1.6 });
    m.paint.color.setHex(color);
    if (f.name === 'Хром') m.paint.color.lerp(new THREE.Color(0xd8dde2), 0.55);
    const u = m.paint.userData.u;
    u.uStripe.value = look.stripes || 0;
    u.uStripeCol.value.setHex(PAINTS[(look.stripeColor ?? 1) % PAINTS.length].color);
    const h = bb.max.y - bb.min.y;
    u.uStripeY.value.set(bb.min.y + h * 0.3, bb.min.y + h * 0.38);
    m.rim.color.setHex(RIMS[(look.rim ?? 0) % RIMS.length].color);
    const num = String(look.number ?? s.number);
    if (num !== this.numberText) {
      this.numberText = num;
      const flip = m.number.map ? m.number.map.flipY : true;
      if (m.number.map) m.number.map.dispose();
      m.number.map = numberTexture(num); m.number.map.flipY = flip; m.number.needsUpdate = true;
    }
    m.glass.opacity = [0.38, 0.62, 0.86][look.tint ?? 0];
    const hc = HEAD_COLORS[look.head ?? 0];
    m.headEmit.emissive.setHex(hc); this.headSpot.color.setHex(hc); this.barSpot.color.setHex(hc);
    const neon = look.neon || 0;
    if (neon && !this.neon) {
      const g = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      g.scale.set((bb.max.x - bb.min.x) * 1.9, 1, (bb.max.z - bb.min.z) * 1.35);
      g.position.set(0, -0.02 - s.susp.rest - s.wheelR + 0.04, (bb.max.z + bb.min.z) / 2);
      g.renderOrder = 2;
      const l = new THREE.PointLight(0xffffff, 0, 6, 2); l.position.set(0, bb.min.y - 0.05, 0);
      this.root.add(g, l);
      this.neon = { g, l };
    }
    if (this.neon) {
      this.neon.g.visible = !!neon; this.neon.l.visible = !!neon;
      if (neon) { this.neon.g.material.color.setHex(NEON_COLORS[neon]); this.neon.l.color.setHex(NEON_COLORS[neon]); this.neon.l.intensity = 3; }
    }
  }

  setPaint(i) { this.mats.paint.color.setHex(PAINTS[i % PAINTS.length].color); }
  setRim(i) { this.mats.rim.color.setHex(RIMS[i % RIMS.length].color); }
  setDirt(v) { dirtUniform.value = v; }

  dispose() {
    this.root.traverse((o) => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      if (o.isLight && o.shadow && o.shadow.map) o.shadow.map.dispose();
    });
    for (const mt of Object.values(this.mats)) { if (mt.map) mt.map.dispose(); mt.dispose(); }
  }

  update(dt, state) {
    for (let i = 0; i < this.wheels.length; i++) {
      const w = this.wheels[i], s = state.wheels[i];
      if (!s) continue;
      w.steer.position.y = -0.02 - s.susp;
      w.steer.rotation.y = s.steer;
      w.spin.rotation.x = s.rot * w.side;
    }
    if (this.steeringWheel) this.steeringWheel.rotation.z = state.steer * 7;
    const lights = state.lights;
    const c = this.headCfg;
    this.mats.headEmit.emissiveIntensity = lights ? (lights === 2 ? 9 : 5) : 0;
    this.headSpot.intensity = lights === 0 ? 0 : lights === 1 ? 260 : 620;
    this.headSpot.angle = lights === 2 ? 0.4 : 0.55;
    this.headSpot.distance = lights === 2 ? 220 : 90;
    this.headSpot.target.position.set(0, c.head[1] + (lights === 2 ? 0.2 : c.headDrop - 0.3), c.head[2] + 16);
    this.mats.lightbar.emissiveIntensity = state.lightBar ? 14 : 0;
    this.barSpot.intensity = state.lightBar ? 900 : 0;
    this.mats.tail.emissiveIntensity = state.braking ? 9 : lights ? 2.2 : 0.4;
    this.tailLight.intensity = state.braking ? 1.6 : lights ? 0.18 : 0;
    this.mats.reverse.emissiveIntensity = state.reversing ? 6 : 0;
    this.reverseLight.intensity = state.reversing ? 2 : 0;
    const blink = state.hazard && (state.t % 0.8) < 0.4;
    this.mats.amber.emissiveIntensity = blink ? 8 : 0;
    if (this.wipers.length && (state.wipers || this.wiperAngle > 0.01)) {
      this.wiperPhase += dt * 3.2;
      const a = (1 - Math.cos(this.wiperPhase)) * 0.5;
      if (!state.wipers && a < 0.02) { this.wiperPhase = 0; this.wiperAngle = 0; }
      else this.wiperAngle = a;
    }
    for (const w of this.wipers) w.rotation.y = -this.wiperAngle * 1.9 - 0.04;
  }
}
