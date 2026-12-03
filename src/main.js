// БАРХАН — открытый мир пустыни. Точка входа и главный цикл.
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Atmosphere, atmo } from './world/atmosphere.js';
import { Terrain } from './world/terrain.js';
import { PhysicsWorld } from './world/physicsWorld.js';
import { Traffic } from './world/traffic.js';
import { WORLD_MODULES } from './world/height.js';
import TerrainWorker from './world/terrainWorker.js?worker&inline';
import { Props } from './world/props.js';
import { Landmarks } from './world/landmarks.js';
import { heightAt, terrainSample, oasisWater, LANDMARKS, setWorld, surfaceOf, spawnPoint } from './world/height.js';
import { WORLDS, worldMeta, SURFACE_NAMES } from './worlds/meta.js';
import { waterMaterial } from './world/landmarks.js';
import { Vehicle, SUSP_LEVELS } from './car/vehicle.js';
import { CarModel, PAINTS, FINISHES, loadCarModels } from './car/carModel.js';
import { CARS, RIMS, TUNING, SLIDERS, DRIVE, DEFAULT_TUNE, buildParams, computeStats, tuneFor } from './car/cars.js';
import { Career } from './adventure/career.js';
import { Adventure } from './adventure/adventure.js';
import { BigMap } from './adventure/bigmap.js';
import { PRICES } from './adventure/content.js';
import { RivalRace } from './adventure/rivals.js';
import { DustSystem, StormSystem } from './fx/particles.js';
import { TireTracks } from './fx/tracks.js';
import { Post } from './fx/post.js';
import { Input } from './ui/input.js';
import { CameraRig, CAMERA_MODES } from './ui/cameraRig.js';
import { AudioEngine, STATIONS } from './ui/audio.js';
import { Hud } from './ui/hud.js';
import { Winch } from './car/winch.js';
import { loadTerrainTextures } from './world/terrainTextures.js';

const QUALITY = {
  low: { label: 'Низкая', texSize: 512, pixelRatio: 1, shadowSize: 1024, terrainRadius: 5, propRadius: 1, msaa: 0, bloom: false, dust: 1500, storm: 5000, clouds: 30, viewDist: 1200, headShadow: false },
  medium: { label: 'Средняя', pixelRatio: 1.25, shadowSize: 2048, terrainRadius: 6, propRadius: 2, msaa: 2, ao: true, aoHalf: true, bloom: true, dust: 3000, storm: 9000, clouds: 45, viewDist: 1500, headShadow: false },
  high: { label: 'Высокая', pixelRatio: 1.5, shadowSize: 2048, terrainRadius: 8, propRadius: 2, msaa: 4, ao: true, aoHalf: true, bloom: true, dust: 4500, storm: 14000, clouds: 60, viewDist: 2000, headShadow: true },
  ultra: { label: 'Ультра', pixelRatio: 2, shadowSize: 4096, terrainRadius: 10, propRadius: 3, msaa: 4, ao: true, bloom: true, dust: 6000, storm: 20000, clouds: 80, viewDist: 2500, headShadow: true },
};

