// Воркер: считает геометрию чанков рельефа, чтобы не тормозить главный поток.
import { terrainSample, setWorld, soilChannels } from './height.js';

const soil = { gravel: 0, rock: 0, snow: 0, mud: 0, road: 0, grass: 0, wet: 0, side: 0 };

self.onmessage = (e) => {
  setWorld(e.data.world || 'desert');
  if (e.data.type === 'phys') {
    const { key, x0, z0, size, n } = e.data;
    const h = new Float32Array((n + 1) * (n + 1));
    const step = size / n;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) h[i + j * (n + 1)] = terrainSample(x0 + j * step, z0 + i * step, null);
    self.postMessage({ type: 'phys', key, h }, [h.buffer]);
    return;
  }
  const { key, x0, z0, size, n } = e.data;
  const step = size / n;
  const W = n + 3;
  const hs = new Float32Array(W * W);
  const V = (n + 1) * (n + 1);
  const VS = V + 4 * (n + 1);
  const pos = new Float32Array(VS * 3);
  const nor = new Float32Array(VS * 3);
  const soilA = new Float32Array(VS * 4);
  for (let j = 0; j < W; j++) {
    for (let i = 0; i < W; i++) {
      const inner = i >= 1 && j >= 1 && i <= n + 1 && j <= n + 1;
      const h = terrainSample(x0 + (i - 1) * step, z0 + (j - 1) * step, inner ? soil : null);
      hs[j * W + i] = h;
      if (inner) {
        const v = (j - 1) * (n + 1) + (i - 1);
        soilChannels(soil, soilA, v * 4);
      }
    }
  }
  let minY = Infinity, maxY = -Infinity;
  for (let j = 0; j <= n; j++) {
    for (let i = 0; i <= n; i++) {
      const v = j * (n + 1) + i;
      const c = (j + 1) * W + (i + 1);
      const h = hs[c];
      pos[v * 3] = i * step; pos[v * 3 + 1] = h; pos[v * 3 + 2] = j * step;
      if (h < minY) minY = h; if (h > maxY) maxY = h;
      const nx = hs[c - 1] - hs[c + 1], nz = hs[c - W] - hs[c + W], ny = 2 * step;
      const l = Math.hypot(nx, ny, nz);
      nor[v * 3] = nx / l; nor[v * 3 + 1] = ny / l; nor[v * 3 + 2] = nz / l;
    }
  }
  // юбки по краям чанка — прячут щели между уровнями детализации
  const drop = step * 1.2 + 2;
  const edges = [
    (k) => k,                          // z = 0
    (k) => n * (n + 1) + k,            // z = max
    (k) => k * (n + 1),                // x = 0
    (k) => k * (n + 1) + n,            // x = max
  ];
  let w = V;
  for (let e2 = 0; e2 < 4; e2++) {
    for (let k = 0; k <= n; k++, w++) {
      const src = edges[e2](k);
      pos[w * 3] = pos[src * 3]; pos[w * 3 + 1] = pos[src * 3 + 1] - drop; pos[w * 3 + 2] = pos[src * 3 + 2];
      nor[w * 3] = nor[src * 3]; nor[w * 3 + 1] = nor[src * 3 + 1]; nor[w * 3 + 2] = nor[src * 3 + 2];
      for (let q = 0; q < 4; q++) soilA[w * 4 + q] = soilA[src * 4 + q];
    }
  }
  self.postMessage({ key, n, pos, nor, soil: soilA, minY: minY - drop, maxY }, [pos.buffer, nor.buffer, soilA.buffer]);
};
