// Материал земли всех миров: фото-текстуры Poly Haven (цвет, нормали, шероховатость, AO, высота),
// смешивание слоёв по высоте, защита от повторов, трипланар для скал + процедурные эффекты мира
// (рябь песка и блёстки, лужи, лёд, снег в метель, мокрый асфальт).
import * as THREE from 'three';
import { atmo, patchFog } from './atmosphere.js';
import { GLSL_NOISE } from './glsl.js';

const MAXL = 6;

// метров на один повтор текстуры, сила нормалей, целевой цвет (линейный; null — как на фото), скальный слой
const SETUP = {
  desert: { m: [4.5, 2.6, 7], n: [0.35, 1.0, 1.1], c: [[0.74, 0.38, 0.15], [0.36, 0.23, 0.13], [0.42, 0.2, 0.1]], rock: 2 },
  taiga: { m: [3.5, 3, 4, 7, 4], n: [1, 1, 1, 1.1, 0.6], c: [[0.1, 0.085, 0.05], null, null, [0.3, 0.3, 0.3], [0.82, 0.86, 0.92]], rock: 3 },
  jungle: { m: [3, 3, 3.5, 8, 3.5], n: [1, 1, 0.8, 1.1, 1], c: [[0.06, 0.13, 0.025], null, [0.5, 0.42, 0.3], null, null], rock: 3 },
  moscow: { m: [6, 2.4, 3, 2.6], n: [0.8, 1, 1, 1.1], c: [[0.075, 0.075, 0.08], [0.3, 0.29, 0.28], [0.08, 0.15, 0.045], [0.12, 0.115, 0.11]], rock: -1 },
};

const COMMON = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray tAlb; uniform sampler2DArray tNrm; uniform sampler2DArray tMsk;
uniform float uScale[${MAXL}]; uniform float uNStr[${MAXL}]; uniform vec3 uTint[${MAXL}]; uniform int uRockL; uniform int uNL;
uniform vec3 uLightDir; uniform vec3 uSunColor; uniform float uTime; uniform float uNight; uniform float uStorm; uniform vec2 uWindDir;
varying vec3 vWPos; varying vec3 vWN; varying vec4 vSoil;
${GLSL_NOISE}
vec3 gN; float gRough; float gSpark; float gAO;
float W[${MAXL}];
vec2 gDX; vec2 gDY; vec3 gPX; vec3 gPY; float gK;
void lay(int i, float t) {
  t = clamp(t, 0.0, 1.0);
  for (int k = 0; k < ${MAXL}; k++) W[k] *= 1.0 - t;
  W[i] += t;
}
// плоская проекция с «перемешиванием» повторов (2 выборки со сдвигом по шуму)
void sampleFlat(int i, vec2 p, vec3 wn, out vec3 a, out vec3 n, out vec3 m) {
  float s = 1.0 / uScale[i];
  vec2 uv = p * s, dx = gDX * s, dy = gDY * s;
  float l = gK * 7.0, ia = floor(l), f = fract(l);
  vec2 oa = sin(vec2(3.0, 7.0) * ia) * 13.7, ob = sin(vec2(3.0, 7.0) * (ia + 1.0)) * 13.7;
  vec3 A = vec3(uv + oa, float(i)), B = vec3(uv + ob, float(i));
  float b = smoothstep(0.25, 0.75, f);
  vec3 a1 = textureGrad(tAlb, A, dx, dy).rgb, a2 = textureGrad(tAlb, B, dx, dy).rgb;
  b = clamp(b - 0.15 * dot(a1 - a2, vec3(1.0)), 0.0, 1.0);
  a = mix(a1, a2, b);
  vec3 n1 = mix(textureGrad(tNrm, A, dx, dy).rgb, textureGrad(tNrm, B, dx, dy).rgb, b) * 2.0 - 1.0;
  m = mix(textureGrad(tMsk, A, dx, dy).rgb, textureGrad(tMsk, B, dx, dy).rgb, b);
  n1.y = -n1.y; // картинка не перевёрнута
  n1.xy *= uNStr[i];
  vec3 T = normalize(vec3(1.0, 0.0, 0.0) - wn * wn.x), Bt = normalize(vec3(0.0, 0.0, 1.0) - wn * wn.z);
  n = normalize(T * n1.x + Bt * n1.y + wn * max(n1.z, 0.05));
}
// трипланар для скал (без растяжения на обрывах)
void sampleTri(int i, vec3 P, vec3 wn, out vec3 a, out vec3 n, out vec3 m) {
  float s = 1.0 / uScale[i];
  vec3 bw = pow(abs(wn), vec3(4.0)); bw /= dot(bw, vec3(1.0));
  float L = float(i);
  vec3 ax = vec3(P.zy * s, L), ay = vec3(P.xz * s, L), az = vec3(P.xy * s, L);
  vec2 dxx = gPX.zy * s, dyx = gPY.zy * s, dxy = gPX.xz * s, dyy = gPY.xz * s, dxz = gPX.xy * s, dyz = gPY.xy * s;
  a = textureGrad(tAlb, ax, dxx, dyx).rgb * bw.x + textureGrad(tAlb, ay, dxy, dyy).rgb * bw.y + textureGrad(tAlb, az, dxz, dyz).rgb * bw.z;
  m = textureGrad(tMsk, ax, dxx, dyx).rgb * bw.x + textureGrad(tMsk, ay, dxy, dyy).rgb * bw.y + textureGrad(tMsk, az, dxz, dyz).rgb * bw.z;
  vec3 nx = textureGrad(tNrm, ax, dxx, dyx).rgb * 2.0 - 1.0, ny = textureGrad(tNrm, ay, dxy, dyy).rgb * 2.0 - 1.0, nz = textureGrad(tNrm, az, dxz, dyz).rgb * 2.0 - 1.0;
  nx.y = -nx.y; ny.y = -ny.y; nz.y = -nz.y;
  float k = uNStr[i];
  nx.xy *= k; ny.xy *= k; nz.xy *= k;
  vec3 tx = vec3(nx.xy + wn.zy, abs(nx.z) * wn.x);
  vec3 ty = vec3(ny.xy + wn.xz, abs(ny.z) * wn.y);
  vec3 tz = vec3(nz.xy + wn.xy, abs(nz.z) * wn.z);
  n = normalize(tx.zyx * bw.x + ty.xzy * bw.y + tz.xyz * bw.z);
}
`;

// ---- веса слоёв для каждого мира ----
const W_DESERT = /* glsl */ `
  float meso = vnoise(p * 0.03) * 0.6 + vnoise(p * 0.11) * 0.4;
  float gmix = smoothstep(0.25, 0.75, vSoil.x + (meso - 0.5) * 0.5);
  float rmix = smoothstep(0.35, 0.6, vSoil.y) * smoothstep(0.18, 0.45, slope + vSoil.y * 0.15);
  lay(1, gmix); lay(2, rmix);
