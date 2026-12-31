// ================= 冒险大地图 =================
import * as THREE from 'three';
import { UNITS, MAP, MINES, ARTIFACTS, SKILLS } from './config.js';
import { DIFF } from './difficulty.js';
import { makeNoise, fbm, rand, randInt, choice, clamp, Tweens, easeLinear, makeTextSprite, sfx, MinHeap, disposeObject3D, tiltNode } from './utils.js';
import { createHero, createCastle, createMine, createUnit, createLandmark, makePickup, makeArtifact } from './assets/factory.js';
import {
  makeDetailTexture, makeWaterTexture, makeCloudSprite, makeGlowSprite, makeMoonSprite, makeSkyMaterial, makeSoftParticleTexture,
  makeEnvBarkTextures, makeEnvFoliageTextures, makeEnvCliffTextures, makeEnvSnowTextures,
  makeEnvAshlarTextures, makeEnvTimberTextures, makeEnvFabricTextures,
} from './textures.js';
import { makeOceanMaterial, makeAtmosphereSkyMaterial, bakeShoreDistanceTexture } from './shaders.js';
import { playRigAnim, updateRigAnim } from './assets/rigging.js';
import { LANDMARKS, MERCENARY_POOL, ARTIFACTS_FULL, ARTIFACT_SETS, SCENARIOS } from './content.js';
import { getRegionAt } from './regions.js';
import { getLang, unitName } from './i18n.js';
import { bakeStaticGroup, getSharedMaterial, pruneTinyShadowCasters } from './perf_utils.js';

// Wave 71：大地图 3D 浮标双语本地化表（独立运行 world.build() 时 EN 零中文残留，同时保持 data.name 与存档/确定性 100% 兼容）
const WORLD_MINE_EN = { sawmill: 'Sawmill', ore: 'Ore Pit', gold: 'Gold Mine' };
const WORLD_PICKUP_EN = { gold: 'Gold', wood: 'Wood', ore: 'Ore', chest: 'Chest' };
const WORLD_LANDMARK_EN = {
  grail_site: '★ Holy Grail ★',
  obelisk: 'Obelisk',
  windmill: 'Windmill',
  well: 'Magic Well',
  stables: 'Stables',
  tower: 'Watchtower',
  arena: 'Arena',
  shrine: 'Shrine',
  witch_hut: 'Witch Hut',
  dwelling_archer: 'Archery',
  dwelling_griffin: 'Griffin Cliff',
  dwelling_swordsman: 'Barracks',
  mercenary_camp: 'Merc Camp',
  portal_a: 'South Portal',
  portal_b: 'North Portal',
  vault: 'Lost Vault',
  university: 'University',
  dragon_utopia: 'Dragon Utopia',
  seer_hut: 'Seer Hut',
  library: 'Library',
  rally_flag: 'Rally Flag',
  lighthouse: 'Lighthouse',
  mana_vortex: 'Mana Vortex',
};
const WORLD_ARTIFACT_EN = {
  sword: 'Sword of Might',
  shield: 'Shield of Ward',
  boots: 'Boots of Speed',
  book: 'Tome of Magic',
  dragon_blade: 'Dragon Blade',
  titan_cuirass: "Titan's Cuirass",
  crown_kings: 'Crown of Kings',
  ring_haste: 'Ring of Haste',
  amulet_mana: 'Astral Amulet',
  clover_luck: 'Four-Leaf Clover',
  lion_banner: 'Lion Banner',
  dragon_scale: 'Dragon Scale Shield',
  staff_archmage: 'Archmage Staff',
  wind_cloak: 'Gale Cloak',
  halo_angel: 'Seraph Halo',
  chalice_dawn: 'Dawn Chalice',
  elven_bow: 'Elven Longbow',
  quiver_eternal: 'Eternal Quiver',
};
const WORLD_NAME_EN = {
  '我方英雄': 'Ally Hero',
  '副英雄': 'Ally Scout',
  '王国城堡': 'Kingdom Castle',
  '敌方城堡': 'Enemy Castle',
  '暗影要塞': 'Dread Citadel',
  '血棘堡垒': 'Thorn Keep',
  '黑龙巢穴': 'Dragon Lair',
  '黑暗骑士': 'Dark Knight',
  '亡灵巫师': 'Necromancer',
  '野蛮人王': 'Barbarian King',
  '暗影领主': 'Shadow Lord',
  '光复要塞': 'Liberated Fort',
};
function localizeWorldName(zhOrRaw, fallbackEn = '') {
  if (getLang() !== 'en') return zhOrRaw || '';
  if (!zhOrRaw) return fallbackEn;
  if (WORLD_NAME_EN[zhOrRaw]) return WORLD_NAME_EN[zhOrRaw];
  if (zhOrRaw.startsWith('光复 · ')) {
    const rest = zhOrRaw.slice(5);
    return `Liberated · ${WORLD_NAME_EN[rest] || 'Fortress'}`;
  }
  if (/[\u4e00-\u9fff]/.test(zhOrRaw)) return fallbackEn || 'Outpost';
  return zhOrRaw;
}
function isWorldCbMode() {
  return typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
}
function mapWorldIntentColor(intentHex, cbMode) {
  if (!cbMode) return intentHex;
  if (intentHex === 0xef4444 || intentHex === 0xff5a4a || intentHex === 0xf43f5e) return 0xd55e00;
  if (intentHex === 0xfde047 || intentHex === 0xfbbf24) return 0x56b4e9;
  return 0x009e73;
}
function mapWorldFxColor(hex, cbMode) {
  if (!cbMode || typeof hex !== 'number' || !Number.isFinite(hex)) return hex;
  if (hex === 0xef4444 || hex === 0xdc2626 || hex === 0xff5a4a || hex === 0xf43f5e || hex === 0xdc444c || hex === 0xf87171 || hex === 0xff4d6d) return 0xd55e00;
  if (hex === 0x4ade80 || hex === 0x22c55e || hex === 0x10b981 || hex === 0x6ee7b7 || hex === 0x34d399) return 0x56b4e9;
  if (hex === 0xc084fc || hex === 0xa855f7 || hex === 0xd946ef) return 0xcc79a7;
  if (hex === 0x38bdf8 || hex === 0x60a5fa || hex === 0x3b82f6) return 0x56b4e9;
  if (hex === 0xfde047 || hex === 0xffd76b || hex === 0xfbbf24 || hex === 0xfef08a || hex === 0xf59e0b) return 0xf0e442;
  return hex;
}
function getMineFlagPalette(faction, cbMode) {
  if (faction === 'enemy') {
    return cbMode ? { cloth: 0xd55e00, finial: 0xfdba74 } : { cloth: 0xef4444, finial: 0xf59e0b };
  }
  return cbMode ? { cloth: 0x56b4e9, finial: 0xf0e442 } : { cloth: 0x3b82f6, finial: 0xfde047 };
}
function clonePlainData(val) {
  if (val === null || val === undefined || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(clonePlainData);
  const out = {};
  for (const k of Object.keys(val)) {
    const v = val[k];
    if (typeof v === 'function') continue;
    out[k] = clonePlainData(v);
  }
  return out;
}

// 日夜循环（秒/周期）与关键帧（明朗白昼 / 琥珀玫金晚霞黄昏 / 清辉银靛星夜，严保陆地与主城通透明晰）
const DAY_LEN = 240;
const SKY_KEYS = [
  { t: 0.0,  top: 0x081230, hor: 0x1e3870, sunI: 0.68, hemiI: 0.92, fog: 0x152954, sunC: 0xd0e6ff, hemiSky: 0x9ac2ff, hemiGnd: 0x5c769c, rimC: 0xb6d8ff, rimI: 0.84, star: 1,    cloud: 0.24, cloudC: 0x86a4d8, shadowC: 0x162244, shadowOpMul: 0.00, snowC: 0xc6e0fc, snowEm: 0x6498de, snowEmI: 0.18, flurryC: 0xabd4ff, surfC: 0xb8daf8, surfA: 0.90, glow: 0.26 },
  { t: 0.22, top: 0x4676c4, hor: 0xf7be8e, sunI: 1.18, hemiI: 0.88, fog: 0xdab290, sunC: 0xffd096, hemiSky: 0xfde2c8, hemiGnd: 0x5c5848, rimC: 0xb9c8ff, rimI: 0.56, star: 0,    cloud: 0.80, cloudC: 0xffd8b4, shadowC: 0x3b2c4e, shadowOpMul: 0.65, snowC: 0xffe4d6, snowEm: 0xffad85, snowEmI: 0.14, flurryC: 0xffdec4, surfC: 0xffe0be, surfA: 0.98, glow: 0.84 },
  { t: 0.35, top: 0x2c78d4, hor: 0xaad8f5, sunI: 1.58, hemiI: 1.16, fog: 0x8cc2eb, sunC: 0xfff5de, hemiSky: 0xcfe8ff, hemiGnd: 0x526b4e, rimC: 0x9ecaff, rimI: 0.48, star: 0,    cloud: 0.96, cloudC: 0xfffcf2, shadowC: 0x1a345a, shadowOpMul: 1.00, snowC: 0xe2ecf6, snowEm: 0x000000, snowEmI: 0.00, flurryC: 0xffffff, surfC: 0xe8fbfc, surfA: 1.00, glow: 0.45 },
  { t: 0.68, top: 0x2c78d4, hor: 0xaad8f5, sunI: 1.58, hemiI: 1.16, fog: 0x8cc2eb, sunC: 0xfff5de, hemiSky: 0xcfe8ff, hemiGnd: 0x526b4e, rimC: 0x9ecaff, rimI: 0.48, star: 0,    cloud: 0.96, cloudC: 0xfffcf2, shadowC: 0x1a345a, shadowOpMul: 1.00, snowC: 0xe2ecf6, snowEm: 0x000000, snowEmI: 0.00, flurryC: 0xffffff, surfC: 0xe8fbfc, surfA: 1.00, glow: 0.45 },
  { t: 0.80, top: 0x3b2c6e, hor: 0xf99964, sunI: 1.36, hemiI: 1.24, fog: 0xdc9982, sunC: 0xffba70, hemiSky: 0xe6d2fa, hemiGnd: 0x948496, rimC: 0xffd0cc, rimI: 0.88, star: 0.18, cloud: 0.84, cloudC: 0xffad7c, shadowC: 0x624468, shadowOpMul: 0.32, snowC: 0xffd4c8, snowEm: 0xff8e6c, snowEmI: 0.25, flurryC: 0xffc6b2, surfC: 0xffc89a, surfA: 1.06, glow: 1.06 },
  { t: 0.92, top: 0x081230, hor: 0x1e3870, sunI: 0.68, hemiI: 0.92, fog: 0x152954, sunC: 0xd0e6ff, hemiSky: 0x9ac2ff, hemiGnd: 0x5c769c, rimC: 0xb6d8ff, rimI: 0.84, star: 1,    cloud: 0.24, cloudC: 0x86a4d8, shadowC: 0x162244, shadowOpMul: 0.00, snowC: 0xc6e0fc, snowEm: 0x6498de, snowEmI: 0.18, flurryC: 0xabd4ff, surfC: 0xb8daf8, surfA: 0.90, glow: 0.26 },
  { t: 1.0,  top: 0x081230, hor: 0x1e3870, sunI: 0.68, hemiI: 0.92, fog: 0x152954, sunC: 0xd0e6ff, hemiSky: 0x9ac2ff, hemiGnd: 0x5c769c, rimC: 0xb6d8ff, rimI: 0.84, star: 1,    cloud: 0.24, cloudC: 0x86a4d8, shadowC: 0x162244, shadowOpMul: 0.00, snowC: 0xc6e0fc, snowEm: 0x6498de, snowEmI: 0.18, flurryC: 0xabd4ff, surfC: 0xb8daf8, surfA: 0.90, glow: 0.26 },
];

const { W: MW, H: MH, TILE } = MAP;
const key = (x, y) => x + ',' + y;

// Wave 68：确定性 32-bit FNV-1a 种子哈希 + Mulberry32 PRNG，确保同一 (mapSeed, scenario) 生成 100% 比特一致的地形、驿道、地标与守卫布局
function hashSeedStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h || 0x9e3779b9;
}
function makeMulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 模块级复用的临时四元数与向量（零每帧 GC，用于野怪警戒平滑转向、悬停地贴法线对齐与港湾帆船轻摇）
const _UP_AXIS = new THREE.Vector3(0, 1, 0);
const _TMP_QUAT = new THREE.Quaternion();
const _TMP_VEC = new THREE.Vector3();
const _GND_NORMAL = new THREE.Vector3(0, 1, 0);
const _GND_INV_QUAT = new THREE.Quaternion();
const _PARTICLE_COL_TARGET = new THREE.Color();
const _CLICK_CORE_WHITE = new THREE.Color(0xffffff);
const _BOAT_DUMMY = new THREE.Object3D();
const _SHADOW_FWD = new THREE.Vector3();
const _SHADOW_RIGHT = new THREE.Vector3();
const _SHADOW_UP = new THREE.Vector3();
const _SHADOW_LDIR = new THREE.Vector3();
const _CARAVEL_BASE_MAT = new THREE.Matrix4();
const _CARAVEL_BODY_MAT = new THREE.Matrix4();
const _CARAVEL_FINAL_MAT = new THREE.Matrix4();
const _CARAVEL_LANTERN_OFF = new THREE.Matrix4().makeTranslation(0, 0.41, -0.57);
const _CARAVEL_TMP_OBJ = new THREE.Object3D();
const _SEASTACK_BASE_MAT = new THREE.Matrix4();
const _SEASTACK_LOCAL_MAT = new THREE.Matrix4();
const _SEASTACK_FINAL_MAT = new THREE.Matrix4();
const _BOUNDS_BOX = new THREE.Box3();
const _BOUNDS_INST_BOX = new THREE.Box3();
const _BOUNDS_MAT = new THREE.Matrix4();
const _WALK_FROM = new THREE.Vector3();
const _WALK_TO = new THREE.Vector3();
const _WILD_DUMMY = new THREE.Object3D();
const _WILD_BODY_MAT = new THREE.Matrix4();
const _WILD_WING_MAT = new THREE.Matrix4();
const _WILD_FINAL_MAT = new THREE.Matrix4();
const _ZERO_MAT = new THREE.Matrix4().makeScale(0, 0, 0);
const _ZERO_XZ = { x: 0, z: 0 };
const round2 = (v) => Math.round(v * 100) * 0.01;
const round3 = (v) => Math.round(v * 1000) * 0.001;
const round4 = (v) => Math.round(v * 10000) * 0.0001;

function _computeInstancedBounds(instMesh, baseArr, pad = 0.35) {
  if (!instMesh || !instMesh.geometry) return;
  const geo = instMesh.geometry;
  if (!geo.boundingBox) geo.computeBoundingBox();
  if (!geo.boundingBox || geo.boundingBox.isEmpty()) return;
  const gBox = geo.boundingBox;
  const arr = baseArr || instMesh.instanceMatrix?.array;
  const cnt = instMesh.count || 0;
  if (!arr || cnt <= 0) return;
  _BOUNDS_BOX.makeEmpty();
  let any = false;
  for (let i = 0; i < cnt; i++) {
    const o = i * 16;
    // 跳过全零退化矩阵（如矮山无雪帽实例）
    if (arr[o] === 0 && arr[o + 1] === 0 && arr[o + 2] === 0 && arr[o + 5] === 0 && arr[o + 10] === 0) continue;
    _BOUNDS_MAT.fromArray(arr, o);
    _BOUNDS_INST_BOX.copy(gBox).applyMatrix4(_BOUNDS_MAT);
    _BOUNDS_BOX.union(_BOUNDS_INST_BOX);
    any = true;
  }
  if (!any || _BOUNDS_BOX.isEmpty()) return;
  if (pad > 0) _BOUNDS_BOX.expandByScalar(pad);
  if (!instMesh.boundingBox) instMesh.boundingBox = new THREE.Box3();
  instMesh.boundingBox.copy(_BOUNDS_BOX);
  if (!instMesh.boundingSphere) instMesh.boundingSphere = new THREE.Sphere();
  _BOUNDS_BOX.getBoundingSphere(instMesh.boundingSphere);
  instMesh.frustumCulled = true;
}
const _EMPTY_ARR = [];
const BRIDGE_DECK_MIN_Y = -0.24;
const SHADER_TIME_PERIOD = 4096;
const TWO_PI = Math.PI * 2;
function safeShaderTime(t) {
  if (!Number.isFinite(t)) return 0;
  const m = t % SHADER_TIME_PERIOD;
  return m < 0 ? m + SHADER_TIME_PERIOD : m;
}
function wrapRad(a) {
  if (!Number.isFinite(a)) return 0;
  const m = a % TWO_PI;
  return m < 0 ? m + TWO_PI : m;
}

// ---------- Wave 1 AAA 环境雕塑几何基础工具（零临时显存残留、无缝三平面/柱面 UV 与平滑/倒角法线） ----------
function applyTriplanarUVs(geo, scale = 1.0) {
  const out = geo.index ? geo.toNonIndexed() : geo;
  if (out !== geo) geo.dispose();
  const pos = out.attributes.position;
  const count = pos.count;
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 3) {
    const x0 = pos.getX(i),     y0 = pos.getY(i),     z0 = pos.getZ(i);
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    const x2 = pos.getX(i + 2), y2 = pos.getY(i + 2), z2 = pos.getZ(i + 2);
    const ax = x1 - x0, ay = y1 - y0, az = z1 - z0;
    const bx = x2 - x0, by = y2 - y0, bz = z2 - z0;
    const nx = Math.abs(ay * bz - az * by);
    const ny = Math.abs(az * bx - ax * bz);
    const nz = Math.abs(ax * by - ay * bx);
    if (ny >= nx && ny >= nz) {
      uvs[i * 2]     = x0 * scale; uvs[i * 2 + 1] = z0 * scale;
      uvs[i * 2 + 2] = x1 * scale; uvs[i * 2 + 3] = z1 * scale;
      uvs[i * 2 + 4] = x2 * scale; uvs[i * 2 + 5] = z2 * scale;
    } else if (nx >= nz) {
      uvs[i * 2]     = z0 * scale; uvs[i * 2 + 1] = y0 * scale;
      uvs[i * 2 + 2] = z1 * scale; uvs[i * 2 + 3] = y1 * scale;
      uvs[i * 2 + 4] = z2 * scale; uvs[i * 2 + 5] = y2 * scale;
    } else {
      uvs[i * 2]     = x0 * scale; uvs[i * 2 + 1] = y0 * scale;
      uvs[i * 2 + 2] = x1 * scale; uvs[i * 2 + 3] = y1 * scale;
      uvs[i * 2 + 4] = x2 * scale; uvs[i * 2 + 5] = y2 * scale;
    }
  }
  out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return out;
}

function computeSmoothNormals(geo, blend = 1.0) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const count = pos.count;
  const acc = new Map();
  const keys = new Array(count);
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`;
    keys[i] = k;
    let v = acc.get(k);
    if (!v) { v = [0, 0, 0]; acc.set(k, v); }
    v[0] += norm.getX(i);
    v[1] += norm.getY(i);
    v[2] += norm.getZ(i);
  }
  for (let i = 0; i < count; i++) {
    const v = acc.get(keys[i]);
    const len = Math.hypot(v[0], v[1], v[2]) || 1;
    const sx = v[0] / len, sy = v[1] / len, sz = v[2] / len;
    if (blend >= 0.999) {
      norm.setXYZ(i, sx, sy, sz);
    } else {
      const fx = norm.getX(i), fy = norm.getY(i), fz = norm.getZ(i);
      const bx = fx + (sx - fx) * blend;
      const by = fy + (sy - fy) * blend;
      const bz = fz + (sz - fz) * blend;
      const bl = Math.hypot(bx, by, bz) || 1;
      norm.setXYZ(i, bx / bl, by / bl, bz / bl);
    }
  }
  norm.needsUpdate = true;
  return geo;
}

function scaleGeoUVs(geo, su = 1, sv = 1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  return geo;
}

function _tintGeo(geo, hex) {
  const c = new THREE.Color(hex);
  const cnt = geo.attributes.position.count;
  const arr = new Float32Array(cnt * 3);
  for (let i = 0; i < cnt; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

function mergeStaticGeos(parts) {
  let hasColor = false;
  const nonIdx = parts.map(g => {
    const out = g.index ? g.toNonIndexed() : g;
    if (!out.attributes.normal) out.computeVertexNormals();
    if (!out.attributes.uv) applyTriplanarUVs(out, 0.85);
    if (out.attributes.color) hasColor = true;
    if (out !== g) g.dispose();
    return out;
  });
  let totalVerts = 0;
  for (const g of nonIdx) totalVerts += g.attributes.position.count;
  const posArr = new Float32Array(totalVerts * 3);
  const normArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const colArr = hasColor ? new Float32Array(totalVerts * 3) : null;
  let off3 = 0;
  let off2 = 0;
  for (const g of nonIdx) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    const col = g.attributes.color;
    posArr.set(pos.array, off3);
    normArr.set(norm.array, off3);
    if (uv && uv.array.length === pos.count * 2) {
      uvArr.set(uv.array, off2);
    } else if (uv) {
      for (let i = 0; i < pos.count; i++) {
        uvArr[off2 + i * 2] = uv.getX(i);
        uvArr[off2 + i * 2 + 1] = uv.getY(i);
      }
    }
    if (colArr) {
      if (col && col.array.length === pos.count * 3) {
        colArr.set(col.array, off3);
      } else {
        for (let i = 0; i < pos.count * 3; i++) colArr[off3 + i] = 1;
      }
    }
    off3 += pos.count * 3;
    off2 += pos.count * 2;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  if (colArr) merged.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  return merged;
}

function _tintGeoVertexColor(geo, r, g, b) {
  const n = geo.attributes.position.count;
  const cols = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    cols[i * 3] = r;
    cols[i * 3 + 1] = g;
    cols[i * 3 + 2] = b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return geo;
}

function makeTaperedLimbGeo(pts, rStart, rEnd, radialSegs = 7, uvScaleV = 2.0, capTip = true) {
  const M = pts.length;
  const stride = radialSegs + 1;
  const vCount = M * stride + (capTip ? 1 : 0);
  const pos = new Float32Array(vCount * 3);
  const uvs = new Float32Array(vCount * 2);
  const indices = [];

  let nx = 0, ny = 0, nz = 1;
  let accDist = 0;
  let lastT = [0, 1, 0];
  for (let k = 0; k < M; k++) {
    const p = pts[k];
    if (k > 0) {
      const pr = pts[k - 1];
      accDist += Math.hypot(p[0] - pr[0], p[1] - pr[1], p[2] - pr[2]);
    }
    const pPrev = pts[Math.max(0, k - 1)];
    const pNext = pts[Math.min(M - 1, k + 1)];
    let tx = pNext[0] - pPrev[0], ty = pNext[1] - pPrev[1], tz = pNext[2] - pPrev[2];
    const tLen = Math.hypot(tx, ty, tz) || 1;
    tx /= tLen; ty /= tLen; tz /= tLen;
    lastT = [tx, ty, tz];

    if (k === 0) {
      const rx = Math.abs(ty) < 0.9 ? 0 : 1, ry = Math.abs(ty) < 0.9 ? 1 : 0, rz = 0;
      nx = ry * tz - rz * ty;
      ny = rz * tx - rx * tz;
      nz = rx * ty - ry * tx;
      const nLen = Math.hypot(nx, ny, nz) || 1;
      nx /= nLen; ny /= nLen; nz /= nLen;
    } else {
      const d = nx * tx + ny * ty + nz * tz;
      nx -= tx * d; ny -= ty * d; nz -= tz * d;
      const nLen = Math.hypot(nx, ny, nz);
      if (nLen < 1e-4) {
        const rx = Math.abs(ty) < 0.9 ? 0 : 1, ry = Math.abs(ty) < 0.9 ? 1 : 0, rz = 0;
        nx = ry * tz - rz * ty; ny = rz * tx - rx * tz; nz = rx * ty - ry * tx;
        const rl = Math.hypot(nx, ny, nz) || 1;
        nx /= rl; ny /= rl; nz /= rl;
      } else {
        nx /= nLen; ny /= nLen; nz /= nLen;
      }
    }
    const bx = ty * nz - tz * ny;
    const by = tz * nx - tx * nz;
    const bz = tx * ny - ty * nx;

    const frac = M > 1 ? k / (M - 1) : 0;
    const rBase = rStart + (rEnd - rStart) * frac;
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * TWO_PI;
      const gnarl = 1.0 + 0.055 * Math.sin(theta * 3.0 + frac * 4.2);
      const r = rBase * gnarl;
      const ct = Math.cos(theta), st = Math.sin(theta);
      const vi = k * stride + j;
      pos[vi * 3]     = p[0] + r * (ct * nx + st * bx);
      pos[vi * 3 + 1] = p[1] + r * (ct * ny + st * by);
      pos[vi * 3 + 2] = p[2] + r * (ct * nz + st * bz);
      uvs[vi * 2]     = j / radialSegs;
      uvs[vi * 2 + 1] = accDist * uvScaleV;
    }
  }
  for (let k = 0; k < M - 1; k++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = k * stride + j;
      const b = a + 1;
      const c = (k + 1) * stride + j + 1;
      const d = (k + 1) * stride + j;
      indices.push(a, b, c, a, c, d);
    }
  }
  if (capTip) {
    const tipIdx = M * stride;
    const pe = pts[M - 1];
    pos[tipIdx * 3]     = pe[0] + lastT[0] * rEnd * 1.15;
    pos[tipIdx * 3 + 1] = pe[1] + lastT[1] * rEnd * 1.15;
    pos[tipIdx * 3 + 2] = pe[2] + lastT[2] * rEnd * 1.15;
    uvs[tipIdx * 2]     = 0.5;
    uvs[tipIdx * 2 + 1] = (accDist + rEnd) * uvScaleV;
    const baseRow = (M - 1) * stride;
    for (let j = 0; j < radialSegs; j++) {
      indices.push(baseRow + j, baseRow + j + 1, tipIdx);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return computeSmoothNormals(geo, 0.92);
}

// ---------- Wave 5 + AAA 高工艺奇幻植被 / 枯木 / 驿道 / 飞鹰程序化雕塑几何辅助 ----------
function makeGnarledTrunkGeo(rTop, rBot, height, radialSegs = 6, flareAmp = 0.36, branchStyle = 'pine') {
  const parts = [];
  const segs = 5;
  const trunk = new THREE.CylinderGeometry(rTop, rBot, height, segs, 1);
  scaleGeoUVs(trunk, 2.0, height * 1.45);
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + height * 0.5) / height, 0, 1);
    const ang = Math.atan2(z, x);
    if (ny < 0.44) {
      const rootK = Math.pow(1 - ny / 0.44, 1.85);
      const ridge5 = Math.pow(0.5 + 0.5 * Math.cos(ang * 5 + 0.35 + ny * 0.85), 1.55);
      const flare = 1 + rootK * flareAmp * (0.42 + 1.18 * ridge5);
      x *= flare; z *= flare;
    }
    if (ny > 0.74) {
      const collarK = Math.pow((ny - 0.74) / 0.26, 1.35);
      const collar = 1 + collarK * (branchStyle === 'oak' ? 0.20 : 0.12);
      x *= collar; z *= collar;
    }
    const twist = ny * 0.42;
    const ct = Math.cos(twist), st = Math.sin(twist);
    const rx = x * ct - z * st;
    const rz = x * st + z * ct;
    const bendX = Math.sin(ny * Math.PI * 1.15) * height * 0.044;
    const bendZ = -Math.sin(ny * Math.PI * 0.92 + 0.38) * height * 0.032;
    pos.setXYZ(i, rx + bendX, y, rz + bendZ);
  }
  computeSmoothNormals(trunk, 0.88);
  parts.push(trunk);

  // 2 条地表盘根（3 棱精简低面数，稳贴地形零悬空）
  const rootReach = rBot * (branchStyle === 'oak' ? 1.92 : 1.72);
  for (let k = 0; k < 2; k++) {
    const a = (k / 2) * TWO_PI + 0.45 + (k % 2 ? 0.25 : -0.15);
    const ca = Math.cos(a), sa = Math.sin(a);
    const rLen = rootReach * (0.90 + 0.18 * k);
    parts.push(makeTaperedLimbGeo([
      [ca * rBot * 0.52, -height * 0.26, sa * rBot * 0.52],
      [ca * rLen,        -height * 0.53, sa * rLen],
    ], rBot * 0.44, rBot * 0.14, 3, 2.2, false));
  }

  const topY = height * 0.46;
  if (branchStyle === 'oak') {
    const boughs = [
      { ang: 0.25, len: 0.46, lift: 0.36, r0: rTop * 0.72, r1: rTop * 0.24, y0: topY - 0.14 },
      { ang: 3.10, len: 0.44, lift: 0.34, r0: rTop * 0.66, r1: rTop * 0.22, y0: topY - 0.15 },
    ];
    for (const b of boughs) {
      const ca = Math.cos(b.ang), sa = Math.sin(b.ang);
      parts.push(makeTaperedLimbGeo([
        [ca * rTop * 0.35, b.y0, sa * rTop * 0.35],
        [ca * b.len, b.y0 + b.lift, sa * b.len],
      ], b.r0, b.r1, 3, 2.4, false));
    }
  }
  return mergeStaticGeos(parts);
}

function makeSculptedPineTierGeo(radius, height, radialSegs = 6) {
  const segs = Math.max(5, Math.min(8, radialSegs));
  const fronds = Math.max(3, Math.round(segs / 2));
  // 悬垂扇贝形松枝针叶裙（8 段深切枝瓣 + 垂梢 + 苍劲冷杉内凹轮廓，单层高面效比）
  const skirt = new THREE.ConeGeometry(radius, height, segs, 1, false);
  scaleGeoUVs(skirt, 2.6, 1.5);
  const pos = skirt.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + height * 0.5) / height, 0, 1);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const ang = Math.atan2(z, x);
      const frond = Math.cos(ang * fronds);
      const asym = 0.062 * Math.sin(ang * 3 + 0.55) + 0.038 * Math.cos(ang * 2 - 0.85);
      const profile = 0.88 + 0.25 * Math.pow(1 - ny, 1.85) - 0.14 * Math.sin(ny * Math.PI);
      const fluteK = Math.pow(1 - ny, 0.82);
      const tipDroopK = Math.pow(1 - ny, 1.35);
      const s = profile * (1.0 + fluteK * (0.24 * frond + asym));
      x *= s; z *= s;
      y -= tipDroopK * Math.max(0, frond) * height * 0.24;
      y += tipDroopK * Math.max(0, -frond) * height * 0.065;
      if (ny > 0.65) x += ((ny - 0.65) / 0.35) * radius * 0.045;
      pos.setXYZ(i, x, y, z);
    }
  }
  computeSmoothNormals(skirt, 0.62);
  return skirt;
}

function makeMergedPineCanopyGeo(isHighlandFrost = false) {
  // 单批次四层错角雕塑针叶冠（烘焙逐层垂直明暗渐变顶点色，4 Draw Calls -> 1 Draw Call，58 tris）
  const tiers = [
    { r: 0.76, h: 0.78, oy: 0.00, ox:  0.03, oz:  0.01, ry: 0.00, s: 6, c: [0.52, 0.63, 0.67] },
    { r: 0.61, h: 0.74, oy: 0.42, ox: -0.03, oz: -0.02, ry: 0.52, s: 5, c: [0.64, 0.74, 0.78] },
    { r: 0.46, h: 0.68, oy: 0.82, ox:  0.02, oz:  0.02, ry: 1.04, s: 5, c: [0.78, 0.86, 0.89] },
    { r: 0.30, h: 0.64, oy: 1.20, ox:  0.00, oz:  0.00, ry: 1.56, s: 5, c: isHighlandFrost ? [1.18, 1.22, 1.26] : [1.00, 1.00, 1.00] },
  ];
  const parts = tiers.map(t => {
    const g = makeSculptedPineTierGeo(t.r, t.h, t.s);
    g.rotateY(t.ry);
    g.translate(t.ox, t.oy, t.oz);
    return _tintGeoVertexColor(g, t.c[0], t.c[1], t.c[2]);
  });
  return mergeStaticGeos(parts);
}

function _makeSculptedLeafPuff(radius, phase, ws = 5, hs = 3) {
  const geo = new THREE.SphereGeometry(radius, ws, hs);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const len = Math.hypot(x, y, z) || 1;
    const nx = x / len, ny = y / len, nz = z / len;
    const r1 = Math.sin(nx * 5.0 + nz * 3.6 + phase) * Math.cos(ny * 4.2 - nz * 2.8);
    const r2 = Math.cos(nx * 3.2 - ny * 5.4 + phase * 1.6) * 0.55;
    const ridge = ny > 0.0 ? (0.145 * r1 + 0.085 * r2) : (0.065 * r1);
    const lump = 1.0 + ridge;
    x *= lump; y *= lump; z *= lump;
    if (ny < -0.14) {
      const fk = clamp((-ny - 0.14) / 0.86, 0, 1);
      y *= (1.0 - 0.30 * fk);
      x *= (1.0 + 0.07 * fk);
      z *= (1.0 + 0.07 * fk);
    } else if (ny > 0.34) {
      y *= 1.06;
    }
    pos.setXYZ(i, x, y, z);
  }
  computeSmoothNormals(geo, 0.90);
  return applyTriplanarUVs(geo, 1.32 / Math.max(0.24, radius));
}

function makeSculptedCanopyLobeGeo(radius) {
  const puffs = [
    { r: radius * 0.82, ox: 0.0,           oy: radius * 0.06,  oz: 0.0,           ph: 0.25 },
    { r: radius * 0.62, ox: radius * 0.35, oy: -radius * 0.05, oz: radius * 0.18, ph: 1.95 },
  ];
  const parts = puffs.map(p => {
    const g = _makeSculptedLeafPuff(p.r, p.ph, 5, 3);
    g.translate(p.ox, p.oy, p.oz);
    return g;
  });
  return mergeStaticGeos(parts);
}

function makeMergedOakCanopyGeo() {
  // 单批次三簇丰满不对称雕塑阔叶树冠（深荫底冠 -> 暖阳冠顶顶点色渐变，60 tris）
  const specs = [
    { r: 0.62, sx: 1.28, sy: 0.74, sz: 1.22, ox:  0.00, oy: 0.00, oz:  0.00, ph: 0.30, c: [0.46, 0.64, 0.62] },
    { r: 0.53, sx: 1.06, sy: 0.86, sz: 1.02, ox:  0.30, oy: 0.22, oz:  0.10, ph: 1.85, c: [0.68, 0.82, 0.80] },
    { r: 0.48, sx: 0.98, sy: 0.80, sz: 0.96, ox: -0.18, oy: 0.40, oz: -0.12, ph: 4.10, c: [1.00, 1.00, 1.00] },
  ];
  const parts = specs.map(s => {
    const g = _makeSculptedLeafPuff(s.r, s.ph, 5, 3);
    g.scale(s.sx, s.sy, s.sz);
    g.translate(s.ox, s.oy, s.oz);
    return _tintGeoVertexColor(g, s.c[0], s.c[1], s.c[2]);
  });
  return mergeStaticGeos(parts);
}

function makeCharredDeadwoodGeo(rTop, rBot, height) {
  const parts = [];
  // 5 棱螺旋扭曲焦枯树干（爪状板根 + 纵裂炭槽 + 雷劈分叉残梢，高面效比）
  const trunk = new THREE.CylinderGeometry(rTop, rBot, height, 5, 2);
  scaleGeoUVs(trunk, 1.8, height * 1.35);
  const pos = trunk.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + height * 0.5) / height, 0, 1);
    const ang = Math.atan2(z, x);
    if (ny < 0.38) {
      const rootK = Math.pow(1 - ny / 0.38, 1.75);
      const ridge5 = Math.pow(0.5 + 0.5 * Math.cos(ang * 5 + 0.8 + ny * 1.8), 1.5);
      const f = 1 + rootK * 0.48 * (0.45 + 1.15 * ridge5);
      x *= f; z *= f;
    }
    const split = 1.0 + 0.085 * Math.sin(ang * 4 - ny * 4.2);
    x *= split; z *= split;
    x += Math.sin(ny * Math.PI * 1.55) * 0.16;
    z += Math.cos(ny * Math.PI * 1.25 - 0.5) * 0.11 - 0.05;
    pos.setXYZ(i, x, y, z);
  }
  computeSmoothNormals(trunk, 0.72);
  parts.push(trunk);

  // 1 条爪状焦黑盘根 + 1 根顶部雷劈弯折焦黑冠杈
  const ca = Math.cos(0.55), sa = Math.sin(0.55);
  const reach = rBot * 1.95;
  parts.push(makeTaperedLimbGeo([
    [ca * rBot * 0.55, -height * 0.28, sa * rBot * 0.55],
    [ca * reach, -height * 0.54, sa * reach],
  ], rBot * 0.40, rBot * 0.10, 3, 2.2, true));
  const topX = Math.sin(Math.PI * 1.55) * 0.16;
  const topZ = Math.cos(Math.PI * 1.25 - 0.5) * 0.11 - 0.05;
  parts.push(makeTaperedLimbGeo([
    [topX * 0.6, height * 0.32, topZ * 0.6],
    [topX + 0.24, height * 0.60, topZ + 0.06],
  ], rTop * 1.15, rTop * 0.25, 3, 2.5, true));

  return mergeStaticGeos(parts);
}

function makeCrookedBranchGeo(length = 0.84, rBase = 0.072, rTip = 0.014, bendSign = 1) {
  const s = bendSign >= 0 ? 1 : -1;
  const h = length;
  const mainPts = [
    [0.0,         -h * 0.44, 0.0],
    [0.055 * s,    h * 0.04, 0.030],
    [0.035 * s,    h * 0.56, 0.020 * s],
  ];
  return makeTaperedLimbGeo(mainPts, rBase, rTip, 3, 2.6, true);
}

function makeDeadwoodEmberFissureGeo() {
  // 沿焦枯树干扭曲纵裂的炽热炭火裂脉（3 棱精简高面效比）
  return makeTaperedLimbGeo([
    [0.04, -0.24, 0.06],
    [0.09, -0.02, 0.05],
    [0.01,  0.22, 0.01],
  ], 0.038, 0.014, 3, 2.0, true);
}

function makeCobblestoneGeo() {
  // 4 棱梯形倒角驿道石板（省去埋于地下不可见底面，10 tris 极速实例化）
  const rT = 0.18, rB = 0.24, yT = 0.034, yB = -0.034;
  const bot = [], top = [];
  for (let i = 0; i < 4; i++) {
    const ang = (i / 4) * TWO_PI + Math.PI * 0.25;
    const jit = 1 + 0.09 * Math.sin(ang * 2 + 0.6) + 0.06 * Math.cos(ang * 3 - 0.4);
    const ca = Math.cos(ang) * jit, sa = Math.sin(ang) * jit;
    bot.push([ca * rB, yB, sa * rB]);
    top.push([ca * rT, yT, sa * rT]);
  }
  const pos = [];
  const pushQ = (a, b, c, d) => {
    pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
  };
  for (let i = 0; i < 4; i++) {
    const ni = (i + 1) % 4;
    pushQ(bot[i], top[i], top[ni], bot[ni]);
  }
  pushQ(top[0], top[3], top[2], top[1]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.computeVertexNormals();
  return geo;
}

function makeSignArrowGeo() {
  const sh = new THREE.Shape();
  sh.moveTo(-0.24, -0.072);
  sh.lineTo(0.14, -0.072);
  sh.lineTo(0.28, 0.0);
  sh.lineTo(0.14, 0.072);
  sh.lineTo(-0.24, 0.072);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
  });
  geo.translate(0, 0, -0.016);
  geo.computeVertexNormals();
  return geo;
}

// ---------- Wave 3：真 3D 弧面翼型放样与飞鸟空气动力雕塑辅助（零冗余显存，预热共享） ----------
function _makeAirfoilLoftGeo(sections) {
  // 沿 +X 翼展多站放样封闭 3D 弧面翼型（前缘朝 +Z、拱背朝 +Y、外法线严格朝外）
  const M = 6;
  const nS = sections.length;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let s = 0; s < nS; s++) {
    const st = sections[s];
    const u = s / Math.max(1, nS - 1);
    const zL = st.zLead, zT = st.zTrail;
    const z1 = zL + (zT - zL) * 0.28;
    const z2 = zL + (zT - zL) * 0.66;
    const ring = [
      [st.x, st.y, zL],
      [st.x, st.y + st.thick * 0.62 + st.camber, z1],
      [st.x, st.y + st.thick * 0.42 + st.camber * 0.78, z2],
      [st.x, st.y, zT],
      [st.x, st.y - st.thick * 0.24 + st.camber * 0.30, z2],
      [st.x, st.y - st.thick * 0.34 + st.camber * 0.20, z1],
    ];
    for (let k = 0; k < M; k++) {
      pos.push(ring[k][0], ring[k][1], ring[k][2]);
      uvs.push(u, k / M);
    }
  }
  for (let s = 0; s < nS - 1; s++) {
    for (let k = 0; k < M; k++) {
      const k2 = (k + 1) % M;
      const a = s * M + k;
      const b = (s + 1) * M + k;
      const c = (s + 1) * M + k2;
      const d = s * M + k2;
      idx.push(a, b, c, a, c, d);
    }
  }
  // 封闭翼根 (s=0, 法线朝 -X) 与翼尖 (s=nS-1, 法线朝 +X)
  const rootCenter = pos.length / 3;
  const s0 = sections[0];
  pos.push(s0.x, s0.y + s0.camber * 0.4, (s0.zLead + s0.zTrail) * 0.5);
  uvs.push(0, 0.5);
  for (let k = 0; k < M; k++) idx.push(rootCenter, (k + 1) % M, k);
  const tipCenter = pos.length / 3;
  const sL = sections[nS - 1];
  pos.push(sL.x, sL.y + sL.camber * 0.4, (sL.zLead + sL.zTrail) * 0.5);
  uvs.push(1, 0.5);
  const tipOff = (nS - 1) * M;
  for (let k = 0; k < M; k++) idx.push(tipCenter, tipOff + k, tipOff + ((k + 1) % M));

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeHawkWingGeo() {
  // 真 3D 弧面后掠式高山猛禽右翼 + 4 枚微翘开叉初级飞羽（左翼镜像复用，零冗余显存）
  const parts = [];
  const mainWing = _makeAirfoilLoftGeo([
    { x: 0.00, y: 0.000, zLead:  0.105, zTrail: -0.105, thick: 0.046, camber: 0.016 },
    { x: 0.16, y: 0.022, zLead:  0.140, zTrail: -0.095, thick: 0.036, camber: 0.020 },
    { x: 0.34, y: 0.034, zLead:  0.125, zTrail: -0.110, thick: 0.024, camber: 0.016 },
    { x: 0.50, y: 0.022, zLead:  0.065, zTrail: -0.115, thick: 0.014, camber: 0.009 },
    { x: 0.58, y: 0.006, zLead:  0.010, zTrail: -0.098, thick: 0.008, camber: 0.004 },
  ]);
  parts.push(mainWing);
  // 4 根舒展开叉盘旋飞羽尖端（清晰猛禽翼指剪影）
  const fingers = [
    { x0: 0.52, y0: 0.018, z0:  0.042, dx: 0.14, dy:  0.028, dz:  0.022, w: 0.016 },
    { x0: 0.54, y0: 0.014, z0:  0.008, dx: 0.15, dy:  0.022, dz: -0.018, w: 0.016 },
    { x0: 0.54, y0: 0.010, z0: -0.028, dx: 0.13, dy:  0.014, dz: -0.052, w: 0.015 },
    { x0: 0.52, y0: 0.006, z0: -0.064, dx: 0.11, dy:  0.006, dz: -0.075, w: 0.014 },
  ];
  for (const f of fingers) {
    const feather = _makeAirfoilLoftGeo([
      { x: f.x0,        y: f.y0,        zLead: f.z0 + f.w,        zTrail: f.z0 - f.w,        thick: 0.008, camber: 0.003 },
      { x: f.x0 + f.dx, y: f.y0 + f.dy, zLead: f.z0 + f.dz + 0.005, zTrail: f.z0 + f.dz - 0.005, thick: 0.003, camber: 0.001 },
    ]);
    parts.push(feather);
  }
  return mergeStaticGeos(parts);
}

function makeHawkBodyGeo() {
  // 真 3D 流线型雄鹰胸腹躯干 + 雕琢鹰首与弯钩喙 + 弧面扇形尾羽（朝向 +Z）
  const parts = [];
  const torso = new THREE.SphereGeometry(1, 10, 7);
  torso.scale(0.068, 0.056, 0.165);
  torso.translate(0, 0.004, 0.005);
  parts.push(torso);
  const head = new THREE.SphereGeometry(1, 8, 6);
  head.scale(0.044, 0.042, 0.056);
  head.translate(0, 0.020, 0.178);
  parts.push(head);
  // 弯钩猛禽鹰喙
  const beak = new THREE.ConeGeometry(0.018, 0.064, 5);
  beak.rotateX(Math.PI * 0.5 + 0.24);
  beak.translate(0, 0.008, 0.242);
  parts.push(beak);
  // 3D 弧面扇形尾羽（5 片叠层扇尾，带微拱背厚度）
  const tailGeo = new THREE.BoxGeometry(0.22, 0.015, 0.21, 4, 1, 2);
  const tPos = tailGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    let x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
    const t = clamp((0.105 - z) / 0.21, 0, 1); // 0=尾根, 1=尾梢
    x *= (0.34 + t * 0.78);
    y += Math.cos((x / 0.13) * Math.PI * 0.5) * 0.012 - t * 0.010;
    if (t > 0.7) z += Math.cos((x / 0.13) * Math.PI * 0.5) * 0.024 * t;
    tPos.setXYZ(i, x, y, z - 0.22);
  }
  tailGeo.computeVertexNormals();
  parts.push(tailGeo);
  return mergeStaticGeos(parts);
}

// ---------- Wave 6 + AAA 雕塑分层峻峰 / 冰川指状雪冠 / 倒角碎石岩 / 六棱玄武岩柱几何辅助 ----------
function makeBasaltColumnGeo(rTop, rBot, height, tiltCut = 0.22) {
  const col = new THREE.CylinderGeometry(rTop, rBot, height, 6, 1);
  const pos = col.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + height * 0.5) / height, 0, 1);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const step = 1.0 + 0.058 * Math.sin(ny * Math.PI * 5.0) + 0.025 * Math.sin(ny * Math.PI * 10.0);
      const foot = ny < 0.22 ? (1.0 + 0.12 * Math.pow(1 - ny / 0.22, 1.6)) : 1.0;
      x *= step * foot; z *= step * foot;
    }
    // 柱顶自然斜向解理断口（真实六棱玄武岩柱节理特征）
    if (ny > 0.80) {
      const topK = (ny - 0.80) / 0.20;
      y += (x * tiltCut + z * tiltCut * 0.55) * topK;
    }
    pos.setXYZ(i, x, y, z);
  }
  computeSmoothNormals(col, 0.26);
  return applyTriplanarUVs(col, 0.95);
}

function makeLavaSeamVeinGeo(height = 0.58) {
  return makeTaperedLimbGeo([
    [-0.03, -height * 0.45, 0.02],
    [0.04,   0.00,          0.04],
    [0.02,   height * 0.48, 0.0],
  ], 0.044, 0.014, 3, 2.0, true);
}

function makeObsidianClusterGeo() {
  const parts = [];
  const main = makeBasaltColumnGeo(0.055, 0.21, 0.96, 0.85);
  main.rotateZ(0.08);
  main.translate(0, 0.04, 0);
  parts.push(main);
  const s1 = makeBasaltColumnGeo(0.045, 0.14, 0.66, -0.75);
  s1.rotateZ(-0.34); s1.rotateX(0.16);
  s1.translate(-0.18, -0.10, 0.10);
  parts.push(s1);
  const s2 = makeBasaltColumnGeo(0.040, 0.13, 0.54, 0.70);
  s2.rotateZ(0.32); s2.rotateX(-0.22);
  s2.translate(0.17, -0.16, -0.09);
  parts.push(s2);
  return mergeStaticGeos(parts);
}

// ---------- Wave 2 AAA 草甸植物簇 / 倒角砌石 / 弧腰木桶通用雕塑基础辅助 ----------
function makeBeveledBlockGeo(w, h, d, bevel = 0.016, uvScale = 1.35) {
  // 12 三角形高效砌石/木板体（依托 PBR 凹凸与条石贴图表现棱角质感，取代 44 tris 冗余微小倒角挤出，节省 30K+ 三角面）
  const geo = new THREE.BoxGeometry(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d));
  return applyTriplanarUVs(geo, uvScale);
}

function makeBilgedBarrelGeo(rMid, rEnd, h, segs = 6) {
  const geo = new THREE.CylinderGeometry(rEnd, rEnd, h, Math.min(6, segs), 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + h * 0.5) / h, 0, 1);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const bulge = 1.0 + ((rMid / Math.max(0.001, rEnd)) - 1.0) * Math.sin(ny * Math.PI);
      x *= bulge; z *= bulge;
      pos.setXYZ(i, x, y, z);
    }
  }
  computeSmoothNormals(geo, 0.80);
  scaleGeoUVs(geo, 1.8, 1.1);
  return geo;
}

function _makeCurvedGrassBlade(width, height, archOut, baseY = 0) {
  // 2 段弯曲渐收草叶丝带（4 三角形，优雅外弯弧度，DoubleSide 明朗渲染）
  const segs = 2;
  const pos = new Float32Array((segs + 1) * 2 * 3);
  const uvs = new Float32Array((segs + 1) * 2 * 2);
  const idx = [];
  for (let k = 0; k <= segs; k++) {
    const t = k / segs;
    const hw = width * 0.5 * Math.pow(1 - t, 0.85) + 0.002;
    const y = baseY + height * (t - 0.14 * t * t * t);
    const z = archOut * Math.pow(t, 1.65);
    const v0 = k * 2, v1 = v0 + 1;
    pos[v0 * 3] = -hw; pos[v0 * 3 + 1] = y; pos[v0 * 3 + 2] = z;
    pos[v1 * 3] =  hw; pos[v1 * 3 + 1] = y; pos[v1 * 3 + 2] = z;
    uvs[v0 * 2] = 0; uvs[v0 * 2 + 1] = t;
    uvs[v1 * 2] = 1; uvs[v1 * 2 + 1] = t;
    if (k < segs) {
      idx.push(v0, v1, v1 + 2, v0, v1 + 2, v0 + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeMeadowGrassTuftGeo() {
  // 3 片丰满错落外弯渐收草叶组成的自然草甸丛（6 tris 极速实例化）
  const specs = [
    { ang: 0.18, h: 0.28, w: 0.056, arch: 0.13, ox:  0.014, oz:  0.010 },
    { ang: 2.28, h: 0.25, w: 0.052, arch: 0.14, ox: -0.016, oz:  0.016 },
    { ang: 4.38, h: 0.29, w: 0.054, arch: 0.12, ox:  0.004, oz: -0.018 },
  ];
  const parts = specs.map(s => {
    const b = new THREE.PlaneGeometry(s.w, s.h, 1, 1);
    const bp = b.attributes.position;
    for (let i = 0; i < bp.count; i++) {
      const y = bp.getY(i) + s.h * 0.5;
      const t = clamp(y / s.h, 0, 1);
      bp.setXYZ(i, bp.getX(i) * (1 - 0.72 * t), y - 0.09, s.arch * t * t);
    }
    b.computeVertexNormals();
    b.rotateY(s.ang);
    b.translate(s.ox, 0, s.oz);
    return b;
  });
  return mergeStaticGeos(parts);
}

function makeCoastalReedTuftGeo() {
  // 3 片修长迎风弯弧水岸芦苇叶 + 1 枚细长香蒲穗（26 tris 高效水岸剪影）
  const specs = [
    { ang: 0.15, h: 0.50, w: 0.044, arch: 0.18, ox:  0.02, oz:  0.01 },
    { ang: 2.25, h: 0.46, w: 0.040, arch: 0.21, ox: -0.03, oz:  0.02 },
    { ang: 4.35, h: 0.54, w: 0.044, arch: 0.17, ox:  0.01, oz: -0.03 },
  ];
  const parts = specs.map(s => {
    const b = _makeCurvedGrassBlade(s.w, s.h, s.arch, -0.18);
    b.rotateY(s.ang);
    b.translate(s.ox, 0, s.oz);
    return b;
  });
  const stalk = new THREE.CylinderGeometry(0.008, 0.012, 0.44, 3);
  stalk.rotateX(0.12); stalk.rotateZ(-0.08);
  stalk.translate(0.03, 0.04, 0.02);
  parts.push(stalk);
  const head = new THREE.CylinderGeometry(0.018, 0.020, 0.10, 3);
  head.rotateX(0.12); head.rotateZ(-0.08);
  head.translate(0.045, 0.26, 0.042);
  parts.push(head);
  return mergeStaticGeos(parts);
}

function makeWildflowerClusterGeo() {
  // 3 枝绽放星花簇 + 基底绿叶（16 tris 极速实例化星花簇）
  const parts = [];
  const blooms = [
    { ox:  0.00, oz:  0.00, h: 0.16, r: 0.082, tiltX:  0.10, tiltZ: -0.08, rotY: 0.2 },
    { ox:  0.08, oz:  0.05, h: 0.12, r: 0.068, tiltX: -0.16, tiltZ: -0.20, rotY: 1.4 },
    { ox: -0.07, oz:  0.04, h: 0.13, r: 0.072, tiltX:  0.14, tiltZ:  0.18, rotY: 2.7 },
  ];
  for (let k = 0; k < 2; k++) {
    const leaf = new THREE.PlaneGeometry(0.055, 0.12, 1, 1);
    leaf.rotateX(-0.55);
    leaf.translate(0, 0.02, 0.04);
    leaf.rotateY(k * Math.PI + 0.5);
    parts.push(leaf);
  }
  for (const bl of blooms) {
    const cy = bl.h - 0.02;
    for (let p = 0; p < 2; p++) {
      const pet = new THREE.PlaneGeometry(bl.r * 1.45, bl.r * 0.85, 1, 1);
      pet.rotateX(-Math.PI * 0.46);
      pet.rotateY(bl.rotY + p * Math.PI * 0.5);
      pet.rotateX(bl.tiltX); pet.rotateZ(bl.tiltZ);
      pet.translate(bl.ox, cy, bl.oz);
      parts.push(pet);
    }
  }
  return mergeStaticGeos(parts);
}

function makeStratifiedCragGeo(radius, height, radialSegs = 6, heightSegs = 2, ridgeAmp = 0.26, volcanic = false) {
  const segs = 6;
  const hSegs = 2;
  const parts = [];

  // 1) 主峰多棱峻崖（8×3 阶梯岩层台坎 + 三条锐利刃脊 + 冰蚀沟槽 + 锯齿刀锋山脊峰顶）
  const topRad = volcanic ? radius * 0.05 : radius * 0.22;
  const peak = new THREE.CylinderGeometry(topRad, radius, height, segs, hSegs, false);
  const pos = peak.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + height * 0.5) / height, 0, 1);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const ang = Math.atan2(z, x);
      const r3 = Math.cos(ang * 3 + 0.5);
      const r5 = Math.sin(ang * 5 - 0.85);
      const gully = -(volcanic ? 0.17 : 0.16) * Math.pow(Math.max(0, -r3), 1.65) * (1 - ny * 0.22);
      const strataWave = Math.sin(ny * Math.PI * 6.0) + 0.38 * Math.sin(ny * Math.PI * 12.0);
      const strata = 1.0 + (volcanic ? 0.095 : 0.092) * strataWave * (1 - ny * 0.26);
      const ridge = 1.0 + (ridgeAmp * r3 + 0.14 * r5) * (1 - ny * 0.18) + gully;
      const baseApron = ny < 0.22 ? (1.0 + 0.16 * Math.pow(1 - ny / 0.22, 1.8)) : 1.0;
      const s = strata * ridge * baseApron;
      x *= s; z *= s;
      if (!volcanic) {
        const crestK = Math.pow(clamp((ny - 0.36) / 0.64, 0, 1), 1.15);
        z *= (1.0 - 0.72 * crestK);
        if (ny > 0.78) {
          const topK = (ny - 0.78) / 0.22;
          const ridgeSlope = (x / Math.max(0.08, radius * 0.32)) * 0.12 - Math.abs(x / Math.max(0.08, radius * 0.32) - 0.35) * 0.08;
          y += topK * height * ridgeSlope;
        }
      }
      y += 0.042 * height * r3 * (1 - ny * 0.60);
    } else if (!volcanic && ny > 0.9) {
      y -= height * 0.03;
    }
    const hornX = (!volcanic ? Math.pow(ny, 1.65) * radius * 0.22 : ny * radius * 0.16);
    x += hornX;
    z -= ny * radius * 0.10;
    pos.setXYZ(i, x, y, z);
  }
  computeSmoothNormals(peak, volcanic ? 0.24 : 0.34);
  parts.push(applyTriplanarUVs(peak, 0.68));

  // 2) 高峻岩石肩副峰（单座主肩峰保持不对称轮廓，同时减半隐藏背山面数）
  const sp = volcanic
    ? { offAng: 0.18, dist: 0.46, rK: 0.44, hK: 0.54, yShift: -0.24, tilt: 0.14 }
    : { offAng: 0.32, dist: 0.50, rK: 0.46, hK: 0.74, yShift: -0.14, tilt: 0.14 };
  const az = -0.5 / 3 + sp.offAng;
  const bx = Math.cos(az) * radius * sp.dist;
  const bz = Math.sin(az) * radius * sp.dist;
  if (volcanic) {
    const bCol = makeBasaltColumnGeo(radius * sp.rK * 0.36, radius * sp.rK * 0.88, height * sp.hK, 0.55);
    bCol.rotateZ(-Math.cos(az) * sp.tilt);
    bCol.rotateX(Math.sin(az) * sp.tilt);
    bCol.translate(bx, height * sp.yShift, bz);
    parts.push(bCol);
  } else {
    const bGeo = new THREE.CylinderGeometry(radius * sp.rK * 0.24, radius * sp.rK, height * sp.hK, 5, 1, false);
    const bPos = bGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      let x = bPos.getX(i), y = bPos.getY(i), z = bPos.getZ(i);
      const ny = clamp((y + height * sp.hK * 0.5) / (height * sp.hK), 0, 1);
      const r = Math.hypot(x, z);
      if (r > 0.001) {
        const a = Math.atan2(z, x);
        const s = (1 + 0.085 * Math.sin(ny * Math.PI * 5.0)) * (1 + 0.22 * Math.cos(a * 3));
        x *= s; z *= s * (1 - 0.48 * Math.pow(ny, 1.4));
      }
      if (ny > 0.75) y += (x * 0.32) * ((ny - 0.75) / 0.25);
      x -= ny * radius * 0.09;
      bPos.setXYZ(i, x, y, z);
    }
    bGeo.rotateZ(-Math.cos(az) * sp.tilt);
    bGeo.rotateX(Math.sin(az) * sp.tilt);
    bGeo.translate(bx, height * sp.yShift, bz);
    computeSmoothNormals(bGeo, 0.34);
    parts.push(applyTriplanarUVs(bGeo, 0.72));
  }

  return mergeStaticGeos(parts);
}

function makeSingleSideCragGeo(radius, height, volcanic = false) {
  const geo = new THREE.CylinderGeometry(volcanic ? radius * 0.08 : radius * 0.22, radius, height, 5, 1, false);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + height * 0.5) / height, 0, 1);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const a = Math.atan2(z, x);
      const s = (1 + 0.085 * Math.sin(ny * Math.PI * 5.0)) * (1 + 0.22 * Math.cos(a * 3 + 0.5));
      x *= s; z *= s * (volcanic ? 1.0 : (1 - 0.45 * Math.pow(ny, 1.3)));
    }
    x += ny * radius * 0.14;
    pos.setXYZ(i, x, y, z);
  }
  computeSmoothNormals(geo, volcanic ? 0.26 : 0.34);
  return applyTriplanarUVs(geo, 0.72);
}

function makeSnowCapGeo(radius, height, radialSegs = 7) {
  const segs = 7;
  const parts = [];
  const geo = new THREE.CylinderGeometry(radius * 0.42, radius, height, segs, 1, false);
  const pos = geo.attributes.position;
  const rScale = radius / 0.55;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + height * 0.5) / height, 0, 1);
    const nyPeak = 0.56 + ny * 0.44;
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const ang = Math.atan2(z, x);
      const r3 = Math.cos(ang * 3 + 0.5);
      const r5 = Math.sin(ang * 5 - 0.85);
      const gully = -0.11 * Math.pow(Math.max(0, -r3), 1.65) * (1 - ny * 0.24);
      const finger = 0.25 * r3 + 0.13 * r5;
      const drift = 0.044 * Math.sin(ny * Math.PI * 4.0);
      const s = 1.11 + (finger * (1 - ny * 0.20) + gully) * 0.90 + drift;
      x *= s; z *= s;
      const crestK = Math.pow(clamp((nyPeak - 0.36) / 0.64, 0, 1), 1.15);
      z *= (1.0 - 0.68 * crestK);
      if (ny > 0.55) {
        const topK = (ny - 0.55) / 0.45;
        const ridgeSlope = (x / Math.max(0.08, radius * 0.62)) * 0.22 - Math.abs(x / Math.max(0.08, radius * 0.62) - 0.35) * 0.14;
        y += topK * height * ridgeSlope;
      }
      const windExpose = Math.pow(Math.max(0, Math.cos(ang - 1.75)), 2.2);
      if (ny < 0.56) {
        const edgeK = Math.pow(1 - ny / 0.56, 1.25);
        const ridgeTongue = Math.max(0, r3 * 0.58 + Math.cos(ang * 5 - 0.85) * 0.42);
        const couloirTongue = Math.pow(Math.max(0, -r3), 1.38) * 0.72;
        y -= edgeK * (ridgeTongue * 0.24 + couloirTongue * 0.36) * height;
        y += edgeK * windExpose * 0.42 * height;
      }
    } else if (ny > 0.9) {
      y -= height * 0.04;
    }
    x += Math.pow(nyPeak, 1.65) * 1.06 * 0.22 * rScale;
    z -= nyPeak * 1.06 * 0.10 * rScale;
    y += ny * 0.045 * height;
    pos.setXYZ(i, x, y, z);
  }
  computeSmoothNormals(geo, 0.76);
  parts.push(applyTriplanarUVs(geo, 1.15));

  const az0 = -0.5 / 3 + 0.32;
  const subSnow = new THREE.CylinderGeometry(radius * 0.16, radius * 0.46, height * 0.44, 5, 1, false);
  const sp = subSnow.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    let x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
    const ny = clamp((y + height * 0.22) / (height * 0.44), 0, 1);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const a = Math.atan2(z, x);
      const s = 1.10 + 0.18 * Math.cos(a * 3 + 0.4) * (1 - ny * 0.25);
      x *= s; z *= s * (1 - 0.42 * Math.pow(ny, 1.3));
      if (ny < 0.42) y -= (1 - ny / 0.42) * Math.max(0, Math.cos(a * 3 + 0.4)) * height * 0.14;
      if (ny > 0.70) y += (x * 0.30) * ((ny - 0.70) / 0.30);
    }
    sp.setXYZ(i, x, y, z);
  }
  subSnow.rotateZ(-Math.cos(az0) * 0.14);
  subSnow.rotateX(Math.sin(az0) * 0.14);
  subSnow.translate(Math.cos(az0) * 1.06 * 0.50 * rScale - 0.06 * rScale, -height * 0.28, Math.sin(az0) * 1.06 * 0.50 * rScale);
  computeSmoothNormals(subSnow, 0.78);
  parts.push(applyTriplanarUVs(subSnow, 1.25));

  return mergeStaticGeos(parts);
}

function makeTalusBoulderGeo(radius) {
  // 多面解理倒角花岗/玄武巨岩（锋利低面解理面 + 贴地宽基 + 伴生碎砾）
  const sculptRock = (r, seed) => {
    const geo = new THREE.IcosahedronGeometry(r, 0);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const len = Math.hypot(x, y, z) || 1;
      const nx = x / len, ny = y / len, nz = z / len;
      const f1 = Math.max(0, nx * 0.82 + ny * 0.52 + nz * 0.24 - 0.54);
      const f2 = Math.max(0, -nx * 0.72 + ny * 0.44 - nz * 0.53 - 0.50);
      const f3 = Math.max(0, nx * 0.26 + ny * 0.62 - nz * 0.74 - 0.52);
      const f4 = Math.max(0, -nx * 0.35 + ny * 0.30 + nz * 0.89 - 0.56);
      const cleave = 1.0 - (f1 * 0.42 + f2 * 0.38 + f3 * 0.36 + f4 * 0.34);
      const ang = Math.atan2(z, x);
      const strata = 1.0 + 0.075 * Math.sin(ny * 7.5 + nx * 2.2 + seed) + 0.088 * Math.cos(ang * 2.0 + 0.6 + seed);
      x *= cleave * strata * 1.12;
      y *= cleave * (0.94 + 0.06 * Math.cos(ang * 3.0 + seed));
      z *= cleave * (1.06 - 0.075 * Math.sin(ang * 2.0 + 0.6 + seed));
      if (y < -r * 0.24) {
        y = -r * 0.24 + (y + r * 0.24) * 0.36;
      }
      pos.setXYZ(i, x, y, z);
    }
    computeSmoothNormals(geo, 0.36);
    return applyTriplanarUVs(geo, 1.15 / Math.max(0.20, r));
  };

  const parts = [sculptRock(radius, 0.0)];
  if (radius >= 0.35) {
    const scree = new THREE.OctahedronGeometry(radius * 0.42, 0);
    scree.scale(1.18, 0.68, 0.96);
    scree.rotateY(0.85);
    scree.translate(radius * 0.66, -radius * 0.16, radius * 0.26);
    computeSmoothNormals(scree, 0.35);
    parts.push(applyTriplanarUVs(scree, 1.25 / Math.max(0.20, radius)));
  }
  return mergeStaticGeos(parts);
}

// ---------- Wave 8 + Wave 2 AAA 海岸木制码头 / 石砌拱桥 / 帆船商船 / 古遗迹 / 路标 / 浮标组合雕塑几何 ----------
function makePierDeckGeo() {
  // 重型倒角纵梁 + 横向托梁 + 岸边倒角登桥斜坡（local +Z 伸向海面，支持 PBR 风化木纹）
  const parts = [];
  const deck = makeBeveledBlockGeo(0.74, 0.068, 1.56, 0.012, 1.25);
  deck.translate(0, 0, 0.86);
  parts.push(deck);
  for (const sx of [-0.30, 0.30]) {
    const rail = makeBeveledBlockGeo(0.088, 0.10, 1.56, 0.012, 1.35);
    rail.translate(sx, -0.068, 0.86);
    parts.push(rail);
  }
  // 3 道底部横托梁（跨接双纵梁，强化真实木栈桥工程骨架）
  for (const tz of [0.34, 0.94, 1.54]) {
    const joist = makeBeveledBlockGeo(0.78, 0.072, 0.085, 0.010, 1.35);
    joist.translate(0, -0.078, tz);
    parts.push(joist);
  }
  const ramp = makeBeveledBlockGeo(0.72, 0.064, 0.46, 0.012, 1.25);
  ramp.rotateX(0.28);
  ramp.translate(0, -0.04, -0.04);
  parts.push(ramp);
  return mergeStaticGeos(parts);
}

function makePierPlanksGeo() {
  // 5 块加宽逐片倒角错落木栈板 + 双侧系泊护轮木缘 + 码头前端重型防撞护木
  const parts = [];
  for (let i = 0; i < 5; i++) {
    const w = 0.78 + ((i * 3) % 3 - 1) * 0.022;
    const plank = makeBeveledBlockGeo(w, 0.030, 0.26, 0.006, 1.55);
    plank.translate((i % 2 ? 0.012 : -0.012), 0.046 + (i % 3 === 0 ? 0.003 : 0), 0.22 + i * 0.305);
    parts.push(plank);
  }
  for (const sx of [-0.36, 0.36]) {
    const curb = makeBeveledBlockGeo(0.056, 0.048, 1.48, 0.008, 1.4);
    curb.translate(sx, 0.070, 0.88);
    parts.push(curb);
  }
  const headTrim = makeBeveledBlockGeo(0.84, 0.062, 0.095, 0.010, 1.35);
  headTrim.translate(0, 0.062, 1.62);
  parts.push(headTrim);
  return mergeStaticGeos(parts);
}

function makePierPilingsGeo() {
  // 6 根 5 棱粗壮浸水圆木桩 + 水上斜撑 + 双系泊缆柱 + 渔灯挑臂
  const parts = [];
  for (const sz of [0.28, 0.94, 1.56]) {
    for (const sx of [-0.33, 0.33]) {
      const tall = sz > 1.4 ? 0.98 : 0.80;
      const post = new THREE.CylinderGeometry(0.052, 0.070, tall, 5);
      scaleGeoUVs(post, 1.6, 1.8);
      post.translate(sx, (sz > 1.4 ? -0.09 : -0.18), sz);
      parts.push(post);
    }
    if (sz > 0.5) {
      const brace1 = makeBeveledBlockGeo(0.68, 0.040, 0.040, 0.006, 1.5);
      brace1.rotateZ(0.36);
      brace1.translate(0, -0.22, sz);
      parts.push(brace1);
    }
  }
  for (const bx of [-0.28, 0.28]) {
    const bPost = new THREE.CylinderGeometry(0.042, 0.056, 0.17, 5);
    bPost.translate(bx, 0.13, 1.38);
    parts.push(bPost);
  }
  const lampPole = new THREE.CylinderGeometry(0.028, 0.040, 0.74, 5);
  lampPole.translate(-0.33, 0.57, 1.56);
  parts.push(lampPole);
  const lampArm = makeBeveledBlockGeo(0.24, 0.034, 0.036, 0.006, 1.6);
  lampArm.translate(-0.23, 0.88, 1.56);
  parts.push(lampArm);
  return mergeStaticGeos(parts);
}

function makePierCargoGeo() {
  // 补给木箱、6 棱弧腰橡木酒桶与盘绕粗麻系泊缆绳
  const parts = [];
  const crate = makeBeveledBlockGeo(0.22, 0.20, 0.22, 0.012, 1.5);
  crate.rotateY(0.26);
  crate.translate(0.16, 0.15, 1.24);
  parts.push(crate);
  const crateTop = makeBeveledBlockGeo(0.14, 0.12, 0.14, 0.010, 1.6);
  crateTop.rotateY(-0.18);
  crateTop.translate(0.17, 0.30, 1.23);
  parts.push(crateTop);
  const barrel = makeBilgedBarrelGeo(0.102, 0.082, 0.23, 6);
  barrel.translate(-0.14, 0.165, 1.08);
  parts.push(barrel);
  const rope1 = new THREE.TorusGeometry(0.084, 0.024, 4, 8);
  rope1.rotateX(Math.PI / 2);
  rope1.translate(0.14, 0.084, 0.62);
  parts.push(rope1);
  return mergeStaticGeos(parts);
}

function makePierBrassGeo() {
  // 码头锻铜五金（圆顶系泊柱铜帽 + 渔灯六角雨檐、顶珠与货箱铜包带）
  const parts = [];
  for (const bx of [-0.28, 0.28]) {
    const cap = new THREE.CylinderGeometry(0.052, 0.044, 0.032, 6);
    cap.translate(bx, 0.218, 1.38);
    parts.push(cap);
  }
  const hood = new THREE.ConeGeometry(0.102, 0.072, 6);
  hood.translate(-0.15, 0.878, 1.56);
  parts.push(hood);
  const finial = new THREE.OctahedronGeometry(0.028, 0);
  finial.translate(-0.15, 0.928, 1.56);
  parts.push(finial);
  const clasp = makeBeveledBlockGeo(0.232, 0.022, 0.040, 0.004, 1.5);
  clasp.rotateY(0.26);
  clasp.translate(0.16, 0.252, 1.24);
  parts.push(clasp);
  const hoop = new THREE.CylinderGeometry(0.098, 0.098, 0.022, 6);
  hoop.translate(-0.14, 0.16, 1.08);
  parts.push(hoop);
  return mergeStaticGeos(parts);
}

// ---------- Wave 9 + Wave 2 3D 皇家驿道石砌拱桥堤道 & 路畔矮石护墙组合雕塑几何 ----------
function makeCausewayArchWallGeo() {
  // 沿局部 X 延伸（跨度 1.98），局部 +Z 面向水域，底部深扎 -0.72；含三角破浪分水墩、9 块精雕拱券与倒角条石胸墙
  const parts = [];
  for (const sx of [-0.68, 0.68]) {
    const pier = makeBeveledBlockGeo(0.56, 1.06, 0.26, 0.018, 1.15);
    pier.translate(sx, -0.19, 0.0);
    parts.push(pier);
    // 尖锐三角破浪分水墩（cutwater starling buttress）+ 斜坡石帽
    const cutwater = new THREE.CylinderGeometry(0.11, 0.145, 0.84, 3);
    cutwater.rotateY(Math.PI);
    cutwater.scale(1.15, 1.0, 1.25);
    cutwater.translate(sx, -0.28, 0.17);
    computeSmoothNormals(cutwater, 0.26);
    parts.push(applyTriplanarUVs(cutwater, 1.2));
    const cwCap = new THREE.ConeGeometry(0.13, 0.12, 3);
    cwCap.rotateY(Math.PI);
    cwCap.scale(1.15, 1.0, 1.25);
    cwCap.translate(sx, 0.20, 0.17);
    computeSmoothNormals(cwCap, 0.26);
    parts.push(applyTriplanarUVs(cwCap, 1.2));
  }
  // 上层连续倒角护墙胸墙 + 凹槽装饰线脚
  const spandrel = makeBeveledBlockGeo(1.94, 0.165, 0.21, 0.014, 1.25);
  spandrel.translate(0, 0.27, 0.0);
  parts.push(spandrel);
  const stringCourse = makeBeveledBlockGeo(1.96, 0.044, 0.25, 0.008, 1.3);
  stringCourse.translate(0, 0.34, 0.005);
  parts.push(stringCourse);
  // 5 块径向半圆石拱券块（精简高面效比）
  const archR = 0.365;
  for (let i = 0; i < 5; i++) {
    const a = -1.16 + (i / 4) * 2.32;
    const isKey = i === 2;
    const blk = makeBeveledBlockGeo(isKey ? 0.175 : 0.195, isKey ? 0.17 : 0.135, isKey ? 0.28 : 0.25, 0.012, 1.35);
    blk.rotateZ(-a);
    blk.translate(Math.sin(a) * archR, -0.05 + Math.cos(a) * archR, 0.012);
    parts.push(blk);
  }
  // 两端倒角方柱石墩
  for (const sx of [-0.88, 0.88]) {
    const post = makeBeveledBlockGeo(0.24, 0.48, 0.24, 0.018, 1.25);
    post.translate(sx, 0.22, 0.0);
    parts.push(post);
  }
  return mergeStaticGeos(parts);
}

function makeCausewayCopingGeo() {
  // 连续倒角浅石灰岩压顶石板 + 金字塔端柱石帽
  const parts = [];
  for (const [sx, jy] of [[-0.36, 0.002], [0.36, -0.002]]) {
    const cap = makeBeveledBlockGeo(0.70, 0.068, 0.26, 0.014, 1.3);
    cap.translate(sx, 0.382 + jy, 0.0);
    parts.push(cap);
  }
  for (const sx of [-0.88, 0.88]) {
    const topCap = makeBeveledBlockGeo(0.28, 0.062, 0.28, 0.014, 1.3);
    topCap.translate(sx, 0.482, 0.0);
    parts.push(topCap);
    const pyr = new THREE.ConeGeometry(0.165, 0.075, 4);
    pyr.rotateY(Math.PI / 4);
    pyr.translate(sx, 0.545, 0.0);
    computeSmoothNormals(pyr, 0.25);
    parts.push(applyTriplanarUVs(pyr, 1.3));
  }
  return mergeStaticGeos(parts);
}

function makeCausewayDeckGeo() {
  // Wave 48 + Wave 2：临水海峡石拱桥干燥条石桥面（顶面严守局部 y=0，宽 1.66 严守陆地格，带倒角路缘石与水下石座）
  const parts = [];
  const slab = makeBeveledBlockGeo(2.04, 0.22, 1.66, 0.014, 0.95);
  slab.translate(0, -0.11, 0);
  parts.push(slab);
  for (const sz of [-0.75, 0.75]) {
    const curb = makeBeveledBlockGeo(2.02, 0.052, 0.14, 0.012, 1.2);
    curb.translate(0, 0.010, sz);
    parts.push(curb);
  }
  for (const sx of [-0.66, 0.66]) {
    const beam = makeBeveledBlockGeo(0.52, 0.48, 1.48, 0.018, 1.0);
    beam.translate(sx, -0.44, 0);
    parts.push(beam);
  }
  return mergeStaticGeos(parts);
}

function makeRoadsideWallGeo() {
  // 倒角砌石乡野矮护墙（阶梯基脚 + 条石墙身 + 倒角端柱，底部埋深 -0.26 贴合坡地）
  const parts = [];
  const plinth = makeBeveledBlockGeo(1.78, 0.24, 0.22, 0.014, 1.2);
  plinth.translate(0, -0.14, 0.0);
  parts.push(plinth);
  const body = makeBeveledBlockGeo(1.74, 0.38, 0.18, 0.014, 1.25);
  body.translate(0, 0.10, 0.0);
  parts.push(body);
  for (const sx of [-0.84, 0.84]) {
    const pier = makeBeveledBlockGeo(0.23, 0.64, 0.23, 0.016, 1.25);
    pier.translate(sx, 0.05, 0.0);
    parts.push(pier);
  }
  return mergeStaticGeos(parts);
}

function makeRoadsideWallCapGeo() {
  // 连续倒角浅石灰岩压顶石板与端柱斜尖石帽
  const parts = [];
  const cap = makeBeveledBlockGeo(1.42, 0.058, 0.22, 0.014, 1.3);
  cap.translate(0, 0.312, 0.0);
  parts.push(cap);
  for (const sx of [-0.84, 0.84]) {
    const pCap = makeBeveledBlockGeo(0.27, 0.058, 0.27, 0.014, 1.3);
    pCap.translate(sx, 0.392, 0.0);
    parts.push(pCap);
    const crown = new THREE.ConeGeometry(0.15, 0.064, 4);
    crown.rotateY(Math.PI / 4);
    crown.translate(sx, 0.448, 0.0);
    computeSmoothNormals(crown, 0.25);
    parts.push(applyTriplanarUVs(crown, 1.35));
  }
  return mergeStaticGeos(parts);
}

// ---------- Wave 10 + Wave 2 搭接板弧线帆船 / 远海商船 / 凯尔特立石冢 / 旅人营火雕塑几何 ----------
function makeSailboatHullGeo() {
  // 搭接板（clinker-planked）弧线木帆船船体（局部 +Z 尖锐船艏 + 突出龙骨 + 翘首舷弧 + 敞口舱内木坐板）
  const parts = [];
  const hull = new THREE.BoxGeometry(0.54, 0.28, 1.24, 2, 1, 4);
  const pos = hull.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nz = clamp(z / 0.62, -1, 1);
    const ny = clamp((y + 0.14) / 0.28, 0, 1);
    const bowTaper = nz > 0 ? Math.pow(Math.max(0.03, 1 - nz * 0.96), 0.58) : (0.56 + 0.44 * Math.pow(1 + nz, 0.72));
    const keelTaper = 0.34 + 0.66 * Math.pow(ny, 0.64);
    const clinker = 1.0 + 0.045 * Math.sin(ny * Math.PI * 5.0) * (1 - Math.abs(nz) * 0.45);
    x *= bowTaper * keelTaper * clinker;
    y += (nz * nz) * 0.092 + Math.max(0, nz) * 0.062 + Math.max(0, -nz - 0.4) * 0.045;
    if (ny > 0.84 && Math.abs(x) < 0.155 && nz > -0.64 && nz < 0.56) {
      y -= 0.072;
    }
    pos.setXYZ(i, x, y + 0.08, z);
  }
  computeSmoothNormals(hull, 0.55);
  parts.push(applyTriplanarUVs(hull, 1.35));
  const keel = makeBeveledBlockGeo(0.048, 0.085, 1.02, 0.008, 1.4);
  keel.translate(0, -0.055, -0.02);
  parts.push(keel);
  const stem = makeTaperedLimbGeo([
    [0, -0.04, 0.46],
    [0,  0.10, 0.60],
    [0,  0.29, 0.66],
  ], 0.032, 0.020, 3, 2.0, true);
  parts.push(stem);
  for (const bz of [-0.22, 0.22]) {
    const bench = makeBeveledBlockGeo(0.32, 0.030, 0.095, 0.006, 1.5);
    bench.translate(0, 0.185, bz);
    parts.push(bench);
  }
  return mergeStaticGeos(parts);
}

function makeSailboatTrimGeo() {
  // 5 棱渐收主桅 + 弧形横桁 + 下帆杆 + 船首斜桅 + 雕刻船舵与舵柄
  const parts = [];
  const mast = new THREE.CylinderGeometry(0.022, 0.038, 1.42, 5);
  scaleGeoUVs(mast, 1.5, 2.2);
  mast.translate(0, 0.81, 0.04);
  parts.push(mast);
  const yard = new THREE.CylinderGeometry(0.014, 0.020, 0.76, 5);
  yard.rotateZ(Math.PI / 2);
  yard.translate(0, 1.24, 0.07);
  parts.push(yard);
  const boom = new THREE.CylinderGeometry(0.013, 0.019, 0.70, 5);
  boom.rotateZ(Math.PI / 2);
  boom.translate(0, 0.44, 0.07);
  parts.push(boom);
  const bowsprit = new THREE.CylinderGeometry(0.013, 0.024, 0.46, 4);
  bowsprit.rotateX(Math.PI / 2 - 0.34);
  bowsprit.translate(0, 0.31, 0.69);
  parts.push(bowsprit);
  const rudder = makeBeveledBlockGeo(0.034, 0.25, 0.14, 0.006, 1.6);
  rudder.translate(0, 0.08, -0.63);
  parts.push(rudder);
  const tiller = new THREE.CylinderGeometry(0.010, 0.013, 0.24, 4);
  tiller.rotateX(Math.PI / 2 - 0.12);
  tiller.translate(0, 0.23, -0.52);
  parts.push(tiller);
  return mergeStaticGeos(parts);
}

function makeSailboatSailGeo() {
  // 迎风饱满鼓胀亚麻主方帆（凹弧 roach）+ 弯曲鼓风三角前帆（jib）+ 轻巧顶帆
  const parts = [];
  const sail = new THREE.PlaneGeometry(0.68, 0.78, 4, 4);
  const pos = sail.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const u = clamp(x / 0.68 + 0.5, 0, 1);
    const v = clamp(y / 0.78 + 0.5, 0, 1);
    const topScale = 1.05 - v * 0.16;
    x *= topScale;
    const roach = (1 - v) * (1 - v) * Math.sin(u * Math.PI) * 0.075;
    y += roach;
    const seamWave = Math.sin(v * Math.PI * 4.0) * 0.008;
    const belly = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.19 + Math.sin(v * Math.PI) * 0.055 + seamWave;
    z += belly;
    pos.setXYZ(i, x, y + 0.84, z + 0.09);
  }
  computeSmoothNormals(sail, 0.95);
  parts.push(sail);

  const jib = new THREE.PlaneGeometry(0.56, 0.86, 3, 3);
  const jPos = jib.attributes.position;
  for (let i = 0; i < jPos.count; i++) {
    const px = jPos.getX(i), py = jPos.getY(i);
    const u = clamp(px / 0.56 + 0.5, 0, 1);
    const v = clamp(py / 0.86 + 0.5, 0, 1);
    const span = (1 - v * 0.96);
    const zCoord = 0.14 + u * span * 0.68;
    const yCoord = 0.42 + v * 0.90 - u * span * 0.06;
    const xBulge = Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.095 + 0.012;
    jPos.setXYZ(i, xBulge, yCoord, zCoord);
  }
  computeSmoothNormals(jib, 0.92);
  parts.push(jib);

  const topsail = new THREE.PlaneGeometry(0.40, 0.22, 3, 2);
  const tPos = topsail.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    let x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
    const u = clamp(x / 0.40 + 0.5, 0, 1);
    const v = clamp(y / 0.22 + 0.5, 0, 1);
    x *= (1.06 - v * 0.24);
    z += Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.065 + 0.025;
    tPos.setXYZ(i, x, y + 1.35, z + 0.08);
  }
  computeSmoothNormals(topsail, 0.92);
  parts.push(topsail);
  return mergeStaticGeos(parts);
}

function makeCaravelGoldGeo() {
  // 远海商队帆船镀金饰件（船艏雕花女神像 + 艉楼金栏柱头 + 左右舷 6 枚黄铜炮窗环 + 瞭望台金箍 + 桅顶金球）
  const parts = [];
  const figBody = new THREE.ConeGeometry(0.044, 0.17, 7);
  figBody.rotateX(Math.PI / 2 - 0.30);
  figBody.translate(0, 0.28, 0.67);
  parts.push(figBody);
  const figCrest = new THREE.OctahedronGeometry(0.040, 0);
  figCrest.translate(0, 0.32, 0.74);
  parts.push(figCrest);
  const sternRail = makeBeveledBlockGeo(0.37, 0.034, 0.034, 0.005, 1.5);
  sternRail.translate(0, 0.40, -0.56);
  parts.push(sternRail);
  for (const sx of [-0.175, 0.175]) {
    const sideRail = makeBeveledBlockGeo(0.028, 0.030, 0.30, 0.005, 1.5);
    sideRail.translate(sx, 0.39, -0.43);
    parts.push(sideRail);
    const finial = new THREE.OctahedronGeometry(0.028, 0);
    finial.translate(sx, 0.432, -0.56);
    parts.push(finial);
  }
  const portSpecs = [[-0.25, 0.195, 0.18], [0.0, 0.215, 0.17], [0.23, 0.185, 0.18]];
  for (const side of [-1, 1]) {
    for (const [pz, pxAbs, py] of portSpecs) {
      const port = new THREE.CylinderGeometry(0.026, 0.026, 0.026, 8);
      port.rotateZ(Math.PI / 2);
      port.translate(side * pxAbs, py, pz);
      parts.push(port);
    }
  }
  const nestRing = new THREE.TorusGeometry(0.092, 0.016, 6, 12);
  nestRing.rotateX(Math.PI / 2);
  nestRing.translate(0, 1.34, 0.04);
  parts.push(nestRing);
  const mastFinial = new THREE.OctahedronGeometry(0.044, 0);
  mastFinial.translate(0, 1.56, 0.04);
  parts.push(mastFinial);
  return mergeStaticGeos(parts);
}

function makeCaravelRigGeo() {
  // 高翘倒角艉楼舱体 + 八角棱肋瞭望斗 + 顶帆横桁 + 双排绷紧绳梯支索 + 前斜支索 + 甲板盘绳
  const parts = [];
  const sternHouse = makeBeveledBlockGeo(0.34, 0.16, 0.28, 0.012, 1.4);
  sternHouse.translate(0, 0.30, -0.42);
  parts.push(sternHouse);
  const sternRoof = makeBeveledBlockGeo(0.37, 0.032, 0.31, 0.008, 1.4);
  sternRoof.translate(0, 0.385, -0.42);
  parts.push(sternRoof);
  const nest = new THREE.CylinderGeometry(0.092, 0.066, 0.078, 8);
  nest.translate(0, 1.30, 0.04);
  parts.push(nest);
  const topYard = new THREE.CylinderGeometry(0.012, 0.014, 0.44, 6);
  topYard.rotateZ(Math.PI / 2);
  topYard.translate(0, 1.45, 0.07);
  parts.push(topYard);
  for (const side of [-1, 1]) {
    for (const sz of [-0.04, 0.09]) {
      const shroud = new THREE.CylinderGeometry(0.007, 0.009, 1.06, 4);
      shroud.rotateZ(side * 0.17);
      shroud.translate(side * 0.115, 0.76, sz);
      parts.push(shroud);
    }
  }
  const stay = new THREE.CylinderGeometry(0.008, 0.009, 1.22, 4);
  stay.rotateX(-0.56);
  stay.translate(0, 0.81, 0.37);
  parts.push(stay);
  const rope = new THREE.TorusGeometry(0.065, 0.018, 6, 10);
  rope.rotateX(Math.PI / 2);
  rope.translate(-0.08, 0.215, 0.24);
  parts.push(rope);
  return mergeStaticGeos(parts);
}

function makeCaravelCrimsonGeo() {
  // 贴合鼓胀主帆弧面的皇家绯红十字纹章 + 随风起伏飘扬的燕尾绯红长旗
  const parts = [];
  const crossV = makeBeveledBlockGeo(0.072, 0.34, 0.058, 0.006, 1.5);
  crossV.translate(0, 0.86, 0.312);
  parts.push(crossV);
  const crossH = makeBeveledBlockGeo(0.29, 0.072, 0.054, 0.006, 1.5);
  crossH.translate(0, 0.89, 0.304);
  parts.push(crossH);
  // 迎风 S 形波浪飘扬燕尾桅旗
  const pen = new THREE.PlaneGeometry(0.42, 0.095, 6, 2);
  pen.rotateY(Math.PI / 2);
  const pPos = pen.attributes.position;
  for (let i = 0; i < pPos.count; i++) {
    let x = pPos.getX(i), y = pPos.getY(i), z = pPos.getZ(i);
    const t = clamp((-z + 0.21) / 0.42, 0, 1); // 0=旗杆, 1=旗尾
    y *= (1.0 - t * 0.42);
    // 燕尾分叉微凹
    if (t > 0.84 && Math.abs(y) < 0.018) z += 0.055;
    x += Math.sin(t * Math.PI * 2.0) * 0.028 * t;
    pPos.setXYZ(i, x, y + 1.50, z - 0.17);
  }
  computeSmoothNormals(pen, 0.9);
  parts.push(pen);
  return mergeStaticGeos(parts);
}

function makeCaravelTransomGeo() {
  const parts = [];
  for (const wx of [-0.098, 0, 0.098]) {
    const pane = new THREE.BoxGeometry(0.060, 0.072, 0.024);
    pane.translate(wx, 0.308, -0.566);
    parts.push(pane);
  }
  return mergeStaticGeos(parts);
}

function makeSailboatPennantGeo() {
  // 桅顶随风柔波飘扬的燕尾王国旗 + 雕花顶饰
  const parts = [];
  const flag = new THREE.PlaneGeometry(0.32, 0.105, 5, 2);
  flag.rotateY(Math.PI / 2);
  const fPos = flag.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    let x = fPos.getX(i), y = fPos.getY(i), z = fPos.getZ(i);
    const t = clamp((-z + 0.16) / 0.32, 0, 1);
    y *= (1.0 - t * 0.48);
    if (t > 0.82 && Math.abs(y) < 0.018) z += 0.048;
    x += Math.sin(t * Math.PI * 1.8) * 0.024 * t;
    fPos.setXYZ(i, x, y + 1.48, z - 0.12);
  }
  computeSmoothNormals(flag, 0.9);
  parts.push(flag);
  const finial = new THREE.OctahedronGeometry(0.038, 0);
  finial.translate(0, 1.54, 0.04);
  parts.push(finial);
  return mergeStaticGeos(parts);
}

function makeStandingCairnGeo() {
  // 凯尔特风化雕刻巨石立碑（menhir）+ 3 层平衡扁平石冢（cairn）+ 倾倚副碑 + 2 块多面解理苔石裙
  const parts = [];
  const menhir = new THREE.CylinderGeometry(0.085, 0.185, 0.94, 6, 2);
  const mPos = menhir.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    let x = mPos.getX(i), y = mPos.getY(i), z = mPos.getZ(i);
    const ny = clamp((y + 0.47) / 0.94, 0, 1);
    const ang = Math.atan2(z, x);
    x *= 1.28 * (1 + 0.09 * Math.cos(ang * 3 + ny * 2.2));
    z *= 0.72 * (1 + 0.08 * Math.sin(ang * 2 - ny * 3.0));
    if (ny > 0.80) y += (x * 0.36) * ((ny - 0.80) / 0.20);
    mPos.setXYZ(i, x, y, z);
  }
  menhir.rotateZ(0.08);
  menhir.rotateX(-0.04);
  menhir.translate(0.02, 0.40, 0);
  computeSmoothNormals(menhir, 0.38);
  parts.push(applyTriplanarUVs(menhir, 1.3));

  const stackSpecs = [
    { r: 0.165, sy: 0.44, y: 0.06, ox: -0.27, oz: 0.13, rot: 0.3 },
    { r: 0.132, sy: 0.42, y: 0.17, ox: -0.26, oz: 0.12, rot: 1.5 },
    { r: 0.092, sy: 0.44, y: 0.27, ox: -0.27, oz: 0.12, rot: 2.6 },
  ];
  for (const st of stackSpecs) {
    const slab = makeTalusBoulderGeo(st.r);
    slab.scale(1.18, st.sy, 1.02);
    slab.rotateY(st.rot);
    slab.translate(st.ox, st.y, st.oz);
    parts.push(slab);
  }
  const sideSlab = makeBeveledBlockGeo(0.16, 0.46, 0.10, 0.022, 1.5);
  sideSlab.rotateZ(-0.16);
  sideSlab.rotateY(0.42);
  sideSlab.translate(0.25, 0.19, -0.11);
  parts.push(sideSlab);
  for (const [bx, bz, r, rot] of [[0.15, 0.21, 0.125, 0.4], [-0.12, -0.20, 0.115, 1.7]]) {
    const rock = makeTalusBoulderGeo(r);
    rock.scale(1.18, 0.62, 1.04);
    rock.rotateY(rot);
    rock.translate(bx, 0.045, bz);
    parts.push(rock);
  }
  return mergeStaticGeos(parts);
}

function makeCairnMossCapGeo() {
  // 附着于凯尔特立石肩头与叠石冢顶的雕塑有机苔藓/寒霜植冠
  const parts = [];
  const cap1 = _makeSculptedLeafPuff(0.105, 0.6);
  cap1.scale(1.25, 0.48, 0.92);
  cap1.translate(-0.02, 0.86, -0.02);
  parts.push(cap1);
  const cap2 = _makeSculptedLeafPuff(0.082, 2.1);
  cap2.scale(1.18, 0.46, 1.02);
  cap2.translate(-0.27, 0.36, 0.12);
  parts.push(cap2);
  const cap3 = _makeSculptedLeafPuff(0.072, 3.8);
  cap3.scale(1.22, 0.45, 0.95);
  cap3.translate(0.22, 0.41, -0.11);
  parts.push(cap3);
  return mergeStaticGeos(parts);
}

function makeCampfireRingGeo() {
  // 9 枚细分倒角围炉卵石 + 微微隆起灰烬火床 + 5 根交叉焦木柴薪 + 旅人歇脚分叉原木凳
  const parts = [];
  const ashBed = new THREE.CylinderGeometry(0.19, 0.23, 0.045, 9);
  ashBed.translate(0, 0.02, 0);
  parts.push(applyTriplanarUVs(ashBed, 1.8));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TWO_PI + 0.15;
    const r = 0.068 + (i % 3) * 0.008;
    const st = makeTalusBoulderGeo(r);
    st.scale(1.18, 0.62, 0.98);
    st.rotateY(a + 0.5);
    st.translate(Math.cos(a) * 0.23, 0.042, Math.sin(a) * 0.23);
    parts.push(st);
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TWO_PI + 0.35;
    const log = new THREE.CylinderGeometry(0.022, 0.032, 0.36, 7);
    log.rotateZ(Math.PI / 2 - 0.26);
    log.rotateY(a);
    log.translate(Math.cos(a) * 0.035, 0.076, Math.sin(a) * 0.035);
    parts.push(log);
  }
  // 篝火旁旅人歇脚粗原木坐凳 + 两端支石
  const seat = new THREE.CylinderGeometry(0.068, 0.076, 0.50, 8);
  seat.rotateZ(Math.PI / 2);
  seat.rotateY(0.45);
  seat.translate(0.38, 0.075, 0.29);
  parts.push(seat);
  for (const sOff of [-0.16, 0.16]) {
    const chock = makeTalusBoulderGeo(0.055);
    chock.scale(1.1, 0.65, 1.0);
    chock.translate(0.38 + Math.cos(0.45) * sOff, 0.03, 0.29 - Math.sin(0.45) * sOff);
    parts.push(chock);
  }
  return mergeStaticGeos(parts);
}

function makeCampfireFlameGeo() {
  // 5 缕旋扭跃动曲线火舌（中心主焰 + 4 瓣偏心卷曲副焰）
  const parts = [];
  parts.push(makeTaperedLimbGeo([
    [0.0, 0.06, 0.0],
    [0.02, 0.18, -0.01],
    [-0.015, 0.29, 0.015],
    [0.01, 0.39, 0.0],
  ], 0.095, 0.008, 6, 1.5, true));
  const tongues = [
    [[-0.05, 0.06, 0.03], [-0.08, 0.16, 0.05], [-0.04, 0.27, 0.02]],
    [[0.05, 0.06, -0.03], [0.08, 0.15, -0.05], [0.04, 0.25, -0.02]],
    [[0.03, 0.06, 0.05], [0.05, 0.14, 0.07], [0.02, 0.22, 0.04]],
    [[-0.04, 0.06, -0.04], [-0.06, 0.14, -0.06], [-0.02, 0.21, -0.03]],
  ];
  for (const pts of tongues) {
    parts.push(makeTaperedLimbGeo(pts, 0.052, 0.006, 5, 1.5, true));
  }
  return mergeStaticGeos(parts);
}

// ---------- Wave 11 + Wave 3 真 3D 弧面海岸白鸥 / 皇家城堡信鸽 / 疆域界碑石柱雕塑几何 ----------
function makeSeagullBodyGeo() {
  // 真 3D 流线海鸥机身 + 纤细脖颈尖喙 + 3D 窄燕尾羽（朝向 +Z）
  const parts = [];
  const torso = new THREE.SphereGeometry(1, 9, 6);
  torso.scale(0.048, 0.044, 0.142);
  torso.translate(0, 0.002, 0.004);
  parts.push(torso);
  const head = new THREE.SphereGeometry(1, 8, 6);
  head.scale(0.034, 0.033, 0.046);
  head.translate(0, 0.018, 0.148);
  parts.push(head);
  const beak = new THREE.ConeGeometry(0.012, 0.062, 5);
  beak.rotateX(Math.PI * 0.5 + 0.05);
  beak.translate(0, 0.014, 0.205);
  parts.push(beak);
  const tailGeo = new THREE.BoxGeometry(0.145, 0.012, 0.165, 4, 1, 2);
  const tPos = tailGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    let x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
    const t = clamp((0.0825 - z) / 0.165, 0, 1);
    x *= (0.36 + t * 0.68);
    // 燕尾中心略微内凹
    if (t > 0.65) z += (1 - Math.abs(x) / 0.085) * 0.022 * t;
    tPos.setXYZ(i, x, y + 0.002, z - 0.18);
  }
  tailGeo.computeVertexNormals();
  parts.push(tailGeo);
  return mergeStaticGeos(parts);
}

function makeSeagullWingGeo() {
  // 真 3D 标志性 M 形折角海鸥右翼内中段（高拱翼腕 + 空气动力翼型截面）
  return _makeAirfoilLoftGeo([
    { x: 0.00, y: 0.000, zLead:  0.070, zTrail: -0.065, thick: 0.034, camber: 0.012 },
    { x: 0.13, y: 0.034, zLead:  0.105, zTrail: -0.042, thick: 0.028, camber: 0.015 },
    { x: 0.26, y: 0.056, zLead:  0.116, zTrail: -0.026, thick: 0.022, camber: 0.013 },
    { x: 0.40, y: 0.024, zLead:  0.048, zTrail: -0.058, thick: 0.014, camber: 0.008 },
  ]);
}

function makeSeagullWingTipGeo() {
  // 真 3D 海鸥深灰黑外段初级飞羽翼尖（紧接内翼腕站顺势后掠微垂）
  return _makeAirfoilLoftGeo([
    { x: 0.39, y: 0.024, zLead:  0.048, zTrail: -0.058, thick: 0.014, camber: 0.008 },
    { x: 0.52, y: -0.006, zLead: -0.018, zTrail: -0.096, thick: 0.009, camber: 0.004 },
    { x: 0.63, y: -0.026, zLead: -0.088, zTrail: -0.125, thick: 0.005, camber: 0.002 },
  ]);
}

function makeDoveBodyGeo() {
  // 真 3D 圆润洁白皇家信鸽躯干 + 翘首小喙 + 优雅圆弧扇尾（与海鸥剪影清晰区分）
  const parts = [];
  const torso = new THREE.SphereGeometry(1, 9, 7);
  torso.scale(0.058, 0.054, 0.128);
  torso.translate(0, 0.004, 0.006);
  parts.push(torso);
  const head = new THREE.SphereGeometry(1, 8, 6);
  head.scale(0.038, 0.038, 0.044);
  head.translate(0, 0.028, 0.132);
  parts.push(head);
  const beak = new THREE.ConeGeometry(0.011, 0.036, 5);
  beak.rotateX(Math.PI * 0.5 + 0.12);
  beak.translate(0, 0.022, 0.175);
  parts.push(beak);
  const tailGeo = new THREE.BoxGeometry(0.165, 0.014, 0.155, 4, 1, 2);
  const tPos = tailGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    let x = tPos.getX(i), y = tPos.getY(i), z = tPos.getZ(i);
    const t = clamp((0.0775 - z) / 0.155, 0, 1);
    x *= (0.38 + t * 0.72);
    y += Math.cos((x / 0.10) * Math.PI * 0.5) * 0.010;
    tPos.setXYZ(i, x, y, z - 0.165);
  }
  tailGeo.computeVertexNormals();
  parts.push(tailGeo);
  return mergeStaticGeos(parts);
}

function makeDoveWingGeo() {
  // 真 3D 舒展柔和弧面皇家信鸽圆润右翼（左翼镜像复用，零显存冗余）
  return _makeAirfoilLoftGeo([
    { x: 0.00, y: 0.002, zLead:  0.078, zTrail: -0.076, thick: 0.036, camber: 0.014 },
    { x: 0.15, y: 0.028, zLead:  0.108, zTrail: -0.072, thick: 0.028, camber: 0.016 },
    { x: 0.30, y: 0.036, zLead:  0.088, zTrail: -0.082, thick: 0.018, camber: 0.012 },
    { x: 0.43, y: 0.020, zLead:  0.022, zTrail: -0.088, thick: 0.010, camber: 0.006 },
    { x: 0.49, y: 0.006, zLead: -0.026, zTrail: -0.072, thick: 0.005, camber: 0.002 },
  ]);
}

function makeWaystoneBodyGeo() {
  // 疆域交界处精雕六角阶梯石座 + 倒角符文碑身 + 线脚石檐 + 伴生解理界石
  const parts = [];
  const plinth1 = new THREE.CylinderGeometry(0.24, 0.30, 0.11, 6);
  plinth1.translate(0, 0.04, 0);
  parts.push(applyTriplanarUVs(plinth1, 1.3));
  const plinth2 = new THREE.CylinderGeometry(0.18, 0.23, 0.10, 6);
  plinth2.translate(0, 0.14, 0);
  parts.push(applyTriplanarUVs(plinth2, 1.3));
  const shaft = new THREE.CylinderGeometry(0.105, 0.165, 0.88, 6, 1);
  shaft.rotateY(Math.PI / 6);
  shaft.translate(0, 0.58, 0);
  computeSmoothNormals(shaft, 0.32);
  parts.push(applyTriplanarUVs(shaft, 1.35));
  const collar = makeBeveledBlockGeo(0.26, 0.078, 0.26, 0.014, 1.4);
  collar.translate(0, 0.86, 0);
  parts.push(collar);
  const sideRock = makeTalusBoulderGeo(0.12);
  sideRock.scale(1.18, 0.68, 1.0);
  sideRock.translate(0.25, 0.048, 0.14);
  parts.push(sideRock);
  return mergeStaticGeos(parts);
}

function makeWaystoneBrassCapGeo() {
  const parts = [];
  const cap = new THREE.ConeGeometry(0.155, 0.18, 6);
  cap.rotateY(Math.PI / 6);
  cap.translate(0, 1.10, 0);
  parts.push(cap);
  const collarRing = new THREE.TorusGeometry(0.132, 0.016, 4, 8);
  collarRing.rotateX(Math.PI / 2);
  collarRing.translate(0, 1.01, 0);
  parts.push(collarRing);
  const finial = new THREE.OctahedronGeometry(0.060, 0);
  finial.translate(0, 1.24, 0);
  parts.push(finial);
  const plaque = makeBeveledBlockGeo(0.165, 0.24, 0.245, 0.010, 1.5);
  plaque.translate(0, 0.62, 0);
  parts.push(plaque);
  return mergeStaticGeos(parts);
}

// ---------- Wave 12 + Wave 2 哥特风化古石残拱 / 六棱玄武岩尖塔程序化雕塑几何 ----------
function makeRuinedArchStoneGeo() {
  // 真正哥特式风化破损古石拱门（阶梯倒角柱础 + 线脚壁柱残墩 + 柱头冠石 + 7 块交错哥特拱券 voussoirs + 倾倒圆柱残节与砌石碎砾）
  const parts = [];
  // 1) 左侧较高哥特残柱（双层阶梯倒角 plinth + 凹槽壁柱身 + 柱头冠檐）
  const baseL1 = makeBeveledBlockGeo(0.42, 0.15, 0.42, 0.018, 1.2);
  baseL1.translate(-0.44, 0.02, 0);
  parts.push(baseL1);
  const baseL2 = makeBeveledBlockGeo(0.32, 0.12, 0.32, 0.016, 1.25);
  baseL2.translate(-0.44, 0.14, 0);
  parts.push(baseL2);
  const colL = makeBeveledBlockGeo(0.24, 0.94, 0.24, 0.020, 1.3);
  colL.rotateZ(0.04);
  colL.translate(-0.42, 0.64, 0);
  parts.push(colL);
  // 左侧柱身外侧强化扶壁石肋
  const pilL = makeBeveledBlockGeo(0.08, 0.86, 0.14, 0.012, 1.35);
  pilL.rotateZ(0.04);
  pilL.translate(-0.54, 0.60, 0);
  parts.push(pilL);
  const capL = makeBeveledBlockGeo(0.32, 0.10, 0.32, 0.016, 1.3);
  capL.rotateZ(0.04);
  capL.translate(-0.40, 1.12, 0);
  parts.push(capL);

  // 2) 右侧崩塌矮残柱（双层阶梯底座 + 断柱身 + 柱头残檐）
  const baseR1 = makeBeveledBlockGeo(0.40, 0.14, 0.40, 0.018, 1.2);
  baseR1.translate(0.44, 0.01, 0.04);
  parts.push(baseR1);
  const baseR2 = makeBeveledBlockGeo(0.30, 0.11, 0.30, 0.016, 1.25);
  baseR2.translate(0.44, 0.12, 0.04);
  parts.push(baseR2);
  const colR = makeBeveledBlockGeo(0.23, 0.66, 0.23, 0.020, 1.3);
  colR.rotateZ(-0.07);
  colR.translate(0.45, 0.48, 0.04);
  parts.push(colR);
  const capR = makeBeveledBlockGeo(0.30, 0.095, 0.30, 0.016, 1.3);
  capR.rotateZ(-0.07);
  capR.translate(0.47, 0.82, 0.04);
  parts.push(capR);

  // 3) 7 块交错哥特弧形石拱券块（左侧 5 块悬挑越过拱顶呈浪漫残破剪影，右侧 2 块起拱断口）
  const archR = 0.46;
  const archCy = 1.06;
  for (const [a, szW, szH] of [
    [-1.42, 0.16, 0.22],
    [-1.08, 0.17, 0.21],
    [-0.72, 0.17, 0.22],
    [-0.36, 0.18, 0.24],
    [ 0.02, 0.16, 0.23],
  ]) {
    const v = makeBeveledBlockGeo(szW, szH, 0.26, 0.016, 1.35);
    v.rotateZ(-a);
    v.translate(Math.sin(a) * archR + 0.03, archCy + Math.cos(a) * archR, 0.0);
    parts.push(v);
  }
  for (const [a, szW, szH] of [[1.38, 0.16, 0.20], [1.06, 0.15, 0.19]]) {
    const v = makeBeveledBlockGeo(szW, szH, 0.25, 0.016, 1.35);
    v.rotateZ(-a);
    v.translate(Math.sin(a) * archR + 0.02, archCy - 0.18 + Math.cos(a) * archR, 0.04);
    parts.push(v);
  }

  // 4) 门前散落的崩塌柱鼓、倒角断券石与解理砾石
  const drum = new THREE.CylinderGeometry(0.115, 0.125, 0.26, 10);
  drum.rotateZ(Math.PI / 2 - 0.15);
  drum.rotateY(0.62);
  drum.translate(0.06, 0.09, 0.36);
  computeSmoothNormals(drum, 0.45);
  parts.push(applyTriplanarUVs(drum, 1.4));
  const fallenBlk = makeBeveledBlockGeo(0.24, 0.13, 0.19, 0.016, 1.35);
  fallenBlk.rotateY(-0.48);
  fallenBlk.rotateZ(0.12);
  fallenBlk.translate(-0.22, 0.065, -0.32);
  parts.push(fallenBlk);
  const rubble = makeTalusBoulderGeo(0.13);
  rubble.scale(1.22, 0.62, 0.96);
  rubble.translate(0.26, 0.055, 0.24);
  parts.push(rubble);
  return mergeStaticGeos(parts);
}

function makeRuinedArchMossGeo() {
  // 披覆于哥特断拱顶缘、残柱肩与倾倒柱鼓上的有机垂苔与常春藤团簇
  const parts = [];
  const clusters = [
    { r: 0.145, sx: 1.55, sy: 0.50, sz: 1.08, x: -0.22, y: 1.50, z: 0.00, ph: 0.4 },
    { r: 0.115, sx: 1.35, sy: 0.48, sz: 1.02, x:  0.02, y: 1.58, z: 0.02, ph: 1.8 },
    { r: 0.125, sx: 1.32, sy: 0.52, sz: 1.04, x:  0.42, y: 1.04, z: 0.04, ph: 3.1 },
    { r: 0.095, sx: 1.40, sy: 0.44, sz: 1.10, x:  0.06, y: 0.19, z: 0.36, ph: 4.6 },
    { r: 0.088, sx: 1.25, sy: 0.46, sz: 0.96, x: -0.44, y: 0.22, z: 0.14, ph: 5.5 },
  ];
  for (const c of clusters) {
    const g = _makeSculptedLeafPuff(c.r, c.ph);
    g.scale(c.sx, c.sy, c.sz);
    g.translate(c.x, c.y, c.z);
    parts.push(g);
  }
  return mergeStaticGeos(parts);
}

function makeVolcanicSpireRockGeo() {
  // 龙域焦土雕塑六棱玄武岩柱状黑曜尖塔群（4 根阶梯斜切六棱柱簇 + 宽阔节理基台）
  const parts = [];
  const main = makeBasaltColumnGeo(0.11, 0.28, 1.72, 0.68);
  main.rotateZ(0.13);
  main.rotateX(-0.07);
  main.translate(0.0, 0.80, 0.0);
  parts.push(main);

  const s1 = makeBasaltColumnGeo(0.095, 0.22, 1.24, -0.62);
  s1.rotateZ(-0.26);
  s1.rotateX(0.14);
  s1.translate(-0.28, 0.54, 0.16);
  parts.push(s1);

  const s2 = makeBasaltColumnGeo(0.09, 0.20, 1.04, 0.58);
  s2.rotateZ(0.28);
  s2.rotateX(-0.18);
  s2.translate(0.28, 0.44, -0.14);
  parts.push(s2);

  const base = makeBasaltColumnGeo(0.42, 0.56, 0.30, 0.10);
  base.translate(0.0, 0.08, 0.0);
  parts.push(base);
  return mergeStaticGeos(parts);
}

function makeVolcanicSpireFissureGeo() {
  // 嵌于六棱玄武岩柱缝间的炽热熔岩裂脉（3 条环绕立面蜿蜒熔缝，3 棱高面效比）
  const parts = [];
  parts.push(makeTaperedLimbGeo([
    [0.06, 0.10, 0.23],
    [0.12, 0.66, 0.18],
    [0.13, 1.24, 0.10],
  ], 0.056, 0.016, 3, 2.0, true));
  parts.push(makeTaperedLimbGeo([
    [-0.18, 0.10, 0.24],
    [-0.28, 0.52, 0.25],
    [-0.34, 0.90, 0.22],
  ], 0.048, 0.014, 3, 2.0, true));
  parts.push(makeTaperedLimbGeo([
    [0.22, 0.10, -0.04],
    [0.32, 0.66, -0.14],
  ], 0.044, 0.014, 3, 2.0, true));
  return mergeStaticGeos(parts);
}

// ---------- Wave 15 + Wave 2 皇家驿道岔口雕纹里程踏石 / 引道灯碑 / 码头货箱 / 防波礁 / 海蚀柱 / 路标 / 浮标雕塑几何 ----------
function makeCrossroadsBoulderGeo() {
  const parts = [];
  const plinth = new THREE.CylinderGeometry(0.17, 0.21, 0.08, 6);
  plinth.translate(0, 0.04, 0);
  parts.push(applyTriplanarUVs(plinth, 1.4));
  const main = new THREE.CylinderGeometry(0.12, 0.16, 0.28, 6);
  main.translate(0, 0.20, 0);
  computeSmoothNormals(main, 0.42);
  parts.push(applyTriplanarUVs(main, 1.4));
  const dome = new THREE.SphereGeometry(0.122, 6, 3, 0, TWO_PI, 0, Math.PI * 0.55);
  dome.translate(0, 0.33, 0);
  computeSmoothNormals(dome, 0.72);
  parts.push(applyTriplanarUVs(dome, 1.4));
  for (const [bx, bz, r, sx, sy, rot] of [
    [0.24, 0.12, 0.145, 1.32, 0.46, 0.4],
    [-0.21, -0.10, 0.108, 1.18, 0.48, 1.9],
  ]) {
    const step = makeTalusBoulderGeo(r);
    step.scale(sx, sy, 1.02);
    step.rotateY(rot);
    step.translate(bx, 0.04, bz);
    parts.push(step);
  }
  return mergeStaticGeos(parts);
}

function makeCrossroadsMossGeo() {
  const parts = [];
  for (const [x, y, z, r, sx, sy, ph] of [
    [0.10, 0.055, -0.14, 0.135, 1.42, 0.42, 0.5],
    [-0.14, 0.052, 0.14, 0.115, 1.25, 0.38, 2.0],
  ]) {
    const m = _makeSculptedLeafPuff(r, ph);
    m.scale(sx, sy, 1.15);
    m.translate(x, y, z);
    parts.push(m);
  }
  return mergeStaticGeos(parts);
}

// ---------- Wave 69 + Wave 2 皇家驿道/城堡与石桥引道雕石里程灯碑（严格 minY = 0 贴地、倒角石艺 + 凹弧尖帽） ----------
function makeApproachMilestonePillarGeo() {
  const parts = [];
  const plinth1 = new THREE.CylinderGeometry(0.21, 0.25, 0.09, 6);
  plinth1.translate(0, 0.045, 0);
  parts.push(applyTriplanarUVs(plinth1, 1.35));
  const shaft = new THREE.CylinderGeometry(0.115, 0.165, 0.62, 6);
  shaft.translate(0, 0.40, 0);
  computeSmoothNormals(shaft, 0.32);
  parts.push(applyTriplanarUVs(shaft, 1.35));
  const cornice = new THREE.CylinderGeometry(0.18, 0.135, 0.09, 6);
  cornice.translate(0, 0.745, 0);
  parts.push(applyTriplanarUVs(cornice, 1.35));
  for (const [px, pz] of [[-0.084, -0.084], [0.084, 0.084]]) {
    const post = makeBeveledBlockGeo(0.026, 0.155, 0.026, 0.004, 1.6);
    post.translate(px, 0.858, pz);
    parts.push(post);
  }
  const cap = new THREE.ConeGeometry(0.185, 0.16, 6, 1);
  cap.translate(0, 1.00, 0);
  computeSmoothNormals(cap, 0.35);
  parts.push(applyTriplanarUVs(cap, 1.35));
  const merged = mergeStaticGeos(parts);
  merged.computeBoundingBox();
  if (merged.boundingBox && Math.abs(merged.boundingBox.min.y) > 1e-6) {
    merged.translate(0, -merged.boundingBox.min.y, 0);
    merged.computeBoundingBox();
  }
  return merged;
}

function makeApproachMilestoneTrimGeo() {
  const parts = [];
  const band = new THREE.CylinderGeometry(0.146, 0.152, 0.055, 6);
  band.translate(0, 0.48, 0);
  parts.push(band);
  const collar = new THREE.TorusGeometry(0.145, 0.016, 4, 8);
  collar.rotateX(Math.PI / 2);
  collar.translate(0, 0.788, 0);
  parts.push(collar);
  const finial = new THREE.OctahedronGeometry(0.042, 0);
  finial.translate(0, 1.095, 0);
  parts.push(finial);
  return mergeStaticGeos(parts);
}

function makeApproachMilestoneLanternGeo() {
  const glass = new THREE.OctahedronGeometry(0.086, 0);
  glass.scale(0.92, 1.08, 0.92);
  glass.translate(0, 0.858, 0);
  return glass;
}

// ---------- Wave 18 + Wave 2 码头干岸倒角货箱弧腰酒桶群 & 海岸多面解理防波礁岩簇 ----------
function makePierApronCratesGeo() {
  const parts = [];
  const skid = makeBeveledBlockGeo(0.58, 0.048, 0.46, 0.008, 1.35);
  skid.translate(0.56, 0.022, -0.18);
  parts.push(skid);
  const c1 = makeBeveledBlockGeo(0.24, 0.22, 0.24, 0.014, 1.45);
  c1.rotateY(0.18);
  c1.translate(0.46, 0.145, -0.14);
  parts.push(c1);
  const c2 = makeBeveledBlockGeo(0.18, 0.16, 0.18, 0.012, 1.5);
  c2.rotateY(-0.34);
  c2.translate(0.50, 0.335, -0.16);
  parts.push(c2);
  const b1 = makeBilgedBarrelGeo(0.100, 0.080, 0.25, 10);
  b1.translate(0.71, 0.165, -0.10);
  parts.push(b1);
  const b2 = makeBilgedBarrelGeo(0.094, 0.076, 0.23, 10);
  b2.translate(0.68, 0.155, -0.30);
  parts.push(b2);
  return mergeStaticGeos(parts);
}

function makePierApronBandsGeo() {
  const parts = [];
  for (const [bx, bz, y1, y2] of [[0.71, -0.10, 0.10, 0.22], [0.68, -0.30, 0.10, 0.20]]) {
    for (const by of [y1, y2]) {
      const hoop = new THREE.CylinderGeometry(0.096, 0.096, 0.022, 10);
      hoop.translate(bx, by, bz);
      parts.push(hoop);
    }
  }
  const strap = makeBeveledBlockGeo(0.255, 0.032, 0.255, 0.004, 1.5);
  strap.rotateY(0.18);
  strap.translate(0.46, 0.145, -0.14);
  parts.push(strap);
  return mergeStaticGeos(parts);
}

function makeCoastalBreakwaterGeo() {
  // 3 块饱满咬合叠置的多面解理防波花岗巨岩（自带潮间浪蚀底台）
  const parts = [];
  const specs = [
    { r: 0.35, sx: 1.42, sy: 0.70, sz: 1.16, rotY:  0.42, x:  0.00, y: 0.14, z:  0.00 },
    { r: 0.26, sx: 1.22, sy: 0.84, sz: 1.00, rotY: -0.55, x:  0.34, y: 0.12, z:  0.16 },
    { r: 0.23, sx: 1.28, sy: 0.60, sz: 1.18, rotY:  1.15, x: -0.28, y: 0.08, z: -0.14 },
  ];
  for (const sp of specs) {
    const rock = makeTalusBoulderGeo(sp.r);
    rock.scale(sp.sx, sp.sy, sp.sz);
    rock.rotateY(sp.rotY);
    rock.translate(sp.x, sp.y, sp.z);
    parts.push(rock);
  }
  return mergeStaticGeos(parts);
}

// ---------- Wave 20 + Wave 2 远海浪蚀内凹岩台 + 天然海蚀拱门礁岛雕塑几何 ----------
function makeSeaStackRockGeo() {
  // 真实浪蚀层理海蚀柱群岛（宽阔浪蚀潮间礁盘 + 显著浪蚀内凹海崖主柱 + 天然海蚀拱桥连接副峰 + 3 块解理暗礁）
  const parts = [];
  // 1) 浪蚀阶梯潮间礁盘（6 棱雕塑宽基，水下扎深 -0.82）
  const base = new THREE.CylinderGeometry(1.92, 2.55, 0.95, 6, 1);
  const bPos = base.attributes.position;
  for (let i = 0; i < bPos.count; i++) {
    let x = bPos.getX(i), y = bPos.getY(i), z = bPos.getZ(i);
    const a = Math.atan2(z, x);
    const s = 1.0 + 0.14 * Math.cos(a * 3 + 0.4) + 0.09 * Math.sin(a * 5 - 0.7);
    bPos.setXYZ(i, x * s * 1.12, y - 0.22, z * s * 0.90);
  }
  computeSmoothNormals(base, 0.36);
  parts.push(applyTriplanarUVs(base, 0.42));

  // 2) 主海蚀柱岩塔（6×2 分层海岸岩壁，底部浪蚀内凹腰线 + 险峻峰脊）
  const mainStack = new THREE.CylinderGeometry(0.68, 1.38, 4.35, 6, 2);
  const mPos = mainStack.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    let x = mPos.getX(i), y = mPos.getY(i), z = mPos.getZ(i);
    const ny = clamp((y + 2.175) / 4.35, 0, 1);
    const r = Math.hypot(x, z);
    if (r > 0.001) {
      const a = Math.atan2(z, x);
      const undercut = 1.0 - 0.24 * Math.exp(-Math.pow((ny - 0.22) / 0.11, 2.0));
      const strata = 1.0 + 0.09 * Math.sin(ny * Math.PI * 7.0);
      const ridge = 1.0 + 0.18 * Math.cos(a * 3 + 0.5) + 0.10 * Math.sin(a * 5 - 0.8);
      x *= undercut * strata * ridge * 1.06;
      z *= undercut * strata * ridge * 0.86;
    }
    x += ny * 0.24 - 0.34;
    z -= ny * 0.10 + 0.10;
    mPos.setXYZ(i, x, y + 2.26, z);
  }
  computeSmoothNormals(mainStack, 0.34);
  parts.push(applyTriplanarUVs(mainStack, 0.45));

  // 3) 侧翼海蚀副柱（5×1 分层断崖柱）
  const flank = new THREE.CylinderGeometry(0.46, 0.82, 2.55, 5, 1);
  const fPos = flank.attributes.position;
  for (let i = 0; i < fPos.count; i++) {
    let x = fPos.getX(i), y = fPos.getY(i), z = fPos.getZ(i);
    const ny = clamp((y + 1.275) / 2.55, 0, 1);
    const a = Math.atan2(z, x);
    const undercut = 1.0 - 0.18 * Math.exp(-Math.pow((ny - 0.24) / 0.12, 2.0));
    const s = undercut * (1 + 0.15 * Math.cos(a * 3 + 1.2));
    fPos.setXYZ(i, x * s, y, z * s * 0.86);
  }
  flank.rotateZ(-0.10);
  flank.translate(1.26, 1.30, 0.36);
  computeSmoothNormals(flank, 0.34);
  parts.push(applyTriplanarUVs(flank, 0.48));

  // 4) 天然海蚀石拱桥 + 2 块潮间暗礁岩
  const seaArch = makeTaperedLimbGeo([
    [-0.18, 1.92, -0.02],
    [ 0.48, 2.22,  0.14],
    [ 1.18, 1.88,  0.32],
  ], 0.42, 0.34, 4, 0.8, false);
  seaArch.scale(1.0, 0.78, 0.92);
  parts.push(applyTriplanarUVs(seaArch, 0.48));

  for (const [rx, ry, rz, rad, sx, sy, rot] of [
    [-1.62, 0.16,  0.88, 0.64, 1.35, 0.54, 0.6],
    [ 1.20, 0.16, -1.16, 0.52, 1.26, 0.56, 1.8],
  ]) {
    const sk = makeTalusBoulderGeo(rad);
    sk.scale(sx, sy, 0.98);
    sk.rotateY(rot);
    sk.translate(rx, ry, rz);
    parts.push(sk);
  }
  return mergeStaticGeos(parts);
}

function makeSeaStackCapGeo() {
  // 海蚀柱岩顶雕塑有机草苔帽 + 崖顶迎风耐风双层雕塑小古松（高面效比）
  const parts = [];
  const capMain = _makeSculptedLeafPuff(0.76, 0.4);
  capMain.scale(1.12, 0.38, 0.92);
  capMain.translate(-0.12, 4.44, -0.18);
  parts.push(capMain);
  const capFlank = _makeSculptedLeafPuff(0.52, 3.4);
  capFlank.scale(1.16, 0.36, 0.94);
  capFlank.translate(1.34, 2.58, 0.38);
  parts.push(capFlank);
  // 崖顶双层扇贝形迎风海松冠（5 棱精简雕塑工艺）
  const pine1 = makeSculptedPineTierGeo(0.46, 0.66, 5);
  pine1.rotateZ(0.11);
  pine1.translate(-0.08, 4.88, -0.16);
  parts.push(pine1);
  const pine2 = makeSculptedPineTierGeo(0.32, 0.58, 5);
  pine2.rotateZ(0.15);
  pine2.translate(-0.04, 5.28, -0.14);
  parts.push(pine2);
  return mergeStaticGeos(parts);
}

// ---------- Wave 2 驿道锻铁牧羊钩路灯雕塑几何（八角倒角条石基座 + 锻铁柱与S卷涡挂钩灯笼架 + 六角琥珀灯芯） ----------
function makeRoadLampPlinthGeo() {
  const base1 = new THREE.CylinderGeometry(0.115, 0.205, 0.30, 5);
  base1.translate(0, 0.15, 0);
  return applyTriplanarUVs(base1, 1.45);
}

function makeRoadLampIronGeo() {
  // 锻铁五棱灯柱 + 牧羊钩悬臂 + 五角灯笼与翘檐尖帽（精简高面效比）
  const parts = [];
  const shaft = new THREE.CylinderGeometry(0.030, 0.044, 0.84, 5);
  shaft.translate(0, 0.76, 0);
  parts.push(shaft);
  const hook = makeTaperedLimbGeo([
    [0.00, 1.15, 0],
    [0.12, 1.36, 0],
    [0.25, 1.26, 0],
  ], 0.028, 0.017, 3, 1.6, false);
  parts.push(hook);
  const lx = 0.25;
  const roof = new THREE.ConeGeometry(0.145, 0.135, 5);
  roof.translate(lx, 1.185, 0);
  parts.push(roof);
  const tray = new THREE.CylinderGeometry(0.088, 0.062, 0.036, 5);
  tray.translate(lx, 0.915, 0);
  parts.push(tray);
  for (let r = 0; r < 2; r++) {
    const ra = r * Math.PI;
    const rib = new THREE.CylinderGeometry(0.010, 0.008, 0.195, 3);
    rib.translate(lx + Math.cos(ra) * 0.082, 1.015, Math.sin(ra) * 0.082);
    parts.push(rib);
  }
  return mergeStaticGeos(parts);
}

function makeRoadLampGlassGeo() {
  // 六角收腰琥珀玻璃灯罩芯（稳稳嵌套于牧羊钩悬吊铁肋灯笼内，x=0.25, y=1.015）
  const glass = new THREE.CylinderGeometry(0.072, 0.054, 0.172, 6);
  glass.translate(0.25, 1.015, 0);
  return glass;
}

// ---------- Wave 3 活世界生态林缘灌木 / 蕨类 / 苔藓倒木 / 海岸漂木 / 搁浅渔舟 / 火山熔岩坑雕塑几何 ----------
function makeWoodlandShrubGeo() {
  // 2 团饱满交错雕塑灌木叶球（精简面数同时保持林缘灌木丛生剪影）
  const parts = [];
  const puffs = [
    { r: 0.25, seed: 0.4,  ox: -0.04, oy: 0.17, oz: -0.02, sx: 1.24, sy: 0.88, sz: 1.18 },
    { r: 0.20, seed: 1.9,  ox:  0.17, oy: 0.12, oz:  0.10, sx: 1.16, sy: 0.80, sz: 1.10 },
  ];
  for (const p of puffs) {
    const g = _makeSculptedLeafPuff(p.r, p.seed, 4, 3);
    g.scale(p.sx, p.sy, p.sz);
    g.translate(p.ox, p.oy, p.oz);
    parts.push(g);
  }
  return mergeStaticGeos(parts);
}

function _makeCurvedFernFrond(width, length, arch, yBase) {
  // 2 段弯曲折脊羽状蕨叶（高效低面数林下蕨丛）
  const segs = 2;
  const pos = [];
  const uvs = [];
  const idx = [];
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const wProfile = Math.sin(Math.pow(t, 0.72) * Math.PI) * width * (1.0 - 0.16 * (s % 2));
    const hw = Math.max(0.004, wProfile * 0.5);
    const z = t * length;
    const y = yBase + Math.sin(t * Math.PI * 0.78) * arch - t * t * arch * 0.55;
    // 左缘 - 中脉微下凹 - 右缘 3 点截面，赋予真实立体折光
    pos.push(-hw, y + hw * 0.24, z); uvs.push(0, t);
    pos.push(  0, y,             z); uvs.push(0.5, t);
    pos.push( hw, y + hw * 0.24, z); uvs.push(1, t);
  }
  for (let s = 0; s < segs; s++) {
    const r0 = s * 3, r1 = (s + 1) * 3;
    idx.push(r0, r1, r0 + 1, r0 + 1, r1, r1 + 1);
    idx.push(r0 + 1, r1 + 1, r0 + 2, r0 + 2, r1 + 1, r1 + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function makeWoodlandFernRosetteGeo() {
  // 4 片舒展外弯折脊森林蕨丛（根部深埋 y=-0.04 零悬空）
  const parts = [];
  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * TWO_PI + 0.18;
    const f = _makeCurvedFernFrond(0.165, 0.42 + (k % 2) * 0.05, 0.21 + (k % 2) * 0.025, -0.04);
    f.rotateY(ang);
    parts.push(f);
  }
  return mergeStaticGeos(parts);
}

function makeObsidianRubbleClusterGeo() {
  // 火山焦土专属棱角黑曜石碎岩丛（3 块精简解理玄武岩块紧贴焦土，高面效比）
  const parts = [];
  const main = makeTalusBoulderGeo(0.19);
  main.scale(1.26, 0.80, 0.98); main.rotateZ(0.12); main.rotateY(0.3); main.translate(0.0, 0.08, 0.0);
  parts.push(main);
  for (const rk of [
    { r: 0.15, ox:  0.19, oy: 0.05, oz:  0.10, sx: 1.15, sy: 0.68, sz: 1.18, ry: 1.4, rz: -0.18 },
    { r: 0.14, ox: -0.16, oy: 0.05, oz: -0.09, sx: 1.18, sy: 0.62, sz: 1.02, ry: 3.2, rz: 0.14 },
  ]) {
    const g = new THREE.OctahedronGeometry(rk.r, 0);
    g.scale(rk.sx, rk.sy, rk.sz);
    g.rotateZ(rk.rz); g.rotateY(rk.ry); g.translate(rk.ox, rk.oy, rk.oz);
    computeSmoothNormals(g, 0.28);
    parts.push(applyTriplanarUVs(g, 2.2));
  }
  return mergeStaticGeos(parts);
}

function makeFallenMossyLogGeo() {
  // 林缘微弯倒伏朽木主干（6 棱精简有机树皮起伏 + 折断木杈）
  const parts = [];
  const mainLog = makeTaperedLimbGeo([
    [-0.64, 0.08,  0.04],
    [-0.22, 0.09, -0.02],
    [ 0.24, 0.08,  0.03],
    [ 0.62, 0.07, -0.04],
  ], 0.145, 0.096, 6, 1.4, true);
  parts.push(mainLog);
  // 2 根断折残杈增强自然倒木轮廓
  const stub1 = makeTaperedLimbGeo([
    [-0.18, 0.12, -0.02],
    [-0.08, 0.25,  0.14],
    [-0.02, 0.32,  0.22],
  ], 0.056, 0.024, 6, 1.6, true);
  parts.push(stub1);
  const stub2 = makeTaperedLimbGeo([
    [0.24, 0.10, 0.02],
    [0.36, 0.18, -0.14],
  ], 0.046, 0.020, 6, 1.6, true);
  parts.push(stub2);
  // 根端断折树皮根结
  const rootStub = makeTaperedLimbGeo([
    [-0.58, 0.11,  0.03],
    [-0.76, 0.18, -0.11],
  ], 0.068, 0.028, 6, 1.6, true);
  parts.push(rootStub);
  return mergeStaticGeos(parts);
}

function makeFallenLogMossGeo() {
  // 伏生于倒木脊背的 3 团雕塑绒苔枕 + 2 片微型木耳菌棚
  const parts = [];
  for (const [ox, oy, oz, r, sx, sy, sz, seed] of [
    [-0.30, 0.195, -0.01, 0.135, 1.38, 0.44, 0.92, 0.8],
    [ 0.08, 0.185,  0.02, 0.125, 1.45, 0.42, 0.88, 2.3],
    [ 0.42, 0.162, -0.02, 0.105, 1.28, 0.40, 0.84, 4.1],
  ]) {
    const m = _makeSculptedLeafPuff(r, seed);
    m.scale(sx, sy, sz);
    m.translate(ox, oy, oz);
    parts.push(m);
  }
  return mergeStaticGeos(parts);
}

function makeRoadSignPostGeo() {
  // 驿道岔口木牌雕刻八角石靴 + 8 棱橡木柱 + 顶饰木冠（替代裸圆柱木棍）
  const parts = [];
  const baseCollar = new THREE.CylinderGeometry(0.085, 0.115, 0.16, 8);
  baseCollar.translate(0, -0.40, 0);
  parts.push(applyTriplanarUVs(baseCollar, 1.5));
  const shaft = new THREE.CylinderGeometry(0.042, 0.058, 0.88, 8);
  shaft.translate(0, 0.04, 0);
  parts.push(scaleGeoUVs(shaft, 1.2, 2.2));
  const cap = new THREE.ConeGeometry(0.068, 0.085, 8);
  cap.translate(0, 0.51, 0);
  parts.push(cap);
  return mergeStaticGeos(parts);
}

function makeShoreDriftwoodGeo() {
  // 海岸日晒风化 S 弯枯漂木 + 分叉木根与伴生小漂枝（干岸沙滩自然横卧）
  const parts = [];
  const trunk = makeTaperedLimbGeo([
    [-0.56, 0.045,  0.05],
    [-0.18, 0.062, -0.04],
    [ 0.22, 0.055,  0.05],
    [ 0.54, 0.040, -0.02],
  ], 0.088, 0.046, 8, 1.5, true);
  parts.push(trunk);
  const prong = makeTaperedLimbGeo([
    [-0.32, 0.062, -0.02],
    [-0.48, 0.125, -0.18],
    [-0.58, 0.155, -0.26],
  ], 0.045, 0.016, 6, 1.5, true);
  parts.push(prong);
  const twig = makeTaperedLimbGeo([
    [0.05, 0.032, 0.18],
    [0.34, 0.040, 0.24],
    [0.58, 0.030, 0.16],
  ], 0.036, 0.018, 6, 1.5, true);
  parts.push(twig);
  return mergeStaticGeos(parts);
}

function makeTidePoolRocksGeo() {
  // 滨海潮池 5 块海浪磨蚀圆润叠岩簇（呈新月形环抱干湿交界沙滩，零悬空）
  const parts = [];
  const stones = [
    { r: 0.24, ox:  0.00, oy: 0.07, oz:  0.00, sx: 1.32, sy: 0.56, sz: 1.08, ry: 0.4 },
    { r: 0.19, ox:  0.29, oy: 0.05, oz:  0.14, sx: 1.24, sy: 0.48, sz: 0.96, ry: 1.7 },
    { r: 0.17, ox: -0.26, oy: 0.05, oz:  0.16, sx: 1.18, sy: 0.50, sz: 1.12, ry: 2.9 },
    { r: 0.14, ox:  0.16, oy: 0.035, oz: -0.24, sx: 1.26, sy: 0.42, sz: 0.94, ry: 4.1 },
    { r: 0.12, ox: -0.18, oy: 0.03, oz: -0.20, sx: 1.12, sy: 0.44, sz: 1.05, ry: 5.3 },
  ];
  for (const st of stones) {
    const g = makeTalusBoulderGeo(st.r);
    g.scale(st.sx, st.sy, st.sz);
    g.rotateY(st.ry);
    g.translate(st.ox, st.oy, st.oz);
    parts.push(g);
  }
  return mergeStaticGeos(parts);
}

function makeBeachedSkiffHullGeo() {
  // 沙滩搁浅微倾搭接木渔舟船壳（双头尖艉、中空座舱、龙骨与双坐凳，斜倚干沙滩）
  const parts = [];
  const hull = new THREE.BoxGeometry(0.46, 0.22, 1.08, 2, 1, 4);
  const pos = hull.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const nz = z / 0.54; // -1..+1
    const ny = (y + 0.11) / 0.22; // 0..1
    const bowTaper = Math.max(0.06, Math.pow(Math.max(0, 1 - nz * nz), 0.56));
    const flare = 0.54 + 0.46 * Math.pow(ny, 0.72);
    x *= bowTaper * flare;
    // 顶部中部内凹成开放式渔舟座舱，保留厚实船舷
    if (ny > 0.85 && Math.abs(x) < 0.15 * bowTaper && Math.abs(nz) < 0.76) {
      y -= 0.125;
    } else if (ny > 0.85) {
      y += nz * nz * 0.055; // 艏艉优雅起翘舷弧
    }
    if (ny < 0.2) y += nz * nz * 0.04;
    pos.setXYZ(i, x, y + 0.11, z);
  }
  computeSmoothNormals(hull, 0.52);
  parts.push(applyTriplanarUVs(hull, 1.6));

  // 2 条横向划桨木坐凳
  for (const bz of [-0.16, 0.18]) {
    const seat = makeBeveledBlockGeo(0.32, 0.026, 0.09, 0.005, 1.8);
    seat.translate(0, 0.175, bz);
    parts.push(seat);
  }
  const merged = mergeStaticGeos(parts);
  merged.rotateZ(0.24); // 自然斜倚在干沙滩上
  merged.translate(0, 0.03, 0);
  return merged;
}

function makeBeachedSkiffTrimGeo() {
  const parts = [];
  for (const [ox, oz, ry, rz] of [[-0.04, 0.04, 0.22, 0.24], [0.05, -0.02, -0.18, 0.24]]) {
    const loom = new THREE.CylinderGeometry(0.011, 0.012, 0.78, 4);
    loom.rotateX(Math.PI / 2);
    const blade = makeBeveledBlockGeo(0.068, 0.012, 0.22, 0.003, 2.0);
    blade.translate(0, 0, -0.36);
    const oar = mergeStaticGeos([loom, blade]);
    oar.rotateY(ry);
    oar.rotateZ(rz);
    oar.translate(ox, 0.22, oz);
    parts.push(oar);
  }
  const stake = new THREE.CylinderGeometry(0.030, 0.036, 0.34, 5);
  stake.rotateZ(-0.12);
  stake.translate(0.36, 0.13, 0.42);
  parts.push(scaleGeoUVs(stake, 1.5, 1.8));
  const rope = new THREE.TorusGeometry(0.075, 0.022, 4, 8);
  rope.rotateX(Math.PI / 2);
  rope.translate(0.36, 0.04, 0.42);
  parts.push(rope);
  return mergeStaticGeos(parts);
}

function makeVolcanicCraterGeo() {
  // 龙域/焦土非对称阶梯状火山熔岩喷口环坑（7 棱锯齿玄武岩环壁 + 3 块裂隙岩肩 + 3 块冷却玄武岩黑壳）
  const parts = [];
  const segs = 7;
  const ring = new THREE.CylinderGeometry(0.56, 0.90, 0.38, segs, 2, true);
  const pos = ring.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ny = clamp((y + 0.19) / 0.38, 0, 1);
    const ang = Math.atan2(z, x);
    const rimWave = 1.0 + 0.12 * Math.sin(ang * 3 + 0.6) + 0.08 * Math.cos(ang * 5 - 1.1);
    const hJag = ny > 0.7 ? (0.09 * Math.sin(ang * 4 + 0.4) + 0.06 * Math.cos(ang * 7)) * ((ny - 0.7) / 0.3) : 0;
    x *= rimWave;
    z *= rimWave * 0.92;
    y = y + 0.12 + hJag;
    pos.setXYZ(i, x, y, z);
  }
  computeSmoothNormals(ring, 0.36);
  parts.push(applyTriplanarUVs(ring, 0.95));
  const inner = new THREE.CylinderGeometry(0.55, 0.38, 0.24, segs, 1, true);
  const iPos = inner.attributes.position;
  for (let i = 0; i < iPos.count; i++) {
    let x = iPos.getX(i), y = iPos.getY(i), z = iPos.getZ(i);
    const ny = clamp((y + 0.12) / 0.24, 0, 1);
    const ang = Math.atan2(z, x);
    const rimWave = 1.0 + 0.12 * Math.sin(ang * 3 + 0.6) + 0.08 * Math.cos(ang * 5 - 1.1);
    const hJag = ny > 0.6 ? (0.09 * Math.sin(ang * 4 + 0.4) + 0.06 * Math.cos(ang * 7)) * ((ny - 0.6) / 0.4) : 0;
    iPos.setXYZ(i, x * rimWave, y + 0.19 + hJag, z * rimWave * 0.92);
  }
  const iIdx = inner.index;
  if (iIdx) {
    for (let k = 0; k < iIdx.count; k += 3) {
      const tmp = iIdx.getX(k + 1);
      iIdx.setX(k + 1, iIdx.getX(k + 2));
      iIdx.setX(k + 2, tmp);
    }
    iIdx.needsUpdate = true;
  }
  computeSmoothNormals(inner, 0.36);
  parts.push(applyTriplanarUVs(inner, 0.95));
  for (const [ang, r, sc] of [[0.4, 0.74, 0.23], [2.45, 0.72, 0.21], [4.65, 0.75, 0.22]]) {
    const crag = makeTalusBoulderGeo(sc);
    crag.scale(1.15, 0.85, 0.95);
    crag.rotateY(ang + 0.6);
    crag.translate(Math.cos(ang) * r, 0.10, Math.sin(ang) * r * 0.92);
    parts.push(crag);
  }
  for (const [ox, oz, rad, sx, sy, sz, ry] of [
    [ 0.24,  0.17, 0.14, 1.28, 0.34, 0.92, 0.5],
    [-0.27,  0.11, 0.13, 1.18, 0.32, 1.05, 1.9],
    [ 0.06, -0.26, 0.14, 1.32, 0.36, 0.88, 3.2],
  ]) {
    const crust = makeTalusBoulderGeo(rad);
    crust.scale(sx, sy, sz);
    crust.rotateY(ry);
    crust.translate(ox, 0.165, oz * 0.92);
    parts.push(crust);
  }
  return mergeStaticGeos(parts);
}

function makeVolcanicCraterLavaGeo() {
  const lava = new THREE.CylinderGeometry(0.47, 0.43, 0.08, 7, 1);
  const pos = lava.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (y > 0) y += (1 - clamp(r / 0.47, 0, 1)) * 0.055 + 0.012 * Math.sin(x * 11 + z * 9);
    const zScaled = z * 0.92;
    pos.setXYZ(i, x, y + 0.125, zScaled);
    uvs[i * 2] = 0.5 + x / 0.94;
    uvs[i * 2 + 1] = 0.5 + zScaled / 0.88;
  }
  lava.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  lava.computeVertexNormals();
  return lava;
}

// ---------- Wave 5：大地图天际线风格化 3D 立体晴空积云团几何（烘焙日照顶冠与淡青云腹顶点色，零阴影穿帮，单批次实例化） ----------
function makeOverworldSkyCloudGeo() {
  const puffs = [
    { r: 2.42, ox:  0.0, oy: 0.72, oz:  0.0, sx: 1.62, sy: 0.88, sz: 1.14 },
    { r: 2.02, ox: -2.6, oy: 0.34, oz:  0.2, sx: 1.48, sy: 0.76, sz: 1.06 },
    { r: 2.12, ox:  2.7, oy: 0.40, oz: -0.2, sx: 1.52, sy: 0.80, sz: 1.08 },
    { r: 1.62, ox:  4.7, oy: 0.06, oz:  0.2, sx: 1.42, sy: 0.64, sz: 0.98 },
  ];
  const parts = [];
  for (const p of puffs) {
    const g = new THREE.SphereGeometry(p.r, 5, 3);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i) * p.sx, y = pos.getY(i) * p.sy, z = pos.getZ(i) * p.sz;
      // 柔和削平云底，呈现手绘绘本积云舒展平坦底缘与蓬松日照顶冠
      if (y < 0) y *= 0.42;
      pos.setXYZ(i, x + p.ox, y + p.oy, z + p.oz);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  const merged = mergeStaticGeos(parts);
  const pos = merged.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const ny = clamp((y + 0.95) / 3.75, 0, 1);
    // 顶部暖象牙白 -> 底部淡天青冷影，保证 MeshBasicMaterial 亦具立体雕塑体量
    const k = Math.pow(ny, 0.72);
    cols[i * 3]     = 0.74 + 0.26 * k;
    cols[i * 3 + 1] = 0.81 + 0.18 * k;
    cols[i * 3 + 2] = 0.92 + 0.06 * k;
  }
  merged.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return merged;
}

// ---------- Wave 6 最终收官：野怪雕塑篝火、哥特战旗标、罗盘靶环与远征晶标几何 ----------
function makeMonsterCampHearthGeo() {
  // 焦土灰床 + 6 块环抱式倒角护炉卵石（取代野怪旁简陋木棒交叉）
  const parts = [];
  const ash = new THREE.CylinderGeometry(0.18, 0.23, 0.032, 10);
  ash.translate(0, 0.014, 0);
  parts.push(applyTriplanarUVs(ash, 1.8));
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TWO_PI + (k % 2) * 0.14;
    const r = 0.215 + (k % 3) * 0.014;
    const rock = makeTalusBoulderGeo(0.072 + (k % 2) * 0.014);
    rock.scale(1.18, 0.54 + (k % 3) * 0.06, 0.96);
    rock.rotateY(a + 0.7);
    rock.translate(Math.cos(a) * r, 0.038, Math.sin(a) * r);
    parts.push(rock);
  }
  return mergeStaticGeos(parts);
}

function makeMonsterCampLogsGeo() {
  // 4 根交错架起的炭焦橡木柴薪（自然搭成篝火柴架，贴合炉心绝不穿模）
  const parts = [];
  const specs = [
    { ry: 0.25, rx:  0.18, rz: Math.PI * 0.44, ox:  0.02, oy: 0.062, oz:  0.01 },
    { ry: 1.82, rx: -0.16, rz: Math.PI * 0.43, ox: -0.02, oy: 0.070, oz: -0.01 },
    { ry: 3.38, rx:  0.20, rz: Math.PI * 0.45, ox:  0.01, oy: 0.078, oz: -0.02 },
    { ry: 4.92, rx: -0.18, rz: Math.PI * 0.42, ox: -0.01, oy: 0.066, oz:  0.02 },
  ];
  for (const s of specs) {
    const log = new THREE.CylinderGeometry(0.028, 0.038, 0.36, 7);
    log.rotateZ(s.rz);
    log.rotateX(s.rx);
    log.rotateY(s.ry);
    log.translate(s.ox, s.oy, s.oz);
    parts.push(scaleGeoUVs(log, 1.4, 2.0));
  }
  return mergeStaticGeos(parts);
}

function makeMonsterCampFlameGeo() {
  // 余烬炭床 + 3 簇扭曲跃动 3D 火舌（层次分明取代扁平菱形黄块）
  const parts = [];
  const coals = new THREE.DodecahedronGeometry(0.105, 0);
  coals.scale(1.1, 0.36, 1.1);
  coals.translate(0, 0.055, 0);
  parts.push(coals);
  const tongues = [
    { r: 0.066, h: 0.26, ox:  0.00, oz:  0.00, twist:  0.42, tiltX:  0.06, tiltZ: -0.05 },
    { r: 0.048, h: 0.19, ox:  0.045, oz:  0.025, twist: -0.52, tiltX: -0.16, tiltZ: -0.18 },
    { r: 0.044, h: 0.17, ox: -0.042, oz: -0.020, twist:  0.48, tiltX:  0.15, tiltZ:  0.16 },
  ];
  for (const t of tongues) {
    const f = new THREE.ConeGeometry(t.r, t.h, 6, 4);
    const pos = f.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const ny = clamp((y + t.h * 0.5) / t.h, 0, 1);
      const sw = Math.sin(ny * Math.PI * 1.4) * t.r * 0.45 * ny;
      const ca = Math.cos(ny * t.twist), sa = Math.sin(ny * t.twist);
      const nx = x * ca - z * sa + sw;
      const nz = x * sa + z * ca - sw * 0.5;
      pos.setXYZ(i, nx, y + t.h * 0.5 + 0.055, nz);
    }
    f.rotateX(t.tiltX);
    f.rotateZ(t.tiltZ);
    f.translate(t.ox, 0, t.oz);
    f.computeVertexNormals();
    parts.push(f);
  }
  return mergeStaticGeos(parts);
}

function makeDestPinPlinthGeo() {
  // 目的地战旗车削鎏金八角罗盘底座（稳贴地面 y=0..0.15，带四向方位指针凸耳）
  const parts = [];
  const step1 = new THREE.CylinderGeometry(0.21, 0.27, 0.065, 8);
  step1.translate(0, 0.032, 0);
  parts.push(step1);
  const step2 = new THREE.CylinderGeometry(0.13, 0.19, 0.065, 8);
  step2.translate(0, 0.095, 0);
  parts.push(step2);
  const collar = new THREE.CylinderGeometry(0.065, 0.088, 0.045, 8);
  collar.translate(0, 0.145, 0);
  parts.push(collar);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5;
    const ptr = new THREE.ConeGeometry(0.044, 0.13, 4);
    ptr.rotateZ(-Math.PI * 0.5);
    ptr.rotateY(a);
    ptr.translate(Math.cos(a) * 0.26, 0.042, -Math.sin(a) * 0.26);
    parts.push(ptr);
  }
  return mergeStaticGeos(parts);
}

function makeDestPinStaffGeo() {
  // 8 棱倒角车削鎏金战旗枪杆 + 双饰环 + 护手横杠 + 晶托座
  const parts = [];
  const shaft = new THREE.CylinderGeometry(0.022, 0.030, 0.94, 8);
  parts.push(shaft);
  for (const [cy, r] of [[-0.38, 0.044], [-0.04, 0.038], [0.22, 0.042], [0.46, 0.046]]) {
    const ring = new THREE.CylinderGeometry(r, r * 1.06, 0.038, 8);
    ring.translate(0, cy, 0);
    parts.push(ring);
  }
  const xbar = new THREE.CylinderGeometry(0.015, 0.015, 0.20, 6);
  xbar.rotateZ(Math.PI / 2);
  xbar.translate(0.08, 0.43, 0);
  parts.push(xbar);
  return mergeStaticGeos(parts);
}

function makeDestPinFlagGeo() {
  // 迎风 S 曲波纹雕塑燕尾战旗（7×3 细分三维波浪布面 + 深燕尾双尖，搭配 makeEnvFabricTextures('banner')）
  const g = new THREE.PlaneGeometry(0.54, 0.28, 7, 3);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) + 0.27; // x: 0..0.54（左侧紧贴旗杆）
    let y = pos.getY(i);
    const t = clamp(x / 0.54, 0, 1);
    // 优雅收窄燕尾轮廓 + 末端深 V 燕尾剪裁
    y *= (1.0 - t * 0.34);
    if (t > 0.72) {
      const ny = Math.abs(y) / Math.max(0.01, 0.14 * (1.0 - t * 0.34));
      x -= (1.0 - clamp(ny, 0, 1)) * 0.145 * ((t - 0.72) / 0.28);
    }
    const waveZ = Math.sin(t * Math.PI * 1.85) * 0.052 * t + Math.cos(y * 10.0) * 0.008 * t;
    const droopY = -t * t * 0.025;
    pos.setXYZ(i, x, y + droopY, waveZ);
  }
  g.computeVertexNormals();
  return g;
}

function makeDestPinGemGeo() {
  // 8 棱削面罗盘宝钻 + 倾斜鎏金赤道托环
  const parts = [];
  const gem = new THREE.OctahedronGeometry(0.085, 0);
  gem.scale(0.86, 1.38, 0.86);
  parts.push(gem);
  const band = new THREE.TorusGeometry(0.105, 0.015, 6, 14);
  band.rotateX(Math.PI * 0.38);
  parts.push(band);
  return mergeStaticGeos(parts);
}

function makeCompassTargetRingGeo() {
  // 雕塑低矮倒角四向方位箭头罗盘靶环（平展于 XZ 平面，取代单薄平面圆环）
  const parts = [];
  const rim = new THREE.TorusGeometry(0.80, 0.044, 6, 28);
  rim.rotateX(Math.PI / 2);
  rim.scale(1, 0.42, 1);
  parts.push(rim);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5;
    const arrow = new THREE.ConeGeometry(0.085, 0.20, 4);
    arrow.rotateZ(Math.PI * 0.5);
    arrow.scale(1, 0.38, 1);
    arrow.rotateY(a);
    arrow.translate(Math.cos(a) * 0.72, 0.008, -Math.sin(a) * 0.72);
    parts.push(arrow);
  }
  return mergeStaticGeos(parts);
}

function makeHoverCompassGeo() {
  // 雕塑八向悬停罗盘环（位于 XY 平面，与 hoverRing.rotation.x = -Math.PI/2 精准匹配）
  const parts = [];
  const rim = new THREE.TorusGeometry(0.76, 0.046, 6, 28);
  rim.scale(1, 1, 0.48);
  parts.push(rim);
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5;
    const ptr = new THREE.OctahedronGeometry(0.075, 0);
    ptr.scale(1.45, 0.72, 0.42);
    ptr.rotateZ(a);
    ptr.translate(Math.cos(a) * 0.82, Math.sin(a) * 0.82, 0);
    parts.push(ptr);
  }
  return mergeStaticGeos(parts);
}

function makeWaypointCrystalGeo() {
  // 跨日远征 8 棱削面奥术晶钻尖碑
  const parts = [];
  const top = new THREE.ConeGeometry(0.22, 0.46, 8);
  top.translate(0, 0.23, 0);
  parts.push(top);
  const bot = new THREE.ConeGeometry(0.22, 0.34, 8);
  bot.rotateX(Math.PI);
  bot.translate(0, -0.17, 0);
  parts.push(bot);
  const waist = new THREE.CylinderGeometry(0.235, 0.235, 0.06, 8);
  parts.push(waist);
  return mergeStaticGeos(parts);
}

function makeWaypointGyroGeo() {
  // 双正交倾斜精雕星盘陀螺环
  const parts = [];
  const r1 = new THREE.TorusGeometry(0.37, 0.028, 6, 24);
  parts.push(r1);
  const r2 = new THREE.TorusGeometry(0.31, 0.022, 6, 20);
  r2.rotateY(Math.PI * 0.46);
  r2.rotateX(Math.PI * 0.22);
  parts.push(r2);
  return mergeStaticGeos(parts);
}

// ---------- Wave 4 生态奇观条石镶边广场、石拱桥头灯墩与岔口苔石草花微工艺雕塑几何 ----------
function makeLandmarkPlazaCurbGeo() {
  // 8 棱倒角风化石砌环形广场地台 + 4 块略凸径向压顶界石（高面效比）
  const parts = [];
  const segs = 8;
  const rIn = 0.68, rOut = 0.93;
  const yBot = -0.06, yTop = 0.044;
  const pos = [];
  const idx = [];
  for (let s = 0; s <= segs; s++) {
    const ang = (s / segs) * TWO_PI;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const jOut = 1.0 + 0.018 * Math.sin(ang * 6);
    const rO = rOut * jOut;
    pos.push(ca * rIn,  yBot,        sa * rIn);
    pos.push(ca * (rIn + 0.02), yTop, sa * (rIn + 0.02));
    pos.push(ca * (rO - 0.025), yTop, sa * (rO - 0.025));
    pos.push(ca * rO,   yBot,        sa * rO);
  }
  for (let s = 0; s < segs; s++) {
    const b0 = s * 4, b1 = (s + 1) * 4;
    // 内侧斜面（朝内上）、顶面（朝 +Y）、外侧斜面（朝外上）严格外向绕序
    idx.push(b0 + 0, b1 + 0, b1 + 1, b0 + 0, b1 + 1, b0 + 1);
    idx.push(b0 + 1, b1 + 1, b1 + 2, b0 + 1, b1 + 2, b0 + 2);
    idx.push(b0 + 2, b1 + 2, b1 + 3, b0 + 2, b1 + 3, b0 + 3);
  }
  const ringGeo = new THREE.BufferGeometry();
  ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  ringGeo.setIndex(idx);
  ringGeo.computeVertexNormals();
  parts.push(applyTriplanarUVs(ringGeo, 1.55));

  for (let k = 0; k < 4; k++) {
    const ang = (k / 4) * TWO_PI + Math.PI / 4;
    const lug = makeBeveledBlockGeo(0.22, 0.102, 0.15, 0.016, 1.5);
    lug.rotateY(-ang);
    lug.translate(Math.cos(ang) * 0.855, 0.008, Math.sin(ang) * 0.855);
    parts.push(lug);
  }
  return mergeStaticGeos(parts);
}

function makeBridgeAbutmentGeo() {
  // 皇家石拱桥桥头精雕八角阶梯石墩 + 倒角柱身线脚 + 锻铁桥头暖灯四肋笼架与翘檐尖帽
  const parts = [];
  const base = new THREE.CylinderGeometry(0.185, 0.23, 0.18, 8);
  base.translate(0, 0.00, 0);
  parts.push(applyTriplanarUVs(base, 1.45));
  const shaft = makeBeveledBlockGeo(0.22, 0.44, 0.22, 0.022, 1.5);
  shaft.translate(0, 0.28, 0);
  parts.push(shaft);
  const cornice = makeBeveledBlockGeo(0.285, 0.075, 0.285, 0.016, 1.5);
  cornice.translate(0, 0.525, 0);
  parts.push(cornice);
  for (let r = 0; r < 4; r++) {
    const ra = r * Math.PI * 0.5 + Math.PI * 0.25;
    const rib = new THREE.CylinderGeometry(0.012, 0.010, 0.18, 4);
    rib.translate(Math.cos(ra) * 0.088, 0.645, Math.sin(ra) * 0.088);
    parts.push(rib);
  }
  const hood = new THREE.ConeGeometry(0.145, 0.13, 6);
  hood.translate(0, 0.78, 0);
  parts.push(hood);
  const finial = new THREE.OctahedronGeometry(0.032, 0);
  finial.translate(0, 0.86, 0);
  parts.push(finial);
  return mergeStaticGeos(parts);
}

function makeBridgeAbutmentLampGeo() {
  // 嵌套于桥头石墩锻铁灯笼内的六角暖琥珀玻璃灯芯（y=0.645）
  const glass = new THREE.CylinderGeometry(0.074, 0.058, 0.165, 6);
  glass.translate(0, 0.645, 0);
  return glass;
}

function makeRoadsideClusterPebblesGeo() {
  // 岔口里程石与指路灯标基座周边的 6 块倒角苔藓砾石裙（柔化人造石座与土地衔接）
  const parts = [];
  const specs = [
    { r: 0.095, ox:  0.29, oz:  0.14, sx: 1.25, sy: 0.44, sz: 0.96, ry: 0.4 },
    { r: 0.082, ox: -0.27, oz:  0.18, sx: 1.18, sy: 0.42, sz: 1.08, ry: 1.6 },
    { r: 0.088, ox:  0.18, oz: -0.28, sx: 1.22, sy: 0.46, sz: 0.92, ry: 2.7 },
    { r: 0.074, ox: -0.22, oz: -0.24, sx: 1.15, sy: 0.40, sz: 1.10, ry: 3.9 },
    { r: 0.068, ox:  0.34, oz: -0.08, sx: 1.12, sy: 0.38, sz: 0.98, ry: 5.0 },
    { r: 0.064, ox: -0.06, oz:  0.33, sx: 1.20, sy: 0.40, sz: 0.94, ry: 0.9 },
  ];
  for (const s of specs) {
    const g = makeTalusBoulderGeo(s.r);
    g.scale(s.sx, s.sy, s.sz);
    g.rotateY(s.ry);
    g.translate(s.ox, 0.015, s.oz);
    parts.push(g);
  }
  return mergeStaticGeos(parts);
}

function makeRoadsideClusterFloraGeo() {
  // 嵌入岔口石座缝隙的 3 簇微型外弯路边蕨叶与细茎小花（各生态差异化着色，根部深嵌 -0.03）
  const parts = [];
  for (const [ang, ox, oz, len] of [
    [0.55,  0.26,  0.22, 0.24],
    [2.65, -0.28,  0.12, 0.22],
    [4.70,  0.04, -0.30, 0.23],
  ]) {
    const f1 = _makeCurvedFernFrond(0.092, len, 0.14, -0.03);
    f1.rotateY(ang);
    f1.translate(ox, 0, oz);
    parts.push(f1);
    const f2 = _makeCurvedFernFrond(0.076, len * 0.80, 0.16, -0.03);
    f2.rotateY(ang + 0.65);
    f2.translate(ox, 0, oz);
    parts.push(f2);
  }
  return mergeStaticGeos(parts);
}

// ---------- Wave 21 + Wave 2 皇家驿道岔口倒角石座木质指路灯标雕塑几何 ----------
function makeCrossroadSignpostStoneGeo() {
  const parts = [];
  const base1 = new THREE.CylinderGeometry(0.23, 0.28, 0.13, 6);
  base1.translate(0, 0.05, 0);
  parts.push(applyTriplanarUVs(base1, 1.35));
  const base2 = new THREE.CylinderGeometry(0.155, 0.21, 0.13, 6);
  base2.translate(0, 0.175, 0);
  parts.push(applyTriplanarUVs(base2, 1.35));
  const arm = makeBeveledBlockGeo(0.34, 0.038, 0.038, 0.006, 1.5);
  arm.translate(0.15, 1.32, 0);
  parts.push(arm);
  const cap = new THREE.ConeGeometry(0.118, 0.12, 6);
  cap.translate(0.27, 1.245, 0);
  parts.push(cap);
  const tray = new THREE.CylinderGeometry(0.082, 0.060, 0.042, 6);
  tray.translate(0.27, 1.02, 0);
  parts.push(tray);
  return mergeStaticGeos(parts);
}

function makeCrossroadSignpostWoodGeo() {
  const parts = [];
  const post = new THREE.CylinderGeometry(0.052, 0.070, 1.24, 6);
  scaleGeoUVs(post, 1.6, 2.2);
  post.translate(0, 0.84, 0);
  parts.push(post);
  const finial = new THREE.ConeGeometry(0.066, 0.14, 6);
  finial.translate(0, 1.53, 0);
  parts.push(finial);
  const b1 = makeSignArrowGeo();
  b1.scale(1.12, 1.42, 1.15);
  b1.rotateY(Math.PI + 0.22);
  b1.translate(-0.22, 1.12, 0.04);
  parts.push(applyTriplanarUVs(b1, 1.8));
  const b2 = makeSignArrowGeo();
  b2.scale(1.04, 1.36, 1.12);
  b2.rotateY(-Math.PI / 2 + 0.25);
  b2.translate(-0.04, 0.94, 0.20);
  parts.push(applyTriplanarUVs(b2, 1.8));
  return mergeStaticGeos(parts);
}

function makeCrossroadSignpostLanternGeo() {
  const lantern = new THREE.CylinderGeometry(0.070, 0.058, 0.175, 5);
  lantern.translate(0.27, 1.125, 0);
  return lantern;
}

// ---------- Wave 22 + Wave 2 港湾弧腰木桶黄铜航灯浮标雕塑几何 ----------
function makeChannelBuoyWoodGeo() {
  const parts = [];
  const barrel = makeBilgedBarrelGeo(0.345, 0.255, 0.62, 6);
  barrel.translate(0, 0.08, 0);
  parts.push(barrel);
  const deck = new THREE.CylinderGeometry(0.245, 0.285, 0.068, 6);
  deck.translate(0, 0.39, 0);
  parts.push(applyTriplanarUVs(deck, 1.5));
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TWO_PI + 0.4;
    const strut = makeTaperedLimbGeo([
      [Math.cos(a) * 0.18, 0.40, Math.sin(a) * 0.18],
      [Math.cos(a) * 0.11, 0.80, Math.sin(a) * 0.11],
    ], 0.028, 0.020, 3, 2.0, false);
    parts.push(strut);
  }
  return mergeStaticGeos(parts);
}

function makeChannelBuoyBrassGeo() {
  // 3 道重型锻铜桶箍 + 雕花灯盘护圈 + 凹弧八角黄铜防雨顶帽与尖顶饰
  const parts = [];
  for (const [ry, rad] of [[-0.08, 0.305], [0.10, 0.352], [0.28, 0.312]]) {
    const hoop = new THREE.CylinderGeometry(rad, rad, 0.042, 12);
    hoop.translate(0, ry, 0);
    parts.push(hoop);
  }
  const basePlate = new THREE.CylinderGeometry(0.145, 0.168, 0.048, 8);
  basePlate.translate(0, 0.80, 0);
  parts.push(basePlate);
  const gallery = new THREE.TorusGeometry(0.132, 0.015, 6, 12);
  gallery.rotateX(Math.PI / 2);
  gallery.translate(0, 0.84, 0);
  parts.push(gallery);
  const roof = new THREE.ConeGeometry(0.175, 0.17, 8, 2);
  roof.translate(0, 1.075, 0);
  parts.push(roof);
  const finial = new THREE.OctahedronGeometry(0.044, 0);
  finial.translate(0, 1.19, 0);
  parts.push(finial);
  return mergeStaticGeos(parts);
}

function makeChannelBuoyLanternGeo() {
  const core = new THREE.CylinderGeometry(0.090, 0.090, 0.185, 8);
  core.translate(0, 0.915, 0);
  return core;
}

export class WorldMap {
  /**
   * @param {THREE.Scene} scene
   * @param {object} events { onPickup, onMine, onCastle, onArtifact, onEncounter, onArrive, toast }
   */
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    this.type = [];          // 地块类型 water/grass/forest/mountain
    this.tileH = [];         // 地块高度
    this.objects = new Map(); // key -> { kind, x, y, mesh, label, data }
    this.pathTiles = new Set();
    this.moving = false;
    this.pending = null;      // 移动结束后的待触发对象
    this._undoState = null;   // 撤销快照 { x, y, movePoints, explored:Uint8Array, pending:[] }
    this.hero = { x: 4, y: MH - 6, movePoints: DIFF.moveMax, moveMax: DIFF.moveMax };
    this._worldStateRev = 0;
    this.time = 0;
    this.animated = [];       // 需要待机动画的网格
    this.enemyHeroes = [];    // 敌方英雄列表
    this.enemyTurn = false;   // 敌方行动阶段（锁定玩家输入）
    this.battlePending = null;
    this.day = 1;
    this.clouds = [];
    this.spawnCount = 0;
    this.lampMats = [];   // 夜间发光材质
    this.explored = null; // 战争迷雾：已探索标记 2D
    this.visible = null;  // 当前可见标记 2D
    this.fogMesh = null;  // 迷雾遮罩平面（CanvasTexture）
    this.bookmarks = new Set();      // 地图书签 "x,y" 集合
    this.bookmarkMeshes = new Map(); // 书签 3D 标记 "x,y" -> Mesh
    this._bookmarkGeo = null;        // 书签标记共享几何体（所有书签共用）
    this._bookmarkMat = null;        // 书签标记共享材质（所有书签共用）
    this.scenario = 'classic';       // 当前剧本 key（classic / twin_crowns / ashen / skirmish）
    this.mapSeed = null;             // 可选自定义地图种子
    this.forestCost = 2;             // 森林移动消耗（后勤学 Lv.2 宗师降至 1.3）
    this.lastHoverPath = null;       // 最近一次悬停路径统计（总消耗/预计抵达天数）
    this.showcaseMode = false;       // 标题界面全景展示模式（隐藏迷雾展示完整奇幻岛屿）
    this.dayLocked = false;          // 允许在设置里锁定晴朗白昼
    this.oceanMat = null;
    this.shoreTex = null;
    this.playerHeroes = [];          // 多英雄列表：[{ id, name, x, y, movePoints, moveMax, mesh }]
    this.activeHeroIdx = 0;
    this.citadelDoves = [];          // Wave 19：盘旋于我方大城堡尖塔上空的 4 只雪白信鸽
    this._clickRipplePool = [];      // Wave 19：零分配预热池化战术点击地面涟漪
    this._clickRippleCursor = 0;
    this._lastClickRipple = null;
    this._celebrationPool = [];      // Wave 20：零分配预热池化胜利庆典光柱与星辉爆发
    this._celebrationCursor = 0;
    this._lastCelebrationBurst = null;
    this._horizonSeaStacks = [];     // Wave 20/37/51：远海天际 4 座风化海蚀柱礁岛、低空海雾轻纱与海岸浪花微粒
    this._seaStackMistMat = null;
    this._seaStackMistHarmony = null;
    this._seaStackSprayMat = null;
    this._bridgeSprayMat = null;
    this._bridgeSprayMesh = null;
    this._bridgeSprayCount = 0;
    this._coastalSpraySync = null;
    this._caravelGlintMat = null;
    this._caravelGlintSync = null;
    this._nightStorybookSync = null;
    this._starSeaResonance = null;
    this._heroCompassSync = null;
    this._dragonFissureSync = null;
    this._wetSandSheenSync = null;
    this._pathContrastSync = null;
    this._pathCollarMat = null;
    this._pathCollarInst = null;
    this._plazaEntries = null;
    this._landmarkReadyEntries = null;
    this._landmarkReadyInst = null;
    this._lastPathCbMode = null;
    this._lastCamDist = null;
    this._caravelCollectorUpgrade = null;
    this._pierCollectorUpgrade = null;
    this._plazaHearthMesh = null;
    this._plazaHearthMat = null;
    this._plazaHearthSync = null;
    this._bridgeLanternMesh = null;
    this._bridgeLanternMat = null;
    this._bridgeLanternSync = null;
    this._milestoneHaloMesh = null;
    this._milestoneHaloMat = null;
    this._approachMilestones = null;
    this._snowGlintMesh = null;
    this._snowGlintMat = null;
    this._snowGlintSync = null;
    this._snowPeakPositions = null;
    this._forestFireflyMesh = null;
    this._forestFireflyMat = null;
    this._forestFireflySync = null;
    this._seaStackRimMats = null;
    this._seaStackReflMat = null;
    this._horizonSilhouetteSync = null;
    this._lighthouseWaterMesh = null;
    this._lighthouseWaterMat = null;
    this._lighthouseWaterSync = null;
    this._biomeMotesMesh = null;
    this._biomeMotesMat = null;
    this._biomeMotesSync = null;
    this._sanctuaryAuraSync = null;
    this._portalAuraCount = 0;
    this._warlordAuraSync = null;
    this._valleyMistSync = null;
    this._valleyMistAlphaScale = 1.0;
    this.heroLanternLight = null;
    this._heroLanternSync = null;
    this._secondaryLanternSync = null;
    this._fogRimSync = null;
    this._fogFrontierCount = 0;
    this._causewayTileSet = null;    // Wave 37：临水石拱堤道/石桥地块 O(1) 查询集合
    this._causewayDeckH = null;      // Wave 48：水浸临海石拱桥干燥石板桥面标高映射 (key -> y)
    this._lastGroundOnBridge = false;
    this._groundingAudit = null;
    this._singleHeroArr = [null];
    this._bossKey = null;
    this._bossKeyX = -1;
    this._bossKeyY = -1;
    this._stepDustPool = [];         // Wave 21/38：零分配预热池化生态着色英雄马蹄扬尘（支持凯旋金色蹄尘增益）
    this._stepDustCursor = 0;
    this._lastStepDust = null;
    this._heroTrailBoost = 0;        // Wave 38：凯旋/升级/占堡/圣坛后英雄金色蹄尘微光剩余秒数
    this._heroTrailBoostDur = 3.0;
    this._pierHaloMat = null;        // Wave 38：港湾木码头渔灯黄昏/夜间有机烛火摇曳暖光晕
    this._pierHaloMesh = null;
    this._crossroadSignposts = [];   // Wave 21：皇家驿道岔口石座木质指路灯标
    this._harborBuoys = [];          // Wave 22/49：开阔港湾航道浮标与 1.85 rad/s 海浪涌升及黄昏/夜航琥珀航灯呼吸
    this._buoyWaveSync = null;
    this._foliageWindUniforms = null; // Wave 49：全岛统一季风树冠微摇共享 GPU 统一变量（零每帧分配，+0/+0 GPU）
    this._foliageWindSync = null;
    this._enemyThreatRings = [];     // Wave 22：敌方领主 8 格临近赤琥珀威胁共鸣光环池
    this._enemyThreatCount = 0;
    this._sleepLanternRings = [];    // Wave 39：休整/驻防副英雄脚下暖琥珀营灯静谧光环池（复用共享 _readyRingGeo -> +0/+0 GPU）
    this._heroCompassState = 'ready';
    this._heroCompassSleepMix = 0;
    this.grailPos = null;            // Wave 39：方尖碑全解锁后的圣杯埋藏点坐标（未解锁严格为 null，零剧透）
    this._heroGloryActive = false;
    this._castleSparkPool = [];      // Wave 23：16 槽零分配黄昏/夜间主城暖金壁炉火星与敌堡赤红奥术火花池
    this._portalSparkPool = [];      // Wave 29：8 槽零分配星界传送门旋升青紫奥术火星环池
    this._castleSparkEmitters = null;
    this._capturePool = [];          // Wave 23：3 槽零分配矿场/奇观/城堡占领纪念碑级光柱与符文闪烁池
    this._captureCursor = 0;
    this._portalRipplePool = [];     // Wave 32：3 槽零分配星界传送/次元之门离抵双环星芒空间涟漪池
    this._portalRippleCursor = 0;
    this._pickupSparklePool = [];    // Wave 33：4 槽零分配大地图资源/宝箱/神器拾取星爆光环池
    this._pickupSparkleCursor = 0;
    this._dawnPulse = 0;             // Wave 35：新的一天/新一周晨曦辉光扫过强度 (0..1)
    this._dawnPulseElapsed = 0;
    this._dawnPulseDur = 0.9;
    this._dawnPulseNewWeek = false;
    this._sacredLightShafts = [];    // Wave 24：神圣地标斜射体积日光/月光圣柱（最多 4 处，严守迷雾门控）
    this._bridgeCurrentMat = null;   // Wave 25：石拱桥墩下淡青流水微光共享着色器材质
    this._bridgeCurrentMesh = null;
    this._bridgeCurrentCount = 0;
    this._mineHearthMat = null;      // Wave 40：资源矿场黄昏/夜间熔炉暖光与金脉微尘共享着色器材质（100% _veg）
    this._mineHearthMesh = null;
    this._mineHearthCount = 0;
    this._obeliskMoteMat = null;     // Wave 41：远古方尖碑升腾奥术银青/访后金青双态微尘共享着色器（100% _veg）
    this._obeliskMoteMesh = null;
    this._obeliskMoteIdx = null;
    this._shrineAuraMat = null;      // Wave 45：冒险圣坛/奇观未访暖金呼吸光晕与访后静谧青黛双态共享着色器（100% _veg）
    this._shrineAuraMesh = null;
    this._shrineAuraIdx = null;
    this._shrineAuraCount = 0;
    this._lighthouseHarmony = { dusk: 0, night: 0, seaSweepOp: 0, activeCount: 0 };
    this._smokeHarmony = { hex: 0xf4f6fa, dusk: 0, night: 0 };
    this._castleHearthBreath = 0;    // Wave 41：主城/敌堡黄昏与夜间庄严慢呼吸炉火暖晕强度 (0..1)
    this._secondaryCastleLights = null; // Wave 50：双王争霸/副城/敌堡黄昏与夜间同步慢呼吸炉火点光源（未探索严格归零，+0/+0 GPU）
    this._signpostBannerMeta = null; // Wave 42：驿道岔口路标迎风燕尾旗元数据（100% 复用 _mineFlagClothGeo & _veg）
    this._coveGlintMesh = null;      // Wave 43：浅海湾黄金时刻水光星芒闪烁（100% 复用 _sparkleDiscGeo & _veg）
    this._coveGlintMat = null;
    this._coveGlintCount = 0;
    this._lastEnemyStepDust = null;  // Wave 43：敌方领主已探索陆地绯红灰烬马蹄扬尘遥测
    this._dragonEmberMesh = null;    // Wave 44：龙域熔岩裂隙升腾炽热火山火星（100% 复用 _sparkleDiscGeo & _veg）
    this._dragonEmberMat = null;
    this._dragonEmberCount = 0;
    this._heroShockwavePool = [];    // Wave 44：2 槽零分配英雄荣耀爆发扩散地面冲击光环池（复用 _readyRingGeo & _sparkleDiscGeo）
    this._heroShockwaveCursor = 0;
    this._lastHeroShockwave = null;
    this._focusReticlePool = [];     // Wave 46：2 槽零分配镜头跳转鎏金罗盘落地聚焦脉冲池（复用 _readyRingGeo & _sparkleDiscGeo）
    this._focusReticleCursor = 0;
    this._lastFocusPulse = null;
    this._weekSkyHorHex = null;      // Wave 46：每周星象事件大气地平线与远雾柔光调色（default/clear 精确归零）
    this._weekSkyHorMix = 0;
    this._weekFogHex = null;
    this._weekFogMix = 0;
    this._weekGlowBoost = 0;
    this._windState = { gust: 1, dirAngle: 0.36, dirX: Math.cos(0.36), dirZ: Math.sin(0.36) };
    this._lastCamAzim = 0;
    this.camAngle = 0;
    this._hasCamAzim = false;
    this._camOrbitGlint = 0;
    this._atmoHarmony = { phase: 'noon', duskAmt: 0, nightAmt: 0, skyHorHex: 0xaad8f5, sunGlow: 0.45, camAzim: 0, parallaxGlint: 1, shaftCount: 0 };
    this._hoverTargetCol = new THREE.Color(0x4ade80);
    this._hoverTargetAccent = new THREE.Color(0xfde68a);
    this._hoverTargetPulse = 4.4;
    this._hoverIntent = 'walk';
  }
  // 视野半径（受移动力影响，骑靴/后勤学也间接提升探索）
  get sightRadius() { return Math.max(4, Math.round(DIFF.moveMax / 3) + 2); }

  // ---------- 坐标 ----------
  tileWorld(x, y) {
    return {
      x: (x - MW / 2 + 0.5) * TILE,
      z: (y - MH / 2 + 0.5) * TILE,
      y: this.tileH[x][y],
    };
  }
  /** Wave 48：零分配连续地形与临海石拱桥面高程采样（兼顾双线性坡面、蹄距折皱防沉蹄与桥面 C¹ Hermite 平滑衔接） */
  getGroundHeightAt(wx, wz) {
    const fx = clamp(wx / TILE + MW / 2, 0, MW);
    const fz = clamp(wz / TILE + MH / 2, 0, MH);
    let gy = 0;
    if (this.vh) {
      const vhY = this.sampleVh(fx, fz);
      // 约 0.28 世界单位马蹄轴距采样：平面与恒坡严格等于 vhY（0 漂浮），仅在陡折谷缝处微补防沉蹄
      const d = 0.14;
      const hL = this.sampleVh(clamp(fx - d, 0, MW), fz);
      const hR = this.sampleVh(clamp(fx + d, 0, MW), fz);
      const hU = this.sampleVh(fx, clamp(fz - d, 0, MH));
      const hD = this.sampleVh(fx, clamp(fz + d, 0, MH));
      const avgSpan = Math.max((hL + hR) * 0.5, (hU + hD) * 0.5);
      gy = vhY + clamp(avgSpan - vhY, 0, 0.032);
    }
    let onBridge = false;
    if (this._causewayDeckH && this._causewayDeckH.size) {
      const tx0 = clamp(Math.floor(fx - 0.5), 0, MW - 1);
      const tz0 = clamp(Math.floor(fz - 0.5), 0, MH - 1);
      const tx1 = Math.min(MW - 1, tx0 + 1);
      const tz1 = Math.min(MH - 1, tz0 + 1);
      const d00 = this._causewayDeckH.get(key(tx0, tz0));
      const d10 = this._causewayDeckH.get(key(tx1, tz0));
      const d01 = this._causewayDeckH.get(key(tx0, tz1));
      const d11 = this._causewayDeckH.get(key(tx1, tz1));
      if (d00 !== undefined || d10 !== undefined || d01 !== undefined || d11 !== undefined) {
        const ux = clamp((fx - 0.5) - tx0, 0, 1);
        const uz = clamp((fz - 0.5) - tz0, 0, 1);
        const sx = ux * ux * (3 - 2 * ux);
        const sz = uz * uz * (3 - 2 * uz);
        const w00 = (1 - sx) * (1 - sz), w10 = sx * (1 - sz), w01 = (1 - sx) * sz, w11 = sx * sz;
        const deckY = (d00 !== undefined ? d00 : gy) * w00
          + (d10 !== undefined ? d10 : gy) * w10
          + (d01 !== undefined ? d01 : gy) * w01
          + (d11 !== undefined ? d11 : gy) * w11;
        if (deckY >= gy) {
          gy = deckY;
          onBridge = true;
        } else if (
          (d00 !== undefined && w00 > 0.25) || (d10 !== undefined && w10 > 0.25) ||
          (d01 !== undefined && w01 > 0.25) || (d11 !== undefined && w11 > 0.25)
        ) {
          onBridge = true;
        }
      }
    }
    this._lastGroundOnBridge = onBridge;
    return gy;
  }
  /** Wave 48：地块中心精确落脚高度（与 getGroundHeightAt 在格心严格一致，石桥格自动取干燥桥面标高） */
  getTileGroundY(tx, ty) {
    const cx = clamp(Math.round(tx ?? 0), 0, MW - 1);
    const cy = clamp(Math.round(ty ?? 0), 0, MH - 1);
    const wx = (cx - MW / 2 + 0.5) * TILE;
    const wz = (cy - MH / 2 + 0.5) * TILE;
    return this.getGroundHeightAt(wx, wz);
  }
  /** Wave 48：英雄与敌方领主脚底接触阴影与阵营环贴地同步（绝不触碰 animNode 或主体朝向，保持 e2e7 0° 零误差，零每帧分配） */
  _syncHeroGroundContact(mesh, groundY, hop = 0, onBridge = false) {
    if (!mesh) return;
    mesh.userData.groundY = groundY;
    mesh.userData.groundHop = hop;
    mesh.userData.onBridge = !!onBridge;
    const hopC = clamp(hop, -0.06, 0.28);
    const cs = mesh.userData.contactShadow;
    if (cs) {
      if (cs.userData._baseScale === undefined) cs.userData._baseScale = cs.scale.x || 1.0;
      if (cs.userData._baseOpacity === undefined) cs.userData._baseOpacity = cs.material?.opacity ?? 0.78;
      // 行军弹跳或待机呼吸时，接触阴影牢牢紧贴地面/桥面而非随马蹄悬空
      cs.position.y = Math.max(-0.28, 0.022 - hopC);
      const liftK = clamp(Math.max(0, hopC), 0, 0.24);
      cs.scale.setScalar(cs.userData._baseScale * (1 - liftK * 0.45));
      if (cs.material) cs.material.opacity = clamp(cs.userData._baseOpacity * (1 - liftK * 0.58), 0.24, 0.92);
      // 桥面严格水平，坡地自动沿地形法线贴合接触阴影（投影到主体局部空间，严禁改写主体/animNode）
      if (onBridge || !this.vh) {
        cs.quaternion.identity();
      } else {
        const fx = clamp(mesh.position.x / TILE + MW / 2, 0.2, MW - 0.2);
        const fz = clamp(mesh.position.z / TILE + MH / 2, 0.2, MH - 0.2);
        const d = 0.22;
        const dhx = (this.sampleVh(fx + d, fz) - this.sampleVh(fx - d, fz)) / (2 * d * TILE);
        const dhz = (this.sampleVh(fx, fz + d) - this.sampleVh(fx, fz - d)) / (2 * d * TILE);
        // 限幅法线倾角 <= 28°，防险坡边缘过倾穿模
        _GND_NORMAL.set(clamp(-dhx, -0.52, 0.52), 1, clamp(-dhz, -0.52, 0.52)).normalize();
        _GND_INV_QUAT.copy(mesh.quaternion).invert();
        _GND_NORMAL.applyQuaternion(_GND_INV_QUAT).normalize();
        cs.quaternion.setFromUnitVectors(_UP_AXIS, _GND_NORMAL);
      }
    }
    const fRing = mesh.userData.ring;
    if (fRing) {
      fRing.position.y = Math.max(-0.26, -hopC);
    }
  }
  /** 返回大地图指定地块上方 yOffset 处的 3D 世界坐标（THREE.Vector3），供 3D 锚定浮字投影使用 */
  getTileWorldPos(tx, ty, yOffset = 1.4) {
    const cx = clamp(Math.round(tx ?? 0), 0, MW - 1);
    const cy = clamp(Math.round(ty ?? 0), 0, MH - 1);
    const baseY = this.tileH?.[cx]?.[cy] ?? 0;
    return new THREE.Vector3(
      (cx - MW / 2 + 0.5) * TILE,
      baseY + yOffset,
      (cy - MH / 2 + 0.5) * TILE
    );
  }
  /** 兼容别名：返回地块上方 3D 世界坐标 */
  tileToWorld(tx, ty, yOffset = 1.4) {
    return this.getTileWorldPos(tx, ty, yOffset);
  }
  worldToTile(px, pz) {
    if (!Number.isFinite(px) || !Number.isFinite(pz)) {
      return { x: this.hero?.x ?? 0, y: this.hero?.y ?? 0 };
    }
    return { x: Math.floor(px / TILE + MW / 2), y: Math.floor(pz / TILE + MH / 2) };
  }
  /** Wave 72：大地图四角边缘镜头舒适钳位（依据缩放距 dist=8..45 将镜头焦点平稳束于群岛海域内，杜绝虚空越界与边缘抖动） */
  clampCameraTarget(wx, wz, dist = 22) {
    const safeX = Number.isFinite(wx) ? wx : 0;
    const safeZ = Number.isFinite(wz) ? wz : 0;
    const d = Number.isFinite(dist) ? clamp(dist, 8, 45) : 22;
    const halfW = MW * TILE * 0.5;
    const halfH = MH * TILE * 0.5;
    const pad = clamp((d - 8) * 0.08, 0, 3.0);
    return {
      x: clamp(safeX, -halfW + pad, halfW - pad),
      z: clamp(safeZ, -halfH + pad, halfH - pad),
    };
  }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < MW && y < MH; }

  _reseedPhase(phase) {
    const tag = `${String(this.mapSeed || 'ISLE-1').trim()}::${this.scenario || 'classic'}::${phase}`;
    this._phaseRng = makeMulberry32(hashSeedStr(tag));
  }
  _pRand() { return this._phaseRng ? this._phaseRng() : Math.random(); }
  _pRandInt(a, b) { return a + Math.floor(this._pRand() * (b - a + 1)); }
  _pChoice(arr) { return arr[Math.floor(this._pRand() * arr.length)]; }

  // ---------- 生成 ----------
  build(saved = null) {
    if (saved?.scenario) this.scenario = saved.scenario;
    if (saved && saved.mapSeed !== undefined) this.mapSeed = saved.mapSeed;
    if (!saved && (this.mapSeed == null || String(this.mapSeed).trim() === '')) {
      this.mapSeed = `ISLE-${randInt(1, 999)}`;
    }
    if (!saved) this.spawnCount = 0;
    const seedTag = `${String(this.mapSeed || 'ISLE-1').trim()}::${this.scenario || 'classic'}`;
    const origRandom = Math.random;
    Math.random = makeMulberry32(hashSeedStr(seedTag));
    this._seedDeterministic = true;
    try {
      this._buildWorldSync(saved);
    } finally {
      Math.random = origRandom;
      this._phaseRng = null;
    }
  }

  _buildWorldSync(saved = null) {
    this._building = true;
    try {
      this._buildWorldBody(saved);
    } finally {
      this._building = false;
    }
  }

  _buildWorldBody(saved = null) {
    this._plazaEntries = [];
    this._landmarkReadyEntries = [];
    this._landmarkReadyInst = null;
    this._pathCollarInst = null;
    const s = this.scene;
    s.background = new THREE.Color(0x87b5e0);
    s.fog = new THREE.Fog(0x87b5e0, 70, 180);

    // 光照
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x526b4e, 1.12);
    s.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.55);
    this._sunRelPos = new THREE.Vector3(50, 68, 32);
    this._shadowSnapX = NaN;
    this._shadowSnapZ = NaN;
    sun.position.copy(this._sunRelPos);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    // 紧贴当前镜头焦点的 ±22 世界单位量化阴影视锥（大幅提升近景阴影纹素密度并剔除屏外阴影投射，零闪烁）
    Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 8, far: 165 });
    sun.shadow.bias = -0.0005;
    s.add(sun);
    s.add(sun.target);
    this.sun = sun;
    // 商业级冷色轮廓背光 Rim Light（不投阴影零开销，提升城堡、英雄与山脊剪影层次）
    const rim = new THREE.DirectionalLight(0x9ecaff, 0.45);
    rim.position.set(-48, 34, -42);
    rim.castShadow = false;
    rim.userData.noShadow = true;
    // 防止画质切换遍历 DirectionalLight 时误开启背光阴影（零额外 shadow map 开销）
    Object.defineProperty(rim, 'castShadow', { get: () => false, set: () => {}, configurable: true });
    s.add(rim);
    this.rimLight = rim;
    this.dayTime = DAY_LEN * 0.36; // 从上午开始
    this.buildSky(s);

    if (saved) this.loadTerrain(saved);
    else this.genTerrainTypes();
    if (saved?.scenario) this.scenario = saved.scenario;
    this.buildTerrainMesh();
    this.buildWater();
    this.buildVegetation();
    this.buildAtmosphere();
    this._prewarmSharedEffectGeos();
    // 瞬态交互特效池保持共享几何体/贴图预热（+0/+0 GPU），节点与透明材质按首次触发懒建，避免开局驻留 31 枚闲置隐藏 Mesh 与 Material
    this._stepRingPool = [];
    this._stepRingCursor = 0;
    this._heroShockwavePool = [];
    this._heroShockwaveCursor = 0;
    this._focusReticlePool = [];
    this._focusReticleCursor = 0;
    this._clickRipplePool = [];
    this._clickRippleCursor = 0;
    this._celebrationPool = [];
    this._celebrationCursor = 0;
    this._stepDustPool = [];
    this._stepDustCursor = 0;
    this._initEnemyThreatRings();
    this._initSleepLanternRings();
    this._capturePool = [];
    this._captureCursor = 0;
    this._portalRipplePool = [];
    this._portalRippleCursor = 0;
    this._pickupSparklePool = [];
    this._pickupSparkleCursor = 0;
    this._ensureBookmarkAssets();
    if (saved) {
      if (saved.scenario) this.scenario = saved.scenario;
      if (saved.mapSeed !== undefined) this.mapSeed = saved.mapSeed;
      for (const o of saved.objects) {
        const clonedData = clonePlainData(o.data || {});
        if (o.kind === 'enemyHero') this.addEnemyHero(o.x, o.y, clonedData.stacks || [], clonedData.name);
        else {
          const added = this.addObject(o.kind, o.x, o.y, clonedData);
          if (o.kind === 'landmark' && (clonedData.visited || clonedData.cleared || clonedData.claimed)) {
            this.markLandmarkVisited(added, { silent: true });
          }
        }
      }
      const sh = saved.hero || {};
      this.hero = {
        id: sh.id ?? 'hero_0',
        name: sh.name ?? null,
        x: Number.isFinite(sh.x) ? sh.x : (this.startPos?.x ?? 4),
        y: Number.isFinite(sh.y) ? sh.y : (this.startPos?.y ?? (MH - 6)),
        movePoints: Number.isFinite(sh.movePoints) ? sh.movePoints : DIFF.moveMax,
        moveMax: Number.isFinite(sh.moveMax) ? sh.moveMax : DIFF.moveMax,
        sleeping: !!sh.sleeping,
        queuedGoal: sh.queuedGoal ? { ...sh.queuedGoal } : null,
      };
      this.grailPos = saved.grailPos ? { x: saved.grailPos.x, y: saved.grailPos.y } : null;
      if (!this.grailPos) {
        for (const o of this.objects.values()) {
          if (o.kind === 'landmark' && o.data?.landmark === 'grail_site') {
            this.grailPos = { x: o.x, y: o.y };
            break;
          }
        }
      }
    } else {
      // 重置英雄到出生点 + 刷新移动力（确保新难度生效且不残留上局睡眠/跨日路线）
      this.hero = {
        id: 'hero_0',
        name: null,
        x: this.startPos.x,
        y: this.startPos.y,
        movePoints: DIFF.moveMax,
        moveMax: DIFF.moveMax,
        sleeping: false,
        queuedGoal: null,
      };
      this.grailPos = null;
      this.placeObjects();
    }
    // Wave 8/9/10/11/12 活世界细节：临海木制码头 + 港湾泊船与水纹 + 盘旋海岸白鸥 + 皇家石拱堤道/疆域界碑 + 荒野石冢/营火/叙事古迹 + 炊烟与高山云雾微粒池
    this.buildCoastalPiers();
    this.buildCoastalBreakwaters();
    this.buildShorelineProps();
    this.buildHarborSailboats();
    this.buildHarborChannelBuoys();
    this.buildShallowCoveCaustics();
    this.buildHorizonCaravels();
    this.buildHorizonSeaStacks();
    this.buildCoastalSeagulls();
    this.buildCitadelDoves();
    this.buildRoadCauseways();
    this.buildRegionalWaystones();
    this.buildCrossroadsMilestones();
    this.buildCrossroadsSignposts();
    this.buildApproachMilestoneMarkers();
    this.buildWildernessCairnsAndCampfires();
    this.buildBiomeStoryProps();
    this.buildWoodlandUndergrowth();
    this.buildSmokeWisps();
    this._initCastleSparkPool();
    this._initPortalSparkPool();
    this.buildSacredLightShafts();
    this.buildMountainMist();
    this.buildAlpineSnowFlurry();
    this.buildVolcanicEmberVents();
    this.buildWoodlandLeaves();
    this.buildVolcanicMagmaUnderglow();
    this.buildDragonMagmaFissures();
    this.buildHarborLanternReflections();
    this.buildMineHearthShimmers();
    this.buildObeliskMoteHalos();
    this.buildShrineGroundAuras();
    this.buildSettlementPlazaHearths();
    this.buildSnowfieldGlints();
    this.buildWoodlandFireflies();
    this.buildLighthouseWaterShimmers();
    this.buildBiomeAtmosphereMotes();
    // 夜间城堡暖金灯火点光源（新局与读档均生效，日间强度为 0 零消耗，入夜点亮城门与庭院）
    if (this.castlePos) {
      const cwL = this.tileWorld(this.castlePos.x, this.castlePos.y);
      this.castleNightLight = new THREE.PointLight(0xffb454, 0, 19, 1.35);
      this.castleNightLight.position.set(cwL.x, cwL.y + 2.4, cwL.z + 1.8);
      this.scene.add(this.castleNightLight);
    }
    // Wave 50：副城与敌方要塞（含双王争霸双敌堡）同步慢呼吸炉火点光源（严格受 explored 迷雾门控，白昼与未探索严格归零，+0/+0 GPU）
    this._secondaryCastleLights = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'enemyCastle' && !(o.kind === 'castle' && o.data?.captured)) continue;
      const scW = this.tileWorld(o.x, o.y);
      const isEn = o.kind === 'enemyCastle';
      const scLight = new THREE.PointLight(isEn ? 0xf45d48 : 0xffb454, 0, 14, 1.5);
      scLight.position.set(scW.x, scW.y + 3.1, scW.z + 1.0);
      this.scene.add(scLight);
      this._secondaryCastleLights.push({ tx: o.x, ty: o.y, isEnemy: isEn, light: scLight });
    }
    // 东北黑龙巢穴赤红熔岩余烬光源（新局与读档均生效；未探索或屠龙后强度归零，不透穿迷雾）
    if (this.bossPos) {
      const bwL = this.tileWorld(this.bossPos.x, this.bossPos.y);
      this.bossLairLight = new THREE.PointLight(0xff4210, 0, 14, 1.5);
      this.bossLairLight.position.set(bwL.x, bwL.y + 3.0, bwL.z);
      this.scene.add(this.bossLairLight);
    }
    this.buildHero();
    // 恢复副英雄实体（多英雄存档）与存档前活跃英雄索引
    if (saved && Array.isArray(saved.extraHeroes)) {
      for (const eh of saved.extraHeroes) {
        this.spawnPlayerHeroMesh(eh);
      }
    }
    if (saved && Number.isInteger(saved.activeHeroIdx) && saved.activeHeroIdx > 0 && saved.activeHeroIdx < this.playerHeroes.length) {
      this.activeHeroIdx = saved.activeHeroIdx;
      this.hero = this.playerHeroes[saved.activeHeroIdx];
      this.heroMesh = this.hero.mesh;
      if (this._heroCompassBase && this.heroMesh) {
        const cgY = this.heroMesh.userData.groundY ?? this.heroMesh.position.y;
        this._heroCompassBase.position.set(this.heroMesh.position.x, cgY + 0.07, this.heroMesh.position.z);
      }
    }
    this.buildHover();
    this._finalizeInstancedPlazasAndRings();
    this._partitionHeavyVegQuadrants();
    this._dedupeStaticMapMaterials();
    this.buildFog();
    this.updateDayNight(true);
    // 恢复存档中的书签标记
    if (this._pendingBookmarks) {
      for (const bk of this._pendingBookmarks) {
        const [bx, by] = bk.split(',').map(Number);
        if (this.inBounds(bx, by)) {
          this.bookmarks.add(bk);
          this.addBookmarkMesh(bx, by);
        }
      }
      this._pendingBookmarks = null;
    }
    this.built = true;
  }

  // ---------- 天空穹顶 / 星月 ----------
  buildSky(s) {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(235, 20, 12), makeAtmosphereSkyMaterial());
    this.sky.frustumCulled = false;
    s.add(this.sky);
    // Wave 9 多尺度闪烁璀璨星穹（无额外贴图零显存开销：多粒径星等 + 天文冷暖星色 + 轻柔异步星辉闪烁与主星十字星芒）
    const nStars = 720;
    const starPos = new Float32Array(nStars * 3);
    const starSize = new Float32Array(nStars);
    const starPhase = new Float32Array(nStars);
    const starSpeed = new Float32Array(nStars);
    const starColor = new Float32Array(nStars * 3);
    const starPalette = [
      [0.97, 0.99, 1.00], // 纯白主序星
      [0.76, 0.88, 1.00], // 冰蓝巨星
      [1.00, 0.92, 0.72], // 暖金恒星
      [0.88, 0.90, 1.00], // 银紫星辉
      [1.00, 0.84, 0.64], // 琥珀红巨星
    ];
    for (let i = 0; i < nStars; i++) {
      const a = Math.random() * Math.PI * 2;
      // 略微压低最低星穹仰角（e = 0.015..0.44），确保默认俯仰机位下地平线上方亦可见数十颗闪烁繁星
      const e = 0.015 + Math.pow(Math.random(), 0.96) * (Math.PI * 0.425);
      starPos[i * 3] = Math.cos(a) * Math.cos(e) * 222;
      starPos[i * 3 + 1] = Math.sin(e) * 222 + 1.2;
      starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 222;
      const tier = Math.random();
      starSize[i] = tier > 0.91 ? rand(4.2, 6.2) : (tier > 0.68 ? rand(2.4, 3.8) : rand(1.2, 2.2));
      starPhase[i] = rand(0, Math.PI * 2);
      starSpeed[i] = rand(0.95, 2.65);
      const pal = starPalette[tier > 0.91 ? (i % 3) : (i % starPalette.length)];
      starColor[i * 3] = pal[0];
      starColor[i * 3 + 1] = pal[1];
      starColor[i * 3 + 2] = pal[2];
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(starSize, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(starPhase, 1));
    starGeo.setAttribute('aSpeed', new THREE.BufferAttribute(starSpeed, 1));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(starColor, 3));
    const starMat = new THREE.ShaderMaterial({
      transparent: true,
      fog: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
        uShimmerRes: { value: 1.0 },
        uCamAzim: { value: 0.0 },
      },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aPhase;
        attribute float aSpeed;
        attribute vec3 aColor;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uShimmerRes;
        uniform float uCamAzim;
        varying vec3 vColor;
        varying float vTwinkle;
        varying float vBig;
        void main() {
          vColor = aColor;
          float lowHorizon = 1.0 - smoothstep(3.0, 56.0, position.y);
          float tw = (0.62 + 0.38 * sin(uTime * aSpeed + aPhase + uCamAzim * 0.55)) * (1.0 + 0.55 * lowHorizon) * uShimmerRes;
          vTwinkle = tw;
          vBig = smoothstep(3.4, 5.2, aSize);
          gl_PointSize = aSize * uPixelRatio * (0.86 + 0.24 * min(tw, 1.42)) * (1.0 + 0.16 * lowHorizon);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uOpacity;
        varying vec3 vColor;
        varying float vTwinkle;
        varying float vBig;
        void main() {
          if (uOpacity <= 0.004) discard;
          vec2 p = gl_PointCoord - 0.5;
          float r2 = dot(p, p);
          if (r2 > 0.25) discard;
          float core = exp(-r2 * 22.0);
          float halo = exp(-r2 * 7.5) * 0.42;
          float crossRay = (exp(-abs(p.x) * 24.0) * exp(-abs(p.y) * 5.2)
                          + exp(-abs(p.y) * 24.0) * exp(-abs(p.x) * 5.2)) * 0.52 * vBig;
          float lum = (core + halo + crossRay) * vTwinkle;
          float alpha = clamp(lum * uOpacity, 0.0, 1.0);
          if (alpha <= 0.006) discard;
          vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), clamp(core * 0.65, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    starMat.opacity = 0;
    this.stars = new THREE.Points(starGeo, starMat);
    this.stars.frustumCulled = false;
    this.stars.visible = false;
    s.add(this.stars);
    // 太阳与月亮
    this.sunSprite = makeGlowSprite('rgba(255,244,214,1)', 'rgba(255,190,80,0)');
    this.sunSprite.scale.setScalar(42);
    s.add(this.sunSprite);
    this.moonSprite = makeMoonSprite();
    this.moonSprite.scale.setScalar(34);
    s.add(this.moonSprite);

    // Wave 5：18 团环绕外海天际线的风格化 3D 立体积云带（严格处于岛屿外环 rad=84..118、y=11.5..18.5，悬于海蚀柱与远山之上绝不遮挡任何棋盘格，常规机位天际线清晰可见，昼/暮/夜实时调色，零每帧分配）
    const cloudRng = makeMulberry32(hashSeedStr(`${String(this.mapSeed || 'ISLE-1').trim()}::${this.scenario || 'classic'}::wave5_skyclouds`));
    const crr = (a, b) => a + (b - a) * cloudRng();
    const nC = 18;
    const skyCloudGeo = makeOverworldSkyCloudGeo();
    const skyCloudMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      fog: false,
    });
    const skyCloudMesh = new THREE.InstancedMesh(skyCloudGeo, skyCloudMat, nC);
    skyCloudMesh.frustumCulled = false;
    skyCloudMesh.castShadow = false;
    skyCloudMesh.receiveShadow = false;
    skyCloudMesh.renderOrder = -1;
    const scDummy = new THREE.Object3D();
    const items = [];
    for (let i = 0; i < nC; i++) {
      const ang = (i / nC) * TWO_PI + crr(-0.11, 0.11);
      const rad = crr(84, 118);
      const y = crr(11.5, 18.5);
      const sx = crr(1.65, 2.45);
      const sy = crr(1.05, 1.50);
      const sz = crr(1.20, 1.70);
      const speed = crr(0.0045, 0.0095) * (i % 3 === 0 ? 0.85 : 1.0);
      const bobPh = crr(0, TWO_PI);
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      scDummy.position.set(x, y, z);
      scDummy.rotation.set(0, -ang + Math.PI * 0.5, 0);
      scDummy.scale.set(sx, sy, sz);
      scDummy.updateMatrix();
      skyCloudMesh.setMatrixAt(i, scDummy.matrix);
      items.push({ ang, rad, y, sx, sy, sz, speed, bobPh });
    }
    skyCloudMesh.instanceMatrix.needsUpdate = true;
    s.add(skyCloudMesh);
    this._skyCloudsMeta = { mesh: skyCloudMesh, mat: skyCloudMat, items, dummy: scDummy };
  }

  // 便捷设定昼夜时刻（支持 0..1 归一化相位或 'dawn' / 'noon' / 'dusk' / 'night'，立即生效）
  setTimeOfDay(phase) {
    const presets = { dawn: 0.22, noon: 0.50, dusk: 0.80, night: 0.96 };
    const p = typeof phase === 'string' ? (presets[phase] ?? 0.5) : clamp(Number(phase) || 0, 0, 1);
    this.dayTime = DAY_LEN * p;
    this.updateDayNight(true);
  }

  // 日夜循环更新（节流到 ~12Hz，避免每帧 GC 压力；force=true 时立即刷新）
  _dnT = 0;
  _cA = new THREE.Color(); _cB = new THREE.Color(); _cTmp = new THREE.Color();
  updateDayNight(force = false) {
    if (!this.sky || !this.sun) return;
    this._dnT += 1; // 由 update 调用，约 60 次/秒
    if (!force && this._dnT % 5 !== 0) return; // 每 5 帧更新一次视觉
    const t = ((this.dayTime / DAY_LEN) % 1 + 1) % 1;
    // 关键帧插值
    let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      if (t >= SKY_KEYS[i].t && t <= SKY_KEYS[i + 1].t) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
    }
    const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    const cA = this._cA.set(a.top), cB = this._cB.set(b.top);
    this.sky.material.uniforms.topColor.value.copy(cA).lerp(cB, k);
    cA.set(a.hor); cB.set(b.hor);
    this.sky.material.uniforms.horizonColor.value.copy(cA).lerp(cB, k);
    cA.set(a.fog); cB.set(b.fog);
    this.scene.fog.color.copy(cA).lerp(cB, k);
    this.scene.background.copy(cA).lerp(cB, k);
    // Wave 46：每周星象主题大气地平线与远雾柔辉叠印（绝不压暗太阳/半球光强度，default/clear 时 mix=0 精确还原中性基线）
    const starKPreview = a.star + (b.star - a.star) * k;
    if (this._weekSkyHorMix > 0 && this._weekSkyHorHex != null) {
      const wMix = clamp(this._weekSkyHorMix * (1 - starKPreview * 0.45), 0, 0.36);
      this._cTmp.setHex(this._weekSkyHorHex);
      this.sky.material.uniforms.horizonColor.value.lerp(this._cTmp, wMix);
    }
    if (this._weekFogMix > 0 && this._weekFogHex != null) {
      const fMix = clamp(this._weekFogMix * (1 - starKPreview * 0.50), 0, 0.24);
      this._cTmp.setHex(this._weekFogHex);
      this.scene.fog.color.lerp(this._cTmp, fMix);
      this.scene.background.lerp(this._cTmp, fMix);
    }
    this.sun.intensity = a.sunI + (b.sunI - a.sunI) * k;
    cA.set(a.sunC); cB.set(b.sunC);
    this.sun.color.copy(cA).lerp(cB, k);
    this.hemi.intensity = a.hemiI + (b.hemiI - a.hemiI) * k;
    const isAshenBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome === 'ashen';
    if (a.hemiSky !== undefined && b.hemiSky !== undefined) {
      cA.set(a.hemiSky); cB.set(b.hemiSky);
      this.hemi.color.copy(cA).lerp(cB, k);
      cA.set(a.hemiGnd); cB.set(b.hemiGnd);
      this.hemi.groundColor.copy(cA).lerp(cB, k);
      // Wave 50/69：焦土远征火山生态暖灰地反光微提（含黄昏/午夜玄武岩柔光补足，彻底消除城堡/玄武岩背光暗部死黑，确保 12-Matrix darkPct <= 0.05%）
      if (isAshenBiome) {
        const starBoost = a.star + (b.star - a.star) * k;
        const duskLift = (t > 0.70 && t < 0.90) ? Math.sin(((t - 0.70) / 0.20) * Math.PI) : 0;
        this._cTmp.setHex(starBoost > 0.4 ? 0x8a786c : 0x907e72);
        this.hemi.groundColor.lerp(this._cTmp, clamp(0.46 + starBoost * 0.14 + duskLift * 0.14, 0, 0.74));
        this.hemi.intensity *= (1.24 + starBoost * 0.08 + duskLift * 0.10);
      }
    }
    // 太阳/月亮位置（白昼高空日照 -> 黄昏低斜暖金侧前光 -> 入夜前侧高位清辉月光，配合 -Z 轮廓背光 rimLight，杜绝黄昏/夜间主城正面背光发黑）
    const ang = (t - 0.25) * Math.PI * 2;
    const sy = Math.sin(ang);
    const starK = a.star + (b.star - a.star) * k;
    if (!this._sunRelPos) this._sunRelPos = new THREE.Vector3(50, 68, 32);
    if (sy >= 0.06) {
      this._sunRelPos.set(Math.cos(ang) * 70, Math.max(16, sy * 68), 0.44 * 70);
    } else {
      const nightKeyK = clamp((starK - 0.12) / 0.58, 0, 1);
      const duskX = Math.cos(ang) * 64;
      const moonX = -Math.cos(ang) * 62;
      const keyX = duskX + (moonX - duskX) * nightKeyK;
      const keyY = Math.max(22, 24 + nightKeyK * 14, -sy * 62);
      const keyZ = (0.42 - nightKeyK * 0.06) * 70;
      this._sunRelPos.set(keyX, keyY, keyZ);
    }
    this.sun.position.copy(this.sun.target.position).add(this._sunRelPos);
    // Wave 50：绘本级黄昏/黎明地平线暖金日冕光晕（sun DirectionalLight 保持正面 3/4 主光保城堡明朗；天空穹顶 sunDir 与 sunSprite 在黄昏温柔落于远海西/西北天际线上）
    const duskCoronaWave = (t > 0.68 && t < 0.91) ? Math.sin(((t - 0.68) / 0.23) * Math.PI) : 0;
    const dawnCoronaWave = (t > 0.13 && t < 0.33) ? Math.sin(((t - 0.13) / 0.20) * Math.PI) : 0;
    const coronaAmt = clamp(Math.max(duskCoronaWave, dawnCoronaWave * 0.85), 0, 1);
    const isDuskArc = duskCoronaWave >= dawnCoronaWave;
    const baseSunX = Math.cos(ang) * 195;
    const baseSunY = sy * 195;
    const baseSunZ = 0.35 * 195;
    // 黄昏日冕坐落远海西北地平线上方 (+24)，黎明坐落远海东北地平线上方 (+26)，正面落入主镜头远海天际视野
    const horSunX = isDuskArc ? -136 : 136;
    const horSunY = isDuskArc ? 24 : 26;
    const horSunZ = -138;
    const visSunX = THREE.MathUtils.lerp(baseSunX, horSunX, coronaAmt);
    const visSunY = THREE.MathUtils.lerp(baseSunY, horSunY, coronaAmt);
    const visSunZ = THREE.MathUtils.lerp(baseSunZ, horSunZ, coronaAmt);
    this.sunSprite.position.set(visSunX, visSunY, visSunZ);
    const sunSpriteSc = 42 + coronaAmt * 18;
    this.sunSprite.scale.setScalar(sunSpriteSc);
    if (this.sunSprite.material?.color) {
      cA.setHex(0xffffff); cB.setHex(0xffc88a);
      this.sunSprite.material.color.copy(cA).lerp(cB, coronaAmt);
    }
    if (this.rimLight) {
      const rI = (a.rimI ?? 0.45) + ((b.rimI ?? 0.45) - (a.rimI ?? 0.45)) * k;
      this.rimLight.intensity = rI;
      if (a.rimC !== undefined && b.rimC !== undefined) {
        cA.set(a.rimC); cB.set(b.rimC);
        this.rimLight.color.copy(cA).lerp(cB, k);
      }
    }
    const daySunOp = clamp(1 - starK * 1.5, 0, 1) * clamp(sy * 3 + 0.4, 0, 1);
    const coronaOp = coronaAmt * 0.86 * clamp(1 - Math.max(0, starK - 0.22) * 1.6, 0, 1);
    const finalSunOp = clamp(Math.max(daySunOp, coronaOp), 0, 1);
    this.sunSprite.material.opacity = finalSunOp;
    this.moonSprite.position.set(-Math.cos(ang) * 195, -sy * 195, -0.35 * 195);
    this.moonSprite.material.opacity = starK * 0.95;
    if (this.stars?.material) {
      this.stars.material.opacity = starK;
      if (this.stars.material.uniforms?.uOpacity) this.stars.material.uniforms.uOpacity.value = starK;
      this.stars.visible = starK > 0.004;
    }
    // 同步大气天空光晕与海洋着色器光照（确保白昼碧波、黄昏瑰金地平线日冕与月夜银辉均通透迷人）
    if (this.sky?.material?.uniforms?.sunDir) {
      if (coronaAmt > 0.01) {
        _TMP_VEC.set(visSunX, visSunY, visSunZ).normalize();
        this.sky.material.uniforms.sunDir.value.copy(this._sunRelPos).normalize().lerp(_TMP_VEC, coronaAmt).normalize();
        cA.copy(this.sun.color); cB.setHex(0xffbc78);
        this.sky.material.uniforms.sunColor.value.copy(cA).lerp(cB, coronaAmt * 0.55);
      } else {
        this.sky.material.uniforms.sunDir.value.copy(this._sunRelPos).normalize();
        this.sky.material.uniforms.sunColor.value.copy(this.sun.color);
      }
      const glowVal = clamp(((a.glow ?? 0.45) + ((b.glow ?? 0.45) - (a.glow ?? 0.45)) * k) + coronaAmt * 0.04 + (this._weekGlowBoost || 0), 0, 1.18);
      this.sky.material.uniforms.sunGlow.value = glowVal;
      if (this._atmoHarmony) {
        this._atmoHarmony.skyHorHex = this.sky.material.uniforms.horizonColor.value.getHex();
        this._atmoHarmony.sunGlow = +glowVal.toFixed(3);
        this._atmoHarmony.duskCoronaActive = coronaAmt > 0.35 && finalSunOp > 0.35;
        this._atmoHarmony.sunSpriteOpacity = +finalSunOp.toFixed(3);
        this._atmoHarmony.sunSpriteScale = +sunSpriteSc.toFixed(1);
        this._atmoHarmony.coronaElevY = +visSunY.toFixed(1);
        this._atmoHarmony.skySunDirZ = +this.sky.material.uniforms.sunDir.value.z.toFixed(3);
      }
    }
    if (this.oceanMat) {
      this.oceanMat.uniforms.uSunDir.value.copy(this._sunRelPos).normalize();
      this.oceanMat.uniforms.uSunColor.value.copy(this.sun.color);
      this.oceanMat.uniforms.uSunInt.value = Math.max(0.42, this.sun.intensity * 1.06);
      this.oceanMat.uniforms.uSkyColor.value.copy(this.sky.material.uniforms.horizonColor.value);
      this.oceanMat.uniforms.uFogColor.value.copy(this.scene.fog.color);
    }
    // Wave 32/48：昼夜海岸拍岸白沫、港湾帆船水纹涟漪、码头浅岸浪花与海蚀柱拍岸浪和谐调色（正午清透海沫象牙白 -> 黄昏暖蜜桃暮金 -> 静夜冷澈银月珍珠辉，同步 uDuskAmt/uNightAmt）
    if (!this._surfTintCol) this._surfTintCol = new THREE.Color(0xe8fbfc);
    cA.set(a.surfC ?? 0xe8fbfc); cB.set(b.surfC ?? 0xe8fbfc);
    this._surfTintCol.copy(cA).lerp(cB, k);
    const surfAlphaMul = (a.surfA ?? 1.0) + ((b.surfA ?? 1.0) - (a.surfA ?? 1.0)) * k;
    const surfNightAmt = clamp(a.star + (b.star - a.star) * k, 0, 1);
    const surfDuskPeak = (t > 0.68 && t < 0.92) ? Math.sin(((t - 0.68) / 0.24) * Math.PI) : 0;
    const surfDawnPeak = (t > 0.14 && t < 0.32) ? Math.sin(((t - 0.14) / 0.18) * Math.PI) : 0;
    const surfDuskAmt = clamp(Math.max(surfDuskPeak, surfDawnPeak * 0.78), 0, 1);
    let surfSyncedCount = 0;
    if (this._surfFoamMat) {
      this._surfFoamMat.uniforms.uSunInt.value = Math.max(0.32, this.sun.intensity * 0.92);
      this._surfFoamMat.uniforms.uSunColor.value.copy(this.sun.color);
      if (this._surfFoamMat.uniforms.uSurfTint) this._surfFoamMat.uniforms.uSurfTint.value.copy(this._surfTintCol);
      if (this._surfFoamMat.uniforms.uAlphaMul) this._surfFoamMat.uniforms.uAlphaMul.value = surfAlphaMul;
      if (this._surfFoamMat.uniforms.uDuskAmt) this._surfFoamMat.uniforms.uDuskAmt.value = surfDuskAmt;
      if (this._surfFoamMat.uniforms.uNightAmt) this._surfFoamMat.uniforms.uNightAmt.value = surfNightAmt;
      surfSyncedCount++;
    }
    if (this._boatRippleMat?.uniforms?.uSurfTint) {
      this._boatRippleMat.uniforms.uSurfTint.value.copy(this._surfTintCol);
      if (this._boatRippleMat.uniforms.uAlphaMul) this._boatRippleMat.uniforms.uAlphaMul.value = surfAlphaMul;
      if (this._boatRippleMat.uniforms.uDuskAmt) this._boatRippleMat.uniforms.uDuskAmt.value = surfDuskAmt;
      if (this._boatRippleMat.uniforms.uNightAmt) this._boatRippleMat.uniforms.uNightAmt.value = surfNightAmt;
      surfSyncedCount++;
    }
    if (this._pierFoamMat?.uniforms?.uSurfTint) {
      this._pierFoamMat.uniforms.uSurfTint.value.copy(this._surfTintCol);
      if (this._pierFoamMat.uniforms.uAlphaMul) this._pierFoamMat.uniforms.uAlphaMul.value = surfAlphaMul;
      if (this._pierFoamMat.uniforms.uDuskAmt) this._pierFoamMat.uniforms.uDuskAmt.value = surfDuskAmt;
      if (this._pierFoamMat.uniforms.uNightAmt) this._pierFoamMat.uniforms.uNightAmt.value = surfNightAmt;
      surfSyncedCount++;
    }
    if (this._seaStackFoamMat?.uniforms?.uSurfTint) {
      this._seaStackFoamMat.uniforms.uSurfTint.value.copy(this._surfTintCol);
      if (this._seaStackFoamMat.uniforms.uAlphaMul) this._seaStackFoamMat.uniforms.uAlphaMul.value = surfAlphaMul;
      if (this._seaStackFoamMat.uniforms.uDuskAmt) this._seaStackFoamMat.uniforms.uDuskAmt.value = surfDuskAmt;
      if (this._seaStackFoamMat.uniforms.uNightAmt) this._seaStackFoamMat.uniforms.uNightAmt.value = surfNightAmt;
      surfSyncedCount++;
    }
    if (!this._surfHarmony) this._surfHarmony = { phase: 'noon', duskAmt: 0, nightAmt: 0, surfTintHex: 0, surfAlphaMul: 1, boatRippleHex: null, pierFoamHex: null, seaStackFoamHex: null, seaStackAlphaMul: 1, syncedCount: 0 };
    this._surfHarmony.phase = surfNightAmt > 0.6 ? 'night' : (surfDuskAmt > 0.28 ? 'dusk' : 'noon');
    this._surfHarmony.duskAmt = +surfDuskAmt.toFixed(3);
    this._surfHarmony.nightAmt = +surfNightAmt.toFixed(3);
    this._surfHarmony.surfTintHex = this._surfTintCol.getHex();
    this._surfHarmony.surfAlphaMul = +surfAlphaMul.toFixed(3);
    this._surfHarmony.boatRippleHex = this._boatRippleMat?.uniforms?.uSurfTint?.value?.getHex() ?? null;
    this._surfHarmony.pierFoamHex = this._pierFoamMat?.uniforms?.uSurfTint?.value?.getHex() ?? null;
    this._surfHarmony.seaStackFoamHex = this._seaStackFoamMat?.uniforms?.uSurfTint?.value?.getHex() ?? null;
    this._surfHarmony.seaStackAlphaMul = +(this._seaStackFoamMat?.uniforms?.uAlphaMul?.value ?? surfAlphaMul).toFixed(3);
    this._surfHarmony.syncedCount = surfSyncedCount;
    // Wave 55：同步潮汐拍岸湿沙水光镜面光泽遥测（与 1.85 rad/s 涌浪同频呼吸，零顶点改动与 +0/+0 GPU）
    if (this._surfFoamMat && this._surfFoamMesh) {
      if (!this._wetSandSheenSync) this._wetSandSheenSync = { active: true, omega: 1.85, shoreEdges: 0, phase: 'noon', tintHex: 0xc7f0f5, sheenIntensity: 0.28 };
      const wetHex = surfNightAmt > 0.6 ? 0xadd6ff : (surfDuskAmt > 0.28 ? 0xffcc94 : 0xc7f0f5);
      const wetInt = surfNightAmt > 0.6 ? 0.24 : (surfDuskAmt > 0.28 ? 0.34 : 0.30);
      this._wetSandSheenSync.active = true;
      this._wetSandSheenSync.shoreEdges = this._surfFoamMesh.count || 0;
      this._wetSandSheenSync.phase = this._surfHarmony.phase;
      this._wetSandSheenSync.tintHex = wetHex;
      this._wetSandSheenSync.sheenIntensity = wetInt;
    }
    // Wave 27：昼夜天云与流云地影和谐调色（正午象牙暖白云+清冷日影 -> 黄昏琥珀蜜桃晚霞云+紫金柔影 -> 静夜银靛薄霭+地影洁净归零）
    const cloudOp = (a.cloud + (b.cloud - a.cloud) * k) * 0.56;
    cA.set(a.cloudC ?? 0xffffff); cB.set(b.cloudC ?? 0xffffff);
    const cloudCol = this._cTmp.copy(cA).lerp(cB, k);
    for (const c of this.clouds) {
      c.material.opacity = cloudOp;
      c.material.color.copy(cloudCol);
    }
    // Wave 5：同步天际线 3D 立体积云带的昼/暮/夜天光与生态调色（正午象牙暖白 -> 黄昏晚霞金红 -> 静夜冷月银靛，零过暗与零每帧分配）
    if (this._skyCloudsMeta?.mat) {
      const scMat = this._skyCloudsMeta.mat;
      const duskAmtC = clamp(t > 0.68 && t < 0.90 ? Math.sin(((t - 0.68) / 0.22) * Math.PI) : (t > 0.16 && t < 0.30 ? Math.sin(((t - 0.16) / 0.14) * Math.PI) * 0.65 : 0), 0, 1);
      const nightAmtC = clamp(starK, 0, 1);
      scMat.color.copy(cloudCol);
      if (isAshenBiome) {
        // 焦土火山云带微泛暖灰与暮色红霞，呼应熔岩地貌
        cA.setHex(duskAmtC > 0.2 ? 0xffa478 : (nightAmtC > 0.5 ? 0x625c7a : 0xe4d4c6));
        scMat.color.lerp(cA, 0.36);
      } else if (nightAmtC > 0.35) {
        // 静夜银靛月照云层保持柔和通透绝不死黑
        cA.setHex(0x6c84b0);
        scMat.color.lerp(cA, nightAmtC * 0.45);
      }
      scMat.opacity = clamp(0.86 - nightAmtC * 0.38 + duskAmtC * 0.08, 0.42, 0.92);
    }
    if (!this._cloudShadowColor) this._cloudShadowColor = new THREE.Color(0x1a345a);
    cA.set(a.shadowC ?? 0x1a345a); cB.set(b.shadowC ?? 0x1a345a);
    this._cloudShadowColor.copy(cA).lerp(cB, k);
    // 黄昏与夜间暖光灯火（带柔和烛火呼吸起伏 + 城堡庭院暖金夜灯），同时柔化草甸野花亮度防夜色泛白过曝
    const duskGlow = clamp(starK + (t > 0.72 && t < 0.88 ? Math.sin(((t - 0.72) / 0.16) * Math.PI) * 0.65 : 0), 0, 1);
    this._duskGlow = duskGlow;
    if (this._waterReflMat && this._waterReflMesh) {
      this._waterReflMat.uniforms.uDuskGlow.value = duskGlow;
      this._waterReflMesh.visible = duskGlow > 0.03;
    }
    // Wave 13/27/69：白昼/黄昏流云地影强度（正午 1.0 清朗、黄昏紫金柔化、焦土火山薄霭柔影防玄武岩暗部死黑、入夜严格归零零暗斑）
    const shMul = (a.shadowOpMul ?? 1) + ((b.shadowOpMul ?? 1) - (a.shadowOpMul ?? 1)) * k;
    const ashenShadowSoften = isAshenBiome ? ((t > 0.68 && t < 0.92) ? 0.35 : 0.72) : 1.0;
    this._sunShadowStrength = clamp(shMul * ashenShadowSoften * (starK > 0.85 ? 0 : 1), 0, 1);
    if (!this._cloudPalette) this._cloudPalette = { cloudOp: 0, cloudHex: 0, shadowHex: 0, shadowStrength: 0 };
    this._cloudPalette.cloudOp = +cloudOp.toFixed(3);
    this._cloudPalette.cloudHex = cloudCol.getHex();
    this._cloudPalette.shadowHex = this._cloudShadowColor.getHex();
    this._cloudPalette.shadowStrength = +this._sunShadowStrength.toFixed(3);
    if (this._cloudShadows) this._updateCloudShadows(0);
    // Wave 28：高海拔雪山日照金山（黄昏瑰金余晖）与静夜月霜微调（零显存增量，严守 e2e9 _veg 迷雾对齐）
    cA.set(a.snowC ?? 0xe2ecf6); cB.set(b.snowC ?? 0xe2ecf6);
    const snowCol = this._cTmp.copy(cA).lerp(cB, k);
    const snowEmI = (a.snowEmI ?? 0) + ((b.snowEmI ?? 0) - (a.snowEmI ?? 0)) * k;
    if (!this._alpineSnowEmCol) this._alpineSnowEmCol = new THREE.Color(0x000000);
    cA.set(a.snowEm ?? 0x000000); cB.set(b.snowEm ?? 0x000000);
    this._alpineSnowEmCol.copy(cA).lerp(cB, k);
    if (this._alpineSnowCapMat) {
      this._alpineSnowCapMat.color.copy(snowCol);
      this._alpineSnowCapMat.emissive.copy(this._alpineSnowEmCol);
      this._alpineSnowCapMat.emissiveIntensity = snowEmI;
    }
    if (!this._alpineFlurryTint) this._alpineFlurryTint = new THREE.Color(0xffffff);
    cA.set(a.flurryC ?? 0xffffff); cB.set(b.flurryC ?? 0xffffff);
    this._alpineFlurryTint.copy(cA).lerp(cB, k);
    if (this._alpineSnowPoints?.material?.uniforms?.uTint) {
      this._alpineSnowPoints.material.uniforms.uTint.value.copy(this._alpineFlurryTint);
    }
    if (!this._alpineHarmony) this._alpineHarmony = { snowHex: 0, snowEmissiveHex: 0, snowEmissiveI: 0, flurryTintHex: 0 };
    this._alpineHarmony.snowHex = snowCol.getHex();
    this._alpineHarmony.snowEmissiveHex = this._alpineSnowEmCol.getHex();
    this._alpineHarmony.snowEmissiveI = +snowEmI.toFixed(3);
    this._alpineHarmony.flurryTintHex = this._alpineFlurryTint.getHex();
    if (this.animated) this._syncLighthouseBeams();
    if (this._flowerMats) {
      const flDim = 1.0 - duskGlow * 0.45;
      for (const fm of this._flowerMats) fm.color.setRGB(flDim, flDim, flDim);
    }
    const baseLamp = 0.42 + duskGlow * 1.75;
    for (let i = 0; i < this.lampMats.length; i++) {
      const flick = duskGlow > 0.12 ? (Math.sin(this.time * 4.2 + i * 1.7) * 0.16 * duskGlow) : 0;
      this.lampMats[i].emissiveIntensity = baseLamp + flick;
    }
    // Wave 33/52：同步黄昏/夜间皇家驿道暖金路灯有机烛火摇曳光晕地贴与空气柔光环（白昼零过绘，午夜冷月衬托下暖灯池通透微提）
    const nightWarmK = clamp(starK, 0, 1);
    if (this._roadLampPoolMat && this._roadLampPoolMesh) {
      const showHalo = duskGlow > 0.04;
      this._roadLampPoolMesh.visible = showHalo && this._roadLampPoolMesh.userData._fogHasVisible !== false;
      if (this._roadLampHaloMesh) this._roadLampHaloMesh.visible = showHalo && this._roadLampHaloMesh.userData._fogHasVisible !== false;
      if (this._roadLampPoolMat.uniforms?.uOpacity) {
        this._roadLampPoolMat.uniforms.uOpacity.value = showHalo ? clamp(duskGlow * (0.48 + nightWarmK * 0.14), 0, 0.66) : 0;
      } else {
        this._roadLampPoolMat.opacity = showHalo ? clamp(duskGlow * (0.44 + nightWarmK * 0.12), 0, 0.60) : 0;
      }
      if (this._roadLampHaloMat?.uniforms?.uOpacity) {
        const flick = 0.92 + Math.sin(this.time * 5.2) * 0.05 + Math.sin(this.time * 9.7) * 0.03;
        this._roadLampHaloMat.uniforms.uOpacity.value = showHalo ? clamp(duskGlow * (0.86 + nightWarmK * 0.08) * flick, 0, 0.96) : 0;
      }
    }
    // Wave 21/33/52：同步岔口指路灯标黄昏/夜间有机烛火摇曳暖琥珀光晕（白昼静默隐匿，入暮与午夜暖灯池明朗呼吸）
    if (this._signpostHaloMat && this._signpostHaloMesh) {
      const showSpHalo = duskGlow > 0.04;
      this._signpostHaloMesh.visible = showSpHalo && this._signpostHaloMesh.userData._fogHasVisible !== false;
      if (this._signpostHaloMat.uniforms?.uOpacity) {
        this._signpostHaloMat.uniforms.uOpacity.value = showSpHalo ? clamp(duskGlow * (0.52 + nightWarmK * 0.14), 0, 0.68) : 0;
      } else {
        const spFlick = 0.93 + Math.sin(this.time * 5.8 + 1.1) * 0.05 + Math.sin(this.time * 10.3) * 0.02;
        this._signpostHaloMat.opacity = showSpHalo ? clamp(duskGlow * (0.48 + nightWarmK * 0.12) * spFlick, 0, 0.62) : 0;
      }
    }
    // Wave 69：同步皇家驿道/城堡与石桥引道雕石里程灯碑黄昏/午夜暖琥珀灯晕（正午严守隐藏零过绘，入暮与深夜柔和摇曳，100% _veg +0/+0 GPU）
    if (this._milestoneHaloMat?.uniforms?.uOpacity && this._milestoneHaloMesh) {
      const showMsH = duskGlow > 0.04;
      const msOp = showMsH ? clamp(duskGlow * (0.60 + nightWarmK * 0.24), 0, 0.88) : 0;
      this._milestoneHaloMesh.visible = showMsH && this._milestoneHaloMesh.userData._fogHasVisible !== false;
      this._milestoneHaloMat.uniforms.uOpacity.value = msOp;
      if (this._approachMilestones) {
        this._approachMilestones.haloActive = showMsH;
        this._approachMilestones.haloOpacity = +msOp.toFixed(3);
        this._approachMilestones.phase = nightWarmK > 0.6 ? 'night' : (showMsH ? 'dusk' : 'noon');
      }
    }
    // Wave 22/49：同步港湾航道浮标黄昏/夜航暖琥珀光晕基态（60 FPS 逐标呼吸与航灯辉度由 update() 细化驱动，白昼零过绘）
    if (this._buoyHaloMat && this._buoyInst && this._harborBuoys && this._harborBuoys.length) {
      const showBuoyHalo = duskGlow > 0.04;
      this._buoyHaloMat.opacity = showBuoyHalo ? clamp(duskGlow * (0.50 + nightWarmK * 0.12), 0, 0.72) : 0;
      this._buoyInst.halo.visible = showBuoyHalo;
    }
    // Wave 38/52：同步港湾木码头渔灯黄昏/夜间逐盏异步有机烛火摇曳暖琥珀光晕（正午严守隐藏零过绘，午夜冷月与港灯冷暖对比鲜明）
    if (this._pierHaloMat?.uniforms?.uOpacity && this._pierHaloMesh) {
      const showPierHalo = duskGlow > 0.04;
      this._pierHaloMesh.visible = showPierHalo && this._pierHaloMesh.userData._fogHasVisible !== false;
      this._pierHaloMat.uniforms.uOpacity.value = showPierHalo ? clamp(duskGlow * (0.72 + nightWarmK * 0.14), 0, 0.88) : 0;
    }
    // Wave 57：同步城堡/要塞/港湾/石桥广场黄昏与午夜暖金炉火漫射地光池（正午严守隐藏零过绘，入暮与深夜如阿尔卑斯绘本小镇温馨透亮，100% _veg +0/+0 GPU）
    if (this._plazaHearthMat?.uniforms?.uOpacity && this._plazaHearthMesh) {
      const showPlaza = duskGlow > 0.04;
      const pOp = showPlaza ? clamp(duskGlow * (0.44 + nightWarmK * 0.14), 0, 0.62) : 0;
      this._plazaHearthMesh.visible = showPlaza && this._plazaHearthMesh.userData._fogHasVisible !== false;
      this._plazaHearthMat.uniforms.uOpacity.value = pOp;
      if (!this._plazaHearthSync) this._plazaHearthSync = { count: 0, active: false, opacity: 0, phase: 'noon' };
      this._plazaHearthSync.count = this._plazaHearthMesh.count || 0;
      this._plazaHearthSync.active = showPlaza;
      this._plazaHearthSync.opacity = +pOp.toFixed(3);
      this._plazaHearthSync.phase = nightWarmK > 0.6 ? 'night' : (showPlaza ? 'dusk' : 'noon');
    }
    // Wave 58：同步临海石拱桥护栏灯柱黄昏/午夜暖琥珀微光（正午严守隐藏零过绘，入暮与午夜柔和摇曳，与广场炉火地光池无缝呼应，100% _veg +0/+0 GPU）
    if (this._bridgeLanternMat?.uniforms?.uOpacity && this._bridgeLanternMesh) {
      const showBrL = duskGlow > 0.04;
      const brOp = showBrL ? clamp(duskGlow * (0.64 + nightWarmK * 0.28), 0, 0.94) : 0;
      this._bridgeLanternMesh.visible = showBrL;
      this._bridgeLanternMat.uniforms.uOpacity.value = brOp;
      if (!this._bridgeLanternSync) this._bridgeLanternSync = { count: 0, active: false, opacity: 0, phase: 'noon' };
      this._bridgeLanternSync.count = this._bridgeLanternMesh.count || 0;
      this._bridgeLanternSync.active = showBrL;
      this._bridgeLanternSync.opacity = +brOp.toFixed(3);
      this._bridgeLanternSync.phase = nightWarmK > 0.6 ? 'night' : (showBrL ? 'dusk' : 'noon');
    }
    // Wave 58：同步雪原/高寒雪岭全天候晶钻闪光（正午晴雪冰白晶钻 -> 黄昏玫瑰金霞辉 -> 午夜银月寒晶，火山焦土剧本严格静默，100% _veg +0/+0 GPU）
    if (this._snowGlintMat?.uniforms && this._snowGlintMesh) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      const glintI = clamp(0.74 - duskW * 0.24 - nightW * 0.10, 0.42, 0.78);
      // 零分配插值三态雪晶色温
      const cR = 0.93 * (1 - duskW) + 1.00 * duskW;
      const cG = 0.97 * (1 - duskW) + 0.87 * duskW;
      const cB = 1.00 * (1 - duskW) + 0.78 * duskW;
      this._snowGlintMat.uniforms.uTint.value.setRGB(
        cR * (1 - nightW) + 0.78 * nightW,
        cG * (1 - nightW) + 0.90 * nightW,
        cB * (1 - nightW) + 1.00 * nightW
      );
      this._snowGlintMat.uniforms.uIntensity.value = glintI;
      if (this._snowGlintSync) {
        this._snowGlintSync.active = true;
        this._snowGlintSync.intensity = +glintI.toFixed(3);
        this._snowGlintSync.mode = nightW > 0.55 ? 'moonlit' : (duskW > 0.28 ? 'alpenglow' : 'sunlit');
      }
    }
    // Wave 59：同步林间草甸萤火虫黄昏/午夜氛围微光（正午严格隐匿零过绘，黄昏暖蜜金 -> 午夜萤黄翠金柔曳，火山焦土剧本严格静默，100% _veg +0/+0 GPU）
    if (this._forestFireflyMat?.uniforms?.uOpacity && this._forestFireflyMesh) {
      const showFf = duskGlow > 0.04;
      const ffOp = showFf ? clamp(duskGlow * (0.60 + nightWarmK * 0.28), 0, 0.90) : 0;
      this._forestFireflyMesh.visible = showFf;
      this._forestFireflyMat.uniforms.uOpacity.value = ffOp;
      this._forestFireflyMat.uniforms.uNightMix.value = nightWarmK;
      if (this._forestFireflySync) {
        this._forestFireflySync.active = showFf;
        this._forestFireflySync.opacity = +ffOp.toFixed(3);
        this._forestFireflySync.phase = nightWarmK > 0.6 ? 'night' : (showFf ? 'dusk' : 'noon');
      }
    }
    // Wave 61：同步海岸星辰灯塔离岸海面扫射金光水影（正午严守隐藏零过绘，黄昏暖琥珀 -> 午夜璀璨金辉随灯塔 0.78 rad/s 旋转呼吸，100% _veg +0/+0 GPU）
    if (this._lighthouseWaterMat?.uniforms?.uOpacity && this._lighthouseWaterMesh) {
      const showLhW = duskGlow > 0.04;
      const lhOp = showLhW ? clamp(duskGlow * (0.58 + nightWarmK * 0.30), 0, 0.90) : 0;
      this._lighthouseWaterMesh.visible = showLhW;
      this._lighthouseWaterMat.uniforms.uOpacity.value = lhOp;
      this._lighthouseWaterMat.uniforms.uNightMix.value = nightWarmK;
      if (this._lighthouseWaterSync) {
        this._lighthouseWaterSync.active = showLhW;
        this._lighthouseWaterSync.opacity = +lhOp.toFixed(3);
        this._lighthouseWaterSync.phase = nightWarmK > 0.6 ? 'night' : (showLhW ? 'dusk' : 'noon');
        this._lighthouseWaterSync.sweepAngle = +((this.time * 0.78) % (Math.PI * 2)).toFixed(3);
      }
    }
    // Wave 70：同步 4 剧本确定性生态微尘/余烬/海雾光粒（正午晴金花粉/海雾 -> 黄昏暖辉 -> 午夜萤火/火山缓升余烬，零过曝且严守 _veg 零显存泄漏）
    if (this._biomeMotesMat?.uniforms && this._biomeMotesMesh) {
      const mDusk = clamp(duskGlow * (1.0 - starK * 0.82), 0, 1);
      const mNight = clamp(starK, 0, 1);
      const modeVal = this._biomeMotesSync?.mode ?? 0;
      const mOp = modeVal === 1
        ? clamp(0.46 + mDusk * 0.16 + mNight * 0.14, 0.38, 0.72) // ashen 火山余烬：全天候柔和缓升且零过曝
        : (modeVal === 2
          ? clamp(0.42 + mDusk * 0.12 - mNight * 0.06, 0.30, 0.56) // twin_crowns 银金海雾/日光微粒
          : clamp(0.40 + mDusk * 0.14 + mNight * 0.16, 0.34, 0.66)); // classic/skirmish 晴金花粉 -> 午夜流萤
      this._biomeMotesMesh.visible = true;
      this._biomeMotesMat.uniforms.uOpacity.value = mOp;
      this._biomeMotesMat.uniforms.uDuskAmt.value = mDusk;
      this._biomeMotesMat.uniforms.uNightAmt.value = mNight;
      if (this._biomeMotesSync) {
        this._biomeMotesSync.active = true;
        this._biomeMotesSync.opacity = +mOp.toFixed(3);
        this._biomeMotesSync.phase = mNight > 0.6 ? 'night' : (mDusk > 0.25 ? 'dusk' : 'noon');
      }
    }
    // Wave 31：同步远海天际轻帆船 V 形白沫尾迹昼夜色温与黄昏/夜航船艉暖琥珀灯晕（白昼尾灯柔隐，入暮与静夜远海微光熠熠）
    if (this._caravelWakeMat?.uniforms) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      this._caravelWakeMat.uniforms.uDusk.value = duskW;
      this._caravelWakeMat.uniforms.uNight.value = nightW;
    }
    if (this._caravelHaloMat && this._horizonCaravels && this._horizonCaravels.length) {
      const showCaravelHalo = duskGlow > 0.04;
      const cvFlick = 0.92 + Math.sin(this.time * 4.1 + 1.3) * 0.05 + Math.sin(this.time * 7.9) * 0.03;
      this._caravelHaloMat.opacity = showCaravelHalo ? clamp(duskGlow * 0.66 * cvFlick, 0, 0.74) : 0;
      const glintOp = showCaravelHalo ? clamp(duskGlow * 0.78 * cvFlick, 0, 0.84) : 0;
      if (this._caravelGlintMat?.uniforms?.uOpacity) {
        this._caravelGlintMat.uniforms.uOpacity.value = glintOp;
      }
      for (let hi = 0; hi < this._horizonCaravels.length; hi++) {
        if (this._horizonCaravels[hi].sternHalo) {
          this._horizonCaravels[hi].sternHalo.visible = showCaravelHalo;
        }
        if (this._horizonCaravels[hi].sternGlint) {
          this._horizonCaravels[hi].sternGlint.visible = showCaravelHalo;
        }
      }
      if (this._caravelInst?.glintInst) {
        this._caravelInst.glintInst.visible = showCaravelHalo;
      }
      if (!this._caravelGlintSync) this._caravelGlintSync = { count: 0, active: false, opacity: 0, duskGlow: 0 };
      this._caravelGlintSync.count = this._horizonCaravels.length;
      this._caravelGlintSync.active = showCaravelHalo;
      this._caravelGlintSync.opacity = +glintOp.toFixed(3);
      this._caravelGlintSync.duskGlow = +duskGlow.toFixed(3);
    }
    // Wave 35：同步五大疆域交界碑顶晶石黄昏/夜航省色柔光晕（白昼隐藏零过绘，入暮与静夜按行省主色微辉脉动）
    if (this._waystoneHaloMat?.uniforms?.uOpacity && this._waystoneHaloMesh) {
      const showWsHalo = duskGlow > 0.04;
      this._waystoneHaloMesh.visible = showWsHalo;
      this._waystoneHaloMat.uniforms.uOpacity.value = showWsHalo ? clamp(duskGlow * 0.76, 0, 0.84) : 0;
    }
    // Wave 36：同步浅海湾水光焦散昼夜色温（正午碧青日光碎金 -> 黄昏暖琥珀夕照 -> 静夜清澈银蓝月华）
    if (this._coveCausticMat?.uniforms?.uCausticCol) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      cA.setHex(0x7ff2e2);
      cB.setHex(0xffb866);
      const cCol = this._cTmp.copy(cA).lerp(cB, duskW);
      cA.setHex(0x8ecaff);
      cCol.lerp(cA, nightW);
      this._coveCausticMat.uniforms.uCausticCol.value.copy(cCol);
      const cAlpha = 0.44 - duskW * 0.02 - nightW * 0.10;
      this._coveCausticMat.uniforms.uAlpha.value = cAlpha;
      this._coveCausticMat.uniforms.uDusk.value = duskW;
      this._coveCausticMat.uniforms.uNight.value = nightW;
      if (!this._coveCausticHarmony) this._coveCausticHarmony = { hex: 0, alpha: 0, dusk: 0, night: 0 };
      this._coveCausticHarmony.hex = cCol.getHex();
      this._coveCausticHarmony.alpha = +cAlpha.toFixed(3);
      this._coveCausticHarmony.dusk = +duskW.toFixed(2);
      this._coveCausticHarmony.night = +nightW.toFixed(2);
    }
    // Wave 43：同步浅海湾黄金时刻水光星芒闪烁昼夜色温（正午碧白水星 -> 黄昏暖琥珀金辉 -> 静夜清澈银月星芒，100% _veg 零显存分配）
    if (this._coveGlintMat?.uniforms) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      this._coveGlintMat.uniforms.uDusk.value = duskW;
      this._coveGlintMat.uniforms.uNight.value = nightW;
    }
    // Wave 47：烟囱炊烟昼夜平滑色温和谐（正午清朗象牙白 0xf4f6fa -> 黄昏暖琥珀蜜桃暮光 0xffc99e -> 静夜清冽月光银蓝 0x9eb8df，+0/+0 GPU）
    if (this._smokePoints?.material?.uniforms?.uTint) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      cA.setHex(0xf4f6fa);
      cB.setHex(0xffc99e);
      const smCol = this._cTmp.copy(cA).lerp(cB, duskW);
      cA.setHex(0x9eb8df);
      smCol.lerp(cA, nightW);
      this._smokePoints.material.uniforms.uTint.value.copy(smCol);
      if (this._smokeHarmony) {
        this._smokeHarmony.hex = smCol.getHex();
        this._smokeHarmony.dusk = +duskW.toFixed(2);
        this._smokeHarmony.night = +nightW.toFixed(2);
      }
    }
    this._nightStarK = clamp(starK, 0, 1);
    // Wave 37：同步远海天际 4 座海蚀柱低空沿岸海雾轻纱昼夜色温（正午象牙淡青 -> 黄昏瑰琥珀暖霞 -> 静夜清冽冷银，零显存/对象分配）
    if (this._seaStackMistMat) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      cA.setHex(0xe6f9ff);
      cB.setHex(0xffbfa0);
      const mCol = this._cTmp.copy(cA).lerp(cB, duskW);
      cA.setHex(0xaec6df);
      mCol.lerp(cA, nightW);
      this._seaStackMistMat.color.copy(mCol);
      const mOp = 0.28 + duskW * 0.06 - nightW * 0.04;
      this._seaStackMistMat.opacity = mOp;
      if (!this._seaStackMistHarmony) this._seaStackMistHarmony = { hex: 0, opacity: 0, dusk: 0, night: 0 };
      this._seaStackMistHarmony.hex = mCol.getHex();
      this._seaStackMistHarmony.opacity = +mOp.toFixed(3);
      this._seaStackMistHarmony.dusk = +duskW.toFixed(2);
      this._seaStackMistHarmony.night = +nightW.toFixed(2);
    }
    // Wave 51：外海海蚀柱与临海石桥浪花飞沫微粒昼夜和谐（正午明朗象牙海沫 -> 黄昏暖琥珀霞雾 -> 静夜清澈月银薄雾，+0/+0 GPU）
    if (this._seaStackSprayMat || this._bridgeSprayMat) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      cA.setHex(0xf4fcff);
      cB.setHex(0xffcfa2);
      const spCol = this._cTmp.copy(cA).lerp(cB, duskW);
      cA.setHex(0xb8d4f2);
      spCol.lerp(cA, nightW);
      const spOp = clamp(0.46 - duskW * 0.05 - nightW * 0.20, 0.18, 0.52);
      if (this._seaStackSprayMat) {
        this._seaStackSprayMat.color.copy(spCol);
        this._seaStackSprayMat.opacity = spOp;
      }
      if (this._bridgeSprayMat?.uniforms) {
        this._bridgeSprayMat.uniforms.uTint.value.copy(spCol);
        this._bridgeSprayMat.uniforms.uOpacity.value = clamp(spOp * 1.08, 0.18, 0.58);
      }
      if (!this._coastalSpraySync) this._coastalSpraySync = { seaStackMotes: 0, bridgeSprayCount: 0, phase: 'noon', tintHex: 0xf4fcff, opacity: 0.46 };
      this._coastalSpraySync.seaStackMotes = (this._horizonSeaStacks?.length || 0) * 3;
      this._coastalSpraySync.bridgeSprayCount = this._bridgeSprayCount || 0;
      this._coastalSpraySync.phase = nightW > 0.6 ? 'night' : (duskW > 0.25 ? 'dusk' : 'noon');
      this._coastalSpraySync.tintHex = spCol.getHex();
      this._coastalSpraySync.opacity = +spOp.toFixed(3);
    }
    // Wave 60/66：远海天际礁岛黄昏/午夜逆光剪影轮廓与海平面水影反光和谐同步（正午清透日照零自发光，黄昏柔暮霞轮廓 -> 午夜银靛月辉轮廓 + 水面柔影，+0/+0 GPU）
    if (this._seaStackRimMats || this._seaStackReflMat) {
      const duskW = clamp(duskGlow * (1.0 - starK * 0.85), 0, 1);
      const nightW = clamp(starK, 0, 1);
      const rimI = clamp(duskW * 0.14 + nightW * 0.19, 0, 0.22);
      const rCol = this._cTmp.setHex(0xff9658).lerp(cB.setHex(0x6ea0e8), nightW);
      if (Array.isArray(this._seaStackRimMats)) {
        for (let mi = 0; mi < this._seaStackRimMats.length; mi++) {
          const m = this._seaStackRimMats[mi];
          if (!m) continue;
          m.emissive.copy(rCol);
          m.emissiveIntensity = mi === 2 ? rimI * 0.72 : rimI;
        }
      }
      const reflOn = duskGlow > 0.04;
      const reflOp = reflOn ? clamp(duskW * 0.36 + nightW * 0.44, 0, 0.48) : 0;
      if (this._seaStackReflMat?.uniforms) {
        this._seaStackReflMat.uniforms.uColor.value.copy(rCol);
        this._seaStackReflMat.uniforms.uOpacity.value = reflOp;
      }
      if (this._seaStackInst?.reflInst) {
        this._seaStackInst.reflInst.visible = reflOn;
      } else if (Array.isArray(this._horizonSeaStacks)) {
        for (let si = 0; si < this._horizonSeaStacks.length; si++) {
          const st = this._horizonSeaStacks[si];
          if (st?.refl) st.refl.visible = reflOn;
        }
      }
      if (!this._horizonSilhouetteSync) {
        this._horizonSilhouetteSync = { stacks: 0, phase: 'noon', rimHex: 0, rimIntensity: 0, reflActive: false, reflOpacity: 0, oceanSunInt: 0, hemiInt: 0 };
      }
      this._horizonSilhouetteSync.stacks = this._horizonSeaStacks?.length || 0;
      this._horizonSilhouetteSync.phase = nightW > 0.55 ? 'night' : (duskW > 0.28 ? 'dusk' : 'noon');
      this._horizonSilhouetteSync.rimHex = rCol.getHex();
      this._horizonSilhouetteSync.rimIntensity = +rimI.toFixed(3);
      this._horizonSilhouetteSync.reflActive = reflOn;
      this._horizonSilhouetteSync.reflOpacity = +reflOp.toFixed(3);
      this._horizonSilhouetteSync.oceanSunInt = +(this.oceanMat?.uniforms?.uSunInt?.value ?? 0).toFixed(3);
      this._horizonSilhouetteSync.hemiInt = +(this.hemi?.intensity ?? 0).toFixed(3);
    }
    // Wave 10：荒野旅人营火暖琥珀地光与跃动火晕（白昼微暖，黄昏与静夜熠熠生辉）
    if (this._campfirePoolMat) {
      const cFlick = 0.90 + Math.sin(this.time * 7.8) * 0.06 + Math.sin(this.time * 13.4) * 0.04;
      this._campfirePoolMat.opacity = clamp((0.14 + duskGlow * 0.44) * cFlick, 0.08, 0.62);
      if (this._campfireHaloMat?.uniforms?.uOpacity) {
        this._campfireHaloMat.uniforms.uOpacity.value = clamp((0.28 + duskGlow * 0.62) * cFlick, 0.20, 0.94);
      }
    }
    if (this.castleNightLight) {
      // Wave 41/50/52：主城与全图副城/敌堡庄严慢呼吸炉火暖光（午夜银月冷暖对照微增暖金光池，严格迷雾门控，零对象分配）
      const slowWave = 0.5 + 0.36 * Math.sin(this.time * 0.62) + 0.14 * Math.sin(this.time * 1.18 + 0.8);
      this._castleHearthBreath = duskGlow > 0.04 ? +(duskGlow * slowWave).toFixed(3) : 0;
      if (duskGlow > 0.08) {
        this.castleNightLight.intensity = duskGlow * (2.65 + nightWarmK * 0.65 + slowWave * 0.68);
        cA.setHex(0xffb252); cB.setHex(0xffd888);
        this.castleNightLight.color.copy(cA).lerp(cB, slowWave);
      } else {
        this.castleNightLight.intensity = 0;
      }
    } else {
      this._castleHearthBreath = 0;
    }
    if (this._secondaryCastleLights && this._secondaryCastleLights.length) {
      for (let si = 0; si < this._secondaryCastleLights.length; si++) {
        const sc = this._secondaryCastleLights[si];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[sc.tx]?.[sc.ty]);
        if (expl && duskGlow > 0.08) {
          const sw = 0.5 + 0.36 * Math.sin(this.time * 0.62 + sc.tx * 0.4) + 0.14 * Math.sin(this.time * 1.18 + sc.ty * 0.5);
          sc.light.intensity = duskGlow * (1.95 + nightWarmK * 0.50 + sw * 0.58);
          cA.setHex(sc.isEnemy ? 0xf45d48 : 0xffa844);
          cB.setHex(sc.isEnemy ? 0xff8a65 : 0xffd27a);
          sc.light.color.copy(cA).lerp(cB, sw);
        } else {
          sc.light.intensity = 0;
        }
      }
    }
    // Wave 52/62：同步绘本级午夜月银与暖灯池对照遥测 + 全部魔法圣所/方尖碑/星界传送门/圣杯地光晕昼夜亮度梯度（正午清雅微芒 -> 黄昏/午夜瑰丽宝石辉光，原位复用零每帧分配）
    const warmPoolGlow = clamp(duskGlow * (1.0 + nightWarmK * 0.22), 0, 1.22);
    if (this._mineHearthMat?.uniforms?.uDuskGlow) this._mineHearthMat.uniforms.uDuskGlow.value = warmPoolGlow;
    if (this._shrineAuraMat?.uniforms?.uDuskGlow) {
      this._shrineAuraMat.uniforms.uDuskGlow.value = warmPoolGlow;
      if (this._shrineAuraMat.uniforms.uNightAmt) this._shrineAuraMat.uniforms.uNightAmt.value = nightWarmK;
    }
    if (this._obeliskMoteMat?.uniforms?.uDuskGlow) {
      this._obeliskMoteMat.uniforms.uDuskGlow.value = warmPoolGlow;
    }
    let grailActive = false;
    if (this.objects) {
      for (const o of this.objects.values()) {
        if (o.kind === 'landmark' && o.data?.landmark === 'grail_site' && o.mesh?.userData?.grailSacredMotes?.mat?.uniforms?.uDuskGlow) {
          o.mesh.userData.grailSacredMotes.mat.uniforms.uDuskGlow.value = warmPoolGlow;
          grailActive = true;
        }
      }
    }
    const sancBoost = clamp(0.82 + warmPoolGlow * 0.50, 0.80, 1.44);
    if (!this._sanctuaryAuraSync) {
      this._sanctuaryAuraSync = { shrineCount: 0, obeliskCount: 0, portalCount: 0, grailActive: false, phase: 'noon', todBoost: 0.82 };
    }
    this._sanctuaryAuraSync.shrineCount = this._shrineAuraCount || 0;
    this._sanctuaryAuraSync.obeliskCount = this._obeliskMoteIdx ? this._obeliskMoteIdx.size : 0;
    this._sanctuaryAuraSync.portalCount = this._portalAuraCount || 0;
    this._sanctuaryAuraSync.grailActive = grailActive;
    this._sanctuaryAuraSync.phase = nightWarmK > 0.6 ? 'night' : (duskGlow > 0.04 ? 'dusk' : 'noon');
    this._sanctuaryAuraSync.todBoost = +sancBoost.toFixed(3);
    // Wave 63：4 剧本 × 3 时段大气远雾景深与高山谷岚色温/透明度和谐微调（正午清透 -> 黄昏暖霞 -> 午夜月银/火山微烬，严守零每帧分配与城堡明朗不压暗）
    const mistBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isHighlandMist = mistBiome === 'highland';
    const mistPhase = nightWarmK > 0.6 ? 'night' : (duskGlow > 0.04 ? 'dusk' : 'noon');
    if (this.scene?.fog && this.scene.fog.isFog) {
      const baseNear = isAshenBiome ? 68 : (isHighlandMist ? 70 : 72);
      const baseFar  = isAshenBiome ? 176 : (isHighlandMist ? 180 : 184);
      const duskShiftN = duskGlow * 6.0;
      const nightShiftN = nightWarmK * 2.0;
      const duskShiftF = duskGlow * 10.0;
      this.scene.fog.near = +(baseNear - duskShiftN - nightShiftN).toFixed(2);
      this.scene.fog.far  = +(baseFar - duskShiftF + nightWarmK * 2.0).toFixed(2);
      // Wave 66：同步远海、拍岸白沫与外海岛影着色器的雾效景深，确保极限拉远 (maxDist=45) 4 方位环绕零海天接缝
      if (this.oceanMat?.uniforms?.uFogNear) {
        this.oceanMat.uniforms.uFogNear.value = this.scene.fog.near;
        this.oceanMat.uniforms.uFogFar.value  = this.scene.fog.far;
      }
      if (this._surfFoamMat?.uniforms?.uFogColor) {
        this._surfFoamMat.uniforms.uFogColor.value.copy(this.scene.fog.color);
        this._surfFoamMat.uniforms.uFogNear.value = this.scene.fog.near;
        this._surfFoamMat.uniforms.uFogFar.value  = this.scene.fog.far;
      }
      if (this._seaStackFoamMat?.uniforms?.uFogColor) {
        this._seaStackFoamMat.uniforms.uFogColor.value.copy(this.scene.fog.color);
        this._seaStackFoamMat.uniforms.uFogNear.value = this.scene.fog.near;
        this._seaStackFoamMat.uniforms.uFogFar.value  = this.scene.fog.far;
      }
      if (this._seaStackReflMat?.uniforms?.uFogColor) {
        this._seaStackReflMat.uniforms.uFogColor.value.copy(this.scene.fog.color);
        this._seaStackReflMat.uniforms.uFogNear.value = this.scene.fog.near;
        this._seaStackReflMat.uniforms.uFogFar.value  = this.scene.fog.far;
      }
    }
    if (!this._zoomHorizonIntegrity) {
      this._zoomHorizonIntegrity = {
        oceanHalfExtent: MW * TILE * 3.25,
        skyRadius: 235,
        oceanSealsSky: true,
        outerArchipelagoCount: 0,
        totalHorizonStacks: 0,
        cloudMinY: 48,
        oceanFogSynced: true,
        surfCloseUpPolished: true,
        mistNearFade: true,
      };
    }
    this._zoomHorizonIntegrity.totalHorizonStacks = this._horizonSeaStacks?.length || 0;
    this._zoomHorizonIntegrity.outerArchipelagoCount = this._outerArchipelagoCount || 0;
    this._zoomHorizonIntegrity.oceanFogSynced = !!(this.oceanMat?.uniforms?.uFogNear && this.scene?.fog?.isFog && Math.abs(this.oceanMat.uniforms.uFogNear.value - this.scene.fog.near) < 0.05);
    const duskOnlyK = clamp(duskGlow * (1.0 - nightWarmK * 0.92), 0, 1);
    const noonMistHex  = isAshenBiome ? 0xe8d5c2 : (isHighlandMist ? 0xf2f8ff : 0xf8fbff);
    const duskMistHex  = isAshenBiome ? 0xffae78 : 0xffcfa0;
    const nightMistHex = isAshenBiome ? 0xc89a86 : 0xaec8f2;
    this._cA.setHex(noonMistHex);
    this._cB.setHex(duskMistHex);
    this._cA.lerp(this._cB, duskOnlyK);
    this._cB.setHex(nightMistHex);
    this._cA.lerp(this._cB, nightWarmK);
    if (this._mountainMistPoints?.material?.uniforms?.uTint) {
      this._mountainMistPoints.material.uniforms.uTint.value.copy(this._cA);
    }
    const mistAlphaScale = clamp(1.0 + duskOnlyK * 0.14 - nightWarmK * 0.14, 0.80, 1.18);
    this._valleyMistAlphaScale = mistAlphaScale;
    if (!this._valleyMistSync) {
      this._valleyMistSync = { biome: mistBiome, phase: 'noon', fogNear: 72, fogFar: 184, mistTintHex: noonMistHex, mistAlphaScale: 1.0, mistActiveCount: 0 };
    }
    this._valleyMistSync.biome = mistBiome;
    this._valleyMistSync.phase = mistPhase;
    this._valleyMistSync.fogNear = +(this.scene?.fog?.near ?? 70);
    this._valleyMistSync.fogFar  = +(this.scene?.fog?.far ?? 180);
    this._valleyMistSync.mistTintHex = this._cA.getHex();
    this._valleyMistSync.mistAlphaScale = +mistAlphaScale.toFixed(3);
    // Wave 64：战争迷雾云边随正午/黄昏/午夜轻柔色调和谐（不修改 canvas 任何像素 alpha，严守 depthTest=true / waterMax=0 / landMin>=245）
    this._cA.setHex(0xffffff);
    this._cB.setHex(0xf6dec8);
    this._cA.lerp(this._cB, duskOnlyK);
    this._cB.setHex(0xb8ceff);
    this._cA.lerp(this._cB, nightWarmK);
    if (this.fogMesh?.material?.color) {
      this.fogMesh.material.color.copy(this._cA);
    }
    if (!this._fogRimSync) {
      this._fogRimSync = { frontierTiles: 0, phase: 'noon', tintHex: 0xffffff, depthTest: true };
    }
    this._fogRimSync.frontierTiles = this._fogFrontierCount || 0;
    this._fogRimSync.phase = mistPhase;
    this._fogRimSync.tintHex = this._cA.getHex();
    this._fogRimSync.depthTest = !!(this.fogMesh?.material?.depthTest);
    if (!this._nightStorybookSync) {
      this._nightStorybookSync = { active: false, nightK: 0, moonKeyI: 0, moonKeyHex: 0, moonRimI: 0, moonRimHex: 0, castleLightI: 0, roadPoolOp: 0, pierHaloOp: 0, mineWarmGlow: 0, shrineWarmGlow: 0 };
    }
    this._nightStorybookSync.active = nightWarmK > 0.6;
    this._nightStorybookSync.nightK = +nightWarmK.toFixed(3);
    this._nightStorybookSync.moonKeyI = +this.sun.intensity.toFixed(3);
    this._nightStorybookSync.moonKeyHex = this.sun.color.getHex();
    this._nightStorybookSync.moonRimI = +(this.rimLight?.intensity || 0).toFixed(3);
    this._nightStorybookSync.moonRimHex = this.rimLight?.color?.getHex?.() || 0;
    this._nightStorybookSync.castleLightI = +(this.castleNightLight?.intensity || 0).toFixed(3);
    this._nightStorybookSync.roadPoolOp = +(this._roadLampPoolMat?.uniforms?.uOpacity?.value ?? this._roadLampPoolMat?.opacity ?? 0).toFixed(3);
    this._nightStorybookSync.pierHaloOp = +(this._pierHaloMat?.uniforms?.uOpacity?.value ?? 0).toFixed(3);
    this._nightStorybookSync.mineWarmGlow = +warmPoolGlow.toFixed(3);
    this._nightStorybookSync.shrineWarmGlow = +warmPoolGlow.toFixed(3);
    if (force && this.objects) {
      const showHearth = duskGlow > 0.04;
      for (const o of this.objects.values()) {
        if ((o.kind === 'castle' || o.kind === 'enemyCastle') && o.mesh?.userData?.hearthHalo) {
          const hh = o.mesh.userData.hearthHalo;
          hh.visible = showHearth;
          if (showHearth) {
            const slowB = 0.5 + 0.36 * Math.sin(this.time * 0.62 + o.x * 0.4) + 0.14 * Math.sin(this.time * 1.18 + o.y * 0.5);
            hh.scale.setScalar(3.05 + slowB * 0.34);
            hh.material.opacity = clamp(duskGlow * (0.26 + slowB * 0.22), 0, 0.52);
          }
        }
      }
    }
    if (this.bossLairLight && this.bossPos) {
      if (this._bossKeyX !== this.bossPos.x || this._bossKeyY !== this.bossPos.y) {
        this._bossKeyX = this.bossPos.x;
        this._bossKeyY = this.bossPos.y;
        this._bossKey = key(this.bossPos.x, this.bossPos.y);
      }
      const bossAlive = !!this.objects.get(this._bossKey)?.data?.boss;
      const bossSeen = this.fogFree || !!(this.explored && this.explored[this.bossPos.x]?.[this.bossPos.y]);
      this.bossLairLight.intensity = (bossAlive && bossSeen)
        ? (1.55 + duskGlow * 1.35 + Math.sin(this.time * 3.1) * 0.44)
        : 0;
    }
  }

  // ---------- 存档序列化 ----------
  loadTerrain(saved) {
    const ch = { w: 'water', g: 'grass', f: 'forest', m: 'mountain' };
    this.type = [];
    for (let x = 0; x < MW; x++) {
      this.type[x] = [];
      for (let y = 0; y < MH; y++) this.type[x][y] = ch[saved.types[y][x]] || 'grass';
    }
    this.startPos = saved.startPos ? { x: saved.startPos.x, y: saved.startPos.y } : { x: 4, y: MH - 6 };
    this.castlePos = saved.castlePos ? { x: saved.castlePos.x, y: saved.castlePos.y } : null;
    this.bossPos = saved.bossPos ? { x: saved.bossPos.x, y: saved.bossPos.y } : null;
    this.pathTiles = new Set(saved.paths || []);
    this._pendingExplored = saved.explored ? saved.explored.slice() : null; // buildFog 会读取
    this._pendingBookmarks = saved.bookmarks ? saved.bookmarks.slice() : null; // build() 中恢复
  }
  serialize() {
    const ch = { water: 'w', grass: 'g', forest: 'f', mountain: 'm' };
    const types = [];
    for (let y = 0; y < MH; y++) {
      let row = '';
      for (let x = 0; x < MW; x++) row += ch[this.type[x][y]];
      types.push(row);
    }
    const mainH = (this.playerHeroes && this.playerHeroes[0]) || this.hero;
    const serializeHero = (h, defId) => ({
      id: h.id ?? defId,
      name: h.name ?? null,
      x: h.x,
      y: h.y,
      movePoints: h.movePoints,
      moveMax: h.moveMax,
      sleeping: !!h.sleeping,
      queuedGoal: h.queuedGoal ? clonePlainData(h.queuedGoal) : null,
    });
    return {
      scenario: this.scenario,
      mapSeed: this.mapSeed || null,
      types,
      paths: [...this.pathTiles],
      objects: [...this.objects.values()].map(o => ({ kind: o.kind, x: o.x, y: o.y, data: clonePlainData(o.data || {}) })),
      hero: serializeHero(mainH, 'hero_0'),
      extraHeroes: (this.playerHeroes || []).slice(1).map((h, idx) => serializeHero(h, `hero_${idx + 1}`)),
      activeHeroIdx: this.activeHeroIdx || 0,
      startPos: this.startPos ? { x: this.startPos.x, y: this.startPos.y } : null,
      castlePos: this.castlePos ? { x: this.castlePos.x, y: this.castlePos.y } : null,
      bossPos: this.bossPos ? { x: this.bossPos.x, y: this.bossPos.y } : null,
      grailPos: this.grailPos ? { x: this.grailPos.x, y: this.grailPos.y } : null,
      explored: this.explored ? this.explored.map(col => col.map(v => v ? 1 : 0).join('')) : null,
      bookmarks: [...this.bookmarks],
    };
  }

  genTerrainTypes() {
    let baseSeed;
    if (this.mapSeed != null && String(this.mapSeed).trim() !== '') {
      const s = String(this.mapSeed).trim();
      const num = Number(s);
      if (Number.isFinite(num) && num !== 0) baseSeed = Math.abs(Math.floor(num)) % 99991 + 1;
      else {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        baseSeed = (Math.abs(h) % 99991) + 1;
      }
    } else {
      baseSeed = randInt(1, 999);
      this.mapSeed = `ISLE-${baseSeed}`;
    }
    const n1 = makeNoise(baseSeed), n2 = makeNoise(baseSeed + 137);
    const nC = makeNoise(baseSeed + 271); // 大陆遮罩噪声
    this.type = [];
    const cx = MW / 2 - 0.5, cy = MH / 2 - 0.5;
    const maxR = Math.min(MW, MH) / 2 - 1.5;
    const BORDER = 2; // 外圈强制海水，保证四周环海
    for (let x = 0; x < MW; x++) {
      this.type[x] = [];
      for (let y = 0; y < MH; y++) {
        let t = 'grass';
        // 地图最外圈强制为海
        if (x < BORDER || y < BORDER || x >= MW - BORDER || y >= MH - BORDER) {
          t = 'water';
        } else {
          // 异形大陆：椭圆距离 + 多频噪声撕出港湾/半岛
          const dx = (x - cx) / maxR, dy = (y - cy) / maxR;
          const dist = Math.sqrt(dx * dx * 0.92 + dy * dy * 1.08); // 略扁
          const nA = fbm(nC, x * 0.08, y * 0.08, 4);
          const nB = fbm(nC, x * 0.15 + 40, y * 0.15 + 40, 3);
          const edge = dist + (nA - 0.5) * 0.38 + (nB - 0.5) * 0.18;
          if (edge > 0.78) t = 'water';
          else {
            const h = fbm(n1, x * 0.09, y * 0.09, 4);
            const f = fbm(n2, x * 0.12 + 50, y * 0.12 + 50, 3);
            if (h > 0.62 && edge < 0.55) t = 'mountain';
            else if (f > 0.55) t = 'forest';
            else t = 'grass';
          }
        }
        this.type[x][y] = t;
      }
    }
    // 出生点 / 城堡 / Boss 区域圆形平滑清空（避免海岸出现方角）
    const clear = (cx, cy, r) => {
      const r2 = r * r + 1.1;
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++)
        if (this.inBounds(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= r2) this.type[x][y] = 'grass';
    };
    this.startPos = { x: 4, y: MH - 6 };
    this.castlePos = { x: 8, y: MH - 6 };
    this.bossPos = { x: MW - 6, y: 5 };
    this.enemyCastlePos = { x: Math.floor(MW / 2), y: 4 };
    clear(this.startPos.x, this.startPos.y, 2);
    clear(this.castlePos.x, this.castlePos.y, 2);
    clear(this.bossPos.x, this.bossPos.y, 2);
    clear(this.enemyCastlePos.x, this.enemyCastlePos.y, 2);
    // 随机漫步开辟主路，保证连通（独立阶段确定性 PRNG，与外部缓存调用 100% 隔离）
    this._reseedPhase('terrain');
    this.carvePath(this.startPos.x, this.startPos.y, this.bossPos.x, this.bossPos.y);
    this.carvePath(this.startPos.x, this.startPos.y, this.castlePos.x, this.castlePos.y);
    this.carvePath(this.castlePos.x, this.castlePos.y, this.enemyCastlePos.x, this.enemyCastlePos.y);
  }

  carvePath(x0, y0, x1, y1) {
    let x = x0, y = y0, guard = 0;
    while ((x !== x1 || y !== y1) && guard++ < 2000) {
      if (this.inBounds(x, y)) { this.type[x][y] = 'grass'; this.pathTiles.add(key(x, y)); }
      if (this._pRand() < 0.5) {
        const sx = x + this._pRandInt(-1, 1), sy = y + this._pRandInt(-1, 1);
        if (this.inBounds(sx, sy)) this.type[sx][sy] = 'grass';
      }
      const dx = Math.sign(x1 - x), dy = Math.sign(y1 - y);
      if (x !== x1 && (this._pRand() < 0.6 || y === y1)) x += dx;
      else if (y !== y1) y += dy;
      x = clamp(x, 1, MW - 2); y = clamp(y, 1, MH - 2);
    }
  }

  baseHeight(t, x, y) {
    const j = makeNoise(7)(x * 0.5, y * 0.5);
    switch (t) {
      case 'water': return -1.5;
      case 'forest': return 0.35 + j * 0.2;
      case 'mountain': return 2.1 + j * 1.1;
      default: return 0.08 + j * 0.18;
    }
  }

  // 双线性采样 this.vh（41×41），供高细分地形与战争迷雾网格精确共享高度
  sampleVh(fx, fz) {
    const x0 = clamp(Math.floor(fx), 0, MW), z0 = clamp(Math.floor(fz), 0, MH);
    const x1 = Math.min(MW, x0 + 1), z1 = Math.min(MH, z0 + 1);
    const tx = clamp(fx - x0, 0, 1), tz = clamp(fz - z0, 0, 1);
    const v00 = this.vh[x0][z0], v10 = this.vh[x1][z0];
    const v01 = this.vh[x0][z1], v11 = this.vh[x1][z1];
    return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz;
  }

  buildTerrainMesh() {
    // 顶点高度 = 相邻地块均值（平滑，严格维持 41×41 与 40×40 tileH 不变以保证 fogMesh 100% 对齐）
    const vh = [];
    for (let gx = 0; gx <= MW; gx++) {
      vh[gx] = [];
      for (let gz = 0; gz <= MH; gz++) {
        let sum = 0, n = 0;
        for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
          const tx = gx + dx, tz = gz + dz;
          if (this.inBounds(tx, tz)) { sum += this.baseHeight(this.type[tx][tz], tx, tz); n++; }
        }
        vh[gx][gz] = n ? sum / n : 0;
      }
    }
    this.vh = vh;
    // 地块高度 = 四角均值
    this.tileH = [];
    for (let x = 0; x < MW; x++) {
      this.tileH[x] = [];
      for (let y = 0; y < MH; y++)
        this.tileH[x][y] = (vh[x][y] + vh[x + 1][y] + vh[x][y + 1] + vh[x + 1][y + 1]) / 4;
    }

    // 2× 高细分绘本风地形网格（双线性插值 this.vh + 湿润岸沙 + 石砌驿道镶边 + 皑雪山脊）
    const geo = new THREE.PlaneGeometry(MW * TILE, MH * TILE, MW * 2, MH * 2);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const isSkirmish = this.scenario === 'skirmish';
    const cGrass      = new THREE.Color(biome === 'ashen' ? 0x887f5a : biome === 'highland' ? 0x5c945c : isSkirmish ? 0x65ba4a : 0x5eb849);
    const cGrass2     = new THREE.Color(biome === 'ashen' ? 0x71684c : biome === 'highland' ? 0x44754b : isSkirmish ? 0x4a953b : 0x45923a);
    const cMeadowSun  = new THREE.Color(biome === 'ashen' ? 0x958962 : biome === 'highland' ? 0x82b278 : isSkirmish ? 0x90cf56 : 0x76c756);
    const cWetSand    = new THREE.Color(biome === 'ashen' ? 0x625243 : 0x8c7148);
    const cSand       = new THREE.Color(biome === 'ashen' ? 0x9e8b70 : biome === 'highland' ? 0xd2c499 : 0xdec88d);
    const cPebble     = new THREE.Color(biome === 'ashen' ? 0x786a5a : biome === 'highland' ? 0xadb8c2 : 0xbfa983);
    const cRock       = new THREE.Color(biome === 'ashen' ? 0x625a60 : biome === 'highland' ? 0x748092 : 0x7a838f);
    const cFrostRock  = new THREE.Color(biome === 'ashen' ? 0x7c6562 : biome === 'highland' ? 0xc4d4e6 : 0xb9c7d8);
    const cSnow       = new THREE.Color(biome === 'ashen' ? 0x9c7266 : 0xf8fbff);
    const cDeep       = new THREE.Color(biome === 'ashen' ? 0x5f5b44 : biome === 'highland' ? 0x2f5e48 : 0x376a32);
    const cRoadCore   = new THREE.Color(biome === 'ashen' ? 0x927c66 : 0xc9b07e);
    const cRoadBorder = new THREE.Color(biome === 'ashen' ? 0x695645 : 0x8c724b);
    const cFoam       = new THREE.Color(0xeaf5f0);
    const cScorch     = new THREE.Color(0x4c3a38);
    const cEmber      = new THREE.Color(0x8c3520);
    const tmp = new THREE.Color();
    const paintNoise = makeNoise(37);
    const bx = this.bossPos ? this.bossPos.x : MW - 6;
    const by = this.bossPos ? this.bossPos.y : 5;

    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), pz = pos.getZ(i);
      const fx = clamp(px / TILE + MW / 2, 0, MW);
      const fz = clamp(pz / TILE + MH / 2, 0, MH);
      const h = this.sampleVh(fx, fz);
      pos.setY(i, h);

      const pn = fbm(paintNoise, fx * 0.24, fz * 0.24, 3);
      const pnHi = paintNoise(fx * 0.9 + 11.3, fz * 0.9 + 5.7);

      // 1) 海岸湿沙渐变 -> 暖金沙滩 -> 绘本明暗草甸 -> 幽深密林 -> 峻岩 -> 皑雪山脊
      if (h < -0.78) {
        tmp.copy(cWetSand).multiplyScalar(0.84);
      } else if (h < -0.44) {
        // 近水湿润暗沙带（贴近海面 y=-0.52 处最湿润，并点缀轻盈浪沫过渡）
        const kWet = clamp((h + 0.78) / 0.34, 0, 1);
        tmp.copy(cWetSand).lerp(cSand, kWet * 0.38);
        if (h > -0.62 && h < -0.46) {
          const surf = 1 - Math.abs(h + 0.54) / 0.08;
          tmp.lerp(cFoam, clamp(surf, 0, 1) * 0.34);
        }
      } else if (h < -0.14) {
        // 干沙滩平滑过渡到海岸草坡
        const kBeach = clamp((h + 0.44) / 0.30, 0, 1);
        tmp.copy(cWetSand).lerp(cSand, clamp(kBeach * 1.4, 0, 1));
        if (kBeach > 0.48) tmp.lerp(cGrass, (kBeach - 0.48) / 0.52);
      } else if (h < 0.48) {
        tmp.copy(cGrass2).lerp(cGrass, clamp(pn * 1.25, 0, 1));
        if (pn > 0.56) tmp.lerp(cMeadowSun, (pn - 0.56) * 0.95);
      } else if (h < 1.15) {
        const kF = clamp((h - 0.48) / 0.67, 0, 1);
        tmp.copy(cGrass2).lerp(cDeep, 0.45 + kF * 0.45);
        if (kF > 0.72) tmp.lerp(cRock, (kF - 0.72) / 0.28 * 0.45);
      } else if (h < (biome === 'highland' ? 1.66 : 1.85)) {
        const limR = biome === 'highland' ? 1.66 : 1.85;
        const kR = clamp((h - 1.15) / (limR - 1.15), 0, 1);
        tmp.copy(cRock).lerp(cFrostRock, kR * (biome === 'highland' ? 0.50 : 0.32) + pnHi * 0.14);
      } else if (h < (biome === 'highland' ? 2.02 : 2.28)) {
        // 积雪微覆的高寒山脊带（双王高地剧本雪线略低，呈现凛冽雪域山脊层次）
        const loS = biome === 'highland' ? 1.66 : 1.85;
        const hiS = biome === 'highland' ? 2.02 : 2.28;
        const kDust = clamp((h - loS) / (hiS - loS) + (pn - 0.48) * 0.28, 0, 1);
        tmp.copy(cFrostRock).lerp(cSnow, kDust);
      } else {
        // 明亮皑雪山峰（高脊微提亮，迎光更通透）
        const hiS = biome === 'highland' ? 2.02 : 2.28;
        const kPeak = clamp((h - hiS) / 0.85, 0, 1);
        tmp.copy(cSnow).lerp(cFoam, (1 - kPeak) * 0.12);
        tmp.offsetHSL(0, 0, kPeak * 0.04);
      }

      // 1b) 临海陆地柔和沙滩与鹅卵石岸缘过渡（基于相邻水格精准距离，消除生硬海岸绿边）
      if (h > -0.45 && h < 0.72) {
        const cx = clamp(Math.floor(fx), 0, MW - 1);
        const cz = clamp(Math.floor(fz), 0, MH - 1);
        let dWater = 9.0;
        for (let wx = Math.max(0, cx - 1); wx <= Math.min(MW - 1, cx + 1); wx++) {
          for (let wz = Math.max(0, cz - 1); wz <= Math.min(MH - 1, cz + 1); wz++) {
            if (this.type[wx][wz] === 'water') {
              const d = Math.hypot(fx - (wx + 0.5), fz - (wz + 0.5));
              if (d < dWater) dWater = d;
            }
          }
        }
        if (dWater < 1.48) {
          const shoreK = Math.pow(clamp(1 - (dWater - 0.52) / 0.96, 0, 1), 1.45) * clamp((0.72 - h) / 0.72, 0, 1);
          const sandTone = pnHi > 0.62 ? cPebble : cSand;
          tmp.lerp(sandTone, shoreK * 0.68);
          if (dWater < 0.80) {
            const wetK = clamp(1 - (dWater - 0.45) / 0.35, 0, 1);
            tmp.lerp(cWetSand, wetK * 0.42);
          }
        }
      }

      // 2) 石砌皇家驿道（2× 细分下中心为明朗暖金石板，两侧自动勾勒深色路缘石镶边）
      const sx = Math.round(fx * 2), sz = Math.round(fz * 2);
      const halfX = (sx & 1) === 1, halfZ = (sz & 1) === 1;
      let roadBlend = 0, roadBorderBlend = 0, roadDip = 0;
      if (halfX && halfZ) {
        // 地块中心顶点
        const tx = (sx - 1) >> 1, tz = (sz - 1) >> 1;
        if (this.pathTiles.has(key(tx, tz))) { roadBlend = 0.84; roadDip = 0.05; }
      } else if (halfX && !halfZ) {
        // 水平边中点（上下两格）
        const tx = (sx - 1) >> 1, tz = sz >> 1;
        const c = (this.pathTiles.has(key(tx, tz - 1)) ? 1 : 0) + (this.pathTiles.has(key(tx, tz)) ? 1 : 0);
        if (c === 2) { roadBlend = 0.78; roadDip = 0.045; }
        else if (c === 1) { roadBorderBlend = 0.64; roadDip = 0.02; }
      } else if (!halfX && halfZ) {
        // 垂直边中点（左右两格）
        const tx = sx >> 1, tz = (sz - 1) >> 1;
        const c = (this.pathTiles.has(key(tx - 1, tz)) ? 1 : 0) + (this.pathTiles.has(key(tx, tz)) ? 1 : 0);
        if (c === 2) { roadBlend = 0.78; roadDip = 0.045; }
        else if (c === 1) { roadBorderBlend = 0.64; roadDip = 0.02; }
      } else {
        // 格角顶点（周围四格）
        const tx = sx >> 1, tz = sz >> 1;
        let c = 0;
        if (this.pathTiles.has(key(tx - 1, tz - 1))) c++;
        if (this.pathTiles.has(key(tx, tz - 1))) c++;
        if (this.pathTiles.has(key(tx - 1, tz))) c++;
        if (this.pathTiles.has(key(tx, tz))) c++;
        if (c >= 3) { roadBlend = 0.74; roadDip = 0.04; }
        else if (c === 2) { roadBorderBlend = 0.56; roadDip = 0.02; }
        else if (c === 1) { roadBorderBlend = 0.30; }
      }
      if (roadBlend > 0) {
        tmp.lerp(cRoadCore, roadBlend);
        // 细微石砖明暗跳色，增添手工石子路质感
        tmp.offsetHSL(0, 0, (pnHi - 0.5) * 0.055);
        if (h > 0.1) pos.setY(i, h - roadDip);
      } else if (roadBorderBlend > 0) {
        tmp.lerp(cRoadBorder, roadBorderBlend);
        if (h > 0.1 && roadDip > 0) pos.setY(i, h - roadDip);
      }

      // 3) 东北黑龙巢穴周边的焦土火山地貌 + 北方敌堡暗影侵蚀地貌
      if (h > -0.45) {
        const dBoss = Math.hypot(fx - (bx + 0.5), fz - (by + 0.5));
        if (dBoss < 5.2) {
          const k = Math.pow(1 - dBoss / 5.2, 1.35);
          tmp.lerp(dBoss < 2.3 && pnHi > 0.62 ? cEmber : cScorch, k * 0.85);
        }
        if (this.enemyCastlePos) {
          const dEC = Math.hypot(fx - (this.enemyCastlePos.x + 0.5), fz - (this.enemyCastlePos.y + 0.5));
          if (dEC < 4.8) tmp.lerp(cScorch, Math.pow(1 - dEC / 4.8, 1.5) * 0.52);
        }
      }
      tmp.offsetHSL(0, 0, (pnHi - 0.5) * 0.026);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: makeDetailTexture(48),
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.28,
    });
    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
  }

  buildWater() {
    // 风格化奇幻海洋 Shader：延展至 260 (> 天空穹顶半径 235 与远雾 184)，360° 任意方位旋转镜头彻底零地平线缝隙 (+0/+0 GPU)
    const ws = MW * TILE * 6.5, hs = MH * TILE * 6.5;
    const geo = new THREE.PlaneGeometry(ws, hs, 24, 24);
    geo.rotateX(-Math.PI / 2);
    if (this.shoreTex) { this.shoreTex.dispose(); this.shoreTex = null; }
    this.shoreTex = bakeShoreDistanceTexture(this.type, MW, MH);
    this.oceanMat = makeOceanMaterial(this.shoreTex, MW * TILE, MH * TILE);
    // 按剧本生态定制浅滩碧绿 → 近海蔚蓝 → 深海藏青水色梯度，提升波光与水深层次感
    const scBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    if (scBiome === 'ashen') {
      this.oceanMat.uniforms.uShallowCol.value.setHex(0x6ea0a8);
      this.oceanMat.uniforms.uMidCol.value.setHex(0x4e7a98);
      this.oceanMat.uniforms.uDeepCol.value.setHex(0x385a7a);
    } else if (scBiome === 'highland') {
      this.oceanMat.uniforms.uShallowCol.value.setHex(0x56c2d6);
      this.oceanMat.uniforms.uMidCol.value.setHex(0x1c629c);
      this.oceanMat.uniforms.uDeepCol.value.setHex(0x0d2a52);
    } else {
      this.oceanMat.uniforms.uShallowCol.value.setHex(0x46c4c8);
      this.oceanMat.uniforms.uMidCol.value.setHex(0x1b6ea8);
      this.oceanMat.uniforms.uDeepCol.value.setHex(0x0c2e56);
    }
    this.waterTex = this.shoreTex;
    this.water = new THREE.Mesh(geo, this.oceanMat);
    this.water.position.y = -0.52;
    this.water.receiveShadow = false;
    this.scene.add(this.water);
  }

  // 云朵 / 草簇 / 野花
  buildAtmosphere() {
    const baseCloud = makeCloudSprite();
    const sharedCloudMat = baseCloud.material;
    for (let i = 0; i < 10; i++) {
      const cloud = i === 0 ? baseCloud : new THREE.Sprite(sharedCloudMat);
      const sc = rand(9, 17);
      cloud.scale.set(sc, sc * 0.46, 1);
      // Wave 66：抬升云层至 y=48..58（严格高于 maxDistance=45 极限拉远镜头最高高度 y≈43），杜绝极限远景云朵近裁穿帮 (+0/+0 GPU)
      cloud.position.set(i === 0 ? (this.startPos ? this.tileWorld(this.startPos.x, this.startPos.y).x : 0) : rand(-70, 70), rand(48, 58), i === 0 ? (this.startPos ? this.tileWorld(this.startPos.x, this.startPos.y).z : 0) : rand(-70, 70));
      cloud.userData.speed = rand(0.4, 1.0);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
    // Wave 13：4 团大尺度极柔冷调晴空流云地影（复用共享 makeSoftParticleTexture -> +0 贴图；逐顶点贴合地形且严守低于迷雾层 +0.048 < +0.12 与 renderOrder=2 < 999，入夜平滑归零）
    this._cloudShadows = [];
    const softShadowTex = makeSoftParticleTexture();
    const startW = this.startPos ? this.tileWorld(this.startPos.x, this.startPos.y) : { x: 0, z: 0 };
    const shadowPresets = [
      { x: startW.x + 5.5, z: startW.z + 2.0, sx: 22.5, sz: 16.0, vx: 1.05, vz: 0.28, baseOp: 0.132 },
      { x: -16.0, z: -12.0, sx: 24.0, sz: 17.0, vx: 0.88, vz: 0.22, baseOp: 0.125 },
    ];
    for (let si = 0; si < shadowPresets.length; si++) {
      const sp = shadowPresets[si];
      const csGeo = new THREE.PlaneGeometry(sp.sx, sp.sz, 6, 6);
      csGeo.rotateX(-Math.PI / 2);
      const posAttr = csGeo.attributes.position;
      const localXZ = new Float32Array(posAttr.count * 2);
      for (let vi = 0; vi < posAttr.count; vi++) {
        localXZ[vi * 2] = posAttr.getX(vi);
        localXZ[vi * 2 + 1] = posAttr.getZ(vi);
      }
      const csMat = new THREE.MeshBasicMaterial({
        map: softShadowTex,
        color: 0x1a345a,
        transparent: true,
        opacity: 0,
        depthTest: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const csMesh = new THREE.Mesh(csGeo, csMat);
      csMesh.renderOrder = 2; // 严格低于 fogMesh (999)，确保未探索迷雾绝对覆盖
      csMesh.frustumCulled = false;
      csMesh.visible = false;
      this.scene.add(csMesh);
      this._cloudShadows.push({
        mesh: csMesh,
        mat: csMat,
        localXZ,
        x: sp.x,
        z: sp.z,
        sx: sp.sx,
        sz: sp.sz,
        vx: sp.vx,
        vz: sp.vz,
        baseOp: sp.baseOp,
        phase: si * 1.65,
        fogFade: 0,
      });
    }
    // 6 叶弯曲拱形草甸草簇（彻底取代绿色小圆锥；火山焦土切换焦褐枯草，高地切换青灰石楠）
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    const grassSpots = [];
    const flowerSpots = [];
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (this.type[x][y] === 'grass') {
        if (Math.random() < 0.42) grassSpots.push([x, y]);
        if (Math.random() < 0.08) flowerSpots.push([x, y]);
      }
    }
    const dummy = new THREE.Object3D();
    const tuftBaseHex = isAshen ? 0xa4927a : isHighland ? 0x8cc894 : 0x9ae27c;
    const tuftMat = this._applyFoliageWindSway(new THREE.MeshLambertMaterial({ color: tuftBaseHex, side: THREE.DoubleSide }), 0.028, 0.35);
    const tuft = new THREE.InstancedMesh(
      makeMeadowGrassTuftGeo(),
      tuftMat, grassSpots.length * 2);
    let i = 0;
    const tuftColor = new THREE.Color();
    const tuftTileOf = new Int32Array(grassSpots.length * 2 * 2);   // 每格 2 株
    for (const [x, y] of grassSpots) {
      const w = this.tileWorld(x, y);
      for (let k = 0; k < 2; k++) {
        dummy.position.set(w.x + rand(-0.8, 0.8), w.y + 0.08, w.z + rand(-0.8, 0.8));
        dummy.scale.setScalar(rand(0.65, 1.15));
        dummy.rotation.set(rand(-0.15, 0.15), rand(0, Math.PI * 2), rand(-0.15, 0.15));
        dummy.updateMatrix();
        tuft.setMatrixAt(i, dummy.matrix);
        const rH = Math.random(), rL = Math.random();
        if (isAshen) tuftColor.setHSL(0.075 + rH * 0.045, 0.22, 0.36 + rL * 0.12);
        else if (isHighland) tuftColor.setHSL(0.30 + rH * 0.06, 0.34, 0.40 + rL * 0.14);
        else tuftColor.setHSL(0.28 + rH * 0.06, 0.48, 0.42 + rL * 0.14);
        tuft.setColorAt(i, tuftColor);
        tuftTileOf[i * 2] = x; tuftTileOf[i * 2 + 1] = y;
        i++;
      }
    }
    tuft.instanceColor.needsUpdate = true;
    this.scene.add(tuft);
    // 注册进迷雾隐藏机制——否则未探索黑区上会露出草簇
    this._veg = this._veg || [];
    this._veg.push({ meshes: [tuft], tileOf: tuftTileOf, base: [tuft.instanceMatrix.array.slice()] });
    // 3 枝五瓣星花簇（柔和暖奶油与淡彩，取代单球砾石，焦土改用熔岩琥珀旱花避免粉花违和）
    const flowerMat = this._applyFoliageWindSway(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.16, side: THREE.DoubleSide }), 0.032, 0.85);
    const flower = new THREE.InstancedMesh(
      makeWildflowerClusterGeo(),
      flowerMat, flowerSpots.length);
    this._flowerMats = this._flowerMats || [];
    this._flowerMats.push(flowerMat);
    const fColor = new THREE.Color();
    const isSkirmish = this.scenario === 'skirmish';
    const palette = isAshen
      ? [0xd68c5c, 0xc8a46e, 0xb8765e, 0xd8a87c, 0xc29874]
      : isHighland
        ? [0xd4dae4, 0xd8cc8c, 0xb6a8d4, 0xc6d4e0, 0xd8d6c8]
        : isSkirmish
          ? [0xe2be66, 0xd8966e, 0xdcc886, 0xc890b4, 0xded4b4]
          : [0xd8c8ce, 0xd8be74, 0xb394cf, 0xd4968c, 0xd6d0bc];
    flowerSpots.forEach(([x, y], idx) => {
      const w = this.tileWorld(x, y);
      dummy.position.set(w.x + rand(-0.8, 0.8), w.y + 0.12, w.z + rand(-0.8, 0.8));
      dummy.scale.setScalar(rand(0.8, 1.3));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      flower.setMatrixAt(idx, dummy.matrix);
      flower.setColorAt(idx, fColor.set(choice(palette)));
    });
    flower.instanceColor.needsUpdate = true;
    this.scene.add(flower);
    const flowerTileOf = new Int32Array(flowerSpots.length * 2);
    flowerSpots.forEach(([x, y], idx) => { flowerTileOf[idx * 2] = x; flowerTileOf[idx * 2 + 1] = y; });
    this._veg = this._veg || [];
    this._veg.push({ meshes: [flower], tileOf: flowerTileOf, base: [flower.instanceMatrix.array.slice()] });   // 白色小点在黑区上极显眼
    // Wave 34：日间阳光草甸蝴蝶生态池（10 槽零分配，全复用预热共享 _butterflyWingGeo，仅于黎明/白昼在已探索草地/林间翩跹，绝不入水、绝不透雾；入暮/夜晚优雅归巢隐匿交棒林间萤火虫）
    this.butterflies = [];
    this._butterflyPool = this.butterflies;
    if (!this._butterflyWingGeo) {
      this._butterflyWingGeo = new THREE.PlaneGeometry(0.18, 0.135);
      this._butterflyWingGeo.userData.shared = true;
    }
    const bColors = [0xfff3b0, 0xffd76b, 0xffc8dd, 0xbde0fe, 0xd8b4fe];
    const isMeadowTile = (tx, ty) => {
      if (!this.inBounds(tx, ty)) return false;
      if (this.type[tx][ty] !== 'grass' && this.type[tx][ty] !== 'forest') return false;
      if (this.castlePos && Math.hypot(tx - this.castlePos.x, ty - this.castlePos.y) < 2.2) return false;
      if (this.enemyCastlePos && Math.hypot(tx - this.enemyCastlePos.x, ty - this.enemyCastlePos.y) < 2.2) return false;
      if (this.bossPos && Math.hypot(tx - this.bossPos.x, ty - this.bossPos.y) < 2.0) return false;
      return true;
    };
    const isSafeMeadowOrbit = (cxW, czW, r) => {
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const tx = Math.floor((cxW + Math.cos(a) * r) / TILE + MW / 2);
        const ty = Math.floor((czW + Math.sin(a) * r) / TILE + MH / 2);
        if (!isMeadowTile(tx, ty)) return false;
      }
      return true;
    };
    const meadowSpots = [];
    // 优先在玩家初始王室河谷开阔花草甸（距主城 3..7 格，严避城堡塔楼）精选 3 处，确保开局白昼即见蝶舞生机
    if (this.castlePos) {
      for (let rStep = 3; rStep <= 7 && meadowSpots.length < 3; rStep++) {
        for (let dx = -rStep; dx <= rStep && meadowSpots.length < 3; dx++) {
          for (let dy = -rStep; dy <= rStep && meadowSpots.length < 3; dy++) {
            if (Math.abs(dx) !== rStep && Math.abs(dy) !== rStep) continue;
            const tx = this.castlePos.x + dx, ty = this.castlePos.y + dy;
            if (!isMeadowTile(tx, ty)) continue;
            const w = this.tileWorld(tx, ty);
            const r = 1.15 + (meadowSpots.length % 2) * 0.25;
            if (!isSafeMeadowOrbit(w.x, w.z, r)) continue;
            if (meadowSpots.some(s => Math.hypot(s.cx - w.x, s.cz - w.z) < 2.8)) continue;
            meadowSpots.push({ tx, ty, cx: w.x, cz: w.z, baseY: w.y, r });
          }
        }
      }
    }
    // 其余 7 处分布于全岛内陆草甸与林间空地（严格校验圆周全落草地/林地 -> waterButterflyLeak=0）
    for (let tries = 0; tries < 240 && meadowSpots.length < 10; tries++) {
      const tx = randInt(3, MW - 4), ty = randInt(3, MH - 4);
      if (!isMeadowTile(tx, ty)) continue;
      const w = this.tileWorld(tx, ty);
      const r = rand(1.05, 1.65);
      if (!isSafeMeadowOrbit(w.x, w.z, r)) continue;
      if (meadowSpots.some(s => Math.hypot(s.cx - w.x, s.cz - w.z) < 3.6)) continue;
      meadowSpots.push({ tx, ty, cx: w.x, cz: w.z, baseY: w.y, r });
    }
    while (meadowSpots.length < 10 && meadowSpots.length > 0) {
      const base = meadowSpots[meadowSpots.length % meadowSpots.length];
      meadowSpots.push({ ...base, r: Math.max(0.85, base.r * 0.85) });
    }
    const bCount = meadowSpots.length;
    if (bCount > 0) {
      const bfMat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        emissive: 0x333022,
        emissiveIntensity: 0.22,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94,
        depthWrite: false,
      });
      const bfInst = new THREE.InstancedMesh(this._butterflyWingGeo, bfMat, bCount * 2);
      bfInst.frustumCulled = false;
      bfInst.castShadow = bfInst.receiveShadow = false;
      const bc = new THREE.Color();
      for (let i = 0; i < bCount; i++) {
        const sp = meadowSpots[i];
        bc.setHex(bColors[i % bColors.length]);
        bfInst.setColorAt(i * 2, bc);
        bfInst.setColorAt(i * 2 + 1, bc);
        bfInst.setMatrixAt(i * 2, _ZERO_MAT);
        bfInst.setMatrixAt(i * 2 + 1, _ZERO_MAT);
        this.butterflies.push({
          visible: false,
          position: new THREE.Vector3(sp.cx, sp.baseY + 1.1, sp.cz),
          userData: {
            idx: i,
            tx: sp.tx, ty: sp.ty,
            cx: sp.cx, cz: sp.cz,
            r: sp.r,
            ph: rand(0, Math.PI * 2),
            sp: rand(0.42, 0.72),
            h: sp.baseY + rand(0.85, 1.65),
          },
        });
      }
      bfInst.instanceColor.needsUpdate = true;
      bfInst.instanceMatrix.needsUpdate = true;
      this.scene.add(bfInst);
      this._butterflyInst = bfInst;
      this._butterflyMat = bfMat;
    } else {
      this._butterflyInst = null;
      this._butterflyMat = null;
    }
    // 盘旋高空的 6 只风格化雄鹰（单批次 2 个 InstancedMesh 渲染 6 身 + 12 翼：18 -> 2 Meshes，保留 this.hawks === this.birds 数组契约！）
    this.birds = [];
    this.hawks = this.birds;
    const isAshenWorld = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome === 'ashen';
    if (!this._hawkBodyGeo) {
      this._hawkBodyGeo = makeHawkBodyGeo();
      this._hawkBodyGeo.userData.shared = true;
    }
    if (!this._hawkWingGeo) {
      this._hawkWingGeo = makeHawkWingGeo();
      this._hawkWingGeo.userData.shared = true;
    }
    this._hawkBodyMat = new THREE.MeshStandardMaterial({
      color: isAshenWorld ? 0x5c4f64 : 0x7c5738,
      emissive: isAshenWorld ? 0x281e2c : 0x261a0e,
      emissiveIntensity: 0.28,
      roughness: 0.80, metalness: 0.04, envMapIntensity: 0.42, side: THREE.DoubleSide,
    });
    this._hawkWingMat = new THREE.MeshStandardMaterial({
      color: isAshenWorld ? 0x74647e : 0x9b7048,
      emissive: isAshenWorld ? 0x2e2334 : 0x2d1f10,
      emissiveIntensity: 0.26,
      roughness: 0.76, metalness: 0.04, envMapIntensity: 0.44, side: THREE.DoubleSide,
    });
    const hawkAnchors = [];
    if (this.castlePos) {
      const cw = this.tileWorld(this.castlePos.x, this.castlePos.y);
      hawkAnchors.push({ cx: cw.x, cz: cw.z, r: rand(5.2, 7.6), h: rand(8.0, 10.2) });
      hawkAnchors.push({ cx: cw.x + rand(-2.5, 2.5), cz: cw.z + rand(-2.5, 2.5), r: rand(7.0, 9.8), h: rand(9.2, 11.2) });
    }
    const forestCenters = [];
    for (let x = 4; x < MW - 4; x += 2) for (let y = 4; y < MH - 4; y += 2) {
      if (this.type[x][y] === 'forest') forestCenters.push([x, y]);
    }
    while (hawkAnchors.length < 6) {
      if (forestCenters.length) {
        const idx = Math.floor(Math.random() * forestCenters.length);
        const [fx, fy] = forestCenters.splice(idx, 1)[0];
        const fw = this.tileWorld(fx, fy);
        hawkAnchors.push({ cx: fw.x, cz: fw.z, r: rand(5.8, 10.8), h: rand(7.5, 11.4) });
      } else {
        hawkAnchors.push({ cx: rand(-18, 18), cz: rand(-18, 18), r: rand(6.5, 11.0), h: rand(7.8, 11.2) });
      }
    }
    this._hawkBodyInst = new THREE.InstancedMesh(this._hawkBodyGeo, this._hawkBodyMat, 6);
    this._hawkWingInst = new THREE.InstancedMesh(this._hawkWingGeo, this._hawkWingMat, 12);
    this._hawkBodyInst.frustumCulled = this._hawkWingInst.frustumCulled = false;
    this._hawkBodyInst.castShadow = this._hawkWingInst.castShadow = false;
    for (let bi = 0; bi < 6; bi++) {
      const anc = hawkAnchors[bi];
      const sc = rand(0.92, 1.24);
      const dir = bi % 2 === 0 ? 1 : -1;
      this._hawkBodyInst.setMatrixAt(bi, _ZERO_MAT);
      this._hawkWingInst.setMatrixAt(bi * 2, _ZERO_MAT);
      this._hawkWingInst.setMatrixAt(bi * 2 + 1, _ZERO_MAT);
      this.birds.push({
        visible: false,
        position: new THREE.Vector3(anc.cx, anc.h, anc.cz),
        userData: {
          idx: bi,
          scale: sc,
          cx: anc.cx, cz: anc.cz,
          r: anc.r, h: anc.h,
          ph: rand(0, Math.PI * 2),
          sp: rand(0.18, 0.30),
          dir,
          flapFreq: rand(4.6, 5.8),
          glideOffset: rand(0, Math.PI * 2),
        },
      });
    }
    this._hawkBodyInst.instanceMatrix.needsUpdate = true;
    this._hawkWingInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this._hawkBodyInst, this._hawkWingInst);
    // 驿道暖光石灯柱 + 铁艺灯帽 + 黄昏/夜间地面暖光晕池 & 空气柔光环（全注册进 _veg 严格受战争迷雾遮蔽）
    const lanternSpots = [];
    let lStep = 0;
    for (const pk of this.pathTiles) {
      if (lStep++ % 5 !== 0) continue;
      const [lx, ly] = pk.split(',').map(Number);
      if (!this.inBounds(lx, ly) || this.type[lx][ly] !== 'grass') continue;
      if (this.castlePos && lx === this.castlePos.x && ly === this.castlePos.y) continue;
      if (this.enemyCastlePos && lx === this.enemyCastlePos.x && ly === this.enemyCastlePos.y) continue;
      if (this.bossPos && lx === this.bossPos.x && ly === this.bossPos.y) continue;
      lanternSpots.push([lx, ly]);
    }
    if (lanternSpots.length) {
      const nL = lanternSpots.length;
      const plinthTex = makeEnvAshlarTextures(isAshen ? 'obsidian' : 'castle');
      const roadLampBodyGeo = mergeStaticGeos([
        _tintGeo(makeRoadLampPlinthGeo(), isAshen ? 0x90888e : 0xd2ccc0),
        _tintGeo(makeRoadLampIronGeo(), 0x48444a),
      ]);
      const post = new THREE.InstancedMesh(
        roadLampBodyGeo,
        new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: plinthTex.map, bumpMap: plinthTex.bumpMap, bumpScale: 0.028, roughness: 0.72, metalness: 0.28, envMapIntensity: 0.42 }),
        nL
      );
      const lampMat = new THREE.MeshStandardMaterial({ color: 0xffe484, emissive: 0xffaa22, emissiveIntensity: 0.75, roughness: 0.3, metalness: 0.1, envMapIntensity: 0.4 });
      this.lampMats.push(lampMat);
      this._roadLampMat = lampMat;
      const lamp = new THREE.InstancedMesh(makeRoadLampGlassGeo(), lampMat, nL);
      // 1) Wave 33：地面暖琥珀有机烛火摇曳光晕池（逐盏独立相位 ±8.5% 呼吸亮度 + ±4.5% 暖晕微颤，零额外贴图，贴合路面 + _veg 迷雾零透漏）
      const poolGeo = new THREE.PlaneGeometry(2.85, 2.85);
      poolGeo.rotateX(-Math.PI / 2);
      const poolMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color(0xffb950) },
        },
        vertexShader: /* glsl */`
          uniform float uTime;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          varying float vWarmth;
          void main() {
            vUv = uv;
            #ifdef USE_INSTANCING
              float instScale = length(instanceMatrix[0].xyz);
              vAlive = step(0.001, instScale);
              vec3 worldC = instanceMatrix[3].xyz;
              float ph = fract(sin(dot(worldC.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
              float wave = sin(uTime * 4.3 + ph) * 0.55
                         + sin(uTime * 7.9 + ph * 1.73) * 0.30
                         + cos(uTime * 12.1 - ph * 2.17) * 0.15;
              vFlick = 1.0 + wave * 0.085;
              vWarmth = 0.5 + 0.5 * wave;
              float radScale = 1.0 + wave * 0.045;
              vec3 scaledPos = vec3(position.x * radScale, position.y, position.z * radScale);
              gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(scaledPos, 1.0);
            #else
              vAlive = 1.0;
              vFlick = 1.0;
              vWarmth = 0.5;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #endif
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          varying float vWarmth;
          void main() {
            if (vAlive < 0.5 || uOpacity <= 0.004) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r2 = dot(p, p);
            if (r2 >= 1.0) discard;
            float core = exp(-r2 * 4.2);
            float halo = exp(-r2 * 1.85) * 0.54;
            float rimFade = smoothstep(1.0, 0.22, r2);
            float alpha = clamp((core * 0.72 + halo) * rimFade * uOpacity * vFlick, 0.0, 0.62);
            if (alpha <= 0.006) discard;
            vec3 amber = uColor * vec3(1.00, 0.87, 0.70);
            vec3 gold  = uColor * vec3(1.06, 1.02, 0.86);
            vec3 col = mix(amber, gold, clamp(vWarmth * 0.72 + core * 0.35, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      poolMat.userData.perLanternFlicker = true;
      const lampPool = new THREE.InstancedMesh(poolGeo, poolMat, nL);
      lampPool.receiveShadow = false;
      lampPool.renderOrder = 4;
      lampPool.visible = false;
      this._roadLampPoolMat = poolMat;
      this._roadLampPoolMesh = lampPool;
      // 2) 镜头朝向灯笼暖金柔光空气晕（程序化径向光晕着色器，零贴图分配，_veg 归零矩阵时自动丢弃）
      const haloGeo = new THREE.PlaneGeometry(0.92, 0.92);
      const haloMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uOpacity: { value: 0 },
          uTime: { value: 0 },
        },
        vertexShader: /* glsl */`
          uniform float uTime;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          void main() {
            vUv = uv;
            #ifdef USE_INSTANCING
              float instScale = length(instanceMatrix[0].xyz);
              vAlive = step(0.001, instScale);
              vec3 worldC = instanceMatrix[3].xyz;
              float phase = fract(sin(dot(worldC.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
              vFlick = 0.88 + 0.12 * sin(uTime * 5.8 + phase);
              vec4 mvCenter = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
              mvCenter.xy += position.xy * instScale * (0.94 + 0.08 * vFlick);
              gl_Position = projectionMatrix * mvCenter;
            #else
              vAlive = 1.0;
              vFlick = 1.0;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #endif
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uOpacity;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          void main() {
            if (vAlive < 0.5 || uOpacity <= 0.004) discard;
            vec2 p = vUv - 0.5;
            float r2 = dot(p, p);
            if (r2 >= 0.25) discard;
            float inner = exp(-r2 * 24.0);
            float outer = exp(-r2 * 6.5) * 0.55;
            float alpha = clamp((inner + outer) * uOpacity * vFlick, 0.0, 0.92);
            if (alpha <= 0.005) discard;
            vec3 col = mix(vec3(1.0, 0.62, 0.18), vec3(1.0, 0.95, 0.72), clamp(inner * 1.15, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const lampHalo = new THREE.InstancedMesh(haloGeo, haloMat, nL);
      lampHalo.renderOrder = 5;
      lampHalo.visible = false;
      this._roadLampHaloMat = haloMat;
      this._roadLampHaloMesh = lampHalo;

      const lTileOf = new Int32Array(nL * 2);
      const lampYaw = Math.atan2(0.55, -0.62); // 牧羊钩向驿道路心优雅悬挑
      const lampOffX = Math.cos(lampYaw) * 0.25;
      const lampOffZ = -Math.sin(lampYaw) * 0.25;
      lanternSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const ox = w.x + 0.62, oz = w.z + 0.55;
        dummy.scale.setScalar(1);
        dummy.rotation.set(0, lampYaw, 0);
        dummy.position.set(ox, w.y, oz);
        dummy.updateMatrix();
        post.setMatrixAt(idx, dummy.matrix);
        lamp.setMatrixAt(idx, dummy.matrix);
        // 镜头朝向灯笼空气柔光晕精确对齐悬挑灯芯中心
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(ox + lampOffX, w.y + 1.015, oz + lampOffZ);
        dummy.updateMatrix();
        lampHalo.setMatrixAt(idx, dummy.matrix);
        // 地面光晕池略向路心微偏，轻抚石砌驿道路面
        dummy.position.set(w.x + 0.34, w.y + 0.06, w.z + 0.30);
        dummy.updateMatrix();
        lampPool.setMatrixAt(idx, dummy.matrix);
        lTileOf[idx * 2] = x; lTileOf[idx * 2 + 1] = y;
      });
      this.scene.add(post, lamp, lampPool, lampHalo);
      this._veg = this._veg || [];
      this._veg.push({
        meshes: [post, lamp, lampPool, lampHalo],
        tileOf: lTileOf,
        base: [
          post.instanceMatrix.array.slice(),
          lamp.instanceMatrix.array.slice(),
          lampPool.instanceMatrix.array.slice(),
          lampHalo.instanceMatrix.array.slice(),
        ],
      });
    }
    // 英雄扬尘（对象池：复用全局共享柔光粒子贴图，省去 14 份冗余 CanvasTexture 并保证首次行走 texDelta = 0！）
    this.dustPool = [];
    const dustTex = makeSoftParticleTexture();
    for (let i = 0; i < 14; i++) {
      const d = new THREE.Sprite(new THREE.SpriteMaterial({
        map: dustTex,
        color: 0xd8d0c0,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        fog: false,
      }));
      d.visible = false;
      this.scene.add(d);
      this.dustPool.push({ sp: d, life: 0 });
    }
    this.dustCursor = 0;

    // 剧本专属动态天气环境微粒（单次 GPU DrawCall，随相机生态与昼夜平滑切换：翠谷花粉/龙巢余烬/高地微雪/夜间萤火）
    const sc = this.scenario || 'classic';
    const wMode = sc === 'ashen' ? 'embers' : sc === 'twin_crowns' ? 'snow' : 'pollen';
    this.weatherMode = wMode;
    this._activeParticleBiome = wMode;
    const nP = 110;
    const wPos = new Float32Array(nP * 3);
    const wSeed = new Float32Array(nP);
    const wY = new Float32Array(nP);
    const wStart = this.castlePos ? this.tileWorld(this.castlePos.x, this.castlePos.y) : { x: 0, z: 0 };
    for (let pi = 0; pi < nP; pi++) {
      wPos[pi * 3] = wStart.x + rand(-26, 26);
      wY[pi] = rand(0.9, wMode === 'snow' ? 9.0 : 5.4);
      wPos[pi * 3 + 1] = -30; // 首帧即隐藏直至陆地/迷雾裁剪通过，严守零海面微粒泄漏
      wPos[pi * 3 + 2] = wStart.z + rand(-26, 26);
      wSeed[pi] = rand(0, Math.PI * 2);
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    const initWeatherCol = wMode === 'embers' ? 0xff7b2e : wMode === 'snow' ? 0xdff3ff : (sc === 'skirmish' ? 0xe4f59a : 0xffe899);
    const wMat = new THREE.PointsMaterial({
      map: makeSoftParticleTexture(),
      color: initWeatherCol,
      size: wMode === 'embers' ? 0.38 : wMode === 'snow' ? 0.34 : 0.26,
      transparent: true,
      opacity: wMode === 'embers' ? 0.78 : wMode === 'snow' ? 0.64 : 0.44,
      alphaTest: 0.02,
      depthTest: true,
      depthWrite: false,
      blending: wMode === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.weatherPoints.frustumCulled = false;
    this.weatherPoints.userData.seeds = wSeed;
    this.weatherPoints.userData.ys = wY;
    this.scene.add(this.weatherPoints);

    // Wave 11：单批次池化昼夜生态微粒场（白昼为已探索草甸与林间空地的暖金阳光花粉/蝶尘，黄昏与静夜无缝转为琥珀翠绿脉动林间萤火虫；
    // 复用共享 makeSoftParticleTexture 零新增贴图，严格逐粒子 aAlpha 战争迷雾遮蔽，零每帧分配！）
    const clearingSpots = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      const t = this.type[x][y];
      if (t === 'forest') clearingSpots.push([x, y, 1.0]);
      else if (t === 'grass' && ((x * 11 + y * 17) % 3 === 0)) clearingSpots.push([x, y, 0.0]);
    }
    if (clearingSpots.length) {
      const fCnt = Math.min(72, Math.max(36, clearingSpots.length));
      const fPos = new Float32Array(fCnt * 3);
      const fBase = new Float32Array(fCnt * 3);
      const fPh = new Float32Array(fCnt);
      const fSize = new Float32Array(fCnt);
      const fAlpha = new Float32Array(fCnt);
      const fKind = new Float32Array(fCnt);
      const fTileOf = new Int16Array(fCnt * 2);
      for (let fi = 0; fi < fCnt; fi++) {
        const [fx, fy, kind] = clearingSpots[Math.floor((fi * 37 + Math.random() * clearingSpots.length) % clearingSpots.length)];
        const fw = this.tileWorld(fx, fy);
        const bx = fw.x + rand(-0.92, 0.92), by = fw.y + rand(0.45, 1.85), bz = fw.z + rand(-0.92, 0.92);
        fPos[fi * 3] = fBase[fi * 3] = bx;
        fPos[fi * 3 + 1] = -30;
        fBase[fi * 3 + 1] = by;
        fPos[fi * 3 + 2] = fBase[fi * 3 + 2] = bz;
        fPh[fi] = rand(0, Math.PI * 2);
        fSize[fi] = kind > 0.5 ? rand(0.42, 0.64) : rand(0.32, 0.52);
        fAlpha[fi] = 0;
        fKind[fi] = kind;
        fTileOf[fi * 2] = fx; fTileOf[fi * 2 + 1] = fy;
      }
      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
      fGeo.setAttribute('aSize', new THREE.BufferAttribute(fSize, 1));
      fGeo.setAttribute('aAlpha', new THREE.BufferAttribute(fAlpha, 1));
      fGeo.setAttribute('aPhase', new THREE.BufferAttribute(fPh, 1));
      fGeo.setAttribute('aKind', new THREE.BufferAttribute(fKind, 1));
      const scBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
      const dayColHex = scBiome === 'ashen' ? 0xfdba74 : (scBiome === 'highland' ? 0xe0f2fe : 0xffe899);
      const nightColHex = scBiome === 'ashen' ? 0xff9f38 : 0xcbf976;
      const fMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTex: { value: makeSoftParticleTexture() }, // 复用全局共享柔光粒子贴图，零显存新增
          uTime: { value: 0 },
          uNightAmt: { value: 0 },
          uDayCol: { value: new THREE.Color(dayColHex) },
          uNightCol: { value: new THREE.Color(nightColHex) },
          uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
        },
        vertexShader: /* glsl */`
          attribute float aSize;
          attribute float aAlpha;
          attribute float aPhase;
          attribute float aKind;
          uniform float uTime;
          uniform float uNightAmt;
          uniform vec3 uDayCol;
          uniform vec3 uNightCol;
          uniform float uPixelRatio;
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            float blinkDay = 0.68 + 0.32 * sin(uTime * 1.9 + aPhase);
            float blinkNight = 0.24 + 0.76 * pow(0.5 + 0.5 * sin(uTime * 2.8 + aPhase * 1.7), 2.1);
            float blink = mix(blinkDay, blinkNight, uNightAmt);
            float sizeBoost = mix(0.92, 1.24 + 0.18 * aKind, uNightAmt);
            vColor = mix(uDayCol, mix(uNightCol, vec3(1.0, 0.91, 0.48), 0.32 * (1.0 - aKind)), uNightAmt);
            vAlpha = aAlpha * blink * mix(0.46, 0.92, uNightAmt);
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp((aSize * sizeBoost * 240.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 0.0, 36.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: /* glsl */`
          uniform sampler2D uTex;
          varying vec3 vColor;
          varying float vAlpha;
          void main() {
            if (vAlpha <= 0.004) discard;
            vec4 tex = texture2D(uTex, gl_PointCoord);
            float a = tex.a * vAlpha;
            if (a <= 0.004) discard;
            gl_FragColor = vec4(vColor, a);
          }
        `,
      });
      this.fireflies = new THREE.Points(fGeo, fMat);
      this.fireflies.frustumCulled = false;
      this.fireflies.renderOrder = 6;
      this.fireflies.userData = { base: fBase, ph: fPh, kind: fKind, tileOf: fTileOf };
      this.scene.add(this.fireflies);
      this._meadowMotePoints = this.fireflies;
    }
  }

  spawnDust(pos, overrideTint = null) {
    if (!this.built || !this.scene || !this.dustPool?.length || !pos) return false;
    const tx = Math.floor(pos.x / TILE + MW / 2);
    const ty = Math.floor(pos.z / TILE + MH / 2);
    if (this.inBounds(tx, ty) && !this.showcaseMode && this.explored && !(this.explored[tx]?.[ty])) return false;
    const d = this.dustPool[this.dustCursor++ % this.dustPool.length];
    const tileT = this.hero ? this.type?.[this.hero.x]?.[this.hero.y] : 'grass';
    const rawTint = overrideTint != null ? overrideTint
      : this.scenario === 'ashen' ? 0xfdba74
      : tileT === 'forest' ? 0x86efac
      : this.scenario === 'twin_crowns' ? 0xe0f2fe
      : 0xfef3c7;
    const tint = overrideTint != null ? mapWorldFxColor(rawTint, isWorldCbMode()) : rawTint;
    if (d.sp.material?.color) d.sp.material.color.setHex(tint);
    d.sp.position.set(pos.x + rand(-0.2, 0.2), pos.y + 0.1, pos.z + rand(-0.2, 0.2));
    d.sp.scale.setScalar(0.5);
    d.sp.visible = true;
    d.life = 0.55;
    return true;
  }

  /** 根据主城驻防兵力实时升降城门皇家驻军战旗（全复用预热共享几何体 +0/+0 GPU，无驻军时彻底释放材质显存） */
  syncCastleGarrison(totalCount = 0) {
    if (!this.built || !this.scene) return;
    const castle = [...this.objects.values()].find(o => o.kind === 'castle' && !o.data?.captured);
    if (!castle?.mesh) return;
    const hasGarrison = totalCount > 0;
    const cur = !!castle.mesh.userData.garrisonBanner;
    if (hasGarrison === cur) return;
    if (!hasGarrison && castle.mesh.userData.garrisonBanner) {
      castle.mesh.remove(castle.mesh.userData.garrisonBanner);
      disposeObject3D(castle.mesh.userData.garrisonBanner);
      castle.mesh.userData.garrisonBanner = null;
      return;
    }
    if (!this._garrisonPoleGeo || !this._garrisonClothGeo || !this._garrisonTipGeo) {
      this._prewarmSharedEffectGeos();
    }
    const cbNow = isWorldCbMode();
    const grp = new THREE.Group();
    grp.position.set(-1.18, 0, 1.05);
    const pole = new THREE.Mesh(
      this._garrisonPoleGeo,
      new THREE.MeshLambertMaterial({ color: 0xe6c86e })
    );
    pole.position.y = 0.92;
    const cloth = new THREE.Mesh(
      this._garrisonClothGeo,
      new THREE.MeshLambertMaterial({
        color: cbNow ? 0x0072b2 : 0x2563eb,
        emissive: cbNow ? 0x005282 : 0x1d4ed8,
        emissiveIntensity: 0.32,
        side: THREE.DoubleSide,
      })
    );
    cloth.position.set(0.36, 1.56, 0);
    const finial = new THREE.Mesh(
      this._garrisonTipGeo,
      new THREE.MeshBasicMaterial({ color: cbNow ? 0xf0e442 : 0xffd76b })
    );
    finial.position.y = 1.90;
    grp.add(pole, cloth, finial);
    grp.userData.cloth = cloth;
    grp.userData.finial = finial;
    castle.mesh.add(grp);
    castle.mesh.userData.garrisonBanner = grp;
  }

  /** 切换常昼晴空 / 动态昼夜循环 */
  setDayLocked(locked) {
    this.dayLocked = !!locked;
    if (this.dayLocked) {
      this.dayTime = DAY_LEN * 0.5;
      this._dnT = 4;
      this.updateDayNight();
    }
  }

  /** 预热所有大地图共享特效几何体并完成首帧 GPU 缓冲上传（保证局中升级/冠冕/星辉/光柱零新增 GPU 几何体分配） */
  _prewarmSharedEffectGeos() {
    if (!this._heroBurstRingGeo) {
      this._heroBurstRingGeo = new THREE.RingGeometry(0.42, 0.68, 28);
      this._heroBurstRingGeo.userData.shared = true;
    }
    if (!this._heroBurstRingInnerGeo) {
      this._heroBurstRingInnerGeo = new THREE.RingGeometry(0.24, 0.40, 24);
      this._heroBurstRingInnerGeo.userData.shared = true;
    }
    if (!this._heroBurstBeamGeo) {
      const bGeo = new THREE.CylinderGeometry(0.18, 0.56, 4.8, 16, 6, true);
      const pos = bGeo.attributes.position;
      const cols = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const ny = clamp((pos.getY(i) + 2.4) / 4.8, 0, 1); // 0=底部, 1=顶部
        // 底部柔和起辉 + 顶部平滑羽化渐隐至 0（配合 AdditiveBlending 彻底消除硬切圆柱顶边）
        const fade = Math.pow(1 - ny, 1.85) * THREE.MathUtils.smoothstep(ny, 0.0, 0.14);
        cols[i * 3] = fade;
        cols[i * 3 + 1] = fade * 0.96;
        cols[i * 3 + 2] = fade * 0.82;
      }
      bGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      bGeo.userData.shared = true;
      this._heroBurstBeamGeo = bGeo;
    }
    if (!this._heroBurstSparkGeo) {
      this._heroBurstSparkGeo = new THREE.OctahedronGeometry(0.085, 0);
      this._heroBurstSparkGeo.userData.shared = true;
    }
    if (!this._auraRingGeo) {
      this._auraRingGeo = new THREE.RingGeometry(0.62, 0.76, 28);
      this._auraRingGeo.userData.shared = true;
    }
    if (!this._auraGemGeo) {
      this._auraGemGeo = new THREE.OctahedronGeometry(0.085, 0);
      this._auraGemGeo.userData.shared = true;
    }
    if (!this._castleBurstRingGeo) {
      this._castleBurstRingGeo = new THREE.RingGeometry(1.1, 1.55, 28);
      this._castleBurstRingGeo.userData.shared = true;
    }
    if (!this._castleBurstBeamGeo) {
      this._castleBurstBeamGeo = new THREE.CylinderGeometry(0.65, 1.15, 7.2, 16, 1, true);
      this._castleBurstBeamGeo.userData.shared = true;
    }
    if (!this._rippleOuterGeo) {
      this._rippleOuterGeo = new THREE.RingGeometry(0.32, 0.48, 24);
      this._rippleOuterGeo.userData.shared = true;
    }
    if (!this._rippleInnerGeo) {
      this._rippleInnerGeo = new THREE.RingGeometry(0.14, 0.24, 24);
      this._rippleInnerGeo.userData.shared = true;
    }
    if (!this._sparkleGeo) {
      this._sparkleGeo = new THREE.OctahedronGeometry(0.11, 0);
      this._sparkleGeo.userData.shared = true;
    }
    if (!this._sparkleRingGeo) {
      this._sparkleRingGeo = new THREE.RingGeometry(0.24, 0.42, 24);
      this._sparkleRingGeo.userData.shared = true;
    }
    if (!this._sparkleDiscGeo) {
      this._sparkleDiscGeo = new THREE.PlaneGeometry(1.4, 1.4);
      this._sparkleDiscGeo.rotateX(-Math.PI / 2);
      this._sparkleDiscGeo.userData.shared = true;
    }
    if (!this._readyRingGeo) {
      this._readyRingGeo = new THREE.RingGeometry(0.74, 0.90, 20);
      this._readyRingGeo.rotateX(-Math.PI / 2);
      this._readyRingGeo.userData.shared = true;
    }
    if (!this._landmarkPlazaGeo) {
      this._landmarkPlazaGeo = makeLandmarkPlazaCurbGeo();
      this._landmarkPlazaGeo.userData.shared = true;
    }
    if (!this._landmarkReadyGeo) {
      this._landmarkReadyGeo = new THREE.RingGeometry(0.84, 0.908, 20);
      this._landmarkReadyGeo.rotateX(-Math.PI / 2);
      this._landmarkReadyGeo.userData.shared = true;
    }
    if (!this._stepRingGeo) {
      this._stepRingGeo = new THREE.RingGeometry(0.18, 0.33, 16);
      this._stepRingGeo.rotateX(-Math.PI / 2);
      this._stepRingGeo.userData.shared = true;
    }
    if (!this._seagullBodyGeo) {
      this._seagullBodyGeo = makeSeagullBodyGeo();
      this._seagullBodyGeo.userData.shared = true;
    }
    if (!this._seagullWingGeo) {
      this._seagullWingGeo = makeSeagullWingGeo();
      this._seagullWingGeo.userData.shared = true;
    }
    if (!this._seagullTipGeo) {
      this._seagullTipGeo = makeSeagullWingTipGeo();
      this._seagullTipGeo.userData.shared = true;
    }
    if (!this._doveBodyGeo) {
      this._doveBodyGeo = makeDoveBodyGeo();
      this._doveBodyGeo.userData.shared = true;
    }
    if (!this._doveWingGeo) {
      this._doveWingGeo = makeDoveWingGeo();
      this._doveWingGeo.userData.shared = true;
    }
    if (!this._butterflyWingGeo) {
      this._butterflyWingGeo = new THREE.PlaneGeometry(0.18, 0.135);
      this._butterflyWingGeo.userData.shared = true;
    }
    if (!this._hawkBodyGeo) {
      this._hawkBodyGeo = makeHawkBodyGeo();
      this._hawkBodyGeo.userData.shared = true;
    }
    if (!this._hawkWingGeo) {
      this._hawkWingGeo = makeHawkWingGeo();
      this._hawkWingGeo.userData.shared = true;
    }
    if (!this._obeliskAuraShellGeo) {
      const shGeo = new THREE.CylinderGeometry(0.24, 0.46, 2.35, 4, 4, true);
      shGeo.rotateY(Math.PI / 4);
      shGeo.userData.shared = true;
      this._obeliskAuraShellGeo = shGeo;
    }
    if (!this._obeliskRuneMoteGeo) {
      this._obeliskRuneMoteGeo = new THREE.OctahedronGeometry(0.062, 0);
      this._obeliskRuneMoteGeo.userData.shared = true;
    }
    if (!this._boatRippleGeo) {
      this._boatRippleGeo = new THREE.PlaneGeometry(2.35, 2.35);
      this._boatRippleGeo.rotateX(-Math.PI / 2);
      this._boatRippleGeo.userData.shared = true;
    }
    if (!this._hoverRingGeo) {
      this._hoverRingGeo = makeHoverCompassGeo();
      this._hoverRingGeo.userData.shared = true;
    }
    if (!this._hoverTileRingGeo) {
      this._hoverTileRingGeo = new THREE.PlaneGeometry(TILE * 1.04, TILE * 1.04);
      this._hoverTileRingGeo.rotateX(-Math.PI / 2);
      this._hoverTileRingGeo.userData.shared = true;
    }
    if (!this._tileHoverRimGeo) {
      this._tileHoverRimGeo = new THREE.PlaneGeometry(TILE * 1.16, TILE * 1.16);
      this._tileHoverRimGeo.rotateX(-Math.PI / 2);
      this._tileHoverRimGeo.userData.shared = true;
    }
    if (!this._pathChevronGeo) {
      // Wave 6：雕塑中世纪纹章倒钩行军箭头（严格保留 ExtrudeGeometry 类型与 2 段顺滑倒角轮廓）
      const chShape = new THREE.Shape();
      chShape.moveTo(0, 0.46);
      chShape.lineTo(0.14, 0.16);
      chShape.lineTo(0.34, -0.17);
      chShape.lineTo(0.21, -0.27);
      chShape.lineTo(0, -0.05);
      chShape.lineTo(-0.21, -0.27);
      chShape.lineTo(-0.34, -0.17);
      chShape.lineTo(-0.14, 0.16);
      chShape.closePath();
      const chGeo = new THREE.ExtrudeGeometry(chShape, {
        depth: 0.088,
        bevelEnabled: true,
        bevelThickness: 0.028,
        bevelSize: 0.025,
        bevelSegments: 2,
      });
      chGeo.translate(0, 0, -0.044);
      chGeo.rotateX(Math.PI / 2);
      chGeo.userData.shared = true;
      this._pathChevronGeo = chGeo;
    }
    if (!this._destPinPlinthGeo) {
      this._destPinPlinthGeo = makeDestPinPlinthGeo();
      this._destPinPlinthGeo.userData.shared = true;
    }
    if (!this._destPinStaffGeo) {
      this._destPinStaffGeo = makeDestPinStaffGeo();
      this._destPinStaffGeo.userData.shared = true;
    }
    if (!this._destPinFlagGeo) {
      this._destPinFlagGeo = makeDestPinFlagGeo();
      this._destPinFlagGeo.userData.shared = true;
    }
    if (!this._destPinGemGeo) {
      this._destPinGemGeo = makeDestPinGemGeo();
      this._destPinGemGeo.userData.shared = true;
    }
    if (!this._compassRingGeo) {
      this._compassRingGeo = makeCompassTargetRingGeo();
      this._compassRingGeo.userData.shared = true;
    }
    if (!this._waypointCrystalGeo) {
      this._waypointCrystalGeo = makeWaypointCrystalGeo();
      this._waypointCrystalGeo.userData.shared = true;
    }
    if (!this._waypointGyroGeo) {
      this._waypointGyroGeo = makeWaypointGyroGeo();
      this._waypointGyroGeo.userData.shared = true;
    }
    if (!this._artifactHaloGeo) {
      this._artifactHaloGeo = new THREE.TorusGeometry(0.42, 0.04, 6, 18);
      this._artifactHaloGeo.userData.shared = true;
    }
    if (!this._pierFoamGeo) {
      this._pierFoamGeo = new THREE.PlaneGeometry(2.65, 1.55);
      this._pierFoamGeo.rotateX(-Math.PI / 2);
      this._pierFoamGeo.userData.shared = true;
    }
    if (!this._heroCompassRingGeo) {
      this._heroCompassRingGeo = new THREE.RingGeometry(0.62, 0.78, 32);
      this._heroCompassRingGeo.rotateX(-Math.PI / 2);
      this._heroCompassRingGeo.userData.shared = true;
    }
    if (!this._heroCompassArrowGeo) {
      const aSh = new THREE.Shape();
      aSh.moveTo(0.0, 1.06);
      aSh.lineTo(0.18, 0.77);
      aSh.lineTo(0.0, 0.84);
      aSh.lineTo(-0.18, 0.77);
      aSh.closePath();
      const aGeo = new THREE.ShapeGeometry(aSh);
      aGeo.rotateX(Math.PI / 2); // local +Y -> +Z 精确指向英雄前进正前方
      aGeo.userData.shared = true;
      this._heroCompassArrowGeo = aGeo;
    }
    if (!this._caravelHullGeo) {
      this._caravelHullGeo = mergeStaticGeos([
        _tintGeoVertexColor(makeSailboatHullGeo(), 1.0, 1.0, 1.0),
        _tintGeoVertexColor(makeSailboatTrimGeo(), 0.80, 0.78, 0.76),
        _tintGeoVertexColor(makeCaravelRigGeo(), 0.74, 0.72, 0.70),
      ]);
      this._caravelHullGeo.userData.shared = true;
    }
    if (!this._caravelSailGeo) {
      this._caravelSailGeo = mergeStaticGeos([
        _tintGeoVertexColor(makeSailboatSailGeo(), 1.0, 1.0, 1.0),
        _tintGeoVertexColor(makeCaravelCrimsonGeo(), 0.82, 0.15, 0.15),
      ]);
      this._caravelSailGeo.userData.shared = true;
    }
    if (!this._caravelWakeGeo) {
      this._caravelWakeGeo = new THREE.PlaneGeometry(2.8, 4.8);
      this._caravelWakeGeo.rotateX(-Math.PI / 2);
      this._caravelWakeGeo.translate(0, 0, -2.55);
      this._caravelWakeGeo.userData.shared = true;
    }
    if (!this._caravelLanternGeo) {
      const lanBulb = new THREE.OctahedronGeometry(0.088, 0);
      lanBulb.translate(0, 0.41, -0.57);
      this._caravelLanternGeo = mergeStaticGeos([makeCaravelTransomGeo(), lanBulb]);
      this._caravelLanternGeo.userData.shared = true;
    }
    if (!this._caravelGoldGeo) {
      this._caravelGoldGeo = makeCaravelGoldGeo();
      this._caravelGoldGeo.userData.shared = true;
    }
    if (!this._waystoneCrystalGeo) {
      const wg = new THREE.OctahedronGeometry(0.115, 0);
      wg.scale(0.82, 1.55, 0.82);
      wg.translate(0, 1.39, 0);
      wg.userData.shared = true;
      this._waystoneCrystalGeo = wg;
    }
    if (!this._coveCausticGeo) {
      this._coveCausticGeo = new THREE.PlaneGeometry(2.35, 2.35);
      this._coveCausticGeo.rotateX(-Math.PI / 2);
      this._coveCausticGeo.userData.shared = true;
    }
    if (!this._guardZoneGeo) {
      this._guardZoneGeo = new THREE.PlaneGeometry(TILE * 3, TILE * 3);
      this._guardZoneGeo.rotateX(-Math.PI / 2);
      this._guardZoneGeo.userData.shared = true;
    }
    if (!this._magmaHaloGeo) {
      this._magmaHaloGeo = new THREE.PlaneGeometry(2.65, 2.65);
      this._magmaHaloGeo.rotateX(-Math.PI / 2);
      this._magmaHaloGeo.userData.shared = true;
    }
    if (!this._waterReflGeo) {
      this._waterReflGeo = new THREE.PlaneGeometry(1.45, 2.35);
      this._waterReflGeo.rotateX(-Math.PI / 2);
      this._waterReflGeo.userData.shared = true;
    }
    if (!this._seaStackRockGeo) {
      this._seaStackRockGeo = makeSeaStackRockGeo();
      this._seaStackRockGeo.userData.shared = true;
    }
    if (!this._seaStackCapGeo) {
      this._seaStackCapGeo = makeSeaStackCapGeo();
      this._seaStackCapGeo.userData.shared = true;
    }
    if (!this._seaStackFoamGeo) {
      this._seaStackFoamGeo = new THREE.PlaneGeometry(7.2, 7.2);
      this._seaStackFoamGeo.rotateX(-Math.PI / 2);
      this._seaStackFoamGeo.userData.shared = true;
    }
    if (!this._signpostStoneGeo) {
      this._signpostStoneGeo = makeCrossroadSignpostStoneGeo();
      this._signpostStoneGeo.userData.shared = true;
    }
    if (!this._signpostWoodGeo) {
      this._signpostWoodGeo = makeCrossroadSignpostWoodGeo();
      this._signpostWoodGeo.userData.shared = true;
    }
    if (!this._signpostLanternGeo) {
      this._signpostLanternGeo = makeCrossroadSignpostLanternGeo();
      this._signpostLanternGeo.userData.shared = true;
    }
    if (!this._approachPillarGeo) {
      this._approachPillarGeo = makeApproachMilestonePillarGeo();
      this._approachPillarGeo.userData.shared = true;
    }
    if (!this._approachTrimGeo) {
      this._approachTrimGeo = makeApproachMilestoneTrimGeo();
      this._approachTrimGeo.userData.shared = true;
    }
    if (!this._approachLanternGeo) {
      this._approachLanternGeo = makeApproachMilestoneLanternGeo();
      this._approachLanternGeo.userData.shared = true;
    }
    if (!this._buoyWoodGeo) {
      this._buoyWoodGeo = makeChannelBuoyWoodGeo();
      this._buoyWoodGeo.userData.shared = true;
    }
    if (!this._buoyBrassGeo) {
      this._buoyBrassGeo = makeChannelBuoyBrassGeo();
      this._buoyBrassGeo.userData.shared = true;
    }
    if (!this._buoyLanternGeo) {
      this._buoyLanternGeo = makeChannelBuoyLanternGeo();
      this._buoyLanternGeo.userData.shared = true;
    }
    if (!this._sacredShaftGeo) {
      this._sacredShaftGeo = new THREE.CylinderGeometry(0.42, 1.32, 7.6, 14, 1, true);
      this._sacredShaftGeo.userData.shared = true;
    }
    if (!this._bridgeCurrentGeo) {
      this._bridgeCurrentGeo = new THREE.PlaneGeometry(1.95, 1.85);
      this._bridgeCurrentGeo.rotateX(-Math.PI / 2);
      this._bridgeCurrentGeo.userData.shared = true;
    }
    if (!this._magmaFissureGeo) {
      this._magmaFissureGeo = new THREE.PlaneGeometry(1.76, 1.76);
      this._magmaFissureGeo.rotateX(-Math.PI / 2);
      this._magmaFissureGeo.userData.shared = true;
    }
    if (!this._mineFlagPoleGeo) {
      this._mineFlagPoleGeo = new THREE.CylinderGeometry(0.020, 0.028, 1.12, 6);
      this._mineFlagPoleGeo.userData.shared = true;
    }
    if (!this._mineFlagFinialGeo) {
      this._mineFlagFinialGeo = new THREE.OctahedronGeometry(0.052, 0);
      this._mineFlagFinialGeo.userData.shared = true;
    }
    if (!this._mineFlagClothGeo) {
      // 燕尾迎风矿场战旗（左缘精准定锚于旗杆 x=0，右缘微燕尾收尖并带风浪折面）
      const g = new THREE.PlaneGeometry(0.50, 0.27, 4, 2);
      g.translate(0.25, 0, 0);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i);
        const u = clamp(px / 0.50, 0, 1);
        const taper = 1.0 - u * 0.22;
        const notch = (u > 0.85 && Math.abs(py) < 0.045) ? -0.095 : 0;
        pos.setX(i, px + notch);
        pos.setY(i, py * taper);
        pos.setZ(i, Math.sin(u * Math.PI * 1.6) * 0.028 * u);
      }
      g.computeVertexNormals();
      g.userData.shared = true;
      this._mineFlagClothGeo = g;
    }
    if (!this._lighthouseSeaSweepGeo) {
      this._lighthouseSeaSweepGeo = new THREE.PlaneGeometry(14.0, 14.0);
      this._lighthouseSeaSweepGeo.rotateX(-Math.PI / 2);
      this._lighthouseSeaSweepGeo.userData.shared = true;
    }
    if (!this._bookmarkGeo) {
      this._bookmarkGeo = new THREE.TorusGeometry(0.45, 0.07, 8, 20);
      this._bookmarkGeo.userData.shared = true;
    }
    if (!this._dimDoorRingGeo) {
      this._dimDoorRingGeo = new THREE.RingGeometry(6 * TILE - 0.25, 6 * TILE + 0.12, 64);
      this._dimDoorRingGeo.userData.shared = true;
    }
    if (!this._pingRingGeo) {
      this._pingRingGeo = new THREE.RingGeometry(0.62, 0.96, 28);
      this._pingRingGeo.rotateX(-Math.PI / 2);
      this._pingRingGeo.userData.shared = true;
    }
    if (!this._garrisonPoleGeo) {
      this._garrisonPoleGeo = new THREE.CylinderGeometry(0.035, 0.045, 1.85, 6);
      this._garrisonPoleGeo.userData.shared = true;
    }
    if (!this._garrisonClothGeo) {
      this._garrisonClothGeo = new THREE.PlaneGeometry(0.68, 0.44);
      this._garrisonClothGeo.userData.shared = true;
    }
    if (!this._garrisonTipGeo) {
      this._garrisonTipGeo = new THREE.OctahedronGeometry(0.11);
      this._garrisonTipGeo.userData.shared = true;
    }
    if (!this._campHearthGeo) {
      this._campHearthGeo = makeMonsterCampHearthGeo();
      this._campHearthGeo.userData.shared = true;
    }
    if (!this._campLogGeo) {
      this._campLogGeo = makeMonsterCampLogsGeo();
      this._campLogGeo.userData.shared = true;
    }
    if (!this._campFlameGeo) {
      this._campFlameGeo = makeMonsterCampFlameGeo();
      this._campFlameGeo.userData.shared = true;
    }
    if (this._prewarmGroup) {
      this.scene.remove(this._prewarmGroup);
      disposeObject3D(this._prewarmGroup);
      this._prewarmGroup = null;
    }
    if (this._prewarmDummyMat) { this._prewarmDummyMat.dispose(); this._prewarmDummyMat = null; }
    this._prewarmDone = false;
    // 亚像素地底预热节点：首帧 WebGL 完成全部共享几何体缓冲上传后于 onAfterRender 立即隐匿，局中零几何体抖动
    const grp = new THREE.Group();
    grp.position.set(0, -80, 0);
    grp.scale.setScalar(0.0001);
    const dummyMat = new THREE.MeshBasicMaterial({ color: 0x000000, depthWrite: false, depthTest: true });
    const sharedList = [
      this._heroBurstRingGeo, this._heroBurstRingInnerGeo, this._heroBurstBeamGeo, this._heroBurstSparkGeo,
      this._auraRingGeo, this._auraGemGeo, this._castleBurstRingGeo, this._castleBurstBeamGeo,
      this._rippleOuterGeo, this._rippleInnerGeo, this._sparkleGeo, this._sparkleRingGeo,
      this._sparkleDiscGeo, this._readyRingGeo, this._landmarkPlazaGeo, this._landmarkReadyGeo, this._stepRingGeo,
      this._seagullBodyGeo, this._seagullWingGeo, this._seagullTipGeo,
      this._doveBodyGeo, this._doveWingGeo,
      this._obeliskAuraShellGeo, this._obeliskRuneMoteGeo, this._boatRippleGeo,
      this._hoverRingGeo, this._hoverTileRingGeo, this._tileHoverRimGeo, this._pathChevronGeo,
      this._destPinPlinthGeo, this._destPinStaffGeo, this._destPinFlagGeo, this._destPinGemGeo,
      this._compassRingGeo, this._waypointCrystalGeo, this._waypointGyroGeo, this._artifactHaloGeo,
      this._pierFoamGeo, this._heroCompassRingGeo, this._heroCompassArrowGeo,
      this._caravelHullGeo, this._caravelSailGeo, this._caravelWakeGeo, this._caravelLanternGeo, this._caravelGoldGeo,
      this._waystoneCrystalGeo, this._coveCausticGeo, this._guardZoneGeo,
      this._magmaHaloGeo, this._waterReflGeo,
      this._seaStackRockGeo, this._seaStackCapGeo, this._seaStackFoamGeo,
      this._signpostStoneGeo, this._signpostWoodGeo, this._signpostLanternGeo,
      this._buoyWoodGeo, this._buoyBrassGeo, this._buoyLanternGeo,
      this._sacredShaftGeo, this._bridgeCurrentGeo, this._magmaFissureGeo,
      this._mineFlagPoleGeo, this._mineFlagFinialGeo, this._mineFlagClothGeo,
      this._lighthouseSeaSweepGeo, this._bookmarkGeo, this._dimDoorRingGeo,
      this._pingRingGeo, this._garrisonPoleGeo, this._garrisonClothGeo, this._garrisonTipGeo,
      this._campHearthGeo, this._campLogGeo, this._campFlameGeo,
      this._butterflyWingGeo, this._hawkBodyGeo, this._hawkWingGeo,
      this.stars?.geometry, this._roadLampPoolMesh?.geometry, this._roadLampHaloMesh?.geometry,
      ...(this._cloudShadows || []).map(cs => cs.mesh.geometry),
    ].filter(Boolean);
    let lastMesh = null;
    for (const geo of sharedList) {
      const m = new THREE.Mesh(geo, dummyMat);
      m.frustumCulled = false;
      grp.add(m);
      lastMesh = m;
    }
    if (lastMesh) {
      lastMesh.onAfterRender = () => {
        grp.visible = false;
        this._prewarmDone = true;
      };
    }
    this.scene.add(grp);
    this._prewarmGroup = grp;
    this._prewarmDummyMat = dummyMat;
    this._prewarmDone = false;
  }

  /** Wave 9：预分配英雄马蹄金尘步环对象池（全复用预热共享 _stepRingGeo，walk() 期间 +0 GPU 几何体/材质分配） */
  _initStepRingPool() {
    this._stepRingPool = [];
    this._stepRingCursor = 0;
    if (!this._stepRingGeo) this._prewarmSharedEffectGeos();
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this._stepRingGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 5;
      this.scene.add(mesh);
      this._stepRingPool.push({ mesh, mat, life: 0, maxLife: 0.52, baseOp: 0.52, startSc: 0.50, endSc: 1.50 });
    }
  }

  /** Wave 44：预分配 2 槽零分配英雄荣耀爆发扩散地面冲击光环池（100% 复用预热共享 _readyRingGeo + _sparkleDiscGeo + makeSoftParticleTexture -> +0/+0 GPU） */
  _initHeroShockwavePool() {
    this._heroShockwavePool = [];
    this._heroShockwaveCursor = 0;
    if (!this._readyRingGeo || !this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const softTex = makeSoftParticleTexture();
    for (let i = 0; i < 1; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffd76b,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const ring = new THREE.Mesh(this._readyRingGeo, ringMat);
      ring.castShadow = false;
      ring.receiveShadow = false;
      ring.renderOrder = 6;
      const discMat = new THREE.MeshBasicMaterial({
        map: softTex,
        color: 0xfff3b8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const disc = new THREE.Mesh(this._sparkleDiscGeo, discMat);
      disc.position.y = -0.01;
      disc.castShadow = false;
      disc.receiveShadow = false;
      disc.renderOrder = 5;
      grp.add(disc, ring);
      this.scene.add(grp);
      this._heroShockwavePool.push({ grp, ring, ringMat, disc, discMat, life: 0, maxLife: 0.85 });
    }
  }

  _triggerHeroShockwave(px, py, pz, color = 0xffd76b) {
    if (!this.built || !this.scene) return false;
    const tx = Math.floor(px / TILE + MW / 2);
    const ty = Math.floor(pz / TILE + MH / 2);
    if (this.inBounds(tx, ty) && !this.showcaseMode && this.explored && !(this.explored[tx]?.[ty])) return false;
    if (!this._heroShockwavePool || !this._heroShockwavePool.length) this._initHeroShockwavePool();
    const cb = isWorldCbMode();
    const dispCol = mapWorldFxColor(color, cb);
    const slot = this._heroShockwavePool[this._heroShockwaveCursor++ % this._heroShockwavePool.length];
    slot.grp.position.set(px, py + 0.09, pz);
    slot.ringMat.color.setHex(dispCol);
    this._cA.setHex(dispCol).lerp(this._cB.setHex(0xfff6cc), 0.45);
    slot.discMat.color.copy(this._cA);
    slot.ring.scale.setScalar(0.65);
    slot.disc.scale.setScalar(0.95);
    slot.ringMat.opacity = 0.96;
    slot.discMat.opacity = 0.35;
    slot.maxLife = 0.85;
    slot.life = slot.maxLife;
    slot.grp.visible = true;
    this._lastHeroShockwave = { x: +px.toFixed(2), y: +py.toFixed(2), z: +pz.toFixed(2), color: dispCol, cbMode: cb };
    return true;
  }

  /** Wave 46：预分配 2 槽零分配镜头跳转鎏金罗盘落地聚焦脉冲池（100% 复用共享 _readyRingGeo + _sparkleDiscGeo + makeSoftParticleTexture -> +0/+0 GPU） */
  _initFocusReticlePool() {
    this._focusReticlePool = [];
    this._focusReticleCursor = 0;
    if (!this._readyRingGeo || !this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const softTex = makeSoftParticleTexture();
    for (let i = 0; i < 1; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const ring = new THREE.Mesh(this._readyRingGeo, ringMat);
      ring.castShadow = false;
      ring.receiveShadow = false;
      ring.renderOrder = 6;
      const discMat = new THREE.MeshBasicMaterial({
        map: softTex,
        color: 0xfff8cc,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const disc = new THREE.Mesh(this._sparkleDiscGeo, discMat);
      disc.position.y = -0.01;
      disc.castShadow = false;
      disc.receiveShadow = false;
      disc.renderOrder = 5;
      grp.add(disc, ring);
      this.scene.add(grp);
      this._focusReticlePool.push({ grp, ring, ringMat, disc, discMat, life: 0, maxLife: 0.75 });
    }
  }

  /** Wave 46：镜头跳转聚焦目标地块 0.75s 鎏金罗盘脉冲（严守仅限已探索格 -> 零透雾，复用预热池 +0/+0 GPU） */
  pulseFocusTile(tx, ty, color = 0xfde047) {
    const gx = Math.round(Number(tx));
    const gy = Math.round(Number(ty));
    if (!this.built || !Number.isFinite(gx) || !Number.isFinite(gy) || !this.inBounds(gx, gy) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[gx]?.[gy])) return false;
    if (!this._focusReticlePool || !this._focusReticlePool.length) this._initFocusReticlePool();
    const cb = isWorldCbMode();
    const dispCol = mapWorldFxColor(color, cb);
    const w = this.tileWorld(gx, gy);
    const slot = this._focusReticlePool[this._focusReticleCursor++ % this._focusReticlePool.length];
    slot.grp.position.set(w.x, w.y + 0.09, w.z);
    slot.ringMat.color.setHex(dispCol);
    this._cA.setHex(dispCol).lerp(this._cB.setHex(0xfffbeb), 0.48);
    slot.discMat.color.copy(this._cA);
    slot.ring.scale.setScalar(1.58);
    slot.disc.scale.setScalar(0.88);
    slot.ringMat.opacity = 0.92;
    slot.discMat.opacity = 0.34;
    slot.maxLife = 0.75;
    slot.life = slot.maxLife;
    slot.grp.visible = true;
    this._lastFocusPulse = { x: gx, y: gy, color: dispCol, cbMode: cb };
    return true;
  }

  /** Wave 19：预分配战术地面点击反馈波纹对象池（100% 复用预热共享 _readyRingGeo + _rippleInnerGeo -> +0/+0 GPU 增量） */
  _initClickRipplePool() {
    this._clickRipplePool = [];
    this._clickRippleCursor = 0;
    if (!this._readyRingGeo || !this._rippleInnerGeo) this._prewarmSharedEffectGeos();
    for (let i = 0; i < 1; i++) {
      const grp = new THREE.Group();
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0x4ade80,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      // _readyRingGeo 已在 _prewarmSharedEffectGeos 中 rotateX(-PI/2) 贴平 XZ 地面
      const outer = new THREE.Mesh(this._readyRingGeo, outerMat);
      outer.renderOrder = 10;

      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const inner = new THREE.Mesh(this._rippleInnerGeo, innerMat);
      inner.rotation.x = -Math.PI / 2;
      inner.position.y = 0.015;
      inner.renderOrder = 11;

      grp.add(outer, inner);
      grp.visible = false;
      this.scene.add(grp);
      this._clickRipplePool.push({ grp, outer, inner, outerMat, innerMat, life: 0, maxLife: 0.50 });
    }
  }

  /** Wave 20：预分配大地图胜利庆典光环与星辉爆发对象池（100% 复用预热共享几何体与贴图 -> fxGeoΔ=0, fxTexΔ=0） */
  _initCelebrationPool() {
    this._celebrationPool = [];
    this._celebrationCursor = 0;
    if (!this._readyRingGeo || !this._heroBurstRingGeo || !this._heroBurstRingInnerGeo || !this._heroBurstBeamGeo || !this._heroBurstSparkGeo || !this._sparkleDiscGeo) {
      this._prewarmSharedEffectGeos();
    }
    const softTex = makeSoftParticleTexture();
    for (let i = 0; i < 1; i++) {
      const grp = new THREE.Group();
      const groundMat = new THREE.MeshBasicMaterial({
        color: 0xffd76b, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const groundRing = new THREE.Mesh(this._readyRingGeo, groundMat);
      groundRing.renderOrder = 12;

      const discMat = new THREE.MeshBasicMaterial({
        map: softTex, color: 0xffd76b, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const glowDisc = new THREE.Mesh(this._sparkleDiscGeo, discMat);
      glowDisc.position.y = 0.04;
      glowDisc.renderOrder = 11;

      const ring1Mat = new THREE.MeshBasicMaterial({
        color: 0xffd76b, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const ascendRing1 = new THREE.Mesh(this._heroBurstRingGeo, ring1Mat);
      ascendRing1.rotation.x = -Math.PI / 2;
      ascendRing1.renderOrder = 13;

      const ring2Mat = new THREE.MeshBasicMaterial({
        color: 0xfffbeb, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const ascendRing2 = new THREE.Mesh(this._heroBurstRingInnerGeo, ring2Mat);
      ascendRing2.rotation.x = -Math.PI / 2;
      ascendRing2.renderOrder = 14;

      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xffd76b, vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const beam = new THREE.Mesh(this._heroBurstBeamGeo, beamMat);
      beam.position.y = 2.40;
      beam.renderOrder = 12;

      const sparkMat = new THREE.MeshBasicMaterial({
        color: 0xfffbeb, transparent: true, opacity: 0,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const sparkMat2 = new THREE.MeshBasicMaterial({
        color: 0xfde047, transparent: true, opacity: 0,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const sparks = [];
      for (let si = 0; si < 2; si++) {
        const sm = new THREE.Mesh(this._heroBurstSparkGeo, si % 2 === 0 ? sparkMat : sparkMat2);
        sm.renderOrder = 15;
        grp.add(sm);
        sparks.push({
          mesh: sm,
          ang0: (si / 5) * Math.PI * 2,
          rad: 0.52 + (si % 3) * 0.24,
          rise: 2.35 + (si % 4) * 0.42,
          spin: (si % 2 === 0 ? 1 : -1) * (2.2 + (si % 3) * 0.45),
        });
      }

      grp.add(groundRing, glowDisc, ascendRing1, ascendRing2, beam);
      grp.visible = false;
      this.scene.add(grp);
      this._celebrationPool.push({
        grp, groundRing, groundMat, glowDisc, discMat,
        ascendRing1, ring1Mat, ascendRing2, ring2Mat,
        beam, beamMat, sparkMat, sparkMat2, sparks,
        style: 'gold', beamMul: 1.0, spinMul: 1.0,
        life: 0, maxLife: 1.15,
      });
    }
  }

  /** Wave 21：预分配 6 槽生态着色英雄马蹄扬尘对象池（100% 复用预热共享 _sparkleDiscGeo 与共享柔光贴图 -> geoΔ=0, texΔ=0） */
  _initStepDustPool() {
    this._stepDustPool = [];
    this._stepDustCursor = 0;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const softTex = makeSoftParticleTexture();
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: softTex,
        color: 0xe6c88c,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
        depthTest: true,
      });
      const mesh = new THREE.Mesh(this._sparkleDiscGeo, mat);
      mesh.rotation.x = 0.28;
      mesh.visible = false;
      mesh.renderOrder = 6;
      this.scene.add(mesh);
      this._stepDustPool.push({
        mesh, mat, life: 0, maxLife: 0.56,
        vx: 0, vy: 0.72, vz: 0,
        startSc: 0.30, endSc: 0.88, baseOp: 0.52,
      });
    }
  }

  /** Wave 38：英雄升级、攻占要塞或参悟圣坛后开启短时凯旋金色蹄尘微光（复用 6 槽 _stepDustPool，+0/+0 GPU，严守陆地与迷雾门控） */
  boostHeroTrail(durationSec = 3.0) {
    if (!this.built) return false;
    const dur = Math.max(0.25, Number(durationSec) || 3.0);
    this._heroTrailBoost = Math.max(this._heroTrailBoost || 0, dur);
    this._heroTrailBoostDur = Math.max(this._heroTrailBoostDur || 0, dur);
    return true;
  }

  /** Wave 21/37/38/52：在英雄疾驰踏过的已探索陆地格发射全生态马蹄微尘烟团（雪原霜白/焦土火山烬灰/石桥石灰岩/驿道金赭/草甸鼠尾草绿/森林苔绿/海岸暖沙，凯旋增益期间柔和融汇金色微辉并平滑回落自然生态尘，水格与未探索迷雾严格跳过，geoΔ=0, texΔ=0） */
  spawnStepDust(gx, gy) {
    if (!this.built || !this.inBounds(gx, gy) || !this.scene) return false;
    const tType = this.type?.[gx]?.[gy];
    if (!tType || tType === 'water') return false;
    if (!this.showcaseMode && this.explored && !(this.explored[gx]?.[gy])) return false;
    if (!this._stepDustPool || !this._stepDustPool.length) this._initStepDustPool();

    const tk = key(gx, gy);
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isStoneBridge = !!((this._causewayTileSet && this._causewayTileSet.has(tk)) || (this._causewayDeckH && this._causewayDeckH.has(tk)));
    const isRoad = !!(this.pathTiles && this.pathTiles.has(tk));
    const isVolcanic = biome === 'ashen' || !!(this.bossPos && Math.hypot(gx - this.bossPos.x, gy - this.bossPos.y) < 5.5);
    const tileElev = this.tileH?.[gx]?.[gy] ?? 0;
    const snowLine = biome === 'highland' ? 1.48 : 1.72;
    let nearSnowPeak = false;
    if (biome !== 'ashen' && !isStoneBridge && !isRoad) {
      const peakCut = biome === 'highland' ? 1.88 : 2.15;
      for (let ddx = -1; ddx <= 1 && !nearSnowPeak; ddx++) {
        for (let ddy = -1; ddy <= 1 && !nearSnowPeak; ddy++) {
          if (ddx === 0 && ddy === 0) continue;
          const nx = gx + ddx, ny = gy + ddy;
          if (this.inBounds(nx, ny) && this.type?.[nx]?.[ny] === 'mountain' && (this.tileH?.[nx]?.[ny] ?? 0) >= peakCut) {
            nearSnowPeak = true;
          }
        }
      }
    }
    const isSnow = biome !== 'ashen' && (tileElev >= snowLine || (nearSnowPeak && tileElev >= (biome === 'highland' ? 0.45 : 0.72)));
    let nearSea = false;
    if (!isStoneBridge && !isRoad && !isSnow && tType !== 'forest') {
      nearSea = this.type?.[gx - 1]?.[gy] === 'water' || this.type?.[gx + 1]?.[gy] === 'water'
        || this.type?.[gx]?.[gy - 1] === 'water' || this.type?.[gx]?.[gy + 1] === 'water';
    }
    let colHex = 0xb2c88e;
    let glintHex = 0xcfe0b0;
    let biomeTag = 'meadow';
    if (isStoneBridge) {
      colHex = 0xe4dfd3; glintHex = 0xf6f3ea; biomeTag = 'limestone';
    } else if (isRoad) {
      colHex = biome === 'ashen' ? 0xc9a56e : 0xe6c884;
      glintHex = biome === 'ashen' ? 0xe0be8a : 0xf5dfa8;
      biomeTag = 'road';
    } else if (isSnow) {
      colHex = 0xe6f3ff; glintHex = 0xffffff; biomeTag = 'snow';
    } else if (isVolcanic) {
      colHex = 0x7c706b; glintHex = 0xdc723a; biomeTag = 'volcanic';
    } else if (tType === 'forest') {
      colHex = 0x8fb876; glintHex = 0xb2d896; biomeTag = 'forest';
    } else if (nearSea) {
      colHex = 0xe6d2a2; glintHex = 0xf4e4be; biomeTag = 'sand';
    }

    // Wave 38：凯旋金色蹄尘微光平滑融合曲线（随 _heroTrailBoost 倒计时平滑衰减回归原生生态尘色，零对象分配）
    const boostRaw = this._heroTrailBoost > 0
      ? clamp(this._heroTrailBoost / Math.max(0.25, this._heroTrailBoostDur || 3.0), 0, 1)
      : 0;
    const goldBlend = boostRaw > 0.004 ? Math.min(1, Math.pow(boostRaw, 0.55)) : 0;
    let outColHex = colHex;
    let outGlintHex = glintHex;
    if (goldBlend > 0.004) {
      outColHex = this._cA.setHex(colHex).lerp(this._cB.setHex(0xffd95c), goldBlend * 0.88).getHex();
      outGlintHex = this._cA.setHex(glintHex).lerp(this._cB.setHex(0xfff5b8), goldBlend * 0.92).getHex();
    }

    const wx = (gx - MW / 2 + 0.5) * TILE;
    const wy = this.getTileGroundY(gx, gy);
    const wz = (gy - MH / 2 + 0.5) * TILE;
    for (let k = 0; k < 2; k++) {
      const slot = this._stepDustPool[this._stepDustCursor++ % this._stepDustPool.length];
      const ang = rand(0, Math.PI * 2);
      const offR = isStoneBridge
        ? (k === 0 ? rand(0.04, 0.16) : rand(0.08, 0.22))
        : (k === 0 ? rand(0.06, 0.22) : rand(0.14, 0.30));
      slot.mat.color.setHex(k === 1 ? outGlintHex : outColHex);
      slot.mat.blending = goldBlend > 0.22 ? THREE.AdditiveBlending : THREE.NormalBlending;
      slot.mesh.position.set(
        wx + Math.cos(ang) * offR,
        wy + (isStoneBridge ? 0.16 : 0.14) + k * (isStoneBridge ? 0.06 : 0.05) + goldBlend * 0.04,
        wz + Math.sin(ang) * offR
      );
      slot.mesh.rotation.set(0.28, rand(0, Math.PI * 2), 0);
      slot.vx = Math.cos(ang) * (isStoneBridge ? rand(0.28, 0.56) : rand(0.22, 0.48));
      slot.vy = (isStoneBridge ? rand(0.74, 1.08) : rand(0.58, 0.92)) * (1 + goldBlend * 0.25);
      slot.vz = Math.sin(ang) * (isStoneBridge ? rand(0.28, 0.56) : rand(0.22, 0.48));
      slot.startSc = isStoneBridge ? (k === 0 ? 0.22 : 0.16) : (k === 0 ? 0.28 : 0.24);
      slot.endSc = (isStoneBridge ? (k === 0 ? 0.78 : 0.60) : (isRoad ? 0.92 : 0.80)) * (1 + goldBlend * 0.14);
      slot.baseOp = clamp((isStoneBridge ? (k === 0 ? 0.62 : 0.68) : (isVolcanic ? 0.58 : (isRoad ? 0.54 : 0.46))) + goldBlend * 0.22, 0.30, 0.88);
      slot.maxLife = (isStoneBridge ? (k === 0 ? 0.44 : 0.36) : (k === 0 ? 0.56 : 0.48)) + goldBlend * 0.10;
      slot.life = slot.maxLife;
      slot.mesh.scale.setScalar(slot.startSc);
      slot.mat.opacity = slot.baseOp * 0.45;
      slot.mesh.visible = true;
    }
    this._lastStepDust = {
      x: gx,
      y: gy,
      color: outColHex,
      glintColor: outGlintHex,
      biome: biomeTag,
      isStoneBridge,
      trailBoost: +goldBlend.toFixed(3),
      goldenTrail: goldBlend > 0.05,
    };
    return true;
  }

  /** Wave 43/78：敌方领主在已探索陆地行军时扬起的绯红/cb-mode 朱橙马蹄微尘（100% 复用 6 槽 _stepDustPool -> +0/+0 GPU，未探索迷雾与水域严格跳过零泄漏） */
  spawnEnemyStepDust(gx, gy) {
    if (!this.built || !this.inBounds(gx, gy) || !this.scene) return false;
    const tType = this.type?.[gx]?.[gy];
    if (!tType || tType === 'water') return false;
    if (!this.showcaseMode && this.explored && !(this.explored[gx]?.[gy])) return false;
    if (!this._stepDustPool || !this._stepDustPool.length) this._initStepDustPool();

    const wx = (gx - MW / 2 + 0.5) * TILE;
    const wy = this.getTileGroundY(gx, gy);
    const wz = (gy - MH / 2 + 0.5) * TILE;
    const cb = isWorldCbMode();
    const ashHex = cb ? 0x8c5636 : 0x7a4c50;
    const crimsonHex = cb ? 0xd55e00 : 0xdc444c;
    for (let k = 0; k < 2; k++) {
      const slot = this._stepDustPool[this._stepDustCursor++ % this._stepDustPool.length];
      const ang = rand(0, Math.PI * 2);
      const offR = k === 0 ? rand(0.06, 0.20) : rand(0.12, 0.28);
      slot.mat.color.setHex(k === 0 ? ashHex : crimsonHex);
      slot.mat.blending = k === 1 ? THREE.AdditiveBlending : THREE.NormalBlending;
      slot.mesh.position.set(
        wx + Math.cos(ang) * offR,
        wy + 0.14 + k * 0.06,
        wz + Math.sin(ang) * offR
      );
      slot.mesh.rotation.set(0.28, rand(0, Math.PI * 2), 0);
      slot.vx = Math.cos(ang) * rand(0.22, 0.46);
      slot.vy = rand(0.56, 0.88);
      slot.vz = Math.sin(ang) * rand(0.22, 0.46);
      slot.startSc = k === 0 ? 0.26 : 0.20;
      slot.endSc = k === 0 ? 0.82 : 0.64;
      slot.baseOp = k === 0 ? 0.50 : 0.56;
      slot.maxLife = k === 0 ? 0.52 : 0.44;
      slot.life = slot.maxLife;
      slot.mesh.scale.setScalar(slot.startSc);
      slot.mat.opacity = slot.baseOp * 0.48;
      slot.mesh.visible = true;
    }
    this._lastEnemyStepDust = { x: gx, y: gy, ashColor: ashHex, crimsonColor: crimsonHex, cbMode: cb, explored: true };
    return true;
  }

  /** Wave 39/65：预分配 3 槽副英雄池（休整/驻防暖琥珀营灯光环 + 黄昏/午夜轻柔银蓝就绪/暖琥珀休整从属马灯地光晕；100% 复用预热共享 _readyRingGeo & _sparkleDiscGeo -> +0/+0 GPU，零触碰 heroMesh/animNode） */
  _initSleepLanternRings() {
    this._sleepLanternRings = [];
    if (!this._readyRingGeo || !this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    for (let i = 0; i < 2; i++) {
      const grp = new THREE.Group();
      const mat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.44,
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(this._readyRingGeo, mat);
      mesh.receiveShadow = false;
      mesh.castShadow = false;
      mesh.renderOrder = 4;
      mesh.visible = false;

      // Wave 65：副英雄从属黄昏/午夜地光晕（就绪=清雅暮银蓝，休整=柔暖营灯琥珀，尺度与亮度皆温和从属于活跃主英雄暖金马灯）
      const poolMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uSleep: { value: 0 },
          uNightK: { value: 0 },
          uSeed: { value: i * 2.13 + 0.7 },
        },
        vertexShader: /* glsl */`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uOpacity;
          uniform float uSleep;
          uniform float uNightK;
          uniform float uSeed;
          varying vec2 vUv;
          void main() {
            if (uOpacity <= 0.004) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r >= 1.0) discard;
            float breath = 0.88 + 0.12 * sin(uTime * mix(2.1, 1.45, uSleep) + uSeed);
            float corePool = exp(-r * r * 2.75) * 0.54;
            float softRim = exp(-pow((r - 0.62) / 0.14, 2.0)) * 0.28;
            float rimFade = smoothstep(1.0, 0.16, r);
            float alpha = clamp((corePool + softRim) * rimFade * breath * uOpacity, 0.0, 0.64);
            if (alpha <= 0.005) discard;
            vec3 readyOuter = vec3(0.46, 0.78, 1.00);
            vec3 readyCore  = vec3(0.84, 0.94, 1.00);
            vec3 sleepOuter = vec3(0.95, 0.60, 0.16);
            vec3 sleepCore  = vec3(1.00, 0.86, 0.52);
            vec3 outerC = mix(readyOuter, sleepOuter, uSleep);
            vec3 innerC = mix(readyCore, sleepCore, uSleep);
            vec3 col = mix(outerC, innerC, clamp(corePool * 0.75 + uNightK * 0.18, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const pool = new THREE.Mesh(this._sparkleDiscGeo, poolMat);
      pool.position.y = -0.012;
      pool.scale.setScalar(1.92);
      pool.receiveShadow = false;
      pool.castShadow = false;
      pool.renderOrder = 3;
      pool.visible = false;

      grp.add(pool, mesh);
      grp.visible = false;
      this.scene.add(grp);
      this._sleepLanternRings.push({ grp, mesh, mat, pool, poolMat });
    }
  }

  /** Wave 22/63：预分配 4 槽敌方领主脚下赤琥珀威胁共鸣光环 + 黄昏/午夜赤烬战旗灯笼地光晕池（100% 复用预热共享 _heroCompassRingGeo / _readyRingGeo / _sparkleDiscGeo -> +0/+0 GPU，严守迷雾门控与零触碰骨骼） */
  _initEnemyThreatRings() {
    this._enemyThreatRings = [];
    this._enemyThreatCount = 0;
    if (!this._heroCompassRingGeo || !this._readyRingGeo || !this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    for (let i = 0; i < 2; i++) {
      const grp = new THREE.Group();
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xef4444,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const inner = new THREE.Mesh(this._heroCompassRingGeo, innerMat);
      inner.renderOrder = 4;

      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const outer = new THREE.Mesh(this._readyRingGeo, outerMat);
      outer.position.y = 0.015;
      outer.renderOrder = 5;

      // Wave 63：已探索可见敌方领主黄昏/午夜赤烬战旗灯笼地面光晕（零纹理程序化着色器 + 共享 _sparkleDiscGeo -> +0/+0 GPU，正午与迷雾中严格隐匿）
      const dreadMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: {
          uTime: { value: 0 },
          uOpacity: { value: 0 },
          uNightK: { value: 0 },
          uThreat: { value: 0 },
          uSeed: { value: i * 1.97 + 0.4 },
        },
        vertexShader: /* glsl */`
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uOpacity;
          uniform float uNightK;
          uniform float uThreat;
          uniform float uSeed;
          varying vec2 vUv;
          void main() {
            if (uOpacity <= 0.005) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            if (r >= 1.0) discard;
            float flick = 0.86 + 0.14 * sin(uTime * 5.2 + uSeed) * cos(uTime * 3.1 + uSeed * 1.7);
            float corePool = exp(-r * r * 2.8) * 0.62;
            float runeR = 0.66 + 0.04 * sin(uTime * 2.6 + uSeed);
            float runeRing = exp(-pow((r - runeR) / 0.11, 2.0)) * (0.46 + uThreat * 0.24);
            float embers = 0.0;
            for (int k = 0; k < 4; k++) {
              float fk = float(k);
              float ang = -uTime * (0.75 + uThreat * 0.45) + uSeed + fk * 1.5708;
              float rad = 0.54 + 0.13 * sin(uTime * 2.1 + fk * 1.8 + uSeed);
              vec2 ep = vec2(cos(ang), sin(ang)) * rad;
              float d2 = dot(p - ep, p - ep);
              embers += exp(-d2 * 130.0) * (0.65 + 0.35 * sin(uTime * 4.8 + fk * 2.3 + uSeed));
            }
            float rimFade = smoothstep(1.0, 0.18, r);
            float alpha = clamp((corePool + runeRing + embers * 0.72) * rimFade * flick * uOpacity, 0.0, 0.90);
            if (alpha <= 0.006) discard;
            vec3 crimson = vec3(0.94, 0.22, 0.14);
            vec3 molten  = vec3(1.00, 0.54, 0.16);
            vec3 spark   = vec3(1.00, 0.86, 0.42);
            vec3 col = mix(crimson, molten, clamp(uNightK * 0.35 + runeRing * 0.6 + uThreat * 0.25, 0.0, 1.0));
            col = mix(col, spark, clamp(embers * 0.75, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const dreadLantern = new THREE.Mesh(this._sparkleDiscGeo, dreadMat);
      dreadLantern.position.y = 0.005;
      dreadLantern.scale.setScalar(2.28);
      dreadLantern.renderOrder = 3;
      dreadLantern.castShadow = false;
      dreadLantern.receiveShadow = false;
      dreadLantern.visible = false;

      grp.add(dreadLantern, inner, outer);
      grp.visible = false;
      this.scene.add(grp);
      this._enemyThreatRings.push({ grp, inner, innerMat, outer, outerMat, dreadLantern, dreadMat, threat: false });
    }
  }

  /** Wave 23：预分配 3 槽零分配占领纪念碑级垂直光柱与地面符文闪烁池（100% 复用预热共享 _readyRingGeo / _heroBurstRingInnerGeo / _heroBurstBeamGeo / _sparkleDiscGeo -> geoΔ=0, texΔ=0） */
  _initCapturePool() {
    this._capturePool = [];
    this._captureCursor = 0;
    if (!this._readyRingGeo || !this._heroBurstRingInnerGeo || !this._heroBurstBeamGeo || !this._sparkleDiscGeo) {
      this._prewarmSharedEffectGeos();
    }
    const softTex = makeSoftParticleTexture();
    for (let i = 0; i < 1; i++) {
      const grp = new THREE.Group();
      // 1) 贴合地面扩散符文光环（_readyRingGeo 已于预热阶段水平铺平 XZ）
      const outerMat = new THREE.MeshBasicMaterial({
        color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      const outer = new THREE.Mesh(this._readyRingGeo, outerMat);
      outer.renderOrder = 10;

      // 2) 地面柔光符文微闪圆盘
      const discMat = new THREE.MeshBasicMaterial({
        map: softTex, color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const disc = new THREE.Mesh(this._sparkleDiscGeo, discMat);
      disc.position.y = 0.03;
      disc.renderOrder = 9;

      // 3) 升腾象牙金冠内环
      const innerMat = new THREE.MeshBasicMaterial({
        color: 0xfffbeb, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const inner = new THREE.Mesh(this._heroBurstRingInnerGeo, innerMat);
      inner.rotation.x = -Math.PI / 2;
      inner.renderOrder = 12;

      // 4) 羽化瞬态纪念碑级垂直胜利光柱（顶部顶点色平滑渐隐零硬切边）
      const spireMat = new THREE.MeshBasicMaterial({
        color: 0xfde047, vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
      });
      const spire = new THREE.Mesh(this._heroBurstBeamGeo, spireMat);
      spire.position.y = 2.40;
      spire.renderOrder = 11;

      grp.add(outer, disc, inner, spire);
      grp.visible = false;
      this.scene.add(grp);
      this._capturePool.push({
        grp, outer, outerMat, disc, discMat, inner, innerMat, spire, spireMat,
        life: 0, maxLife: 0.96,
      });
    }
  }

  /** Wave 32：预分配 3 槽零分配星界传送/次元之门离抵双环星芒空间涟漪池（100% 复用预热共享几何体与贴图 -> geoΔ=0, texΔ=0，严格迷雾门控且 dispose() 洁净释放） */
  _initPortalRipplePool() {
    this._portalRipplePool = [];
    this._portalRippleCursor = 0;
    if (!this._rippleOuterGeo || !this._readyRingGeo || !this._heroBurstRingInnerGeo || !this._sparkleDiscGeo || !this._heroBurstSparkGeo) {
      this._prewarmSharedEffectGeos();
    }
    const softTex = makeSoftParticleTexture();
    const sparkCols = [0x67e8f9, 0xd8b4fe, 0xf0f9ff, 0x38bdf8, 0xc084fc, 0xe0f2fe];
    for (let i = 0; i < 1; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      // 1) 外圈星界青波扩散涡环（顺时针旋展）
      const cyanMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const cyanRing = new THREE.Mesh(this._rippleOuterGeo, cyanMat);
      cyanRing.rotation.x = -Math.PI / 2;
      cyanRing.receiveShadow = false;
      cyanRing.renderOrder = 10;
      // 2) 对向扩散神秘紫晶涡环（_readyRingGeo 已水平铺平 XZ，逆时针旋升）
      const violetMat = new THREE.MeshBasicMaterial({
        color: 0xc084fc, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const violetRing = new THREE.Mesh(this._readyRingGeo, violetMat);
      violetRing.receiveShadow = false;
      violetRing.renderOrder = 11;
      // 3) 内核星辉螺旋升腾环
      const coreMat = new THREE.MeshBasicMaterial({
        color: 0xe0f2fe, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const coreRing = new THREE.Mesh(this._heroBurstRingInnerGeo, coreMat);
      coreRing.rotation.x = -Math.PI / 2;
      coreRing.receiveShadow = false;
      coreRing.renderOrder = 12;
      // 4) 地面柔和青紫星界光池
      const poolMat = new THREE.MeshBasicMaterial({
        map: softTex, color: 0x38bdf8, transparent: true, opacity: 0,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const pool = new THREE.Mesh(this._sparkleDiscGeo, poolMat);
      pool.position.y = 0.03;
      pool.receiveShadow = false;
      pool.renderOrder = 9;
      grp.add(pool, cyanRing, violetRing, coreRing);
      // 5) 2 枚盘旋直上的青紫星辉星芒
      const sparks = [];
      for (let si = 0; si < 2; si++) {
        const spMat = new THREE.MeshBasicMaterial({
          color: sparkCols[si % sparkCols.length], transparent: true, opacity: 0,
          depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const spMesh = new THREE.Mesh(this._heroBurstSparkGeo, spMat);
        spMesh.receiveShadow = false;
        spMesh.renderOrder = 13;
        grp.add(spMesh);
        sparks.push({
          mesh: spMesh,
          mat: spMat,
          ang0: (si / 2) * Math.PI * 2,
          dir: si % 2 === 0 ? 1 : -1,
          rad: 0.48 + (si % 3) * 0.22,
          maxY: 2.15 + (si % 3) * 0.55,
        });
      }
      this.scene.add(grp);
      this._portalRipplePool.push({
        grp, cyanRing, violetRing, coreRing, pool, sparks,
        cyanMat, violetMat, coreMat, poolMat,
        life: 0, maxLife: 1.02,
      });
    }
  }

  /** Wave 33：预分配 2 槽零分配大地图资源/宝箱/神器拾取星爆光环池（+0/+0 GPU） */
  _initPickupSparklePool() {
    this._pickupSparklePool = [];
    this._pickupSparkleCursor = 0;
    if (!this._sparkleDiscGeo || !this._readyRingGeo || !this._heroBurstSparkGeo) {
      this._prewarmSharedEffectGeos();
    }
    const softTex = makeSoftParticleTexture();
    for (let i = 0; i < 1; i++) {
      const grp = new THREE.Group();
      grp.visible = false;
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(this._readyRingGeo, ringMat);
      ring.receiveShadow = false;
      ring.renderOrder = 11;

      const discMat = new THREE.MeshBasicMaterial({
        map: softTex, color: 0xfde047, transparent: true, opacity: 0, side: THREE.DoubleSide,
        depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const disc = new THREE.Mesh(this._sparkleDiscGeo, discMat);
      disc.position.y = 0.03;
      disc.receiveShadow = false;
      disc.renderOrder = 10;

      grp.add(disc, ring);
      const motes = [];
      for (let mi = 0; mi < 2; mi++) {
        const mMat = new THREE.MeshBasicMaterial({
          color: 0xfef08a, transparent: true, opacity: 0,
          depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const mMesh = new THREE.Mesh(this._heroBurstSparkGeo, mMat);
        mMesh.receiveShadow = false;
        mMesh.renderOrder = 12;
        grp.add(mMesh);
        motes.push({
          mesh: mMesh,
          mat: mMat,
          ang0: (mi / 2) * Math.PI * 2 + i * 0.45,
          rad: 0.38 + (mi % 2) * 0.24,
          maxY: 1.48 + (mi % 3) * 0.32,
          bright: mi % 2 === 1,
        });
      }
      this.scene.add(grp);
      this._pickupSparklePool.push({
        grp, ring, ringMat, disc, discMat, motes,
        life: 0, maxLife: 0.68,
      });
    }
  }

  /** Wave 23：单批次 InstancedMesh 黄昏/夜间城堡壁炉暖金火星与敌堡赤红奥术尖塔火花池（16 -> 1 Mesh，严守迷雾门控） */
  _initCastleSparkPool() {
    this._castleSparkPool = [];
    this._castleSparkEmitters = [];
    this._castleSparkInst = null;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const emitters = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'castle' && o.kind !== 'enemyCastle') continue;
      const w = this.tileWorld(o.x, o.y);
      const isEnemy = o.kind === 'enemyCastle';
      emitters.push({
        obj: o,
        tx: o.x,
        ty: o.y,
        x: w.x + (isEnemy ? 0.18 : 0.72),
        y: w.y + (isEnemy ? 3.85 : 3.48),
        z: w.z + (isEnemy ? -0.10 : -0.34),
        riseH: isEnemy ? 2.65 : 2.35,
        kind: isEnemy ? 'enemy' : 'player',
      });
    }
    this._castleSparkEmitters = emitters;
    if (!emitters.length) return;

    const softTex = makeSoftParticleTexture();
    const N = 12;
    const mat = new THREE.MeshBasicMaterial({
      map: softTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    const inst = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, N);
    inst.frustumCulled = false;
    inst.renderOrder = 8;
    inst.visible = false;
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const emIdx = i % emitters.length;
      const em = emitters[emIdx];
      inst.setColorAt(i, col.setHex(em.kind === 'enemy' ? 0xff4d6d : 0xffc857));
      inst.setMatrixAt(i, _ZERO_MAT);
      const slotInEm = Math.floor(i / emitters.length);
      const perEm = Math.max(1, Math.ceil(N / emitters.length));
      this._castleSparkPool.push({
        idx: i, emIdx,
        phase0: ((slotInEm / perEm + rand(-0.04, 0.04)) % 1 + 1) % 1,
        speed: rand(0.24, 0.36),
        seed: rand(0, Math.PI * 2),
        swirlR: rand(0.16, 0.38),
      });
    }
    inst.instanceColor.needsUpdate = true;
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
    this._castleSparkInst = inst;
  }

  /** Wave 29：单批次 InstancedMesh 星界传送门青紫奥术旋升星屑池（8 -> 1 Mesh，严守迷雾门控 portalSparkLeak=0） */
  _initPortalSparkPool() {
    this._portalSparkPool = [];
    this._portalSparkEmitters = [];
    this._portalSparkInst = null;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const emitters = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'landmark') continue;
      const lk = o.data?.landmark || '';
      if (lk !== 'portal_a' && lk !== 'portal_b' && !lk.includes('portal') && !lk.includes('monolith')) continue;
      const w = this.tileWorld(o.x, o.y);
      emitters.push({ obj: o, tx: o.x, ty: o.y, x: w.x, y: w.y + 0.34, z: w.z });
    }
    this._portalSparkEmitters = emitters;
    if (!emitters.length) return;

    const softTex = makeSoftParticleTexture();
    const N = 6;
    const mat = new THREE.MeshBasicMaterial({
      map: softTex,
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    const inst = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, N);
    inst.frustumCulled = false;
    inst.renderOrder = 8;
    inst.visible = false;
    const col = new THREE.Color();
    for (let i = 0; i < N; i++) {
      const emIdx = i % emitters.length;
      const isCyan = i % 2 === 0;
      inst.setColorAt(i, col.setHex(isCyan ? 0x38bdf8 : 0xc084fc));
      inst.setMatrixAt(i, _ZERO_MAT);
      const slotInEm = Math.floor(i / emitters.length);
      const perEm = Math.max(1, Math.ceil(N / emitters.length));
      this._portalSparkPool.push({
        idx: i, emIdx, isCyan,
        phase0: (slotInEm / perEm + (isCyan ? 0 : 0.12)) % 1,
        speed: rand(0.32, 0.46),
        angSpeed: (isCyan ? 1 : -1) * rand(1.9, 2.6),
        seed: (i / N) * Math.PI * 2,
        orbitR: rand(0.96, 1.28),
        riseH: rand(1.65, 2.25),
      });
    }
    inst.instanceColor.needsUpdate = true;
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
    this._portalSparkInst = inst;
  }

  /** Wave 24：神圣地标斜射体积日光/月光圣柱（单批次 InstancedMesh，最多 4 处，100% 复用预热共享 _sacredShaftGeo -> geoΔ=0, texΔ=0，严守迷雾门控） */
  buildSacredLightShafts() {
    this._sacredLightShafts = [];
    this._sacredShaftInst = null;
    this._sacredShaftMat = null;
    if (!this._sacredShaftGeo) this._prewarmSharedEffectGeos();
    const priority = ['sanctuary', 'fountain', 'magic_well', 'well', 'shrine', 'mana_vortex', 'grail_site', 'library'];
    const rankOf = lk => {
      const i = priority.indexOf(lk);
      return i >= 0 ? i : 99;
    };
    const cands = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'landmark') continue;
      const lk = o.data?.landmark;
      const rk = rankOf(lk);
      if (rk < 99) cands.push({ obj: o, lk, rk });
    }
    cands.sort((a, b) => a.rk - b.rk);
    const chosen = cands.slice(0, 4);
    if (!chosen.length) return;

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDuskAmt: { value: 0 },
        uNightAmt: { value: 0 },
        uCamAzim: { value: 0 },
        uParallaxGlint: { value: 1.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying float vAlive;
        varying float vPhase;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            vAlive = step(0.001, length(instanceMatrix[0].xyz));
            vec3 wc = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(wc.xz, vec2(17.1, 49.3))) * 43758.5453) * 6.28318;
            vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            vNormalV = normalize(mat3(modelViewMatrix * instanceMatrix) * normal);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormalV = normalize(normalMatrix * normal);
          #endif
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDuskAmt;
        uniform float uNightAmt;
        uniform float uCamAzim;
        uniform float uParallaxGlint;
        varying vec2 vUv;
        varying vec3 vNormalV;
        varying vec3 vViewDir;
        varying float vAlive;
        varying float vPhase;
        void main() {
          if (vAlive < 0.5) discard;
          float vFade = smoothstep(0.0, 0.18, vUv.y) * pow(max(0.0, 1.0 - vUv.y), 1.72);
          float edge = pow(abs(dot(normalize(vNormalV), normalize(vViewDir))), 1.32);
          float ribbon = 0.82 + 0.18 * sin(vUv.x * 12.566 + uCamAzim * 2.4 + vPhase);
          float shimmer = (0.84 + 0.16 * sin(vUv.y * 10.0 - uTime * 1.15 + vPhase)) * ribbon;
          vec3 noonCol = vec3(1.00, 0.92, 0.66);
          vec3 duskCol = vec3(1.00, 0.66, 0.46);
          vec3 nightCol = vec3(0.74, 0.88, 1.00);
          vec3 dayMix = mix(noonCol, duskCol, clamp(uDuskAmt, 0.0, 1.0));
          vec3 col = mix(dayMix, nightCol, clamp(uNightAmt, 0.0, 1.0));
          float baseOp = mix(mix(0.24, 0.30, clamp(uDuskAmt, 0.0, 1.0)), 0.24, clamp(uNightAmt, 0.0, 1.0));
          float alpha = clamp(vFade * edge * shimmer * baseOp * uParallaxGlint, 0.0, 0.34);
          if (alpha <= 0.004) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const inst = new THREE.InstancedMesh(this._sacredShaftGeo, mat, chosen.length);
    inst.receiveShadow = false;
    inst.castShadow = false;
    inst.frustumCulled = false;
    inst.renderOrder = 7;
    inst.visible = false;
    for (let i = 0; i < chosen.length; i++) {
      const { obj, lk } = chosen[i];
      const w = this.tileWorld(obj.x, obj.y);
      _WILD_DUMMY.position.set(w.x + 0.52, w.y + 3.55, w.z - 0.34);
      _WILD_DUMMY.rotation.set(0.14, 0, -0.22);
      _WILD_DUMMY.scale.setScalar(1);
      _WILD_DUMMY.updateMatrix();
      inst.setMatrixAt(i, _ZERO_MAT);
      this._sacredLightShafts.push({ idx: i, mat, tx: obj.x, ty: obj.y, landmark: lk, baseMat: _WILD_DUMMY.matrix.clone(), _shown: false });
    }
    inst.instanceMatrix.needsUpdate = true;
    this.scene.add(inst);
    this._sacredShaftInst = inst;
    this._sacredShaftMat = mat;
  }

  /** Wave 9/18/78：在英雄踏步地块发射贴合地形坡面的轻盈金色步尘光环（皇家石板驿道自动呈现金象牙疾行光辉双环，严格迷雾与水域门控，零 GPU 分配） */
  spawnStepRing(tx, ty) {
    if (!this.built || !this.scene || !this.inBounds(tx, ty)) return false;
    const tType = this.type?.[tx]?.[ty];
    if (!tType || tType === 'water') return false;
    if (!this.showcaseMode && this.explored && !(this.explored[tx]?.[ty])) return false;
    if (!this._stepRingPool || !this._stepRingPool.length) this._initStepRingPool();
    const slot = this._stepRingPool[this._stepRingCursor++ % this._stepRingPool.length];
    const w = this.tileWorld(tx, ty);
    const onRoad = this.pathTiles.has(key(tx, ty));
    const colHex = onRoad
      ? (this.scenario === 'ashen' ? 0xffedd5 : 0xfff6c4)
      : tType === 'forest'
        ? (this.scenario === 'ashen' ? 0xfb923c : 0xd9f99d)
        : this.scenario === 'twin_crowns'
          ? 0xfef3c7
          : this.scenario === 'ashen'
            ? 0xfdba74
            : 0xfef08a;
    slot.mat.color.setHex(colHex);
    slot.baseOp = onRoad ? 0.76 : (tType === 'forest' ? 0.38 : 0.46);
    slot.startSc = onRoad ? 0.56 : 0.46;
    slot.endSc = onRoad ? 1.76 : 1.38;
    slot.maxLife = onRoad ? 0.56 : 0.48;
    slot.life = slot.maxLife;
    slot.mat.opacity = slot.baseOp;
    const gy = this.getTileGroundY(tx, ty);
    const onBridge = this._lastGroundOnBridge;
    slot.mesh.position.set(w.x + rand(-0.08, 0.08), gy + 0.06, w.z + rand(-0.08, 0.08));
    if (onBridge) {
      slot.mesh.quaternion.identity();
    } else if (this.vh && this.vh[tx] && this.vh[tx + 1]) {
      const hx0 = (this.vh[tx][ty] + this.vh[tx][ty + 1]) * 0.5;
      const hx1 = (this.vh[tx + 1][ty] + this.vh[tx + 1][ty + 1]) * 0.5;
      const hz0 = (this.vh[tx][ty] + this.vh[tx + 1][ty]) * 0.5;
      const hz1 = (this.vh[tx][ty + 1] + this.vh[tx + 1][ty + 1]) * 0.5;
      _TMP_VEC.set(-(hx1 - hx0) / TILE, 1, -(hz1 - hz0) / TILE).normalize();
      slot.mesh.quaternion.setFromUnitVectors(_UP_AXIS, _TMP_VEC);
    } else {
      slot.mesh.quaternion.identity();
    }
    slot.mesh.scale.setScalar(slot.startSc);
    slot.mesh.visible = true;
    this._lastStepRingRoad = onRoad;
    // Wave 18：皇家驿道疾行额外触发内层象牙金速光微环（复用同一 8 槽对象池 -> +0/+0 GPU）
    if (onRoad && this._stepRingPool.length >= 2) {
      const inner = this._stepRingPool[this._stepRingCursor++ % this._stepRingPool.length];
      inner.mat.color.setHex(this.scenario === 'ashen' ? 0xfde68a : 0xfffbeb);
      inner.baseOp = 0.64;
      inner.startSc = 0.34;
      inner.endSc = 1.18;
      inner.maxLife = 0.38;
      inner.life = inner.maxLife;
      inner.mat.opacity = inner.baseOp;
      inner.mesh.position.set(w.x, w.y + 0.08, w.z);
      inner.mesh.quaternion.copy(slot.mesh.quaternion);
      inner.mesh.scale.setScalar(inner.startSc);
      inner.mesh.visible = true;
    }
    return true;
  }

  /** 高阶/套装统帅大地图 3D 荣耀冠冕光环（Lv.3+ 金环 / 激活传奇套装紫金星环，复用预热共享几何体零显存增量，实时适配 cb-mode） */
  syncHeroAuras(heroesData = []) {
    if (!this.built || !this.scene || !this.playerHeroes) return;
    if (!this._auraRingGeo || !this._auraGemGeo) this._prewarmSharedEffectGeos();
    const cbNow = isWorldCbMode();
    for (let i = 0; i < this.playerHeroes.length; i++) {
      const ph = this.playerHeroes[i];
      const hd = heroesData[i];
      if (!ph?.mesh || !hd) continue;
      const arts = hd.artifacts || [];
      let hasSet = false;
      for (const [sk, s] of Object.entries(ARTIFACT_SETS)) {
        if (arts.filter(k => ARTIFACTS_FULL[k]?.set === sk).length >= (s.need || 2)) { hasSet = true; break; }
      }
      const want = hasSet ? 'mythic' : ((hd.level || 1) >= 3 ? 'gold' : null);
      const cur = ph.mesh.userData.auraTier || null;
      if (want === cur) continue;
      if (ph.mesh.userData.auraGroup) {
        ph.mesh.remove(ph.mesh.userData.auraGroup);
        disposeObject3D(ph.mesh.userData.auraGroup);
        ph.mesh.userData.auraGroup = null;
      }
      ph.mesh.userData.auraTier = want;
      if (!want) continue;
      const col = want === 'mythic' ? (cbNow ? 0xcc79a7 : 0xd946ef) : (cbNow ? 0xf0e442 : 0xffd76b);
      const grp = new THREE.Group();
      grp.position.y = 0.08;
      const outerMat = new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
      const outer = new THREE.Mesh(this._auraRingGeo, outerMat);
      outer.rotation.x = -Math.PI / 2;
      grp.add(outer);
      // 4 枚环绕星芒微晶（复用预热共享几何体）
      const gemMat = new THREE.MeshBasicMaterial({ color: want === 'mythic' ? (cbNow ? 0xf5d0fe : 0xf5d0fe) : (cbNow ? 0x56b4e9 : 0xfef08a) });
      for (let g = 0; g < 4; g++) {
        const ang = (g / 4) * Math.PI * 2;
        const gm = new THREE.Mesh(this._auraGemGeo, gemMat);
        gm.position.set(Math.cos(ang) * 0.70, 0.14, Math.sin(ang) * 0.70);
        grp.add(gm);
      }
      grp.userData.tier = want;
      grp.userData.outerMat = outerMat;
      grp.userData.gemMat = gemMat;
      ph.mesh.add(grp);
      ph.mesh.userData.auraGroup = grp;
    }
  }

  /** 大地图 3D 英雄荣耀光柱、地面冲击波光环与双升金环星雨特效（全复用预热共享几何体池，严格迷雾与销毁门控，支持 cb-mode 与毒化 dt 净化） */
  spawnHeroBurst(color = 0xffd76b) {
    if (!this.built || !this.heroMesh || !this.scene) return false;
    if (!this.showcaseMode && this.explored && this.hero && this.inBounds(this.hero.x, this.hero.y) && !(this.explored[this.hero.x]?.[this.hero.y])) return false;
    this.boostHeroTrail(3.0);
    if (!this._heroBurstRingGeo || !this._heroBurstRingInnerGeo || !this._heroBurstSparkGeo) {
      this._prewarmSharedEffectGeos();
    }
    const cb = isWorldCbMode();
    const dispCol = mapWorldFxColor(color, cb);
    const p = this.heroMesh.position;
    this._triggerHeroShockwave(p.x, p.y, p.z, dispCol);
    const grp = new THREE.Group();
    grp.position.set(p.x, p.y + 0.15, p.z);

    // 1) 外层升腾荣耀金环
    const ringMat = new THREE.MeshBasicMaterial({
      color: dispCol, transparent: true, opacity: 0.92, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this._heroBurstRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;

    // 2) 错拍升腾内层星冠双环（错开 0.14 相位升得更高，层次丰盈）
    const innerCol = new THREE.Color(dispCol).lerp(new THREE.Color(0xfff8d6), 0.45);
    const ring2Mat = new THREE.MeshBasicMaterial({
      color: innerCol, transparent: true, opacity: 0, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const ring2 = new THREE.Mesh(this._heroBurstRingInnerGeo, ring2Mat);
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.18;

    // 3) 顶部羽化圣光柱（顶点色平滑淡出，绝无硬切圆柱顶边）
    const beamMat = new THREE.MeshBasicMaterial({
      color: dispCol, vertexColors: true, transparent: true, opacity: 0.46, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(this._heroBurstBeamGeo, beamMat);
    beam.position.y = 2.4;

    grp.add(ring, ring2, beam);

    // 4) 16 枚螺旋升腾璀璨星雨微晶（全复用预热共享 _heroBurstSparkGeo）
    const sparkMat = new THREE.MeshBasicMaterial({
      color: cb ? 0xf0e442 : 0xfff6c2, transparent: true, opacity: 1.0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const sparks = [];
    const nSparks = 16;
    for (let i = 0; i < nSparks; i++) {
      const ang0 = (i / nSparks) * Math.PI * 2 + rand(-0.18, 0.18);
      const sm = new THREE.Mesh(this._heroBurstSparkGeo, sparkMat);
      const baseSc = rand(0.95, 1.65);
      sm.scale.setScalar(baseSc);
      grp.add(sm);
      sparks.push({
        m: sm,
        ang0,
        r0: rand(0.45, 0.72),
        r1: rand(1.15, 1.85),
        swirl: rand(1.6, 2.8) * (i % 2 ? 1 : -1),
        vy: rand(2.6, 4.1),
        spin: rand(6, 12),
        baseSc,
        twinkle: rand(0, Math.PI * 2),
      });
    }

    this.scene.add(grp);
    const epoch = this._disposeEpoch || 0;
    Tweens.add({
      dur: 0.95, ease: easeLinear,
      onUpdate: k => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        if (!Number.isFinite(k)) k = 1;
        k = clamp(k, 0, 1);
        ring.scale.setScalar(0.95 + k * 2.65);
        ring.position.y = k * 1.85;
        ringMat.opacity = 0.94 * (1 - k);

        const k2 = clamp((k - 0.12) / 0.88, 0, 1);
        ring2.scale.setScalar(0.90 + k2 * 2.30);
        ring2.position.y = 0.22 + k2 * 2.85;
        ring2Mat.opacity = k2 > 0 ? Math.sin(k2 * Math.PI) * 0.94 : 0;

        beam.scale.set(1 + k * 0.55, 1 + k * 0.30, 1 + k * 0.55);
        beamMat.opacity = 0.46 * (1 - k);

        sparkMat.opacity = clamp(1 - k * k, 0, 1);
        for (const s of sparks) {
          const ang = s.ang0 + k * s.swirl;
          const r = THREE.MathUtils.lerp(s.r0, s.r1, k);
          const y = 0.25 + s.vy * k - 1.20 * k * k;
          s.m.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
          s.m.rotation.set(k * s.spin * 0.7, k * s.spin, 0);
          const tw = 0.65 + 0.35 * Math.sin(k * 18 + s.twinkle);
          s.m.scale.setScalar(s.baseSc * tw * (1 - k * 0.45));
        }
      },
      onDone: () => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        this.scene.remove(grp);
        disposeObject3D(grp);
      },
    });
    return true;
  }

  /** 城镇重大建筑竣工时的城堡 3D 欢庆光柱（共享几何体复用池，自动释放零显存残留，严格迷雾与销毁门控） */
  spawnCastleBurst(color = 0xfde047) {
    if (!this.built || !this.castlePos || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[this.castlePos.x]?.[this.castlePos.y])) return false;
    if (!this._castleBurstRingGeo) {
      this._castleBurstRingGeo = new THREE.RingGeometry(1.1, 1.55, 28);
      this._castleBurstRingGeo.userData.shared = true;
      this._castleBurstBeamGeo = new THREE.CylinderGeometry(0.65, 1.15, 7.2, 16, 1, true);
      this._castleBurstBeamGeo.userData.shared = true;
    }
    const dispCol = mapWorldFxColor(color, isWorldCbMode());
    const w = this.tileWorld(this.castlePos.x, this.castlePos.y);
    const grp = new THREE.Group();
    grp.position.set(w.x, w.y + 0.3, w.z);
    const ringMat = new THREE.MeshBasicMaterial({ color: dispCol, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this._castleBurstRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    const beamMat = new THREE.MeshBasicMaterial({ color: dispCol, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const beam = new THREE.Mesh(this._castleBurstBeamGeo, beamMat);
    beam.position.y = 3.6;
    grp.add(ring, beam);
    this.scene.add(grp);
    const epoch = this._disposeEpoch || 0;
    Tweens.add({
      dur: 0.95, ease: easeLinear,
      onUpdate: k => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        if (!Number.isFinite(k)) k = 1;
        k = clamp(k, 0, 1);
        ring.scale.setScalar(1 + k * 2.1);
        ring.position.y = k * 2.2;
        ringMat.opacity = 0.88 * (1 - k);
        beam.scale.set(1 + k * 0.45, 1 + k * 0.25, 1 + k * 0.45);
        beamMat.opacity = 0.45 * (1 - k);
      },
      onDone: () => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        this.scene.remove(grp);
        disposeObject3D(grp);
      },
    });
    return true;
  }

  /** 大地图 3D 点击地块扩散波纹光环（共享几何体复用池，自动释放零显存残留，严格迷雾与销毁门控） */
  spawnMoveRipple(x, y, color = 0x4ade80) {
    if (!this.built || !this.inBounds(x, y) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[x]?.[y])) return false;
    if (!this._rippleOuterGeo) {
      this._rippleOuterGeo = new THREE.RingGeometry(0.32, 0.48, 24);
      this._rippleOuterGeo.userData.shared = true;
      this._rippleInnerGeo = new THREE.RingGeometry(0.14, 0.24, 24);
      this._rippleInnerGeo.userData.shared = true;
    }
    const dispCol = mapWorldFxColor(color, isWorldCbMode());
    const w = this.tileWorld(x, y);
    const grp = new THREE.Group();
    grp.position.set(w.x, w.y + 0.09, w.z);
    const mat1 = new THREE.MeshBasicMaterial({ color: dispCol, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    const r1 = new THREE.Mesh(this._rippleOuterGeo, mat1);
    r1.rotation.x = -Math.PI / 2;
    const mat2 = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
    const r2 = new THREE.Mesh(this._rippleInnerGeo, mat2);
    r2.rotation.x = -Math.PI / 2;
    r2.position.y = 0.01;
    grp.add(r1, r2);
    this.scene.add(grp);
    const epoch = this._disposeEpoch || 0;
    Tweens.add({
      dur: 0.42, ease: easeLinear,
      onUpdate: k => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        if (!Number.isFinite(k)) k = 1;
        k = clamp(k, 0, 1);
        r1.scale.setScalar(0.55 + k * 1.45);
        r2.scale.setScalar(0.4 + k * 1.85);
        mat1.opacity = 0.88 * (1 - k);
        mat2.opacity = 0.65 * (1 - k);
      },
      onDone: () => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        this.scene.remove(grp);
        disposeObject3D(grp);
      },
    });
    return true;
  }

  /** 大地图 3D 拾取 / 神器 / 占矿 / 敌军足迹星辉爆发特效（共享几何体复用池，自动 disposeObject3D 零显存残留，严格迷雾与销毁门控） */
  spawnTileSparkle(x, y, color = 0xffd76b, count = 10) {
    if (!this.built || !this.inBounds(x, y) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[x]?.[y])) return false;
    if (!this._sparkleGeo) {
      this._sparkleGeo = new THREE.OctahedronGeometry(0.11, 0);
      this._sparkleGeo.userData.shared = true;
      this._sparkleRingGeo = new THREE.RingGeometry(0.24, 0.42, 24);
      this._sparkleRingGeo.userData.shared = true;
      this._sparkleDiscGeo = new THREE.PlaneGeometry(1.4, 1.4);
      this._sparkleDiscGeo.rotateX(-Math.PI / 2);
      this._sparkleDiscGeo.userData.shared = true;
    }
    const dispCol = mapWorldFxColor(color, isWorldCbMode());
    const nShards = clamp(Math.round(count) || 10, 3, 14);
    const compact = nShards <= 6;
    const w = this.tileWorld(x, y);
    const grp = new THREE.Group();
    grp.position.set(w.x, w.y + 0.16, w.z);

    const ringOp0 = compact ? 0.68 : 0.92;
    const ringMat = new THREE.MeshBasicMaterial({
      color: dispCol, transparent: true, opacity: ringOp0, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this._sparkleRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    grp.add(ring);

    const discOp0 = compact ? 0.55 : 0.85;
    const discMat = new THREE.MeshBasicMaterial({
      map: makeSoftParticleTexture(), color: dispCol, transparent: true, opacity: discOp0,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const disc = new THREE.Mesh(this._sparkleDiscGeo, discMat);
    disc.position.y = 0.04;
    grp.add(disc);

    const sparkMat = new THREE.MeshBasicMaterial({
      color: dispCol, transparent: true, opacity: 1.0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const shards = [];
    for (let i = 0; i < nShards; i++) {
      const ang = (i / nShards) * Math.PI * 2 + rand(-0.22, 0.22);
      const rad = compact ? rand(0.42, 0.86) : rand(0.65, 1.35);
      const vy = compact ? rand(1.1, 1.85) : rand(1.65, 2.75);
      const sm = new THREE.Mesh(this._sparkleGeo, sparkMat);
      sm.scale.setScalar(compact ? rand(0.55, 0.92) : rand(0.7, 1.25));
      grp.add(sm);
      shards.push({ m: sm, vx: Math.cos(ang) * rad, vz: Math.sin(ang) * rad, vy, spin: rand(6, 12), baseSc: sm.scale.x });
    }

    this.scene.add(grp);
    const epoch = this._disposeEpoch || 0;
    Tweens.add({
      dur: compact ? 0.48 : 0.68, ease: easeLinear,
      onUpdate: k => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        if (!Number.isFinite(k)) k = 1;
        k = clamp(k, 0, 1);
        ring.scale.setScalar(0.55 + k * (compact ? 1.45 : 2.15));
        ring.position.y = k * (compact ? 0.25 : 0.45);
        ringMat.opacity = ringOp0 * (1 - k);
        disc.scale.setScalar(0.65 + k * (compact ? 0.95 : 1.45));
        discMat.opacity = discOp0 * (1 - k) * (1 - k);
        sparkMat.opacity = clamp(1 - k * k, 0, 1);
        for (const s of shards) {
          s.m.position.set(s.vx * k, 0.12 + s.vy * k - 1.55 * k * k, s.vz * k);
          s.m.rotation.y = k * s.spin;
          s.m.rotation.x = k * s.spin * 0.6;
          s.m.scale.setScalar(s.baseSc * (1 - k * 0.58));
        }
      },
      onDone: () => {
        if ((this._disposeEpoch || 0) !== epoch) return;
        this.scene.remove(grp);
        disposeObject3D(grp);
      },
    });
    return true;
  }

  /** Wave 14/23/78：矿场/灯塔/敌堡占领与奇观参悟纪念碑级垂直胜利光柱 + 地面符文闪烁爆发（100% 复用预热 3 槽共享对象池 -> geoΔ=0, texΔ=0，严守迷雾零透雾与 cb-mode） */
  spawnCaptureRing(x, y, color = 0xfde047) {
    if (!this.built || !this.inBounds(x, y) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[x]?.[y])) return false;
    if (!this._capturePool || !this._capturePool.length) this._initCapturePool();
    const cb = isWorldCbMode();
    const dispCol = mapWorldFxColor(color, cb);
    const slot = this._capturePool[this._captureCursor++ % this._capturePool.length];
    const w = this.tileWorld(x, y);
    slot.grp.position.set(w.x, w.y + 0.12, w.z);
    slot.outerMat.color.setHex(dispCol);
    slot.discMat.color.setHex(dispCol);
    slot.spireMat.color.setHex(dispCol);
    slot.innerMat.color.setHex(dispCol).lerp(_CLICK_CORE_WHITE, 0.48);
    slot.outer.scale.setScalar(0.58);
    slot.outer.position.y = 0.02;
    slot.disc.scale.setScalar(0.76);
    slot.inner.scale.setScalar(0.45);
    slot.inner.position.y = 0.10;
    slot.spire.scale.set(0.56, 0.38, 0.56);
    slot.outerMat.opacity = 0.92;
    slot.discMat.opacity = 0.72;
    slot.innerMat.opacity = 0;
    slot.spireMat.opacity = 0.62;
    slot.maxLife = 0.96;
    slot.life = slot.maxLife;
    slot.grp.visible = true;
    this._lastCaptureRingAt = { x, y, color: dispCol, cbMode: cb, hasSpire: true };
    return true;
  }

  /** Wave 16/32/78：回城术 / 次元之门 / 星界传送门离抵双环星芒空间涟漪特效（3 槽零分配对象池，100% 复用预热共享几何体与贴图 -> +0/+0 GPU 增量，严格迷雾门控与 cb-mode） */
  spawnPortalRipple(gx, gy, color = 0x38bdf8) {
    if (!this.built || !this.inBounds(gx, gy) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[gx]?.[gy])) return false;
    if (!this._portalRipplePool || !this._portalRipplePool.length) {
      this._initPortalRipplePool();
    }
    const cb = isWorldCbMode();
    const slot = this._portalRipplePool[this._portalRippleCursor++ % this._portalRipplePool.length];
    const w = this.tileWorld(gx, gy);
    slot.grp.position.set(w.x, w.y + 0.12, w.z);
    slot.grp.visible = true;
    slot.life = slot.maxLife;
    // 青紫双主色和谐呼应；cb-mode 自动切为 Okabe-Ito 天空蓝 #56B4E9 + 红紫 #CC79A7
    const isVioletPrimary = color === 0xc084fc || color === 0xa855f7 || color === 0xcc79a7;
    const cyanHex = cb ? 0x56b4e9 : (isVioletPrimary ? 0x38bdf8 : color);
    const violetHex = cb ? 0xcc79a7 : (isVioletPrimary ? color : 0xc084fc);
    const dispCol = isVioletPrimary ? violetHex : mapWorldFxColor(color, cb);
    slot.cyanMat.color.setHex(cyanHex);
    slot.violetMat.color.setHex(violetHex);
    slot.coreMat.color.setHex(cyanHex).lerp(this._cTmp.setHex(0xf0f9ff), 0.56);
    slot.poolMat.color.setHex(cyanHex).lerp(this._cTmp.setHex(violetHex), 0.42);
    slot.cyanRing.scale.setScalar(0.55);
    slot.cyanRing.position.y = 0.04;
    slot.cyanMat.opacity = 0.90;
    slot.violetRing.scale.setScalar(0.42);
    slot.violetRing.position.y = 0.10;
    slot.violetRing.rotation.set(0, 0, 0);
    slot.violetMat.opacity = 0.88;
    slot.coreRing.scale.setScalar(0.36);
    slot.coreRing.position.y = 0.12;
    slot.coreMat.opacity = 0.78;
    slot.pool.scale.setScalar(0.72);
    slot.poolMat.opacity = 0.68;
    for (let si = 0; si < slot.sparks.length; si++) {
      const sp = slot.sparks[si];
      sp.mat.color.setHex(si % 2 === 0 ? cyanHex : violetHex);
      sp.mesh.position.set(Math.cos(sp.ang0) * 0.32, 0.14, Math.sin(sp.ang0) * 0.32);
      sp.mesh.scale.setScalar(0.75);
      sp.mat.opacity = 0.92;
    }
    this._lastPortalRippleAt = { x: gx, y: gy, color: dispCol, cyanHex, violetHex, cbMode: cb, dualRing: true, sparks: slot.sparks.length };
    return true;
  }

  /** Wave 33/78：大地图资源/宝箱/矿石/木材/神器拾取星爆光环（4 槽零分配对象池，复用共享几何体与贴图 -> +0/+0 GPU，严格迷雾门控与 cb-mode） */
  spawnPickupSparkle(gx, gy, color = 0xfde047) {
    if (!this.built || !this.inBounds(gx, gy) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[gx]?.[gy])) return false;
    if (!this._pickupSparklePool || !this._pickupSparklePool.length) {
      this._initPickupSparklePool();
    }
    const cb = isWorldCbMode();
    const dispCol = mapWorldFxColor(color, cb);
    const slot = this._pickupSparklePool[this._pickupSparkleCursor++ % this._pickupSparklePool.length];
    const w = this.tileWorld(gx, gy);
    slot.grp.position.set(w.x, w.y + 0.14, w.z);
    slot.grp.visible = true;
    slot.life = slot.maxLife;
    slot.ringMat.color.setHex(dispCol);
    slot.discMat.color.setHex(dispCol).lerp(this._cTmp.setHex(0xffffff), 0.25);
    slot.ring.scale.setScalar(0.32);
    slot.ring.position.y = 0.05;
    slot.ringMat.opacity = 0.94;
    slot.disc.scale.setScalar(0.56);
    slot.discMat.opacity = 0.78;
    for (let mi = 0; mi < slot.motes.length; mi++) {
      const m = slot.motes[mi];
      m.mat.color.setHex(dispCol);
      if (m.bright) m.mat.color.lerp(this._cTmp.setHex(0xffffff), 0.52);
      m.mesh.position.set(Math.cos(m.ang0) * 0.16, 0.14, Math.sin(m.ang0) * 0.16);
      m.mesh.scale.setScalar(0.76);
      m.mat.opacity = 0.96;
    }
    this._lastPickupSparkleAt = { x: gx, y: gy, color: dispCol, cbMode: cb, motes: slot.motes.length };
    return true;
  }

  /** Wave 19/78：AAA RTS 战术地面点击确认涟漪（全复用预热共享 _readyRingGeo / _rippleInnerGeo 池 -> fxGeoΔ=0, fxTexΔ=0，按 walk/interact/combat 意图与 cb-mode Okabe-Ito 着色且严守迷雾零透雾） */
  spawnClickRipple(gx, gy, intent = 'walk') {
    if (!this.built || !this.inBounds(gx, gy) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[gx]?.[gy])) return false;
    if (!this._clickRipplePool || !this._clickRipplePool.length) this._initClickRipplePool();
    const cb = isWorldCbMode();
    const rawHex = intent === 'combat'
      ? 0xef4444
      : intent === 'interact'
        ? 0xfde047
        : (typeof intent === 'number' ? intent : 0x4ade80);
    const colHex = mapWorldFxColor(rawHex, cb);
    const intentName = intent === 'combat' ? 'combat' : (intent === 'interact' ? 'interact' : 'walk');
    const slot = this._clickRipplePool[this._clickRippleCursor++ % this._clickRipplePool.length];
    const w = this.tileWorld(gx, gy);
    slot.grp.position.set(w.x, w.y + 0.10, w.z);
    slot.outerMat.color.setHex(colHex);
    slot.innerMat.color.setHex(colHex).lerp(_CLICK_CORE_WHITE, 0.48);
    slot.outerMat.opacity = 0.92;
    slot.innerMat.opacity = 0.86;
    slot.outer.scale.setScalar(0.42);
    slot.inner.scale.setScalar(1.08);
    slot.maxLife = 0.50;
    slot.life = slot.maxLife;
    slot.grp.visible = true;
    this._lastClickRipple = { x: gx, y: gy, intent: intentName, color: colHex, cbMode: cb };
    return true;
  }

  /** Wave 20/26/78：大地图主题化庆典爆发（支持 'gold' / 'arcane' / 'victory' 与 cb-mode Okabe-Ito；100% 复用 2 槽预热池 -> geoΔ=0, texΔ=0，严守迷雾零透雾） */
  spawnCelebrationBurst(gx, gy, color = null, style = 'gold') {
    if (!this.built || !this.inBounds(gx, gy) || !this.scene) return false;
    if (!this.showcaseMode && this.explored && !(this.explored[gx]?.[gy])) return false;
    if (!this._celebrationPool || !this._celebrationPool.length) this._initCelebrationPool();
    // 兼容两种调用：spawnCelebrationBurst(x, y, 0xffd76b, 'gold') 或 spawnCelebrationBurst(x, y, 'arcane')
    let rawColor = color;
    let rawStyle = style;
    if (typeof color === 'string') {
      rawStyle = color;
      rawColor = null;
    }
    const cb = isWorldCbMode();
    const normStyle = (rawStyle === 'arcane' || rawStyle === 'victory' || rawStyle === 'gold') ? rawStyle : 'gold';
    const THEMES = cb ? {
      gold:    { ground: 0xf0e442, disc: 0xe69f00, ring1: 0xf0e442, ring2: 0xfffbeb, beam: 0xf0e442, sparkA: 0xf0e442, sparkB: 0xffffff, beamMul: 1.00, spinMul: 1.00 },
      arcane:  { ground: 0x56b4e9, disc: 0xcc79a7, ring1: 0x56b4e9, ring2: 0xf0e442, beam: 0x56b4e9, sparkA: 0x56b4e9, sparkB: 0xf0e442, beamMul: 1.08, spinMul: 1.32 },
      victory: { ground: 0xf0e442, disc: 0x0072b2, ring1: 0x56b4e9, ring2: 0xf0e442, beam: 0x56b4e9, sparkA: 0xf0e442, sparkB: 0x56b4e9, beamMul: 1.24, spinMul: 1.15 },
    } : {
      gold:    { ground: 0xffd76b, disc: 0xfbbf24, ring1: 0xfde047, ring2: 0xfffbeb, beam: 0xffd76b, sparkA: 0xfef08a, sparkB: 0xffffff, beamMul: 1.00, spinMul: 1.00 },
      arcane:  { ground: 0x38bdf8, disc: 0x22d3ee, ring1: 0x67e8f9, ring2: 0xfde68a, beam: 0x38bdf8, sparkA: 0x7dd3fc, sparkB: 0xfde68a, beamMul: 1.08, spinMul: 1.32 },
      victory: { ground: 0xf59e0b, disc: 0x3b82f6, ring1: 0xfde047, ring2: 0x93c5fd, beam: 0x60a5fa, sparkA: 0xfde047, sparkB: 0x60a5fa, beamMul: 1.24, spinMul: 1.15 },
    };
    const th = THEMES[normStyle];
    const hasCustomColor = typeof rawColor === 'number' && Number.isFinite(rawColor);
    const mappedCustom = hasCustomColor ? mapWorldFxColor(rawColor, cb) : null;
    const primaryCol = hasCustomColor ? mappedCustom : th.ground;
    const slot = this._celebrationPool[this._celebrationCursor++ % this._celebrationPool.length];
    const w = this.tileWorld(gx, gy);
    slot.grp.position.set(w.x, w.y + 0.12, w.z);
    slot.groundMat.color.setHex(primaryCol);
    slot.discMat.color.setHex(hasCustomColor && normStyle === 'gold' ? mappedCustom : th.disc);
    slot.ring1Mat.color.setHex(hasCustomColor && normStyle === 'gold' ? mappedCustom : th.ring1);
    slot.beamMat.color.setHex(hasCustomColor && normStyle === 'gold' ? mappedCustom : th.beam);
    if (hasCustomColor && normStyle === 'gold') {
      slot.ring2Mat.color.setHex(mappedCustom).lerp(_CLICK_CORE_WHITE, 0.48);
      slot.sparkMat.color.setHex(mappedCustom).lerp(_CLICK_CORE_WHITE, 0.56);
      if (slot.sparkMat2) slot.sparkMat2.color.setHex(mappedCustom).lerp(_CLICK_CORE_WHITE, 0.28);
    } else {
      slot.ring2Mat.color.setHex(th.ring2);
      slot.sparkMat.color.setHex(th.sparkA);
      if (slot.sparkMat2) slot.sparkMat2.color.setHex(th.sparkB);
    }
    slot.style = normStyle;
    slot.beamMul = th.beamMul;
    slot.spinMul = th.spinMul;
    slot.groundRing.scale.setScalar(0.55);
    slot.glowDisc.scale.setScalar(0.85);
    slot.ascendRing1.scale.setScalar(0.65);
    slot.ascendRing1.position.y = 0.08;
    slot.ascendRing2.scale.setScalar(0.48);
    slot.ascendRing2.position.y = 0.12;
    slot.beam.scale.set(0.85, 0.45 * th.beamMul, 0.85);
    slot.groundMat.opacity = 0.94;
    slot.discMat.opacity = 0.72;
    slot.ring1Mat.opacity = 0.90;
    slot.ring2Mat.opacity = 0.0;
    slot.beamMat.opacity = 0.52;
    slot.sparkMat.opacity = 0.95;
    if (slot.sparkMat2) slot.sparkMat2.opacity = 0.95;
    for (const sp of slot.sparks) {
      sp.mesh.position.set(Math.cos(sp.ang0) * 0.35, 0.18, Math.sin(sp.ang0) * 0.35);
      sp.mesh.scale.setScalar(1.0);
    }
    slot.maxLife = normStyle === 'victory' ? 1.28 : 1.15;
    slot.life = slot.maxLife;
    slot.grp.visible = true;
    this._lastCelebrationBurst = { x: gx, y: gy, color: primaryCol, style: normStyle, cbMode: cb };
    return true;
  }

  /** Wave 49：零分配、零显存增量的植被/树冠/草簇 GPU 空间行进风浪微摇着色器挂钩（严格乘以 wAlive 严守 _veg 迷雾零泄漏，共享 customProgramCacheKey） */
  _applyFoliageWindSway(mat, amp = 0.036, phase = 0.0) {
    if (!mat) return mat;
    if (!this._foliageWindUniforms) {
      this._foliageWindUniforms = {
        uWindTime: { value: 0 },
        uWindDir: { value: new THREE.Vector2(Math.cos(0.36), Math.sin(0.36)) },
        uWindGust: { value: 1.0 },
      };
      this._foliageWindGpuCount = 0;
    }
    const sharedU = this._foliageWindUniforms;
    mat.userData.foliageWindSway = { amp, phase };
    mat.customProgramCacheKey = () => 'foliage-wind-sway-v1';
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uWindTime = sharedU.uWindTime;
      shader.uniforms.uWindDir = sharedU.uWindDir;
      shader.uniforms.uWindGust = sharedU.uWindGust;
      shader.uniforms.uWindAmp = { value: amp };
      shader.uniforms.uWindPhase = { value: phase };
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uWindTime;
          uniform vec2 uWindDir;
          uniform float uWindGust;
          uniform float uWindAmp;
          uniform float uWindPhase;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 wColX = instanceMatrix[0].xyz;
            vec3 wColZ = instanceMatrix[2].xyz;
            float wSc = length(wColX);
            float wAlive = step(0.001, wSc);
            vec3 wOrig = instanceMatrix[3].xyz;
            float wHash = fract(sin(dot(wOrig.xz, vec2(12.9898, 78.233))) * 43758.5453);
            float wWave = uWindTime * 1.65 - dot(wOrig.xz, uWindDir) * 0.28 + uWindPhase + wHash * 1.9;
            float wMain = (sin(wWave) * 0.72 + sin(wWave * 2.15 + 0.65) * 0.28) * uWindGust;
            float wFlut = cos(wWave * 1.43 + position.y * 2.2) * 0.28 * uWindGust;
            float wHeight = clamp(position.y + 0.42, 0.12, 1.35);
            vec2 wDisp = (uWindDir * wMain + vec2(-uWindDir.y, uWindDir.x) * wFlut) * uWindAmp * wHeight * wAlive;
            float wInvSc = wAlive / max(wSc, 0.001);
            float wInvSc2 = wInvSc * wInvSc;
            transformed.x += dot(wDisp, wColX.xz) * wInvSc2;
            transformed.z += dot(wDisp, wColZ.xz) * wInvSc2;
          #endif`
        );
    };
    this._foliageWindGpuCount = (this._foliageWindGpuCount || 0) + 1;
    return mat;
  }

  buildVegetation() {
    // Wave 5 商业级生态植被系统：
    // 1) 四层错角雕塑针叶古松 + 2) 四簇不对称绘本阔叶橡树 + 3) 焦土/龙巢焦枯枯木与炽热余烬玄武岩簇
    // 4) 峻峭雪顶山峰与礁石 + 5) 皇家驿道 3D 倒角青苔石板砖与路口木制路标 + 6) 动态闪烁海岸拍岸浪花带
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const isAshen = scDef.biome === 'ashen';
    const isHighland = scDef.biome === 'highland';
    const isSkirmish = this.scenario === 'skirmish';
    const bx = this.bossPos ? this.bossPos.x : -999;
    const by = this.bossPos ? this.bossPos.y : -999;

    const pineSpots = [];
    const oakSpots = [];
    const deadwoodSpots = [];
    const basaltSpots = [];
    const rockTiles = [];

    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      const t = this.type[x][y];
      const dBoss = Math.hypot(x - bx, y - by);
      const isVolcanicZone = isAshen || (this.bossPos && dBoss <= 5.5);
      if (t === 'forest') {
        const n = randInt(2, 3);
        for (let k = 0; k < n; k++) {
          if (isVolcanicZone) {
            if (Math.random() < 0.62) deadwoodSpots.push([x, y]);
            else basaltSpots.push([x, y]);
          } else {
            if (Math.random() < 0.66) pineSpots.push([x, y]);
            else oakSpots.push([x, y]);
          }
        }
      } else if (t === 'grass' && this.bossPos && dBoss >= 2.2 && dBoss <= 4.8 && !this.pathTiles.has(key(x, y))) {
        // 仅在内陆干燥焦土（非临海狭窄半岛）边缘点缀焦枯枯木与余烬玄武岩簇，杜绝滑落水面
        const nearSea = this.type[x - 1]?.[y] === 'water' || this.type[x + 1]?.[y] === 'water' ||
          this.type[x]?.[y - 1] === 'water' || this.type[x]?.[y + 1] === 'water';
        if (!nearSea) {
          if (Math.random() < 0.22) deadwoodSpots.push([x, y, true]);
          else if (Math.random() < 0.30) basaltSpots.push([x, y, true]);
        }
      }
      if (t === 'mountain') rockTiles.push([x, y]);
    }

    const dummy = new THREE.Object3D();
    this._veg = this._veg || [];
    this._windSwayMeshes = [];
    this._volcanicEmberMats = [];
    const applyFoliageWindSway = (mat, amp, phase) => this._applyFoliageWindSway(mat, amp, phase);
    // 精准贴地采样辅助：将随机偏心坐标贴合 2× 细分坡面高度，临海防滑出岸坡悬浮在水面上
    const groundAt = (x, y, ox, oz) => {
      const w = this.tileWorld(x, y);
      let px = ox, pz = oz;
      let gy = this.sampleVh(clamp(px / TILE + MW / 2, 0, MW), clamp(pz / TILE + MH / 2, 0, MH));
      if (gy < -0.22) {
        px = w.x + (px - w.x) * 0.25;
        pz = w.z + (pz - w.z) * 0.25;
        gy = this.sampleVh(clamp(px / TILE + MW / 2, 0, MW), clamp(pz / TILE + MH / 2, 0, MH));
      }
      if (gy < -0.22) { px = w.x; pz = w.z; gy = w.y; }
      return { x: px, y: gy, z: pz };
    };

    // 1) 四层错角雕塑针叶古松（单批次四层顶点色合并树冠 + 盘根树皮干：5->2 InstancedMesh，阴影 3->1，面数降 67%）
    if (pineSpots.length) {
      const nP = pineSpots.length;
      const pineBark = makeEnvBarkTextures('pine');
      const pineFoliage = makeEnvFoliageTextures('pine');
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0xc29e80, map: pineBark.map, bumpMap: pineBark.bumpMap, bumpScale: 0.045,
        roughness: 0.88, metalness: 0.02, envMapIntensity: 0.35,
      });
      const pineCanopyMat = applyFoliageWindSway(new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: pineFoliage.map, bumpMap: pineFoliage.bumpMap, bumpScale: 0.035,
        roughness: 0.85, metalness: 0.02, envMapIntensity: 0.35,
      }), 0.038, 0.45);
      const trunk = new THREE.InstancedMesh(makeGnarledTrunkGeo(0.072, 0.178, 0.84, 6, 0.36, 'pine'), trunkMat, nP);
      const canopy = new THREE.InstancedMesh(makeMergedPineCanopyGeo(isHighland), pineCanopyMat, nP);
      canopy.castShadow = true;
      trunk.castShadow = false;
      const lc = new THREE.Color();
      const tileOf = new Int32Array(nP * 2);
      pineSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.86, 1.44);
        const g = groundAt(x, y, w.x + rand(-0.72, 0.72), w.z + rand(-0.72, 0.72));
        const ox = g.x, oy = g.y, oz = g.z;
        const rotY = rand(0, Math.PI * 2);
        const leanX = rand(-0.055, 0.055), leanZ = rand(-0.055, 0.055);

        dummy.scale.setScalar(sc);
        dummy.rotation.set(leanX, rotY, leanZ);
        dummy.position.set(ox, oy + 0.38 * sc, oz);
        dummy.updateMatrix();
        trunk.setMatrixAt(idx, dummy.matrix);

        dummy.rotation.set(leanX + rand(-0.03, 0.03), rotY, leanZ + rand(-0.03, 0.03));
        dummy.position.set(ox, oy + 0.74 * sc, oz);
        dummy.scale.set(sc * rand(0.96, 1.06), sc, sc * rand(0.96, 1.06));
        dummy.updateMatrix();
        canopy.setMatrixAt(idx, dummy.matrix);

        const hJit = (isHighland ? 0.048 : 0.0) + rand(-0.016, 0.016);
        const sJit = (isHighland ? -0.10 : 0.0) + rand(-0.04, 0.04);
        const lJit = (isHighland ? 0.018 : 0.0) + rand(-0.020, 0.024);
        canopy.setColorAt(idx, lc.setHex(0x4fa65e).offsetHSL(hJit, sJit, lJit));
        tileOf[idx * 2] = x; tileOf[idx * 2 + 1] = y;
      });
      canopy.instanceColor.needsUpdate = true;
      this.scene.add(trunk, canopy);
      this._windSwayMeshes.push({ mesh: canopy, amp: 0.036, speed: 1.32, phase: 0.45 });
      this._veg.push({
        meshes: [trunk, canopy], tileOf,
        base: [trunk.instanceMatrix.array.slice(), canopy.instanceMatrix.array.slice()],
      });
    }

    // 2) 四簇不对称复合多团雕塑阔叶橡树（单批次合并顶点色树冠 + 分叉盘根主干：5->2 InstancedMesh，阴影 3->1，面数降 62%）
    if (oakSpots.length) {
      const nO = oakSpots.length;
      const oakBark = makeEnvBarkTextures('oak');
      const oakFoliage = makeEnvFoliageTextures('neutral');
      const oTrunk = new THREE.InstancedMesh(
        makeGnarledTrunkGeo(0.105, 0.215, 0.88, 6, 0.42, 'oak'),
        new THREE.MeshStandardMaterial({
          color: 0xb29274, map: oakBark.map, bumpMap: oakBark.bumpMap, bumpScale: 0.045,
          roughness: 0.89, metalness: 0.02, envMapIntensity: 0.35,
        }), nO
      );
      const oCanopy = new THREE.InstancedMesh(
        makeMergedOakCanopyGeo(),
        applyFoliageWindSway(new THREE.MeshStandardMaterial({
          color: 0xffffff, vertexColors: true, map: oakFoliage.map, bumpMap: oakFoliage.bumpMap, bumpScale: 0.035,
          roughness: 0.85, metalness: 0.02, envMapIntensity: 0.35,
        }), 0.034, 0.65), nO
      );
      oCanopy.castShadow = true;
      oTrunk.castShadow = false;
      const oc = new THREE.Color();
      const tileOf = new Int32Array(nO * 2);
      oakSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.84, 1.32);
        const g = groundAt(x, y, w.x + rand(-0.7, 0.7), w.z + rand(-0.7, 0.7));
        const ox = g.x, oy = g.y, oz = g.z;
        const ang = rand(0, Math.PI * 2);
        const tiltX = rand(-0.10, 0.10), tiltZ = rand(-0.10, 0.10);

        dummy.rotation.set(tiltX, ang, tiltZ);
        dummy.scale.setScalar(sc);
        dummy.position.set(ox, oy + 0.40 * sc, oz);
        dummy.updateMatrix();
        oTrunk.setMatrixAt(idx, dummy.matrix);

        const topX = ox + tiltZ * -0.45 * sc;
        const topZ = oz + tiltX * 0.45 * sc;
        dummy.rotation.set(rand(-0.10, 0.10), ang, rand(-0.10, 0.10));
        dummy.position.set(topX, oy + 0.94 * sc, topZ);
        dummy.scale.set(sc * rand(0.96, 1.06), sc, sc * rand(0.96, 1.06));
        dummy.updateMatrix();
        oCanopy.setMatrixAt(idx, dummy.matrix);

        const hJit = (isHighland ? -0.028 : 0.0) + rand(-0.020, 0.020);
        const sJit = rand(-0.04, 0.04);
        const lJit = rand(-0.022, 0.022);
        if (isSkirmish && idx % 3 === 0) {
          oCanopy.setColorAt(idx, oc.setHex(0xe8c256).offsetHSL(rand(-0.015, 0.015), sJit, lJit + 0.01));
        } else {
          oCanopy.setColorAt(idx, oc.setHex(0x72b855).offsetHSL(hJit, sJit, lJit + 0.008));
        }
        tileOf[idx * 2] = x; tileOf[idx * 2 + 1] = y;
      });
      oCanopy.instanceColor.needsUpdate = true;
      this.scene.add(oTrunk, oCanopy);
      this._windSwayMeshes.push({ mesh: oCanopy, amp: 0.032, speed: 1.12, phase: 0.65 });
      this._veg.push({
        meshes: [oTrunk, oCanopy], tileOf,
        base: [oTrunk.instanceMatrix.array.slice(), oCanopy.instanceMatrix.array.slice()],
      });
    }

    // 2b) 火山/焦土/黑龙巢穴专属植被：合并枯木主干+双焦枝单网格 InstancedMesh + 灼热余烬裂隙（全注册进 _veg 迷雾联动）
    if (deadwoodSpots.length) {
      const nD = deadwoodSpots.length;
      const charredBark = makeEnvBarkTextures('charred');
      const charredMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: charredBark.map, bumpMap: charredBark.bumpMap, bumpScale: 0.048,
        roughness: 0.89, metalness: 0.04, envMapIntensity: 0.36,
      });
      const cinderMat  = new THREE.MeshStandardMaterial({ color: 0xff7b24, emissive: 0xff3b08, emissiveIntensity: 0.95, roughness: 0.38, metalness: 0.05 });
      this._volcanicEmberMats.push(cinderMat);
      const dwB1 = makeCrookedBranchGeo(0.84, 0.070, 0.014, 1);
      dwB1.rotateZ(-0.44); dwB1.rotateX(0.56); dwB1.rotateY(0.6); dwB1.translate(0.24, 0.40, 0.04);
      const dwClusterGeo = mergeStaticGeos([makeCharredDeadwoodGeo(0.055, 0.195, 1.38), dwB1]);
      const dwTrunk   = new THREE.InstancedMesh(dwClusterGeo, charredMat, nD);
      const dwEmber   = new THREE.InstancedMesh(makeDeadwoodEmberFissureGeo(), cinderMat, nD);
      dwTrunk.castShadow = true;
      const dc = new THREE.Color();
      const dTileOf = new Int32Array(nD * 2);
      deadwoodSpots.forEach(([x, y, edgeOnly], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.84, 1.38);
        const rawX = edgeOnly ? (w.x + (Math.random() < 0.5 ? -1 : 1) * rand(0.42, 0.66)) : (w.x + rand(-0.68, 0.68));
        const rawZ = edgeOnly ? (w.z + (Math.random() < 0.5 ? -1 : 1) * rand(0.42, 0.66)) : (w.z + rand(-0.68, 0.68));
        const g = groundAt(x, y, rawX, rawZ);
        const ox = g.x, oy = g.y, oz = g.z;
        const rotY = rand(0, Math.PI * 2);
        const leanX = rand(-0.14, 0.14), leanZ = rand(-0.14, 0.14);

        dummy.scale.setScalar(sc);
        dummy.rotation.set(leanX, rotY, leanZ);
        dummy.position.set(ox, oy + 0.64 * sc, oz);
        dummy.updateMatrix();
        dwTrunk.setMatrixAt(idx, dummy.matrix);
        dwTrunk.setColorAt(idx, dc.setHex(0x9a887e).offsetHSL(0, 0, rand(-0.025, 0.04)));

        // 紧贴树干内凹的折裂暗燃余烬缝（与枯木 S 弯贴合）
        dummy.rotation.set(leanX, rotY, leanZ);
        dummy.position.set(ox + Math.cos(rotY) * 0.026 * sc, oy + 0.46 * sc, oz + Math.sin(rotY) * 0.026 * sc);
        dummy.scale.set(sc * 0.92, sc * 1.02, sc * 1.05);
        dummy.updateMatrix();
        dwEmber.setMatrixAt(idx, dummy.matrix);

        dTileOf[idx * 2] = x; dTileOf[idx * 2 + 1] = y;
      });
      dwTrunk.instanceColor.needsUpdate = true;
      this.scene.add(dwTrunk, dwEmber);
      this._veg.push({
        meshes: [dwTrunk, dwEmber], tileOf: dTileOf,
        base: [
          dwTrunk.instanceMatrix.array.slice(),
          dwEmber.instanceMatrix.array.slice(),
        ],
      });
    }

    // 2c) 火山/焦土/龙巢雕塑六棱玄武岩柱簇（主柱+双侧柱合一单网格 InstancedMesh + 蜿蜒熔岩裂缝，全注册进 _veg 迷雾联动）
    const basaltCliff = makeEnvCliffTextures('basalt');
    const graniteCliff = makeEnvCliffTextures('granite');
    if (basaltSpots.length) {
      const nBa = basaltSpots.length;
      const basaltMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: basaltCliff.map, bumpMap: basaltCliff.bumpMap, bumpScale: 0.055,
        roughness: 0.78, metalness: 0.14, envMapIntensity: 0.38,
      });
      const veinMat   = new THREE.MeshStandardMaterial({ color: 0xff8a2b, emissive: 0xff3d0a, emissiveIntensity: 1.15, roughness: 0.32, metalness: 0.06 });
      this._volcanicEmberMats.push(veinMat);
      const bS1 = makeBasaltColumnGeo(0.08, 0.155, 0.66, -0.45);
      bS1.rotateZ(-0.22); bS1.rotateX(0.28); bS1.rotateY(1.1); bS1.translate(0.22, -0.10, 0.0);
      const bS2 = makeBasaltColumnGeo(0.075, 0.145, 0.54, 0.40);
      bS2.scale(0.92, 0.92, 0.92); bS2.rotateZ(0.25); bS2.rotateX(-0.26); bS2.rotateY(3.4); bS2.translate(-0.18, -0.14, -0.08);
      const bClusterGeo = mergeStaticGeos([makeBasaltColumnGeo(0.11, 0.21, 0.88, 0.52), bS1, bS2]);
      const bCore = new THREE.InstancedMesh(bClusterGeo, basaltMat, nBa);
      const bVein = new THREE.InstancedMesh(makeLavaSeamVeinGeo(0.56), veinMat, nBa);
      bCore.castShadow = true;
      const bc = new THREE.Color();
      const bTileOf = new Int32Array(nBa * 2);
      basaltSpots.forEach(([x, y, edgeOnly], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.82, 1.36);
        const rawX = edgeOnly ? (w.x + (Math.random() < 0.5 ? -1 : 1) * rand(0.42, 0.66)) : (w.x + rand(-0.66, 0.66));
        const rawZ = edgeOnly ? (w.z + (Math.random() < 0.5 ? -1 : 1) * rand(0.42, 0.66)) : (w.z + rand(-0.66, 0.66));
        const g = groundAt(x, y, rawX, rawZ);
        const ox = g.x, oy = g.y, oz = g.z;
        const ang = rand(0, Math.PI * 2);

        dummy.rotation.set(rand(-0.14, 0.14), ang, rand(-0.14, 0.14));
        dummy.position.set(ox, oy + 0.36 * sc, oz);
        dummy.scale.set(sc, sc * rand(0.9, 1.25), sc);
        dummy.updateMatrix();
        bCore.setMatrixAt(idx, dummy.matrix);
        bCore.setColorAt(idx, bc.setHex(0x807288).offsetHSL(0, 0, rand(-0.02, 0.04)));

        // 嵌入六棱玄武岩柱缝间的折裂熔岩脉
        dummy.rotation.set(rand(-0.18, 0.18), ang + 0.55, rand(-0.18, 0.18));
        dummy.position.set(ox + Math.cos(ang + 0.55) * 0.048 * sc, oy + 0.30 * sc, oz + Math.sin(ang + 0.55) * 0.048 * sc);
        dummy.scale.set(sc * 0.85, sc * 1.05, sc * 1.05);
        dummy.updateMatrix();
        bVein.setMatrixAt(idx, dummy.matrix);

        bTileOf[idx * 2] = x; bTileOf[idx * 2 + 1] = y;
      });
      bCore.instanceColor.needsUpdate = true;
      this.scene.add(bCore, bVein);
      this._veg.push({
        meshes: [bCore, bVein], tileOf: bTileOf,
        base: [
          bCore.instanceMatrix.array.slice(),
          bVein.instanceMatrix.array.slice(),
        ],
      });
    }

    // 3) Wave 6 + AAA 雕塑分层峻峰山脉群（主峰+侧副峰+双麓碎石合一单网格 + 指状冰川雪冠/熔岩裂脉 -> 4 象限仅 8 网格零降质！）
    if (rockTiles.length) {
      const alpineMountains = [];
      const volcanicMountains = [];
      for (const [x, y] of rockTiles) {
        const dBoss = Math.hypot(x - bx, y - by);
        if (isAshen || (this.bossPos && dBoss <= 7.5)) volcanicMountains.push([x, y]);
        else alpineMountains.push([x, y]);
      }

      // 3a) 高山花岗/板岩双峰群 + 冰川指状皑雪帽（合并主峰+侧峰+双碎石为单 InstancedMesh）
      if (alpineMountains.length) {
        const nA = alpineMountains.length;
        const snowTex = makeEnvSnowTextures();
        const aSide = makeSingleSideCragGeo(0.72, 1.56, false);
        aSide.scale(0.86, 0.88, 0.86); aSide.rotateY(2.55); aSide.translate(-0.16, -0.24, 0.54);
        const aTal1 = makeTalusBoulderGeo(0.38);
        aTal1.scale(1.0, 0.72, 0.96); aTal1.rotateY(1.2); aTal1.translate(-0.56, -0.44, -0.42);
        const alpineClusterGeo = mergeStaticGeos([
          makeStratifiedCragGeo(1.06, 2.45, 7, 2, 0.26, false),
          aSide, aTal1,
        ]);
        const mMainPeak = new THREE.InstancedMesh(
          alpineClusterGeo,
          new THREE.MeshStandardMaterial({
            color: 0xffffff, map: graniteCliff.map, bumpMap: graniteCliff.bumpMap, bumpScale: 0.055,
            roughness: 0.89, metalness: 0.04, envMapIntensity: 0.34,
          }), nA
        );
        const alpineSnowCapMat = new THREE.MeshStandardMaterial({
          color: isHighland ? 0xf2f7fc : 0xebf2f8,
          map: snowTex.map,
          bumpMap: snowTex.bumpMap,
          bumpScale: 0.032,
          emissive: 0x000000,
          emissiveIntensity: 0,
          roughness: 0.76,
          metalness: 0.02,
          envMapIntensity: 0.34,
        });
        this._alpineSnowCapMat = alpineSnowCapMat;
        const mSnowCap = new THREE.InstancedMesh(
          makeSnowCapGeo(0.55, 1.04, 7),
          alpineSnowCapMat, nA
        );
        mMainPeak.castShadow = true;
        const mc1 = new THREE.Color();
        const aTileOf = new Int32Array(nA * 2);
        this._snowPeakPositions = [];
        alpineMountains.forEach(([x, y], idx) => {
          const w = this.tileWorld(x, y);
          const sc = rand(0.80, 1.32);
          const sy = sc * rand(0.90, 1.24);
          const ox = w.x + rand(-0.20, 0.20), oz = w.z + rand(-0.20, 0.20);
          const ry = rand(0, Math.PI * 2);

          // 主峰群（主峰 + 侧翼副峰 + 双麓碎石一体化合批）
          const peakRx = rand(-0.04, 0.04), peakRz = rand(-0.04, 0.04);
          const peakSz = sc * rand(0.92, 1.08);
          dummy.rotation.set(peakRx, ry, peakRz);
          dummy.scale.set(sc, sy, peakSz);
          dummy.position.set(ox, w.y + 0.56 * sy, oz);
          dummy.updateMatrix();
          mMainPeak.setMatrixAt(idx, dummy.matrix);
          mMainPeak.setColorAt(idx, mc1.setHex(idx % 2 === 0 ? 0x8e96a0 : 0x7d8692).offsetHSL(0, 0, rand(-0.03, 0.04)));

          // 高峰向阳指状冰川皑雪冠（与主峰共享精准倾角与比例，零岩棱透穿）
          if (sy > 0.88) {
            dummy.rotation.set(peakRx, ry, peakRz);
            dummy.position.set(ox, w.y + 1.24 * sy, oz);
            dummy.scale.set(sc * 1.0, sy * 1.0, peakSz);
            dummy.updateMatrix();
            mSnowCap.setMatrixAt(idx, dummy.matrix);
            this._snowPeakPositions.push({ tx: x, ty: y, wx: ox + Math.cos(ry) * 0.02 * sc, wy: w.y + 1.72 * sy, wz: oz - Math.sin(ry) * 0.02 * sc });
          } else {
            dummy.scale.set(0, 0, 0);
            dummy.updateMatrix();
            mSnowCap.setMatrixAt(idx, dummy.matrix);
          }

          aTileOf[idx * 2] = x; aTileOf[idx * 2 + 1] = y;
        });
        mMainPeak.instanceColor.needsUpdate = true;
        this.scene.add(mMainPeak, mSnowCap);
        this._veg.push({
          meshes: [mMainPeak, mSnowCap], tileOf: aTileOf,
          base: [
            mMainPeak.instanceMatrix.array.slice(),
            mSnowCap.instanceMatrix.array.slice(),
          ],
        });
      }

      // 3b) 焦土剧本与黑龙巢穴周边：六棱玄武岩火山尖峰群（主峰+侧峰+双碎石合一）+ 灼热熔岩裂脉
      if (volcanicMountains.length) {
        const nV = volcanicMountains.length;
        const vSide = makeSingleSideCragGeo(0.68, 1.64, true);
        vSide.scale(0.86, 0.88, 0.86); vSide.rotateY(2.0); vSide.translate(-0.22, -0.24, 0.50);
        const vTal1 = makeTalusBoulderGeo(0.38);
        vTal1.scale(1.0, 0.72, 0.96); vTal1.rotateY(1.1); vTal1.translate(-0.56, -0.46, -0.40);
        const volcanicClusterGeo = mergeStaticGeos([
          makeStratifiedCragGeo(0.98, 2.55, 7, 2, 0.30, true),
          vSide, vTal1,
        ]);
        const vMainSpire = new THREE.InstancedMesh(
          volcanicClusterGeo,
          new THREE.MeshStandardMaterial({
            color: 0xffffff, map: basaltCliff.map, bumpMap: basaltCliff.bumpMap, bumpScale: 0.055,
            roughness: 0.78, metalness: 0.14, envMapIntensity: 0.38,
          }), nV
        );
        const vMagmaMat = new THREE.MeshStandardMaterial({
          color: 0xff822e, emissive: 0xff3b08, emissiveIntensity: 1.18,
          roughness: 0.32, metalness: 0.06, envMapIntensity: 0.35,
        });
        this._volcanicEmberMats.push(vMagmaMat);
        const vMagmaVein = new THREE.InstancedMesh(makeLavaSeamVeinGeo(1.78), vMagmaMat, nV);
        vMainSpire.castShadow = true;
        const vc = new THREE.Color();
        const vTileOf = new Int32Array(nV * 2);
        volcanicMountains.forEach(([x, y], idx) => {
          const w = this.tileWorld(x, y);
          const sc = rand(0.80, 1.32);
          const sy = sc * rand(0.94, 1.28);
          const ox = w.x + rand(-0.20, 0.20), oz = w.z + rand(-0.20, 0.20);
          const ry = rand(0, Math.PI * 2);

          dummy.rotation.set(rand(-0.06, 0.06), ry, rand(-0.06, 0.06));
          dummy.scale.set(sc, sy, sc * rand(0.90, 1.08));
          dummy.position.set(ox, w.y + 0.58 * sy, oz);
          dummy.updateMatrix();
          vMainSpire.setMatrixAt(idx, dummy.matrix);
          vMainSpire.setColorAt(idx, vc.setHex(idx % 2 === 0 ? 0x76687a : 0x6a5d6e).offsetHSL(0, 0, rand(-0.015, 0.035)));

          // 纤细有机熔岩裂纹带（严格沿山脚至峰脊方向向量贴合黑曜岩锥面，绝不悬空外翘）
          const mAng = ry + 0.8;
          const bxM = ox + Math.cos(mAng) * 0.54 * sc;
          const bzM = oz + Math.sin(mAng) * 0.54 * sc;
          const byM = w.y + 0.06 * sy;
          const txM = ox + Math.cos(mAng) * 0.05 * sc;
          const tzM = oz + Math.sin(mAng) * 0.05 * sc;
          const tyM = w.y + 1.54 * sy;
          _TMP_VEC.set(txM - bxM, tyM - byM, tzM - bzM).normalize();
          dummy.quaternion.setFromUnitVectors(_UP_AXIS, _TMP_VEC);
          dummy.scale.set(sc * 0.72, sy * 0.84, sc * 0.72);
          dummy.position.set((bxM + txM) * 0.5, (byM + tyM) * 0.5, (bzM + tzM) * 0.5);
          dummy.updateMatrix();
          vMagmaVein.setMatrixAt(idx, dummy.matrix);

          vTileOf[idx * 2] = x; vTileOf[idx * 2 + 1] = y;
        });
        vMainSpire.instanceColor.needsUpdate = true;
        this.scene.add(vMainSpire, vMagmaVein);
        this._veg.push({
          meshes: [vMainSpire, vMagmaVein], tileOf: vTileOf,
          base: [
            vMainSpire.instanceMatrix.array.slice(),
            vMagmaVein.instanceMatrix.array.slice(),
          ],
        });
      }
    }

    // 4) 海岸风化礁石群（细分倒角花岗岩礁石 + PBR岩壁凹凸贴图，已纳入战争迷雾联动）
    const shoreRocks = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      if (this.type[x][y] !== 'grass') continue;
      if (this.pathTiles.has(key(x, y))) continue;
      const nearWater = this.type[x - 1][y] === 'water' || this.type[x + 1][y] === 'water' ||
        this.type[x][y - 1] === 'water' || this.type[x][y + 1] === 'water';
      if (nearWater && Math.random() < 0.24) shoreRocks.push([x, y]);
    }
    if (shoreRocks.length) {
      const nS = shoreRocks.length;
      const sRock = new THREE.InstancedMesh(
        makeTalusBoulderGeo(0.32),
        new THREE.MeshStandardMaterial({
          color: 0xa2a49c, map: graniteCliff.map, bumpMap: graniteCliff.bumpMap, bumpScale: 0.052,
          roughness: 0.88, metalness: 0.03, envMapIntensity: 0.34,
        }), nS
      );
      const sTileOf = new Int32Array(nS * 2);
      shoreRocks.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        dummy.position.set(w.x + rand(-0.68, 0.68), w.y + 0.04, w.z + rand(-0.68, 0.68));
        dummy.scale.set(rand(0.7, 1.35), rand(0.45, 0.85), rand(0.7, 1.35));
        dummy.rotation.set(rand(0, 2), rand(0, 3), rand(0, 2));
        dummy.updateMatrix();
        sRock.setMatrixAt(idx, dummy.matrix);
        sTileOf[idx * 2] = x; sTileOf[idx * 2 + 1] = y;
      });
      this.scene.add(sRock);
      this._veg.push({ meshes: [sRock], tileOf: sTileOf, base: [sRock.instanceMatrix.array.slice()] });
    }

    // 5) 奇幻草甸野花簇（明快田园点彩，焦土地貌自动跳过，已纳入战争迷雾联动）
    const scBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome;
    if (scBiome !== 'ashen') {
      const flowerSpots = [];
      for (let x = 3; x < MW - 3; x++) for (let y = 3; y < MH - 3; y++) {
        if (this.type[x][y] !== 'grass' || this.pathTiles.has(key(x, y))) continue;
        if (Math.random() < 0.28) {
          flowerSpots.push([x, y]);
          if (Math.random() < 0.45) flowerSpots.push([x, y]);
        }
      }
      if (flowerSpots.length) {
        const nF = flowerSpots.length;
        const flMat = applyFoliageWindSway(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90, metalness: 0.0, envMapIntensity: 0.16, side: THREE.DoubleSide }), 0.030, 0.50);
        const flMesh = new THREE.InstancedMesh(
          makeWildflowerClusterGeo(),
          flMat,
          nF
        );
        this._flowerMats = this._flowerMats || [];
        this._flowerMats.push(flMat);
        const fPalette = [0xdac97e, 0xd6d0bc, 0xd49ab8, 0xb3a5d9, 0xd4bb68];
        const fc = new THREE.Color();
        const fTileOf = new Int32Array(nF * 2);
        flowerSpots.forEach(([x, y], idx) => {
          const w = this.tileWorld(x, y);
          dummy.position.set(w.x + rand(-0.78, 0.78), w.y + 0.08, w.z + rand(-0.78, 0.78));
          dummy.scale.set(rand(0.8, 1.35), rand(0.6, 1.05), rand(0.8, 1.35));
          dummy.rotation.set(0, rand(0, Math.PI * 2), 0);
          dummy.updateMatrix();
          flMesh.setMatrixAt(idx, dummy.matrix);
          flMesh.setColorAt(idx, fc.setHex(fPalette[idx % fPalette.length]));
          fTileOf[idx * 2] = x; fTileOf[idx * 2 + 1] = y;
        });
        flMesh.instanceColor.needsUpdate = true;
        this.scene.add(flMesh);
        this._veg.push({ meshes: [flMesh], tileOf: fTileOf, base: [flMesh.instanceMatrix.array.slice()] });
      }
    }

    // 6) 黑龙巢穴周边火山熔岩裂缝余烬（半径 <= 3.5 格，严格纳入 _veg 迷雾联动，绝不透雾泄漏！）
    if (this.bossPos) {
      const bx = this.bossPos.x, by = this.bossPos.y;
      const lavaSpots = [];
      for (let x = Math.max(2, bx - 4); x <= Math.min(MW - 3, bx + 4); x++) {
        for (let y = Math.max(2, by - 4); y <= Math.min(MH - 3, by + 4); y++) {
          if (x === bx && y === by) continue;
          if (this.type[x][y] === 'water') continue;
          const d = Math.hypot(x - bx, y - by);
          if (d <= 3.5 && Math.random() < (d < 2.2 ? 0.65 : 0.38)) lavaSpots.push([x, y]);
        }
      }
      if (lavaSpots.length) {
        const nL = lavaSpots.length;
        const fissureMat = new THREE.MeshStandardMaterial({ color: 0x241918, roughness: 0.92, metalness: 0.08, envMapIntensity: 0.25 });
        const emberMat = new THREE.MeshStandardMaterial({ color: 0xff822e, emissive: 0xff3b08, emissiveIntensity: 1.25, roughness: 0.35, metalness: 0.05 });
        this._lavaEmberMat = emberMat;
        const fissures = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.28, 0.38, 0.09, 6), fissureMat, nL);
        const embers = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.14, 0), emberMat, nL);
        const lTileOf = new Int32Array(nL * 2);
        lavaSpots.forEach(([x, y], idx) => {
          const w = this.tileWorld(x, y);
          const ox = w.x + rand(-0.62, 0.62), oz = w.z + rand(-0.62, 0.62);
          const sc = rand(0.75, 1.35);
          dummy.position.set(ox, w.y + 0.03, oz);
          dummy.rotation.set(0, rand(0, Math.PI * 2), 0);
          dummy.scale.set(sc * 1.15, sc * 0.7, sc * 0.85);
          dummy.updateMatrix();
          fissures.setMatrixAt(idx, dummy.matrix);
          dummy.position.set(ox, w.y + 0.11 * sc, oz);
          dummy.rotation.set(rand(0, 2), rand(0, 3), rand(0, 2));
          dummy.scale.set(sc * 0.95, sc * 0.65, sc * 0.95);
          dummy.updateMatrix();
          embers.setMatrixAt(idx, dummy.matrix);
          lTileOf[idx * 2] = x; lTileOf[idx * 2 + 1] = y;
        });
        this.scene.add(fissures, embers);
        this._veg.push({
          meshes: [fissures, embers], tileOf: lTileOf,
          base: [fissures.instanceMatrix.array.slice(), embers.instanceMatrix.array.slice()],
        });
      }
    }

    // 7) 龙巢与敌堡周边的锯齿黑曜石晶簇（强化暗黑领地环境叙事，严格纳入 _veg 迷雾联动）
    const obsSpots = [];
    const darkCenters = [];
    if (this.bossPos) darkCenters.push({ x: this.bossPos.x, y: this.bossPos.y, r: 4.5 });
    if (this.enemyCastlePos) darkCenters.push({ x: this.enemyCastlePos.x, y: this.enemyCastlePos.y, r: 4.0 });
    if (darkCenters.length) {
      for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
        if (this.type[x][y] === 'water' || this.pathTiles.has(key(x, y))) continue;
        const nearDark = darkCenters.some(dc => {
          const d = Math.hypot(x - dc.x, y - dc.y);
          return d >= 1.4 && d <= dc.r;
        });
        if (nearDark && Math.random() < 0.34) obsSpots.push([x, y]);
      }
      if (obsSpots.length) {
        const nOb = obsSpots.length;
        const obsMesh = new THREE.InstancedMesh(
          makeObsidianClusterGeo(),
          new THREE.MeshStandardMaterial({
            color: 0x625672, map: basaltCliff.map, bumpMap: basaltCliff.bumpMap, bumpScale: 0.048,
            roughness: 0.42, metalness: 0.30, envMapIntensity: 0.56,
          }), nOb
        );
        obsMesh.castShadow = false;
        const obTileOf = new Int32Array(nOb * 2);
        obsSpots.forEach(([x, y], idx) => {
          const w = this.tileWorld(x, y);
          const sc = rand(0.7, 1.35);
          dummy.position.set(w.x + rand(-0.68, 0.68), w.y + 0.38 * sc, w.z + rand(-0.68, 0.68));
          dummy.rotation.set(rand(-0.28, 0.28), rand(0, Math.PI * 2), rand(-0.28, 0.28));
          dummy.scale.set(sc, sc * rand(0.85, 1.35), sc);
          dummy.updateMatrix();
          obsMesh.setMatrixAt(idx, dummy.matrix);
          obTileOf[idx * 2] = x; obTileOf[idx * 2 + 1] = y;
        });
        this.scene.add(obsMesh);
        this._veg.push({ meshes: [obsMesh], tileOf: obTileOf, base: [obsMesh.instanceMatrix.array.slice()] });
      }
    }

    // 8) 皇家驿道里程石碑与苔藓路石（沿主路稀疏点缀，严格纳入 _veg 迷雾联动）
    const milestoneSpots = [];
    const boulderSpots = [];
    let rdIdx = 0;
    for (const pk of this.pathTiles) {
      rdIdx++;
      if (rdIdx % 4 !== 0) continue;
      const [rx, ry] = pk.split(',').map(Number);
      if (!this.inBounds(rx, ry) || this.type[rx][ry] !== 'grass') continue;
      if (this.startPos && Math.hypot(rx - this.startPos.x, ry - this.startPos.y) < 2) continue;
      if (this.castlePos && Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) < 2) continue;
      if (rdIdx % 8 === 0) milestoneSpots.push([rx, ry]);
      else boulderSpots.push([rx, ry]);
    }
    if (milestoneSpots.length) {
      const nM = milestoneSpots.length;
      const msStoneTex = makeEnvAshlarTextures('ruin');
      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0xd8cebc, map: msStoneTex.map, bumpMap: msStoneTex.bumpMap, bumpScale: 0.042,
        roughness: 0.88, metalness: 0.02, envMapIntensity: 0.32,
      });
      const mBodyGeo = makeBeveledBlockGeo(0.19, 0.42, 0.15, 0.018, 1.5);
      mBodyGeo.translate(0, 0.20, 0);
      const mCapGeo = makeBeveledBlockGeo(0.24, 0.075, 0.20, 0.014, 1.5);
      mCapGeo.translate(0, 0.43, 0);
      const mMergedGeo = mergeStaticGeos([mBodyGeo, mCapGeo]);
      const mBody = new THREE.InstancedMesh(mMergedGeo, stoneMat, nM);
      mBody.castShadow = false;
      const mTileOf = new Int32Array(nM * 2);
      milestoneSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const side = (idx % 2 === 0 ? 1 : -1);
        const ox = w.x + side * 0.72, oz = w.z - side * 0.52;
        const ry = rand(-0.4, 0.4);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(1);
        dummy.position.set(ox, w.y, oz);
        dummy.updateMatrix();
        mBody.setMatrixAt(idx, dummy.matrix);
        mTileOf[idx * 2] = x; mTileOf[idx * 2 + 1] = y;
      });
      this.scene.add(mBody);
      this._veg.push({
        meshes: [mBody], tileOf: mTileOf,
        base: [mBody.instanceMatrix.array.slice()],
      });
    }
    if (boulderSpots.length) {
      const nB = boulderSpots.length;
      const roadBoulderTex = makeEnvCliffTextures(isAshen ? 'basalt' : 'mossy');
      const bMesh = new THREE.InstancedMesh(
        makeTalusBoulderGeo(0.21),
        new THREE.MeshStandardMaterial({
          color: 0xffffff, map: roadBoulderTex.map, bumpMap: roadBoulderTex.bumpMap, bumpScale: 0.050,
          roughness: 0.89, metalness: 0.02, envMapIntensity: 0.30,
        }), nB
      );
      const bc = new THREE.Color();
      const bTileOf = new Int32Array(nB * 2);
      boulderSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const side = (idx % 2 === 0 ? -1 : 1);
        dummy.position.set(w.x + side * 0.76, w.y + 0.08, w.z + side * 0.56);
        dummy.scale.set(rand(0.8, 1.3), rand(0.55, 0.9), rand(0.8, 1.25));
        dummy.rotation.set(rand(0, 2), rand(0, 3), rand(0, 2));
        dummy.updateMatrix();
        bMesh.setMatrixAt(idx, dummy.matrix);
        bMesh.setColorAt(idx, bc.setHSL(isAshen ? 0.08 : 0.25 + Math.random() * 0.07, isAshen ? 0.12 : 0.20, 0.48 + Math.random() * 0.14));
        bTileOf[idx * 2] = x; bTileOf[idx * 2 + 1] = y;
      });
      bMesh.instanceColor.needsUpdate = true;
      this.scene.add(bMesh);
      this._veg.push({ meshes: [bMesh], tileOf: bTileOf, base: [bMesh.instanceMatrix.array.slice()] });
    }

    // 9) 浅滩海岸海草 / 芦苇丛（沿临海沙滩草坡自然点缀，带微风轻摇与 _veg 迷雾联动）
    const reedSpots = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      if (this.type[x][y] !== 'grass' || this.pathTiles.has(key(x, y))) continue;
      const nearWater = this.type[x - 1][y] === 'water' || this.type[x + 1][y] === 'water' ||
        this.type[x][y - 1] === 'water' || this.type[x][y + 1] === 'water';
      if (nearWater && Math.random() < 0.42) {
        reedSpots.push([x, y]);
        reedSpots.push([x, y]);
      }
    }
    if (reedSpots.length) {
      const nRe = reedSpots.length;
      const reedMesh = new THREE.InstancedMesh(
        makeCoastalReedTuftGeo(),
        applyFoliageWindSway(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0.02, envMapIntensity: 0.30, side: THREE.DoubleSide }), 0.052, 0.60), nRe
      );
      const rc = new THREE.Color();
      const rTileOf = new Int32Array(nRe * 2);
      reedSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.75, 1.3);
        dummy.position.set(w.x + rand(-0.76, 0.76), w.y + 0.16 * sc, w.z + rand(-0.76, 0.76));
        dummy.rotation.set(rand(-0.24, 0.24), rand(0, Math.PI * 2), rand(-0.24, 0.24));
        dummy.scale.set(sc, sc * rand(0.85, 1.3), sc);
        dummy.updateMatrix();
        reedMesh.setMatrixAt(idx, dummy.matrix);
        reedMesh.setColorAt(idx, rc.setHSL(isAshen ? 0.11 : 0.24 + Math.random() * 0.07, isAshen ? 0.28 : 0.44, 0.34 + Math.random() * 0.12));
        rTileOf[idx * 2] = x; rTileOf[idx * 2 + 1] = y;
      });
      reedMesh.instanceColor.needsUpdate = true;
      this.scene.add(reedMesh);
      this._windSwayMeshes.push({ mesh: reedMesh, amp: 0.036, speed: 2.15, phase: 0.6 });
      this._veg.push({ meshes: [reedMesh], tileOf: rTileOf, base: [reedMesh.instanceMatrix.array.slice()] });
    }

    // 10) 皇家驿道 3D 贴地倒角苔藓石板砖 & 交叉路口木制方向路标（全注册进 _veg 迷雾联动）
    const paverItems = [];
    const signpostSpots = [];
    const roadDirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    let spScanIdx = 0;
    for (const pk of this.pathTiles) {
      const [rx, ry] = pk.split(',').map(Number);
      if (!this.inBounds(rx, ry) || this.type[rx][ry] !== 'grass') continue;
      // 城堡/敌城/Boss 中心格跳过石板铺装，周边引道保留完整石板路
      const isCoreLandmark =
        (this.castlePos && rx === this.castlePos.x && ry === this.castlePos.y) ||
        (this.enemyCastlePos && rx === this.enemyCastlePos.x && ry === this.enemyCastlePos.y) ||
        (this.bossPos && rx === this.bossPos.x && ry === this.bossPos.y);
      if (isCoreLandmark) continue;

      // 计算该路格已连通的邻接路向（用于石板排布与路口路标指向）
      const arms = [];
      for (const [dx, dy] of roadDirs) {
        if (this.pathTiles.has(key(rx + dx, ry + dy))) arms.push([dx, dy]);
      }
      const nPavers = 3 + ((rx * 7 + ry * 13) & 1); // 每路格 3~4 块自然错缝石板
      for (let pi = 0; pi < nPavers; pi++) {
        paverItems.push([rx, ry, pi, nPavers]);
      }

      // 路口/转折处稀疏立木制双箭方向路标（保持 >=5 格间距，远离出生点与城堡避免遮挡）
      spScanIdx++;
      const farFromCore =
        (!this.startPos || Math.hypot(rx - this.startPos.x, ry - this.startPos.y) >= 2.6) &&
        (!this.castlePos || Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) >= 2.8) &&
        (!this.bossPos || Math.hypot(rx - this.bossPos.x, ry - this.bossPos.y) >= 2.8) &&
        (!this.enemyCastlePos || Math.hypot(rx - this.enemyCastlePos.x, ry - this.enemyCastlePos.y) >= 2.8);
      const isJunction = arms.length >= 3 || (spScanIdx % 13 === 0 && arms.length >= 2);
      if (farFromCore && isJunction) {
        const spaced = signpostSpots.every(s => Math.hypot(s.x - rx, s.y - ry) >= 5.2);
        if (spaced) {
          const a1 = Math.atan2(arms[0][1], arms[0][0]);
          const arm2 = arms[arms.length - 1];
          const a2 = Math.atan2(arm2[1], arm2[0]);
          signpostSpots.push({ x: rx, y: ry, a1, a2: Math.abs(a2 - a1) < 0.5 ? a1 + 1.45 : a2 });
        }
      }
    }
    if (paverItems.length) {
      const nPv = paverItems.length;
      const paverTex = makeEnvAshlarTextures('ruin');
      const paverMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: paverTex.map, bumpMap: paverTex.bumpMap, bumpScale: 0.036,
        roughness: 0.89, metalness: 0.02, envMapIntensity: 0.30,
      });
      const paverMesh = new THREE.InstancedMesh(makeCobblestoneGeo(), paverMat, nPv);
      paverMesh.receiveShadow = true;
      const pc = new THREE.Color();
      const pvTileOf = new Int32Array(nPv * 2);
      const emeraldCobble  = [0xd4c3a4, 0xc4b79c, 0xa2ac8c, 0xe0d0ae, 0xb5ac96];
      const highlandCobble = [0xc2ccd6, 0xb2beca, 0xd0d8e2, 0xa8b6c4, 0xbac4d0];
      const ashenCobble    = [0x928276, 0x7b6f66, 0x9c8676, 0x6f6460];
      paverItems.forEach(([x, y, pi, tot], idx) => {
        const w = this.tileWorld(x, y);
        const ang = (pi / tot) * Math.PI * 2 + rand(-0.45, 0.45);
        const rad = rand(0.18, 0.62);
        const px = w.x + Math.cos(ang) * rad;
        const pz = w.z + Math.sin(ang) * rad;
        const roadDip = w.y > 0.1 ? 0.042 : 0;
        const py = w.y - roadDip + 0.016;
        dummy.position.set(px, py, pz);
        dummy.rotation.set(rand(-0.04, 0.04), rand(0, Math.PI * 2), rand(-0.04, 0.04));
        dummy.scale.set(rand(0.85, 1.38), rand(0.75, 1.05), rand(0.76, 1.24));
        dummy.updateMatrix();
        paverMesh.setMatrixAt(idx, dummy.matrix);
        const dBoss = Math.hypot(x - bx, y - by);
        const pal = (isAshen || (this.bossPos && dBoss <= 5.2)) ? ashenCobble : (isHighland ? highlandCobble : emeraldCobble);
        paverMesh.setColorAt(idx, pc.setHex(pal[idx % pal.length]).offsetHSL(0, 0, rand(-0.03, 0.03)));
        pvTileOf[idx * 2] = x; pvTileOf[idx * 2 + 1] = y;
      });
      paverMesh.instanceColor.needsUpdate = true;
      this.scene.add(paverMesh);
      this._veg.push({ meshes: [paverMesh], tileOf: pvTileOf, base: [paverMesh.instanceMatrix.array.slice()] });
    }
    if (signpostSpots.length) {
      const nSp = signpostSpots.length;
      const oakWoodTex = makeEnvTimberTextures('oak');
      const spMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: oakWoodTex.map, bumpMap: oakWoodTex.bumpMap, bumpScale: 0.038,
        roughness: 0.88, metalness: 0.02, envMapIntensity: 0.33,
      });
      const b1Geo = _tintGeo(makeSignArrowGeo(), 0xd0a876);
      b1Geo.translate(0, 0.34, 0);
      const b2Geo = _tintGeo(makeSignArrowGeo(), 0xbe9464);
      b2Geo.scale(0.92, 0.92, 0.92); b2Geo.rotateY(Math.PI * 0.58); b2Geo.translate(0, 0.13, 0);
      const spMergedGeo = mergeStaticGeos([_tintGeo(makeRoadSignPostGeo(), 0x9e7a56), b1Geo, b2Geo]);
      const spPost = new THREE.InstancedMesh(spMergedGeo, spMat, nSp);
      spPost.castShadow = true;
      const spTileOf = new Int32Array(nSp * 2);
      signpostSpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const side = idx % 2 === 0 ? 1 : -1;
        const g = groundAt(s.x, s.y, w.x + side * 0.72, w.z + side * 0.56);
        dummy.scale.setScalar(1);
        dummy.rotation.set(rand(-0.04, 0.04), -s.a1, rand(-0.04, 0.04));
        dummy.position.set(g.x, g.y + 0.45, g.z);
        dummy.updateMatrix();
        spPost.setMatrixAt(idx, dummy.matrix);
        spTileOf[idx * 2] = s.x; spTileOf[idx * 2 + 1] = s.y;
      });
      this.scene.add(spPost);
      this._veg.push({
        meshes: [spPost], tileOf: spTileOf,
        base: [spPost.instanceMatrix.array.slice()],
      });
    }

    // 11) 动态海岸拍岸白沫闪烁带（紧贴陆水海岸线 y ≈ WATER_Y + 0.032，随海浪呼吸闪烁；
    //     实例归属临海陆地格并注册进 _veg，未探索海岸线严格隐匿，同时保持水格迷雾 alpha 绝对为 0！）
    const surfEdges = [];
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let x = 1; x < MW - 1; x++) for (let y = 1; y < MH - 1; y++) {
      if (this.type[x][y] === 'water') continue;
      for (const [dx, dy] of card4) {
        if (this.type[x + dx]?.[y + dy] === 'water') {
          surfEdges.push([x, y, dx, dy]);
        }
      }
    }
    if (surfEdges.length) {
      const nSf = surfEdges.length;
      const surfGeo = new THREE.PlaneGeometry(TILE * 1.08, 0.66, 2, 1);
      surfGeo.rotateX(-Math.PI / 2);
      const surfMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        depthTest: true,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: {
          uTime:     { value: 0 },
          uSunInt:   { value: 1.4 },
          uSunColor: { value: new THREE.Color(0xfff5de) },
          uSurfTint: { value: new THREE.Color(0xe8fbfc) },
          uAlphaMul: { value: 1.0 },
          uDuskAmt:  { value: 0.0 },
          uNightAmt: { value: 0.0 },
          uFogColor: { value: new THREE.Color(0x8cc2eb) },
          uFogNear:  { value: 72.0 },
          uFogFar:   { value: 184.0 },
        },
        vertexShader: /* glsl */`
          uniform float uTime;
          varying vec2 vUv;
          varying float vPhase;
          varying float vAlive;
          varying float vCamDist;
          void main() {
            vUv = uv;
            vec3 pos = position;
            #ifdef USE_INSTANCING
              float instScale = length(instanceMatrix[0].xyz);
              vAlive = step(0.001, instScale);
              vec3 instOrigin = instanceMatrix[3].xyz;
              vPhase = fract(sin(dot(instOrigin.xz, vec2(12.9898, 78.233))) * 43758.5453) * 6.28318;
              // 轻盈拍岸推涌位移（带天然弧形内收，完美贴合圆弧沙滩）
              float arc = (vUv.x - 0.5) * 2.0;
              pos.z -= arc * arc * 0.12 * vAlive;
              pos.z += sin(uTime * 1.75 + vPhase) * 0.11 * vAlive;
              vec4 wp = modelMatrix * instanceMatrix * vec4(pos, 1.0);
            #else
              vAlive = 1.0;
              vPhase = 0.0;
              vec4 wp = modelMatrix * vec4(pos, 1.0);
            #endif
            // 同步海洋顶点波浪起伏，紧贴水面之上 +0.030 绝不沉波穿帮
            float wave = (sin(wp.x * 0.22 + uTime * 1.15) * 0.045
                        + cos(wp.z * 0.27 - uTime * 0.95) * 0.040) * vAlive;
            wp.y += wave;
            vec4 mvPos = viewMatrix * wp;
            vCamDist = -mvPos.z;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uSunInt;
          uniform vec3 uSunColor;
          uniform vec3 uSurfTint;
          uniform float uAlphaMul;
          uniform float uDuskAmt;
          uniform float uNightAmt;
          uniform vec3 uFogColor;
          uniform float uFogNear;
          uniform float uFogFar;
          varying vec2 vUv;
          varying float vPhase;
          varying float vAlive;
          varying float vCamDist;
          void main() {
            if (vAlive < 0.5) discard;
            // 椭圆弧形羽化，杜绝直边矩形割裂感
            float dx = (vUv.x - 0.5) * 2.0;
            float edgeFade = pow(clamp(1.0 - dx * dx, 0.0, 1.0), 1.35);
            // Wave 55/66：近景 (minDist=8) 细腻双频泡沫丝缕 + 潮汐湿沙水光镜面光泽；远景 (maxDist=45) 柔和大气雾融（+0/+0 GPU）
            float closeK = smoothstep(22.0, 8.5, vCamDist);
            float w1 = sin((vUv.y * 10.5 + uTime * 2.0 + vPhase) + sin(vUv.x * 7.5 + vPhase) * 0.85);
            float w2 = sin((vUv.y * 18.0 - uTime * 1.55 + vPhase * 1.7) + cos(vUv.x * 11.0) * 0.65);
            float w3 = sin((vUv.y * 30.0 + uTime * 2.65 + vPhase * 2.3) + sin(vUv.x * 19.0 - vPhase) * 0.9);
            float band = smoothstep(0.04, 0.42, vUv.y) * smoothstep(1.0, 0.46, vUv.y);
            float laceBase = smoothstep(0.32, 0.90, w1 * 0.60 + w2 * 0.40);
            float fineFiligree = smoothstep(0.46, 0.92, w3) * closeK * 0.24;
            float lace = clamp(laceBase + fineFiligree * (1.0 - laceBase * 0.45), 0.0, 1.0);
            float pulse = 0.68 + 0.32 * sin(uTime * 1.85 + vPhase);
            float shimmer = 0.86 + 0.14 * sin(uTime * 5.0 + vUv.x * 16.0 + vPhase);
            float foamAlpha = edgeFade * band * (0.15 + 0.54 * lace) * pulse;
            float tideBreath = 0.5 + 0.5 * sin(uTime * 1.85 + vPhase - 0.55);
            float wetZone = smoothstep(0.01, 0.14, vUv.y) * smoothstep(0.42, 0.14, vUv.y) * edgeFade;
            float specGlint = pow(0.5 + 0.5 * sin(vUv.x * 22.0 + uTime * 2.6 + vPhase * 2.1), 3.0);
            float microSpec = pow(0.5 + 0.5 * cos(vUv.x * 38.0 - uTime * 3.1 + vUv.y * 14.0), 4.0) * closeK * 0.30;
            float wetSheen = wetZone * (0.22 + 0.44 * tideBreath) * (0.58 + 0.42 * specGlint + microSpec);
            float alpha = foamAlpha * 0.58 + wetSheen * 0.24;
            if (alpha < 0.018) discard;
            float sunK = clamp(uSunInt * 0.72, 0.42, 1.10);
            vec3 sunMix = mix(uSurfTint, uSunColor * uSurfTint, 0.16);
            vec3 duskEdge = mix(sunMix, vec3(1.00, 0.84, 0.68), clamp(uDuskAmt * (0.28 + 0.32 * lace), 0.0, 0.56));
            vec3 nightPearl = mix(duskEdge, vec3(0.84, 0.92, 1.00), clamp(uNightAmt * (0.24 + 0.34 * lace), 0.0, 0.52));
            float lumBal = mix(mix(0.86 + 0.18 * lace, 0.94 + 0.16 * lace, uDuskAmt), 0.84 + 0.22 * lace, uNightAmt) * mix(0.92, 1.04, clamp((sunK - 0.42) / 0.68, 0.0, 1.0));
            vec3 foamCol = nightPearl * lumBal * shimmer;
            vec3 wetNoon = vec3(0.78, 0.94, 0.96);
            vec3 wetDusk = vec3(1.00, 0.80, 0.58);
            vec3 wetNight = vec3(0.68, 0.84, 1.00);
            vec3 wetCol = mix(mix(wetNoon, wetDusk, clamp(uDuskAmt, 0.0, 1.0)), wetNight, clamp(uNightAmt, 0.0, 1.0)) * (0.90 + 0.24 * specGlint + microSpec * 0.45);
            float wetMix = clamp((wetSheen * 0.24) / max(alpha, 0.001), 0.0, 0.85);
            vec3 col = mix(foamCol, wetCol, wetMix);
            float fogK = smoothstep(uFogNear, uFogFar, vCamDist);
            col = mix(col, uFogColor, fogK * 0.72);
            gl_FragColor = vec4(col, clamp(alpha * uAlphaMul * (1.0 - fogK * 0.48), 0.0, 0.68));
          }
        `,
      });
      const surfMesh = new THREE.InstancedMesh(surfGeo, surfMat, nSf);
      surfMesh.renderOrder = 2;
      const WATER_Y = -0.52;
      const sfTileOf = new Int32Array(nSf * 2);
      surfEdges.forEach(([x, y, dx, dy], idx) => {
        const w = this.tileWorld(x, y);
        const rotY = Math.atan2(dx, dy); // local +Z 指向水格，local X 沿海岸线切向
        dummy.position.set(w.x + dx * 0.72, WATER_Y + 0.030, w.z + dy * 0.72);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        surfMesh.setMatrixAt(idx, dummy.matrix);
        sfTileOf[idx * 2] = x; sfTileOf[idx * 2 + 1] = y;
      });
      this.scene.add(surfMesh);
      this._surfFoamMat = surfMat;
      this._surfFoamMesh = surfMesh;
      this._veg.push({ meshes: [surfMesh], tileOf: sfTileOf, base: [surfMesh.instanceMatrix.array.slice()] });
    }
  }

  /** Wave 8：精选临海木制渔港码头（紧邻主城/星辰灯塔/驿道湾岸 2~4 处，全注册进 _veg 迷雾联动且不扰乱水格零雾） */
  buildCoastalPiers() {
    this._veg = this._veg || [];
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const lighthouseObj = [...this.objects.values()].find(o => o.kind === 'landmark' && o.data?.landmark === 'lighthouse');
    const cands = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      if (this.type[x][y] !== 'grass') continue;
      const k = key(x, y);
      if (this.objects.has(k) || this.pathTiles.has(k)) continue;
      if (this.startPos && Math.hypot(x - this.startPos.x, y - this.startPos.y) < 1.5) continue;
      if (this.castlePos && x === this.castlePos.x && y === this.castlePos.y) continue;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 3.5) continue;
      // 寻找面向开阔水域的纯正海岸方向（水格正前方 2 格均为水，保证栈桥优美探入碧波而不插进对岸）
      let bestDir = null;
      for (const [dx, dy] of card4) {
        if (this.type[x + dx]?.[y + dy] === 'water' && this.type[x + dx * 2]?.[y + dy * 2] === 'water') {
          bestDir = [dx, dy];
          break;
        }
      }
      if (!bestDir) continue;
      const dCastle = this.castlePos ? Math.hypot(x - this.castlePos.x, y - this.castlePos.y) : 99;
      const dLight = lighthouseObj ? Math.hypot(x - lighthouseObj.x, y - lighthouseObj.y) : 99;
      let nearRoad = false;
      for (let rx = -2; rx <= 2 && !nearRoad; rx++) for (let ry = -2; ry <= 2 && !nearRoad; ry++) {
        if (this.pathTiles.has(key(x + rx, y + ry))) nearRoad = true;
      }
      let score = 0;
      if (dCastle >= 1.5 && dCastle <= 4.5) score += 100 - dCastle * 8;
      if (dLight >= 1.0 && dLight <= 4.0) score += 85 - dLight * 8;
      if (nearRoad) score += 28;
      cands.push({ x, y, dx: bestDir[0], dy: bestDir[1], score, dCastle, dLight });
    }
    if (!cands.length) return;
    cands.sort((a, b) => b.score - a.score);
    const chosen = [];
    for (const c of cands) {
      if (chosen.length >= 4) break;
      if (chosen.every(p => Math.hypot(p.x - c.x, p.y - c.y) >= 6.5)) {
        chosen.push(c);
      }
    }
    if (!chosen.length) return;

    const nP = chosen.length;
    const isAshen = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome === 'ashen';
    const pierTimber = makeEnvTimberTextures('weathered');
    const pierOak = makeEnvTimberTextures('oak');
    const deckMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, map: pierTimber.map, bumpMap: pierTimber.bumpMap, bumpScale: 0.044,
      roughness: 0.90, metalness: 0.02, envMapIntensity: 0.32,
    });
    const cargoMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, map: pierOak.map, bumpMap: pierOak.bumpMap, bumpScale: 0.040,
      roughness: 0.78, metalness: 0.14, envMapIntensity: 0.36,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffe494, emissive: 0xffa629, emissiveIntensity: 0.65,
      roughness: 0.32, metalness: 0.08, envMapIntensity: 0.36,
    });
    this.lampMats.push(lanternMat);

    const pierWoodGeo = mergeStaticGeos([
      _tintGeo(makePierDeckGeo(), isAshen ? 0x9a8474 : 0xc09c76),
      _tintGeo(makePierPlanksGeo(), isAshen ? 0x867264 : 0xa68462),
      _tintGeo(makePierPilingsGeo(), isAshen ? 0x766458 : 0x8c6e52),
      _tintGeo(makePierCargoGeo(), isAshen ? 0x98806a : 0xcaa474),
      _tintGeo(makePierBrassGeo(), isAshen ? 0xb48a46 : 0xdcb04c),
    ]);
    const pierDeck    = new THREE.InstancedMesh(pierWoodGeo, deckMat, nP);
    const pierLantern = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.068, 0), lanternMat, nP);
    pierDeck.castShadow = true;

    // Wave 14/38：已探索码头沙滩浅岸柔光浪花弧带 + 黄昏/夜间渔灯逐盏异步有机烛火摇曳暖晕（全复用预热共享几何体，归属码头 _veg 组严守 0 透雾与 +0/+0 GPU）
    if (!this._pierFoamGeo || !this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const foamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uDuskAmt: { value: 0 },
        uNightAmt: { value: 0 },
        uSurfTint: { value: new THREE.Color(0xe8fbfc) },
        uAlphaMul: { value: 1.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(orig.xz, vec2(29.7, 63.1))) * 43758.5453);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDuskAmt;
        uniform float uNightAmt;
        uniform vec3 uSurfTint;
        uniform float uAlphaMul;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          if (vAlive < 0.5) discard;
          // 沿码头两侧沙滩优雅弯曲的双层潮汐拍岸浪花弧（u=沿海岸切向，v=近岸至远海，随昼夜和谐同步色温与浪缘明度）
          float x = (vUv.x - 0.5) * 2.0;
          float arch = 0.16 * (1.0 - x * x);
          float edgeFade = smoothstep(1.0, 0.25, abs(x));
          float t1 = fract(uTime * 0.34 + vPhase);
          float t2 = fract(uTime * 0.34 + vPhase + 0.5);
          float wave1 = 0.22 + (1.0 - t1) * 0.56 + arch;
          float wave2 = 0.22 + (1.0 - t2) * 0.56 + arch;
          float ripple = sin(x * 11.0 + uTime * 2.1 + vPhase * 6.28) * 0.018;
          float a1 = (1.0 - smoothstep(0.0, 0.068, abs(vUv.y - wave1 + ripple))) * sin(t1 * 3.14159);
          float a2 = (1.0 - smoothstep(0.0, 0.064, abs(vUv.y - wave2 - ripple))) * sin(t2 * 3.14159);
          float crest = clamp(a1 + a2 * 0.85, 0.0, 1.0);
          float glint = 0.82 + 0.18 * sin(x * 18.0 - uTime * 3.6 + vPhase * 12.0);
          float alpha = clamp(crest * edgeFade * glint * 0.46 * uAlphaMul, 0.0, 0.58);
          if (alpha <= 0.008) discard;
          vec3 baseCol = mix(uSurfTint, vec3(1.00, 0.84, 0.68), clamp(uDuskAmt * (0.24 + 0.26 * crest), 0.0, 0.48));
          baseCol = mix(baseCol, vec3(0.84, 0.92, 1.00), clamp(uNightAmt * (0.22 + 0.30 * crest), 0.0, 0.48));
          vec3 col = baseCol * (0.94 + 0.08 * crest + 0.04 * (1.0 - uNightAmt));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const pierFoam = new THREE.InstancedMesh(this._pierFoamGeo, foamMat, nP);
    pierFoam.renderOrder = 3;
    this._pierFoamMesh = pierFoam;
    this._pierFoamMat = foamMat;

    // Wave 38：港湾木码头渔灯黄昏/夜间逐盏异步三谐波烛火摇曳暖琥珀光晕（正午严守隐藏，与皇家驿道路灯/海面灯影共振，100% 复用 _sparkleDiscGeo + 归属 _veg）
    const pierHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0xffb44c) },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vFlick;
        varying float vWarmth;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 worldC = instanceMatrix[3].xyz;
            float ph = fract(sin(dot(worldC.xz, vec2(53.1, 79.3))) * 43758.5453) * 6.28318;
            float wave = sin(uTime * 4.7 + ph) * 0.55
                       + sin(uTime * 8.3 + ph * 1.61) * 0.30
                       + cos(uTime * 12.9 - ph * 2.09) * 0.15;
            vFlick = 1.0 + wave * 0.095;
            vWarmth = 0.5 + 0.5 * wave;
            float radScale = 1.0 + wave * 0.050;
            vec3 scaledPos = vec3(position.x * radScale, position.y, position.z * radScale);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(scaledPos, 1.0);
          #else
            vAlive = 1.0;
            vFlick = 1.0;
            vWarmth = 0.5;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAlive;
        varying float vFlick;
        varying float vWarmth;
        void main() {
          if (vAlive < 0.5 || uOpacity <= 0.004) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float core = exp(-r2 * 4.4);
          float halo = exp(-r2 * 1.9) * 0.56;
          float rimFade = smoothstep(1.0, 0.20, r2);
          float alpha = clamp((core * 0.78 + halo) * rimFade * uOpacity * vFlick, 0.0, 0.76);
          if (alpha <= 0.006) discard;
          vec3 amber = uColor * vec3(1.00, 0.85, 0.66);
          vec3 gold  = uColor * vec3(1.08, 1.03, 0.86);
          vec3 col = mix(amber, gold, clamp(vWarmth * 0.72 + core * 0.38, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    pierHaloMat.userData.perLanternFlicker = true;
    const pierHalo = new THREE.InstancedMesh(this._sparkleDiscGeo, pierHaloMat, nP);
    pierHalo.castShadow = false;
    pierHalo.receiveShadow = false;
    pierHalo.frustumCulled = false;
    pierHalo.renderOrder = 5;
    pierHalo.visible = false; // 正午彻底隐藏零绘制，入暮/夜晚自动亮起
    this._pierHaloMat = pierHaloMat;
    this._pierHaloMesh = pierHalo;

    // Wave 18：干岸码头补给货箱与铁箍橡木酒桶（顶点色合一单网格，归属码头陆地格 _veg 组，严守 waterMax = 0 与 100% 迷雾对齐）
    const apronGeo = mergeStaticGeos([
      _tintGeo(makePierApronCratesGeo(), isAshen ? 0x98806a : 0xcaa474),
      _tintGeo(makePierApronBandsGeo(), 0x3b4252),
    ]);
    const apronCrates = new THREE.InstancedMesh(apronGeo, cargoMat, nP);
    apronCrates.castShadow = false;

    const dummy = new THREE.Object3D();
    const pTileOf = new Int32Array(nP * 2);
    const WATER_Y = -0.52;
    chosen.forEach((p, idx) => {
      const w = this.tileWorld(p.x, p.y);
      const rotY = Math.atan2(p.dx, p.dy); // local +Z 指向开阔海面
      // 立足临海滩坡边缘，桥面稳居海面之上 +0.34（远高于浪峰且与岸坡自然衔接）
      const bx = w.x + p.dx * 0.42;
      const bz = w.z + p.dy * 0.42;
      const by = WATER_Y + 0.34;
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierDeck.setMatrixAt(idx, dummy.matrix);

      // 干岸货箱酒桶紧依码头陆坡（略微贴地防止悬空）
      const apY = Math.max(WATER_Y + 0.24, w.y - 0.03);
      dummy.position.set(w.x, apY, w.z);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      apronCrates.setMatrixAt(idx, dummy.matrix);

      // 贴岸浅水浪花闪烁弧带（居中于码头滨海滩线处，随码头所在陆地格迷雾严格显隐）
      dummy.position.set(w.x + p.dx * 0.96, WATER_Y + 0.032, w.z + p.dy * 0.96);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierFoam.setMatrixAt(idx, dummy.matrix);

      // 悬于码头前端灯臂末端的渔港暖灯与黄昏/夜航摇曳烛光暖晕（局部坐标 (-0.15, 0.80, 1.56) 经 rotY 旋转）
      const lx = -0.15, lz = 1.56;
      const sinR = Math.sin(rotY), cosR = Math.cos(rotY);
      const lwx = bx + lx * cosR + lz * sinR;
      const lwy = by + 0.80;
      const lwz = bz - lx * sinR + lz * cosR;
      dummy.position.set(lwx, lwy, lwz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      pierLantern.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(lwx, lwy, lwz);
      dummy.rotation.set(0.52, rotY, 0);
      dummy.scale.setScalar(0.88);
      dummy.updateMatrix();
      pierHalo.setMatrixAt(idx, dummy.matrix);

      pTileOf[idx * 2] = p.x; pTileOf[idx * 2 + 1] = p.y;
    });

    this.scene.add(pierDeck, pierLantern, pierHalo, pierFoam, apronCrates);
    this._coastalPierTiles = chosen;
    this._pierCollectorUpgrade = { count: nP, hasBollards: true, hasBrassCaps: true, hasLanternHood: true, hasRopeCoil: true };
    this._veg.push({
      meshes: [pierDeck, pierLantern, pierHalo, pierFoam, apronCrates],
      tileOf: pTileOf,
      base: [
        pierDeck.instanceMatrix.array.slice(),
        pierLantern.instanceMatrix.array.slice(),
        pierHalo.instanceMatrix.array.slice(),
        pierFoam.instanceMatrix.array.slice(),
        apronCrates.instanceMatrix.array.slice(),
      ],
    });
  }

  /** Wave 18：滨海岩石岬角风化防波礁岩簇（避让码头/帆船/道路/城堡，100% 注册进 _veg 归属临岸陆格，严守 waterMax = 0） */
  buildCoastalBreakwaters() {
    this._veg = this._veg || [];
    this._coastalBreakwaters = [];
    const piers = this._coastalPierTiles || [];
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const cands = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      const t = this.type[x][y];
      if (t === 'water' || t === 'mountain') continue;
      const pk = key(x, y);
      if (this.pathTiles.has(pk) || this.objects.has(pk)) continue;
      if (this.startPos && Math.hypot(x - this.startPos.x, y - this.startPos.y) < 3.0) continue;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 3.5) continue;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 3.0) continue;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 3.2) continue;
      if (piers.some(p => Math.hypot(p.x - x, p.y - y) < 3.2)) continue;
      let seaCount = 0, sdx = 0, sdz = 0;
      for (const [dx, dy] of card4) {
        if (this.type?.[x + dx]?.[y + dy] === 'water') {
          seaCount++;
          sdx += dx; sdz += dy;
        }
      }
      if (seaCount < 1) continue;
      const len = Math.hypot(sdx, sdz) || 1;
      cands.push({ x, y, sdx: sdx / len, sdz: sdz / len, seaCount });
    }
    if (!cands.length) return;
    // 优先岬角弯折处（2+ 面临海），保证空间舒展不扎堆
    cands.sort((a, b) => b.seaCount - a.seaCount);
    const chosen = [];
    for (const c of cands) {
      if (chosen.length >= 8) break;
      if (chosen.every(p => Math.hypot(p.x - c.x, p.y - c.y) >= 4.6)) {
        chosen.push(c);
      }
    }
    if (!chosen.length) return;
    const nR = chosen.length;
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const bwCliff = makeEnvCliffTextures(biome === 'ashen' ? 'basalt' : 'granite');
    const rockHex = biome === 'ashen' ? 0x8e828a : (biome === 'highland' ? 0x9aa8b8 : 0xa2aaa6);
    const rockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, map: bwCliff.map, bumpMap: bwCliff.bumpMap, bumpScale: 0.055,
      roughness: 0.89, metalness: 0.04, envMapIntensity: 0.32,
    });
    const rockMesh = new THREE.InstancedMesh(makeCoastalBreakwaterGeo(), rockMat, nR);
    rockMesh.castShadow = false;
    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const rTileOf = new Int32Array(nR * 2);
    const WATER_Y = -0.52;
    chosen.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      const bx = w.x + s.sdx * 0.62;
      const bz = w.z + s.sdz * 0.62;
      const by = Math.max(WATER_Y + 0.04, w.y - 0.14);
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(rand(-0.06, 0.06), Math.atan2(s.sdx, s.sdz) + rand(-0.4, 0.4), rand(-0.06, 0.06));
      dummy.scale.setScalar(rand(0.88, 1.18));
      dummy.updateMatrix();
      rockMesh.setMatrixAt(idx, dummy.matrix);
      rockMesh.setColorAt(idx, colTmp.setHex(rockHex).offsetHSL(0, rand(-0.02, 0.02), rand(-0.05, 0.05)));
      rTileOf[idx * 2] = s.x; rTileOf[idx * 2 + 1] = s.y;
    });
    rockMesh.instanceColor.needsUpdate = true;
    this.scene.add(rockMesh);
    this._veg.push({
      meshes: [rockMesh],
      tileOf: rTileOf,
      base: [rockMesh.instanceMatrix.array.slice()],
    });
    this._coastalBreakwaters = chosen;
  }

  /** Wave 3：海岸干沙滩风化漂木、圆润潮池叠岩与搁浅木渔舟（严格验证 gy >= -0.05 干陆地并 100% 注册 _veg 零水雾泄漏） */
  buildShorelineProps() {
    this._veg = this._veg || [];
    this._shorelineSkiffs = [];
    this._shorelineDriftwood = [];
    this._shorelineTideRocks = [];
    const rng = makeMulberry32(hashSeedStr(`${String(this.mapSeed || 'ISLE-1').trim()}::${this.scenario || 'classic'}::wave3_shore`));
    const rr = (a, b) => a + (b - a) * rng();

    const piers = this._coastalPierTiles || [];
    const breakwaters = this._coastalBreakwaters || [];
    const bwSet = new Set(breakwaters.map(b => key(b.x, b.y)));
    const pierSet = new Set(piers.map(p => key(p.x, p.y)));
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const coastCands = [];

    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      if (this.type[x][y] !== 'grass') continue;
      const pk = key(x, y);
      if (this.pathTiles.has(pk) || this.objects.has(pk) || bwSet.has(pk) || pierSet.has(pk)) continue;
      if (this.startPos && Math.hypot(x - this.startPos.x, y - this.startPos.y) < 2.2) continue;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 2.6) continue;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 2.6) continue;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 2.4) continue;
      let seaCount = 0, sdx = 0, sdz = 0;
      for (const [dx, dy] of card4) {
        if (this.type?.[x + dx]?.[y + dy] === 'water') {
          seaCount++;
          sdx += dx; sdz += dy;
        }
      }
      if (seaCount < 1) continue;
      const len = Math.hypot(sdx, sdz) || 1;
      const w = this.tileWorld(x, y);
      if (w.y < -0.34) continue; // 排除低洼浅水浸滩，后续逐点精确校验干陆高程 gy >= -0.05
      const nearPierDist = piers.length ? Math.min(...piers.map(p => Math.hypot(p.x - x, p.y - y))) : 99;
      coastCands.push({ x, y, sdx: sdx / len, sdz: sdz / len, seaCount, nearPierDist, w });
    }
    if (!coastCands.length) return;

    const used = new Set();
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';

    const isDryLandPt = (px, pz, minY = -0.02) => {
      const gx = Math.floor(px / TILE + MW / 2);
      const gz = Math.floor(pz / TILE + MH / 2);
      if (!this.inBounds(gx, gz) || this.type[gx][gz] === 'water') return false;
      return this.getGroundHeightAt(px, pz) >= minY;
    };

    const sampleDryShore = (c, backMin, backMax, jitter, spanHalf = 0, spanYaw = 0, minY = -0.02) => {
      for (const extraBack of [0, 0.24, 0.48]) {
        const back = rr(backMin, backMax) + extraBack;
        const sx = c.w.x - c.sdx * back + rr(-jitter, jitter);
        const sz = c.w.z - c.sdz * back + rr(-jitter, jitter);
        if (!isDryLandPt(sx, sz, minY)) continue;
        if (spanHalf > 0) {
          const ex = Math.cos(spanYaw) * spanHalf;
          const ez = -Math.sin(spanYaw) * spanHalf;
          if (!isDryLandPt(sx + ex, sz + ez, minY) || !isDryLandPt(sx - ex, sz - ez, minY)) continue;
        }
        const gy = this.getGroundHeightAt(sx, sz);
        return { sx, sy: gy, sz };
      }
      return null;
    };

    // 1) 3~5 艘搁浅木渔舟（内收 >=0.46m 干沙坡 + 双端着陆校验，严守干陆绝不悬空入水）
    const skiffPool = coastCands
      .filter(c => c.seaCount === 1 && c.nearPierDist >= 1.8)
      .sort((a, b) => a.nearPierDist - b.nearPierDist);
    const skiffs = [];
    for (const c of skiffPool) {
      if (skiffs.length >= 5) break;
      if (skiffs.some(s => Math.hypot(s.x - c.x, s.y - c.y) < 4.5)) continue;
      const yaw = Math.atan2(c.sdx, c.sdz) + rr(-0.48, 0.48);
      const dry = sampleDryShore(c, 0.46, 0.68, 0.14, 0.56, yaw - Math.PI * 0.5, -0.02);
      if (!dry) continue;
      skiffs.push({ ...c, ...dry, yaw });
      used.add(key(c.x, c.y));
    }

    // 2) 14~18 根风化海岸漂木（严格沿海岸线切向 atan2(-sdx, -sdz) 排布，内收干滩 + 双端干陆校验，零悬空探海）
    const driftPool = coastCands.filter(c => !used.has(key(c.x, c.y)));
    const drifts = [];
    for (let i = 0; i < driftPool.length && drifts.length < 18; i++) {
      const idx = Math.floor(rng() * driftPool.length);
      const c = driftPool.splice(idx, 1)[0];
      if (!c) break;
      if (drifts.some(d => Math.hypot(d.x - c.x, d.y - c.y) < 2.2)) continue;
      const shoreYaw = Math.atan2(-c.sdx, -c.sdz) + rr(-0.22, 0.22);
      const dry = sampleDryShore(c, 0.34, 0.58, 0.18, 0.58, shoreYaw, -0.01);
      if (!dry) continue;
      drifts.push({ ...c, ...dry, shoreYaw });
      used.add(key(c.x, c.y));
    }

    // 3) 16~20 处圆润潮池叠岩簇（内收干湿滩坡线自然排布，避让防波堤与渔舟，严守干陆 gy >= -0.02）
    const tidePool = coastCands.filter(c => !used.has(key(c.x, c.y)));
    const tideRocks = [];
    for (let i = 0; i < tidePool.length && tideRocks.length < 20; i++) {
      const idx = Math.floor(rng() * tidePool.length);
      const c = tidePool.splice(idx, 1)[0];
      if (!c) break;
      if (tideRocks.some(t => Math.hypot(t.x - c.x, t.y - c.y) < 2.0)) continue;
      const dry = sampleDryShore(c, 0.26, 0.48, 0.22, 0.34, 0, -0.02);
      if (!dry) continue;
      tideRocks.push({ ...c, ...dry });
    }

    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();

    if (skiffs.length) {
      const nS = skiffs.length;
      const hullTex = makeEnvTimberTextures('hull');
      const hullMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: hullTex.map, bumpMap: hullTex.bumpMap, bumpScale: 0.042,
        roughness: 0.87, metalness: 0.03, envMapIntensity: 0.33,
      });
      const skiffGeo = mergeStaticGeos([
        _tintGeo(makeBeachedSkiffHullGeo(), isAshen ? 0x9c826e : 0xcfa074),
        _tintGeo(makeBeachedSkiffTrimGeo(), isAshen ? 0xb8a288 : 0xe2ca9c),
      ]);
      const hullMesh = new THREE.InstancedMesh(skiffGeo, hullMat, nS);
      hullMesh.castShadow = true;
      const sTileOf = new Int32Array(nS * 2);
      skiffs.forEach((s, idx) => {
        const yaw = s.yaw;
        const sc = rr(0.92, 1.12);
        dummy.position.set(s.sx, s.sy - 0.02, s.sz);
        dummy.rotation.set(rr(-0.04, 0.04), yaw, rr(-0.05, 0.05));
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        hullMesh.setMatrixAt(idx, dummy.matrix);
        sTileOf[idx * 2] = s.x; sTileOf[idx * 2 + 1] = s.y;
      });
      this.scene.add(hullMesh);
      this._veg.push({
        meshes: [hullMesh],
        tileOf: sTileOf,
        base: [hullMesh.instanceMatrix.array.slice()],
      });
      this._shorelineSkiffs = skiffs;
    }

    if (drifts.length) {
      const nD = drifts.length;
      const driftTex = makeEnvTimberTextures('weathered');
      const driftMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: driftTex.map, bumpMap: driftTex.bumpMap, bumpScale: 0.048,
        roughness: 0.90, metalness: 0.02, envMapIntensity: 0.30,
      });
      const driftMesh = new THREE.InstancedMesh(makeShoreDriftwoodGeo(), driftMat, nD);
      driftMesh.castShadow = false;
      const dTileOf = new Int32Array(nD * 2);
      const baseHex = isAshen ? 0x8e7f74 : isHighland ? 0xc2bcb2 : 0xd8cab2;
      drifts.forEach((d, idx) => {
        const shoreYaw = d.shoreYaw;
        dummy.position.set(d.sx, d.sy - 0.015, d.sz);
        dummy.rotation.set(rr(-0.05, 0.05), shoreYaw, rr(-0.05, 0.05));
        dummy.scale.set(rr(0.84, 1.24), rr(0.86, 1.15), rr(0.86, 1.20));
        dummy.updateMatrix();
        driftMesh.setMatrixAt(idx, dummy.matrix);
        driftMesh.setColorAt(idx, colTmp.setHex(baseHex).offsetHSL(0, rr(-0.02, 0.02), rr(-0.05, 0.05)));
        dTileOf[idx * 2] = d.x; dTileOf[idx * 2 + 1] = d.y;
      });
      driftMesh.instanceColor.needsUpdate = true;
      this.scene.add(driftMesh);
      this._veg.push({
        meshes: [driftMesh],
        tileOf: dTileOf,
        base: [driftMesh.instanceMatrix.array.slice()],
      });
      this._shorelineDriftwood = drifts;
    }

    if (tideRocks.length) {
      const nT = tideRocks.length;
      const rockTex = makeEnvCliffTextures(isAshen ? 'basalt' : 'granite');
      const rockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: rockTex.map, bumpMap: rockTex.bumpMap, bumpScale: 0.050,
        roughness: 0.87, metalness: 0.04, envMapIntensity: 0.34,
      });
      const tideMesh = new THREE.InstancedMesh(makeTidePoolRocksGeo(), rockMat, nT);
      tideMesh.castShadow = false;
      const tTileOf = new Int32Array(nT * 2);
      const rockHex = isAshen ? 0x867a84 : isHighland ? 0xa6b2be : 0xb2b6ae;
      tideRocks.forEach((t, idx) => {
        dummy.position.set(t.sx, t.sy - 0.02, t.sz);
        dummy.rotation.set(rr(-0.05, 0.05), rr(0, TWO_PI), rr(-0.05, 0.05));
        dummy.scale.set(rr(0.80, 1.22), rr(0.78, 1.12), rr(0.82, 1.18));
        dummy.updateMatrix();
        tideMesh.setMatrixAt(idx, dummy.matrix);
        tideMesh.setColorAt(idx, colTmp.setHex(rockHex).offsetHSL(0, rr(-0.02, 0.02), rr(-0.05, 0.05)));
        tTileOf[idx * 2] = t.x; tTileOf[idx * 2 + 1] = t.y;
      });
      tideMesh.instanceColor.needsUpdate = true;
      this.scene.add(tideMesh);
      this._veg.push({
        meshes: [tideMesh],
        tileOf: tTileOf,
        base: [tideMesh.instanceMatrix.array.slice()],
      });
      this._shorelineTideRocks = tideRocks;
    }
  }

  /** Wave 10：紧邻木制渔港码头停泊的风格化木帆船 / 轻舟（注册进 _veg 归属临岸陆地格，随波轻摇且零每帧分配与零水雾） */
  buildHarborSailboats() {
    this._veg = this._veg || [];
    this._harborBoatMeta = null;
    this._harborBoatTiles = [];
    const piers = this._coastalPierTiles || [];
    if (!piers.length) return;

    const boats = [];
    const WATER_Y = -0.52;
    for (let i = 0; i < piers.length; i++) {
      const p = piers[i];
      const tx = -p.dy, ty = p.dx; // 沿海岸切向（码头左右两侧）
      // 优先挑选一侧远岸纯水域作为泊位（同时检查前 1 格与前 2 格侧翼水格），确保帆船与木栈道边缘保留充裕碧水净空绝不擦碰码头板或搁浅岸沙
      const clearSide = sgn =>
        this.type[p.x + p.dx + tx * sgn]?.[p.y + p.dy + ty * sgn] === 'water' &&
        this.type[p.x + p.dx * 2 + tx * sgn]?.[p.y + p.dy * 2 + ty * sgn] === 'water';
      const sideSign = clearSide(1) ? 1 : (clearSide(-1) ? -1 : 0);
      const w = this.tileWorld(p.x, p.y);
      // 码头栈板半宽 0.41、前伸至距岸格中心 2.08；泊位侧移至 ±1.55、外海距 2.75..2.98（端泊 3.30），船艏与码头边缘近乎平行并微朝外海，留出清晰碧水间隙
      const seaDist = sideSign === 0 ? 3.30 : rand(2.75, 2.98);
      const latDist = sideSign * 1.55;
      const bx = w.x + p.dx * seaDist + tx * latDist;
      const bz = w.z + p.dy * seaDist + ty * latDist;
      const baseRotY = Math.atan2(p.dx, p.dy) + (sideSign === 0 ? 0.06 : -sideSign * 0.08);
      const sc = rand(0.92, 1.08);
      boats.push({
        tileX: p.x, tileY: p.y,
        x: bx, y: WATER_Y - 0.02, z: bz,
        rotY: baseRotY,
        scale: sc,
        phase: rand(0, Math.PI * 2),
        seaDist, latDist, sideSign,
      });
    }
    if (!boats.length) return;

    const nB = boats.length;
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';

    const hullTex = makeEnvTimberTextures('hull');
    const sailTex = makeEnvFabricTextures('sail');
    const bannerTex = makeEnvFabricTextures('banner');
    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, map: hullTex.map, bumpMap: hullTex.bumpMap, bumpScale: 0.042,
      roughness: 0.87, metalness: 0.03, envMapIntensity: 0.32,
    });
    const sailMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xe4d8c8 : (isHighland ? 0xf8fbff : 0xfff8ea),
      map: sailTex.map, bumpMap: sailTex.bumpMap, bumpScale: 0.028,
      roughness: 0.85, metalness: 0.0, envMapIntensity: 0.28, side: THREE.DoubleSide,
    });
    const pennantMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xf59e0b : (isHighland ? 0x38bdf8 : 0x3b82f6),
      map: bannerTex.map, bumpMap: bannerTex.bumpMap, bumpScale: 0.024,
      roughness: 0.72, metalness: 0.06, envMapIntensity: 0.32, side: THREE.DoubleSide,
    });

    const boatHullGeo = mergeStaticGeos([
      _tintGeo(makeSailboatHullGeo(), isAshen ? 0x9a7e6e : 0xc29872),
      _tintGeo(makeSailboatTrimGeo(), isAshen ? 0x7d6658 : 0x9e7a58),
    ]);
    const boatHull    = new THREE.InstancedMesh(boatHullGeo, hullMat, nB);
    const boatSail    = new THREE.InstancedMesh(makeSailboatSailGeo(), sailMat, nB);
    const boatPennant = new THREE.InstancedMesh(makeSailboatPennantGeo(), pennantMat, nB);
    boatHull.castShadow = boatSail.castShadow = true;

    // Wave 12：停泊帆船周身轻柔扩散的港湾涟漪水波环（复用预热 _boatRippleGeo + 程序化着色器，零贴图分配，归属同 _veg 组严守 rippleLeak = 0）
    if (!this._boatRippleGeo) this._prewarmSharedEffectGeos();
    const rippleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uSurfTint: { value: new THREE.Color(0xe8fbfc) },
        uAlphaMul: { value: 1.0 },
        uDuskAmt: { value: 0.0 },
        uNightAmt: { value: 0.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(orig.xz, vec2(17.13, 91.7))) * 43758.5453);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uSurfTint;
        uniform float uAlphaMul;
        uniform float uDuskAmt;
        uniform float uNightAmt;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          if (vAlive < 0.5) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          // 椭圆波环贴合修长船身轮廓（Wave 48：正午海沫象牙 -> 黄昏桃金暮晖 -> 静夜银月珍珠反光）
          float d = length(vec2(p.x * 1.42, p.y * 0.96));
          if (d < 0.24 || d > 1.0) discard;
          float t1 = fract(uTime * 0.36 + vPhase);
          float t2 = fract(uTime * 0.36 + vPhase + 0.5);
          float r1 = 0.30 + t1 * 0.66;
          float r2 = 0.30 + t2 * 0.66;
          float w1 = (1.0 - smoothstep(0.0, 0.068, abs(d - r1))) * sin(t1 * 3.14159);
          float w2 = (1.0 - smoothstep(0.0, 0.068, abs(d - r2))) * sin(t2 * 3.14159);
          float crest = clamp(w1 + w2, 0.0, 1.0);
          float shimmer = 0.90 + 0.14 * sin(uTime * 3.8 + d * 14.0 + vPhase * 6.28);
          float alpha = clamp(crest * 0.48 * uAlphaMul * (1.0 - smoothstep(0.76, 1.0, d)), 0.0, 0.58);
          if (alpha <= 0.008) discard;
          vec3 col = mix(uSurfTint, vec3(1.00, 0.85, 0.68), clamp(uDuskAmt * (0.24 + 0.24 * crest), 0.0, 0.46));
          col = mix(col, vec3(0.84, 0.92, 1.00), clamp(uNightAmt * (0.22 + 0.28 * crest), 0.0, 0.46));
          gl_FragColor = vec4(col * shimmer, alpha);
        }
      `,
    });
    const boatRipple = new THREE.InstancedMesh(this._boatRippleGeo, rippleMat, nB);
    boatRipple.renderOrder = 3;
    this._boatRippleMesh = boatRipple;
    this._boatRippleMat = rippleMat;

    const bTileOf = new Int32Array(nB * 2);
    boats.forEach((b, idx) => {
      _BOAT_DUMMY.position.set(b.x, b.y, b.z);
      _BOAT_DUMMY.rotation.set(0, b.rotY, 0);
      _BOAT_DUMMY.scale.setScalar(b.scale);
      _BOAT_DUMMY.updateMatrix();
      boatHull.setMatrixAt(idx, _BOAT_DUMMY.matrix);
      boatSail.setMatrixAt(idx, _BOAT_DUMMY.matrix);
      boatPennant.setMatrixAt(idx, _BOAT_DUMMY.matrix);
      // 涟漪贴水面平展于 WATER_Y + 0.028
      _BOAT_DUMMY.position.set(b.x, WATER_Y + 0.028, b.z);
      _BOAT_DUMMY.rotation.set(0, b.rotY, 0);
      _BOAT_DUMMY.scale.setScalar(b.scale);
      _BOAT_DUMMY.updateMatrix();
      boatRipple.setMatrixAt(idx, _BOAT_DUMMY.matrix);
      bTileOf[idx * 2] = b.tileX;
      bTileOf[idx * 2 + 1] = b.tileY;
    });

    this.scene.add(boatHull, boatSail, boatPennant, boatRipple);
    const vegGroup = {
      meshes: [boatHull, boatSail, boatPennant, boatRipple],
      tileOf: bTileOf,
      base: [
        boatHull.instanceMatrix.array.slice(),
        boatSail.instanceMatrix.array.slice(),
        boatPennant.instanceMatrix.array.slice(),
        boatRipple.instanceMatrix.array.slice(),
      ],
    };
    this._veg.push(vegGroup);
    this._harborBoatTiles = boats.map(b => ({ x: b.tileX, y: b.tileY }));
    this._harborBoatMeta = { vegGroup, items: boats };
  }

  /** Wave 22：开阔港湾航道 3–4 座风化木桶黄铜航灯浮标（严格位于四邻全水格之开阔近岸海面，远离码头/泊船/海蚀柱/海岸线，100% 复用共享几何体，recvShadow=false，随波轻摇且黄昏/夜航亮起暖琥珀航灯，严守迷雾门控） */
  buildHarborChannelBuoys() {
    this._harborBuoys = [];
    if (!this._buoyWoodGeo || !this._buoyBrassGeo || !this._buoyLanternGeo || !this._sparkleDiscGeo) {
      this._prewarmSharedEffectGeos();
    }
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const isOpenWater = (x, y) => {
      if (x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2) return false;
      if (this.type?.[x]?.[y] !== 'water') return false;
      for (const [dx, dy] of card4) {
        if (this.type?.[x + dx]?.[y + dy] !== 'water') return false;
      }
      return true;
    };
    const boatWorldPts = (this._harborBoatMeta?.items || []).map(b => ({ x: b.wx, z: b.wz }));
    const clearOfBoatsAndPiers = (x, y) => {
      const w = this.tileWorld(x, y);
      for (const bp of boatWorldPts) {
        if (Math.hypot(w.x - bp.x, w.z - bp.z) < 3.0) return false;
      }
      for (const p of (this._coastalPierTiles || [])) {
        if (Math.hypot(x - p.x, y - p.y) < 2.1) return false;
      }
      return true;
    };

    const chosen = [];
    // 1) 优先在临海木码头前方 3–4 格开阔航道入口布设浮标（锚定对应码头陆格进行战争迷雾门控）
    for (const p of (this._coastalPierTiles || [])) {
      if (chosen.length >= 4) break;
      const perpX = -p.dy, perpY = p.dx;
      const cands = [
        [p.x + p.dx * 3 + perpX, p.y + p.dy * 3 + perpY],
        [p.x + p.dx * 3 - perpX, p.y + p.dy * 3 - perpY],
        [p.x + p.dx * 3, p.y + p.dy * 3],
        [p.x + p.dx * 4, p.y + p.dy * 4],
      ];
      for (const [bx, by] of cands) {
        if (!isOpenWater(bx, by) || !clearOfBoatsAndPiers(bx, by)) continue;
        if (chosen.some(c => Math.hypot(c.x - bx, c.y - by) < 5.0)) continue;
        chosen.push({ x: bx, y: by, anchorTx: p.x, anchorTy: p.y });
        break;
      }
    }
    // 2) 若码头不足 3 处开阔航道，补充巡海近岸开阔航道浮标（锚定距其 3 格内最近陆岸格）
    if (chosen.length < 3) {
      for (let x = 3; x < MW - 3 && chosen.length < 4; x += 2) {
        for (let y = 3; y < MH - 3 && chosen.length < 4; y += 2) {
          if (!isOpenWater(x, y) || !clearOfBoatsAndPiers(x, y)) continue;
          if (chosen.some(c => Math.hypot(c.x - x, c.y - y) < 6.5)) continue;
          let anchor = null;
          for (const [dx, dy] of card4) {
            for (let d = 2; d <= 4; d++) {
              const lx = x + dx * d, ly = y + dy * d;
              if (this.inBounds(lx, ly) && this.type[lx][ly] !== 'water') {
                anchor = { tx: lx, ty: ly };
                break;
              }
            }
            if (anchor) break;
          }
          if (anchor) chosen.push({ x, y, anchorTx: anchor.tx, anchorTy: anchor.ty });
        }
      }
    }
    if (!chosen.length) return;

    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const buoyTimber = makeEnvTimberTextures('weathered');
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true,
      map: buoyTimber.map, bumpMap: buoyTimber.bumpMap, bumpScale: 0.042,
      roughness: 0.72, metalness: 0.24, envMapIntensity: 0.34,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffd678,
      emissive: 0xff9b24,
      emissiveIntensity: 0.45,
      roughness: 0.32, metalness: 0.05, envMapIntensity: 0.35,
    });
    this.lampMats.push(lanternMat);
    this._buoyLanternMat = lanternMat;

    const haloMat = new THREE.MeshBasicMaterial({
      map: makeSoftParticleTexture(),
      color: 0xffb347,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._buoyHaloMat = haloMat;

    const WATER_Y = -0.52;
    const nB = chosen.length;
    const buoyBodyGeo = mergeStaticGeos([
      _tintGeo(this._buoyWoodGeo.clone(), isAshen ? 0x907664 : 0xb88c64),
      _tintGeo(this._buoyBrassGeo.clone(), isAshen ? 0xa3854d : 0xd0a84c),
    ]);
    const woodInst = new THREE.InstancedMesh(buoyBodyGeo, woodMat, nB);
    const lanternInst = new THREE.InstancedMesh(this._buoyLanternGeo, lanternMat, nB);
    const haloInst = new THREE.InstancedMesh(this._sparkleDiscGeo, haloMat, nB);
    woodInst.frustumCulled = lanternInst.frustumCulled = haloInst.frustumCulled = false;
    woodInst.receiveShadow = lanternInst.receiveShadow = haloInst.receiveShadow = false;
    haloInst.renderOrder = 4;
    haloInst.visible = false;
    for (let i = 0; i < nB; i++) {
      const c = chosen[i];
      const w = this.tileWorld(c.x, c.y);
      woodInst.setMatrixAt(i, _ZERO_MAT);
      lanternInst.setMatrixAt(i, _ZERO_MAT);
      haloInst.setMatrixAt(i, _ZERO_MAT);
      this._harborBuoys.push({
        idx: i, x: c.x, y: c.y,
        wx: w.x, wz: w.z,
        anchorTx: c.anchorTx, anchorTy: c.anchorTy,
        baseY: WATER_Y,
        phase: rand(0, Math.PI * 2),
        yaw: rand(0, Math.PI * 2),
        lastHeave: 0,
        lastTilt: 0,
        lastBeaconBreath: 0,
      });
    }
    woodInst.instanceMatrix.needsUpdate = lanternInst.instanceMatrix.needsUpdate = haloInst.instanceMatrix.needsUpdate = true;
    this.scene.add(woodInst, lanternInst, haloInst);
    this._buoyInst = { wood: woodInst, lantern: lanternInst, halo: haloInst };
  }

  /** Wave 36：浅海湾日光水光焦散与月夜银蓝微波（精选 6 处贴岸浅海湾水格，严避码头/泊船/浮标/石桥，100% 复用预热共享 _coveCausticGeo -> +0/+0 GPU，严格锚定相邻干岸格执行战争迷雾门控） */
  buildShallowCoveCaustics() {
    this._coveCaustics = [];
    this._coveCausticMat = null;
    this._coveCausticHarmony = null;
    if (!this._coveCausticGeo) this._prewarmSharedEffectGeos();
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const piers = this._coastalPierTiles || [];
    const boats = this._harborBoatTiles || [];
    const buoys = this._harborBuoys || [];
    const causeways = this._causewayTiles || [];

    const cands = [];
    for (let x = 2; x < MW - 2; x++) {
      for (let y = 2; y < MH - 2; y++) {
        if (this.type[x][y] !== 'water') continue;
        let landAdj = 0, waterAdj = 0;
        let anchorTx = -1, anchorTy = -1;
        for (const [dx, dy] of card4) {
          const nx = x + dx, ny = y + dy;
          if (!this.inBounds(nx, ny)) continue;
          if (this.type[nx][ny] !== 'water') {
            landAdj++;
            if (anchorTx < 0) { anchorTx = nx; anchorTy = ny; }
          } else {
            waterAdj++;
          }
        }
        if (landAdj < 1 || waterAdj < 1) continue;
        if (piers.some(p => Math.hypot(p.x - x, p.y - y) < 2.2)) continue;
        if (boats.some(b => Math.hypot(b.x - x, b.y - y) < 2.2)) continue;
        if (buoys.some(b => Math.hypot(b.anchorTx - x, b.anchorTy - y) < 2.3)) continue;
        if (causeways.some(c => Math.hypot(c.x - x, c.y - y) < 2.0)) continue;
        const distCastle = this.castlePos ? Math.hypot(x - this.castlePos.x, y - this.castlePos.y) : 99;
        const score = (distCastle <= 9.5 ? 28 - distCastle : 6) + (landAdj >= 2 ? 12 : 4) + ((x * 13 + y * 29) % 7);
        cands.push({ x, y, anchorTx, anchorTy, score });
      }
    }
    cands.sort((a, b) => b.score - a.score);
    const chosen = [];
    const pickWithSep = (minSep) => {
      for (const cd of cands) {
        if (chosen.length >= 6) break;
        if (chosen.every(p => Math.hypot(p.x - cd.x, p.y - cd.y) >= minSep)) {
          chosen.push(cd);
        }
      }
    };
    pickWithSep(5.2);
    if (chosen.length < 6) pickWithSep(2.8);
    if (!chosen.length) return;

    const causticMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uTime: { value: this.time || 0 },
        uCausticCol: { value: new THREE.Color(0x7ff2e2) },
        uAlpha: { value: 0.44 },
        uDusk: { value: 0 },
        uNight: { value: 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            vAlive = step(0.001, length(instanceMatrix[0].xyz));
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uCausticCol;
        uniform float uAlpha;
        uniform float uDusk;
        uniform float uNight;
        varying vec2 vUv;
        varying float vAlive;
        void main() {
          if (vAlive < 0.5) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r >= 1.0) discard;
          float radFade = smoothstep(1.0, 0.22, r);
          float w1 = sin(p.x * 7.8 + uTime * 1.45 + sin(p.y * 6.4 - uTime * 1.10) * 1.15);
          float w2 = cos(p.y * 7.2 - uTime * 1.25 + cos(p.x * 6.0 + uTime * 1.55) * 1.10);
          float web = pow(clamp(1.0 - abs(w1 + w2) * 0.65, 0.0, 1.0), 2.6);
          float glint = pow(clamp(0.5 + 0.5 * sin(p.x * 13.5 - p.y * 11.0 + uTime * 2.6), 0.0, 1.0), 4.0);
          float net = web * 0.78 + glint * 0.42;
          float alpha = clamp(net * radFade * uAlpha, 0.0, 0.58);
          if (alpha <= 0.008) discard;
          vec3 crestGold = mix(vec3(1.00, 0.96, 0.70), vec3(1.00, 0.84, 0.58), uDusk);
          crestGold = mix(crestGold, vec3(0.86, 0.95, 1.00), uNight);
          vec3 col = mix(uCausticCol, crestGold, clamp(glint * 0.65 + web * 0.25, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this._coveCausticMat = causticMat;
    const WATER_Y = -0.52;
    const cInst = new THREE.InstancedMesh(this._coveCausticGeo, causticMat, chosen.length);
    cInst.castShadow = false;
    cInst.receiveShadow = false;
    cInst.frustumCulled = false;
    cInst.renderOrder = 3;
    for (let i = 0; i < chosen.length; i++) {
      const cd = chosen[i];
      const w = this.tileWorld(cd.x, cd.y);
      const rotY = (i * 1.17) % (Math.PI * 2);
      const expl = this.showcaseMode || !this.explored || !!(this.explored[cd.anchorTx]?.[cd.anchorTy]);
      if (expl) {
        _WILD_DUMMY.position.set(w.x, WATER_Y + 0.036, w.z);
        _WILD_DUMMY.rotation.set(0, rotY, 0);
        _WILD_DUMMY.scale.setScalar(1);
        _WILD_DUMMY.updateMatrix();
        cInst.setMatrixAt(i, _WILD_DUMMY.matrix);
      } else {
        cInst.setMatrixAt(i, _ZERO_MAT);
      }
      this._coveCaustics.push({
        idx: i,
        x: w.x, y: WATER_Y + 0.036, z: w.z,
        rotY,
        wx: cd.x,
        wy: cd.y,
        anchorTx: cd.anchorTx,
        anchorTy: cd.anchorTy,
        phase: i * 1.1,
      });
    }
    cInst.instanceMatrix.needsUpdate = true;
    this.scene.add(cInst);
    this._coveCausticInst = cInst;

    // Wave 43：浅海湾黄金时刻水光星芒闪烁（每处浅海湾 3 枚异步四芒星辉，100% 复用共享 _sparkleDiscGeo -> +0/+0 GPU，归属 _veg 锚定邻岸陆格严守零透雾与水格 alpha=0）
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const glintsPerCove = 3;
    const totalGlints = chosen.length * glintsPerCove;
    const glintMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: this.time || 0 },
        uDusk: { value: 0 },
        uNight: { value: 0 },
        uShimmerRes: { value: 1.0 },
        uCamAzim: { value: 0.0 },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        uniform float uNight;
        uniform float uCamAzim;
        varying vec2 vUv;
        varying float vAlive;
        varying float vSpark;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 wc = instanceMatrix[3].xyz;
            float ph = fract(sin(dot(wc.xz, vec2(53.17, 89.41))) * 43758.5453) * 6.28318;
            float azShift = uCamAzim * 0.85 * clamp(uNight, 0.0, 1.0);
            float w1 = 0.5 + 0.5 * sin(uTime * 2.45 + ph + azShift);
            float w2 = 0.5 + 0.5 * sin(uTime * 4.15 - ph * 1.43 - azShift * 0.65);
            vSpark = pow(w1, 2.2) * 0.72 + pow(w2, 3.0) * 0.28;
            float pulseSc = 0.78 + vSpark * 0.48;
            vec3 sp = vec3(position.x * pulseSc, position.y, position.z * pulseSc);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(sp, 1.0);
          #else
            vAlive = 1.0;
            vSpark = 0.7;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uDusk;
        uniform float uNight;
        uniform float uShimmerRes;
        varying vec2 vUv;
        varying float vAlive;
        varying float vSpark;
        void main() {
          if (vAlive < 0.5) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float core = exp(-r2 * 7.5);
          float rayH = exp(-abs(p.y) * 10.5) * exp(-abs(p.x) * 2.6);
          float rayV = exp(-abs(p.x) * 10.5) * exp(-abs(p.y) * 2.6);
          float star = clamp(core * 0.88 + (rayH + rayV) * 0.48, 0.0, 1.0) * smoothstep(1.0, 0.18, r2);
          float nightBoost = clamp(0.72 * uShimmerRes, 0.54, 0.90);
          float phaseBoost = mix(mix(0.68, 0.88, clamp(uDusk, 0.0, 1.0)), nightBoost, clamp(uNight, 0.0, 1.0));
          float alpha = clamp(star * (0.28 + vSpark * 0.72) * phaseBoost, 0.0, 0.88);
          if (alpha <= 0.01) discard;
          vec3 noonCol = mix(vec3(0.80, 0.99, 0.96), vec3(1.00, 1.00, 0.96), core);
          vec3 duskCol = mix(vec3(1.00, 0.74, 0.36), vec3(1.00, 0.96, 0.74), core);
          vec3 nightCol = mix(vec3(0.76, 0.90, 1.00), vec3(0.98, 1.00, 1.00), core);
          vec3 col = mix(mix(noonCol, duskCol, clamp(uDusk, 0.0, 1.0)), nightCol, clamp(uNight, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    glintMat.userData.coveSunGlint = true;
    this._coveGlintMat = glintMat;
    const glintMesh = new THREE.InstancedMesh(this._sparkleDiscGeo, glintMat, totalGlints);
    glintMesh.castShadow = false;
    glintMesh.receiveShadow = false;
    glintMesh.renderOrder = 4;
    const gDummy = new THREE.Object3D();
    const gTileOf = new Int32Array(totalGlints * 2);
    const offsets = [
      [-0.48, -0.34, 0.64],
      [0.44, 0.28, 0.54],
      [-0.10, 0.52, 0.48],
    ];
    let gi = 0;
    for (let i = 0; i < chosen.length; i++) {
      const cd = chosen[i];
      const w = this.tileWorld(cd.x, cd.y);
      for (let j = 0; j < glintsPerCove; j++) {
        const [ox, oz, sc] = offsets[j];
        const ang = (i * 0.95 + j * 1.15);
        const rx = ox * Math.cos(ang) - oz * Math.sin(ang);
        const rz = ox * Math.sin(ang) + oz * Math.cos(ang);
        gDummy.position.set(w.x + rx, WATER_Y + 0.044, w.z + rz);
        gDummy.rotation.set(0, ang, 0);
        gDummy.scale.setScalar(sc);
        gDummy.updateMatrix();
        glintMesh.setMatrixAt(gi, gDummy.matrix);
        gTileOf[gi * 2] = cd.anchorTx;
        gTileOf[gi * 2 + 1] = cd.anchorTy;
        gi++;
      }
    }
    glintMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(glintMesh);
    this._veg = this._veg || [];
    this._veg.push({
      meshes: [glintMesh],
      tileOf: gTileOf,
      base: [glintMesh.instanceMatrix.array.slice()],
    });
    this._coveGlintMesh = glintMesh;
    this._coveGlintCount = totalGlints;
  }

  /** Wave 15/31：远海天际巡航的 4 艘商队轻帆船（沿岛外开阔大洋圆角方环航道缓行，挂载预热共享几何体 V 形羽化白沫尾迹带与黄昏/夜航船艉暖琥珀灯火 -> +0 显存增量，绝不触陆且零水雾干扰） */
  buildHorizonCaravels() {
    this._horizonCaravels = [];
    if (!this._caravelHullGeo || !this._caravelSailGeo || !this._caravelWakeGeo || !this._caravelLanternGeo || !this._caravelGoldGeo || !this._sparkleDiscGeo) {
      this._prewarmSharedEffectGeos();
    }
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    const hullTex = makeEnvTimberTextures('hull');
    const sailTex = makeEnvFabricTextures('sail');
    const hullMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0x9a7e6e : 0xbe946e, vertexColors: true, map: hullTex.map, bumpMap: hullTex.bumpMap, bumpScale: 0.042,
      roughness: 0.86, metalness: 0.03, envMapIntensity: 0.30,
    });
    const sailMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xe6dac8 : (isHighland ? 0xf8fbff : 0xfff8ec),
      vertexColors: true, map: sailTex.map, bumpMap: sailTex.bumpMap, bumpScale: 0.028,
      roughness: 0.84, metalness: 0.0, envMapIntensity: 0.28, side: THREE.DoubleSide,
    });
    const caravelGoldMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xc49546 : 0xe3b74d, roughness: 0.32, metalness: 0.64, envMapIntensity: 0.44,
    });
    // Wave 31：程序化开尔文 V 形海沫尾迹着色器（100% 复用预热 _caravelWakeGeo，receiveShadow=false, depthWrite=false，白昼清沫/黄昏余晖/月夜银涟）
    const vWakeMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uTime: { value: this.time || 0 },
        uDusk: { value: 0 },
        uNight: { value: 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDusk;
        uniform float uNight;
        varying vec2 vUv;
        void main() {
          float t = vUv.y;
          float x = (vUv.x - 0.5) * 2.0;
          float ax = abs(x);
          float arm = 0.11 + t * 0.72;
          float armW = 0.068 + t * 0.095;
          float outerArm = smoothstep(armW * 1.45, 0.0, abs(ax - arm));
          float innerCrest = smoothstep(armW * 1.10, 0.0, abs(ax - arm * 0.64)) * 0.48 * smoothstep(0.08, 0.28, t);
          float keel = exp(-(x * x) / (0.016 + t * 0.10)) * smoothstep(0.92, 0.05, t) * 0.52;
          float ripple1 = 0.74 + 0.26 * sin(t * 24.0 - uTime * 4.2 + ax * 5.0);
          float ripple2 = 0.82 + 0.18 * cos(t * 38.0 - uTime * 5.6 - ax * 9.0);
          float env = smoothstep(0.0, 0.18, t) * pow(smoothstep(1.0, 0.12, t), 1.35) * smoothstep(1.0, 0.84, ax);
          float foam = (outerArm * 0.92 + innerCrest + keel) * ripple1 * ripple2 * env;
          float visScale = mix(1.0, 0.82, uNight);
          float alpha = clamp(foam * 0.54 * visScale, 0.0, 0.58);
          if (alpha <= 0.008) discard;
          vec3 dayFoam = vec3(0.84, 0.96, 1.00);
          vec3 duskFoam = vec3(1.00, 0.88, 0.78);
          vec3 nightFoam = vec3(0.58, 0.76, 0.95);
          vec3 col = mix(dayFoam, duskFoam, clamp(uDusk, 0.0, 1.0));
          col = mix(col, nightFoam, clamp(uNight, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this._caravelWakeMat = vWakeMat;
    // Wave 31：船艉舱暖琥珀航行尾灯（接入 lampMats 随黄昏与静夜自动渐亮，配合共享柔粒贴图光晕零显存增量）
    const sternLanternMat = new THREE.MeshStandardMaterial({
      color: 0xffdf9e,
      emissive: 0xffa62b,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.10,
      envMapIntensity: 0.35,
    });
    this.lampMats.push(sternLanternMat);
    this._caravelLanternMat = sternLanternMat;
    const sternHaloMat = new THREE.SpriteMaterial({
      map: makeSoftParticleTexture(),
      color: 0xffb84d,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    this._caravelHaloMat = sternHaloMat;
    // Wave 51：黄昏/夜间远海轻帆船船艉提灯正下方水面暖琥珀碎波倒影（正午严格隐藏零过绘，100% 复用共享 _sparkleDiscGeo -> +0/+0 GPU）
    const sternGlintMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: this.time || 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          // 沿尾流纵轴拉长的三段水波碎金光斑（边缘平滑归零，模拟提灯暖光在波脊上碎裂跃动且零方框接缝）
          float edgeMask = smoothstep(1.0, 0.36, abs(p.y)) * smoothstep(1.0, 0.38, abs(p.x));
          float env = exp(-(p.x * p.x * 4.6 + p.y * p.y * 1.95)) * edgeMask;
          float bars = 0.52 + 0.48 * sin(p.y * 14.5 - uTime * 5.2 + sin(p.x * 5.0 + uTime * 2.1) * 0.8);
          float spark = pow(clamp(bars, 0.0, 1.0), 1.85);
          float flick = 0.86 + 0.14 * sin(uTime * 6.4 + p.y * 4.0);
          float alpha = clamp(env * (0.28 + 0.72 * spark) * flick * uOpacity, 0.0, 0.84);
          if (alpha <= 0.01) discard;
          vec3 col = mix(vec3(1.00, 0.62, 0.18), vec3(1.00, 0.90, 0.58), clamp(env * spark, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this._caravelGlintMat = sternGlintMat;

    const lanes = [
      { radius: 48.0, ang: 2.38, speed: 0.022, scale: 1.18, phase: 0.4 },  // 西南外海航线（开局海岸即见）
      { radius: 50.5, ang: 0.68, speed: -0.019, scale: 1.12, phase: 2.0 }, // 东南开阔洋面
      { radius: 52.0, ang: -1.15, speed: 0.021, scale: 1.24, phase: 3.7 }, // 东北远海贸易线
      { radius: 49.5, ang: -2.42, speed: -0.018, scale: 1.08, phase: 5.1 }, // 西北远海航线
    ];
    const WATER_Y = -0.52;
    const lanePt = (r, a) => {
      const ca = Math.cos(a), sa = Math.sin(a);
      return {
        x: r * Math.sign(ca) * Math.pow(Math.abs(ca), 0.52),
        z: r * Math.sign(sa) * Math.pow(Math.abs(sa), 0.52),
      };
    };

    const nCv = lanes.length;
    const mkCvInst = (geo, mat, ro = 0) => {
      const im = new THREE.InstancedMesh(geo, mat, nCv);
      im.castShadow = false;
      im.receiveShadow = false;
      im.frustumCulled = false;
      if (ro) im.renderOrder = ro;
      this.scene.add(im);
      return im;
    };
    const hullInst = mkCvInst(this._caravelHullGeo, hullMat);
    const sailInst = mkCvInst(this._caravelSailGeo, sailMat);
    const goldInst = mkCvInst(this._caravelGoldGeo, caravelGoldMat);
    const lanternInst = mkCvInst(this._caravelLanternGeo, sternLanternMat);
    const wakeInst = mkCvInst(this._caravelWakeGeo, vWakeMat, 3);
    const glintInst = mkCvInst(this._sparkleDiscGeo, sternGlintMat, 4);
    glintInst.visible = false;
    this._caravelInst = { hullInst, sailInst, goldInst, lanternInst, wakeInst, glintInst };

    for (let idx = 0; idx < nCv; idx++) {
      const ln = lanes[idx];
      const p0 = lanePt(ln.radius, ln.ang);
      const p1 = lanePt(ln.radius, ln.ang + Math.sign(ln.speed) * 0.012);
      const yaw = Math.atan2(p1.x - p0.x, p1.z - p0.z);

      _CARAVEL_TMP_OBJ.position.set(p0.x, WATER_Y - 0.02, p0.z);
      _CARAVEL_TMP_OBJ.rotation.set(0, yaw, 0);
      _CARAVEL_TMP_OBJ.scale.setScalar(ln.scale);
      _CARAVEL_TMP_OBJ.updateMatrix();
      _CARAVEL_BASE_MAT.copy(_CARAVEL_TMP_OBJ.matrix);

      hullInst.setMatrixAt(idx, _CARAVEL_BASE_MAT);
      sailInst.setMatrixAt(idx, _CARAVEL_BASE_MAT);
      goldInst.setMatrixAt(idx, _CARAVEL_BASE_MAT);
      lanternInst.setMatrixAt(idx, _CARAVEL_BASE_MAT);

      _CARAVEL_TMP_OBJ.position.set(0, 0.055, 0);
      _CARAVEL_TMP_OBJ.rotation.set(0, 0, 0);
      _CARAVEL_TMP_OBJ.scale.set(1, 1, 1);
      _CARAVEL_TMP_OBJ.updateMatrix();
      _CARAVEL_FINAL_MAT.multiplyMatrices(_CARAVEL_BASE_MAT, _CARAVEL_TMP_OBJ.matrix);
      wakeInst.setMatrixAt(idx, _CARAVEL_FINAL_MAT);

      _CARAVEL_TMP_OBJ.position.set(0, 0.068, -0.82);
      _CARAVEL_TMP_OBJ.rotation.set(0, 0, 0);
      _CARAVEL_TMP_OBJ.scale.set(0.62, 1.0, 1.38);
      _CARAVEL_TMP_OBJ.updateMatrix();
      _CARAVEL_FINAL_MAT.multiplyMatrices(_CARAVEL_BASE_MAT, _CARAVEL_TMP_OBJ.matrix);
      glintInst.setMatrixAt(idx, _CARAVEL_FINAL_MAT);

      const sternHalo = new THREE.Sprite(sternHaloMat);
      sternHalo.position.set(p0.x - Math.sin(yaw) * 0.60 * ln.scale, WATER_Y - 0.02 + 0.42 * ln.scale, p0.z - Math.cos(yaw) * 0.60 * ln.scale);
      sternHalo.scale.setScalar(0.88 * ln.scale);
      sternHalo.visible = false;
      this.scene.add(sternHalo);

      this._horizonCaravels.push({
        idx,
        scale: ln.scale,
        sternHalo,
        radius: ln.radius,
        ang: ln.ang,
        speed: ln.speed,
        phase: ln.phase,
        baseY: WATER_Y - 0.02,
      });
    }
    hullInst.instanceMatrix.needsUpdate = sailInst.instanceMatrix.needsUpdate = goldInst.instanceMatrix.needsUpdate = true;
    lanternInst.instanceMatrix.needsUpdate = wakeInst.instanceMatrix.needsUpdate = glintInst.instanceMatrix.needsUpdate = true;
    this._caravelCollectorUpgrade = {
      count: this._horizonCaravels.length,
      hasFigurehead: true,
      hasCrowsNest: true,
      hasHeraldicCross: true,
      hasTransomWindows: true,
      hasPennant: true,
    };
  }

  /** Wave 20：远海天际 4 座风化海蚀柱礁岛（位于可玩大陆与外海商船航道之外 R>=55，全复用预热共享几何体 -> +0 GPU 增量，零迷雾/水格碰撞，完美收束群岛大洋天际线） */
  buildHorizonSeaStacks() {
    this._horizonSeaStacks = [];
    if (!this._seaStackRockGeo || !this._seaStackCapGeo || !this._seaStackFoamGeo) {
      this._prewarmSharedEffectGeos();
    }
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    const stackGranite = makeEnvCliffTextures('granite');
    const stackBasalt = makeEnvCliffTextures('basalt');
    const stackFoliage = makeEnvFoliageTextures('pine');
    const rockMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0x76696c : (isHighland ? 0x94a2b2 : 0x96a2ae),
      map: stackGranite.map, bumpMap: stackGranite.bumpMap, bumpScale: 0.055,
      roughness: 0.90, metalness: 0.03, envMapIntensity: 0.30,
    });
    const volRockMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0x6e6066 : 0x787480,
      map: stackBasalt.map, bumpMap: stackBasalt.bumpMap, bumpScale: 0.055,
      roughness: 0.90, metalness: 0.04, envMapIntensity: 0.28,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0x827264 : (isHighland ? 0x6a9a72 : 0x5c9652),
      map: stackFoliage.map, bumpMap: stackFoliage.bumpMap, bumpScale: 0.036,
      roughness: 0.89, metalness: 0.0, envMapIntensity: 0.26,
    });
    this._seaStackRimMats = [rockMat, volRockMat, capMat];
    // Wave 60：远海海蚀柱黄昏/午夜天际水影柔光反射（100% 复用预热共享 _sparkleDiscGeo -> +0/+0 GPU，正午严格隐藏，黄昏暖暮金/午夜银月辉）
    const reflMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: this.time || 0 },
        uColor: { value: new THREE.Color(0xff9658) },
        uOpacity: { value: 0 },
        uFogColor: { value: new THREE.Color(0x8cc2eb) },
        uFogNear: { value: 72.0 },
        uFogFar: { value: 184.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uOpacity;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec2 vUv;
        varying float vFogDepth;
        void main() {
          if (uOpacity <= 0.005) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float edge = smoothstep(1.0, 0.14, r2);
          float ripple = 0.72 + 0.28 * sin(p.y * 16.0 - uTime * 2.1 + sin(p.x * 5.0) * 0.8);
          float sheen = exp(-p.x * p.x * 2.4 - p.y * p.y * 1.35);
          float fogFade = 1.0 - smoothstep(uFogNear, uFogFar, vFogDepth) * 0.78;
          float alpha = clamp(sheen * ripple * edge * uOpacity * fogFade, 0.0, 0.50);
          if (alpha <= 0.006) discard;
          gl_FragColor = vec4(mix(uColor, vec3(1.0, 0.96, 0.86), sheen * 0.35), alpha);
        }
      `,
    });
    this._seaStackReflMat = reflMat;
    const foamMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(isAshen ? 0xc8d4dc : 0xeaf8ff) },
        uSurfTint: { value: new THREE.Color(0xe8fbfc) },
        uAlphaMul: { value: 1.0 },
        uDuskAmt: { value: 0.0 },
        uNightAmt: { value: 0.0 },
        uFogColor: { value: new THREE.Color(0x8cc2eb) },
        uFogNear: { value: 72.0 },
        uFogFar: { value: 184.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vFogDepth;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uColor;
        uniform vec3 uSurfTint;
        uniform float uAlphaMul;
        uniform float uDuskAmt;
        uniform float uNightAmt;
        uniform vec3 uFogColor;
        uniform float uFogNear;
        uniform float uFogFar;
        varying vec2 vUv;
        varying float vFogDepth;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float ang = atan(p.y, p.x);
          float wobble = sin(ang * 5.0 + uTime * 1.1) * 0.035 + cos(ang * 3.0 - uTime * 0.8) * 0.030;
          float r = length(p) + wobble;
          // 内外双层柔和羽化拍岸白浪圈（Wave 48/66：正午象牙白 -> 黄昏暖桃金 -> 静夜银月珍珠辉，并柔和融入远海大气雾）
          float ring1 = exp(-pow((r - 0.62) / 0.11, 2.0));
          float ring2 = exp(-pow((r - (0.76 + 0.04 * sin(uTime * 1.4))) / 0.085, 2.0)) * 0.55;
          float crest = clamp(ring1 + ring2, 0.0, 1.0);
          float fade = smoothstep(0.36, 0.52, r) * (1.0 - smoothstep(0.78, 0.96, r));
          float fogK = smoothstep(uFogNear, uFogFar, vFogDepth);
          float a = clamp(crest * fade * 0.54 * uAlphaMul * (1.0 - fogK * 0.72), 0.0, 0.56);
          if (a <= 0.01) discard;
          vec3 col = mix(uSurfTint, uColor * uSurfTint, 0.22);
          col = mix(col, vec3(1.00, 0.84, 0.68), clamp(uDuskAmt * (0.24 + 0.24 * crest), 0.0, 0.46));
          col = mix(col, vec3(0.84, 0.92, 1.00), clamp(uNightAmt * (0.22 + 0.28 * crest), 0.0, 0.46));
          col = mix(col, uFogColor, fogK * 0.78);
          gl_FragColor = vec4(col, a);
        }
      `,
    });
    this._seaStackFoamMat = foamMat;
    // Wave 37：远海海蚀柱基底缓漂低空沿岸海雾轻纱共享材质（100% 复用共享 _sparkleDiscGeo + makeSoftParticleTexture -> geoΔ=0, texΔ=0）
    const mistMat = new THREE.MeshBasicMaterial({
      map: makeSoftParticleTexture(),
      color: 0xe6f9ff,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      fog: true,
    });
    this._seaStackMistMat = mistMat;
    // Wave 51：外海海蚀柱白昼明朗象牙海沫飞沫微粒（无缝过渡至黄昏暖琥珀霞雾与静夜清银薄雾，100% 复用 _sparkleDiscGeo + makeSoftParticleTexture -> +0/+0 GPU）
    const sprayMat = new THREE.MeshBasicMaterial({
      map: makeSoftParticleTexture(),
      color: 0xf4fcff,
      transparent: true,
      opacity: 0.46,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      fog: true,
    });
    this._seaStackSprayMat = sprayMat;
    const WATER_Y = -0.52;
    // 严格坐落于可玩格 [-40..40] 与外海帆船航道 [-52..52] 之外，绝不与迷雾或商船碰撞；
    // Wave 66：新增 4 座正北/正东/正南/正西远洋双峰群岛剪影 (R≈102..106，100% 复用共享几何体与材质 -> +0/+0 GPU)，360° 极限拉远环绕皆具层次分明的绘本海天远景
    const specs = [
      { x: -55.0, z:  36.0, scale: 1.38, rotY: 0.45, phase: 0.2, volcanic: false, outer: false }, // 西南开阔海平线（开局港湾远景）
      { x:  56.0, z:  42.0, scale: 1.48, rotY: 1.95, phase: 1.8, volcanic: false, outer: false }, // 东南碧海远礁
      { x:  55.0, z: -44.0, scale: 1.44, rotY: 3.30, phase: 3.4, volcanic: true,  outer: false }, // 东北龙域玄武海蚀柱
      { x: -56.0, z: -38.0, scale: 1.32, rotY: 4.85, phase: 5.0, volcanic: false, outer: false }, // 西北寒风礁柱
      { x:  10.0, z: -102.0, scale: 1.88, scaleY: 0.78, rotY: 0.92, phase: 1.1, volcanic: true,  outer: true }, // 正北远洋群岛低伏剪影 (0° 轨道远景)
      { x: 104.0, z:   -8.0, scale: 1.82, scaleY: 0.74, rotY: 2.48, phase: 2.7, volcanic: false, outer: true }, // 正东远洋群岛低伏剪影 (90° 轨道远景)
      { x: -12.0, z:  102.0, scale: 1.86, scaleY: 0.76, rotY: 4.10, phase: 4.3, volcanic: false, outer: true }, // 正南远洋群岛低伏剪影 (180° 轨道远景)
      { x: -104.0, z:  10.0, scale: 1.78, scaleY: 0.72, rotY: 5.55, phase: 5.8, volcanic: false, outer: true }, // 正西远洋群岛低伏剪影 (270° 轨道远景)
    ];
    this._outerArchipelagoCount = 4;
    const mistConfigs = [
      { rad: 2.05, baseY: 0.74, sx: 3.6, sz: 2.6, tiltX: 0.14, tiltZ:  0.06, speed:  0.11, phaseOff: 0.3 },
      { rad: 2.35, baseY: 1.26, sx: 3.2, sz: 2.3, tiltX: 0.22, tiltZ: -0.08, speed: -0.09, phaseOff: 2.4 },
      { rad: 1.88, baseY: 0.98, sx: 2.9, sz: 2.1, tiltX: 0.18, tiltZ:  0.05, speed:  0.08, phaseOff: 4.5 },
    ];
    const sprayConfigs = [
      { rad: 1.92, baseY: 0.30, rise: 0.58, sc: 1.48, phaseOff: 0.0 },
      { rad: 2.12, baseY: 0.26, rise: 0.64, sc: 1.32, phaseOff: 2.1 },
      { rad: 1.98, baseY: 0.34, rise: 0.54, sc: 1.40, phaseOff: 4.2 },
    ];
    const normRockMats = [];
    const volRockMats = [];
    const capMats = [];
    const nStacks = specs.length;
    const nMistTotal = nStacks * mistConfigs.length;
    const nSprayTotal = nStacks * sprayConfigs.length;
    const foamInst = new THREE.InstancedMesh(this._seaStackFoamGeo, foamMat, nStacks);
    foamInst.castShadow = foamInst.receiveShadow = false;
    foamInst.frustumCulled = false;
    const reflInst = new THREE.InstancedMesh(this._sparkleDiscGeo, reflMat, nStacks);
    reflInst.castShadow = reflInst.receiveShadow = false;
    reflInst.frustumCulled = false;
    reflInst.renderOrder = 3;
    reflInst.visible = false;
    const mistInst = new THREE.InstancedMesh(this._sparkleDiscGeo, mistMat, nMistTotal);
    mistInst.castShadow = mistInst.receiveShadow = false;
    mistInst.frustumCulled = false;
    mistInst.renderOrder = 4;
    const sprayInst = new THREE.InstancedMesh(this._sparkleDiscGeo, sprayMat, nSprayTotal);
    sprayInst.castShadow = sprayInst.receiveShadow = false;
    sprayInst.frustumCulled = false;
    sprayInst.renderOrder = 5;

    let mistCursor = 0;
    let sprayCursor = 0;
    for (let si = 0; si < nStacks; si++) {
      const sp = specs[si];
      const sy = (sp.outer && sp.scaleY) ? (sp.scale * sp.scaleY) : sp.scale;
      const sz = (sp.outer && sp.scaleY) ? (sp.scale * 0.92) : sp.scale;
      _BOAT_DUMMY.position.set(sp.x, WATER_Y, sp.z);
      _BOAT_DUMMY.rotation.set(0, sp.rotY, 0);
      _BOAT_DUMMY.scale.set(sp.scale, sy, sz);
      _BOAT_DUMMY.updateMatrix();
      const baseMat = _BOAT_DUMMY.matrix.clone();

      const rockArr = sp.volcanic ? volRockMats : normRockMats;
      rockArr.push(baseMat.clone());
      capMats.push(baseMat.clone());
      if (sp.outer) {
        _BOAT_DUMMY.position.set(2.85, -0.38, -0.95);
        _BOAT_DUMMY.rotation.set(0, 1.65, 0);
        _BOAT_DUMMY.scale.set(1.12, 0.56, 1.04);
        _BOAT_DUMMY.updateMatrix();
        const shMat = new THREE.Matrix4().multiplyMatrices(baseMat, _BOAT_DUMMY.matrix);
        rockArr.push(shMat);
        capMats.push(shMat.clone());

        _BOAT_DUMMY.position.set(-2.35, -0.46, 0.72);
        _BOAT_DUMMY.rotation.set(0, 3.25, 0);
        _BOAT_DUMMY.scale.set(0.92, 0.44, 0.88);
        _BOAT_DUMMY.updateMatrix();
        rockArr.push(new THREE.Matrix4().multiplyMatrices(baseMat, _BOAT_DUMMY.matrix));
      }

      _BOAT_DUMMY.position.set(0, 0.05, 0);
      _BOAT_DUMMY.rotation.set(0, 0, 0);
      _BOAT_DUMMY.scale.set(1, 1, 1);
      _BOAT_DUMMY.updateMatrix();
      _SEASTACK_FINAL_MAT.multiplyMatrices(baseMat, _BOAT_DUMMY.matrix);
      foamInst.setMatrixAt(si, _SEASTACK_FINAL_MAT);

      _BOAT_DUMMY.position.set(0, 0.04, 0);
      _BOAT_DUMMY.rotation.set(0, 0, 0);
      _BOAT_DUMMY.scale.set(6.4, 1, 7.6);
      _BOAT_DUMMY.updateMatrix();
      _SEASTACK_FINAL_MAT.multiplyMatrices(baseMat, _BOAT_DUMMY.matrix);
      reflInst.setMatrixAt(si, _SEASTACK_FINAL_MAT);

      const mistWisps = [];
      for (let wi = 0; wi < mistConfigs.length; wi++) {
        const mc = mistConfigs[wi];
        const ph = sp.phase + mc.phaseOff;
        _BOAT_DUMMY.position.set(Math.cos(ph) * mc.rad, mc.baseY, Math.sin(ph) * mc.rad);
        _BOAT_DUMMY.rotation.set(mc.tiltX, -ph * 0.65, mc.tiltZ);
        _BOAT_DUMMY.scale.set(mc.sx, 1, mc.sz);
        _BOAT_DUMMY.updateMatrix();
        _SEASTACK_FINAL_MAT.multiplyMatrices(baseMat, _BOAT_DUMMY.matrix);
        mistInst.setMatrixAt(mistCursor, _SEASTACK_FINAL_MAT);
        mistWisps.push({
          instIdx: mistCursor++,
          rad: mc.rad,
          baseY: mc.baseY,
          sx: mc.sx,
          sz: mc.sz,
          tiltX: mc.tiltX,
          tiltZ: mc.tiltZ,
          speed: mc.speed,
          phase: ph,
        });
      }
      const sprayMotes = [];
      for (let ki = 0; ki < sprayConfigs.length; ki++) {
        const scfg = sprayConfigs[ki];
        const sph = sp.phase + scfg.phaseOff;
        _BOAT_DUMMY.position.set(Math.cos(sph) * scfg.rad, scfg.baseY, Math.sin(sph) * scfg.rad);
        _BOAT_DUMMY.rotation.set(0.54, -sph, 0.14);
        _BOAT_DUMMY.scale.setScalar(scfg.sc);
        _BOAT_DUMMY.updateMatrix();
        _SEASTACK_FINAL_MAT.multiplyMatrices(baseMat, _BOAT_DUMMY.matrix);
        sprayInst.setMatrixAt(sprayCursor, _SEASTACK_FINAL_MAT);
        sprayMotes.push({
          instIdx: sprayCursor++,
          rad: scfg.rad,
          baseY: scfg.baseY,
          rise: scfg.rise,
          sc: scfg.sc,
          phase: sph,
        });
      }
      this._horizonSeaStacks.push({ baseMat, foamIdx: si, mistWisps, sprayMotes, phase: sp.phase, x: sp.x, z: sp.z, scale: sp.scale });
    }
    const mkStaticInst = (geo, mat, mats) => {
      if (!mats.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, mats.length);
      im.castShadow = im.receiveShadow = false;
      im.frustumCulled = false;
      for (let i = 0; i < mats.length; i++) im.setMatrixAt(i, mats[i]);
      im.instanceMatrix.needsUpdate = true;
      this.scene.add(im);
      return im;
    };
    const rockInst = mkStaticInst(this._seaStackRockGeo, rockMat, normRockMats);
    const volRockInst = mkStaticInst(this._seaStackRockGeo, volRockMat, volRockMats);
    const capInst = mkStaticInst(this._seaStackCapGeo, capMat, capMats);
    foamInst.instanceMatrix.needsUpdate = reflInst.instanceMatrix.needsUpdate = true;
    mistInst.instanceMatrix.needsUpdate = sprayInst.instanceMatrix.needsUpdate = true;
    this.scene.add(foamInst, reflInst, mistInst, sprayInst);
    this._seaStackInst = { rockInst, volRockInst, capInst, foamInst, reflInst, mistInst, sprayInst };
  }

  /** Wave 11：盘旋于港湾与碧海码头的 7 只优雅海岸白鸥（与高山褐色雄鹰剪影/高度/椭圆航迹鲜明区分，严格受迷雾遮蔽且零每帧分配） */
  buildCoastalSeagulls() {
    this.seagulls = [];
    if (!this._seagullBodyGeo) this._prewarmSharedEffectGeos();
    const isAshen = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome === 'ashen';
    this._seagullBodyMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xdad5cf : 0xf6f9fc, roughness: 0.80, metalness: 0.02, envMapIntensity: 0.30, side: THREE.DoubleSide,
    });
    this._seagullWingMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xc2bcb5 : 0xe4edf6, roughness: 0.82, metalness: 0.02, envMapIntensity: 0.30, side: THREE.DoubleSide,
    });
    this._seagullTipMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0x2c282b : 0x3b4452, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.28, side: THREE.DoubleSide,
    });

    // 优先围绕渔港码头与开阔临海湾岸选取 7 处锚点（锚定陆岸格以便严格迷雾隐匿）
    const anchors = [];
    for (const p of (this._coastalPierTiles || [])) {
      const w = this.tileWorld(p.x, p.y);
      anchors.push({
        tx: p.x, ty: p.y,
        cx: w.x + p.dx * 2.6, cz: w.z + p.dy * 2.6,
        rx: rand(3.2, 4.8), rz: rand(2.2, 3.4),
        tilt: Math.atan2(p.dx, p.dy),
      });
    }
    const coastPool = [];
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let x = 2; x < MW - 2; x += 2) for (let y = 2; y < MH - 2; y += 2) {
      if (this.type[x][y] !== 'grass') continue;
      for (const [dx, dy] of card4) {
        if (this.type[x + dx]?.[y + dy] === 'water' && this.type[x + dx * 2]?.[y + dy * 2] === 'water') {
          coastPool.push({ x, y, dx, dy });
          break;
        }
      }
    }
    while (anchors.length < 7 && coastPool.length) {
      const pickIdx = Math.floor(Math.random() * coastPool.length);
      const c = coastPool.splice(pickIdx, 1)[0];
      if (anchors.some(a => Math.hypot(a.tx - c.x, a.ty - c.y) < 4.5) && coastPool.length > 3) continue;
      const w = this.tileWorld(c.x, c.y);
      anchors.push({
        tx: c.x, ty: c.y,
        cx: w.x + c.dx * 2.8, cz: w.z + c.dy * 2.8,
        rx: rand(3.4, 5.2), rz: rand(2.3, 3.6),
        tilt: Math.atan2(c.dx, c.dy),
      });
    }

    const nG = anchors.length;
    if (nG > 0) {
      this._gullBodyInst = new THREE.InstancedMesh(this._seagullBodyGeo, this._seagullBodyMat, nG);
      this._gullWingInst = new THREE.InstancedMesh(this._seagullWingGeo, this._seagullWingMat, nG * 2);
      this._gullTipInst  = new THREE.InstancedMesh(this._seagullTipGeo,  this._seagullTipMat,  nG * 2);
      this._gullBodyInst.frustumCulled = this._gullWingInst.frustumCulled = this._gullTipInst.frustumCulled = false;
      this._gullBodyInst.castShadow = this._gullWingInst.castShadow = this._gullTipInst.castShadow = false;
      for (let gi = 0; gi < nG; gi++) {
        const anc = anchors[gi];
        const dir = gi % 2 === 0 ? 1 : -1;
        this._gullBodyInst.setMatrixAt(gi, _ZERO_MAT);
        this._gullWingInst.setMatrixAt(gi * 2, _ZERO_MAT);
        this._gullWingInst.setMatrixAt(gi * 2 + 1, _ZERO_MAT);
        this._gullTipInst.setMatrixAt(gi * 2, _ZERO_MAT);
        this._gullTipInst.setMatrixAt(gi * 2 + 1, _ZERO_MAT);
        this.seagulls.push({
          visible: false,
          position: new THREE.Vector3(anc.cx, 4.5, anc.cz),
          userData: {
            idx: gi,
            scale: rand(0.76, 0.98),
            tx: anc.tx, ty: anc.ty,
            cx: anc.cx, cz: anc.cz,
            rx: anc.rx, rz: anc.rz,
            cosT: Math.cos(anc.tilt), sinT: Math.sin(anc.tilt),
            h: rand(3.7, 6.0),
            ph: rand(0, Math.PI * 2),
            sp: rand(0.32, 0.48),
            dir,
            flapFreq: rand(5.8, 7.2),
            glideOffset: rand(0, Math.PI * 2),
          },
        });
      }
      this._gullBodyInst.instanceMatrix.needsUpdate = true;
      this._gullWingInst.instanceMatrix.needsUpdate = true;
      this._gullTipInst.instanceMatrix.needsUpdate = true;
      this.scene.add(this._gullBodyInst, this._gullWingInst, this._gullTipInst);
    } else {
      this._gullBodyInst = this._gullWingInst = this._gullTipInst = null;
    }
  }

  /** Wave 19：盘旋于我方大城堡蓝金尖塔上空的 4 只雪白信鸽（2 个 InstancedMesh 渲染 4 身 + 8 翼：12 -> 2 Meshes，严守迷雾门控） */
  buildCitadelDoves() {
    this.citadelDoves = [];
    this._doveBodyInst = this._doveWingInst = null;
    if (!this.castlePos) return;
    if (!this._doveBodyGeo || !this._doveWingGeo) this._prewarmSharedEffectGeos();
    const isAshen = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome === 'ashen';
    this._doveBodyMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xf2ece4 : 0xffffff,
      emissive: isAshen ? 0xffe8cc : 0xfff8e7,
      emissiveIntensity: 0.14,
      roughness: 0.72,
      metalness: 0.0,
      envMapIntensity: 0.34,
      side: THREE.DoubleSide,
    });
    this._doveWingMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0xe7dfd5 : 0xf6f3ea,
      emissive: isAshen ? 0xfde6c4 : 0xfef3c7,
      emissiveIntensity: 0.10,
      roughness: 0.76,
      metalness: 0.0,
      envMapIntensity: 0.32,
      side: THREE.DoubleSide,
    });

    const cw = this.tileWorld(this.castlePos.x, this.castlePos.y);
    const orbitConfigs = [
      { rx: 2.15, rz: 1.95, hOff: 4.55, ph: 0.25, sp: 0.56, dir: 1,  scale: 0.62, flapFreq: 7.4, glideOff: 0.4 },
      { rx: 2.55, rz: 2.25, hOff: 5.05, ph: 1.85, sp: 0.50, dir: 1,  scale: 0.58, flapFreq: 7.9, glideOff: 2.1 },
      { rx: 2.85, rz: 2.50, hOff: 5.45, ph: 3.55, sp: 0.46, dir: -1, scale: 0.64, flapFreq: 7.1, glideOff: 3.8 },
      { rx: 2.30, rz: 2.05, hOff: 4.80, ph: 5.05, sp: 0.53, dir: 1,  scale: 0.56, flapFreq: 8.2, glideOff: 5.2 },
    ];
    const nD = orbitConfigs.length;
    this._doveBodyInst = new THREE.InstancedMesh(this._doveBodyGeo, this._doveBodyMat, nD);
    this._doveWingInst = new THREE.InstancedMesh(this._doveWingGeo, this._doveWingMat, nD * 2);
    this._doveBodyInst.frustumCulled = this._doveWingInst.frustumCulled = false;
    this._doveBodyInst.castShadow = this._doveWingInst.castShadow = false;
    for (let di = 0; di < nD; di++) {
      const cfg = orbitConfigs[di];
      this._doveBodyInst.setMatrixAt(di, _ZERO_MAT);
      this._doveWingInst.setMatrixAt(di * 2, _ZERO_MAT);
      this._doveWingInst.setMatrixAt(di * 2 + 1, _ZERO_MAT);
      this.citadelDoves.push({
        visible: false,
        position: new THREE.Vector3(cw.x, cw.y + cfg.hOff, cw.z),
        userData: {
          idx: di,
          tx: this.castlePos.x,
          ty: this.castlePos.y,
          cx: cw.x,
          cz: cw.z,
          baseY: cw.y,
          rx: cfg.rx,
          rz: cfg.rz,
          hOff: cfg.hOff,
          ph: cfg.ph,
          sp: cfg.sp,
          dir: cfg.dir,
          baseScale: cfg.scale,
          flapFreq: cfg.flapFreq,
          glideOffset: cfg.glideOff,
        },
      });
    }
    this._doveBodyInst.instanceMatrix.needsUpdate = true;
    this._doveWingInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this._doveBodyInst, this._doveWingInst);
  }

  /** Wave 8/19：单批次复用池化烟囱与矿炉升腾炊烟系统（含先知小屋 seer_hut 与弓箭手营房 dwelling_archer 农舍炊烟，严格受战争迷雾遮蔽，零每帧分配与显存泄漏） */
  buildSmokeWisps() {
    const emitters = [];
    for (const o of this.objects.values()) {
      const w = this.tileWorld(o.x, o.y);
      if (o.kind === 'castle') {
        emitters.push({ tx: o.x, ty: o.y, x: w.x + 0.72, y: w.y + 3.45, z: w.z - 0.36, riseH: 2.55, r: 0.95, g: 0.92, b: 0.88, maxAlpha: 0.50, kind: 'castle' });
      } else if (o.kind === 'enemyCastle') {
        emitters.push({ tx: o.x, ty: o.y, x: w.x + 0.64, y: w.y + 3.65, z: w.z - 0.32, riseH: 2.85, r: 0.48, g: 0.42, b: 0.46, maxAlpha: 0.54, kind: 'enemyCastle' });
      } else if (o.kind === 'landmark' && o.data?.landmark === 'witch_hut') {
        emitters.push({ tx: o.x, ty: o.y, x: w.x + 0.34, y: w.y + 1.94, z: w.z - 0.18, riseH: 2.20, r: 0.84, g: 0.92, b: 0.84, maxAlpha: 0.48, kind: 'witch_hut' });
      } else if (o.kind === 'landmark' && o.data?.landmark === 'seer_hut') {
        emitters.push({ tx: o.x, ty: o.y, x: w.x - 0.36, y: w.y + 1.72, z: w.z - 0.34, riseH: 2.15, r: 0.90, g: 0.95, b: 0.90, maxAlpha: 0.46, kind: 'seer_hut' });
      } else if (o.kind === 'landmark' && o.data?.landmark === 'dwelling_archer') {
        emitters.push({ tx: o.x, ty: o.y, x: w.x - 0.44, y: w.y + 1.62, z: w.z - 0.34, riseH: 2.10, r: 0.94, g: 0.91, b: 0.85, maxAlpha: 0.46, kind: 'dwelling_archer' });
      } else if (o.kind === 'mine' && (o.data?.mine === 'ore' || o.data?.mine === 'sawmill')) {
        emitters.push({ tx: o.x, ty: o.y, x: w.x + 0.28, y: w.y + 1.56, z: w.z - 0.12, riseH: 2.00, r: 0.88, g: 0.84, b: 0.80, maxAlpha: 0.46, kind: o.data.mine });
      }
    }
    this._smokeEmitters = emitters;
    if (!emitters.length) { this._smokePoints = null; return; }

    const N = 72;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const alpha = new Float32Array(N);
    const meta = [];
    for (let i = 0; i < N; i++) {
      const emIdx = i % emitters.length;
      const em = emitters[emIdx];
      const slotInEm = Math.floor(i / emitters.length);
      const perEm = Math.max(1, Math.ceil(N / emitters.length));
      const phase0 = (slotInEm / perEm) + rand(-0.04, 0.04);
      meta.push({
        emIdx,
        phase0: ((phase0 % 1) + 1) % 1,
        speed: rand(0.15, 0.22),
        seed: rand(0, Math.PI * 2),
        driftX: rand(0.45, 0.78),
        driftZ: rand(-0.22, 0.24),
      });
      pos[i * 3] = em.x;
      pos[i * 3 + 1] = -30;
      pos[i * 3 + 2] = em.z;
      col[i * 3] = em.r;
      col[i * 3 + 1] = em.g;
      col[i * 3 + 2] = em.b;
      size[i] = 0.5;
      alpha[i] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTex: { value: makeSoftParticleTexture() }, // 全局共享贴图，零显存新增
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
        uTint: { value: new THREE.Color(0xf4f6fa) },
      },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((aSize * 210.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 0.0, 44.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        uniform vec3 uTint;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.004) discard;
          vec4 tex = texture2D(uTex, gl_PointCoord);
          float a = tex.a * vAlpha;
          if (a <= 0.004) discard;
          gl_FragColor = vec4(vColor * uTint, a);
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 6;
    pts.userData.meta = meta;
    this.scene.add(pts);
    this._smokePoints = pts;
  }

  /** Wave 9：皇家驿道临水石砌拱桥堤道 & 山口/大道旁风化矮石护墙（100% 注册进 _veg 归属陆地路格，严守 waterMax=0 与城堡视野） */
  buildRoadCauseways() {
    this._veg = this._veg || [];
    this._causewayTiles = [];
    this._causewayTileSet = new Set();
    this._causewayDeckH = new Map();
    if (!this.pathTiles || !this.pathTiles.size) return;

    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const causewaySpots = []; // 临水/海峡石拱涵洞堤道墙
    const parapetSpots = [];  // 临山/临岸/王道夹道矮石护墙
    const usedFlank = new Set();

    const nearCore = (x, y) => {
      if (this.startPos && x === this.startPos.x && y === this.startPos.y) return true;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 1.65) return true;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 1.65) return true;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 1.65) return true;
      return false;
    };

    for (const pk of this.pathTiles) {
      const [rx, ry] = pk.split(',').map(Number);
      if (!this.inBounds(rx, ry) || this.type[rx][ry] !== 'grass') continue;
      if (this.objects.has(pk) || nearCore(rx, ry)) continue;

      const hasPath = (x, y) => this.pathTiles.has(key(x, y));
      const isRoadAxis = (dx, dy) => {
        const px = -dy, py = dx;
        return hasPath(rx + px, ry + py) || hasPath(rx - px, ry - py);
      };

      // 1) 优先处理临水路格：海峡双侧石拱桥 / 单侧临水石拱堤道（严格禁止 3 侧围合成方盒！）
      const waterFlanks = [];
      for (const [dx, dy] of card4) {
        const nx = rx + dx, ny = ry + dy;
        if (!this.inBounds(nx, ny)) continue;
        if (this.type[nx][ny] === 'water' && !hasPath(nx, ny)) {
          waterFlanks.push([dx, dy]);
        }
      }
      if (waterFlanks.length > 0) {
        const hasEW = waterFlanks.some(([dx]) => dx === 1) && waterFlanks.some(([dx]) => dx === -1);
        const hasNS = waterFlanks.some(([, dy]) => dy === 1) && waterFlanks.some(([, dy]) => dy === -1);
        let chosenWater = [];
        if (hasEW && (hasPath(rx, ry - 1) || hasPath(rx, ry + 1))) {
          // 南北走向狭窄海峡：东西双侧石拱涵洞桥墙
          chosenWater = [[1, 0], [-1, 0]];
        } else if (hasNS && (hasPath(rx - 1, ry) || hasPath(rx + 1, ry))) {
          // 东西走向狭窄海峡：南北双侧石拱涵洞桥墙
          chosenWater = [[0, 1], [0, -1]];
        } else {
          // 单侧临海或湾角：仅取 1 条与路向平行的临水侧边（绝不围合角落成盒）
          const aligned = waterFlanks.find(([dx, dy]) => isRoadAxis(dx, dy));
          if (aligned) chosenWater = [aligned];
        }
        for (const [dx, dy] of chosenWater) {
          const fk = `${rx},${ry},${dx},${dy}`;
          if (usedFlank.has(fk)) continue;
          usedFlank.add(fk);
          causewaySpots.push({ x: rx, y: ry, dx, dy });
          this._causewayTiles.push({ x: rx, y: ry, dx, dy, kind: 'causeway' });
          this._causewayTileSet.add(pk);
        }
        continue; // 临水格不叠加非水矮石墙，杜绝拐角堆叠
      }

      // 2) 非临水直行路段：仅在笔直驿道（两侧均非转角分叉）单侧放置风化矮石护墙（山口挡墙 / 王城大道引墙 / 景致路墙）
      const straightEW = hasPath(rx - 1, ry) && hasPath(rx + 1, ry) && !hasPath(rx, ry - 1) && !hasPath(rx, ry + 1);
      const straightNS = hasPath(rx, ry - 1) && hasPath(rx, ry + 1) && !hasPath(rx - 1, ry) && !hasPath(rx + 1, ry);
      if (!straightEW && !straightNS) continue;
      const flankDirs = straightEW ? [[0, -1], [0, 1]] : [[-1, 0], [1, 0]];
      let placedParapet = false;
      for (const [dx, dy] of flankDirs) {
        if (placedParapet) break;
        const nx = rx + dx, ny = ry + dy;
        if (!this.inBounds(nx, ny)) continue;
        const nk = key(nx, ny);
        if (this.objects.has(nk)) continue;
        const nt = this.type[nx][ny];
        const fk = `${rx},${ry},${dx},${dy}`;
        if (usedFlank.has(fk)) continue;

        if (nt === 'mountain') {
          usedFlank.add(fk);
          parapetSpots.push({ x: rx, y: ry, dx, dy, kind: 'mountain_pass' });
          this._causewayTiles.push({ x: rx, y: ry, dx, dy, kind: 'parapet' });
          placedParapet = true;
        } else if (nt === 'grass') {
          const px = -dy, py = dx;
          const diagWater =
            this.type[nx + px]?.[ny + py] === 'water' ||
            this.type[nx - px]?.[ny - py] === 'water';
          const dCastle = this.castlePos ? Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) : 99;
          const dEnemy = this.enemyCastlePos ? Math.hypot(rx - this.enemyCastlePos.x, ry - this.enemyCastlePos.y) : 99;
          const onRoyalApproach = (dCastle >= 1.9 && dCastle <= 5.2) || (dEnemy >= 1.9 && dEnemy <= 4.6);
          const scenicBand = ((rx + ry) % 8 === 0 || (rx + ry) % 8 === 1);
          // 优先北/西侧或靠海侧单边布置，保持皇家大道开阔明朗
          const preferredSide = diagWater || (dy < 0 || dx < 0);
          if (preferredSide && (diagWater || onRoyalApproach || scenicBand)) {
            usedFlank.add(fk);
            if (diagWater) {
              causewaySpots.push({ x: rx, y: ry, dx, dy });
              this._causewayTiles.push({ x: rx, y: ry, dx, dy, kind: 'causeway' });
              this._causewayTileSet.add(pk);
            } else {
              parapetSpots.push({ x: rx, y: ry, dx, dy, kind: 'roadside' });
              this._causewayTiles.push({ x: rx, y: ry, dx, dy, kind: 'parapet' });
            }
            placedParapet = true;
          }
        }
      }
    }

    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const ashlarTex = makeEnvAshlarTextures('castle');
    const wallHex = biome === 'ashen' ? 0x988a90 : (biome === 'highland' ? 0xadb8c6 : 0xc0b6a4);
    const capHex  = biome === 'ashen' ? 0xb8a69e : (biome === 'highland' ? 0xdde6f0 : 0xdad0bc);
    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();

    if (causewaySpots.length) {
      // 按距主城距离优先排序，确保玩家出生城堡与港湾石桥 100% 优先点亮护栏灯柱
      if (this.castlePos) {
        const cx0 = this.castlePos.x, cy0 = this.castlePos.y;
        causewaySpots.sort((a, b) => Math.hypot(a.x - cx0, a.y - cy0) - Math.hypot(b.x - cx0, b.y - cy0));
      }
      const nC = causewaySpots.length;
      const wallMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: ashlarTex.map, bumpMap: ashlarTex.bumpMap, bumpScale: 0.044,
        roughness: 0.88, metalness: 0.02, envMapIntensity: 0.33,
        emissive: biome === 'ashen' ? 0x262024 : 0x000000,
        emissiveIntensity: biome === 'ashen' ? 0.32 : 0,
      });
      const cwMergedGeo = mergeStaticGeos([
        _tintGeo(makeCausewayArchWallGeo(), 0xece8e2),
        _tintGeo(makeCausewayCopingGeo(), 0xffffff),
      ]);
      const cwWall = new THREE.InstancedMesh(cwMergedGeo, wallMat, nC);
      cwWall.castShadow = true;
      cwWall.frustumCulled = false;
      const cwTileOf = new Int32Array(nC * 2);
      const lanternPosts = [];
      causewaySpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const rotY = Math.atan2(s.dx, s.dy); // local +Z 朝向水/坡侧，local X 沿驿道走向
        const wx = w.x + s.dx * 0.86;
        const wz = w.z + s.dy * 0.86;
        const roadDip = w.y > 0.1 ? 0.04 : 0;
        const wy = Math.max(w.y - roadDip, -0.16);
        const ySc = rand(0.95, 1.06);
        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, ySc, 1);
        dummy.updateMatrix();
        cwWall.setMatrixAt(idx, dummy.matrix);
        const jL = rand(-0.035, 0.035);
        cwWall.setColorAt(idx, colTmp.setHex(capHex).offsetHSL(rand(-0.01, 0.015), rand(-0.02, 0.02), jL));
        cwTileOf[idx * 2] = s.x; cwTileOf[idx * 2 + 1] = s.y;
        // 采集石桥端柱压顶灯位（相邻桥段共享端柱自动去重，上限 56 盏，覆盖全岛石桥）
        const cosR = Math.cos(rotY), sinR = Math.sin(rotY);
        for (const sx of [-0.88, 0.88]) {
          if (lanternPosts.length >= 56) break;
          const lx = wx + cosR * sx;
          const lz = wz - sinR * sx;
          const ly = wy + 0.56 * ySc;
          if (!lanternPosts.some(lp => Math.hypot(lp.wx - lx, lp.wz - lz) < 0.62)) {
            lanternPosts.push({ tx: s.x, ty: s.y, wx: lx, wy: ly, wz: lz });
          }
        }
      });
      cwWall.instanceColor.needsUpdate = true;
      this.scene.add(cwWall);
      this._veg.push({
        meshes: [cwWall],
        tileOf: cwTileOf,
        base: [cwWall.instanceMatrix.array.slice()],
      });

      // Wave 58：临海石拱桥端柱黄昏/午夜暖琥珀灯火微芒（100% 复用预热 _sparkleDiscGeo -> +0/+0 GPU，100% 注册进 _veg 归属干燥桥格严守 waterMax=0 与零透雾，正午严格隐匿）
      this._bridgeLanternMesh = null;
      this._bridgeLanternMat = null;
      this._bridgeLanternSync = { count: 0, active: false, opacity: 0, phase: 'noon' };
      if (lanternPosts.length) {
        if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
        const nL = lanternPosts.length;
        const brLMat = new THREE.ShaderMaterial({
          transparent: true,
          depthTest: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: {
            uTime: { value: this.time || 0 },
            uOpacity: { value: 0 },
          },
          vertexShader: /* glsl */`
            uniform float uTime;
            varying vec2 vUv;
            varying float vAlive;
            varying float vFlicker;
            void main() {
              vUv = uv;
              #ifdef USE_INSTANCING
                float sc = length(instanceMatrix[0].xyz);
                vAlive = step(0.001, sc);
                vec3 wc = instanceMatrix[3].xyz;
                float ph = fract(sin(dot(wc.xz, vec2(53.1, 91.7))) * 43758.5453) * 6.28318;
                vFlicker = 0.86 + 0.09 * sin(uTime * 3.1 + ph) + 0.05 * sin(uTime * 6.7 - ph * 1.4);
                vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
                vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
                float bSc = sc * (0.94 + 0.06 * vFlicker);
                vec3 worldPos = wc + (camRight * position.x + camUp * (-position.z)) * bSc;
                gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
              #else
                vAlive = 1.0;
                vFlicker = 1.0;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              #endif
            }
          `,
          fragmentShader: /* glsl */`
            uniform float uOpacity;
            varying vec2 vUv;
            varying float vAlive;
            varying float vFlicker;
            void main() {
              if (vAlive < 0.5 || uOpacity <= 0.005) discard;
              vec2 p = (vUv - 0.5) * 2.0;
              float r2 = dot(p, p);
              if (r2 >= 1.0) discard;
              float edge = smoothstep(1.0, 0.12, r2);
              float core = exp(-r2 * 13.0);
              float halo = exp(-r2 * 2.8) * 0.68;
              float starH = exp(-abs(p.y) * 12.0) * exp(-abs(p.x) * 3.4) * 0.38;
              float starV = exp(-abs(p.x) * 12.0) * exp(-abs(p.y) * 3.4) * 0.38;
              float alpha = clamp((core * 1.15 + halo + starH + starV) * edge * vFlicker * uOpacity, 0.0, 0.96);
              if (alpha <= 0.008) discard;
              vec3 amber = vec3(1.00, 0.66, 0.22);
              vec3 flame = vec3(1.00, 0.96, 0.78);
              vec3 col = mix(amber, flame, clamp(core * 0.92 + (starH + starV) * 0.5, 0.0, 1.0));
              gl_FragColor = vec4(col, alpha);
            }
          `,
        });
        const brLMesh = new THREE.InstancedMesh(this._sparkleDiscGeo, brLMat, nL);
        brLMesh.castShadow = false;
        brLMesh.receiveShadow = false;
        brLMesh.frustumCulled = false;
        brLMesh.renderOrder = 6;
        brLMesh.visible = false; // 正午严格隐藏零过绘，黄昏与午夜自动点亮
        const brLTileOf = new Int32Array(nL * 2);
        lanternPosts.forEach((lp, idx) => {
          dummy.position.set(lp.wx, lp.wy, lp.wz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.76);
          dummy.updateMatrix();
          brLMesh.setMatrixAt(idx, dummy.matrix);
          brLTileOf[idx * 2] = lp.tx;
          brLTileOf[idx * 2 + 1] = lp.ty;
        });
        brLMesh.instanceMatrix.needsUpdate = true;
        this.scene.add(brLMesh);
        this._bridgeLanternMesh = brLMesh;
        this._bridgeLanternMat = brLMat;
        this._bridgeLanternSync.count = nL;
        this._veg.push({
          meshes: [brLMesh],
          tileOf: brLTileOf,
          base: [brLMesh.instanceMatrix.array.slice()],
        });

        // Wave 4：皇家石拱桥端头精雕石墩与矮暖铁艺灯笼（实体化桥头入口界墩，白昼呈石工建筑美感，入暮同步 lampMats 暖金点亮）
        const abutPosts = [];
        for (const lp of lanternPosts) {
          if (abutPosts.length >= 28) break;
          if (abutPosts.every(ap => Math.hypot(ap.wx - lp.wx, ap.wz - lp.wz) >= 1.55)) {
            abutPosts.push(lp);
          }
        }
        if (abutPosts.length) {
          const nA = abutPosts.length;
          const abutTex = makeEnvAshlarTextures(biome === 'ashen' ? 'obsidian' : 'castle');
          const abutMat = new THREE.MeshStandardMaterial({
            color: biome === 'ashen' ? 0x8a7e84 : (biome === 'highland' ? 0xb4beca : 0xc8bea8),
            map: abutTex.map, bumpMap: abutTex.bumpMap, bumpScale: 0.042,
            roughness: 0.87, metalness: 0.06, envMapIntensity: 0.34,
          });
          const abutLampMat = new THREE.MeshStandardMaterial({
            color: 0xffdf88, emissive: 0xff9f28, emissiveIntensity: 0.48,
            roughness: 0.34, metalness: 0.06, envMapIntensity: 0.36,
          });
          this.lampMats.push(abutLampMat);
          const abutMesh = new THREE.InstancedMesh(makeBridgeAbutmentGeo(), abutMat, nA);
          const abutLamp = new THREE.InstancedMesh(makeBridgeAbutmentLampGeo(), abutLampMat, nA);
          abutMesh.castShadow = false;
          const abTileOf = new Int32Array(nA * 2);
          abutPosts.forEach((ap, idx) => {
            dummy.position.set(ap.wx, ap.wy - 0.14, ap.wz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(0.92);
            dummy.updateMatrix();
            abutMesh.setMatrixAt(idx, dummy.matrix);
            abutLamp.setMatrixAt(idx, dummy.matrix);
            abTileOf[idx * 2] = ap.tx; abTileOf[idx * 2 + 1] = ap.ty;
          });
          this.scene.add(abutMesh, abutLamp);
          this._veg.push({
            meshes: [abutMesh, abutLamp],
            tileOf: abTileOf,
            base: [abutMesh.instanceMatrix.array.slice(), abutLamp.instanceMatrix.array.slice()],
          });
        }
      }

      // Wave 48：低洼临海石拱桥格铺设干燥风化石灰岩桥面（严格位于陆地路格内 ±0.83 与 100% 注册进 _veg，防止海峡石桥路面浸水导致英雄沉蹄）
      const deckSeen = new Set();
      const deckSpots = [];
      for (const s of causewaySpots) {
        const pk = key(s.x, s.y);
        if (deckSeen.has(pk)) continue;
        if (this.tileH[s.x][s.y] < BRIDGE_DECK_MIN_Y) {
          deckSeen.add(pk);
          deckSpots.push(s);
          this._causewayDeckH.set(pk, BRIDGE_DECK_MIN_Y);
        }
      }
      if (deckSpots.length) {
        const nD = deckSpots.length;
        const deckHex = biome === 'ashen' ? 0x92847e : (biome === 'highland' ? 0xbac4d0 : 0xd0c4ae);
        const deckMat = new THREE.MeshStandardMaterial({
          color: 0xffffff, map: ashlarTex.map, bumpMap: ashlarTex.bumpMap, bumpScale: 0.044,
          roughness: 0.89, metalness: 0.02, envMapIntensity: 0.30,
        });
        const cwDeck = new THREE.InstancedMesh(makeCausewayDeckGeo(), deckMat, nD);
        cwDeck.castShadow = false;
        cwDeck.receiveShadow = true;
        cwDeck.frustumCulled = false;
        const dkTileOf = new Int32Array(nD * 2);
        deckSpots.forEach((s, idx) => {
          const w = this.tileWorld(s.x, s.y);
          const rotY = Math.atan2(s.dx, s.dy);
          dummy.position.set(w.x, BRIDGE_DECK_MIN_Y, w.z);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          cwDeck.setMatrixAt(idx, dummy.matrix);
          cwDeck.setColorAt(idx, colTmp.setHex(deckHex).offsetHSL(rand(-0.01, 0.01), rand(-0.02, 0.02), rand(-0.025, 0.025)));
          dkTileOf[idx * 2] = s.x; dkTileOf[idx * 2 + 1] = s.y;
        });
        cwDeck.instanceColor.needsUpdate = true;
        this.scene.add(cwDeck);
        this._veg.push({
          meshes: [cwDeck],
          tileOf: dkTileOf,
          base: [cwDeck.instanceMatrix.array.slice()],
        });
      }
      this._groundingAudit = {
        causewayDeckCount: deckSpots.length,
        bridgeDeckMinY: BRIDGE_DECK_MIN_Y,
      };

      // Wave 25：临水石拱桥墩下流动淡青水流微光（100% 复用预热共享 _bridgeCurrentGeo 且注册进 _veg 归属干燥桥格，recvShadow=false, depthWrite=false, waterMax=0）
      const waterBridges = causewaySpots.filter(s => this.type?.[s.x + s.dx]?.[s.y + s.dy] === 'water');
      if (waterBridges.length) {
        if (!this._bridgeCurrentGeo) this._prewarmSharedEffectGeos();
        const isAshenB = biome === 'ashen';
        const curMat = new THREE.ShaderMaterial({
          transparent: true,
          depthTest: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          uniforms: {
            uTime: { value: 0 },
            uNightAmt: { value: 0 },
            uDayCol: { value: new THREE.Color(isAshenB ? 0x7cb6c4 : 0x7ee8fa) },
            uNightCol: { value: new THREE.Color(0x6bb8e8) },
          },
          vertexShader: /* glsl */`
            varying vec2 vUv;
            varying float vAlive;
            varying float vPhase;
            void main() {
              vUv = uv;
              #ifdef USE_INSTANCING
                float instScale = length(instanceMatrix[0].xyz);
                vAlive = step(0.001, instScale);
                vec3 orig = instanceMatrix[3].xyz;
                vPhase = fract(sin(dot(orig.xz, vec2(41.3, 87.9))) * 43758.5453);
                vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
              #else
                vAlive = 1.0;
                vPhase = 0.0;
                vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
              #endif
              gl_Position = projectionMatrix * mvPosition;
            }
          `,
          fragmentShader: /* glsl */`
            uniform float uTime;
            uniform float uNightAmt;
            uniform vec3 uDayCol;
            uniform vec3 uNightCol;
            varying vec2 vUv;
            varying float vAlive;
            varying float vPhase;
            void main() {
              if (vAlive < 0.5) discard;
              // _bridgeCurrentGeo 经 rotateX(-PI/2) 后 vUv.y=1 贴近石拱涵洞口(-Z)，vUv.y=0 朝向开阔海面(+Z)
              // 翻转 y = 1.0 - vUv.y 令淡青水流弧带自拱门正下方平稳涌出并向外凸弯曲羽化
              float x = (vUv.x - 0.5) * 2.0;
              float y = 1.0 - vUv.y;
              float curve = y + x * x * 0.34;
              float flow1 = fract(curve * 2.2 - uTime * 0.58 + vPhase);
              float flow2 = fract(curve * 2.2 - uTime * 0.58 + vPhase + 0.5);
              float arc1 = exp(-pow((flow1 - 0.38) / 0.13, 2.0));
              float arc2 = exp(-pow((flow2 - 0.68) / 0.11, 2.0)) * 0.72;
              float shimmer = 0.84 + 0.16 * sin(x * 14.0 - uTime * 3.2 + vPhase * 6.283);
              float edgeX = 1.0 - smoothstep(0.38, 0.94, abs(x));
              float edgeY = smoothstep(0.03, 0.22, y) * (1.0 - smoothstep(0.64, 0.96, y));
              float crest = clamp(arc1 * 0.65 + arc2 * 0.45, 0.0, 1.0);
              float a = clamp((arc1 + arc2) * shimmer * edgeX * edgeY * mix(0.54, 0.38, uNightAmt), 0.0, 0.58);
              if (a <= 0.008) discard;
              vec3 baseCol = mix(uDayCol, uNightCol, uNightAmt);
              vec3 foamTint = mix(vec3(0.92, 0.99, 1.0), vec3(0.68, 0.88, 0.98), uNightAmt);
              vec3 col = mix(baseCol, foamTint, crest * 0.42);
              gl_FragColor = vec4(col, a);
            }
          `,
        });
        const nW = waterBridges.length;
        const cwCurrent = new THREE.InstancedMesh(this._bridgeCurrentGeo, curMat, nW);
        cwCurrent.receiveShadow = false;
        cwCurrent.castShadow = false;
        cwCurrent.frustumCulled = false;
        cwCurrent.renderOrder = 3;
        const curTileOf = new Int32Array(nW * 2);
        const WATER_Y = -0.52;
        waterBridges.forEach((s, idx) => {
          const w = this.tileWorld(s.x, s.y);
          const rotY = Math.atan2(s.dx, s.dy);
          dummy.position.set(w.x + s.dx * 1.48, WATER_Y + 0.042, w.z + s.dy * 1.48);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1.0, 1.0, 1.0);
          dummy.updateMatrix();
          cwCurrent.setMatrixAt(idx, dummy.matrix);
          curTileOf[idx * 2] = s.x;
          curTileOf[idx * 2 + 1] = s.y;
        });
        cwCurrent.instanceMatrix.needsUpdate = true;
        this.scene.add(cwCurrent);
        this._veg.push({
          meshes: [cwCurrent],
          tileOf: curTileOf,
          base: [cwCurrent.instanceMatrix.array.slice()],
        });
        this._bridgeCurrentMat = curMat;
        this._bridgeCurrentMesh = cwCurrent;
        this._bridgeCurrentCount = nW;

        // Wave 51：临海石拱桥墩迎浪轻盈水花飞沫微粒（100% 复用预热 _sparkleDiscGeo 且全注册进 _veg 归属干燥桥格，白昼象牙飞沫 -> 黄昏暖琥珀霞雾 -> 静夜银月微雾，waterMax=0，+0/+0 GPU）
        if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
        const bSprayMat = new THREE.ShaderMaterial({
          transparent: true,
          depthTest: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          uniforms: {
            uTime: { value: this.time || 0 },
            uTint: { value: new THREE.Color(0xf4fcff) },
            uOpacity: { value: 0.48 },
          },
          vertexShader: /* glsl */`
            uniform float uTime;
            varying vec2 vUv;
            varying float vAlive;
            varying float vEnv;
            void main() {
              vUv = uv;
              #ifdef USE_INSTANCING
                float sc = length(instanceMatrix[0].xyz);
                vAlive = step(0.001, sc);
                vec3 orig = instanceMatrix[3].xyz;
                float ph = fract(sin(dot(orig.xz, vec2(27.19, 73.41))) * 43758.5453);
                float cyc = fract(uTime * 0.42 + ph);
                vEnv = sin(cyc * 3.14159);
                float burstSc = 0.65 + cyc * 0.72;
                vec3 lp = vec3(position.x * burstSc, position.y + cyc * 0.34 * vAlive, position.z * burstSc);
                gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(lp, 1.0);
              #else
                vAlive = 1.0;
                vEnv = 1.0;
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
              #endif
            }
          `,
          fragmentShader: /* glsl */`
            uniform vec3 uTint;
            uniform float uOpacity;
            varying vec2 vUv;
            varying float vAlive;
            varying float vEnv;
            void main() {
              if (vAlive < 0.5 || uOpacity <= 0.005) discard;
              vec2 p = (vUv - 0.5) * 2.0;
              float r2 = dot(p, p);
              if (r2 >= 1.0) discard;
              float puff = exp(-r2 * 4.2) * smoothstep(1.0, 0.2, r2);
              float alpha = clamp(puff * vEnv * uOpacity, 0.0, 0.58);
              if (alpha <= 0.01) discard;
              gl_FragColor = vec4(uTint, alpha);
            }
          `,
        });
        const nSp = nW * 2;
        const cwSpray = new THREE.InstancedMesh(this._sparkleDiscGeo, bSprayMat, nSp);
        cwSpray.receiveShadow = false;
        cwSpray.castShadow = false;
        cwSpray.frustumCulled = false;
        cwSpray.renderOrder = 4;
        const spTileOf = new Int32Array(nSp * 2);
        let spi = 0;
        waterBridges.forEach((s) => {
          const w = this.tileWorld(s.x, s.y);
          const rotY = Math.atan2(s.dx, s.dy);
          const px = -s.dy, py = s.dx;
          for (const side of [-0.56, 0.56]) {
            dummy.position.set(w.x + s.dx * 1.05 + px * side, WATER_Y + 0.14, w.z + s.dy * 1.05 + py * side);
            dummy.rotation.set(0.35, rotY, 0);
            dummy.scale.setScalar(0.58);
            dummy.updateMatrix();
            cwSpray.setMatrixAt(spi, dummy.matrix);
            spTileOf[spi * 2] = s.x;
            spTileOf[spi * 2 + 1] = s.y;
            spi++;
          }
        });
        cwSpray.instanceMatrix.needsUpdate = true;
        this.scene.add(cwSpray);
        this._veg.push({
          meshes: [cwSpray],
          tileOf: spTileOf,
          base: [cwSpray.instanceMatrix.array.slice()],
        });
        this._bridgeSprayMat = bSprayMat;
        this._bridgeSprayMesh = cwSpray;
        this._bridgeSprayCount = nSp;
      }
    }

    if (parapetSpots.length) {
      const nR = parapetSpots.length;
      const rWallMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: ashlarTex.map, bumpMap: ashlarTex.bumpMap, bumpScale: 0.044,
        roughness: 0.88, metalness: 0.02, envMapIntensity: 0.31,
        emissive: biome === 'ashen' ? 0x262024 : 0x000000,
        emissiveIntensity: biome === 'ashen' ? 0.32 : 0,
      });
      const rsMergedGeo = mergeStaticGeos([
        _tintGeo(makeRoadsideWallGeo(), 0xece8e2),
        _tintGeo(makeRoadsideWallCapGeo(), 0xffffff),
      ]);
      const rsWall = new THREE.InstancedMesh(rsMergedGeo, rWallMat, nR);
      rsWall.castShadow = false;
      const rsTileOf = new Int32Array(nR * 2);
      parapetSpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const rotY = Math.atan2(s.dx, s.dy);
        const wx = w.x + s.dx * 0.86;
        const wz = w.z + s.dy * 0.86;
        const gy = this.sampleVh(clamp(wx / TILE + MW / 2, 0, MW), clamp(wz / TILE + MH / 2, 0, MH));
        const wy = Math.max(w.y - 0.03, gy - 0.02);
        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, rand(0.92, 1.08), 1);
        dummy.updateMatrix();
        rsWall.setMatrixAt(idx, dummy.matrix);
        const jL = rand(-0.035, 0.035);
        rsWall.setColorAt(idx, colTmp.setHex(capHex).offsetHSL(rand(-0.012, 0.02), rand(-0.02, 0.03), jL));
        rsTileOf[idx * 2] = s.x; rsTileOf[idx * 2 + 1] = s.y;
      });
      rsWall.instanceColor.needsUpdate = true;
      this.scene.add(rsWall);
      this._veg.push({
        meshes: [rsWall],
        tileOf: rsTileOf,
        base: [rsWall.instanceMatrix.array.slice()],
      });
    }
  }

  /** Wave 11/35：大陆五大疆域交界驿道处的苔藓石刻界碑（带皇家鎏金黄铜顶冠与按行省主色着色的共享晶石顶饰 + 黄昏/夜间省色微光晕，100% 注册进 _veg 归属陆地路格） */
  buildRegionalWaystones() {
    this._veg = this._veg || [];
    this._frontierWaystones = [];
    this._waystoneCrystalMats = [];
    this._waystoneHaloMat = null;
    this._waystoneHaloMesh = null;
    if (!this.pathTiles || !this.pathTiles.size) return;
    if (!this._waystoneCrystalGeo) this._prewarmSharedEffectGeos();

    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const diag4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
    const sc = this.scenario || 'classic';
    const spots = [];

    const tryScan = (dirs) => {
      for (const pk of this.pathTiles) {
        const [rx, ry] = pk.split(',').map(Number);
        if (!this.inBounds(rx, ry) || this.type[rx][ry] !== 'grass') continue;
        if (this.objects.has(pk)) continue;
        if (this.startPos && Math.hypot(rx - this.startPos.x, ry - this.startPos.y) < 2.2) continue;
        if (this.castlePos && Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) < 2.2) continue;
        if (this.enemyCastlePos && Math.hypot(rx - this.enemyCastlePos.x, ry - this.enemyCastlePos.y) < 2.2) continue;
        if (this.bossPos && Math.hypot(rx - this.bossPos.x, ry - this.bossPos.y) < 2.2) continue;
        const regAObj = getRegionAt(rx, ry, sc, MW, MH);
        const regA = regAObj.id;
        for (const [dx, dy] of dirs) {
          const nx = rx + dx, ny = ry + dy;
          if (!this.inBounds(nx, ny) || !this.pathTiles.has(key(nx, ny))) continue;
          const regBObj = getRegionAt(nx, ny, sc, MW, MH);
          const regB = regBObj.id;
          if (regA !== regB) {
            if (spots.every(s => Math.hypot(s.x - rx, s.y - ry) >= 3.6)) {
              spots.push({ x: rx, y: ry, dx, dy, from: regA, to: regB, crystalColor: regBObj.color || '#fbbf24' });
            }
            break;
          }
        }
      }
    };
    tryScan(card4);
    if (spots.length < 2) tryScan(diag4);
    if (!spots.length) return;

    const nW = spots.length;
    const biome = (SCENARIOS[sc] || SCENARIOS.classic).biome || 'emerald';
    const wsStoneTex = makeEnvAshlarTextures('ruin');
    const stoneHex = biome === 'ashen' ? 0x8a7d82 : (biome === 'highland' ? 0xb4c0cc : 0xc2bba8);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, map: wsStoneTex.map, bumpMap: wsStoneTex.bumpMap, bumpScale: 0.045,
      roughness: 0.76, metalness: 0.16, envMapIntensity: 0.35,
    });
    const wsMergedGeo = mergeStaticGeos([
      _tintGeo(makeWaystoneBodyGeo(), 0xffffff),
      _tintGeo(makeWaystoneBrassCapGeo(), 0xe3bc5b),
    ]);
    const wsBody = new THREE.InstancedMesh(wsMergedGeo, stoneMat, nW);
    wsBody.castShadow = true;
    wsBody.frustumCulled = false;

    const dummy = new THREE.Object3D();
    const haloDummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const wsTileOf = new Int32Array(nW * 2);
    const wsMatrices = [];
    const haloMatrices = [];
    spots.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      const len = Math.hypot(s.dx, s.dy) || 1;
      const px = -s.dy / len, pz = s.dx / len;
      const side = idx % 2 === 0 ? 1 : -1;
      const wx = w.x + px * side * 0.72;
      const wz = w.z + pz * side * 0.72;
      const gy = this.sampleVh(clamp(wx / TILE + MW / 2, 0, MW), clamp(wz / TILE + MH / 2, 0, MH));
      const wy = Math.max(w.y - 0.02, gy - 0.02);
      const rotY = Math.atan2(s.dx, s.dy);
      const scW = rand(0.94, 1.08);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.setScalar(scW);
      dummy.updateMatrix();
      wsBody.setMatrixAt(idx, dummy.matrix);
      wsBody.setColorAt(idx, colTmp.setHex(stoneHex).offsetHSL(rand(-0.01, 0.02), rand(-0.02, 0.02), rand(-0.03, 0.03)));
      wsTileOf[idx * 2] = s.x; wsTileOf[idx * 2 + 1] = s.y;
      wsMatrices.push(dummy.matrix.clone());

      haloDummy.position.set(wx, wy + 1.39 * scW, wz);
      haloDummy.rotation.set(0, 0, 0);
      haloDummy.scale.setScalar(0.86 * scW);
      haloDummy.updateMatrix();
      haloMatrices.push(haloDummy.matrix.clone());
    });
    wsBody.instanceColor.needsUpdate = true;
    this.scene.add(wsBody);

    // 1) 黄昏/夜间行省色彩微光晶石空气晕（复用 _sparkleDiscGeo 的镜头朝向着色器，零贴图，100% 注册入同 _veg 组）
    const wsHaloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPulse;
        varying vec3 vCol;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 worldC = instanceMatrix[3].xyz;
            float ph = fract(sin(dot(worldC.xz, vec2(29.13, 67.41))) * 43758.5453) * 6.28318;
            vPulse = 0.84 + 0.16 * sin(uTime * 3.1 + ph);
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(1.0, 0.86, 0.45);
            #endif
            vec4 mvCenter = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
            // _sparkleDiscGeo 位于 XZ 平面，映射 position.xz -> 镜头屏幕 XY
            mvCenter.xy += vec2(position.x, position.z) * instScale * (0.92 + 0.12 * vPulse);
            gl_Position = projectionMatrix * mvCenter;
          #else
            vAlive = 1.0;
            vPulse = 1.0;
            vCol = vec3(1.0, 0.86, 0.45);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPulse;
        varying vec3 vCol;
        void main() {
          if (vAlive < 0.5 || uOpacity <= 0.004) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float core = exp(-r2 * 5.2);
          float outer = exp(-r2 * 1.9) * 0.52;
          float alpha = clamp((core * 0.78 + outer) * uOpacity * vPulse, 0.0, 0.88);
          if (alpha <= 0.006) discard;
          vec3 col = mix(vCol, vec3(1.0, 0.98, 0.94), core * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const wsHalo = new THREE.InstancedMesh(this._sparkleDiscGeo, wsHaloMat, nW);
    wsHalo.receiveShadow = false;
    wsHalo.castShadow = false;
    wsHalo.frustumCulled = false;
    wsHalo.renderOrder = 5;
    wsHalo.visible = false;
    for (let i = 0; i < nW; i++) {
      wsHalo.setMatrixAt(i, haloMatrices[i]);
      wsHalo.setColorAt(i, colTmp.set(spots[i].crystalColor || '#fbbf24'));
    }
    wsHalo.instanceColor.needsUpdate = true;
    this.scene.add(wsHalo);
    this._waystoneHaloMat = wsHaloMat;
    this._waystoneHaloMesh = wsHalo;

    // 2) 全行省着色晶石合批为单 InstancedMesh（instanceColor 逐碑上色 + lampMats 夜亮）
    const cMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffe4a0,
      emissiveIntensity: 0.36,
      roughness: 0.22,
      metalness: 0.16,
      envMapIntensity: 0.44,
      flatShading: true,
    });
    this.lampMats.push(cMat);
    this._waystoneCrystalMats.push(cMat);
    const cMesh = new THREE.InstancedMesh(this._waystoneCrystalGeo, cMat, nW);
    cMesh.receiveShadow = false;
    cMesh.castShadow = false;
    cMesh.frustumCulled = false;
    for (let i = 0; i < nW; i++) {
      cMesh.setMatrixAt(i, wsMatrices[i]);
      cMesh.setColorAt(i, colTmp.set(spots[i].crystalColor || '#fbbf24'));
    }
    cMesh.instanceColor.needsUpdate = true;
    this.scene.add(cMesh);
    this._veg.push({
      meshes: [wsBody, wsHalo, cMesh],
      tileOf: wsTileOf,
      base: [wsBody.instanceMatrix.array.slice(), wsHalo.instanceMatrix.array.slice(), cMesh.instanceMatrix.array.slice()],
    });
    this._frontierWaystones = spots;
  }

  /** Wave 15：皇家驿道岔口与干爽路肩的雕纹苔藓里程踏石簇（100% 注册进 _veg 归属干燥草地路格，严守 waterMax = 0 与零透雾） */
  buildCrossroadsMilestones() {
    this._veg = this._veg || [];
    this._crossroadsMilestones = [];
    if (!this.pathTiles || !this.pathTiles.size) return;

    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const usedWay = new Set((this._frontierWaystones || []).map(w => key(w.x, w.y)));
    const junctions = [];
    const bends = [];

    for (const pk of this.pathTiles) {
      if (usedWay.has(pk) || this.objects.has(pk)) continue;
      const [rx, ry] = pk.split(',').map(Number);
      if (!this.inBounds(rx, ry) || this.type[rx][ry] !== 'grass') continue;
      if (this.startPos && Math.hypot(rx - this.startPos.x, ry - this.startPos.y) < 1.8) continue;
      if (this.castlePos && Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) < 2.2) continue;
      if (this.enemyCastlePos && Math.hypot(rx - this.enemyCastlePos.x, ry - this.enemyCastlePos.y) < 2.2) continue;
      if (this.bossPos && Math.hypot(rx - this.bossPos.x, ry - this.bossPos.y) < 2.2) continue;
      // 严守干爽陆地格（四邻非水），寻找一块空旷非道路草地路肩方向
      let touchesWater = false;
      let roadNbrs = 0;
      let shoulderDir = null;
      for (const [dx, dy] of card4) {
        const nx = rx + dx, ny = ry + dy;
        const nt = this.type?.[nx]?.[ny];
        if (!nt || nt === 'water') { touchesWater = true; break; }
        if (this.pathTiles.has(key(nx, ny))) {
          roadNbrs++;
        } else if (nt === 'grass' && !this.objects.has(key(nx, ny)) && !shoulderDir) {
          shoulderDir = [dx, dy];
        }
      }
      if (touchesWater || !shoulderDir) continue;
      if (roadNbrs >= 3) junctions.push({ x: rx, y: ry, dx: shoulderDir[0], dy: shoulderDir[1], roadNbrs });
      else if (roadNbrs === 2) bends.push({ x: rx, y: ry, dx: shoulderDir[0], dy: shoulderDir[1], roadNbrs });
    }

    const chosen = [];
    const pickFrom = (arr, limit) => {
      for (const c of arr) {
        if (chosen.length >= limit) break;
        if (chosen.every(s => Math.hypot(s.x - c.x, s.y - c.y) >= 3.8)) {
          chosen.push(c);
        }
      }
    };
    pickFrom(junctions, 9);
    if (chosen.length < 5) pickFrom(bends, 7);
    if (!chosen.length) return;

    const nC = chosen.length;
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const crStoneTex = makeEnvAshlarTextures('ruin');
    const crMossTex = makeEnvFoliageTextures('neutral');
    const stoneHex = biome === 'ashen' ? 0x887b80 : (biome === 'highland' ? 0xb4c0cc : 0xc2bca8);
    const mossHex = biome === 'ashen' ? 0x827864 : (biome === 'highland' ? 0x629672 : 0x64a056);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, vertexColors: true, map: crStoneTex.map, bumpMap: crStoneTex.bumpMap, bumpScale: 0.044,
      roughness: 0.89, metalness: 0.03, envMapIntensity: 0.30,
    });
    const crMergedGeo = mergeStaticGeos([
      _tintGeo(makeCrossroadsBoulderGeo(), stoneHex),
      _tintGeo(makeCrossroadsMossGeo(), mossHex),
      _tintGeo(makeRoadsideClusterPebblesGeo(), biome === 'ashen' ? 0x82767e : (biome === 'highland' ? 0xaab4c0 : 0xb2b6a6)),
    ]);
    const crStone = new THREE.InstancedMesh(crMergedGeo, stoneMat, nC);
    const crFloraMat = this._applyFoliageWindSway(new THREE.MeshStandardMaterial({
      color: biome === 'ashen' ? 0x9c8266 : (biome === 'highland' ? 0x82b296 : 0x6cb454),
      map: crMossTex.map, bumpMap: crMossTex.bumpMap, bumpScale: 0.026,
      roughness: 0.87, metalness: 0.01, envMapIntensity: 0.26, side: THREE.DoubleSide,
    }), 0.026, 0.55);
    const crFlora = new THREE.InstancedMesh(makeRoadsideClusterFloraGeo(), crFloraMat, nC);
    crStone.castShadow = false;

    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const crTileOf = new Int32Array(nC * 2);
    chosen.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      const wx = w.x + s.dx * 0.78 + rand(-0.10, 0.10);
      const wz = w.z + s.dy * 0.78 + rand(-0.10, 0.10);
      const gy = this.sampleVh(clamp(wx / TILE + MW / 2, 0, MW), clamp(wz / TILE + MH / 2, 0, MH));
      const wy = Math.max(w.y - 0.02, gy - 0.02);
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, rand(0, Math.PI * 2), 0);
      dummy.scale.setScalar(rand(0.90, 1.12));
      dummy.updateMatrix();
      crStone.setMatrixAt(idx, dummy.matrix);
      crFlora.setMatrixAt(idx, dummy.matrix);
      crStone.setColorAt(idx, colTmp.setHex(0xffffff).offsetHSL(0, 0, rand(-0.04, 0.04)));
      crTileOf[idx * 2] = s.x; crTileOf[idx * 2 + 1] = s.y;
    });
    crStone.instanceColor.needsUpdate = true;
    this.scene.add(crStone, crFlora);
    this._veg.push({
      meshes: [crStone, crFlora],
      tileOf: crTileOf,
      base: [
        crStone.instanceMatrix.array.slice(),
        crFlora.instanceMatrix.array.slice(),
      ],
    });
    this._crossroadsMilestones = chosen;
  }

  /** Wave 21：皇家驿道主岔口（>=3 路邻）路肩偏移（±0.42 格）雕塑石座木质指路灯标（100% 复用预热共享几何体且全注册进 _veg，recvShadow=false，黄昏/夜间柔和点亮暖琥珀提灯） */
  buildCrossroadsSignposts() {
    this._veg = this._veg || [];
    this._crossroadSignposts = [];
    if (!this.pathTiles || !this.pathTiles.size) return;
    if (!this._signpostStoneGeo || !this._signpostWoodGeo || !this._signpostLanternGeo || !this._sparkleDiscGeo) {
      this._prewarmSharedEffectGeos();
    }

    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const diag4 = [[1, 1], [-1, 1], [1, -1], [-1, -1]];
    const usedWay = new Set((this._frontierWaystones || []).map(w => key(w.x, w.y)));
    const usedMile = new Map((this._crossroadsMilestones || []).map(m => [key(m.x, m.y), m]));
    const junctions = [];
    const fallbackBends = [];

    for (const pk of this.pathTiles) {
      if (usedWay.has(pk) || this.objects.has(pk)) continue;
      const [rx, ry] = pk.split(',').map(Number);
      if (!this.inBounds(rx, ry) || this.type[rx][ry] === 'water' || this.type[rx][ry] === 'mountain') continue;
      if (this.startPos && Math.hypot(rx - this.startPos.x, ry - this.startPos.y) < 1.6) continue;
      if (this.castlePos && Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) < 2.2) continue;
      if (this.enemyCastlePos && Math.hypot(rx - this.enemyCastlePos.x, ry - this.enemyCastlePos.y) < 2.2) continue;
      if (this.bossPos && Math.hypot(rx - this.bossPos.x, ry - this.bossPos.y) < 2.4) continue;
      // 严格远离水域/桥梁，确保干爽陆地岔口
      let touchesWater = false;
      let roadNbrs = 0;
      const openDirs = [];
      for (const [dx, dy] of card4) {
        const nx = rx + dx, ny = ry + dy;
        const nt = this.type?.[nx]?.[ny];
        if (!nt || nt === 'water') { touchesWater = true; break; }
        if (this.pathTiles.has(key(nx, ny))) {
          roadNbrs++;
        } else if (nt !== 'mountain' && !this.objects.has(key(nx, ny))) {
          openDirs.push([dx, dy]);
        }
      }
      if (touchesWater) continue;
      // 若已有里程石占用某侧路肩，自动选取对侧或斜向空路肩避让
      const mile = usedMile.get(pk);
      let shoulder = openDirs.find(([dx, dy]) => !mile || (dx !== mile.dx || dy !== mile.dy)) || null;
      if (!shoulder && roadNbrs >= 3) {
        for (const [dx, dy] of diag4) {
          const nt = this.type?.[rx + dx]?.[ry + dy];
          if (nt && nt !== 'water' && nt !== 'mountain' && !this.objects.has(key(rx + dx, ry + dy))) {
            shoulder = [dx * 0.72, dy * 0.72];
            break;
          }
        }
      }
      if (!shoulder) continue;
      if (roadNbrs >= 3) junctions.push({ x: rx, y: ry, dx: shoulder[0], dy: shoulder[1], roadNbrs });
      else if (roadNbrs === 2 && !mile) fallbackBends.push({ x: rx, y: ry, dx: shoulder[0], dy: shoulder[1], roadNbrs });
    }

    const chosen = [];
    const pick = (arr, limit) => {
      for (const c of arr) {
        if (chosen.length >= limit) break;
        if (chosen.every(s => Math.hypot(s.x - c.x, s.y - c.y) >= 3.6)) chosen.push(c);
      }
    };
    pick(junctions, 5);
    if (chosen.length < 3) pick(fallbackBends, 5);
    if (!chosen.length) return;

    const nS = chosen.length;
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    const spStoneTex = makeEnvAshlarTextures('ruin');
    const spOakTex = makeEnvTimberTextures('oak');
    const stoneMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0x8d8084 : (isHighland ? 0xb4c0cc : 0xc2baa6),
      map: spStoneTex.map, bumpMap: spStoneTex.bumpMap, bumpScale: 0.042,
      roughness: 0.87, metalness: 0.06, envMapIntensity: 0.30,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: isAshen ? 0x987860 : 0xbe8e62,
      map: spOakTex.map, bumpMap: spOakTex.bumpMap, bumpScale: 0.040,
      roughness: 0.85, metalness: 0.02, envMapIntensity: 0.28,
    });
    const lanternMat = new THREE.MeshStandardMaterial({
      color: 0xffd680,
      emissive: 0xff9b28,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.05,
      envMapIntensity: 0.35,
    });
    this.lampMats.push(lanternMat);
    this._signpostLanternMat = lanternMat;

    // Wave 33：岔口指路灯标黄昏/夜间逐盏异步烛火摇曳地光（±8.5% 亮度呼吸 + ±4.5% 暖晕微颤，零额外贴图，归属 _veg 零透雾）
    const haloMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColor: { value: new THREE.Color(0xffb44c) },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vFlick;
        varying float vWarmth;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 worldC = instanceMatrix[3].xyz;
            float ph = fract(sin(dot(worldC.xz, vec2(41.17, 93.53))) * 43758.5453) * 6.28318;
            float wave = sin(uTime * 4.7 + ph) * 0.55
                       + sin(uTime * 8.3 + ph * 1.61) * 0.30
                       + cos(uTime * 12.9 - ph * 2.09) * 0.15;
            vFlick = 1.0 + wave * 0.085;
            vWarmth = 0.5 + 0.5 * wave;
            float radScale = 1.0 + wave * 0.045;
            vec3 scaledPos = vec3(position.x * radScale, position.y, position.z * radScale);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(scaledPos, 1.0);
          #else
            vAlive = 1.0;
            vFlick = 1.0;
            vWarmth = 0.5;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAlive;
        varying float vFlick;
        varying float vWarmth;
        void main() {
          if (vAlive < 0.5 || uOpacity <= 0.004) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float core = exp(-r2 * 4.0);
          float halo = exp(-r2 * 1.8) * 0.54;
          float rimFade = smoothstep(1.0, 0.22, r2);
          float alpha = clamp((core * 0.72 + halo) * rimFade * uOpacity * vFlick, 0.0, 0.62);
          if (alpha <= 0.006) discard;
          vec3 amber = uColor * vec3(1.00, 0.86, 0.68);
          vec3 gold  = uColor * vec3(1.06, 1.02, 0.86);
          vec3 col = mix(amber, gold, clamp(vWarmth * 0.72 + core * 0.35, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    haloMat.userData.perLanternFlicker = true;
    this._signpostHaloMat = haloMat;

    if (!this._mineFlagClothGeo) this._prewarmSharedEffectGeos();
    const bannerMat = new THREE.MeshLambertMaterial({
      color: isAshen ? 0xc44536 : (isHighland ? 0x467ec8 : 0xd89d34),
      side: THREE.DoubleSide,
    });
    const spStoneGeo = mergeStaticGeos([
      _tintGeo(this._signpostStoneGeo.clone(), 0xffffff),
      _tintGeo(makeRoadsideClusterPebblesGeo(), isAshen ? 0x9c929a : (isHighland ? 0xb4beca : 0xbbbca8)),
    ]);
    stoneMat.vertexColors = true;
    const spStone = new THREE.InstancedMesh(spStoneGeo, stoneMat, nS);
    const spWood = new THREE.InstancedMesh(this._signpostWoodGeo, woodMat, nS);
    const spLantern = new THREE.InstancedMesh(this._signpostLanternGeo, lanternMat, nS);
    const spHalo = new THREE.InstancedMesh(this._sparkleDiscGeo, haloMat, nS);
    const spBanner = new THREE.InstancedMesh(this._mineFlagClothGeo, bannerMat, nS);
    const spFloraTex = makeEnvFoliageTextures('neutral');
    const spFloraMat = this._applyFoliageWindSway(new THREE.MeshStandardMaterial({
      color: isAshen ? 0x9c8266 : (isHighland ? 0x82b296 : 0x6cb454),
      map: spFloraTex.map, bumpMap: spFloraTex.bumpMap, bumpScale: 0.026,
      roughness: 0.87, metalness: 0.01, envMapIntensity: 0.26, side: THREE.DoubleSide,
    }), 0.026, 0.55);
    const spFlora = new THREE.InstancedMesh(makeRoadsideClusterFloraGeo(), spFloraMat, nS);
    spStone.castShadow = false;
    spWood.castShadow = false;
    spStone.receiveShadow = false;
    spWood.receiveShadow = false;
    spLantern.receiveShadow = false;
    spHalo.receiveShadow = false;
    spBanner.castShadow = false;
    spBanner.receiveShadow = false;
    spHalo.renderOrder = 4;
    spHalo.visible = false;
    this._signpostHaloMesh = spHalo;

    const dummy = new THREE.Object3D();
    const haloDummy = new THREE.Object3D();
    const spTileOf = new Int32Array(nS * 2);
    const bannerItems = [];
    const shoulderOff = 0.42 * TILE; // ±0.42 格路肩偏移，不阻挡英雄中线行军
    chosen.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      const wx = w.x + s.dx * shoulderOff;
      const wz = w.z + s.dy * shoulderOff;
      const gy = this.sampleVh(clamp(wx / TILE + MW / 2, 0, MW), clamp(wz / TILE + MH / 2, 0, MH));
      const wy = Math.max(w.y - 0.02, gy - 0.02);
      // 朝向道路中心，使挑灯悬于路肩内侧照亮岔口
      const yaw = Math.atan2(-s.dx, -s.dy) - Math.PI / 2;
      dummy.position.set(wx, wy, wz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(1.0);
      dummy.updateMatrix();
      spStone.setMatrixAt(idx, dummy.matrix);
      spWood.setMatrixAt(idx, dummy.matrix);
      spLantern.setMatrixAt(idx, dummy.matrix);
      spFlora.setMatrixAt(idx, dummy.matrix);

      haloDummy.position.set(wx - s.dx * 0.18, wy + 0.07, wz - s.dy * 0.18);
      haloDummy.rotation.set(0, 0, 0);
      haloDummy.scale.setScalar(1.38);
      haloDummy.updateMatrix();
      spHalo.setMatrixAt(idx, haloDummy.matrix);

      // Wave 42：岔口路标顶端迎风燕尾纹章旗（复用共享 _mineFlagClothGeo -> +0 GPU，100% 归属 _veg 零透雾）
      const by = wy + 1.38;
      dummy.position.set(wx, by, wz);
      dummy.rotation.set(0, 0.36, 0.04);
      dummy.scale.setScalar(0.78);
      dummy.updateMatrix();
      spBanner.setMatrixAt(idx, dummy.matrix);
      bannerItems.push({ x: wx, y: by, z: wz, tx: s.x, ty: s.y, scale: 0.78, phase: idx * 1.37, lastYaw: 0.36, lastRoll: 0.04 });

      spTileOf[idx * 2] = s.x;
      spTileOf[idx * 2 + 1] = s.y;
    });
    spStone.instanceMatrix.needsUpdate = true;
    spWood.instanceMatrix.needsUpdate = true;
    spLantern.instanceMatrix.needsUpdate = true;
    spHalo.instanceMatrix.needsUpdate = true;
    spBanner.instanceMatrix.needsUpdate = true;
    spFlora.instanceMatrix.needsUpdate = true;
    this.scene.add(spStone, spWood, spLantern, spHalo, spBanner, spFlora);
    const vegGroup = {
      meshes: [spStone, spWood, spLantern, spHalo, spBanner, spFlora],
      tileOf: spTileOf,
      base: [
        spStone.instanceMatrix.array.slice(),
        spWood.instanceMatrix.array.slice(),
        spLantern.instanceMatrix.array.slice(),
        spHalo.instanceMatrix.array.slice(),
        spBanner.instanceMatrix.array.slice(),
        spFlora.instanceMatrix.array.slice(),
      ],
    };
    this._veg.push(vegGroup);
    this._signpostBannerMeta = { vegGroup, meshIndex: 4, items: bannerItems };
    this._crossroadSignposts = chosen;
  }

  /** Wave 69：独立确定性种子 (_reseedPhase('milestones')) 驱动的皇家大道/城堡与石桥引道雕石里程灯碑（偏离可行走中心 ±0.44 格、严格 minY=0 贴地、4 剧本生态配色、黄昏/午夜暖琥珀微辉、100% 注册进 _veg 严守 depthTest/waterMax=0 与零显存泄漏） */
  buildApproachMilestoneMarkers() {
    this._veg = this._veg || [];
    this._milestoneHaloMesh = null;
    this._milestoneHaloMat = null;
    this._approachMilestones = { count: 0, biome: 'emerald', markers: [], minGeoY: 0, haloActive: false, haloOpacity: 0, phase: 'noon' };
    if (!this.pathTiles || !this.pathTiles.size) return;
    if (!this._approachPillarGeo || !this._approachTrimGeo || !this._approachLanternGeo || !this._sparkleDiscGeo) {
      this._prewarmSharedEffectGeos();
    }

    this._reseedPhase('milestones');
    try {
      const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const occupied = new Set([
        ...(this._frontierWaystones || []).map(w => key(w.x, w.y)),
        ...(this._crossroadsMilestones || []).map(m => key(m.x, m.y)),
        ...(this._crossroadSignposts || []).map(s => key(s.x, s.y)),
      ]);
      const causewaySet = this._causewayTileSet || new Set();

      const castleCands = [];
      const bridgeCands = [];
      const highwayCands = [];
      const sortedRoads = [...this.pathTiles].sort();

      for (const pk of sortedRoads) {
        if (occupied.has(pk) || this.objects.has(pk) || causewaySet.has(pk)) continue;
        const [rx, ry] = pk.split(',').map(Number);
        if (!this.inBounds(rx, ry) || this.type[rx][ry] !== 'grass') continue;
        if (this.startPos && Math.hypot(rx - this.startPos.x, ry - this.startPos.y) < 1.35) continue;
        if (this.castlePos && Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) < 1.55) continue;
        if (this.enemyCastlePos && Math.hypot(rx - this.enemyCastlePos.x, ry - this.enemyCastlePos.y) < 1.55) continue;
        if (this.bossPos && Math.hypot(rx - this.bossPos.x, ry - this.bossPos.y) < 2.2) continue;

        let touchesWater = false;
        let adjCauseway = false;
        let roadNbrs = 0;
        const openShoulders = [];
        for (const [dx, dy] of card4) {
          const nx = rx + dx, ny = ry + dy;
          const nt = this.type?.[nx]?.[ny];
          if (!nt || nt === 'water') { touchesWater = true; break; }
          const nk = key(nx, ny);
          if (causewaySet.has(nk)) adjCauseway = true;
          if (this.pathTiles.has(nk)) {
            roadNbrs++;
          } else if (nt === 'grass' && !this.objects.has(nk)) {
            openShoulders.push([dx, dy]);
          }
        }
        if (touchesWater || !openShoulders.length || roadNbrs < 1) continue;

        const chosenDir = openShoulders[Math.floor(this._pRand() * openShoulders.length)];
        const dPlayerCastle = this.castlePos ? Math.hypot(rx - this.castlePos.x, ry - this.castlePos.y) : 99;
        const dEnemyCastle = this.enemyCastlePos ? Math.hypot(rx - this.enemyCastlePos.x, ry - this.enemyCastlePos.y) : 99;
        const cand = { x: rx, y: ry, dx: chosenDir[0], dy: chosenDir[1], kind: 'highway', dC: Math.min(dPlayerCastle, dEnemyCastle) };

        if (dPlayerCastle <= 4.8 || dEnemyCastle <= 4.6) {
          cand.kind = 'castle_approach';
          castleCands.push(cand);
        } else if (adjCauseway) {
          cand.kind = 'bridge_approach';
          bridgeCands.push(cand);
        } else {
          highwayCands.push(cand);
        }
      }

      castleCands.sort((a, b) => a.dC - b.dC || (a.x - b.x) || (a.y - b.y));
      bridgeCands.sort((a, b) => a.dC - b.dC || (a.x - b.x) || (a.y - b.y));
      highwayCands.sort((a, b) => ((a.x * 37 + a.y * 19) % 23) - ((b.x * 37 + b.y * 19) % 23) || (a.x - b.x) || (a.y - b.y));

      const chosen = [];
      const addFrom = (arr, minSep, maxAdd) => {
        let added = 0;
        for (const c of arr) {
          if (chosen.length >= 16 || added >= maxAdd) break;
          if (chosen.every(p => Math.hypot(p.x - c.x, p.y - c.y) >= minSep)) {
            chosen.push(c);
            added++;
          }
        }
      };
      addFrom(castleCands, 2.3, 6);
      addFrom(bridgeCands, 2.6, 5);
      addFrom(highwayCands, 4.2, 8);
      if (chosen.length < 6) addFrom(highwayCands, 2.8, 6);
      if (!chosen.length) return;

      const nM = chosen.length;
      const scKey = this.scenario || 'classic';
      const biome = (SCENARIOS[scKey] || SCENARIOS.classic).biome || 'emerald';
      const isAshen = biome === 'ashen';
      const isHighland = biome === 'highland';
      const isSkirmish = scKey === 'skirmish';

      const msAshlarTex = makeEnvAshlarTextures('castle');
      const stoneBaseHex = isAshen ? 0x928488 : (isHighland ? 0xb8c4d2 : (isSkirmish ? 0xccc0a2 : 0xc6bca8));
      const trimHex = isAshen ? 0x9c5534 : (isHighland ? 0x6f8298 : (isSkirmish ? 0xb88934 : 0x8d6e3f));
      const lanternHex = isAshen ? 0xff9248 : (isHighland ? 0xffcf70 : 0xffbe50);
      const lanternEmHex = isAshen ? 0xff6a24 : 0xff9d2e;

      const stoneMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: msAshlarTex.map, bumpMap: msAshlarTex.bumpMap, bumpScale: 0.044,
        roughness: 0.80, metalness: 0.14, envMapIntensity: 0.35,
      });
      const lanternMat = new THREE.MeshStandardMaterial({
        color: lanternHex,
        emissive: lanternEmHex,
        emissiveIntensity: 0.45,
        roughness: 0.32,
        metalness: 0.05,
        envMapIntensity: 0.35,
      });
      this.lampMats.push(lanternMat);

      const haloMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
        uniforms: {
          uTime: { value: this.time || 0 },
          uOpacity: { value: 0 },
          uColor: { value: new THREE.Color(isAshen ? 0xff9442 : 0xffb94a) },
        },
        vertexShader: /* glsl */`
          uniform float uTime;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          void main() {
            vUv = uv;
            #ifdef USE_INSTANCING
              float sc = length(instanceMatrix[0].xyz);
              vAlive = step(0.001, sc);
              vec3 wc = instanceMatrix[3].xyz;
              float ph = fract(sin(dot(wc.xz, vec2(67.31, 113.19))) * 43758.5453) * 6.28318;
              vFlick = 0.88 + 0.08 * sin(uTime * 3.8 + ph) + 0.04 * sin(uTime * 7.5 - ph * 1.3);
              vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
              vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
              float bSc = sc * (0.95 + 0.05 * vFlick);
              vec3 worldPos = wc + (camRight * position.x + camUp * (-position.z)) * bSc;
              gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
            #else
              vAlive = 1.0;
              vFlick = 1.0;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #endif
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uOpacity;
          uniform vec3 uColor;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          void main() {
            if (vAlive < 0.5 || uOpacity <= 0.005) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r2 = dot(p, p);
            if (r2 >= 1.0) discard;
            float edge = smoothstep(1.0, 0.14, r2);
            float core = exp(-r2 * 11.5);
            float halo = exp(-r2 * 2.5) * 0.62;
            float alpha = clamp((core * 1.05 + halo) * edge * vFlick * uOpacity, 0.0, 0.92);
            if (alpha <= 0.008) discard;
            vec3 flame = vec3(1.00, 0.96, 0.80);
            vec3 col = mix(uColor, flame, clamp(core * 0.88, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

      const msBodyGeo = mergeStaticGeos([
        _tintGeo(this._approachPillarGeo.clone(), 0xffffff),
        _tintGeo(this._approachTrimGeo.clone(), trimHex),
      ]);
      const msPillar = new THREE.InstancedMesh(msBodyGeo, stoneMat, nM);
      const msLantern = new THREE.InstancedMesh(this._approachLanternGeo, lanternMat, nM);
      const msHalo = new THREE.InstancedMesh(this._sparkleDiscGeo, haloMat, nM);
      msPillar.castShadow = false;
      msPillar.receiveShadow = true;
      msLantern.castShadow = false;
      msLantern.receiveShadow = false;
      msHalo.castShadow = false;
      msHalo.receiveShadow = false;
      msHalo.frustumCulled = false;
      msHalo.renderOrder = 6;
      msHalo.visible = false; // 正午严守隐藏零过绘，黄昏与午夜自动点亮

      const dummy = new THREE.Object3D();
      const haloDummy = new THREE.Object3D();
      const colTmp = new THREE.Color();
      const msTileOf = new Int32Array(nM * 2);
      const shoulderOff = 0.44 * TILE; // 偏离可行走中心，绝不遮挡英雄与路径光点
      const placed = [];

      chosen.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const wx = w.x + s.dx * shoulderOff;
        const wz = w.z + s.dy * shoulderOff;
        const gy = this.sampleVh(clamp(wx / TILE + MW / 2, 0, MW), clamp(wz / TILE + MH / 2, 0, MH));
        const wy = Math.max(gy, w.y - 0.03);
        const ySc = 0.94 + this._pRand() * 0.14;
        const yaw = Math.atan2(-s.dx, -s.dy) + (this._pRand() - 0.5) * 0.14;

        dummy.position.set(wx, wy, wz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1.0, ySc, 1.0);
        dummy.updateMatrix();
        msPillar.setMatrixAt(idx, dummy.matrix);
        msLantern.setMatrixAt(idx, dummy.matrix);

        const lumJ = (this._pRand() - 0.5) * 0.06;
        msPillar.setColorAt(idx, colTmp.setHex(stoneBaseHex).offsetHSL(0, (this._pRand() - 0.5) * 0.03, lumJ));

        haloDummy.position.set(wx, wy + 0.855 * ySc, wz);
        haloDummy.rotation.set(0, 0, 0);
        haloDummy.scale.setScalar(0.84);
        haloDummy.updateMatrix();
        msHalo.setMatrixAt(idx, haloDummy.matrix);

        msTileOf[idx * 2] = s.x;
        msTileOf[idx * 2 + 1] = s.y;
        placed.push({ x: s.x, y: s.y, kind: s.kind, wy: +wy.toFixed(3), gy: +gy.toFixed(3) });
      });

      msPillar.instanceColor.needsUpdate = true;
      msPillar.instanceMatrix.needsUpdate = true;
      msLantern.instanceMatrix.needsUpdate = true;
      msHalo.instanceMatrix.needsUpdate = true;
      this.scene.add(msPillar, msLantern, msHalo);

      this._milestoneHaloMesh = msHalo;
      this._milestoneHaloMat = haloMat;
      this._veg.push({
        meshes: [msPillar, msLantern, msHalo],
        tileOf: msTileOf,
        base: [
          msPillar.instanceMatrix.array.slice(),
          msLantern.instanceMatrix.array.slice(),
          msHalo.instanceMatrix.array.slice(),
        ],
      });
      this._approachMilestones = {
        count: nM,
        biome,
        scenario: scKey,
        markers: placed,
        minGeoY: +(this._approachPillarGeo.boundingBox?.min?.y ?? 0).toFixed(6),
        haloActive: false,
        haloOpacity: 0,
        phase: 'noon',
      };
    } finally {
      this._phaseRng = null;
    }
  }

  /** Wave 10：荒野驿道与佣兵营地周边的风化苔藓古石冢 & 暖光跃动旅人营火（100% 注册进 _veg 归属陆地草格，零显存泄漏） */
  buildWildernessCairnsAndCampfires() {
    this._veg = this._veg || [];
    this._wildernessCairns = [];
    this._wildernessCampfires = [];
    const usedSpot = new Set();

    const isFreeGrass = (x, y, minCoreDist = 2.6) => {
      if (!this.inBounds(x, y) || x < 2 || y < 2 || x >= MW - 2 || y >= MH - 2) return false;
      if (this.type[x][y] !== 'grass') return false;
      const k = key(x, y);
      if (this.objects.has(k) || this.pathTiles.has(k) || usedSpot.has(k)) return false;
      if (this.startPos && Math.hypot(x - this.startPos.x, y - this.startPos.y) < 2.2) return false;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < minCoreDist) return false;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < minCoreDist) return false;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 3.6) return false;
      // 避开直接临海滩坡，确保营火与石冢稳立干燥草甸
      if (this.type[x - 1]?.[y] === 'water' || this.type[x + 1]?.[y] === 'water' ||
          this.type[x]?.[y - 1] === 'water' || this.type[x]?.[y + 1] === 'water') return false;
      return true;
    };

    const campfireSpots = [];
    const cairnSpots = [];
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

    // 1) 优先在佣兵营地 / 马厩 / 角斗场 / 战旗集会坛旁点亮 1 簇旅人营火
    const campLandmarks = ['mercenary_camp', 'stables', 'arena', 'rally_flag', 'witch_hut'];
    for (const o of this.objects.values()) {
      if (campfireSpots.length >= 4) break;
      if (o.kind !== 'landmark' || !campLandmarks.includes(o.data?.landmark)) continue;
      for (const [dx, dy] of card4) {
        const nx = o.x + dx, ny = o.y + dy;
        if (!isFreeGrass(nx, ny, 2.5)) continue;
        if (campfireSpots.some(c => Math.hypot(c.x - nx, c.y - ny) < 5.0)) continue;
        usedSpot.add(key(nx, ny));
        campfireSpots.push({ x: nx, y: ny, near: o.data.landmark });
        break;
      }
    }

    // 2) 沿荒野皇家驿道两侧精选其余旅人营火歇脚点（总计约 6~8 处）与风化古石冢（约 8~12 处）
    const roadArr = [...this.pathTiles];
    for (let i = 0; i < roadArr.length; i++) {
      const [rx, ry] = roadArr[i].split(',').map(Number);
      for (const [dx, dy] of card4) {
        const nx = rx + dx, ny = ry + dy;
        if (!isFreeGrass(nx, ny, 3.2)) continue;
        if (campfireSpots.length < 7 && (i % 9 === 3) &&
            campfireSpots.every(c => Math.hypot(c.x - nx, c.y - ny) >= 6.8)) {
          usedSpot.add(key(nx, ny));
          campfireSpots.push({ x: nx, y: ny, near: 'road' });
          break;
        }
        if (cairnSpots.length < 11 && (i % 5 === 1) &&
            cairnSpots.every(c => Math.hypot(c.x - nx, c.y - ny) >= 5.4) &&
            campfireSpots.every(c => Math.hypot(c.x - nx, c.y - ny) >= 2.6)) {
          usedSpot.add(key(nx, ny));
          cairnSpots.push({ x: nx, y: ny });
          break;
        }
      }
    }

    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();

    // A) 荒野风化凯尔特立石与叠置石冢（PBR 苔石 + 叶簇凹凸贴图，100% 注册进 _veg）
    if (cairnSpots.length) {
      const nCa = cairnSpots.length;
      const cairnCliff = makeEnvCliffTextures(isAshen ? 'basalt' : 'mossy');
      const cairnMossTex = makeEnvFoliageTextures('neutral');
      const stoneHex = isAshen ? 0x7e7278 : (isHighland ? 0xa6b3c0 : 0xb8b2a2);
      const mossHex  = isAshen ? 0x947c6e : (isHighland ? 0xdce8f4 : 0x6fa05a);
      const cBodyMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: cairnCliff.map, bumpMap: cairnCliff.bumpMap, bumpScale: 0.050,
        roughness: 0.89, metalness: 0.02, envMapIntensity: 0.29,
      });
      const cairnGeo = mergeStaticGeos([
        _tintGeo(makeStandingCairnGeo(), stoneHex),
        _tintGeo(makeCairnMossCapGeo(), mossHex),
      ]);
      const cairnBody = new THREE.InstancedMesh(cairnGeo, cBodyMat, nCa);
      cairnBody.castShadow = false;
      const caTileOf = new Int32Array(nCa * 2);
      cairnSpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const ox = w.x + rand(-0.42, 0.42);
        const oz = w.z + rand(-0.42, 0.42);
        const gy = this.sampleVh(clamp(ox / TILE + MW / 2, 0, MW), clamp(oz / TILE + MH / 2, 0, MH));
        const sc = rand(0.86, 1.24);
        dummy.position.set(ox, Math.max(w.y - 0.02, gy - 0.02), oz);
        dummy.rotation.set(rand(-0.04, 0.04), rand(0, Math.PI * 2), rand(-0.04, 0.04));
        dummy.scale.set(sc, sc * rand(0.92, 1.15), sc);
        dummy.updateMatrix();
        cairnBody.setMatrixAt(idx, dummy.matrix);
        const jL = rand(-0.035, 0.035);
        cairnBody.setColorAt(idx, colTmp.setHex(0xffffff).offsetHSL(0, 0, jL));
        caTileOf[idx * 2] = s.x; caTileOf[idx * 2 + 1] = s.y;
      });
      cairnBody.instanceColor.needsUpdate = true;
      this.scene.add(cairnBody);
      this._veg.push({
        meshes: [cairnBody],
        tileOf: caTileOf,
        base: [cairnBody.instanceMatrix.array.slice()],
      });
      this._wildernessCairns = cairnSpots;
    }

    // B) 荒野旅人跃动营火（石圈柴薪 + 发光火舌 + 地面暖琥珀光池 + 镜头朝向火光柔晕，100% 注册进 _veg 且 +0 贴图）
    if (campfireSpots.length) {
      const nCf = campfireSpots.length;
      const cfStoneTex = makeEnvCliffTextures(isAshen ? 'basalt' : 'granite');
      const ringMat = new THREE.MeshStandardMaterial({
        color: isAshen ? 0x7c6c66 : 0x9c8870,
        map: cfStoneTex.map, bumpMap: cfStoneTex.bumpMap, bumpScale: 0.045,
        roughness: 0.90, metalness: 0.02, envMapIntensity: 0.28,
      });
      const flameMat = new THREE.MeshStandardMaterial({
        color: 0xffd56a, emissive: 0xff6214, emissiveIntensity: 1.35,
        roughness: 0.30, metalness: 0.02, envMapIntensity: 0.32,
      });
      this.lampMats.push(flameMat);
      this._campfireFlameMat = flameMat;

      const cfRing  = new THREE.InstancedMesh(makeCampfireRingGeo(), ringMat, nCf);
      const cfFlame = new THREE.InstancedMesh(makeCampfireFlameGeo(), flameMat, nCf);
      cfRing.castShadow = false;

      // 地面暖金篝火光晕池（复用全局共享柔光粒子贴图，零显存新增）
      const cfPoolGeo = new THREE.PlaneGeometry(2.15, 2.15);
      cfPoolGeo.rotateX(-Math.PI / 2);
      const cfPoolMat = new THREE.MeshBasicMaterial({
        map: makeSoftParticleTexture(),
        color: 0xff9f38,
        transparent: true,
        opacity: 0.18,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const cfPool = new THREE.InstancedMesh(cfPoolGeo, cfPoolMat, nCf);
      cfPool.renderOrder = 4;
      this._campfirePoolMat = cfPoolMat;

      // 镜头朝向柔光火焰空气晕（程序化径向着色器，零贴图分配，_veg 零矩阵自动丢弃）
      const cfHaloGeo = new THREE.PlaneGeometry(0.84, 0.84);
      const cfHaloMat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uOpacity: { value: 0.32 },
          uTime: { value: 0 },
        },
        vertexShader: /* glsl */`
          uniform float uTime;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          void main() {
            vUv = uv;
            #ifdef USE_INSTANCING
              float instScale = length(instanceMatrix[0].xyz);
              vAlive = step(0.001, instScale);
              vec3 worldC = instanceMatrix[3].xyz;
              float phase = fract(sin(dot(worldC.xz, vec2(19.31, 61.17))) * 43758.5453) * 6.28318;
              vFlick = 0.84 + 0.16 * sin(uTime * 8.4 + phase) * cos(uTime * 5.1 + phase * 0.7);
              vec4 mvCenter = modelViewMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
              mvCenter.xy += position.xy * instScale * (0.92 + 0.14 * vFlick);
              gl_Position = projectionMatrix * mvCenter;
            #else
              vAlive = 1.0;
              vFlick = 1.0;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #endif
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uOpacity;
          varying vec2 vUv;
          varying float vAlive;
          varying float vFlick;
          void main() {
            if (vAlive < 0.5 || uOpacity <= 0.004) discard;
            vec2 p = vUv - 0.5;
            float r2 = dot(p, p);
            if (r2 >= 0.25) discard;
            float inner = exp(-r2 * 22.0);
            float outer = exp(-r2 * 6.8) * 0.52;
            float alpha = clamp((inner + outer) * uOpacity * vFlick, 0.0, 0.94);
            if (alpha <= 0.005) discard;
            vec3 col = mix(vec3(1.0, 0.46, 0.10), vec3(1.0, 0.92, 0.62), clamp(inner * 1.15, 0.0, 1.0));
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });
      const cfHalo = new THREE.InstancedMesh(cfHaloGeo, cfHaloMat, nCf);
      cfHalo.renderOrder = 5;
      this._campfireHaloMat = cfHaloMat;
      this._campfireHaloMesh = cfHalo;
      this._campfireFlameMesh = cfFlame;

      const cfTileOf = new Int32Array(nCf * 2);
      campfireSpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const ox = w.x + rand(-0.34, 0.34);
        const oz = w.z + rand(-0.34, 0.34);
        const gy = this.sampleVh(clamp(ox / TILE + MW / 2, 0, MW), clamp(oz / TILE + MH / 2, 0, MH));
        const by = Math.max(w.y - 0.01, gy - 0.01);
        const ry = rand(0, Math.PI * 2);
        const sc = rand(0.92, 1.14);

        dummy.position.set(ox, by, oz);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        cfRing.setMatrixAt(idx, dummy.matrix);
        cfFlame.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(ox, by + 0.24 * sc, oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        cfHalo.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(ox, by + 0.06, oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        cfPool.setMatrixAt(idx, dummy.matrix);

        cfTileOf[idx * 2] = s.x; cfTileOf[idx * 2 + 1] = s.y;
      });

      this.scene.add(cfRing, cfFlame, cfPool, cfHalo);
      this._veg.push({
        meshes: [cfRing, cfFlame, cfPool, cfHalo],
        tileOf: cfTileOf,
        base: [
          cfRing.instanceMatrix.array.slice(),
          cfFlame.instanceMatrix.array.slice(),
          cfPool.instanceMatrix.array.slice(),
          cfHalo.instanceMatrix.array.slice(),
        ],
      });
      this._wildernessCampfires = campfireSpots;
    }
  }

  /** Wave 12：生态叙事环境古迹（荒野风化苔藓残拱 / 龙域火山熔岩裂隙玄武岩尖塔，100% 注册进 _veg 归属陆地格且零显存泄漏） */
  buildBiomeStoryProps() {
    this._veg = this._veg || [];
    this._storyRuins = [];
    this._storySpires = [];

    const occupied = new Set();
    for (const c of (this._wildernessCairns || [])) occupied.add(key(c.x, c.y));
    for (const cf of (this._wildernessCampfires || [])) occupied.add(key(cf.x, cf.y));

    const bx = this.bossPos ? this.bossPos.x : -999;
    const by = this.bossPos ? this.bossPos.y : -999;
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';

    const isOpenLand = (x, y, allowNearSea = false) => {
      if (!this.inBounds(x, y) || x < 3 || y < 3 || x >= MW - 3 || y >= MH - 3) return false;
      if (this.type[x][y] !== 'grass') return false;
      const k = key(x, y);
      if (this.objects.has(k) || this.pathTiles.has(k) || occupied.has(k)) return false;
      if (this.startPos && Math.hypot(x - this.startPos.x, y - this.startPos.y) < 3.0) return false;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 3.2) return false;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 3.0) return false;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 1.55) return false;
      if (!allowNearSea && (this.type[x - 1]?.[y] === 'water' || this.type[x + 1]?.[y] === 'water' ||
          this.type[x]?.[y - 1] === 'water' || this.type[x]?.[y + 1] === 'water')) return false;
      return true;
    };

    const ruinCands = [];
    const spireCands = [];
    const spireCoastCands = [];
    for (let x = 3; x < MW - 3; x++) for (let y = 3; y < MH - 3; y++) {
      const dBoss = Math.hypot(x - bx, y - by);
      const inVolcanic = (this.bossPos && dBoss >= 1.6 && dBoss <= 10.5) || (isAshen && dBoss >= 1.6 && dBoss <= 15.0);
      if (inVolcanic) {
        if (isOpenLand(x, y, false)) spireCands.push({ x, y, dBoss });
        else if (dBoss <= 8.5 && isOpenLand(x, y, true)) spireCoastCands.push({ x, y, dBoss });
        continue;
      }
      if (!isOpenLand(x, y, false)) continue;
      if (dBoss > 6.5) {
        // 优先靠近林缘或驿道 2~4 格视野良好的荒野草甸
        let nearForestOrRoad = false;
        for (let dx = -2; dx <= 2 && !nearForestOrRoad; dx++) for (let dy = -2; dy <= 2 && !nearForestOrRoad; dy++) {
          const nx = x + dx, ny = y + dy;
          if (this.type[nx]?.[ny] === 'forest' || this.pathTiles.has(key(nx, ny))) nearForestOrRoad = true;
        }
        if (nearForestOrRoad) ruinCands.push({ x, y });
      }
    }

    // 精选 3~4 处荒野古石残拱（彼此间距 >= 7.5 格，避免杂乱）
    const ruinSpots = [];
    for (let i = 0; i < ruinCands.length && ruinSpots.length < 4; i++) {
      const idx = (i * 29 + 7) % ruinCands.length;
      const c = ruinCands[idx];
      if (ruinSpots.every(r => Math.hypot(r.x - c.x, r.y - c.y) >= 7.5)) {
        ruinSpots.push(c);
        occupied.add(key(c.x, c.y));
      }
    }

    // 精选 4~5 处火山裂隙玄武岩尖塔（优先环绕黑龙领地与焦土裂谷，内陆不足时自然补入龙岛干燥岸坡）
    spireCands.sort((a, b) => a.dBoss - b.dBoss);
    spireCoastCands.sort((a, b) => a.dBoss - b.dBoss);
    const spireSpots = [];
    for (const pool of [spireCands, spireCoastCands]) {
      for (const c of pool) {
        if (spireSpots.length >= 5) break;
        if (occupied.has(key(c.x, c.y))) continue;
        if (spireSpots.every(s => Math.hypot(s.x - c.x, s.y - c.y) >= 1.85)) {
          spireSpots.push(c);
          occupied.add(key(c.x, c.y));
        }
      }
    }

    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();

    if (ruinSpots.length) {
      const nR = ruinSpots.length;
      const ruinStoneTex = makeEnvAshlarTextures('ruin');
      const ruinMossTex = makeEnvFoliageTextures('neutral');
      const stoneHex = isAshen ? 0x867c80 : (isHighland ? 0xb4c0cc : 0xc4bca8);
      const mossHex  = isAshen ? 0x8e7466 : (isHighland ? 0xe0ebf6 : 0x6ca256);
      const rStoneMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: ruinStoneTex.map, bumpMap: ruinStoneTex.bumpMap, bumpScale: 0.046,
        roughness: 0.89, metalness: 0.02, envMapIntensity: 0.29,
      });
      const ruinGeo = mergeStaticGeos([
        _tintGeo(makeRuinedArchStoneGeo(), stoneHex),
        _tintGeo(makeRuinedArchMossGeo(), mossHex),
      ]);
      const ruinStone = new THREE.InstancedMesh(ruinGeo, rStoneMat, nR);
      ruinStone.castShadow = true;
      const rTileOf = new Int32Array(nR * 2);
      ruinSpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const sc = rand(0.92, 1.18);
        dummy.position.set(w.x + rand(-0.22, 0.22), w.y - 0.02, w.z + rand(-0.22, 0.22));
        dummy.rotation.set(rand(-0.03, 0.03), rand(0, Math.PI * 2), rand(-0.03, 0.03));
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        ruinStone.setMatrixAt(idx, dummy.matrix);
        const jL = rand(-0.03, 0.035);
        ruinStone.setColorAt(idx, colTmp.setHex(0xffffff).offsetHSL(0, 0, jL));
        rTileOf[idx * 2] = s.x; rTileOf[idx * 2 + 1] = s.y;
      });
      ruinStone.instanceColor.needsUpdate = true;
      this.scene.add(ruinStone);
      this._veg.push({
        meshes: [ruinStone],
        tileOf: rTileOf,
        base: [ruinStone.instanceMatrix.array.slice()],
      });
      this._storyRuins = ruinSpots;
    }

    if (spireSpots.length) {
      const nS = spireSpots.length;
      const spireBasalt = makeEnvCliffTextures('basalt');
      const sRockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: spireBasalt.map, bumpMap: spireBasalt.bumpMap, bumpScale: 0.055,
        roughness: 0.78, metalness: 0.14, envMapIntensity: 0.36,
      });
      const sFisMat  = new THREE.MeshStandardMaterial({
        color: 0xff8b38, emissive: 0xff420e, emissiveIntensity: 1.25,
        roughness: 0.32, metalness: 0.05, envMapIntensity: 0.34,
      });
      this._volcanicEmberMats = this._volcanicEmberMats || [];
      this._volcanicEmberMats.push(sFisMat);
      const spireRock    = new THREE.InstancedMesh(makeVolcanicSpireRockGeo(), sRockMat, nS);
      const spireFissure = new THREE.InstancedMesh(makeVolcanicSpireFissureGeo(), sFisMat, nS);
      spireRock.castShadow = true;
      const sTileOf = new Int32Array(nS * 2);
      spireSpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const sc = rand(0.88, 1.22);
        dummy.position.set(w.x + rand(-0.24, 0.24), w.y - 0.02, w.z + rand(-0.24, 0.24));
        dummy.rotation.set(rand(-0.06, 0.06), rand(0, Math.PI * 2), rand(-0.06, 0.06));
        dummy.scale.set(sc, sc * rand(0.95, 1.25), sc);
        dummy.updateMatrix();
        spireRock.setMatrixAt(idx, dummy.matrix);
        spireFissure.setMatrixAt(idx, dummy.matrix);
        spireRock.setColorAt(idx, colTmp.setHex(idx % 2 === 0 ? 0x7a6a7e : 0x6c5e72).offsetHSL(0, 0, rand(-0.015, 0.035)));
        sTileOf[idx * 2] = s.x; sTileOf[idx * 2 + 1] = s.y;
      });
      spireRock.instanceColor.needsUpdate = true;
      this.scene.add(spireRock, spireFissure);
      this._veg.push({
        meshes: [spireRock, spireFissure],
        tileOf: sTileOf,
        base: [spireRock.instanceMatrix.array.slice(), spireFissure.instanceMatrix.array.slice()],
      });
      this._storySpires = spireSpots;
    }

    // Wave 3：龙域/火山焦土喷发熔岩环坑（3~5 处阶梯状锯齿玄武岩火山口 + 脉冲熔岩池，100% 注册 _veg，零悬空）
    const craterRng = makeMulberry32(hashSeedStr(`${String(this.mapSeed || 'ISLE-1').trim()}::${this.scenario || 'classic'}::wave3_craters`));
    const crr = (a, b) => a + (b - a) * craterRng();
    const craterSpots = [];
    for (const pool of [spireCands, spireCoastCands]) {
      for (const c of pool) {
        if (craterSpots.length >= (isAshen ? 5 : 3)) break;
        if (occupied.has(key(c.x, c.y))) continue;
        if (craterSpots.every(cr => Math.hypot(cr.x - c.x, cr.y - c.y) >= 3.2)) {
          craterSpots.push(c);
          occupied.add(key(c.x, c.y));
        }
      }
    }
    this._storyCraters = craterSpots;
    if (craterSpots.length) {
      const nC = craterSpots.length;
      const craterTex = makeEnvCliffTextures('basalt');
      const craterRockMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: craterTex.map, bumpMap: craterTex.bumpMap, bumpScale: 0.056,
        roughness: 0.84, metalness: 0.12, envMapIntensity: 0.34,
      });
      // Wave 5 (#714/#715)：程序化火山熔岩池着色器（外缘焦黑冷却玄武岩壳 -> 深绯红翻涌岩浆 -> 中心金橙熔芯裂纹，零额外贴图且严格支持 _veg 迷雾隐匿）
      const craterLavaMat = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uEmberGlow: { value: 1.0 },
        },
        vertexShader: /* glsl */`
          varying vec2 vUv;
          varying float vAlive;
          varying float vPhase;
          void main() {
            vUv = uv;
            #ifdef USE_INSTANCING
              float sc = length(instanceMatrix[0].xyz);
              vAlive = step(0.001, sc);
              vec3 wc = instanceMatrix[3].xyz;
              vPhase = fract(sin(dot(wc.xz, vec2(17.3, 63.7))) * 43758.5453) * 6.28318;
              gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
            #else
              vAlive = 1.0;
              vPhase = 0.0;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #endif
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uEmberGlow;
          varying vec2 vUv;
          varying float vAlive;
          varying float vPhase;
          void main() {
            if (vAlive < 0.5) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r = length(p);
            float ang = atan(p.y, p.x);
            // 多频对流熔岩纹与半浮暗色玄武岩冷却壳斑块
            float w1 = sin(p.x * 7.5 + sin(p.y * 6.0 + uTime * 0.65 + vPhase) * 1.4);
            float w2 = cos(p.y * 8.2 - cos(p.x * 5.8 - uTime * 0.52 + vPhase * 1.3) * 1.3);
            float swirl = sin(ang * 3.0 + r * 7.5 - uTime * 0.72 + vPhase) * 0.5 + 0.5;
            float crack = smoothstep(0.32, 0.88, 0.5 + 0.30 * w1 + 0.25 * w2);
            // 外缘急剧冷却变暗（衔接深黑玄武岩坑壁），中环深猩红翻涌，中心裂隙熔金耀亮
            float crustMask = smoothstep(0.56, 0.94, r + (1.0 - crack) * 0.22);
            float coreMask = (1.0 - smoothstep(0.08, 0.58, r)) * (0.62 + 0.38 * crack);
            float veinMask = smoothstep(0.58, 0.92, crack * 0.65 + swirl * 0.45) * (1.0 - smoothstep(0.68, 0.98, r));
            float heat = clamp(coreMask * 1.05 + veinMask * 0.62 - crustMask * 0.78, 0.0, 1.0);
            float pulse = (0.90 + 0.10 * sin(uTime * 2.8 + vPhase)) * uEmberGlow;
            vec3 basaltCrust = vec3(0.15, 0.09, 0.11);
            vec3 deepCrimson = vec3(0.68, 0.11, 0.04);
            vec3 moltenOrange = vec3(0.95, 0.34, 0.06);
            vec3 goldCore = vec3(1.00, 0.76, 0.24);
            vec3 col = mix(basaltCrust, deepCrimson, smoothstep(0.06, 0.34, heat));
            col = mix(col, moltenOrange, smoothstep(0.30, 0.66, heat));
            col = mix(col, goldCore, smoothstep(0.64, 0.96, heat));
            col *= mix(0.92, 1.16, clamp((pulse - 0.85) * 1.2, 0.0, 1.0));
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      this._craterLavaMat = craterLavaMat;
      const craterRock = new THREE.InstancedMesh(makeVolcanicCraterGeo(), craterRockMat, nC);
      const craterLava = new THREE.InstancedMesh(makeVolcanicCraterLavaGeo(), craterLavaMat, nC);
      craterRock.castShadow = true;
      const cTileOf = new Int32Array(nC * 2);
      craterSpots.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const sx = w.x + crr(-0.18, 0.18), sz = w.z + crr(-0.18, 0.18);
        const gy = this.getGroundHeightAt(sx, sz);
        const sc = crr(0.86, 1.16);
        dummy.position.set(sx, gy - 0.04, sz);
        dummy.rotation.set(crr(-0.04, 0.04), crr(0, TWO_PI), crr(-0.04, 0.04));
        dummy.scale.set(sc, sc * crr(0.88, 1.14), sc);
        dummy.updateMatrix();
        craterRock.setMatrixAt(idx, dummy.matrix);
        craterLava.setMatrixAt(idx, dummy.matrix);
        craterRock.setColorAt(idx, colTmp.setHex(idx % 2 === 0 ? 0x7e6e80 : 0x706474).offsetHSL(0, 0, crr(-0.02, 0.03)));
        cTileOf[idx * 2] = s.x; cTileOf[idx * 2 + 1] = s.y;
      });
      craterRock.instanceColor.needsUpdate = true;
      this.scene.add(craterRock, craterLava);
      this._veg.push({
        meshes: [craterRock, craterLava],
        tileOf: cTileOf,
        base: [craterRock.instanceMatrix.array.slice(), craterLava.instanceMatrix.array.slice()],
      });
    }
  }

  /** Wave 3：林缘灌木带、折脊森林蕨丛（焦土为黑曜石碎岩）与苔藓朽木倒干（柔化林草交界，严格避路/水/地标并 100% 注册 _veg） */
  buildWoodlandUndergrowth() {
    this._veg = this._veg || [];
    const rng = makeMulberry32(hashSeedStr(`${String(this.mapSeed || 'ISLE-1').trim()}::${this.scenario || 'classic'}::wave3_undergrowth`));
    const rr = (a, b) => a + (b - a) * rng();

    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    const isSkirmish = this.scenario === 'skirmish';

    const occupied = new Set();
    for (const r of (this._storyRuins || [])) occupied.add(key(r.x, r.y));
    for (const s of (this._storySpires || [])) occupied.add(key(s.x, s.y));
    for (const cr of (this._storyCraters || [])) occupied.add(key(cr.x, cr.y));
    for (const c of (this._wildernessCairns || [])) occupied.add(key(c.x, c.y));
    for (const cf of (this._wildernessCampfires || [])) occupied.add(key(cf.x, cf.y));
    for (const p of (this._coastalPierTiles || [])) occupied.add(key(p.x, p.y));
    for (const b of (this._coastalBreakwaters || [])) occupied.add(key(b.x, b.y));

    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const edgeGrass = [];
    const edgeForest = [];

    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      const t = this.type[x][y];
      if (t !== 'grass' && t !== 'forest') continue;
      const pk = key(x, y);
      if (this.pathTiles.has(pk) || this.objects.has(pk) || occupied.has(pk)) continue;
      if (this.startPos && Math.hypot(x - this.startPos.x, y - this.startPos.y) < 2.2) continue;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 2.5) continue;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 2.5) continue;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 2.2) continue;
      let nearWater = false, fdx = 0, fdz = 0, fCnt = 0, gCnt = 0;
      for (const [dx, dy] of card4) {
        const nt = this.type[x + dx]?.[y + dy];
        if (nt === 'water') nearWater = true;
        if (nt === 'forest') { fCnt++; fdx += dx; fdz += dy; }
        if (nt === 'grass') gCnt++;
      }
      if (nearWater) continue;
      if (t === 'grass' && fCnt > 0) {
        const fl = Math.hypot(fdx, fdz) || 1;
        edgeGrass.push({ x, y, fdx: fdx / fl, fdz: fdz / fl });
      } else if (t === 'forest' && gCnt > 0) {
        edgeForest.push({ x, y });
      }
    }

    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();

    // 1) 林缘多球雕塑灌木丛（~115 株，饱满柔化林木树干与草地过渡，焦土切换枯焦灌木，高地切换霜蓝杜松）
    const shrubSpots = [];
    for (const c of edgeGrass) {
      if (shrubSpots.length >= 132) break;
      if (rng() < 0.78) {
        const w = this.tileWorld(c.x, c.y);
        const sx = w.x + c.fdx * rr(0.24, 0.76) + rr(-0.38, 0.38);
        const sz = w.z + c.fdz * rr(0.24, 0.76) + rr(-0.38, 0.38);
        const gy = this.getGroundHeightAt(sx, sz);
        if (gy >= 0.02) shrubSpots.push({ x: c.x, y: c.y, sx, sy: gy, sz });
      }
    }
    for (const c of edgeForest) {
      if (shrubSpots.length >= 148) break;
      if (rng() < 0.34) {
        const w = this.tileWorld(c.x, c.y);
        const sx = w.x + rr(-0.62, 0.62);
        const sz = w.z + rr(-0.62, 0.62);
        const gy = this.getGroundHeightAt(sx, sz);
        if (gy >= 0.02) shrubSpots.push({ x: c.x, y: c.y, sx, sy: gy, sz });
      }
    }
    if (shrubSpots.length) {
      const nSh = shrubSpots.length;
      const shrubTex = makeEnvFoliageTextures((isAshen || isSkirmish) ? 'autumn' : isHighland ? 'frost' : 'broadleaf');
      const shrubMat = this._applyFoliageWindSway(new THREE.MeshStandardMaterial({
        color: 0xffffff, map: shrubTex.map, bumpMap: shrubTex.bumpMap, bumpScale: 0.036,
        roughness: 0.87, metalness: 0.01, envMapIntensity: 0.28,
      }), 0.022, 0.45);
      const shrubMesh = new THREE.InstancedMesh(makeWoodlandShrubGeo(), shrubMat, nSh);
      shrubMesh.castShadow = false;
      const shTileOf = new Int32Array(nSh * 2);
      const shPalette = isAshen
        ? [0x8e7c68, 0x7e7062, 0x9c8468, 0x867464]
        : isHighland
          ? [0x84b49e, 0x9cc2b6, 0x78a894, 0xb2ced8]
          : isSkirmish
            ? [0x7cb852, 0xa8be54, 0x6aa64c, 0xc8a454]
            : [0x68ad4c, 0x7cbb56, 0x5c9e48, 0x78b45a];
      shrubSpots.forEach((s, idx) => {
        const sc = rr(0.96, 1.46);
        dummy.position.set(s.sx, s.sy - 0.03, s.sz);
        dummy.rotation.set(rr(-0.06, 0.06), rr(0, TWO_PI), rr(-0.06, 0.06));
        dummy.scale.set(sc * rr(0.94, 1.20), sc * rr(0.86, 1.12), sc * rr(0.94, 1.20));
        dummy.updateMatrix();
        shrubMesh.setMatrixAt(idx, dummy.matrix);
        shrubMesh.setColorAt(idx, colTmp.setHex(shPalette[idx % shPalette.length]).offsetHSL(rr(-0.015, 0.015), rr(-0.03, 0.03), rr(-0.04, 0.04)));
        shTileOf[idx * 2] = s.x; shTileOf[idx * 2 + 1] = s.y;
      });
      shrubMesh.instanceColor.needsUpdate = true;
      this.scene.add(shrubMesh);
      this._veg.push({ meshes: [shrubMesh], tileOf: shTileOf, base: [shrubMesh.instanceMatrix.array.slice()] });
    }

    // 2) 林缘弯曲羽状蕨丛（焦土自动切换为棱角黑曜石碎岩丛，~120 处，挺拔清晰）
    const fernSpots = [];
    for (const c of edgeGrass) {
      if (fernSpots.length >= 132) break;
      if (rng() < 0.74) {
        const w = this.tileWorld(c.x, c.y);
        const sx = w.x + c.fdx * rr(0.05, 0.65) + rr(-0.48, 0.48);
        const sz = w.z + c.fdz * rr(0.05, 0.65) + rr(-0.48, 0.48);
        const gy = this.getGroundHeightAt(sx, sz);
        if (gy >= 0.02) fernSpots.push({ x: c.x, y: c.y, sx, sy: gy, sz });
      }
    }
    if (fernSpots.length) {
      const nFn = fernSpots.length;
      const fnGeo = isAshen ? makeObsidianRubbleClusterGeo() : makeWoodlandFernRosetteGeo();
      const fnTex = isAshen ? makeEnvCliffTextures('basalt') : makeEnvFoliageTextures('neutral');
      const fnBaseMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, map: fnTex.map, bumpMap: fnTex.bumpMap, bumpScale: isAshen ? 0.052 : 0.028,
        roughness: isAshen ? 0.84 : 0.85, metalness: isAshen ? 0.10 : 0.01, envMapIntensity: 0.30,
        side: isAshen ? THREE.FrontSide : THREE.DoubleSide,
      });
      const fnMat = isAshen ? fnBaseMat : this._applyFoliageWindSway(fnBaseMat, 0.030, 0.55);
      const fnMesh = new THREE.InstancedMesh(fnGeo, fnMat, nFn);
      fnMesh.castShadow = false;
      const fnTileOf = new Int32Array(nFn * 2);
      const fnPalette = isAshen
        ? [0x7e7280, 0x706674, 0x8a7c88]
        : isHighland
          ? [0x74b0a0, 0x8cc2b4, 0x6ca294]
          : [0x58a446, 0x6eb650, 0x4e9642, 0x7cbe58];
      fernSpots.forEach((f, idx) => {
        const sc = isAshen ? rr(0.86, 1.28) : rr(1.08, 1.54);
        dummy.position.set(f.sx, f.sy - 0.01, f.sz);
        dummy.rotation.set(rr(-0.07, 0.07), rr(0, TWO_PI), rr(-0.07, 0.07));
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        fnMesh.setMatrixAt(idx, dummy.matrix);
        fnMesh.setColorAt(idx, colTmp.setHex(fnPalette[idx % fnPalette.length]).offsetHSL(rr(-0.015, 0.015), rr(-0.02, 0.03), rr(-0.04, 0.04)));
        fnTileOf[idx * 2] = f.x; fnTileOf[idx * 2 + 1] = f.y;
      });
      fnMesh.instanceColor.needsUpdate = true;
      this.scene.add(fnMesh);
      this._veg.push({ meshes: [fnMesh], tileOf: fnTileOf, base: [fnMesh.instanceMatrix.array.slice()] });
    }

    // 3) 林缘苔藓倒伏朽木（18~24 根，彼此间距 >= 3.2 格，树皮 PBR + 顶背绒苔枕）
    const logSpots = [];
    const logPool = edgeGrass.slice();
    for (let i = 0; i < logPool.length && logSpots.length < 24; i++) {
      const idx = Math.floor(rng() * logPool.length);
      const c = logPool.splice(idx, 1)[0];
      if (!c) break;
      if (logSpots.some(l => Math.hypot(l.x - c.x, l.y - c.y) < 3.2)) continue;
      const w = this.tileWorld(c.x, c.y);
      const sx = w.x + c.fdx * rr(0.10, 0.42) + rr(-0.24, 0.24);
      const sz = w.z + c.fdz * rr(0.10, 0.42) + rr(-0.24, 0.24);
      const gy = this.getGroundHeightAt(sx, sz);
      if (gy < 0.02) continue;
      logSpots.push({ x: c.x, y: c.y, sx, sy: gy, sz });
    }
    this._woodlandFallenLogs = logSpots;
    if (logSpots.length) {
      const nLg = logSpots.length;
      const barkTex = makeEnvBarkTextures(isAshen ? 'charred' : 'oak');
      const mossTex = makeEnvFoliageTextures(isHighland ? 'frost' : 'neutral');
      const barkHex = isAshen ? 0x6e6260 : 0x9e7d5c;
      const mossHex = isAshen ? 0x8e7668 : isHighland ? 0xd2e4ee : 0x72ac56;
      const logMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, vertexColors: true, map: barkTex.map, bumpMap: barkTex.bumpMap, bumpScale: 0.046,
        roughness: 0.89, metalness: 0.02, envMapIntensity: 0.29,
      });
      const logGeo = mergeStaticGeos([
        _tintGeo(makeFallenMossyLogGeo(), barkHex),
        _tintGeo(makeFallenLogMossGeo(), mossHex),
      ]);
      const logMesh = new THREE.InstancedMesh(logGeo, logMat, nLg);
      logMesh.castShadow = false;
      const lgTileOf = new Int32Array(nLg * 2);
      logSpots.forEach((l, idx) => {
        const sc = rr(0.96, 1.28);
        dummy.position.set(l.sx, l.sy - 0.015, l.sz);
        dummy.rotation.set(rr(-0.04, 0.04), rr(0, TWO_PI), rr(-0.04, 0.04));
        dummy.scale.set(sc, sc * rr(0.90, 1.12), sc);
        dummy.updateMatrix();
        logMesh.setMatrixAt(idx, dummy.matrix);
        logMesh.setColorAt(idx, colTmp.setHex(0xffffff).offsetHSL(0, 0, rr(-0.04, 0.04)));
        lgTileOf[idx * 2] = l.x; lgTileOf[idx * 2 + 1] = l.y;
      });
      logMesh.instanceColor.needsUpdate = true;
      this.scene.add(logMesh);
      this._veg.push({
        meshes: [logMesh],
        tileOf: lgTileOf,
        base: [logMesh.instanceMatrix.array.slice()],
      });
    }
  }

  /** Wave 9：轻量池化高山缥缈云雾微粒层（~30 缕柔雾环绕已探索高峰 y=2.4..4.2，复用共享贴图零显存新增，严格受迷雾隐匿） */
  buildMountainMist() {
    const peaks = [];
    const ridges = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      const t = this.type[x][y];
      if (t === 'mountain') {
        peaks.push({ tx: x, ty: y, h: this.tileH?.[x]?.[y] ?? 2.0 });
      } else if (t === 'forest') {
        ridges.push({ tx: x, ty: y, h: this.tileH?.[x]?.[y] ?? 0.4 });
      }
    }
    this._mountainMistAnchors = [];
    // 优先选取最高且空间分布舒展的群峰锚点；极少数无山脉平坦随机种子平滑回退至最高林岭
    const pool = peaks.length ? peaks : ridges;
    if (!pool.length) { this._mountainMistPoints = null; return; }
    pool.sort((a, b) => b.h - a.h);
    const anchors = [];
    for (const pk of pool) {
      if (anchors.length >= 14) break;
      if (anchors.every(a => Math.hypot(a.tx - pk.tx, a.ty - pk.ty) >= 2.2)) {
        anchors.push(pk);
      }
    }
    if (!anchors.length) anchors.push(pool[0]);
    this._mountainMistAnchors = anchors;

    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const isAshen = scDef.biome === 'ashen';
    const isHighland = scDef.biome === 'highland';
    const bx = this.bossPos ? this.bossPos.x : -999;
    const by = this.bossPos ? this.bossPos.y : -999;

    const N = 30;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const alpha = new Float32Array(N);
    const meta = [];
    for (let i = 0; i < N; i++) {
      const anc = anchors[i % anchors.length];
      const w = this.tileWorld(anc.tx, anc.ty);
      const isVolc = isAshen || (this.bossPos && Math.hypot(anc.tx - bx, anc.ty - by) <= 7.5);
      const baseY = clamp(w.y + rand(0.95, 1.85), 2.45, 4.10);
      const rC = isVolc ? 0.72 : (isHighland ? 0.90 : 0.94);
      const gC = isVolc ? 0.64 : (isHighland ? 0.95 : 0.96);
      const bC = isVolc ? 0.62 : 1.00;
      meta.push({
        tx: anc.tx, ty: anc.ty,
        cx: w.x + rand(-0.65, 0.65),
        cy: baseY,
        cz: w.z + rand(-0.65, 0.65),
        rx: rand(0.75, 1.55),
        rz: rand(0.55, 1.25),
        phase: rand(0, Math.PI * 2),
        speed: rand(0.14, 0.28) * (i % 2 === 0 ? 1 : -1),
        baseSize: rand(2.05, 3.05),
        maxAlpha: isVolc ? rand(0.20, 0.28) : (isHighland ? rand(0.26, 0.36) : rand(0.22, 0.32)),
      });
      pos[i * 3] = w.x;
      pos[i * 3 + 1] = -30;
      pos[i * 3 + 2] = w.z;
      col[i * 3] = rC;
      col[i * 3 + 1] = gC;
      col[i * 3 + 2] = bC;
      size[i] = 1.8;
      alpha[i] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTex: { value: makeSoftParticleTexture() }, // 复用共享柔光粒子贴图，零显存新增
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
        uTint: { value: new THREE.Color(0xffffff) },
      },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          float camDist = max(-mvPosition.z, 0.001);
          // Wave 66：极限拉近 (minDist=8) 贴近雪峰时柔和近距渐隐，杜绝山岚贴片近裁剪突变
          float nearFade = smoothstep(2.4, 7.2, camDist);
          vAlpha = aAlpha * nearFade;
          gl_PointSize = clamp((aSize * 320.0 * uPixelRatio) / max(camDist, 1.0), 0.0, 108.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        uniform vec3 uTint;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.003) discard;
          // 扁平舒展云带包络（呈水平飘逸山岚丝缕状，而非生硬圆点）
          vec2 p = (gl_PointCoord - 0.5) * vec2(1.0, 1.75);
          float r2 = dot(p, p);
          if (r2 >= 0.25) discard;
          vec2 uv = clamp(p + 0.5, 0.0, 1.0);
          float texA = texture2D(uTex, uv).a;
          float soft = smoothstep(0.25, 0.015, r2);
          float a = texA * soft * vAlpha;
          if (a <= 0.003) discard;
          gl_FragColor = vec4(vColor * uTint, a);
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 6;
    pts.userData.meta = meta;
    this.scene.add(pts);
    this._mountainMistPoints = pts;
  }

  /** Wave 18：已探索雪顶高山山脊飘雪霜晶微粒池（复用共享 makeSoftParticleTexture -> +0 贴图，逐粒子迷雾掩膜严守 snowLeak = 0） */
  buildAlpineSnowFlurry() {
    this._alpineSnowPoints = null;
    this._alpineSnowAnchors = [];
    const pool = (this._mountainMistAnchors && this._mountainMistAnchors.length) ? this._mountainMistAnchors : [];
    if (!pool.length) return;
    const anchors = pool.slice(0, 12);
    this._alpineSnowAnchors = anchors;

    const isAshen = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome === 'ashen';
    const N = 28;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const alpha = new Float32Array(N);
    const meta = [];
    for (let i = 0; i < N; i++) {
      const anc = anchors[i % anchors.length];
      const w = this.tileWorld(anc.tx, anc.ty);
      const isIce = i % 2 === 0;
      const rC = isAshen ? 0.86 : (isIce ? 0.94 : 0.80);
      const gC = isAshen ? 0.80 : (isIce ? 0.98 : 0.92);
      const bC = isAshen ? 0.78 : 1.00;
      meta.push({
        tx: anc.tx, ty: anc.ty,
        cx: w.x + rand(-0.65, 0.65),
        baseY: Math.max(2.35, w.y + rand(1.15, 2.35)),
        cz: w.z + rand(-0.65, 0.65),
        driftR: rand(0.65, 1.45),
        phase: rand(0, 1),
        speed: rand(0.22, 0.36),
        baseSize: rand(0.32, 0.56),
        maxAlpha: rand(0.34, 0.56),
      });
      pos[i * 3] = w.x; pos[i * 3 + 1] = -30; pos[i * 3 + 2] = w.z;
      col[i * 3] = rC; col[i * 3 + 1] = gC; col[i * 3 + 2] = bC;
      size[i] = 0.42;
      alpha[i] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTex: { value: makeSoftParticleTexture() }, // 复用共享柔光粒子贴图 -> +0 贴图
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
        uTint: { value: (this._alpineFlurryTint ? this._alpineFlurryTint.clone() : new THREE.Color(0xffffff)) },
      },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((aSize * 185.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 0.0, 22.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        uniform vec3 uTint;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.004) discard;
          float texA = texture2D(uTex, gl_PointCoord).a;
          float a = texA * vAlpha;
          if (a <= 0.004) discard;
          gl_FragColor = vec4(vColor * uTint, a);
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 7;
    pts.userData.meta = meta;
    this.scene.add(pts);
    this._alpineSnowPoints = pts;
  }

  /** Wave 14：东北黑龙火山域升腾余烬喷口火花微粒池（复用共享 makeSoftParticleTexture -> +0 贴图，逐粒子迷雾掩膜严守 ventLeak = 0，黄昏与夜间炽热增辉） */
  buildVolcanicEmberVents() {
    this._volcanicVentPoints = null;
    this._volcanicVentAnchors = [];
    const anchors = [];
    const seen = new Set();
    const pushAnchor = (tx, ty) => {
      if (!this.inBounds(tx, ty) || this.type?.[tx]?.[ty] === 'water') return;
      const k = `${tx},${ty}`;
      if (seen.has(k)) return;
      seen.add(k);
      anchors.push({ tx, ty });
    };
    if (this.bossPos) pushAnchor(this.bossPos.x, this.bossPos.y);
    for (const sp of (this._storySpires || [])) pushAnchor(sp.x, sp.y);
    if (this.bossPos) {
      const bx = this.bossPos.x, by = this.bossPos.y;
      for (let r = 1; r <= 6 && anchors.length < 10; r++) {
        for (let dx = -r; dx <= r && anchors.length < 10; dx++) {
          for (let dy = -r; dy <= r && anchors.length < 10; dy++) {
            const tx = bx + dx, ty = by + dy;
            if (!this.inBounds(tx, ty)) continue;
            if (this.type[tx][ty] === 'water') continue;
            if (anchors.every(a => Math.hypot(a.tx - tx, a.ty - ty) >= 1.8)) {
              pushAnchor(tx, ty);
            }
          }
        }
      }
    }
    if (!anchors.length) return;
    this._volcanicVentAnchors = anchors;

    const N = 36;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const alpha = new Float32Array(N);
    const meta = [];
    const palette = [
      [1.00, 0.46, 0.14], // 熔岩烈橙火花
      [1.00, 0.78, 0.28], // 炽金火星
      [0.94, 0.30, 0.10], // 赤红火山热烟
    ];
    for (let i = 0; i < N; i++) {
      const anc = anchors[i % anchors.length];
      const w = this.tileWorld(anc.tx, anc.ty);
      const isPlume = i % 3 === 2;
      const c = palette[i % palette.length];
      meta.push({
        tx: anc.tx, ty: anc.ty,
        cx: w.x + rand(-0.55, 0.55),
        baseY: w.y + 0.18,
        cz: w.z + rand(-0.55, 0.55),
        rise: isPlume ? rand(1.9, 2.8) : rand(2.3, 3.6),
        swirlR: isPlume ? rand(0.18, 0.38) : rand(0.28, 0.62),
        phase: rand(0, 1),
        speed: isPlume ? rand(0.20, 0.32) : rand(0.30, 0.48),
        baseSize: isPlume ? rand(1.25, 1.85) : rand(0.42, 0.74),
        maxAlpha: isPlume ? rand(0.24, 0.34) : rand(0.55, 0.80),
        isPlume,
      });
      pos[i * 3] = w.x;
      pos[i * 3 + 1] = -30;
      pos[i * 3 + 2] = w.z;
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      size[i] = 0.6;
      alpha[i] = 0;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTex: { value: makeSoftParticleTexture() }, // 复用共享柔光粒子贴图 -> +0 贴图
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
      },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aAlpha;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((aSize * 210.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 0.0, 56.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          if (vAlpha <= 0.004) discard;
          float texA = texture2D(uTex, gl_PointCoord).a;
          float a = texA * vAlpha;
          if (a <= 0.004) discard;
          gl_FragColor = vec4(vColor, a);
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 7;
    pts.userData.meta = meta;
    this.scene.add(pts);
    this._volcanicVentPoints = pts;
  }

  /** Wave 16：已探索密林树冠间轻柔飘落的林荫落叶与日光斑点微粒池（复用共享 makeSoftParticleTexture -> +0 贴图，逐粒子迷雾掩膜严守 leafLeak = 0） */
  buildWoodlandLeaves() {
    this._woodlandLeafPoints = null;
    this._woodlandLeafAnchors = [];
    const bx = this.bossPos ? this.bossPos.x : -999;
    const by = this.bossPos ? this.bossPos.y : -999;
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';

    const cand = [];
    const fallback = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      const t = this.type[x][y];
      if (t === 'forest' && (isAshen || Math.hypot(x - bx, y - by) > 5.5)) {
        cand.push({ tx: x, ty: y });
      } else if (t === 'grass' && Math.hypot(x - bx, y - by) > 6.5) {
        fallback.push({ tx: x, ty: y });
      }
    }
    const pool = cand.length ? cand : fallback;
    if (!pool.length) return;
    const anchors = [];
    for (const p of pool) {
      if (anchors.length >= 16) break;
      if (anchors.every(a => Math.hypot(a.tx - p.tx, a.ty - p.ty) >= 2.3)) {
        anchors.push(p);
      }
    }
    if (!anchors.length) anchors.push(pool[0]);
    this._woodlandLeafAnchors = anchors;

    const palette = isAshen
      ? [[0.84, 0.62, 0.36], [0.92, 0.72, 0.40], [0.74, 0.50, 0.30]]
      : isHighland
        ? [[0.46, 0.80, 0.58], [0.86, 0.94, 1.00], [0.95, 0.84, 0.48]]
        : [[0.56, 0.88, 0.44], [0.96, 0.82, 0.34], [0.74, 0.94, 0.48]];

    const N = 32;
    const pos = new Float32Array(N * 3);
    const col = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const alpha = new Float32Array(N);
    const rot = new Float32Array(N);
    const meta = [];
    for (let i = 0; i < N; i++) {
      const anc = anchors[i % anchors.length];
      const w = this.tileWorld(anc.tx, anc.ty);
      const c = palette[i % palette.length];
      meta.push({
        tx: anc.tx, ty: anc.ty,
        cx: w.x + rand(-0.75, 0.75),
        baseY: w.y + 0.14,
        topY: w.y + rand(2.2, 3.3),
        cz: w.z + rand(-0.75, 0.75),
        swayX: rand(0.35, 0.75),
        swayZ: rand(0.25, 0.60),
        phase: rand(0, 1),
        speed: rand(0.14, 0.24),
        spinSpd: rand(1.4, 2.8) * (i % 2 ? 1 : -1),
        baseSize: rand(0.36, 0.56),
        maxAlpha: rand(0.54, 0.78),
      });
      pos[i * 3] = w.x; pos[i * 3 + 1] = -30; pos[i * 3 + 2] = w.z;
      col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2];
      size[i] = 0.45;
      alpha[i] = 0;
      rot[i] = rand(0, Math.PI * 2);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alpha, 1));
    geo.setAttribute('aRot', new THREE.BufferAttribute(rot, 1));

    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTex: { value: makeSoftParticleTexture() }, // 复用共享粒子贴图 -> +0 贴图
        uPixelRatio: { value: Math.min(typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1, 2) },
      },
      vertexShader: /* glsl */`
        attribute float aSize;
        attribute float aAlpha;
        attribute float aRot;
        attribute vec3 aColor;
        uniform float uPixelRatio;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vRot;
        void main() {
          vColor = aColor;
          vAlpha = aAlpha;
          vRot = aRot;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp((aSize * 195.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 0.0, 26.0);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vRot;
        void main() {
          if (vAlpha <= 0.004) discard;
          vec2 p = gl_PointCoord - 0.5;
          float cs = cos(vRot), sn = sin(vRot);
          vec2 rp = vec2(p.x * cs - p.y * sn, p.x * sn + p.y * cs);
          // 轻盈修长叶片/林间光斑轮廓
          vec2 lp = vec2(rp.x * 1.15, rp.y * 2.15);
          if (dot(lp, lp) >= 0.24) discard;
          float texA = texture2D(uTex, clamp(lp + 0.5, 0.0, 1.0)).a;
          float a = texA * vAlpha;
          if (a <= 0.004) discard;
          gl_FragColor = vec4(vColor, a);
        }
      `,
    });

    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 6;
    pts.userData.meta = meta;
    this.scene.add(pts);
    this._woodlandLeafPoints = pts;
  }

  /** Wave 16：东北火山岩峰与黑龙巢穴基座脉冲熔岩底辉（100% 注册进 _veg 归属火山陆格 + 复用预热共享 _magmaHaloGeo 与 makeSoftParticleTexture -> +0/+0 GPU，严守 magmaLeak = 0） */
  buildVolcanicMagmaUnderglow() {
    this._veg = this._veg || [];
    this._magmaHaloMesh = null;
    this._magmaHaloMat = null;
    this._magmaHaloTiles = [];
    const spots = [];
    const seen = new Set();
    const addSpot = (x, y, scale) => {
      if (!this.inBounds(x, y) || this.type?.[x]?.[y] === 'water') return;
      const k = key(x, y);
      if (seen.has(k)) return;
      seen.add(k);
      spots.push({ x, y, scale });
    };
    if (this.bossPos) addSpot(this.bossPos.x, this.bossPos.y, 1.38);
    for (const sp of (this._storySpires || [])) addSpot(sp.x, sp.y, rand(0.86, 1.12));
    if (this.bossPos) {
      const bx = this.bossPos.x, by = this.bossPos.y;
      for (let r = 1; r <= 7 && spots.length < 9; r++) {
        for (let dx = -r; dx <= r && spots.length < 9; dx++) {
          for (let dy = -r; dy <= r && spots.length < 9; dy++) {
            const tx = bx + dx, ty = by + dy;
            if (!this.inBounds(tx, ty) || this.type[tx][ty] === 'water') continue;
            if (spots.every(s => Math.hypot(s.x - tx, s.y - ty) >= 1.9)) {
              addSpot(tx, ty, rand(0.84, 1.08));
            }
          }
        }
      }
    }
    if (!spots.length) return;
    if (!this._magmaHaloGeo) this._prewarmSharedEffectGeos();
    const nM = spots.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTex: { value: makeSoftParticleTexture() }, // 复用共享柔光粒子贴图 -> +0 贴图
        uTime: { value: 0 },
        uDuskGlow: { value: 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(orig.xz, vec2(41.3, 83.7))) * 43758.5453);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        uniform float uTime;
        uniform float uDuskGlow;
        uniform float uNightAmt;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          if (vAlive < 0.5) discard;
          float texA = texture2D(uTex, vUv).a;
          if (texA <= 0.01) discard;
          float d = length((vUv - 0.5) * 2.0);
          float pulse = 0.80 + 0.20 * sin(uTime * 2.4 + vPhase * 6.283);
          float intensity = (0.24 + uDuskGlow * 0.52) * pulse;
          vec3 coreCol = vec3(1.00, 0.56, 0.16);
          vec3 outerCol = vec3(0.92, 0.18, 0.06);
          vec3 col = mix(coreCol, outerCol, smoothstep(0.10, 0.82, d));
          float alpha = clamp(texA * intensity, 0.0, 0.82);
          if (alpha <= 0.006) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.InstancedMesh(this._magmaHaloGeo, mat, nM);
    mesh.renderOrder = 4;
    const dummy = new THREE.Object3D();
    const mTileOf = new Int32Array(nM * 2);
    spots.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      dummy.position.set(w.x, w.y + 0.06, w.z);
      dummy.rotation.set(0, rand(0, Math.PI * 2), 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mTileOf[idx * 2] = s.x; mTileOf[idx * 2 + 1] = s.y;
    });
    this.scene.add(mesh);
    this._magmaHaloMesh = mesh;
    this._magmaHaloMat = mat;
    this._magmaHaloTiles = spots;
    this._veg.push({
      meshes: [mesh],
      tileOf: mTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 26：龙域/灰烬火山干燥地面炽热熔岩裂隙贴花（100% 复用预热共享 _magmaFissureGeo，recvShadow=false, depthWrite=false，100% 注册进 _veg 避让水域/驿道/地标/城堡，严守 unreg=0, mis=0, waterMax=0 与黄昏/夜间辉光增强） */
  buildDragonMagmaFissures() {
    this._veg = this._veg || [];
    this._magmaFissureMesh = null;
    this._magmaFissureMat = null;
    this._magmaFissureTiles = [];
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const isAshen = scDef.biome === 'ashen';
    const bx = this.bossPos ? this.bossPos.x : -999;
    const by = this.bossPos ? this.bossPos.y : -999;
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const isSafeDryTile = (x, y, allowShore = false) => {
      if (!this.inBounds(x, y) || this.type?.[x]?.[y] !== 'grass') return false;
      const k = key(x, y);
      if (this.pathTiles?.has(k) || this.objects?.has(k)) return false;
      if (this.startPos && Math.hypot(x - this.startPos.x, y - this.startPos.y) < 2.2) return false;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 2.2) return false;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 2.2) return false;
      if (this.bossPos && Math.hypot(x - bx, y - by) < 0.95) return false;
      let waterAdj = 0;
      for (const [dx, dy] of card4) {
        if (!this.inBounds(x + dx, y + dy) || this.type[x + dx][y + dy] === 'water') waterAdj++;
      }
      if (!allowShore && waterAdj > 0) return false;
      if (allowShore && waterAdj > 2) return false;
      return true;
    };

    const makeSpot = (x, y, scaleMin, scaleMax) => {
      let wxOff = 0, wzOff = 0, waterAdj = 0;
      for (const [dx, dy] of card4) {
        if (!this.inBounds(x + dx, y + dy) || this.type[x + dx][y + dy] === 'water') {
          wxOff -= dx * 0.30;
          wzOff -= dy * 0.30;
          waterAdj++;
        }
      }
      const scMul = waterAdj > 0 ? 0.78 : 1.0;
      return { x, y, wxOff, wzOff, scale: rand(scaleMin, scaleMax) * scMul, yaw: rand(0, Math.PI * 2) };
    };

    const spots = [];
    // 1) 优先环绕黑龙巢穴焦土龙域 (1.0 <= dBoss <= 6.8) 布置 8..16 处分叉炽热地表熔岩裂隙（近岸陆格自动微向内陆收缩，零海面悬空）
    if (this.bossPos) {
      const domainCands = [];
      for (let x = Math.max(2, bx - 7); x <= Math.min(MW - 3, bx + 7); x++) {
        for (let y = Math.max(2, by - 7); y <= Math.min(MH - 3, by + 7); y++) {
          const d = Math.hypot(x - bx, y - by);
          if (d < 1.0 || d > 6.8) continue;
          if (!isSafeDryTile(x, y, true)) continue;
          let waterAdj = 0;
          for (const [dx, dy] of card4) {
            if (!this.inBounds(x + dx, y + dy) || this.type[x + dx][y + dy] === 'water') waterAdj++;
          }
          domainCands.push({ x, y, d, waterAdj, h: ((x * 37 + y * 73) % 100) / 100 });
        }
      }
      // 内陆格优先于岛缘格，兼顾环绕巢穴的均衡分布
      domainCands.sort((a, b) => (a.waterAdj - b.waterAdj) * 2.2 + (a.d - b.d) + (a.h - b.h) * 1.1);
      for (const c of domainCands) {
        if (spots.length >= 16) break;
        if (spots.every(s => Math.hypot(s.x - c.x, s.y - c.y) >= 1.24)) {
          spots.push(makeSpot(c.x, c.y, 0.84, 1.12));
        }
      }
    }
    // 2) 灰烬焦土剧本额外在干燥焦原散落至多 8 处熔岩地缝，凸显火山盆地张力
    if (isAshen && spots.length < 24) {
      for (let x = 3; x < MW - 3 && spots.length < 24; x++) {
        for (let y = 3; y < MH - 3 && spots.length < 24; y++) {
          if (((x * 19 + y * 43) % 11) !== 0) continue;
          if (!isSafeDryTile(x, y, false)) continue;
          if (spots.every(s => Math.hypot(s.x - x, s.y - y) >= 3.2)) {
            spots.push(makeSpot(x, y, 0.80, 1.06));
          }
        }
      }
    }
    if (!spots.length) return;
    if (!this._magmaFissureGeo) this._prewarmSharedEffectGeos();
    const nF = spots.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uDuskGlow: { value: 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        varying float vSeed;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vSeed = fract(sin(dot(orig.xz, vec2(61.7, 113.3))) * 43758.5453);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            vSeed = 0.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDuskGlow;
        uniform float uNightAmt;
        varying vec2 vUv;
        varying float vAlive;
        varying float vSeed;

        float segDist(vec2 p, vec2 a, vec2 b) {
          vec2 pa = p - a, ba = b - a;
          float h = clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0);
          return length(pa - ba * h);
        }

        void main() {
          if (vAlive < 0.5) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r > 0.94) discard;
          // 自然不对称火山断层裂谷（折线主裂隙 + 单侧偏心 Y 字分叉 + 细微末梢支纹，杜绝四向旋转对称）
          vec2 w = p + vec2(
            sin(p.y * 9.2 + vSeed * 6.283) * 0.052 + sin(p.y * 19.0 - vSeed * 11.0) * 0.018,
            cos(p.x * 8.4 + vSeed * 9.420) * 0.064 + cos(p.x * 17.5 + vSeed * 5.0) * 0.022
          );
          float dSeg1 = segDist(w, vec2(-0.76, -0.14), vec2(-0.14, 0.08));
          float dSeg2 = segDist(w, vec2(-0.14, 0.08), vec2(0.32, -0.06));
          float dSeg3 = segDist(w, vec2(0.32, -0.06), vec2(0.76, 0.12));
          float dMain = min(dSeg1, min(dSeg2, dSeg3));
          float dFork = segDist(w, vec2(-0.12, 0.08), vec2(0.26, 0.52)) * 1.24;
          float dHair = segDist(w, vec2(0.32, -0.06), vec2(0.56, -0.38)) * 1.55;
          float dCrack = min(dMain, min(dFork, dHair));

          float radialFade = 1.0 - smoothstep(0.52, 0.92, r);
          // Wave 54：龙域/焦土熔岩裂隙双谐波地热脉动与黄昏/静夜炽橙暖辉共振（+0/+0 GPU，100% _veg）
          float pulse = 0.78 + 0.14 * sin(uTime * 2.15 + vSeed * 6.283 + p.x * 3.4)
                             + 0.08 * sin(uTime * 4.35 - vSeed * 4.1 + p.y * 5.0);
          float dg = clamp(uDuskGlow, 0.0, 1.0);
          float nt = clamp(uNightAmt, 0.0, 1.0);
          float duskBoost = mix(0.86, 1.48, dg) + nt * 0.24;

          float core = exp(-pow(dCrack / 0.032, 2.0));
          float ember = exp(-pow(dCrack / 0.105, 2.0));
          float emberRim = exp(-pow(dCrack / 0.21, 2.0)) * (0.16 + 0.34 * dg + 0.16 * nt);
          float charLip = exp(-pow((dCrack - 0.050) / 0.040, 2.0)) * 0.62;

          vec3 charCol = vec3(0.10, 0.045, 0.035);
          vec3 crimson = vec3(0.95, 0.24, 0.06);
          vec3 molten  = vec3(1.00, 0.74, 0.22);
          float heat = clamp((core * 0.96 + ember * 0.56 + emberRim * 0.55) * pulse * duskBoost, 0.0, 1.45);
          vec3 glowCol = mix(crimson, molten, clamp(core * 0.92 + dg * 0.24 + nt * 0.10, 0.0, 1.0));
          float glowMask = clamp(ember * 0.92 + emberRim * 0.62, 0.0, 1.0);
          vec3 col = mix(charCol, glowCol * (0.86 + 0.38 * duskBoost), clamp(glowMask * 1.15, 0.0, 1.0));
          float alpha = clamp((charLip * (1.0 - core * 0.7) + heat * 0.80) * radialFade, 0.0, 0.94);
          if (alpha <= 0.015) discard;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.InstancedMesh(this._magmaFissureGeo, mat, nF);
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const nrm = new THREE.Vector3();
    const qSlope = new THREE.Quaternion();
    const qYaw = new THREE.Quaternion();
    const fTileOf = new Int32Array(nF * 2);
    spots.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      const px = w.x + (s.wxOff || 0), pz = w.z + (s.wzOff || 0);
      const fx = clamp(px / TILE + MW / 2, 0.2, MW - 0.2);
      const fz = clamp(pz / TILE + MH / 2, 0.2, MH - 0.2);
      const step = 0.28;
      const hL = this.sampleVh(fx - step, fz), hR = this.sampleVh(fx + step, fz);
      const hU = this.sampleVh(fx, fz - step), hD = this.sampleVh(fx, fz + step);
      const gy = Math.max(w.y, this.sampleVh(fx, fz));
      nrm.set(hL - hR, step * 2 * TILE, hU - hD).normalize();
      qSlope.setFromUnitVectors(up, nrm);
      qYaw.setFromAxisAngle(up, s.yaw);
      dummy.position.set(px, gy + 0.058, pz);
      dummy.quaternion.copy(qSlope).multiply(qYaw);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      fTileOf[idx * 2] = s.x; fTileOf[idx * 2 + 1] = s.y;
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
    this._magmaFissureMesh = mesh;
    this._magmaFissureMat = mat;
    this._magmaFissureTiles = spots;
    this._veg.push({
      meshes: [mesh],
      tileOf: fTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });

    // Wave 44：龙域/灰烬火山裂隙升腾炽热火星（每处熔岩裂隙 2 枚螺旋飘升余烬，100% 复用共享 _sparkleDiscGeo -> +0/+0 GPU，100% 注册进 _veg 归属干燥陆格严守零透雾与水格 alpha=0）
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const embersPerFissure = 2;
    const nEm = nF * embersPerFissure;
    const emMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: this.time || 0 },
        uDuskGlow: { value: clamp(this._duskGlow ?? 0, 0, 1) },
        uNightAmt: { value: clamp(this._nightStarK ?? 0, 0, 1) },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vFade;
        varying float vHot;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 basePos = instanceMatrix[3].xyz;
            float seed = fract(sin(dot(basePos.xz, vec2(73.13, 127.71)) + float(gl_InstanceID) * 19.37) * 43758.5453);
            float cyc = fract(uTime * (0.24 + seed * 0.14) + seed);
            float ang = uTime * (1.55 + seed * 0.9) + seed * 6.28318;
            float driftR = (0.14 + cyc * 0.36) * (0.75 + 0.25 * sin(seed * 23.0));
            vec3 worldCenter = basePos + vec3(cos(ang) * driftR, 0.10 + cyc * 2.35, sin(ang) * driftR);
            vFade = sin(cyc * 3.14159265) * (1.0 - cyc * 0.28);
            vHot = 0.5 + 0.5 * sin(uTime * 6.2 + seed * 19.0);
            float sz = instScale * (0.78 + 0.32 * vHot) * (1.0 - cyc * 0.35);
            vec4 mvCenter = viewMatrix * vec4(worldCenter, 1.0);
            vec2 corner = (uv - 0.5) * 2.0 * sz;
            mvCenter.xy += corner;
            gl_Position = projectionMatrix * mvCenter;
          #else
            vAlive = 1.0;
            vFade = 1.0;
            vHot = 0.6;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uDuskGlow;
        varying vec2 vUv;
        varying float vAlive;
        varying float vFade;
        varying float vHot;
        void main() {
          if (vAlive < 0.5 || vFade <= 0.01) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float core = exp(-r2 * 5.8);
          float halo = exp(-r2 * 2.1) * 0.52;
          float duskMul = mix(0.88, 1.24, clamp(uDuskGlow, 0.0, 1.0));
          float alpha = clamp((core * 0.92 + halo) * smoothstep(1.0, 0.16, r2) * vFade * duskMul, 0.0, 0.92);
          if (alpha <= 0.01) discard;
          vec3 emberRim = vec3(1.00, 0.32, 0.06);
          vec3 emberCore = vec3(1.00, 0.88, 0.38);
          vec3 col = mix(emberRim, emberCore, clamp(core * 0.85 + vHot * 0.25, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    emMat.userData.dragonEmberDrift = true;
    const emMesh = new THREE.InstancedMesh(this._sparkleDiscGeo, emMat, nEm);
    emMesh.castShadow = false;
    emMesh.receiveShadow = false;
    emMesh.frustumCulled = false;
    emMesh.renderOrder = 5;
    const eTileOf = new Int32Array(nEm * 2);
    let ei = 0;
    spots.forEach((s) => {
      const w = this.tileWorld(s.x, s.y);
      const px = w.x + (s.wxOff || 0), pz = w.z + (s.wzOff || 0);
      const fx = clamp(px / TILE + MW / 2, 0.2, MW - 0.2);
      const fz = clamp(pz / TILE + MH / 2, 0.2, MH - 0.2);
      const gy = Math.max(w.y, this.sampleVh(fx, fz));
      for (let k = 0; k < embersPerFissure; k++) {
        const jx = (k === 0 ? -0.18 : 0.20) * (s.scale || 1);
        const jz = (k === 0 ? 0.16 : -0.18) * (s.scale || 1);
        dummy.position.set(px + jx, gy + 0.10, pz + jz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(k === 0 ? 0.20 : 0.15);
        dummy.updateMatrix();
        emMesh.setMatrixAt(ei, dummy.matrix);
        eTileOf[ei * 2] = s.x;
        eTileOf[ei * 2 + 1] = s.y;
        ei++;
      }
    });
    emMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(emMesh);
    this._dragonEmberMesh = emMesh;
    this._dragonEmberMat = emMat;
    this._dragonEmberCount = nEm;
    this._veg.push({
      meshes: [emMesh],
      tileOf: eTileOf,
      base: [emMesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 17：黄昏与静夜码头渔灯/海岸灯塔海面暖金倒影波光（复用预热共享 _waterReflGeo 与 makeSoftParticleTexture -> +0/+0 GPU，100% 注册进 _veg 归属临岸陆格，严守 waterMax = 0 与 reflLeak = 0） */
  buildHarborLanternReflections() {
    this._veg = this._veg || [];
    this._waterReflMesh = null;
    this._waterReflMat = null;
    this._waterReflTiles = [];
    const sites = [];
    const WATER_Y = -0.52;

    // 1) 海岸木码头前端渔灯倒影（紧贴码头灯臂正下方水面）
    for (const p of (this._coastalPierTiles || [])) {
      const w = this.tileWorld(p.x, p.y);
      const rotY = Math.atan2(p.dx, p.dy);
      const bx = w.x + p.dx * 0.42;
      const bz = w.z + p.dy * 0.42;
      const lx = -0.15, lz = 1.82;
      const sinR = Math.sin(rotY), cosR = Math.cos(rotY);
      sites.push({
        tx: p.x, ty: p.y,
        x: bx + lx * cosR + lz * sinR,
        y: WATER_Y + 0.036,
        z: bz - lx * sinR + lz * cosR,
        rotY,
        scale: 1.0,
      });
    }
    // 2) 海岸星辰灯塔近岸海面灯室倒影
    const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const o of this.objects.values()) {
      if (o.kind !== 'landmark' || o.data?.landmark !== 'lighthouse') continue;
      let seaDir = null;
      for (const [dx, dy] of card4) {
        if (this.type?.[o.x + dx]?.[o.y + dy] === 'water') { seaDir = [dx, dy]; break; }
      }
      if (!seaDir) continue;
      const w = this.tileWorld(o.x, o.y);
      const rotY = Math.atan2(seaDir[0], seaDir[1]);
      sites.push({
        tx: o.x, ty: o.y,
        x: w.x + seaDir[0] * 1.85,
        y: WATER_Y + 0.040,
        z: w.z + seaDir[1] * 1.85,
        rotY,
        scale: 1.45,
      });
    }
    if (!sites.length) return;
    if (!this._waterReflGeo) this._prewarmSharedEffectGeos();
    const nR = sites.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTex: { value: makeSoftParticleTexture() }, // 复用共享粒子贴图 -> +0 贴图
        uTime: { value: 0 },
        uDuskGlow: { value: 0 },
        uShimmerRes: { value: 1.0 },
        uCamAzim: { value: 0.0 },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vFlick;
        varying float vWarmth;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(orig.xz, vec2(53.1, 79.3))) * 43758.5453);
            float ph = vPhase * 6.28318;
            float wave = sin(uTime * 4.7 + ph) * 0.55
                       + sin(uTime * 8.3 + ph * 1.61) * 0.30
                       + cos(uTime * 12.9 - ph * 2.09) * 0.15;
            vFlick = 1.0 + wave * 0.095;
            vWarmth = 0.5 + 0.5 * wave;
            vec3 scaledPos = vec3(position.x * (1.0 + wave * 0.045), position.y, position.z);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(scaledPos, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            vFlick = 1.0;
            vWarmth = 0.5;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform sampler2D uTex;
        uniform float uTime;
        uniform float uDuskGlow;
        uniform float uShimmerRes;
        uniform float uCamAzim;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vFlick;
        varying float vWarmth;
        void main() {
          if (vAlive < 0.5 || uDuskGlow <= 0.01) discard;
          // Wave 38/53：随波横向荡漾的水面渔灯倒影碎金带，与码头挂灯共享三谐波异步烛火暖光微颤，并于午夜与穹顶星光和镜头环绕共振（正午严守归零）
          float waveShift = sin(vUv.y * 26.0 - uTime * 3.6 + vPhase * 6.283 + uCamAzim * 1.1) * 0.075;
          vec2 suv = clamp(vec2(vUv.x + waveShift, vUv.y), 0.0, 1.0);
          float texA = texture2D(uTex, suv).a;
          float ripple = 0.58 + 0.42 * sin(vUv.y * 34.0 - uTime * 4.4 + vPhase * 12.56 + uCamAzim * 0.7);
          float alpha = clamp(texA * ripple * vFlick * uDuskGlow * clamp(uShimmerRes, 0.86, 1.22) * 0.66, 0.0, 0.76);
          if (alpha <= 0.008) discard;
          vec3 goldCore = vec3(1.00, 0.90, 0.50);
          vec3 amberEdge = vec3(0.98, 0.56, 0.18);
          vec3 col = mix(amberEdge, goldCore, clamp(texA * ripple * 0.78 + vWarmth * 0.28, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    mat.userData.perLanternFlicker = true;
    const mesh = new THREE.InstancedMesh(this._waterReflGeo, mat, nR);
    mesh.renderOrder = 4;
    mesh.visible = false; // 正午零绘制，入暮/入夜自动显影
    const dummy = new THREE.Object3D();
    const rTileOf = new Int32Array(nR * 2);
    sites.forEach((s, idx) => {
      dummy.position.set(s.x, s.y, s.z);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      rTileOf[idx * 2] = s.tx; rTileOf[idx * 2 + 1] = s.ty;
    });
    this.scene.add(mesh);
    this._waterReflMesh = mesh;
    this._waterReflMat = mat;
    this._waterReflTiles = sites;
    this._veg.push({
      meshes: [mesh],
      tileOf: rTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 40：资源矿场（伐木场暖炉琥珀 / 矿石坑熔炉赤橙 / 金矿脉璀璨金辉）黄昏与夜间炉火微光与矿脉星尘（100% 复用预热共享 _sparkleDiscGeo 且全注册进 _veg -> +0/+0 GPU，零透雾） */
  buildMineHearthShimmers() {
    this._veg = this._veg || [];
    this._mineHearthMesh = null;
    this._mineHearthMat = null;
    this._mineHearthCount = 0;
    const mines = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'mine') continue;
      mines.push({ x: o.x, y: o.y, kind: o.data?.mine || 'gold' });
    }
    if (!mines.length) return;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();

    const nM = mines.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uDuskGlow: { value: 0 },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vFlick;
        varying vec3 vCol;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(orig.xz, vec2(61.3, 97.1))) * 43758.5453) * 6.28318;
            float wave = sin(uTime * 4.2 + vPhase) * 0.55
                       + sin(uTime * 7.6 + vPhase * 1.63) * 0.30
                       + cos(uTime * 11.8 - vPhase * 2.1) * 0.15;
            vFlick = 1.0 + wave * 0.11;
            float radSc = 1.0 + wave * 0.045;
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(1.0, 0.76, 0.28);
            #endif
            vec3 p = vec3(position.x * radSc, position.y, position.z * radSc);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            vFlick = 1.0;
            vCol = vec3(1.0, 0.76, 0.28);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDuskGlow;
        uniform float uNightAmt;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vFlick;
        varying vec3 vCol;
        void main() {
          if (vAlive < 0.5) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float rimFade = smoothstep(1.0, 0.18, r2);
          // 柔和炉火/金脉地面暖晕
          float hearth = (exp(-r2 * 3.4) * 0.58 + exp(-r2 * 1.55) * 0.34) * rimFade;
          // 4 枚环绕矿场入口缓旋闪烁的锻炉微星/金矿碎芒
          float motes = 0.0;
          for (int i = 0; i < 4; i++) {
            float fi = float(i);
            float ang = uTime * (0.55 + fi * 0.12) + vPhase + fi * 1.5708;
            float rad = 0.34 + 0.24 * fract(uTime * 0.18 + fi * 0.25 + vPhase * 0.16);
            vec2 mp = vec2(cos(ang), sin(ang)) * rad;
            float d2 = dot(p - mp, p - mp);
            float tw = 0.55 + 0.45 * sin(uTime * 5.2 + vPhase + fi * 2.1);
            motes += exp(-d2 * 145.0) * tw * 0.75;
          }
          float dayLevel = mix(0.24, 0.86, clamp(uDuskGlow, 0.0, 1.22));
          float alpha = clamp((hearth * dayLevel + motes * mix(0.38, 0.94, clamp(uDuskGlow, 0.0, 1.22))) * vFlick * 0.64, 0.0, 0.74);
          if (alpha <= 0.008) discard;
          vec3 col = mix(vCol, vec3(1.00, 0.96, 0.78), clamp(motes * 0.75 + hearth * 0.22, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    mat.userData.mineHearthShimmer = true;
    const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nM);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const mTileOf = new Int32Array(nM * 2);
    mines.forEach((m, idx) => {
      const w = this.tileWorld(m.x, m.y);
      dummy.position.set(w.x, w.y + 0.075, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.48);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      const hex = m.kind === 'ore' ? 0xf97316 : (m.kind === 'sawmill' ? 0xf59e0b : 0xfde047);
      mesh.setColorAt(idx, colTmp.setHex(hex));
      mTileOf[idx * 2] = m.x;
      mTileOf[idx * 2 + 1] = m.y;
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
    this._mineHearthMesh = mesh;
    this._mineHearthMat = mat;
    this._mineHearthCount = nM;
    this._veg.push({
      meshes: [mesh],
      tileOf: mTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 41：远古方尖碑升腾神圣微尘共鸣环（100% 复用预热共享 _sparkleDiscGeo 且全注册进 _veg -> +0/+0 GPU，零透雾；未参悟呈清冷奥术银青 0x9ee8ff，参悟后原地翻转暖金翡翠和谐 0xffe268） */
  buildObeliskMoteHalos() {
    this._veg = this._veg || [];
    this._obeliskMoteMesh = null;
    this._obeliskMoteMat = null;
    this._obeliskMoteIdx = new Map();
    const obs = [];
    for (const o of this.objects.values()) {
      if (o.kind === 'landmark' && o.data?.landmark === 'obelisk') {
        obs.push(o);
      }
    }
    if (!obs.length) return;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();

    const nInst = obs.length * 2; // 每座方尖碑：底座神圣符晕 + 碑身中上段升腾微尘环（均归属方尖碑陆格 _veg）
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uDuskGlow: { value: clamp(this._duskGlow ?? 0, 0, 1.22) },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vLayer;
        varying vec3 vCol;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(orig.xz, vec2(37.7, 83.9))) * 43758.5453) * 6.28318;
            vLayer = step(0.65, fract(orig.y * 0.5 + 0.1));
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(0.62, 0.91, 1.0);
            #endif
            float lift = sin(uTime * 1.45 + vPhase) * 0.14 * vLayer;
            vec3 p = vec3(position.x, position.y + lift, position.z);
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            vLayer = 0.0;
            vCol = vec3(0.62, 0.91, 1.0);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDuskGlow;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vLayer;
        varying vec3 vCol;
        void main() {
          if (vAlive < 0.5) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r >= 1.0) discard;
          float isVisited = smoothstep(0.75, 0.92, vCol.r);
          float ring = exp(-pow((r - mix(0.64, 0.52, vLayer)) / 0.14, 2.0)) * 0.52;
          float motes = 0.0;
          for (int i = 0; i < 6; i++) {
            float fi = float(i);
            float dir = mix(1.0, -1.0, vLayer);
            float ang = uTime * (0.72 + fi * 0.09) * dir + vPhase + fi * 1.0472;
            float rad = 0.34 + 0.38 * fract(uTime * 0.22 + fi * 0.1667 + vPhase * 0.12);
            vec2 mp = vec2(cos(ang), sin(ang)) * rad;
            float d2 = dot(p - mp, p - mp);
            float tw = 0.58 + 0.42 * sin(uTime * 4.6 + vPhase + fi * 1.7);
            motes += exp(-d2 * 130.0) * tw * 0.92;
          }
          float rimFade = smoothstep(1.0, 0.22, r);
          float pulse = 0.80 + 0.20 * sin(uTime * 2.1 + vPhase);
          float todMul = mix(0.78, 1.38, clamp(uDuskGlow, 0.0, 1.22));
          float alpha = clamp((ring * 0.55 + motes) * rimFade * pulse * mix(0.54, 0.72, isVisited) * todMul, 0.0, 0.84);
          if (alpha <= 0.008) discard;
          vec3 unvisSilver = vec3(0.72, 0.94, 1.00);
          vec3 visTurq = vec3(0.24, 0.90, 0.82);
          vec3 visGold = vec3(1.00, 0.89, 0.42);
          vec3 harmony = mix(visTurq, visGold, clamp(0.45 + 0.55 * sin(uTime * 1.6 + vPhase + r * 3.5), 0.0, 1.0));
          vec3 col = mix(mix(vCol, unvisSilver, clamp(motes, 0.0, 1.0)), harmony, isVisited);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    mat.userData.obeliskMoteResonance = true;
    const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nInst);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const oTileOf = new Int32Array(nInst * 2);
    obs.forEach((o, oi) => {
      const w = this.tileWorld(o.x, o.y);
      const isVis = !!(o.data?.visited || o.data?.cleared || o.data?.claimed);
      const hex = isVis ? 0xffe268 : 0x9ee8ff;
      colTmp.setHex(hex);
      const i0 = oi * 2;
      const i1 = oi * 2 + 1;
      // 实例 0：地面符文微尘环
      dummy.position.set(w.x, w.y + 0.09, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1.38);
      dummy.updateMatrix();
      mesh.setMatrixAt(i0, dummy.matrix);
      mesh.setColorAt(i0, colTmp);
      oTileOf[i0 * 2] = o.x; oTileOf[i0 * 2 + 1] = o.y;
      // 实例 1：碑身上段升腾神圣微尘环
      dummy.position.set(w.x, w.y + 1.05, w.z);
      dummy.rotation.set(0.22, oi * 1.1, 0);
      dummy.scale.setScalar(1.08);
      dummy.updateMatrix();
      mesh.setMatrixAt(i1, dummy.matrix);
      mesh.setColorAt(i1, colTmp);
      oTileOf[i1 * 2] = o.x; oTileOf[i1 * 2 + 1] = o.y;
      this._obeliskMoteIdx.set(key(o.x, o.y), { i0, i1, visited: isVis });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
    this._obeliskMoteMesh = mesh;
    this._obeliskMoteMat = mat;
    this._veg.push({
      meshes: [mesh],
      tileOf: oTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 41：原地翻转已参悟方尖碑的升腾微尘色彩（奥术银青 0x9ee8ff -> 暖金翡翠和谐 0xffe268，零 GPU 分配） */
  _syncObeliskMoteColor(obj) {
    if (!obj || !this._obeliskMoteMesh || !this._obeliskMoteIdx) return false;
    const entry = this._obeliskMoteIdx.get(key(obj.x, obj.y));
    if (!entry) return false;
    const isVis = !!(obj.data?.visited || obj.data?.cleared || obj.data?.claimed || obj.mesh?.userData?._markedVisited);
    entry.visited = isVis;
    this._cA.setHex(isVis ? 0xffe268 : 0x9ee8ff);
    this._obeliskMoteMesh.setColorAt(entry.i0, this._cA);
    this._obeliskMoteMesh.setColorAt(entry.i1, this._cA);
    if (this._obeliskMoteMesh.instanceColor) this._obeliskMoteMesh.instanceColor.needsUpdate = true;
    return true;
  }

  /** Wave 45：冒险圣坛/奇观（先知神龛、魔法水井、秘法圣殿、角斗场、启蒙图书馆、失落宝库、龙之圣殿等）未访暖金呼吸地光晕与访后静谧青黛双态（100% 复用共享 _sparkleDiscGeo & _veg -> +0/+0 GPU，零透雾） */
  buildShrineGroundAuras() {
    this._veg = this._veg || [];
    this._shrineAuraMesh = null;
    this._shrineAuraMat = null;
    this._shrineAuraIdx = new Map();
    this._shrineAuraCount = 0;
    this._portalAuraCount = 0;
    const shrineKinds = new Set([
      'seer_hut', 'seers_hut', 'well', 'magic_spring', 'magic_well', 'shrine',
      'witch_hut', 'learning_stone', 'temple', 'arena', 'library', 'vault',
      'lost_vault', 'university', 'dragon_utopia', 'rally_flag', 'mana_vortex',
      'sanctuary', 'fountain', 'portal_a', 'portal_b',
    ]);
    const sites = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'landmark') continue;
      const lk = o.data?.landmark;
      if (shrineKinds.has(lk)) {
        sites.push(o);
        if (lk === 'portal_a' || lk === 'portal_b') this._portalAuraCount++;
      }
    }
    if (!sites.length) return;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();

    const nS = sites.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: this.time || 0 },
        uDuskGlow: { value: clamp(this._duskGlow ?? 0, 0, 1) },
        uNightAmt: { value: clamp(this._nightStarK ?? 0, 0, 1) },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying vec3 vCol;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 orig = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(orig.xz, vec2(43.9, 97.3))) * 43758.5453) * 6.28318;
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(1.0, 0.85, 0.42);
            #endif
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            vCol = vec3(1.0, 0.85, 0.42);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDuskGlow;
        uniform float uNightAmt;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying vec3 vCol;
        void main() {
          if (vAlive < 0.5) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r >= 1.0) discard;
          float isVisited = 1.0 - smoothstep(0.32, 0.62, vCol.r);
          float harmonic = 0.5 + 0.34 * sin(uTime * mix(1.95, 1.05, isVisited) + vPhase)
                               + 0.16 * sin(uTime * mix(3.25, 1.85, isVisited) + vPhase * 1.45);
          float ringR = mix(0.68, 0.60, isVisited) + harmonic * mix(0.06, 0.02, isVisited);
          float ring = exp(-pow((r - ringR) / 0.13, 2.0)) * 0.64;
          float innerGlow = exp(-r * r * 3.4) * mix(0.34, 0.14, isVisited);
          float sparkles = 0.0;
          for (int i = 0; i < 4; i++) {
            float fi = float(i);
            float ang = uTime * mix(0.62, 0.25, isVisited) + vPhase + fi * 1.5708;
            float rad = 0.56 + 0.14 * sin(uTime * 1.4 + fi * 1.9 + vPhase);
            vec2 sp = vec2(cos(ang), sin(ang)) * rad;
            float d2 = dot(p - sp, p - sp);
            float tw = 0.55 + 0.45 * sin(uTime * 3.8 + vPhase + fi * 2.1);
            sparkles += exp(-d2 * 145.0) * tw * mix(0.85, 0.22, isVisited);
          }
          float rimFade = smoothstep(1.0, 0.20, r);
          float duskBoost = mix(0.80, 1.44, clamp(uDuskGlow, 0.0, 1.22));
          float stateMul = mix(0.54 + harmonic * 0.20, 0.18 + harmonic * 0.06, isVisited);
          float alpha = clamp((ring + innerGlow + sparkles) * rimFade * stateMul * duskBoost, 0.0, 0.84);
          if (alpha <= 0.008) discard;
          vec3 warmCore = vec3(1.00, 0.94, 0.72);
          vec3 amethystCore = vec3(0.94, 0.84, 1.00);
          float isAmethyst = smoothstep(0.05, 0.25, vCol.b - vCol.g);
          vec3 jewelCore = mix(warmCore, amethystCore, isAmethyst);
          vec3 coolRest = vec3(0.24, 0.66, 0.68);
          vec3 unvisCol = mix(vCol, jewelCore, clamp(sparkles * 0.75 + innerGlow * 0.5, 0.0, 1.0));
          vec3 col = mix(unvisCol, coolRest, isVisited);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    mat.userData.shrineGroundAura = true;
    const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nS);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 4;
    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const sTileOf = new Int32Array(nS * 2);
    sites.forEach((o, si) => {
      const w = this.tileWorld(o.x, o.y);
      const lk = o.data?.landmark;
      const isVis = !!(o.data?.visited || o.data?.cleared || o.data?.claimed || o.mesh?.userData?._markedVisited);
      const unvisHex = (lk === 'portal_a' || lk === 'portal_b')
        ? 0xd888ff
        : (lk === 'vault' || lk === 'lost_vault' || lk === 'dragon_utopia')
          ? 0xffc844
          : (lk === 'shrine' || lk === 'library' || lk === 'mana_vortex' || lk === 'well' || lk === 'magic_spring' || lk === 'university')
            ? 0xf6df78
            : 0xffe06b;
      colTmp.setHex(isVis ? 0x266266 : unvisHex);
      dummy.position.set(w.x, w.y + 0.075, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar((lk === 'dragon_utopia' || lk === 'vault' || lk === 'portal_a' || lk === 'portal_b') ? 1.88 : 1.52);
      dummy.updateMatrix();
      mesh.setMatrixAt(si, dummy.matrix);
      mesh.setColorAt(si, colTmp);
      sTileOf[si * 2] = o.x;
      sTileOf[si * 2 + 1] = o.y;
      this._shrineAuraIdx.set(key(o.x, o.y), { idx: si, unvisHex, visited: isVis });
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
    this._shrineAuraMesh = mesh;
    this._shrineAuraMat = mat;
    this._shrineAuraCount = nS;
    this._veg.push({
      meshes: [mesh],
      tileOf: sTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 57：城堡/敌堡/港湾码头与石桥引道广场黄昏/午夜暖琥珀炉火漫射地光池（100% 复用预热 _sparkleDiscGeo -> +0/+0 GPU，100% 注册进 _veg 归属干燥陆格严守零透雾与 waterMax=0） */
  buildSettlementPlazaHearths() {
    this._veg = this._veg || [];
    this._plazaHearthMesh = null;
    this._plazaHearthMat = null;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const seen = new Set();
    const spots = [];
    const addSpot = (tx, ty, scale, hex, isEnemy = false) => {
      if (!this.inBounds(tx, ty) || this.type?.[tx]?.[ty] === 'water') return;
      const k = key(tx, ty);
      if (seen.has(k) || spots.length >= 18) return;
      seen.add(k);
      spots.push({ x: tx, y: ty, scale, hex, isEnemy });
    };
    const card4 = [[0, 1], [1, 0], [-1, 0], [0, -1]];
    // 1) 主城门前广场与相邻驿道入口
    if (this.castlePos) {
      addSpot(this.castlePos.x, this.castlePos.y, 2.75, 0xffbe58, false);
      for (const [dx, dy] of card4) {
        const nx = this.castlePos.x + dx, ny = this.castlePos.y + dy;
        if (this.pathTiles?.has(key(nx, ny))) addSpot(nx, ny, 2.05, 0xffb347, false);
      }
    }
    // 2) 副城与敌方要塞门前广场（敌堡呈赤橙余烬光池，我方城堡呈暖金光池）
    if (this.objects) {
      for (const o of this.objects.values()) {
        if (o.kind !== 'enemyCastle' && !(o.kind === 'castle' && o.data?.captured)) continue;
        const isEn = o.kind === 'enemyCastle';
        addSpot(o.x, o.y, 2.55, isEn ? 0xf56c42 : 0xffbe58, isEn);
        for (const [dx, dy] of card4) {
          const nx = o.x + dx, ny = o.y + dy;
          if (this.pathTiles?.has(key(nx, ny))) addSpot(nx, ny, 1.90, isEn ? 0xf26438 : 0xffb347, isEn);
        }
      }
    }
    // 3) 港湾渔港码头干岸入口广场
    if (Array.isArray(this._coastalPierTiles)) {
      for (const p of this._coastalPierTiles) {
        addSpot(p.x, p.y, 1.95, 0xffb44c, false);
      }
    }
    // 4) 精选临海石拱桥桥头引道（至多 4 处）
    if (Array.isArray(this._causewayTiles)) {
      let brAdded = 0;
      for (let i = 0; i < this._causewayTiles.length && brAdded < 4; i += 2) {
        const ct = this._causewayTiles[i];
        if (!ct) continue;
        const before = spots.length;
        addSpot(ct.x, ct.y, 1.78, 0xffb852, false);
        if (spots.length > before) brAdded++;
      }
    }
    if (!spots.length) return;
    const nP = spots.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: this.time || 0 },
        uOpacity: { value: 0 },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vBreath;
        varying vec3 vCol;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float instScale = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, instScale);
            vec3 wc = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(wc.xz, vec2(41.7, 83.9))) * 43758.5453) * 6.28318;
            vBreath = 0.88 + 0.08 * sin(uTime * 1.15 + vPhase) + 0.04 * sin(uTime * 2.45 - vPhase * 1.3);
            #ifdef USE_INSTANCING_COLOR
              vCol = instanceColor;
            #else
              vCol = vec3(1.0, 0.72, 0.30);
            #endif
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            vBreath = 1.0;
            vCol = vec3(1.0, 0.72, 0.30);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uOpacity;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        varying float vBreath;
        varying vec3 vCol;
        void main() {
          if (vAlive < 0.5 || uOpacity <= 0.005) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float edgeFade = smoothstep(1.0, 0.14, r2);
          float core = exp(-r2 * 2.65);
          float apron = exp(-r2 * 1.15) * 0.42;
          float cobble = 0.90 + 0.10 * sin(p.x * 11.0 + vPhase) * cos(p.y * 11.0 - vPhase);
          float alpha = clamp((core * 0.74 + apron) * edgeFade * cobble * vBreath * uOpacity, 0.0, 0.62);
          if (alpha <= 0.006) discard;
          vec3 warmCenter = vec3(1.00, 0.90, 0.62);
          vec3 col = mix(vCol, warmCenter, clamp(core * 0.52, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nP);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false; // 正午严守隐藏零过绘，黄昏与午夜自动点亮
    const dummy = new THREE.Object3D();
    const colTmp = new THREE.Color();
    const pTileOf = new Int32Array(nP * 2);
    spots.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      const gy = this.getTileGroundY(s.x, s.y);
      dummy.position.set(w.x, gy + 0.056, w.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(s.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      mesh.setColorAt(idx, colTmp.setHex(s.hex));
      pTileOf[idx * 2] = s.x;
      pTileOf[idx * 2 + 1] = s.y;
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    this.scene.add(mesh);
    this._plazaHearthMesh = mesh;
    this._plazaHearthMat = mat;
    this._veg.push({
      meshes: [mesh],
      tileOf: pTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 58：雪原/高寒雪岭晴雪与月夜晶钻闪光（100% 复用预热 _sparkleDiscGeo -> +0/+0 GPU，100% 注册进 _veg 归属干燥雪地/雪山格，火山焦土严守不生雪晶，严守 waterMax=0 与零透雾） */
  buildSnowfieldGlints() {
    this._veg = this._veg || [];
    this._snowGlintMesh = null;
    this._snowGlintMat = null;
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    if (biome === 'ashen') {
      this._snowGlintSync = { count: 0, active: false, mode: 'none', intensity: 0, biome };
      return;
    }
    const isHighland = biome === 'highland';
    const snowLine = isHighland ? 1.32 : 1.65;
    const spots = [];
    const tryAdd = (cand, minGap, cap) => {
      if (spots.length >= cap) return;
      if (spots.some(s => Math.hypot(s.wx - cand.wx, s.wz - cand.wz) < minGap)) return;
      spots.push(cand);
    };
    // 1) 优先取雪峰雪冠真实峰顶坐标（绝不埋入岩石锥体内部，晴日/月夜如冰钻闪耀峰冠）
    const peakList = Array.isArray(this._snowPeakPositions) ? this._snowPeakPositions.slice() : [];
    peakList.sort((a, b) => b.wy - a.wy);
    for (const pk of peakList) {
      if (!this.inBounds(pk.tx, pk.ty) || this.type?.[pk.tx]?.[pk.ty] === 'water') continue;
      if (this.castlePos && Math.hypot(pk.tx - this.castlePos.x, pk.ty - this.castlePos.y) < 2.6) continue;
      tryAdd({ x: pk.tx, y: pk.ty, wx: pk.wx, wy: pk.wy + 0.07, wz: pk.wz, sc: 0.58 }, 2.2, 20);
    }
    // 2) 开阔干燥雪原/高寒冻土谷地与雪峰山麓（贴合地面微浮，无山体遮挡）
    const groundCands = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      const t = this.type?.[x]?.[y];
      if (!t || t === 'water' || t === 'mountain') continue;
      if (this.objects?.has(key(x, y))) continue;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 2.6) continue;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 2.6) continue;
      const h = this.tileH?.[x]?.[y] ?? 0;
      const adjMt = this.type?.[x + 1]?.[y] === 'mountain' || this.type?.[x - 1]?.[y] === 'mountain' ||
                    this.type?.[x]?.[y + 1] === 'mountain' || this.type?.[x]?.[y - 1] === 'mountain';
      if (h >= snowLine || (isHighland && h >= 0.88) || (adjMt && h >= (isHighland ? 0.65 : 1.05))) {
        const w = this.tileWorld(x, y);
        const gy = this.getTileGroundY(x, y);
        groundCands.push({ x, y, h, wx: w.x + rand(-0.35, 0.35), wy: gy + 0.22, wz: w.z + rand(-0.35, 0.35), sc: 0.64 });
      }
    }
    groundCands.sort((a, b) => b.h - a.h);
    for (const c of groundCands) tryAdd(c, 2.4, 36);
    if (!spots.length) {
      this._snowGlintSync = { count: 0, active: false, mode: 'none', intensity: 0, biome };
      return;
    }
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const nS = spots.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: this.time || 0 },
        uCamAzim: { value: 0 },
        uTint: { value: new THREE.Color(0xeef8ff) },
        uIntensity: { value: 0.78 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        varying float vSeed;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float sc = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, sc);
            vec3 wc = instanceMatrix[3].xyz;
            vSeed = fract(sin(dot(wc.xz, vec2(37.2, 79.6))) * 43758.5453) * 6.28318;
            vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
            vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            vec3 worldPos = wc + (camRight * position.x + camUp * (-position.z)) * sc;
            gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
          #else
            vAlive = 1.0;
            vSeed = 0.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uCamAzim;
        uniform vec3 uTint;
        uniform float uIntensity;
        varying vec2 vUv;
        varying float vAlive;
        varying float vSeed;
        void main() {
          if (vAlive < 0.5 || uIntensity <= 0.005) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float edge = smoothstep(1.0, 0.12, r2);
          float sum = 0.0;
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float ang = vSeed + fi * 2.0944;
            float rad = fi < 0.5 ? 0.05 : (0.24 + 0.14 * fract(sin(vSeed + fi * 19.31) * 43758.5453));
            vec2 sp = vec2(cos(ang), sin(ang)) * rad;
            vec2 d = p - sp;
            float dd = dot(d, d);
            float tw = pow(max(0.0, 0.5 + 0.5 * sin(uTime * (1.45 + fi * 0.31) + uCamAzim * (1.8 + fi * 0.6) + vSeed + fi * 2.1)), 3.2);
            float core = exp(-dd * 115.0);
            float star = (exp(-abs(d.x) * 28.0) * exp(-abs(d.y) * 5.8) + exp(-abs(d.y) * 28.0) * exp(-abs(d.x) * 5.8)) * 0.56;
            float halo = exp(-dd * 24.0) * 0.18;
            sum += (core * 1.12 + star + halo) * (0.24 + 0.76 * tw);
          }
          float alpha = clamp(sum * edge * uIntensity, 0.0, 0.90);
          if (alpha <= 0.01) discard;
          vec3 col = mix(uTint, vec3(1.0, 1.0, 1.0), clamp(sum * 0.62, 0.0, 0.78));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nS);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    const dummy = new THREE.Object3D();
    const sTileOf = new Int32Array(nS * 2);
    spots.forEach((s, idx) => {
      dummy.position.set(s.wx, s.wy, s.wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(s.sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      sTileOf[idx * 2] = s.x;
      sTileOf[idx * 2 + 1] = s.y;
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
    this._snowGlintMesh = mesh;
    this._snowGlintMat = mat;
    this._snowGlintSync = { count: nS, active: true, mode: 'sunlit', intensity: 0.78, biome };
    this._veg.push({
      meshes: [mesh],
      tileOf: sTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 59：森林林冠与林缘草甸黄昏/午夜暖金萤火虫氛围集群（100% 复用预热 _sparkleDiscGeo -> +0/+0 GPU，100% 注册进 _veg 归属干燥林地/草甸格，正午严守隐藏、火山焦土严格静默，严守 waterMax=0 与零透雾） */
  buildWoodlandFireflies() {
    this._veg = this._veg || [];
    this._forestFireflyMesh = null;
    this._forestFireflyMat = null;
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    if (biome === 'ashen') {
      this._forestFireflySync = { count: 0, active: false, opacity: 0, phase: 'none', biome };
      return;
    }
    const forestCands = [];
    const meadowCands = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      const t = this.type?.[x]?.[y];
      if (!t || t === 'water' || t === 'mountain') continue;
      if (this.objects?.has(key(x, y))) continue;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 2.2) continue;
      if (this.enemyCastlePos && Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) < 2.2) continue;
      if (this.bossPos && Math.hypot(x - this.bossPos.x, y - this.bossPos.y) < 2.4) continue;
      const dCas = this.castlePos ? Math.hypot(x - this.castlePos.x, y - this.castlePos.y) : 99;
      if (t === 'forest') {
        forestCands.push({ x, y, dCas, isForest: true });
      } else if (t === 'grass' && !this.pathTiles?.has(key(x, y))) {
        const adjF = this.type?.[x + 1]?.[y] === 'forest' || this.type?.[x - 1]?.[y] === 'forest' ||
                     this.type?.[x]?.[y + 1] === 'forest' || this.type?.[x]?.[y - 1] === 'forest';
        if (adjF) meadowCands.push({ x, y, dCas, isForest: false });
      }
    }
    // 优先主城周边皇家林海与林缘草甸，确保入暮与深夜开局视野即见漫林流萤
    forestCands.sort((a, b) => a.dCas - b.dCas);
    meadowCands.sort((a, b) => a.dCas - b.dCas);
    const spots = [];
    const tryAdd = (cand, minGap, cap) => {
      if (spots.length >= cap) return;
      if (spots.some(s => Math.hypot(s.x - cand.x, s.y - cand.y) < minGap)) return;
      spots.push(cand);
    };
    for (const c of forestCands) tryAdd(c, 1.65, 32);
    for (const c of meadowCands) tryAdd(c, 1.75, 44);
    if (!spots.length) {
      this._forestFireflySync = { count: 0, active: false, opacity: 0, phase: 'none', biome };
      return;
    }
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const nF = spots.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: this.time || 0 },
        uOpacity: { value: 0 },
        uNightMix: { value: 0 },
      },
      vertexShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        varying float vAlive;
        varying float vSeed;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float sc = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, sc);
            vec3 wc = instanceMatrix[3].xyz;
            vSeed = fract(sin(dot(wc.xz, vec2(61.3, 97.1))) * 43758.5453) * 6.28318;
            float bobY = sin(uTime * 0.95 + vSeed) * 0.16;
            vec3 centerW = vec3(wc.x, wc.y + bobY * vAlive, wc.z);
            vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
            vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
            vec3 worldPos = centerW + (camRight * position.x + camUp * (-position.z)) * sc;
            gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
          #else
            vAlive = 1.0;
            vSeed = 0.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uOpacity;
        uniform float uNightMix;
        varying vec2 vUv;
        varying float vAlive;
        varying float vSeed;
        void main() {
          if (vAlive < 0.5 || uOpacity <= 0.005) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float edge = smoothstep(1.0, 0.16, r2);
          float sum = 0.0;
          float coreSum = 0.0;
          for (int i = 0; i < 3; i++) {
            float fi = float(i);
            float ph = vSeed + fi * 2.0944;
            vec2 baseP = vec2(cos(ph), sin(ph)) * (0.28 + 0.16 * fract(sin(vSeed + fi * 13.7) * 43758.5453));
            vec2 drift = vec2(
              sin(uTime * (0.68 + fi * 0.17) + ph),
              cos(uTime * (0.82 - fi * 0.13) + ph * 1.4)
            ) * 0.22;
            vec2 d = p - (baseP + drift);
            float dd = dot(d, d);
            float blink = 0.24 + 0.76 * pow(0.5 + 0.5 * sin(uTime * (1.85 + fi * 0.42) + ph * 1.7), 2.2);
            float core = exp(-dd * 110.0) * blink;
            float halo = exp(-dd * 20.0) * 0.44 * blink;
            coreSum += core;
            sum += core * 1.15 + halo;
          }
          float alpha = clamp(sum * edge * uOpacity, 0.0, 0.90);
          if (alpha <= 0.008) discard;
          vec3 duskCol  = vec3(1.00, 0.80, 0.30);
          vec3 nightCol = vec3(0.84, 1.00, 0.40);
          vec3 baseCol = mix(duskCol, nightCol, clamp(uNightMix, 0.0, 1.0));
          vec3 hotCol = vec3(1.00, 0.99, 0.82);
          gl_FragColor = vec4(mix(baseCol, hotCol, clamp(coreSum * 0.85, 0.0, 0.82)), alpha);
        }
      `,
    });
    const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nF);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 6;
    mesh.visible = false; // 正午严格隐匿零过绘，黄昏与午夜自动苏醒流曳
    const dummy = new THREE.Object3D();
    const fTileOf = new Int32Array(nF * 2);
    spots.forEach((s, idx) => {
      const w = this.tileWorld(s.x, s.y);
      const gy = this.getTileGroundY(s.x, s.y);
      dummy.position.set(w.x + rand(-0.35, 0.35), gy + (s.isForest ? rand(1.15, 1.85) : rand(0.75, 1.25)), w.z + rand(-0.35, 0.35));
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(s.isForest ? rand(1.12, 1.38) : rand(0.95, 1.18));
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      fTileOf[idx * 2] = s.x;
      fTileOf[idx * 2 + 1] = s.y;
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
    this._forestFireflyMesh = mesh;
    this._forestFireflyMat = mat;
    this._forestFireflySync = { count: nF, active: false, opacity: 0, phase: 'noon', biome };
    this._veg.push({
      meshes: [mesh],
      tileOf: fTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 61：海岸星辰灯塔黄昏/午夜离岸海面金光水影扫射微澜（100% 复用预热 _sparkleDiscGeo -> +0/+0 GPU，100% 注册进 _veg 归属干燥灯塔陆格严守 waterMax=0 与零透雾，正午严格隐匿） */
  buildLighthouseWaterShimmers() {
    this._veg = this._veg || [];
    this._lighthouseWaterMesh = null;
    this._lighthouseWaterMat = null;
    this._lighthouseWaterSync = { count: 0, active: false, opacity: 0, phase: 'noon', sweepAngle: 0 };
    if (!this.objects) return;
    const dirs8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const spots = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'landmark' || o.data?.landmark !== 'lighthouse') continue;
      if (!this.inBounds(o.x, o.y) || this.type?.[o.x]?.[o.y] === 'water') continue;
      let seaDx = 0, seaDz = 0, found = false;
      for (const [dx, dy] of dirs8) {
        if (this.inBounds(o.x + dx, o.y + dy) && this.type?.[o.x + dx]?.[o.y + dy] === 'water') {
          seaDx += dx; seaDz += dy; found = true;
        }
      }
      if (!found) {
        // 次选半径 2 格内最近海岸水面方向
        for (let r = 2; r <= 3 && !found; r++) {
          for (const [dx, dy] of dirs8) {
            if (this.inBounds(o.x + dx * r, o.y + dy * r) && this.type?.[o.x + dx * r]?.[o.y + dy * r] === 'water') {
              seaDx = dx; seaDz = dy; found = true; break;
            }
          }
        }
      }
      if (!found) continue;
      const len = Math.hypot(seaDx, seaDz) || 1;
      const ux = seaDx / len, uz = seaDz / len;
      const w = this.tileWorld(o.x, o.y);
      spots.push({
        tx: o.x, ty: o.y,
        wx: w.x + ux * 2.55,
        wz: w.z + uz * 2.55,
        rotY: Math.atan2(ux, uz),
      });
    }
    if (!spots.length) return;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const nL = spots.length;
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: this.time || 0 },
        uOpacity: { value: 0 },
        uNightMix: { value: 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          vUv = uv;
          #ifdef USE_INSTANCING
            float sc = length(instanceMatrix[0].xyz);
            vAlive = step(0.001, sc);
            vec3 wc = instanceMatrix[3].xyz;
            vPhase = fract(sin(dot(wc.xz, vec2(47.3, 89.1))) * 43758.5453) * 6.28318;
            gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          #else
            vAlive = 1.0;
            vPhase = 0.0;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #endif
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uOpacity;
        uniform float uNightMix;
        varying vec2 vUv;
        varying float vAlive;
        varying float vPhase;
        void main() {
          if (vAlive < 0.5 || uOpacity <= 0.005) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r2 = dot(p, p);
          if (r2 >= 1.0) discard;
          float edge = smoothstep(1.0, 0.14, r2);
          float sweepAng = uTime * 0.78 + vPhase;
          float ang = atan(p.y, p.x);
          float beam = pow(max(0.0, cos(ang - sweepAng)), 3.0) * 0.72 + pow(max(0.0, cos(ang - sweepAng + 3.14159)), 3.0) * 0.36;
          float core = exp(-r2 * 2.6) * 0.65;
          float wave = 0.66 + 0.34 * sin(p.y * 22.0 - uTime * 2.8 + sin(p.x * 7.0) * 0.9);
          float sparkle = 0.80 + 0.20 * sin(p.x * 16.0 + uTime * 3.4);
          float alpha = clamp((core + beam * exp(-r2 * 1.15)) * wave * sparkle * edge * uOpacity, 0.0, 0.76);
          if (alpha <= 0.008) discard;
          vec3 duskGold = vec3(1.00, 0.76, 0.32);
          vec3 nightIvory = vec3(1.00, 0.90, 0.58);
          vec3 col = mix(duskGold, nightIvory, clamp(uNightMix * 0.55 + beam * 0.45, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nL);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    mesh.renderOrder = 3;
    mesh.visible = false; // 正午严守隐藏零过绘，黄昏与午夜随灯塔旋转轻盈流光
    const dummy = new THREE.Object3D();
    const lTileOf = new Int32Array(nL * 2);
    const WATER_Y = -0.52;
    spots.forEach((s, idx) => {
      dummy.position.set(s.wx, WATER_Y + 0.048, s.wz);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.setScalar(4.4);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);
      lTileOf[idx * 2] = s.x ?? s.tx;
      lTileOf[idx * 2 + 1] = s.y ?? s.ty;
    });
    mesh.instanceMatrix.needsUpdate = true;
    this.scene.add(mesh);
    this._lighthouseWaterMesh = mesh;
    this._lighthouseWaterMat = mat;
    this._lighthouseWaterSync.count = nL;
    this._veg.push({
      meshes: [mesh],
      tileOf: lTileOf,
      base: [mesh.instanceMatrix.array.slice()],
    });
  }

  /** Wave 70：4 剧本确定性生态微尘/火山缓升余烬/港湾银金日光微粒（_reseedPhase('motes') 绝对确定性、单次 InstancedMesh 复用共享 _sparkleDiscGeo -> 零额外贴图/几何、depthTest=true & depthWrite=false 100% 注册进 _veg、dispose() 零残留） */
  buildBiomeAtmosphereMotes() {
    this._veg = this._veg || [];
    this._biomeMotesMesh = null;
    this._biomeMotesMat = null;
    const scKey = this.scenario || 'classic';
    const biome = (SCENARIOS[scKey] || SCENARIOS.classic).biome || 'emerald';
    const mode = biome === 'ashen' ? 1 : (biome === 'highland' ? 2 : 0);
    this._biomeMotesSync = { count: 0, biome, scenario: scKey, mode, active: false, opacity: 0, phase: 'noon', coords: [] };
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();

    this._reseedPhase('motes');
    try {
      const causewaySet = this._causewayTileSet || new Set();
      const priCands = [];
      const secCands = [];
      const card4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

      for (let x = 2; x < MW - 2; x++) {
        for (let y = 2; y < MH - 2; y++) {
          const t = this.type?.[x]?.[y];
          if (!t || t === 'water' || t === 'mountain') continue;
          const tk = key(x, y);
          if (this.objects?.has(tk)) continue;
          const dCastle = this.castlePos ? Math.hypot(x - this.castlePos.x, y - this.castlePos.y) : 99;
          const dEnemy = this.enemyCastlePos ? Math.hypot(x - this.enemyCastlePos.x, y - this.enemyCastlePos.y) : 99;
          const dCore = Math.min(dCastle, dEnemy);

          let nearWater = false, nearMountain = false, nearBridge = causewaySet.has(tk);
          for (const [dx, dy] of card4) {
            const nt = this.type?.[x + dx]?.[y + dy];
            if (nt === 'water') nearWater = true;
            if (nt === 'mountain') nearMountain = true;
            if (causewaySet.has(key(x + dx, y + dy))) nearBridge = true;
          }

          if (mode === 1) {
            // ashen：火山岭缘、焦土腹地与主城外围缓升余烬
            if (nearMountain || dCore <= 6.5) priCands.push({ x, y, sc: dCore + this._pRand() * 1.4 });
            else if (t === 'grass') secCands.push({ x, y, sc: dCore + this._pRand() * 3.0 });
          } else if (mode === 2) {
            // twin_crowns：港湾海岸、石拱桥头与城堡花园银金日光/海雾微粒
            if (nearWater || nearBridge || dCore <= 5.5) priCands.push({ x, y, sc: dCore + this._pRand() * 1.4 });
            else if (t === 'grass') secCands.push({ x, y, sc: dCore + this._pRand() * 3.0 });
          } else {
            // classic / skirmish：晴日草甸、皇家大道两侧与林缘暖金花粉 -> 午夜流萤
            if (t === 'grass' && (dCore <= 7.5 || this.pathTiles?.has(tk))) priCands.push({ x, y, sc: dCore + this._pRand() * 1.6 });
            else if (t === 'grass') secCands.push({ x, y, sc: dCore + this._pRand() * 3.2 });
          }
        }
      }

      priCands.sort((a, b) => a.sc - b.sc || (a.x - b.x) || (a.y - b.y));
      secCands.sort((a, b) => a.sc - b.sc || (a.x - b.x) || (a.y - b.y));
      const chosen = [];
      const addSpots = (arr, minSep, cap) => {
        for (const c of arr) {
          if (chosen.length >= cap) break;
          if (chosen.every(p => Math.hypot(p.x - c.x, p.y - c.y) >= minSep)) chosen.push(c);
        }
      };
      addSpots(priCands, 2.2, 24);
      addSpots(secCands, 2.8, 36);
      if (chosen.length < 18) addSpots(secCands, 1.8, 32);
      if (!chosen.length) return;

      const nM = chosen.length;
      const mat = new THREE.ShaderMaterial({
        transparent: true,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uTime: { value: this.time || 0 },
          uOpacity: { value: 0.44 },
          uDuskAmt: { value: 0 },
          uNightAmt: { value: 0 },
          uBiomeMode: { value: mode },
        },
        vertexShader: /* glsl */`
          uniform float uTime;
          uniform float uBiomeMode;
          varying vec2 vUv;
          varying float vAlive;
          varying float vSeed;
          void main() {
            vUv = uv;
            #ifdef USE_INSTANCING
              float sc = length(instanceMatrix[0].xyz);
              vAlive = step(0.001, sc);
              vec3 wc = instanceMatrix[3].xyz;
              vSeed = fract(sin(dot(wc.xz, vec2(43.7, 109.3))) * 43758.5453) * 6.28318;
              float swayX = sin(uTime * 0.55 + vSeed) * 0.14;
              float bobY = (uBiomeMode > 0.5 && uBiomeMode < 1.5)
                ? (fract(uTime * 0.14 + vSeed * 0.159) * 0.55)
                : (sin(uTime * 0.72 + vSeed * 1.3) * 0.16);
              vec3 centerW = vec3(wc.x + swayX * vAlive, wc.y + bobY * vAlive, wc.z);
              vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
              vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
              vec3 worldPos = centerW + (camRight * position.x + camUp * (-position.z)) * sc;
              gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
            #else
              vAlive = 1.0;
              vSeed = 0.0;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            #endif
          }
        `,
        fragmentShader: /* glsl */`
          uniform float uTime;
          uniform float uOpacity;
          uniform float uDuskAmt;
          uniform float uNightAmt;
          uniform float uBiomeMode;
          varying vec2 vUv;
          varying float vAlive;
          varying float vSeed;
          void main() {
            if (vAlive < 0.5 || uOpacity <= 0.005) discard;
            vec2 p = (vUv - 0.5) * 2.0;
            float r2 = dot(p, p);
            if (r2 >= 1.0) discard;
            float edge = smoothstep(1.0, 0.18, r2);
            float sum = 0.0;
            float hot = 0.0;
            bool isAshen = (uBiomeMode > 0.5 && uBiomeMode < 1.5);
            bool isCoastal = (uBiomeMode >= 1.5);
            for (int i = 0; i < 3; i++) {
              float fi = float(i);
              float ph = vSeed + fi * 2.0944;
              vec2 pos;
              float pulse;
              if (isAshen) {
                float rise = fract(uTime * (0.20 + fi * 0.06) + fract(ph * 0.3183));
                float fadeY = smoothstep(0.0, 0.18, rise) * (1.0 - smoothstep(0.72, 1.0, rise));
                pos = vec2(sin(rise * 5.2 + ph) * 0.34, mix(-0.56, 0.58, rise));
                pulse = (0.45 + 0.55 * sin(uTime * 3.1 + ph * 1.9)) * fadeY;
              } else if (isCoastal) {
                pos = vec2(cos(ph) * 0.30 + sin(uTime * (0.75 + fi * 0.14) + ph) * 0.24,
                           sin(ph) * 0.26 + cos(uTime * (0.64 + fi * 0.18) - ph) * 0.20);
                pulse = 0.38 + 0.62 * pow(0.5 + 0.5 * sin(uTime * (2.2 + fi * 0.45) + ph), 2.0);
              } else {
                pos = vec2(cos(ph) * 0.28 + sin(uTime * (0.48 + fi * 0.12) + ph) * 0.28,
                           sin(ph) * 0.22 + cos(uTime * (0.62 - fi * 0.09) + ph * 1.3) * 0.22);
                pulse = 0.34 + 0.66 * pow(0.5 + 0.5 * sin(uTime * (1.55 + fi * 0.35) + ph * 1.6), 1.8);
              }
              vec2 d = p - pos;
              float dd = dot(d, d);
              float core = exp(-dd * 125.0) * pulse;
              float halo = exp(-dd * 24.0) * 0.38 * pulse;
              hot += core;
              sum += core * 0.95 + halo;
            }
            float alpha = clamp(sum * edge * uOpacity, 0.0, 0.72);
            if (alpha <= 0.008) discard;
            vec3 col;
            if (isAshen) {
              vec3 emberBase = vec3(1.00, 0.52, 0.18);
              vec3 emberHot  = vec3(1.00, 0.88, 0.54);
              col = mix(emberBase, emberHot, clamp(hot * 0.78, 0.0, 0.78));
            } else if (isCoastal) {
              vec3 sprayDay  = vec3(0.84, 0.96, 1.00);
              vec3 sprayGold = vec3(1.00, 0.92, 0.68);
              vec3 baseC = mix(sprayDay, sprayGold, clamp(uDuskAmt * 0.75 + 0.25, 0.0, 1.0));
              col = mix(baseC, vec3(0.96, 0.99, 1.00), clamp(hot * 0.70, 0.0, 0.72));
            } else {
              vec3 pollenNoon = vec3(1.00, 0.92, 0.58);
              vec3 pollenDusk = vec3(1.00, 0.78, 0.36);
              vec3 fireflyNgt = vec3(0.88, 1.00, 0.44);
              vec3 baseC = mix(mix(pollenNoon, pollenDusk, clamp(uDuskAmt, 0.0, 1.0)), fireflyNgt, clamp(uNightAmt, 0.0, 1.0));
              col = mix(baseC, vec3(1.00, 0.98, 0.84), clamp(hot * 0.72, 0.0, 0.75));
            }
            gl_FragColor = vec4(col, alpha);
          }
        `,
      });

      const mesh = new THREE.InstancedMesh(this._sparkleDiscGeo, mat, nM);
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;
      mesh.visible = true;

      const dummy = new THREE.Object3D();
      const mTileOf = new Int32Array(nM * 2);
      const coords = [];
      chosen.forEach((s, idx) => {
        const w = this.tileWorld(s.x, s.y);
        const gy = this.getTileGroundY(s.x, s.y);
        const ox = (this._pRand() - 0.5) * 0.72;
        const oz = (this._pRand() - 0.5) * 0.72;
        const oy = mode === 1 ? (0.85 + this._pRand() * 0.95) : (0.90 + this._pRand() * 0.90);
        const sc = 1.02 + this._pRand() * 0.36;
        dummy.position.set(w.x + ox, gy + oy, w.z + oz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(sc);
        dummy.updateMatrix();
        mesh.setMatrixAt(idx, dummy.matrix);
        mTileOf[idx * 2] = s.x;
        mTileOf[idx * 2 + 1] = s.y;
        coords.push(`${s.x},${s.y}`);
      });
      mesh.instanceMatrix.needsUpdate = true;
      this.scene.add(mesh);

      this._biomeMotesMesh = mesh;
      this._biomeMotesMat = mat;
      this._biomeMotesSync = { count: nM, biome, scenario: scKey, mode, active: true, opacity: 0.44, phase: 'noon', coords };
      this._veg.push({
        meshes: [mesh],
        tileOf: mTileOf,
        base: [mesh.instanceMatrix.array.slice()],
      });
    } finally {
      this._phaseRng = null;
    }
  }

  /** Wave 45：原地翻转冒险圣坛/奇观地光晕状态（未访暖金呼吸 -> 访后柔和青黛静息，零 GPU 分配） */
  _syncShrineAuraState(obj) {
    if (!obj || !this._shrineAuraMesh || !this._shrineAuraIdx) return false;
    const entry = this._shrineAuraIdx.get(key(obj.x, obj.y));
    if (!entry) return false;
    const d = obj.data || {};
    const vh = d.visitedHeroes;
    const heroId = this.hero?.id;
    const heroVisited = Array.isArray(vh) && vh.length > 0 && (heroId !== undefined ? vh.includes(heroId) : true);
    const isVis = !!(d.visited || d.cleared || d.claimed || obj.mesh?.userData?._markedVisited || heroVisited);
    if (entry.visited === isVis) return false;
    entry.visited = isVis;
    this._cA.setHex(isVis ? 0x266266 : entry.unvisHex);
    this._shrineAuraMesh.setColorAt(entry.idx, this._cA);
    if (this._shrineAuraMesh.instanceColor) this._shrineAuraMesh.instanceColor.needsUpdate = true;
    return true;
  }

  /** Wave 41：为显影的圣杯埋藏点挂载帝国鎏金升腾神圣微尘双环（复用预热共享 _sparkleDiscGeo -> +0/+0 GPU，随 obj.mesh 迷雾严守零泄漏） */
  _attachGrailSacredMotes(mesh) {
    if (!mesh || mesh.userData.grailSacredMotes) return;
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: this.time || 0 },
        uDuskGlow: { value: clamp(this._duskGlow ?? 0, 0, 1.22) },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uDuskGlow;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r >= 1.0) discard;
          float ang = atan(p.y, p.x);
          float rays = 0.55 + 0.45 * cos(ang * 8.0 - uTime * 1.15);
          float halo = exp(-r * r * 3.2) * (0.48 + 0.24 * rays);
          float ring = exp(-pow((r - 0.62) / 0.10, 2.0)) * 0.56;
          float motes = 0.0;
          for (int i = 0; i < 6; i++) {
            float fi = float(i);
            float ma = uTime * (0.85 + fi * 0.11) + fi * 1.0472;
            float mr = 0.24 + 0.48 * fract(uTime * 0.28 + fi * 0.1667);
            vec2 mp = vec2(cos(ma), sin(ma)) * mr;
            float d2 = dot(p - mp, p - mp);
            motes += exp(-d2 * 135.0) * (0.65 + 0.35 * sin(uTime * 5.4 + fi * 2.0));
          }
          float rimFade = smoothstep(1.0, 0.18, r);
          float todMul = mix(0.84, 1.36, clamp(uDuskGlow, 0.0, 1.22));
          float alpha = clamp((halo + ring + motes) * rimFade * 0.78 * todMul, 0.0, 0.88);
          if (alpha <= 0.008) discard;
          vec3 gold = vec3(1.00, 0.86, 0.30);
          vec3 ivory = vec3(1.00, 0.98, 0.82);
          gl_FragColor = vec4(mix(gold, ivory, clamp(motes * 0.8 + halo * 0.35, 0.0, 1.0)), alpha);
        }
      `,
    });
    const baseDisc = new THREE.Mesh(this._sparkleDiscGeo, mat);
    baseDisc.position.y = 0.095;
    baseDisc.scale.setScalar(1.68);
    baseDisc.receiveShadow = false;
    baseDisc.renderOrder = 4;
    const upperDisc = new THREE.Mesh(this._sparkleDiscGeo, mat);
    upperDisc.position.y = 0.96;
    upperDisc.rotation.x = 0.24;
    upperDisc.scale.setScalar(1.22);
    upperDisc.receiveShadow = false;
    upperDisc.renderOrder = 5;
    mesh.add(baseDisc, upperDisc);
    mesh.userData.grailSacredMotes = { mat, baseDisc, upperDisc };
  }

  // ---------- 对象放置 ----------
  reachableSet() {
    // 从起点 BFS（忽略对象，只看地形；Wave 68：严格同步 findPath 禁止穿水/山对角斜滑规则，杜绝孤角不可达地标）
    const isLandPass = (tx, ty) => this.inBounds(tx, ty) && this.type[tx][ty] !== 'water' && this.type[tx][ty] !== 'mountain';
    const seen = new Set([key(this.startPos.x, this.startPos.y)]);
    const q = [[this.startPos.x, this.startPos.y]];
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        if (!isLandPass(nx, ny) || seen.has(k)) continue;
        if (dx !== 0 && dy !== 0 && (!isLandPass(x + dx, y) || !isLandPass(x, y + dy))) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    return seen;
  }

  placeObjects() {
    this._reseedPhase('objects');
    const reach = this.reachableSet();
    const used = new Set();
    const distStart = (x, y) => Math.max(Math.abs(x - this.startPos.x), Math.abs(y - this.startPos.y));
    const freeTile = (minDist = 5, avoidPath = true, guaranteed = false) => {
      for (let tries = 0; tries < 400; tries++) {
        const x = this._pRandInt(2, MW - 3), y = this._pRandInt(2, MH - 3), k = key(x, y);
        if (this.type[x][y] !== 'grass' || !reach.has(k) || used.has(k)) continue;
        if (avoidPath && this.pathTiles.has(k)) continue;
        if (distStart(x, y) < minDist) continue;
        let ok = true;
        for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++)
          if (used.has(key(x + dx, y + dy))) ok = false;
        if (!ok) continue;
        used.add(k);
        return { x, y };
      }
      if (!guaranteed) return null;
      // 关键地标/方尖碑/传送门/秘境保底扫描：按约束由严到宽遍扫可达地块，确保 100% 必出不漏！
      const passes = [
        { d: minDist, pad: true, path: avoidPath },
        { d: Math.max(5, minDist - 5), pad: true, path: false },
        { d: 4, pad: false, path: false },
      ];
      for (const ps of passes) {
        const cands = [];
        for (let x = 2; x <= MW - 3; x++) for (let y = 2; y <= MH - 3; y++) {
          const k = key(x, y);
          if (this.type[x][y] !== 'grass' || !reach.has(k) || used.has(k) || this.objects.has(k)) continue;
          if (ps.path && this.pathTiles.has(k)) continue;
          if (distStart(x, y) < ps.d) continue;
          if (ps.pad) {
            let ok = true;
            for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++)
              if (used.has(key(x + dx, y + dy))) ok = false;
            if (!ok) continue;
          }
          cands.push({ x, y });
        }
        if (cands.length) {
          const pick = this._pChoice(cands);
          used.add(key(pick.x, pick.y));
          return pick;
        }
      }
      return null;
    };

    // 预先锁定所有固定地标坐标（英雄出生点/主城/黑龙巢穴/敌方主堡），杜绝任何奇观或方尖碑被后续覆盖！
    if (this.startPos) used.add(key(this.startPos.x, this.startPos.y));
    if (this.bossPos) used.add(key(this.bossPos.x, this.bossPos.y));
    if (this.enemyCastlePos) used.add(key(this.enemyCastlePos.x, this.enemyCastlePos.y));

    // 城堡
    this.addObject('castle', this.castlePos.x, this.castlePos.y, {});
    used.add(key(this.castlePos.x, this.castlePos.y));

    // 全局野怪间隔守卫：避免矿场/宝物/奇观/巡逻野怪的警戒圈重叠造成双连埋伏
    const monsterPos = [];
    const farFromMonsters = (x, y, minCheb = 4) =>
      monsterPos.every(mp => Math.max(Math.abs(mp.x - x), Math.abs(mp.y - y)) > minCheb);
    const placeGuardNear = (px, py, mt, mult) => {
      const g = this.freeNeighbor(px, py, used, reach);
      if (!g) return false;
      if (!farFromMonsters(g.x, g.y, 4)) return false;
      this.addMonster(g.x, g.y, mt, mult);
      used.add(key(g.x, g.y));
      monsterPos.push({ x: g.x, y: g.y });
      return true;
    };
    const freeGuardedTile = (minDist) => {
      for (let t = 0; t < 10; t++) {
        const cand = freeTile(minDist);
        if (!cand) return null;
        if (farFromMonsters(cand.x, cand.y, 5) || t === 9) return cand;
        used.delete(key(cand.x, cand.y));
      }
      return null;
    };

    // 矿场 + 守卫
    for (const mk of ['sawmill', 'ore', 'gold']) {
      const p = freeGuardedTile(6); if (!p) continue;
      this.addObject('mine', p.x, p.y, { mine: mk, owned: false });
      placeGuardNear(p.x, p.y, mk === 'gold' ? 'ghost' : 'skeleton', 1.0);
    }

    // 宝物 + 守卫（4 件经典基础宝物 + 剧本附加传奇/史诗神器）
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    for (const ak of Object.keys(ARTIFACTS)) {
      const p = freeGuardedTile(8); if (!p) continue;
      this.addObject('artifact', p.x, p.y, { art: ak });
      placeGuardNear(p.x, p.y, this._pChoice(['orc', 'ghost', 'skeleton']), 1.3);
    }
    const extraArtPool = Object.keys(ARTIFACTS_FULL).filter(k => !ARTIFACTS[k]);
    const extraArtCount = scDef.extraArtifacts || 3;
    for (let ai = 0; ai < extraArtCount && extraArtPool.length; ai++) {
      const pickIdx = this._pRandInt(0, extraArtPool.length - 1);
      const ak = extraArtPool.splice(pickIdx, 1)[0];
      const p = freeGuardedTile(12); if (!p) continue;
      this.addObject('artifact', p.x, p.y, { art: ak });
      placeGuardNear(p.x, p.y, this._pChoice(['ghost', 'orc']), 1.55);
    }

    // 大地图奇观地标：3 座方尖碑（100% 保底必出，集齐揭示圣杯）+ 风车/水井/马厩/角斗场/瞭望塔/圣殿/隐士屋/野外兵营
    for (let oi = 0; oi < 3; oi++) {
      const p = freeTile(9 + oi * 4, true, true); if (!p) continue;
      this.addObject('landmark', p.x, p.y, { landmark: 'obelisk', visited: false });
    }
    const landmarkPool = [
      'windmill', 'windmill', 'well', 'stables', 'tower', 'arena', 'shrine', 'witch_hut',
      'dwelling_archer', 'dwelling_griffin', 'dwelling_swordsman', 'mercenary_camp',
    ];
    for (const lk of landmarkPool.slice(0, Math.max(12, scDef.extraLandmarks || 12))) {
      const minD = lk.startsWith('dwelling') || lk === 'arena' || lk === 'shrine' || lk === 'mercenary_camp' ? 9 : 5;
      const p = freeTile(minD); if (!p) continue;
      const lDef = LANDMARKS[lk];
      const lData = { landmark: lk, visited: false, lastWeek: 0, lastDay: 0, visitedHeroes: [] };
      if (lDef?.weeklyStock) lData.stock = lDef.weeklyStock;
      if (lDef?.mercenary) {
        lData.mercStock = {};
        for (const m of MERCENARY_POOL) lData.mercStock[m.type] = m.weeklyStock;
      }
      this.addObject('landmark', p.x, p.y, lData);
      // 珍贵野外兵营与圣殿配备守卫
      if (lk.startsWith('dwelling') || lk === 'shrine') {
        placeGuardNear(p.x, p.y, this._pChoice(['wolf', 'skeleton', 'orc']), 1.15);
      }
    }
    // 双向星界传送门（南门近主场 / 北门通远方）+ 远古失落宝库秘境 + 魔法学院 + 龙之圣殿（100% 保底生成）
    const pSouth = freeTile(6, true, true), pNorth = freeTile(15, true, true);
    if (pSouth && pNorth) {
      this.addObject('landmark', pSouth.x, pSouth.y, { landmark: 'portal_a', visited: false });
      this.addObject('landmark', pNorth.x, pNorth.y, { landmark: 'portal_b', visited: false });
    }
    const pVault = freeTile(11, true, true);
    if (pVault) {
      this.addObject('landmark', pVault.x, pVault.y, { landmark: 'vault', cleared: false, visited: false });
    }
    // 经典 H3 帝国魔法学院（4 门随机精选英雄技能课程，支持付费精修至宗师！）
    const pUniv = freeTile(8, true, true);
    if (pUniv) {
      const pool = Object.keys(SKILLS).slice();
      const courses = [];
      while (courses.length < 4 && pool.length) {
        const idx = this._pRandInt(0, pool.length - 1);
        courses.push(pool.splice(idx, 1)[0]);
      }
      this.addObject('landmark', pUniv.x, pUniv.y, { landmark: 'university', courses, visitedHeroes: [] });
    }
    // 经典 H3 传说秘境【上古龙之圣殿】（高危高回报：5000 金币 + 2 件高阶传奇神器）
    const pUtopia = freeTile(13, true, true);
    if (pUtopia) {
      this.addObject('landmark', pUtopia.x, pUtopia.y, { landmark: 'dragon_utopia', cleared: false, visited: false });
    }
    // 经典 H3 第 18 大地标【先知任务神龛】（随机生成动态悬赏任务，完成即可回神龛领大奖！）
    const pSeer = freeTile(6, true, true);
    if (pSeer) {
      const qTypes = ['slay_foes', 'level_hero', 'claim_mines'];
      const questKind = this._pChoice(qTypes);
      this.addObject('landmark', pSeer.x, pSeer.y, { landmark: 'seer_hut', questKind, accepted: false, claimed: false, visited: false });
    }
    // 经典 H3 第 19 大地标【启蒙图书馆】（英雄达 Lv.4+ 研读古代典籍，永久 攻+2/防+2/魔+4/移+2！）
    const pLib = freeTile(8, true, true);
    if (pLib) {
      this.addObject('landmark', pLib.x, pLib.y, { landmark: 'library', visitedHeroes: [] });
    }
    // 经典 H3 第 20 大地标【战旗集会坛】（誓师加移动力 +3，并赋予下场战斗全军士气/幸运 +12%！）
    const pRally = freeTile(5, true, true);
    if (pRally) {
      this.addObject('landmark', pRally.x, pRally.y, { landmark: 'rally_flag', usedDays: {} });
    }
    // 经典 H3 第 21 大地标【星辰灯塔】（伫立于远离城堡 >=4 格的临海可达崖岸，绝不遮挡主城剪影）
    const coastCands = [];
    for (let x = 2; x <= MW - 3; x++) for (let y = 2; y <= MH - 3; y++) {
      const k = key(x, y);
      if (this.type[x][y] !== 'grass' || !reach.has(k) || used.has(k) || this.objects.has(k) || this.pathTiles.has(k)) continue;
      if (distStart(x, y) < 6) continue;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 4.5) continue;
      const nearSea = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.type[x + dx]?.[y + dy] === 'water');
      if (nearSea) coastCands.push({ x, y });
    }
    let pLight = coastCands.length ? this._pChoice(coastCands) : freeTile(7, true, true);
    if (pLight) {
      used.add(key(pLight.x, pLight.y));
      this.addObject('landmark', pLight.x, pLight.y, { landmark: 'lighthouse', visited: false });
    }
    // 经典 H3 第 22 大地标【星界魔力漩涡】（每周一次将英雄当前魔力超载至 2× mpMax！）
    const pVortex = freeTile(7, true, true);
    if (pVortex) {
      this.addObject('landmark', pVortex.x, pVortex.y, { landmark: 'mana_vortex', lastWeek: 0 });
    }

    // 普通野怪（严格保持警戒圈间隔，杜绝双连埋伏重叠）
    const monsterTypes = ['wolf', 'wolf', 'skeleton', 'skeleton', 'orc', 'orc', 'ghost', 'wolf', 'orc', 'ghost'];
    for (const mt of monsterTypes) {
      let p = null;
      for (let t = 0; t < 12 && !p; t++) {
        const cand = freeTile(6);
        if (!cand) break;
        if (farFromMonsters(cand.x, cand.y, 4)) p = cand;
        else used.delete(key(cand.x, cand.y));
      }
      if (!p) continue;
      this.addMonster(p.x, p.y, mt, 1.0);
      monsterPos.push(p);
    }

    // 资源拾取
    const pickups = ['gold', 'gold', 'gold', 'gold', 'chest', 'chest', 'wood', 'wood', 'wood', 'ore', 'ore', 'ore', 'gold', 'chest'];
    for (const pk of pickups) {
      const p = freeTile(3, false); if (!p) continue;
      const amount = pk === 'gold' ? this._pRandInt(3, 8) * 100 : pk === 'chest' ? this._pRandInt(8, 16) * 100 : this._pRandInt(4, 8);
      this.addObject('pickup', p.x, p.y, { res: pk, amount });
    }

    // 决胜战兵力随难度与剧本缩放（difficulty.js 的 bossScale：0.7 / 1.0 / 1.4）。
    const bMult = DIFF.bossScale * (scDef.bossGuardMult || 1.0);
    const bs = n => Math.max(1, Math.round(n * bMult));

    // Boss 黑龙巢穴
    this.addObject('monster', this.bossPos.x, this.bossPos.y, {
      stacks: [{ type: 'dragon', count: bs(2) }, { type: 'ghost', count: bs(10) }, { type: 'orc', count: bs(15) }],
      reward: 5000, boss: true, name: '黑龙巢穴',
    });

    // 敌方城堡（定期派出敌方英雄）
    this.addObject('enemyCastle', this.enemyCastlePos.x, this.enemyCastlePos.y, {
      stacks: [{ type: 'orc', count: bs(12) }, { type: 'skeleton', count: bs(18) }, { type: 'wolf', count: bs(10) }, { type: 'ghost', count: bs(6) }],
      reward: 3000, name: '暗影要塞',
    });
    used.add(key(this.enemyCastlePos.x, this.enemyCastlePos.y));
    const ep = this.freeNeighbor(this.enemyCastlePos.x, this.enemyCastlePos.y, used, reach);
    if (ep) this.spawnEnemyHero(ep.x, ep.y);

    // 「双王争霸」剧本额外放置第二座敌方要塞！
    if ((scDef.enemyCastles || 1) >= 2) {
      const c2 = freeTile(16, true, true);
      if (c2) {
        this.addObject('enemyCastle', c2.x, c2.y, {
          stacks: [{ type: 'orc', count: bs(10) }, { type: 'skeleton', count: bs(16) }, { type: 'ghost', count: bs(8) }],
          reward: 3200, name: '血棘堡垒',
        });
        const ep2 = this.freeNeighbor(c2.x, c2.y, used, reach);
        if (ep2) this.spawnEnemyHero(ep2.x, ep2.y);
      }
    }
  }

  // 敌方英雄军队（随天数增强，系数受难度控制）
  enemyArmyComp(day) {
    const r = DIFF.enemyArmyDayRate;
    const army = [
      { type: 'skeleton', count: 8 + Math.floor(day * r.skeleton) },
      { type: 'orc', count: 5 + Math.floor(day * r.orc) },
      { type: 'wolf', count: 6 + Math.floor(day * r.wolf) },
    ];
    if (day >= DIFF.enemyGhostDay) army.push({ type: 'ghost', count: 3 + Math.floor(day / 5) });
    if (day >= DIFF.enemyDragonDay) army.push({ type: 'dragon', count: 1 });
    return army;
  }
  spawnEnemyHero(x, y) {
    const names = ['黑暗骑士', '亡灵巫师', '野蛮人王', '暗影领主'];
    return this.addEnemyHero(x, y, this.enemyArmyComp(this.day), names[this.spawnCount++ % names.length]);
  }

  freeNeighbor(x, y, used, reach) {
    const offRoad = [];
    const onRoad = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (this.inBounds(nx, ny) && this.type[nx][ny] === 'grass' && !used.has(k) && reach.has(k) && !this.objects.has(k)) {
        if (this.pathTiles.has(k)) onRoad.push({ x: nx, y: ny });
        else offRoad.push({ x: nx, y: ny });
      }
    }
    // Wave 68：守卫/敌方领主优先避开皇家驿道窄桥，杜绝 1 格咽喉路被阻塞
    const pool = offRoad.length ? offRoad : onRoad;
    return pool.length ? this._pChoice(pool) : null;
  }

  addMonster(x, y, type, scale) {
    const d = Math.max(Math.abs(x - this.startPos.x), Math.abs(y - this.startPos.y));
    const base = { wolf: [10, 18], skeleton: [12, 20], orc: [8, 14], ghost: [6, 10] }[type];
    const count = Math.round(this._pRandInt(base[0], base[1]) * (1 + d / DIFF.monsterDistFactor) * scale * DIFF.monsterScale);
    // 兵力多时拆成多队列，战斗更难缠
    const parts = count >= 24 ? 3 : count >= 10 ? 2 : 1;
    const stacks = [];
    for (let i = 0; i < parts; i++) stacks.push({ type, count: Math.ceil(count / parts) });
    const total = stacks.reduce((s, st) => s + st.count, 0);
    const hpSum = UNITS[type].hp * total;
    this.addObject('monster', x, y, {
      stacks,
      reward: Math.round(hpSum * 2.5 * DIFF.monsterRewardRate) + 100,
      baseCounts: stacks.map(s => s.count), // 记录基础兵力，供线性成长用
      growCount: 0,
    });
  }

  /** 按城堡建筑升级档位动态计算王国城堡浮标高度（避免城堡/圣杯竣工后浮标与圣杯金环重叠） */
  _castleLabelY(upgrades = {}) {
    if (upgrades.grail_shrine) return 7.35;
    if (upgrades.castle_keep) return 7.15;
    if (upgrades.citadel) return 6.35;
    return 5.8;
  }

  addObject(kind, x, y, data) {
    let mesh, labelText = '', labelY = 2.2, labelColor = '#fff4d6', labelBorder = 'rgba(218,179,90,0.85)';
    if (kind === 'castle') {
      mesh = createCastle('player', data.upgrades || {});
      this._attachCastleTerritoryAura(mesh, 'player');
      labelText = localizeWorldName(data.name || '王国城堡', 'Kingdom Castle');
      labelY = this._castleLabelY(data.upgrades || {});
      labelColor = '#a8d4ff';
      labelBorder = 'rgba(79,159,255,0.9)';
    }
    else if (kind === 'enemyCastle') {
      mesh = createCastle('enemy', { citadel: true });
      this._attachCastleTerritoryAura(mesh, 'enemy');
      labelText = localizeWorldName(data.name || '敌方城堡', 'Dread Citadel');
      labelY = 6.1;
      labelColor = '#ffaca0';
      labelBorder = 'rgba(239,68,68,0.9)';
    }
    else if (kind === 'mine') {
      mesh = createMine(data.mine);
      labelText = getLang() === 'en' ? (WORLD_MINE_EN[data.mine] || 'Mine') : MINES[data.mine].name;
      labelY = 2.3;
      const mineOwner = data.owner || (data.owned ? 'player' : null);
      // Wave 27：中立未占领矿场暖琥珀微光探索环 + 已占领矿场迎风燕尾阵营旗（全复用预热共享几何体 -> geoΔ=0, texΔ=0）
      this._attachMineShimmer(mesh, !mineOwner);
      if (mineOwner) this._attachMineFlag(mesh, mineOwner);
    }
    else if (kind === 'pickup') {
      mesh = makePickup(data.res);
      // Wave 13：资源拾取物轻柔微光星芒（复用共享 makeSoftParticleTexture -> +0 贴图/+0 几何体，受迷雾自动隐藏）
      const glintHex = data.res === 'wood' ? 0xbbf7d0 : (data.res === 'ore' ? 0xbae6fd : 0xffe484);
      const glintMat = new THREE.SpriteMaterial({
        map: makeSoftParticleTexture(),
        color: glintHex,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const glint = new THREE.Sprite(glintMat);
      glint.position.set(0.10, 0.56, 0.08);
      glint.scale.setScalar(0.42);
      mesh.add(glint);
      mesh.userData.glintSprite = glint;
      labelText = getLang() === 'en'
        ? (WORLD_PICKUP_EN[data.res] || 'Supply')
        : ({ gold: '金币', wood: '木材', ore: '矿石', chest: '宝箱' }[data.res]);
      labelY = 1.65;
    }
    else if (kind === 'artifact') {
      const aDef = ARTIFACTS_FULL[data.art] || ARTIFACTS[data.art] || { name: '宝物', color: 0xffd76b };
      mesh = makeArtifact(aDef.color);
      // 传奇宝物底环微光与周期星辉闪烁（共享预热 _artifactHaloGeo + makeSoftParticleTexture -> 零冗余显存）
      if (!this._artifactHaloGeo) this._prewarmSharedEffectGeos();
      const halo = new THREE.Mesh(
        this._artifactHaloGeo,
        new THREE.MeshBasicMaterial({ color: aDef.color || 0xffd76b, transparent: true, opacity: 0.72 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.08;
      mesh.add(halo);
      mesh.userData.artifactHalo = halo;
      const artGlintMat = new THREE.SpriteMaterial({
        map: makeSoftParticleTexture(),
        color: aDef.color || 0xffd76b,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const artGlint = new THREE.Sprite(artGlintMat);
      artGlint.position.set(0, 0.68, 0);
      artGlint.scale.setScalar(0.66);
      mesh.add(artGlint);
      mesh.userData.glintSprite = artGlint;
      labelText = getLang() === 'en' ? (WORLD_ARTIFACT_EN[data.art] || 'Relic') : aDef.name;
      labelY = 1.95;
      labelColor = '#e9d5ff';
      labelBorder = 'rgba(192,132,252,0.9)';
    }
    else if (kind === 'landmark') {
      const lm = LANDMARKS[data.landmark] || { name: '奇观' };
      mesh = createLandmark(data.landmark);
      // 交互式奇观地标金环就绪提示（共享环形几何体，已参悟/已通关自动隐藏，周常奇观每周刷新恢复）
      const lk = data.landmark;
      if (lk && lk !== 'portal_a' && lk !== 'portal_b' && lk !== 'grail_site') {
        const ready = !(data.visited || data.cleared || data.claimed);
        this._attachLandmarkReadyRing(mesh, ready, lk);
      }
      if (lk === 'grail_site') {
        this._attachGrailSacredMotes(mesh);
      }
      // Wave 13：海岸灯塔/瞭望塔黄昏与夜间旋转柔光灯束增强（零额外贴图，全部挂于灯塔节点下随迷雾严格显隐）
      if ((lk === 'lighthouse' || lk === 'tower') && mesh.userData.beaconSpin) {
        const hub = mesh.userData.beaconSpin;
        const seenMats = new Set();
        const beamMats = [];
        hub.traverse(ch => {
          if (ch.isMesh && ch.material && ch.material.transparent && !seenMats.has(ch.material)) {
            seenMats.add(ch.material);
            beamMats.push({ mat: ch.material, base: ch.material.opacity ?? 0.5 });
          }
        });
        const softTex = makeSoftParticleTexture();
        const haloMat = new THREE.SpriteMaterial({
          map: softTex,
          color: 0xffdf80,
          transparent: true,
          opacity: 0.14,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const lanternHalo = new THREE.Sprite(haloMat);
        lanternHalo.scale.setScalar(1.45);
        hub.add(lanternHalo);
        const sweepSprites = [];
        let seaSweep = null;
        let seaSweepMat = null;
        if (lk === 'lighthouse') {
          for (const dir of [-1, 1]) {
            const pMat = new THREE.SpriteMaterial({
              map: softTex,
              color: 0xffea9c,
              transparent: true,
              opacity: 0,
              depthWrite: false,
              blending: THREE.AdditiveBlending,
            });
            const plume = new THREE.Sprite(pMat);
            plume.position.set(dir * 1.65, -0.05, 0);
            plume.scale.set(2.55, 1.08, 1);
            plume.visible = false;
            hub.add(plume);
            sweepSprites.push(plume);
          }
          // Wave 30：黄昏/夜间海岸灯塔双束海面柔光扫射倒影（100% 复用预热共享 _lighthouseSeaSweepGeo -> geoΔ=0, texΔ=0，严格仅在海面一侧及黄昏/夜间显露并随迷雾隐藏）
          if (!this._lighthouseSeaSweepGeo) this._prewarmSharedEffectGeos();
          let sxSum = 0, szSum = 0;
          for (let dx = -3; dx <= 3; dx++) for (let dy = -3; dy <= 3; dy++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (!this.inBounds(nx, ny) || this.type?.[nx]?.[ny] === 'water') {
              const wgt = 1 / Math.hypot(dx, dy);
              sxSum += dx * wgt;
              szSum += dy * wgt;
            }
          }
          const sLen = Math.hypot(sxSum, szSum) || 1;
          const seaDir = new THREE.Vector2(sxSum / sLen, szSum / sLen);
          const lhW = this.tileWorld(x, y);
          seaSweepMat = new THREE.ShaderMaterial({
            transparent: true,
            depthTest: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            polygonOffset: true,
            polygonOffsetFactor: -2,
            polygonOffsetUnits: -2,
            uniforms: {
              uTime: { value: 0 },
              uOpacity: { value: 0 },
              uDusk: { value: 0 },
              uNight: { value: 0 },
              uLighthouseXZ: { value: new THREE.Vector2(lhW.x, lhW.z) },
              uSeaDir: { value: seaDir },
            },
            vertexShader: /* glsl */`
              varying vec2 vLocalXZ;
              varying vec2 vWorldXZ;
              void main() {
                vLocalXZ = position.xz;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vWorldXZ = wp.xz;
                gl_Position = projectionMatrix * viewMatrix * wp;
              }
            `,
            fragmentShader: /* glsl */`
              uniform float uTime;
              uniform float uOpacity;
              uniform float uDusk;
              uniform float uNight;
              uniform vec2 uLighthouseXZ;
              uniform vec2 uSeaDir;
              varying vec2 vLocalXZ;
              varying vec2 vWorldXZ;
              void main() {
                if (uOpacity <= 0.006) discard;
                float r = length(vLocalXZ);
                if (r < 0.95 || r > 6.90) discard;
                // 严格软裁剪至邻海方向一侧，绝不向陆地泛出刺眼光斑
                vec2 wRel = vWorldXZ - uLighthouseXZ;
                float seaDot = dot(normalize(wRel + vec2(1e-5)), uSeaDir);
                float seaMask = smoothstep(-0.08, 0.42, seaDot);
                if (seaMask <= 0.01) discard;
                // 与灯塔顶部 ±X 双灯束精确同相的锥形海面扫射倒影（Wave 45：双频海浪同步节拍 1.85 rad/s + 黄昏琥珀玫金/星夜暖银金和谐色温）
                float absX = abs(vLocalXZ.x);
                float absZ = abs(vLocalXZ.y);
                float coneWidth = 0.25 + r * 0.27;
                float beamCore = exp(-pow(absZ / coneWidth, 2.0)) * smoothstep(0.32, 1.30, absX);
                float radialEnv = smoothstep(0.95, 2.15, r) * (1.0 - smoothstep(4.5, 6.90, r));
                float w1 = 0.5 + 0.5 * sin(r * 4.4 - uTime * 1.85);
                float w2 = 0.5 + 0.5 * sin(absZ * 7.2 + r * 2.1 + uTime * 2.6);
                float crest = pow(w1 * w2, 1.6);
                float waveGlint = 0.66 + 0.34 * (w1 * 0.62 + crest * 0.55);
                float a = clamp(beamCore * radialEnv * seaMask * waveGlint * uOpacity, 0.0, 0.64);
                if (a <= 0.008) discard;
                vec3 duskNear = vec3(1.00, 0.89, 0.62);
                vec3 duskFar  = vec3(1.00, 0.66, 0.34);
                vec3 nightNear = vec3(1.00, 0.96, 0.82);
                vec3 nightFar  = vec3(0.84, 0.88, 0.72);
                vec3 nearCol = mix(duskNear, nightNear, clamp(uNight, 0.0, 1.0));
                vec3 farCol  = mix(duskFar,  nightFar,  clamp(uNight, 0.0, 1.0));
                vec3 col = mix(nearCol, farCol, smoothstep(1.4, 5.8, r)) + vec3(0.14, 0.12, 0.08) * crest;
                gl_FragColor = vec4(col, a);
              }
            `,
          });
          seaSweep = new THREE.Mesh(this._lighthouseSeaSweepGeo, seaSweepMat);
          seaSweep.position.set(0, -0.47 - lhW.y, 0);
          seaSweep.receiveShadow = false;
          seaSweep.castShadow = false;
          seaSweep.renderOrder = 3;
          seaSweep.visible = false;
          mesh.add(seaSweep);
        }
        mesh.userData.lighthouseFx = { kind: lk, hub, beamMats, lanternHalo, sweepSprites, seaSweep, seaSweepMat };
      }
      labelText = getLang() === 'en'
        ? (WORLD_LANDMARK_EN[data.landmark] || 'Landmark')
        : (data.landmark === 'grail_site' ? '★ 传说圣杯 ★' : lm.name);
      labelY = data.landmark === 'tower' || data.landmark === 'obelisk' ? 3.2 : (data.landmark === 'dragon_utopia' ? 3.05 : (data.landmark === 'library' ? 2.95 : 2.45));
      labelColor = data.landmark === 'grail_site' || data.landmark === 'dragon_utopia' ? '#fde047' : '#a7f3d0';
      labelBorder = data.landmark === 'dragon_utopia' ? 'rgba(239,68,68,0.92)' : (data.landmark === 'grail_site' ? 'rgba(253,224,71,0.95)' : 'rgba(52,211,153,0.85)');
    }
    else if (kind === 'monster') {
      const mainType = data.stacks[0].type;
      mesh = createUnit(mainType, 1);
      // scale 必须作用到 factory.finalize 返回的 wrapper：wrapper 内 root.position.y = -minY
      // 是自动落地补偿量，只缩放 root 会让补偿量不跟着放大，模型底部沉进地面（boss 龙尤其明显）。
      // 缩放 wrapper 则补偿量一起缩放，底部始终贴合 y=0。与 refreshObjectMeshes 保持一致。
      mesh.scale.multiplyScalar(data.boss ? 1.5 : 1.15);
      const total = data.stacks.reduce((s, st) => s + st.count, 0);
      // Wave 6：强力野怪营地旁雕塑篝火（6 块倒角护炉卵石环 + 4 根交错炭焦橡木柴薪 + 3 簇扭曲跃动 3D 火舌，共享几何与材质零 GPU 泄漏）
      if (total >= 14 || data.boss) {
        if (!this._campHearthGeo || !this._campLogGeo || !this._campFlameGeo) this._prewarmSharedEffectGeos();
        if (!this._campHearthMat) {
          const chTex = makeEnvCliffTextures('basalt');
          this._campHearthMat = new THREE.MeshStandardMaterial({
            color: 0x867c82, map: chTex.map, bumpMap: chTex.bumpMap, bumpScale: 0.042,
            roughness: 0.90, metalness: 0.05, envMapIntensity: 0.30,
          });
          this._campHearthMat.userData.shared = true;
        }
        if (!this._campLogsMat) {
          const clTex = makeEnvBarkTextures('charred');
          this._campLogsMat = new THREE.MeshStandardMaterial({
            color: 0x8a6448, map: clTex.map, bumpMap: clTex.bumpMap, bumpScale: 0.040,
            roughness: 0.90, metalness: 0.02, envMapIntensity: 0.28,
          });
          this._campLogsMat.userData.shared = true;
        }
        const camp = new THREE.Group();
        const hearth = new THREE.Mesh(this._campHearthGeo, this._campHearthMat);
        const logs = new THREE.Mesh(this._campLogGeo, this._campLogsMat);
        const flameMat = new THREE.MeshStandardMaterial({
          color: data.boss ? 0xff6a20 : 0xffb838,
          emissive: data.boss ? 0xff2c06 : 0xff6e10,
          emissiveIntensity: 1.18,
          roughness: 0.30,
          metalness: 0.02,
          envMapIntensity: 0.25,
        });
        const ember = new THREE.Mesh(this._campFlameGeo, flameMat);
        ember.userData.lamp = true;
        camp.add(hearth, logs, ember);
        camp.position.set(0.55, 0, 0.42);
        mesh.add(camp);
      }
      labelText = data.name
        ? localizeWorldName(data.name, data.boss ? 'Dragon Lair' : `${unitName(mainType, UNITS[mainType].name)} x${total}`)
        : `${unitName(mainType, UNITS[mainType].name)} x${total}`;
      labelY = data.boss ? 3.4 : 2.15;
      labelColor = data.boss ? '#ffd76b' : '#ffb4a8';
      labelBorder = data.boss ? 'rgba(245,158,11,0.95)' : 'rgba(239,68,68,0.88)';
    }
    const w = this.tileWorld(x, y);
    mesh.position.set(w.x, w.y, w.z);
    mesh.userData.tile = { x, y };
    this.scene.add(mesh);
    const label = makeTextSprite(labelText, { scale: 0.85, color: labelColor, border: labelBorder });
    label.userData.labelText = labelText;
    label.position.set(w.x, w.y + labelY, w.z);
    this.scene.add(label);
    const obj = { kind, x, y, mesh, label, data, baseY: w.y };
    const prevObj = this.objects.get(key(x, y));
    if (prevObj) this.removeObject(prevObj);
    this.objects.set(key(x, y), obj);
    this._worldStateRev = (this._worldStateRev || 0) + 1;
    // 登记夜间发光材质（自动去重，兼容全局共享灯窗材质池）
    this._registerLampMats(mesh);
    if (kind === 'artifact' || kind === 'pickup' || kind === 'monster' || kind === 'mine' ||
        kind === 'castle' || kind === 'enemyCastle' || kind === 'landmark') this.animated.push(obj);
    return obj;
  }

  _registerLampMats(root) {
    if (!root) return;
    root.traverse((o) => {
      if (o.userData?.lamp && o.material && !this.lampMats.includes(o.material)) {
        this.lampMats.push(o.material);
      }
    });
  }

  /** Wave 34：为城堡挂载共享几何体阵营领土地面光环（玩家皇家蔚蓝 / 敌方绯红余烬，100% 复用预热 _readyRingGeo -> +0/+0 GPU，随城堡迷雾自动隐匿） */
  _attachCastleTerritoryAura(mesh, faction = 'player') {
    if (!mesh || mesh.userData.territoryAura) return;
    if (!this._readyRingGeo) this._prewarmSharedEffectGeos();
    const isEnemy = faction === 'enemy';
    const cbNow = isWorldCbMode();
    const mat = new THREE.MeshBasicMaterial({
      color: isEnemy ? (cbNow ? 0xd55e00 : 0xef4444) : (cbNow ? 0x56b4e9 : 0x38bdf8),
      transparent: true,
      opacity: isEnemy ? 0.34 : 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(this._readyRingGeo, mat);
    ring.position.y = 0.09;
    ring.scale.setScalar(2.38);
    ring.receiveShadow = false;
    ring.renderOrder = 3;
    ring.userData.faction = faction;
    mesh.add(ring);
    mesh.userData.territoryAura = ring;

    // Wave 41：城堡黄昏/夜间庄严慢呼吸炉火暖晕（正午严守隐藏零影响，复用预热共享 _sparkleDiscGeo + makeSoftParticleTexture -> +0/+0 GPU）
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const hearthMat = new THREE.MeshBasicMaterial({
      map: makeSoftParticleTexture(),
      color: isEnemy ? 0xf43f5e : 0xffc462,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const hearth = new THREE.Mesh(this._sparkleDiscGeo, hearthMat);
    hearth.position.y = 0.082;
    hearth.scale.setScalar(3.15);
    hearth.receiveShadow = false;
    hearth.castShadow = false;
    hearth.renderOrder = 3;
    hearth.visible = false;
    hearth.userData.faction = faction;
    mesh.add(hearth);
    mesh.userData.hearthHalo = hearth;
  }

  /** Wave 34：攻陷敌方城堡后瞬时无缝收复为我方皇家蓝色前线要塞（同步翻转领土光环、旗帜、夜间火星赤红->暖金、烟囱青烟、lampMats 与小地图/战略沙盘阵营归属 -> 精确 +0/+0 GPU） */
  captureEnemyCastle(obj, { silent = false } = {}) {
    if (!obj || obj.kind !== 'enemyCastle') return null;
    const { x, y } = obj;
    const oldName = obj.data?.name || '暗影要塞';
    // 1) 清理旧敌堡残留的非共享夜间灯火材质引用，防止 lampMats 悬挂已销毁材质（保留共享材质池供其余城堡/地标复用）
    if (obj.mesh && this.lampMats?.length) {
      const oldMats = new Set();
      obj.mesh.traverse(o => { if (o.userData?.lamp && o.material && !o.material.userData?.shared) oldMats.add(o.material); });
      if (oldMats.size) this.lampMats = this.lampMats.filter(m => !oldMats.has(m));
    }
    this.removeObject(obj);
    // 2) 重建我方皇家蓝前线要塞（自动挂载皇家蓝阵营旗帜与领土光环）
    const captured = this.addObject('castle', x, y, {
      captured: true,
      name: `光复 · ${oldName}`,
      upgrades: { citadel: true },
    });
    // 3) 零分配原地翻转该城堡的夜间壁炉火星发射器与火星槽色彩（赤红 0xff4d6d -> 皇家暖金 0xffc857）
    if (this._castleSparkEmitters && this._castleSparkPool) {
      const w = this.tileWorld(x, y);
      for (let ei = 0; ei < this._castleSparkEmitters.length; ei++) {
        const em = this._castleSparkEmitters[ei];
        if (em.tx === x && em.ty === y && em.kind === 'enemy') {
          em.kind = 'player';
          em.obj = captured;
          em.x = w.x + 0.72;
          em.y = w.y + 3.48;
          em.z = w.z - 0.34;
          em.riseH = 2.35;
          for (let si = 0; si < this._castleSparkPool.length; si++) {
            const sp = this._castleSparkPool[si];
            if (sp.emIdx === ei && this._castleSparkInst) {
              this._castleSparkInst.setColorAt(sp.idx, this._cA.setHex(0xffc857));
              this._castleSparkInst.instanceColor.needsUpdate = true;
            }
          }
        }
      }
    }
    // 4) 零分配原地翻转该城堡烟囱炊烟色泽（暗影灰烟 -> 温暖皇家壁炉象牙炊烟）
    if (this._smokeEmitters && this._smokePoints) {
      const cAttr = this._smokePoints.geometry?.attributes?.aColor;
      const meta = this._smokePoints.userData?.meta;
      let dirtySmoke = false;
      for (let ei = 0; ei < this._smokeEmitters.length; ei++) {
        const em = this._smokeEmitters[ei];
        if (em.tx === x && em.ty === y && em.kind === 'enemyCastle') {
          em.kind = 'castle';
          em.r = 0.95; em.g = 0.92; em.b = 0.88;
          em.riseH = 2.55;
          if (cAttr && meta) {
            for (let pi = 0; pi < meta.length; pi++) {
              if (meta[pi].emIdx === ei) {
                cAttr.array[pi * 3] = em.r;
                cAttr.array[pi * 3 + 1] = em.g;
                cAttr.array[pi * 3 + 2] = em.b;
              }
            }
            dirtySmoke = true;
          }
        }
      }
      if (dirtySmoke && cAttr) cAttr.needsUpdate = true;
    }
    // 5) Wave 50：同步翻转副城/敌堡夜间炉火点光源阵营色彩（敌军绯红 -> 皇家暖金）
    if (this._secondaryCastleLights && this._secondaryCastleLights.length) {
      for (let si = 0; si < this._secondaryCastleLights.length; si++) {
        const sc = this._secondaryCastleLights[si];
        if (sc.tx === x && sc.ty === y) {
          sc.isEnemy = false;
          sc.light.color.setHex(0xffb454);
        }
      }
    }
    this.updateFog();
    this.updateDayNight(true);
    this._worldStateRev = (this._worldStateRev || 0) + 1;
    if (!silent) {
      this.spawnCaptureRing(x, y, 0x38bdf8);
      this.spawnCelebrationBurst(x, y, null, 'victory');
      this.boostHeroTrail(3.0);
    }
    return captured;
  }

  /** 根据城镇建设进度实时升级大地图城堡 3D 模型 */
  rebuildCastleVisual(upgrades = {}) {
    const castle = [...this.objects.values()].find(o => o.kind === 'castle' && !o.data?.captured);
    if (!castle) return;
    castle.data.upgrades = { ...upgrades };
    const old = castle.mesh;
    const neu = createCastle('player', castle.data.upgrades);
    this._attachCastleTerritoryAura(neu, 'player');
    neu.position.copy(old.position);
    neu.userData.tile = old.userData.tile;
    const oldMats = new Set();
    old.traverse(o => { if (o.userData.lamp && o.material && !o.material.userData?.shared) oldMats.add(o.material); });
    if (oldMats.size) this.lampMats = this.lampMats.filter(m => !oldMats.has(m));
    this.scene.remove(old);
    disposeObject3D(old);
    this.scene.add(neu);
    castle.mesh = neu;
    if (castle.label) castle.label.position.y = castle.baseY + this._castleLabelY(castle.data.upgrades);
    this._registerLampMats(neu);
    this.updateFog();
  }

  // ---------- 敌方英雄 ----------
  addEnemyHero(x, y, army, name) {
    const mesh = createHero('enemy');
    const w = this.tileWorld(x, y);
    const gy = this.getTileGroundY(x, y);
    mesh.position.set(w.x, gy, w.z);
    mesh.userData.tile = { x, y };
    this._syncHeroGroundContact(mesh, gy, 0, this._lastGroundOnBridge);
    this.scene.add(mesh);
    const total = army.reduce((s, a) => s + a.count, 0);
    const ehDisp = localizeWorldName(name, 'Enemy Lord');
    const ehLabelTxt = getLang() === 'en' ? `${ehDisp}\nArmy ${total}` : `${ehDisp}\n兵力 ${total}`;
    const label = makeTextSprite(ehLabelTxt, { scale: 0.8, color: '#ff8a7a' });
    label.userData.labelText = ehLabelTxt;
    label.position.set(w.x, gy + 2.5, w.z);
    this.scene.add(label);
    const eh = {
      kind: 'enemyHero', x, y, mesh, label, baseY: gy,
      data: { stacks: army.map(a => ({ ...a })), name, reward: 600 + total * 15 },
    };
    this.objects.set(key(x, y), eh);
    this.enemyHeroes.push(eh);
    this.animated.push(eh);
    return eh;
  }

  // 后台资产加载完成后，把仍用原语回退的对象模型替换为 glb（仅替换有 glb 缓存的）
  refreshObjectMeshes() {
    if (!this.built) return;
    for (const obj of this.objects.values()) {
      const old = obj.mesh;
      if (!old || old.userData.fromGltf) continue; // 已是 glb 或无 mesh
      let neu = null;
      try {
        if (obj.kind === 'castle') neu = createCastle('player');
        else if (obj.kind === 'enemyCastle') neu = createCastle('enemy');
        else if (obj.kind === 'mine') neu = createMine(obj.data.mine);
        else if (obj.kind === 'monster') {
          neu = createUnit(obj.data.stacks[0].type, 1);
          // 与 addObject 一致：缩放 wrapper（自动落地补偿量随之缩放，不会沉地）
          neu.scale.multiplyScalar(obj.data.boss ? 1.5 : 1.15);
        }
      } catch (e) { continue; }
      if (!neu || !neu.userData.fromGltf) continue; // 仍是原语，跳过
      // 保留变换
      neu.position.copy(old.position);
      neu.userData.tile = old.userData.tile;
      // 替换场景节点
      this.scene.remove(old);
      disposeObject3D(old);
      this.scene.add(neu);
      obj.mesh = neu;
      if (obj.kind === 'mine') {
        const mineOwner = obj.data?.owner || (obj.data?.owned ? 'player' : null);
        this._attachMineShimmer(neu, !mineOwner);
        if (mineOwner) this._attachMineFlag(neu, mineOwner);
      }
      // 登记夜间发光材质
      this._registerLampMats(neu);
    }
    // 敌方英雄
    for (const eh of this.enemyHeroes) {
      const old = eh.mesh;
      if (!old || old.userData.fromGltf) continue;
      const neu = createHero('enemy');
      if (!neu || !neu.userData.fromGltf) continue;
      neu.position.copy(old.position);
      neu.userData.tile = old.userData.tile;
      const ehGy = this.getTileGroundY(eh.x, eh.y);
      eh.baseY = ehGy;
      neu.position.y = ehGy;
      this._syncHeroGroundContact(neu, ehGy, 0, this._lastGroundOnBridge);
      this.scene.remove(old);
      disposeObject3D(old);
      this.scene.add(neu);
      eh.mesh = neu;
    }
    // 玩家全部英雄（同步刷新 playerHeroes 与 this.heroMesh 为已绑定 GPU 骨骼的 GLB）
    if (this.playerHeroes && this.playerHeroes.length) {
      for (const ph of this.playerHeroes) {
        const old = ph?.mesh;
        if (!old || old.userData.fromGltf) continue;
        const neu = createHero('player');
        if (!neu || !neu.userData.fromGltf) continue;
        neu.position.copy(old.position);
        neu.quaternion.copy(old.quaternion);
        const phGy = this.getTileGroundY(ph.x, ph.y);
        neu.position.y = phGy;
        this._syncHeroGroundContact(neu, phGy, 0, this._lastGroundOnBridge);
        const tag = old.children.find(c => c.isSprite);
        if (tag) { old.remove(tag); neu.add(tag); }
        if (old.userData.auraGroup) {
          const ag = old.userData.auraGroup;
          old.remove(ag);
          neu.add(ag);
          neu.userData.auraGroup = ag;
          neu.userData.auraTier = old.userData.auraTier;
          old.userData.auraGroup = null;
        }
        this.scene.remove(old);
        disposeObject3D(old);
        this.scene.add(neu);
        ph.mesh = neu;
        if (ph === this.hero) this.heroMesh = neu;
      }
    } else if (this.heroMesh && !this.heroMesh.userData.fromGltf) {
      const old = this.heroMesh;
      const neu = createHero('player');
      if (neu && neu.userData.fromGltf) {
        neu.position.copy(old.position);
        const tag = old.children.find(c => c.isSprite);
        if (tag) { old.remove(tag); neu.add(tag); }
        this.scene.remove(old);
        disposeObject3D(old);
        this.scene.add(neu);
        this.heroMesh = neu;
      }
    }
    // 新建的 mesh 默认 visible=true，会把雾下的野怪/敌堡/敌方英雄一起点亮
    // （实测后台资产加载完成时 41 个雾下对象有 20 个被点亮）。必须重放一次迷雾。
    this.updateFog();
  }

  /** Wave 27 + Wave 6 (#736/#737)：为矿场挂载生态条石广场地台（焦土暗玄武岩/高地花岗岩/草原暖砂石）+ 精致古铜金未占领状态细环（彻底消除焦土刺眼亮黄扁环，+0/+0 GPU） */
  _attachMineShimmer(mesh, visible = true) {
    if (!mesh || mesh.userData.mineShimmerRing) return;
    if (!this._landmarkPlazaGeo || !this._landmarkReadyGeo) this._prewarmSharedEffectGeos();
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    const cbNow = isWorldCbMode();
    if (!this._landmarkPlazaMat || this._landmarkPlazaBiome !== biome) {
      if (this._landmarkPlazaMat) this._landmarkPlazaMat.dispose();
      const plazaTex = makeEnvAshlarTextures(isAshen ? 'obsidian' : 'ruin');
      this._landmarkPlazaMat = new THREE.MeshStandardMaterial({
        color: isAshen ? 0x7c7278 : (isHighland ? 0xb4beca : 0xc0b49c),
        map: plazaTex.map,
        bumpMap: plazaTex.bumpMap,
        bumpScale: 0.040,
        roughness: 0.90,
        metalness: isAshen ? 0.06 : 0.03,
        envMapIntensity: 0.30,
      });
      this._landmarkPlazaMat.userData.shared = true;
      this._landmarkPlazaBiome = biome;
    }
    if (!mesh.userData.minePlaza) {
      if (this._building && this._plazaEntries) {
        this._plazaEntries.push({ mesh, scale: 1.12, yOff: 0.006 });
        mesh.userData.minePlaza = true;
      } else {
        const plaza = new THREE.Mesh(this._landmarkPlazaGeo, this._landmarkPlazaMat);
        plaza.position.y = 0.006;
        plaza.scale.setScalar(1.12);
        plaza.castShadow = false;
        plaza.receiveShadow = false;
        plaza.userData.minePlaza = true;
        mesh.add(plaza);
        mesh.userData.minePlaza = plaza;
      }
    }
    const mat = new THREE.MeshBasicMaterial({
      color: cbNow ? 0xe69f00 : (isAshen ? 0xd8882c : 0xdca834),
      transparent: true,
      opacity: isAshen ? 0.44 : 0.42,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const ring = new THREE.Mesh(this._landmarkReadyGeo, mat);
    ring.position.y = 0.058;
    ring.scale.setScalar(1.12);
    ring.receiveShadow = false;
    ring.castShadow = false;
    ring.renderOrder = 4;
    ring.visible = !!visible;
    mesh.add(ring);
    mesh.userData.mineShimmerRing = ring;
  }

  /** Wave 27/73：给已占领矿场插上迎风燕尾阵营战旗（player 皇家蓝/cb-mode 天蓝 #56B4E9 / enemy 猩红/cb-mode 朱橙 #D55E00，全复用预热共享几何体 -> geoΔ=0, texΔ=0，同时静默收起中立探索微光环） */
  _attachMineFlag(mesh, owner = 'player') {
    if (!mesh) return;
    const faction = owner === 'enemy' ? 'enemy' : 'player';
    const cbNow = isWorldCbMode();
    const pal = getMineFlagPalette(faction, cbNow);
    if (mesh.userData.mineShimmerRing) mesh.userData.mineShimmerRing.visible = false;
    if (mesh.userData.flag) {
      if (mesh.userData.flagOwner !== faction || mesh.userData.flagCbMode !== cbNow) {
        mesh.userData.flag.material.color.setHex(pal.cloth);
        if (mesh.userData.flagFinial?.material) {
          mesh.userData.flagFinial.material.color.setHex(pal.finial);
        }
        mesh.userData.flagOwner = faction;
        mesh.userData.flagCbMode = cbNow;
      }
      return;
    }
    if (!this._mineFlagPoleGeo || !this._mineFlagClothGeo || !this._mineFlagFinialGeo) {
      this._prewarmSharedEffectGeos();
    }
    const pole = new THREE.Mesh(this._mineFlagPoleGeo, new THREE.MeshLambertMaterial({ color: 0x8a6b3d }));
    pole.position.set(0.60, 1.24, 0.40);
    pole.receiveShadow = false;
    const finial = new THREE.Mesh(
      this._mineFlagFinialGeo,
      new THREE.MeshBasicMaterial({ color: pal.finial })
    );
    finial.position.set(0.60, 1.83, 0.40);
    finial.receiveShadow = false;
    const flag = new THREE.Mesh(
      this._mineFlagClothGeo,
      new THREE.MeshLambertMaterial({ color: pal.cloth, side: THREE.DoubleSide })
    );
    flag.position.set(0.60, 1.63, 0.40);
    flag.receiveShadow = false;
    pole.userData.mineFlag = true;
    finial.userData.mineFlag = true;
    flag.userData.mineFlag = true;
    mesh.add(pole, finial, flag);
    mesh.userData.flag = flag;
    mesh.userData.flagFinial = finial;
    mesh.userData.flagOwner = faction;
    mesh.userData.flagCbMode = cbNow;
  }

  /** Wave 72：矿场阵营归属单源权威同步（player / enemy / null 中立），同时修正敌方劫掠与撤销拾取遗留的 owner 失同步并实时推进 _worldStateRev 驱动小地图 1 帧刷新 */
  setMineOwner(mineObj, faction = null) {
    if (!mineObj || mineObj.kind !== 'mine' || !mineObj.data) return false;
    const next = (faction === 'player' || faction === 'enemy') ? faction : null;
    mineObj.data.owned = (next === 'player');
    mineObj.data.owner = next;
    if (mineObj.mesh) {
      if (next) this._attachMineFlag(mineObj.mesh, next);
      else this._removeMineFlag(mineObj);
    }
    this._worldStateRev = (this._worldStateRev || 0) + 1;
    return true;
  }

  /** 更新主英雄 3D 头顶名牌文字（与玩家所选职业名同步） */
  setHeroDisplayName(name) {
    if (!this.heroMesh || !name) return;
    const oldTag = this.heroMesh.children.find(c => c.isSprite);
    if (oldTag) { this.heroMesh.remove(oldTag); disposeObject3D(oldTag); }
    const shortName = localizeWorldName(name.split(' · ')[0], 'Ally Hero');
    const tag = makeTextSprite(shortName, { scale: 0.62, color: '#a8d4ff', border: 'rgba(79,159,255,0.9)' });
    tag.userData.labelText = shortName;
    tag.position.set(0, 2.55, 0);
    tag.visible = !this.showcaseMode;
    this.heroMesh.add(tag);
  }
  // 重建对象头顶标签（兵力变化后调用）
  /** Wave 31 + Wave 4：切换大地图神龛/奇观生态条石广场与精致状态金丝环（彻底杜绝焦土白圈过曝，色盲友好且零显存分配） */
  _setLandmarkRingState(mesh, state, landmarkKey = '') {
    const ring = mesh?.userData?.readyRing;
    if (!ring) return;
    const lk = landmarkKey || ring.userData.landmarkKey || '';
    if (lk) ring.userData.landmarkKey = lk;
    const bs = ring.userData.baseScale || 1.28;
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const cbNow = isWorldCbMode();
    if (state === 'visited') {
      if (lk === 'obelisk') {
        ring.visible = false;
        ring.userData.state = 'hidden';
      } else {
        ring.visible = true;
        ring.userData.state = 'visited';
        ring.material.color.setHex(cbNow ? 0x009e73 : 0x269a8c);
        ring.material.opacity = 0.28;
        ring.scale.setScalar(bs * 0.96);
      }
    } else if (state === 'hidden') {
      ring.visible = false;
      ring.userData.state = 'hidden';
    } else {
      ring.visible = true;
      ring.userData.state = 'ready';
      ring.material.color.setHex(cbNow ? 0xe69f00 : (isAshen ? 0xd8882c : 0xdca834));
      ring.material.opacity = isAshen ? 0.50 : 0.46;
      ring.scale.setScalar(bs);
    }
    if (ring.userData._instIdx >= 0 && this._landmarkReadyInst) {
      this._syncLandmarkReadyRingIdx(ring.userData._instIdx);
      this._landmarkReadyInst.instanceMatrix.needsUpdate = true;
      if (this._landmarkReadyInst.instanceColor) this._landmarkReadyInst.instanceColor.needsUpdate = true;
    }
  }

  _syncLandmarkReadyRingIdx(idx) {
    const inst = this._landmarkReadyInst;
    const entry = this._landmarkReadyEntries?.[idx];
    if (!inst || !entry) return false;
    const { rr, mesh } = entry;
    if (rr.visible && mesh.visible) {
      _WILD_DUMMY.position.set(mesh.position.x, mesh.position.y + 0.060, mesh.position.z);
      _WILD_DUMMY.rotation.set(0, 0, 0);
      _WILD_DUMMY.scale.copy(rr.scale);
      _WILD_DUMMY.updateMatrix();
      inst.setMatrixAt(idx, _WILD_DUMMY.matrix);
      inst.setColorAt(idx, rr.material.color);
    } else {
      inst.setMatrixAt(idx, _ZERO_MAT);
    }
    return true;
  }

  _syncAllLandmarkReadyRings() {
    const inst = this._landmarkReadyInst;
    const entries = this._landmarkReadyEntries;
    if (!inst || !entries || !entries.length) return;
    for (let i = 0; i < entries.length; i++) this._syncLandmarkReadyRingIdx(i);
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  }

  /** Wave 2：将构建期收集的全部奇观/矿场条石广场与奇观就绪金丝环合批为单 InstancedMesh（~60 Meshes -> 2 InstancedMeshes，100% 迷雾对齐且兼容 e2e11 readyRing 合约） */
  _finalizeInstancedPlazasAndRings() {
    const meshToObj = new Map();
    for (const o of this.objects.values()) {
      if (o?.mesh) meshToObj.set(o.mesh, o);
    }
    if (this._plazaEntries && this._plazaEntries.length && this._landmarkPlazaGeo && this._landmarkPlazaMat) {
      const valid = [];
      for (let i = 0; i < this._plazaEntries.length; i++) {
        const e = this._plazaEntries[i];
        const o = meshToObj.get(e.mesh);
        if (o) valid.push({ e, o });
      }
      if (valid.length) {
        const n = valid.length;
        const plazaInst = new THREE.InstancedMesh(this._landmarkPlazaGeo, this._landmarkPlazaMat, n);
        plazaInst.castShadow = false;
        plazaInst.receiveShadow = false;
        const tileOf = new Int32Array(n * 2);
        for (let i = 0; i < n; i++) {
          const { e, o } = valid[i];
          _WILD_DUMMY.position.set(e.mesh.position.x, e.mesh.position.y + e.yOff, e.mesh.position.z);
          _WILD_DUMMY.rotation.set(0, 0, 0);
          _WILD_DUMMY.scale.setScalar(e.scale);
          _WILD_DUMMY.updateMatrix();
          plazaInst.setMatrixAt(i, _WILD_DUMMY.matrix);
          tileOf[i * 2] = o.x;
          tileOf[i * 2 + 1] = o.y;
        }
        plazaInst.instanceMatrix.needsUpdate = true;
        this.scene.add(plazaInst);
        this._veg = this._veg || [];
        this._veg.push({
          meshes: [plazaInst],
          tileOf,
          base: [plazaInst.instanceMatrix.array.slice()],
        });
      }
      this._plazaEntries = null;
    }
    if (this._landmarkReadyEntries && this._landmarkReadyEntries.length && this._landmarkReadyGeo) {
      const nR = this._landmarkReadyEntries.length;
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const readyInst = new THREE.InstancedMesh(this._landmarkReadyGeo, ringMat, nR);
      readyInst.castShadow = false;
      readyInst.receiveShadow = false;
      readyInst.renderOrder = 3;
      readyInst.frustumCulled = false;
      for (let i = 0; i < nR; i++) {
        const { rr, mesh } = this._landmarkReadyEntries[i];
        rr.userData._instIdx = i;
        _WILD_DUMMY.position.set(mesh.position.x, mesh.position.y + 0.060, mesh.position.z);
        _WILD_DUMMY.rotation.set(0, 0, 0);
        _WILD_DUMMY.scale.copy(rr.scale);
        _WILD_DUMMY.updateMatrix();
        readyInst.setMatrixAt(i, (rr.visible && mesh.visible) ? _WILD_DUMMY.matrix : _ZERO_MAT);
        readyInst.setColorAt(i, rr.material.color);
      }
      readyInst.instanceMatrix.needsUpdate = true;
      if (readyInst.instanceColor) readyInst.instanceColor.needsUpdate = true;
      this.scene.add(readyInst);
      this._landmarkReadyInst = readyInst;
    }
  }

  /** Wave 4：为交互式奇观挂载生态协调风化石砌广场镶边 + 精致古铜金可交互细环（复用预热共享几何体与单份生态材质 -> +0/+0 GPU） */
  _attachLandmarkReadyRing(mesh, ready = true, landmarkKey = '') {
    if (!mesh || mesh.userData.readyRing) return;
    if (!this._landmarkPlazaGeo || !this._landmarkReadyGeo) this._prewarmSharedEffectGeos();
    const biome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshen = biome === 'ashen';
    const isHighland = biome === 'highland';
    // 根据神龛建筑底座水平轮廓自适应计算广场半径，确保永不被底座石台遮掩且优雅收束于格内
    let baseScale = 1.32;
    try {
      const box = new THREE.Box3().setFromObject(mesh);
      if (Number.isFinite(box.min.x) && Number.isFinite(box.max.x)) {
        const hx = Math.max(Math.abs(box.min.x), Math.abs(box.max.x));
        const hz = Math.max(Math.abs(box.min.z), Math.abs(box.max.z));
        const footR = Math.min(1.38, Math.max(0.84, Math.hypot(hx, hz) * 0.72));
        baseScale = clamp((footR + 0.16) / 0.82, 1.22, 1.62);
      }
    } catch {}
    // 1) 生态和谐条石镶边广场基环（火山焦土为暗玄武岩、高地为寒霜花岗岩、翡翠草原为暖砂石条石，全奇观共享单一材质零开销）
    if (!this._landmarkPlazaMat || this._landmarkPlazaBiome !== biome) {
      if (this._landmarkPlazaMat) this._landmarkPlazaMat.dispose();
      const plazaTex = makeEnvAshlarTextures(isAshen ? 'obsidian' : 'ruin');
      this._landmarkPlazaMat = new THREE.MeshStandardMaterial({
        color: isAshen ? 0x7c7278 : (isHighland ? 0xb4beca : 0xc0b49c),
        map: plazaTex.map,
        bumpMap: plazaTex.bumpMap,
        bumpScale: 0.040,
        roughness: 0.90,
        metalness: isAshen ? 0.06 : 0.03,
        envMapIntensity: 0.30,
      });
      this._landmarkPlazaMat.userData.shared = true;
      this._landmarkPlazaBiome = biome;
    }
    if (this._building && this._plazaEntries) {
      this._plazaEntries.push({ mesh, scale: baseScale, yOff: 0.008 });
      mesh.userData.landmarkPlaza = true;
    } else {
      const plaza = new THREE.Mesh(this._landmarkPlazaGeo, this._landmarkPlazaMat);
      plaza.position.y = 0.008;
      plaza.scale.setScalar(baseScale);
      plaza.castShadow = false;
      plaza.receiveShadow = false;
      plaza.userData.landmarkPlaza = true;
      mesh.add(plaza);
      mesh.userData.landmarkPlaza = plaza;
    }

    // 2) 精致古铜金/翡翠青细边状态丝环（构建期合批为单 InstancedMesh + 完整 proxy 保持 e2e11 readyRing 合约）
    if (this._building && this._landmarkReadyEntries) {
      const ringProxy = {
        visible: !!ready,
        scale: new THREE.Vector3(baseScale, baseScale, baseScale),
        material: { color: new THREE.Color(isAshen ? 0xd8882c : 0xdca834), opacity: 0.48 },
        userData: { landmarkKey: landmarkKey || '', baseScale, state: '', _instIdx: -1 },
      };
      mesh.userData.readyRing = ringProxy;
      this._landmarkReadyEntries.push({ rr: ringProxy, mesh });
      this._setLandmarkRingState(mesh, ready ? 'ready' : 'visited', landmarkKey);
    } else {
      const mat = new THREE.MeshBasicMaterial({
        color: isAshen ? 0xd8882c : 0xdca834,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.NormalBlending,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const ring = new THREE.Mesh(this._landmarkReadyGeo, mat);
      ring.position.y = 0.060;
      ring.renderOrder = 3;
      ring.receiveShadow = false;
      ring.userData.landmarkKey = landmarkKey || '';
      ring.userData.baseScale = baseScale;
      mesh.add(ring);
      mesh.userData.readyRing = ring;
      this._setLandmarkRingState(mesh, ready ? 'ready' : 'visited', landmarkKey);
    }
  }

  /** Wave 11/25：为已参悟方尖碑挂载青金符文共鸣光幕、基座呼吸扩展青金符文脉冲环与盘旋升腾符文微晶（全复用预热共享几何体，随 obj.mesh 迷雾隐匿且零显存增量） */
  _attachObeliskResonance(obj) {
    const mesh = obj?.mesh;
    if (!mesh || mesh.userData.obeliskResonance) return;
    if (!this._obeliskAuraShellGeo || !this._obeliskRuneMoteGeo || !this._readyRingGeo || !this._auraRingGeo || !this._sparkleDiscGeo) {
      this._prewarmSharedEffectGeos();
    }
    const grp = new THREE.Group();
    // 1) 青金蚀刻符文流光柱幕（程序化流动符文光带着色器，零贴图分配）
    const shellMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: this.time || 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.62, vUv.y);
          float band1 = smoothstep(0.45, 0.92, sin(vUv.y * 22.0 - uTime * 2.8 + sin(vUv.x * 12.566) * 0.9));
          float glyph = smoothstep(0.58, 0.95, cos(vUv.x * 25.132 + uTime * 0.9) * sin(vUv.y * 34.0 - uTime * 2.2));
          float pulse = 0.72 + 0.28 * sin(uTime * 2.4);
          float alpha = vFade * (0.14 + 0.24 * band1 + 0.28 * glyph) * pulse;
          if (alpha <= 0.008) discard;
          vec3 cyan = vec3(0.22, 0.80, 0.98);
          vec3 gold = vec3(1.00, 0.86, 0.36);
          vec3 col = mix(cyan, gold, clamp(glyph * 0.85 + 0.25 * band1, 0.0, 1.0));
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.68));
        }
      `,
    });
    const shell = new THREE.Mesh(this._obeliskAuraShellGeo, shellMat);
    shell.position.y = 1.24;
    shell.receiveShadow = false;
    shell.renderOrder = 5;
    grp.add(shell);

    // 2) 地面青金共鸣稳态符环（复用预热 _readyRingGeo，清澈奥术青光贴环石座四角）
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const ring = new THREE.Mesh(this._readyRingGeo, ringMat);
    ring.position.y = 0.13;
    ring.scale.setScalar(1.20);
    ring.receiveShadow = false;
    ring.renderOrder = 4;
    grp.add(ring);

    // 2b) Wave 25：基座慢呼吸向外扩散的纤细暖金奥术符文脉冲环与清澈青光柔晕（100% 复用预热 _auraRingGeo & _sparkleDiscGeo -> +0/+0 GPU）
    const pulseMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.54,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const pulseRing = new THREE.Mesh(this._auraRingGeo, pulseMat);
    pulseRing.rotation.x = -Math.PI / 2;
    pulseRing.position.y = 0.15;
    pulseRing.scale.setScalar(1.45);
    pulseRing.receiveShadow = false;
    pulseRing.renderOrder = 5;
    grp.add(pulseRing);

    const glowDiscMat = new THREE.MeshBasicMaterial({
      map: makeSoftParticleTexture(),
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
    });
    const glowDisc = new THREE.Mesh(this._sparkleDiscGeo, glowDiscMat);
    glowDisc.position.y = 0.10;
    glowDisc.scale.setScalar(1.75);
    glowDisc.receiveShadow = false;
    glowDisc.renderOrder = 3;
    grp.add(glowDisc);

    // 3) 6 枚盘旋升腾的青金符文微晶（全复用预热 _obeliskRuneMoteGeo）
    const cyanMoteMat = new THREE.MeshBasicMaterial({
      color: 0x67e8f9, transparent: true, opacity: 0.86, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const goldMoteMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a, transparent: true, opacity: 0.86, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const motes = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(this._obeliskRuneMoteGeo, i % 2 === 0 ? cyanMoteMat : goldMoteMat);
      m.receiveShadow = false;
      m.renderOrder = 6;
      grp.add(m);
      motes.push({
        mesh: m,
        ang0: (i / 6) * Math.PI * 2,
        phase: i / 6,
        radius: 0.44 + (i % 2) * 0.14,
      });
    }
    mesh.add(grp);
    mesh.userData.obeliskResonance = { grp, shellMat, ring, pulseRing, pulseMat, glowDisc, glowDiscMat, motes };
  }

  /** 将已参悟/已通关的大地图奇观标记为已完成（熄灭未探索光柱 + 地面光环优雅切换为静谧翡翠青完成态 + 方尖碑点亮青金共鸣 + 升腾庆典光环 + 浮标缀以翡翠 ✓） */
  markLandmarkVisited(obj, { silent = false } = {}) {
    if ((!this.built && !this._building) || !this.scene || !obj || obj.kind !== 'landmark') return;
    if (obj.mesh?.userData?.unvisitedBeam) {
      obj.mesh.userData.unvisitedBeam.visible = false;
    }
    if (obj.mesh?.userData) {
      obj.mesh.userData._markedVisited = true;
      if (obj.mesh.userData.readyRing) {
        this._setLandmarkRingState(obj.mesh, 'visited', obj.data?.landmark);
      }
    }
    if (obj.data?.landmark === 'obelisk') {
      this._attachObeliskResonance(obj);
      this._syncObeliskMoteColor(obj);
    }
    this._syncShrineAuraState(obj);
    if (!silent) {
      const capCol = obj.data?.landmark === 'obelisk' ? 0x38bdf8 : 0xfde047;
      this.spawnCaptureRing(obj.x, obj.y, capCol);
      this.boostHeroTrail(3.0);
    }
    if (!obj.label) { this._worldStateRev = (this._worldStateRev || 0) + 1; return; }
    const def = LANDMARKS[obj.data.landmark] || { name: '奇观' };
    const baseLmName = getLang() === 'en'
      ? (WORLD_LANDMARK_EN[obj.data.landmark] || 'Landmark')
      : (obj.data.landmark === 'grail_site' ? '传说圣杯' : def.name);
    const text = `${baseLmName} ✓`;
    const pos = obj.label.position.clone();
    const vis = obj.label.visible;
    this.scene.remove(obj.label);
    disposeObject3D(obj.label);
    const label = makeTextSprite(text, { scale: 0.78, color: '#86efac', border: 'rgba(74,222,128,0.8)' });
    label.userData.labelText = text;
    label.position.copy(pos);
    label.visible = vis;
    this.scene.add(label);
    obj.label = label;
    this._worldStateRev = (this._worldStateRev || 0) + 1;
  }

  refreshLabel(obj) {
    if (!obj.label) return;
    this.scene.remove(obj.label);
    disposeObject3D(obj.label);
    const total = obj.data.stacks.reduce((s, st) => s + st.count, 0);
    const uType = obj.data.stacks[0].type;
    const text = obj.data.name
      ? localizeWorldName(obj.data.name, obj.data.boss ? 'Dragon Lair' : `${unitName(uType, UNITS[uType].name)} x${total}`)
      : `${unitName(uType, UNITS[uType].name)} x${total}`;
    const label = makeTextSprite(text, { scale: 0.85, color: '#ff9a8a' });
    label.userData.labelText = text;
    const w = this.tileWorld(obj.x, obj.y);
    label.position.set(w.x, w.y + (obj.data.boss ? 3.2 : 2.0), w.z);
    this.scene.add(label);
    obj.label = label;
  }

  // 野怪随时间增长（线性增量，有上限，避免复利爆炸）
  growMonsters() {
    for (const o of this.objects.values()) {
      if (o.kind !== 'monster') continue;
      if (!o.data.baseCounts) {
        o.data.baseCounts = o.data.stacks.map(s => s.count);
        o.data.growCount = 0;
      }
      o.data.growCount++;
      const mult = 1 + Math.min(DIFF.monsterGrowMax, DIFF.monsterGrowRate * o.data.growCount);
      o.data.stacks.forEach((s, i) => s.count = Math.ceil(o.data.baseCounts[i] * mult));
      o.data.reward = Math.round(o.data.reward * 1.02);
      this.refreshLabel(o);
    }
  }

  removeObject(obj) {
    if (!obj) return;
    if (this._hoveredObj === obj) this._hoveredObj = null;
    if (this._hoverRestoring) this._hoverRestoring.delete(obj);
    const k = key(obj.x, obj.y);
    const cur = this.objects.get(k);
    if (cur && cur !== obj) {
      this.objects.delete(k);
      if (cur.mesh) { this.scene.remove(cur.mesh); disposeObject3D(cur.mesh); }
      if (cur.label) { this.scene.remove(cur.label); disposeObject3D(cur.label); }
      const ci = this.animated.indexOf(cur);
      if (ci >= 0) this.animated.splice(ci, 1);
      const cj = this.enemyHeroes.indexOf(cur);
      if (cj >= 0) this.enemyHeroes.splice(cj, 1);
    } else {
      this.objects.delete(k);
    }
    if (obj.mesh) { this.scene.remove(obj.mesh); disposeObject3D(obj.mesh); }
    if (obj.label) { this.scene.remove(obj.label); disposeObject3D(obj.label); }
    const i = this.animated.indexOf(obj);
    if (i >= 0) this.animated.splice(i, 1);
    const j = this.enemyHeroes.indexOf(obj);
    if (j >= 0) this.enemyHeroes.splice(j, 1);
    if (obj.kind === 'enemyHero' && this._enemyThreatRings) {
      for (let ri = this.enemyHeroes.length; ri < this._enemyThreatRings.length; ri++) {
        const slot = this._enemyThreatRings[ri];
        if (slot?.grp) slot.grp.visible = false;
        if (slot?.dreadLantern) {
          slot.dreadLantern.visible = false;
          if (slot.dreadMat?.uniforms?.uOpacity) slot.dreadMat.uniforms.uOpacity.value = 0;
        }
        if (slot) slot.threat = false;
      }
    } else if (obj.kind === 'monster' && this._guardZoneMesh?.visible) {
      const mw = this.tileWorld(obj.x, obj.y);
      if (Math.hypot(this._guardZoneMesh.position.x - mw.x, this._guardZoneMesh.position.z - mw.z) < 0.6) {
        this._guardZoneMesh.visible = false;
      }
    }
    this._worldStateRev = (this._worldStateRev || 0) + 1;
  }

  // 敌方英雄通行规则：避开水/山/对象/全部我方英雄（主英雄 + 副英雄），杜绝叠格与穿角
  enemyPassable(eh, x, y) {
    if (!this.inBounds(x, y)) return false;
    const t = this.type[x][y];
    if (t === 'water' || t === 'mountain') return false;
    if (this.hero && x === this.hero.x && y === this.hero.y) return false;
    if (Array.isArray(this.playerHeroes) && this.playerHeroes.some(ph => ph && ph.x === x && ph.y === y)) return false;
    const o = this.objects.get(key(x, y));
    return !o || o === eh;
  }

  moveEnemyHero(eh) {
    return new Promise(resolve => {
      let settled = false;
      const doneResolve = () => { if (!settled) { settled = true; resolve(); } };
      const epoch = this._disposeEpoch || 0;
      if (!this.built || !eh?.mesh?.userData || !this.hero) { doneResolve(); return; }
      const hx = this.hero.x, hy = this.hero.y;
      const dist = Math.max(Math.abs(eh.x - hx), Math.abs(eh.y - hy));
      let target = null;
      if (dist <= DIFF.enemyChaseRange) {
        target = { x: hx, y: hy }; // 追击玩家
      } else {
        // 策略升级：若玩家逼近任意一座敌方城堡 8 格内，敌方英雄主动回防截击！
        const threatenedCastle = [...this.objects.values()].find(
          o => o.kind === 'enemyCastle' && Math.max(Math.abs(o.x - hx), Math.abs(o.y - hy)) <= 8
        );
        if (threatenedCastle) {
          target = { x: hx, y: hy };
        } else {
          // 策略 AI：若周边 6 格内有我方已占领矿场，主动突袭劫掠！
          const nearMine = [...this.objects.values()].find(
            o => o.kind === 'mine' && o.data.owned &&
              Math.max(Math.abs(o.x - eh.x), Math.abs(o.y - eh.y)) <= 6
          );
          if (nearMine) {
            target = { x: nearMine.x, y: nearMine.y, raidMine: nearMine };
          } else {
            for (let i = 0; i < 12; i++) { // 巡逻游荡
              const tx = clamp(eh.x + randInt(-8, 8), 1, MW - 2), ty = clamp(eh.y + randInt(-8, 8), 1, MH - 2);
              if (this.enemyPassable(eh, tx, ty)) { target = { x: tx, y: ty }; break; }
            }
          }
        }
      }
      if (!target) { doneResolve(); return; }
      const enemyPass = (x, y) => (x === target.x && y === target.y) || this.enemyPassable(eh, x, y);
      const path = this.findPath(eh.x, eh.y, target.x, target.y, enemyPass);
      if (!path || !path.steps.length) {
        if (Math.max(Math.abs(eh.x - hx), Math.abs(eh.y - hy)) <= 1) this.battlePending = eh;
        doneResolve();
        return;
      }
      const steps = path.steps.slice(0, DIFF.enemyStepsPerDay);
      let i = 0;
      const finish = () => {
        if ((this._disposeEpoch || 0) !== epoch || !this.built || !eh?.mesh?.userData) { doneResolve(); return; }
        playRigAnim(eh.mesh, 'idle', { fade: 0.14, loop: true });
        const adj = Math.max(Math.abs(eh.x - hx), Math.abs(eh.y - hy)) <= 1;
        if (adj) this.battlePending = eh;
        else if (target?.raidMine && target.raidMine.data.owned &&
            Math.max(Math.abs(eh.x - target.raidMine.x), Math.abs(eh.y - target.raidMine.y)) <= 1) {
          this.setMineOwner(target.raidMine, 'enemy');
          this.events?.onEnemyRaidMine?.(eh, target.raidMine);
        }
        doneResolve();
      };
      const _ehFrom = new THREE.Vector3();
      const _ehTo = new THREE.Vector3();
      const step = () => {
        if ((this._disposeEpoch || 0) !== epoch || !this.built || !eh?.mesh?.userData) { doneResolve(); return; }
        if (i >= steps.length) { finish(); return; }
        const st = steps[i];
        if (st.x === hx && st.y === hy) { finish(); return; } // 不进入玩家格，相邻即交战
        if (!this.enemyPassable(eh, st.x, st.y)) { finish(); return; }
        playRigAnim(eh.mesh, 'walk', { fade: 0.08, loop: true, timeScale: 1.15 });
        _ehFrom.copy(eh.mesh.position);
        _ehFrom.y = this.getTileGroundY(eh.x, eh.y);
        const w = this.tileWorld(st.x, st.y);
        const endGy = this.getTileGroundY(st.x, st.y);
        _ehTo.set(w.x, endGy, w.z);
        eh.mesh.lookAt(w.x, _ehFrom.y, w.z);
        Tweens.add({
          dur: 0.16, ease: easeLinear,
          onUpdate: k => {
            if ((this._disposeEpoch || 0) !== epoch || !this.built || !eh?.mesh?.userData) return;
            if (!Number.isFinite(k)) k = 1;
            k = clamp(k, 0, 1);
            eh.mesh.position.lerpVectors(_ehFrom, _ehTo, k);
            const hop = Math.abs(Math.sin(k * Math.PI)) * (eh.mesh.userData.hasSkeleton ? 0.06 : 0.15);
            const groundY = this.getGroundHeightAt(eh.mesh.position.x, eh.mesh.position.z);
            eh.mesh.position.y = groundY + hop;
            this._syncHeroGroundContact(eh.mesh, groundY, hop, this._lastGroundOnBridge);
            // 无骨骼单 mesh glb 回退：整体前后倾斜模拟马蹄节奏；有 GPU 骨骼时交由骨骼动画驱动
            if (eh.mesh.userData.fromGltf && !eh.mesh.userData.hasSkeleton) {
              const t = tiltNode(eh.mesh);
              t.rotation.x = Math.sin(k * Math.PI * 4) * 0.08;
              t.rotation.z = Math.sin(k * Math.PI * 2) * 0.04;
            }
          },
          onDone: () => {
            if ((this._disposeEpoch || 0) !== epoch || !this.built || !eh?.mesh?.userData) { doneResolve(); return; }
            if (eh.mesh.userData.fromGltf && !eh.mesh.userData.hasSkeleton) {
              const t = tiltNode(eh.mesh);
              t.rotation.x = 0;
              t.rotation.z = 0;
            }
            this.objects.delete(key(eh.x, eh.y));
            eh.x = st.x; eh.y = st.y;
            const landY = this.getTileGroundY(st.x, st.y);
            eh.baseY = landY; // 关键：待机动画以 baseY 为基准，同步石桥与地形坡面落地高度
            eh.mesh.position.set(w.x, landY, w.z);
            this._syncHeroGroundContact(eh.mesh, landY, 0, this._lastGroundOnBridge);
            eh.mesh.userData.tile = { x: st.x, y: st.y };
            eh.label.position.set(w.x, landY + 2.5, w.z);
            this.objects.set(key(st.x, st.y), eh);
            // 敌方领主处于我方视野时留下绯红马蹄余烬轨迹，清晰追踪敌军巡逻/突袭动向（迷雾中不泄露）
            const visNow = !this.visible || !!(this.visible[st.x] && this.visible[st.x][st.y]);
            eh.mesh.visible = visNow;
            if (eh.label) eh.label.visible = visNow;
            if (visNow) {
              this.spawnPickupSparkle(st.x, st.y, isWorldCbMode() ? 0xd55e00 : 0xef4444);
              this.spawnEnemyStepDust(st.x, st.y);
            }
            this._worldStateRev = (this._worldStateRev || 0) + 1;
            i++; step();
          },
        });
      };
      step();
    });
  }

  async runEnemyTurn() {
    this.enemyTurn = true;
    for (const eh of [...this.enemyHeroes]) {
      if (this.battlePending) break;
      await this.moveEnemyHero(eh);
    }
    this.enemyTurn = false;
  }

  // ---------- 场景销毁（开新游戏时重建） ----------
  dispose() {
    // Wave 67：递增销毁纪元拦截在途瞬态 FX 补间，释放迷雾 2D 离屏画布与场景对象强引用，确保多轮切换剧本 0 显存/材质/对象残留
    this._disposeEpoch = (this._disposeEpoch || 0) + 1;
    this._disposeCount = (this._disposeCount || 0) + 1;
    this._worldStateRev = 0;
    if (this._fogTex) { this._fogTex.dispose(); this._fogTex = null; }
    if (this.shoreTex) { this.shoreTex.dispose(); this.shoreTex = null; }
    this.waterTex = null;
    this.oceanMat = null;
    if (this._fogCanvas) { this._fogCanvas.width = 0; this._fogCanvas.height = 0; }
    this._fogCanvas = null; this._fogCtx = null;
    this.fogMesh = null;
    this.terrain = null;
    this.water = null;
    this.sky = null;
    this.sun = null;
    this.hemi = null;
    this.sunSprite = null;
    this.moonSprite = null;
    // 释放旧英雄 3D 骨架树强引用，同时保留纯向量哨兵位姿（含安全空 userData 兼容 main.js 与在途回调，零显存零报错）
    if (!this._disposedHeroStub) this._disposedHeroStub = { position: new THREE.Vector3(), userData: {} };
    if (this.heroMesh?.position) this._disposedHeroStub.position.copy(this.heroMesh.position);
    this.heroMesh = this._disposedHeroStub;
    this.hoverRing = null;
    this.pathGroup = null;
    this._veg = null;
    this.fireflies = null;
    this._meadowMotePoints = null;
    this.weatherPoints = null;
    this._smokePoints = null;
    this._smokeEmitters = null;
    this._mountainMistPoints = null;
    this._mountainMistAnchors = null;
    this._alpineSnowPoints = null;
    this._alpineSnowAnchors = null;
    this._alpineSnowCapMat = null;
    this._alpineHarmony = null;
    this._volcanicVentPoints = null;
    this._volcanicVentAnchors = null;
    this._woodlandLeafPoints = null;
    this._woodlandLeafAnchors = null;
    this._magmaHaloMesh = null;
    this._magmaHaloMat = null;
    this._magmaHaloTiles = null;
    this._magmaFissureMesh = null;
    this._magmaFissureMat = null;
    this._magmaFissureTiles = null;
    this._waterReflMesh = null;
    this._waterReflMat = null;
    this._waterReflTiles = null;
    this._coastalPierTiles = null;
    this._coastalBreakwaters = null;
    this._pierFoamMesh = null;
    this._pierFoamMat = null;
    this._pierHaloMesh = null;
    this._pierHaloMat = null;
    this._heroCompassBase = null;
    this._harborBoatMeta = null;
    this._harborBoatTiles = null;
    this._harborBuoys = null;
    this._buoyLanternMat = null;
    this._buoyHaloMat = null;
    this._buoyWaveSync = null;
    this._foliageWindUniforms = null;
    this._foliageWindSync = null;
    this._foliageWindGpuCount = 0;
    this._coveCaustics = null;
    this._coveCausticInst = null;
    this._coveCausticMat = null;
    this._coveCausticHarmony = null;
    this._coveGlintMesh = null;
    this._coveGlintMat = null;
    this._coveGlintCount = 0;
    this._lastEnemyStepDust = null;
    this._dragonEmberMesh = null;
    this._dragonEmberMat = null;
    this._dragonEmberCount = 0;
    this._horizonCaravels = null;
    this._caravelInst = null;
    this._caravelWakeMat = null;
    this._caravelLanternMat = null;
    this._caravelHaloMat = null;
    this._caravelGlintMat = null;
    this._caravelGlintSync = null;
    this._nightStorybookSync = null;
    this._starSeaResonance = null;
    this._heroCompassSync = null;
    this._dragonFissureSync = null;
    this._wetSandSheenSync = null;
    this._pathContrastSync = null;
    this._pathCollarMat = null;
    this._pathCollarInst = null;
    this._plazaEntries = null;
    this._landmarkReadyEntries = null;
    this._landmarkReadyInst = null;
    this._lastPathCbMode = null;
    this._lastCamDist = null;
    this._caravelCollectorUpgrade = null;
    this._pierCollectorUpgrade = null;
    this._plazaHearthMesh = null;
    this._plazaHearthMat = null;
    this._plazaHearthSync = null;
    this._bridgeLanternMesh = null;
    this._bridgeLanternMat = null;
    this._bridgeLanternSync = null;
    this._milestoneHaloMesh = null;
    this._milestoneHaloMat = null;
    this._approachMilestones = null;
    this._snowGlintMesh = null;
    this._snowGlintMat = null;
    this._snowGlintSync = null;
    this._snowPeakPositions = null;
    this._forestFireflyMesh = null;
    this._forestFireflyMat = null;
    this._forestFireflySync = null;
    this._seaStackRimMats = null;
    this._seaStackReflMat = null;
    this._horizonSilhouetteSync = null;
    this._lighthouseWaterMesh = null;
    this._lighthouseWaterMat = null;
    this._lighthouseWaterSync = null;
    this._biomeMotesMesh = null;
    this._biomeMotesMat = null;
    this._biomeMotesSync = null;
    this._sanctuaryAuraSync = null;
    this._portalAuraCount = 0;
    this._warlordAuraSync = null;
    this._valleyMistSync = null;
    this._valleyMistAlphaScale = 1.0;
    this.heroLanternLight = null;
    this._heroLanternSync = null;
    this._secondaryLanternSync = null;
    this._fogRimSync = null;
    this._fogFrontierCount = 0;
    this._horizonSeaStacks = null;
    this._seaStackInst = null;
    this._outerArchipelagoCount = 0;
    this._zoomHorizonIntegrity = null;
    this._seaStackFoamMat = null;
    this._seaStackMistMat = null;
    this._seaStackMistHarmony = null;
    this._seaStackSprayMat = null;
    this._bridgeSprayMat = null;
    this._bridgeSprayMesh = null;
    this._bridgeSprayCount = 0;
    this._coastalSpraySync = null;
    this._boatRippleMesh = null;
    this._boatRippleMat = null;
    this._surfHarmony = null;
    this._surfTintCol = null;
    this._causewayTiles = null;
    this._causewayTileSet = null;
    this._causewayDeckH = null;
    this._lastGroundOnBridge = false;
    this._groundingAudit = null;
    this.camAngle = 0;
    this._lastCamAzim = 0;
    this._hasCamAzim = false;
    this._bossKey = null;
    this._bossKeyX = -1;
    this._bossKeyY = -1;
    if (this._singleHeroArr) this._singleHeroArr[0] = null;
    this._bridgeCurrentMat = null;
    this._bridgeCurrentMesh = null;
    this._bridgeCurrentCount = 0;
    this._mineHearthMat = null;
    this._mineHearthMesh = null;
    this._mineHearthCount = 0;
    this._obeliskMoteMat = null;
    this._obeliskMoteMesh = null;
    this._obeliskMoteIdx = null;
    this._shrineAuraMat = null;
    this._shrineAuraMesh = null;
    this._shrineAuraIdx = null;
    this._shrineAuraCount = 0;
    this._castleHearthBreath = 0;
    this._frontierWaystones = null;
    this._waystoneCrystalMats = null;
    this._waystoneHaloMat = null;
    this._waystoneHaloMesh = null;
    this._dawnPulse = 0;
    this._dawnPulseElapsed = 0;
    this._dawnPulseNewWeek = false;
    this._crossroadsMilestones = null;
    this._crossroadSignposts = null;
    this._signpostBannerMeta = null;
    this._hasCamAzim = false;
    this._camOrbitGlint = 0;
    this._signpostLanternMat = null;
    this._signpostHaloMat = null;
    this._signpostHaloMesh = null;
    this._wildernessCairns = null;
    this._wildernessCampfires = null;
    this._storyRuins = null;
    this._storySpires = null;
    this.stars = null;
    this.explored = null; this.visible = null;
    this._pendingExplored = null;
    this._pendingBookmarks = null;
    this.bookmarks.clear();
    this.bookmarkMeshes.clear();
    if (this._bookmarkMat) { this._bookmarkMat.dispose(); this._bookmarkMat = null; }
    if (this._landmarkPlazaMat) { this._landmarkPlazaMat.dispose(); this._landmarkPlazaMat = null; }
    if (this._campHearthMat) { this._campHearthMat.dispose(); this._campHearthMat = null; }
    if (this._campLogsMat) { this._campLogsMat.dispose(); this._campLogsMat = null; }
    this._landmarkPlazaBiome = null;
    for (const k of [
      '_heroBurstRingGeo', '_heroBurstRingInnerGeo', '_heroBurstBeamGeo', '_heroBurstSparkGeo',
      '_auraRingGeo', '_auraGemGeo',
      '_castleBurstRingGeo', '_castleBurstBeamGeo',
      '_rippleOuterGeo', '_rippleInnerGeo', '_sparkleGeo', '_sparkleRingGeo', '_sparkleDiscGeo',
      '_pathChevronGeo', '_readyRingGeo', '_landmarkPlazaGeo', '_landmarkReadyGeo', '_stepRingGeo', '_butterflyWingGeo',
      '_hawkBodyGeo', '_hawkWingGeo', '_seagullBodyGeo', '_seagullWingGeo', '_seagullTipGeo',
      '_doveBodyGeo', '_doveWingGeo',
      '_obeliskAuraShellGeo', '_obeliskRuneMoteGeo', '_boatRippleGeo',
      '_hoverRingGeo', '_hoverTileRingGeo', '_tileHoverRimGeo',
      '_destPinPlinthGeo', '_destPinStaffGeo', '_destPinFlagGeo', '_destPinGemGeo',
      '_compassRingGeo', '_waypointCrystalGeo', '_waypointGyroGeo', '_artifactHaloGeo',
      '_pierFoamGeo', '_heroCompassRingGeo', '_heroCompassArrowGeo',
      '_caravelHullGeo', '_caravelSailGeo', '_caravelWakeGeo', '_caravelLanternGeo', '_caravelGoldGeo',
      '_waystoneCrystalGeo', '_coveCausticGeo', '_guardZoneGeo',
      '_magmaHaloGeo', '_waterReflGeo',
      '_seaStackRockGeo', '_seaStackCapGeo', '_seaStackFoamGeo',
      '_signpostStoneGeo', '_signpostWoodGeo', '_signpostLanternGeo',
      '_approachPillarGeo', '_approachTrimGeo', '_approachLanternGeo',
      '_buoyWoodGeo', '_buoyBrassGeo', '_buoyLanternGeo',
      '_sacredShaftGeo', '_bridgeCurrentGeo', '_magmaFissureGeo',
      '_mineFlagPoleGeo', '_mineFlagFinialGeo', '_mineFlagClothGeo',
      '_lighthouseSeaSweepGeo', '_bookmarkGeo', '_dimDoorRingGeo',
      '_pingRingGeo', '_garrisonPoleGeo', '_garrisonClothGeo', '_garrisonTipGeo',
      '_campHearthGeo', '_campLogGeo', '_campFlameGeo',
    ]) {
      if (this[k]) { this[k].dispose(); this[k] = null; }
    }
    this._cloudShadows = null;
    this._duskGlow = 0;
    this._sunShadowStrength = 0;
    this._stepRingPool = [];
    this._stepRingCursor = 0;
    this._heroShockwavePool = [];
    this._heroShockwaveCursor = 0;
    this._lastHeroShockwave = null;
    this._focusReticlePool = [];
    this._focusReticleCursor = 0;
    this._lastFocusPulse = null;
    this._clickRipplePool = [];
    this._clickRippleCursor = 0;
    this._lastClickRipple = null;
    this._celebrationPool = [];
    this._celebrationCursor = 0;
    this._lastCelebrationBurst = null;
    this._stepDustPool = [];
    this._stepDustCursor = 0;
    this._lastStepDust = null;
    this._heroTrailBoost = 0;
    this._heroTrailBoostDur = 3.0;
    this._enemyThreatRings = [];
    this._enemyThreatCount = 0;
    this._sleepLanternRings = [];
    this._heroCompassState = 'ready';
    this._heroCompassSleepMix = 0;
    this.grailPos = null;
    this._heroGloryActive = false;
    this._castleSparkPool = [];
    this._castleSparkEmitters = null;
    this._portalSparkPool = [];
    this._portalSparkEmitters = null;
    this._heroCompassReady = true;
    this._heroCompassReadyMix = 1;
    this._weekEventKey = 'default';
    this._weekTintDayHex = null;
    this._weekTintNightHex = null;
    this._weekTintTheme = 'default';
    this._weekSkyHorHex = null;
    this._weekSkyHorMix = 0;
    this._weekFogHex = null;
    this._weekFogMix = 0;
    this._weekGlowBoost = 0;
    this._sacredLightShafts = null;
    this._sacredShaftInst = null;
    this._sacredShaftMat = null;
    this._capturePool = [];
    this._captureCursor = 0;
    this._lastCaptureRingAt = null;
    this._portalRipplePool = [];
    this._portalRippleCursor = 0;
    this._lastPortalRippleAt = null;
    this._pickupSparklePool = [];
    this._pickupSparkleCursor = 0;
    this._lastPickupSparkleAt = null;
    this._butterflyPool = null;
    this.butterflies = null;
    this._butterflyInst = null;
    this._butterflyMat = null;
    this._hawkBodyInst = null;
    this._hawkWingInst = null;
    this._gullBodyInst = null;
    this._gullWingInst = null;
    this._gullTipInst = null;
    this._doveBodyInst = null;
    this._doveWingInst = null;
    this._castleSparkInst = null;
    this._portalSparkInst = null;
    this._buoyInst = null;
    this._quadrantStats = null;
    this._prewarmGroup = null;
    if (this._prewarmDummyMat) { this._prewarmDummyMat.dispose(); this._prewarmDummyMat = null; }
    this._prewarmDone = false;
    this._sunRelPos = null;
    this._shadowSnapX = NaN;
    this._shadowSnapZ = NaN;
    this._lastShCamX = NaN;
    this._lastShCamY = NaN;
    this._lastShCamZ = NaN;
    this._lastShFwdX = NaN;
    this._lastShFwdY = NaN;
    this._lastShFwdZ = NaN;
    this._perfLowActive = false;
    this._updTick = 0;
    this._lowSlowAccDt = 0;
    this._lighthouseObjs = null;
    this._lighthouseAnimLen = -1;
    this._hawkBodyMat = null;
    this._hawkWingMat = null;
    this._seagullBodyMat = null;
    this._seagullWingMat = null;
    this._seagullTipMat = null;
    this._doveBodyMat = null;
    this._doveWingMat = null;
    for (const mk of ['_pathMatDay1', '_pathMatDay2', '_pathMatDay3', '_pathMatAmbush', '_pathCollarMat']) {
      if (this[mk]) { this[mk].dispose(); this[mk] = null; }
    }
    this._pathMatOk = null;
    this._pathMatFar = null;
    disposeObject3D(this.scene);
    this.scene.clear();
    this._guardZoneMesh = null;
    this._dimDoorRing = null;
    this.dimDoorActive = false;
    this._hoverTileRing = null;
    this._tileHoverRim = null;
    this._destPinGroup = null;
    this._previewPathSteps = null;
    this._previewPathIntent = null;
    this._activeWalkSteps = null;
    this._hoveredObj = null;
    if (this._hoverRestoring) this._hoverRestoring.clear();
    this._queuedGoalMesh = null;
    this._windSwayMeshes = null;
    this._flowerMats = null;
    this._lavaEmberMat = null;
    this._craterLavaMat = null;
    this._volcanicEmberMats = null;
    this._skyCloudsMeta = null;
    this._surfFoamMat = null;
    this._surfFoamMesh = null;
    this._roadLampMat = null;
    this._roadLampPoolMat = null;
    this._roadLampPoolMesh = null;
    this._roadLampHaloMat = null;
    this._roadLampHaloMesh = null;
    this._campfireFlameMat = null;
    this._campfirePoolMat = null;
    this._campfireHaloMat = null;
    this._campfireHaloMesh = null;
    this._campfireFlameMesh = null;
    this.rimLight = null;
    this._pingRing = null;
    this._pingLife = 0;
    this.castleNightLight = null;
    this._secondaryCastleLights = null;
    this.bossLairLight = null;
    this.objects.clear();
    this.enemyHeroes = [];
    this.spawnCount = 0;
    this.playerHeroes = [];
    this.activeHeroIdx = 0;
    this.animated = [];
    this.clouds = [];
    this.birds = [];
    this.hawks = [];
    this.seagulls = [];
    this.citadelDoves = [];
    this.butterflies = [];
    this.dustPool = [];
    this.lampMats = [];
    this.pathTiles.clear();
    this.built = false;
    this.time = 0;
    this.enemyTurn = false;
    this.battlePending = null;
    this.moving = false;
    this.pending = null;
    this._undoState = null;
    this.grailPos = null;
    this._lastPathCbMode = null;
  }

  // ---------- 英雄与多英雄管理 ----------
  buildHero() {
    this.heroMesh = createHero('player');
    const w = this.tileWorld(this.hero.x, this.hero.y);
    const gy = this.getTileGroundY(this.hero.x, this.hero.y);
    this.heroMesh.position.set(w.x, gy, w.z);
    this._syncHeroGroundContact(this.heroMesh, gy, 0, this._lastGroundOnBridge);
    this.scene.add(this.heroMesh);
    const heroLabelText = this.hero?.name
      ? localizeWorldName(String(this.hero.name).split(' · ')[0], 'Ally Hero')
      : (getLang() === 'en' ? 'Ally Hero' : '我方英雄');
    const nameTag = makeTextSprite(heroLabelText, { scale: 0.62, color: '#a8d4ff', border: 'rgba(79,159,255,0.9)' });
    nameTag.userData.labelText = heroLabelText;
    nameTag.position.set(0, 2.55, 0);
    this.heroMesh.add(nameTag);
    this.hero.mesh = this.heroMesh;
    this.playerHeroes = [this.hero];
    this.activeHeroIdx = 0;

    // Wave 14：活跃玩家英雄脚下旋转金青罗盘方位基环（独立挂于 scene，绝不触碰 heroMesh/animNode 保持 e2e7 0° 零误差，共享预热几何零显存增量）
    if (!this._heroCompassRingGeo || !this._heroCompassArrowGeo) this._prewarmSharedEffectGeos();
    const compGrp = new THREE.Group();
    const compRingMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uReady: { value: 1.0 },
        uSleep: { value: 0.0 },
        uDawnPulse: { value: 0.0 },
        uDawnImperial: { value: 0.0 },
        uDuskGlow: { value: 0.0 },
        uGroundLuma: { value: 0.55 },
        uCbMode: { value: isWorldCbMode() ? 1.0 : 0.0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vPos;
        void main() {
          vPos = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uReady;
        uniform float uSleep;
        uniform float uDawnPulse;
        uniform float uDawnImperial;
        uniform float uDuskGlow;
        uniform float uGroundLuma;
        uniform float uCbMode;
        varying vec2 vPos;
        void main() {
          float ang = atan(vPos.x, vPos.y); // 0 = 正前方 +Z
          float rNorm = clamp((length(vPos) - 0.62) / 0.16, 0.0, 1.0);
          float spinSpeed = mix(mix(0.32, 1.18, uReady), 0.24, uSleep);
          float spin = ang - uTime * spinSpeed;
          float arc = 0.55 + 0.45 * sin(spin * 2.0);
          float ticks = smoothstep(0.90, 0.99, cos(ang * 8.0));
          float frontBoost = smoothstep(0.52, 1.0, cos(ang));
          // Wave 54/71：全时段/全地貌 + 实时 Okabe-Ito cb-mode (天空蓝 #56B4E9 / 亮黄 #F0E442 / 休整琥珀 #E69F00) 高对比三态罗盘基环
          vec3 gold = mix(vec3(1.00, 0.88, 0.34), vec3(0.94, 0.89, 0.26), uCbMode);
          vec3 cyan = mix(vec3(0.24, 0.86, 1.00), vec3(0.34, 0.71, 0.91), uCbMode);
          vec3 activeCol = mix(cyan, gold, clamp(frontBoost * 0.72 + ticks * 0.48, 0.0, 1.0));
          vec3 restSlate = mix(vec3(0.56, 0.66, 0.78), vec3(0.82, 0.89, 0.96), clamp(frontBoost * 0.55 + ticks * 0.45, 0.0, 1.0));
          float lanternBreath = 0.5 + 0.5 * sin(uTime * 1.65);
          vec3 sleepA0 = mix(vec3(0.96, 0.56, 0.14), vec3(0.90, 0.62, 0.00), uCbMode);
          vec3 sleepA1 = mix(vec3(1.00, 0.84, 0.38), vec3(0.94, 0.89, 0.26), uCbMode);
          vec3 sleepAmber = mix(sleepA0, sleepA1, clamp(frontBoost * 0.48 + ticks * 0.38 + lanternBreath * 0.30, 0.0, 1.0));
          vec3 col = mix(restSlate, activeCol, uReady);
          col = mix(col, sleepAmber, uSleep);
          // 亮色雪地/日间草坡启用细微玄墨轮廓边衬，暗夜/焦土适度提亮中心流光
          float edgeRim = smoothstep(0.24, 0.02, rNorm) + smoothstep(0.76, 0.98, rNorm);
          float rimDarkAmt = clamp(edgeRim * (0.42 + uGroundLuma * 0.46) * (1.0 - uDuskGlow * 0.35), 0.0, 0.82);
          vec3 inkRimCol = mix(vec3(0.08, 0.11, 0.16), vec3(0.16, 0.10, 0.04), uSleep);
          float nightLift = 1.0 + uDuskGlow * 0.20;
          col = mix(col * nightLift, inkRimCol, rimDarkAmt);
          float readyA = clamp(0.46 + arc * 0.20 + ticks * 0.18 + frontBoost * 0.16 + uDuskGlow * 0.08, 0.0, 0.92);
          float restA = clamp(0.34 + arc * 0.10 + ticks * 0.14 + frontBoost * 0.10 + uGroundLuma * 0.10, 0.0, 0.64);
          float baseA = mix(restA, readyA, uReady);
          float sleepA = clamp(0.42 + lanternBreath * 0.16 + arc * 0.10 + ticks * 0.14 + frontBoost * 0.10 + uDuskGlow * 0.08, 0.0, 0.84);
          baseA = mix(baseA, sleepA, uSleep);
          // Wave 35：新的一天/新一周晨曦金辉扫过
          float dawnWave = 0.5 + 0.5 * cos(ang - (1.0 - uDawnPulse) * 8.8);
          vec3 dawnCol = mix(vec3(1.00, 0.89, 0.48), vec3(1.00, 0.97, 0.74), uDawnImperial);
          float dawnBoost = uDawnPulse * (0.58 + 0.42 * dawnWave) * mix(0.75, 1.05, uDawnImperial);
          col = mix(col, dawnCol, clamp(dawnBoost * 0.86, 0.0, 0.94));
          gl_FragColor = vec4(col, clamp(baseA + edgeRim * 0.14 * uGroundLuma + dawnBoost * 0.34, 0.0, 0.96));
        }
      `,
    });
    const compRing = new THREE.Mesh(this._heroCompassRingGeo, compRingMat);
    compRing.renderOrder = 4;
    const compArrowMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const compArrow = new THREE.Mesh(this._heroCompassArrowGeo, compArrowMat);
    compArrow.renderOrder = 5;
    // Wave 22：携带神器/圣杯时的皇家流金外辉共鸣环（100% 复用预热共享 _readyRingGeo -> +0/+0 GPU）
    const gloryMat = new THREE.MeshBasicMaterial({
      color: 0xffd76b,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    const gloryRing = new THREE.Mesh(this._readyRingGeo, gloryMat);
    gloryRing.position.y = 0.012;
    gloryRing.renderOrder = 5;
    gloryRing.visible = false;
    // Wave 64：活跃英雄黄昏/午夜随行暖金马灯漫射地光晕 + 轻柔英雄随身提灯点光（正午严格隐匿/归零，100% 复用共享 _sparkleDiscGeo -> +0/+0 GPU，严守零触碰 heroMesh/animNode）
    if (!this._sparkleDiscGeo) this._prewarmSharedEffectGeos();
    const lanternPoolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uNightK: { value: 0 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform float uOpacity;
        uniform float uNightK;
        varying vec2 vUv;
        void main() {
          if (uOpacity <= 0.004) discard;
          vec2 p = (vUv - 0.5) * 2.0;
          float r = length(p);
          if (r >= 1.0) discard;
          float breath = 0.90 + 0.10 * sin(uTime * 2.45) * cos(uTime * 1.35 + 0.6);
          float pool = exp(-r * r * 2.35) * 0.58;
          float softRim = exp(-pow((r - 0.64) / 0.15, 2.0)) * 0.24;
          float motes = 0.0;
          for (int k = 0; k < 3; k++) {
            float fk = float(k);
            float ang = uTime * 0.42 + fk * 2.0944;
            float rad = 0.46 + 0.10 * sin(uTime * 1.5 + fk * 2.1);
            vec2 mp = vec2(cos(ang), sin(ang)) * rad;
            motes += exp(-dot(p - mp, p - mp) * 140.0) * (0.60 + 0.40 * sin(uTime * 3.6 + fk * 1.9));
          }
          float rimFade = smoothstep(1.0, 0.14, r);
          float alpha = clamp((pool + softRim + motes * 0.36) * rimFade * breath * uOpacity, 0.0, 0.84);
          if (alpha <= 0.005) discard;
          vec3 honeyGold = vec3(1.00, 0.78, 0.38);
          vec3 lanternIvory = vec3(1.00, 0.93, 0.70);
          vec3 col = mix(honeyGold, lanternIvory, clamp(pool * 0.65 + uNightK * 0.22 + motes * 0.5, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    const lanternPool = new THREE.Mesh(this._sparkleDiscGeo, lanternPoolMat);
    lanternPool.position.y = -0.014;
    lanternPool.scale.setScalar(2.65);
    lanternPool.renderOrder = 3;
    lanternPool.castShadow = false;
    lanternPool.receiveShadow = false;
    lanternPool.visible = false;
    if (this.heroLanternLight) {
      this.scene.remove(this.heroLanternLight);
      this.heroLanternLight = null;
    }
    this.heroLanternLight = new THREE.PointLight(0xffcb78, 0, 10.5, 1.6);
    this.heroLanternLight.position.set(w.x, gy + 2.15, w.z + 0.55);
    this.scene.add(this.heroLanternLight);

    compGrp.add(lanternPool, compRing, compArrow, gloryRing);
    compGrp.position.set(w.x, gy + 0.07, w.z);
    compGrp.userData = { ringMat: compRingMat, arrowMat: compArrowMat, arrow: compArrow, gloryRing, gloryMat, lanternPool, lanternMat: lanternPoolMat, readyMix: 1.0, sleepMix: 0.0 };
    this.scene.add(compGrp);
    this._heroCompassBase = compGrp;
  }

  /** 在城堡旁生成一位新招募的玩家副英雄实体 */
  spawnPlayerHeroMesh(hInfo) {
    let sx = hInfo.x, sy = hInfo.y;
    if (sx == null || sy == null) {
      // 在城堡周围找一个空格出生
      const c = this.castlePos || this.startPos;
      outer: for (let r = 1; r <= 3; r++) {
        for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
          const nx = c.x + dx, ny = c.y + dy;
          if (this.passable(nx, ny) && !this.playerHeroes.some(ph => ph.x === nx && ph.y === ny)) {
            sx = nx; sy = ny; break outer;
          }
        }
      }
      if (sx == null) { sx = this.startPos.x; sy = this.startPos.y; }
    }
    const mesh = createHero('player');
    const w = this.tileWorld(sx, sy);
    const gy = this.getTileGroundY(sx, sy);
    mesh.position.set(w.x, gy, w.z);
    this._syncHeroGroundContact(mesh, gy, 0, this._lastGroundOnBridge);
    this.scene.add(mesh);
    const shortName = localizeWorldName((hInfo.name || '副英雄').split(' · ')[0], 'Ally Scout');
    const tag = makeTextSprite(shortName, { scale: 0.62, color: '#93c5fd', border: 'rgba(79,159,255,0.9)' });
    tag.userData.labelText = shortName;
    tag.position.set(0, 2.55, 0);
    mesh.add(tag);
    const entry = {
      id: hInfo.id,
      name: hInfo.name,
      x: sx, y: sy,
      movePoints: hInfo.movePoints ?? DIFF.moveMax,
      moveMax: hInfo.moveMax ?? DIFF.moveMax,
      sleeping: !!hInfo.sleeping,
      queuedGoal: hInfo.queuedGoal ? { ...hInfo.queuedGoal } : null,
      mesh,
    };
    this.playerHeroes.push(entry);
    this.updateFog();
    return entry;
  }

  /** Wave 75：移除/遣散副英雄实体（保留至少 1 位主英雄），洁净释放网格与标签显存并 1 帧重算全图视野与迷雾（零残留幻影视野、+0/+0 GPU） */
  removePlayerHero(target) {
    if (!this.playerHeroes || this.playerHeroes.length <= 1) return false;
    const idx = typeof target === 'number' ? target : this.playerHeroes.indexOf(target);
    if (idx < 0 || idx >= this.playerHeroes.length) return false;
    const [removed] = this.playerHeroes.splice(idx, 1);
    if (removed?.mesh) {
      this.scene?.remove(removed.mesh);
      disposeObject3D(removed.mesh);
      removed.mesh = null;
    }
    if (this.activeHeroIdx >= this.playerHeroes.length) {
      this.activeHeroIdx = this.playerHeroes.length - 1;
    } else if (idx < this.activeHeroIdx) {
      this.activeHeroIdx = Math.max(0, this.activeHeroIdx - 1);
    }
    this.hero = this.playerHeroes[this.activeHeroIdx];
    this.heroMesh = this.hero?.mesh || null;
    if (this._heroCompassBase && this.heroMesh) {
      const cgY = this.heroMesh.userData?.groundY ?? this.heroMesh.position.y;
      this._heroCompassBase.position.set(this.heroMesh.position.x, cgY + 0.07, this.heroMesh.position.z);
    }
    this._undoState = null;
    this.hidePath();
    this.updateFog();
    return true;
  }

  /** 返回玩家拥有的所有城堡列表（主城在前，光复的前线敌城在后） */
  getPlayerCastles() {
    const list = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'castle') continue;
      list.push({
        x: o.x, y: o.y,
        captured: !!o.data?.captured,
        name: o.data?.captured ? (o.data.name || '光复 · 暗影要塞') : '王国首都 · 圣光主城',
      });
    }
    list.sort((a, b) => Number(a.captured) - Number(b.captured));
    return list;
  }

  /** 回城术：瞬间将当前活跃英雄传送至指定城堡（默认主城）门前空地并刷新视野 */
  teleportHeroToCastle(targetPos = null) {
    const pos = targetPos || this.castlePos;
    if (!pos) return null;
    const cx = pos.x, cy = pos.y;
    let dest = null;
    for (let rad = 1; rad <= 3 && !dest; rad++) {
      for (let dx = -rad; dx <= rad && !dest; dx++) {
        for (let dy = -rad; dy <= rad && !dest; dy++) {
          const x = cx + dx, y = cy + dy;
          if (!this.inBounds(x, y) || !this.passable(x, y)) continue;
          if (this.objects.has(key(x, y))) continue;
          if (this.playerHeroes.some(ph => ph !== this.hero && ph.x === x && ph.y === y)) continue;
          dest = { x, y };
        }
      }
    }
    if (!dest) return null;
    const oldX = this.hero.x, oldY = this.hero.y;
    this.clearUndo();
    this.hero.x = dest.x;
    this.hero.y = dest.y;
    const w = this.tileWorld(dest.x, dest.y);
    const gy = this.getTileGroundY(dest.x, dest.y);
    this.heroMesh.position.set(w.x, gy, w.z);
    this._syncHeroGroundContact(this.heroMesh, gy, 0, this._lastGroundOnBridge);
    if (this.dustPool) {
      for (let i = 0; i < 6; i++) this.spawnDust(this.heroMesh.position);
    }
    this.updateFog();
    if (oldX !== dest.x || oldY !== dest.y) this.spawnPortalRipple(oldX, oldY, 0xa855f7);
    this.spawnPortalRipple(dest.x, dest.y, 0x38bdf8);
    return dest;
  }

  /** 双向星界传送门：将当前英雄瞬间传送至配对的另一端传送门 */
  teleportHeroToLandmark(targetKind) {
    const destObj = [...this.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === targetKind);
    if (!destObj) return null;
    const oldX = this.hero.x, oldY = this.hero.y;
    this.clearUndo();
    this.hero.x = destObj.x;
    this.hero.y = destObj.y;
    const w = this.tileWorld(destObj.x, destObj.y);
    const gy = this.getTileGroundY(destObj.x, destObj.y);
    this.heroMesh.position.set(w.x, gy, w.z);
    this._syncHeroGroundContact(this.heroMesh, gy, 0, this._lastGroundOnBridge);
    if (this.dustPool) {
      for (let i = 0; i < 8; i++) this.spawnDust(this.heroMesh.position);
    }
    this.updateFog();
    if (oldX !== destObj.x || oldY !== destObj.y) this.spawnPortalRipple(oldX, oldY, 0xc084fc);
    this.spawnPortalRipple(destObj.x, destObj.y, 0x38bdf8);
    return { x: destObj.x, y: destObj.y };
  }

  /** 次元之门：开启/关闭 6 格空间跃迁范围紫金光环（复用预热共享几何体，关闭时彻底释放材质，实时适配 cb-mode） */
  setDimensionDoorMode(active) {
    this.dimDoorActive = !!(active && this.built);
    if (this._dimDoorRing) {
      this.scene?.remove(this._dimDoorRing);
      disposeObject3D(this._dimDoorRing);
      this._dimDoorRing = null;
    }
    if (active && this.built && this.heroMesh && this.scene) {
      if (!this._dimDoorRingGeo) this._prewarmSharedEffectGeos();
      const mat = new THREE.MeshBasicMaterial({
        color: isWorldCbMode() ? 0xcc79a7 : 0xc084fc,
        transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false,
      });
      const ring = new THREE.Mesh(this._dimDoorRingGeo, mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(this.heroMesh.position.x, this.heroMesh.position.y + 0.35, this.heroMesh.position.z);
      this.scene.add(ring);
      this._dimDoorRing = ring;
    }
  }

  /** 次元之门：校验距离 <= 6 且已探索可通行无阻挡后瞬间跨障传送 */
  teleportHeroToTile(tx, ty) {
    if (!this.inBounds(tx, ty) || !this.passable(tx, ty)) return null;
    if (this.explored && this.explored[tx] && !this.explored[tx][ty]) return null;
    if (Math.hypot(tx - this.hero.x, ty - this.hero.y) > 6.35) return null;
    const occ = this.objects.get(key(tx, ty));
    if (occ && (occ.kind === 'monster' || occ.kind === 'enemyHero' || occ.kind === 'castle' || occ.kind === 'enemyCastle')) return null;
    if (this.playerHeroes.some(ph => ph !== this.hero && ph.x === tx && ph.y === ty)) return null;
    const oldX = this.hero.x, oldY = this.hero.y;
    this.clearUndo();
    this.hero.x = tx;
    this.hero.y = ty;
    const w = this.tileWorld(tx, ty);
    const gy = this.getTileGroundY(tx, ty);
    this.heroMesh.position.set(w.x, gy, w.z);
    this._syncHeroGroundContact(this.heroMesh, gy, 0, this._lastGroundOnBridge);
    if (this.dustPool) {
      for (let i = 0; i < 8; i++) this.spawnDust(this.heroMesh.position);
    }
    this.updateFog();
    if (oldX !== tx || oldY !== ty) this.spawnPortalRipple(oldX, oldY, 0x38bdf8);
    this.spawnPortalRipple(tx, ty, 0xc084fc);
    this.collectAt(tx, ty);
    return { x: tx, y: ty };
  }

  /** 切换当前操控的活跃玩家英雄 */
  switchActiveHero(idx) {
    if (idx < 0 || idx >= this.playerHeroes.length || this.moving) return false;
    this.activeHeroIdx = idx;
    this.hero = this.playerHeroes[idx];
    this.heroMesh = this.hero.mesh;
    this._undoState = null;
    this.hidePath();
    this.updateFog();
    return true;
  }

  /** 瞭望塔等奇观：永久驱散指定半径内的战争迷雾 */
  revealRadius(cx, cy, r = 9) {
    if (!this.explored) return;
    const r2 = r * r;
    for (let x = Math.max(0, cx - r); x <= Math.min(MW - 1, cx + r); x++) {
      for (let y = Math.max(0, cy - r); y <= Math.min(MH - 1, cy + r); y++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) this.explored[x][y] = true;
      }
    }
    this.updateFog();
    this._worldStateRev = (this._worldStateRev || 0) + 1;
  }

  /** 集齐 3 座方尖碑后在岛屿中心附近生成发光圣杯埋藏点（幂等：若已存在圣杯点则直接返回零重复） */
  spawnGrailSite() {
    if (!this.built || !this.scene) return null;
    for (const existing of this.objects.values()) {
      if (existing.kind === 'landmark' && existing.data?.landmark === 'grail_site') {
        this.grailPos = { x: existing.x, y: existing.y };
        return existing;
      }
    }
    const reach = this.reachableSet();
    let best = null;
    for (let tries = 0; tries < 250; tries++) {
      const x = randInt(8, MW - 9), y = randInt(8, MH - 9), k = key(x, y);
      if (this.type[x][y] === 'grass' && reach.has(k) && !this.objects.has(k)) {
        best = { x, y }; break;
      }
    }
    if (!best) return null;
    const obj = this.addObject('landmark', best.x, best.y, { landmark: 'grail_site', visited: false });
    this.grailPos = { x: best.x, y: best.y };
    this.revealRadius(best.x, best.y, 4);
    return obj;
  }

  /** 每周刷新风车、野外兵营与周常奇观的产量与金色就绪光环 */
  onNewWeek(growthMult = 1) {
    for (const o of this.objects.values()) {
      if (o.kind !== 'landmark') continue;
      const lm = LANDMARKS[o.data.landmark];
      if (lm?.weeklyStock) {
        o.data.stock = (o.data.stock || 0) + Math.max(1, Math.round(lm.weeklyStock * growthMult));
      }
      if (lm?.mercenary) {
        o.data.mercStock = o.data.mercStock || {};
        for (const m of MERCENARY_POOL) {
          o.data.mercStock[m.type] = (o.data.mercStock[m.type] || 0) + Math.max(1, Math.round(m.weeklyStock * growthMult));
        }
      }
      if ((lm?.weekly || lm?.weeklyStock || lm?.mercenary) && o.mesh?.userData?.readyRing) {
        o.mesh.userData._markedVisited = false;
        o.mesh.userData._refreshedLastWeek = o.data.lastWeek || 0;
        this._setLandmarkRingState(o.mesh, 'ready', o.data?.landmark);
      }
    }
    this.triggerDawnPulse(true);
  }

  /** Wave 35：新的一天/新一周晨曦金辉扫过（0.9s 丝滑缓出，流光掠过活跃英雄罗盘基环与全部已探索未访神龛光环，新一周强化帝国鎏金，+0/+0 GPU） */
  triggerDawnPulse(isNewWeek = false) {
    if (!this.built) return { active: false, isNewWeek: !!isNewWeek, dur: 0 };
    this._dawnPulse = 1.0;
    this._dawnPulseElapsed = 0;
    this._dawnPulseDur = 0.9;
    this._dawnPulseNewWeek = !!isNewWeek;
    const cu = this._heroCompassBase?.userData;
    if (cu?.ringMat?.uniforms?.uDawnPulse) {
      cu.ringMat.uniforms.uDawnPulse.value = 1.0;
      cu.ringMat.uniforms.uDawnImperial.value = isNewWeek ? 1.0 : 0.0;
    }
    return { active: true, isNewWeek: !!isNewWeek, dur: this._dawnPulseDur };
  }

  buildHover() {
    if (!this._hoverRingGeo) this._prewarmSharedEffectGeos();
    this.hoverRing = new THREE.Mesh(
      this._hoverRingGeo,
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.72, depthWrite: false })
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);

    // 复用池化 3D 贴地悬停框（四角星标战术格框 + 柔光内晕，随地形坡度贴合，零逐次分配）
    const htGeo = this._hoverTileRingGeo;
    const htMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x4ade80) },
        uAccentColor: { value: new THREE.Color(0xfde68a) },
        uPulseSpeed: { value: 4.4 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uPulseSpeed;
        varying vec2 vUv;
        void main() {
          vec2 p = abs(vUv - 0.5) * 2.0;
          float edge = max(p.x, p.y);
          float cornerMask = smoothstep(0.42, 0.56, min(p.x, p.y));
          float frame = smoothstep(0.84, 0.91, edge) * (1.0 - smoothstep(0.97, 1.0, edge));
          float cornerGlow = frame * (0.45 + 0.55 * cornerMask);
          float innerGlow = smoothstep(0.55, 0.90, edge) * 0.24 * (1.0 - smoothstep(0.95, 1.0, edge));
          float fill = 0.08 * (1.0 - smoothstep(0.92, 1.0, edge));
          float pulse = 0.82 + 0.18 * sin(uTime * uPulseSpeed);
          float sweep = 0.5 + 0.5 * sin(atan(vUv.y - 0.5, vUv.x - 0.5) * 2.0 - uTime * (uPulseSpeed * 0.45));
          float alpha = clamp((cornerGlow * 0.95 + innerGlow + fill) * pulse, 0.0, 0.94);
          vec3 col = mix(uColor, uAccentColor, clamp(cornerGlow * 0.48 + sweep * 0.26, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this._hoverTileRing = new THREE.Mesh(htGeo, htMat);
    this._hoverTileRing.renderOrder = 15;
    this._hoverTileRing.visible = false;
    this.scene.add(this._hoverTileRing);

    // Wave 12/24：预分配细腻地面外廓悬停光边（_tileHoverRim，随地形坡度贴合与意图平滑变色呼吸，零每帧分配，支持 setHoverTile(gx, gz)）
    const rimGeo = this._tileHoverRimGeo;
    const rimMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(0x4ade80) },
        uAccentColor: { value: new THREE.Color(0xfde68a) },
        uPulseSpeed: { value: 4.4 },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uColor;
        uniform vec3 uAccentColor;
        uniform float uPulseSpeed;
        varying vec2 vUv;
        void main() {
          vec2 p = abs(vUv - 0.5) * 2.0;
          float edge = max(p.x, p.y);
          float rim = smoothstep(0.87, 0.94, edge) * (1.0 - smoothstep(0.975, 1.0, edge));
          float corner = smoothstep(0.50, 0.72, min(p.x, p.y));
          float pulse = 0.66 + 0.34 * sin(uTime * uPulseSpeed);
          float alpha = rim * (0.44 + 0.16 * corner) * pulse;
          if (alpha <= 0.01) discard;
          vec3 col = mix(uColor, uAccentColor, 0.35 + 0.25 * corner);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this._tileHoverRim = new THREE.Mesh(rimGeo, rimMat);
    this._tileHoverRim.renderOrder = 14;
    this._tileHoverRim.visible = false;
    this.scene.add(this._tileHoverRim);

    // Wave 12 + Wave 6：预分配雕塑鎏金罗盘底座 + 迎风波纹燕尾战旗 + 四向箭头靶环（_destPinGroup，零每帧分配与零 GPU 增量）
    if (!this._compassRingGeo || !this._destPinPlinthGeo) this._prewarmSharedEffectGeos();
    const dpGrp = new THREE.Group();
    const pinPlinthMat = new THREE.MeshStandardMaterial({ color: 0xdcb95c, roughness: 0.36, metalness: 0.62, envMapIntensity: 0.44 });
    const pinPlinth = new THREE.Mesh(this._destPinPlinthGeo, pinPlinthMat);
    pinPlinth.position.y = 0.0;
    const pinFloat = new THREE.Group();
    const pinStaff = new THREE.Mesh(
      this._destPinStaffGeo,
      new THREE.MeshStandardMaterial({ color: 0xe6c86e, roughness: 0.34, metalness: 0.66, envMapIntensity: 0.44 })
    );
    pinStaff.position.y = 0.56;
    const dpBannerTex = makeEnvFabricTextures('banner');
    const flagMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 0.48,
      map: dpBannerTex.map, bumpMap: dpBannerTex.bumpMap, bumpScale: 0.024,
      roughness: 0.52, metalness: 0.06, side: THREE.DoubleSide,
    });
    const pinFlag = new THREE.Mesh(this._destPinFlagGeo, flagMat);
    pinFlag.position.set(0.015, 0.86, 0);
    const gemMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
    const pinGem = new THREE.Mesh(this._destPinGemGeo, gemMat);
    pinGem.position.y = 1.12;
    pinFloat.add(pinStaff, pinFlag, pinGem);
    const pinRingMat = new THREE.MeshBasicMaterial({
      color: 0x4ade80, transparent: true, opacity: 0.72, side: THREE.DoubleSide,
      depthWrite: false, blending: THREE.AdditiveBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const pinRing = new THREE.Mesh(this._compassRingGeo, pinRingMat);
    pinRing.position.y = 0.08;
    pinRing.scale.setScalar(0.76);
    dpGrp.add(pinPlinth, pinFloat, pinRing);
    dpGrp.userData = { pinPlinth, pinFloat, pinFlag, pinGem, pinRing, flagMat, gemMat, pinRingMat };
    dpGrp.renderOrder = 16;
    dpGrp.visible = false;
    this.scene.add(dpGrp);
    this._destPinGroup = dpGrp;
    this._previewPathSteps = null;
    this._previewPathIntent = null;
    this._activeWalkSteps = null;

    this._hoveredObj = null;
    this._hoverRestoring = new Set();

    // Wave 28/55：经典 HOMM3 3D 方向箭头行军路径（复用预热共享倒角箭头几何体；挂接玄墨底衬领圈杜绝正午雪原泛白，当日皇家鎏金 vs 次日暖古铜琥珀 vs 远日古铜板岩全时段高对比清晰分层，+0/+0 GPU！）
    this.pathDots = [];
    const chevronGeo = this._pathChevronGeo;

    this._pathMatDay1 = new THREE.MeshStandardMaterial({ color: 0xffdf59, emissive: 0xd99b18, emissiveIntensity: 0.56, roughness: 0.34, metalness: 0.14, envMapIntensity: 0.34 });
    this._pathMatDay2 = new THREE.MeshStandardMaterial({ color: 0xe88743, emissive: 0xa84814, emissiveIntensity: 0.44, roughness: 0.42, metalness: 0.16, envMapIntensity: 0.30 });
    this._pathMatDay3 = new THREE.MeshStandardMaterial({ color: 0xb8896a, emissive: 0x6b4532, emissiveIntensity: 0.34, roughness: 0.48, metalness: 0.16, envMapIntensity: 0.28 });
    this._pathMatAmbush = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xbe123c, emissiveIntensity: 0.62, roughness: 0.34, metalness: 0.12, envMapIntensity: 0.32 });
    this._pathCollarMat = new THREE.MeshBasicMaterial({ color: 0x0b101b, transparent: true, opacity: 0.82, depthWrite: false });
    this._pathMatOk = this._pathMatDay1;
    this._pathMatFar = this._pathMatDay2;

    for (let i = 0; i < 12; i++) {
      const d = new THREE.Mesh(chevronGeo, this._pathMatDay1.clone());
      d.visible = false;
      d.receiveShadow = false;
      d.castShadow = false;
      d.renderOrder = 15;
      this.scene.add(d);
      this.pathDots.push(d);
    }
    this._pathCollarInst = new THREE.InstancedMesh(chevronGeo, this._pathCollarMat, 12);
    this._pathCollarInst.visible = false;
    this._pathCollarInst.castShadow = false;
    this._pathCollarInst.receiveShadow = false;
    this._pathCollarInst.frustumCulled = false;
    this._pathCollarInst.renderOrder = 14;
    for (let i = 0; i < 12; i++) this._pathCollarInst.setMatrixAt(i, _ZERO_MAT);
    this._pathCollarInst.instanceMatrix.needsUpdate = true;
    this.scene.add(this._pathCollarInst);

    // Wave 15：复用预热共享 3×3 野怪警戒区琥珀绯红战术脉冲边框（6×6 世界单位，游走危险光流 + 四角琥珀警戒括，零 GPU 泄漏）
    if (!this._guardZoneGeo) this._prewarmSharedEffectGeos();
    const gzGeo = this._guardZoneGeo;
    const gzMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(isWorldCbMode() ? 0xd55e00 : 0xef4444) },
      },
      vertexShader: /* glsl */`
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */`
        uniform float uTime;
        uniform vec3 uColor;
        varying vec2 vUv;
        void main() {
          vec2 c = vUv - 0.5;
          vec2 p = abs(c) * 2.0;
          float edge = max(p.x, p.y);
          float border = smoothstep(0.89, 0.945, edge) * (1.0 - smoothstep(0.985, 1.0, edge));
          float glow = smoothstep(0.74, 0.94, edge) * 0.36;
          // 沿 3×3 警戒边巡游的琥珀绯红战术流光带，清晰标示伏击边线却不压暗地貌
          float ang = atan(c.y, c.x);
          float sweep = 0.5 + 0.5 * sin(ang * 4.0 - uTime * 3.8);
          float sweepMask = border * (0.55 + 0.45 * smoothstep(0.25, 0.95, sweep));
          vec2 g = abs(fract(vUv * 3.0 + 0.5) - 0.5);
          float grid = (1.0 - smoothstep(0.011, 0.029, min(g.x, g.y))) * 0.22 * step(edge, 0.93);
          float corner = smoothstep(0.76, 0.90, min(p.x, p.y)) * smoothstep(0.86, 0.94, edge) * 0.54;
          float breath = 0.78 + 0.22 * sin(uTime * 4.4);
          float fill = 0.055 * (1.0 - smoothstep(0.95, 1.0, edge));
          float alpha = clamp((sweepMask * 0.92 + glow + grid + corner + fill) * breath, 0.0, 0.92);
          vec3 amber = vec3(0.99, 0.76, 0.26);
          vec3 col = mix(uColor, amber, clamp(corner * 0.95 + sweep * border * 0.52, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this._guardZoneMesh = new THREE.Mesh(gzGeo, gzMat);
    this._guardZoneMesh.renderOrder = 14;
    this._guardZoneMesh.visible = false;
    this.scene.add(this._guardZoneMesh);

    // Wave 6：复用池化雕塑 3D 跨日远征目的地晶钻信标（8 棱削面奥术晶钻 + 双环星盘陀螺 + 四向罗盘靶环，零 GPU 泄漏）
    if (!this._waypointCrystalGeo || !this._waypointGyroGeo || !this._compassRingGeo) this._prewarmSharedEffectGeos();
    const qCbInit = isWorldCbMode();
    const qGrp = new THREE.Group();
    const qDiamond = new THREE.Mesh(
      this._waypointCrystalGeo,
      new THREE.MeshStandardMaterial({
        color: qCbInit ? 0x56b4e9 : 0xfde047, emissive: qCbInit ? 0x0072b2 : 0x10b981, emissiveIntensity: 0.65,
        roughness: 0.25, metalness: 0.45, envMapIntensity: 0.45,
      })
    );
    qDiamond.position.y = 1.65;
    const qHalo = new THREE.Mesh(
      this._waypointGyroGeo,
      new THREE.MeshBasicMaterial({ color: qCbInit ? 0xf0e442 : 0xfef08a, transparent: true, opacity: 0.84, depthWrite: false })
    );
    qHalo.position.y = 1.65;
    qHalo.rotation.x = Math.PI / 3;
    const qRing = new THREE.Mesh(
      this._compassRingGeo,
      new THREE.MeshBasicMaterial({ color: qCbInit ? 0x009e73 : 0x4ade80, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
    );
    qRing.scale.setScalar(0.78);
    qRing.position.y = 0.08;
    qGrp.add(qDiamond, qHalo, qRing);
    qGrp.userData = { diamond: qDiamond, halo: qHalo, ring: qRing };
    qGrp.renderOrder = 15;
    qGrp.visible = false;
    this.scene.add(qGrp);
    this._queuedGoalMesh = qGrp;
  }
  _syncPathCollars() {
    const inst = this._pathCollarInst;
    if (!inst || !this.pathDots) return;
    let any = false;
    for (let i = 0; i < this.pathDots.length; i++) {
      const d = this.pathDots[i];
      if (d.visible) {
        any = true;
        _WILD_DUMMY.position.set(d.position.x, d.position.y - 0.024, d.position.z);
        _WILD_DUMMY.quaternion.copy(d.quaternion);
        _WILD_DUMMY.scale.set(d.scale.x * 1.18, d.scale.y * 0.62, d.scale.z * 1.18);
        _WILD_DUMMY.updateMatrix();
        inst.setMatrixAt(i, _WILD_DUMMY.matrix);
      } else {
        inst.setMatrixAt(i, _ZERO_MAT);
      }
    }
    inst.visible = any;
    if (any) inst.instanceMatrix.needsUpdate = true;
  }

  hidePath() {
    if (this.pathDots) for (const d of this.pathDots) d.visible = false;
    if (this._pathCollarInst) this._pathCollarInst.visible = false;
    if (this._guardZoneMesh) this._guardZoneMesh.visible = false;
    if (this._hoverTileRing) this._hoverTileRing.visible = false;
    if (this._tileHoverRim) this._tileHoverRim.visible = false;
    if (this._destPinGroup) this._destPinGroup.visible = false;
    this._previewPathSteps = null;
    this._previewPathIntent = null;
    this._setHoveredObj(null);
  }
  clearPathPreview() { this.hidePath(); }

  /** Wave 12/24：设置精细地面悬停外廓光边（按意图平滑双色渐变与呼吸脉冲：翠金行军/暖金交互/绯琥珀迎战，贴合地形坡度，零分配；水/山/迷雾格严格隐匿） */
  setHoverTile(gx, gz, colorOrIntent = 0x4ade80) {
    if (!this._tileHoverRim) return;
    if (gx == null || gz == null || !this.inBounds(gx, gz) || this.type[gx][gz] === 'water' || this.type[gx][gz] === 'mountain' ||
        (this.explored && this.explored[gx] && !this.explored[gx][gz])) {
      this._tileHoverRim.visible = false;
      return;
    }
    const wasHidden = !this._tileHoverRim.visible;
    const w = this.tileWorld(gx, gz);
    this._tileHoverRim.position.set(w.x, w.y + 0.11, w.z);
    if (this.vh && this.vh[gx] && this.vh[gx + 1]) {
      const hx0 = (this.vh[gx][gz] + this.vh[gx][gz + 1]) * 0.5;
      const hx1 = (this.vh[gx + 1][gz] + this.vh[gx + 1][gz + 1]) * 0.5;
      const hz0 = (this.vh[gx][gz] + this.vh[gx + 1][gz]) * 0.5;
      const hz1 = (this.vh[gx][gz + 1] + this.vh[gx + 1][gz + 1]) * 0.5;
      _TMP_VEC.set(-(hx1 - hx0) / TILE, 1, -(hz1 - hz0) / TILE).normalize();
      this._tileHoverRim.quaternion.setFromUnitVectors(_UP_AXIS, _TMP_VEC);
    } else {
      this._tileHoverRim.quaternion.identity();
    }
    const cb = isWorldCbMode();
    let mainHex = cb ? 0x56b4e9 : 0x4ade80, accentHex = cb ? 0xf0e442 : 0xfde68a, pulseSp = 4.4, intentName = 'walk';
    if (colorOrIntent === 'combat' || colorOrIntent === 0xef4444 || colorOrIntent === 0xff5a4a) {
      mainHex = cb ? 0xd55e00 : 0xef4444; accentHex = cb ? 0xf0e442 : 0xf59e0b; pulseSp = 7.2; intentName = 'combat';
    } else if (colorOrIntent === 'interact' || colorOrIntent === 0xfde047 || colorOrIntent === 0xfbbf24) {
      const rawI = (typeof colorOrIntent === 'number') ? colorOrIntent : 0xfde047;
      mainHex = mapWorldFxColor(rawI, cb);
      accentHex = 0xfff7d6; pulseSp = 5.4; intentName = 'interact';
    } else if (typeof colorOrIntent === 'number') {
      mainHex = mapWorldFxColor(colorOrIntent, cb); accentHex = cb ? 0xf0e442 : 0xfde68a; pulseSp = 4.4; intentName = 'walk';
    }
    this._hoverTargetCol.setHex(mainHex);
    this._hoverTargetAccent.setHex(accentHex);
    this._hoverTargetPulse = pulseSp;
    this._hoverIntent = intentName;
    if (wasHidden) {
      this._tileHoverRim.material.uniforms.uColor.value.copy(this._hoverTargetCol);
      this._tileHoverRim.material.uniforms.uAccentColor.value.copy(this._hoverTargetAccent);
      this._tileHoverRim.material.uniforms.uPulseSpeed.value = pulseSp;
      if (this._hoverTileRing) {
        this._hoverTileRing.material.uniforms.uColor.value.copy(this._hoverTargetCol);
        this._hoverTileRing.material.uniforms.uAccentColor.value.copy(this._hoverTargetAccent);
        this._hoverTileRing.material.uniforms.uPulseSpeed.value = pulseSp;
      }
    }
    this._tileHoverRim.visible = true;
  }

  /** Wave 12/71/80：将预分配目的地信标战旗精确定位并按意图配色（严守迷雾零透雾与 Okabe-Ito cb-mode 1帧热切换，零 GPU 分配） */
  _positionDestPin(tx, ty, intentHex = 0x4ade80) {
    if (!this.built || !this._destPinGroup || !this.inBounds(tx, ty)) return;
    if (!this.showcaseMode && this.explored && !(this.explored[tx]?.[ty])) {
      this._destPinGroup.visible = false;
      return;
    }
    const w = this.tileWorld(tx, ty);
    const gy = this.getTileGroundY(tx, ty);
    this._destPinGroup.position.set(w.x, gy, w.z);
    const u = this._destPinGroup.userData;
    u.rawIntentHex = intentHex;
    const dispHex = mapWorldIntentColor(intentHex, isWorldCbMode());
    u.flagMat.color.setHex(dispHex);
    u.flagMat.emissive.setHex(dispHex);
    u.gemMat.color.setHex(dispHex);
    u.pinRingMat.color.setHex(dispHex);
    this._destPinGroup.visible = true;
  }

  /** Wave 28/55/71：按当日/次日/远日/伏击分级为 3D 路径箭头赋色（标准模式：皇家鎏金/暖古铜琥珀/古铜板岩/绯红；cb-mode：Okabe-Ito 当日 #009E73/#56B4E9 vs 次日 #E69F00 vs 远日/伏击 #D55E00，零材质新建与全时段玄墨领圈高对比） */
  _stylePathDot(dot, tier, intent = 'walk', baseScale = 1.0) {
    const m = dot.material;
    const cb = isWorldCbMode();
    let col = 0xffdf59, em = 0xd99b18, peakEm = 0xfff8c9, baseInt = 0.56, peakInt = 1.32;
    if (cb) {
      if (tier === 'ambush') {
        col = 0xd55e00; em = 0x9a3412; peakEm = 0xf0e442; baseInt = 0.66; peakInt = 1.42;
      } else if (tier === 'day1') {
        if (intent === 'interact') {
          col = 0x56b4e9; em = 0x0072b2; peakEm = 0xe0f2fe; baseInt = 0.62; peakInt = 1.38;
        } else {
          col = 0x009e73; em = 0x007556; peakEm = 0x56b4e9; baseInt = 0.60; peakInt = 1.36;
        }
      } else if (tier === 'day2') {
        col = 0xe69f00; em = 0xb07500; peakEm = 0xf0e442; baseInt = 0.50; peakInt = 1.14;
      } else {
        col = 0xd55e00; em = 0x8f3a00; peakEm = 0xfdba74; baseInt = 0.42; peakInt = 0.98;
      }
    } else if (tier === 'ambush') {
      col = 0xf43f5e; em = 0xbe123c; peakEm = 0xfda4af; baseInt = 0.62; peakInt = 1.38;
    } else if (tier === 'day1') {
      if (intent === 'interact') {
        col = 0xfff08a; em = 0xe5a00d; peakEm = 0xfffef0; baseInt = 0.60; peakInt = 1.38;
      } else {
        col = 0xffdf59; em = 0xd99b18; peakEm = 0xfff8c9; baseInt = 0.56; peakInt = 1.32;
      }
    } else if (tier === 'day2') {
      col = 0xe88743; em = 0xa84814; peakEm = 0xffc470; baseInt = 0.44; peakInt = 1.02;
    } else {
      col = 0xb8896a; em = 0x6b4532; peakEm = 0xe6b894; baseInt = 0.34; peakInt = 0.82;
    }
    m.color.setHex(col);
    m.emissive.setHex(em);
    m.emissiveIntensity = baseInt;
    m.depthTest = true;
    dot.scale.setScalar(baseScale);
    dot.userData.pathTier = tier;
    dot.userData.pathIntent = intent;
    dot.userData.baseScale = baseScale;
    dot.userData.emBaseHex = em;
    dot.userData.emPeakHex = peakEm;
    dot.userData.emBaseInt = baseInt;
    dot.userData.emPeakInt = peakInt;
  }

  /** Wave 12/28/80：独立路径预览展示接口（严守战争迷雾零透雾截断，同步 3D 流动明度行军箭头、当日/次日分色、目的地战旗信标与小地图金墨虚线轨迹，零 GPU 分配） */
  showPath(steps, intent = 'walk') {
    this.hidePath();
    if (!this.built || !this.scene || !Array.isArray(steps) || !steps.length || !this.pathDots) return;
    const intentHex = intent === 'combat' ? 0xef4444 : (intent === 'interact' ? 0xfde047 : 0x4ade80);
    const explSteps = [];
    for (let i = 0; i < steps.length && explSteps.length < this.pathDots.length; i++) {
      const st = steps[i];
      if (!st || !this.inBounds(st.x, st.y)) break;
      if (!this.showcaseMode && this.explored && !(this.explored[st.x]?.[st.y])) break;
      explSteps.push(st);
    }
    if (!explSteps.length) return;
    const rem = Math.max(0, this.hero?.movePoints ?? 10);
    const dayMax = Math.max(1, this.hero?.moveMax ?? 15);
    let acc = 0;
    for (let i = 0; i < explSteps.length; i++) {
      const st = explSteps[i];
      acc += st.cost ?? 1;
      const dot = this.pathDots[i];
      const sw = this.tileWorld(st.x, st.y);
      const baseY = this.getTileGroundY(st.x, st.y) + 0.26;
      dot.position.set(sw.x, baseY, sw.z);
      if (i + 1 < explSteps.length) {
        const nw = this.tileWorld(explSteps[i + 1].x, explSteps[i + 1].y);
        dot.lookAt(nw.x, this.getTileGroundY(explSteps[i + 1].x, explSteps[i + 1].y) + 0.26, nw.z);
      } else {
        const prev = i > 0 ? explSteps[i - 1] : { x: this.hero.x, y: this.hero.y };
        const pw = this.tileWorld(prev.x, prev.y);
        dot.lookAt(sw.x + (sw.x - pw.x), baseY, sw.z + (sw.z - pw.z));
      }
      const tier = intent === 'combat'
        ? 'ambush'
        : (acc <= rem + 0.001 ? 'day1' : (acc <= rem + dayMax + 0.001 ? 'day2' : 'day3'));
      this._stylePathDot(dot, tier, intent, i === explSteps.length - 1 ? 1.15 : 1.0);
      dot.userData.baseY = baseY;
      dot.userData.stepIdx = i;
      dot.visible = true;
    }
    this._syncPathCollars();
    const last = steps[steps.length - 1];
    const destExpl = !this.explored || this.showcaseMode || !!(last && this.explored[last.x]?.[last.y]);
    this._previewPathSteps = explSteps;
    this._previewPathIntent = intentHex;
    if (destExpl && last) this._positionDestPin(last.x, last.y, intentHex);
  }

  /** 设置当前鼠标悬停的交互物件（矿场/奇观/拾取/宝物），驱动轻柔微抬与缩放触感反馈 */
  _setHoveredObj(obj) {
    const next = (obj && obj.mesh && (obj.kind === 'mine' || obj.kind === 'landmark' || obj.kind === 'pickup' || obj.kind === 'artifact'))
      ? obj : null;
    if (this._hoveredObj === next) return;
    if (this._hoveredObj && this._hoverRestoring) {
      this._hoverRestoring.add(this._hoveredObj);
    }
    this._hoveredObj = next;
    if (next) {
      if (!next._hoverBaseScale) next._hoverBaseScale = next.mesh.scale.clone();
      if (this._hoverRestoring) this._hoverRestoring.delete(next);
    }
  }

  // ---------- 地图书签 ----------
  // 确保书签标记的共享几何体/材质已创建（build() 预热 + 全部书签共用 -> 局内切换 +0/+0 GPU，实时同步 Normal/cb-mode）
  _ensureBookmarkAssets() {
    if (!this._bookmarkGeo) {
      this._bookmarkGeo = new THREE.TorusGeometry(0.45, 0.07, 8, 20);
      this._bookmarkGeo.userData.shared = true;
    }
    if (!this._bookmarkMat) {
      this._bookmarkMat = new THREE.MeshBasicMaterial({
        color: isWorldCbMode() ? 0xcc79a7 : 0xffd76b, transparent: true, opacity: 0.95,
        depthTest: false, depthWrite: false,
      });
    }
  }
  // 在地块上方添加书签标记（发光圆环，y=2.0；严守战争迷雾门控，未探索陆地绝不透雾显露）
  addBookmarkMesh(x, y) {
    this._ensureBookmarkAssets();
    const k = key(x, y);
    if (this.bookmarkMeshes.has(k)) return;
    const w = this.tileWorld(x, y);
    const ring = new THREE.Mesh(this._bookmarkGeo, this._bookmarkMat);
    ring.position.set(w.x, w.y + 2.0, w.z);
    ring.renderOrder = 1000;
    ring.userData.tile = { x, y };
    ring.visible = !this.explored || !!(this.explored[x] && this.explored[x][y]);
    this.scene.add(ring);
    this.bookmarkMeshes.set(k, ring);
  }
  // 移除书签标记
  removeBookmarkMesh(x, y) {
    const k = key(x, y);
    const ring = this.bookmarkMeshes.get(k);
    if (ring) { this.scene.remove(ring); this.bookmarkMeshes.delete(k); }
  }
  // 切换书签状态：有则移除，无则添加（双语 EN/ZH 提示 + 1帧同步小地图修订号）
  toggleBookmark(x, y) {
    if (!this.inBounds(x, y)) return false;
    const k = key(x, y);
    const en = getLang() === 'en';
    if (this.bookmarks.has(k)) {
      this.bookmarks.delete(k);
      this.removeBookmarkMesh(x, y);
      this._worldStateRev = (this._worldStateRev || 0) + 1;
      sfx('select');
      this.events?.toast?.(en ? 'Bookmark removed' : '已取消标记', '');
      return false;
    } else {
      this.bookmarks.add(k);
      this.addBookmarkMesh(x, y);
      this._worldStateRev = (this._worldStateRev || 0) + 1;
      sfx('select');
      this.events?.toast?.(en ? 'Bookmark placed' : '已标记地点', 'good');
      return true;
    }
  }

  // ---------- 战争迷雾 ----------
  // 单张 CanvasTexture 覆盖全图，双线性过滤 + 径向渐变实现平滑视野边缘
  buildFog() {
    this.explored = [];
    this.visible = [];
    for (let x = 0; x < MW; x++) {
      this.explored[x] = new Array(MH).fill(false);
      this.visible[x] = new Array(MH).fill(false);
    }
    // 恢复存档的已探索区域
    if (this._pendingExplored) {
      for (let x = 0; x < MW; x++) {
        const col = this._pendingExplored[x];
        if (!col) continue;
        for (let y = 0; y < MH; y++) this.explored[x][y] = col[y] === '1';
      }
      this._pendingExplored = null;
    }
    // 高超采样画布：每格 16 像素 + Mipmap 双线性过滤，消除方块感
    const SS = 16;
    const cv = document.createElement('canvas');
    cv.width = MW * SS; cv.height = MH * SS;
    this._fogCanvas = cv;
    this._fogCtx = cv.getContext('2d');
    this._fogSS = SS;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.flipY = true; // canvas 顶行 ↔ tile y=0（与 PlaneGeometry 默认 UV 对齐）
    this._fogTex = tex;
    // 覆盖全图的平面 —— 必须与地形【同尺寸、同细分、同起伏】。
    //
    // 曾经是一张压在 y=0.12 的纯平面。配 depthTest=false 时它糊住城堡（见下方材质注释）；
    // 只把 depthTest 改成 true 又会露馅：地形有起伏，凡是高于 0.12 的地方地形赢了深度
    // 测试，未探索区反而显出来。所以平面必须贴着地形走 —— 复用 this.vh 的逐顶点高度，
    // 抬高一个固定薄层。这样雾既能被更近的高物体正确遮挡，又能严丝合缝盖住地面。
    const geo = new THREE.PlaneGeometry(MW * TILE, MH * TILE, MW * 2, MH * 2);
    geo.rotateX(-Math.PI / 2);
    {
      const pos = geo.attributes.position;
      const LIFT = 0.12;                       // 贴地薄层，避免与 2× 细分地形 z-fighting 与山脊穿帮
      for (let i = 0; i < pos.count; i++) {
        const fx = clamp(pos.getX(i) / TILE + MW / 2, 0, MW);
        const fz = clamp(pos.getZ(i) / TILE + MH / 2, 0, MH);
        pos.setY(i, this.sampleVh(fx, fz) + LIFT);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
    // ⚠ depthTest 必须为 true。
    //
    // 曾经设成 false（想让未探索区的树/建筑被雾完全盖住），但那会让这张位于
    // y=0.12 的平面**无视深度、画在所有物体之上**：从低角度看时，远处未探索格
    // 的近黑色雾会糊在投影到同一屏幕位置的近处高物体上。城堡是场上最高的物体，
    // 受害最严重——实测城堡区域纯黑像素占比 25.9%，看起来就是「一个大黑块」，
    // 开启 depthTest 后降到 12.3%（剩下的才是城堡背后真正该黑的背景）。
    //
    // 未探索区的遮挡改由两条各司其职的机制保证：
    //   1. 对象（城堡/矿场/野怪）—— updateFog 里 `o.mesh.visible = expl`，本就已隐藏
    //   2. 植被（树/岩石，InstancedMesh 无法按格 visible）—— _updateVegetationFog()
    //      把未探索格的实例缩放归零
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, depthTest: true,
      color: 0xffffff,
    });
    this.fogMesh = new THREE.Mesh(geo, mat);
    this.fogMesh.renderOrder = 999; // 透明队列中最后绘制，覆盖所有物体
    // position.y 保持 0：高度已烘进顶点（见上方），再整体抬高会破坏贴合
    this.scene.add(this.fogMesh);
    this.updateFog(true);
  }
  // 标记英雄周围视野为可见+已探索
  revealAround(cx, cy) {
    const r = this.sightRadius;
    const r2 = r * r;
    for (let x = Math.max(0, cx - r); x <= Math.min(MW - 1, cx + r); x++) {
      for (let y = Math.max(0, cy - r); y <= Math.min(MH - 1, cy + r); y++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          this.explored[x][y] = true;
          this.visible[x][y] = true;
        }
      }
    }
  }
  // 重算可见区域并重绘迷雾纹理 + 刷新对象可见性
  updateFog(initial = false) {
    if (!this.fogMesh) return;
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) this.visible[x][y] = false;
    this.revealAround(this.hero.x, this.hero.y);
    // 所有已招募的玩家英雄均同步提供视野
    for (const ph of this.playerHeroes) {
      if (ph && ph !== this.hero) this.revealAround(ph.x, ph.y);
    }
    // 所有我方城堡（含主城与光复前线要塞）均提供常驻半径 3 视野
    for (const o of this.objects.values()) {
      if (o.kind !== 'castle') continue;
      const r = 3, r2 = r * r;
      for (let x = Math.max(0, o.x - r); x <= Math.min(MW - 1, o.x + r); x++)
        for (let y = Math.max(0, o.y - r); y <= Math.min(MH - 1, o.y + r); y++)
          if ((x - o.x) ** 2 + (y - o.y) ** 2 <= r2) this.explored[x][y] = true;
    }
    this._drawFogTexture();
    this._updateVegetationFog();
    // 对象可见性：敌方英雄仅当前可见显示，其余已探索即显示
    for (const o of this.objects.values()) {
      if (!o.mesh) continue;
      const vis = this.visible[o.x] && this.visible[o.x][o.y];
      const expl = this.explored[o.x] && this.explored[o.x][o.y];
      o.mesh.visible = o.kind === 'enemyHero' ? vis : expl;
      if (o.label) o.label.visible = o.mesh.visible;
    }
    this._syncAllLandmarkReadyRings();
    if (this.bookmarkMeshes && this.bookmarkMeshes.size) {
      for (const ring of this.bookmarkMeshes.values()) {
        const bt = ring.userData?.tile;
        if (bt) ring.visible = !this.explored || !!(this.explored[bt.x] && this.explored[bt.x][bt.y]);
      }
    }
    if (this._cloudShadows) this._updateCloudShadows(0);
    this._worldStateRev = (this._worldStateRev || 0) + 1;
  }

  /** Wave 37：零每帧闭包分配的世界坐标探索态查询辅助 */
  _isExploredLand(wx, wz) {
    const tx = Math.floor(wx / TILE + MW / 2);
    const ty = Math.floor(wz / TILE + MH / 2);
    if (!this.inBounds(tx, ty)) return false;
    if (this.type?.[tx]?.[ty] === 'water') return false;
    return this.showcaseMode || !this.explored || !!(this.explored[tx] && this.explored[tx][ty]);
  }
  _isExploredWorld(wx, wz) {
    if (this.showcaseMode || !this.explored) return true;
    const tx = Math.floor(wx / TILE + MW / 2);
    const ty = Math.floor(wz / TILE + MH / 2);
    return this.inBounds(tx, ty) && !!(this.explored[tx] && this.explored[tx][ty]);
  }

  /** Wave 13：更新晴空流云地形投影（逐顶点贴合地形且严守低于迷雾层 +0.048 < +0.12、未探索区自动隐匿、入夜平滑归零） */
  _updateCloudShadows(dt) {
    if (!this._cloudShadows || !this._cloudShadows.length) return;
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    else if (dt > 0.1) dt = 0.1;
    const sunK = this._sunShadowStrength ?? 0;
    const limitX = MW * TILE * 0.5 + 12;
    const limitZ = MH * TILE * 0.5 + 12;
    for (let i = 0; i < this._cloudShadows.length; i++) {
      const cs = this._cloudShadows[i];
      if (dt > 0) {
        cs.x += cs.vx * dt;
        cs.z += (cs.vz + Math.sin(this.time * 0.25 + cs.phase) * 0.08) * dt;
        if (cs.x > limitX) cs.x = -limitX;
        else if (cs.x < -limitX) cs.x = limitX;
        if (cs.z > limitZ) cs.z = -limitZ;
        else if (cs.z < -limitZ) cs.z = limitZ;
      }
      if (sunK <= 0.005) {
        cs.fogFade = 0;
        cs.mat.opacity = 0;
        cs.mesh.visible = false;
        continue;
      }
      // 采样中心与四象限探索陆地覆盖率，全在未探索迷雾/远海下立即隐匿（杜绝任何透雾）
      const hx = cs.sx * 0.30, hz = cs.sz * 0.30;
      let explHits = 0;
      if (this._isExploredLand(cs.x, cs.z)) explHits += 2;
      if (this._isExploredLand(cs.x - hx, cs.z - hz)) explHits++;
      if (this._isExploredLand(cs.x + hx, cs.z - hz)) explHits++;
      if (this._isExploredLand(cs.x - hx, cs.z + hz)) explHits++;
      if (this._isExploredLand(cs.x + hx, cs.z + hz)) explHits++;
      const targetFog = explHits > 0 ? Math.min(1, explHits / 4) : 0;
      cs.fogFade = dt > 0 ? THREE.MathUtils.lerp(cs.fogFade, targetFog, Math.min(1, dt * 3.5)) : targetFog;
      // 地图边缘柔化淡出，防止穿界突兀跳变
      const edgeX = clamp(1 - Math.max(0, Math.abs(cs.x) - (MW * TILE * 0.44)) / 14, 0, 1);
      const edgeZ = clamp(1 - Math.max(0, Math.abs(cs.z) - (MH * TILE * 0.44)) / 14, 0, 1);
      const op = cs.baseOp * sunK * cs.fogFade * edgeX * edgeZ;
      if (op <= 0.004 || explHits === 0) {
        cs.mat.opacity = 0;
        cs.mesh.visible = false;
        continue;
      }
      cs.mat.opacity = op;
      if (this._cloudShadowColor) cs.mat.color.copy(this._cloudShadowColor);
      cs.mesh.visible = true;
      cs.mesh.position.set(cs.x, 0, cs.z);
      const pos = cs.mesh.geometry.attributes.position;
      const lxz = cs.localXZ;
      for (let vi = 0; vi < pos.count; vi++) {
        const wx = cs.x + lxz[vi * 2];
        const wz = cs.z + lxz[vi * 2 + 1];
        const fx = clamp(wx / TILE + MW / 2, 0, MW);
        const fz = clamp(wz / TILE + MH / 2, 0, MH);
        pos.setY(vi, Math.max(-0.47, this.sampleVh(fx, fz) + 0.048));
      }
      pos.needsUpdate = true;
    }
  }

  /** Wave 13/45：同步已探索灯塔与瞭望塔的黄昏/夜间旋转羽化灯束与海面反射扫射和谐亮度（未探索由 o.mesh.visible 严密隐藏，零额外贴图） */
  _syncLighthouseBeams() {
    const dusk = clamp(this._duskGlow ?? 0, 0, 1);
    const nightW = clamp(this._nightStarK ?? 0, 0, 1);
    const duskW = clamp(dusk * (1.0 - nightW * 0.85), 0, 1);
    const shaderTime = safeShaderTime(this.time);
    let activeCount = 0;
    let lastSeaOp = 0;
    if (!this._lighthouseObjs || this._lighthouseAnimLen !== this.animated.length) {
      this._lighthouseAnimLen = this.animated.length;
      this._lighthouseObjs = [];
      for (let i = 0; i < this.animated.length; i++) {
        const o = this.animated[i];
        if (o.kind === 'landmark' && o.mesh?.userData?.lighthouseFx) this._lighthouseObjs.push(o);
      }
    }
    for (let li = 0; li < this._lighthouseObjs.length; li++) {
      const o = this._lighthouseObjs[li];
      const fx = o.mesh?.userData?.lighthouseFx;
      if (!fx || !o.mesh.visible) continue;
      activeCount++;
      const pulse = 0.94 + Math.sin(this.time * 2.6 + o.x * 0.7) * 0.045 + Math.sin(this.time * 4.4 + o.y * 0.5) * 0.015;
      const beamMul = (fx.kind === 'lighthouse' ? (0.20 + dusk * 0.96) : (0.18 + dusk * 0.88)) * pulse;
      for (let i = 0; i < fx.beamMats.length; i++) {
        fx.beamMats[i].mat.opacity = clamp(fx.beamMats[i].base * beamMul, 0.06, 0.78);
      }
      if (fx.lanternHalo) {
        const haloOp = clamp((0.08 + dusk * 0.64) * pulse, 0, 0.76);
        fx.lanternHalo.material.opacity = haloOp;
        fx.lanternHalo.scale.setScalar(1.15 + dusk * 0.75 + Math.sin(this.time * 2.4) * 0.08);
      }
      if (fx.sweepSprites && fx.sweepSprites.length) {
        const showPlume = dusk > 0.05;
        const plumeOp = clamp(dusk * 0.24 * pulse, 0, 0.30);
        for (let si = 0; si < fx.sweepSprites.length; si++) {
          fx.sweepSprites[si].visible = showPlume;
          if (showPlume) fx.sweepSprites[si].material.opacity = plumeOp;
        }
      }
      if (fx.seaSweep && fx.seaSweepMat) {
        const showSea = dusk > 0.04;
        fx.seaSweep.visible = showSea;
        if (showSea) {
          fx.seaSweep.position.y = (-0.47) - o.mesh.position.y;
          fx.seaSweep.rotation.y = fx.hub.rotation.y;
          fx.seaSweepMat.uniforms.uTime.value = shaderTime;
          if (fx.seaSweepMat.uniforms.uDusk) fx.seaSweepMat.uniforms.uDusk.value = duskW;
          if (fx.seaSweepMat.uniforms.uNight) fx.seaSweepMat.uniforms.uNight.value = nightW;
          const seaOp = clamp(dusk * (0.48 + nightW * 0.14) * pulse, 0, 0.64);
          fx.seaSweepMat.uniforms.uOpacity.value = seaOp;
          lastSeaOp = seaOp;
        } else {
          fx.seaSweepMat.uniforms.uOpacity.value = 0;
        }
      }
    }
    if (this._lighthouseHarmony) {
      this._lighthouseHarmony.dusk = round2(duskW);
      this._lighthouseHarmony.night = round2(nightW);
      this._lighthouseHarmony.seaSweepOp = round3(lastSeaOp);
      this._lighthouseHarmony.activeCount = activeCount;
    }
  }

  /** Wave 30/46：每周星象主题联动大地图天空地平线柔辉、白昼花粉与夜间萤火虫微光色温（天使圣金 / 巨龙赤玫 / 奥术蓝紫 / 丰收庆典 / 默认中性还原；严守陆地约束 waterPollenLeak=0 与 geoΔ=0, texΔ=0） */
  setWeekEventTint(eventKey = 'default') {
    const raw = String(eventKey || 'default').toLowerCase().trim();
    const scBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    let theme = 'default';
    let dayHex = scBiome === 'ashen' ? 0xfdba74 : (scBiome === 'highland' ? 0xe0f2fe : (this.scenario === 'skirmish' ? 0xe4f59a : 0xffe899));
    let nightHex = scBiome === 'ashen' ? 0xff9f38 : 0xcbf976;
    let skyHorHex = null, skyHorMix = 0, fogHex = null, fogMix = 0, glowBoost = 0;
    if (raw === 'default' || raw === 'clear' || raw === 'none' || raw === '') {
      theme = 'default';
    } else if (raw.includes('angel') || raw === 'celestial') {
      theme = 'angel';
      dayHex = 0xfff0a6;
      nightHex = 0xffe484;
      skyHorHex = 0xffe5a8;
      skyHorMix = 0.28;
      fogHex = 0xdccfa8;
      fogMix = 0.16;
      glowBoost = 0.16;
    } else if (raw.includes('dragon') || raw === 'fire' || raw === 'valor' || raw === 'crimson') {
      theme = 'dragon';
      dayHex = 0xff9a6c;
      nightHex = 0xfb7185;
      skyHorHex = 0xff9e7d;
      skyHorMix = 0.30;
      fogHex = 0xd4948c;
      fogMix = 0.18;
      glowBoost = 0.14;
    } else if (raw.includes('arcane') || raw.includes('magic') || raw.includes('mana')) {
      theme = 'arcane';
      dayHex = 0xb8d8ff;
      nightHex = 0xa78bfa;
      skyHorHex = 0xb8b2f8;
      skyHorMix = 0.28;
      fogHex = 0x9aa4dc;
      fogMix = 0.16;
      glowBoost = 0.12;
    } else if (raw.includes('festival') || raw === 'harvest' || raw === 'fortune' || raw === 'alchemy' || raw === 'gold' || raw === 'blitz_wealth') {
      theme = 'festival';
      dayHex = 0xffe066;
      nightHex = 0xfde047;
      skyHorHex = 0xffe096;
      skyHorMix = 0.22;
      fogHex = 0xd8cba0;
      fogMix = 0.12;
      glowBoost = 0.10;
    }
    this._weekEventKey = raw || 'default';
    this._weekTintTheme = theme;
    this._weekTintDayHex = dayHex;
    this._weekTintNightHex = nightHex;
    this._weekSkyHorHex = skyHorHex;
    this._weekSkyHorMix = skyHorMix;
    this._weekFogHex = fogHex;
    this._weekFogMix = fogMix;
    this._weekGlowBoost = glowBoost;
    if (this.fireflies?.material?.uniforms) {
      this.fireflies.material.uniforms.uDayCol.value.setHex(dayHex);
      this.fireflies.material.uniforms.uNightCol.value.setHex(nightHex);
    }
    if (this.weatherPoints?.material && this.weatherMode === 'pollen') {
      this.weatherPoints.material.color.setHex(dayHex);
    }
    if (this.sky && this.sun) {
      this.updateDayNight(true);
    }
    return { key: this._weekEventKey, theme, dayHex, nightHex, skyHorHex, skyHorMix, glowBoost };
  }
  /** 标题全景展示模式：在开始画面隐藏迷雾并露出植被与建筑，正式开局后立即恢复迷雾 */
  setShowcaseMode(on) {
    this.showcaseMode = !!on;
    if (this.fogMesh) this.fogMesh.visible = !this.showcaseMode;
    this._updateVegetationFog();
    if (this.showcaseMode) {
      for (const o of this.objects.values()) {
        if (o.mesh) o.mesh.visible = true;
        if (o.label) o.label.visible = false; // 标题背景干净无浮字
      }
      this._syncAllLandmarkReadyRings();
      if (this.heroMesh) {
        const tag = this.heroMesh.children.find(c => c.isSprite);
        if (tag) tag.visible = false;
      }
    } else {
      if (this.heroMesh) {
        const tag = this.heroMesh.children.find(c => c.isSprite);
        if (tag) tag.visible = true;
      }
      this.updateFog();
    }
    if (this._cloudShadows) this._updateCloudShadows(0);
    this._worldStateRev = (this._worldStateRev || 0) + 1;
  }

  /**
   * Wave 2 空间四象限（2×2，每象限 16×16 格）视锥剔除与紧致包围球构建：
   * 将高频植被/山脉/草花/路石 InstancedMesh 按象限拆分并共享原始 BufferGeometry & Material（+0/+0 GPU），
   * 精确计算每个 InstancedMesh 的紧致 boundingBox/boundingSphere（frustumCulled = true），
   * 拉近或平移镜头时自动 GPU 视锥剔除 50%–75% 植被三角面，同时 100% 兼容 _veg 迷雾联动。
   */
  _partitionHeavyVegQuadrants() {
    if (!this._veg || !this._veg.length) return;
    const protectedMeshes = new Set();
    const protect = (m) => { if (m && m.isObject3D) protectedMeshes.add(m); };
    if (this._signpostBannerMeta?.vegGroup?.meshes) this._signpostBannerMeta.vegGroup.meshes.forEach(protect);
    if (this._harborBoatMeta?.vegGroup?.meshes) this._harborBoatMeta.vegGroup.meshes.forEach(protect);
    for (const k of [
      '_surfFoamMesh', '_obeliskMoteMesh', '_shrineAuraMesh', '_mineHearthMesh',
      '_magmaHaloMesh', '_magmaFissureMesh', '_waterReflMesh', '_bridgeCurrentMesh',
      '_coveGlintMesh', '_dragonEmberMesh', '_roadLampPoolMesh', '_roadLampHaloMesh',
      '_waystoneHaloMesh', '_pierFoamMesh', '_pierHaloMesh', '_plazaHearthMesh',
      '_bridgeLanternMesh', '_milestoneHaloMesh', '_snowGlintMesh', '_forestFireflyMesh',
      '_lighthouseWaterMesh', '_biomeMotesMesh', '_bridgeSprayMesh',
    ]) protect(this[k]);

    const halfW = MW >> 1;
    const halfH = MH >> 1;
    const swayByMesh = new Map();
    if (this._windSwayMeshes) {
      for (const sw of this._windSwayMeshes) if (sw?.mesh) swayByMesh.set(sw.mesh, sw);
    }

    const nextVeg = [];
    const nextSway = [];
    const replacedSway = new Set();
    let splitGroups = 0;
    let totalQuadrantMeshes = 0;
    const tmpCol = new THREE.Color();

    for (let gi = 0; gi < this._veg.length; gi++) {
      const grp = this._veg[gi];
      const { meshes, tileOf, base } = grp;
      if (!meshes || !meshes.length || !tileOf || !base) {
        nextVeg.push(grp);
        continue;
      }
      const n = tileOf.length >> 1;
      let isProtected = false;
      let totalGroupTris = 0;
      for (let mi = 0; mi < meshes.length; mi++) {
        const mm = meshes[mi];
        if (protectedMeshes.has(mm)) { isProtected = true; break; }
        const g = mm.geometry;
        const bt = g?.index ? Math.floor(g.index.count / 3) : Math.floor((g?.attributes?.position?.count || 0) / 3);
        totalGroupTris += bt * n;
      }
      // 仅对高面数高频植被/山脉/树木/石墙组（>=5000 tris 且 >=24 实例）按组自身紧致包围中点做 2×2 四象限拆分，兼顾低 Draw Call 与高视锥剔除率
      const shouldSplit = !isProtected && n >= 24 && totalGroupTris >= 5000;
      if (!shouldSplit) {
        for (let mi = 0; mi < meshes.length; mi++) {
          if (!protectedMeshes.has(meshes[mi])) {
            _computeInstancedBounds(meshes[mi], base[mi], 0.45);
          }
        }
        nextVeg.push(grp);
        continue;
      }

      let minTx = Infinity, maxTx = -Infinity, minTy = Infinity, maxTy = -Infinity;
      for (let i = 0; i < n; i++) {
        const tx = tileOf[i * 2], ty = tileOf[i * 2 + 1];
        if (tx < minTx) minTx = tx;
        if (tx > maxTx) maxTx = tx;
        if (ty < minTy) minTy = ty;
        if (ty > maxTy) maxTy = ty;
      }
      const midX = (minTx + maxTx) * 0.5;
      const midY = (minTy + maxTy) * 0.5;
      const buckets = [[], [], [], []];
      for (let i = 0; i < n; i++) {
        const tx = tileOf[i * 2], ty = tileOf[i * 2 + 1];
        const q = (tx > midX ? 1 : 0) + (ty > midY ? 2 : 0);
        buckets[q].push(i);
      }
      let nonEmpty = 0;
      for (let q = 0; q < 4; q++) if (buckets[q].length > 0) nonEmpty++;
      if (nonEmpty <= 1) {
        for (let mi = 0; mi < meshes.length; mi++) _computeInstancedBounds(meshes[mi], base[mi], 0.45);
        nextVeg.push(grp);
        continue;
      }

      splitGroups++;
      // 移除原整岛网格（不销毁其共享 geometry/material，由象限网格无缝承接，dispose() 100% 洁净释放）
      for (let mi = 0; mi < meshes.length; mi++) {
        const oldM = meshes[mi];
        if (oldM.parent) oldM.parent.remove(oldM);
        if (swayByMesh.has(oldM)) replacedSway.add(oldM);
      }

      for (let q = 0; q < 4; q++) {
        const idxs = buckets[q];
        const qn = idxs.length;
        if (qn === 0) continue;
        const qTileOf = new Int32Array(qn * 2);
        for (let j = 0; j < qn; j++) {
          const si = idxs[j];
          qTileOf[j * 2] = tileOf[si * 2];
          qTileOf[j * 2 + 1] = tileOf[si * 2 + 1];
        }
        const qMeshes = [];
        const qBase = [];
        for (let mi = 0; mi < meshes.length; mi++) {
          const srcM = meshes[mi];
          const srcArr = base[mi];
          const qm = new THREE.InstancedMesh(srcM.geometry, srcM.material, qn);
          qm.castShadow = srcM.castShadow;
          qm.receiveShadow = srcM.receiveShadow;
          qm.renderOrder = srcM.renderOrder;
          if (srcM.userData) Object.assign(qm.userData, srcM.userData);
          const dstArr = qm.instanceMatrix.array;
          const hasCol = !!srcM.instanceColor;
          for (let j = 0; j < qn; j++) {
            const si = idxs[j];
            const sOff = si * 16, dOff = j * 16;
            for (let k = 0; k < 16; k++) dstArr[dOff + k] = srcArr[sOff + k];
            if (hasCol) {
              srcM.getColorAt(si, tmpCol);
              qm.setColorAt(j, tmpCol);
            }
          }
          qm.instanceMatrix.needsUpdate = true;
          if (hasCol && qm.instanceColor) qm.instanceColor.needsUpdate = true;
          const qBaseArr = dstArr.slice();
          _computeInstancedBounds(qm, qBaseArr, 0.45);
          this.scene.add(qm);
          qMeshes.push(qm);
          qBase.push(qBaseArr);
          totalQuadrantMeshes++;
          const sw = swayByMesh.get(srcM);
          if (sw) nextSway.push({ mesh: qm, amp: sw.amp, speed: sw.speed, phase: sw.phase });
        }
        nextVeg.push({ meshes: qMeshes, tileOf: qTileOf, base: qBase, quadrant: q });
      }
    }

    this._veg = nextVeg;
    if (this._windSwayMeshes) {
      for (const sw of this._windSwayMeshes) {
        if (sw?.mesh && !replacedSway.has(sw.mesh)) nextSway.push(sw);
      }
      this._windSwayMeshes = nextSway;
    }
    this._quadrantStats = { splitGroups, totalQuadrantMeshes };
  }

  /**
   * Wave 2 全局静态材质去重池化：将大地图中完全静态的不透明 MeshStandardMaterial（岩壁/石墙/木栈/树干/漂木/石堆等）
   * 经由 getSharedMaterial 复用共享 GPU Program 与 Material UUID（跳过一切昼夜变色、风吹着色器、透明、粒子与外部对象材质，零显存泄漏）。
   */
  _dedupeStaticMapMaterials() {
    if (!this.scene) return;
    const skipNodes = new Set();
    for (const o of this.objects.values()) if (o?.mesh) skipNodes.add(o.mesh);
    if (this.heroMesh) skipNodes.add(this.heroMesh);
    for (const hm of (this.playerHeroes || [])) if (hm?.mesh) skipNodes.add(hm.mesh);
    for (const eh of (this.enemyHeroes || [])) if (eh?.mesh) skipNodes.add(eh.mesh);
    if (this.terrain) skipNodes.add(this.terrain);
    if (this.water) skipNodes.add(this.water);
    if (this.fogMesh) skipNodes.add(this.fogMesh);
    if (this.sky) skipNodes.add(this.sky);
    if (this._prewarmGroup) skipNodes.add(this._prewarmGroup);

    const skipMats = new Set();
    const addM = (m) => { if (m && m.isMaterial) skipMats.add(m); };
    for (const k of Object.keys(this)) {
      if (k === '_veg' || k === 'objects' || k === 'scene' || k === 'animated') continue;
      const v = this[k];
      if (!v) continue;
      if (v.isMaterial) addM(v);
      else if (v.isObject3D && v.material) addM(v.material);
      else if (Array.isArray(v)) {
        for (let i = 0; i < v.length; i++) {
          const item = v[i];
          if (!item) continue;
          if (item.isMaterial) addM(item);
          else if (item.material?.isMaterial) addM(item.material);
          else if (item.mesh?.material?.isMaterial) addM(item.mesh.material);
        }
      }
    }

    const qHex = (c) => {
      if (!c) return '0';
      const r = Math.round(c.r * 14), g = Math.round(c.g * 14), b = Math.round(c.b * 14);
      return `${r}_${g}_${b}`;
    };
    const isUnderSkip = (o) => {
      for (let p = o; p; p = p.parent) if (skipNodes.has(p)) return true;
      return false;
    };

    const replaced = new Set();
    const localCache = new Map();
    this.scene.traverse((o) => {
      if (!o.isMesh || isUnderSkip(o)) return;
      const m = o.material;
      if (!m || Array.isArray(m) || (!m.isMeshStandardMaterial && !m.isMeshBasicMaterial)) return;
      if (m.transparent || m.userData?.shared || skipMats.has(m)) return;
      if (m.onBeforeCompile && m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return;
      const sharedTexOnly =
        (!m.map || m.map.userData?.shared) &&
        (!m.bumpMap || m.bumpMap.userData?.shared) &&
        (!m.roughnessMap || m.roughnessMap.userData?.shared) &&
        (!m.alphaMap || m.alphaMap.userData?.shared) &&
        (!m.emissiveMap || m.emissiveMap.userData?.shared);
      const kind = m.isMeshStandardMaterial ? 'std' : 'bas';
      const rQ = m.isMeshStandardMaterial ? Math.round((m.roughness ?? 0.85) * 4) : 0;
      const mQ = m.isMeshStandardMaterial ? Math.round((m.metalness ?? 0) * 4) : 0;
      const emI = m.isMeshStandardMaterial ? Math.round((m.emissiveIntensity ?? 0) * 4) : 0;
      const atQ = Math.round((m.alphaTest || 0) * 10);
      const key = `map_${kind}|${m.map?.uuid || '0'}|${m.bumpMap?.uuid || '0'}|c${qHex(m.color)}|vc${m.vertexColors ? 1 : 0}|s${m.side}|fs${m.flatShading ? 1 : 0}|dw${m.depthWrite ? 1 : 0}|po${m.polygonOffset ? 1 : 0}|at${atQ}|r${rQ}|m${mQ}|e${qHex(m.emissive)}_${emI}`;
      let shared;
      if (sharedTexOnly) {
        shared = getSharedMaterial(key, () => m);
      } else {
        shared = localCache.get(key);
        if (!shared) { localCache.set(key, m); shared = m; }
      }
      if (shared !== m) {
        o.material = shared;
        replaced.add(m);
      }
    });
    for (const oldM of replaced) {
      if (!oldM.userData?.shared) oldM.dispose();
    }
  }

  // 按已探索状态隐藏植被实例。
  // InstancedMesh 是单次 draw call，没法像普通对象那样按格 .visible=false，
  // 所以改写实例矩阵：未探索格的实例缩放归零（等于不可见），已探索恢复原矩阵。
  // 只在状态真正变化时写回 GPU，避免每次移动都全量上传。
  _updateVegetationFog() {
    if (!this._veg || !this.explored) return;
    for (const grp of this._veg) {
      const { meshes, tileOf, base } = grp;
      const n = tileOf.length / 2;
      let dirty = false;
      let shownCount = 0;
      grp.hidden = grp.hidden || new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const x = tileOf[i * 2], y = tileOf[i * 2 + 1];
        const expl = this.showcaseMode || (this.explored[x] && this.explored[x][y]);
        const want = expl ? 0 : 1;
        if (!want) shownCount++;
        if (grp.hidden[i] === want) continue;
        grp.hidden[i] = want;
        dirty = true;
        for (let m = 0; m < meshes.length; m++) {
          const arr = meshes[m].instanceMatrix.array, src = base[m], o = i * 16;
          if (want) { for (let k = 0; k < 16; k++) arr[o + k] = 0; }   // 全零矩阵 = 退化不可见
          else { for (let k = 0; k < 16; k++) arr[o + k] = src[o + k]; }
        }
      }
      grp.shownCount = shownCount;
      const anyShown = shownCount > 0;
      for (let m = 0; m < meshes.length; m++) {
        const mm = meshes[m];
        mm.userData._fogHasVisible = anyShown;
        if (!anyShown) {
          mm.visible = false;
          mm.userData._fogCulled = true;
        } else if (mm.userData._fogCulled) {
          mm.visible = !(this._perfLowActive && mm.userData._lowPerfDecor);
          mm.userData._fogCulled = false;
        }
      }
      if (dirty) for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    }
  }

  // 将 explored/visible 状态绘制到迷雾画布（深邃暮蓝风暴云雾质感）
  _drawFogTexture() {
    const ctx = this._fogCtx, SS = this._fogSS;
    const W = MW * SS, H = MH * SS;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    // 1) 基底：未探索=深邃暮蓝云帷（alpha≥242 确保 e2e9 严格遮蔽且柔化海岸黑切边），已探索=柔和薄雾（保留鲜艳地貌）
    // ★ 水格一律不画雾，保持全透明。
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (this.type[x][y] === 'water') continue;   // 水格永远清澈
      ctx.fillStyle = this.explored[x][y] ? 'rgba(22,34,60,0.40)' : 'rgba(22,34,60,0.95)';
      ctx.fillRect(x * SS, y * SS, SS, SS);
    }
    // 2) 可见格：径向渐变擦出软边圆形视野（destination-out 减小已有 alpha）
    ctx.globalCompositeOperation = 'destination-out';
    const R = SS * 1.45;
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (!this.visible[x][y]) continue;
      const cx = (x + 0.5) * SS, cy = (y + 0.5) * SS;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.58, 'rgba(0,0,0,0.93)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    // 3) 重绘未探索格，并在其内部叠加连续柔和暮蓝云雾（零格块锯齿，且严格保持 alpha≥244）
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(22,34,60,0.96)';
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (this.type[x][y] === 'water') continue;
      if (!this.explored[x][y]) {
        ctx.fillRect(x * SS, y * SS, SS, SS);
      }
    }
    // 用 source-atop 只在已有非透明雾像素上绘制大型平滑柔和云团高光（绝不溢出到清澈水面！）
    ctx.globalCompositeOperation = 'source-atop';
    for (let cx = 2; cx < MW; cx += 4) {
      for (let cy = 2; cy < MH; cy += 4) {
        if (this.type[cx]?.[cy] === 'water' || this.explored[cx]?.[cy]) continue;
        const px = (cx + ((cx * 7 + cy * 13) % 5 - 2) * 0.35) * SS;
        const py = (cy + ((cx * 11 + cy * 3) % 5 - 2) * 0.35) * SS;
        const rad = SS * 3.4;
        const cg = ctx.createRadialGradient(px, py, 0, px, py, rad);
        cg.addColorStop(0, 'rgba(54,74,116,0.32)');
        cg.addColorStop(0.6, 'rgba(36,52,88,0.14)');
        cg.addColorStop(1, 'rgba(22,34,60,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
    // Wave 64：在 source-atop 内为已探索/未探索陆地迷雾前沿增添雕塑感月银云脊镶边（严守不改变任何像素 alpha -> waterMax=0, landMin>=245！）
    let frontierCnt = 0;
    for (let x = 0; x < MW; x++) {
      for (let y = 0; y < MH; y++) {
        if (this.type[x][y] === 'water' || this.explored[x][y]) continue;
        let nearExpl = false;
        let dirX = 0, dirY = 0;
        for (let dx = -1; dx <= 1; dx++) {
          for (let dy = -1; dy <= 1; dy++) {
            if (!dx && !dy) continue;
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < MW && ny < MH && this.type[nx][ny] !== 'water' && this.explored[nx][ny]) {
              nearExpl = true;
              dirX += dx; dirY += dy;
            }
          }
        }
        if (!nearExpl) continue;
        frontierCnt++;
        const len = Math.hypot(dirX, dirY) || 1;
        const fx = (x + 0.5 + (dirX / len) * 0.42) * SS;
        const fy = (y + 0.5 + (dirY / len) * 0.42) * SS;
        const fRad = SS * 1.18;
        const fg = ctx.createRadialGradient(fx, fy, SS * 0.08, fx, fy, fRad);
        fg.addColorStop(0, 'rgba(138, 168, 214, 0.34)');
        fg.addColorStop(0.55, 'rgba(78, 108, 158, 0.16)');
        fg.addColorStop(1, 'rgba(22, 34, 60, 0)');
        ctx.fillStyle = fg;
        ctx.fillRect(fx - fRad, fy - fRad, fRad * 2, fRad * 2);
      }
    }
    this._fogFrontierCount = frontierCnt;
    if (this._fogRimSync) this._fogRimSync.frontierTiles = frontierCnt;
    ctx.globalCompositeOperation = 'source-over';
    this._fogTex.needsUpdate = true;
  }

  // ---------- 通行与寻路 ----------
  blockingAt(x, y) {
    const o = this.objects.get(key(x, y));
    return o && (o.kind === 'monster' || o.kind === 'castle' || o.kind === 'enemyHero' || o.kind === 'enemyCastle');
  }
  // 野怪警戒圈：该格是否处于某野怪相邻 8 格内（踏入即遭拦截）
  guardAt(x, y) {
    for (const o of this.objects.values()) {
      if (o.kind !== 'monster') continue;
      if (Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) <= 1) return o;
    }
    return null;
  }
  passable(x, y) {
    if (!this.inBounds(x, y)) return false;
    const t = this.type[x][y];
    return t !== 'water' && t !== 'mountain' && !this.blockingAt(x, y);
  }
  tileCost(x, y) { return this.type[x][y] === 'forest' ? (this.forestCost || 2) : 1; }

  findPath(sx, sy, tx, ty, passFn = null) {
    if (sx === tx && sy === ty) return { steps: [], total: 0 };
    const canPass = passFn || ((x, y) => this.passable(x, y));
    const open = new MinHeap();
    const gScore = new Map([[key(sx, sy), 0]]);
    const came = new Map();
    open.push({ x: sx, y: sy }, 0);
    const H = (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty));
    let found = false;
    while (open.size) {
      const cur = open.pop();
      const ck = key(cur.x, cur.y);
      const cg = gScore.get(ck);
      if (cur.x === tx && cur.y === ty) { found = true; break; }
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = cur.x + dx, ny = cur.y + dy;
        if (!canPass(nx, ny)) continue;
        const diag = dx !== 0 && dy !== 0;
        // 禁止穿墙角（两侧都必须可通行，不能贴障碍角斜滑）
        if (diag && (!canPass(cur.x + dx, cur.y) || !canPass(cur.x, cur.y + dy))) continue;
        const cost = cg + (diag ? 1.5 : 1) * this.tileCost(nx, ny);
        const nk = key(nx, ny);
        if (cost < (gScore.get(nk) ?? Infinity)) {
          gScore.set(nk, cost);
          came.set(nk, { x: cur.x, y: cur.y, cost: cost - cg });
          open.push({ x: nx, y: ny }, cost + H(nx, ny));
        }
      }
    }
    if (!found) return null;
    // 回溯
    const steps = [];
    let ck = key(tx, ty), cx = tx, cy = ty;
    while (came.has(ck)) {
      const p = came.get(ck);
      steps.unshift({ x: cx, y: cy, cost: p.cost });
      cx = p.x; cy = p.y; ck = key(cx, cy);
    }
    return { steps, total: gScore.get(key(tx, ty)) };
  }

  bestAdjacentTile(obj) {
    let best = null, bestPath = null;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = obj.x + dx, ny = obj.y + dy;
      if (!this.passable(nx, ny)) continue;
      if (nx === this.hero.x && ny === this.hero.y) return { x: nx, y: ny, path: { steps: [], total: 0 } };
      const p = this.findPath(this.hero.x, this.hero.y, nx, ny);
      if (p && (!bestPath || p.total < bestPath.total)) { best = { x: nx, y: ny }; bestPath = p; }
    }
    return best ? { ...best, path: bestPath } : null;
  }

  adjacentTo(obj) {
    return Math.max(Math.abs(obj.x - this.hero.x), Math.abs(obj.y - this.hero.y)) <= 1;
  }

  // ---------- 点击交互 ----------
  clickTile(x, y) {
    if (!this.built || this.moving || this.enemyTurn) return;
    const en = getLang() === 'en';
    const obj = this.objects.get(key(x, y));
    if (obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')) {
      this.spawnClickRipple(x, y, 'combat');
      if (this.adjacentTo(obj)) { this.clearUndo(); this.events?.onEncounter?.(obj); return; }
      const t = this.bestAdjacentTile(obj);
      if (!t) { this.events?.toast?.(en ? 'Cannot reach target' : '无法接近目标', 'warn'); return; }
      this.pending = obj;
      this.walk(t.path);
      return;
    }
    if (obj && obj.kind === 'castle') {
      this.spawnClickRipple(x, y, 'interact');
      if (this.adjacentTo(obj)) { this.events?.onCastle?.(obj); return; }
      const t = this.bestAdjacentTile(obj);
      if (!t) { this.events?.toast?.(en ? 'Cannot reach castle' : '无法接近城堡', 'warn'); return; }
      this.pending = obj;
      this.walk(t.path);
      return;
    }
    if (obj && obj.kind === 'landmark' && x === this.hero.x && y === this.hero.y) {
      this.spawnClickRipple(x, y, 'interact');
      this.events?.onLandmark?.(obj);
      return;
    }
    // 点击另一位我方英雄：若相邻立即打开双英雄交接面板，否则先靠近
    const otherHeroIdx = this.playerHeroes.findIndex((ph, idx) => idx !== this.activeHeroIdx && ph.x === x && ph.y === y);
    if (otherHeroIdx >= 0) {
      this.spawnClickRipple(x, y, 'interact');
      const other = this.playerHeroes[otherHeroIdx];
      if (Math.max(Math.abs(this.hero.x - other.x), Math.abs(this.hero.y - other.y)) <= 1) {
        this.events?.onHeroMeet?.(otherHeroIdx);
        return;
      }
      const t = this.bestAdjacentTile(other);
      if (t) {
        this.pending = { kind: 'friendlyHero', heroIdx: otherHeroIdx };
        this.walk(t.path);
        return;
      }
    }
    if (!this.passable(x, y)) { this.events?.toast?.(en ? 'Impassable terrain' : '此处无法通行', 'warn'); return; }
    const p = this.findPath(this.hero.x, this.hero.y, x, y);
    if (p) {
      this.spawnClickRipple(x, y, obj ? 'interact' : 'walk');
      this.walk(p);
    }
  }

  walk(path) {
    if (!this.built) return;
    const en = getLang() === 'en';
    if (!path || !path.steps.length) { if (this.hero) this.hero.queuedGoal = null; this.arrive(); return; }
    // 按剩余移动力截断，并记录跨日远征预设路线供次日按 G 键一键续行（经典 H3 体验！）
    const steps = [];
    let rest = this.hero.movePoints;
    for (const st of path.steps) {
      if (st.cost > rest + 0.001) break;
      rest -= st.cost;
      steps.push(st);
    }
    if (path.steps.length > steps.length) {
      const last = path.steps[path.steps.length - 1];
      this.hero.queuedGoal = {
        x: last.x, y: last.y,
        targetX: (this.pending && this.pending.x !== undefined) ? this.pending.x : last.x,
        targetY: (this.pending && this.pending.y !== undefined) ? this.pending.y : last.y,
      };
    } else {
      this.hero.queuedGoal = null;
    }
    if (!steps.length) {
      this.events?.toast?.(en ? 'Not enough movement — end turn (press G tomorrow to continue)' : '移动力不足，请结束回合（明日按 G 可继续此路线）', 'warn');
      this.pending = null;
      this.events?.onArrive?.();
      return;
    }
    // 移动开始前记录完整撤销快照（位置 + 移动力 + 迷雾位图），路上 collectAt 触发的
    // 每一项世界变更再记入 pending，供 undoMove 逆序回滚（否则撤销只退人不退资源＝无限刷）
    this._undoState = {
      x: this.hero.x, y: this.hero.y, movePoints: this.hero.movePoints,
      explored: this._snapshotExplored(),
      pending: [],
    };
    this.moving = true;
    this.hidePath();
    this._activeWalkSteps = steps.slice();
    this.hoverRing.visible = false;
    playRigAnim(this.heroMesh, 'walk', { fade: 0.08, loop: true, timeScale: 1.15 });
    const epoch = this._disposeEpoch || 0;
    const _walkFrom = _WALK_FROM;
    const _walkTo = _WALK_TO;
    let i = 0;
    const step = () => {
      if ((this._disposeEpoch || 0) !== epoch || !this.built || !this.heroMesh?.userData) return;
      if (i >= steps.length) {
        this.moving = false;
        this._activeWalkSteps = null;
        playRigAnim(this.heroMesh, 'idle', { fade: 0.14, loop: true });
        this.arrive();
        return;
      }
      const st = steps[i];
      _walkFrom.copy(this.heroMesh.position);
      _walkFrom.y = this.getTileGroundY(this.hero.x, this.hero.y);
      const w = this.tileWorld(st.x, st.y);
      const endGy = this.getTileGroundY(st.x, st.y);
      _walkTo.set(w.x, endGy, w.z);
      this.heroMesh.lookAt(w.x, _walkFrom.y, w.z);
      Tweens.add({
        dur: 0.2 * (st.cost > 1.4 ? 1.35 : 1), ease: easeLinear,
        onUpdate: k => {
          if ((this._disposeEpoch || 0) !== epoch || !this.built || !this.heroMesh?.userData) return;
          if (!Number.isFinite(k)) k = 1;
          k = clamp(k, 0, 1);
          this.heroMesh.position.lerpVectors(_walkFrom, _walkTo, k);
          const hop = Math.abs(Math.sin(k * Math.PI)) * (this.heroMesh.userData.hasSkeleton ? 0.07 : 0.18);
          const groundY = this.getGroundHeightAt(this.heroMesh.position.x, this.heroMesh.position.z);
          this.heroMesh.position.y = groundY + hop;
          this._syncHeroGroundContact(this.heroMesh, groundY, hop, this._lastGroundOnBridge);
          // 无骨骼单 mesh 模型回退：整体前后倾斜模拟马蹄节奏；有 GPU 骨骼时由骨骼动画驱动
          if (this.heroMesh.userData.fromGltf && !this.heroMesh.userData.hasSkeleton) {
            const t = tiltNode(this.heroMesh);                        // 写子节点，勿写被 lookAt 控制的本体
            t.rotation.x = Math.sin(k * Math.PI * 4) * 0.08;          // 前后颠簸
            t.rotation.z = Math.sin(k * Math.PI * 2) * 0.04;          // 左右轻晃
          }
          // 原语模型：马腿摆动
          const legs = this.heroMesh.userData.anim && this.heroMesh.userData.anim.legs;
          if (legs) for (let li = 0; li < legs.length; li++) legs[li].rotation.x = Math.sin(k * Math.PI * 2) * 0.5 * (li % 2 ? 1 : -1);
        },
        onDone: () => {
          if ((this._disposeEpoch || 0) !== epoch || !this.built || !this.heroMesh?.userData) return;
          const legs = this.heroMesh.userData.anim && this.heroMesh.userData.anim.legs;
          if (legs) for (const leg of legs) leg.rotation.x = 0;
          if (this.heroMesh.userData.fromGltf && !this.heroMesh.userData.hasSkeleton) {
            const t = tiltNode(this.heroMesh);
            t.rotation.x = 0;
            t.rotation.z = 0;
          }
          this.hero.x = st.x; this.hero.y = st.y;
          const landY = this.getTileGroundY(st.x, st.y);
          this.heroMesh.position.set(w.x, landY, w.z);
          this._syncHeroGroundContact(this.heroMesh, landY, 0, this._lastGroundOnBridge);
          if (this._activeWalkSteps) this._activeWalkSteps = steps.slice(i + 1);
          this.hero.movePoints = Math.max(0, this.hero.movePoints - st.cost);
          this.updateFog();
          sfx('move');
          if (this.dustPool) { this.spawnDust(this.heroMesh.position); this.spawnDust(this.heroMesh.position); }
          this.spawnStepRing(st.x, st.y);
          this.spawnStepDust(st.x, st.y);
          // 野怪警戒圈拦截：踏入相邻格立即遭遇战，打赢后再拾取（见 onBattleEnd）
          const guard = this.guardAt(st.x, st.y);
          if (guard) {
            this.moving = false;
            this._activeWalkSteps = null;
            playRigAnim(this.heroMesh, 'idle', { fade: 0.10, loop: true });
            this.pending = null;
            if (this.hero) this.hero.queuedGoal = null;
            this.clearUndo(); // 战斗会改变世界状态，被拦截后不允许撤销
            this.hidePath();
            const gType = guard.data?.stacks?.[0]?.type;
            const gName = getLang() === 'en'
              ? (gType ? unitName(gType) : localizeWorldName(guard.data?.name, 'Monsters'))
              : (guard.data?.name || UNITS[gType]?.name || '野怪');
            this.events?.toast?.(getLang() === 'en' ? `${gName} ambushed your march!` : `${gName} 拦截了你的去路！`, 'warn');
            this.events?.onEncounter?.(guard);
            return;
          }
          this.collectAt(st.x, st.y);
          this.events?.onArrive?.();
          i++; step();
        },
      });
    };
    step();
  }

  collectAt(x, y) {
    const obj = this.objects.get(key(x, y));
    if (!obj) return;
    const undo = this._undoState;
    if (obj.kind === 'pickup') {
      if (undo) undo.pending.push({ kind: 'pickup', x: obj.x, y: obj.y, data: obj.data });
      const spCol = obj.data?.res === 'wood' ? 0x4ade80 : obj.data?.res === 'ore' ? 0x38bdf8 : 0xfde047;
      this.spawnPickupSparkle(x, y, spCol);
      this.spawnTileSparkle(x, y, spCol);
      this.spawnCaptureRing(x, y, spCol);
      this.removeObject(obj);
      this.events?.onPickup?.(obj);
    }
    else if (obj.kind === 'mine' && !obj.data.owned) {
      const prevOwner = obj.data.owner || null;
      this.setMineOwner(obj, 'player');
      this.spawnPickupSparkle(x, y, 0x60a5fa);
      this.spawnTileSparkle(x, y, 0x60a5fa);
      this.spawnCaptureRing(x, y, 0x38bdf8);
      if (undo) undo.pending.push({ kind: 'mine', x: obj.x, y: obj.y, data: obj.data, obj, prevOwner });
      this.events?.onMine?.(obj);
    }
    else if (obj.kind === 'artifact') {
      if (undo) undo.pending.push({ kind: 'artifact', x: obj.x, y: obj.y, data: obj.data });
      const aDef = ARTIFACTS_FULL[obj.data?.art] || ARTIFACTS[obj.data?.art];
      const aCol = aDef?.color || 0xc084fc;
      this.spawnPickupSparkle(x, y, aCol);
      this.spawnTileSparkle(x, y, aCol);
      this.spawnCaptureRing(x, y, aCol);
      this.removeObject(obj);
      this.events?.onArtifact?.(obj);
    }
    else if (obj.kind === 'landmark') {
      // 奇观地标访问不可撤销（会改属性/迷雾/圣杯），先清撤销再交由 main.js 结算
      this.clearUndo();
      this.events?.onLandmark?.(obj);
    }
  }

  arrive() {
    const p = this.pending;
    this.pending = null;
    if (p && (p.kind === 'monster' || p.kind === 'enemyHero' || p.kind === 'enemyCastle') &&
        this.objects.has(key(p.x, p.y)) && this.adjacentTo(p)) {
      this.clearUndo(); // 进入战斗后不允许撤销
      this.events?.onEncounter?.(p);
      return;
    }
    if (p && p.kind === 'castle' && this.adjacentTo(p)) {
      this.events?.onCastle?.(p);
      return;
    }
    if (p && p.kind === 'friendlyHero') {
      const other = this.playerHeroes[p.heroIdx];
      if (other && Math.max(Math.abs(this.hero.x - other.x), Math.abs(this.hero.y - other.y)) <= 1) {
        this.events?.onHeroMeet?.(p.heroIdx);
        return;
      }
    }
    this.events?.onArrive?.();
  }

  /** 经典 H3 G 键：继续沿当前英雄昨日截断的跨日远征路线前进 */
  continueQueuedRoute() {
    if (!this.built || this.moving || this.enemyTurn || !this.hero || !this.hero.queuedGoal) return false;
    const q = this.hero.queuedGoal;
    if (this.hero.x === q.x && this.hero.y === q.y) {
      this.hero.queuedGoal = null;
      return false;
    }
    if ((this.hero.movePoints || 0) < 1) {
      this.events?.toast?.(
        getLang() === 'en' ? 'Out of movement today — end turn then press G to continue' : '今日移动力不足，请按空格结束回合后再按 G 继续行军',
        'warn'
      );
      return false;
    }
    this.pingTile?.(q.targetX ?? q.x, q.targetY ?? q.y, 0x4ade80);
    this.clickTile(q.targetX ?? q.x, q.targetY ?? q.y);
    return true;
  }

  // ---------- 撤销 ----------
  // 清除撤销快照（战斗 / 结束回合等不可逆事件后调用）
  clearUndo() { this._undoState = null; }

  // 迷雾 explored 位图快照 / 还原（撤销后不能白送已探索区域）
  _snapshotExplored() {
    if (!this.explored) return null;
    const snap = new Uint8Array(MW * MH);
    for (let x = 0; x < MW; x++) {
      const col = this.explored[x];
      if (!col) continue;
      for (let y = 0; y < MH; y++) if (col[y]) snap[x * MH + y] = 1;
    }
    return snap;
  }
  _restoreExplored(snap) {
    if (!snap || !this.explored) return;
    for (let x = 0; x < MW; x++) {
      const col = this.explored[x];
      if (!col) continue;
      for (let y = 0; y < MH; y++) col[y] = snap[x * MH + y] === 1;
    }
  }
  // 摘掉矿场占领旗（按 userData.mineFlag 标记查找，mesh 被 refreshObjectMeshes 换过也不会误删）
  _removeMineFlag(obj) {
    const m = obj && obj.mesh;
    if (!m || typeof m.remove !== 'function' || !Array.isArray(m.children)) return;
    for (let ci = m.children.length - 1; ci >= 0; ci--) {
      const c = m.children[ci];
      if (c && c.userData && c.userData.mineFlag) {
        m.remove(c);
        disposeObject3D(c);
      }
    }
    if (m.userData) {
      m.userData.flag = null;
      m.userData.flagFinial = null;
      m.userData.flagOwner = null;
      if (m.userData.mineShimmerRing) m.userData.mineShimmerRing.visible = true;
    }
  }

  // 撤销上一次移动：回到移动前位置、恢复移动力，并逆序回滚路上拿到的一切（仅一次）
  undoMove() {
    if (!this._undoState || this.moving) return false;
    const snap = this._undoState;
    this._undoState = null; // 先清空：回滚过程中的 addObject 不应再记账，且只能撤销一次
    // 1) 逆序回滚 collectAt 造成的世界变更
    const pending = snap.pending || [];
    for (let i = pending.length - 1; i >= 0; i--) {
      const rec = pending[i];
      // 1a) 场景回滚（重建网格 / 摘旗）——独立 try：这里失败只是画面残留
      try {
        if (rec.kind === 'pickup' || rec.kind === 'artifact') {
          // 重新放回被删除的资源堆 / 宝物（复用原 data 对象，数量与种类不变）
          if (!this.objects.has(key(rec.x, rec.y))) this.addObject(rec.kind, rec.x, rec.y, rec.data);
        } else if (rec.kind === 'mine') {
          this.setMineOwner(rec.obj || this.objects.get(key(rec.x, rec.y)), rec.prevOwner ?? null);
        }
      } catch (e) {
        console.warn('[undoMove] 场景回滚失败（继续回滚数值）', rec, e);
      }
      // 1b) 数值回滚（资源数量 / 矿场计数 / 宝物属性加成）——必须独立 try，
      //     否则上面任何一处抛错都会吞掉这一步，退了人却没退资源＝刷资源漏洞复活
      try {
        this.events?.onUndoPickup?.(rec.kind, rec.data);
      } catch (e) {
        console.warn('[undoMove] 数值回滚失败', rec, e);
      }
    }
    // 2) 回滚英雄位置与移动力
    this.hero.x = snap.x;
    this.hero.y = snap.y;
    this.hero.movePoints = snap.movePoints;
    const w = this.tileWorld(this.hero.x, this.hero.y);
    const undoGy = this.getTileGroundY(this.hero.x, this.hero.y);
    this.heroMesh.position.set(w.x, undoGy, w.z);
    this._syncHeroGroundContact(this.heroMesh, undoGy, 0, this._lastGroundOnBridge);
    // 3) 回滚迷雾（explored 只增不减，不还原就等于白送视野）
    this._restoreExplored(snap.explored);
    this.updateFog();
    this.hidePath();
    return true;
  }

  // ---------- 悬停 ----------
  hoverTile(x, y) {
    this.hidePath();
    this.lastHoverPath = null;
    if (!this.inBounds(x, y) || this.type[x][y] === 'water' || this.type[x][y] === 'mountain') {
      this.hoverRing.visible = false;
      return null;
    }
    // 战争迷雾也要挡逻辑：未探索格不暴露格上对象（否则光标形状/环色能摸出黑雾下的怪物与宝物）
    if (this.explored && this.explored[x] && !this.explored[x][y]) {
      this.hoverRing.visible = false;
      return null;
    }
    const w = this.tileWorld(x, y);
    const hoverGy = this.getTileGroundY(x, y);
    this.hoverRing.position.set(w.x, hoverGy + 0.12, w.z);
    this.hoverRing.visible = true;
    const obj = this.objects.get(key(x, y));
    // 敌方英雄仅在当前视野内才暴露（与 updateFog 的可见性规则一致）
    const hidden = obj && obj.kind === 'enemyHero' && !(this.visible && this.visible[x] && this.visible[x][y]);
    if (hidden) {
      this.hoverRing.material.color.set(0xffe9b0);
      return null;
    }
    this.hoverRing.material.color.set(
      !obj ? 0x6ee7b7
        : (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle') ? 0xff5a4a
        : (obj.kind === 'artifact' || obj.kind === 'pickup' || obj.data?.landmark === 'dragon_utopia' || obj.data?.landmark === 'grail_site') ? 0xffd76b
        : 0x38bdf8
    );
    // 经典 HOMM3 3D 方向箭头路径预览 + 野怪 3×3 警戒圈伏击检测（第1天翠绿 / 第2天琥珀 / 第3天+珊瑚 / 伏击警戒绯红）
    let ambushGuard = null;
    if (!this.moving && !(x === this.hero.x && y === this.hero.y)) {
      let p = null;
      if (obj && (obj.kind === 'monster' || obj.kind === 'castle' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')) {
        const adj = this.bestAdjacentTile(obj);
        if (adj) p = adj.path;
      } else if (this.passable(x, y)) {
        p = this.findPath(this.hero.x, this.hero.y, x, y);
      }
      if (p && p.steps.length) {
        const rem = Math.max(0, this.hero.movePoints);
        const dayMax = Math.max(1, this.hero.moveMax);
        const isMonsterKnown = g => g && (!this.explored || (this.explored[g.x] && this.explored[g.x][g.y]));
        // 扫描全路径，找出首个会触发拦路伏击的野怪（排除直接点击攻击目标野怪本身时的贴身格）
        const ambushSteps = new Set();
        for (let si = 0; si < p.steps.length; si++) {
          const st = p.steps[si];
          const g = this.guardAt(st.x, st.y);
          if (g && isMonsterKnown(g) && !(obj && obj.kind === 'monster' && g === obj)) {
            if (!ambushGuard) ambushGuard = g;
            if (g === ambushGuard) ambushSteps.add(si);
          }
        }
        const shown = p.steps.slice(0, this.pathDots.length);
        let acc = 0;
        for (let i = 0; i < shown.length; i++) {
          const st = shown[i];
          acc += st.cost;
          const dot = this.pathDots[i];
          const sw = this.tileWorld(st.x, st.y);
          const baseY = this.getTileGroundY(st.x, st.y) + 0.26;
          dot.position.set(sw.x, baseY, sw.z);
          // 按行进方向朝向下一个路径格（末格指向交互目标或延续末段航向）
          if (i + 1 < p.steps.length) {
            const nxt = p.steps[i + 1];
            const nw = this.tileWorld(nxt.x, nxt.y);
            dot.lookAt(nw.x, this.getTileGroundY(nxt.x, nxt.y) + 0.26, nw.z);
          } else if (obj && (x !== st.x || y !== st.y)) {
            dot.lookAt(w.x, hoverGy + 0.26, w.z);
          } else {
            const prev = i > 0 ? shown[i - 1] : { x: this.hero.x, y: this.hero.y };
            const pw = this.tileWorld(prev.x, prev.y);
            dot.lookAt(sw.x + (sw.x - pw.x), baseY, sw.z + (sw.z - pw.z));
          }
          const isAmbush = ambushSteps.has(i);
          const tier = isAmbush
            ? 'ambush'
            : (acc <= rem + 0.001 ? 'day1' : (acc <= rem + dayMax + 0.001 ? 'day2' : 'day3'));
          const hoverIntName = (obj && (obj.kind === 'castle' || obj.kind === 'mine' || obj.kind === 'landmark' || obj.kind === 'pickup' || obj.kind === 'artifact'))
            ? 'interact' : 'walk';
          this._stylePathDot(dot, tier, hoverIntName, isAmbush ? 1.26 : (i === shown.length - 1 ? 1.15 : 1.0));
          dot.userData.baseY = baseY;
          dot.userData.stepIdx = i;
          dot.visible = true;
        }
        this._syncPathCollars();
        const totalCost = p.total;
        const days = totalCost <= rem + 0.001 ? 1 : 1 + Math.ceil((totalCost - rem) / dayMax);
        const agType = ambushGuard?.data?.stacks?.[0]?.type;
        const guardName = ambushGuard
          ? (getLang() === 'en'
            ? (agType ? unitName(agType) : localizeWorldName(ambushGuard.data?.name, 'Guard'))
            : (ambushGuard.data?.name || UNITS[agType]?.name || '野怪守军'))
          : null;
        this.lastHoverPath = { cost: +totalCost.toFixed(1), days, ambush: guardName };
        // Wave 12：同步目的地战旗信标（绿走 / 金拾与奇观 / 红迎战或伏击）及小地图金墨行军虚线
        const intentHex = (ambushGuard || (obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')))
          ? 0xef4444
          : (obj && (obj.kind === 'castle' || obj.kind === 'mine' || obj.kind === 'landmark' || obj.kind === 'pickup' || obj.kind === 'artifact'))
            ? 0xfde047
            : 0x4ade80;
        this._previewPathSteps = p.steps;
        this._previewPathIntent = intentHex;
        const pinTile = p.steps[p.steps.length - 1];
        this._positionDestPin(pinTile.x, pinTile.y, intentHex);
      }
    }
    // 悬停野怪时直接显示该野怪 3×3 警戒边界；悬停其余地块且路径触发野怪伏击时，高亮伏击野怪 3×3 警戒边界
    const zoneMonster = (obj && obj.kind === 'monster') ? obj : ambushGuard;
    if (zoneMonster && this._guardZoneMesh) {
      const mw = this.tileWorld(zoneMonster.x, zoneMonster.y);
      this._guardZoneMesh.position.set(mw.x, mw.y + 0.14, mw.z);
      this._guardZoneMesh.visible = true;
    }
    // 贴地 3D 悬停战术格框与语义配色（1日翠绿 / 多日琥珀 / 野怪或伏击绯红 / 城堡矿场奇观拾取鎏金；同步 Okabe-Ito cb-mode）
    const reticleHex = (ambushGuard || (obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')))
      ? 0xef4444
      : (obj && (obj.kind === 'castle' || obj.kind === 'mine' || obj.kind === 'landmark' || obj.kind === 'pickup' || obj.kind === 'artifact'))
        ? 0xfde047
        : (this.lastHoverPath && this.lastHoverPath.days > 1)
          ? 0xfbbf24
          : 0x4ade80;
    const dispReticleHex = mapWorldFxColor(reticleHex, isWorldCbMode());
    this._lastHoverRawHex = reticleHex;
    this.hoverRing.material.color.setHex(dispReticleHex);
    if (this._hoverTileRing) {
      const wasRingHidden = !this._hoverTileRing.visible;
      this._hoverTileRing.position.set(w.x, w.y + 0.13, w.z);
      if (this.vh && this.vh[x] && this.vh[x + 1]) {
        const hx0 = (this.vh[x][y] + this.vh[x][y + 1]) * 0.5;
        const hx1 = (this.vh[x + 1][y] + this.vh[x + 1][y + 1]) * 0.5;
        const hz0 = (this.vh[x][y] + this.vh[x + 1][y]) * 0.5;
        const hz1 = (this.vh[x][y + 1] + this.vh[x + 1][y + 1]) * 0.5;
        _TMP_VEC.set(-(hx1 - hx0) / TILE, 1, -(hz1 - hz0) / TILE).normalize();
        this._hoverTileRing.quaternion.setFromUnitVectors(_UP_AXIS, _TMP_VEC);
      } else {
        this._hoverTileRing.quaternion.identity();
      }
      if (wasRingHidden) {
        this._hoverTileRing.material.uniforms.uColor.value.setHex(dispReticleHex);
      }
      this._hoverTileRing.visible = true;
    }
    this.setHoverTile(x, y, reticleHex);
    this._setHoveredObj(obj);
    return obj;
  }

  /** 在大地图指定已探索地块闪烁 3D 战略定位信标光环（复用预热共享 _pingRingGeo 零 GPU 几何体增量，严守迷雾门控与 cb-mode） */
  pingTile(tx, ty, color = 0xffd76b) {
    if (!this.built || !this.scene || !this.inBounds(tx, ty)) return false;
    const isOwnHero = (this.hero && this.hero.x === tx && this.hero.y === ty)
      || !!this.playerHeroes?.some(h => h && h.x === tx && h.y === ty);
    if (!this.showcaseMode && !isOwnHero && this.explored && !(this.explored[tx]?.[ty])) return false;
    const cb = isWorldCbMode();
    const dispCol = mapWorldFxColor(color, cb);
    if (!this._pingRing) {
      if (!this._pingRingGeo) this._prewarmSharedEffectGeos();
      const mat = new THREE.MeshBasicMaterial({
        color: dispCol, transparent: true, opacity: 0.9, side: THREE.DoubleSide,
        depthWrite: false, depthTest: true,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      });
      this._pingRing = new THREE.Mesh(this._pingRingGeo, mat);
      this._pingRing.renderOrder = 16;
      this._pingRing.visible = false;
      this.scene.add(this._pingRing);
    }
    const w = this.tileWorld(tx, ty);
    const gy = this.getTileGroundY(tx, ty);
    this._pingRing.position.set(w.x, gy + 0.14, w.z);
    this._pingRing.material.color.setHex(dispCol);
    this._pingRing.visible = true;
    this._pingLife = 1.9;
    this._pingMax = 1.9;
    return true;
  }

  /**
   * 紧随镜头焦点的纹素对齐量化阴影视锥（±22 世界单位，零每帧分配，杜绝平移闪烁并大幅缩减 Shadow Pass 负载）。
   */
  _updateShadowFrustum(camera) {
    if (!this.sun || !this._sunRelPos) return;
    let fx = 0, fz = 0;
    if (camera && camera.position) {
      if (typeof camera.getWorldDirection === 'function') {
        camera.getWorldDirection(_SHADOW_FWD);
        if (
          camera.position.x === this._lastShCamX &&
          camera.position.y === this._lastShCamY &&
          camera.position.z === this._lastShCamZ &&
          _SHADOW_FWD.x === this._lastShFwdX &&
          _SHADOW_FWD.y === this._lastShFwdY &&
          _SHADOW_FWD.z === this._lastShFwdZ &&
          Number.isFinite(this._shadowSnapX)
        ) {
          return;
        }
        this._lastShCamX = camera.position.x;
        this._lastShCamY = camera.position.y;
        this._lastShCamZ = camera.position.z;
        this._lastShFwdX = _SHADOW_FWD.x;
        this._lastShFwdY = _SHADOW_FWD.y;
        this._lastShFwdZ = _SHADOW_FWD.z;
        if (_SHADOW_FWD.y < -0.05) {
          const t = clamp(-camera.position.y / _SHADOW_FWD.y, 4, 72);
          fx = camera.position.x + _SHADOW_FWD.x * t;
          fz = camera.position.z + _SHADOW_FWD.z * t;
        } else {
          fx = camera.position.x;
          fz = camera.position.z;
        }
      } else {
        fx = camera.position.x;
        fz = camera.position.z;
      }
    } else if (this.heroMesh) {
      fx = this.heroMesh.position.x;
      fz = this.heroMesh.position.z;
    }
    const maxW = MW * TILE * 0.55;
    const maxH = MH * TILE * 0.55;
    fx = clamp(fx, -maxW, maxW);
    fz = clamp(fz, -maxH, maxH);
    this._camFocusX = fx;
    this._camFocusZ = fz;

    // 沿光源右/上正交基将阴影中心对齐到阴影纹素网格，彻底杜绝移动时的锯齿抖动
    const sc = this.sun.shadow.camera;
    const mapSize = this.sun.shadow.mapSize?.width || 1024;
    const texelWorld = (sc.right - sc.left) / Math.max(256, mapSize);
    _SHADOW_LDIR.copy(this._sunRelPos).normalize();
    _SHADOW_RIGHT.crossVectors(_UP_AXIS, _SHADOW_LDIR).normalize();
    _SHADOW_UP.crossVectors(_SHADOW_LDIR, _SHADOW_RIGHT).normalize();
    const projR = Math.round((fx * _SHADOW_RIGHT.x + fz * _SHADOW_RIGHT.z) / texelWorld) * texelWorld;
    const projU = Math.round((fx * _SHADOW_UP.x + fz * _SHADOW_UP.z) / texelWorld) * texelWorld;
    const projL = fx * _SHADOW_LDIR.x + fz * _SHADOW_LDIR.z;
    const sx = _SHADOW_RIGHT.x * projR + _SHADOW_UP.x * projU + _SHADOW_LDIR.x * projL;
    const sy = _SHADOW_RIGHT.y * projR + _SHADOW_UP.y * projU + _SHADOW_LDIR.y * projL;
    const sz = _SHADOW_RIGHT.z * projR + _SHADOW_UP.z * projU + _SHADOW_LDIR.z * projL;
    if (sx !== this._shadowSnapX || sz !== this._shadowSnapZ) {
      this._shadowSnapX = sx;
      this._shadowSnapZ = sz;
      this.sun.target.position.set(sx, sy, sz);
      this.sun.target.updateMatrixWorld();
      this.sun.position.set(sx + this._sunRelPos.x, sy + this._sunRelPos.y, sz + this._sunRelPos.z);
    }
  }

  /**
   * Wave 3 `perf-low` 低配加速通道：优雅隐藏纯装饰性微观环境动效（蝴蝶、远景悬浮尘粒/萤火/林叶/雪雾、海岸焦散微闪、流云地影与远海薄雾），
   * 同时 100% 保留城堡、地标、英雄、野怪、地形、迷雾、路径与交互特效；退出 `perf-low` 时无缝恢复原有迷雾可见状态（GPU +0/+0）。
   */
  _applyPerfLowState(isLow) {
    this._perfLowActive = !!isLow;
    const hideDecor = (m) => {
      if (!m) return;
      m.userData = m.userData || {};
      m.userData._lowPerfDecor = true;
      if (isLow) {
        if (m.userData._preLowVis === undefined) m.userData._preLowVis = m.visible;
        m.visible = false;
      } else {
        const restoreVis = m.userData._fogCulled ? false : (m.userData._preLowVis !== undefined ? m.userData._preLowVis : true);
        m.visible = restoreVis;
        delete m.userData._preLowVis;
      }
    };
    hideDecor(this._butterflyInst);
    hideDecor(this.weatherPoints);
    hideDecor(this.fireflies);
    hideDecor(this._smokePoints);
    hideDecor(this._mountainMistPoints);
    hideDecor(this._alpineSnowPoints);
    hideDecor(this._volcanicVentPoints);
    hideDecor(this._woodlandLeafPoints);
    hideDecor(this._coveCausticInst);
    hideDecor(this._coveGlintMesh);
    hideDecor(this._waterReflMesh);
    hideDecor(this._snowGlintMesh);
    hideDecor(this._forestFireflyMesh);
    hideDecor(this._biomeMotesMesh);
    hideDecor(this._bridgeSprayMesh);
    hideDecor(this._bridgeCurrentMesh);
    hideDecor(this._sacredShaftInst);
    if (this._seaStackInst) {
      hideDecor(this._seaStackInst.mistInst);
      hideDecor(this._seaStackInst.sprayInst);
    }
    if (this._cloudShadows) {
      for (let i = 0; i < this._cloudShadows.length; i++) {
        const cs = this._cloudShadows[i];
        if (cs?.mesh && isLow) cs.mesh.visible = false;
      }
    }
    if (isLow && this._windSwayMeshes) {
      for (let i = 0; i < this._windSwayMeshes.length; i++) {
        const ws = this._windSwayMeshes[i];
        if (ws?.mesh) { ws.mesh.position.x = 0; ws.mesh.position.z = 0; }
      }
    }
    if (!isLow) {
      this._lowSlowAccDt = 0;
      if (this._seaStackInst) this._seaStackInst._initDone = false;
      if (this._coveCausticInst) this._coveCausticInst._initDone = false;
      for (const pts of [this.fireflies, this._smokePoints, this._mountainMistPoints, this._alpineSnowPoints, this._volcanicVentPoints, this._woodlandLeafPoints]) {
        if (pts) pts._initDone = false;
      }
    }
  }

  // ---------- 帧更新 ----------
  update(dt, camera = null) {
    if (!this.built) return;
    // 首帧 GPU 几何预热完成后立即卸载临时 _prewarmGroup（保留全部共享 BufferGeometry 零重传，直接释放 89 个空壳 Mesh）
    if (this._prewarmDone && this._prewarmGroup) {
      this.scene.remove(this._prewarmGroup);
      if (this._prewarmDummyMat) { this._prewarmDummyMat.dispose(); this._prewarmDummyMat = null; }
      this._prewarmGroup = null;
    }
    // Wave 72：后台休眠恢复/异常帧间隔 dt 安全净化与 100ms 尖峰钳位（杜绝 NaN、云鸟船只出界与英雄步进脱同步）
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    else if (dt > 0.1) dt = 0.1;
    if (!Number.isFinite(this.time)) this.time = 0;
    if (!Number.isFinite(this.dayTime)) this.dayTime = DAY_LEN * 0.5;
    const isLowPerf = typeof document !== 'undefined' && !!document.body?.classList?.contains('perf-low');
    if (isLowPerf !== !!this._perfLowActive) this._applyPerfLowState(isLowPerf);
    this._updTick = ((this._updTick || 0) + 1) | 0;
    const runHalfRate = (this._updTick & 1) === 0;
    let runLowSlow = true;
    let slowDt = dt;
    if (isLowPerf) {
      this._lowSlowAccDt = (this._lowSlowAccDt || 0) + dt;
      runLowSlow = (this._updTick % 3) === 0;
      if (runLowSlow) {
        slowDt = this._lowSlowAccDt;
        this._lowSlowAccDt = 0;
      }
    }
    const gRef = (typeof window !== 'undefined' && window.__game) || null;
    const curBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome || 'emerald';
    const isAshenScenario = curBiome === 'ashen';
    this.time += dt;
    const shaderTime = safeShaderTime(this.time);
    this._shaderTime = shaderTime;
    if (!this.dayLocked) this.dayTime += dt;
    const phDay = (((this.dayTime || 0) / DAY_LEN) % 1 + 1) % 1;
    const duskSimple = (phDay < 0.22 || phDay > 0.80) ? 1 : (phDay < 0.30 ? (0.30 - phDay) / 0.08 : (phDay > 0.72 ? (phDay - 0.72) / 0.08 : 0));
    this.updateDayNight();
    this._updateShadowFrustum(camera);
    if (this._pingRing && this._pingLife > 0) {
      this._pingLife = Math.max(0, this._pingLife - dt);
      const prog = 1 - (this._pingLife / (this._pingMax || 1.9));
      const wave = (prog * 2) % 1;
      this._pingRing.scale.setScalar(0.55 + wave * 2.15);
      this._pingRing.material.opacity = (1 - wave) * (1 - prog * 0.35) * 0.92;
      if (this._pingLife <= 0) this._pingRing.visible = false;
    }
    if (this.hoverRing && this.hoverRing.visible) {
      this.hoverRing.scale.setScalar(1 + Math.sin(this.time * 5.2) * 0.06);
    } else if (this._hoverTileRing && this._hoverTileRing.visible) {
      this._hoverTileRing.visible = false;
      this._setHoveredObj(null);
    }
    const hoverColLerp = Math.min(1, dt * 14);
    if (this._hoverTileRing && this._hoverTileRing.visible) {
      const u = this._hoverTileRing.material.uniforms;
      u.uTime.value = shaderTime;
      u.uColor.value.lerp(this._hoverTargetCol, hoverColLerp);
      u.uAccentColor.value.lerp(this._hoverTargetAccent, hoverColLerp);
      u.uPulseSpeed.value = THREE.MathUtils.lerp(u.uPulseSpeed.value, this._hoverTargetPulse, hoverColLerp);
    }
    if (this._tileHoverRim && this._tileHoverRim.visible) {
      const u = this._tileHoverRim.material.uniforms;
      u.uTime.value = shaderTime;
      u.uColor.value.lerp(this._hoverTargetCol, hoverColLerp);
      u.uAccentColor.value.lerp(this._hoverTargetAccent, hoverColLerp);
      u.uPulseSpeed.value = THREE.MathUtils.lerp(u.uPulseSpeed.value, this._hoverTargetPulse, hoverColLerp);
      this._tileHoverRim.scale.setScalar(1.0 + Math.sin(this.time * u.uPulseSpeed.value) * 0.025);
    }
    if (this._destPinGroup && this._destPinGroup.visible) {
      const du = this._destPinGroup.userData;
      du.pinFloat.position.y = 0.08 + Math.sin(this.time * 4.2) * 0.07;
      du.pinFlag.rotation.y = Math.sin(this.time * 6.4) * 0.28;
      du.pinGem.rotation.y = wrapRad(du.pinGem.rotation.y + dt * 2.5);
      const pr = 0.5 + 0.5 * Math.sin(this.time * 4.8);
      du.pinRing.rotation.y = wrapRad(du.pinRing.rotation.y + dt * 0.65);
      du.pinRing.scale.setScalar(0.72 + pr * 0.14);
      du.pinRingMat.opacity = 0.48 + pr * 0.36;
    }
    // 悬停交互物件（矿场/奇观/拾取/宝物）轻柔微抬与呼吸缩放，移开后平滑复位
    const hoverLerp = Math.min(1, dt * 14);
    if (this._hoveredObj?.mesh) {
      const ho = this._hoveredObj;
      if (ho._hoverBaseScale) {
        const sMul = 1.06 + Math.sin(this.time * 5.6) * 0.025;
        ho.mesh.scale.lerp(_TMP_VEC.copy(ho._hoverBaseScale).multiplyScalar(sMul), hoverLerp);
      }
      if (ho.kind === 'mine' || ho.kind === 'landmark' || ho.kind === 'pickup') {
        const targetY = ho.baseY + 0.08 + Math.sin(this.time * 4.8) * 0.025;
        ho.mesh.position.y = THREE.MathUtils.lerp(ho.mesh.position.y, targetY, hoverLerp);
      }
    }
    if (this._hoverRestoring && this._hoverRestoring.size) {
      for (const ro of this._hoverRestoring) {
        if (!ro?.mesh) { this._hoverRestoring.delete(ro); continue; }
        let done = true;
        if (ro._hoverBaseScale) {
          ro.mesh.scale.lerp(ro._hoverBaseScale, hoverLerp);
          if (ro.mesh.scale.distanceTo(ro._hoverBaseScale) > 0.002) done = false;
          else ro.mesh.scale.copy(ro._hoverBaseScale);
        }
        if (ro.kind === 'mine' || ro.kind === 'landmark' || ro.kind === 'pickup') {
          ro.mesh.position.y = THREE.MathUtils.lerp(ro.mesh.position.y, ro.baseY, hoverLerp);
          if (Math.abs(ro.mesh.position.y - ro.baseY) > 0.002) done = false;
          else ro.mesh.position.y = ro.baseY;
        }
        if (done) this._hoverRestoring.delete(ro);
      }
    }
    if (this._guardZoneMesh && this._guardZoneMesh.visible) {
      this._guardZoneMesh.material.uniforms.uTime.value = shaderTime;
    }
    // 跨日远征目的地 3D 金翠信标（严守已探索迷雾门控与石桥贴地高度，随当前活跃英雄 queuedGoal 自动定位与自转呼吸）
    if (this._queuedGoalMesh) {
      const qg = this.hero?.queuedGoal;
      const activeQ = qg && !this.showcaseMode && (qg.x !== this.hero.x || qg.y !== this.hero.y);
      const qtx = activeQ ? (qg.targetX ?? qg.x) : -1;
      const qty = activeQ ? (qg.targetY ?? qg.y) : -1;
      const qExpl = activeQ && this.inBounds(qtx, qty) && (!this.explored || !!(this.explored[qtx]?.[qty]));
      if (qExpl) {
        this._queuedGoalMesh.position.set(
          (qtx - MW / 2 + 0.5) * TILE,
          this.getTileGroundY(qtx, qty),
          (qty - MH / 2 + 0.5) * TILE
        );
        this._queuedGoalMesh.visible = true;
        const qu = this._queuedGoalMesh.userData;
        if (qu.diamond) {
          qu.diamond.rotation.y = wrapRad(qu.diamond.rotation.y + dt * 1.9);
          qu.diamond.position.y = 1.65 + Math.sin(this.time * 3.2) * 0.16;
        }
        if (qu.halo) {
          qu.halo.rotation.z = wrapRad(qu.halo.rotation.z + dt * 1.45);
          qu.halo.rotation.x = Math.PI / 3 + Math.sin(this.time * 2.1) * 0.18;
          qu.halo.position.y = 1.65 + Math.sin(this.time * 3.2) * 0.16;
        }
        if (qu.ring) {
          const qs = 0.5 + 0.5 * Math.sin(this.time * 4.0);
          qu.ring.rotation.y = wrapRad(qu.ring.rotation.y + dt * 0.55);
          qu.ring.scale.setScalar(0.74 + qs * 0.16);
          qu.ring.material.opacity = 0.48 + qs * 0.36;
        }
      } else {
        this._queuedGoalMesh.visible = false;
      }
    }
    if (this._lavaEmberMat || this._craterLavaMat || (this._volcanicEmberMats && this._volcanicEmberMats.length)) {
      const nightGlow = duskSimple;
      const emInt = 1.18 + nightGlow * 0.68 + Math.sin(this.time * 3.4) * 0.36;
      if (this._lavaEmberMat) this._lavaEmberMat.emissiveIntensity = emInt;
      if (this._volcanicEmberMats) {
        for (let ei = 0; ei < this._volcanicEmberMats.length; ei++) {
          this._volcanicEmberMats[ei].emissiveIntensity = emInt + Math.sin(this.time * 4.1 + ei * 1.9) * 0.22;
        }
      }
      if (this._craterLavaMat?.uniforms) {
        this._craterLavaMat.uniforms.uTime.value = shaderTime;
        this._craterLavaMat.uniforms.uEmberGlow.value = 0.92 + nightGlow * 0.28;
      }
    }
    if (this._surfFoamMat) {
      this._surfFoamMat.uniforms.uTime.value = shaderTime;
    }
    if (this._roadLampMat) {
      this._roadLampMat.emissiveIntensity = 0.42 + duskSimple * (1.45 + Math.sin(this.time * 6.8) * 0.22 + Math.sin(this.time * 11.3) * 0.09);
    }
    if (this._roadLampPoolMat?.uniforms?.uTime && this._roadLampPoolMesh?.visible) {
      this._roadLampPoolMat.uniforms.uTime.value = shaderTime;
    }
    if (this._signpostHaloMat?.uniforms?.uTime && this._signpostHaloMesh?.visible) {
      this._signpostHaloMat.uniforms.uTime.value = shaderTime;
    }
    if (this._milestoneHaloMat?.uniforms?.uTime && this._milestoneHaloMesh?.visible) {
      this._milestoneHaloMat.uniforms.uTime.value = shaderTime;
    }
    if (this._roadLampHaloMat?.uniforms?.uTime && this._roadLampHaloMesh?.visible) {
      this._roadLampHaloMat.uniforms.uTime.value = shaderTime;
    }
    if (this._waystoneHaloMat?.uniforms?.uTime && this._waystoneHaloMesh?.visible) {
      this._waystoneHaloMat.uniforms.uTime.value = shaderTime;
    }
    if (this._pierHaloMat?.uniforms?.uTime && this._pierHaloMesh?.visible) {
      this._pierHaloMat.uniforms.uTime.value = shaderTime;
    }
    if (this._plazaHearthMat?.uniforms?.uTime && this._plazaHearthMesh?.visible) {
      this._plazaHearthMat.uniforms.uTime.value = shaderTime;
    }
    if (this._bridgeLanternMat?.uniforms?.uTime && this._bridgeLanternMesh?.visible) {
      this._bridgeLanternMat.uniforms.uTime.value = shaderTime;
    }
    if (this._snowGlintMat?.uniforms?.uTime && this._snowGlintMesh?.visible) {
      this._snowGlintMat.uniforms.uTime.value = shaderTime;
    }
    if (this._forestFireflyMat?.uniforms?.uTime && this._forestFireflyMesh?.visible) {
      this._forestFireflyMat.uniforms.uTime.value = shaderTime;
    }
    if (this._seaStackReflMat?.uniforms?.uTime && this._seaStackReflMat.uniforms.uOpacity.value > 0.005) {
      this._seaStackReflMat.uniforms.uTime.value = shaderTime;
    }
    if (this._lighthouseWaterMat?.uniforms?.uTime && this._lighthouseWaterMesh?.visible) {
      this._lighthouseWaterMat.uniforms.uTime.value = shaderTime;
      if (this._lighthouseWaterSync) {
        this._lighthouseWaterSync.sweepAngle = round3(wrapRad(this.time * 0.78));
      }
    }
    if (this._biomeMotesMat?.uniforms?.uTime && this._biomeMotesMesh?.visible) {
      this._biomeMotesMat.uniforms.uTime.value = shaderTime;
    }
    if (this._heroTrailBoost > 0) {
      this._heroTrailBoost = Math.max(0, this._heroTrailBoost - dt);
    }
    // Wave 35：步进新的一天/新一周晨曦辉光 0.9s 缓出曲线（零分配）
    if (this._dawnPulse > 0) {
      this._dawnPulseElapsed += dt;
      const dp = clamp(this._dawnPulseElapsed / (this._dawnPulseDur || 0.9), 0, 1);
      this._dawnPulse = dp >= 1 ? 0 : Math.pow(1 - dp, 1.55);
    }
    if (this._campfireHaloMat?.uniforms?.uTime) {
      this._campfireHaloMat.uniforms.uTime.value = shaderTime;
    }
    if (this._campfireFlameMat) {
      this._campfireFlameMat.emissiveIntensity = 1.05 + duskSimple * 1.15 + Math.sin(this.time * 9.2) * 0.28 + Math.sin(this.time * 15.1) * 0.14;
    }
    // Wave 13/42：全图连贯海岛季风向量与阵风波（同步主城旌旗、矿场燕尾旗、岔口路标旗、英雄战旗与港湾帆船桅旗，零每帧分配）
    const windGust = 0.74 + 0.34 * Math.sin(this.time * 0.64) + 0.16 * Math.sin(this.time * 1.52 + 1.15);
    const windDirAngle = 0.36 + Math.sin(this.time * 0.24) * 0.22 + Math.cos(this.time * 0.51 + 0.7) * 0.10;
    const windDirX = Math.cos(windDirAngle);
    const windDirZ = Math.sin(windDirAngle);
    if (this._windState) {
      this._windState.gust = windGust;
      this._windState.dirAngle = windDirAngle;
      this._windState.dirX = windDirX;
      this._windState.dirZ = windDirZ;
    }
    // Wave 49：全岛林风微摇同步统一季风向量（GPU 逐树空间行进风浪 + 轻量冠层微幅共振，零每帧分配，绝不干扰 _veg 迷雾矩阵）
    if (this._foliageWindUniforms && (!isLowPerf || runLowSlow)) {
      this._foliageWindUniforms.uWindTime.value = shaderTime;
      this._foliageWindUniforms.uWindDir.value.set(windDirX, windDirZ);
      this._foliageWindUniforms.uWindGust.value = windGust;
    }
    if (!isLowPerf && this._windSwayMeshes && this._windSwayMeshes.length) {
      for (let wi = 0; wi < this._windSwayMeshes.length; wi++) {
        const ws = this._windSwayMeshes[wi];
        const a = this.time * ws.speed + ws.phase;
        const along = (Math.sin(a) * 0.72 + Math.sin(a * 1.92 + 0.5) * 0.28) * ws.amp * 0.48 * windGust;
        const cross = Math.cos(a * 0.83 + ws.phase) * ws.amp * 0.22 * windGust;
        ws.mesh.position.x = windDirX * along - windDirZ * cross;
        ws.mesh.position.z = windDirZ * along + windDirX * cross;
      }
      if (!this._foliageWindSync) this._foliageWindSync = { meshCount: 0, gpuShaderCount: 0, gust: 1, dirAngle: 0, dirX: 1, dirZ: 0, uTime: 0 };
      this._foliageWindSync.meshCount = this._windSwayMeshes.length;
      this._foliageWindSync.gpuShaderCount = this._foliageWindGpuCount || 0;
      this._foliageWindSync.gust = round3(windGust);
      this._foliageWindSync.dirAngle = round3(windDirAngle);
      this._foliageWindSync.dirX = round3(windDirX);
      this._foliageWindSync.dirZ = round3(windDirZ);
      this._foliageWindSync.uTime = round3(this.time);
    }
    if (this._signpostBannerMeta && (!isLowPerf || runLowSlow)) {
      const { vegGroup, meshIndex, items } = this._signpostBannerMeta;
      const hidden = vegGroup.hidden;
      const bMesh = vegGroup.meshes[meshIndex];
      if (bMesh && bMesh.visible) {
        let anyBanner = false;
        for (let si = 0; si < items.length; si++) {
          if (hidden && hidden[si] === 1) continue;
          anyBanner = true;
          const sb = items[si];
          const wProj = sb.tx * windDirX + sb.ty * windDirZ;
          const spPh = this.time * 4.35 - wProj * 0.42 + sb.phase * 0.35;
          const yaw = windDirAngle + (Math.sin(spPh) * 0.26 + Math.sin(spPh * 2.15 + 0.5) * 0.09) * windGust;
          const roll = (0.04 + Math.sin(spPh * 1.55 + 0.35) * 0.075) * windGust;
          const pitch = Math.sin(spPh * 1.85 + 0.9) * 0.045 * windGust;
          sb.lastYaw = yaw;
          sb.lastRoll = roll;
          _BOAT_DUMMY.position.set(sb.x, sb.y, sb.z);
          _BOAT_DUMMY.rotation.set(pitch, yaw, roll);
          _BOAT_DUMMY.scale.setScalar(sb.scale);
          _BOAT_DUMMY.updateMatrix();
          bMesh.setMatrixAt(si, _BOAT_DUMMY.matrix);
        }
        if (anyBanner) bMesh.instanceMatrix.needsUpdate = true;
      }
    }
    // Wave 10/12/13：港湾木帆船随波轻柔起伏摇曳 + 桅顶风阵联动拂动 + 港湾水纹涟漪着色器步进（零每帧分配，严格跳过 _veg 迷雾隐藏实例！）
    if (this._boatRippleMat?.uniforms?.uTime) {
      this._boatRippleMat.uniforms.uTime.value = shaderTime;
    }
    if (this._pierFoamMat?.uniforms?.uTime) {
      this._pierFoamMat.uniforms.uTime.value = shaderTime;
    }
    if (this._magmaHaloMat?.uniforms?.uTime) {
      this._magmaHaloMat.uniforms.uTime.value = shaderTime;
      this._magmaHaloMat.uniforms.uDuskGlow.value = clamp(this._duskGlow ?? 0, 0, 1);
    }
    if (this._magmaFissureMat?.uniforms?.uTime) {
      const dgF = clamp(this._duskGlow ?? 0, 0, 1);
      const ntF = clamp(this._nightStarK ?? 0, 0, 1);
      this._magmaFissureMat.uniforms.uTime.value = shaderTime;
      this._magmaFissureMat.uniforms.uDuskGlow.value = dgF;
      if (this._magmaFissureMat.uniforms.uNightAmt) this._magmaFissureMat.uniforms.uNightAmt.value = ntF;
      if (!this._dragonFissureSync) this._dragonFissureSync = { count: 0, duskGlow: 0, nightAmt: 0, glowBoost: 0.86 };
      this._dragonFissureSync.count = this._magmaFissureMesh?.count || 0;
      this._dragonFissureSync.duskGlow = round3(dgF);
      this._dragonFissureSync.nightAmt = round3(ntF);
      this._dragonFissureSync.glowBoost = round3(0.86 + dgF * 0.62 + ntF * 0.24);
    }
    if (this._dragonEmberMat?.uniforms?.uTime) {
      this._dragonEmberMat.uniforms.uTime.value = shaderTime;
      this._dragonEmberMat.uniforms.uDuskGlow.value = clamp(this._duskGlow ?? 0, 0, 1);
    }
    if (!isLowPerf && this._waterReflMat?.uniforms?.uTime && this._waterReflMesh) {
      const dg = clamp(this._duskGlow ?? 0, 0, 1);
      this._waterReflMat.uniforms.uTime.value = shaderTime;
      this._waterReflMat.uniforms.uDuskGlow.value = dg;
      this._waterReflMesh.visible = dg > 0.03 && this._waterReflMesh.userData._fogHasVisible !== false;
    }
    const warmPoolGlow = clamp((this._duskGlow ?? 0) * (1.0 + (this._nightStarK ?? 0) * 0.22), 0, 1.22);
    if (this._mineHearthMat?.uniforms?.uTime) {
      this._mineHearthMat.uniforms.uTime.value = shaderTime;
      this._mineHearthMat.uniforms.uDuskGlow.value = warmPoolGlow;
    }
    if (this._obeliskMoteMat?.uniforms?.uTime) {
      this._obeliskMoteMat.uniforms.uTime.value = shaderTime;
    }
    if (this._shrineAuraMat?.uniforms?.uTime) {
      this._shrineAuraMat.uniforms.uTime.value = shaderTime;
      this._shrineAuraMat.uniforms.uDuskGlow.value = warmPoolGlow;
    }
    const nightBoostU = clamp(this._nightStarK ?? 0, 0, 1);
    if (this.castleNightLight) {
      const dgL = clamp(this._duskGlow ?? 0, 0, 1);
      if (dgL > 0.04) {
        const slowWave = 0.5 + 0.36 * Math.sin(this.time * 0.62) + 0.14 * Math.sin(this.time * 1.18 + 0.8);
        this._castleHearthBreath = round3(dgL * slowWave);
        if (dgL > 0.08) {
          this.castleNightLight.intensity = dgL * (2.90 + nightBoostU * 0.65 + slowWave * 0.58);
          this._cA.setHex(0xffb252); this._cB.setHex(0xffd888);
          this.castleNightLight.color.copy(this._cA).lerp(this._cB, slowWave);
        } else {
          this.castleNightLight.intensity = 0;
        }
      } else {
        this._castleHearthBreath = 0;
        this.castleNightLight.intensity = 0;
      }
    } else {
      this._castleHearthBreath = 0;
    }
    if (this._secondaryCastleLights && this._secondaryCastleLights.length) {
      const dgS = clamp(this._duskGlow ?? 0, 0, 1);
      for (let si = 0; si < this._secondaryCastleLights.length; si++) {
        const sc = this._secondaryCastleLights[si];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[sc.tx]?.[sc.ty]);
        if (expl && dgS > 0.08) {
          const sw = 0.5 + 0.36 * Math.sin(this.time * 0.62 + sc.tx * 0.4) + 0.14 * Math.sin(this.time * 1.18 + sc.ty * 0.5);
          sc.light.intensity = dgS * (1.95 + nightBoostU * 0.50 + sw * 0.58);
          this._cA.setHex(sc.isEnemy ? 0xf45d48 : 0xffa844);
          this._cB.setHex(sc.isEnemy ? 0xff8a65 : 0xffd27a);
          sc.light.color.copy(this._cA).lerp(this._cB, sw);
        } else {
          sc.light.intensity = 0;
        }
      }
    }
    if (this._harborBoatMeta && (!isLowPerf || runLowSlow)) {
      const { vegGroup, items } = this._harborBoatMeta;
      const hidden = vegGroup.hidden;
      const meshes = vegGroup.meshes;
      const boatMeshCount = Math.min(3, meshes.length); // 前 2 项船体/桅帆，第 3 项桅旗叠加风阵拂动，第 4 项 boatRipple 平贴水面
      let anyVisible = false;
      if (meshes[0]?.visible !== false) {
        for (let bi = 0; bi < items.length; bi++) {
          if (hidden && hidden[bi] === 1) continue;
          anyVisible = true;
          const b = items[bi];
          // Wave 40：同步海岸拍岸浪涌节拍 (1.85 rad/s) 的港湾泊船相位错落起伏 (heave ±0.032) 与纵横摇曳 (roll/pitch ±0.045 rad)，零每帧分配
          const wSurf = this.time * 1.85 + b.phase;
          const bobY = Math.sin(wSurf) * 0.032 + Math.cos(wSurf * 0.58 + 0.9) * 0.012;
          const roll = Math.sin(wSurf * 0.82 + 0.7) * 0.045 + Math.cos(wSurf * 0.44) * 0.010;
          const pitch = Math.cos(wSurf * 0.92 + 0.35) * 0.036;
          const yawSway = Math.sin(wSurf * 0.36 + b.phase * 0.5) * 0.038;
          b.lastBobY = bobY;
          b.lastRoll = roll;
          b.lastPitch = pitch;
          _BOAT_DUMMY.position.set(b.x, b.y + bobY, b.z);
          _BOAT_DUMMY.rotation.set(pitch, b.rotY + yawSway, roll);
          _BOAT_DUMMY.scale.setScalar(b.scale);
          _BOAT_DUMMY.updateMatrix();
          const hullCount = Math.min(2, boatMeshCount);
          for (let m = 0; m < hullCount; m++) {
            meshes[m].setMatrixAt(bi, _BOAT_DUMMY.matrix);
          }
          if (boatMeshCount >= 3) {
            const penFlutter = Math.sin(this.time * 4.4 - (b.x * 0.14 + b.z * 0.08) + b.phase) * 0.22 * windGust;
            _BOAT_DUMMY.rotation.set(pitch, b.rotY + yawSway + penFlutter, roll);
            _BOAT_DUMMY.updateMatrix();
            meshes[2].setMatrixAt(bi, _BOAT_DUMMY.matrix);
          }
        }
      }
      if (anyVisible) {
        for (let m = 0; m < boatMeshCount; m++) meshes[m].instanceMatrix.needsUpdate = true;
      }
    }
    // Wave 15/31/51：远海天际商队轻帆船沿开阔大洋缓行轻摇，V 形白沫尾迹带与黄昏/夜航船艉提灯水面碎波倒影紧贴海面延展（零每帧分配，绝不侵入陆地或影响迷雾）
    if (this._caravelWakeMat?.uniforms?.uTime) {
      this._caravelWakeMat.uniforms.uTime.value = shaderTime;
    }
    if (this._caravelGlintMat?.uniforms?.uTime) {
      this._caravelGlintMat.uniforms.uTime.value = shaderTime;
    }
    if (this._horizonCaravels && this._horizonCaravels.length && this._caravelInst && (!isLowPerf || runLowSlow)) {
      const cvDusk = clamp(this._duskGlow ?? 0, 0, 1);
      const showCvGlint = !isLowPerf && cvDusk > 0.04;
      const ci = this._caravelInst;
      ci.glintInst.visible = showCvGlint;
      const cvStepDt = isLowPerf ? slowDt : dt;
      for (let hi = 0; hi < this._horizonCaravels.length; hi++) {
        const cv = this._horizonCaravels[hi];
        cv.ang = wrapRad(cv.ang + cv.speed * cvStepDt);
        const ca = Math.cos(cv.ang), sa = Math.sin(cv.ang);
        const x0 = cv.radius * Math.sign(ca) * Math.pow(Math.abs(ca), 0.52);
        const z0 = cv.radius * Math.sign(sa) * Math.pow(Math.abs(sa), 0.52);
        const a1 = cv.ang + Math.sign(cv.speed) * 0.012;
        const ca1 = Math.cos(a1), sa1 = Math.sin(a1);
        const x1 = cv.radius * Math.sign(ca1) * Math.pow(Math.abs(ca1), 0.52);
        const z1 = cv.radius * Math.sign(sa1) * Math.pow(Math.abs(sa1), 0.52);
        const yaw = Math.atan2(x1 - x0, z1 - z0);
        const tC = this.time * 1.35 + cv.phase;
        const bobY = Math.sin(tC) * 0.055 + Math.cos(tC * 0.6) * 0.02;
        const pitch = Math.cos(tC * 0.72) * 0.036;
        const roll = Math.sin(tC * 0.88 + 0.6) * 0.062;

        _CARAVEL_TMP_OBJ.position.set(x0, cv.baseY, z0);
        _CARAVEL_TMP_OBJ.rotation.set(0, yaw, 0);
        _CARAVEL_TMP_OBJ.scale.setScalar(cv.scale);
        _CARAVEL_TMP_OBJ.updateMatrix();
        _CARAVEL_BASE_MAT.copy(_CARAVEL_TMP_OBJ.matrix);

        _CARAVEL_TMP_OBJ.position.set(0, bobY, 0);
        _CARAVEL_TMP_OBJ.rotation.set(pitch, 0, roll);
        _CARAVEL_TMP_OBJ.scale.set(1, 1, 1);
        _CARAVEL_TMP_OBJ.updateMatrix();
        _CARAVEL_BODY_MAT.multiplyMatrices(_CARAVEL_BASE_MAT, _CARAVEL_TMP_OBJ.matrix);

        ci.hullInst.setMatrixAt(hi, _CARAVEL_BODY_MAT);
        ci.sailInst.setMatrixAt(hi, _CARAVEL_BODY_MAT);
        ci.goldInst.setMatrixAt(hi, _CARAVEL_BODY_MAT);
        ci.lanternInst.setMatrixAt(hi, _CARAVEL_BODY_MAT);

        _CARAVEL_TMP_OBJ.position.set(0, 0.055, 0);
        _CARAVEL_TMP_OBJ.rotation.set(0, 0, 0);
        _CARAVEL_TMP_OBJ.scale.set(1, 1, 1);
        _CARAVEL_TMP_OBJ.updateMatrix();
        _CARAVEL_FINAL_MAT.multiplyMatrices(_CARAVEL_BASE_MAT, _CARAVEL_TMP_OBJ.matrix);
        ci.wakeInst.setMatrixAt(hi, _CARAVEL_FINAL_MAT);

        if (showCvGlint) {
          const gPulse = 0.90 + 0.16 * Math.sin(this.time * 2.8 + cv.phase * 1.7);
          _CARAVEL_TMP_OBJ.position.set(0, 0.068, -0.82);
          _CARAVEL_TMP_OBJ.rotation.set(0, 0, 0);
          _CARAVEL_TMP_OBJ.scale.set(0.62 * gPulse, 1.0, 1.38 * (0.94 + 0.12 * Math.cos(this.time * 2.2 + cv.phase)));
          _CARAVEL_TMP_OBJ.updateMatrix();
          _CARAVEL_FINAL_MAT.multiplyMatrices(_CARAVEL_BASE_MAT, _CARAVEL_TMP_OBJ.matrix);
          ci.glintInst.setMatrixAt(hi, _CARAVEL_FINAL_MAT);
        }
        if (cv.sternHalo) {
          cv.sternHalo.visible = showCvGlint;
          if (showCvGlint) {
            cv.sternHalo.position.set(
              x0 - Math.sin(yaw) * 0.60 * cv.scale,
              cv.baseY + (0.42 + bobY) * cv.scale,
              z0 - Math.cos(yaw) * 0.60 * cv.scale
            );
          }
        }
      }
      ci.hullInst.instanceMatrix.needsUpdate = ci.sailInst.instanceMatrix.needsUpdate = ci.goldInst.instanceMatrix.needsUpdate = true;
      ci.lanternInst.instanceMatrix.needsUpdate = ci.wakeInst.instanceMatrix.needsUpdate = true;
      if (showCvGlint) ci.glintInst.instanceMatrix.needsUpdate = true;
    }
    // Wave 22/49：港湾航道浮标单批次 InstancedMesh 涌浪起伏与夜航呼吸（12 -> 4 Meshes，零每帧分配 + 距离剔除）
    if (this._harborBuoys && this._harborBuoys.length && this._buoyInst && (!isLowPerf || runLowSlow)) {
      const buoyDuskK = clamp(this._duskGlow ?? 0, 0, 1);
      const showBuoyBeacon = buoyDuskK > 0.04;
      const windRockK = 0.86 + (windGust - 0.74) * 0.36;
      const globalBreath = 0.5 + 0.5 * Math.sin(this.time * 2.4);
      const biSet = this._buoyInst;
      const focusBX = this._camFocusX ?? 0;
      const focusBZ = this._camFocusZ ?? 0;
      let visCount = 0;
      let heaveSum = 0;
      let maxTilt = 0;
      let anyUpdated = false;
      for (let bi = 0; bi < this._harborBuoys.length; bi++) {
        const b = this._harborBuoys[bi];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[b.anchorTx]?.[b.anchorTy]);
        if (!expl) {
          if (b._wasExpl !== false) {
            b._wasExpl = false;
            biSet.wood.setMatrixAt(bi, _ZERO_MAT);
            biSet.lantern.setMatrixAt(bi, _ZERO_MAT);
            biSet.halo.setMatrixAt(bi, _ZERO_MAT);
            anyUpdated = true;
          }
          continue;
        }
        b._wasExpl = true;
        visCount++;
        const dxB = b.wx - focusBX, dzB = b.wz - focusBZ;
        const farB = (dxB * dxB + dzB * dzB) > 1296;
        if (farB && b._placedOnce) continue;
        b._placedOnce = true;
        anyUpdated = true;
        const swell = this.time * 1.85 + b.phase + b.x * 0.36 + b.y * 0.28;
        const bobY = Math.sin(swell) * 0.072 + Math.cos(swell * 0.58 + 0.4) * 0.024;
        const pitch = Math.cos(swell * 0.92) * 0.095 * windRockK;
        const roll = Math.sin(swell * 0.86 + 1.05) * 0.118 * windRockK;
        _BOAT_DUMMY.position.set(b.wx, b.baseY + bobY, b.wz);
        _BOAT_DUMMY.rotation.set(pitch, b.yaw + Math.sin(swell * 0.35) * 0.11, roll);
        _BOAT_DUMMY.scale.setScalar(1);
        _BOAT_DUMMY.updateMatrix();
        biSet.wood.setMatrixAt(bi, _BOAT_DUMMY.matrix);
        biSet.lantern.setMatrixAt(bi, _BOAT_DUMMY.matrix);
        b.lastHeave = round4(bobY);
        b.lastTilt = round4(Math.hypot(pitch, roll));
        heaveSum += bobY;
        if (b.lastTilt > maxTilt) maxTilt = b.lastTilt;
        if (showBuoyBeacon) {
          const bPulse = clamp(0.5 + 0.44 * Math.sin(this.time * 2.4 + b.phase * 1.7) + 0.10 * Math.sin(this.time * 5.8 + b.phase * 3.1), 0, 1);
          const hSc = (1.06 + bPulse * 0.40) * 1.25;
          _BOAT_DUMMY.position.set(b.wx, b.baseY + bobY + 0.08, b.wz);
          _BOAT_DUMMY.rotation.set(0, 0, 0);
          _BOAT_DUMMY.scale.setScalar(hSc);
          _BOAT_DUMMY.updateMatrix();
          biSet.halo.setMatrixAt(bi, _BOAT_DUMMY.matrix);
          b.lastBeaconBreath = round3(bPulse);
        } else {
          biSet.halo.setMatrixAt(bi, _ZERO_MAT);
          b.lastBeaconBreath = 0;
        }
      }
      biSet.wood.visible = biSet.lantern.visible = visCount > 0;
      biSet.halo.visible = visCount > 0 && showBuoyBeacon;
      if (anyUpdated) {
        biSet.wood.instanceMatrix.needsUpdate = true;
        biSet.lantern.instanceMatrix.needsUpdate = true;
        if (showBuoyBeacon) biSet.halo.instanceMatrix.needsUpdate = true;
      }
      const haloOp = showBuoyBeacon ? clamp(buoyDuskK * (0.44 + 0.18 * globalBreath), 0, 0.66) : 0;
      const lanternEm = showBuoyBeacon ? (0.68 + buoyDuskK * (1.28 + 0.42 * (0.5 + 0.5 * Math.sin(this.time * 2.4 + 0.5)))) : 0.45;
      if (this._buoyHaloMat) {
        this._buoyHaloMat.opacity = haloOp;
        const nightMix = clamp(((this._surfHarmony?.nightAmt) ?? 0), 0, 1);
        this._buoyHaloMat.color.copy(this._cA.setHex(0xffb84d)).lerp(this._cB.setHex(0xffcf6e), nightMix);
      }
      if (this._buoyLanternMat) {
        this._buoyLanternMat.emissiveIntensity = lanternEm;
      }
      if (!this._buoyWaveSync) {
        this._buoyWaveSync = { count: 0, visibleCount: 0, swellOmega: 1.85, avgHeave: 0, maxTilt: 0, beaconActive: false, lanternEmissive: 0.45, haloOpacity: 0 };
      }
      this._buoyWaveSync.count = this._harborBuoys.length;
      this._buoyWaveSync.visibleCount = visCount;
      this._buoyWaveSync.swellOmega = 1.85;
      this._buoyWaveSync.avgHeave = visCount ? round4(heaveSum / visCount) : 0;
      this._buoyWaveSync.maxTilt = round4(maxTilt);
      this._buoyWaveSync.beaconActive = showBuoyBeacon;
      this._buoyWaveSync.lanternEmissive = round3(lanternEm);
      this._buoyWaveSync.haloOpacity = round3(haloOp);
    }
    // Wave 36：浅海湾水光焦散与月夜银蓝微波步进（严格锚定相邻干岸格执行迷雾门控，perf-low 下隐藏跳过零开销）
    if (!isLowPerf) {
      if (this._coveCausticMat?.uniforms?.uTime) {
        this._coveCausticMat.uniforms.uTime.value = shaderTime;
      }
      if (this._coveGlintMat?.uniforms?.uTime) {
        this._coveGlintMat.uniforms.uTime.value = shaderTime;
      }
      if (this._coveCaustics && this._coveCaustics.length && this._coveCausticInst && (runHalfRate || !this._coveCausticInst._initDone)) {
        this._coveCausticInst._initDone = true;
        let anyCove = false;
        let coveDirty = false;
        for (let ci = 0; ci < this._coveCaustics.length; ci++) {
          const cc = this._coveCaustics[ci];
          const expl = this.showcaseMode || !this.explored || !!(this.explored[cc.anchorTx]?.[cc.anchorTy]);
          if (!expl) {
            if (cc._wasExpl !== false) {
              cc._wasExpl = false;
              this._coveCausticInst.setMatrixAt(ci, _ZERO_MAT);
              coveDirty = true;
            }
            continue;
          }
          cc._wasExpl = true;
          anyCove = true;
          coveDirty = true;
          const sc = 0.96 + 0.06 * Math.sin(this.time * 1.2 + cc.phase);
          _WILD_DUMMY.position.set(cc.x, cc.y, cc.z);
          _WILD_DUMMY.rotation.set(0, cc.rotY, 0);
          _WILD_DUMMY.scale.setScalar(sc);
          _WILD_DUMMY.updateMatrix();
          this._coveCausticInst.setMatrixAt(ci, _WILD_DUMMY.matrix);
        }
        this._coveCausticInst.visible = anyCove;
        if (coveDirty) this._coveCausticInst.instanceMatrix.needsUpdate = true;
      }
    }
    // Wave 20/37/51：远海海蚀柱基底海浪白沫轻柔呼吸 + 低空沿岸海雾轻纱缓漂 + 浪花飞沫呼吸（30Hz 正常 / perf-low 仅白沫 20Hz，零每帧分配）
    if (this._seaStackFoamMat?.uniforms?.uTime) {
      this._seaStackFoamMat.uniforms.uTime.value = shaderTime;
    }
    if (!isLowPerf && this._bridgeSprayMat?.uniforms?.uTime) {
      this._bridgeSprayMat.uniforms.uTime.value = shaderTime;
    }
    if (this._horizonSeaStacks && this._horizonSeaStacks.length && this._seaStackInst && ((!isLowPerf && (runHalfRate || !this._seaStackInst._initDone)) || (isLowPerf && runLowSlow))) {
      const ssi = this._seaStackInst;
      ssi._initDone = true;
      for (let si = 0; si < this._horizonSeaStacks.length; si++) {
        const st = this._horizonSeaStacks[si];
        const wv = 0.5 + 0.5 * Math.sin(this.time * 1.45 + st.phase);
        _BOAT_DUMMY.position.set(0, 0.05, 0);
        _BOAT_DUMMY.rotation.set(0, 0, 0);
        _BOAT_DUMMY.scale.setScalar(0.96 + wv * 0.12);
        _BOAT_DUMMY.updateMatrix();
        _SEASTACK_FINAL_MAT.multiplyMatrices(st.baseMat, _BOAT_DUMMY.matrix);
        ssi.foamInst.setMatrixAt(st.foamIdx, _SEASTACK_FINAL_MAT);
        if (!isLowPerf && st.mistWisps) {
          for (let wi = 0; wi < st.mistWisps.length; wi++) {
            const mw = st.mistWisps[wi];
            const ang = this.time * mw.speed + mw.phase;
            const br = 0.92 + 0.12 * Math.sin(this.time * 0.42 + mw.phase * 1.3);
            _BOAT_DUMMY.position.set(
              Math.cos(ang) * mw.rad,
              mw.baseY + Math.sin(this.time * 0.52 + mw.phase) * 0.16,
              Math.sin(ang) * mw.rad
            );
            _BOAT_DUMMY.rotation.set(mw.tiltX, wrapRad(-ang * 0.65), mw.tiltZ);
            _BOAT_DUMMY.scale.set(mw.sx * br, 1, mw.sz * (1.96 - br));
            _BOAT_DUMMY.updateMatrix();
            _SEASTACK_FINAL_MAT.multiplyMatrices(st.baseMat, _BOAT_DUMMY.matrix);
            ssi.mistInst.setMatrixAt(mw.instIdx, _SEASTACK_FINAL_MAT);
          }
        }
        if (!isLowPerf && st.sprayMotes) {
          for (let ki = 0; ki < st.sprayMotes.length; ki++) {
            const sm = st.sprayMotes[ki];
            const cyc = ((this.time * 0.36 + sm.phase * 0.16) % 1 + 1) % 1;
            const swell = Math.sin(cyc * Math.PI);
            const ang = sm.phase + Math.sin(this.time * 0.25 + sm.phase) * 0.18;
            const rCur = sm.rad + cyc * 0.32;
            _BOAT_DUMMY.position.set(Math.cos(ang) * rCur, sm.baseY + cyc * sm.rise, Math.sin(ang) * rCur);
            _BOAT_DUMMY.rotation.set(0.54, -sm.phase, 0.14);
            _BOAT_DUMMY.scale.setScalar(sm.sc * (0.55 + swell * 0.65));
            _BOAT_DUMMY.updateMatrix();
            _SEASTACK_FINAL_MAT.multiplyMatrices(st.baseMat, _BOAT_DUMMY.matrix);
            ssi.sprayInst.setMatrixAt(sm.instIdx, _SEASTACK_FINAL_MAT);
          }
        }
      }
      ssi.foamInst.instanceMatrix.needsUpdate = true;
      if (!isLowPerf) {
        ssi.mistInst.instanceMatrix.needsUpdate = true;
        ssi.sprayInst.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.stars?.visible && this.stars.material?.uniforms?.uTime) {
      this.stars.material.uniforms.uTime.value = shaderTime;
    }
    // Wave 28/55/71：经典 HOMM3 行军路径箭头流动明度波 + 1帧零 GC 实时 cb-mode (Okabe-Ito) 与昼夜对比度自适应
    const cbNowWorld = isWorldCbMode();
    if (this._lastPathCbMode !== cbNowWorld) {
      this._lastPathCbMode = cbNowWorld;
      if (this.pathDots) {
        for (const d of this.pathDots) {
          if (d.userData?.pathTier) {
            this._stylePathDot(d, d.userData.pathTier, d.userData.pathIntent || 'walk', d.userData.baseScale || 1.0);
          }
        }
      }
      if (this._destPinGroup?.userData?.flagMat) {
        const du = this._destPinGroup.userData;
        const dispHex = mapWorldIntentColor(du.rawIntentHex ?? 0x4ade80, cbNowWorld);
        du.flagMat.color.setHex(dispHex);
        du.flagMat.emissive.setHex(dispHex);
        du.gemMat.color.setHex(dispHex);
        du.pinRingMat.color.setHex(dispHex);
      }
      if (this._queuedGoalMesh?.userData) {
        const qu = this._queuedGoalMesh.userData;
        qu.diamond?.material?.color?.setHex(cbNowWorld ? 0x56b4e9 : 0xfde047);
        qu.diamond?.material?.emissive?.setHex(cbNowWorld ? 0x0072b2 : 0x10b981);
        qu.halo?.material?.color?.setHex(cbNowWorld ? 0xf0e442 : 0xfef08a);
        qu.ring?.material?.color?.setHex(cbNowWorld ? 0x009e73 : 0x4ade80);
      }
      if (this._guardZoneMesh?.material?.uniforms?.uColor) {
        this._guardZoneMesh.material.uniforms.uColor.value.setHex(cbNowWorld ? 0xd55e00 : 0xef4444);
      }
      if (this._bookmarkMat?.color) {
        this._bookmarkMat.color.setHex(cbNowWorld ? 0xcc79a7 : 0xffd76b);
      }
      if (this._dimDoorRing?.material?.color) {
        this._dimDoorRing.material.color.setHex(cbNowWorld ? 0xcc79a7 : 0xc084fc);
      }
      if (this.hoverRing?.material?.color && this._lastHoverRawHex != null) {
        const hDisp = mapWorldFxColor(this._lastHoverRawHex, cbNowWorld);
        this.hoverRing.material.color.setHex(hDisp);
        this._hoverTargetCol?.setHex(hDisp);
      }
      if (this.playerHeroes) {
        for (const ph of this.playerHeroes) {
          const ag = ph?.mesh?.userData?.auraGroup;
          if (ag?.userData?.outerMat) {
            const isMyth = ag.userData.tier === 'mythic';
            ag.userData.outerMat.color.setHex(isMyth ? (cbNowWorld ? 0xcc79a7 : 0xd946ef) : (cbNowWorld ? 0xf0e442 : 0xffd76b));
            if (ag.userData.gemMat) {
              ag.userData.gemMat.color.setHex(isMyth ? 0xf5d0fe : (cbNowWorld ? 0x56b4e9 : 0xfef08a));
            }
          }
        }
      }
      // Wave 73/78：1 帧零分配同步全图 3D 矿场阵营旗帜、驻军旗帜与城堡领土光环的 Normal <-> Okabe-Ito cb-mode 配色
      if (this.objects) {
        for (const o of this.objects.values()) {
          if (o.kind === 'mine' && o.mesh?.userData?.flag) {
            const own = o.mesh.userData.flagOwner || o.data?.owner || (o.data?.owned ? 'player' : null);
            if (own) {
              const pal = getMineFlagPalette(own, cbNowWorld);
              o.mesh.userData.flag.material?.color?.setHex(pal.cloth);
              o.mesh.userData.flagFinial?.material?.color?.setHex(pal.finial);
              o.mesh.userData.flagCbMode = cbNowWorld;
            }
          } else if ((o.kind === 'castle' || o.kind === 'enemyCastle') && o.mesh?.userData?.territoryAura?.material) {
            const isEnC = o.kind === 'enemyCastle';
            o.mesh.userData.territoryAura.material.color.setHex(
              isEnC ? (cbNowWorld ? 0xd55e00 : 0xef4444) : (cbNowWorld ? 0x56b4e9 : 0x38bdf8)
            );
            const gb = o.mesh.userData.garrisonBanner?.userData;
            if (gb?.cloth?.material) {
              gb.cloth.material.color.setHex(cbNowWorld ? 0x0072b2 : 0x2563eb);
              gb.cloth.material.emissive?.setHex(cbNowWorld ? 0x005282 : 0x1d4ed8);
            }
            if (gb?.finial?.material) {
              gb.finial.material.color.setHex(cbNowWorld ? 0xf0e442 : 0xffd76b);
            }
          }
        }
      }
    }
    if (this.pathDots) {
      const dgP = clamp(this._duskGlow ?? 0, 0, 1);
      const todLift = 1.0 + dgP * 0.24;
      if (this._pathCollarMat) this._pathCollarMat.opacity = clamp(0.84 - dgP * 0.16, 0.62, 0.86);
      let visSteps = 0;
      for (const d of this.pathDots) {
        if (!d.visible || d.userData.baseY === undefined) continue;
        visSteps++;
        const idx = d.userData.stepIdx || 0;
        const wave = this.time * 4.2 - idx * 0.54;
        const crest = Math.pow(0.5 + 0.5 * Math.sin(wave), 3.0);
        d.position.y = d.userData.baseY + Math.sin(wave) * 0.042 + crest * 0.048;
        const bSc = d.userData.baseScale || 1.0;
        d.scale.setScalar(bSc * (0.96 + crest * 0.14));
        if (d.material && d.userData.emBaseHex !== undefined) {
          d.material.emissive.setHex(d.userData.emBaseHex).lerp(_PARTICLE_COL_TARGET.setHex(d.userData.emPeakHex), crest * 0.78);
          d.material.emissiveIntensity = (d.userData.emBaseInt + (d.userData.emPeakInt - d.userData.emBaseInt) * crest) * todLift;
        }
      }
      if (visSteps > 0) this._syncPathCollars();
      if (!this._pathContrastSync) {
        this._pathContrastSync = { hasObsidianCollar: true, cbMode: false, day1Hex: 0xffdf59, day2Hex: 0xe88743, day3Hex: 0xb8896a, ambushHex: 0xf43f5e, visibleSteps: 0, duskLift: 1.0, collarOpacity: 0.84 };
      }
      this._pathContrastSync.cbMode = cbNowWorld;
      this._pathContrastSync.day1Hex = cbNowWorld ? 0x009e73 : 0xffdf59;
      this._pathContrastSync.day2Hex = cbNowWorld ? 0xe69f00 : 0xe88743;
      this._pathContrastSync.day3Hex = cbNowWorld ? 0xd55e00 : 0xb8896a;
      this._pathContrastSync.ambushHex = cbNowWorld ? 0xd55e00 : 0xf43f5e;
      this._pathContrastSync.visibleSteps = visSteps;
      this._pathContrastSync.duskLift = round3(todLift);
      this._pathContrastSync.collarOpacity = round3(this._pathCollarMat?.opacity || 0);
    }
    if (this._dimDoorRing) {
      this._dimDoorRing.rotation.z = wrapRad(this._dimDoorRing.rotation.z + dt * 0.35);
      this._dimDoorRing.material.opacity = 0.56 + Math.sin(this.time * 4.2) * 0.2;
    }
    if (this.oceanMat) {
      this.oceanMat.uniforms.uTime.value = shaderTime;
    } else {
      this.water.position.y = -0.55 + Math.sin(this.time * 0.8) * 0.05;
      if (this.waterTex) {
        this.waterTex.offset.x = (this.waterTex.offset.x + dt * 0.015) % 1;
        this.waterTex.offset.y = (this.waterTex.offset.y + dt * 0.009) % 1;
      }
    }
    const liveCamPos = (camera && camera.position) || (gRef?.getCamPos?.()) || null;
    if (!isLowPerf || runLowSlow) {
      const clDt = isLowPerf ? slowDt : dt;
      for (let ci = 0; ci < this.clouds.length; ci++) {
        const c = this.clouds[ci];
        c.position.x += c.userData.speed * clDt;
        c.position.z += Math.sin(this.time * 0.35 + ci) * clDt * 0.12;
        if (c.position.x > 80) c.position.x = -80;
        else if (c.position.x < -80) c.position.x = 80;
        if (c.position.z > 80) c.position.z = -80;
        else if (c.position.z < -80) c.position.z = 80;
        if (liveCamPos) {
          c.visible = c.position.distanceTo(liveCamPos) > 12.5;
        } else {
          c.visible = true;
        }
      }
      if (this._skyCloudsMeta?.mesh && this._skyCloudsMeta.items) {
        this._skyCloudTick = ((this._skyCloudTick || 0) + 1) & 1;
        const { mesh: scMesh, items: scItems, dummy: scDummy } = this._skyCloudsMeta;
        const writeSky = isLowPerf || this._skyCloudTick === 0;
        for (let i = 0; i < scItems.length; i++) {
          const it = scItems[i];
          it.ang = wrapRad(it.ang + it.speed * clDt);
          if (writeSky) {
            const cx = Math.cos(it.ang) * it.rad;
            const cz = Math.sin(it.ang) * it.rad;
            const cy = it.y + Math.sin(this.time * 0.28 + it.bobPh) * 0.45;
            scDummy.position.set(cx, cy, cz);
            scDummy.rotation.set(0, -it.ang + Math.PI * 0.5, 0);
            scDummy.scale.set(it.sx, it.sy, it.sz);
            scDummy.updateMatrix();
            scMesh.setMatrixAt(i, scDummy.matrix);
          }
        }
        if (writeSky) scMesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (!isLowPerf && this._cloudShadows) this._updateCloudShadows(dt);
    const camFX = this._camFocusX ?? 0;
    const camFZ = this._camFocusZ ?? 0;
    // 蝴蝶与高空盘旋雄鹰/白鸥/信鸽（单批次 InstancedMesh + 距离剔除 dist>36 + 严格迷雾门控 + perf-low 蝴蝶隐藏与鸟群降频，零每帧分配）
    if (!isLowPerf && this.butterflies && this._butterflyInst) {
      const dgB = clamp(this._duskGlow ?? 0, 0, 1);
      const dayFade = dgB <= 0.12 ? 1.0 : clamp(1.0 - (dgB - 0.12) / 0.28, 0, 1);
      const bfInst = this._butterflyInst;
      if (this._butterflyMat) this._butterflyMat.opacity = 0.94 * dayFade;
      let anyBf = false;
      let bfDirty = false;
      for (let bi = 0; bi < this.butterflies.length; bi++) {
        const b = this.butterflies[bi];
        const u = b.userData;
        if (dayFade <= 0.02) {
          if (b.visible) {
            b.visible = false;
            bfInst.setMatrixAt(bi * 2, _ZERO_MAT);
            bfInst.setMatrixAt(bi * 2 + 1, _ZERO_MAT);
            bfDirty = true;
          }
          continue;
        }
        const dx = u.cx - camFX, dz = u.cz - camFZ;
        if (dx * dx + dz * dz > 1296) {
          if (b.visible) {
            b.visible = false;
            bfInst.setMatrixAt(bi * 2, _ZERO_MAT);
            bfInst.setMatrixAt(bi * 2 + 1, _ZERO_MAT);
            bfDirty = true;
          }
          continue;
        }
        const a = this.time * u.sp + u.ph;
        const bx = u.cx + Math.cos(a) * u.r;
        const bz = u.cz + Math.sin(a) * u.r;
        const tx = Math.floor(bx / TILE + MW / 2);
        const ty = Math.floor(bz / TILE + MH / 2);
        const tileT = this.inBounds(tx, ty) ? this.type[tx][ty] : 'water';
        const onMeadow = tileT === 'grass' || tileT === 'forest';
        const expl = this.showcaseMode || !this.explored || !!(this.explored[tx]?.[ty]);
        const nextVis = onMeadow && expl;
        if (!nextVis) {
          if (b.visible) {
            b.visible = false;
            bfInst.setMatrixAt(bi * 2, _ZERO_MAT);
            bfInst.setMatrixAt(bi * 2 + 1, _ZERO_MAT);
            bfDirty = true;
          }
          continue;
        }
        b.visible = true;
        anyBf = true;
        bfDirty = true;
        const roostDip = (1.0 - dayFade) * 0.48;
        const by = u.h - roostDip + Math.sin(this.time * 2.4 + u.ph) * 0.28;
        b.position.set(bx, by, bz);
        _WILD_DUMMY.position.set(bx, by, bz);
        _WILD_DUMMY.rotation.set(0, wrapRad(-a + Math.PI / 2), 0, 'YXZ');
        _WILD_DUMMY.scale.setScalar(1);
        _WILD_DUMMY.updateMatrix();
        _WILD_BODY_MAT.copy(_WILD_DUMMY.matrix);
        const flap = Math.sin(this.time * 18.0 + u.ph) * 0.72;
        _WILD_DUMMY.position.set(-0.085, 0, 0);
        _WILD_DUMMY.rotation.set(0, 0.48 + flap, 0);
        _WILD_DUMMY.scale.setScalar(1);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        bfInst.setMatrixAt(bi * 2, _WILD_FINAL_MAT);
        _WILD_DUMMY.position.set(0.085, 0, 0);
        _WILD_DUMMY.rotation.set(0, -0.48 - flap, 0);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        bfInst.setMatrixAt(bi * 2 + 1, _WILD_FINAL_MAT);
      }
      bfInst.visible = anyBf;
      if (bfDirty) bfInst.instanceMatrix.needsUpdate = true;
    }
    if ((!isLowPerf || runLowSlow) && this.birds && this._hawkBodyInst && this._hawkWingInst) {
      let anyHawk = false;
      let hawkDirty = false;
      for (let bi = 0; bi < this.birds.length; bi++) {
        const bd = this.birds[bi];
        const u = bd.userData;
        const dx = (u.cx ?? 0) - camFX, dz = (u.cz ?? 0) - camFZ;
        if (dx * dx + dz * dz > 1764) {
          if (bd.visible) {
            bd.visible = false;
            this._hawkBodyInst.setMatrixAt(bi, _ZERO_MAT);
            this._hawkWingInst.setMatrixAt(bi * 2, _ZERO_MAT);
            this._hawkWingInst.setMatrixAt(bi * 2 + 1, _ZERO_MAT);
            hawkDirty = true;
          }
          continue;
        }
        const dir = u.dir || 1;
        const a = this.time * u.sp * dir + u.ph;
        const px = (u.cx ?? 0) + Math.cos(a) * u.r;
        const pz = (u.cz ?? 0) + Math.sin(a) * u.r;
        const nextVis = this._isExploredWorld(px, pz);
        if (!nextVis) {
          if (bd.visible) {
            bd.visible = false;
            this._hawkBodyInst.setMatrixAt(bi, _ZERO_MAT);
            this._hawkWingInst.setMatrixAt(bi * 2, _ZERO_MAT);
            this._hawkWingInst.setMatrixAt(bi * 2 + 1, _ZERO_MAT);
            hawkDirty = true;
          }
          continue;
        }
        bd.visible = true;
        anyHawk = true;
        hawkDirty = true;
        const tTherm = this.time * 0.62 + u.ph;
        const liftWave = Math.sin(tTherm) * 0.85 + Math.sin(tTherm * 1.75 + 1.1) * 0.28;
        const dLift = Math.cos(tTherm) * 0.527 + Math.cos(tTherm * 1.75 + 1.1) * 0.304;
        const py = u.h + liftWave;
        bd.position.set(px, py, pz);
        const vx = -Math.sin(a) * dir;
        const vz = Math.cos(a) * dir;
        const glideCycle = 0.5 + 0.5 * Math.sin(this.time * 0.65 + (u.glideOffset || 0));
        const baseBank = clamp(2.1 / Math.max(4.5, u.r), 0.24, 0.44);
        const thermRoll = 0.08 * Math.sin(tTherm * 0.85 + 0.6) + (glideCycle < 0.52 ? 0.07 : -0.03);
        const bank = clamp(baseBank + thermRoll, 0.18, 0.52);
        _WILD_DUMMY.position.set(px, py, pz);
        _WILD_DUMMY.rotation.set(clamp(-dLift * 0.16, -0.18, 0.18), Math.atan2(vx, vz), dir * bank, 'YXZ');
        _WILD_DUMMY.scale.setScalar(u.scale || 1);
        _WILD_DUMMY.updateMatrix();
        _WILD_BODY_MAT.copy(_WILD_DUMMY.matrix);
        this._hawkBodyInst.setMatrixAt(bi, _WILD_BODY_MAT);
        const flapAmp = glideCycle > 0.52 ? 0.38 * ((glideCycle - 0.52) / 0.48) : 0.03;
        const flap = 0.16 + Math.sin(this.time * (u.flapFreq || 5.0) + u.ph) * flapAmp;
        _WILD_DUMMY.position.set(0.03, 0.01, 0.02);
        _WILD_DUMMY.rotation.set(0, 0, flap, 'XYZ');
        _WILD_DUMMY.scale.set(1, 1, 1);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        this._hawkWingInst.setMatrixAt(bi * 2, _WILD_FINAL_MAT);
        _WILD_DUMMY.position.set(-0.03, 0.01, 0.02);
        _WILD_DUMMY.rotation.set(0, 0, -flap, 'XYZ');
        _WILD_DUMMY.scale.set(-1, 1, 1);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        this._hawkWingInst.setMatrixAt(bi * 2 + 1, _WILD_FINAL_MAT);
      }
      this._hawkBodyInst.visible = this._hawkWingInst.visible = anyHawk;
      if (hawkDirty) {
        this._hawkBodyInst.instanceMatrix.needsUpdate = true;
        this._hawkWingInst.instanceMatrix.needsUpdate = true;
      }
    }
    if ((!isLowPerf || runLowSlow) && this.seagulls && this.seagulls.length && this._gullBodyInst) {
      let anyGull = false;
      let gullDirty = false;
      for (let gi = 0; gi < this.seagulls.length; gi++) {
        const sg = this.seagulls[gi];
        const u = sg.userData;
        const anchorExpl = this.showcaseMode || !this.explored || !!(this.explored[u.tx]?.[u.ty]);
        const dx = u.cx - camFX, dz = u.cz - camFZ;
        if (!anchorExpl || dx * dx + dz * dz > 1764) {
          if (sg.visible) {
            sg.visible = false;
            this._gullBodyInst.setMatrixAt(gi, _ZERO_MAT);
            this._gullWingInst.setMatrixAt(gi * 2, _ZERO_MAT);
            this._gullWingInst.setMatrixAt(gi * 2 + 1, _ZERO_MAT);
            this._gullTipInst.setMatrixAt(gi * 2, _ZERO_MAT);
            this._gullTipInst.setMatrixAt(gi * 2 + 1, _ZERO_MAT);
            gullDirty = true;
          }
          continue;
        }
        const dir = u.dir || 1;
        const a = this.time * u.sp * dir + u.ph;
        const lx = Math.cos(a) * u.rx;
        const lz = Math.sin(a) * u.rz;
        const px = u.cx + lx * u.cosT - lz * u.sinT;
        const pz = u.cz + lx * u.sinT + lz * u.cosT;
        const gx = Math.floor(px / TILE + MW / 2);
        const gy = Math.floor(pz / TILE + MH / 2);
        const overWater = !this.inBounds(gx, gy) || this.type[gx]?.[gy] === 'water';
        if (!overWater && !this._isExploredWorld(px, pz)) {
          if (sg.visible) {
            sg.visible = false;
            this._gullBodyInst.setMatrixAt(gi, _ZERO_MAT);
            this._gullWingInst.setMatrixAt(gi * 2, _ZERO_MAT);
            this._gullWingInst.setMatrixAt(gi * 2 + 1, _ZERO_MAT);
            this._gullTipInst.setMatrixAt(gi * 2, _ZERO_MAT);
            this._gullTipInst.setMatrixAt(gi * 2 + 1, _ZERO_MAT);
            gullDirty = true;
          }
          continue;
        }
        sg.visible = true;
        anyGull = true;
        gullDirty = true;
        const tTherm = this.time * 0.92 + u.ph;
        const liftWave = Math.sin(tTherm) * 0.52 + Math.sin(tTherm * 1.85 + 0.9) * 0.18;
        const dLift = Math.cos(tTherm) * 0.478 + Math.cos(tTherm * 1.85 + 0.9) * 0.306;
        const py = u.h + liftWave;
        sg.position.set(px, py, pz);
        const dlx = -Math.sin(a) * u.rx * dir;
        const dlz = Math.cos(a) * u.rz * dir;
        const vx = dlx * u.cosT - dlz * u.sinT;
        const vz = dlx * u.sinT + dlz * u.cosT;
        const spdSq = dlx * dlx + dlz * dlz + 0.001;
        const curv = (u.rx * u.rz) / (spdSq * Math.sqrt(spdSq));
        const turnK = curv / (curv + 0.45);
        const bank = clamp(0.14 + turnK * 0.34 + 0.055 * Math.sin(tTherm * 0.7), 0.14, 0.50);
        _WILD_DUMMY.position.set(px, py, pz);
        _WILD_DUMMY.rotation.set(clamp(-dLift * 0.15, -0.18, 0.18), Math.atan2(vx, vz), dir * bank, 'YXZ');
        _WILD_DUMMY.scale.setScalar(u.scale || 0.85);
        _WILD_DUMMY.updateMatrix();
        _WILD_BODY_MAT.copy(_WILD_DUMMY.matrix);
        this._gullBodyInst.setMatrixAt(gi, _WILD_BODY_MAT);
        const glideCycle = 0.5 + 0.5 * Math.sin(this.time * 0.92 + u.glideOffset);
        const flapAmp = glideCycle > 0.42 ? 0.46 * ((glideCycle - 0.42) / 0.58) : 0.04;
        const flap = 0.14 + Math.sin(this.time * u.flapFreq + u.ph) * flapAmp;
        _WILD_DUMMY.position.set(0.025, 0.01, 0.02);
        _WILD_DUMMY.rotation.set(0, 0, flap, 'XYZ');
        _WILD_DUMMY.scale.set(1, 1, 1);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        this._gullWingInst.setMatrixAt(gi * 2, _WILD_FINAL_MAT);
        this._gullTipInst.setMatrixAt(gi * 2, _WILD_FINAL_MAT);
        _WILD_DUMMY.position.set(-0.025, 0.01, 0.02);
        _WILD_DUMMY.rotation.set(0, 0, -flap, 'XYZ');
        _WILD_DUMMY.scale.set(-1, 1, 1);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        this._gullWingInst.setMatrixAt(gi * 2 + 1, _WILD_FINAL_MAT);
        this._gullTipInst.setMatrixAt(gi * 2 + 1, _WILD_FINAL_MAT);
      }
      this._gullBodyInst.visible = this._gullWingInst.visible = this._gullTipInst.visible = anyGull;
      if (gullDirty) {
        this._gullBodyInst.instanceMatrix.needsUpdate = true;
        this._gullWingInst.instanceMatrix.needsUpdate = true;
        this._gullTipInst.instanceMatrix.needsUpdate = true;
      }
    }
    if ((!isLowPerf || runLowSlow) && this.citadelDoves && this.citadelDoves.length && this._doveBodyInst) {
      const doveNight = (phDay < 0.16 || phDay > 0.88)
        ? 1
        : (phDay < 0.22 ? (0.22 - phDay) / 0.06 : (phDay > 0.82 ? (phDay - 0.82) / 0.06 : 0));
      const activeK = clamp(1 - doveNight, 0, 1);
      let anyDove = false;
      let doveDirty = false;
      for (let di = 0; di < this.citadelDoves.length; di++) {
        const dv = this.citadelDoves[di];
        const u = dv.userData;
        const expl = this.showcaseMode || !this.explored || !!(this.explored[u.tx]?.[u.ty]);
        const dx = u.cx - camFX, dz = u.cz - camFZ;
        if (!expl || activeK <= 0.02 || dx * dx + dz * dz > 1296) {
          if (dv.visible) {
            dv.visible = false;
            this._doveBodyInst.setMatrixAt(di, _ZERO_MAT);
            this._doveWingInst.setMatrixAt(di * 2, _ZERO_MAT);
            this._doveWingInst.setMatrixAt(di * 2 + 1, _ZERO_MAT);
            doveDirty = true;
          }
          continue;
        }
        dv.visible = true;
        anyDove = true;
        doveDirty = true;
        const dir = u.dir || 1;
        const a = this.time * u.sp * dir + u.ph;
        const radScale = 0.42 + 0.58 * activeK;
        const px = u.cx + Math.cos(a) * u.rx * radScale;
        const pz = u.cz + Math.sin(a) * u.rz * radScale;
        const tTherm = this.time * 1.18 + u.ph;
        const liftWave = (Math.sin(tTherm) * 0.30 + Math.sin(tTherm * 1.9 + 0.7) * 0.11) * activeK;
        const dLift = (Math.cos(tTherm) * 0.35 + Math.cos(tTherm * 1.9 + 0.7) * 0.25) * activeK;
        const py = u.baseY + u.hOff * (0.72 + 0.28 * activeK) + liftWave;
        dv.position.set(px, py, pz);
        const vx = -Math.sin(a) * u.rx * dir;
        const vz = Math.cos(a) * u.rz * dir;
        const spdSq = vx * vx + vz * vz + 0.001;
        const curvD = (u.rx * u.rz) / (spdSq * Math.sqrt(spdSq));
        const turnD = curvD / (curvD + 0.55);
        const bank = clamp(0.14 + turnD * 0.30 + 0.05 * Math.sin(tTherm * 0.8), 0.14, 0.46) * activeK;
        _WILD_DUMMY.position.set(px, py, pz);
        _WILD_DUMMY.rotation.set(clamp(-dLift * 0.14, -0.16, 0.16), Math.atan2(vx, vz), dir * bank, 'YXZ');
        _WILD_DUMMY.scale.setScalar(u.baseScale * (0.38 + 0.62 * activeK));
        _WILD_DUMMY.updateMatrix();
        _WILD_BODY_MAT.copy(_WILD_DUMMY.matrix);
        this._doveBodyInst.setMatrixAt(di, _WILD_BODY_MAT);
        const glideCycle = 0.5 + 0.5 * Math.sin(this.time * 1.05 + u.glideOffset);
        const flapAmp = glideCycle > 0.36 ? 0.50 * ((glideCycle - 0.36) / 0.64) : 0.05;
        const flap = 0.12 + Math.sin(this.time * u.flapFreq + u.ph) * flapAmp;
        _WILD_DUMMY.position.set(0.024, 0.012, 0.016);
        _WILD_DUMMY.rotation.set(0, 0, flap, 'XYZ');
        _WILD_DUMMY.scale.set(1, 1, 1);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        this._doveWingInst.setMatrixAt(di * 2, _WILD_FINAL_MAT);
        _WILD_DUMMY.position.set(-0.024, 0.012, 0.016);
        _WILD_DUMMY.rotation.set(0, 0, -flap, 'XYZ');
        _WILD_DUMMY.scale.set(-1, 1, 1);
        _WILD_DUMMY.updateMatrix();
        _WILD_FINAL_MAT.multiplyMatrices(_WILD_BODY_MAT, _WILD_DUMMY.matrix);
        this._doveWingInst.setMatrixAt(di * 2 + 1, _WILD_FINAL_MAT);
      }
      this._doveBodyInst.visible = this._doveWingInst.visible = anyDove;
      if (doveDirty) {
        this._doveBodyInst.instanceMatrix.needsUpdate = true;
        this._doveWingInst.instanceMatrix.needsUpdate = true;
      }
    }
    // 扬尘
    if (this.dustPool) {
      for (const d of this.dustPool) {
        if (!d.sp.visible) continue;
        d.life -= dt;
        if (d.life <= 0) { d.sp.visible = false; continue; }
        d.sp.position.y += dt * 0.5;
        d.sp.scale.setScalar(d.sp.scale.x + dt * 1.2);
        d.sp.material.opacity = d.life * 0.9;
      }
    }
    // Wave 9：池化英雄马蹄金尘步环更新（零每帧分配）
    if (this._stepRingPool) {
      for (const sr of this._stepRingPool) {
        if (!sr.mesh.visible) continue;
        sr.life -= dt;
        if (sr.life <= 0) { sr.mesh.visible = false; continue; }
        const k = 1 - sr.life / sr.maxLife;
        const easeOut = 1 - (1 - k) * (1 - k);
        sr.mesh.scale.setScalar(sr.startSc + (sr.endSc - sr.startSc) * easeOut);
        sr.mat.opacity = sr.baseOp * (1 - k) * (1 - k);
      }
    }
    // Wave 44：池化英雄荣耀爆发地面冲击波光环更新（零每帧分配）
    if (this._heroShockwavePool) {
      for (const hw of this._heroShockwavePool) {
        if (!hw.grp.visible) continue;
        hw.life -= dt;
        if (hw.life <= 0) { hw.grp.visible = false; continue; }
        const k = 1 - hw.life / hw.maxLife;
        const easeOut = 1 - Math.pow(1 - k, 2.4);
        hw.ring.scale.setScalar(0.65 + easeOut * 2.70);
        hw.ringMat.opacity = 0.96 * Math.pow(1 - k, 1.35);
        hw.disc.scale.setScalar(0.95 + easeOut * 1.70);
        hw.discMat.opacity = 0.62 * Math.sin(k * Math.PI);
      }
    }
    // Wave 46：池化镜头跳转 0.75s 鎏金罗盘落地聚焦脉冲更新（先收束锁定再柔光消散，零每帧分配）
    if (this._focusReticlePool) {
      for (const fr of this._focusReticlePool) {
        if (!fr.grp.visible) continue;
        fr.life -= dt;
        if (fr.life <= 0) { fr.grp.visible = false; continue; }
        const k = 1 - fr.life / fr.maxLife;
        const sc = k < 0.42
          ? (1.58 - (k / 0.42) * 0.72)
          : (0.86 + ((k - 0.42) / 0.58) * 0.58);
        fr.ring.scale.setScalar(sc);
        fr.ring.rotation.z = k * 0.95;
        fr.ringMat.opacity = clamp(Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.94, 0, 0.96);
        fr.disc.scale.setScalar(0.88 + k * 0.92);
        fr.discMat.opacity = clamp(Math.sin(k * Math.PI) * 0.50, 0, 0.54);
      }
    }
    // Wave 19：池化战术地面点击涟漪更新（外环敏捷扩散 + 内环聚焦锁定，零每帧分配）
    if (this._clickRipplePool) {
      for (const cr of this._clickRipplePool) {
        if (!cr.grp.visible) continue;
        cr.life -= dt;
        if (cr.life <= 0) { cr.grp.visible = false; continue; }
        const k = 1 - cr.life / cr.maxLife;
        const easeOut = 1 - Math.pow(1 - k, 2.2);
        cr.outer.scale.setScalar(0.42 + easeOut * 0.78);
        cr.outerMat.opacity = 0.92 * Math.pow(1 - k, 1.35);
        cr.inner.scale.setScalar(1.08 - easeOut * 0.72);
        cr.innerMat.opacity = 0.86 * (1 - k);
      }
    }
    // Wave 20：池化大地图胜利庆典爆发更新（扩散金环 + 双升腾冠冕环 + 柔光圣柱 + 8 枚螺旋星屑，零每帧分配）
    if (this._celebrationPool) {
      for (const cb of this._celebrationPool) {
        if (!cb.grp.visible) continue;
        cb.life -= dt;
        if (cb.life <= 0) { cb.grp.visible = false; continue; }
        const k = 1 - cb.life / cb.maxLife;
        const ease = 1 - Math.pow(1 - k, 2.2);
        cb.groundRing.scale.setScalar(0.55 + ease * 1.65);
        cb.groundMat.opacity = 0.94 * Math.pow(1 - k, 1.35);
        cb.glowDisc.scale.setScalar(0.85 + ease * 1.35);
        cb.discMat.opacity = 0.72 * Math.sin(k * Math.PI) * (1 - k * 0.25);
        cb.ascendRing1.scale.setScalar(0.65 + ease * 1.25);
        cb.ascendRing1.position.y = 0.08 + ease * 2.55;
        cb.ring1Mat.opacity = 0.90 * Math.pow(1 - k, 1.25);
        const k2 = clamp((k - 0.12) / 0.88, 0, 1);
        const ease2 = 1 - Math.pow(1 - k2, 2.0);
        cb.ascendRing2.scale.setScalar(0.48 + ease2 * 1.08);
        cb.ascendRing2.position.y = 0.12 + ease2 * 3.35;
        cb.ring2Mat.opacity = k2 > 0 ? (0.84 * Math.sin(k2 * Math.PI)) : 0;
        const beamEnv = Math.sin(Math.min(1, k * 1.15) * Math.PI);
        const bm = cb.beamMul || 1.0;
        const sm = cb.spinMul || 1.0;
        cb.beam.scale.set(0.85 + ease * 0.48, (0.45 + ease * 0.85) * bm, 0.85 + ease * 0.48);
        cb.beamMat.opacity = 0.56 * beamEnv * (1 - k * 0.35);
        cb.sparkMat.opacity = 0.95 * (1 - k * k);
        if (cb.sparkMat2) cb.sparkMat2.opacity = cb.sparkMat.opacity;
        for (const sp of cb.sparks) {
          const ang = sp.ang0 + k * sp.spin * sm;
          const r = 0.32 + ease * sp.rad;
          sp.mesh.position.set(Math.cos(ang) * r, 0.18 + ease * sp.rise * bm, Math.sin(ang) * r);
          sp.mesh.rotation.y = ang * 1.6;
          sp.mesh.rotation.x = k * 5.0;
          sp.mesh.scale.setScalar(Math.max(0.15, 1.05 * (1 - k * 0.65)));
        }
      }
    }
    // Wave 21：池化生态着色英雄马蹄扬尘更新（零每帧分配）
    if (this._stepDustPool) {
      for (const sd of this._stepDustPool) {
        if (!sd.mesh.visible) continue;
        sd.life -= dt;
        if (sd.life <= 0) { sd.mesh.visible = false; continue; }
        const k = 1 - sd.life / sd.maxLife;
        const easeOut = 1 - (1 - k) * (1 - k);
        sd.mesh.position.x += sd.vx * dt;
        sd.mesh.position.y += sd.vy * dt * (1 - k * 0.45);
        sd.mesh.position.z += sd.vz * dt;
        sd.mesh.scale.setScalar(sd.startSc + (sd.endSc - sd.startSc) * easeOut);
        sd.mat.opacity = sd.baseOp * Math.pow(1 - k, 1.35) * Math.min(1, k * 6.0);
      }
    }
    // Wave 23：池化占领纪念碑级垂直胜利光柱与地面符文闪烁更新（零每帧分配）
    if (this._capturePool) {
      for (const cp of this._capturePool) {
        if (!cp.grp.visible) continue;
        cp.life -= dt;
        if (cp.life <= 0) { cp.grp.visible = false; continue; }
        const k = 1 - cp.life / cp.maxLife;
        const ease = 1 - Math.pow(1 - k, 2.2);
        cp.outer.scale.setScalar(0.58 + ease * 1.48);
        cp.outerMat.opacity = 0.92 * Math.pow(1 - k, 1.35);
        cp.disc.scale.setScalar(0.76 + ease * 1.25);
        cp.discMat.opacity = 0.72 * Math.sin(k * Math.PI) * (1 - k * 0.25);
        const k2 = clamp((k - 0.10) / 0.90, 0, 1);
        const ease2 = 1 - Math.pow(1 - k2, 2.0);
        cp.inner.scale.setScalar(0.45 + ease2 * 1.12);
        cp.inner.position.y = 0.10 + ease2 * 2.45;
        cp.innerMat.opacity = k2 > 0 ? (0.82 * Math.sin(k2 * Math.PI)) : 0;
        const spireEnv = Math.sin(Math.min(1, k * 1.18) * Math.PI);
        cp.spire.scale.set(0.56 + ease * 0.42, 0.38 + ease * 0.88, 0.56 + ease * 0.42);
        cp.spireMat.opacity = 0.64 * spireEnv * (1 - k * 0.32);
      }
    }
    // Wave 32：3 槽池化星界传送/次元之门离抵双环星芒涟漪更新（顺逆旋展青紫双涡环 + 6 枚螺旋直上星辉，零每帧分配）
    if (this._portalRipplePool) {
      for (const pr of this._portalRipplePool) {
        if (!pr.grp.visible) continue;
        pr.life -= dt;
        if (pr.life <= 0) { pr.grp.visible = false; continue; }
        const k = 1 - pr.life / pr.maxLife;
        const ease = 1 - Math.pow(1 - k, 2.25);
        // 1) 外圈青波涡环：地面顺时针扩散并微浮
        pr.cyanRing.scale.setScalar(0.52 + ease * 2.18);
        pr.cyanRing.position.y = 0.04 + ease * 0.42;
        pr.cyanRing.rotation.z = k * Math.PI * 1.8;
        pr.cyanMat.opacity = 0.90 * Math.pow(1 - k, 1.35);
        // 2) 对向扩散神秘紫晶涡环：逆时针旋升形成青紫双旋视觉层次
        const kv = clamp((k - 0.06) / 0.94, 0, 1);
        const easeV = 1 - Math.pow(1 - kv, 2.0);
        pr.violetRing.scale.setScalar(0.46 + easeV * 1.56);
        pr.violetRing.position.y = 0.10 + easeV * 1.95;
        pr.violetRing.rotation.y = -kv * Math.PI * 2.4;
        pr.violetMat.opacity = kv > 0 ? (0.86 * Math.sin(kv * Math.PI) * (1 - kv * 0.25)) : 0;
        // 3) 内核星辉螺旋环：高位迅速升腾收敛消散
        const kc = clamp((k - 0.14) / 0.86, 0, 1);
        const easeC = 1 - Math.pow(1 - kc, 1.85);
        pr.coreRing.scale.setScalar(0.38 + easeC * 1.08);
        pr.coreRing.position.y = 0.14 + easeC * 2.65;
        pr.coreRing.rotation.z = kc * Math.PI * 2.2;
        pr.coreMat.opacity = kc > 0 ? (0.82 * Math.sin(kc * Math.PI)) : 0;
        // 4) 地面柔和青紫星界光池
        pr.pool.scale.setScalar(0.75 + ease * 1.55);
        pr.poolMat.opacity = 0.72 * Math.sin(k * Math.PI) * (1 - k * 0.30);
        // 5) 6 枚盘旋升腾青紫星芒微晶
        const spFade = Math.sin(Math.min(1, k * 1.08) * Math.PI) * (1 - k * 0.35);
        for (let si = 0; si < pr.sparks.length; si++) {
          const sp = pr.sparks[si];
          const ang = sp.ang0 + sp.dir * k * Math.PI * 2.2;
          const r = 0.34 + ease * sp.rad;
          sp.mesh.position.set(Math.cos(ang) * r, 0.14 + ease * sp.maxY, Math.sin(ang) * r);
          sp.mesh.rotation.y = ang * 1.6;
          sp.mesh.rotation.x = k * Math.PI * 3.0;
          sp.mesh.scale.setScalar(0.88 * (1 - k * 0.45));
          sp.mat.opacity = 0.94 * spFade;
        }
      }
    }
    // Wave 33：4 槽池化大地图资源/宝箱/神器拾取星爆光环与 5 枚升腾微晶更新（零每帧分配）
    if (this._pickupSparklePool) {
      for (const pk of this._pickupSparklePool) {
        if (!pk.grp.visible) continue;
        pk.life -= dt;
        if (pk.life <= 0) { pk.grp.visible = false; continue; }
        const k = 1 - pk.life / pk.maxLife;
        const ease = 1 - Math.pow(1 - k, 2.35);
        pk.ring.scale.setScalar(0.32 + ease * 0.92);
        pk.ring.position.y = 0.05 + ease * 0.36;
        pk.ring.rotation.y = k * Math.PI * 1.6;
        pk.ringMat.opacity = 0.94 * Math.pow(1 - k, 1.35);
        pk.disc.scale.setScalar(0.56 + ease * 0.85);
        pk.discMat.opacity = 0.78 * Math.sin(k * Math.PI) * (1 - k * 0.30);
        const mFade = Math.sin(Math.min(1, k * 1.15) * Math.PI) * (1 - k * 0.35);
        for (let mi = 0; mi < pk.motes.length; mi++) {
          const m = pk.motes[mi];
          const ang = m.ang0 + k * Math.PI * 1.1;
          const r = 0.16 + ease * m.rad;
          m.mesh.position.set(Math.cos(ang) * r, 0.14 + ease * m.maxY, Math.sin(ang) * r);
          m.mesh.rotation.y = ang * 1.8;
          m.mesh.rotation.x = k * Math.PI * 3.4;
          m.mesh.scale.setScalar(0.84 * (1 - k * 0.50));
          m.mat.opacity = 0.96 * mFade;
        }
      }
    }
    // Wave 23：单批次 InstancedMesh 黄昏/夜间城堡壁炉火星更新（16 -> 1 Mesh，零每帧分配 + 距离剔除）
    if (this._castleSparkInst && this._castleSparkPool && this._castleSparkPool.length && this._castleSparkEmitters && this._castleSparkEmitters.length) {
      const sparkGlow = clamp(this._duskGlow ?? 0, 0, 1);
      const cInst = this._castleSparkInst;
      if (sparkGlow <= 0.04) {
        cInst.visible = false;
      } else {
        const ems = this._castleSparkEmitters;
        let anyCS = false;
        for (let ci = 0; ci < this._castleSparkPool.length; ci++) {
          const sp = this._castleSparkPool[ci];
          const em = ems[sp.emIdx];
          const expl = this.showcaseMode || !this.explored || !!(this.explored[em.tx]?.[em.ty]);
          const dx = em.x - camFX, dz = em.z - camFZ;
          if (!expl || dx * dx + dz * dz > 1296) {
            cInst.setMatrixAt(sp.idx, _ZERO_MAT);
            continue;
          }
          anyCS = true;
          const p = (this.time * sp.speed + sp.phase0) % 1;
          const swayX = Math.sin(this.time * 2.1 + sp.seed + p * 4.5) * (0.12 + p * sp.swirlR);
          const swayZ = Math.cos(this.time * 1.8 + sp.seed + p * 4.1) * (0.12 + p * sp.swirlR);
          const twinkle = 0.68 + 0.32 * Math.sin(this.time * 8.5 + sp.seed * 3.0);
          const sc = (0.18 + 0.14 * Math.sin(p * Math.PI)) * (0.85 + 0.30 * twinkle);
          _BOAT_DUMMY.position.set(em.x + swayX, em.y + p * em.riseH, em.z + swayZ);
          _BOAT_DUMMY.rotation.set(0.65, 0, 0);
          _BOAT_DUMMY.scale.setScalar(sc);
          _BOAT_DUMMY.updateMatrix();
          cInst.setMatrixAt(sp.idx, _BOAT_DUMMY.matrix);
        }
        cInst.visible = anyCS;
        if (anyCS) {
          cInst.material.opacity = clamp(sparkGlow * 0.86, 0, 0.92);
          cInst.instanceMatrix.needsUpdate = true;
        }
      }
    }
    // Wave 29：单批次 InstancedMesh 星界传送门旋升星屑更新（8 -> 1 Mesh，零每帧分配 + 距离剔除）
    if (this._portalSparkInst && this._portalSparkPool && this._portalSparkPool.length && this._portalSparkEmitters && this._portalSparkEmitters.length) {
      const pInst = this._portalSparkInst;
      const pEms = this._portalSparkEmitters;
      let anyPS = false;
      for (let pi = 0; pi < this._portalSparkPool.length; pi++) {
        const sp = this._portalSparkPool[pi];
        const em = pEms[sp.emIdx];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[em.tx]?.[em.ty]);
        const dx = em.x - camFX, dz = em.z - camFZ;
        if (!expl || dx * dx + dz * dz > 1296) {
          pInst.setMatrixAt(sp.idx, _ZERO_MAT);
          continue;
        }
        anyPS = true;
        const p = (this.time * sp.speed + sp.phase0) % 1;
        const ang = this.time * sp.angSpeed + sp.seed + p * 3.6;
        const rad = sp.orbitR * (1.0 - p * 0.16);
        const tw = 0.78 + 0.22 * Math.sin(this.time * 6.8 + sp.seed * 2.5);
        _BOAT_DUMMY.position.set(em.x + Math.cos(ang) * rad, em.y + p * sp.riseH, em.z + Math.sin(ang) * rad);
        _BOAT_DUMMY.rotation.set(0.68, 0, 0);
        _BOAT_DUMMY.scale.setScalar((0.34 + 0.22 * Math.sin(p * Math.PI)) * tw);
        _BOAT_DUMMY.updateMatrix();
        pInst.setMatrixAt(sp.idx, _BOAT_DUMMY.matrix);
      }
      pInst.visible = anyPS;
      if (anyPS) pInst.instanceMatrix.needsUpdate = true;
    }
    // 生态自适应环境微粒与神圣圣柱共用的昼夜权重（0=白昼，duskAmt 峰值于黄昏/黎明，nightAmt 峰值于深夜）+ 镜头环绕视差微光
    const nightAmt = duskSimple;
    const duskPeak = (phDay > 0.68 && phDay < 0.92) ? Math.sin(((phDay - 0.68) / 0.24) * Math.PI) : 0;
    const dawnPeak = (phDay > 0.14 && phDay < 0.32) ? Math.sin(((phDay - 0.14) / 0.18) * Math.PI) : 0;
    const duskAmt = clamp(Math.max(duskPeak, dawnPeak * 0.78), 0, 1);
    const orbitFocus = (gRef?.getCamTarget?.()) || this.heroMesh?.position || _ZERO_XZ;
    let camAzim = this._lastCamAzim || 0;
    let orbitBoost = 0;
    if (liveCamPos) {
      const az = Math.atan2(liveCamPos.x - orbitFocus.x, liveCamPos.z - orbitFocus.z);
      if (Number.isFinite(az)) {
        if (this._hasCamAzim) {
          let dAz = az - this._lastCamAzim;
          while (dAz > Math.PI) dAz -= Math.PI * 2;
          while (dAz < -Math.PI) dAz += Math.PI * 2;
          orbitBoost = clamp((Math.abs(dAz) / Math.max(0.008, dt)) * 0.14, 0, 0.24);
        }
        this._lastCamAzim = az;
        this.camAngle = az;
        this._hasCamAzim = true;
        camAzim = az;
      }
    } else {
      this.camAngle = camAzim;
    }
    this._camOrbitGlint = THREE.MathUtils.lerp(this._camOrbitGlint || 0, orbitBoost, Math.min(1, dt * 6.5));
    const parallaxGlint = 0.92 + 0.10 * Math.cos(camAzim * 2.0 + this.time * 0.45) + this._camOrbitGlint;
    // Wave 53：午夜穹顶星辉 -> 浅海湾银月星芒 -> 港湾码头/灯塔水面灯影三层星海共振（白昼严格恒等 1.0，午夜随镜头环绕呼吸流光，零每帧分配与 +0/+0 GPU）
    const nightResW = clamp(this._nightStarK ?? 0, 0, 1);
    const starCadence = 0.5 + 0.5 * Math.sin(this.time * 1.45 + camAzim * 1.35);
    const orbitShimmer = clamp(0.88 + 0.18 * starCadence + (this._camOrbitGlint || 0) * 0.68, 0.84, 1.24);
    const shimmerRes = 1.0 + (orbitShimmer - 1.0) * nightResW;
    let starsSynced = false, coveGlintSynced = false, pierReflSynced = false;
    if (this.stars?.material?.uniforms?.uShimmerRes) {
      this.stars.material.uniforms.uShimmerRes.value = shimmerRes;
      this.stars.material.uniforms.uCamAzim.value = camAzim;
      starsSynced = true;
    }
    if (this._coveGlintMat?.uniforms?.uShimmerRes) {
      this._coveGlintMat.uniforms.uShimmerRes.value = shimmerRes;
      this._coveGlintMat.uniforms.uCamAzim.value = camAzim;
      coveGlintSynced = true;
    }
    if (this._waterReflMat?.uniforms?.uShimmerRes) {
      this._waterReflMat.uniforms.uShimmerRes.value = shimmerRes;
      this._waterReflMat.uniforms.uCamAzim.value = camAzim;
      pierReflSynced = true;
    }
    if (this._snowGlintMat?.uniforms?.uCamAzim) {
      this._snowGlintMat.uniforms.uCamAzim.value = camAzim;
    }
    if (!this._starSeaResonance) {
      this._starSeaResonance = { active: false, nightK: 0, camAzim: 0, starCadence: 0.5, shimmerRes: 1, starsSynced: false, coveGlintSynced: false, pierReflSynced: false };
    }
    this._starSeaResonance.active = nightResW > 0.6;
    this._starSeaResonance.nightK = round3(nightResW);
    this._starSeaResonance.camAzim = round3(camAzim);
    this._starSeaResonance.starCadence = round3(starCadence);
    this._starSeaResonance.shimmerRes = round4(shimmerRes);
    this._starSeaResonance.starsSynced = starsSynced;
    this._starSeaResonance.coveGlintSynced = coveGlintSynced;
    this._starSeaResonance.pierReflSynced = pierReflSynced;
    if (this._atmoHarmony) {
      this._atmoHarmony.phase = nightAmt > 0.6 ? 'night' : (duskAmt > 0.28 ? 'dusk' : 'noon');
      this._atmoHarmony.duskAmt = round3(duskAmt);
      this._atmoHarmony.nightAmt = round3(nightAmt);
      this._atmoHarmony.camAzim = round3(camAzim);
      this._atmoHarmony.parallaxGlint = round3(parallaxGlint);
      this._atmoHarmony.shaftCount = this._sacredLightShafts ? this._sacredLightShafts.length : 0;
    }
    // Wave 24/42：神圣地标斜射体积日光/晚霞/月光圣柱单批次更新（未探索严格 0 显露，perf-low 下隐藏跳过）
    if (!isLowPerf && this._sacredLightShafts && this._sacredLightShafts.length && this._sacredShaftInst && this._sacredShaftMat) {
      let anyShaft = false;
      let dirtyShaft = false;
      for (let si = 0; si < this._sacredLightShafts.length; si++) {
        const sh = this._sacredLightShafts[si];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[sh.tx]?.[sh.ty]);
        if (expl) anyShaft = true;
        if (sh._shown !== expl) {
          sh._shown = expl;
          this._sacredShaftInst.setMatrixAt(si, expl ? sh.baseMat : _ZERO_MAT);
          dirtyShaft = true;
        }
      }
      this._sacredShaftInst.visible = anyShaft;
      if (dirtyShaft) this._sacredShaftInst.instanceMatrix.needsUpdate = true;
      if (anyShaft) {
        const u = this._sacredShaftMat.uniforms;
        u.uTime.value = shaderTime;
        u.uDuskAmt.value = duskAmt;
        u.uNightAmt.value = nightAmt;
        u.uCamAzim.value = camAzim;
        u.uParallaxGlint.value = parallaxGlint;
      }
    }
    // Wave 25：临水石拱桥墩下淡青水流微光更新（零每帧分配）
    if (!isLowPerf && this._bridgeCurrentMat?.uniforms) {
      this._bridgeCurrentMat.uniforms.uTime.value = shaderTime;
      this._bridgeCurrentMat.uniforms.uNightAmt.value = nightAmt;
    }
    if (!isLowPerf && this.weatherPoints) {
      const focus = (camera && camera.position)
        || (gRef?.getCamTarget?.())
        || this.heroMesh?.position
        || _ZERO_XZ;
      let nearBossLair = false;
      if (this.bossPos) {
        const bwx = (this.bossPos.x - MW / 2 + 0.5) * TILE;
        const bwz = (this.bossPos.y - MH / 2 + 0.5) * TILE;
        const bossExpl = this.showcaseMode || !this.explored || !!(this.explored[this.bossPos.x]?.[this.bossPos.y]);
        if (bossExpl && Math.hypot(focus.x - bwx, focus.z - bwz) < 22) nearBossLair = true;
      }
      const activeMode = (this.weatherMode === 'embers' || nearBossLair)
        ? 'embers'
        : this.weatherMode;
      this._activeParticleBiome = (nightAmt > 0.38 && activeMode === 'pollen') ? 'fireflies' : activeMode;
      const mat = this.weatherPoints.material;
      const lerpK = Math.min(1, dt * 3.5);
      const pollenNightScale = Math.max(0.05, 1 - nightAmt * 0.92);
      if (activeMode === 'embers') {
        _PARTICLE_COL_TARGET.setHex(nightAmt > 0.35 ? 0xff6222 : 0xff8232);
        mat.size = THREE.MathUtils.lerp(mat.size, 0.36, lerpK);
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.72 + nightAmt * 0.14, lerpK);
        mat.blending = THREE.AdditiveBlending;
      } else if (activeMode === 'snow') {
        _PARTICLE_COL_TARGET.setHex(0xdff3ff);
        mat.size = THREE.MathUtils.lerp(mat.size, 0.33, lerpK);
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.62 * (1 - nightAmt * 0.36), lerpK);
        mat.blending = THREE.NormalBlending;
      } else {
        const pollenHex = this._weekTintDayHex ?? (this.scenario === 'skirmish' ? 0xe4f59a : 0xffe899);
        _PARTICLE_COL_TARGET.setHex(pollenHex);
        if (duskAmt > 0.05 && nightAmt < 0.75) {
          this._cA.setHex(0xffb878);
          _PARTICLE_COL_TARGET.lerp(this._cA, duskAmt * 0.58);
        }
        mat.size = THREE.MathUtils.lerp(mat.size, 0.26, lerpK);
        const glintMul = clamp(0.92 + (parallaxGlint - 0.92) * 0.55, 0.88, 1.16);
        mat.opacity = THREE.MathUtils.lerp(mat.opacity, 0.44 * pollenNightScale * glintMul, Math.min(1, dt * 6.5));
        mat.blending = THREE.AdditiveBlending;
      }
      mat.color.lerp(_PARTICLE_COL_TARGET, lerpK);

      const pos = this.weatherPoints.geometry.attributes.position;
      const arr = pos.array;
      const seeds = this.weatherPoints.userData.seeds;
      const ys = this.weatherPoints.userData.ys;
      const n = seeds.length;
      const boxR = 24;
      const span = boxR * 2;
      let anyWeather = false;
      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        const ph = seeds[i];
        let ly = ys ? ys[i] : arr[i3 + 1];
        if (activeMode === 'embers') {
          arr[i3] += Math.sin(this.time * 1.5 + ph) * dt * 0.72;
          ly += dt * (1.20 + (i % 5) * 0.16);
          arr[i3 + 2] += Math.cos(this.time * 1.2 + ph) * dt * 0.62;
          if (ly > 8.6) ly = 0.8;
        } else if (activeMode === 'snow') {
          arr[i3] += (0.55 + Math.sin(this.time * 1.2 + ph) * 0.45) * dt;
          ly -= dt * (0.95 + (i % 4) * 0.14);
          arr[i3 + 2] += Math.cos(this.time * 0.9 + ph) * dt * 0.35;
          if (ly < 0.9) ly = 9.2;
        } else {
          arr[i3] += (0.26 + Math.sin(this.time * 0.85 + ph) * 0.44) * dt;
          ly += Math.sin(this.time * 1.35 + ph * 2.0) * dt * 0.24;
          arr[i3 + 2] += Math.cos(this.time * 0.72 + ph) * dt * 0.42;
          if (ly > 5.4) ly -= dt * 1.5;
          if (ly < 0.9) ly = 4.6;
        }
        const dx = arr[i3] - focus.x;
        const dz = arr[i3 + 2] - focus.z;
        if (dx > boxR) arr[i3] -= span;
        else if (dx < -boxR) arr[i3] += span;
        if (dz > boxR) arr[i3 + 2] -= span;
        else if (dz < -boxR) arr[i3 + 2] += span;
        if (ys) ys[i] = ly;
        const wtx = Math.floor(arr[i3] / TILE + MW / 2);
        const wty = Math.floor(arr[i3 + 2] / TILE + MH / 2);
        const onLand = this.inBounds(wtx, wty) && this.type[wtx][wty] !== 'water' &&
          (this.showcaseMode || !this.explored || !!(this.explored[wtx]?.[wty]));
        arr[i3 + 1] = onLand ? ly : -30;
        if (onLand) anyWeather = true;
      }
      if (anyWeather || this.weatherPoints._hadVis) {
        this.weatherPoints.visible = anyWeather;
        this.weatherPoints._hadVis = anyWeather;
        pos.needsUpdate = true;
      }
    }
    // Wave 11：昼夜草甸暖阳花粉 / 林间脉动萤火虫微粒池更新（30Hz 省上传 + 零可见跳过上传 + perf-low 隐藏跳过）
    if (!isLowPerf && this.fireflies && (runHalfRate || !this.fireflies._initDone)) {
      this.fireflies._initDone = true;
      const fMat = this.fireflies.material;
      if (fMat?.uniforms) {
        fMat.uniforms.uTime.value = shaderTime;
        fMat.uniforms.uNightAmt.value = nightAmt;
      }
      const fPos = this.fireflies.geometry.attributes.position;
      const fAlpha = this.fireflies.geometry.attributes.aAlpha;
      const arr = fPos.array;
      const aArr = fAlpha.array;
      const base = this.fireflies.userData.base;
      const seeds = this.fireflies.userData.ph;
      const kinds = this.fireflies.userData.kind;
      const tileOf = this.fireflies.userData.tileOf;
      let anyFf = false;
      for (let fi = 0; fi < seeds.length; fi++) {
        const i3 = fi * 3, sp = seeds[fi];
        const expl = !tileOf || this.showcaseMode || !this.explored
          || !!(this.explored[tileOf[fi * 2]]?.[tileOf[fi * 2 + 1]]);
        if (!expl) {
          arr[i3 + 1] = -30;
          aArr[fi] = 0;
          continue;
        }
        anyFf = true;
        const isWood = kinds && kinds[fi] > 0.5;
        const driftSp = isWood ? 1.05 : 0.78;
        arr[i3] = base[i3] + Math.sin(this.time * driftSp + sp) * 0.48;
        arr[i3 + 1] = base[i3 + 1] + Math.sin(this.time * (driftSp + 0.55) + sp * 1.4) * 0.28;
        arr[i3 + 2] = base[i3 + 2] + Math.cos(this.time * (driftSp - 0.12) + sp) * 0.48;
        aArr[fi] = isWood ? (0.55 + nightAmt * 0.45) : (0.85 - nightAmt * 0.22);
      }
      if (anyFf || this.fireflies._hadVis) {
        this.fireflies.visible = anyFf;
        this.fireflies._hadVis = anyFf;
        fPos.needsUpdate = true;
        fAlpha.needsUpdate = true;
      }
    }
    // Wave 8：池化烟囱与矿炉升腾炊烟微粒更新（30Hz + 零可见跳过上传 + perf-low 隐藏跳过）
    if (!isLowPerf && this._smokePoints && this._smokeEmitters && this._smokeEmitters.length && (runHalfRate || !this._smokePoints._initDone)) {
      this._smokePoints._initDone = true;
      const geo = this._smokePoints.geometry;
      const posAttr = geo.attributes.position;
      const sizeAttr = geo.attributes.aSize;
      const alphaAttr = geo.attributes.aAlpha;
      const pArr = posAttr.array;
      const sArr = sizeAttr.array;
      const aArr = alphaAttr.array;
      const meta = this._smokePoints.userData.meta;
      const ems = this._smokeEmitters;
      const dayDim = 1.0 - nightAmt * 0.35;
      let anySmoke = false;
      for (let si = 0; si < meta.length; si++) {
        const m = meta[si];
        const em = ems[m.emIdx];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[em.tx]?.[em.ty]);
        const i3 = si * 3;
        if (!expl) {
          pArr[i3 + 1] = -30;
          aArr[si] = 0;
          continue;
        }
        anySmoke = true;
        const p = (this.time * m.speed + m.phase0) % 1;
        const sway = Math.sin(this.time * 1.35 + m.seed + p * 3.8) * (0.10 + p * 0.22);
        const swayZ = Math.cos(this.time * 1.05 + m.seed + p * 3.2) * (0.08 + p * 0.18);
        const windDrift = p * (0.62 + m.driftX * 0.35);
        pArr[i3] = em.x + windDrift * windDirX + sway;
        pArr[i3 + 1] = em.y + p * em.riseH;
        pArr[i3 + 2] = em.z + windDrift * windDirZ + p * m.driftZ * 0.35 + swayZ;
        sArr[si] = 0.42 + p * 0.85;
        aArr[si] = Math.sin(p * Math.PI) * em.maxAlpha * dayDim;
      }
      if (anySmoke || this._smokePoints._hadVis) {
        this._smokePoints.visible = anySmoke;
        this._smokePoints._hadVis = anySmoke;
        posAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
      }
    }
    // Wave 9：池化高山云雾微粒更新（30Hz + 零可见跳过上传 + perf-low 隐藏跳过）
    if (!isLowPerf && this._mountainMistPoints && (runHalfRate || !this._mountainMistPoints._initDone)) {
      this._mountainMistPoints._initDone = true;
      const geo = this._mountainMistPoints.geometry;
      const posAttr = geo.attributes.position;
      const sizeAttr = geo.attributes.aSize;
      const alphaAttr = geo.attributes.aAlpha;
      const pArr = posAttr.array;
      const sArr = sizeAttr.array;
      const aArr = alphaAttr.array;
      const meta = this._mountainMistPoints.userData.meta;
      const mistScale = this._valleyMistAlphaScale ?? (1.0 - nightAmt * 0.28);
      let mistVisCnt = 0;
      for (let mi = 0; mi < meta.length; mi++) {
        const m = meta[mi];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[m.tx]?.[m.ty]);
        const i3 = mi * 3;
        if (!expl) {
          pArr[i3 + 1] = -30;
          aArr[mi] = 0;
          continue;
        }
        mistVisCnt++;
        const ang = this.time * m.speed + m.phase;
        pArr[i3] = m.cx + Math.cos(ang) * m.rx;
        pArr[i3 + 1] = clamp(m.cy + Math.sin(ang * 0.72 + m.phase) * 0.24, 2.40, 4.20);
        pArr[i3 + 2] = m.cz + Math.sin(ang) * m.rz;
        const breathe = 0.76 + 0.24 * Math.sin(this.time * 0.48 + m.phase * 1.3);
        sArr[mi] = m.baseSize * (0.92 + 0.14 * breathe);
        aArr[mi] = clamp(m.maxAlpha * breathe * mistScale, 0, 0.42);
      }
      if (this._valleyMistSync) this._valleyMistSync.mistActiveCount = mistVisCnt;
      const anyMist = mistVisCnt > 0;
      if (anyMist || this._mountainMistPoints._hadVis) {
        this._mountainMistPoints.visible = anyMist;
        this._mountainMistPoints._hadVis = anyMist;
        posAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
      }
    }
    // Wave 18：池化高山雪脊霜晶飘雪微粒更新（30Hz + 零可见跳过上传 + perf-low 隐藏跳过）
    if (!isLowPerf && this._alpineSnowPoints && (runHalfRate || !this._alpineSnowPoints._initDone)) {
      this._alpineSnowPoints._initDone = true;
      const geo = this._alpineSnowPoints.geometry;
      const posAttr = geo.attributes.position;
      const sizeAttr = geo.attributes.aSize;
      const alphaAttr = geo.attributes.aAlpha;
      const pArr = posAttr.array;
      const sArr = sizeAttr.array;
      const aArr = alphaAttr.array;
      const meta = this._alpineSnowPoints.userData.meta;
      const nightDim = 1.0 - nightAmt * 0.34;
      let anySnow = false;
      for (let si = 0; si < meta.length; si++) {
        const m = meta[si];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[m.tx]?.[m.ty]);
        const i3 = si * 3;
        if (!expl) {
          pArr[i3 + 1] = -30;
          aArr[si] = 0;
          continue;
        }
        anySnow = true;
        const cyc = (this.time * m.speed + m.phase) % 1;
        const gust = this.time * 1.45 + si * 1.9;
        pArr[i3] = m.cx + (cyc - 0.5) * m.driftR * 1.8 + Math.sin(gust) * 0.25;
        pArr[i3 + 1] = m.baseY + 0.95 - cyc * 1.35 + Math.cos(gust * 0.8) * 0.14;
        pArr[i3 + 2] = m.cz + Math.cos(gust * 0.7) * m.driftR * 0.55;
        const glint = 0.70 + 0.30 * Math.sin(this.time * 3.8 + si * 2.3);
        sArr[si] = m.baseSize * (0.85 + 0.25 * glint);
        aArr[si] = clamp(m.maxAlpha * Math.sin(cyc * Math.PI) * glint * nightDim, 0, 0.78);
      }
      if (anySnow || this._alpineSnowPoints._hadVis) {
        this._alpineSnowPoints.visible = anySnow;
        this._alpineSnowPoints._hadVis = anySnow;
        posAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
      }
    }
    // Wave 14：池化东北火山龙域余烬喷口火花微粒更新（30Hz + 零可见跳过上传 + perf-low 隐藏跳过）
    if (!isLowPerf && this._volcanicVentPoints && (runHalfRate || !this._volcanicVentPoints._initDone)) {
      this._volcanicVentPoints._initDone = true;
      const geo = this._volcanicVentPoints.geometry;
      const posAttr = geo.attributes.position;
      const sizeAttr = geo.attributes.aSize;
      const alphaAttr = geo.attributes.aAlpha;
      const pArr = posAttr.array;
      const sArr = sizeAttr.array;
      const aArr = alphaAttr.array;
      const meta = this._volcanicVentPoints.userData.meta;
      const duskBoost = 0.72 + (this._duskGlow ?? 0) * 0.78;
      let anyVent = false;
      for (let vi = 0; vi < meta.length; vi++) {
        const m = meta[vi];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[m.tx]?.[m.ty]);
        const i3 = vi * 3;
        if (!expl) {
          pArr[i3 + 1] = -30;
          aArr[vi] = 0;
          continue;
        }
        anyVent = true;
        const cyc = (this.time * m.speed + m.phase) % 1;
        const swirl = this.time * (m.isPlume ? 1.1 : 2.6) + vi * 1.3;
        pArr[i3] = m.cx + Math.cos(swirl) * m.swirlR * (0.35 + cyc * 0.85);
        pArr[i3 + 1] = m.baseY + cyc * m.rise;
        pArr[i3 + 2] = m.cz + Math.sin(swirl) * m.swirlR * (0.35 + cyc * 0.85);
        const env = Math.sin(cyc * Math.PI);
        sArr[vi] = m.baseSize * (m.isPlume ? (0.85 + cyc * 0.75) : (1.15 - cyc * 0.45));
        aArr[vi] = clamp(m.maxAlpha * env * duskBoost, 0, 0.96);
      }
      if (anyVent || this._volcanicVentPoints._hadVis) {
        this._volcanicVentPoints.visible = anyVent;
        this._volcanicVentPoints._hadVis = anyVent;
        posAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
      }
    }
    // Wave 16：池化林荫落叶与日光微斑更新（30Hz + 零可见跳过上传 + perf-low 隐藏跳过）
    if (!isLowPerf && this._woodlandLeafPoints && (runHalfRate || !this._woodlandLeafPoints._initDone)) {
      this._woodlandLeafPoints._initDone = true;
      const geo = this._woodlandLeafPoints.geometry;
      const posAttr = geo.attributes.position;
      const sizeAttr = geo.attributes.aSize;
      const alphaAttr = geo.attributes.aAlpha;
      const rotAttr = geo.attributes.aRot;
      const pArr = posAttr.array;
      const sArr = sizeAttr.array;
      const aArr = alphaAttr.array;
      const rArr = rotAttr.array;
      const meta = this._woodlandLeafPoints.userData.meta;
      const nightFade = 1.0 - nightAmt * 0.58;
      let anyLeaf = false;
      for (let li = 0; li < meta.length; li++) {
        const m = meta[li];
        const expl = this.showcaseMode || !this.explored || !!(this.explored[m.tx]?.[m.ty]);
        const i3 = li * 3;
        if (!expl) {
          pArr[i3 + 1] = -30;
          aArr[li] = 0;
          continue;
        }
        anyLeaf = true;
        const cyc = (this.time * m.speed + m.phase) % 1;
        const flutter = this.time * 1.9 + li * 1.7;
        pArr[i3] = m.cx + Math.sin(flutter) * m.swayX + cyc * 0.45;
        pArr[i3 + 1] = m.topY - cyc * (m.topY - m.baseY);
        pArr[i3 + 2] = m.cz + Math.cos(flutter * 0.85) * m.swayZ;
        sArr[li] = m.baseSize * (0.90 + 0.16 * Math.sin(flutter * 1.4));
        aArr[li] = clamp(m.maxAlpha * Math.sin(cyc * Math.PI) * nightFade, 0, 0.88);
        rArr[li] = wrapRad(this.time * m.spinSpd + li);
      }
      if (anyLeaf || this._woodlandLeafPoints._hadVis) {
        this._woodlandLeafPoints.visible = anyLeaf;
        this._woodlandLeafPoints._hadVis = anyLeaf;
        posAttr.needsUpdate = true;
        sizeAttr.needsUpdate = true;
        alphaAttr.needsUpdate = true;
        rotAttr.needsUpdate = true;
      }
    }
    // 驱动可见且位于镜头视距内敌方英雄 GPU 骨骼动画（迷雾外或超距跳过零开销）
    const animCullR2 = 38 * 38;
    const camFx = this._camFocusX ?? (this.heroMesh ? this.heroMesh.position.x : 0);
    const camFz = this._camFocusZ ?? (this.heroMesh ? this.heroMesh.position.z : 0);
    if (this.enemyHeroes) {
      for (const eh of this.enemyHeroes) {
        if (!eh?.mesh || !eh.mesh.visible) continue;
        const edx = eh.mesh.position.x - camFx, edz = eh.mesh.position.z - camFz;
        if (camera && (edx * edx + edz * edz) > animCullR2) continue;
        updateRigAnim(eh.mesh, dt);
      }
    }
    this._proximateTensionCount = 0;
    for (const o of this.animated) {
      if (!o.mesh) continue;
      const dxCam = o.mesh.position.x - camFx;
      const dzCam = o.mesh.position.z - camFz;
      const nearCam = !camera || (dxCam * dxCam + dzCam * dzCam) <= animCullR2;
      if (o.kind === 'artifact') {
        if (!o.mesh.visible || !nearCam) continue;
        // Wave 47：基于地块坐标 (x*0.7 + y*1.1) 协调宝物悬浮起伏、初相旋角与星芒闪烁波相位（零每帧分配）
        const wavePh = o.x * 0.7 + o.y * 1.1;
        if (!o.mesh.userData._waveSpinSeeded) {
          o.mesh.rotation.y = wavePh % (Math.PI * 2);
          o.mesh.userData._waveSpinSeeded = true;
          o.mesh.userData.wavePhase = round3(wavePh);
        }
        const hoverBoost = (this._hoveredObj === o) ? 0.11 : 0;
        o.mesh.position.y = o.baseY + 0.15 + hoverBoost + Math.sin(this.time * 2.1 + wavePh) * 0.115;
        o.mesh.rotation.y = wrapRad(o.mesh.rotation.y + dt * (this._hoveredObj === o ? 2.6 : 1.5));
        if (o.mesh.userData.artifactHalo) {
          const ap = 0.5 + 0.5 * Math.sin(this.time * 2.65 + wavePh);
          o.mesh.userData.artifactHalo.material.opacity = 0.46 + ap * 0.36;
          o.mesh.userData.artifactHalo.scale.setScalar(0.95 + ap * 0.11);
        }
        if (o.mesh.userData.glintSprite) {
          const gs = o.mesh.userData.glintSprite;
          const gl = Math.pow(Math.max(0, Math.sin(this.time * 1.9 + wavePh)), 6);
          gs.material.opacity = 0.16 + gl * 0.66;
          gs.scale.setScalar(0.46 + gl * 0.52);
        }
      } else if (o.kind === 'monster') {
        if (!o.mesh.visible || !nearCam) continue;
        updateRigAnim(o.mesh, dt);
        const mType = o.data?.stacks?.[0]?.type;
        const isFloat = mType === 'ghost' || mType === 'dragon';
        if (o.mesh.userData.hasSkeleton) {
          o.mesh.position.y = o.baseY + (isFloat ? Math.sin(this.time * 2.4 + o.x * 1.3) * 0.05 : 0);
        } else {
          o.mesh.position.y = o.baseY + Math.abs(Math.sin(this.time * 2.2 + o.x * 1.3)) * 0.08;
          // 无骨骼单 mesh glb 回退待机：轻微呼吸式起伏
          if (o.mesh.userData.fromGltf) {
            tiltNode(o.mesh).rotation.x = Math.sin(this.time * 1.5 + o.x) * 0.015;
          }
        }
        // 野怪警戒响应 + Wave 36 临近 2.2 格遭遇紧张底座光环脉冲（不触碰 animNode，零 GPU 分配，严守迷雾门控）
        if (this.heroMesh && o.mesh.visible && !this.showcaseMode) {
          const dx = this.heroMesh.position.x - o.mesh.position.x;
          const dz = this.heroMesh.position.z - o.mesh.position.z;
          const distTiles = Math.hypot(dx, dz) / TILE;
          const isProximate = distTiles <= 2.25;
          const mRing = o.mesh.userData.ring;
          if (isProximate) {
            this._proximateTensionCount++;
            o.mesh.userData.tensionActive = true;
            if (mRing) {
              const tp = 0.5 + 0.5 * Math.sin(this.time * 8.6 + o.x * 1.1 + o.y * 0.9);
              mRing.scale.setScalar(1.10 + tp * 0.16);
              const ch0 = mRing.children[0], ch1 = mRing.children[1];
              if (ch0?.material?.color) {
                ch0.material.color.setHex(cbNowWorld ? 0xd55e00 : 0xef4444).lerp(_PARTICLE_COL_TARGET.setHex(cbNowWorld ? 0xf0e442 : 0xfbbf24), tp * 0.72);
                if (ch0.material.emissive) ch0.material.emissive.copy(ch0.material.color);
              }
              if (ch1?.material?.color) {
                ch1.material.color.setHex(cbNowWorld ? 0xe69f00 : 0xf97316).lerp(_PARTICLE_COL_TARGET.setHex(cbNowWorld ? 0xf0e442 : 0xfde047), tp * 0.65);
              }
            }
          } else if (o.mesh.userData.tensionActive) {
            o.mesh.userData.tensionActive = false;
            if (mRing) {
              mRing.scale.setScalar(1.0);
              const ch0 = mRing.children[0], ch1 = mRing.children[1];
              const baseR = cbNowWorld ? 0xd55e00 : 0xef4444;
              if (ch0?.material?.color) {
                ch0.material.color.setHex(baseR);
                if (ch0.material.emissive) ch0.material.emissive.setHex(baseR);
              }
              if (ch1?.material?.color) ch1.material.color.setHex(baseR);
            }
          }
          if (distTiles <= 3.05) {
            if (distTiles > 0.05) {
              _TMP_QUAT.setFromAxisAngle(_UP_AXIS, Math.atan2(dx, dz));
              o.mesh.quaternion.slerp(_TMP_QUAT, Math.min(1, dt * 6.5));
            }
            if (!o._taunted) {
              o._taunted = true;
              playRigAnim(o.mesh, 'attack', { fade: 0.12, loop: false, timeScale: 0.95, force: true });
            }
          } else if (distTiles > 3.8) {
            o._taunted = false;
          }
        }
        // 野怪待机动画：振翅 / 幽灵波动（无骨骼回退模型）
        const anim = o.mesh.userData.anim;
        if (anim && anim.wings && !o.mesh.userData.hasSkeleton) {
          const w = Math.sin(this.time * 5 + o.x) * 0.3;
          anim.wings[0].rotation.z = anim.wingBase + w;
          anim.wings[1].rotation.z = -anim.wingBase - w;
        }
        if (anim && anim.ghostMats) {
          const op = 0.5 + Math.sin(this.time * 2.5 + o.x) * 0.14;
          for (const m of anim.ghostMats) m.opacity = op;
        }
      } else if (o.kind === 'pickup') {
        if (!o.mesh.visible || !nearCam) continue;
        // Wave 47：基于地块坐标 (x*0.7 + y*1.1) 协调资源拾取物起伏、初相旋转与鎏金星芒闪烁波（相邻宝箱/资源呈自然波浪律动，零每帧分配）
        const wavePh = o.x * 0.7 + o.y * 1.1;
        if (!o.mesh.userData._waveSpinSeeded) {
          o.mesh.rotation.y = wavePh % (Math.PI * 2);
          o.mesh.userData._waveSpinSeeded = true;
          o.mesh.userData.wavePhase = round3(wavePh);
        }
        o.mesh.rotation.y = wrapRad(o.mesh.rotation.y + dt * 0.85);
        if (this._hoveredObj !== o && !(this._hoverRestoring && this._hoverRestoring.has(o))) {
          o.mesh.position.y = o.baseY + Math.sin(this.time * 2.1 + wavePh) * 0.036;
        }
        if (o.mesh.userData.glintSprite) {
          const gs = o.mesh.userData.glintSprite;
          const gl = Math.pow(Math.max(0, Math.sin(this.time * 1.85 + wavePh)), 8);
          gs.material.opacity = 0.08 + gl * 0.62;
          gs.scale.setScalar(0.28 + gl * 0.54);
        }
      } else if (o.kind === 'enemyHero') {
        if (!o.mesh.visible || !nearCam) continue;
        // 敌方英雄待机：无骨骼回退轻微起伏 + 旗帜/披风动画；有骨骼时保持落地由骨骼呼吸驱动
        if (!this.enemyTurn) {
          const ehBaseY = this.getTileGroundY(o.x, o.y);
          o.baseY = ehBaseY;
          const ehBob = o.mesh.userData.hasSkeleton ? 0 : Math.sin(this.time * 2.5 + o.x) * 0.03;
          o.mesh.position.y = ehBaseY + ehBob;
          this._syncHeroGroundContact(o.mesh, ehBaseY, ehBob, this._lastGroundOnBridge);
          if (o.mesh.userData.fromGltf && !o.mesh.userData.hasSkeleton) {
            tiltNode(o.mesh).rotation.x = Math.sin(this.time * 1.5 + o.x) * 0.015;
          }
        }
        const eAnim = o.mesh.userData.anim;
        if (eAnim) {
          const ep = this.time * 3.4 - (o.x * 0.28 + o.y * 0.16);
          if (eAnim.flag) eAnim.flag.rotation.y = Math.sin(ep) * 0.26 * windGust;
          if (eAnim.cape) eAnim.cape.rotation.x = 0.25 + Math.sin(ep * 0.72) * 0.08 * windGust;
        }
      } else if (o.kind === 'mine') {
        const mineOwner = o.data?.owner || (o.data?.owned ? 'player' : null);
        if (mineOwner) {
          if (!o.mesh.userData.flag || o.mesh.userData.flagOwner !== mineOwner || o.mesh.userData.flagCbMode !== cbNowWorld) {
            this._attachMineFlag(o.mesh, mineOwner);
          }
          if (o.mesh.userData.mineShimmerRing) o.mesh.userData.mineShimmerRing.visible = false;
          if (!o.mesh.visible || !nearCam) continue;
          const mf = o.mesh.userData.flag;
          if (mf) {
            const wProj = o.x * windDirX + o.y * windDirZ;
            const mp = this.time * 4.35 - wProj * 0.42;
            const baseYaw = windDirAngle - (o.mesh.rotation.y || 0);
            mf.rotation.y = baseYaw + (Math.sin(mp) * 0.28 + Math.sin(mp * 2.15 + 0.6) * 0.095 + Math.cos(mp * 3.3) * 0.032) * windGust;
            mf.rotation.z = (0.045 + Math.sin(mp * 1.55 + 0.4) * 0.075 + Math.cos(mp * 2.7) * 0.024) * windGust;
            mf.rotation.x = Math.sin(mp * 1.85 + 1.1) * 0.042 * windGust;
            mf.userData.lastWindYaw = mf.rotation.y;
            mf.userData.lastWindTilt = mf.rotation.z;
          }
        } else {
          if (o.mesh.userData.flag) this._removeMineFlag(o);
          if (!o.mesh.userData.mineShimmerRing) this._attachMineShimmer(o.mesh, true);
          if (!o.mesh.visible || !nearCam) continue;
          const mr = o.mesh.userData.mineShimmerRing;
          if (mr) {
            mr.visible = true;
            const pulseM = 0.5 + 0.5 * Math.sin(this.time * 2.15 + o.x * 0.7 + o.y * 0.5);
            mr.scale.setScalar(1.10 + pulseM * 0.04);
            mr.rotation.y = wrapRad(this.time * 0.42);
            mr.material.opacity = 0.30 + pulseM * 0.24;
            mr.material.color.setHex(cbNowWorld ? 0xe69f00 : (isAshenScenario ? 0xd8882c : 0xdca834));
          }
        }
      } else if (o.kind === 'castle' || o.kind === 'enemyCastle') {
        if (!o.mesh.visible || !nearCam) continue;
        if (o.mesh.userData.shaderMats) {
          for (const sm of o.mesh.userData.shaderMats) {
            if (sm?.uniforms?.uTime) sm.uniforms.uTime.value = shaderTime;
          }
        }
        if (o.mesh.userData.grailHalo) {
          o.mesh.userData.grailHalo.rotation.z = wrapRad(o.mesh.userData.grailHalo.rotation.z + dt * 0.9);
          o.mesh.userData.grailHalo.rotation.x = Math.PI / 2 + Math.sin(this.time * 1.5) * 0.14;
        }
        const cp = this.time * 3.4 - (o.x * windDirX + o.y * windDirZ) * 0.36;
        const f = o.mesh.userData.flag;
        if (f) {
          f.rotation.y = (Math.sin(cp) * 0.28 + Math.sin(cp * 2.25 + 0.4) * 0.09) * windGust;
          f.rotation.z = Math.sin(cp * 1.5 + 0.3) * 0.045 * windGust;
        }
        if (o.mesh.userData.braziers) {
          for (let bi = 0; bi < o.mesh.userData.braziers.length; bi++) {
            const br = o.mesh.userData.braziers[bi];
            const sc = 0.88 + Math.sin(this.time * 8.5 + bi * 2.1 + o.x) * 0.16;
            br.scale.set(sc, sc * 1.15, sc);
          }
        }
        if (o.mesh.userData.extraFlags) {
          for (let fi = 0; fi < o.mesh.userData.extraFlags.length; fi++) {
            o.mesh.userData.extraFlags[fi].rotation.y = (Math.sin(cp + fi * 0.9) * 0.28 + Math.sin(cp * 2.1 + fi) * 0.07) * windGust;
            o.mesh.userData.extraFlags[fi].rotation.z = Math.sin(cp * 1.45 + fi * 0.7) * 0.04 * windGust;
          }
        }
        if (o.mesh.userData.garrisonBanner?.userData?.cloth) {
          o.mesh.userData.garrisonBanner.userData.cloth.rotation.y = (Math.sin(cp * 1.25 + 0.5) * 0.30 + Math.sin(cp * 2.5) * 0.08) * windGust;
          o.mesh.userData.garrisonBanner.userData.cloth.rotation.z = Math.sin(cp * 1.6 + 0.4) * 0.045 * windGust;
        }
        if (o.mesh.userData.territoryAura) {
          const ta = o.mesh.userData.territoryAura;
          const ts = 0.5 + 0.5 * Math.sin(this.time * 1.65 + o.x * 0.5 + o.y * 0.4);
          ta.scale.setScalar(2.34 + ts * 0.09);
          ta.material.opacity = (ta.userData.faction === 'enemy' ? 0.26 : 0.28) + ts * 0.14;
        }
        // Wave 41：黄昏/夜间城堡庄严慢呼吸炉火地光晕（正午严格隐藏，零每帧分配）
        if (o.mesh.userData.hearthHalo) {
          const hh = o.mesh.userData.hearthHalo;
          const dgC = clamp(this._duskGlow ?? 0, 0, 1);
          const showHearth = dgC > 0.04;
          hh.visible = showHearth;
          if (showHearth) {
            const slowB = 0.5 + 0.36 * Math.sin(this.time * 0.62 + o.x * 0.4) + 0.14 * Math.sin(this.time * 1.18 + o.y * 0.5);
            hh.scale.setScalar(3.05 + slowB * 0.34);
            hh.material.opacity = clamp(dgC * (0.26 + slowB * 0.22), 0, 0.52);
          }
        }
        if (o.mesh.userData.smokePuffs) {
          for (const puff of o.mesh.userData.smokePuffs) {
            const p = (this.time * 0.28 + puff.userData.phase) % 1;
            puff.position.y = puff.userData.baseY + p * 1.45;
            puff.position.x = 0.75 + Math.sin(p * Math.PI * 2 + o.x) * 0.16;
            puff.scale.setScalar(0.65 + p * 1.15);
            puff.material.opacity = Math.sin(p * Math.PI) * 0.46;
          }
        }
      } else if (o.kind === 'landmark') {
        const rr = o.mesh.userData.readyRing;
        if (rr) {
          const d = o.data || {};
          const vh = d.visitedHeroes;
          const heroId = this.hero?.id;
          const heroVisited = Array.isArray(vh) && vh.length > 0 && (heroId !== undefined ? vh.includes(heroId) : true);
          const weekUsed = (d.lastWeek || 0) > (o.mesh.userData._refreshedLastWeek || 0);
          const dayUsed = (d.lastDay || 0) > (o.mesh.userData._refreshedLastDay || 0);
          const isVis = !!(d.visited || d.cleared || d.claimed || o.mesh.userData._markedVisited || heroVisited || weekUsed || dayUsed);
          const wantState = isVis ? (d.landmark === 'obelisk' ? 'hidden' : 'visited') : 'ready';
          if (rr.userData.state !== wantState) {
            this._setLandmarkRingState(o.mesh, wantState, d.landmark);
            this._syncShrineAuraState(o);
          }
          if (rr.visible && o.mesh.visible && nearCam) {
            const bs = rr.userData.baseScale || 1.28;
            const isAshenLm = isAshenScenario;
            const cbLm = cbNowWorld;
            if (rr.userData.state === 'visited') {
              const vs = 0.5 + 0.5 * Math.sin(this.time * 1.15 + o.x * 0.9 + o.y * 0.7);
              rr.scale.setScalar(bs * (0.96 + vs * 0.02));
              rr.material.opacity = 0.22 + vs * 0.10;
              if (cbLm) rr.material.color.setRGB(0.0, 0.58 + vs * 0.06, 0.44 + vs * 0.04);
              else rr.material.color.setRGB(0.14 + vs * 0.04, 0.60 + vs * 0.08, 0.54 + vs * 0.06);
            } else {
              const rs = 0.5 + 0.5 * Math.sin(this.time * 2.5 + o.x * 0.9 + o.y * 0.7);
              const dp = this._dawnPulse || 0;
              const imp = this._dawnPulseNewWeek ? 1.0 : 0.0;
              rr.scale.setScalar(bs * (0.99 + rs * 0.03 + dp * (0.06 + imp * 0.04)));
              rr.material.opacity = clamp(0.38 + rs * 0.18 + dp * (0.20 + imp * 0.10), 0, 0.78);
              if (cbLm) {
                rr.material.color.setRGB(0.90, clamp(0.62 + rs * 0.08, 0, 1), 0.02);
              } else if (isAshenLm) {
                rr.material.color.setRGB(
                  clamp(0.84 + rs * 0.08 + dp * 0.08, 0, 1),
                  clamp(0.52 + rs * 0.08 + dp * 0.10, 0, 1),
                  clamp(0.16 + rs * 0.06 + dp * 0.08, 0, 1)
                );
              } else {
                rr.material.color.setRGB(
                  clamp(0.86 + rs * 0.08 + dp * 0.08, 0, 1),
                  clamp(0.66 + rs * 0.09 + dp * 0.10, 0, 1),
                  clamp(0.20 + rs * 0.08 + dp * 0.12, 0, 1)
                );
              }
            }
            if (rr.userData._instIdx >= 0 && this._landmarkReadyInst) {
              this._syncLandmarkReadyRingIdx(rr.userData._instIdx);
              this._landmarkReadyDirty = true;
            }
          }
        }
        if (o.mesh.visible && nearCam && o.mesh.userData.shaderMats) {
          for (const sm of o.mesh.userData.shaderMats) {
            if (sm?.uniforms?.uTime) sm.uniforms.uTime.value = shaderTime;
          }
        }
        if (o.mesh.visible && nearCam && o.mesh.userData.grailHalo) {
          o.mesh.userData.grailHalo.rotation.z = wrapRad(o.mesh.userData.grailHalo.rotation.z + dt * 0.9);
          o.mesh.userData.grailHalo.rotation.x = Math.PI / 2 + Math.sin(this.time * 1.5) * 0.14;
        }
        if (o.mesh.userData.grailSacredMotes && o.mesh.visible && nearCam) {
          const gm = o.mesh.userData.grailSacredMotes;
          gm.mat.uniforms.uTime.value = shaderTime;
          gm.upperDisc.position.y = 0.96 + Math.sin(this.time * 1.4) * 0.18;
          gm.upperDisc.rotation.y = wrapRad(this.time * 0.35);
        }
        if (o.mesh.visible && nearCam && o.mesh.userData.spinner) o.mesh.userData.spinner.rotation.z = wrapRad(o.mesh.userData.spinner.rotation.z - dt * 1.4);
        if (o.mesh.userData.beaconSpin && o.mesh.visible && nearCam) {
          const spinSpd = o.data?.landmark === 'lighthouse' ? 0.78 : 0.95;
          o.mesh.userData.beaconSpin.rotation.y = wrapRad(o.mesh.userData.beaconSpin.rotation.y + dt * spinSpd);
          const lfx = o.mesh.userData.lighthouseFx;
          if (lfx?.seaSweep && lfx.seaSweep.visible) {
            lfx.seaSweep.rotation.y = o.mesh.userData.beaconSpin.rotation.y;
            if (lfx.seaSweepMat?.uniforms?.uTime) lfx.seaSweepMat.uniforms.uTime.value = shaderTime;
          }
        }
        if (o.mesh.userData.flag && o.mesh.visible && nearCam) {
          const lp = this.time * 4.1 - (o.x * windDirX + o.y * windDirZ) * 0.42;
          o.mesh.userData.flag.rotation.y = (Math.sin(lp) * 0.26 + Math.sin(lp * 2.15 + 0.5) * 0.08) * windGust;
          o.mesh.userData.flag.rotation.z = Math.sin(lp * 1.5 + 0.3) * 0.05 * windGust;
        }
        if (o.mesh.visible && nearCam && o.mesh.userData.floatGem) {
          const fg = o.mesh.userData.floatGem;
          if (fg.userData._baseFloatY === undefined) fg.userData._baseFloatY = fg.position.y;
          fg.rotation.y = wrapRad(fg.rotation.y + dt * 1.8);
          fg.position.y = fg.userData._baseFloatY + Math.sin(this.time * 3 + o.x) * 0.05;
        }
        if (o.mesh.visible && nearCam && o.mesh.userData.waterPulse) {
          const wp = (this.time * 0.85 + o.x * 0.3) % 1;
          o.mesh.userData.waterPulse.scale.setScalar(0.55 + wp * 0.65);
          o.mesh.userData.waterPulse.material.opacity = (1 - wp) * 0.6;
        }
        if (o.mesh.visible && nearCam && o.mesh.userData.campFire) {
          const cf = 0.88 + Math.sin(this.time * 9.5 + o.x) * 0.18;
          o.mesh.userData.campFire.scale.set(cf, cf * 1.2, cf);
        }
        // 若方尖碑已被置为 visited/cleared（含读档或外部标记）则自动挂载共享零增量共鸣光幕与基座脉冲环
        if (o.kind === 'landmark' && o.data?.landmark === 'obelisk' && (o.data.visited || o.data.cleared || o.data.claimed) && !o.mesh.userData.obeliskResonance) {
          this._attachObeliskResonance(o);
          this._syncObeliskMoteColor(o);
        }
        if (o.mesh.visible && nearCam && o.mesh.userData.obeliskResonance) {
          const res = o.mesh.userData.obeliskResonance;
          if (res.shellMat?.uniforms?.uTime) res.shellMat.uniforms.uTime.value = shaderTime;
          if (res.ring) {
            const pR = 0.5 + 0.5 * Math.sin(this.time * 2.4 + o.x);
            res.ring.scale.setScalar(1.18 + pR * 0.07);
            res.ring.rotation.y = wrapRad(this.time * 0.36);
            res.ring.material.opacity = 0.36 + pR * 0.20;
          }
          if (res.pulseRing && res.pulseMat) {
            const cyc = (this.time * 0.42 + o.x * 0.37) % 1;
            const easeP = 1 - Math.pow(1 - cyc, 2.0);
            // 纤细暖金符文波环自石座外缘(r≈1.06)舒展至林间空地(r≈1.50)，与内圈青辉形成纯净青金双色共鸣
            res.pulseRing.scale.setScalar(1.40 + easeP * 0.58);
            res.pulseRing.rotation.z = wrapRad(this.time * 0.28);
            res.pulseMat.color.setHex(0xf59e0b).lerp(_PARTICLE_COL_TARGET.setHex(0xfef08a), easeP);
            res.pulseMat.opacity = clamp(Math.sin(cyc * Math.PI) * (1 - cyc * 0.25) * 0.60, 0, 0.62);
          }
          if (res.glowDisc && res.glowDiscMat) {
            const gB = 0.5 + 0.5 * Math.sin(this.time * 1.85 + o.y * 0.7);
            res.glowDisc.scale.setScalar(1.65 + gB * 0.28);
            res.glowDiscMat.opacity = 0.22 + gB * 0.14;
          }
          if (res.motes) {
            for (let mi = 0; mi < res.motes.length; mi++) {
              const mt = res.motes[mi];
              const cyc = (this.time * 0.34 + mt.phase) % 1;
              const ang = mt.ang0 + this.time * 1.15;
              const rad = mt.radius * (1.0 - cyc * 0.35);
              mt.mesh.position.set(Math.cos(ang) * rad, 0.26 + cyc * 2.35, Math.sin(ang) * rad);
              mt.mesh.rotation.y = wrapRad(this.time * 2.6 + mi);
              mt.mesh.scale.setScalar(Math.sin(cyc * Math.PI) * 1.15);
            }
          }
        }
      }
    }
    if (this._landmarkReadyDirty && this._landmarkReadyInst) {
      this._landmarkReadyDirty = false;
      this._landmarkReadyInst.instanceMatrix.needsUpdate = true;
      if (this._landmarkReadyInst.instanceColor) this._landmarkReadyInst.instanceColor.needsUpdate = true;
    }
    // 书签标记旋转动画（圆环绕法线自转，严守 2π 回绕与实时 cb-mode 配色）
    if (this._bookmarkMat?.color) {
      this._bookmarkMat.color.setHex(cbNowWorld ? 0xcc79a7 : 0xffd76b);
    }
    for (const ring of this.bookmarkMeshes.values()) {
      ring.rotation.z = wrapRad(ring.rotation.z + dt * 1.5);
    }
    if (!this.moving && this.heroMesh) {
      const heroBaseY = this.getTileGroundY(this.hero.x, this.hero.y);
      const heroBob = this.heroMesh.userData.hasSkeleton ? 0 : Math.sin(this.time * 2.5) * 0.03;
      this.heroMesh.position.y = heroBaseY + heroBob;
      this._syncHeroGroundContact(this.heroMesh, heroBaseY, heroBob, this._lastGroundOnBridge);
      // 无骨骼单 mesh 回退待机：轻微呼吸式起伏；有骨骼时由 GPU 骨骼呼吸驱动
      if (this.heroMesh.userData.fromGltf && !this.heroMesh.userData.hasSkeleton) {
        tiltNode(this.heroMesh).rotation.x = Math.sin(this.time * 1.5) * 0.015;
      }
    }
    if (this.playerHeroes) {
      for (const ph of this.playerHeroes) {
        if (ph?.mesh) {
          updateRigAnim(ph.mesh, dt);
          if (ph !== this.hero) {
            const phBaseY = this.getTileGroundY(ph.x, ph.y);
            const phBob = ph.mesh.userData.hasSkeleton ? 0 : Math.sin(this.time * 2.5 + ph.x) * 0.03;
            ph.mesh.position.y = phBaseY + phBob;
            this._syncHeroGroundContact(ph.mesh, phBaseY, phBob, this._lastGroundOnBridge);
          }
        }
        const ag = ph?.mesh?.userData?.auraGroup;
        if (ag) {
          ag.rotation.y = wrapRad(ag.rotation.y + dt * 1.15);
          ag.position.y = 0.08 + Math.sin(this.time * 2.6) * 0.025;
        }
      }
      if (this.heroMesh && !this.playerHeroes.some(ph => ph?.mesh === this.heroMesh)) {
        updateRigAnim(this.heroMesh, dt);
      }
    } else if (this.heroMesh) {
      updateRigAnim(this.heroMesh, dt);
    }
    const hAnim = this.heroMesh.userData.anim;
    if (hAnim) {
      const hp = this.time * 3.4 - (this.hero.x * 0.28 + this.hero.y * 0.16);
      if (hAnim.flag) hAnim.flag.rotation.y = (Math.sin(hp) * 0.26 + Math.sin(hp * 2.1) * 0.06) * windGust;
      if (hAnim.cape) hAnim.cape.rotation.x = 0.25 + Math.sin(hp * 0.72) * 0.08 * windGust;
    }
    // Wave 14/22：同步活跃英雄脚下旋转金青罗盘基环、朝向箭头与神器/圣杯流金荣耀外辉（零每帧分配，绝对不触碰 heroMesh/animNode）
    if (this._heroCompassBase && this.heroMesh) {
      this._heroCompassBase.visible = this.heroMesh.visible && !this.showcaseMode;
      if (this._heroCompassBase.visible) {
        const compassGroundY = this.heroMesh.userData.groundY ?? this.heroMesh.position.y;
        this._heroCompassBase.position.set(
          this.heroMesh.position.x,
          compassGroundY + 0.07,
          this.heroMesh.position.z
        );
        _TMP_VEC.set(0, 0, 1).applyQuaternion(this.heroMesh.quaternion);
        this._heroCompassBase.rotation.set(0, Math.atan2(_TMP_VEC.x, _TMP_VEC.z), 0);
        const cu = this._heroCompassBase.userData;
        // Wave 29/39：英雄三态脚下罗盘基环（就绪：鲜亮鎏金青辉；耗尽：静谧冷银板岩；休整/睡眠：温暖营灯琥珀光晕，绝不触碰 heroMesh/animNode）
        const remMp = this.hero?.movePoints ?? this.hero?.move ?? 1;
        const hasMove = remMp > 0.001;
        const gHeroState = gRef?.state?.hero || null;
        const isSleeping = !!(
          this.hero?.sleeping || this.hero?._sleeping ||
          (gHeroState && (!this.hero?.id || !gHeroState.id || gHeroState.id === this.hero.id) && (gHeroState.sleeping || gHeroState._sleeping))
        );
        const targetReady = hasMove ? 1.0 : 0.0;
        const targetSleep = isSleeping ? 1.0 : 0.0;
        const lerpK = dt > 0 ? Math.min(1, dt * 8.5) : 1;
        cu.readyMix = THREE.MathUtils.lerp(cu.readyMix ?? targetReady, targetReady, lerpK);
        if (Math.abs(cu.readyMix - targetReady) < 0.015) cu.readyMix = targetReady;
        cu.sleepMix = THREE.MathUtils.lerp(cu.sleepMix ?? targetSleep, targetSleep, lerpK);
        if (Math.abs(cu.sleepMix - targetSleep) < 0.015) cu.sleepMix = targetSleep;
        this._heroCompassReady = hasMove;
        this._heroCompassReadyMix = round3(cu.readyMix);
        this._heroCompassSleepMix = round3(cu.sleepMix);
        this._heroCompassState = isSleeping ? 'sleeping' : (hasMove ? 'ready' : 'exhausted');
        const dgComp = clamp(this._duskGlow ?? 0, 0, 1);
        const hBiome = curBiome;
        const hTileY = (this.hero && this.tileH?.[this.hero.x]?.[this.hero.y]) ?? 0;
        const rawGndLuma = hBiome === 'ashen' ? 0.34 : (hTileY >= (hBiome === 'highland' ? 1.48 : 1.72) ? 0.92 : 0.60);
        const compGndLuma = clamp(rawGndLuma * (1.0 - dgComp * 0.56), 0.14, 0.94);
        if (liveCamPos) {
          const camFocus = orbitFocus || this.heroMesh?.position || _ZERO_XZ;
          const distNow = Math.hypot(liveCamPos.x - (camFocus.x || 0), liveCamPos.y - (camFocus.y || 0), liveCamPos.z - (camFocus.z || 0));
          if (Number.isFinite(distNow) && distNow > 2) this._lastCamDist = clamp(distNow, 8, 45);
        }
        if (cu?.ringMat?.uniforms?.uTime) cu.ringMat.uniforms.uTime.value = shaderTime;
        if (cu?.ringMat?.uniforms?.uReady) cu.ringMat.uniforms.uReady.value = cu.readyMix;
        if (cu?.ringMat?.uniforms?.uSleep) cu.ringMat.uniforms.uSleep.value = cu.sleepMix;
        if (cu?.ringMat?.uniforms?.uDuskGlow) cu.ringMat.uniforms.uDuskGlow.value = dgComp;
        if (cu?.ringMat?.uniforms?.uGroundLuma) cu.ringMat.uniforms.uGroundLuma.value = compGndLuma;
        if (cu?.ringMat?.uniforms?.uCbMode) cu.ringMat.uniforms.uCbMode.value = cbNowWorld ? 1.0 : 0.0;
        const dpH = this._dawnPulse || 0;
        const impH = this._dawnPulseNewWeek ? 1.0 : 0.0;
        if (cu?.ringMat?.uniforms?.uDawnPulse) cu.ringMat.uniforms.uDawnPulse.value = dpH;
        if (cu?.ringMat?.uniforms?.uDawnImperial) cu.ringMat.uniforms.uDawnImperial.value = impH;
        this._heroCompassBase.scale.setScalar(1.0 + dpH * (0.08 + impH * 0.06));
        if (cu?.arrowMat) {
          const arrowReadyHex = cbNowWorld ? 0x56b4e9 : 0xfde047;
          const arrowSleepHex = cbNowWorld ? 0xe69f00 : 0xf59e0b;
          cu.arrowMat.color.setHex(0xb4c4d8).lerp(_PARTICLE_COL_TARGET.setHex(arrowReadyHex), Math.max(cu.readyMix, dpH));
          if (cu.sleepMix > 0.01) cu.arrowMat.color.lerp(_PARTICLE_COL_TARGET.setHex(arrowSleepHex), cu.sleepMix);
          if (dpH > 0.02) cu.arrowMat.color.lerp(_PARTICLE_COL_TARGET.setHex(impH > 0.5 ? 0xfffbeb : 0xfef08a), dpH * 0.75);
          const activeOp = 0.80 + 0.16 * Math.sin(this.time * 3.2);
          const restOp = 0.46 + 0.06 * Math.sin(this.time * 1.4);
          const sleepOp = 0.62 + 0.14 * Math.sin(this.time * 1.65);
          const baseOp = restOp + (activeOp - restOp) * cu.readyMix;
          cu.arrowMat.opacity = clamp(baseOp + (sleepOp - baseOp) * cu.sleepMix + dgComp * 0.06 + dpH * 0.24, 0, 1);
        }
        if (!this._heroCompassSync) {
          this._heroCompassSync = { state: 'ready', cbMode: false, readyMix: 1, sleepMix: 0, duskGlow: 0, groundLuma: 0.6, arrowOpacity: 0.8 };
        }
        this._heroCompassSync.state = this._heroCompassState;
        this._heroCompassSync.cbMode = cbNowWorld;
        this._heroCompassSync.readyMix = this._heroCompassReadyMix;
        this._heroCompassSync.sleepMix = this._heroCompassSleepMix;
        this._heroCompassSync.duskGlow = round3(dgComp);
        this._heroCompassSync.groundLuma = round3(compGndLuma);
        this._heroCompassSync.arrowOpacity = round3(cu?.arrowMat?.opacity || 0);
        // Wave 64：同步活跃英雄黄昏/午夜暖金马灯地光晕与随身柔光（正午完全归零不影响主光照，零每帧分配，绝对不触碰 heroMesh/animNode）
        const hlNightK = clamp((this.stars?.material?.opacity ?? 0) * 1.45, 0, 1);
        const hlPhase = hlNightK > 0.55 ? 'night' : (dgComp > 0.03 ? 'dusk' : 'noon');
        const hlShow = dgComp > 0.03;
        const hlPoolOp = hlShow ? clamp(dgComp * (0.48 + hlNightK * 0.34), 0, 0.84) : 0;
        const hlLightInt = hlShow ? clamp(dgComp * (0.68 + hlNightK * 0.72), 0, 1.42) : 0;
        if (cu?.lanternPool && cu?.lanternMat) {
          cu.lanternPool.visible = hlShow;
          if (hlShow) {
            cu.lanternMat.uniforms.uTime.value = shaderTime;
            cu.lanternMat.uniforms.uOpacity.value = hlPoolOp;
            cu.lanternMat.uniforms.uNightK.value = hlNightK;
            cu.lanternPool.scale.setScalar(2.58 + hlNightK * 0.24);
          } else {
            cu.lanternMat.uniforms.uOpacity.value = 0;
          }
        }
        if (this.heroLanternLight) {
          this.heroLanternLight.position.set(this.heroMesh.position.x, compassGroundY + 2.15, this.heroMesh.position.z + 0.55);
          this.heroLanternLight.intensity = hlLightInt;
          this._cA.setHex(0xffc470);
          this._cB.setHex(0xffd794);
          this.heroLanternLight.color.copy(this._cA).lerp(this._cB, hlNightK);
        }
        if (!this._heroLanternSync) {
          this._heroLanternSync = { active: false, phase: 'noon', poolOpacity: 0, lightIntensity: 0, hex: 0xffc470 };
        }
        this._heroLanternSync.active = hlShow;
        this._heroLanternSync.phase = hlPhase;
        this._heroLanternSync.poolOpacity = round3(hlPoolOp);
        this._heroLanternSync.lightIntensity = round3(hlLightInt);
        this._heroLanternSync.hex = this.heroLanternLight ? this.heroLanternLight.color.getHex() : 0xffc470;
        if (cu?.arrow) {
          const arrowPulse = 1.0 + cu.readyMix * 0.06 * Math.sin(this.time * 3.2);
          cu.arrow.scale.setScalar(0.92 + 0.08 * cu.readyMix * arrowPulse);
        }
        if (cu?.gloryRing && cu?.gloryMat) {
          const gState = gRef?.state || null;
          const hasGrail = !!(this.hero?.hasGrail || gState?.grailFound);
          const artCnt = (this.hero?.artifacts?.length || 0) || (gState?.hero?.artifacts?.length || 0);
          const hasGlory = hasGrail || artCnt > 0;
          this._heroGloryActive = hasGlory;
          cu.gloryRing.visible = hasGlory;
          if (hasGlory) {
            const gPulse = 0.5 + 0.5 * Math.sin(this.time * 2.8);
            cu.gloryRing.scale.setScalar(1.04 + gPulse * (hasGrail ? 0.14 : 0.08));
            cu.gloryRing.rotation.y = wrapRad(this.time * 0.55);
            cu.gloryMat.color.setHex(hasGrail ? 0xfff3b0 : 0xffd76b);
            cu.gloryMat.opacity = (hasGrail ? 0.58 : 0.40) + gPulse * 0.28;
          }
        }
      } else if (this.heroLanternLight) {
        this.heroLanternLight.intensity = 0;
        if (this._heroLanternSync) {
          this._heroLanternSync.active = false;
          this._heroLanternSync.poolOpacity = 0;
          this._heroLanternSync.lightIntensity = 0;
        }
      }
    }
    // Wave 39/65：副英雄（就绪=暮银蓝从属地灯 / 休整=暖琥珀营灯地光晕与柔环）黄昏与午夜清晰区分，始终柔和从属于活跃英雄主暖金马灯（零每帧分配，绝对不触碰 heroMesh/animNode）
    if (this._sleepLanternRings && this._sleepLanternRings.length) {
      let sSlot = 0;
      let secTotal = 0, secReadyCnt = 0, secSleepCnt = 0;
      let lastReadyOp = 0, lastSleepOp = 0;
      const secDusk = clamp(this._duskGlow ?? 0, 0, 1);
      const secNightK = clamp((this.stars?.material?.opacity ?? 0) * 1.45, 0, 1);
      const secPhase = secNightK > 0.55 ? 'night' : (secDusk > 0.03 ? 'dusk' : 'noon');
      const gHeroes = gRef?.state?.heroes || null;
      if (!this.showcaseMode && this.playerHeroes && this.playerHeroes.length) {
        for (let hi = 0; hi < this.playerHeroes.length && sSlot < this._sleepLanternRings.length; hi++) {
          const ph = this.playerHeroes[hi];
          if (!ph || ph === this.hero || !ph.mesh || !ph.mesh.visible) continue;
          const phExpl = !this.explored || !!(this.explored[ph.x] && this.explored[ph.x][ph.y]);
          if (!phExpl) continue;
          secTotal++;
          const stH = gHeroes ? gHeroes[hi] : null;
          const phSleep = !!(ph.sleeping || ph._sleeping || (stH && (stH.sleeping || stH._sleeping)));
          const showPool = secDusk > 0.03;
          if (!phSleep && !showPool) continue;
          const sl = this._sleepLanternRings[sSlot++];
          sl.grp.visible = true;
          const slGroundY = ph.mesh.userData.groundY ?? ph.mesh.position.y;
          sl.grp.position.set(ph.mesh.position.x, slGroundY + 0.07, ph.mesh.position.z);
          if (phSleep) {
            const br = 0.5 + 0.5 * Math.sin(this.time * 1.65 + hi * 1.7);
            sl.mesh.visible = true;
            sl.mesh.scale.setScalar(0.90 + br * 0.08);
            sl.mat.opacity = 0.32 + br * 0.22;
          } else {
            sl.mesh.visible = false;
          }
          if (sl.pool && sl.poolMat) {
            sl.pool.visible = showPool;
            if (showPool) {
              const pOp = phSleep
                ? clamp(secDusk * (0.34 + secNightK * 0.20), 0, 0.54)
                : clamp(secDusk * (0.30 + secNightK * 0.20), 0, 0.50);
              const u = sl.poolMat.uniforms;
              u.uTime.value = shaderTime;
              u.uOpacity.value = pOp;
              u.uSleep.value = phSleep ? 1.0 : 0.0;
              u.uNightK.value = secNightK;
              sl.pool.scale.setScalar(phSleep ? 1.98 : 1.92);
              if (phSleep) { secSleepCnt++; lastSleepOp = pOp; }
              else { secReadyCnt++; lastReadyOp = pOp; }
            } else {
              sl.poolMat.uniforms.uOpacity.value = 0;
            }
          }
        }
      }
      for (; sSlot < this._sleepLanternRings.length; sSlot++) {
        const sl = this._sleepLanternRings[sSlot];
        sl.grp.visible = false;
        sl.mesh.visible = false;
        if (sl.pool) {
          sl.pool.visible = false;
          sl.poolMat.uniforms.uOpacity.value = 0;
        }
      }
      if (!this._secondaryLanternSync) {
        this._secondaryLanternSync = { totalSecondary: 0, readyLanterns: 0, sleepLanterns: 0, phase: 'noon', readyOpacity: 0, sleepOpacity: 0, subordinateToActive: true };
      }
      const actOp = this._heroLanternSync?.poolOpacity ?? 0;
      this._secondaryLanternSync.totalSecondary = secTotal;
      this._secondaryLanternSync.readyLanterns = secReadyCnt;
      this._secondaryLanternSync.sleepLanterns = secSleepCnt;
      this._secondaryLanternSync.phase = secPhase;
      this._secondaryLanternSync.readyOpacity = round3(lastReadyOp);
      this._secondaryLanternSync.sleepOpacity = round3(lastSleepOp);
      this._secondaryLanternSync.subordinateToActive = actOp <= 0.001 || (lastReadyOp < actOp && lastSleepOp < actOp);
    }
    // Wave 22/63：敌方领主脚下赤琥珀威胁共鸣光环 + 黄昏/午夜赤烬战旗灯笼地光晕（严守迷雾/可见门控，零每帧分配，+0/+0 GPU）
    this._enemyThreatCount = 0;
    const wlDuskGlow = this._duskGlow ?? 0;
    const wlNightK = clamp(((this.stars?.material?.opacity ?? 0) * 1.45), 0, 1);
    const wlPhase = wlNightK > 0.55 ? 'night' : (wlDuskGlow > 0.03 ? 'dusk' : 'noon');
    let wlVisibleCount = 0, wlActiveLanterns = 0, wlLastOp = 0, wlFogLeaks = 0;
    if (this._enemyThreatRings && this._enemyThreatRings.length) {
      const ehs = this.enemyHeroes || _EMPTY_ARR;
      let pHeroes = _EMPTY_ARR;
      if (this.playerHeroes && this.playerHeroes.length) {
        pHeroes = this.playerHeroes;
      } else if (this.hero) {
        this._singleHeroArr[0] = this.hero;
        pHeroes = this._singleHeroArr;
      }
      for (let ri = 0; ri < this._enemyThreatRings.length; ri++) {
        const slot = this._enemyThreatRings[ri];
        const eh = ehs[ri];
        const ehExpl = !!(eh && (!this.explored || (this.explored[eh.x] && this.explored[eh.x][eh.y])));
        const ehVis  = !!(eh && (!this.visible  || (this.visible[eh.x]  && this.visible[eh.x][eh.y])));
        if (!eh || !eh.mesh || !eh.mesh.visible || !ehExpl || !ehVis || this.showcaseMode) {
          slot.grp.visible = false;
          if (slot.dreadLantern) {
            slot.dreadLantern.visible = false;
            slot.dreadMat.uniforms.uOpacity.value = 0;
          }
          slot.threat = false;
          continue;
        }
        wlVisibleCount++;
        slot.grp.visible = true;
        const ehGroundY = eh.mesh.userData.groundY ?? eh.mesh.position.y;
        slot.grp.position.set(eh.mesh.position.x, ehGroundY + 0.075, eh.mesh.position.z);
        let minDist = 999;
        for (let hi = 0; hi < pHeroes.length; hi++) {
          const ph = pHeroes[hi];
          if (ph) {
            const d = Math.hypot(eh.x - ph.x, eh.y - ph.y);
            if (d < minDist) minDist = d;
          }
        }
        if (this.castlePos) {
          const dc = Math.hypot(eh.x - this.castlePos.x, eh.y - this.castlePos.y);
          if (dc < minDist) minDist = dc;
        }
        if (this.objects) {
          for (const o of this.objects.values()) {
            if (o.kind === 'castle') {
              const dc2 = Math.hypot(eh.x - o.x, eh.y - o.y);
              if (dc2 < minDist) minDist = dc2;
            }
          }
        }
        const isThreat = minDist <= 8.0;
        const isImminent = minDist <= 2.25;
        const prox = isThreat ? clamp(1 - (minDist - 1.5) / 6.5, 0, 1) : 0;
        slot.threat = isThreat;
        slot.imminent = isImminent;
        slot.prox = round3(prox);
        if (slot.dreadLantern && slot.dreadMat) {
          const showDread = wlDuskGlow > 0.03;
          slot.dreadLantern.visible = showDread;
          if (showDread) {
            const dreadOp = clamp(wlDuskGlow * (0.64 + wlNightK * 0.28 + prox * 0.10), 0, 0.94);
            const u = slot.dreadMat.uniforms;
            u.uTime.value = shaderTime;
            u.uOpacity.value = dreadOp;
            u.uNightK.value = wlNightK;
            u.uThreat.value = prox;
            slot.dreadLantern.scale.setScalar(2.26 + prox * 0.28 + wlNightK * 0.12);
            wlActiveLanterns++;
            wlLastOp = dreadOp;
            if (!ehExpl || !ehVis) wlFogLeaks++;
          } else {
            slot.dreadMat.uniforms.uOpacity.value = 0;
          }
        }
        if (isThreat) {
          this._enemyThreatCount++;
          if (isImminent) this._proximateTensionCount++;
          // Wave 43：随我方英雄逼近 8 格警戒圈平滑收紧节奏、振幅与预警色温（零每帧分配）
          const freq = 3.8 + prox * 5.0;
          const waveSpd = 0.85 + prox * 0.85;
          const pulseAmp = 0.06 + prox * 0.10;
          slot.pulseAmp = round3(pulseAmp);
          const tp = 0.5 + 0.5 * Math.sin(this.time * freq + ri * 1.3);
          const wave = (this.time * waveSpd + ri * 0.45) % 1;
          this._cA.setHex(cbNowWorld ? 0xd55e00 : 0xef4444);
          this._cB.setHex(isImminent ? (cbNowWorld ? 0xf0e442 : 0xfbbf24) : (cbNowWorld ? 0xe69f00 : 0xf97316));
          slot.innerMat.color.copy(this._cA).lerp(this._cB, clamp(tp * (0.42 + prox * 0.52), 0, 1));
          slot.innerMat.opacity = clamp((0.60 + prox * 0.16) + tp * (0.24 + prox * 0.10), 0, 0.98);
          slot.inner.scale.setScalar((0.98 + prox * 0.12) + tp * pulseAmp);
          slot.outer.visible = true;
          slot.outer.scale.setScalar(0.94 + wave * (0.32 + prox * 0.24));
          this._cA.setHex(cbNowWorld ? 0xe69f00 : 0xf97316);
          this._cB.setHex(cbNowWorld ? 0xf0e442 : 0xfbbf24);
          slot.outerMat.color.copy(this._cA).lerp(this._cB, prox);
          slot.outerMat.opacity = (1 - wave) * (0.68 + prox * 0.26);
        } else {
          slot.pulseAmp = 0;
          slot.innerMat.color.setHex(cbNowWorld ? 0xd55e00 : 0xdc2626);
          slot.innerMat.opacity = 0.34;
          slot.inner.scale.setScalar(0.96);
          slot.outer.visible = false;
        }
      }
    }
    if (!this._warlordAuraSync) {
      this._warlordAuraSync = { totalWarlords: 0, visibleCount: 0, activeLanterns: 0, phase: 'noon', opacity: 0, fogLeaks: 0 };
    }
    this._warlordAuraSync.totalWarlords = (this.enemyHeroes || _EMPTY_ARR).length;
    this._warlordAuraSync.visibleCount = wlVisibleCount;
    this._warlordAuraSync.activeLanterns = wlActiveLanterns;
    this._warlordAuraSync.phase = wlPhase;
    this._warlordAuraSync.opacity = round3(wlLastOp);
    this._warlordAuraSync.fogLeaks = wlFogLeaks;
    this._syncLighthouseBeams();
  }
}
