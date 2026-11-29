// Общие GLSL-функции.
export const GLSL_NOISE = /* glsl */ `
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float hash13(vec3 p3){ p3 = fract(p3 * 0.1031); p3 += dot(p3, p3.zyx + 31.32); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm4(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

// Общий туман с подсветкой от солнца (воздушная перспектива).
export const GLSL_FOG = /* glsl */ `
vec3 applyAtmoFog(vec3 col, vec3 toFrag, vec3 fogCol, float density, vec3 sunDir, vec3 glow){
  float d = length(toFrag);
  vec3 v = toFrag / max(d, 1e-4);
  float f = 1.0 - exp(-pow(density * d, 1.6));
  // в небо смотрим — туман тоньше
  f *= mix(1.0, 0.55, clamp(v.y * 2.0, 0.0, 1.0));
  vec3 fc = fogCol + glow * pow(max(dot(v, sunDir), 0.0), 6.0);
  return mix(col, fc, clamp(f, 0.0, 1.0));
}
`;
