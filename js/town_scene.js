// ================= 商业级全屏交互式 3D 主城全景引擎（TownScene3D） =================
// 英雄无敌 3D 典藏级全屏交互式王城 / 魔城山谷主城：
// - 阶梯石灰岩王城（Royal）与火山黑曜魔城（Dread）双主题全景地形、三孔石拱高架桥、悬崖飞瀑与流动河谷
// - 完整支持 9 大星界周天象与昼/暮/夜动态天空穹顶、圣光柱、星穹、流云、翱翔狮鹫、迎风战旗
// - 8 大建筑地基/多阶段演进 3D 建筑群（涵盖全部 12 项主城设施）+ 实时 3D 拔地而起建造动效与粒子爆发
// - 商业级合批性能预算（< 80 Meshes / < 25 阴影投射器 / < 120K Tris / 零帧分配 / GPU +0/+0 零泄漏）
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
  archPortalGeo,
  flutedColumnGeo,
  curvedRoofGableGeo,
  sculptedSwallowtailBannerGeo,
  sculptedCragBaseGeo,
  sculptedOculusWindowGeo,
} from './landmarks3d.js';

// ---------- Step-0 锁定交互建筑地基映射表 ----------
export const TOWN_BUILDING_PLOT_MAP = {
  citadel:      { tab: 'build',   labelZh: '王国主城 / 市政厅', labelEn: 'Royal Citadel & Hall' },
  barracks:     { tab: 'recruit', labelZh: '皇家兵营',          labelEn: 'Royal Barracks' },
  tavern:       { tab: 'tavern',  labelZh: '英雄酒馆',          labelEn: 'Hero Tavern' },
  mage_guild_2: { tab: 'build',   labelZh: '魔法高塔',          labelEn: 'Mage Guild' },
  marketplace:  { tab: 'market',  labelZh: '王国商行',          labelEn: 'Marketplace' },
  blacksmith:   { tab: 'market',  labelZh: '皇家铁匠铺',        labelEn: 'Blacksmith' },
  stables_town: { tab: 'build',   labelZh: '皇家马厩',          labelEn: 'Royal Stables' },
  grail_shrine: { tab: 'recruit', labelZh: '圣杯神殿',          labelEn: 'Grail Sanctuary' },
};

// 将 12 项设施 ID 归并映射到 8 大可视化建筑地基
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

// 8 大精选错落山谷建筑坐标（互不遮挡、高差层次分明、8/8 屏幕轮廓完全独立无拾取遮挡！）
const PLOT_LAYOUT = {
  citadel:      { x:   0.0, y: 3.80, z: -5.0, rotY:  0.00, hitR: 4.5, hitH: 8.8, anchorY: 7.5, ringR: 4.8 },
  grail_shrine: { x: -10.2, y: 5.20, z: -7.2, rotY:  0.40, hitR: 2.8, hitH: 7.2, anchorY: 6.0, ringR: 2.9 },
  mage_guild_2: { x:  10.8, y: 4.20, z: -6.6, rotY: -0.44, hitR: 2.8, hitH: 8.2, anchorY: 6.9, ringR: 2.9 },
  barracks:     { x: -10.2, y: 2.00, z: -1.1, rotY:  0.38, hitR: 2.8, hitH: 4.4, anchorY: 4.3, ringR: 2.9 },
  blacksmith:   { x:  11.6, y: 1.90, z: -0.7, rotY: -0.42, hitR: 2.6, hitH: 4.2, anchorY: 3.8, ringR: 2.7 },
  stables_town: { x: -14.8, y: 0.45, z:  3.4, rotY:  0.54, hitR: 2.6, hitH: 3.5, anchorY: 3.1, ringR: 2.6 },
  tavern:       { x:  -7.4, y: 0.28, z:  4.8, rotY:  0.32, hitR: 2.3, hitH: 3.6, anchorY: 3.5, ringR: 2.5 },
  marketplace:  { x:   7.6, y: 0.28, z:  4.8, rotY: -0.32, hitR: 2.5, hitH: 3.5, anchorY: 3.4, ringR: 2.7 },
};

// 6 大经典镜头预设（宏伟低仰视角：上方敞开 38% 绚丽天穹与远景雪峰，下方收拢河谷石拱桥！）
const CAMERA_PRESETS = {
  overview: { pos: [ 1.6,  9.8, 31.6], target: [ 0.0, 5.1, -3.6] },
  citadel:  { pos: [ 0.8,  9.6, 10.6], target: [ 0.0, 6.4, -5.0] },
  barracks: { pos: [-13.2, 6.6, 12.2], target: [-10.0, 3.0, -0.4] },
  arcane:   { pos: [14.8, 10.0,  7.8], target: [10.4, 6.2, -6.0] },
  market:   { pos: [14.4,  6.4, 15.8], target: [ 9.2, 2.2,  1.8] },
  orbit:    { pos: [ 0.0, 10.4, 30.8], target: [ 0.0, 4.9, -3.0] },
};

// 9 大星界周天象 + 昼/暮/夜 + 魔城天空光照配色
const SKY_PALETTES = {
  default: {
    top: 0x1e60c4, hor: 0xc2e2fa, sun: 0xfff4d4, fog: 0xa2cce8,
    sunDir: [0.56, 0.56, 0.44], sunInt: 2.40, sunCol: 0xfff2d2,
    hemiSky: 0xa4d6ff, hemiGnd: 0x56724a, hemiInt: 0.96,
    fillCol: 0xffe4b8, fillInt: 0.52,
    sunGlow: 0.62, beamOp: 0.22, starOp: 0.0, winEmissive: 0.78,
    cloudCol: 0xfffdf8, waterShallow: 0x4ae0db, waterDeep: 0x1a6ea8,
  },
  archangel: {
    top: 0x1a4ea8, hor: 0xffeab8, sun: 0xfffbe0, fog: 0xe0cda2,
    sunDir: [0.34, 0.66, 0.48], sunInt: 2.65, sunCol: 0xfff8dc,
    hemiSky: 0xb8e0ff, hemiGnd: 0x70764c, hemiInt: 1.06,
    fillCol: 0xffe8a6, fillInt: 0.62,
    sunGlow: 0.82, beamOp: 0.36, starOp: 0.42, winEmissive: 0.90,
    cloudCol: 0xfff8e6, waterShallow: 0x5ae2ea, waterDeep: 0x1f76b8,
  },
  harvest: {
    top: 0x263a72, hor: 0xf6c67c, sun: 0xffdf80, fog: 0xdcb67e,
    sunDir: [0.68, 0.44, 0.42], sunInt: 2.45, sunCol: 0xffde98,
    hemiSky: 0xc6cce8, hemiGnd: 0x70623f, hemiInt: 0.96,
    fillCol: 0xffca7a, fillInt: 0.58,
    sunGlow: 0.72, beamOp: 0.28, starOp: 0.26, winEmissive: 0.98,
    cloudCol: 0xfff0d4, waterShallow: 0x58c2c8, waterDeep: 0x266588,
  },
  fortune: {
    top: 0x142662, hor: 0xeab970, sun: 0xffe890, fog: 0x8694bc,
    sunDir: [0.54, 0.50, 0.46], sunInt: 2.20, sunCol: 0xffe7a8,
    hemiSky: 0x92acee, hemiGnd: 0x4f5e4c, hemiInt: 0.88,
    fillCol: 0xfcd378, fillInt: 0.56,
    sunGlow: 0.66, beamOp: 0.25, starOp: 0.82, winEmissive: 1.18,
    cloudCol: 0xfcead0, waterShallow: 0x48b4dc, waterDeep: 0x1c548c,
  },
  arcane: {
    top: 0x180e46, hor: 0xb678d8, sun: 0xecd2ff, fog: 0x62488e,
    sunDir: [-0.42, 0.58, 0.48], sunInt: 1.95, sunCol: 0xe6d0ff,
    hemiSky: 0xb08cf0, hemiGnd: 0x423264, hemiInt: 0.92,
    fillCol: 0xc084fc, fillInt: 0.68,
    sunGlow: 0.62, beamOp: 0.24, starOp: 0.95, winEmissive: 1.65,
    cloudCol: 0xe8d8fc, waterShallow: 0x6c90e8, waterDeep: 0x2b388a,
  },
  griffin: {
    top: 0x1552a4, hor: 0xd4eafc, sun: 0xfff5d4, fog: 0xa4d0ee,
    sunDir: [0.56, 0.62, 0.42], sunInt: 2.48, sunCol: 0xfff5d8,
    hemiSky: 0xa8daff, hemiGnd: 0x547448, hemiInt: 1.00,
    fillCol: 0xffe9c2, fillInt: 0.52,
    sunGlow: 0.60, beamOp: 0.22, starOp: 0.10, winEmissive: 0.72,
    cloudCol: 0xffffff, waterShallow: 0x4ae0e8, waterDeep: 0x1a68a8,
  },
  valor: {
    top: 0x361b40, hor: 0xee945a, sun: 0xffc66e, fog: 0xa66660,
    sunDir: [0.74, 0.34, 0.40], sunInt: 2.35, sunCol: 0xffbe7a,
    hemiSky: 0xdc9c9e, hemiGnd: 0x60403c, hemiInt: 0.90,
    fillCol: 0xff8f52, fillInt: 0.64,
    sunGlow: 0.76, beamOp: 0.26, starOp: 0.40, winEmissive: 1.32,
    cloudCol: 0xffd8bc, waterShallow: 0x7098b8, waterDeep: 0x324672,
  },
  conscript: {
    top: 0x1a4082, hor: 0xeac486, sun: 0xffeb9e, fog: 0x9eb6d2,
    sunDir: [0.60, 0.54, 0.44], sunInt: 2.38, sunCol: 0xffedc0,
    hemiSky: 0xa2c6f0, hemiGnd: 0x56684c, hemiInt: 0.94,
    fillCol: 0xffd996, fillInt: 0.54,
    sunGlow: 0.62, beamOp: 0.22, starOp: 0.20, winEmissive: 0.86,
    cloudCol: 0xfef3dc, waterShallow: 0x4cc2dc, waterDeep: 0x1d5f96,
  },
  march: {
    top: 0x164d6e, hor: 0xcce8ea, sun: 0xfff5cc, fog: 0x94c4cc,
    sunDir: [0.54, 0.60, 0.46], sunInt: 2.40, sunCol: 0xfff5d4,
    hemiSky: 0xa2e0ea, hemiGnd: 0x4e7258, hemiInt: 0.96,
    fillCol: 0xffe8ba, fillInt: 0.50,
    sunGlow: 0.58, beamOp: 0.22, starOp: 0.12, winEmissive: 0.76,
    cloudCol: 0xfcfcf4, waterShallow: 0x46ded8, waterDeep: 0x1c708a,
  },
  alchemy: {
    top: 0x11404c, hor: 0xdcce88, sun: 0xd8fae0, fog: 0x74a89e,
    sunDir: [0.46, 0.58, 0.48], sunInt: 2.20, sunCol: 0xe8f9d2,
    hemiSky: 0x8ee4ce, hemiGnd: 0x446452, hemiInt: 0.92,
    fillCol: 0x6ee7b7, fillInt: 0.56,
    sunGlow: 0.62, beamOp: 0.26, starOp: 0.70, winEmissive: 1.18,
    cloudCol: 0xe0f8ea, waterShallow: 0x42dec2, waterDeep: 0x186c72,
  },
  dusk: {
    top: 0x241d4e, hor: 0xf09662, sun: 0xffc070, fog: 0x9c686e,
    sunDir: [0.76, 0.28, 0.36], sunInt: 2.20, sunCol: 0xffb36c,
    hemiSky: 0xc894ac, hemiGnd: 0x503c46, hemiInt: 0.88,
    fillCol: 0xff9454, fillInt: 0.62,
    sunGlow: 0.78, beamOp: 0.27, starOp: 0.64, winEmissive: 1.56,
    cloudCol: 0xffcfb0, waterShallow: 0x6c8eb4, waterDeep: 0x2c406c,
  },
  night: {
    top: 0x081232, hor: 0x2c5292, sun: 0xc8e8ff, fog: 0x1e3868,
    sunDir: [-0.46, 0.60, 0.46], sunInt: 1.52, sunCol: 0xc4e0ff,
    hemiSky: 0x6488cc, hemiGnd: 0x24344c, hemiInt: 0.82,
    fillCol: 0x82baff, fillInt: 0.52,
    sunGlow: 0.34, beamOp: 0.10, starOp: 0.98, winEmissive: 1.95,
    cloudCol: 0x86a6d0, waterShallow: 0x3278b0, waterDeep: 0x123262,
  },
  dread: {
    top: 0x260d1e, hor: 0xc94a24, sun: 0xffaa48, fog: 0x5c2422,
    sunDir: [0.56, 0.42, 0.46], sunInt: 2.48, sunCol: 0xffb88c,
    hemiSky: 0xc87478, hemiGnd: 0xa83814, hemiInt: 1.25,
    fillCol: 0xff7b3c, fillInt: 1.25,
    sunGlow: 0.78, beamOp: 0.20, starOp: 0.55, winEmissive: 2.10,
    cloudCol: 0x8a4842, waterShallow: 0xff621e, waterDeep: 0x8c1808,
  },
};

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

