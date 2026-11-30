// Деревья-импосторы: настоящие 3D-деревья (Poly Haven), снятые в Blender с 8 сторон (цвет + нормали).
// В игре — плоскость, повёрнутая к камере, с выбором ближайшего вида, освещением по нормалям, тенями и ветром.
import * as THREE from 'three';
import { atmo, patchFog } from './atmosphere.js';

const VERT_HEAD = /* glsl */ `
attribute vec4 aInst;   // x, y, z, масштаб
attribute vec4 aExtra;  // поворот, снег, случайное число
attribute vec2 aUV;
uniform float uSize; uniform float uTime;
varying vec2 vUvA; varying vec2 vUvB; varying float vBlend;
varying vec3 vRight; varying vec3 vFwd; varying float vSnow; varying float vH;
vec2 cellUv(float k, vec2 uv) { return vec2((mod(k, 4.0) + uv.x) / 4.0, 1.0 - (floor(k / 4.0) + 1.0) * 0.5 + uv.y * 0.5); }
`;
const VERT_BODY = /* glsl */ `
  vec3 ip = aInst.xyz;
  float sc = aInst.w * uSize;
  vec3 toC = cameraPosition - ip; toC.y = 0.0;
  float Lc = length(toC);
  toC = Lc > 1e-3 ? toC / Lc : vec3(0.0, 0.0, 1.0);
  vec3 right = vec3(toC.z, 0.0, -toC.x);
  float a = atan(toC.x, toC.z) - aExtra.x;
  float f = mod(a / 6.2831853 * 8.0, 8.0);
  float k0 = floor(f), k1 = mod(k0 + 1.0, 8.0);
  vBlend = f - k0;
  vUvA = cellUv(k0, aUV); vUvB = cellUv(k1, aUV);
  float sway = sin(uTime * 1.1 + aExtra.z * 40.0) * 0.6 + sin(uTime * 2.3 + aExtra.z * 17.0) * 0.4;
  vec3 transformed = ip + right * (position.x * sc) + vec3(0.0, position.y * sc, 0.0);
  transformed.xz += vec2(0.7, 0.5) * sway * 0.012 * sc * position.y * position.y;
  vRight = right; vFwd = toC; vSnow = aExtra.y; vH = position.y;
`;

function makeGeometry() {
  const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  g.setAttribute('aUV', g.attributes.uv.clone());
  return g;
}

