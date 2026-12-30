// ================= 统一模型工厂（glTF 优先，原语回退） =================
import * as THREE from 'three';
import {
  makeUnit as makeUnitPrim,
  makeHero as makeHeroPrim,
  makeCastle as makeCastlePrim,
  makeMine as makeMinePrim,
  makePickup,
  makeArtifact,
  makeObstacle,
  makeTree,
} from '../models.js';
import {
  UNIT_ASSETS, HERO_ASSETS, BUILDING_ASSETS, TEAM_COLORS,
  SINGLE_MESH_TINT, SINGLE_MESH_EMISSIVE, hasGlb, isSingleMesh,
} from './manifest.js';
import { getCached, cloneGltfScene } from './loader.js';
import { makeGrandCastle, makeLandmarkMesh } from '../landmarks3d.js';
import { rigCharacterMesh } from './rigging.js';
import { createSculptedAngel } from './angel_model.js';

// 全局共享柔光接触阴影与分层雕纹阵营底座几何（零 GPU 显存增长）
let _contactShadowGeo = null;
let _contactShadowTex = null;
let _factionTorusGeo = null;
let _factionHaloGeo = null;
let _factionInnerBezelGeo = null;
let _factionStdOuterGeo = null;
let _factionEliteGeo = null;
let _factionEliteOuterGeo = null;
let _factionEliteBaseBezelGeo = null;
let _factionDiamondGeo = null;
let _ringPhaseSeq = 0;
const ELITE_RING_KEYS = new Set(['pikeman2', 'archer2', 'griffin2', 'swordsman2', 'champion2', 'angel', 'dragon']);
const UPGRADED_ELITE_KEYS = new Set(['pikeman2', 'archer2', 'swordsman2', 'griffin2', 'champion2']);
const _ELITE_GOLD_LIFT = new THREE.Color(0xfff1cf);
const _CB_TEAM_ALLY = new THREE.Color(0x56b4e9);
const _CB_TEAM_ENEMY = new THREE.Color(0xe66100);
const _isFactoryCbNow = () => typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');

function getContactShadowAssets() {
  if (!_contactShadowGeo) {
    _contactShadowGeo = new THREE.CircleGeometry(0.62, 24);
    _contactShadowGeo.rotateX(-Math.PI / 2);
    _contactShadowGeo.userData.shared = true;
  }
  if (!_contactShadowTex) {
    // Wave 91：像素级 C1 Cubic-Hermite Smoothstep 柔光接触阴影，四边外框 2px 数学锁定 alpha === 0（零色带、零方边）
    const S = 64;
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const data = img.data;
    const c = S * 0.5;
    const invR = 1 / (c - 2.0);
    for (let y = 0; y < S; y++) {
      const dy = (y + 0.5 - c) * invR;
      for (let x = 0; x < S; x++) {
        const dx = (x + 0.5 - c) * invR;
        const d = Math.hypot(dx, dy);
        const o = (y * S + x) * 4;
        data[o] = 26; data[o + 1] = 36; data[o + 2] = 52;
        if (d >= 1.0) { data[o + 3] = 0; continue; }
        const sm = d * d * (3 - 2 * d);
        const s = 1 - sm;
        const raw = 0.54 * (0.38 * s * s + 0.62 * s);
        data[o + 3] = Math.max(0, Math.min(255, Math.round(raw * 255)));
      }
    }
    ctx.putImageData(img, 0, 0);
    _contactShadowTex = new THREE.CanvasTexture(cv);
    _contactShadowTex.colorSpace = THREE.SRGBColorSpace;
    _contactShadowTex.wrapS = _contactShadowTex.wrapT = THREE.ClampToEdgeWrapping;
    _contactShadowTex.anisotropy = 4;
    _contactShadowTex.userData.shared = true;
  }
  return { geo: _contactShadowGeo, tex: _contactShadowTex };
}

export function addContactShadow(root, radius = 1.0, opacity = 0.82) {
  if (!root || root.userData.contactShadow) return null;
  const { geo, tex } = getContactShadowAssets();
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = 0.018;
  m.scale.setScalar(radius);
  m.castShadow = false;
  m.receiveShadow = false;
  m.renderOrder = 1;
  root.add(m);
  root.userData.contactShadow = m;
  return m;
}

/** 材质取数组化（glTF 材质可能是数组） */
function matsOf(mesh) {
  return Array.isArray(mesh.material) ? mesh.material : [mesh.material];
}

/**
 * 运行时判定「Meshy 单 mesh 模型」：所有网格节点都没有名字。
 * 不能只信 manifest 的 singleMesh 标记——资产管线随时可能把某个 key 底下的
 * glb 换成 Meshy 重制版（已实测发生：pikeman2 被换成无名 9MB 模型），
 * 标记来不及跟着改就会静默退化成「没有队伍色」。名字探测让它自愈。
 * 旧 Blender 模型的网格都有名字（TeamColor / WingL / Flag …），不会误判。
 * @param {THREE.Object3D} root
 */
function detectSingleMesh(root) {
  let meshes = 0, named = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    meshes++;
    if (o.name) named++;
  });
  return meshes > 0 && named === 0;
}

/**
 * Meshy 单 mesh 资产的材质规整：关掉原始自发光贴图、杜绝自阴影发黑与过曝反射。
 * Meshy 导出 emissiveFactor=[1,1,1] + emissiveTexture，配合 main.js 的
 * UnrealBloom threshold 0.85 会让整个模型糊成一团光。压缩管线会删
 * emissiveTexture，这里是运行时的第二道保险（两边都改才稳）。
 * 同时统一关闭角色自阴影（receiveShadow=false）、限幅 envMapIntensity<=0.46，
 * 并收敛过高的 metalness 防止低环境光下整模压黑。
 * @param {THREE.Object3D} root
 */