const store = {
  get(k, d) { try { const v = localStorage.getItem('barkhan.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('barkhan.' + k, JSON.stringify(v)); } catch { /* приватный режим */ } },
};

const urlArgs = new URLSearchParams(location.search);
const qualityKey = urlArgs.get('q') || store.get('quality', 'high');
const WORLD = urlArgs.get('world') || store.get('world', 'desert');
setWorld(WORLD);
const WM = worldMeta(WORLD);
const Q = QUALITY[qualityKey] || QUALITY.high;
const RESOLUTIONS = [['auto', 'Авто'], [480, '480p'], [720, '720p'], [1080, '1080p'], [1440, '2K'], [2160, '4K']];
const FPS_LIMITS = [[30, '30'], [60, '60'], [120, '120'], [0, 'Макс']];
const settings = { res: store.get('res', 'auto'), fps: store.get('fps', 60), showFps: store.get('showFps', false) };
let carId = store.get('car', 'raid');
if (!CARS.find((c) => c.id === carId)) carId = 'raid';
const specOf = (id) => CARS.find((c) => c.id === id);
const lookOf = (id) => store.get('look.' + id, null) || { paint: specOf(id).paint, rim: 0 };
const tuneOf = (id) => tuneFor(specOf(id), store.get('tune.' + id, null));
const career = new Career();
if (!career.ownsCar(carId)) carId = 'raid';
if (urlArgs.has('car')) carId = urlArgs.get('car'); // для проверки
const stockIdx = (spec, key) => (key === 'tires' ? spec.tires : DEFAULT_TUNE[key]);

const $ = (id) => document.getElementById(id);
const setLoad = (f, text) => { $('loadBar').style.width = `${Math.round(f * 100)}%`; if (text) $('loadText').textContent = text; };

async function boot() {
  setLoad(0.05, 'Запускаю физику…');
  await RAPIER.init();

  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, Q.pixelRatio));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  $('app').appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, Q.viewDist * 1.6);

  setLoad(0.1, `${WM.icon} ${WM.name}: небо и погода…`);
  const atmos = new Atmosphere(renderer, scene, Q, WM.atmo);
  // по умолчанию всегда день (можно включить смену дня и ночи в настройках)
  atmos.alwaysDay = store.get('alwaysDay', true) && !urlArgs.has('time');
  if (atmos.alwaysDay && (atmos.time < 8 || atmos.time > 16.5)) atmos.time = 13.5;
  if (urlArgs.has('time')) atmos.time = +urlArgs.get('time');
  if (urlArgs.has('storm')) { atmos.setStorm(true); atmos.storm = 1; }
  setLoad(0.1, `${WM.icon} ${WM.name}: фото-текстуры земли…`);
  const groundTex = await loadTerrainTextures(WORLD, renderer, Q, (f) => setLoad(0.1 + f * 0.02, `${WM.icon} ${WM.name}: фото-текстуры земли…`));
  const terrain = new Terrain(scene, Q, groundTex);
  const physics = new PhysicsWorld(new TerrainWorker());

  const SP = spawnPoint();
  const spawn = { x: urlArgs.has('x') ? +urlArgs.get('x') : SP.x, z: urlArgs.has('z') ? +urlArgs.get('z') : SP.z };
  spawn.yaw = urlArgs.has('yaw') ? +urlArgs.get('yaw') : SP.yaw ?? Math.atan2(LANDMARKS[1].x - spawn.x, LANDMARKS[1].z - spawn.z);
  physics.waterLevel = WM.water === null ? undefined : WM.water;
  physics.update({ x: spawn.x, y: 0, z: spawn.z });
  setLoad(0.12, 'Загружаю машины…');
  await loadCarModels(CARS.map((c) => c.model), (f) => setLoad(0.12 + f * 0.03, 'Загружаю машины…'));
  setLoad(0.15, 'Строю ориентиры…');
  const landmarks = new Landmarks(scene, physics);
  const props = new Props(scene, Q, WORLD, groundTex);
  await props.loadImpostors(renderer);
  if (WM.water !== null) {
    const wm = waterMaterial(); wm.opacity = 0.82; wm.color.set(WORLD === 'taiga' ? 0x1d3a40 : WORLD === 'jungle' ? 0x2a4a38 : 0x2a3a44);
    var waterPlane = new THREE.Mesh(new THREE.CircleGeometry(3200, 64), wm);
    waterPlane.rotation.x = -Math.PI / 2; waterPlane.position.y = WM.water; waterPlane.receiveShadow = true; waterPlane.renderOrder = 1;
    scene.add(waterPlane);
  }

  let params = buildParams(specOf(carId), tuneOf(carId));
  let vehicle = new Vehicle(physics, spawn, params);
  let car = new CarModel(params, lookOf(carId));
  const winch = new Winch(scene);
  car.setShadowedHeadlights(Q.headShadow);
  scene.add(car.root);

  const dust = new DustSystem(scene, Q.dust, { color: 0xc8996a, opacity: 0.42 });
  const flames = new DustSystem(scene, 600, { color: 0xff7a2a, opacity: 1, additive: true });
  const storm = new StormSystem(scene, Q.storm, Q.clouds);
  storm.setKind(WM.storm);
  const tracks = new TireTracks(scene);
  tracks.mesh.material.color.set(WM.tracks);
  const post = new Post(renderer, scene, camera, Q);
  post.setSize(innerWidth, innerHeight);
  function applyResolution() {
    const pr = settings.res === 'auto' ? Math.min(window.devicePixelRatio || 1, Q.pixelRatio) : settings.res / innerHeight;
    renderer.setPixelRatio(Math.max(0.2, Math.min(4, pr)));
    renderer.setSize(innerWidth, innerHeight);
    post.setSize(innerWidth, innerHeight);
  }
  applyResolution();
  const resText = () => { const v = renderer.getDrawingBufferSize(new THREE.Vector2()); return `${v.x}×${v.y}`; };
  const input = new Input();
  const rig = new CameraRig(camera);
  rig.setCar(params);
  const audio = new AudioEngine();
  audio.volume = store.get('volume', 0.8);
  audio.mix = { engine: store.get('mixEngine', 1), sfx: store.get('mixSfx', 1), music: store.get('mixMusic', 1) };
  audio.profile = specOf(carId).model;
  audio.mods = { exhaust: params.exhaustLvl, induction: params.induction };
  const hud = new Hud(WM.map);

  // начальная загрузка мира
  const focus = new THREE.Vector3(spawn.x, heightAt(spawn.x, spawn.z), spawn.z);
  terrain.update(focus);
  const total = Math.max(1, terrain.pendingCount);
  await new Promise((resolve) => {
    const tick = () => {
      props.update(focus);
      const left = terrain.queue.length + terrain.inflight.size;
      setLoad(0.2 + 0.75 * (1 - left / total), `Генерирую барханы… ${total - left}/${total}`);
      if (left === 0) resolve(); else setTimeout(tick, 30);
    };
    tick();
  });
  for (let i = 0; i < 12; i++) props.update(focus);
  // прогрев шейдеров
  atmos.update(0, focus);
  rig.update(0.016, focus, new THREE.Quaternion(), new THREE.Vector3(), input, 0);
  renderer.compile(scene, camera);
  setLoad(1, 'Готово');

  // ---------- меню ----------
  const state = {
    garage: false,
    running: false, paused: false, lights: 0, lightBar: false, wipers: false, hazard: false, horn: false,
    station: 1, sand: 0, dirt: store.get('dirt', 0.15),
  };
  // ---------- настройки ----------
  function seg(el, items, current, onPick) {
    el.innerHTML = '';
    for (const [val, label] of items) {
      const btn = document.createElement('button');
      btn.innerHTML = label;
      btn.className = val === current ? 'on' : '';
      btn.onclick = () => onPick(val);
      el.appendChild(btn);
    }
  }
  function fillSettings() {
    seg($('setQuality'), Object.entries(QUALITY).map(([k, v]) => [k, v.label]), qualityKey, (k) => {
      store.set('quality', k); const u = new URL(location.href); u.searchParams.delete('q'); location.href = u.toString();
    });
    seg($('setRes'), RESOLUTIONS, settings.res, (v) => { settings.res = v; store.set('res', v); applyResolution(); fillSettings(); });
    seg($('setFps'), FPS_LIMITS, settings.fps, (v) => { settings.fps = v; store.set('fps', v); fillSettings(); });
    seg($('setDay'), [[true, '☀️ Всегда день'], [false, 'День и ночь']], atmos.alwaysDay, (v) => {
      atmos.alwaysDay = v; store.set('alwaysDay', v);
      if (v && (atmos.time < 8 || atmos.time > 16.5)) atmos.time = 13.5;
      fillSettings(); hud.toast(v ? '☀️ Всегда день' : '🌙 Смена дня и ночи');
    });
    if (WORLD === 'moscow') seg($('setTraffic'), TRAFFIC_LEVELS.map(([, n], i) => [i, n]), store.get('traffic', 2), (v) => { setTraffic(v); fillSettings(); });
    else $('setTraffic').closest('.row').classList.add('hidden');
    seg($('setInfinite'), [[true, '∞ Вкл'], [false, 'Выкл']], career.s.infinite, (v) => { career.setInfinite(v); fillSettings(); hud.toast(v ? '∞ Бесконечные кредиты включены' : 'Обычные кредиты'); });
    seg($('setShowFps'), [[true, 'Вкл'], [false, 'Выкл']], settings.showFps, (v) => { settings.showFps = v; hud.showFps = v; store.set('showFps', v); fillSettings(); });
    $('resInfo').textContent = `Сейчас: ${resText()} · окно ${innerWidth}×${innerHeight} · качество «${Q.label}»`;
  }
  hud.showFps = settings.showFps;
  $('vol').value = audio.volume;
  $('vol').oninput = (e) => { audio.volume = +e.target.value; if (audio.master) audio.master.gain.value = audio.volume; store.set('volume', audio.volume); };
  for (const [id, key, mixKey] of [['volEngine', 'mixEngine', 'engine'], ['volSfx', 'mixSfx', 'sfx'], ['volMusic', 'mixMusic', 'music']]) {
    $(id).value = audio.mix[mixKey];
    $(id).oninput = (e) => { audio.setMix({ [mixKey]: +e.target.value }); store.set(key, +e.target.value); };
  }
  const openSettings = () => { fillSettings(); $('settings').classList.remove('hidden'); };
  function openWorlds() {
    const el = $('worldCards'); el.innerHTML = '';
    for (const w of WORLDS) {
      const b = document.createElement('button');
      b.className = 'worldCard' + (w.id === WORLD ? ' on' : '');
      b.innerHTML = `<i>${w.icon}</i><b>${w.name}</b><span>${w.desc}</span>${w.id === WORLD ? '<span>📍 ты здесь</span>' : ''}`;
      b.onclick = () => {
        if (w.id === WORLD) { $('worlds').classList.add('hidden'); return; }
        store.set('world', w.id);
        const u = new URL(location.href); u.searchParams.delete('world'); u.searchParams.delete('x'); u.searchParams.delete('z'); location.href = u.toString();
      };
      el.appendChild(b);
    }
    $('worlds').classList.remove('hidden');
  }
  $('menuWorlds').onclick = openWorlds;
  $('pauseWorlds').onclick = openWorlds;
  $('worldsClose').onclick = () => $('worlds').classList.add('hidden');
  $('menuSettings').onclick = openSettings;
  $('pauseSettings').onclick = openSettings;
  $('settingsClose').onclick = () => $('settings').classList.add('hidden');

  function teleport(x, z, yaw) {
    winch.release();
    const y = heightAt(x, z) + params.susp.rest + params.wheelR + 0.5;
    vehicle.body.setTranslation({ x, y, z }, true);
    vehicle.body.setRotation({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) }, true);
    vehicle.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
    vehicle.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    physics.update({ x, y, z });
    for (let i = 0; i < 8; i++) tracks.add(i, null, null, 0, false);
    snap(); prevPos.copy(curPos); prevQ.copy(curQ);
  }

  // ---------- смена машины ----------
  function spawnCar(id) {
    const p = vehicle.body.translation();
    const f = vehicle.forward(new THREE.Vector3());
    const yaw = Math.atan2(f.x, f.z);
    winch.release();
    vehicle.dispose();
    scene.remove(car.root);
    car.dispose();
    carId = id;
    if (career.ownsCar(id)) store.set('car', id);
    params = buildParams(specOf(id), tuneOf(id));
    vehicle = new Vehicle(physics, { x: p.x, z: p.z, yaw, y: heightAt(p.x, p.z) + params.susp.rest + params.wheelR + 0.35 }, params);
    car = new CarModel(params, lookOf(id));
    car.setShadowedHeadlights(Q.headShadow);
    scene.add(car.root);
    rig.setCar(params);
    audio.setEngine(specOf(id).model, { exhaust: params.exhaustLvl, induction: params.induction });
    for (let i = 0; i < 8; i++) tracks.add(i, null, null, 0, false);
    snap(); prevPos.copy(curPos); prevQ.copy(curQ);
    lastSusp = new Array(8).fill(0);
    window.__game.vehicle = vehicle; window.__game.car = car;
    $('menuCar').textContent = `Машина: ${specOf(id).name}`;
  }

  // ---------- гараж ----------
  const STAT_NAMES = [['speed', 'Скорость'], ['accel', 'Разгон'], ['offroad', 'Проходимость'], ['handling', 'Управление']];
  const TABS = [['engine', 'Мотор'], ['trans', 'Трансмиссия'], ['chassis', 'Шасси'], ['aero', 'Аэро'], ['look', 'Вид'], ['setups', 'Сетапы']];
  let garageTab = store.get('garageTab', 'engine');
  const setTune = (patch) => { store.set('tune.' + carId, { ...tuneOf(carId), ...patch }); spawnCar(carId); fillGarage(); };
  const setLook = (patch) => { const l = { ...lookOf(carId), ...patch }; store.set('look.' + carId, l); car.applyLook(l); fillGarage(); };
  const money = (n) => n.toLocaleString('ru-RU');
  function fillGarage() {
    const spec = specOf(carId), tune = tuneOf(carId), look = lookOf(carId);
    $('carName').textContent = spec.name;
    $('carKind').textContent = `${spec.kind} · ${CARS.indexOf(spec) + 1}/${CARS.length}`;
    $('carDesc').textContent = spec.desc;
    const p = buildParams(spec, tune), p0 = buildParams(spec, {});
    const st = computeStats(p), base = computeStats(p0);
    $('stats').innerHTML = STAT_NAMES.map(([k, n]) => {
      const v = Math.max(0, Math.min(10, st[k])), b = Math.max(0, Math.min(10, base[k]));
      const lo = Math.min(v, b), hi = Math.max(v, b);
      return `<span>${n}</span><div class="statBar"><i class="${v >= b ? 'gain' : 'loss'}" style="width:${hi * 10}%"></i><i class="base" style="width:${lo * 10}%"></i></div>`;
    }).join('');
    // цифры с разницей от стока: зелёное — лучше, красное — хуже
    const d = (val, ref, txt, better = 1, eps = 0.5) => {
      const diff = val - ref;
      const cls = Math.abs(diff) < eps ? '' : (diff * better > 0 ? 'delta-up' : 'delta-down');
      return `<span class="${cls}">${txt}</span>`;
    };
    $('specLine').innerHTML = [
      d(st.hp, base.hp, `${Math.round(st.hp)} л.с.`),
      d(p.engine.peak, p0.engine.peak, `${Math.round(p.engine.peak)} Н·м`),
      d(p.mass, p0.mass, `${Math.round(p.mass)} кг`, -1, 2),
      d(st.top, base.top, `до ~${Math.round(st.top / 5) * 5} км/ч`, 1, 2),
      d(st.t100, base.t100, `0–100 ≈ ${st.t100.toFixed(1)} с`, -1, 0.05),
      d(st.dfKg, base.dfKg, `прижим ${Math.round(st.dfKg)} кг`, 1, 2),
      `<span>${spec.drive.join('/')} · ${p.gears.length} пер.</span>`,
    ].join('');
    const owned = career.ownsCar(carId);
    $('garageMoney').textContent = `Баланс: ${career.s.infinite ? '∞' : money(Math.round(career.credits))} ₵ · уровень ${career.level}`;
    const price = PRICES.cars[carId];
    $('garageGo').textContent = owned ? 'Поехали' : career.s.infinite ? 'Взять бесплатно' : `Купить за ${money(price)} ₵`;
    // вкладки
    const tabs = $('tuneTabs'); tabs.innerHTML = '';
    for (const [id, name] of TABS) {
      const b = document.createElement('button');
      b.textContent = name; b.className = id === garageTab ? 'on' : '';
      b.onclick = () => { garageTab = id; store.set('garageTab', id); fillGarage(); };
      tabs.appendChild(b);
    }
    const rows = $('tuneRows'); rows.innerHTML = '';
    if (!owned && garageTab !== 'look') { rows.innerHTML = '<p class="dim small">Купи машину, чтобы ставить на неё тюнинг.</p>'; return; }
    if (garageTab === 'look') return fillLook(rows, spec, look);
    if (garageTab === 'setups') return fillSetups(rows, spec);
    for (const t of TUNING.filter((x) => x.group === garageTab)) {
      const box = document.createElement('div'); box.className = 'part';
      box.innerHTML = `<div class="head"><b>${t.name}</b><span class="hint">${t.hint || ''}</span></div>`;
      const sg = document.createElement('div'); sg.className = 'seg'; box.appendChild(sg);
      rows.appendChild(box);
      const stock = stockIdx(spec, t.key);
      seg(sg, t.options.map((o, i) => {
        const have = career.ownsPart(carId, t.key, i, stock);
        const pr = (PRICES.parts[t.key] || [])[i] || 0;
        return [i, have || pr === 0 || career.s.infinite ? o : `${o}<small>${money(pr)} ₵</small>`];
      }), tune[t.key], (v) => {
        const pr = (PRICES.parts[t.key] || [])[v] || 0;
        if (!career.ownsPart(carId, t.key, v, stock) && pr > 0) {
          if (!career.buyPart(carId, t.key, v, pr)) { hud.toast(`Не хватает ${money(Math.round(pr - career.credits))} ₵`); return; }
          hud.toast(`Установлено: ${t.name} — ${t.options[v]}`);
        }
        setTune({ [t.key]: v });
      });
    }
    for (const sl of SLIDERS.filter((x) => x.group === garageTab)) {
      if (sl.awd && !spec.drive.some((m) => m === 'AWD' || m === '4H')) continue;
      if (sl.key === 'wingAngle' && !tune.wing) continue;
      const def = sl.def ?? (sl.awd ? DRIVE[spec.drive.find((m) => m === 'AWD' || m === '4H')].front : 0);
      const val = tune[sl.key] ?? def;
      const box = document.createElement('div'); box.className = 'slider';
      box.innerHTML = `<b>${sl.name}</b><span class="val">${sl.fmt(val)}</span><input type="range" min="${sl.min}" max="${sl.max}" step="${sl.step}" value="${val}"><div class="ends"><span>← ${sl.left}</span><span>${sl.right} →</span></div>`;
      const inp = box.querySelector('input'), out = box.querySelector('.val');
      inp.oninput = () => { out.textContent = sl.fmt(+inp.value); };
      inp.onchange = () => setTune({ [sl.key]: +inp.value });
      inp.ondblclick = () => setTune({ [sl.key]: sl.def });
      rows.appendChild(box);
    }
    if (garageTab === 'aero') {
      const n = document.createElement('p'); n.className = 'dim small';
      n.textContent = 'Прижим жмёт машину к дороге на скорости: больше сцепление в поворотах, но меньше максималка. Двойной щелчок по ползунку — вернуть как было.';
      rows.appendChild(n);
    }
  }

  const NEON = [{ name: 'Нет', color: 0x222222 }, { name: 'Синий', color: 0x2a7bff }, { name: 'Красный', color: 0xff2a3a }, { name: 'Зелёный', color: 0x2aff7a }, { name: 'Фиолетовый', color: 0xb040ff }, { name: 'Оранжевый', color: 0xff8a1a }, { name: 'Белый', color: 0xf0f4ff }];
  const HEADS = ['Тёплый', 'Белый', 'Ксенон', 'Жёлтый'];
  function fillLook(rows, spec, look) {
    const add = (label, el, hint = '') => {
      const box = document.createElement('div'); box.className = 'part';
      box.innerHTML = `<div class="head"><b>${label}</b><span class="hint">${hint}</span></div>`;
      box.appendChild(el); rows.appendChild(box); return box;
    };
    const sw = (list, cur, pick) => { const el = document.createElement('div'); el.className = 'swatches'; swatches(el, list, cur, pick); return el; };
    const sg = (opts, cur, pick) => { const el = document.createElement('div'); el.className = 'seg'; seg(el, opts.map((o, i) => [i, o]), cur, pick); return el; };
    add('Цвет кузова', sw(PAINTS, look.paintHex != null ? -1 : look.paint ?? spec.paint, (i) => setLook({ paint: i, paintHex: null })));
    const pick = document.createElement('div'); pick.className = 'pick';
    const ci = document.createElement('input'); ci.type = 'color';
    ci.value = '#' + (look.paintHex ?? PAINTS[(look.paint ?? spec.paint) % PAINTS.length].color).toString(16).padStart(6, '0');
    ci.onchange = () => setLook({ paintHex: parseInt(ci.value.slice(1), 16) });
    pick.append(ci, Object.assign(document.createElement('span'), { className: 'hint', textContent: 'любой свой цвет' }));
    add('Свой цвет', pick);
    add('Покрытие', sg(FINISHES.map((f) => f.name), look.finish ?? 0, (v) => setLook({ finish: v })));
    add('Полосы', sg(['Нет', 'Две', 'Одна широкая', 'По борту'], look.stripes ?? 0, (v) => setLook({ stripes: v })));
    if (look.stripes) add('Цвет полос', sw(PAINTS, look.stripeColor ?? 1, (i) => setLook({ stripeColor: i })));
    add('Диски', sw(RIMS, look.rim ?? 0, (i) => setLook({ rim: i })));
    const num = document.createElement('div'); num.className = 'pick';
    const ni = document.createElement('input'); ni.type = 'text'; ni.maxLength = 3; ni.value = look.number ?? spec.number;
    ni.onchange = () => setLook({ number: ni.value.replace(/[^0-9A-Za-zА-Яа-я]/g, '').slice(0, 3) || spec.number });
    num.append(ni, Object.assign(document.createElement('span'), { className: 'hint', textContent: 'до 3 знаков, Enter — применить' }));
    add('Номер на борту', num);
    add('Тонировка', sg(['Нет', 'Лёгкая', 'Тёмная'], look.tint ?? 0, (v) => setLook({ tint: v })));
    add('Фары', sg(HEADS, look.head ?? 0, (v) => setLook({ head: v })));
    add('Неон снизу', sw(NEON, look.neon ?? 0, (i) => setLook({ neon: i })), 'видно в темноте');
  }

  function fillSetups(rows, spec) {
    const slots = store.get('setups.' + carId, [null, null, null]);
    const p = document.createElement('p'); p.className = 'dim small';
    p.textContent = 'Сохрани настройку под задачу (например «Москва» и «Пустыня») и переключайся в одно касание. Сохраняется тюнинг и внешний вид.';
    rows.appendChild(p);
    const grid = document.createElement('div'); grid.className = 'setups'; rows.appendChild(grid);
    slots.forEach((slot, i) => {
      const name = Object.assign(document.createElement('span'), { className: 'slotName', textContent: slot ? `${i + 1}. ${slot.name}` : `${i + 1}. пусто` });
      const save = Object.assign(document.createElement('button'), { textContent: 'Сохранить' });
      const load = Object.assign(document.createElement('button'), { textContent: 'Загрузить', disabled: !slot });
      save.onclick = () => {
        const nm = (prompt('Название сетапа', slot?.name || ['Город', 'Пустыня', 'Грязь'][i]) || '').slice(0, 20);
        if (!nm) return;
        slots[i] = { name: nm, tune: tuneOf(carId), look: lookOf(carId) };
        store.set('setups.' + carId, slots); hud.toast(`Сетап «${nm}» сохранён`); fillGarage();
      };
      load.onclick = () => {
        store.set('tune.' + carId, slot.tune); store.set('look.' + carId, slot.look);
        spawnCar(carId); fillGarage(); hud.toast(`Сетап «${slot.name}» загружен`);
      };
      grid.append(name, save, load);
    });
  }
  function swatches(el, list, current, onPick) {
    el.innerHTML = '';
    list.forEach((c, i) => {
      const b = document.createElement('button');
      b.title = c.name; b.style.background = '#' + c.color.toString(16).padStart(6, '0');
      b.className = i === current ? 'on' : '';
      b.onclick = () => onPick(i);
      el.appendChild(b);
    });
  }
  const cycleCar = (d) => { const i = CARS.findIndex((c) => c.id === carId); spawnCar(CARS[(i + d + CARS.length) % CARS.length].id); fillGarage(); };
  $('carPrev').onclick = () => cycleCar(-1);
  $('carNext').onclick = () => cycleCar(1);
  $('tuneReset').onclick = () => {
    if (garageTab === 'look') { store.set('look.' + carId, null); spawnCar(carId); fillGarage(); return; }
    if (garageTab === 'setups') return;
    const t = { ...tuneOf(carId) };
    for (const x of TUNING) if (x.group === garageTab) t[x.key] = stockIdx(specOf(carId), x.key);
    for (const x of SLIDERS) if (x.group === garageTab) t[x.key] = x.def;
    store.set('tune.' + carId, t); spawnCar(carId); fillGarage();
  };
  const openGarage = () => {
    state.garage = true; rig.garage = true;
    $('menu').classList.add('hidden'); $('pause').classList.add('hidden'); $('hud').classList.add('hidden');
    state.paused = false;
    if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
    fillGarage();
    $('garage').classList.remove('hidden');
  };
  $('menuGarage').onclick = openGarage;
  $('pauseGarage').onclick = openGarage;
  $('garageGo').onclick = () => {
    if (!career.ownsCar(carId)) {
      const price = PRICES.cars[carId];
      if (career.buyCar(carId, price)) { hud.toast(`🎉 ${specOf(carId).name} теперь твой!`); fillGarage(); }
      else hud.toast(`Не хватает ${(price - career.credits).toLocaleString('ru-RU')} ₵ — выигрывай события!`);
      return;
    }
    $('garage').classList.add('hidden');
    state.garage = false; rig.garage = false;
    if (!state.running) start(); else $('hud').classList.remove('hidden');
  };
  $('menuCar').textContent = `Машина: ${specOf(carId).name}`;
  const makeRace = (ev, seed) => new RivalRace({
    scene, physics, ev, seed, playerCarId: carId,
    makeModel: (p, look) => { const m = new CarModel(p, look); return m; },
  });
  const adventure = new Adventure({ scene, physics, career, hud, audio, spawnYaw: spawn.yaw, makeRace, palette: WM.map, teleport: (x, z, yaw) => teleport(x, z, yaw), openGarage: () => openGarage() });
  const bigMap = new BigMap(adventure);
  // трафик в Москве: машины по полосам; плотность меняется в настройках или клавишей N
  const TRAFFIC_LEVELS = [[0, 'Нет'], [14, 'Мало'], [28, 'Средне'], [46, 'Много']];
  let traffic = null;
  if (WORLD === 'moscow') {
    traffic = new Traffic({
      scene, physics, routes: WORLD_MODULES.moscow.trafficRoutes(),
      makeModel: (id) => { const spec = buildParams(specOf(id), {}); return { model: new CarModel(spec, {}, { lite: true }), spec }; },
      avoid: adventure.events.filter((e) => e.type === 'jump'),
    });
    traffic.setDensity(TRAFFIC_LEVELS[store.get('traffic', 2)][0]);
  }
  const setTraffic = (lvl) => {
    store.set('traffic', lvl);
    if (traffic) traffic.setDensity(TRAFFIC_LEVELS[lvl][0]);
  };
  $('pauseMap').onclick = () => { setPause(false); bigMap.show({ x: renderPos.x, z: renderPos.z, heading: 0 }); };
  $('loading').classList.add('hidden');
  $('menu').classList.remove('hidden');
  const start = () => {
    $('menu').classList.add('hidden');
    $('hud').classList.remove('hidden');
    audio.start();
    if (audio.master) audio.master.gain.value = audio.volume;
    audio.setStation(state.station);
    state.running = true;
    if (!store.get('helpSeen', false)) { $('help').classList.remove('hidden'); store.set('helpSeen', true); }
    hud.toast(`${WM.icon} ${WM.name}! F1 — управление`, true);
    setTimeout(() => {
      if (!career.s.seenIntro) { career.s.seenIntro = true; career.save(); adventure.story('Добро пожаловать на фестиваль BARKHAN FEST! Световые столбы — это события: подъедь, остановись и жми Enter. Tab — карта. За медали, трюки и находки дают опыт и кредиты — на них покупаются машины и тюнинг в палатке-гараже.', '🎪'); }
    }, 2500);
  };
  $('playBtn').onclick = start;
  $('helpClose').onclick = () => $('help').classList.add('hidden');
  $('menuHelp').onclick = () => $('help').classList.remove('hidden');
  $('helpBtn').onclick = () => $('help').classList.remove('hidden');
  const setPause = (p) => {
    state.paused = p;
    $('pause').classList.toggle('hidden', !p);
    if (audio.ctx) p ? audio.ctx.suspend() : audio.ctx.resume();
  };
  $('resumeBtn').onclick = () => setPause(false);
  if (urlArgs.has('autostart')) start();
  if (urlArgs.has('garage')) openGarage();
  if (urlArgs.has('cam')) rig.mode = +urlArgs.get('cam');
  if (urlArgs.has('cine')) rig.cine = +urlArgs.get('cine');
  if (urlArgs.has('lights')) state.lights = +urlArgs.get('lights');

  addEventListener('resize', () => {
    applyResolution();
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });

  // ---------- цикл ----------
  const STEP = 1 / 60;
  let acc = 0, last = performance.now();
  const prevPos = new THREE.Vector3(), curPos = new THREE.Vector3();
  const prevQ = new THREE.Quaternion(), curQ = new THREE.Quaternion();
  const snap = () => {
    const p = vehicle.body.translation(), r = vehicle.body.rotation();
    curPos.set(p.x, p.y, p.z); curQ.set(r.x, r.y, r.z, r.w);
  };
  snap(); prevPos.copy(curPos); prevQ.copy(curQ);
  const wind = new THREE.Vector3();
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  const soil = { gravel: 0, rock: 0 };
  let lastSusp = new Array(8).fill(0);
  let prevVelAdv = null;
  let t = 0;
  const water = oasisWater();
  const renderPos = new THREE.Vector3(), renderQ = new THREE.Quaternion();

  function handleKeys() {
    const pad = input.pad;
    if (bigMap.open) {
      if (input.hit('Tab', 'Escape', 'KeyM')) bigMap.close();
      return;
    }
    if (state.running && !state.paused && !state.garage) {
      for (const code of ['Enter', 'Backspace', 'KeyR', 'Escape']) if (input.hit(code) && adventure.key(code)) input.pressed.delete(code);
      if (input.hit('Tab')) { const f = vehicle.forward(new THREE.Vector3()); bigMap.show({ x: renderPos.x, z: renderPos.z, heading: Math.atan2(f.x, -f.z) }); return; }
    }
    if (input.hit('Escape') || (pad && pad.pause)) {
      if (!$('worlds').classList.contains('hidden')) $('worlds').classList.add('hidden');
      else if (!$('settings').classList.contains('hidden')) $('settings').classList.add('hidden');
      else if (state.garage) { if (!career.ownsCar(carId)) spawnCar(career.s.cars.includes(store.get('car', 'raid')) ? store.get('car', 'raid') : 'raid'); $('garageGo').click(); }
      else if (state.running) setPause(!state.paused);
    }
    if (input.hit('F1', 'Slash')) $('help').classList.toggle('hidden');
    if (state.paused || state.garage) return;
    if (input.hit('KeyC') || (pad && pad.camera)) { rig.next(); hud.toast(`Камера: ${CAMERA_MODES[rig.mode]}`); }
    if (input.hit('KeyL') || (pad && pad.lights)) { state.lights = (state.lights + 1) % 3; hud.toast(['Фары выключены', 'Ближний свет', 'Дальний свет'][state.lights]); }
    if (input.hit('KeyJ')) { state.lightBar = !state.lightBar; hud.toast(state.lightBar ? 'Люстра включена' : 'Люстра выключена'); }
    if (input.hit('KeyV')) { state.wipers = !state.wipers; hud.toast(state.wipers ? 'Дворники включены' : 'Дворники выключены'); }
    if (input.hit('KeyE')) { state.hazard = !state.hazard; }
    if (input.hit('KeyF') || (pad && pad.mode)) {
      if (params.drive.length < 2) hud.toast(`У этой машины только ${params.drive[0]}`);
      else hud.toast(`Привод: ${vehicle.nextDrive().label}`);
    }
    if (input.hit('KeyG') || (pad && pad.diff)) { vehicle.diffLock = !vehicle.diffLock; hud.toast(vehicle.diffLock ? 'Дифференциал заблокирован' : 'Дифференциал разблокирован'); }
    if (input.hit('KeyX')) { vehicle.tcs = !vehicle.tcs; hud.toast(vehicle.tcs ? 'Контроль тяги включён' : 'Контроль тяги выключен'); }
    if (input.hit('Digit1')) { vehicle.setTirePressure(vehicle.tirePressure - 0.2); hud.toast(`Давление в шинах: ${vehicle.tirePressure.toFixed(1)} бар`); }
    if (input.hit('Digit2')) { vehicle.setTirePressure(vehicle.tirePressure + 0.2); hud.toast(`Давление в шинах: ${vehicle.tirePressure.toFixed(1)} бар`); }
    if (input.hit('Digit3')) { vehicle.setSuspLevel(vehicle.suspLevel - 1); hud.toast(`Подвеска: ${SUSP_LEVELS[vehicle.suspLevel].name}`); }
    if (input.hit('Digit4')) { vehicle.setSuspLevel(vehicle.suspLevel + 1); hud.toast(`Подвеска: ${SUSP_LEVELS[vehicle.suspLevel].name}`); }
    if (input.hit('KeyK')) {
      if (vehicle.cruise === null && vehicle.speed > 3) { vehicle.cruise = vehicle.speed; hud.toast(`Круиз: ${Math.round(vehicle.speed * 3.6)} км/ч`); }
      else { vehicle.cruise = null; hud.toast('Круиз выключен'); }
    }
    if (input.hit('KeyM')) { state.station = (state.station + 1) % STATIONS.length; audio.setStation(state.station); hud.toast(`📻 ${STATIONS[state.station]}`); }
    if (input.hit('KeyN') && traffic) {
      const lvl = (store.get('traffic', 2) + 1) % TRAFFIC_LEVELS.length;
      setTraffic(lvl); hud.toast(`🚗 Трафик: ${TRAFFIC_LEVELS[lvl][1]}`);
    }
    if (input.hit('KeyU') && traffic) {
      const c = traffic.nearest(curPos, 9);
      if (!c) hud.toast('Рядом нет машины трафика — подъедь ближе');
      else if (Math.abs(vehicle.speed) > 4) hud.toast('Остановись, чтобы пересесть');
      else {
        const id = c.carId;
        traffic.remove(c);
        teleport(c.x, c.z, c.yaw ?? 0);
        spawnCar(id);
        hud.toast(`🔑 Пересел в ${specOf(id).name}`);
      }
    }
    if (input.hit('KeyQ')) {
      const r = winch.toggle(vehicle, physics);
      hud.toast(r === null ? 'Лебёдка: рядом нет дерева или столба (до 30 м)' : r ? '🪝 Трос зацеплен — тяну!' : 'Лебёдка отцеплена');
    }
    if (input.hit('KeyB')) { const on = !atmos.isStorm; atmos.setStorm(on); hud.toast(on ? `🌪 Надвигается ${WM.stormName}` : 'Погода налаживается'); }
    if (input.hit('KeyR') || (pad && pad.reset)) { winch.release(); vehicle.reset(); snap(); prevPos.copy(curPos); prevQ.copy(curQ); hud.toast('Машина на колёсах'); }
    if (input.hit('KeyP')) { settings.showFps = hud.showFps = !hud.showFps; store.set('showFps', settings.showFps); }
  }

  let prevStorm = false;
  // окно свёрнуто или скрыто — не рисуем и глушим звук (бережём батарею и не греем Mac)
  document.addEventListener('visibilitychange', () => {
    if (!audio.ctx) return;
    if (document.hidden) audio.ctx.suspend();
    else if (!state.paused) audio.ctx.resume();
  });
  let lastSave = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = now; return; }
    if (settings.fps > 0 && now - last < 1000 / settings.fps - 1.5) return;
    let dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    input.poll();
    handleKeys();
    if (state.paused) { input.endFrame(); return; }
    const pad = input.pad;
    const playing = state.running;

    // управление
    const k = input;
    let throttle = k.down('KeyW', 'ArrowUp') ? 1 : 0;
    let brake = k.down('KeyS', 'ArrowDown') ? 1 : 0;
    let steer = (k.down('KeyD', 'ArrowRight') ? 1 : 0) - (k.down('KeyA', 'ArrowLeft') ? 1 : 0);
    let handbrake = k.down('Space'), nitro = k.down('ShiftLeft', 'ShiftRight');
    state.horn = k.down('KeyH');
    if (pad) {
      throttle = Math.max(throttle, pad.throttle); brake = Math.max(brake, pad.brake);
      if (pad.steer) steer = pad.steer;
      handbrake = handbrake || pad.handbrake; nitro = nitro || pad.nitro; state.horn = state.horn || pad.horn;
    }
    if (!playing || state.garage || adventure.inputLocked || bigMap.open) { throttle = 0; brake = 0; steer = 0; handbrake = true; nitro = false; }
    if (!bigMap.terrain) bigMap.bake(2);
    Object.assign(vehicle.input, { throttle, brake, steer, handbrake, nitro });

    // ветер с порывами
    t += dt;
    const gust = 0.7 + 0.3 * Math.sin(t * 0.7) * Math.sin(t * 1.9 + 1);
    wind.copy(atmos.windDir).multiplyScalar(atmos.windStrength * gust);

    if (traffic && playing) {
      traffic.paused = !!adventure.race; // на время гонки улицы пустые — соперникам никто не мешает
      traffic.update(dt, curPos, vehicle.body.linvel());
    }
    // физика с фиксированным шагом
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 6) {
      prevPos.copy(curPos); prevQ.copy(curQ);
      const race = adventure.race;
      if (race) physics.extraFoci = race.foci;
      physics.update(curPos);
      vehicle.step(STEP, wind);
      winch.step(STEP, vehicle);
      if (race) race.step(STEP, adventure.playerProgress || 0);
      physics.world.step();
      if (race) race.afterStep();
      snap();
      acc -= STEP; steps++;
    }
    if (steps === 6) acc = 0;
    const alpha = acc / STEP;
    renderPos.lerpVectors(prevPos, curPos, alpha);
    renderQ.slerpQuaternions(prevQ, curQ, alpha);
    car.root.position.copy(renderPos);
    car.root.quaternion.copy(renderQ);
    if (adventure.race) adventure.race.render(alpha, dt, camera, atmo.uNight.value > 0.5, t);

    // колёса
    const ctrl = vehicle.ctrl;
    const wheels = [];
    let rough = 0, impact = 0;
    for (let i = 0; i < vehicle.nW; i++) {
      const sl = ctrl.wheelSuspensionLength(i) ?? 0.4;
      rough += Math.abs(sl - lastSusp[i]);
      impact = Math.max(impact, lastSusp[i] - sl);
      lastSusp[i] = sl;
      wheels.push({ susp: sl, steer: ctrl.wheelSteering(i) || 0, rot: (ctrl.wheelRotation(i) || 0) + vehicle.wheelSpin[i] });
    }
    if (impact > 0.05) audio.thump(impact * 6);
    {
      const lv2 = vehicle.body.linvel();
      const v3 = new THREE.Vector3(lv2.x, lv2.y, lv2.z);
      const dv = prevVelAdv ? v3.distanceTo(prevVelAdv) : 0;
      prevVelAdv = v3;
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(renderQ);
      const flatV = Math.hypot(v3.x, v3.z);
      let slipDeg = 0;
      if (flatV > 3) slipDeg = Math.acos(Math.max(-1, Math.min(1, (v3.x * f.x + v3.z * f.z) / (flatV * Math.hypot(f.x, f.z) + 1e-6)))) * 180 / Math.PI;
      if (playing && !state.garage) adventure.update(dt, {
        pos: renderPos, fwd: f, vel: v3, speedKmh: v3.length() * 3.6, contacts: vehicle.wheelContact.filter(Boolean).length,
        airTime: vehicle.airTime, impact: dv / 20, slipDeg,
      });
    }
    const reversing = vehicle.gear === -1 && vehicle.input.brake > 0.1;
    const braking = !reversing && (brake > 0.1 || handbrake);
    winch.render(vehicle);
    if (winch.done) { winch.done = false; hud.toast('Лебёдка: машина подтянута, трос смотан'); }
    if (winch.snapped) { winch.snapped = false; hud.toast('Трос отцепился — слишком далеко'); }
    car.update(dt, { wheels, steer: vehicle.steer, lights: state.lights, lightBar: state.lightBar, braking, reversing, wipers: state.wipers, hazard: state.hazard, t });

    // пыль, следы, нитро
    const lv = vehicle.body.linvel();
    const vel = tmp.set(lv.x, lv.y, lv.z).clone();
    const speedAbs = vel.length();
    const right = tmp2.set(-1, 0, 0).applyQuaternion(renderQ).clone();
    const dustMul = Q.dust / 4500;
    let surfGravel = false, anyContact = false, inWater = false;
    const surfCount = {};
    for (let i = 0; i < vehicle.nW; i++) {
      const c = vehicle.wheelContact[i];
      const cp = c ? ctrl.wheelContactPoint(i) : null;
      if (cp) {
        anyContact = true;
        const p = new THREE.Vector3(cp.x, cp.y + 0.04, cp.z);
        const surf = vehicle.wheelSurface[i];
        if (surf === 1) surfGravel = true;
        tracks.add(i, p, right, Math.min(0.7, params.wheelW + 0.04), surf < 2 || surf === 3 || surf === 4 || surf === 6);
        if ((Math.hypot(cp.x - water.x, cp.z - water.z) < water.r && cp.y < water.y + 0.3) || surf === 7) inWater = true;
        surfCount[surf] = (surfCount[surf] || 0) + 1;
        const slip = vehicle.wheelSlip[i];
        const rate = ((slip * 70 + speedAbs * 1.6) * ([1, 0.45, 0.1, 0.7, 0.8, 0.04, 0.3, 0.9, 0.3][surf] ?? 0.3)) * (surf === 5 ? slip : 1) * dustMul;
        let n = rate * dt + Math.random();
        while (n-- >= 1) {
          dust.emit(p.x + (Math.random() - 0.5) * 0.4, p.y + 0.1, p.z + (Math.random() - 0.5) * 0.4,
            -vel.x * 0.12 + (Math.random() - 0.5) * 2.5, 0.8 + Math.random() * 1.6 + slip * 2, -vel.z * 0.12 + (Math.random() - 0.5) * 2.5,
            1.6 + Math.random() * 2.2, 0.9 + Math.random() * 1.4 + slip);
        }
      } else tracks.add(i, null, null, 0, false);
    }
    if (vehicle.nitroActive) {
      const ex = new THREE.Vector3(...params.exhaust).applyQuaternion(renderQ).add(renderPos);
      const back = new THREE.Vector3(0, 0, -1).applyQuaternion(renderQ);
      for (let i = 0; i < 6; i++) flames.emit(ex.x, ex.y, ex.z, back.x * 9 + vel.x + (Math.random() - 0.5), back.y * 9 + vel.y + Math.random(), back.z * 9 + vel.z + (Math.random() - 0.5), 0.12 + Math.random() * 0.12, 0.35 + Math.random() * 0.3);
    }
    // грязь на кузове (а в оазисе машина отмывается)
    if (inWater) { state.dirt = Math.max(0, state.dirt - dt * 0.25); if (speedAbs > 3) hud.toast('💧 Машина моется в оазисе'); }
    else state.dirt = Math.min(1, state.dirt + dt * (speedAbs > 5 && anyContact ? 0.0025 : 0) + dt * atmo.uStorm.value * 0.01);
    car.setDirt(state.dirt);

    // атмосфера
    const fast = k.down('KeyT');
    atmos.update(dt, renderPos, fast);
    renderer.toneMappingExposure = atmos.exposure;
    landmarks.update(t, atmo.uNight.value);
    const stormNow = atmos.isStorm;
    if (stormNow !== prevStorm && playing) { hud.toast(stormNow ? `🌪 Надвигается ${WM.stormName}!` : '☀️ Погода налаживается', true); prevStorm = stormNow; }

    // камера
    rig.update(dt, renderPos, renderQ, vel, { ...input, lookX: pad?.lookX, lookY: pad?.lookY }, Math.min(1, rough * 6));
    atmos.sky.position.copy(camera.position);
    car.root.visible = true;

    // мир вокруг
    terrain.update(renderPos);
    props.update(renderPos);

    // частицы и освещение частиц
    const pixel = innerHeight * renderer.getPixelRatio() / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    const lightCol = new THREE.Color().copy(atmos.sunColor).multiplyScalar(atmos.sun.intensity * 0.35);
    const amb = new THREE.Color().copy(atmos.fogColor).multiplyScalar(0.9);
    {
      let best = -1, bn = 0;
      for (const k in surfCount) if (surfCount[k] > bn) { bn = surfCount[k]; best = +k; }
      const dc = WM.dust[best];
      if (dc !== undefined) dust.uniforms.uColor.value.lerp(new THREE.Color(dc), Math.min(1, dt * 3));
      dust.uniforms.uOpacity.value = best === 5 ? 0.18 : best === 4 || best === 8 ? 0.22 : 0.42;
    }
    dust.update(dt, pixel, lightCol, amb, wind);
    if (waterPlane) { waterPlane.position.x = camera.position.x; waterPlane.position.z = camera.position.z; }
    flames.update(dt, pixel, new THREE.Color(2, 1.2, 0.6), new THREE.Color(1, 0.4, 0.1), null);
    const stormCol = WM.storm === 'snow' ? new THREE.Color(0.85, 0.88, 0.93).multiplyScalar(0.3 + 0.7 * atmos.daylight) : WM.storm === 'rain' ? new THREE.Color(0.55, 0.6, 0.66).multiplyScalar(0.3 + 0.7 * atmos.daylight) : new THREE.Color().copy(atmos.fogColor).multiplyScalar(1.05);
    storm.update(camera.position, wind, pixel, stormCol);
    tracks.update(dt, atmos.isStorm);

    // постэффекты
    const u = post.u;
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const hp = camera.position.clone().addScaledVector(fwd, 1500); hp.y = camera.position.y;
    hp.project(camera);
    u.uHorizon.value = hp.y * 0.5 + 0.5;
    u.uHaze.value = 0.0015 * atmos.daylight * (1 - atmo.uStorm.value);
    const sandTarget = rig.inside ? atmo.uStorm.value * 0.9 : atmo.uStorm.value * 0.18;
    if (rig.inside && state.wipers) state.sand = Math.max(0, state.sand - dt * 0.6);
    state.sand += (sandTarget - state.sand) * Math.min(1, dt * (sandTarget > state.sand ? 0.15 : 0.6));
    u.uSand.value = state.sand;
    u.uStorm.value = atmo.uStorm.value;
    u.uSandTint.value.copy(atmos.fogColor).multiplyScalar(1.3);

    // звук
    terrainSample(renderPos.x, renderPos.z, soil);
    let slipSum = 0; for (const s of vehicle.wheelSlip) slipSum += s;
    audio.update(dt, {
      rpm: vehicle.rpm, throttle: vehicle.input.throttle || (vehicle.cruise !== null ? 0.4 : 0), speed: speedAbs, slip: slipSum / 4,
      gravel: surfGravel, contact: anyContact, storm: atmo.uStorm.value, horn: state.horn, nitro: vehicle.nitroActive, inside: rig.inside,
      sound: params.sound, redline: params.engine.redline, turbo: params.turbo, gear: vehicle.gear,
    });

    // HUD
    if (playing && !state.garage) {
      const f = new THREE.Vector3(0, 0, 1).applyQuaternion(renderQ);
      hud.update(dt, {
        speed: vehicle.speed, gear: vehicle.gear, rpm: vehicle.rpm, nitro: vehicle.nitro, nitroActive: vehicle.nitroActive,
        driveMode: vehicle.drive.name, turbo: params.turbo, res: resText(), diffLock: vehicle.diffLock, tcs: vehicle.tcs, lights: state.lights, lightBar: state.lightBar,
        wipers: state.wipers, winch: winch.active, cruise: vehicle.cruise, hazard: state.hazard, pressure: vehicle.tirePressure, susp: SUSP_LEVELS[vehicle.suspLevel].name,
        heading: Math.atan2(f.x, -f.z), x: renderPos.x, z: renderPos.z,
        time: atmos.timeString(), weather: atmo.uStorm.value > 0.3 ? '🌪 буря' : atmo.uNight.value > 0.5 ? '🌙 ночь' : '☀️ ясно',
        station: `📻 ${STATIONS[state.station]}`, camera: `камера: ${CAMERA_MODES[rig.mode]}`,
        surface: inWater ? 'вода' : SURFACE_NAMES[surfaceOf(soil)] || '',
      });
    }
    if (now - lastSave > 10000) { lastSave = now; store.set('dirt', state.dirt); }

    post.render(dt);
    input.endFrame();
  }
  requestAnimationFrame(frame);
  window.__game = { winch, physics, get veh() { return vehicle; }, vehicle, car, atmos, rig, state, terrain, renderer, camera, scene, hud, settings, spawnCar, openGarage, adventure, career, bigMap, teleport, get traffic() { return traffic; } };
}

boot().catch((e) => {
  console.error(e);
  $('loadText').textContent = 'Ошибка запуска: ' + e.message;
});
