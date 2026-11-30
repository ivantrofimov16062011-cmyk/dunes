// 3D-объекты приключения: световые столбы событий, ворота, радары, трамплины, артефакты, лагерь, линия маршрута.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { heightAt } from '../world/height.js';
import { patchMaterial, atmo } from '../world/atmosphere.js';

const beamVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const beamFrag = `uniform vec3 uColor; uniform float uTime; uniform float uAlpha; varying vec2 vUv;
void main(){ float a = (1.0 - vUv.y) * (0.55 + 0.45 * sin(vUv.y * 40.0 - uTime * 3.0)) * uAlpha;
  a *= smoothstep(0.0, 0.08, vUv.y); gl_FragColor = vec4(uColor * 1.6, a * 0.55); }`;

export function beam(color, h = 140, r = 2.2) {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uTime: atmo.uTime, uAlpha: { value: 1 } },
    vertexShader: beamVert, fragmentShader: beamFrag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  });
  const g = new THREE.CylinderGeometry(r, r, h, 24, 1, true);
  g.translate(0, h / 2, 0);
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 7;
  return mesh;
}

export function groundRing(color, r = 9, w = 0.9) {
  const g = new THREE.RingGeometry(r - w, r, 64);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(g, m);
  mesh.renderOrder = 6;
  return mesh;
}

const std = (c, extra = {}) => patchMaterial(new THREE.MeshStandardMaterial({ color: c, roughness: 0.6, ...extra }));
const MATS = {
  pole: std(0x2b2d30, { metalness: 0.8, roughness: 0.35 }),
  wood: std(0x6b4a2b, { roughness: 0.9 }),
  white: std(0xe8e2d4),
  orange: std(0xff7a1a),
  gold: new THREE.MeshStandardMaterial({ color: 0xffcc44, metalness: 1, roughness: 0.25, emissive: 0x553300, emissiveIntensity: 0.6 }),
  glowOrange: new THREE.MeshStandardMaterial({ color: 0x331100, emissive: 0xff8a2a, emissiveIntensity: 5 }),
  glowBlue: new THREE.MeshStandardMaterial({ color: 0x001122, emissive: 0x55ccff, emissiveIntensity: 6 }),
  glowRed: new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a1a, emissiveIntensity: 8 }),
};

