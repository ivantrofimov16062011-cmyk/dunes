// Небо, солнце/луна, звёзды, туман, смена дня и ночи, песчаная буря.
import * as THREE from 'three';
import { GLSL_NOISE, GLSL_FOG } from './glsl.js';
import { WIND_X, WIND_Z } from './height.js';

export const atmo = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
  uLightDir: { value: new THREE.Vector3(0, 1, 0) },
  uSunColor: { value: new THREE.Color(1, 1, 1) },
  uFogColor: { value: new THREE.Color(0.6, 0.6, 0.6) },
  uFogDensity: { value: 0.001 },
  uFogGlow: { value: new THREE.Color(0, 0, 0) },
  uTime: { value: 0 },
  uWindDir: { value: new THREE.Vector2(WIND_X, WIND_Z) },
  uStorm: { value: 0 },
  uNight: { value: 0 },
};

// Подключает наш туман к стандартному материалу three.js
export function patchFog(shader) {
  Object.assign(shader.uniforms, {
    uSunDir: atmo.uSunDir, uFogGlow: atmo.uFogGlow, uFogColorA: atmo.uFogColor, uFogDensityA: atmo.uFogDensity,
  });
  shader.vertexShader = shader.vertexShader
    .replace('#include <fog_pars_vertex>', '#ifdef USE_FOG\nvarying vec3 vFogWorld;\n#endif')
    .replace('#include <fog_vertex>', '#ifdef USE_FOG\nvFogWorld = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <fog_pars_fragment>', `#ifdef USE_FOG\nvarying vec3 vFogWorld;\nuniform vec3 uSunDir; uniform vec3 uFogGlow; uniform vec3 uFogColorA; uniform float uFogDensityA;\n${GLSL_FOG}\n#endif`)
    .replace('#include <fog_fragment>', '#ifdef USE_FOG\ngl_FragColor.rgb = applyAtmoFog(gl_FragColor.rgb, vFogWorld, uFogColorA, uFogDensityA, uSunDir, uFogGlow);\n#endif');
}

export function patchMaterial(mat, extra) {
  const key = (extra ? extra.key || 'x' : '') + '|atmo';
  mat.onBeforeCompile = (shader) => { patchFog(shader); if (extra) extra(shader); };
  mat.customProgramCacheKey = () => key;
  return mat;
}

const skyVert = /* glsl */ `
varying vec3 vDir;
void main(){
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww;
}`;

