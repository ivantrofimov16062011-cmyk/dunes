// Материал земли для миров: Тайга (снег/грязь/лёд), Джунгли (трава/грязь/песок), Москва (асфальт/тротуар/газон).
import * as THREE from 'three';
import { atmo, patchFog } from './atmosphere.js';
import { GLSL_NOISE } from './glsl.js';

const COMMON = /* glsl */ `
uniform vec3 uLightDir; uniform vec3 uSunColor; uniform float uTime; uniform float uNight; uniform float uStorm;
varying vec3 vWPos; varying vec3 vWN; varying vec4 vSoil;
${GLSL_NOISE}
vec3 gN; float gRough; float gSpark; float gMetal;
vec3 bumpN(vec3 n, vec2 p, float k, float amp){
  float e = 0.08;
  float h0 = vnoise(p * k), hx = vnoise((p + vec2(e, 0.0)) * k), hz = vnoise((p + vec2(0.0, e)) * k);
  return normalize(n - vec3((hx - h0) / e, 0.0, (hz - h0) / e) * amp);
}
`;

const TAIGA = /* glsl */ `
{
  vec3 wn = normalize(vWN); vec2 p = vWPos.xz;
  float dist = length(vWPos - cameraPosition);
  float slope = 1.0 - wn.y;
  float n1 = fbm4(p * 0.05), n2 = vnoise(p * 0.4), n3 = vnoise(p * 2.0);
  // лесная подстилка: мох, хвоя, бурая трава
  vec3 floorC = mix(vec3(0.09, 0.11, 0.045), vec3(0.16, 0.12, 0.065), smoothstep(0.35, 0.7, n1));
  floorC = mix(floorC, vec3(0.2, 0.18, 0.09), smoothstep(0.6, 0.9, n2) * 0.5);
  float rough = 0.92;
  // грязь: тёмная, мокрая, с лужами
  float mud = smoothstep(0.3, 0.7, vSoil.y + (n2 - 0.5) * 0.4);
  vec3 mudC = mix(vec3(0.075, 0.05, 0.032), vec3(0.13, 0.09, 0.055), n3);
  float puddle = smoothstep(0.7, 0.78, vnoise(p * 0.12) * 0.75 + n2 * 0.25) * mud;
  vec3 col = mix(floorC, mudC, mud);
  rough = mix(rough, 0.62, mud);
  col = mix(col, vec3(0.04, 0.035, 0.03), puddle * 0.7);
  rough = mix(rough, 0.05, puddle);
  // колея на дорогах
  float road = vSoil.z;
  float rut = (1.0 - smoothstep(0.0, 0.25, abs(fract(vnoise(p * 0.02) * 6.0 + dot(p, vec2(0.7, 0.7)) * 0.0) - 0.5))) ;
  col = mix(col, col * 0.75, road * 0.4);
  // скалы на крутизне
  float rock = smoothstep(0.32, 0.55, slope + (n1 - 0.5) * 0.2);
  float band = sin(vWPos.y * 0.9 + n1 * 6.0) * 0.5 + 0.5;
  vec3 rockC = mix(vec3(0.17, 0.17, 0.18), vec3(0.3, 0.29, 0.28), band) * (0.8 + 0.4 * n3);
  col = mix(col, rockC, rock);
  rough = mix(rough, 0.8, rock);
  // снег
  float snow = smoothstep(0.35, 0.75, vSoil.x + (n2 - 0.5) * 0.35) * (1.0 - rock * 0.8) + uStorm * 0.15 * (1.0 - mud);
  snow = clamp(snow, 0.0, 1.0);
  vec3 snowC = mix(vec3(0.78, 0.82, 0.88), vec3(0.92, 0.94, 0.97), n3);
  col = mix(col, snowC, snow);
  rough = mix(rough, 0.55, snow);
  // лёд озера
  float ice = vSoil.w;
  float crack = 1.0 - smoothstep(0.0, 0.035, abs(vnoise(p * 0.15) - 0.5)) ;
  vec3 iceC = mix(vec3(0.45, 0.6, 0.7), vec3(0.75, 0.85, 0.9), n1) * (1.0 - crack * 0.35);
  col = mix(col, iceC, ice);
  rough = mix(rough, 0.06, ice);
  diffuseColor.rgb *= col;
  gRough = rough;
  // микрорельеф
  float near = 1.0 - smoothstep(10.0, 70.0, dist);
  gN = bumpN(wn, p, 3.0, (0.18 + mud * 0.08) * near * (1.0 - ice) * (1.0 - snow * 0.6) * (1.0 - puddle));
  vec3 V = normalize(cameraPosition - vWPos), H = normalize(uLightDir + V);
  vec2 cell = floor(p * 50.0);
  gSpark = step(0.975, hash12(cell)) * pow(max(dot(gN, H), 0.0), 140.0) * snow * (1.0 - smoothstep(5.0, 30.0, dist)) * 3.0 * (1.0 - uNight * 0.85);
}`;

