// Физика машины: подвеска на лучах (Rapier), двигатель, коробка, раздатка,
// блокировка дифференциала, шины и давление, высота подвески, нитро, круиз.
// Все характеристики приходят из параметров машины (cars.js + тюнинг).
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
// насколько жарко в мире (для потери мощности без охлаждения)
const HOT = { desert: 1, jungle: 0.8, moscow: 0.3, taiga: 0 };
import { terrainSample, heightAt, surfaceOf, worldId } from '../world/height.js';
import { DRIVE, torqueAt } from './cars.js';

export const SUSP_LEVELS = [
  { name: 'Низкая', rest: -0.1, stiff: 1.25 },
  { name: 'Обычная', rest: 0, stiff: 1 },
  { name: 'Высокая', rest: 0.13, stiff: 0.85 },
];

const soil = { gravel: 0, rock: 0, snow: 0, mud: 0, road: 0, lake: 0, grass: 0, sand: 0, side: 0, plaza: 0 };
const _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _u = new THREE.Vector3(), _r = new THREE.Vector3(), _v = new THREE.Vector3();

export class Vehicle {
  constructor(physics, spawn, params) {
    this.physics = physics;
    this.p = params;
    const P = params;
    const world = physics.world;
    const y = spawn.y ?? heightAt(spawn.x, spawn.z) + P.susp.rest + P.wheelR + 0.9;
    const yaw = spawn.yaw || 0;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(spawn.x, y, spawn.z)
      .setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
      .setLinearDamping(params.linDamp ?? 0.02).setAngularDamping(0.35).setCanSleep(false).setCcdEnabled(true);
    this.body = world.createRigidBody(bodyDesc);
    const [c0, ...rest] = P.colliders;
    const main = RAPIER.ColliderDesc.cuboid(...c0.h).setTranslation(...c0.p)
      .setMassProperties(P.mass, { x: P.com[0], y: P.com[1], z: P.com[2] }, { x: P.inertia[0], y: P.inertia[1], z: P.inertia[2] }, { x: 0, y: 0, z: 0, w: 1 })
      .setFriction(0.35).setRestitution(0.05);
    this.colliders = [world.createCollider(main, this.body)];
    for (const c of rest) this.colliders.push(world.createCollider(RAPIER.ColliderDesc.cuboid(...c.h).setTranslation(...c.p).setDensity(0).setFriction(0.35), this.body));

    this.ctrl = world.createVehicleController(this.body);
    this.ctrl.indexUpAxis = 1;
    this.ctrl.setIndexForwardAxis = 2;
    this.wheelPos = P.wheels.map(([x, z], i) => ({ x, z, front: i < 2 }));
    this.nW = P.wheels.length;
    // оси: пары колёс (лев/прав) по порядку
    this.axles = [];
    for (let i = 0; i + 1 < this.nW; i += 2) this.axles.push([i, i + 1]);
    this.axleZ = this.axles.map(([l]) => this.wheelPos[l].z);
    for (const w of this.wheelPos) this.ctrl.addWheel({ x: w.x, y: -0.02, z: w.z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, P.susp.rest, P.wheelR);

    this.input = { throttle: 0, brake: 0, steer: 0, handbrake: false, nitro: false };
    this.steer = 0;
    this.gear = 1;
    this.rpm = P.engine.idle;
    this.shiftTimer = 0;
    this.driveMode = P.defaultDrive;
    this.diffLock = false;
    this.tirePressure = 2.2;
    this.suspLevel = 1;
    this.nitro = 1;
    this.nitroActive = false;
    this.cruise = null;
    this.tcs = true;
    this.speed = 0;
    this.wheelSpin = new Array(this.nW).fill(0);
    this.wheelSlip = new Array(this.nW).fill(0);
    this.wheelContact = new Array(this.nW).fill(false);
    this.wheelSurface = new Array(this.nW).fill(0);
    this.airTime = 0;
    this.waterLevel = physics.waterLevel ?? undefined;
    this.applySuspension();
  }

  get drive() { return DRIVE[this.p.drive[this.driveMode]]; }

  dispose() {
    const w = this.physics.world;
    w.removeVehicleController(this.ctrl);
    w.removeRigidBody(this.body);
  }

  applySuspension() {
    const P = this.p, lvl = SUSP_LEVELS[this.suspLevel];
    const r = P.wheelR - (2.2 - this.tirePressure) * 0.022 * (P.wheelR / 0.43);
    for (let i = 0; i < this.nW; i++) {
      this.ctrl.setWheelSuspensionRestLength(i, Math.max(0.15, P.susp.rest + lvl.rest));
      this.ctrl.setWheelMaxSuspensionTravel(i, P.susp.travel);
      this.ctrl.setWheelSuspensionStiffness(i, P.susp.stiff * lvl.stiff);
      this.ctrl.setWheelSuspensionCompression(i, P.susp.comp);
      this.ctrl.setWheelSuspensionRelaxation(i, P.susp.relax);
      this.ctrl.setWheelMaxSuspensionForce(i, P.mass * 70);
      this.ctrl.setWheelRadius(i, r);
      this.ctrl.setWheelSideFrictionStiffness(i, 1.0);
    }
    this.wheelRadius = r;
  }

  setSuspLevel(l) { this.suspLevel = Math.max(0, Math.min(2, l)); this.applySuspension(); }
  setTirePressure(p) { this.tirePressure = Math.max(0.8, Math.min(2.6, Math.round(p * 10) / 10)); this.applySuspension(); }
  nextDrive() { this.driveMode = (this.driveMode + 1) % this.p.drive.length; return this.drive; }

  forward(out) { const r = this.body.rotation(); _q.set(r.x, r.y, r.z, r.w); return out.set(0, 0, 1).applyQuaternion(_q); }
  up(out) { const r = this.body.rotation(); _q.set(r.x, r.y, r.z, r.w); return out.set(0, 1, 0).applyQuaternion(_q); }

  reset() {
    const p = this.body.translation();
    const fwd = this.forward(_f);
    const yaw = Math.atan2(fwd.x, fwd.z);
    const y = heightAt(p.x, p.z) + this.p.susp.rest + this.p.wheelR + 1.4;
    this.body.setTranslation({ x: p.x, y, z: p.z }, true);
    this.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  step(dt, windVec) {
    const P = this.p, E = P.engine;
    const ctrl = this.ctrl, body = this.body;
    const inp = this.input;
    const lv = body.linvel();
    const vel = _v.set(lv.x, lv.y, lv.z);
    const fwd = this.forward(_f).clone();
    const up = this.up(_u).clone();
    const speed = vel.dot(fwd);
    this.speed = speed;
    const absV = Math.abs(speed);

    let throttle = inp.throttle, brake = inp.brake;
    if (this.cruise !== null) {
      if (brake > 0.05 || inp.handbrake) this.cruise = null;
      else if (throttle < 0.05) throttle = Math.max(0, Math.min(1, (this.cruise - speed) * 0.35 + 0.25));
    }

    const maxSteer = P.steer / (1 + absV / 22);
    const target = -inp.steer * maxSteer;
    const resp = (P.steerResp || 1) * (1 - (P.toe || 0) * 0.8);
    const rate = (Math.abs(target) > Math.abs(this.steer) ? 2.6 : 4.0) * dt * resp;
    this.steer += Math.max(-rate, Math.min(rate, target - this.steer));

    let contacts = 0;
    for (let i = 0; i < this.nW; i++) {
      const c = ctrl.wheelIsInContact(i);
      this.wheelContact[i] = c;
      if (c) contacts++;
    }
    this.airTime = contacts === 0 ? this.airTime + dt : 0;

    // автоматическая коробка
    const drv = this.drive;
    const range = drv.low ? P.lowRange : 1;
    const nG = P.gears.length;
    const wantReverse = brake > 0.1 && speed < 0.8 && throttle < 0.05;
    if (wantReverse && this.gear !== -1 && absV < 1.0) this.gear = -1;
    if (this.gear === -1 && throttle > 0.1 && speed > -1.0) this.gear = 1;
    if (this.gear === -1) { const t = throttle; throttle = brake; brake = t; }

    const ratio = (this.gear === -1 ? P.reverse : P.gears[this.gear - 1]) * P.final * range;
    const wheelRpm = (absV / this.wheelRadius) * 60 / (2 * Math.PI);
    let rpm = Math.max(E.idle, wheelRpm * ratio);
    let slipAvg = 0;
    for (let i = 0; i < this.nW; i++) slipAvg += this.wheelSlip[i];
    slipAvg /= this.nW;
    if (contacts < 2 || slipAvg > 0.3) rpm = Math.max(rpm, E.idle + throttle * (E.redline - E.idle) * Math.min(1, contacts < 2 ? 1 : slipAvg));
    this.shiftTimer -= dt;
    if (this.gear > 0 && this.shiftTimer <= 0 && contacts >= 2) {
      const r = wheelRpm * P.gears[this.gear - 1] * P.final * range;
      if (r > E.redline * 0.9 && this.gear < nG) { this.gear++; this.shiftTimer = P.shiftTime ?? 0.45; }
      else if (this.gear > 1) {
        const down = wheelRpm * P.gears[this.gear - 2] * P.final * range;
        if (down < E.redline * (throttle > 0.7 ? 0.72 : 0.55)) { this.gear--; this.shiftTimer = (P.shiftTime ?? 0.45) * 0.78; }
      }
    }
    this.rpm += (Math.min(E.redline, rpm) - this.rpm) * Math.min(1, dt * (P.rpmRate || 12));

    const shifting = this.shiftTimer > (P.shiftTime ?? 0.45) * 0.55;
    let engineForce = shifting ? 0 : (torqueAt(P, this.rpm) * ratio * 0.85 / this.wheelRadius) * throttle;
    // отсечка по реальной скорости колёс (а не по оборотам при пробуксовке) — иначе машина «тупит» на старте
    if (wheelRpm * ratio >= E.redline - 20) engineForce *= 0.2;
    if (this.gear === -1 && speed < -9) engineForce *= 0.1;
    // жара: без охлаждения мотор теряет мощность в пустыне и джунглях
    engineForce *= 1 - (P.heatLoss || 0) * HOT[worldId] ;
    this.nitroActive = inp.nitro && this.nitro > 0.01 && this.gear > 0 && throttle > 0.1;
    if (this.nitroActive) { this.nitro = Math.max(0, this.nitro - dt * 0.18 / P.nitroCap); engineForce += P.nitro; }
    else this.nitro = Math.min(1, this.nitro + dt * 0.05);
    const dir = this.gear === -1 ? -1 : 1;

    // распределение момента: раздатка + дифференциалы
    const share = new Array(this.nW).fill(0);
    const axles = this.axles;
    // передняя ось получает drv.front, остальной момент делится между задними осями
    const nRear = axles.length - 1;
    const front = drv.front > 0 && P.awdFront != null ? P.awdFront : drv.front;
    const axleShare = axles.map((_, a) => (a === 0 ? front : (1 - front) / nRear));
    for (let a = 0; a < axles.length; a++) {
      const [l, r] = axles[a];
      if (axleShare[a] <= 0) continue;
      const cl = this.wheelContact[l], cr = this.wheelContact[r];
      if (this.diffLock || P.diff === 2) {
        const n = (cl ? 1 : 0) + (cr ? 1 : 0);
        if (n) { if (cl) share[l] = axleShare[a] / n; if (cr) share[r] = axleShare[a] / n; }
      } else {
        const k = cl && cr ? 0.5 : P.diff === 1 ? 0.4 : 0.08; // самоблок передаёт момент на колесо с опорой
        share[l] = axleShare[a] * (cl ? k : 0);
        share[r] = axleShare[a] * (cr ? k : 0);
      }
    }

    // сцепление: поверхность × шины × давление
    const T = P.tire;
    const pLow = (2.2 - this.tirePressure) / 1.4;
    let crrSum = 0;
    for (let i = 0; i < this.nW; i++) {
      let surf = 0, mu, crr;
      if (this.wheelContact[i]) {
        const cp = ctrl.wheelContactPoint(i);
        if (cp) {
          terrainSample(cp.x, cp.z, soil);
          surf = surfaceOf(soil);
          const go = ctrl.wheelGroundObject(i);
          if (go && !this.physics.isTerrain(go)) surf = 2;
          if (this.waterLevel !== undefined && cp.y < this.waterLevel - 0.05) surf = 7;
        }
      }
      this.wheelSurface[i] = surf;
      if (surf === 0) { mu = (0.92 + 0.42 * pLow) * T.sand; crr = (0.055 + 0.07 * (1 - pLow) * Math.min(1, 6 / (absV + 3)) + 0.02) * T.crr; }
      else if (surf === 1) { mu = (1.15 + 0.08 * pLow) * T.gravel; crr = 0.022 + 0.01 * pLow; }
      else if (surf === 3) { // грязь: вязнет, низкое давление и грязевая резина спасают
        mu = (0.55 + 0.35 * pLow) * T.mud; crr = (0.12 + 0.1 * (1 - pLow)) * (2 - T.mud) * Math.min(1.4, 5 / (absV + 2.5));
      } else if (surf === 4) { mu = (0.62 + 0.18 * pLow) * T.snow; crr = 0.05 + 0.04 * (1 - pLow); }
      else if (surf === 5) { mu = 1.2 * T.road; crr = 0.012; }
      else if (surf === 6) { mu = 0.95 * (T.gravel + T.mud) * 0.5; crr = 0.03; }
      else if (surf === 7) { mu = 0.5; crr = 0.25; }
      else if (surf === 8) { mu = 0.22 * T.snow; crr = 0.008; }
      else { mu = 1.05 * T.rock; crr = 0.015 + 0.01 * pLow; }
      if (drv.low) mu *= 1.05;
      if (surf === 8 && T.ice) mu *= T.ice;
      let side = 1.0 - pLow * 0.25;
      const cam = Math.abs(P.camber || 0);
      side *= 1 + 0.06 * Math.min(cam, 2.5) - 0.05 * Math.max(0, cam - 2.5);
      mu *= 1 - 0.015 * cam;
      if (!this.wheelPos[i].front) side *= 1 + Math.max(0, P.toe || 0) * 0.35;
      if (inp.handbrake && !this.wheelPos[i].front) { mu *= 0.55; side *= 0.45; }
      ctrl.setWheelFrictionSlip(i, mu);
      ctrl.setWheelSideFrictionStiffness(i, side);
      if (this.wheelContact[i]) crrSum += crr;

      let f = engineForce * share[i] * dir;
      // контроль тяги: держим силу на колесе чуть ниже предела сцепления — без срыва в буксование
      if (this.tcs && this.wheelContact[i]) {
        const lim = (ctrl.wheelSuspensionForce(i) || 0) * mu * 0.92;
        if (lim > 0 && Math.abs(f) > lim) f = Math.sign(f) * lim;
      }
      ctrl.setWheelEngineForce(i, f);
      const bias = P.brakeBias ?? 0.5;
      let b = brake * P.brake * (this.wheelPos[i].front ? bias : 1 - bias) * 2;
      if (inp.handbrake && !this.wheelPos[i].front) b = P.brake * 1.6;
      if (throttle < 0.02 && brake < 0.02 && !inp.handbrake) b = this.gear === 0 ? 0 : P.brake * 0.016;
      ctrl.setWheelBrake(i, f !== 0 && b < P.brake * 0.03 ? 0 : b);
      ctrl.setWheelSteering(i, this.wheelPos[i].front ? this.steer : 0);
    }

    body.resetForces(true);
    body.resetTorques(true);
    const drag = vel.clone().multiplyScalar(-P.drag * vel.length());
    const rr = fwd.clone().multiplyScalar(-Math.sign(speed) * Math.min(1, absV * 2) * (crrSum / this.nW) * P.mass * 9.81 * (contacts / this.nW));
    _r.copy(drag).add(rr);
    if (windVec) {
      const rel = windVec.clone().sub(vel);
      rel.y = 0;
      _r.addScaledVector(rel, rel.length() * 0.5 * 1.2 * 0.9 * 4.5 / 25 * (P.drag / 0.82));
    }
    if (this.waterLevel !== undefined) {
      const py = body.translation().y;
      const depth = this.waterLevel - (py - 0.5);
      if (depth > 0) { const k = Math.min(1.6, depth) * P.mass * 0.9; _r.addScaledVector(vel, -k); _r.y += Math.min(1.6, depth) * P.mass * 3.5; }
    }
    // прижимная сила антикрыльев и днища: растёт с квадратом скорости, даёт сцепление на 300+ км/ч
    body.addForce({ x: _r.x, y: _r.y, z: _r.z }, true);
    // прижим антикрыла и сплиттера: отдельно на переднюю и заднюю ось — меняет баланс в поворотах
    if (contacts > 0 && (P.dfFront || P.dfRear)) {
      const v2 = speed * speed;
      const t = body.translation();
      const zF = this.axleZ[0], zR = this.axleZ[this.axleZ.length - 1];
      for (const [k, z] of [[P.dfFront || 0, zF], [P.dfRear || 0, zR]]) {
        if (!k) continue;
        const f = k * v2;
        body.addForceAtPoint({ x: up.x * -f, y: up.y * -f, z: up.z * -f }, { x: t.x + fwd.x * z, y: t.y + fwd.y * z, z: t.z + fwd.z * z }, true);
      }
    }

    for (let a = 0; a < axles.length; a++) {
      const [l, r] = axles[a];
      if (!this.wheelContact[l] || !this.wheelContact[r]) continue;
      const sl = ctrl.wheelSuspensionLength(l) ?? 0, sr = ctrl.wheelSuspensionLength(r) ?? 0;
      const arK = a === 0 ? (P.arFront ?? P.antiRoll) : (P.arRear ?? P.antiRoll);
      const diff = (sl - sr) * arK;
      const hl = ctrl.wheelHardPoint(l), hr = ctrl.wheelHardPoint(r);
      if (hl && hr) {
        body.addForceAtPoint({ x: up.x * -diff, y: up.y * -diff, z: up.z * -diff }, hl, true);
        body.addForceAtPoint({ x: up.x * diff, y: up.y * diff, z: up.z * diff }, hr, true);
      }
    }
    if (contacts === 0) {
      const av = body.angvel();
      const rot = body.rotation();
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(_q.set(rot.x, rot.y, rot.z, rot.w));
      const k = P.mass / 1900;
      const pitch = (inp.throttle - inp.brake) * 2200 * k;
      body.addTorque({ x: right.x * pitch - av.x * 600 * k, y: -av.y * 300 * k, z: right.z * pitch - av.z * 600 * k }, true);
    }

    ctrl.updateVehicle(dt);

    for (let i = 0; i < this.nW; i++) {
      const si = ctrl.wheelSideImpulse(i) || 0;
      const load = (ctrl.wheelSuspensionForce(i) || 1) * dt;
      const engineSlip = share[i] > 0 ? Math.min(1, Math.abs(engineForce * share[i]) * dt / Math.max(1, load * (ctrl.wheelFrictionSlip(i) || 1))) : 0;
      const sideSlip = Math.min(1, Math.abs(si) / Math.max(1, load * 0.8));
      const slip = Math.max(engineSlip > 0.95 ? engineSlip : 0, sideSlip * 0.9, inp.handbrake && !this.wheelPos[i].front && absV > 3 ? 0.8 : 0, brake > 0.8 && absV > 8 ? 0.5 : 0);
      this.wheelSlip[i] += (slip - this.wheelSlip[i]) * Math.min(1, dt * 8);
      const extra = this.wheelContact[i] ? this.wheelSlip[i] * throttle * 25 * dir : (engineForce * share[i] > 0 ? throttle * 35 : 0);
      this.wheelSpin[i] += extra * dt;
    }
  }
}
