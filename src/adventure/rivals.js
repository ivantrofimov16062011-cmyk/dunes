// Соперники в спринтах: машины на той же физике, что и у игрока, под управлением простого «пилота».
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { Vehicle } from '../car/vehicle.js';
import { CARS, buildParams } from '../car/cars.js';

const DRIVERS = [
  { name: 'Самир', paint: 2, rim: 1 }, { name: 'Лейла', paint: 1, rim: 3 }, { name: 'Карим', paint: 3, rim: 2 },
  { name: 'Аиша', paint: 7, rim: 4 }, { name: 'Омар', paint: 6, rim: 0 }, { name: 'Зейнаб', paint: 5, rim: 5 },
];

const _f = new THREE.Vector3(), _q = new THREE.Quaternion();

export class RivalRace {
  constructor({ scene, physics, ev, makeModel, playerCarId, seed = 1, count = 3 }) {
    this.scene = scene; this.physics = physics; this.ev = ev;
    this.rivals = [];
    this.time = 0;
    this.running = false;
    this.finishOrder = [];
    // соперники на машинах того же класса, что и у игрока, + один на другой
    const pool = ['raid', 'buggy', 'gt', 'trophy', 'hatch', 'super', 'gtv12', 'hyper'];
    const hasDom = typeof document !== 'undefined';
    const labels = hasDom ? document.getElementById('hud') : null;
    for (let i = 0; i < count; i++) {
      const drv = DRIVERS[(seed + i) % DRIVERS.length];
      const carId = i === 0 ? (pool.includes(playerCarId) ? playerCarId : 'raid') : pool[(seed + i * 2) % pool.length];
      const spec = CARS.find((c) => c.id === carId);
      const tune = { engine: Math.min(3, i), tires: carId === 'gt' ? 2 : spec.tires };
      const params = buildParams(spec, tune);
      params.basePeak = params.engine.peak;
      // стартовая решётка: ряды позади игрока
      const row = 1 + Math.floor(i / 2), side = i % 2 === 0 ? -1 : 1;
      const back = row * 9, lat = side * 4.5;
      const x = ev.x - Math.sin(ev.yaw) * back + Math.cos(ev.yaw) * lat;
      const z = ev.z - Math.cos(ev.yaw) * back - Math.sin(ev.yaw) * lat;
      const vehicle = new Vehicle(physics, { x, z, yaw: ev.yaw, y: heightAt(x, z) + params.susp.rest + params.wheelR + 0.4 }, params);
      vehicle.tcs = true;
      const model = makeModel ? makeModel(params, { paint: drv.paint, rim: drv.rim }) : null;
      if (model) scene.add(model.root);
      let label = null;
      if (labels) { label = document.createElement('div'); label.className = 'rivalTag'; labels.appendChild(label); }
      this.rivals.push({
        name: drv.name, carName: spec.name, vehicle, model, params, label,
        gate: 0, last: { x, z, yaw: ev.yaw }, stuck: 0, flipped: 0, finished: null,
        skill: 0.93 + ((seed * 7 + i * 13) % 10) / 100, lastSusp: [0, 0, 0, 0],
        prevPos: new THREE.Vector3(x, 0, z), curPos: new THREE.Vector3(x, 0, z), prevQ: new THREE.Quaternion(), curQ: new THREE.Quaternion(),
      });
    }
    for (const r of this.rivals) this.snap(r, true);
  }

  snap(r, both) {
    const p = r.vehicle.body.translation(), q = r.vehicle.body.rotation();
    if (!both) { r.prevPos.copy(r.curPos); r.prevQ.copy(r.curQ); }
    r.curPos.set(p.x, p.y, p.z); r.curQ.set(q.x, q.y, q.z, q.w);
    if (both) { r.prevPos.copy(r.curPos); r.prevQ.copy(r.curQ); }
  }

  get foci() { return this.rivals.map((r) => r.curPos); }

  progressOf(gate, pos) {
    const gates = this.ev.gates;
    if (gate >= gates.length) return gates.length + 1;
    const g = gates[gate];
    const prev = gate === 0 ? { x: this.ev.x, z: this.ev.z } : gates[gate - 1];
    const seg = Math.max(1, Math.hypot(g.x - prev.x, g.z - prev.z));
    const d = Math.hypot(g.x - pos.x, g.z - pos.z);
    return gate + Math.max(0, Math.min(1, 1 - d / seg));
  }