const skyFrag = /* glsl */ `
uniform vec3 uSunDir; uniform vec3 uMoonDir; uniform vec3 uZenith; uniform vec3 uHorizon;
uniform vec3 uFogColor; uniform vec3 uFogGlow; uniform vec3 uSunDisc; uniform float uNight;
uniform float uStorm; uniform float uTime; uniform float uStars;
varying vec3 vDir;
${GLSL_NOISE}
void main(){
  vec3 d = normalize(vDir);
  float e = d.y;
  float t = pow(1.0 - clamp(e, 0.0, 1.0), 3.0);
  vec3 col = mix(uZenith, uHorizon, t);
  float cs = dot(d, uSunDir);
  float csp = max(cs, 0.0);
  col += uFogGlow * (pow(csp, 6.0) * 0.6 + pow(csp, 64.0) * 1.2);

  // перистые облака
  if (e > 0.0) {
    vec2 uv = d.xz / (e + 0.12) * 1.3;
    uv = mat2(0.8, -0.6, 0.6, 0.8) * uv;
    float c = fbm4(uv * vec2(1.0, 3.5) + vec2(uTime * 0.004, 0.0));
    float c2 = fbm4(uv * 2.7 + 9.0 - vec2(uTime * 0.006, 0.0));
    float cl = smoothstep(0.52, 0.85, c * 0.75 + c2 * 0.35) * smoothstep(0.02, 0.3, e);
    vec3 cloudCol = mix(uHorizon * 1.25, uHorizon * 0.6 + uFogGlow * 1.3, pow(csp, 3.0)) + uFogGlow * 0.25;
    cloudCol = mix(cloudCol, vec3(0.03, 0.035, 0.05), uNight * 0.8);
    col = mix(col, cloudCol, cl * 0.55 * (1.0 - uStorm));
  }

  // звёзды и Млечный путь
  if (uStars > 0.001 && e > -0.05) {
    vec3 sd = d * 350.0;
    vec3 cell = floor(sd);
    float h = hash13(cell);
    vec3 f = fract(sd) - 0.5;
    float star = step(0.9965, h) * smoothstep(0.28, 0.0, length(f));
    float tw = 0.6 + 0.4 * sin(uTime * 3.0 + h * 400.0);
    vec3 starCol = mix(vec3(0.8, 0.85, 1.0), vec3(1.0, 0.85, 0.7), fract(h * 91.0));
    float band = exp(-pow(dot(d, normalize(vec3(0.35, 0.25, 0.9))) * 3.2, 2.0));
    float mw = band * fbm4(d.xy * 7.0 + d.z * 3.0) * 0.06;
    col += (starCol * star * tw * (0.6 + 2.5 * fract(h * 37.0)) + vec3(0.6, 0.65, 0.8) * mw) * uStars * smoothstep(-0.05, 0.15, e);
  }

  // луна
  float cm = dot(d, uMoonDir);
  float moon = smoothstep(0.99955, 0.99975, cm);
  float moonShade = 0.75 + 0.25 * vnoise(d.xy * 900.0);
  col += vec3(0.9, 0.92, 1.0) * moon * moonShade * 2.2 * uNight + vec3(0.05, 0.07, 0.12) * pow(max(cm, 0.0), 80.0) * uNight;

  // дымка у горизонта = цвет тумана земли
  float haze = exp(-max(e, 0.0) * 11.0);
  vec3 fogC = uFogColor + uFogGlow * pow(csp, 6.0);
  col = mix(col, fogC, haze);

  // солнечный диск
  float disc = smoothstep(0.99975, 0.9999, cs);
  col += uSunDisc * disc * (1.0 - 0.6 * haze) * (1.0 - uStorm * 0.9);

  // буря
  col = mix(col, fogC, uStorm * 0.96);
  gl_FragColor = vec4(col, 1.0);
}`;

