// Приключение: события, экспедиции, очки мастерства, артефакты, маршрут, награды.
import * as THREE from 'three';
import { heightAt, LANDMARKS } from '../world/height.js';
import { buildContent, TYPE_INFO } from './content.js';
import { beam, groundRing, gate, speedCamera, ramp, artifact, coneRing, festivalHub, strandedCar, blackBox, RouteLine } from './markers.js';

const MEDALS = ['🥉 Бронза', '🥈 Серебро', '🥇 Золото'];
const MEDAL_REWARD = { sprint: [3000, 5000, 8000], drift: [2500, 4500, 7000], speedtrap: [1200, 2200, 3500], jump: [1200, 2200, 3500] };
const MEDAL_XP = { sprint: [500, 900, 1400], drift: [450, 800, 1200], speedtrap: [250, 450, 700], jump: [250, 450, 700] };

const el = (tag, cls, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; };
const fmtTime = (t) => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`;
const fmtNum = (n) => Math.round(n).toLocaleString('ru-RU');

export class Adventure {
  constructor(o) {
    Object.assign(this, o); // scene, physics, career, hud, audio, teleport, openGarage, makeRace
    this.content = buildContent();
    this.events = this.content.events;
    this.active = null;
    this.waypoint = null;
    this.chain = { pts: 0, mult: 1, count: 0, timer: 0, items: new Map(), last: '' };
    this.wasDrifting = false; this.wasFast = false; this.wasAir = false;
    this.traps = {}; this.jumpState = null;
    this.buildWorld();
    this.buildDOM();
    this.route = new RouteLine(this.scene);
    this.career.on((type, d) => {
      if (type === 'levelup') this.banner(`⭐ Уровень ${d.level}!`, `Награда: ${fmtNum(d.bonus)} кредитов`);
      this.refreshCareer();
    });
    this.refreshCareer();
  }

  // ------------------------------------------------ мир
  buildWorld() {
    const sc = this.scene;
    this.hub = festivalHub(this.physics, this.content.hub, this.spawnYaw || 0);
    sc.add(this.hub);
    this.markers = [];
    for (const e of this.events) {
      const info = TYPE_INFO[e.type];
      const g = new THREE.Group();
      g.position.set(e.x, heightAt(e.x, e.z), e.z);
      if (e.type === 'speedtrap') {
        const cam = speedCamera();
        cam.position.set(Math.cos(e.yaw) * 9, 0, -Math.sin(e.yaw) * 9);
        cam.rotation.y = e.yaw + Math.PI / 2;
        g.add(cam);
        g.userData.flash = cam.userData.flash;
      } else if (e.type === 'jump') {
        const r = ramp(this.physics, e.x, e.z, e.yaw);
        this.scene.add(r.group);
        e.rampEnd = r.end;
      } else if (e.type === 'drift') {
        const cones = coneRing(e.r);
        g.add(cones);
      }
      if (e.type !== 'jump') {
        const b = beam(info.color, e.type === 'expedition' ? 180 : 140, e.type === 'speedtrap' ? 1.4 : 2.4);
        g.add(b); g.userData.beam = b;
        if (e.type !== 'speedtrap') { const ring = groundRing(info.color, 8); ring.position.y = 0.2; g.add(ring); g.userData.ring = ring; }
      } else {
        const b = beam(info.color, 110, 1.6);
        b.position.set(-Math.sin(e.yaw) * 16, 0, -Math.cos(e.yaw) * 16);
        g.add(b); g.userData.beam = b;
      }
      sc.add(g);
      this.markers.push({ e, g });
    }
    // артефакты
    this.artifacts = [];
    for (const a of this.content.artifacts) {
      if (this.career.hasArtifact(a.id)) continue;
      const g = artifact();
      g.position.set(a.x, heightAt(a.x, a.z), a.z);
      sc.add(g);
      this.artifacts.push({ a, g });
    }
    // турист и самописец (видны во время экспедиций)
    const t = this.content.tourist;
    this.tourist = strandedCar();
    this.tourist.position.set(t.x, heightAt(t.x, t.z) - 0.35, t.z);
    this.tourist.rotation.y = 0.7;
    this.tourist.visible = false;
    sc.add(this.tourist);
    const W = LANDMARKS.find((l) => l.id === 'wreck');
    this.blackbox = blackBox();
    this.blackbox.position.set(W.x + 70, heightAt(W.x + 70, W.z - 40), W.z - 40);
    this.blackbox.visible = false;
    sc.add(this.blackbox);
  }

  // ------------------------------------------------ интерфейс
  buildDOM() {
    const hud = document.getElementById('hud');
    this.ui = {};
    const c = this.ui.career = el('div', 'careerBox', hud);
    c.innerHTML = '<div class="lvl"><b id="cvLevel">1</b><span>УР</span></div><div class="xp"><i id="cvXp"></i></div><div class="cr" id="cvCredits">0</div>';
    this.ui.skill = el('div', 'skillBox', hud);
    this.ui.prompt = el('div', 'promptBox', hud);
    this.ui.event = el('div', 'eventBox', hud);
    this.ui.count = el('div', 'countBox', hud);
    this.ui.story = el('div', 'storyBox', hud);
    this.ui.banner = el('div', 'bannerBox', hud);
    this.ui.result = el('div', 'resultBox hidden', document.body);
    this.ui.gps = el('div', 'gpsBox', hud);
  }

  refreshCareer() {
    const c = this.career;
    document.getElementById('cvLevel').textContent = c.level;
    document.getElementById('cvXp').style.width = `${Math.min(100, (c.xpInLevel / c.xpNeed) * 100)}%`;
    document.getElementById('cvCredits').textContent = c.s.infinite ? '∞ ₵' : `${fmtNum(c.credits)} ₵`;
  }

  banner(title, sub = '', t = 3.2) {
    const b = this.ui.banner;
    b.innerHTML = `<b>${title}</b>${sub ? `<span>${sub}</span>` : ''}`;
    b.classList.add('show');
    this.bannerT = t;
  }

  story(text, who = '🧭') {
    this.ui.story.innerHTML = `<i>${who}</i><p>${text}</p>`;
    this.ui.story.classList.add('show');
    this.storyT = 9;
  }

  // ------------------------------------------------ события
  nearestStartable(pos, speed) {
    if (this.active || speed > 12) return null;
    let best = null, bd = 12;
    for (const { e } of this.markers) {
      if (e.type === 'speedtrap' || e.type === 'jump') continue;
      const d = Math.hypot(e.x - pos.x, e.z - pos.z);
      if (d < bd) { bd = d; best = e; }
    }
    const G = this.content.hub.garage;
    if (!best && Math.hypot(G.x - pos.x, G.z - pos.z) < 7) return { garage: true };
    return best;
  }

  startEvent(e) {
    const st = { ev: e, phase: 'countdown', t: 3.2, time: 0, gate: 0, score: 0, objs: [] };
    if (e.type === 'sprint') {
      this.teleport(e.x, e.z, e.yaw);
      e.gates.forEach((gp, i) => {
        const g = gate(18);
        g.position.set(gp.x, heightAt(gp.x, gp.z), gp.z);
        g.rotation.y = gp.yaw;
        g.visible = i < 3;
        this.scene.add(g);
        st.objs.push(g);
      });
      st.last = { x: e.x, z: e.z, yaw: e.yaw };
      if (this.makeRace) {
        this.race = this.makeRace(e, (this.raceSeed = (this.raceSeed || 0) + 1));
        st.race = this.race;
        this.playerProgress = 0;
      }
    } else if (e.type === 'drift') {
      this.teleport(e.x, e.z, e.yaw);
    } else if (e.type === 'expedition') {
      st.phase = 'run'; st.step = 0; st.t = 0;
      this.story(e.desc, '🧓');
      if (e.id === 'ex_tourist') this.tourist.visible = true;
      if (e.id === 'ex_blackbox') this.blackbox.visible = true;
      this.banner(`🧭 ${e.name}`, e.timeLimit ? `Лимит времени: ${Math.round(e.timeLimit / 60)} мин` : 'Экспедиция началась');
    }
    this.active = st;
    this.ui.prompt.classList.remove('show');
  }

  disposeRace() { if (this.race) { this.race.dispose(); this.race = null; } }

  cancelEvent(msg = 'Событие отменено') {
    if (!this.active) return;
    this.disposeRace();
    for (const o of this.active.objs) this.scene.remove(o);
    if (this.active.ev.type === 'expedition') { this.tourist.visible = false; this.blackbox.visible = false; }
    this.active = null;
    this.ui.event.classList.remove('show');
    this.ui.count.classList.remove('show');
    this.banner(msg);
  }

  finish(result) {
    const st = this.active;
    const e = st.ev;
    for (const o of st.objs) this.scene.remove(o);
    this.active = null;
    this.ui.event.classList.remove('show');
    if (this.race) {
      result.table = this.race.rivals.map((r) => ({ name: r.name, car: r.carName, time: r.finished, prog: this.race.progressOf(r.gate, r.curPos) }));
      this.disposeRace();
    }
    this.showResult(e, result);
  }

  medalFor(e, value) {
    const m = e.medals;
    if (e.type === 'sprint') return value <= m[2] ? 2 : value <= m[1] ? 1 : value <= m[0] ? 0 : -1;
    return value >= m[2] ? 2 : value >= m[1] ? 1 : value >= m[0] ? 0 : -1;
  }

  award(e, medal, value) {
    const higher = e.type !== 'sprint';
    const prev = this.career.medal(e.id);
    this.career.setResult(e.id, medal, value, higher);
    let credits = 400, xp = 120;
    if (medal > prev) {
      for (let m = prev + 1; m <= medal; m++) { credits += MEDAL_REWARD[e.type][m]; xp += MEDAL_XP[e.type][m]; }
    }
    this.career.addCredits(credits);
    this.career.addXP(xp);
    return { credits, xp, improved: medal > prev };
  }

  showResult(e, r) {
    const box = this.ui.result;
    let html = `<div class="resCard"><small>${TYPE_INFO[e.type].icon} ${TYPE_INFO[e.type].label}</small><h2>${e.name}</h2>`;
    if (r.fail) {
      html += `<div class="medal fail">✖</div><p>${r.fail}</p>`;
    } else {
      html += `<div class="medal">${r.medal >= 0 ? MEDALS[r.medal] : 'Без медали'}</div><p class="val">${r.text}</p>`;
      if (r.table) {
        const rows = [...r.table.map((x) => ({ ...x, me: false })), { name: 'Ты', car: '', time: r.place ? null : null, me: true, place: r.place }];
        const order = r.table.slice().sort((a, b) => (a.time ?? 1e9) - (b.time ?? 1e9) || b.prog - a.prog);
        order.splice(r.place - 1, 0, { name: 'Ты', me: true, time: null, myTime: r.text.split('· ')[1] });
        html += `<table class="raceTable">${order.map((x, i) => `<tr class="${x.me ? 'me' : ''}"><td>${i + 1}</td><td>${x.name}${x.car ? `<small> · ${x.car}</small>` : ''}</td><td>${x.me ? x.myTime : x.time !== null && x.time !== undefined ? fmtTime(x.time) : '—'}</td></tr>`).join('')}</table>`;
        void rows;
      } else if (e.medals) {
        const fmt = (v) => e.type === 'sprint' ? fmtTime(v) : e.type === 'speedtrap' ? `${v} км/ч` : e.type === 'jump' ? `${v} м` : fmtNum(v);
        html += `<div class="tiers"><span>🥉 ${fmt(e.medals[0])}</span><span>🥈 ${fmt(e.medals[1])}</span><span>🥇 ${fmt(e.medals[2])}</span></div>`;
      }
      html += `<div class="rew">+${fmtNum(r.credits)} ₵ &nbsp; +${fmtNum(r.xp)} опыта</div>`;
    }
    html += `<div class="btns">${e.type === 'sprint' || e.type === 'drift' ? '<button id="resRetry">Ещё раз (R)</button>' : ''}<button id="resOk" class="big">Дальше (Enter)</button></div></div>`;
    box.innerHTML = html;
    box.classList.remove('hidden');
    this.resultOpen = e;
    const close = () => { box.classList.add('hidden'); this.resultOpen = null; };
    box.querySelector('#resOk').onclick = close;
    const retry = box.querySelector('#resRetry');
    if (retry) retry.onclick = () => { close(); this.startEvent(e); };
  }

  // ------------------------------------------------ клавиши
  key(code) {
    if (this.resultOpen) {
      if (code === 'Enter' || code === 'Escape') { this.ui.result.classList.add('hidden'); const e = this.resultOpen; this.resultOpen = null; return true; }
      if (code === 'KeyR' && (this.resultOpen.type === 'sprint' || this.resultOpen.type === 'drift')) { const e = this.resultOpen; this.ui.result.classList.add('hidden'); this.resultOpen = null; this.startEvent(e); return true; }
      return true;
    }
    if (code === 'Enter' && this.prompted) {
      if (this.prompted.garage) { this.openGarage(); return true; }
      this.startEvent(this.prompted); return true;
    }
    if (code === 'Backspace' && this.active) { this.cancelEvent(); return true; }
    if (code === 'KeyR' && this.active && this.active.ev.type === 'sprint' && this.active.phase === 'run') {
      const l = this.active.last;
      this.teleport(l.x, l.z, l.yaw);
      return true;
    }
    return false;
  }

  get inputLocked() { return !!(this.active && this.active.phase === 'countdown') || !!this.resultOpen; }

  setWaypoint(w) { this.waypoint = w; if (w) this.banner(`📍 Маршрут: ${w.label}`, '', 2); }

  // ------------------------------------------------ очки мастерства
  addSkill(name, pts, newInstance) {
    const c = this.chain;
    if (newInstance) { c.count++; c.mult = Math.min(5, 1 + Math.floor(c.count / 2) * 0.5); }
    c.pts += pts;
    c.items.set(name, (c.items.get(name) || 0) + pts);
    c.timer = 3;
    c.last = name;
  }

  bankChain(lost) {
    const c = this.chain;
    if (c.pts > 50) {
      if (lost) this.banner('💥 Цепочка потеряна', `${fmtNum(c.pts * c.mult)} очков сгорело`, 2);
      else {
        const total = c.pts * c.mult;
        this.career.s.skillTotal += total;
        this.career.addXP(total * 0.12);
        this.career.addCredits(total * 0.18);
      }
    }
    this.chain = { pts: 0, mult: 1, count: 0, timer: 0, items: new Map(), last: '' };
  }

  // ------------------------------------------------ кадр
  update(dt, s) {
    // s: { pos, fwd, vel, speedKmh, contacts, airTime, impact, slipDeg, stopped }
    const t = this.t = (this.t || 0) + dt;
    const pos = s.pos;
    // анимация маркеров (только ближние)
    for (const { e, g } of this.markers) {
      const d = Math.hypot(e.x - pos.x, e.z - pos.z);
      g.visible = d < 2600;
      if (g.userData.beam) g.userData.beam.material.uniforms.uAlpha.value = this.active ? 0.25 : Math.min(1, d / 60 + 0.2);
      if (g.userData.ring) g.userData.ring.material.opacity = 0.5 + 0.35 * Math.sin(t * 3);
      const medal = this.career.medal(e.id);
      if (g.userData.beam && medal >= 0) g.userData.beam.material.uniforms.uColor.value.set([0xcd7f32, 0xc0c8d0, 0xffd24a][medal]);
      if (e.type === 'expedition' && this.career.s.done[e.id] && g.userData.beam) g.userData.beam.material.uniforms.uColor.value.set(0x9aa0a6);
    }
    if (this.hub.userData.garageRing) this.hub.userData.garageRing.material.opacity = 0.4 + 0.3 * Math.sin(t * 2.5);
    for (let i = this.artifacts.length - 1; i >= 0; i--) {
      const { a, g } = this.artifacts[i];
      const d = Math.hypot(a.x - pos.x, a.z - pos.z);
      g.visible = d < 900;
      if (!g.visible) continue;
      g.userData.core.rotation.y += dt * 1.5;
      g.userData.ring.rotation.x = t;
      g.userData.core.position.y = 1.6 + Math.sin(t * 2 + i) * 0.2;
      if (d < 6 && Math.abs(pos.y - g.position.y) < 6) {
        this.scene.remove(g);
        this.artifacts.splice(i, 1);
        this.career.addArtifact(a.id);
        this.career.addCredits(600); this.career.addXP(150);
        this.banner(`🏺 ${a.name}`, `Артефакт ${this.career.s.artifacts.length}/30 · +600 ₵`);
      }
    }
    if (this.tourist.visible) this.tourist.userData.hazard.material.emissiveIntensity = (t % 0.8) < 0.4 ? 8 : 0.2;
    if (this.blackbox.visible) this.blackbox.userData.light.material.emissiveIntensity = (t % 1) < 0.15 ? 12 : 0.5;

    this.updateSkills(dt, s);
    this.updateTraps(dt, s);
    this.updateJumps(dt, s);
    this.updateActive(dt, s);

    // подсказка «Enter — начать»
    const p = this.nearestStartable(pos, s.speedKmh);
    this.prompted = p;
    if (p && !this.resultOpen) {
      if (p.garage) this.ui.prompt.innerHTML = '<kbd>Enter</kbd> Гараж и тюнинг';
      else {
        const medal = this.career.medal(p.id);
        const done = p.type === 'expedition' && this.career.s.done[p.id];
        this.ui.prompt.innerHTML = `<small>${TYPE_INFO[p.type].icon} ${TYPE_INFO[p.type].label}${p.type === 'sprint' ? ' · 3 соперника' : ''}${medal >= 0 ? ' · ' + MEDALS[medal] : ''}${done ? ' · пройдено' : ''}</small><b>${p.name}</b><span>${p.desc && p.type !== 'expedition' ? p.desc : (p.type === 'expedition' ? `Награда: ${fmtNum(p.reward)} ₵` : '')}</span><div><kbd>Enter</kbd> Начать</div>`;
      }
      this.ui.prompt.classList.add('show');
    } else this.ui.prompt.classList.remove('show');

    // маршрут
    let target = this.waypoint;
    if (this.active) target = this.activeTarget();
    if (target && !this.active && Math.hypot(target.x - pos.x, target.z - pos.z) < 15) { this.waypoint = null; target = null; this.banner('📍 Вы на месте'); }
    this.routeTimer = (this.routeTimer || 0) - dt;
    if (this.routeTimer <= 0) { this.routeTimer = 0.25; this.route.update(pos, target); }
    if (target) {
      const d = Math.hypot(target.x - pos.x, target.z - pos.z);
      const ang = Math.atan2(target.x - pos.x, target.z - pos.z) - Math.atan2(s.fwd.x, s.fwd.z);
      this.ui.gps.innerHTML = `<i style="transform:rotate(${-ang}rad)">▲</i><span>${d > 1000 ? (d / 1000).toFixed(1) + ' км' : Math.round(d) + ' м'}</span>`;
      this.ui.gps.classList.add('show');
    } else this.ui.gps.classList.remove('show');

    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.ui.banner.classList.remove('show');
    if (this.storyT > 0 && (this.storyT -= dt) <= 0) this.ui.story.classList.remove('show');
  }

  activeTarget() {
    const st = this.active;
    if (!st) return null;
    const e = st.ev;
    if (e.type === 'sprint') { const g = e.gates[st.gate]; return g ? { x: g.x, z: g.z } : null; }
    if (e.type === 'expedition') { const p = e.steps[st.step]; return p ? { x: p.x, z: p.z } : null; }
    if (e.type === 'drift') return null;
    return null;
  }

  updateSkills(dt, s) {
    const c = this.chain;
    if (s.impact > 0.32 && s.speedKmh > 25) { this.bankChain(true); }
    const drifting = s.contacts >= 2 && s.speedKmh > 30 && s.slipDeg > 14 && s.slipDeg < 100;
    if (drifting) {
      const pts = s.slipDeg * (s.speedKmh / 3.6) * 0.35 * dt;
      this.addSkill('Дрифт', pts, !this.wasDrifting);
      if (this.active && this.active.ev.type === 'drift' && this.active.phase === 'run' && this.active.inZone) this.active.score += pts * this.chain.mult;
    }
    this.wasDrifting = drifting;
    if (s.contacts === 0 && s.airTime > 0.45) this.wasAir = Math.max(this.wasAir || 0, s.airTime);
    else if (this.wasAir && s.contacts >= 2) { this.addSkill('Полёт', this.wasAir * 260, true); this.wasAir = 0; }
    const fast = s.speedKmh > 140;
    if (fast) this.addSkill('Скорость', (s.speedKmh - 140) * 1.4 * dt + 4 * dt, !this.wasFast);
    this.wasFast = fast;
    if (c.pts > 0) {
      c.timer -= dt;
      if (c.timer <= 0) this.bankChain(false);
    }
    const ch = this.chain;
    if (ch.pts > 20) {
      const list = [...ch.items.entries()].slice(-3).map(([n, p]) => `<span>${n} <b>${fmtNum(p)}</b></span>`).join('');
      this.ui.skill.innerHTML = `<div class="mult">×${ch.mult.toFixed(1)}</div><div class="pts">${fmtNum(ch.pts * ch.mult)}</div><div class="items">${list}</div><div class="bar"><i style="width:${(ch.timer / 3) * 100}%"></i></div>`;
      this.ui.skill.classList.add('show');
    } else this.ui.skill.classList.remove('show');
  }

  updateTraps(dt, s) {
    for (const { e, g } of this.markers) {
      if (e.type !== 'speedtrap') continue;
      const cx = e.x, cz = e.z;
      const d = Math.hypot(cx - s.pos.x, cz - s.pos.z);
      const tr = this.traps[e.id] || (this.traps[e.id] = { min: 1e9, speed: 0 });
      if (d < 16) { if (d < tr.min) { tr.min = d; tr.speed = s.speedKmh; } }
      else if (tr.min < 16) {
        const v = Math.round(tr.speed);
        tr.min = 1e9;
        if (v < 40) continue;
        const medal = this.medalFor(e, v);
        const r = this.award(e, medal, v);
        g.userData.flash.material.emissiveIntensity = 30;
        setTimeout(() => { g.userData.flash.material.emissiveIntensity = 6; }, 200);
        this.banner(`📸 ${e.name}: ${v} км/ч`, `${medal >= 0 ? MEDALS[medal] : 'Без медали'} · +${fmtNum(r.credits)} ₵${r.improved ? ' · новый рекорд!' : ''}`);
      }
    }
  }

  updateJumps(dt, s) {
    const js = this.jumpState;
    if (!js) {
      for (const { e } of this.markers) {
        if (e.type !== 'jump' || !e.rampEnd) continue;
        const d = Math.hypot(e.rampEnd.x - s.pos.x, e.rampEnd.z - s.pos.z);
        if (d < 4.5 && s.contacts === 0 && s.speedKmh > 25) {
          const along = Math.sin(e.yaw) * s.fwd.x + Math.cos(e.yaw) * s.fwd.z;
          if (along > 0.6) this.jumpState = { e, x: e.rampEnd.x, z: e.rampEnd.z, t: 0 };
        }
      }
    } else {
      js.t += dt;
      if (s.contacts >= 2 && js.t > 0.25) {
        const dist = Math.round(Math.hypot(s.pos.x - js.x, s.pos.z - js.z));
        const e = js.e;
        this.jumpState = null;
        const medal = this.medalFor(e, dist);
        const r = this.award(e, medal, dist);
        this.banner(`🪂 ${e.name}: ${dist} м`, `${medal >= 0 ? MEDALS[medal] : 'Без медали'} · +${fmtNum(r.credits)} ₵${r.improved ? ' · новый рекорд!' : ''}`);
      } else if (js.t > 8) this.jumpState = null;
    }
  }

  updateActive(dt, s) {
    const st = this.active;
    if (!st) return;
    const e = st.ev, ui = this.ui;
    if (st.phase === 'countdown') {
      st.t -= dt;
      const n = Math.ceil(st.t);
      ui.count.textContent = n > 0 ? n : 'ВПЕРЁД!';
      ui.count.classList.add('show');
      if (st.t <= 0) { st.phase = 'run'; st.time = 0; if (this.race) this.race.running = true; setTimeout(() => ui.count.classList.remove('show'), 600); }
      return;
    }
    st.time += dt;
    if (e.type === 'sprint') {
      const g = e.gates[st.gate];
      if (Math.hypot(g.x - s.pos.x, g.z - s.pos.z) < 11) {
        st.objs[st.gate].visible = false;
        st.last = { x: g.x, z: g.z, yaw: g.yaw };
        st.gate++;
        for (let i = st.gate; i < Math.min(st.gate + 3, st.objs.length); i++) st.objs[i].visible = true;
        if (st.gate >= e.gates.length) {
          const time = st.time;
          if (this.race) {
            const place = this.race.ranking(st.gate, s.pos, time);
            const medal = [2, 1, 0, -1][place - 1] ?? -1;
            const r = this.award(e, medal, time);
            return this.finish({ medal, place, text: `${place}-е место · ${fmtTime(time)}`, ...r });
          }
          const medal = this.medalFor(e, time);
          const r = this.award(e, medal, time);
          return this.finish({ medal, text: `Время: ${fmtTime(time)}`, ...r });
        }
      }
      if (this.race) {
        this.playerProgress = this.race.progressOf(st.gate, s.pos);
        const place = this.race.ranking(st.gate, s.pos, null);
        ui.event.innerHTML = `<small>🏁 ${e.name}</small><b>Место ${place} / ${this.race.rivals.length + 1}</b><span>${fmtTime(st.time)} · ворота ${st.gate}/${e.gates.length}</span><em>R — к последним воротам · Backspace — выйти</em>`;
        ui.event.classList.add('show');
        return;
      }
      const next = e.medals.find((m) => st.time <= m);
      ui.event.innerHTML = `<small>🏁 ${e.name}</small><b>${fmtTime(st.time)}</b><span>Ворота ${st.gate}/${e.gates.length}${next ? ` · цель ${fmtTime(next)}` : ''}</span><em>R — к последним воротам · Backspace — выйти</em>`;
      ui.event.classList.add('show');
    } else if (e.type === 'drift') {
      const left = e.time - st.time;
      st.inZone = Math.hypot(e.x - s.pos.x, e.z - s.pos.z) < e.r;
      ui.event.innerHTML = `<small>🌀 ${e.name}</small><b>${fmtNum(st.score)}</b><span>${left.toFixed(1)} с${st.inZone ? '' : ' · ⚠ вернись в зону!'}</span><em>цели: ${e.medals.map(fmtNum).join(' / ')}</em>`;
      ui.event.classList.add('show');
      if (left <= 0) {
        const sc = Math.round(st.score);
        const medal = this.medalFor(e, sc);
        const r = this.award(e, medal, sc);
        return this.finish({ medal, text: `Очки дрифта: ${fmtNum(sc)}`, ...r });
      }
    } else if (e.type === 'expedition') {
      const step = e.steps[st.step];
      if (e.timeLimit && st.time > e.timeLimit) {
        this.tourist.visible = false; this.blackbox.visible = false;
        return this.finish({ fail: 'Время вышло. Попробуй ещё раз!' });
      }
      const d = Math.hypot(step.x - s.pos.x, step.z - s.pos.z);
      if (d < step.r && (!step.stop || s.speedKmh < 6)) {
        this.story(step.text, st.step === e.steps.length - 1 ? '🧓' : '🧭');
        if (step.stranded || e.id === 'ex_tourist') { if (st.step === 0) this.tourist.visible = false; }
        if (e.id === 'ex_blackbox' && st.step === 0) this.blackbox.visible = false;
        st.step++;
        if (st.step >= e.steps.length) {
          const first = this.career.completeExpedition(e.id);
          const credits = first ? e.reward : Math.round(e.reward * 0.3), xp = first ? e.xp : Math.round(e.xp * 0.3);
          this.career.addCredits(credits); this.career.addXP(xp);
          return this.finish({ medal: 2, text: first ? 'Экспедиция выполнена!' : 'Экспедиция пройдена снова', credits, xp });
        }
      } else if (d < step.r && step.stop) {
        ui.event.innerHTML = `<small>🧭 ${e.name}</small><b>Остановись</b><span>чтобы ${st.step === 0 && e.id === 'ex_water' ? 'набрать воды' : 'осмотреться'}</span>`;
      }
      if (!(d < step.r && step.stop)) {
        const left = e.timeLimit ? e.timeLimit - st.time : null;
        ui.event.innerHTML = `<small>🧭 ${e.name}</small><b>Шаг ${st.step + 1}/${e.steps.length}</b><span>${Math.round(d)} м до цели${left !== null ? ` · ⏱ ${fmtTime(Math.max(0, left))}` : ''}</span><em>Backspace — отказаться</em>`;
      }
      ui.event.classList.add('show');
    }
  }
}
