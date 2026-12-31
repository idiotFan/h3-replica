// ================= 商业级全屏交互式 3D 主城全景引擎（TownScene3D · Wave 2 AAA 精雕版） =================
// 英雄无敌 3D 典藏级全屏交互式王城 / 魔城山谷主城：
// - 多层锯齿阿尔卑斯雪峰山脉 / 火山黑曜裂谷山群 + 谷底薄雾 + 阶梯石灰岩卫城 + 12 级白玉阶梯 + 三孔高架石桥 + 悬崖飞瀑与水车栈桥
// - 雕塑垂枝雪松林 + 金翠河谷橡树林 + 垂壁常春藤 + 林地蕨丛/灌木 + 溪岸苔岩 + 庭院石墩与铁艺提灯
// - 哥特尖拱彩窗 + 玫瑰窗棂 + 飞檐曲面尖塔 + 雕花山墙封檐板 + 迎风燕尾旗 + 旋转鎏金风向标 + 实时 3D 拔地而起建造动效
// - 商业级合批性能预算（< 90 Meshes / < 25 阴影投射器 / < 140K Tris / 零帧分配 / GPU +0/+0 零泄漏）
import * as THREE from 'three';
import { bakeStaticGroup, getSharedMaterial } from './perf_utils.js';
import { disposeObject3D, clamp } from './utils.js';
import { getLang } from './i18n.js';
import { TOWN_BUILDINGS } from './content.js';
import {
  makeAtmosphereSkyMaterial,
  makeGrailBeamMaterial,
  makeLavaMaterial,
} from './shaders.js';
import {
  makeDetailTexture,
  makeSiegeCobbleTexture,
  makeEnvCliffTextures,
  makeEnvAshlarTextures,
  makeEnvFoliageTextures,
  makeEnvBarkTextures,
  makeEnvFabricTextures,
  makeSoftParticleTexture,
  makeGlowSprite,
} from './textures.js';
import {
  getStoneTexture,
  getStoneBumpTexture,
  getRoofTexture,
  getRoofBumpTexture,
  getWoodTexture,
  curvedRoofGableGeo,
  sculptedCragBaseGeo,
  sculptedOculusWindowGeo,
  sculptedBargeboardGeo,
  sculptedKeystoneReliefGeo,
  sculptedMooringBollardGeo,
  sculptedWeathervaneArrowGeo,
  sculptedFirewoodStackGeo,
  sculptedIvyVineGeo,
  sculptedArchFernGeo,
  sculptedShrubClusterGeo,
} from './landmarks3d.js';

// ---------- 交互建筑地基映射表（同步 town-ui Wave 2 专属魔法塔页签 'mage'） ----------
export const TOWN_BUILDING_PLOT_MAP = {
  citadel:      { tab: 'build',   labelZh: '王国主城 / 市政厅', labelEn: 'Royal Citadel & Hall' },
  barracks:     { tab: 'recruit', labelZh: '皇家兵营',          labelEn: 'Royal Barracks' },
  tavern:       { tab: 'tavern',  labelZh: '英雄酒馆',          labelEn: 'Hero Tavern' },
  mage_guild_2: { tab: 'mage',    labelZh: '魔法高塔',          labelEn: 'Mage Guild' },
  marketplace:  { tab: 'market',  labelZh: '王国商行',          labelEn: 'Marketplace' },
  blacksmith:   { tab: 'market',  labelZh: '皇家铁匠铺',        labelEn: 'Blacksmith' },
  stables_town: { tab: 'build',   labelZh: '皇家马厩',          labelEn: 'Royal Stables' },
  grail_shrine: { tab: 'recruit', labelZh: '圣杯神殿',          labelEn: 'Grail Sanctuary' },
};

const PLOT_ALIAS_MAP = {
  citadel: 'citadel',
  castle_keep: 'citadel',
  city_hall: 'citadel',
  capitol: 'citadel',
  barracks: 'barracks',
  barracksUpgraded: 'barracks',
  elite_barracks: 'barracks',
  tavern: 'tavern',
  mage_guild: 'mage_guild_2',
  mage_guild_1: 'mage_guild_2',
  mage_guild_2: 'mage_guild_2',
  mage_guild_3: 'mage_guild_2',
  marketplace: 'marketplace',
  blacksmith: 'blacksmith',
  stables_town: 'stables_town',
  grail_shrine: 'grail_shrine',
  grail: 'grail_shrine',
};

// 8 大精选错落山谷建筑坐标（8/8 屏幕轮廓完全独立、零遮挡、层次分明）
const PLOT_LAYOUT = {
  citadel:      { x:   0.0, y: 3.80, z: -5.0, rotY:  0.00, hitR: 4.5, hitH: 8.8, anchorY: 7.6, ringR: 4.9 },
  grail_shrine: { x: -10.2, y: 5.20, z: -7.2, rotY:  0.40, hitR: 2.8, hitH: 7.2, anchorY: 6.1, ringR: 2.9 },
  mage_guild_2: { x:  10.8, y: 4.20, z: -6.6, rotY: -0.44, hitR: 2.8, hitH: 8.2, anchorY: 7.0, ringR: 2.9 },
  barracks:     { x: -10.2, y: 2.00, z: -1.1, rotY:  0.38, hitR: 2.8, hitH: 4.4, anchorY: 4.3, ringR: 2.9 },
  blacksmith:   { x:  11.6, y: 1.90, z: -0.7, rotY: -0.42, hitR: 2.6, hitH: 4.2, anchorY: 3.8, ringR: 2.7 },
  stables_town: { x: -14.8, y: 0.45, z:  3.4, rotY:  0.54, hitR: 2.6, hitH: 3.5, anchorY: 3.1, ringR: 2.6 },
  tavern:       { x:  -7.4, y: 0.28, z:  4.8, rotY:  0.32, hitR: 2.3, hitH: 3.6, anchorY: 3.5, ringR: 2.5 },
  marketplace:  { x:   7.6, y: 0.28, z:  4.8, rotY: -0.32, hitR: 2.5, hitH: 3.5, anchorY: 3.4, ringR: 2.7 },
};

const CAMERA_PRESETS = {
  overview: { pos: [  1.4,  9.6, 31.8], target: [  0.0,  5.2, -3.6] },
  citadel:  { pos: [  1.2, 12.2, 18.2], target: [  0.0,  8.6, -5.0] },
  barracks: { pos: [-13.8,  7.4, 14.4], target: [-10.2,  4.4, -1.1] },
  arcane:   { pos: [ 17.4, 12.6, 14.0], target: [ 10.8, 10.0, -6.6] },
  market:   { pos: [ 15.0,  7.2, 17.6], target: [  9.8,  2.8,  1.4] },
  orbit:    { pos: [  0.0, 10.2, 30.8], target: [  0.0,  5.0, -3.0] },
  hero:     { pos: [ -1.8,  5.8, 15.6], target: [ -4.6,  2.2,  4.8] },
};
const PRESET_ALIASES = { mage: 'arcane', mage_guild: 'arcane', tavern: 'hero' };

// 9 大星界周天象 + 昼/暮/夜 + 魔城天空光照配色（专为实机 UnrealBloomPass(0.86) + ACES(1.15) + PMREM envMap 精准校色！）
const SKY_PALETTES = {
  default: {
    top: 0x0e3b94, hor: 0x6ea6dc, sun: 0xffe9b4, fog: 0x76a8d4,
    sunDir: [0.56, 0.56, 0.44], sunInt: 1.78, sunCol: 0xffecc8,
    hemiSky: 0x82bae8, hemiGnd: 0x3c5834, hemiInt: 0.62,
    fillCol: 0xf2cfa0, fillInt: 0.34,
    sunGlow: 0.42, beamOp: 0.16, starOp: 0.0, winEmissive: 0.65,
    cloudCol: 0xd2dce8, mistCol: 0x9ec8e8, mistOp: 0.16,
    waterShallow: 0x2ec0c4, waterDeep: 0x12548a,
  },
  archangel: {
    top: 0x0f3c96, hor: 0x8ab8de, sun: 0xffefb4, fog: 0x84aed2,
    sunDir: [0.34, 0.64, 0.48], sunInt: 1.86, sunCol: 0xfff0c8,
    hemiSky: 0x90c0ec, hemiGnd: 0x4a5e38, hemiInt: 0.64,
    fillCol: 0xefd090, fillInt: 0.36,
    sunGlow: 0.50, beamOp: 0.24, starOp: 0.24, winEmissive: 0.72,
    cloudCol: 0xd8dce4, mistCol: 0xc8d4e0, mistOp: 0.16,
    waterShallow: 0x38c2cc, waterDeep: 0x165a96,
  },
  harvest: {
    top: 0x1b2d62, hor: 0xd49a58, sun: 0xffd274, fog: 0xb08a60,
    sunDir: [0.68, 0.44, 0.42], sunInt: 1.82, sunCol: 0xffd48a,
    hemiSky: 0xa6b2d4, hemiGnd: 0x584a2f, hemiInt: 0.62,
    fillCol: 0xebb668, fillInt: 0.36,
    sunGlow: 0.50, beamOp: 0.20, starOp: 0.22, winEmissive: 0.88,
    cloudCol: 0xd8cab4, mistCol: 0xdcb88a, mistOp: 0.18,
    waterShallow: 0x42a4ac, waterDeep: 0x1e5070,
  },
  fortune: {
    top: 0x122258, hor: 0xcc9a58, sun: 0xffdc80, fog: 0x7282aa,
    sunDir: [0.54, 0.50, 0.46], sunInt: 1.74, sunCol: 0xffdf9a,
    hemiSky: 0x7e98dc, hemiGnd: 0x3e4c3d, hemiInt: 0.62,
    fillCol: 0xeec268, fillInt: 0.38,
    sunGlow: 0.50, beamOp: 0.20, starOp: 0.78, winEmissive: 1.15,
    cloudCol: 0xd2c4ae, mistCol: 0xa8b2d2, mistOp: 0.20,
    waterShallow: 0x3898c0, waterDeep: 0x164476,
  },
  arcane: {
    top: 0x140a3d, hor: 0x9c60c4, sun: 0xe2c4ff, fog: 0x543c7e,
    sunDir: [-0.42, 0.56, 0.48], sunInt: 1.70, sunCol: 0xdcc4fa,
    hemiSky: 0x9c72ea, hemiGnd: 0x382a56, hemiInt: 0.70,
    fillCol: 0xb870f6, fillInt: 0.56,
    sunGlow: 0.54, beamOp: 0.22, starOp: 0.95, winEmissive: 1.72,
    cloudCol: 0xc2b0d8, mistCol: 0x8e6ac4, mistOp: 0.22,
    waterShallow: 0x5478d2, waterDeep: 0x222c72,
  },
  griffin: {
    top: 0x0f4092, hor: 0x76aee0, sun: 0xffeab8, fog: 0x74a6d0,
    sunDir: [0.56, 0.62, 0.42], sunInt: 1.82, sunCol: 0xffedc4,
    hemiSky: 0x86bce8, hemiGnd: 0x3e5c36, hemiInt: 0.64,
    fillCol: 0xf0d2a4, fillInt: 0.34,
    sunGlow: 0.42, beamOp: 0.16, starOp: 0.08, winEmissive: 0.62,
    cloudCol: 0xd4dfe8, mistCol: 0xa2cae8, mistOp: 0.16,
    waterShallow: 0x30c2cc, waterDeep: 0x14528c,
  },
  valor: {
    top: 0x2e1638, hor: 0xd87c46, sun: 0xffb85e, fog: 0x925652,
    sunDir: [0.74, 0.34, 0.40], sunInt: 1.92, sunCol: 0xffb46e,
    hemiSky: 0xc48286, hemiGnd: 0x503430, hemiInt: 0.68,
    fillCol: 0xf07e44, fillInt: 0.46,
    sunGlow: 0.62, beamOp: 0.22, starOp: 0.40, winEmissive: 1.35,
    cloudCol: 0xd8b49a, mistCol: 0xdc9a72, mistOp: 0.22,
    waterShallow: 0x5c82a2, waterDeep: 0x283a62,
  },
  conscript: {
    top: 0x123474, hor: 0xc29e70, sun: 0xffe092, fog: 0x7c96b4,
    sunDir: [0.60, 0.54, 0.44], sunInt: 1.78, sunCol: 0xffe2b2,
    hemiSky: 0x86ace0, hemiGnd: 0x42523a, hemiInt: 0.62,
    fillCol: 0xedc682, fillInt: 0.34,
    sunGlow: 0.44, beamOp: 0.16, starOp: 0.16, winEmissive: 0.72,
    cloudCol: 0xd6ccb8, mistCol: 0xc0b49e, mistOp: 0.16,
    waterShallow: 0x36a6c0, waterDeep: 0x164c7c,
  },
  march: {
    top: 0x103e5e, hor: 0x78b4be, sun: 0xffeab8, fog: 0x72a2ae,
    sunDir: [0.54, 0.60, 0.46], sunInt: 1.78, sunCol: 0xffebc2,
    hemiSky: 0x82c4d2, hemiGnd: 0x3a5a44, hemiInt: 0.62,
    fillCol: 0xefd09e, fillInt: 0.32,
    sunGlow: 0.42, beamOp: 0.16, starOp: 0.10, winEmissive: 0.64,
    cloudCol: 0xd4dcda, mistCol: 0xa2c8ca, mistOp: 0.16,
    waterShallow: 0x30c0ba, waterDeep: 0x145870,
  },
  alchemy: {
    top: 0x0d3240, hor: 0x98b478, sun: 0xc6eed0, fog: 0x5c8c84,
    sunDir: [0.46, 0.58, 0.48], sunInt: 1.72, sunCol: 0xd8f0c0,
    hemiSky: 0x72c8b2, hemiGnd: 0x365242, hemiInt: 0.64,
    fillCol: 0x58ce9e, fillInt: 0.38,
    sunGlow: 0.46, beamOp: 0.20, starOp: 0.65, winEmissive: 1.15,
    cloudCol: 0xbcd4c4, mistCol: 0x8cc4b0, mistOp: 0.18,
    waterShallow: 0x2ec0a8, waterDeep: 0x12565c,
  },
  dusk: {
    top: 0x1c1540, hor: 0xda7e4c, sun: 0xffb662, fog: 0x845460,
    sunDir: [0.76, 0.28, 0.36], sunInt: 1.88, sunCol: 0xffaa60,
    hemiSky: 0xb27e96, hemiGnd: 0x44303c, hemiInt: 0.68,
    fillCol: 0xf08446, fillInt: 0.48,
    sunGlow: 0.66, beamOp: 0.22, starOp: 0.64, winEmissive: 1.65,
    cloudCol: 0xd8aa8e, mistCol: 0xd8906c, mistOp: 0.24,
    waterShallow: 0x58789e, waterDeep: 0x223258,
  },
  night: {
    top: 0x060e2a, hor: 0x22447e, sun: 0xb6daf8, fog: 0x182e58,
    sunDir: [-0.46, 0.60, 0.46], sunInt: 1.32, sunCol: 0xb6d4f8,
    hemiSky: 0x5474b4, hemiGnd: 0x1e2c42, hemiInt: 0.64,
    fillCol: 0x6ea6ec, fillInt: 0.40,
    sunGlow: 0.30, beamOp: 0.10, starOp: 0.98, winEmissive: 2.05,
    cloudCol: 0x6e8cb4, mistCol: 0x36588e, mistOp: 0.20,
    waterShallow: 0x286496, waterDeep: 0x0e2850,
  },
  dread: {
    top: 0x240c1d, hor: 0xc84c26, sun: 0xffac4c, fog: 0x5a2322,
    sunDir: [0.56, 0.40, 0.46], sunInt: 2.18, sunCol: 0xffb888,
    hemiSky: 0xbc6c72, hemiGnd: 0xb23e18, hemiInt: 1.06,
    fillCol: 0xf47638, fillInt: 0.98,
    sunGlow: 0.72, beamOp: 0.18, starOp: 0.55, winEmissive: 2.10,
    cloudCol: 0x84443e, mistCol: 0xc84c20, mistOp: 0.28,
    waterShallow: 0xff621e, waterDeep: 0x8c1808,
  },
};

// 战役剧本山谷生态谐调配色（classic / highland / skirmish / ashen；0 额外 Mesh、GPU +0/+0！）
const SCENARIO_BIOMES = {
  classic: {
    terrain: 0xffffff, massif: 0xffffff, cliff: 0x7d8890,
    foliage: 0x2c6c36, oakFoliage: 0x488032,
    pineMul: [0.92, 1.06, 0.94], pineFrost: 0.0,
    oakBase: [0.86, 0.96, 0.72], oakWarm: [0.34, 0.14, -0.12],
    skyBlend: 0.0,
  },
  highland: {
    terrain: 0x82a6c4, massif: 0xc2e2fc, cliff: 0x6a8098,
    foliage: 0x3b7688, oakFoliage: 0x5c8fa0,
    pineMul: [0.82, 1.08, 1.18], pineFrost: 0.42,
    oakBase: [0.84, 0.98, 1.08], oakWarm: [0.16, 0.12, 0.14],
    skyBlend: 0.28, skyTop: 0x0b3484, skyHor: 0x82bae6, fog: 0x78aed6,
    mistCol: 0xb2d8f4, waterShallow: 0x42c8e8, waterDeep: 0x10467c,
  },
  skirmish: {
    terrain: 0xd0b072, massif: 0xd8bea0, cliff: 0x8e7c6a,
    foliage: 0x46662c, oakFoliage: 0xc87022,
    pineMul: [1.04, 0.98, 0.74], pineFrost: 0.0,
    oakBase: [1.04, 0.86, 0.56], oakWarm: [0.22, -0.26, -0.18],
    skyBlend: 0.24, skyTop: 0x143884, skyHor: 0xd4a46c, fog: 0xb4946c,
    mistCol: 0xd8bc90, waterShallow: 0x3cb0b8, waterDeep: 0x184e78,
  },
  ashen: {
    terrain: 0x989480, massif: 0x6c585c, cliff: 0x584e56,
    foliage: 0x344a38, oakFoliage: 0x6a6048,
    pineMul: [0.88, 0.92, 0.84], pineFrost: 0.0,
    oakBase: [0.88, 0.84, 0.72], oakWarm: [0.26, 0.06, -0.10],
    skyBlend: 0.36, skyTop: 0x1c1836, skyHor: 0xa26c5c, fog: 0x6c565a,
    mistCol: 0x8e6e68, waterShallow: 0x4c8ca0, waterDeep: 0x1a3858,
  },
};
function normalizeScenario(sc) {
  if (sc === 'twin_crowns') return 'highland';
  return (sc && SCENARIO_BIOMES[sc]) ? sc : 'classic';
}

// ---------- 模块级共享几何池（userData.shared = true，彻底防泄漏） ----------
const TOWN_GEO_CACHE = new Map();
function sharedGeo(key, factory) {
  let g = TOWN_GEO_CACHE.get(key);
  if (!g) {
    g = factory();
    g.userData = g.userData || {};
    g.userData.shared = true;
    TOWN_GEO_CACHE.set(key, g);
  }
  return g;
}

function seededRnd(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// 统一按材质分配 castShadow（确保同一材质永不分裂成 2 个桶，严控 Mesh 与 Shadow 预算！）
function applyUniformShadows(group, shadowMatSet) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !!(shadowMatSet && shadowMatSet.has(o.material));
    o.receiveShadow = true;
  });
}

// 轻量雕塑圆柱（~96 三角，比通用高模节省 89% 面数而轮廓丝毫不减！）
function townColumnGeo(rTop = 0.12, rBot = 0.15, h = 2.0) {
  const key = `town_col_w4_${rTop.toFixed(2)}_${rBot.toFixed(2)}_${h.toFixed(2)}`;
  return sharedGeo(key, () => {
    const tmp = new THREE.Group();
    const dm = new THREE.MeshBasicMaterial();
    const plinthH = Math.min(0.18, h * 0.10);
    const capH = Math.min(0.16, h * 0.09);
    const shaftH = Math.max(0.2, h - plinthH - capH);
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(rBot * 2.5, plinthH, rBot * 2.5), dm);
    plinth.position.y = plinthH * 0.5;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, shaftH, 8, 1), dm);
    shaft.position.y = plinthH + shaftH * 0.5;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(rTop * 2.55, capH, rTop * 2.55), dm);
    cap.position.y = h - capH * 0.5;
    tmp.add(plinth, shaft, cap);
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    const g = tmp.children[0].geometry;
    dm.dispose();
    return g;
  });
}

// 轻量哥特/罗马石拱门框（~88 三角，取代 800 三角高模，轮廓挺拔犀利！）
function townArchGeo(w = 2.0, h = 2.2, d = 0.6, span = 0.7, style = 'gothic') {
  const key = `town_arch_w4_${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}_${span.toFixed(2)}_${style}`;
  return sharedGeo(key, () => {
    const tmp = new THREE.Group();
    const dm = new THREE.MeshBasicMaterial();
    const openW = clamp(span * 1.68, w * 0.44, w * 0.74);
    const pierW = Math.max(0.10, (w - openW) * 0.5);
    const springH = h * (style === 'flat' ? 0.52 : 0.62);
    const archR = openW * 0.5;
    const archRise = Math.max(0.14, h - springH);
    for (const sx of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(pierW, springH, d), dm);
      pier.position.set(sx * (openW * 0.5 + pierW * 0.5), springH * 0.5, 0);
      tmp.add(pier);
    }
    const segs = 5;
    const ringThick = Math.max(0.12, pierW * 0.88);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI;
      const a1 = ((i + 1) / segs) * Math.PI;
      const am = (a0 + a1) * 0.5;
      const rMid = archR + ringThick * 0.42;
      const peakBoost = style === 'gothic' ? Math.sin(am) * archRise * 0.22 : 0;
      const cx = Math.cos(am) * rMid;
      const cy = springH + Math.sin(am) * archRise * 0.86 + peakBoost;
      const segLen = Math.max(0.14, (Math.PI / segs) * rMid * 1.18);
      const vous = new THREE.Mesh(new THREE.BoxGeometry(segLen, ringThick, d * 1.02), dm);
      vous.position.set(cx, cy, 0);
      vous.rotation.z = am - Math.PI * 0.5;
      tmp.add(vous);
    }
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    const g = tmp.children[0].geometry;
    dm.dispose();
    return g;
  });
}

// 轻量燕尾彩旗（24 三角，取代 360 三角高模！）
function townBannerGeo(len = 1.05, h = 0.48) {
  const key = `town_banner_w4_${len.toFixed(2)}_${h.toFixed(2)}`;
  return sharedGeo(key, () => {
    const pos = [];
    const uvs = [];
    const cols = 4;
    const pushQuad = (a, b, c, d, ua, ub, uc, ud) => {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uvs.push(...ua, ...ub, ...uc, ...ua, ...uc, ...ud);
    };
    const pt = (u, v) => {
      const x = u * len;
      const notch = u > 0.72 ? (1 - Math.abs(v * 2 - 1)) * 0.24 * ((u - 0.72) / 0.28) : 0;
      const y = (v - 0.5) * h * (1 - u * 0.14);
      const z = Math.sin(u * Math.PI * 2.2) * 0.055 * u;
      return [x - notch * len, y, z];
    };
    for (let i = 0; i < cols; i++) {
      const u0 = i / cols, u1 = (i + 1) / cols;
      pushQuad(pt(u0, 0), pt(u1, 0), pt(u1, 0.5), pt(u0, 0.5), [u0, 0], [u1, 0], [u1, 0.5], [u0, 0.5]);
      pushQuad(pt(u0, 0.5), pt(u1, 0.5), pt(u1, 1), pt(u0, 1), [u0, 0.5], [u1, 0.5], [u1, 1], [u0, 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  });
}

// 顶点色 PBR 表面合批器：将同物理材质类的多种着色合并到 masonryVC / roofVC / detailVC / glowVC，保留全部贴图与色彩且 Draw Call 锐减 55%！
function _consolidateTownStatic(staticG, M, opts = {}) {
  const { foldCliffToMassif = false, foldStoneToDetail = false, foldGoldToDetail = false } = opts;
  const remap = new Map([
    [M.stone,        { target: foldStoneToDetail ? M.detailVC : M.masonryVC, color: M.stone.color }],
    [M.marble,       { target: foldStoneToDetail ? M.detailVC : M.masonryVC, color: M.marble.color }],
    [M.cobble,       { target: foldStoneToDetail ? M.detailVC : M.masonryVC, color: M.cobble.color }],
    [M.roofPrimary,  { target: M.roofVC,   color: M.roofPrimary.color }],
    [M.roofAccent,   { target: M.roofVC,   color: M.roofAccent.color }],
    [M.roofArcane,   { target: M.roofVC,   color: M.roofArcane.color }],
    [M.timber,       { target: M.detailVC, color: M.timber.color }],
    [M.plaster,      { target: M.detailVC, color: M.plaster.color }],
    [M.clothPrimary, { target: M.detailVC, color: M.clothPrimary.color }],
    [M.clothAccent,  { target: M.detailVC, color: M.clothAccent.color }],
    [M.clothCream,   { target: M.detailVC, color: M.clothCream.color }],
    [M.hay,          { target: M.detailVC, color: M.hay.color }],
    [M.horse,        { target: M.detailVC, color: M.horse.color }],
    [M.iron,         { target: M.detailVC, color: M.iron.color }],
    [M.windowGlow,   { target: M.glowVC,   color: M.windowGlow.color }],
    [M.emberGlow,    { target: M.glowVC,   color: M.emberGlow.color }],
    [M.arcaneGlow,   { target: M.glowVC,   color: M.arcaneGlow.color }],
  ]);
  if (foldCliffToMassif) remap.set(M.cliff, { target: M.massif, color: M.cliff.color });
  if (foldGoldToDetail)  remap.set(M.gold,  { target: M.detailVC, color: M.gold.color });

  staticG.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.material) return;
    const entry = remap.get(o.material);
    if (!entry) return;
    let g = o.geometry;
    if (g.userData?.shared) {
      g = g.clone();
      g.userData = {};
      o.geometry = g;
    }
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    const { r, g: cg, b } = entry.color;
    for (let i = 0; i < count; i++) {
      cols[i * 3]     = r;
      cols[i * 3 + 1] = cg;
      cols[i * 3 + 2] = b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    o.material = entry.target;
  });
}

// ---------- 微凹飞檐中世纪童话尖塔顶（LatheGeometry 替换生硬圆锥！） ----------
function flaredSpireRoofGeo(r = 1.0, h = 2.0, seg = 8) {
  const key = `town_flared_spire_w4_${r.toFixed(2)}_${h.toFixed(2)}_${seg}`;
  return sharedGeo(key, () => {
    const pts = [
      new THREE.Vector2(r * 1.08, 0.0),
      new THREE.Vector2(r * 0.90, h * 0.09),
      new THREE.Vector2(r * 0.64, h * 0.28),
      new THREE.Vector2(r * 0.40, h * 0.54),
      new THREE.Vector2(r * 0.19, h * 0.80),
      new THREE.Vector2(0.025,    h * 0.97),
      new THREE.Vector2(0.0,      h),
    ];
    const g = new THREE.LatheGeometry(pts, seg);
    g.computeVertexNormals();
    return g;
  });
}

// ---------- 雕塑垂枝雪松树冠（4 层星形下垂针叶枝层，轮廓挺拔且面数精简 32%！） ----------
function buildSculptedPineCanopyGeo() {
  return sharedGeo('town_sculpted_pine_canopy_w4', () => {
    const pos = [];
    const uvs = [];
    const tiers = [
      { y0: 0.78, y1: 1.66, rOut: 0.88, rIn: 0.56, droop: 0.14, lobes: 6, phase: 0.0 },
      { y0: 1.32, y1: 2.18, rOut: 0.74, rIn: 0.46, droop: 0.11, lobes: 6, phase: 0.52 },
      { y0: 1.88, y1: 2.72, rOut: 0.56, rIn: 0.34, droop: 0.08, lobes: 5, phase: 1.05 },
      { y0: 2.42, y1: 3.30, rOut: 0.34, rIn: 0.21, droop: 0.04, lobes: 5, phase: 0.28 },
    ];
    const pushTri = (a, b, c, ua, ub, uc) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    for (const tr of tiers) {
      const segs = tr.lobes * 2;
      const apex = [0, tr.y1, 0];
      const botC = [0, tr.y0 + 0.08, 0];
      const ring = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2 + tr.phase;
        const isTip = (i % 2 === 0);
        const rad = isTip ? tr.rOut : tr.rIn;
        const yy = tr.y0 - (isTip ? tr.droop : 0.0);
        ring.push([Math.cos(a) * rad, yy, Math.sin(a) * rad, i / segs]);
      }
      for (let i = 0; i < segs; i++) {
        const ni = (i + 1) % segs;
        pushTri(apex, ring[ni], ring[i], [0.5, 1.0], [ring[ni][3], 0.0], [ring[i][3], 0.0]);
        pushTri(botC, ring[i], ring[ni], [0.5, 0.5], [ring[i][3], 0.0], [ring[ni][3], 0.0]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  });
}

// ---------- 雕塑河谷阔叶橡树冠（5 瓣饱满有机叶冠团，精简 30% 面数且形态丰盈！） ----------
function buildSculptedOakCanopyGeo() {
  return sharedGeo('town_sculpted_oak_canopy_w4', () => {
    const tmp = new THREE.Group();
    const dummyM = new THREE.MeshBasicMaterial();
    const lobes = [
      [ 0.00, 2.40,  0.00, 0.96, 0.76, 0.94],
      [-0.64, 2.02,  0.24, 0.70, 0.58, 0.68],
      [ 0.66, 2.04, -0.18, 0.72, 0.58, 0.68],
      [ 0.12, 1.98,  0.56, 0.66, 0.54, 0.64],
      [-0.18, 2.12, -0.54, 0.66, 0.54, 0.64],
    ];
    for (let i = 0; i < lobes.length; i++) {
      const [x, y, z, sx, sy, sz] = lobes[i];
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 1), dummyM);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.rotation.set(i * 0.4, i * 0.9, i * 0.2);
      tmp.add(m);
    }
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    const g = tmp.children[0].geometry;
    dummyM.dispose();
    return g;
  });
}

// ---------- 盘根错节树干（底根外扩 + 微微弯曲，5 面轻量化合批供松橡共享！） ----------
function buildGnarledTrunkGeo(key, rTop, rBot, h) {
  return sharedGeo(key, () => {
    const tmp = new THREE.Group();
    const dummyM = new THREE.MeshBasicMaterial();
    const main = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 5, 2), dummyM);
    const p = main.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) + h * 0.5;
      const t = clamp(y / h, 0, 1);
      const flare = t < 0.24 ? (1 + Math.pow(1 - t / 0.24, 2) * 0.52) : 1.0;
      const bend = Math.sin(t * Math.PI) * 0.07;
      p.setXYZ(i, p.getX(i) * flare + bend, y, p.getZ(i) * flare);
    }
    main.geometry.computeVertexNormals();
    tmp.add(main);
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 1 });
    const g = tmp.children[0].geometry;
    dummyM.dispose();
    return g;
  });
}

// 平滑地形高度场：严格对齐 8 大建筑台地、中央大阶梯与前景河谷
function townTerrainHeight(x, z) {
  const riverZ = 7.6 + Math.sin(x * 0.16) * 1.1;
  const dRiver = Math.abs(z - riverZ);
  let h = 0.28;

  if (z < -4.0 && z > -16.0) {
    h += clamp((-4.0 - z) * 0.22, 0, 2.5);
  } else if (z <= -16.0) {
    h += 2.5 - clamp((-16.0 - z) * 0.08, 0, 1.4);
  }

  const edgeX = Math.max(0, Math.abs(x) - 16.5);
  h += Math.min(8.2, edgeX * edgeX * 0.040);

  h += Math.sin(x * 0.19 + 0.5) * Math.cos(z * 0.21) * 0.26
     + Math.sin(x * 0.41 - z * 0.33) * 0.12;

  const flatten = (cx, cz, rIn, rOut, targetH) => {
    const d = Math.hypot(x - cx, z - cz);
    if (d < rOut) {
      const t = clamp((d - rIn) / Math.max(0.01, rOut - rIn), 0, 1);
      const s = t * t * (3 - 2 * t);
      h = targetH * (1 - s) + h * s;
    }
  };

  flatten(  0.0,  2.8, 3.4, 6.6, 0.24);
  flatten( -7.4,  4.8, 2.5, 4.8, 0.24);
  flatten(  7.6,  4.8, 2.6, 5.0, 0.24);
  flatten(-14.8,  3.4, 2.6, 4.9, 0.42);
  flatten(-10.2, -1.1, 2.9, 5.8, 1.94);
  flatten( 11.6, -0.7, 2.8, 5.6, 1.84);
  flatten(  0.0, -5.0, 5.0, 8.8, 3.72);
  flatten( 10.8, -6.6, 2.7, 5.8, 4.12);
  flatten(-10.2, -7.2, 2.8, 6.0, 5.12);

  if (Math.abs(x) < 3.4 && z > -1.4 && z < 3.0) {
    const st = clamp((2.6 - z) / 3.4, 0, 1);
    const rampH = 0.18 + st * 2.95;
    const xw = 1 - clamp((Math.abs(x) - 2.0) / 1.4, 0, 1);
    h = h * (1 - xw) + Math.min(h, rampH) * xw;
  }

  if (dRiver < 4.2) {
    const t = clamp(dRiver / 4.2, 0, 1);
    const carve = 1 - t * t * (3 - 2 * t);
    h = h * (1 - carve) + (-3.15) * carve;
  }
  if (z > 10.4) {
    const southT = clamp((z - 10.4) / 5.5, 0, 1);
    h = h * (1 - southT * 0.78) + (-0.95 + Math.sin(x * 0.24) * 0.32) * (southT * 0.78);
  }
  return h;
}