`;
const W_TAIGA = /* glsl */ `
  float n1 = fbm4(p * 0.05), n2 = vnoise(p * 0.4);
  float road = smoothstep(0.2, 0.7, vSoil.z);
  float mud = smoothstep(0.3, 0.7, vSoil.y + (n2 - 0.5) * 0.4);
  float rock = smoothstep(0.32, 0.55, slope + (n1 - 0.5) * 0.2);
  float snow = smoothstep(0.35, 0.75, vSoil.x + (n2 - 0.5) * 0.35) * (1.0 - rock * 0.8) + uStorm * 0.15 * (1.0 - mud);
  lay(2, road); lay(1, mud); lay(3, rock); lay(4, snow);
`;
const W_JUNGLE = /* glsl */ `
  float n1 = fbm4(p * 0.04), n2 = vnoise(p * 0.35);
  float trail = smoothstep(0.2, 0.7, vSoil.w);
  float mud = smoothstep(0.3, 0.7, vSoil.x + (n2 - 0.5) * 0.4);
  float sand = smoothstep(0.3, 0.7, vSoil.y);
  float rock = clamp(smoothstep(0.3, 0.55, slope + (n1 - 0.5) * 0.2) + vSoil.z, 0.0, 1.0);
  lay(4, trail); lay(1, mud); lay(2, sand); lay(3, rock);
`;
const W_MOSCOW = /* glsl */ `
  W[0] = 0.0; W[2] = 1.0;
  lay(1, smoothstep(0.3, 0.7, vSoil.y));
  lay(3, vSoil.w);
  lay(0, smoothstep(0.3, 0.7, vSoil.x));