const C = (r, g, b) => new THREE.Color(r, g, b);
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Atmosphere {
  constructor(renderer, scene, quality, preset = {}) {
    this.preset = Object.assign({ dayFog: [0.72, 0.62, 0.5], dayHorizon: [0.62, 0.64, 0.66], dayZenith: [0.1, 0.27, 0.62], stormCol: [0.5, 0.31, 0.15], stormDensity: 0.016, fogMul: 1, cloud: 1 }, preset);
    this.renderer = renderer;
    this.scene = scene;
    this.time = preset.startTime ?? 16.6; // часы
    this.timeSpeed = 1 / 60; // 1 игровой час = 1 минута
    this.storm = 0;
    this.stormTarget = 0;
    this.stormTimer = 140 + Math.random() * 120;
    this.manualStorm = null;
    this.windStrength = 4;
    this.windDir = new THREE.Vector3(WIND_X, 0, WIND_Z);
    this.viewDist = quality.viewDist;

    this.skyUniforms = {
      uSunDir: atmo.uSunDir, uMoonDir: { value: new THREE.Vector3() },
      uZenith: { value: C(0.1, 0.25, 0.6) }, uHorizon: { value: C(0.6, 0.65, 0.7) },
      uFogColor: atmo.uFogColor, uFogGlow: atmo.uFogGlow, uSunDisc: { value: C(40, 36, 30) },
      uNight: atmo.uNight, uStorm: atmo.uStorm, uTime: atmo.uTime, uStars: { value: 0 },
    };
    const skyMat = new THREE.ShaderMaterial({
      uniforms: this.skyUniforms, vertexShader: skyVert, fragmentShader: skyFrag,
      side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
    });
    const skyGeo = new THREE.SphereGeometry(100, 48, 24);
    this.sky = new THREE.Mesh(skyGeo, skyMat);
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -1000;
    scene.add(this.sky);

    // Сцена для карты окружения (отражения на машине, рассеянный свет)
    this.envScene = new THREE.Scene();
    this.envSky = new THREE.Mesh(skyGeo, skyMat);
    this.envScene.add(this.envSky);
    const groundMat = new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide });
    this.envGround = new THREE.Mesh(new THREE.CircleGeometry(80, 32), groundMat);
    this.envGround.rotation.x = -Math.PI / 2;
    this.envGround.position.y = -3;
    this.envScene.add(this.envGround);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null;
    this.envTimer = 0;
    this.lastEnvKey = '';

    // Солнце
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
    const sc = this.sun.shadow.camera;
    sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 1; sc.far = 600;
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 3;
    scene.add(this.sun);
    scene.add(this.sun.target);

    this.fog = new THREE.FogExp2(0xffffff, 0.001);
    scene.fog = this.fog;

    this.sunColor = new THREE.Color();
    this.fogColor = new THREE.Color();
    this.exposure = 1;
    this.daylight = 1;
    this.update(0, new THREE.Vector3());
  }

  setViewDist(d) { this.viewDist = d; }

  setStorm(on) { this.manualStorm = on; this.stormTarget = on ? 1 : 0; }

  get isStorm() { return this.stormTarget > 0.5; }

  timeString() {
    const h = Math.floor(this.time) % 24, m = Math.floor((this.time % 1) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  update(dt, focus, fastForward = false) {
    if (this.alwaysDay) {
      // «всегда день»: время стоит; клавиша T листает только светлые часы (7:00–18:00)
      if (fastForward) this.time += dt * this.timeSpeed * 40;
      if (this.time < 7 || this.time >= 18) this.time = 7 + ((this.time - 7) % 11 + 11) % 11;
    } else this.time = (this.time + dt * this.timeSpeed * (fastForward ? 40 : 1)) % 24;
    atmo.uTime.value += dt;

    // автоматическая погода
    if (this.manualStorm === null) {
      this.stormTimer -= dt;
      if (this.stormTimer <= 0) {
        if (this.stormTarget < 0.5) { this.stormTarget = 1; this.stormTimer = 70 + Math.random() * 80; }
        else { this.stormTarget = 0; this.stormTimer = 200 + Math.random() * 240; }
      }
    }
    const rate = this.stormTarget > this.storm ? 0.035 : 0.05;
    this.storm += Math.sign(this.stormTarget - this.storm) * Math.min(Math.abs(this.stormTarget - this.storm), rate * dt);
    const st = sstep(0, 1, this.storm);
    atmo.uStorm.value = st;
    this.windStrength = 3 + 22 * st;

    // положение солнца
    const a = ((this.time - 6) / 12) * Math.PI;
    const tilt = 0.45;
    const sunDir = new THREE.Vector3(Math.cos(a), Math.sin(a) * Math.cos(tilt), -Math.sin(a) * Math.sin(tilt) - 0.12).normalize();
    atmo.uSunDir.value.copy(sunDir);
    const moonDir = new THREE.Vector3(-sunDir.x * 0.9, -sunDir.y, -sunDir.z * 0.6 + 0.25).normalize();
    this.skyUniforms.uMoonDir.value.copy(moonDir);
    const s = sunDir.y;

    const day = sstep(-0.02, 0.32, s);       // 0 закат → 1 день
    const twi = sstep(-0.22, 0.02, s);       // 0 ночь → 1 сумерки
    const night = 1 - twi;
    this.daylight = sstep(-0.1, 0.15, s);
    atmo.uNight.value = night;
    this.skyUniforms.uStars.value = sstep(0.05, -0.18, s) * (1 - st);

    const PR = this.preset;
    const zenith = C(0.012, 0.018, 0.045).lerp(C(0.09, 0.12, 0.28), twi).lerp(C(...PR.dayZenith), day);
    const horizon = C(0.02, 0.028, 0.06).lerp(C(0.55, 0.3, 0.2), twi).lerp(C(...PR.dayHorizon), day);
    const fog = C(0.014, 0.02, 0.04).lerp(C(0.42, 0.26, 0.2), twi).lerp(C(...PR.dayFog), day);
    const glow = C(0, 0, 0).lerp(C(1.1, 0.42, 0.12), twi).lerp(C(0.5, 0.38, 0.22), day);
    // буря: охра, свет гаснет
    const stormCol = C(...PR.stormCol).multiplyScalar(0.06 + 0.94 * this.daylight);
    fog.lerp(stormCol, st);
    horizon.lerp(stormCol, st);
    zenith.lerp(stormCol.clone().multiplyScalar(0.8), st);
    glow.multiplyScalar(1 - 0.7 * st);
    this.skyUniforms.uZenith.value.copy(zenith);
    this.skyUniforms.uHorizon.value.copy(horizon);
    atmo.uFogColor.value.copy(fog);
    atmo.uFogGlow.value.copy(glow);
    this.fog.color.copy(fog);
    this.fogColor.copy(fog);

    const base = 1.9 / this.viewDist * PR.fogMul;
    atmo.uFogDensity.value = base + (PR.stormDensity - base) * st;
    this.fog.density = atmo.uFogDensity.value;

    // свет: солнце днём, луна ночью
    const sunC = C(1.0, 0.36, 0.1).lerp(C(1.0, 0.72, 0.45), sstep(0.02, 0.2, s)).lerp(C(1.0, 0.95, 0.88), sstep(0.15, 0.5, s));
    let lightDir, intensity;
    if (s > -0.06) {
      lightDir = sunDir;
      intensity = 4.6 * sstep(-0.06, 0.12, s);
      this.sunColor.copy(sunC);
    } else {
      lightDir = moonDir;
      intensity = 0.32 * sstep(-0.06, -0.2, s);
      this.sunColor.set(0.55, 0.65, 0.95);
    }
    intensity *= 1 - 0.82 * st;
    this.sunColor.lerp(C(1.0, 0.6, 0.3), st * 0.7);
    this.sun.color.copy(this.sunColor);
    this.sun.intensity = intensity;
    atmo.uLightDir.value.copy(lightDir);
    atmo.uSunColor.value.copy(this.sunColor).multiplyScalar(intensity);

    // тень следует за машиной (со снапом к текселям — без мерцания)
    const texel = 110 / this.sun.shadow.mapSize.x;
    const fx = Math.round(focus.x / texel) * texel, fz = Math.round(focus.z / texel) * texel;
    this.sun.target.position.set(fx, focus.y, fz);
    this.sun.position.set(fx + lightDir.x * 300, focus.y + Math.max(lightDir.y, 0.05) * 300, fz + lightDir.z * 300);
    this.sun.target.updateMatrixWorld();

    this.sky.position.copy(focus);
    this.sky.scale.setScalar(1);

    this.exposure = 0.92 + 1.3 * night + 0.35 * st;
    this.scene.environmentIntensity = (0.3 + 0.32 * this.daylight) * (1 - 0.3 * st) + night * 0.5 + st * 0.35;

    this.envTimer -= dt;
    const key = `${Math.round(this.time * 12)}|${Math.round(st * 20)}`;
    if (this.envTimer <= 0 && key !== this.lastEnvKey) {
      this.envTimer = 1.0;
      this.lastEnvKey = key;
      this.updateEnv(fog);
    }
  }

  updateEnv(fogColor) {
    this.envGround.material.color.copy(fogColor).multiplyScalar(0.55).lerp(new THREE.Color(0.45, 0.3, 0.18).multiplyScalar(this.daylight * 1.2), 0.5);
    const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 500);
    if (this.envRT) this.envRT.dispose();
    this.envRT = rt;
    this.scene.environment = rt.texture;
  }
}