const JUNGLE = /* glsl */ `
{
  vec3 wn = normalize(vWN); vec2 p = vWPos.xz;
  float dist = length(vWPos - cameraPosition);
  float slope = 1.0 - wn.y;
  float n1 = fbm4(p * 0.04), n2 = vnoise(p * 0.35), n3 = vnoise(p * 2.2);
  vec3 grass = mix(vec3(0.05, 0.12, 0.02), vec3(0.11, 0.2, 0.035), smoothstep(0.3, 0.7, n1));
  grass = mix(grass, vec3(0.16, 0.18, 0.05), smoothstep(0.65, 0.9, n2) * 0.6);
  vec3 col = grass; float rough = 0.85;
  float mud = smoothstep(0.3, 0.7, vSoil.x + (n2 - 0.5) * 0.4);
  vec3 mudC = mix(vec3(0.12, 0.07, 0.035), vec3(0.2, 0.12, 0.06), n3);
  col = mix(col, mudC, mud); rough = mix(rough, 0.45, mud);
  float puddle = smoothstep(0.62, 0.72, vnoise(p * 0.2) * 0.7 + n2 * 0.3) * mud;
  col = mix(col, vec3(0.06, 0.05, 0.03), puddle * 0.6); rough = mix(rough, 0.06, puddle);
  float sand = smoothstep(0.3, 0.7, vSoil.y);
  col = mix(col, mix(vec3(0.55, 0.45, 0.3), vec3(0.7, 0.6, 0.42), n3), sand); rough = mix(rough, 0.9, sand);
  float rock = smoothstep(0.3, 0.55, slope + (n1 - 0.5) * 0.2) + vSoil.z;
  rock = clamp(rock, 0.0, 1.0);
  vec3 rockC = mix(vec3(0.18, 0.17, 0.14), vec3(0.32, 0.3, 0.25), n2) * (0.8 + 0.4 * n3);
  rockC = mix(rockC, vec3(0.08, 0.16, 0.04), smoothstep(0.5, 0.8, n1) * 0.6); // мох
  col = mix(col, rockC, rock); rough = mix(rough, 0.75, rock);
  diffuseColor.rgb *= col;
  gRough = rough;
  float near = 1.0 - smoothstep(10.0, 70.0, dist);
  gN = bumpN(wn, p, 3.0, 0.1 * near);
  gSpark = 0.0;
}`;

const MOSCOW = /* glsl */ `
{
  vec3 wn = normalize(vWN); vec2 p = vWPos.xz;
  float dist = length(vWPos - cameraPosition);
  float n1 = fbm4(p * 0.05), n2 = vnoise(p * 0.5), n3 = vnoise(p * 3.0);
  vec3 grass = mix(vec3(0.07, 0.13, 0.04), vec3(0.13, 0.17, 0.06), n1);
  vec3 col = grass; float rough = 0.9;
  float side = smoothstep(0.3, 0.7, vSoil.y);
  vec2 tile = fract(p * 1.4);
  float joint = (1.0 - smoothstep(0.0, 0.05, min(tile.x, tile.y))) * 0.25;
  vec3 sideC = mix(vec3(0.38, 0.36, 0.34), vec3(0.48, 0.46, 0.43), n3) * (1.0 - joint);
  col = mix(col, sideC, side); rough = mix(rough, 0.75, side);
  // брусчатка на площадях
  float plaza = vSoil.w;
  vec2 st = fract(p * vec2(4.0, 6.0) + vec2(floor(p.y * 6.0) * 0.5, 0.0));
  float stone = smoothstep(0.0, 0.08, min(min(st.x, 1.0 - st.x), min(st.y, 1.0 - st.y)));
  vec3 plazaC = mix(vec3(0.16, 0.15, 0.15), vec3(0.28, 0.26, 0.25), hash12(floor(p * vec2(4.0, 6.0)))) * (0.6 + 0.4 * stone);
  col = mix(col, plazaC, plaza); rough = mix(rough, 0.55, plaza);
  float road = smoothstep(0.3, 0.7, vSoil.x);
  vec3 asph = mix(vec3(0.07, 0.07, 0.075), vec3(0.11, 0.11, 0.115), n2) * (0.9 + 0.2 * n3);
  col = mix(col, asph, road); rough = mix(rough, 0.6, road);
  // мокрый асфальт в дождь
  rough = mix(rough, 0.15, uStorm * (road + plaza + side) * 0.8);
  col *= 1.0 - uStorm * 0.25 * (road + side);
  diffuseColor.rgb *= col;
  gRough = rough;
  float near = 1.0 - smoothstep(10.0, 60.0, dist);
  gN = bumpN(wn, p, 6.0, 0.12 * near * (1.0 - road * 0.7));
  gSpark = 0.0;
}`;

export function createGroundMaterial(world) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  const body = world === 'taiga' ? TAIGA : world === 'jungle' ? JUNGLE : MOSCOW;
  mat.onBeforeCompile = (shader) => {
    patchFog(shader);
    Object.assign(shader.uniforms, { uLightDir: atmo.uLightDir, uSunColor: atmo.uSunColor, uTime: atmo.uTime, uNight: atmo.uNight, uStorm: atmo.uStorm });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 soil;\nvarying vec3 vWPos;\nvarying vec3 vWN;\nvarying vec4 vSoil;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvWN = normalize(mat3(modelMatrix) * objectNormal);\nvSoil = soil;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + COMMON)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + body)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.directSpecular += gSpark * uSunColor;');
  };
  mat.customProgramCacheKey = () => 'ground-' + world;
  return mat;
}
