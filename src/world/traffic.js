// Городской трафик (Москва): машины едут по полосам маршрутов, держат дистанцию, тормозят перед игроком
// и друг перед другом. Это кинематические тела Rapier: игрок в них упирается, а при сильном ударе
// машина трафика становится обычным физическим телом и разлетается.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { heightAt } from './height.js';

const MODELS = ['hatch', 'raid', 'gt', 'trophy', 'hatch', 'gtv12', 'super', 'truck', 'hatch', 'raid'];
const SPAWN_MIN = 130, SPAWN_MAX = 380, DESPAWN = 460;
const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _v = new THREE.Vector3();

export class Traffic {
  // makeModel(carId) → { model: CarModel, spec }
  constructor({ scene, physics, routes, makeModel, avoid = [] }) {
    this.scene = scene;
    this.physics = physics;
    this.routes = routes;
    this.makeModel = makeModel;
    this.avoid = avoid; // точки, где машинам нельзя ездить (трамплины событий)
    this.cars = [];
    this.pool = new Map();
    this.target = 0;
    this.paused = false;
    this.nextId = 1;
    this.weights = routes.map((r) => r.total * r.offsets.length);
    this.wsum = this.weights.reduce((a, b) => a + b, 0);
  }

  setDensity(n) { this.target = n; }

  pickRoute() {
    let r = Math.random() * this.wsum;
    for (let i = 0; i < this.routes.length; i++) { r -= this.weights[i]; if (r <= 0) return this.routes[i]; }
    return this.routes[0];
  }

  // точка и направление на маршруте по расстоянию s
  sample(route, s, out) {
    const L = route.len, pts = route.pts, n = pts.length;
    if (route.closed) s = ((s % route.total) + route.total) % route.total;
    let i = 1;
    while (i < L.length - 1 && L[i] < s) i++;
    const a = pts[i - 1], b = pts[i % n];
    const seg = L[i] - L[i - 1] || 1, t = Math.max(0, Math.min(1, (s - L[i - 1]) / seg));
    const dx = (b[0] - a[0]) / seg, dz = (b[1] - a[1]) / seg;
    out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.dx = dx; out.dz = dz;
    return out;
  }

  getModel(id) {
    const list = this.pool.get(id) || [];
    const m = list.pop() || this.makeModel(id);
    m.model.root.visible = true;
    return m;
  }
  release(c) {
    c.model.root.visible = false;
    this.scene.remove(c.model.root);
    if (!this.pool.has(c.carId)) this.pool.set(c.carId, []);
    this.pool.get(c.carId).push({ model: c.model, spec: c.spec });
    if (c.body) this.physics.world.removeRigidBody(c.body);
  }