/**
 * 修复 GLB 网格中偶发的零长度或 NaN 顶点法线（幂等，按几何缓存一次执行，零额外内存分配）。
 * @param {THREE.Object3D} root
 */
function sanitizeGeometryNormals(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry) return;
    const geo = o.geometry;
    if (geo.userData?._normalsSanitized) return;
    const norm = geo.attributes?.normal;
    if (norm) {
      let fixed = false;
      for (let i = 0; i < norm.count; i++) {
        const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
        if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz) || (nx * nx + ny * ny + nz * nz) < 0.25) {
          norm.setXYZ(i, 0, 1, 0);
          fixed = true;
        }
      }
      if (fixed) norm.needsUpdate = true;
    }
    if (!geo.userData) geo.userData = {};
    geo.userData._normalsSanitized = true;
  });
}

const ANISO_SLOTS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'bumpMap', 'aoMap', 'alphaMap'];
function ensureTextureAnisotropy(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of matsOf(o)) {
      if (!m) continue;
      for (let i = 0; i < ANISO_SLOTS.length; i++) {
        const t = m[ANISO_SLOTS[i]];
        if (t && t.isTexture && (t.anisotropy || 1) < 4) t.anisotropy = 4;
      }
    }
  });
}

function normalizeSingleMeshMaterial(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    o.receiveShadow = false;
    for (const m of matsOf(o)) {
      if (!m) continue;
      if (m.emissive) {
        if (SINGLE_MESH_EMISSIVE <= 0) {
          m.emissive.setRGB(0, 0, 0);
          if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = 1.0;
          // emissive 为黑时 emissiveMap 无意义，摘掉省一次 2048² 采样
          if (m.emissiveMap) { m.emissiveMap = null; m.needsUpdate = true; }
        } else {
          m.emissive.multiplyScalar(SINGLE_MESH_EMISSIVE);
        }
      }
      // 收敛 Meshy 过高金属度（带/不带 MR 贴图），防止在 envMapIntensity<=0.48 下暗部压死发黑
      if (typeof m.metalness === 'number') {
        m.metalness = m.metalnessMap
          ? Math.min(m.metalness, 0.26)
          : Math.min(m.metalness, 0.14);
      }
      if (typeof m.roughness === 'number') {
        m.roughness = Math.min(0.76, Math.max(m.roughness, 0.46));
      }
      if (typeof m.envMapIntensity === 'number') m.envMapIntensity = 0.46;
    }
  });
}

/**
 * 建筑专用：Meshy PBR + 大地图阴影/ACES 下容易整模发黑成剪影。
 * 转 MeshLambert（与地形一致）、去掉 normal/MR、提亮 baseColor，保证远景可读。
 */
function hardenBuildingMaterials(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const srcList = matsOf(o);
    const next = srcList.map((src) => {
      if (!src) return src;
      if (src.userData?.buildingHardened) return src;
      const map = src.map || null;
      const color = src.color ? src.color.clone() : new THREE.Color(0xffffff);
      // 提亮：Meshy 贴图偏暗，再乘一点避免剪影
      color.multiplyScalar(1.45);
      color.r = Math.min(1, color.r);
      color.g = Math.min(1, color.g);
      color.b = Math.min(1, color.b);
      const mat = new THREE.MeshLambertMaterial({
        map,
        color,
        side: THREE.DoubleSide,
        transparent: !!src.transparent,
        depthWrite: !src.transparent,
        opacity: src.opacity ?? 1,
      });
      if (map) {
        map.colorSpace = THREE.SRGBColorSpace;
        map.needsUpdate = true;
      }
      mat.userData = { ...(src.userData || {}), buildingHardened: true };
      // 几何与贴图仍 shared，只换材质实例
      if (src.userData?.shared) mat.userData.shared = true;
      return mat;
    });
    o.material = next.length === 1 ? next[0] : next;
    o.castShadow = true;
    o.receiveShadow = false; // 大建筑自阴影容易涂黑
  });
}

/**
 * 整体色调偏移：把材质 color 往队伍色 lerp 一个小比例。
 * 用于 node/material 名全为 null 的 Meshy 模型——它们没法分部位染色，
 * 只能整体偏色，比例取小以保留贴图细节。
 * @param {THREE.Object3D} root
 * @param {THREE.Color} color
 * @param {number} amount 0..1
 * @returns {number} 被染色的材质数
 */
function applyGlobalTint(root, color, amount) {
  if (!(amount > 0)) return 0;
  let n = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of matsOf(o)) {
      if (!m || !m.color) continue;
      // 幂等：同一材质重复调用不会越染越深
      if (m.userData && m.userData.teamTinted) continue;
      if (!m.userData) m.userData = {};
      m.userData._preTintColor = m.color.clone();
      m.userData._tintAmt = amount;
      m.userData._tintMode = 'global';
      m.color.lerp(color, amount);
      m.userData.teamTinted = true;
      n++;
    }
  });
  return n;
}

/**
 * 给 glTF 模型上队伍色。
 * 旧 Blender 模型走「网格/材质名含 TeamColor」的分部位染色；
 * Meshy 单 mesh 模型（名字全 null，匹配必然落空）走整体色调偏移兜底。
 * @param {THREE.Object3D} root
 * @param {0|1} side
 * @param {import('./manifest.js').AssetDef} [def]
 * @param {boolean} [single] 已判定的 singleMesh 结果（省一次重复探测）
 */
