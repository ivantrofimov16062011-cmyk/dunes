// Интерфейс: спидометр, тахометр, режимы, компас, мини-карта, подсказки, уведомления.
import { LANDMARKS, heightAt } from '../world/height.js';

const $ = (id) => document.getElementById(id);

export class Hud {
  constructor(palette) {
    this.pal = palette || [[120, 230], [80, 160], [45, 95]];
    this.el = $('hud');
    this.speed = $('spd'); this.gear = $('gear'); this.rpmArc = $('rpmArc');
    this.tach = $('tach');
    this.chips = $('chips');
    this.compass = $('compassStrip');
    this.mini = $('minimap');
    this.mctx = this.mini.getContext('2d');
    this.toastEl = $('toast');
    this.info = $('info');
    this.nitroBar = $('nitroBar');
    this.fpsEl = $('fps');
    this.mapImg = null;
    this.mapCenter = { x: 1e9, z: 1e9 };
    this.mapTimer = 0;
    this.toastTimer = 0;
    this.buildCompass();
    this.discovered = new Set();
    this.frames = 0; this.fpsT = 0; this.showFps = false;
  }

  buildCompass() {
    const dirs = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];
    let html = '';
    for (let rep = 0; rep < 3; rep++) for (let i = 0; i < 72; i++) {
      const deg = i * 5;
      const major = deg % 45 === 0;
      html += `<span class="${major ? 'maj' : deg % 15 === 0 ? 'mid' : ''}">${major ? dirs[deg / 45] : deg % 15 === 0 ? '·' : ''}</span>`;
    }
    this.compass.innerHTML = html;
  }

  toast(text, long = false) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('show');
    this.toastTimer = long ? 4 : 1.8;
  }

  renderMap(cx, cz, rows = 96) {
    // рельеф для мини-карты (отмывка по высоте) — по нескольку строк за кадр
    const S = 96, R = 900;
    if (!this.mapJob || this.mapJob.cx !== cx || this.mapJob.cz !== cz) this.mapJob = { cx, cz, j: 0, img: this.mctx.createImageData(S, S) };
    const job = this.mapJob, img = job.img;
    const jEnd = Math.min(S, job.j + rows);
    for (let j = job.j; j < jEnd; j++) for (let i = 0; i < S; i++) {
      const x = cx + (i / S - 0.5) * 2 * R, z = cz + (j / S - 0.5) * 2 * R;
      const h = heightAt(x, z), hx = heightAt(x + 12, z);
      const shade = Math.max(0, Math.min(1, 0.55 + (hx - h) * 0.06 + h * 0.004));
      const k = (j * S + i) * 4;
      const P = this.pal;
      img.data[k] = P[0][0] + (P[0][1] - P[0][0]) * shade; img.data[k + 1] = P[1][0] + (P[1][1] - P[1][0]) * shade; img.data[k + 2] = P[2][0] + (P[2][1] - P[2][0]) * shade; img.data[k + 3] = 255;
    }
    job.j = jEnd;
    if (job.j < S) return false;
    this.mapJob = null;
    const c = document.createElement('canvas'); c.width = S; c.height = S;
    c.getContext('2d').putImageData(img, 0, 0);
    this.mapImg = c; this.mapCenter = { x: cx, z: cz }; this.mapR = R;
    return true;
  }

  drawMinimap(px, pz, heading) {
    const ctx = this.mctx, W = this.mini.width;
    if (!this.mapImg) this.renderMap(px, pz);
    else if (this.mapJob) this.renderMap(this.mapJob.cx, this.mapJob.cz, 8);
    else if (Math.hypot(px - this.mapCenter.x, pz - this.mapCenter.z) > 250) this.renderMap(Math.round(px), Math.round(pz), 8);
    const view = 450; // метров от центра до края
    ctx.save();
    ctx.clearRect(0, 0, W, W);
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); ctx.clip();
    const R = this.mapR, sc = W / (2 * view);
    const ox = (this.mapCenter.x - R - px) * sc + W / 2, oz = (this.mapCenter.z - R - pz) * sc + W / 2;
    ctx.imageSmoothingEnabled = true;
    // карта: север (−z) вверх, восток (+x) вправо
    ctx.drawImage(this.mapImg, ox, oz, 2 * R * sc, 2 * R * sc);
    ctx.restore();
    ctx.save();
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); ctx.clip();
    ctx.font = '16px system-ui';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const l of LANDMARKS) {
      if (l.hidden) continue;
      let dx = (l.x - px) * sc, dz = (l.z - pz) * sc;
      const d = Math.hypot(dx, dz), maxD = W / 2 - 14;
      const edge = d > maxD;
      if (edge) { dx *= maxD / d; dz *= maxD / d; }
      ctx.globalAlpha = edge ? 0.75 : 1;
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.beginPath(); ctx.arc(W / 2 + dx, W / 2 + dz, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillText(l.icon, W / 2 + dx, W / 2 + dz + 1);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    // стрелка игрока
    ctx.save();
    ctx.translate(W / 2, W / 2);
    ctx.rotate(heading);
    ctx.fillStyle = '#ffb347'; ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(7, 8); ctx.lineTo(0, 4); ctx.lineTo(-7, 8); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = 'rgba(255,240,220,0.85)'; ctx.font = 'bold 12px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('С', W / 2, 12);
  }

  update(dt, s) {
    this.speed.textContent = Math.round(Math.abs(s.speed) * 3.6);
    this.gear.textContent = s.gear === -1 ? 'R' : s.gear === 0 ? 'N' : s.gear;
    const rpmF = Math.min(1, s.rpm / 7000);
    this.rpmArc.style.strokeDashoffset = String(283 - 283 * 0.75 * rpmF);
    this.tach.classList.toggle('red', s.rpm > 5800);
    this.nitroBar.style.width = `${s.nitro * 100}%`;
    this.nitroBar.classList.toggle('on', s.nitroActive);
    const chip = (on, text, cls = '') => `<span class="chip ${on ? 'on' : ''} ${cls}">${text}</span>`;
    this.chips.innerHTML =
      chip(true, s.driveMode) + chip(s.turbo, 'TURBO') + chip(s.diffLock, 'БЛОК') + chip(s.tcs, 'TCS') +
      chip(s.lights > 0, s.lights === 2 ? 'ДАЛЬН' : 'ФАРЫ') + chip(s.lightBar, 'ЛЮСТРА') +
      chip(s.wipers, 'ДВОРН') + chip(s.winch, 'ЛЕБЁДКА') + chip(s.cruise !== null, s.cruise !== null ? `КРУИЗ ${Math.round(s.cruise * 3.6)}` : 'КРУИЗ') +
      chip(s.hazard, 'АВАР', 'amber') +
      `<span class="chip on wide">ШИНЫ ${s.pressure.toFixed(1)} бар</span><span class="chip on wide">ПОДВ ${s.susp}</span>`;
    const deg = ((s.heading * 180) / Math.PI + 360) % 360;
    this.compass.style.transform = `translateX(${-(deg / 5) * 22 - 72 * 22 + 139}px)`;
    this.info.innerHTML = `<b>${s.time}</b> · ${s.weather} · ${s.station}<br><span class="dim">${s.camera} · ${s.surface}</span>`;
    this.mapTimer -= dt;
    if (this.mapTimer <= 0) { this.mapTimer = 0.1; this.drawMinimap(s.x, s.z, s.heading); }
    if (this.toastTimer > 0) { this.toastTimer -= dt; if (this.toastTimer <= 0) this.toastEl.classList.remove('show'); }
    // открытия ориентиров
    for (const l of LANDMARKS) {
      if (l.hidden || this.discovered.has(l.id)) continue;
      if (Math.hypot(l.x - s.x, l.z - s.z) < l.r) {
        this.discovered.add(l.id);
        this.toast(`${l.icon} Открыто: ${l.name}  (${this.discovered.size}/${LANDMARKS.length - 1})`, true);
      }
    }
    this.frames++; this.fpsT += dt;
    if (this.fpsT > 0.5) { this.fpsEl.textContent = `${Math.round(this.frames / this.fpsT)} FPS · ${s.res || ''}`; this.frames = 0; this.fpsT = 0; }
    this.fpsEl.style.display = this.showFps ? 'block' : 'none';
  }
}
