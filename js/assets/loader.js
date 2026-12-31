// ================= glTF 资源加载与缓存 =================
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { UNIT_ASSETS, HERO_ASSETS, BUILDING_ASSETS, hasGlb } from './manifest.js';
import { TEXTURE_SLOTS } from '../utils.js';

const loader = new GLTFLoader();
/** @type {Map<string, object>} path -> gltf */
const cache = new Map();
/** @type {Map<string, Promise<object>>} */
const inflight = new Map();
const _loaderStats = { cacheHits: 0, loaded: 0, failed: 0, timeouts: 0 };
const DEFAULT_LOAD_TIMEOUT_MS = 45000;

/**
 * 一次性预标记已加载 glTF 源场景中的共享几何体、贴图与默认阴影开关（幂等，零重复遍历）。
 * 配合 cloneGltfScene(gltf, { cloneMaterials: false }) 使用，允许 factory.js 直接绑定按
 * (unitType, side, tier) 池化的共享材质而完全避免分配后丢弃临时克隆材质。
 */
function prepareGltfSharedAssets(gltf) {
  if (!gltf?.scene) return;
  if (!gltf.userData) gltf.userData = {};
  if (gltf.userData._assetsPrepared) return;
  gltf.scene.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true;
    o.receiveShadow = true;
    if (o.geometry) {
      if (!o.geometry.userData) o.geometry.userData = {};
      o.geometry.userData.shared = true;
    }
    if (o.material) {
      if (Array.isArray(o.material)) {
        for (let i = 0; i < o.material.length; i++) markTexturesShared(o.material[i]);
      } else {
        markTexturesShared(o.material);
      }
    }
  });
  gltf.userData._assetsPrepared = true;
}

/**
 * 加载单个 glb（带缓存、并发去重与 PWA 离线/弱网超时保护，永不 reject）
 * @param {string} path
 * @param {{ timeoutMs?: number }} [opts]
 * @returns {Promise<object|null>}
 */
export function loadGlb(path, opts) {
  if (!path) return Promise.resolve(null);
  if (cache.has(path)) {
    _loaderStats.cacheHits++;
    return Promise.resolve(cache.get(path));
  }
  if (inflight.has(path)) return inflight.get(path);
  const timeoutMs = (opts && typeof opts.timeoutMs === 'number') ? opts.timeoutMs : DEFAULT_LOAD_TIMEOUT_MS;
  const p = new Promise((resolve) => {
    let settled = false;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      inflight.delete(path);
      resolve(val);
    };
    const timer = timeoutMs > 0 ? setTimeout(() => {
      _loaderStats.timeouts++;
      console.warn('[assets] 加载超时，将回退原语:', path);
      finish(null);
    }, timeoutMs) : null;
    try {
      loader.load(
        path,
        (gltf) => {
          prepareGltfSharedAssets(gltf);
          cache.set(path, gltf);
          _loaderStats.loaded++;
          finish(gltf);
        },
        undefined,
        (err) => {
          _loaderStats.failed++;
          console.warn('[assets] 加载失败，将回退原语:', path, err?.message || err);
          finish(null);
        }
      );
    } catch (err) {
      _loaderStats.failed++;
      console.warn('[assets] 加载异常，将回退原语:', path, err?.message || err);
      finish(null);
    }
  });
  inflight.set(path, p);
  return p;
}

/** 标记材质上所有贴图为 shared（与缓存原件共用，禁止 dispose）。
 *  material.clone() 是浅拷贝，贴图对象仍与缓存原件共享，任何一个实例被
 *  dispose 掉都会让其余实例的贴图失效并触发反复重传。压缩后的 Meshy 模型
 *  每个仍带 3 张贴图（baseColor / metalRough / normal），只保护 .map
 *  远远不够，所以整槽位打 shared 标记。
 *  槽位清单与 utils.js 的 disposeObject3D 共用同一份 TEXTURE_SLOTS。 */
export function markTexturesShared(m) {
  if (!m) return;
  for (let i = 0; i < TEXTURE_SLOTS.length; i++) {
    const t = m[TEXTURE_SLOTS[i]];
    if (t && t.userData) t.userData.shared = true;
  }
}

/**
 * 克隆已加载场景（每次实例独立）
 * @param {object} gltf
 * @param {{ cloneMaterials?: boolean }} [opts] cloneMaterials=false 时跳过逐网格材质深克隆，供材质池直接绑定
 */
