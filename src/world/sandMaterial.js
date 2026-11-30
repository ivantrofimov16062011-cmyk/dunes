// Материал песка: рябь от ветра, блёстки, цвет по склонам, гравий и скалы со слоями.
import * as THREE from 'three';
import { atmo, patchFog } from './atmosphere.js';
import { GLSL_NOISE } from './glsl.js';

export function createSandMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (shader) => {
    patchFog(shader);
    Object.assign(shader.uniforms, {
      uWindDir: atmo.uWindDir, uLightDir: atmo.uLightDir, uSunColor: atmo.uSunColor, uTime: atmo.uTime, uStorm: atmo.uStorm, uNight: atmo.uNight,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 soil;\nvarying vec3 vWPos;\nvarying vec3 vWN;\nvarying vec2 vSoil;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);\nvSoil = soil.xy;');

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec2 uWindDir; uniform vec3 uLightDir; uniform vec3 uSunColor; uniform float uTime; uniform float uStorm; uniform float uNight;
varying vec3 vWPos; varying vec3 vWN; varying vec2 vSoil;
${GLSL_NOISE}
vec3 gSandN; float gSparkle; float gRough;
`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 wn = normalize(vWN);
  vec2 p = vWPos.xz;
  vec2 wd = uWindDir;
  float along = dot(p, wd);
  float across = dot(p, vec2(-wd.y, wd.x));
  float dist = length(vWPos - cameraPosition);

  // цвет песка
  vec3 sandA = vec3(0.80, 0.44, 0.19);
  vec3 sandLight = vec3(0.90, 0.58, 0.30);
  vec3 sandDark = vec3(0.62, 0.27, 0.09);
  float macro = fbm4(p * 0.0025) ;
  float meso = vnoise(p * 0.03) * 0.6 + vnoise(p * 0.11) * 0.4;
  float lee = dot(wn.xz, wd);              // >0 подветренный склон
  float slope = 1.0 - wn.y;
  vec3 sand = mix(sandA, sandLight, smoothstep(0.3, 0.8, macro) * 0.6);
  sand = mix(sand, sandDark, smoothstep(0.0, 0.5, lee) * smoothstep(0.08, 0.4, slope) * 0.45);
  sand = mix(sand, sandLight, smoothstep(0.0, -0.4, lee) * 0.25);
  // полосы, вытянутые ветром
  float streak = vnoise(vec2(across * 0.08, along * 0.012));
  sand *= 0.92 + 0.12 * streak + 0.06 * (meso - 0.5);

  // гравий
  vec3 grav = mix(vec3(0.36, 0.24, 0.15), vec3(0.24, 0.15, 0.09), vnoise(p * 0.4));
  float pebble = hash12(floor(p * 9.0));
  grav = mix(grav, vec3(0.5, 0.36, 0.24), step(0.72, pebble) * 0.6);
  grav = mix(grav, vec3(0.12, 0.08, 0.06), step(0.93, pebble) * 0.7);
  float gmix = smoothstep(0.25, 0.75, vSoil.x + (meso - 0.5) * 0.5);
  vec3 col = mix(sand, grav, gmix);

  // скалы со слоями
  float strataN = vnoise(vec2(p.x + p.y, vWPos.y) * 0.07);
  float band = sin(vWPos.y * 1.25 + strataN * 5.0) * 0.5 + 0.5;
  float band2 = sin(vWPos.y * 4.1 + strataN * 9.0) * 0.5 + 0.5;
  vec3 rock = mix(vec3(0.36, 0.13, 0.055), vec3(0.6, 0.3, 0.15), band);
  rock = mix(rock, vec3(0.22, 0.09, 0.05), band2 * 0.35);
  rock *= 0.85 + 0.3 * vnoise(p * 0.5 + vWPos.y);
  float rmix = smoothstep(0.35, 0.6, vSoil.y) * smoothstep(0.18, 0.45, slope + vSoil.y * 0.15);
  col = mix(col, rock, rmix);

  diffuseColor.rgb *= col;
  gRough = mix(mix(0.9, 0.97, gmix), 0.85, rmix);

  // рябь от ветра (через производные — без алиасинга)
  float warp = vnoise(vec2(across * 0.22, along * 0.08)) * 3.0 + vnoise(p * 0.5) * 1.2 + vnoise(p * 0.07) * 6.0;
  float ph1 = along * 8.5 + warp * 3.0;
  float ph2 = along * 29.0 + warp * 7.0 + vnoise(p * 2.5) * 3.0;
  float fade1 = 1.0 - smoothstep(0.25, 1.1, fwidth(ph1));
  float fade2 = 1.0 - smoothstep(0.25, 1.1, fwidth(ph2));
  float mask = smoothstep(0.72, 0.95, wn.y) * (1.0 - gmix) * (1.0 - rmix);
  mask *= smoothstep(0.2, 0.75, vnoise(p * 0.045 + 3.0) * 0.7 + vnoise(p * 0.21) * 0.3);
  float d1 = cos(ph1) + 0.45 * cos(2.0 * ph1 + 0.6);
  float d2 = cos(ph2);
  float g = (d1 * 0.075 * fade1 + d2 * 0.045 * fade2) * mask;
  // зерно
  float gr = (hash12(floor(p * 60.0)) - 0.5) * (1.0 - smoothstep(4.0, 20.0, dist)) * 0.25;
  vec3 pert = vec3(wd.x * g + gr * 0.5, 0.0, wd.y * g + gr * 0.3);
  // мелкая неровность гравия
  pert.xz += (vec2(vnoise(p * 6.0), vnoise(p * 6.0 + 7.3)) - 0.5) * 0.25 * gmix * (1.0 - smoothstep(10.0, 60.0, dist));
  gSandN = normalize(wn - pert);

  // блёстки кварца
  vec2 cellP = floor(p * 55.0);
  float hs = hash12(cellP);
  vec3 V = normalize(cameraPosition - vWPos);
  vec3 H = normalize(uLightDir + V);
  float tw = step(0.975, hs) * pow(max(dot(normalize(wn + (vec3(hash12(cellP + 3.1), 1.0, hash12(cellP + 7.7)) - vec3(0.5, 0.0, 0.5)) * 0.9), H), 0.0), 120.0);
  gSparkle = tw * (1.0 - smoothstep(6.0, 35.0, dist)) * (1.0 - gmix) * (1.0 - rmix) * 3.0 * (1.0 - 0.9 * uNight) * (1.0 - uStorm);
}
`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gSandN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular += gSparkle * uSunColor;');
  };
  mat.customProgramCacheKey = () => 'sand-v1';
  return mat;
}