// 统一按材质分配 castShadow（确保同一材质在 bakeStaticGroup 中永不分裂成 2 个桶，严控 Mesh 与 Shadow 预算！）
function applyUniformShadows(group, shadowMatSet) {
  group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = !!(shadowMatSet && shadowMatSet.has(o.material));
    o.receiveShadow = true;
  });
}

// 平滑地形高度场：严格对齐 8 大建筑台地、中央王道阶梯与前景河谷，并敞开远景山口迎接天穹！
function townTerrainHeight(x, z) {
  const riverZ = 7.6 + Math.sin(x * 0.16) * 1.1;
  const dRiver = Math.abs(z - riverZ);
  let h = 0.28;

  // 缓坡抬升至卫城后缘，再平稳向远山山口过渡（绝不遮挡蓝天！）
  if (z < -4.0 && z > -16.0) {
    h += clamp((-4.0 - z) * 0.22, 0, 2.6);
  } else if (z <= -16.0) {
    h += 2.6 - clamp((-16.0 - z) * 0.08, 0, 1.4);
  }

  // 两侧峡谷山坡围合（外扩至 |x| > 16.5，保证马厩与铁匠铺 100% 舒展！）
  const edgeX = Math.max(0, Math.abs(x) - 16.5);
  h += Math.min(8.5, edgeX * edgeX * 0.042);

  // 有机草坡微起伏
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

  // 中央广场与各台地平整托座
  flatten(  0.0,  2.8, 3.4, 6.6, 0.24);
  flatten( -7.4,  4.8, 2.5, 4.8, 0.24);
  flatten(  7.6,  4.8, 2.6, 5.0, 0.24);
  flatten(-14.8,  3.4, 2.6, 4.9, 0.42);
  flatten(-10.2, -1.1, 2.9, 5.8, 1.94);
  flatten( 11.6, -0.7, 2.8, 5.6, 1.84);
  flatten(  0.0, -5.0, 5.0, 8.8, 3.72);
  flatten( 10.8, -6.6, 2.7, 5.8, 4.12);
  flatten(-10.2, -7.2, 2.8, 6.0, 5.12);

  // 中央大阶梯下方平滑坡道（确保宏伟白玉阶梯完整挺立于山坡之上，零埋没！）
  if (Math.abs(x) < 3.4 && z > -1.4 && z < 3.0) {
    const st = clamp((2.6 - z) / 3.4, 0, 1);
    const rampH = 0.18 + st * 2.95;
    const xw = 1 - clamp((Math.abs(x) - 2.0) / 1.4, 0, 1);
    h = h * (1 - xw) + Math.min(h, rampH) * xw;
  }

  // 前景蜿蜒河谷深切
  if (dRiver < 4.2) {
    const t = clamp(dRiver / 4.2, 0, 1);
    const carve = 1 - t * t * (3 - 2 * t);
    h = h * (1 - carve) + (-3.15) * carve;
  }
  // 南岸收低，完整显露三孔石拱高架桥！
  if (z > 10.4) {
    const southT = clamp((z - 10.4) / 5.5, 0, 1);
    h = h * (1 - southT * 0.78) + (-0.95 + Math.sin(x * 0.24) * 0.32) * (southT * 0.78);
  }
  return h;
}

