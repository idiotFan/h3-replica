// ================= 雕塑级 PBR 骨骼绑定【圣殿天使】模型（6 阶圣杯传奇奇迹兵种） =================
// 分层雕花日轮十字金甲 + T形面甲苍蓝金辉双目 + 三层弧形渐变金尖圣羽翼 + 双层鎏金飘逸皇家披风 + 4 枚环绕圣光符文微粒，
// 搭载完整 13 骨骼 THREE.Bone 骨骼树与 AnimationMixer，支持 idle/walk/attack/hit/defend/cast/death/victory 全套骨骼动作。
import * as THREE from 'three';
import { createRigController, getClipsForArchetype } from './rigging.js';
import { getSharedMaterial } from '../perf_utils.js';

const SHARED_GEO = new Map();
const SHARED_TEX = new Map();
const _ANGEL_MAT_KEYS = new Set();
const _ANGEL_CB_SIDES = new Set();
const _ANGEL_CB_ENTRIES = [];
let _lastAngelCbState = null;

const _isAngelCbNow = () => typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
const _getAngelAniso = () => (typeof window !== 'undefined' && (window.innerWidth <= 900 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''))) ? 1 : 4;

function _lockAngelFlashBase(m) {
  if (!m) return m;
  if (!m.userData) m.userData = {};
  m.userData.shared = true;
  if (m.emissive) {
    if (m.userData._origEmissiveHex === undefined) {
      m.userData._origEmissiveHex = m.emissive.getHex();
    }
    if (m.userData._origEmissiveIntensity === undefined && typeof m.emissiveIntensity === 'number') {
      m.userData._origEmissiveIntensity = m.emissiveIntensity;
    }
    m.userData._flashBaseLocked = true;
  }
  return m;
}

function angelMat(key, factoryFn) {
  const fullKey = 'angel_' + key;
  _ANGEL_MAT_KEYS.add(fullKey);
  return getSharedMaterial(fullKey, () => _lockAngelFlashBase(factoryFn()));
}

function _applyAngelCbEntry(e, cb) {
  if (e.mat.color) e.mat.color.setHex(cb ? e.cbCol : e.stdCol);
  if (e.mat.emissive && e.stdEm !== undefined) {
    const emHex = cb ? e.cbEm : e.stdEm;
    e.mat.emissive.setHex(emHex);
    if (e.mat.userData) e.mat.userData._origEmissiveHex = emHex;
  }
  if (typeof e.mat.emissiveIntensity === 'number' && e.stdEmInt !== undefined) {
    const emInt = cb ? e.cbEmInt : e.stdEmInt;
    e.mat.emissiveIntensity = emInt;
    if (e.mat.userData) e.mat.userData._origEmissiveIntensity = emInt;
  }
}

function _syncAllAngelCbMaterials() {
  const cb = _isAngelCbNow();
  if (cb === _lastAngelCbState) return;
  _lastAngelCbState = cb;
  for (let i = 0; i < _ANGEL_CB_ENTRIES.length; i++) {
    _applyAngelCbEntry(_ANGEL_CB_ENTRIES[i], cb);
  }
}

export function getAngelPoolStats() {
  return {
    sharedGeos: SHARED_GEO.size,
    sharedTextures: SHARED_TEX.size,
    sharedMaterials: _ANGEL_MAT_KEYS.size,
    cbEntries: _ANGEL_CB_ENTRIES.length,
  };
}

function geoOf(k, make) {
  if (!SHARED_GEO.has(k)) {
    const g = make();
    if (!g.userData) g.userData = {};
    g.userData.shared = true;
    g.userData._normalsSanitized = true;
    SHARED_GEO.set(k, g);
  }
  return SHARED_GEO.get(k);
}

function getArmorTexture() {
  if (SHARED_TEX.has('angel_gold')) return SHARED_TEX.get('angel_gold');
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  // Wave 65/87：佛罗伦萨圣殿精锻金甲纹理（C∞ 双向周期对称锤纹金光 + 严整 32px 周期雕花浮雕，RepeatWrapping 横纵 seamX/seamY === 0！）
  const img = ctx.createImageData(S, S);
  const d = img.data;
  for (let y = 0; y < S; y++) {
    const ty = (y / S) * Math.PI * 2;
    for (let x = 0; x < S; x++) {
      const tx = (x / S) * Math.PI * 2;
      // 双向整数谐波锤锻金属起伏（x=0/S 与 y=0/S 严格周期连续，零接缝！）
      const wave = 0.50 + 0.24 * Math.cos(tx + ty) + 0.14 * Math.cos(tx - ty) + 0.12 * Math.cos(2 * ty);
      const r = Math.max(0, Math.min(255, Math.round(186 + wave * 68)));
      const g = Math.max(0, Math.min(255, Math.round(134 + wave * 88)));
      const b = Math.max(0, Math.min(255, Math.round(36 + wave * 78)));
      const o = (y * S + x) * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  // 严整 32px 整数周期雕花浮雕细纹与倒角金沿高光线（4 等分 128px，横纵无硬切接痕）
  ctx.strokeStyle = 'rgba(255,252,228,0.46)';
  ctx.lineWidth = 2;
  for (let y = 16; y < S; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(S, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(118,70,12,0.36)';
  ctx.lineWidth = 1.6;
  for (let x = 16; x < S; x += 32) {
    ctx.beginPath(); ctx.moveTo(x - 8, 0); ctx.lineTo(x - 8, S); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + 8, 0); ctx.lineTo(x + 8, S); ctx.stroke();
  }
  // 菱形圣殿花丝暗刻节点（严整 32px 居中网格，零边界截断）
  ctx.fillStyle = 'rgba(255,248,204,0.48)';
  for (let y = 16; y < S; y += 32) {
    for (let x = 16; x < S; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, y - 4.5); ctx.lineTo(x + 4.5, y); ctx.lineTo(x, y + 4.5); ctx.lineTo(x - 4.5, y);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = _getAngelAniso();
  tex.userData.shared = true;
  SHARED_TEX.set('angel_gold', tex);
  return tex;
}

function getFeatherTexture() {
  if (SHARED_TEX.has('angel_feather_v2')) return SHARED_TEX.get('angel_feather_v2');
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const ctx = cv.getContext('2d');
  // Wave 65：温润象牙白羽身渐过渡至鎏金香槟羽梢（HDR Bloom 安全，全光照下清晰呈现羽轴与羽丝层次）
  const gr = ctx.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0.00, '#f0ca68');
  gr.addColorStop(0.16, '#f4dfa4');
  gr.addColorStop(0.48, '#f0e7d4');
  gr.addColorStop(0.84, '#e6dac0');
  gr.addColorStop(1.00, '#d8c9a8');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 128);
  // 清晰羽毛中轴与双侧柔和羽枝高光/暗刻
  ctx.strokeStyle = 'rgba(136,98,36,0.58)';
  ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(32, 0); ctx.lineTo(32, 128); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,248,224,0.55)';
  ctx.lineWidth = 1.0;
  ctx.beginPath(); ctx.moveTo(33.5, 2); ctx.lineTo(33.5, 126); ctx.stroke();
  ctx.lineWidth = 1.2;
  for (let y = 6; y < 122; y += 8) {
    ctx.strokeStyle = y < 30 ? 'rgba(176,120,26,0.62)' : 'rgba(138,104,46,0.46)';
    ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(3, y + 11); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(61, y + 11); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = _getAngelAniso();
  tex.userData.shared = true;
  SHARED_TEX.set('angel_feather_v2', tex);
  return tex;
}

function getCapeTexture(side = 0) {
  const k = side === 1 ? 'angel_cape_enemy' : 'angel_cape_player';
  if (SHARED_TEX.has(k)) return SHARED_TEX.get(k);
  const W = 128, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  if (side === 1) {
    gr.addColorStop(0, '#82181d');
    gr.addColorStop(0.65, '#a82026');
    gr.addColorStop(1, '#580e13');
  } else {
    gr.addColorStop(0, '#193b88');
    gr.addColorStop(0.65, '#2458bf');
    gr.addColorStop(1, '#122962');
  }
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
  // 锦缎菱格暗纹
  ctx.strokeStyle = 'rgba(255,235,175,0.10)';
  ctx.lineWidth = 1.5;
  for (let y = -W; y < H + W; y += 26) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y + W); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(W, y); ctx.lineTo(0, y + W); ctx.stroke();
  }
  // 双侧与底摆鎏金绣边
  ctx.fillStyle = '#e5b842';
  ctx.fillRect(0, 0, 10, H);
  ctx.fillRect(W - 10, 0, 10, H);
  ctx.fillRect(0, H - 22, W, 22);
  ctx.strokeStyle = '#fff0b2';
  ctx.lineWidth = 2;
  ctx.strokeRect(14, 6, W - 28, H - 34);
  // 披风中轴金色神圣长十字徽纹
  ctx.fillStyle = 'rgba(244,204,88,0.86)';
  ctx.fillRect(W / 2 - 4, 34, 8, 132);
  ctx.fillRect(W / 2 - 24, 64, 48, 8);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = _getAngelAniso();
  tex.userData.shared = true;
  SHARED_TEX.set(k, tex);
  return tex;
}

