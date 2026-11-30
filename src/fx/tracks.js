// Следы шин на песке: лента из квадов, плавно исчезает со временем.
import * as THREE from 'three';
import { patchMaterial } from '../world/atmosphere.js';

export class TireTracks {
  constructor(scene, maxSeg = 2400) {
    this.max = maxSeg;
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(maxSeg * 4 * 3);
    this.birth = new Float32Array(maxSeg * 4).fill(-1e6);
    this.uv = new Float32Array(maxSeg * 4 * 2);
    const idx = new Uint32Array(maxSeg * 6);
    for (let i = 0; i < maxSeg; i++) {
      const v = i * 4;
      idx.set([v, v + 1, v + 2, v + 2, v + 1, v + 3], i * 6);
      this.uv.set([0, 0, 1, 0, 0, 1, 1, 1], i * 8);
    }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aBirth', new THREE.BufferAttribute(this.birth, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.geo = g;
    this.uniforms = { uNow: { value: 0 }, uFade: { value: 90 } };
    const mat = new THREE.MeshStandardMaterial({ color: 0x6b4426, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const extra = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aBirth; uniform float uNow; uniform float uFade; varying float vFade; varying vec2 vTUv;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFade = clamp(1.0 - (uNow - aBirth) / uFade, 0.0, 1.0); vTUv = uv;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFade; varying vec2 vTUv;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          float lug = step(0.5, fract(vTUv.y * 0.5 + floor(vTUv.x * 3.0) * 0.5));
          float edge = smoothstep(0.0, 0.15, vTUv.x) * smoothstep(1.0, 0.85, vTUv.x);
          diffuseColor.a = vFade * vFade * edge * (0.38 + 0.22 * lug);`);
    };
    extra.key = 'tracks';
    patchMaterial(mat, extra);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
    this.last = new Array(8).fill(null);
    this.now = 0;
    this.dist = new Array(8).fill(0);
  }

  // p — точка контакта, right — вектор вбок (единичный), on — оставлять ли след
  add(i, p, right, width, on) {
    if (!on) { this.last[i] = null; return; }
    const prev = this.last[i];
    if (prev && p.distanceToSquared(prev.p) < 0.25) return;
    const hw = width / 2;
    const l = { p: p.clone(), a: p.clone().addScaledVector(right, hw), b: p.clone().addScaledVector(right, -hw) };
    if (prev) {
      if (p.distanceToSquared(prev.p) > 9) { this.last[i] = l; return; }
      const s = this.cursor;
      this.cursor = (this.cursor + 1) % this.max;
      const v = s * 12;
      this.pos.set([prev.a.x, prev.a.y, prev.a.z, prev.b.x, prev.b.y, prev.b.z, l.a.x, l.a.y, l.a.z, l.b.x, l.b.y, l.b.z], v);
      this.birth.fill(this.now, s * 4, s * 4 + 4);
      const d0 = this.dist[i], d1 = d0 + p.distanceTo(prev.p);
      this.dist[i] = d1;
      this.uv.set([0, d0 * 2, 1, d0 * 2, 0, d1 * 2, 1, d1 * 2], s * 8);
      this.dirty = true;
    }
    this.last[i] = l;
  }

  update(dt, stormy) {
    this.now += dt;
    this.uniforms.uNow.value = this.now;
    this.uniforms.uFade.value = stormy ? 25 : 120;
    if (this.dirty) {
      this.geo.attributes.position.needsUpdate = true;
      this.geo.attributes.aBirth.needsUpdate = true;
      this.geo.attributes.uv.needsUpdate = true;
      this.dirty = false;
    }
  }
}