// ---------- 主题共享 PBR 材质调色盘 ----------
function getTownMaterials(theme = 'royal') {
  const isDread = theme === 'dread';
  const p = isDread ? 'town_dread2_' : 'town_royal2_';
  const stoneTex = getStoneTexture(isDread ? '#6d6272' : '#dfd6c5', isDread ? '#332938' : '#8f8574');
  const stoneBump = getStoneBumpTexture();
  const roofTex = getRoofTexture(isDread ? '#98242e' : '#2a62b8');
  const roofBump = getRoofBumpTexture();
  const accentRoofTex = getRoofTexture(isDread ? '#6e3440' : '#b24b30');
  const woodTex = getWoodTexture();
  const cliffPair = makeEnvCliffTextures(isDread ? 'basalt' : 'granite');
  const ashlarPair = makeEnvAshlarTextures(isDread ? 'obsidian' : 'castle');
  const cobbleTex = makeSiegeCobbleTexture(4);
  const detailTex = makeDetailTexture(18);
  const fabricPair = makeEnvFabricTextures('banner');
  const foliagePair = makeEnvFoliageTextures(isDread ? 'autumn' : 'pine');
  const barkPair = makeEnvBarkTextures(isDread ? 'charred' : 'pine');

  return {
    stone: getSharedMaterial(p + 'stone', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x9c90a6 : 0xf4ede0,
      map: stoneTex,
      bumpMap: stoneBump,
      bumpScale: 0.045,
      roughness: isDread ? 0.68 : 0.78,
      metalness: isDread ? 0.20 : 0.04,
    })),
    marble: getSharedMaterial(p + 'marble', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x8e7c8c : 0xfaf6ec,
      map: ashlarPair.map,
      bumpMap: ashlarPair.bumpMap,
      bumpScale: 0.025,
      roughness: isDread ? 0.52 : 0.44,
      metalness: isDread ? 0.24 : 0.06,
    })),
    cliff: getSharedMaterial(p + 'cliff', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x76646e : 0xb8bec2,
      map: cliffPair.map,
      bumpMap: cliffPair.bumpMap,
      bumpScale: 0.075,
      roughness: 0.88,
      metalness: isDread ? 0.14 : 0.03,
    })),
    terrain: getSharedMaterial(p + 'terrain', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: detailTex,
      roughness: 0.90,
      metalness: 0.02,
    })),
    cobble: getSharedMaterial(p + 'cobble', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x84727c : 0xe6decb,
      map: cobbleTex,
      bumpMap: stoneBump,
      bumpScale: 0.028,
      roughness: 0.82,
      metalness: 0.04,
    })),
    roofPrimary: getSharedMaterial(p + 'roofPrimary', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xd23842 : 0x4684e2,
      map: roofTex,
      bumpMap: roofBump,
      bumpScale: 0.05,
      roughness: 0.48,
      metalness: isDread ? 0.26 : 0.16,
    })),
    roofAccent: getSharedMaterial(p + 'roofAccent', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x8e424e : 0xd0623e,
      map: accentRoofTex,
      bumpMap: roofBump,
      bumpScale: 0.045,
      roughness: 0.62,
      metalness: 0.08,
    })),
    roofArcane: getSharedMaterial(p + 'roofArcane', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xa42c72 : 0x5d44d2,
      map: roofTex,
      bumpMap: roofBump,
      bumpScale: 0.045,
      roughness: 0.40,
      metalness: 0.28,
    })),
    timber: getSharedMaterial(p + 'timber', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x846458 : 0xb88656,
      map: woodTex,
      roughness: 0.82,
      metalness: 0.04,
    })),
    plaster: getSharedMaterial(p + 'plaster', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x8e7a80 : 0xf4e8d0,
      roughness: 0.86,
      metalness: 0.02,
    })),
    gold: getSharedMaterial(p + 'gold', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xf0a43c : 0xf8ce4e,
      emissive: isDread ? 0x621e06 : 0x3b2202,
      emissiveIntensity: isDread ? 0.36 : 0.24,
      roughness: 0.24,
      metalness: 0.86,
    })),
    iron: getSharedMaterial(p + 'iron', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x4c3f4c : 0x505966,
      roughness: 0.44,
      metalness: 0.72,
    })),
    clothPrimary: getSharedMaterial(p + 'clothPrimary', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xd82834 : 0x2866d2,
      map: fabricPair.map,
      roughness: 0.76,
      metalness: 0.04,
    })),
    clothAccent: getSharedMaterial(p + 'clothAccent', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xee8428 : 0xdc383a,
      map: fabricPair.map,
      roughness: 0.74,
      metalness: 0.04,
    })),
    clothCream: getSharedMaterial(p + 'clothCream', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xc2a08c : 0xfbf2dc,
      map: fabricPair.map,
      roughness: 0.80,
      metalness: 0.02,
    })),
    hay: getSharedMaterial(p + 'hay', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xb48452 : 0xe8c45e,
      roughness: 0.90,
      metalness: 0.0,
    })),
    windowGlow: getSharedMaterial(p + 'windowGlow', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xff8244 : 0xffe288,
      emissive: isDread ? 0xff4c18 : 0xffbc3c,
      emissiveIntensity: isDread ? 2.1 : 0.85,
      roughness: 0.22,
      metalness: 0.1,
    })),
    arcaneGlow: getSharedMaterial(p + 'arcaneGlow', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0xff6cb4 : 0x8ae0ff,
      emissive: isDread ? 0xf43f5e : 0x60a5fa,
      emissiveIntensity: 1.55,
      roughness: 0.18,
      metalness: 0.18,
    })),
    emberGlow: getSharedMaterial(p + 'emberGlow', () => new THREE.MeshStandardMaterial({
      color: 0xffaa3c,
      emissive: 0xff4c12,
      emissiveIntensity: 2.0,
      roughness: 0.3,
      metalness: 0.05,
    })),
    trunk: getSharedMaterial(p + 'trunk', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x6c5854 : 0x8e6644,
      map: barkPair.map,
      roughness: 0.92,
      metalness: 0.02,
    })),
    foliage: getSharedMaterial(p + 'foliage', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x723e34 : 0x3f8248,
      map: foliagePair.map,
      roughness: 0.84,
      metalness: 0.02,
    })),
    horse: getSharedMaterial(p + 'horse', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x523c44 : 0x945c34,
      roughness: 0.70,
      metalness: 0.08,
    })),
    cloud: getSharedMaterial(p + 'cloud', () => new THREE.MeshStandardMaterial({
      color: isDread ? 0x8a4842 : 0xfffdf8,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: isDread ? 0.78 : 0.92,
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

// ---------- 河谷流动水体 Shader（澄澈翡翠碧蓝河水 + 流动白沫条纹 + 碎钻波光） ----------
function makeTownRiverMaterial() {
  return getSharedMaterial('town_river_shader_v2', () => new THREE.ShaderMaterial({
    transparent: false,
    depthWrite: true,
    uniforms: {
      uTime:        { value: 0 },
      uSunDir:      { value: new THREE.Vector3(0.56, 0.56, 0.44).normalize() },
      uSunColor:    { value: new THREE.Color(0xfff2d2) },
      uSkyColor:    { value: new THREE.Color(0xc2e2fa) },
      uFogColor:    { value: new THREE.Color(0xa2cce8) },
      uFogNear:     { value: 46.0 },
      uFogFar:      { value: 145.0 },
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

        // 双频下游水纹 + 流光细纹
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
        // 菲涅耳天空倒影 + 碎金波光
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        col = mix(col, uSkyColor * 0.98, clamp(fresnel * 0.52, 0.0, 0.54));
        float spec = pow(max(dot(N, H), 0.0), 56.0) * (0.45 + 0.55 * n2);
        float glint = pow(max(dot(N, H), 0.0), 120.0) * smoothstep(0.56, 0.88, n1 * n2 * 1.6) * 1.6;
        col += uSunColor * (spec * 0.85 + glint);

        // 河岸细浪 + 左侧瀑布潭（x≈-16.2, z≈6.4）激浪白环 + 桥墩流水白纹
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

// ---------- 简易塑形辅助（临时几何交由 bakeStaticGroup 按材质合批并立即释放！） ----------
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
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), mat);
  m.position.set(x, y, z);
  if (sy !== 1) m.scale.set(1, sy, 1);
  parent.add(m);
  return m;
}

function addCastleTower(parent, M, x, y, z, r, h, roofH, roofMat, opts = {}) {
  const { gilded = false, merlons = 6, dread = false } = opts;
  addCyl(parent, r * 1.12, r * 1.24, 0.52, 10, M.stone, x, y + 0.26, z);
  addCyl(parent, r * 0.96, r * 1.04, h, 10, M.stone, x, y + 0.52 + h * 0.5, z);
  const topY = y + 0.52 + h;
  addCyl(parent, r * 1.16, r * 1.02, 0.34, 10, M.stone, x, topY + 0.14, z);
  for (let i = 0; i < merlons; i++) {
    const a = (i / merlons) * Math.PI * 2;
    addBox(parent, r * 0.38, 0.34, 0.22, M.stone, x + Math.cos(a) * r * 1.04, topY + 0.44, z + Math.sin(a) * r * 1.04, 0, -a, 0);
  }
  if (gilded) {
    addCyl(parent, r * 1.18, r * 1.18, 0.10, 10, M.gold, x, topY + 0.28, z);
  }
  addBox(parent, r * 0.34, h * 0.28, 0.16, M.windowGlow, x, y + 0.52 + h * 0.62, z + r * 0.95);
  if (roofH > 0) {
    addCone(parent, r * 1.28, roofH, 10, roofMat, x, topY + 0.32 + roofH * 0.5, z);
    addCyl(parent, 0.03, 0.05, 0.72, 6, M.gold, x, topY + 0.32 + roofH + 0.34, z);
    if (dread) {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        addCone(parent, 0.11, 0.62, 5, M.stone, x + Math.cos(a) * r * 1.12, topY + 0.58, z + Math.sin(a) * r * 1.12);
      }
    }
  }
}

// 有机雕塑阿尔卑斯山峰（自然棱脊起伏 + 岩石到皑皑雪峰/火山炽脊平滑顶点色渐变，零石砖纹、零额外 Draw Call！）
function addSculptedAlpinePeak(parent, x, z, r, h, seed, isDread, mat) {
  const rnd = seededRnd(seed * 7919 + 31);
  const p1 = rnd() * 6.283, p2 = rnd() * 6.283, p3 = rnd() * 6.283;
  const g = new THREE.ConeGeometry(r, h, 14, 7, false);
  const pos = g.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();
  const cBase = new THREE.Color(isDread ? 0x3b262e : 0x5c6e7e);
  const cMid  = new THREE.Color(isDread ? 0x58363c : 0x8694a4);
  const cPeak = new THREE.Color(isDread ? 0xa83a22 : 0xf2f7fc);
  const cHot  = new THREE.Color(0xff7e30);

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);
    const t = clamp((vy + h * 0.5) / h, 0, 1); // 0=山脚, 1=峰顶
    const ang = Math.atan2(vz, vx);
    const ridge = 1.0
      + 0.22 * Math.sin(ang * 3 + p1 + t * 1.4)
      + 0.13 * Math.cos(ang * 5 + p2 - t * 2.1)
      + 0.08 * Math.sin(ang * 7 + p3 + t * 1.8);
    // 峰顶略偏心扭转，打造绘画感不对称雪山剪影
    const shiftX = Math.sin(p1) * t * t * r * 0.18;
    const shiftZ = Math.cos(p2) * t * t * r * 0.12;
    vx = vx * ridge + shiftX;
    vz = vz * ridge + shiftZ;
    pos.setXYZ(i, vx, vy, vz);

    const snowNoise = 0.08 * Math.sin(ang * 4 + p2) + 0.05 * Math.cos(ang * 7 + p1);
    if (!isDread) {
      const snowLine = 0.56 + snowNoise;
      if (t < snowLine - 0.12) {
        cTmp.copy(cBase).lerp(cMid, clamp(t / (snowLine - 0.12), 0, 1));
      } else {
        const st = clamp((t - (snowLine - 0.12)) / 0.24, 0, 1);
        cTmp.copy(cMid).lerp(cPeak, st * st * (3 - 2 * st));
      }
    } else {
      cTmp.copy(cBase).lerp(cMid, clamp(t * 1.1, 0, 1));
      if (t > 0.72 + snowNoise) {
        cTmp.lerp(cPeak, clamp((t - 0.72) / 0.24, 0, 0.85));
      }
      if (t > 0.88 && seed % 2 === 1) {
        cTmp.lerp(cHot, clamp((t - 0.88) / 0.12, 0, 0.65));
      }
    }
    cols[i * 3]     = cTmp.r;
    cols[i * 3 + 1] = cTmp.g;
    cols[i * 3 + 2] = cTmp.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.position.set(x, -2.4 + h * 0.5, z);
  parent.add(m);
  return m;
}

// =========================================================================
// 1. 阶梯王城 / 魔城全景地形、三孔高架桥、宏伟白玉阶梯与远景雪峰群
// =========================================================================
function buildTerrainGroup(theme, M) {
  const isDread = theme === 'dread';
  const root = new THREE.Group();
  root.name = 'town_terrain_static';

  // 1) 雕塑山谷高度场网格（带程序化顶点色）
  const W = 94, D = 78, segX = 54, segZ = 44;
  const terrGeo = new THREE.PlaneGeometry(W, D, segX, segZ);
  terrGeo.rotateX(-Math.PI / 2);
  const pos = terrGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cTmp = new THREE.Color();
  const cGrass = new THREE.Color(isDread ? 0x523438 : 0x528a46);
  const cGrassHi = new THREE.Color(isDread ? 0x6c4240 : 0x74a856);
  const cRock = new THREE.Color(isDread ? 0x483640 : 0x959892);
  const cBed = new THREE.Color(isDread ? 0x682012 : 0x3b6270);
  const cRoad = new THREE.Color(isDread ? 0x624e56 : 0xc4b08e);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = townTerrainHeight(x, z);
    pos.setY(i, y);

    if (y < -1.1) {
      cTmp.copy(cBed);
    } else if (y > 3.6) {
      const t = clamp((y - 3.6) / 3.8, 0, 1);
      cTmp.copy(cGrass).lerp(cRock, clamp(t * 1.15, 0, 1));
    } else {
      const m = 0.5 + 0.5 * Math.sin(x * 0.24 + z * 0.19);
      cTmp.copy(cGrass).lerp(cGrassHi, m);
      const riverZ = 7.6 + Math.sin(x * 0.16) * 1.1;
      if (Math.abs(z - riverZ) < 4.5) {
        cTmp.lerp(cRock, clamp((4.5 - Math.abs(z - riverZ)) / 3.2, 0, 0.70));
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

  // 2) 中央卫城八角阶梯石灰岩高台 + 挡土扶壁 + 完整显露的 12 级白玉大阶梯
  addCyl(root, 5.9, 7.2, 3.88, 8, M.stone, 0, 1.88, -5.0, 0, Math.PI / 8, 0);
  addCyl(root, 6.12, 6.04, 0.26, 8, M.cobble, 0, 3.74, -5.0, 0, Math.PI / 8, 0);
  for (const bx of [-4.4, -2.4, 2.4, 4.4]) {
    addBox(root, 0.74, 3.75, 0.88, M.stone, bx, 1.88, -0.35);
  }
  for (let i = -5; i <= 5; i++) {
    if (Math.abs(i) <= 1) continue;
    addBox(root, 0.58, 0.40, 0.32, M.marble, i * 1.02, 4.02, -0.22);
  }

  // 宏伟 12 级白玉大阶梯（实体基座直抵地面，100% 傲立山坡之上，绝不被地形遮盖！）
  const steps = 12;
  for (let s = 0; s < steps; s++) {
    const t = s / (steps - 1);
    const topY = 0.48 + t * 3.30;
    const sz = 2.45 - t * 2.80;
    const sw = 3.55 - t * 0.42;
    addBox(root, sw, topY + 0.30, 0.42, M.marble, 0, (topY - 0.30) * 0.5, sz);
  }
  for (const side of [-1, 1]) {
    // 阶梯双侧斜坡石护墙 + 上下四座圣火铜盆柱
    addBox(root, 0.42, 0.86, 4.35, M.stone, side * 1.88, 2.38, 0.92, 0.82, 0, 0);
    for (const [py, pz] of [[0.85, 2.72], [4.18, -0.32]]) {
      addBox(root, 0.64, 1.24, 0.64, M.marble, side * 1.98, py, pz);
      addCyl(root, 0.24, 0.16, 0.32, 8, M.gold, side * 1.98, py + 0.74, pz);
      addCone(root, 0.16, 0.34, 6, M.emberGlow, side * 1.98, py + 1.02, pz);
    }
  }

  // 3) 兵营、铁匠铺、魔法高塔、圣杯峰台地底座
  addCyl(root, 3.85, 4.6, 2.10, 8, M.stone, -10.2, 0.94, -1.1, 0, 0.3, 0);
  addCyl(root, 4.00, 3.92, 0.20, 8, M.cobble, -10.2, 1.96, -1.1, 0, 0.3, 0);
  addCyl(root, 3.65, 4.4, 2.00, 8, M.stone,  11.6, 0.88, -0.7, 0, 0.2, 0);
  addCyl(root, 3.82, 3.74, 0.20, 8, M.cobble,  11.6, 1.86, -0.7, 0, 0.2, 0);

  // 魔法高塔悬崖孤峰 + 空中石拱栈桥
  addGeo(root, sculptedCragBaseGeo(3.6, 4.3, 19), M.cliff, 10.8, -0.10, -6.6, 1.10, 1.0, 1.04, 0.4);
  addCyl(root, 3.25, 3.45, 0.32, 12, M.cobble, 10.8, 4.10, -6.6);
  addBox(root, 5.2, 0.38, 1.30, M.stone, 6.2, 3.86, -5.8, 0, 0.26, 0.08);

  // 圣杯神殿最高圣峰
  addGeo(root, sculptedCragBaseGeo(3.9, 5.3, 31), M.cliff, -10.2, -0.10, -7.2, 1.12, 1.0, 1.06, -0.35);
  addCyl(root, 3.4, 3.7, 0.36, 12, M.marble, -10.2, 5.08, -7.2);

  // 4) 中庭鹅卵石皇家广场、主大道与中央喷泉纪念碑
  addCyl(root, 4.1, 4.3, 0.16, 16, M.cobble, 0.0, 0.22, 3.9);
  addBox(root, 3.2, 0.16, 5.4, M.cobble, 0.0, 0.22, 4.6);
  addBox(root, 14.8, 0.15, 2.1, M.cobble, 0.0, 0.22, 4.7);
  addBox(root, 6.6, 0.15, 1.75, M.cobble, -11.4, 0.34, 4.0, 0, 0.24, 0.03);
  // 中庭皇家石雕喷泉
  addCyl(root, 1.28, 1.42, 0.34, 12, M.marble, 0.0, 0.44, 4.2);
  addCyl(root, 1.08, 1.08, 0.08, 12, isDread ? M.emberGlow : M.arcaneGlow, 0.0, 0.62, 4.2);
  addCyl(root, 0.24, 0.34, 1.18, 8, M.marble, 0.0, 1.04, 4.2);
  addCyl(root, 0.58, 0.28, 0.22, 10, M.marble, 0.0, 1.62, 4.2);
  addCone(root, 0.18, 0.58, 6, M.gold, 0.0, 2.02, 4.2);

  // 5) 前景三孔宏伟石拱高架桥（横跨河谷，桥拱完整清晰可见！）
  const bridgeZ = 7.6;
  addBox(root, 3.4, 0.42, 7.8, M.cobble, 0.0, 0.16, bridgeZ);
  for (const side of [-1, 1]) {
    addBox(root, 0.34, 0.62, 7.8, M.stone, side * 1.66, 0.58, bridgeZ);
    for (const pz of [bridgeZ - 3.5, bridgeZ, bridgeZ + 3.5]) {
      addBox(root, 0.54, 1.02, 0.54, M.marble, side * 1.70, 0.76, pz);
      addCone(root, 0.20, 0.34, 6, M.gold, side * 1.70, 1.44, pz);
    }
    addGeo(root, archPortalGeo(3.2, 2.6, 0.44, 1.05, 'flat'), M.stone, side * 1.48, -2.55, bridgeZ, 1, 1, 1, Math.PI / 2);
    addGeo(root, archPortalGeo(2.4, 2.4, 0.44, 0.78, 'flat'), M.stone, side * 1.48, -2.40, bridgeZ - 2.45, 1, 1, 1, Math.PI / 2);
    addGeo(root, archPortalGeo(2.4, 2.4, 0.44, 0.78, 'flat'), M.stone, side * 1.48, -2.40, bridgeZ + 2.45, 1, 1, 1, Math.PI / 2);
  }
  for (const pz of [bridgeZ - 1.55, bridgeZ + 1.55]) {
    addBox(root, 3.6, 3.1, 0.84, M.stone, 0.0, -1.65, pz);
  }

  // 6) 瀑布悬崖岩壁（设于左侧外缘 X=-19.4，绝不遮挡皇家马厩，同时令飞瀑一览无余！）
  addGeo(root, sculptedCragBaseGeo(4.2, 7.6, 41), M.cliff, -20.2, -1.8, 0.8, 1.12, 1.0, 1.25, 0.35);
  addGeo(root, sculptedCragBaseGeo(3.6, 6.2, 47), M.cliff, -19.2, -2.2, 4.8, 1.05, 0.9, 0.95, -0.25);

  // 7) 远景壮阔有机雕塑阿尔卑斯雪峰群（不对称山脊 + 平滑雪线渐变，合批入 M.terrain 零额外 Draw Call！）
  const distantPeaks = [
    [-38, -36, 13.5, 22.5, 11],
    [-23, -42, 15.0, 26.8, 17],
    [ -9, -47, 13.2, 21.6, 23],
    [  8, -48, 14.8, 25.4, 29],
    [ 25, -42, 14.2, 24.0, 37],
    [ 40, -35, 13.0, 21.2, 43],
    // 副肩峰，营造连绵纵深感
    [-30, -31, 10.2, 15.2, 53],
    [ 17, -38, 10.8, 17.4, 59],
    [ 32, -31, 10.0, 15.6, 67],
    // 两侧中景护谷山坡（绝不遮挡任何建筑）
    [-28, -14,  8.2, 14.5, 71],
    [ 28, -13,  8.6, 15.2, 79],
    [ 25,   2,  6.2,  9.2, 83],
  ];
  for (let i = 0; i < distantPeaks.length; i++) {
    const [px, pz, pr, ph, seed] = distantPeaks[i];
    addSculptedAlpinePeak(root, px, pz, pr, ph, seed, isDread, M.terrain);
  }

  // 地形层仅 M.stone（卫城基座 + 高架桥）投射阴影，其余仅接收阴影 -> 全地形仅 1 个阴影投射器、仅 6 个合批 Mesh！
  applyUniformShadows(root, new Set([M.stone]));
  bakeStaticGroup(root, {
    minShadowRadius: 0,
    cacheKey: `town_terrain_baked_v3_${theme}`,
    minMeshesToBake: 2,
  });
  return root;
}

// =========================================================================
// 2. 森林松柏（2 个 InstancedMesh 绘制 60+ 棵立体松柏）
// =========================================================================
function buildInstancedTrees(theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  group.name = 'town_trees';

  const canopyGeo = sharedGeo('town_pine_canopy_v1', () => {
    const tmp = new THREE.Group();
    const matDummy = new THREE.MeshBasicMaterial();
    const c1 = new THREE.Mesh(new THREE.ConeGeometry(0.72, 1.45, 7), matDummy);
    c1.position.y = 1.18;
    const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.56, 1.25, 7), matDummy);
    c2.position.y = 1.88;
    const c3 = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.05, 7), matDummy);
    c3.position.y = 2.52;
    tmp.add(c1, c2, c3);
    bakeStaticGroup(tmp, { keepShadows: false, minMeshesToBake: 2 });
    const merged = tmp.children[0].geometry;
    matDummy.dispose();
    return merged;
  });

  const trunkGeo = sharedGeo('town_pine_trunk_v1', () => {
    const g = new THREE.CylinderGeometry(0.08, 0.14, 1.05, 6);
    g.translate(0, 0.52, 0);
    return g;
  });

  const rnd = seededRnd(isDread ? 9091 : 4049);
  const placements = [];
  const zones = [
    [-20.5, -14.2, -9.0, -0.5, 14],
    [-19.5, -12.6,  6.2, 11.8, 8],
    [ 14.4,  21.0, -11.5, 2.2, 16],
    [ 12.6,  19.8,  4.0, 11.6, 10],
    [ -6.8,  -4.0, -12.0, -8.2, 6],
    [  4.0,   7.4, -12.0, -8.2, 6],
    [ -5.8,  -3.2, 10.6, 12.6, 3],
    [  3.2,   6.0, 10.6, 12.6, 3],
  ];

  const isClearOfPlots = (x, z) => {
    const riverZ = 7.6 + Math.sin(x * 0.16) * 1.1;
    if (Math.abs(z - riverZ) < 3.4) return false;
    if (Math.abs(x) < 3.2 && z > -2.0 && z < 11.5) return false;
    for (const key in PLOT_LAYOUT) {
      const pl = PLOT_LAYOUT[key];
      if (Math.hypot(x - pl.x, z - pl.z) < pl.hitR + 1.25) return false;
    }
    return true;
  };

  for (const [x0, x1, z0, z1, count] of zones) {
    for (let i = 0; i < count; i++) {
      const x = x0 + rnd() * (x1 - x0);
      const z = z0 + rnd() * (z1 - z0);
      if (!isClearOfPlots(x, z)) continue;
      const y = townTerrainHeight(x, z) - 0.12;
      const sc = 0.72 + rnd() * 0.68;
      const rot = rnd() * Math.PI * 2;
      placements.push({ x, y, z, sc, rot, shade: 0.82 + rnd() * 0.34 });
    }
  }

  const n = placements.length;
  const trunks = new THREE.InstancedMesh(trunkGeo, M.trunk, n);
  const canopies = new THREE.InstancedMesh(canopyGeo, M.foliage, n);
  trunks.castShadow = false;
  trunks.receiveShadow = true;
  canopies.castShadow = true;
  canopies.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const p = placements[i];
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, p.rot, 0);
    dummy.scale.set(p.sc, p.sc * (0.95 + (i % 3) * 0.08), p.sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    canopies.setMatrixAt(i, dummy.matrix);
    col.setRGB(p.shade, p.shade * (isDread ? 0.86 : 1.04), p.shade * (isDread ? 0.80 : 0.94));
    canopies.setColorAt(i, col);
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  group.add(trunks, canopies);
  return group;
}

// =========================================================================
// 3. 8 大交互建筑多阶段 3D 雕塑工厂（严格单材质单桶，极致省 Mesh 与 Shadow！）
// =========================================================================

// 未建地基：仅 2 个静态合批 Mesh（stone + timber）+ 1 个脉冲蓝图环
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
      addGeo(staticG, flutedColumnGeo(0.14, 0.17, colH), M.marble, Math.cos(a) * r * 0.58, 0.52, Math.sin(a) * r * 0.58);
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
    addBox(staticG, 0.72, 0.24, 0.32, M.timber, 0.35, 0.42, 0.28, 0, 0.32, 0);
    addBox(staticG, 0.56, 0.34, 0.42, M.stone, -0.40, 0.46, -0.18, 0, -0.22, 0);
  }

  applyUniformShadows(staticG, null);
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_unbuilt_v2_${plotId}_${theme}`,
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

// 建筑 1：王国主城 / 市政厅 / 内城 / 皇家巨城 / 皇家皇宫（仅 6 个合批 Mesh、2 个阴影投射器！）
function buildCitadelPlot(stageKey, theme, M) {
  const isDread = theme === 'dread';
  const fortLv = Number(stageKey[1]) || 0;
  const hallLv = Number(stageKey[4]) || 0;
  const roofMat = M.roofPrimary;
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  // 核心石基与正门拱廊
  addBox(staticG, 5.2, 0.52, 4.2, M.stone, 0, 0.26, 0);
  addBox(staticG, 4.3, 2.75, 3.5, M.stone, 0, 1.88, -0.2);
  addGeo(staticG, archPortalGeo(2.2, 2.45, 0.68, 0.72, isDread ? 'gothic' : 'round'), M.marble, 0, 0.50, 1.66);
  addBox(staticG, 1.28, 1.65, 0.14, M.timber, 0, 1.35, 1.50);
  addBox(staticG, 1.32, 0.14, 0.18, M.gold, 0, 1.55, 1.58);
  addBox(staticG, 1.32, 0.14, 0.18, M.gold, 0, 1.05, 1.58);

  // 双前翼护卫圆塔
  addCastleTower(staticG, M, -2.50, 0, 1.40, 0.78, 3.0 + fortLv * 0.45, 1.75 + fortLv * 0.2, roofMat, { gilded: fortLv >= 2 || hallLv >= 2, dread: isDread });
  addCastleTower(staticG, M,  2.50, 0, 1.40, 0.78, 3.0 + fortLv * 0.45, 1.75 + fortLv * 0.2, roofMat, { gilded: fortLv >= 2 || hallLv >= 2, dread: isDread });

  // 中央主塔楼
  const keepH = 3.2 + fortLv * 1.0 + (hallLv >= 2 ? 0.50 : 0);
  const keepW = 2.6 + fortLv * 0.26;
  addBox(staticG, keepW, keepH, keepW * 0.92, M.marble, 0, 2.2 + keepH * 0.5, -0.55);
  addGeo(staticG, sculptedOculusWindowGeo(0.52, 0.22), M.gold, 0, 3.5 + fortLv * 0.4, -0.55 + keepW * 0.48);
  addCyl(staticG, 0.40, 0.40, 0.10, 12, M.windowGlow, 0, 3.5 + fortLv * 0.4, -0.55 + keepW * 0.47, Math.PI / 2, 0, 0);
  for (const wx of [-1.22, 1.22]) {
    addBox(staticG, 0.36, 0.76, 0.16, M.windowGlow, wx, 2.25, 1.58);
  }

  const keepTopY = 2.2 + keepH;
  if (hallLv >= 2) {
    // Capitol：辉煌鎏金皇家大教堂穹顶 + 8 柱穹顶鼓座 + 金星尖塔
    addCyl(staticG, 1.48, 1.56, 1.05, 12, M.marble, 0, keepTopY + 0.52, -0.55);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addGeo(staticG, flutedColumnGeo(0.09, 0.11, 1.0), M.marble, Math.cos(a) * 1.46, keepTopY, -0.55 + Math.sin(a) * 1.46);
    }
    addCyl(staticG, 1.54, 1.54, 0.18, 12, M.gold, 0, keepTopY + 1.06, -0.55);
    addDome(staticG, 1.44, M.gold, 0, keepTopY + 1.08, -0.55, 1.15);
    addCyl(staticG, 0.24, 0.32, 0.62, 8, M.marble, 0, keepTopY + 2.75, -0.55);
    addCone(staticG, 0.28, 1.35, 8, M.gold, 0, keepTopY + 3.62, -0.55);
    for (const sx of [-2.22, 2.22]) {
      addCyl(staticG, 0.62, 0.70, 1.8, 10, M.marble, sx, 2.9, -0.5);
      addDome(staticG, 0.66, M.gold, sx, 3.82, -0.5, 1.1);
    }
  } else {
    addCone(staticG, keepW * 0.74, 2.55 + fortLv * 0.45, 8, roofMat, 0, keepTopY + 1.25 + fortLv * 0.2, -0.55);
    addCyl(staticG, 0.04, 0.06, 0.95, 6, M.gold, 0, keepTopY + 2.65 + fortLv * 0.45, -0.55);
  }

  // City Hall (hallLv >= 1)：清晰可见的右侧白玉柱廊议政殿翼
  if (hallLv >= 1) {
    addBox(staticG, 2.45, 2.05, 2.35, M.marble, 3.65, 1.25, 0.25);
    for (let c = 0; c < 4; c++) {
      addGeo(staticG, flutedColumnGeo(0.09, 0.11, 1.78), M.marble, 2.72 + c * 0.62, 0.30, 1.46);
    }
    addGeo(staticG, curvedRoofGableGeo(2.65, 0.95, 2.45), hallLv >= 2 ? M.gold : roofMat, 3.65, 2.28, 0.25);
    addBox(staticG, 0.46, 0.76, 0.12, M.windowGlow, 3.65, 1.45, 1.44);
  }

  // Citadel (fortLv >= 1)：外围带垛口防卫幕墙 + 侧翼角堡
  if (fortLv >= 1) {
    addBox(staticG, 1.85, 1.95, 0.62, M.stone, -3.50, 1.05, 0.85, 0, 0.22, 0);
    addBox(staticG, 1.85, 1.95, 0.62, M.stone,  3.50, 1.05, 0.85, 0, -0.22, 0);
    for (let i = 0; i < 4; i++) {
      addBox(staticG, 0.34, 0.34, 0.34, M.stone, -2.92 - i * 0.42, 2.15, 0.96 - i * 0.08);
      addBox(staticG, 0.34, 0.34, 0.34, M.stone,  2.92 + i * 0.42, 2.15, 0.96 - i * 0.08);
    }
    addCastleTower(staticG, M, -4.40, 0, 0.55, 0.66, 2.45, 1.45, roofMat, { gilded: fortLv >= 2, dread: isDread });
    addCastleTower(staticG, M,  4.40, 0, 0.55, 0.66, 2.45, 1.45, roofMat, { gilded: fortLv >= 2, dread: isDread });
  }

  // Castle Keep (fortLv >= 2)：后方双高耸皇家护卫箭塔 + 飞扶壁
  if (fortLv >= 2) {
    addCastleTower(staticG, M, -2.72, 0, -2.20, 0.84, 4.65, 2.25, roofMat, { gilded: true, dread: isDread });
    addCastleTower(staticG, M,  2.72, 0, -2.20, 0.84, 4.65, 2.25, roofMat, { gilded: true, dread: isDread });
    for (const sx of [-1, 1]) {
      addBox(staticG, 0.36, 2.4, 0.88, M.marble, sx * 1.85, 3.1, -1.25, 0, 0, sx * 0.35);
      addBox(staticG, 0.42, 0.16, 2.6, M.gold, sx * 1.60, keepTopY + 0.05, -0.55);
    }
  }

  applyUniformShadows(staticG, new Set([M.stone, M.marble, roofMat]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_citadel_v2_${stageKey}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 2：皇家兵营 / 精锐禁卫军兵营（仅 5 个合批 Mesh、2 个阴影投射器！）
function buildBarracksPlot(elite, theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  const wallMat = elite ? M.marble : M.stone;
  addBox(staticG, 4.2, 0.40, 3.25, wallMat, 0, 0.20, 0);
  addBox(staticG, 3.7, 2.10, 2.75, wallMat, 0, 1.44, -0.1);
  addGeo(staticG, archPortalGeo(1.72, 1.92, 0.54, 0.56, isDread ? 'gothic' : 'round'), wallMat, 0, 0.40, 1.44);
  addBox(staticG, 1.02, 1.36, 0.12, M.timber, 0, 1.10, 1.32);
  for (const sx of [-1.20, 1.20]) {
    addGeo(staticG, flutedColumnGeo(0.11, 0.14, 1.92), wallMat, sx, 0.40, 1.52);
  }
  addGeo(staticG, curvedRoofGableGeo(4.2, 1.35, 3.15), M.roofPrimary, 0, 2.50, -0.1);
  addCyl(staticG, 0.42, 0.34, 0.12, 6, M.gold, 0, 2.64, 1.52, Math.PI / 2, 0, 0);
  for (const wx of [-1.26, 1.26]) {
    addBox(staticG, 0.42, 0.66, 0.14, M.windowGlow, wx, 1.52, 1.32);
  }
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
    addCone(staticG, 0.36, 1.35, 8, M.gold, 0, 4.48, -0.1);
    addCastleTower(staticG, M, 2.08, 0, -0.72, 0.66, 2.75, 1.60, M.roofPrimary, { gilded: true, dread: isDread });
    for (const sx of [-1.72, 1.72]) {
      addBox(staticG, 0.44, 0.66, 0.44, wallMat, sx, 0.70, 1.82);
      addCyl(staticG, 0.16, 0.22, 0.92, 8, M.gold, sx, 1.50, 1.82);
      addCone(staticG, 0.14, 0.34, 6, M.gold, sx, 2.12, 1.82);
    }
  } else {
    addBox(staticG, 1.12, 2.60, 1.12, wallMat, 1.98, 1.50, -0.62);
    addCone(staticG, 0.84, 1.12, 4, M.roofPrimary, 1.98, 3.36, -0.62);
  }

  applyUniformShadows(staticG, new Set([wallMat, M.roofPrimary]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_barracks_v2_${elite ? 'elite' : 'base'}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 3：英雄酒馆（仅 5 个合批 Mesh、2 个阴影投射器！）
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
  addGeo(staticG, curvedRoofGableGeo(3.85, 1.45, 3.05), M.roofAccent, 0, 2.66, 0);
  addGeo(staticG, curvedRoofGableGeo(1.40, 0.62, 1.48), M.roofAccent, -0.52, 3.02, 0.80, 1, 1, 1, Math.PI / 2);
  addBox(staticG, 0.60, 2.38, 0.60, M.stone, 1.10, 3.35, -0.54);
  addBox(staticG, 0.74, 0.18, 0.74, M.stone, 1.10, 4.58, -0.54);
  addBox(staticG, 0.82, 1.14, 0.16, M.timber, -0.44, 0.88, 1.24);
  addBox(staticG, 0.22, 0.28, 0.22, M.windowGlow, 0.16, 1.30, 1.38);
  addBox(staticG, 0.68, 0.08, 0.08, M.timber, 1.68, 1.82, 1.20, 0, 0.45, 0);
  addBox(staticG, 0.46, 0.40, 0.08, M.gold, 1.94, 1.54, 1.08, 0, 0.45, 0);
  for (const [wx, wy] of [[0.76, 0.98], [-1.10, 2.08], [0.0, 2.08], [1.10, 2.08]]) {
    addBox(staticG, 0.54, 0.54, 0.16, M.windowGlow, wx, wy, 1.35);
  }
  for (const [bx, bz] of [[-1.50, 1.50], [-1.16, 1.60], [1.32, 1.52]]) {
    addCyl(staticG, 0.21, 0.21, 0.54, 8, M.timber, bx, 0.50, bz);
  }

  applyUniformShadows(staticG, new Set([M.stone, M.roofAccent]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_tavern_v2_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 4：魔法高塔（仅 4 个静态合批 Mesh + 旋转星盘与悬浮晶核！）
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
  addGeo(staticG, archPortalGeo(1.16, 1.48, 0.40, 0.38, 'gothic'), M.marble, 0, 0.46, baseR * 0.96);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addBox(staticG, 0.24, towerH * 0.34, 0.14, M.arcaneGlow, Math.sin(a) * baseR * 0.92, 0.50 + towerH * 0.62, Math.cos(a) * baseR * 0.92, 0, a, 0);
  }

  const topY = 0.50 + towerH;
  addCyl(staticG, baseR * 1.18, baseR * 0.92, 0.46, 10, M.marble, 0, topY + 0.18, 0);
  addCyl(staticG, baseR * 1.22, baseR * 1.22, 0.12, 10, M.gold, 0, topY + 0.40, 0);

  if (level >= 3) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addGeo(staticG, flutedColumnGeo(0.08, 0.10, 1.32), M.marble, Math.cos(a) * baseR * 0.96, topY + 0.40, Math.sin(a) * baseR * 0.96);
    }
    addCone(staticG, baseR * 1.26, 2.30, 10, M.roofArcane, 0, topY + 2.80, 0);
    for (const sx of [-1.66, 1.66]) {
      addCyl(staticG, 0.40, 0.50, 2.70, 8, M.marble, sx, 1.82, 0.24);
      addCone(staticG, 0.54, 1.22, 8, M.roofArcane, sx, 3.74, 0.24);
    }
  } else {
    addCone(staticG, baseR * 1.24, 2.00 + (level - 1) * 0.45, 10, M.roofArcane, 0, topY + 1.40 + (level - 1) * 0.22, 0);
  }

  applyUniformShadows(staticG, new Set([M.marble, M.roofArcane]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_mage_v2_lv${level}_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);

  const orbY = level >= 3 ? (topY + 4.38) : (topY + 2.82 + (level - 1) * 0.45);
  const orb = new THREE.Mesh(
    sharedGeo('town_arcane_orb', () => new THREE.OctahedronGeometry(0.42, 1)),
    M.arcaneGlow
  );
  orb.position.set(0, orbY, 0);
  orb.scale.setScalar(level >= 3 ? 1.22 : (level === 2 ? 0.96 : 0.72));
  orb.userData.animated = true;
  group.add(orb);

  const rings = [];
  if (level >= 2) {
    const r1 = new THREE.Mesh(
      sharedGeo('town_arcane_ring1', () => new THREE.TorusGeometry(1.12, 0.055, 6, 24)),
      M.gold
    );
    r1.position.set(0, orbY, 0);
    r1.rotation.x = 1.12;
    r1.userData.animated = true;
    group.add(r1);
    rings.push(r1);
  }
  if (level >= 3) {
    const r2 = new THREE.Mesh(
      sharedGeo('town_arcane_ring2', () => new THREE.TorusGeometry(1.58, 0.048, 6, 28)),
      M.arcaneGlow
    );
    r2.position.set(0, orbY, 0);
    r2.rotation.set(0.65, 0.4, 0.9);
    r2.userData.animated = true;
    group.add(r2);
    rings.push(r2);
  }

  return { group, animHooks: { orb, orbBaseY: orbY, rings, isDread } };
}

// 建筑 5：王国商行（仅 5 个合批 Mesh、1 个阴影投射器！）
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
    addCone(g, Math.max(pv.w, pv.d) * 0.72, 1.04, 4, pv.roof, 0, pv.h + 0.50, 0);
    addBox(g, pv.w * 1.02, 0.16, pv.d * 1.02, pv.trim, 0, pv.h, 0);
    addCone(g, 0.10, 0.26, 6, M.gold, 0, pv.h + 1.14, 0);
    addBox(g, pv.w * 0.80, 0.54, 0.46, M.timber, 0, 0.27, pv.d * 0.20);
    addBox(g, 0.34, 0.30, 0.30, M.gold, -0.30, 0.70, pv.d * 0.18, 0, 0.2, 0);
    addCyl(g, 0.13, 0.13, 0.40, 7, pv.trim, 0.30, 0.68, pv.d * 0.18, 0, 0, Math.PI / 2);
    staticG.add(g);
  }

  // 中央鎏金商业天平纪念碑
  addCyl(staticG, 0.32, 0.42, 0.34, 8, M.marble, 0.04, 0.38, -0.16);
  addGeo(staticG, flutedColumnGeo(0.10, 0.13, 1.72), M.marble, 0.04, 0.54, -0.16);
  addBox(staticG, 1.14, 0.09, 0.09, M.gold, 0.04, 2.34, -0.16, 0, 0, 0.06);
  addCyl(staticG, 0.22, 0.10, 0.12, 8, M.gold, -0.46, 1.98, -0.16);
  addCyl(staticG, 0.22, 0.10, 0.12, 8, M.gold,  0.54, 2.08, -0.16);

  applyUniformShadows(staticG, new Set([M.clothPrimary, M.clothAccent]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_marketplace_v2_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 6：皇家铁匠铺（仅 4 个静态合批 Mesh + 1 动态熔炉核心 + 停放 3D 重型弩车！）
function buildBlacksmithPlot(theme, M) {
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addBox(staticG, 3.9, 0.30, 3.05, M.stone, 0, 0.15, 0);
  addBox(staticG, 2.55, 1.82, 2.15, M.stone, -0.56, 1.20, -0.24);
  addGeo(staticG, curvedRoofGableGeo(3.15, 1.24, 2.65), M.roofAccent, -0.56, 2.12, -0.24);
  addBox(staticG, 0.84, 3.45, 0.84, M.stone, -1.30, 2.00, -0.62);
  addBox(staticG, 0.98, 0.18, 0.98, M.iron, -1.30, 3.78, -0.62);
  addGeo(staticG, archPortalGeo(1.14, 1.14, 0.42, 0.40, 'round'), M.stone, -0.56, 0.30, 0.88);
  addBox(staticG, 0.54, 0.34, 0.36, M.timber, -0.54, 0.48, 1.48);
  addBox(staticG, 0.62, 0.24, 0.24, M.iron, -0.54, 0.74, 1.48, 0, 0.15, 0);
  addBox(staticG, 0.70, 0.32, 0.42, M.timber, -1.42, 0.46, 1.42, 0, -0.2, 0);

  // 标志性 3D 攻城重型弩车（Ballista）
  const bal = new THREE.Group();
  bal.position.set(1.32, 0.30, 0.46);
  bal.rotation.y = -0.52;
  addBox(bal, 0.46, 0.18, 1.64, M.timber, 0, 0.42, 0);
  addBox(bal, 1.38, 0.14, 0.18, M.timber, 0, 0.66, 0.54);
  addBox(bal, 0.18, 0.42, 0.20, M.iron, -0.60, 0.64, 0.54);
  addBox(bal, 0.18, 0.42, 0.20, M.iron,  0.60, 0.64, 0.54);
  addCyl(bal, 0.04, 0.04, 1.52, 6, M.iron, 0, 0.64, 0.14, Math.PI / 2, 0, 0);
  addCone(bal, 0.10, 0.28, 5, M.iron, 0, 0.64, 0.98);
  for (const wx of [-0.50, 0.50]) {
    addCyl(bal, 0.36, 0.36, 0.12, 10, M.timber, wx, 0.36, 0.20, 0, 0, Math.PI / 2);
    addCyl(bal, 0.14, 0.14, 0.16, 8, M.iron, wx, 0.36, 0.20, 0, 0, Math.PI / 2);
  }
  staticG.add(bal);

  applyUniformShadows(staticG, new Set([M.stone, M.roofAccent]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_blacksmith_v2_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);

  const furnaceCore = new THREE.Mesh(
    sharedGeo('town_furnace_core', () => new THREE.SphereGeometry(0.38, 10, 8)),
    M.emberGlow
  );
  furnaceCore.position.set(-0.56, 0.66, 0.86);
  furnaceCore.scale.set(1.15, 0.78, 0.55);
  furnaceCore.userData.animated = true;
  group.add(furnaceCore);

  return { group, animHooks: { furnaceCore } };
}

// 建筑 7：皇家马厩（仅 4 个静态合批 Mesh、1 个阴影投射器！）
function buildStablesPlot(theme, M) {
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addBox(staticG, 3.65, 0.26, 2.45, M.stone, 0, 0.13, -0.52);
  addBox(staticG, 3.38, 1.58, 2.08, M.timber, 0, 1.04, -0.52);
  addGeo(staticG, curvedRoofGableGeo(3.95, 1.28, 2.45), M.roofAccent, 0, 1.84, -0.52);
  for (const sx of [-1.00, 0, 1.00]) {
    addBox(staticG, 0.68, 1.08, 0.16, M.stone, sx, 0.78, 0.52);
    addBox(staticG, 0.60, 0.46, 0.18, M.timber, sx, 0.50, 0.56);
  }
  addCyl(staticG, 0.40, 0.46, 0.62, 8, M.hay, -1.68, 0.46, 0.74);
  addCyl(staticG, 0.34, 0.40, 0.52, 8, M.hay, -1.26, 0.40, 1.12, Math.PI / 2, 0.4, 0);

  const posts = [[-1.92, 1.66], [-0.90, 1.86], [0.24, 1.86], [1.40, 1.72], [1.96, 0.88]];
  for (let i = 0; i < posts.length; i++) {
    const [px, pz] = posts[i];
    addBox(staticG, 0.12, 0.74, 0.12, M.timber, px, 0.44, pz);
    if (i > 0) {
      const [ax, az] = posts[i - 1];
      const len = Math.hypot(px - ax, pz - az);
      const ang = Math.atan2(px - ax, pz - az);
      addBox(staticG, 0.08, 0.08, len, M.timber, (px + ax) * 0.5, 0.66, (pz + az) * 0.5, 0, ang, 0);
      addBox(staticG, 0.08, 0.08, len, M.timber, (px + ax) * 0.5, 0.36, (pz + az) * 0.5, 0, ang, 0);
    }
  }

  // 风格化皇家战马雕塑（完整显露于前景牧场！）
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

  applyUniformShadows(staticG, new Set([M.roofAccent]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_stables_v2_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);
  return { group, animHooks: {} };
}

// 建筑 8：圣杯神殿（仅 2 个静态合批 Mesh + 冲天圣光柱 + 旋转圣殿金环！）
function buildGrailShrinePlot(theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  const staticG = new THREE.Group();

  addCyl(staticG, 2.66, 2.88, 0.26, 16, M.marble, 0, 0.13, 0);
  addCyl(staticG, 2.34, 2.50, 0.24, 16, M.marble, 0, 0.38, 0);
  addCyl(staticG, 2.04, 2.16, 0.20, 16, M.marble, 0, 0.60, 0);

  const colR = 1.74;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addGeo(staticG, flutedColumnGeo(0.13, 0.16, 2.50), M.marble, Math.cos(a) * colR, 0.68, Math.sin(a) * colR);
  }
  addCyl(staticG, 2.00, 1.94, 0.34, 16, M.marble, 0, 3.34, 0);
  addCyl(staticG, 2.04, 2.04, 0.14, 16, M.gold, 0, 3.54, 0);
  addDome(staticG, 1.84, M.gold, 0, 3.56, 0, 1.02);
  addCone(staticG, 0.28, 1.12, 8, M.gold, 0, 5.82, 0);

  addCyl(staticG, 0.54, 0.70, 0.70, 10, M.marble, 0, 1.02, 0);
  addCyl(staticG, 0.14, 0.22, 0.50, 8, M.gold, 0, 1.60, 0);
  addCyl(staticG, 0.38, 0.14, 0.40, 10, M.gold, 0, 2.00, 0);

  applyUniformShadows(staticG, new Set([M.marble]));
  bakeStaticGroup(staticG, {
    minShadowRadius: 0,
    cacheKey: `town_grail_v2_${theme}`,
    minMeshesToBake: 2,
  });
  group.add(staticG);

  const beamMat = getSharedMaterial(
    isDread ? 'town_grail_beam_dread' : 'town_grail_beam_royal',
    () => makeGrailBeamMaterial(isDread ? 0xff9248 : 0xffe680, 0.62)
  );
  const beam = new THREE.Mesh(
    sharedGeo('town_grail_beam_cyl', () => new THREE.CylinderGeometry(1.45, 0.88, 24.0, 16, 1, true)),
    beamMat
  );
  beam.position.set(0, 13.0, 0);
  beam.userData.animated = true;
  group.add(beam);

  const halo = new THREE.Mesh(
    sharedGeo('town_grail_halo_torus', () => new THREE.TorusGeometry(2.34, 0.08, 8, 32)),
    M.gold
  );
  halo.position.set(0, 5.10, 0);
  halo.rotation.x = Math.PI * 0.42;
  halo.userData.animated = true;
  group.add(halo);

  return { group, animHooks: { beam, beamMat, halo } };
}

// =========================================================================
// 4. 鲜活世界环境层：3D 雕塑流云 / 翱翔狮鹫 / 迎风战旗 / 环境尘雾火星
// =========================================================================
function buildAmbientLife(theme, M) {
  const isDread = theme === 'dread';
  const group = new THREE.Group();
  group.name = 'town_ambient_life';

  // A) 雕塑 3D 体积积云（1 个 InstancedMesh 容纳 7 朵共 28 团蓬松云团，自由飘过蓝天！）
  const cloudPuffGeo = sharedGeo('town_cloud_puff', () => new THREE.IcosahedronGeometry(1.0, 1));
  const cloudDefs = [
    { cx: -24, y: 15.8, z: -26, spd: 0.42, sc: 1.35 },
    { cx:  -8, y: 17.6, z: -30, spd: 0.34, sc: 1.55 },
    { cx:  10, y: 16.4, z: -28, spd: 0.38, sc: 1.45 },
    { cx:  26, y: 15.2, z: -22, spd: 0.48, sc: 1.22 },
    { cx: -16, y: 14.8, z: -18, spd: 0.52, sc: 1.02 },
    { cx:  19, y: 15.6, z: -17, spd: 0.44, sc: 1.08 },
    { cx:   0, y: 18.8, z: -34, spd: 0.28, sc: 1.65 },
  ];
  const puffOffsets = [
    [ 0.0,  0.22,  0.0, 1.55, 0.82, 1.10],
    [-1.4, -0.05,  0.1, 1.18, 0.65, 0.92],
    [ 1.4, -0.08, -0.1, 1.22, 0.66, 0.94],
    [ 0.3, -0.18,  0.5, 1.05, 0.54, 0.85],
  ];
  const cloudMesh = new THREE.InstancedMesh(cloudPuffGeo, M.cloud, cloudDefs.length * puffOffsets.length);
  cloudMesh.castShadow = false;
  cloudMesh.receiveShadow = false;
  group.add(cloudMesh);

  // B) 盘旋翱翔的 3D 狮鹫/雄鹰（3 个 InstancedMesh）
  const birdCount = 6;
  const bodyGeo = sharedGeo('town_bird_body', () => {
    const g = new THREE.ConeGeometry(0.14, 0.72, 5);
    g.rotateX(Math.PI / 2);
    return g;
  });
  const wingLGeo = sharedGeo('town_bird_wingL', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.14);
    sh.lineTo(-0.92, 0.02);
    sh.lineTo(-0.62, -0.22);
    sh.lineTo(0, -0.14);
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const wingRGeo = sharedGeo('town_bird_wingR', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0.14);
    sh.lineTo(0.92, 0.02);
    sh.lineTo(0.62, -0.22);
    sh.lineTo(0, -0.14);
    sh.closePath();
    const g = new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2);
    return g;
  });
  const birdBodies = new THREE.InstancedMesh(bodyGeo, M.bird, birdCount);
  const birdWingsL = new THREE.InstancedMesh(wingLGeo, M.birdWing, birdCount);
  const birdWingsR = new THREE.InstancedMesh(wingRGeo, M.birdWing, birdCount);
  birdBodies.castShadow = birdWingsL.castShadow = birdWingsR.castShadow = false;
  group.add(birdBodies, birdWingsL, birdWingsR);
  const birdDefs = [];
  for (let i = 0; i < birdCount; i++) {
    birdDefs.push({
      cx: (i % 2 === 0 ? -2.2 : 2.8) + (i - 2.5) * 1.6,
      cz: -5.5 - (i % 3) * 2.6,
      rx: 7.2 + (i % 3) * 3.4,
      rz: 4.5 + ((i + 1) % 3) * 2.0,
      y: 11.4 + (i % 4) * 1.25,
      spd: 0.24 + (i % 3) * 0.07,
      phase: i * 1.15,
      scale: 0.78 + (i % 3) * 0.16,
    });
  }

  // C) 迎风招展的雕塑燕尾皇家战旗（1 个 InstancedMesh）
  const bannerGeo = sculptedSwallowtailBannerGeo(1.05, 0.48, 0.28, 0.024, 0.055);
  const bannerAnchors = [
    [-2.50, 8.95, -3.60, 1.05],
    [ 2.50, 8.95, -3.60, 1.05],
    [-4.40, 7.95, -4.45, 0.85],
    [ 4.40, 7.95, -4.45, 0.85],
    [-10.2, 6.20, -1.10, 0.92],
    [-1.70, 2.05,  4.10, 0.74],
    [ 1.70, 2.05,  4.10, 0.74],
    [ 0.00, 12.0, -5.55, 1.15],
  ];
  const bannerMesh = new THREE.InstancedMesh(bannerGeo, M.clothPrimary, bannerAnchors.length);
  bannerMesh.castShadow = false;
  bannerMesh.receiveShadow = false;
  group.add(bannerMesh);

  // D) 环境微粒系统（瀑布水雾 + 铁匠火星 + 酒馆炊烟 + 谷中金色流萤）
  const moteCount = 96;
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  const moteSeed = new Float32Array(moteCount * 4);
  const rnd = seededRnd(isDread ? 7771 : 3319);
  for (let i = 0; i < moteCount; i++) {
    let kind = 0;
    if (i < 30) kind = 0;
    else if (i < 52) kind = 1;
    else if (i < 70) kind = 2;
    else kind = 3;
    moteSeed[i * 4 + 0] = kind;
    moteSeed[i * 4 + 1] = rnd() * 6.283;
    moteSeed[i * 4 + 2] = 0.35 + rnd() * 1.15;
    moteSeed[i * 4 + 3] = 0.45 + rnd() * 0.85;

    if (kind === 0) {
      moteCol[i * 3] = isDread ? 1.0 : 0.90;
      moteCol[i * 3 + 1] = isDread ? 0.56 : 0.97;
      moteCol[i * 3 + 2] = isDread ? 0.24 : 1.0;
    } else if (kind === 1) {
      moteCol[i * 3] = 1.0;
      moteCol[i * 3 + 1] = 0.65 + rnd() * 0.28;
      moteCol[i * 3 + 2] = 0.16;
    } else if (kind === 2) {
      moteCol[i * 3] = isDread ? 0.78 : 0.94;
      moteCol[i * 3 + 1] = isDread ? 0.58 : 0.92;
      moteCol[i * 3 + 2] = isDread ? 0.56 : 0.86;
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
    size: 0.72,
    map: makeSoftParticleTexture(),
    vertexColors: true,
    transparent: true,
    opacity: 0.82,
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
    birdBodies,
    birdWingsL,
    birdWingsR,
    birdDefs,
    bannerMesh,
    bannerAnchors,
    motePoints,
    motePos,
    moteSeed,
    moteCount,
  };
}

// =========================================================================
// 主类：TownScene3D
// =========================================================================
export class TownScene3D {
  constructor({ envMap = null, renderer = null } = {}) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x5a8ec7);
    this.scene.fog = new THREE.Fog(0xa2cce8, 46, 145);
    if (envMap) this.scene.environment = envMap;

    const aspect = (typeof window !== 'undefined' && window.innerWidth && window.innerHeight)
      ? (window.innerWidth / Math.max(1, window.innerHeight))
      : (16 / 9);
    this.camera = new THREE.PerspectiveCamera(40, aspect, 0.3, 240);
    this.camera.position.set(1.6, 9.8, 31.6);
    this.camera.lookAt(0, 5.1, -3.6);

    this.active = false;
    this.theme = 'royal';
    this._builtTheme = null;
    this.camPreset = 'overview';
    this.hoveredId = null;
    this._onSelect = null;
    this._onHover = null;
    this._lastState = null;
    this._justBuiltId = null;
    this._time = 0;

    // 预分配复用临时对象（确保 update() 与拾取 100% 零堆内存分配！）
    this._raycaster = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._camPosCur = new THREE.Vector3(1.6, 9.8, 31.6);
    this._camPosGoal = new THREE.Vector3(1.6, 9.8, 31.6);
    this._camTgtCur = new THREE.Vector3(0, 5.1, -3.6);
    this._camTgtGoal = new THREE.Vector3(0, 5.1, -3.6);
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
    this._vScratch = new THREE.Vector3();
    this._vScratch2 = new THREE.Vector3();
    this._dummy = new THREE.Object3D();
    this._hoverInfoOut = {
      id: '',
      tab: 'build',
      built: false,
      stage: '',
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
    this._magmaLight = null;

    this._skyMat = null;
    this._sunSprite = null;
    this._sunbeamMat = null;
    this._sunbeamMesh = null;
    this._starPoints = null;
    this._starMat = null;
    this._waterMat = null;
    this._waterfallMat = null;
    this._ambient = null;
    this._worldGroup = null;

    this._plots = new Map();
    this._hitboxes = [];

    this._hoverRing = null;
    this._hoverRingMat = null;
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
    this._hemiLight = new THREE.HemisphereLight(0xa4d6ff, 0x56724a, 0.96);
    this.scene.add(this._hemiLight);

    this._sunLight = new THREE.DirectionalLight(0xfff2d2, 2.40);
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

    this._fillLight = new THREE.DirectionalLight(0xffe4b8, 0.52);
    this._fillLight.position.set(-18, 13, 18);
    this._fillLight.castShadow = false;
    this.scene.add(this._fillLight);

    this._magmaLight = new THREE.PointLight(0xff5e22, 0, 38, 1.35);
    this._magmaLight.position.set(0, 2.6, 7.4);
    this.scene.add(this._magmaLight);

    this._skyMat = makeAtmosphereSkyMaterial(0x1e60c4, 0xc2e2fa, 0xfff4d4);
    const sky = new THREE.Mesh(
      sharedGeo('town_sky_dome', () => new THREE.SphereGeometry(145, 24, 16)),
      this._skyMat
    );
    sky.frustumCulled = false;
    this._root.add(sky);

    this._sunSprite = makeGlowSprite('rgba(255,250,224,0.96)', 'rgba(255,212,110,0)', 128);
    this._sunSprite.scale.set(26, 26, 1);
    this._sunSprite.position.set(36, 24, -68);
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

    const starCount = 150;
    const starGeo = sharedGeo('town_starfield_v2', () => {
      const rnd = seededRnd(5563);
      const pts = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount; i++) {
        const theta = (rnd() - 0.5) * Math.PI * 1.15;
        const phi = 0.08 + rnd() * 0.45;
        const R = 112;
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
      size: 1.65,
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

    const N = 64;
    this._burstPos = new Float32Array(N * 3);
    this._burstVel = new Float32Array(N * 3);
    const cols = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const isGold = i % 2 === 0;
      cols[i * 3]     = isGold ? 1.0 : 0.96;
      cols[i * 3 + 1] = isGold ? 0.88 : 0.88;
      cols[i * 3 + 2] = isGold ? 0.36 : 0.72;
    }
    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(this._burstPos, 3));
    burstGeo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    this._burstMat = new THREE.PointsMaterial({
      size: 0.92,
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
    this._hitboxes.length = 0;
    this._ambient = null;
    this._waterMat = null;
    this._waterfallMat = null;

    const isDread = theme === 'dread';
    const M = getTownMaterials(theme);
    const wg = new THREE.Group();
    wg.name = `town_world_${theme}`;

    // 1) 烘焙地形 + 台地 + 三孔高架桥 + 宏伟白玉阶梯 + 远景雪山
    wg.add(buildTerrainGroup(theme, M));

    // 2) 实例化松柏森林（仅 2 meshes）
    wg.add(buildInstancedTrees(theme, M));

    // 3) 前景流动河谷水面（Royal = 翡翠碧蓝河水, Dread = 炽热动态熔岩谷）
    this._waterMat = isDread
      ? getSharedMaterial('town_dread_lava_mat', () => makeLavaMaterial())
      : makeTownRiverMaterial();
    const waterGeo = sharedGeo('town_river_plane', () => {
      const g = new THREE.PlaneGeometry(78, 12.8, 36, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    });
    const waterMesh = new THREE.Mesh(waterGeo, this._waterMat);
    waterMesh.position.set(0, -1.85, 7.6);
    wg.add(waterMesh);

    // 4) 左侧悬崖飞瀑（严格 clamp t ∈ [0,1] 杜绝任何 Float32 NaN，银链飞瀑直泻入潭！）
    this._waterfallMat = makeTownWaterfallMaterial(isDread);
    const wfGeo = sharedGeo('town_waterfall_ribbon_v2', () => {
      const g = new THREE.PlaneGeometry(2.65, 6.8, 4, 12);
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

    // 5) 鲜活环境层（流云、翱翔狮鹫、迎风战旗、环境微粒）
    this._ambient = buildAmbientLife(theme, M);
    wg.add(this._ambient.group);

    // 6) 创建 8 大交互式建筑槽位与宽松隐形拾取盒
    for (const plotId of Object.keys(TOWN_BUILDING_PLOT_MAP)) {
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

      const hitGeo = sharedGeo(`town_hit_v2_${plotId}`, () => {
        const g = new THREE.CylinderGeometry(cfg.hitR, cfg.hitR * 1.04, cfg.hitH, 10);
        g.translate(0, cfg.hitH * 0.5, 0);
        return g;
      });
      const hitbox = new THREE.Mesh(hitGeo, M.hitbox);
      hitbox.userData = {
        buildingId: plotId,
        tab: meta.tab,
        clickable: true,
        isHitbox: true,
      };
      plotGroup.add(hitbox);
      this._hitboxes.push(hitbox);

      wg.add(plotGroup);
      this._plots.set(plotId, {
        id: plotId,
        group: plotGroup,
        visualSlot,
        hitbox,
        stageKey: null,
        built: false,
        animHooks: {},
      });
    }

    this._worldGroup = wg;
    this._root.add(wg);
    this._builtTheme = theme;
  }

  _applyAtmosphere(state = {}) {
    const isDread = this.theme === 'dread';
    const wkId = state?.weekEvent?.id || '';
    const tod = state?.timeOfDay || '';
    const palKey = isDread
      ? 'dread'
      : (SKY_PALETTES[wkId] ? wkId : (SKY_PALETTES[tod] ? tod : 'default'));
    const pal = SKY_PALETTES[palKey] || SKY_PALETTES.default;

    const dayPhase = (((Number(state?.day) || 1) - 1) % 7) / 7;
    const azShift = (dayPhase - 0.5) * 0.20;
    this._vScratch.set(pal.sunDir[0] + azShift, pal.sunDir[1], pal.sunDir[2]).normalize();

    this.scene.background.setHex(pal.fog);
    if (this.scene.fog) this.scene.fog.color.setHex(pal.fog);

    if (this._skyMat) {
      this._skyMat.uniforms.topColor.value.setHex(pal.top);
      this._skyMat.uniforms.horizonColor.value.setHex(pal.hor);
      this._skyMat.uniforms.sunColor.value.setHex(pal.sun);
      this._skyMat.uniforms.sunDir.value.copy(this._vScratch);
      this._skyMat.uniforms.sunGlow.value = pal.sunGlow;
    }
    if (this._sunLight) {
      this._sunLight.position.set(this._vScratch.x * 38, Math.max(15, this._vScratch.y * 38), this._vScratch.z * 32);
      this._sunLight.color.setHex(pal.sunCol);
      this._sunLight.intensity = pal.sunInt;
    }
    if (this._hemiLight) {
      this._hemiLight.color.setHex(pal.hemiSky);
      this._hemiLight.groundColor.setHex(pal.hemiGnd);
      this._hemiLight.intensity = pal.hemiInt;
    }
    if (this._fillLight) {
      this._fillLight.color.setHex(pal.fillCol);
      this._fillLight.intensity = pal.fillInt;
    }
    if (this._magmaLight) {
      this._magmaLight.intensity = isDread ? 5.2 : 0.0;
    }
    if (this._sunSprite) {
      this._sunSprite.position.set(this._vScratch.x * 64, Math.max(18, this._vScratch.y * 42), -68);
      this._sunSprite.material.color.setHex(pal.sun);
      this._sunSprite.material.opacity = isDread ? 0.85 : (palKey === 'night' ? 0.65 : 0.94);
    }
    if (this._sunbeamMat) {
      this._sunbeamMat.uniforms.uColor.value.setHex(pal.sun);
      this._sunbeamMat.uniforms.uOpacity.value = pal.beamOp;
      if (this._sunbeamMesh) this._sunbeamMesh.visible = pal.beamOp > 0.02;
    }
    if (this._starMat) {
      this._starMat.opacity = pal.starOp;
      if (this._starPoints) this._starPoints.visible = pal.starOp > 0.02;
    }
    if (this._waterMat && this._waterMat.uniforms?.uFogColor) {
      this._waterMat.uniforms.uSunDir.value.copy(this._vScratch);
      this._waterMat.uniforms.uSunColor.value.setHex(pal.sunCol);
      this._waterMat.uniforms.uSkyColor.value.setHex(pal.hor);
      this._waterMat.uniforms.uFogColor.value.setHex(pal.fog);
      this._waterMat.uniforms.uShallowCol.value.setHex(pal.waterShallow);
      this._waterMat.uniforms.uDeepCol.value.setHex(pal.waterDeep);
    }

    const M = getTownMaterials(this.theme);
    M.windowGlow.emissiveIntensity = pal.winEmissive;
    M.cloud.color.setHex(pal.cloudCol);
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
      case 'blacksmith':
        return { built: !!b.blacksmith, stageKey: b.blacksmith ? 'built' : 'unbuilt' };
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
        res = buildBlacksmithPlot(this.theme, M);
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
      this._shockwave.scale.setScalar(0.8);
      this._shockwaveMat.uniforms.uColor.value.setHex(
        plotId === 'grail_shrine' ? 0xfff3a8 : (plotId === 'mage_guild_2' ? 0x93c5fd : 0xfde047)
      );
      this._shockwaveMat.uniforms.uOpacity.value = 0.95;
      this._shockwave.visible = true;
    }

    if (this._burstPoints && this._burstPos && this._burstVel) {
      const N = this._burstPos.length / 3;
      const rnd = seededRnd(Math.floor(this._time * 1000) + 73);
      for (let i = 0; i < N; i++) {
        const a = rnd() * Math.PI * 2;
        const rad = cfg.ringR * (0.25 + rnd() * 0.65);
        this._burstPos[i * 3]     = cfg.x + Math.cos(a) * rad;
        this._burstPos[i * 3 + 1] = cfg.y + 0.3 + rnd() * 1.4;
        this._burstPos[i * 3 + 2] = cfg.z + Math.sin(a) * rad;
        const spd = 1.6 + rnd() * 2.8;
        this._burstVel[i * 3]     = Math.cos(a) * spd;
        this._burstVel[i * 3 + 1] = 3.2 + rnd() * 4.4;
        this._burstVel[i * 3 + 2] = Math.sin(a) * spd;
      }
      this._burstPoints.geometry.attributes.position.needsUpdate = true;
      this._burstMat.opacity = 0.95;
      this._burstPoints.visible = true;
      this._burstLife = 1.25;
    }

    this._focusPos.set(cfg.x * 0.62, cfg.y + 5.8, cfg.z + 13.6);
    this._focusTgt.set(cfg.x, cfg.y + 2.4, cfg.z);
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
      hint = lv >= 2 ? (isEn ? 'Click to Inspect / Upgrade' : '点击查看 / 升级') : (isEn ? 'Click to Build' : '点击建造');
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
    out.name = name;
    out.subtitle = subtitle;
    out.hint = hint;
    out.screenPos.x = sx;
    out.screenPos.y = sy;
    return out;
  }

  open(state, opts = {}) {
    this.active = true;
    this.theme = opts.castleTheme === 'dread' ? 'dread' : 'royal';
    this._onSelect = typeof opts.onSelectBuilding === 'function' ? opts.onSelectBuilding : null;
    this._onHover = typeof opts.onHoverBuilding === 'function' ? opts.onHoverBuilding : null;
    this.hoveredId = null;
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

    this._buildWorldForTheme(this.theme);
    this.syncState(state || {});

    this.setCameraPreset(opts.cameraPreset || 'overview');
    this._camPosCur.copy(this._camPosGoal);
    this._camTgtCur.copy(this._camTgtGoal);
    this.camera.position.copy(this._camPosCur);
    this.camera.lookAt(this._camTgtCur);
    if (this._hoverRing) this._hoverRing.visible = false;
    return this;
  }

  syncState(state, opts = {}) {
    this._lastState = state || {};
    this._justBuiltId = opts?.justBuiltId || null;
    if (opts?.castleTheme && (opts.castleTheme === 'royal' || opts.castleTheme === 'dread') && opts.castleTheme !== this.theme) {
      this.theme = opts.castleTheme;
    }
    this._buildWorldForTheme(this.theme);
    this._applyAtmosphere(this._lastState);
    this._syncPlots(this._lastState);

    if (this._justBuiltId) {
      this._triggerBuildAnimation(this._justBuiltId);
    }
  }

  setCameraPreset(preset = 'overview') {
    const key = CAMERA_PRESETS[preset] ? preset : 'overview';
    this.camPreset = key;
    this._focusOverrideTimer = 0;
    this._dragYawGoal = 0;
    this._dragPitchGoal = 0;
    this._zoomGoal = 1.0;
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
    this._focusOverrideTimer = 0;
    this._dragYawGoal = 0;
    this._dragPitchGoal = 0;
    this._zoomGoal = 1.0;
    this._camPosGoal.set(cfg.x * 0.65, cfg.y + 5.6, cfg.z + 12.6);
    this._camTgtGoal.set(cfg.x, cfg.y + 2.3, cfg.z);
  }

  // 鼠标拖拽微旋与滚轮缩放（平滑阻尼限幅，永不穿模或背离峡谷正面！）
  onPointerDrag(dx = 0, dy = 0) {
    if (!this.active) return;
    if (this.camPreset === 'orbit') this.setCameraPreset('overview');
    this._dragYawGoal = clamp(this._dragYawGoal - dx * 0.0042, -0.58, 0.58);
    this._dragPitchGoal = clamp(this._dragPitchGoal + dy * 0.0026, -0.18, 0.28);
  }

  onWheel(deltaY = 0) {
    if (!this.active) return;
    this._zoomGoal = clamp(this._zoomGoal + Math.sign(deltaY) * 0.08, 0.68, 1.30);
  }

  // 供 perf-engine 空闲分片预热共享材质与烘焙地形缓存，消除首次进城卡顿！
  prewarm(theme = 'royal') {
    if (this._builtTheme) return;
    this._buildWorldForTheme(theme === 'dread' ? 'dread' : 'royal');
    this._syncPlots(this._lastState || { buildings: {} });
  }

  _pickPlot(ndcX, ndcY) {
    if (!this.active || !this._hitboxes.length) return null;
    this._ndc.set(ndcX, ndcY);
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this._hitboxes, false);
    if (!hits.length) return null;
    return hits[0].object?.userData?.buildingId || null;
  }

  onPointerMove(ndcX, ndcY) {
    if (!this.active) return null;
    this._parallaxTargetX = clamp(ndcX, -1, 1);
    this._parallaxTargetY = clamp(ndcY, -1, 1);

    const hitId = this._pickPlot(ndcX, ndcY);
    const changed = hitId !== this.hoveredId;
    this.hoveredId = hitId;

    if (hitId) {
      const cfg = PLOT_LAYOUT[hitId];
      if (this._hoverRing) {
        this._hoverRing.position.set(cfg.x, cfg.y + 0.34, cfg.z);
        this._hoverRingGoalScale = cfg.ringR;
        if (!this._hoverRing.visible || changed) {
          this._hoverRingScale = cfg.ringR * 0.86;
          this._hoverRing.scale.setScalar(this._hoverRingScale);
        }
        this._hoverRing.visible = true;
      }
      const info = this._buildPlotPayload(hitId);
      if (this._onHover) this._onHover(info);
      return info;
    }

    if (this._hoverRing) this._hoverRing.visible = false;
    if (changed && this._onHover) this._onHover(null);
    return null;
  }

  onPointerClick(ndcX, ndcY) {
    if (!this.active) return null;
    const hitId = this._pickPlot(ndcX, ndcY);
    if (!hitId) return null;
    this.hoveredId = hitId;

    const info = this._buildPlotPayload(hitId);
    const payload = {
      id: info.id,
      tab: info.tab,
      built: info.built,
      stage: info.stage,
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
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(dt) {
    if (!this.active) return;
    const d = Math.min(Math.max(dt || 0.016, 0.001), 0.05);
    this._time += d;
    const t = this._time;
    const lerpAmt = 1 - Math.exp(-d * 4.8);

    // 1) 镜头平滑插值（含拖拽轨道偏转与滚轮缩放，100% 零分配！）
    this._parallaxX += (this._parallaxTargetX - this._parallaxX) * lerpAmt;
    this._parallaxY += (this._parallaxTargetY - this._parallaxY) * lerpAmt;
    this._dragYawCur += (this._dragYawGoal - this._dragYawCur) * lerpAmt;
    this._dragPitchCur += (this._dragPitchGoal - this._dragPitchCur) * lerpAmt;
    this._zoomCur += (this._zoomGoal - this._zoomCur) * lerpAmt;

    if (this._focusOverrideTimer > 0) {
      this._focusOverrideTimer = Math.max(0, this._focusOverrideTimer - d);
      this._vScratch.copy(this._focusPos);
      this._vScratch2.copy(this._focusTgt);
    } else if (this.camPreset === 'orbit') {
      const ang = Math.sin(t * 0.24) * 0.56;
      const rad = 30.8 * this._zoomCur;
      this._vScratch.set(Math.sin(ang) * rad, 10.4 + Math.sin(t * 0.36) * 1.0, Math.cos(ang) * rad - 3.0);
      this._vScratch2.set(0.0, 4.9, -3.0);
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
      const ry = Math.max(1.8, oy + this._dragPitchCur * 14.0);
      this._vScratch.set(tx + rx, ty + ry, tz + rz);
      this._vScratch2.set(tx, ty, tz);
    }
    this._camPosCur.lerp(this._vScratch, lerpAmt);
    this._camTgtCur.lerp(this._vScratch2, lerpAmt);
    this.camera.position.copy(this._camPosCur);
    this.camera.lookAt(this._camTgtCur);

    // 2) 着色器时间推进
    if (this._waterMat?.uniforms?.uTime) this._waterMat.uniforms.uTime.value = t;
    if (this._waterfallMat?.uniforms?.uTime) this._waterfallMat.uniforms.uTime.value = t;
    if (this._sunbeamMat?.uniforms?.uTime) this._sunbeamMat.uniforms.uTime.value = t;
    if (this._hoverRingMat?.uniforms?.uTime) this._hoverRingMat.uniforms.uTime.value = t;

    if (this._hoverRing && this._hoverRing.visible) {
      this._hoverRingScale += (this._hoverRingGoalScale - this._hoverRingScale) * (1 - Math.exp(-d * 10));
      const pulse = 1 + Math.sin(t * 4.2) * 0.025;
      this._hoverRing.scale.setScalar(this._hoverRingScale * pulse);
      if (this.hoveredId && this._onHover) {
        const info = this._buildPlotPayload(this.hoveredId);
        if (info) this._onHover(info);
      }
    }

    // 3) 建筑专属动态件
    for (const slot of this._plots.values()) {
      const h = slot.animHooks;
      if (!h) continue;
      if (h.beacon?.material?.uniforms?.uTime) {
        h.beacon.material.uniforms.uTime.value = t;
      }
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
      if (h.beamMat?.uniforms?.uTime) {
        h.beamMat.uniforms.uTime.value = t;
      }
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
          this._burstVel[i * 3 + 1] -= 5.8 * d;
          this._burstPos[i * 3]     += this._burstVel[i * 3] * d;
          this._burstPos[i * 3 + 1] += this._burstVel[i * 3 + 1] * d;
          this._burstPos[i * 3 + 2] += this._burstVel[i * 3 + 2] * d;
        }
        this._burstPoints.geometry.attributes.position.needsUpdate = true;
        this._burstMat.opacity = clamp(this._burstLife / 1.25, 0, 1) * 0.92;
      }
    }

    // 5) 鲜活环境生态动画
    const amb = this._ambient;
    if (amb) {
      const dummy = this._dummy;
      let cIdx = 0;
      for (let i = 0; i < amb.cloudDefs.length; i++) {
        const c = amb.cloudDefs[i];
        const wx = ((c.cx + t * c.spd + 40) % 80) - 40;
        const wy = c.y + Math.sin(t * 0.35 + i) * 0.25;
        for (let j = 0; j < amb.puffOffsets.length; j++) {
          const pf = amb.puffOffsets[j];
          dummy.position.set(wx + pf[0] * c.sc, wy + pf[1] * c.sc, c.z + pf[2] * c.sc);
          dummy.rotation.set(0, i * 0.4, 0);
          dummy.scale.set(pf[3] * c.sc, pf[4] * c.sc, pf[5] * c.sc);
          dummy.updateMatrix();
          amb.cloudMesh.setMatrixAt(cIdx++, dummy.matrix);
        }
      }
      amb.cloudMesh.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < amb.birdDefs.length; i++) {
        const bd = amb.birdDefs[i];
        const a = t * bd.spd + bd.phase;
        const bx = bd.cx + Math.cos(a) * bd.rx;
        const bz = bd.cz + Math.sin(a) * bd.rz;
        const by = bd.y + Math.sin(a * 2.0) * 0.65;
        const dx = -Math.sin(a) * bd.rx;
        const dz = Math.cos(a) * bd.rz;
        const heading = Math.atan2(dx, dz);
        const flap = Math.sin(t * 5.6 + bd.phase * 2.0) * 0.48;

        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, heading, Math.cos(a) * 0.14);
        dummy.scale.setScalar(bd.scale);
        dummy.updateMatrix();
        amb.birdBodies.setMatrixAt(i, dummy.matrix);

        dummy.rotation.set(0, heading, flap);
        dummy.updateMatrix();
        amb.birdWingsL.setMatrixAt(i, dummy.matrix);

        dummy.rotation.set(0, heading, -flap);
        dummy.updateMatrix();
        amb.birdWingsR.setMatrixAt(i, dummy.matrix);
      }
      amb.birdBodies.instanceMatrix.needsUpdate = true;
      amb.birdWingsL.instanceMatrix.needsUpdate = true;
      amb.birdWingsR.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < amb.bannerAnchors.length; i++) {
        const ba = amb.bannerAnchors[i];
        dummy.position.set(ba[0], ba[1], ba[2]);
        dummy.rotation.set(0, Math.sin(t * 2.4 + i * 0.9) * 0.24 + 0.18, Math.sin(t * 3.1 + i) * 0.04);
        dummy.scale.set(ba[3] * (0.95 + Math.sin(t * 3.8 + i) * 0.05), ba[3], ba[3]);
        dummy.updateMatrix();
        amb.bannerMesh.setMatrixAt(i, dummy.matrix);
      }
      amb.bannerMesh.instanceMatrix.needsUpdate = true;

      const hasSmith = !!this._lastState?.buildings?.blacksmith;
      const hasTavern = !!this._lastState?.buildings?.tavern;
      const mp = amb.motePos;
      const ms = amb.moteSeed;
      for (let i = 0; i < amb.moteCount; i++) {
        const kind = ms[i * 4];
        const ph = ms[i * 4 + 1];
        const rad = ms[i * 4 + 2];
        const spd = ms[i * 4 + 3];
        const cyc = (t * spd * 0.48 + ph) % 1.0;

        if (kind === 0) {
          mp[i * 3]     = -16.4 + Math.cos(ph * 3.1 + t * 0.7) * (1.2 + cyc * 1.4);
          mp[i * 3 + 1] = -1.55 + cyc * 2.55;
          mp[i * 3 + 2] =  5.85 + Math.sin(ph * 2.3 + t * 0.6) * (0.9 + cyc * 1.1);
        } else if (kind === 1) {
          if (hasSmith) {
            mp[i * 3]     = 10.4 + Math.cos(ph + t * 1.8) * (0.18 + cyc * 0.85);
            mp[i * 3 + 1] =  5.70 + cyc * 3.4;
            mp[i * 3 + 2] = -1.40 + Math.sin(ph + t * 1.4) * (0.18 + cyc * 0.75);
          } else {
            mp[i * 3 + 1] = -60;
          }
        } else if (kind === 2) {
          if (hasTavern) {
            mp[i * 3]     = -6.30 + cyc * 1.2 + Math.sin(t + ph) * 0.25;
            mp[i * 3 + 1] =  5.00 + cyc * 3.1;
            mp[i * 3 + 2] =  4.25 + Math.cos(t * 0.8 + ph) * 0.25;
          } else {
            mp[i * 3 + 1] = -60;
          }
        } else {
          mp[i * 3]     = Math.sin(t * 0.28 * spd + ph * 2.0) * 14.5;
          mp[i * 3 + 1] = 1.6 + rad * 4.2 + Math.sin(t * 1.3 + ph) * 0.65;
          mp[i * 3 + 2] = 1.5 + Math.cos(t * 0.22 * spd + ph * 1.7) * 7.8;
        }
      }
      amb.motePoints.geometry.attributes.position.needsUpdate = true;
    }

    if (this.theme === 'dread' && this._magmaLight) {
      this._magmaLight.intensity = 4.8 + Math.sin(t * 3.7) * 0.75 + Math.cos(t * 6.1) * 0.40;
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
    return {
      meshes,
      visibleMeshes,
      shadows,
      castShadows: shadows,
      triangles,
      geometries: mem?.geometries ?? 0,
      textures: mem?.textures ?? 0,
      theme: this.theme,
      camPreset: this.camPreset,
      hoveredId: this.hoveredId,
      active: this.active,
      builtCount,
    };
  }

  close() {
    this.active = false;
    this.hoveredId = null;
    this._buildAnim = null;
    this._focusOverrideTimer = 0;
    if (this._hoverRing) this._hoverRing.visible = false;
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
    this._hitboxes.length = 0;
    this._worldGroup = null;
    this._builtTheme = null;
    this._ambient = null;
    this.scene.clear();
  }
}
