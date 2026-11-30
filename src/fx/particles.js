// Частицы на GPU: пыль из-под колёс, выхлоп нитро, песчаная буря.
import * as THREE from 'three';
import { atmo } from '../world/atmosphere.js';
import { GLSL_NOISE, GLSL_FOG } from '../world/glsl.js';

const dustVert = /* glsl */ `
attribute vec3 aVel; attribute vec4 aInfo; // birth, life, size, seed
uniform float uTime; uniform float uPixel; uniform vec3 uWind;
varying float vAlpha; varying float vSeed; varying vec3 vFogWorld; varying float vAge;
void main(){
  float age = uTime - aInfo.x;
  float t = clamp(age / aInfo.y, 0.0, 1.0);
  vAge = t;
  vec3 p = position + aVel * (1.0 - exp(-age * 1.6)) / 1.6 + uWind * age * 0.6 + vec3(0.0, age * 0.35, 0.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = aInfo.z * (0.6 + t * 2.2);
  gl_PointSize = size * uPixel / max(-mv.z, 0.1);
  vAlpha = (age < 0.0 || age > aInfo.y) ? 0.0 : smoothstep(0.0, 0.08, t) * (1.0 - t) * (1.0 - t);
  vSeed = aInfo.w;
  vFogWorld = transpose(mat3(viewMatrix)) * mv.xyz;
}`;
const dustFrag = /* glsl */ `
uniform vec3 uColor; uniform vec3 uLightCol; uniform vec3 uAmb; uniform float uOpacity;
uniform vec3 uFogColor; uniform float uFogDensity; uniform vec3 uSunDir; uniform vec3 uFogGlow;
varying float vAlpha; varying float vSeed; varying vec3 vFogWorld; varying float vAge;
${GLSL_NOISE}
${GLSL_FOG}
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c) * 2.0;
  float n = vnoise(gl_PointCoord * 4.0 + vSeed * 13.0) * 0.5 + vnoise(gl_PointCoord * 9.0 - vSeed * 7.0) * 0.5;
  float a = smoothstep(1.0, 0.2, r + (n - 0.5) * 0.6) * vAlpha * uOpacity;
  if (a < 0.003) discard;
  vec3 col = uColor * (uAmb + uLightCol * (0.55 + 0.45 * (1.0 - c.y))) ;
  col = applyAtmoFog(col, vFogWorld, uFogColor, uFogDensity, uSunDir, uFogGlow);
  gl_FragColor = vec4(col, a);
}`;

export class DustSystem {
  constructor(scene, max = 4000, opts = {}) {
    this.max = max;
    this.cursor = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.info = new Float32Array(max * 4);
    for (let i = 0; i < max; i++) this.info[i * 4] = -1000;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aVel', new THREE.BufferAttribute(this.vel, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aInfo', new THREE.BufferAttribute(this.info, 4).setUsage(THREE.DynamicDrawUsage));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.uniforms = {
      uTime: { value: 0 }, uPixel: { value: 600 }, uWind: { value: new THREE.Vector3() },
      uColor: { value: new THREE.Color(opts.color ?? 0xc89a6a) }, uLightCol: { value: new THREE.Color(1, 1, 1) },
      uAmb: { value: new THREE.Color(0.3, 0.3, 0.3) }, uOpacity: { value: opts.opacity ?? 0.5 },
      uFogColor: atmo.uFogColor, uFogDensity: atmo.uFogDensity, uSunDir: atmo.uSunDir, uFogGlow: atmo.uFogGlow,
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: dustVert, fragmentShader: dustFrag,
      transparent: true, depthWrite: false, blending: opts.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    scene.add(this.points);
    this.geo = g;
    this.dirtyFrom = max; this.dirtyTo = 0;
    this.time = 0;
  }

  emit(x, y, z, vx, vy, vz, life, size) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.info[i * 4] = this.time; this.info[i * 4 + 1] = life; this.info[i * 4 + 2] = size; this.info[i * 4 + 3] = Math.random();
    this.dirtyFrom = Math.min(this.dirtyFrom, i); this.dirtyTo = Math.max(this.dirtyTo, i + 1);
    if (i === this.max - 1) this.wrapped = true;
  }

  update(dt, pixelScale, lightCol, ambCol, wind) {
    this.time += dt;
    this.uniforms.uTime.value = this.time;
    this.uniforms.uPixel.value = pixelScale;
    this.uniforms.uLightCol.value.copy(lightCol);
    this.uniforms.uAmb.value.copy(ambCol);
    if (wind) this.uniforms.uWind.value.copy(wind);
    if (this.dirtyTo > this.dirtyFrom) {
      for (const name of ['position', 'aVel', 'aInfo']) {
        const a = this.geo.attributes[name];
        a.clearUpdateRanges();
        a.addUpdateRange(this.dirtyFrom * a.itemSize, (this.dirtyTo - this.dirtyFrom) * a.itemSize);
        a.needsUpdate = true;
      }
      this.dirtyFrom = this.max; this.dirtyTo = 0;
    }
  }
}

