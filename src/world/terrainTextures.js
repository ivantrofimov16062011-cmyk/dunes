// Загрузка фото-текстур земли (Poly Haven, CC0) в массивы текстур: цвет, нормали, маска (шероховатость/AO/высота).
import * as THREE from 'three';

// слои каждого мира — порядок важен для шейдера (см. groundMaterial.js)
export const LAYERS = {
  desert: ['sand_01', 'dry_ground_rocks', 'rock_face_03'],
  taiga: ['forest_ground_04', 'mud_forest', 'brown_mud_02', 'rock_boulder_dry', 'snow_01'],
  jungle: ['leafy_grass', 'mud_forest', 'coast_sand_01', 'aerial_rocks_02', 'forest_ground_04'],
  moscow: ['asphalt_02', 'pavement_03', 'leafy_grass', 'square_cobblestone'],
};

const SIZE = 1024;

async function pixels(url, size) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`текстура ${url}: ${res.status}`);
  const bmp = await createImageBitmap(await res.blob());
  const cv = new OffscreenCanvas(size, size);
  const cx = cv.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bmp, 0, 0, size, size);
  bmp.close?.();
  return cx.getImageData(0, 0, size, size).data;
}

function arrayTex(data, n, size, srgb, aniso) {
  const t = new THREE.DataArrayTexture(data, size, size, n);
  t.format = THREE.RGBAFormat;
  t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// quality.texSize: 512 на слабых настройках, 1024 — на средних и выше
export async function loadTerrainTextures(world, renderer, quality = {}, onProgress = () => {}) {
  const ids = LAYERS[world] || LAYERS.desert;
  const size = quality.texSize || SIZE;
  const n = ids.length, L = size * size * 4;
  const alb = new Uint8Array(L * n), nrm = new Uint8Array(L * n), msk = new Uint8Array(L * n);
  const means = [];
  let done = 0;
  await Promise.all(ids.map(async (id, i) => {
    const [a, nn, m] = await Promise.all(['a', 'n', 'm'].map((k) => pixels(`./tex/${id}_${k}.jpg`, size)));
    alb.set(a, L * i); nrm.set(nn, L * i); msk.set(m, L * i);
    // средний цвет слоя (линейный) — для подкраски
    let r = 0, g = 0, b = 0;
    const s2l = (v) => Math.pow(v / 255, 2.2);
    for (let k = 0; k < L; k += 4 * 64) { r += s2l(a[k]); g += s2l(a[k + 1]); b += s2l(a[k + 2]); }
    const c = L / (4 * 64);
    means[i] = new THREE.Vector3(r / c, g / c, b / c);
    onProgress(++done / n);
  }));
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return {
    count: n,
    alb: arrayTex(alb, n, size, true, aniso),
    nrm: arrayTex(nrm, n, size, false, aniso),
    msk: arrayTex(msk, n, size, false, aniso),
    means,
  };
}