// ---------- 主题共享 PBR 材质调色盘 ----------
function getTownMaterials(theme = 'royal') {
  const isDread = theme === 'dread';
  const p = isDread ? 'town_dread_w7_' : 'town_royal_w7_';
  const stoneTex = getStoneTexture('#eae6de', '#9b9589');
  const stoneBump = getStoneBumpTexture();
  const roofNeutralTex = getRoofTexture('#d4d8e0');
  const roofBump = getRoofBumpTexture();
  const woodTex = getWoodTexture();
  const cliffPair = makeEnvCliffTextures(isDread ? 'basalt' : 'granite');
  const ashlarPair = makeEnvAshlarTextures(isDread ? 'obsidian' : 'castle');
  const cobbleTex = makeSiegeCobbleTexture(4);
  const detailTex = makeDetailTexture(18);
  const fabricPair = makeEnvFabricTextures('banner');
  const pinePair = makeEnvFoliageTextures(isDread ? 'autumn' : 'pine');
  const oakPair = makeEnvFoliageTextures(isDread ? 'autumn' : 'broadleaf');
  const barkPair = makeEnvBarkTextures(isDread ? 'charred' : 'oak');

  return {
    // 顶点色合批主表面桶（精准控制 envMapIntensity：防实机 Bloom/PMREM 泛白，同时保留 100% 砖石/瓦片质感！）
    masonryVC: getSharedMaterial(p + 'masonryVC', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.045,
      roughness: isDread ? 0.66 : 0.76,
      metalness: isDread ? 0.18 : 0.04,
      envMapIntensity: isDread ? 0.36 : 0.28,
    })),
    roofVC: getSharedMaterial(p + 'roofVC', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: roofNeutralTex,
      bumpMap: roofBump,
      bumpScale: 0.05,
      roughness: 0.48,
      metalness: isDread ? 0.24 : 0.16,
      envMapIntensity: 0.44,
    })),
    detailVC: getSharedMaterial(p + 'detailVC', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: detailTex,
      roughness: 0.78,
      metalness: 0.08,
      envMapIntensity: 0.30,
    })),
    glowVC: getSharedMaterial(p + 'glowVC', () => new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
    })),
    stone: getSharedMaterial(p + 'stone', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x7e728a : 0xc8baa2,
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.045,
      roughness: isDread ? 0.68 : 0.78,
      metalness: isDread ? 0.20 : 0.04,
      envMapIntensity: 0.28,
    })),
    marble: getSharedMaterial(p + 'marble', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x726276 : 0xd8cebc,
      map: ashlarPair.map,
      bumpMap: ashlarPair.bumpMap,
      bumpScale: 0.025,
      roughness: isDread ? 0.54 : 0.50,
      metalness: isDread ? 0.22 : 0.06,
      envMapIntensity: 0.30,
    })),
    cliff: getSharedMaterial(p + 'cliff', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x564650 : 0x7d8890,
      map: cliffPair.map,
      bumpMap: cliffPair.bumpMap,
      bumpScale: 0.08,
      roughness: 0.90,
      metalness: isDread ? 0.14 : 0.03,
      envMapIntensity: 0.26,
    })),
    terrain: getSharedMaterial(p + 'terrain', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: detailTex,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.26,
    })),
    massif: getSharedMaterial(p + 'massif', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      bumpMap: cliffPair.bumpMap,
      bumpScale: 0.06,
      roughness: 0.94,
      metalness: 0.02,
      envMapIntensity: 0.24,
    })),
    cobble: getSharedMaterial(p + 'cobble', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x6e5e68 : 0xb4a68d,
      map: cobbleTex,
      bumpMap: stoneBump,
      bumpScale: 0.028,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.28,
    })),
    roofPrimary: getSharedMaterial(p + 'roofPrimary', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xd22c38 : 0x2056c8,
      map: roofNeutralTex,
      bumpMap: roofBump,
      bumpScale: 0.05,
      roughness: 0.48,
      metalness: isDread ? 0.26 : 0.16,
      envMapIntensity: 0.44,
    })),
    roofAccent: getSharedMaterial(p + 'roofAccent', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x863440 : 0xb64424,
      map: roofNeutralTex,
      bumpMap: roofBump,
      bumpScale: 0.045,
      roughness: 0.62,
      metalness: 0.08,
      envMapIntensity: 0.40,
    })),
    roofArcane: getSharedMaterial(p + 'roofArcane', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xa0226c : 0x4830be,
      map: roofNeutralTex,
      bumpMap: roofBump,
      bumpScale: 0.045,
      roughness: 0.40,
      metalness: 0.28,
      envMapIntensity: 0.48,
    })),
    timber: getSharedMaterial(p + 'timber', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x7c5c50 : 0x9c6c3e,
      map: woodTex,
      roughness: 0.84,
      metalness: 0.04,
      envMapIntensity: 0.28,
    })),
    plaster: getSharedMaterial(p + 'plaster', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x847076 : 0xd4c4a8,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.26,
    })),
    gold: getSharedMaterial(p + 'gold', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xf2a63e : 0xf6c844,
      emissive: isDread ? 0x621e06 : 0x3b2202,
      emissiveIntensity: isDread ? 0.36 : 0.24,
      roughness: 0.22,
      metalness: 0.88,
      envMapIntensity: 1.18,
    })),
    iron: getSharedMaterial(p + 'iron', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x3e323e : 0x3b4450,
      roughness: 0.44,
      metalness: 0.72,
      envMapIntensity: 0.55,
    })),
    clothPrimary: getSharedMaterial(p + 'clothPrimary', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xd2222e : 0x1e56c2,
      map: fabricPair.map,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.28,
    })),
    clothAccent: getSharedMaterial(p + 'clothAccent', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xe67c22 : 0xc62c30,
      map: fabricPair.map,
      roughness: 0.76,
      metalness: 0.04,
      envMapIntensity: 0.28,
    })),
    clothCream: getSharedMaterial(p + 'clothCream', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xb49480 : 0xdad0ba,
      map: fabricPair.map,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.26,
    })),
    hay: getSharedMaterial(p + 'hay', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xa67848 : 0xcfa848,
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.24,
    })),
    windowGlow: getSharedMaterial(p + 'windowGlow', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xff8244 : 0xffd872,
      emissive: isDread ? 0xff4c18 : 0xffb230,
      emissiveIntensity: isDread ? 2.1 : 0.72,
      roughness: 0.22,
      metalness: 0.1,
      envMapIntensity: 0.30,
    })),
    arcaneGlow: getSharedMaterial(p + 'arcaneGlow', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xff6cb4 : 0x7ad8ff,
      emissive: isDread ? 0xf43f5e : 0x529cf8,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.18,
      envMapIntensity: 0.40,
    })),
    emberGlow: getSharedMaterial(p + 'emberGlow', () => new THREE.MeshStandardMaterial({
      color: 0xffaa3c,
      emissive: 0xff4c12,
      emissiveIntensity: 2.0,
      roughness: 0.3,
      metalness: 0.05,
      envMapIntensity: 0.30,
    })),
    trunk: getSharedMaterial(p + 'trunk', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x624e4a : 0x724e30,
      map: barkPair.map,
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.24,
    })),
    foliage: getSharedMaterial(p + 'foliage', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x723b30 : 0x2c6c36,
      map: pinePair.map,
      roughness: 0.86,
      metalness: 0.02,
      envMapIntensity: 0.26,
    })),
    oakFoliage: getSharedMaterial(p + 'oakFoliage', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x863e28 : 0x488032,
      map: oakPair.map,
      roughness: 0.84,
      metalness: 0.02,
      envMapIntensity: 0.26,
    })),
    horse: getSharedMaterial(p + 'horse', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x4a343c : 0x804c28,
      roughness: 0.72,
      metalness: 0.08,
      envMapIntensity: 0.30,
    })),
    cloud: getSharedMaterial(p + 'cloud', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x84443e : 0xd2dce8,
      roughness: 0.96,
      metalness: 0.0,
      transparent: true,
      opacity: isDread ? 0.68 : 0.76,
      envMapIntensity: 0.22,
    })),
    bird: getSharedMaterial(p + 'bird', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x38202a : 0xd4a450,
      emissive: isDread ? 0x480c12 : 0x221604,
      emissiveIntensity: 0.25,
      roughness: 0.60,
      metalness: 0.12,
    })),
    birdWing: getSharedMaterial(p + 'birdWing', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x66242e : 0xf8f0dc,
      roughness: 0.66,
      metalness: 0.08,
      side: THREE.DoubleSide,
    })),
    hitbox: getSharedMaterial('town_hitbox_invis', () => new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      colorWrite: false,
    })),
  };
}

// ---------- 河谷流动水体 Shader ----------
function makeTownRiverMaterial() {
  return getSharedMaterial('town_river_shader_v2', () => new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: {
      uTime:        { value: 0 },
      uSunDir:      { value: new THREE.Vector3(0.56, 0.56, 0.44).normalize() },
      uSunColor:    { value: new THREE.Color(0xfff2d2) },
      uSkyColor:    { value: new THREE.Color(0xc5e4fb) },
      uFogColor:    { value: new THREE.Color(0x76a8d4) },
      uFogNear:     { value: 64.0 },
      uFogFar:      { value: 185.0 },
      uShallowCol:  { value: new THREE.Color(0x4ae0db) },
      uDeepCol:     { value: new THREE.Color(0x1a6ea8) },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vFogDepth;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float t = mod(uTime, 628.3185);
        wp.y += sin(wp.x * 0.55 + t * 2.0) * 0.04 + cos(wp.z * 0.72 - t * 1.6) * 0.025;
        vWorldPos = wp.xyz;
        vec4 mv = viewMatrix * wp;
        vFogDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform vec3 uSkyColor;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec3 uShallowCol;
      uniform vec3 uDeepCol;
      varying vec3 vWorldPos;
      varying float vFogDepth;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        float t = mod(uTime, 512.0);
        vec2 xz = vWorldPos.xz;
        float riverCenter = 7.6 + sin(xz.x * 0.16) * 1.1;
        float bankDist = abs(xz.y - riverCenter);
        float shallow = smoothstep(0.9, 3.2, bankDist);

        vec2 uv1 = vec2(xz.x * 0.52 - t * 0.72, xz.y * 1.05 + sin(xz.x * 0.40) * 0.45);
        vec2 uv2 = vec2(xz.x * 1.15 - t * 1.10, xz.y * 1.65 - t * 0.20);
        float n1 = vnoise(uv1);
        float n2 = vnoise(uv2);
        float wave = n1 * 0.56 + n2 * 0.44;
        float streamStreak = smoothstep(0.62, 0.86, sin(xz.y * 4.5 + n1 * 4.2) * 0.5 + 0.5) * 0.26;

        vec3 N = normalize(vec3((n1 - 0.5) * 0.42, 1.0, (n2 - 0.5) * 0.46));
        vec3 L = normalize(uSunDir);
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 H = normalize(L + V);

        vec3 col = mix(uDeepCol, uShallowCol, clamp(shallow * 0.76 + wave * 0.32, 0.0, 1.0));
        col += vec3(0.24, 0.46, 0.52) * streamStreak;
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        col = mix(col, uSkyColor * 0.98, clamp(fresnel * 0.52, 0.0, 0.54));
        float spec = pow(max(dot(N, H), 0.0), 56.0) * (0.45 + 0.55 * n2);
        float glint = pow(max(dot(N, H), 0.0), 120.0) * smoothstep(0.56, 0.88, n1 * n2 * 1.6) * 1.6;
        col += uSunColor * (spec * 0.85 + glint);

        float bankFoam = smoothstep(1.9, 3.2, bankDist) * smoothstep(0.38, 0.78, wave) * 0.65;
        float poolD = length(xz - vec2(-16.2, 6.4));
        float poolRing = exp(-poolD * 0.52) * (0.58 + 0.42 * sin(poolD * 4.8 - t * 5.2));
        float pierFoam = exp(-length(xz - vec2(-1.8, 7.6)) * 1.15) * 0.42
                       + exp(-length(xz - vec2( 1.8, 7.6)) * 1.15) * 0.42;
        float foam = clamp(bankFoam + poolRing * 0.92 + pierFoam * (0.6 + 0.4 * n2), 0.0, 0.94);
        col = mix(col, vec3(0.95, 0.99, 1.0), foam);

        float fogF = smoothstep(uFogNear, uFogFar, vFogDepth);
        gl_FragColor = vec4(mix(col, uFogColor, fogF), 1.0);
      }
    `,
  }));
}

// ---------- 山崖飞瀑 / 熔岩飞瀑 Shader ----------
function makeTownWaterfallMaterial(isDread = false) {
  return getSharedMaterial(isDread ? 'town_lavafall_shader_v2' : 'town_waterfall_shader_v2', () => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIsDread: { value: isDread ? 1.0 : 0.0 },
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
      uniform float uIsDread;
      varying vec2 vUv;
      void main() {
        float t = mod(uTime, 256.0);
        float edge = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float vFade = smoothstep(0.0, 0.10, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
        float s1 = sin(vUv.x * 26.0 + sin(vUv.y * 8.0 + t * 4.4) * 1.4) * 0.5 + 0.5;
        float s2 = sin(vUv.y * 16.0 + t * 6.0 + vUv.x * 10.0) * 0.5 + 0.5;
        float foam = smoothstep(0.28, 0.86, s1 * 0.55 + s2 * 0.45);
        float bottomSpray = (1.0 - smoothstep(0.0, 0.30, vUv.y)) * 0.78;
        vec3 colRoyal = mix(vec3(0.42, 0.88, 0.98), vec3(0.97, 0.995, 1.0), clamp(foam * 0.78 + bottomSpray, 0.0, 1.0));
        vec3 colDread = mix(vec3(0.92, 0.22, 0.04), vec3(1.0, 0.88, 0.36), clamp(foam * 0.82 + bottomSpray * 0.6, 0.0, 1.0));
        vec3 col = mix(colRoyal, colDread, uIsDread);
        float alpha = edge * vFade * (0.70 + 0.28 * foam + bottomSpray * 0.26);
        gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.95));
      }
    `,
  }));
}

// ---------- 谷底薄雾柔和大气分层 Shader（营造远景雪峰与近景主城空气透视！） ----------
function makeValleyMistMaterial() {
  return getSharedMaterial('town_valley_mist_shader', () => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime:    { value: 0 },
      uColor:   { value: new THREE.Color(0xdaf0ff) },
      uOpacity: { value: 0.34 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float t = mod(uTime, 512.0);
        float xFade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
        float yFade = smoothstep(0.0, 0.25, vUv.y) * (1.0 - smoothstep(0.45, 1.0, vUv.y));
        float wisp = 0.72 + 0.28 * sin(vUv.x * 16.0 - t * 0.25 + sin(vUv.y * 5.0) * 1.2);
        gl_FragColor = vec4(uColor, xFade * yFade * wisp * uOpacity);
      }
    `,
  }));
}

// ---------- 交互金环 / 蓝图信标 Shader ----------
function makeSelectionRingMaterial(key, colorHex = 0xfde047, opacity = 0.88, dashed = false) {
  return getSharedMaterial(key, () => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime:    { value: 0 },
      uColor:   { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uDashed:  { value: dashed ? 1.0 : 0.0 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uDashed;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.42) discard;
        float ang = atan(p.y, p.x);
        float t = mod(uTime, 628.3185);
        float outerRing = exp(-pow((r - 0.88) * 14.0, 2.0));
        float innerRing = exp(-pow((r - 0.68) * 16.0, 2.0)) * 0.55;
        float seg = 0.55 + 0.45 * sin(ang * 12.0 - t * 2.2);
        float dashMask = mix(0.84 + 0.16 * seg, smoothstep(0.28, 0.72, seg), uDashed);
        float pulse = 0.82 + 0.18 * sin(t * 3.4);
        float halo = smoothstep(1.0, 0.86, r) * smoothstep(0.44, 0.84, r) * 0.24;
        float alpha = clamp((outerRing * dashMask + innerRing * (0.7 + 0.3 * seg) + halo) * pulse * uOpacity, 0.0, 0.95);
        vec3 col = mix(uColor, vec3(1.0, 0.99, 0.90), outerRing * 0.55);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  }));
}

// ---------- 柔和体积阳光柱 Shader ----------
function makeSunbeamMaterial() {
  return getSharedMaterial('town_sunbeam_shader', () => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime:    { value: 0 },
      uColor:   { value: new THREE.Color(0xfff1c4) },
      uOpacity: { value: 0.22 },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      void main() {
        float t = mod(uTime, 256.0);
        float xFade = sin(vUv.x * 3.1415926);
        xFade = xFade * xFade;
        float yFade = smoothstep(0.0, 0.26, vUv.y) * (1.0 - smoothstep(0.50, 1.0, vUv.y));
        float shimmer = 0.78 + 0.22 * sin(vUv.x * 9.0 + t * 0.55);
        gl_FragColor = vec4(uColor, xFade * yFade * shimmer * uOpacity);
      }
    `,
  }));
}