  // вызывается в каждом шаге физики (60 Гц)
  step(dt, playerProgress) {
    const gates = this.ev.gates;
    for (const r of this.rivals) {
      const v = r.vehicle, inp = v.input;
      if (!this.running || r.finished !== null) {
        Object.assign(inp, { throttle: 0, brake: r.finished !== null ? 0.4 : 0, steer: 0, handbrake: !this.running, nitro: false });
        v.step(dt, null);
        continue;
      }
      const p = v.body.translation();
      const fwd = v.forward(_f);
      const target = gates[r.gate];
      const next = gates[Math.min(gates.length - 1, r.gate + 1)];
      const dTarget = Math.hypot(target.x - p.x, target.z - p.z);
      // целимся в ворота, на подходе — уже в сторону следующих
      const k = Math.max(0, Math.min(1, 1 - dTarget / 45)) * 0.5;
      const ax = target.x + (next.x - target.x) * k, az = target.z + (next.z - target.z) * k;
      const want = Math.atan2(ax - p.x, az - p.z);
      const head = Math.atan2(fwd.x, fwd.z);
      let err = want - head; err = Math.atan2(Math.sin(err), Math.cos(err));
      const speed = Math.abs(v.speed);
      // резиновая лента: отстающие получают мощность, лидеры чуть сбрасывают
      const prog = this.progressOf(r.gate, p);
      const diff = prog - playerProgress;
      const mul = Math.max(0.72, Math.min(1.3, 1 - diff * 0.09)) * r.skill;
      v.p.engine.peak = r.params.basePeak * mul;
      const sharp = Math.abs(err);
      let throttle = sharp > 1.0 && speed > 14 ? 0.25 : 1;
      let brake = sharp > 1.3 && speed > 18 ? 0.6 : 0;
      Object.assign(inp, {
        throttle, brake,
        steer: Math.max(-1, Math.min(1, -err * 2.2)), // руль игрока: + вправо, курс растёт влево
        handbrake: sharp > 1.6 && speed > 10,
        nitro: sharp < 0.15 && speed > 15 && v.nitro > 0.4 && diff < 0.6,
      });
      v.step(dt, null);
      // ворота
      if (dTarget < 12) {
        r.last = { x: target.x, z: target.z, yaw: target.yaw };
        r.gate++;
        if (r.gate >= gates.length) { r.finished = this.time; this.finishOrder.push(r); }
      }
      // застрял или перевернулся — назад на трассу
      r.stuck = speed < 2 ? r.stuck + dt : 0;
      const upY = 1 - 2 * (v.body.rotation().x ** 2 + v.body.rotation().z ** 2);
      r.flipped = upY < 0.35 ? r.flipped + dt : 0;
      if (r.stuck > 3 || r.flipped > 1.5 || p.y < heightAt(p.x, p.z) - 3) this.recover(r);
    }
    if (this.running) this.time += dt;
  }

  recover(r) {
    const l = r.last;
    const y = heightAt(l.x, l.z) + r.params.susp.rest + r.params.wheelR + 0.6;
    const b = r.vehicle.body;
    b.setTranslation({ x: l.x, y, z: l.z }, true);
    b.setRotation({ x: 0, y: Math.sin(l.yaw / 2), z: 0, w: Math.cos(l.yaw / 2) }, true);
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true);
    r.stuck = 0; r.flipped = 0;
    this.snap(r, true);
  }

  afterStep() { for (const r of this.rivals) this.snap(r, false); }

  // место игрока (1..N+1)
  ranking(playerGate, playerPos, playerFinishedTime) {
    const pp = playerFinishedTime != null ? 1e6 - playerFinishedTime : this.progressOf(playerGate, playerPos);
    let place = 1;
    for (const r of this.rivals) {
      const rp = r.finished !== null ? 1e6 - r.finished : this.progressOf(r.gate, r.curPos);
      if (rp > pp) place++;
    }
    return place;
  }

  render(alpha, dt, camera, night, t) {
    const v = new THREE.Vector3();
    for (const r of this.rivals) {
      const m = r.model;
      m.root.position.lerpVectors(r.prevPos, r.curPos, alpha);
      m.root.quaternion.slerpQuaternions(r.prevQ, r.curQ, alpha);
      const ctrl = r.vehicle.ctrl;
      const wheels = [];
      for (let i = 0; i < r.vehicle.nW; i++) wheels.push({ susp: ctrl.wheelSuspensionLength(i) ?? 0.4, steer: ctrl.wheelSteering(i) || 0, rot: (ctrl.wheelRotation(i) || 0) + r.vehicle.wheelSpin[i] });
      m.update(dt, { wheels, steer: r.vehicle.steer, lights: night ? 1 : 0, lightBar: false, braking: r.vehicle.input.brake > 0.2, reversing: false, wipers: false, hazard: false, t });
      // табличка с именем
      v.copy(m.root.position); v.y += 2.6;
      const d = v.distanceTo(camera.position);
      v.project(camera);
      const show = v.z < 1 && d < 180 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      r.label.style.display = show ? 'block' : 'none';
      if (show) {
        r.label.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`;
        r.label.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
        r.label.textContent = r.name;
        r.label.style.opacity = String(Math.max(0.35, 1 - d / 180));
      }
    }
  }

  dispose() {
    for (const r of this.rivals) {
      r.vehicle.dispose();
      if (r.model) { this.scene.remove(r.model.root); r.model.dispose(); }
      if (r.label) r.label.remove();
    }
    this.rivals = [];
    this.physics.extraFoci = [];
  }
}