function applyTeamColor(root, side, def, single = isSingleMesh(def)) {
  const color = new THREE.Color(side === 0 ? TEAM_COLORS.player : TEAM_COLORS.enemy);
  let tinted = 0;
  if (!single) {
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const matNames = matsOf(o).map((m) => (m && m.name) || '').join('|');
      const name = (o.name || '') + '|' + matNames;
      if (!/teamcolor/i.test(name)) return;
      for (const m of matsOf(o)) {
        if (m && m.color) {
          if (!m.userData) m.userData = {};
          if (!m.userData._preTintColor) m.userData._preTintColor = m.color.clone();
          m.userData._tintMode = 'part';
          m.color.copy(color);
          tinted++;
        }
      }
    });
  }
  // singleMesh，或者模型压根没有 TeamColor 命名（重导出后丢名字也能自愈）
  if (tinted === 0) {
    const amount = typeof def?.teamTint === 'number' ? def.teamTint : SINGLE_MESH_TINT;
    return applyGlobalTint(root, color, amount);
  }
  return tinted;
}

/**
 * Wave 88：全系 GLB 单位与英雄零 GC 实时 body.cb-mode 阵营躯干色调同步（仅改 m.color、不触碰 emissive，100% 兼容 flashHit 与 0 漂移还原）。
 */
function attachUnitCbBodySync(root, side, eliteKey, isElite, single) {
  if (!root || side === undefined) return;
  const entries = [];
  const meshes = [];
  const seen = new Set();
  const cbTeam = side === 0 ? _CB_TEAM_ALLY : _CB_TEAM_ENEMY;
  const pbrCfg = (!isElite && single && !root.userData?.skipSingleNorm) ? UNIT_PBR_BALANCE[eliteKey] : null;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    let p = o;
    while (p) { if (p.name === 'FactionRing') return; p = p.parent; }
    let matched = false;
    for (const m of matsOf(o)) {
      if (!m || !m.color || !m.userData?._tintMode) continue;
      matched = true;
      if (seen.has(m)) continue;
      seen.add(m);
      const stdCol = m.color.clone();
      const cbCol = m.userData._preTintColor ? m.userData._preTintColor.clone() : m.color.clone();
      if (m.userData._tintMode === 'part') {
        cbCol.copy(cbTeam);
      } else {
        const amt = Math.min(0.42, (m.userData._tintAmt || SINGLE_MESH_TINT) * 1.40);
        cbCol.lerp(cbTeam, amt);
      }
      if (isElite) {
        cbCol.lerp(_ELITE_GOLD_LIFT, 0.14);
        cbCol.multiplyScalar(1.01);
      } else if (pbrCfg) {
        if (pbrCfg.liftHex && pbrCfg.liftAmt > 0) {
          _PBR_LIFT_TMP.setHex(pbrCfg.liftHex);
          cbCol.lerp(_PBR_LIFT_TMP, pbrCfg.liftAmt);
        }
        cbCol.multiplyScalar(pbrCfg.boost);
      }
      cbCol.r = Math.min(1, cbCol.r);
      cbCol.g = Math.min(1, cbCol.g);
      cbCol.b = Math.min(1, cbCol.b);
      entries.push({ mat: m, stdCol, cbCol });
    }
    if (matched) meshes.push(o);
  });
  if (!entries.length) return;
  let lastCb = null;
  const syncCbBody = () => {
    const cb = _isFactoryCbNow();
    if (cb === lastCb) return;
    lastCb = cb;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      e.mat.color.copy(cb ? e.cbCol : e.stdCol);
    }
  };
  syncCbBody();
  for (let i = 0; i < meshes.length; i++) {
    const o = meshes[i];
    const prev = o.onBeforeRender;
    if (prev && prev !== THREE.Object3D.prototype.onBeforeRender) {
      o.onBeforeRender = function (...args) { syncCbBody(); prev.apply(this, args); };
    } else {
      o.onBeforeRender = syncCbBody;
    }
  }
  if (!root.userData) root.userData = {};
  root.userData.syncCbBody = syncCbBody;
}

// 全谱系基础/野怪/首领 Meshy 单位 PBR 暗部平衡档案：
// 温和提亮暗黑剪影（黑龙/恶狼/敌方黑骑士/游侠/兽人）并施加远低于 Bloom 阈值 (0.85) 的微弱暗部底辉，
// 保持 emissiveIntensity = 1.0 以确保 battle.flashHit 受击闪红后 100% 精确还原原自发光 hex！
const UNIT_PBR_BALANCE = {
  dragon:      { boost: 1.24, liftHex: 0x463448, liftAmt: 0.10, emissiveHex: 0x2e222e, metalMin: 0.22, metalMax: 0.30, roughMin: 0.40, roughMax: 0.58 },
  wolf:        { boost: 1.34, liftHex: 0x566478, liftAmt: 0.12, emissiveHex: 0x262c36, metalMin: 0.00, metalMax: 0.08, roughMin: 0.58, roughMax: 0.70 },
  goblin:      { boost: 1.22, liftHex: 0x4e5c3a, liftAmt: 0.10, emissiveHex: 0x323929, metalMin: 0.10, metalMax: 0.18, roughMin: 0.54, roughMax: 0.70 },
  hero_enemy:  { boost: 1.30, liftHex: 0x5e4048, liftAmt: 0.12, emissiveHex: 0x32242a, metalMin: 0.20, metalMax: 0.28, roughMin: 0.40, roughMax: 0.62 },
  archer:      { boost: 1.24, liftHex: 0x405640, liftAmt: 0.08, emissiveHex: 0x202720, metalMin: 0.10, metalMax: 0.18, roughMin: 0.52, roughMax: 0.68 },
  orc:         { boost: 1.20, liftHex: 0x524836, liftAmt: 0.07, emissiveHex: 0x242019, metalMin: 0.14, metalMax: 0.22, roughMin: 0.52, roughMax: 0.68 },
  pikeman:     { boost: 1.10, liftHex: 0,        liftAmt: 0,    emissiveHex: 0x17181c, metalMin: 0.20, metalMax: 0.28, roughMin: 0.44, roughMax: 0.64 },
  griffin:     { boost: 1.14, liftHex: 0x4e4434, liftAmt: 0.06, emissiveHex: 0x201e1c, metalMin: 0.14, metalMax: 0.24, roughMin: 0.48, roughMax: 0.65 },
  swordsman:   { boost: 1.10, liftHex: 0,        liftAmt: 0,    emissiveHex: 0x17181c, metalMin: 0.20, metalMax: 0.28, roughMin: 0.44, roughMax: 0.64 },
  champion:    { boost: 1.11, liftHex: 0x4c5468, liftAmt: 0.05, emissiveHex: 0x1d2028, metalMin: 0.22, metalMax: 0.28, roughMin: 0.40, roughMax: 0.62 },
  skeleton:    { boost: 1.10, liftHex: 0,        liftAmt: 0,    emissiveHex: 0x18181a, metalMin: 0.12, metalMax: 0.20, roughMin: 0.54, roughMax: 0.70 },
  hero_player: { boost: 1.12, liftHex: 0x4c5c76, liftAmt: 0.06, emissiveHex: 0x191c24, metalMin: 0.20, metalMax: 0.28, roughMin: 0.40, roughMax: 0.62 },
  ghost:       { boost: 1.04, liftHex: 0,        liftAmt: 0,    emissiveHex: 0x000000, metalMin: 0.06, metalMax: 0.16, roughMin: 0.38, roughMax: 0.56 },
};
const _PBR_LIFT_TMP = new THREE.Color();