// ---------------- песчаная буря вокруг камеры ----------------
const stormVert = /* glsl */ `
attribute vec4 aRand;
uniform float uTime; uniform vec3 uCam; uniform vec3 uWind; uniform float uBox; uniform float uPixel; uniform float uStorm; uniform float uFall; uniform float uSize;
varying float vAlpha; varying vec3 vFogWorld; varying float vR;
void main(){
  vec3 p = position + uWind * uTime * (0.7 + aRand.x * 0.6) - vec3(0.0, uFall * uTime * (0.8 + aRand.y * 0.4), 0.0);
  p.y += sin(uTime * (1.0 + aRand.y) + aRand.z * 6.28) * 1.5;
  vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
  rel.y = mod(p.y - uCam.y + uBox * 0.25, uBox * 0.5) - uBox * 0.25;
  vec3 wp = uCam + rel;
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  gl_Position = projectionMatrix * mv;
  float d = length(rel);
  gl_PointSize = min(18.0, (0.03 + aRand.w * 0.07) * uSize * uPixel / max(-mv.z, 0.3));
  vAlpha = uStorm * smoothstep(uBox * 0.5, uBox * 0.2, d) * smoothstep(0.5, 2.0, d);
  vFogWorld = wp - cameraPosition;
  vR = aRand.w;
}`;
const stormFrag = /* glsl */ `
uniform vec3 uColor;
varying float vAlpha; varying float vR;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float a = smoothstep(0.5, 0.1, length(c)) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(uColor * (0.55 + vR * 0.3), a * 0.7);
}`;

// большие клубы пыли — плоские спрайты
const cloudVert = /* glsl */ `
attribute vec4 aRand;
uniform float uTime; uniform vec3 uCam; uniform vec3 uWind; uniform float uBox; uniform float uStorm;
varying vec2 vUv; varying float vAlpha; varying float vSeed; varying vec3 vFogWorld;
void main(){
  vec3 base = vec3(aRand.x, 0.0, aRand.y) * uBox + uWind * uTime * (0.8 + aRand.z * 0.4);
  vec3 rel = mod(base - uCam + uBox * 0.5, uBox) - uBox * 0.5;
  vec3 c = vec3(uCam.x + rel.x, uCam.y - 4.0 + aRand.w * 14.0, uCam.z + rel.z);
  float s = 22.0 + aRand.w * 30.0;
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 wp = c + (right * position.x + up * position.y * 0.6) * s;
  vUv = position.xy + 0.5;
  float d = length(rel.xz);
  vAlpha = uStorm * smoothstep(uBox * 0.5, uBox * 0.25, d) * smoothstep(4.0, 25.0, length(c - cameraPosition));
  vSeed = aRand.z;
  vFogWorld = wp - cameraPosition;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}`;
const cloudFrag = /* glsl */ `
uniform vec3 uColor; uniform float uTime;
varying vec2 vUv; varying float vAlpha; varying float vSeed;
${GLSL_NOISE}
void main(){
  vec2 p = vUv - 0.5;
  float n = fbm4(vUv * 3.0 + vSeed * 20.0 + vec2(uTime * 0.05, 0.0));
  float a = smoothstep(0.5, 0.05, length(p) + (n - 0.5) * 0.4) * vAlpha * 0.32;
  if (a < 0.004) discard;
  gl_FragColor = vec4(uColor * (0.62 + n * 0.45), a);
}`;

export class StormSystem {
  constructor(scene, count = 12000, clouds = 60) {
    const box = 70;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(count * 3), r = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      p[i * 3] = Math.random() * 1000; p[i * 3 + 1] = Math.random() * 1000; p[i * 3 + 2] = Math.random() * 1000;
      r[i * 4] = Math.random(); r[i * 4 + 1] = Math.random(); r[i * 4 + 2] = Math.random(); r[i * 4 + 3] = Math.random();
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    g.setAttribute('aRand', new THREE.BufferAttribute(r, 4));
    this.uniforms = {
      uTime: atmo.uTime, uCam: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector3() },
      uBox: { value: box }, uPixel: { value: 600 }, uStorm: atmo.uStorm, uColor: { value: new THREE.Color(0.6, 0.4, 0.22) }, uFall: { value: 0 }, uSize: { value: 1 },
    };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({
      uniforms: this.uniforms, vertexShader: stormVert, fragmentShader: stormFrag, transparent: true, depthWrite: false,
    }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    scene.add(this.points);

    const cg = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 1);
    cg.index = plane.index;
    cg.setAttribute('position', plane.attributes.position);
    const cr = new Float32Array(clouds * 4);
    for (let i = 0; i < clouds * 4; i++) cr[i] = Math.random();
    cg.setAttribute('aRand', new THREE.InstancedBufferAttribute(cr, 4));
    cg.instanceCount = clouds;
    this.cloudUniforms = {
      uTime: atmo.uTime, uCam: this.uniforms.uCam, uWind: this.uniforms.uWind, uBox: { value: 260 },
      uStorm: atmo.uStorm, uColor: this.uniforms.uColor,
    };
    this.clouds = new THREE.Mesh(cg, new THREE.ShaderMaterial({
      uniforms: this.cloudUniforms, vertexShader: cloudVert, fragmentShader: cloudFrag, transparent: true, depthWrite: false,
    }));
    this.clouds.frustumCulled = false;
    this.clouds.renderOrder = 4;
    scene.add(this.clouds);
  }

  setKind(kind) {
    this.kind = kind;
    this.uniforms.uFall.value = kind === 'rain' ? 16 : kind === 'snow' ? 1.6 : 0;
    this.uniforms.uSize.value = kind === 'rain' ? 0.45 : kind === 'snow' ? 0.9 : 1;
  }

  update(cam, wind, pixel, color) {
    this.uniforms.uCam.value.copy(cam);
    this.uniforms.uWind.value.copy(wind);
    this.uniforms.uPixel.value = pixel;
    this.uniforms.uColor.value.copy(color);
    const vis = atmo.uStorm.value > 0.01;
    this.points.visible = vis; this.clouds.visible = vis;
  }
}
