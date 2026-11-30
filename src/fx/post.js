// Постобработка: MSAA, свечение (bloom), тонмаппинг, марево, виньетка, зерно, песок на стекле.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { N8AOPass } from 'n8ao';

const FinalShader = {
  uniforms: {
    tDiffuse: { value: null }, uTime: { value: 0 }, uHaze: { value: 0 }, uHorizon: { value: 0.5 },
    uVignette: { value: 0.32 }, uGrain: { value: 0.035 }, uSand: { value: 0 }, uAspect: { value: 1.7 }, uCA: { value: 0.0012 },
    uStorm: { value: 0 }, uSandTint: { value: new THREE.Color(0.75, 0.5, 0.25) },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float uTime, uHaze, uHorizon, uVignette, uGrain, uSand, uAspect, uCA, uStorm;
    uniform vec3 uSandTint;
    varying vec2 vUv;
    float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(h12(i), h12(i + vec2(1, 0)), u.x), mix(h12(i + vec2(0, 1)), h12(i + vec2(1, 1)), u.x), u.y); }
    void main(){
      vec2 uv = vUv;
      // марево над горизонтом
      float band = exp(-pow((uv.y - uHorizon) * 11.0, 2.0));
      uv.x += (vn(vec2(uv.x * 30.0, uv.y * 90.0 - uTime * 3.0)) - 0.5) * uHaze * band;
      uv.y += (vn(vec2(uv.x * 25.0 + 4.0, uv.y * 70.0 - uTime * 2.4)) - 0.5) * uHaze * band * 0.6;
      // песок на стекле — лёгкое искажение
      vec2 sp = vUv * vec2(uAspect, 1.0);
      float grit = vn(sp * 90.0) * vn(sp * 13.0 + 3.0);
      uv += (vec2(vn(sp * 40.0), vn(sp * 40.0 + 9.0)) - 0.5) * 0.004 * uSand;
      vec2 dir = (uv - 0.5);
      float r = length(dir);
      vec3 col;
      col.r = texture2D(tDiffuse, uv + dir * uCA * r * 2.0).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - dir * uCA * r * 2.0).b;
      // цветокоррекция: тёплые света, чуть плотнее тени
      float l = dot(col, vec3(0.299, 0.587, 0.114));
      col = mix(vec3(l), col, 1.08);
      col = col * (1.0 + vec3(0.03, 0.01, -0.03) * smoothstep(0.4, 1.0, l));
      // песок на стекле
      float s = smoothstep(0.55, 0.95, grit + r * 0.25) * uSand;
      col = mix(col, uSandTint * (0.6 + 0.6 * l), s * 0.75);
      col = mix(col, col * uSandTint * 1.3, uSand * 0.25);
      // виньетка и зерно
      col *= 1.0 - uVignette * smoothstep(0.35, 0.95, r * (1.0 + uStorm * 0.4));
      col += (h12(vUv * 1000.0 + fract(uTime) * 100.0) - 0.5) * uGrain;
      gl_FragColor = vec4(col, 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality.msaa });
    this.composer = new EffectComposer(renderer, rt);
    if (quality.ao) {
      // рендер сцены + мягкое затенение в углах и под объектами (ambient occlusion)
      const ao = new N8AOPass(scene, camera, size.x, size.y);
      Object.assign(ao.configuration, { aoRadius: 2.2, distanceFalloff: 1.2, intensity: 2.6, halfRes: !!quality.aoHalf, gammaCorrection: false, aoSamples: quality.aoHalf ? 12 : 16, denoiseSamples: 8, denoiseRadius: 10 });
      ao.beautyRenderTarget.samples = quality.msaa;
      this.composer.addPass(ao);
      this.ao = ao;
    } else this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.45, 0.55, 0.92);
    this.bloom.enabled = quality.bloom;
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.final = new ShaderPass(FinalShader);
    this.composer.addPass(this.final);
    this.u = this.final.uniforms;
  }

  setSize(w, h) {
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.u.uAspect.value = w / h;
  }

  render(dt) { this.u.uTime.value += dt; this.composer.render(dt); }
}