/**
 * 基础/野怪/首领 Meshy 单位 PBR 暗部平衡微调：
 * 保留黑龙/恶狼/敌方骑士的暗黑奇幻压迫感，消除纯黑死区（dark < 14%, maxEnv <= 0.48, recvShadow = 0），
 * 并与 battle.flashHit 的 _origEmissiveHex 精确还原机制 100% 兼容。
 * @param {THREE.Object3D} root
 * @param {string} unitKey
 */
function applyUnitPbrBalance(root, unitKey) {
  const cfg = UNIT_PBR_BALANCE[unitKey];
  if (!cfg) return;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    let p = o;
    while (p) {
      if (p.name === 'FactionRing') return;
      p = p.parent;
    }
    o.receiveShadow = false;
    for (const m of matsOf(o)) {
      if (!m || m.userData?.pbrBalanced) continue;
      if (m.color) {
        if (cfg.liftHex && cfg.liftAmt > 0) {
          _PBR_LIFT_TMP.setHex(cfg.liftHex);
          m.color.lerp(_PBR_LIFT_TMP, cfg.liftAmt);
        }
        m.color.multiplyScalar(cfg.boost);
        m.color.r = Math.min(1, m.color.r);
        m.color.g = Math.min(1, m.color.g);
        m.color.b = Math.min(1, m.color.b);
      }
      if (typeof m.metalness === 'number' && typeof cfg.metalMin === 'number') {
        m.metalness = Math.min(cfg.metalMax, Math.max(m.metalness, cfg.metalMin));
      }
      if (typeof m.roughness === 'number' && typeof cfg.roughMin === 'number') {
        m.roughness = Math.min(cfg.roughMax, Math.max(m.roughness, cfg.roughMin));
      }
      if (typeof m.envMapIntensity === 'number') {
        m.envMapIntensity = Math.min(m.envMapIntensity, 0.46);
      }
      if (m.emissive && cfg.emissiveHex) {
        m.emissive.setHex(cfg.emissiveHex);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = 1.0;
      }
      if (m.userData) m.userData.pbrBalanced = true;
    }
  });
}

/**
 * 精锐二阶兵种（*2）鎏金精钢 PBR 材质质感微调：
 * 保持防泛光安全（emissiveIntensity=1 搭配极微暗金底光，保证 battle.flashHit 受击闪红与精准复原）、
 * envMapIntensity <= 0.48、receiveShadow=false、暗像素 < 16%，显著拉开与一阶兵种的精锐铠甲对比。
 * @param {THREE.Object3D} root
 */
function applyEliteGildedSheen(root) {
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    let p = o;
    while (p) {
      if (p.name === 'FactionRing') return;
      p = p.parent;
    }
    o.receiveShadow = false;
    for (const m of matsOf(o)) {
      if (!m || m.userData?.eliteGilded) continue;
      if (m.color) {
        m.color.lerp(_ELITE_GOLD_LIFT, 0.14);
        m.color.multiplyScalar(1.01);
        m.color.r = Math.min(1, m.color.r);
        m.color.g = Math.min(1, m.color.g);
        m.color.b = Math.min(1, m.color.b);
      }
      if (typeof m.metalness === 'number') {
        m.metalness = m.metalnessMap
          ? Math.min(0.32, Math.max(m.metalness, 0.24))
          : Math.min(0.28, Math.max(m.metalness, 0.22));
      }
      if (typeof m.roughness === 'number') {
        m.roughness = m.roughnessMap
          ? Math.min(0.66, Math.max(m.roughness, 0.50))
          : Math.min(0.54, Math.max(m.roughness, 0.42));
      }
      if (typeof m.envMapIntensity === 'number') {
        m.envMapIntensity = 0.46;
      }
      if (m.emissive) {
        m.emissive.setHex(0x251c0a);
        if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = 1.0;
      }
      if (m.userData) m.userData.eliteGilded = true;
    }
  });
}

/**
 * 分层雕纹战术阵营底座：
 * - 普通兵种：核心阵营光带 + 柔光外晕 + 温润古铜精钢内外压边（不含 0xfde047 金环，与精锐阶层一眼拉开）
 * - 精锐二阶（*2）与传奇/首领（angel / dragon）：双层同心皇家鎏金压边（保留 0xfde047 鎏金环）+ 4 枚四向鎏金菱形铭刻卡扣
 * 全部底座几何 100% 全局共享（userData.shared = true，GPU 压测严格 +0/+0），
 * 外缘半径严格收敛在单格六角内（含峰值脉动 <= 0.78），绝不越格或遮挡 #10f9a8 布阵环。
 * @param {THREE.Object3D} root
 * @param {0|1} side
 * @param {boolean} isElite
 */
