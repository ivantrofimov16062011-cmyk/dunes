// Лебёдка: цепляем трос за ближайшее дерево или столб и подтягиваем машину.
import * as THREE from 'three';

const _f = new THREE.Vector3(), _h = new THREE.Vector3(), _d = new THREE.Vector3();

export class Winch {
  constructor(scene) {
    this.anchor = null;
    this.length = 0;
    const mat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.6, metalness: 0.6 });
    this.rope = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6).translate(0, 0.5, 0).rotateX(Math.PI / 2), mat);
    this.rope.visible = false;
    this.rope.frustumCulled = false;
    scene.add(this.rope);
    this.strap = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 6, 16).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.8 }));
    this.strap.visible = false;
    scene.add(this.strap);
  }
  get active() { return !!this.anchor; }

  hook(vehicle, out) {
    const p = vehicle.body.translation();
    vehicle.forward(_f);
    return out.set(p.x, p.y, p.z).addScaledVector(_f, 2.3);
  }

  // true — зацепились, false — отцепили, null — не за что цепляться
  toggle(vehicle, physics) {
    if (this.anchor) { this.release(); return false; }
    const h = this.hook(vehicle, _h);
    vehicle.forward(_f);
    let best = null, bestS = 1e9;
    for (const t of physics.trees.values()) {
      const dx = t.x - h.x, dz = t.z - h.z, d = Math.hypot(dx, dz);
      if (d > 32 || d < 1.5) continue;
      const front = (dx * _f.x + dz * _f.z) / d;
      const s = d * (front > 0 ? 1 : 2.2); // впереди — предпочтительнее
      if (s < bestS) { bestS = s; best = t; }
    }
    if (!best) return null;
    this.anchor = new THREE.Vector3(best.x, best.y + Math.min(1.2, best.h * 0.3), best.z);
    this.radius = best.r;
    this.length = h.distanceTo(this.anchor);
    return true;
  }
  release() { this.anchor = null; this.rope.visible = false; this.strap.visible = false; }

  // вызывается каждый шаг физики
  step(dt, vehicle) {
    if (!this.anchor) return;
    const h = this.hook(vehicle, _h);
    _d.subVectors(this.anchor, h);
    const dist = _d.length();
    if (dist > 45) { this.release(); this.snapped = true; return; }
    this.length = Math.max(2.5, this.length - 1.6 * dt);
    if (dist < 3) { this.release(); this.done = true; return; }
    const stretch = dist - this.length;
    if (stretch <= 0) return;
    _d.divideScalar(dist);
    const m = vehicle.p.mass;
    const v = vehicle.body.linvel();
    const vAlong = v.x * _d.x + v.y * _d.y + v.z * _d.z;
    let F = m * 25 * stretch - m * 3 * vAlong;
    F = Math.max(0, Math.min(F, m * 9.81 * 1.3));
    const J = F * dt;
    vehicle.body.applyImpulseAtPoint({ x: _d.x * J, y: _d.y * J, z: _d.z * J }, { x: h.x, y: h.y, z: h.z }, true);
  }

  render(vehicle) {
    if (!this.anchor) return;
    const h = this.hook(vehicle, _h);
    const len = h.distanceTo(this.anchor);
    this.rope.visible = this.strap.visible = true;
    this.rope.position.copy(h);
    this.rope.lookAt(this.anchor);
    this.rope.scale.set(1, 1, len);
    this.strap.position.copy(this.anchor);
    this.strap.scale.setScalar(Math.max(0.5, this.radius / 0.4));
  }
}
