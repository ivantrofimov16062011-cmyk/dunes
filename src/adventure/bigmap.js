// Большая карта мира (Tab): рельеф, ориентиры, события с медалями, артефакты, выбор точки маршрута.
import { heightAt, LANDMARKS } from '../world/height.js';
import { TYPE_INFO } from './content.js';

const RANGE = 2600; // метров от центра до края

export class BigMap {
  constructor(adv) {
    this.adv = adv;
    this.root = document.createElement('div');
    this.root.className = 'bigMap hidden';
    this.root.innerHTML = '<canvas></canvas><div class="mapSide"><h2>Карта</h2><div class="legend"></div><p class="dim small">Нажми на значок — проложу маршрут.<br>Tab или Esc — закрыть.</p><div class="stats"></div></div><div class="mapTip"></div>';
    document.body.appendChild(this.root);
    this.cv = this.root.querySelector('canvas');
    this.ctx = this.cv.getContext('2d');
    this.tip = this.root.querySelector('.mapTip');
    this.terrain = null;
    this.job = { j: 0, S: 220 };
    this.view = { cx: 0, cz: 0, scale: 1 };
    this.cv.addEventListener('click', (e) => this.click(e));
    this.cv.addEventListener('mousemove', (e) => this.hover(e));
    this.cv.addEventListener('wheel', (e) => { this.view.scale = Math.max(0.6, Math.min(4, this.view.scale * (e.deltaY > 0 ? 0.9 : 1.1))); this.draw(); }, { passive: true });
    this.root.querySelector('.legend').innerHTML = Object.values(TYPE_INFO).map((t) => `<div><span>${t.icon}</span>${t.label}</div>`).join('') + '<div><span>🏺</span>Артефакт</div><div><span>⛺</span>Фестиваль и гараж</div>';
  }

  get open() { return !this.root.classList.contains('hidden'); }
  toggle(pos) { if (this.open) this.close(); else this.show(pos); }
  show(pos) { this.player = pos; this.view.cx = pos.x; this.view.cz = pos.z; this.root.classList.remove('hidden'); this.resize(); this.draw(); }
  close() { this.root.classList.add('hidden'); }

  // рельеф считается понемногу в фоне
  bake(rows = 6) {
    const { S } = this.job;
    if (!this.img) { this.cvT = document.createElement('canvas'); this.cvT.width = S; this.cvT.height = S; this.img = this.cvT.getContext('2d').createImageData(S, S); }
    if (this.job.j >= S) return true;
    const d = this.img.data;
    for (let r = 0; r < rows && this.job.j < S; r++, this.job.j++) {
      const j = this.job.j;
      for (let i = 0; i < S; i++) {
        const x = (i / S - 0.5) * 2 * RANGE, z = (j / S - 0.5) * 2 * RANGE;
        const h = heightAt(x, z), hx = heightAt(x + 20, z), hz = heightAt(x, z + 20);
        const shade = Math.max(0, Math.min(1, 0.6 + (hx - h) * 0.045 + (hz - h) * 0.02 + h * 0.003));
        const k = (j * S + i) * 4;
        const P = this.adv.palette || [[110, 230], [70, 155], [40, 90]];
        d[k] = P[0][0] + (P[0][1] - P[0][0]) * shade; d[k + 1] = P[1][0] + (P[1][1] - P[1][0]) * shade; d[k + 2] = P[2][0] + (P[2][1] - P[2][0]) * shade; d[k + 3] = 255;
      }
    }
    if (this.job.j >= S) { this.cvT.getContext('2d').putImageData(this.img, 0, 0); this.terrain = this.cvT; }
    return false;
  }

  resize() {
    const r = this.cv.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.cv.width = r.width * dpr; this.cv.height = r.height * dpr;
    this.dpr = dpr;
  }

  w2s(x, z) {
    const W = this.cv.width, H = this.cv.height;
    const k = Math.min(W, H) / (2 * RANGE) * this.view.scale;
    return [W / 2 + (x - this.view.cx) * k, H / 2 + (z - this.view.cz) * k, k];
  }

  items() {
    const a = this.adv, out = [];
    for (const e of a.events) out.push({ x: e.x, z: e.z, icon: TYPE_INFO[e.type].icon, label: e.name, e, medal: a.career.medal(e.id), done: e.type === 'expedition' && a.career.s.done[e.id] });
    for (const { a: art } of a.artifacts) out.push({ x: art.x, z: art.z, icon: '🏺', label: 'Артефакт', small: true });
    for (const l of LANDMARKS) if (!l.hidden) out.push({ x: l.x, z: l.z, icon: l.icon, label: l.name, landmark: true });
    out.push({ x: a.content.hub.x, z: a.content.hub.z, icon: '⛺', label: 'Фестиваль BARKHAN FEST · гараж' });
    return out;
  }