export class ImpostorKind {
  constructor(name, meta, col, nrm, opts = {}) {
    this.name = name;
    this.meta = meta;
    this.base = makeGeometry();
    const uniforms = { tCol: { value: col }, tNrm: { value: nrm }, uSize: { value: meta.size }, uTime: atmo.uTime };
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0 });
    if (opts.tint) mat.color.setRGB(...opts.tint);
    mat.onBeforeCompile = (s) => {
      patchFog(s);
      Object.assign(s.uniforms, uniforms, { uLightDir: atmo.uLightDir, uSunColor: atmo.uSunColor, uNight: atmo.uNight });
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
        .replace('#include <begin_vertex>', VERT_BODY);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tCol; uniform sampler2D tNrm; uniform vec3 uLightDir; uniform vec3 uSunColor; uniform float uNight;
varying vec2 vUvA; varying vec2 vUvB; varying float vBlend; varying vec3 vRight; varying vec3 vFwd; varying float vSnow; varying float vH;
vec3 gImpN; vec3 gImpC;`)
        .replace('#include <map_fragment>', `
          vec4 cA = texture2D(tCol, vUvA), cB = texture2D(tCol, vUvB);
          vec4 cc = mix(cA, cB, vBlend);
          if (cc.a < 0.5) discard;
          vec3 nv = mix(texture2D(tNrm, vUvA).rgb, texture2D(tNrm, vUvB).rgb, vBlend) * 2.0 - 1.0;
          gImpN = normalize(vRight * nv.x + vec3(0.0, 1.0, 0.0) * nv.y + vFwd * max(nv.z, 0.15));
          float sn = vSnow * smoothstep(0.2, 0.55, gImpN.y);
          gImpC = mix(cc.rgb, vec3(0.86, 0.89, 0.94), sn);
          diffuseColor.rgb *= gImpC;`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(gImpN, 0.0)).xyz);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          // листья на просвет против солнца
          float back = pow(max(dot(-vFwd, normalize(vec3(uLightDir.x, 0.0, uLightDir.z))), 0.0), 3.0) * smoothstep(0.0, 0.3, uLightDir.y + 0.1);
          totalEmissiveRadiance += gImpC * uSunColor * back * 0.25 * (1.0 - uNight) * smoothstep(0.15, 0.5, vH);`);
    };
    mat.customProgramCacheKey = () => 'impostor';
    this.mat = mat;

    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\n' + VERT_HEAD)
        .replace('#include <begin_vertex>', VERT_BODY);
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tCol; varying vec2 vUvA; varying vec2 vUvB; varying float vBlend;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (mix(texture2D(tCol, vUvA).a, texture2D(tCol, vUvB).a, vBlend) < 0.5) discard;');
    };
    depth.customProgramCacheKey = () => 'impostorDepth';
    this.depth = depth;
  }

  // list: [{x, y, z, h (высота, м), ry, snowy}]
  mesh(list) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = this.base.index;
    for (const k of ['position', 'uv', 'normal', 'aUV']) g.setAttribute(k, this.base.attributes[k]);
    const inst = new Float32Array(list.length * 4), ex = new Float32Array(list.length * 4);
    let mnx = 1e9, mny = 1e9, mnz = 1e9, mxx = -1e9, mxy = -1e9, mxz = -1e9, maxH = 0;
    list.forEach((p, i) => {
      inst.set([p.x, p.y, p.z, p.h / this.meta.height], i * 4);
      ex.set([p.ry || 0, p.snowy || 0, (Math.abs(Math.sin(p.x * 12.9898 + p.z * 78.233)) * 43758.5453) % 1, 0], i * 4);
      mnx = Math.min(mnx, p.x); mny = Math.min(mny, p.y); mnz = Math.min(mnz, p.z);
      mxx = Math.max(mxx, p.x); mxy = Math.max(mxy, p.y); mxz = Math.max(mxz, p.z);
      maxH = Math.max(maxH, p.h * this.meta.size / this.meta.height);
    });
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(inst, 4));
    g.setAttribute('aExtra', new THREE.InstancedBufferAttribute(ex, 4));
    g.instanceCount = list.length;
    const c = new THREE.Vector3((mnx + mxx) / 2, (mny + mxy) / 2 + maxH / 2, (mnz + mxz) / 2);
    g.boundingSphere = new THREE.Sphere(c, Math.hypot(mxx - mnx, mxy - mny + maxH, mxz - mnz) / 2 + maxH);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(mnx - maxH, mny, mnz - maxH), new THREE.Vector3(mxx + maxH, mxy + maxH, mxz + maxH));
    const m = new THREE.Mesh(g, this.mat);
    m.customDepthMaterial = this.depth;
    m.castShadow = true;
    m.receiveShadow = true;
    m.isImpostor = true;
    return m;
  }
}

export async function loadImpostor(name, renderer, opts) {
  const loader = new THREE.TextureLoader();
  const [meta, col, nrm] = await Promise.all([
    fetch(`./imp/${name}.json`).then((r) => r.json()),
    loader.loadAsync(`./imp/${name}_c.png`),
    loader.loadAsync(`./imp/${name}_n.png`),
  ]);
  col.colorSpace = THREE.SRGBColorSpace;
  const an = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  for (const t of [col, nrm]) { t.anisotropy = an; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; }
  return new ImpostorKind(name, meta, col, nrm, opts);
}
