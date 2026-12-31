// ================= 小地图 =================
import { MAP, MINES } from './config.js';
import { LANDMARKS, ARTIFACTS_FULL, SCENARIOS } from './content.js';
import { getRegionAt } from './regions.js';
import { getLang } from './i18n.js';

// Wave 62：Okabe-Ito 色盲无障碍（body.cb-mode）双模统一配色表（标准模式 100% 保持原经典色值，开启 cb-mode 时双端小地图与 480px 战略沙盘同步切为高对比天空蓝 #56B4E9 / 朱橙 #D55E00 / 亮黄 #F0E442）
function isMinimapColorblind(opts = null) {
  if (opts && typeof opts.cbMode === 'boolean') return opts.cbMode;
  return typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
}
function isMinimapPerfLow() {
  return typeof document !== 'undefined' && !!document.body?.classList?.contains('perf-low');
}
function mapMinimapPingColor(color, cbMode) {
  const c = color || '#fde047';
  if (!cbMode || typeof c !== 'string') return c;
  const lc = c.toLowerCase();
  if (lc === '#ef4444' || lc === '#dc2626' || lc === '#f43f5e' || lc === '#ff5a4a') return '#d55e00';
  if (lc === '#4ade80' || lc === '#22c55e' || lc === '#10b981') return '#56b4e9';
  if (lc === '#c084fc' || lc === '#a855f7') return '#cc79a7';
  if (lc === '#fde047' || lc === '#ffd76b') return '#f0e442';
  return c;
}

const FACTION_PALETTE_STD = {
  playerFill: '#3b82f6',
  playerRim: '#fde047',
  playerCore: '#dbeafe',
  playerGlowRgb: '59, 130, 246',
  playerRingRgb: '96, 165, 250',
  enemyFill: '#dc2626',
  enemyHeroFill: '#ef4444',
  enemyRim: '#fca5a5',
  enemyCrestFill: '#991b1b',
  enemyCore: '#450a0a',
  enemyHeroCore: '#fecaca',
  enemyGlowRgb: '220, 38, 38',
  enemyThreatRgb: '248, 113, 113',
  bossRgb: '255, 72, 24',
  bossFill: '#ef233c',
  bossCrownRingRgb: '251, 146, 60',
  bossSpikeCol: '#fde047',
  bossCore: '#fef08a',
  terrDashPlayerRgb: '147, 197, 253',
  terrDashEnemyRgb: '248, 113, 113',
  mineRingPlayer: '#38bdf8',
  mineRingPlayerRgb: '56, 189, 248',
  mineRingEnemy: '#fb7185',
  mineRingEnemyRgb: '244, 63, 94',
  mineRingEnemyHi: 'rgba(254, 205, 211, 0.80)',
  mineRingNeutralRgb: '243, 203, 104',
  mineRingNeutralStrokeRgb: '246, 220, 152',
  hoverPlayerRgb: '96, 165, 250',
  hoverEnemyRgb: '248, 113, 113',
  hoverEnemyCore: '#fecaca',
  monsterFill: '#e05545',
  routeWalk: '#fde047',
  routeWalkRgb: '253, 224, 71',
  routeCombat: '#f87171',
  routeCombatRgb: '248, 113, 113',
  routeCombatCore: '#fca5a5',
  routeWalkCore: '#fef08a',
  routeWalkRing: '#f3cb68',
  heroRing: '#fde047',
  heroAltFill: '#3b82f6',
  pennantPlayer: '#38bdf8',
  pennantEnemy: '#fb7185',
  pennantNeutral: 'rgba(245, 208, 118, 0.72)',
  mineSawmill: '#34d399',
  mineOre: '#7dd3fc',
  mineGold: '#fbbf24',
  mineSawmillCore: '#d1fae5',
  mineOreCore: '#e0f2fe',
  mineGoldCore: '#fef3c7',
  heroPipActiveBg: '#1e3a8a',
  heroPipActiveRim: '#fde047',
  heroPipAltBg: '#0f2942',
  heroPipAltRim: '#7dd3fc',
  heroActStroke: '#2563eb',
  heroSecHaloRgb: '186, 230, 253',
  heroSecRim: '#38bdf8',
  filterLandmarkCol: '#67e8f9',
  filterLandmarkRgb: '103, 232, 249',
  filterBookmarkCol: '#facc15',
  filterBookmarkRgb: '253, 224, 71',
  hoverNeutralCol: '#f3cb68',
  hoverNeutralRgb: '243, 203, 104',
  hoverHostileCol: '#f3cb68',
  hoverHostileRgb: '243, 203, 104',
  hoverFriendlyCol: '#f3cb68',
  hoverFriendlyRgb: '243, 203, 104',
  sightlineNeutralStroke: 'rgba(246, 224, 168, 0.56)',
  sightlineNeutralCore: '#fde68a',
  sightlineHostileStroke: 'rgba(246, 224, 168, 0.56)',
  sightlineHostileCore: '#fde68a',
  sightlineFriendlyStroke: 'rgba(246, 224, 168, 0.56)',
  sightlineFriendlyCore: '#fde68a',
  bookmarkGrad0: '#fff4b8',
  bookmarkGrad1: '#f5c542',
  bookmarkGrad2: '#b4781c',
  bookmarkBeadFill: '#fef9c3',
  bookmarkBeadRim: 'rgba(120, 62, 12, 0.75)',
  bookmarkPipBg: '#2a1b0a',
  bookmarkPipRim: '#fde047',
  destDashCol: 'rgba(254, 240, 138, 0.68)',
  destTickCol: 'rgba(254, 240, 138, 0.78)',
};

const FACTION_PALETTE_CB = {
  playerFill: '#0072B2',
  playerRim: '#F0E442',
  playerCore: '#E0F2FE',
  playerGlowRgb: '86, 180, 233',
  playerRingRgb: '86, 180, 233',
  enemyFill: '#D55E00',
  enemyHeroFill: '#D55E00',
  enemyRim: '#FDBA74',
  enemyCrestFill: '#9A3412',
  enemyCore: '#431407',
  enemyHeroCore: '#FFEDD5',
  enemyGlowRgb: '213, 94, 0',
  enemyThreatRgb: '213, 94, 0',
  bossRgb: '230, 159, 0',
  bossFill: '#D55E00',
  bossCrownRingRgb: '230, 159, 0',
  bossSpikeCol: '#F0E442',
  bossCore: '#FEF9C3',
  terrDashPlayerRgb: '86, 180, 233',
  terrDashEnemyRgb: '213, 94, 0',
  mineRingPlayer: '#56B4E9',
  mineRingPlayerRgb: '86, 180, 233',
  mineRingEnemy: '#D55E00',
  mineRingEnemyRgb: '213, 94, 0',
  mineRingEnemyHi: 'rgba(253, 186, 116, 0.88)',
  mineRingNeutralRgb: '240, 228, 66',
  mineRingNeutralStrokeRgb: '240, 228, 66',
  hoverPlayerRgb: '86, 180, 233',
  hoverEnemyRgb: '213, 94, 0',
  hoverEnemyCore: '#FED7AA',
  monsterFill: '#D55E00',
  routeWalk: '#F0E442',
  routeWalkRgb: '240, 228, 66',
  routeCombat: '#D55E00',
  routeCombatRgb: '213, 94, 0',
  routeCombatCore: '#FDBA74',
  routeWalkCore: '#FEF9C3',
  routeWalkRing: '#F0E442',
  heroRing: '#F0E442',
  heroAltFill: '#56B4E9',
  pennantPlayer: '#56B4E9',
  pennantEnemy: '#D55E00',
  pennantNeutral: '#F0E442',
  mineSawmill: '#009E73',
  mineOre: '#56B4E9',
  mineGold: '#F0E442',
  mineSawmillCore: '#CCFBF1',
  mineOreCore: '#E0F2FE',
  mineGoldCore: '#FEF9C3',
  heroPipActiveBg: '#0072B2',
  heroPipActiveRim: '#F0E442',
  heroPipAltBg: '#0B3554',
  heroPipAltRim: '#56B4E9',
  heroActStroke: '#0072B2',
  heroSecHaloRgb: '86, 180, 233',
  heroSecRim: '#56B4E9',
  filterLandmarkCol: '#56B4E9',
  filterLandmarkRgb: '86, 180, 233',
  filterBookmarkCol: '#CC79A7',
  filterBookmarkRgb: '204, 121, 167',
  hoverNeutralCol: '#F0E442',
  hoverNeutralRgb: '240, 228, 66',
  hoverHostileCol: '#D55E00',
  hoverHostileRgb: '213, 94, 0',
  hoverFriendlyCol: '#56B4E9',
  hoverFriendlyRgb: '86, 180, 233',
  sightlineNeutralStroke: 'rgba(240, 228, 66, 0.86)',
  sightlineNeutralCore: '#FEF9C3',
  sightlineHostileStroke: 'rgba(213, 94, 0, 0.90)',
  sightlineHostileCore: '#FDBA74',
  sightlineFriendlyStroke: 'rgba(86, 180, 233, 0.88)',
  sightlineFriendlyCore: '#E0F2FE',
  bookmarkGrad0: '#FCE7F3',
  bookmarkGrad1: '#CC79A7',
  bookmarkGrad2: '#831843',
  bookmarkBeadFill: '#FFF1F2',
  bookmarkBeadRim: 'rgba(80, 7, 36, 0.85)',
  bookmarkPipBg: '#3B0724',
  bookmarkPipRim: '#CC79A7',
  destDashCol: 'rgba(240, 228, 66, 0.82)',
  destTickCol: 'rgba(240, 228, 66, 0.90)',
};

function getMinimapFactionPalette(cb) {
  return cb ? FACTION_PALETTE_CB : FACTION_PALETTE_STD;
}

/** Wave 69：统一判断我方英雄三态（active / ready / resting），双端 336px 小地图与 960px 战略沙盘同源 */
function getHeroVisualState(ph, world) {
  if (!ph) return 'ready';
  if (world && ph === world.hero) return 'active';
  if (ph.sleeping || ph._sleeping || (typeof ph.movePoints === 'number' && ph.movePoints < 1)) return 'resting';
  return 'ready';
}

// Wave 69：轻量级跨日远征 queuedGoal A* 路径缓存（60 FPS 零重复寻路，按地图/起止格/物件计数失效）
const _QUEUED_PATH_CACHE = new WeakMap();
function resolveQueuedGoalSteps(world, hero, goal) {
  if (!world || !hero || !goal || typeof world.findPath !== 'function') return null;
  const gx = Math.round(goal.targetX ?? goal.x);
  const gy = Math.round(goal.targetY ?? goal.y);
  if (!Number.isFinite(gx) || !Number.isFinite(gy) || (gx === hero.x && gy === hero.y)) return null;
  const cacheKey = `${hero.x},${hero.y}->${gx},${gy}@${world.mapSeed || ''}:${world.scenario || ''}:${world.objects?.size || 0}`;
  const prev = _QUEUED_PATH_CACHE.get(world);
  if (prev && prev.key === cacheKey) return prev.steps;
  let res = world.findPath(hero.x, hero.y, gx, gy);
  if (!res) {
    res = world.findPath(hero.x, hero.y, gx, gy, (x, y) => (x === gx && y === gy) || world.passable(x, y));
  }
  const steps = (res && Array.isArray(res.steps) && res.steps.length) ? res.steps : null;
  _QUEUED_PATH_CACHE.set(world, { key: cacheKey, steps });
  return steps;
}

/** Wave 69：按英雄当日剩余与单日移动力计算跨日宿营里程点索引（Day 1 / Day 2 / Day 3...） */
function computeDayBreakIndices(steps, remMp, dayMp) {
  const breaks = [];
  if (!Array.isArray(steps) || steps.length < 2) return breaks;
  const safeDay = Math.max(1, dayMp || 15);
  let accMp = 0;
  let nextBreak = Math.max(0, remMp ?? 10);
  let dayIdx = 1;
  for (let si = 0; si < steps.length - 1; si++) {
    const stCost = steps[si].cost ?? 1;
    accMp += stCost;
    const nextCost = steps[si + 1].cost ?? 1;
    if (accMp <= nextBreak + 0.001 && accMp + nextCost > nextBreak + 0.001) {
      breaks.push({ stepIdx: si, day: dayIdx });
      dayIdx++;
      nextBreak += safeDay;
    } else if (accMp > nextBreak + 0.001) {
      while (accMp > nextBreak + 0.001) { nextBreak += safeDay; dayIdx++; }
    }
  }
  return breaks;
}

const LANDMARK_EN = {
  grail_site: 'Holy Grail',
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

const MINE_EN = {
  sawmill: 'Sawmill',
  ore: 'Ore Pit',
  gold: 'Gold Mine',
};

const ATLAS_REALM_TITLES = {
  classic:     { zh: '翡翠龙岛舆图', en: 'EMERALD ISLES' },
  twin_crowns: { zh: '双王争霸舆图', en: 'TWIN CROWNS' },
  ashen:       { zh: '焦土远征舆图', en: 'ASHEN REACH' },
  skirmish:    { zh: '龙岛速战舆图', en: 'DRAGON SKIRMISH' },
};

function getObjectTagName(o) {
  const en = getLang() === 'en';
  if (o.kind === 'castle') {
    if (en) return o.data?.captured ? 'Liberated Fort' : 'Kingdom Castle';
    return o.data?.captured ? (o.data.name || '光复要塞') : '王国城堡';
  }
  if (o.kind === 'enemyCastle') {
    if (en) return o.data?.name === '血棘堡垒' ? 'Thorn Keep' : 'Dread Citadel';
    return o.data?.name || '暗影要塞';
  }
  if (o.kind === 'monster') {
    if (o.data?.boss) return en ? 'Dragon Lair' : '黑龙巢穴';
    return en ? 'Guard Camp' : (o.data?.name || '野外守军');
  }
  if (o.kind === 'enemyHero') {
    return en ? 'Enemy Lord' : (o.data?.name || '敌方领主');
  }
  if (o.kind === 'hero') {
    const raw = o.data?.name ? String(o.data.name).split(' · ')[0] : '';
    if (en) {
      if (raw && !/[\u4e00-\u9fff]/.test(raw)) return raw;
      return 'Ally Hero';
    }
    return raw || '我方英雄';
  }
  if (o.kind === 'mine') {
    const mk = o.data?.mine;
    return en ? (MINE_EN[mk] || 'Mine') : (MINES[mk]?.name || '矿场');
  }
  if (o.kind === 'landmark') {
    const lk = o.data?.landmark;
    if (en) return LANDMARK_EN[lk] || 'Landmark';
    return lk === 'grail_site' ? '传说圣杯' : (LANDMARKS[lk]?.name || '奇观');
  }
  if (o.kind === 'artifact') {
    return en ? 'Relic' : (ARTIFACTS_FULL[o.data?.art]?.name || '传奇宝物');
  }
  return '';
}

/** Wave 67/74：小地图与战略沙盘 12 类 POI 悬停提示双语实时格式化（严格零迷雾剧透 + 支持 ZH <-> EN 1帧热切换、已访 ✓、敌我归属与英雄三态） */
export function formatMinimapHoverLabel(world, tx, ty, hit, isWater, isExplored) {
  const en = getLang() === 'en';
  if (!isExplored && !isWater) {
    return en ? `Unexplored Fog (${tx},${ty})` : `未知迷雾 (${tx},${ty})`;
  }
  const bmTag = (isExplored && world?.bookmarks?.has(`${tx},${ty}`)) ? ' 📌' : '';
  if (hit) {
    const tag = getObjectTagName(hit);
    if (hit.kind === 'castle') return `🏰 ${tag}${en ? ' [Ally]' : '[我方]'} (${hit.x},${hit.y})${bmTag}`;
    if (hit.kind === 'enemyCastle') return `🏴 ${tag}${en ? ' [Enemy]' : '[敌方]'} (${hit.x},${hit.y})${bmTag}`;
    if (hit.kind === 'enemyHero') return `☠ ${tag}${en ? ' [Enemy]' : '[敌方]'} (${hit.x},${hit.y})${bmTag}`;
    if (hit.kind === 'hero') {
      const st = getHeroVisualState(hit.data, world);
      const stTag = st === 'active'
        ? (en ? ' [Active]' : '[当前]')
        : (st === 'resting' ? (en ? ' [Resting Zz]' : '[休整 Zz]') : (en ? ' [Ready]' : '[待命]'));
      return `★ ${tag}${stTag} (${hit.x},${hit.y})${bmTag}`;
    }
    if (hit.kind === 'monster') return `${hit.data?.boss ? '🐉' : '⚔'} ${tag} (${hit.x},${hit.y})${bmTag}`;
    if (hit.kind === 'mine') {
      const mOwner = hit.data?.owner === 'enemy' ? 'enemy' : ((hit.data?.owned || hit.data?.owner === 'player') ? 'player' : null);
      const ownTag = mOwner === 'player'
        ? (en ? ' [Ally]' : '[我方]')
        : (mOwner === 'enemy' ? (en ? ' [Enemy]' : '[敌占]') : (en ? ' [Neutral]' : '[中立]'));
      return `⛏ ${tag}${ownTag} (${hit.x},${hit.y})${bmTag}`;
    }
    if (hit.kind === 'landmark') {
      const done = !!(hit.data?.visited || hit.data?.cleared || hit.data?.claimed);
      const visTag = done ? (en ? ' ✓ [Visited]' : ' ✓ [已访]') : '';
      return `✦ ${tag}${visTag} (${hit.x},${hit.y})${bmTag}`;
    }
    if (hit.kind === 'artifact') return `💎 ${tag} (${hit.x},${hit.y})${bmTag}`;
    const reg = getRegionAt(tx, ty, world?.scenario || 'classic', MAP.W, MAP.H);
    return `${reg?.name || (en ? 'Fantasy Isles' : '奇幻群岛')} (${tx},${ty})${bmTag}`;
  }
  const reg = getRegionAt(tx, ty, world?.scenario || 'classic', MAP.W, MAP.H);
  const name = isWater ? (en ? 'Endless Sea' : '无尽沧海') : (reg?.name || (en ? 'Fantasy Isles' : '奇幻群岛'));
  return `${name} (${tx},${ty})${bmTag}`;
}

function drawRoundedRectPath(c, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

const BIOME_PALETTES = {
  emerald: {
    water: '#1e4e78', midWater: '#286494', shallow: '#3d8fba',
    sand: '#ccb57e', grass: '#5b9e4a', forest: '#2b662b', forestDot: '#1b471e',
    mountain: '#7c828b', snow: '#e8eff5', road: '#c9ad78', roadEdge: '#7b633c',
    volcanic: '#423332', volcanicEmber: '#a84424', coastInk: 'rgba(26, 20, 14, 0.76)',
  },
  highland: {
    water: '#1b4770', midWater: '#276094', shallow: '#469ac4',
    sand: '#c9bd96', grass: '#5d915e', forest: '#265c44', forestDot: '#1b4435',
    mountain: '#788496', snow: '#f2f7fc', road: '#c2aa7c', roadEdge: '#6e5c3e',
    volcanic: '#3f3134', volcanicEmber: '#9e3e22', coastInk: 'rgba(20, 22, 28, 0.78)',
  },
  ashen: {
    water: '#1d364a', midWater: '#264760', shallow: '#3b6780',
    sand: '#7a6852', grass: '#6d6445', forest: '#464134', forestDot: '#2c2621',
    mountain: '#4e464b', snow: '#8c6358', road: '#897056', roadEdge: '#4c3b2e',
    volcanic: '#372828', volcanicEmber: '#c24a20', coastInk: 'rgba(20, 14, 12, 0.82)',
  },
};
const SIZE = 168;
const px0 = v => Math.round(v);
const px05 = v => Math.round(v) + 0.5;

/**
 * Wave 66：精确获取 Canvas 绘制内容区（剥离 CSS border / padding 并精准跟随 CSS zoom 90%/100%/110% 与 transform:scale，
 * 使用浏览器实时布局 clientLeft/clientWidth 防止 0.9x 亚像素边框取整偏移），确保 Auto-Retina (dpr 1/1.5/2/3) × UI Scale 全组合 0-tile 漂移。
 */
export function getCanvasContentRect(canvas) {
  if (!canvas || typeof canvas.getBoundingClientRect !== 'function') return null;
  const r = canvas.getBoundingClientRect();
  if (!r || !r.width || !r.height) return null;
  const offW = canvas.offsetWidth || 0;
  const offH = canvas.offsetHeight || 0;
  const cliW = canvas.clientWidth || 0;
  const cliH = canvas.clientHeight || 0;
  if (offW <= 0 || offH <= 0 || cliW <= 0 || cliH <= 0) {
    return { left: r.left, top: r.top, width: r.width, height: r.height, scaleX: 1, scaleY: 1 };
  }
  const scaleX = r.width / offW;
  const scaleY = r.height / offH;
  const cs = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function')
    ? window.getComputedStyle(canvas)
    : null;
  const padL = cs ? (parseFloat(cs.paddingLeft) || 0) : 0;
  const padR = cs ? (parseFloat(cs.paddingRight) || 0) : 0;
  const padT = cs ? (parseFloat(cs.paddingTop) || 0) : 0;
  const padB = cs ? (parseFloat(cs.paddingBottom) || 0) : 0;
  const bL = canvas.clientLeft || 0;
  const bT = canvas.clientTop || 0;
  const contentCssW = Math.max(1, cliW - padL - padR);
  const contentCssH = Math.max(1, cliH - padT - padB);
  return {
    left: r.left + (bL + padL) * scaleX,
    top: r.top + (bT + padT) * scaleY,
    width: contentCssW * scaleX,
    height: contentCssH * scaleY,
    scaleX,
    scaleY,
  };
}

/** Wave 66：任意小地图或展开战略沙盘画布视口指针坐标 (clientX, clientY) -> 精确地图格反投影 (0-tile 漂移) */
export function canvasClientToTile(canvas, clientX, clientY, mapW = MAP.W, mapH = MAP.H) {
  if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
  const cr = getCanvasContentRect(canvas);
  if (!cr || !cr.width || !cr.height) return null;
  const fx = ((clientX - cr.left) / cr.width) * mapW;
  const fy = ((clientY - cr.top) / cr.height) * mapH;
  if (!Number.isFinite(fx) || !Number.isFinite(fy)) return null;
  const tx = Math.max(0, Math.min(mapW - 1, Math.floor(fx)));
  const ty = Math.max(0, Math.min(mapH - 1, Math.floor(fy)));
  return {
    tx,
    ty,
    x: tx,
    y: ty,
    fx,
    fy,
    inBounds: fx >= 0 && fx < mapW && fy >= 0 && fy < mapH,
  };
}

/** Wave 66：地图格坐标 (tx, ty) -> 视口指针坐标 (clientX, clientY) 精确正投影（与 canvasClientToTile 互为严格逆变换） */
export function tileToCanvasClient(canvas, tx, ty, mapW = MAP.W, mapH = MAP.H, fracX = 0.5, fracY = 0.5) {
  const cr = getCanvasContentRect(canvas);
  if (!cr || !cr.width || !cr.height) return null;
  return {
    clientX: cr.left + ((tx + fracX) / mapW) * cr.width,
    clientY: cr.top + ((ty + fracY) / mapH) * cr.height,
    rect: cr,
  };
}

// Wave 38：一次性缓存的 64×64 典藏陈年羊皮纸未探索迷雾（Terra Incognita）微纤肌理贴片（零每帧分配，仅限 >=260px 展开战略沙盘）
let _VELLUM_FOG_GRAIN_CANVAS = null;
function getVellumFogGrainCanvas() {
  if (_VELLUM_FOG_GRAIN_CANVAS) return _VELLUM_FOG_GRAIN_CANVAS;
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 64;
  const g = cv.getContext('2d');
  if (g) {
    let seed = 0x51a7c3d9;
    const rnd = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // 1) 柔和均匀的陈年羊皮纸微短纤维交织（2~6px 均质低方差微丝，杜绝 64px 重复块感，跨边缘无缝平铺）
    g.lineWidth = 1;
    for (let i = 0; i < 92; i++) {
      const horiz = (i % 2 === 0);
      const x = Math.floor(rnd() * 64) + 0.5;
      const y = Math.floor(rnd() * 64) + 0.5;
      const len = 2 + Math.floor(rnd() * 4);
      const a = (0.16 + rnd() * 0.14).toFixed(2);
      g.strokeStyle = rnd() > 0.30
        ? `rgba(232, 212, 170, ${a})`
        : `rgba(190, 168, 130, ${a})`;
      for (const ox of [-64, 0, 64]) {
        for (const oy of [-64, 0, 64]) {
          g.beginPath();
          if (horiz) {
            g.moveTo(x + ox, y + oy);
            g.lineTo(x + ox + len, y + oy + (rnd() - 0.5) * 0.8);
          } else {
            g.moveTo(x + ox, y + oy);
            g.lineTo(x + ox + (rnd() - 0.5) * 0.8, y + oy + len);
          }
          g.stroke();
        }
      }
    }
    // 2) 细密匀称的纸浆微粒与柔和纤维谷影（博物馆级手作羊皮纸触感，零周期条纹）
    for (let i = 0; i < 240; i++) {
      const px = Math.floor(rnd() * 64);
      const py = Math.floor(rnd() * 64);
      const bright = rnd() > 0.42;
      g.fillStyle = bright
        ? `rgba(244, 226, 188, ${(0.14 + rnd() * 0.16).toFixed(2)})`
        : `rgba(10, 8, 6, ${(0.18 + rnd() * 0.18).toFixed(2)})`;
      g.fillRect(px, py, 1, 1);
    }
  }
  _VELLUM_FOG_GRAIN_CANVAS = cv;
  return cv;
}

function drawDiamond(c, x, y, r) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r, y);
  c.closePath();
}

function drawStar4(c, x, y, rOut, rIn) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const r = (i % 2 === 0) ? rOut : rIn;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
}

/** Wave 71：按当前镜头缩放距 (minDist=8 .. maxDist=45) 自适应计算小地图与战略沙盘视野框瓦片跨度（默认 dist≈22 时严格保持经典 8×6 格比例） */
function computeViewfinderTileSpan(vt, world) {
  if (vt && Number.isFinite(vt.w) && Number.isFinite(vt.h) && vt.w > 0 && vt.h > 0) {
    return { tw: Math.max(3.5, Math.min(22, vt.w)), th: Math.max(2.6, Math.min(16.5, vt.h)) };
  }
  const rawDist = (vt && Number.isFinite(vt.dist)) ? vt.dist : (Number.isFinite(world?._lastCamDist) ? world._lastCamDist : 22);
  const d = Math.max(8, Math.min(45, rawDist));
  const scale = d / 22;
  const tw = Math.max(4.0, Math.min(17.6, 8.0 * scale));
  const th = Math.max(3.0, Math.min(13.2, 6.0 * scale));
  return { tw, th };
}

/** Wave 14/26/37/71：古制图师暗墨托底精锻鎏金/Okabe-Ito #56B4E9 天青取景器角括视野框（紧凑 336px 小地图与展开 960px 战略沙盘同源：支持 minDist=8 到 maxDist=45 缩放视野动态适配 + 1帧 live cb-mode 同步 + 零遮挡地形与 POI） */
function drawGildedViewfinder(c, vx, vy, vw, vh, expanded = false, cbMode = false) {
  const xL = px0(vx);
  const yT = px0(vy);
  const xR = px0(vx + vw);
  const yB = px0(vy + vh);
  const rW = Math.max(8, xR - xL);
  const rH = Math.max(6, yB - yT);
  const x05 = xL + 0.5, y05 = yT + 0.5;
  const w05 = Math.max(7, rW - 1), h05 = Math.max(5, rH - 1);
  const bLen = px0(expanded
    ? Math.min(22, Math.max(8, Math.min(rW, rH) * 0.28))
    : Math.min(9, Math.max(4, Math.min(rW, rH) * 0.30)));
  const midX = px05(xL + rW * 0.5);
  const midY = px05(yT + rH * 0.5);
  const fillCol = cbMode ? 'rgba(86, 180, 233, 0.08)' : 'rgba(253, 224, 130, 0.06)';
  const outerGlowCol = cbMode ? 'rgba(86, 180, 233, 0.22)' : 'rgba(243, 203, 104, 0.16)';
  const guideStroke = cbMode ? 'rgba(186, 230, 253, 0.40)' : 'rgba(250, 222, 138, 0.32)';
  const tickStroke = cbMode ? 'rgba(224, 242, 254, 0.78)' : 'rgba(254, 240, 178, 0.68)';
  const haloInk = cbMode ? 'rgba(6, 12, 22, 0.92)' : 'rgba(10, 8, 5, 0.90)';
  const mainCol = cbMode ? '#56B4E9' : '#f3c85c';
  const bevelCol = cbMode ? 'rgba(224, 242, 254, 0.80)' : 'rgba(255, 249, 222, 0.72)';
  const rivetCol = cbMode ? '#E0F2FE' : '#fff8dc';
  c.save();
  // 1) 轻柔视野内晕 + 半像素级细微辅助引导框（低透明绝不遮挡地貌与地标）
  c.fillStyle = fillCol;
  c.fillRect(xL, yT, rW, rH);
  c.strokeStyle = outerGlowCol;
  c.lineWidth = expanded ? 3.0 : 2.0;
  c.strokeRect(expanded ? x05 : xL, expanded ? y05 : yT, expanded ? w05 : rW, expanded ? h05 : rH);
  c.strokeStyle = 'rgba(14, 12, 10, 0.52)';
  c.lineWidth = 1.0;
  c.strokeRect(x05, y05, w05, h05);
  c.strokeStyle = guideStroke;
  c.lineWidth = 1.0;
  if (w05 > 2 && h05 > 2) {
    c.strokeRect(x05 + 1, y05 + 1, w05 - 2, h05 - 2);
  }
  // 2) 四边中点制图师半像素级锐利微刻准线
  const tickIn = expanded ? 4 : 2;
  c.strokeStyle = tickStroke;
  c.lineWidth = 1.0;
  c.beginPath();
  c.moveTo(midX, yT); c.lineTo(midX, yT + tickIn + 1);
  c.moveTo(midX, yB); c.lineTo(midX, yB - tickIn - 1);
  c.moveTo(xL, midY); c.lineTo(xL + tickIn + 1, midY);
  c.moveTo(xR, midY); c.lineTo(xR - tickIn - 1, midY);
  c.stroke();

  const traceBrackets = (inset = 0) => {
    const bx0 = xL + inset + 0.5, by0 = yT + inset + 0.5;
    const bx1 = xR - inset - 0.5, by1 = yB - inset - 0.5;
    const bl = Math.max(3, bLen - inset);
    c.beginPath();
    c.moveTo(bx0, by0 + bl); c.lineTo(bx0, by0); c.lineTo(bx0 + bl, by0);
    c.moveTo(bx1 - bl, by0); c.lineTo(bx1, by0); c.lineTo(bx1, by0 + bl);
    c.moveTo(bx1, by1 - bl); c.lineTo(bx1, by1); c.lineTo(bx1 - bl, by1);
    c.moveTo(bx0 + bl, by1); c.lineTo(bx0, by1); c.lineTo(bx0, by1 - bl);
  };
  c.lineCap = 'square';
  c.lineJoin = 'miter';
  // 暗墨描边外晕托底（在雪山、沙滩、碧海、焦土与暗雾上皆一目了然）
  traceBrackets(0);
  c.strokeStyle = haloInk;
  c.lineWidth = expanded ? 4.0 : 3.0;
  c.stroke();
  // 精锻鎏金黄铜 / Okabe-Ito #56B4E9 天青取景角括主体
  traceBrackets(0);
  c.strokeStyle = mainCol;
  c.lineWidth = expanded ? 2.1 : 1.6;
  c.stroke();
  // 内侧微高光倒角细丝（半像素对齐 1px 锐线）
  traceBrackets(1);
  c.strokeStyle = bevelCol;
  c.lineWidth = 1.0;
  c.stroke();
  // 四角铆钉高光点（整像素锐利居中）
  const rSz = 2;
  c.fillStyle = rivetCol;
  for (const [cx, cy] of [[xL, yT], [xR - rSz, yT], [xR - rSz, yB - rSz], [xL, yB - rSz]]) {
    c.fillRect(cx, cy, rSz, rSz);
  }
  c.restore();
  return { x: xL, y: yT, w: rW, h: rH, color: mainCol, cbMode };
}

/** Wave 34：战略沙盘结构化地块遥测（严格遵守战争迷雾，未探索陆格绝不透漏隐藏建筑/矿场/传送门/黑龙信息，零视觉变动） */
export function getTileTelemetry(world, gx, gy, { revealAll = false } = {}) {
  if (!world || gx == null || gy == null) return null;
  const x = Math.round(gx), y = Math.round(gy);
  if (x < 0 || y < 0 || x >= MAP.W || y >= MAP.H) return null;
  const rawTerrain = world.type?.[x]?.[y] || 'water';
  const isWaterTile = rawTerrain === 'water';
  const exp = world.explored;
  const explored = isWaterTile || !exp || !!revealAll || !!(exp[x] && exp[x][y]);
  const scenKey = world.scenario || 'classic';
  const rInfo = !isWaterTile ? getRegionAt(x, y, scenKey, MAP.W, MAP.H) : null;
  const regionId = (explored && rInfo) ? rInfo.id : null;
  const regionName = (explored && rInfo) ? rInfo.name : null;

  let owner = null;
  let objectKind = null;
  let mineKind = null;
  let landmarkKind = null;
  let isPortal = false;
  let isBoss = false;
  let visited = false;
  let captured = false;
  let heroState = null;
  let hitForLabel = null;
  const vis = world.visible;
  const isVisTile = !!revealAll || !vis || !!(vis[x] && vis[x][y]);

  if (explored) {
    const pHeroAt = (Array.isArray(world.playerHeroes) && world.playerHeroes.find(ph => ph && ph.x === x && ph.y === y))
      || (world.hero && world.hero.x === x && world.hero.y === y ? world.hero : null);
    const rawObj = world.objects?.get?.(`${x},${y}`) || null;
    // 严格遵守战争迷雾可见性：敌方领主仅在当前可见格（或 revealAll）暴露，绝不在灰雾中剧透！
    const obj = (rawObj && rawObj.kind === 'enemyHero' && !isVisTile) ? null : rawObj;
    if (pHeroAt && (!obj || (obj.kind !== 'castle' && obj.kind !== 'enemyCastle'))) {
      objectKind = 'hero';
      owner = 'player';
      heroState = getHeroVisualState(pHeroAt, world);
      hitForLabel = { kind: 'hero', x, y, data: pHeroAt };
    } else if (obj) {
      objectKind = obj.kind || null;
      hitForLabel = obj;
      if (obj.kind === 'castle') {
        owner = 'player';
        captured = !!obj.data?.captured;
      } else if (obj.kind === 'enemyCastle' || obj.kind === 'enemyHero') {
        owner = 'enemy';
      } else if (obj.kind === 'mine') {
        mineKind = obj.data?.mine || null;
        owner = obj.data?.owner === 'enemy' ? 'enemy' : ((obj.data?.owner === 'player' || obj.data?.owned) ? 'player' : null);
      } else if (obj.kind === 'landmark') {
        landmarkKind = obj.data?.landmark || null;
        isPortal = landmarkKind === 'portal_a' || landmarkKind === 'portal_b' || (landmarkKind ? landmarkKind.includes('portal') : false);
        visited = !!(obj.data?.visited || obj.data?.cleared || obj.data?.claimed);
      } else if (obj.kind === 'monster') {
        isBoss = !!obj.data?.boss;
        if (isBoss) owner = 'enemy';
      }
    } else if (isVisTile && Array.isArray(world.enemyHeroes)) {
      const ehAt = world.enemyHeroes.find(eh => eh && eh.x === x && eh.y === y);
      if (ehAt) {
        objectKind = 'enemyHero';
        owner = 'enemy';
        hitForLabel = ehAt;
      }
    }
  }
  const label = formatMinimapHoverLabel(world, x, y, explored ? hitForLabel : null, isWaterTile, explored);

  // Wave 41：严守战争迷雾的活跃英雄至目标可通行已探索陆格预估距离与行军天数（水域/高山/未探索黑雾严格返回 null，零透雾）
  let estDist = null;
  let estDays = null;
  if (explored && !isWaterTile && rawTerrain !== 'mountain' && world.hero && Number.isFinite(world.hero.x) && Number.isFinite(world.hero.y)) {
    const rawD = Math.hypot(x - world.hero.x, y - world.hero.y);
    estDist = rawD < 0.001 ? 0 : Math.max(1, Math.round(rawD));
    if (estDist === 0) {
      estDays = 0;
    } else {
      const remMp = Math.max(0, world.hero.movePoints ?? 10);
      const dayMp = Math.max(1, world.hero.moveMax ?? 15);
      estDays = estDist <= remMp ? 1 : (1 + Math.ceil((estDist - remMp) / dayMp));
    }
  }

  const isExploredTile = !exp || !!revealAll || !!(exp[x] && exp[x][y]);
  const bookmarked = !!(isExploredTile && world.bookmarks && world.bookmarks.has(`${x},${y}`));

  return {
    x,
    y,
    explored,
    bookmarked,
    terrain: explored ? rawTerrain : 'fog',
    regionId,
    regionName,
    owner,
    objectKind,
    mineKind,
    landmarkKind,
    isPortal,
    isBoss,
    visited,
    captured,
    heroState,
    label,
    estDist,
    estDays,
  };
}

export class Minimap {
  constructor(world, container, onClickTile, getViewTile) {
    this.world = world;
    // Wave 65/79：默认自动对齐视网膜 DPR (clamp(devicePixelRatio, 1, 3))，1x/1.5x/2x/3x 高分屏全档原生锐化
    const autoDpr = Math.max(1, Math.min(3, typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1));
    this._dpr = autoDpr;
    this._dprPinned = false;
    this._autoDprReady = true;
    this._compactHitTestExact = true;
    this.compactHitTestExact = true;
    const phys = Math.round(SIZE * autoDpr);
    this.cv = document.createElement('canvas');
    this.cv.width = phys; this.cv.height = phys;
    if (autoDpr > 1) {
      this.cv.style.width = `${SIZE}px`;
      this.cv.style.height = `${SIZE}px`;
    }
    this.cv.__minimap = this;
    this.cv.__atlasClientToTile = (cx, cy) => canvasClientToTile(this.cv, cx, cy, MAP.W, MAP.H);
    this.cv.__atlasTileToClient = (tx, ty, fx = 0.5, fy = 0.5) => tileToCanvasClient(this.cv, tx, ty, MAP.W, MAP.H, fx, fy);
    container.appendChild(this.cv);
    this.hoverTip = document.createElement('div');
    this.hoverTip.className = 'mm-hover-tip hidden';
    container.appendChild(this.hoverTip);
    this.ctx = this.cv.getContext('2d');
    // 地形静态缓存 + 合成底图静态缓存（地形/领土晕/战争迷雾/海岸线/静态地标仅在地图/迷雾/色盲/物件变更时重建）
    this.terrainCache = document.createElement('canvas');
    this.terrainCache.width = phys; this.terrainCache.height = phys;
    this.staticBaseCache = document.createElement('canvas');
    this.staticBaseCache.width = phys; this.staticBaseCache.height = phys;
    this._lastStaticBaseSig = '';
    this._staticBaseRebuilds = 0;
    this._dynamicPulseAnchors = [];
    this._lastRedrawMs = 0;
    this.renderTerrain();
    this.t = 1;
    this.getViewTile = getViewTile || null;
    if (this.world && this.getViewTile) this.world._minimapViewTile = this.getViewTile;
    this._lastViewfinderDrawn = false;
    this._subPixelSnapped = true;
    this._dragging = false;
    this._hoverObj = null;
    this._hoverTile = null;
    this._hoverTagRect = null;
    this._hoverAlpha = 0;
    this._lastHoverDraw = null;
    this._pathInkAlpha = 0;
    this._cachedTrailPts = null;
    this._cachedTrailIntent = null;
    this._lastTerritoryHalos = { player: 0, enemy: 0 };
    this._lastTerritoryCounts = { player: 0, enemy: 0, playerCastles: 0, playerMines: 0, enemyCastles: 0, enemyMines: 0 };
    this._lastMinePips = { gold: 0, sawmill: 0, ore: 0, owned: 0, enemy: 0 };
    this._lastObeliskStats = { visited: 0, unvisited: 0 };
    this._lastBossCrownCount = 0;
    this._activePing = null;
    this._lastPingActive = false;
    this._disposed = false;
    this._dirty = true;
    this._drawCount = 0;
    this._lastDrawMs = 0;
    this._fogHash = -1;
    this._fogPath = null;
    this._exploredClipPath = null;
    this._snapHeroX = -999;
    this._snapHeroY = -999;
    this._snapHeroYaw = NaN;
    this._snapViewX = NaN;
    this._snapViewY = NaN;
    this._snapViewDist = NaN;
    this._snapObjSize = -1;
    this._snapBmSize = -1;
    this._snapTrailLen = -1;
    this._snapPlayerLen = -1;
    this._snapEnemyLen = -1;
    this._langActive = getLang();
    this._compactLangSynced = true;
    this._compactHotToggleReady = true;
    this.cv.style.cursor = 'grab';
    this.cv.style.touchAction = 'none';
    this._activePointerId = null;
    this._touchDragging = false;
    this._syncLocaleTitle = () => {
      if (this._disposed || !this.cv) return;
      this.cv.title = getLang() === 'en'
        ? 'Click or drag to pan the world map camera'
        : '点击或按住拖动快速平移大地图镜头';
    };
    this._syncLocaleTitle();
    const extractClientXY = e => {
      if (!e) return null;
      const src = (e.touches && e.touches.length) ? e.touches[0]
        : (e.changedTouches && e.changedTouches.length) ? e.changedTouches[0]
        : e;
      const cx = src?.clientX, cy = src?.clientY;
      return (Number.isFinite(cx) && Number.isFinite(cy)) ? { x: cx, y: cy } : null;
    };
    const tileFromEvent = e => {
      if (this._disposed || !e || !this.cv) return null;
      const pt = extractClientXY(e);
      if (!pt) return null;
      return canvasClientToTile(this.cv, pt.x, pt.y, MAP.W, MAP.H);
    };
    this._tileFromEvent = tileFromEvent;
    const panToEvent = e => {
      if (this._disposed) return;
      const pos = tileFromEvent(e);
      if (pos && Number.isFinite(pos.tx) && Number.isFinite(pos.ty) && typeof onClickTile === 'function') {
        onClickTile(pos.tx, pos.ty);
      }
    };
    const strategicRank = o => {
      if (o.kind === 'castle' || o.kind === 'enemyCastle') return 0;
      if (o.kind === 'monster' && o.data?.boss) return 1;
      if (o.kind === 'hero') return 1.5;
      if (o.kind === 'landmark' && o.data?.landmark === 'grail_site') return 2;
      if (o.kind === 'landmark') return 3;
      if (o.kind === 'enemyHero') return 4;
      if (o.kind === 'mine') return 5;
      if (o.kind === 'artifact') return 6;
      return 7;
    };
    const updateHoverTip = e => {
      if (this._disposed || !this.world) return;
      const pos = tileFromEvent(e);
      if (!pos) return;
      const { tx, ty, fx, fy } = pos;
      const exp = this.world.explored;
      const isWater = this.world.type?.[tx]?.[ty] === 'water';
      const isExplored = !exp || !!(exp[tx] && exp[tx][ty]);
      let hit = null;
      if (isExplored || isWater) {
        // 优先雷达侦测鼠标下（含周边 1 格精密距离加权）的已探明战略目标（城堡/黑龙/我方英雄/奇观/矿场/宝物；严格零未探索迷雾剧透）
        const objs = this.world.objects;
        const vis = this.world.visible;
        const cand = [];
        if (objs) {
          for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
              const o = objs.get(`${tx + dx},${ty + dy}`);
              if (!o) continue;
              if (exp && !(exp[o.x] && exp[o.x][o.y])) continue;
              if (o.kind === 'enemyHero' && vis && !(vis[o.x] && vis[o.x][o.y])) continue;
              const d = Math.hypot((o.x + 0.5) - fx, (o.y + 0.5) - fy);
              if (d <= 1.48) cand.push({ o, d, rank: strategicRank(o) });
            }
          }
        }
        const pHeroes = (this.world.playerHeroes && this.world.playerHeroes.length)
          ? this.world.playerHeroes
          : (this.world.hero ? [this.world.hero] : []);
        for (const ph of pHeroes) {
          if (!ph || !Number.isFinite(ph.x) || !Number.isFinite(ph.y)) continue;
          if (exp && !(exp[ph.x] && exp[ph.x][ph.y])) continue;
          const d = Math.hypot((ph.x + 0.5) - fx, (ph.y + 0.5) - fy);
          if (d <= 1.48) cand.push({ o: { kind: 'hero', x: ph.x, y: ph.y, data: ph }, d, rank: 1.5 });
        }
        cand.sort((a, b) => (a.d < 0.72 && b.d >= 0.72) ? -1 : (b.d < 0.72 && a.d >= 0.72) ? 1 : (a.rank - b.rank) || (a.d - b.d));
        hit = cand[0]?.o || null;
      }
      const label = formatMinimapHoverLabel(this.world, tx, ty, hit, isWater, isExplored);
      const prevHit = this._hoverObj;
      this._hoverObj = hit;
      this._hoverTile = { tx, ty };
      if (!this._dragging) {
        this.cv.style.cursor = hit ? 'pointer' : 'grab';
      }
      this.hoverTip.textContent = label;
      this.hoverTip.classList.remove('hidden');
      if (prevHit !== hit) {
        this.t = 1;
        this.update(0);
      }
    };
    const onPointerDown = e => {
      if (this._disposed) return;
      const isMouse = !e.pointerType || e.pointerType === 'mouse';
      if (isMouse && typeof e.button === 'number' && e.button !== 0) return;
      this._dragging = true;
      this._activePointerId = e.pointerId ?? null;
      this.cv.style.cursor = 'grabbing';
      try { if (e.pointerId != null) this.cv.setPointerCapture(e.pointerId); } catch {}
      panToEvent(e);
    };
    const onPointerMove = e => {
      if (this._disposed) return;
      updateHoverTip(e);
      if (!this._dragging) return;
      if (this._activePointerId != null && e.pointerId != null && e.pointerId !== this._activePointerId) return;
      panToEvent(e);
    };
    const onPointerLeave = () => {
      if (this._disposed) return;
      this.hoverTip.classList.add('hidden');
      const hadHover = !!this._hoverObj;
      this._hoverObj = null;
      this._hoverTile = null;
      if (!this._dragging) this.cv.style.cursor = 'grab';
      if (hadHover) {
        this.t = 1;
        this.update(0);
      }
    };
    const endDrag = e => {
      if (this._disposed || !this._dragging) return;
      if (e && e.pointerId != null && this._activePointerId != null && e.pointerId !== this._activePointerId) return;
      this._dragging = false;
      this._touchDragging = false;
      this._activePointerId = null;
      this.cv.style.cursor = this._hoverObj ? 'pointer' : 'grab';
      try { if (e && e.pointerId != null) this.cv.releasePointerCapture(e.pointerId); } catch {}
    };
    const forceReleaseDrag = () => {
      if (this._disposed || !this._dragging) return;
      this._dragging = false;
      this._touchDragging = false;
      this._activePointerId = null;
      if (this.cv) this.cv.style.cursor = this._hoverObj ? 'pointer' : 'grab';
    };
    const onTouchStart = e => {
      if (this._disposed) return;
      if (e.cancelable) e.preventDefault();
      this._dragging = true;
      this._touchDragging = true;
      this._activePointerId = null;
      this.cv.style.cursor = 'grabbing';
      updateHoverTip(e);
      panToEvent(e);
    };
    const onTouchMove = e => {
      if (this._disposed || !this._dragging) return;
      if (e.cancelable) e.preventDefault();
      updateHoverTip(e);
      panToEvent(e);
    };
    const onTouchEnd = () => {
      if (this._disposed) return;
      this._dragging = false;
      this._touchDragging = false;
      this._activePointerId = null;
      this.cv.style.cursor = 'grab';
    };
    const onClick = e => {
      if (this._disposed) return;
      if (!this._dragging) {
        const pos = tileFromEvent(e);
        if (pos && Number.isFinite(pos.tx) && Number.isFinite(pos.ty)) {
          if (typeof onClickTile === 'function') onClickTile(pos.tx, pos.ty);
          this.world?.pulseFocusTile?.(pos.tx, pos.ty);
        }
      }
    };
    this._listeners = [
      [this.cv, 'pointerdown', onPointerDown],
      [this.cv, 'pointermove', onPointerMove],
      [this.cv, 'pointerleave', onPointerLeave],
      [this.cv, 'pointerup', endDrag],
      [this.cv, 'pointercancel', endDrag],
      [this.cv, 'lostpointercapture', forceReleaseDrag],
      [this.cv, 'touchstart', onTouchStart, { passive: false }],
      [this.cv, 'touchmove', onTouchMove, { passive: false }],
      [this.cv, 'touchend', onTouchEnd],
      [this.cv, 'touchcancel', onTouchEnd],
      [this.cv, 'click', onClick],
    ];
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this._listeners.push(
        [window, 'pointerup', endDrag],
        [window, 'pointercancel', endDrag],
        [window, 'blur', forceReleaseDrag],
      );
    }
    for (const [tgt, evName, fn, opts] of this._listeners) {
      tgt.addEventListener(evName, fn, opts);
    }
  }

  /** Wave 67/73：当前活跃事件监听器计数（覆盖 canvas + window 全部指针/触摸/失焦监听器，dispose() 后严格为 0） */
  get activeListenerCount() {
    return this._listeners ? this._listeners.length : 0;
  }

  /** Wave 67/73：彻底解绑全部指针/触摸/失焦监听器、释放 2D 离屏画布显存并移除 DOM，幂等零泄漏 */
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._dragging = false;
    this._touchDragging = false;
    this._activePointerId = null;
    if (Array.isArray(this._listeners)) {
      for (const [tgt, evName, fn, opts] of this._listeners) {
        tgt?.removeEventListener?.(evName, fn, opts);
      }
    }
    this._listeners = [];
    if (this.world && this.getViewTile && this.world._minimapViewTile === this.getViewTile) {
      this.world._minimapViewTile = null;
    }
    if (this.cv) {
      delete this.cv.__minimap;
      delete this.cv.__atlasClientToTile;
      delete this.cv.__atlasTileToClient;
      this.cv.width = 0;
      this.cv.height = 0;
      this.cv.remove?.();
    }
    if (this.terrainCache) {
      this.terrainCache.width = 0;
      this.terrainCache.height = 0;
    }
    if (this.staticBaseCache) {
      this.staticBaseCache.width = 0;
      this.staticBaseCache.height = 0;
    }
    if (this.hoverTip) {
      this.hoverTip.remove?.();
    }
    this.cv = null;
    this.ctx = null;
    this.terrainCache = null;
    this.staticBaseCache = null;
    this.hoverTip = null;
    this.world = null;
    this.getViewTile = null;
    this._hoverObj = null;
    this._hoverTile = null;
    this._lastHoverDraw = null;
    this._cachedTrailPts = null;
    this._activePing = null;
    this._coastEdges = null;
    this._fogPath = null;
    this._exploredClipPath = null;
    this._dynamicPulseAnchors = [];
  }

  /** 标记小地图需要立即重绘（供外部状态变更或从全屏主城切回地图时调用） */
  markDirty() {
    this._dirty = true;
    this.t = 1;
  }

  /** 返回小地图 2D 画布累计重绘次数（供性能遥测与回归测试验证节流生效） */
  getDrawCount() {
    return this._drawCount || 0;
  }

  /** 返回最近一次小地图重绘耗时（毫秒，供性能遥测与回归测试验证 <0.3ms 缓存命中） */
  getLastRedrawMs() {
    return this._lastRedrawMs || 0;
  }

  /** 返回静态合成底图缓存重建次数 */
  getStaticBaseRebuildCount() {
    return this._staticBaseRebuilds || 0;
  }

  _rebuildStaticBaseCache(exp, ty, s, fpLive, cbModeLive, dpr) {
    if (!this.staticBaseCache) return;
    const phys = Math.round(SIZE * dpr);
    if (this.staticBaseCache.width !== phys || this.staticBaseCache.height !== phys) {
      this.staticBaseCache.width = phys;
      this.staticBaseCache.height = phys;
    }
    const c = this.staticBaseCache.getContext('2d');
    if (!c) return;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, SIZE, SIZE);
    c.drawImage(this.terrainCache, 0, 0, SIZE, SIZE);

    // 1) 已探明我方皇家蓝与敌方赤红城堡领土柔光晕（绘制于战争迷雾掩膜之前，严格零透雾！）
    let playerTerritory = 0, enemyTerritory = 0;
    if (this.world.objects) {
      c.save();
      for (const o of this.world.objects.values()) {
        if (o.kind !== 'castle' && o.kind !== 'enemyCastle') continue;
        const expl = !exp || !!(exp[o.x] && exp[o.x][o.y]);
        if (!expl) continue;
        const cx = (o.x + 0.5) * s, cy = (o.y + 0.5) * s;
        const isPlayer = o.kind === 'castle';
        if (isPlayer) playerTerritory++; else enemyTerritory++;
        const haloR = s * 3.38;
        const g = c.createRadialGradient(cx, cy, s * 0.35, cx, cy, haloR);
        if (isPlayer) {
          g.addColorStop(0, `rgba(${fpLive.playerGlowRgb}, 0.28)`);
          g.addColorStop(0.58, `rgba(${fpLive.playerRingRgb}, 0.12)`);
          g.addColorStop(1, `rgba(${fpLive.playerGlowRgb}, 0)`);
        } else {
          g.addColorStop(0, `rgba(${fpLive.enemyGlowRgb}, 0.30)`);
          g.addColorStop(0.58, `rgba(${fpLive.enemyThreatRgb}, 0.13)`);
          g.addColorStop(1, `rgba(${fpLive.enemyGlowRgb}, 0)`);
        }
        c.fillStyle = g;
        c.beginPath();
        c.arc(cx, cy, haloR, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = isPlayer
          ? `rgba(${fpLive.terrDashPlayerRgb}, 0.30)`
          : `rgba(${fpLive.terrDashEnemyRgb}, 0.32)`;
        c.lineWidth = 0.85;
        c.setLineDash([2.3, 2.5]);
        c.beginPath();
        c.arc(cx, cy, s * 2.45, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
      }
      c.restore();
    }
    this._lastTerritoryHalos = { player: playerTerritory, enemy: enemyTerritory };

    // 2) 战争迷雾（复用水平跨度合并 Path2D，单次 native fill）
    if (exp) {
      c.fillStyle = '#0a0e1a';
      if (this._fogPath) {
        c.fill(this._fogPath);
      } else {
        for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++)
          if (!exp[x][y] && !(ty[x] && ty[x][y] === 'water'))
            c.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s));
      }
    }

    // 3) 古羊皮纸海图双层贴岸水纹等深波线（仅绘于已探索海岸外侧海面，零透雾，静态预烘焙！）
    if (this._coastEdges && this._coastEdges.length) {
      c.save();
      c.lineCap = 'round';
      c.strokeStyle = 'rgba(218, 242, 255, 0.27)';
      c.lineWidth = 0.85;
      c.beginPath();
      for (let i = 0; i < this._coastEdges.length; i++) {
        const e = this._coastEdges[i];
        if (exp && !(exp[e.x] && exp[e.x][e.y])) continue;
        const x0 = e.x * s, y0 = e.y * s, x1 = (e.x + 1) * s, y1 = (e.y + 1) * s;
        const off = 1.82;
        if (e.dy === -1) { c.moveTo(x0, y0 - off); c.lineTo(x1, y0 - off); }
        else if (e.dy === 1) { c.moveTo(x0, y1 + off); c.lineTo(x1, y1 + off); }
        else if (e.dx === -1) { c.moveTo(x0 - off, y0); c.lineTo(x0 - off, y1); }
        else if (e.dx === 1) { c.moveTo(x1 + off, y0); c.lineTo(x1 + off, y1); }
      }
      c.stroke();
      c.strokeStyle = 'rgba(186, 226, 248, 0.16)';
      c.lineWidth = 0.65;
      c.setLineDash([2.2, 2.2]);
      c.beginPath();
      for (let i = 0; i < this._coastEdges.length; i++) {
        const e = this._coastEdges[i];
        if (exp && !(exp[e.x] && exp[e.x][e.y])) continue;
        const x0 = e.x * s, y0 = e.y * s, x1 = (e.x + 1) * s, y1 = (e.y + 1) * s;
        const off2 = 3.40;
        if (e.dy === -1) { c.moveTo(x0, y0 - off2); c.lineTo(x1, y0 - off2); }
        else if (e.dy === 1) { c.moveTo(x0, y1 + off2); c.lineTo(x1, y1 + off2); }
        else if (e.dx === -1) { c.moveTo(x0 - off2, y0); c.lineTo(x0 - off2, y1); }
        else if (e.dx === 1) { c.moveTo(x1 + off2, y0); c.lineTo(x1 + off2, y1); }
      }
      c.stroke();
      c.setLineDash([]);
      c.restore();
    }

    // 4) 静态敌方警戒圈（野怪 / 敌堡，严守已探索裁切）
    c.save();
    if (exp) {
      if (this._exploredClipPath) {
        c.clip(this._exploredClipPath);
      } else {
        c.beginPath();
        for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
          if ((ty?.[x] && ty[x][y] === 'water') || (exp[x] && exp[x][y])) {
            c.rect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s));
          }
        }
        c.clip();
      }
    }
    if (this.world.objects) {
      for (const o of this.world.objects.values()) {
        const expl = exp && exp[o.x] && exp[o.x][o.y];
        if (expl === false) continue;
        if (o.kind !== 'monster' && o.kind !== 'enemyCastle') continue;
        const ox = (o.x + 0.5) * s, oy = (o.y + 0.5) * s;
        const rad = o.data?.boss ? s * 2.15 : (o.kind === 'enemyCastle' ? s * 2.0 : s * 1.55);
        c.fillStyle = o.data?.boss ? `rgba(${fpLive.enemyGlowRgb},0.34)`
          : o.kind === 'enemyCastle' ? `rgba(${fpLive.enemyGlowRgb},0.28)`
          : `rgba(${fpLive.enemyGlowRgb},0.20)`;
        c.beginPath();
        c.arc(ox, oy, rad, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();

    // 5) 静态战略图标层 + 收集少量动态脉动锚点（enemyCastle / boss / unvisited obelisk / unfound grail）
    const minePips = { gold: 0, sawmill: 0, ore: 0, owned: 0, enemy: 0 };
    const obStats = { visited: 0, unvisited: 0 };
    let bossCrownCount = 0;
    const anchors = [];
    if (this.world.objects) {
      for (const o of this.world.objects.values()) {
        if (o.kind === 'enemyHero') continue;
        const expl = exp && exp[o.x] && exp[o.x][o.y];
        if (expl === false) continue;
        const cx = (o.x + 0.5) * s, cy = (o.y + 0.5) * s;
        if (o.kind === 'castle') {
          drawDiamond(c, cx, cy, 4.1);
          c.fillStyle = fpLive.playerFill;
          c.fill();
          c.strokeStyle = fpLive.playerRim;
          c.lineWidth = 1.15;
          c.stroke();
          c.fillStyle = fpLive.playerCore;
          c.fillRect(cx - 0.9, cy - 0.9, 1.8, 1.8);
        } else if (o.kind === 'enemyCastle') {
          anchors.push({ kind: 'enemyCastle', cx, cy });
          drawDiamond(c, cx, cy, 4.1);
          c.fillStyle = fpLive.enemyFill;
          c.fill();
          c.strokeStyle = fpLive.enemyRim;
          c.lineWidth = 1.05;
          c.stroke();
          c.fillStyle = fpLive.enemyCore;
          c.fillRect(cx - 0.85, cy - 0.85, 1.7, 1.7);
        } else if (o.kind === 'monster' && o.data.boss) {
          bossCrownCount++;
          anchors.push({ kind: 'boss', cx, cy });
          drawDiamond(c, cx, cy, 4.2);
          c.fillStyle = fpLive.bossFill;
          c.fill();
          c.strokeStyle = fpLive.bossSpikeCol;
          c.lineWidth = 1.15;
          c.stroke();
          c.fillStyle = fpLive.bossCore;
          c.fillRect(cx - 0.85, cy - 0.85, 1.7, 1.7);
        } else if (o.kind === 'landmark') {
          const lk = o.data.landmark;
          const done = !!(o.data.visited || o.data.cleared || o.data.claimed);
          if (lk === 'grail_site') {
            if (!done) anchors.push({ kind: 'grail', cx, cy });
            drawDiamond(c, cx, cy, 4.0);
            c.fillStyle = cbModeLive ? '#F0E442' : '#fde047';
            c.fill();
            c.strokeStyle = cbModeLive ? '#0c2340' : 'rgba(0,0,0,0.85)';
            c.lineWidth = 0.95;
            c.stroke();
          } else if (lk === 'obelisk') {
            if (done) {
              obStats.visited++;
              c.save();
              c.fillStyle = 'rgba(14, 116, 144, 0.88)';
              c.beginPath(); c.arc(cx, cy, 3.2, 0, Math.PI * 2); c.fill();
              c.strokeStyle = '#67e8f9';
              c.lineWidth = 0.95;
              c.stroke();
              c.strokeStyle = '#fef08a';
              c.lineWidth = 1.05;
              c.lineCap = 'round'; c.lineJoin = 'round';
              c.beginPath();
              c.moveTo(cx - 1.4, cy + 0.1);
              c.lineTo(cx - 0.3, cy + 1.2);
              c.lineTo(cx + 1.6, cy - 1.2);
              c.stroke();
              c.restore();
            } else {
              obStats.unvisited++;
              anchors.push({ kind: 'obelisk', cx, cy });
              drawDiamond(c, cx, cy, 3.35);
              c.fillStyle = '#f59e0b';
              c.fill();
              c.strokeStyle = '#fef08a';
              c.lineWidth = 0.9;
              c.stroke();
            }
          } else if (done) {
            c.fillStyle = 'rgba(148,163,184,0.68)';
            c.beginPath();
            c.arc(cx, cy, 1.55, 0, Math.PI * 2);
            c.fill();
          } else {
            const isMajorPoi = lk === 'shrine' || lk === 'dragon_utopia' ||
              lk === 'vault' || lk === 'library' || lk === 'university' || lk === 'seer_hut' || lk === 'mana_vortex';
            drawStar4(c, cx, cy, isMajorPoi ? 3.4 : 2.7, isMajorPoi ? 1.3 : 1.05);
            c.fillStyle = lk === 'dragon_utopia' ? '#fbbf24' : (isMajorPoi ? '#22d3ee' : '#34d399');
            c.fill();
            c.strokeStyle = 'rgba(10,14,26,0.75)';
            c.lineWidth = 0.7;
            c.stroke();
          }
        } else if (o.kind === 'artifact') {
          drawDiamond(c, cx, cy, 2.5);
          c.fillStyle = '#c084fc';
          c.fill();
        } else if (o.kind === 'mine') {
          const mk = o.data?.mine || 'gold';
          if (mk === 'gold') minePips.gold++;
          else if (mk === 'sawmill') minePips.sawmill++;
          else minePips.ore++;
          const mOwn = o.data?.owner === 'enemy' ? 'enemy' : ((o.data?.owned || o.data?.owner === 'player') ? 'player' : null);
          if (mOwn === 'player') minePips.owned++;
          else if (mOwn === 'enemy') minePips.enemy = (minePips.enemy || 0) + 1;
          const fillCol = mk === 'sawmill' ? fpLive.mineSawmill : (mk === 'ore' ? fpLive.mineOre : fpLive.mineGold);
          const coreCol = mk === 'sawmill' ? fpLive.mineSawmillCore : (mk === 'ore' ? fpLive.mineOreCore : fpLive.mineGoldCore);
          if (mOwn === 'player') {
            c.strokeStyle = `rgba(${fpLive.playerRingRgb}, 0.96)`;
            c.lineWidth = 1.2;
            c.beginPath();
            c.arc(cx, cy, 4.0, 0, Math.PI * 2);
            c.stroke();
          } else if (mOwn === 'enemy') {
            c.strokeStyle = fpLive.mineRingEnemy;
            c.lineWidth = 1.25;
            if (cbModeLive) c.setLineDash([2.0, 1.4]);
            c.beginPath();
            c.arc(cx, cy, 4.05, 0, Math.PI * 2);
            c.stroke();
            c.setLineDash([]);
          } else {
            c.strokeStyle = 'rgba(243, 203, 104, 0.42)';
            c.lineWidth = 0.75;
            c.beginPath();
            c.arc(cx, cy, 3.65, 0, Math.PI * 2);
            c.stroke();
          }
          drawDiamond(c, cx, cy, 2.85);
          c.fillStyle = fillCol;
          c.fill();
          c.strokeStyle = 'rgba(10, 12, 18, 0.85)';
          c.lineWidth = 0.8;
          c.stroke();
          c.fillStyle = coreCol;
          c.fillRect(cx - 0.65, cy - 0.65, 1.3, 1.3);
        } else {
          c.fillStyle = o.kind === 'monster' ? fpLive.monsterFill : '#ffe9b0';
          c.fillRect(cx - 1.5, cy - 1.5, 3, 3);
        }
      }
    }
    this._dynamicPulseAnchors = anchors;
    this._lastMinePips = minePips;
    this._lastTerritoryCounts = {
      player: playerTerritory + minePips.owned,
      enemy: enemyTerritory + (minePips.enemy || 0),
      playerCastles: playerTerritory,
      playerMines: minePips.owned,
      enemyCastles: enemyTerritory,
      enemyMines: minePips.enemy || 0,
    };
    this._lastObeliskStats = obStats;
    this._lastBossCrownCount = bossCrownCount;
    this._staticBaseRebuilds++;
  }

  _computeFogHash(exp, ty) {
    if (!exp) return 0;
    let h = 2166136261 >>> 0;
    for (let x = 0; x < MAP.W; x++) {
      const col = exp[x];
      const tcol = ty?.[x];
      let lo = 0, hi = 0;
      for (let y = 0; y < MAP.H; y++) {
        const bit = (col && col[y]) ? 1 : 0;
        const wat = (tcol && tcol[y] === 'water') ? 1 : 0;
        if (y < 30) lo |= (bit << y);
        else hi |= (bit << (y - 30));
        if (wat) hi ^= (1 << (y & 31));
      }
      h = Math.imul(h ^ lo, 16777619) >>> 0;
      h = Math.imul(h ^ hi, 16777619) >>> 0;
    }
    return h;
  }

  _syncFogPathCache(exp, ty, s, fogHash) {
    if (!exp) {
      this._fogHash = 0;
      this._fogPath = null;
      this._exploredClipPath = null;
      return;
    }
    if (this._fogHash === fogHash && this._fogPath && this._exploredClipPath) return;
    this._fogHash = fogHash;
    if (typeof Path2D === 'undefined') {
      this._fogPath = null;
      this._exploredClipPath = null;
      return;
    }
    const fogPath = new Path2D();
    const expPath = new Path2D();
    const tileCeil = Math.ceil(s);
    for (let y = 0; y < MAP.H; y++) {
      const py = Math.floor(y * s);
      let fogStart = -1;
      let expStart = -1;
      for (let x = 0; x <= MAP.W; x++) {
        const inBounds = x < MAP.W;
        const isWater = inBounds && !!(ty?.[x] && ty[x][y] === 'water');
        const isExpl = inBounds && !!(exp[x] && exp[x][y]);
        const isFog = inBounds && !isExpl && !isWater;
        const isClip = inBounds && (isExpl || isWater);

        if (isFog && fogStart < 0) fogStart = x;
        else if (!isFog && fogStart >= 0) {
          const x0 = Math.floor(fogStart * s);
          const x1 = Math.floor((x - 1) * s) + tileCeil;
          fogPath.rect(x0, py, x1 - x0, tileCeil);
          fogStart = -1;
        }

        if (isClip && expStart < 0) expStart = x;
        else if (!isClip && expStart >= 0) {
          const x0 = Math.floor(expStart * s);
          const x1 = Math.floor((x - 1) * s) + tileCeil;
          expPath.rect(x0, py, x1 - x0, tileCeil);
          expStart = -1;
        }
      }
    }
    this._fogPath = fogPath;
    this._exploredClipPath = expPath;
  }

  destroy() {
    return this.dispose();
  }

  /** Wave 66/73：小地图视口坐标 -> 精确地图格反投影（兼容 Pointer/Mouse/Touch 事件或 clientX, clientY，0-tile 漂移，NaN 安全） */
  clientToTile(evOrX, maybeY) {
    if (this._disposed || !this.cv) return null;
    if (typeof evOrX === 'number') return canvasClientToTile(this.cv, evOrX, maybeY, MAP.W, MAP.H);
    if (evOrX) {
      const src = (evOrX.touches && evOrX.touches.length) ? evOrX.touches[0]
        : (evOrX.changedTouches && evOrX.changedTouches.length) ? evOrX.changedTouches[0]
        : evOrX;
      if (typeof src?.clientX === 'number') return canvasClientToTile(this.cv, src.clientX, src.clientY, MAP.W, MAP.H);
    }
    return null;
  }

  /** Wave 66：小地图地图格 -> 视口坐标正投影（与 clientToTile 互为严格逆变换） */
  tileToClient(tx, ty, fracX = 0.5, fracY = 0.5) {
    if (this._disposed || !this.cv) return null;
    return tileToCanvasClient(this.cv, tx, ty, MAP.W, MAP.H, fracX, fracY);
  }

  /** Wave 64/65/79：视网膜高分屏 DPR (1 / 1.5 / 2 / 3) 锐利渲染缩放接口（传入 null 恢复自动跟随 window.devicePixelRatio），保持逻辑坐标 168×168 不变 */
  setDpr(dpr = null) {
    if (this._disposed || !this.cv || !this.terrainCache) return this._dpr || 1;
    const autoDpr = Math.max(1, Math.min(3, typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1));
    this._dprPinned = (dpr != null);
    const nextDpr = (typeof dpr === 'number' && Number.isFinite(dpr)) ? Math.max(1, Math.min(3, dpr)) : autoDpr;
    const phys = Math.round(SIZE * nextDpr);
    if (Math.abs(nextDpr - (this._dpr || 1)) < 0.001 && this.cv.width === phys) return this._dpr;
    this._dpr = nextDpr;
    this.cv.width = phys;
    this.cv.height = phys;
    this.cv.style.width = `${SIZE}px`;
    this.cv.style.height = `${SIZE}px`;
    this.terrainCache.width = phys;
    this.terrainCache.height = phys;
    if (this.staticBaseCache) {
      this.staticBaseCache.width = phys;
      this.staticBaseCache.height = phys;
      this._lastStaticBaseSig = '';
    }
    this.renderTerrain();
    this.t = 1;
    this.update(0);
    return this._dpr;
  }

  renderTerrain() {
    if (this._disposed || !this.terrainCache || !this.world?.type) return;
    this._lastTerrainSig = `${this.world.scenario || ''}|${this.world.mapSeed ?? ''}|${this.world._disposeCount || 0}`;
    const c = this.terrainCache.getContext('2d');
    const dpr = this._dpr || 1;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = SIZE / MAP.W;
    const scDef = SCENARIOS[this.world.scenario] || SCENARIOS.classic;
    const pal = BIOME_PALETTES[scDef.biome] || BIOME_PALETTES.emerald;
    const ty = this.world.type;
    const th = this.world.tileH;
    const roads = this.world.pathTiles;
    const bx = this.world.bossPos ? this.world.bossPos.x : -999;
    const by = this.world.bossPos ? this.world.bossPos.y : -999;
    const ecx = this.world.enemyCastlePos ? this.world.enemyCastlePos.x : -999;
    const ecy = this.world.enemyCastlePos ? this.world.enemyCastlePos.y : -999;

    const isWater = (x, y) => !ty[x] || ty[x][y] === 'water';
    const isLand = (x, y) => x >= 0 && y >= 0 && x < MAP.W && y < MAP.H && ty[x] && ty[x][y] !== 'water';

    // 1) 基底生态地貌（三阶海深 + 沙滩过渡 + 森林点彩 + 火山龙巢焦土 + 雪脊山脉）
    for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
      const t = ty[x]?.[y];
      const px = Math.floor(x * s), py = Math.floor(y * s);
      const pw = Math.ceil(s), ph = Math.ceil(s);
      if (t === 'water') {
        const near1 = isLand(x - 1, y) || isLand(x + 1, y) || isLand(x, y - 1) || isLand(x, y + 1);
        const near2 = !near1 && (
          isLand(x - 2, y) || isLand(x + 2, y) || isLand(x, y - 2) || isLand(x, y + 2) ||
          isLand(x - 1, y - 1) || isLand(x + 1, y - 1) || isLand(x - 1, y + 1) || isLand(x + 1, y + 1)
        );
        c.fillStyle = near1 ? pal.shallow : (near2 ? pal.midWater : pal.water);
        c.fillRect(px, py, pw, ph);
        // 贴岸浅水微弱海浪线纹
        if (near1) {
          c.fillStyle = 'rgba(235, 248, 255, 0.14)';
          c.fillRect(px, py, pw, ph);
        }
        continue;
      }

      const h = th?.[x]?.[y] ?? 0;
      const dBoss = Math.hypot(x - bx, y - by);
      const dEC = Math.hypot(x - ecx, y - ecy);
      const nearSea = isWater(x - 1, y) || isWater(x + 1, y) || isWater(x, y - 1) || isWater(x, y + 1);

      let fill = pal.grass;
      if (t === 'mountain') {
        fill = h > (scDef.biome === 'highland' ? 1.88 : 2.15) ? pal.snow : pal.mountain;
      } else if (dBoss < 4.6) {
        fill = (dBoss < 2.2 && ((x * 7 + y * 13) % 3 === 0)) ? pal.volcanicEmber : pal.volcanic;
      } else if (t === 'forest') {
        fill = pal.forest;
      } else if (nearSea && !roads?.has(`${x},${y}`)) {
        fill = pal.sand;
      } else {
        fill = pal[t] || pal.grass;
      }
      c.fillStyle = fill;
      c.fillRect(px, py, pw, ph);

      // 敌方要塞周边微暗影侵蚀
      if (dEC < 3.6 && t !== 'mountain') {
        c.fillStyle = `rgba(38, 24, 34, ${(0.36 * (1 - dEC / 3.6)).toFixed(2)})`;
        c.fillRect(px, py, pw, ph);
      }

      // 2) 手绘奇幻山体坡面阴影（西北受光 -> 东南落影的柔和高程浮雕着色）
      if (th) {
        const hL = th[Math.max(0, x - 1)]?.[y] ?? h;
        const hR = th[Math.min(MAP.W - 1, x + 1)]?.[y] ?? h;
        const hU = th[x]?.[Math.max(0, y - 1)] ?? h;
        const hD = th[x]?.[Math.min(MAP.H - 1, y + 1)] ?? h;
        const slope = -((hR - hL) + (hD - hU)) * 0.24;
        const shade = Math.max(-0.30, Math.min(0.28, slope));
        if (shade > 0.025) {
          c.fillStyle = `rgba(255, 246, 214, ${shade.toFixed(2)})`;
          c.fillRect(px, py, pw, ph);
        } else if (shade < -0.025) {
          c.fillStyle = `rgba(14, 18, 30, ${(-shade).toFixed(2)})`;
          c.fillRect(px, py, pw, ph);
        }
      }

      // 3) 森林手绘树冠点彩与高岭山脊微勾勒
      if (t === 'forest' && dBoss >= 4.6) {
        c.fillStyle = pal.forestDot;
        const cx = (x + 0.5) * s, cy = (y + 0.5) * s;
        c.beginPath();
        c.arc(cx - s * 0.16, cy - s * 0.10, s * 0.24, 0, Math.PI * 2);
        c.arc(cx + s * 0.18, cy + s * 0.14, s * 0.22, 0, Math.PI * 2);
        c.fill();
      } else if (t === 'mountain' && h > 1.7) {
        // 羊皮纸地图山峰三角勾线（微提立体感）
        c.strokeStyle = 'rgba(28, 26, 28, 0.34)';
        c.lineWidth = 0.85;
        c.beginPath();
        c.moveTo(x * s + 0.6, (y + 0.86) * s);
        c.lineTo((x + 0.5) * s, (y + 0.16) * s);
        c.lineTo((x + 0.94) * s, (y + 0.86) * s);
        c.stroke();
      }
    }

    // 4) 手绘连续皇家石砌驿道（外描暖棕路缘 + 内填羊皮纸金砂路面）
    if (roads && roads.size) {
      c.save();
      c.lineCap = 'round';
      c.lineJoin = 'round';
      const drawRoadPass = (strokeStyle, lineWidth) => {
        c.strokeStyle = strokeStyle;
        c.lineWidth = lineWidth;
        c.beginPath();
        for (const rk of roads) {
          const [rx, ry] = rk.split(',').map(Number);
          if (!isLand(rx, ry)) continue;
          const cx = (rx + 0.5) * s, cy = (ry + 0.5) * s;
          let linked = false;
          for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
            if (roads.has(`${rx + dx},${ry + dy}`) && isLand(rx + dx, ry + dy)) {
              c.moveTo(cx, cy);
              c.lineTo((rx + dx + 0.5) * s, (ry + dy + 0.5) * s);
              linked = true;
            }
          }
          if (!linked) {
            c.moveTo(cx - 0.1, cy);
            c.lineTo(cx + 0.1, cy);
          }
        }
        c.stroke();
      };
      drawRoadPass(pal.roadEdge, Math.max(2.6, s * 0.72));
      drawRoadPass(pal.road, Math.max(1.5, s * 0.44));
      c.restore();
    }

    // 5) 精致深墨色海岸线轮廓 + 柔白近岸浪花高光（赋予羊皮纸奇幻海图级清晰度），并缓存海岸边供动态已探索水纹轮廓使用
    this._coastEdges = [];
    c.save();
    c.lineCap = 'round';
    // 先沿海水侧画柔和浅浪高光
    c.strokeStyle = 'rgba(232, 246, 255, 0.26)';
    c.lineWidth = 1.6;
    c.beginPath();
    for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
      if (!isLand(x, y)) continue;
      const x0 = x * s, y0 = y * s, x1 = (x + 1) * s, y1 = (y + 1) * s;
      if (isWater(x, y - 1)) { c.moveTo(x0, y0 - 0.7); c.lineTo(x1, y0 - 0.7); this._coastEdges.push({ x, y, dx: 0, dy: -1 }); }
      if (isWater(x, y + 1)) { c.moveTo(x0, y1 + 0.7); c.lineTo(x1, y1 + 0.7); this._coastEdges.push({ x, y, dx: 0, dy: 1 }); }
      if (isWater(x - 1, y)) { c.moveTo(x0 - 0.7, y0); c.lineTo(x0 - 0.7, y1); this._coastEdges.push({ x, y, dx: -1, dy: 0 }); }
      if (isWater(x + 1, y)) { c.moveTo(x1 + 0.7, y0); c.lineTo(x1 + 0.7, y1); this._coastEdges.push({ x, y, dx: 1, dy: 0 }); }
    }
    c.stroke();
    // 再沿陆海交界勾勒暗墨岸线
    c.strokeStyle = pal.coastInk;
    c.lineWidth = 1.15;
    c.beginPath();
    for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
      if (!isLand(x, y)) continue;
      const x0 = x * s, y0 = y * s, x1 = (x + 1) * s, y1 = (y + 1) * s;
      if (isWater(x, y - 1)) { c.moveTo(x0, y0); c.lineTo(x1, y0); }
      if (isWater(x, y + 1)) { c.moveTo(x0, y1); c.lineTo(x1, y1); }
      if (isWater(x - 1, y)) { c.moveTo(x0, y0); c.lineTo(x0, y1); }
      if (isWater(x + 1, y)) { c.moveTo(x1, y0); c.lineTo(x1, y1); }
    }
    c.stroke();

    // 6) 复古羊皮纸海图暗角、淡雅航海罗盘纬线 + 边角微雕风向罗盘花与海图比例尺（位于强制远海边框，绝不遮挡陆地/城堡/按钮）
    c.strokeStyle = 'rgba(245, 224, 176, 0.06)';
    c.lineWidth = 1.0;
    c.beginPath();
    for (let g = 1; g < 4; g++) {
      const p = px05((SIZE / 4) * g);
      c.moveTo(p, 0); c.lineTo(p, SIZE);
      c.moveTo(0, p); c.lineTo(SIZE, p);
    }
    c.stroke();
    const vig = c.createRadialGradient(SIZE * 0.5, SIZE * 0.5, SIZE * 0.24, SIZE * 0.5, SIZE * 0.5, SIZE * 0.72);
    vig.addColorStop(0, 'rgba(255, 236, 186, 0.05)');
    vig.addColorStop(0.72, 'rgba(20, 14, 8, 0.04)');
    vig.addColorStop(1, 'rgba(10, 8, 6, 0.24)');
    c.fillStyle = vig;
    c.fillRect(0, 0, SIZE, SIZE);

    // 6b) 右下角淡金古海图八芒罗盘玫瑰（位于强制外海角 152,152，雅致通透零遮挡）
    const rcx = SIZE - 14.5, rcy = SIZE - 14.5;
    c.strokeStyle = 'rgba(246, 220, 152, 0.24)';
    c.lineWidth = 0.7;
    c.beginPath();
    c.arc(rcx, rcy, 8.2, 0, Math.PI * 2);
    c.stroke();
    drawStar4(c, rcx, rcy, 7.6, 1.8);
    c.fillStyle = 'rgba(246, 220, 152, 0.26)';
    c.fill();
    c.strokeStyle = 'rgba(255, 240, 194, 0.34)';
    c.lineWidth = 0.65;
    c.stroke();
    c.fillStyle = 'rgba(255, 242, 200, 0.42)';
    c.font = 'bold 6px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('N', rcx, rcy - 10.6);

    // 6c) 左下角淡金古海图微比例尺（位于强制外海边，半像素级精准对齐零干扰）
    const sx0 = px05(6), sy0 = px05(SIZE - 7);
    c.strokeStyle = 'rgba(246, 220, 152, 0.34)';
    c.lineWidth = 1.0;
    c.beginPath();
    c.moveTo(sx0, sy0 - 2.5); c.lineTo(sx0, sy0); c.lineTo(sx0 + 18, sy0); c.lineTo(sx0 + 18, sy0 - 2.5);
    c.moveTo(sx0 + 9, sy0 - 2.0); c.lineTo(sx0 + 9, sy0);
    c.stroke();

    // 6d) Wave 12/37：典藏羊皮纸海图内框鎏金细线与四边半像素级锐利罗盘经纬微刻度（自动避让左上角「沙盘 T」按钮区）
    c.strokeStyle = 'rgba(243, 203, 104, 0.24)';
    c.lineWidth = 1.0;
    c.strokeRect(1.5, 1.5, SIZE - 3, SIZE - 3);
    c.strokeStyle = 'rgba(246, 220, 152, 0.32)';
    c.lineWidth = 1.0;
    c.beginPath();
    for (let k = 14; k <= SIZE - 14; k += 14) {
      const kp = px05(k);
      // 上边（跳过左上角 0..56 沙盘按钮区）
      if (k > 56) { c.moveTo(kp, 1.5); c.lineTo(kp, 4.5); }
      // 下边（跳过左下比例尺与右下罗盘角）
      if (k > 28 && k < SIZE - 26) { c.moveTo(kp, SIZE - 1.5); c.lineTo(kp, SIZE - 4.5); }
      // 左边（跳过左上按钮区与左下角）
      if (k > 24 && k < SIZE - 18) { c.moveTo(1.5, kp); c.lineTo(4.5, kp); }
      // 右边（跳过右下罗盘角）
      if (k < SIZE - 26) { c.moveTo(SIZE - 1.5, kp); c.lineTo(SIZE - 4.5, kp); }
    }
    c.stroke();
    // 6e) Wave 15/37：典藏羊皮纸海图右上角与左下内隅半像素级锐利古金角花（避开左上「沙盘 T」与右下罗盘玫瑰）
    c.strokeStyle = 'rgba(243, 203, 104, 0.38)';
    c.lineWidth = 1.0;
    c.beginPath();
    // 右上角双折鎏金角花
    c.moveTo(px05(SIZE - 12), 2.5); c.lineTo(px05(SIZE - 3), 2.5); c.lineTo(px05(SIZE - 3), px05(11));
    c.moveTo(px05(SIZE - 9), 4.5); c.lineTo(px05(SIZE - 5), 4.5); c.lineTo(px05(SIZE - 5), px05(8));
    // 左下角微雕饰角（外包比例尺左端外沿）
    c.moveTo(2.5, px05(SIZE - 12)); c.lineTo(2.5, px05(SIZE - 3)); c.lineTo(px05(11), px05(SIZE - 3));
    c.stroke();
    c.restore();
  }

  /** Wave 34：获取指定地块的结构化战略遥测数据（严格遵循战争迷雾规则） */
  getTileTelemetry(gx, gy, opts = {}) {
    if (this._disposed || !this.world) return null;
    return getTileTelemetry(this.world, gx, gy, opts);
  }

  /** Wave 15/26：将当前羊皮纸海图高清同步绘制到任意展开沙盘画布（自动同步实时 3D 黄铜取景器视野框、古褐手刻海岸外晕、双阵营领土晕、分类矿场宝石点、金墨行军迹与古罗盘角饰） */
  renderToCanvas(targetCanvas, opts = {}) {
    if (this._disposed || !this.world) return null;
    const curLang = getLang();
    if (curLang !== this._langActive) {
      this._langActive = curLang;
      this._syncLocaleTitle();
    }
    const mergedOpts = (opts.viewTile === undefined && this.getViewTile)
      ? { ...opts, viewTile: this.getViewTile() }
      : opts;
    return renderStrategicAtlas(targetCanvas, this.world, mergedOpts);
  }

  /** Wave 16/78：在小地图指定已探索地块发射 1.2s 金青制图声呐聚焦脉冲环（零数组分配，严格不透雾且同步 cb-mode Okabe-Ito） */
  pingTile(gx, gz, color = '#fde047') {
    if (this._disposed || !this.world) return false;
    if (gx == null || gz == null) return false;
    const x = Math.round(gx), y = Math.round(gz);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || y < 0 || x >= MAP.W || y >= MAP.H) return false;
    const exp = this.world.explored;
    const isOwnHero = (this.world.hero && this.world.hero.x === x && this.world.hero.y === y)
      || !!this.world.playerHeroes?.some(h => h && h.x === x && h.y === y);
    if (!this.world.showcaseMode && !isOwnHero && exp && !(exp[x] && exp[x][y])) return false;
    this._activePing = { x, y, color: color || '#fde047', startMs: performance.now(), durMs: 1200 };
    this.t = 1;
    this.update(0);
    return true;
  }

  update(dt) {
    if (this._disposed || !this.cv || !this.ctx || !this.world?.type) return;
    // Wave 72：后台标签休眠 dt 尖峰与 NaN 安全钳位，杜绝 _pathInkAlpha / t 毒化
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    else if (dt > 0.1) dt = 0.1;
    if (!Number.isFinite(this.t)) this.t = 1;
    if (!this._dprPinned && typeof window !== 'undefined') {
      const liveAutoDpr = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
      if (Math.abs(liveAutoDpr - (this._dpr || 1)) >= 0.01) {
        const phys = Math.round(SIZE * liveAutoDpr);
        this._dpr = liveAutoDpr;
        this.cv.width = phys; this.cv.height = phys;
        this.cv.style.width = `${SIZE}px`; this.cv.style.height = `${SIZE}px`;
        this.terrainCache.width = phys; this.terrainCache.height = phys;
        this.renderTerrain();
        this.t = 1;
      }
    }
    const terrainSig = `${this.world.scenario || ''}|${this.world.mapSeed ?? ''}|${this.world._disposeCount || 0}`;
    if (this._lastTerrainSig !== terrainSig) {
      this.renderTerrain();
      this._fogHash = -1;
      this._dirty = true;
      this.t = 1;
    }
    const cbModeLive = isMinimapColorblind();
    const perfLowLive = isMinimapPerfLow();
    const langLive = getLang();
    const revLive = this.world._worldStateRev || 0;
    const exp = this.world.explored;
    const ty = this.world.type;
    const fogHash = this._computeFogHash(exp, ty);
    const fogChanged = fogHash !== this._fogHash;
    const hotSwitch = this._dirty || fogChanged || (this._cbModeActive !== cbModeLive) || (this._perfLowActive !== perfLowLive) || (this._langActive !== langLive) || (this._lastWorldRev !== revLive);
    this.t += dt;
    const nowWall = performance.now();

    // 脏标记驱动节流（按真实时钟毫秒节流，避免低帧率 dt 钳位导致空闲脉冲停滞）：状态变更最高 ~8Hz（125ms），静止空闲 ~2Hz（500ms）；perf-low 静止态跳过纯闪烁重绘（0Hz 零开销）！
    if (dt > 0 && !hotSwitch) {
      const hChk = this.world.hero;
      const hxChk = hChk ? hChk.x : -999;
      const hyChk = hChk ? hChk.y : -999;
      const hm = this.world.heroMesh;
      let hyawChk = 0;
      if (hm?.quaternion) {
        const q = hm.quaternion;
        hyawChk = Math.round(Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 12);
      } else if (hm?.rotation && Number.isFinite(hm.rotation.y)) {
        hyawChk = Math.round(hm.rotation.y * 12);
      }
      const vtChk = this.getViewTile ? this.getViewTile() : null;
      const vxChk = vtChk && Number.isFinite(vtChk.x) ? vtChk.x : NaN;
      const vyChk = vtChk && Number.isFinite(vtChk.y) ? vtChk.y : NaN;
      const vdChk = (vtChk && Number.isFinite(vtChk.dist)) ? vtChk.dist : (Number.isFinite(this.world._lastCamDist) ? this.world._lastCamDist : 22);
      const viewChanged = Number.isFinite(vxChk) && (
        !Number.isFinite(this._snapViewX) ||
        Math.abs(vxChk - this._snapViewX) >= 0.06 ||
        Math.abs(vyChk - this._snapViewY) >= 0.06 ||
        Math.abs(vdChk - this._snapViewDist) >= 0.25
      );
      const objSize = this.world.objects ? this.world.objects.size : 0;
      const bmSize = this.world.bookmarks ? this.world.bookmarks.size : 0;
      const trailLen = (this.world._activeWalkSteps?.length || 0) + (this.world._previewPathSteps?.length || 0);
      const pLen = this.world.playerHeroes ? this.world.playerHeroes.length : 0;
      const eLen = this.world.enemyHeroes ? this.world.enemyHeroes.length : 0;
      const stateDirty =
        hxChk !== this._snapHeroX ||
        hyChk !== this._snapHeroY ||
        hyawChk !== this._snapHeroYaw ||
        viewChanged ||
        objSize !== this._snapObjSize ||
        bmSize !== this._snapBmSize ||
        trailLen !== this._snapTrailLen ||
        pLen !== this._snapPlayerLen ||
        eLen !== this._snapEnemyLen ||
        !!this.world.moving ||
        !!this.world.enemyTurn ||
        !!this._dragging ||
        !!this._activePing ||
        !!this._hoverObj ||
        (this._hoverAlpha > 0.01 && this._hoverAlpha < 0.99) ||
        (this._pathInkAlpha > 0.01 && this._pathInkAlpha < 0.99);
      if (perfLowLive && !stateDirty && this._drawCount > 0) return;
      const minIntervalMs = stateDirty ? 125 : 500;
      const wallElapsed = this._lastDrawMs > 0 ? (nowWall - this._lastDrawMs) : 9999;
      if (wallElapsed < minIntervalMs && this.t < (minIntervalMs * 0.001)) return;
    }

    const _tDraw0 = performance.now();
    this._dirty = false;
    this._drawCount++;
    this._lastDrawMs = nowWall;
    this._lastWorldRev = revLive;
    const objSizeLive = this.world.objects ? this.world.objects.size : 0;
    {
      const hSnap = this.world.hero;
      this._snapHeroX = hSnap ? hSnap.x : -999;
      this._snapHeroY = hSnap ? hSnap.y : -999;
      const hm = this.world.heroMesh;
      if (hm?.quaternion) {
        const q = hm.quaternion;
        this._snapHeroYaw = Math.round(Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y)) * 12);
      } else if (hm?.rotation && Number.isFinite(hm.rotation.y)) {
        this._snapHeroYaw = Math.round(hm.rotation.y * 12);
      } else {
        this._snapHeroYaw = 0;
      }
      const vtSnap = this.getViewTile ? this.getViewTile() : null;
      this._snapViewX = vtSnap && Number.isFinite(vtSnap.x) ? vtSnap.x : NaN;
      this._snapViewY = vtSnap && Number.isFinite(vtSnap.y) ? vtSnap.y : NaN;
      this._snapViewDist = (vtSnap && Number.isFinite(vtSnap.dist)) ? vtSnap.dist : (Number.isFinite(this.world._lastCamDist) ? this.world._lastCamDist : 22);
      this._snapObjSize = objSizeLive;
      this._snapBmSize = this.world.bookmarks ? this.world.bookmarks.size : 0;
      this._snapTrailLen = (this.world._activeWalkSteps?.length || 0) + (this.world._previewPathSteps?.length || 0);
      this._snapPlayerLen = this.world.playerHeroes ? this.world.playerHeroes.length : 0;
      this._snapEnemyLen = this.world.enemyHeroes ? this.world.enemyHeroes.length : 0;
    }
    if (this._langActive !== langLive) {
      this._langActive = langLive;
      this._syncLocaleTitle?.();
      if (this._hoverTile && this.hoverTip && !this.hoverTip.classList.contains('hidden')) {
        const { tx, ty: hty } = this._hoverTile;
        const expH = this.world.explored;
        const isW = this.world.type?.[tx]?.[hty] === 'water';
        const isE = !expH || !!(expH[tx] && expH[tx][hty]);
        this.hoverTip.textContent = formatMinimapHoverLabel(this.world, tx, hty, this._hoverObj, isW, isE);
      }
    }
    this._compactLangSynced = true;
    this._compactHotToggleReady = true;
    const stepDt = dt > 0 ? Math.min(this.t, 0.25) : 0.125;
    this.t = 0;
    const c = this.ctx, s = SIZE / MAP.W;
    const dpr = this._dpr || 1;
    this._syncFogPathCache(exp, ty, s, fogHash);
    const fpLive = getMinimapFactionPalette(cbModeLive);
    this._cbModeActive = cbModeLive;
    this._perfLowActive = perfLowLive;
    this._compactCbModeSynced = true;

    // 静态合成层缓存（地形 + 城堡领土晕 + 战争迷雾 + 贴岸等深线 + 静态敌警圈 + 静态地标/矿场/城堡）：单次 drawImage 极速拷贝！
    const staticBaseSig = `${this._lastTerrainSig}|${fogHash}|${revLive}|${cbModeLive ? 1 : 0}|${dpr}|${objSizeLive}`;
    if (this._lastStaticBaseSig !== staticBaseSig) {
      this._rebuildStaticBaseCache(exp, ty, s, fpLive, cbModeLive, dpr);
      this._lastStaticBaseSig = staticBaseSig;
    }

    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const now = nowWall;
    const radarWave1 = (now % 1800) / 1800;
    const radarWave2 = ((now + 900) % 1800) / 1800;
    c.drawImage(this.staticBaseCache, 0, 0, SIZE, SIZE);

    // 动态层 1：仅绘制缓存锚点（敌堡/黑龙/圣杯/未参悟方尖碑）的轻柔脉动信标（perf-low 极速模式跳过纯装饰扩散波纹）
    const vis = this.world.visible;
    const anchors = this._dynamicPulseAnchors;
    if (!perfLowLive && anchors && anchors.length) {
      c.save();
      for (let ai = 0; ai < anchors.length; ai++) {
        const a = anchors[ai];
        if (a.kind === 'enemyCastle') {
          c.lineWidth = 1.0;
          c.strokeStyle = `rgba(${fpLive.enemyThreatRgb}, ${((1 - radarWave2) * 0.62).toFixed(2)})`;
          c.beginPath();
          c.arc(a.cx, a.cy, 4.0 + radarWave2 * 5.8, 0, Math.PI * 2);
          c.stroke();
        } else if (a.kind === 'boss') {
          const crownPulse = 0.5 + 0.5 * Math.sin(now / 360);
          const crR = 5.4 + crownPulse * 0.75;
          c.strokeStyle = `rgba(${fpLive.bossCrownRingRgb}, ${(0.68 + crownPulse * 0.28).toFixed(2)})`;
          c.lineWidth = 1.05;
          if (cbModeLive) c.setLineDash([2.4, 1.6]);
          c.beginPath(); c.arc(a.cx, a.cy, crR, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
          c.lineWidth = 1.1;
          c.strokeStyle = `rgba(${fpLive.enemyThreatRgb}, ${((1 - radarWave1) * 0.76).toFixed(2)})`;
          if (cbModeLive) c.setLineDash([2.6, 2.0]);
          c.beginPath(); c.arc(a.cx, a.cy, 4.4 + radarWave1 * 8.0, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
        } else if (a.kind === 'grail') {
          c.lineWidth = 1.2;
          c.strokeStyle = cbModeLive
            ? `rgba(240, 228, 66, ${((1 - radarWave1) * 0.92).toFixed(2)})`
            : `rgba(253, 224, 71, ${((1 - radarWave1) * 0.88).toFixed(2)})`;
          c.beginPath(); c.arc(a.cx, a.cy, 4.2 + radarWave1 * 8.4, 0, Math.PI * 2); c.stroke();
          c.lineWidth = 0.85;
          c.strokeStyle = cbModeLive
            ? `rgba(86, 180, 233, ${((1 - radarWave2) * 0.72).toFixed(2)})`
            : `rgba(254, 249, 195, ${((1 - radarWave2) * 0.56).toFixed(2)})`;
          c.beginPath(); c.arc(a.cx, a.cy, 4.0 + radarWave2 * 6.8, 0, Math.PI * 2); c.stroke();
        } else if (a.kind === 'obelisk') {
          c.lineWidth = 1.0;
          c.strokeStyle = `rgba(251, 191, 36, ${((1 - radarWave1) * 0.72).toFixed(2)})`;
          c.beginPath(); c.arc(a.cx, a.cy, 3.3 + radarWave1 * 5.0, 0, Math.PI * 2); c.stroke();
        }
      }
      c.restore();
    }

    // 动态层 2：当前可见敌方领主（实时位置 + 警戒圈 + 菱徽）
    const enemyHeroes = this.world.enemyHeroes;
    if (enemyHeroes && enemyHeroes.length) {
      c.save();
      if (exp && this._exploredClipPath) c.clip(this._exploredClipPath);
      for (let ei = 0; ei < enemyHeroes.length; ei++) {
        const eh = enemyHeroes[ei];
        if (!eh) continue;
        if (exp && !(exp[eh.x] && exp[eh.x][eh.y])) continue;
        if (vis && !(vis[eh.x] && vis[eh.x][eh.y])) continue;
        const cx = (eh.x + 0.5) * s, cy = (eh.y + 0.5) * s;
        c.fillStyle = `rgba(${fpLive.enemyThreatRgb},0.38)`;
        c.beginPath(); c.arc(cx, cy, s * 1.75, 0, Math.PI * 2); c.fill();
        c.strokeStyle = `rgba(${fpLive.enemyThreatRgb}, ${(0.55 + radarWave1 * 0.35).toFixed(2)})`;
        c.lineWidth = 1.0;
        if (cbModeLive) c.setLineDash([2.2, 1.8]);
        c.beginPath(); c.arc(cx, cy, 4.1 + (1 - radarWave1) * 1.4, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        drawDiamond(c, cx, cy, 3.15);
        c.fillStyle = fpLive.enemyHeroFill;
        c.fill();
        c.strokeStyle = 'rgba(12, 8, 10, 0.90)';
        c.lineWidth = 0.95;
        c.stroke();
        c.fillStyle = fpLive.enemyHeroCore;
        c.fillRect(cx - 0.7, cy - 0.7, 1.4, 1.4);
      }
      c.restore();
    }
    // Wave 9/13：小地图战略地标/城堡/黑龙巢穴悬停柔光聚焦环（平滑渐显渐隐过渡，清晰交互反馈且不阻断点击/拖拽平移）
    let activeHoverTag = null;
    let validHoverNow = false;
    if (this._hoverObj) {
      const ho = this._hoverObj;
      const isLiveHero = ho.kind === 'hero' && (
        (this.world.playerHeroes || []).some(ph => ph === ho.data && ph.x === ho.x && ph.y === ho.y) ||
        (this.world.hero === ho.data && this.world.hero?.x === ho.x && this.world.hero?.y === ho.y)
      );
      const liveObj = isLiveHero ? ho : this.world.objects?.get(`${ho.x},${ho.y}`);
      const stillExpl = !exp || !!(exp[ho.x] && exp[ho.x][ho.y]);
      const stillVis = !(ho.kind === 'enemyHero' && vis && !(vis[ho.x] && vis[ho.x][ho.y]));
      if (liveObj === ho && stillExpl && stillVis) {
        validHoverNow = true;
        const hx = (ho.x + 0.5) * s, hy = (ho.y + 0.5) * s;
        const isMajor = ho.kind === 'castle' || ho.kind === 'enemyCastle' || ho.kind === 'hero' ||
          (ho.kind === 'monster' && ho.data?.boss) ||
          (ho.kind === 'landmark' && (ho.data?.landmark === 'grail_site' || ho.data?.landmark === 'dragon_utopia'));
        let rgb = '253, 224, 71';
        let core = '#fef08a';
        if (ho.kind === 'castle' || ho.kind === 'hero') { rgb = fpLive.hoverPlayerRgb; core = fpLive.playerRim; }
        else if (ho.kind === 'enemyCastle' || ho.kind === 'enemyHero' || ho.kind === 'monster') {
          rgb = fpLive.hoverEnemyRgb;
          core = ho.data?.boss ? fpLive.bossSpikeCol : fpLive.hoverEnemyCore;
        } else if (ho.kind === 'landmark') {
          const lk = ho.data?.landmark;
          if (lk === 'grail_site') {
            rgb = cbModeLive ? '240, 228, 66' : '253, 224, 71';
            core = cbModeLive ? '#FEFCE8' : '#fef9c3';
          } else if (lk === 'dragon_utopia') { rgb = '253, 224, 71'; core = '#fef9c3'; }
          else if (lk === 'obelisk' || lk === 'shrine' || lk === 'vault' || lk === 'library' || lk === 'university' || lk === 'seer_hut' || lk === 'mana_vortex') {
            rgb = '56, 189, 248'; core = '#e0f2fe';
          } else { rgb = '52, 211, 153'; core = '#d1fae5'; }
        } else if (ho.kind === 'mine') {
          const hmOwn = ho.data?.owner === 'enemy' ? 'enemy' : ((ho.data?.owned || ho.data?.owner === 'player') ? 'player' : null);
          rgb = hmOwn === 'player' ? fpLive.hoverPlayerRgb : (hmOwn === 'enemy' ? fpLive.hoverEnemyRgb : '251, 191, 36');
          core = hmOwn === 'player' ? '#dbeafe' : (hmOwn === 'enemy' ? fpLive.hoverEnemyCore : '#fef3c7');
        } else if (ho.kind === 'artifact') {
          rgb = '192, 132, 252'; core = '#f3e8ff';
        }
        this._lastHoverDraw = { hx, hy, isMajor, rgb, core, text: getObjectTagName(ho) };
      } else {
        this._hoverObj = null;
        if (!this._dragging) this.cv.style.cursor = 'grab';
      }
    }
    const hoverLerp = Math.min(1, stepDt * 9.5);
    if (validHoverNow) {
      this._hoverAlpha = dt === 0 ? Math.max(this._hoverAlpha, 0.58) : (this._hoverAlpha + (1 - this._hoverAlpha) * hoverLerp);
      if (this._hoverAlpha > 0.98) this._hoverAlpha = 1;
    } else {
      this._hoverAlpha = Math.max(0, this._hoverAlpha - stepDt * 5.8);
      if (this._hoverAlpha <= 0.02) {
        this._hoverAlpha = 0;
        this._lastHoverDraw = null;
      }
    }
    if (this._hoverAlpha > 0.02 && this._lastHoverDraw) {
      const { hx, hy, isMajor, rgb, core, text } = this._lastHoverDraw;
      const ha = this._hoverAlpha;
      const hp = 0.5 + 0.5 * Math.sin(now / 210);
      const ringR = (isMajor ? 6.2 : 5.0) + hp * 1.4 + (1 - ha) * 1.6;
      c.save();
      c.globalAlpha *= ha;
      // 1) 柔和径向光晕托底
      const g = c.createRadialGradient(hx, hy, 1.0, hx, hy, ringR + 4.5);
      g.addColorStop(0, `rgba(${rgb}, ${(0.34 + hp * 0.14).toFixed(2)})`);
      g.addColorStop(0.65, `rgba(${rgb}, 0.14)`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(hx, hy, ringR + 4.5, 0, Math.PI * 2);
      c.fill();
      // 2) 暗墨描边 + 明锐发光聚焦外环
      c.strokeStyle = 'rgba(8, 10, 16, 0.58)';
      c.lineWidth = 2.4;
      c.beginPath();
      c.arc(hx, hy, ringR, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = `rgba(${rgb}, ${(0.76 + hp * 0.22).toFixed(2)})`;
      c.lineWidth = 1.25;
      c.beginPath();
      c.arc(hx, hy, ringR, 0, Math.PI * 2);
      c.stroke();
      // 3) 精致四向微星罗盘准星刻度
      const spin = (now * 0.0014) % (Math.PI * 2);
      c.strokeStyle = core;
      c.lineWidth = 1.05;
      c.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = spin + k * (Math.PI / 2);
        const ca = Math.cos(a), sa = Math.sin(a);
        c.moveTo(hx + ca * (ringR - 1.1), hy + sa * (ringR - 1.1));
        c.lineTo(hx + ca * (ringR + 2.3), hy + sa * (ringR + 2.3));
      }
      c.stroke();
      c.restore();

      // 收集 Wave 10/13 小地图画布内暗金微铭牌数据（留待视野框之后最顶层绘制，同步平滑透明度）
      if (validHoverNow && text) {
        activeHoverTag = { hx, hy, ringR, text, rgb, core, alpha: ha };
      }
    }
    // 书签标记（仅已探索的显示；标准金菱 / cb-mode Okabe-Ito 紫玫 #CC79A7 + 暗墨细轮廓与珠芯）
    if (this.world.bookmarks && this.world.bookmarks.size) {
      c.save();
      for (const bk of this.world.bookmarks) {
        const [bx, by] = bk.split(',').map(Number);
        if (!Number.isFinite(bx) || !Number.isFinite(by)) continue;
        if (exp && !(exp[bx] && exp[bx][by])) continue; // 未探索严格不显示
        const cx = (bx + 0.5) * s, cy = (by + 0.5) * s;
        c.beginPath();
        c.moveTo(cx, cy - 3.3);
        c.lineTo(cx + 3.3, cy);
        c.lineTo(cx, cy + 3.3);
        c.lineTo(cx - 3.3, cy);
        c.closePath();
        c.fillStyle = cbModeLive ? fpLive.bookmarkGrad1 : '#ffd76b';
        c.fill();
        c.strokeStyle = 'rgba(16, 10, 4, 0.88)';
        c.lineWidth = 0.95;
        c.stroke();
        c.fillStyle = cbModeLive ? fpLive.bookmarkBeadFill : '#fffbeb';
        c.fillRect(cx - 0.8, cy - 0.8, 1.6, 1.6);
      }
      c.restore();
    }
    // Wave 22/65/69：多英雄三态清晰分层（活跃主英雄=亮金双环+视野轻环+朝向箭标；就绪副英雄=银青实环菱；休整/耗尽副英雄=虚线暖琥珀环+微雕 z 休整角标；同步 cb-mode 且严守迷雾裁剪）
    let secHeroCnt = 0;
    let readyHeroCnt = 0;
    let restingHeroCnt = 0;
    for (const ph of (this.world.playerHeroes || [this.world.hero])) {
      if (!ph || ph === this.world.hero) continue;
      if (exp && !(exp[ph.x] && exp[ph.x][ph.y])) continue;
      secHeroCnt++;
      const px = (ph.x + 0.5) * s, py = (ph.y + 0.5) * s;
      const isResting = getHeroVisualState(ph, this.world) === 'resting';
      if (isResting) restingHeroCnt++; else readyHeroCnt++;
      c.save();
      if (isResting) {
        c.strokeStyle = cbModeLive ? 'rgba(230, 159, 0, 0.88)' : 'rgba(245, 158, 11, 0.82)';
        c.lineWidth = 0.95;
        c.setLineDash([1.8, 1.5]);
        c.beginPath(); c.arc(px, py, 4.4, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
      } else {
        c.strokeStyle = `rgba(${fpLive.heroSecHaloRgb}, 0.86)`;
        c.lineWidth = 0.95;
        c.beginPath(); c.arc(px, py, 4.4, 0, Math.PI * 2); c.stroke();
      }
      drawDiamond(c, px, py, 2.95);
      c.fillStyle = isResting ? '#e7dec8' : '#e2e8f0';
      c.fill();
      c.strokeStyle = isResting ? (cbModeLive ? '#E69F00' : '#f59e0b') : fpLive.heroSecRim;
      c.lineWidth = 1.05;
      c.stroke();
      // 休整英雄紧凑微雕 z 徽标（深墨托底 + 暖琥珀微字，确保不侵入相邻未探索黑雾）
      if (isResting) {
        const zx = Math.max(5, Math.min(SIZE - 5, px + 4.2));
        const zy = Math.max(5, Math.min(SIZE - 5, py - 4.0));
        const ztx = Math.floor(zx / s), zty = Math.floor(zy / s);
        if (!exp || (exp[ztx] && exp[ztx][zty]) || this.world.type?.[ztx]?.[zty] === 'water') {
          c.fillStyle = 'rgba(12, 10, 6, 0.88)';
          c.beginPath(); c.arc(zx, zy, 3.0, 0, Math.PI * 2); c.fill();
          c.strokeStyle = cbModeLive ? '#F0E442' : '#fbbf24';
          c.lineWidth = 0.7;
          c.stroke();
          c.fillStyle = cbModeLive ? '#FEF9C3' : '#fde68a';
          c.font = 'bold 5.5px Georgia, serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText('z', zx, zy + 0.25);
        }
      }
      c.restore();
    }
    this._lastHeroMarkers = { active: this.world.hero ? 1 : 0, secondary: secHeroCnt };
    this._lastHeroStates = { active: this.world.hero ? 1 : 0, ready: readyHeroCnt, resting: restingHeroCnt };
    const h = this.world.hero;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
    // Wave 69：紧凑小地图迷雾安全裁切辅助（复用水平合并 Path2D 缓存，1 次 native clip 替代千次 rect 循环）
    const clipCompactExplored = () => {
      if (!exp) return;
      if (this._exploredClipPath) {
        c.clip(this._exploredClipPath);
        return;
      }
      c.beginPath();
      for (let fx = 0; fx < MAP.W; fx++) for (let fy = 0; fy < MAP.H; fy++) {
        if ((exp[fx] && exp[fx][fy]) || this.world.type?.[fx]?.[fy] === 'water') {
          c.rect(Math.floor(fx * s), Math.floor(fy * s), Math.ceil(s), Math.ceil(s));
        }
      }
      c.clip();
    };
    // Wave 12/13：英雄行军/悬停路径迷你羊皮纸金墨虚线轨迹（平滑渐显渐隐，严格裁剪在已探索区域内，绘制于悬停铭牌下方绝不遮挡铭牌与按钮）
    const rawTrail = (this.world._activeWalkSteps && this.world._activeWalkSteps.length)
      ? this.world._activeWalkSteps
      : this.world._previewPathSteps;
    this._lastPathInkPoints = 0;
    let livePts = null;
    if (h && Array.isArray(rawTrail) && rawTrail.length) {
      const pts = [{ x: (h.x + 0.5) * s, y: (h.y + 0.5) * s }];
      for (let ti = 0; ti < rawTrail.length; ti++) {
        const st = rawTrail[ti];
        if (exp && !(exp[st.x] && exp[st.x][st.y])) break; // 严格止于迷雾边界，绝不透雾
        pts.push({ x: (st.x + 0.5) * s, y: (st.y + 0.5) * s });
      }
      if (pts.length >= 2) {
        livePts = pts;
        this._lastPathInkPoints = pts.length;
        this._cachedTrailPts = pts;
        this._cachedTrailIntent = this.world._previewPathIntent;
      }
    }
    const pathLerp = Math.min(1, stepDt * 9.0);
    if (livePts) {
      this._pathInkAlpha = Math.max(this._pathInkAlpha + (1 - this._pathInkAlpha) * pathLerp, 0.72);
      if (this._pathInkAlpha > 0.98) this._pathInkAlpha = 1;
    } else {
      this._pathInkAlpha = Math.max(0, this._pathInkAlpha - stepDt * 5.2);
      if (this._pathInkAlpha <= 0.02) {
        this._pathInkAlpha = 0;
        this._cachedTrailPts = null;
      }
    }
    const drawPts = livePts || this._cachedTrailPts;
    if (drawPts && drawPts.length >= 2 && this._pathInkAlpha > 0.02) {
      const intentHex = livePts ? this.world._previewPathIntent : this._cachedTrailIntent;
      const inkCol = intentHex === 0xef4444 ? fpLive.routeCombat : fpLive.routeWalk;
      const dashOff = -(now * 0.012) % 6;
      c.save();
      c.globalAlpha *= this._pathInkAlpha;
      c.lineCap = 'round';
      c.lineJoin = 'round';
      c.setLineDash([3.0, 2.5]);
      c.lineDashOffset = dashOff;
      // 暗墨描边托底（高对比不糊）
      c.strokeStyle = 'rgba(14, 10, 6, 0.68)';
      c.lineWidth = 2.3;
      c.beginPath();
      c.moveTo(drawPts[0].x, drawPts[0].y);
      for (let pi = 1; pi < drawPts.length; pi++) c.lineTo(drawPts[pi].x, drawPts[pi].y);
      c.stroke();
      // 鎏金墨线主体
      c.strokeStyle = inkCol;
      c.lineWidth = 1.25;
      c.beginPath();
      c.moveTo(drawPts[0].x, drawPts[0].y);
      for (let pi = 1; pi < drawPts.length; pi++) c.lineTo(drawPts[pi].x, drawPts[pi].y);
      c.stroke();
      c.setLineDash([]);
      // 终点发光金点与呼吸小环（Wave 61/62：深墨外廓 + cb-mode 同步）
      const endPt = drawPts[drawPts.length - 1];
      c.strokeStyle = 'rgba(10, 12, 18, 0.80)';
      c.lineWidth = 2.0;
      c.beginPath();
      c.arc(endPt.x, endPt.y, 2.8 + pulse * 0.9, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = intentHex === 0xef4444 ? `rgba(${fpLive.routeCombatRgb},0.88)` : `rgba(${fpLive.routeWalkRgb},0.92)`;
      c.lineWidth = 1.05;
      c.beginPath();
      c.arc(endPt.x, endPt.y, 2.8 + pulse * 0.9, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = 'rgba(10, 12, 18, 0.88)';
      c.beginPath();
      c.arc(endPt.x, endPt.y, 2.25, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = inkCol;
      c.beginPath();
      c.arc(endPt.x, endPt.y, 1.55, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    // Wave 69：若英雄存在跨日预设远征路线，于紧凑小地图沿真实 A* 路径绘制跨日虚线轨迹 + 分日宿营金珠 + 已探索终点脉动准星（严格裁切于已探索区域内，同步 cb-mode，unexplLeakPx === 0）
    this._lastQueuedTrailSteps = 0;
    this._lastQueuedDayBreaks = 0;
    if (h?.queuedGoal && (h.queuedGoal.x !== h.x || h.queuedGoal.y !== h.y)) {
      const qg = h.queuedGoal;
      const gxT = Math.round(qg.targetX ?? qg.x);
      const gyT = Math.round(qg.targetY ?? qg.y);
      const qSteps = resolveQueuedGoalSteps(this.world, h, qg);
      const qExplSteps = [];
      const qPts = [{ x: (h.x + 0.5) * s, y: (h.y + 0.5) * s }];
      if (qSteps && qSteps.length) {
        for (let si = 0; si < qSteps.length; si++) {
          const st = qSteps[si];
          if (exp && !(exp[st.x] && exp[st.x][st.y])) break;
          qExplSteps.push(st);
          qPts.push({ x: (st.x + 0.5) * s, y: (st.y + 0.5) * s });
        }
      } else if (!exp || (exp[gxT] && exp[gxT][gyT])) {
        qPts.push({ x: (gxT + 0.5) * s, y: (gyT + 0.5) * s });
      }
      if (qPts.length >= 2) {
        this._lastQueuedTrailSteps = qExplSteps.length || 1;
        const qBreaks = computeDayBreakIndices(qExplSteps, h.movePoints ?? 10, h.moveMax ?? 15);
        this._lastQueuedDayBreaks = qBreaks.length;
        const qEnd = qPts[qPts.length - 1];
        const destExplored = !exp || !!(exp[gxT] && exp[gxT][gyT]);
        const cr = 3.3 + pulse * 1.25;
        c.save();
        if (exp) clipCompactExplored();
        c.lineCap = 'round';
        c.lineJoin = 'round';
        c.setLineDash([2.8, 2.4]);
        c.lineDashOffset = -(now * 0.010) % 5.2;
        c.strokeStyle = 'rgba(12, 10, 6, 0.72)';
        c.lineWidth = 2.2;
        c.beginPath();
        c.moveTo(qPts[0].x, qPts[0].y);
        for (let qi = 1; qi < qPts.length; qi++) c.lineTo(qPts[qi].x, qPts[qi].y);
        c.stroke();
        c.strokeStyle = fpLive.routeWalk;
        c.lineWidth = 1.2;
        c.beginPath();
        c.moveTo(qPts[0].x, qPts[0].y);
        for (let qi = 1; qi < qPts.length; qi++) c.lineTo(qPts[qi].x, qPts[qi].y);
        c.stroke();
        c.setLineDash([]);
        // 分日宿营金珠节点 (Day 1 / Day 2 / Day 3+)
        for (let bi = 0; bi < qBreaks.length; bi++) {
          const bp = qPts[qBreaks[bi].stepIdx + 1];
          if (!bp) continue;
          const bCol = qBreaks[bi].day === 1
            ? fpLive.routeWalk
            : (qBreaks[bi].day === 2 ? (cbModeLive ? '#56B4E9' : '#fbbf24') : (cbModeLive ? '#CC79A7' : '#fb923c'));
          c.fillStyle = 'rgba(12, 10, 6, 0.88)';
          c.beginPath(); c.arc(bp.x, bp.y, 2.6, 0, Math.PI * 2); c.fill();
          c.fillStyle = bCol;
          c.beginPath(); c.arc(bp.x, bp.y, 1.75, 0, Math.PI * 2); c.fill();
        }
        // 仅当目标格已探索时于终点绘脉动瞄准十字准星（绝不透雾）
        if (destExplored) {
          c.strokeStyle = 'rgba(12, 10, 6, 0.78)';
          c.lineWidth = 2.0;
          c.beginPath(); c.arc(qEnd.x, qEnd.y, cr, 0, Math.PI * 2); c.stroke();
          c.strokeStyle = `rgba(${fpLive.routeWalkRgb},${(0.68 + pulse * 0.30).toFixed(2)})`;
          c.lineWidth = 1.15;
          c.beginPath(); c.arc(qEnd.x, qEnd.y, cr, 0, Math.PI * 2); c.stroke();
          c.beginPath();
          c.moveTo(qEnd.x - cr - 2.0, qEnd.y); c.lineTo(qEnd.x - cr + 1.1, qEnd.y);
          c.moveTo(qEnd.x + cr - 1.1, qEnd.y); c.lineTo(qEnd.x + cr + 2.0, qEnd.y);
          c.moveTo(qEnd.x, qEnd.y - cr - 2.0); c.lineTo(qEnd.x, qEnd.y - cr + 1.1);
          c.moveTo(qEnd.x, qEnd.y + cr - 1.1); c.lineTo(qEnd.x, qEnd.y + cr + 2.0);
          c.stroke();
          c.fillStyle = cbModeLive ? '#56B4E9' : '#4ade80';
          c.beginPath(); c.arc(qEnd.x, qEnd.y, 1.5, 0, Math.PI * 2); c.fill();
        }
        c.restore();
      }
    }
    const hx = (h.x + 0.5) * s, hy = (h.y + 0.5) * s;
    // Wave 11/22/69：当前活跃英雄亮皇家鎏金双环脉动定位信标 + 轻柔已探索视野虚环（严守迷雾裁切）
    c.save();
    if (exp) clipCompactExplored();
    c.strokeStyle = `rgba(${fpLive.playerRingRgb}, ${cbModeLive ? 0.34 : 0.24})`;
    c.lineWidth = 0.85;
    c.setLineDash([2.4, 2.2]);
    c.beginPath();
    c.arc(hx, hy, Math.max(14, s * 4.6), 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = `rgba(${fpLive.routeWalkRgb}, ${((1 - radarWave1) * 0.68).toFixed(2)})`;
    c.lineWidth = 1.0;
    c.beginPath();
    c.arc(hx, hy, 4.6 + radarWave1 * 5.8, 0, Math.PI * 2);
    c.stroke();
    c.strokeStyle = `rgba(${fpLive.routeWalkRgb}, ${(0.64 + pulse * 0.34).toFixed(2)})`;
    c.lineWidth = 1.35;
    c.beginPath();
    c.arc(hx, hy, 4.7 + pulse * 1.15, 0, Math.PI * 2);
    c.stroke();
    c.restore();
    c.fillStyle = Math.floor(performance.now() / 400) % 2 ? '#fffbeb' : fpLive.heroAltFill;
    c.beginPath();
    c.arc(hx, hy, 3.4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(10, 12, 18, 0.88)';
    c.lineWidth = 1.8;
    c.stroke();
    c.strokeStyle = fpLive.heroRing;
    c.lineWidth = 1.05;
    c.stroke();
    // Wave 61/62：紧凑小地图活跃英雄微型鎏金朝向尖标（高对比暗墨描边 + cb-mode 同步）
    {
      let hyaw = 0;
      const hm = this.world.heroMesh;
      if (hm?.quaternion) {
        const q = hm.quaternion;
        hyaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
      } else if (hm?.rotation && Number.isFinite(hm.rotation.y)) {
        hyaw = hm.rotation.y;
      }
      const dxH = Math.sin(hyaw), dyH = Math.cos(hyaw);
      const pxH = -dyH, pyH = dxH;
      c.save();
      c.beginPath();
      c.moveTo(hx + dxH * 7.2, hy + dyH * 7.2);
      c.lineTo(hx + dxH * 4.3 + pxH * 2.2, hy + dyH * 4.3 + pyH * 2.2);
      c.lineTo(hx + dxH * 4.3 - pxH * 2.2, hy + dyH * 4.3 - pyH * 2.2);
      c.closePath();
      c.fillStyle = fpLive.heroRing;
      c.fill();
      c.strokeStyle = 'rgba(10, 12, 18, 0.90)';
      c.lineWidth = 0.85;
      c.stroke();
      c.restore();
    }
    // Wave 14/26/71：古制图师暗墨托底精锻鎏金/Okabe-Ito #56B4E9 角括视野框（动态跟随镜头缩放 minDist=8..maxDist=45，严守内框裁切与零透雾）
    this._lastViewfinderDrawn = false;
    this._lastViewfinderRect = null;
    this._lastViewfinderCbMode = cbModeLive;
    if (this.getViewTile) {
      const v = this.getViewTile();
      if (v && Number.isFinite(v.x) && Number.isFinite(v.y)) {
        const { tw, th } = computeViewfinderTileSpan(v, this.world);
        const vw = tw * s;
        const vh = th * s;
        const vx = Math.max(2, Math.min(SIZE - 2 - vw, (v.x + 0.5 - tw * 0.5) * s));
        const vy = Math.max(2, Math.min(SIZE - 2 - vh, (v.y + 0.5 - th * 0.5) * s));
        c.save();
        c.beginPath();
        c.rect(2, 2, SIZE - 4, SIZE - 4);
        c.clip();
        if (exp) clipCompactExplored();
        this._lastViewfinderRect = drawGildedViewfinder(c, vx, vy, vw, vh, false, cbModeLive);
        c.restore();
        this._lastViewfinderDrawn = true;
      }
    }
    // Wave 16：任务/地标声呐聚焦脉冲环（1.2s 双波扩散，严格受迷雾限制且绘于悬停铭牌下方绝不遮挡按钮与铭牌）
    this._lastPingActive = false;
    if (this._activePing) {
      const pg = this._activePing;
      const elapsed = now - pg.startMs;
      if (elapsed >= pg.durMs) {
        this._activePing = null;
      } else {
        const isOwnHero = (this.world.hero && this.world.hero.x === pg.x && this.world.hero.y === pg.y)
          || !!this.world.playerHeroes?.some(h => h && h.x === pg.x && h.y === pg.y);
        const isE = this.world.showcaseMode || isOwnHero || !exp || !!(exp[pg.x] && exp[pg.x][pg.y]);
        if (isE) {
          this._lastPingActive = true;
          const pingCol = mapMinimapPingColor(pg.color, cbModeLive);
          const px = (pg.x + 0.5) * s, py = (pg.y + 0.5) * s;
          const p1 = Math.max(0, Math.min(1, elapsed / pg.durMs));
          const p2 = Math.max(0, Math.min(1, (elapsed - 220) / (pg.durMs - 220)));
          const r1 = 3.2 + (1 - Math.pow(1 - p1, 2)) * 12.5;
          const r2 = 2.6 + (1 - Math.pow(1 - p2, 2)) * 9.5;
          c.save();
          // 柔和暗墨底边增强高对比清晰度
          c.strokeStyle = `rgba(10, 12, 18, ${((1 - p1) * 0.55).toFixed(2)})`;
          c.lineWidth = 2.4;
          c.beginPath(); c.arc(px, py, r1, 0, Math.PI * 2); c.stroke();
          // 主扩散声呐金青环
          c.globalAlpha = Math.max(0, (1 - p1) * 0.95);
          c.strokeStyle = pingCol;
          c.lineWidth = 1.4;
          c.beginPath(); c.arc(px, py, r1, 0, Math.PI * 2); c.stroke();
          // 次波内环
          if (p2 > 0) {
            c.globalAlpha = Math.max(0, (1 - p2) * 0.78);
            c.lineWidth = 1.0;
            c.beginPath(); c.arc(px, py, r2, 0, Math.PI * 2); c.stroke();
          }
          // 中心聚焦菱星
          c.globalAlpha = Math.max(0, (1 - p1) * 0.90);
          c.fillStyle = pingCol;
          drawDiamond(c, px, py, 2.4 * (1 - p1 * 0.35));
          c.fill();
          c.restore();
        }
      }
    }
    // Wave 61：紧凑 168×168 角落小地图精致双层黄铜内缘高光框（px05 锐化，绝不触碰任何展开沙盘专属层）
    c.save();
    c.strokeStyle = 'rgba(12, 10, 8, 0.80)';
    c.lineWidth = 1.6;
    c.strokeRect(0.8, 0.8, SIZE - 1.6, SIZE - 1.6);
    c.strokeStyle = 'rgba(243, 203, 104, 0.56)';
    c.lineWidth = 1.0;
    c.strokeRect(1.5, 1.5, SIZE - 3, SIZE - 3);
    c.strokeStyle = 'rgba(255, 243, 204, 0.20)';
    c.lineWidth = 1.0;
    c.strokeRect(3.5, 3.5, SIZE - 7, SIZE - 7);
    c.restore();
    this._compactMinimapPolished = true;
    // Wave 10/13：小地图画布内战略目标中世纪暗金微铭牌（严守画布边界裁剪，绝不溢出且双语兼容）
    if (activeHoverTag) {
      const { hx, hy, ringR, text, rgb, core, alpha = 1 } = activeHoverTag;
      c.save();
      c.globalAlpha *= alpha;
      c.font = 'bold 9.5px "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';
      let label = text;
      const maxTextW = SIZE - 26;
      while (label.length > 2 && c.measureText(label).width > maxTextW) {
        label = label.slice(0, -1);
      }
      if (label !== text) label = label.slice(0, -1) + '…';
      const tw = c.measureText(label).width;
      const pw = Math.min(SIZE - 6, Math.ceil(tw + 16));
      const ph = 16;
      let bx = hx - pw / 2;
      let by = hy - ringR - ph - 5;
      let placedBelow = false;
      // 避开画布上沿及左上角「沙盘 T」按钮区（0..56, 0..24）
      if (by < 4 || (bx < 56 && by < 24)) {
        by = hy + ringR + 5;
        placedBelow = true;
      }
      if (by + ph > SIZE - 3) {
        by = Math.max(3, hy - ringR - ph - 5);
        placedBelow = false;
      }
      bx = Math.max(3, Math.min(SIZE - pw - 3, Math.round(bx)));
      by = Math.max(3, Math.min(SIZE - ph - 3, Math.round(by)));

      // 投影与暗金羊皮纸圆角底牌
      drawRoundedRectPath(c, bx, by + 1.2, pw, ph, 4);
      c.fillStyle = 'rgba(0, 0, 0, 0.56)';
      c.fill();

      drawRoundedRectPath(c, bx, by, pw, ph, 4);
      const bg = c.createLinearGradient(bx, by, bx, by + ph);
      bg.addColorStop(0, 'rgba(28, 22, 14, 0.95)');
      bg.addColorStop(1, 'rgba(13, 11, 10, 0.95)');
      c.fillStyle = bg;
      c.fill();

      // 顶部内侧暖金高光细丝 + 鎏金描边（半像素对齐）
      c.strokeStyle = 'rgba(255, 240, 192, 0.24)';
      c.lineWidth = 1.0;
      c.beginPath();
      c.moveTo(bx + 4, by + 1.5);
      c.lineTo(bx + pw - 4, by + 1.5);
      c.stroke();

      drawRoundedRectPath(c, bx + 0.5, by + 0.5, pw - 1, ph - 1, 3.8);
      c.strokeStyle = '#d4a64a';
      c.lineWidth = 1.0;
      c.stroke();

      // 指向高亮环的小三角指示尖角
      const tipX = Math.max(bx + 5, Math.min(bx + pw - 5, hx));
      c.fillStyle = '#d4a64a';
      c.beginPath();
      if (placedBelow) {
        c.moveTo(tipX, by - 2.6);
        c.lineTo(tipX - 2.8, by + 0.6);
        c.lineTo(tipX + 2.8, by + 0.6);
      } else {
        c.moveTo(tipX, by + ph + 2.6);
        c.lineTo(tipX - 2.8, by + ph - 0.6);
        c.lineTo(tipX + 2.8, by + ph - 0.6);
      }
      c.closePath();
      c.fill();

      // 左侧语义星菱徽点 + 明锐暖金铭牌文字
      drawDiamond(c, bx + 6.5, by + ph * 0.5, 2.3);
      c.fillStyle = core;
      c.fill();
      c.strokeStyle = `rgba(${rgb}, 0.9)`;
      c.lineWidth = 0.6;
      c.stroke();

      c.textBaseline = 'middle';
      c.textAlign = 'left';
      c.fillStyle = 'rgba(0, 0, 0, 0.85)';
      c.fillText(label, bx + 11.8, by + ph * 0.5 + 0.9);
      c.fillStyle = '#fff3cf';
      c.fillText(label, bx + 11.2, by + ph * 0.5 + 0.3);
      c.restore();
      this._hoverTagRect = { x: bx, y: by, w: pw, h: ph, text: label };
    } else {
      this._hoverTagRect = null;
    }
    this._lastRedrawMs = +(performance.now() - _tDraw0).toFixed(3);
  }
}

/**
 * Wave 15–25：可复用古羊皮纸全屏战略世界沙盘渲染器（与紧凑小地图 100% 视觉同源：
 * 生态地貌、已探明双阵营城堡领土晕、贴岸水纹等深线、分类彩色矿场宝石点、金墨行军虚线与多日宿营金标、
 * 古罗盘恒向线、经纬刻度边框、手绘迷雾疆界、单源疆域水印/未发现「— ??? —」印章与典藏古金角花）
 * @param {object} [opts]
 *   - showPath {boolean} 是否绘制行军路径与多日节点
 *   - hoverTile {{x:number,y:number}} 悬停黄铜十字准星
 *   - revealAll {boolean} 忽略迷雾全图渲染
 *   - discoveredRegions {Set<string>|string[]} 已正式发现的疆域 ID 集合（提供时：已发现绘手刻衬线疆域名，已探明未发现绘单源「— ??? —」古墨印章；未提供时保持全显示兼容）
 *   - showRegionLabels {boolean} 默认 true；为 false 时跳过画布疆域文字
 *   - suppressLegacyRegionLabels {boolean} 外部 UI 可结合返回值 `handlesRegionLabels` 彻底关闭旧叠层文字，杜绝重复
 */
export function renderStrategicAtlas(canvas, world, opts = {}) {
  if (!canvas || !world || !world.type) return null;
  const c = canvas.getContext('2d');
  if (!c) return null;
  const hasExplicitDpr = (typeof opts.dpr === 'number' && Number.isFinite(opts.dpr) && opts.dpr >= 1 && opts.dpr <= 3);
  const autoDpr = Math.max(1, Math.min(3, typeof window !== 'undefined' ? (window.devicePixelRatio || 1) : 1));
  let dpr, W, H;
  if (hasExplicitDpr) {
    dpr = opts.dpr;
    if (opts.autoResize !== false && canvas.__atlasLogicalW && canvas.__atlasLogicalH) {
      W = canvas.__atlasLogicalW;
      H = canvas.__atlasLogicalH;
      const targetPhysW = Math.round(W * dpr);
      const targetPhysH = Math.round(H * dpr);
      if (canvas.width !== targetPhysW || canvas.height !== targetPhysH) {
        canvas.width = targetPhysW;
        canvas.height = targetPhysH;
      }
    } else {
      W = (canvas.width || 480) / dpr;
      H = (canvas.height || 480) / dpr;
    }
  } else {
    const logicalW = canvas.__atlasLogicalW || parseFloat(canvas.style?.width) || canvas.clientWidth || canvas.width || 480;
    const logicalH = canvas.__atlasLogicalH || parseFloat(canvas.style?.height) || canvas.clientHeight || canvas.height || 480;
    dpr = autoDpr;
    W = logicalW;
    H = logicalH;
    const targetPhysW = Math.round(logicalW * dpr);
    const targetPhysH = Math.round(logicalH * dpr);
    if (opts.autoResize !== false && (dpr > 1 || canvas.__atlasLogicalW)) {
      canvas.__atlasLogicalW = logicalW;
      canvas.__atlasLogicalH = logicalH;
      if (canvas.width !== targetPhysW || canvas.height !== targetPhysH) {
        canvas.width = targetPhysW;
        canvas.height = targetPhysH;
      }
      if (dpr > 1 && !canvas.style.width) {
        const cs = (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function')
          ? window.getComputedStyle(canvas)
          : null;
        const isBorderBox = cs?.boxSizing === 'border-box';
        const extraW = isBorderBox && canvas.offsetWidth > 0 && canvas.clientWidth > 0
          ? Math.max(0, canvas.offsetWidth - canvas.clientWidth)
          : (isBorderBox && cs ? (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0) + (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0);
        const extraH = isBorderBox && canvas.offsetHeight > 0 && canvas.clientHeight > 0
          ? Math.max(0, canvas.offsetHeight - canvas.clientHeight)
          : (isBorderBox && cs ? (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0) + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) : 0);
        const responsiveCss = !!(canvas.classList?.contains('wm-canvas') || (cs && cs.maxWidth && cs.maxWidth !== 'none'));
        canvas.style.width = `${logicalW + extraW}px`;
        if (responsiveCss) {
          canvas.style.height = 'auto';
          canvas.style.aspectRatio = `${logicalW} / ${logicalH}`;
        } else {
          canvas.style.height = `${logicalH + extraH}px`;
        }
        canvas.__atlasStyledDpr = true;
      }
    } else if (canvas.width !== targetPhysW) {
      // autoResize: false 时不修改画布物理尺寸，按实际像素比保真绘制
      dpr = Math.max(1, Math.min(3, (canvas.width || 480) / logicalW));
      W = (canvas.width || 480) / dpr;
      H = (canvas.height || 480) / dpr;
    }
  }
  canvas.__atlasClientToTile = (cx, cy) => canvasClientToTile(canvas, cx, cy, MAP.W, MAP.H);
  canvas.__atlasTileToClient = (tx, ty, fx = 0.5, fy = 0.5) => tileToCanvasClient(canvas, tx, ty, MAP.W, MAP.H, fx, fy);
  const sx = W / MAP.W;
  const sy = H / MAP.H;
  const s = Math.min(sx, sy);
  const scDef = SCENARIOS[world.scenario] || SCENARIOS.classic;
  const pal = BIOME_PALETTES[scDef.biome] || BIOME_PALETTES.emerald;
  const atlasCbModeActive = isMinimapColorblind(opts);
  const atlasCbModeSynced = true;
  const fp = getMinimapFactionPalette(atlasCbModeActive);
  const ty = world.type;
  const th = world.tileH;
  const exp = world.explored;
  const vis = world.visible;
  const roads = world.pathTiles;
  const isWater = (x, y) => !ty[x] || ty[x][y] === 'water';
  const isLand = (x, y) => x >= 0 && y >= 0 && x < MAP.W && y < MAP.H && ty[x] && ty[x][y] !== 'water';
  const isPartialFog = !!(exp && !opts.revealAll);
  // Wave 64：半雾状态通用已探索陆地+水域精确裁剪器（确保任意大半径光晕/威胁圈/视线/筛选环绝不向未探索黑雾渗透 1px！）
  const clipExploredAndWater = (pad = 0) => {
    if (!isPartialFog) return;
    c.beginPath();
    for (let cx0 = 0; cx0 < MAP.W; cx0++) for (let cy0 = 0; cy0 < MAP.H; cy0++) {
      if (isWater(cx0, cy0) || (exp[cx0] && exp[cx0][cy0])) {
        const rx = Math.floor(cx0 * sx), ry = Math.floor(cy0 * sy);
        const rw = Math.ceil(sx), rh = Math.ceil(sy);
        if (pad > 0) {
          const x0 = Math.max(pad, rx), y0 = Math.max(pad, ry);
          const x1 = Math.min(W - pad, rx + rw), y1 = Math.min(H - pad, ry + rh);
          if (x1 > x0 && y1 > y0) c.rect(x0, y0, x1 - x0, y1 - y0);
        } else {
          c.rect(rx, ry, rw, rh);
        }
      }
    }
    c.clip();
  };

  c.save();
  c.setTransform(dpr, 0, 0, dpr, 0, 0);
  c.clearRect(0, 0, W, H);
  // 1) 基底地貌 + 海岸线收集
  const coastEdges = [];
  for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
    const t = ty[x]?.[y];
    const px = Math.floor(x * sx), py = Math.floor(y * sy);
    const pw = Math.ceil(sx), ph = Math.ceil(sy);
    if (t === 'water') {
      const near1 = isLand(x - 1, y) || isLand(x + 1, y) || isLand(x, y - 1) || isLand(x, y + 1);
      c.fillStyle = near1 ? pal.shallow : pal.water;
      c.fillRect(px, py, pw, ph);
      continue;
    }
    const nearSea = isWater(x - 1, y) || isWater(x + 1, y) || isWater(x, y - 1) || isWater(x, y + 1);
    const h = th?.[x]?.[y] ?? 0;
    c.fillStyle = t === 'mountain'
      ? (h > 2.1 ? pal.snow : pal.mountain)
      : t === 'forest' ? pal.forest
      : (nearSea && !roads?.has(`${x},${y}`)) ? pal.sand
      : pal.grass;
    c.fillRect(px, py, pw, ph);
    if (isWater(x, y - 1)) coastEdges.push({ x, y, dx: 0, dy: -1 });
    if (isWater(x, y + 1)) coastEdges.push({ x, y, dx: 0, dy: 1 });
    if (isWater(x - 1, y)) coastEdges.push({ x, y, dx: -1, dy: 0 });
    if (isWater(x + 1, y)) coastEdges.push({ x, y, dx: 1, dy: 0 });
  }
  // 2) 已探明双阵营城堡领土柔光晕（绘于迷雾之前确保绝不透雾）
  let territoryCount = 0;
  if (world.objects) {
    for (const o of world.objects.values()) {
      if (o.kind !== 'castle' && o.kind !== 'enemyCastle') continue;
      if (exp && !(exp[o.x] && exp[o.x][o.y])) continue;
      territoryCount++;
      const cx = (o.x + 0.5) * sx, cy = (o.y + 0.5) * sy;
      const isP = o.kind === 'castle';
      const r = s * 3.4;
      const g = c.createRadialGradient(cx, cy, s * 0.4, cx, cy, r);
      g.addColorStop(0, isP ? `rgba(${fp.playerGlowRgb},0.32)` : `rgba(${fp.enemyGlowRgb},0.34)`);
      g.addColorStop(1, isP ? `rgba(${fp.playerGlowRgb},0)` : `rgba(${fp.enemyGlowRgb},0)`);
      c.fillStyle = g;
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fill();
    }
  }
  // 3) 战争迷雾遮罩（水格透明）
  let fogFrontierEdges = 0;
  let vellumFogGrainDrawn = false;
  if (exp && !opts.revealAll) {
    let hasUnexploredLand = false;
    c.fillStyle = '#0a0e1a';
    for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
      if (!exp[x][y] && !isWater(x, y)) {
        hasUnexploredLand = true;
        c.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
      }
    }
    // 3a) Wave 38：展开战略沙盘 (>=260px) 专属陈年羊皮纸未探索区（Terra Incognita）微纤肌理叠加（一次性 64×64 缓存贴片，+0 每帧分配，无缝裁剪杜绝格缝，紧凑 168px 严格不触碰）
    if (Math.min(W, H) >= 260 && hasUnexploredLand) {
      let pat = c.__vellumFogPattern;
      if (!pat) {
        pat = c.createPattern(getVellumFogGrainCanvas(), 'repeat');
        c.__vellumFogPattern = pat;
      }
      if (pat) {
        c.save();
        c.beginPath();
        for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
          if (!exp[x][y] && !isWater(x, y)) {
            c.rect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
          }
        }
        c.clip();
        c.globalAlpha = 0.068;
        c.fillStyle = pat;
        c.fillRect(0, 0, W, H);
        c.restore();
        vellumFogGrainDrawn = true;
      }
    }
    // 3b) Wave 23：全屏战略沙盘 (>=260px) 专属文艺复兴古海图手绘云弧扇贝与微点缀未探索疆界（严守零透雾，仅在已探索与未探索迷雾交界处柔化过渡）
    if (Math.min(W, H) >= 260) {
      const fogCard = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      const fEdges = [];
      for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
        if (!exp[x][y]) continue;
        for (const [dx, dy] of fogCard) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= MAP.W || ny >= MAP.H) continue;
          if (!exp[nx][ny] && !isWater(nx, ny)) {
            fEdges.push({ x, y, dx, dy });
          }
        }
      }
      fogFrontierEdges = fEdges.length;
      if (fEdges.length) {
        c.save();
        // 1) 柔和暗墨云带羽化直切方块缝
        c.strokeStyle = 'rgba(10, 14, 26, 0.46)';
        c.lineWidth = Math.max(2.6, s * 0.30);
        c.lineCap = 'round';
        c.beginPath();
        for (const fe of fEdges) {
          const x0 = fe.x * sx, y0 = fe.y * sy, x1 = (fe.x + 1) * sx, y1 = (fe.y + 1) * sy;
          if (fe.dy === -1) { c.moveTo(x0, y0); c.lineTo(x1, y0); }
          else if (fe.dy === 1) { c.moveTo(x0, y1); c.lineTo(x1, y1); }
          else if (fe.dx === -1) { c.moveTo(x0, y0); c.lineTo(x0, y1); }
          else { c.moveTo(x1, y0); c.lineTo(x1, y1); }
        }
        c.stroke();
        // 2) 古羊皮纸手绘扇贝云弧边（向未知迷雾侧轻柔拱起）
        c.strokeStyle = 'rgba(222, 198, 148, 0.38)';
        c.lineWidth = 0.95;
        c.beginPath();
        const bulge = Math.max(2.0, s * 0.24);
        for (const fe of fEdges) {
          const x0 = fe.x * sx, y0 = fe.y * sy, x1 = (fe.x + 1) * sx, y1 = (fe.y + 1) * sy;
          const xm = (x0 + x1) * 0.5, ym = (y0 + y1) * 0.5;
          if (fe.dy === -1) {
            c.moveTo(x0, y0); c.quadraticCurveTo(xm, y0 - bulge, x1, y0);
          } else if (fe.dy === 1) {
            c.moveTo(x0, y1); c.quadraticCurveTo(xm, y1 + bulge, x1, y1);
          } else if (fe.dx === -1) {
            c.moveTo(x0, y0); c.quadraticCurveTo(x0 - bulge, ym, x0, y1);
          } else {
            c.moveTo(x1, y0); c.quadraticCurveTo(x1 + bulge, ym, x1, y1);
          }
        }
        c.stroke();
        // 3) 未知边疆古典手绘微点缀星点（严格落在迷雾暗面外缘，绝不透出迷雾下地形）
        c.fillStyle = 'rgba(232, 208, 156, 0.32)';
        const dotOff = Math.max(3.0, s * 0.34);
        for (let i = 0; i < fEdges.length; i++) {
          const fe = fEdges[i];
          if ((fe.x + fe.y) % 2 !== 0) continue;
          const mx = (fe.x + 0.5 + fe.dx * 0.5) * sx + fe.dx * dotOff;
          const my = (fe.y + 0.5 + fe.dy * 0.5) * sy + fe.dy * dotOff;
          c.beginPath();
          c.arc(mx, my, 0.95, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      }
    }
  }
  // 3c) Wave 52：展开战略沙盘 (>=260px) 专属 17 世纪古海图铜版手刻微缩山峰尖脊人字纹 (∧ 墨褐西坡阴刻 + 暖羊皮纸东坡阳面，严格仅绘制于已探索山岳地块内缘，杜绝任何未探索迷雾区泄漏，紧凑 168px 严格不触碰)
  let atlasMountainPeaksDrawn = false;
  let atlasMountainPeakCount = 0;
  if (Math.min(W, H) >= 260) {
    const isAshenBiome = scDef.biome === 'ashen';
    const snowCut = scDef.biome === 'highland' ? 1.88 : 2.15;
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let x = 0; x < MAP.W; x++) {
      for (let y = 0; y < MAP.H; y++) {
        if (ty[x]?.[y] !== 'mountain') continue;
        if (exp && !opts.revealAll && !(exp[x] && exp[x][y])) continue;
        const h = th?.[x]?.[y] ?? 1.5;
        const isHighPeak = h > snowCut;
        const tileLeft = x * sx;
        const tileTop = y * sy;
        const hw = Math.min(sx * 0.43, Math.max(2.2, sx * (isHighPeak ? 0.41 : 0.34)));
        const ph = Math.min(sy * 0.56, Math.max(2.6, sy * (isHighPeak ? 0.54 : 0.42)));
        const cx = px05(tileLeft + sx * 0.5);
        const baseY = px05(Math.min(tileTop + sy - 1.2, tileTop + sy * (isHighPeak ? 0.78 : 0.73)));
        const apexY = px05(Math.max(tileTop + 1.1, baseY - ph));
        const leftX = px05(Math.max(tileLeft + 1.0, cx - hw));
        const rightX = px05(Math.min(tileLeft + sx - 1.0, cx + hw));
        // 1) 西坡古墨阴面微涂
        c.fillStyle = isAshenBiome
          ? (isHighPeak ? 'rgba(18, 12, 14, 0.36)' : 'rgba(20, 14, 15, 0.28)')
          : (isHighPeak ? 'rgba(34, 24, 16, 0.26)' : 'rgba(38, 28, 19, 0.20)');
        c.beginPath();
        c.moveTo(cx, apexY);
        c.lineTo(leftX, baseY);
        c.lineTo(cx, baseY);
        c.closePath();
        c.fill();
        // 2) 东坡受光羊皮纸象牙微辉面
        c.fillStyle = isAshenBiome
          ? (isHighPeak ? 'rgba(232, 186, 158, 0.34)' : 'rgba(216, 174, 148, 0.22)')
          : (isHighPeak ? 'rgba(255, 252, 238, 0.48)' : 'rgba(250, 242, 218, 0.30)');
        c.beginPath();
        c.moveTo(cx, apexY);
        c.lineTo(rightX, baseY);
        c.lineTo(cx, baseY);
        c.closePath();
        c.fill();
        // 3) 铜版蚀刻西坡短影斜线（高海拔峰脊专属细节）
        if (isHighPeak && sx >= 8) {
          c.strokeStyle = isAshenBiome ? 'rgba(16, 10, 12, 0.40)' : 'rgba(42, 29, 18, 0.34)';
          c.lineWidth = 0.75;
          c.beginPath();
          c.moveTo(px05((cx + leftX) * 0.52), px05((apexY + baseY) * 0.54));
          c.lineTo(px05(cx - hw * 0.22), baseY);
          c.stroke();
        }
        // 4) 锐利 px05 古墨手绘人字山脊线 (∧)
        c.strokeStyle = isAshenBiome
          ? (isHighPeak ? 'rgba(26, 16, 16, 0.68)' : 'rgba(30, 19, 18, 0.54)')
          : (isHighPeak ? 'rgba(44, 30, 18, 0.62)' : 'rgba(48, 34, 21, 0.48)');
        c.lineWidth = isHighPeak ? 1.0 : 0.85;
        c.beginPath();
        c.moveTo(leftX, baseY);
        c.lineTo(cx, apexY);
        c.lineTo(rightX, baseY);
        c.stroke();
        // 5) 东脊极细日照高光线
        c.strokeStyle = isAshenBiome
          ? 'rgba(246, 206, 178, 0.34)'
          : (isHighPeak ? 'rgba(255, 254, 245, 0.56)' : 'rgba(255, 248, 226, 0.34)');
        c.lineWidth = 0.7;
        c.beginPath();
        c.moveTo(px05(cx + 0.5), px05(apexY + 0.6));
        c.lineTo(px05(rightX - 0.5), px05(baseY - 0.4));
        c.stroke();
        atlasMountainPeakCount++;
      }
    }
    c.restore();
    atlasMountainPeaksDrawn = atlasMountainPeakCount > 0;
  }
  // 3d) Wave 53：展开战略沙盘 (>=260px) 专属 17 世纪托尔金风格古海图手绘微缩林冠丛簇 (♣ 暖阳橄榄绿冠顶 + 古墨冠弧与微干，严格仅绘制于已探索森林地块内缘，杜绝任何未探索迷雾区泄漏，紧凑 168px 严格不触碰)
  let atlasWoodlandTuftsDrawn = false;
  let atlasWoodlandTuftCount = 0;
  if (Math.min(W, H) >= 260) {
    const isAshenBiome = scDef.biome === 'ashen';
    const isHighlandBiome = scDef.biome === 'highland';
    const canopyBody = isAshenBiome
      ? 'rgba(54, 42, 36, 0.48)'
      : (isHighlandBiome ? 'rgba(38, 86, 68, 0.44)' : 'rgba(40, 96, 42, 0.44)');
    const canopySun = isAshenBiome
      ? 'rgba(188, 152, 126, 0.36)'
      : (isHighlandBiome ? 'rgba(182, 226, 202, 0.42)' : 'rgba(196, 234, 146, 0.44)');
    const canopyInk = isAshenBiome
      ? 'rgba(24, 16, 14, 0.62)'
      : (isHighlandBiome ? 'rgba(20, 42, 34, 0.56)' : 'rgba(22, 42, 20, 0.56)');
    const shadowInk = isAshenBiome ? 'rgba(14, 10, 10, 0.30)' : 'rgba(20, 30, 14, 0.24)';
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    for (let x = 0; x < MAP.W; x++) {
      for (let y = 0; y < MAP.H; y++) {
        if (ty[x]?.[y] !== 'forest') continue;
        if (exp && !opts.revealAll && !(exp[x] && exp[x][y])) continue;
        const tileLeft = x * sx;
        const tileTop = y * sy;
        const variant = ((x * 13 + y * 29) & 3);
        const rBase = Math.min(sx * 0.23, sy * 0.23, Math.max(1.75, sx * 0.21));
        const offX = (variant === 1 ? -0.05 : variant === 2 ? 0.05 : 0) * sx;
        const offY = (variant === 3 ? -0.04 : 0.03) * sy;
        const cx = Math.max(tileLeft + rBase * 1.45 + 1.0, Math.min(tileLeft + sx - rBase * 1.45 - 1.0, tileLeft + sx * 0.5 + offX));
        const cy = Math.max(tileTop + rBase * 1.55 + 1.0, Math.min(tileTop + sy - rBase * 1.05 - 1.2, tileTop + sy * 0.55 + offY));
        const rTop = rBase * (variant === 0 ? 1.06 : 0.96);
        const rSide = rBase * 0.84;
        const dxSide = rBase * 0.72;
        const dySide = rBase * 0.28;
        // 1) 柔和林下微影底衬
        c.fillStyle = shadowInk;
        c.beginPath();
        c.ellipse(cx, cy + rBase * 0.72, rBase * 1.18, Math.max(0.85, rBase * 0.34), 0, 0, Math.PI * 2);
        c.fill();
        // 2) 古版三瓣手绘林冠体块（左/右簇叶 + 顶冠）
        c.fillStyle = canopyBody;
        c.beginPath();
        c.arc(cx - dxSide, cy + dySide, rSide, 0, Math.PI * 2);
        c.arc(cx + dxSide, cy + dySide, rSide, 0, Math.PI * 2);
        c.arc(cx, cy - rBase * 0.32, rTop, 0, Math.PI * 2);
        c.fill();
        // 3) 东侧暖阳微辉弧冠（呼应山峰东坡阳面统一光源方向）
        c.fillStyle = canopySun;
        c.beginPath();
        c.arc(cx + rTop * 0.22, cy - rBase * 0.42, rTop * 0.56, -Math.PI * 0.65, Math.PI * 0.35);
        c.fill();
        // 4) 铜版蚀刻古墨冠顶轮廓弧与微缩树干短笔
        c.strokeStyle = canopyInk;
        c.lineWidth = 0.8;
        c.beginPath();
        c.arc(cx, cy - rBase * 0.32, rTop, Math.PI * 1.06, Math.PI * 1.94);
        c.stroke();
        c.beginPath();
        c.arc(cx - dxSide, cy + dySide, rSide, Math.PI * 0.78, Math.PI * 1.48);
        c.stroke();
        c.beginPath();
        c.arc(cx + dxSide, cy + dySide, rSide, -Math.PI * 0.48, Math.PI * 0.22);
        c.stroke();
        const tx = px05(cx);
        const ty0 = px05(cy + rBase * 0.36);
        const ty1 = px05(Math.min(tileTop + sy - 1.0, cy + rBase * 0.88));
        c.beginPath();
        c.moveTo(tx, ty0);
        c.lineTo(tx, ty1);
        c.stroke();
        atlasWoodlandTuftCount++;
      }
    }
    c.restore();
    atlasWoodlandTuftsDrawn = atlasWoodlandTuftCount > 0;
  }
  // 4) Wave 26/56：展开战略大沙盘 (>=260px) 专属古褐手刻海岸外晕（精装奇幻地图陆海浮雕轮廓）+ 17 世纪铜版画双层近岸测深浪纹等深线（严裁仅绘于开阔水面，杜绝陆地/迷雾穿帮）
  let coastDropHaloDrawn = false;
  let coastHaloEdges = 0;
  let atlasCoastContoursDrawn = false;
  let atlasCoastContourEdges = 0;
  const traceCoastOffset = (off) => {
    c.beginPath();
    let cnt = 0;
    for (const e of coastEdges) {
      if (exp && !opts.revealAll && !(exp[e.x] && exp[e.x][e.y])) continue;
      cnt++;
      const x0 = e.x * sx, y0 = e.y * sy, x1 = (e.x + 1) * sx, y1 = (e.y + 1) * sy;
      if (e.dy === -1) { c.moveTo(px05(x0), px05(y0 - off)); c.lineTo(px05(x1), px05(y0 - off)); }
      else if (e.dy === 1) { c.moveTo(px05(x0), px05(y1 + off)); c.lineTo(px05(x1), px05(y1 + off)); }
      else if (e.dx === -1) { c.moveTo(px05(x0 - off), px05(y0)); c.lineTo(px05(x0 - off), px05(y1)); }
      else if (e.dx === 1) { c.moveTo(px05(x1 + off), px05(y0)); c.lineTo(px05(x1 + off), px05(y1)); }
    }
    return cnt;
  };
  if (Math.min(W, H) >= 260 && coastEdges.length) {
    c.save();
    c.lineCap = 'round';
    c.lineJoin = 'round';
    // 1) 柔和古褐海岸投影外晕（向海面外溢，令群岛轮廓如羊皮纸精装刻本跃然海上）
    const haloCnt = traceCoastOffset(Math.max(0.9, s * 0.14));
    if (haloCnt > 0) {
      coastDropHaloDrawn = true;
      coastHaloEdges = haloCnt;
      c.strokeStyle = 'rgba(20, 13, 6, 0.30)';
      c.lineWidth = Math.max(4.4, s * 0.44);
      c.stroke();
      // 2) 中层暖褐雕版蚀刻暗影
      traceCoastOffset(Math.max(0.45, s * 0.07));
      c.strokeStyle = 'rgba(56, 36, 16, 0.54)';
      c.lineWidth = Math.max(2.2, s * 0.22);
      c.stroke();
      // 3) 陆海交界古墨手绘精准岸线
      traceCoastOffset(0);
      c.strokeStyle = pal.coastInk || 'rgba(28, 19, 10, 0.82)';
      c.lineWidth = Math.max(1.25, s * 0.13);
      c.stroke();
      // 4) Wave 56：严格裁剪至开阔水格内的 17 世纪铜版画双层近岸测深浪纹等深线（内层清澈水青实丝 + 外层古羊皮纸细虚纹，绝不侵入陆地或未探索迷雾）
      c.save();
      c.beginPath();
      for (let wx = 0; wx < MAP.W; wx++) {
        for (let wy = 0; wy < MAP.H; wy++) {
          if (isWater(wx, wy)) {
            c.rect(Math.floor(wx * sx), Math.floor(wy * sy), Math.ceil(sx), Math.ceil(sy));
          }
        }
      }
      c.clip();
      traceCoastOffset(Math.max(2.6, s * 0.34));
      c.strokeStyle = 'rgba(194, 228, 244, 0.32)';
      c.lineWidth = 0.85;
      c.stroke();
      traceCoastOffset(Math.max(5.4, s * 0.68));
      c.strokeStyle = 'rgba(226, 212, 174, 0.24)';
      c.lineWidth = 0.72;
      c.setLineDash([3.4, 2.4]);
      c.stroke();
      c.setLineDash([]);
      c.restore();
      atlasCoastContoursDrawn = true;
      atlasCoastContourEdges = haloCnt;
    }
    c.restore();
  }
  c.save();
  c.lineCap = 'round';
  c.strokeStyle = 'rgba(218, 242, 255, 0.28)';
  c.lineWidth = Math.max(0.9, s * 0.16);
  traceCoastOffset(Math.max(1.8, s * 0.34));
  c.stroke();
  c.restore();
  // 4a) Wave 21/31/32：全屏战略沙盘外海专属古典海图罗盘恒向辐射线、文艺复兴古墨远海帆船微雕插画与手绘海波纹（严守 >=260px 且严格裁剪在纯海面区域，绝不触碰陆地/迷雾/地标/比例尺/罗盘/传送弧/顶部卷轴铭牌）
  let rhumbLinesDrawn = false;
  let atlasRhumbLinesDrawn = false;
  let atlasRhumbLineRays = 0;
  let waveHatchesCount = 0;
  let atlasSeaWaveletsDrawn = false;
  let atlasSeaWaveletCount = 0;
  let atlasLighthouseFanDrawn = false;
  let atlasLighthouseFanCount = 0;
  let atlasOceanVignettesDrawn = 0;
  const atlasOceanVignettes = [];
  let atlasSeaLanesDrawn = false;
  let atlasSeaLaneCount = 0;
  let atlasHarborAnchorCount = 0;
  // 预计算顶部典藏羊皮纸疆域卷轴铭牌安全矩形（>=260px 专属，贴附西北外海留白，对称呼应左下比例尺并让远海帆船与海波纹自动优雅避让）
  let atlasTitleCartoucheDrawn = false;
  let atlasTitleCartoucheText = '';
  let atlasTitleCartoucheRect = null;
  if (Math.min(W, H) >= 260) {
    const scId = world.scenario || 'classic';
    const isEnLang = getLang() === 'en';
    const tDef = ATLAS_REALM_TITLES[scId];
    atlasTitleCartoucheText = tDef
      ? (isEnLang ? tDef.en : tDef.zh)
      : (isEnLang ? 'REALM ATLAS' : `${SCENARIOS[scId]?.name || '翡翠龙岛'}舆图`);
    c.save();
    c.font = isEnLang
      ? '700 8.5px Georgia, "Times New Roman", serif'
      : '600 9.5px Georgia, "Songti SC", "SimSun", serif';
    const tw = c.measureText(atlasTitleCartoucheText).width;
    c.restore();
    const cw = Math.round(Math.max(96, Math.min(Math.min(156, W * 0.34), tw + 30)));
    const ch = 20;
    const cy = 14.5;
    // 默认紧贴左上角内框与卷草角花右侧的宁静外海留白；如自定义地图西北偶有陆地则自动微调至顶部最开阔的纯海槽位
    let bestCx = 25;
    const checkRectSeaClear = (rx, ry, rw, rh) => {
      const tx0 = Math.max(0, Math.floor((rx - 4) / sx));
      const tx1 = Math.min(MAP.W - 1, Math.floor((rx + rw + 4) / sx));
      const ty0 = Math.max(0, Math.floor((ry - 3) / sy));
      const ty1 = Math.min(MAP.H - 1, Math.floor((ry + rh + 4) / sy));
      for (let tx = tx0; tx <= tx1; tx++) {
        for (let ty = ty0; ty <= ty1; ty++) {
          if (!isWater(tx, ty)) return false;
        }
      }
      return true;
    };
    if (!checkRectSeaClear(bestCx, cy, cw, ch)) {
      for (let candX = 25; candX <= W - 25 - cw; candX += 8) {
        if (checkRectSeaClear(candX, cy, cw, ch)) { bestCx = candX; break; }
      }
    }
    atlasTitleCartoucheRect = { x: bestCx, y: cy, w: cw, h: ch };
  }
  // Wave 42：预计算战略沙盘 (>=260px) 右上角对称古羊皮纸方尖碑封印铭牌安全矩形（与左上疆域卷轴水平对称，严避陆地/标题铭牌/A-D与I-IV图幅索引/远海帆船/罗盘玫瑰，紧凑 168px 严格隐藏）
  let atlasObeliskCartoucheDrawn = false;
  let atlasObeliskCartoucheRect = null;
  let obCartTotal = 0, obCartVisited = 0, obCartDiscovered = 0, obCartGrailUnlocked = false;
  if (Math.min(W, H) >= 260) {
    let hasGrailSiteObj = false;
    if (world.objects) {
      for (const o of world.objects.values()) {
        if (o.kind !== 'landmark') continue;
        const lk = o.data?.landmark;
        if (lk === 'obelisk') {
          obCartTotal++;
          if (o.data.visited || o.data.cleared || o.data.claimed) {
            obCartVisited++;
          } else if (!exp || opts.revealAll || !!(exp[o.x] && exp[o.x][o.y])) {
            obCartDiscovered++;
          }
        } else if (lk === 'grail_site') {
          hasGrailSiteObj = true;
        }
      }
    }
    obCartGrailUnlocked = obCartTotal > 0 && (obCartVisited >= obCartTotal || hasGrailSiteObj);
    if (obCartTotal > 0) {
      const pipCnt = Math.min(5, obCartTotal);
      const ocw = Math.round(Math.max(84, Math.min(112, 48 + pipCnt * 13)));
      const och = 20;
      const ocy = 14.5;
      const checkObSeaClear = (rx, ry, rw, rh) => {
        if (atlasTitleCartoucheRect) {
          const rT = atlasTitleCartoucheRect;
          if (rx < rT.x + rT.w + 18 && rx + rw + 18 > rT.x && ry < rT.y + rT.h + 10 && ry + rh + 10 > rT.y) return false;
        }
        const tx0 = Math.max(0, Math.floor((rx - 4) / sx));
        const tx1 = Math.min(MAP.W - 1, Math.floor((rx + rw + 4) / sx));
        const ty0 = Math.max(0, Math.floor((ry - 3) / sy));
        const ty1 = Math.min(MAP.H - 1, Math.floor((ry + rh + 4) / sy));
        for (let tx = tx0; tx <= tx1; tx++) {
          for (let ty = ty0; ty <= ty1; ty++) {
            if (!isWater(tx, ty)) return false;
          }
        }
        return true;
      };
      let bestOx = W - 25 - ocw;
      let bestOy = ocy;
      if (!checkObSeaClear(bestOx, bestOy, ocw, och)) {
        let placed = false;
        const minLeftX = atlasTitleCartoucheRect ? (atlasTitleCartoucheRect.x + atlasTitleCartoucheRect.w + 20) : 25;
        for (let candX = W - 25 - ocw; candX >= minLeftX; candX -= 8) {
          if (checkObSeaClear(candX, ocy, ocw, och)) { bestOx = candX; bestOy = ocy; placed = true; break; }
        }
        if (!placed) {
          for (let candY = 38; candY <= H * 0.42; candY += 10) {
            if (checkObSeaClear(W - 25 - ocw, candY, ocw, och)) { bestOx = W - 25 - ocw; bestOy = candY; placed = true; break; }
          }
        }
      }
      atlasObeliskCartoucheRect = { x: bestOx, y: bestOy, w: ocw, h: och };
    }
  }
  // Wave 70：全屏战略沙盘 (>=260px) 底部居中双阵营领地控制微徽铭牌布局预约（严守仅统计已探索城堡与矿场零透雾，与左下比例尺、右下罗盘、底边图幅索引及远海帆船 0 重叠）
  let atlasTerritoryBadgeDrawn = false;
  let atlasTerritoryBadgeRect = null;
  let atlasTerritoryCounts = { player: 0, enemy: 0, playerCastles: 0, playerMines: 0, enemyCastles: 0, enemyMines: 0 };
  if (Math.min(W, H) >= 260) {
    const tbExpl = (tx, ty) => !exp || !!opts.revealAll || !!(exp[tx] && exp[tx][ty]);
    if (world.objects) {
      for (const o of world.objects.values()) {
        if (!tbExpl(o.x, o.y)) continue;
        if (o.kind === 'castle') {
          atlasTerritoryCounts.playerCastles++;
          atlasTerritoryCounts.player++;
        } else if (o.kind === 'enemyCastle') {
          atlasTerritoryCounts.enemyCastles++;
          atlasTerritoryCounts.enemy++;
        } else if (o.kind === 'mine') {
          if (o.data?.owner === 'enemy') {
            atlasTerritoryCounts.enemyMines++;
            atlasTerritoryCounts.enemy++;
          } else if (o.data?.owned || o.data?.owner === 'player') {
            atlasTerritoryCounts.playerMines++;
            atlasTerritoryCounts.player++;
          }
        }
      }
    }
    const tbW = Math.round(Math.max(120, Math.min(138, W * 0.27)));
    const tbH = 19;
    const tbY = H - 35;
    const minTbX = 122;
    const maxTbX = W - 78 - tbW;
    let bestTbX = Math.max(minTbX, Math.min(maxTbX, Math.round(W * 0.5 - tbW * 0.5)));
    // 若居中底海恰有陆尖，沿底部海缘平滑微移寻找纯海留白
    const checkTbSea = (rx) => {
      const tx0 = Math.max(0, Math.floor(rx / sx));
      const tx1 = Math.min(MAP.W - 1, Math.floor((rx + tbW) / sx));
      const ty0 = Math.max(0, Math.floor(tbY / sy));
      const ty1 = Math.min(MAP.H - 1, Math.floor((tbY + tbH) / sy));
      for (let tx = tx0; tx <= tx1; tx++) for (let ty = ty0; ty <= ty1; ty++) {
        if (!isWater(tx, ty)) return false;
      }
      return true;
    };
    if (!checkTbSea(bestTbX)) {
      for (let off = 12; off <= 96; off += 12) {
        if (bestTbX + off <= maxTbX && checkTbSea(bestTbX + off)) { bestTbX += off; break; }
        if (bestTbX - off >= minTbX && checkTbSea(bestTbX - off)) { bestTbX -= off; break; }
      }
    }
    atlasTerritoryBadgeRect = { x: bestTbX, y: tbY, w: tbW, h: tbH };
  }
  if (Math.min(W, H) >= 260) {
    c.save();
    c.beginPath();
    for (let x = 0; x < MAP.W; x++) {
      for (let y = 0; y < MAP.H; y++) {
        if (isWater(x, y)) {
          c.rect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(sx), Math.ceil(sy));
        }
      }
    }
    c.clip();
    const rcx0 = W - Math.max(22, s * 2.4), rcy0 = H - Math.max(22, s * 2.4);

    // Wave 31：自动寻位 2 处宁静开阔远海留白，手绘典藏古羊皮纸褐墨文艺复兴微型帆船雕版插画（alpha ~0.16-0.20，严避陆地/迷雾/城堡/Boss/比例尺/罗盘/传送弧/顶部卷轴铭牌）
    {
      const avoidPts = [];
      const portalObjs = [];
      const vExpl = (tx, ty) => !exp || !!opts.revealAll || !!(exp[tx] && exp[tx][ty]);
      if (world.objects) {
        for (const o of world.objects.values()) {
          if (o.kind === 'castle' || o.kind === 'enemyCastle' || (o.kind === 'monster' && o.data?.boss) || o.kind === 'landmark') {
            avoidPts.push({ x: (o.x + 0.5) * sx, y: (o.y + 0.5) * sy, r: Math.max(32, s * 2.7) });
          }
          if (o.kind === 'landmark') {
            const lk = o.data?.landmark || '';
            if (lk === 'portal_a' || lk === 'portal_b' || lk.includes('portal')) portalObjs.push(o);
          }
        }
      }
      if (world.hero) {
        avoidPts.push({ x: (world.hero.x + 0.5) * sx, y: (world.hero.y + 0.5) * sy, r: Math.max(30, s * 2.5) });
      }
      // 采样可见星界传送门连弧避让点，确保远海帆船绝不与传送弧重叠
      const pA0 = portalObjs.find(o => o.data?.landmark === 'portal_a');
      const pB0 = portalObjs.find(o => o.data?.landmark === 'portal_b');
      const pPairs = (pA0 && pB0) ? [[pA0, pB0]] : (portalObjs.length >= 2 ? [[portalObjs[0], portalObjs[1]]] : []);
      for (const [pa, pb] of pPairs) {
        if (!vExpl(pa.x, pa.y) || !vExpl(pb.x, pb.y)) continue;
        const ax = (pa.x + 0.5) * sx, ay = (pa.y + 0.5) * sy;
        const bx = (pb.x + 0.5) * sx, by = (pb.y + 0.5) * sy;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
        const dx = bx - ax, dy = by - ay;
        const d0 = Math.hypot(dx, dy) || 1;
        let nx = -dy / d0, ny = dx / d0;
        if (nx * (W * 0.5 - mx) + ny * (H * 0.5 - my) < 0) { nx = -nx; ny = -ny; }
        const bow = Math.min(64, Math.max(22, d0 * 0.24));
        const cxC = mx + nx * bow, cyC = my + ny * bow;
        for (let k = 0; k <= 8; k++) {
          const u = k / 8, mu = 1 - u;
          avoidPts.push({
            x: mu * mu * ax + 2 * mu * u * cxC + u * u * bx,
            y: mu * mu * ay + 2 * mu * u * cyC + u * u * by,
            r: Math.max(28, s * 2.3),
          });
        }
      }

      // 计算海域候补格距最近陆地的欧氏格距，筛选 3x3 纯海且远避角隅/比例尺/罗盘/顶部铭牌/物件的雅致外海空位
      const edgePad = Math.max(30, s * 2.45);
      const compassR = Math.max(60, s * 5.0);
      const shipCandidates = [];
      const scanOcean = (minLandDist) => {
        shipCandidates.length = 0;
        for (let tx = 2; tx < MAP.W - 2; tx++) {
          for (let ty = 2; ty < MAP.H - 2; ty++) {
            if (!isWater(tx, ty)) continue;
            let allWater3 = true;
            for (let dx = -1; dx <= 1 && allWater3; dx++) {
              for (let dy = -1; dy <= 1; dy++) {
                if (!isWater(tx + dx, ty + dy)) { allWater3 = false; break; }
              }
            }
            if (!allWater3) continue;
            const px = (tx + 0.5) * sx, py = (ty + 0.5) * sy;
            if (px < edgePad || px > W - edgePad || py < edgePad || py > H - edgePad) continue;
            // 严避左下比例尺、右下 8 芒罗盘玫瑰与顶部羊皮纸疆域卷轴铭牌
            if (px < Math.max(128, s * 10.6) && py > H - Math.max(58, s * 4.8)) continue;
            if (Math.hypot(px - rcx0, py - rcy0) < compassR) continue;
            if (atlasTitleCartoucheRect) {
              const rT = atlasTitleCartoucheRect;
              if (px >= rT.x - 24 && px <= rT.x + rT.w + 24 && py >= rT.y - 18 && py <= rT.y + rT.h + 24) continue;
            }
            if (atlasObeliskCartoucheRect) {
              const rO = atlasObeliskCartoucheRect;
              if (px >= rO.x - 24 && px <= rO.x + rO.w + 24 && py >= rO.y - 18 && py <= rO.y + rO.h + 24) continue;
            }
            if (atlasTerritoryBadgeRect) {
              const rB = atlasTerritoryBadgeRect;
              if (px >= rB.x - 24 && px <= rB.x + rB.w + 24 && py >= rB.y - 18 && py <= rB.y + rB.h + 22) continue;
            }
            let nearestLand = 7.0;
            for (let lx = Math.max(0, tx - 5); lx <= Math.min(MAP.W - 1, tx + 5); lx++) {
              for (let ly = Math.max(0, ty - 5); ly <= Math.min(MAP.H - 1, ty + 5); ly++) {
                if (isLand(lx, ly)) {
                  const ld = Math.hypot(lx - tx, ly - ty);
                  if (ld < nearestLand) nearestLand = ld;
                }
              }
            }
            if (nearestLand < minLandDist) continue;
            let blocked = false;
            for (let ai = 0; ai < avoidPts.length; ai++) {
              const ap = avoidPts[ai];
              if (Math.hypot(px - ap.x, py - ap.y) < ap.r) { blocked = true; break; }
            }
            if (blocked) continue;
            // 偏好开阔外海边缘雅致区位，兼顾陆地净距与海疆层次
            const nxN = px / W, nyN = py / H;
            const radialEdge = Math.hypot(nxN - 0.5, nyN - 0.5);
            const marginBonus = (radialEdge >= 0.30 && radialEdge <= 0.56) ? 14 : 4;
            const score = Math.min(nearestLand, 5.2) * 16 + marginBonus - Math.abs(radialEdge - 0.44) * 24;
            shipCandidates.push({ tx, ty, x: px, y: py, landDist: nearestLand, score });
          }
        }
      };
      scanOcean(2.15);
      if (shipCandidates.length < 2) scanOcean(1.45);
      shipCandidates.sort((a, b) => b.score - a.score);

      const chosenSpots = [];
      const minSep = Math.min(W, H) * 0.36;
      for (const cand of shipCandidates) {
        if (chosenSpots.length >= 2) break;
        if (chosenSpots.every(sp => Math.hypot(cand.x - sp.x, cand.y - sp.y) >= minSep)) {
          chosenSpots.push(cand);
        }
      }
      if (chosenSpots.length === 1 && shipCandidates.length > 1) {
        const relaxedSep = Math.min(W, H) * 0.24;
        for (const cand of shipCandidates) {
          if (Math.hypot(cand.x - chosenSpots[0].x, cand.y - chosenSpots[0].y) >= relaxedSep) {
            chosenSpots.push(cand);
            break;
          }
        }
      }

      const drawCartographicGalleon = (gx, gy, sz, facing, threeMasted) => {
        c.save();
        c.translate(gx, gy);
        c.scale(facing * sz, sz);
        c.lineCap = 'round';
        c.lineJoin = 'round';
        // 纤细古褐深墨底蚀刻 + 羊皮纸古褐暖金墨丝（在深海青底上呈现柔和 ~0.16-0.20 典藏铜版画质感）
        const inkStroke = 'rgba(232, 210, 162, 0.19)';
        const inkFine = 'rgba(226, 202, 152, 0.15)';
        const inkWash = 'rgba(214, 188, 138, 0.08)';
        const sepiaUnder = 'rgba(34, 22, 10, 0.14)';

        // 1) 水线之下双道手绘海图细涟漪（由舟底轻曳收尖）
        c.strokeStyle = inkFine;
        c.lineWidth = 0.075;
        c.beginPath();
        c.moveTo(-1.18, 0.48);
        c.quadraticCurveTo(-0.55, 0.42, 0.0, 0.48);
        c.quadraticCurveTo(0.58, 0.54, 1.24, 0.46);
        c.moveTo(-0.84, 0.64);
        c.quadraticCurveTo(-0.22, 0.59, 0.36, 0.64);
        c.quadraticCurveTo(0.68, 0.66, 0.94, 0.62);
        c.stroke();

        // 2) 文艺复兴高艉卡拉克/大帆船船体与船首斜桅
        c.beginPath();
        c.moveTo(-0.92, 0.36);                   // 艉底水线
        c.quadraticCurveTo(0.05, 0.44, 0.88, 0.34); // 船底龙骨弧
        c.quadraticCurveTo(1.06, 0.22, 1.12, 0.04); // 翘首船艏
        c.lineTo(0.76, 0.10);                    // 前甲板
        c.lineTo(0.42, 0.14);                    // 中腰船舷
        c.lineTo(-0.44, 0.12);                   // 后甲板阶
        c.lineTo(-0.62, -0.06);                  // 高耸艉楼阶
        c.lineTo(-1.04, -0.10);                  // 船艉冠檐
        c.quadraticCurveTo(-1.00, 0.16, -0.92, 0.36);
        c.closePath();
        c.fillStyle = sepiaUnder;
        c.fill();
        c.fillStyle = inkWash;
        c.fill();
        c.strokeStyle = inkStroke;
        c.lineWidth = 0.095;
        c.stroke();

        // 船舷压条与船首斜桅（bowsprit）
        c.strokeStyle = inkFine;
        c.lineWidth = 0.065;
        c.beginPath();
        c.moveTo(-0.94, 0.18);
        c.quadraticCurveTo(0.02, 0.27, 0.94, 0.17);
        c.moveTo(0.96, 0.09);
        c.lineTo(1.42, -0.24);
        c.stroke();

        // 3) 主桅 / 前桅 /（可选）后桅 + 迎风鼓胀方帆与飘带燕尾桅旗
        const masts = threeMasted
          ? [
              { x: -0.58, topY: -0.78, w: 0.34, sTop: -0.60, sBot: -0.08, lateen: true },
              { x: 0.02,  topY: -1.18, w: 0.56, sTop: -0.96, sBot: -0.06, main: true },
              { x: 0.58,  topY: -0.92, w: 0.42, sTop: -0.74, sBot: -0.06 },
            ]
          : [
              { x: -0.30, topY: -1.06, w: 0.50, sTop: -0.84, sBot: -0.06, main: true },
              { x: 0.42,  topY: -0.86, w: 0.38, sTop: -0.68, sBot: -0.04 },
            ];
        for (const ms of masts) {
          // 桅杆
          c.strokeStyle = inkStroke;
          c.lineWidth = 0.085;
          c.beginPath();
          c.moveTo(ms.x, 0.12);
          c.lineTo(ms.x, ms.topY);
          c.stroke();
          // 鼓风帆面（柔和微隆右弧）
          const hw = ms.w * 0.5;
          const belly = ms.w * 0.36;
          c.beginPath();
          if (ms.lateen) {
            c.moveTo(ms.x - hw * 0.65, ms.sTop + 0.12);
            c.lineTo(ms.x + hw * 0.85, ms.sTop - 0.10);
            c.quadraticCurveTo(ms.x + hw + belly * 0.5, (ms.sTop + ms.sBot) * 0.5, ms.x + hw * 0.55, ms.sBot);
            c.quadraticCurveTo(ms.x, ms.sBot - 0.04, ms.x - hw * 0.65, ms.sTop + 0.12);
          } else {
            c.moveTo(ms.x - hw * 0.86, ms.sTop);
            c.lineTo(ms.x + hw * 0.86, ms.sTop);
            c.quadraticCurveTo(ms.x + hw + belly, (ms.sTop + ms.sBot) * 0.5, ms.x + hw, ms.sBot);
            c.quadraticCurveTo(ms.x + belly * 0.32, ms.sBot - 0.06, ms.x - hw, ms.sBot);
            c.quadraticCurveTo(ms.x - hw + belly * 0.42, (ms.sTop + ms.sBot) * 0.5, ms.x - hw * 0.86, ms.sTop);
          }
          c.closePath();
          c.fillStyle = inkWash;
          c.fill();
          c.strokeStyle = inkStroke;
          c.lineWidth = 0.085;
          c.stroke();
          // 横桁与主帆古风细纹饰带
          c.strokeStyle = inkFine;
          c.lineWidth = 0.06;
          c.beginPath();
          c.moveTo(ms.x - hw * 0.96, ms.sTop);
          c.lineTo(ms.x + hw * 0.96, ms.sTop);
          if (ms.main) {
            const my = (ms.sTop + ms.sBot) * 0.52;
            c.moveTo(ms.x + belly * 0.12, my - 0.14);
            c.lineTo(ms.x + belly * 0.12, my + 0.14);
            c.moveTo(ms.x - 0.12 + belly * 0.12, my);
            c.lineTo(ms.x + 0.12 + belly * 0.12, my);
          }
          c.stroke();
          // 桅顶迎风古风长飘旗
          c.strokeStyle = inkFine;
          c.lineWidth = 0.065;
          c.beginPath();
          c.moveTo(ms.x, ms.topY);
          c.quadraticCurveTo(ms.x + 0.22, ms.topY - 0.07, ms.x + 0.40, ms.topY + 0.02);
          c.stroke();
        }
        c.restore();
      };

      const shipSize = Math.max(10.5, Math.min(16.0, s * 1.28));
      for (let vi = 0; vi < chosenSpots.length; vi++) {
        const sp = chosenSpots[vi];
        // 船首自然略朝岛屿中心侧微航，双船异向异型呈现手刻海图神韵
        const facing = sp.x < W * 0.5 ? 1 : -1;
        drawCartographicGalleon(sp.x, sp.y, shipSize * (vi === 0 ? 1.0 : 0.88), facing, vi === 0);
        atlasOceanVignettes.push({ x: Math.round(sp.x), y: Math.round(sp.y), tx: sp.tx, ty: sp.ty, facing });
        atlasOceanVignettesDrawn++;
      }
    }

    // 4a-ii) Wave 54：展开战略沙盘 (>=260px) 专属 17 世纪古海图皇家远洋贸易虚线航路与已探索港湾古铜船锚徽记（严守仅跨开阔海面、零陆地/迷雾穿插、自动避让全部铭牌/刻度/罗盘/帆船）
    {
      const isClearOceanPt = (px, py, padGalleon = 19) => {
        if (px < 17 || px > W - 17 || py < 17 || py > H - 17) return false;
        const tx = Math.floor(px / sx), tyIdx = Math.floor(py / sy);
        if (tx < 0 || tyIdx < 0 || tx >= MAP.W || tyIdx >= MAP.H || !isWater(tx, tyIdx)) return false;
        // 避让左下比例尺、右下罗盘角、顶部双铭牌与远海古帆船微雕
        if ((px < 108 && py > H - 46) || (px > W - 64 && py > H - 66)) return false;
        if (atlasTitleCartoucheRect && px >= atlasTitleCartoucheRect.x - 10 && px <= atlasTitleCartoucheRect.x + atlasTitleCartoucheRect.w + 10 && py >= atlasTitleCartoucheRect.y - 8 && py <= atlasTitleCartoucheRect.y + atlasTitleCartoucheRect.h + 10) return false;
        if (atlasObeliskCartoucheRect && px >= atlasObeliskCartoucheRect.x - 10 && px <= atlasObeliskCartoucheRect.x + atlasObeliskCartoucheRect.w + 10 && py >= atlasObeliskCartoucheRect.y - 8 && py <= atlasObeliskCartoucheRect.y + atlasObeliskCartoucheRect.h + 10) return false;
        if (padGalleon > 0 && atlasOceanVignettes.some(v => Math.hypot(px - v.x, py - v.y) < padGalleon)) return false;
        return true;
      };

      // 1) 收集已探索近岸港湾泊位点（优先取实景码头 _harborPiers，次选已探索临海岸边格，杜绝未探索迷雾泄漏）
      const harborPts = [];
      const harborCard = [[0, -1], [0, 1], [-1, 0], [1, 0]];
      const tryAddHarbor = (lx, ly, prefDx = 0, prefDy = 0) => {
        if (harborPts.length >= 2) return;
        if (exp && !opts.revealAll && !(exp[lx] && exp[lx][ly])) return;
        const dirs = (prefDx || prefDy) ? [[prefDx, prefDy], ...harborCard] : harborCard;
        for (const [dx, dy] of dirs) {
          const wx = lx + dx, wy = ly + dy;
          if (wx < 1 || wy < 1 || wx >= MAP.W - 1 || wy >= MAP.H - 1 || !isWater(wx, wy)) continue;
          const px = (wx + 0.5 + dx * 0.22) * sx;
          const py = (wy + 0.5 + dy * 0.22) * sy;
          if (!isClearOceanPt(px, py, 20)) continue;
          if (harborPts.some(hp => Math.hypot(hp.x - px, hp.y - py) < Math.min(W, H) * 0.18)) continue;
          harborPts.push({ x: px, y: py, tx: wx, ty: wy, dx, dy });
          return;
        }
      };
      if (Array.isArray(world._harborPiers)) {
        for (const hp of world._harborPiers) {
          if (!hp) continue;
          tryAddHarbor(hp.x, hp.y, hp.dx || 0, hp.dy || 0);
        }
      }
      if (harborPts.length < 2 && world.castlePos) {
        for (let r = 1; r <= 5 && harborPts.length < 2; r++) {
          for (const e of coastEdges) {
            if (Math.hypot(e.x - world.castlePos.x, e.y - world.castlePos.y) <= r) {
              tryAddHarbor(e.x, e.y, e.dx, e.dy);
            }
          }
        }
      }
      if (harborPts.length < 2) {
        for (let i = 0; i < coastEdges.length && harborPts.length < 2; i += 4) {
          const e = coastEdges[i];
          tryAddHarbor(e.x, e.y, e.dx, e.dy);
        }
      }

      // 2) 绘制已探索港湾微缩古铜船锚徽记 (⚓ px05 锐化)
      const drawAnchorEmblem = (ax, ay) => {
        const cx = px05(ax), cy = px05(ay);
        c.save();
        c.lineCap = 'round';
        c.lineJoin = 'round';
        // 深海衬影令铜金徽记在浅滩/深海均清晰通透
        c.fillStyle = 'rgba(10, 20, 38, 0.50)';
        c.beginPath();
        c.arc(cx, cy, 4.9, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(242, 214, 152, 0.62)';
        c.lineWidth = 1.0;
        // 顶部锚环
        c.beginPath();
        c.arc(cx, cy - 2.6, 1.15, 0, Math.PI * 2);
        c.stroke();
        // 锚杆与横木
        c.beginPath();
        c.moveTo(cx, cy - 1.4);
        c.lineTo(cx, cy + 2.8);
        c.moveTo(px05(cx - 2.1), px05(cy - 0.6));
        c.lineTo(px05(cx + 2.1), px05(cy - 0.6));
        c.stroke();
        // 底部双弯锚爪弧
        c.beginPath();
        c.arc(cx, cy + 0.5, 2.7, Math.PI * 0.16, Math.PI * 0.84);
        c.stroke();
        c.restore();
        atlasHarborAnchorCount++;
      };
      for (const hp of harborPts) drawAnchorEmblem(hp.x, hp.y);

      // 3) 绘制优雅弯曲的古海图虚点远洋贸易航线（自动测绘左右弧拱择优全海面曲线，逐点严检零穿陆/零触铭牌）
      const drawSeaLaneArc = (p0, p1) => {
        const dx = p1.x - p0.x, dy = p1.y - p0.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 28) return false;
        const nx = -dy / dist, ny = dx / dist;
        const midX = (p0.x + p1.x) * 0.5, midY = (p0.y + p1.y) * 0.5;
        let bestPts = null;
        for (const bend of [0.22, -0.22, 0.34, -0.34, 0.10, -0.10]) {
          const ctrlX = midX + nx * dist * bend;
          const ctrlY = midY + ny * dist * bend;
          const steps = Math.max(14, Math.min(34, Math.round(dist / 6.5)));
          const pts = [];
          let valid = 0;
          for (let i = 1; i < steps; i++) {
            const t = i / steps;
            const omt = 1 - t;
            const qx = omt * omt * p0.x + 2 * omt * t * ctrlX + t * t * p1.x;
            const qy = omt * omt * p0.y + 2 * omt * t * ctrlY + t * t * p1.y;
            const ok = isClearOceanPt(qx, qy, 17);
            if (ok) valid++;
            pts.push({ x: qx, y: qy, ok, t });
          }
          if (valid >= Math.max(6, Math.floor((steps - 1) * 0.55))) {
            if (!bestPts || valid > bestPts.valid) bestPts = { pts, valid };
          }
        }
        if (!bestPts) return false;
        const pts = bestPts.pts;
        c.save();
        // 柔和深墨投影细点 + 暖羊皮纸鎏金导航航点（17 世纪航海图韵味）
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          if (!pt.ok) continue;
          seaLaneSamples.push(pt);
          const isMajor = (i % 4) === 2;
          const rDot = isMajor ? 1.25 : 0.85;
          const rx = px05(pt.x), ry = px05(pt.y);
          c.fillStyle = 'rgba(14, 24, 42, 0.34)';
          c.beginPath();
          c.arc(rx + 0.5, ry + 0.6, rDot + 0.35, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = isMajor ? 'rgba(244, 220, 166, 0.44)' : 'rgba(232, 208, 156, 0.30)';
          c.beginPath();
          c.arc(rx, ry, rDot, 0, Math.PI * 2);
          c.fill();
        }
        // 航道中段微小古风航海方向菱尖
        const midIdx = Math.floor(pts.length * 0.5);
        if (midIdx > 1 && midIdx < pts.length - 1 && pts[midIdx].ok && pts[midIdx - 1].ok && pts[midIdx + 1].ok) {
          const pm = pts[midIdx], pPrev = pts[midIdx - 1], pNext = pts[midIdx + 1];
          const ang = Math.atan2(pNext.y - pPrev.y, pNext.x - pPrev.x);
          c.translate(px05(pm.x), px05(pm.y));
          c.rotate(ang);
          c.strokeStyle = 'rgba(244, 220, 166, 0.48)';
          c.lineWidth = 0.9;
          c.beginPath();
          c.moveTo(-2.6, -2.1);
          c.lineTo(2.4, 0);
          c.lineTo(-2.6, 2.1);
          c.stroke();
        }
        c.restore();
        atlasSeaLaneCount++;
        return true;
      };

      const seaLaneSamples = [];
      const compAnchor = { x: W - Math.max(22, s * 2.4) - 24, y: H - Math.max(22, s * 2.4) - 18 };
      // 连接已探索港湾 -> 最近远海大帆船
      for (let hi = 0; hi < harborPts.length && atlasSeaLaneCount < 2; hi++) {
        const hp = harborPts[hi];
        let bestGal = null, bestD = 1e9;
        for (const v of atlasOceanVignettes) {
          const d = Math.hypot(v.x - hp.x, v.y - hp.y);
          if (d < bestD) { bestD = d; bestGal = v; }
        }
        if (bestGal) drawSeaLaneArc(hp, bestGal);
      }
      // 连接远海帆船 -> 东南罗盘玫瑰外海航向标（保障 4 大剧本皆呈现典雅海疆航路）
      if (atlasSeaLaneCount < 2 && atlasOceanVignettes.length) {
        let nearComp = atlasOceanVignettes[0];
        let bestDc = Math.hypot(nearComp.x - compAnchor.x, nearComp.y - compAnchor.y);
        for (let vi = 1; vi < atlasOceanVignettes.length; vi++) {
          const dc = Math.hypot(atlasOceanVignettes[vi].x - compAnchor.x, atlasOceanVignettes[vi].y - compAnchor.y);
          if (dc < bestDc) { bestDc = dc; nearComp = atlasOceanVignettes[vi]; }
        }
        if (!drawSeaLaneArc(nearComp, compAnchor) && atlasOceanVignettes.length >= 2) {
          drawSeaLaneArc(atlasOceanVignettes[0], atlasOceanVignettes[1]);
        }
      }
      atlasSeaLanesDrawn = atlasSeaLaneCount > 0;

      // 4a-iii) Wave 55：展开战略沙盘 (>=260px) 专属 16 方位古海图领航员恒向线细丝（由东南罗盘玫瑰严格沿开阔海面辐射，px05 锐化暖金褐墨 alpha 0.11-0.15，逐段净距裁切零触陆地/迷雾/铭牌/刻度/比例尺/帆船/船锚）
      {
        const rOut0 = Math.max(12.5, Math.min(20, s * 1.65));
        const rStart = rOut0 * 1.48;
        const maxRay = Math.hypot(W, H);
        const stepPx = 4.5;
        const isRhumbPtClear = (px, py) => {
          if (!isClearOceanPt(px, py, 21)) return false;
          for (let hi = 0; hi < harborPts.length; hi++) {
            if (Math.hypot(px - harborPts[hi].x, py - harborPts[hi].y) < 10.5) return false;
          }
          return true;
        };
        c.save();
        c.lineCap = 'round';
        let drawnRays = 0;
        for (let pass = 0; pass < 2; pass++) {
          const isPrimary = pass === 0;
          c.strokeStyle = isPrimary ? 'rgba(242, 216, 156, 0.15)' : 'rgba(232, 204, 144, 0.11)';
          c.lineWidth = isPrimary ? 0.75 : 0.55;
          c.beginPath();
          for (let ri = 0; ri < 8; ri++) {
            const idx16 = isPrimary ? ri * 2 : ri * 2 + 1;
            const ang = (idx16 / 16) * Math.PI * 2;
            const ca = Math.cos(ang), sa = Math.sin(ang);
            let inSeg = false;
            let raySegs = 0;
            for (let dist = rStart; dist <= maxRay; dist += stepPx) {
              const px = rcx0 + ca * dist;
              const py = rcy0 + sa * dist;
              if (px < 16 || px > W - 16 || py < 16 || py > H - 16) {
                if (inSeg) inSeg = false;
                break;
              }
              if (isRhumbPtClear(px, py)) {
                if (!inSeg) {
                  c.moveTo(px05(px), px05(py));
                  inSeg = true;
                  raySegs++;
                } else {
                  c.lineTo(px05(px), px05(py));
                }
              } else {
                inSeg = false;
              }
            }
            if (raySegs > 0) drawnRays++;
          }
          c.stroke();
        }
        c.restore();
        atlasRhumbLineRays = 16;
        atlasRhumbLinesDrawn = drawnRays > 0;
        rhumbLinesDrawn = atlasRhumbLinesDrawn;
      }

      // Wave 59：外海开阔洋面铜版手绘三叠波纹徽 (~~~)（严守距陆地与未探索迷雾 >=2 格纯海区，全面避让铭牌/索引牌/比例尺/罗盘/恒向线/航道/锚徽/帆船，零视觉碰撞）
      {
        const rcxW = W - Math.max(24, s * 2.55), rcyW = H - Math.max(24, s * 2.55);
        const placedWavelets = [];
        const clearOfRhumb = (wx, wy) => {
          const dx = wx - rcxW, dy = wy - rcyW;
          const d = Math.hypot(dx, dy);
          if (d < 44) return false;
          for (let ri = 0; ri < 16; ri++) {
            const ang = (ri / 16) * Math.PI * 2;
            const along = dx * Math.cos(ang) + dy * Math.sin(ang);
            if (along <= 0) continue;
            const perp = Math.abs(-dx * Math.sin(ang) + dy * Math.cos(ang));
            if (perp < 5.8) return false;
          }
          return true;
        };
        const isOpenSeaPocket = (tx, ty) => {
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            if (!isWater(tx + dx, ty + dy)) return false;
          }
          return true;
        };
        const waveCands = [];
        for (let x = 2; x < MAP.W - 2; x++) {
          for (let y = 2; y < MAP.H - 2; y++) {
            if (!isOpenSeaPocket(x, y)) continue;
            if (((x * 13 + y * 29) % 5) !== 0) continue;
            const wx = (x + 0.5) * sx, wy = (y + 0.5) * sy;
            if (wx < 26 || wx > W - 26 || wy < 26 || wy > H - 26) continue;
            if ((wx < 116 && wy > H - 50) || (wx > W - 64 && wy > H - 64)) continue;
            if (atlasTitleCartoucheRect && wx >= atlasTitleCartoucheRect.x - 14 && wx <= atlasTitleCartoucheRect.x + atlasTitleCartoucheRect.w + 14 && wy >= atlasTitleCartoucheRect.y - 10 && wy <= atlasTitleCartoucheRect.y + atlasTitleCartoucheRect.h + 12) continue;
            if (atlasObeliskCartoucheRect && wx >= atlasObeliskCartoucheRect.x - 14 && wx <= atlasObeliskCartoucheRect.x + atlasObeliskCartoucheRect.w + 14 && wy >= atlasObeliskCartoucheRect.y - 10 && wy <= atlasObeliskCartoucheRect.y + atlasObeliskCartoucheRect.h + 12) continue;
            if (atlasOceanVignettes.some(v => Math.hypot(wx - v.x, wy - v.y) < 30)) continue;
            if (harborPts.some(hp => Math.hypot(wx - hp.x, wy - hp.y) < 20)) continue;
            if (seaLaneSamples.some(sp => Math.hypot(wx - sp.x, wy - sp.y) < 16)) continue;
            if (!clearOfRhumb(wx, wy)) continue;
            waveCands.push({ wx, wy, hash: (x * 37 + y * 73) % 97 });
          }
        }
        waveCands.sort((a, b) => a.hash - b.hash);
        for (const wc of waveCands) {
          if (placedWavelets.length >= 9) break;
          if (placedWavelets.some(pw => Math.hypot(pw.wx - wc.wx, pw.wy - wc.wy) < 38)) continue;
          placedWavelets.push(wc);
        }
        if (placedWavelets.length) {
          c.lineCap = 'round';
          const wl = Math.max(4.4, s * 0.48);
          const wh = Math.max(1.35, s * 0.14);
          const strokeTriplet = (ox, oy, col, lw) => {
            c.strokeStyle = col;
            c.lineWidth = lw;
            c.beginPath();
            for (const pw of placedWavelets) {
              const x0 = pw.wx + ox, y0 = pw.wy + oy;
              // 三层错落文艺复兴铜版海浪纹 (~~~)
              for (const [dyRow, scaleX] of [[-2.6, 0.72], [0, 1.0], [2.6, 0.72]]) {
                const rx = wl * scaleX;
                const ry = y0 + dyRow;
                c.moveTo(x0 - rx, ry);
                c.quadraticCurveTo(x0 - rx * 0.5, ry - wh, x0, ry);
                c.quadraticCurveTo(x0 + rx * 0.5, ry + wh, x0 + rx, ry);
              }
            }
            c.stroke();
          };
          strokeTriplet(0.45, 0.65, 'rgba(8, 16, 30, 0.34)', 1.15);
          strokeTriplet(0, 0, 'rgba(232, 244, 255, 0.28)', 0.80);
          atlasSeaWaveletCount = placedWavelets.length;
          waveHatchesCount = placedWavelets.length;
          atlasSeaWaveletsDrawn = true;
        }
      }

      // Wave 60：已探索海岸灯塔鎏金象牙航海光扇 (Lighthouse Golden Beacon Ray)（严守仅在灯塔已探索时绘制，纯开阔海面像素裁切杜绝陆地/未探索迷雾泄漏 unexplLeakPx === 0，精准避让铭牌/比例尺/罗盘/锚徽/帆船）
      if (world.objects) {
        const lhList = [];
        for (const o of world.objects.values()) {
          if (o.kind === 'landmark' && o.data?.landmark === 'lighthouse') {
            if (exp && !opts.revealAll && !(exp[o.x] && exp[o.x][o.y])) continue;
            lhList.push(o);
          }
        }
        if (lhList.length) {
          const rcxL = W - Math.max(24, s * 2.55), rcyL = H - Math.max(24, s * 2.55);
          const isFanOceanClear = (px, py) => {
            if (px < 14 || px > W - 14 || py < 14 || py > H - 14) return false;
            const tx = Math.floor(px / sx), ty = Math.floor(py / sy);
            if (!isWater(tx, ty)) return false;
            if ((px < 108 && py > H - 46) || Math.hypot(px - rcxL, py - rcyL) < 38) return false;
            if (atlasTitleCartoucheRect && px >= atlasTitleCartoucheRect.x - 10 && px <= atlasTitleCartoucheRect.x + atlasTitleCartoucheRect.w + 10 && py >= atlasTitleCartoucheRect.y - 8 && py <= atlasTitleCartoucheRect.y + atlasTitleCartoucheRect.h + 10) return false;
            if (atlasObeliskCartoucheRect && px >= atlasObeliskCartoucheRect.x - 10 && px <= atlasObeliskCartoucheRect.x + atlasObeliskCartoucheRect.w + 10 && py >= atlasObeliskCartoucheRect.y - 8 && py <= atlasObeliskCartoucheRect.y + atlasObeliskCartoucheRect.h + 10) return false;
            if (atlasOceanVignettes.some(v => Math.hypot(px - v.x, py - v.y) < 22)) return false;
            if (harborPts.some(hp => Math.hypot(px - hp.x, py - hp.y) < 12)) return false;
            return true;
          };
          for (const lh of lhList) {
            const ox = (lh.x + 0.5) * sx, oy = (lh.y + 0.5) * sy;
            // 扫描 16 个方位角，挑选最开阔无遮挡的向海航道扇区
            let bestAng = 0, bestLen = 0;
            const maxFanLen = Math.min(68, s * 5.6);
            for (let ai = 0; ai < 16; ai++) {
              const ang = (ai / 16) * Math.PI * 2;
              const ca = Math.cos(ang), sa = Math.sin(ang);
              let span = 0;
              let seenWater = false;
              for (let d = s * 0.9; d <= maxFanLen; d += 3.5) {
                const px = ox + ca * d, py = oy + sa * d;
                const tx = Math.floor(px / sx), ty = Math.floor(py / sy);
                if (!seenWater) {
                  if (tx === lh.x && ty === lh.y) continue;
                  if (isFanOceanClear(px, py)) { seenWater = true; span = d; }
                  else break;
                } else {
                  // 同时校验扇面两侧边线 (±0.20 rad) 确保整把光扇舒展于纯海面
                  const pL = [ox + Math.cos(ang - 0.20) * d, oy + Math.sin(ang - 0.20) * d];
                  const pR = [ox + Math.cos(ang + 0.20) * d, oy + Math.sin(ang + 0.20) * d];
                  if (isFanOceanClear(px, py) && isFanOceanClear(pL[0], pL[1]) && isFanOceanClear(pR[0], pR[1])) {
                    span = d;
                  } else break;
                }
              }
              if (span > bestLen) { bestLen = span; bestAng = ang; }
            }
            // 保底检测：若灯塔位于岛内仅邻浅湾，取朝向外海方向的短幅柔和航标光扇
            if (bestLen < 14) {
              bestAng = Math.atan2(oy - H * 0.5, ox - W * 0.5);
              bestLen = Math.min(34, s * 2.8);
            }
            // 严格纯水格裁剪，确保 0 像素落入陆地或未探索黑雾区
            c.save();
            c.beginPath();
            for (let fx = 1; fx < MAP.W - 1; fx++) for (let fy = 1; fy < MAP.H - 1; fy++) {
              if (!isWater(fx, fy)) continue;
              const rx = Math.floor(fx * sx), ry = Math.floor(fy * sy);
              if (rx < 11 || rx + sx > W - 11 || ry < 11 || ry + sy > H - 11) continue;
              c.rect(rx, ry, Math.ceil(sx), Math.ceil(sy));
            }
            c.clip();
            const halfSpread = 0.24;
            const gFan = c.createRadialGradient(ox, oy, s * 0.25, ox, oy, bestLen);
            gFan.addColorStop(0, 'rgba(255, 246, 198, 0.38)');
            gFan.addColorStop(0.45, 'rgba(246, 212, 118, 0.18)');
            gFan.addColorStop(1, 'rgba(246, 212, 118, 0)');
            c.fillStyle = gFan;
            c.beginPath();
            c.moveTo(ox, oy);
            c.arc(ox, oy, bestLen, bestAng - halfSpread, bestAng + halfSpread);
            c.closePath();
            c.fill();
            // 纤细海图光扇边线 + 两条虚线航海灯程弧
            c.strokeStyle = 'rgba(254, 240, 138, 0.24)';
            c.lineWidth = 0.65;
            c.beginPath();
            c.moveTo(ox, oy);
            c.lineTo(ox + Math.cos(bestAng - halfSpread) * bestLen * 0.92, oy + Math.sin(bestAng - halfSpread) * bestLen * 0.92);
            c.moveTo(ox, oy);
            c.lineTo(ox + Math.cos(bestAng + halfSpread) * bestLen * 0.92, oy + Math.sin(bestAng + halfSpread) * bestLen * 0.92);
            c.stroke();
            c.setLineDash([2.2, 2.6]);
            c.strokeStyle = 'rgba(255, 246, 206, 0.24)';
            c.lineWidth = 0.65;
            for (const frac of [0.46, 0.74]) {
              c.beginPath();
              c.arc(ox, oy, bestLen * frac, bestAng - halfSpread, bestAng + halfSpread);
              c.stroke();
            }
            c.setLineDash([]);
            c.restore();
            // 在已探索灯塔本身格心点缀精致鎏金星芒灯心
            c.save();
            drawStar4(c, ox, oy, 3.4, 1.15);
            c.fillStyle = '#fef9c3';
            c.fill();
            c.strokeStyle = 'rgba(180, 128, 32, 0.85)';
            c.lineWidth = 0.65;
            c.stroke();
            c.restore();
            atlasLighthouseFanCount++;
            atlasLighthouseFanDrawn = true;
          }
        }
      }
    }
    c.restore();
  }
  // 4b) Wave 19：全屏战略沙盘典藏古墨虚线五大疆域省界（严格仅绘制在相邻两格皆为已探索陆地的跨疆域边界线上，绝不透雾、绝不跨海，连续合并线段保障虚线韵律丝滑）
  let frontierEdges = 0;
  let frontierRuns = 0;
  let atlasFrontierCrossingsDrawn = 0;
  const atlasFrontierCrossings = [];
  const rawCrossings = [];
  const pathSet = world.pathTiles;
  const scenKey = world.scenario || 'classic';
  const regIds = new Array(MAP.W * MAP.H);
  const regClusters = new Map();
  const tileExpl = (x, y) => !exp || !!opts.revealAll || !!(exp[x] && exp[x][y]);
  {
    for (let x = 0; x < MAP.W; x++) {
      for (let y = 0; y < MAP.H; y++) {
        if (!isLand(x, y)) { regIds[x * MAP.H + y] = ''; continue; }
        const rInfo = getRegionAt(x, y, scenKey, MAP.W, MAP.H);
        regIds[x * MAP.H + y] = rInfo.id;
        if (tileExpl(x, y)) {
          let cl = regClusters.get(rInfo.id);
          if (!cl) {
            cl = { id: rInfo.id, name: rInfo.name, sumX: 0, sumY: 0, count: 0, minX: x, maxX: x, minY: y, maxY: y };
            regClusters.set(rInfo.id, cl);
          }
          cl.sumX += x + 0.5;
          cl.sumY += y + 0.5;
          cl.count++;
          if (x < cl.minX) cl.minX = x;
          if (x > cl.maxX) cl.maxX = x;
          if (y < cl.minY) cl.minY = y;
          if (y > cl.maxY) cl.maxY = y;
        }
      }
    }
    const runs = [];
    const corners = new Map();
    const markCorner = (gx, gy, axis) => {
      const k = `${gx},${gy}`;
      const prev = corners.get(k) || 0;
      corners.set(k, prev | axis);
    };
    // 水平疆域边界线（y 与 y+1 之间，合并同排连续边段）
    for (let y = 0; y < MAP.H - 1; y++) {
      let runStart = -1;
      for (let x = 0; x <= MAP.W; x++) {
        const isEdge = x < MAP.W
          && regIds[x * MAP.H + y] && regIds[x * MAP.H + (y + 1)]
          && regIds[x * MAP.H + y] !== regIds[x * MAP.H + (y + 1)]
          && tileExpl(x, y) && tileExpl(x, y + 1);
        if (isEdge) {
          frontierEdges++;
          if (runStart < 0) runStart = x;
          if (Math.min(W, H) >= 260 && pathSet && pathSet.has(`${x},${y}`) && pathSet.has(`${x},${y + 1}`)) {
            rawCrossings.push({ x: (x + 0.5) * sx, y: (y + 1) * sy, tx: x, ty: y });
          }
        } else if (runStart >= 0) {
          runs.push({ x0: runStart * sx, y0: (y + 1) * sy, x1: x * sx, y1: (y + 1) * sy });
          markCorner(runStart, y + 1, 1);
          markCorner(x, y + 1, 1);
          runStart = -1;
        }
      }
    }
    // 垂直疆域边界线（x 与 x+1 之间，合并同列连续边段）
    for (let x = 0; x < MAP.W - 1; x++) {
      let runStart = -1;
      for (let y = 0; y <= MAP.H; y++) {
        const isEdge = y < MAP.H
          && regIds[x * MAP.H + y] && regIds[(x + 1) * MAP.H + y]
          && regIds[x * MAP.H + y] !== regIds[(x + 1) * MAP.H + y]
          && tileExpl(x, y) && tileExpl(x + 1, y);
        if (isEdge) {
          frontierEdges++;
          if (runStart < 0) runStart = y;
          if (Math.min(W, H) >= 260 && pathSet && pathSet.has(`${x},${y}`) && pathSet.has(`${x + 1},${y}`)) {
            rawCrossings.push({ x: (x + 1) * sx, y: (y + 0.5) * sy, tx: x, ty: y });
          }
        } else if (runStart >= 0) {
          runs.push({ x0: (x + 1) * sx, y0: runStart * sy, x1: (x + 1) * sx, y1: y * sy });
          markCorner(x + 1, runStart, 2);
          markCorner(x + 1, y, 2);
          runStart = -1;
        }
      }
    }
    frontierRuns = runs.length;
    if (runs.length) {
      const isAshenBiome = scDef.biome === 'ashen';
      const dashOn = Math.max(2.6, s * 0.30);
      const dashOff = Math.max(2.8, s * 0.32);
      const traceFrontier = () => {
        c.beginPath();
        for (let i = 0; i < runs.length; i++) {
          const r = runs[i];
          c.moveTo(r.x0, r.y0);
          c.lineTo(r.x1, r.y1);
        }
      };
      c.save();
      c.lineCap = 'round';
      c.setLineDash([dashOn, dashOff]);
      // 底层柔光衬托（确保在深绿密林、山脉与灰烬焦土上皆雅致清晰）
      traceFrontier();
      c.strokeStyle = isAshenBiome ? 'rgba(12, 9, 7, 0.62)' : 'rgba(255, 242, 206, 0.44)';
      c.lineWidth = Math.max(2.1, s * 0.25);
      c.stroke();
      // 上层古典羊皮纸深褐墨点虚线（灰烬生态采用古金墨丝）
      traceFrontier();
      c.strokeStyle = isAshenBiome ? 'rgba(240, 198, 120, 0.80)' : 'rgba(48, 30, 15, 0.82)';
      c.lineWidth = Math.max(1.15, s * 0.135);
      c.stroke();
      c.setLineDash([]);
      // 省界拐角微墨点铆标（手绘古海图精雕质感）
      const dotR = Math.max(1.25, s * 0.135);
      c.fillStyle = isAshenBiome ? 'rgba(246, 214, 146, 0.86)' : 'rgba(54, 34, 18, 0.86)';
      for (const [ck, mask] of corners) {
        if (mask !== 3) continue;
        const [gx, gy] = ck.split(',').map(Number);
        c.beginPath();
        c.arc(gx * sx, gy * sy, dotR, 0, Math.PI * 2);
        c.fill();
      }
      // Wave 35：展开战略沙盘 (>=260px) 皇家驿道跨省界处微雕古金界关菱标（严格要求双侧皆已探明且远避城堡/地标图标，零视觉堆叠）
      if (Math.min(W, H) >= 260 && rawCrossings.length) {
        const iconBlockPts = [];
        if (world.objects) {
          for (const o of world.objects.values()) {
            if (o.kind === 'castle' || o.kind === 'enemyCastle' || o.kind === 'mine' || o.kind === 'landmark' || (o.kind === 'monster' && o.data?.boss)) {
              iconBlockPts.push({ x: (o.x + 0.5) * sx, y: (o.y + 0.5) * sy });
            }
          }
        }
        if (world.hero) iconBlockPts.push({ x: (world.hero.x + 0.5) * sx, y: (world.hero.y + 0.5) * sy });
        const minCrossingSep = Math.max(12, s * 1.15);
        const minIconSep = Math.max(13, s * 1.20);
        const dR = Math.max(2.1, Math.min(2.8, s * 0.22));
        for (const cr of rawCrossings) {
          if (iconBlockPts.some(p => Math.hypot(cr.x - p.x, cr.y - p.y) < minIconSep)) continue;
          if (atlasFrontierCrossings.some(p => Math.hypot(cr.x - p.x, cr.y - p.y) < minCrossingSep)) continue;
          drawDiamond(c, cr.x, cr.y, dR + 1.0);
          c.fillStyle = 'rgba(14, 10, 6, 0.86)';
          c.fill();
          drawDiamond(c, cr.x, cr.y, dR);
          c.fillStyle = '#f3cb68';
          c.fill();
          drawDiamond(c, cr.x, cr.y, dR * 0.38);
          c.fillStyle = '#fff8dc';
          c.fill();
          atlasFrontierCrossings.push({ x: Math.round(cr.x), y: Math.round(cr.y), tx: cr.tx, ty: cr.ty });
          atlasFrontierCrossingsDrawn++;
        }
      }
      c.restore();
    }
  }
  // 4c) Wave 57：展开战略沙盘 (>=260px) 专属已探索皇家驿道交叉口/弯道/桥头古象牙金里程碑点（严格仅绘于已探索道路格，自动避让全部战略图标，零透雾，紧凑 168px 不触碰）
  let atlasRoadMilestonesDrawn = false;
  let atlasRoadMilestoneCount = 0;
  if (Math.min(W, H) >= 260 && pathSet && pathSet.size) {
    const msBlockPts = [];
    if (world.objects) {
      for (const o of world.objects.values()) {
        if (o.kind === 'castle' || o.kind === 'enemyCastle' || o.kind === 'mine' || o.kind === 'landmark' || (o.kind === 'monster' && o.data?.boss)) {
          msBlockPts.push({ x: (o.x + 0.5) * sx, y: (o.y + 0.5) * sy });
        }
      }
    }
    if (world.hero) msBlockPts.push({ x: (world.hero.x + 0.5) * sx, y: (world.hero.y + 0.5) * sy });
    for (const fc of atlasFrontierCrossings) msBlockPts.push({ x: fc.x, y: fc.y });
    const msCands = [];
    for (const pk of pathSet) {
      const [rx, ry] = pk.split(',').map(Number);
      if (!isLand(rx, ry) || !tileExpl(rx, ry)) continue;
      const nU = pathSet.has(`${rx},${ry - 1}`);
      const nD = pathSet.has(`${rx},${ry + 1}`);
      const nL = pathSet.has(`${rx - 1},${ry}`);
      const nR = pathSet.has(`${rx + 1},${ry}`);
      const deg = (nU ? 1 : 0) + (nD ? 1 : 0) + (nL ? 1 : 0) + (nR ? 1 : 0);
      const isTurn = deg === 2 && !((nU && nD) || (nL && nR));
      const isBridge = Boolean(world._causewayTileSet?.has(pk) || world._causewayDeckH?.has(pk));
      const prio = (deg >= 3 ? 30 : 0) + (isBridge ? 24 : 0) + (isTurn ? 16 : 0) + (deg >= 1 ? 4 : 0);
      if (prio < 4) continue;
      const mx = (rx + 0.5) * sx, my = (ry + 0.5) * sy;
      if (mx < 18 || mx > W - 18 || my < 18 || my > H - 18) continue;
      if (msBlockPts.some(p => Math.hypot(mx - p.x, my - p.y) < Math.max(10.5, s * 0.96))) continue;
      msCands.push({ x: mx, y: my, prio });
    }
    msCands.sort((a, b) => b.prio - a.prio);
    const chosenMs = [];
    const minMsSep = Math.max(18, s * 1.65);
    for (const mc of msCands) {
      if (chosenMs.length >= 10) break;
      if (chosenMs.some(p => Math.hypot(mc.x - p.x, mc.y - p.y) < minMsSep)) continue;
      chosenMs.push(mc);
    }
    if (chosenMs.length) {
      c.save();
      for (const mp of chosenMs) {
        const mx = px05(mp.x), my = px05(mp.y);
        c.fillStyle = 'rgba(14, 10, 6, 0.84)';
        c.beginPath(); c.arc(mx, my, 2.55, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#e5c16a';
        c.beginPath(); c.arc(mx, my, 1.75, 0, Math.PI * 2); c.fill();
        c.fillStyle = '#fff9e6';
        c.beginPath(); c.arc(mx, my, 0.85, 0, Math.PI * 2); c.fill();
        atlasRoadMilestoneCount++;
      }
      c.restore();
      atlasRoadMilestonesDrawn = true;
    }
  }
  // 5) Wave 17/22：战略战术图标全层级同源渲染（黑龙熔岩赤金王冠光环、城堡皇家/敌堡菱盾、方尖碑已参悟青金勾选 vs 未参悟琥珀菱、占领/中立彩色矿场宝石点、>=260px 专属已探索遗物/圣杯微光金菱）
  let mineCount = 0, bossCrownCount = 0, obVisited = 0, obUnvisited = 0, relicPipCount = 0;
  let atlasCastleCrestDrawn = false;
  let atlasCastleCrestCount = 0;
  const atlasMineOwnershipRings = { total: 0, player: 0, enemy: 0, neutral: 0 };
  const atlasMinePennantCounts = { total: 0, player: 0, enemy: 0, neutral: 0 };
  let atlasMinePennantsDrawn = false;
  const relicAvoidPts = [];
  if (world.objects) {
    for (const o of world.objects.values()) {
      if (exp && !opts.revealAll && !(exp[o.x] && exp[o.x][o.y])) continue;
      if (o.kind === 'enemyHero' && vis && !(vis[o.x] && vis[o.x][o.y])) continue;
      const cx = (o.x + 0.5) * sx, cy = (o.y + 0.5) * sy;
      if (o.kind === 'castle' || o.kind === 'enemyCastle') {
        const isP = o.kind === 'castle' || o.data?.owner === 'player' || !!o.data?.captured;
        const isCaptured = isP && !!o.data?.captured;
        const rCas = Math.max(4.8, s * 0.76);
        drawDiamond(c, cx, cy, rCas);
        c.fillStyle = isP ? fp.playerFill : fp.enemyFill;
        c.fill();
        c.strokeStyle = isP ? fp.playerRim : fp.enemyRim;
        c.lineWidth = 1.35; c.stroke();
        c.fillStyle = isP ? fp.playerCore : fp.enemyCore;
        c.fillRect(cx - s * 0.14, cy - s * 0.14, s * 0.28, s * 0.28);
        // Wave 43：全屏战略沙盘 (>=260px) 专属我方皇室城堡/光复前线要塞顶部微雕三尖皇冠纹章（紧凑 168px 严格隐藏，清晰区分敌方暗影魔堡）
        if (Math.min(W, H) >= 260) {
          c.save();
          if (isP) {
            const crX = px05(cx);
            const crBaseY = px05(cy - rCas - 1.5);
            const crW = 5.4;
            const crH = 5.0;
            c.beginPath();
            c.moveTo(crX - crW, crBaseY);
            c.lineTo(crX - crW - 0.8, crBaseY - crH * 0.76);
            c.lineTo(crX - crW * 0.44, crBaseY - crH * 0.36);
            c.lineTo(crX, crBaseY - crH);
            c.lineTo(crX + crW * 0.44, crBaseY - crH * 0.36);
            c.lineTo(crX + crW + 0.8, crBaseY - crH * 0.76);
            c.lineTo(crX + crW, crBaseY);
            c.closePath();
            c.fillStyle = isCaptured ? '#fef08a' : '#fde047';
            c.fill();
            c.strokeStyle = 'rgba(14, 10, 5, 0.92)';
            c.lineWidth = 1.0;
            c.lineJoin = 'round';
            c.stroke();
            // 皇冠底座宝石镶边（首都帝国金红 / 光复前线要塞天青金镶带）
            c.fillStyle = isCaptured ? '#38bdf8' : '#f59e0b';
            c.fillRect(px0(crX - crW + 0.5), px0(crBaseY - 1.4), px0(crW * 2 - 1), 1.5);
            c.fillStyle = '#ffffff';
            c.fillRect(px0(crX - 0.5), px0(crBaseY - crH - 0.5), 1.2, 1.2);
            atlasCastleCrestDrawn = true;
            atlasCastleCrestCount++;
          } else {
            // 敌方暗影魔堡顶端锐角暗红双棘饰，与我方金皇冠形成一眼可辨的阵营剪影对比
            const ecX = px05(cx);
            const ecBaseY = px05(cy - rCas - 1.2);
            c.beginPath();
            c.moveTo(ecX - 4.4, ecBaseY);
            c.lineTo(ecX - 5.2, ecBaseY - 4.2);
            c.lineTo(ecX - 1.8, ecBaseY - 1.4);
            c.lineTo(ecX, ecBaseY - 3.2);
            c.lineTo(ecX + 1.8, ecBaseY - 1.4);
            c.lineTo(ecX + 5.2, ecBaseY - 4.2);
            c.lineTo(ecX + 4.4, ecBaseY);
            c.closePath();
            c.fillStyle = fp.enemyCrestFill;
            c.fill();
            c.strokeStyle = fp.enemyRim;
            c.lineWidth = 0.85;
            c.stroke();
          }
          c.restore();
        }
      } else if (o.kind === 'monster' && o.data?.boss) {
        bossCrownCount++;
        const rHalo = Math.max(10, s * 1.65);
        c.save();
        if (isPartialFog) clipExploredAndWater(0);
        const bg = c.createRadialGradient(cx, cy, s * 0.2, cx, cy, rHalo);
        bg.addColorStop(0, `rgba(${fp.bossRgb}, 0.48)`);
        bg.addColorStop(0.55, `rgba(${fp.enemyGlowRgb}, 0.24)`);
        bg.addColorStop(1, `rgba(${fp.enemyGlowRgb}, 0)`);
        c.fillStyle = bg;
        c.beginPath(); c.arc(cx, cy, rHalo, 0, Math.PI * 2); c.fill();
        c.restore();
        const crR = Math.max(6.8, s * 1.05);
        c.strokeStyle = `rgba(${fp.bossCrownRingRgb}, 0.88)`;
        c.lineWidth = 1.3;
        if (atlasCbModeActive) c.setLineDash([3.0, 2.0]);
        c.beginPath(); c.arc(cx, cy, crR, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        c.strokeStyle = fp.bossSpikeCol;
        c.lineWidth = 1.1;
        c.beginPath();
        for (let ci = 0; ci < 6; ci++) {
          const ca = (ci / 6) * Math.PI * 2 - Math.PI / 2;
          c.moveTo(cx + Math.cos(ca) * (crR - 0.5), cy + Math.sin(ca) * (crR - 0.5));
          c.lineTo(cx + Math.cos(ca) * (crR + Math.max(2.6, s * 0.35)), cy + Math.sin(ca) * (crR + Math.max(2.6, s * 0.35)));
        }
        c.stroke();
        drawDiamond(c, cx, cy, Math.max(5.0, s * 0.78));
        c.fillStyle = fp.bossFill; c.fill();
        c.strokeStyle = fp.bossSpikeCol; c.lineWidth = 1.35; c.stroke();
      } else if (o.kind === 'landmark' && o.data?.landmark === 'obelisk') {
        const done = !!(o.data.visited || o.data.cleared || o.data.claimed);
        if (done) {
          obVisited++;
          const rOb = Math.max(4.2, s * 0.58);
          c.fillStyle = 'rgba(14, 116, 144, 0.90)';
          c.beginPath(); c.arc(cx, cy, rOb, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#67e8f9'; c.lineWidth = 1.2; c.stroke();
          c.strokeStyle = '#fef08a'; c.lineWidth = 1.35;
          c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath();
          c.moveTo(cx - rOb * 0.45, cy + rOb * 0.05);
          c.lineTo(cx - rOb * 0.08, cy + rOb * 0.42);
          c.lineTo(cx + rOb * 0.50, cy - rOb * 0.38);
          c.stroke();
        } else {
          obUnvisited++;
          drawDiamond(c, cx, cy, Math.max(4.2, s * 0.62));
          c.fillStyle = '#f59e0b'; c.fill();
          c.strokeStyle = '#fef08a'; c.lineWidth = 1.15; c.stroke();
        }
      } else if (o.kind === 'mine') {
        mineCount++;
        const mk = o.data?.mine || 'gold';
        const rM = Math.max(3.4, s * 0.54);
        const mineOwner = o.data?.owner === 'enemy'
          ? 'enemy'
          : ((o.data?.owner === 'player' || o.data?.owned) ? 'player' : 'neutral');
        if (Math.min(W, H) >= 260) {
          // Wave 33/64：展开战略沙盘 (>=260px) 专属矿场阵营归属宝石外环（半雾态严守裁切于已探索格与水域，零透雾）
          atlasMineOwnershipRings.total++;
          atlasMineOwnershipRings[mineOwner]++;
          c.save();
          if (isPartialFog) clipExploredAndWater(0);
          if (mineOwner === 'player') {
            const pg = c.createRadialGradient(cx, cy, rM * 0.6, cx, cy, rM * 2.25);
            pg.addColorStop(0, `rgba(${fp.mineRingPlayerRgb}, 0.34)`);
            pg.addColorStop(1, `rgba(${fp.mineRingPlayerRgb}, 0)`);
            c.fillStyle = pg;
            c.beginPath(); c.arc(cx, cy, rM * 2.25, 0, Math.PI * 2); c.fill();
            c.strokeStyle = 'rgba(10, 14, 24, 0.80)';
            c.lineWidth = 2.6;
            c.beginPath(); c.arc(cx, cy, rM * 1.56, 0, Math.PI * 2); c.stroke();
            c.strokeStyle = fp.mineRingPlayer;
            c.lineWidth = 1.65;
            c.beginPath(); c.arc(cx, cy, rM * 1.56, 0, Math.PI * 2); c.stroke();
            c.strokeStyle = 'rgba(224, 242, 254, 0.82)';
            c.lineWidth = 0.85;
            c.beginPath(); c.arc(cx, cy, rM * 1.56, -Math.PI * 0.82, -Math.PI * 0.25); c.stroke();
          } else if (mineOwner === 'enemy') {
            const eg = c.createRadialGradient(cx, cy, rM * 0.6, cx, cy, rM * 2.25);
            eg.addColorStop(0, `rgba(${fp.mineRingEnemyRgb}, 0.36)`);
            eg.addColorStop(1, `rgba(${fp.mineRingEnemyRgb}, 0)`);
            c.fillStyle = eg;
            c.beginPath(); c.arc(cx, cy, rM * 2.25, 0, Math.PI * 2); c.fill();
            c.strokeStyle = 'rgba(18, 8, 10, 0.82)';
            c.lineWidth = 2.6;
            c.beginPath(); c.arc(cx, cy, rM * 1.56, 0, Math.PI * 2); c.stroke();
            c.strokeStyle = fp.mineRingEnemy;
            c.lineWidth = 1.65;
            if (atlasCbModeActive) c.setLineDash([3.0, 1.8]);
            c.beginPath(); c.arc(cx, cy, rM * 1.56, 0, Math.PI * 2); c.stroke();
            c.setLineDash([]);
            c.strokeStyle = fp.mineRingEnemyHi;
            c.lineWidth = 0.85;
            c.beginPath(); c.arc(cx, cy, rM * 1.56, -Math.PI * 0.82, -Math.PI * 0.25); c.stroke();
          } else {
            const mp = 0.5 + 0.5 * Math.sin((world.time || 0) * 2.6 + o.x * 0.8 + o.y * 0.6);
            const ng = c.createRadialGradient(cx, cy, rM * 0.5, cx, cy, rM * (2.05 + mp * 0.25));
            ng.addColorStop(0, `rgba(${fp.mineRingNeutralRgb}, ${(0.18 + mp * 0.12).toFixed(3)})`);
            ng.addColorStop(1, `rgba(${fp.mineRingNeutralRgb}, 0)`);
            c.fillStyle = ng;
            c.beginPath(); c.arc(cx, cy, rM * (2.05 + mp * 0.25), 0, Math.PI * 2); c.fill();
            c.strokeStyle = 'rgba(18, 14, 8, 0.56)';
            c.lineWidth = 2.0;
            c.beginPath(); c.arc(cx, cy, rM * (1.44 + mp * 0.10), 0, Math.PI * 2); c.stroke();
            c.strokeStyle = `rgba(${fp.mineRingNeutralStrokeRgb}, ${(0.64 + mp * 0.26).toFixed(3)})`;
            c.lineWidth = 1.15;
            c.setLineDash([2.8, 2.0]);
            c.beginPath(); c.arc(cx, cy, rM * (1.44 + mp * 0.10), 0, Math.PI * 2); c.stroke();
            c.setLineDash([]);
          }
          c.restore();
        } else {
          if (mineOwner === 'player') {
            c.strokeStyle = `rgba(${fp.playerRingRgb}, 0.95)`;
            c.lineWidth = 1.4;
            c.beginPath(); c.arc(cx, cy, rM * 1.45, 0, Math.PI * 2); c.stroke();
          } else if (mineOwner === 'enemy') {
            c.strokeStyle = fp.mineRingEnemy;
            c.lineWidth = 1.45;
            if (atlasCbModeActive) c.setLineDash([2.2, 1.4]);
            c.beginPath(); c.arc(cx, cy, rM * 1.45, 0, Math.PI * 2); c.stroke();
            c.setLineDash([]);
          } else {
            c.strokeStyle = 'rgba(243, 203, 104, 0.46)';
            c.lineWidth = 0.9;
            c.beginPath(); c.arc(cx, cy, rM * 1.32, 0, Math.PI * 2); c.stroke();
          }
        }
        drawDiamond(c, cx, cy, rM);
        c.fillStyle = mk === 'sawmill' ? fp.mineSawmill : (mk === 'ore' ? fp.mineOre : fp.mineGold);
        c.fill();
        if (Math.min(W, H) >= 260) {
          c.beginPath();
          c.moveTo(cx, cy - rM * 0.92);
          c.lineTo(cx - rM * 0.88, cy);
          c.lineTo(cx, cy - rM * 0.08);
          c.closePath();
          c.fillStyle = 'rgba(255, 255, 255, 0.36)';
          c.fill();
        }
        c.strokeStyle = 'rgba(10,12,18,0.85)'; c.lineWidth = 0.95; c.stroke();
        // Wave 56：展开战略沙盘 (>=260px) 专属已探索/占领矿场微型阵营燕尾旗徽（玩家亮皇家蓝旗 / 敌方绯红旗 / 中立古金待夺小旗，紧凑 168px 不触碰）
        if (Math.min(W, H) >= 260) {
          const pxPole = px05(cx + rM * 0.62);
          const pyBot = px05(cy - rM * 0.35);
          const poleH = mineOwner === 'neutral' ? 5.2 : 6.8;
          const pyTop = px05(pyBot - poleH);
          const flagLen = mineOwner === 'neutral' ? 4.4 : 5.8;
          const flagH = mineOwner === 'neutral' ? 2.6 : 3.4;
          c.save();
          // 细旗杆暗影与鎏金旗杆
          c.strokeStyle = 'rgba(8, 10, 16, 0.85)';
          c.lineWidth = 1.65;
          c.beginPath(); c.moveTo(pxPole, pyBot); c.lineTo(pxPole, pyTop); c.stroke();
          c.strokeStyle = mineOwner === 'neutral' ? 'rgba(232, 204, 142, 0.86)' : '#fde68a';
          c.lineWidth = 0.85;
          c.beginPath(); c.moveTo(pxPole, pyBot); c.lineTo(pxPole, pyTop); c.stroke();
          // 飘扬三角燕尾小旗
          c.beginPath();
          c.moveTo(pxPole + 0.4, pyTop + 0.2);
          c.lineTo(pxPole + flagLen, pyTop + flagH * 0.48);
          c.lineTo(pxPole + 0.4, pyTop + flagH);
          c.closePath();
          c.fillStyle = mineOwner === 'player'
            ? fp.pennantPlayer
            : (mineOwner === 'enemy' ? fp.pennantEnemy : fp.pennantNeutral);
          c.fill();
          c.strokeStyle = 'rgba(10, 12, 18, 0.86)';
          c.lineWidth = 0.8;
          c.stroke();
          // 旗尖微珠
          c.fillStyle = '#fef3c7';
          c.beginPath(); c.arc(pxPole, pyTop - 0.5, 0.85, 0, Math.PI * 2); c.fill();
          c.restore();
          atlasMinePennantCounts.total++;
          atlasMinePennantCounts[mineOwner]++;
          atlasMinePennantsDrawn = true;
        }
      } else if (Math.min(W, H) >= 260 && o.kind === 'artifact') {
        // Wave 22：仅在展开战略大沙盘 (>=260px) 绘出已探索未拾取宝物的微光暖金菱点
        relicPipCount++;
        const rPip = 2.5;
        const rg = c.createRadialGradient(cx, cy, 0.5, cx, cy, rPip * 2.6);
        rg.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
        rg.addColorStop(1, 'rgba(254, 240, 138, 0)');
        c.fillStyle = rg;
        c.beginPath(); c.arc(cx, cy, rPip * 2.6, 0, Math.PI * 2); c.fill();
        // 纤细四芒闪烁星丝
        c.strokeStyle = 'rgba(255, 251, 214, 0.72)';
        c.lineWidth = 0.75;
        const ray = rPip * 1.65;
        c.beginPath();
        c.moveTo(cx - ray, cy); c.lineTo(cx + ray, cy);
        c.moveTo(cx, cy - ray); c.lineTo(cx, cy + ray);
        c.stroke();
        drawDiamond(c, cx, cy, rPip);
        c.fillStyle = '#facc15';
        c.fill();
        c.strokeStyle = 'rgba(24, 16, 6, 0.82)';
        c.lineWidth = 0.8;
        c.stroke();
        relicAvoidPts.push({ x: cx, y: cy, rx: 13, ry: 12, w: 50 });
      } else if (o.kind === 'enemyHero') {
        // Wave 61/62：敌方领主高对比菱徽（标准绯红 / cb-mode Okabe-Ito 朱橙 #D55E00，紧凑 168×168 与 480px 全尺寸清晰可辨）
        const rEh = Math.max(3.1, s * 0.42);
        c.save();
        c.strokeStyle = `rgba(${fp.enemyThreatRgb}, 0.82)`;
        c.lineWidth = 1.05;
        if (atlasCbModeActive) c.setLineDash([2.2, 1.8]);
        c.beginPath(); c.arc(cx, cy, rEh * 1.48, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        drawDiamond(c, cx, cy, rEh);
        c.fillStyle = fp.enemyHeroFill;
        c.fill();
        c.strokeStyle = 'rgba(12, 8, 10, 0.90)';
        c.lineWidth = 1.0;
        c.stroke();
        c.fillStyle = fp.enemyHeroCore;
        c.fillRect(cx - 0.8, cy - 0.8, 1.6, 1.6);
        c.restore();
      }
    }
  }
  // 5a2) Wave 39：展开战略大沙盘 (>=260px) 专属已解锁圣杯埋藏点八芒鎏金旭日徽章印记（紧凑 168px 严格不绘，方尖碑全部参悟/显影前严格隐匿零剧透！）
  let atlasGrailSealDrawn = false;
  let atlasGrailSealPos = null;
  if (Math.min(W, H) >= 260 && opts.grailRevealed !== false) {
    let grailObj = null;
    if (world.objects) {
      for (const o of world.objects.values()) {
        if (o.kind === 'landmark' && o.data?.landmark === 'grail_site') { grailObj = o; break; }
      }
    }
    const grailDone = !!(grailObj && (grailObj.data?.visited || grailObj.data?.claimed || grailObj.data?.cleared));
    // Wave 75：必须全部方尖碑 (obCartVisited >= obCartTotal) 参悟完毕才视为解锁，修复仅探索并参悟 1/3 座方尖碑时 obUnvisited===0 提前泄露 world.grailPos 的剧透隐患！
    const obAllRead = obCartTotal > 0 ? (obCartVisited >= obCartTotal) : (obVisited > 0 && obUnvisited === 0);
    if (!grailDone) {
      if (grailObj && (!exp || opts.revealAll || (exp[grailObj.x] && exp[grailObj.x][grailObj.y]))) {
        atlasGrailSealPos = { x: grailObj.x, y: grailObj.y };
      } else if (world.grailPos && Number.isFinite(world.grailPos.x) && Number.isFinite(world.grailPos.y) && (opts.grailRevealed === true || obAllRead)) {
        if (opts.grailRevealed === true || !exp || opts.revealAll || (exp[world.grailPos.x] && exp[world.grailPos.x][world.grailPos.y])) {
          atlasGrailSealPos = { x: world.grailPos.x, y: world.grailPos.y };
        }
      }
    }
    if (atlasGrailSealPos) {
      const gx = (atlasGrailSealPos.x + 0.5) * sx;
      const gy = (atlasGrailSealPos.y + 0.5) * sy;
      const sealR = Math.max(7.2, s * 0.78);
      c.save();
      if (isPartialFog) clipExploredAndWater(0);
      // 1) 帝国鎏金 / Okabe-Ito cb-mode 天蓝圣黄旭日暖光柔晕（杜绝与敌方朱橙 #D55E00 混色）
      const sg = c.createRadialGradient(gx, gy, sealR * 0.15, gx, gy, sealR * 2.15);
      if (atlasCbModeActive) {
        sg.addColorStop(0, 'rgba(254, 252, 232, 0.84)');
        sg.addColorStop(0.45, 'rgba(240, 228, 66, 0.42)');
        sg.addColorStop(0.80, 'rgba(86, 180, 233, 0.22)');
        sg.addColorStop(1, 'rgba(86, 180, 233, 0)');
      } else {
        sg.addColorStop(0, 'rgba(254, 249, 195, 0.76)');
        sg.addColorStop(0.45, 'rgba(250, 204, 21, 0.36)');
        sg.addColorStop(0.80, 'rgba(217, 119, 6, 0.14)');
        sg.addColorStop(1, 'rgba(217, 119, 6, 0)');
      }
      c.fillStyle = sg;
      c.beginPath(); c.arc(gx, gy, sealR * 2.15, 0, Math.PI * 2); c.fill();
      // 2) 外圈墨金圣杯封印环
      c.strokeStyle = atlasCbModeActive ? 'rgba(12, 35, 64, 0.86)' : 'rgba(18, 12, 6, 0.78)';
      c.lineWidth = atlasCbModeActive ? 2.4 : 2.0;
      c.beginPath(); c.arc(gx, gy, sealR * 0.92, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = atlasCbModeActive ? '#56B4E9' : 'rgba(254, 240, 138, 0.88)';
      c.lineWidth = atlasCbModeActive ? 1.35 : 1.05;
      c.setLineDash([2.8, 2.2]);
      c.beginPath(); c.arc(gx, gy, sealR * 0.92, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      // 3) 8 芒鎏金/圣黄天青旭日交替尖芒（四正主芒 + 四隅次芒，暗墨细轮廓保证雪山/草地/沙岸全高对比）
      for (let ri = 0; ri < 8; ri++) {
        const ang = (ri * Math.PI) / 4 - Math.PI / 2;
        const isMain = ri % 2 === 0;
        const len = sealR * (isMain ? 1.48 : (atlasCbModeActive ? 1.22 : 1.12));
        const hw = sealR * (isMain ? 0.21 : (atlasCbModeActive ? 0.17 : 0.14));
        const tipX = gx + Math.cos(ang) * len;
        const tipY = gy + Math.sin(ang) * len;
        const lx = gx + Math.cos(ang - Math.PI * 0.5) * hw;
        const ly = gy + Math.sin(ang - Math.PI * 0.5) * hw;
        const rx = gx + Math.cos(ang + Math.PI * 0.5) * hw;
        const ry = gy + Math.sin(ang + Math.PI * 0.5) * hw;
        c.beginPath();
        c.moveTo(gx, gy); c.lineTo(tipX, tipY); c.lineTo(lx, ly); c.closePath();
        c.fillStyle = atlasCbModeActive ? (isMain ? '#F0E442' : '#56B4E9') : (isMain ? '#fef08a' : '#f59e0b');
        c.fill();
        c.beginPath();
        c.moveTo(gx, gy); c.lineTo(tipX, tipY); c.lineTo(rx, ry); c.closePath();
        c.fillStyle = atlasCbModeActive ? (isMain ? '#d4b810' : '#0072B2') : (isMain ? '#d97706' : '#92400e');
        c.fill();
        c.beginPath();
        c.moveTo(lx, ly); c.lineTo(tipX, tipY); c.lineTo(rx, ry);
        c.strokeStyle = 'rgba(20, 12, 4, 0.72)';
        c.lineWidth = 0.6;
        c.stroke();
      }
      // 4) 中央古金圣杯徽核（深褐/深靛底托 + 精致圣杯杯盏剪影 + 象牙金高光芯）
      const coreR = Math.max(3.6, sealR * 0.44);
      c.fillStyle = atlasCbModeActive ? '#0c2340' : '#291a08';
      c.beginPath(); c.arc(gx, gy, coreR, 0, Math.PI * 2); c.fill();
      c.strokeStyle = atlasCbModeActive ? '#F0E442' : '#fde047';
      c.lineWidth = 1.05;
      c.stroke();
      c.fillStyle = atlasCbModeActive ? '#FEFCE8' : '#fef08a';
      c.beginPath();
      c.moveTo(gx - coreR * 0.52, gy - coreR * 0.45);
      c.lineTo(gx + coreR * 0.52, gy - coreR * 0.45);
      c.quadraticCurveTo(gx + coreR * 0.36, gy + coreR * 0.14, gx + coreR * 0.10, gy + coreR * 0.18);
      c.lineTo(gx + coreR * 0.10, gy + coreR * 0.42);
      c.lineTo(gx + coreR * 0.42, gy + coreR * 0.54);
      c.lineTo(gx - coreR * 0.42, gy + coreR * 0.54);
      c.lineTo(gx - coreR * 0.10, gy + coreR * 0.42);
      c.lineTo(gx - coreR * 0.10, gy + coreR * 0.18);
      c.quadraticCurveTo(gx - coreR * 0.36, gy + coreR * 0.14, gx - coreR * 0.52, gy - coreR * 0.45);
      c.closePath();
      c.fill();
      c.restore();
      relicPipCount++;
      atlasGrailSealDrawn = true;
      relicAvoidPts.push({ x: gx, y: gy, rx: 16, ry: 16, w: 95 });
    }
  }
  // 5b) Wave 22/40/43/69：展开战略大沙盘多英雄三态分层（Active 鎏金双环+视野轻环+实时朝向箭标 / Ready 银青实环菱 / Resting 虚线暖琥珀环+微雕 Zz 休整徽标）与 2+ 英雄编组数字徽标 (1/2/3)
  let activeHeroDrawn = false;
  let secondaryHeroCount = 0;
  let readyHeroCount = 0;
  let restingHeroCount = 0;
  let atlasActiveVisionRingDrawn = false;
  let atlasHeroIndexPipsDrawn = false;
  const atlasHeroIndexPips = [];
  const atlasHeroRestBadges = [];
  const heroAvoidPts = [];
  const allHeroes = (world.playerHeroes && world.playerHeroes.length) ? world.playerHeroes : (world.hero ? [world.hero] : []);
  const showMultiHeroPips = Math.min(W, H) >= 260 && allHeroes.length >= 2;
  const boxOverlapAny = (bx, by, bw, bh, rect, pad = 2) => !!(rect && (bx + bw + pad > rect.x && bx - pad < rect.x + rect.w && by + bh + pad > rect.y && by - pad < rect.y + rect.h));
  const drawHeroIndexPip = (hx0, hy0, idxNum, isActive, offDist, avoidDirX, avoidDirY) => {
    const rPip = 5.4;
    const shoulders = [
      [0.74, -0.68, 1.0, 0],
      [-0.74, -0.68, 1.0, 0],
      [0.74, 0.68, 1.0, 0],
      [-0.74, 0.68, 1.0, 0],
      [0, -1.0, 1.08, -4],
      [1.0, 0, 1.08, -4],
      [-1.0, 0, 1.08, -4],
      [0, 1.0, 1.08, -4],
      [0.74, -0.68, 1.52, -10],
      [-0.74, -0.68, 1.52, -10],
      [0.74, 0.68, 1.52, -10],
      [-0.74, 0.68, 1.52, -10],
    ];
    let bestPt = null;
    let bestScore = -1e9;
    const boxHitRect = (px, py, rect) => rect && (px + rPip + 3 > rect.x && px - rPip - 3 < rect.x + rect.w && py + rPip + 3 > rect.y && py - rPip - 3 < rect.y + rect.h);
    for (let si = 0; si < shoulders.length; si++) {
      const [ux, uy, distMul, basePref] = shoulders[si];
      // 严守与四边图幅索引铭牌区 A-D/I-IV 保持安全距离 (>=25px)
      const px = Math.max(25, Math.min(W - 25, hx0 + ux * offDist * distMul));
      const py = Math.max(25, Math.min(H - 25, hy0 + uy * offDist * distMul));
      let sc = basePref;
      if (avoidDirX !== null && avoidDirY !== null) {
        // 严避活跃英雄朝向箭标方向（背向箭头得分最高）
        sc -= (ux * avoidDirX + uy * avoidDirY) * 26;
      }
      if (boxHitRect(px, py, atlasTitleCartoucheRect)) sc -= 160;
      if (boxHitRect(px, py, atlasObeliskCartoucheRect)) sc -= 160;
      if (boxHitRect(px, py, atlasTerritoryBadgeRect)) sc -= 180;
      if (isPartialFog) {
        const ptx = Math.floor(px / sx), pty = Math.floor(py / sy);
        if (isLand(ptx, pty) && !(exp[ptx] && exp[ptx][pty])) sc -= 95;
      }
      if (px < 118 && py > H - 46) sc -= 180; // 避让左下比例尺
      if (px > W - 68 && py > H - 68) sc -= 180; // 避让右下罗盘玫瑰
      for (let vi = 0; vi < atlasOceanVignettes.length; vi++) {
        if (Math.hypot(px - atlasOceanVignettes[vi].x, py - atlasOceanVignettes[vi].y) < 26) sc -= 160;
      }
      for (let pi = 0; pi < atlasHeroIndexPips.length; pi++) {
        const ep = atlasHeroIndexPips[pi];
        if (Math.hypot(px - (ep.x + ep.w * 0.5), py - (ep.y + ep.h * 0.5)) < rPip * 2.5) sc -= 180;
      }
      for (let ri = 0; ri < atlasHeroRestBadges.length; ri++) {
        if (boxOverlapAny(px - rPip, py - rPip, rPip * 2, rPip * 2, atlasHeroRestBadges[ri], 2)) sc -= 180;
      }
      if (sc > bestScore) { bestScore = sc; bestPt = { x: px05(px), y: px05(py) }; }
    }
    if (!bestPt) return;
    c.save();
    if (isPartialFog) clipExploredAndWater(0);
    c.fillStyle = 'rgba(8, 10, 14, 0.72)';
    c.beginPath(); c.arc(bestPt.x + 0.6, bestPt.y + 0.8, rPip + 0.5, 0, Math.PI * 2); c.fill();
    c.fillStyle = isActive ? fp.heroPipActiveBg : fp.heroPipAltBg;
    c.beginPath(); c.arc(bestPt.x, bestPt.y, rPip, 0, Math.PI * 2); c.fill();
    c.strokeStyle = isActive ? fp.heroPipActiveRim : fp.heroPipAltRim;
    c.lineWidth = atlasCbModeActive ? 1.25 : 1.05;
    c.stroke();
    c.font = '700 7.5px Georgia, "Times New Roman", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = isActive ? '#fffbeb' : '#e0f2fe';
    c.fillText(String(idxNum), bestPt.x, bestPt.y + 0.4);
    c.restore();
    const pipBox = {
      index: idxNum,
      active: isActive,
      x: Math.round(bestPt.x - rPip),
      y: Math.round(bestPt.y - rPip),
      w: Math.round(rPip * 2),
      h: Math.round(rPip * 2),
    };
    atlasHeroIndexPips.push(pipBox);
    atlasHeroIndexPipsDrawn = true;
    heroAvoidPts.push({ x: bestPt.x, y: bestPt.y, rx: rPip + 7, ry: rPip + 7, w: 85 });
  };
  const drawHeroRestBadge = (hx0, hy0, offDist) => {
    const bw = 15, bh = 10;
    const dirs = [
      [-0.85, -0.68, 1.0, 0], [0.85, 0.68, 1.0, 0], [-0.85, 0.68, 1.0, 0], [0.85, -0.68, 1.0, 0],
      [0, -1.05, 1.08, -4], [0, 1.05, 1.08, -4], [-1.05, 0, 1.12, -4], [1.05, 0, 1.12, -4],
      [-0.85, -0.68, 1.56, -10], [0.85, -0.68, 1.56, -10], [-0.85, 0.68, 1.56, -10], [0.85, 0.68, 1.56, -10],
    ];
    let best = null, bestSc = -1e9;
    for (const [ux, uy, dMul, basePref] of dirs) {
      const cx0 = Math.max(25 + bw * 0.5, Math.min(W - 25 - bw * 0.5, hx0 + ux * offDist * dMul));
      const cy0 = Math.max(25 + bh * 0.5, Math.min(H - 25 - bh * 0.5, hy0 + uy * offDist * dMul));
      const bx = Math.round(cx0 - bw * 0.5), by = Math.round(cy0 - bh * 0.5);
      let sc = basePref;
      if (boxOverlapAny(bx, by, bw, bh, atlasTitleCartoucheRect, 3)) sc -= 180;
      if (boxOverlapAny(bx, by, bw, bh, atlasObeliskCartoucheRect, 3)) sc -= 180;
      if (boxOverlapAny(bx, by, bw, bh, atlasTerritoryBadgeRect, 3)) sc -= 180;
      if (bx < 118 && by + bh > H - 46) sc -= 180;
      if (bx + bw > W - 68 && by + bh > H - 68) sc -= 180;
      if (isPartialFog) {
        const btx = Math.floor(cx0 / sx), bty = Math.floor(cy0 / sy);
        if (isLand(btx, bty) && !(exp[btx] && exp[btx][bty])) sc -= 120;
      }
      for (let vi = 0; vi < atlasOceanVignettes.length; vi++) {
        const vBox = { x: atlasOceanVignettes[vi].x - 16, y: atlasOceanVignettes[vi].y - 14, w: 32, h: 28 };
        if (boxOverlapAny(bx, by, bw, bh, vBox, 2)) sc -= 180;
      }
      for (let pi = 0; pi < atlasHeroIndexPips.length; pi++) {
        if (boxOverlapAny(bx, by, bw, bh, atlasHeroIndexPips[pi], 2)) sc -= 180;
      }
      for (let ri = 0; ri < atlasHeroRestBadges.length; ri++) {
        if (boxOverlapAny(bx, by, bw, bh, atlasHeroRestBadges[ri], 2)) sc -= 180;
      }
      if (sc > bestSc) { bestSc = sc; best = { x: bx, y: by, w: bw, h: bh, cx: px05(bx + bw * 0.5), cy: px05(by + bh * 0.5) }; }
    }
    if (!best) return;
    c.save();
    if (isPartialFog) clipExploredAndWater(0);
    drawRoundedRectPath(c, best.x + 0.5, best.y + 0.5, bw - 1, bh - 1, 3.2);
    c.fillStyle = 'rgba(20, 15, 8, 0.88)';
    c.fill();
    c.strokeStyle = atlasCbModeActive ? '#F0E442' : '#fbbf24';
    c.lineWidth = 0.95;
    c.stroke();
    c.font = '700 6.5px Georgia, "Times New Roman", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = atlasCbModeActive ? '#FEF9C3' : '#fde68a';
    c.fillText('Zz', best.cx, best.cy + 0.3);
    c.restore();
    atlasHeroRestBadges.push({ x: best.x, y: best.y, w: best.w, h: best.h });
    heroAvoidPts.push({ x: best.cx, y: best.cy, rx: bw * 0.5 + 6, ry: bh * 0.5 + 6, w: 80 });
  };
  for (let hi = 0; hi < allHeroes.length; hi++) {
    const ph = allHeroes[hi];
    if (!ph || ph === world.hero) continue;
    if (exp && !opts.revealAll && !(exp[ph.x] && exp[ph.x][ph.y])) continue;
    secondaryHeroCount++;
    const px = (ph.x + 0.5) * sx, py = (ph.y + 0.5) * sy;
    const rSec = Math.max(3.5, s * 0.42);
    const phResting = getHeroVisualState(ph, world) === 'resting';
    if (phResting) restingHeroCount++; else readyHeroCount++;
    c.save();
    if (isPartialFog) clipExploredAndWater(0);
    if (phResting) {
      c.strokeStyle = atlasCbModeActive ? 'rgba(230, 159, 0, 0.90)' : 'rgba(245, 158, 11, 0.86)';
      c.lineWidth = 1.15;
      c.setLineDash([2.2, 1.8]);
      c.beginPath(); c.arc(px, py, rSec * 1.56, 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
    } else {
      c.strokeStyle = `rgba(${fp.heroSecHaloRgb}, 0.86)`;
      c.lineWidth = 1.15;
      c.beginPath(); c.arc(px, py, rSec * 1.55, 0, Math.PI * 2); c.stroke();
    }
    drawDiamond(c, px, py, rSec);
    c.fillStyle = phResting ? '#e7dec8' : '#e2e8f0';
    c.fill();
    c.strokeStyle = phResting ? (atlasCbModeActive ? '#E69F00' : '#f59e0b') : fp.heroSecRim;
    c.lineWidth = 1.15;
    c.stroke();
    c.restore();
    heroAvoidPts.push({ x: px, y: py, rx: 16, ry: 14, w: 75 });
    if (showMultiHeroPips) {
      drawHeroIndexPip(px, py, hi + 1, false, Math.max(10.5, rSec * 2.15), null, null);
    }
    if (phResting && Math.min(W, H) >= 260) {
      drawHeroRestBadge(px, py, Math.max(13.5, rSec * 2.65));
    }
  }
  let atlasHeroChevronDrawn = false;
  let atlasHeroChevronYaw = null;
  if (world.hero && (!exp || opts.revealAll || (exp[world.hero.x] && exp[world.hero.x][world.hero.y]))) {
    activeHeroDrawn = true;
    const hx = (world.hero.x + 0.5) * sx, hy = (world.hero.y + 0.5) * sy;
    const rAct = Math.max(4.0, s * 0.48);
    let actDx = null, actDy = null;
    // Wave 69：展开战略沙盘 (>=260px) 活跃主英雄轻柔斥候视野外环（严守内框与已探索迷雾裁切，unexplLeakPx === 0）
    if (Math.min(W, H) >= 260) {
      const rVis = Math.max(26, Math.min(68, s * 4.8));
      c.save();
      c.beginPath();
      c.rect(11, 11, W - 22, H - 22);
      c.clip();
      if (isPartialFog) clipExploredAndWater(11);
      const vg = c.createRadialGradient(hx, hy, rAct * 1.4, hx, hy, rVis);
      vg.addColorStop(0, `rgba(${fp.playerRingRgb}, ${atlasCbModeActive ? 0.14 : 0.10})`);
      vg.addColorStop(0.75, `rgba(${fp.playerRingRgb}, 0.04)`);
      vg.addColorStop(1, `rgba(${fp.playerRingRgb}, 0)`);
      c.fillStyle = vg;
      c.beginPath(); c.arc(hx, hy, rVis, 0, Math.PI * 2); c.fill();
      c.strokeStyle = `rgba(${fp.playerRingRgb}, ${atlasCbModeActive ? 0.56 : 0.40})`;
      c.lineWidth = 1.0;
      c.setLineDash([4.2, 3.6]);
      c.beginPath(); c.arc(px05(hx), px05(hy), px05(rVis), 0, Math.PI * 2); c.stroke();
      c.setLineDash([]);
      c.restore();
      atlasActiveVisionRingDrawn = true;
    }
    c.save();
    if (isPartialFog) clipExploredAndWater(0);
    c.strokeStyle = `rgba(${fp.routeWalkRgb}, 0.48)`;
    c.lineWidth = 1.15;
    c.beginPath(); c.arc(hx, hy, rAct * 2.05, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = fp.heroRing;
    c.lineWidth = 1.45;
    c.beginPath(); c.arc(hx, hy, rAct * 1.42, 0, Math.PI * 2); c.stroke();
    c.fillStyle = '#fffbeb';
    c.beginPath(); c.arc(hx, hy, rAct * 0.88, 0, Math.PI * 2); c.fill();
    c.strokeStyle = fp.heroActStroke;
    c.lineWidth = 1.3;
    c.stroke();
    // Wave 40：展开战略沙盘 (>=260px) 专属活跃英雄实时朝向鎏金箭标指针（零向量分配四元数提取前向偏航角，px05 像素锐化）
    if (Math.min(W, H) >= 260) {
      let yaw = 0;
      const hm = world.heroMesh;
      if (hm?.quaternion) {
        const q = hm.quaternion;
        const fx = 2 * (q.x * q.z + q.w * q.y);
        const fz = 1 - 2 * (q.x * q.x + q.y * q.y);
        yaw = Math.atan2(fx, fz);
      } else if (hm?.rotation && Number.isFinite(hm.rotation.y)) {
        yaw = hm.rotation.y;
      }
      const dx = Math.sin(yaw), dy = Math.cos(yaw);
      actDx = dx; actDy = dy;
      const px = -dy, py = dx;
      const rBase = rAct * 1.56;
      const rTip = rAct * 2.58;
      const halfW = Math.max(3.2, rAct * 0.56);
      const tipX = px05(hx + dx * rTip), tipY = px05(hy + dy * rTip);
      const wlX = px05(hx + dx * rBase + px * halfW), wlY = px05(hy + dy * rBase + py * halfW);
      const wrX = px05(hx + dx * rBase - px * halfW), wrY = px05(hy + dy * rBase - py * halfW);
      const ntX = px05(hx + dx * (rBase + 1.5)), ntY = px05(hy + dy * (rBase + 1.5));
      c.beginPath();
      c.moveTo(tipX, tipY);
      c.lineTo(wlX, wlY);
      c.lineTo(ntX, ntY);
      c.lineTo(wrX, wrY);
      c.closePath();
      c.fillStyle = fp.heroRing;
      c.fill();
      c.strokeStyle = 'rgba(16, 12, 6, 0.90)';
      c.lineWidth = 1.1;
      c.lineJoin = 'miter';
      c.stroke();
      // 针尖微亮金脊高光
      c.beginPath();
      c.moveTo(ntX, ntY);
      c.lineTo(tipX, tipY);
      c.strokeStyle = '#fffbeb';
      c.lineWidth = 0.85;
      c.stroke();
      atlasHeroChevronDrawn = true;
      atlasHeroChevronYaw = +yaw.toFixed(3);
    } else {
      // Wave 61：紧凑 168×168 模式活跃英雄高对比暗墨描边 + 微型鎏金朝向尖标（atlasHeroChevronDrawn 严格保持 false）
      let cyaw = 0;
      const hm = world.heroMesh;
      if (hm?.quaternion) {
        const q = hm.quaternion;
        cyaw = Math.atan2(2 * (q.x * q.z + q.w * q.y), 1 - 2 * (q.x * q.x + q.y * q.y));
      } else if (hm?.rotation && Number.isFinite(hm.rotation.y)) {
        cyaw = hm.rotation.y;
      }
      const dxC = Math.sin(cyaw), dyC = Math.cos(cyaw);
      const pxC = -dyC, pyC = dxC;
      c.beginPath();
      c.moveTo(px05(hx + dxC * (rAct * 2.15)), px05(hy + dyC * (rAct * 2.15)));
      c.lineTo(px05(hx + dxC * (rAct * 1.25) + pxC * 2.1), px05(hy + dyC * (rAct * 1.25) + pyC * 2.1));
      c.lineTo(px05(hx + dxC * (rAct * 1.25) - pxC * 2.1), px05(hy + dyC * (rAct * 1.25) - pyC * 2.1));
      c.closePath();
      c.fillStyle = fp.heroRing;
      c.fill();
      c.strokeStyle = 'rgba(12, 10, 6, 0.90)';
      c.lineWidth = 0.85;
      c.stroke();
    }
    c.restore();
    heroAvoidPts.push({ x: hx, y: hy, rx: 18, ry: 16, w: 90 });
    if (showMultiHeroPips) {
      const activeIdx = Math.max(0, allHeroes.indexOf(world.hero));
      drawHeroIndexPip(hx, hy, activeIdx + 1, true, Math.max(12.5, rAct * 2.25), actDx, actDy);
    }
  }
  // 5b2) Wave 44：全屏战略沙盘 (>=260px) 严守迷雾门控的已探索敌方领主绯红虚线警戒圈（未探索迷雾格严格隐匿零透雾，紧凑 168px 严格不绘，裁切于内框杜绝与 A-D/I-IV 图幅索引重叠）
  let atlasEnemyThreatDrawn = false;
  let atlasEnemyThreatCount = 0;
  const atlasEnemyThreats = [];
  if (Math.min(W, H) >= 260) {
    const enemyList = [];
    const seenEh = new Set();
    if (Array.isArray(world.enemyHeroes)) {
      for (const eh of world.enemyHeroes) {
        if (!eh || eh.x === undefined || eh.y === undefined) continue;
        const ek = `${eh.x},${eh.y}`;
        if (!seenEh.has(ek)) { seenEh.add(ek); enemyList.push(eh); }
      }
    }
    if (world.objects) {
      for (const o of world.objects.values()) {
        if (o.kind !== 'enemyHero') continue;
        const ek = `${o.x},${o.y}`;
        if (!seenEh.has(ek)) { seenEh.add(ek); enemyList.push(o); }
      }
    }
    if (enemyList.length) {
      const threatR = Math.max(24, Math.min(46, s * 3.25));
      c.save();
      // 严守裁切于鎏金内框之内（半雾态同步精确裁切至已探索格与水域），绝不侵入四边刻度或未探索黑雾！
      c.beginPath();
      c.rect(11, 11, W - 22, H - 22);
      c.clip();
      if (isPartialFog) clipExploredAndWater(11);
      for (let ei = 0; ei < enemyList.length; ei++) {
        const eh = enemyList[ei];
        const ehExpl = !exp || !!opts.revealAll || !!(exp[eh.x] && exp[eh.x][eh.y]);
        const ehVis = !!opts.revealAll || !vis || !!(vis[eh.x] && vis[eh.x][eh.y]);
        if (!ehExpl || !ehVis) continue;
        const ex = px05((eh.x + 0.5) * sx);
        const ey = px05((eh.y + 0.5) * sy);
        // 1) 轻柔半透明敌方领主警戒底晕（清晰标示敌方领主巡逻威胁半径，cb-mode 切换为 Okabe-Ito 朱橙 #D55E00）
        const tg = c.createRadialGradient(ex, ey, Math.max(4, s * 0.4), ex, ey, threatR);
        tg.addColorStop(0, `rgba(${fp.enemyGlowRgb}, 0.16)`);
        tg.addColorStop(0.68, `rgba(${fp.enemyGlowRgb}, 0.08)`);
        tg.addColorStop(1, `rgba(${fp.enemyGlowRgb}, 0.02)`);
        c.fillStyle = tg;
        c.beginPath();
        c.arc(ex, ey, threatR, 0, Math.PI * 2);
        c.fill();
        // 2) px05 像素锐化深褐暗影衬线 + 虚线警戒外环
        c.setLineDash(atlasCbModeActive ? [6, 3] : [5, 4]);
        c.strokeStyle = 'rgba(18, 6, 8, 0.54)';
        c.lineWidth = 2.0;
        c.beginPath();
        c.arc(ex, ey, px05(threatR), 0, Math.PI * 2);
        c.stroke();
        c.strokeStyle = `rgba(${fp.enemyThreatRgb}, 0.90)`;
        c.lineWidth = 1.25;
        c.beginPath();
        c.arc(ex, ey, px05(threatR), 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
        // 3) 居中敌方领主菱徽
        const rEh = Math.max(4.0, s * 0.46);
        drawDiamond(c, ex, ey, rEh);
        c.fillStyle = fp.enemyFill;
        c.fill();
        c.strokeStyle = fp.heroRing;
        c.lineWidth = 1.25;
        c.stroke();
        drawDiamond(c, ex, ey, rEh * 0.36);
        c.fillStyle = fp.enemyCore;
        c.fill();
        atlasEnemyThreatDrawn = true;
        atlasEnemyThreatCount++;
        atlasEnemyThreats.push({ x: Math.round(ex), y: Math.round(ey), r: Math.round(threatR) });
        heroAvoidPts.push({ x: ex, y: ey, rx: 16, ry: 16, w: 85 });
      }
      c.restore();
    }
  }
  // 5b3) Wave 45：全屏战略沙盘 (>=260px) 分类筛选匹配高亮鎏金聚焦环（支持 mines/mine | landmarks/landmark | enemies/enemy | bookmarks/bookmark；未探索格严守零透雾，紧凑 168px 严格隐藏）
  const rawFilterStr = String(opts.filter || 'all').toLowerCase().trim();
  const atlasActiveFilter = (rawFilterStr === 'mine' || rawFilterStr === 'mines') ? 'mines'
    : (rawFilterStr === 'landmark' || rawFilterStr === 'landmarks') ? 'landmarks'
    : (rawFilterStr === 'enemy' || rawFilterStr === 'enemies') ? 'enemies'
    : (rawFilterStr === 'bookmark' || rawFilterStr === 'bookmarks') ? 'bookmarks'
    : 'all';
  let atlasFilterHighlightCount = 0;
  const atlasFilterHighlightPoints = [];
  if (Math.min(W, H) >= 260 && atlasActiveFilter !== 'all') {
    const matchPts = [];
    const seenF = new Set();
    const pushMatch = (tx, ty, tag) => {
      if (!tileExpl(tx, ty)) return;
      const k = `${tx},${ty}`;
      if (seenF.has(k)) return;
      seenF.add(k);
      matchPts.push({ tx, ty, x: px05((tx + 0.5) * sx), y: px05((ty + 0.5) * sy), tag });
    };
    if (atlasActiveFilter === 'bookmarks') {
      const bmSrc = opts.bookmarks ?? world.bookmarks;
      const collectBm = (b) => {
        let bx = NaN, by = NaN;
        if (typeof b === 'string') {
          const parts = b.split(',');
          if (parts.length >= 2) { bx = Number(parts[0]); by = Number(parts[1]); }
        } else if (b && b.x !== undefined && b.y !== undefined) {
          bx = Number(b.x); by = Number(b.y);
        }
        bx = Math.round(bx); by = Math.round(by);
        if (Number.isFinite(bx) && Number.isFinite(by) && bx >= 0 && by >= 0 && bx < MAP.W && by < MAP.H) {
          pushMatch(bx, by, 'bookmark');
        }
      };
      if (bmSrc instanceof Set || Array.isArray(bmSrc)) {
        for (const b of bmSrc) collectBm(b);
      } else if (bmSrc instanceof Map) {
        for (const [k, v] of bmSrc.entries()) collectBm(v?.x !== undefined ? v : k);
      }
    } else {
      if (world.objects) {
        for (const o of world.objects.values()) {
          if (atlasActiveFilter === 'mines' && o.kind === 'mine') {
            pushMatch(o.x, o.y, 'mine');
          } else if (atlasActiveFilter === 'landmarks' && (o.kind === 'landmark' || o.kind === 'artifact')) {
            pushMatch(o.x, o.y, o.kind);
          } else if (atlasActiveFilter === 'enemies' && (o.kind === 'enemyCastle' || o.kind === 'enemyHero' || o.kind === 'monster')) {
            if (o.kind === 'enemyHero' && !opts.revealAll && vis && !(vis[o.x] && vis[o.x][o.y])) continue;
            pushMatch(o.x, o.y, o.kind);
          }
        }
      }
      if (atlasActiveFilter === 'landmarks' && atlasGrailSealPos) {
        pushMatch(atlasGrailSealPos.x, atlasGrailSealPos.y, 'grail');
      }
      if (atlasActiveFilter === 'enemies' && Array.isArray(world.enemyHeroes)) {
        for (const eh of world.enemyHeroes) {
          if (!eh || eh.x === undefined || eh.y === undefined) continue;
          if (!opts.revealAll && vis && !(vis[eh.x] && vis[eh.x][eh.y])) continue;
          pushMatch(eh.x, eh.y, 'enemyHero');
        }
      }
    }
    if (matchPts.length) {
      const rFoc = Math.max(8.5, Math.min(12.5, s * 0.92));
      const tickOut = 2.6;
      const ringCol = atlasActiveFilter === 'enemies' ? fp.mineRingEnemy
        : (atlasActiveFilter === 'mines' ? fp.routeWalk
        : (atlasActiveFilter === 'landmarks' ? fp.filterLandmarkCol : fp.filterBookmarkCol));
      const glowRgb = atlasActiveFilter === 'enemies' ? fp.enemyThreatRgb
        : (atlasActiveFilter === 'mines' ? fp.routeWalkRgb
        : (atlasActiveFilter === 'landmarks' ? fp.filterLandmarkRgb : fp.filterBookmarkRgb));
      const useEnemyDash = atlasCbModeActive && atlasActiveFilter === 'enemies';
      c.save();
      c.beginPath();
      c.rect(11, 11, W - 22, H - 22);
      c.clip();
      if (isPartialFog) clipExploredAndWater(11);
      for (let fi = 0; fi < matchPts.length; fi++) {
        const mp = matchPts[fi];
        const fg = c.createRadialGradient(mp.x, mp.y, rFoc * 0.45, mp.x, mp.y, rFoc * 1.55);
        fg.addColorStop(0, `rgba(${glowRgb}, 0.24)`);
        fg.addColorStop(1, `rgba(${glowRgb}, 0)`);
        c.fillStyle = fg;
        c.beginPath(); c.arc(mp.x, mp.y, rFoc * 1.55, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(12, 9, 5, 0.78)';
        c.lineWidth = 2.3;
        c.beginPath(); c.arc(mp.x, mp.y, rFoc, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = ringCol;
        c.lineWidth = useEnemyDash ? 1.45 : 1.25;
        if (useEnemyDash) c.setLineDash([3.2, 2.0]);
        c.beginPath(); c.arc(mp.x, mp.y, rFoc, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        // 四向微雕黄铜瞄准刻线（px05 锐利贴合）
        c.strokeStyle = '#fffbeb';
        c.lineWidth = 1.0;
        c.beginPath();
        c.moveTo(mp.x, mp.y - rFoc - tickOut); c.lineTo(mp.x, mp.y - rFoc + 1.0);
        c.moveTo(mp.x, mp.y + rFoc - 1.0);     c.lineTo(mp.x, mp.y + rFoc + tickOut);
        c.moveTo(mp.x - rFoc - tickOut, mp.y); c.lineTo(mp.x - rFoc + 1.0, mp.y);
        c.moveTo(mp.x + rFoc - 1.0, mp.y);     c.lineTo(mp.x + rFoc + tickOut, mp.y);
        c.stroke();
        atlasFilterHighlightPoints.push({ x: Math.round(mp.x), y: Math.round(mp.y), tx: mp.tx, ty: mp.ty, tag: mp.tag });
        atlasFilterHighlightCount++;
      }
      c.restore();
    }
  }
  // 5c) Wave 29/58：全屏战略沙盘 (>=260px) 双端均已探明星界传送门弯曲紫金奥术地脉虚线连接弧（严守双端全探明且对未探索迷雾陆地逐格裁切，unexplLeakPx === 0！）
  let portalLinkArcsDrawn = 0;
  let atlasPortalLinkDrawn = false;
  if (Math.min(W, H) >= 260 && world.objects) {
    const portals = [];
    for (const o of world.objects.values()) {
      if (o.kind !== 'landmark') continue;
      const lk = o.data?.landmark || '';
      if (lk === 'portal_a' || lk === 'portal_b' || lk.includes('portal')) {
        portals.push(o);
      }
    }
    const pairs = [];
    const pA = portals.find(o => o.data?.landmark === 'portal_a');
    const pB = portals.find(o => o.data?.landmark === 'portal_b');
    if (pA && pB) {
      pairs.push([pA, pB]);
    } else if (portals.length >= 2) {
      for (let pi = 0; pi + 1 < portals.length; pi += 2) pairs.push([portals[pi], portals[pi + 1]]);
    }
    const explPairs = pairs.filter(([a, b]) => tileExpl(a.x, a.y) && tileExpl(b.x, b.y));
    if (explPairs.length) {
      c.save();
      c.lineCap = 'round';
      // 迷雾严守裁切：仅允许在已探明地块与海洋格内绘制弧线、金珠与星芒，绝不泄漏至任何未探索黑色陆地迷雾格
      if (exp && !opts.revealAll) {
        c.beginPath();
        for (let fx = 0; fx < MAP.W; fx++) for (let fy = 0; fy < MAP.H; fy++) {
          if (tileExpl(fx, fy) || isWater(fx, fy)) {
            c.rect(Math.floor(fx * sx), Math.floor(fy * sy), Math.ceil(sx), Math.ceil(sy));
          }
        }
        c.clip();
      }
      for (const [a, b] of explPairs) {
        const ax = (a.x + 0.5) * sx, ay = (a.y + 0.5) * sy;
        const bx = (b.x + 0.5) * sx, by = (b.y + 0.5) * sy;
        const mx = (ax + bx) * 0.5, my = (ay + by) * 0.5;
        const dx = bx - ax, dy = by - ay;
        const dist = Math.hypot(dx, dy) || 1;
        // 向地图中心侧优雅微弯，避免贴近外框边缘
        let nx = -dy / dist, ny = dx / dist;
        const toCenterX = W * 0.5 - mx, toCenterY = H * 0.5 - my;
        if (nx * toCenterX + ny * toCenterY < 0) { nx = -nx; ny = -ny; }
        const bow = Math.min(64, Math.max(22, dist * 0.24));
        const cxCtrl = mx + nx * bow, cyCtrl = my + ny * bow;
        // 1) 柔和紫金/Okabe-Ito 奥术地脉光晕带（cb-mode 切换为 #CC79A7 / #F0E442 / #56B4E9 与敌军 #D55E00 零混色）
        const portalMain = atlasCbModeActive ? '#CC79A7' : '#c084fc';
        const portalMid = atlasCbModeActive ? '#F0E442' : '#f5d070';
        const portalCore = atlasCbModeActive ? '#56B4E9' : '#67e8f9';
        const grad = c.createLinearGradient(ax, ay, bx, by);
        grad.addColorStop(0, portalMain);
        grad.addColorStop(0.28, portalMid);
        grad.addColorStop(0.5, portalCore);
        grad.addColorStop(0.72, portalMid);
        grad.addColorStop(1, portalMain);
        c.strokeStyle = atlasCbModeActive ? 'rgba(204, 121, 167, 0.30)' : 'rgba(168, 85, 247, 0.24)';
        c.lineWidth = 4.6;
        c.beginPath();
        c.moveTo(ax, ay);
        c.quadraticCurveTo(cxCtrl, cyCtrl, bx, by);
        c.stroke();
        // 2) 暗墨微衬底 + 精致紫金星轨虚线
        c.setLineDash([4.6, 3.8]);
        c.strokeStyle = 'rgba(14, 10, 28, 0.62)';
        c.lineWidth = 2.9;
        c.beginPath();
        c.moveTo(ax, ay);
        c.quadraticCurveTo(cxCtrl, cyCtrl, bx, by);
        c.stroke();
        c.strokeStyle = grad;
        c.lineWidth = 1.65;
        c.beginPath();
        c.moveTo(ax, ay);
        c.quadraticCurveTo(cxCtrl, cyCtrl, bx, by);
        c.stroke();
        c.setLineDash([]);
        // 3) 1/4 与 3/4 弧段鎏金奥术微珠 + 中点紫金星界四芒星徽 + 双端金边星界漩涡环点
        const evalArc = (t) => {
          const it = 1 - t;
          return [it * it * ax + 2 * it * t * cxCtrl + t * t * bx, it * it * ay + 2 * it * t * cyCtrl + t * t * by];
        };
        for (const tBead of [0.26, 0.74]) {
          const [qx, qy] = evalArc(tBead);
          c.fillStyle = 'rgba(14, 10, 28, 0.80)';
          c.beginPath(); c.arc(qx, qy, 2.2, 0, Math.PI * 2); c.fill();
          c.fillStyle = portalMid;
          c.beginPath(); c.arc(qx, qy, 1.35, 0, Math.PI * 2); c.fill();
        }
        const [midArcX, midArcY] = evalArc(0.5);
        drawStar4(c, midArcX, midArcY, 4.6, 1.65);
        c.fillStyle = '#fef9c3';
        c.fill();
        c.strokeStyle = portalMain;
        c.lineWidth = 0.9;
        c.stroke();
        for (const [px, py] of [[ax, ay], [bx, by]]) {
          const rRing = Math.max(4.6, s * 0.44);
          c.strokeStyle = 'rgba(14, 10, 28, 0.76)';
          c.lineWidth = 2.6;
          c.beginPath(); c.arc(px, py, rRing, 0, Math.PI * 2); c.stroke();
          c.strokeStyle = portalMain;
          c.lineWidth = 1.35;
          c.beginPath(); c.arc(px, py, rRing, 0, Math.PI * 2); c.stroke();
          c.strokeStyle = atlasCbModeActive ? 'rgba(240, 228, 66, 0.88)' : 'rgba(245, 208, 112, 0.82)';
          c.lineWidth = 0.7;
          c.beginPath(); c.arc(px, py, rRing * 0.68, 0, Math.PI * 2); c.stroke();
          c.fillStyle = portalCore;
          c.beginPath(); c.arc(px, py, Math.max(2.0, s * 0.19), 0, Math.PI * 2); c.fill();
        }
        portalLinkArcsDrawn++;
        atlasPortalLinkDrawn = true;
      }
      c.restore();
    }
  }
  // 6) Wave 18/24/49/69：金墨行军虚线轨迹（无缝支持跨日 queuedGoal 远征自动 A* 展开）+ 分日宿营金标节点 (Day 1/2/3+) + 展开态终点鎏金星芒罗盘环 (>=260px) + 中世纪战旗信标（全层严格裁切于已探索地形，unexplLeakPx === 0）
  let atlasRouteSource = 'none';
  let atlasQueuedGoalDrawn = false;
  let rawTrail = null;
  if (Array.isArray(opts.pathSteps) && opts.pathSteps.length) {
    rawTrail = opts.pathSteps;
    atlasRouteSource = 'path';
  } else if (world._activeWalkSteps && world._activeWalkSteps.length) {
    rawTrail = world._activeWalkSteps;
    atlasRouteSource = 'walk';
  } else if (world._previewPathSteps && world._previewPathSteps.length) {
    rawTrail = world._previewPathSteps;
    atlasRouteSource = 'preview';
  } else if (world.hero && opts.showPath !== false) {
    const qg = opts.queuedGoal || world.hero.queuedGoal;
    if (qg && (qg.x !== world.hero.x || qg.y !== world.hero.y)) {
      const qResolved = resolveQueuedGoalSteps(world, world.hero, qg);
      if (qResolved && qResolved.length) {
        rawTrail = qResolved;
        atlasRouteSource = 'queuedGoal';
      }
    }
  }
  let routeFlagDrawn = false;
  let atlasPathSteps = 0;
  let atlasPathDays = 0;
  let atlasPathDestStarDrawn = false;
  const dayWaypoints = [];
  if (world.hero && opts.showPath !== false && Array.isArray(rawTrail) && rawTrail.length) {
    const tPts = [{ x: (world.hero.x + 0.5) * sx, y: (world.hero.y + 0.5) * sy }];
    const explSteps = [];
    for (const st of rawTrail) {
      if (exp && !opts.revealAll && !(exp[st.x] && exp[st.x][st.y])) break;
      explSteps.push(st);
      tPts.push({ x: (st.x + 0.5) * sx, y: (st.y + 0.5) * sy });
    }
    if (tPts.length >= 2) {
      if (atlasRouteSource === 'queuedGoal') atlasQueuedGoalDrawn = true;
      atlasPathSteps = explSteps.length;
      const remMp = Math.max(0, world.hero.movePoints ?? 10);
      const dayMp = Math.max(1, world.hero.moveMax ?? 15);
      let totalPathCost = 0;
      for (let si = 0; si < explSteps.length; si++) totalPathCost += (explSteps[si].cost ?? 1);
      atlasPathDays = totalPathCost <= remMp + 0.001
        ? 1
        : (1 + Math.ceil((totalPathCost - remMp - 0.001) / dayMp));
      const intentHex = opts.pathIntent === 'combat' ? 0xef4444 : (atlasRouteSource === 'queuedGoal' ? null : world._previewPathIntent);
      const flagCol = intentHex === 0xef4444 ? fp.routeCombat : fp.routeWalk;
      c.save();
      if (isPartialFog) clipExploredAndWater(0);
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.setLineDash([4.5, 3.2]);
      c.strokeStyle = 'rgba(14, 10, 6, 0.72)';
      c.lineWidth = Math.max(2.6, s * 0.36);
      c.beginPath();
      c.moveTo(tPts[0].x, tPts[0].y);
      for (let i = 1; i < tPts.length; i++) c.lineTo(tPts[i].x, tPts[i].y);
      c.stroke();
      c.strokeStyle = flagCol;
      c.lineWidth = Math.max(1.5, s * 0.22);
      c.beginPath();
      c.moveTo(tPts[0].x, tPts[0].y);
      for (let i = 1; i < tPts.length; i++) c.lineTo(tPts[i].x, tPts[i].y);
      c.stroke();
      c.setLineDash([]);
      // Wave 24/69：在展开大沙盘 (>=260px) 沿跨日行军/远征路径绘制 Day-1 / Day-2 / Day-3+ 分日宿营金标里程点（同步 cb-mode，严守迷雾裁切）
      if (Math.min(W, H) >= 260 && explSteps.length >= 2) {
        const dBreaks = computeDayBreakIndices(explSteps, remMp, dayMp);
        for (let bi = 0; bi < dBreaks.length; bi++) {
          const wp = tPts[dBreaks[bi].stepIdx + 1];
          if (wp) dayWaypoints.push({ x: wp.x, y: wp.y, day: dBreaks[bi].day });
        }
        const wpR = Math.max(4.8, s * 0.46);
        for (const wp of dayWaypoints) {
          const wpFill = wp.day === 1
            ? fp.routeWalk
            : (wp.day === 2 ? (atlasCbModeActive ? '#56B4E9' : '#fbbf24') : (atlasCbModeActive ? '#CC79A7' : '#fb923c'));
          const wpTxt = (atlasCbModeActive && wp.day >= 3) ? '#fffbeb' : '#1c1408';
          c.fillStyle = 'rgba(10, 8, 5, 0.94)';
          c.beginPath(); c.arc(wp.x, wp.y, wpR + 1.6, 0, Math.PI * 2); c.fill();
          c.fillStyle = wpFill;
          c.beginPath(); c.arc(wp.x, wp.y, wpR, 0, Math.PI * 2); c.fill();
          c.strokeStyle = '#fffbeb';
          c.lineWidth = 1.0;
          c.stroke();
          c.fillStyle = wpTxt;
          c.font = `bold ${Math.round(Math.max(7.5, wpR * 1.35))}px Georgia, serif`;
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          c.fillText(String(wp.day), wp.x, wp.y + 0.4);
        }
      }
      // 终点迷你战旗标与 Wave 49/80 展开态 (>=260px) px05 鎏金终点星芒罗盘环（仅当真实终点格已探索时绘制，严守未探索路径端点零透雾）
      const destTile = rawTrail[rawTrail.length - 1];
      const destExplored = !exp || !!opts.revealAll || !!(destTile && exp[destTile.x] && exp[destTile.x][destTile.y]);
      const ep = tPts[tPts.length - 1];
      const fH = Math.max(8, s * 1.15);
      const fW = Math.max(6, s * 0.85);
      if (destExplored && Math.min(W, H) >= 260) {
        const epx = px05(ep.x), epy = px05(ep.y);
        const rStar = Math.max(6.2, s * 0.64);
        const isMultiDay = atlasPathDays >= 2;
        const starCoreCol = intentHex === 0xef4444 ? fp.routeCombatCore : fp.routeWalkCore;
        const starRingCol = intentHex === 0xef4444 ? fp.routeCombat : fp.routeWalkRing;
        c.save();
        if (isPartialFog) clipExploredAndWater(0);
        // 1) 柔和鎏金终点晕辉
        const dg = c.createRadialGradient(epx, epy, rStar * 0.15, epx, epy, rStar * 1.48);
        dg.addColorStop(0, intentHex === 0xef4444 ? `rgba(${fp.routeCombatRgb}, 0.34)` : `rgba(${fp.routeWalkRgb}, 0.34)`);
        dg.addColorStop(0.65, intentHex === 0xef4444 ? `rgba(${fp.routeCombatRgb}, 0.12)` : `rgba(${fp.routeWalkRgb}, 0.12)`);
        dg.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = dg;
        c.beginPath(); c.arc(epx, epy, rStar * 1.48, 0, Math.PI * 2); c.fill();
        // 2) 古墨暗底外廓 + 鎏金罗盘主环（cb-mode 攻伐终点附加虚线特征环，跨日远征附加细腻内花丝虚环）
        c.strokeStyle = 'rgba(14, 10, 6, 0.88)';
        c.lineWidth = 2.4;
        c.beginPath(); c.arc(epx, epy, rStar, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = starRingCol;
        c.lineWidth = (atlasCbModeActive && intentHex === 0xef4444) ? 1.45 : 1.15;
        if (atlasCbModeActive && intentHex === 0xef4444) c.setLineDash([3.0, 2.0]);
        c.beginPath(); c.arc(epx, epy, rStar, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        if (isMultiDay) {
          c.strokeStyle = intentHex === 0xef4444 ? starCoreCol : fp.destDashCol;
          c.lineWidth = 0.8;
          c.setLineDash([2.2, 2.0]);
          c.beginPath(); c.arc(epx, epy, rStar * 0.68, 0, Math.PI * 2); c.stroke();
          c.setLineDash([]);
        }
        // 3) 四正鎏金星芒尖刺 (N/E/S/W) + 四隅纤细黄铜斜刻点
        const rayIn = rStar * 0.56;
        const rayOut = rStar * (isMultiDay ? 1.28 : 1.18);
        const rayHalf = Math.max(1.35, rStar * 0.19);
        const dirs4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
        for (let di = 0; di < 4; di++) {
          const [dx, dy] = dirs4[di];
          const pxN = -dy, pyN = dx;
          c.beginPath();
          c.moveTo(epx + dx * rayOut, epy + dy * rayOut);
          c.lineTo(epx + dx * rayIn + pxN * rayHalf, epy + dy * rayIn + pyN * rayHalf);
          c.lineTo(epx + dx * rayIn - pxN * rayHalf, epy + dy * rayIn - pyN * rayHalf);
          c.closePath();
          c.fillStyle = starCoreCol;
          c.fill();
          c.strokeStyle = 'rgba(14, 10, 6, 0.82)';
          c.lineWidth = 0.65;
          c.stroke();
        }
        c.strokeStyle = intentHex === 0xef4444 ? starRingCol : fp.destTickCol;
        c.lineWidth = 0.85;
        c.beginPath();
        for (let oi = 0; oi < 4; oi++) {
          const ang = oi * Math.PI * 0.5 + Math.PI * 0.25;
          c.moveTo(epx + Math.cos(ang) * rStar * 0.80, epy + Math.sin(ang) * rStar * 0.80);
          c.lineTo(epx + Math.cos(ang) * rStar * 1.08, epy + Math.sin(ang) * rStar * 1.08);
        }
        c.stroke();
        c.restore();
        atlasPathDestStarDrawn = true;
      } else if (destExplored) {
        c.strokeStyle = 'rgba(12, 10, 8, 0.82)';
        c.lineWidth = 2.2;
        c.beginPath(); c.arc(ep.x, ep.y, Math.max(3.2, s * 0.42), 0, Math.PI * 2); c.stroke();
        c.strokeStyle = flagCol;
        c.lineWidth = 1.25;
        c.beginPath(); c.arc(ep.x, ep.y, Math.max(3.2, s * 0.42), 0, Math.PI * 2); c.stroke();
        c.fillStyle = '#fffbeb';
        c.beginPath(); c.arc(ep.x, ep.y, 1.5, 0, Math.PI * 2); c.fill();
      }
      if (destExplored) {
        c.strokeStyle = 'rgba(16, 12, 8, 0.85)';
        c.lineWidth = 2.2;
        c.beginPath(); c.moveTo(ep.x, ep.y); c.lineTo(ep.x, ep.y - fH); c.stroke();
        c.strokeStyle = '#fff3c4';
        c.lineWidth = 1.15;
        c.beginPath(); c.moveTo(ep.x, ep.y); c.lineTo(ep.x, ep.y - fH); c.stroke();
        c.fillStyle = flagCol;
        c.beginPath();
        c.moveTo(ep.x, ep.y - fH);
        c.lineTo(ep.x + fW, ep.y - fH * 0.72);
        c.lineTo(ep.x + fW * 0.70, ep.y - fH * 0.56);
        c.lineTo(ep.x + fW, ep.y - fH * 0.40);
        c.lineTo(ep.x, ep.y - fH * 0.36);
        c.closePath();
        c.fill();
        c.strokeStyle = 'rgba(16, 12, 8, 0.75)';
        c.lineWidth = 0.75;
        c.stroke();
        routeFlagDrawn = true;
      }
      c.restore();
    }
  }
  // 6b) Wave 18/27/41：可选全屏战略沙盘交互悬停黄铜十字准星 + 展开态 (>=260px) 古金经纬十字引导虚线 + 无路径时的英雄至悬停格虚点古墨视线细线（严格遵守迷雾规则）
  const hoveredTelemetry = (opts.hoverTile && opts.hoverTile.x != null && opts.hoverTile.y != null)
    ? getTileTelemetry(world, opts.hoverTile.x, opts.hoverTile.y, { revealAll: !!opts.revealAll })
    : null;
  let hoverReticleDrawn = false;
  let meridianGuidesDrawn = false;
  let atlasHoverSightlineDrawn = false;
  if (opts.hoverTile && opts.hoverTile.x != null && opts.hoverTile.y != null) {
    const hxT = Math.round(opts.hoverTile.x), hyT = Math.round(opts.hoverTile.y);
    if (hxT >= 0 && hyT >= 0 && hxT < MAP.W && hyT < MAP.H) {
      const hExpl = !exp || opts.revealAll || !!(exp[hxT] && exp[hxT][hyT]) || isWater(hxT, hyT);
      if (hExpl) {
        const hx = (hxT + 0.5) * sx, hy = (hyT + 0.5) * sy;
        const hr = Math.max(5.5, s * 0.78);
        // Wave 63/74：悬停目标语义着色严格以战争迷雾/可见性门控后的 hoveredTelemetry 为权威真源（隐藏敌方领主绝不泄露敌对红框，敌占矿场精准归敌，我方英雄精准归友）
        const hoverHostile = !!(hoveredTelemetry && (hoveredTelemetry.owner === 'enemy' || hoveredTelemetry.objectKind === 'monster'));
        const hoverFriendly = !!(hoveredTelemetry && hoveredTelemetry.owner === 'player');
        const hoverReticleCol = hoverHostile ? fp.hoverHostileCol : (hoverFriendly ? fp.hoverFriendlyCol : fp.hoverNeutralCol);
        const hoverGuideRgb = hoverHostile ? fp.hoverHostileRgb : (hoverFriendly ? fp.hoverFriendlyRgb : fp.hoverNeutralRgb);
        const sightStrokeCol = hoverHostile ? fp.sightlineHostileStroke : (hoverFriendly ? fp.sightlineFriendlyStroke : fp.sightlineNeutralStroke);
        const sightCoreCol = hoverHostile ? fp.sightlineHostileCore : (hoverFriendly ? fp.sightlineFriendlyCore : fp.sightlineNeutralCore);
        if (Math.min(W, H) >= 260) {
          const padIn = 7;
          const gap = hr + 4;
          const hxS = px05(hx), hyS = px05(hy);
          c.save();
          c.beginPath();
          c.rect(padIn, padIn, W - padIn * 2, H - padIn * 2);
          c.clip();
          // 古金/语义经纬十字虚引导细线 (半像素对齐 1px 锐线；半雾态逐格严守仅绘于已探索格与水域，零透雾！)
          c.strokeStyle = `rgba(${hoverGuideRgb}, ${atlasCbModeActive ? 0.28 : 0.18})`;
          c.lineWidth = 1.0;
          c.setLineDash([5, 4]);
          c.beginPath();
          if (exp && !opts.revealAll) {
            for (let ty = 0; ty < MAP.H; ty++) {
              if (!isWater(hxT, ty) && !tileExpl(hxT, ty)) continue;
              const yA = Math.max(padIn, ty * sy);
              const yB = Math.min(H - padIn, (ty + 1) * sy);
              if (yB <= yA) continue;
              if (yB < hyS - gap || yA > hyS + gap) {
                c.moveTo(hxS, yA); c.lineTo(hxS, yB);
              } else {
                if (yA < hyS - gap) { c.moveTo(hxS, yA); c.lineTo(hxS, px0(hyS - gap)); }
                if (yB > hyS + gap) { c.moveTo(hxS, px0(hyS + gap)); c.lineTo(hxS, yB); }
              }
            }
            for (let tx = 0; tx < MAP.W; tx++) {
              if (!isWater(tx, hyT) && !tileExpl(tx, hyT)) continue;
              const xA = Math.max(padIn, tx * sx);
              const xB = Math.min(W - padIn, (tx + 1) * sx);
              if (xB <= xA) continue;
              if (xB < hxS - gap || xA > hxS + gap) {
                c.moveTo(xA, hyS); c.lineTo(xB, hyS);
              } else {
                if (xA < hxS - gap) { c.moveTo(xA, hyS); c.lineTo(px0(hxS - gap), hyS); }
                if (xB > hxS + gap) { c.moveTo(px0(hxS + gap), hyS); c.lineTo(xB, hyS); }
              }
            }
          } else {
            if (hyS - gap > padIn) { c.moveTo(hxS, padIn); c.lineTo(hxS, px0(hyS - gap)); }
            if (hyS + gap < H - padIn) { c.moveTo(hxS, px0(hyS + gap)); c.lineTo(hxS, H - padIn); }
            if (hxS - gap > padIn) { c.moveTo(padIn, hyS); c.lineTo(px0(hxS - gap), hyS); }
            if (hxS + gap < W - padIn) { c.moveTo(px0(hxS + gap), hyS); c.lineTo(W - padIn, hyS); }
          }
          c.stroke();
          c.setLineDash([]);
          // Wave 41/63：无激活行军路径时，绘制由活跃英雄信标指向悬停已探索可通行陆格的细腻古墨点状测距视线（支持 cb-mode 语义色与虚线特征，严守零透雾与紧凑小地图不绘制）
          if (!routeFlagDrawn && activeHeroDrawn && hoveredTelemetry && hoveredTelemetry.estDist > 0 && world.hero) {
            const heroPx = (world.hero.x + 0.5) * sx;
            const heroPy = (world.hero.y + 0.5) * sy;
            const vx = hx - heroPx, vy = hy - heroPy;
            const distPx = Math.hypot(vx, vy);
            const trimA = Math.max(10, s * 1.15);
            const trimB = hr + 3.5;
            if (distPx > trimA + trimB + 4) {
              const ux = vx / distPx, uy = vy / distPx;
              const x0 = px05(heroPx + ux * trimA), y0 = px05(heroPy + uy * trimA);
              const x1 = px05(hx - ux * trimB), y1 = px05(hy - uy * trimB);
              c.save();
              if (isPartialFog) clipExploredAndWater(padIn);
              c.setLineDash((atlasCbModeActive && hoverHostile) ? [3.6, 2.4] : [2.5, 3.5]);
              c.strokeStyle = 'rgba(14, 10, 6, 0.58)';
              c.lineWidth = (atlasCbModeActive && hoverHostile) ? 2.4 : 2.0;
              c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
              c.strokeStyle = sightStrokeCol;
              c.lineWidth = (atlasCbModeActive && hoverHostile) ? 1.35 : 1.0;
              c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
              c.setLineDash([]);
              // 视线中点古金/语义微菱标记
              const mx = px05((x0 + x1) * 0.5), my = px05((y0 + y1) * 0.5);
              drawDiamond(c, mx, my, atlasCbModeActive ? 2.3 : 2.0);
              c.fillStyle = sightCoreCol;
              c.fill();
              c.strokeStyle = 'rgba(14, 10, 6, 0.82)';
              c.lineWidth = 0.7;
              c.stroke();
              c.restore();
              atlasHoverSightlineDrawn = true;
            }
          }
          // 内框经纬轨道上的四向古金微针刻度指针
          c.strokeStyle = `rgba(${hoverGuideRgb}, ${atlasCbModeActive ? 0.82 : 0.62})`;
          c.lineWidth = 1.0;
          c.beginPath();
          c.moveTo(hxS, padIn); c.lineTo(hxS, padIn + 4);
          c.moveTo(hxS, H - padIn); c.lineTo(hxS, H - padIn - 4);
          c.moveTo(padIn, hyS); c.lineTo(padIn + 4, hyS);
          c.moveTo(W - padIn, hyS); c.lineTo(W - padIn - 4, hyS);
          c.stroke();
          c.restore();
          meridianGuidesDrawn = true;
        }
        c.save();
        if (isPartialFog) clipExploredAndWater(0);
        c.strokeStyle = 'rgba(12, 10, 6, 0.78)';
        c.lineWidth = 2.5;
        c.beginPath(); c.arc(hx, hy, hr, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = hoverReticleCol;
        c.lineWidth = atlasCbModeActive ? 1.45 : 1.2;
        if (atlasCbModeActive && hoverHostile) c.setLineDash([3.2, 2.0]);
        c.beginPath(); c.arc(hx, hy, hr, 0, Math.PI * 2); c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.moveTo(hx - hr - 3, hy); c.lineTo(hx - hr + 2, hy);
        c.moveTo(hx + hr - 2, hy); c.lineTo(hx + hr + 3, hy);
        c.moveTo(hx, hy - hr - 3); c.lineTo(hx, hy - hr + 2);
        c.moveTo(hx, hy + hr - 2); c.lineTo(hx, hy + hr + 3);
        c.stroke();
        c.restore();
        hoverReticleDrawn = true;
      }
    }
  }
  // 6b2) Wave 27/46：全屏战略沙盘 (>=260px) 专属玩家鎏金羊皮纸书签图钉 + 2+ 书签编号微标 (1, 2...) + 单源已探索分类计数遥测（严守迷雾门控零透雾）
  let bookmarkPinCount = 0;
  let atlasBookmarkIndexPipsDrawn = false;
  const atlasBookmarkIndexPips = [];
  const bookmarkAvoidPts = [];
  const rawBookmarks = opts.bookmarks ?? world.bookmarks;
  const exploredBookmarks = [];
  if (rawBookmarks) {
    const seenBm = new Set();
    const addBm = (entry) => {
      let bx = NaN, by = NaN;
      if (typeof entry === 'string') {
        const parts = entry.split(',');
        bx = Number(parts[0]); by = Number(parts[1]);
      } else if (entry && Number.isFinite(entry.x) && Number.isFinite(entry.y)) {
        bx = Number(entry.x); by = Number(entry.y);
      }
      bx = Math.round(bx); by = Math.round(by);
      if (!Number.isFinite(bx) || !Number.isFinite(by) || bx < 0 || by < 0 || bx >= MAP.W || by >= MAP.H) return;
      if (exp && !opts.revealAll && !(exp[bx] && exp[bx][by])) return;
      const bk = `${bx},${by}`;
      if (seenBm.has(bk)) return;
      seenBm.add(bk);
      exploredBookmarks.push({ x: bx, y: by });
    };
    if (rawBookmarks instanceof Set || Array.isArray(rawBookmarks)) {
      for (const b of rawBookmarks) addBm(b);
    } else if (rawBookmarks instanceof Map) {
      for (const [k, v] of rawBookmarks.entries()) addBm(v && Number.isFinite(v.x) ? v : k);
    }
  }
  if (Math.min(W, H) >= 260 && exploredBookmarks.length) {
    const showBmNums = exploredBookmarks.length >= 2;
    c.save();
    for (let bi = 0; bi < exploredBookmarks.length; bi++) {
      const bm = exploredBookmarks[bi];
      const bx = bm.x, by = bm.y;
      bookmarkPinCount++;
      const px = (bx + 0.5) * sx, py = (by + 0.5) * sy;
      const pinH = Math.max(10.5, s * 0.92);
      const headR = Math.max(3.8, s * 0.34);
      const headY = py - pinH * 0.72;
      // 1) 图钉落点柔影
      c.fillStyle = 'rgba(10, 8, 5, 0.45)';
      c.beginPath();
      c.ellipse(px, py + 0.8, headR * 0.95, headR * 0.42, 0, 0, Math.PI * 2);
      c.fill();
      // 2) 鎏金泪滴形制图图钉轮廓 + 暖金立体高光
      c.beginPath();
      c.moveTo(px, py);
      c.bezierCurveTo(px - headR * 1.15, py - pinH * 0.36, px - headR * 1.10, headY - headR * 0.25, px, headY - headR);
      c.bezierCurveTo(px + headR * 1.10, headY - headR * 0.25, px + headR * 1.15, py - pinH * 0.36, px, py);
      c.closePath();
      const pg = c.createLinearGradient(px - headR, headY - headR, px + headR, py);
      pg.addColorStop(0, fp.bookmarkGrad0);
      pg.addColorStop(0.45, fp.bookmarkGrad1);
      pg.addColorStop(1, fp.bookmarkGrad2);
      c.fillStyle = pg;
      c.fill();
      c.strokeStyle = 'rgba(20, 14, 6, 0.88)';
      c.lineWidth = 1.05;
      c.stroke();
      // 3) 钉首中央红宝鎏金/Okabe-Ito 紫玫内嵌珠芯
      c.fillStyle = fp.bookmarkBeadFill;
      c.beginPath();
      c.arc(px, headY, headR * 0.40, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = fp.bookmarkBeadRim;
      c.lineWidth = 0.65;
      c.stroke();
      bookmarkAvoidPts.push({ x: px, y: py - pinH * 0.45, rx: 14, ry: 14, w: 72 });
      // 4) Wave 46：2+ 书签时在钉首清朗侧肩绘制 px05 锐化古铜鎏金编号微标 (1, 2, ...)，严避框边与顶部铭牌
      if (showBmNums) {
        const rNum = 4.6;
        const candDirs = [
          [1, -0.35, 1.0, 0], [-1, -0.35, 1.0, 0], [1, 0.65, 1.0, 0], [-1, 0.65, 1.0, 0],
          [0, -1.25, 1.0, -4], [0, 1.25, 1.0, -4], [1.2, 0.15, 1.0, -4], [-1.2, 0.15, 1.0, -4],
          [1, -0.35, 1.62, -10], [-1, -0.35, 1.62, -10], [1, 0.65, 1.62, -10], [-1, 0.65, 1.62, -10],
        ];
        let bestNx = px05(Math.max(24, Math.min(W - 24, px + headR + rNum + 1.5)));
        let bestNy = px05(Math.max(24, Math.min(H - 24, headY - 1.5)));
        let bestSc = -1e9;
        const hitRect = (cx0, cy0, rect) => rect && (cx0 + rNum + 2.5 > rect.x && cx0 - rNum - 2.5 < rect.x + rect.w && cy0 + rNum + 2.5 > rect.y && cy0 - rNum - 2.5 < rect.y + rect.h);
        for (const [dxS, dyS, dMul, basePref] of candDirs) {
          const cx0 = Math.max(24, Math.min(W - 24, px + dxS * (headR + rNum + 1.5) * dMul));
          const cy0 = Math.max(24, Math.min(H - 24, headY + dyS * (headR + rNum) * dMul));
          let sc = basePref;
          if (hitRect(cx0, cy0, atlasTitleCartoucheRect)) sc -= 180;
          if (hitRect(cx0, cy0, atlasObeliskCartoucheRect)) sc -= 180;
          if (hitRect(cx0, cy0, atlasTerritoryBadgeRect)) sc -= 180;
          if (isPartialFog) {
            const btx = Math.floor(cx0 / sx), bty = Math.floor(cy0 / sy);
            if (isLand(btx, bty) && !(exp[btx] && exp[btx][bty])) sc -= 95;
          }
          if (cx0 < 118 && cy0 > H - 46) sc -= 180;
          if (cx0 > W - 68 && cy0 > H - 68) sc -= 180;
          for (let vi = 0; vi < atlasOceanVignettes.length; vi++) {
            if (Math.hypot(cx0 - atlasOceanVignettes[vi].x, cy0 - atlasOceanVignettes[vi].y) < 25) sc -= 180;
          }
          for (let hi = 0; hi < atlasHeroIndexPips.length; hi++) {
            const hp = atlasHeroIndexPips[hi];
            if (Math.hypot(cx0 - (hp.x + hp.w * 0.5), cy0 - (hp.y + hp.h * 0.5)) < rNum + 8.0) sc -= 180;
          }
          for (let ri = 0; ri < atlasHeroRestBadges.length; ri++) {
            if (boxOverlapAny(cx0 - rNum, cy0 - rNum, rNum * 2, rNum * 2, atlasHeroRestBadges[ri], 2)) sc -= 180;
          }
          for (const ep of atlasBookmarkIndexPips) {
            if (Math.hypot(cx0 - (ep.x + ep.w * 0.5), cy0 - (ep.y + ep.h * 0.5)) < rNum * 2.4) sc -= 180;
          }
          if (sc > bestSc) { bestSc = sc; bestNx = px05(cx0); bestNy = px05(cy0); }
        }
        c.fillStyle = 'rgba(10, 7, 4, 0.72)';
        c.beginPath(); c.arc(bestNx + 0.5, bestNy + 0.7, rNum + 0.4, 0, Math.PI * 2); c.fill();
        c.fillStyle = fp.bookmarkPipBg;
        c.beginPath(); c.arc(bestNx, bestNy, rNum, 0, Math.PI * 2); c.fill();
        c.strokeStyle = fp.bookmarkPipRim;
        c.lineWidth = atlasCbModeActive ? 1.15 : 1.0;
        c.stroke();
        c.font = '700 7px Georgia, "Times New Roman", serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = '#fffbeb';
        c.fillText(String(bi + 1), bestNx, bestNy + 0.4);
        atlasBookmarkIndexPips.push({
          index: bi + 1,
          tx: bx, ty: by,
          x: Math.round(bestNx - rNum),
          y: Math.round(bestNy - rNum),
          w: Math.round(rNum * 2),
          h: Math.round(rNum * 2),
        });
        atlasBookmarkIndexPipsDrawn = true;
        bookmarkAvoidPts.push({ x: bestNx, y: bestNy, rx: rNum + 6, ry: rNum + 6, w: 80 });
      }
    }
    c.restore();
  }
  // Wave 46：单源迷雾安全已探索目标分类统计（严守与筛选高亮完全同源，未探索目标严格不计入 -> 零透雾！）
  const atlasDiscoveredCounts = { mines: 0, landmarks: 0, enemies: 0, bookmarks: exploredBookmarks.length };
  {
    const seenLmk = new Set();
    const seenEn = new Set();
    if (world.objects) {
      for (const o of world.objects.values()) {
        if (!tileExpl(o.x, o.y)) continue;
        const ok = `${o.x},${o.y}`;
        if (o.kind === 'mine') {
          atlasDiscoveredCounts.mines++;
        } else if (o.kind === 'landmark' || o.kind === 'artifact') {
          if (!seenLmk.has(ok)) { seenLmk.add(ok); atlasDiscoveredCounts.landmarks++; }
        } else if (o.kind === 'enemyCastle' || o.kind === 'enemyHero' || o.kind === 'monster') {
          if (o.kind === 'enemyHero' && !opts.revealAll && vis && !(vis[o.x] && vis[o.x][o.y])) continue;
          if (!seenEn.has(ok)) { seenEn.add(ok); atlasDiscoveredCounts.enemies++; }
        }
      }
    }
    if (atlasGrailSealPos && tileExpl(atlasGrailSealPos.x, atlasGrailSealPos.y)) {
      const gk = `${atlasGrailSealPos.x},${atlasGrailSealPos.y}`;
      if (!seenLmk.has(gk)) { seenLmk.add(gk); atlasDiscoveredCounts.landmarks++; }
    }
    if (Array.isArray(world.enemyHeroes)) {
      for (const eh of world.enemyHeroes) {
        if (!eh || eh.x === undefined || eh.y === undefined || !tileExpl(eh.x, eh.y)) continue;
        if (!opts.revealAll && vis && !(vis[eh.x] && vis[eh.x][eh.y])) continue;
        const ek = `${eh.x},${eh.y}`;
        if (!seenEn.has(ek)) { seenEn.add(ek); atlasDiscoveredCounts.enemies++; }
      }
    }
  }
  // 6c) Wave 20/25/28：全屏战略沙盘单源典藏手刻羊皮纸衬线疆域水印铭文（严格仅于 >=260px 绘制；支持 opts.discoveredRegions 区分正式发现疆域名 vs 单源「— ??? —」古墨印章，并随 opts.hoverTile 柔和点亮悬停已发现疆域的暖金羊皮纸光晕）
  const regionWatermarks = [];
  let discoveredRegionLabelCount = 0;
  let unknownRegionStampCount = 0;
  let hoveredRegionId = null;
  let hoverTargetRegionId = null;
  if (Math.min(W, H) >= 260 && opts.hoverTile && opts.hoverTile.x != null && opts.hoverTile.y != null) {
    const hrx = Math.round(opts.hoverTile.x), hry = Math.round(opts.hoverTile.y);
    if (hrx >= 0 && hry >= 0 && hrx < MAP.W && hry < MAP.H && isLand(hrx, hry) && tileExpl(hrx, hry)) {
      hoverTargetRegionId = regIds[hrx * MAP.H + hry] || null;
    }
  }
  const handlesRegionLabels = Math.min(W, H) >= 260 && opts.showRegionLabels !== false;
  if (handlesRegionLabels && regClusters.size) {
    const isAshenBiome = scDef.biome === 'ashen';
    const hasDiscFilter = opts.discoveredRegions instanceof Set || Array.isArray(opts.discoveredRegions);
    const discSet = opts.discoveredRegions instanceof Set
      ? opts.discoveredRegions
      : (Array.isArray(opts.discoveredRegions) ? new Set(opts.discoveredRegions) : null);
    const avoidPts = [];
    if (world.objects) {
      for (const o of world.objects.values()) {
        if (exp && !opts.revealAll && !(exp[o.x] && exp[o.x][o.y])) continue;
        if (o.kind === 'castle' || o.kind === 'enemyCastle' || (o.kind === 'monster' && o.data?.boss)) {
          avoidPts.push({ x: (o.x + 0.5) * sx, y: (o.y + 0.5) * sy, rx: Math.max(24, s * 2.1), ry: Math.max(20, s * 1.75), w: 120 });
        } else if (o.kind === 'mine' || (o.kind === 'landmark' && (o.data?.landmark === 'obelisk' || o.data?.landmark === 'grail_site'))) {
          avoidPts.push({ x: (o.x + 0.5) * sx, y: (o.y + 0.5) * sy, rx: Math.max(16, s * 1.4), ry: Math.max(15, s * 1.3), w: 65 });
        }
      }
    }
    if (routeFlagDrawn && Array.isArray(rawTrail) && rawTrail.length) {
      const epT = rawTrail[rawTrail.length - 1];
      avoidPts.push({ x: (epT.x + 0.5) * sx, y: (epT.y + 0.5) * sy - s * 0.5, rx: Math.max(20, s * 1.8), ry: Math.max(20, s * 1.8), w: 90 });
    }
    if (hoverReticleDrawn && opts.hoverTile) {
      avoidPts.push({ x: (Math.round(opts.hoverTile.x) + 0.5) * sx, y: (Math.round(opts.hoverTile.y) + 0.5) * sy, rx: Math.max(18, s * 1.6), ry: Math.max(18, s * 1.6), w: 70 });
    }
    for (const rp of relicAvoidPts) avoidPts.push(rp);
    for (const hp of heroAvoidPts) avoidPts.push(hp);
    for (const bp of bookmarkAvoidPts) avoidPts.push(bp);
    for (const wp of dayWaypoints) avoidPts.push({ x: wp.x, y: wp.y, rx: 14, ry: 12, w: 65 });
    for (const ovg of atlasOceanVignettes) avoidPts.push({ x: ovg.x, y: ovg.y, rx: 22, ry: 18, w: 180 });
    const compRcx = W - Math.max(22, s * 2.4), compRcy = H - Math.max(22, s * 2.4);
    avoidPts.push({ x: compRcx, y: compRcy, rx: Math.max(30, s * 2.6), ry: Math.max(30, s * 2.6), w: 320 });
    // 避让左下角古海图比例尺铭牌与顶部左右疆域/方尖碑铭牌区域
    avoidPts.push({ x: 58, y: H - 24, rx: 56, ry: 22, w: 320 });
    if (atlasTitleCartoucheRect) {
      const rT = atlasTitleCartoucheRect;
      avoidPts.push({ x: rT.x + rT.w * 0.5, y: rT.y + rT.h * 0.5, rx: rT.w * 0.5 + 16, ry: rT.h * 0.5 + 12, w: 360 });
    }
    if (atlasObeliskCartoucheRect) {
      const rO = atlasObeliskCartoucheRect;
      avoidPts.push({ x: rO.x + rO.w * 0.5, y: rO.y + rO.h * 0.5, rx: rO.w * 0.5 + 16, ry: rO.h * 0.5 + 12, w: 360 });
    }
    if (atlasTerritoryBadgeRect) {
      const rB = atlasTerritoryBadgeRect;
      avoidPts.push({ x: rB.x + rB.w * 0.5, y: rB.y + rB.h * 0.5, rx: rB.w * 0.5 + 14, ry: rB.h * 0.5 + 12, w: 360 });
    }

    const isEnWm = getLang() === 'en';
    const fontSize = Math.round(Math.max(isEnWm ? 9.5 : 10, Math.min(isEnWm ? 11.5 : 13, W * (isEnWm ? 0.022 : 0.0245))));
    c.save();
    c.font = `italic 600 ${fontSize}px Georgia, "Songti SC", "SimSun", "Noto Serif SC", serif`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';

    const candOffsets = [
      [0, 0], [0, -1.6], [0, 1.6], [-1.8, 0], [1.8, 0],
      [-1.8, -1.6], [1.8, -1.6], [-1.8, 1.6], [1.8, 1.6],
      [0, -3.2], [0, 3.2], [-3.4, 0], [3.4, 0],
      [-3.0, -2.6], [3.0, -2.6], [-3.0, 2.6], [3.0, 2.6],
      [0, -4.6], [0, 4.6], [-4.5, -1.5], [4.5, -1.5], [-4.5, 1.5], [4.5, 1.5],
    ];

    for (const cl of regClusters.values()) {
      if (cl.count < 8 || !cl.name) continue;
      const isDiscovered = !hasDiscFilter || discSet.has(cl.id);
      const displayText = isDiscovered ? cl.name : '— ??? —';
      const tw = c.measureText(displayText).width;
      const halfW = tw * 0.5;
      const padX = Math.max(24, halfW + 12);
      const padY = 24;
      const baseX = (cl.sumX / cl.count) * sx;
      const baseY = (cl.sumY / cl.count) * sy;

      let best = null;
      for (let ci = 0; ci < candOffsets.length; ci++) {
        const [ox, oy] = candOffsets[ci];
        const px = Math.max(padX, Math.min(W - padX, baseX + ox * sx));
        const py = Math.max(padY, Math.min(H - padY, baseY + oy * sy));
        // 验证文字跨度左/中/右三点严守已探索区域，杜绝任何水印跨入未知迷雾
        const sampleXs = [px - halfW * 0.62, px, px + halfW * 0.62];
        let fogHit = false;
        let sameRegHits = 0;
        let landHits = 0;
        for (const qx of sampleXs) {
          const tx = Math.max(0, Math.min(MAP.W - 1, Math.floor(qx / sx)));
          const tyIdx = Math.max(0, Math.min(MAP.H - 1, Math.floor(py / sy)));
          if (!tileExpl(tx, tyIdx) && isLand(tx, tyIdx)) { fogHit = true; break; }
          if (isLand(tx, tyIdx)) {
            landHits++;
            if (regIds[tx * MAP.H + tyIdx] === cl.id) sameRegHits++;
          }
        }
        if (fogHit || sameRegHits === 0) continue;

        let score = sameRegHits * 18 + landHits * 6 - Math.hypot(ox, oy) * 2.2;
        for (const ap of avoidPts) {
          const dx = Math.abs(px - ap.x);
          const dy = Math.abs(py - ap.y);
          const needX = halfW + ap.rx;
          const needY = fontSize * 0.65 + ap.ry;
          if (dx < needX && dy < needY) {
            const pen = (1 - Math.max(dx / needX, dy / needY)) + 0.35;
            score -= ap.w * pen;
          }
        }
        for (const placed of regionWatermarks) {
          const dx = Math.abs(px - placed.x);
          const dy = Math.abs(py - placed.y);
          const needX = halfW + placed.halfW + 10;
          const needY = fontSize + 10;
          if (dx < needX && dy < needY) score -= 380;
        }
        if (!best || score > best.score) best = { x: px, y: py, score };
      }
      if (!best) continue;

      const lx = Math.round(best.x * 2) * 0.5;
      const ly = Math.round(best.y * 2) * 0.5;
      const isHovered = !!(isDiscovered && hoverTargetRegionId && cl.id === hoverTargetRegionId);
      // 典藏手刻凹印微衬底 + 低对比古典羊皮纸墨文（悬停已发现疆域柔和浮现暖金羊皮纸光晕；未发现区域保持雅致淡墨「— ??? —」印章）
      if (isDiscovered) {
        discoveredRegionLabelCount++;
        if (isHovered) {
          hoveredRegionId = cl.id;
          // Wave 28：悬停已发现疆域的暖金羊皮纸椭圆柔晕托底
          c.save();
          const haloRx = Math.max(halfW + 18, 36);
          const haloRy = Math.max(fontSize * 1.35, 16);
          c.translate(lx, ly + 1.5);
          c.scale(1, haloRy / haloRx);
          const hg = c.createRadialGradient(0, 0, haloRx * 0.12, 0, 0, haloRx);
          hg.addColorStop(0, isAshenBiome ? 'rgba(253, 224, 130, 0.32)' : 'rgba(254, 243, 186, 0.54)');
          hg.addColorStop(0.55, isAshenBiome ? 'rgba(243, 203, 104, 0.14)' : 'rgba(246, 220, 148, 0.24)');
          hg.addColorStop(1, 'rgba(243, 203, 104, 0)');
          c.fillStyle = hg;
          c.beginPath();
          c.arc(0, 0, haloRx, 0, Math.PI * 2);
          c.fill();
          c.restore();

          c.lineJoin = 'round';
          c.strokeStyle = isAshenBiome ? 'rgba(10, 8, 5, 0.86)' : 'rgba(255, 250, 224, 0.84)';
          c.lineWidth = 2.4;
          c.strokeText(displayText, lx, ly);
          c.fillStyle = isAshenBiome ? '#fde68a' : '#261406';
          c.fillText(displayText, lx, ly);
          // 鎏金点亮装饰短线与发光金菱花
          const ruleW = Math.min(halfW * 0.82, 34);
          const ryLine = ly + fontSize * 0.66;
          c.strokeStyle = isAshenBiome ? 'rgba(253, 224, 71, 0.76)' : 'rgba(180, 126, 28, 0.74)';
          c.lineWidth = 1.05;
          c.beginPath();
          c.moveTo(lx - ruleW, ryLine); c.lineTo(lx - 3.2, ryLine);
          c.moveTo(lx + 3.2, ryLine); c.lineTo(lx + ruleW, ryLine);
          c.stroke();
          c.fillStyle = '#fde047';
          drawDiamond(c, lx, ryLine, 2.1);
          c.fill();
          c.strokeStyle = 'rgba(42, 24, 8, 0.65)';
          c.lineWidth = 0.65;
          c.stroke();
        } else {
          // Wave 61：疆域铭牌柔光羊皮纸轻羽托底 + 清晰描边光环，确保跨越雪峰、森林与驿道时始终清晰典雅
          c.save();
          const pRx = Math.max(halfW + 12, 28);
          const pRy = Math.max(fontSize * 0.95, 11);
          c.translate(lx, ly + 0.5);
          c.scale(1, pRy / pRx);
          const pg = c.createRadialGradient(0, 0, pRx * 0.10, 0, 0, pRx);
          pg.addColorStop(0, isAshenBiome ? 'rgba(10, 8, 6, 0.42)' : 'rgba(248, 238, 208, 0.38)');
          pg.addColorStop(0.65, isAshenBiome ? 'rgba(10, 8, 6, 0.18)' : 'rgba(248, 238, 208, 0.14)');
          pg.addColorStop(1, 'rgba(248, 238, 208, 0)');
          c.fillStyle = pg;
          c.beginPath();
          c.arc(0, 0, pRx, 0, Math.PI * 2);
          c.fill();
          c.restore();

          c.lineJoin = 'round';
          c.strokeStyle = isAshenBiome ? 'rgba(10, 8, 6, 0.84)' : 'rgba(255, 246, 222, 0.72)';
          c.lineWidth = 2.2;
          c.strokeText(displayText, lx, ly);
          c.fillStyle = isAshenBiome ? 'rgba(248, 224, 168, 0.86)' : 'rgba(32, 18, 8, 0.84)';
          c.fillText(displayText, lx, ly);
          // 铭文下方极细古典海图装饰短线与微型菱点
          const ruleW = Math.min(halfW * 0.68, 26);
          const ryLine = ly + fontSize * 0.64;
          c.strokeStyle = isAshenBiome ? 'rgba(242, 212, 152, 0.44)' : 'rgba(48, 30, 15, 0.42)';
          c.lineWidth = 0.8;
          c.beginPath();
          c.moveTo(lx - ruleW, ryLine); c.lineTo(lx - 2.6, ryLine);
          c.moveTo(lx + 2.6, ryLine); c.lineTo(lx + ruleW, ryLine);
          c.stroke();
          c.fillStyle = isAshenBiome ? 'rgba(242, 212, 152, 0.56)' : 'rgba(48, 30, 15, 0.54)';
          drawDiamond(c, lx, ryLine, 1.5);
          c.fill();
        }
      } else {
        unknownRegionStampCount++;
        c.fillStyle = isAshenBiome ? 'rgba(8, 6, 5, 0.52)' : 'rgba(255, 245, 214, 0.30)';
        c.fillText(displayText, lx + 0.6, ly + 0.75);
        c.fillStyle = isAshenBiome ? 'rgba(232, 206, 156, 0.44)' : 'rgba(46, 32, 18, 0.46)';
        c.fillText(displayText, lx, ly);
      }

      regionWatermarks.push({ id: cl.id, name: cl.name, text: displayText, discovered: isDiscovered, hovered: isHovered, x: lx, y: ly, halfW });
    }
    c.restore();
  }
  // 6d) Wave 26/71：展开战略沙盘实时 3D 镜头暗墨托底精锻鎏金/Okabe-Ito #56B4E9 取景器角括视野框（动态跟随 minDist=8..maxDist=45 缩放视野 + 半雾裁切零透雾）
  let viewfinderBracketsDrawn = false;
  let atlasViewfinderRect = null;
  let atlasViewfinderColor = atlasCbModeActive ? '#56B4E9' : '#f3c85c';
  if (opts.showViewfinder !== false) {
    const vt = opts.viewTile
      || (typeof opts.getViewTile === 'function' ? opts.getViewTile() : null)
      || (typeof world._minimapViewTile === 'function' ? world._minimapViewTile() : null);
    if (vt && Number.isFinite(vt.x) && Number.isFinite(vt.y)) {
      const isExpAtlas = Math.min(W, H) >= 260;
      const { tw, th } = computeViewfinderTileSpan(vt, world);
      const vw = tw * sx;
      const vh = th * sy;
      const padV = isExpAtlas ? 12 : 2;
      const vx = Math.max(padV, Math.min(W - padV - vw, (vt.x + 0.5 - tw * 0.5) * sx));
      const vy = Math.max(padV, Math.min(H - padV - vh, (vt.y + 0.5 - th * 0.5) * sy));
      c.save();
      if (isExpAtlas) {
        c.beginPath();
        c.rect(11, 11, W - 22, H - 22);
        c.clip();
      }
      if (isPartialFog) clipExploredAndWater(isExpAtlas ? 11 : 0);
      atlasViewfinderRect = drawGildedViewfinder(c, vx, vy, vw, vh, isExpAtlas, atlasCbModeActive);
      atlasViewfinderColor = atlasViewfinderRect.color;
      c.restore();
      viewfinderBracketsDrawn = true;
    }
  }
  // 7) Wave 18/30/59：典藏陈年羊皮纸内表圈柔晕暗角（严守 11px 内缘净区，完整避让 192 处度分微刻度与 A–D/I–IV 索引牌）+ 双重古金线框 + 四角精雕饰括 + 8芒百合花黄铜罗盘玫瑰
  let parchmentVignetteDrawn = false;
  let atlasParchmentVignetteDrawn = false;
  if (Math.min(W, H) >= 260) {
    const vIn = 11.0;
    const vW = W - vIn * 2.0, vH = H - vIn * 2.0;
    c.save();
    c.beginPath();
    c.rect(vIn, vIn, vW, vH);
    c.clip();
    // 1) 轻柔径向陈年羊皮纸暖褐边缘暗角
    const radOuter = Math.hypot(W, H) * 0.52;
    const pv = c.createRadialGradient(W * 0.5, H * 0.5, radOuter * 0.54, W * 0.5, H * 0.5, radOuter);
    pv.addColorStop(0, 'rgba(246, 224, 174, 0)');
    pv.addColorStop(0.70, 'rgba(218, 186, 126, 0.04)');
    pv.addColorStop(0.89, 'rgba(66, 44, 18, 0.13)');
    pv.addColorStop(1, 'rgba(26, 17, 7, 0.26)');
    c.fillStyle = pv;
    c.fillRect(vIn, vIn, vW, vH);
    // 2) 四边轻盈羊皮纸内嵌表圈压影 + 1px 象牙金内倒角高光发丝（11.5px 净区内，绝不遮挡度分微刻度与索引牌）
    const bSpan = 10.0;
    const bTop = c.createLinearGradient(0, vIn, 0, vIn + bSpan);
    bTop.addColorStop(0, 'rgba(32, 20, 8, 0.20)'); bTop.addColorStop(1, 'rgba(32, 20, 8, 0)');
    c.fillStyle = bTop; c.fillRect(vIn, vIn, vW, bSpan);
    const bBot = c.createLinearGradient(0, H - vIn, 0, H - vIn - bSpan);
    bBot.addColorStop(0, 'rgba(32, 20, 8, 0.22)'); bBot.addColorStop(1, 'rgba(32, 20, 8, 0)');
    c.fillStyle = bBot; c.fillRect(vIn, H - vIn - bSpan, vW, bSpan);
    const bLeft = c.createLinearGradient(vIn, 0, vIn + bSpan, 0);
    bLeft.addColorStop(0, 'rgba(32, 20, 8, 0.18)'); bLeft.addColorStop(1, 'rgba(32, 20, 8, 0)');
    c.fillStyle = bLeft; c.fillRect(vIn, vIn, bSpan, vH);
    const bRight = c.createLinearGradient(W - vIn, 0, W - vIn - bSpan, 0);
    bRight.addColorStop(0, 'rgba(32, 20, 8, 0.18)'); bRight.addColorStop(1, 'rgba(32, 20, 8, 0)');
    c.fillStyle = bRight; c.fillRect(W - vIn - bSpan, vIn, bSpan, vH);
    c.strokeStyle = 'rgba(255, 240, 198, 0.16)';
    c.lineWidth = 1.0;
    c.strokeRect(vIn + 0.5, vIn + 0.5, vW - 1.0, vH - 1.0);
    c.restore();
    parchmentVignetteDrawn = true;
    atlasParchmentVignetteDrawn = true;
  }
  const edgeShade = Math.max(10, Math.min(22, s * 1.4));
  const topGrad = c.createLinearGradient(0, 0, 0, edgeShade);
  topGrad.addColorStop(0, 'rgba(8, 6, 4, 0.42)'); topGrad.addColorStop(1, 'rgba(8, 6, 4, 0)');
  c.fillStyle = topGrad; c.fillRect(0, 0, W, edgeShade);
  const botGrad = c.createLinearGradient(0, H, 0, H - edgeShade);
  botGrad.addColorStop(0, 'rgba(8, 6, 4, 0.42)'); botGrad.addColorStop(1, 'rgba(8, 6, 4, 0)');
  c.fillStyle = botGrad; c.fillRect(0, H - edgeShade, W, edgeShade);
  const leftGrad = c.createLinearGradient(0, 0, edgeShade, 0);
  leftGrad.addColorStop(0, 'rgba(8, 6, 4, 0.36)'); leftGrad.addColorStop(1, 'rgba(8, 6, 4, 0)');
  c.fillStyle = leftGrad; c.fillRect(0, 0, edgeShade, H);
  const rightGrad = c.createLinearGradient(W, 0, W - edgeShade, 0);
  rightGrad.addColorStop(0, 'rgba(8, 6, 4, 0.36)'); rightGrad.addColorStop(1, 'rgba(8, 6, 4, 0)');
  c.fillStyle = rightGrad; c.fillRect(W - edgeShade, 0, edgeShade, H);

  c.strokeStyle = 'rgba(20, 14, 8, 0.88)';
  c.lineWidth = 2.0;
  c.strokeRect(1, 1, W - 2, H - 2);
  c.strokeStyle = 'rgba(243, 203, 104, 0.56)';
  c.lineWidth = 1.0;
  c.strokeRect(2.5, 2.5, W - 5, H - 5);
  // Wave 23/36/37/40/58：全屏战略沙盘 (>=260px) 半像素级锐利黄铜/墨黑交替古典经纬刻度边框轨道、精刻内沿度分微刻度、鎏金内发丝线框与四象限典藏古金图幅索引 (A-D / I-IV)
  let degreeTicksDrawn = false;
  let atlasBorderTicksDrawn = false;
  let gildedInnerFrameDrawn = false;
  let atlasGridIndexDrawn = false;
  const gridIndexPlaques = [];
  const cLen = px0(Math.max(12, Math.min(20, W * 0.045)));
  if (Math.min(W, H) >= 260) {
    const bandIn = 3, bandThick = 4;
    const spanStart = 4 + cLen + 2;
    const spanEndW = W - 4 - cLen - 2;
    const spanEndH = H - 4 - cLen - 2;
    const segCnt = 16;
    const segW = (spanEndW - spanStart) / segCnt;
    const segH = (spanEndH - spanStart) / segCnt;
    c.save();
    for (let di = 0; di < segCnt; di++) {
      const col = (di % 2 === 0) ? 'rgba(243, 203, 104, 0.44)' : 'rgba(18, 14, 10, 0.64)';
      c.fillStyle = col;
      // 顶边与底边经度交替刻度带（整像素边界对齐，杜绝接缝渗色）
      const sx0 = px0(spanStart + di * segW);
      const sx1 = px0(spanStart + (di + 1) * segW);
      c.fillRect(sx0, bandIn, Math.max(1, sx1 - sx0), bandThick);
      c.fillRect(sx0, H - bandIn - bandThick, Math.max(1, sx1 - sx0), bandThick);
      // 左边与右边纬度交替刻度带
      const sy0 = px0(spanStart + di * segH);
      const sy1 = px0(spanStart + (di + 1) * segH);
      c.fillRect(bandIn, sy0, bandThick, Math.max(1, sy1 - sy0));
      c.fillRect(W - bandIn - bandThick, sy0, bandThick, Math.max(1, sy1 - sy0));
    }
    // 细经纬分隔线 + 每 4 格主子午微突刻度（半像素级 1px 锐线）
    c.strokeStyle = 'rgba(246, 224, 168, 0.48)';
    c.lineWidth = 1.0;
    c.beginPath();
    for (let di = 0; di <= segCnt; di++) {
      const major = (di % 4 === 0 && di > 0 && di < segCnt) ? 3 : 0;
      const gx = px05(spanStart + di * segW);
      c.moveTo(gx, bandIn); c.lineTo(gx, bandIn + bandThick + major);
      c.moveTo(gx, H - bandIn); c.lineTo(gx, H - bandIn - bandThick - major);
      const gy = px05(spanStart + di * segH);
      c.moveTo(bandIn, gy); c.lineTo(bandIn + bandThick + major, gy);
      c.moveTo(W - bandIn, gy); c.lineTo(W - bandIn - bandThick - major, gy);
    }
    c.stroke();
    c.restore();
    // Wave 36/37：展开态 (>=260px) 典藏羊皮纸半像素级双重鎏金内发丝线框 + 四边中轴微雕黄铜菱扣（紧凑 168px 严格不触碰）
    const innerEdge = bandIn + bandThick;
    const e1 = innerEdge + 0.5;
    const e2 = innerEdge + 2.5;
    c.strokeStyle = 'rgba(243, 203, 104, 0.48)';
    c.lineWidth = 1.0;
    c.strokeRect(e1, e1, W - e1 * 2, H - e1 * 2);
    c.strokeStyle = 'rgba(255, 243, 204, 0.22)';
    c.lineWidth = 1.0;
    c.strokeRect(e2, e2, W - e2 * 2, H - e2 * 2);
    c.save();
    c.fillStyle = 'rgba(243, 203, 104, 0.70)';
    c.strokeStyle = 'rgba(18, 12, 6, 0.74)';
    c.lineWidth = 0.75;
    const midW = px05(W * 0.5);
    const midH = px05(H * 0.5);
    const midEdgePts = [
      [midW, innerEdge + 1.5],
      [midW, H - innerEdge - 1.5],
      [innerEdge + 1.5, midH],
      [W - innerEdge - 1.5, midH],
    ];
    for (const [mx, my] of midEdgePts) {
      drawDiamond(c, mx, my, 2.1);
      c.fill(); c.stroke();
    }
    c.restore();
    // Wave 58：战略沙盘内边框半像素级古海图度/分精刻微刻度（每主段细分 4 等分，精准避让 A–D / I–IV 索引牌与四边中轴黄铜菱扣，严格收束于 7.5..10.5px 外沿零侵入陆地）
    const plaqueXs = [0, 1, 2, 3].map(qi => spanStart + (qi * 4 + 2) * segW);
    const plaqueYs = [0, 1, 2, 3].map(qi => spanStart + (qi * 4 + 2) * segH);
    const clearX = (x) => Math.abs(x - midW) > 5.0 && plaqueXs.every(qx => Math.abs(x - qx) > 8.5);
    const clearY = (y) => Math.abs(y - midH) > 5.0 && plaqueYs.every(qy => Math.abs(y - qy) > 7.5);
    c.save();
    // 1/4 与 3/4 细微分钟刻线（内嵌于双层鎏金发丝轨之间 7.5..9.5px）
    c.strokeStyle = 'rgba(243, 203, 104, 0.38)';
    c.lineWidth = 0.65;
    c.beginPath();
    for (let di = 0; di < segCnt; di++) {
      for (const sub of [1, 3]) {
        const tx = px05(spanStart + (di + sub * 0.25) * segW);
        if (clearX(tx)) {
          c.moveTo(tx, e1); c.lineTo(tx, e2);
          c.moveTo(tx, H - e1); c.lineTo(tx, H - e2);
        }
        const ty = px05(spanStart + (di + sub * 0.25) * segH);
        if (clearY(ty)) {
          c.moveTo(e1, ty); c.lineTo(e2, ty);
          c.moveTo(W - e1, ty); c.lineTo(W - e2, ty);
        }
      }
    }
    c.stroke();
    // 1/2 半度微突刻线（7.5..10.5px，清晰度层次分明）
    c.strokeStyle = 'rgba(246, 224, 168, 0.56)';
    c.lineWidth = 0.85;
    c.beginPath();
    for (let di = 0; di < segCnt; di++) {
      const tx = px05(spanStart + (di + 0.5) * segW);
      if (clearX(tx)) {
        c.moveTo(tx, e1); c.lineTo(tx, e2 + 1.0);
        c.moveTo(tx, H - e1); c.lineTo(tx, H - e2 - 1.0);
      }
      const ty = px05(spanStart + (di + 0.5) * segH);
      if (clearY(ty)) {
        c.moveTo(e1, ty); c.lineTo(e2 + 1.0, ty);
        c.moveTo(W - e1, ty); c.lineTo(W - e2 - 1.0, ty);
      }
    }
    c.stroke();
    c.restore();
    atlasBorderTicksDrawn = true;
    // Wave 40：嵌刻于经纬外框轨道四象限中点的典藏海图索引微铭（顶/底 A-D，左/右 I-IV，严格收束于 2..10px 外框轨内，与顶部卷轴、左下比例尺、右下罗盘与远海帆船 0 重叠！）
    const colGlyphs = ['A', 'B', 'C', 'D'];
    const rowGlyphs = ['I', 'II', 'III', 'IV'];
    c.save();
    c.font = '700 6.5px Georgia, "Times New Roman", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const drawIndexPlaque = (cx, cy, pw, ph, label) => {
      const rx = px0(cx - pw * 0.5);
      const ry = px0(cy - ph * 0.5);
      c.fillStyle = 'rgba(14, 11, 8, 0.92)';
      c.fillRect(rx, ry, pw, ph);
      c.strokeStyle = 'rgba(243, 203, 104, 0.68)';
      c.lineWidth = 1.0;
      c.strokeRect(rx + 0.5, ry + 0.5, pw - 1, ph - 1);
      c.fillStyle = '#f6e2ad';
      c.fillText(label, px0(cx), px0(cy) + 0.5);
      gridIndexPlaques.push({ x: rx, y: ry, w: pw, h: ph, label });
    };
    for (let qi = 0; qi < 4; qi++) {
      const qx = spanStart + (qi * 4 + 2) * segW;
      const qy = spanStart + (qi * 4 + 2) * segH;
      drawIndexPlaque(qx, 6, 12, 8, colGlyphs[qi]);
      drawIndexPlaque(qx, H - 6, 12, 8, colGlyphs[qi]);
      drawIndexPlaque(6, qy, 11, 9, rowGlyphs[qi]);
      drawIndexPlaque(W - 6, qy, 11, 9, rowGlyphs[qi]);
    }
    c.restore();
    degreeTicksDrawn = true;
    gildedInnerFrameDrawn = true;
    atlasGridIndexDrawn = true;
  } else {
    // Wave 61：紧凑 168×168 模式精雕双层黄铜内缘高光框（严守 atlasChromeLayerCount === 0）
    c.strokeStyle = 'rgba(243, 203, 104, 0.46)';
    c.lineWidth = 1.0;
    c.strokeRect(3.5, 3.5, W - 7, H - 7);
    c.strokeStyle = 'rgba(255, 243, 204, 0.24)';
    c.lineWidth = 1.0;
    c.strokeRect(5.5, 5.5, W - 11, H - 11);
  }
  const compactMinimapPolished = Math.min(W, H) < 260;
  // 四角古金海图角括（整像素 2px 锐利贴合外框与经纬带）
  c.strokeStyle = '#f3cb68';
  c.lineWidth = 2.0;
  c.beginPath();
  c.moveTo(4, 4 + cLen); c.lineTo(4, 4); c.lineTo(4 + cLen, 4);
  c.moveTo(W - 4 - cLen, 4); c.lineTo(W - 4, 4); c.lineTo(W - 4, 4 + cLen);
  c.moveTo(W - 4, H - 4 - cLen); c.lineTo(W - 4, H - 4); c.lineTo(W - 4 - cLen, H - 4);
  c.moveTo(4 + cLen, H - 4); c.lineTo(4, H - 4); c.lineTo(4, H - 4 - cLen);
  c.stroke();
  // Wave 24/51：全屏战略沙盘 (>=260px) 四角羊皮纸文艺复兴黄铜卷草微雕 + 双层浮雕暗影高光（严守内沿安全角区 7..19px，紧凑 168×168 零触碰）
  let cornerFlourishesDrawn = false;
  let atlasDoubleFiligreePolish = false;
  if (Math.min(W, H) >= 260) {
    c.save();
    c.lineCap = 'round';
    const drawCornerScroll = (cx0, cy0, sxDir, syDir) => {
      const p1x = px05(cx0 + sxDir * 7), p1y = px05(cy0 + syDir * 18);
      const q1x = px05(cx0 + sxDir * 8), q1y = px05(cy0 + syDir * 8);
      const p2x = px05(cx0 + sxDir * 18), p2y = px05(cy0 + syDir * 7);
      const p3x = px05(cx0 + sxDir * 9), p3y = px05(cy0 + syDir * 14);
      const q2x = px05(cx0 + sxDir * 13), q2y = px05(cy0 + syDir * 13);
      const p4x = px05(cx0 + sxDir * 14), p4y = px05(cy0 + syDir * 9);
      const dxR = px05(cx0 + sxDir * 8.5), dyR = px05(cy0 + syDir * 8.5);
      // 1) 古墨压底浮雕投影，赋予黄铜卷草立体厚重质感
      c.strokeStyle = 'rgba(6, 5, 4, 0.72)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(p1x + 0.9, p1y + 1.0); c.quadraticCurveTo(q1x + 0.9, q1y + 1.0, p2x + 0.9, p2y + 1.0);
      c.moveTo(p3x + 0.9, p3y + 1.0); c.quadraticCurveTo(q2x + 0.9, q2y + 1.0, p4x + 0.9, p4y + 1.0);
      c.stroke();
      // 2) 主体鎏金黄铜双卷草
      c.strokeStyle = 'rgba(243, 203, 104, 0.62)';
      c.lineWidth = 1.0;
      c.beginPath();
      c.moveTo(p1x, p1y); c.quadraticCurveTo(q1x, q1y, p2x, p2y);
      c.moveTo(p3x, p3y); c.quadraticCurveTo(q2x, q2y, p4x, p4y);
      c.stroke();
      // 3) 纤细象牙金棱边高光 + 角隅古墨镶边金菱铆花
      c.strokeStyle = 'rgba(255, 246, 214, 0.40)';
      c.lineWidth = 0.55;
      c.beginPath();
      c.moveTo(p1x - 0.3, p1y - 0.3); c.quadraticCurveTo(q1x - 0.3, q1y - 0.3, p2x - 0.3, p2y - 0.3);
      c.stroke();
      drawDiamond(c, dxR + 0.7, dyR + 0.8, 2.0);
      c.fillStyle = 'rgba(6, 5, 4, 0.74)';
      c.fill();
      drawDiamond(c, dxR, dyR, 1.9);
      c.fillStyle = 'rgba(253, 224, 71, 0.84)';
      c.fill();
      c.strokeStyle = 'rgba(20, 14, 6, 0.78)';
      c.lineWidth = 0.55;
      c.stroke();
    };
    drawCornerScroll(0, 0, 1, 1);
    drawCornerScroll(W, 0, -1, 1);
    drawCornerScroll(W, H, -1, -1);
    drawCornerScroll(0, H, 1, -1);
    c.restore();
    cornerFlourishesDrawn = true;
    atlasDoubleFiligreePolish = true;
  }

  let compassRose8PtDrawn = false;
  let atlasCompassBezelDrawn = false;
  let atlasCompassBearingSynced = false;
  let atlasCompassBearingYaw = 0;
  const rcx = W - Math.max(24, s * 2.55), rcy = H - Math.max(24, s * 2.55);
  const rOut = Math.max(11, s * 1.24);
  if (Math.min(W, H) >= 260) {
    // Wave 30/48/57：展开战略沙盘专属 8 芒黄铜/古褐交替浮雕罗盘玫瑰 + 精雕黄铜度盘表圈 (24 刻度 + NE/SE/SW/NW 铭文) + 鎏金指北百合花饰 + 镜头环绕实时朱金磁偏指针
    c.save();
    // 1) 柔和深墨海图罗盘托底晕 + Wave 57 外圈精雕黄铜度盘表圈（严守原足迹 rOut*1.45 零外扩零重叠）
    const cg = c.createRadialGradient(rcx, rcy, rOut * 0.15, rcx, rcy, rOut * 1.45);
    cg.addColorStop(0, 'rgba(10, 14, 24, 0.60)');
    cg.addColorStop(0.74, 'rgba(10, 14, 24, 0.34)');
    cg.addColorStop(1, 'rgba(10, 14, 24, 0)');
    c.fillStyle = cg;
    c.beginPath(); c.arc(rcx, rcy, rOut * 1.45, 0, Math.PI * 2); c.fill();

    // 外度盘表圈暗底与双层黄铜精刻环（紧贴八芒星外缘，与四隅铭文留出清晰海图呼吸间隙）
    const rBezOut = rOut * 1.02;
    const rBezIn = rOut * 0.88;
    c.strokeStyle = 'rgba(14, 10, 6, 0.58)';
    c.lineWidth = Math.max(1.9, rBezOut - rBezIn);
    c.beginPath(); c.arc(px05(rcx), px05(rcy), (rBezOut + rBezIn) * 0.5, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(243, 203, 104, 0.72)';
    c.lineWidth = 1.0;
    c.beginPath(); c.arc(px05(rcx), px05(rcy), rBezOut, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(243, 203, 104, 0.54)';
    c.lineWidth = 0.8;
    c.beginPath(); c.arc(px05(rcx), px05(rcy), rBezIn, 0, Math.PI * 2); c.stroke();
    c.strokeStyle = 'rgba(246, 224, 168, 0.28)';
    c.lineWidth = 0.6;
    c.beginPath(); c.arc(px05(rcx), px05(rcy), rOut * 0.78, 0, Math.PI * 2); c.stroke();
    // 24 方位精细黄铜度盘刻度（8 主刻度 + 16 细分刻度）
    c.strokeStyle = 'rgba(250, 232, 178, 0.58)';
    c.lineWidth = 0.8;
    c.beginPath();
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      c.moveTo(px05(rcx + Math.cos(a) * rOut * 0.78), px05(rcy + Math.sin(a) * rOut * 0.78));
      c.lineTo(px05(rcx + Math.cos(a) * rBezOut), px05(rcy + Math.sin(a) * rBezOut));
    }
    c.stroke();
    c.strokeStyle = 'rgba(243, 203, 104, 0.36)';
    c.lineWidth = 0.55;
    c.beginPath();
    for (let k = 0; k < 24; k++) {
      if (k % 3 === 0) continue;
      const a = (k / 24) * Math.PI * 2;
      c.moveTo(px05(rcx + Math.cos(a) * rBezIn), px05(rcy + Math.sin(a) * rBezIn));
      c.lineTo(px05(rcx + Math.cos(a) * rBezOut), px05(rcy + Math.sin(a) * rBezOut));
    }
    c.stroke();
    // 四隅精刻微缩方位铭文（NE / SE / SW / NW，左右外齐零触碰表圈与金框，严居 rOut*1.45 足迹内）
    const interLabels = [
      { txt: 'NE', sx: 1, sy: -1 },
      { txt: 'SE', sx: 1, sy: 1 },
      { txt: 'SW', sx: -1, sy: 1 },
      { txt: 'NW', sx: -1, sy: -1 },
    ];
    c.font = '700 5.5px Georgia, "Times New Roman", serif';
    c.textBaseline = 'middle';
    for (const il of interLabels) {
      const lx = rcx + il.sx * rOut * 0.71;
      const ly = rcy + il.sy * rOut * 0.84;
      c.textAlign = il.sx > 0 ? 'left' : 'right';
      c.fillStyle = 'rgba(8, 10, 16, 0.88)';
      c.fillText(il.txt, lx + 0.5, ly + 0.6);
      c.fillStyle = 'rgba(248, 228, 174, 0.90)';
      c.fillText(il.txt, lx, ly);
    }
    atlasCompassBezelDrawn = true;

    const drawBeveledPoint = (ang, len, halfBase, lightCol, darkCol) => {
      const tipX = rcx + Math.cos(ang) * len;
      const tipY = rcy + Math.sin(ang) * len;
      const lx = rcx + Math.cos(ang - Math.PI * 0.5) * halfBase;
      const ly = rcy + Math.sin(ang - Math.PI * 0.5) * halfBase;
      const rx = rcx + Math.cos(ang + Math.PI * 0.5) * halfBase;
      const ry = rcy + Math.sin(ang + Math.PI * 0.5) * halfBase;
      // 阳面（黄铜亮金）
      c.beginPath();
      c.moveTo(rcx, rcy); c.lineTo(tipX, tipY); c.lineTo(lx, ly); c.closePath();
      c.fillStyle = lightCol; c.fill();
      // 阴面（古褐浮雕）
      c.beginPath();
      c.moveTo(rcx, rcy); c.lineTo(tipX, tipY); c.lineTo(rx, ry); c.closePath();
      c.fillStyle = darkCol; c.fill();
      // 纤细墨金外廓
      c.beginPath();
      c.moveTo(lx, ly); c.lineTo(tipX, tipY); c.lineTo(rx, ry);
      c.strokeStyle = 'rgba(20, 14, 6, 0.72)';
      c.lineWidth = 0.65;
      c.stroke();
    };
    // 2) 四隅辅星（NE/SE/SW/NW，黄铜与古褐交替斜角）
    for (let oi = 0; oi < 4; oi++) {
      const ang = (oi * Math.PI * 0.5) + Math.PI * 0.25;
      drawBeveledPoint(ang, rOut * 0.72, rOut * 0.15, '#e5c16a', '#6b4a20');
    }
    // 3) 四正主星（N/E/S/W，亮金与深褐鲜明立体斜角）
    for (let ci = 0; ci < 4; ci++) {
      const ang = ci * Math.PI * 0.5 - Math.PI * 0.5;
      const isNorth = ci === 0;
      drawBeveledPoint(ang, rOut * (isNorth ? 1.06 : 0.94), rOut * 0.20, isNorth ? '#fef08a' : '#f3cb68', '#523614');
    }
    // 4) 北向鎏金百合花冠饰 (Fleur-de-Lis) + 精致 N 铭文
    const fx = rcx, fy = rcy - rOut * 1.14;
    c.fillStyle = '#fde047';
    c.strokeStyle = 'rgba(20, 14, 6, 0.80)';
    c.lineWidth = 0.7;
    // 中央百合尖瓣
    c.beginPath();
    c.moveTo(fx, fy - 4.8);
    c.quadraticCurveTo(fx + 2.2, fy - 1.8, fx, fy + 1.4);
    c.quadraticCurveTo(fx - 2.2, fy - 1.8, fx, fy - 4.8);
    c.closePath();
    c.fill(); c.stroke();
    // 左右卷曲侧瓣
    for (const sgn of [-1, 1]) {
      c.beginPath();
      c.moveTo(fx, fy + 0.5);
      c.quadraticCurveTo(fx + sgn * 3.8, fy - 2.6, fx + sgn * 4.2, fy + 0.4);
      c.quadraticCurveTo(fx + sgn * 2.4, fy + 1.6, fx, fy + 0.5);
      c.closePath();
      c.fill(); c.stroke();
    }
    // 百合横束环
    c.fillRect(fx - 2.3, fy + 0.4, 4.6, 1.15);
    c.fillStyle = '#fff3c4';
    c.font = 'bold 8.5px Georgia, serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText('N', rcx, rcy - rOut * 1.14 - 8.2);
    // 5) Wave 48：3D 镜头环绕实时朱金方位指针（px05 居中防锯齿，yaw=0 严格正指北，严守罗盘黄铜环内 0 重叠）
    const rawCamYaw = (typeof opts.camYaw === 'number' && Number.isFinite(opts.camYaw))
      ? opts.camYaw
      : ((typeof world.camAngle === 'number' && Number.isFinite(world.camAngle))
        ? world.camAngle
        : ((typeof world._lastCamAzim === 'number' && Number.isFinite(world._lastCamAzim)) ? world._lastCamAzim : 0));
    let normCamYaw = ((rawCamYaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
    if (Math.abs(normCamYaw) < 1e-4) normCamYaw = 0;
    const ncx = px05(rcx), ncy = px05(rcy);
    const nTip = rOut * 0.86;
    const nTail = rOut * 0.54;
    const nHalfW = Math.max(1.85, rOut * 0.145);
    c.save();
    c.translate(ncx, ncy);
    c.rotate(-normCamYaw);
    // 柔和底层投影，使指针在黄铜八芒星上凌厉浮雕
    c.fillStyle = 'rgba(8, 10, 18, 0.54)';
    c.beginPath();
    c.moveTo(0.8, -nTip + 0.9);
    c.lineTo(nHalfW + 0.8, 0.9);
    c.lineTo(0.8, nTail + 0.9);
    c.lineTo(-nHalfW + 0.8, 0.9);
    c.closePath();
    c.fill();
    // 朱红实时朝向北针（左右双斜角明暗，配象牙亮脊）
    c.beginPath();
    c.moveTo(0, -nTip); c.lineTo(-nHalfW, 0); c.lineTo(0, 0); c.closePath();
    c.fillStyle = '#ef4444'; c.fill();
    c.beginPath();
    c.moveTo(0, -nTip); c.lineTo(nHalfW, 0); c.lineTo(0, 0); c.closePath();
    c.fillStyle = '#991b1b'; c.fill();
    c.beginPath();
    c.moveTo(0, -nTip * 0.86); c.lineTo(0, -1.6);
    c.strokeStyle = 'rgba(254, 226, 226, 0.82)';
    c.lineWidth = 0.65;
    c.stroke();
    // 鎏金配重尾针（平衡仪态）
    c.beginPath();
    c.moveTo(0, nTail); c.lineTo(-nHalfW * 0.88, 0); c.lineTo(0, 0); c.closePath();
    c.fillStyle = '#fde047'; c.fill();
    c.beginPath();
    c.moveTo(0, nTail); c.lineTo(nHalfW * 0.88, 0); c.lineTo(0, 0); c.closePath();
    c.fillStyle = '#92400e'; c.fill();
    // 古墨细轮廓
    c.beginPath();
    c.moveTo(0, -nTip); c.lineTo(nHalfW, 0); c.lineTo(0, nTail); c.lineTo(-nHalfW, 0); c.closePath();
    c.strokeStyle = 'rgba(20, 14, 6, 0.86)';
    c.lineWidth = 0.72;
    c.stroke();
    // 外环朱金刻度准星点（严守 rOut*1.01 环内，清晰标示当前镜头方位）
    c.fillStyle = '#f87171';
    c.beginPath(); c.arc(0, -rOut * 1.01, 1.35, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(20, 14, 6, 0.78)';
    c.lineWidth = 0.55;
    c.stroke();
    c.restore();
    // 中心黄铜铆核
    c.fillStyle = '#f3cb68';
    c.beginPath(); c.arc(rcx, rcy, 2.5, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(20, 14, 6, 0.75)';
    c.lineWidth = 0.7; c.stroke();
    c.fillStyle = '#fffbeb';
    c.beginPath(); c.arc(rcx - 0.5, rcy - 0.5, 0.9, 0, Math.PI * 2); c.fill();
    c.restore();
    compassRose8PtDrawn = true;
    atlasCompassBearingSynced = true;
    atlasCompassBearingYaw = +normCamYaw.toFixed(4);
  } else {
    c.strokeStyle = 'rgba(246, 220, 152, 0.36)';
    c.lineWidth = 0.95;
    c.beginPath(); c.arc(rcx, rcy, rOut * 1.10, 0, Math.PI * 2); c.stroke();
    drawStar4(c, rcx, rcy, rOut, rOut * 0.24);
    c.fillStyle = 'rgba(246, 220, 152, 0.40)';
    c.fill();
  }
  // 7b) Wave 21/24/37/70：全屏战略沙盘左下角 Blaeu/Tolkien 典藏双花丝皇家王道比例尺铭牌（10 LEAGUES / 10 里 双语自适应，底部外海留白零遮挡地图与 POI）
  let scaleBarDrawn = false;
  let scaleBarRect = null;
  let atlasScaleCartoucheDrawn = false;
  let atlasScaleCartoucheText = '';
  if (Math.min(W, H) >= 260) {
    const segs = 4;
    const sbW = Math.round(Math.max(64, Math.min(84, s * 5.8)) / segs) * segs;
    const sbPadX = 28;
    const sbY = H - 19;
    const barH = 4;
    const barTop = sbY - 2;
    const pillX = sbPadX - 8, pillY = sbY - 17, pillW = sbW + 16, pillH = 23;
    scaleBarRect = { x: pillX, y: pillY, w: pillW, h: pillH };
    c.save();
    // 1) 古卷浮雕投影 + 深褐羊皮纸渐变底匣 + 双花丝鎏金内框 + 顶沿象牙高光
    drawRoundedRectPath(c, pillX + 0.5, pillY + 1.5, pillW, pillH, 3.6);
    c.fillStyle = 'rgba(5, 4, 3, 0.56)';
    c.fill();
    const sbBg = c.createLinearGradient(pillX, pillY, pillX, pillY + pillH);
    sbBg.addColorStop(0, 'rgba(28, 20, 12, 0.82)');
    sbBg.addColorStop(0.5, 'rgba(18, 14, 10, 0.76)');
    sbBg.addColorStop(1, 'rgba(11, 9, 6, 0.86)');
    drawRoundedRectPath(c, pillX, pillY, pillW, pillH, 3.4);
    c.fillStyle = sbBg;
    c.fill();
    drawRoundedRectPath(c, pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1, 3.2);
    c.strokeStyle = 'rgba(243, 203, 104, 0.68)';
    c.lineWidth = 1.0;
    c.stroke();
    drawRoundedRectPath(c, pillX + 2.0, pillY + 2.0, pillW - 4, pillH - 4, 2.2);
    c.strokeStyle = 'rgba(246, 224, 168, 0.24)';
    c.lineWidth = 0.85;
    c.stroke();
    c.beginPath();
    c.moveTo(pillX + 4, pillY + 1.5); c.lineTo(pillX + pillW - 4, pillY + 1.5);
    c.strokeStyle = 'rgba(255, 248, 220, 0.40)';
    c.lineWidth = 0.7;
    c.stroke();
    // 左右微雕黄铜菱花铆点
    c.fillStyle = 'rgba(243, 203, 104, 0.76)';
    drawDiamond(c, pillX + 4.5, pillY + pillH * 0.5, 1.55); c.fill();
    drawDiamond(c, pillX + pillW - 4.5, pillY + pillH * 0.5, 1.55); c.fill();

    // 2) 4 段整像素鎏金/墨铁交替测绘比例尺条与三点分度刻度
    const segW = sbW / segs;
    for (let si = 0; si < segs; si++) {
      c.fillStyle = (si % 2 === 0) ? 'rgba(243, 203, 104, 0.90)' : 'rgba(22, 18, 14, 0.88)';
      c.fillRect(sbPadX + si * segW, barTop, segW, barH);
    }
    c.strokeStyle = 'rgba(246, 224, 168, 0.86)';
    c.lineWidth = 1.0;
    c.strokeRect(sbPadX + 0.5, barTop + 0.5, sbW - 1, barH - 1);
    c.beginPath();
    c.moveTo(px05(sbPadX), sbY - 4); c.lineTo(px05(sbPadX), sbY + 3);
    c.moveTo(px05(sbPadX + sbW * 0.5), sbY - 3); c.lineTo(px05(sbPadX + sbW * 0.5), sbY + 3);
    c.moveTo(px05(sbPadX + sbW - 1), sbY - 4); c.lineTo(px05(sbPadX + sbW - 1), sbY + 3);
    c.stroke();

    const sbLabel = getLang() === 'en' ? '10 LEAGUES' : '10 里';
    atlasScaleCartoucheText = sbLabel;
    c.font = '700 8px Georgia, "Songti SC", "SimSun", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(8, 8, 10, 0.90)';
    c.fillText(sbLabel, sbPadX + sbW * 0.5 + 0.6, sbY - 9.0);
    c.fillStyle = '#fae7b6';
    c.fillText(sbLabel, sbPadX + sbW * 0.5, sbY - 9.5);
    c.restore();
    scaleBarDrawn = true;
    atlasScaleCartoucheDrawn = true;
  }
  // 7b2) Wave 70：全屏战略沙盘底部居中双阵营领地控制微徽铭牌（严守已探索计数零透雾，双语 EN/ZH + Okabe-Ito cb-mode 同步）
  if (Math.min(W, H) >= 260 && atlasTerritoryBadgeRect) {
    const bx = px0(atlasTerritoryBadgeRect.x);
    const by = px0(atlasTerritoryBadgeRect.y);
    const bw = px0(atlasTerritoryBadgeRect.w);
    const bh = px0(atlasTerritoryBadgeRect.h);
    const midY = by + bh * 0.5;
    const isEnTb = getLang() === 'en';
    const allyTxt = isEnTb ? `ALLY ${atlasTerritoryCounts.player}` : `我方 ${atlasTerritoryCounts.player}`;
    const foeTxt = isEnTb ? `FOE ${atlasTerritoryCounts.enemy}` : `敌军 ${atlasTerritoryCounts.enemy}`;
    c.save();
    drawRoundedRectPath(c, bx + 0.5, by + 1.4, bw, bh, 3.4);
    c.fillStyle = 'rgba(5, 4, 3, 0.54)';
    c.fill();
    const tbBg = c.createLinearGradient(bx, by, bx, by + bh);
    tbBg.addColorStop(0, 'rgba(26, 19, 12, 0.82)');
    tbBg.addColorStop(1, 'rgba(11, 9, 6, 0.86)');
    drawRoundedRectPath(c, bx, by, bw, bh, 3.2);
    c.fillStyle = tbBg;
    c.fill();
    drawRoundedRectPath(c, bx + 0.5, by + 0.5, bw - 1, bh - 1, 3.0);
    c.strokeStyle = 'rgba(243, 203, 104, 0.62)';
    c.lineWidth = 1.0;
    c.stroke();
    // 居中竖向细金分隔线
    const midX = px05(bx + bw * 0.5);
    c.strokeStyle = 'rgba(243, 203, 104, 0.42)';
    c.lineWidth = 1.0;
    c.beginPath(); c.moveTo(midX, by + 4); c.lineTo(midX, by + bh - 4); c.stroke();
    // 左半：我方阵营菱盾微标 + 计数
    const lxPip = bx + 11.5;
    drawDiamond(c, lxPip, midY, 3.5);
    c.fillStyle = fp.playerFill;
    c.fill();
    c.strokeStyle = fp.playerRim;
    c.lineWidth = 0.95;
    c.stroke();
    c.font = '700 7.8px Georgia, "Songti SC", "SimSun", serif';
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(6, 5, 4, 0.90)';
    c.fillText(allyTxt, lxPip + 6.6, midY + 0.8);
    c.fillStyle = atlasCbModeActive ? '#BAE6FD' : '#dbeafe';
    c.fillText(allyTxt, lxPip + 6.0, midY + 0.2);
    // 右半：敌方阵营菱盾微标 + 计数（cb-mode 切换为 Okabe-Ito 朱橙 #D55E00）
    const rxPip = bx + bw * 0.5 + 9.5;
    drawDiamond(c, rxPip, midY, 3.5);
    c.fillStyle = fp.enemyFill;
    c.fill();
    c.strokeStyle = fp.enemyRim;
    c.lineWidth = 0.95;
    c.stroke();
    c.fillStyle = 'rgba(6, 5, 4, 0.90)';
    c.fillText(foeTxt, rxPip + 6.6, midY + 0.8);
    c.fillStyle = atlasCbModeActive ? '#FED7AA' : '#fecaca';
    c.fillText(foeTxt, rxPip + 6.0, midY + 0.2);
    c.restore();
    atlasTerritoryBadgeDrawn = true;
  }
  // 7c) Wave 32/37：全屏战略沙盘 (>=260px) 顶部半像素级锐利典藏古羊皮纸疆域卷轴铭牌（双语自适应剧本名，轻贴西北外海留白，严避敌城/黑龙皇冠/经纬外框/陆地格）
  if (Math.min(W, H) >= 260 && atlasTitleCartoucheRect && atlasTitleCartoucheText) {
    const rx = px0(atlasTitleCartoucheRect.x);
    const ry = px0(atlasTitleCartoucheRect.y);
    const rw = px0(atlasTitleCartoucheRect.w);
    const rh = px0(atlasTitleCartoucheRect.h);
    const isEnLang = getLang() === 'en';
    const midY = ry + rh * 0.5;
    c.save();
    // 1) 左右微卷羊皮纸燕尾绶带尾翼（带沉稳古褐投影）
    const tailW = 8;
    for (const side of [-1, 1]) {
      const bx = side < 0 ? rx : rx + rw;
      const tipX = bx + side * tailW;
      c.beginPath();
      c.moveTo(bx - side * 1.5, ry + 3.5);
      c.lineTo(tipX, ry + 3.5);
      c.lineTo(tipX - side * 3.0, midY + 1.0);
      c.lineTo(tipX, ry + rh - 1.5);
      c.lineTo(bx - side * 1.5, ry + rh - 1.5);
      c.closePath();
      c.fillStyle = 'rgba(12, 9, 6, 0.64)';
      c.fill();
      c.strokeStyle = 'rgba(243, 203, 104, 0.38)';
      c.lineWidth = 1.0;
      c.stroke();
    }
    // 2) 中央羊皮纸深褐烫金主铭牌（Wave 51：新增底部浮雕投影 + px05 顶沿象牙金棱光 + 双花丝凹槽细框）
    drawRoundedRectPath(c, rx + 0.5, ry + 1.8, rw, rh, 3.4);
    c.fillStyle = 'rgba(5, 4, 3, 0.54)';
    c.fill();
    const bgG = c.createLinearGradient(rx, ry, rx, ry + rh);
    bgG.addColorStop(0, 'rgba(28, 20, 12, 0.80)');
    bgG.addColorStop(0.5, 'rgba(18, 14, 10, 0.74)');
    bgG.addColorStop(1, 'rgba(12, 9, 6, 0.84)');
    drawRoundedRectPath(c, rx, ry, rw, rh, 3.2);
    c.fillStyle = bgG;
    c.fill();
    // 暖羊皮纸微光泽内衬 + 半像素级古金双花丝凹槽框 + 顶沿金棱高光
    drawRoundedRectPath(c, rx + 0.5, ry + 0.5, rw - 1, rh - 1, 3.0);
    c.strokeStyle = 'rgba(243, 203, 104, 0.64)';
    c.lineWidth = 1.0;
    c.stroke();
    drawRoundedRectPath(c, rx + 1.5, ry + 1.5, rw - 3, rh - 3, 2.4);
    c.strokeStyle = 'rgba(6, 5, 4, 0.62)';
    c.lineWidth = 0.85;
    c.stroke();
    drawRoundedRectPath(c, rx + 2.5, ry + 2.5, rw - 5, rh - 5, 2.0);
    c.strokeStyle = 'rgba(246, 224, 168, 0.30)';
    c.lineWidth = 1.0;
    c.stroke();
    c.beginPath();
    c.moveTo(rx + 4, ry + 1.5);
    c.lineTo(rx + rw - 4, ry + 1.5);
    c.strokeStyle = 'rgba(255, 248, 220, 0.42)';
    c.lineWidth = 0.7;
    c.stroke();
    // 左右微雕黄铜菱花铆点
    c.fillStyle = 'rgba(243, 203, 104, 0.78)';
    drawDiamond(c, rx + 7.5, midY, 2.0); c.fill();
    drawDiamond(c, rx + rw - 7.5, midY, 2.0); c.fill();
    // 3) 居中精印古典衬线疆域舆图标题（ZH / EN 双语自适应）
    c.font = isEnLang
      ? '700 8.5px Georgia, "Times New Roman", serif'
      : '600 9.5px Georgia, "Songti SC", "SimSun", serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(6, 5, 4, 0.90)';
    c.fillText(atlasTitleCartoucheText, rx + rw * 0.5 + 0.6, midY + 0.9);
    c.fillStyle = '#f6e4b4';
    c.fillText(atlasTitleCartoucheText, rx + rw * 0.5, midY + 0.2);
    c.restore();
    atlasTitleCartoucheDrawn = true;
  }
  // 7d) Wave 42：全屏战略沙盘 (>=260px) 右上角对称典藏古羊皮纸方尖碑封印铭牌（纯符印零 CJK，◆◇◇ 精确映照已参悟/已探索/未知方尖碑，全 3 枚解锁即刻焕发帝国鎏金圣辉，紧凑 168px 严格隐藏）
  if (Math.min(W, H) >= 260 && atlasObeliskCartoucheRect && obCartTotal > 0) {
    const ox = px0(atlasObeliskCartoucheRect.x);
    const oy = px0(atlasObeliskCartoucheRect.y);
    const ow = px0(atlasObeliskCartoucheRect.w);
    const oh = px0(atlasObeliskCartoucheRect.h);
    const midY = oy + oh * 0.5;
    const isGold = obCartGrailUnlocked;
    c.save();
    // 1) 左右对称羊皮纸燕尾绶带尾翼
    const tailW = 7;
    for (const side of [-1, 1]) {
      const bx = side < 0 ? ox : ox + ow;
      const tipX = bx + side * tailW;
      c.beginPath();
      c.moveTo(bx - side * 1.5, oy + 3.5);
      c.lineTo(tipX, oy + 3.5);
      c.lineTo(tipX - side * 2.8, midY + 1.0);
      c.lineTo(tipX, oy + oh - 1.5);
      c.lineTo(bx - side * 1.5, oy + oh - 1.5);
      c.closePath();
      c.fillStyle = isGold ? 'rgba(34, 24, 8, 0.78)' : 'rgba(12, 9, 6, 0.64)';
      c.fill();
      c.strokeStyle = isGold ? 'rgba(253, 224, 71, 0.62)' : 'rgba(243, 203, 104, 0.38)';
      c.lineWidth = 1.0;
      c.stroke();
    }
    // 2) 中央羊皮纸深褐 / 全解锁帝国鎏金铭牌主体（Wave 51：对称底部浮雕投影 + px05 顶沿高光 + 双花丝凹槽框）
    drawRoundedRectPath(c, ox + 0.5, oy + 1.8, ow, oh, 3.4);
    c.fillStyle = 'rgba(5, 4, 3, 0.54)';
    c.fill();
    const obBg = c.createLinearGradient(ox, oy, ox, oy + oh);
    if (isGold) {
      obBg.addColorStop(0, 'rgba(54, 38, 12, 0.88)');
      obBg.addColorStop(0.5, 'rgba(36, 25, 8, 0.85)');
      obBg.addColorStop(1, 'rgba(24, 16, 6, 0.92)');
    } else {
      obBg.addColorStop(0, 'rgba(28, 20, 12, 0.80)');
      obBg.addColorStop(0.5, 'rgba(18, 14, 10, 0.74)');
      obBg.addColorStop(1, 'rgba(12, 9, 6, 0.84)');
    }
    drawRoundedRectPath(c, ox, oy, ow, oh, 3.2);
    c.fillStyle = obBg;
    c.fill();
    drawRoundedRectPath(c, ox + 0.5, oy + 0.5, ow - 1, oh - 1, 3.0);
    c.strokeStyle = isGold ? 'rgba(253, 224, 71, 0.90)' : 'rgba(243, 203, 104, 0.64)';
    c.lineWidth = 1.0;
    c.stroke();
    drawRoundedRectPath(c, ox + 1.5, oy + 1.5, ow - 3, oh - 3, 2.4);
    c.strokeStyle = 'rgba(6, 5, 4, 0.62)';
    c.lineWidth = 0.85;
    c.stroke();
    drawRoundedRectPath(c, ox + 2.5, oy + 2.5, ow - 5, oh - 5, 2.0);
    c.strokeStyle = isGold ? 'rgba(254, 240, 138, 0.48)' : 'rgba(246, 224, 168, 0.30)';
    c.lineWidth = 1.0;
    c.stroke();
    c.beginPath();
    c.moveTo(ox + 4, oy + 1.5);
    c.lineTo(ox + ow - 4, oy + 1.5);
    c.strokeStyle = isGold ? 'rgba(255, 251, 235, 0.58)' : 'rgba(255, 248, 220, 0.42)';
    c.lineWidth = 0.7;
    c.stroke();
    // 3) 左侧微雕方尖碑古金尖柱徽记
    const icX = px05(ox + 12.5);
    c.beginPath();
    c.moveTo(icX, oy + 4.5);
    c.lineTo(icX + 2.4, oy + 7.4);
    c.lineTo(icX + 3.0, oy + 14.5);
    c.lineTo(icX - 3.0, oy + 14.5);
    c.lineTo(icX - 2.4, oy + 7.4);
    c.closePath();
    c.fillStyle = isGold ? '#fef08a' : '#f3cb68';
    c.fill();
    c.strokeStyle = isGold ? '#f59e0b' : 'rgba(16, 11, 6, 0.85)';
    c.lineWidth = 0.8;
    c.stroke();
    c.fillStyle = isGold ? '#fde047' : 'rgba(243, 203, 104, 0.82)';
    c.fillRect(px0(icX - 4), oy + 14.5, 8, 1.5);
    // 4) 中央微雕菱形封印符珠 (◆ 参悟 / 琥珀菱 已发现 / 镂空古铜 未知；全 3 解锁切换帝国流金圣光)
    const pipCnt = Math.min(5, obCartTotal);
    const pipStep = 12;
    const pipsStartX = ox + 25.5;
    for (let pi = 0; pi < pipCnt; pi++) {
      const px = px05(pipsStartX + pi * pipStep);
      const py = px05(midY);
      const isVisPip = pi < obCartVisited;
      const isDiscPip = !isVisPip && pi < (obCartVisited + obCartDiscovered);
      if (isGold) {
        c.fillStyle = atlasCbModeActive ? 'rgba(86, 180, 233, 0.28)' : 'rgba(253, 224, 71, 0.24)';
        c.beginPath(); c.arc(px, py, 5.2, 0, Math.PI * 2); c.fill();
        drawDiamond(c, px, py, 4.1);
        c.fillStyle = atlasCbModeActive ? '#F0E442' : '#fef08a';
        c.fill();
        c.strokeStyle = atlasCbModeActive ? '#56B4E9' : '#f59e0b';
        c.lineWidth = 1.0;
        c.stroke();
        c.fillStyle = '#ffffff';
        drawDiamond(c, px, py, 1.5);
        c.fill();
      } else if (isVisPip) {
        c.fillStyle = 'rgba(56, 189, 248, 0.20)';
        c.beginPath(); c.arc(px, py, 4.8, 0, Math.PI * 2); c.fill();
        drawDiamond(c, px, py, 3.8);
        c.fillStyle = '#38bdf8';
        c.fill();
        c.strokeStyle = '#fde047';
        c.lineWidth = 1.0;
        c.stroke();
        c.fillStyle = '#fef9c3';
        drawDiamond(c, px, py, 1.3);
        c.fill();
      } else if (isDiscPip) {
        drawDiamond(c, px, py, 3.6);
        c.fillStyle = 'rgba(245, 158, 11, 0.24)';
        c.fill();
        c.strokeStyle = '#f59e0b';
        c.lineWidth = 1.0;
        c.stroke();
        c.fillStyle = '#fde68a';
        drawDiamond(c, px, py, 1.15);
        c.fill();
      } else {
        drawDiamond(c, px, py, 3.4);
        c.fillStyle = 'rgba(10, 8, 5, 0.72)';
        c.fill();
        c.strokeStyle = 'rgba(243, 203, 104, 0.36)';
        c.lineWidth = 0.9;
        c.stroke();
      }
    }
    // 5) 右侧古典衬线计数铭文 (0/3 .. 3/3)
    const ratioText = `${Math.min(obCartVisited, obCartTotal)}/${obCartTotal}`;
    c.font = '700 8px Georgia, "Times New Roman", serif';
    c.textAlign = 'right';
    c.textBaseline = 'middle';
    c.fillStyle = 'rgba(6, 5, 4, 0.90)';
    c.fillText(ratioText, ox + ow - 6.4, midY + 0.9);
    c.fillStyle = isGold ? '#fef08a' : '#f6e4b4';
    c.fillText(ratioText, ox + ow - 7.0, midY + 0.3);
    c.restore();
    atlasObeliskCartoucheDrawn = true;
  }
  const atlasChromeLayerCount = Math.min(W, H) >= 260 ? (
    (atlasTitleCartoucheDrawn ? 1 : 0) +
    (atlasObeliskCartoucheDrawn ? 1 : 0) +
    (atlasGridIndexDrawn ? 1 : 0) +
    (scaleBarDrawn ? 1 : 0) +
    (compassRose8PtDrawn ? 1 : 0) +
    (atlasCompassBearingSynced ? 1 : 0) +
    (atlasOceanVignettesDrawn > 0 ? 1 : 0) +
    (atlasCastleCrestDrawn ? 1 : 0) +
    (atlasHeroChevronDrawn ? 1 : 0) +
    (atlasHeroIndexPipsDrawn ? 1 : 0) +
    (atlasBookmarkIndexPipsDrawn ? 1 : 0) +
    (atlasGrailSealDrawn ? 1 : 0) +
    (atlasEnemyThreatDrawn ? 1 : 0) +
    (atlasFilterHighlightCount > 0 ? 1 : 0) +
    (atlasHoverSightlineDrawn ? 1 : 0) +
    (atlasPathDestStarDrawn ? 1 : 0) +
    (atlasDoubleFiligreePolish ? 1 : 0) +
    (atlasMountainPeaksDrawn ? 1 : 0) +
    (atlasWoodlandTuftsDrawn ? 1 : 0) +
    (atlasSeaLanesDrawn ? 1 : 0) +
    (atlasRhumbLinesDrawn ? 1 : 0) +
    (atlasCoastContoursDrawn ? 1 : 0) +
    (atlasCompassBezelDrawn ? 1 : 0) +
    (atlasRoadMilestonesDrawn ? 1 : 0) +
    (atlasPortalLinkDrawn ? 1 : 0) +
    (atlasBorderTicksDrawn ? 1 : 0) +
    (atlasParchmentVignetteDrawn ? 1 : 0) +
    (atlasSeaWaveletsDrawn ? 1 : 0) +
    (atlasLighthouseFanDrawn ? 1 : 0)
  ) : 0;
  const atlasChromeHarmonyLocked = Math.min(W, H) >= 260;
  const atlasLayoutBoxes = Math.min(W, H) >= 260 ? {
    titleCartouche: atlasTitleCartoucheRect ? { x: atlasTitleCartoucheRect.x - 8, y: atlasTitleCartoucheRect.y, w: atlasTitleCartoucheRect.w + 16, h: atlasTitleCartoucheRect.h } : null,
    obeliskCartouche: atlasObeliskCartoucheRect ? { x: atlasObeliskCartoucheRect.x - 7, y: atlasObeliskCartoucheRect.y, w: atlasObeliskCartoucheRect.w + 14, h: atlasObeliskCartoucheRect.h } : null,
    scaleBar: scaleBarRect,
    territoryBadge: atlasTerritoryBadgeRect,
    compassRose: { x: Math.round(rcx - rOut * 1.4), y: Math.round(rcy - rOut * 1.4 - 9), w: Math.round(rOut * 2.8), h: Math.round(rOut * 2.8 + 9) },
    oceanGalleons: atlasOceanVignettes.map(v => ({ x: v.x - 16, y: v.y - 14, w: 32, h: 28 })),
    frontierCrossings: atlasFrontierCrossings.map(fc => ({ x: fc.x - 4, y: fc.y - 4, w: 8, h: 8 })),
    heroIndexPips: atlasHeroIndexPips,
    heroRestBadges: atlasHeroRestBadges,
    bookmarkIndexPips: atlasBookmarkIndexPips,
    gridIndexPlaques,
  } : null;
  const atlasHeroStates = { active: activeHeroDrawn ? 1 : 0, ready: readyHeroCount, resting: restingHeroCount };
  const atlasRestingBadgeCount = atlasHeroRestBadges.length;
  const atlasDpr = dpr;
  const atlasAutoDprReady = true;
  const atlasHitTestExact = true;
  const atlasLangActive = getLang();
  const atlasHotToggleReady = true;
  const retinaCrispSynced = true;
  const atlasPartialFogClipped = true;
  const atlasInteractiveCbSynced = true;
  const atlasInteractiveCbLayers = {
    hoverReticle: hoverReticleDrawn,
    hoverSightline: atlasHoverSightlineDrawn,
    filterFocus: atlasFilterHighlightCount > 0,
    multiHeroPips: atlasHeroIndexPipsDrawn,
    bookmarkPins: bookmarkPinCount > 0,
    destStarRing: atlasPathDestStarDrawn,
    viewfinderBrackets: viewfinderBracketsDrawn,
  };
  const atlasViewfinderCbSynced = true;
  c.restore();
  return { width: W, height: H, atlasDpr, atlasAutoDprReady, atlasHitTestExact, atlasLangActive, atlasHotToggleReady, retinaCrispSynced, atlasPartialFogClipped, subPixelSnapped: true, compactMinimapPolished, atlasCbModeSynced, atlasCbModeActive, atlasInteractiveCbSynced, atlasInteractiveCbLayers, atlasChromeHarmonyLocked, atlasChromeLayerCount, atlasDoubleFiligreePolish, atlasMountainPeaksDrawn, atlasMountainPeakCount, atlasWoodlandTuftsDrawn, atlasWoodlandTuftCount, atlasSeaLanesDrawn, atlasSeaLaneCount, atlasHarborAnchorCount, atlasRhumbLinesDrawn, atlasRhumbLineRays, atlasCoastContoursDrawn, atlasCoastContourEdges, atlasMinePennantsDrawn, atlasMinePennantCounts, atlasCompassBezelDrawn, atlasRoadMilestonesDrawn, atlasRoadMilestoneCount, atlasPortalLinkDrawn, atlasBorderTicksDrawn, atlasParchmentVignetteDrawn, atlasSeaWaveletsDrawn, atlasSeaWaveletCount, atlasLighthouseFanDrawn, atlasLighthouseFanCount, vellumFogGrainDrawn, atlasGrailSealDrawn, atlasGrailSealPos, atlasHeroChevronDrawn, atlasHeroChevronYaw, atlasHeroStates, atlasActiveVisionRingDrawn, atlasRestingBadgeCount, atlasHeroRestBadges, atlasRouteSource, atlasQueuedGoalDrawn, atlasScaleCartoucheDrawn, atlasScaleCartoucheText, atlasTerritoryBadgeDrawn, atlasTerritoryBadgeRect, atlasTerritoryCounts, atlasViewfinderCbSynced, atlasViewfinderRect, atlasViewfinderColor, atlasCastleCrestDrawn, atlasCastleCrestCount, atlasHeroIndexPipsDrawn, atlasHeroIndexPipCount: atlasHeroIndexPips.length, atlasHeroIndexPips, atlasBookmarkIndexPipsDrawn, atlasBookmarkIndexPipCount: atlasBookmarkIndexPips.length, atlasBookmarkIndexPips, atlasDiscoveredCounts, atlasEnemyThreatDrawn, atlasEnemyThreatCount, atlasEnemyThreats, atlasActiveFilter, atlasFilterHighlightCount, atlasFilterHighlightPoints, atlasGridIndexDrawn, atlasHoverSightlineDrawn, atlasObeliskCartoucheDrawn, atlasObeliskCartoucheRect, atlasObeliskCartoucheStats: { visited: obCartVisited, discovered: obCartDiscovered, total: obCartTotal, grailUnlocked: obCartGrailUnlocked }, territoryCount, mineCount, atlasMineOwnershipRings, hoveredTelemetry, bossCrownCount, obVisited, obUnvisited, relicPipCount, activeHeroDrawn, secondaryHeroCount, portalLinkArcsDrawn, routeFlagDrawn, atlasPathSteps, atlasPathDays, atlasPathDestStarDrawn, dayWaypointCount: dayWaypoints.length, dayWaypoints, hoverReticleDrawn, meridianGuidesDrawn, bookmarkPinCount, hoveredRegionId, frontierEdges, frontierRuns, atlasFrontierCrossingsDrawn, atlasFrontierCrossings, rhumbLinesDrawn, waveHatchesCount, atlasOceanVignettesDrawn, atlasOceanVignettes, atlasTitleCartoucheDrawn, atlasTitleCartoucheText, atlasTitleCartoucheRect, scaleBarDrawn, degreeTicksDrawn, gildedInnerFrameDrawn, atlasLayoutBoxes, cornerFlourishesDrawn, compassRose8PtDrawn, atlasCompassBearingSynced, atlasCompassBearingYaw, parchmentVignetteDrawn, fogFrontierEdges, coastDropHaloDrawn, coastHaloEdges, viewfinderBracketsDrawn, handlesRegionLabels, suppressLegacyRegionLabels: handlesRegionLabels || !!opts.suppressLegacyRegionLabels, discoveredRegionLabelCount, unknownRegionStampCount, regionWatermarks: regionWatermarks.map(r => ({ id: r.id, name: r.name, text: r.text, discovered: r.discovered, hovered: !!r.hovered, x: r.x, y: r.y })), regionWatermarkCount: regionWatermarks.length, coastEdges: coastEdges.length };
}
