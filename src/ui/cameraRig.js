// Камеры: сзади, ближе, капот, салон, кино. Пружинное следование, обзор мышью.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';

export const CAMERA_MODES = ['Сзади', 'Ближе', 'Капот', 'Салон', 'Кино'];

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 0;
    this.pos = new THREE.Vector3(0, 5, -10);
    this.look = new THREE.Vector3();
    this.yawOff = 0; this.pitchOff = 0;
    this.lookTimer = 0;
    this.heading = 0;
    this.shake = 0;
    this.cine = 0;
    this.zoom = 1;
    this.spec = { cockpit: [0.43, 1.12, -0.12], hood: [0, 1.38, 0.9], cam: 1 };
    this.garage = false;
    this.gAngle = 2.3;
  }

  setCar(spec) { this.spec = spec; }

  next() { this.mode = (this.mode + 1) % CAMERA_MODES.length; this.yawOff = 0; this.pitchOff = 0; }

  get inside() { return this.mode === 2 || this.mode === 3; }

  update(dt, carPos, carQuat, vel, input, rough) {
    const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(carQuat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(carQuat);
    const speed = vel.length();
    // курс по скорости (плавно), чтобы камера не дёргалась при заносе
    const flatF = new THREE.Vector3(fwd.x, 0, fwd.z).normalize();
    let targetHeading = Math.atan2(flatF.x, flatF.z);
    if (speed > 3) {
      const vh = Math.atan2(vel.x, vel.z);
      const fv = new THREE.Vector3(vel.x, 0, vel.z).normalize().dot(flatF);
      if (fv > 0.3) targetHeading = vh * 0.25 + targetHeading * 0.75 + 0 * fv;
    }
    let dh = targetHeading - this.heading;
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    this.heading += dh * Math.min(1, dt * 4);

    if (input.dragging || Math.abs(input.lookX || 0) > 0.1) {
      this.yawOff -= input.mouseDX * 0.005 + (input.lookX || 0) * dt * 2.5;
      this.pitchOff = THREE.MathUtils.clamp(this.pitchOff - input.mouseDY * 0.004 + (input.lookY || 0) * dt * 1.5, -0.5, 0.9);
      this.lookTimer = 2.5;
    } else if ((this.lookTimer -= dt) < 0) {
      this.yawOff *= Math.exp(-dt * 2.5);
      this.pitchOff *= Math.exp(-dt * 2.5);
    }
    if (input.wheel) this.zoom = THREE.MathUtils.clamp(this.zoom + input.wheel * 0.08, 0.6, 1.8);

    const cam = this.camera;
    const baseFov = 62;
    cam.fov += (baseFov + Math.min(14, speed * 0.22) - cam.fov) * Math.min(1, dt * 3);

    if (this.garage) {
      // витрина в гараже: медленный облёт, мышью можно крутить
      this.gAngle += dt * 0.15 - input.mouseDX * 0.006;
      const r = 8.2 * this.spec.cam;
      const target = new THREE.Vector3(carPos.x + Math.sin(this.gAngle) * r, carPos.y + 1.6 * this.spec.cam, carPos.z + Math.cos(this.gAngle) * r);
      target.y = Math.max(target.y, heightAt(target.x, target.z) + 0.8);
      this.pos.lerp(target, 1 - Math.exp(-dt * 4));
      cam.position.copy(this.pos);
      cam.up.set(0, 1, 0);
      // машина левее центра — справа панель гаража
      const look = carPos.clone().add(new THREE.Vector3(0, 0.6 * this.spec.cam, 0));
      const right = new THREE.Vector3().subVectors(look, cam.position).cross(new THREE.Vector3(0, 1, 0)).normalize();
      cam.lookAt(look.addScaledVector(right, 2.0 * this.spec.cam));
      cam.fov = 50;
    } else if (this.mode === 0 || this.mode === 1) {
      const dist = (this.mode === 0 ? 8.6 : 6.2) * this.zoom * this.spec.cam;
      const height = (this.mode === 0 ? 2.9 : 2.2) * this.zoom * this.spec.cam;
      const h = this.heading + this.yawOff + Math.PI;
      const target = new THREE.Vector3(
        carPos.x + Math.sin(h) * dist * Math.cos(this.pitchOff),
        carPos.y + height + Math.sin(this.pitchOff) * dist,
        carPos.z + Math.cos(h) * dist * Math.cos(this.pitchOff));
      const ground = heightAt(target.x, target.z) + 0.8;
      if (target.y < ground) target.y = ground;
      this.pos.lerp(target, 1 - Math.exp(-dt * 9));
      if (this.pos.y < ground) this.pos.y = ground;
      this.look.copy(carPos).add(new THREE.Vector3(0, 1.1 * this.spec.cam, 0)).addScaledVector(flatF, 2.0);
      cam.position.copy(this.pos);
      // тряска на кочках
      this.shake += (rough - this.shake) * Math.min(1, dt * 6);
      const s = this.shake * 0.05;
      cam.position.x += (Math.random() - 0.5) * s; cam.position.y += (Math.random() - 0.5) * s;
      cam.up.set(0, 1, 0);
      cam.lookAt(this.look);
    } else if (this.mode === 2 || this.mode === 3) {
      const local = new THREE.Vector3(...(this.mode === 2 ? this.spec.hood : this.spec.cockpit));
      cam.position.copy(local.applyQuaternion(carQuat).add(carPos));
      const q = carQuat.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-this.pitchOff * 0.6 + (this.mode === 3 ? 0.06 : 0.04), this.yawOff * 1.4, 0, 'YXZ')));
      const dir = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      cam.up.copy(up);
      cam.lookAt(cam.position.clone().add(dir));
      this.pos.copy(cam.position);
    } else {
      // кинокамера: медленный облёт
      this.cine += dt * 0.12;
      const r = (9 + Math.sin(this.cine * 0.7) * 3) * this.spec.cam;
      const target = new THREE.Vector3(carPos.x + Math.sin(this.cine) * r, carPos.y + 3 + Math.sin(this.cine * 0.5) * 2, carPos.z + Math.cos(this.cine) * r);
      target.y = Math.max(target.y, heightAt(target.x, target.z) + 1.2);
      this.pos.lerp(target, 1 - Math.exp(-dt * 3));
      cam.position.copy(this.pos);
      cam.up.set(0, 1, 0);
      cam.lookAt(carPos.clone().add(new THREE.Vector3(0, 0.8, 0)));
    }
    cam.updateProjectionMatrix();
  }
}