`;

// ---- эффекты после смешивания ----
const P_DESERT = /* glsl */ `
  {
    vec2 wd = uWindDir;
    float along = dot(p, wd), across = dot(p, vec2(-wd.y, wd.x));
    float macro = fbm4(p * 0.0025);
    float lee = dot(wn.xz, wd);
    // оттенки песка: светлые гребни, тёмные подветренные склоны
    vec3 v = vec3(1.0);
    v = mix(v, vec3(1.08, 1.14, 1.22), smoothstep(0.3, 0.8, macro) * 0.5);
    v = mix(v, vec3(0.78, 0.62, 0.48), smoothstep(0.0, 0.5, lee) * smoothstep(0.08, 0.4, slope) * 0.45);
    v = mix(v, vec3(1.06, 1.12, 1.2), smoothstep(0.0, -0.4, lee) * 0.25);
    float streak = vnoise(vec2(across * 0.08, along * 0.012));
    v *= 0.94 + 0.1 * streak;
    col = mix(col, col * v, W[0]);
    // рябь от ветра
    float warp = vnoise(vec2(across * 0.22, along * 0.08)) * 3.0 + vnoise(p * 0.5) * 1.2 + vnoise(p * 0.07) * 6.0;
    float ph1 = along * 8.5 + warp * 3.0;
    float ph2 = along * 29.0 + warp * 7.0 + vnoise(p * 2.5) * 3.0;
    float fade1 = 1.0 - smoothstep(0.25, 1.1, fwidth(ph1));
    float fade2 = 1.0 - smoothstep(0.25, 1.1, fwidth(ph2));
    float mask = smoothstep(0.72, 0.95, wn.y) * W[0];
    mask *= smoothstep(0.2, 0.75, vnoise(p * 0.045 + 3.0) * 0.7 + vnoise(p * 0.21) * 0.3);
    float g = ((cos(ph1) + 0.45 * cos(2.0 * ph1 + 0.6)) * 0.075 * fade1 + cos(ph2) * 0.045 * fade2) * mask;
    N = normalize(N - vec3(wd.x * g, 0.0, wd.y * g));
    // блёстки кварца
    vec2 cellP = floor(p * 55.0);
    vec3 V = normalize(cameraPosition - vWPos), H = normalize(uLightDir + V);
    float tw = step(0.975, hash12(cellP)) * pow(max(dot(normalize(wn + (vec3(hash12(cellP + 3.1), 1.0, hash12(cellP + 7.7)) - vec3(0.5, 0.0, 0.5)) * 0.9), H), 0.0), 120.0);
    gSpark = tw * (1.0 - smoothstep(6.0, 35.0, dist)) * W[0] * 3.0 * (1.0 - 0.9 * uNight) * (1.0 - uStorm);
  }
`;
const P_TAIGA = /* glsl */ `
  {
    // лужи в грязи и на дорогах
    float wetZone = clamp(W[1] + W[2] * 0.7, 0.0, 1.0);
    float puddle = smoothstep(0.66, 0.74, vnoise(p * 0.12) * 0.75 + vnoise(p * 0.4) * 0.25 - M.b * 0.25) * wetZone;
    col = mix(col, col * 0.35, puddle * 0.8);
    rough = mix(rough, 0.04, puddle);
    N = normalize(mix(N, wn, puddle));
    rough = mix(rough, rough * 0.7, wetZone * 0.5);
    // лёд озера
    float ice = vSoil.w;
    float crack = 1.0 - smoothstep(0.0, 0.035, abs(vnoise(p * 0.15) - 0.5));
    vec3 iceC = mix(vec3(0.35, 0.5, 0.6), vec3(0.65, 0.78, 0.85), fbm4(p * 0.05)) * (1.0 - crack * 0.35);
    col = mix(col, iceC, ice);
    rough = mix(rough, 0.05, ice);
    N = normalize(mix(N, wn, ice * 0.9));
    // искры на снегу
    vec3 V = normalize(cameraPosition - vWPos), H = normalize(uLightDir + V);
    vec2 cell = floor(p * 50.0);
    gSpark = step(0.975, hash12(cell)) * pow(max(dot(N, H), 0.0), 140.0) * W[4] * (1.0 - smoothstep(5.0, 30.0, dist)) * 3.0 * (1.0 - uNight * 0.85);
  }
