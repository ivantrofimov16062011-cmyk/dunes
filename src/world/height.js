// Диспетчер миров: все модули берут рельеф, поверхность и пропсы через этот файл.
// Активный мир выбирается один раз при загрузке (и в воркере — по сообщению).
import * as desert from '../worlds/desert.js';
import * as taiga from '../worlds/taiga.js';
import * as jungle from '../worlds/jungle.js';
import * as moscow from '../worlds/moscow.js';

export const WORLD_MODULES = { desert, taiga, jungle, moscow };
let W = desert;
export let worldId = 'desert';

export const LANDMARKS = [...desert.LANDMARKS];
export const PROP_CELL = 32;
export const SURFACE = desert.SURFACE;
export { smoothstep } from '../worlds/desert.js';

export function setWorld(id) {
  if (!WORLD_MODULES[id]) id = 'desert';
  if (id === worldId && W === WORLD_MODULES[id]) return;
  worldId = id;
  W = WORLD_MODULES[id];
  LANDMARKS.length = 0;
  LANDMARKS.push(...W.LANDMARKS);
}

export const terrainSample = (x, z, s) => W.terrainSample(x, z, s);
export const heightAt = (x, z) => W.heightAt(x, z);
export const landmarkBaseY = (id) => W.landmarkBaseY(id);
export const surfaceOf = (s) => W.surfaceOf(s);
export const soilChannels = (s, out, o) => W.soilChannels(s, out, o);
export const propsInCell = (cx, cz) => W.propsInCell(cx, cz);
export const collidersInCell = (cx, cz) => W.collidersInCell(cx, cz);
export const waters = () => W.waters();
export const oasisWater = () => (W.oasisWater ? W.oasisWater() : W.waters()[0] || { x: 1e9, z: 1e9, y: -1e9, r: 0 });
export const rocksInCell = (cx, cz) => (W.rocksInCell ? W.rocksInCell(cx, cz) : []);
export const bushesInCell = (cx, cz) => (W.bushesInCell ? W.bushesInCell(cx, cz) : []);
export const spawnPoint = () => W.spawn;
export const windDir = () => W.windDir;
export const world = () => W;
// совместимость со старым кодом
export const WIND_X = desert.WIND_X, WIND_Z = desert.WIND_Z;