  spawn(player, near = false) {
    for (let tries = 0; tries < 24; tries++) {
      const route = this.pickRoute();
      const lane = Math.floor(Math.random() * route.offsets.length);
      const s = Math.random() * route.total;
      const p = this.sample(route, s, {});
      const off = route.offsets[lane];
      const x = p.x - p.dz * off, z = p.z + p.dx * off;
      const d = Math.hypot(x - player.x, z - player.z);
      if (d > SPAWN_MAX || d < (near ? 30 : SPAWN_MIN)) continue;
      if (this.cars.some((c) => Math.hypot(c.x - x, c.z - z) < 14)) continue;
      if (this.avoid.some((a) => Math.hypot(a.x - x, a.z - z) < 30)) continue;
      const carId = MODELS[Math.floor(Math.random() * MODELS.length)];
      const { model, spec } = this.getModel(carId);
      model.applyLook({ paint: Math.floor(Math.random() * 9), rim: Math.floor(Math.random() * 6) });
      this.scene.add(model.root);
      const h = spec.colliders[0].h, cp = spec.colliders[0].p;
      const y0 = heightAt(x, z) + spec.susp.rest + spec.wheelR + 0.02;
      const body = this.physics.world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y0, z));
      this.physics.world.createCollider(RAPIER.ColliderDesc.cuboid(h[0], h[1] + 0.15, h[2]).setTranslation(cp[0], cp[1] - 0.15, cp[2]).setMass(spec.mass * 0.8).setFriction(0.6), body);
      const v = route.speed * (0.8 + Math.random() * 0.3);
      this.cars.push({ id: this.nextId++, carId, spec, model, body, route, lane, s, lat: off, x, z, y: y0, v, vmax: v, wait: 0, crashed: 0, spin: 0 });
      return true;
    }
    return false;
  }

  // ближайшая машина трафика (для пересадки)
  nearest(pos, maxD = 7) {
    let best = null, bd = maxD;
    for (const c of this.cars) { if (c.crashed) continue; const d = Math.hypot(c.x - pos.x, c.z - pos.z); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  remove(c) { this.release(c); this.cars.splice(this.cars.indexOf(c), 1); }
  clear() { for (const c of this.cars) this.release(c); this.cars.length = 0; }

  update(dt, player, playerVel) {
    if (this.paused) { if (this.cars.length) this.clear(); return; }
    // удаление дальних и разбитых
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const c = this.cars[i];
      const d = Math.hypot(c.x - player.x, c.z - player.z);
      if (d > DESPAWN || (c.crashed && c.crashed > 12) || (!c.route.closed && c.s > c.route.total - 2)) { this.release(c); this.cars.splice(i, 1); }
    }
    // по одной новой машине за кадр, пока не набрали нужное число
    if (this.cars.length < this.target) this.spawn(player, this.cars.length < this.target * 0.5 && !this.warm);
    if (this.cars.length >= this.target * 0.9) this.warm = true;
    while (this.cars.length > this.target) this.remove(this.cars[this.cars.length - 1]);

    const P = {};
    for (const c of this.cars) {
      if (c.crashed) {
        c.crashed += dt;
        const t = c.body.translation(), r = c.body.rotation();
        c.x = t.x; c.z = t.z;
        c.model.root.position.set(t.x, t.y, t.z);
        c.model.root.quaternion.set(r.x, r.y, r.z, r.w);
        continue;
      }
      this.sample(c.route, c.s, P);
      // кто впереди: машины трафика и игрок
      let gap = 1e9;
      const fx = P.dx, fz = P.dz;
      for (const o of this.cars) {
        if (o === c) continue;
        const rx = o.x - c.x, rz = o.z - c.z;
        const ahead = rx * fx + rz * fz, side = Math.abs(-rx * fz + rz * fx);
        if (ahead > 0 && ahead < 45 && side < 2.4) gap = Math.min(gap, ahead);
        // на перекрёстке уступает тот, у кого id больше (чтобы не застряли оба)
        else if (ahead > 2 && ahead < 14 && side < 9 && c.id > o.id && !o.crashed) gap = Math.min(gap, ahead + 4);
      }
      {
        const rx = player.x - c.x, rz = player.z - c.z;
        const ahead = rx * fx + rz * fz, side = Math.abs(-rx * fz + rz * fx);
        if (ahead > -1 && ahead < 50 && side < 2.8) gap = Math.min(gap, ahead);
      }
      const want = gap < 9 ? 0 : gap < 45 ? Math.min(c.vmax, (gap - 9) * 0.6) : c.vmax;
      c.v += Math.max(-9 * dt, Math.min(2.5 * dt, want - c.v));
      if (c.v < 0.3 && gap < 12) c.wait += dt; else c.wait = Math.max(0, c.wait - dt);
      // долго стоим за препятствием — перестраиваемся в соседнюю полосу
      if (c.wait > 4 && c.route.offsets.length > 1) { c.lane = (c.lane + 1) % c.route.offsets.length; c.wait = 0; }
      const lane = c.route.offsets[c.lane];
      c.lat += Math.max(-2 * dt, Math.min(2 * dt, lane - c.lat));
      c.s += c.v * dt;
      this.sample(c.route, c.s, P);
      const x = P.x - P.dz * c.lat, z = P.z + P.dx * c.lat;
      const yaw = Math.atan2(P.dx, P.dz);
      const hf = heightAt(x + P.dx * 1.5, z + P.dz * 1.5), hb = heightAt(x - P.dx * 1.5, z - P.dz * 1.5);
      const pitch = Math.atan2(hf - hb, 3);
      const y = (hf + hb) / 2 + c.spec.susp.rest + c.spec.wheelR + 0.02;
      _q.setFromEuler(_e.set(-pitch, yaw, 0, 'YXZ'));
      c.body.setNextKinematicTranslation({ x, y, z });
      c.body.setNextKinematicRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w });
      c.vx = (x - c.x) / Math.max(dt, 1e-3); c.vz = (z - c.z) / Math.max(dt, 1e-3);
      c.x = x; c.z = z; c.y = y; c.yaw = yaw;
      c.model.root.position.set(x, y, z);
      c.model.root.quaternion.copy(_q);
      // колёса крутятся
      c.spin += c.v * dt / c.spec.wheelR;
      for (const w of c.model.wheels) w.spin.rotation.x = c.spin * w.side;
      // сильный удар игрока — машина «оживает» и летит по физике
      const pd = Math.hypot(player.x - x, player.z - z);
      if (pd < 5 && playerVel) {
        const rel = Math.hypot(playerVel.x - c.vx, playerVel.z - c.vz);
        if (rel > 9) {
          c.crashed = 0.001;
          c.body.setBodyType(RAPIER.RigidBodyType.Dynamic, true);
          c.body.setLinvel({ x: c.vx, y: 0, z: c.vz }, true);
        }
      }
    }
  }
}