function canvasTex(text, w = 1024, h = 256, bg = '#111', fg = '#ffb35c', size = 120) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.fillStyle = bg; x.fillRect(0, 0, w, h);
  x.fillStyle = '#ff7a1a'; x.fillRect(0, h - 22, w, 22); x.fillRect(0, 0, w, 10);
  x.font = `900 italic ${size}px Helvetica, Arial, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = fg;
  x.fillText(text, w / 2, h / 2 + 4);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ---------- ворота спринта ----------
export function gate(width = 18) {
  const g = new THREE.Group();
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 6.5, 12), MATS.pole);
    p.position.set(s * width / 2, 3.25, 0); p.castShadow = true; g.add(p);
    for (let i = 0; i < 3; i++) {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.35, 12), MATS.glowOrange);
      r.position.set(s * width / 2, 1.5 + i * 1.8, 0); g.add(r);
    }
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.6), new THREE.MeshStandardMaterial({ color: 0xff7a1a, side: THREE.DoubleSide, emissive: 0x401800 }));
    flag.position.set(s * (width / 2 - 0.75), 5.2, 0); g.add(flag);
  }
  const bt = canvasTex('BARKHAN FEST');
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(width, 1.6), new THREE.MeshStandardMaterial({ map: bt, emissiveMap: bt, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0.3 }));
  banner.position.y = 6.2; g.add(banner);
  const ring = groundRing(0xffa640, width / 2 + 1, 0.6);
  ring.position.y = 0.15; g.add(ring);
  g.userData.ring = ring;
  return g;
}

// ---------- камера радара ----------
export function speedCamera() {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 5.5, 10), MATS.pole); pole.position.y = 2.75; pole.castShadow = true; g.add(pole);
  const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.5, 0.9), MATS.white); box.position.set(0, 5.4, 0.2); box.castShadow = true; g.add(box);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.12, 16), MATS.pole); lens.rotation.x = Math.PI / 2; lens.position.set(0, 5.4, 0.68); g.add(lens);
  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.12, 0.05), MATS.glowBlue); flash.position.set(0, 5.75, 0.62); g.add(flash);
  g.userData.flash = flash;
  return g;
}

// ---------- трамплин (с физикой) ----------
export function ramp(physics, x, z, yaw) {
  const L = 12, W = 5.5, H = 2.4;
  const y0 = heightAt(x, z) - 0.15;
  const g = new THREE.Group();
  g.position.set(x, y0, z); g.rotation.y = yaw;
  const shape = new THREE.Shape([new THREE.Vector2(-L / 2, 0), new THREE.Vector2(L / 2, 0), new THREE.Vector2(L / 2, H), new THREE.Vector2(L / 2 - 0.6, H)]);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: W, bevelEnabled: false });
  geo.rotateY(-Math.PI / 2); geo.translate(W / 2, 0, 0);
  const body = new THREE.Mesh(geo, MATS.wood); body.castShadow = true; body.receiveShadow = true; g.add(body);
  // доски и полосы
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.5) / 12;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(W + 0.1, 0.06, 0.5), i % 3 === 0 ? MATS.orange : MATS.wood);
    plank.position.set(0, H * t + 0.03, -L / 2 + L * t); plank.rotation.x = -Math.atan2(H, L); g.add(plank);
  }
  for (const s of [-1, 1]) {
    const flag = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4, 8), MATS.pole); flag.position.set(s * (W / 2 + 0.4), 2 + H, L / 2 - 0.3); g.add(flag);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.7), MATS.orange); f.position.set(s * (W / 2 + 0.9), 3.6 + H, L / 2 - 0.3); g.add(f);
  }
  // коллайдер — клин
  const pts = [];
  for (const sx of [-W / 2, W / 2]) pts.push(sx, 0, -L / 2, sx, 0, L / 2, sx, H, L / 2);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
  const d = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
  if (d) physics.addStatic(d.setTranslation(x, y0, z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }).setFriction(0.9));
  // нижняя «подушка», чтобы машина не цеплялась за край
  return { group: g, end: new THREE.Vector3(x + Math.sin(yaw) * L / 2, y0 + H, z + Math.cos(yaw) * L / 2), yaw };
}

// ---------- артефакт ----------
export function artifact() {
  const g = new THREE.Group();
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), MATS.gold); core.position.y = 1.6; core.castShadow = true; g.add(core);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 8, 40), MATS.gold); ring.position.y = 1.6; g.add(ring);
  const b = beam(0xffd05a, 60, 0.5); g.add(b);
  g.userData.core = core; g.userData.ring = ring; g.userData.beam = b;
  return g;
}

// ---------- конусы дрифт-зоны ----------
export function coneRing(r, n = 48) {
  const geo = new THREE.ConeGeometry(0.35, 0.9, 10);
  geo.translate(0, 0.45, 0);
  const im = new THREE.InstancedMesh(geo, MATS.orange, n);
  const m = new THREE.Matrix4();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    m.makeTranslation(Math.cos(a) * r, 0, Math.sin(a) * r);
    im.setMatrixAt(i, m);
  }
  im.castShadow = true;
  return im;
}

// ---------- фестивальный лагерь ----------
export function festivalHub(physics, hub, yaw = 0) {
  const g = new THREE.Group();
  const y = heightAt(hub.x, hub.z);
  g.position.set(hub.x, y, hub.z);
  // арка — по направлению старта
  const archW = 22;
  const arch = new THREE.Group(); arch.rotation.y = yaw; g.add(arch);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0));
  for (const s of [-1, 1]) {
    const tower = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9, 1.4), MATS.pole); tower.position.set(s * archW / 2, 4.5, 24); tower.castShadow = true; arch.add(tower);
    for (let i = 0; i < 6; i++) {
      const l = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.3), MATS.glowOrange); l.position.set(s * (archW / 2 - 0.75), 1 + i * 1.4, 24.4); arch.add(l);
    }
    const wp = new THREE.Vector3(s * archW / 2, 0, 24).applyQuaternion(q);
    physics.addStatic(RAPIER.ColliderDesc.cuboid(0.7, 4.5, 0.7).setTranslation(hub.x + wp.x, y + 4.5, hub.z + wp.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }));
  }
  const top = new THREE.Mesh(new THREE.BoxGeometry(archW + 2, 2.6, 0.6), new THREE.MeshStandardMaterial({ map: canvasTex('BARKHAN FEST', 1024, 128, '#120c08', '#ffd08a', 96), emissive: 0xffffff, emissiveIntensity: 0.35 }));
  top.material.emissiveMap = top.material.map;
  top.position.set(0, 10, 24); top.castShadow = true; arch.add(top);
  // флаги по кругу
  const colors = [0xff7a1a, 0xffd04a, 0x2aa0b8, 0xe8e2d4, 0xd23a2a];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const px = Math.cos(a) * 34, pz = Math.sin(a) * 34;
    const py = heightAt(hub.x + px, hub.z + pz) - y;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 8), MATS.pole); p.position.set(px, py + 3.5, pz); g.add(p);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.2), new THREE.MeshStandardMaterial({ color: colors[i % 5], side: THREE.DoubleSide, roughness: 0.9 }));
    f.position.set(px + 0.8, py + 5.6, pz); g.add(f);
  }
  // палатка-гараж
  const gx = hub.garage.x - hub.x, gz = hub.garage.z - hub.z;
  const tent = new THREE.Mesh(new THREE.ConeGeometry(6, 5, 4, 1, true), new THREE.MeshStandardMaterial({ color: 0xe8e2d4, side: THREE.DoubleSide, roughness: 0.9 }));
  tent.position.set(gx, 2.5, gz - 7); tent.rotation.y = Math.PI / 4; tent.castShadow = true; g.add(tent);
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(5, 1.2), new THREE.MeshStandardMaterial({ map: canvasTex('ГАРАЖ', 512, 128, '#120c08', '#ffd08a', 80), emissive: 0xffffff, emissiveIntensity: 0.3 }));
  sign.material.emissiveMap = sign.material.map;
  sign.position.set(gx, 5.4, gz - 2.6); g.add(sign);
  const ring = groundRing(0xffffff, 6, 0.5); ring.position.set(gx, 0.2, gz); g.add(ring);
  g.userData.garageRing = ring;
  return g;
}

// ---------- машина туриста / самописец ----------
export function strandedCar() {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.1, 4.3), std(0xd8d4c8, { metalness: 0.4, roughness: 0.4 })); body.position.y = 0.55; body.rotation.z = 0.12; body.castShadow = true; g.add(body);
  const cab = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 2.2), std(0x1a1d22)); cab.position.set(0, 1.4, -0.3); cab.rotation.z = 0.12; g.add(cab);
  const hz = new THREE.Mesh(new THREE.BoxGeometry(2, 0.12, 0.12), MATS.glowOrange); hz.position.set(0, 0.9, 2.2); g.add(hz);
  g.userData.hazard = hz;
  return g;
}
export function blackBox() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.8), std(0xff6a00)); b.position.y = 0.25; b.rotation.y = 0.5; g.add(b);
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), MATS.glowRed); l.position.set(0, 0.5, 0); g.add(l);
  g.userData.light = l;
  return g;
}

// ---------- линия маршрута (GPS) ----------
export class RouteLine {
  constructor(scene) {
    this.max = 90;
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.max * 2 * 3);
    this.uv = new Float32Array(this.max * 2 * 2);
    const idx = [];
    for (let i = 0; i < this.max - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    this.geo.setIndex(idx);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: atmo.uTime, uColor: { value: new THREE.Color(0x4fd8ff) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float uTime; uniform vec3 uColor; varying vec2 vUv;
        void main(){ float chev = fract(vUv.y * 0.12 - uTime * 0.8 - abs(vUv.x - 0.5) * 0.6);
          float a = smoothstep(0.0, 0.15, chev) * smoothstep(0.55, 0.35, chev);
          float edge = smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x);
          float fade = smoothstep(0.0, 6.0, vUv.y) * (1.0 - smoothstep(380.0, 600.0, vUv.y));
          gl_FragColor = vec4(uColor * 1.4, (0.25 + 0.6 * a) * edge * fade); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    });
    this.mesh = new THREE.Mesh(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }
  setColor(c) { this.mat.uniforms.uColor.value.set(c); }
  update(from, to) {
    if (!to) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    const dx = to.x - from.x, dz = to.z - from.z;
    const dist = Math.hypot(dx, dz);
    const ux = dx / Math.max(dist, 1e-3), uz = dz / Math.max(dist, 1e-3);
    const step = 7;
    const n = Math.min(this.max, Math.max(2, Math.floor(Math.min(dist, 600) / step) + 1));
    const w = 1.4;
    for (let i = 0; i < this.max; i++) {
      const d = Math.min(i, n - 1) * step + 4;
      const x = from.x + ux * d, z = from.z + uz * d;
      const y = heightAt(x, z) + 0.35;
      this.pos.set([x - uz * w, y, z + ux * w, x + uz * w, y, z - ux * w], i * 6);
      this.uv.set([0, d, 1, d], i * 4);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.uv.needsUpdate = true;
  }
}