export function cloneGltfScene(gltf, opts) {
  if (!gltf?.scene) return null;
  prepareGltfSharedAssets(gltf);
  const cloneMaterials = opts?.cloneMaterials !== false;
  const root = gltf.scene.clone(true);
  if (cloneMaterials) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      // 几何体与缓存原件共享，标记 shared 防止 dispose 误销毁
      if (o.geometry) {
        if (!o.geometry.userData) o.geometry.userData = {};
        o.geometry.userData.shared = true;
      }
      if (o.material) {
        if (Array.isArray(o.material)) {
          const arr = new Array(o.material.length);
          for (let i = 0; i < o.material.length; i++) {
            const m = o.material[i];
            if (m) markTexturesShared(m);
            arr[i] = m ? m.clone() : m;
          }
          o.material = arr;
        } else {
          markTexturesShared(o.material);
          o.material = o.material.clone();
        }
      }
    });
  }
  // 动画
  const clips = gltf.animations ? gltf.animations.slice() : [];
  root.userData.gltfClips = clips;
  root.userData.fromGltf = true;
  root.userData.sharedSourceMaterials = !cloneMaterials;
  return root;
}

/**
 * 预加载指定资源定义列表（按需加载，支持并发限流防主线程卡顿）
 * @param {Array<{path:string}>} defs 资产定义数组
 * @param {(ratio:number, label:string)=>void} [onProgress]
 * @param {{ concurrency?: number, timeoutMs?: number }} [opts]
 */
export async function preloadAssets(defs, onProgress, opts) {
  const paths = new Set();
  for (const def of defs) if (def && hasGlb(def)) paths.add(def.path);
  const list = [...paths];
  if (!list.length) {
    try { onProgress?.(1, '使用程序化模型'); } catch (e) {}
    return { total: 0, ok: 0 };
  }
  let ok = 0, done = 0;
  try { onProgress?.(0.04, `加载模型 0/${list.length}`); } catch (e) {}
  const maxConc = Math.max(1, Math.min(list.length, opts?.concurrency || list.length));
  const loadOpts = opts?.timeoutMs !== undefined ? { timeoutMs: opts.timeoutMs } : undefined;
  let nextIdx = 0;
  const worker = async () => {
    while (nextIdx < list.length) {
      const idx = nextIdx++;
      const path = list[idx];
      try {
        const g = await loadGlb(path, loadOpts);
        if (g) ok++;
      } catch (e) {}
      done++;
      try { onProgress?.(done / list.length, `加载模型 ${done}/${list.length}`); } catch (e) {}
    }
  };
  const workers = [];
  for (let i = 0; i < maxConc; i++) workers.push(worker());
  await Promise.all(workers);
  return { total: list.length, ok };
}

/**
 * 预加载 manifest 中所有已配置 path 的资源
 * @param {(ratio:number, label:string)=>void} [onProgress]
 */
export async function preloadAllAssets(onProgress) {
  const defs = [
    ...Object.values(UNIT_ASSETS),
    ...Object.values(HERO_ASSETS),
    ...Object.values(BUILDING_ASSETS),
  ];
  return preloadAssets(defs, onProgress);
}

/**
 * 预加载一组单位类型对应的资产（用于按需加载）
 * @param {string[]} unitTypes UNITS key 列表
 */
export async function preloadUnits(unitTypes) {
  const defs = unitTypes.map(t => UNIT_ASSETS[t]).filter(Boolean);
  return preloadAssets(defs);
}

/** 启动时必需的核心资产（玩家英雄+双方城堡+初始兵种+矿场） */
export function getBootAssets() {
  return {
    units: ['pikeman', 'archer', 'griffin', 'swordsman'],
    heroes: ['player'],
    // 建筑总共 ~1.3MB，全部进首屏，避免后台竞态导致敌方城堡长时间停在原语
    buildings: ['castle_player', 'castle_enemy', 'mine_sawmill', 'mine_ore', 'mine_gold'],
  };
}

/** 后台预加载剩余资产（野怪+敌方英雄+精锐兵种） */
export function getBackgroundAssets() {
  return {
    units: ['champion', 'pikeman2', 'archer2', 'griffin2', 'swordsman2', 'champion2',
            'wolf', 'skeleton', 'orc', 'ghost', 'dragon'],
    heroes: ['enemy'],
    buildings: [],
  };
}

/**
 * 按分组预加载资产
 * @param {{units?:string[], heroes?:string[], buildings?:string[]}} groups
 * @param {(ratio:number, label:string)=>void} [onProgress]
 */
export async function preloadGroup(groups, onProgress, opts) {
  const defs = [];
  if (groups.units) for (const t of groups.units) if (UNIT_ASSETS[t]) defs.push(UNIT_ASSETS[t]);
  if (groups.heroes) for (const h of groups.heroes) if (HERO_ASSETS[h]) defs.push(HERO_ASSETS[h]);
  if (groups.buildings) for (const b of groups.buildings) if (BUILDING_ASSETS[b]) defs.push(BUILDING_ASSETS[b]);
  return preloadAssets(defs, onProgress, opts);
}

export function getCached(path) {
  return cache.get(path) || null;
}

export function getLoaderCacheStats() {
  return {
    cachedGlbs: cache.size,
    inflight: inflight.size,
    cacheHits: _loaderStats.cacheHits,
    loaded: _loaderStats.loaded,
    failed: _loaderStats.failed,
    timeouts: _loaderStats.timeouts,
  };
}