`;
const P_JUNGLE = /* glsl */ `
  {
    float puddle = smoothstep(0.62, 0.72, vnoise(p * 0.2) * 0.7 + vnoise(p * 0.35) * 0.3 - M.b * 0.2) * W[1];
    col = mix(col, col * 0.4, puddle * 0.7);
    rough = mix(rough, 0.05, puddle);
    N = normalize(mix(N, wn, puddle));
    // всё влажное в ливень
    rough = mix(rough, rough * 0.55, uStorm);
    col *= 1.0 - uStorm * 0.2;
  }
`;
const P_MOSCOW = /* glsl */ `
  {
    float hard = clamp(W[0] + W[1] + W[3], 0.0, 1.0);
    // мокрый асфальт в дождь: лужи в низинах текстуры и блеск
    float puddle = smoothstep(0.55, 0.7, vnoise(p * 0.15) * 0.6 + (1.0 - M.b) * 0.4) * hard * uStorm;
    rough = mix(rough, 0.12, uStorm * hard * 0.85);
    rough = mix(rough, 0.02, puddle);
    col *= 1.0 - uStorm * 0.3 * hard;
    N = normalize(mix(N, wn, puddle * 0.9 + uStorm * hard * 0.3));
  }
`;

const BODY = (weights, post) => /* glsl */ `
{
  vec3 wn = normalize(vWN); vec2 p = vWPos.xz;
  float dist = length(vWPos - cameraPosition);
  float slope = 1.0 - wn.y;
  gDX = dFdx(p); gDY = dFdy(p); gPX = dFdx(vWPos); gPY = dFdy(vWPos);
  gK = vnoise(p * 0.06);
  for (int k = 0; k < ${MAXL}; k++) W[k] = 0.0;
  W[0] = 1.0;
  ${weights}
  // выборка активных слоёв
  vec3 av[${MAXL}], nv[${MAXL}], mv[${MAXL}];
  float hv[${MAXL}];
  float hmax = -1.0;
  for (int i = 0; i < ${MAXL}; i++) {
    hv[i] = -1.0;
    if (i >= uNL) break;
    if (W[i] < 0.004) continue;
    vec3 sa, sn, sm;
    if (i == uRockL) sampleTri(i, vWPos, wn, sa, sn, sm);
    else sampleFlat(i, p, wn, sa, sn, sm);
    av[i] = sa; nv[i] = sn; mv[i] = sm;
    hv[i] = W[i] + mv[i].b * 0.5;
    hmax = max(hmax, hv[i]);
  }
  vec3 col = vec3(0.0), N = vec3(0.0), M = vec3(0.0);
  float tw = 0.0;
  for (int i = 0; i < ${MAXL}; i++) {
    if (i >= uNL) break;
    if (hv[i] < 0.0) continue;
    float f = max(hv[i] - hmax + 0.18, 0.0);
    col += av[i] * uTint[i] * f; N += nv[i] * f; M += mv[i] * f; tw += f;
  }
  col /= tw; N = normalize(N); M /= tw;
  // крупные пятна, чтобы вдали не было однообразно
  col *= 0.88 + 0.24 * fbm4(p * 0.006);
  float rough = clamp(M.r, 0.04, 1.0);
  gAO = mix(1.0, M.g, 0.85);
  gSpark = 0.0;
  ${post}
  N = normalize(mix(N, wn, smoothstep(180.0, 700.0, dist) * 0.7));
  diffuseColor.rgb *= col;
  gRough = rough;
  gN = N;
}`;

const BODIES = {
  desert: BODY(W_DESERT, P_DESERT),
  taiga: BODY(W_TAIGA, P_TAIGA),
  jungle: BODY(W_JUNGLE, P_JUNGLE),
  moscow: BODY(W_MOSCOW, P_MOSCOW),
};

// цветовая подкраска слоя (для камней тем же цветом, что и скалы рельефа)
export function layerTint(world, tex, i) {
  const c = (SETUP[world] || SETUP.desert).c[i], m = tex.means[i];
  if (!c || !m) return new THREE.Vector3(1, 1, 1);
  return new THREE.Vector3(c[0] / Math.max(m.x, 1e-3), c[1] / Math.max(m.y, 1e-3), c[2] / Math.max(m.z, 1e-3));
}
export const rockLayer = (world) => (SETUP[world] || SETUP.desert).rock;
export const layerScale = (world, i) => (SETUP[world] || SETUP.desert).m[i];

// камни-пропсы: трипланар по фото-текстуре скал этого мира
export function createRockMaterial(world, tex) {
  const L = rockLayer(world);
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  if (L < 0) return mat;
  const uniforms = { tAlb: { value: tex.alb }, tNrm: { value: tex.nrm }, tMsk: { value: tex.msk }, uL: { value: L }, uS: { value: 1 / (layerScale(world, L) * 0.5) }, uTintR: { value: layerTint(world, tex, L) } };
  mat.onBeforeCompile = (s) => {
    patchFog(s);
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRW; varying vec3 vRN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        mat4 rM = modelMatrix;
        #ifdef USE_INSTANCING
        rM = modelMatrix * instanceMatrix;
        #endif
        vRW = (rM * vec4(transformed, 1.0)).xyz;
        vRN = normalize(mat3(rM) * objectNormal);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray tAlb; uniform sampler2DArray tNrm; uniform sampler2DArray tMsk; uniform float uL; uniform float uS; uniform vec3 uTintR;
varying vec3 vRW; varying vec3 vRN; vec3 gRN; float gRR; float gRA;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 wn = normalize(vRN);
          vec3 bw = pow(abs(wn), vec3(4.0)); bw /= dot(bw, vec3(1.0));
          vec3 P = vRW * uS;
          vec3 ax = vec3(P.zy, uL), ay = vec3(P.xz, uL), az = vec3(P.xy, uL);
          vec3 a = texture(tAlb, ax).rgb * bw.x + texture(tAlb, ay).rgb * bw.y + texture(tAlb, az).rgb * bw.z;
          vec3 m = texture(tMsk, ax).rgb * bw.x + texture(tMsk, ay).rgb * bw.y + texture(tMsk, az).rgb * bw.z;
          vec3 nx = texture(tNrm, ax).rgb * 2.0 - 1.0, ny = texture(tNrm, ay).rgb * 2.0 - 1.0, nz = texture(tNrm, az).rgb * 2.0 - 1.0;
          nx.y = -nx.y; ny.y = -ny.y; nz.y = -nz.y;
          vec3 tx = vec3(nx.xy + wn.zy, abs(nx.z) * wn.x), ty = vec3(ny.xy + wn.xz, abs(ny.z) * wn.y), tz = vec3(nz.xy + wn.xy, abs(nz.z) * wn.z);
          gRN = normalize(tx.zyx * bw.x + ty.xzy * bw.y + tz.xyz * bw.z);
          diffuseColor.rgb *= a * uTintR;
          gRR = m.r; gRA = mix(1.0, m.g, 0.8);
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gRN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gRA;');
  };
  mat.customProgramCacheKey = () => 'rockPhoto-' + world;
  return mat;
}

export function createGroundMaterial(world, tex) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  const S = SETUP[world] || SETUP.desert;
  const n = tex.count;
  const pad = (arr, v) => { const a = arr.slice(0, MAXL); while (a.length < MAXL) a.push(v); return a; };
  const tints = S.c.map((c, i) => {
    if (!c || !tex.means[i]) return new THREE.Vector3(1, 1, 1);
    const m = tex.means[i];
    return new THREE.Vector3(c[0] / Math.max(m.x, 1e-3), c[1] / Math.max(m.y, 1e-3), c[2] / Math.max(m.z, 1e-3));
  });
  const uniforms = {
    tAlb: { value: tex.alb }, tNrm: { value: tex.nrm }, tMsk: { value: tex.msk },
    uScale: { value: pad(S.m, 4) }, uNStr: { value: pad(S.n, 1) }, uTint: { value: pad(tints, new THREE.Vector3(1, 1, 1)) },
    uRockL: { value: S.rock }, uNL: { value: n },
  };
  mat.onBeforeCompile = (shader) => {
    patchFog(shader);
    Object.assign(shader.uniforms, uniforms, {
      uLightDir: atmo.uLightDir, uSunColor: atmo.uSunColor, uTime: atmo.uTime, uNight: atmo.uNight, uStorm: atmo.uStorm, uWindDir: atmo.uWindDir,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 soil;\nvarying vec3 vWPos;\nvarying vec3 vWN;\nvarying vec4 vSoil;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);\nvSoil = soil;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + COMMON)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + BODIES[world])
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO;\nreflectedLight.directSpecular += gSpark * uSunColor;');
  };
  mat.customProgramCacheKey = () => 'ground2-' + world;
  return mat;
}