  draw() {
    if (!this.open) return;
    const c = this.ctx, W = this.cv.width, H = this.cv.height;
    c.fillStyle = '#2a1a0e'; c.fillRect(0, 0, W, H);
    if (this.terrain) {
      const [x0, y0, k] = this.w2s(-RANGE, -RANGE);
      c.imageSmoothingEnabled = true;
      c.drawImage(this.terrain, x0, y0, 2 * RANGE * k, 2 * RANGE * k);
    } else {
      c.fillStyle = '#ffd08a'; c.font = `${16 * this.dpr}px system-ui`; c.fillText('Рисую карту…', 30, 40);
    }
    // сетка 500 м
    c.strokeStyle = 'rgba(255,230,200,0.08)'; c.lineWidth = 1;
    for (let v = -RANGE; v <= RANGE; v += 500) {
      const [a, b] = this.w2s(v, -RANGE), [a2, b2] = this.w2s(v, RANGE);
      c.beginPath(); c.moveTo(a, b); c.lineTo(a2, b2); c.stroke();
      const [d, e] = this.w2s(-RANGE, v), [d2, e2] = this.w2s(RANGE, v);
      c.beginPath(); c.moveTo(d, e); c.lineTo(d2, e2); c.stroke();
    }
    // маршрут
    const wp = this.adv.waypoint;
    if (wp && this.player) {
      const [a, b] = this.w2s(this.player.x, this.player.z), [a2, b2] = this.w2s(wp.x, wp.z);
      c.strokeStyle = '#4fd8ff'; c.lineWidth = 3 * this.dpr; c.setLineDash([10 * this.dpr, 8 * this.dpr]);
      c.beginPath(); c.moveTo(a, b); c.lineTo(a2, b2); c.stroke(); c.setLineDash([]);
    }
    c.textAlign = 'center'; c.textBaseline = 'middle';
    for (const it of this.items()) {
      const [sx, sy] = this.w2s(it.x, it.z);
      if (sx < -20 || sy < -20 || sx > W + 20 || sy > H + 20) continue;
      const r = (it.small ? 9 : 14) * this.dpr;
      c.fillStyle = it.medal >= 0 ? ['#cd7f32', '#c0c8d0', '#ffd24a'][it.medal] : it.done ? '#7a7f86' : it.landmark ? 'rgba(0,0,0,0.35)' : 'rgba(20,12,6,0.75)';
      c.beginPath(); c.arc(sx, sy, r, 0, Math.PI * 2); c.fill();
      c.font = `${(it.small ? 11 : 16) * this.dpr}px system-ui`;
      c.fillText(it.icon, sx, sy + this.dpr);
    }
    if (this.player) {
      const [px, py] = this.w2s(this.player.x, this.player.z);
      c.save(); c.translate(px, py); c.rotate(this.player.heading || 0);
      c.fillStyle = '#ffb347'; c.strokeStyle = '#2a1a0a'; c.lineWidth = 2 * this.dpr;
      const s = this.dpr;
      c.beginPath(); c.moveTo(0, -14 * s); c.lineTo(10 * s, 11 * s); c.lineTo(0, 5 * s); c.lineTo(-10 * s, 11 * s); c.closePath(); c.fill(); c.stroke();
      c.restore();
    }
    const car = this.adv.career;
    const golds = Object.values(car.s.medals).filter((m) => m === 2).length;
    this.root.querySelector('.stats').innerHTML = `<p>Уровень <b>${car.level}</b> · ${Math.round(car.credits).toLocaleString('ru-RU')} ₵</p><p>Золотых медалей: <b>${golds}</b>/${this.adv.events.filter((e) => e.medals).length}</p><p>Экспедиций: <b>${Object.keys(car.s.done).length}</b>/${this.adv.events.filter((e) => e.type === 'expedition').length}</p><p>Артефактов: <b>${car.s.artifacts.length}</b>/30</p>`;
  }

  pick(ev) {
    const r = this.cv.getBoundingClientRect();
    const mx = (ev.clientX - r.left) * this.dpr, my = (ev.clientY - r.top) * this.dpr;
    let best = null, bd = 22 * this.dpr;
    for (const it of this.items()) {
      const [sx, sy] = this.w2s(it.x, it.z);
      const d = Math.hypot(sx - mx, sy - my);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }
  hover(ev) {
    const it = this.pick(ev);
    if (it) {
      this.tip.style.left = `${ev.clientX + 14}px`; this.tip.style.top = `${ev.clientY + 10}px`;
      this.tip.innerHTML = `${it.icon} ${it.label}${it.medal >= 0 ? ' · ' + ['🥉', '🥈', '🥇'][it.medal] : ''}`;
      this.tip.style.display = 'block';
    } else this.tip.style.display = 'none';
  }
  click(ev) {
    const it = this.pick(ev);
    if (it) { this.adv.setWaypoint({ x: it.x, z: it.z, label: it.label }); this.draw(); }
  }
}