// ---------- 零点光源温暖光晕池 Shader（1 个 InstancedMesh 赋予提灯/酒馆/熔炉/星塔/圣杯绘画级暖光！） ----------
function makeWarmGlowPoolMaterial() {
  return getSharedMaterial('town_warm_glow_pool_w13', () => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime:      { value: 0 },
      uIntensity: { value: 0.55 },
      uFlicker:   { value: 0.0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vPhase;
      void main() {
        vUv = uv;
        #ifdef USE_INSTANCING_COLOR
          vColor = instanceColor;
        #else
          vColor = vec3(1.0, 0.78, 0.36);
        #endif
        vec3 center = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float rad = length(vec3(instanceMatrix[0].x, instanceMatrix[0].y, instanceMatrix[0].z));
        vPhase = center.x * 1.37 + center.z * 0.91 + center.y * 0.53;
        vec3 camRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vec3 camUp    = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 wp = center + (camRight * position.x + camUp * position.y) * rad;
        gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uIntensity;
      uniform float uFlicker;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vPhase;
      void main() {
        float r = length(vUv * 2.0 - 1.0);
        if (r > 1.0) discard;
        // 暮色/星夜/奥术/魔城多谐波温润烛火呼吸微闪（perf-low 与正午 uFlicker=0.0 零闪烁、零额外 CPU！）
        float breath = 1.0 + uFlicker * (
          0.085 * sin(uTime * 3.4 + vPhase) +
          0.055 * sin(uTime * 7.9 + vPhase * 1.7) * cos(uTime * 2.3 - vPhase * 0.6) +
          0.030 * sin(uTime * 13.1 - vPhase * 2.4)
        );
        float core = exp(-r * r * 5.4) * 0.54;
        float halo = exp(-r * r * 1.85) * 0.30 * (1.0 - r * r);
        float a = clamp((core + halo) * breath * uIntensity, 0.0, 0.86);
        vec3 col = mix(vColor, vec3(1.0, 0.95, 0.84), clamp(core * 0.38 + uFlicker * max(0.0, breath - 1.0) * 1.2, 0.0, 0.56));
        gl_FragColor = vec4(col, a);
      }
    `,
  }));
}

// ---------- 喷泉水镜 & 溪岸苔岩动态涟漪圈 Shader（1 个 InstancedMesh 零阴影成本！） ----------
function makeWaterRippleMaterial(isDread = false) {
  return getSharedMaterial(isDread ? 'town_ripple_dread_w4' : 'town_ripple_royal_w4', () => new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime:    { value: 0 },
      uIsDread: { value: isDread ? 1.0 : 0.0 },
    },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vPhase = instanceMatrix[3][0] * 0.73 + instanceMatrix[3][2] * 1.19;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */`
      uniform float uTime;
      uniform float uIsDread;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float t = mod(uTime, 256.0);
        float ring = sin(r * 16.0 - t * 3.8 + vPhase) * 0.5 + 0.5;
        float sharp = smoothstep(0.60, 0.95, ring);
        float rim = exp(-pow((r - 0.82) * 8.0, 2.0)) * 0.55;
        float fade = smoothstep(1.0, 0.55, r) * (0.35 + 0.65 * smoothstep(0.08, 0.30, r));
        float spark = smoothstep(0.84, 0.99, sin(atan(p.y, p.x) * 6.0 + t * 2.4 + vPhase) * 0.5 + 0.5) * sharp * 0.5;
        vec3 cRoyal = mix(vec3(0.45, 0.92, 1.0), vec3(1.0, 1.0, 0.98), sharp * 0.65 + spark);
        vec3 cDread = mix(vec3(1.0, 0.44, 0.12), vec3(1.0, 0.92, 0.48), sharp * 0.70 + spark);
        vec3 col = mix(cRoyal, cDread, uIsDread);
        float a = clamp((sharp * 0.46 + rim + spark) * fade, 0.0, 0.88);
        gl_FragColor = vec4(col, a);
      }
    `,
  }));
}

// ---------- GPU 振翅翱翔狮鹫 / 魔鸦 Shader（3 Mesh 压缩为 1 InstancedMesh！） ----------
function makeFlappingBirdMaterial() {
  return getSharedMaterial('town_flapping_bird_w4', () => new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */`
      uniform float uTime;
      attribute vec3 color;
      varying vec3 vColor;
      varying float vShade;
      void main() {
        vColor = color;
        vec3 pos = position;
        float phase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.27;
        float flap = sin(uTime * 5.8 + phase) * 0.52;
        float wx = abs(pos.x);
        if (wx > 0.06) {
          float ang = flap * sign(pos.x);
          float c = cos(ang);
          float s = sin(ang);
          pos.xy = vec2(pos.x * c - pos.y * s, pos.x * s + pos.y * c);
        }
        vShade = 0.78 + 0.24 * clamp(pos.y * 1.5 + 0.5, 0.0, 1.0);
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(pos, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      varying vec3 vColor;
      varying float vShade;
      void main() {
        gl_FragColor = vec4(vColor * vShade, 1.0);
      }
    `,
  }));
}

// ---------- 简易塑形辅助（临时几何交由 bakeStaticGroup 合并释放！） ----------
function addBox(parent, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCyl(parent, rt, rb, h, seg, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCone(parent, r, h, seg, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

function addGeo(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (sx !== 1 || sy !== 1 || sz !== 1) m.scale.set(sx, sy, sz);
  if (ry) m.rotation.y = ry;
  parent.add(m);
  return m;
}

function addDome(parent, r, mat, x, y, z, sy = 1) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), mat);
  m.position.set(x, y, z);
  if (sy !== 1) m.scale.set(1, sy, 1);
  parent.add(m);
  return m;
}

// 哥特尖拱彩绘亮窗（石框尖拱 + 窗台石檐 + 十字竖棂 + 内嵌暖光彩窗，彻底取代平板黄方块！）
function addGothicWindow(parent, M, x, y, z, w, h, ry = 0, glassMat = null, frameMat = null, mullionMat = null) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (ry) g.rotation.y = ry;
  const fm = frameMat || M.stone;
  const gm = glassMat || M.windowGlow;
  const mm = mullionMat || M.iron;
  addGeo(g, townArchGeo(w * 1.38, h * 1.18, 0.18, w * 0.44, 'gothic'), fm, 0, -h * 0.55, 0.04);
  addBox(g, w * 0.78, h * 0.76, 0.06, gm, 0, -h * 0.08, 0.02);
  addCone(g, w * 0.40, h * 0.36, 4, gm, 0, h * 0.42, 0.02);
  addBox(g, 0.045, h * 0.94, 0.08, mm, 0, 0.0, 0.06);
  addBox(g, w * 0.84, 0.045, 0.08, mm, 0, 0.04, 0.06);
  addBox(g, w * 1.52, 0.09, 0.22, fm, 0, -h * 0.56, 0.07);
  parent.add(g);
}

// 中世纪铁艺壁灯 / 庭院路灯（挂架 + 发光暖灯笼，黄昏/奥术/魔城尤为璀璨！）
function addLanternBracket(parent, M, x, y, z, ry = 0, bracketMat = null, glowMat = null) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (ry) g.rotation.y = ry;
  const bm = bracketMat || M.iron;
  const gm = glowMat || M.windowGlow;
  addBox(g, 0.06, 0.06, 0.32, bm, 0, 0.16, 0.14);
  addCyl(g, 0.10, 0.07, 0.24, 6, gm, 0, 0.0, 0.26);
  addCone(g, 0.13, 0.12, 6, bm, 0, 0.16, 0.26);
  parent.add(g);
}

// 大教堂级城垛圆塔（挑檐牛腿斗拱 + 齿垛 + 哥特尖窗 + 飞檐微凹尖塔顶 + 贴合鎏金塔环！）
function addCastleTower(parent, M, x, y, z, r, h, roofH, roofMat, opts = {}) {
  const { gilded = false, merlons = 6, dread = false } = opts;
  addCyl(parent, r * 1.12, r * 1.26, 0.52, 10, M.stone, x, y + 0.26, z);
  addCyl(parent, r * 0.96, r * 1.04, h, 10, M.stone, x, y + 0.52 + h * 0.5, z);
  const topY = y + 0.52 + h;
  addCyl(parent, r * 1.18, r * 1.00, 0.36, 10, M.stone, x, topY + 0.14, z);
  for (let i = 0; i < merlons; i++) {
    const a = (i / merlons) * Math.PI * 2;
    addBox(parent, r * 0.36, 0.34, 0.22, M.stone, x + Math.cos(a) * r * 1.06, topY + 0.44, z + Math.sin(a) * r * 1.06, 0, -a, 0);
    addBox(parent, 0.12, 0.24, 0.20, M.stone, x + Math.cos(a) * r * 1.02, topY - 0.06, z + Math.sin(a) * r * 1.02, 0, -a, 0);
  }
  if (gilded) {
    addCyl(parent, r * 1.20, r * 1.20, 0.10, 10, M.gold, x, topY + 0.28, z);
  }
  addGothicWindow(parent, M, x, y + 0.52 + h * 0.62, z + r * 0.94, r * 0.44, Math.min(1.1, h * 0.34), 0, M.windowGlow, M.marble, M.stone);
  if (roofH > 0) {
    addGeo(parent, flaredSpireRoofGeo(r * 1.24, roofH, 10), roofMat, x, topY + 0.30, z);
    addCyl(parent, 0.03, 0.05, 0.78, 6, M.gold, x, topY + 0.30 + roofH + 0.36, z);
    if (gilded) {
      // 严丝合缝贴合微凹飞檐尖塔的鎏金双束环与宝顶金球（绝无穿模！）
      addCyl(parent, r * 0.76, r * 0.86, 0.10, 10, M.gold, x, topY + 0.30 + roofH * 0.24, z);
      addCyl(parent, r * 0.36, r * 0.44, 0.08, 10, M.gold, x, topY + 0.30 + roofH * 0.60, z);
      addDome(parent, 0.14, M.gold, x, topY + 0.30 + roofH + 0.12, z, 1.4);
    }
    if (dread) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        addCone(parent, 0.11, 0.66, 5, M.stone, x + Math.cos(a) * r * 1.14, topY + 0.58, z + Math.sin(a) * r * 1.14);
      }
    }
  }
}

// =========================================================================
// 0. 多层锯齿阿尔卑斯雪峰山脉 / 火山黑曜裂谷山群（彻底取代锥形金字塔！）
// =========================================================================
function buildLayeredMountainMassif(isDread, mat) {
  const group = new THREE.Group();

  // 辅助：确定性多频脊状山脉噪声（1 - |sin| 塑造锐利阿尔卑斯冰川山脊与不对称山垭！）
  const ridged = (u, v, seed) => {
    const a = 1.0 - Math.abs(Math.sin(u * 1.15 + seed + Math.cos(v * 1.4) * 0.7));
    const b = 1.0 - Math.abs(Math.sin(u * 2.55 - v * 1.9 + seed * 1.7));
    const c = 1.0 - Math.abs(Math.cos(u * 5.20 + v * 3.8 - seed * 0.9));
    return a * a * 0.58 + b * b * 0.30 + c * 0.12;
  };

  const makeRangeLayer = ({
    width, depth, segX, segZ, zCenter, maxH, baseY, seed,
    valleyPassWidth, valleyPassDepth, farLayer,
  }) => {
    const g = new THREE.PlaneGeometry(width, depth, segX, segZ);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    // 先计算三维脊状高度场
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      // 横向弧形环抱山谷（两侧略向前抱合，构图更具史诗纵深！）
      const nx = lx / (width * 0.5); // -1..1
      const nz = lz / (depth * 0.5); // -1..1 (-1=远背, +1=近麓)
      const curveZ = zCenter + nx * nx * (farLayer ? 12.0 : 10.5) + lz;

      // 前后山脊剖面：中心主脊高耸、向前后缓斜落脚
      const ridgeEnv = Math.pow(Math.max(0, 1.0 - Math.abs(nz + 0.08) * 1.06), 1.32);
      // 中央主城正后方留出优雅山口低鞍，两侧群峰雄踞（绝不压死主城金穹顶！）
      const passDip = 1.0 - valleyPassDepth * Math.exp(-Math.pow(lx / valleyPassWidth, 2.0));
      const asym = 0.86 + 0.28 * Math.sin(nx * 2.7 + seed) + 0.18 * Math.cos(nx * 5.1 - seed * 0.6);
      const rn = ridged(lx * 0.055, lz * 0.085, seed);
      const cragDetail = Math.sin(lx * 0.22 + lz * 0.19) * 0.65 + Math.cos(lx * 0.37 - lz * 0.28) * 0.35;

      const y = baseY + ridgeEnv * maxH * passDip * asym * (0.42 + 0.78 * rn) + ridgeEnv * cragDetail;
      pos.setXYZ(i, lx, y, curveZ);
    }
    g.computeVertexNormals();

    // 基于真实坡度法线 (N.y) + 斜向冰川沟壑染色：陡峭岩壁裸露深花岗岩/黑曜岩，山脊与斜槽覆盖皑皑积雪 / 炽烈熔岩裂纹！
    const nrm = g.attributes.normal;
    const cols = new Float32Array(pos.count * 3);
    const cTmp = new THREE.Color();

    // Royal：远层偏空气透视蓝灰岩、近层深花岗岩 + 防泛白冷银雪槽；Dread：焦黑玄武岩 + 火山余烬裂脉
    const cFoot  = new THREE.Color(isDread ? (farLayer ? 0x3b1b22 : 0x321a22) : (farLayer ? 0x3b5274 : 0x2c4034));
    const cCliff = new THREE.Color(isDread ? (farLayer ? 0x4c242c : 0x3e262e) : (farLayer ? 0x4b6486 : 0x344254));
    const cSnow  = new THREE.Color(isDread ? (farLayer ? 0x9c3624 : 0xc44822) : (farLayer ? 0xb6cadf : 0xcad8e6));
    const cLava  = new THREE.Color(0xff842c);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const ny = nrm.getY(i); // 1=平缓, 0=垂直绝壁
      const hNorm = clamp((y - baseY) / Math.max(1, maxH), 0, 1);
      // 斜向冰川雪槽 / 熔岩裂隙走向 + 岩层条纹
      const couloir = Math.sin(x * 0.19 + y * 0.28 + seed) * 0.5 + 0.5;
      const strata = 0.88 + 0.12 * Math.sin(y * 1.25 + x * 0.14);
      const steepRock = 1.0 - smoothstep(0.42, 0.78, ny);

      cTmp.copy(cFoot).lerp(cCliff, clamp(hNorm * 1.45, 0, 1)).multiplyScalar(strata);
      if (!isDread) {
        const snowLine = 0.44 - couloir * 0.16 + steepRock * 0.34;
        const snowMask = smoothstep(snowLine, snowLine + 0.18, hNorm);
        cTmp.lerp(cSnow, snowMask * (farLayer ? 0.86 : 0.96));
      } else {
        const ridgeGlow = smoothstep(0.48, 0.86, hNorm) * (0.45 + 0.55 * couloir);
        cTmp.lerp(cSnow, ridgeGlow * 0.82);
        const fissure = smoothstep(0.84, 0.97, couloir) * smoothstep(0.28, 0.65, hNorm) * (1.0 - farLayer * 0.5);
        cTmp.lerp(cLava, fissure * 0.88);
      }
      cols[i * 3]     = cTmp.r;
      cols[i * 3 + 1] = cTmp.g;
      cols[i * 3 + 2] = cTmp.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return new THREE.Mesh(g, mat);
  };

  function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / Math.max(0.0001, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  // 远景缥缈阿尔卑斯主山脉（宽 165、高 34，精简远景细分零剪影损失！）
  group.add(makeRangeLayer({
    width: 165, depth: 32, segX: 48, segZ: 10,
    zCenter: -66, maxH: 34.0, baseY: -4.0, seed: 1.4,
    valleyPassWidth: 16, valleyPassDepth: 0.26, farLayer: true,
  }));

  // 中景锯齿花岗岩 / 黑曜岩副山脊
  group.add(makeRangeLayer({
    width: 118, depth: 24, segX: 40, segZ: 9,
    zCenter: -39, maxH: 22.5, baseY: -3.2, seed: 4.1,
    valleyPassWidth: 18, valleyPassDepth: 0.42, farLayer: false,
  }));

  return group;
}

// =========================================================================
// 1. 阶梯王城 / 魔城全景地形、高架桥、白玉阶梯、溪岸苔岩、常春藤、蕨丛与水车栈桥
// =========================================================================
function buildTerrainGroup(theme, M) {
  const isDread = theme === 'dread';
  const root = new THREE.Group();
  root.name = 'town_terrain_static';

  // 0) 远景与中景多层锯齿阿尔卑斯/火山山脉（与崖石/溪岸巨石合批至 1 个 M.massif Mesh！）
  root.add(buildLayeredMountainMassif(isDread, M.massif));

  // 1) 雕塑山谷高度场网格（42×34 顺滑低面）
  const W = 94, D = 78, segX = 42, segZ = 34;
  const terrGeo = new THREE.PlaneGeometry(W, D, segX, segZ);
  terrGeo.rotateX(-Math.PI / 2);
  const pos = terrGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();
  const cGrass = new THREE.Color(isDread ? 0x482c30 : 0x34662c);
  const cGrassHi = new THREE.Color(isDread ? 0x623b3a : 0x508036);
  const cMeadowGold = new THREE.Color(isDread ? 0x7a3e2c : 0x6c8636);
  const cRock = new THREE.Color(isDread ? 0x42303a : 0x6d746f);
  const cBed = new THREE.Color(isDread ? 0x601c10 : 0x2c4e5c);
  const cRoad = new THREE.Color(isDread ? 0x58464e : 0x9c8664);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = townTerrainHeight(x, z);
    pos.setY(i, y);

    if (y < -1.1) {
      cTmp.copy(cBed);
    } else if (y > 3.5) {
      const t = clamp((y - 3.5) / 3.8, 0, 1);
      cTmp.copy(cGrass).lerp(cRock, clamp(t * 1.15, 0, 1));
    } else {
      const m = 0.5 + 0.5 * Math.sin(x * 0.24 + z * 0.19);
      const g2 = 0.5 + 0.5 * Math.cos(x * 0.15 - z * 0.28);
      cTmp.copy(cGrass).lerp(cGrassHi, m).lerp(cMeadowGold, g2 * 0.28);
      const riverZ = 7.6 + Math.sin(x * 0.16) * 1.1;
      if (Math.abs(z - riverZ) < 4.5) {
        cTmp.lerp(cRock, clamp((4.5 - Math.abs(z - riverZ)) / 3.0, 0, 0.72));
      }
      if (Math.abs(x) < 4.8 && z > -2.5 && z < 6.5) {
        cTmp.lerp(cRoad, 0.52);
      }
    }
    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }
  terrGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrGeo.computeVertexNormals();
  root.add(new THREE.Mesh(terrGeo, M.terrain));

  // 2) 中央卫城八角阶梯石灰岩高台 + 挡土扶壁 + 垂壁常春藤 + 12 级白玉大阶梯
  addCyl(root, 5.9, 7.2, 3.88, 8, M.stone, 0, 1.88, -5.0, 0, Math.PI / 8, 0);
  addCyl(root, 6.12, 6.04, 0.26, 8, M.cobble, 0, 3.74, -5.0, 0, Math.PI / 8, 0);
  for (const bx of [-4.4, -2.4, 2.4, 4.4]) {
    addBox(root, 0.74, 3.75, 0.88, M.stone, bx, 1.88, -0.35);
  }
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i) <= 1) continue;
    addBox(root, 0.58, 0.40, 0.32, M.marble, i * 1.02, 4.02, -0.22);
  }
  // 垂挂在卫城挡土石墙与兵营台地上的常春藤蔓（Royal = 翠绿藤蔓，Dread = 暗红荆藤）
  const ivySpots = [
    [-3.45, 2.55,  0.22, 0.0, 1.55, 1],
    [ 3.45, 2.65,  0.22, 0.0, 1.45, 2],
    [-5.45, 2.35, -1.60, 0.65, 1.50, 3],
    [ 5.45, 2.40, -1.60, -0.65, 1.40, 4],
    [-8.40, 1.25,  1.95, 0.42, 1.15, 5],
    [ 9.90, 1.18,  2.10, -0.38, 1.15, 6],
  ];
  for (const [ix, iy, iz, iry, isc, seed] of ivySpots) {
    addGeo(root, sculptedIvyVineGeo(0.55, 1.25, seed), M.foliage, ix, iy, iz, isc, isc, isc, iry);
  }

  // 宏伟 12 级白玉大阶梯 + 四座圣火铜盆柱 + 铁艺阶梯提灯
  const steps = 12;
  for (let s = 0; s < steps; s++) {
    const t = s / (steps - 1);
    const topY = 0.48 + t * 3.30;
    const sz = 2.45 - t * 2.80;
    const sw = 3.55 - t * 0.42;
    addBox(root, sw, topY + 0.30, 0.42, M.marble, 0, (topY - 0.30) * 0.5, sz);
  }
  for (const side of [-1, 1]) {
    addBox(root, 0.42, 0.86, 4.35, M.stone, side * 1.88, 2.38, 0.92, 0.82, 0, 0);
    for (const [py, pz] of [[0.85, 2.72], [4.18, -0.32]]) {
      addBox(root, 0.64, 1.24, 0.64, M.marble, side * 1.98, py, pz);
      addCyl(root, 0.24, 0.16, 0.32, 8, M.gold, side * 1.98, py + 0.74, pz);
      addCone(root, 0.16, 0.34, 6, M.emberGlow, side * 1.98, py + 1.02, pz);
    }
    // 庭院铁艺路灯（照亮喷泉广场与大道！）
    addCyl(root, 0.06, 0.09, 2.15, 6, M.iron, side * 2.75, 1.32, 4.35);
    addLanternBracket(root, M, side * 2.75, 2.22, 4.35, side > 0 ? -Math.PI / 2 : Math.PI / 2);
  }

  // 3) 兵营、铁匠铺、魔法高塔、圣杯峰台地底座 + 100% 落地连接阶梯与飞拱石桥
  addCyl(root, 3.85, 4.6, 2.10, 8, M.stone, -10.2, 0.94, -1.1, 0, 0.3, 0);
  addCyl(root, 4.00, 3.92, 0.20, 8, M.cobble, -10.2, 1.96, -1.1, 0, 0.3, 0);
  // 兵营台地南向 5 级实心石阶与两侧护壁（无缝接入酒馆广场大道！）
  {
    const bsG = new THREE.Group();
    bsG.position.set(-9.15, 0.24, 2.55);
    bsG.rotation.y = 0.36;
    for (let s = 0; s < 5; s++) {
      const k = s / 4;
      const topY = 0.26 + k * 1.44;
      addBox(bsG, 1.75, topY + 0.55, 0.44, M.stone, 0, (topY - 0.55) * 0.5, 0.84 - k * 1.68);
    }
    for (const side of [-1, 1]) {
      addBox(bsG, 0.26, 1.35, 2.05, M.marble, side * 0.98, 0.68, 0, 0.62, 0, 0);
    }
    root.add(bsG);
  }

  addCyl(root, 3.65, 4.4, 2.00, 8, M.stone,  11.6, 0.88, -0.7, 0, 0.2, 0);
  addCyl(root, 3.82, 3.74, 0.20, 8, M.cobble,  11.6, 1.86, -0.7, 0, 0.2, 0);
  // 铁匠铺台地南向 5 级实心石阶与两侧护壁（无缝接入商行广场！）
  {
    const smG = new THREE.Group();
    smG.position.set(10.15, 0.24, 2.55);
    smG.rotation.y = -0.44;
    for (let s = 0; s < 5; s++) {
      const k = s / 4;
      const topY = 0.26 + k * 1.34;
      addBox(smG, 1.68, topY + 0.55, 0.44, M.stone, 0, (topY - 0.55) * 0.5, 0.84 - k * 1.68);
    }
    for (const side of [-1, 1]) {
      addBox(smG, 0.26, 1.28, 2.05, M.stone, side * 0.94, 0.64, 0, 0.58, 0, 0);
    }
    root.add(smG);
  }

  addGeo(root, sculptedCragBaseGeo(3.6, 4.3, 19), M.cliff, 10.8, -0.10, -6.6, 1.10, 1.0, 1.04, 0.4);
  addCyl(root, 3.25, 3.45, 0.32, 12, M.cobble, 10.8, 4.10, -6.6);
  // 卫城-魔法高塔哥特石拱飞桥（双实心石墩深插山坡 + 尖拱斜撑石拱肋 + 两侧女儿墙，彻底消除悬空石板且超省面！）
  {
    const skyBr = new THREE.Group();
    skyBr.position.set(6.2, 3.86, -5.8);
    skyBr.rotation.set(0, 0.26, 0.08);
    addBox(skyBr, 5.45, 0.42, 1.46, M.stone, 0, 0, 0);
    addBox(skyBr, 5.45, 0.14, 1.26, M.cobble, 0, 0.22, 0);
    for (const sz of [-0.66, 0.66]) {
      addBox(skyBr, 5.45, 0.42, 0.18, M.marble, 0, 0.40, sz);
    }
    // 尖拱石肋斜撑（以极省面几何勾勒清晰哥特拱券！）
    addBox(skyBr, 1.65, 0.56, 1.32, M.stone, -0.78, -0.68, 0, 0, 0, 0.52);
    addBox(skyBr, 1.65, 0.56, 1.32, M.stone,  0.78, -0.68, 0, 0, 0, -0.52);
    for (const px of [-1.42, 1.42]) {
      addBox(skyBr, 0.86, 4.15, 1.44, M.stone, px, -2.18, 0);
    }
    root.add(skyBr);
  }

  addGeo(root, sculptedCragBaseGeo(3.9, 5.3, 31), M.cliff, -10.2, -0.10, -7.2, 1.12, 1.0, 1.06, -0.35);
  addCyl(root, 3.4, 3.7, 0.36, 12, M.marble, -10.2, 5.08, -7.2);
  // 圣杯神殿-卫城 6 级白玉朝圣阶梯与实心山岩扶壁底座（100% 扎实落地！）
  {
    const grG = new THREE.Group();
    grG.position.set(-6.55, 3.74, -5.85);
    grG.rotation.y = -0.34;
    for (let s = 0; s < 6; s++) {
      const k = s / 5;
      const topY = 0.20 + k * 1.18;
      addBox(grG, 0.48, topY + 2.40, 1.56, M.marble, 1.05 - k * 2.10, (topY - 2.40) * 0.5, 0);
    }
    for (const sz of [-0.84, 0.84]) {
      addBox(grG, 2.48, 0.92, 0.24, M.stone, 0, 0.56, sz, 0, 0, -0.46);
    }
    root.add(grG);
  }

  // 4) 中庭鹅卵石皇家广场、主大道（加厚深基座完全沉入土坡）、系缆雕石墩与中央喷泉纪念碑
  addCyl(root, 4.1, 4.45, 0.56, 16, M.cobble, 0.0, 0.02, 3.9);
  addBox(root, 3.2, 0.56, 5.4, M.cobble, 0.0, 0.02, 4.6);
  addBox(root, 14.8, 0.62, 2.1, M.cobble, 0.0, -0.01, 4.7);
  addBox(root, 14.9, 0.70, 0.22, M.stone, 0.0, -0.02, 5.72);
  // 马厩-酒馆临河石木栈道高架桥（实心石台端座 + 4 对深桩木构架桥墩 + 斜撑 + 石砌路缘，近景 100% 稳固落地！）
  {
    const stCauseway = new THREE.Group();
    stCauseway.position.set(-11.4, 0.34, 4.0);
    stCauseway.rotation.set(0, 0.24, 0.03);
    addBox(stCauseway, 6.85, 0.22, 1.82, M.cobble, 0, 0, 0);
    for (const sz of [-0.88, 0.88]) {
      addBox(stCauseway, 6.85, 0.32, 0.18, M.stone, 0, 0.04, sz);
      addBox(stCauseway, 6.55, 0.22, 0.18, M.timber, 0, -0.20, sz * 0.84);
    }
    // 东西两座实心石砌桥台挡墙（严丝合缝衔接入马厩与酒馆台坡！）
    for (const ex of [-3.12, 3.12]) {
      addBox(stCauseway, 0.76, 1.85, 1.96, M.stone, ex, -0.96, 0);
    }
    // 4 组方木重柱桥墩 + 石墩基座 + 横梁斜撑（直插河岸土坡与河床，绝无悬空缝隙！）
    for (const px of [-2.25, -0.75, 0.75, 2.25]) {
      for (const pz of [-0.70, 0.70]) {
        addBox(stCauseway, 0.22, 2.35, 0.22, M.timber, px, -1.26, pz);
        if (pz > 0) addBox(stCauseway, 0.34, 0.56, 0.34, M.stone, px, -1.55, pz);
      }
      addBox(stCauseway, 0.16, 0.16, 1.56, M.timber, px, -0.34, 0);
    }
    for (const px of [-0.75, 0.75]) {
      addBox(stCauseway, 0.12, 0.12, 1.66, M.timber, px, -0.82, 0, 0.48, 0, 0);
    }
    root.add(stCauseway);
  }
  // 广场两侧古典雕石立柱墩
  for (const [bx, bz] of [[-4.2, 3.8], [4.2, 3.8], [-4.4, 5.6], [4.4, 5.6]]) {
    addGeo(root, sculptedMooringBollardGeo(0.22, 0.68), M.marble, bx, 0.30, bz);
  }
  addCyl(root, 1.28, 1.42, 0.34, 12, M.marble, 0.0, 0.44, 4.2);
  addCyl(root, 1.08, 1.08, 0.08, 12, M.cobble, 0.0, 0.58, 4.2);
  addCyl(root, 0.24, 0.34, 1.18, 8, M.marble, 0.0, 1.04, 4.2);
  addCyl(root, 0.58, 0.28, 0.22, 10, M.marble, 0.0, 1.62, 4.2);
  addCone(root, 0.18, 0.58, 6, M.gold, 0.0, 2.02, 4.2);

  // 5) 前景三孔宏伟石拱高架桥 + 拱心石浮雕 + 桥头提灯
  const bridgeZ = 7.6;
  addBox(root, 3.4, 0.42, 7.8, M.cobble, 0.0, 0.16, bridgeZ);
  for (const side of [-1, 1]) {
    addBox(root, 0.34, 0.62, 7.8, M.stone, side * 1.66, 0.58, bridgeZ);
    for (const pz of [bridgeZ - 3.5, bridgeZ, bridgeZ + 3.5]) {
      addBox(root, 0.54, 1.02, 0.54, M.marble, side * 1.70, 0.76, pz);
      addCone(root, 0.20, 0.34, 6, M.gold, side * 1.70, 1.44, pz);
    }
    addGeo(root, townArchGeo(3.2, 2.6, 0.44, 1.05, 'flat'), M.stone, side * 1.48, -2.55, bridgeZ, 1, 1, 1, Math.PI / 2);
    addGeo(root, townArchGeo(2.4, 2.4, 0.44, 0.78, 'flat'), M.stone, side * 1.48, -2.40, bridgeZ - 2.45, 1, 1, 1, Math.PI / 2);
    addGeo(root, townArchGeo(2.4, 2.4, 0.44, 0.78, 'flat'), M.stone, side * 1.48, -2.40, bridgeZ + 2.45, 1, 1, 1, Math.PI / 2);
    addGeo(root, sculptedKeystoneReliefGeo(0.28, 0.34, 0.16), M.marble, side * 1.74, -0.35, bridgeZ, 1, 1, 1, Math.PI / 2);
  }
  for (const pz of [bridgeZ - 1.55, bridgeZ + 1.55]) {
    addBox(root, 3.6, 3.1, 0.84, M.stone, 0.0, -1.65, pz);
  }

  // 6) 瀑布悬崖岩壁 + 河畔木质水车栈桥与磨坊石墩（位于左侧瀑布入潭处！）
  addGeo(root, sculptedCragBaseGeo(4.2, 7.6, 41), M.cliff, -20.2, -1.8, 0.8, 1.12, 1.0, 1.25, 0.35);
  addGeo(root, sculptedCragBaseGeo(3.6, 5.8, 47), M.cliff, -19.4, -2.2, 4.8, 1.05, 0.9, 0.95, -0.25);
  addBox(root, 2.6, 0.18, 1.45, M.timber, -13.6, -1.12, 6.25, 0, 0.22, 0);
  for (const [px, pz] of [[-14.6, 5.7], [-14.4, 6.8], [-12.6, 5.6], [-12.4, 6.6]]) {
    addCyl(root, 0.10, 0.12, 1.55, 6, M.timber, px, -1.75, pz);
  }
  addBox(root, 1.25, 1.45, 1.15, M.stone, -15.4, -1.05, 5.65, 0, 0.30, 0);
  addGeo(root, curvedRoofGableGeo(1.65, 0.65, 1.40), M.timber, -15.4, -0.32, 5.65, 1, 1, 1, 0.30);

  // 7) 阶梯溪岸苔岩巨石群 + 精选庭院蕨丛与野花灌木（合批至 massif & foliage，零额外桶！）
  const boulders = [
    [-16.2, 7.8, 1.25, 0.82, 11], [-12.4, 8.6, 1.10, 0.72, 13], [-5.2, 6.4, 0.95, 0.62, 17],
    [  5.4, 6.5, 1.05, 0.66, 19], [ 11.8, 7.2, 1.35, 0.88, 23], [15.8, 6.8, 1.45, 0.95, 29],
    [  5.8, 10.4, 1.22, 0.74, 37], [13.2, 10.6, 1.30, 0.80, 41],
  ];
  for (const [rx, rz, rr, rh, seed] of boulders) {
    const ry = townTerrainHeight(rx, rz) - 0.25;
    addGeo(root, sculptedCragBaseGeo(rr, rh, seed), M.cliff, rx, ry, rz, 1.1, 0.9, 1.0, seed * 0.7);
  }

  const floraSpots = [
    [-4.8, 2.4, 1.30, 1], [ 4.8, 2.4, 1.28, 2], [-5.2, 5.2, 1.15, 3], [ 5.2, 5.2, 1.18, 4],
    [-11.8, 4.8, 1.20, 5], [10.6, 4.2, 1.20, 6], [-7.2, 1.2, 1.12, 7], [ 7.6, 1.1, 1.12, 8],
    [13.4, 5.6, 1.25, 12], [-6.6, -3.2, 1.40, 13],
  ];
  for (const [fx, fz, fsc, seed] of floraSpots) {
    const fy = townTerrainHeight(fx, fz) - 0.05;
    addGeo(root, sculptedShrubClusterGeo(0.42 * fsc, 0.36 * fsc, seed), M.foliage, fx, fy, fz, 1, 1, 1, seed * 0.9);
    addGeo(root, sculptedArchFernGeo(0.36 * fsc, 0.26 * fsc, 5, seed + 20), M.foliage, fx + 0.42, fy, fz + 0.28, 1, 1, 1, seed * 1.2);
  }

  _consolidateTownStatic(root, M, { foldCliffToMassif: false, foldGoldToDetail: true });
  applyUniformShadows(root, new Set([M.masonryVC]));
  bakeStaticGroup(root, {
    minShadowRadius: 0,
    cacheKey: `town_terrain_baked_w10_${theme}`,
    minMeshesToBake: 2,
  });
  return root;
}

// =========================================================================
// 2. 垂枝雕塑雪松林 + 金翠河谷橡树林（仅 3 个 InstancedMesh：松冠 + 橡冠 + 共享树干！）
// =========================================================================
function buildInstancedTrees(theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  group.name = 'town_trees';

  const pineCanopyGeo = buildSculptedPineCanopyGeo();
  const trunkGeo = buildGnarledTrunkGeo('town_gnarled_trunk_w4', 0.10, 0.18, 1.28);
  const oakCanopyGeo = buildSculptedOakCanopyGeo();

  const rnd = seededRnd(isDread ? 9199 : 4157);
  const pines = [];
  const oaks = [];

  const isClear = (x, z, pad = 1.25) => {
    const riverZ = 7.6 + Math.sin(x * 0.16) * 1.1;
    if (Math.abs(z - riverZ) < 3.4) return false;
    if (Math.abs(x) < 3.3 && z > -2.0 && z < 11.6) return false;
    for (const key in PLOT_LAYOUT) {
      const pl = PLOT_LAYOUT[key];
      if (Math.hypot(x - pl.x, z - pl.z) < pl.hitR + pad) return false;
    }
    return true;
  };

  // 高山垂枝松林带（悬崖、山坡与护城林带）
  const pineZones = [
    [-21.5, -14.0, -10.5, -0.5, 16],
    [ 14.5,  22.0, -11.8,  2.5, 18],
    [ -7.2,  -4.2, -13.0, -8.2, 7],
    [  4.2,   7.6, -13.0, -8.2, 7],
    [-19.2, -12.8,   6.2, 11.6, 6],
    [ 13.0,  20.0,   4.5, 11.5, 7],
  ];
  for (const [x0, x1, z0, z1, count] of pineZones) {
    for (let i = 0; i < count; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const z = z0 + rnd() * (z1 - z0);
      if (!isClear(x, z, 1.2)) continue;
      pines.push({
        x, y: townTerrainHeight(x, z) - 0.12, z,
        sc: 0.72 + rnd() * 0.65,
        rot: rnd() * Math.PI * 2,
        tilt: (rnd() - 0.5) * 0.08,
        shade: 0.80 + rnd() * 0.36,
      });
    }
  }

  // 金翠河谷阔叶橡树（环抱酒馆、商行、高架桥头与中庭草坡！）
  const oakSpots = [
    [-4.8, 10.8, 0.92], [ 4.8, 10.9, 0.98], [-9.2, 10.4, 0.88], [ 9.6, 10.5, 0.95],
    [-11.8, 5.4, 0.84], [11.6, 4.9, 0.88], [-6.2, 1.0, 0.76], [ 6.4, 0.8, 0.78],
    [-14.6, -3.4, 0.96], [14.8, -3.6, 0.94], [-5.2, -9.2, 0.90], [ 5.5, -9.4, 0.92],
    [-16.8, 8.6, 0.95], [16.2, 8.2, 1.02], [-3.8, 5.8, 0.66], [ 4.0, 5.9, 0.68],
  ];
  for (let i = 0; i < oakSpots.length; i++) {
    const [x, z, sc] = oakSpots[i];
    if (!isClear(x, z, 0.75)) continue;
    oaks.push({
      x, y: townTerrainHeight(x, z) - 0.12, z,
      sc: sc * (0.9 + rnd() * 0.22),
      rot: rnd() * Math.PI * 2,
      warm: rnd(),
    });
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 合并松橡树干为 1 个共享 InstancedMesh（省去 1 次 Draw Call！）
  const allTrunks = new THREE.InstancedMesh(trunkGeo, M.trunk, pines.length + oaks.length);
  allTrunks.castShadow = false;
  allTrunks.receiveShadow = true;

  // Pine Canopy InstancedMesh
  const pCanopies = new THREE.InstancedMesh(pineCanopyGeo, M.foliage, pines.length);
  pCanopies.castShadow = true;
  pCanopies.receiveShadow = true;
  for (let i = 0; i < pines.length; i++) {
    const p = pines[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.tilt, p.rot, p.tilt * 0.6);
    dummy.scale.set(p.sc, p.sc * (0.95 + (i % 3) * 0.08), p.sc);
    dummy.updateMatrix();
    allTrunks.setMatrixAt(i, dummy.matrix);
    pCanopies.setMatrixAt(i, dummy.matrix);
    col.setRGB(
      p.shade * (isDread ? 1.05 : 0.92),
      p.shade * (isDread ? 0.82 : 1.06),
      p.shade * (isDread ? 0.76 : 0.94)
    );
    pCanopies.setColorAt(i, col);
  }
  pCanopies.instanceMatrix.needsUpdate = true;
  if (pCanopies.instanceColor) pCanopies.instanceColor.needsUpdate = true;
  group.add(allTrunks, pCanopies);

  // Oak Canopy InstancedMesh
  let oCanopies = null;
  if (oaks.length > 0) {
    oCanopies = new THREE.InstancedMesh(oakCanopyGeo, M.oakFoliage, oaks.length);
    oCanopies.castShadow = true;
    oCanopies.receiveShadow = true;
    for (let i = 0; i < oaks.length; i++) {
      const o = oaks[i];
      dummy.position.set(o.x, o.y, o.z);
      dummy.rotation.set(0, o.rot, 0);
      dummy.scale.set(o.sc * 1.24, o.sc * 1.18, o.sc * 1.24);
      dummy.updateMatrix();
      allTrunks.setMatrixAt(pines.length + i, dummy.matrix);

      dummy.scale.set(o.sc, o.sc * 0.96, o.sc);
      dummy.updateMatrix();
      oCanopies.setMatrixAt(i, dummy.matrix);
      if (!isDread) {
        col.setRGB(0.86 + o.warm * 0.34, 0.96 + o.warm * 0.14, 0.72 - o.warm * 0.12);
      } else {
        col.setRGB(1.06 + o.warm * 0.22, 0.76 + o.warm * 0.18, 0.62);
      }
      oCanopies.setColorAt(i, col);
    }
    oCanopies.instanceMatrix.needsUpdate = true;
    if (oCanopies.instanceColor) oCanopies.instanceColor.needsUpdate = true;
    group.add(oCanopies);
  }
  allTrunks.instanceMatrix.needsUpdate = true;

  return { group, pines, oaks, pCanopies, oCanopies };
}

// =========================================================================
// 3. 8 大大教堂级交互建筑多阶段 3D 雕塑工厂（严格按材质合批 + cacheKey）
// =========================================================================

// 未建地基：石砌倒角台座 + 木质脚手架桩 + 脉冲蓝图环
function buildUnbuiltPlot(plotId, theme, M) {
  const isDread = theme === 'dread';
  const r = PLOT_LAYOUT[plotId].ringR * 0.78;
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addCyl(staticG, r * 0.98, r * 1.08, 0.30, 8, M.stone, 0, 0.15, 0, 0, Math.PI / 8, 0);

  if (plotId === 'grail_shrine') {
    addCyl(staticG, r * 0.78, r * 0.88, 0.24, 12, M.marble, 0, 0.42, 0);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const colH = (i % 2 === 0) ? 1.38 : 0.74;
      addGeo(staticG, townColumnGeo(0.14, 0.17, colH), M.marble, Math.cos(a) * r * 0.58, 0.52, Math.sin(a) * r * 0.58);
    }
    addCyl(staticG, 0.42, 0.54, 0.48, 8, M.marble, 0, 0.74, 0);
  } else {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const px = Math.cos(a) * r * 0.68, pz = Math.sin(a) * r * 0.68;
      addBox(staticG, 0.34, 0.52, 0.34, M.stone, px, 0.50, pz);
      addCyl(staticG, 0.06, 0.07, 1.45, 6, M.timber, px * 0.96, 1.04, pz * 0.96);
    }
    addBox(staticG, r * 1.05, 0.08, 0.08, M.timber, 0, 1.46, -r * 0.48);
    addBox(staticG, 0.08, 0.08, r * 1.05, M.timber, -r * 0.48, 1.22, 0);
    addGeo(staticG, sculptedFirewoodStackGeo(0.76, 0.32, 0.38, 11), M.timber, 0.35, 0.30, 0.28, 1, 1, 1, 0.32);
    addBox(staticG, 0.56, 0.34, 0.42, M.stone, -0.40, 0.46, -0.18, 0, -0.22, 0);
  }

  _consolidateTownStatic(staticG, M);
  applyUniformShadows(staticG, null);
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_unbuilt_w4_${plotId}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);

  const ringKey = plotId === 'mage_guild_2'
    ? 'town_beacon_arcane'
    : (plotId === 'grail_shrine' ? 'town_beacon_grail' : (isDread ? 'town_beacon_dread' : 'town_beacon_royal'));
  const ringColor = plotId === 'mage_guild_2' ? 0x7dd3fc : (plotId === 'grail_shrine' ? 0xfde047 : (isDread ? 0xff7848 : 0xfbbf24));
  const beaconMat = makeSelectionRingMaterial(ringKey, ringColor, 0.76, true);
  const beacon = new THREE.Mesh(sharedGeo('town_ring_plane', () => {
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    return g;
  }), beaconMat);
  beacon.position.y = 0.36;
  beacon.scale.setScalar(r * 0.96);
  beacon.userData.animated = true;
  group.add(beacon);

  return { group, animHooks: { beacon } };
}

// 建筑 1：大教堂级王国主城 / 市政厅 / 内城堡垒 / 皇家巨城 / 皇家皇宫
function buildCitadelPlot(stageKey, theme, M) {
  const isDread = theme === 'dread';
  const fortLv = Number(stageKey[1]) || 0;
  const hallLv = Number(stageKey[4]) || 0;
  const roofMat = M.roofPrimary;
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  // 核心石基、大教堂正门哥特拱廊与雕石拱心石浮雕
  addBox(staticG, 5.2, 0.52, 4.2, M.stone, 0, 0.26, 0);
  addBox(staticG, 4.3, 2.75, 3.5, M.stone, 0, 1.88, -0.2);
  addGeo(staticG, townArchGeo(2.26, 2.52, 0.70, 0.74, 'gothic'), M.marble, 0, 0.50, 1.66);
  addGeo(staticG, sculptedKeystoneReliefGeo(0.32, 0.38, 0.18), M.gold, 0, 2.48, 2.02);
  addBox(staticG, 1.28, 1.65, 0.14, M.timber, 0, 1.35, 1.50);
  addBox(staticG, 1.32, 0.12, 0.18, M.gold, 0, 1.55, 1.58);
  addBox(staticG, 1.32, 0.12, 0.18, M.gold, 0, 1.05, 1.58);
  // 城门两侧皇家提灯与哥特尖拱亮窗
  for (const sx of [-1.25, 1.25]) {
    addLanternBracket(staticG, M, sx, 1.72, 1.64, 0, M.gold, M.windowGlow);
    addGothicWindow(staticG, M, sx * 1.02, 2.38, 1.56, 0.44, 0.86, 0, M.windowGlow, M.marble, M.stone);
  }

  // 双前翼飞檐圆塔
  addCastleTower(staticG, M, -2.50, 0, 1.40, 0.78, 3.0 + fortLv * 0.45, 1.95 + fortLv * 0.22, roofMat, { gilded: fortLv >= 2 || hallLv >= 2, dread: isDread });
  addCastleTower(staticG, M,  2.50, 0, 1.40, 0.78, 3.0 + fortLv * 0.45, 1.95 + fortLv * 0.22, roofMat, { gilded: fortLv >= 2 || hallLv >= 2, dread: isDread });

  // 中央主塔楼（带哥特牛腿檐口、雕花玫瑰花窗与 8 辐窗棂！）
  const keepH = 3.25 + fortLv * 1.0 + (hallLv >= 2 ? 0.50 : 0);
  const keepW = 2.6 + fortLv * 0.26;
  addBox(staticG, keepW, keepH, keepW * 0.92, M.marble, 0, 2.2 + keepH * 0.5, -0.55);
  const roseY = 3.6 + fortLv * 0.42;
  const roseZ = -0.55 + keepW * 0.48;
  addGeo(staticG, sculptedOculusWindowGeo(0.56, 0.24), M.gold, 0, roseY, roseZ);
  addCyl(staticG, 0.46, 0.46, 0.08, 14, M.windowGlow, 0, roseY, roseZ - 0.02, Math.PI / 2, 0, 0);
  for (let i = 0; i < 4; i++) {
    addBox(staticG, 0.045, 0.92, 0.12, M.stone, 0, roseY, roseZ + 0.04, 0, 0, (i * Math.PI) / 4);
  }
  addGothicWindow(staticG, M, -0.78, 2.2 + keepH * 0.72, roseZ - 0.02, 0.36, 0.78, 0, M.windowGlow, M.stone, M.stone);
  addGothicWindow(staticG, M,  0.78, 2.2 + keepH * 0.72, roseZ - 0.02, 0.36, 0.78, 0, M.windowGlow, M.stone, M.stone);
  // 主堡顶部牛腿挑檐
  const keepTopY = 2.2 + keepH;
  addBox(staticG, keepW + 0.28, 0.22, keepW * 0.92 + 0.28, M.stone, 0, keepTopY - 0.06, -0.55);

  if (hallLv >= 2) {
    // Capitol：8 柱柱廊鼓座 + 鎏金肋拱大教堂穹顶 + 冲天金星尖塔
    addCyl(staticG, 1.48, 1.56, 1.05, 12, M.marble, 0, keepTopY + 0.52, -0.55);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addGeo(staticG, townColumnGeo(0.09, 0.11, 1.0), M.marble, Math.cos(a) * 1.46, keepTopY, -0.55 + Math.sin(a) * 1.46);
    }
    addCyl(staticG, 1.56, 1.56, 0.18, 12, M.gold, 0, keepTopY + 1.06, -0.55);
    addDome(staticG, 1.44, M.gold, 0, keepTopY + 1.08, -0.55, 1.18);
    addCyl(staticG, 0.24, 0.32, 0.62, 8, M.marble, 0, keepTopY + 2.78, -0.55);
    addGeo(staticG, flaredSpireRoofGeo(0.32, 1.48, 8), M.gold, 0, keepTopY + 3.06, -0.55);
    for (const sx of [-2.22, 2.22]) {
      addCyl(staticG, 0.62, 0.70, 1.8, 10, M.marble, sx, 2.9, -0.5);
      addDome(staticG, 0.66, M.gold, sx, 3.82, -0.5, 1.12);
    }
  } else {
    // 飞檐微凹皇家高塔尖顶（告别笔直圆锥！）
    addGeo(staticG, flaredSpireRoofGeo(keepW * 0.74, 2.85 + fortLv * 0.48, 8), roofMat, 0, keepTopY + 0.02, -0.55);
    addCyl(staticG, 0.04, 0.06, 0.96, 6, M.gold, 0, keepTopY + 2.92 + fortLv * 0.48, -0.55);
  }

  // City Hall (hallLv >= 1)：右侧白玉柱廊议政偏殿（紧贴城垣与东角塔之间，水平檐口+圆顶小亭，零穿模！）
  if (hallLv >= 1) {
    addBox(staticG, 2.04, 1.92, 1.96, M.marble, 3.46, 1.20, 0.20);
    for (const cx of [3.30, 3.82]) {
      addGeo(staticG, townColumnGeo(0.085, 0.105, 1.78), M.marble, cx, 0.28, 1.22);
    }
    addBox(staticG, 2.08, 0.16, 2.00, M.marble, 3.46, 2.22, 0.20);
    if (hallLv >= 2) {
      addBox(staticG, 2.10, 0.08, 2.02, M.gold, 3.46, 2.32, 0.20);
    }
    addCyl(staticG, 0.44, 0.48, 0.46, 8, M.marble, 3.44, 2.54, -0.26);
    addDome(staticG, 0.46, hallLv >= 2 ? M.gold : roofMat, 3.44, 2.76, -0.26, 0.98);
    addCyl(staticG, 0.025, 0.04, 0.34, 6, M.gold, 3.44, 3.30, -0.26);
    addGothicWindow(staticG, M, 3.56, 1.38, 1.20, 0.42, 0.76, 0, M.windowGlow, M.marble, M.stone);
  }

  // Citadel (fortLv >= 1)：外围带垛口防卫幕墙 + 侧翼角堡 + 前置门楼矮墙
  if (fortLv >= 1) {
    addBox(staticG, 1.85, 1.95, 0.62, M.stone, -3.50, 1.05, 0.85, 0, 0.22, 0);
    addBox(staticG, 1.85, 1.95, 0.62, M.stone,  3.50, 1.05, 0.85, 0, -0.22, 0);
    for (let i = 0; i < 4; i++) {
      addBox(staticG, 0.34, 0.34, 0.34, M.stone, -2.92 - i * 0.42, 2.15, 0.96 - i * 0.08);
      addBox(staticG, 0.34, 0.34, 0.34, M.stone,  2.92 + i * 0.42, 2.15, 0.96 - i * 0.08);
    }
    addCastleTower(staticG, M, -4.40, 0, 0.55, 0.66, 2.45, 1.58, roofMat, { gilded: fortLv >= 2, dread: isDread });
    addCastleTower(staticG, M,  4.40, 0, 0.55, 0.66, 2.45, 1.58, roofMat, { gilded: fortLv >= 2, dread: isDread });
  }

  // Castle Keep (fortLv >= 2)：后方双高耸皇家护卫箭塔 + 飞扶壁 + 门楼双垂挂锦旗
  if (fortLv >= 2) {
    addCastleTower(staticG, M, -2.72, 0, -2.20, 0.84, 4.65, 2.45, roofMat, { gilded: true, dread: isDread });
    addCastleTower(staticG, M,  2.72, 0, -2.20, 0.84, 4.65, 2.45, roofMat, { gilded: true, dread: isDread });
    for (const sx of [-1, 1]) {
      addBox(staticG, 0.36, 2.4, 0.88, M.marble, sx * 1.85, 3.1, -1.25, 0, 0, sx * 0.35);
      addBox(staticG, 0.42, 0.16, 2.6, M.gold, sx * 1.60, keepTopY + 0.05, -0.55);
      addBox(staticG, 1.65, 0.95, 0.38, M.stone, sx * 2.45, 0.52, 2.95, 0, -sx * 0.25, 0);
    }
  }

  _consolidateTownStatic(staticG, M);
  applyUniformShadows(staticG, new Set([M.masonryVC, M.roofVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_citadel_w15_${stageKey}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 2：皇家兵营 / 精锐禁卫军兵营（哥特窗 + 雕花封檐板 + 飞檐箭塔 + 铁艺灯笼）
function buildBarracksPlot(elite, theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  const wallMat = elite ? M.marble : M.stone;
  addBox(staticG, 4.2, 0.40, 3.25, wallMat, 0, 0.20, 0);
  addBox(staticG, 3.7, 2.10, 2.75, wallMat, 0, 1.44, -0.1);
  addGeo(staticG, townArchGeo(1.72, 1.92, 0.54, 0.56, 'gothic'), wallMat, 0, 0.40, 1.44);
  addGeo(staticG, sculptedKeystoneReliefGeo(0.24, 0.28, 0.14), M.gold, 0, 2.02, 1.72);
  addBox(staticG, 1.02, 1.36, 0.12, M.timber, 0, 1.10, 1.32);
  for (const sx of [-1.20, 1.20]) {
    addGeo(staticG, townColumnGeo(0.11, 0.14, 1.92), wallMat, sx, 0.40, 1.52);
    addGothicWindow(staticG, M, sx * 1.06, 1.54, 1.30, 0.40, 0.72, 0, M.windowGlow, wallMat, M.timber);
  }
  addGeo(staticG, curvedRoofGableGeo(4.2, 1.35, 3.15), M.roofPrimary, 0, 2.50, -0.1);
  addGeo(staticG, sculptedBargeboardGeo(4.2, 1.35, 0.08), elite ? M.gold : M.timber, 0, 2.50, 1.49);
  addCyl(staticG, 0.42, 0.34, 0.12, 6, M.gold, 0, 2.66, 1.56, Math.PI / 2, 0, 0);
  addLanternBracket(staticG, M, 0.92, 1.82, 1.46, 0, M.gold, M.windowGlow);

  // 院前武器架
  addBox(staticG, 1.10, 0.08, 0.24, M.timber, -1.72, 0.92, 1.60, 0, 0.2, 0);
  addBox(staticG, 0.10, 1.02, 0.10, M.timber, -2.18, 0.60, 1.60);
  addBox(staticG, 0.10, 1.02, 0.10, M.timber, -1.26, 0.60, 1.60);
  for (let s = 0; s < 4; s++) {
    addCyl(staticG, 0.025, 0.025, 1.62, 5, M.gold, -2.02 + s * 0.20, 1.02, 1.60, 0.12, 0, 0);
  }

  if (elite) {
    addBox(staticG, 4.05, 0.14, 0.16, M.gold, 0, 2.54, 1.48);
    addBox(staticG, 0.18, 0.18, 3.18, M.gold, 0, 3.86, -0.1);
    addGeo(staticG, flaredSpireRoofGeo(0.38, 1.45, 8), M.gold, 0, 3.88, -0.1);
    addCastleTower(staticG, M, 2.08, 0, -0.72, 0.66, 2.75, 1.72, M.roofPrimary, { gilded: true, dread: isDread });
    for (const sx of [-1.72, 1.72]) {
      addBox(staticG, 0.44, 0.66, 0.44, wallMat, sx, 0.70, 1.82);
      addCyl(staticG, 0.16, 0.22, 0.92, 8, M.gold, sx, 1.50, 1.82);
      addCone(staticG, 0.14, 0.34, 6, M.gold, sx, 2.12, 1.82);
    }
  } else {
    addBox(staticG, 1.12, 2.60, 1.12, wallMat, 1.98, 1.50, -0.62);
    addGeo(staticG, flaredSpireRoofGeo(0.84, 1.28, 6), M.roofPrimary, 1.98, 2.80, -0.62);
  }

  _consolidateTownStatic(staticG, M);
  applyUniformShadows(staticG, new Set([M.masonryVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_barracks_w4_${elite ? 'elite' : 'base'}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 3：英雄酒馆（都铎半木构架 + 雕花封檐板 + 铁艺灯笼 + 格子暖窗 + 柴薪垛与啤酒桶）
function buildTavernPlot(theme, M) {
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addBox(staticG, 3.4, 0.32, 2.7, M.stone, 0, 0.16, 0);
  addBox(staticG, 3.15, 1.18, 2.45, M.stone, 0, 0.92, 0);
  addBox(staticG, 3.4, 1.16, 2.68, M.plaster, 0, 2.08, 0);
  for (const bx of [-1.66, -0.55, 0.55, 1.66]) {
    addBox(staticG, 0.14, 1.18, 2.76, M.timber, bx, 2.08, 0);
  }
  addBox(staticG, 3.48, 0.15, 2.78, M.timber, 0, 1.52, 0);
  addBox(staticG, 3.48, 0.15, 2.78, M.timber, 0, 2.64, 0);
  addGeo(staticG, curvedRoofGableGeo(3.85, 1.48, 3.05), M.roofAccent, 0, 2.66, 0);
  addGeo(staticG, sculptedBargeboardGeo(3.85, 1.48, 0.08), M.timber, 0, 2.66, 1.53);
  addGeo(staticG, curvedRoofGableGeo(1.40, 0.62, 1.48), M.roofAccent, -0.52, 3.02, 0.80, 1, 1, 1, Math.PI / 2);
  addGeo(staticG, sculptedBargeboardGeo(1.40, 0.62, 0.06), M.timber, -0.52, 3.02, 1.55);
  addBox(staticG, 0.12, 0.12, 3.08, M.gold, 0, 4.16, 0);

  addBox(staticG, 0.60, 2.38, 0.60, M.stone, 1.10, 3.35, -0.54);
  addBox(staticG, 0.74, 0.18, 0.74, M.stone, 1.10, 4.58, -0.54);
  addBox(staticG, 0.82, 1.14, 0.16, M.timber, -0.44, 0.88, 1.24);
  addLanternBracket(staticG, M, 0.18, 1.38, 1.28, 0, M.timber, M.windowGlow);
  addBox(staticG, 0.68, 0.08, 0.08, M.timber, 1.68, 1.82, 1.20, 0, 0.45, 0);
  addBox(staticG, 0.46, 0.40, 0.08, M.gold, 1.94, 1.54, 1.08, 0, 0.45, 0);
  for (const [wx, wy] of [[0.76, 0.98], [-1.10, 2.08], [0.0, 2.08], [1.10, 2.08]]) {
    addBox(staticG, 0.54, 0.54, 0.14, M.windowGlow, wx, wy, 1.34);
    addBox(staticG, 0.064, 0.58, 0.19, M.timber, wx, wy, 1.37);
    addBox(staticG, 0.58, 0.064, 0.19, M.timber, wx, wy, 1.37);
  }
  for (const [bx, bz] of [[-1.50, 1.50], [-1.16, 1.60], [1.32, 1.52]]) {
    addCyl(staticG, 0.21, 0.21, 0.54, 8, M.timber, bx, 0.50, bz);
  }
  addGeo(staticG, sculptedFirewoodStackGeo(0.70, 0.34, 0.36, 7), M.timber, 1.72, 0.32, 0.45, 1, 1, 1, 0.2);

  _consolidateTownStatic(staticG, M, { foldGoldToDetail: true });
  applyUniformShadows(staticG, new Set([M.roofVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_tavern_w15_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 4：魔法高塔（哥特奥术尖窗 + 飞檐曲面紫晶尖顶 + 悬浮晶核 + 合批双环星盘！）
function buildMageGuildPlot(level, theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  const towerH = level >= 3 ? 5.5 : (level === 2 ? 4.3 : 3.1);
  const baseR = level >= 3 ? 1.48 : 1.28;

  addCyl(staticG, baseR * 1.24, baseR * 1.36, 0.50, 8, M.marble, 0, 0.25, 0, 0, Math.PI / 8, 0);
  addCyl(staticG, baseR * 0.86, baseR * 1.06, towerH, 10, M.marble, 0, 0.50 + towerH * 0.5, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    addBox(staticG, 0.34, towerH * 0.66, 0.50, M.marble, Math.cos(a) * baseR * 0.98, 0.50 + towerH * 0.33, Math.sin(a) * baseR * 0.98, 0, -a, 0);
  }
  addGeo(staticG, townArchGeo(1.16, 1.48, 0.40, 0.38, 'gothic'), M.marble, 0, 0.46, baseR * 0.96);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addGothicWindow(staticG, M, Math.sin(a) * baseR * 0.90, 0.50 + towerH * 0.62, Math.cos(a) * baseR * 0.90, 0.30, towerH * 0.28, a, M.arcaneGlow, M.marble, M.marble);
  }

  const topY = 0.50 + towerH;
  addCyl(staticG, baseR * 1.18, baseR * 0.92, 0.46, 10, M.marble, 0, topY + 0.18, 0);
  addCyl(staticG, baseR * 1.22, baseR * 1.22, 0.12, 10, M.cobble, 0, topY + 0.40, 0);

  if (level >= 3) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addGeo(staticG, townColumnGeo(0.08, 0.10, 1.32), M.marble, Math.cos(a) * baseR * 0.96, topY + 0.40, Math.sin(a) * baseR * 0.96);
    }
    addGeo(staticG, flaredSpireRoofGeo(baseR * 1.28, 2.55, 8), M.roofArcane, 0, topY + 1.65, 0);
    for (const sx of [-1.66, 1.66]) {
      addCyl(staticG, 0.40, 0.50, 2.70, 8, M.marble, sx, 1.82, 0.24);
      addGeo(staticG, flaredSpireRoofGeo(0.56, 1.35, 8), M.roofArcane, sx, 3.16, 0.24);
    }
  } else {
    addGeo(staticG, flaredSpireRoofGeo(baseR * 1.26, 2.15 + (level - 1) * 0.45, 8), M.roofArcane, 0, topY + 0.40, 0);
  }

  _consolidateTownStatic(staticG, M);
  applyUniformShadows(staticG, new Set([M.masonryVC, M.roofVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_mage_w4b_lv${level}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);

  const orbY = level >= 3 ? (topY + 4.48) : (topY + 2.86 + (level - 1) * 0.45);
  const orb = new THREE.Mesh(
    sharedGeo('town_arcane_orb', () => new THREE.OctahedronGeometry(0.42, 1)),
    M.arcaneGlow
  );
  orb.position.set(0, orbY, 0);
  orb.scale.setScalar(level >= 3 ? 1.22 : (level === 2 ? 0.96 : 0.72));
  orb.userData.animated = true;
  group.add(orb);

  // 合批星盘双环为 1 个旋转 Mesh（省去 1 次 Draw Call！）
  const rings = [];
  if (level >= 2) {
    const astroGeo = sharedGeo(level >= 3 ? 'town_arcane_astro_lv3_w4' : 'town_arcane_astro_lv2_w4', () => {
      const tmp = new THREE.Group();
      const dm = new THREE.MeshBasicMaterial();
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.055, 6, 22), dm);
      r1.rotation.x = 1.12;
      tmp.add(r1);
      if (level >= 3) {
        const r2 = new THREE.Mesh(new THREE.TorusGeometry(1.56, 0.048, 6, 24), dm);
        r2.rotation.set(0.55, 0.45, 0.95);
        tmp.add(r2);
      }
      bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 1 });
      const g = tmp.children[0].geometry;
      dm.dispose();
      return g;
    });
    const astro = new THREE.Mesh(astroGeo, M.gold);
    astro.position.set(0, orbY, 0);
    astro.userData.animated = true;
    group.add(astro);
    rings.push(astro);
  }

  return { group, animHooks: { orb, orbBaseY: orbY, rings, isDread } };
}

// 建筑 5：王国商行（飞檐条纹彩帐 + 货摊木箱 + 鎏金贸易天平柱 + 集市暖灯）
function buildMarketplacePlot(theme, M) {
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addCyl(staticG, 2.55, 2.75, 0.22, 12, M.marble, 0, 0.11, 0);

  const pavilions = [
    { x: -1.06, z: -0.58, w: 1.82, d: 1.62, h: 1.48, roof: M.clothPrimary, trim: M.clothCream, ry:  0.14 },
    { x:  1.10, z: -0.40, w: 1.74, d: 1.54, h: 1.42, roof: M.clothAccent,  trim: M.clothCream, ry: -0.18 },
    { x: -0.06, z:  1.02, w: 1.56, d: 1.18, h: 1.22, roof: M.clothPrimary, trim: M.clothAccent, ry: 0.04 },
  ];
  for (const pv of pavilions) {
    const g = new THREE.Group();
    g.position.set(pv.x, 0.22, pv.z);
    g.rotation.y = pv.ry;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addCyl(g, 0.06, 0.07, pv.h, 6, M.timber, sx * (pv.w * 0.44), pv.h * 0.5, sz * (pv.d * 0.42));
    }
    addGeo(g, flaredSpireRoofGeo(Math.max(pv.w, pv.d) * 0.72, 1.08, 4), pv.roof, 0, pv.h, 0, 1, 1, 1, Math.PI / 4);
    addBox(g, pv.w * 1.02, 0.16, pv.d * 1.02, pv.trim, 0, pv.h, 0);
    addCone(g, 0.10, 0.28, 6, M.gold, 0, pv.h + 1.16, 0);
    addBox(g, pv.w * 0.80, 0.54, 0.46, M.timber, 0, 0.27, pv.d * 0.20);
    addBox(g, 0.34, 0.30, 0.30, M.gold, -0.30, 0.70, pv.d * 0.18, 0, 0.2, 0);
    addCyl(g, 0.13, 0.13, 0.40, 7, pv.trim, 0.30, 0.68, pv.d * 0.18, 0, 0, Math.PI / 2);
    staticG.add(g);
  }

  addCyl(staticG, 0.32, 0.42, 0.34, 8, M.marble, 0.04, 0.38, -0.16);
  addGeo(staticG, townColumnGeo(0.10, 0.13, 1.72), M.marble, 0.04, 0.54, -0.16);
  addBox(staticG, 1.14, 0.09, 0.09, M.gold, 0.04, 2.34, -0.16, 0, 0, 0.06);
  addCyl(staticG, 0.22, 0.10, 0.12, 8, M.gold, -0.46, 1.98, -0.16);
  addCyl(staticG, 0.22, 0.10, 0.12, 8, M.gold,  0.54, 2.08, -0.16);
  addLanternBracket(staticG, M, -1.78, 1.56, 0.35, 0.4, M.timber, M.gold);

  _consolidateTownStatic(staticG, M);
  applyUniformShadows(staticG, new Set([M.detailVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_marketplace_w4b_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 6：皇家铁匠铺（雕花封檐板 + 炽红熔炉 + 铁砧 + 柴堆 + 实时实体展示已购战争器械：重型弩车 / 战地急救帐篷 / 军需弹药车！）
function buildBlacksmithPlot(wmKey, theme, M) {
  const hasBal = wmKey[0] === '1';
  const hasTent = wmKey[1] === '1';
  const hasCart = wmKey[2] === '1';
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addBox(staticG, 3.9, 0.30, 3.05, M.stone, 0, 0.15, 0);
  addBox(staticG, 2.55, 1.82, 2.15, M.stone, -0.56, 1.20, -0.24);
  addGeo(staticG, curvedRoofGableGeo(3.15, 1.24, 2.65), M.roofAccent, -0.56, 2.12, -0.24);
  addGeo(staticG, sculptedBargeboardGeo(3.15, 1.24, 0.08), M.timber, -0.56, 2.12, 1.09);
  addBox(staticG, 0.84, 3.45, 0.84, M.stone, -1.30, 2.00, -0.62);
  addBox(staticG, 0.98, 0.18, 0.98, M.iron, -1.30, 3.78, -0.62);
  addGeo(staticG, townArchGeo(1.14, 1.14, 0.42, 0.40, 'round'), M.stone, -0.56, 0.30, 0.88);
  addLanternBracket(staticG, M, 0.45, 1.56, 0.88, 0, M.iron, M.hay);
  addBox(staticG, 0.54, 0.34, 0.36, M.timber, -0.54, 0.48, 1.42);
  addBox(staticG, 0.62, 0.24, 0.24, M.iron, -0.54, 0.74, 1.42, 0, 0.15, 0);
  addBox(staticG, 0.70, 0.32, 0.42, M.timber, -1.42, 0.46, 1.22, 0, -0.2, 0);
  addGeo(staticG, sculptedFirewoodStackGeo(0.68, 0.32, 0.36, 19), M.timber, -1.96, 0.30, 0.32, 1, 1, 1, 0.3);

  // 1) 重型攻城弩车（已购时展示精装重型弩车 + 鎏金巨弩箭；未购时陈列锻造中的基础木架原型！独立陈列于右坪避免与弹药车重叠）
  const bal = new THREE.Group();
  bal.position.set(1.68, 0.30, 0.02);
  bal.rotation.y = -0.62;
  bal.scale.setScalar(0.92);
  addBox(bal, 0.46, 0.18, 1.64, M.timber, 0, 0.42, 0);
  addBox(bal, hasBal ? 1.58 : 1.18, 0.14, 0.18, M.timber, 0, 0.68, 0.54);
  addBox(bal, 0.18, 0.44, 0.20, M.iron, hasBal ? -0.68 : -0.52, 0.66, 0.54);
  addBox(bal, 0.18, 0.44, 0.20, M.iron, hasBal ?  0.68 :  0.52, 0.66, 0.54);
  if (hasBal) {
    addCyl(bal, 0.045, 0.045, 1.68, 6, M.iron, 0, 0.68, 0.14, Math.PI / 2, 0, 0);
    addCone(bal, 0.12, 0.34, 5, M.clothAccent, 0, 0.68, 1.08);
    addBox(bal, 0.52, 0.22, 0.34, M.iron, 0, 0.56, -0.56);
  }
  for (const wx of [-0.50, 0.50]) {
    addCyl(bal, 0.36, 0.36, 0.12, 10, M.timber, wx, 0.36, 0.20, 0, 0, Math.PI / 2);
    addCyl(bal, 0.14, 0.14, 0.16, 8, M.iron, wx, 0.36, 0.20, 0, 0, Math.PI / 2);
  }
  staticG.add(bal);

  // 2) 已购【战地急救帐篷】陈列于前左坪（象牙白帐篷 + 绯红十字医疗徽 + 急救木箱）
  if (hasTent) {
    const tent = new THREE.Group();
    tent.position.set(-1.68, 0.30, 1.72);
    tent.rotation.y = 0.28;
    for (const sx of [-0.52, 0.52]) for (const sz of [-0.46, 0.46]) {
      addCyl(tent, 0.04, 0.05, 0.96, 6, M.timber, sx, 0.48, sz);
    }
    addCone(tent, 0.88, 0.72, 4, M.clothCream, 0, 1.30, 0);
    addBox(tent, 1.08, 0.14, 0.96, M.clothAccent, 0, 0.96, 0);
    addBox(tent, 0.34, 0.10, 0.06, M.clothAccent, 0, 1.24, 0.42);
    addBox(tent, 0.10, 0.34, 0.06, M.clothAccent, 0, 1.24, 0.42);
    addBox(tent, 0.48, 0.28, 0.34, M.timber, 0, 0.18, 0.06);
    staticG.add(tent);
  }

  // 3) 已购【军需弹药车】陈列于前中右坪（双轮铁箍木车 + 满载箭矢筒与锻铁矛箭簇！）
  if (hasCart) {
    const cart = new THREE.Group();
    cart.position.set(0.46, 0.30, 1.94);
    cart.rotation.y = -0.20;
    cart.scale.setScalar(0.92);
    addBox(cart, 0.78, 0.38, 1.08, M.timber, 0, 0.46, 0);
    addBox(cart, 0.84, 0.08, 1.12, M.iron, 0, 0.58, 0);
    for (const wx of [-0.46, 0.46]) {
      addCyl(cart, 0.30, 0.30, 0.10, 10, M.timber, wx, 0.30, 0.0, 0, 0, Math.PI / 2);
      addCyl(cart, 0.11, 0.11, 0.14, 8, M.iron, wx, 0.30, 0.0, 0, 0, Math.PI / 2);
    }
    for (const [qx, qz] of [[-0.20, -0.22], [0.20, -0.20], [-0.18, 0.22], [0.18, 0.22]]) {
      addCyl(cart, 0.13, 0.11, 0.52, 7, M.clothAccent, qx, 0.78, qz);
      addCone(cart, 0.12, 0.22, 6, M.iron, qx, 1.10, qz);
    }
    staticG.add(cart);
  }

  _consolidateTownStatic(staticG, M);
  applyUniformShadows(staticG, new Set([M.masonryVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_blacksmith_w4b_${wmKey}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);

  const furnaceCore = new THREE.Mesh(
    sharedGeo('town_furnace_core', () => new THREE.SphereGeometry(0.38, 8, 6)),
    M.emberGlow
  );
  furnaceCore.position.set(-0.56, 0.66, 0.86);
  furnaceCore.scale.set(1.15, 0.78, 0.55);
  furnaceCore.userData.animated = true;
  group.add(furnaceCore);

  return { group, animHooks: { furnaceCore } };
}

// =========================================================================
// 3B. 外城防卫幕墙与桥头双塔箭楼演进系统（随 Citadel / Castle Keep 改变整座山谷天际线！）
// =========================================================================
function buildOuterFortificationGroup(fortLv, theme, M) {
  const group = new THREE.Group();
  if (fortLv <= 0) return group;
  const isDread = theme === 'dread';
  const staticG = new THREE.Group();

  // Lv.1 (Citadel) 与 Lv.2 (Castle Keep) 均建有夹护大阶梯的齿垛石筑外庭护墙
  for (const side of [-1, 1]) {
    addBox(staticG, 3.15, 1.28, 0.56, M.stone, side * 3.85, 0.86, 2.75, 0, -side * 0.14, 0);
    for (let m = 0; m < 4; m++) {
      addBox(staticG, 0.42, 0.36, 0.58, M.stone, side * (2.68 + m * 0.78), 1.66, 2.75 + m * 0.09);
    }
    addBox(staticG, 0.96, 2.05, 0.96, M.stone, side * 5.42, 1.25, 3.05);
    addCone(staticG, 0.64, 0.78, 4, fortLv >= 2 ? M.roofPrimary : M.stone, side * 5.42, 2.66, 3.05);
  }

  // 桥头石拱门楼（跨坐于三孔石拱高架桥北端 Z=6.35，雄伟护卫河谷咽喉！）
  const gz = 6.35;
  // 门楼正中英雄无敌徽章盾徽（王城：鎏金太阳雄狮王冠蓝盾 + 双斜挑皇室燕尾旗；魔城：黑曜猩红双角魔颅盾 + 荆棘战旗！0 额外 Mesh！）
  const addGatehouseHeraldicCrest = (cy, cz) => {
    const cr = new THREE.Group();
    cr.position.set(0, cy, cz);
    if (!isDread) {
      // 鎏金镶边蓝底平薄哥特盾徽（0 额外材质桶，严格复用 roofPrimary + gold！）
      addBox(cr, 0.90, 0.72, 0.12, M.gold, 0, 0.14, 0);
      addBox(cr, 0.635, 0.635, 0.12, M.gold, 0, -0.22, 0, 0, 0, Math.PI / 4);
      addBox(cr, 0.74, 0.60, 0.14, M.roofPrimary, 0, 0.14, 0.03);
      addBox(cr, 0.52, 0.52, 0.14, M.roofPrimary, 0, -0.18, 0.03, 0, 0, Math.PI / 4);
      // 盾心浮雕太阳雄狮金徽 + 四向日芒 + 三尖皇冠顶徽
      addCyl(cr, 0.21, 0.21, 0.09, 8, M.gold, 0, 0.02, 0.11, Math.PI / 2, 0, 0);
      addBox(cr, 0.54, 0.08, 0.07, M.gold, 0, 0.02, 0.11, 0, 0, Math.PI / 4);
      addBox(cr, 0.54, 0.08, 0.07, M.gold, 0, 0.02, 0.11, 0, 0, -Math.PI / 4);
      addBox(cr, 0.56, 0.14, 0.11, M.gold, 0, 0.58, 0.02);
      for (const kx of [-0.19, 0, 0.19]) {
        addCone(cr, 0.075, 0.22, 4, M.gold, kx, 0.74, 0.02);
      }
      // 盾徽两侧斜挑皇室小战旗
      for (const sx of [-1, 1]) {
        addCyl(cr, 0.026, 0.032, 1.18, 5, M.gold, sx * 0.78, 0.18, -0.02, 0, 0, -sx * 0.52);
        addBox(cr, 0.46, 0.26, 0.04, M.roofPrimary, sx * 1.12, 0.42, -0.02, 0, 0, -sx * 0.52);
      }
    } else {
      // 魔城：黑铁镶边猩红平薄哥特盾徽 + 苍白魔颅 + 双弯金角 + 炽红双眸 + 双尖棘战旗
      addBox(cr, 0.90, 0.72, 0.12, M.stone, 0, 0.14, 0);
      addBox(cr, 0.635, 0.635, 0.12, M.stone, 0, -0.22, 0, 0, 0, Math.PI / 4);
      addBox(cr, 0.74, 0.60, 0.14, M.roofPrimary, 0, 0.14, 0.03);
      addBox(cr, 0.52, 0.52, 0.14, M.roofPrimary, 0, -0.18, 0.03, 0, 0, Math.PI / 4);
      // 盾心浮雕魔颅 + 双金角 + 炽红双眸
      addBox(cr, 0.36, 0.34, 0.12, M.marble, 0, 0.08, 0.11);
      addBox(cr, 0.22, 0.16, 0.10, M.marble, 0, -0.16, 0.10);
      for (const sx of [-1, 1]) {
        addCone(cr, 0.085, 0.44, 5, M.gold, sx * 0.28, 0.38, 0.11, 0, 0, -sx * 0.58);
        addBox(cr, 0.085, 0.075, 0.06, M.emberGlow, sx * 0.095, 0.10, 0.17);
        addCyl(cr, 0.026, 0.032, 1.18, 5, M.stone, sx * 0.78, 0.18, -0.02, 0, 0, -sx * 0.52);
        addBox(cr, 0.46, 0.26, 0.04, M.roofPrimary, sx * 1.12, 0.42, -0.02, 0, 0, -sx * 0.52);
      }
    }
    staticG.add(cr);
  };

  if (fortLv === 1) {
    addGeo(staticG, townArchGeo(4.35, 3.15, 1.05, 1.48, 'gothic'), M.stone, 0, 0.32, gz);
    addBox(staticG, 4.55, 0.42, 1.22, M.stone, 0, 3.55, gz);
    for (let i = -3; i <= 3; i++) {
      addBox(staticG, 0.38, 0.36, 0.32, M.stone, i * 0.64, 3.92, gz + 0.44);
    }
    addGatehouseHeraldicCrest(3.26, gz + 0.62);
    for (const side of [-1, 1]) {
      addCyl(staticG, 0.22, 0.16, 0.30, 8, M.gold, side * 1.98, 4.18, gz + 0.36);
      addCone(staticG, 0.15, 0.32, 6, M.emberGlow, side * 1.98, 4.46, gz + 0.36);
    }
    _consolidateTownStatic(staticG, M);
    applyUniformShadows(staticG, new Set([M.masonryVC]));
  } else {
    addGeo(staticG, townArchGeo(4.25, 3.55, 1.25, 1.46, 'gothic'), M.stone, 0, 0.32, gz);
    addBox(staticG, 4.35, 0.92, 1.32, M.stone, 0, 3.92, gz);
    for (let i = -3; i <= 3; i++) {
      addBox(staticG, 0.36, 0.38, 0.32, M.stone, i * 0.62, 4.56, gz + 0.50);
    }
    addGatehouseHeraldicCrest(3.66, gz + 0.68);
    addBox(staticG, 2.75, 0.10, 0.12, M.gold, 0, 2.52, gz + 0.10);
    for (let k = -2; k <= 2; k++) {
      addBox(staticG, 0.09, 1.15, 0.10, M.stone, k * 0.52, 2.65, gz + 0.08);
    }
    for (const side of [-1, 1]) {
      const tx = side * 2.42;
      addCyl(staticG, 0.86, 0.98, 4.45, 8, M.stone, tx, 2.52, gz);
      addCyl(staticG, 1.02, 0.88, 0.36, 8, M.stone, tx, 4.86, gz);
      addCyl(staticG, 1.04, 1.04, 0.10, 8, M.gold, tx, 5.02, gz);
      for (let m = 0; m < 4; m++) {
        const a = (m / 4) * Math.PI * 2 + Math.PI / 4;
        addBox(staticG, 0.34, 0.32, 0.22, M.stone, tx + Math.cos(a) * 0.92, 5.18, gz + Math.sin(a) * 0.92, 0, -a, 0);
      }
      addGeo(staticG, flaredSpireRoofGeo(1.06, 2.05, 8), M.roofPrimary, tx, 5.04, gz);
      addCyl(staticG, 0.035, 0.055, 0.72, 6, M.gold, tx, 7.36, gz);
      addCyl(staticG, 0.64, 0.74, 0.08, 8, M.gold, tx, 5.55, gz);
      addCyl(staticG, 0.26, 0.16, 0.32, 8, M.gold, side * 1.48, 4.66, gz + 0.66);
      addCone(staticG, 0.18, 0.38, 6, M.emberGlow, side * 1.48, 4.98, gz + 0.66);
      if (isDread) {
        addCone(staticG, 0.12, 0.68, 5, M.stone, tx + side * 0.82, 5.32, gz + 0.45);
      }
    }
    _consolidateTownStatic(staticG, M);
    applyUniformShadows(staticG, new Set([M.masonryVC, M.roofVC]));
  }

  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_outer_fort_w12_lv${fortLv}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return group;
}

// 建筑 7：皇家马厩（雕花封檐板 + 牧场围栏 + 干草垛 + 风格化皇家战马！）
function buildStablesPlot(theme, M) {
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  // 加厚马厩山坡石基与围栏深桩（无缝咬合瀑布河谷斜坡，连最陡崖侧边角亦 100% 实心落地！）
  addBox(staticG, 3.72, 1.15, 2.52, M.stone, 0, -0.31, -0.52);
  addBox(staticG, 3.95, 1.18, 2.10, M.stone, 0, -0.47, 0.92);
  addBox(staticG, 3.38, 1.58, 2.08, M.timber, 0, 1.04, -0.52);
  addGeo(staticG, curvedRoofGableGeo(3.95, 1.28, 2.45), M.roofAccent, 0, 1.84, -0.52);
  addGeo(staticG, sculptedBargeboardGeo(3.95, 1.28, 0.08), M.timber, 0, 1.84, 0.71);
  addLanternBracket(staticG, M, 1.42, 1.48, 0.56, 0, M.timber, M.hay);
  for (const sx of [-1.00, 0, 1.00]) {
    addBox(staticG, 0.68, 1.08, 0.16, M.stone, sx, 0.78, 0.52);
    addBox(staticG, 0.60, 0.46, 0.18, M.timber, sx, 0.50, 0.56);
  }
  addCyl(staticG, 0.40, 0.46, 0.62, 8, M.hay, -1.68, 0.46, 0.74);
  addCyl(staticG, 0.34, 0.40, 0.52, 8, M.hay, -1.26, 0.40, 1.12, Math.PI / 2, 0.4, 0);

  const posts = [[-1.92, 1.66], [-0.90, 1.86], [0.24, 1.86], [1.40, 1.72], [1.96, 0.88]];
  for (let i = 0; i < posts.length; i++) {
    const [px, pz] = posts[i];
    addBox(staticG, 0.12, 1.04, 0.12, M.timber, px, 0.29, pz);
    if (i > 0) {
      const [ax, az] = posts[i - 1];
      const len = Math.hypot(px - ax, pz - az);
      const ang = Math.atan2(px - ax, pz - az);
      addBox(staticG, 0.08, 0.08, len, M.timber, (px + ax) * 0.5, 0.66, (pz + az) * 0.5, 0, ang, 0);
      addBox(staticG, 0.08, 0.08, len, M.timber, (px + ax) * 0.5, 0.36, (pz + az) * 0.5, 0, ang, 0);
    }
  }

  const horse = new THREE.Group();
  horse.position.set(0.64, 0.14, 1.14);
  horse.rotation.y = 0.78;
  addBox(horse, 0.42, 0.44, 0.96, M.horse, 0, 0.74, 0);
  addBox(horse, 0.24, 0.52, 0.32, M.horse, 0, 1.06, 0.42, -0.35, 0, 0);
  addBox(horse, 0.20, 0.22, 0.42, M.horse, 0, 1.24, 0.62, 0.25, 0, 0);
  addBox(horse, 0.46, 0.30, 0.52, M.clothPrimary, 0, 0.80, -0.02);
  for (const lx of [-0.14, 0.14]) for (const lz of [-0.34, 0.34]) {
    addCyl(horse, 0.055, 0.045, 0.62, 6, M.horse, lx, 0.32, lz);
  }
  staticG.add(horse);

  _consolidateTownStatic(staticG, M, { foldStoneToDetail: true });
  applyUniformShadows(staticG, new Set([M.roofVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_stables_w10_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 8：圣杯神殿（白玉八柱圆殿 + 鎏金穹顶 + 圣杯金爵 + 冲天圣光柱 + 天界金环！）
function buildGrailShrinePlot(theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addCyl(staticG, 2.66, 2.88, 0.26, 14, M.marble, 0, 0.13, 0);
  addCyl(staticG, 2.34, 2.50, 0.24, 14, M.marble, 0, 0.38, 0);
  addCyl(staticG, 2.04, 2.16, 0.20, 14, M.marble, 0, 0.60, 0);

  const colR = 1.74;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addGeo(staticG, townColumnGeo(0.13, 0.16, 2.50), M.marble, Math.cos(a) * colR, 0.68, Math.sin(a) * colR);
  }
  addCyl(staticG, 2.00, 1.94, 0.34, 14, M.marble, 0, 3.34, 0);
  addCyl(staticG, 2.04, 2.04, 0.14, 14, M.gold, 0, 3.54, 0);
  addDome(staticG, 1.84, M.gold, 0, 3.56, 0, 1.04);
  addGeo(staticG, flaredSpireRoofGeo(0.32, 1.25, 8), M.gold, 0, 5.42, 0);

  addCyl(staticG, 0.54, 0.70, 0.70, 10, M.marble, 0, 1.02, 0);
  addCyl(staticG, 0.14, 0.22, 0.50, 8, M.gold, 0, 1.60, 0);
  addCyl(staticG, 0.38, 0.14, 0.40, 10, M.gold, 0, 2.00, 0);

  _consolidateTownStatic(staticG, M);
  applyUniformShadows(staticG, new Set([M.masonryVC]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_grail_w4_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);

  const beamMat = getSharedMaterial(
    isDread ? 'town_grail_beam_dread' : 'town_grail_beam_royal',
    () => makeGrailBeamMaterial(isDread ? 0xff9248 : 0xffe680, 0.62)
  );
  const beam = new THREE.Mesh(
    sharedGeo('town_grail_beam_cyl', () => new THREE.CylinderGeometry(1.45, 0.88, 24.0, 14, 1, true)),
    beamMat
  );
  beam.position.set(0, 13.0, 0);
  beam.userData.animated = true;
  group.add(beam);

  const halo = new THREE.Mesh(
    sharedGeo('town_grail_halo_torus', () => new THREE.TorusGeometry(2.34, 0.08, 6, 26)),
    M.gold
  );
  halo.position.set(0, 5.10, 0);
  halo.rotation.x = Math.PI * 0.42;
  halo.userData.animated = true;
  group.add(halo);

  return { group, animHooks: { beam, beamMat, halo } };
}

// =========================================================================
// 4. 鲜活世界环境层：高空舒展流云 / 1-Mesh GPU 振翅狮鹫 / 战旗 / 风向标 / 水车 / 1-Mesh 卫兵 / 暖光池 / 水面涟漪 / 圣杯星尘
// =========================================================================
function buildAmbientLife(theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  group.name = 'town_ambient_life';

  // A) 舒展轻盈的高空卷云/积云带（精简 35% 远景面数而同样饱满柔软！）
  const cloudPuffGeo = sharedGeo('town_cloud_puff_w4', () => new THREE.SphereGeometry(1.0, 7, 5));
  const cloudDefs = [
    { cx: -32, y: 21.5, z: -42, spd: 0.36, sc: 1.55 },
    { cx: -10, y: 24.2, z: -50, spd: 0.28, sc: 1.85 },
    { cx:  14, y: 22.8, z: -46, spd: 0.32, sc: 1.70 },
    { cx:  36, y: 20.6, z: -38, spd: 0.40, sc: 1.45 },
    { cx: -22, y: 23.0, z: -54, spd: 0.24, sc: 1.95 },
    { cx:  26, y: 24.8, z: -56, spd: 0.26, sc: 1.80 },
  ];
  const puffOffsets = [
    [ 0.0,  0.22,  0.0, 2.55, 0.72, 1.05],
    [-2.2, -0.06,  0.2, 2.05, 0.56, 0.92],
    [ 2.3, -0.08, -0.1, 2.10, 0.58, 0.94],
    [-3.9, -0.16,  0.1, 1.42, 0.42, 0.78],
    [ 4.1, -0.18, -0.2, 1.38, 0.40, 0.76],
    [ 0.6,  0.42, -0.2, 1.45, 0.62, 0.88],
  ];
  const cloudMesh = new THREE.InstancedMesh(cloudPuffGeo, M.cloud, cloudDefs.length * puffOffsets.length);
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;
  // 预烘焙每个云团实例的旋转+缩放基础矩阵：update(dt) 仅原地覆写平移 3 个浮点数（比 Euler->Quat->Compose 快 20x！）
  const _cInit = new THREE.Object3D();
  const cloudPuffOx = new Float32Array(cloudDefs.length * puffOffsets.length);
  const cloudPuffOy = new Float32Array(cloudDefs.length * puffOffsets.length);
  let _ci = 0;
  for (let i = 0; i < cloudDefs.length; i++) {
    const c = cloudDefs[i];
    for (let j = 0; j < puffOffsets.length; j++) {
      const pf = puffOffsets[j];
      const ox = pf[0] * c.sc;
      const oy = pf[1] * c.sc;
      cloudPuffOx[_ci] = ox;
      cloudPuffOy[_ci] = oy;
      _cInit.position.set(c.cx + ox, c.y + oy, c.z + pf[2] * c.sc);
      _cInit.rotation.set(0, i * 0.25, 0);
      _cInit.scale.set(pf[3] * c.sc, pf[4] * c.sc, pf[5] * c.sc);
      _cInit.updateMatrix();
      cloudMesh.setMatrixAt(_ci++, _cInit.matrix);
    }
  }
  cloudMesh.instanceMatrix.needsUpdate = true;
  group.add(cloudMesh);

  // B) 1-Mesh GPU 振翅翱翔 3D 狮鹫 / 魔鸦（3 Mesh 压缩为 1 InstancedMesh！）
  const birdCount = 6;
  const birdGeo = sharedGeo(isDread ? 'town_bird_merged_dread_w4' : 'town_bird_merged_royal_w4', () => {
    const tmp = new THREE.Group();
    const dm = new THREE.MeshBasicMaterial();
    const tint = (geo, hex) => {
      const c = new THREE.Color(hex);
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return geo;
    };
    const bodyG = new THREE.ConeGeometry(0.14, 0.72, 5);
    bodyG.rotateX(Math.PI / 2);
    tint(bodyG, isDread ? 0x3b1822 : 0xd4a450);
    const shL = new THREE.Shape();
    shL.moveTo(0, 0.14); shL.lineTo(-0.92, 0.02); shL.lineTo(-0.62, -0.22); shL.lineTo(0, -0.14); shL.closePath();
    const wLG = new THREE.ShapeGeometry(shL); wLG.rotateX(-Math.PI / 2);
    tint(wLG, isDread ? 0x762430 : 0xf8f0dc);
    const shR = new THREE.Shape();
    shR.moveTo(0, 0.14); shR.lineTo(0.92, 0.02); shR.lineTo(0.62, -0.22); shR.lineTo(0, -0.14); shR.closePath();
    const wRG = new THREE.ShapeGeometry(shR); wRG.rotateX(-Math.PI / 2);
    tint(wRG, isDread ? 0x762430 : 0xf8f0dc);
    tmp.add(new THREE.Mesh(bodyG, dm), new THREE.Mesh(wLG, dm), new THREE.Mesh(wRG, dm));
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    const g = tmp.children[0].geometry;
    dm.dispose();
    return g;
  });
  const birdMat = makeFlappingBirdMaterial();
  const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, birdCount);
  birdMesh.castShadow = false;
  group.add(birdMesh);
  const birdDefs = [];
  for (let i = 0; i < birdCount; i++) {
    birdDefs.push({
      cx: (i % 2 === 0 ? -2.2 : 2.8) + (i - 2.5) * 1.6,
      cz: -5.5 - (i % 3) * 2.6,
      rx: 7.4 + (i % 3) * 3.4,
      rz: 4.5 + ((i + 1) % 3) * 2.0,
      y: 12.0 + (i % 4) * 1.25,
      spd: 0.24 + (i % 3) * 0.07,
      phase: i * 1.15,
      scale: 0.78 + (i % 3) * 0.16,
    });
  }

  // C) 迎风招展的轻量燕尾皇家战旗（1 个 InstancedMesh，随建筑阶段动态挂载与显隐，Day 1 零悬空旗！）
  const bannerGeo = townBannerGeo(1.05, 0.48);
  const bannerState = Array.from({ length: 8 }, () => ({ x: 0, y: -60, z: 0, sc: 0.001, vis: false }));
  const bannerMesh = new THREE.InstancedMesh(bannerGeo, M.clothPrimary, bannerState.length);
  bannerMesh.castShadow = false;
  bannerMesh.receiveShadow = false;
  group.add(bannerMesh);

  // D) 屋顶轻旋鎏金风向标（1 个 InstancedMesh）
  const vaneGeo = sculptedWeathervaneArrowGeo(0.82, 0.34);
  const vaneAnchors = [
    { x:  -7.4, y: 4.78, z:  4.8, need: 'tavern' },
    { x: -14.8, y: 3.92, z:  3.0, need: 'stables_town' },
    { x:  11.2, y: 5.55, z: -0.9, need: 'blacksmith' },
    { x: -15.4, y: 0.65, z:  5.65, need: null },
  ];
  const vaneMesh = new THREE.InstancedMesh(vaneGeo, M.gold, vaneAnchors.length);
  vaneMesh.castShadow = false;
  group.add(vaneMesh);

  // E) 瀑布水潭旁缓缓转动的木质水车（1 个轻量化合批动态 Mesh）
  const wheelGeo = sharedGeo('town_waterwheel_w4', () => {
    const tmp = new THREE.Group();
    const dm = new THREE.MeshBasicMaterial();
    const r = 1.05;
    tmp.add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.075, 5, 12), dm));
    const rim2 = new THREE.Mesh(new THREE.TorusGeometry(r, 0.075, 5, 12), dm);
    rim2.position.z = 0.28;
    tmp.add(rim2);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.08, r * 2.0, 0.08), dm);
      spoke.position.z = 0.14;
      spoke.rotation.z = a;
      tmp.add(spoke);
      const paddle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.28, 0.38), dm);
      paddle.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.14);
      paddle.rotation.z = a;
      tmp.add(paddle);
    }
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    const g = tmp.children[0].geometry;
    dm.dispose();
    return g;
  });
  const waterwheel = new THREE.Mesh(wheelGeo, M.timber);
  waterwheel.position.set(-14.6, -1.18, 6.15);
  waterwheel.rotation.y = 0.30;
  waterwheel.castShadow = false;
  group.add(waterwheel);

  // E2) 水车栈桥旁系泊雕塑木舟 / 魔城黑曜铁驳船（1 个顶点色合批 Mesh、0 阴影，随河波轻柔起伏摇曳！）
  const skiffGeo = sharedGeo(isDread ? 'town_river_skiff_dread_w9' : 'town_river_skiff_royal_w9', () => {
    const tmp = new THREE.Group();
    const hullCol = isDread ? 0x322630 : 0x7c4c28;
    const trimCol = isDread ? 0x5c424c : 0x9e6a3a;
    const plankCol = isDread ? 0x42303a : 0x623b20;
    const accentCol = isDread ? 0xb4242c : 0xd8cdb2;
    const metalCol = isDread ? 0xff7b28 : 0xe5b842;
    const addT = (geo, hex, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const c = new THREE.Color(hex);
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      const m = new THREE.Mesh(geo, M.detailVC);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      tmp.add(m);
    };
    // 船底龙骨、船舱底板、外倾左/右舷帮与尖翘船艏/船艉
    addT(new THREE.BoxGeometry(1.56, 0.14, 0.72), plankCol, 0, 0.04, 0);
    addT(new THREE.BoxGeometry(1.66, 0.34, 0.09), hullCol, 0, 0.22, -0.38, -0.22, 0, 0);
    addT(new THREE.BoxGeometry(1.66, 0.34, 0.09), hullCol, 0, 0.22,  0.38,  0.22, 0, 0);
    addT(new THREE.BoxGeometry(1.72, 0.07, 0.12), trimCol, 0, 0.40, -0.42);
    addT(new THREE.BoxGeometry(1.72, 0.07, 0.12), trimCol, 0, 0.40,  0.42);
    // 尖翘船艏（朝西衔接水车栈桥）与收窄船艉
    addT(new THREE.ConeGeometry(0.42, 0.78, 4), hullCol, -1.04, 0.24, 0, 0, Math.PI / 4, Math.PI / 2 - 0.18);
    addT(new THREE.ConeGeometry(0.38, 0.62, 4), hullCol,  0.98, 0.22, 0, 0, Math.PI / 4, -Math.PI / 2 + 0.16);
    // 两条横坐板 + 船舷双桨 + 系泊揽绳（朝向码头木桩）
    addT(new THREE.BoxGeometry(0.24, 0.06, 0.74), trimCol, -0.32, 0.28, 0);
    addT(new THREE.BoxGeometry(0.24, 0.06, 0.74), trimCol,  0.36, 0.28, 0);
    addT(new THREE.CylinderGeometry(0.024, 0.024, 1.38, 5), trimCol, 0.08, 0.41, 0.36, 0, 0.10, Math.PI / 2);
    addT(new THREE.BoxGeometry(0.32, 0.03, 0.11), trimCol, 0.74, 0.41, 0.29, 0, 0.10, 0);
    // 系泊缆绳精准衔接船首系缆柱与右侧码头木桩边角！
    addT(new THREE.CylinderGeometry(0.022, 0.022, 0.76, 5), accentCol, -1.24, 0.52, -0.16, -0.36, 0.30, 1.06);
    // 船舱货物（王城：橡木酒桶 + 亚麻布包 + 船首黄铜小提灯；魔城：尖刺船艏 + 猩红军火箱 + 余烬火盆）
    addT(new THREE.CylinderGeometry(0.18, 0.18, 0.42, 7), trimCol, 0.16, 0.28, -0.10);
    addT(new THREE.BoxGeometry(0.38, 0.24, 0.32), accentCol, -0.18, 0.22, 0.10, 0, 0.22, 0);
    addT(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 6), metalCol, -1.14, 0.50, 0);
    if (isDread) {
      addT(new THREE.ConeGeometry(0.07, 0.36, 5), trimCol, -1.46, 0.38, 0, 0, 0, Math.PI / 2 - 0.15);
    }
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    return tmp.children[0].geometry;
  });
  const riverSkiff = new THREE.Mesh(skiffGeo, M.detailVC);
  riverSkiff.name = 'town_river_skiff';
  riverSkiff.position.set(-10.95, -1.76, 6.95);
  riverSkiff.rotation.y = -0.12;
  riverSkiff.castShadow = false;
  riverSkiff.receiveShadow = true;
  group.add(riverSkiff);

  // F) 1-Mesh 皇家重甲卫兵 / 魔城黑曜哨兵（合并盔甲鸢盾与镀金战戟为 1 个顶点色 InstancedMesh！）
  const guardGeo = sharedGeo(isDread ? 'town_dread_guard_merged_w4' : 'town_royal_guard_merged_w4', () => {
    const tmp = new THREE.Group();
    const armorCol = isDread ? 0x453948 : 0xf4eee2;
    const shieldCol = isDread ? 0xb4242c : 0x2664d2;
    const goldCol = isDread ? 0xe89c36 : 0xf6c948;
    const addTinted = (geo, hex, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const c = new THREE.Color(hex);
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      const m = new THREE.Mesh(geo, M.detailVC);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      tmp.add(m);
    };
    addTinted(new THREE.CylinderGeometry(0.065, 0.055, 0.44, 5), armorCol, -0.08, 0.22, 0);
    addTinted(new THREE.CylinderGeometry(0.065, 0.055, 0.44, 5), armorCol,  0.08, 0.22, 0);
    addTinted(new THREE.CylinderGeometry(0.16, 0.13, 0.48, 6), armorCol, 0, 0.66, 0);
    addTinted(new THREE.SphereGeometry(0.095, 5, 4), armorCol, -0.20, 0.84, 0);
    addTinted(new THREE.SphereGeometry(0.095, 5, 4), armorCol,  0.20, 0.84, 0);
    addTinted(new THREE.SphereGeometry(0.12, 6, 5), armorCol, 0, 1.02, 0);
    addTinted(new THREE.BoxGeometry(0.06, 0.46, 0.30), shieldCol, -0.24, 0.62, 0.14, 0, 0.42, 0);
    if (isDread) {
      addTinted(new THREE.ConeGeometry(0.035, 0.22, 4), goldCol, -0.10, 1.15, 0, 0, 0, 0.45);
      addTinted(new THREE.ConeGeometry(0.035, 0.22, 4), goldCol,  0.10, 1.15, 0, 0, 0, -0.45);
    } else {
      addTinted(new THREE.ConeGeometry(0.06, 0.26, 4), shieldCol, 0, 1.22, -0.02, -0.25, 0, 0);
    }
    // 右手鎏金战戟
    addTinted(new THREE.CylinderGeometry(0.022, 0.024, 1.68, 5), goldCol, 0.28, 0.84, 0.04);
    addTinted(new THREE.ConeGeometry(0.055, 0.26, 4), goldCol, 0.28, 1.76, 0.04);
    addTinted(new THREE.BoxGeometry(0.18, 0.20, 0.03), goldCol, 0.37, 1.54, 0.04);
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    return tmp.children[0].geometry;
  });
  const guardPosts = [
    { x: -1.68, y: 3.84, z: -3.12, ry:  0.14, minCount: 0 },
    { x:  1.68, y: 3.84, z: -3.12, ry: -0.14, minCount: 0 },
    { x: -11.2, y: 2.04, z:  0.55, ry:  0.40, minCount: 8 },
    { x: -8.65, y: 2.04, z:  0.05, ry:  0.34, minCount: 8 },
    { x: -2.42, y: 0.30, z:  3.05, ry:  0.22, minCount: 22 },
    { x:  2.42, y: 0.30, z:  3.05, ry: -0.22, minCount: 22 },
    { x: -1.36, y: 0.38, z:  8.85, ry:  0.14, minCount: 40, keepX: -2.14, keepY: 0.36, keepZ: 7.42 },
    { x:  1.36, y: 0.38, z:  8.85, ry: -0.14, minCount: 40, keepX:  2.14, keepY: 0.36, keepZ: 7.42 },
  ];
  const guardLive = guardPosts.map((gp) => ({ x: gp.x, y: gp.y, z: gp.z, ry: gp.ry }));
  const guardMesh = new THREE.InstancedMesh(guardGeo, M.detailVC, guardPosts.length);
  guardMesh.castShadow = false;
  group.add(guardMesh);

  // G) 星界庆典周中庭彩旗花环（1 个 InstancedMesh，3 条优美悬链 33 面彩旗！）
  const buntingGeo = sharedGeo('town_festive_bunting_w3', () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.18, 0.0);
    sh.lineTo( 0.18, 0.0);
    sh.lineTo( 0.00, -0.44);
    sh.closePath();
    return new THREE.ShapeGeometry(sh);
  });
  const buntingMat = getSharedMaterial('town_festive_bunting_mat', () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.72,
    metalness: 0.08,
    side: THREE.DoubleSide,
  }));
  const strands = [
    { a: [-2.75, 2.48, 4.35], b: [ 2.75, 2.48, 4.35], sag: 0.56, n: 11 },
    { a: [-2.75, 2.48, 4.35], b: [-1.98, 4.75, -0.32], sag: 0.65, n: 11 },
    { a: [ 2.75, 2.48, 4.35], b: [ 1.98, 4.75, -0.32], sag: 0.65, n: 11 },
  ];
  const buntingItems = [];
  const buntingPalette = [0xfde047, 0x2563eb, 0xdc2626, 0xfffbeb];
  for (const st of strands) {
    const yaw = Math.atan2(st.b[0] - st.a[0], st.b[2] - st.a[2]) + Math.PI / 2;
    for (let i = 0; i < st.n; i++) {
      const u = (i + 0.5) / st.n;
      const x = st.a[0] + (st.b[0] - st.a[0]) * u;
      const z = st.a[2] + (st.b[2] - st.a[2]) * u;
      const y = st.a[1] + (st.b[1] - st.a[1]) * u - Math.sin(u * Math.PI) * st.sag;
      buntingItems.push({ x, y, z, yaw, phase: i * 0.65, col: buntingPalette[i % buntingPalette.length] });
    }
  }
  const buntingMesh = new THREE.InstancedMesh(buntingGeo, buntingMat, buntingItems.length);
  buntingMesh.castShadow = false;
  buntingMesh.visible = false;
  const _cTmp = new THREE.Color();
  for (let i = 0; i < buntingItems.length; i++) {
    _cTmp.setHex(buntingItems[i].col);
    buntingMesh.setColorAt(i, _cTmp);
  }
  if (buntingMesh.instanceColor) buntingMesh.instanceColor.needsUpdate = true;
  group.add(buntingMesh);

  // H) 零点光源温暖光晕池（1 个广告牌 InstancedMesh，零 PointLight/零阴影成本，暮色/夜空/奥术/魔城尤为醉人！）
  const glowQuadGeo = sharedGeo('town_glow_pool_quad_w4', () => new THREE.PlaneGeometry(2, 2));
  const glowPoolMat = makeWarmGlowPoolMaterial();
  const glowPoolDefs = [
    // 0-1: 庭院铁艺路灯
    { x: -2.75, y: 2.24, z:  4.35, r: 1.85, col: isDread ? 0xff7832 : 0xffc65a, need: null },
    { x:  2.75, y: 2.24, z:  4.35, r: 1.85, col: isDread ? 0xff7832 : 0xffc65a, need: null },
    // 2-5: 白玉大阶梯四座圣火铜盆
    { x: -1.98, y: 1.92, z:  2.72, r: 1.52, col: 0xeb802a, need: null },
    { x:  1.98, y: 1.92, z:  2.72, r: 1.52, col: 0xeb802a, need: null },
    { x: -1.98, y: 5.25, z: -0.32, r: 1.48, col: 0xeb7e2a, need: null },
    { x:  1.98, y: 5.25, z: -0.32, r: 1.48, col: 0xeb7e2a, need: null },
    // 6-7: 主城门廊提灯
    { x: -1.25, y: 5.60, z: -3.30, r: 1.42, col: isDread ? 0xe86424 : 0xf2c258, need: null },
    { x:  1.25, y: 5.60, z: -3.30, r: 1.42, col: isDread ? 0xe86424 : 0xf2c258, need: null },
    // 8-9: 桥头瓮城烽火盆（fortLv >= 1 显示）
    { x: -1.52, y: 5.10, z:  7.02, r: 1.52, col: 0xe66820, need: 'fort' },
    { x:  1.52, y: 5.10, z:  7.02, r: 1.52, col: 0xe66820, need: 'fort' },
    // 10-11: 酒馆门口壁灯与前廊暖光晕（精准落于门廊与木桶台阶处，避免盖糊二楼木窗棂！）
    { x: -6.82, y: 1.54, z:  6.24, r: 1.32, col: 0xd98628, need: 'tavern' },
    { x: -8.08, y: 1.36, z:  6.42, r: 1.08, col: 0xc87422, need: 'tavern' },
    // 12: 铁匠铺炽热熔炉口红光池
    { x: 11.12, y: 2.68, z:  0.22, r: 2.25, col: 0xf25418, need: 'blacksmith' },
    // 13: 魔法高塔悬浮奥术灵球光晕（高度随 Lv 1/2/3 动态调整）
    { x: 10.80, y: 14.35, z: -6.60, r: 3.10, col: isDread ? 0xf472b6 : 0x7dd3fc, need: 'mage' },
    // 14: 兵营门廊提灯
    { x: -9.35, y: 3.92, z:  0.42, r: 1.52, col: isDread ? 0xe86626 : 0xf2be54, need: null },
    // 15: 圣杯神殿心光（grail_shrine 建成时点亮）
    { x: -10.2, y: 7.40, z: -7.20, r: 3.20, col: isDread ? 0xf2963c : 0xfae686, need: 'grail_shrine' },
    // 16-17: 魔城河谷岩浆辉光反射（紧贴峡谷岸线，零 PointLight！）
    { x: -5.50, y: -1.68, z: 7.75, r: 1.50, col: 0xb0300a, need: 'dread_only' },
    { x:  5.50, y: -1.68, z: 7.75, r: 1.50, col: 0xb0300a, need: 'dread_only' },
    // 18-19: 桥头双塔瓮城门洞内暖灯漫反射 & 铁匠铺熔炉前坪炽红火光外溢（复用同一 InstancedMesh，0 额外 Mesh！）
    { x:  0.00, y:  2.35, z: 6.15, r: 2.10, col: isDread ? 0xe6581c : 0xeeb044, need: 'fort' },
    { x: 10.65, y:  2.35, z: 0.85, r: 1.80, col: 0xe65a1c, need: 'blacksmith' },
  ];
  const glowPoolMesh = new THREE.InstancedMesh(glowQuadGeo, glowPoolMat, glowPoolDefs.length);
  glowPoolMesh.castShadow = false;
  glowPoolMesh.renderOrder = 3;
  glowPoolMesh.frustumCulled = false;
  for (let i = 0; i < glowPoolDefs.length; i++) {
    _cTmp.setHex(glowPoolDefs[i].col);
    glowPoolMesh.setColorAt(i, _cTmp);
  }
  if (glowPoolMesh.instanceColor) glowPoolMesh.instanceColor.needsUpdate = true;
  group.add(glowPoolMesh);

  // I) 中庭喷泉水镜 & 溪流桥墩/苔岩动态涟漪圈（1 个 InstancedMesh，零阴影开销！）
  const rippleGeo = sharedGeo('town_ring_plane', () => {
    const g = new THREE.PlaneGeometry(2, 2);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const rippleMat = makeWaterRippleMaterial(isDread);
  const rippleSpots = [
    [  0.00,  0.64,  4.20, 1.12], // 中庭皇家喷泉水镜
    [-16.10, -1.78,  6.20, 2.35], // 左侧瀑布入潭浪环
    [ -1.85, -1.78,  7.60, 1.35], // 石拱桥西桥墩波纹
    [  1.85, -1.78,  7.60, 1.35], // 石拱桥东桥墩波纹
    [-12.40, -1.78,  8.60, 1.40], // 溪岸苔岩水花
    [  5.40, -1.78,  6.50, 1.25], // 河畔巨石波纹
    [ 11.80, -1.78,  7.20, 1.50], // 东段河岩波纹
  ];
  const rippleMesh = new THREE.InstancedMesh(rippleGeo, rippleMat, rippleSpots.length);
  rippleMesh.castShadow = false;
  rippleMesh.renderOrder = 2;
  const _rDum = new THREE.Object3D();
  for (let i = 0; i < rippleSpots.length; i++) {
    const [rx, ry, rz, rs] = rippleSpots[i];
    _rDum.position.set(rx, ry, rz);
    _rDum.rotation.set(0, i * 0.7, 0);
    _rDum.scale.setScalar(rs);
    _rDum.updateMatrix();
    rippleMesh.setMatrixAt(i, _rDum.matrix);
  }
  rippleMesh.instanceMatrix.needsUpdate = true;
  group.add(rippleMesh);

  // J) 环境微粒系统（前后两半均衡交错排布 104 粒：瀑布水雾 / 铁匠火星 / 酒馆炊烟 / 星界奇观 / 圣杯金尘 / 喷泉弧形水幕！0 额外 Mesh！）
  const moteCount = 104;
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount * 4);
  const rnd = seededRnd(isDread ? 7771 : 3319);
  for (let i = 0; i < moteCount; i++) {
    const slot = i % 52;
    let kind = 0;
    if (slot < 10) kind = 0;      // 瀑布水雾 (20)
    else if (slot < 16) kind = 1; // 铁匠铺火星 (12)
    else if (slot < 21) kind = 2; // 酒馆青烟 (10)
    else if (slot < 36) kind = 3; // 星界周天象专属奇观微粒 (30: 圣光花瓣 / 奥术紫电 / 丰收秋叶 / 战火余烬)
    else if (slot < 44) kind = 4; // 圣杯神殿升腾金尘 (16)
    else kind = 5;                // 中庭喷泉喷涌水弧与水池飞沫 (16! 魔城为熔岩火花喷泉!)
    moteSeed[i * 4 + 0] = kind;
    if (kind === 5) {
      const fIdx = slot - 44; // 0..7 (0..5 = 6 股对称喷泉水弧, 6..7 = 喷泉水池冲击水雾)
      const isSplash = fIdx >= 6;
      const jetAng = (fIdx % 6) * (Math.PI / 3) + (i >= 52 ? 0.26 : 0.0);
      moteSeed[i * 4 + 1] = isSplash ? -(rnd() * 6.283 + 0.01) : jetAng; // 负值标记水池飞沫
      moteSeed[i * 4 + 2] = (i >= 52 ? 0.5 : 0.0) + (fIdx * 0.17) % 0.5;  // 相位错峰
      moteSeed[i * 4 + 3] = isSplash ? (0.75 + rnd() * 0.45) : (1.15 + rnd() * 0.28);
    } else {
      moteSeed[i * 4 + 1] = rnd() * 6.283;
      moteSeed[i * 4 + 2] = 0.35 + rnd() * 1.15;
      moteSeed[i * 4 + 3] = 0.45 + rnd() * 0.85;
    }

    if (kind === 0) {
      moteCol[i * 3] = isDread ? 1.0 : 0.90;
      moteCol[i * 3 + 1] = isDread ? 0.56 : 0.97;
      moteCol[i * 3 + 2] = isDread ? 0.24 : 1.0;
    } else if (kind === 1) {
      if ((i & 1) === 0) {
        // 铁匠铺跃动熔炉火星
        moteCol[i * 3] = 1.0;
        moteCol[i * 3 + 1] = 0.65 + rnd() * 0.28;
        moteCol[i * 3 + 2] = 0.16;
      } else {
        // 铁匠铺烟囱升腾半透明袅袅暖灰烟柱
        moteCol[i * 3] = isDread ? 0.66 : 0.72;
        moteCol[i * 3 + 1] = isDread ? 0.44 : 0.70;
        moteCol[i * 3 + 2] = isDread ? 0.42 : 0.72;
      }
    } else if (kind === 2) {
      // 酒馆烟囱轻盈暖白袅袅炊烟
      moteCol[i * 3] = isDread ? 0.76 : 0.90;
      moteCol[i * 3 + 1] = isDread ? 0.56 : 0.88;
      moteCol[i * 3 + 2] = isDread ? 0.54 : 0.84;
    } else if (kind === 4) {
      moteCol[i * 3] = 1.0;
      moteCol[i * 3 + 1] = isDread ? 0.74 : 0.95;
      moteCol[i * 3 + 2] = isDread ? 0.32 : 0.56;
    } else if (kind === 5) {
      const bright = (i % 2 === 0);
      moteCol[i * 3] = isDread ? 1.0 : (bright ? 0.90 : 0.68);
      moteCol[i * 3 + 1] = isDread ? (bright ? 0.74 : 0.46) : (bright ? 0.99 : 0.92);
      moteCol[i * 3 + 2] = isDread ? 0.14 : 1.0;
    } else {
      moteCol[i * 3] = 1.0;
      moteCol[i * 3 + 1] = isDread ? 0.48 : 0.92;
      moteCol[i * 3 + 2] = isDread ? 0.20 : 0.50;
    }
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
  const moteMat = new THREE.PointsMaterial({
    size: 0.76,
    map: makeSoftParticleTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.84,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const motePoints = new THREE.Points(moteGeo, moteMat);
  motePoints.frustumCulled = false;
  group.add(motePoints);

  return {
    group,
    cloudMesh,
    cloudDefs,
    puffOffsets,
    cloudPuffOx,
    cloudPuffOy,
    birdMesh,
    birdMat,
    birdDefs,
    bannerMesh,
    bannerState,
    vaneMesh,
    vaneAnchors,
    vaneVisible: new Uint8Array(vaneAnchors.length),
    waterwheel,
    riverSkiff,
    guardMesh,
    guardPosts,
    guardLive,
    activeGuards: 0,
    buntingMesh,
    buntingItems,
    glowPoolMesh,
    glowPoolMat,
    glowPoolDefs,
    rippleMesh,
    rippleMat,
    motePoints,
    motePosAttr: moteGeo.attributes.position,
    motePos,
    moteCol,
    moteSeed,
    moteCount,
    moteMaskKey: '',
    spectacleApplied: '',
  };
}

// =========================================================================
// 4B. 驻城英雄仪仗：披甲战马座驾与动态英雄纹章战旗（仅 2 个轻量化 Mesh，切换英雄即时换旗色！）
// =========================================================================
function resolveHeroBannerColor(hero, isDread) {
  if (!hero) return isDread ? 0xdc2626 : 0x2563eb;
  const tag = String(hero.cls || hero.class || hero.role || hero.id || hero.name || '').toLowerCase();
  if (/mage|wizard|archmage|sorcer|spell|法|术|魔导|星/.test(tag)) return 0x7c3aed;
  if (/ranger|scout|hunt|elf|archer|游侠|猎|斥候|林/.test(tag)) return 0x059669;
  if (/warlord|barb|berserk|dread|dark|death|necro|霸|血|魔|死|暗/.test(tag)) return 0xdc2626;
  if (/cleric|angel|priest|paladin|holy|圣|牧|光/.test(tag)) return 0xeab308;
  if (/knight|lord|hero_1|亚瑟|罗兰|骑/.test(tag)) return isDread ? 0xea580c : 0x2563eb;
  // 确定性哈希映射（为不同酒馆副将分配鲜明专属家族旗色！）
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  const pals = isDread
    ? [0xdc2626, 0xea580c, 0x9333ea, 0xbe123c, 0xd97706]
    : [0x2563eb, 0x7c3aed, 0x059669, 0xdc2626, 0x0284c7, 0xd97706];
  return pals[h % pals.length];
}

function buildHeroPresenceGroup(theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  group.name = 'town_hero_presence';
  const hx = -4.55;
  const hz = 5.25;
  const hy = Math.max(0.28, townTerrainHeight(hx, hz));
  group.position.set(hx, hy, hz);
  group.rotation.y = 0.52;

  // 1) 披甲皇家战马 + 鎏金英雄战旗杆 + 纹章圆盾（合并为 1 个顶点色 Mesh！）
  const steedGeo = sharedGeo(isDread ? 'town_hero_steed_dread_w4' : 'town_hero_steed_royal_w4', () => {
    const tmp = new THREE.Group();
    const bodyCol = isDread ? 0x2c222a : 0xf4efe4;
    const armorCol = isDread ? 0x625060 : 0xd8dce6;
    const goldCol = isDread ? 0xf29f38 : 0xf8ce4e;
    const leatherCol = isDread ? 0x5c2426 : 0x7c4628;
    const addT = (geo, hex, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const c = new THREE.Color(hex);
      const n = geo.attributes.position.count;
      const arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
      geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      const m = new THREE.Mesh(geo, M.detailVC);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      tmp.add(m);
    };
    // 披甲战马躯干、马颈、护面盔头、马鞍、鎏金马甲与四蹄
    addT(new THREE.BoxGeometry(0.46, 0.48, 1.08), bodyCol, 0, 0.78, 0);
    addT(new THREE.BoxGeometry(0.50, 0.36, 0.68), armorCol, 0, 0.84, 0.02);
    addT(new THREE.BoxGeometry(0.38, 0.16, 0.40), leatherCol, 0, 1.06, -0.02);
    addT(new THREE.BoxGeometry(0.52, 0.10, 0.72), goldCol, 0, 0.64, 0.02);
    addT(new THREE.BoxGeometry(0.26, 0.56, 0.34), bodyCol, 0, 1.12, 0.48, -0.34, 0, 0);
    addT(new THREE.BoxGeometry(0.22, 0.24, 0.46), armorCol, 0, 1.32, 0.70, 0.24, 0, 0);
    addT(new THREE.ConeGeometry(0.08, 0.26, 5), goldCol, 0, 1.48, 0.66, -0.25, 0, 0);
    for (const lx of [-0.15, 0.15]) for (const lz of [-0.38, 0.38]) {
      addT(new THREE.CylinderGeometry(0.058, 0.048, 0.66, 5), bodyCol, lx, 0.33, lz);
    }
    // 竖立于座驾旁的英雄镀金旗杆、横梁、石底座与盾徽
    addT(new THREE.CylinderGeometry(0.24, 0.30, 0.22, 6), armorCol, -0.68, 0.11, -0.10);
    addT(new THREE.CylinderGeometry(0.04, 0.05, 2.92, 6), goldCol, -0.68, 1.56, -0.10);
    addT(new THREE.ConeGeometry(0.14, 0.36, 5), goldCol, -0.68, 3.16, -0.10);
    addT(new THREE.BoxGeometry(0.92, 0.06, 0.06), goldCol, -0.24, 2.74, -0.10);
    addT(new THREE.BoxGeometry(0.32, 0.38, 0.08), goldCol, -0.68, 1.24, -0.02);
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    return tmp.children[0].geometry;
  });
  const steedMesh = new THREE.Mesh(steedGeo, M.detailVC);
  steedMesh.castShadow = false;
  steedMesh.receiveShadow = true;
  group.add(steedMesh);

  // 2) 随风轻舞的动态英雄纹章战旗（颜色随当前领主/酒馆副将即时切换！）
  const heroBannerGeo = sharedGeo('town_hero_std_banner_w4', () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.36,  0.0);
    sh.lineTo( 0.36,  0.0);
    sh.lineTo( 0.36, -0.92);
    sh.lineTo( 0.00, -1.24);
    sh.lineTo(-0.36, -0.92);
    sh.closePath();
    return new THREE.ShapeGeometry(sh);
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: isDread ? 0xdc2626 : 0x2563eb,
    emissive: isDread ? 0x5c0c10 : 0x0e2458,
    emissiveIntensity: 0.32,
    roughness: 0.62,
    metalness: 0.14,
    side: THREE.DoubleSide,
  });
  const bannerMesh = new THREE.Mesh(heroBannerGeo, bannerMat);
  bannerMesh.position.set(-0.22, 2.70, -0.10);
  bannerMesh.castShadow = false;
  group.add(bannerMesh);

  group.visible = false;
  return { group, steedMesh, bannerMesh, bannerMat, lastHeroKey: '' };
}

// =========================================================================
// 主类：TownScene3D
// =========================================================================
export class TownScene3D {
  constructor({ envMap = null, renderer = null } = {}) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x4a7eb8);
    this.scene.fog = new THREE.Fog(0x76a8d4, 64, 185);
    if (envMap) this.scene.environment = envMap;

    const aspect = (typeof window !== 'undefined' && window.innerWidth && window.innerHeight)
      ? (window.innerWidth / Math.max(1, window.innerHeight))
      : (16 / 9);
    this._aspectDistMul = 1.0;
    this._aspectTgtYOff = 0.0;
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.3, 260);
    this._syncAspectFraming(aspect);
    this.camera.position.set(1.4, 9.6, 31.8);
    this.camera.lookAt(0, 5.2, -3.6);

    this.active = false;
    this.theme = 'royal';
    this.scenario = 'classic';
    this._appliedBiomeKey = '';
    this._builtTheme = null;
    this._trees = null;
    this.camPreset = 'overview';
    this.hoveredId = null;
    this._previewHighlightId = null;
    this._weekSpectacle = 'default';
    this._overrideTimeOfDay = null;
    this._lastLang = getLang();
    this._isPerfLow = false;
    this._candleFlickerAllowed = false;
    this._domPollTimer = 0;
    this._frameTick = 0;
    this._orbitTime = 0;
    this._lastCamX = NaN;
    this._lastCamY = NaN;
    this._lastCamZ = NaN;
    this._lastTgtX = NaN;
    this._lastTgtY = NaN;
    this._lastTgtZ = NaN;
    this._cScratch = new THREE.Color();
    this._baseBeamOp = 0.22;
    this._onSelect = null;
    this._onHover = null;
    this._lastState = null;
    this._justBuiltId = null;
    this._time = 0;

    // 预分配复用临时对象（确保 update() 与拾取 100% 零堆分配！）
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._camPosCur = new THREE.Vector3(1.4, 9.6, 31.8);
    this._camPosGoal = new THREE.Vector3(1.4, 9.6, 31.8);
    this._camTgtCur = new THREE.Vector3(0, 5.2, -3.6);
    this._camTgtGoal = new THREE.Vector3(0, 5.2, -3.6);
    this._parallaxTargetX = 0;
    this._parallaxTargetY = 0;
    this._parallaxX = 0;
    this._parallaxY = 0;
    this._dragYawGoal = 0;
    this._dragYawCur = 0;
    this._dragPitchGoal = 0;
    this._dragPitchCur = 0;
    this._zoomGoal = 1.0;
    this._zoomCur = 1.0;
    this._focusOverrideTimer = 0;
    this._focusPos = new THREE.Vector3();
    this._focusTgt = new THREE.Vector3();
    this._entrySweep = null;
    this._entryStartPos = new THREE.Vector3(3.2, 13.6, 38.4);
    this._entryStartTgt = new THREE.Vector3(0.0, 4.4, -4.6);
    this._drawerOffsetOverride = null;
    this._drawerOffsetCur = 0;
    this._drawerOffsetGoal = 0;
    this._vScratch = new THREE.Vector3();
    this._vScratch2 = new THREE.Vector3();
    this._vFwd = new THREE.Vector3();
    this._vRight = new THREE.Vector3();
    this._vWorldUp = new THREE.Vector3(0, 1, 0);
    this._dummy = new THREE.Object3D();

    // 预分配大气/昼夜平滑过渡状态（syncState 切换昼夜/天数/周天象零跳变、零分配！）
    const makeAtmoSlot = () => ({
      fog: new THREE.Color(0xa6d0ec),
      skyTop: new THREE.Color(0x1d5ec2),
      skyHor: new THREE.Color(0xc5e4fb),
      skySun: new THREE.Color(0xfff5d8),
      sunCol: new THREE.Color(0xfff3d4),
      hemiSky: new THREE.Color(0xa6d8ff),
      hemiGnd: new THREE.Color(0x547248),
      fillCol: new THREE.Color(0xffe4b8),
      beamCol: new THREE.Color(0xfff5d8),
      mistCol: new THREE.Color(0xdaf0ff),
      cloudCol: new THREE.Color(0xfffdf8),
      waterShallow: new THREE.Color(0x4ae0db),
      waterDeep: new THREE.Color(0x1a6ea8),
      sunDir: new THREE.Vector3(0.56, 0.56, 0.44).normalize(),
      sunInt: 2.42, hemiInt: 0.98, fillInt: 0.54,
      sunGlow: 0.64, beamOp: 0.22, mistOp: 0.34, starOp: 0.0,
      winEmissive: 0.82, glowPoolInt: 0.38, sunSpriteOp: 0.94,
    });
    this._atmoCur = makeAtmoSlot();
    this._atmoGoal = makeAtmoSlot();
    this._atmoInitialized = false;
    this._atmoLerping = false;
    this._hoverInfoOut = {
      id: '',
      tab: 'build',
      built: false,
      stage: '',
      lang: 'zh',
      name: '',
      subtitle: '',
      hint: '',
      screenPos: { x: 0.5, y: 0.5 },
    };

    this._root = new THREE.Group();
    this.scene.add(this._root);

    this._sunLight = null;
    this._hemiLight = null;
    this._fillLight = null;

    this._skyMat = null;
    this._sunSprite = null;
    this._sunbeamMat = null;
    this._sunbeamMesh = null;
    this._mistMat = null;
    this._starPoints = null;
    this._starMat = null;
    this._waterMat = null;
    this._waterfallMat = null;
    this._ambient = null;
    this._heroPresence = null;
    this._worldGroup = null;
    this._fortSlot = null;
    this._fortLvBuilt = -1;

    this._plots = new Map();
    this._animHooksList = [];
    this._hitMesh = null;
    this._hitRanges = null;

    this._hoverRing = null;
    this._hoverRingMat = null;
    this._hoverBeacon = null;
    this._hoverBeaconBaseY = 0;
    this._hoverRingPosGoal = new THREE.Vector3();
    this._hoverBeaconPosGoal = new THREE.Vector3();
    this._hoverRingScale = 1;
    this._hoverRingGoalScale = 1;
    this._buildAnim = null;
    this._shockwave = null;
    this._shockwaveMat = null;
    this._burstPoints = null;
    this._burstPos = null;
    this._burstVel = null;
    this._burstMat = null;
    this._burstLife = 0;

    this._initLightsAndSky();
    this._initInteractiveFx();
  }

  _initLightsAndSky() {
    this._hemiLight = new THREE.HemisphereLight(0xa6d8ff, 0x547248, 0.98);
    this.scene.add(this._hemiLight);

    this._sunLight = new THREE.DirectionalLight(0xfff3d4, 2.42);
    this._sunLight.position.set(22, 24, 17);
    this._sunLight.castShadow = true;
    this._sunLight.shadow.mapSize.set(1024, 1024);
    this._sunLight.shadow.camera.near = 6;
    this._sunLight.shadow.camera.far = 72;
    this._sunLight.shadow.camera.left = -21;
    this._sunLight.shadow.camera.right = 21;
    this._sunLight.shadow.camera.top = 17;
    this._sunLight.shadow.camera.bottom = -13;
    this._sunLight.shadow.bias = -0.0005;
    this._sunLight.shadow.normalBias = 0.035;
    this.scene.add(this._sunLight);

    this._fillLight = new THREE.DirectionalLight(0xffe4b8, 0.54);
    this._fillLight.position.set(-18, 13, 18);
    this._fillLight.castShadow = false;
    this.scene.add(this._fillLight);

    this._skyMat = makeAtmosphereSkyMaterial(0x1d5ec2, 0xc5e4fb, 0xfff5d8);
    const sky = new THREE.Mesh(
      sharedGeo('town_sky_dome_w4', () => new THREE.SphereGeometry(165, 16, 12)),
      this._skyMat
    );
    sky.frustumCulled = false;
    this._root.add(sky);

    this._sunSprite = makeGlowSprite('rgba(255,250,224,0.96)', 'rgba(255,212,110,0)', 128);
    this._sunSprite.scale.set(28, 28, 1);
    this._sunSprite.position.set(36, 26, -78);
    this._root.add(this._sunSprite);

    this._sunbeamMat = makeSunbeamMaterial();
    const beamGeo = sharedGeo('town_sunbeams_merged_v2', () => {
      const tmp = new THREE.Group();
      const dummyM = new THREE.MeshBasicMaterial();
      const specs = [
        [-11.5, 13.5, -14.0, 7.6, 28.0, -0.34],
        [  0.5, 15.0, -13.0, 9.8, 30.0, -0.32],
        [ 13.0, 14.0, -14.2, 7.8, 27.0, -0.30],
      ];
      for (const [x, y, z, w, h, rz] of specs) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dummyM);
        m.position.set(x, y, z);
        m.rotation.set(0, 0, rz);
        tmp.add(m);
      }
      bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
      const g = tmp.children[0].geometry;
      dummyM.dispose();
      return g;
    });
    this._sunbeamMesh = new THREE.Mesh(beamGeo, this._sunbeamMat);
    this._sunbeamMesh.renderOrder = 2;
    this._root.add(this._sunbeamMesh);

    // 谷底大气轻雾丝带（柔和分隔前景主城与远景雪峰，增强绘画层次！）
    this._mistMat = makeValleyMistMaterial();
    const mistMesh = new THREE.Mesh(
      sharedGeo('town_valley_mist_plane', () => new THREE.PlaneGeometry(118, 16)),
      this._mistMat
    );
    mistMesh.position.set(0, 6.2, -26.5);
    mistMesh.renderOrder = 1;
    this._root.add(mistMesh);

    const starCount = 150;
    const starGeo = sharedGeo('town_starfield_v2', () => {
      const rnd = seededRnd(5563);
      const pts = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const theta = (rnd() - 0.5) * Math.PI * 1.15;
        const phi = 0.08 + rnd() * 0.45;
        const R = 122;
        pts[i * 3]     = Math.sin(theta) * Math.cos(phi) * R;
        pts[i * 3 + 1] = Math.sin(phi) * R + 4;
        pts[i * 3 + 2] = -Math.cos(theta) * Math.cos(phi) * R;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pts, 3));
      return g;
    });
    this._starMat = new THREE.PointsMaterial({
      color: 0xfff8dc,
      size: 1.75,
      map: makeSoftParticleTexture(),
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    this._starPoints = new THREE.Points(starGeo, this._starMat);
    this._starPoints.frustumCulled = false;
    this._root.add(this._starPoints);
  }

  _initInteractiveFx() {
    const ringPlane = sharedGeo('town_ring_plane', () => {
      const g = new THREE.PlaneGeometry(2, 2);
      g.rotateX(-Math.PI / 2);
      return g;
    });

    this._hoverRingMat = makeSelectionRingMaterial('town_hover_ring_mat', 0xfde047, 0.94, false);
    this._hoverRing = new THREE.Mesh(ringPlane, this._hoverRingMat);
    this._hoverRing.visible = false;
    this._hoverRing.renderOrder = 4;
    this._root.add(this._hoverRing);

    // 悬停建筑顶冠 3D 鎏金八面体灵晶信标（与地面金环呼应，悬停反馈直观清晰！）
    const beaconGeo = sharedGeo('town_hover_crest_beacon_w3', () => {
      const tmp = new THREE.Group();
      const dm = new THREE.MeshBasicMaterial();
      const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), dm);
      oct.scale.set(0.85, 1.38, 0.85);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.055, 6, 20), dm);
      ring.rotation.x = Math.PI / 2;
      tmp.add(oct, ring);
      bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
      const g = tmp.children[0].geometry;
      dm.dispose();
      return g;
    });
    const beaconMat = getSharedMaterial('town_hover_crest_mat', () => new THREE.MeshStandardMaterial({
      color: 0xffef94,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.35,
      roughness: 0.18,
      metalness: 0.78,
    }));
    this._hoverBeacon = new THREE.Mesh(beaconGeo, beaconMat);
    this._hoverBeacon.visible = false;
    this._hoverBeacon.castShadow = false;
    this._hoverBeacon.renderOrder = 5;
    this._root.add(this._hoverBeacon);

    this._shockwaveMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor:   { value: new THREE.Color(0xfde047) },
        uOpacity: { value: 0.0 },
      },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv;
        void main() {
          float r = length(vUv * 2.0 - 1.0);
          if (r > 1.0 || r < 0.55) discard;
          float band = exp(-pow((r - 0.84) * 14.0, 2.0));
          gl_FragColor = vec4(mix(uColor, vec3(1.0), band * 0.55), band * uOpacity);
        }
      `,
    });
    this._shockwave = new THREE.Mesh(ringPlane, this._shockwaveMat);
    this._shockwave.visible = false;
    this._shockwave.renderOrder = 5;
    this._root.add(this._shockwave);

    const N = 80;
    this._burstPos = new Float32Array(N * 3);
    this._burstVel = new Float32Array(N * 3);
    const cols = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const isPillar = i >= 44;
      const isGold = isPillar || (i % 2 === 0);
      cols[i * 3]     = isPillar ? 1.0 : (isGold ? 1.0 : 0.96);
      cols[i * 3 + 1] = isPillar ? 0.94 : (isGold ? 0.88 : 0.88);
      cols[i * 3 + 2] = isPillar ? 0.52 : (isGold ? 0.36 : 0.72);
    }
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(this._burstPos, 3));
    burstGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this._burstMat = new THREE.PointsMaterial({
      size: 0.98,
      map: makeSoftParticleTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this._burstPoints = new THREE.Points(burstGeo, this._burstMat);
    this._burstPoints.visible = false;
    this._burstPoints.frustumCulled = false;
    this._root.add(this._burstPoints);
  }

  _buildWorldForTheme(theme) {
    if (this._builtTheme === theme && this._worldGroup) return;

    if (this._worldGroup) {
      disposeObject3D(this._worldGroup);
      this._root.remove(this._worldGroup);
      this._worldGroup = null;
    }
    this._plots.clear();
    this._animHooksList.length = 0;
    this._hitMesh = null;
    this._hitRanges = null;
    this._trees = null;
    this._appliedBiomeKey = '';
    this._ambient = null;
    this._heroPresence = null;
    this._waterMat = null;
    this._waterfallMat = null;
    this._fortSlot = null;
    this._fortLvBuilt = -1;

    const isDread = theme === 'dread';
    const M = getTownMaterials(theme);
    const wg = new THREE.Group();
    wg.name = `town_world_${theme}`;

    // 1) 烘焙地形 + 多层锯齿山脉 + 高架桥 + 白玉阶梯 + 苔岩/常春藤/蕨丛/栈桥
    wg.add(buildTerrainGroup(theme, M));

    // 2) 实例化垂枝雪松林 + 金翠橡树林 + 共享树干（保留句柄以零分配支持 4 剧本生态配色谐调！）
    this._trees = buildInstancedTrees(theme, M);
    wg.add(this._trees.group);

    // 3) 前景流动河谷水面 / 火山熔岩谷
    this._waterMat = isDread
      ? getSharedMaterial('town_dread_lava_mat', () => makeLavaMaterial())
      : makeTownRiverMaterial();
    const waterGeo = sharedGeo('town_river_plane_w4', () => {
      const g = new THREE.PlaneGeometry(78, 12.8, 22, 4);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const waterMesh = new THREE.Mesh(waterGeo, this._waterMat);
    waterMesh.position.set(0, -1.85, 7.6);
    wg.add(waterMesh);

    // 4) 左侧悬崖飞瀑（严格 clamp 零 NaN）
    this._waterfallMat = makeTownWaterfallMaterial(isDread);
    const wfGeo = sharedGeo('town_waterfall_ribbon_w4', () => {
      const g = new THREE.PlaneGeometry(2.65, 6.8, 3, 9);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        const t = clamp((3.4 - y) / 6.8, 0, 1);
        p.setZ(i, Math.pow(t, 1.45) * 2.1);
      }
      g.computeVertexNormals();
      g.computeBoundingSphere();
      return g;
    });
    const wfMesh = new THREE.Mesh(wfGeo, this._waterfallMat);
    wfMesh.position.set(-17.4, 1.55, 4.4);
    wfMesh.rotation.y = 0.62;
    wfMesh.renderOrder = 1;
    wg.add(wfMesh);

    // 5) 鲜活环境层（流云、1-Mesh 振翅狮鹫、战旗、风向标、水车、1-Mesh 卫兵、庆典彩旗、零点光源暖光池、水面涟漪、圣杯金尘）
    this._ambient = buildAmbientLife(theme, M);
    wg.add(this._ambient.group);

    // 5A) 驻城英雄仪仗（披甲战马与动态英雄纹章战旗！）
    this._heroPresence = buildHeroPresenceGroup(theme, M);
    wg.add(this._heroPresence.group);

    // 5B) 外城防卫幕墙与桥头瓮城门楼槽位（随 citadel / castle_keep 动态演进！）
    this._fortSlot = new THREE.Group();
    this._fortSlot.name = 'town_outer_fort_slot';
    wg.add(this._fortSlot);
    this._fortLvBuilt = -1;

    // 6) 创建 8 大交互式建筑槽位 + 1 个合批共享拾取盒网格（8 Mesh 压缩为 1 Mesh，射线拾取更快且零精度损失！）
    const plotIds = Object.keys(TOWN_BUILDING_PLOT_MAP);
    for (const plotId of plotIds) {
      const meta = TOWN_BUILDING_PLOT_MAP[plotId];
      const cfg = PLOT_LAYOUT[plotId];
      const plotGroup = new THREE.Group();
      plotGroup.name = `plot_${plotId}`;
      plotGroup.position.set(cfg.x, cfg.y, cfg.z);
      plotGroup.rotation.y = cfg.rotY;
      plotGroup.userData = {
        buildingId: plotId,
        tab: meta.tab,
        clickable: true,
        noBake: true,
      };

      const visualSlot = new THREE.Group();
      visualSlot.name = `visual_${plotId}`;
      plotGroup.add(visualSlot);

      wg.add(plotGroup);
      this._plots.set(plotId, {
        id: plotId,
        group: plotGroup,
        visualSlot,
        stageKey: null,
        built: false,
        animHooks: {},
      });
    }

    const hitGeo = sharedGeo('town_merged_hitboxes_w4', () => {
      const ranges = [];
      const chunks = [];
      let totalVerts = 0;
      let triOffset = 0;
      for (const plotId of plotIds) {
        const cfg = PLOT_LAYOUT[plotId];
        const cg = new THREE.CylinderGeometry(cfg.hitR, cfg.hitR * 1.04, cfg.hitH, 8);
        cg.translate(0, cfg.hitH * 0.5, 0);
        cg.rotateY(cfg.rotY);
        cg.translate(cfg.x, cfg.y, cfg.z);
        const nonIdx = cg.toNonIndexed();
        cg.dispose();
        const posArr = nonIdx.attributes.position.array;
        const triCount = posArr.length / 9;
        ranges.push({ id: plotId, start: triOffset, end: triOffset + triCount });
        triOffset += triCount;
        totalVerts += posArr.length / 3;
        chunks.push(posArr);
        nonIdx.dispose();
      }
      const merged = new Float32Array(totalVerts * 3);
      let off = 0;
      for (const ch of chunks) { merged.set(ch, off); off += ch.length; }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(merged, 3));
      g.computeBoundingSphere();
      g.userData.hitRanges = ranges;
      return g;
    });
    this._hitRanges = hitGeo.userData.hitRanges;
    this._hitMesh = new THREE.Mesh(hitGeo, M.hitbox);
    this._hitMesh.name = 'town_merged_hitboxes';
    this._hitMesh.frustumCulled = false;
    wg.add(this._hitMesh);

    this._worldGroup = wg;
    this._root.add(wg);
    this._builtTheme = theme;
  }

  _applyAtmosphere(state = {}, snap = false) {
    const isDread = this.theme === 'dread';
    const wkId = state?.weekEvent?.id || '';
    const tod = state?.timeOfDay || this._overrideTimeOfDay || '';
    const palKey = isDread
      ? 'dread'
      : (SKY_PALETTES[wkId] ? wkId : (SKY_PALETTES[tod] ? tod : 'default'));
    const pal = SKY_PALETTES[palKey] || SKY_PALETTES.default;

    const dayPhase = (((Number(state?.day) || 1) - 1) % 7) / 7;
    const azShift = (dayPhase - 0.5) * 0.20;

    // 星界周天象 + 昼夜中庭生态奇观判定（0 额外 Mesh：白昼草坪彩蝶 / 暮夜闪烁流萤 / 魔城火星 / 圣光花瓣 / 奥术极光！）
    let weekSpec = 'butterflies';
    if (isDread || wkId === 'valor') weekSpec = 'ember';
    else if (wkId === 'archangel' || wkId === 'fortune') weekSpec = 'celestial';
    else if (wkId === 'arcane' || wkId === 'alchemy') weekSpec = 'arcane';
    else if (wkId === 'harvest') weekSpec = 'harvest';
    else if (palKey === 'dusk' || palKey === 'night') weekSpec = 'fireflies';
    this._weekSpectacle = weekSpec;

    const beamHex = weekSpec === 'arcane' ? 0xc084fc : (weekSpec === 'celestial' ? 0xfff3a8 : pal.sun);
    const beamOp = weekSpec === 'celestial' ? Math.min(0.46, pal.beamOp + 0.08)
      : (weekSpec === 'arcane' ? 0.34 : pal.beamOp);
    this._baseBeamOp = beamOp;

    const isWarmNight = isDread || palKey === 'dusk' || palKey === 'night' || palKey === 'arcane' || palKey === 'fortune';
    const isGolden = palKey === 'harvest' || palKey === 'valor' || palKey === 'alchemy';
    this._candleFlickerAllowed = isWarmNight || palKey === 'valor';
    const biome = !isDread ? (SCENARIO_BIOMES[this.scenario] || SCENARIO_BIOMES.classic) : null;
    let glowPoolInt = isWarmNight ? 0.92 : (isGolden ? 0.42 : 0.14);
    if (!isDread && this.scenario === 'ashen') glowPoolInt = Math.max(glowPoolInt, 0.34);
    const sunSpriteOp = isDread ? 0.85 : (palKey === 'night' ? 0.65 : 0.94);

    // 写入预分配目标大气状态（零 new Color / new Vector3 分配！）
    const g = this._atmoGoal;
    g.fog.setHex(pal.fog);
    g.skyTop.setHex(pal.top);
    g.skyHor.setHex(pal.hor);
    g.skySun.setHex(pal.sun);
    g.sunCol.setHex(pal.sunCol);
    g.hemiSky.setHex(pal.hemiSky);
    g.hemiGnd.setHex(pal.hemiGnd);
    g.fillCol.setHex(pal.fillCol);
    g.beamCol.setHex(beamHex);
    g.mistCol.setHex(pal.mistCol);
    g.cloudCol.setHex(pal.cloudCol);
    g.waterShallow.setHex(pal.waterShallow);
    g.waterDeep.setHex(pal.waterDeep);
    // 剧本生态山谷大气温和谐调（classic 无偏色；highland 清冽冰川、skirmish 暖金丰收、ashen 暮烟焦土对比王城绿洲！）
    if (biome && biome.skyBlend > 0) {
      const sb = biome.skyBlend;
      const cs = this._cScratch;
      if (biome.skyTop !== undefined) g.skyTop.lerp(cs.setHex(biome.skyTop), sb);
      if (biome.skyHor !== undefined) g.skyHor.lerp(cs.setHex(biome.skyHor), sb);
      if (biome.fog !== undefined) g.fog.lerp(cs.setHex(biome.fog), sb);
      if (biome.mistCol !== undefined) g.mistCol.lerp(cs.setHex(biome.mistCol), sb);
      if (biome.waterShallow !== undefined) g.waterShallow.lerp(cs.setHex(biome.waterShallow), sb);
      if (biome.waterDeep !== undefined) g.waterDeep.lerp(cs.setHex(biome.waterDeep), sb);
    }
    g.sunDir.set(pal.sunDir[0] + azShift, pal.sunDir[1], pal.sunDir[2]).normalize();
    g.sunInt = pal.sunInt;
    g.hemiInt = pal.hemiInt;
    g.fillInt = pal.fillInt;
    g.sunGlow = pal.sunGlow;
    g.beamOp = beamOp;
    g.mistOp = pal.mistOp;
    g.starOp = pal.starOp;
    g.winEmissive = pal.winEmissive;
    g.glowPoolInt = glowPoolInt;
    g.sunSpriteOp = sunSpriteOp;

    // 首次或显式 snap 时立即同步，否则平滑过渡昼夜/天象色彩与光照！
    if (snap || !this._atmoInitialized) {
      this._copyAtmo(this._atmoCur, g);
      this._atmoInitialized = true;
      this._atmoLerping = false;
      this._commitAtmoToScene(this._atmoCur);
    } else {
      this._atmoLerping = true;
    }

    // 动态更新星界周专属微粒色板（仅在奇观类型变化时更新一次，零每帧分配！）
    if (this._ambient?.moteCol && this._ambient.spectacleApplied !== weekSpec) {
      const mc = this._ambient.moteCol;
      const ms = this._ambient.moteSeed;
      for (let i = 0; i < this._ambient.moteCount; i++) {
        if (ms[i * 4] !== 3) continue;
        const v = (i % 3);
        if (weekSpec === 'celestial') {
          mc[i * 3] = 1.0; mc[i * 3 + 1] = v === 0 ? 0.96 : 0.88; mc[i * 3 + 2] = v === 0 ? 0.62 : 0.34;
        } else if (weekSpec === 'arcane') {
          mc[i * 3] = v === 1 ? 0.58 : 0.86; mc[i * 3 + 1] = v === 1 ? 0.78 : 0.52; mc[i * 3 + 2] = 1.0;
        } else if (weekSpec === 'harvest') {
          mc[i * 3] = 1.0; mc[i * 3 + 1] = v === 0 ? 0.74 : (v === 1 ? 0.52 : 0.84); mc[i * 3 + 2] = v === 2 ? 0.20 : 0.08;
        } else if (weekSpec === 'ember') {
          mc[i * 3] = 1.0; mc[i * 3 + 1] = v === 0 ? 0.56 : (v === 1 ? 0.34 : 0.74); mc[i * 3 + 2] = 0.12;
        } else if (weekSpec === 'fireflies') {
          // 暮色/星夜庭院流萤（暖金绿与琥珀黄柔和交错闪烁！）
          mc[i * 3] = v === 1 ? 0.84 : 1.0;
          mc[i * 3 + 1] = v === 2 ? 0.78 : (v === 1 ? 1.0 : 0.94);
          mc[i * 3 + 2] = v === 2 ? 0.26 : 0.38;
        } else {
          // 白昼草坪河岸灵动彩蝶（阳光帝王金、晨露浅蓝、花蜜象牙白交错！）
          mc[i * 3] = v === 1 ? 0.46 : 1.0;
          mc[i * 3 + 1] = v === 1 ? 0.86 : (v === 2 ? 0.96 : 0.86);
          mc[i * 3 + 2] = v === 1 ? 1.0 : (v === 2 ? 0.76 : 0.32);
        }
      }
      this._ambient.motePoints.geometry.attributes.color.needsUpdate = true;
      this._ambient.spectacleApplied = weekSpec;
    }
  }

  // 剧本生态山谷配色谐调（0 额外 Mesh、0 额外几何、GPU +0/+0！捕获魔城保持火山熔岩本色）
  _applyScenarioBiome(scenario) {
    const sc = normalizeScenario(scenario);
    this.scenario = sc;
    const key = `${this.theme}|${sc}`;
    if (this._appliedBiomeKey === key) return;
    this._appliedBiomeKey = key;

    const M = getTownMaterials(this.theme);
    const isDread = this.theme === 'dread';
    if (isDread) {
      M.terrain.color.setHex(0xffffff);
      M.massif.color.setHex(0xffffff);
      M.cliff.color.setHex(0x564650);
      M.foliage.color.setHex(0x8c2e24);
      M.oakFoliage.color.setHex(0x9c3c24);
      return;
    }

    const b = SCENARIO_BIOMES[sc] || SCENARIO_BIOMES.classic;
    M.terrain.color.setHex(b.terrain);
    M.massif.color.setHex(b.massif);
    M.cliff.color.setHex(b.cliff);
    M.foliage.color.setHex(b.foliage);
    M.oakFoliage.color.setHex(b.oakFoliage);

    const trees = this._trees;
    if (!trees) return;
    const col = this._cScratch;
    if (trees.pCanopies && trees.pines) {
      const [pr, pg, pb] = b.pineMul;
      const frost = b.pineFrost;
      for (let i = 0; i < trees.pines.length; i++) {
        const sh = trees.pines[i].shade;
        let r = sh * pr;
        let g = sh * pg;
        let bl = sh * pb;
        if (frost > 0) {
          // 北境霜松：交错霜蓝雪顶与深冰川松色（不触发 Bloom 过曝！）
          const f = frost * (0.45 + 0.55 * ((i * 7) % 5) * 0.25);
          r += (1.16 - r) * f;
          g += (1.24 - g) * f;
          bl += (1.32 - bl) * f;
        }
        col.setRGB(r, g, bl);
        trees.pCanopies.setColorAt(i, col);
      }
      if (trees.pCanopies.instanceColor) trees.pCanopies.instanceColor.needsUpdate = true;
    }
    if (trees.oCanopies && trees.oaks) {
      const [or0, og0, ob0] = b.oakBase;
      const [wr, wg, wb] = b.oakWarm;
      for (let i = 0; i < trees.oaks.length; i++) {
        const w = trees.oaks[i].warm;
        col.setRGB(or0 + w * wr, og0 + w * wg, ob0 + w * wb);
        trees.oCanopies.setColorAt(i, col);
      }
      if (trees.oCanopies.instanceColor) trees.oCanopies.instanceColor.needsUpdate = true;
    }
  }

  _copyAtmo(dst, src) {
    dst.fog.copy(src.fog); dst.skyTop.copy(src.skyTop); dst.skyHor.copy(src.skyHor);
    dst.skySun.copy(src.skySun); dst.sunCol.copy(src.sunCol); dst.hemiSky.copy(src.hemiSky);
    dst.hemiGnd.copy(src.hemiGnd); dst.fillCol.copy(src.fillCol); dst.beamCol.copy(src.beamCol);
    dst.mistCol.copy(src.mistCol); dst.cloudCol.copy(src.cloudCol);
    dst.waterShallow.copy(src.waterShallow); dst.waterDeep.copy(src.waterDeep);
    dst.sunDir.copy(src.sunDir);
    dst.sunInt = src.sunInt; dst.hemiInt = src.hemiInt; dst.fillInt = src.fillInt;
    dst.sunGlow = src.sunGlow; dst.beamOp = src.beamOp; dst.mistOp = src.mistOp;
    dst.starOp = src.starOp; dst.winEmissive = src.winEmissive;
    dst.glowPoolInt = src.glowPoolInt; dst.sunSpriteOp = src.sunSpriteOp;
  }

  _commitAtmoToScene(a) {
    this.scene.background.copy(a.fog);
    if (this.scene.fog) this.scene.fog.color.copy(a.fog);

    if (this._skyMat) {
      this._skyMat.uniforms.topColor.value.copy(a.skyTop);
      this._skyMat.uniforms.horizonColor.value.copy(a.skyHor);
      this._skyMat.uniforms.sunColor.value.copy(a.skySun);
      this._skyMat.uniforms.sunDir.value.copy(a.sunDir);
      this._skyMat.uniforms.sunGlow.value = a.sunGlow;
    }
    if (this._sunLight) {
      this._sunLight.position.set(a.sunDir.x * 38, Math.max(15, a.sunDir.y * 38), a.sunDir.z * 32);
      this._sunLight.color.copy(a.sunCol);
      this._sunLight.intensity = a.sunInt;
    }
    if (this._hemiLight) {
      this._hemiLight.color.copy(a.hemiSky);
      this._hemiLight.groundColor.copy(a.hemiGnd);
      this._hemiLight.intensity = a.hemiInt;
    }
    if (this._fillLight) {
      this._fillLight.color.copy(a.fillCol);
      this._fillLight.intensity = a.fillInt;
    }
    if (this._sunSprite) {
      this._sunSprite.position.set(a.sunDir.x * 68, Math.max(20, a.sunDir.y * 46), -78);
      this._sunSprite.material.color.copy(a.skySun);
      this._sunSprite.material.opacity = a.sunSpriteOp;
    }
    if (this._sunbeamMat) {
      this._sunbeamMat.uniforms.uColor.value.copy(a.beamCol);
      this._sunbeamMat.uniforms.uOpacity.value = a.beamOp;
      if (this._sunbeamMesh) this._sunbeamMesh.visible = a.beamOp > 0.02;
    }
    if (this._mistMat) {
      this._mistMat.uniforms.uColor.value.copy(a.mistCol);
      this._mistMat.uniforms.uOpacity.value = a.mistOp;
    }
    if (this._starMat) {
      this._starMat.opacity = a.starOp;
      if (this._starPoints) this._starPoints.visible = a.starOp > 0.02;
    }
    if (this._waterMat && this._waterMat.uniforms?.uFogColor) {
      this._waterMat.uniforms.uSunDir.value.copy(a.sunDir);
      this._waterMat.uniforms.uSunColor.value.copy(a.sunCol);
      this._waterMat.uniforms.uSkyColor.value.copy(a.skyHor);
      this._waterMat.uniforms.uFogColor.value.copy(a.fog);
      this._waterMat.uniforms.uShallowCol.value.copy(a.waterShallow);
      this._waterMat.uniforms.uDeepCol.value.copy(a.waterDeep);
    }
    const M = getTownMaterials(this.theme);
    M.windowGlow.emissiveIntensity = a.winEmissive;
    if (M.glowVC) M.glowVC.color.setScalar(clamp(0.70 + a.winEmissive * 0.16, 0.74, 1.18));
    M.cloud.color.copy(a.cloudCol);
    if (this._ambient?.glowPoolMat) {
      this._ambient.glowPoolMat.uniforms.uIntensity.value = a.glowPoolInt;
      if (this._ambient.glowPoolMat.uniforms.uFlicker) {
        this._ambient.glowPoolMat.uniforms.uFlicker.value = (this._candleFlickerAllowed && !this._isPerfLow) ? 1.0 : 0.0;
      }
    }
  }

  _stepAtmosphere(d) {
    if (!this._atmoLerping) return;
    const k = 1 - Math.exp(-d * 7.5);
    const c = this._atmoCur;
    const g = this._atmoGoal;
    c.fog.lerp(g.fog, k); c.skyTop.lerp(g.skyTop, k); c.skyHor.lerp(g.skyHor, k);
    c.skySun.lerp(g.skySun, k); c.sunCol.lerp(g.sunCol, k); c.hemiSky.lerp(g.hemiSky, k);
    c.hemiGnd.lerp(g.hemiGnd, k); c.fillCol.lerp(g.fillCol, k); c.beamCol.lerp(g.beamCol, k);
    c.mistCol.lerp(g.mistCol, k); c.cloudCol.lerp(g.cloudCol, k);
    c.waterShallow.lerp(g.waterShallow, k); c.waterDeep.lerp(g.waterDeep, k);
    c.sunDir.lerp(g.sunDir, k).normalize();
    c.sunInt += (g.sunInt - c.sunInt) * k;
    c.hemiInt += (g.hemiInt - c.hemiInt) * k;
    c.fillInt += (g.fillInt - c.fillInt) * k;
    c.sunGlow += (g.sunGlow - c.sunGlow) * k;
    c.beamOp += (g.beamOp - c.beamOp) * k;
    c.mistOp += (g.mistOp - c.mistOp) * k;
    c.starOp += (g.starOp - c.starOp) * k;
    c.winEmissive += (g.winEmissive - c.winEmissive) * k;
    c.glowPoolInt += (g.glowPoolInt - c.glowPoolInt) * k;
    c.sunSpriteOp += (g.sunSpriteOp - c.sunSpriteOp) * k;

    const diff =
      Math.abs(c.skyTop.r - g.skyTop.r) + Math.abs(c.skyHor.r - g.skyHor.r) +
      Math.abs(c.beamCol.r - g.beamCol.r) + Math.abs(c.beamCol.b - g.beamCol.b) +
      Math.abs(c.sunInt - g.sunInt) + Math.abs(c.glowPoolInt - g.glowPoolInt) +
      Math.abs(c.starOp - g.starOp) + Math.abs(c.sunDir.x - g.sunDir.x);
    if (diff < 0.004) {
      this._copyAtmo(c, g);
      this._atmoLerping = false;
    }
    this._commitAtmoToScene(c);
  }

  _computePlotStage(plotId, state) {
    const b = state?.buildings || {};
    switch (plotId) {
      case 'citadel': {
        const fortLv = b.castle_keep ? 2 : (b.citadel ? 1 : 0);
        const hallLv = b.capitol ? 2 : (b.city_hall ? 1 : 0);
        return { built: true, stageKey: `f${fortLv}_h${hallLv}` };
      }
      case 'barracks': {
        const elite = !!state?.barracksUpgraded;
        return { built: true, stageKey: elite ? 'elite' : 'base' };
      }
      case 'tavern':
        return { built: !!b.tavern, stageKey: b.tavern ? 'built' : 'unbuilt' };
      case 'stables_town':
        return { built: !!b.stables_town, stageKey: b.stables_town ? 'built' : 'unbuilt' };
      case 'mage_guild_2': {
        const lv = b.mage_guild_3 ? 3 : (b.mage_guild_2 ? 2 : ((Number(b.mage_guild) || 0) >= 1 || b.mage_guild_1 ? 1 : 0));
        return { built: lv >= 1, stageKey: lv >= 1 ? `lv${lv}` : 'unbuilt' };
      }
      case 'blacksmith': {
        if (!b.blacksmith) return { built: false, stageKey: 'unbuilt' };
        const wm = state?.warMachines || {};
        const wmKey = `${wm.ballista ? 1 : 0}${wm.tent ? 1 : 0}${(wm.ammo_cart || wm.cart) ? 1 : 0}`;
        return { built: true, stageKey: `built_${wmKey}` };
      }
      case 'marketplace':
        return { built: !!b.marketplace, stageKey: b.marketplace ? 'built' : 'unbuilt' };
      case 'grail_shrine': {
        const hasGrail = !!(b.grail_shrine || state?.grail);
        return { built: hasGrail, stageKey: hasGrail ? 'built' : 'unbuilt' };
      }
      default:
        return { built: false, stageKey: 'unbuilt' };
    }
  }

  _syncPlots(state) {
    const M = getTownMaterials(this.theme);
    for (const [plotId, slot] of this._plots) {
      const { built, stageKey } = this._computePlotStage(plotId, state);
      slot.built = built;
      if (slot.stageKey === stageKey) continue;

      if (slot.visualSlot.children.length > 0) {
        disposeObject3D(slot.visualSlot);
        slot.visualSlot.clear();
      }

      let res;
      if (!built && plotId !== 'citadel' && plotId !== 'barracks') {
        res = buildUnbuiltPlot(plotId, this.theme, M);
      } else if (plotId === 'citadel') {
        res = buildCitadelPlot(stageKey, this.theme, M);
      } else if (plotId === 'barracks') {
        res = buildBarracksPlot(stageKey === 'elite', this.theme, M);
      } else if (plotId === 'tavern') {
        res = buildTavernPlot(this.theme, M);
      } else if (plotId === 'stables_town') {
        res = buildStablesPlot(this.theme, M);
      } else if (plotId === 'mage_guild_2') {
        const lv = Number(stageKey.replace('lv', '')) || 1;
        res = buildMageGuildPlot(lv, this.theme, M);
      } else if (plotId === 'blacksmith') {
        const wmKey = stageKey.startsWith('built_') ? stageKey.slice(6) : '000';
        res = buildBlacksmithPlot(wmKey, this.theme, M);
      } else if (plotId === 'marketplace') {
        res = buildMarketplacePlot(this.theme, M);
      } else if (plotId === 'grail_shrine') {
        res = buildGrailShrinePlot(this.theme, M);
      } else {
        res = buildUnbuiltPlot(plotId, this.theme, M);
      }

      slot.visualSlot.add(res.group);
      slot.visualSlot.position.y = 0;
      slot.visualSlot.scale.set(1, 1, 1);
      slot.animHooks = res.animHooks || {};
      slot.stageKey = stageKey;
    }

    // 预构建有动画槽位的稠密数组（消除 update(dt) 每帧 MapIterator 分配！）
    this._animHooksList.length = 0;
    for (const slot of this._plots.values()) {
      const h = slot.animHooks;
      if (h && (h.beacon || h.orb || h.rings || h.beamMat || h.halo || h.furnaceCore)) {
        this._animHooksList.push(h);
      }
    }

    // 同步外城防卫幕墙与桥头瓮城门楼演进（Base=0 -> Citadel=1 -> Castle Keep=2）
    const b = state?.buildings || {};
    const fortLv = b.castle_keep ? 2 : (b.citadel ? 1 : 0);
    if (this._fortSlot && this._fortLvBuilt !== fortLv) {
      if (this._fortSlot.children.length > 0) {
        disposeObject3D(this._fortSlot);
        this._fortSlot.clear();
      }
      if (fortLv > 0) {
        this._fortSlot.add(buildOuterFortificationGroup(fortLv, this.theme, M));
      }
      this._fortLvBuilt = fortLv;
    }

    // 同步庆典周中庭彩旗花环显隐
    if (this._ambient?.buntingMesh) {
      const wkId = state?.weekEvent?.id || '';
      const isFestive = this.theme !== 'dread' && (
        wkId === 'archangel' || wkId === 'harvest' || wkId === 'fortune' ||
        wkId === 'griffin' || wkId === 'valor' || wkId === 'conscript'
      );
      this._ambient.buntingMesh.visible = isFestive;
    }

    // 同步零点光源温暖光晕池矩阵（仅点亮已建成建筑的灯火/熔炉/奥术灵球/圣杯心光！）
    if (this._ambient?.glowPoolMesh) {
      const defs = this._ambient.glowPoolDefs;
      const mageLv = b.mage_guild_3 ? 3 : (b.mage_guild_2 ? 2 : ((Number(b.mage_guild) || 0) >= 1 || b.mage_guild_1 ? 1 : 0));
      const hasGrail = !!(b.grail_shrine || state?.grail);
      const dummy = this._dummy;
      for (let i = 0; i < defs.length; i++) {
        const gd = defs[i];
        let show = true;
        let gx = gd.x;
        let gy = gd.y;
        let gz = gd.z;
        let gr = gd.r;
        if (gd.need === 'fort') {
          show = fortLv >= 1;
          if (fortLv === 1 && (i === 8 || i === 9)) {
            gx = i === 8 ? -1.98 : 1.98;
            gy = 4.48;
            gz = 6.71;
          }
        }
        else if (gd.need === 'tavern') show = !!b.tavern;
        else if (gd.need === 'blacksmith') show = !!b.blacksmith;
        else if (gd.need === 'grail_shrine') show = hasGrail;
        else if (gd.need === 'dread_only') show = this.theme === 'dread';
        else if (gd.need === 'mage') {
          show = mageLv >= 1;
          gy = mageLv >= 3 ? 14.35 : (mageLv === 2 ? 12.15 : 10.65);
          gr = mageLv >= 3 ? 3.20 : (mageLv === 2 ? 2.45 : 1.85);
        }
        dummy.position.set(gx, show ? gy : -90, gz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(show ? gr : 0.001);
        dummy.updateMatrix();
        this._ambient.glowPoolMesh.setMatrixAt(i, dummy.matrix);
      }
      this._ambient.glowPoolMesh.instanceMatrix.needsUpdate = true;
    }

    // 同步皇家战旗动态挂点与显隐（严格贴合当前 fortLv / hallLv / elite 尖塔旗杆，Day 1 零悬空旗！）
    if (this._ambient?.bannerMesh && this._ambient.bannerState) {
      const hallLv = b.capitol ? 2 : (b.city_hall ? 1 : 0);
      const elite = !!state?.barracksUpgraded;
      const frontY = 10.07 + fortLv * 0.67;
      const mainY = hallLv >= 2
        ? (14.05 + fortLv * 1.0)
        : (12.33 + fortLv * 1.48);
      const specs = [
        [-2.50, frontY, -3.60, 0.90, true],
        [ 2.50, frontY, -3.60, 0.90, true],
        [-4.40,   9.10, -4.45, 0.78, fortLv >= 1],
        [ 4.40,   9.10, -4.45, 0.78, fortLv >= 1],
        [-10.24,  7.12, -1.19, 0.84, elite],
        [-2.42,   7.45,  6.35, 0.84, fortLv >= 2],
        [ 2.42,   7.45,  6.35, 0.84, fortLv >= 2],
        [ 0.00,  mainY, -5.55, 1.02, true],
      ];
      const bsArr = this._ambient.bannerState;
      const dum = this._dummy;
      for (let i = 0; i < specs.length; i++) {
        const [bx, by, bz, bsc, vis] = specs[i];
        const bs = bsArr[i];
        bs.x = bx; bs.y = by; bs.z = bz; bs.sc = bsc; bs.vis = vis;
        dum.position.set(vis ? bx : 0, vis ? by : -60, vis ? bz : 0);
        dum.rotation.set(0, vis ? 0.18 : 0, 0);
        dum.scale.setScalar(vis ? bsc : 0.001);
        dum.updateMatrix();
        this._ambient.bannerMesh.setMatrixAt(i, dum.matrix);
      }
      this._ambient.bannerMesh.instanceMatrix.needsUpdate = true;
    }

    // 同步驻城英雄仪仗与动态英雄纹章旗色
    if (this._heroPresence) {
      const hero = state?.hero || null;
      this._heroPresence.group.visible = !!hero;
      if (hero) {
        const hKey = `${hero.id || ''}|${hero.cls || hero.class || ''}|${hero.name || ''}|${this.theme}`;
        if (this._heroPresence.lastHeroKey !== hKey) {
          const hex = resolveHeroBannerColor(hero, this.theme === 'dread');
          this._heroPresence.bannerMat.color.setHex(hex);
          this._heroPresence.bannerMat.emissive.setHex(hex);
          this._heroPresence.bannerMat.emissiveIntensity = 0.24;
          this._heroPresence.lastHeroKey = hKey;
        }
      }
    }

    // 预同步动态卫兵激活数、风向标显隐与禁用微粒隐藏（移出每帧热循环，压低 update(dt) 至 <0.25ms！）
    const amb = this._ambient;
    if (amb) {
      const dummy = this._dummy;
      if (amb.guardMesh) {
        let garrisonTotal = 0;
        const garr = state?.garrison;
        if (Array.isArray(garr)) {
          for (let g = 0; g < garr.length; g++) garrisonTotal += (garr[g]?.count || 0);
        }
        const hArmy = state?.hero?.army;
        if (Array.isArray(hArmy)) {
          for (let g = 0; g < hArmy.length; g++) garrisonTotal += Math.floor((hArmy[g]?.count || 0) * 0.5);
        }
        if (b.citadel) garrisonTotal += 16;
        if (b.castle_keep) garrisonTotal += 26;
        if (state?.barracksUpgraded) garrisonTotal += 12;

        let activeCount = 0;
        for (let i = 0; i < amb.guardPosts.length; i++) {
          const gp = amb.guardPosts[i];
          const gl = amb.guardLive[i];
          const useKeep = fortLv >= 2 && gp.keepX !== undefined;
          gl.x = useKeep ? gp.keepX : gp.x;
          gl.y = useKeep ? gp.keepY : gp.y;
          gl.z = useKeep ? gp.keepZ : gp.z;
          gl.ry = gp.ry;
          if (garrisonTotal >= gp.minCount) {
            activeCount++;
            dummy.position.set(gl.x, gl.y, gl.z);
            dummy.rotation.set(0, gl.ry, 0);
            dummy.scale.setScalar(1.0);
          } else {
            dummy.position.set(0, -60, 0);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.setScalar(0.001);
          }
          dummy.updateMatrix();
          amb.guardMesh.setMatrixAt(i, dummy.matrix);
        }
        amb.activeGuards = activeCount;
        amb.guardMesh.instanceMatrix.needsUpdate = true;
      }

      if (amb.vaneMesh) {
        for (let i = 0; i < amb.vaneAnchors.length; i++) {
          const va = amb.vaneAnchors[i];
          const show = !va.need || !!b[va.need];
          amb.vaneVisible[i] = show ? 1 : 0;
          dummy.position.set(va.x, show ? va.y : -60, va.z);
          dummy.rotation.set(0, i * 0.8, 0);
          dummy.scale.setScalar(show ? 1.0 : 0.001);
          dummy.updateMatrix();
          amb.vaneMesh.setMatrixAt(i, dummy.matrix);
        }
        amb.vaneMesh.instanceMatrix.needsUpdate = true;
      }

      if (amb.motePos && amb.moteSeed) {
        this._hasSmith = !!b.blacksmith;
        this._hasTavern = !!b.tavern;
        this._hasGrail = !!(b.grail_shrine || state?.grail);
        const hasSmith = this._hasSmith;
        const hasTavern = this._hasTavern;
        const hasGrail = this._hasGrail;
        const maskKey = `${hasSmith ? 1 : 0}${hasTavern ? 1 : 0}${hasGrail ? 1 : 0}`;
        if (amb.moteMaskKey !== maskKey) {
          amb.moteMaskKey = maskKey;
          const mp = amb.motePos;
          const ms = amb.moteSeed;
          for (let i = 0; i < amb.moteCount; i++) {
            const k = ms[i * 4];
            if ((k === 1 && !hasSmith) || (k === 2 && !hasTavern) || (k === 4 && !hasGrail)) {
              mp[i * 3 + 1] = -60;
            }
          }
          amb.motePosAttr.needsUpdate = true;
        }
      }
    }
  }

  playBuildEffect(buildingId) {
    if (!this.active || !buildingId) return false;
    this._triggerBuildAnimation(buildingId);
    return !!this._buildAnim;
  }

  _triggerBuildAnimation(rawId) {
    const plotId = PLOT_ALIAS_MAP[rawId] || rawId;
    const slot = this._plots.get(plotId);
    if (!slot) return;
    const cfg = PLOT_LAYOUT[plotId];

    this._buildAnim = { plotId, t: 0, dur: 0.85 };
    slot.visualSlot.scale.set(0.86, 0.08, 0.86);
    slot.visualSlot.position.y = -0.42;

    if (this._shockwave && this._shockwaveMat) {
      this._shockwave.position.set(cfg.x, cfg.y + 0.36, cfg.z);
      this._shockwave.scale.setScalar(0.85);
      this._shockwaveMat.uniforms.uColor.value.setHex(
        plotId === 'grail_shrine' ? 0xfff3a8 : (plotId === 'mage_guild_2' ? 0x93c5fd : 0xfde047)
      );
      this._shockwaveMat.uniforms.uOpacity.value = 1.0;
      this._shockwave.visible = true;
    }

    if (this._burstPoints && this._burstPos && this._burstVel) {
      const N = this._burstPos.length / 3;
      const rnd = seededRnd(Math.floor(this._time * 1000) + 73);
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2;
        if (i < 44) {
          // 径向金尘冲击波爆发
          const rad = cfg.ringR * (0.25 + rnd() * 0.65);
          this._burstPos[i * 3]     = cfg.x + Math.cos(a) * rad;
          this._burstPos[i * 3 + 1] = cfg.y + 0.3 + rnd() * 1.4;
          this._burstPos[i * 3 + 2] = cfg.z + Math.sin(a) * rad;
          const spd = 1.8 + rnd() * 2.9;
          this._burstVel[i * 3]     = Math.cos(a) * spd;
          this._burstVel[i * 3 + 1] = 3.2 + rnd() * 4.4;
          this._burstVel[i * 3 + 2] = Math.sin(a) * spd;
        } else {
          // 1.0s 螺旋升腾鎏金光柱星芒（环绕新建建筑扶摇直上！）
          const rad = cfg.ringR * (0.20 + rnd() * 0.45);
          this._burstPos[i * 3]     = cfg.x + Math.cos(a) * rad;
          this._burstPos[i * 3 + 1] = cfg.y + 0.25 + rnd() * 2.4;
          this._burstPos[i * 3 + 2] = cfg.z + Math.sin(a) * rad;
          this._burstVel[i * 3]     = -Math.sin(a) * (0.9 + rnd() * 0.8);
          this._burstVel[i * 3 + 1] = 4.2 + rnd() * 3.2;
          this._burstVel[i * 3 + 2] =  Math.cos(a) * (0.9 + rnd() * 0.8);
        }
      }
      this._burstPoints.geometry.attributes.position.needsUpdate = true;
      this._burstMat.opacity = 0.98;
      this._burstPoints.visible = true;
      this._burstLife = 1.15;
    }

    const bDist = Math.max(13.6, cfg.anchorY * 2.45);
    this._focusPos.set(cfg.x * 0.72 + (cfg.x >= 0 ? 1.5 : -1.5), cfg.y + cfg.anchorY * 0.88 + 2.2, cfg.z + bDist);
    this._focusTgt.set(cfg.x, cfg.y + cfg.anchorY * 0.54, cfg.z);
    this._focusOverrideTimer = 1.85;
  }

  _buildPlotPayload(plotId) {
    const slot = this._plots.get(plotId);
    const meta = TOWN_BUILDING_PLOT_MAP[plotId];
    if (!slot || !meta) return null;
    const isEn = getLang() === 'en';
    const b = this._lastState?.buildings || {};
    let name = isEn ? meta.labelEn : meta.labelZh;
    let subtitle = '';
    let hint = '';

    if (plotId === 'citadel') {
      const keepName = b.castle_keep
        ? (isEn ? 'Grand Castle Keep' : '皇家巨城')
        : (b.citadel ? (isEn ? 'Fortified Citadel' : '内城堡垒') : (isEn ? 'Town Keep' : '王国主堡'));
      const hallName = b.capitol
        ? (isEn ? 'Grand Capitol' : '皇家皇宫')
        : (b.city_hall ? (isEn ? 'City Hall' : '议会大厅') : '');
      name = hallName ? `${keepName} · ${hallName}` : keepName;
      subtitle = isEn
        ? (b.capitol ? '+1500 Gold/day · Peak Fortification' : 'Click to upgrade Hall & Fortifications')
        : (b.capitol ? '每日金币 +1500 · 帝国中枢已建成' : '点击进入市政厅建设与城防升级');
      hint = isEn ? 'Click to Manage Town' : '点击进入建设';
    } else if (plotId === 'barracks') {
      const elite = !!this._lastState?.barracksUpgraded;
      name = elite
        ? (isEn ? 'Elite Royal Barracks ★' : '精锐禁卫军兵营 ★')
        : (isEn ? 'Royal Barracks' : '皇家兵营');
      subtitle = elite
        ? (isEn ? 'Recruit Elite Upgraded Troops' : '已进阶：可招募全部精锐禁卫兵种')
        : (isEn ? 'Recruit Kingdom Troops or Upgrade' : '招募王国军团或升级精锐兵营');
      hint = isEn ? 'Click to Recruit' : '点击招募部队';
    } else if (plotId === 'mage_guild_2') {
      const lv = b.mage_guild_3 ? 3 : (b.mage_guild_2 ? 2 : 0);
      if (lv === 3) {
        name = isEn ? 'Mage Guild III · Observatory' : '魔法塔 III · 星界观星台';
        subtitle = isEn ? 'Tier-3 Forbidden Spells & Dimension Door' : '已解锁 3 阶禁咒与次元之门';
      } else if (lv === 2) {
        name = isEn ? 'Mage Guild II' : '魔法塔 II 级';
        subtitle = isEn ? 'Tier-2 Spells & Town Portal · Upgrade to Lv.3' : '已解锁 2 阶法术与回城术 · 可升级 III 级';
      } else {
        name = isEn ? 'Empty Plot · Mage Guild' : '空地 · 魔法高塔';
        const cost = TOWN_BUILDINGS.mage_guild_2?.cost;
        subtitle = isEn
          ? `Build for ${cost?.gold || 1500}G / ${cost?.wood || 6}W / ${cost?.ore || 6}O`
          : `造价：${cost?.gold || 1500}金 ${cost?.wood || 6}木 ${cost?.ore || 6}矿`;
      }
      hint = lv >= 2 ? (isEn ? 'Click to Open Spell Shrine' : '点击进入魔法圣殿') : (isEn ? 'Click to Build' : '点击建造');
    } else if (plotId === 'grail_shrine') {
      if (slot.built) {
        name = isEn ? 'Grail Sanctuary ✦' : '圣杯神殿 ✦';
        subtitle = isEn ? '+2500 Gold/day · 2× Growth · Archangels' : '每日+2500金 · 产量翻倍 · 解锁圣殿天使';
        hint = isEn ? 'Click to Recruit Angels' : '点击招募圣殿天使';
      } else {
        name = isEn ? 'Sacred Peak · Grail Sanctuary' : '圣峰空地 · 圣杯神殿';
        subtitle = isEn ? 'Requires the Legendary Grail Relic' : '寻获传说圣杯后可在此敕建奇迹神殿';
        hint = isEn ? 'Click to View Requirements' : '点击查看圣杯条件';
      }
    } else {
      const def = TOWN_BUILDINGS[plotId];
      if (slot.built) {
        name = isEn ? meta.labelEn : (def?.name || meta.labelZh);
        subtitle = isEn
          ? (plotId === 'tavern' ? 'Hire Lieutenants & Hear Rumors'
            : plotId === 'marketplace' ? 'Trade Resources & Buy Artifacts'
            : plotId === 'blacksmith' ? 'Forge Relics & Buy War Machines'
            : '+2 Daily Hero Movement & Caravan')
          : (def?.desc || meta.labelZh);
        hint = isEn ? 'Click to Enter' : '点击进入';
      } else {
        name = isEn ? `Empty Plot · ${meta.labelEn}` : `空地 · ${def?.name || meta.labelZh}`;
        const c = def?.cost || {};
        subtitle = isEn
          ? `Build: ${c.gold || 0}G ${c.wood ? `/ ${c.wood}W ` : ''}${c.ore ? `/ ${c.ore}O` : ''}`.trim()
          : `造价：${c.gold || 0}金${c.wood ? ` ${c.wood}木` : ''}${c.ore ? ` ${c.ore}矿` : ''}`;
        hint = isEn ? 'Click to Build' : '点击建造';
      }
    }

    const cfg = PLOT_LAYOUT[plotId];
    this._vScratch.set(cfg.x, cfg.y + cfg.anchorY, cfg.z).project(this.camera);
    const sx = clamp(this._vScratch.x * 0.5 + 0.5, 0.08, 0.92);
    const sy = clamp(-this._vScratch.y * 0.5 + 0.5, 0.12, 0.78);

    const out = this._hoverInfoOut;
    out.id = plotId;
    out.tab = meta.tab;
    out.built = slot.built;
    out.stage = slot.stageKey || '';
    out.lang = isEn ? 'en' : 'zh';
    out.name = name;
    out.subtitle = subtitle;
    out.hint = hint;
    out.screenPos.x = sx;
    out.screenPos.y = sy;
    this._lastLang = out.lang;
    return out;
  }

  open(state, opts = {}) {
    this.active = true;
    this.theme = opts.castleTheme === 'dread' ? 'dread' : 'royal';
    this.scenario = normalizeScenario(opts.scenario ?? state?.scenario ?? this.scenario);
    this._overrideTimeOfDay = opts.timeOfDay || null;
    this._onSelect = typeof opts.onSelectBuilding === 'function' ? opts.onSelectBuilding : null;
    this._onHover = typeof opts.onHoverBuilding === 'function' ? opts.onHoverBuilding : null;
    this.hoveredId = null;
    this._previewHighlightId = null;
    this._parallaxTargetX = 0;
    this._parallaxTargetY = 0;
    this._parallaxX = 0;
    this._parallaxY = 0;
    this._dragYawGoal = 0;
    this._dragYawCur = 0;
    this._dragPitchGoal = 0;
    this._dragPitchCur = 0;
    this._zoomGoal = 1.0;
    this._zoomCur = 1.0;
    this._focusOverrideTimer = 0;
    this._domPollTimer = 0;
    this._frameTick = 0;
    this._orbitTime = 0;

    this._buildWorldForTheme(this.theme);
    this.syncState(state || {}, { instant: true, scenario: this.scenario });

    const preset = opts.cameraPreset || 'overview';
    this.setCameraPreset(preset);
    if (typeof opts.drawerOpen === 'boolean') {
      this._drawerOffsetOverride = opts.drawerOpen;
    }
    this._drawerOffsetGoal = this._detectDrawerOpen() ? 1.0 : 0.0;
    this._drawerOffsetCur = this._drawerOffsetGoal;

    const isSmokeUrl = typeof location !== 'undefined' && /[?&]smoke=/.test(location.search || '');
    const runSweep = !opts.instant && !isSmokeUrl && preset === 'overview';
    if (runSweep) {
      this._entrySweep = { t: 0, dur: 0.60 };
      this._camPosCur.copy(this._entryStartPos);
      this._camTgtCur.copy(this._entryStartTgt);
    } else {
      this._entrySweep = null;
      this._camPosCur.copy(this._camPosGoal);
      this._camTgtCur.copy(this._camTgtGoal);
      this._applyDrawerSafeOffset(this._camPosCur, this._camTgtCur, this._drawerOffsetCur);
    }
    this.camera.position.copy(this._camPosCur);
    this.camera.lookAt(this._camTgtCur);
    this._lastCamX = NaN;
    if (this._hoverRing) this._hoverRing.visible = false;
    if (this._hoverBeacon) this._hoverBeacon.visible = false;
    return this;
  }

  syncState(state, opts = {}) {
    this._lastState = state || {};
    this._justBuiltId = opts?.justBuiltId || null;
    const prevTheme = this.theme;
    const prevScenario = this.scenario;
    if (opts?.castleTheme && (opts.castleTheme === 'royal' || opts.castleTheme === 'dread') && opts.castleTheme !== this.theme) {
      this.theme = opts.castleTheme;
    }
    if (opts && 'scenario' in opts && opts.scenario) {
      this.scenario = normalizeScenario(opts.scenario);
    } else if (state?.scenario) {
      this.scenario = normalizeScenario(state.scenario);
    }
    if (opts && 'timeOfDay' in opts) {
      this._overrideTimeOfDay = opts.timeOfDay || null;
    }
    this._buildWorldForTheme(this.theme);
    this._applyScenarioBiome(this.scenario);
    const snapAtmo = !!opts?.instant || prevTheme !== this.theme || prevScenario !== this.scenario;
    this._applyAtmosphere(this._lastState, snapAtmo);
    this._syncPlots(this._lastState);
    this._syncPerfLowMode(true);

    if (this._justBuiltId) {
      this._triggerBuildAnimation(this._justBuiltId);
    }
  }

  // 右侧抽屉安全区构图控制（传 true/false 强制指定，传 null/undefined 自动侦测 #town-drawer 与视口宽度！）
  setDrawerOffset(isDrawerOpen = null) {
    this._drawerOffsetOverride = (typeof isDrawerOpen === 'boolean') ? isDrawerOpen : null;
    this._drawerOffsetGoal = this._detectDrawerOpen() ? 1.0 : 0.0;
    return this._drawerOffsetGoal > 0.5;
  }

  _detectDrawerOpen() {
    if (this._drawerOffsetOverride !== null) return this._drawerOffsetOverride;
    if (typeof document === 'undefined' || typeof window === 'undefined') return false;
    if (window.innerWidth < 900) return false;
    if (document.body?.classList?.contains('town-showcase')) return false;
    const dr = document.getElementById('town-drawer');
    if (!dr || dr.style?.display === 'none') return false;
    return !dr.classList.contains('is-collapsed') && dr.offsetWidth > 80;
  }

  // 在相机空间应用竖屏/超宽屏自适应景深 + 右侧抽屉安全区平滑偏移（桌面 16:9 / 16:10 完全零变动、零堆分配！）
  _applyDrawerSafeOffset(posVec, tgtVec, factor) {
    if (this._aspectDistMul !== 1.0) {
      tgtVec.y += this._aspectTgtYOff;
      const m = this._aspectDistMul;
      posVec.x = tgtVec.x + (posVec.x - tgtVec.x) * m;
      posVec.y = clamp(tgtVec.y + (posVec.y - tgtVec.y) * m, 4.2, 24.0);
      posVec.z = tgtVec.z + (posVec.z - tgtVec.z) * m;
    }
    if (factor <= 0.001) return;
    this._vFwd.subVectors(tgtVec, posVec);
    const dist = this._vFwd.length();
    if (dist < 0.1) return;
    this._vFwd.multiplyScalar(1 / dist);
    this._vRight.crossVectors(this._vFwd, this._vWorldUp);
    const rLen = this._vRight.length();
    if (rLen < 0.001) return;
    this._vRight.multiplyScalar(1 / rLen);

    const halfH = dist * Math.tan((this.camera?.fov || 40) * 0.008726646);
    const halfW = halfH * (this.camera?.aspect || (16 / 9));
    const isClose = this._focusOverrideTimer > 0 || (this.camPreset !== 'overview' && this.camPreset !== 'orbit');
    const shiftX = halfW * (isClose ? 0.32 : 0.14) * factor;
    const shiftY = -halfH * (isClose ? 0.07 : 0.04) * factor;

    posVec.addScaledVector(this._vRight, shiftX);
    tgtVec.addScaledVector(this._vRight, shiftX);
    posVec.y += shiftY;
    tgtVec.y += shiftY;
  }

  _syncAspectFraming(aspect) {
    const a = clamp(Number(aspect) || (16 / 9), 0.35, 3.2);
    let fov = 40.0;
    let distMul = 1.0;
    let tgtYOff = 0.0;
    if (a < 1.25) {
      // 竖屏手机/窄屏（如 390×844 aspect=0.46）：平滑增广垂直视角并柔和拉远，使主城双塔门楼、中央喷泉与两翼建筑群完整入画！
      const t = clamp((1.25 - a) / 0.80, 0, 1);
      fov = 40.0 + 16.0 * t;
      distMul = 1.0 + 0.40 * t;
      tgtYOff = -2.20 * t;
    } else if (a > 2.05) {
      // 超宽/手机横屏矮视口（如 844×390 aspect=2.16）：微扩视角防主城金穹顶与魔法塔纵切！
      const u = clamp((a - 2.05) / 0.60, 0, 1);
      fov = 40.0 + 4.0 * u;
      distMul = 1.0 + 0.06 * u;
    }
    this._aspectDistMul = distMul;
    this._aspectTgtYOff = tgtYOff;
    if (this.camera) {
      this.camera.aspect = a;
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  // perf-low 超轻量疾速通道：粒子减半 + 关闭次要装饰树/非核心屋顶阴影（低画质 <= 6 阴影，保留全 8 建筑/英雄/水面/拾取！）
  _syncPerfLowMode(force = false) {
    const isLow = typeof document !== 'undefined' && !!document.body?.classList?.contains('perf-low');
    if (!force && isLow === this._isPerfLow) return;
    this._isPerfLow = isLow;

    if (this._ambient?.motePoints?.geometry) {
      const targetCount = isLow ? Math.floor(this._ambient.moteCount * 0.5) : this._ambient.moteCount;
      this._ambient.motePoints.geometry.setDrawRange(0, targetCount);
    }
    if (this._ambient?.glowPoolMat?.uniforms?.uFlicker) {
      this._ambient.glowPoolMat.uniforms.uFlicker.value = (this._candleFlickerAllowed && !isLow) ? 1.0 : 0.0;
    }

    if (!this._worldGroup) return;
    const M = getTownMaterials(this.theme);
    const keepPlots = new Set(['citadel', 'barracks', 'mage_guild_2', 'grail_shrine']);
    this._worldGroup.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData._baseCastShadow === undefined) {
        o.userData._baseCastShadow = !!o.castShadow;
      }
      if (!isLow) {
        o.castShadow = o.userData._baseCastShadow;
        return;
      }
      if (!o.userData._baseCastShadow) {
        o.castShadow = false;
        return;
      }
      // 仅保留主山谷底座 + 桥头堡主石体 + 4 座核心标志建筑主体阴影（总计 <= 6 Shadows！）
      let p = o;
      let groupTag = '';
      while (p && p !== this._worldGroup) {
        if (p.name === 'town_trees' || p.name === 'town_terrain_static' || p.name === 'town_outer_fort_slot' || p.name.startsWith('plot_')) {
          groupTag = p.name;
          break;
        }
        p = p.parent;
      }
      if (groupTag === 'town_trees') {
        o.castShadow = false;
      } else if (groupTag === 'town_terrain_static' || groupTag === 'town_outer_fort_slot') {
        o.castShadow = (o.material === M.masonryVC);
      } else if (groupTag.startsWith('plot_')) {
        const pid = groupTag.slice(5);
        o.castShadow = keepPlots.has(pid) && (o.material === M.masonryVC);
      } else {
        o.castShadow = false;
      }
    });
  }

  // 悬停右侧建造卡片联动预览接口：平滑高亮对应建筑金环与顶冠信标，绝不抢夺玩家镜头！
  highlightBuilding(buildingId = null) {
    if (!this.active) return null;
    const plotId = buildingId ? (PLOT_ALIAS_MAP[buildingId] || buildingId) : null;
    const nextId = (plotId && PLOT_LAYOUT[plotId]) ? plotId : null;
    const changed = nextId !== this._previewHighlightId;
    this._previewHighlightId = nextId;
    this._syncActiveHighlight(changed);
    return nextId;
  }

  _syncActiveHighlight(changed = false) {
    const activeId = this.hoveredId || this._previewHighlightId;
    if (activeId && PLOT_LAYOUT[activeId]) {
      const cfg = PLOT_LAYOUT[activeId];
      const slot = this._plots.get(activeId);
      const wasHidden = !(this._hoverRing && this._hoverRing.visible);
      this._hoverRingPosGoal.set(cfg.x, cfg.y + 0.34, cfg.z);
      this._hoverBeaconBaseY = cfg.y + (slot?.built ? cfg.anchorY : 2.35) + 0.35;
      this._hoverBeaconPosGoal.set(cfg.x, this._hoverBeaconBaseY, cfg.z);
      if (this._hoverRing) {
        if (wasHidden) this._hoverRing.position.copy(this._hoverRingPosGoal);
        this._hoverRingGoalScale = cfg.ringR;
        if (wasHidden || changed) {
          this._hoverRingScale = cfg.ringR * 0.86;
          this._hoverRing.scale.setScalar(this._hoverRingScale);
        }
        this._hoverRing.visible = true;
      }
      if (this._hoverBeacon) {
        if (wasHidden) this._hoverBeacon.position.copy(this._hoverBeaconPosGoal);
        this._hoverBeacon.visible = true;
      }
      return activeId;
    }
    if (this._hoverRing) this._hoverRing.visible = false;
    if (this._hoverBeacon) this._hoverBeacon.visible = false;
    return null;
  }

  setCameraPreset(preset = 'overview') {
    const mapped = PRESET_ALIASES[preset] || preset;
    const key = CAMERA_PRESETS[mapped] ? mapped : 'overview';
    this.camPreset = key;
    this._entrySweep = null;
    this._focusOverrideTimer = 0;
    this._dragYawGoal = 0;
    this._dragPitchGoal = 0;
    this._zoomGoal = 1.0;
    if (key === 'orbit') this._orbitTime = 0;
    const p = CAMERA_PRESETS[key];
    this._camPosGoal.set(p.pos[0], p.pos[1], p.pos[2]);
    this._camTgtGoal.set(p.target[0], p.target[1], p.target[2]);
  }

  focusBuilding(buildingId) {
    const plotId = PLOT_ALIAS_MAP[buildingId] || buildingId;
    const cfg = PLOT_LAYOUT[plotId];
    if (!cfg) {
      this.setCameraPreset('overview');
      return;
    }
    this.camPreset = 'custom';
    this._entrySweep = null;
    this._focusOverrideTimer = 0;
    this._dragYawGoal = 0;
    this._dragPitchGoal = 0;
    this._zoomGoal = 1.0;
    const dist = Math.max(13.6, cfg.anchorY * 2.55);
    const tgtY = cfg.y + cfg.anchorY * 0.56;
    const posY = cfg.y + cfg.anchorY * 0.90 + 2.2;
    const posX = cfg.x * 0.72 + (cfg.x >= 0 ? 1.6 : -1.6);
    this._camPosGoal.set(posX, posY, cfg.z + dist);
    this._camTgtGoal.set(cfg.x, tgtY, cfg.z);
  }

  // 丝滑阻尼鼠标拖拽微旋与滚轮缩放（严密安全限幅：绝不穿入地底或绕至山脉背面！）
  onPointerDrag(dx = 0, dy = 0) {
    if (!this.active) return;
    this._entrySweep = null;
    if (this.camPreset === 'orbit') this.setCameraPreset('overview');
    this._dragYawGoal = clamp(this._dragYawGoal - dx * 0.0040, -0.52, 0.52);
    this._dragPitchGoal = clamp(this._dragPitchGoal + dy * 0.0024, -0.14, 0.26);
  }

  onWheel(deltaY = 0) {
    if (!this.active) return;
    this._entrySweep = null;
    this._zoomGoal = clamp(this._zoomGoal + Math.sign(deltaY) * 0.075, 0.68, 1.24);
  }

  prewarm(theme = 'royal') {
    if (this._builtTheme) return;
    this._buildWorldForTheme(theme === 'dread' ? 'dread' : 'royal');
    this._syncPlots(this._lastState || { buildings: {} });
  }

  _pickPlot(ndcX, ndcY) {
    if (!this.active || !this._hitMesh || !this._hitRanges) return null;
    this._ndc.set(ndcX, ndcY);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObject(this._hitMesh, false);
    if (!hits.length) return null;
    for (let h = 0; h < hits.length; h++) {
      const hit = hits[h];
      const fi = hit.faceIndex;
      let pid = null;
      for (let i = 0; i < this._hitRanges.length; i++) {
        const r = this._hitRanges[i];
        if (fi >= r.start && fi < r.end) { pid = r.id; break; }
      }
      if (!pid) continue;
      const cfg = PLOT_LAYOUT[pid];
      const slot = this._plots.get(pid);
      // 随实时建筑阶段动态裁剪拾取高度：未建地基仅保留 1.95 高度，绝不以空空气盒遮挡后排魔法塔或圣杯神殿！
      const liveH = slot?.built
        ? (pid === 'barracks' ? 3.45 : (pid === 'blacksmith' ? 3.35 : cfg.hitH))
        : 1.95;
      if (hit.point.y <= cfg.y + liveH) return pid;
    }
    return null;
  }

  onPointerMove(ndcX, ndcY) {
    if (!this.active) return null;
    this._parallaxTargetX = clamp(ndcX, -1, 1);
    this._parallaxTargetY = clamp(ndcY, -1, 1);

    const hitId = this._pickPlot(ndcX, ndcY);
    const changed = hitId !== this.hoveredId;
    this.hoveredId = hitId;
    this._syncActiveHighlight(changed);

    if (hitId) {
      const info = this._buildPlotPayload(hitId);
      if (this._onHover) this._onHover(info);
      return info;
    }

    if (changed && this._onHover) this._onHover(null);
    return null;
  }

  onPointerClick(ndcX, ndcY) {
    if (!this.active) return null;
    this._entrySweep = null;
    const hitId = this._pickPlot(ndcX, ndcY);
    if (!hitId) return null;
    this.hoveredId = hitId;

    const info = this._buildPlotPayload(hitId);
    const payload = {
      id: info.id,
      tab: info.tab,
      built: info.built,
      stage: info.stage,
      lang: info.lang,
      name: info.name,
      subtitle: info.subtitle,
      hint: info.hint,
      screenPos: { x: info.screenPos.x, y: info.screenPos.y },
    };

    const cfg = PLOT_LAYOUT[hitId];
    if (this._hoverRing) {
      this._hoverRing.position.set(cfg.x, cfg.y + 0.34, cfg.z);
      this._hoverRingScale = cfg.ringR * 1.12;
      this._hoverRingGoalScale = cfg.ringR;
      this._hoverRing.visible = true;
    }
    if (this._onSelect) this._onSelect(payload);
    return payload;
  }

  onResize(w, h) {
    if (!w || !h) return;
    this._syncAspectFraming(w / h);
  }

  resize(w, h) {
    return this.onResize(w, h);
  }

  update(dt) {
    if (!this.active) return;
    const d = Math.min(Math.max(dt || 0.016, 0.001), 0.05);
    this._time += d;
    this._frameTick++;
    const t = this._time;

    // 节流 DOM 侦测（0.15s 一次，避免每帧触碰 classList / offsetWidth，open/setDrawerOffset 仍即时生效！）
    this._domPollTimer += d;
    if (this._domPollTimer >= 0.15) {
      this._domPollTimer = 0;
      this._syncPerfLowMode(false);
      this._drawerOffsetGoal = this._detectDrawerOpen() ? 1.0 : 0.0;
    }

    const curLang = getLang();
    const langChanged = curLang !== this._lastLang;
    if (langChanged) {
      this._lastLang = curLang;
      if (this.hoveredId && this._onHover && !this._hoverRing?.visible) {
        const refreshed = this._buildPlotPayload(this.hoveredId);
        if (refreshed) this._onHover(refreshed);
      }
    }

    const lerpAmt = 1 - Math.exp(-d * 4.8);
    this._stepAtmosphere(d);

    // 1) 镜头平滑阻尼插值（含右侧抽屉安全区偏移、拖拽轨道偏转与滚轮缩放，零堆分配！）
    this._parallaxX += (this._parallaxTargetX - this._parallaxX) * lerpAmt;
    this._parallaxY += (this._parallaxTargetY - this._parallaxY) * lerpAmt;
    this._dragYawCur += (this._dragYawGoal - this._dragYawCur) * lerpAmt;
    this._dragPitchCur += (this._dragPitchGoal - this._dragPitchCur) * lerpAmt;
    this._zoomCur += (this._zoomGoal - this._zoomCur) * lerpAmt;
    if (Math.abs(this._drawerOffsetGoal - this._drawerOffsetCur) > 0.0005) {
      this._drawerOffsetCur += (this._drawerOffsetGoal - this._drawerOffsetCur) * (1 - Math.exp(-d * 6.5));
    } else {
      this._drawerOffsetCur = this._drawerOffsetGoal;
    }

    if (this._entrySweep) {
      this._entrySweep.t += d;
      const k = clamp(this._entrySweep.t / this._entrySweep.dur, 0, 1);
      const inv = 1 - k;
      const ease = 1 - inv * inv * inv;
      this._vScratch.copy(this._camPosGoal);
      this._vScratch2.copy(this._camTgtGoal);
      this._applyDrawerSafeOffset(this._vScratch, this._vScratch2, this._drawerOffsetCur);
      this._camPosCur.lerpVectors(this._entryStartPos, this._vScratch, ease);
      this._camTgtCur.lerpVectors(this._entryStartTgt, this._vScratch2, ease);
      if (k >= 1) this._entrySweep = null;
    } else if (this._focusOverrideTimer > 0) {
      this._focusOverrideTimer = Math.max(0, this._focusOverrideTimer - d);
      this._vScratch.copy(this._focusPos);
      this._vScratch2.copy(this._focusTgt);
      this._applyDrawerSafeOffset(this._vScratch, this._vScratch2, this._drawerOffsetCur);
      this._camPosCur.lerp(this._vScratch, lerpAmt);
      this._camTgtCur.lerp(this._vScratch2, lerpAmt);
    } else if (this.camPreset === 'orbit') {
      // 电影级 8 字起伏山谷环游巡礼（全程完整留出金穹顶与魔法塔天空余量，依次拂过瀑布木舟、酒馆仪仗、瓮城喷泉、皇家主堡、魔法塔、铁匠铺与圣杯峰！）
      this._orbitTime += d;
      const u = this._orbitTime * 0.165;
      const su = Math.sin(u);
      const cu = Math.cos(u);
      const s2u = Math.sin(u * 2.0);
      const ang = su * 0.56 + s2u * 0.05;
      const rad = (31.4 - cu * 1.5 + Math.cos(u * 2.0) * 0.7) * this._zoomCur;
      const camX = Math.sin(ang) * rad;
      const camY = clamp(10.8 + s2u * 1.45 - cu * 0.65, 8.6, 13.8);
      const camZ = Math.max(19.0, Math.cos(ang) * rad - 2.4);
      const tgtX = su * 5.0;
      const tgtY = 5.45 + s2u * 0.85 - cu * 0.35;
      const tgtZ = -2.8 - cu * 1.6;
      this._vScratch.set(camX, camY, camZ);
      this._vScratch2.set(tgtX, tgtY, tgtZ);
      this._applyDrawerSafeOffset(this._vScratch, this._vScratch2, this._drawerOffsetCur);
      this._camPosCur.lerp(this._vScratch, lerpAmt);
      this._camTgtCur.lerp(this._vScratch2, lerpAmt);
    } else {
      const tx = this._camTgtGoal.x + this._parallaxX * 0.35;
      const ty = this._camTgtGoal.y - this._parallaxY * 0.16;
      const tz = this._camTgtGoal.z;
      const ox = (this._camPosGoal.x + this._parallaxX * 0.85 - tx) * this._zoomCur;
      const oy = (this._camPosGoal.y - this._parallaxY * 0.38 - ty) * this._zoomCur;
      const oz = (this._camPosGoal.z - tz) * this._zoomCur;
      const cy = Math.cos(this._dragYawCur);
      const sy = Math.sin(this._dragYawCur);
      const rx = ox * cy + oz * sy;
      const rz = -ox * sy + oz * cy;
      const camY = clamp(ty + oy + this._dragPitchCur * 13.5, 3.2, 22.0);
      const camZ = Math.max(3.5, tz + rz);
      this._vScratch.set(tx + rx, camY, camZ);
      this._vScratch2.set(tx, ty, tz);
      this._applyDrawerSafeOffset(this._vScratch, this._vScratch2, this._drawerOffsetCur);
      this._camPosCur.lerp(this._vScratch, lerpAmt);
      this._camTgtCur.lerp(this._vScratch2, lerpAmt);
    }
    const camMoved = Math.abs(this._camPosCur.x - this._lastCamX) > 0.0008
      || Math.abs(this._camPosCur.y - this._lastCamY) > 0.0008
      || Math.abs(this._camPosCur.z - this._lastCamZ) > 0.0008
      || Math.abs(this._camTgtCur.x - this._lastTgtX) > 0.0008
      || Math.abs(this._camTgtCur.y - this._lastTgtY) > 0.0008
      || Math.abs(this._camTgtCur.z - this._lastTgtZ) > 0.0008;
    if (camMoved) {
      this._lastCamX = this._camPosCur.x;
      this._lastCamY = this._camPosCur.y;
      this._lastCamZ = this._camPosCur.z;
      this._lastTgtX = this._camTgtCur.x;
      this._lastTgtY = this._camTgtCur.y;
      this._lastTgtZ = this._camTgtCur.z;
      this.camera.position.copy(this._camPosCur);
      this.camera.lookAt(this._camTgtCur);
    }

    // 2) 着色器时间推进（含奥术极光 / 圣光天幕柔和脉动）
    if (this._waterMat?.uniforms?.uTime) this._waterMat.uniforms.uTime.value = t;
    if (this._waterfallMat?.uniforms?.uTime) this._waterfallMat.uniforms.uTime.value = t;
    if (this._sunbeamMat?.uniforms?.uTime) {
      this._sunbeamMat.uniforms.uTime.value = t;
      if (this._weekSpectacle === 'arcane') {
        this._sunbeamMat.uniforms.uOpacity.value = this._baseBeamOp * (0.82 + 0.24 * Math.sin(t * 1.45));
      } else if (this._weekSpectacle === 'celestial') {
        this._sunbeamMat.uniforms.uOpacity.value = this._baseBeamOp * (0.90 + 0.14 * Math.sin(t * 1.10));
      }
    }
    if (this._mistMat?.uniforms?.uTime) this._mistMat.uniforms.uTime.value = t;
    if (this._hoverRingMat?.uniforms?.uTime) this._hoverRingMat.uniforms.uTime.value = t;
    if (this._ambient?.glowPoolMat?.uniforms?.uTime) this._ambient.glowPoolMat.uniforms.uTime.value = t;
    if (this._ambient?.rippleMat?.uniforms?.uTime) this._ambient.rippleMat.uniforms.uTime.value = t;
    if (this._ambient?.birdMat?.uniforms?.uTime) this._ambient.birdMat.uniforms.uTime.value = t;

    if (this._hoverRing && this._hoverRing.visible) {
      const hLerp = 1 - Math.exp(-d * 12);
      this._hoverRing.position.lerp(this._hoverRingPosGoal, hLerp);
      this._hoverRingScale += (this._hoverRingGoalScale - this._hoverRingScale) * hLerp;
      const pulse = 1 + Math.sin(t * 4.2) * 0.025;
      this._hoverRing.scale.setScalar(this._hoverRingScale * pulse);
      if (this._hoverBeacon && this._hoverBeacon.visible) {
        this._hoverBeacon.position.x += (this._hoverBeaconPosGoal.x - this._hoverBeacon.position.x) * hLerp;
        this._hoverBeacon.position.z += (this._hoverBeaconPosGoal.z - this._hoverBeacon.position.z) * hLerp;
        const targetBy = this._hoverBeaconPosGoal.y + Math.sin(t * 3.8) * 0.24;
        this._hoverBeacon.position.y += (targetBy - this._hoverBeacon.position.y) * hLerp;
        this._hoverBeacon.rotation.y = t * 2.1;
      }
      if (this.hoveredId && this._onHover && (camMoved || langChanged)) {
        const info = this._buildPlotPayload(this.hoveredId);
        if (info) this._onHover(info);
      }
    }

    // 3) 建筑专属动态件（遍历预构建稠密数组，零 MapIterator 分配！）
    const animList = this._animHooksList;
    for (let i = 0; i < animList.length; i++) {
      const h = animList[i];
      if (h.beacon?.material?.uniforms?.uTime) h.beacon.material.uniforms.uTime.value = t;
      if (h.orb) {
        h.orb.position.y = h.orbBaseY + Math.sin(t * 2.2) * 0.16;
        h.orb.rotation.y = t * 1.1;
      }
      if (h.rings) {
        if (h.rings[0]) {
          h.rings[0].rotation.z = t * 1.25;
          h.rings[0].rotation.y = t * 0.55;
        }
        if (h.rings[1]) {
          h.rings[1].rotation.z = -t * 0.95;
          h.rings[1].rotation.x = 0.65 + Math.sin(t * 0.7) * 0.25;
        }
      }
      if (h.beamMat?.uniforms?.uTime) h.beamMat.uniforms.uTime.value = t;
      if (h.halo) {
        h.halo.rotation.z = t * 0.85;
        h.halo.position.y = 5.10 + Math.sin(t * 1.8) * 0.12;
      }
      if (h.furnaceCore) {
        const fp = 0.92 + Math.sin(t * 8.5) * 0.10 + Math.cos(t * 13.0) * 0.05;
        h.furnaceCore.scale.set(1.15 * fp, 0.78 * fp, 0.55 * fp);
      }
    }

    // 4) 实时建造拔地而起 + 冲击波 + 粒子爆发
    if (this._buildAnim) {
      this._buildAnim.t += d;
      const k = clamp(this._buildAnim.t / this._buildAnim.dur, 0, 1);
      const slot = this._plots.get(this._buildAnim.plotId);
      if (slot) {
        const inv = 1 - k;
        const ease = 1 - inv * inv * inv;
        const overshoot = Math.sin(k * Math.PI) * 0.055;
        slot.visualSlot.scale.set(0.86 + 0.14 * ease, Math.max(0.06, ease + overshoot), 0.86 + 0.14 * ease);
        slot.visualSlot.position.y = -0.42 * (1 - ease);
        if (k >= 1) {
          slot.visualSlot.scale.set(1, 1, 1);
          slot.visualSlot.position.y = 0;
          this._buildAnim = null;
        }
      } else {
        this._buildAnim = null;
      }
    }
    if (this._shockwave && this._shockwave.visible && this._shockwaveMat) {
      const op = this._shockwaveMat.uniforms.uOpacity.value - d * 1.35;
      if (op <= 0.01) {
        this._shockwave.visible = false;
      } else {
        this._shockwaveMat.uniforms.uOpacity.value = op;
        this._shockwave.scale.setScalar(this._shockwave.scale.x + d * 6.2);
      }
    }
    if (this._burstLife > 0 && this._burstPoints && this._burstPos && this._burstVel) {
      this._burstLife -= d;
      if (this._burstLife <= 0) {
        this._burstPoints.visible = false;
      } else {
        const N = this._burstPos.length / 3;
        for (let i = 0; i < N; i++) {
          const grav = i >= 44 ? 1.6 : 5.8;
          this._burstVel[i * 3 + 1] -= grav * d;
          this._burstPos[i * 3]     += this._burstVel[i * 3] * d;
          this._burstPos[i * 3 + 1] += this._burstVel[i * 3 + 1] * d;
          this._burstPos[i * 3 + 2] += this._burstVel[i * 3 + 2] * d;
        }
        this._burstPoints.geometry.attributes.position.needsUpdate = true;
        this._burstMat.opacity = clamp(this._burstLife / 1.15, 0, 1) * 0.96;
      }
    }

    // 5) 鲜活环境生态动画（直接矩阵写入快路径，零 Euler/Quat 开销，<0.25ms CPU！）
    const amb = this._ambient;
    if (amb) {
      const dummy = this._dummy;
      const runSlow = (this._frameTick & 1) === 0;

      // 高空舒展流云：原地更新平移分量（0 次 updateMatrix！）
      if (runSlow) {
        const cArr = amb.cloudMesh.instanceMatrix.array;
        const oxArr = amb.cloudPuffOx;
        const oyArr = amb.cloudPuffOy;
        const pLen = amb.puffOffsets.length;
        let cIdx = 0;
        for (let i = 0; i < amb.cloudDefs.length; i++) {
          const c = amb.cloudDefs[i];
          const wx = ((c.cx + t * c.spd + 52) % 104) - 52;
          const wy = c.y + Math.sin(t * 0.30 + i) * 0.25;
          for (let j = 0; j < pLen; j++) {
            const off = cIdx * 16;
            cArr[off + 12] = wx + oxArr[cIdx];
            cArr[off + 13] = wy + oyArr[cIdx];
            cIdx++;
          }
        }
        amb.cloudMesh.instanceMatrix.needsUpdate = true;
      }

      // 1-Mesh GPU 振翅狮鹫 / 魔鸦（直接写 R_y*R_z*S 矩阵，零 Euler->Quat 构阵！）
      const bdArr = amb.birdMesh.instanceMatrix.array;
      for (let i = 0; i < amb.birdDefs.length; i++) {
        const bd = amb.birdDefs[i];
        const a = t * bd.spd + bd.phase;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const bx = bd.cx + ca * bd.rx;
        const bz = bd.cz + sa * bd.rz;
        const by = bd.y + Math.sin(a * 2.0) * 0.65;
        const h = Math.atan2(-sa * bd.rx, ca * bd.rz);
        const bk = ca * 0.14;
        const ch = Math.cos(h), sh = Math.sin(h);
        const cb = Math.cos(bk), sb = Math.sin(bk);
        const sc = bd.scale;
        const off = i * 16;
        bdArr[off]      =  ch * cb * sc; bdArr[off + 1]  = sb * sc; bdArr[off + 2]  = -sh * cb * sc; bdArr[off + 3]  = 0;
        bdArr[off + 4]  = -ch * sb * sc; bdArr[off + 5]  = cb * sc; bdArr[off + 6]  =  sh * sb * sc; bdArr[off + 7]  = 0;
        bdArr[off + 8]  =  sh * sc;      bdArr[off + 9]  = 0;       bdArr[off + 10] =  ch * sc;      bdArr[off + 11] = 0;
        bdArr[off + 12] =  bx;           bdArr[off + 13] = by;      bdArr[off + 14] =  bz;           bdArr[off + 15] = 1;
      }
      amb.birdMesh.instanceMatrix.needsUpdate = true;

      // 迎风战旗（直接写 Y/Z 简化旋转缩放矩阵，跳过当前阶段未显现的旗帜，零悬空旗！）
      const bnArr = amb.bannerMesh.instanceMatrix.array;
      const bsArr = amb.bannerState;
      for (let i = 0; i < bsArr.length; i++) {
        const bs = bsArr[i];
        if (!bs.vis) continue;
        const ry = Math.sin(t * 2.4 + i * 0.9) * 0.24 + 0.18;
        const cy = Math.cos(ry);
        const sy = Math.sin(ry);
        const sc = bs.sc;
        const sx = sc * (0.95 + Math.sin(t * 3.8 + i) * 0.05);
        const off = i * 16;
        bnArr[off]      =  cy * sx; bnArr[off + 1]  = 0;  bnArr[off + 2]  = -sy * sx; bnArr[off + 3]  = 0;
        bnArr[off + 4]  =  0;       bnArr[off + 5]  = sc; bnArr[off + 6]  =  0;       bnArr[off + 7]  = 0;
        bnArr[off + 8]  =  sy * sc; bnArr[off + 9]  = 0;  bnArr[off + 10] =  cy * sc; bnArr[off + 11] = 0;
        bnArr[off + 12] =  bs.x;    bnArr[off + 13] = bs.y; bnArr[off + 14] = bs.z;   bnArr[off + 15] = 1;
      }
      amb.bannerMesh.instanceMatrix.needsUpdate = true;

      // 驻城英雄战旗轻舞
      if (this._heroPresence?.group.visible && this._heroPresence.bannerMesh) {
        this._heroPresence.bannerMesh.rotation.x = Math.sin(t * 2.8) * 0.14;
        this._heroPresence.bannerMesh.rotation.z = Math.cos(t * 2.1) * 0.06;
      }

      // 屋顶轻旋鎏金风向标（仅更新已建成项，直接写 Y 旋转矩阵！）
      if (runSlow && amb.vaneMesh) {
        const vArr = amb.vaneMesh.instanceMatrix.array;
        const vVis = amb.vaneVisible;
        let anyVane = false;
        for (let i = 0; i < amb.vaneAnchors.length; i++) {
          if (!vVis[i]) continue;
          anyVane = true;
          const ry = Math.sin(t * 0.65 + i * 1.4) * 0.72 + i * 0.8;
          const cy = Math.cos(ry);
          const sy = Math.sin(ry);
          const off = i * 16;
          vArr[off] = cy; vArr[off + 2] = -sy;
          vArr[off + 8] = sy; vArr[off + 10] = cy;
        }
        if (anyVane) amb.vaneMesh.instanceMatrix.needsUpdate = true;
      }

      // 瀑布旁木质水车匀速转动 & 河畔系泊木舟/魔城驳船随波轻摇
      if (amb.waterwheel) {
        amb.waterwheel.rotation.z = -t * 1.15;
      }
      if (amb.riverSkiff) {
        amb.riverSkiff.position.y = -1.76 + Math.sin(t * 1.85) * 0.055;
        amb.riverSkiff.rotation.z = Math.sin(t * 1.45 + 0.6) * 0.048;
        amb.riverSkiff.rotation.x = Math.cos(t * 1.25) * 0.032;
      }

      // 1-Mesh 皇家重甲卫兵 / 魔城哨兵呼吸律动（仅遍历已激活哨位，直接写 Y 轴矩阵，0 次 garrison 求和！）
      if (runSlow && amb.guardMesh && amb.activeGuards > 0) {
        const gArr = amb.guardMesh.instanceMatrix.array;
        const gCount = amb.activeGuards;
        for (let i = 0; i < gCount; i++) {
          const gp = amb.guardLive[i];
          const breathe = Math.sin(t * 2.1 + i * 1.3) * 0.025;
          const ry = gp.ry + Math.sin(t * 0.65 + i * 2.1) * 0.08;
          const cy = Math.cos(ry);
          const sy = Math.sin(ry);
          const off = i * 16;
          gArr[off]      =  cy; gArr[off + 1]  = 0; gArr[off + 2]  = -sy; gArr[off + 3]  = 0;
          gArr[off + 4]  =  0;  gArr[off + 5]  = 1; gArr[off + 6]  =  0;  gArr[off + 7]  = 0;
          gArr[off + 8]  =  sy; gArr[off + 9]  = 0; gArr[off + 10] =  cy; gArr[off + 11] = 0;
          gArr[off + 12] = gp.x; gArr[off + 13] = gp.y + breathe; gArr[off + 14] = gp.z; gArr[off + 15] = 1;
        }
        amb.guardMesh.instanceMatrix.needsUpdate = true;
      }

      // 庆典周中庭彩旗随风摇曳（仅在庆典周显影时执行，perf-low 降频）
      if (runSlow && amb.buntingMesh && amb.buntingMesh.visible) {
        for (let i = 0; i < amb.buntingItems.length; i++) {
          const bi = amb.buntingItems[i];
          const flutter = Math.sin(t * 3.8 + bi.phase) * 0.24;
          dummy.position.set(bi.x, bi.y, bi.z);
          dummy.rotation.set(flutter, bi.yaw, flutter * 0.28);
          dummy.scale.setScalar(1.0);
          dummy.updateMatrix();
          amb.buntingMesh.setMatrixAt(i, dummy.matrix);
        }
        amb.buntingMesh.instanceMatrix.needsUpdate = true;
      }

      // 微粒（瀑布水雾 / 铁匠火星 / 酒馆炊烟 / 星界奇观 / 圣杯金尘 / 喷泉弧形水幕；交错双帧半步进兼顾 60Hz 丝滑与极致低 CPU！）
      const hasSmith = this._hasSmith;
      const hasTavern = this._hasTavern;
      const hasGrail = this._hasGrail;
      const spec = this._weekSpectacle;
      const mp = amb.motePos;
      const ms = amb.moteSeed;
      const activeCount = this._isPerfLow ? Math.floor(amb.moteCount * 0.5) : amb.moteCount;
      const t048 = t * 0.48;
      const startIdx = this._frameTick & 1;
      for (let i = startIdx; i < activeCount; i += 2) {
        const s4 = i * 4;
        const kind = ms[s4];
        if ((kind === 1 && !hasSmith) || (kind === 2 && !hasTavern) || (kind === 4 && !hasGrail)) continue;
        const ph = ms[s4 + 1];
        const rad = ms[s4 + 2];
        const spd = ms[s4 + 3];
        const p3 = i * 3;

        if (kind === 5) {
          // 中庭喷泉抛物线拱形水弧与水池冲击飞沫（0 额外 Mesh，中心 (0, 2.28, 4.20) -> 水盆 y=0.66！）
          if (ph < 0) {
            const cyc = (t * spd * 0.65 + rad) % 1.0;
            const ang = -ph + t * 0.42;
            const r = 0.52 + cyc * 0.46;
            mp[p3]     = Math.cos(ang) * r;
            mp[p3 + 1] = 0.68 + cyc * 0.48;
            mp[p3 + 2] = 4.20 + Math.sin(ang) * r;
          } else {
            const cyc = (t * spd * 0.62 + rad) % 1.0;
            const ang = ph + Math.sin(t * 0.9 + rad * 6.0) * 0.08;
            const r = cyc * 0.92;
            mp[p3]     = Math.cos(ang) * r;
            mp[p3 + 1] = 2.28 + cyc * 1.48 - cyc * cyc * 3.10;
            mp[p3 + 2] = 4.20 + Math.sin(ang) * r;
          }
          continue;
        }

        const cyc = (t048 * spd + ph) % 1.0;
        if (kind === 0) {
          mp[p3]     = -16.4 + Math.cos(ph * 3.1 + t * 0.7) * (1.2 + cyc * 1.4);
          mp[p3 + 1] = -1.55 + cyc * 2.55;
          mp[p3 + 2] =  5.85 + Math.sin(ph * 2.3 + t * 0.6) * (0.9 + cyc * 1.1);
        } else if (kind === 1) {
          if ((i & 1) === 0) {
            // 铁匠铺熔炉火星（精准对齐铁顶烟囱口 10.58, 5.72, -1.72）
            mp[p3]     = 10.58 + Math.cos(ph + t * 1.8) * (0.14 + cyc * 0.72);
            mp[p3 + 1] =  5.72 + cyc * 3.10;
            mp[p3 + 2] = -1.72 + Math.sin(ph + t * 1.4) * (0.14 + cyc * 0.62);
          } else {
            // 铁匠铺烟囱袅袅升腾 S 型卷曲烟缕
            const curl = cyc * 4.4 + t * 1.1 + ph;
            mp[p3]     = 10.58 + cyc * 1.75 + Math.sin(curl) * (0.20 + cyc * 0.58);
            mp[p3 + 1] =  5.76 + cyc * 3.85;
            mp[p3 + 2] = -1.72 + Math.cos(curl * 0.85) * (0.16 + cyc * 0.42);
          }
        } else if (kind === 2) {
          // 酒馆都铎石烟囱袅袅暖白炊烟（精准对齐 -6.48, 4.94, 4.00）
          const curl = cyc * 4.8 + t * 1.15 + ph;
          mp[p3]     = -6.48 + cyc * 1.65 + Math.sin(curl) * (0.18 + cyc * 0.48);
          mp[p3 + 1] =  4.94 + cyc * 3.65;
          mp[p3 + 2] =  4.00 + Math.cos(curl * 0.80) * (0.14 + cyc * 0.34);
        } else if (kind === 4) {
          const ang = ph + t * 0.75 + cyc * 2.2;
          const gr = 0.75 + rad * 1.65;
          mp[p3]     = -10.2 + Math.cos(ang) * gr;
          mp[p3 + 1] =  5.60 + cyc * 8.4;
          mp[p3 + 2] = -7.20 + Math.sin(ang) * gr;
        } else if (spec === 'celestial') {
          mp[p3]     = Math.sin(ph * 2.7 + t * 0.24 * spd) * 16.5 + Math.cos(t * 1.1 + ph) * 0.8;
          mp[p3 + 1] = 14.2 - cyc * 12.6;
          mp[p3 + 2] = -1.2 + Math.cos(ph * 1.9 + t * 0.18 * spd) * 8.2;
        } else if (spec === 'arcane') {
          const a = ph * 2.0 + t * 0.55 * spd;
          mp[p3]     = Math.cos(a) * (4.5 + rad * 10.5);
          mp[p3 + 1] = 1.4 + cyc * 12.4 + Math.sin(t * 2.4 + ph) * 0.45;
          mp[p3 + 2] = -2.0 + Math.sin(a) * (3.5 + rad * 6.0);
        } else if (spec === 'harvest') {
          mp[p3]     = -18.0 + cyc * 36.0;
          mp[p3 + 1] = 9.5 - cyc * 7.8 + Math.sin(t * 2.6 + ph * 3.0) * 0.85;
          mp[p3 + 2] = 0.8 + Math.sin(ph * 2.3 + cyc * 4.0) * 7.6;
        } else if (spec === 'ember') {
          mp[p3]     = Math.sin(ph * 2.5 + t * 0.35 * spd) * 15.5 + Math.sin(t * 3.2 + ph) * 0.7;
          mp[p3 + 1] = -0.8 + cyc * 14.2;
          mp[p3 + 2] = 2.2 + Math.cos(ph * 1.8 - t * 0.28 * spd) * 7.4;
        } else if (spec === 'fireflies') {
          // 暮色/星夜庭院流萤：沿河岸、花灌木与喷泉轻柔漫游并自然明灭闪烁（0 额外 Mesh/Shader！）
          if (Math.sin(t * 2.3 + ph * 4.2) < -0.76) {
            mp[p3 + 1] = -60;
          } else {
            mp[p3]     = Math.sin(t * 0.22 * spd + ph * 2.1) * 13.5 + Math.cos(t * 1.1 + ph) * 0.55;
            mp[p3 + 1] = 0.85 + rad * 2.25 + Math.sin(t * 1.55 + ph * 2.0) * 0.42;
            mp[p3 + 2] = 2.6 + Math.cos(t * 0.19 * spd + ph * 1.8) * 6.2;
          }
        } else {
          // 白昼庭院花蝶：双频振翅弧线轻盈掠过中庭广场与河谷草坡！
          mp[p3]     = Math.sin(t * 0.32 * spd + ph * 2.0) * 12.8 + Math.sin(t * 2.6 + ph) * 0.42;
          mp[p3 + 1] = 1.10 + rad * 2.45 + Math.abs(Math.sin(t * 4.4 + ph * 3.0)) * 0.62;
          mp[p3 + 2] = 2.2 + Math.cos(t * 0.26 * spd + ph * 1.7) * 6.4;
        }
      }
      amb.motePosAttr.needsUpdate = true;
    }
  }

  getStats() {
    let meshes = 0;
    let visibleMeshes = 0;
    let shadows = 0;
    let triangles = 0;
    let builtCount = 0;
    this.scene.traverse((o) => {
      if (o.isMesh) {
        meshes++;
        if (o.visible) visibleMeshes++;
        if (o.castShadow && o.visible) shadows++;
        const g = o.geometry;
        if (g && g.attributes?.position) {
          const count = g.index ? g.index.count : g.attributes.position.count;
          const mult = o.isInstancedMesh ? o.count : 1;
          triangles += Math.floor((count / 3) * mult);
        }
      }
    });
    for (const slot of this._plots.values()) {
      if (slot.built) builtCount++;
    }
    const mem = this.renderer?.info?.memory;
    const activeMotes = this._ambient?.motePoints?.geometry
      ? Math.min(this._ambient.moteCount, this._ambient.motePoints.geometry.drawRange.count)
      : 0;
    return {
      meshes,
      visibleMeshes,
      shadows,
      castShadows: shadows,
      triangles,
      geometries: mem?.geometries ?? 0,
      textures: mem?.textures ?? 0,
      theme: this.theme,
      scenario: this.scenario,
      camPreset: this.camPreset,
      hoveredId: this.hoveredId,
      highlightId: this.hoveredId || this._previewHighlightId,
      weekSpectacle: this._weekSpectacle,
      perfLow: this._isPerfLow,
      drawerOffset: +this._drawerOffsetCur.toFixed(2),
      atmoLerping: this._atmoLerping,
      activeMotes,
      active: this.active,
      builtCount,
    };
  }

  close() {
    this.active = false;
    this.hoveredId = null;
    this._previewHighlightId = null;
    this._buildAnim = null;
    this._entrySweep = null;
    this._focusOverrideTimer = 0;
    if (this._hoverRing) this._hoverRing.visible = false;
    if (this._hoverBeacon) this._hoverBeacon.visible = false;
    if (this._shockwave) this._shockwave.visible = false;
    if (this._burstPoints) this._burstPoints.visible = false;
  }

  dispose() {
    this.close();
    if (this._sunLight?.shadow?.map) {
      this._sunLight.shadow.map.dispose();
      this._sunLight.shadow.map = null;
    }
    disposeObject3D(this._root);
    this._plots.clear();
    this._animHooksList.length = 0;
    this._hitMesh = null;
    this._hitRanges = null;
    this._trees = null;
    this._appliedBiomeKey = '';
    this._worldGroup = null;
    this._fortSlot = null;
    this._fortLvBuilt = -1;
    this._builtTheme = null;
    this._ambient = null;
    this._heroPresence = null;
    this.scene.clear();
  }
}