function getRuneBladeTexture() {
  if (SHARED_TEX.has('angel_rune_blade')) return SHARED_TEX.get('angel_rune_blade');
  const W = 64, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  // Wave 65/91：炽金太阳圣剑核心到刃缘的焰光渐变 + 四边严格 C1 羽化至 alpha === 0（杜绝 AdditiveBlending 矩形硬边）
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  gr.addColorStop(0.00, 'rgba(255,254,232,0.0)');
  gr.addColorStop(0.08, 'rgba(255,254,232,0.92)');
  gr.addColorStop(0.38, 'rgba(255,216,82,0.78)');
  gr.addColorStop(0.76, 'rgba(255,156,28,0.46)');
  gr.addColorStop(0.96, 'rgba(255,136,18,0.0)');
  gr.addColorStop(1.00, 'rgba(255,136,18,0.0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,252,226,0.92)';
  ctx.lineWidth = 3.2;
  ctx.beginPath(); ctx.moveTo(32, 16); ctx.lineTo(32, 238); ctx.stroke();
  ctx.lineWidth = 2.0;
  for (let y = 30; y < 222; y += 26) {
    ctx.beginPath();
    ctx.moveTo(32, y - 9);
    ctx.lineTo(44, y);
    ctx.lineTo(32, y + 9);
    ctx.lineTo(20, y);
    ctx.closePath();
    ctx.stroke();
  }
  // 像素级横纵双向 C1 边界羽化，严格锁定 x=0, x=W-1, y=0, y=H-1 全部像素 alpha === 0
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    const ty = Math.min(y / 14, (H - 1 - y) / 18, 1);
    const wy = (y === 0 || y === H - 1) ? 0 : (ty * ty * (3 - 2 * ty));
    for (let x = 0; x < W; x++) {
      const tx = Math.min(x / 16, (W - 1 - x) / 16, 1);
      const wx = (x === 0 || x === W - 1) ? 0 : (tx * tx * (3 - 2 * tx));
      const o = (y * W + x) * 4 + 3;
      d[o] = Math.round(d[o] * wx * wy);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = _getAngelAniso();
  tex.userData.shared = true;
  SHARED_TEX.set('angel_rune_blade', tex);
  return tex;
}

function getCelestialSashTexture(side = 0) {
  const k = side === 1 ? 'angel_hip_sash_enemy' : 'angel_hip_sash_player';
  if (SHARED_TEX.has(k)) return SHARED_TEX.get(k);
  const W = 64, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const gr = ctx.createLinearGradient(0, 0, 0, H);
  if (side === 1) {
    gr.addColorStop(0, '#7c1419');
    gr.addColorStop(0.55, '#b82028');
    gr.addColorStop(1, '#580c11');
  } else {
    gr.addColorStop(0, '#163b96');
    gr.addColorStop(0.55, '#2b6ef0');
    gr.addColorStop(1, '#112c70');
  }
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);
  // 双侧鎏金丝织滚边与细金内线
  ctx.fillStyle = '#eec24a';
  ctx.fillRect(0, 0, 8, H);
  ctx.fillRect(W - 8, 0, 8, H);
  ctx.fillRect(0, H - 24, W, 24);
  ctx.strokeStyle = '#fff3be';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(11, 6, W - 22, H - 34);
  // 中轴圣光菱星金绣纹
  ctx.fillStyle = '#fde073';
  for (let y = 34; y < H - 36; y += 44) {
    ctx.beginPath();
    ctx.moveTo(W / 2, y - 10);
    ctx.lineTo(W / 2 + 8, y);
    ctx.lineTo(W / 2, y + 10);
    ctx.lineTo(W / 2 - 8, y);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = _getAngelAniso();
  tex.userData.shared = true;
  SHARED_TEX.set(k, tex);
  return tex;
}

function makePart(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = shadow;
  m.receiveShadow = false;
  return m;
}

/**
 * 构建完整分层 13 骨骼绑定雕塑级【圣殿天使】
 * @param {0|1} side
 * @returns {THREE.Object3D} 含 animNode / rig / hasSkeleton
 */
export function createSculptedAngel(side = 0) {
  const root = new THREE.Group();
  root.name = 'SculptedArchangel';

  const isEnemy = side === 1;
  const sideKey = isEnemy ? 'e' : 'p';
  const goldTex = getArmorTexture();
  const featherTex = getFeatherTexture();
  const capeTex = getCapeTexture(side);
  const hipSashTex = getCelestialSashTexture(side);
  const runeTex = getRuneBladeTexture();

  // Wave 65/84/Wave-12：全系 22 组雕塑级 PBR 材质通过 getSharedMaterial 全局池化共享（userData.shared = true + 出生即锁定 flashHit 基线，
  // 零重复 Shader 编译、零材质内存增长；accentMat 合并至同 cb-mode 阵营 sashMat 减少 1 组材质）
  const goldMat = angelMat('gold', () => new THREE.MeshStandardMaterial({
    map: goldTex, color: 0xf7d678, roughness: 0.27, metalness: 0.70,
    emissive: 0x6b4208, emissiveIntensity: 0.20, envMapIntensity: 0.48, side: THREE.DoubleSide,
  }));
  const ivoryMat = angelMat('ivory', () => new THREE.MeshStandardMaterial({
    color: 0xe5ddc9, roughness: 0.40, metalness: 0.16,
    emissive: 0x2a2214, emissiveIntensity: 0.08, envMapIntensity: 0.45, side: THREE.DoubleSide,
  }));
  const silverMat = angelMat('silver', () => new THREE.MeshStandardMaterial({
    color: 0xd4dde8, roughness: 0.26, metalness: 0.64,
    emissive: 0x1a2230, emissiveIntensity: 0.10, envMapIntensity: 0.46,
  }));
  const visorMat = angelMat('visor', () => new THREE.MeshStandardMaterial({
    color: 0x34435c, roughness: 0.34, metalness: 0.60,
    emissive: 0x182438, emissiveIntensity: 0.30, envMapIntensity: 0.44,
  }));
  // 面甲缝内苍蓝金辉神圣双目（小面积高清晰度，零泛光过曝）
  const eyeGlowMat = angelMat('eye_glow', () => new THREE.MeshStandardMaterial({
    color: 0xbae6fd, roughness: 0.16, metalness: 0.10,
    emissive: 0x38bdf8, emissiveIntensity: 1.05, envMapIntensity: 0.44,
  }));
  const eyePupilMat = angelMat('eye_pupil', () => new THREE.MeshStandardMaterial({
    color: 0xfff3b0, roughness: 0.14, metalness: 0.10,
    emissive: 0xfbbf24, emissiveIntensity: 0.92, envMapIntensity: 0.44,
  }));
  const robeMat = angelMat('robe', () => new THREE.MeshStandardMaterial({
    color: 0xd6ccb9, roughness: 0.76, metalness: 0.04, envMapIntensity: 0.42, side: THREE.DoubleSide,
  }));
  const sashMat = angelMat('sash_' + sideKey, () => new THREE.MeshStandardMaterial({
    color: isEnemy ? 0xb82428 : 0x1d4ed8, roughness: 0.54, metalness: 0.10,
    emissive: isEnemy ? 0x3e0e12 : 0x0e2458, emissiveIntensity: 0.32, envMapIntensity: 0.45, side: THREE.DoubleSide,
  }));
  const accentMat = sashMat;
  const hipBannerMat = angelMat('hip_banner_' + sideKey, () => new THREE.MeshStandardMaterial({
    map: hipSashTex, color: 0xffffff, roughness: 0.56, metalness: 0.12, envMapIntensity: 0.45, side: THREE.DoubleSide,
  }));
  const capeOuterMat = angelMat('cape_outer_' + sideKey, () => new THREE.MeshStandardMaterial({
    map: capeTex, color: 0xffffff, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.44, side: THREE.DoubleSide,
  }));
  const capeInnerMat = angelMat('cape_inner_' + sideKey, () => new THREE.MeshStandardMaterial({
    color: isEnemy ? 0xd9a74a : 0xc72834, roughness: 0.64, metalness: 0.14, envMapIntensity: 0.44, side: THREE.DoubleSide,
  }));
  const skinMat = angelMat('skin', () => new THREE.MeshStandardMaterial({
    color: 0xe2b896, roughness: 0.68, metalness: 0.02, envMapIntensity: 0.42,
  }));
  // Wave 65：校准圣翼主飞羽/中层覆羽/淡金羽梢的暖象牙金丝渐变，暮光与火山暗光下依然层次分明、绝不过曝白雾
  const featherMat = angelMat('feather', () => new THREE.MeshStandardMaterial({
    map: featherTex, color: 0xeae1cc, roughness: 0.52, metalness: 0.08,
    emissive: 0xffeec0, emissiveIntensity: 0.065, envMapIntensity: 0.46, side: THREE.DoubleSide,
  }));
  // 金尖中层覆羽材质（温润香槟金丝质感）
  const covertMat = angelMat('covert', () => new THREE.MeshStandardMaterial({
    map: featherTex, color: 0xf0d99e, roughness: 0.38, metalness: 0.36,
    emissive: 0x7c5508, emissiveIntensity: 0.11, envMapIntensity: 0.47, side: THREE.DoubleSide,
  }));
  // 外翼羽梢清朗淡金高光饰羽（克制自发光，HDR 下闪耀淡金丝边而绝不过曝）
  const paleGoldTipMat = angelMat('pale_gold_tip', () => new THREE.MeshStandardMaterial({
    color: 0xf7e4a4, roughness: 0.33, metalness: 0.46,
    emissive: 0x78560a, emissiveIntensity: 0.15, envMapIntensity: 0.47, side: THREE.DoubleSide,
  }));
  // Wave 44/65 象牙鎏金羽尖精锻刃饰与圣光背晕丝纹材质（严格防过曝、100% flashHit 还原）
  const gildedIvoryTipMat = angelMat('gilded_ivory_tip', () => new THREE.MeshStandardMaterial({
    color: 0xfcf0c6, roughness: 0.26, metalness: 0.56,
    emissive: 0x8a6410, emissiveIntensity: 0.20, envMapIntensity: 0.47, side: THREE.DoubleSide,
  }));
  const bladeMat = angelMat('blade', () => new THREE.MeshStandardMaterial({
    color: 0xfff0b8, roughness: 0.18, metalness: 0.48,
    emissive: 0xf7a418, emissiveIntensity: 0.78, envMapIntensity: 0.48,
  }));
  // 圣剑护手/剑首镶嵌蓝宝石/红宝石弧面主晶、暖金剑槽烈焰脊与白金太阳剑心脊材质（envMapIntensity <= 0.48）
  const hiltCabochonMat = angelMat('hilt_cab_' + sideKey, () => new THREE.MeshStandardMaterial({
    color: isEnemy ? 0xfb7185 : 0x60a5fa,
    roughness: 0.14, metalness: 0.22,
    emissive: isEnemy ? 0xc81e3a : 0x1d6ff2,
    emissiveIntensity: 0.72, envMapIntensity: 0.48,
  }));
  const fullerFlameMat = angelMat('fuller_flame', () => new THREE.MeshStandardMaterial({
    color: 0xffe48e, roughness: 0.16, metalness: 0.40,
    emissive: 0xff8c1a, emissiveIntensity: 0.86, envMapIntensity: 0.48,
  }));
  const fullerCoreMat = angelMat('fuller_core', () => new THREE.MeshStandardMaterial({
    color: 0xfff9e2, roughness: 0.14, metalness: 0.24,
    emissive: 0xffdc68, emissiveIntensity: 0.94, envMapIntensity: 0.48,
  }));
  const bladeAuraMat = angelMat('blade_aura', () => new THREE.MeshBasicMaterial({
    map: runeTex, color: 0xffd868, transparent: true, opacity: 0.38,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  const haloMat = angelMat('halo', () => new THREE.MeshStandardMaterial({
    color: 0xfcd048, roughness: 0.20, metalness: 0.50,
    emissive: 0xf59e0b, emissiveIntensity: 0.94, envMapIntensity: 0.47,
  }));

  // 1) 分层 13 骨骼树（节点名与 rigging.js buildAngelClips 严格对齐，boneCount === 13）
  const bRoot = new THREE.Bone(); bRoot.name = 'Root';
  const bPelvis = new THREE.Bone(); bPelvis.name = 'Pelvis'; bPelvis.position.set(0, 0.72, 0); bRoot.add(bPelvis);
  const bChest = new THREE.Bone(); bChest.name = 'Chest'; bChest.position.set(0, 0.34, 0); bPelvis.add(bChest);
  const bHead = new THREE.Bone(); bHead.name = 'Head'; bHead.position.set(0, 0.34, 0.02); bChest.add(bHead);

  const bArmL = new THREE.Bone(); bArmL.name = 'ArmL'; bArmL.position.set(-0.24, 0.22, 0); bChest.add(bArmL);
  const bForearmL = new THREE.Bone(); bForearmL.name = 'ForearmL'; bForearmL.position.set(-0.055, -0.24, 0.02); bArmL.add(bForearmL);

  const bArmR = new THREE.Bone(); bArmR.name = 'ArmR'; bArmR.position.set(0.24, 0.22, 0); bChest.add(bArmR);
  const bForearmR = new THREE.Bone(); bForearmR.name = 'ForearmR'; bForearmR.position.set(0.055, -0.24, 0.02); bArmR.add(bForearmR);

  const bWingLIn = new THREE.Bone(); bWingLIn.name = 'WingLInner'; bWingLIn.position.set(-0.14, 0.22, -0.14); bChest.add(bWingLIn);
  const bWingLOut = new THREE.Bone(); bWingLOut.name = 'WingLOuter'; bWingLOut.position.set(-0.46, 0.22, -0.06); bWingLIn.add(bWingLOut);

  const bWingRIn = new THREE.Bone(); bWingRIn.name = 'WingRInner'; bWingRIn.position.set(0.14, 0.22, -0.14); bChest.add(bWingRIn);
  const bWingROut = new THREE.Bone(); bWingROut.name = 'WingROuter'; bWingROut.position.set(0.46, 0.22, -0.06); bWingRIn.add(bWingROut);

  const bCape = new THREE.Bone(); bCape.name = 'Cape'; bCape.position.set(0, 0.22, -0.17); bChest.add(bCape);

  const bones = [bRoot, bPelvis, bChest, bHead, bArmL, bForearmL, bArmR, bForearmR, bWingLIn, bWingLOut, bWingRIn, bWingROut, bCape];
  root.add(bRoot);

  // 2) 下身：流畅折褶圣袍（带鎏金裙边）+ 实心叠层腹甲腰柱（无缝贯通髋部与胸甲，任何视角/动作零镂空！）+ 外倾绯红战裙 + 多层裙甲
  const skirt = makePart(geoOf('ang_skirt', () => new THREE.CylinderGeometry(0.18, 0.33, 0.64, 14)), robeMat, 0, -0.34, 0);
  const skirtHem = makePart(geoOf('ang_shem', () => new THREE.TorusGeometry(0.328, 0.022, 6, 18)), goldMat, 0, -0.65, 0, Math.PI / 2);
  const abdomenCore = makePart(geoOf('ang_abd_core', () => new THREE.CylinderGeometry(0.172, 0.192, 0.38, 12)), ivoryMat, 0, 0.15, 0);
  const waistJointBall = makePart(geoOf('ang_wjoint', () => new THREE.SphereGeometry(0.172, 12, 10)), ivoryMat, 0, 0.30, 0);
  const fauldRib1 = makePart(geoOf('ang_fauld1', () => new THREE.TorusGeometry(0.184, 0.028, 8, 16)), goldMat, 0, 0.09, 0, Math.PI / 2);
  const fauldRib2 = makePart(geoOf('ang_fauld2', () => new THREE.TorusGeometry(0.176, 0.026, 8, 16)), goldMat, 0, 0.18, 0, Math.PI / 2);
  const waistBelt = makePart(geoOf('ang_belt', () => new THREE.CylinderGeometry(0.205, 0.205, 0.125, 14)), goldMat, 0, 0.00, 0);
  // 浮雕分层腰带圣徽扣（八角金座 + 阵营深色珐琅凹嵌 + 细金十字饰条 + 中心圣光棱晶，饱满立体深度）
  const beltMedallion = new THREE.Group();
  beltMedallion.position.set(0, 0.00, 0.206);
  beltMedallion.add(
    makePart(geoOf('ang_bmed_base', () => new THREE.CylinderGeometry(0.088, 0.094, 0.022, 8)), goldMat, 0, 0, 0, Math.PI / 2, Math.PI / 8, 0, false),
    makePart(geoOf('ang_bmed_ring', () => new THREE.TorusGeometry(0.082, 0.013, 6, 16)), goldMat, 0, 0, 0.012, 0, 0, 0, false),
    makePart(geoOf('ang_bmed_enamel', () => new THREE.CylinderGeometry(0.068, 0.068, 0.024, 8)), accentMat, 0, 0, 0.006, Math.PI / 2, Math.PI / 8, 0, false),
    makePart(geoOf('ang_bmed_bar_h', () => new THREE.BoxGeometry(0.128, 0.015, 0.014)), goldMat, 0, 0, 0.018, 0, 0, 0, false),
    makePart(geoOf('ang_bmed_bar_v', () => new THREE.BoxGeometry(0.015, 0.128, 0.0165)), goldMat, 0, 0, 0.018, 0, 0, 0, false),
    makePart(geoOf('ang_buckle', () => new THREE.OctahedronGeometry(0.044, 0)), bladeMat, 0, 0, 0.026, 0, 0, 0, false)
  );
  const tabardF = makePart(geoOf('ang_tabard', () => new THREE.BoxGeometry(0.15, 0.56, 0.036)), sashMat, 0, -0.32, 0.275, -0.255);
  const tabardTrim = makePart(geoOf('ang_ttrim', () => new THREE.BoxGeometry(0.175, 0.055, 0.044)), goldMat, 0, -0.57, 0.340, -0.255);
  const tabardStripe = makePart(geoOf('ang_tstripe', () => new THREE.BoxGeometry(0.032, 0.48, 0.042)), goldMat, 0, -0.32, 0.283, -0.255);
  const tassetUpperGeo = geoOf('ang_tasset_u', () => new THREE.BoxGeometry(0.046, 0.22, 0.22));
  const tassetLowerGeo = geoOf('ang_tasset_l', () => new THREE.BoxGeometry(0.040, 0.18, 0.18));
  const tassetTrimGeo = geoOf('ang_tasset_tr', () => new THREE.BoxGeometry(0.054, 0.032, 0.23));
  const tassetFrontGeo = geoOf('ang_tasset_f', () => new THREE.BoxGeometry(0.125, 0.24, 0.036));
  const tassetFrontTrimGeo = geoOf('ang_tasset_ft', () => new THREE.BoxGeometry(0.135, 0.032, 0.042));
  // 飘逸天青鎏金双侧腰幡（绑定至 bPelvis，顺裙摆自然外垂至护胫两侧，零穿模）
  const makeHipSashGeo = (dir) => geoOf(dir < 0 ? 'ang_hip_sash_l' : 'ang_hip_sash_r', () => {
    const g = new THREE.PlaneGeometry(0.105, 0.56, 4, 8);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const t = (0.28 - y) / 0.56; // 0(腰扣) -> 1(下摆尖)
      // 柔和外展与轻盈 S 型迎风波纹
      const taper = t > 0.82 ? (1 - (t - 0.82) / 0.18 * 0.55) : (0.86 + t * 0.22);
      pos.setX(i, x * taper + dir * Math.sin(t * Math.PI * 1.15) * 0.022);
      pos.setZ(i, Math.sin(t * Math.PI) * 0.038 + t * t * 0.068);
    }
    g.computeVertexNormals();
    return g;
  });
  const hipClaspRingGeo = geoOf('ang_hsash_ring', () => new THREE.TorusGeometry(0.032, 0.008, 6, 12));
  const hipClaspGemGeo = geoOf('ang_hsash_gem', () => new THREE.OctahedronGeometry(0.022, 0));
  const hipTasselGeo = geoOf('ang_hsash_tassel', () => new THREE.ConeGeometry(0.022, 0.075, 4));
  for (const dir of [-1, 1]) {
    bPelvis.add(
      makePart(tassetUpperGeo, ivoryMat, dir * 0.24, -0.15, 0.0, 0, 0, dir * 0.26),
      makePart(tassetTrimGeo, goldMat, dir * 0.26, -0.24, 0.0, 0, 0, dir * 0.26),
      makePart(tassetLowerGeo, goldMat, dir * 0.285, -0.32, 0.0, 0, 0, dir * 0.28),
      makePart(tassetFrontGeo, ivoryMat, dir * 0.155, -0.16, 0.235, -0.25, dir * 0.30, dir * 0.12),
      makePart(tassetFrontTrimGeo, goldMat, dir * 0.168, -0.26, 0.262, -0.25, dir * 0.30, dir * 0.12)
    );
    const sashGrp = new THREE.Group();
    sashGrp.position.set(dir * 0.205, -0.02, 0.125);
    sashGrp.rotation.set(0.06, dir * 0.72, dir * 0.20);
    sashGrp.add(
      makePart(hipClaspRingGeo, goldMat, 0, 0.015, 0.012, 0, 0, 0, false),
      makePart(hipClaspGemGeo, bladeMat, 0, 0.015, 0.018, 0, 0, 0, false),
      makePart(makeHipSashGeo(dir), hipBannerMat, 0, -0.275, 0.010, 0, 0, 0, false),
      makePart(hipTasselGeo, goldMat, dir * 0.008, -0.575, 0.082, Math.PI, 0, 0, false)
    );
    bPelvis.add(sashGrp);
  }
  const legL = makePart(geoOf('ang_leg', () => new THREE.CylinderGeometry(0.065, 0.052, 0.54, 8)), silverMat, -0.10, -0.44, 0.02);
  const legR = makePart(geoOf('ang_leg', () => new THREE.CylinderGeometry(0.065, 0.052, 0.54, 8)), silverMat, 0.10, -0.44, 0.02);
  const kneeGeo = geoOf('ang_knee', () => new THREE.OctahedronGeometry(0.055, 0));
  const kneeL = makePart(kneeGeo, goldMat, -0.10, -0.38, 0.085);
  const kneeR = makePart(kneeGeo, goldMat, 0.10, -0.38, 0.085);
  const bootL = makePart(geoOf('ang_boot', () => new THREE.BoxGeometry(0.095, 0.085, 0.17)), goldMat, -0.10, -0.68, 0.06);
  const bootR = makePart(geoOf('ang_boot', () => new THREE.BoxGeometry(0.095, 0.085, 0.17)), goldMat, 0.10, -0.68, 0.06);
  bPelvis.add(skirt, skirtHem, abdomenCore, waistJointBall, fauldRib1, fauldRib2, waistBelt, beltMedallion, tabardF, tabardTrim, tabardStripe, legL, legR, kneeL, kneeR, bootL, bootR);

  // 3) 胸甲：象牙白精锻胸腹甲 + 鎏金雕花胸甲片 + 浮雕金日轮十字花丝胸徽（Embossed golden sunburst cross filigree crest）+ 颈柱
  const cuirass = makePart(geoOf('ang_chest', () => new THREE.CylinderGeometry(0.228, 0.172, 0.50, 14)), ivoryMat, 0, 0.06, 0);
  const chestPlate = makePart(geoOf('ang_cplate', () => new THREE.SphereGeometry(0.205, 12, 10)), goldMat, 0, 0.14, 0.065);
  chestPlate.scale.set(1.08, 1.04, 0.68);
  const plackart = makePart(geoOf('ang_plackart', () => new THREE.CylinderGeometry(0.185, 0.155, 0.22, 12)), goldMat, 0, -0.09, 0.025);
  const chestRibGeo = geoOf('ang_crib', () => new THREE.BoxGeometry(0.19, 0.030, 0.032));
  const ribL = makePart(chestRibGeo, goldMat, -0.09, 0.19, 0.175, 0, -0.22, -0.32);
  const ribR = makePart(chestRibGeo, goldMat, 0.09, 0.19, 0.175, 0, 0.22, 0.32);
  // 浮雕鎏金日轮十字花丝胸徽（8道放射日芒 + 马耳他扩翼金十字 + 金环镶座 + 炽金胸晶）
  const sunburstGroup = new THREE.Group();
  sunburstGroup.position.set(0, 0.145, 0.206);
  const crossArmGeo = geoOf('ang_sun_cross', () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）轮廓，确保胸徽十字臂法线 100% 朝外
    sh.moveTo(-0.012, 0);
    sh.lineTo(0.012, 0);
    sh.lineTo(0.028, 0.118);
    sh.lineTo(0, 0.138);
    sh.lineTo(-0.028, 0.118);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false });
    g.translate(0, 0, -0.007);
    g.computeVertexNormals();
    return g;
  });
  const raySpikeGeo = geoOf('ang_sun_ray', () => new THREE.ConeGeometry(0.011, 0.095, 4));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const arm = makePart(crossArmGeo, goldMat, 0, 0, 0, 0, 0, a, false);
    if (i === 2) arm.scale.set(1.0, 1.30, 1.0); // 下竖臂修长呈圣殿十字比例
    sunburstGroup.add(arm);
    // 对角放射日轮金芒
    const da = a + Math.PI / 4;
    const sp = makePart(raySpikeGeo, goldMat, Math.sin(da) * 0.068, Math.cos(da) * 0.068, -0.004, 0, 0, -da, false);
    sunburstGroup.add(sp);
  }
  const crestBezel = makePart(geoOf('ang_crest_bezel', () => new THREE.TorusGeometry(0.056, 0.012, 6, 16)), goldMat, 0, 0, 0.006, 0, 0, 0, false);
  const emblem = makePart(geoOf('ang_emblem', () => new THREE.OctahedronGeometry(0.052, 0)), bladeMat, 0, 0, 0.014, 0, 0, 0, false);
  sunburstGroup.add(crestBezel, emblem);
  const neckCore = makePart(geoOf('ang_neck', () => new THREE.CylinderGeometry(0.078, 0.095, 0.15, 10)), silverMat, 0, 0.32, 0.01);
  const collar = makePart(geoOf('ang_collar', () => new THREE.TorusGeometry(0.14, 0.038, 8, 16)), goldMat, 0, 0.29, 0, Math.PI / 2);
  const gorget = makePart(geoOf('ang_gorget', () => new THREE.TorusGeometry(0.162, 0.022, 6, 16)), ivoryMat, 0, 0.26, 0.02, Math.PI / 2);
  // 锁骨双侧炽天使鎏金花丝肩领拱饰（优雅围合胸甲上缘，零阻挡臂展）
  const epArchGeo = geoOf('ang_ep_arch', () => new THREE.BoxGeometry(0.11, 0.032, 0.165));
  const epInlayGeo = geoOf('ang_ep_inlay', () => new THREE.BoxGeometry(0.076, 0.038, 0.125));
  const epRivetGeo = geoOf('ang_ep_rivet', () => new THREE.OctahedronGeometry(0.022, 0));
  for (const dir of [-1, 1]) {
    const ep = new THREE.Group();
    ep.position.set(dir * 0.165, 0.248, 0.032);
    ep.rotation.set(0.14, -dir * 0.22, -dir * 0.24);
    ep.add(
      makePart(epArchGeo, goldMat, 0, 0, 0),
      makePart(epInlayGeo, ivoryMat, 0, 0.004, 0),
      makePart(epRivetGeo, accentMat, dir * 0.015, 0.016, 0.068, 0, 0, 0, false)
    );
    bChest.add(ep);
  }
  bChest.add(cuirass, chestPlate, plackart, ribL, ribR, sunburstGroup, neckCore, collar, gorget);

  // 4) 头部：圣翼战盔 + T形深钢面甲缝 + 苍蓝金辉神圣双目 + 鎏金冠冕太阳翼 + 双层圣光环 + 4 枚缓旋圣光符文微粒
  const head = makePart(geoOf('ang_head', () => new THREE.SphereGeometry(0.128, 12, 10)), skinMat, 0, 0.09, 0);
  const helmDome = makePart(geoOf('ang_hair', () => new THREE.SphereGeometry(0.144, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64)), goldMat, 0, 0.115, -0.01);
  const helmCheekL = makePart(geoOf('ang_cheek', () => new THREE.BoxGeometry(0.048, 0.12, 0.13)), ivoryMat, -0.108, 0.06, 0.035, 0, 0.25, 0.12);
  const helmCheekR = makePart(geoOf('ang_cheek', () => new THREE.BoxGeometry(0.048, 0.12, 0.13)), ivoryMat, 0.108, 0.06, 0.035, 0, -0.25, -0.12);
  const visorBar = makePart(geoOf('ang_visor_h', () => new THREE.BoxGeometry(0.15, 0.032, 0.04)), visorMat, 0, 0.105, 0.118, 0, 0, 0, false);
  // T形面甲缝内流线型尖细苍蓝金辉发光双目（雕塑渐细眉眼狭缝，非生硬方块！）
  const makeEyeSlitGeo = (dir) => geoOf(dir < 0 ? 'ang_eye_slit_l' : 'ang_eye_slit_r', () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）左右对称眼缝轮廓
    if (dir > 0) {
      sh.moveTo(-0.017, -0.002);
      sh.quadraticCurveTo(0.004, -0.0065, 0.018, 0.0055);
      sh.quadraticCurveTo(-0.002, 0.0085, -0.017, -0.002);
    } else {
      sh.moveTo(0.017, -0.002);
      sh.quadraticCurveTo(0.002, 0.0085, -0.018, 0.0055);
      sh.quadraticCurveTo(-0.004, -0.0065, 0.017, -0.002);
    }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.010, bevelEnabled: false });
    g.translate(0, 0, -0.005);
    g.computeVertexNormals();
    return g;
  });
  const eyeCoreGeo = geoOf('ang_eye_core_v2', () => new THREE.OctahedronGeometry(0.0065, 0));
  const eyeL = makePart(makeEyeSlitGeo(-1), eyeGlowMat, -0.041, 0.106, 0.135, 0, -0.18, 0.04, false);
  const eyeR = makePart(makeEyeSlitGeo(1), eyeGlowMat, 0.041, 0.106, 0.135, 0, 0.18, -0.04, false);
  const pupilL = makePart(eyeCoreGeo, eyePupilMat, -0.039, 0.106, 0.141, 0, 0, 0, false);
  pupilL.scale.set(1.5, 0.72, 0.7);
  const pupilR = makePart(eyeCoreGeo, eyePupilMat, 0.039, 0.106, 0.141, 0, 0, 0, false);
  pupilR.scale.set(1.5, 0.72, 0.7);
  const nasalGuard = makePart(geoOf('ang_nasal', () => new THREE.BoxGeometry(0.026, 0.11, 0.038)), goldMat, 0, 0.085, 0.128);
  const crown = makePart(geoOf('ang_crown', () => new THREE.TorusGeometry(0.138, 0.022, 6, 16)), goldMat, 0, 0.17, 0.01, Math.PI / 2 - 0.15);
  const helmComb = makePart(geoOf('ang_hcomb', () => new THREE.BoxGeometry(0.030, 0.095, 0.22)), goldMat, 0, 0.245, -0.02, -0.12);
  const diademCrest = makePart(geoOf('ang_diadem', () => new THREE.ConeGeometry(0.048, 0.145, 4)), goldMat, 0, 0.245, 0.125, 0.22, Math.PI / 4, 0);
  const diademGem = makePart(geoOf('ang_dgem', () => new THREE.OctahedronGeometry(0.034, 0)), bladeMat, 0, 0.195, 0.148, 0, 0, 0, false);
  const helmWingGeo = geoOf('ang_hwing', () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）轮廓，确保圣盔太阳翼正反面法线朝外
    sh.moveTo(0, -0.03);
    sh.quadraticCurveTo(0.06, -0.01, 0.125, 0.012);
    sh.quadraticCurveTo(0.105, 0.065, 0.155, 0.165);
    sh.quadraticCurveTo(0.055, 0.095, 0, 0);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false });
    g.computeVertexNormals();
    return g;
  });
  const helmWingL = makePart(helmWingGeo, goldMat, -0.128, 0.155, 0.02, 0.08, 2.55, 0.18);
  const helmWingR = makePart(helmWingGeo, goldMat, 0.128, 0.155, 0.02, 0.08, 0.59, -0.18);

  // 圣光双环 + 4 枚围绕光环缓慢公转的鎏金圣光符文微粒（挂于 bHead -> haloPivot -> HaloOrbit，非 Bone，保持 boneCount = 13！）
  const haloPivot = new THREE.Group();
  haloPivot.position.set(0, 0.36, -0.02);
  haloPivot.rotation.set(Math.PI / 2 - 0.12, 0, 0);
  const haloOuter = makePart(geoOf('ang_halo1', () => new THREE.TorusGeometry(0.23, 0.026, 8, 24)), haloMat, 0, 0, 0, 0, 0, 0, false);
  const haloInner = makePart(geoOf('ang_halo2', () => new THREE.TorusGeometry(0.155, 0.016, 6, 20)), bladeMat, 0, 0, 0, 0, 0, 0, false);
  // Wave 44 圣光环背面八芒日轮花丝背饰（紧凑收束于光环半径内，零影响 boneCount=13 与包围盒比例）
  const haloBackRing = makePart(geoOf('ang_halo_back_ring', () => new THREE.TorusGeometry(0.194, 0.0085, 6, 24)), gildedIvoryTipMat, 0, 0, -0.018, 0, 0, 0, false);
  const haloBackRayLong = geoOf('ang_halo_bray_l', () => new THREE.ConeGeometry(0.013, 0.088, 4));
  const haloBackRayShort = geoOf('ang_halo_bray_s', () => new THREE.ConeGeometry(0.010, 0.058, 4));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const isLong = i % 2 === 0;
    const rr = isLong ? 0.214 : 0.198;
    const bRay = makePart(isLong ? haloBackRayLong : haloBackRayShort, gildedIvoryTipMat,
      Math.cos(a) * rr, Math.sin(a) * rr, -0.020, 0, 0, a - Math.PI / 2, false);
    bRay.scale.set(1.0, 1.0, 0.42);
    haloBackRing.add(bRay);
  }
  const haloRayGeo = geoOf('ang_hray', () => new THREE.OctahedronGeometry(0.028, 0));
  const haloPearlGeo = geoOf('ang_hpearl', () => new THREE.OctahedronGeometry(0.015, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ray = makePart(haloRayGeo, fullerCoreMat, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0, 0, 0, 0, false);
    haloOuter.add(ray);
    // Wave 65：内圣光环四向圣辉珠饰，强化圣光环近景与逆光轮廓清晰度
    const pa = a + Math.PI / 4;
    const pearl = makePart(haloPearlGeo, fullerCoreMat, Math.cos(pa) * 0.155, Math.sin(pa) * 0.155, 0.008, 0, 0, 0, false);
    haloInner.add(pearl);
  }
  const haloOrbit = new THREE.Group();
  haloOrbit.name = 'HaloOrbit'; // 由 rigging.js buildAngelClips 驱动柔和公转
  const runeMoteGeo = geoOf('ang_rune_mote', () => new THREE.OctahedronGeometry(0.025, 0));
  const runeRingGeo = geoOf('ang_rune_ring', () => new THREE.TorusGeometry(0.034, 0.006, 5, 12));
  const runeSparkGeo = geoOf('ang_rune_spark', () => new THREE.OctahedronGeometry(0.012, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rx = Math.cos(a) * 0.345, ry = Math.sin(a) * 0.345;
    const rz = (i % 2 === 0 ? 0.032 : -0.032);
    const runeMote = makePart(runeMoteGeo, haloMat, rx, ry, rz, 0, 0, a, false);
    runeMote.scale.set(0.75, 1.65, 0.75);
    const runeRing = makePart(runeRingGeo, bladeMat, rx, ry, rz, Math.PI / 2, a, 0, false);
    const spark = makePart(runeSparkGeo, bladeMat, Math.cos(a - 0.18) * 0.315, Math.sin(a - 0.18) * 0.315, rz * 0.5, 0, 0, 0, false);
    haloOrbit.add(runeMote, runeRing, spark);
  }
  haloPivot.add(haloOuter, haloInner, haloBackRing, haloOrbit);
  bHead.add(head, helmDome, helmCheekL, helmCheekR, visorBar, eyeL, eyeR, pupilL, pupilR, nasalGuard, crown, helmComb, diademCrest, diademGem, helmWingL, helmWingR, haloPivot);

  // 5) 双臂：厚实球形肩/肘无缝装甲关节 + 雕塑多层炽天使鎏金象牙花丝翼甲护肩 + 宽厚臂甲护手 + 炽金符文能量鞘圣剑
  const pauldronGeo = geoOf('ang_pauld', () => new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.66));
  const pauldronEnamelGeo = geoOf('ang_pauld_enamel', () => new THREE.SphereGeometry(0.139, 12, 10, 0, Math.PI * 2, 0.12, Math.PI * 0.44));
  const pauldronRimGeo = geoOf('ang_pauld_rim', () => new THREE.TorusGeometry(0.126, 0.016, 6, 16));
  const pauldronSubGeo = geoOf('ang_pauld_sub', () => new THREE.CylinderGeometry(0.118, 0.140, 0.08, 10, 1, true));
  const pauldronFinGeo = geoOf('ang_pauld_fin', () => new THREE.BoxGeometry(0.028, 0.068, 0.18));
  const pauldronGemGeo = geoOf('ang_pauld_gem', () => new THREE.OctahedronGeometry(0.026, 0));
  const makePauldronWingletGeo = (dir) => geoOf(dir < 0 ? 'ang_pauld_wing_l' : 'ang_pauld_wing_r', () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）左右对称护肩小翼，消除左右绕序反转
    if (dir > 0) {
      sh.moveTo(0, -0.035);
      sh.quadraticCurveTo(0.050, -0.025, 0.105, -0.015);
      sh.quadraticCurveTo(0.090, 0.032, 0.125, 0.095);
      sh.quadraticCurveTo(0.055, 0.055, 0, 0);
    } else {
      sh.moveTo(0, 0);
      sh.quadraticCurveTo(-0.055, 0.055, -0.125, 0.095);
      sh.quadraticCurveTo(-0.090, 0.032, -0.105, -0.015);
      sh.quadraticCurveTo(-0.050, -0.025, 0, -0.035);
    }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.016, bevelEnabled: false });
    g.translate(0, 0, -0.008);
    g.computeVertexNormals();
    return g;
  });
  const shoulderJointGeo = geoOf('ang_sh_joint', () => new THREE.SphereGeometry(0.082, 10, 8));
  const upperArmGeo = geoOf('ang_uarm', () => new THREE.CylinderGeometry(0.074, 0.066, 0.28, 10));
  const bicepCuffGeo = geoOf('ang_bicep_cuff', () => new THREE.CylinderGeometry(0.081, 0.074, 0.15, 10));
  const bicepRimGeo = geoOf('ang_bicep_rim', () => new THREE.TorusGeometry(0.079, 0.014, 6, 14));
  const elbowCopGeo = geoOf('ang_elbow', () => new THREE.SphereGeometry(0.070, 10, 8));
  const elbowWingGeo = geoOf('ang_ewing', () => new THREE.ConeGeometry(0.045, 0.11, 4));
  const foreArmGeo = geoOf('ang_farm', () => new THREE.CylinderGeometry(0.066, 0.058, 0.26, 10));
  const vambraceRimGeo = geoOf('ang_vrim', () => new THREE.TorusGeometry(0.066, 0.015, 6, 14));
  const gauntletGeo = geoOf('ang_hand', () => new THREE.SphereGeometry(0.062, 10, 8));

  bArmL.add(
    makePart(shoulderJointGeo, goldMat, 0.0, 0.0, 0.0),
    makePart(pauldronGeo, goldMat, -0.02, 0.05, 0, 0, 0, 0.35),
    makePart(pauldronEnamelGeo, ivoryMat, -0.024, 0.052, 0, 0, 0, 0.35),
    makePart(pauldronRimGeo, goldMat, -0.042, 0.012, 0, Math.PI / 2, 0.36, 0),
    makePart(pauldronSubGeo, ivoryMat, -0.05, -0.02, 0, 0, 0, 0.38),
    makePart(pauldronFinGeo, goldMat, -0.02, 0.125, 0, 0, 0, 0.32),
    makePart(makePauldronWingletGeo(-1), goldMat, -0.085, 0.082, -0.025, 0.10, 0.34, 0.18),
    makePart(pauldronGemGeo, accentMat, -0.075, 0.055, 0.112, 0, -0.42, 0, false),
    makePart(upperArmGeo, ivoryMat, -0.028, -0.12, 0.01, -0.08, 0, -0.22),
    makePart(bicepCuffGeo, goldMat, -0.028, -0.125, 0.01, -0.08, 0, -0.22),
    makePart(bicepRimGeo, ivoryMat, -0.016, -0.065, 0.006, Math.PI / 2 - 0.08, 0, -0.22),
    makePart(bicepRimGeo, goldMat, -0.040, -0.185, 0.014, Math.PI / 2 - 0.08, 0, -0.22)
  );
  bForearmL.add(
    makePart(elbowCopGeo, goldMat, 0, 0, 0),
    makePart(elbowWingGeo, goldMat, -0.055, 0.01, -0.02, 0, 0, 1.25),
    makePart(foreArmGeo, goldMat, -0.01, -0.11, 0.045, -0.38, 0, -0.08),
    makePart(vambraceRimGeo, ivoryMat, -0.006, -0.06, 0.026, Math.PI / 2 - 0.38, 0, -0.08),
    makePart(vambraceRimGeo, ivoryMat, -0.014, -0.18, 0.075, Math.PI / 2 - 0.38, 0, -0.08),
    makePart(gauntletGeo, goldMat, -0.02, -0.22, 0.095)
  );

  bArmR.add(
    makePart(shoulderJointGeo, goldMat, 0.0, 0.0, 0.0),
    makePart(pauldronGeo, goldMat, 0.02, 0.05, 0, 0, 0, -0.35),
    makePart(pauldronEnamelGeo, ivoryMat, 0.024, 0.052, 0, 0, 0, -0.35),
    makePart(pauldronRimGeo, goldMat, 0.042, 0.012, 0, Math.PI / 2, -0.36, 0),
    makePart(pauldronSubGeo, ivoryMat, 0.05, -0.02, 0, 0, 0, -0.38),
    makePart(pauldronFinGeo, goldMat, 0.02, 0.125, 0, 0, 0, -0.32),
    makePart(makePauldronWingletGeo(1), goldMat, 0.085, 0.082, -0.025, 0.10, -0.34, -0.18),
    makePart(pauldronGemGeo, accentMat, 0.075, 0.055, 0.112, 0, 0.42, 0, false),
    makePart(upperArmGeo, ivoryMat, 0.028, -0.12, 0.01, -0.08, 0, 0.22),
    makePart(bicepCuffGeo, goldMat, 0.028, -0.125, 0.01, -0.08, 0, 0.22),
    makePart(bicepRimGeo, ivoryMat, 0.016, -0.065, 0.006, Math.PI / 2 - 0.08, 0, 0.22),
    makePart(bicepRimGeo, goldMat, 0.040, -0.185, 0.014, Math.PI / 2 - 0.08, 0, 0.22)
  );
  bForearmR.add(
    makePart(elbowCopGeo, goldMat, 0, 0, 0),
    makePart(elbowWingGeo, goldMat, 0.055, 0.01, -0.02, 0, 0, -1.25),
    makePart(foreArmGeo, goldMat, 0.01, -0.11, 0.052, -0.44, 0, 0.08),
    makePart(vambraceRimGeo, ivoryMat, 0.006, -0.06, 0.030, Math.PI / 2 - 0.44, 0, 0.08),
    makePart(vambraceRimGeo, ivoryMat, 0.014, -0.18, 0.084, Math.PI / 2 - 0.44, 0, 0.08),
    makePart(gauntletGeo, goldMat, 0.02, -0.22, 0.108)
  );

  // 炽金符文圣剑（翼形护手双面弧面宝晶 + 鎏金日轮剑首冠饰 + 暖金剑槽烈焰符脊 + 叠加符文光鞘，100% 共享缓存几何！）
  const sword = new THREE.Group();
  sword.position.set(0.025, -0.21, 0.125);
  sword.rotation.set(0.68, 0, -0.08);
  const guardWingGeo = geoOf('ang_gwing', () => new THREE.ConeGeometry(0.045, 0.16, 4));
  const gripRingGeo = geoOf('ang_hilt_ring', () => new THREE.TorusGeometry(0.028, 0.006, 5, 12));
  const guardBezelGeo = geoOf('ang_guard_bezel', () => new THREE.TorusGeometry(0.042, 0.0085, 6, 12));
  const guardCabGeo = geoOf('ang_guard_cab', () => new THREE.SphereGeometry(0.036, 10, 8));
  const guardFinialGeo = geoOf('ang_guard_finial', () => new THREE.OctahedronGeometry(0.024, 0));
  const pommelSunGeo = geoOf('ang_pommel_sun', () => new THREE.TorusGeometry(0.056, 0.009, 6, 14));
  const pommelRayGeo = geoOf('ang_pommel_ray', () => new THREE.ConeGeometry(0.013, 0.044, 4));
  const pommelGemGeo = geoOf('ang_pommel_gem', () => new THREE.SphereGeometry(0.024, 8, 8));
  const fullerNodeGeo = geoOf('ang_fuller_node', () => new THREE.OctahedronGeometry(0.022, 0));
  sword.add(
    // 剑柄、缠金握环与雕塑日轮剑首冠饰（Sunburst pommel crown）
    makePart(geoOf('ang_hilt', () => new THREE.CylinderGeometry(0.024, 0.024, 0.24, 8)), goldMat, 0, -0.08, 0),
    makePart(gripRingGeo, ivoryMat, 0, -0.02, 0, Math.PI / 2, 0, 0, false),
    makePart(gripRingGeo, goldMat,  0, -0.08, 0, Math.PI / 2, 0, 0, false),
    makePart(gripRingGeo, ivoryMat, 0, -0.14, 0, Math.PI / 2, 0, 0, false),
    makePart(geoOf('ang_pommel', () => new THREE.OctahedronGeometry(0.050, 0)), goldMat, 0, -0.22, 0),
    makePart(pommelSunGeo, goldMat, 0, -0.22, 0, 0, 0, 0, false),
    makePart(pommelGemGeo, hiltCabochonMat, 0, -0.22,  0.032, 0, 0, 0, false),
    makePart(pommelGemGeo, hiltCabochonMat, 0, -0.22, -0.032, 0, 0, 0, false),
    makePart(pommelRayGeo, goldMat,  0.068, -0.22, 0, 0, 0, -Math.PI / 2, false),
    makePart(pommelRayGeo, goldMat, -0.068, -0.22, 0, 0, 0,  Math.PI / 2, false),
    makePart(pommelRayGeo, goldMat,  0,     -0.285, 0, 0, 0, Math.PI, false),
    makePart(pommelRayGeo, goldMat,  0,     -0.22,  0.060,  Math.PI / 2, 0, 0, false),
    // 翼形护手横档 + 双端金棱饰珠 + 双面蓝/红宝石弧面主晶及金爪戒托（Cross-guard cabochon gem）
    makePart(geoOf('ang_guard', () => new THREE.BoxGeometry(0.32, 0.055, 0.068)), goldMat, 0, 0.04, 0),
    makePart(geoOf('ang_ricasso', () => new THREE.BoxGeometry(0.115, 0.062, 0.052)), goldMat, 0, 0.088, 0, 0, 0, 0, false),
    makePart(guardWingGeo, goldMat, -0.17, 0.09, 0, 0, 0, 0.42),
    makePart(guardWingGeo, goldMat,  0.17, 0.09, 0, 0, 0, -0.42),
    makePart(guardFinialGeo, bladeMat, -0.205, 0.145, 0, 0, 0, 0.42, false),
    makePart(guardFinialGeo, bladeMat,  0.205, 0.145, 0, 0, 0, -0.42, false),
    makePart(guardBezelGeo, goldMat, 0, 0.04,  0.036, 0, 0, 0, false),
    makePart(guardBezelGeo, goldMat, 0, 0.04, -0.036, 0, 0, 0, false),
    makePart(guardCabGeo, hiltCabochonMat, 0, 0.04,  0.042, 0, 0, 0, false),
    makePart(guardCabGeo, hiltCabochonMat, 0, 0.04, -0.042, 0, 0, 0, false),
    // 实心圣光阔剑身 + 鎏金剑脊 + 暖金剑槽烈焰脊 + Wave 65/93 白金炽阳剑心芯丝（加厚防 24m 侧视亚像素消失，严格阶梯厚度零共面）+ 符文光鞘
    makePart(geoOf('ang_blade', () => new THREE.BoxGeometry(0.098, 0.94, 0.036)), bladeMat, 0, 0.53, 0, 0, 0, 0, false),
    makePart(geoOf('ang_fuller', () => new THREE.BoxGeometry(0.028, 0.78, 0.044)), goldMat, 0, 0.46, 0, 0, 0, 0, false),
    makePart(geoOf('ang_fuller_flame', () => new THREE.BoxGeometry(0.017, 0.74, 0.052)), fullerFlameMat, 0, 0.50, 0, 0, 0, 0, false),
    makePart(geoOf('ang_blade_core_spine', () => new THREE.BoxGeometry(0.012, 0.80, 0.057)), fullerCoreMat, 0, 0.54, 0, 0, 0, 0, false),
    makePart(fullerNodeGeo, fullerCoreMat, 0, 0.24, 0, 0, 0, 0, false),
    makePart(fullerNodeGeo, fullerCoreMat, 0, 0.50, 0, 0, 0, 0, false),
    makePart(fullerNodeGeo, fullerCoreMat, 0, 0.76, 0, 0, 0, 0, false),
    makePart(geoOf('ang_tip', () => new THREE.ConeGeometry(0.052, 0.22, 4)), bladeMat, 0, 1.10, 0, 0, Math.PI / 4, 0, false),
    makePart(geoOf('ang_aura_blade', () => new THREE.BoxGeometry(0.165, 1.04, 0.062)), bladeAuraMat, 0, 0.58, 0, 0, 0, 0, false),
    makePart(geoOf('ang_aura_tip', () => new THREE.ConeGeometry(0.095, 0.30, 4)), bladeAuraMat, 0, 1.18, 0, 0, Math.PI / 4, 0, false)
  );
  bForearmR.add(sword);

  // 6) 三层雕塑弯弧渐细圣羽翼（优雅弧弯主飞羽 + 丰满次级飞羽 + 金尖覆羽 + 鎏金翼肩护甲，正绕序左右对称几何！）
  const makePrimaryGeo = (dir) => geoOf(dir < 0 ? 'ang_fth_prim_l' : 'ang_fth_prim_r', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    if (dir > 0) {
      sh.quadraticCurveTo(0.072, 0.20, 0.058, 0.52);
      sh.quadraticCurveTo(0.036, 0.72, 0.018, 0.84);
      sh.quadraticCurveTo(-0.016, 0.68, -0.048, 0.26);
    } else {
      sh.quadraticCurveTo(0.048, 0.26, 0.016, 0.68);
      sh.quadraticCurveTo(-0.018, 0.84, -0.036, 0.72);
      sh.quadraticCurveTo(-0.058, 0.52, -0.072, 0.20);
    }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.013, bevelEnabled: false });
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setZ(i, pos.getZ(i) - Math.pow(Math.max(0, y), 1.8) * 0.075);
    }
    g.computeVertexNormals();
    g.center();
    return g;
  });
  const secondaryFeatherGeo = geoOf('ang_fth_sec', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.quadraticCurveTo(0.072, 0.18, 0.052, 0.48);
    sh.quadraticCurveTo(0.018, 0.64, 0, 0.70);
    sh.quadraticCurveTo(-0.018, 0.64, -0.052, 0.48);
    sh.quadraticCurveTo(-0.072, 0.18, 0, 0);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false });
    g.center();
    return g;
  });
  const wingGuardGeo = geoOf('ang_wguard', () => new THREE.BoxGeometry(0.24, 0.13, 0.075));
  const wingGuardTrimGeo = geoOf('ang_wgtrim', () => new THREE.BoxGeometry(0.26, 0.036, 0.088));
  const wingJointCapGeo = geoOf('ang_wjcap', () => new THREE.OctahedronGeometry(0.064, 0));
  const wingJointRingGeo = geoOf('ang_wjring', () => new THREE.TorusGeometry(0.074, 0.012, 6, 14));
  const wingCrestGemGeo = geoOf('ang_wgem', () => new THREE.OctahedronGeometry(0.034, 0));

  const buildWingSide = (inBone, outBone, dir) => {
    const primGeo = makePrimaryGeo(dir);
    const wGuard = makePart(wingGuardGeo, goldMat, dir * 0.11, 0.09, -0.01, 0.10, -dir * 0.22, dir * 0.42);
    const wGuardInlay = makePart(wingGuardTrimGeo, ivoryMat, dir * 0.11, 0.06, 0.0, 0.10, -dir * 0.22, dir * 0.42);
    const wGuardGem = makePart(wingCrestGemGeo, bladeMat, dir * 0.11, 0.095, 0.032, 0, 0, 0, false);
    const wJointCap = makePart(wingJointCapGeo, goldMat, dir * 0.42, 0.21, -0.03, 0, 0, 0);
    const wJointRing = makePart(wingJointRingGeo, bladeMat, dir * 0.42, 0.21, -0.025, 0.15, -dir * 0.28, 0, false);
    inBone.add(wGuard, wGuardInlay, wGuardGem, wJointCap, wJointRing);
    const sparIn = makePart(geoOf('ang_spar', () => new THREE.CylinderGeometry(0.022, 0.034, 0.54, 6)), goldMat,
      dir * 0.24, 0.12, -0.02, 0, 0, -dir * 1.15);
    inBone.add(sparIn);
    const sparOut = makePart(geoOf('ang_spar_out', () => new THREE.CylinderGeometry(0.015, 0.022, 0.44, 6)), goldMat,
      dir * 0.20, 0.05, -0.02, 0, 0, -dir * 1.45);
    const sparTipGem = makePart(wingCrestGemGeo, bladeMat, dir * 0.36, 0.01, -0.01, 0, 0, dir * 0.4, false);
    sparTipGem.scale.set(0.68, 1.45, 0.68);
    outBone.add(sparOut, sparTipGem);

    // 内翼 6 根丰满弧形次级飞羽
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const f = makePart(secondaryFeatherGeo, featherMat,
        dir * (0.10 + t * 0.36),
        0.03 + t * 0.18 - (1 - t) * 0.13,
        -0.022 - i * 0.009,
        0.09, -dir * 0.14, -dir * (0.34 + t * 0.66)
      );
      f.scale.set(1.16 + t * 0.20, 0.80 + t * 0.46, 1);
      inBone.add(f);
    }
    // 内翼 4 根金尖中层覆羽（Coverts）
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const midCov = makePart(secondaryFeatherGeo, covertMat,
        dir * (0.13 + t * 0.30),
        0.08 + t * 0.12,
        0.002 - i * 0.007,
        0.07, -dir * 0.12, -dir * (0.48 + t * 0.54)
      );
      midCov.scale.set(0.98, 0.58 + t * 0.20, 1);
      inBone.add(midCov);
    }
    // 内翼 3 根雕花金肩覆羽
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      const cov = makePart(secondaryFeatherGeo, goldMat,
        dir * (0.14 + t * 0.24),
        0.11 + t * 0.09,
        0.016 - i * 0.006,
        0.06, -dir * 0.12, -dir * (0.58 + t * 0.46)
      );
      cov.scale.set(0.92, 0.44 + t * 0.14, 1);
      inBone.add(cov);
    }
    // 外翼 6 根修长弯弧渐细主飞羽 + Wave 44 象牙鎏金羽梢刃饰与金脉羽轴（Primary flight feathers + gilded-ivory pinion tip trims）
    const tipAccentGeo = geoOf('ang_fth_tip_hl', () => new THREE.ConeGeometry(0.024, 0.26, 4));
    const pinionTrimGeo = geoOf('ang_pinion_trim', () => new THREE.BoxGeometry(0.016, 0.30, 0.018));
    const pinionPinGeo = geoOf('ang_pinion_pin', () => new THREE.OctahedronGeometry(0.016, 0));
    for (let i = 0; i < 6; i++) {
      const t = i / 5;
      const f = makePart(primGeo, featherMat,
        dir * (0.08 + t * 0.38),
        0.20 - t * 0.34,
        -0.028 - i * 0.010,
        0.13, -dir * 0.18, -dir * (0.94 + t * 0.60)
      );
      f.scale.set(1.20 - t * 0.18, 1.32 - t * 0.26, 1);
      // 紧贴每根主飞羽梢端的象牙鎏金刃饰与外缘金边（随外翼骨骼同步扇动，零过曝）
      const tipHl = makePart(tipAccentGeo, gildedIvoryTipMat, dir * 0.012, 0.32, -0.022, 0, Math.PI / 4, -dir * 0.08, false);
      tipHl.scale.set(0.92, 1.04, 0.36);
      const edgeTrim = makePart(pinionTrimGeo, paleGoldTipMat, dir * 0.026, 0.14, -0.008, 0, 0, -dir * 0.06, false);
      f.add(tipHl, edgeTrim);
      if (i < 4) {
        const pinStud = makePart(pinionPinGeo, goldMat, dir * 0.014, 0.22, 0.006, 0, 0, 0, false);
        pinStud.scale.set(0.85, 1.45, 0.55);
        f.add(pinStud);
      }
      outBone.add(f);
    }
    // 外翼 4 根金尖外覆羽（衔接翼关节零缝隙，增添层次光泽）
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const oc = makePart(secondaryFeatherGeo, covertMat,
        dir * (0.08 + t * 0.28),
        0.13 - t * 0.16,
        -0.002 - i * 0.008,
        0.10, -dir * 0.15, -dir * (0.96 + t * 0.50)
      );
      oc.scale.set(0.96 - t * 0.10, 0.72 - t * 0.14, 1);
      outBone.add(oc);
    }
  };
  buildWingSide(bWingLIn, bWingLOut, -1);
  buildWingSide(bWingRIn, bWingROut, 1);

  // 7) 鎏金滚边飘逸双层皇家披风（外层锦缎金边大氅 + 内层暖绯衬里 + 羽翼金扣）
  const capeOuterGeo = geoOf('ang_cape_outer', () => {
    const g = new THREE.PlaneGeometry(0.50, 0.90, 6, 8);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const t = (0.45 - y) / 0.90; // 0(肩) -> 1(下摆)
      // 下摆优雅展开 + S形迎风曲面弧度
      pos.setX(i, x * (0.78 + t * 0.52));
      pos.setZ(i, -Math.sin(t * Math.PI) * 0.065 - t * t * 0.055 + Math.cos((x / 0.25) * Math.PI * 0.5) * 0.028 * t);
    }
    g.computeVertexNormals();
    return g;
  });
  const capeInnerGeo = geoOf('ang_cape_inner', () => {
    const g = new THREE.PlaneGeometry(0.42, 0.78, 5, 7);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      const t = (0.39 - y) / 0.78;
      pos.setX(i, x * (0.80 + t * 0.48));
      pos.setZ(i, -Math.sin(t * Math.PI) * 0.055 - t * t * 0.045 + Math.cos((x / 0.21) * Math.PI * 0.5) * 0.022 * t);
    }
    g.computeVertexNormals();
    return g;
  });
  const capeBorderGeo = geoOf('ang_cborder_v3', () => {
    const g = new THREE.BoxGeometry(0.64, 0.040, 0.018, 6, 1, 1);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      pos.setZ(i, pos.getZ(i) + Math.cos((x / 0.32) * Math.PI * 0.5) * 0.028);
    }
    g.computeVertexNormals();
    return g;
  });
  const capeOuter = makePart(capeOuterGeo, capeOuterMat, 0, -0.43, -0.055, 0.18);
  const capeInner = makePart(capeInnerGeo, capeInnerMat, 0, -0.37, -0.024, 0.16);
  const capeBorder = makePart(capeBorderGeo, goldMat, 0, -0.445, -0.055, 0, 0, 0);
  capeOuter.add(capeBorder);
  const capeClasp = makePart(geoOf('ang_cclasp_v2', () => new THREE.BoxGeometry(0.36, 0.048, 0.028)), goldMat, 0, -0.01, 0.008, 0.12);
  const capeClaspGem = makePart(geoOf('ang_cclasp_gem', () => new THREE.OctahedronGeometry(0.032, 0)), bladeMat, 0, -0.01, 0.024, 0, 0, 0, false);
  bCape.add(capeOuter, capeInner, capeClasp, capeClaspGem);

  // 绑定 AnimationMixer 骨骼控制器
  const skeleton = new THREE.Skeleton(bones);
  const clips = getClipsForArchetype('angel');
  const rig = createRigController(bRoot, skeleton, clips, 'angel');

  // Wave 84/Wave-12：全局零 GC 实时 body.cb-mode 色盲模式阵营斗篷/腰幡/剑晶同步（按阵营仅注册一次，关闭时 100% 比特精确还原并同步 flashHit 基线）
  if (!_ANGEL_CB_SIDES.has(sideKey)) {
    _ANGEL_CB_SIDES.add(sideKey);
    const curCb = _isAngelCbNow();
    const newEntries = [
      { mat: sashMat,         stdCol: isEnemy ? 0xb82428 : 0x1d4ed8, cbCol: isEnemy ? 0xd55e00 : 0x56b4e9, stdEm: isEnemy ? 0x3e0e12 : 0x0e2458, cbEm: isEnemy ? 0x622600 : 0x185078, stdEmInt: 0.32, cbEmInt: 0.42 },
      { mat: hiltCabochonMat, stdCol: isEnemy ? 0xfb7185 : 0x60a5fa, cbCol: isEnemy ? 0xf97316 : 0x56b4e9, stdEm: isEnemy ? 0xc81e3a : 0x1d6ff2, cbEm: isEnemy ? 0xd55e00 : 0x2898d8, stdEmInt: 0.72, cbEmInt: 0.76 },
      { mat: capeInnerMat,    stdCol: isEnemy ? 0xd9a74a : 0xc72834, cbCol: isEnemy ? 0xe69f00 : 0x56b4e9 },
      { mat: capeOuterMat,    stdCol: 0xffffff,                      cbCol: isEnemy ? 0xffc070 : 0xb8ecff, stdEm: 0x000000, cbEm: isEnemy ? 0x6e2a00 : 0x185078, stdEmInt: 1.0, cbEmInt: 0.44 },
      { mat: hipBannerMat,    stdCol: 0xffffff,                      cbCol: isEnemy ? 0xffc070 : 0xb8ecff, stdEm: 0x000000, cbEm: isEnemy ? 0x6e2a00 : 0x185078, stdEmInt: 1.0, cbEmInt: 0.44 },
    ];
    for (let i = 0; i < newEntries.length; i++) {
      _ANGEL_CB_ENTRIES.push(newEntries[i]);
      _applyAngelCbEntry(newEntries[i], curCb);
    }
    if (_lastAngelCbState !== curCb) _syncAllAngelCbMaterials();
  } else {
    _syncAllAngelCbMaterials();
  }
  skirt.onBeforeRender = _syncAllAngelCbMaterials;

  root.userData.syncCbColor = _syncAllAngelCbMaterials;
  root.userData._matsPreCalibrated = true;
  root.userData.type = 'angel';
  root.userData.side = side;
  root.userData.fromGltf = true;
  root.userData.rig = rig;
  root.userData.hasSkeleton = true;
  root.userData.boneCount = bones.length;
  root.userData.anim = {};
  return root;
}

export const makeArchangelModel = createSculptedAngel;