function addFactionRing(root, side, isElite = false) {
  if (root.userData.ring) return root.userData.ring;
  const isEnemy = side === 1;
  const isCbNow = () => typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
  const stdHex = isEnemy ? 0xef4444 : 0x3b82f6;
  const cbHex = isEnemy ? 0xd55e00 : 0x56b4e9;
  let lastCb = isCbNow();
  const ringC = lastCb ? cbHex : stdHex;

  const group = new THREE.Group();
  group.name = 'FactionRing';

  if (!_factionTorusGeo) {
    _factionTorusGeo = new THREE.TorusGeometry(0.44, 0.064, 8, 32);
    _factionTorusGeo.userData.shared = true;
  }
  if (!_factionHaloGeo) {
    // 峰值脉动 1.06× 后最大半径 0.72 * 1.06 = 0.763 <= 0.78，严守单格六角内接圆边界
    _factionHaloGeo = new THREE.RingGeometry(0.48, 0.72, 32);
    _factionHaloGeo.userData.shared = true;
  }
  if (!_factionInnerBezelGeo) {
    _factionInnerBezelGeo = new THREE.TorusGeometry(0.366, 0.015, 6, 32);
    _factionInnerBezelGeo.userData.shared = true;
  }
  if (!_factionStdOuterGeo) {
    _factionStdOuterGeo = new THREE.TorusGeometry(0.516, 0.017, 6, 32);
    _factionStdOuterGeo.userData.shared = true;
  }
  if (!_factionEliteGeo) {
    _factionEliteGeo = new THREE.TorusGeometry(0.535, 0.024, 6, 36);
    _factionEliteGeo.userData.shared = true;
  }
  if (!_factionEliteOuterGeo) {
    _factionEliteOuterGeo = new THREE.TorusGeometry(0.618, 0.017, 6, 36);
    _factionEliteOuterGeo.userData.shared = true;
  }
  if (!_factionEliteBaseBezelGeo) {
    _factionEliteBaseBezelGeo = new THREE.TorusGeometry(0.642, 0.018, 6, 36);
    _factionEliteBaseBezelGeo.userData.shared = true;
  }
  if (!_factionDiamondGeo) {
    _factionDiamondGeo = new THREE.OctahedronGeometry(0.044, 0);
    _factionDiamondGeo.scale(1.06, 0.28, 1.06);
    _factionDiamondGeo.userData.shared = true;
  }

  // 实心阵营主环：自发光，暗处/阴影里也清晰可辨（Wave 61：微扁平浮雕环 + y=0.042 严控 minY >= 0，彻底消除 -0.016 地表穿透！）
  const torus = new THREE.Mesh(
    _factionTorusGeo,
    new THREE.MeshLambertMaterial({
      color: ringC,
      emissive: ringC,
      emissiveIntensity: isEnemy ? 0.72 : 0.76,
    })
  );
  torus.rotation.x = -Math.PI / 2;
  torus.scale.set(1, 1, 0.72);
  torus.position.y = 0.056;

  // 外圈柔光盘：俯视与低倾角下均扩大阵营可辨识面积，同时严守 <= 0.78 不越格
  const stdHaloOp = isEnemy ? 0.40 : 0.36;
  const cbHaloOp = isEnemy ? 0.54 : 0.50;
  const halo = new THREE.Mesh(
    _factionHaloGeo,
    new THREE.MeshBasicMaterial({
      color: ringC,
      transparent: true,
      opacity: lastCb ? cbHaloOp : stdHaloOp,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.030;
  halo.renderOrder = 2;

  // 内侧嵌槽金属收边：Wave 89 深锻钢石青对比框边，在高亮雪地/荒漠地表上牢牢托住阵营光环不发白
  const innerBezel = new THREE.Mesh(
    _factionInnerBezelGeo,
    new THREE.MeshLambertMaterial(isElite
      ? { color: 0x8f6b22, emissive: 0x422d08, emissiveIntensity: 0.48 }
      : { color: 0x46556c, emissive: 0x283448, emissiveIntensity: 0.65 })
  );
  innerBezel.rotation.x = -Math.PI / 2;
  innerBezel.position.y = 0.054;

  for (const m of [torus, halo, innerBezel]) {
    m.castShadow = false;
    m.receiveShadow = false;
    group.add(m);
  }

  if (isElite) {
    // 精锐二阶/传奇神话兵种：双层同心皇家鎏金压边（保留 0xfde047 金环标识）+ 深石青对比外框（雪地/荒漠高明度不融合）+ 四向鎏金菱形卡扣
    const goldRim = new THREE.Mesh(
      _factionEliteGeo,
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.90, depthWrite: false })
    );
    goldRim.rotation.x = -Math.PI / 2;
    goldRim.position.y = 0.058;
    goldRim.castShadow = false;
    goldRim.receiveShadow = false;
    group.add(goldRim);

    const royalOuterRim = new THREE.Mesh(
      _factionEliteOuterGeo,
      new THREE.MeshLambertMaterial({ color: 0xd9a028, emissive: 0x85580d, emissiveIntensity: 0.48 })
    );
    royalOuterRim.rotation.x = -Math.PI / 2;
    royalOuterRim.position.y = 0.052;
    royalOuterRim.castShadow = false;
    royalOuterRim.receiveShadow = false;
    group.add(royalOuterRim);

    const eliteContrastBezel = new THREE.Mesh(
      _factionEliteBaseBezelGeo,
      new THREE.MeshLambertMaterial({ color: 0x44536a, emissive: 0x283448, emissiveIntensity: 0.65 })
    );
    eliteContrastBezel.rotation.x = -Math.PI / 2;
    eliteContrastBezel.position.y = 0.046;
    eliteContrastBezel.castShadow = false;
    eliteContrastBezel.receiveShadow = false;
    group.add(eliteContrastBezel);

    const notchMat = new THREE.MeshLambertMaterial({
      color: 0xfef08a,
      emissive: 0xb45309,
      emissiveIntensity: 0.52,
    });
    const notchR = 0.578;
    const cardinalCoords = [
      [0, -notchR],
      [0, notchR],
      [notchR, 0],
      [-notchR, 0],
    ];
    for (const [nx, nz] of cardinalCoords) {
      const notch = new THREE.Mesh(_factionDiamondGeo, notchMat);
      notch.position.set(nx, 0.062, nz);
      notch.rotation.y = Math.PI / 4;
      notch.castShadow = false;
      notch.receiveShadow = false;
      group.add(notch);
    }
  } else {
    // 普通兵种：Wave 89 深锻铁石青对比外压边（高亮雪地/沙地对比清晰，绝不使用 0xfde047，与精锐层级分明）
    const stdOuterBezel = new THREE.Mesh(
      _factionStdOuterGeo,
      new THREE.MeshLambertMaterial({ color: 0x46556c, emissive: 0x283448, emissiveIntensity: 0.65 })
    );
    stdOuterBezel.rotation.x = -Math.PI / 2;
    stdOuterBezel.position.y = 0.054;
    stdOuterBezel.castShadow = false;
    stdOuterBezel.receiveShadow = false;
    group.add(stdOuterBezel);
  }

  // 脉冲：敌方明显（速度快/幅度大，峰值越过 bloom threshold 会轻微泛光），
  // 我方只做很慢的微弱呼吸。用 onBeforeRender 自驱，不依赖 battle.js /
  // map.js 的逐帧循环（那两个文件不归本 agent 所有）；取值只依赖绝对时间，
  // 因此同一帧被多个渲染 pass 重复调用也是幂等的。
  const speed = isEnemy ? 3.2 : 1.6;
  const amp = isEnemy ? 0.4 : 0.12;
  const ringSeq = ++_ringPhaseSeq;
  const phase = ((((ringSeq * 0.61803398875 + (Math.random() - 0.5) * 0.06) % 1) + 1) % 1) * Math.PI * 2;
  const baseEmissive = torus.material.emissiveIntensity;
  let baseOpacity = lastCb ? cbHaloOp : stdHaloOp;
  const syncCbColor = () => {
    const cb = isCbNow();
    if (cb !== lastCb) {
      lastCb = cb;
      const hex = cb ? cbHex : stdHex;
      torus.material.color.setHex(hex);
      torus.material.emissive.setHex(hex);
      halo.material.color.setHex(hex);
      baseOpacity = cb ? cbHaloOp : stdHaloOp;
      halo.material.opacity = baseOpacity;
    }
  };
  group.userData.syncCbColor = syncCbColor;
  torus.onBeforeRender = () => {
    syncCbColor();
    const rawNow = performance.now();
    const nowSec = Number.isFinite(rawNow) ? rawNow * 0.001 : 0;
    const ang = (((nowSec * speed) % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
    const s = Math.sin(ang + phase);
    torus.material.emissiveIntensity = baseEmissive * (1 + amp * s);
    halo.material.opacity = baseOpacity * (1 + amp * 1.2 * s);
    const k = 1 + (isEnemy ? 0.06 : 0.02) * s;
    halo.scale.set(k, k, 1);
  };

  root.add(group);
  root.userData.ring = group;
  return group;
}

/**
 * 出生时刻幂等锁定全模型材质的原始自发光基线（_origEmissiveHex / _origEmissiveIntensity）。
 * 彻底杜绝高倍速（2×/3×）或法术叠闪期间连续受击（battle.flashHit 重入）误把受击红/白高光写死为基线，
 * 同时严格跳过 FactionRing 阵营底座，确保地面光环永不受受击闪红污染。
 * @param {THREE.Object3D} root
 */
function freezeFlashHitBaseline(root) {
  if (!root) return;
  root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    let p = o;
    while (p) {
      if (p.name === 'FactionRing') return;
      p = p.parent;
    }
    for (const m of matsOf(o)) {
      if (!m || !m.emissive) continue;
      if (!m.userData) m.userData = {};
      if (m.userData._origEmissiveHex === undefined) {
        m.userData._origEmissiveHex = m.emissive.getHex();
      }
      if (m.userData._origEmissiveIntensity === undefined && typeof m.emissiveIntensity === 'number') {
        m.userData._origEmissiveIntensity = m.emissiveIntensity;
      }
      m.userData._flashBaseLocked = true;
    }
  });
}

/**
 * 临时将预绑定骨骼角色（如 createSculptedAngel）复原至 100% 确定性静息姿态，执行包围盒测量后无损恢复当前随机待机相位。
 * 彻底消除随机 idle 相位导致的高度归一化抖动与接地偏移（minY 误差恒定为 0）。
 */
function withDeterministicRestPose(root, fn) {
  const rig = root.userData?.rig;
  const bones = rig?.skeleton?.bones;
  if (!bones?.length) return fn();
  const restPos = rig.restBonePos;
  const savedPos = bones.map(b => b.position.clone());
  const savedQuats = bones.map(b => b.quaternion.clone());
  const savedScales = bones.map(b => b.scale.clone());
  for (let i = 0; i < bones.length; i++) {
    if (restPos && restPos[i]) bones[i].position.copy(restPos[i]);
    bones[i].quaternion.identity();
    bones[i].scale.set(1, 1, 1);
  }
  if (rig.rootBone && typeof rig.restRootY === 'number') rig.rootBone.position.y = rig.restRootY;
  root.updateMatrixWorld(true);
  if (rig.skeleton && typeof rig.skeleton.update === 'function') rig.skeleton.update();
  try {
    return fn();
  } finally {
    for (let i = 0; i < bones.length; i++) {
      bones[i].position.copy(savedPos[i]);
      bones[i].quaternion.copy(savedQuats[i]);
      bones[i].scale.copy(savedScales[i]);
    }
    root.updateMatrixWorld(true);
    if (rig.skeleton && typeof rig.skeleton.update === 'function') rig.skeleton.update();
  }
}

function finalize(root, def, side = undefined, rigKey = null) {
  if (!root) return null;
  // manifest 标记优先，名字探测兜底（资产被换成 Meshy 重制版时自愈）
  const single = isSingleMesh(def) || detectSingleMesh(root);
  // 商业级 GPU 骨骼绑定：对所有 Meshy 单网格角色在缩放落地前构建局部骨骼与 SkinnedMesh
  if (rigKey && !root.userData.hasSkeleton) {
    rigCharacterMesh(root, rigKey);
  }
  // 目标高度归一化：AI 生成的模型（Meshy）不论体型都被归一化到最长轴 ≈1.9，
  // 直接用固定 scale 会让相对体型全乱（实测黑龙 1.45 反而矮于枪兵 1.90）。
  // 改为按 manifest 的 targetH 把渲染高度对齐到设计值，换任何模型都自愈。
  // 必须放在下面 Box3 落地计算之前，否则抬升量会按旧尺寸算。
  if (def?.targetH) {
    const h0 = withDeterministicRestPose(root, () => {
      root.updateMatrixWorld(true);
      const b0 = new THREE.Box3().setFromObject(root);
      return b0.max.y - b0.min.y;
    });
    if (isFinite(h0) && h0 > 1e-4) root.scale.multiplyScalar(def.targetH / h0);
  } else if (def?.scale && def.scale !== 1) {
    root.scale.multiplyScalar(def.scale);   // 无 targetH 的资产（建筑）沿用固定倍率
  }
  if (def?.rotY) root.rotation.y += def.rotY;   // 朝向修正（glb 默认朝向 → 项目 -Y 前方）
  sanitizeGeometryNormals(root);
  ensureTextureAnisotropy(root);
  if (single && !root.userData.skipSingleNorm) normalizeSingleMeshMaterial(root);
  if (side !== undefined && !root.userData.skipTeamTint) {
    applyTeamColor(root, side, def, single);
  }
  const eliteKey = rigKey || root.userData.type;
  const isElite = UPGRADED_ELITE_KEYS.has(eliteKey);
  if (isElite) {
    applyEliteGildedSheen(root);
  } else if (single && !root.userData.skipSingleNorm && UNIT_PBR_BALANCE[eliteKey]) {
    applyUnitPbrBalance(root, eliteKey);
  }
  if (side !== undefined && !root.userData.skipTeamTint) {
    attachUnitCbBodySync(root, side, eliteKey, isElite, single);
  }
  // 在全部材质校准（队伍色 / 精锐鎏金 / PBR 暗部平衡 / 实时 cb-mode 同步）之后锁定出生自发光基线，保障连击闪红 0 漂移
  freezeFlashHitBaseline(root);
  // 兼容旧动画系统
  if (!root.userData.anim) root.userData.anim = {};
  root.userData.singleMesh = single;
  // 尝试绑定翅膀/旗帜节点供待机动画。
  // singleMesh 资产的 node 名全是 null，这里必然一个都匹配不到，直接跳过；
  // 它们的待机由 battle.js / map.js 中 userData.fromGltf 的整体呼吸起伏覆盖。
  if (!single) {
    root.traverse((o) => {
      const n = o.name || '';
      if (/wingl/i.test(n)) {
        root.userData.anim.wings = root.userData.anim.wings || [];
        root.userData.anim.wings[0] = o;
        root.userData.anim.wingBase = o.rotation.z;
      }
      if (/wingr/i.test(n)) {
        root.userData.anim.wings = root.userData.anim.wings || [];
        root.userData.anim.wings[1] = o;
        root.userData.anim.wingBase = root.userData.anim.wingBase ?? Math.abs(o.rotation.z);
      }
      if (/^flag$/i.test(n)) {
        root.userData.flag = o;
        root.userData.anim.flag = o;
      }
      if (/cape|teamcolor/i.test(n) && o.isMesh) root.userData.anim.cape = root.userData.anim.cape || o;
    });
    // wings 必须成对，只绑到一侧会让 battle.js 的 anim.wings[1] 取到 undefined 报错
    const w = root.userData.anim.wings;
    if (w && (!w[0] || !w[1])) delete root.userData.anim.wings;
  }
  root.userData.side = side;

  // 自动计算 yOffset：用包围盒最低点对齐到 y=0（地面）
  // 替代手动 yOffset，消除 Blender 测量与 Three.js 坐标系的偏差
  // Wave 79：完整在静息姿态（含全部骨骼四元数/缩放与 restRootY）下测量 minY，杜绝随机 idle 相位导致任何接地偏差！
  const minY = withDeterministicRestPose(root, () => {
    root.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(root).min.y;
  });
  const needsLift = !isFinite(minY) ? false : Math.abs(minY) > 0.0005;

  // ★ 永远套一层 wrapper（即使不需要抬升）。原因有二：
  //   1. 抬升：root.position.y = -minY 让模型最低点贴合 y=0
  //   2. **朝向解耦**：外部对 wrapper 调 lookAt()，颠簸/摇晃动画写在内层 root 上。
  //      若两者写在同一个对象上，three.js 对含 -Z 分量（朝北）的朝向会用
  //      (±180°, 180°−θ, ±180°) 这种退化欧拉表示，单独给 .x/.z 赋值会静默丢掉
  //      那对 ±180°，朝向被绕世界 X 轴镜像——实测正北误差 180°（倒着走）、
  //      东北/西北 90°（横着走）。结构统一后此类 bug 从根上不可能发生。
  const wrapper = new THREE.Object3D();
  wrapper.add(root);
  if (needsLift) root.position.y = -minY;
  // 先透传 userData（动画/队伍色等），再加光环。
  // 顺序反了的话，整体赋值会把 addFactionRing 刚写进 wrapper.userData 的
  // ring 引用冲掉，同时让 addFactionRing 的去重守卫失效。
  wrapper.userData = root.userData;
  root.userData.wrapper = wrapper;
  root.userData.root = root;
  // 倾斜动画节点：所有 rotation.x/.z 的颠簸摇晃都必须写这里，不要写 wrapper
  root.userData.animNode = root;
  // 队伍色环与柔光接地接触阴影加在 wrapper（地面层）：不随模型抬高，也不跟着颠簸倾斜
  if (side !== undefined) {
    const unitKey = rigKey || root.userData.type;
    addFactionRing(wrapper, side, ELITE_RING_KEYS.has(unitKey));
    const shR = rigKey === 'dragon' ? 1.55 : (rigKey === 'champion' || rigKey === 'champion2' || rigKey === 'hero_player' || rigKey === 'hero_enemy' ? 1.28 : 0.96);
    addContactShadow(wrapper, shR, 0.78);
  } else {
    addContactShadow(wrapper, 1.35, 0.65);
  }
  return wrapper;
}

/**
 * 创建单位
 * @param {string} type UNITS key
 * @param {0|1} side
 */
export function createUnit(type, side) {
  if (type === 'angel') {
    const angelRoot = createSculptedAngel(side);
    angelRoot.userData.type = 'angel';
    angelRoot.userData.skipSingleNorm = true;
    angelRoot.userData.skipTeamTint = true;
    return finalize(angelRoot, { targetH: 1.72 }, side, null);
  }
  const def = UNIT_ASSETS[type];
  if (def && hasGlb(def)) {
    const gltf = getCached(def.path);
    if (gltf) {
      const root = cloneGltfScene(gltf);
      if (root) {
        root.userData.type = type;
        return finalize(root, def, side, type);
      }
    }
  }
  const prim = makeUnitPrim(type, side);
  if (prim?.userData?.ring && !prim.userData.ring.name) {
    prim.userData.ring.name = 'FactionRing';
  }
  addContactShadow(prim, 0.88, 0.76);
  freezeFlashHitBaseline(prim);
  return prim;
}

/**
 * 创建英雄
 * @param {'player'|'enemy'} faction
 */
export function createHero(faction = 'player') {
  const key = faction === 'enemy' ? 'enemy' : 'player';
  const def = HERO_ASSETS[key];
  const side = faction === 'enemy' ? 1 : 0;
  if (def && hasGlb(def)) {
    const gltf = getCached(def.path);
    if (gltf) {
      const root = cloneGltfScene(gltf);
      if (root) return finalize(root, def, side, faction === 'enemy' ? 'hero_enemy' : 'hero_player');
    }
  }
  const prim = makeHeroPrim(faction);
  if (prim?.userData?.ring && !prim.userData.ring.name) {
    prim.userData.ring.name = 'FactionRing';
  }
  addContactShadow(prim, 1.24, 0.78);
  freezeFlashHitBaseline(prim);
  return prim;
}

/**
 * 创建城堡
 * @param {'player'|'enemy'} faction
 */
export function createCastle(faction = 'player', upgrades = {}) {
  // 使用高精度程序化纹理城堡（清晰石砖/屋瓦/火盆/旗帜，且支持随城镇建筑动态升级外观）
  const USE_GLB = false;
  const key = faction === 'enemy' ? 'castle_enemy' : 'castle_player';
  const def = BUILDING_ASSETS[key];
  if (USE_GLB && def && hasGlb(def)) {
    const gltf = getCached(def.path);
    if (gltf) {
      const root = cloneGltfScene(gltf);
      if (root) {
        root.traverse((o) => {
          if (/flag/i.test(o.name || '')) root.userData.flag = o;
          if (o.isMesh) o.receiveShadow = false;
        });
        return finalize(root, def, faction === 'enemy' ? 1 : 0);
      }
    }
  }
  return makeGrandCastle(faction, upgrades);
}

/** 创建大地图奇观地标模型 */
export function createLandmark(kind) {
  return makeLandmarkMesh(kind);
}

/**
 * 创建矿场
 * @param {'sawmill'|'ore'|'gold'} kind
 */
export function createMine(kind) {
  // 优先使用收藏级高精度程序化矿场（转动水车锯台、吊车滑轮、铸金矿车与铁道灯笼），严防旧单网格 GLB 意外覆盖
  const USE_GLB = false;
  const map = { sawmill: 'mine_sawmill', ore: 'mine_ore', gold: 'mine_gold' };
  const def = BUILDING_ASSETS[map[kind]];
  if (USE_GLB && def && hasGlb(def)) {
    const gltf = getCached(def.path);
    if (gltf) {
      const root = cloneGltfScene(gltf);
      if (root) {
        root.traverse((o) => {
          if (o.isMesh) {
            o.receiveShadow = false;
            for (const m of matsOf(o)) {
              if (!m) continue;
              if (typeof m.envMapIntensity === 'number') m.envMapIntensity = 0.36;
              if (typeof m.roughness === 'number') m.roughness = Math.max(m.roughness, 0.78);
              if (m.color) m.color.multiplyScalar(0.84);
            }
          }
        });
        return finalize(root, def);
      }
    }
  }
  const mine = makeMinePrim(kind);
  addContactShadow(mine, 1.38, 0.56);
  return mine;
}

export { makePickup, makeArtifact, makeObstacle, makeTree };
