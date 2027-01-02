// ================= Steam 级 DOM UI 管理 =================
import * as THREE from 'three';
import { UNITS, RECRUITABLE, RECRUITABLE2, UPGRADE_BASE, BARRACKS_COST, SPELLS, SKILLS, MINES } from './config.js';
import { DIFF, DIFFICULTIES, getDifficultyKey } from './difficulty.js';
import { projectToScreen } from './utils.js';
import { icon } from './icons.js';
import { heroPortrait, unitBadge } from './portraits.js';
import { renderTownPanorama } from './town_view.js';
import {
  HERO_CLASSES, TAVERN_HEROES, UNIT_TRAITS, SPELL_META, ADVENTURE_SPELLS, TOWN_BUILDINGS,
  WAR_MACHINES, ARTIFACTS_FULL, ARTIFACT_SETS, LANDMARKS, MERCENARY_POOL, SCENARIOS, MUTATORS, FORMATIONS, SKILL_META, ACHIEVEMENTS,
} from './content.js';
import { getProfile, isUnlocked, achievementProgress, getCommanderRank } from './achievements.js';
import { playRichSfx, playUiSfx, stopCastleMusic } from './audio_ex.js';
import {
  getLang, setLang, applyStaticI18n, formatHotkeyLabelHtml, t as i18nT, tForLang,
  unitName, spellName, spellDesc, advSpellName, advSpellDesc,
  buildingName, buildingDesc, landmarkName, landmarkDesc,
  artifactName, artifactDesc, artifactSetName, artifactSetDesc,
  mineName, resName, rarityLabel, schoolLabel, rankTitle,
  heroShortName, traitName, traitDesc, battleStatusInfo, combatNoteLabel, battleTitleLabel,
  heroClassCodexInfo, tavernHeroCodexInfo, campaignChapterInfo, campaignBonusInfo,
  achievementName, achievementDesc, arenaDailyModInfo, arenaWaveTitle, arenaDraftChoiceInfo,
  skillName, skillDesc, skillPerkTitle, skillPerkDesc,
  weekEventName, weekEventDesc, warMachineName, warMachineDesc,
  formationName, formationDesc, enemyNameLabel, campaignChapterTitle,
  battleTerrainLabel, battleSetTagLabel, catapultModeEn,
  battleQuoteLabel, localizeRuntimeText, localizeBattleLogText,
  skirmishThemeLabel, skirmishPresetLabel, kingdomEventInfo, normalizeSkillKey,
} from './i18n.js';
import { CAMPAIGN_CHAPTERS, loadCampaign, resetCampaign } from './campaign.js';
import { loadArenaRecord, getArenaWave, loadArenaRun, SKIRMISH_PRESETS, SKIRMISH_THEMES, getDailyArenaModifier } from './arena.js';
import { getRegionAt } from './regions.js';

const $ = id => document.getElementById(id);
const fmtMove = (v) => {
  const r = Math.round(Number(v || 0) * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};
const escHtmlUi = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const PHASE19_CSS_CLS = new Set(['engage', 'chase', 'defend', 'raid', 'standby', 'hold', 'patrol']);
const PHASE19_MINE_ZH_FB = { gold: '金矿', sawmill: '伐木场', ore: '矿石坑' };
const PHASE19_MINE_EN_FB = { '金矿': 'Gold Mine', '黄金矿': 'Gold Mine', '伐木场': 'Sawmill', '锯木厂': 'Sawmill', '矿石坑': 'Ore Pit', '矿石场': 'Ore Pit', '矿坑': 'Ore Pit', '铁矿': 'Ore Pit', '矿场': 'Mine' };
const resolveEnemyCssCls = (fc) => {
  const raw = fc?.cssCls || (fc?.state === 'raid_mine' ? 'raid' : fc?.state);
  return PHASE19_CSS_CLS.has(raw) ? raw : 'patrol';
};
const resolveForecastMineLabel = (fc) => {
  const mk = fc?.mineKind || '';
  const raw = String(fc?.mineName || '').trim();
  if (getLang() === 'en') {
    const m = mineName(mk, raw || 'Mine');
    if (!/[\u4e00-\u9fff]/.test(m)) return m;
    return PHASE19_MINE_EN_FB[m] || 'Mine';
  }
  if (raw && /[\u4e00-\u9fff]/.test(raw)) return raw;
  return PHASE19_MINE_ZH_FB[mk] || raw || '矿场';
};
const formatEnemyForecastText = (fc) => {
  const st = fc?.state;
  const n = String(Math.max(1, Number(fc?.etaTurns) || 1));
  if (st === 'engage') return i18nT('enemy.intent.engage', '⚔ 下回合可接战');
  if (st === 'hold') return i18nT('enemy.intent.hold', '🛡 暂缓进攻');
  if (st === 'chase') return i18nT('enemy.intent.chase', '⚔ 追击中 · 约 {n} 回合接战').replace('{n}', n);
  if (st === 'defend') return i18nT('enemy.intent.defend', '🛡 回防要塞 · 约 {n} 回合').replace('{n}', n);
  if (st === 'raid_mine') {
    const mLbl = resolveForecastMineLabel(fc);
    return Number(fc?.etaTurns) === 1
      ? i18nT('enemy.intent.raid1', '⛏ 下回合劫掠【{mine}】').replace('{mine}', mLbl)
      : i18nT('enemy.intent.raidN', '⛏ 劫掠【{mine}】· 约 {n} 回合').replace('{mine}', mLbl).replace('{n}', n);
  }
  if (st === 'standby') return i18nT('enemy.intent.standby', '⏳ 新援待命（下回合解除）');
  return i18nT('enemy.intent.patrol', '🧭 巡逻游荡');
};
const formatEnemyShortLabel = (fc) => {
  const st = fc?.state;
  const n = String(Math.max(1, Number(fc?.etaTurns) || 1));
  if (st === 'engage') return i18nT('enemy.short.engage', '下回合接战');
  if (st === 'chase') return i18nT('enemy.short.chase', '追击 {n} 回合').replace('{n}', n);
  if (st === 'defend') return i18nT('enemy.short.defend', '回防 {n} 回合').replace('{n}', n);
  if (st === 'raid_mine') {
    const mLbl = resolveForecastMineLabel(fc);
    return Number(fc?.etaTurns) === 1
      ? i18nT('enemy.short.raid1', '下回合劫{mine}').replace('{mine}', mLbl)
      : i18nT('enemy.short.raidN', '劫{mine} {n}回合').replace('{mine}', mLbl).replace('{n}', n);
  }
  if (st === 'standby') return i18nT('enemy.short.standby', '新援待命');
  if (st === 'hold') return i18nT('enemy.short.hold', '暂缓进攻');
  return i18nT('enemy.short.patrol', '巡逻');
};
const formatEnemyQtLabel = (fc, dispName) => {
  const st = fc?.state;
  const n = String(Math.max(1, Number(fc?.etaTurns) || 1));
  if (st === 'engage') return i18nT('qt.enemy.engage', '敌将：{name} · 下回合接战').replace('{name}', dispName);
  if (st === 'raid_mine') {
    const mLbl = resolveForecastMineLabel(fc);
    return Number(fc?.etaTurns) === 1
      ? i18nT('qt.enemy.raid1', '护矿：{name} · 下回合劫{mine}').replace('{name}', dispName).replace('{mine}', mLbl)
      : i18nT('qt.enemy.raidN', '护矿：{name} · {n}回合劫{mine}').replace('{name}', dispName).replace('{n}', n).replace('{mine}', mLbl);
  }
  if (st === 'defend') return i18nT('qt.enemy.defend', '敌将：{name} · {n}回合回防').replace('{name}', dispName).replace('{n}', n);
  if (st === 'chase') return i18nT('qt.enemy.chase', '敌将：{name} · {n}回合追击').replace('{name}', dispName).replace('{n}', n);
  if (st === 'standby') return i18nT('qt.enemy.standby', '敌将：{name} · 新援待命').replace('{name}', dispName);
  if (st === 'hold') return i18nT('qt.enemy.hold', '敌将：{name} · 暂缓进攻').replace('{name}', dispName);
  return i18nT('qt.enemy.patrol', '敌将：{name} · 巡逻中').replace('{name}', dispName);
};
export function isReducedMotion() {
  try {
    return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  } catch (e) {
    return false;
  }
}
const restoreEndTurnBtn = (endBtn, clearEmphasis = false) => {
  if (!endBtn) return;
  const hadIncome = !!endBtn.classList?.contains('has-endturn-income') || endBtn.dataset?.incomeGold !== undefined;
  if (clearEmphasis) {
    endBtn.classList?.remove('btn-primary', 'btn-endturn-ready', 'pulse-ready', 'has-endturn-income');
  } else {
    endBtn.classList?.remove('has-endturn-income');
  }
  if (endBtn.dataset) delete endBtn.dataset.incomeGold;
  if (hadIncome) {
    endBtn.innerHTML = formatHotkeyLabelHtml(i18nT('top.endturn', '结束回合 (空格)'), { cls: 'et-hk hk-hint' });
  }
};
const RES_NAME = { gold: '金币', wood: '木材', ore: '矿石' };
const RARITY_LABEL = { common: '精良', rare: '稀有', epic: '史诗', legendary: '传说' };
const SCHOOL_NAME = { fire: '火系', water: '水系', air: '气系', earth: '土系' };
const calcArmyPower = (arr = []) => arr.reduce((s, a) => {
  const u = UNITS[a.type];
  return s + (u ? Math.round(a.count * u.hp * (1 + (u.atk + u.def) * 0.05)) : 0);
}, 0);

// ---------- Phase 17 军队战力大一统、专长识别、阵型整编、残兵处置与会师集结（纯函数导出） ----------
const SMART_TIER_RANK = {
  angel: 65, dragon: 62,
  champion2: 55, champion: 50,
  swordsman2: 45, swordsman: 40, ghost: 38,
  griffin2: 35, griffin: 30, orc: 28,
  archer2: 25, archer: 20, wolf: 18,
  pikeman2: 15, pikeman: 10, skeleton: 12,
};

const addStackToGarrison = (state, stack) => {
  if (!state || !stack || !stack.type || !UNITS[stack.type]) return;
  const cnt = Math.floor(Number(stack.count) || 0);
  if (cnt <= 0) return;
  state.garrison = Array.isArray(state.garrison) ? state.garrison : [];
  const ex = state.garrison.find(g => g && g.type === stack.type);
  if (ex) ex.count = (Number(ex.count) || 0) + cnt;
  else state.garrison.push({ type: stack.type, count: cnt });
};

/** 与 main.js:armyPower 100% 同源的单栈原始战力（未取整） */
export function evalStackPowerRaw(s) {
  if (!s || !s.type) return 0;
  const u = UNITS[s.type];
  const cnt = Number(s.count) || 0;
  if (!u || cnt <= 0) return 0;
  const per = u.hp * 0.65 + (u.dmg[0] + u.dmg[1]) * 1.9 + u.atk * 2.2 + u.def * 1.6;
  return cnt * per * (u.shots ? 1.25 : 1) * (u.fly ? 1.15 : 1);
}

export function evalStackPower(s) {
  return Math.round(evalStackPowerRaw(s));
}

export function evalArmyPower(stacks = []) {
  if (!Array.isArray(stacks) || !stacks.length) return 0;
  let sum = 0;
  for (const s of stacks) sum += evalStackPowerRaw(s);
  return Math.round(sum);
}

/** 仅读取 HERO_CLASSES[classId].unitBonus.types 与 TAVERN_HEROES / hero.passive 的真实战斗专长集合 */
export function getHeroCombatSpecialtySet(hero) {
  const out = new Set();
  if (!hero || typeof hero !== 'object') return out;
  const clsTypes = hero.classId ? HERO_CLASSES[hero.classId]?.unitBonus?.types : null;
  if (Array.isArray(clsTypes)) {
    for (const tp of clsTypes) if (tp && UNITS[tp]) out.add(tp);
  }
  const th = hero.id ? TAVERN_HEROES.find(x => x.id === hero.id) : null;
  const passive = hero.passive || th?.passive || null;
  if (passive) {
    if ((Number(passive.griffinDmg) || 0) > 0) {
      if (UNITS.griffin) out.add('griffin');
      if (UNITS.griffin2) out.add('griffin2');
    }
    if ((Number(passive.rangedBonus) || 0) > 0) {
      for (const [k, u] of Object.entries(UNITS)) {
        if (u?.shots > 0) out.add(k);
      }
    }
  }
  return out;
}

/** 阵型感知一键整编：合并同名栈 + 按远程/突击战力比自动择阵 + 槽位安全排序 */
export function planSmartArmyOrder(army, hero = null, opts = {}) {
  const prevFormation = (hero?.formation && FORMATIONS[hero.formation]) ? hero.formation : 'balanced';
  if (!Array.isArray(army) || !army.length) {
    return { army: [], formation: prevFormation, prevFormation, changedFormation: false, mergedCount: 0, rangedRatio: 0, assaultRatio: 0, power: 0 };
  }
  const merged = new Map();
  let validInCount = 0;
  for (const a of army) {
    if (!a || !a.type || !UNITS[a.type]) continue;
    const cnt = Math.floor(Number(a.count) || 0);
    if (cnt <= 0) continue;
    validInCount++;
    merged.set(a.type, (merged.get(a.type) || 0) + cnt);
  }
  const list = [...merged.entries()].map(([type, count]) => ({ type, count }));
  const mergedCount = Math.max(0, validInCount - list.length);
  if (!list.length) {
    return { army: [], formation: prevFormation, prevFormation, changedFormation: false, mergedCount: 0, rangedRatio: 0, assaultRatio: 0, power: 0 };
  }
  const isRanged = (tp) => (UNITS[tp]?.shots || 0) > 0;
  const isAssault = (tp) => tp === 'champion' || tp === 'champion2' || !!UNITS[tp]?.fly;
  let totalRaw = 0, rangedRaw = 0, assaultRaw = 0;
  for (const s of list) {
    const r = evalStackPowerRaw(s);
    totalRaw += r;
    if (isRanged(s.type)) rangedRaw += r;
    if (isAssault(s.type)) assaultRaw += r;
  }
  const rangedRatio = totalRaw > 0 ? rangedRaw / totalRaw : 0;
  const assaultRatio = totalRaw > 0 ? assaultRaw / totalRaw : 0;
  let formation = prevFormation;
  if (!opts?.keepFormation) {
    if (rangedRatio >= 0.35) formation = 'box';
    else if (rangedRatio < 0.20 && assaultRatio >= 0.45) formation = 'vanguard';
    else formation = 'balanced';
  }
  const tierDiff = (a, b) => (SMART_TIER_RANK[b.type] || 0) - (SMART_TIER_RANK[a.type] || 0);
  const pwrDiff = (a, b) => evalStackPowerRaw(b) - evalStackPowerRaw(a);
  const specSet = getHeroCombatSpecialtySet(hero);
  const ordered = [...list].sort((a, b) => {
    const ra = isRanged(a.type), rb = isRanged(b.type);
    const aa = isAssault(a.type), ab = isAssault(b.type);
    if (formation === 'box') {
      const grp = (r, as) => (r ? 0 : (as ? 2 : 1));
      const gd = grp(ra, aa) - grp(rb, ab);
      if (gd !== 0) return gd;
      if (!ra && !aa) {
        const hpA = a.count * (UNITS[a.type]?.hp || 0);
        const hpB = b.count * (UNITS[b.type]?.hp || 0);
        if (hpB !== hpA) return hpB - hpA;
      }
      return pwrDiff(a, b) || tierDiff(a, b);
    }
    if (formation === 'vanguard') {
      const grp = (r, as) => (r ? 2 : (as ? 0 : 1));
      const gd = grp(ra, aa) - grp(rb, ab);
      if (gd !== 0) return gd;
      return pwrDiff(a, b) || tierDiff(a, b);
    }
    const sa = specSet.has(a.type) ? 1 : 0;
    const sb = specSet.has(b.type) ? 1 : 0;
    const scA = evalStackPowerRaw(a) * (sa ? 1.25 : 1);
    const scB = evalStackPowerRaw(b) * (sb ? 1.25 : 1);
    return (scB - scA) || (sb - sa) || pwrDiff(a, b) || tierDiff(a, b);
  });
  return {
    army: ordered,
    formation,
    prevFormation,
    changedFormation: formation !== prevFormation,
    mergedCount,
    rangedRatio,
    assaultRatio,
    power: evalArmyPower(ordered),
  };
}

/** 识别拖累槽位的残兵栈（最弱优先排序；永不标记 angel 与最高战力主栈） */
export function findRemnantStacks(army = [], opts = {}) {
  if (!Array.isArray(army) || army.length < 2) return [];
  const raws = army.map(a => evalStackPowerRaw(a));
  const rawSum = raws.reduce((s, r) => s + r, 0);
  if (rawSum <= 0) return [];
  let maxIdx = 0;
  for (let i = 1; i < raws.length; i++) {
    if (raws[i] > raws[maxIdx]) maxIdx = i;
  }
  const ownedTypes = new Set(army.map(a => a?.type).filter(Boolean));
  const barracksUpgraded = !!opts?.barracksUpgraded;
  const out = [];
  for (let idx = 0; idx < army.length; idx++) {
    const a = army[idx];
    if (!a || !a.type || !UNITS[a.type] || a.type === 'angel' || idx === maxIdx) continue;
    const raw = raws[idx];
    const power = Math.round(raw);
    const ratio = raw / Math.max(1, rawSum);
    const pct = Math.round(ratio * 100);
    const count = Number(a.count) || 0;
    let reason = '';
    if (barracksUpgraded && BASE_TO_UPGRADE[a.type] && ownedTypes.has(BASE_TO_UPGRADE[a.type])) {
      reason = 'obsolete';
    } else if (ratio < 0.06 && (count <= 5 || power < 90)) {
      reason = 'tiny';
    } else if (army.length >= 6 && (a.type === 'wolf' || a.type === 'skeleton' || a.type === 'orc') && ratio < 0.10) {
      reason = 'fodder';
    }
    if (reason) out.push({ idx, type: a.type, count, power, pct, reason });
  }
  out.sort((a, b) => a.power - b.power || a.count - b.count || a.idx - b.idx);
  return out;
}

/** 满编 7/7 招募时判定是否存在可自动腾退的弱栈 */
export function findEvictableWeakStack(army = [], newStack = null) {
  if (!Array.isArray(army) || army.length < 7 || !newStack || !newStack.type || !UNITS[newStack.type]) return null;
  if ((Number(newStack.count) || 0) <= 0) return null;
  if (army.some(a => a?.type === newStack.type)) return null;
  const raws = army.map(a => evalStackPowerRaw(a));
  const rawSum = raws.reduce((s, r) => s + r, 0);
  if (rawSum <= 0) return null;
  let weakIdx = -1;
  for (let i = 0; i < army.length; i++) {
    const a = army[i];
    if (!a || !a.type || a.type === 'angel') continue;
    if (weakIdx < 0 || raws[i] < raws[weakIdx] || (raws[i] === raws[weakIdx] && (Number(a.count) || 0) < (Number(army[weakIdx].count) || 0))) {
      weakIdx = i;
    }
  }
  if (weakIdx < 0) return null;
  const weakRaw = raws[weakIdx];
  const newRaw = evalStackPowerRaw(newStack);
  if (!(newRaw > weakRaw && weakRaw / Math.max(1, rawSum) < 0.12)) return null;
  return {
    idx: weakIdx,
    stack: army[weakIdx],
    power: Math.round(weakRaw),
    pct: Math.round((weakRaw / Math.max(1, rawSum)) * 100),
  };
}

/** 会师一键主力集结：跨双英雄合并去重，副将保留最弱护卫栈，主将获前 7 强栈并按智能阵型整编 */
export function planHeroRally(mainHero, subHero) {
  const beforePower = evalArmyPower(mainHero?.army || []);
  const prevForm = (mainHero?.formation && FORMATIONS[mainHero.formation]) ? mainHero.formation : 'balanced';
  const merged = new Map();
  for (const src of [mainHero?.army || [], subHero?.army || []]) {
    for (const a of src) {
      if (!a || !a.type || !UNITS[a.type]) continue;
      const cnt = Math.floor(Number(a.count) || 0);
      if (cnt <= 0) continue;
      merged.set(a.type, (merged.get(a.type) || 0) + cnt);
    }
  }
  const pool = [...merged.entries()].map(([type, count]) => ({ type, count }));
  if (!pool.length) {
    return { ok: false, reason: 'empty', mainArmy: [], subArmy: [], mainFormation: prevForm, beforePower, afterPower: beforePower };
  }
  if (pool.length === 1) {
    const only = pool[0];
    if (only.count < 2) {
      return { ok: false, reason: 'single_unit', mainArmy: [], subArmy: [], mainFormation: prevForm, beforePower, afterPower: beforePower };
    }
    const mainOrd = planSmartArmyOrder([{ type: only.type, count: only.count - 1 }], mainHero);
    return {
      ok: true,
      mainArmy: mainOrd.army,
      subArmy: [{ type: only.type, count: 1 }],
      mainFormation: mainOrd.formation,
      beforePower,
      afterPower: evalArmyPower(mainOrd.army),
    };
  }
  pool.sort((a, b) => evalStackPowerRaw(b) - evalStackPowerRaw(a) || ((SMART_TIER_RANK[b.type] || 0) - (SMART_TIER_RANK[a.type] || 0)));
  const escort = pool[pool.length - 1];
  const takeN = Math.min(7, pool.length - 1);
  const mainRaw = pool.slice(0, takeN);
  const subArmy = [...pool.slice(takeN, pool.length - 1), escort];
  const mainOrd = planSmartArmyOrder(mainRaw, mainHero);
  return {
    ok: true,
    mainArmy: mainOrd.army,
    subArmy,
    mainFormation: mainOrd.formation,
    beforePower,
    afterPower: evalArmyPower(mainOrd.army),
  };
}

/** 显式选择调兵候选索引（优先最弱残兵，其次最弱非天使栈） */
export function pickTransferCandidateIndex(srcArmy = [], targetArmy = [], opts = {}) {
  if (!Array.isArray(srcArmy) || srcArmy.length <= 1) return -1;
  const tgtArr = Array.isArray(targetArmy) ? targetArmy : [];
  const eligible = [];
  for (let i = 0; i < srcArmy.length; i++) {
    const a = srcArmy[i];
    if (!a || !a.type || !UNITS[a.type] || (Number(a.count) || 0) <= 0) continue;
    if (tgtArr.some(x => x?.type === a.type) || tgtArr.length < 7) eligible.push(i);
  }
  if (!eligible.length) return -1;
  const eligSet = new Set(eligible);
  const remnants = findRemnantStacks(srcArmy, opts);
  for (const r of remnants) {
    if (eligSet.has(r.idx)) return r.idx;
  }
  const byWeak = (a, b) => evalStackPowerRaw(srcArmy[a]) - evalStackPowerRaw(srcArmy[b])
    || ((Number(srcArmy[a].count) || 0) - (Number(srcArmy[b].count) || 0))
    || (a - b);
  const nonAngel = eligible.filter(i => srcArmy[i].type !== 'angel');
  if (nonAngel.length) return nonAngel.sort(byWeak)[0];
  return eligible.sort(byWeak)[0];
}

// ---------- Phase 4 城镇决策简练：纯函数导出（无副作用，可供 main.js 与单测复用） ----------
const BASE_TO_UPGRADE = Object.fromEntries(Object.entries(UPGRADE_BASE).map(([up, base]) => [base, up]));
const CLASS_SPECIALTY_MAP = {
  paladin:  { base: ['pikeman', 'swordsman'], up: ['pikeman2', 'swordsman2'] },
  ranger:   { base: ['archer'],               up: ['archer2'] },
  warlord:  { base: ['griffin', 'champion'],  up: ['griffin2', 'champion2'] },
  archmage: { base: ['archer', 'pikeman'],    up: ['archer2', 'pikeman2'] },
};
const CLASS_BUILD_PRIORITY = {
  archmage: ['grail_shrine', 'city_hall', 'mage_guild_2', 'tavern', 'citadel', 'mage_guild_3', 'marketplace', 'blacksmith', 'stables_town', 'castle_keep', 'capitol'],
  ranger:   ['grail_shrine', 'barracks', 'citadel', 'city_hall', 'tavern', 'mage_guild_2', 'blacksmith', 'marketplace', 'stables_town', 'castle_keep', 'mage_guild_3', 'capitol'],
  warlord:  ['grail_shrine', 'barracks', 'citadel', 'city_hall', 'tavern', 'mage_guild_2', 'blacksmith', 'marketplace', 'stables_town', 'castle_keep', 'mage_guild_3', 'capitol'],
  paladin:  ['grail_shrine', 'city_hall', 'tavern', 'citadel', 'mage_guild_2', 'blacksmith', 'marketplace', 'stables_town', 'castle_keep', 'mage_guild_3', 'capitol'],
};

const isQueueItemBuilt = (state, id) => (
  id === 'barracks' ? !!state?.barracksUpgraded : !!state?.buildings?.[id]
);

export function effectiveUnitCostFor(state, type) {
  const bld = state?.buildings || {};
  const base = UNITS[type]?.cost || {};
  const out = { ...base };
  if (bld.stables_town && (type === 'champion' || type === 'champion2') && out.gold) {
    out.gold = Math.round(out.gold * 0.9);
  }
  if (state?.weekEvent?.id === 'griffin' && (type === 'griffin' || type === 'griffin2') && out.gold) {
    out.gold = Math.round(out.gold * 0.8);
  }
  const capDisc = Math.min(0.10, (state?.capturedCastles || 0) * 0.05);
  if (capDisc > 0 && out.gold) {
    out.gold = Math.max(10, Math.round(out.gold * (1 - capDisc)));
  }
  return out;
}

export function getHeroSpecialtyInfo(state) {
  const hero = state?.hero || state?.heroes?.[state?.activeHeroIdx || 0] || {};
  const rawClass = hero.classId || state?.heroClass || 'paladin';
  const classId = Object.prototype.hasOwnProperty.call(CLASS_SPECIALTY_MAP, rawClass) ? rawClass : 'paladin';
  const upgraded = !!state?.barracksUpgraded;
  const specDef = CLASS_SPECIALTY_MAP[classId];
  const recommendedTypes = [...(upgraded ? specDef.up : specDef.base)];
  const allSpecialtyTypes = [...specDef.base, ...specDef.up];
  const allSet = new Set(allSpecialtyTypes);
  const bonusFor = (type, en = getLang() === 'en') => {
    if (!allSet.has(type)) return '';
    if (classId === 'archmage') return en ? '0 Wood/Ore' : '0木0矿护法';
    if (classId === 'paladin') return en ? 'ATK/DEF +1' : '攻防 +1';
    if (classId === 'ranger') {
      const extraPct = Math.round((Number(hero.passive?.rangedBonus) || 0) * 100);
      if (extraPct > 0) return en ? `Ranged +20%·+${extraPct}%` : `远伤 +20%·副将+${extraPct}%`;
      return en ? 'Ranged +20%' : '远伤 +20%';
    }
    if (classId === 'warlord') {
      const isGriffin = type === 'griffin' || type === 'griffin2';
      const extraPct = isGriffin ? Math.round((Number(hero.passive?.griffinDmg) || 0) * 100) : 0;
      if (extraPct > 0) return en ? `DMG +15%·Griffin+${extraPct}%` : `伤害 +15%·狮鹫+${extraPct}%`;
      return en ? 'DMG +15%' : '伤害 +15%';
    }
    return '';
  };
  return {
    classId,
    heroId: hero.id || 'main',
    recommendedTypes,
    allSpecialtyTypes,
    isArchmage: classId === 'archmage',
    bonusFor,
  };
}

export function getClassBuildPriority(state) {
  const hero = state?.hero || state?.heroes?.[state?.activeHeroIdx || 0] || {};
  const classId = hero.classId || state?.heroClass || 'paladin';
  const list = CLASS_BUILD_PRIORITY[classId] || CLASS_BUILD_PRIORITY.paladin;
  return [...list];
}

export function getQueueItemMeta(id) {
  if (id === 'barracks') {
    return { id: 'barracks', isBarracks: true, name: '升级兵营', icon: 'sword', cost: { ...BARRACKS_COST }, req: [] };
  }
  if (typeof id === 'string' && id !== 'grail_shrine' && Object.prototype.hasOwnProperty.call(TOWN_BUILDINGS, id)) {
    return { ...TOWN_BUILDINGS[id], isBarracks: false };
  }
  return null;
}

export function normalizeBuildQueue(state) {
  const raw = Array.isArray(state?.buildQueue) ? state.buildQueue : [];
  const kept = [];
  const keptSet = new Set();
  for (const id of raw) {
    if (kept.length >= 3) break;
    const meta = getQueueItemMeta(id);
    if (!meta || isQueueItemBuilt(state, id) || keptSet.has(id)) continue;
    const reqsOk = (meta.req || []).every(r => {
      if (r === '__grail__') return !!state?.grailFound;
      return isQueueItemBuilt(state, r) || keptSet.has(r);
    });
    if (!reqsOk) continue;
    kept.push(id);
    keptSet.add(id);
  }
  return kept;
}

export function resolveBuildQueueAddition(state, targetId) {
  const cur = normalizeBuildQueue(state);
  const meta = getQueueItemMeta(targetId);
  if (!meta) return { ok: false, reason: 'invalid', queue: cur, added: [], needSlots: 0, freeSlots: 3 - cur.length };
  if (isQueueItemBuilt(state, targetId)) return { ok: false, reason: 'built', queue: cur, added: [], needSlots: 0, freeSlots: 3 - cur.length };
  if (cur.includes(targetId)) return { ok: false, reason: 'duplicate', queue: cur, added: [], needSlots: 0, freeSlots: 3 - cur.length };
  const visited = new Set();
  const chain = [];
  const visit = (id) => {
    if (visited.has(id)) return true;
    const m = getQueueItemMeta(id);
    if (!m) return false;
    if (isQueueItemBuilt(state, id)) return true;
    visited.add(id);
    for (const r of (m.req || [])) {
      if (r === '__grail__') {
        if (!state?.grailFound) return false;
        continue;
      }
      if (!visit(r)) return false;
    }
    chain.push(id);
    return true;
  };
  if (!visit(targetId)) {
    return { ok: false, reason: 'invalid', queue: cur, added: [], needSlots: 0, freeSlots: 3 - cur.length };
  }
  const curSet = new Set(cur);
  const added = chain.filter(id => !curSet.has(id));
  if (cur.length + added.length > 3) {
    return { ok: false, reason: 'full', queue: cur, added: [], needSlots: added.length, freeSlots: 3 - cur.length };
  }
  return {
    ok: true,
    reason: '',
    queue: [...cur, ...added],
    added,
    needSlots: added.length,
    freeSlots: 3 - cur.length - added.length,
  };
}

export function removeFromBuildQueue(state, targetId) {
  const cur = normalizeBuildQueue(state);
  if (!cur.includes(targetId)) return { queue: cur, removed: [] };
  const kept = [];
  const keptSet = new Set();
  const removed = [];
  for (const id of cur) {
    if (id === targetId) {
      removed.push(id);
      continue;
    }
    const meta = getQueueItemMeta(id);
    const reqsOk = !!meta && (meta.req || []).every(r => {
      if (r === '__grail__') return !!state?.grailFound;
      return isQueueItemBuilt(state, r) || keptSet.has(r);
    });
    if (!reqsOk) {
      removed.push(id);
      continue;
    }
    kept.push(id);
    keptSet.add(id);
  }
  return { queue: kept, removed };
}

export function getBuildQueueHeadInfo(state, dailyIncome) {
  const queue = normalizeBuildQueue(state);
  if (!queue.length) return null;
  const headId = queue[0];
  const meta = getQueueItemMeta(headId);
  if (!meta) return null;
  const res = state?.res || {};
  const cost = meta.cost || {};
  const reqOk = (meta.req || []).every(r => r === '__grail__' ? !!state?.grailFound : !!state?.buildings?.[r]);
  const shortfall = {
    gold: Math.max(0, Math.ceil((Number(cost.gold) || 0) - Math.max(0, Math.floor(Number(res.gold) || 0)))),
    wood: Math.max(0, Math.ceil((Number(cost.wood) || 0) - Math.max(0, Math.floor(Number(res.wood) || 0)))),
    ore:  Math.max(0, Math.ceil((Number(cost.ore) || 0) - Math.max(0, Math.floor(Number(res.ore) || 0)))),
  };
  const canBuildNow = reqOk && shortfall.gold === 0 && shortfall.wood === 0 && shortfall.ore === 0;
  const inc = dailyIncome || {};
  const blockedByMat = (shortfall.wood > 0 && !(Number(inc.wood) > 0)) || (shortfall.ore > 0 && !(Number(inc.ore) > 0));
  let etaDays = 0;
  if (!canBuildNow) {
    for (const k of ['gold', 'wood', 'ore']) {
      if (shortfall[k] > 0) {
        const rate = Number(inc[k]) || 0;
        if (rate <= 0) {
          etaDays = null;
          break;
        }
        etaDays = Math.max(etaDays, Math.ceil(shortfall[k] / rate));
      }
    }
  }
  return { id: headId, meta, reqOk, shortfall, canBuildNow, blockedByMat, etaDays };
}

export function planSmartReinforce(state) {
  const res = {
    gold: Math.max(0, Math.floor(Number(state?.res?.gold) || 0)),
    wood: Math.max(0, Math.floor(Number(state?.res?.wood) || 0)),
    ore:  Math.max(0, Math.floor(Number(state?.res?.ore) || 0)),
  };
  const queue = normalizeBuildQueue(state);
  let avail;
  let reserved;
  let reserveMode;
  let reserveHeadId;
  if (queue.length > 0) {
    const headCost = getQueueItemMeta(queue[0])?.cost || {};
    reserved = {
      gold: Math.max(0, Number(headCost.gold) || 0),
      wood: Math.max(0, Number(headCost.wood) || 0),
      ore:  Math.max(0, Number(headCost.ore) || 0),
    };
    avail = {
      gold: Math.max(0, res.gold - reserved.gold),
      wood: Math.max(0, res.wood - reserved.wood),
      ore:  Math.max(0, res.ore - reserved.ore),
    };
    reserveMode = 'queue';
    reserveHeadId = queue[0];
  } else {
    avail = {
      gold: Math.floor(res.gold * 0.5),
      wood: Math.floor(res.wood * 0.5),
      ore:  Math.floor(res.ore * 0.5),
    };
    reserved = {
      gold: res.gold - avail.gold,
      wood: res.wood - avail.wood,
      ore:  res.ore - avail.ore,
    };
    reserveMode = 'half';
    reserveHeadId = null;
  }

  const upgraded = !!state?.barracksUpgraded;
  const allowedPool = upgraded
    ? [...RECRUITABLE2, ...(state?.buildings?.grail_shrine ? ['angel'] : [])]
    : [...RECRUITABLE];
  const allowedSet = new Set(allowedPool);
  const hero = state?.hero || state?.heroes?.[state?.activeHeroIdx || 0] || { army: [] };
  const army = Array.isArray(hero.army) ? hero.army : [];
  const ownedTypes = new Set(army.map(a => a.type));
  const freeSlots = Math.max(0, 7 - army.length);
  const spec = getHeroSpecialtyInfo(state);
  const specSet = new Set(spec.recommendedTypes);

  const candidates = [];
  const candSet = new Set();
  const pushCandidate = (tp) => {
    if (!allowedSet.has(tp) || candSet.has(tp)) return;
    if (!ownedTypes.has(tp) && freeSlots <= 0) return;
    candSet.add(tp);
    candidates.push(tp);
  };
  for (const tp of spec.recommendedTypes) pushCandidate(tp);
  for (const a of army) {
    let tp = a?.type;
    if (!tp) continue;
    if (upgraded && BASE_TO_UPGRADE[tp]) tp = BASE_TO_UPGRADE[tp];
    pushCandidate(tp);
  }

  const costMap = {};
  for (const tp of candidates) costMap[tp] = effectiveUnitCostFor(state, tp);
  const maxAffWith = (budget, cost) => {
    let m = Infinity;
    for (const [k, v] of Object.entries(cost || {})) {
      if (v > 0) m = Math.min(m, Math.floor((Number(budget[k]) || 0) / v));
    }
    return m === Infinity ? 0 : m;
  };

  const initialAvail = { ...avail };
  const rem = { ...avail };
  const simOwned = new Set(ownedTypes);
  let simFreeSlots = freeSlots;
  const alloc = new Map();

  // Pass 1: 专长加权（专长权重 2，其余 1），单栈上限 25
  const eligiblePass1 = candidates.filter(tp => maxAffWith(initialAvail, costMap[tp]) >= 1);
  const totalWeight = eligiblePass1.reduce((s, tp) => s + (specSet.has(tp) ? 2 : 1), 0);
  if (totalWeight > 0) {
    for (const tp of eligiblePass1) {
      if (!simOwned.has(tp) && simFreeSlots <= 0) continue;
      const w = specSet.has(tp) ? 2 : 1;
      const cost = costMap[tp];
      const shareGold = Math.floor(initialAvail.gold * w / totalWeight);
      const n = Math.min(25, maxAffWith({ gold: Math.min(rem.gold, shareGold), wood: rem.wood, ore: rem.ore }, cost));
      if (n <= 0) continue;
      rem.gold -= (cost.gold || 0) * n;
      rem.wood -= (cost.wood || 0) * n;
      rem.ore  -= (cost.ore || 0) * n;
      alloc.set(tp, (alloc.get(tp) || 0) + n);
      if (!simOwned.has(tp)) { simOwned.add(tp); simFreeSlots--; }
    }
  }

  // Pass 2: 尾款扫荡（专长优先），单栈上限 25
  for (const tp of candidates) {
    if (!simOwned.has(tp) && simFreeSlots <= 0) continue;
    const already = alloc.get(tp) || 0;
    const room = 25 - already;
    if (room <= 0) continue;
    const cost = costMap[tp];
    const n = Math.min(room, maxAffWith(rem, cost));
    if (n <= 0) continue;
    rem.gold -= (cost.gold || 0) * n;
    rem.wood -= (cost.wood || 0) * n;
    rem.ore  -= (cost.ore || 0) * n;
    alloc.set(tp, already + n);
    if (!simOwned.has(tp)) { simOwned.add(tp); simFreeSlots--; }
  }

  const items = [];
  let totalCount = 0;
  let totalPower = 0;
  const spent = { gold: 0, wood: 0, ore: 0 };
  for (const tp of candidates) {
    const count = alloc.get(tp) || 0;
    if (count <= 0) continue;
    const c = costMap[tp];
    const itemCost = {
      gold: (c.gold || 0) * count,
      wood: (c.wood || 0) * count,
      ore:  (c.ore || 0) * count,
    };
    const power = calcArmyPower([{ type: tp, count }]);
    items.push({ type: tp, count, power, cost: itemCost, isSpecialty: specSet.has(tp) });
    totalCount += count;
    totalPower += power;
    spent.gold += itemCost.gold;
    spent.wood += itemCost.wood;
    spent.ore  += itemCost.ore;
  }

  const simAfter = army.map(a => ({ type: a.type, count: Math.max(0, Number(a.count) || 0) }));
  for (const it of items) {
    const ex = simAfter.find(a => a.type === it.type);
    if (ex) ex.count += it.count;
    else simAfter.push({ type: it.type, count: it.count });
  }
  const strategicPower = totalCount > 0 ? Math.max(0, evalArmyPower(simAfter) - evalArmyPower(army)) : 0;

  let reason = '';
  if (totalCount === 0) {
    if (candidates.length === 0) reason = 'army_full';
    else if (reserveMode === 'queue' && avail.gold === 0 && res.gold > 0) reason = 'reserved_for_queue';
    else reason = 'insufficient_resources';
  }
  return {
    items,
    totalCount,
    totalPower,
    strategicPower,
    cost: spent,
    reserved,
    reserveHeadId,
    reserveMode,
    canExecute: totalCount > 0,
    reason,
  };
}

// ---------- Phase 6 新手前10分钟：升级职业核心技能锚定与无偏洗牌（纯函数导出，供单测复用） ----------
export const CLASS_CORE_SKILLS = {
  paladin:  ['offense', 'logistics', 'estates'],
  ranger:   ['logistics', 'luck', 'offense'],
  warlord:  ['offense', 'armorer', 'logistics'],
  archmage: ['wisdom', 'sorcery', 'logistics'],
};

export function fisherYatesShuffle(arr, rng = Math.random) {
  const out = Array.isArray(arr) ? arr.slice() : [...(arr || [])];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickLevelUpSkills(hero, rng = Math.random) {
  const available = Object.entries(SKILLS)
    .filter(([k, s]) => ((hero?.skills?.[k]) || 0) < s.max)
    .map(([k]) => k);
  if (!available.length) return { pickedKeys: [], recKey: null };
  const lv = Math.max(1, Number(hero?.level) || 1);
  if (lv <= 3) {
    const corePool = (CLASS_CORE_SKILLS[hero?.classId] || CLASS_CORE_SKILLS.paladin)
      .filter(k => available.includes(k));
    if (corePool.length) {
      const recKey = fisherYatesShuffle(corePool, rng)[0];
      const rest = fisherYatesShuffle(available.filter(k => k !== recKey), rng);
      return { pickedKeys: [recKey, ...rest].slice(0, 3), recKey };
    }
  }
  return { pickedKeys: fisherYatesShuffle(available, rng).slice(0, 3), recKey: null };
}

// ---------- Phase 14 英雄成长技能选择：纯预览、推荐评分、智慧领悟与汇总文案 ----------
const WISDOM_SPELL_EN = { frost: 'Frost Ring', blind: 'Blind' };
const SKILL_LABEL_ZH = {
  offense: '进攻术', armorer: '防御术', sorcery: '魔力', logistics: '后勤学',
  wisdom: '智慧', estates: '理财术', luck: '幸运', leadership: '领导术',
};
const SKILL_LABEL_EN = {
  offense: 'Offense', armorer: 'Armorer', sorcery: 'Sorcery', logistics: 'Logistics',
  wisdom: 'Wisdom', estates: 'Estates', luck: 'Luck', leadership: 'Leadership',
};

export function getWisdomMasteryNewSpells(ctx = {}) {
  const mageTier = Number(ctx?.mageTier) || (ctx?.buildings?.mage_guild_3 ? 3 : (ctx?.buildings?.mage_guild_2 ? 2 : 1));
  if (mageTier >= 2) return [];
  const unlocked = new Set(Array.isArray(ctx?.unlockedSpells) ? ctx.unlockedSpells : []);
  return ['frost', 'blind'].filter(sp => !unlocked.has(sp));
}

export function getSkillGainPreview(hero, key, ctx = {}) {
  const diffObj = typeof ctx?.diff === 'string' ? (DIFFICULTIES[ctx.diff] || DIFF) : (ctx?.diff || DIFF);
  const lang = (ctx?.lang === 'en' || ctx?.lang === 'zh') ? ctx.lang : getLang();
  const en = lang === 'en';
  const toNum = (raw, fallback) => (
    raw !== null && raw !== undefined && raw !== '' && Number.isFinite(Number(raw))
      ? Number(raw)
      : fallback
  );
  if (key === '__atk' || key === '__def' || key === '__mp') {
    const masteryText = tForLang(lang, 'lv.mythicTag', en ? 'Mythic Ascension · Permanent' : '神话进阶 · 永久突破');
    let cur, next, coreText;
    if (key === '__atk') {
      cur = toNum(hero?.atk, 1);
      next = cur + 1;
      coreText = en ? `Hero ATK ${cur} → ${next}` : `英雄攻击 ${cur} → ${next}`;
    } else if (key === '__def') {
      cur = toNum(hero?.def, 1);
      next = cur + 1;
      coreText = en ? `Hero DEF ${cur} → ${next}` : `英雄防御 ${cur} → ${next}`;
    } else {
      cur = toNum(hero?.mpMax, 10);
      next = cur + 4;
      coreText = en ? `Max MP ${cur} → ${next} (+4 MP)` : `魔力上限 ${cur} → ${next}（回魔 +4）`;
    }
    return {
      key,
      curLv: cur,
      nextLv: next,
      maxLv: next,
      willMax: true,
      isMythic: true,
      fromVal: cur,
      toVal: next,
      deltaVal: next - cur,
      coreText,
      masteryText,
      newSpells: [],
    };
  }
  if (!key || !Object.prototype.hasOwnProperty.call(SKILLS, key)) return null;
  const sk = SKILLS[key];
  const maxLv = sk.max || 3;
  const curLv = Math.max(0, Math.min(maxLv, Number(hero?.skills?.[key]) || 0));
  const nextLv = Math.min(maxLv, curLv + 1);
  const willMax = curLv < maxLv && nextLv >= maxLv;
  const fmtSignedPct = v => v === 0 ? '0%' : (v > 0 ? '+' : '\u2212') + Math.abs(v) + '%';
  const fmtSignedNum = v => v === 0 ? '0' : (v > 0 ? '+' : '\u2212') + Math.abs(v);
  let fromVal = 0;
  let toVal = 0;
  let coreText = '';
  let masteryText = '';
  let newSpells = [];
  if (key === 'offense') {
    fromVal = curLv * 10;
    toVal = nextLv * 10;
    coreText = en
      ? `Melee DMG ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`
      : `近战伤害 ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`;
    if (willMax) masteryText = en ? 'Master: Melee DMG ×1.08 extra' : '宗师：近战伤害额外 ×1.08';
  } else if (key === 'armorer') {
    fromVal = -curLv * 7;
    toVal = -nextLv * 7;
    coreText = en
      ? `Damage taken ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`
      : `受到伤害 ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`;
    if (willMax) masteryText = en ? 'Master: 2-rd Stone Shield at start' : '宗师：开战前 2 回合石肤护盾';
  } else if (key === 'sorcery') {
    fromVal = curLv * 15;
    toVal = nextLv * 15;
    coreText = en
      ? `Spell DMG ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`
      : `法术伤害 ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`;
    if (willMax) masteryText = en ? 'Master: Battle spells \u22121 MP (min 1)' : '宗师：战斗法术耗魔 \u22121（最低 1）';
  } else if (key === 'logistics') {
    fromVal = curLv * 2;
    toVal = nextLv * 2;
    coreText = en
      ? `Daily Move ${fmtSignedNum(fromVal)} → ${fmtSignedNum(toVal)}`
      : `每日移动 ${fmtSignedNum(fromVal)} → ${fmtSignedNum(toVal)}`;
    if (willMax) masteryText = tForLang(lang, 'lv.forestMastery', en ? 'Forest Cost 2 → 1.3' : '森林消耗 2 → 1.3');
  } else if (key === 'wisdom') {
    const curMp = toNum(hero?.mpMax, 10);
    fromVal = curMp;
    toVal = curMp + (nextLv > curLv ? 4 : 0);
    coreText = en ? `Max MP ${fromVal} → ${toVal}` : `魔力上限 ${fromVal} → ${toVal}`;
    if (willMax) {
      newSpells = getWisdomMasteryNewSpells(ctx);
      if (newSpells.length) {
        const names = newSpells.map(sp => en ? (WISDOM_SPELL_EN[sp] || sp) : (SPELLS[sp]?.name || sp));
        const joined = en ? names.join(' & ') : names.join('、');
        masteryText = tForLang(lang, 'lv.learnSpells', en ? 'Learn {spells}' : '领悟{spells}').replace('{spells}', joined);
      }
    }
  } else if (key === 'estates') {
    fromVal = curLv * 250;
    toVal = nextLv * 250;
    coreText = en
      ? `Gold/day ${fmtSignedNum(fromVal)} → ${fmtSignedNum(toVal)}`
      : `每日金币 ${fmtSignedNum(fromVal)} → ${fmtSignedNum(toVal)}`;
    if (willMax) masteryText = en ? 'Master: +1 Wood & +1 Ore/day' : '宗师：每日木材 +1、矿石 +1';
  } else if (key === 'luck') {
    const p = Math.round((Number(diffObj?.luckChance ?? 0.05)) * 100);
    fromVal = curLv * p;
    toVal = nextLv * p;
    coreText = en
      ? `Luck chance ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`
      : `幸运概率 ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`;
    if (willMax) masteryText = en ? 'Master: Lucky Strike heals 10% HP' : '宗师：幸运一击回复 10% 生命';
  } else if (key === 'leadership') {
    fromVal = curLv * 5;
    toVal = nextLv * 5;
    coreText = en
      ? `Morale chance ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`
      : `士气概率 ${fmtSignedPct(fromVal)} → ${fmtSignedPct(toVal)}`;
    if (willMax) masteryText = en ? 'Master: All stacks +1 Speed' : '宗师：战斗全军速度 +1';
  }
  return {
    key,
    curLv,
    nextLv,
    maxLv,
    willMax,
    isMythic: false,
    fromVal,
    toVal,
    deltaVal: toVal - fromVal,
    coreText,
    masteryText,
    newSpells,
  };
}

export function recommendLevelUpSkill(hero, pickedKeys, baseRecKey = null) {
  if (!Array.isArray(pickedKeys) || !pickedKeys.length) {
    return { recKey: null, reason: null, score: 0 };
  }
  const lv = Math.max(1, Number(hero?.level) || 1);
  const core = CLASS_CORE_SKILLS[hero?.classId] || CLASS_CORE_SKILLS.paladin;
  const reasonFor = (k) => {
    const maxLv = SKILLS[k]?.max || 3;
    const cur = Number(hero?.skills?.[k]) || 0;
    const willMax = cur < maxLv && cur + 1 >= maxLv;
    return willMax ? 'mastery' : (cur > 0 ? 'deepen' : 'class');
  };
  if (lv <= 3) {
    const chosen = (baseRecKey && pickedKeys.includes(baseRecKey)) ? baseRecKey : null;
    return chosen ? { recKey: chosen, reason: reasonFor(chosen), score: 5 } : { recKey: null, reason: null, score: 0 };
  }
  let bestKey = null;
  let bestScore = -1;
  for (const k of pickedKeys) {
    const maxLv = SKILLS[k]?.max || 3;
    const cur = Number(hero?.skills?.[k]) || 0;
    const willMax = cur < maxLv && cur + 1 >= maxLv;
    const score = (cur > 0 ? 3 : 0) + (core.includes(k) ? 2 : 0) + (willMax ? 2 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestKey = k;
    }
  }
  if (bestScore >= 3) {
    return { recKey: bestKey, reason: reasonFor(bestKey), score: bestScore };
  }
  return { recKey: null, reason: null, score: Math.max(0, bestScore) };
}

export function formatSkillGrowthSummaryToast(picks = [], lang = getLang()) {
  const l = (lang === 'en' || lang === 'zh') ? lang : getLang();
  const en = l === 'en';
  const roman = en ? ['', 'I', 'II', 'III'] : ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];
  const prefix = tForLang(l, 'lv.summaryPrefix', en ? 'Growth complete' : '成长完成');
  const merged = new Map();
  for (const p of (Array.isArray(picks) ? picks : [])) {
    if (!p || !p.key || p.ok === false) continue;
    const key = String(p.key);
    const isMythic = !!p.isMythic || key === '__atk' || key === '__def' || key === '__mp';
    if (isMythic) {
      const prev = merged.get(key);
      if (prev) prev.count += 1;
      else merged.set(key, { key, isMythic: true, count: 1 });
    } else {
      const prev = merged.get(key);
      const lv = Math.max(0, Number(p.level) || 0);
      const spells = Array.isArray(p.newSpells) ? p.newSpells : [];
      if (prev) {
        if (lv > prev.level) prev.level = lv;
        if (p.forestMastered) prev.forestMastered = true;
        for (const sp of spells) {
          if (!prev.newSpells.includes(sp)) prev.newSpells.push(sp);
        }
      } else {
        const uniqSpells = [];
        for (const sp of spells) {
          if (!uniqSpells.includes(sp)) uniqSpells.push(sp);
        }
        merged.set(key, {
          key,
          isMythic: false,
          level: lv,
          forestMastered: !!p.forestMastered,
          newSpells: uniqSpells,
        });
      }
    }
  }
  if (!merged.size) return prefix;
  const parts = [];
  for (const entry of merged.values()) {
    if (entry.isMythic) {
      if (entry.key === '__atk') parts.push(en ? `Warlord Temper +${entry.count} ATK` : `战神淬炼 +${entry.count}攻`);
      else if (entry.key === '__def') parts.push(en ? `Aegis Bastion +${entry.count} DEF` : `圣盾铁壁 +${entry.count}防`);
      else if (entry.key === '__mp') parts.push(en ? `Astral Wellspring +${4 * entry.count} Max MP` : `星泉启迪 +${4 * entry.count}魔力`);
      continue;
    }
    const nm = en
      ? (SKILL_LABEL_EN[entry.key] || entry.key.replace(/[_-]+/g, ' ').replace(/\b[a-z]/g, ch => ch.toUpperCase()))
      : (SKILL_LABEL_ZH[entry.key] || SKILLS[entry.key]?.name || entry.key);
    const r = roman[entry.level] || String(entry.level);
    const base = en ? `${nm} ${r}` : `${nm}${r}`;
    const notes = [];
    if (entry.key === 'wisdom' && entry.newSpells.length) {
      const spNames = entry.newSpells.map(sp => en ? (WISDOM_SPELL_EN[sp] || sp) : (SPELLS[sp]?.name || sp));
      const joined = en ? spNames.join(' & ') : spNames.join('、');
      notes.push(tForLang(l, 'lv.learnSpells', en ? 'Learn {spells}' : '领悟{spells}').replace('{spells}', joined));
    }
    if (entry.key === 'logistics' && entry.forestMastered) {
      notes.push(en ? 'Forest Cost 2→1.3' : '森林消耗 2→1.3');
    }
    if (notes.length) {
      parts.push(en ? `${base} (${notes.join('; ')})` : `${base}（${notes.join('；')}）`);
    } else {
      parts.push(base);
    }
  }
  return `${prefix} · ${parts.join(en ? ', ' : '、')}`;
}

// ---------- Phase 8 启动阶段进度与离线缓存 UI 纯格式化函数 ----------
export function formatBootProgressText(stage, detail = {}) {
  const d = detail && typeof detail === 'object' ? detail : {};
  const done = Math.max(0, Number(d.done) || 0);
  const total = Math.max(0, Number(d.total) || 0);
  const ok = Math.max(0, Number(d.ok ?? d.done) || 0);
  const sub = (tpl) => String(tpl)
    .replaceAll('{done}', String(done))
    .replaceAll('{ok}', String(ok))
    .replaceAll('{total}', String(total));
  if (stage === 'models') {
    return sub(i18nT('boot.models', '准备模型 {done}/{total}'));
  }
  if (stage === 'world') {
    return sub(i18nT('boot.world', '准备模型 {ok}/{total} → 构建地图'));
  }
  if (stage === 'ready') {
    if (d.degraded) return i18nT('boot.readyDegraded', '就绪 · 部分模型使用简化外观');
    return sub(i18nT('boot.ready', '准备模型 {ok}/{total} → 构建地图 → 就绪'));
  }
  if (stage === 'error') {
    return i18nT('boot.readyDegraded', '就绪 · 部分模型使用简化外观');
  }
  return '';
}

const OFFLINE_STATUSES = new Set(['uncontrolled', 'preparing', 'ready', 'missing']);

export function formatOfflineUiState(snapshot = {}) {
  const s = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const status = OFFLINE_STATUSES.has(s.status) ? s.status : 'uncontrolled';
  const isBusy = status === 'preparing';
  const badgeFallback = {
    uncontrolled: '未接管',
    preparing: '准备中',
    ready: '已就绪',
    missing: '缺少资源',
  }[status];
  const badgeText = i18nT(`set.offline.st.${status}`, badgeFallback);
  const num = (v) => Math.max(0, Number(v) || 0);
  const shellOk = num(s.counts?.shell?.ok ?? s.shellOk);
  const shellTotal = num(s.counts?.shell?.total ?? s.shellTotal);
  const cdnOk = num(s.counts?.cdn?.ok ?? s.cdnOk);
  const cdnTotal = num(s.counts?.cdn?.total ?? s.cdnTotal);
  const glbOk = num(s.counts?.glbs?.ok ?? s.glbOk);
  const glbTotal = num(s.counts?.glbs?.total ?? s.glbTotal);
  const done = num(s.done);
  const total = num(s.total);
  const missing = Number.isFinite(s.missingTotal)
    ? Math.max(0, Number(s.missingTotal))
    : (Number.isFinite(s.missing)
      ? Math.max(0, Number(s.missing))
      : Math.max(0, (shellTotal - shellOk) + (cdnTotal - cdnOk) + (glbTotal - glbOk)));
  const sub = (tpl) => String(tpl)
    .replaceAll('{shellOk}', String(shellOk))
    .replaceAll('{shellTotal}', String(shellTotal))
    .replaceAll('{cdnOk}', String(cdnOk))
    .replaceAll('{cdnTotal}', String(cdnTotal))
    .replaceAll('{glbOk}', String(glbOk))
    .replaceAll('{glbTotal}', String(glbTotal))
    .replaceAll('{missing}', String(missing))
    .replaceAll('{done}', String(done))
    .replaceAll('{total}', String(total));

  const phase = typeof s.phase === 'string' ? s.phase : '';
  let detailText;
  if (phase === 'waitingSw') {
    detailText = i18nT('set.offline.desc.waitingSw', '正在等待 Service Worker 接管…');
  } else if (phase === 'checking') {
    detailText = i18nT('set.offline.desc.checking', '正在核验当前版本离线缓存…');
  } else if (phase === 'fetching') {
    detailText = sub(i18nT('set.offline.desc.fetching', '正在补齐缺失资源 {done}/{total}…'));
  } else if (phase === 'verifying') {
    detailText = i18nT('set.offline.desc.verifying', '正在复查离线缓存完整性…');
  } else if (phase === 'noCache') {
    detailText = i18nT('set.offline.desc.noCache', '无法读取当前 SW 缓存版本，请稍后重试');
  } else if (status === 'ready') {
    detailText = sub(i18nT('set.offline.desc.ready', '核心已就绪：外壳 {shellOk}/{shellTotal} · 引擎 {cdnOk}/{cdnTotal} · 模型 {glbOk}/{glbTotal}'));
  } else if (status === 'missing') {
    detailText = sub(i18nT('set.offline.desc.missing', '缺少 {missing} 项（外壳 {shellOk}/{shellTotal} · 引擎 {cdnOk}/{cdnTotal} · 模型 {glbOk}/{glbTotal}）'));
  } else if (status === 'preparing') {
    detailText = i18nT('set.offline.desc.checking', '正在核验当前版本离线缓存…');
  } else {
    detailText = i18nT('set.offline.desc.uncontrolled', 'Service Worker 未接管（需 HTTPS 或 localhost?sw=1 后刷新）');
  }

  const prepareLabel = status === 'missing'
    ? i18nT('set.offline.retry', '重试准备')
    : i18nT('set.offline.prepare', '准备离线游戏');

  return { status, badgeText, detailText, prepareLabel, isBusy };
}

export const SHARE_BASE_URL = 'https://h3.idiotfan.wang/';

export function buildSeedShareUrl({ seed, scenario, diff, heroClass, mutators } = {}) {
  const normSeed = typeof seed === 'string' ? seed.trim().toUpperCase() : '';
  if (!/^[A-Z0-9-]{1,16}$/.test(normSeed)) return '';
  const s = Object.prototype.hasOwnProperty.call(SCENARIOS, scenario) ? scenario : 'classic';
  const d = (diff === 'easy' || diff === 'normal' || diff === 'hard') ? diff : 'normal';
  const c = Object.prototype.hasOwnProperty.call(HERO_CLASSES, heroClass) ? heroClass : 'paladin';
  const seen = new Set();
  const validMuts = [];
  if (Array.isArray(mutators)) {
    for (const raw of mutators) {
      const k = typeof raw === 'string' ? raw.trim() : '';
      if (!k || seen.has(k) || !Object.prototype.hasOwnProperty.call(MUTATORS, k)) continue;
      seen.add(k);
      validMuts.push(k);
      if (validMuts.length >= 6) break;
    }
  }
  return `${SHARE_BASE_URL}?seed=${normSeed}&s=${s}&d=${d}&c=${c}${validMuts.length ? `&m=${validMuts.join(',')}` : ''}`;
}

export function formatVictoryShareText(summary, { en = (getLang() === 'en'), fallbackText = '' } = {}) {
  const shareUrl = buildSeedShareUrl({
    seed: summary?.mapSeed,
    scenario: summary?.scenario,
    diff: summary?.diff,
    heroClass: summary?.heroClass,
    mutators: summary?.mutators,
  });
  if (!shareUrl) return fallbackText;
  const lang = en ? 'en' : 'zh';
  const seedNorm = String(summary.mapSeed).trim().toUpperCase();
  const scenKey = Object.prototype.hasOwnProperty.call(SCENARIOS, summary?.scenario) ? summary.scenario : 'classic';
  const scenFallback = en ? scenKey : (SCENARIOS[scenKey]?.name || scenKey);
  const scenLabel = tForLang(lang, 'scen.' + scenKey, scenFallback);
  const score = summary?.campScore ?? summary?.score ?? 0;
  const numScore = Number(score) || 0;
  const rank = en
    ? (summary?.rankEn || (numScore >= 420 ? '👑 S+ · Celestial Archangel' : numScore >= 340 ? '🔥 S · Elder Black Dragon' : numScore >= 260 ? '⚔ A · Royal Templar' : '🛡 B · Griffin Captain'))
    : (summary?.rankZh || (numScore >= 420 ? '👑 S+ · 天界大天使级' : numScore >= 340 ? '🔥 S · 远古黑龙级' : numScore >= 260 ? '⚔ A · 圣殿骑士级' : '🛡 B · 皇家狮鹫级'));
  const day = summary?.day || 1;
  const tpl = tForLang(
    lang,
    'share.victoryTpl',
    en
      ? '🏆 [HoMM 3D · Age of Thrones] Cleared {scen} in {day}d · Score {score} ({rank})\n👉 Beat my seed {seed}: {url}'
      : '🏆【英雄无敌3D·王座纪元】{day}天通关《{scen}》· {score}分（{rank}）\n👉 挑战同款种子 {seed}：{url}'
  );
  return tpl
    .replaceAll('{day}', String(day))
    .replaceAll('{scen}', scenLabel)
    .replaceAll('{score}', String(score))
    .replaceAll('{rank}', rank)
    .replaceAll('{seed}', seedNorm)
    .replaceAll('{url}', shareUrl);
}

// ---------- Phase 15 宝物套装与全王国去重：纯函数导出（无副作用，供 main.js 与单测复用） ----------
export function getKingdomOwnedArtifacts(state) {
  const out = new Set();
  const heroes = (Array.isArray(state?.heroes) && state.heroes.length)
    ? state.heroes
    : (state?.hero ? [state.hero] : []);
  for (const h of heroes) {
    for (const ak of (h?.artifacts || [])) {
      if (ak) out.add(ak);
    }
  }
  for (const ak of (state?.relicStash || [])) {
    if (ak) out.add(ak);
  }
  return out;
}

export function getHeroSetSummary(hero) {
  const eqSet = new Set(hero?.artifacts || []);
  const setCounts = {};
  const activeSets = [];
  const partialSets = [];
  for (const [sk, sd] of Object.entries(ARTIFACT_SETS)) {
    const need = sd?.need || 2;
    let c = 0;
    for (const k of eqSet) {
      if (ARTIFACTS_FULL[k]?.set === sk) c++;
    }
    setCounts[sk] = c;
    if (c >= need) activeSets.push(sk);
    else if (c > 0 && c < need) partialSets.push(sk);
  }
  return {
    setCounts,
    activeSets,
    partialSets,
    activeCount: activeSets.length,
    partialCount: partialSets.length,
  };
}

// ---------- Phase 20 攻城军议：战斗法术耗魔与明早施法可用性纯函数 ----------
export function getSiegeBattleSpellCost(key, hero, mutators = []) {
  if (!key || !Object.prototype.hasOwnProperty.call(SPELLS, key) || !SPELLS[key]) return 99;
  const sorceryDisc = ((hero?.skills?.sorcery || 0) >= 3) ? 1 : 0;
  const setSum = getHeroSetSummary(hero);
  const arcaneDisc = setSum.activeSets.includes('arcane') ? (ARTIFACT_SETS.arcane?.bonus?.mpDiscount || 1) : 0;
  const mutDisc = Array.isArray(mutators) && mutators.includes('arcane_surge') ? 1 : 0;
  return Math.max(1, (Number(SPELLS[key].cost) || 0) - (sorceryDisc + arcaneDisc + mutDisc));
}

export function getSiegeSpellReadiness(state, dawnState) {
  if (!state || !dawnState || (Math.max(1, Number(state.day) || 1) % 7 === 0)) return null;
  const curHero = state.hero || state.heroes?.[state.activeHeroIdx || 0];
  const dawnHero = dawnState.hero || dawnState.heroes?.[dawnState.activeHeroIdx || 0];
  if (!curHero || !dawnHero) return null;
  const tierNow = state.buildings?.mage_guild_3 ? 3 : (state.buildings?.mage_guild_2 ? 2 : 1);
  const tierDawn = dawnState.buildings?.mage_guild_3 ? 3 : (dawnState.buildings?.mage_guild_2 ? 2 : 1);
  const unlockedNow = new Set(Array.isArray(state.unlockedSpells) ? state.unlockedSpells : []);
  const unlockedDawn = new Set(Array.isArray(dawnState.unlockedSpells) ? dawnState.unlockedSpells : []);
  const isUnlocked = (k, tier, set) => (SPELL_META[k]?.tier || 1) <= tier || set.has(k);
  const currentMp = Math.max(0, Math.floor(Number(curHero.mp) || 0));
  const dawnMp = Math.max(0, Math.floor(Number(dawnHero.mp) || 0));
  const priority = ['prayer', 'resurrect', 'meteor', 'fireball', 'heal'];
  for (const k of priority) {
    if (!Object.prototype.hasOwnProperty.call(SPELLS, k) || !SPELLS[k]) continue;
    const cost = getSiegeBattleSpellCost(k, curHero, state.mutators);
    const unlockedCur = isUnlocked(k, tierNow, unlockedNow);
    const unlockedNext = isUnlocked(k, tierDawn, unlockedDawn);
    const canNow = unlockedCur && currentMp >= cost;
    const canDawn = unlockedNext && dawnMp >= cost;
    if (!canNow && canDawn) {
      return {
        key: k,
        currentMp,
        dawnMp,
        cost,
        mpDeficit: Math.max(0, cost - currentMp),
        newlyUnlocked: !unlockedCur && unlockedNext,
      };
    }
  }
  return null;
}

// ---------- Phase 16 王国事件与外交抉择清晰化：纯函数导出（只读，绝不调用 apply()） ----------
const EVENT_UNIT_EN_SING = {
  pikeman: 'Pikeman', pikeman2: 'Halberdier',
  archer: 'Archer', archer2: 'Marksman',
  griffin: 'Griffin', griffin2: 'Royal Griffin',
  swordsman: 'Swordsman', swordsman2: 'Crusader',
  champion: 'Champion', champion2: 'Paladin',
  angel: 'Archangel',
  wolf: 'Dire Wolf', skeleton: 'Skeleton', orc: 'Orc', ghost: 'Wraith', dragon: 'Black Dragon', black_dragon: 'Black Dragon',
};
const EVENT_UNIT_EN_PLUR = {
  pikeman: 'Pikemen', pikeman2: 'Halberdiers',
  archer: 'Archers', archer2: 'Marksmen',
  griffin: 'Griffins', griffin2: 'Royal Griffins',
  swordsman: 'Swordsmen', swordsman2: 'Crusaders',
  champion: 'Champions', champion2: 'Paladins',
  angel: 'Archangels',
  wolf: 'Dire Wolves', skeleton: 'Skeletons', orc: 'Orcs', ghost: 'Wraiths', dragon: 'Black Dragons', black_dragon: 'Black Dragons',
};
const EVENT_ART_EN = {
  sword: 'Sword of Might',
  shield: 'Shield of Defense',
  boots: 'Boots of Speed',
  book: 'Tome of Magic',
  ring_haste: 'Ring of Haste',
  clover_luck: 'Four-Leaf Clover',
  lion_banner: "Lion's Courage Banner",
  quiver_eternal: 'Eternal Starlight Quiver',
};
const EVENT_SPELL_META = {
  frost:     { zh: '寒冰之环', en: 'Frost Ring' },
  blind:     { zh: '失明术',   en: 'Blind' },
  prayer:    { zh: '天界祈祷', en: 'Prayer' },
  resurrect: { zh: '神圣复活', en: 'Resurrection' },
  inferno:   { zh: '地狱火海', en: 'Inferno' },
  meteor:    { zh: '陨石风暴', en: 'Meteor Shower' },
};
const EVENT_WM_META = {
  ballista:  { zh: '重型攻城弩车', en: 'Heavy Ballista' },
  tent:      { zh: '战地急救帐篷', en: 'First Aid Tent' },
  ammo_cart: { zh: '军需弹药车',   en: 'Ammo Cart' },
};

const eventUnitEn = (type, count = 2) => (count === 1 ? EVENT_UNIT_EN_SING[type] : EVENT_UNIT_EN_PLUR[type]) || EVENT_UNIT_EN_SING[type] || type;
const eventFreeText = (lang) => tForLang(lang, 'ev.free', '免费');

export function getRandomEventArtifactPool(state) {
  const owned = getKingdomOwnedArtifacts(state);
  return Object.keys(ARTIFACTS_FULL).filter(k => !owned.has(k) && ARTIFACTS_FULL[k].rarity !== 'common');
}

export function hasPickableEventChoice(ev, state) {
  return Array.isArray(ev?.choices) && ev.choices.some(ch => !ch.canPick || !!ch.canPick(state));
}

export function formatChoiceKeyHint(count, lang = getLang()) {
  const l = lang === 'en' ? 'en' : 'zh';
  const n = Math.max(1, Number(count) || 2);
  if (n === 1) return tForLang(l, 'choice.keyHintOne', '1 选择 · 回车确认');
  return tForLang(l, 'choice.keyHint', '1–{n} 选择 · ← / → + 回车').replace('{n}', String(n));
}

const EVENT_PREVIEW_MAP = {
  'wandering_merchant:buy_art': {
    reqs: { gold: 1200 },
    resolve: (state, l) => {
      const hasPool = getRandomEventArtifactPool(state).length > 0;
      if (hasPool) {
        return l === 'en'
          ? { action: 'Buy Relic', gain: '1 Random New Artifact', cost: '−1200 Gold', isFree: false }
          : { action: '购宝', gain: '随机未拥有宝物 ×1', cost: '−1200 金', isFree: false };
      }
      return l === 'en'
        ? { action: 'Buy Relic', gain: '500 XP instead', cost: 'Costs 1200 Gold', isFree: false }
        : { action: '购宝', gain: '改获 500 经验', cost: '仍扣 1200 金', isFree: false };
    },
  },
  'wandering_merchant:trade_lore': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Trade Lore', gain: '+180 XP, Full Mana', cost: eventFreeText(l), isFree: true }
      : { action: '交流', gain: '经验 +180、回满魔力', cost: eventFreeText(l), isFree: true },
  },
  'dwarf_smith:forge_weapons': {
    reqs: { gold: 700 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Reforge', gain: 'Permanent ATK +1', cost: '−700 Gold', isFree: false }
      : { action: '重铸', gain: '永久攻击 +1', cost: '−700 金', isFree: false },
  },
  'dwarf_smith:mining_secret': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Mine', gain: '+6 Ore, +4 Wood', cost: eventFreeText(l), isFree: true }
      : { action: '采矿', gain: '矿石 +6、木材 +4', cost: eventFreeText(l), isFree: true },
  },
  'elf_scouts:recruit_elves': {
    reqs: { gold: 450, unit: 'archer' },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Enlist', gain: '8 Archers', cost: '−450 Gold', isFree: false }
      : { action: '收编', gain: '弓箭手 ×8', cost: '−450 金', isFree: false },
  },
  'elf_scouts:scout_map': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Scout Map', gain: 'Reveal 12 Tiles, +120 XP', cost: eventFreeText(l), isFree: true }
      : { action: '军图', gain: '12 格视野、经验 +120', cost: eventFreeText(l), isFree: true },
  },
  'royal_tax:levy_troops': {
    reqs: { unit: st => st?.barracksUpgraded ? 'pikeman2' : 'pikeman' },
    resolve: (state, l) => {
      const up = !!state?.barracksUpgraded;
      return l === 'en'
        ? { action: 'Levy', gain: `12 ${up ? 'Halberdiers' : 'Pikemen'}`, cost: eventFreeText(l), isFree: true }
        : { action: '征兵', gain: `${up ? '精锐枪兵' : '枪兵'} ×12`, cost: eventFreeText(l), isFree: true };
    },
  },
  'royal_tax:collect_tax': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Tax', gain: '+1200 Gold', cost: eventFreeText(l), isFree: true }
      : { action: '征税', gain: '金币 +1200', cost: eventFreeText(l), isFree: true },
  },
  'griffin_nest:save_griffins': {
    reqs: { wood: 4, unit: 'griffin' },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Rescue', gain: '3 Griffins', cost: '−4 Wood', isFree: false }
      : { action: '施救', gain: '狮鹫 ×3', cost: '−4 木材', isFree: false },
  },
  'griffin_nest:blessing_wind': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Swift March', gain: 'Permanent DEF +1, +3 Move Today', cost: eventFreeText(l), isFree: true }
      : { action: '疾行', gain: '永久防御 +1、今日移动 +3', cost: eventFreeText(l), isFree: true },
  },
  'sunken_caravan:salvage_gold': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Salvage', gain: '+1400 Gold, +80 XP', cost: eventFreeText(l), isFree: true }
      : { action: '打捞', gain: '金币 +1400、经验 +80', cost: eventFreeText(l), isFree: true },
  },
  'sunken_caravan:salvage_mats': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Strip', gain: '+8 Wood, +6 Ore', cost: eventFreeText(l), isFree: true }
      : { action: '拆解', gain: '木材 +8、矿石 +6', cost: eventFreeText(l), isFree: true },
  },
  'arcane_comet:comet_ritual': {
    reqs: { gold: 500 },
    resolve: (state, l) => {
      const unlocked = Array.isArray(state?.unlockedSpells) ? state.unlockedSpells : [];
      const sp = ['frost', 'blind'].find(k => !unlocked.includes(k));
      if (l === 'en') {
        const spPart = sp ? `, Unlock ${EVENT_SPELL_META[sp].en}` : '';
        return { action: 'Ritual', gain: `Permanent Max MP +4, Full Mana${spPart}`, cost: '−500 Gold', isFree: false };
      }
      const spPart = sp ? `、领悟【${EVENT_SPELL_META[sp].zh}】` : '';
      return { action: '仪式', gain: `永久魔力上限 +4、回满魔力${spPart}`, cost: '−500 金', isFree: false };
    },
  },
  'arcane_comet:comet_inspire': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Rally', gain: '+220 XP, Full Mana', cost: eventFreeText(l), isFree: true }
      : { action: '誓师', gain: '经验 +220、回满魔力', cost: eventFreeText(l), isFree: true },
  },
  'paladin_pilgrims:enlist_knights': {
    reqs: { gold: 650, unit: st => st?.barracksUpgraded ? 'swordsman2' : 'swordsman' },
    resolve: (state, l) => {
      const up = !!state?.barracksUpgraded;
      return l === 'en'
        ? { action: 'Enlist', gain: up ? '4 Crusaders' : '5 Swordsmen', cost: '−650 Gold', isFree: false }
        : { action: '收编', gain: up ? '十字军 ×4' : '剑士 ×5', cost: '−650 金', isFree: false };
    },
  },
  'paladin_pilgrims:knight_blessing': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Blessing', gain: 'Permanent DEF +1, +150 XP', cost: eventFreeText(l), isFree: true }
      : { action: '祝福', gain: '永久防御 +1、经验 +150', cost: eventFreeText(l), isFree: true },
  },
  'ancient_cartographer:buy_chart': {
    reqs: { gold: 400 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Buy Chart', gain: 'Reveal 16 Tiles, +120 XP', cost: '−400 Gold', isFree: false }
      : { action: '购图', gain: '16 格视野、经验 +120', cost: '−400 金', isFree: false },
  },
  'ancient_cartographer:ask_shortcut': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Shortcut', gain: '+6 Move Today', cost: eventFreeText(l), isFree: true }
      : { action: '捷径', gain: '今日移动力 +6', cost: eventFreeText(l), isFree: true },
  },
  'mercenary_envoy:hire_sellswords': {
    reqs: { gold: 900, unit: 'ghost' },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Hire', gain: '5 Wraiths', cost: '−900 Gold', isFree: false }
      : { action: '雇佣', gain: '幽灵 ×5', cost: '−900 金', isFree: false },
  },
  'mercenary_envoy:reject_envoy': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Refuse', gain: 'Permanent ATK +1', cost: eventFreeText(l), isFree: true }
      : { action: '拒绝', gain: '永久攻击 +1', cost: eventFreeText(l), isFree: true },
  },
  'dragon_relic_smuggler:buy_relic': {
    reqs: { gold: 1600 },
    resolve: (state, l) => {
      const hasPool = getRandomEventArtifactPool(state).length > 0;
      if (hasPool) {
        return l === 'en'
          ? { action: 'Buy Relic', gain: '1 Random New Artifact', cost: '−1600 Gold', isFree: false }
          : { action: '购宝', gain: '随机未拥有宝物 ×1', cost: '−1600 金', isFree: false };
      }
      return l === 'en'
        ? { action: 'Buy Relic', gain: '500 XP instead', cost: 'Costs 1600 Gold', isFree: false }
        : { action: '购宝', gain: '改获 500 经验', cost: '仍扣 1600 金', isFree: false };
    },
  },
  'dragon_relic_smuggler:seize_contraband': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Seize', gain: '+700 Gold, +140 XP', cost: eventFreeText(l), isFree: true }
      : { action: '查抄', gain: '金币 +700、经验 +140', cost: eventFreeText(l), isFree: true },
  },
  'angel_shrine_pilgrim:summon_angel_ally': {
    reqs: { gold: 1200, unit: 'angel' },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Summon', gain: '1 Archangel', cost: '−1200 Gold', isFree: false }
      : { action: '祈请', gain: '圣殿天使 ×1', cost: '−1200 金', isFree: false },
  },
  'angel_shrine_pilgrim:build_wayside_altar': {
    reqs: { wood: 4, ore: 4 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Build Altar', gain: 'Permanent DEF +2, Full Mana', cost: '−4 Wood, −4 Ore', isFree: false }
      : { action: '筑坛', gain: '永久防御 +2、回满魔力', cost: '−4 木材、−4 矿石', isFree: false },
  },
  'arcane_eclipse:inscribe_t3_spell': {
    reqs: { gold: 800 },
    resolve: (state, l) => {
      const unlocked = Array.isArray(state?.unlockedSpells) ? state.unlockedSpells : [];
      const sp = ['prayer', 'resurrect', 'inferno', 'meteor'].find(k => !unlocked.includes(k));
      if (l === 'en') {
        const spPart = sp ? `, Unlock ${EVENT_SPELL_META[sp].en}` : '';
        return { action: 'Inscribe', gain: `Permanent Max MP +4, Full Mana${spPart}`, cost: '−800 Gold', isFree: false };
      }
      const spPart = sp ? `、领悟【${EVENT_SPELL_META[sp].zh}】` : '';
      return { action: '铭刻', gain: `永久魔力上限 +4、回满魔力${spPart}`, cost: '−800 金', isFree: false };
    },
  },
  'arcane_eclipse:calm_citizens': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Reassure', gain: '+1000 Gold', cost: eventFreeText(l), isFree: true }
      : { action: '安抚', gain: '金币 +1000', cost: eventFreeText(l), isFree: true },
  },
  'deserted_armory:salvage_siege_gear': {
    resolve: (state, l) => {
      const wm = state?.warMachines || {};
      const miss = ['ballista', 'tent', 'ammo_cart'].find(k => !wm[k]);
      if (miss) {
        return l === 'en'
          ? { action: 'Restore', gain: `War Machine: ${EVENT_WM_META[miss].en}`, cost: eventFreeText(l), isFree: true }
          : { action: '修复', gain: `战争器械【${EVENT_WM_META[miss].zh}】`, cost: eventFreeText(l), isFree: true };
      }
      return l === 'en'
        ? { action: 'Salvage', gain: '+1300 Gold, +6 Ore', cost: eventFreeText(l), isFree: true }
        : { action: '拆解', gain: '金币 +1300、矿石 +6', cost: eventFreeText(l), isFree: true };
    },
  },
  'deserted_armory:forge_hero_blade': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Reforge', gain: 'Permanent ATK +1, +120 XP', cost: eventFreeText(l), isFree: true }
      : { action: '重铸', gain: '永久攻击 +1、经验 +120', cost: eventFreeText(l), isFree: true },
  },
  'emerald_ranger_pact:recruit_marksmen': {
    reqs: { gold: 750, unit: 'archer2' },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Recruit', gain: '6 Marksmen', cost: '−750 Gold', isFree: false }
      : { action: '征召', gain: '神射手 ×6', cost: '−750 金', isFree: false },
  },
  'emerald_ranger_pact:recruit_royal_griffins': {
    reqs: { wood: 5, ore: 5, unit: 'griffin2' },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Trade', gain: '3 Royal Griffins', cost: '−5 Wood, −5 Ore', isFree: false }
      : { action: '交换', gain: '皇家狮鹫 ×3', cost: '−5 木材、−5 矿石', isFree: false },
  },
  'elven_traders:sell_bulk_mats': {
    reqs: { wood: 6, ore: 6 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Sell', gain: '+2200 Gold', cost: '−6 Wood, −6 Ore', isFree: false }
      : { action: '出售', gain: '金币 +2200', cost: '−6 木材、−6 矿石', isFree: false },
  },
  'elven_traders:elven_elixir': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Elixir', gain: 'Max MP +2, Full Mana, +4 Move Today', cost: eventFreeText(l), isFree: true }
      : { action: '饮泉', gain: '永久魔力上限 +2、回满魔力、今日移动 +4', cost: eventFreeText(l), isFree: true },
  },
  'ancient_monolith:monolith_vision': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Resonate', gain: 'Reveal 14 Tiles, +150 XP', cost: eventFreeText(l), isFree: true }
      : { action: '共鸣', gain: '14 格视野、经验 +150', cost: eventFreeText(l), isFree: true },
  },
  'ancient_monolith:monolith_might': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Inscribe', gain: 'Permanent ATK +1, DEF +1', cost: eventFreeText(l), isFree: true }
      : { action: '铭刻', gain: '永久攻击 +1、防御 +1', cost: eventFreeText(l), isFree: true },
  },
  'fallen_paladin:claim_heirloom': {
    resolve: (state, l) => {
      const heroArts = Array.isArray(state?.hero?.artifacts) ? state.hero.artifacts : [];
      const pick = ['lion_banner', 'clover_luck', 'ring_haste', 'boots', 'book', 'sword', 'shield'].find(k => !heroArts.includes(k)) || 'sword';
      if (l === 'en') {
        const artEn = EVENT_ART_EN[pick] || ARTIFACTS_FULL[pick]?.name || pick;
        return { action: 'Claim', gain: `Artifact: ${artEn}`, cost: eventFreeText(l), isFree: true };
      }
      const artZh = ARTIFACTS_FULL[pick]?.name || pick;
      return { action: '承接', gain: `宝物【${artZh}】×1`, cost: eventFreeText(l), isFree: true };
    },
  },
  'fallen_paladin:honor_guard': {
    reqs: { gold: 400, unit: 'swordsman2' },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Honor', gain: '4 Crusaders', cost: '−400 Gold', isFree: false }
      : { action: '厚葬', gain: '十字军 ×4', cost: '−400 金', isFree: false },
  },
  'royal_festival:festival_levy': {
    reqs: { unit: st => st?.barracksUpgraded ? 'pikeman2' : 'pikeman' },
    resolve: (state, l) => {
      const up = !!state?.barracksUpgraded;
      return l === 'en'
        ? { action: 'Enlist', gain: `18 ${up ? 'Halberdiers' : 'Pikemen'}`, cost: eventFreeText(l), isFree: true }
        : { action: '募兵', gain: `${up ? '精锐枪兵' : '枪兵'} ×18`, cost: eventFreeText(l), isFree: true };
    },
  },
  'royal_festival:festival_treasury': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Collect Tax', gain: '+1500 Gold, +4 Wood, +4 Ore', cost: eventFreeText(l), isFree: true }
      : { action: '征税', gain: '金币 +1500、木材 +4、矿石 +4', cost: eventFreeText(l), isFree: true },
  },
  'shadow_spy:buy_intel': {
    reqs: { gold: 500 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Buy Intel', gain: 'Reveal Castles & Lair, +300 XP', cost: '−500 Gold', isFree: false }
      : { action: '购情报', gain: '揭晓敌堡与黑龙视野、经验 +300', cost: '−500 金', isFree: false },
  },
  'shadow_spy:capture_spy': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Capture', gain: '+750 Gold, +120 XP', cost: eventFreeText(l), isFree: true }
      : { action: '缴获', gain: '金币 +750、经验 +120', cost: eventFreeText(l), isFree: true },
  },
  'celestial_comet:comet_mana': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Overcharge', gain: '2× Max MP Overcharge, +220 XP', cost: eventFreeText(l), isFree: true }
      : { action: '汲魔', gain: '魔力超载至 2× 上限、经验 +220', cost: eventFreeText(l), isFree: true },
  },
  'celestial_comet:comet_ore': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Mine', gain: '+10 Ore, +1200 Gold', cost: eventFreeText(l), isFree: true }
      : { action: '开采', gain: '矿石 +10、金币 +1200', cost: eventFreeText(l), isFree: true },
  },
  'wandering_paladins:hire_crusaders': {
    reqs: { gold: 1100 },
    resolve: (state, l) => {
      const army = Array.isArray(state?.hero?.army) ? state.hero.army : [];
      const toGarrison = !army.some(a => a?.type === 'swordsman2') && army.length >= 7;
      if (l === 'en') {
        return { action: 'Hire', gain: toGarrison ? '4 Crusaders (Garrison)' : '4 Crusaders', cost: '−1100 Gold', isFree: false };
      }
      return { action: '礼聘', gain: toGarrison ? '十字军 ×4（入驻守军）' : '十字军 ×4', cost: '−1100 金', isFree: false };
    },
  },
  'wandering_paladins:paladin_blessing': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Blessing', gain: 'Permanent DEF +1, +12% Morale/Luck Next Battle', cost: eventFreeText(l), isFree: true }
      : { action: '祝祷', gain: '永久防御 +1、下战士气/幸运 +12%', cost: eventFreeText(l), isFree: true },
  },
  'elven_fletcher:craft_quiver': {
    reqs: { gold: 900 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Craft', gain: `Artifact: ${EVENT_ART_EN.quiver_eternal}`, cost: '−900 Gold', isFree: false }
      : { action: '锻制', gain: '宝物【永恒星羽箭袋】', cost: '−900 金', isFree: false },
  },
  'elven_fletcher:accept_timber': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Accept', gain: '+8 Wood, +500 Gold, +150 XP', cost: eventFreeText(l), isFree: true }
      : { action: '收下', gain: '木材 +8、金币 +500、经验 +150', cost: eventFreeText(l), isFree: true },
  },
  'coastal_shipwreck:salvage_gold': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Salvage', gain: '+1500 Gold, +5 Wood', cost: eventFreeText(l), isFree: true }
      : { action: '打捞', gain: '金币 +1500、木材 +5', cost: eventFreeText(l), isFree: true },
  },
  'coastal_shipwreck:salvage_charts': {
    reqs: { gold: 400 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Sea Charts', gain: 'Reveal 14 Tiles, +1 Max Move, +2 Move Today', cost: '−400 Gold', isFree: false }
      : { action: '研图', gain: '14 格视野、永久移动上限 +1、今日移动 +2', cost: '−400 金', isFree: false },
  },
  'obelisk_scholar:scholar_lore': {
    reqs: { gold: 600 },
    resolve: (_s, l) => l === 'en'
      ? { action: 'Sponsor', gain: 'Max MP +4, Full Mana, +260 XP, Reveal 10 Tiles', cost: '−600 Gold', isFree: false }
      : { action: '赞助', gain: '魔力上限 +4、回满魔力、经验 +260、10 格视野', cost: '−600 金', isFree: false },
  },
  'obelisk_scholar:scholar_relic_sell': {
    resolve: (_s, l) => l === 'en'
      ? { action: 'Sell', gain: '+8 Ore, +6 Wood, +600 Gold', cost: eventFreeText(l), isFree: true }
      : { action: '转售', gain: '矿石 +8、木材 +6、金币 +600', cost: eventFreeText(l), isFree: true },
  },
};

function computeEventDisabledReason(reqs, state, l) {
  const reasons = [];
  if (reqs) {
    const gold = Math.max(0, Number(state?.res?.gold) || 0);
    const wood = Math.max(0, Number(state?.res?.wood) || 0);
    const ore = Math.max(0, Number(state?.res?.ore) || 0);
    const army = Array.isArray(state?.hero?.army) ? state.hero.army : [];
    if (reqs.gold && gold < reqs.gold) {
      reasons.push(tForLang(l, 'ev.needGold', '还差{n}金').replace('{n}', String(Math.ceil(reqs.gold - gold))));
    }
    if (reqs.wood && wood < reqs.wood) {
      reasons.push(tForLang(l, 'ev.needWood', '还差{n}木材').replace('{n}', String(Math.ceil(reqs.wood - wood))));
    }
    if (reqs.ore && ore < reqs.ore) {
      reasons.push(tForLang(l, 'ev.needOre', '还差{n}矿石').replace('{n}', String(Math.ceil(reqs.ore - ore))));
    }
    const reqUnit = typeof reqs.unit === 'function' ? reqs.unit(state) : reqs.unit;
    if (reqUnit && !army.some(a => a?.type === reqUnit) && army.length >= 7) {
      reasons.push(tForLang(l, 'ev.armyFull', '军团已满'));
    }
  }
  return reasons.length ? reasons.join(' · ') : tForLang(l, 'ev.unavailable', '条件不足');
}

export function getEventChoicePreview(ev, ch, state, lang = getLang()) {
  const l = lang === 'en' ? 'en' : 'zh';
  let canPick = true;
  if (ch?.canPick) {
    try { canPick = !!ch.canPick(state); } catch (e) { canPick = false; }
  }
  const key = (ev?.id && ch?.id) ? `${ev.id}:${ch.id}` : '';
  const entry = key ? EVENT_PREVIEW_MAP[key] : null;
  if (!entry) {
    const disabledReason = canPick ? '' : computeEventDisabledReason(null, state, l);
    return {
      mapped: false,
      canPick,
      action: '',
      gain: '',
      cost: '',
      costKind: canPick ? 'free' : 'lock',
      disabledReason,
      isFree: true,
    };
  }
  const resolved = entry.resolve(state, l);
  const disabledReason = canPick ? '' : computeEventDisabledReason(entry.reqs, state, l);
  const costKind = !canPick ? 'lock' : (resolved.isFree ? 'free' : 'cost');
  return {
    mapped: true,
    canPick,
    action: resolved.action,
    gain: resolved.gain,
    cost: resolved.cost,
    costKind,
    disabledReason,
    isFree: !!resolved.isFree,
  };
}

export function calcDiplomacyPreview(obj, canJoin, lang = getLang()) {
  const l = lang === 'en' ? 'en' : 'zh';
  const en = l === 'en';
  const stacks = Array.isArray(obj?.data?.stacks) ? obj.data.stacks : [];
  const lead = stacks[0] || null;
  const leadType = lead?.type || '';
  const leadCount = Math.max(0, Number(lead?.count) || 0);
  const reward = Math.max(0, Number(obj?.data?.reward) || 0);
  const halfGold = Math.round(reward * 0.5);
  const xpGain = Math.round(stacks.reduce((s, st) => s + (UNITS[st?.type]?.hp || 0) * (Number(st?.count) || 0), 0) / 8);
  const joinOk = !!canJoin;
  const uZh = lead ? (UNITS[leadType]?.name || leadType) : '野怪';
  const uEn = lead ? eventUnitEn(leadType, leadCount) : 'Creatures';
  let subtitle = '';
  if (stacks.length > 1 && joinOk) {
    subtitle = en
      ? `Foes cower — only lead stack (${leadCount} ${uEn}) can join`
      : `敌军畏惧避战，仅首队 ${uZh}×${leadCount} 可归顺`;
  } else if (joinOk) {
    subtitle = en
      ? `${leadCount} ${uEn} cower and offer to join your banner`
      : `${uZh}×${leadCount} 畏惧避战，愿放下武器归顺`;
  } else if (stacks.length > 1) {
    subtitle = en
      ? `Lead ${leadCount} ${uEn} cower and offer gold to flee`
      : `首队 ${uZh}×${leadCount} 率众避战，愿弃金逃散`;
  } else {
    subtitle = en
      ? `${leadCount} ${uEn} cower and offer gold to flee`
      : `${uZh}×${leadCount} 畏惧避战，愿弃金逃散`;
  }
  const noFight = tForLang(l, 'dip.noFight', '免战、0经验');
  const option1 = joinOk
    ? {
        action: tForLang(l, 'dip.recruit', '招安'),
        gain: en ? `${leadCount} ${uEn}, +${halfGold} Gold` : `${uZh}×${leadCount}、+${halfGold}金`,
        tradeoff: noFight,
      }
    : {
        action: tForLang(l, 'dip.flee', '放行'),
        gain: en ? `+${halfGold} Gold` : `+${halfGold}金`,
        tradeoff: noFight,
      };
  const option2 = {
    action: tForLang(l, 'dip.fight', '开战'),
    gain: en ? `Win: ${reward} Gold, +${xpGain} XP` : `胜利获${reward}金、+${xpGain}经验`,
    risk: tForLang(l, 'dip.casualtyRisk', '可能战损'),
  };
  return {
    leadType,
    leadCount,
    stackCount: stacks.length,
    reward,
    halfGold,
    xpGain,
    canJoin: joinOk,
    subtitle,
    option1,
    option2,
  };
}

export function getArtifactSetStatus(artKey, state) {
  const def = ARTIFACTS_FULL[artKey];
  const setKey = def?.set || null;
  const setDef = (setKey && ARTIFACT_SETS[setKey]) ? ARTIFACT_SETS[setKey] : null;
  const eqSet = new Set(state?.hero?.artifacts || []);
  const hasSelfEquipped = eqSet.has(artKey);
  if (!setKey || !setDef) {
    return {
      setKey: null, setDef: null, mode: 'none', eqCnt: 0, need: 0,
      hasSelfEquipped, inStash: false, inAllyHero: false, hasOther: false,
      stashIdx: -1, allyHeroId: null, allyHeroName: null,
    };
  }
  const need = setDef.need || 2;
  let eqCnt = 0;
  for (const k of eqSet) {
    if (ARTIFACTS_FULL[k]?.set === setKey) eqCnt++;
  }
  const stash = Array.isArray(state?.relicStash) ? state.relicStash : [];
  let stashIdx = -1;
  for (let i = 0; i < stash.length; i++) {
    const k = stash[i];
    if (k && k !== artKey && !eqSet.has(k) && ARTIFACTS_FULL[k]?.set === setKey) {
      stashIdx = i;
      break;
    }
  }
  const inStash = stashIdx >= 0;
  let inAllyHero = false;
  let allyHeroId = null;
  let allyHeroName = null;
  const heroes = Array.isArray(state?.heroes) ? state.heroes : [];
  for (const oh of heroes) {
    if (!oh || oh === state?.hero) continue;
    for (const k of (oh.artifacts || [])) {
      if (k && k !== artKey && !eqSet.has(k) && ARTIFACTS_FULL[k]?.set === setKey) {
        inAllyHero = true;
        allyHeroId = oh.id ?? null;
        allyHeroName = heroShortName(oh);
        break;
      }
    }
    if (inAllyHero) break;
  }
  const hasOther = inStash || inAllyHero;
  let mode = 'zero';
  if (eqCnt >= need) mode = 'active';
  else if (eqCnt === need - 1 && !hasSelfEquipped) mode = 'completes';
  else if (eqCnt === 0 && hasOther) mode = 'in_kingdom';
  else if (eqCnt >= 1 && hasSelfEquipped) mode = 'duplicate';
  return {
    setKey, setDef, mode, eqCnt, need,
    hasSelfEquipped, inStash, inAllyHero, hasOther,
    stashIdx, allyHeroId, allyHeroName,
  };
}

export function findStashResonanceMatches(hero, relicStash) {
  const eqSet = new Set(hero?.artifacts || []);
  const stash = Array.isArray(relicStash) ? relicStash : [];
  const { setCounts } = getHeroSetSummary(hero);
  const completableStashIndices = new Set();
  const plan = [];
  const setKeys = [];
  for (const sk of Object.keys(ARTIFACT_SETS)) {
    const need = ARTIFACT_SETS[sk]?.need || 2;
    const c = setCounts[sk] || 0;
    if (!(c > 0 && c < need)) continue;
    let pickedForSet = false;
    for (let si = 0; si < stash.length; si++) {
      const ak = stash[si];
      if (!ak || eqSet.has(ak) || ARTIFACTS_FULL[ak]?.set !== sk) continue;
      completableStashIndices.add(si);
      if (!pickedForSet) {
        pickedForSet = true;
        plan.push({ stashIdx: si, artKey: ak, setKey: sk });
        setKeys.push(sk);
      }
    }
  }
  return { plan, setKeys, completableStashIndices };
}

export function rollRestockArtifacts(state, rng = Math.random) {
  const owned = getKingdomOwnedArtifacts(state);
  const allKeys = Object.keys(ARTIFACTS_FULL);
  const unownedPool = allKeys.filter(k => !owned.has(k));
  const pickIdx = (len) => Math.max(0, Math.min(len - 1, Math.floor(rng() * len)));
  const collectMissingMates = (heroList) => {
    const cands = [];
    const seen = new Set();
    for (const h of heroList) {
      if (!h) continue;
      const sum = getHeroSetSummary(h);
      for (const sk of sum.partialSets) {
        for (const ak of allKeys) {
          if (ARTIFACTS_FULL[ak]?.set === sk && !owned.has(ak) && !seen.has(ak)) {
            seen.add(ak);
            cands.push(ak);
          }
        }
      }
    }
    return cands;
  };
  const primaryCands = state?.hero ? collectMissingMates([state.hero]) : [];
  const otherHeroes = Array.isArray(state?.heroes) ? state.heroes.filter(h => h && h !== state?.hero) : [];
  const pityCands = primaryCands.length ? primaryCands : collectMissingMates(otherHeroes);
  const picks = [];
  const pickedSet = new Set();
  if (pityCands.length > 0) {
    const p = pityCands[pickIdx(pityCands.length)];
    picks.push(p);
    pickedSet.add(p);
  }
  const remUnowned = unownedPool.filter(k => !pickedSet.has(k));
  while (picks.length < 3 && remUnowned.length > 0) {
    const k = remUnowned.splice(pickIdx(remUnowned.length), 1)[0];
    picks.push(k);
    pickedSet.add(k);
  }
  const remAll = allKeys.filter(k => !pickedSet.has(k));
  while (picks.length < 3 && remAll.length > 0) {
    const k = remAll.splice(pickIdx(remAll.length), 1)[0];
    picks.push(k);
    pickedSet.add(k);
  }
  return picks;
}

export function wouldSellingEquippedBreakSet(hero, artKey) {
  const sk = ARTIFACTS_FULL[artKey]?.set;
  const sd = sk && ARTIFACT_SETS[sk];
  if (!sd) return false;
  const arts = Array.isArray(hero?.artifacts) ? hero.artifacts : [];
  let copies = 0;
  for (const k of arts) {
    if (k === artKey) copies++;
  }
  if (copies !== 1) return false;
  const need = sd.need || 2;
  const distinct = new Set();
  for (const k of arts) {
    if (ARTIFACTS_FULL[k]?.set === sk) distinct.add(k);
  }
  return distinct.size >= need && (distinct.size - 1) < need;
}

export class UI {
  constructor(handlers) {
    this.h = handlers;
    this.selectedScenario = 'classic';
    this.selectedClass = 'paladin';
    this.selectedMutators = new Set();
    this._inboundSeed = null;
    this._inboundHasSave = false;
    this._inboundNoteEl = null;
    this._lastSaveBrief = null;
    this._startSaveBriefEl = null;
    this._lastStartSlots = [];
    this._startSaveArchiveBtn = null;
    this._startCrownSummaryEl = null;
    this.questCollapsed = true;
    this.els = {
      topbar: $('topbar'), day: $('day'), weekBadge: $('week-badge'),
      rGold: $('r-gold'), rWood: $('r-wood'), rOre: $('r-ore'),
      herobar: $('herobar'), heroInfo: $('hero-info'), army: $('army'),
      heroTabs: $('hero-tabs'),
      mpFill: $('mp-fill'), mpText: $('mp-text'),
      battlebar: $('battlebar'), queue: $('queue'), activeInfo: $('active-info'),
      btnWait: $('btn-wait'), btnDefend: $('btn-defend'), btnSpell: $('btn-spell'),
      btnUlt: $('btn-hero-ult'),
      btnAuto: $('btn-auto'), btnQuick: $('btn-quick-resolve'), btnSpeed: $('btn-speed'),
      warMachinesBar: $('war-machines-bar'),
      battleHint: $('battle-hint'),
      toasts: $('toasts'), achToasts: $('ach-toasts'), floaters: $('floaters'), labels: $('labels'),
      modal: $('modal'), modalBox: $('modal-box'),
      townScreen: $('town-screen'), townHeader: $('town-header'),
      townWhisper: $('town-whisper'),
      townBuildBanner: $('town-build-banner'),
      townHoverPin: $('town-hover-pin'), townBpPanel: $('town-blueprint-panel'),
      townDrawer: $('town-drawer'), townQuickPills: $('town-quick-pills'),
      townHotkeyStrip: $('town-hotkey-strip'),
      townShowcaseExit: $('town-showcase-exit'),
      townDock: $('town-dock'),
      startScreen: $('start-screen'), hint: $('hint'),
      questTracker: $('quest-tracker'), qtBody: $('qt-body'),
    };
    // 无障碍实时播报区域语义化（通知与成就弹条）
    for (const liveEl of [this.els.toasts, this.els.achToasts]) {
      if (liveEl) {
        liveEl.setAttribute('role', 'status');
        liveEl.setAttribute('aria-live', 'polite');
        liveEl.setAttribute('aria-atomic', 'false');
      }
    }

    // 注入 SVG 图标到顶部资源栏
    document.querySelectorAll('.res-ico[data-ico]').forEach(el => {
      el.innerHTML = icon(el.dataset.ico, 15);
    });
    // 将多英雄快捷切换条无缝停靠至英雄栏顶缘（单英雄时隐藏零干扰，2+ 英雄时一点击切）
    if (this.els.herobar && this.els.heroTabs && this.els.heroTabs.parentElement !== this.els.herobar) {
      this.els.herobar.prepend(this.els.heroTabs);
    }

    // 绑定按钮
    this._lastTouchAt = 0;
    this._modalRerender = null;
    this._isRerenderingModal = false;
    this._spellMenuRender = null;
    this._hudMemo = Object.create(null);
    this.questSideExpanded = false;
    this._domPerfStats = {
      hudSkips: 0,
      hudWrites: 0,
      hoverPinHtmlSkips: 0,
      hoverPinHtmlWrites: 0,
      hoverPinFullSkips: 0,
      tooltipHtmlSkips: 0,
      tooltipHtmlWrites: 0,
      tooltipFullSkips: 0,
    };
    this._townHoverMemo = null;
    this._tooltipCache = { html: '', w: 280, h: 96, vw: 0, vh: 0, fx: null, fy: null, visible: false };
    this._battleLogUserOpened = false;
    this._battleLogUserClosed = false;
    this._lastTownDockH = null;
    this._initPerfMode();
    if (typeof window !== 'undefined' && typeof document !== 'undefined'
      && window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches) {
      document.body?.classList?.add('is-touch-ui');
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'touch') {
          this._lastTouchAt = performance.now();
          document.body?.classList?.add('is-touch-ui');
        } else if (e.pointerType === 'mouse'
          && !(typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)')?.matches)) {
          document.body?.classList?.remove('is-touch-ui');
        }
        this.hideTooltip();
      }, { passive: true, capture: true });
      document.addEventListener('touchstart', () => {
        this._lastTouchAt = performance.now();
        document.body?.classList?.add('is-touch-ui');
        this.hideTooltip();
      }, { passive: true, capture: true });
    }
    $('btn-endturn').onclick = () => handlers.onEndTurn();
    this.els.btnWait.onclick = () => handlers.onWait();
    this.els.btnDefend.onclick = () => handlers.onDefend();
    this.els.btnSpell.onclick = () => handlers.onSpell();
    if (this.els.btnUlt) this.els.btnUlt.onclick = () => handlers.onHeroUltimate?.();
    if (this.els.btnAuto) this.els.btnAuto.onclick = () => handlers.onAutoBattle?.();
    if (this.els.btnQuick) this.els.btnQuick.onclick = () => handlers.onQuickResolve?.();
    if (this.els.btnSpeed) this.els.btnSpeed.onclick = () => handlers.onCycleSpeed?.();
    const btnUndo = $('btn-undo');
    if (btnUndo) btnUndo.onclick = () => handlers.onUndo?.();
    const btnAdv = $('btn-adv-spell');
    if (btnAdv) btnAdv.onclick = () => handlers.onAdventureSpell?.();
    const btnCenter = $('btn-hero-center');
    if (btnCenter) btnCenter.onclick = () => handlers.onCenterHero?.();
    const btnSleep = $('btn-hero-sleep');
    if (btnSleep) btnSleep.onclick = () => handlers.onToggleHeroSleep?.();

    const seedInput = $('map-seed');
    const randSeedBtn = $('btn-rand-seed');
    if (randSeedBtn && seedInput) {
      randSeedBtn.onclick = () => {
        const words = ['DRAGON', 'AVALON', 'THRONE', 'GRIFFIN', 'CROWN', 'VALHALLA', 'SOLARIS', 'MITHRIL'];
        seedInput.value = `${words[Math.floor(Math.random() * words.length)]}-${Math.floor(100 + Math.random() * 900)}`;
      };
    }

    document.querySelectorAll('button[data-diff]').forEach(btn => {
      btn.onclick = () => {
        const rawSeed = seedInput ? seedInput.value.trim() : '';
        handlers.onStart(btn.dataset.diff, {
          scenario: this.selectedScenario,
          heroClass: this.selectedClass,
          mapSeed: rawSeed || null,
          mutators: [...this.selectedMutators],
        }, btn);
      };
    });
    $('btn-continue-save').onclick = () => handlers.onContinueSave?.($('btn-continue-save'));
    $('btn-retreat').onclick = () => handlers.onRetreat();
    $('btn-settings').onclick = () => handlers.onSettings();

    // 新增顶部与开始画面功能按钮
    const bindClick = (id, fn) => { const el = $(id); if (el) el.onclick = fn; };
    bindClick('btn-castle-quick', () => handlers.onOpenCastle?.());
    bindClick('btn-hero-sheet', () => handlers.onOpenHeroSheet?.());
    bindClick('btn-kingdom', () => handlers.onOpenKingdom?.());
    bindClick('btn-codex', () => this.openCodex());
    bindClick('btn-achievements', () => handlers.onOpenAchievements?.());
    bindClick('btn-mute-quick', () => handlers.onToggleMute?.());
    bindClick('btn-start-codex', () => this.openCodex());
    bindClick('btn-start-campaign', () => this.openCampaignModal((ch, bonus) => handlers.onStartCampaign?.(ch, this.selectedClass, bonus)));
    const customBtn = $('btn-start-custom');
    const moreBtn = $('btn-start-more');
    const customPanel = $('start-custom-panel');
    const morePanel = $('start-more-panel');
    const syncStartPanelsAria = () => {
      if (customBtn) customBtn.setAttribute('aria-expanded', customPanel && !customPanel.classList.contains('hidden') ? 'true' : 'false');
      if (moreBtn) moreBtn.setAttribute('aria-expanded', morePanel && !morePanel.classList.contains('hidden') ? 'true' : 'false');
    };
    syncStartPanelsAria();
    bindClick('btn-start-recommended', () => handlers.onStartRecommended?.($('btn-start-recommended')));
    bindClick('btn-start-custom', () => {
      if (!customPanel) return;
      const willOpen = customPanel.classList.contains('hidden');
      customPanel.classList.toggle('hidden', !willOpen);
      if (willOpen && morePanel) morePanel.classList.add('hidden');
      syncStartPanelsAria();
    });
    bindClick('btn-start-more', () => {
      if (!morePanel) return;
      const willOpen = morePanel.classList.contains('hidden');
      morePanel.classList.toggle('hidden', !willOpen);
      if (willOpen && customPanel) customPanel.classList.add('hidden');
      syncStartPanelsAria();
    });
    const startScreenEl = this.els.startScreen || $('start-screen');
    if (startScreenEl && !startScreenEl.dataset?.startEscBound && typeof document !== 'undefined') {
      if (startScreenEl.dataset) startScreenEl.dataset.startEscBound = '1';
      document.addEventListener('keydown', (e) => {
        if (e.code !== 'Escape' && e.key !== 'Escape') return;
        const ss = this.els.startScreen || $('start-screen');
        if (!ss || ss.classList.contains('hidden')) return;
        if (this.isModalOpen() || document.body?.classList.contains('photo-mode')) return;
        const cPanel = $('start-custom-panel');
        const mPanel = $('start-more-panel');
        const customOpen = !!(cPanel && !cPanel.classList.contains('hidden'));
        const moreOpen = !!(mPanel && !mPanel.classList.contains('hidden'));
        if (!customOpen && !moreOpen) return;
        e.preventDefault();
        e.stopPropagation();
        this.hideTooltip();
        if (customOpen) cPanel.classList.add('hidden');
        if (moreOpen) mPanel.classList.add('hidden');
        syncStartPanelsAria();
        const returnBtn = customOpen ? $('btn-start-custom') : $('btn-start-more');
        returnBtn?.focus?.({ preventScroll: true });
      });
    }
    const paBtn = $('btn-primary-action');
    if (paBtn) {
      paBtn.onclick = () => {
        this.h.onPrimaryActionPreview?.(false);
        this.hideTooltip();
        this.h.onPrimaryAction?.();
      };
      if (!paBtn.dataset?.paPreviewBound) {
        if (paBtn.dataset) paBtn.dataset.paPreviewBound = '1';
        paBtn.addEventListener?.('pointerenter', () => {
          if (!paBtn.disabled) this.h.onPrimaryActionPreview?.(true);
        });
        paBtn.addEventListener?.('pointerleave', () => {
          this.h.onPrimaryActionPreview?.(false);
        });
        paBtn.addEventListener?.('focus', () => {
          let vis = true;
          try { if (typeof paBtn.matches === 'function') vis = paBtn.matches(':focus-visible'); } catch (e) {}
          if (vis && !paBtn.disabled) this.h.onPrimaryActionPreview?.(true);
        });
        paBtn.addEventListener?.('blur', () => {
          this.h.onPrimaryActionPreview?.(false);
        });
      }
    }
    bindClick('btn-battle-aux-toggle', () => {
      const bb = this.els.battlebar || $('battlebar');
      const btn = $('btn-battle-aux-toggle');
      if (!bb || !btn) return;
      const open = bb.classList.toggle('aux-open');
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      this._syncBattlebarClearance();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => this._syncBattlebarClearance());
      playRichSfx('ui_tab');
    });
    $('btn-start-campaign')?.classList.remove('btn-primary');
    const openArenaHub = () => this.openArenaIntroModal(
      opts => handlers.onStartArena?.(this.selectedClass, opts),
      () => this.openSkirmishModal(cfg => handlers.onStartSkirmish?.(cfg), openArenaHub)
    );
    bindClick('btn-start-arena', openArenaHub);
    bindClick('btn-start-ach', () => handlers.onOpenAchievements?.());
    bindClick('btn-start-help', () => this.openHelp());
    bindClick('btn-lang-toggle', () => {
      setLang(getLang() === 'zh' ? 'en' : 'zh');
      // 标题页同步呈现指挥官军衔与成就达成进度
      this.syncStartProgressTooltips();
      this.renderStartPickers();
      this.syncStartSaveBrief?.();
      this.syncStartSaveArchiveBtn?.();
      this.syncInboundSeedUi?.();
      handlers.onLangChange?.();
      this._upgradeCustomTooltipsIn(this.els.startScreen);
      this.toast(getLang() === 'en' ? 'Switched to English UI' : '已切换为简体中文界面', 'good');
    });
    bindClick('btn-log-toggle', () => this.toggleBattleLog());
    bindClick('btn-cam-preset', () => handlers.onCycleCamera?.());
    bindClick('btn-threat-all', () => handlers.onToggleThreatOverlay?.());
    if (this.els.qtBody) this.els.qtBody.classList.toggle('hidden', this.questCollapsed);
    const qtBtnInit = $('qt-toggle');
    if (qtBtnInit) {
      qtBtnInit.setAttribute('aria-controls', 'qt-body');
      qtBtnInit.textContent = this.questCollapsed ? '+' : '−';
      qtBtnInit.setAttribute('aria-expanded', this.questCollapsed ? 'false' : 'true');
    }
    bindClick('qt-toggle', () => {
      this.questCollapsed = !this.questCollapsed;
      if (this.els.qtBody) this.els.qtBody.classList.toggle('hidden', this.questCollapsed);
      const t = $('qt-toggle');
      if (t) {
        t.textContent = this.questCollapsed ? '+' : '−';
        t.setAttribute('aria-expanded', this.questCollapsed ? 'false' : 'true');
      }
    });

    // 渲染标题页剧本与职业选择器并应用语言偏好
    this.syncStartSaveArchiveBtn([]);
    this.syncStartProgressTooltips();
    this.renderStartPickers();
    this._bindBattleActionTooltips();
    this._bindOverworldTooltips();
    applyStaticI18n();
    this._bindStartAndModalCustomTooltips();
  }

  /** Wave 62: 将容器内任意原生 [title] 零损升级为 data-ctip + aria-label（彻底杜绝标题页与弹窗重复原生 OS 提示） */
  _upgradeCustomTooltipsIn(root) {
    if (!root || typeof root.querySelectorAll !== 'function') return 0;
    let upgraded = 0;
    const processEl = (el) => {
      if (!el || typeof el.getAttribute !== 'function') return;
      const raw = el.getAttribute('title');
      if (raw !== null) {
        const trimmed = raw.trim();
        el.removeAttribute('title');
        if (trimmed) {
          el.dataset.ctip = trimmed;
          if (!el.getAttribute('aria-label') && (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' || el.getAttribute('role') === 'tab' || el.tagName === 'INPUT')) {
            el.setAttribute('aria-label', trimmed);
          }
          upgraded++;
        }
      }
    };
    processEl(root);
    root.querySelectorAll('[title]').forEach(processEl);
    return upgraded;
  }

  /** Wave 62: 单点委托绑定标题页 (#start-screen) 与全弹窗 (#modal-box) 的 0px 防裁切自定义提示卡（0 document/window 泄漏） */
  _bindStartAndModalCustomTooltips() {
    if (typeof document === 'undefined') return;
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
    const formatTipHtml = (raw, el) => {
      const text = String(raw || '').trim();
      if (!text) return '';
      let head = '';
      let body = text;
      const nlIdx = text.indexOf('\n');
      if (nlIdx > 0 && nlIdx < 56) {
        head = text.slice(0, nlIdx).trim();
        body = text.slice(nlIdx + 1).trim();
      } else {
        const sep = text.match(/^([^：:·—]{2,36})[：:]\s*(.+)$/);
        if (sep) {
          head = sep[1].trim();
          body = sep[2].trim();
        } else {
          const fallbackHead = (el.querySelector?.('.pick-name-txt, .pick-name, b, .card-title')?.textContent || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 32);
          if (fallbackHead && fallbackHead !== text && text.length > fallbackHead.length + 4) {
            head = fallbackHead;
            body = text;
          }
        }
      }
      const idTag = el.id || el.dataset?.scen || el.dataset?.cls || el.dataset?.mut || el.dataset?.panoId || 'modal';
      return `<div class="tt-bat-act" data-ctip-card="${esc(idTag)}">` +
        (head ? `<div class="tt-bat-act-head"><span class="tt-bat-act-title">${esc(head)}</span></div>` : '') +
        `<div class="tt-bat-act-desc">${esc(body)}</div>` +
      `</div>`;
    };
    const wireRoot = (root, name) => {
      if (!root || root.dataset.ctipDelegated === '1') return;
      root.dataset.ctipDelegated = '1';
      this._upgradeCustomTooltipsIn(root);
      let activeTarget = null;
      const showFor = (target, isFocus) => {
        if (!target || document.body?.classList.contains('photo-mode')) return;
        if (isFocus && (performance.now() < (this._suppressFocusTipUntil || 0) || (target.matches && !target.matches(':focus-visible')))) return;
        const txt = (target.dataset?.ctip || '').trim();
        if (!txt) return;
        const rect = target.getBoundingClientRect();
        if (!rect || rect.width <= 0 || rect.height <= 0) return;
        activeTarget = target;
        const html = formatTipHtml(txt, target);
        if (!html) return;
        const sy = rect.top < 78 ? (rect.bottom - 4) : (rect.top - 10);
        this.showTooltip(rect.left + rect.width / 2 - 132, sy, html, { allowTouch: true });
      };
      root.addEventListener('mouseover', (e) => {
        const hit = e.target?.closest?.('[data-ctip]');
        if (!hit || !root.contains(hit)) {
          if (activeTarget) { activeTarget = null; this.hideTooltip(); }
          return;
        }
        if (hit !== activeTarget) showFor(hit, false);
      });
      root.addEventListener('mouseout', (e) => {
        if (!activeTarget) return;
        const next = e.relatedTarget?.closest?.('[data-ctip]');
        if (next === activeTarget) return;
        if (!next || !root.contains(next)) {
          activeTarget = null;
          this.hideTooltip();
        }
      });
      root.addEventListener('focusin', (e) => {
        const hit = e.target?.closest?.('[data-ctip]');
        if (hit && root.contains(hit)) showFor(hit, true);
      });
      root.addEventListener('focusout', () => {
        if (activeTarget) { activeTarget = null; this.hideTooltip(); }
      });
      root.addEventListener('click', () => {
        if (activeTarget) { activeTarget = null; this.hideTooltip(); }
      });
      if (typeof MutationObserver === 'function') {
        const mo = new MutationObserver(() => {
          this._upgradeCustomTooltipsIn(root);
        });
        mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] });
        this[`_ctipObs_${name}`] = mo;
      }
    };
    wireRoot(this.els.startScreen, 'start');
    wireRoot(this.els.modalBox, 'modal');
    wireRoot(this.els.townScreen, 'town');
  }

  /** Wave 63: 安全剪贴板复制（兼容 NotAllowedError 拒绝与非 HTTPS 环境，含焦点保留 textarea/execCommand 回退与微任务诚实回滚，零未捕获 Promise 拒绝） */
  copyTextSafe(text, { btn = null, onSuccess, onFail, onRevert } = {}) {
    const payload = String(text ?? '');
    const prevHtml = btn ? btn.innerHTML : null;
    let appliedOptimistic = false;
    let optimisticToastEl = null;
    let settled = false;
    const tryExecFallback = () => {
      try {
        if (typeof document === 'undefined' || !document.body) return false;
        const prevFocus = document.activeElement;
        const ta = document.createElement('textarea');
        ta.value = payload;
        ta.setAttribute('readonly', '');
        ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;pointer-events:none';
        document.body.appendChild(ta);
        ta.focus({ preventScroll: true });
        ta.select();
        const ok = !!(typeof document.execCommand === 'function' && document.execCommand('copy'));
        ta.remove();
        if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === 'function') {
          try { prevFocus.focus({ preventScroll: true }); } catch {}
        }
        return ok;
      } catch {
        return false;
      }
    };
    const showWarn = () => {
      if (onFail) { onFail(); return; }
      const en = getLang() === 'en';
      this.toast(en ? '⚠ Clipboard access restricted — please copy manually' : '⚠ 浏览器剪贴板权限受限，未能自动复制', 'warn');
    };
    const revertOptimistic = () => {
      if (!appliedOptimistic) return;
      appliedOptimistic = false;
      if (btn && btn.isConnected && prevHtml !== null) btn.innerHTML = prevHtml;
      if (optimisticToastEl && optimisticToastEl.isConnected) optimisticToastEl.remove();
      onRevert?.();
    };
    const runSuccess = (optimistic = false) => {
      if (optimistic) appliedOptimistic = true;
      const beforeLast = this.els?.toasts?.lastElementChild || null;
      onSuccess?.();
      const afterLast = this.els?.toasts?.lastElementChild || null;
      if (optimistic && afterLast && afterLast !== beforeLast) optimisticToastEl = afterLast;
    };
    let clipPromise = null;
    try {
      const cb = typeof navigator !== 'undefined' ? navigator.clipboard : null;
      if (cb && typeof cb.writeText === 'function') {
        clipPromise = Promise.resolve(cb.writeText(payload));
      }
    } catch {}
    if (tryExecFallback()) {
      settled = true;
      if (clipPromise) clipPromise.then(() => {}, () => {});
      runSuccess(false);
      return;
    }
    if (clipPromise) {
      runSuccess(true);
      clipPromise.then(
        () => { settled = true; },
        () => {
          if (settled) return;
          settled = true;
          if (tryExecFallback()) return;
          revertOptimistic();
          showWarn();
        }
      );
      return;
    }
    settled = true;
    showWarn();
  }

  /** Wave 61: 零 DOM [title] 兼容助手（确保 e2e .title 属性可读，同时浏览器永不弹出重复原生 OS tooltip） */
  _setCompatTitleProp(el, txt) {
    if (!el) return;
    el.removeAttribute('title');
    el.dataset.compatTitle = String(txt ?? '');
    if (!el.dataset.compatTitleDef) {
      el.dataset.compatTitleDef = '1';
      try {
        Object.defineProperty(el, 'title', {
          get: () => el.dataset.compatTitle || '',
          set: (v) => { el.dataset.compatTitle = String(v ?? ''); el.removeAttribute('title'); },
          configurable: true,
        });
      } catch {}
    }
  }

  /** Wave 61: 统一绑定大地图自定义 0px 防裁切提示卡（消除所有重复原生 title） */
  _attachOverworldTip(el, { id, key = '', titleFn, descFn, below = false }) {
    if (!el) return;
    el.dataset.btipBound = '1';
    el.removeAttribute('title');
    const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
    const show = (ev) => {
      if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
      if (ev?.type === 'focus' && (performance.now() < (this._suppressFocusTipUntil || 0) || (el.matches && !el.matches(':focus-visible')))) return;
      const rect = el.getBoundingClientRect();
      if (!rect || rect.width <= 0 || rect.height <= 0) return;
      const title = typeof titleFn === 'function' ? titleFn(el) : (el.dataset.otipT || '');
      const desc = typeof descFn === 'function' ? descFn(el) : (el.dataset.otipD || el.getAttribute('aria-label') || '');
      if (!title && !desc) return;
      const keyHtml = key ? `<kbd class="tt-bat-act-key">${key}</kbd>` : '';
      const html = `<div class="tt-bat-act" data-otip="${id || el.id || 'ow'}">` +
        `<div class="tt-bat-act-head"><span class="tt-bat-act-title">${esc(title)}</span>${keyHtml}</div>` +
        (desc ? `<div class="tt-bat-act-desc">${esc(desc)}</div>` : '') +
      `</div>`;
      const sy = below ? (rect.bottom - 4) : (rect.top - 10);
      this.showTooltip(rect.left + rect.width / 2 - 132, sy, html, { allowTouch: true });
    };
    const hide = () => this.hideTooltip();
    el.onmouseenter = show;
    el.onfocus = show;
    el.onmouseleave = hide;
    el.onblur = hide;
    if (!el.dataset.otipClickHide) {
      el.dataset.otipClickHide = '1';
      el.addEventListener('click', hide);
    }
  }

  /** Wave 61: 为大地图顶栏、任务追踪与底部英雄栏全部静态交互控件绑定自定义双语悬停提示卡 */
  _bindOverworldTooltips() {
    if (typeof document === 'undefined') return;
    const staticDefs = [
      { id: 'btn-day-phase',      key: '',       tKey: 'otip.dayPhase.t',      dKey: 'tip.dayPhase',      below: true },
      { id: 'week-badge',         key: '',       tKey: 'tip.weekBadge',        dKey: 'tip.weekBadge',     below: true },
      { id: 'btn-castle-quick',   key: 'C',      tKey: 'otip.castle.t',        dKey: 'tip.castle',        below: true },
      { id: 'btn-hero-sheet',     key: 'H',      tKey: 'otip.hero.t',          dKey: 'tip.hero',          below: true },
      { id: 'btn-kingdom',        key: 'K',      tKey: 'otip.kingdom.t',       dKey: 'tip.kingdom',       below: true },
      { id: 'btn-codex',          key: 'B',      tKey: 'otip.codex.t',         dKey: 'tip.codex',         below: true },
      { id: 'btn-achievements',   key: '',       tKey: 'otip.ach.t',           dKey: 'tip.ach',           below: true },
      { id: 'btn-mute-quick',     key: '',       tKey: 'otip.mute.t',          dKey: 'tip.mute',          below: true },
      { id: 'btn-settings',       key: 'ESC',    tKey: 'otip.settings.t',      dKey: 'tip.settings',      below: true },
      { id: 'btn-endturn',        key: 'Space',  tKey: 'otip.endturn.t',       dKey: 'otip.endturn.t',    below: true },
      { id: 'qt-toggle',          key: '',       tKey: 'otip.qtToggle.t',      dKey: 'tip.qtToggle',      below: true },
      { id: 'btn-undo',           key: 'Ctrl+Z', tKey: 'otip.undo.t',          dKey: 'tip.undo',          below: false },
      { id: 'btn-adv-spell',      key: 'M',      tKey: 'otip.advSpell.t',      dKey: 'tip.advSpell',      below: false },
      { id: 'btn-hero-center',    key: 'F',      tKey: 'otip.heroCenter.t',    dKey: 'tip.heroCenter',    below: false },
      { id: 'btn-tile-interact',  key: '',       tKey: 'otip.tileInteract.t',  dKey: 'tip.tileInteract',  below: false },
      { id: 'btn-continue-route', key: 'G',      tKey: 'otip.continueRoute.t', dKey: 'tip.continueRoute', below: false },
      { id: 'btn-last-report',    key: '',       tKey: 'otip.lastReport.t',    dKey: 'tip.lastReport',    below: false },
      { id: 'btn-hero-sleep',     key: 'Z',      tKey: 'otip.heroSleep.t',     dKey: 'tip.heroSleep',     below: false },
    ];
    for (const def of staticDefs) {
      const el = $(def.id);
      if (!el) continue;
      this._attachOverworldTip(el, {
        id: def.id,
        key: def.key,
        below: def.below,
        titleFn: (node) => node.dataset.otipT || i18nT(def.tKey, def.id),
        descFn: (node) => node.dataset.otipD || i18nT(def.dKey, node.getAttribute('aria-label') || ''),
      });
    }
  }

  /** Wave 61: 为小地图内动态生成的【战略沙盘 T】按钮绑定自定义 0px 防裁切提示卡 */
  bindWorldmapButtonTooltip(wmBtn) {
    if (!wmBtn) return;
    this._attachOverworldTip(wmBtn, {
      id: 'btn-worldmap',
      key: 'T',
      below: false,
      titleFn: () => i18nT('otip.worldmap.t', '战略世界沙盘'),
      descFn: () => i18nT('map.worldmapTip', '打开全屏交互式战略世界沙盘 (T)'),
    });
  }

  /** Wave 19: 为战场主操作按钮绑定双语战术悬停提示卡（视口自动防裁切，点击/离焦/摄影模式/弹窗自动隐藏） */
  _bindBattleActionTooltips() {
    if (typeof document === 'undefined') return;
    const defs = [
      { id: 'btn-wait',          key: 'W', tKey: 'btip.wait.t',    dKey: 'btip.wait.d' },
      { id: 'btn-defend',        key: 'D', tKey: 'btip.defend.t',  dKey: 'btip.defend.d' },
      { id: 'btn-spell',         key: 'S', tKey: 'btip.spell.t',   dKey: 'btip.spell.d' },
      { id: 'btn-auto',          key: 'A', tKey: 'btip.auto.t',    dKey: 'btip.auto.d' },
      { id: 'btn-quick-resolve', key: 'Q', tKey: 'btip.quick.t',   dKey: 'btip.quick.d' },
      { id: 'btn-speed',         key: 'F', tKey: 'btip.speed.t',   dKey: 'btip.speed.d' },
      { id: 'btn-retreat',       key: 'R', tKey: 'btip.retreat.t', dKey: 'btip.retreat.d' },
      { id: 'btn-cam-preset',    key: 'V', tKey: 'btip.cam.t',     dKey: 'btip.cam.d' },
      { id: 'btn-threat-all',    key: 'T', tKey: 'btip.threat.t',  dKey: 'btip.threat.d' },
      { id: 'btn-log-toggle',    key: 'L', tKey: 'btip.log.t',     dKey: 'btip.log.d' },
    ];
    for (const def of defs) {
      const btn = $(def.id);
      if (!btn || btn.dataset.btipBound) continue;
      btn.dataset.btipBound = '1';
      btn.removeAttribute('title');
      const show = (ev) => {
        if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
        if (ev?.type === 'focus' && (performance.now() < (this._suppressFocusTipUntil || 0) || (btn.matches && !btn.matches(':focus-visible')))) return;
        const rect = btn.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;
        const title = i18nT(def.tKey, def.key);
        let desc = i18nT(def.dKey, '');
        if (def.id === 'btn-defend') {
          const defPct = Math.round(((DIFF?.defendBonus || 1.20) - 1) * 100);
          desc = desc.replace(/\+\d+%/, `+${defPct}%`);
        }
        const html = `<div class="tt-bat-act" data-btip="${def.id}">` +
          `<div class="tt-bat-act-head"><span class="tt-bat-act-title">${title}</span><kbd class="tt-bat-act-key">${def.key}</kbd></div>` +
          `<div class="tt-bat-act-desc">${desc}</div>` +
        `</div>`;
        this.showTooltip(rect.left + rect.width / 2 - 132, rect.top - 10, html, { allowTouch: true });
      };
      const hide = () => this.hideTooltip();
      btn.addEventListener('mouseenter', show);
      btn.addEventListener('focus', show);
      btn.addEventListener('mouseleave', hide);
      btn.addEventListener('blur', hide);
      btn.addEventListener('click', hide);
    }
    const bpBar = $('battle-power-bar');
    if (bpBar && !bpBar.dataset.btipBound) {
      bpBar.dataset.btipBound = '1';
      bpBar.removeAttribute('title');
      const showBp = () => {
        if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
        const rect = bpBar.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;
        const en = getLang() === 'en';
        const title = en ? '⚔ Balance of Power' : '⚔ 实时战场战力天平';
        const desc = bpBar.dataset.bpTip || (en
          ? 'Live strength comparison updated as stacks suffer losses, heal, or revive.'
          : '随双方部队伤亡、治疗与复活实时动态演算双方剩余战力对比。');
        const html = `<div class="tt-bat-act" data-btip="battle-power-bar">` +
          `<div class="tt-bat-act-head"><span class="tt-bat-act-title">${title}</span></div>` +
          `<div class="tt-bat-act-desc">${desc}</div>` +
        `</div>`;
        this.showTooltip(rect.left + rect.width / 2 - 132, rect.bottom + 96, html, { allowTouch: true });
      };
      bpBar.addEventListener('mouseenter', showBp);
      bpBar.addEventListener('mouseleave', () => this.hideTooltip());
    }
    const ultBtn = $('btn-hero-ult');
    if (ultBtn && !ultBtn.dataset.btipBound) {
      ultBtn.dataset.btipBound = '1';
      ultBtn.removeAttribute('title');
      const showUlt = (ev) => {
        if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
        if (ev?.type === 'focus' && (performance.now() < (this._suppressFocusTipUntil || 0) || (ultBtn.matches && !ultBtn.matches(':focus-visible')))) return;
        const rect = ultBtn.getBoundingClientRect();
        if (!rect || rect.width <= 0) return;
        const en = getLang() === 'en';
        const rawTxt = (ultBtn.textContent || '').replace(/\((?:E|已用|Used)\)\s*$/i, '').trim() || (en ? 'Hero Ultimate' : '英雄绝技');
        const used = ultBtn.dataset.ultUsed === '1';
        const statusHtml = used
          ? `<span class="tt-ult-pill tt-ult-used">${en ? 'Used' : '本战已用'}</span>`
          : `<span class="tt-ult-pill tt-ult-ready">${en ? 'Ready' : '就绪'}</span>`;
        const desc = ultBtn.getAttribute('aria-label') || i18nT('bat.tip.ult', '英雄绝技 (E)：释放当前职业专属战场王牌（每战一次）');
        const html = `<div class="tt-bat-act" data-btip="btn-hero-ult">` +
          `<div class="tt-bat-act-head"><span class="tt-bat-act-title">✦ ${rawTxt} ${statusHtml}</span><kbd class="tt-bat-act-key">E</kbd></div>` +
          `<div class="tt-bat-act-desc">${desc}</div>` +
        `</div>`;
        this.showTooltip(rect.left + rect.width / 2 - 132, rect.top - 10, html, { allowTouch: true });
      };
      const hideUlt = () => this.hideTooltip();
      ultBtn.addEventListener('mouseenter', showUlt);
      ultBtn.addEventListener('focus', showUlt);
      ultBtn.addEventListener('mouseleave', hideUlt);
      ultBtn.addEventListener('blur', hideUlt);
      ultBtn.addEventListener('click', hideUlt);
    }
  }

  /** 刷新主界面入口按钮的实时跨模式进度提示（军衔成就 / 三部曲章节 / 试炼塔纪录） */
  syncStartProgressTooltips() {
    const en = getLang() === 'en';
    const setStartTip = (el, txt) => {
      if (!el) return;
      el.removeAttribute('title');
      el.dataset.ctip = txt;
      el.setAttribute('aria-label', txt.replace(/\n/g, ' · '));
    };
    const achBtn = $('btn-start-ach');
    if (achBtn) {
      const pr = achievementProgress();
      const rk = getCommanderRank();
      setStartTip(achBtn, en
        ? `Career Achievements\nCommander Rank: ${rankTitle(rk.title)} · Achievements ${pr.done}/${pr.total}`
        : `生涯成就名人堂\n当前军衔：${rk.title}（成就 ${pr.done}/${pr.total}）`);
    }
    const campBtn = $('btn-start-campaign');
    if (campBtn) {
      const cp = loadCampaign();
      const clr = [1, 2, 3].filter(n => !!cp.cleared?.[n]).length;
      setStartTip(campBtn, en
        ? `Story Campaign\nAge of Thrones Trilogy: ${clr}/3 Chapters Cleared`
        : `剧情战役\n《王座纪元三部曲》进度：已通关 ${clr}/3 章`);
    }
    const arenaBtn = $('btn-start-arena');
    if (arenaBtn) {
      const ar = loadArenaRecord();
      const run = loadArenaRun();
      setStartTip(arenaBtn, en
        ? `Endless Arena Tower\nBest: ${ar.bestWave ? `Wave ${ar.bestWave}` : 'None'}${run ? ` (Saved Wave ${run.wave} ready)` : ''}`
        : `无尽试炼塔\n最高纪录：${ar.bestWave ? `第 ${ar.bestWave} 层` : '暂未登塔'}${run ? `（存有第 ${run.wave} 层断点进度）` : ''}`);
    }
    setStartTip($('btn-start-codex'), en
      ? 'Royal Codex\nBrowse all 16 units, 21 spells, 18 artifacts, 22 landmarks & 12 heroes.'
      : '帝国图鉴百科\n查阅全 16 兵种、21 法术、18 传奇宝物、22 奇观与 12 英雄档案。');
    setStartTip($('btn-start-help'), en
      ? 'Field Guide\nLearn combat mechanics, flanking bonuses, hotkeys & Steam Deck controls.'
      : '玩法指南\n快速掌握大地图探索、六边形战场夹击与全快捷键 / 手柄操作。');
    const diffTips = {
      easy:   en ? 'Easy Difficulty\nGenerous starting treasury and relaxed enemy pacing for exploration.' : '简单难度\n充裕开局资源与温和敌军攻势，适合轻松探索世界。',
      normal: en ? 'Normal Difficulty (Recommended)\nBalanced classic Heroes 3 economy and tactical challenge.' : '普通难度（推荐）\n经典英雄无敌 3 平衡经济与标准策略对抗体验。',
      hard:   en ? 'Hard Difficulty\nFierce enemy armies and tighter economy for veteran strategists.' : '困难难度\n更强敌军编成与紧凑经济节奏，献给硬核战略宗师。',
    };
    this.els.startScreen?.querySelectorAll('.diff-btn[data-diff]').forEach(btn => {
      const tStr = diffTips[btn.dataset.diff];
      if (tStr) setStartTip(btn, tStr);
    });
    this._upgradeCustomTooltipsIn(this.els.startScreen);
    if (this._lastBootProgress) {
      this.setBootProgress(this._lastBootProgress.stage, this._lastBootProgress.detail);
    }
  }

  setBootProgress(stage, detail = {}) {
    const safeDetail = detail && typeof detail === 'object' ? { ...detail } : {};
    this._lastBootProgress = { stage, detail: safeDetail };
    if (typeof document === 'undefined') return null;
    let el = document.getElementById?.('start-boot-status') || null;
    if (!el) {
      const card = document.querySelector?.('.start-card');
      if (!card || typeof document.createElement !== 'function') return null;
      el = document.createElement('div');
      el.id = 'start-boot-status';
      el.className = 'start-boot-status';
      el.setAttribute?.('role', 'status');
      el.setAttribute?.('aria-live', 'polite');
      const customPanel = document.getElementById?.('start-custom-panel') || card.querySelector?.('#start-custom-panel');
      if (customPanel && customPanel.parentNode === card && typeof card.insertBefore === 'function') {
        card.insertBefore(el, customPanel);
      } else if (typeof card.appendChild === 'function') {
        card.appendChild(el);
      }
    }
    const isDegraded = !!safeDetail.degraded || stage === 'error';
    const isLoading = stage === 'models' || stage === 'world';
    const isReady = stage === 'ready' && !safeDetail.degraded;
    el.classList?.toggle('is-loading', isLoading);
    el.classList?.toggle('is-ready', isReady);
    el.classList?.toggle('is-degraded', isDegraded);
    el.textContent = formatBootProgressText(stage, safeDetail);
    return el;
  }

  updateOfflineSection(snapshot) {
    const panel = $('set-offline-panel');
    if (!panel) return null;
    const st = formatOfflineUiState(snapshot);
    if (panel.dataset) panel.dataset.offlineStatus = st.status;
    const badge = $('set-offline-badge');
    if (badge) {
      badge.textContent = st.badgeText;
      for (const cls of ['is-uncontrolled', 'is-preparing', 'is-ready', 'is-missing']) {
        badge.classList?.toggle(cls, cls === `is-${st.status}`);
      }
    }
    const detail = $('set-offline-detail');
    if (detail) detail.textContent = st.detailText;
    const prepBtn = $('btn-offline-prepare');
    if (prepBtn) {
      prepBtn.textContent = st.prepareLabel;
      prepBtn.disabled = st.isBusy;
      if (st.isBusy) prepBtn.setAttribute?.('aria-busy', 'true');
      else prepBtn.removeAttribute?.('aria-busy');
    }
    const recheckBtn = $('btn-offline-recheck');
    if (recheckBtn) {
      recheckBtn.disabled = st.isBusy;
    }
    return st;
  }

  // ---------- 开始画面剧本与英雄职业选择器 ----------
  renderStartPickers() {
    const profile = getProfile() || {};
    const cleared = profile.clearedScenarios || {};
    const clearedCls = profile.clearedClasses || {};
    const realmIds = ['classic', 'twin_crowns', 'ashen', 'skirmish'];
    const heroIds = ['paladin', 'archmage', 'ranger', 'warlord'];
    const realmDone = realmIds.filter(id => !!cleared[id]).length;
    const heroDone = heroIds.filter(id => !!clearedCls[id]).length;
    const customPanel = $('start-custom-panel');
    let crownEl = $('start-crown-summary') || this._startCrownSummaryEl || null;
    if (!crownEl && customPanel && typeof document !== 'undefined' && typeof document.createElement === 'function') {
      crownEl = document.createElement('div');
      crownEl.id = 'start-crown-summary';
      crownEl.className = 'start-crown-summary';
      const firstSec = customPanel.querySelector?.('.setup-section') || null;
      if (firstSec && typeof customPanel.insertBefore === 'function') {
        customPanel.insertBefore(crownEl, firstSec);
      } else if (typeof customPanel.prepend === 'function') {
        customPanel.prepend(crownEl);
      } else if (typeof customPanel.appendChild === 'function') {
        customPanel.appendChild(crownEl);
      }
      this._startCrownSummaryEl = crownEl;
    }
    if (crownEl) {
      crownEl.textContent = i18nT('start.crownSummary', getLang() === 'en' ? '👑 Realms {s}/4 · Heroes {c}/4' : '👑 大陆 {s}/4 · 统帅 {c}/4')
        .replaceAll('{s}', String(realmDone))
        .replaceAll('{c}', String(heroDone));
    }

    const sp = $('scenario-picker'), sd = $('scenario-desc');
    if (sp) {
      sp.setAttribute('role', 'tablist');
      sp.setAttribute('aria-label', i18nT('start.scenAria', '选择战役剧本'));
      const renderScen = (refocusId = null) => {
        const scList = Object.values(SCENARIOS);
        sp.innerHTML = scList.map(sc => {
          const isSel = this.selectedScenario === sc.id;
          const icoKey = sc.id === 'ashen' ? 'fire' : sc.id === 'twin_crowns' ? 'crown' : sc.id === 'skirmish' ? 'speed' : 'map';
          const scLabel = i18nT('scen.' + sc.id, sc.name);
          const scTag = cleared[sc.id] ? (getLang() === 'en' ? `Cleared · ${cleared[sc.id]}d` : `已通关 · ${cleared[sc.id]}天`) : i18nT('scentag.' + sc.id, sc.tag);
          const scTip = `${scLabel} · ${scTag}\n${getLang() === 'en' ? i18nT('scendesc.' + sc.id, sc.desc) : `${sc.desc} 目标：${sc.objective}`}`.replace(/"/g, '&quot;');
          return `<div class="pick-card pick-scen-card ${isSel ? 'selected' : ''}" data-scen="${sc.id}" data-ctip="${scTip}" role="tab" aria-selected="${isSel ? 'true' : 'false'}" aria-label="${scLabel} · ${scTag}" tabindex="0">
            <div class="pick-name"><span class="pick-scen-orb is-${sc.id}">${icon(icoKey, 13)}</span><span class="pick-name-txt">${scLabel}</span>${cleared[sc.id] ? ' <small class="pick-crown-badge">👑</small>' : (isSel ? ' <small class="pick-sel-mark">✦</small>' : '')}</div>
            <div class="pick-scen-foot">
              <span class="pick-tag">${scTag}</span>
              <span class="pick-scen-chip is-${sc.id}">${i18nT('scenchip.' + sc.id, '')}</span>
            </div>
          </div>`;
        }).join('');
        const cur = SCENARIOS[this.selectedScenario] || SCENARIOS.classic;
        if (sd) sd.textContent = getLang() === 'en'
          ? i18nT('scendesc.' + cur.id, cur.desc)
          : `${cur.desc} 目标：${cur.objective}`;
        const cards = [...sp.querySelectorAll('[data-scen]')];
        cards.forEach((el, idx) => {
          const pick = (keepFocus = false) => {
            playRichSfx('ui_tab');
            this.selectedScenario = el.dataset.scen;
            renderScen(keepFocus ? el.dataset.scen : null);
          };
          el.onclick = () => pick(false);
          el.onkeydown = e => {
            if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); pick(true); }
            else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft' || e.code === 'Home' || e.code === 'End') {
              e.preventDefault();
              const nextIdx = e.code === 'ArrowRight' ? (idx + 1) % cards.length
                : e.code === 'ArrowLeft' ? (idx - 1 + cards.length) % cards.length
                : e.code === 'Home' ? 0 : cards.length - 1;
              const nextId = cards[nextIdx]?.dataset?.scen;
              if (nextId) { playRichSfx('ui_tab'); this.selectedScenario = nextId; renderScen(nextId); }
            }
          };
        });
        if (refocusId) sp.querySelector(`[data-scen="${refocusId}"]`)?.focus({ preventScroll: true });
      };
      renderScen();
    }
    const cp = $('class-picker'), cd = $('class-desc');
    if (cp) {
      cp.setAttribute('role', 'tablist');
      cp.setAttribute('aria-label', i18nT('start.heroAria', '选择起始英雄职业'));
      const renderCls = (refocusId = null) => {
        const en = getLang() === 'en';
        const hcList = Object.values(HERO_CLASSES);
        cp.innerHTML = hcList.map(hc => {
          const isSel = this.selectedClass === hc.id;
          const nm = i18nT('cls.' + hc.id, hc.name.split(' · ')[0]);
          const tg = i18nT('clstag.' + hc.id, hc.name.split(' · ')[1] || hc.title);
          const bestDay = clearedCls[hc.id];
          const bestMeta = bestDay ? (en ? ` · Cleared ${bestDay}d` : ` · 已通关 ${bestDay}天`) : '';
          const crownHtml = bestDay ? ' <small class="pick-crown-badge">👑</small>' : (isSel ? ' <small class="pick-sel-mark">✦</small>' : '');
          const bestSpan = bestDay ? ` <span class="pick-cls-best">${en ? `${bestDay}d` : `${bestDay}天`}</span>` : '';
          const clsTip = `${nm} · ${tg}${bestMeta}\n${en ? i18nT('clsdesc.' + hc.id, hc.specialty) : hc.specialty}`.replace(/"/g, '&quot;');
          const clsAria = `${nm} · ${tg}${bestMeta}`;
          return `<div class="pick-card pick-hero-card ${isSel ? 'selected' : ''}" data-cls="${hc.id}" data-ctip="${clsTip}" role="tab" aria-selected="${isSel ? 'true' : 'false'}" aria-label="${clsAria}" tabindex="0">
            <div class="pick-hero-row">
              <span class="pick-portrait-ring ${isSel ? 'is-sel' : ''}">${heroPortrait(hc.id, 34)}</span>
              <div class="pick-hero-meta">
                <div class="pick-name">${nm}${crownHtml}</div>
                <div class="pick-tag">${tg}${bestSpan}</div>
              </div>
            </div>
          </div>`;
        }).join('');
        const cur = HERO_CLASSES[this.selectedClass] || HERO_CLASSES.paladin;
        if (cd) {
          if (getLang() === 'en') {
            const ultEn = cur.ultimate ? ` · Ultimate [${i18nT('ult.' + cur.ultimate.id, cur.ultimate.name)}]` : '';
            cd.innerHTML = `<b>${i18nT('cls.' + cur.id, cur.name)} · ${i18nT('clstag.' + cur.id, cur.title)}</b>: ${i18nT('clsdesc.' + cur.id, cur.specialty)}${ultEn}`;
          } else {
            cd.innerHTML = `<b>${cur.name}</b>：${cur.specialty}${cur.ultimate ? ` · 绝技【${cur.ultimate.name}】` : ''}`;
          }
        }
        const cards = [...cp.querySelectorAll('[data-cls]')];
        cards.forEach((el, idx) => {
          const pick = (keepFocus = false) => {
            playRichSfx('ui_tab');
            this.selectedClass = el.dataset.cls;
            renderCls(keepFocus ? el.dataset.cls : null);
          };
          el.onclick = () => pick(false);
          el.onkeydown = e => {
            if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); pick(true); }
            else if (e.code === 'ArrowRight' || e.code === 'ArrowLeft' || e.code === 'Home' || e.code === 'End') {
              e.preventDefault();
              const nextIdx = e.code === 'ArrowRight' ? (idx + 1) % cards.length
                : e.code === 'ArrowLeft' ? (idx - 1 + cards.length) % cards.length
                : e.code === 'Home' ? 0 : cards.length - 1;
              const nextId = cards[nextIdx]?.dataset?.cls;
              if (nextId) { playRichSfx('ui_tab'); this.selectedClass = nextId; renderCls(nextId); }
            }
          };
        });
        if (refocusId) cp.querySelector(`[data-cls="${refocusId}"]`)?.focus({ preventScroll: true });
      };
      renderCls();
    }
    const mp = $('mutator-picker');
    if (mp) {
      mp.setAttribute('role', 'group');
      mp.setAttribute('aria-label', i18nT('start.mutAria', 'Steam 挑战词条开关'));
      const renderMuts = (refocusId = null) => {
        mp.innerHTML = Object.values(MUTATORS).map(m => {
          const on = this.selectedMutators.has(m.id);
          const mNm = i18nT('mut.' + m.id, m.name);
          const mDesc = i18nT('mutdesc.' + m.id, m.desc);
          const mTip = `${mNm}\n${mDesc}`.replace(/"/g, '&quot;');
          return `<button type="button" class="mut-pill ${on ? 'active' : ''}" data-mut="${m.id}" data-ctip="${mTip}" aria-pressed="${on ? 'true' : 'false'}" aria-label="${mNm} — ${mDesc}">${mNm}</button>`;
        }).join('');
        mp.querySelectorAll('[data-mut]').forEach(el => {
          el.onclick = () => {
            playRichSfx('ui_tab');
            const k = el.dataset.mut;
            if (this.selectedMutators.has(k)) this.selectedMutators.delete(k);
            else this.selectedMutators.add(k);
            renderMuts(k);
          };
        });
        if (refocusId) mp.querySelector(`[data-mut="${refocusId}"]`)?.focus({ preventScroll: true });
      };
      renderMuts();
    }
    if (this._lastBootProgress) {
      this.setBootProgress(this._lastBootProgress.stage, this._lastBootProgress.detail);
    }
    this.syncInboundSeedUi?.();
  }

  applyInboundSeedChallenge(inbound, { hasSave = false } = {}) {
    const seedNorm = typeof inbound?.seed === 'string' ? inbound.seed.trim().toUpperCase() : '';
    if (!seedNorm || !/^[A-Z0-9-]{1,16}$/.test(seedNorm)) {
      this.clearInboundSeedChallenge();
      return;
    }
    const scenario = Object.prototype.hasOwnProperty.call(SCENARIOS, inbound.scenario) ? inbound.scenario : 'classic';
    const diff = (inbound.diff === 'easy' || inbound.diff === 'normal' || inbound.diff === 'hard') ? inbound.diff : 'normal';
    const heroClass = Object.prototype.hasOwnProperty.call(HERO_CLASSES, inbound.heroClass) ? inbound.heroClass : 'paladin';
    const seen = new Set();
    const mutators = [];
    if (Array.isArray(inbound.mutators)) {
      for (const raw of inbound.mutators) {
        const k = typeof raw === 'string' ? raw.trim() : '';
        if (!k || seen.has(k) || !Object.prototype.hasOwnProperty.call(MUTATORS, k)) continue;
        seen.add(k);
        mutators.push(k);
        if (mutators.length >= 6) break;
      }
    }
    const wasHasSave = !!this._inboundHasSave;
    this._inboundSeed = { ...inbound, seed: seedNorm, scenario, diff, heroClass, mutators };
    this._inboundHasSave = !!hasSave;
    let inboundNote = null;
    this.selectedScenario = scenario;
    this.selectedClass = heroClass;
    this.selectedMutators = new Set(mutators);
    this.renderStartPickers?.();
    const seedInput = $('map-seed');
    if (seedInput) seedInput.value = seedNorm;
    if (typeof document !== 'undefined') {
      document.querySelectorAll?.('button[data-diff]')?.forEach?.(btn => {
        btn?.classList?.toggle?.('diff-rec', btn.dataset?.diff === diff);
      });
    }
    if (!this._inboundHasSave) {
      if (wasHasSave) {
        $('start-custom-panel')?.classList?.add?.('hidden');
        $('btn-start-custom')?.setAttribute?.('aria-expanded', 'false');
      }
      const note = $('seed-inbound-note') || this._inboundNoteEl;
      if (note) {
        if (typeof note.remove === 'function') note.remove();
        else note.parentNode?.removeChild?.(note);
      }
      this._inboundNoteEl = null;
      const sub = $('start-rec-sub');
      if (sub) {
        if (!sub.dataset) sub.dataset = {};
        sub.dataset.inboundSeed = seedNorm;
      }
    } else {
      const sub = $('start-rec-sub');
      if (sub) {
        if (sub.dataset && 'inboundSeed' in sub.dataset) delete sub.dataset.inboundSeed;
        sub.textContent = i18nT('start.recSub', getLang() === 'en' ? 'Emerald Isle · Normal · Paladin' : '翡翠龙岛 · 普通 · 圣殿骑士');
      }
      const customPanel = $('start-custom-panel');
      const morePanel = $('start-more-panel');
      const customBtn = $('btn-start-custom');
      const moreBtn = $('btn-start-more');
      customPanel?.classList?.remove?.('hidden');
      morePanel?.classList?.add?.('hidden');
      customBtn?.setAttribute?.('aria-expanded', 'true');
      moreBtn?.setAttribute?.('aria-expanded', 'false');
      if (customPanel) {
        let note = $('seed-inbound-note') || this._inboundNoteEl;
        if (!note && typeof document !== 'undefined' && typeof document.createElement === 'function') {
          note = document.createElement('div');
          note.id = 'seed-inbound-note';
          note.className = 'seed-inbound-note';
          note.setAttribute?.('role', 'status');
          if (typeof customPanel.prepend === 'function') {
            customPanel.prepend(note);
          } else if (customPanel.firstChild && typeof customPanel.insertBefore === 'function') {
            customPanel.insertBefore(note, customPanel.firstChild);
          } else if (typeof customPanel.appendChild === 'function') {
            customPanel.appendChild(note);
          }
        }
        this._inboundNoteEl = note || null;
        inboundNote = note || null;
      }
    }
    this.syncInboundSeedUi(inboundNote);
  }

  syncInboundSeedUi(noteEl = null) {
    const cfg = this._inboundSeed;
    if (!cfg?.seed) return;
    const en = getLang() === 'en';
    const seedStr = String(cfg.seed).trim().toUpperCase();
    if (!this._inboundHasSave) {
      const sub = $('start-rec-sub');
      if (sub) {
        const scenKey = Object.prototype.hasOwnProperty.call(SCENARIOS, cfg.scenario) ? cfg.scenario : 'classic';
        const diffKey = (cfg.diff === 'easy' || cfg.diff === 'normal' || cfg.diff === 'hard') ? cfg.diff : 'normal';
        const heroKey = Object.prototype.hasOwnProperty.call(HERO_CLASSES, cfg.heroClass) ? cfg.heroClass : 'paladin';
        const scenLabel = i18nT('scen.' + scenKey, SCENARIOS[scenKey]?.name || scenKey);
        const diffLabel = i18nT({ easy: 'start.easy', normal: 'start.norm', hard: 'start.hard' }[diffKey], diffKey);
        const heroFallback = HERO_CLASSES[heroKey]?.name?.split(' · ')?.[1] || HERO_CLASSES[heroKey]?.title || heroKey;
        const heroLabel = i18nT('clstag.' + heroKey, heroFallback);
        if (!sub.dataset) sub.dataset = {};
        sub.dataset.inboundSeed = seedStr;
        sub.textContent = i18nT(
          'start.inboundSub',
          en
            ? '🎲 Seed Challenge: {seed} · {scen} · {diff} · {hero}'
            : '🎲 同种挑战：{seed} · {scen} · {diff} · {hero}'
        )
          .replaceAll('{seed}', seedStr)
          .replaceAll('{scen}', scenLabel)
          .replaceAll('{diff}', diffLabel)
          .replaceAll('{hero}', heroLabel);
      }
    } else {
      const note = noteEl || $('seed-inbound-note') || this._inboundNoteEl;
      if (note) {
        note.textContent = i18nT(
          'start.inboundNote',
          en
            ? "🎲 Friend's seed {seed} loaded — pick difficulty below to start"
            : '🎲 已载入好友种子 {seed}，点下方难度即刻开战'
        ).replaceAll('{seed}', seedStr);
      }
    }
  }

  clearInboundSeedChallenge() {
    this._inboundSeed = null;
    this._inboundHasSave = false;
    const sub = $('start-rec-sub');
    if (sub) {
      if (sub.dataset && 'inboundSeed' in sub.dataset) delete sub.dataset.inboundSeed;
      sub.textContent = i18nT('start.recSub', getLang() === 'en' ? 'Emerald Isle · Normal · Paladin' : '翡翠龙岛 · 普通 · 圣殿骑士');
    }
    const note = $('seed-inbound-note') || this._inboundNoteEl;
    if (note) {
      if (typeof note.remove === 'function') note.remove();
      else note.parentNode?.removeChild?.(note);
    }
    this._inboundNoteEl = null;
    if (typeof document !== 'undefined') {
      document.querySelectorAll?.('button[data-diff]')?.forEach?.(btn => {
        btn?.classList?.toggle?.('diff-rec', btn.dataset?.diff === 'normal');
      });
    }
  }

  // ---------- 经济计算（与 main.js 结算同源） ----------
  computeDailyIncome(state) {
    const b = state.buildings || {};
    let bGold = 0;
    for (const [k, on] of Object.entries(b)) {
      if (on && TOWN_BUILDINGS[k]?.incomeGold) bGold += TOWN_BUILDINGS[k].incomeGold;
    }
    const grailGold = b.grail_shrine ? (TOWN_BUILDINGS.grail_shrine?.incomeGold || 2000) : 0;
    const heroes = state.heroes && state.heroes.length ? state.heroes : [state.hero];
    let estatesGold = 0, artGold = 0, heroSpecGold = 0, bonusMat = 0;
    for (const h of heroes) {
      const est = (h.skills || {}).estates || 0;
      estatesGold += est * 250;
      if (est >= 2) bonusMat += 1;
      if (h.goldDay) heroSpecGold += h.goldDay;
      for (const ak of (h.artifacts || [])) {
        artGold += ARTIFACTS_FULL[ak]?.eff?.goldDay || 0;
      }
    }
    const castleCapGold = Math.max(0, Number(state.capturedCastles) || 0) * 500;
    const minesGold = Math.max(0, Number(state.mines?.gold) || 0) * MINES.gold.income.gold;
    let gold = DIFF.castleIncome + bGold + castleCapGold + minesGold + estatesGold + artGold + heroSpecGold;
    const weekMult = state.weekEvent?.goldMult || 1;
    if (weekMult !== 1) gold = Math.round(gold * weekMult);
    const minesWood = Math.max(0, Number(state.mines?.sawmill) || 0) * MINES.sawmill.income.wood;
    const minesOre = Math.max(0, Number(state.mines?.ore) || 0) * MINES.ore.income.ore;
    const weekMat = state.weekEvent?.matBonus || 0;
    const wood = minesWood + bonusMat + weekMat;
    const ore = minesOre + bonusMat + weekMat;
    return {
      gold, wood, ore,
      breakdown: { base: DIFF.castleIncome, bGold, grailGold, castleCapGold, minesGold, estatesGold, artGold, heroSpecGold, weekMult, minesWood, minesOre, bonusMat, weekMat },
    };
  }

  /** Wave 5: 初始化与同步低画质/移动端 GPU 合成器极速直出模式 (body.perf-low) */
  _initPerfMode() {
    if (typeof document === 'undefined' || !document.body) return;
    let saved = '';
    try { saved = localStorage.getItem('homm_quality') || ''; } catch (e) {}
    if (saved === 'low') document.body.classList.add('perf-low');
  }
  setPerfMode(qualityOrTier) {
    if (typeof document === 'undefined' || !document.body) return false;
    const low = String(qualityOrTier || '').toLowerCase() === 'low';
    document.body.classList.toggle('perf-low', low);
    return low;
  }
  /** Wave 5: 归一化 SVG 局部渐变 ID 后缀（剥离 icon/portraits 递增序号），确保脏指纹比对 100% 稳定 */
  _htmlFingerprint(html) {
    const s = String(html ?? '');
    if (!s.includes('url(#')) return s;
    return s.replace(/((?:id="|url\(#)(?:hp|ue|ic)-[a-z0-9-]+)-\d+/g, '$1');
  }
  /** Wave 5: 脏指纹 DOM 写入守卫（相同字符串零 .innerHTML 重建与零事件解绑开销） */
  _setHtmlIfChanged(key, el, html) {
    if (!el) return false;
    const fp = this._htmlFingerprint(html);
    if (this._hudMemo[key] === fp) {
      this._domPerfStats.hudSkips++;
      return false;
    }
    this._hudMemo[key] = fp;
    el.innerHTML = html;
    this._domPerfStats.hudWrites++;
    return true;
  }
  _setTextIfChanged(key, el, text) {
    if (!el) return false;
    const val = String(text ?? '');
    if (this._hudMemo[key] === val) {
      this._domPerfStats.hudSkips++;
      return false;
    }
    this._hudMemo[key] = val;
    el.textContent = val;
    this._domPerfStats.hudWrites++;
    return true;
  }
  getDomPerfStats() {
    return { ...this._domPerfStats };
  }

  // ---------- 顶部资源栏 + H3 历法 + 周事件 ----------
  updateTopbar(state) {
    const d = state.day;
    const lang = getLang();
    const enTop = lang === 'en';
    const inc = this.computeDailyIncome(state);
    const bd = inc.breakdown || {};
    const bld = state.buildings || {};
    const heroes = state.heroes && state.heroes.length ? state.heroes : [state.hero];
    const readyHeroes = heroes.filter(h => !h._sleeping && Math.floor(h.movePoints ?? 0) > 0);
    const readyInfo = this.hasCastleReadyActions(state);
    const paBtnCheck = $('btn-primary-action');
    const paActive = !!(paBtnCheck && !paBtnCheck.classList.contains('hidden') && paBtnCheck.classList.contains('is-primary'));
    const topKey = [
      lang, d, state.mode || '', state.res.gold, state.res.wood, state.res.ore,
      inc.gold, inc.wood, inc.ore, state.weekEvent?.id || '',
      bld.capitol ? 1 : 0, bld.city_hall ? 1 : 0, bld.grail_shrine ? 1 : 0,
      state.capturedCastles || 0, state.mines?.gold || 0, state.mines?.sawmill || 0, state.mines?.ore || 0,
      bd.estatesGold || 0, bd.artGold || 0, bd.heroSpecGold || 0, bd.bonusMat || 0, bd.weekMat || 0, bd.weekMult || 1,
      readyHeroes.length, heroes.length, readyInfo.buildCount, readyInfo.garrisonCount, paActive ? 1 : 0,
    ].join('|');
    this._topWeekEvent = state.weekEvent;
    this._topDay = d;
    if (this._hudMemo.topbar === topKey) {
      this._domPerfStats.hudSkips++;
      return;
    }
    this._hudMemo.topbar = topKey;
    const month = Math.floor((d - 1) / 28) + 1;
    const week = Math.floor(((d - 1) % 28) / 7) + 1;
    const dayOfWeek = ((d - 1) % 7) + 1;
    this._setHtmlIfChanged('topDay', this.els.day, enTop
      ? `Day ${d}<span class="tb-day-sub"> · M${month} W${week} D${dayOfWeek}</span>`
      : `第 ${d} 天<span class="tb-day-sub"> · ${month}月${week}周${dayOfWeek}日</span>`);
    if (this.els.weekBadge) {
      if (state.weekEvent) {
        const wNm = weekEventName(state.weekEvent);
        const wDesc = weekEventDesc(state.weekEvent);
        this.els.weekBadge.textContent = `✦ ${wNm}`;
        this.els.weekBadge.dataset.otipT = `✦ ${wNm}`;
        this.els.weekBadge.dataset.otipD = wDesc;
        this.els.weekBadge.removeAttribute('title');
        this.els.weekBadge.setAttribute('role', 'button');
        this.els.weekBadge.setAttribute('tabindex', '0');
        this.els.weekBadge.setAttribute('aria-label', `${wNm}: ${wDesc}`);
        this.els.weekBadge.classList.remove('hidden');
        this.els.weekBadge.style.cursor = 'pointer';
        this.els.weekBadge.onclick = () => this.showWeekBanner(this._topWeekEvent, this._topDay);
        if (!this.els.weekBadge.dataset.kbdBound) {
          this.els.weekBadge.dataset.kbdBound = '1';
          this.els.weekBadge.addEventListener('keydown', (e) => {
            if (e.code === 'Enter' || e.code === 'Space') {
              e.preventDefault();
              e.stopPropagation();
              this.els.weekBadge.click();
            }
          });
        }
      } else {
        this.els.weekBadge.classList.add('hidden');
        this.els.weekBadge.removeAttribute('role');
        this.els.weekBadge.removeAttribute('tabindex');
        this.els.weekBadge.onclick = null;
      }
    }
    this._setHtmlIfChanged('topGold', this.els.rGold, `${state.res.gold}<small class="inc">+${inc.gold}</small>`);
    this._setHtmlIfChanged('topWood', this.els.rWood, `${state.res.wood}<small class="inc">+${inc.wood}</small>`);
    this._setHtmlIfChanged('topOre', this.els.rOre, `${state.res.ore}<small class="inc">+${inc.ore}</small>`);
    const curRes = { gold: Number(state?.res?.gold) || 0, wood: Number(state?.res?.wood) || 0, ore: Number(state?.res?.ore) || 0 };
    if (!this._prevTopbarRes) {
      this._prevTopbarRes = curRes;
    } else {
      for (const [k, el] of [['gold', this.els.rGold], ['wood', this.els.rWood], ['ore', this.els.rOre]]) {
        const delta = curRes[k] - this._prevTopbarRes[k];
        this._prevTopbarRes[k] = curRes[k];
        if (delta > 0) this._pulseResPill(k, el, true);
        else if (delta < 0) this._pulseResPill(k, el, false);
      }
    }
    const grailGold = bd.grailGold || 0;
    const civicGold = Math.max(0, (bd.bGold || 0) - grailGold);
    const civicLabel = (bld.capitol && bld.city_hall)
      ? (enTop ? 'Capitol + City Hall' : '皇家皇宫 + 议会大厅')
      : bld.capitol
        ? (enTop ? 'Capitol' : '皇家皇宫')
        : bld.city_hall
          ? (enTop ? 'City Hall' : '议会大厅')
          : (enTop ? 'Town Buildings' : '城镇建筑');
    const gParts = [enTop ? `Base Castle +${bd.base || 0}` : `主城基础 +${bd.base || 0}`];
    if (civicGold > 0) gParts.push(`${civicLabel} +${civicGold}`);
    if (grailGold > 0) gParts.push(enTop ? `Grail Shrine +${grailGold}` : `圣杯神殿 +${grailGold}`);
    if (bd.castleCapGold) gParts.push(enTop ? `Captured Forts +${bd.castleCapGold}` : `光复要塞 +${bd.castleCapGold}`);
    if (bd.minesGold) gParts.push(enTop ? `Gold Mines +${bd.minesGold}` : `金矿 +${bd.minesGold}`);
    if (bd.estatesGold) gParts.push(enTop ? `Estates +${bd.estatesGold}` : `理财术 +${bd.estatesGold}`);
    if (bd.heroSpecGold) gParts.push(enTop ? `Hero Specialty +${bd.heroSpecGold}` : `英雄专长 +${bd.heroSpecGold}`);
    if (bd.artGold) gParts.push(enTop ? `Relics +${bd.artGold}` : `宝物 +${bd.artGold}`);
    if (bd.weekMult && bd.weekMult !== 1) gParts.push(enTop ? `Celestial Week ×${bd.weekMult}` : `周天象 ×${bd.weekMult}`);
    const bindResPill = (valEl, resKey, resTitle, tip, aria) => {
      const pill = valEl?.parentElement;
      if (!pill) return;
      this._setCompatTitleProp(pill, tip);
      pill.dataset.otipT = resTitle;
      pill.dataset.otipD = tip;
      pill.setAttribute('role', 'button');
      pill.setAttribute('tabindex', '0');
      pill.setAttribute('aria-label', aria);
      if (!pill.dataset.btipBound) {
        this._attachOverworldTip(pill, {
          id: `res-${resKey}`,
          key: 'C',
          below: true,
          titleFn: (n) => n.dataset.otipT || resTitle,
          descFn: (n) => n.dataset.otipD || '',
        });
      }
      if (!pill.dataset.kbdBound) {
        pill.dataset.kbdBound = '1';
        pill.addEventListener('keydown', (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            pill.click();
          }
        });
      }
    };
    const gTip = enTop
      ? `Daily Gold Income (+${inc.gold}/day):\n${gParts.join(' · ')}\n(Click or press Enter to open Castle / Market · Key C)`
      : `每日金币收入明细 (+${inc.gold}/天)：\n${gParts.join(' · ')}\n（点击或按回车打开城堡 / 市场 · 快捷键 C）`;
    const gAria = enTop
      ? `Gold ${state.res.gold}, +${inc.gold} per day (${gParts.join(', ')}). Open Castle or Market.`
      : `金币 ${state.res.gold}，每日 +${inc.gold}（${gParts.join('、')}）。点击进入城堡或市场。`;
    const wParts = [enTop ? `Sawmill +${bd.minesWood || 0}` : `伐木场 +${bd.minesWood || 0}`];
    if (bd.bonusMat) wParts.push(enTop ? `Master Estates +${bd.bonusMat}` : `宗师理财 +${bd.bonusMat}`);
    if (bd.weekMat) wParts.push(enTop ? `Alchemy Week +${bd.weekMat}` : `炼金周 +${bd.weekMat}`);
    const wTip = enTop
      ? `Daily Wood Income (+${inc.wood}/day):\n${wParts.join(' · ')}\n(Click or press Enter to open Castle / Market · Key C)`
      : `每日木材收入 (+${inc.wood}/天)：\n${wParts.join(' · ')}\n（点击或按回车打开城堡 / 市场 · 快捷键 C）`;
    const wAria = enTop
      ? `Wood ${state.res.wood}, +${inc.wood} per day (${wParts.join(', ')}). Open Castle or Market.`
      : `木材 ${state.res.wood}，每日 +${inc.wood}（${wParts.join('、')}）。点击进入城堡或市场。`;
    const oParts = [enTop ? `Ore Pit +${bd.minesOre || 0}` : `矿石场 +${bd.minesOre || 0}`];
    if (bd.bonusMat) oParts.push(enTop ? `Master Estates +${bd.bonusMat}` : `宗师理财 +${bd.bonusMat}`);
    if (bd.weekMat) oParts.push(enTop ? `Alchemy Week +${bd.weekMat}` : `炼金周 +${bd.weekMat}`);
    const oTip = enTop
      ? `Daily Ore Income (+${inc.ore}/day):\n${oParts.join(' · ')}\n(Click or press Enter to open Castle / Market · Key C)`
      : `每日矿石收入 (+${inc.ore}/天)：\n${oParts.join(' · ')}\n（点击或按回车打开城堡 / 市场 · 快捷键 C）`;
    const oAria = enTop
      ? `Ore ${state.res.ore}, +${inc.ore} per day (${oParts.join(', ')}). Open Castle or Market.`
      : `矿石 ${state.res.ore}，每日 +${inc.ore}（${oParts.join('、')}）。点击进入城堡或市场。`;
    bindResPill(this.els.rGold, 'gold', enTop ? `Gold · ${state.res.gold} (+${inc.gold}/d)` : `金币 · ${state.res.gold} (+${inc.gold}/天)`, gTip, gAria);
    bindResPill(this.els.rWood, 'wood', enTop ? `Wood · ${state.res.wood} (+${inc.wood}/d)` : `木材 · ${state.res.wood} (+${inc.wood}/天)`, wTip, wAria);
    bindResPill(this.els.rOre, 'ore', enTop ? `Ore · ${state.res.ore} (+${inc.ore}/d)` : `矿石 · ${state.res.ore} (+${inc.ore}/天)`, oTip, oAria);
    // 经典 H3 体验细节：当全部未休整英雄移动力耗尽且主行动按钮未抢占强调态时，结束回合按钮温和闪耀翡翠金光提醒进入下一天
    const allSpent = readyHeroes.length === 0;
    const endBtn = $('btn-endturn');
    if (endBtn) {
      const hasEndturnInc = endBtn.classList.contains('has-endturn-income');
      if (hasEndturnInc) {
        if (state.mode === 'map') {
          endBtn.classList.add('btn-primary', 'btn-endturn-ready', 'pulse-ready');
        }
      } else if (!paActive) {
        endBtn.classList.toggle('btn-endturn-ready', allSpent && state.mode === 'map');
        endBtn.classList.toggle('pulse-ready', allSpent && state.mode === 'map');
      } else {
        endBtn.classList.remove('btn-primary', 'btn-endturn-ready', 'pulse-ready');
      }
      const daysToWeek = 7 - ((d - 1) % 7);
      const en = getLang() === 'en';
      const heroNote = allSpent
        ? (en ? '✔ All active heroes finished moving — press Space for next day!' : '✔ 全部待命英雄今日行军完毕，按空格进入下一天！')
        : (en ? `⚠ ${readyHeroes.length} hero(es) still have movement points (press N to cycle)` : `⚠ 尚有 ${readyHeroes.length} 位英雄仍有剩余移动力未用完（按 N 键快捷切换）`);
      endBtn.dataset.otipT = en ? `End Turn · Day ${d + 1}` : `结束回合 · 第 ${d + 1} 天`;
      endBtn.dataset.otipD = en
        ? `Income: +${inc.gold} Gold, +${inc.wood} Wood, +${inc.ore} Ore\nNext Celestial Week: ${daysToWeek === 1 ? 'Tomorrow Dawn!' : `in ${daysToWeek} days`}\n${heroNote}`
        : `预计入账：+${inc.gold} 金、+${inc.wood} 木、+${inc.ore} 矿\n下周天象刷新：${daysToWeek === 1 ? '明日破晓触发！' : `还剩 ${daysToWeek} 天`}\n${heroNote}`;
      endBtn.removeAttribute('title');
      endBtn.setAttribute('aria-label', en
        ? `End Turn (Space): Advance to Day ${d + 1}, income +${inc.gold} Gold, +${inc.wood} Wood, +${inc.ore} Ore`
        : `结束回合 (空格)：进入第 ${d + 1} 天，预计入账 +${inc.gold} 金、+${inc.wood} 木、+${inc.ore} 矿`);
    }
    this.syncCastleReadyDot(state);
  }

  resetTopbarResourceBaseline(res = null) {
    if (this._resPulseTimers) {
      for (const k of ['gold', 'wood', 'ore']) {
        clearTimeout(this._resPulseTimers[k]);
        this._resPulseTimers[k] = null;
      }
    }
    for (const el of [this.els?.rGold, this.els?.rWood, this.els?.rOre]) {
      el?.parentElement?.classList?.remove('is-gain-pulse', 'is-spend-pulse');
    }
    if (res && typeof res === 'object') {
      this._prevTopbarRes = {
        gold: Number(res.gold) || 0,
        wood: Number(res.wood) || 0,
        ore: Number(res.ore) || 0,
      };
    } else {
      this._prevTopbarRes = null;
    }
  }

  _pulseResPill(key, el, isGain) {
    const pill = el?.parentElement;
    if (!pill) return;
    this._resPulseTimers = this._resPulseTimers || {};
    clearTimeout(this._resPulseTimers[key]);
    pill.classList?.remove('is-gain-pulse', 'is-spend-pulse');
    void pill.offsetWidth;
    const cls = isGain ? 'is-gain-pulse' : 'is-spend-pulse';
    const dur = isGain ? 220 : 180;
    pill.classList?.add(cls);
    this._resPulseTimers[key] = setTimeout(() => {
      pill.classList?.remove(cls);
      this._resPulseTimers[key] = null;
    }, dur);
  }

  /** 检测城堡是否有可立即建造的城镇建筑/兵营升级，或有驻防部队等待编入 */
  hasCastleReadyActions(state) {
    if (!state) return { ready: false, canBuild: false, hasGarrison: false, buildCount: 0, garrisonCount: 0 };
    const bld = state.buildings || {};
    const res = state.res || {};
    let buildCount = 0;
    for (const b of Object.values(TOWN_BUILDINGS)) {
      if (bld[b.id]) continue;
      const reqsOk = (b.req || []).every(r => r === '__grail__' ? !!state.grailFound : !!bld[r]);
      if (!reqsOk) continue;
      const afford = Object.entries(b.cost || {}).every(([k, v]) => (res[k] || 0) >= v);
      if (afford) buildCount++;
    }
    if (!state.barracksUpgraded && Object.entries(BARRACKS_COST).every(([k, v]) => (res[k] || 0) >= v)) {
      buildCount++;
    }
    const garrisonCount = (state.garrison || []).reduce((s, g) => s + Math.max(0, g?.count || 0), 0);
    const canBuild = buildCount > 0;
    const hasGarrison = garrisonCount > 0;
    return { ready: canBuild || hasGarrison, canBuild, hasGarrison, buildCount, garrisonCount };
  }

  /** 同步顶栏城堡按钮脉冲金点提示（绝不改变 1280px 英文/中文按钮宽度） */
  syncCastleReadyDot(state) {
    const castleBtn = $('btn-castle-quick') || $('btn-castle');
    if (!castleBtn) return;
    const info = this.hasCastleReadyActions(state);
    const show = info.ready && state?.mode === 'map';
    const lang = getLang();
    const dotKey = `${lang}|${show ? 1 : 0}|${info.buildCount}|${info.garrisonCount}`;
    if (this._hudMemo.castleReadyDot === dotKey && castleBtn.querySelector('.btn-dot')) {
      this._domPerfStats.hudSkips++;
      return;
    }
    this._hudMemo.castleReadyDot = dotKey;
    let dot = castleBtn.querySelector('.btn-dot');
    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'btn-dot hidden';
      dot.setAttribute('aria-hidden', 'true');
      castleBtn.appendChild(dot);
    }
    dot.classList.toggle('hidden', !show);
    castleBtn.classList.toggle('has-ready-dot', show);
    const en = lang === 'en';
    const hints = [];
    if (info.canBuild) hints.push(en ? `${info.buildCount} buildable upgrade(s)` : `有 ${info.buildCount} 项建筑可立即兴建`);
    if (info.hasGarrison) hints.push(en ? `${info.garrisonCount} garrison troop(s) waiting` : `驻防待编入兵力 ${info.garrisonCount} 名`);
    const castleTip = en
      ? `Open Castle Construction & Recruitment (C)${hints.length ? `\n✦ ${hints.join(' · ')}` : ''}`
      : `打开城堡建设与招募 (C)${hints.length ? `\n✦ ${hints.join(' · ')}` : ''}`;
    castleBtn.dataset.otipD = castleTip;
    castleBtn.setAttribute('aria-label', castleTip.replace(/\n/g, ' — '));
    castleBtn.removeAttribute('title');
    this._domPerfStats.hudWrites++;
  }

  // ---------- 智能皇家军师建言（根据实时战局给出精准战略指引） ----------
  getAdvisorTip(state, world) {
    const en = getLang() === 'en';
    const b = state.buildings || {};
    if (state.grailFound && !b.grail_shrine) return en
      ? '★ Legendary Grail unearthed! Press C → Town Hall to build the [Grail Shrine] for free and ascend!'
      : '★ 已掘出传说圣杯！立即按 C 进入「城镇建设」免费修建【圣杯神殿】登顶帝国巅峰！';
    if (state.barracksUpgraded && state.hero.army.some(a => Object.values(UPGRADE_BASE).includes(a.type))) return en
      ? 'Elite Barracks ready! Visit your Castle to click "Upgrade All" and promote base troops to Royal Guard!'
      : '精锐兵营已就绪，回城可使用「一键全部进阶」将基础部队全员升格为皇家禁卫军！';
    if (!b.tavern && state.res.gold >= 1000 && state.res.wood >= 5) return en
      ? 'Enough resources for the [Heroes Tavern] — hire a second hero to scout & chain troops faster!'
      : '资源已足够修建【英雄酒馆】，招募副英雄分路探荒与运兵将大幅加速扩张！';
    if (state.mines.sawmill + state.mines.ore === 0 && state.day <= 4) return en
      ? 'Flag nearby Sawmills and Ore Pits early to fund [City Hall] and [Inner Citadel] expansion.'
      : '开局优先占领城堡周边的伐木场与矿坑，为修建【议会大厅】与【内城堡垒】打牢基础。';
    if (!b.city_hall && state.res.gold >= 2000 && state.res.wood >= 5 && state.res.ore >= 5) return en
      ? 'Treasury is full — construct [City Hall] (+500 Gold/day) immediately to snowball your economy!'
      : '国库充裕，建议立即建造【议会大厅】（每日金币额外 +500）滚起经济雪球！';
    if ((state.obelisksVisited || 0) > 0 && (state.obelisksVisited || 0) < (state.obeliskTotal || 3)) return en
      ? `Deciphered ${state.obelisksVisited}/${state.obeliskTotal || 3} Obelisks — find the rest to uncover the Grail!`
      : `已参悟 ${state.obelisksVisited}/${state.obeliskTotal || 3} 座方尖碑，找齐剩余碑文即可揭晓传说圣杯宝藏！`;
    const enemyCastles = world ? [...world.objects.values()].filter(o => o.kind === 'enemyCastle').length : 0;
    if (enemyCastles > 0 && state.day >= 7) return en
      ? 'Enemy forts dispatch rival lords — capture them to raise your banner and gain +500 Gold/day!'
      : '敌方要塞每数日派出敌将，攻克敌堡可将其改悬蓝旗收复为每日 +500 金的前线基地！';
    return en
      ? 'Rally elite troops, equip artifact sets in Hero Sheet (H), and march on the [Black Dragon Lair]!'
      : '集结精锐军团、在英雄档案 (H) 配好阵型与宝物套装，直指东北角【黑龙巢穴】！';
  }

  // ---------- 右上战役目标追踪器（支持点击条目快捷导航至目标/城堡！） ----------
  updateQuestTracker(state, world, midgameObj = null, topEnemyThreat = undefined) {
    if (!this.els.qtBody || !world) return;
    const objs = [...world.objects.values()];
    const bossAlive = objs.some(o => o.kind === 'monster' && o.data.boss);
    const enemyCastles = objs.filter(o => o.kind === 'enemyCastle').length;
    const obTotal = state.obeliskTotal || 3;
    const obFound = state.obelisksVisited || 0;
    const grailDone = !!(state.buildings && state.buildings.grail_shrine);
    const en = getLang() === 'en';
    const stage = (state.won || midgameObj?.stage === 'roam') ? 'roam' : (midgameObj?.stage || null);
    let mainItem;
    if (stage === 'roam') {
      mainItem = {
        key: 'roam', main: true, done: true, goIcon: 'compass', extraCls: '',
        text: i18nT('qt.stageRoam', en ? 'Cleared · Free Roam' : '已通关 · 自由探索'),
      };
    } else if (stage === 'boss') {
      mainItem = {
        key: 'boss', main: true, done: false, goIcon: 'compass', extraCls: 'is-stage-boss',
        text: i18nT('qt.stageBoss', en ? 'Final Battle · Ready' : '黑龙决战 · 战力就绪'),
      };
    } else if (stage === 'siege') {
      const fortDef = i18nT('pa.siegeDefault', en ? 'Enemy Fort' : '暗黑堡垒');
      const rawFortName = midgameObj?.castleName ? String(midgameObj.castleName) : '';
      const fortName = rawFortName
        ? (en ? enemyNameLabel(rawFortName, fortDef) : (rawFortName === 'Enemy Fort' ? fortDef : rawFortName))
        : fortDef;
      mainItem = {
        key: 'midgame', main: true, done: false, goIcon: 'compass', extraCls: 'is-stage-siege',
        text: i18nT('qt.stageSiege', en ? 'Seize Fort · {name}' : '夺取据点 · 攻占{name}').replace('{name}', fortName),
      };
    } else if (stage === 'buildup') {
      const tier = midgameObj?.threatTier;
      const validDir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].includes(midgameObj?.dirKey) ? midgameObj.dirKey : '';
      let extraCls = 'is-stage-buildup';
      let txt;
      if (midgameObj?.bossExplored) {
        if (tier === 'deadly') {
          extraCls += ' is-tier-deadly';
          txt = i18nT('qt.stageDeadly', en ? 'Dragon: Deadly · Reinforce' : '黑龙：极危 · 优先补兵');
        } else if (tier === 'hard') {
          extraCls += ' is-tier-hard';
          txt = i18nT('qt.stageHard', en ? 'Dragon: Rival · Build Army' : '黑龙：劲敌 · 建议整军');
        } else {
          txt = i18nT('qt.stageBuildup', en ? 'Build Up · Rally Forces' : '整军推进 · 集结备战');
        }
      } else if (validDir) {
        const dirLbl = i18nT(`qt.dir.${validDir}`, validDir);
        txt = i18nT('qt.stageScout', en ? 'Scout {dir} · Find Dragon Lair' : '向{dir}探路 · 搜寻黑龙巢穴').replace('{dir}', dirLbl);
      } else {
        txt = i18nT('qt.stageBuildup', en ? 'Build Up · Rally Forces' : '整军推进 · 集结备战');
      }
      mainItem = { key: 'midgame', main: true, done: false, goIcon: 'compass', extraCls, text: txt };
    } else {
      mainItem = {
        key: 'boss', main: true, done: !bossAlive, goIcon: 'compass', extraCls: '',
        text: bossAlive ? (en ? 'Conquer the [Black Dragon Lair]' : '征服东北角【黑龙巢穴】') : (en ? 'Black Dragon Defeated!' : '已击败黑龙巢穴！'),
      };
    }
    const sideItems = [];
    if (stage === 'siege') {
      sideItems.push({
        key: 'boss', done: !bossAlive, goIcon: 'compass',
        text: bossAlive ? (en ? 'Conquer the [Black Dragon Lair]' : '征服东北角【黑龙巢穴】') : (en ? 'Black Dragon Defeated!' : '已击败黑龙巢穴！'),
      });
    } else {
      sideItems.push({
        key: 'enemyCastle', done: enemyCastles === 0, goIcon: 'compass',
        text: enemyCastles > 0 ? (en ? `Capture Enemy Castle (${enemyCastles} left)` : `收复敌方城堡（剩余 ${enemyCastles} 座）`) : (en ? 'All Enemy Castles Liberated!' : '敌方城堡已全数光复！'),
      });
    }
    sideItems.push(
      { key: 'barracks', done: !!state.barracksUpgraded, goIcon: state.barracksUpgraded ? 'compass' : 'castle', text: en ? 'Upgrade Barracks for Elite Troops' : '升级兵营解锁精锐禁卫军' },
      { key: 'grail', done: grailDone, goIcon: (state.grailFound && !grailDone) ? 'castle' : 'compass', text: grailDone ? (en ? 'Grail Shrine Built!' : '已建圣杯神殿（帝国巅峰）') : (state.grailFound ? (en ? 'Return Grail to Castle!' : '携带圣杯回城堡修建神殿！') : (en ? `Visit Ancient Obelisks (${obFound}/${obTotal})` : `参悟远古方尖碑 (${obFound}/${obTotal})`)) },
    );
    const seerObj = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'seer_hut' && o.data.accepted && !o.data.claimed);
    if (seerObj) {
      const qk = seerObj.data.questKind;
      const cur = qk === 'slay_foes' ? (state.totalKills || 0)
        : qk === 'level_hero' ? (state.hero?.level || 1)
        : ((state.mines?.sawmill || 0) + (state.mines?.ore || 0) + (state.mines?.gold || 0));
      const tgt = qk === 'slay_foes' ? 30 : qk === 'level_hero' ? 3 : 2;
      const lbl = qk === 'slay_foes'
        ? (en ? 'Seer Quest: Slay Foes' : '先知悬赏：斩杀敌军')
        : qk === 'level_hero'
          ? (en ? 'Seer Quest: Reach Hero Lv.3' : '先知悬赏：英雄升至 Lv.3')
          : (en ? 'Seer Quest: Capture Mines' : '先知悬赏：占领矿场');
      sideItems.push({ key: 'seer', done: cur >= tgt, goIcon: 'compass', text: `${lbl} (${Math.min(cur, tgt)}/${tgt})` });
    }
    const curReg = world.hero ? getRegionAt(world.hero.x, world.hero.y, state.scenario, world.type?.length || 40, world.type?.[0]?.length || 40) : null;
    const regCount = (state.discoveredRegions || ['royal_heartland']).length;
    const campCh = state.campaignChapter ? CAMPAIGN_CHAPTERS.find(x => x.chapter === state.campaignChapter) : null;
    const campHtml = campCh
      ? `<div style="font-size:11px;color:#fde047;background:rgba(120,82,16,.42);border:1px solid rgba(250,204,21,.45);border-radius:6px;padding:3px 7px;margin-bottom:5px;font-weight:700">📜 ${campaignChapterTitle(campCh.chapter, campCh.title)}</div>`
      : '';
    const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const threatEh = (topEnemyThreat?.eh && world.visible?.[topEnemyThreat.eh.x]?.[topEnemyThreat.eh.y] && (!world.objects?.get || world.objects.get(`${topEnemyThreat.eh.x},${topEnemyThreat.eh.y}`) === topEnemyThreat.eh))
      ? topEnemyThreat.eh
      : null;
    const visEnemy = threatEh || (topEnemyThreat === undefined ? (world.enemyHeroes || []).find(eh => eh && world.visible?.[eh.x]?.[eh.y]) : null);
    const threatFc = (threatEh && topEnemyThreat?.forecast?.state) ? topEnemyThreat.forecast : null;
    const enemyWarnTip = en ? 'Click to focus enemy hero' : '点击镜头平滑飞跃至入侵敌将';
    const enemyDispName = visEnemy ? (en ? enemyNameLabel(visEnemy.data?.name, 'Shadow Lord') : (visEnemy.data?.name || '暗影领主')) : '';
    const enemyWarnLbl = visEnemy
      ? (threatFc
          ? formatEnemyQtLabel(threatFc, enemyDispName)
          : (en ? `Enemy Spotted: ${enemyDispName}` : `敌将逼近：${enemyDispName}`))
      : '';
    const enemyWarnCls = threatFc ? ` is-intent-${resolveEnemyCssCls(threatFc)}` : '';
    const enemyIntentAttr = threatFc ? ` data-enemy-intent="${escAttr(threatFc.state)}"` : '';
    const enemyWarnHtml = visEnemy
      ? `<button type="button" class="qt-item qt-warn-item${enemyWarnCls}" data-qt-go="enemyHero"${enemyIntentAttr} data-otip-t="${escAttr(enemyWarnLbl)}" data-otip-d="${escAttr(enemyWarnTip)}" aria-label="${escAttr(`${enemyWarnLbl} — ${enemyWarnTip}`)}"><span class="qt-check">⚠</span><span class="qt-label">${escHtmlUi(enemyWarnLbl)}</span><span class="qt-go-ico" aria-hidden="true">${icon('compass', 12)}</span></button>`
      : '';
    const grailObj = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'grail_site');
    const grailRevealed = !state.grailFound && !grailDone && !!(world.grailPos || grailObj);
    const grailAtlasTip = i18nT('qt.grailAtlasTip', '点击直达战略沙盘查看八芒鎏金圣杯印记');
    const grailAtlasLbl = i18nT('qt.grailAtlas', '圣杯坐标已破译 · 沙盘定位 [T]');
    const grailPulseHtml = grailRevealed
      ? `<button type="button" id="qt-grail-atlas-btn" class="qt-item qt-grail-pulse" data-qt-go="grailAtlas" data-otip-t="${escAttr(grailAtlasLbl)}" data-otip-d="${escAttr(grailAtlasTip)}" aria-label="${escAttr(`${grailAtlasLbl} — ${grailAtlasTip}`)}"><span class="qt-check">✦</span><span class="qt-label">${grailAtlasLbl}</span><span class="qt-go-ico" aria-hidden="true">${icon('map', 12)}</span></button>`
      : '';
    const regTip = en ? 'Open Fullscreen Strategic World Atlas (T)' : '点击打开全屏交互式战略世界沙盘 (T)';
    const regHead = curReg ? `📍 ${curReg.name} (${regCount}/5 ${en ? 'Regions' : '疆域'})` : '';
    const regHtml = campHtml + grailPulseHtml + enemyWarnHtml + (curReg
      ? `<div class="qt-region" role="button" tabindex="0" data-qt-go="worldmap" data-otip-t="${escAttr(regHead)}" data-otip-d="${escAttr(regTip)}" style="color:${curReg.color || 'var(--gold)'};cursor:pointer" aria-label="${escAttr(`${regHead} — ${regTip}`)}">📍 ${curReg.name} <small style="color:var(--text-dim)">(${regCount}/5 ${en ? 'Regions' : '疆域'})</small></div>`
      : '');
    const flyTip = i18nT('qt.flyTip', '点击平滑飞跃镜头定位目标');
    const castleTip = i18nT('qt.castleTip', '点击打开城堡建设与招募');
    const locateOnlyTip = i18nT('qt.locateOnlyTip', en ? 'Click to locate only (bottom-left action executes)' : '点击仅定位目标（左下主行动负责执行）');
    const renderItem = (it) => {
      const itTip = it.main ? locateOnlyTip : (it.goIcon === 'castle' ? castleTip : flyTip);
      const cls = `qt-item${it.main ? ' main' : ''}${it.done ? ' done' : ''}${it.extraCls ? ` ${it.extraCls}` : ''}`;
      return `<button type="button" class="${cls}" data-qt-go="${it.key}" data-otip-t="${escAttr(it.text)}" data-otip-d="${escAttr(itTip)}" aria-label="${escAttr(`${it.text} — ${itTip}`)}">
         <span class="qt-check">${it.done ? '✔' : (it.main ? '⚔' : '◇')}</span>
         <span class="qt-label">${escHtmlUi(it.text)}</span>
         <span class="qt-go-ico" aria-hidden="true">${icon(it.goIcon || 'compass', 12)}</span>
       </button>`;
    };
    const sideDone = sideItems.filter(it => it.done).length;
    const sideTotal = sideItems.length;
    const fmtSideLabel = (exp) => `${exp ? '▾' : '▸'} ${i18nT(exp ? 'qt.sideHide' : 'qt.sideShow', exp ? '收起支线 ({done}/{total})' : '支线目标 ({done}/{total})').replace('{done}', String(sideDone)).replace('{total}', String(sideTotal))}`;
    const sideExpanded = !!this.questSideExpanded;
    const sideWrapHtml = sideTotal > 0
      ? `<div class="qt-side-wrap">
           <button type="button" id="qt-side-toggle" class="qt-side-toggle" aria-expanded="${sideExpanded ? 'true' : 'false'}" aria-controls="qt-side-list">${escHtmlUi(fmtSideLabel(sideExpanded))}</button>
           <div id="qt-side-list" class="qt-side-list${sideExpanded ? '' : ' hidden'}">${sideItems.map(renderItem).join('')}</div>
         </div>`
      : '';
    const qtHtml = regHtml + renderItem(mainItem) + sideWrapHtml;
    if (!this._setHtmlIfChanged('questTracker', this.els.qtBody, qtHtml)) return;
    const sideToggle = this.els.qtBody.querySelector?.('#qt-side-toggle');
    if (sideToggle) {
      sideToggle.onclick = () => {
        this.questSideExpanded = !this.questSideExpanded;
        const exp = this.questSideExpanded;
        const sideList = this.els.qtBody.querySelector?.('#qt-side-list');
        if (sideList) sideList.classList.toggle('hidden', !exp);
        sideToggle.setAttribute('aria-expanded', exp ? 'true' : 'false');
        sideToggle.textContent = fmtSideLabel(exp);
        this._hudMemo.questTracker = null;
      };
    }
    this.els.qtBody.querySelectorAll('[data-qt-go]').forEach(el => {
      el.onclick = () => { this.hideTooltip(); this.h.onQuestClick?.(el.dataset.qtGo); };
      this._attachOverworldTip(el, {
        id: `qt-${el.dataset.qtGo}`,
        key: el.dataset.qtGo === 'worldmap' || el.dataset.qtGo === 'grailAtlas' ? 'T' : '',
        below: false,
      });
      if (el.tagName !== 'BUTTON') {
        el.addEventListener('keydown', (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            el.click();
          }
        });
      }
    });
  }

  // ---------- 多英雄快捷切换胶囊（直嵌英雄栏顶缘，单英雄零干扰） ----------
  updateHeroTabs(heroes, activeIdx, onSwitch) {
    const bar = this.els.heroTabs;
    const sleepBtn = $('btn-hero-sleep');
    if (onSwitch) this._onHeroSwitch = onSwitch;
    this._heroTabsRef = { heroes, activeIdx };
    if (!bar) return;
    const multi = Array.isArray(heroes) && heroes.length > 1;
    const lang = getLang();
    const en = lang === 'en';
    if (this.els.herobar && this.els.herobar.classList.contains('has-multi-hero') !== multi) {
      this.els.herobar.classList.toggle('has-multi-hero', multi);
    }
    if (sleepBtn) {
      const curH = Array.isArray(heroes) ? heroes[activeIdx] : null;
      const isSleep = !!(curH?._sleeping || curH?.sleeping);
      const sleepKey = `${lang}|${curH ? 1 : 0}|${isSleep ? 1 : 0}`;
      if (this._hudMemo.heroSleepBtn !== sleepKey) {
        this._hudMemo.heroSleepBtn = sleepKey;
        sleepBtn.classList.toggle('hidden', !curH);
        sleepBtn.innerHTML = formatHotkeyLabelHtml(isSleep ? i18nT('hero.wakeBtn', '☀ 唤醒 (Z)') : i18nT('hero.sleepBtn', '💤 休整 (Z)'));
        const sleepTip = en
          ? 'Rest / Wake Hero (Key Z) — lights warm camp lantern ring and skips hero on Tab / N'
          : '英雄营地休整 / 唤醒 (快捷键 Z) — 点亮暖琥珀营地灯环并在 Tab / N 切换时自动跳过';
        sleepBtn.dataset.otipD = sleepTip;
        sleepBtn.removeAttribute('title');
        sleepBtn.setAttribute('aria-label', sleepTip);
        sleepBtn.classList.toggle('q-on', isSleep);
        this._domPerfStats.hudWrites++;
      }
    }
    if (!multi) {
      if (!bar.classList.contains('hidden')) bar.classList.add('hidden');
      this._setHtmlIfChanged('heroTabs', bar, '');
      return;
    }
    if (bar.classList.contains('hidden')) bar.classList.remove('hidden');
    const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const rosterTip = i18nT('hero.rosterTabHint', '点击切换或按 Tab / N / 1–3 轮换英雄');
    const tabsHtml = heroes.map((h, i) => {
      const mpMax = Math.max(1, Number(h.moveMax ?? 15));
      const mpLeftRaw = Math.max(0, Number(h.movePoints ?? 0));
      const mpLeftFmt = fmtMove(mpLeftRaw);
      const mpMaxFmt = fmtMove(mpMax);
      const mpPct = Math.max(0, Math.min(100, Math.round((mpLeftRaw / mpMax) * 100)));
      const sleeping = !!(h._sleeping || h.sleeping);
      const exhausted = !sleeping && mpLeftRaw < 1;
      const mpCls = sleeping ? 'mp-sleep' : (exhausted ? 'mp-low' : (mpPct >= 40 ? 'mp-ok' : 'mp-mid'));
      const mpState = sleeping ? 'sleeping' : (exhausted ? 'exhausted' : (mpPct >= 40 ? 'ready' : 'low'));
      const readyDot = `<span class="hb-pill-ready ${sleeping ? 'is-sleep' : (exhausted ? 'is-empty' : '')}" aria-hidden="true"></span>`;
      const spBadge = (h.skillPoints || 0) > 0 ? `<span class="sp-tip hb-pill-sp" aria-hidden="true">★</span>` : '';
      const restBadge = sleeping ? `<span class="hb-pill-rest">💤 ${i18nT('hero.restShort', '休整')}</span>` : '';
      const totArmy = (h.army || []).reduce((s, a) => s + (a.count || 0), 0);
      const shortName = heroShortName(h);
      const tabHead = `${shortName} Lv.${h.level}${sleeping ? (en ? ' [Resting]' : '【休整中】') : ''}`;
      const tabDesc = en
        ? `ATK ${h.atk}/DEF ${h.def} · Troops ${totArmy} · Move ${mpLeftFmt}/${mpMaxFmt} · MP ${h.mp}/${h.mpMax}${h.skillPoints ? ` · Skill Pts ${h.skillPoints}` : ''}`
        : `攻${h.atk}/防${h.def} · 兵力 ${totArmy} · 移动 ${mpLeftFmt}/${mpMaxFmt} · 魔法 ${h.mp}/${h.mpMax}${h.skillPoints ? ` · 待分配技能点 ${h.skillPoints}` : ''}`;
      const tipAria = `${tabHead} — ${tabDesc} (${en ? `Key ${i + 1}` : `快捷键 ${i + 1}`})`;
      return `
      <button type="button" class="hero-tab hb-hero-pill ${i === activeIdx ? 'active' : ''} ${sleeping ? 'is-sleeping' : ''} ${exhausted ? 'is-exhausted' : ''}" data-hi="${i}" data-mp-state="${mpState}" data-otip-t="${escAttr(tabHead)}" data-otip-d="${escAttr(tabDesc)}" aria-label="${escAttr(tipAria)}" aria-pressed="${i === activeIdx ? 'true' : 'false'}">
        <span class="hb-pill-ava">${heroPortrait(h.classId, 18)}${readyDot}</span>
        <span class="hb-pill-body">
          <span class="hb-pill-name"><span class="hb-pill-title">${shortName}</span><small>Lv.${h.level}</small>${spBadge}</span>
          <span class="hb-pill-mp-row">
            <span class="hb-pill-mp-track"><span class="hb-pill-mp-fill ${mpCls}" style="width:${(exhausted || sleeping) ? 100 : mpPct}%"></span></span>
            ${sleeping ? restBadge : `<span class="hero-tab-mp">${mpLeftFmt}/${mpMaxFmt}</span>`}
          </span>
        </span>
      </button>`;
    }).join('') + `<button type="button" class="hb-roster-hk" id="btn-hero-tab-cycle" data-otip-t="${escAttr(en ? 'Cycle Active Hero' : '切换在编英雄')}" data-otip-d="${escAttr(rosterTip)}" aria-label="${escAttr(rosterTip)}">Tab</button>`;
    if (!this._setHtmlIfChanged('heroTabs', bar, tabsHtml)) return;
    bar.querySelectorAll('.hero-tab').forEach(el => {
      const hi = Number(el.dataset.hi);
      el.onclick = () => { this.hideTooltip(); (this._onHeroSwitch || this.h.onSwitchHeroIdx)?.(hi); };
      this._attachOverworldTip(el, { id: `hero-tab-${hi}`, key: String(hi + 1), below: false });
    });
    const tabBtn = bar.querySelector('#btn-hero-tab-cycle');
    if (tabBtn) {
      this._attachOverworldTip(tabBtn, { id: 'btn-hero-tab-cycle', key: 'Tab', below: false });
      tabBtn.onclick = () => {
        this.hideTooltip();
        const curList = this._heroTabsRef?.heroes || [];
        const curIdx = this._heroTabsRef?.activeIdx || 0;
        const switchCb = this._onHeroSwitch || this.h.onSwitchHeroIdx;
        if (curList.length < 2) return;
        for (let off = 1; off < curList.length; off++) {
          const ni = (curIdx + off) % curList.length;
          const nh = curList[ni];
          if (!(nh?._sleeping || nh?.sleeping) && Math.floor(nh?.movePoints ?? 0) >= 1) { switchCb?.(ni); return; }
        }
        for (let off = 1; off < curList.length; off++) {
          const ni = (curIdx + off) % curList.length;
          const nh = curList[ni];
          if (!(nh?._sleeping || nh?.sleeping)) { switchCb?.(ni); return; }
        }
        switchCb?.((curIdx + 1) % curList.length);
      };
    }
  }

  // ---------- 英雄栏 ----------
  updateHeroBar(hero, relicStash = [], opts = {}) {
    const en = getLang() === 'en';
    const xpNeed = hero.level * DIFF.xpThreshold;
    const xpPct = Math.min(100, (hero.xp / xpNeed) * 100).toFixed(1);
    const skillText = Object.entries(hero.skills || {}).filter(([, v]) => v > 0)
      .map(([k, v]) => `${skillName(k, SKILLS[k]?.name || k)}${en ? ' ' : ''}${v}`).join(en ? ' · ' : ' ');
    const cls = HERO_CLASSES[hero.classId];
    const displayName = heroShortName(hero);
    const hArts = hero.artifacts || [];
    const setSum = getHeroSetSummary(hero);
    const hasSet = setSum.activeCount > 0;
    const relicN = hArts.length;
    const relicStatHtml = relicN
      ? (setSum.activeCount >= 1
          ? `<span id="hb-relic-stat">${i18nT('hero.arts')} <b>${relicN}</b> · <b class="hb-set-badge is-active">★${setSum.activeCount}${en ? ` ${setSum.activeCount === 1 ? 'Set' : 'Sets'}` : '套'}</b></span>`
          : (setSum.partialCount > 0
              ? `<span id="hb-relic-stat">${i18nT('hero.arts')} <b>${relicN}</b> <span class="hb-set-badge is-partial">(1/2)</span></span>`
              : `<span id="hb-relic-stat">${i18nT('hero.arts')} <b>${relicN}</b></span>`))
      : '';
    const rankCls = (hasSet || (hero.level || 1) >= 7) ? 'rank-mythic' : ((hero.level || 1) >= 5 ? 'rank-gold' : ((hero.level || 1) >= 3 ? 'rank-silver' : ''));
    const hRankTitle = rankCls === 'rank-mythic' ? (en ? 'Mythic Commander' : '神话统帅')
      : rankCls === 'rank-gold' ? (en ? 'Grand Marshal' : '皇家大元帅')
      : rankCls === 'rank-silver' ? (en ? 'Royal General' : '王国将领')
      : (en ? 'Vanguard Commander' : '初阶统帅');
    const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const portraitTip = en ? `Open Hero Sheet / Relics / Formation (H) · Prestige: ${hRankTitle}` : `点击打开【英雄档案 / 宝物 / 阵型】(H) · 威望阶位：${hRankTitle}`;
    const nameTip = en ? 'Click to view Hero Sheet (H)' : '点击查看英雄详情 (H)';
    const spTip = en ? `Click to assign Skill Point (${hero.skillPoints})` : `点击立即分配技能点 (${hero.skillPoints})`;
    const xpTip = en
      ? `XP ${hero.xp}/${xpNeed} (${Math.max(0, xpNeed - hero.xp)} XP to Lv.${hero.level + 1})`
      : `当前经验 ${hero.xp}/${xpNeed}（还差 ${Math.max(0, xpNeed - hero.xp)} XP 晋升 Lv.${hero.level + 1} · 属性成长 + 技能点）`;
    const mpOverTip = hero.mp > hero.mpMax ? (en ? 'Astral Mana Overcharged (persists through dawn)' : '星界魔力超载中（次日破晓不衰减）') : '';
    const heroInfoHtml =
      `<div class="hero-bar-top">` +
        `<div class="hero-portrait-btn ${rankCls}" id="hb-portrait-btn" role="button" tabindex="0" data-otip-t="${escAttr(`${displayName} · ${hRankTitle}`)}" data-otip-d="${escAttr(portraitTip)}" aria-label="${escAttr(portraitTip)}">${heroPortrait(hero.classId, 42)}</div>` +
        `<div class="hero-bar-meta">` +
          `<div class="hero-head-row">` +
            `<div class="hero-name" style="cursor:pointer" id="hb-name-btn" role="button" tabindex="0" data-otip-t="${escAttr(`${displayName} Lv.${hero.level}`)}" data-otip-d="${escAttr(nameTip)}" aria-label="${escAttr(`${displayName} Lv.${hero.level} — ${nameTip}`)}">${displayName} Lv.${hero.level}${hero.skillPoints ? ` <small id="hb-sp-btn" class="sp-tip" role="button" tabindex="0" style="cursor:pointer;padding:1px 5px;border-radius:4px;border:1px solid rgba(194,107,255,.55);background:rgba(88,28,135,.45)" data-otip-t="${escAttr(en ? 'Unspent Skill Points' : '待分配技能点')}" data-otip-d="${escAttr(spTip)}" aria-label="${escAttr(spTip)}">${en ? `★SP(${hero.skillPoints})` : `★技能点(${hero.skillPoints})`}</small>` : ''}</div>` +
            (cls ? `<span class="hero-class-tag">${i18nT('clstag.' + hero.classId, cls.name.split(' · ')[1] || cls.title)}</span>` : '') +
          `</div>` +
          `<div class="hero-stats"><span>${i18nT('hero.atk')}<b>${hero.atk}</b> ${i18nT('hero.def')}<b>${hero.def}</b></span><span id="hb-mp-stat"${mpOverTip ? ` data-otip-t="${escAttr(en ? '⚡ Overcharged Mana' : '⚡ 星界魔力超载')}" data-otip-d="${escAttr(mpOverTip)}"` : ''}>${i18nT('hero.mp')} <b style="${hero.mp > hero.mpMax ? 'color:#c084fc' : ''}">${hero.mp > hero.mpMax ? '⚡' : ''}${hero.mp}/${hero.mpMax}</b></span>` +
          `${relicStatHtml}${skillText ? `<span>${skillText}</span>` : ''}</div>` +
        `</div>` +
      `</div>` +
      `<div class="xp-bar" id="hb-xp-bar" aria-label="${escAttr(xpTip)}"><div class="xp-fill" style="width:${xpPct}%"></div><span>${hero.xp}/${xpNeed}</span></div>`;
    const wireKbdClick = (el) => {
      if (!el) return;
      el.addEventListener('keydown', (e) => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          el.click();
        }
      });
    };
    if (this._setHtmlIfChanged('heroInfo', this.els.heroInfo, heroInfoHtml)) {
      const pBtn = $('hb-portrait-btn');
      if (pBtn) { pBtn.onclick = () => { this.hideTooltip(); this.h.onOpenHeroSheet?.(); }; wireKbdClick(pBtn); this._attachOverworldTip(pBtn, { id: 'hb-portrait', key: 'H', below: false }); }
      const nBtn = $('hb-name-btn');
      if (nBtn) { nBtn.onclick = () => { this.hideTooltip(); this.h.onOpenHeroSheet?.(); }; wireKbdClick(nBtn); this._attachOverworldTip(nBtn, { id: 'hb-name', key: 'H', below: false }); }
      const spBtn = $('hb-sp-btn');
      if (spBtn) { spBtn.onclick = (e) => { e.stopPropagation(); this.hideTooltip(); this.h.onOpenSkillPicker?.(); }; wireKbdClick(spBtn); this._attachOverworldTip(spBtn, { id: 'hb-sp', below: false }); }
      const mpStat = $('hb-mp-stat');
      if (mpStat && mpOverTip) this._attachOverworldTip(mpStat, { id: 'hb-mp-over', below: false });
      const xpBar = $('hb-xp-bar');
      if (xpBar) {
        this._setCompatTitleProp(xpBar, xpTip);
        xpBar.dataset.otipT = en ? `Hero Experience · Lv.${hero.level}` : `英雄成长经验 · Lv.${hero.level}`;
        xpBar.dataset.otipD = xpTip;
        this._attachOverworldTip(xpBar, { id: 'hb-xp', below: false });
      }
    }

    const armyArr = Array.isArray(hero.army) ? hero.army : [];
    const armyRawSum = armyArr.reduce((s, a) => s + evalStackPowerRaw(a), 0);
    const armyTotalPwr = Math.round(armyRawSum);
    const specSet = getHeroCombatSpecialtySet(hero);
    const armyHtml = armyArr.length
      ? (() => {
          const sumHead = en ? `Army Power ${armyTotalPwr}` : `军团总战力 ${armyTotalPwr}`;
          const sumDesc = en
            ? `${armyArr.length}/7 stacks · Click or press H for Hero Sheet & Auto-Sort`
            : `当前编队 ${armyArr.length}/7 槽 · 点击或按 H 打开英雄档案整编`;
          const summaryChip = `<div class="chip hb-army-summary" id="hb-army-summary" role="button" tabindex="0" data-otip-t="${escAttr(sumHead)}" data-otip-d="${escAttr(sumDesc)}" aria-label="${escAttr(`${sumHead} · ${armyArr.length}/7`)}">⚔ ${armyTotalPwr} · ${armyArr.length}/7</div>`;
          const stackChips = armyArr.map(a => {
            const t = UNITS[a.type];
            const uNm = unitName(a.type, t.name);
            const stRaw = evalStackPowerRaw(a);
            const stPwr = Math.round(stRaw);
            const pct = Math.round((stRaw / Math.max(1, armyRawSum)) * 100);
            const isSpec = specSet.has(a.type);
            const canUp = !!(opts?.barracksUpgraded && BASE_TO_UPGRADE[a.type]);
            const traits = (UNIT_TRAITS[a.type] || []).map(tr => traitName(tr.id, tr.name)).join(' / ');
            const chipHead = `${uNm} ×${a.count}`;
            const pwrLine = en
              ? `⚔ Power ${stPwr} (${pct}%)${isSpec ? ' · ★Spec' : ''}${canUp ? ' · ⬆Upgradable' : ''}`
              : `⚔ 战力 ${stPwr}（占 ${pct}%）${isSpec ? ' · ★专长' : ''}${canUp ? ' · ⬆可进阶' : ''}`;
            const statLine = en
              ? `ATK ${t.atk} · DEF ${t.def} · DMG ${t.dmg[0]}-${t.dmg[1]} · HP ${t.hp} · SPD ${t.spd}${traits ? `\n✦ ${traits}` : ''}\nClick to inspect full unit dossier`
              : `攻${t.atk} · 防${t.def} · 伤${t.dmg[0]}-${t.dmg[1]} · 血${t.hp} · 速${t.spd}${traits ? `\n✦ ${traits}` : ''}\n点击查看完整兵种档案`;
            const chipDesc = `${pwrLine}\n${statLine}`;
            const chipAria = `${chipHead} — ${chipDesc.replace(/\n/g, ' · ')}`;
            return `<div class="chip army-chip${isSpec ? ' is-specialty' : ''}${canUp ? ' is-upgradable' : ''}" role="button" tabindex="0" data-unit-inspect="${a.type}" data-unit-count="${a.count}" data-otip-t="${escAttr(chipHead)}" data-otip-d="${escAttr(chipDesc)}" style="${(!isSpec && !canUp) ? 'border-color:#3b82f6;' : ''}cursor:pointer" aria-label="${escAttr(chipAria)}">
            ${unitBadge(a.type, 15)}${isSpec ? '<span class="hb-spec-star" aria-hidden="true">★</span>' : ''}
            ${uNm} <b>${a.count}</b>${canUp ? '<span class="hb-up-mark" aria-hidden="true">⬆</span>' : ''}</div>`;
          }).join('');
          return summaryChip + stackChips;
        })()
      : `<div class="chip">${en ? 'No Troops' : '没有部队'}</div>`;
    if (this._setHtmlIfChanged('heroArmy', this.els.army, armyHtml)) {
      const sumBtn = $('hb-army-summary');
      if (sumBtn) {
        sumBtn.onclick = () => { this.hideTooltip(); this.h.onOpenHeroSheet?.(); };
        wireKbdClick(sumBtn);
        this._attachOverworldTip(sumBtn, { id: 'hb-army-summary', key: 'H', below: false });
      }
      this.els.army.querySelectorAll('[data-unit-inspect]').forEach(el => {
        el.onclick = () => { this.hideTooltip(); this.openUnitInspect(el.dataset.unitInspect, Number(el.dataset.unitCount) || 0); };
        wireKbdClick(el);
        this._attachOverworldTip(el, { id: `army-${el.dataset.unitInspect}`, below: false });
      });
    }

    const ratio = Math.max(0, hero.movePoints / Math.max(1, hero.moveMax));
    const mpWidth = (ratio * 100).toFixed(1) + '%';
    if (this._hudMemo.heroMpWidth !== mpWidth) {
      this._hudMemo.heroMpWidth = mpWidth;
      this.els.mpFill.style.width = mpWidth;
    }
    this._setTextIfChanged('heroMpText', this.els.mpText, `${i18nT('hero.move')} ${fmtMove(hero.movePoints)}/${fmtMove(hero.moveMax)}`);
  }

  /** 通关老客无外部种子时，按推荐目标自动预选剧本/职业/词条/难度 */
  applySmartVictoryPreselect(rec) {
    if (!rec || this._inboundSeed) return false;
    if (rec.scenario && Object.prototype.hasOwnProperty.call(SCENARIOS, rec.scenario)) {
      this.selectedScenario = rec.scenario;
    }
    if (rec.heroClass && Object.prototype.hasOwnProperty.call(HERO_CLASSES, rec.heroClass)) {
      this.selectedClass = rec.heroClass;
    }
    this.selectedMutators = new Set(
      (Array.isArray(rec.mutators) ? rec.mutators : []).filter(k => Object.prototype.hasOwnProperty.call(MUTATORS, k))
    );
    if (typeof document !== 'undefined' && (rec.diff === 'easy' || rec.diff === 'normal' || rec.diff === 'hard')) {
      document.querySelectorAll?.('button[data-diff]')?.forEach?.(btn => {
        btn?.classList?.toggle?.('diff-rec', btn.dataset?.diff === rec.diff);
      });
    }
    this.renderStartPickers();
    return true;
  }

  /** 更新标题页主存档单行摘要条（0 按钮纯文本，动态挂载于 .start-primary-row 下） */
  setStartSaveBrief(sv) {
    this._lastSaveBrief = sv || null;
    return this.syncStartSaveBrief();
  }

  syncStartSaveBrief() {
    if (typeof document === 'undefined') return null;
    let el = document.getElementById?.('start-save-brief') || this._startSaveBriefEl || null;
    if (!el && typeof document.createElement === 'function') {
      const card = document.querySelector?.('.start-card') || this.els?.startScreen?.querySelector?.('.start-card');
      if (card) {
        el = document.createElement('div');
        el.id = 'start-save-brief';
        el.className = 'start-save-brief hidden';
        el.setAttribute?.('role', 'status');
        const primRow = card.querySelector?.('.start-primary-row') || document.querySelector?.('.start-primary-row');
        if (primRow && primRow.nextSibling && typeof card.insertBefore === 'function') {
          card.insertBefore(el, primRow.nextSibling);
        } else if (primRow && typeof primRow.after === 'function') {
          primRow.after(el);
        } else if (typeof card.appendChild === 'function') {
          card.appendChild(el);
        }
        this._startSaveBriefEl = el;
      }
    }
    if (!el) return null;
    const sv = this._lastSaveBrief;
    if (!sv?.state) {
      el.classList?.add?.('hidden');
      el.textContent = '';
      el.removeAttribute?.('data-won');
      if (el.dataset) delete el.dataset.won;
      el.title = '';
      return el;
    }
    const bs = sv.state;
    const en = getLang() === 'en';
    const scenKey = bs.scenario && Object.prototype.hasOwnProperty.call(SCENARIOS, bs.scenario) ? bs.scenario : 'classic';
    const baseScenLabel = i18nT('scen.' + scenKey, SCENARIOS[scenKey]?.name || (en ? 'Emerald Isle' : '翡翠龙岛'));
    const chNum = Number(bs.campaignChapter);
    const scenLabel = chNum >= 1 ? campaignChapterTitle(chNum, baseScenLabel) : baseScenLabel;
    const rawDiff = sv.diff || bs.diff;
    const diffKey = (rawDiff === 'easy' || rawDiff === 'normal' || rawDiff === 'hard') ? rawDiff : 'normal';
    const diffLabel = i18nT(
      { easy: 'start.easy', normal: 'start.norm', hard: 'start.hard' }[diffKey],
      en ? ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[diffKey]) : ({ easy: '简单', normal: '普通', hard: '困难' }[diffKey])
    );
    const heroObj = bs.hero || bs.heroes?.[bs.activeHeroIdx || 0] || bs.heroes?.[0] || { classId: bs.heroClass || 'paladin' };
    const heroLabel = heroShortName({ name: heroObj.name, classId: heroObj.classId || bs.heroClass || 'paladin' });
    const gold = Number.isFinite(Number(bs.res?.gold)) ? Math.round(Number(bs.res.gold)) : 0;
    const day = Number.isFinite(Number(bs.day)) ? Math.max(1, Math.round(Number(bs.day))) : 1;
    if (bs.won === true) {
      el.setAttribute?.('data-won', '1');
      if (el.dataset) el.dataset.won = '1';
      el.textContent = i18nT(
        'start.saveBriefWon',
        en
          ? '👑 Run Cleared ({scen} · {day}d) · Open Custom or More Modes for a new run'
          : '👑 本局已凯旋（{scen} · {day}天）· 点「自定义」或「其他玩法」开启新征程'
      )
        .replaceAll('{scen}', scenLabel)
        .replaceAll('{day}', String(day));
    } else {
      el.removeAttribute?.('data-won');
      if (el.dataset) delete el.dataset.won;
      el.textContent = i18nT(
        'start.saveBriefActive',
        en ? '🏰 {scen} · {diff} · {hero} · 💰{gold}g' : '🏰 {scen} · {diff} · {hero} · 💰{gold}金'
      )
        .replaceAll('{scen}', scenLabel)
        .replaceAll('{diff}', diffLabel)
        .replaceAll('{hero}', heroLabel)
        .replaceAll('{gold}', String(gold));
    }
    el.title = el.textContent;
    el.classList?.remove?.('hidden');
    return el;
  }

  /** 动态挂载并同步标题页「其他玩法」内存档档案入口按钮 */
  syncStartSaveArchiveBtn(slots = null) {
    if (Array.isArray(slots)) this._lastStartSlots = slots;
    if (typeof document === 'undefined') return null;
    let btn = document.getElementById?.('btn-start-saves') || this._startSaveArchiveBtn || null;
    if (!btn && typeof document.createElement === 'function') {
      const footer = document.querySelector?.('#start-more-panel .start-footer-btns')
        || document.getElementById?.('start-more-panel')?.querySelector?.('.start-footer-btns')
        || null;
      if (footer && typeof footer.appendChild === 'function') {
        btn = document.createElement('button');
        btn.id = 'btn-start-saves';
        btn.type = 'button';
        btn.className = 'btn-gold';
        footer.appendChild(btn);
        this._startSaveArchiveBtn = btn;
      }
    }
    if (!btn) return null;
    btn.onclick = () => this.h?.onOpenStartSaves?.();
    const list = Array.isArray(slots) ? slots : (Array.isArray(this._lastStartSlots) ? this._lastStartSlots : []);
    const count = list.filter(s => !!s?.meta).length;
    const en = getLang() === 'en';
    btn.textContent = i18nT('start.savesBtn', en ? '💾 Save Archives ({n}/3)' : '💾 存档档案 ({n}/3)')
      .replaceAll('{n}', String(count));
    if (btn.dataset) btn.dataset.count = String(count);
    return btn;
  }

  /** 标题页存档档案与 JSON 导入导出弹窗（只读槽位 + 立即热载入） */
  openStartSaveArchiveModal({ slots = [], getSlots = null, hasAutoSave = false, onLoadSlot = null, onExport = null, onImport = null } = {}) {
    const en = getLang() === 'en';
    const curSlots = typeof getSlots === 'function' ? (getSlots() || []) : (Array.isArray(slots) ? slots : []);
    const slotList = (Array.isArray(curSlots) && curSlots.length > 0)
      ? curSlots
      : [1, 2, 3].map(slot => ({ slot, meta: null }));
    const normalizeSlotDate = (raw) => {
      if (!raw) return '';
      const s = String(raw);
      if (!en) return s;
      return s
        .replace(/上午\s*/g, 'AM ')
        .replace(/下午\s*/g, 'PM ')
        .replace(/[年月]/g, '-')
        .replace(/日/g, '')
        .replace(/[\u4e00-\u9fff]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    };
    const emptyLbl = i18nT('start.archiveEmpty', en ? 'Empty Archive' : '空存档槽位');
    const slotRows = slotList.map(sl => {
      const m = sl?.meta || null;
      const scKey = m?.scenario && Object.prototype.hasOwnProperty.call(SCENARIOS, m.scenario) ? m.scenario : 'classic';
      const scName = m ? i18nT('scen.' + scKey, SCENARIOS[scKey]?.name || (en ? 'Emerald Isle' : '翡翠龙岛')) : '';
      const diffKey = (m?.diff === 'easy' || m?.diff === 'normal' || m?.diff === 'hard') ? m.diff : 'normal';
      const diffLbl = m ? i18nT(
        { easy: 'start.easy', normal: 'start.norm', hard: 'start.hard' }[diffKey],
        en ? ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[diffKey]) : ({ easy: '简单', normal: '普通', hard: '困难' }[diffKey])
      ) : '';
      const wkNum = m ? (m.week || Math.floor(((m.day || 1) - 1) / 7) + 1) : 1;
      const dayStr = m ? (en ? `W${wkNum} · Day ${m.day || 1}` : `第${wkNum}周 · 第${m.day || 1}天`) : '';
      const goldChip = (m && Number.isFinite(m.gold))
        ? `<span class="slot-gold-pill">💰 ${m.gold}${en ? 'g' : '金'}</span>`
        : '';
      const dateClean = m ? normalizeSlotDate(m.date) : '';
      const info = m
        ? `<div class="slot-meta-wrap"><span class="slot-ava-ring">${heroPortrait(m.classId || 'paladin', 28)}</span><div class="slot-meta-txt"><div class="slot-head-line"><b>${en ? `Slot ${sl.slot}` : `槽位 ${sl.slot}`}</b><span class="slot-scen-pill">${escHtmlUi(scName)}</span><span class="slot-diff-pill is-${diffKey}">${escHtmlUi(diffLbl)}</span><span class="slot-day-pill">${escHtmlUi(dayStr)}</span></div><div class="slot-sub-line"><b>${escHtmlUi(heroShortName({ name: m.heroName, classId: m.classId }))}</b> <span class="slot-lv-tag">Lv.${m.level || 1}</span>${goldChip}${m.mutators ? ` <span class="slot-mut-tag">✦${m.mutators}</span>` : ''}${dateClean ? ` <small class="slot-date-txt">${escHtmlUi(dateClean)}</small>` : ''}</div></div></div>`
        : `<div class="slot-meta-wrap"><span class="slot-empty-orb">${sl.slot}</span><div class="slot-meta-txt"><b>${en ? `Slot ${sl.slot}` : `槽位 ${sl.slot}`}</b> <i style="color:var(--text-dim);font-size:11.5px">${escHtmlUi(emptyLbl)}</i></div></div>`;
      return `
      <div class="slot-row slot-card ${m ? 'has-save' : ''}" data-start-slot-card="${sl.slot}">
        ${info}
        <div style="display:flex;gap:6px;flex-shrink:0">
          <button type="button" class="btn-gold btn-sm" data-start-slot-load="${sl.slot}" title="${escHtmlUi(i18nT('slot.quickLoadTip', en ? 'Load this save slot and resume' : '读取此存档槽位并继续征战'))}" ${m ? '' : 'disabled'}>${en ? 'Load' : '读取'}</button>
        </div>
      </div>`;
    }).join('');
    const exportDisabled = hasAutoSave === false ? ' disabled' : '';
    this.openModal(
      `<div class="modal-title">💾 ${escHtmlUi(i18nT('start.archiveTitle', en ? 'Save Archives & Transfer' : '存档档案与导入导出'))}</div>
       <div class="start-archive-sub">${escHtmlUi(i18nT('start.archiveSub', en ? 'Load any manual slot directly, or import a JSON save to jump right into the map.' : '点击任意手动槽位直接载入，或导入 JSON 文件立即进入大地图。'))}</div>
       <div class="slot-list" style="margin-bottom:10px">${slotRows}</div>
       <div class="set-row" style="border-bottom:none;padding-bottom:2px">
         <span>${escHtmlUi(i18nT('set.savefile', en ? 'Save File' : '存档文件'))}</span>
         <div class="set-q">
           <button type="button" id="start-export" class="btn-gold"${exportDisabled}>${escHtmlUi(i18nT('set.export', en ? 'Export JSON' : '导出 JSON'))}</button>
           <button type="button" id="start-import" class="btn-gold">${escHtmlUi(i18nT('set.import', en ? 'Import JSON' : '导入 JSON'))}</button>
         </div>
         <input type="file" id="start-import-file" accept="application/json,.json" hidden>
       </div>
       <div class="modal-btns">
         <button type="button" id="btn-close-modal" class="btn-gold">${escHtmlUi(i18nT('ui.close', en ? 'Close' : '关闭'))}</button>
       </div>`
    );
    this.els.modalBox?.querySelectorAll?.('[data-start-slot-load]')?.forEach?.(btn => {
      btn.onclick = () => {
        const sNum = Number(btn.dataset.startSlotLoad);
        this.closeModal();
        onLoadSlot?.(sNum);
      };
    });
    const expBtn = $('start-export');
    if (expBtn) expBtn.onclick = () => {
      if (!onExport) return;
      const json = onExport();
      if (json) {
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `homm3d_save_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.toast(en ? 'Save exported to JSON' : '存档已导出', 'good');
      } else {
        this.toast(en ? 'No save data available to export' : '暂无可导出的存档', 'warn');
      }
    };
    const impBtn = $('start-import');
    const impFile = $('start-import-file');
    if (impBtn && impFile) {
      impBtn.onclick = () => impFile.click();
      impFile.onchange = (e) => {
        const file = e.target?.files?.[0];
        if (e.target) e.target.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => {
          if (!onImport) return;
          const ok = onImport(reader.result);
          if (ok) this.closeModal();
        };
        reader.readAsText(file);
      };
    }
    const closeBtn = $('btn-close-modal');
    if (closeBtn) closeBtn.onclick = () => this.closeModal();
    this._modalOnEsc = () => this.closeModal();
    this._modalRerender = () => this.openStartSaveArchiveModal({
      slots: typeof getSlots === 'function' ? getSlots() : curSlots,
      getSlots,
      hasAutoSave,
      onLoadSlot,
      onExport,
      onImport,
    });
  }

  /** 开启新征程前覆写当前未通关主档确认框（非铁人提供一键备份至手动槽位） */
  confirmOverwriteSave({ save = null, backupSlot = 3, isIronman = false, onBackupAndStart = null, onStartDirect = null, onCancel = null } = {}) {
    const en = getLang() === 'en';
    const bs = save?.state || {};
    const scenKey = bs.scenario && Object.prototype.hasOwnProperty.call(SCENARIOS, bs.scenario) ? bs.scenario : 'classic';
    const scenLabel = i18nT('scen.' + scenKey, SCENARIOS[scenKey]?.name || (en ? 'Emerald Isle' : '翡翠龙岛'));
    const rawDiff = save?.diff || bs.diff;
    const diffKey = (rawDiff === 'easy' || rawDiff === 'normal' || rawDiff === 'hard') ? rawDiff : 'normal';
    const diffLabel = i18nT(
      { easy: 'start.easy', normal: 'start.norm', hard: 'start.hard' }[diffKey],
      en ? ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[diffKey]) : ({ easy: '简单', normal: '普通', hard: '困难' }[diffKey])
    );
    const day = Number.isFinite(Number(bs.day)) ? Math.max(1, Math.round(Number(bs.day))) : 1;
    const wins = Number.isFinite(Number(bs.battlesWon)) ? Math.max(0, Math.round(Number(bs.battlesWon))) : 0;
    const slot = Number.isFinite(Number(backupSlot)) ? Math.max(1, Math.min(3, Math.round(Number(backupSlot)))) : 3;
    const descTxt = isIronman
      ? i18nT(
        'start.overwriteIronDesc',
        en
          ? '☠ Ironman run active ([{scen}] Day {day}). Manual backup is locked — starting a new run will permanently replace this save.'
          : '当前处于☠铁人模式（《{scen}》第 {day} 天），不支持转存手动槽位。开启新局将直接放弃并覆盖当前自动存档。'
      )
        .replaceAll('{scen}', scenLabel)
        .replaceAll('{day}', String(day))
      : i18nT(
        'start.overwriteDesc',
        en
          ? 'Current run: [{scen}] Day {day} ({diff} · {wins} wins). Starting a new run overwrites the auto-save — back it up to Slot {slot} first?'
          : '当前存档为《{scen}》第 {day} 天（{diff} · 胜 {wins} 场）。开启新局将覆盖自动存档，建议先转存至手动槽位 {slot}。'
      )
        .replaceAll('{scen}', scenLabel)
        .replaceAll('{day}', String(day))
        .replaceAll('{diff}', diffLabel)
        .replaceAll('{wins}', String(wins))
        .replaceAll('{slot}', String(slot));
    const btnsHtml = isIronman
      ? `<button type="button" id="btn-overwrite-direct" class="btn-gold btn-danger">${escHtmlUi(i18nT('start.overwriteDirectBtn', en ? '⚔ Start New Run' : '⚔ 直接开启新局'))}</button>
         <button type="button" id="btn-overwrite-cancel" class="btn-gold">${escHtmlUi(i18nT('start.overwriteCancelBtn', en ? 'Keep Current Save' : '保留当前存档'))}</button>`
      : `<button type="button" id="btn-overwrite-backup" class="btn-gold btn-primary">${escHtmlUi(i18nT('start.overwriteBackupBtn', en ? '💾 Backup to Slot {slot} & Start' : '💾 备份至槽位 {slot} 并开局').replaceAll('{slot}', String(slot)))}</button>
         <button type="button" id="btn-overwrite-direct" class="btn-gold">${escHtmlUi(i18nT('start.overwriteDirectBtn', en ? '⚔ Start New Run' : '⚔ 直接开启新局'))}</button>
         <button type="button" id="btn-overwrite-cancel" class="btn-gold">${escHtmlUi(i18nT('start.overwriteCancelBtn', en ? 'Keep Current Save' : '保留当前存档'))}</button>`;
    this.openModal(
      `<div class="modal-title">${escHtmlUi(i18nT('start.overwriteTitle', en ? 'Backup current progress before starting?' : '开启新征程前备份当前进度？'))}</div>
       <div class="overwrite-save-summary">${escHtmlUi(descTxt)}</div>
       <div class="modal-btns">${btnsHtml}</div>`
    );
    const bakBtn = $('btn-overwrite-backup');
    if (bakBtn) bakBtn.onclick = () => { this.closeModal(); onBackupAndStart?.(slot); };
    const dirBtn = $('btn-overwrite-direct');
    if (dirBtn) dirBtn.onclick = () => { this.closeModal(); onStartDirect?.(); };
    const cancelBtn = $('btn-overwrite-cancel');
    if (cancelBtn) cancelBtn.onclick = () => { this.closeModal(); onCancel?.(); };
    this._modalOnEsc = () => { this.closeModal(); onCancel?.(); };
    this._modalRerender = () => this.confirmOverwriteSave({ save, backupSlot: slot, isIronman, onBackupAndStart, onStartDirect, onCancel });
  }

  /** 更新标题页是否存在存档的状态与唯一主按钮强调（避免双主按钮） */
  setStartHasSave(hasSave) {
    const flag = !!hasSave;
    this.els.startScreen?.classList.toggle('has-save', flag);
    const recBtn = $('btn-start-recommended');
    if (recBtn) recBtn.classList.toggle('btn-primary', !flag);
    const contBtn = $('btn-continue-save');
    if (contBtn) {
      contBtn.classList.toggle('hidden', !flag);
      contBtn.classList.toggle('btn-primary', flag);
    }
    $('btn-start-campaign')?.classList.remove('btn-primary');
  }

  /** 纯展示更新单主行动按钮（#btn-primary-action），保证任何稳定状态至多一个强强调主按钮 */
  updatePrimaryAction(action) {
    const btn = $('btn-primary-action');
    const endBtn = $('btn-endturn');
    if (!action) {
      if (btn) {
        btn.classList.add('hidden');
        btn.classList.remove('btn-primary', 'is-primary');
        btn.disabled = false;
        btn.removeAttribute('aria-disabled');
        btn.removeAttribute('aria-label');
        delete btn.dataset.actionKind;
      }
      restoreEndTurnBtn(endBtn, true);
      this._hudMemo.primaryAction = null;
      return;
    }
    const lang = getLang();
    const kind = String(action.kind || 'endTurn');
    const enabled = action.enabled !== false;
    const pickTxt = (val) => {
      if (val && typeof val === 'object') return String(val[lang] ?? val.zh ?? val.en ?? '');
      return typeof val === 'string' ? val : '';
    };
    const incGold = Number.isFinite(Number(action.incomeGold)) ? Math.round(Number(action.incomeGold)) : 0;
    const readyRaw = action.readyHeroesCount ?? action.heroesLeft;
    const readyCount = Number.isFinite(Number(readyRaw)) ? Math.max(0, Math.floor(Number(readyRaw))) : 0;
    const rawSubInput = pickTxt(action.subText ?? action.sub);
    const heroesLeftText = (n) => lang === 'en'
      ? `${n} ${n === 1 ? 'hero' : 'heroes'} left`
      : i18nT('pa.heroesLeft', '{n} 位英雄可动').replace('{n}', String(n));
    let mainLabel = '';
    let subText = '';
    if (kind === 'endTurn') {
      const incStr = i18nT('pa.incomeFmt', '+{n}g').replace('{n}', String(incGold));
      mainLabel = pickTxt(action.label) || `${i18nT('pa.endTurn', '结束回合')} · ${incStr}`;
      subText = rawSubInput || (readyCount > 0 ? heroesLeftText(readyCount) : '');
    } else if (kind === 'nextHero') {
      const tgt = pickTxt(action.targetName || action.name);
      mainLabel = pickTxt(action.label) || (tgt
        ? i18nT('pa.nextHero', '切换 {name}').replace('{name}', tgt).trim()
        : i18nT('hero.next', '切换下一位英雄'));
      subText = rawSubInput || (readyCount > 0 ? heroesLeftText(readyCount) : '');
    } else if (kind === 'invest') {
      mainLabel = pickTxt(action.label) || i18nT('pa.invest', '王国首投 · 建城募兵');
      subText = rawSubInput || i18nT('pa.investSub', '0 步 · 建议会/升兵营');
    } else if (kind === 'reinforce') {
      mainLabel = pickTxt(action.label) || i18nT('pa.reinforce', '回城整军补兵');
      subText = rawSubInput || i18nT('pa.reinforceSub', '0 步 · 城堡招兵增援');
    } else if (kind === 'boss') {
      const costNum = Number(action.cost);
      mainLabel = pickTxt(action.label) || i18nT('pa.boss', '决战黑龙巢穴');
      subText = rawSubInput || (Number.isFinite(costNum) && costNum > 0
        ? i18nT('pa.bossSub', '移动 {cost} · 击败即通关').replace('{cost}', fmtMove(costNum))
        : i18nT('pa.bossSubNow', '立即接战 · 击败即通关'));
    } else if (kind === 'siege') {
      const costNum = Number(action.cost);
      const fortDef = i18nT('pa.siegeDefault', '暗黑堡垒');
      const rawTgt = pickTxt(action.targetName || action.name).trim();
      const fortName = rawTgt
        ? (lang === 'en' ? enemyNameLabel(rawTgt, fortDef) : (rawTgt === 'Enemy Fort' ? fortDef : rawTgt.slice(0, 6)))
        : fortDef;
      mainLabel = pickTxt(action.label) || i18nT('pa.siege', '攻占{name}').replace('{name}', fortName).trim();
      subText = rawSubInput || (Number.isFinite(costNum) && costNum > 0
        ? i18nT('pa.siegeSub', '移动 {cost} · 日增500金').replace('{cost}', fmtMove(costNum))
        : i18nT('pa.siegeSubNow', '立即攻城 · 日增500金'));
    } else if (kind === 'scout') {
      const costNum = Number(action.cost);
      const rawDir = pickTxt(action.dirKey || action.targetName || action.name).trim();
      const validDir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'].includes(rawDir) ? rawDir : '';
      const dirLbl = validDir ? i18nT(`qt.dir.${validDir}`, validDir) : '';
      mainLabel = pickTxt(action.label) || (dirLbl
        ? i18nT('pa.scoutLair', '向{dir}探路龙巢').replace('{dir}', dirLbl).trim()
        : (lang === 'en' ? 'Scout · Lair' : '探路黑龙巢穴'));
      subText = rawSubInput || (Number.isFinite(costNum) && costNum > 0
        ? i18nT('pa.scoutSub', '移动 {cost} · 探索迷雾').replace('{cost}', fmtMove(costNum))
        : i18nT('pa.scoutSub', '移动 {cost} · 探索迷雾').replace('{cost}', '0'));
    } else {
      const rawLbl = pickTxt(action.label);
      const tgt = pickTxt(action.targetName || action.name).trim();
      mainLabel = rawLbl || (kind === 'march' && !tgt
        ? i18nT('pa.marchNoTarget', '疾风行军')
        : i18nT('pa.' + kind, kind).replace('{name}', tgt).trim());
      if (rawSubInput) {
        subText = rawSubInput;
      } else if (Number.isFinite(Number(action.deficit)) && Number(action.deficit) > 0) {
        const shortTxt = i18nT('pa.shortFmt', '还差 {n}').replace('{n}', fmtMove(action.deficit));
        const spCost = Number(action.spellCost);
        subText = (kind === 'march' && Number.isFinite(spCost) && spCost > 0)
          ? `${shortTxt} · ${spCost} MP`
          : shortTxt;
      } else if (Number.isFinite(Number(action.cost)) && Number(action.cost) > 0) {
        subText = i18nT('pa.marchSub', '移动 {cost}').replace('{cost}', fmtMove(action.cost));
      }
    }
    const memoKey = `${lang}|${kind}|${enabled ? 1 : 0}|${incGold}|${mainLabel}|${subText}`;
    if (this._hudMemo.primaryAction === memoKey) {
      this._domPerfStats.hudSkips++;
      return;
    }
    this._hudMemo.primaryAction = memoKey;
    if (kind === 'endTurn') {
      if (endBtn) {
        endBtn.classList.add('btn-primary', 'btn-endturn-ready', 'pulse-ready', 'has-endturn-income');
        if (endBtn.dataset) endBtn.dataset.incomeGold = String(incGold);
        const incStr = i18nT('pa.incomeFmt', '+{n}g').replace('{n}', String(incGold));
        endBtn.innerHTML = `<span class="et-main">${formatHotkeyLabelHtml(i18nT('top.endturn', '结束回合 (空格)'), { cls: 'et-hk hk-hint' })}</span><span class="et-income">${escHtmlUi(incStr)}</span>`;
      }
      if (btn) {
        btn.classList.add('hidden');
        btn.classList.remove('btn-primary', 'is-primary');
      }
    } else {
      if (btn) {
        btn.classList.remove('hidden');
        btn.classList.add('btn-primary', 'is-primary');
      }
      restoreEndTurnBtn(endBtn, true);
    }
    if (btn) {
      btn.disabled = !enabled;
      btn.setAttribute('aria-disabled', enabled ? 'false' : 'true');
      btn.dataset.actionKind = kind;
      btn.innerHTML = `<span class="pa-main">${escHtmlUi(mainLabel)}</span>${subText ? `<span class="pa-sub">${escHtmlUi(subText)}</span>` : ''}`;
      btn.setAttribute('aria-label', subText ? `${mainLabel} (${subText})` : mainLabel);
      btn.removeAttribute('title');
      this._domPerfStats.hudWrites++;
    }
  }

  triggerPrimaryActionFeedback() {
    const btn = $('btn-primary-action');
    if (!btn || btn.classList?.contains('hidden') || btn.disabled) return false;
    clearTimeout(this._paTriggerTimer);
    btn.classList?.remove('is-triggered');
    void btn.offsetWidth;
    btn.classList?.add('is-triggered');
    this._paTriggerTimer = setTimeout(() => {
      btn.classList?.remove('is-triggered');
      this._paTriggerTimer = null;
    }, 130);
    return true;
  }

  // ---------- 模式切换 ----------
  setMode(mode) {
    this._f3dRecent = [];
    this._wfRecent = [];
    if (mode !== 'town' && mode !== 'map' && this.isTownOpen()) {
      this.closeTownScreen({ silent: true });
    }
    this.els.topbar.classList.toggle('hidden', mode === 'start' || mode === 'town');
    this.els.herobar.classList.toggle('hidden', mode !== 'map');
    this.els.battlebar.classList.toggle('hidden', mode !== 'battle');
    this.els.hint?.classList.add('hidden');
    if (this.els.questTracker) this.els.questTracker.classList.toggle('hidden', mode !== 'map');
    if (this.els.heroTabs && mode !== 'map') this.els.heroTabs.classList.add('hidden');
    document.querySelectorAll('.map-only').forEach(el => el.classList.toggle('hidden', mode !== 'map'));
    document.querySelectorAll('.battle-only').forEach(el => el.classList.toggle('hidden', mode !== 'battle'));
    const mm = $('minimap');
    if (mm) mm.classList.toggle('hidden', mode !== 'map');
    const log = $('battle-log');
    if (log) {
      log.classList.add('hidden');
      log.classList.remove('mobile-show');
      if (mode === 'battle') this._resetBattleLog(log);
    }
    if (mode === 'battle') {
      // 进战清理大地图操作引导条，避免遮挡战场与首领战吼横幅
      this._battleLogUserOpened = false;
      this._battleLogUserClosed = false;
      this._lastBattleTools = null;
      this._battleEmphasisMode = null;
      this.els.battlebar?.classList.remove('aux-open', 'is-auto-active', 'is-takeover-pending');
      if (this.els.btnAuto) this.els.btnAuto.disabled = false;
      const auxBtn = $('btn-battle-aux-toggle');
      if (auxBtn) {
        auxBtn.setAttribute('aria-expanded', 'false');
        auxBtn.textContent = i18nT('bat.aux', '辅助');
      }
      this.els.toasts.querySelectorAll('.toast.guide').forEach(el => el.remove());
      this.syncBattleToggleAria({ log: false, camPreset: 0, threat: false, auto: false, speed: 1 });
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => this._syncBattlebarClearance());
      else this._syncBattlebarClearance();
    }
    if (mode !== 'battle') {
      this._lastBattleTools = null;
      this._battleEmphasisMode = null;
      this.els.battlebar?.classList.remove('aux-open', 'is-auto-active', 'is-takeover-pending');
      if (this.els.btnAuto) this.els.btnAuto.disabled = false;
      const auxBtn = $('btn-battle-aux-toggle');
      if (auxBtn) {
        auxBtn.setAttribute('aria-expanded', 'false');
        auxBtn.textContent = i18nT('bat.aux', '辅助');
      }
      if (this._blScrollRaf) { cancelAnimationFrame(this._blScrollRaf); this._blScrollRaf = 0; }
      clearTimeout(this._quoteTimer);
      this._quoteTimer = null;
      $('battle-quote')?.remove();
      this.setTacticsRibbonVisible(false);
      this.setAutoBattleIndicator(false);
      this.setBattleEmphasis('none');
      this.hideSpellCastBar();
      this.clearStackHoverPreview();
      this.els.labels.innerHTML = '';
      this.setHint('');
      this.closeSpellMenu();
      this.hideTooltip();
    }
    if (mode !== 'map') {
      clearTimeout(this._paTriggerTimer);
      this._paTriggerTimer = null;
      $('btn-primary-action')?.classList?.remove('is-triggered');
      restoreEndTurnBtn($('btn-endturn'), true);
      this._hudMemo.primaryAction = null;
      this.hideDimensionDoorBar?.();
      this.hideRegionDiscovery?.();
      this.hideWeekBanner?.();
      this.setEnemyTurnBanner(false);
      const cDot = ($('btn-castle-quick') || $('btn-castle'))?.querySelector('.btn-dot');
      if (cDot) cDot.classList.add('hidden');
      this._hudMemo.castleReadyDot = null;
      if (mode === 'start') {
        this.resetTopbarResourceBaseline();
        clearTimeout(this.bannerTimer);
        this.bannerTimer = null;
        $('turn-banner')?.classList.remove('tb-anim');
        clearTimeout(this._vigTimer);
        this._vigTimer = null;
        $('vignette')?.classList.remove('vig-gold', 'vig-fire', 'vig-arcane');
        clearTimeout(this._importCloseTimer);
        this._importCloseTimer = null;
        if (this.els.weekBadge) this.els.weekBadge.classList.add('hidden');
        if (this.els.heroTabs) { this.els.heroTabs.innerHTML = ''; this._hudMemo.heroTabs = null; }
        if (this.els.floaters) this.els.floaters.innerHTML = '';
      }
    }
    this._modeEpoch = (this._modeEpoch || 0) + 1;
  }

  setUndoAvailable(available) {
    const btn = $('btn-undo');
    if (btn) btn.classList.toggle('hidden', !available);
  }

  // ---------- 提示与 Steam 成就横幅 ----------
  toast(msg, cls = '') {
    const normCls = String(cls || '').trim();
    const out = localizeRuntimeText(msg);
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const host = this.els?.toasts;
    if (!host) return null;
    const normalToasts = Array.from(host.children || []).filter(el => !el.classList?.contains('guide'));
    const tail = normalToasts[normalToasts.length - 1] || null;
    if (
      tail &&
      tail.dataset?.toastText === out &&
      (tail.dataset?.toastCls || '') === normCls &&
      (now - Number(tail.dataset?.toastAt || 0)) <= 900
    ) {
      tail.dataset.toastAt = String(now);
      clearTimeout(tail._toastTimer);
      clearTimeout(tail._toastPingTimer);
      tail.classList?.remove('is-toast-ping');
      if (!isReducedMotion() && tail.style) {
        tail.style.animation = 'none';
        void tail.offsetWidth;
        tail.style.animation = '';
      }
      tail.classList?.add('is-toast-ping');
      tail._toastPingTimer = setTimeout(() => {
        tail.classList?.remove('is-toast-ping');
        tail._toastPingTimer = null;
      }, 120);
      tail._toastTimer = setTimeout(() => tail.remove?.(), 2400);
      return tail;
    }
    const d = document.createElement('div');
    d.className = normCls ? ('toast ' + normCls) : 'toast';
    if (d.dataset) {
      d.dataset.toastText = out;
      d.dataset.toastCls = normCls;
      d.dataset.toastAt = String(now);
    }
    if (getLang() === 'en' && out === 'Imperial milestone recorded in the realm annals') {
      this._fallbackToastCount = (this._fallbackToastCount || 0) + 1;
      if (d.dataset) d.dataset.fallback = '1';
    }
    d.textContent = out;
    host.appendChild(d);
    const curNormals = Array.from(host.children || []).filter(el => !el.classList?.contains('guide'));
    while (curNormals.length > 2) {
      const oldest = curNormals.shift();
      clearTimeout(oldest._toastTimer);
      clearTimeout(oldest._toastPingTimer);
      oldest.remove?.();
    }
    d._toastTimer = setTimeout(() => d.remove?.(), 2400);
    return d;
  }
  guide(msg) {
    this.els.toasts.querySelectorAll('.toast.guide').forEach(el => el.remove());
    const d = document.createElement('div');
    d.className = 'toast guide';
    d.dataset.rawGuide = String(msg ?? '');
    d.innerHTML = `<span>${localizeRuntimeText(msg)}</span><b>✕</b>`;
    d.querySelector('b').onclick = () => d.remove();
    this.els.toasts.appendChild(d);
    while (this.els.toasts.children.length > 4) this.els.toasts.firstChild.remove();
    setTimeout(() => d.remove(), 7000);
  }
  syncGuideToasts() {
    this.els.toasts?.querySelectorAll('.toast:not(.guide)').forEach(el => {
      clearTimeout(el._toastTimer);
      clearTimeout(el._toastPingTimer);
      el.remove();
    });
    this.els.toasts?.querySelectorAll('.toast.guide').forEach(el => {
      const raw = el.dataset.rawGuide;
      const sp = el.querySelector('span');
      if (raw && sp) sp.textContent = getLang() === 'en' ? localizeRuntimeText(raw) : raw;
    });
  }
  showAchievementToast(def) {
    if (!this.els.achToasts) return;
    playRichSfx('achievement');
    const en = getLang() === 'en';
    const d = document.createElement('div');
    d.className = `ach-toast rarity-${def.rarity || 'common'}`;
    d.innerHTML = `
      <div class="ach-ico">${icon(def.icon || 'trophy', 22)}</div>
      <div>
        <div class="ach-kicker">🏆 ${en ? 'Achievement Unlocked' : '成就已解锁'} · ${rarityLabel(def.rarity, RARITY_LABEL[def.rarity] || '精良')}</div>
        <div class="ach-name">${achievementName(def.id, def.name)}</div>
        <div class="ach-desc">${achievementDesc(def.id, def.desc)}</div>
      </div>`;
    this.els.achToasts.appendChild(d);
    while (this.els.achToasts.children.length > 3) this.els.achToasts.firstChild.remove();
    setTimeout(() => d.remove(), 4800);
  }
  setHint(text) {
    const raw = String(text ?? '');
    const ov = (typeof this.h.getBattleHintOverride === 'function')
      ? this.h.getBattleHintOverride(raw)
      : null;
    const chosen = (typeof ov === 'string' && ov.trim()) ? ov : raw;
    const out = (getLang() === 'en' && chosen) ? localizeRuntimeText(chosen) : chosen;
    this._setTextIfChanged('battleHint', this.els.battleHint, out);
  }

  /** 立即收起疆域发现横幅（摄影模式或弹窗打开时防遮挡） */
  hideRegionDiscovery() {
    clearTimeout(this._rbFadeTimer);
    clearTimeout(this._rbRemoveTimer);
    this._rbFadeTimer = null;
    this._rbRemoveTimer = null;
    document.getElementById('region-banner')?.remove();
  }

  /** 踏入新大陆疆域时的羊皮纸鎏金电影级发现横幅（自动避开摄影模式与弹窗，2.8s 优雅淡出，中英双语） */
  showRegionDiscovery(region, opts = {}) {
    if (!region) return null;
    if (typeof document !== 'undefined' && document.body?.classList.contains('photo-mode')) return null;
    if (this.isModalOpen()) return null;
    this.hideWeekBanner();
    this.hideRegionDiscovery();
    const xp = Number.isFinite(Number(opts.xp)) ? Math.max(0, Math.round(Number(opts.xp))) : 60;
    const prefix = i18nT('region.prefix', '发现新疆域');
    const rewardText = opts.rewardText || (xp > 0 ? i18nT('region.reward', '✦ 探索奖励 +{xp} 经验').replace('{xp}', String(xp)) : '');
    const accent = region.color || 'var(--gold-bright)';
    const d = document.createElement('div');
    d.id = 'region-banner';
    d.className = 'region-banner';
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    d.style.borderColor = accent;
    d.innerHTML =
      `<div class="rb-title" style="color:${accent}">✦ ${prefix} · ${region.name} ✦</div>` +
      `<div class="rb-orn"></div>` +
      (rewardText ? `<div class="rb-reward">${rewardText}</div>` : '') +
      (region.sub ? `<div class="rb-sub">${region.sub}</div>` : '');
    document.body.appendChild(d);
    this._rbFadeTimer = setTimeout(() => d.classList.add('rb-out'), 2320);
    this._rbRemoveTimer = setTimeout(() => { d.remove(); this._rbFadeTimer = null; this._rbRemoveTimer = null; }, 2800);
    return d;
  }

  /** 战场高光瞬间全屏边缘暗角辉光冲击（暴击金光 / 烈焰吐息 / 奥术绝技） */
  flashVignette(kind = 'gold') {
    if (isReducedMotion()) return;
    const v = $('vignette');
    if (!v) return;
    v.classList.remove('vig-gold', 'vig-fire', 'vig-arcane');
    void v.offsetWidth;
    v.classList.add(`vig-${kind}`);
    clearTimeout(this._vigTimer);
    this._vigTimer = setTimeout(() => v.classList.remove('vig-gold', 'vig-fire', 'vig-arcane'), 480);
  }

  // ---------- 战场 UI ----------
  updateQueue(queue, active, round, nextRoundPreview = []) {
    const lang = getLang();
    const ri = $('round-ind');
    if (ri) this._setTextIfChanged('roundInd', ri, i18nT('bat.roundFmt', '第 {n} 回合').replace('{n}', String(round)));
    const items = [];
    const stackMap = new Map();
    const maxCur = (typeof window !== 'undefined' && window.innerWidth >= 1480) ? 6 : 4;
    if (active) { stackMap.set(active.id, active); items.push(this.queueChip(active, true)); }
    for (const st of queue.slice(0, maxCur)) if (st.alive) { stackMap.set(st.id, st); items.push(this.queueChip(st, false)); }
    if (nextRoundPreview && nextRoundPreview.length) {
      const slotsLeft = (typeof window !== 'undefined' && window.innerWidth >= 1480) ? 3 : 2;
      const nrTip = lang === 'en' ? 'Next-round initiative preview' : '下回合优先行动顺位预览';
      items.push(`<span class="q-next-div" tabindex="0" style="font-size:10.5px;color:var(--gold);padding:2px 5px;border-left:1px solid rgba(255,215,107,.45);opacity:.88;white-space:nowrap;flex-shrink:0" aria-label="${nrTip}">R${round + 1} ▶</span>`);
      for (const ns of nextRoundPreview.slice(0, slotsLeft)) {
        if (ns.alive) { stackMap.set(ns.id, ns); items.push(this.queueChip(ns, false, true)); }
      }
    }
    const queueHtml = items.join('');
    let ariaSig = `${round}|${lang}`;
    for (const st of stackMap.values()) {
      ariaSig += `;${st.id},${st.count},${st.topHP},${st.spdBonus || 0},${st.defending ? 1 : 0},${st.blessRounds || 0},${st.prayerRounds || 0},${st.shieldRounds || 0},${st.enraged ? 1 : 0},${st.bloodlustRounds || 0},${st.slowRounds || 0},${st.blindRounds || 0},${st.waited ? 1 : 0}`;
    }
    const queueKey = `${ariaSig}#${this._htmlFingerprint(queueHtml)}`;
    if (this._hudMemo.battleQueue === queueKey) {
      this._domPerfStats.hudSkips++;
      return;
    }
    this._hudMemo.battleQueue = queueKey;
    this.els.queue.innerHTML = queueHtml;
    this._domPerfStats.hudWrites++;
    const nextDiv = this.els.queue.querySelector('.q-next-div');
    if (nextDiv) {
      const showNext = () => {
        if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
        const r = nextDiv.getBoundingClientRect();
        if (!r || r.width <= 0) return;
        const en = getLang() === 'en';
        const html = `<div class="tt-bat-act" data-btip="q-next-div">` +
          `<div class="tt-bat-act-head"><span class="tt-bat-act-title">▶ ${en ? `Round ${round + 1} Preview` : `第 ${round + 1} 回合顺位预览`}</span></div>` +
          `<div class="tt-bat-act-desc">${en ? 'Shows the fastest stacks scheduled to act first next round.' : '预览下回合按当前有效速度最先行动的部队顺位。'}</div>` +
        `</div>`;
        this.showTooltip(r.left + r.width / 2 - 120, r.top - 10, html, { allowTouch: true });
      };
      nextDiv.onmouseenter = showNext;
      nextDiv.onfocus = showNext;
      nextDiv.onmouseleave = () => this.hideTooltip();
      nextDiv.onblur = () => this.hideTooltip();
    }
    this.els.queue.querySelectorAll('.q-chip').forEach(el => {
      const sid = Number(el.dataset.stackId);
      const st = stackMap.get(sid);
      const en = getLang() === 'en';
      if (st) {
        const isActChip = el.classList.contains('q-active');
        const isDimChip = el.classList.contains('q-dim');
        const turnTag = isActChip ? i18nT('q.active', '当前行动')
          : isDimChip ? i18nT('q.nextRd', '下回合')
          : (st.waited ? i18nT('q.waited', '等待中') : '');
        const buffs = [
          st.defending && (en ? 'Defend' : '防御'),
          st.blessRounds > 0 && `${en ? 'Bless' : '祝福'}(${st.blessRounds})`,
          st.prayerRounds > 0 && `${en ? 'Prayer' : '祈祷'}(${st.prayerRounds})`,
          st.shieldRounds > 0 && `${en ? 'Shield' : '护盾'}(${st.shieldRounds})`,
          st.enraged && (en ? 'Enraged' : '狂怒'),
          st.bloodlustRounds > 0 && `${en ? 'Fury' : '嗜血'}(${st.bloodlustRounds})`,
          (st.spdBonus || 0) > 0 && (en ? 'Haste' : '加速'),
          st.slowRounds > 0 && `${en ? 'Slow' : '减速'}(${st.slowRounds})`,
          st.blindRounds > 0 && `${en ? 'Blind' : '失明'}(${st.blindRounds})`,
        ].filter(Boolean);
        const effSpd = st.t.spd + (st.spdBonus || 0);
        const uNm = unitName(st.type, st.t.name);
        const sideLbl = st.side === 0 ? (en ? 'Ally' : '我方') : (en ? 'Enemy' : '敌方');
        el.removeAttribute('title');
        el.setAttribute('aria-label', en
          ? `${sideLbl} ${uNm} x${st.count}${turnTag ? `, ${turnTag}` : ''}, HP ${st.topHP}/${st.t.hp}, SPD ${effSpd}${buffs.length ? `, ${buffs.join(', ')}` : ''}`
          : `${sideLbl} ${st.t.name} ×${st.count}${turnTag ? `，${turnTag}` : ''}，生命 ${st.topHP}/${st.t.hp}，速度 ${effSpd}${buffs.length ? `，${buffs.join('、')}` : ''}`);
      } else {
        const fb = en
          ? 'Hover to preview threat range · Click to inspect live unit stats (Key I)'
          : '悬停预览威胁范围 · 点击查看部队实时战术档案 (快捷键 I)';
        el.removeAttribute('title');
        el.setAttribute('aria-label', fb);
      }
      const enter = e => {
        el.classList.add('q-hovered');
        this.h.onQueueHover?.(sid, e);
      };
      const leave = () => {
        el.classList.remove('q-hovered');
        this.h.onQueueLeave?.();
      };
      el.onmouseenter = enter;
      el.onmouseleave = leave;
      el.onfocus = () => {
        const r = el.getBoundingClientRect();
        enter({ clientX: r.left + r.width / 2, clientY: r.top });
      };
      el.onblur = leave;
      el.onclick = () => this.h.onQueueClick?.(sid);
      el.onkeydown = e => {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          e.stopPropagation();
          this.h.onQueueClick?.(sid);
        }
      };
    });
  }
  queueChip(st, isActive, dim = false) {
    const statusIcon = st.blindRounds > 0 ? `<span class="q-st" style="color:#c084fc" aria-hidden="true">👁</span>`
      : st.enraged ? `<span class="q-st" style="color:#f97316" aria-hidden="true">🔥</span>`
      : st.slowRounds > 0 ? `<span class="q-st" style="color:#67e8f9" aria-hidden="true">❄</span>`
      : ((st.spdBonus || 0) > 0 || (st.prayerRounds || 0) > 0) ? `<span class="q-st" style="color:#fde047" aria-hidden="true">⚡</span>`
      : (st.defending ? `<span class="q-st" style="color:#cbd5e1" aria-hidden="true">🛡</span>`
      : (st.waited && !isActive && !dim ? `<span class="q-st" style="color:#fcd34d" aria-hidden="true">⏳</span>` : ''));
    const retalDot = (st.alive && (st.retaliated || st.retaliationsLeft <= 0))
      ? `<span class="q-noret" aria-hidden="true">·</span>`
      : '';
    const sideCls = st.side === 0 ? 'q-ally' : 'q-enemy';
    return `<div class="chip q-chip ${sideCls} ${isActive ? 'q-active' : ''} ${dim ? 'q-dim' : ''}" role="button" tabindex="0" data-stack-id="${st.id}" style="cursor:pointer">
      ${unitBadge(st.type, 15)}${statusIcon}<span class="q-name">${unitName(st.type, st.t.name)}</span><b class="q-cnt">${st.count}</b>${retalDot}</div>`;
  }
  updateActivePanel(st, heroMp) {
    if (!st) { this._setHtmlIfChanged('activeInfo', this.els.activeInfo, ''); return; }
    const t = st.t;
    const en = getLang() === 'en';
    const sideName = st.side === 0 ? i18nT('bat.ally', '我方') : i18nT('bat.enemy', '敌方');
    const rdUnit = en ? ' rds' : '回合';
    const statusItems = [];
    const pushSt = (key, tone, rds = 0) => {
      const info = battleStatusInfo(key);
      const lbl = rds > 0 ? `${info.name}(${rds})` : info.name;
      const head = rds > 0 ? `${info.name} · ${rds}${rdUnit}` : info.name;
      statusItems.push(`<span class="ai-status-pill is-${tone}" tabindex="0" data-ai-tip-t="${head}" data-ai-tip-d="${info.desc}">${lbl}</span>`);
    };
    if (st.defending) pushSt('defending', 'buff', 0);
    if (st.blessRounds > 0) pushSt('bless', 'gold', st.blessRounds);
    if (st.prayerRounds > 0) pushSt('prayer', 'gold', st.prayerRounds);
    if (st.shieldRounds > 0) pushSt('shield', 'buff', st.shieldRounds);
    if (st.bloodlustRounds > 0) pushSt('bloodlust', 'gold', st.bloodlustRounds);
    if ((st.spdBonus || 0) > 0 && !(st.prayerRounds > 0)) pushSt('haste', 'buff', 0);
    if (st.enraged) pushSt('enraged', 'debuff', 0);
    if (st.slowRounds > 0) pushSt('slow', 'debuff', st.slowRounds);
    if (st.blindRounds > 0) pushSt('blind', 'debuff', st.blindRounds);

    const traitItems = (UNIT_TRAITS[st.type] || []).map(tr => {
      const tn = traitName(tr.id, tr.name);
      const td = traitDesc(tr.id, tr.desc);
      return `<span class="trait-pill" tabindex="0" data-ai-tip-t="✦ ${tn}" data-ai-tip-d="${td}">${tn}</span>`;
    });
    const pillsRow = [...statusItems, ...traitItems].join('');
    const activeHtml =
      `<div class="ai-wrap">` +
        `<span class="ai-unit-medallion ${st.side === 1 ? 'is-enemy' : 'is-ally'}" data-ai-unit="${st.type}">${unitBadge(st.type, 18)}</span>` +
        `<div class="ai-body">` +
          `<div class="ai-head-line"><b style="color:${st.side === 0 ? '#7db8ff' : '#ff9a8a'}">${sideName} · ${unitName(st.type, t.name)}</b><span>x${st.count}</span></div>` +
          `<span class="ai-line">${en ? 'HP' : '生命'} ${st.topHP}/${t.hp} · ${i18nT('hero.atk')}${t.atk} ${i18nT('hero.def')}${t.def} · ${en ? 'DMG' : '伤害'} ${t.dmg[0]}-${t.dmg[1]} · ${en ? 'SPD' : '速度'} ${t.spd + (st.spdBonus || 0)}` +
          (t.shots ? ` · ${en ? 'Ammo' : '弹药'} ${st.infiniteAmmo ? '∞' : st.shotsLeft}` : '') + `</span>` +
          (pillsRow ? `<div class="ai-traits">${pillsRow}</div>` : '') +
        `</div>` +
      `</div>`;
    if (!this._setHtmlIfChanged('activeInfo', this.els.activeInfo, activeHtml)) return;
    this.els.activeInfo.querySelectorAll('[data-ai-tip-t]').forEach(pill => {
      const show = (ev) => {
        if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
        if (ev?.type === 'focus' && (performance.now() < (this._suppressFocusTipUntil || 0) || (pill.matches && !pill.matches(':focus-visible')))) return;
        const r = pill.getBoundingClientRect();
        const barR = $('battlebar')?.getBoundingClientRect();
        const y = barR && barR.top > 0 ? Math.min(r.top - 8, barR.top - 10) : (r.top - 10);
        const html = `<div class="tt-ai-pill"><div class="tt-ai-pill-head">${pill.dataset.aiTipT}</div><div class="tt-ai-pill-desc">${pill.dataset.aiTipD}</div></div>`;
        this.showTooltip(r.left + r.width / 2 - 120, y, html, { allowTouch: true });
      };
      const hide = () => this.hideTooltip();
      pill.onmouseenter = show;
      pill.onfocus = show;
      pill.onmouseleave = hide;
      pill.onblur = hide;
    });
  }
  updateBattlePower(allyPow, enemyPow) {
    const bar = $('battle-power-bar');
    if (!bar) return;
    const lang = getLang();
    const tot = Math.max(1, allyPow + enemyPow);
    const pct = Math.max(0, Math.min(100, Math.round((allyPow / tot) * 100)));
    const bpKey = `${lang}|${allyPow}|${enemyPow}|${pct}`;
    if (this._hudMemo.battlePower === bpKey) {
      this._domPerfStats.hudSkips++;
      return;
    }
    this._hudMemo.battlePower = bpKey;
    const al = $('bp-ally-lbl'), el = $('bp-enemy-lbl'), fill = $('bp-fill-ally');
    if (al) al.textContent = `⚔ ${pct}%`;
    if (el) el.textContent = `${100 - pct}% ☠`;
    if (fill) fill.style.width = `${pct}%`;
    const bpDesc = lang === 'en'
      ? `Your Forces ${allyPow} (${pct}%) vs Enemy Forces ${enemyPow} (${100 - pct}%)`
      : `我军残存战力 ${allyPow} (${pct}%) vs 敌军残存战力 ${enemyPow} (${100 - pct}%)`;
    bar.dataset.bpTip = bpDesc;
    bar.setAttribute('aria-label', lang === 'en' ? `Battle Balance of Power: ${bpDesc}` : `战场实时战力天平：${bpDesc}`);
    bar.removeAttribute('title');
    this._domPerfStats.hudWrites++;
  }
  updateMuteButton(muted) {
    const m = !!muted;
    this._mutedState = m;
    const lang = getLang();
    const sm = $('set-mute');
    const muteKey = `${lang}|${m ? 1 : 0}|${sm ? 1 : 0}`;
    if (this._hudMemo.muteBtn === muteKey) {
      this._domPerfStats.hudSkips++;
      return;
    }
    this._hudMemo.muteBtn = muteKey;
    this._domPerfStats.hudWrites++;
    const en = lang === 'en';
    const b = $('btn-mute-quick');
    if (b) {
      b.textContent = m ? '🔇' : '🔊';
      b.setAttribute('aria-pressed', m ? 'true' : 'false');
      b.classList.toggle('btn-active', m);
      const lbl = en
        ? (m ? 'Muted (Click to unmute)' : 'Audio On (Click to mute)')
        : (m ? '已静音（点击恢复声音）' : '声音开启中（点击一键静音）');
      b.dataset.otipD = lbl;
      b.removeAttribute('title');
      b.setAttribute('aria-label', lbl);
    }
    if (sm) {
      sm.textContent = m ? (en ? 'Muted' : '已静音') : (en ? 'Audio On' : '开启中');
      sm.classList.toggle('q-on', !m);
      sm.setAttribute('aria-pressed', m ? 'true' : 'false');
    }
  }
  /** Wave 33 + Wave 6: 脏指纹同步战场切换按钮实时 aria-pressed 无障碍状态（AI 回合/自动战斗零冗余 DOM 变更） */
  syncBattleToggleAria({ log, camPreset, threat, auto, speed } = {}) {
    const applyToggle = (memoKey, el, on, extraFn) => {
      if (!el) return;
      const sig = String(on);
      if (this._hudMemo[memoKey] === sig) {
        this._domPerfStats.hudSkips++;
        return;
      }
      this._hudMemo[memoKey] = sig;
      const active = !!on;
      el.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (el.classList.contains('btn-active') !== active) el.classList.toggle('btn-active', active);
      extraFn?.(el);
      this._domPerfStats.hudWrites++;
    };
    if (typeof log === 'boolean') applyToggle('batAriaLog', $('btn-log-toggle'), log);
    if (typeof camPreset === 'number') {
      const b = $('btn-cam-preset');
      if (b) {
        const sig = String(camPreset);
        if (this._hudMemo.batAriaCam === sig) {
          this._domPerfStats.hudSkips++;
        } else {
          this._hudMemo.batAriaCam = sig;
          const on = camPreset > 0;
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
          if (b.classList.contains('btn-active') !== on) b.classList.toggle('btn-active', on);
          b.dataset.camPreset = sig;
          this._domPerfStats.hudWrites++;
        }
      }
    }
    if (typeof threat === 'boolean') applyToggle('batAriaThreat', $('btn-threat-all'), threat);
    if (typeof auto === 'boolean') applyToggle('batAriaAuto', this.els.btnAuto, auto);
    if (typeof speed === 'number') applyToggle('batAriaSpeed', this.els.btnSpeed, speed > 1);
  }
  updateBattleTools(rawTools = {}) {
    const prev = this._lastBattleTools || {};
    const liveAuto = this.h.getBattleAutoState?.() || null;
    const autoBattle = rawTools.autoBattle !== undefined ? !!rawTools.autoBattle : !!prev.autoBattle;
    const takeoverPending = rawTools.takeoverPending !== undefined ? !!rawTools.takeoverPending : !!liveAuto?.takeoverPending;
    const effAuto = autoBattle && !takeoverPending;
    const speedMult = rawTools.speedMult !== undefined ? rawTools.speedMult : (prev.speedMult || 1);
    const warMachines = rawTools.warMachines !== undefined ? rawTools.warMachines : prev.warMachines;
    const terrainTag = rawTools.terrainTag !== undefined ? rawTools.terrainTag : prev.terrainTag;
    const activeSets = rawTools.activeSets !== undefined ? rawTools.activeSets : prev.activeSets;
    const canSwapFormation = rawTools.canSwapFormation !== undefined
      ? (!!rawTools.canSwapFormation && !autoBattle && !takeoverPending)
      : (!!prev.canSwapFormation && !autoBattle && !takeoverPending);
    const formName = rawTools.formName !== undefined ? rawTools.formName : prev.formName;
    const catapultModeLabel = rawTools.catapultModeLabel !== undefined ? rawTools.catapultModeLabel : prev.catapultModeLabel;
    const enemyHero = rawTools.enemyHero !== undefined ? rawTools.enemyHero : prev.enemyHero;
    this._lastBattleTools = {
      autoBattle, speedMult, warMachines, terrainTag, activeSets,
      canSwapFormation, formName, catapultModeLabel, enemyHero,
    };
    const btLang = getLang();
    if (this.els.btnAuto) {
      const autoKey = `${btLang}|${takeoverPending ? 'p' : (effAuto ? '1' : '0')}`;
      if (this._hudMemo.btAuto !== autoKey) {
        this._hudMemo.btAuto = autoKey;
        this.els.btnAuto.disabled = takeoverPending;
        this.els.btnAuto.classList.toggle('btn-active', effAuto || takeoverPending);
        this.els.btnAuto.setAttribute('aria-pressed', (effAuto || takeoverPending) ? 'true' : 'false');
        if (takeoverPending) {
          this.els.btnAuto.textContent = i18nT('bat.autoPending', '接管中…');
        } else {
          this.els.btnAuto.innerHTML = formatHotkeyLabelHtml(
            effAuto ? i18nT('bat.autoStop', '停止自动 (A)') : i18nT('bat.auto', '自动 (A)')
          );
        }
        this._domPerfStats.hudWrites++;
      } else {
        this._domPerfStats.hudSkips++;
      }
    }
    if (this.els.btnSpeed) {
      const sp = speedMult || 1;
      const spdKey = String(sp);
      if (this._hudMemo.btSpeed !== spdKey) {
        this._hudMemo.btSpeed = spdKey;
        this.els.btnSpeed.innerHTML = formatHotkeyLabelHtml(`${sp}x (F)`);
        this.els.btnSpeed.setAttribute('aria-pressed', sp > 1 ? 'true' : 'false');
        this.els.btnSpeed.classList.toggle('btn-active', sp > 1);
        this._domPerfStats.hudWrites++;
      } else {
        this._domPerfStats.hudSkips++;
      }
    }
    this._lastCatapultModeLabel = catapultModeLabel;
    if (this.els.warMachinesBar) {
      const en = getLang() === 'en';
      const wm = warMachines || {};
      const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const list = [];
      if (canSwapFormation) {
        const fShort = en
          ? formationName(formName, 'Balanced')
          : (formName || '均衡阵型').replace(/阵型?$/, '');
        const tacLbl = `${i18nT('bat.tactics', '战前布阵 / 点友军换位')} · ${fShort}`;
        const tacTitle = i18nT('bat.tacticsTitle', '首回合行动前：点击一键切换阵型（均衡/铁壁护弓/先锋突击），或直接左键点击我方部队自由换位 / 调至前两列');
        const formHead = en ? `🛡 Opening Formation · ${fShort}` : `🛡 战前临阵变阵 · ${fShort}`;
        list.push(`<button id="btn-battle-form" class="wm-badge wm-tactics-btn" type="button" data-wm-tip="formation" data-tip-t="${escAttr(formHead)}" data-tip-d="${escAttr(tacTitle)}" aria-label="${escAttr(tacTitle)}">🛡 ${tacLbl}</button>`);
      }
      if (catapultModeLabel) {
        const catDisp = catapultModeEn(catapultModeLabel);
        const stNow = this.h.getSiegeStatus?.();
        const modeTag = (stNow?.manualRow !== undefined && stNow?.manualRow !== null) ? 'manual' : (stNow?.mode || 'auto');
        const catAria = en ? `Siege Catapult Targeting: ${catDisp}` : `攻城投石车指令：${catapultModeLabel}`;
        list.push(`<button id="btn-catapult-aim" class="wm-badge" type="button" data-catapult-mode="${modeTag}" data-role="btn-catapult-mode" aria-label="${escAttr(catAria)}" style="cursor:pointer;border-color:#fb923c;color:#fed7aa;background:rgba(82,36,12,.85)">🎯 ${en ? `Catapult: ${catDisp}` : `投石：${catapultModeLabel}`}</button>`);
      }
      if (enemyHero && enemyHero.name) {
        const ehDisp = enemyNameLabel(enemyHero.name, 'Shadow Lord');
        const ehShort = en ? ehDisp.slice(0, 16) : enemyHero.name.split(' · ')[0].slice(0, 6);
        const ehHead = en ? `☠ Enemy Commander: ${ehDisp}` : `☠ 敌方主帅：${enemyHero.name}`;
        const ehDesc = en
          ? `ATK ${enemyHero.atk} / DEF ${enemyHero.def}${enemyHero.canCast ? ` · ${enemyHero.mp} MP (casts dark spells each round)` : ''}`
          : `攻击 ${enemyHero.atk} / 防御 ${enemyHero.def}${enemyHero.canCast ? ` · 剩余魔力 ${enemyHero.mp} MP（每回合可施放暗影法术）` : ''}`;
        list.push(`<span class="wm-badge wm-enemy-badge" tabindex="0" data-wm-tip="enemy_hero" data-tip-t="${escAttr(ehHead)}" data-tip-d="${escAttr(ehDesc)}" aria-label="${escAttr(`${ehHead} — ${ehDesc}`)}" style="border-color:rgba(248,113,113,.65);color:#fecaca;background:rgba(127,29,29,.42)">☠ ${ehShort}${enemyHero.canCast ? (en ? ` MP ${enemyHero.mp}` : ` 魔${enemyHero.mp}`) : ` ${enemyHero.atk}/${enemyHero.def}`}</span>`);
      }
      if (terrainTag) {
        const terDisp = battleTerrainLabel(terrainTag);
        const terDesc = en
          ? 'Native biome advantage granting extra morale and combat bonuses.'
          : '当前战场地形为我军故土优势地形，触发额外士气与攻防加成。';
        list.push(`<span class="wm-badge wm-terrain-badge" tabindex="0" data-wm-tip="terrain" data-tip-t="${escAttr(terDisp)}" data-tip-d="${escAttr(terDesc)}" aria-label="${escAttr(`${terDisp} — ${terDesc}`)}" style="border-color:#4ade80;color:#86efac">${terDisp}</span>`);
      }
      for (const sName of (activeSets || [])) {
        const setDisp = battleSetTagLabel(sName);
        const setDesc = en
          ? `Active Legendary Set / Battle Resonance: ${setDisp}`
          : `英雄已激活传奇宝物套装羁绊：${sName}`;
        list.push(`<span class="wm-badge" tabindex="0" data-wm-tip="set" data-tip-t="${escAttr(`★ ${setDisp}`)}" data-tip-d="${escAttr(setDesc)}" aria-label="${escAttr(setDesc)}" style="border-color:#c084fc;color:#e9d5ff">★ ${setDisp}</span>`);
      }
      if (wm.ballista) {
        const bNm = warMachineName('ballista', '重型弩车');
        const bDesc = warMachineDesc('ballista', '重型弩车：每回合自动齐射敌方高威胁部队，造成穿甲箭矢伤害');
        list.push(`<span class="wm-badge" tabindex="0" data-wm-tip="ballista" data-tip-t="${escAttr(`🏹 ${bNm}`)}" data-tip-d="${escAttr(bDesc)}" aria-label="${escAttr(bNm)}">🏹 ${bNm}</span>`);
      }
      if (wm.tent) {
        const tNm = warMachineName('tent', '急救帐篷');
        const tDesc = warMachineDesc('tent', '急救帐篷：每回合自动治疗我方最危急的受伤部队');
        list.push(`<span class="wm-badge" tabindex="0" data-wm-tip="tent" data-tip-t="${escAttr(`✚ ${tNm}`)}" data-tip-d="${escAttr(tDesc)}" aria-label="${escAttr(tNm)}">✚ ${tNm}</span>`);
      }
      if (wm.ammo_cart) {
        const aNm = warMachineName('ammo_cart', '弹药车');
        const aDesc = warMachineDesc('ammo_cart', '军需弹药车：我方所有远程射手本战享受无限弹药补给');
        list.push(`<span class="wm-badge" tabindex="0" data-wm-tip="ammo_cart" data-tip-t="${escAttr(`📦 ${aNm}`)}" data-tip-d="${escAttr(aDesc)}" aria-label="${escAttr(aNm)}">📦 ${aNm}</span>`);
      }
      if (wm.home_fortress) {
        const hNm = en ? 'Home Citadel' : '主城守御';
        const hDesc = en
          ? 'Fortress ramparts grant +2 DEF to all allied stacks & royal watchtower volley support.'
          : '依托己方坚固城防，全体友军额外获得 +2 防御，并享王国守城箭塔齐射支援。';
        list.push(`<span class="wm-badge" tabindex="0" data-wm-tip="home_fortress" data-tip-t="${escAttr(`🏰 ${en ? 'Home Citadel Defense' : '主城防卫战加成'}`)}" data-tip-d="${escAttr(hDesc)}" style="border-color:#60a5fa;color:#93c5fd" aria-label="${escAttr(hNm)}">🏰 ${hNm}</span>`);
      }
      const wmHtml = list.join('');
      if (this._setHtmlIfChanged('warMachinesBar', this.els.warMachinesBar, wmHtml)) {
        const fBtn = $('btn-battle-form');
        if (fBtn) fBtn.onclick = () => { this.hideTooltip(); this.h.onSwapBattleFormation?.(); };
        const anchorBarTipY = (btnRect) => {
          const barRect = $('battlebar')?.getBoundingClientRect();
          return barRect && barRect.top > 0 ? Math.min(btnRect.top - 10, barRect.top - 10) : (btnRect.top - 12);
        };
        this.els.warMachinesBar.querySelectorAll('[data-wm-tip]').forEach(el => {
          const k = el.dataset.wmTip;
          const showWmTip = (ev) => {
            if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
            if (ev?.type === 'focus' && (performance.now() < (this._suppressFocusTipUntil || 0) || (el.matches && !el.matches(':focus-visible')))) return;
            const rect = el.getBoundingClientRect();
            if (!rect || rect.width <= 0) return;
            const titleTxt = el.dataset.tipT || el.textContent?.trim() || k;
            const descTxt = el.dataset.tipD || '';
            const html = `<div class="tt-bat-act" data-btip="wm-${k}">` +
              `<div class="tt-bat-act-head"><span class="tt-bat-act-title">${titleTxt}</span></div>` +
              `<div class="tt-bat-act-desc">${descTxt}</div>` +
            `</div>`;
            this.showTooltip(rect.left + rect.width / 2 - 120, anchorBarTipY(rect), html, { allowTouch: true });
          };
          el.onmouseenter = showWmTip;
          el.onfocus = showWmTip;
          el.onmouseleave = () => this.hideTooltip();
          el.onblur = () => this.hideTooltip();
        });
        const cBtn = $('btn-catapult-aim');
        if (cBtn) {
          const anchorCatTipY = anchorBarTipY;
          const showCatTip = (ev) => {
            if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
            if (ev?.type === 'focus' && (performance.now() < (this._suppressFocusTipUntil || 0) || (cBtn.matches && !cBtn.matches(':focus-visible')))) return;
            const rect = cBtn.getBoundingClientRect();
            if (!rect || rect.width <= 0) return;
            this.showTooltip(rect.left + rect.width / 2 - 140, anchorCatTipY(rect), this._buildCatapultTooltipHtml(this._lastCatapultModeLabel), { allowTouch: true });
          };
          const hideCatTip = () => this.hideTooltip();
          cBtn.onmouseenter = showCatTip;
          cBtn.onfocus = showCatTip;
          cBtn.onmouseleave = hideCatTip;
          cBtn.onblur = hideCatTip;
          cBtn.onclick = () => {
            this.h.onCycleCatapultAim?.();
            const refreshed = $('btn-catapult-aim');
            if (refreshed && refreshed.matches(':hover')) {
              const rect = refreshed.getBoundingClientRect();
              const liveLabel = refreshed.textContent?.replace(/^🎯\s*(?:Catapult:\s*|投石[：:])/, '').trim() || this._lastCatapultModeLabel;
              if (rect && rect.width > 0) this.showTooltip(rect.left + rect.width / 2 - 140, anchorCatTipY(rect), this._buildCatapultTooltipHtml(liveLabel), { allowTouch: true });
            }
          };
        }
      }
    }
    this._syncBattlebarClearance();
    this.setTacticsRibbonVisible(!!canSwapFormation);
    this.setAutoBattleIndicator(takeoverPending ? 'pending' : (effAuto ? 'auto' : 'off'), { speedMult });
  }

  /** Wave 21: 构建攻城投石车双语战术悬停卡（含当前轰击模式详解与城墙/城门实时完整度刻度） */
  _buildCatapultTooltipHtml(modeLabel = '') {
    const en = getLang() === 'en';
    const st = this.h.getSiegeStatus?.() || { mode: 'auto', manualRow: null, walls: [] };
    const modeDisp = catapultModeEn(modeLabel || (st.mode === 'north' ? '北段城墙' : st.mode === 'south' ? '南段城墙' : '智能寻隙'));
    const hasManual = st.manualRow !== undefined && st.manualRow !== null;
    const modeDesc = hasManual
      ? i18nT('siege.cat.manual', '精准锁定：持续轰击指定第 {row} 段城墙，直至彻底坍塌。').replace('{row}', String(st.manualRow + 1))
      : st.mode === 'north'
        ? i18nT('siege.cat.north', '北段城墙：集中火力轰击北翼 1–3 排城墙，掩护北路突进。')
        : st.mode === 'south'
          ? i18nT('siege.cat.south', '南段城墙：集中火力轰击南翼 5–7 排城墙，打开南路奇袭通道。')
          : i18nT('siege.cat.auto', '智能寻隙：自动优先轰击最薄弱城墙段，迅速撕开突击缺口。');

    const walls = Array.isArray(st.walls) && st.walls.length
      ? st.walls
      : [1, 2, 3, 5, 6, 7].map(row => ({ row, hp: 2, breached: false }));
    const north = walls.filter(w => w.row < 4);
    const south = walls.filter(w => w.row > 4);
    const renderPips = (arr) => {
      const intactN = arr.filter(w => !w.breached && w.hp > 0).length;
      const blocks = arr.map(w => {
        if (w.breached || w.hp <= 0) return `<span class="tt-pip is-breached" data-wall-state="breached">░</span>`;
        if (w.hp === 1) return `<span class="tt-pip is-cracked" data-wall-state="cracked">▓</span>`;
        return `<span class="tt-pip is-intact" data-wall-state="intact">█</span>`;
      }).join('');
      return `<span class="tt-siege-pips">${blocks}<span class="tt-pip-cnt">${intactN}/${arr.length}</span></span>`;
    };
    const breachedTot = walls.filter(w => w.breached || w.hp <= 0).length;
    const intactTot = walls.length - breachedTot;
    const sumTxt = i18nT('siege.wall.summary', '已破 {b}/{tot} 段 · 完好 {i} 段')
      .replace('{b}', String(breachedTot))
      .replace('{tot}', String(walls.length))
      .replace('{i}', String(intactTot));

    return `<div class="tt-siege-card" data-siege-tip="${hasManual ? 'manual' : st.mode}">` +
      `<div class="tt-siege-head">` +
        `<span class="tt-siege-title">🎯 ${i18nT('siege.cat.title', '攻城投石车指令')}</span>` +
        `<span class="tt-siege-mode">${modeDisp}</span>` +
      `</div>` +
      `<div class="tt-siege-desc">${modeDesc}</div>` +
      `<div class="tt-siege-grid">` +
        `<div class="tt-siege-row ${st.mode === 'north' && !hasManual ? 'is-focus' : ''}">` +
          `<span class="tt-siege-lbl">${i18nT('siege.wall.north', '北段城墙')}</span>${renderPips(north)}` +
        `</div>` +
        `<div class="tt-siege-row">` +
          `<span class="tt-siege-lbl">${i18nT('siege.wall.gate', '城门拱道')}</span>` +
          `<span class="tt-siege-gate">${i18nT('siege.gate.open', '吊桥通路')}</span>` +
        `</div>` +
        `<div class="tt-siege-row ${st.mode === 'south' && !hasManual ? 'is-focus' : ''}">` +
          `<span class="tt-siege-lbl">${i18nT('siege.wall.south', '南段城墙')}</span>${renderPips(south)}` +
        `</div>` +
      `</div>` +
      `<div class="tt-siege-foot">` +
        `<span class="tt-siege-sum">${sumTxt}</span>` +
        `<span>${i18nT('siege.cat.hint', '点击按钮循环切换模式 · 点击战场完好城墙可精准锁定')}</span>` +
      `</div>` +
    `</div>`;
  }

  /** 自动战斗实时状态脉冲胶囊（按 A 或点击在当前行动后接管，摄影模式自动隐藏，零每帧 DOM 抖动） */
  setAutoBattleIndicator(modeOrBool, opts = {}) {
    if (typeof document === 'undefined') return;
    const mode = modeOrBool === 'pending'
      ? 'pending'
      : (modeOrBool === 'auto' || modeOrBool === true ? 'auto' : 'off');
    const rawSp = Number(opts?.speedMult);
    const fallbackSp = Number(this.h.getBattleAutoState?.()?.speedMult || this._lastBattleTools?.speedMult || 1);
    const speedMult = [1, 2, 3].includes(rawSp) ? rawSp : ([1, 2, 3].includes(fallbackSp) ? fallbackSp : 1);
    const bb = this.els.battlebar || $('battlebar');
    if (bb) {
      const prevAuto = bb.classList.contains('is-auto-active');
      const prevPend = bb.classList.contains('is-takeover-pending');
      bb.classList.toggle('is-auto-active', mode === 'auto');
      bb.classList.toggle('is-takeover-pending', mode === 'pending');
      if (prevAuto !== (mode === 'auto') || prevPend !== (mode === 'pending')) {
        this._syncBattlebarClearance?.();
      }
    }
    const auxBtn = $('btn-battle-aux-toggle');
    if (auxBtn) {
      const auxTxt = mode === 'pending'
        ? i18nT('bat.auxPending', '接管中')
        : (mode === 'auto' ? i18nT('bat.auxAuto', '自动接管中') : i18nT('bat.aux', '辅助'));
      if (auxBtn.textContent !== auxTxt) auxBtn.textContent = auxTxt;
    }
    const isPhoto = !!document.body?.classList.contains('photo-mode');
    const show = (mode === 'auto' || mode === 'pending') && !isPhoto;
    const key = `${show ? mode : 'off'}:${speedMult}:${getLang()}`;
    let el = $('auto-battle-pill');
    const needsClear = !show && el && !el.classList.contains('auto-pill-out');
    if (!needsClear && this._autoPillKey === key && (show ? !!el : true)) return;
    this._autoPillKey = key;
    if (show) {
      const isPending = mode === 'pending';
      const text = isPending
        ? i18nT('bat.autoTakeoverPending', '当前行动后接管')
        : i18nT('bat.autoBanner', '自动 {sp}× · A 接管').replace('{sp}', String(speedMult));
      const tipDesc = isPending
        ? i18nT('bat.autoTakeoverPendingTip', '正在等待当前行动结束，随后自动恢复手动指挥。')
        : i18nT('bat.autoBannerTip', '点击或按 A 在当前行动后接管手动指挥。');
      if (!el) {
        el = document.createElement('button');
        el.id = 'auto-battle-pill';
        el.type = 'button';
        el.className = 'auto-pill-out';
        el.dataset.pillMode = mode;
        el.dataset.speed = String(speedMult);
        el.setAttribute('aria-live', 'polite');
        el.setAttribute('aria-label', tipDesc);
        el.removeAttribute('title');
        el.classList.toggle('is-takeover-pending', isPending);
        el.disabled = isPending;
        if (isPending) el.setAttribute('aria-disabled', 'true');
        else el.removeAttribute('aria-disabled');
        el.textContent = text;
        el.onclick = () => {
          if (el.dataset.pillMode === 'pending' || el.disabled) return;
          this.hideTooltip();
          this.h.onAutoBattle?.();
        };
        const showAutoTip = () => {
          if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
          const r = el.getBoundingClientRect();
          if (!r || r.width <= 0) return;
          const pillPending = el.dataset.pillMode === 'pending';
          const desc = pillPending
            ? i18nT('bat.autoTakeoverPendingTip', '正在等待当前行动结束，随后自动恢复手动指挥。')
            : i18nT('bat.autoBannerTip', '点击或按 A 在当前行动后接管手动指挥。');
          const html = `<div class="tt-bat-act" data-btip="auto-battle-pill">` +
            `<div class="tt-bat-act-head"><span class="tt-bat-act-title">${i18nT('btip.auto.t', 'AI 自动指挥')}</span><kbd class="tt-bat-act-key">A</kbd></div>` +
            `<div class="tt-bat-act-desc">${desc}</div>` +
          `</div>`;
          this.showTooltip(r.left + r.width / 2 - 120, r.bottom + 96, html, { allowTouch: true });
        };
        el.onmouseenter = showAutoTip;
        el.onfocus = showAutoTip;
        el.onmouseleave = () => this.hideTooltip();
        el.onblur = () => this.hideTooltip();
        document.body.appendChild(el);
        requestAnimationFrame(() => {
          if (this._autoPillKey?.startsWith('auto:') || this._autoPillKey?.startsWith('pending:')) {
            el.classList.remove('auto-pill-out');
          }
        });
      } else {
        delete el.dataset.i18n;
        el.dataset.pillMode = mode;
        el.dataset.speed = String(speedMult);
        el.classList.toggle('is-takeover-pending', isPending);
        el.disabled = isPending;
        if (isPending) el.setAttribute('aria-disabled', 'true');
        else el.removeAttribute('aria-disabled');
        if (el.textContent !== text) el.textContent = text;
        el.setAttribute('aria-label', tipDesc);
        el.removeAttribute('title');
        el.classList.remove('auto-pill-out');
      }
    } else if (el) {
      el.classList.add('auto-pill-out');
      el.classList.remove('is-takeover-pending');
      el.dataset.pillMode = 'off';
      el.disabled = false;
      el.removeAttribute('aria-disabled');
    }
  }

  /** 战场单一强视觉强调互斥控制器（none | ult | target | auto） */
  setBattleEmphasis(mode = 'none') {
    if (typeof document === 'undefined') return;
    const m = (mode === 'ult' || mode === 'target' || mode === 'auto') ? mode : 'none';
    if (this._battleEmphasisMode === m) return;
    this._battleEmphasisMode = m;
    const bb = this.els.battlebar || $('battlebar');
    if (bb) bb.dataset.battleEmphasis = m;
    if (this.els.btnUlt) this.els.btnUlt.classList.toggle('is-battle-emphasis', m === 'ult');
  }

  /** 新周星象宣谕仪式感横幅（经典 H3 星象播报 + 元素天象纹章与色彩主题，非阻塞，3.8s 优雅淡出） */
  showWeekBanner(weekEvent, day = 8) {
    if (!weekEvent || typeof document === 'undefined') return null;
    if (document.body?.classList.contains('photo-mode')) return null;
    if (this.isModalOpen()) return null;
    this.hideRegionDiscovery();
    $('week-banner')?.remove();
    clearTimeout(this._weekBannerFadeTimer);
    clearTimeout(this._weekBannerRmTimer);
    const month = Math.floor((Math.max(1, day) - 1) / 28) + 1;
    const week = Math.floor(((Math.max(1, day) - 1) % 28) / 7) + 1;
    const themeMap = {
      harvest:   { glyph: '🌾', ico: 'gold',   theme: 'wb-theme-gold' },
      griffin:   { glyph: '🦅', ico: 'air',    theme: 'wb-theme-sky' },
      arcane:    { glyph: '🔮', ico: 'magic',  theme: 'wb-theme-arcane' },
      valor:     { glyph: '⚔',  ico: 'sword',  theme: 'wb-theme-crimson' },
      fortune:   { glyph: '🍀', ico: 'star',   theme: 'wb-theme-emerald' },
      march:     { glyph: '🐎', ico: 'move',   theme: 'wb-theme-sky' },
      conscript: { glyph: '🛡', ico: 'shield', theme: 'wb-theme-crimson' },
      archangel: { glyph: '☀',  ico: 'crown',  theme: 'wb-theme-gold' },
      alchemy:   { glyph: '⚗',  ico: 'water',  theme: 'wb-theme-arcane' },
    };
    const meta = themeMap[weekEvent.id] || { glyph: '✦', ico: 'star', theme: 'wb-theme-gold' };
    const kicker = i18nT('week.kicker', '星象宣谕 · 第 {m} 月 第 {w} 周')
      .replace('{m}', String(month)).replace('{w}', String(week));
    const d = document.createElement('div');
    d.id = 'week-banner';
    d.className = meta.theme;
    d.dataset.weekTheme = meta.theme;
    d.setAttribute('role', 'status');
    d.setAttribute('aria-live', 'polite');
    d.innerHTML = `
      <div class="wb-crest-orb">${icon(meta.ico, 20)}</div>
      <div class="wb-kicker">✦ ${kicker} ✦</div>
      <div class="wb-title"><span>${meta.glyph}</span><span>${weekEventName(weekEvent)}</span><span>${meta.glyph}</span></div>
      <div class="wb-orn"></div>
      <div class="wb-desc">${weekEventDesc(weekEvent)}</div>`;
    document.body.appendChild(d);
    this._weekBannerFadeTimer = setTimeout(() => d.classList.add('wb-out'), 3300);
    this._weekBannerRmTimer = setTimeout(() => { d.remove(); this._weekBannerFadeTimer = null; this._weekBannerRmTimer = null; }, 3900);
    return d;
  }
  hideWeekBanner() {
    clearTimeout(this._weekBannerFadeTimer);
    clearTimeout(this._weekBannerRmTimer);
    this._weekBannerFadeTimer = null;
    this._weekBannerRmTimer = null;
    $('week-banner')?.remove();
  }

  /** 军团合并去重并按阵型与战力一键整编（委托 planSmartArmyOrder） */
  _consolidateAndSortArmy(army, hero = null) {
    if (!Array.isArray(army) || !army.length) return [];
    const res = planSmartArmyOrder(army, hero, { keepFormation: !hero });
    return res.army.length ? res.army : army;
  }

  /** 动态同步底栏高度至 CSS 变量 --battlebar-h，确保桌面 #tactics-ribbon 与 #battle-quote 永不与队列/状态胶囊重叠 */
  _syncBattlebarClearance() {
    if (typeof document === 'undefined') return;
    const bar = $('battlebar');
    if (!bar || bar.classList.contains('hidden')) return;
    const h = Math.round(bar.getBoundingClientRect().height || 0);
    if (h >= 48 && this._lastBattlebarH !== h) {
      this._lastBattlebarH = h;
      document.documentElement?.style?.setProperty?.('--battlebar-h', `${h}px`);
    }
  }
  /** 动态同步主城底栏高度至 CSS 变量 --town-dock-h，确保横屏/移动抽屉底部与底栏留出安全间距 */
  _syncTownDrawerClearance() {
    if (typeof document === 'undefined') return;
    const dock = $('town-dock');
    if (!dock || !this.isTownOpen?.()) return;
    const h = Math.round(dock.getBoundingClientRect?.()?.height || 0);
    if (h >= 40 && this._lastTownDockH !== h) {
      this._lastTownDockH = h;
      document.documentElement?.style?.setProperty?.('--town-dock-h', `${h}px`);
    }
  }
  _isMobileViewport() {
    return Boolean(typeof window !== 'undefined' && (
      window.matchMedia?.('(max-width: 820px)')?.matches
      || window.matchMedia?.('(max-height: 460px) and (orientation: landscape)')?.matches
    ));
  }

  /** 首回合战前布阵悬浮金带（含一键智能布阵与开战按钮，行动后或摄影模式自动优雅淡出） */
  setTacticsRibbonVisible(visible, selecting = false) {
    if (typeof document === 'undefined') return;
    this._syncBattlebarClearance();
    const isPhoto = !!document.body?.classList.contains('photo-mode');
    const show = !!visible && !isPhoto;
    const key = `${show ? 1 : 0}:${selecting ? 1 : 0}:${getLang()}`;
    let el = $('tactics-ribbon');
    if (this._tacticsRibbonKey === key && (show ? !!el : true)) return;
    this._tacticsRibbonKey = key;
    if (show) {
      const en = getLang() === 'en';
      const badgeTxt = i18nT('tac.badge', '⚔ 战前布阵');
      const hintTxt = i18nT('tac.hint', '点击友军互换或点前两列调位');
      const smartTxt = i18nT('tac.smart', '✦ 智能布阵');
      const startTxt = i18nT('tac.start', '⚔ 开战');
      const badgeTip = i18nT('tac.badgeTip', '首回合未行动前可免费调整己方站位，侧翼近战可触发 +12% 夹击加成');
      const hintTip = i18nT('tac.hintTip', '点击友军选中，再点前两列空六角格或另一友军互换站位');
      const smartTip = i18nT('tac.smartTip', '智能布阵：自动将远程置于安全后排、重装步兵镇守中路、飞兵与骑兵部署两翼');
      const startTip = i18nT('tac.startTip', '锁定当前阵型并立即开启战斗交锋');
      const ribbonAria = i18nT('tac.ribbonAria', '首回合战前布阵栏');
      const escAttr = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const html = `<span class="tac-badge" tabindex="0" data-tac-tip-t="${escAttr(badgeTxt)}" data-tac-tip-d="${escAttr(badgeTip)}" aria-label="${escAttr(badgeTip)}">${badgeTxt}</span>` +
        `<span class="tac-hint">${hintTxt}</span>` +
        `<span class="tac-actions">` +
          `<button id="btn-smart-formation" class="tac-smart-btn" type="button" data-tac-tip-t="${escAttr(smartTxt)}" data-tac-tip-d="${escAttr(smartTip)}" aria-label="${escAttr(smartTip)}">${smartTxt}</button>` +
          `<button id="btn-tactics-start" class="tac-start-btn" type="button" data-tac-tip-t="${escAttr(startTxt)}" data-tac-tip-d="${escAttr(startTip)}" aria-label="${escAttr(startTip)}">${startTxt}</button>` +
        `</span>`;
      if (!el) {
        el = document.createElement('div');
        el.id = 'tactics-ribbon';
        el.className = 'tactics-out';
        el.setAttribute('aria-live', 'polite');
        el.setAttribute('aria-label', ribbonAria);
        el.innerHTML = html;
        document.body.appendChild(el);
        requestAnimationFrame(() => {
          if (this._tacticsRibbonKey?.startsWith('1:')) el.classList.remove('tactics-out');
        });
      } else {
        el.setAttribute('aria-label', ribbonAria);
        el.innerHTML = html;
        el.classList.remove('tactics-out');
      }
      el.querySelectorAll('[data-tac-tip-t]').forEach(node => {
        const showTacTip = (ev) => {
          if (document.body?.classList.contains('photo-mode') || this.isModalOpen()) return;
          if (ev?.type === 'focus' && (performance.now() < (this._suppressFocusTipUntil || 0) || (node.matches && !node.matches(':focus-visible')))) return;
          const r = node.getBoundingClientRect();
          if (!r || r.width <= 0) return;
          const htmlTip = `<div class="tt-bat-act" data-btip="${node.id || 'tac-badge'}">` +
            `<div class="tt-bat-act-head"><span class="tt-bat-act-title">${node.dataset.tacTipT}</span></div>` +
            `<div class="tt-bat-act-desc">${node.dataset.tacTipD}</div>` +
          `</div>`;
          this.showTooltip(r.left + r.width / 2 - 120, r.top - 10, htmlTip, { allowTouch: true });
        };
        node.onmouseenter = showTacTip;
        node.onfocus = showTacTip;
        node.onmouseleave = () => this.hideTooltip();
        node.onblur = () => this.hideTooltip();
      });
      const smBtn = el.querySelector('#btn-smart-formation');
      if (smBtn) smBtn.onclick = (e) => { e.stopPropagation(); this.hideTooltip(); this.h.onSmartFormation?.(); };
      const stBtn = el.querySelector('#btn-tactics-start');
      if (stBtn) stBtn.onclick = (e) => { e.stopPropagation(); this.hideTooltip(); this.h.onFinishTactics?.(); };
      el.classList.toggle('is-selecting', !!selecting);
    } else if (el) {
      el.classList.remove('is-selecting');
      el.classList.add('tactics-out');
    }
  }

  /** 将 battle.getSpellPreview(key).exact 适配中/英双语精算威力展示 */
  _formatSpellPotency(spellKey, exactStr = '') {
    const en = getLang() === 'en';
    const raw = String(exactStr || '').trim();
    if (!en) {
      if (raw) return raw;
      const fallback = i18nT('scb.pot.' + spellKey, '');
      return fallback !== ('scb.pot.' + spellKey) ? fallback : (SPELLS[spellKey]?.desc || '');
    }
    if (raw) {
      const nums = raw.match(/\+?\d+/g) || [];
      if (spellKey === 'arrow' && nums[0]) return `Est. DMG: ${nums[0]} Lightning`;
      if (spellKey === 'heal' && nums[0]) return `Est. Heal: ${nums[0].startsWith('+') ? nums[0] : '+' + nums[0]} HP`;
      if (spellKey === 'fireball' && nums[0]) return `Est. AoE: ${nums[0]} Fire DMG`;
      if (spellKey === 'frost' && nums[0]) return `Est. Ring: ${nums[0]} Frost + Slow`;
      if (spellKey === 'meteor' && nums[0]) return `Est. Blast: ${nums[0]} AoE DMG`;
      if (spellKey === 'resurrect' && nums[0]) return `Est. Revive: ${nums[0].startsWith('+') ? nums[0] : '+' + nums[0]} HP`;
      if (spellKey === 'prayer') return 'All Allies: +2 SPD/ATK/DEF + Bless';
      if (spellKey === 'inferno' && nums[0]) return `Est. Inferno: ${nums[0]} Fire (2-Hex)`;
      if (spellKey === 'chain' && nums.length) return `Est. Chain: ${nums.slice(0, 3).join(' / ')} DMG`;
      return raw;
    }
    const enPot = i18nT('scb.pot.' + spellKey, '');
    return enPot !== ('scb.pot.' + spellKey) ? enPot : '';
  }

  /** 隐藏战场施法瞄准浮条（施法完成 / 取消 / 战终 / 摄影模式自动退场） */
  hideSpellCastBar() {
    if (typeof document === 'undefined') return;
    this._spellBarKey = 'hidden';
    const el = $('spell-cast-bar');
    if (el) {
      el.classList.add('scb-out');
      el.removeAttribute('data-spell');
    }
  }

  /** 战场激活法术时的元素主题浮动瞄准条（含实时威力精算、AoE 命中/友军误伤预警与一键取消） */
  setSpellCastBar(info) {
    if (typeof document === 'undefined') return null;
    const isPhoto = !!document.body?.classList.contains('photo-mode');
    if (!info || !info.key || isPhoto) {
      this.hideSpellCastBar();
      return null;
    }
    const spKey = info.key;
    const sp = SPELLS[spKey];
    if (!sp) {
      this.hideSpellCastBar();
      return null;
    }
    const lang = getLang();
    const en = lang === 'en';
    const school = SPELL_META[spKey]?.school || 'air';
    const isHolySpell = ['heal', 'bless', 'prayer', 'resurrect'].includes(spKey);
    const crestKey = isHolySpell ? 'holy' : school;
    const schoolCrestLbl = i18nT('scb.school.' + crestKey, schoolLabel(school, school));
    const pv = info.preview || { cost: sp.cost, exact: '' };
    const cost = pv.cost ?? sp.cost;
    const potency = this._formatSpellPotency(spKey, pv.exact);
    const hv = info.hover || null;
    const allyTotal = Math.max(0, Number(info.allyCount ?? 0));

    let primaryTxt = '';
    let primaryTone = 'hint';
    let warnTxt = '';
    let safeTxt = '';

    if (hv && hv.kind === 'aoe') {
      const foeN = Math.max(0, Number(hv.hitEnemies || 0));
      const allyN = Math.max(0, Number(hv.hitAllies || 0));
      const immN = Math.max(0, Number(hv.immuneCount || 0));
      if (foeN > 0) {
        primaryTxt = i18nT('scb.aoeHitFoe', '🔥 将命中 {n} 支敌军').replace('{n}', String(foeN));
        if (immN > 0) primaryTxt += en ? ` (${immN} Immune)` : `（含${immN}魔免）`;
        primaryTone = 'hit';
      } else {
        primaryTxt = i18nT('scb.aoeZeroFoe', '🎯 当前范围未覆盖敌军');
        primaryTone = 'muted';
      }
      if (allyN > 0) {
        warnTxt = i18nT('scb.aoeWarnAlly', '⚠ 注意：波及 {n} 支友军!').replace('{n}', String(allyN));
      } else if (foeN > 0) {
        safeTxt = i18nT('scb.aoeSafe', '✓ 无友军误伤');
      }
    } else if (hv && hv.kind === 'chain') {
      if (hv.immuneDragon) {
        warnTxt = i18nT('scb.immuneDragon', '🛡 黑龙魔法免疫！');
        primaryTxt = i18nT('scb.targetOne', '🎯 目标：{name}').replace('{name}', hv.targetName || '');
        primaryTone = 'muted';
      } else {
        const cnt = Math.max(1, Number(hv.chainCount || 1));
        primaryTxt = i18nT('scb.chainHit', '⚡ 连锁命中 {n} 支敌军').replace('{n}', String(cnt));
        primaryTone = 'hit';
      }
    } else if (hv && hv.kind === 'single') {
      primaryTxt = i18nT('scb.targetOne', '🎯 目标：{name}').replace('{name}', hv.targetName || '');
      primaryTone = 'hit';
      if (hv.immuneDragon) warnTxt = i18nT('scb.immuneDragon', '🛡 黑龙魔法免疫！');
      else if (hv.immuneUndead) warnTxt = i18nT('scb.immuneUndead', '💀 亡灵免疫失明！');
    } else if (hv && hv.kind === 'all_allies') {
      const cnt = Math.max(1, Number(hv.allyCount || allyTotal || 1));
      primaryTxt = i18nT('scb.aimAllAllies', '☀ 点击任意友军施放全军祈祷 ({n} 支友军)').replace('{n}', String(cnt));
      primaryTone = 'hit';
    } else if (['fireball', 'meteor', 'frost', 'inferno'].includes(spKey)) {
      primaryTxt = i18nT('scb.aimAoe', '🎯 悬停战场预览法术范围，点击施放');
    } else if (spKey === 'prayer') {
      primaryTxt = i18nT('scb.aimAllAllies', '☀ 点击任意友军施放全军祈祷 ({n} 支友军)').replace('{n}', String(Math.max(1, allyTotal)));
    } else {
      primaryTxt = sp.target === 'ally'
        ? i18nT('scb.aimAlly', '✦ 点击友军目标施放')
        : i18nT('scb.aimEnemy', '🎯 点击敌方目标施放');
    }

    const sig = [spKey, crestKey, cost, potency, primaryTone, primaryTxt, warnTxt, safeTxt, lang].join('|');
    let el = $('spell-cast-bar');
    if (this._spellBarKey === sig && el && !el.classList.contains('scb-out')) {
      return el;
    }
    this._spellBarKey = sig;

    if (!el) {
      el = document.createElement('div');
      el.id = 'spell-cast-bar';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.className = `scb-bar scb-${crestKey}`;
    el.dataset.spell = spKey;
    el.dataset.school = crestKey;

    const dispName = spellName(spKey, sp.name);
    const cancelLbl = i18nT('scb.cancel', '取消 (ESC / 右键)');
    const crestIcon = isHolySpell ? 'star' : school;
    el.innerHTML =
      `<div class="scb-main">` +
        `<span class="scb-school-crest is-${crestKey}" data-scb-crest="${crestKey}">${icon(crestIcon, 13)} ${schoolCrestLbl}</span>` +
        `<span class="scb-name">${dispName}</span>` +
        `<span class="scb-cost">◆ ${cost} MP</span>` +
        (potency ? `<span class="scb-potency">${potency}</span>` : '') +
      `</div>` +
      `<span class="scb-sep" aria-hidden="true"></span>` +
      `<div class="scb-target-row">` +
        `<span class="scb-target scb-tone-${primaryTone}">${primaryTxt}</span>` +
        (warnTxt ? `<span class="scb-warn">${warnTxt}</span>` : '') +
        (!warnTxt && safeTxt ? `<span class="scb-safe">${safeTxt}</span>` : '') +
      `</div>` +
      `<button type="button" id="btn-spell-cast-cancel" class="scb-cancel" aria-label="${cancelLbl}">${cancelLbl}</button>`;
    const cBtn = el.querySelector('#btn-spell-cast-cancel');
    if (cBtn) cBtn.onclick = () => this.h.onCancelSpell?.();
    return el;
  }

  /** 隐藏大地图【次元之门】空间跃迁瞄准横幅 */
  hideDimensionDoorBar() {
    if (typeof document === 'undefined') return;
    this._dimDoorBarKey = 'hidden';
    const el = $('dim-door-bar');
    if (el) el.classList.add('ddb-out');
    this.els.toasts?.querySelectorAll('.toast.guide').forEach(t => {
      if ((t.dataset.rawGuide || '').includes('次元之门')) t.remove();
    });
  }

  /** 大地图激活【次元之门】瞄准时的悬浮状态横幅（支持移动端/键鼠一键取消，自动避开摄影模式与弹窗） */
  setDimensionDoorBar(active, cost = 6) {
    if (typeof document === 'undefined') return null;
    const isPhoto = !!document.body?.classList.contains('photo-mode');
    if (!active || isPhoto || this.isModalOpen()) {
      this.hideDimensionDoorBar();
      return null;
    }
    const lang = getLang();
    const sig = `${lang}|${cost}`;
    let el = $('dim-door-bar');
    if (this._dimDoorBarKey === sig && el && !el.classList.contains('ddb-out')) {
      return el;
    }
    this._dimDoorBarKey = sig;
    if (!el) {
      el = document.createElement('div');
      el.id = 'dim-door-bar';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    el.className = 'ddb-bar';
    const title = i18nT('dim.barTitle', '次元之门');
    const hint = i18nT('dim.barHint', '点击紫环内 6 格可通行陆地穿障瞬移');
    const cancelLbl = i18nT('dim.barCancel', '取消 (ESC)');
    el.innerHTML =
      `<div class="ddb-main">` +
        `<span class="ddb-crest">${icon('air', 13)} ${title}</span>` +
        `<span class="ddb-cost">◆ ${cost} MP</span>` +
      `</div>` +
      `<span class="ddb-sep" aria-hidden="true"></span>` +
      `<span class="ddb-hint">${hint}</span>` +
      `<button type="button" id="btn-dim-door-cancel" class="ddb-cancel" aria-label="${cancelLbl}">${cancelLbl}</button>`;
    const cBtn = el.querySelector('#btn-dim-door-cancel');
    if (cBtn) cBtn.onclick = () => this.h.onCancelDimensionDoor?.();
    return el;
  }
  setBattleButtons({ wait, defend, spell, spellText, ult, ultText, ultTitle }) {
    const lang = getLang();
    const btnSig = `${lang}|${wait ? 1 : 0}|${defend ? 1 : 0}|${spell ? 1 : 0}|${spellText || ''}|${ult ? 1 : 0}|${ultText || ''}|${ultTitle || ''}`;
    if (this._hudMemo.battleButtons === btnSig) {
      this._domPerfStats.hudSkips++;
      return;
    }
    this._hudMemo.battleButtons = btnSig;
    this._domPerfStats.hudWrites++;
    const en = lang === 'en';
    this.els.btnWait.disabled = !wait;
    this.els.btnDefend.disabled = !defend;
    this.els.btnSpell.disabled = !spell;
    this.els.btnSpell.textContent = spellText || i18nT('spell.title', '魔法书');
    this.els.btnSpell.classList.toggle('btn-spell-ready', !!spell);
    const defPct = Math.round(((DIFF?.defendBonus || 1.30) - 1) * 100);
    const setBtnTip = (el, txt) => {
      if (!el) return;
      el.setAttribute('aria-label', txt);
      if (el.dataset.btipBound === '1') el.removeAttribute('title');
      else el.title = txt;
    };
    setBtnTip(this.els.btnWait, i18nT('bat.tip.wait', '等待 (W)：暂缓行动至本回合后段，按速度逆序后手反制'));
    setBtnTip(this.els.btnDefend, en
      ? `Defend (D): End turn early and gain +${defPct}% DEF until next action`
      : `防御 (D)：结束本回合行动，防御力 +${defPct}% 直至下次行动`);
    setBtnTip(this.els.btnSpell, i18nT('bat.tip.spell', '魔法书 (S)：展开四系元素法术书（1–6 键快速施放）'));
    setBtnTip(this.els.btnAuto, i18nT('bat.tip.auto', '自动战斗 (A)：切换 AI 自动战斗，按 A 在当前行动后接管'));
    setBtnTip(this.els.btnQuick, i18nT('bat.tip.quick', '快速演算 (Q)：简化模拟，战损可能不同'));
    setBtnTip(this.els.btnSpeed, i18nT('bat.tip.speed', '战斗倍速 (F)：在 1x / 2x / 3x 动画速度间循环切换'));
    setBtnTip($('btn-retreat'), i18nT('bat.tip.retreat', '战术撤退 (R)：损失 25% 兵力撤回城堡（保留英雄与宝物）'));
    setBtnTip($('btn-log-toggle'), i18nT('bat.tip.log', '战斗日志 (L)：展开或收起分类战术交锋记录'));
    setBtnTip($('btn-cam-preset'), i18nT('bat.tip.cam', '战场视角 (V)：循环切换标准 / 低空电影 / 高空全局视角'));
    setBtnTip($('btn-threat-all'), i18nT('bat.tip.threat', '敌军威胁 (T)：高亮全部敌军移动与攻击覆盖格'));
    if (this.els.btnUlt) {
      this.els.btnUlt.disabled = !ult;
      if (ultText) this.els.btnUlt.textContent = ultText;
      const isUsed = !ult && /(?:已用|Used)\)$/i.test(ultText || '');
      this.els.btnUlt.dataset.ultUsed = isUsed ? '1' : '0';
      let uTip;
      if (en) {
        const clsMatch = Object.values(HERO_CLASSES).find(hc => hc.ultimate?.desc && hc.ultimate.desc === ultTitle);
        const enDesc = clsMatch ? heroClassCodexInfo(clsMatch).ultDesc : '';
        const base = enDesc ? `Hero Ultimate (E): ${enDesc}` : i18nT('bat.tip.ult', 'Hero Ultimate (E): Unleash class signature trump card (1/battle)');
        uTip = isUsed ? `${base} [Already used this battle]` : base;
      } else {
        const base = ultTitle || i18nT('bat.tip.ult', '英雄绝技 (E)：释放当前职业专属战场王牌（每战一次）');
        uTip = isUsed ? `${base}（本场战斗已施放）` : base;
      }
      setBtnTip(this.els.btnUlt, uTip);
    }
  }

  // ---------- 魔法书菜单（4 学派页签 + 魔法塔解锁阶位 + 实时伤害/魔耗精算） ----------
  isSpellMenuOpen() { return !!$('spell-menu'); }
  refreshSpellMenuI18n() {
    if (this.isSpellMenuOpen() && typeof this._spellMenuRender === 'function') {
      this._spellMenuRender();
      return true;
    }
    return false;
  }
  closeSpellMenu({ restoreFocus = true } = {}) {
    if (this._preserveSpellMenuDuringLangSync) return false;
    const m = $('spell-menu');
    this._spellMenuRender = null;
    this.hideTooltip();
    if (!m) return false;
    m.remove();
    if (restoreFocus) {
      const retEl = this._spellReturnFocusEl || $('btn-spell');
      this._spellReturnFocusEl = null;
      if (retEl && retEl.isConnected && !retEl.disabled && !retEl.closest?.('.hidden')) {
        this._suppressFocusTipUntil = performance.now() + 250;
        try { retEl.focus({ preventScroll: true }); } catch (e) {}
        this.hideTooltip();
      }
    } else {
      this._spellReturnFocusEl = null;
    }
    return true;
  }
  toggleSpellMenu(heroMp, maxTier = 1, unlockedSpells = null, previewFn = null, meta = null) {
    const act = document.activeElement;
    if (!this.isSpellMenuOpen() && act && act !== document.body && act !== document.documentElement) {
      this._spellReturnFocusEl = act;
    }
    this.closeSpellMenu({ restoreFocus: false });
    this.hideTooltip();
    playUiSfx('scroll_open');
    let curSchool = 'all';
    const m = document.createElement('div');
    m.id = 'spell-menu';
    m.className = 'ornate grimoire-panel';
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-label', i18nT('spell.title', '魔法书'));
    const overcharged = !!(meta?.mpMax && heroMp > meta.mpMax);
    const SPELL_SCOPE = {
      fireball: { key: 'sp.scope.blast7', fb: '7格爆炸', cls: 'aoe' },
      meteor:   { key: 'sp.scope.blast7', fb: '7格爆炸', cls: 'aoe' },
      frost:    { key: 'sp.scope.ring6', fb: '6格冰环', cls: 'aoe' },
      inferno:  { key: 'sp.scope.inferno2', fb: '2格火海', cls: 'aoe' },
      chain:    { key: 'sp.scope.chain3', fb: '3目标连锁', cls: 'aoe' },
      prayer:   { key: 'sp.scope.all', fb: '全军', cls: 'all' },
    };
    const allSpells = Object.entries(SPELLS);
    const schoolCounts = { all: allSpells.length, fire: 0, water: 0, air: 0, earth: 0 };
    for (const [k] of allSpells) {
      const sc = SPELL_META[k]?.school || 'air';
      if (sc in schoolCounts) schoolCounts[sc]++;
    }
    const render = () => {
      const en = getLang() === 'en';
      m.setAttribute('aria-label', i18nT('spell.title', '魔法书'));
      const bonusChips = [
        (meta?.spellPct > 0) && `<span class="gr-bonus-chip is-pow">${en ? `Power +${meta.spellPct}%` : `法威 +${meta.spellPct}%`}</span>`,
        (meta?.healPct > 0) && `<span class="gr-bonus-chip is-heal">${en ? `Heal +${meta.healPct}%` : `治疗 +${meta.healPct}%`}</span>`,
        (meta?.mpDiscount > 0) && `<span class="gr-bonus-chip is-mp">${en ? `Cost -${meta.mpDiscount} MP` : `耗魔 -${meta.mpDiscount}`}</span>`,
      ].filter(Boolean);
      const bonusHtml = bonusChips.length
        ? `<span class="gr-bonus-strip">${bonusChips.join('')}</span>`
        : '';
      const entries = allSpells.filter(([k]) => {
        if (curSchool === 'all') return true;
        return (SPELL_META[k]?.school || 'air') === curSchool;
      });
      const kbdTip = i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签');
      const pills = [
        ['all', i18nT('school.all', '全部')],
        ['fire', i18nT('school.fire', '火系')],
        ['water', i18nT('school.water', '水系')],
        ['air', i18nT('school.air', '气系')],
        ['earth', i18nT('school.earth', '土系')],
      ].map(([sk, lb]) => {
        const cnt = schoolCounts[sk] || 0;
        return `<button type="button" role="tab" aria-selected="${curSchool === sk ? 'true' : 'false'}" class="wm-pill gr-school-pill ${sk !== 'all' ? `sp-school-${sk}` : ''} ${curSchool === sk ? 'active' : ''}" data-school="${sk}" data-count="${cnt}" aria-label="${lb} (${cnt})" title="${kbdTip}">${sk === 'all' ? '✦ ' : icon(sk, 11) + ' '}${lb}<small class="gr-pill-cnt"> (${cnt})</small></button>`;
      }).join('');

      let castSlot = 0;
      m.innerHTML = `<div class="spell-head-row gr-head-row">
          <div class="spell-title" style="display:flex;align-items:center;flex-wrap:wrap;gap:5px"><span class="gr-tome-crest">${icon('book', 16)}</span> ${i18nT('spell.title', '魔法书')} <span class="gr-mp-badge ${overcharged ? 'is-over' : ''}" title="${overcharged ? (en ? 'Astral Mana Overcharged' : '星界魔力超载中') : ''}">◆ MP <b>${overcharged ? '⚡' : ''}${heroMp}${meta?.mpMax ? `/${meta.mpMax}` : ''}</b></span> <small class="gr-tier-badge">Lv.${maxTier}</small>${bonusHtml}</div>
          <div style="display:inline-flex;align-items:center;gap:6px">
            <span class="gr-hk-hint">${i18nT('gr.hkHint', '⌨ 1–6 快施 · ESC 取消')}</span>
            <button type="button" class="spell-close" id="btn-spell-close" title="${en ? 'Close (ESC)' : '关闭 (ESC)'}" aria-label="${en ? 'Close Spellbook (ESC)' : '关闭魔法书 (ESC)'}">✕</button>
          </div>
        </div>
        <div class="wm-filters gr-filters" role="tablist" aria-label="${i18nT('tab.spellSchoolAria', '战斗魔法学派筛选')}" style="margin-bottom:8px">${pills}</div>
        <div class="spell-grid">` +
        entries.map(([k, sp]) => {
          const spMeta = SPELL_META[k] || { tier: 1, school: 'air' };
          const unlocked = spMeta.tier <= maxTier || (unlockedSpells && unlockedSpells.includes(k));
          const pv = previewFn ? previewFn(k) : { cost: sp.cost, exact: '', discounted: false };
          const cost = pv.cost ?? sp.cost;
          const noMp = heroMp < cost;
          const deficit = Math.max(0, cost - heroMp);
          const dis = !unlocked || noMp;
          const spNum = (!dis && castSlot < 6) ? ++castSlot : 0;
          const hk = spNum ? `<kbd class="sp-key sp-key-live" title="${en ? `Press ${spNum} to quick-cast` : `按 ${spNum} 键快速施放`}">${spNum}</kbd>` : '';
          const sc = SPELL_SCOPE[k] || { key: 'sp.scope.single', fb: '单体', cls: 'single' };
          const scopeLabel = i18nT(sc.key, sc.fb);
          const deficitTxt = i18nT('sp.shortfall', '还差 {n} 魔力').replace('{n}', String(deficit));
          const shortfallHtml = (unlocked && noMp)
            ? `<span class="sp-shortfall" data-mp-deficit="${deficit}">${deficitTxt}</span>`
            : '';
          const costPillCls = !unlocked ? 'is-locked' : (noMp ? 'sp-cost-short' : (pv.discounted ? 'is-disc' : ''));
          const exactDisp = pv.exact ? (en ? this._formatSpellPotency(k, pv.exact) : pv.exact) : '';
          const spDisp = spellName(k, sp.name);
          const spAria = !unlocked
            ? `${spDisp} (${en ? `Requires Mage Guild Lv.${spMeta.tier}` : `需 ${spMeta.tier} 阶魔法塔`})`
            : (noMp ? `${spDisp} (${cost} MP, ${deficitTxt})` : `${spDisp} (${cost} MP)`);
          return `<div class="spell-item sp-school-${spMeta.school} ${dis ? 'disabled' : ''} ${!unlocked ? 'locked' : ''}" role="button" tabindex="${dis ? '-1' : '0'}" aria-disabled="${dis ? 'true' : 'false'}" aria-label="${spAria}" data-spell="${k}" data-school-card="${spMeta.school}"${spNum ? ` data-sp-num="${spNum}"` : ''}>
             <div class="sp-head">
               <b class="sp-name-wrap">${hk}<span class="sp-school-orb sp-orb-${spMeta.school}">${icon(spMeta.school, 13)}</span> ${spDisp}</b>
               <span class="sp-cost sp-cost-pill ${costPillCls}">${unlocked ? `◆ ${cost} MP${pv.discounted ? ' ↓' : ''}` : (en ? `Guild Lv.${spMeta.tier}` : `需${spMeta.tier}阶塔`)}</span>
             </div>
             <div class="sp-meta-row">
               <span class="sp-scope sp-scope-${sc.cls}">${scopeLabel}</span>
               <span class="sp-tier-chip">T${spMeta.tier}</span>
               ${shortfallHtml}
             </div>
             <div class="sp-desc">${spellDesc(k, sp.desc)}</div>
             ${exactDisp ? `<div class="sp-exact">✦ ${exactDisp}</div>` : ''}
           </div>`;
        }).join('') + `</div>`;
      m.querySelector('#btn-spell-close').onclick = () => this.closeSpellMenu();
      m.querySelectorAll('[data-school]').forEach(btn => {
        btn.onclick = () => { playRichSfx('parchment'); curSchool = btn.dataset.school; render(); };
      });
      m.querySelectorAll('.spell-item').forEach(el => {
        el.onclick = () => { if (!el.classList.contains('disabled')) this.h.onSelectSpell(el.dataset.spell); };
      });
    };
    this._spellMenuRender = render;
    render();
    document.body.appendChild(m);
  }

  // ---------- 战斗日志（含 全部/交锋/法术 实时计数筛选胶囊 + ←/→ 键盘导航 + 回合分隔条 + 3px 语义色轨） ----------
  _scrollBattleLogToBottom(log, smooth = true) {
    if (!log || log.classList.contains('hidden')) return;
    const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const useSmooth = !!(smooth && !reduced && log.scrollTop > 0);
    if (!useSmooth) {
      log.scrollTop = log.scrollHeight;
    }
    if (this._blScrollRaf) cancelAnimationFrame(this._blScrollRaf);
    this._blScrollRaf = requestAnimationFrame(() => {
      this._blScrollRaf = 0;
      if (!log || log.classList.contains('hidden')) return;
      const target = log.scrollHeight;
      if (useSmooth && typeof log.scrollTo === 'function') {
        try { log.scrollTo({ top: target, behavior: 'smooth' }); return; } catch (e) {}
      }
      log.scrollTop = target;
    });
  }
  _updateBattleLogCounts(log = $('battle-log')) {
    if (!log) return;
    const head = log.querySelector('.bl-head');
    if (!head) return;
    const allCnt = log.querySelectorAll('.log-line:not(.cat-round)').length;
    const combatCnt = log.querySelectorAll('.log-line.cat-combat, .log-line.cat-siege').length;
    const spellCnt = log.querySelectorAll('.log-line.cat-magic, .log-line.cat-heal').length;
    const map = {
      all: { cnt: allCnt, lbl: i18nT('bl.all', '全部'), showParen: false },
      combat: { cnt: combatCnt, lbl: i18nT('bl.combat', '交锋'), showParen: true },
      spell: { cnt: spellCnt, lbl: i18nT('bl.spell', '法术'), showParen: true },
    };
    head.querySelectorAll('.bl-tab').forEach(btn => {
      const key = btn.dataset.blf || 'all';
      const meta = map[key];
      if (!meta) return;
      btn.dataset.count = String(meta.cnt);
      const lblEl = btn.querySelector('.bl-tab-lbl');
      const cntEl = btn.querySelector('.bl-tab-cnt');
      if (lblEl) lblEl.textContent = meta.lbl;
      if (cntEl) cntEl.textContent = meta.showParen ? ` (${meta.cnt})` : '';
      btn.setAttribute('aria-label', `${meta.lbl} (${meta.cnt})`);
    });
  }
  syncBattleLogI18n() {
    const log = $('battle-log');
    if (!log) return;
    const head = log.querySelector('.bl-head');
    if (!head) return;
    head.setAttribute('aria-label', i18nT('bl.filterAria', '战斗日志分类筛选'));
    const tabTip = i18nT('bl.tabTip', '点击或用 ← / → 切换日志分类');
    head.querySelectorAll('.bl-tab').forEach(btn => { btn.title = tabTip; });
    const clsBtn = head.querySelector('.bl-close');
    if (clsBtn) {
      const closeTip = i18nT('bl.closeTip', '收起战斗日志 (L)');
      clsBtn.title = closeTip;
      clsBtn.setAttribute('aria-label', closeTip);
    }
    const en = getLang() === 'en';
    log.querySelectorAll('.bl-round-divider').forEach(div => {
      const rn = div.dataset.round;
      const lblEl = div.querySelector('.bl-rd-lbl');
      if (rn && lblEl) {
        lblEl.textContent = i18nT('bl.roundDivider', '— 第 {n} 回合 —').replace('{n}', rn);
      }
    });
    log.querySelectorAll('.log-line[data-raw-msg]').forEach(line => {
      const raw = line.dataset.rawMsg;
      if (raw) line.textContent = en ? localizeBattleLogText(raw) : raw;
    });
    this._updateBattleLogCounts(log);
  }
  _resetBattleLog(log) {
    if (!log) return;
    log.dataset.filter = 'all';
    delete log.dataset.lastRound;
    const tabTip = i18nT('bl.tabTip', '点击或用 ← / → 切换日志分类');
    const closeTip = i18nT('bl.closeTip', '收起战斗日志 (L)');
    log.innerHTML = `
      <div class="bl-head" role="tablist" aria-label="${i18nT('bl.filterAria', '战斗日志分类筛选')}">
        <button class="bl-tab active" role="tab" aria-selected="true" data-blf="all" data-count="0" type="button" title="${tabTip}"><span class="bl-tab-lbl">${i18nT('bl.all', '全部')}</span><span class="bl-tab-cnt" data-bl-cnt="all"></span></button>
        <button class="bl-tab" role="tab" aria-selected="false" data-blf="combat" data-count="0" type="button" title="${tabTip}"><span class="bl-tab-lbl">${i18nT('bl.combat', '交锋')}</span><span class="bl-tab-cnt" data-bl-cnt="combat"> (0)</span></button>
        <button class="bl-tab" role="tab" aria-selected="false" data-blf="spell" data-count="0" type="button" title="${tabTip}"><span class="bl-tab-lbl">${i18nT('bl.spell', '法术')}</span><span class="bl-tab-cnt" data-bl-cnt="spell"> (0)</span></button>
        <button class="bl-close" type="button" title="${closeTip}" aria-label="${closeTip}">✕</button>
      </div>`;
    const head = log.querySelector('.bl-head');
    const tabs = [...log.querySelectorAll('.bl-tab')];
    const activateTab = (btn, shouldFocus = false) => {
      playRichSfx('ui_tab');
      log.dataset.filter = btn.dataset.blf || 'all';
      tabs.forEach(b => {
        const isSel = b === btn;
        b.classList.toggle('active', isSel);
        b.setAttribute('aria-selected', isSel ? 'true' : 'false');
      });
      if (shouldFocus) btn.focus({ preventScroll: true });
      this._scrollBattleLogToBottom(log, true);
    };
    tabs.forEach(btn => {
      btn.onclick = () => activateTab(btn, false);
    });
    if (head) {
      head.addEventListener('keydown', e => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.code)) return;
        const curIdx = Math.max(0, tabs.findIndex(b => b === document.activeElement || b.classList.contains('active')));
        let nextIdx = curIdx;
        if (e.code === 'ArrowRight') nextIdx = (curIdx + 1) % tabs.length;
        else if (e.code === 'ArrowLeft') nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
        else if (e.code === 'Home') nextIdx = 0;
        else if (e.code === 'End') nextIdx = tabs.length - 1;
        e.preventDefault();
        e.stopPropagation();
        activateTab(tabs[nextIdx], true);
      });
    }
    const clsBtn = log.querySelector('.bl-close');
    if (clsBtn) clsBtn.onclick = () => this.toggleBattleLog({ restoreFocus: true });
    this._updateBattleLogCounts(log);
  }
  isBattleLogOpen() {
    const log = $('battle-log');
    if (!log || log.classList.contains('hidden')) return false;
    return getComputedStyle(log).display !== 'none';
  }
  toggleBattleLog({ restoreFocus = false } = {}) {
    const log = $('battle-log');
    if (!log) return;
    this.hideTooltip();
    const isMob = this._isMobileViewport();
    let vis;
    if (isMob && !log.classList.contains('hidden') && !log.classList.contains('mobile-show')) {
      log.classList.remove('hidden');
      log.classList.add('mobile-show');
      vis = true;
    } else {
      log.classList.toggle('hidden');
      vis = !log.classList.contains('hidden');
      if (vis && isMob) {
        log.classList.add('mobile-show');
      } else {
        log.classList.remove('mobile-show');
      }
    }
    this._battleLogUserOpened = vis;
    this._battleLogUserClosed = !vis;
    if (vis) {
      this._syncBattlebarClearance();
      this._scrollBattleLogToBottom(log, false);
    }
    this.syncBattleToggleAria({ log: vis });
    if (!vis && restoreFocus) {
      const btn = $('btn-log-toggle');
      if (btn && btn.isConnected && !btn.disabled && !btn.closest?.('.hidden')) {
        this._suppressFocusTipUntil = performance.now() + 250;
        try { btn.focus({ preventScroll: true }); } catch (e) {}
        this.hideTooltip();
      }
    }
  }
  _classifyBattleLog(msg = '', cls = '') {
    const s = String(msg || '').trim();
    if (/^[-—\s]*(?:第\s*\d+\s*回合|Round\s*\d+)[-—\s]*$/i.test(s)) return 'cat-round';
    if (/恢复|治疗|复活|圣愈|祝福|祈祷|护盾|加速|圣光|复苏|防御|Heal|Revive|Bless|Prayer|Shield|Haste|Defend|Cure|Resurrect|Aegis/i.test(s)) return 'cat-heal';
    if (cls === 'spell' || /施放|魔法|火球|寒冰|闪电|陨石|火海|失明|减速|免疫|涌泉|涌流|Spell|Magic|Fireball|Frost|Lightning|Meteor|Inferno|Blind|Slow|Immune|Arcane|Dark\s/i.test(s)) return 'cat-magic';
    if (cls === 'round') return 'cat-system';
    if (cls === 'morale' || /投石车|城墙|缺口|攻城|士气|幸运|绝技|狂怒|护城河|Catapult|Wall|Breach|Morale|Luck|Ultimate|Siege|Fury/i.test(s)) return 'cat-siege';
    return 'cat-combat';
  }
  battleLog(msg, cls = '') {
    const log = $('battle-log');
    if (!log) return;
    if (!log.querySelector('.bl-head')) this._resetBattleLog(log);
    const isMob = this._isMobileViewport();
    const shouldShow = isMob
      ? (this._battleLogUserOpened && !log.classList.contains('hidden'))
      : !this._battleLogUserClosed;
    if (shouldShow) {
      log.classList.remove('hidden');
      if (isMob) log.classList.add('mobile-show');
      else log.classList.remove('mobile-show');
      this.syncBattleToggleAria({ log: true });
    } else if (isMob) {
      log.classList.remove('mobile-show');
    }
    const raw = String(msg || '').trim();
    const rdMatch = raw.match(/^[-—\s]*(?:第\s*(\d+)\s*回合|Round\s*(\d+))[-—\s]*$/i);
    const d = document.createElement('div');
    if (rdMatch) {
      const rn = rdMatch[1] || rdMatch[2];
      if (log.dataset.lastRound === rn) return;
      log.dataset.lastRound = rn;
      d.className = 'log-line bl-round-divider round cat-round';
      d.dataset.cat = 'cat-round';
      d.dataset.round = rn;
      const lbl = i18nT('bl.roundDivider', '— 第 {n} 回合 —').replace('{n}', rn);
      d.innerHTML = `<span class="bl-rd-rule"></span><span class="bl-rd-lbl">${lbl}</span><span class="bl-rd-rule"></span>`;
    } else {
      const cat = this._classifyBattleLog(raw, cls);
      d.className = `log-line ${cls} ${cat}`.trim();
      d.dataset.cat = cat;
      d.dataset.rawMsg = raw;
      d.textContent = getLang() === 'en' ? localizeBattleLogText(raw) : raw;
    }
    log.appendChild(d);
    while (log.children.length > 66) {
      const firstLine = log.querySelector('.log-line');
      if (firstLine) firstLine.remove();
      else break;
    }
    this._updateBattleLogCounts(log);
    if (shouldShow && !log.classList.contains('hidden')) {
      this._scrollBattleLogToBottom(log, true);
    }
  }

  // ---------- 回合横幅 ----------
  turnBanner(text, cls = '') {
    let b = $('turn-banner');
    if (!b) {
      b = document.createElement('div');
      b.id = 'turn-banner';
      document.body.appendChild(b);
    }
    b.textContent = localizeRuntimeText(text);
    b.className = 'tb-anim ' + cls;
    clearTimeout(this.bannerTimer);
    this.bannerTimer = setTimeout(() => b.classList.remove('tb-anim'), 1500);
  }

  /** 大地图敌方回合行军仪式感横幅 */
  setEnemyTurnBanner(visible, text = '⚔ 暗影领主正在调兵遣将…') {
    $('enemy-turn-banner')?.remove();
    if (!visible) return;
    const d = document.createElement('div');
    d.id = 'enemy-turn-banner';
    d.textContent = getLang() === 'en' ? '⚔ Enemy Lord is marching…' : text;
    document.body.appendChild(d);
  }

  /** 首领/攻城/敌方英雄开战史诗战吼浮条（非阻塞，首帧渲染完成后 6.2 秒优雅渐隐，防止慢速 GPU 首帧编译吞掉战吼） */
  showBattleQuote(speaker, quote, accent = '#ef4444') {
    $('battle-quote')?.remove();
    clearTimeout(this._quoteTimer);
    if (this._quoteRaf) { cancelAnimationFrame(this._quoteRaf); this._quoteRaf = 0; }
    this._syncBattlebarClearance();
    const { speaker: spkDisp, quote: qDisp } = battleQuoteLabel(speaker, quote);
    const d = document.createElement('div');
    d.id = 'battle-quote';
    d.style.borderColor = accent;
    d.innerHTML = `<span class="bq-spk" style="color:${accent}">⚔ ${spkDisp}</span><span class="bq-txt">${qDisp}</span>`;
    document.body.appendChild(d);
    const startDismiss = () => {
      this._quoteRaf = 0;
      if (d.isConnected) this._quoteTimer = setTimeout(() => d.remove(), 6200);
    };
    if (typeof requestAnimationFrame === 'function') {
      this._quoteRaf = requestAnimationFrame(() => {
        this._quoteRaf = requestAnimationFrame(startDismiss);
      });
    } else {
      this._quoteTimer = setTimeout(() => d.remove(), 6200);
    }
  }

  // ---------- 战术提示（GPU translate3d 零布局回流 + 内容尺寸缓存 + 4角 0px 视口防裁切） ----------
  showTooltip(x, y, html, opts = {}) {
    const t = $('tooltip');
    if (!t) return;
    if (typeof document !== 'undefined' && document.body?.classList.contains('photo-mode')) {
      this.hideTooltip();
      return;
    }
    if (!opts?.allowTouch && performance.now() - (this._lastTouchAt || 0) < 420) return;
    const vw = Math.max(1, window.innerWidth || document.documentElement?.clientWidth || 1280);
    const vh = Math.max(1, window.innerHeight || document.documentElement?.clientHeight || 720);
    const sx = Number.isFinite(Number(x)) ? Number(x) : Math.round(vw * 0.5);
    const sy = Number.isFinite(Number(y)) ? Number(y) : Math.round(vh * 0.5);
    const pad = 8;
    const tx = 16;
    const cache = this._tooltipCache || (this._tooltipCache = { html: '', w: 280, h: 96, vw: 0, vh: 0, fx: null, fy: null, visible: false });
    const htmlStr = String(html ?? '');
    const htmlFp = this._htmlFingerprint(htmlStr);
    const contentChanged = cache.html !== htmlFp || cache.vw !== vw || cache.vh !== vh;

    if (contentChanged) {
      cache.html = htmlFp;
      cache.vw = vw;
      cache.vh = vh;
      t.innerHTML = htmlStr;
      this._domPerfStats.tooltipHtmlWrites++;
      if (!cache.visible || t.classList.contains('hidden')) {
        t.classList.remove('hidden');
        cache.visible = true;
      }
      // 仅在内容或视口变更时量测一次渲染尺寸，后续 mousemove 零回流直接复用缓存尺寸
      const measured = t.getBoundingClientRect();
      cache.w = measured.width || t.offsetWidth || 280;
      cache.h = measured.height || t.offsetHeight || 96;
    } else {
      this._domPerfStats.tooltipHtmlSkips++;
      if (!cache.visible || t.classList.contains('hidden')) {
        t.classList.remove('hidden');
        cache.visible = true;
      }
    }

    const w = cache.w;
    const h = cache.h;
    let finalX = sx + tx;
    if (finalX + w > vw - pad) {
      finalX = sx - w - tx;
    }
    finalX = Math.round(Math.max(pad, Math.min(Math.max(pad, vw - w - pad), finalX)));
    let finalY = sy - h;
    if (finalY < pad) {
      finalY = sy + 16;
    }
    finalY = Math.round(Math.max(pad, Math.min(Math.max(pad, vh - h - pad), finalY)));

    if (!contentChanged && cache.fx === finalX && cache.fy === finalY) {
      this._domPerfStats.tooltipFullSkips++;
      return;
    }
    cache.fx = finalX;
    cache.fy = finalY;
    t.style.transform = `translate3d(${finalX}px, ${finalY}px, 0)`;
  }
  hideTooltip() {
    const t = $('tooltip');
    if (t && !t.classList.contains('hidden')) t.classList.add('hidden');
    if (this._tooltipCache) this._tooltipCache.visible = false;
  }

  /** 格式化战场攻击悬浮预览卡片（含斩杀徽章、反击安全/警示胶囊与双语战术修正芯片） */
  formatBattleAttackTooltip(attacker, target, p, { meleePick = null, breathTarget = null } = {}) {
    if (!target || !p) return '';
    const en = getLang() === 'en';
    const tgtName = unitName(target.type, target.t?.name || target.type);
    const actVerb = p.shoot ? i18nT('atk.shoot', '射击') : i18nT('atk.attack', '攻击');
    const certainLethal = p.killsMin >= target.count;
    const likelyLethal = !certainLethal && p.killsMax >= target.count;
    const lethalPill = certainLethal
      ? `<span class="tt-lethal-pill is-certain">${i18nT('atk.lethal', '✦ 一击全灭')}</span>`
      : (likelyLethal ? `<span class="tt-lethal-pill is-likely">${i18nT('atk.likelyLethal', '✦ 有望全歼')}</span>` : '');

    let retalRow = '';
    if (p.shoot) {
      retalRow = `<div class="tt-retal-row is-safe"><span class="tt-retal-badge is-safe">${i18nT('atk.noRetal', '✓ 无反击')}</span><span class="tt-retal-detail">${i18nT('atk.rangedVolley', '远程齐射')}</span></div>`;
    } else if (!p.willRetaliate) {
      const reason = certainLethal ? i18nT('atk.lethalWipe', '一击全灭')
        : (target.blindRounds > 0 ? i18nT('atk.blinded', '目标失明') : i18nT('atk.retalSpent', '本回合已反击'));
      retalRow = `<div class="tt-retal-row is-safe"><span class="tt-retal-badge is-safe">${i18nT('atk.noRetal', '✓ 无反击')}</span><span class="tt-retal-detail">${reason}</span></div>`;
    } else {
      const lossTxt = p.retalKillsMax > 0
        ? (en ? `(≤${p.retalKillsMax} loss)` : `（约折损 ≤${p.retalKillsMax} 名）`)
        : `(${i18nT('atk.retalNoLoss', '预计无阵亡')})`;
      retalRow = `<div class="tt-retal-row is-warn"><span class="tt-retal-badge is-warn">${i18nT('atk.retaliates', '⚔ 敌将反击')}</span><span class="tt-retal-detail"><b>${p.retalMin}~${p.retalMax}</b> ${lossTxt}</span></div>`;
    }

    const chips = [];
    for (const raw of (p.notes || [])) {
      const lbl = combatNoteLabel(raw);
      let cls = '';
      if (raw.includes('夹击包抄')) cls = 'is-flank';
      else if (raw.includes('骑枪冲锋')) cls = 'is-joust';
      else if (raw.includes('天界裁决') || raw.includes('天界祈祷')) cls = 'is-holy';
      else if (raw.includes('石肤') || raw.includes('重盾') || raw.includes('枪阵') || raw.includes('主城守御')) cls = 'is-shield';
      else if (raw.includes('连射') || raw.includes('连斩') || raw.includes('撕咬')) cls = 'is-strike';
      chips.push(`<span class="tt-mod-chip ${cls}">${lbl}</span>`);
    }
    if (!p.shoot && attacker?.t?.shots) {
      chips.push(`<span class="tt-mod-chip is-warn">${i18nT('atk.meleePenalty', '⚠ 近战衰减')}</span>`);
    }
    if (target.type === 'dragon') {
      chips.push(`<span class="tt-mod-chip is-magic">${i18nT('atk.magicImmune', '🛡 魔法免疫')}</span>`);
    }
    const chipsHtml = chips.length ? `<div class="tt-mod-chips">${chips.join('')}</div>` : '';

    let breathHtml = '';
    if (breathTarget) {
      const bName = unitName(breathTarget.type, breathTarget.t?.name || breathTarget.type);
      breathHtml = breathTarget.side === 1
        ? `<div class="tt-safe">${en ? `🔥 Dragon Breath cleaves enemy [${bName}] behind!` : `🔥 龙息穿透：额外灼伤背后敌军【${bName}】！`}</div>`
        : `<div class="tt-warn">${en ? `⚠ Dragon Breath hits allied [${bName}] behind!` : `⚠ 龙息误伤：将波及背后友军【${bName}】！`}</div>`;
    }
    const dirHtml = meleePick
      ? `<div class="tt-atk-foot">${en
          ? `⚔ ${meleePick.steps > 0 ? `March ${meleePick.steps} hex${meleePick.steps > 1 ? 'es' : ''}` : 'Adjacent melee'} (move cursor to pick angle)`
          : `⚔ 切入方向：${meleePick.steps > 0 ? `行军 ${meleePick.steps} 格切入` : '原地近战'}（移动鼠标可切换进攻方位）`}</div>`
      : '';

    return `<div class="tt-atk-head">
        <span class="tt-atk-title">${unitBadge(target.type, 18)}<span>${actVerb} ${tgtName}<small class="tt-atk-cnt"> ×${target.count}</small></span></span>
        ${lethalPill}
      </div>
      <div class="tt-atk-metrics">
        <div class="tt-atk-metric"><span>${i18nT('atk.estDmg', '预估伤害')}</span><b>${p.min} ~ ${p.max}</b></div>
        <div class="tt-atk-metric"><span>${i18nT('atk.estKills', '预计击杀')}</span><b class="${certainLethal ? 'is-lethal' : (likelyLethal ? 'is-likely' : '')}">${p.killsMin} ~ ${p.killsMax}</b></div>
      </div>
      ${retalRow}${chipsHtml}${breathHtml}${dirHtml}`;
  }

  /** 格式化行动队列 (#queue) 悬停微型双语战术档案卡 */
  formatQueueUnitTooltip(st, battle, reachCnt = 0) {
    if (!st || !battle) return '';
    const en = getLang() === 'en';
    const t = st.t;
    const uName = unitName(st.type, t.name);
    const effSpd = battle.effSpd(st);
    const spdCol = effSpd > t.spd ? '#4ade80' : (effSpd < t.spd ? '#7dd3fc' : 'var(--gold)');
    const hpPct = Math.max(2, Math.min(100, Math.round((st.topHP / Math.max(1, t.hp)) * 100)));
    const sideCls = st.side === 0 ? 'is-ally' : 'is-enemy';
    const sideLbl = st.side === 0 ? (en ? 'Ally' : '我方') : (en ? 'Enemy' : '敌方');

    const retalInf = st.retaliationsLeft > 50;
    const retalSpent = st.retaliated || st.retaliationsLeft <= 0;
    const retalRow = retalInf
      ? `<div class="tt-retal-row is-safe"><span class="tt-retal-badge is-safe">${i18nT('q.retalInf', '✓ 无限反击')}</span></div>`
      : retalSpent
        ? `<div class="tt-retal-row is-warn"><span class="tt-retal-badge is-warn">${i18nT('q.retalSpent', '✕ 本回合已消耗反击')}</span></div>`
        : `<div class="tt-retal-row is-safe"><span class="tt-retal-badge is-safe">${i18nT('q.retalReady', '✓ 可反击')}</span><span class="tt-retal-detail">(${st.retaliationsLeft})</span></div>`;

    const buffChips = [
      st.defending && { cls: 'is-shield', txt: en ? '🛡 Defend' : '🛡 防御' },
      st.blessRounds > 0 && { cls: 'is-holy', txt: `✦ ${en ? 'Bless' : '祝福'}(${st.blessRounds})` },
      st.prayerRounds > 0 && { cls: 'is-holy', txt: `☀ ${en ? 'Prayer' : '祈祷'}(${st.prayerRounds})` },
      st.shieldRounds > 0 && { cls: 'is-shield', txt: `🛡 ${en ? 'Shield' : '护盾'}(${st.shieldRounds})` },
      st.enraged && { cls: 'is-warn', txt: en ? '🔥 Enraged' : '🔥 狂怒' },
      st.bloodlustRounds > 0 && { cls: 'is-joust', txt: `🩸 ${en ? 'Fury' : '嗜血'}(${st.bloodlustRounds})` },
      (st.spdBonus || 0) > 0 && { cls: 'is-flank', txt: en ? '⚡ Haste' : '⚡ 加速' },
      st.slowRounds > 0 && { cls: 'is-magic', txt: `❄ ${en ? 'Slow' : '减速'}(${st.slowRounds})` },
      st.blindRounds > 0 && { cls: 'is-warn', txt: `👁 ${en ? 'Blind' : '失明'}(${st.blindRounds})` },
    ].filter(Boolean);
    const buffHtml = buffChips.length
      ? `<div class="tt-mod-chips">${buffChips.map(b => `<span class="tt-mod-chip ${b.cls}">${b.txt}</span>`).join('')}</div>`
      : '';

    const threatLine = st.side === 1
      ? (battle.canShoot(st)
        ? `<div class="tt-warn">${en ? '🏹 Ranged Fire: Full-arena threat' : '🏹 远程火力：全图射程威胁'}</div>`
        : `<div class="tt-warn">${en ? `⚔ Threat Zone: ${reachCnt} reachable hexes highlighted` : `⚔ 威胁范围：已于棋盘红格标出 ${reachCnt} 格可达域`}</div>`)
      : `<div class="tt-safe">${en ? '✦ Allied stack highlighted on battlefield' : '✦ 已于战场高亮标出友军位置'}</div>`;

    const tr = (UNIT_TRAITS[st.type] || []).map(x => traitName(x.id, x.name)).join(' · ');
    const traitLine = tr ? `<div class="tt-trait">✦ ${tr}</div>` : '';

    return `<div class="tt-q-head">
        <span class="tt-atk-title">${unitBadge(st.type, 18)}<span>${uName}<small class="tt-atk-cnt"> ×${st.count}</small></span></span>
        <span class="tt-q-side ${sideCls}">${sideLbl}</span>
      </div>
      <div class="tt-q-hp">
        <div class="tt-q-hp-row"><span>${en ? 'Top Unit HP' : '顶兵生命'}</span><b>${st.topHP} / ${t.hp}</b></div>
        <div class="tt-q-hp-track"><div class="tt-q-hp-fill ${sideCls}" style="width:${hpPct}%"></div></div>
      </div>
      <div class="tt-q-stats">
        <div class="tt-q-stat"><span>${en ? 'ATK' : '攻'}</span><b>${t.atk}</b></div>
        <div class="tt-q-stat"><span>${en ? 'DEF' : '防'}</span><b>${t.def}</b></div>
        <div class="tt-q-stat"><span>${en ? 'DMG' : '伤'}</span><b>${t.dmg[0]}-${t.dmg[1]}</b></div>
        <div class="tt-q-stat"><span>${en ? 'SPD' : '速'}</span><b style="color:${spdCol}">${effSpd}</b></div>
      </div>
      ${retalRow}${buffHtml}${threatLine}${traitLine}
      <div class="tt-q-foot">${i18nT('q.clickDossier', '点击查阅完整战术档案')}</div>`;
  }

  /** 格式化战场特殊地块（符文 / 护城河 / 攻城城墙）战术悬浮提示卡片 */
  formatHexFeatureTooltip(feat, { canStep = false } = {}) {
    if (!feat || !feat.title) return '';
    const tone = String(feat.tone || 'gold').toLowerCase();
    const cls = (tone === 'fire' || tone === 'power' || tone === 'warn' || tone === 'danger') ? 'tt-feat-fire'
      : (tone === 'water' || tone === 'ice' || tone === 'moat' || tone === 'sky') ? 'tt-feat-water'
      : (tone === 'mana' || tone === 'arcane' || tone === 'purple') ? 'tt-feat-mana'
      : (tone === 'heal' || tone === 'good' || tone === 'safe' || tone === 'emerald') ? 'tt-feat-heal'
      : 'tt-feat-wall';
    const descHtml = feat.desc ? `<div class="tt-feat-desc">${feat.desc}</div>` : '';
    const stepHtml = canStep ? `<div class="tt-safe">${i18nT('tt.hexStepClaim', '✔ 当前单位可直接进驻占领')}</div>` : '';
    return `<div class="tt-feat-head ${cls}">${feat.title}</div>${descHtml}${stepHtml}`;
  }

  // ---------- 战场单位标签（数量 + 顶层血条 + 状态徽章 + 头顶战术伤害预览） ----------
  _hoverPreviewStack = null;
  _hoverPreviewHtml = '';
  makeStackLabel(st) {
    const d = document.createElement('div');
    d.className = 'stk-label ' + (st.side === 0 ? 'ally' : 'enemy');
    this._renderStackLabelInner(d, st);
    this.els.labels.appendChild(d);
    return d;
  }
  _renderStackLabelInner(el, st) {
    const en = getLang() === 'en';
    const hpPct = Math.max(0, Math.min(100, Math.round((st.topHP / st.t.hp) * 100)));
    const flags = [];
    if (st.defending) flags.push(`<span class="sb-pill sb-gray">${en ? 'DEF' : '盾'}</span>`);
    if (st.blessRounds > 0) flags.push(`<span class="sb-pill sb-gold">${en ? `BLS${st.blessRounds}` : `祝${st.blessRounds}`}</span>`);
    if (st.prayerRounds > 0) flags.push(`<span class="sb-pill sb-sky">${en ? `PRY${st.prayerRounds}` : `祈${st.prayerRounds}`}</span>`);
    if (st.shieldRounds > 0) flags.push(`<span class="sb-pill sb-blue">${en ? `SHD${st.shieldRounds}` : `甲${st.shieldRounds}`}</span>`);
    if (st.enraged) flags.push(`<span class="sb-pill sb-red">${en ? '🔥RAG' : '🔥怒'}</span>`);
    if (st.bloodlustRounds > 0) flags.push(`<span class="sb-pill sb-red">${en ? `BLD${st.bloodlustRounds}` : `狂${st.bloodlustRounds}`}</span>`);
    if (st.spdBonus > 0) flags.push(`<span class="sb-pill sb-gold">${en ? 'SPD' : '速'}</span>`);
    if (st.slowRounds > 0) flags.push(`<span class="sb-pill sb-ice">${en ? `SLW${st.slowRounds}` : `缓${st.slowRounds}`}</span>`);
    if (st.blindRounds > 0) flags.push(`<span class="sb-pill sb-purp">${en ? `BLN${st.blindRounds}` : `盲${st.blindRounds}`}</span>`);
    const retalSpent = !!(st.alive && (st.retaliated || st.retaliationsLeft <= 0));
    st._lblRetalSpent = retalSpent;
    if (retalSpent) {
      flags.push(`<span class="sb-pill sb-gray" title="${i18nT('stk.noRetalTip', '本回合已反击')}">${i18nT('stk.noRetal', '无反')}</span>`);
    }
    if (st.t.shots && !st.infiniteAmmo && st.shotsLeft <= 0) flags.push(`<span class="sb-pill sb-gray">${en ? '0ARR' : '无箭'}</span>`);
    else if (st._meleeBlocked) flags.push(`<span class="sb-pill sb-red">${en ? 'ENG' : '贴身'}</span>`);
    if (st.side === 0 && (st.totalDmgDealt || 0) >= 240) flags.unshift(`<span class="sb-pill sb-gold">${en ? '👑MVP' : '👑战神'}</span>`);
    const pvHtml = (this._hoverPreviewStack === st && this._hoverPreviewHtml)
      ? `<div class="stk-preview">${this._hoverPreviewHtml}</div>`
      : '';
    const nextHtml = `${pvHtml}<div>${Math.max(0, st.count)}</div>` +
      `<div class="stk-hp-mini"><div class="stk-hp-fill" style="width:${hpPct}%"></div></div>` +
      (flags.length ? `<div class="stk-buffs">${flags.join('')}</div>` : '');
    if (el._lastLabelHtml === nextHtml) {
      this._domPerfStats.hudSkips++;
      return;
    }
    el._lastLabelHtml = nextHtml;
    el.innerHTML = nextHtml;
    this._domPerfStats.hudWrites++;
  }
  setStackHoverPreview(stack, preview) {
    if (!stack || !stack.label || !preview) { this.clearStackHoverPreview(); return; }
    if (this._hoverPreviewStack && this._hoverPreviewStack !== stack) {
      this.clearStackHoverPreview();
    }
    const wipeAll = preview.killsMin >= stack.count;
    const wipePossible = !wipeAll && preview.killsMax >= stack.count;
    const hasFlank = !!(preview.notes && preview.notes.some(n => n.includes('夹击包抄')));
    const dmgPart = `⚔ ${preview.min}-${preview.max}`;
    const killPart = wipeAll
      ? i18nT('atk.lethal', '✦ 一击全灭')
      : (preview.killsMin === preview.killsMax ? `💀 ${preview.killsMin}` : `💀 ${preview.killsMin}-${preview.killsMax}`);
    const retalChip = preview.shoot || !preview.willRetaliate
      ? `<span class="stk-pv-retal is-safe" title="${i18nT('atk.noRetal', '✓ 无反击')}">✓</span>`
      : `<span class="stk-pv-retal is-warn" title="${i18nT('atk.retaliates', '⚔ 敌将反击')}">⚔</span>`;
    const flankPart = hasFlank ? `<span class="stk-pv-flank">${i18nT('stk.flankShort', '⚡夹击')}</span>` : '';
    const html = `<span class="stk-pv-dmg">${dmgPart}</span><span class="stk-pv-sep">·</span><span class="stk-pv-kill${wipeAll ? ' wipe' : (wipePossible ? ' maybe-wipe' : '')}">${killPart}</span>${retalChip}${flankPart}`;
    const pvCls = `stk-preview${wipeAll ? ' is-lethal' : (wipePossible ? ' is-maybe-lethal' : '')}`;
    const existing = stack.label.querySelector('.stk-preview');
    if (this._hoverPreviewStack === stack && this._hoverPreviewHtml === html && existing && existing.className === pvCls) {
      return;
    }
    this._hoverPreviewStack = stack;
    this._hoverPreviewHtml = html;
    stack.label.classList.add('stk-targeted');
    let ribbon = existing;
    if (!ribbon) {
      ribbon = document.createElement('div');
      stack.label.prepend(ribbon);
    }
    ribbon.className = pvCls;
    ribbon.innerHTML = html;
    stack.label._lastLabelHtml = null;
  }
  clearStackHoverPreview() {
    if (this._hoverPreviewStack?.label) {
      this._hoverPreviewStack.label.classList.remove('stk-targeted');
      this._hoverPreviewStack.label.querySelector('.stk-preview')?.remove();
      this._hoverPreviewStack.label._lastLabelHtml = null;
    }
    this._hoverPreviewStack = null;
    this._hoverPreviewHtml = '';
  }
  updateStackLabel(st) { if (st.label) this._renderStackLabelInner(st.label, st); }
  removeStackLabel(st) {
    if (this._hoverPreviewStack === st) { this._hoverPreviewStack = null; this._hoverPreviewHtml = ''; }
    if (st.label) { st.label.remove(); st.label = null; }
  }
  _lblV = new THREE.Vector3();
  _lblP = {};
  positionStackLabel(st, camera) {
    if (!st.label) return;
    const retalSpent = !!(st.alive && (st.retaliated || st.retaliationsLeft <= 0));
    if (st._lblRetalSpent !== retalSpent) this._renderStackLabelInner(st.label, st);
    this._lblV.copy(st.mesh.position);
    this._lblV.y += st.type === 'dragon' ? 2.25
      : st.type === 'angel' ? 2.15
      : (st.type === 'champion' || st.type === 'champion2') ? 1.88
      : 1.56;
    const p = projectToScreen(this._lblV, camera, this._lblP);
    const hidden = !!p.behind;
    if (st._lblPosHidden !== hidden) {
      st._lblPosHidden = hidden;
      st.label.style.display = hidden ? 'none' : 'block';
    }
    if (hidden) return;
    const rx = Math.round(p.x * 2) / 2;
    const ry = Math.round(p.y * 2) / 2;
    if (st._lblPosX === rx && st._lblPosY === ry) return;
    st._lblPosX = rx;
    st._lblPosY = ry;
    st.label.style.transform = `translate3d(${rx}px,${ry}px,0) translate(-50%,-100%)`;
  }

  // ---------- 飘字（弹性弹出 + 错位防重叠） ----------
  floaterAt(st, text, cls = '', delay = 0) {
    const v = st.mesh.position.clone();
    v.y += (st.type === 'dragon' ? 1.85 : st.type === 'angel' ? 1.75 : 1.38);
    if (cls === 'kill') v.y -= 0.22;
    this.floater3D(v, text, cls, delay);
  }
  _enforceFloaterCap(max = 10) {
    const host = this.els?.floaters;
    if (!host) return;
    let guard = 0;
    while ((host.children?.length || 0) > max && guard++ < 64) {
      const oldest = host.firstChild || host.children[0];
      if (!oldest) break;
      clearTimeout(oldest._floaterTimer);
      if (typeof oldest.remove === 'function') oldest.remove();
      else if (typeof host.removeChild === 'function') host.removeChild(oldest);
      else break;
    }
  }
  floater3D(v3, text, cls = '', delay = 0) {
    const epoch = this._modeEpoch || 0;
    const spawn = () => {
      if (epoch !== (this._modeEpoch || 0)) return null;
      if (typeof document !== 'undefined' && document.body?.classList?.contains('photo-mode')) return null;
      if (!this.els?.floaters) return null;
      const cam = this.h.getCamera();
      if (!cam) return null;
      const p = projectToScreen(v3, cam, {});
      if (p.behind) return null;
      const reduced = isReducedMotion();
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      this._f3dRecent = (this._f3dRecent || []).filter(r => now - r.t < 320);
      let layers = 0;
      for (const r of this._f3dRecent) {
        if (Math.hypot(r.bx - p.x, r.by - p.y) < 56) layers++;
      }
      const stackOffset = Math.min(3, layers) * 22;
      this._f3dRecent.push({ bx: p.x, by: p.y, t: now });
      const rawTxt = String(text ?? '');
      const dispTxt = getLang() === 'en' ? localizeRuntimeText(rawTxt) : rawTxt;
      const d = document.createElement('div');
      const extraCls = [];
      if (/幸运|LUCKY/i.test(rawTxt)) extraCls.push('is-lucky');
      if (/裁决|SMITE/i.test(rawTxt)) extraCls.push('is-smite');
      if (/士气|MORALE/i.test(rawTxt)) extraCls.push('is-morale');
      if (/复活|REVIVE/i.test(rawTxt)) extraCls.push('is-revive');
      d.className = ['floater', cls, ...extraCls].filter(Boolean).join(' ');
      d.textContent = dispTxt;
      const jitterX = reduced ? 0 : ((cls === 'kill' || cls === 'crit' || cls === 'holy') ? ((Math.random() - 0.5) * 18) : ((Math.random() - 0.5) * 10));
      if (d.style) {
        d.style.left = (p.x + jitterX).toFixed(1) + 'px';
        d.style.top = (p.y - stackOffset).toFixed(1) + 'px';
      }
      this.els.floaters.appendChild(d);
      this._enforceFloaterCap(10);
      let removed = false;
      const cleanup = () => {
        if (removed) return;
        removed = true;
        clearTimeout(d._floaterTimer);
        d._floaterTimer = null;
        d.remove?.();
      };
      if (reduced) {
        d._floaterTimer = setTimeout(cleanup, 850);
      } else {
        d.addEventListener?.('animationend', cleanup, { once: true });
        d._floaterTimer = setTimeout(cleanup, 1350);
      }
      return d;
    };
    if (Number(delay) > 0) {
      setTimeout(spawn, Number(delay) * 1000);
      return null;
    }
    return spawn();
  }

  /**
   * 大地图 3D 世界坐标投影触感飘字（自动在摄影模式抑制，1.15s 弹跳上升动画后安全移除）
   * @param {THREE.Vector3|{x:number,y:number,z:number}} worldPos3D
   * @param {THREE.Camera} camera
   * @param {string} text
   * @param {string} style 'gold'|'wood'|'ore'|'relic'|'mana'|'buff'|'heal'|'xp'|'crit'|'holy'|'warn'
   */
  _wfVec = new THREE.Vector3();
  _wfRecent = [];
  _f3dRecent = [];
  worldFloaterAt(worldPos3D, camera, text, style = 'gold') {
    if (!worldPos3D || !text || !this.els?.floaters) return null;
    if (typeof document !== 'undefined' && document.body?.classList?.contains('photo-mode')) return null;
    const cam = camera || this.h.getCamera?.();
    if (!cam) return null;
    const vx = Number(worldPos3D.x), vy = Number(worldPos3D.y), vz = Number(worldPos3D.z);
    if (!Number.isFinite(vx) || !Number.isFinite(vy) || !Number.isFinite(vz)) return null;
    this._wfVec.set(vx, vy, vz);
    const p = projectToScreen(this._wfVec, cam, {});
    if (p.behind || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    if (p.x < -120 || p.x > window.innerWidth + 120 || p.y < -80 || p.y > window.innerHeight + 80) return null;

    const reduced = isReducedMotion();
    // 防止同格短时间连续弹字重叠：350ms 内邻近飘字自动向上错开 24px
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    this._wfRecent = (this._wfRecent || []).filter(r => now - r.t < 380);
    let stackOffset = 0;
    for (const r of this._wfRecent) {
      if (Math.hypot(r.x - p.x, r.y - p.y) < 76) stackOffset += 24;
    }
    const sx = Math.max(64, Math.min(window.innerWidth - 64, p.x + (reduced ? 0 : (Math.random() - 0.5) * 10)));
    const sy = Math.max(72, Math.min(window.innerHeight - 72, p.y - stackOffset));
    this._wfRecent.push({ x: sx, y: sy, t: now });

    const safeStyle = String(style || 'gold').replace(/[^a-z0-9_-]/gi, '') || 'gold';
    const d = document.createElement('div');
    d.className = `floater world-floater wf-${safeStyle}`;
    d.textContent = text;
    if (d.style) {
      d.style.left = sx.toFixed(1) + 'px';
      d.style.top = sy.toFixed(1) + 'px';
    }
    this.els.floaters.appendChild(d);
    this._enforceFloaterCap(10);
    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      clearTimeout(d._floaterTimer);
      d._floaterTimer = null;
      d.remove?.();
    };
    if (reduced) {
      d._floaterTimer = setTimeout(cleanup, 850);
    } else {
      d.addEventListener?.('animationend', cleanup, { once: true });
      d._floaterTimer = setTimeout(cleanup, 1220);
    }
    return d;
  }

  // ---------- 模态框 ----------
  refreshOpenModalI18n() {
    this.setTownHoverInfo(null);
    if (!this.isModalOpen() || typeof this._modalRerender !== 'function') return false;
    this._isRerenderingModal = true;
    try { this._modalRerender(); } finally { this._isRerenderingModal = false; }
    return true;
  }
  rerenderOpenModal() {
    if (!this.isModalOpen() || typeof this._modalRerender !== 'function') return false;
    const prev = this._isRerenderingModal;
    this._isRerenderingModal = true;
    try { this._modalRerender(); } finally { this._isRerenderingModal = prev; }
    return true;
  }
  openModal(html) {
    if (!this._isRerenderingModal) {
      this.clearInlineConfirmTimers();
      this._modalRerender = null;
      this._modalOnEsc = null;
      if (!this._openingSkillChoice) {
        clearTimeout(this._skillPickUnlockTimer);
        this._skillPickUnlockTimer = null;
        const staleSkillOnClose = this._skillChoiceOnClose;
        this._skillChoiceOnClose = null;
        staleSkillOnClose?.();
      }
    }
    // 若全屏主城正开启且上方叠加二级弹窗，临时卸下主城离开按钮的 btn-close-modal ID，避免全文档 ID 冲突
    if (this.isTownOpen()) {
      const townLeave = this.els.townScreen?.querySelector('[data-town-leave-btn="1"]');
      if (townLeave && townLeave.id === 'btn-close-modal') townLeave.removeAttribute('id');
    }
    const wasOpen = !this.els.modal.classList.contains('hidden');
    let rerenderFocusKey = null;
    if (!wasOpen) {
      const act = document.activeElement;
      this._modalReturnFocusEl = (act && act !== document.body && act !== document.documentElement && !this.els.modal.contains(act)) ? act : null;
    } else if (this._isRerenderingModal && document.activeElement && this.els.modalBox.contains(document.activeElement)) {
      const act = document.activeElement;
      if (act.id) rerenderFocusKey = { type: 'id', val: act.id };
      else if (act.dataset?.evIdx !== undefined) rerenderFocusKey = { type: 'attr', attr: 'data-ev-idx', val: act.dataset.evIdx };
      else if (act.dataset?.tab) rerenderFocusKey = { type: 'attr', attr: 'data-tab', val: act.dataset.tab };
      else if (act.dataset?.ct) rerenderFocusKey = { type: 'attr', attr: 'data-ct', val: act.dataset.ct };
      else if (act.dataset?.helpTab) rerenderFocusKey = { type: 'attr', attr: 'data-help-tab', val: act.dataset.helpTab };
      else if (act.dataset?.wmf) rerenderFocusKey = { type: 'attr', attr: 'data-wmf', val: act.dataset.wmf };
      else if (act.dataset?.wmRoute) rerenderFocusKey = { type: 'attr', attr: 'data-wm-route', val: act.dataset.wmRoute };
      else if (act.dataset?.advSchool) rerenderFocusKey = { type: 'attr', attr: 'data-adv-school', val: act.dataset.advSchool };
      else if (act.dataset?.retireStack !== undefined) rerenderFocusKey = { type: 'attr', attr: 'data-retire-stack', val: act.dataset.retireStack };
      else if (act.dataset?.mercEvict !== undefined) rerenderFocusKey = { type: 'attr', attr: 'data-merc-evict', val: act.dataset.mercEvict };
      else if (act.dataset?.dwEvict !== undefined) rerenderFocusKey = { type: 'attr', attr: 'data-dw-evict', val: act.dataset.dwEvict };
      else {
        const list = [...this.els.modalBox.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
        const idx = list.indexOf(act);
        if (idx >= 0) rerenderFocusKey = { type: 'idx', val: idx };
      }
    }
    this.hideTooltip();
    this.stopConfetti();
    this.clearStackHoverPreview();
    this.hideRegionDiscovery();
    this.hideWeekBanner();
    this.els.modalBox.setAttribute('role', 'dialog');
    this.els.modalBox.setAttribute('aria-modal', 'true');
    if (!this.els.modalBox.hasAttribute('tabindex')) this.els.modalBox.setAttribute('tabindex', '-1');
    this.els.modalBox.innerHTML = html;
    this._upgradeCustomTooltipsIn(this.els.modalBox);
    this.els.modal.classList.remove('hidden');
    if (rerenderFocusKey) {
      let target = null;
      if (rerenderFocusKey.type === 'id') target = document.getElementById(rerenderFocusKey.val);
      else if (rerenderFocusKey.type === 'attr') target = this.els.modalBox.querySelector(`[${rerenderFocusKey.attr}="${rerenderFocusKey.val}"]`);
      else if (rerenderFocusKey.type === 'idx') {
        const list = [...this.els.modalBox.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')];
        target = list[Math.min(rerenderFocusKey.val, list.length - 1)] || null;
      }
      if (target && target.isConnected && !target.disabled && this.els.modalBox.contains(target)) {
        try { target.focus({ preventScroll: true }); } catch (e) {}
      }
    } else if (!wasOpen) {
      this._suppressFocusTipUntil = performance.now() + 180;
      try { this.els.modalBox.focus({ preventScroll: true }); } catch (e) {}
    }
  }
  /** 零泄漏弹窗/全屏主城/魔法书键盘焦点陷阱（Tab / Shift+Tab 严禁焦点逃逸至遮罩背后） */
  handleOverlayFocusTrap(e) {
    const container = !this.els.modal.classList.contains('hidden')
      ? this.els.modalBox
      : (this.isTownOpen() ? this.els.townScreen : (this.isSpellMenuOpen() ? $('spell-menu') : null));
    if (!container) return false;
    const sel = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
    const focusables = [...container.querySelectorAll(sel)].filter(el => {
      if (!el.isConnected || el.closest?.('.hidden')) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    });
    if (!focusables.length) {
      e.preventDefault();
      if (!container.hasAttribute('tabindex')) container.setAttribute('tabindex', '-1');
      try { container.focus({ preventScroll: true }); } catch (err) {}
      return true;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const act = document.activeElement;
    if (!act || !container.contains(act)) {
      e.preventDefault();
      try { (e.shiftKey ? last : first).focus({ preventScroll: true }); } catch (err) {}
      return true;
    }
    if (e.shiftKey && (act === first || act === container)) {
      e.preventDefault();
      try { last.focus({ preventScroll: true }); } catch (err) {}
      return true;
    }
    if (!e.shiftKey && act === last) {
      e.preventDefault();
      try { first.focus({ preventScroll: true }); } catch (err) {}
      return true;
    }
    return false;
  }
  _restoreReturnFocus(overlayEl, returnElProp = '_modalReturnFocusEl') {
    const retEl = this[returnElProp];
    this[returnElProp] = null;
    const isVisibleEl = (el) => {
      if (!el || !el.isConnected || el.disabled) return false;
      if (el.closest?.('.hidden')) return false;
      const st = getComputedStyle(el);
      if (st.display === 'none' || st.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    if (isVisibleEl(retEl)) {
      this._suppressFocusTipUntil = performance.now() + 250;
      try { retEl.focus({ preventScroll: true }); } catch (e) {}
      this.hideTooltip();
    } else if (document.activeElement && overlayEl?.contains?.(document.activeElement)) {
      try { document.activeElement.blur(); } catch (e) {}
    }
  }
  isTownOpen() {
    return !!(this.els.townScreen && !this.els.townScreen.classList.contains('hidden'));
  }
  closeTownScreen({ silent = false } = {}) {
    const ts = this.els.townScreen;
    const wasOpen = this.isTownOpen();
    this.hideTooltip();
    clearTimeout(this._townBannerTimer);
    this._townBannerTimer = null;
    clearTimeout(this._prereqFlashTimer);
    this._prereqFlashTimer = null;
    if (this.els.townBuildBanner) {
      this.els.townBuildBanner.classList.add('hidden');
      this.els.townBuildBanner.innerHTML = '';
    }
    if (this.els.townWhisper) {
      this.els.townWhisper.classList.add('hidden');
      this.els.townWhisper.innerHTML = '';
    }
    if (this.els.townHoverPin) {
      this.els.townHoverPin.classList.add('hidden');
      this.els.townHoverPin.setAttribute('aria-hidden', 'true');
      this.els.townHoverPin.innerHTML = '';
      this.els.townHoverPin.style.transform = 'translate3d(-9999px, -9999px, 0)';
    }
    this._townHoverMemo = null;
    this._townHoverCardSize = null;
    if (ts) {
      ts.classList.add('hidden');
      ts.classList.remove('theme-dread', 'is-standalone-fallback', 'is-showcase', 'town-pills-open');
    }
    if (this.els.townShowcaseExit) {
      this.els.townShowcaseExit.classList.add('hidden');
      this.els.townShowcaseExit.onclick = null;
    }
    if (typeof document !== 'undefined') document.body?.classList.remove('town-open', 'town-showcase');
    if (this.els.townHeader) this.els.townHeader.innerHTML = '';
    if (this.els.townBpPanel) {
      this.els.townBpPanel.classList.remove('is-open');
      this.els.townBpPanel.innerHTML = '';
    }
    if (this.els.townDrawer) {
      this.els.townDrawer.classList.remove('is-collapsed');
      this.els.townDrawer.innerHTML = '';
    }
    if (this.els.townQuickPills) {
      this.els.townQuickPills.innerHTML = '';
      this.els.townQuickPills.onkeydown = null;
    }
    if (this.els.townHotkeyStrip) this.els.townHotkeyStrip.innerHTML = '';
    if (this.els.townDock) this.els.townDock.innerHTML = '';
    this._lastTownDockH = null;
    this._townController = null;
    this._townRerender = null;
    this._townState = null;
    this._townHelpers = null;
    if (this._modalRerender && this.els.modal.classList.contains('hidden')) {
      this._modalRerender = null;
    }
    this._modalOnEsc = null;
    const onClose = this._townOnClose;
    this._townOnClose = null;
    if (wasOpen) {
      this._lastModalCloseAt = performance.now();
      stopCastleMusic();
      if (!silent) onClose?.();
      this._restoreReturnFocus(ts, '_townReturnFocusEl');
    }
  }
  clearInlineConfirmTimers() {
    clearTimeout(this._retireConfirmTimer);
    this._retireConfirmTimer = null;
    this._retireConfirmKey = null;
    clearTimeout(this._evictConfirmTimer);
    this._evictConfirmTimer = null;
    this._evictConfirmKey = null;
  }
  closeModal() {
    this.clearInlineConfirmTimers();
    clearTimeout(this._importCloseTimer);
    this._importCloseTimer = null;
    clearTimeout(this._skillPickUnlockTimer);
    this._skillPickUnlockTimer = null;
    const skillOnClose = this._skillChoiceOnClose;
    this._skillChoiceOnClose = null;
    this.hideTooltip();
    this.setTownHoverInfo(null);
    this.stopConfetti();
    const modalWasOpen = !this.els.modal.classList.contains('hidden');
    const townWasOpen = this.isTownOpen();
    if (modalWasOpen) {
      this._modalRerender = null;
      this._modalOnEsc = null;
      this._lastModalCloseAt = performance.now();
      this.els.modal.classList.add('hidden');
      this.els.modalBox.innerHTML = '';
      if (townWasOpen) {
        const townLeave = this.els.townScreen?.querySelector('[data-town-leave-btn="1"]');
        if (townLeave) townLeave.id = 'btn-close-modal';
        if (typeof this._townRerender === 'function') this._modalRerender = this._townRerender;
      } else {
        stopCastleMusic();
      }
      this._restoreReturnFocus(this.els.modal, '_modalReturnFocusEl');
      skillOnClose?.();
      return;
    }
    skillOnClose?.();
    if (townWasOpen) {
      this.closeTownScreen();
    }
  }
  isModalOpen() { return !this.els.modal.classList.contains('hidden') || this.isTownOpen(); }

  /** 更新全屏 3D 主城悬停建筑浮标（GPU translate3d 零布局回流 + 两级脏键记忆 + 抽屉/顶栏防裁切钳位） */
  setTownHoverInfo(info) {
    const pin = this.els.townHoverPin;
    if (!pin) return;
    if (!info || !this.isTownOpen()) {
      if (this._townHoverMemo?.visible || !pin.classList.contains('hidden') || pin.innerHTML) {
        pin.classList.add('hidden');
        pin.setAttribute('aria-hidden', 'true');
        if (pin.innerHTML) pin.innerHTML = '';
        pin.style.transform = 'translate3d(-9999px, -9999px, 0)';
      }
      this._townHoverMemo = null;
      return;
    }
    const lang = getLang();
    const en = lang === 'en';
    const st = this._townState || {};
    const bld = st.buildings || {};
    const id = String(info.id || info.buildingId || info.plotId || '');
    const sp = info.screenPos || { x: info.x ?? 0.5, y: info.y ?? 0.44 };
    const vw = Math.max(1, window.innerWidth || 1280);
    const vh = Math.max(1, window.innerHeight || 720);
    let px = Number(sp.x);
    let py = Number(sp.y);
    if (!Number.isFinite(px)) px = 0.5;
    if (!Number.isFinite(py)) py = 0.44;
    const normX = (px <= 1.05 && px >= -0.05) ? px : (px / vw);
    const normY = (py <= 1.05 && py >= -0.05) ? py : (py / vh);
    const rawXPx = normX * vw;
    const rawYPx = normY * vh;

    const ts = this.els.townScreen;
    const isShowcase = !!ts?.classList.contains('is-showcase');
    const drawer = this.els.townDrawer;
    const drawerOpen = !!(drawer && !isShowcase && !drawer.classList.contains('is-collapsed'));
    const header = this.els.townHeader;
    const dock = this.els.townDock;

    let maxRight = vw - 14;
    let maxBottom = vh - 14;
    if (drawerOpen) {
      const dr = drawer.getBoundingClientRect();
      if (vw > 820) {
        const rightMargin = vw <= 1180 ? 8 : 12;
        const expectedLeft = drawer.offsetWidth > 0 ? (vw - drawer.offsetWidth - rightMargin) : dr.left;
        const effectiveDrawerLeft = Math.min(dr.left > 0 ? dr.left : expectedLeft, expectedLeft);
        if (effectiveDrawerLeft > 120) {
          maxRight = Math.min(maxRight, Math.floor(effectiveDrawerLeft) - 14);
        }
      } else if (dr.top > 120) {
        maxBottom = Math.min(maxBottom, Math.floor(dr.top) - 12);
      }
    }
    let minTop = 14;
    if (header && !isShowcase) {
      const hr = header.getBoundingClientRect();
      if (hr.bottom > 0) minTop = Math.max(minTop, Math.ceil(hr.bottom) + 10);
    }
    if (dock && !isShowcase) {
      const dk = dock.getBoundingClientRect();
      if (dk.top > minTop + 60) maxBottom = Math.min(maxBottom, Math.floor(dk.top) - 10);
    }

    const bDef = TOWN_BUILDINGS[id] || null;
    const defaultTitles = {
      citadel:      { zh: bld.castle_keep ? '皇家巨城' : bld.citadel ? '内城堡垒' : '王国主城', en: bld.castle_keep ? 'Grand Castle Keep' : bld.citadel ? 'Citadel Fortress' : 'Royal Citadel' },
      barracks:     { zh: st.barracksUpgraded ? '精锐禁卫军兵营 ★' : '皇家兵营', en: st.barracksUpgraded ? 'Elite Royal Barracks ★' : 'Royal Barracks' },
      tavern:       { zh: '英雄酒馆', en: 'Hero Tavern' },
      mage_guild_1: { zh: '魔法高塔 I', en: 'Mage Guild I' },
      mage_guild_2: { zh: bld.mage_guild_3 ? '魔法高塔 III' : bld.mage_guild_2 ? '魔法高塔 II' : '魔法高塔', en: bld.mage_guild_3 ? 'Mage Guild III' : bld.mage_guild_2 ? 'Mage Guild II' : 'Mage Guild' },
      mage_guild_3: { zh: '魔法高塔 III', en: 'Mage Guild III' },
      marketplace:  { zh: '王国商行', en: 'Royal Marketplace' },
      blacksmith:   { zh: '皇家铁匠铺', en: 'Royal Blacksmith' },
      stables_town: { zh: '皇家马厩', en: 'Royal Stables' },
      grail_shrine: { zh: '圣杯神殿', en: 'Grail Sanctuary' },
    };
    const safeTitle = (() => {
      if (en) {
        if (info.labelEn && !/[\u4e00-\u9fff]/.test(info.labelEn)) return info.labelEn;
        if (bDef) return buildingName(id, bDef.name);
        if (defaultTitles[id]) return defaultTitles[id].en;
        if (info.name && !/[\u4e00-\u9fff]/.test(info.name)) return info.name;
        return 'Town Structure';
      }
      return info.labelZh || (bDef ? bDef.name : null) || defaultTitles[id]?.zh || info.name || '城镇建筑';
    })();

    const isBuilt = typeof info.built === 'boolean'
      ? info.built
      : (id === 'citadel' || id === 'barracks'
          ? (id === 'barracks' ? true : !!(bld.citadel || bld.castle_keep || bld.city_hall || bld.capitol || true))
          : !!bld[id]);

    const themeKey = ts?.classList.contains('theme-dread') ? 'dread' : 'royal';
    const costSig = (!isBuilt && bDef?.cost)
      ? Object.entries(bDef.cost).filter(([, v]) => v > 0).map(([k, v]) => `${k}:${v}:${(st.res?.[k] || 0) >= v ? 1 : 0}`).join(',')
      : `${st.barracksUpgraded ? 1 : 0}`;
    const contentKey = `${id}|${isBuilt ? 1 : 0}|${themeKey}|${lang}|${safeTitle}|${costSig}`;

    const prev = this._townHoverMemo;
    const contentChanged = !prev || prev.contentKey !== contentKey || !pin.innerHTML;

    if (contentChanged) {
      let detailHtml = '';
      if (isBuilt) {
        const desc = bDef
          ? buildingDesc(id, bDef.desc)
          : (id === 'barracks'
              ? (en ? (st.barracksUpgraded ? 'Elite Guard recruitment & field promotion active' : 'Recruit kingdom units or upgrade to Elite Barracks')
                    : (st.barracksUpgraded ? '可招募全部精锐禁卫军并原地进阶部队' : '招募基础兵种或升级为精锐禁卫军兵营'))
              : (en ? 'Heart of the Realm — City Hall, Capitol & Fortifications' : '王国政务与城防中枢 · 市政大厅与城垣要塞'));
        detailHtml = `<div class="thp-desc">${desc}</div>`;
      } else if (bDef && bDef.cost) {
        const entries = Object.entries(bDef.cost).filter(([, v]) => v > 0);
        detailHtml = entries.length
          ? `<div class="thp-costs">${entries.map(([k, v]) => {
              const ok = (st.res?.[k] || 0) >= v;
              return `<span class="castle-cost-pill ${ok ? 'is-afford' : 'is-short'}">${icon(k, 11)} <b>${v}</b></span>`;
            }).join('')}</div>`
          : `<div class="thp-desc">${buildingDesc(id, bDef.desc)}</div>`;
      }

      const icoKey = bDef?.icon || (id === 'barracks' ? 'sword' : id === 'citadel' ? 'castle' : 'star');
      if (pin.classList.contains('hidden')) {
        pin.style.transform = 'translate3d(-9999px, -9999px, 0)';
        pin.classList.remove('hidden');
        pin.setAttribute('aria-hidden', 'false');
      }
      pin.innerHTML = `
        <div class="thp-card ${isBuilt ? 'is-built' : 'is-unbuilt'}">
          <div class="thp-head">
            <span class="thp-ico">${icon(icoKey, 15)}</span>
            <span class="thp-title">${safeTitle}</span>
            <span class="thp-badge ${isBuilt ? 'is-built' : 'is-unbuilt'}">${isBuilt ? i18nT('town.pin.built', '✔ 已建成') : i18nT('town.pin.unbuilt', '◇ 未建造')}</span>
          </div>
          ${detailHtml}
          <div class="thp-hint">${isBuilt ? i18nT('town.pin.enter', '✦ 点击进入功能面板') : i18nT('town.pin.build', '⚒ 点击前往建造')}</div>
        </div>`;
      const cardEl = pin.firstElementChild;
      const cw = Math.max(208, Math.min(284, Math.ceil(cardEl?.offsetWidth || 280)));
      const ch = Math.max(68, Math.ceil(cardEl?.offsetHeight || 104));
      this._townHoverCardSize = { w: cw, h: ch };
      this._domPerfStats.hoverPinHtmlWrites++;
    }

    const { w: cardW, h: cardH } = this._townHoverCardSize || { w: 280, h: 104 };
    const halfW = Math.ceil(cardW / 2);
    const minX = 14 + halfW;
    const maxX = Math.max(minX, maxRight - halfW);
    const xPx = Math.round(Math.max(minX, Math.min(maxX, rawXPx)));

    const pinGap = 14;
    const minY = minTop + cardH + pinGap;
    const maxY = Math.max(minY, maxBottom + pinGap);
    const yPx = Math.round(Math.max(minY, Math.min(maxY, rawYPx)));

    const posKey = `${xPx},${yPx},${drawerOpen ? 1 : 0}`;
    if (!contentChanged && prev && prev.visible && prev.posKey === posKey && !pin.classList.contains('hidden')) {
      this._domPerfStats.hoverPinFullSkips++;
      return;
    }
    if (!contentChanged) this._domPerfStats.hoverPinHtmlSkips++;

    if (contentChanged || !prev || prev.posKey !== posKey) {
      pin.style.transform = `translate3d(${xPx}px, ${yPx}px, 0)`;
    }
    if (pin.classList.contains('hidden')) {
      pin.classList.remove('hidden');
      pin.setAttribute('aria-hidden', 'false');
    }
    this._townHoverMemo = { contentKey, posKey, visible: true };
  }

  /** 城镇竣工华丽鎏金横幅（伴随 3D 建筑拔地而起） */
  showTownBuildBanner(title, icoKey = 'castle', subtitle = '') {
    const el = this.els.townBuildBanner;
    if (!el || !this.isTownOpen()) return;
    clearTimeout(this._townBannerTimer);
    el.classList.remove('hidden', 'is-fading');
    const heading = i18nT('town.buildBanner', '✦ 竣工落成：{name}').replace('{name}', String(title || ''));
    el.innerHTML = `
      <span class="tbb-crest">${icon(icoKey || 'castle', 18)}</span>
      <div class="tbb-text">
        <div class="tbb-title">${heading}</div>
        ${subtitle ? `<div class="tbb-sub">${subtitle}</div>` : ''}
      </div>`;
    // 强制重排以重新触发落成流光入场动画
    void el.offsetWidth;
    this._townBannerTimer = setTimeout(() => {
      el.classList.add('is-fading');
      this._townBannerTimer = setTimeout(() => {
        el.classList.add('hidden');
        el.classList.remove('is-fading');
      }, 320);
    }, 2400);
  }

  /** 响应 3D 主城建筑点击，切换抽屉页签并聚焦对应建筑卡片 */
  selectTownBuilding(buildingId) {
    return this._townController?.selectBuilding?.(buildingId) || false;
  }
  setTownTab(tab) {
    return this._townController?.setTab?.(tab) || false;
  }
  setTownDrawerCollapsed(collapsed) {
    return this._townController?.setDrawerCollapsed?.(!!collapsed) || false;
  }
  setTownCameraPreset(preset) {
    return this._townController?.setCamPreset?.(preset) || false;
  }
  setTownActiveCastle(idx) {
    return this._townController?.setCastleIdx?.(idx) || false;
  }
  toggleTownShowcase(forceState) {
    return this._townController?.toggleShowcase?.(forceState) ?? false;
  }

  // ---------- 商业级全屏 3D 主城界面（招募 / 城镇建设 / 酒馆 / 商行铁匠 / 驻防驿站 + HoMM3 双行7格驻军栏） ----------
  openCastle(state, onChange, helpers = {}) {
    const ts = this.els.townScreen;
    if (!ts) return;
    clearTimeout(this._prereqFlashTimer);
    this._prereqFlashTimer = null;
    // 确保开启全屏主城时关闭任何阻塞旧弹窗并清理其 DOM（保证全文档仅存在一个 #btn-close-modal）
    this.setTownHoverInfo(null);
    if (!this.els.modal.classList.contains('hidden') || this.els.modalBox.innerHTML) {
      this.els.modal.classList.add('hidden');
      this.els.modalBox.innerHTML = '';
    }
    if (!this.isTownOpen()) {
      const act = document.activeElement;
      this._townReturnFocusEl = (act && act !== document.body && act !== document.documentElement && !ts.contains(act)) ? act : null;
    }
    let activeTab = helpers.initialTab || 'recruit';
    let rumorIdx = 0;
    let drawerCollapsed = false;
    let showcaseMode = false;
    let pillsOpen = false;
    let blueprintOpen = !helpers.townScene;
    let activeCamPreset = helpers.townScene?.camPreset || 'overview';
    let activeCastleIdx = Number.isInteger(helpers.activeCastleIdx) ? helpers.activeCastleIdx : 0;
    let selectedSlot = null; // { row: 'garrison'|'hero', idx: number }
    let splitFlashKeys = new Set();
    let showBaseUnits = false;
    let focusedBuildingId = null;
    let activeFocusBuildingId = null;
    let focusedUnitType = null;
    let lastRenderedTab = activeTab;
    let lastRenderedLang = getLang();
    let lastDrawerOpenSent = null;
    const isSmokeUrl = typeof window !== 'undefined' && /[?&]smoke=/i.test(window.location?.search || '');
    const isTownTipSeen = () => {
      if (isSmokeUrl) return true;
      try { return localStorage.getItem('homm_town_tip_seen') === '1'; } catch (e) { return false; }
    };
    let whisperDismissed = isTownTipSeen();
    const dismissTownWhisper = () => {
      if (whisperDismissed) return;
      whisperDismissed = true;
      try { localStorage.setItem('homm_town_tip_seen', '1'); } catch (e) {}
      if (this.els.townWhisper) {
        this.els.townWhisper.classList.add('hidden');
        this.els.townWhisper.innerHTML = '';
      }
    };
    const getBld = () => state.buildings || (state.buildings = {});
    const wm = state.warMachines || (state.warMachines = {});
    const plotToTab = {
      citadel: 'build', city_hall: 'build', capitol: 'build', castle_keep: 'build',
      stables_town: 'build',
      mage_guild_1: 'mage', mage_guild_2: 'mage', mage_guild_3: 'mage',
      barracks: 'recruit', grail_shrine: 'recruit',
      tavern: 'tavern',
      marketplace: 'market', blacksmith: 'market',
      garrison: 'garrison',
    };
    const buildingToPillId = (bid) => {
      const k = String(bid || '');
      if (k === 'city_hall' || k === 'capitol' || k === 'citadel' || k === 'castle_keep') return 'citadel';
      if (k === 'mage_guild_1' || k === 'mage_guild_2' || k === 'mage_guild_3') return 'mage_guild_2';
      if (k === 'blacksmith' || k === 'marketplace') return 'marketplace';
      if (k === 'tavern' || k === 'barracks' || k === 'stables_town' || k === 'grail_shrine') return k;
      return '';
    };

    const effectiveUnitCost = (type) => effectiveUnitCostFor(state, type);

    const maxAffCost = (cost) => {
      let m = Infinity;
      for (const [k, v] of Object.entries(cost)) {
        if (v > 0) m = Math.min(m, Math.floor((state.res[k] || 0) / v));
      }
      return m === Infinity ? 0 : m;
    };

    const localizeCastleName = (c, idx, en) => {
      const raw = String(c?.name || '').trim();
      if (!en) return raw || (c?.theme === 'dread' || c?.captured ? `光复暗影要塞 #${idx}` : '翡翠王都圣城');
      if (raw && !/[\u4e00-\u9fff]/.test(raw)) return raw;
      if (c?.theme === 'dread' || c?.captured) {
        const suffix = idx > 0 ? ` #${idx}` : '';
        return `${i18nT('town.fortDread', 'Liberated Dread Keep')}${suffix}`;
      }
      return i18nT('town.capitalRoyal', 'Emerald Royal Capital');
    };

    const getCastlesList = (en) => {
      if (Array.isArray(helpers.castles) && helpers.castles.length) {
        return helpers.castles.map((c, idx) => ({
          ...c,
          theme: c.theme || (c.captured ? 'dread' : 'royal'),
          dispName: localizeCastleName(c, idx, en),
        }));
      }
      const list = [{
        id: 'capital',
        name: i18nT('town.capitalRoyal', '翡翠王都圣城'),
        dispName: i18nT('town.capitalRoyal', '翡翠王都圣城'),
        theme: helpers.castleTheme || helpers.townScene?.theme || 'royal',
        captured: false,
      }];
      const capCnt = Math.max(0, Number(state.capturedCastles) || 0);
      for (let i = 1; i <= capCnt; i++) {
        list.push({
          id: `dread_${i}`,
          name: en ? `Liberated Dread Keep #${i}` : `光复暗影要塞 #${i}`,
          dispName: en ? `Liberated Dread Keep #${i}` : `光复暗影要塞 #${i}`,
          theme: 'dread',
          captured: true,
        });
      }
      return list;
    };

    const render = () => {
      const prevBodyEl = $('town-drawer-body');
      const savedScrollTop = (prevBodyEl && lastRenderedTab === activeTab) ? prevBodyEl.scrollTop : 0;
      const curLang = getLang();
      if (lastRenderedTab !== activeTab || lastRenderedLang !== curLang) {
        this.setTownHoverInfo(null);
      }
      lastRenderedTab = activeTab;
      lastRenderedLang = curLang;
      this.hideTooltip();
      this.stopConfetti();
      this.clearStackHoverPreview();
      this.hideRegionDiscovery();
      this.hideWeekBanner();
      this.els.toasts?.querySelectorAll?.('.toast.guide')?.forEach?.(el => el.remove());
      if (this.els.labels) this.els.labels.innerHTML = '';
      if (this.els.floaters) this.els.floaters.innerHTML = '';
      const en = getLang() === 'en';
      const bld = getBld();
      const hero = state.hero;
      const garrison = state.garrison || (state.garrison = []);
      const inc = this.computeDailyIncome(state);
      const growthMult = (1 + (bld.citadel ? 0.35 : 0) + (bld.castle_keep ? 0.50 : 0) + (bld.grail_shrine ? 1.0 : 0));
      const castles = getCastlesList(en);
      if (activeCastleIdx >= castles.length) activeCastleIdx = 0;
      const activeCastle = castles[activeCastleIdx] || castles[0];
      const activeTheme = activeCastle?.theme === 'dread' ? 'dread' : 'royal';
      const bldDoneCnt = Object.keys(TOWN_BUILDINGS).filter(k => !!bld[k]).length;
      const bldTotalCnt = Object.keys(TOWN_BUILDINGS).length;
      const builtTotal12 = bldDoneCnt + (state.barracksUpgraded ? 1 : 0);
      const heroSpec = getHeroSpecialtyInfo(state);
      const specRecSet = new Set(heroSpec.recommendedTypes);
      const sortBySpec = (list) => [
        ...heroSpec.recommendedTypes.filter(t => list.includes(t)),
        ...list.filter(t => !specRecSet.has(t)),
      ];
      const classBuildPrio = getClassBuildPriority(state);
      const isBuildPrioItemReady = (bid) => {
        if (bid === 'barracks') return !state.barracksUpgraded;
        const b = TOWN_BUILDINGS[bid];
        if (!b || bld[bid]) return false;
        return (b.req || []).every(r => r === '__grail__' ? !!state.grailFound : !!bld[r]);
      };
      const buildQueue = normalizeBuildQueue(state);
      const queueHeadInfo = getBuildQueueHeadInfo(state, inc);
      const smartPlan = planSmartReinforce(state);
      const queueItemDisplayName = (id, isEn = en) => (
        id === 'barracks'
          ? i18nT('town.queue.barracks', isEn ? 'Upgrade Barracks' : '升级兵营')
          : buildingName(id, TOWN_BUILDINGS[id]?.name || id)
      );
      const formatCompactCost = (costObj, isEn = en) => {
        const parts = [];
        if (costObj?.gold > 0) parts.push(isEn ? `${costObj.gold}g` : `${costObj.gold}金`);
        if (costObj?.wood > 0) parts.push(isEn ? `${costObj.wood}W` : `${costObj.wood}木`);
        if (costObj?.ore > 0) parts.push(isEn ? `${costObj.ore}O` : `${costObj.ore}矿`);
        return parts.join(' ');
      };
      const formatQueueEtaText = (headInfo) => {
        if (!headInfo) return '';
        if (headInfo.canBuildNow) return i18nT('town.queue.readyNow', '资源已备 · 可立即建造');
        const shortStr = ['gold', 'wood', 'ore']
          .filter(k => headInfo.shortfall[k] > 0)
          .map(k => `${resName(k, RES_NAME[k])}${en ? ' ' : ''}${headInfo.shortfall[k]}`)
          .join(en ? ', ' : '·');
        if (headInfo.blockedByMat) {
          return i18nT('town.queue.blockedMat', '⚠ 缺{short}（无日产，需市场配平或占矿）').replace('{short}', shortStr);
        }
        if (headInfo.etaDays === null) {
          return i18nT('town.queue.noIncome', '缺 {short}（暂无日产）').replace('{short}', shortStr);
        }
        return i18nT('town.queue.eta', '缺 {short} · 约 {d} 天可建')
          .replace('{short}', shortStr)
          .replace('{d}', String(headInfo.etaDays));
      };
      const smartDisabledMsg = (() => {
        if (smartPlan.reason === 'reserved_for_queue') {
          const hdNm = queueHeadInfo ? queueItemDisplayName(queueHeadInfo.id, en) : '';
          return i18nT('town.rec.smartDisQueue', '剩余资源已全部预留给队列【{head}】').replace('{head}', hdNm);
        }
        if (smartPlan.reason === 'army_full') {
          return i18nT('town.rec.smartDisFull', '军团 7/7 已满编，请先存入驻防或进阶现有兵种');
        }
        return i18nT('town.rec.smartDisRes', '当前可用预算不足以招募 1 名兵种');
      })();

      const renderCostPills = (costObj) => {
        const entries = Object.entries(costObj || {}).filter(([, v]) => v > 0);
        if (!entries.length) return '';
        return `<div class="castle-cost-pills">${entries.map(([k, v]) => {
          const ok = (state.res[k] || 0) >= v;
          return `<span class="castle-cost-pill ${ok ? 'is-afford' : 'is-short'}" title="${resName(k, RES_NAME[k])}: ${state.res[k] || 0}/${v}">${icon(k, 12)} <b>${v}</b></span>`;
        }).join('')}</div>`;
      };
      const formatCostShortfall = (costObj, mult = 1) => Object.entries(costObj || {})
        .filter(([k, v]) => v > 0 && Math.ceil(v * mult) > Math.floor(state.res[k] || 0))
        .map(([k, v]) => {
          const miss = Math.ceil(v * mult) - Math.floor(state.res[k] || 0);
          return `${resName(k, RES_NAME[k])}${en ? ' ' : ''}${miss}`;
        })
        .join(en ? ', ' : '、');
      const formatCostInline = (costObj, mult = 1) => Object.entries(costObj || {})
        .filter(([, v]) => v > 0)
        .map(([k, v]) => `${resName(k, RES_NAME[k])}${en ? ' ' : ''}${Math.ceil(v * mult)}`)
        .join(en ? ', ' : '、');
      const buildActionReason = (b, built, missingReq = [], canAfford = true) => {
        const bDisp = buildingName(b.id, b.name);
        if (built) return en ? `${bDisp} is already constructed` : `${b.name}已竣工`;
        const reasons = [];
        if (missingReq.length) {
          const reqNames = missingReq.map(r => r === '__grail__'
            ? (en ? 'Holy Grail' : '传说圣杯')
            : buildingName(r, TOWN_BUILDINGS[r]?.name || r));
          reasons.push(en ? `Requires ${reqNames.join(', ')}` : `需前置：${reqNames.join('、')}`);
        }
        if (!canAfford) {
          const shortStr = formatCostShortfall(b.cost);
          if (shortStr) reasons.push(en ? `Missing ${shortStr}` : `还差 ${shortStr}`);
        }
        if (reasons.length) {
          return en ? `Cannot build ${bDisp}: ${reasons.join(' · ')}` : `无法建造${b.name}：${reasons.join(' · ')}`;
        }
        const costStr = formatCostInline(b.cost);
        return costStr
          ? (en ? `Build ${bDisp} (${costStr})` : `建造${b.name}（${costStr}）`)
          : (en ? `Build ${bDisp} (Free)` : `免费建造${b.name}`);
      };
      const UNIT_TIER_MAP = {
        pikeman: 1, pikeman2: 1, archer: 2, archer2: 2, griffin: 3, griffin2: 3,
        swordsman: 4, swordsman2: 4, champion: 5, champion2: 5, angel: 6,
      };
      const BASE_GROWTH_MAP = { pikeman: 6, archer: 4 };

      let townPrimaryAssigned = false;
      const takePrimary = (cond) => {
        if (cond && !townPrimaryAssigned) {
          townPrimaryAssigned = true;
          return 'btn-primary';
        }
        return '';
      };

      const isFirstInvestmentOpen = !state.barracksUpgraded && Object.keys(TOWN_BUILDINGS).every(k => !bld[k]);
      const renderFirstInvestmentBar = () => {
        const ch = TOWN_BUILDINGS.city_hall;
        const chAfford = !!(ch && Object.entries(ch.cost || {}).every(([k, v]) => (Number(state.res[k]) || 0) >= v));
        const chShort = ch && !chAfford ? formatCostShortfall(ch.cost) : '';
        const chBtnId = activeTab === 'build' ? 'btn-advisor-smart-build' : 'btn-invest-city-hall';
        const chTip = chAfford
          ? `${i18nT('invest.cityHall', '议会大厅')} · ${i18nT('invest.cityHallMeta', '+500 金/天 · 4 天回本')}`
          : (en ? `Cannot build City Hall: Missing ${chShort}` : `无法建造议会大厅：还差 ${chShort}`);
        const chPrimaryCls = takePrimary(chAfford);
        const chCta = chAfford
          ? `<button type="button" id="${chBtnId}" data-build="city_hall" class="btn-gold ${chPrimaryCls ? `${chPrimaryCls} ` : ''}btn-sm" title="${escHtmlUi(chTip)}" aria-label="${escHtmlUi(chTip)}">${i18nT('invest.buildNow', '立即建造')}</button>`
          : `<button type="button" id="${chBtnId}" class="btn-gold btn-sm" disabled title="${escHtmlUi(chTip)}" aria-label="${escHtmlUi(chTip)}">${en ? `Need ${chShort}` : `缺 ${chShort}`}</button>`;

        const brkAfford = Object.entries(BARRACKS_COST).every(([k, v]) => (Number(state.res[k]) || 0) >= v);
        const brkShort = !brkAfford ? formatCostShortfall(BARRACKS_COST) : '';
        const brkTip = brkAfford
          ? `${i18nT('invest.barracks', '升级兵营')} · ${i18nT('invest.barracksMeta', '解锁精锐 · 即时战力')}`
          : (en ? `Cannot Upgrade Barracks: Missing ${brkShort}` : `无法升级兵营：还差 ${brkShort}`);
        const brkBtnId = activeTab === 'recruit' ? 'btn-up-barracks' : 'btn-advisor-invest-barracks';
        const brkPrimaryCls = takePrimary(brkAfford);
        const brkBtnCls = brkPrimaryCls ? `btn-gold ${brkPrimaryCls} btn-sm` : 'btn-gold btn-sm invest-alt-cta';
        const brkCta = brkAfford
          ? `<button type="button" id="${brkBtnId}" data-invest-barracks="1" class="${brkBtnCls}" title="${escHtmlUi(brkTip)}" aria-label="${escHtmlUi(brkTip)}">${i18nT('invest.upgradeNow', '立即升级')}</button>`
          : `<button type="button" id="${brkBtnId}" data-invest-barracks="1" class="btn-gold btn-sm" disabled title="${escHtmlUi(brkTip)}" aria-label="${escHtmlUi(brkTip)}">${en ? `Need ${brkShort}` : `缺 ${brkShort}`}</button>`;

        return `<div id="castle-advisor-bar" class="barracks castle-advisor-bar is-first-invest">
          <div class="invest-head">
            <span class="castle-rec-ribbon">✦ ${i18nT('invest.title', '第一笔王国投资')}</span>
            <span class="invest-sub">${i18nT('invest.sub', '开局二选一：长线经济 vs 即时战力')}</span>
          </div>
          <div class="invest-choices">
            <div class="invest-opt ${chAfford ? 'is-afford' : ''}" data-invest-opt="city_hall">
              <div class="invest-opt-top">${icon(ch?.icon || 'crown', 14)} <b>${i18nT('invest.cityHall', '议会大厅')}</b></div>
              <div class="invest-meta">${i18nT('invest.cityHallMeta', '+500 金/天 · 4 天回本')}</div>
              ${ch ? renderCostPills(ch.cost) : ''}
              ${chCta}
            </div>
            <div class="invest-opt ${brkAfford ? 'is-afford' : ''}" data-invest-opt="barracks">
              <div class="invest-opt-top">${icon('sword', 14)} <b>${i18nT('invest.barracks', '升级兵营')}</b></div>
              <div class="invest-meta">${i18nT('invest.barracksMeta', '解锁精锐 · 即时战力')}</div>
              ${renderCostPills(BARRACKS_COST)}
              ${brkCta}
            </div>
          </div>
        </div>`;
      };

      let bodyHtml = '';

      if (activeTab === 'recruit') {
        const unitCard = (type, opts = {}) => {
          const isCollapsedBase = !!opts.isCollapsedBase;
          const isSpecUnit = !isCollapsedBase && specRecSet.has(type);
          const specBonus = isSpecUnit ? heroSpec.bonusFor(type, en) : '';
          const t = UNITS[type];
          const cost = effectiveUnitCost(type);
          const afford = maxAffCost(cost);
          const owned = hero.army.find(a => a.type === type);
          const full = !owned && hero.army.length >= 7;
          const evictMatch = (full && afford >= 1) ? findEvictableWeakStack(hero.army, { type, count: afford }) : null;
          const canEvict = !!evictMatch;
          const dis = afford <= 0 || (full && !canEvict);
          const upgraded = !!UPGRADE_BASE[type];
          const isMythic = type === 'angel';
          const tierNum = UNIT_TIER_MAP[type] || 1;
          const tierLbl = isMythic ? '👑T6' : (upgraded ? `★T${tierNum}` : `T${tierNum}`);
          const wkBase = BASE_GROWTH_MAP[type] || 0;
          const wkGrow = wkBase ? Math.round(wkBase * growthMult) : 0;
          const traits = (UNIT_TRAITS[type] || []).map(tr => traitName(tr.id, tr.name)).join(' · ');
          // 支持将已拥有的基础兵种原地进阶为对应精锐兵种！
          const baseKey = UPGRADE_BASE[type];
          const ownedBase = upgraded ? hero.army.find(a => a.type === baseKey) : null;
          let upgradeBtnHtml = '';
          if (upgraded && ownedBase && ownedBase.count > 0) {
            const diffCost = {};
            for (const [k, v] of Object.entries(cost)) {
              const d = Math.max(0, v - (UNITS[baseKey].cost[k] || 0));
              if (d > 0) diffCost[k] = d * ownedBase.count;
            }
            const canUpAll = Object.entries(diffCost).every(([k, v]) => (state.res[k] || 0) >= v);
            const diffStr = Object.entries(diffCost).map(([k, v]) => `${resName(k, RES_NAME[k])}${en ? ' ' : ''}${v}`).join(' ');
            const upLbl = en ? `Upgrade x${ownedBase.count} (${diffStr})` : `进阶x${ownedBase.count} (${diffStr})`;
            const upShort = !canUpAll ? formatCostShortfall(diffCost) : '';
            const upTitle = !canUpAll && upShort
              ? (en
                  ? `Cannot upgrade ${ownedBase.count} ${unitName(baseKey, UNITS[baseKey].name)} to ${unitName(type, t.name)}: Missing ${upShort}`
                  : `无法进阶 ${ownedBase.count} 名${UNITS[baseKey].name}为${t.name}：还差 ${upShort}`)
              : (en
                  ? `Pay cost difference to upgrade all ${unitName(baseKey, UNITS[baseKey].name)} into ${unitName(type, t.name)}`
                  : `补差价将全部${UNITS[baseKey].name}进阶为${t.name}`);
            upgradeBtnHtml = `<button type="button" data-upgrade-from="${baseKey}" data-upgrade-to="${type}" ${canUpAll ? '' : 'disabled'} title="${upTitle}" aria-label="${upTitle}">${upLbl}</button>`;
          }
          const statsLine = en
            ? `ATK ${t.atk} DEF ${t.def} · DMG ${t.dmg[0]}-${t.dmg[1]}<br>HP ${t.hp} SPD ${t.spd}${t.shots ? ` · Ammo ${t.shots}` : ''}${t.fly ? ' · Flying' : ''}`
            : `攻${t.atk} 防${t.def} · 伤害${t.dmg[0]}-${t.dmg[1]}<br>生命${t.hp} 速度${t.spd}${t.shots ? ` · 箭${t.shots}` : ''}${t.fly ? ' · 飞行' : ''}`;
          const uDisp = unitName(type, t.name);
          const stockPillHtml = full
            ? (canEvict
                ? `<span class="castle-stock-pill is-evict" title="${escHtmlUi(i18nT('castle.stockEvictTip', '军团已满 7/7，但新兵强于最弱残兵：招募时自动将残兵转入城防驻军'))}">${i18nT('castle.stockEvict', '可腾退募 {n}').replace('{n}', String(afford))}</span>`
                : `<span class="castle-stock-pill is-full" title="${i18nT('castle.stockFullTip', '英雄部队已满 7 格，请先存入城堡驻防或合并同兵种')}">${i18nT('castle.stockFull', '军团满编 7/7')}</span>`)
            : (afford > 0
                ? `<span class="castle-stock-pill is-ready" title="${i18nT('castle.stockReadyTip', '当前国库资源最多可立即招募 {n} 名该兵种').replace('{n}', String(afford))}">${i18nT('castle.stockReady', '可募 {n}').replace('{n}', String(afford))}</span>`
                : `<span class="castle-stock-pill is-short" title="${i18nT('castle.stockShortTip', '当前资源不足以招募 1 名该兵种')}">${i18nT('castle.stockShort', '资源不足')}</span>`);
          const specRibbonHtml = isSpecUnit
            ? `<span class="castle-spec-pill">★ ${i18nT('town.rec.specialtyTag', '主将专长')}</span>${specBonus ? `<span class="castle-spec-note">${escHtmlUi(specBonus)}</span>` : ''}`
            : '';
          return `<div class="card castle-unit-card ${upgraded ? 'card-up' : ''} ${isMythic ? 'is-mythic' : ''} ${isSpecUnit ? 'is-specialty-unit' : ''} ${dis ? 'is-unaffordable' : 'is-affordable'} ${focusedUnitType === type ? 'is-focused-pulse' : ''}" data-unit-card="${type}"${isSpecUnit ? ' data-specialty-unit="1"' : ''}>
            <div>
              <div class="castle-unit-head">
                <span class="castle-unit-medallion ${isMythic ? 'is-mythic' : (upgraded ? 'is-elite' : '')}">${unitBadge(type, 32)}</span>
                <div class="castle-unit-meta">
                  <div class="card-title"><span>${uDisp}</span><span class="castle-tier-pill ${isMythic ? 'is-mythic' : (upgraded ? 'is-elite' : '')}">${tierLbl}</span></div>
                  <div class="castle-unit-sub">
                    ${specRibbonHtml}
                    ${owned ? `<span class="castle-owned-pill">${en ? `Owned ${owned.count}` : `已有${owned.count}`}</span>` : ''}
                    ${wkGrow ? `<span class="castle-growth-pill" title="${en ? 'Free weekly castle reinforcement' : '每周清晨免费补充产量'}">+${wkGrow}${en ? '/wk' : '/周'}</span>` : ''}
                    ${stockPillHtml}
                  </div>
                </div>
              </div>
              <div class="card-stats">${statsLine}</div>
              ${traits ? `<div class="card-trait">✦ ${traits}</div>` : ''}
            </div>
            <div>
              ${renderCostPills(cost)}
              <div class="card-btns">
                ${[1, 5, 10].map(n => {
                  const evictN = (full && afford >= n) ? findEvictableWeakStack(hero.army, { type, count: n }) : null;
                  const btnDis = afford < n || (full && !evictN);
                  const shortN = (!full && afford < n) ? formatCostShortfall(cost, n) : '';
                  const tipN = (full && !evictN)
                    ? (en ? `Cannot recruit ${uDisp}: Hero army is full (7/7 slots)` : `无法招募${uDisp}：英雄部队已满 7/7 格，请先驻防或合并`)
                    : (shortN
                        ? (en ? `Cannot recruit ${n} ${uDisp}: Missing ${shortN}` : `无法招募 ${n} 名${uDisp}：还差 ${shortN}`)
                        : (evictN
                            ? (en ? `Recruit ${n} ${uDisp} (auto-moves [${unitName(evictN.stack.type, UNITS[evictN.stack.type].name)} ×${evictN.stack.count}] to Garrison)` : `招募 ${n} 名${uDisp}（自动将残兵【${UNITS[evictN.stack.type].name}×${evictN.stack.count}】转城防驻军）`)
                            : (en ? `Recruit ${n} ${uDisp} (${formatCostInline(cost, n)})` : `招募 ${n} 名${uDisp}（${formatCostInline(cost, n)}）`)));
                  return `<button type="button" data-type="${type}" data-n="${n}" ${btnDis ? 'disabled' : ''} title="${tipN}" aria-label="${tipN}">+${n}</button>`;
                }).join('')}
                ${(() => {
                  const short1 = (!full && afford <= 0) ? formatCostShortfall(cost, 1) : '';
                  const maxTip = (full && !canEvict)
                    ? (en ? `Cannot recruit ${uDisp}: Hero army is full (7/7 slots)` : `无法招募${uDisp}：英雄部队已满 7/7 格，请先驻防或合并`)
                    : (afford <= 0 && short1
                        ? (en ? `Cannot recruit ${uDisp}: Missing ${short1}` : `无法招募${uDisp}：还差 ${short1}`)
                        : (canEvict
                            ? (en ? `Recruit Max (${afford}) ${uDisp} (auto-moves [${unitName(evictMatch.stack.type, UNITS[evictMatch.stack.type].name)} ×${evictMatch.stack.count}] to Garrison)` : `最大招募 ${afford} 名${uDisp}（自动将残兵【${UNITS[evictMatch.stack.type].name}×${evictMatch.stack.count}】转城防驻军）`)
                            : (en ? `Recruit Max (${Math.max(0, afford)}) ${uDisp}` : `最大招募 ${Math.max(0, afford)} 名${uDisp}`)));
                  return `<button type="button" data-type="${type}" data-n="max" ${dis ? 'disabled' : ''} title="${maxTip}" aria-label="${maxTip}">${en ? `Max(${Math.max(0, afford)})` : `最大(${Math.max(0, afford)})`}</button>`;
                })()}
                ${upgradeBtnHtml}
              </div>
            </div>
          </div>`;
        };

        let barracksHtml;
        const smartCostStr = formatCompactCost(smartPlan.cost, en);
        const headNameForSmart = queueHeadInfo ? queueItemDisplayName(queueHeadInfo.id, en) : '';
        const autoRecTip = smartPlan.canExecute
          ? (smartPlan.reserveMode === 'queue' && queueHeadInfo
              ? i18nT('town.rec.smartTipQueue', '智能补兵（保留【{head}】所需资源，专长加权）· 预计 +{pwr} 战力 · 耗 {cost}')
                  .replace('{head}', headNameForSmart)
                  .replace('{pwr}', String(smartPlan.strategicPower))
                  .replace('{cost}', smartCostStr)
              : i18nT('town.rec.smartTipHalf', '智能补兵（最多动用 50% 库存，专长加权）· 预计 +{pwr} 战力 · 耗 {cost}')
                  .replace('{pwr}', String(smartPlan.strategicPower))
                  .replace('{cost}', smartCostStr))
          : smartDisabledMsg;
        const makeAutoRecruitBtn = (primaryCls = '') =>
          `<button type="button" id="btn-auto-recruit" class="btn-gold btn-sm${primaryCls ? ` ${primaryCls}` : ''}" ${smartPlan.canExecute ? '' : 'disabled'} title="${escHtmlUi(autoRecTip)}" aria-label="${escHtmlUi(autoRecTip)}">${i18nT('town.rec.smartBtn', '⚡ 一键补兵')}</button>`;
        const recruitAllPool = [
          ...(bld.grail_shrine ? ['angel'] : []),
          ...(state.barracksUpgraded ? [...RECRUITABLE2].reverse() : [...RECRUITABLE].reverse()),
        ];
        // Wave 7 / Phase 17: 精准演算【一键满募】可招募总兵力、预计真实战力增量（含 7/7 自动腾退）与所需金币/建材
        const simRes = { gold: state.res.gold || 0, wood: state.res.wood || 0, ore: state.res.ore || 0 };
        const simArmy = (hero.army || []).map(a => ({ type: a.type, count: Math.max(0, Number(a.count) || 0) }));
        let simPlanCount = 0, simGold = 0, simWood = 0, simOre = 0;
        for (const tp of recruitAllPool) {
          const cost = effectiveUnitCost(tp);
          let maxN = 20;
          for (const [k, v] of Object.entries(cost)) {
            if (v > 0) maxN = Math.min(maxN, Math.floor((simRes[k] || 0) / v));
          }
          if (maxN <= 0) continue;
          const ownedSim = simArmy.find(a => a.type === tp);
          if (!ownedSim) {
            if (simArmy.length >= 7) {
              const evictSim = findEvictableWeakStack(simArmy, { type: tp, count: maxN });
              if (!evictSim) continue;
              simArmy.splice(evictSim.idx, 1);
            }
            simArmy.push({ type: tp, count: maxN });
          } else {
            ownedSim.count += maxN;
          }
          simRes.gold -= (cost.gold || 0) * maxN;
          simRes.wood -= (cost.wood || 0) * maxN;
          simRes.ore -= (cost.ore || 0) * maxN;
          simGold += (cost.gold || 0) * maxN;
          simWood += (cost.wood || 0) * maxN;
          simOre += (cost.ore || 0) * maxN;
          simPlanCount += maxN;
        }
        const simPlanPower = simPlanCount > 0 ? Math.max(0, evalArmyPower(simArmy) - evalArmyPower(hero.army || [])) : 0;
        const canRecruitAny = simPlanCount > 0;
        const planCostParts = [];
        if (simGold > 0) planCostParts.push(en ? `${simGold}g` : `${simGold} 金`);
        if (simWood > 0) planCostParts.push(en ? `${simWood}W` : `${simWood} 木`);
        if (simOre > 0) planCostParts.push(en ? `${simOre}O` : `${simOre} 矿`);
        const headCostForWarn = queueHeadInfo?.meta?.cost || null;
        const recAllDipsReserve = !!(canRecruitAny && headCostForWarn && Object.entries(headCostForWarn).some(([k, v]) => v > 0 && (simRes[k] || 0) < v));
        const reserveWarnHtml = recAllDipsReserve
          ? ` <span class="trt-reserve-warn">${i18nT('town.rec.reserveWarn', '（将动用队列预留）')}</span>`
          : '';
        const smartPreviewText = smartPlan.canExecute
          ? (smartPlan.reserveMode === 'queue' && queueHeadInfo
              ? i18nT('town.rec.smartPreviewQueue', '⚡ 补兵 +{pwr}战力 · 耗{cost}（已留【{head}】）')
                  .replace('{pwr}', String(smartPlan.strategicPower))
                  .replace('{cost}', smartCostStr)
                  .replace('{head}', headNameForSmart)
              : i18nT('town.rec.smartPreviewHalf', '⚡ 补兵 +{pwr}战力 · 耗{cost}（留 50% 库存）')
                  .replace('{pwr}', String(smartPlan.strategicPower))
                  .replace('{cost}', smartCostStr))
          : `⚡ ${smartDisabledMsg}`;
        const wkPike = Math.round(6 * growthMult);
        const wkArch = Math.round(4 * growthMult);
        const recruitTelemetryHtml = `
          <div id="town-recruit-telemetry" class="town-rec-telemetry">
            <span class="trt-smart ${smartPlan.canExecute ? '' : 'is-empty'}">${escHtmlUi(smartPreviewText)}</span>
            <span class="trt-plan ${canRecruitAny ? '' : 'is-empty'}">⚔ ${canRecruitAny
              ? i18nT('town.rec.summary', '满募预估 +{pwr} 战力 · 需 {cost}')
                  .replace('{pwr}', String(simPlanPower))
                  .replace('{cost}', planCostParts.join(' '))
              : i18nT('town.rec.summaryEmpty', '军团满编 7/7 或国库暂不足以继续征募')}${reserveWarnHtml}</span>
            <span class="trt-wk">🌱 ${i18nT('town.rec.weeklyLine', '每周免费增援：枪兵×{p} · 弓手×{a}').replace('{p}', String(wkPike)).replace('{a}', String(wkArch))}</span>
          </div>`;
        const firstInvestBarHtml = isFirstInvestmentOpen ? renderFirstInvestmentBar() : '';
        const recruitAllTip = canRecruitAny
          ? i18nT('town.recruitAllTip', '优先招募高阶精锐与当前主力兵种，尽可能补满兵力')
          : i18nT('town.rec.summaryEmpty', '军团满编 7/7 或国库暂不足以继续征募');
        if (state.barracksUpgraded) {
          // 计算一键进阶全部基础部队的差价
          const upPairs = [];
          const totalDiff = {};
          for (const toType of RECRUITABLE2) {
            const fromType = UPGRADE_BASE[toType];
            const ownedBase = hero.army.find(a => a.type === fromType);
            if (!ownedBase || ownedBase.count <= 0) continue;
            const toCost = effectiveUnitCost(toType), fromCost = UNITS[fromType].cost;
            const dCost = {};
            for (const [k, v] of Object.entries(toCost)) {
              const d = Math.max(0, v - (fromCost[k] || 0)) * ownedBase.count;
              if (d > 0) { dCost[k] = d; totalDiff[k] = (totalDiff[k] || 0) + d; }
            }
            upPairs.push({ fromType, toType, count: ownedBase.count, dCost });
          }
          const canUpAllNow = upPairs.length > 0 && Object.entries(totalDiff).every(([k, v]) => (state.res[k] || 0) >= v);
          let autoRecPrimaryCls = '', upAllPrimaryCls = '', recAllPrimaryCls = '';
          if (buildQueue.length > 0) {
            autoRecPrimaryCls = takePrimary(smartPlan.canExecute);
            upAllPrimaryCls = takePrimary(canUpAllNow);
            recAllPrimaryCls = takePrimary(canRecruitAny);
          } else {
            upAllPrimaryCls = takePrimary(canUpAllNow);
            recAllPrimaryCls = takePrimary(canRecruitAny);
            autoRecPrimaryCls = takePrimary(smartPlan.canExecute);
          }
          const autoRecruitBtn = makeAutoRecruitBtn(autoRecPrimaryCls);
          const recruitAllBtn = `<button type="button" id="btn-recruit-all" class="btn-gold btn-sm${recAllPrimaryCls ? ` ${recAllPrimaryCls}` : ''}" ${canRecruitAny ? '' : 'disabled'} title="${recruitAllTip}" aria-label="${recruitAllTip}">${i18nT('town.recruitAll', '⚔ 一键满募')}</button>`;
          const diffLabel = Object.entries(totalDiff).map(([k, v]) => `${resName(k, RES_NAME[k])}${en ? ' ' : ''}${v}`).join(' ');
          const upAllShort = !canUpAllNow ? formatCostShortfall(totalDiff) : '';
          const upAllTip = !canUpAllNow && upAllShort
            ? (en ? `Cannot Upgrade All: Missing ${upAllShort}` : `无法一键全部进阶：还差 ${upAllShort}`)
            : (en ? `Upgrade all base troops in your army to elite tiers (${diffLabel})` : `补差价一次性将麾下全部基础部队进阶为精锐禁卫军（${diffLabel}）`);
          const upAllBtn = upPairs.length
            ? `<button type="button" id="btn-upgrade-all" class="btn-gold btn-sm${upAllPrimaryCls ? ` ${upAllPrimaryCls}` : ''}" ${canUpAllNow ? '' : 'disabled'} title="${upAllTip}" aria-label="${upAllTip}">${en ? `Upgrade All (${diffLabel})` : `一键全部进阶 (${diffLabel})`}</button>`
            : '';
          barracksHtml = `<div class="barracks done"><span>${en ? '★ Elite Barracks Active · Recruit & Upgrade Royal Guard' : '★ 兵营已升级 · 可招募精锐禁卫军并原地进阶基础部队'}</span><div style="display:flex;gap:6px;flex-wrap:wrap">${recruitAllBtn}${autoRecruitBtn}${upAllBtn}</div>${recruitTelemetryHtml}</div>
            <div class="cards">${sortBySpec(RECRUITABLE2).map(t => unitCard(t)).join('')}</div>`;
        } else if (isFirstInvestmentOpen) {
          const recAllPrimaryCls = takePrimary(canRecruitAny);
          const autoRecPrimaryCls = takePrimary(smartPlan.canExecute);
          const autoRecruitBtn = makeAutoRecruitBtn(autoRecPrimaryCls);
          const recruitAllBtn = `<button type="button" id="btn-recruit-all" class="btn-gold btn-sm${recAllPrimaryCls ? ` ${recAllPrimaryCls}` : ''}" ${canRecruitAny ? '' : 'disabled'} title="${recruitAllTip}" aria-label="${recruitAllTip}">${i18nT('town.recruitAll', '⚔ 一键满募')}</button>`;
          barracksHtml = `<div class="barracks is-recruit-actions-only">
              <div style="display:flex;gap:6px;flex-wrap:wrap">${recruitAllBtn}${autoRecruitBtn}</div>
              ${recruitTelemetryHtml}
            </div>`;
        } else {
          const costText = Object.entries(BARRACKS_COST).map(([k, v]) => `${resName(k, RES_NAME[k])}${en ? ' ' : ''}${v}`).join(' ');
          const can = Object.entries(BARRACKS_COST).every(([k, v]) => state.res[k] >= v);
          let autoRecPrimaryCls = '', recAllPrimaryCls = '', upBrkPrimaryCls = '';
          if (buildQueue.length > 0) {
            autoRecPrimaryCls = takePrimary(smartPlan.canExecute);
            recAllPrimaryCls = takePrimary(canRecruitAny);
            upBrkPrimaryCls = takePrimary(can);
          } else {
            recAllPrimaryCls = takePrimary(canRecruitAny);
            upBrkPrimaryCls = takePrimary(can);
            autoRecPrimaryCls = takePrimary(smartPlan.canExecute);
          }
          const autoRecruitBtn = makeAutoRecruitBtn(autoRecPrimaryCls);
          const recruitAllBtn = `<button type="button" id="btn-recruit-all" class="btn-gold btn-sm${recAllPrimaryCls ? ` ${recAllPrimaryCls}` : ''}" ${canRecruitAny ? '' : 'disabled'} title="${recruitAllTip}" aria-label="${recruitAllTip}">${i18nT('town.recruitAll', '⚔ 一键满募')}</button>`;
          const brkShort = !can ? formatCostShortfall(BARRACKS_COST) : '';
          const brkTip = !can && brkShort
            ? (en ? `Cannot Upgrade Barracks: Missing ${brkShort}` : `无法升级兵营：还差 ${brkShort}`)
            : (en ? `Upgrade Barracks (${costText}) to unlock all 5 Elite tiers` : `升级兵营（${costText}）解锁全部 5 种精锐部队`);
          let brkQueueBtnHtml = '';
          if (!can) {
            const brkQIdx = buildQueue.indexOf('barracks');
            if (brkQIdx >= 0) {
              const rmTip = i18nT('town.queue.rmTip', '将【{name}】移出建造队列（连同依赖项）').replace('{name}', queueItemDisplayName('barracks', en));
              brkQueueBtnHtml = `<button type="button" class="btn-sm bq-queued-btn" data-queue-remove="barracks" title="${escHtmlUi(rmTip)}" aria-label="${escHtmlUi(rmTip)}">${i18nT('town.queue.queuedAt', '已排 #{n} ×').replace('{n}', String(brkQIdx + 1))}</button>`;
            } else {
              const brkAddRes = resolveBuildQueueAddition(state, 'barracks');
              const addTip = brkAddRes.ok
                ? i18nT('town.queue.addTip', '将【{name}】排入建造队列，破晓资源达标自动建成').replace('{name}', queueItemDisplayName('barracks', en))
                : i18nT('town.queue.fullTip', '建造队列容量不足（需 {need} 格，剩 {free} 格）').replace('{need}', String(brkAddRes.needSlots)).replace('{free}', String(brkAddRes.freeSlots));
              brkQueueBtnHtml = `<button type="button" class="btn-sm bq-add-btn" data-queue-add="barracks" ${brkAddRes.ok ? '' : 'disabled'} title="${escHtmlUi(addTip)}" aria-label="${escHtmlUi(addTip)}">${i18nT('town.queue.add', '+ 排入队列')}</button>`;
            }
          }
          barracksHtml = `<div class="barracks">
              <span>${en ? `Upgrade Barracks to unlock all 5 Elite tiers & field promotion (${costText})` : `升级兵营解锁全部 5 种精锐部队与进阶功能（${costText}）`}</span>
              <div style="display:flex;gap:6px;flex-wrap:wrap">${recruitAllBtn}${autoRecruitBtn}<button type="button" id="btn-up-barracks" class="btn-gold${upBrkPrimaryCls ? ` ${upBrkPrimaryCls}` : ''}" ${can ? '' : 'disabled'} title="${brkTip}" aria-label="${brkTip}">${en ? 'Upgrade Barracks' : '升级兵营'}</button>${brkQueueBtnHtml}</div>
              ${recruitTelemetryHtml}
            </div>`;
        }
        const stablesExpressHtml = bld.stables_town
          ? `<div id="castle-stables-strip" class="castle-stables-strip"><span>${i18nT('castle.stablesExpress', '🐎 皇家马厩特快：圣骑士征募 -10% 金 · 全英雄移 +2 · 野外驻防驿递就绪')}</span></div>`
          : '';
        const grailAngelHtml = bld.grail_shrine
          ? `<div class="barracks done" style="border-color:#fde047;margin-bottom:6px"><span>${en ? '👑 <b>Grail Shrine Mythic Unit Unlocked</b>: Recruit T6 [Archangels] (+25% DMG vs Undead/Dragons, Holy Revival on R1)!' : '👑 <b>圣杯神殿奇迹兵种已解锁</b>：可招募 6 阶天界传奇【圣殿天使】（对亡灵/黑龙 +25% 伤害，每战首回合圣光复苏友军）！'}</span></div>
             <div class="castle-angel-feature" style="margin-bottom:10px">${unitCard('angel')}</div>`
          : '';
        const capCnt = state.capturedCastles || 0;
        const forwardBanner = capCnt > 0
          ? `<div class="barracks done" style="border-color:#60a5fa;margin-bottom:8px;font-size:12px"><span>${en ? `🏰 <b>Forward Bastion Supply</b>: <b>${capCnt}</b> liberated fortress(es) grant +${capCnt * 500} Gold/day and <b style="color:#93c5fd">-${Math.min(10, capCnt * 5)}%</b> recruit cost!` : `🏰 <b>前线要塞联合军需</b>：已光复 <b>${capCnt}</b> 座敌方城堡，每日额外进贡 +${capCnt * 500} 金，全军征兵金币享 <b style="color:#93c5fd">-${Math.min(10, capCnt * 5)}%</b> 军需折扣！`}</span></div>`
          : '';
        const mainCardsHtml = state.barracksUpgraded
          ? `<button type="button" id="btn-toggle-base-units" class="town-base-toggle" aria-expanded="${showBaseUnits ? 'true' : 'false'}" aria-controls="town-base-units-wrap">${showBaseUnits ? i18nT('town.rec.hideBase', '▾ 收起基础兵种 (5)') : i18nT('town.rec.showBase', '▸ 展开基础兵种 (5)')}</button>` +
            (showBaseUnits ? `<div id="town-base-units-wrap" class="cards town-base-units-grid">${RECRUITABLE.map(t => unitCard(t, { isCollapsedBase: true })).join('')}</div>` : '')
          : `<div class="cards">${sortBySpec(RECRUITABLE).map(t => unitCard(t)).join('')}</div>`;
        bodyHtml = `${forwardBanner}${grailAngelHtml}${firstInvestBarHtml}${barracksHtml}${mainCardsHtml}${stablesExpressHtml}`;
      } else if (activeTab === 'build') {
        const bldDoneCnt = Object.keys(TOWN_BUILDINGS).filter(k => !!bld[k]).length;
        const bldTotalCnt = Object.keys(TOWN_BUILDINGS).length;
        // 皇家军师智能建城优先推荐：按职业优先级标出首个可建前置就绪项目（支持虚拟兵营升级），同时保证卡片 data-rec-bld="1" 落在首个 TOWN_BUILDINGS 上
        const recBldId = classBuildPrio.find(isBuildPrioItemReady) || null;
        const recCardBldId = classBuildPrio.find(bid => bid !== 'barracks' && isBuildPrioItemReady(bid)) || null;
        let advisorBarHtml = '';
        if (isFirstInvestmentOpen) {
          advisorBarHtml = renderFirstInvestmentBar();
        } else if (buildQueue.length > 0 && queueHeadInfo) {
          const slotsHtml = buildQueue.map((qid, idx) => {
            const qm = getQueueItemMeta(qid);
            const qNm = queueItemDisplayName(qid, en);
            const rmTip = i18nT('town.queue.rmTip', '将【{name}】移出建造队列（连同依赖项）').replace('{name}', qNm);
            return `${idx > 0 ? '<span class="bq-arrow" aria-hidden="true">→</span>' : ''}<span class="bq-chip ${idx === 0 ? 'is-head' : ''}" data-queue-slot="${idx + 1}" data-queue-id="${qid}"><b>#${idx + 1}</b> ${icon(qm?.icon || 'castle', 12)} <span>${escHtmlUi(qNm)}</span><button type="button" class="bq-rm-btn" data-queue-remove="${qid}" title="${escHtmlUi(rmTip)}" aria-label="${escHtmlUi(rmTip)}">×</button></span>`;
          }).join('');
          const headNm = queueItemDisplayName(queueHeadInfo.id, en);
          const etaTxt = formatQueueEtaText(queueHeadInfo);
          const headLackMats = (queueHeadInfo.shortfall.wood > 0 || queueHeadInfo.shortfall.ore > 0);
          const headCanBal = !queueHeadInfo.canBuildNow && headLackMats && bld.marketplace && (state.res.gold || 0) >= 400;
          const headShortCompact = ['gold', 'wood', 'ore']
            .filter(k => queueHeadInfo.shortfall[k] > 0)
            .map(k => `${resName(k, RES_NAME[k])} ${queueHeadInfo.shortfall[k]}`).join(' · ');
          let ctaHtml;
          if (queueHeadInfo.canBuildNow) {
            if (queueHeadInfo.id === 'barracks') {
              const tip = en ? `Upgrade Barracks now` : `立即升级兵营`;
              ctaHtml = `<button type="button" id="btn-advisor-smart-build" data-invest-barracks="1" class="btn-gold ${takePrimary(true)} btn-sm" title="${escHtmlUi(tip)}" aria-label="${escHtmlUi(tip)}">${i18nT('invest.upgradeNow', '立即升级')}</button>`;
            } else {
              const tip = en ? `Build ${headNm} now` : `立即建造${headNm}`;
              ctaHtml = `<button type="button" id="btn-advisor-smart-build" data-build="${queueHeadInfo.id}" class="btn-gold ${takePrimary(true)} btn-sm" title="${escHtmlUi(tip)}" aria-label="${escHtmlUi(tip)}">${i18nT('castle.advisorBuild', '✦ 一键建造')}</button>`;
            }
          } else if (headCanBal) {
            const tip = en ? `Go to Marketplace to balance materials for ${headNm}` : `前往市场为${headNm}配平建材`;
            ctaHtml = `<button type="button" id="btn-advisor-smart-build" data-go-market="1" class="btn-gold btn-sm" title="${escHtmlUi(tip)}" aria-label="${escHtmlUi(tip)}">${i18nT('castle.advisorBalance', '⚖ 市场配平')}</button>`;
          } else {
            const tip = en ? `Cannot build ${headNm}: Missing ${headShortCompact}` : `无法建造${headNm}：还差 ${headShortCompact}`;
            ctaHtml = `<button type="button" id="btn-advisor-smart-build" class="btn-gold btn-sm" disabled title="${escHtmlUi(tip)}" aria-label="${escHtmlUi(tip)}">${en ? `Need ${headShortCompact}` : `缺 ${headShortCompact}`}</button>`;
          }
          advisorBarHtml = `<div id="castle-advisor-bar" class="barracks castle-advisor-bar has-build-queue">
            <div class="bq-header">
              <span class="castle-rec-ribbon">✦ ${i18nT('town.queue.title', '建造队列')} ${buildQueue.length}/3</span>
              <span class="bq-sub">${i18nT('town.queue.autoHint', '破晓达标自动建成队首')}</span>
            </div>
            <div class="bq-slots">${slotsHtml}</div>
            <div class="bq-foot">
              <span class="bq-eta ${queueHeadInfo.blockedByMat ? 'is-mat-warn' : (queueHeadInfo.canBuildNow ? 'is-ready' : '')}">${escHtmlUi(etaTxt)}</span>
              ${ctaHtml}
            </div>
          </div>`;
        } else if (recBldId) {
          const isRecBarracks = recBldId === 'barracks';
          const rb = isRecBarracks ? getQueueItemMeta('barracks') : TOWN_BUILDINGS[recBldId];
          const rbName = isRecBarracks ? queueItemDisplayName('barracks', en) : buildingName(rb.id, rb.name);
          const rbAfford = Object.entries(rb.cost).every(([k, v]) => (state.res[k] || 0) >= v);
          const rbLackMats = !rbAfford && ((rb.cost.wood || 0) > (state.res.wood || 0) || (rb.cost.ore || 0) > (state.res.ore || 0));
          const rbCanBal = rbLackMats && bld.marketplace && (state.res.gold || 0) >= 400;
          const rbShortTxt = Object.entries(rb.cost)
            .filter(([k, v]) => v > (state.res[k] || 0))
            .map(([k, v]) => `${resName(k, RES_NAME[k])} ${v - (state.res[k] || 0)}`).join(' · ');
          let recQueueBtn = '';
          if (!rbAfford && rb.id !== 'grail_shrine') {
            const addRes = resolveBuildQueueAddition(state, rb.id);
            const qTip = addRes.ok
              ? i18nT('town.queue.addTip', '将【{name}】排入建造队列，破晓资源达标自动建成').replace('{name}', rbName)
              : i18nT('town.queue.fullTip', '建造队列容量不足（需 {need} 格，剩 {free} 格）').replace('{need}', String(addRes.needSlots)).replace('{free}', String(addRes.freeSlots));
            recQueueBtn = `<button type="button" class="btn-sm bq-add-btn" data-queue-add="${rb.id}" ${addRes.ok ? '' : 'disabled'} title="${escHtmlUi(qTip)}" aria-label="${escHtmlUi(qTip)}">${i18nT('town.queue.add', '+ 排入队列')}</button>`;
          }
          const ctaHtml = rbAfford
            ? (isRecBarracks
                ? `<button type="button" id="btn-advisor-smart-build" data-invest-barracks="1" class="btn-gold ${takePrimary(true)} btn-sm" title="${en ? `Advisor Smart-Build: ${rbName}` : `军师一键升级：${rbName}`}" aria-label="${en ? `Advisor Smart-Build: ${rbName}` : `军师一键升级：${rbName}`}">${i18nT('invest.upgradeNow', '立即升级')}</button>`
                : `<button type="button" id="btn-advisor-smart-build" data-build="${rb.id}" class="btn-gold ${takePrimary(true)} btn-sm" title="${en ? `Advisor Smart-Build: construct ${rbName}` : `军师一键建造：${rb.name}`}" aria-label="${en ? `Advisor Smart-Build: construct ${rbName}` : `军师一键建造：${rb.name}`}">${i18nT('castle.advisorBuild', '✦ 一键建造')}</button>`)
            : rbCanBal
              ? `<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" id="btn-advisor-smart-build" data-go-market="1" class="btn-gold btn-sm" title="${en ? `Go to Marketplace to balance materials for ${rbName}` : `前往市场为${rbName}配平建材`}" aria-label="${en ? `Go to Marketplace to balance materials for ${rbName}` : `前往市场为${rbName}配平建材`}">${i18nT('castle.advisorBalance', '⚖ 市场配平')}</button>${recQueueBtn}</div>`
              : `<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" id="btn-advisor-smart-build" class="btn-gold btn-sm" disabled title="${en ? `Cannot build ${rbName}: Missing ${rbShortTxt}` : `无法建造${rbName}：还差 ${rbShortTxt}`}" aria-label="${en ? `Cannot build ${rbName}: Missing ${rbShortTxt}` : `无法建造${rbName}：还差 ${rbShortTxt}`}">${en ? `Need ${rbShortTxt}` : `缺 ${rbShortTxt}`}</button>${recQueueBtn}</div>`;
          advisorBarHtml = `<div id="castle-advisor-bar" class="barracks castle-advisor-bar">
            <div class="castle-advisor-info">
              <span class="castle-rec-ribbon">✦ ${i18nT('castle.advisorRec', '军师智荐')}</span>
              <span class="castle-advisor-name">${icon(rb.icon, 15)} <b>${rbName}</b></span>
              ${Object.values(rb.cost).some(v => v > 0) ? renderCostPills(rb.cost) : ''}
            </div>
            ${ctaHtml}
          </div>`;
        } else if (bldDoneCnt >= bldTotalCnt) {
          advisorBarHtml = `<div id="castle-advisor-bar" class="barracks done castle-advisor-bar"><span>${i18nT('castle.advisorAllDone', '👑 全部城镇设施已圆满竣工！')}</span></div>`;
        }

        const BLD_IMPACT_TONE = {
          city_hall: 'gold', capitol: 'gold', marketplace: 'gold', grail_shrine: 'gold',
          citadel: 'fort', castle_keep: 'fort', blacksmith: 'fort',
          mage_guild_2: 'arcane', mage_guild_3: 'arcane',
          tavern: 'swift', stables_town: 'swift',
        };
        const renderBuildCard = (b) => {
          const built = !!bld[b.id];
          const isRec = !built && b.id === recCardBldId;
          const reqs = b.req || [];
          const missingReq = reqs.filter(r => r === '__grail__' ? !state.grailFound : !bld[r]);
          const canAfford = Object.entries(b.cost).every(([k, v]) => (state.res[k] || 0) >= v);
          const buildableNow = !built && !missingReq.length && canAfford;
          const reqChainHtml = (!built && reqs.length)
            ? `<div class="town-req-chain"><span class="trc-lbl">${i18nT('town.req.prefix', '前置：')}</span>${reqs.map(r => {
                const ok = r === '__grail__' ? !!state.grailFound : !!bld[r];
                const nm = r === '__grail__'
                  ? (en ? 'Holy Grail' : '传说圣杯')
                  : buildingName(r, TOWN_BUILDINGS[r]?.name || r);
                if (!ok && r !== '__grail__' && TOWN_BUILDINGS[r]) {
                  const jumpTip = i18nT('town.req.jumpTip', '点击定位前置建筑【{name}】并高亮 3D 地块').replace('{name}', nm);
                  return `<button type="button" class="trc-pill is-miss is-jumpable" data-jump-prereq="${r}" title="${jumpTip}" aria-label="${jumpTip}">${nm} 🔒 ↗</button>`;
                }
                return `<span class="trc-pill ${ok ? 'is-met' : 'is-miss'}">${nm} ${ok ? '✓' : '🔒'}</span>`;
              }).join('')}</div>`
            : '';
          const impactLbl = i18nT(`town.impact.${b.id}`, '');
          const impactTagHtml = impactLbl
            ? `<span class="tbld-impact-tag is-${BLD_IMPACT_TONE[b.id] || 'gold'}" data-impact-bld="${b.id}">✦ ${impactLbl}</span>`
            : '';
          const lackMats = !canAfford && !missingReq.length && ((b.cost.wood || 0) > (state.res.wood || 0) || (b.cost.ore || 0) > (state.res.ore || 0));
          const goMktBtn = (!built && lackMats && bld.marketplace && (state.res.gold || 0) >= 400)
            ? `<button type="button" data-go-market="1" class="btn-sm" title="${en ? 'Go to Marketplace to auto-balance missing materials' : '前往皇家市场一键配平所缺建材'}" aria-label="${en ? 'Go to Marketplace to balance materials' : '前往皇家市场配平建材'}">${en ? '⚖ Balance' : '⚖ 配平'}</button>`
            : '';
          const statusRibbon = built
            ? `<span class="castle-built-ribbon">✔ ${i18nT('castle.built', '已建成')}</span>`
            : (isRec
                ? `<span class="castle-rec-ribbon">✦ ${i18nT('castle.rec', '军师推荐')}</span>`
                : (buildableNow ? `<span class="castle-ready-pill">✦ ${i18nT('castle.ready', '可立即建造')}</span>` : ''));
          const costHtml = built
            ? `<div class="castle-active-tag">✦ ${i18nT('castle.activeBonus', '已生效 · 王国增益开启')}</div>`
            : (Object.values(b.cost).some(v => v > 0)
                ? renderCostPills(b.cost)
                : `<div class="castle-cost-pills"><span class="castle-cost-pill ${state.grailFound ? 'is-afford' : 'is-short'}">👑 ${en ? 'Free (Grail Required)' : '免费（需圣杯）'}</span></div>`);
          const medCls = built ? 'is-built' : (isRec ? 'is-rec' : (buildableNow ? 'is-ready' : ''));
          const isFocusActive = activeFocusBuildingId === b.id;
          const focusBtn = (helpers.townScene || helpers.onFocusBuilding)
            ? `<button type="button" class="town-focus-btn ${isFocusActive ? 'is-active' : ''}" data-focus-bld="${b.id}" aria-pressed="${isFocusActive ? 'true' : 'false'}" title="${i18nT('town.focusTip', '聚焦 3D 镜头近距离欣赏此建筑')}" aria-label="${en ? `Focus camera on ${buildingName(b.id, b.name)}` : `聚焦镜头查看${b.name}`}">👁 <span>${isFocusActive ? i18nT('town.focusActive', '已聚焦') : i18nT('town.focusBtn', '聚焦')}</span></button>`
            : '';
          return `<div class="card castle-bld-card ${built ? 'card-built' : ''} ${buildableNow ? 'is-buildable' : ''} ${isRec ? 'is-recommended' : ''} ${focusedBuildingId === b.id ? 'is-focused-pulse' : ''}" data-build-card="${b.id}" ${isRec ? 'data-rec-bld="1"' : ''}>
            <div>
              <div class="castle-bld-head">
                <span class="castle-bld-medallion ${medCls}">${icon(b.icon, 20)}</span>
                <div class="castle-bld-meta">
                  <div class="card-title"><span>${buildingName(b.id, b.name)}</span>${focusBtn}</div>
                  <div class="castle-bld-badges">${statusRibbon}${impactTagHtml}</div>
                </div>
              </div>
              <div class="card-stats">${buildingDesc(b.id, b.desc)}</div>
              ${reqChainHtml}
            </div>
            <div>
              ${costHtml}
              <div class="card-btns">
                ${(() => {
                  const bldTip = buildActionReason(b, built, missingReq, canAfford);
                  if (built) {
                    return `<button type="button" disabled title="${bldTip}" aria-label="${bldTip}">${i18nT('castle.doneBtn', '已竣工')}</button>`;
                  }
                  if (buildableNow) {
                    return `${goMktBtn}<button type="button" data-build="${b.id}" class="${takePrimary(true) || 'btn-gold btn-sm'}" title="${bldTip}" aria-label="${bldTip}">${i18nT('castle.buildBtn', '建造')}</button>`;
                  }
                  if (b.id === 'grail_shrine') {
                    return `${goMktBtn}<button type="button" data-build="${b.id}" disabled title="${bldTip}" aria-label="${bldTip}">${i18nT('castle.buildBtn', '建造')}</button>`;
                  }
                  const qIdx = buildQueue.indexOf(b.id);
                  if (qIdx >= 0) {
                    const rmTip = i18nT('town.queue.rmTip', '将【{name}】移出建造队列（连同依赖项）').replace('{name}', buildingName(b.id, b.name));
                    return `${goMktBtn}<button type="button" class="btn-sm bq-queued-btn" data-queue-remove="${b.id}" title="${escHtmlUi(rmTip)}" aria-label="${escHtmlUi(rmTip)}">${i18nT('town.queue.queuedAt', '已排 #{n} ×').replace('{n}', String(qIdx + 1))}</button>`;
                  }
                  const addRes = resolveBuildQueueAddition(state, b.id);
                  const addNames = addRes.added.map(aid => queueItemDisplayName(aid, en)).join(' → ');
                  const addTip = addRes.ok
                    ? (addRes.added.length > 1
                        ? i18nT('town.queue.addChainTip', '将自动按序排入前置：{chain}').replace('{chain}', addNames)
                        : i18nT('town.queue.addTip', '将【{name}】排入建造队列，破晓资源达标自动建成').replace('{name}', buildingName(b.id, b.name)))
                    : (addRes.reason === 'full'
                        ? i18nT('town.queue.fullTip', '建造队列容量不足（需 {need} 格，剩 {free} 格）').replace('{need}', String(addRes.needSlots)).replace('{free}', String(addRes.freeSlots))
                        : bldTip);
                  return `${goMktBtn}<button type="button" class="btn-sm bq-add-btn" data-queue-add="${b.id}" ${addRes.ok ? '' : 'disabled'} title="${escHtmlUi(addTip)}" aria-label="${escHtmlUi(addTip)}">${i18nT('town.queue.add', '+ 排入队列')}</button>`;
                })()}
              </div>
            </div>
          </div>`;
        };

        const wings = [
          { key: 'civic',     title: i18nT('town.wing.civic', '🏛 政务与城防'),     ids: ['city_hall', 'capitol', 'citadel', 'castle_keep'] },
          { key: 'arcane',    title: i18nT('town.wing.arcane', '🔮 魔法与奇观'),    ids: ['mage_guild_2', 'mage_guild_3', 'grail_shrine'] },
          { key: 'logistics', title: i18nT('town.wing.logistics', '⚒ 军需与后勤'), ids: ['tavern', 'marketplace', 'blacksmith', 'stables_town'] },
        ];
        const wingsHtml = wings.map(w => {
          const defs = w.ids.map(id => TOWN_BUILDINGS[id]).filter(Boolean);
          const doneInWing = defs.filter(b => !!bld[b.id]).length;
          return `
            <section class="town-wing-sec" data-wing="${w.key}">
              <div class="town-wing-head">
                <span class="town-wing-title">${w.title}</span>
                <span class="town-wing-cnt ${doneInWing === defs.length ? 'is-full' : ''}">${doneInWing}/${defs.length}</span>
              </div>
              <div class="cards-wide">${defs.map(renderBuildCard).join('')}</div>
            </section>`;
        }).join('');

        bodyHtml = advisorBarHtml + wingsHtml;
      } else if (activeTab === 'tavern') {
        if (!bld.tavern) {
          bodyHtml = `<div class="barracks">
            <span>${en ? 'Tavern not built yet. Construct [Heroes Tavern] in Town Hall to recruit up to 3 heroes!' : '酒馆尚未建造。前往「城镇建设」修建【英雄酒馆】后即可招募最多 3 名英雄分头探险！'}</span>
            <button type="button" id="btn-go-build-tavern" class="btn-gold" aria-label="${en ? 'Go to Town Hall to construct Heroes Tavern' : '前往城镇建设修建英雄酒馆'}">${en ? 'Go to Town Hall' : '前往建设'}</button>
          </div>`;
        } else {
          const curCount = state.heroes?.length || 1;
          const hiredIds = new Set((state.heroes || []).map(h => h.id));
          const rumors = helpers.getRumors ? helpers.getRumors() : [];
          const curRumor = rumors.length ? rumors[rumorIdx % rumors.length] : '';
          const rumorHtml = curRumor ? `
            <div id="tavern-rumor-box" class="tavern-rumor-quote">
              <div class="tavern-rumor-main">
                <div class="tavern-rumor-kicker">🍺 ${en ? 'Tavern Rumors · Bard Intelligence' : '酒馆情报传闻 · 吟游诗人密报'}</div>
                <blockquote class="tavern-rumor-text">“${localizeRuntimeText(curRumor)}”</blockquote>
              </div>
              ${rumors.length > 1 ? `<button id="btn-tavern-rumor" class="btn-gold btn-sm" type="button" style="flex-shrink:0" aria-label="${en ? 'Show another Tavern rumor' : '换一条酒馆情报'}">🎲 ${en ? 'Another' : '换一条'}</button>` : ''}
            </div>` : '';
          bodyHtml = `${rumorHtml}<div class="modal-army">${en ? `Active Heroes: ${curCount} / 3 (Press Tab to switch hero)` : `当前已招募英雄：${curCount} / 3（切换英雄快捷键 Tab）`}</div>
            <div class="cards-wide">` + TAVERN_HEROES.map(th => {
            const hired = hiredIds.has(th.id);
            const cls = HERO_CLASSES[th.classId];
            const ti = tavernHeroCodexInfo(th);
            const goldDeficit = Math.max(0, th.cost - (state.res.gold || 0));
            const rosterFull = !hired && curCount >= 3;
            const can = !hired && !rosterFull && goldDeficit === 0;
            const armyChips = th.army.map(a => `<span class="tavern-unit-chip">${unitBadge(a.type, 16)}${unitName(a.type, UNITS[a.type].name)}<b>×${a.count}</b></span>`).join('');
            const statusPill = hired
              ? `<span class="castle-stock-pill is-ready">${i18nT('tavern.hired', '✔ 已在麾下')}</span>`
              : rosterFull
                ? `<span class="castle-stock-pill is-full">${i18nT('tavern.full', '英雄满编 3/3')}</span>`
                : goldDeficit === 0
                  ? `<span class="castle-stock-pill is-ready">${i18nT('tavern.ready', '可立即招募')}</span>`
                  : `<span class="castle-stock-pill is-short">${i18nT('tavern.needGold', '还差 {n} 金').replace('{n}', String(goldDeficit))}</span>`;
            const heroDisp = heroShortName(th);
            const specDisp = en ? (ti.specialty || i18nT('clsdesc.' + th.classId, '')) : th.specialty;
            const hireAria = hired
              ? (en ? `${heroDisp} already hired` : `${heroDisp}已在麾下`)
              : rosterFull
                ? (en ? `Cannot hire ${heroDisp}: Hero roster full (3/3)` : `无法招募${heroDisp}：英雄已达 3/3 上限`)
                : goldDeficit > 0
                  ? (en ? `Cannot hire ${heroDisp}: need ${goldDeficit} more Gold` : `无法招募${heroDisp}：还差 ${goldDeficit} 金`)
                  : (en ? `Recruit ${heroDisp} for ${th.cost} Gold` : `花费 ${th.cost} 金招募${heroDisp}`);
            const clsIco = ({ paladin: 'shield', archmage: 'book', ranger: 'bow', warlord: 'sword' }[th.classId]) || 'hero';
            const startPwr = evalArmyPower(th.army || []);
            const baseAtk = 2 + (cls?.bonus?.atk || 0) + (th.bonusAtk || 0);
            const baseDef = 2 + (cls?.bonus?.def || 0) + (th.bonusDef || 0);
            const baseMp = 10 + (cls?.bonus?.mp || 0) + (th.bonusMp || 0);
            return `<div class="card tavern-hero-card ${hired ? 'card-built' : (can ? 'is-affordable' : 'is-unaffordable')}">
              <div class="tavern-hero-top">
                <span class="tavern-portrait-frame">${heroPortrait(th.classId, 44)}</span>
                <div class="tavern-hero-meta">
                  <div class="card-title" style="margin-bottom:2px">${heroDisp}</div>
                  <div class="tavern-meta-badges">
                    <span class="tavern-cls-pill is-${th.classId}">${icon(clsIco, 11)} ${i18nT('clstag.' + th.classId, cls?.title || '')}</span>
                    ${statusPill}
                  </div>
                  <div class="tavern-stat-chips">
                    <span>⚔ ${baseAtk}</span><span>🛡 ${baseDef}</span><span>✨ ${baseMp}</span>
                    <span class="tsc-pwr">${i18nT('town.tav.power', '初始军力')} <b>${startPwr}</b></span>
                  </div>
                </div>
              </div>
              ${specDisp ? `<div class="tavern-spec-badge is-rich"><span class="tsb-tag">${icon('star', 11)} ${i18nT('town.tav.spec', '个人专长')}</span><span>${specDisp}</span></div>` : ''}
              <div class="tavern-army-row">${armyChips}</div>
              <div class="tavern-hero-foot">
                <div class="castle-cost-pills" style="margin:0">${hired ? `<span class="castle-cost-pill is-afford">✔ ${en ? 'Recruited' : '已在麾下'}</span>` : `<span class="castle-cost-pill ${goldDeficit === 0 ? 'is-afford' : 'is-short'}">${icon('gold', 12)} <b>${th.cost}</b> ${resName('gold', '金币')}</span>`}</div>
                <div class="card-btns" style="margin:0">
                  <button type="button" data-hire="${th.id}" class="${takePrimary(can)}" ${can ? '' : 'disabled'} title="${hireAria}" aria-label="${hireAria}">${hired ? (en ? 'Hired' : '已招募') : (rosterFull ? (en ? 'Roster Full' : '已达上限') : (en ? '⚔ Recruit' : '⚔ 招募出征'))}</button>
                </div>
              </div>
            </div>`;
          }).join('') + `</div>`;
        }
      } else if (activeTab === 'market') {
        const capMkt = Math.min(2, state.capturedCastles || 0);
        const buyRate = 350 - capMkt * 50;   // 1座城堡=350金/2材，光复要塞降至 300 / 250 金！
        const sellRate = 300 + capMkt * 60;  // 1座城堡=300金/3材，光复要塞升至 360 / 420 金！
        const nextBldId = buildQueue.length > 0
          ? buildQueue[0]
          : (classBuildPrio.find(isBuildPrioItemReady) || null);
        const nextBld = nextBldId === 'barracks'
          ? getQueueItemMeta('barracks')
          : (nextBldId ? TOWN_BUILDINGS[nextBldId] : null);
        const nextBldName = nextBld ? (nextBld.isBarracks ? queueItemDisplayName('barracks', en) : buildingName(nextBld.id, nextBld.name)) : '';
        const needW = nextBld ? Math.max(0, (nextBld.cost.wood || 0) - state.res.wood) : 0;
        const needO = nextBld ? Math.max(0, (nextBld.cost.ore || 0) - state.res.ore) : 0;
        const wPacks = Math.ceil(needW / 2), oPacks = Math.ceil(needO / 2);
        const autoGold = (wPacks + oPacks) * buyRate;
        const autoBalHtml = (bld.marketplace && nextBld && (needW > 0 || needO > 0))
          ? `<div class="barracks mkt-autobal-bar is-spotlight">
               <div class="mkt-ab-info">
                 <div class="mkt-ab-head"><span class="castle-rec-ribbon">${i18nT('town.mkt.targetTag', '⚡ 军师目标建筑缺口配平')}</span><b>${icon(nextBld.icon, 14)} ${nextBldName}</b></div>
                 <div class="mkt-ab-sub">${en
                   ? `Missing ${needW ? `${needW} Wood ` : ''}${needO ? `${needO} Ore` : ''} → Buy ${wPacks ? `+${wPacks * 2} Wood ` : ''}${oPacks ? `+${oPacks * 2} Ore` : ''} for <b>${autoGold} Gold</b>`
                   : `缺口 ${needW ? `木材 ${needW} ` : ''}${needO ? `矿石 ${needO}` : ''} → 一键采购 ${wPacks ? `+${wPacks * 2}木 ` : ''}${oPacks ? `+${oPacks * 2}矿` : ''}（共耗 <b>${autoGold} 金</b>）`}</div>
               </div>
               <button type="button" id="btn-market-autobal" class="btn-gold${takePrimary(state.res.gold >= autoGold) ? ' btn-primary' : ''} btn-sm" ${state.res.gold >= autoGold ? '' : 'disabled'} title="${state.res.gold >= autoGold ? (en ? `Auto-balance materials for ${nextBldName} (${autoGold} Gold)` : `为${nextBldName}一键补齐建材（${autoGold} 金）`) : (en ? `Cannot auto-balance: Missing Gold ${autoGold - Math.floor(state.res.gold || 0)}` : `无法配平建材：还差 金币${autoGold - Math.floor(state.res.gold || 0)}`)}" aria-label="${state.res.gold >= autoGold ? (en ? `Auto-balance materials for ${nextBldName} (${autoGold} Gold)` : `为${nextBldName}一键补齐建材 (${autoGold} 金)`) : (en ? `Cannot auto-balance: Missing Gold ${autoGold - Math.floor(state.res.gold || 0)}` : `无法配平建材：还差 金币${autoGold - Math.floor(state.res.gold || 0)}`)}">⚡ ${en ? 'Auto-Balance' : '一键补齐建材'}</button>
             </div>`
          : ((bld.marketplace && nextBld)
              ? `<div class="barracks done mkt-autobal-bar">
                   <span>✦ ${en ? `Materials ready for [${nextBldName}]!` : `【${nextBldName}】所需木矿已齐备！`}</span>
                   <button type="button" data-go-build="1" class="btn-gold btn-sm">${i18nT('town.mkt.readyGo', '✦ 建材已齐 · 前往建造')}</button>
                 </div>`
              : '');
        const marketSection = bld.marketplace ? `
          ${autoBalHtml}
          <div class="sec-title">${icon('gold', 14)} ${en ? 'Royal Resource Marketplace' : '王国资源市场'}${capMkt ? ` <small style="color:#4ade80">🏰 ${en ? `Multi-Castle Trade Rate (Buy ${buyRate}g / Sell ${sellRate}g)` : `多城商贸优待（购${buyRate}金 / 售${sellRate}金）`}</small>` : ''}</div>
          <div class="market-grid">
            <div class="card mkt-exchange-card is-buy">
              <div class="mkt-ex-head">
                <span class="mkt-jewel-pair">${icon('wood', 18)}${icon('ore', 18)}</span>
                <div>
                  <div class="card-title" style="margin:0">${en ? 'Buy Wood / Ore' : '购入木材 / 矿石'}</div>
                  <div class="mkt-rate-badge">${icon('gold', 12)} ${en ? `${buyRate} Gold ⇄ 2 Mats` : `${buyRate} 金 ⇄ 2 建材`}</div>
                </div>
              </div>
              <div class="card-stats" style="margin:5px 0 8px">${en ? `Purchase scarce materials instantly (${buyRate} Gold = 2 units)` : `用国库金币即时采购紧缺建材（${buyRate} 金币 = 2 单位）`}</div>
              <div class="card-btns mkt-trade-btns">
                ${(() => {
                  const buyTrades = [
                    ['buy_wood', 'wood', 2, buyRate],
                    ['buy_wood_bulk', 'wood', 6, buyRate * 3],
                    ['buy_ore', 'ore', 2, buyRate],
                    ['buy_ore_bulk', 'ore', 6, buyRate * 3],
                  ];
                  return buyTrades.map(([act, rk, qty, gCost]) => {
                    const ok = (state.res.gold || 0) >= gCost;
                    const missG = Math.max(0, gCost - Math.floor(state.res.gold || 0));
                    const rDisp = resName(rk, RES_NAME[rk]);
                    const tip = ok
                      ? (en ? `Spend ${gCost} Gold to buy ${qty} ${rDisp}` : `消耗 ${gCost} 金币购入 ${qty} ${rDisp}`)
                      : (en ? `Cannot buy ${qty} ${rDisp}: Missing Gold ${missG}` : `无法购入 ${qty} ${rDisp}：还差 金币${missG}`);
                    const lbl = en ? `${gCost}g → ${qty} ${rDisp}` : `${gCost}金 → ${qty}${rk === 'wood' ? '木' : '矿'}`;
                    return `<button type="button" data-trade="${act}" ${ok ? '' : 'disabled'} title="${tip}" aria-label="${tip}">${icon(rk, 12)} ${lbl}</button>`;
                  }).join('');
                })()}
              </div>
            </div>
            <div class="card mkt-exchange-card is-sell">
              <div class="mkt-ex-head">
                <span class="mkt-jewel-pair">${icon('gold', 18)}</span>
                <div>
                  <div class="card-title" style="margin:0">${en ? 'Sell Surplus Materials' : '出售富余资源'}</div>
                  <div class="mkt-rate-badge">${en ? `3 Mats ⇄ ` : `3 建材 ⇄ `}${icon('gold', 12)} ${en ? `${sellRate} Gold` : `${sellRate} 金`}</div>
                </div>
              </div>
              <div class="card-stats" style="margin:5px 0 8px">${en ? `Convert surplus Wood or Ore into Gold (3 units = ${sellRate} Gold)` : `将多余木材或矿石变现招募部队（3 单位 = ${sellRate} 金币）`}</div>
              <div class="card-btns mkt-trade-btns">
                ${(() => {
                  const sellTrades = [
                    ['sell_wood', 'wood', 3, sellRate],
                    ['sell_wood_bulk', 'wood', 9, sellRate * 3],
                    ['sell_ore', 'ore', 3, sellRate],
                    ['sell_ore_bulk', 'ore', 9, sellRate * 3],
                  ];
                  return sellTrades.map(([act, rk, qty, gGain]) => {
                    const ok = (state.res[rk] || 0) >= qty;
                    const missM = Math.max(0, qty - Math.floor(state.res[rk] || 0));
                    const rDisp = resName(rk, RES_NAME[rk]);
                    const tip = ok
                      ? (en ? `Sell ${qty} ${rDisp} for ${gGain} Gold` : `出售 ${qty} ${rDisp}换取 ${gGain} 金币`)
                      : (en ? `Cannot sell ${qty} ${rDisp}: Missing ${rDisp} ${missM}` : `无法出售 ${qty} ${rDisp}：还差 ${rDisp}${missM}`);
                    const lbl = en ? `${qty} ${rDisp} → ${gGain}g` : `${qty}${rk === 'wood' ? '木' : '矿'} → ${gGain}金`;
                    return `<button type="button" data-trade="${act}" ${ok ? '' : 'disabled'} title="${tip}" aria-label="${tip}">${lbl}</button>`;
                  }).join('');
                })()}
              </div>
            </div>
          </div>` : `<div class="barracks"><span>${en ? 'Royal Marketplace not built yet. Construct it in Town Hall to trade resources and unlock the Relic Merchant.' : '尚未修建【王国市场】，建成后可自由兑换金币、木材与矿石并开放皇家宝物商行。'}</span><button type="button" data-go-build="1" class="btn-gold btn-sm" aria-label="${en ? 'Go to Town Hall to construct Marketplace' : '前往城镇建设修建王国市场'}">${en ? 'Go to Town Hall' : '前往建设'}</button></div>`;

        const wmIconMap = { ballista: 'bow', tent: 'shield', ammo_cart: 'ore' };
        const smithSection = bld.blacksmith ? `
          <div class="sec-title">${icon('fire', 14)} ${en ? 'Royal Blacksmith · War Machines & Relic Forge' : '皇家铁匠铺 · 战争器械与锻炉'}</div>
          <div class="cards-wide">` + Object.values(WAR_MACHINES).map(m => {
            const owned = !!wm[m.id];
            const can = !owned && Object.entries(m.cost).every(([k, v]) => (state.res[k] || 0) >= v);
            const wmDisp = warMachineName(m.id, m.name);
            return `<div class="card forge-wm-card ${owned ? 'card-built is-owned' : (can ? '' : 'is-unaffordable')}">
              <div>
                <div class="forge-wm-head">
                  <span class="forge-wm-orb">${icon(wmIconMap[m.id] || 'sword', 17)}</span>
                  <div class="forge-wm-meta">
                    <div class="card-title" style="margin:0">${wmDisp}</div>
                    ${owned ? `<span class="forge-active-badge">✔ ${en ? 'Equipped · Army-Wide' : '已装备 · 全军生效'}</span>` : `<span class="forge-slot-badge">⚒ ${en ? 'War Machine' : '战争器械'}</span>`}
                  </div>
                </div>
                <div class="card-stats" style="margin-top:6px">${warMachineDesc(m.id, m.desc)}</div>
              </div>
              <div class="forge-wm-foot">
                <div class="card-cost" style="margin:0">${owned ? (en ? 'Active for All' : '全军通用') : renderCostPills(m.cost)}</div>
                ${(() => {
                  const wmShort = (!owned && !can) ? formatCostShortfall(m.cost) : '';
                  const wmTip = owned
                    ? (en ? `${wmDisp} is already equipped army-wide` : `${wmDisp}已装备全军生效`)
                    : (!can && wmShort
                        ? (en ? `Cannot forge ${wmDisp}: Missing ${wmShort}` : `无法锻造${wmDisp}：还差 ${wmShort}`)
                        : (en ? `Forge ${wmDisp} (${formatCostInline(m.cost)})` : `锻造购置${wmDisp}（${formatCostInline(m.cost)}）`));
                  return `<div class="card-btns" style="margin:0"><button type="button" data-wm="${m.id}" class="${takePrimary(can)}" ${can ? '' : 'disabled'} title="${wmTip}" aria-label="${wmTip}">${owned ? (en ? 'Owned' : '已购置') : (en ? '⚒ Forge' : '⚒ 锻造购置')}</button></div>`;
                })()}
              </div>
            </div>`;
          }).join('') + `</div>
          <div class="forge-hearth-box">
            <div class="forge-hearth-info">
              <div class="forge-hearth-title">${icon('fire', 17)} <b>${en ? 'Royal Relic Forge' : '皇家神器锻造炉'}</b> <span class="forge-hearth-pill">${en ? 'Rare / Epic / Legendary' : '稀有 / 史诗 / 传说'}</span></div>
              <div class="forge-hearth-desc">${en ? 'Smelt surplus materials to forge 1 unowned high-tier relic and equip it immediately!' : '熔铸多余建材锻造 1 件当前英雄尚未拥有的高阶传奇神器，出炉即刻装备！'}</div>
              <div class="forge-cost-pills">
                <span class="castle-cost-pill ${state.res.gold >= 2000 ? 'is-afford' : 'is-short'}">${icon('gold', 12)} 2000 ${resName('gold', '金币')}</span>
                <span class="castle-cost-pill ${state.res.wood >= 6 ? 'is-afford' : 'is-short'}">${icon('wood', 12)} 6 ${resName('wood', '木材')}</span>
                <span class="castle-cost-pill ${state.res.ore >= 6 ? 'is-afford' : 'is-short'}">${icon('ore', 12)} 6 ${resName('ore', '矿石')}</span>
              </div>
            </div>
            ${(() => {
              const forgeCost = { gold: 2000, wood: 6, ore: 6 };
              const canForge = state.res.gold >= 2000 && state.res.wood >= 6 && state.res.ore >= 6;
              const forgeShort = !canForge ? formatCostShortfall(forgeCost) : '';
              const forgeTip = !canForge && forgeShort
                ? (en ? `Cannot forge Relic: Missing ${forgeShort}` : `无法锻造上古神器：还差 ${forgeShort}`)
                : (en ? 'Forge 1 unowned high-tier relic for 2000 Gold, 6 Wood, and 6 Ore' : '消耗 2000 金币、6 木材与 6 矿石锻造 1 件上古神器');
              return `<button type="button" id="btn-forge-relic" class="btn-gold${takePrimary(canForge) ? ' btn-primary' : ''} forge-go-btn" ${canForge ? '' : 'disabled'} title="${forgeTip}" aria-label="${forgeTip}">🔥 ${en ? 'Forge Relic' : '锻造上古神器'}</button>`;
            })()}
          </div>` : `<div class="barracks"><span>${en ? 'Royal Blacksmith not built yet. Construct it to acquire Ballista, First Aid Tent, Ammo Cart, and the Relic Forge.' : '尚未修建【皇家铁匠铺】，建成后可购置重型弩车、急救帐篷与军需弹药车，并开启神器锻造炉。'}</span><button type="button" data-go-build="1" class="btn-gold btn-sm" aria-label="${en ? 'Go to Town Hall to construct Blacksmith' : '前往城镇建设修建皇家铁匠铺'}">${en ? 'Go to Town Hall' : '前往建设'}</button></div>`;

        const ART_PRICE = { common: 900, rare: 1800, epic: 3200, legendary: 4800 };
        const mStock = state.marketArtifacts || ['ring_haste', 'crown_kings', 'dragon_blade'];
        const restockUsed = state._marketRerollDay === state.day;
        const restockMissG = Math.max(0, 500 - Math.floor(state.res.gold || 0));
        const restockTip = restockUsed
          ? (en ? 'Relic Merchant already restocked today (available again tomorrow)' : '今日已刷新过宝物货品，明日破晓可再次委托商队')
          : (restockMissG > 0
              ? (en ? `Cannot restock Merchant: Missing Gold ${restockMissG}` : `无法刷新宝物商行：还差 金币${restockMissG}`)
              : (en ? 'Spend 500 Gold to refresh merchant stock once per day' : '花费 500 金币委托商队立刻换一批全新未售宝物（每日限一次）'));
        const artMerchantSection = bld.marketplace ? `
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:10px 0 6px">
            <div class="sec-title" style="margin:0">${en ? 'Royal Relic Merchant (Weekly Stock · Complete Legendary Sets!)' : '皇家宝物商行（每周刷新货品 · 凑齐传奇套装！）'}</div>
            <button type="button" id="btn-market-restock" class="btn-gold btn-sm" ${(!restockUsed && restockMissG === 0) ? '' : 'disabled'} title="${restockTip}" aria-label="${restockTip}">🔄 ${en ? 'Restock' : '刷新货品'} (${restockUsed ? (en ? 'Used Today' : '今日已刷') : (en ? '500g' : '500金')})</button>
          </div>
          <div class="cards-wide">` + mStock.map((ak, idx) => {
            const a = ARTIFACTS_FULL[ak];
            if (!a) return '';
            const price = ART_PRICE[a.rarity] || 1800;
            const sold = state.marketSold && state.marketSold[idx];
            const can = !sold && state.res.gold >= price;
            const setSt = getArtifactSetStatus(ak, state);
            const completesSet = !sold && setSt.mode === 'completes';
            const setNm = setSt.setKey ? artifactSetName(setSt.setKey, setSt.setDef.name) : '';
            const setTag = setNm
              ? (sold
                  ? `<div class="card-trait">★ ${setNm}</div>`
                  : (setSt.mode === 'completes'
                      ? `<div class="card-trait" style="color:#e879f9;font-weight:700">✦ ${en ? `Completes [${setNm}] (${setSt.eqCnt + 1}/${setSt.need})!` : `购入即凑齐【${setNm}】(${setSt.eqCnt + 1}/${setSt.need})！`}</div>`
                      : (setSt.mode === 'in_kingdom'
                          ? `<div class="card-trait" style="color:#c084fc">★ ${en ? `[${setNm}] (1/${setSt.need} ${i18nT('hero.set.inKingdom', 'in Stash/Ally · Press H')})` : `【${setNm}】(1/${setSt.need} ${i18nT('hero.set.inKingdom', '在行囊/副将 · 按 H 凑齐')})`}</div>`
                          : (setSt.mode === 'active'
                              ? `<div class="card-trait" style="color:#4ade80">✦ ${en ? `[${setNm}] (${setSt.eqCnt}/${setSt.need} ${i18nT('hero.set.activeShort', 'Active')})` : `【${setNm}】(${setSt.eqCnt}/${setSt.need} ${i18nT('hero.set.activeShort', '已激活')})`}</div>`
                              : `<div class="card-trait">★ ${en ? `[${setNm}] (${setSt.eqCnt}/${setSt.need})` : `【${setNm}】(${setSt.eqCnt}/${setSt.need})`}</div>`))))
              : '';
            const synStyle = completesSet ? 'style="border-color:#c084fc;box-shadow:0 0 14px rgba(192,132,252,.28)"' : '';
            const aDisp = artifactName(ak, a.name);
            const artMissG = Math.max(0, price - Math.floor(state.res.gold || 0));
            const artTip = sold
              ? (en ? `${aDisp} is sold out` : `${a.name}已售罄`)
              : (!can
                  ? (en ? `Cannot buy ${aDisp}: Missing Gold ${artMissG}` : `无法购入${a.name}：还差 金币${artMissG}`)
                  : (en ? `Buy & equip ${aDisp} (${price} Gold)` : `花费 ${price} 金购入并装备${a.name}`));
            return `<div class="card ${sold ? 'card-built' : (can ? '' : 'is-unaffordable')}" ${synStyle}>
              <div>
                <div class="card-title"><span class="dot" style="background:#${a.color.toString(16).padStart(6, '0')}"></span>${aDisp} <small>[${rarityLabel(a.rarity, RARITY_LABEL[a.rarity])}]</small></div>
                <div class="card-stats">${artifactDesc(ak, a.desc)}</div>${setTag}
              </div>
              <div>
                <div class="castle-cost-pills">${sold ? `<span class="castle-cost-pill is-afford">${en ? 'Sold Out' : '已售罄'}</span>` : `<span class="castle-cost-pill ${can ? 'is-afford' : 'is-short'}">${icon('gold', 12)} ${price} ${resName('gold', '金币')}</span>`}</div>
                <div class="card-btns"><button type="button" data-buy-art="${idx}" ${can ? '' : 'disabled'} title="${artTip}" aria-label="${artTip}">${sold ? (en ? 'Sold' : '已购') : (en ? 'Buy & Equip' : '购入装备')}</button></div>
              </div>
            </div>`;
          }).join('') + `</div>` + (((state.relicStash || []).length > 0 || (hero.artifacts || []).length > 0) ? `
          <div class="barracks" style="margin-top:6px">
            <span style="color:var(--gold)">${en ? 'Sell Spare Relics (50% Refund):' : '回收闲置宝物（50% 折现）：'}</span>
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              ${(state.relicStash || []).map((ak, si) => {
                const a = ARTIFACTS_FULL[ak];
                const aDisp = artifactName(ak, a?.name || ak);
                const val = Math.round((ART_PRICE[a?.rarity] || 900) * 0.5);
                const stashTag = i18nT('market.sellStashTag', '行囊');
                const tip = en ? `Sell [${stashTag}] ${aDisp} for ${val} Gold` : `出售[${stashTag}] ${a?.name || ak} 换取 ${val} 金币`;
                return `<button type="button" class="btn-gold btn-sm" data-sell-stash="${si}" data-sell-key="${escHtmlUi(ak)}" title="${escHtmlUi(tip)}" aria-label="${escHtmlUi(tip)}"><span class="sell-stash-tag">[${stashTag}]</span> ${en ? `Sell ${aDisp} (+${val}g)` : `售 ${a?.name || ak} (+${val}金)`}</button>`;
              }).join('')}
              ${(hero.artifacts || []).map((ak, ai) => {
                const a = ARTIFACTS_FULL[ak];
                const aDisp = artifactName(ak, a?.name || ak);
                const val = Math.round((ART_PRICE[a?.rarity] || 900) * 0.5);
                const breaks = wouldSellingEquippedBreakSet(hero, ak);
                const breakLbl = i18nT('market.breaksSet', '拆套');
                const tip = en
                  ? `Sell ${aDisp} for ${val} Gold${breaks ? ' (Warning: Breaks Set!)' : ''}`
                  : `出售 ${a?.name || ak} 换取 ${val} 金币${breaks ? '（警告：将拆散套装！）' : ''}`;
                return `<button type="button" class="btn-gold btn-sm${breaks ? ' is-breaks-set' : ''}" data-sell-art="${ai}" title="${escHtmlUi(tip)}" aria-label="${escHtmlUi(tip)}">${en ? `Sell ${aDisp} (+${val}g)` : `售 ${a?.name || ak} (+${val}金)`}${breaks ? ` <span class="sell-break-warn">⚠${breakLbl}</span>` : ''}</button>`;
              }).join('')}
            </div>
          </div>` : '') : '';

        bodyHtml = marketSection + smithSection + artMerchantSection;
      } else if (activeTab === 'mage') {
        const mageLv = bld.mage_guild_3 ? 3 : (bld.mage_guild_2 ? 2 : 1);
        const mpBonus = (bld.mage_guild_2 ? 3 : 0) + (bld.mage_guild_3 ? 4 : 0);
        const spBonusPct = bld.mage_guild_3 ? 15 : 0;
        const nextMageId = !bld.mage_guild_2 ? 'mage_guild_2' : (!bld.mage_guild_3 ? 'mage_guild_3' : null);
        const nextMageDef = nextMageId ? TOWN_BUILDINGS[nextMageId] : null;
        const canUpMage = !!(nextMageDef && Object.entries(nextMageDef.cost).every(([k, v]) => (state.res[k] || 0) >= v));
        const mageUpTip = nextMageDef ? buildActionReason(nextMageDef, false, [], canUpMage) : '';
        const upMageHtml = nextMageDef
          ? `<div class="mage-upgrade-bar">
              <div class="mage-up-meta">
                <b>${buildingName(nextMageDef.id, nextMageDef.name)}</b>
                ${renderCostPills(nextMageDef.cost)}
              </div>
              <button type="button" data-build="${nextMageDef.id}" class="btn-gold btn-sm${takePrimary(canUpMage) ? ' btn-primary' : ''}" ${canUpMage ? '' : 'disabled'} title="${mageUpTip}" aria-label="${mageUpTip}">${nextMageId === 'mage_guild_2' ? i18nT('town.mage.up2', '✦ 升级魔法塔 II') : i18nT('town.mage.up3', '✦ 升级魔法塔 III')}</button>
            </div>`
          : `<div class="mage-maxed-banner">${i18nT('town.mage.maxed', '👑 魔法高塔 III 级圆满 · 全系奥术与终极禁咒已开放研习')}</div>`;

        const renderSpellShrineTier = (tierNum, heading) => {
          const unlocked = mageLv >= tierNum;
          const combatItems = Object.entries(SPELLS)
            .filter(([k]) => (SPELL_META[k]?.tier || 1) === tierNum)
            .map(([k, sp]) => ({
              id: k,
              name: spellName(k, sp.name),
              desc: spellDesc(k, sp.desc),
              cost: sp.cost,
              school: SPELL_META[k]?.school || 'air',
              isAdv: false,
            }));
          const advItems = Object.values(ADVENTURE_SPELLS)
            .filter(sp => (sp.tier || 1) === tierNum)
            .map(sp => ({
              id: sp.id,
              name: advSpellName(sp.id, sp.name),
              desc: advSpellDesc(sp.id, sp.desc),
              cost: sp.cost,
              school: sp.school || 'air',
              isAdv: true,
            }));
          const allItems = [...combatItems, ...advItems];
          return `
            <div class="mage-tier-sec ${unlocked ? 'is-unlocked' : 'is-locked'}">
              <div class="mage-tier-head">
                <span class="mage-tier-title">✦ ${heading}</span>
                <span class="mage-tier-pill ${unlocked ? 'is-unlocked' : 'is-locked'}">${unlocked ? i18nT('town.mage.unlocked', '✔ 已研习') : i18nT('town.mage.locked', '🔒 需升级魔法塔')}</span>
              </div>
              <div class="mage-spell-grid">
                ${allItems.map(it => {
                  const scLbl = schoolLabel(it.school, SCHOOL_NAME[it.school] || it.school);
                  return `<div class="mage-spell-card is-${it.school} ${unlocked ? 'is-unlocked' : 'is-locked'}">
                    <div class="msc-top">
                      <span class="msc-school is-${it.school}">${scLbl}</span>
                      <span class="msc-kind ${it.isAdv ? 'is-adv' : ''}">${it.isAdv ? i18nT('town.mage.advTag', '冒险') : i18nT('town.mage.combatTag', '战斗')}</span>
                      <span class="msc-cost">✨ ${it.cost} MP</span>
                    </div>
                    <div class="msc-name">${it.name}</div>
                    <div class="msc-desc">${it.desc}</div>
                  </div>`;
                }).join('')}
              </div>
            </div>`;
        };

        bodyHtml = `
          <div class="mage-guild-hero">
            <div class="mage-stats-row">
              <div class="mage-stat-chip"><small>${i18nT('town.mage.lv', '当前等级')}</small><b>Lv.${mageLv} / 3</b></div>
              <div class="mage-stat-chip"><small>${i18nT('town.mage.mpBonus', '全英雄魔力上限')}</small><b>+${mpBonus} MP</b></div>
              <div class="mage-stat-chip"><small>${i18nT('town.mage.spBonus', '法术威力增幅')}</small><b>+${spBonusPct}%</b></div>
              <div class="mage-stat-chip"><small>${i18nT('town.mage.heroMp', '当前英雄魔力')}</small><b>${hero.mp}/${hero.mpMax}</b></div>
            </div>
            ${upMageHtml}
          </div>
          ${renderSpellShrineTier(1, i18nT('town.mage.tier1', '一阶奥术 · 基础法术与冒险魔法'))}
          ${renderSpellShrineTier(2, i18nT('town.mage.tier2', '二阶秘法 · 需魔法塔 II 级'))}
          ${renderSpellShrineTier(3, i18nT('town.mage.tier3', '三阶终极禁咒 · 需魔法塔 III 级'))}`;
      } else if (activeTab === 'garrison') {
        const gPower = evalArmyPower(garrison);
        const hPower = evalArmyPower(hero.army || []);
        const fortLv = bld.castle_keep ? 3 : (bld.citadel ? 2 : 1);
        const nextFortId = !bld.citadel ? 'citadel' : (!bld.castle_keep ? 'castle_keep' : null);
        const nextFortDef = nextFortId ? TOWN_BUILDINGS[nextFortId] : null;
        const canUpFort = !!(nextFortDef && Object.entries(nextFortDef.cost).every(([k, v]) => (state.res[k] || 0) >= v));
        const readyTag = gPower >= 800
          ? { cls: 'is-high', lbl: i18nT('town.siege.readyHigh', '坚如磐石') }
          : (gPower > 0
              ? { cls: 'is-mid', lbl: i18nT('town.siege.readyMid', '具备防卫') }
              : { cls: 'is-low', lbl: i18nT('town.siege.readyLow', '亟待驻防') });
        const fortBonusTxt = fortLv === 3
          ? i18nT('town.siege.bonus3', '双箭塔齐射 · 士气 +5% · +85%')
          : (fortLv === 2 ? i18nT('town.siege.bonus2', '护城河防线 · 产量 +35%') : i18nT('town.siege.bonus1', '基础城垣防御'));
        const fortDefBonusPwr = fortLv === 3 ? 420 : (fortLv === 2 ? 220 : 80);
        const effDefPower = gPower + fortDefBonusPwr;
        const realmThreatPwr = Number.isFinite(Number(state.enemyThreatPower)) && Number(state.enemyThreatPower) > 0
          ? Math.round(Number(state.enemyThreatPower))
          : Math.round((420 + Math.max(0, (Number(state.day) || 1) - 1) * 55) * (1 + Math.max(0, Number(state.capturedCastles) || 0) * 0.15));
        const defSharePct = Math.max(8, Math.min(92, Math.round((effDefPower / Math.max(1, effDefPower + realmThreatPwr)) * 100)));
        const threatVerdict = effDefPower >= realmThreatPwr * 1.15
          ? { cls: 'is-win', lbl: i18nT('town.threat.win', '🛡 压制来袭') }
          : (effDefPower >= realmThreatPwr * 0.78
              ? { cls: 'is-even', lbl: i18nT('town.threat.even', '⚔ 势均力敌') }
              : { cls: 'is-warn', lbl: i18nT('town.threat.warn', '⚠ 城防告急') });
        const threatCompareHtml = `
          <div id="town-threat-compare" class="town-threat-compare">
            <div class="ttc-head">
              <span class="ttc-title">⚖ ${i18nT('town.threat.title', '驻防 vs 来袭威胁对比')}</span>
              <span class="ttc-verdict ${threatVerdict.cls}">${threatVerdict.lbl}</span>
            </div>
            <div class="ttc-bar" aria-hidden="true"><div class="ttc-bar-def" style="width:${defSharePct}%"></div></div>
            <div class="ttc-nums">
              <span>${i18nT('town.threat.def', '城防总战力')} <b>${effDefPower}</b></span>
              <span>${i18nT('town.threat.foe', '预估来袭')} <b>${realmThreatPwr}</b></span>
            </div>
          </div>`;
        const fortUpTip = nextFortDef ? buildActionReason(nextFortDef, false, [], canUpFort) : '';
        const fortUpgradeHtml = nextFortDef
          ? `<div class="tsc-upgrade-bar">
              <div class="tsc-up-meta">
                <b>${buildingName(nextFortDef.id, nextFortDef.name)}</b>
                ${renderCostPills(nextFortDef.cost)}
              </div>
              <button type="button" data-build="${nextFortDef.id}" class="btn-gold btn-sm${takePrimary(canUpFort) ? ' btn-primary' : ''}" ${canUpFort ? '' : 'disabled'} title="${fortUpTip}" aria-label="${fortUpTip}">${nextFortId === 'citadel' ? i18nT('town.siege.upCitadel', '🏰 建造内城堡垒') : i18nT('town.siege.upKeep', '👑 升级皇家巨城')}</button>
            </div>`
          : `<div class="tsc-maxed">${i18nT('town.siege.maxed', '👑 终极雄城防线已圆满竣工 · 护城河与双箭塔严阵以待')}</div>`;
        const siegeReadinessHtml = `
          <div id="town-siege-readiness" class="town-siege-card">
            <div class="tsc-head">
              <span class="tsc-title">${i18nT('town.siege.title', '🛡 城防战备总览')}</span>
              <span class="tsc-ready-pill ${readyTag.cls}">${readyTag.lbl}</span>
            </div>
            <div class="tsc-stepper">
              <div class="tsc-step is-done"><span>1</span><b>${i18nT('town.siege.lv1', '木栅营寨')}</b></div>
              <div class="tsc-step-line ${fortLv >= 2 ? 'is-done' : ''}"></div>
              <div class="tsc-step ${fortLv >= 2 ? 'is-done' : ''}"><span>${fortLv >= 2 ? '✓' : '2'}</span><b>${i18nT('town.siege.lv2', '内城要塞 · +护城河')}</b></div>
              <div class="tsc-step-line ${fortLv >= 3 ? 'is-done' : ''}"></div>
              <div class="tsc-step ${fortLv >= 3 ? 'is-done' : ''}"><span>${fortLv >= 3 ? '✓' : '3'}</span><b>${i18nT('town.siege.lv3', '宏伟巨城 · +双箭塔')}</b></div>
            </div>
            <div class="tsc-metrics">
              <div class="tsc-metric"><small>${i18nT('town.siege.garPow', '驻防总战力')}</small><b>⚔ ${gPower}</b></div>
              <div class="tsc-metric"><small>${i18nT('town.siege.growth', '每周兵力倍率')}</small><b>×${growthMult.toFixed(2)}</b></div>
              <div class="tsc-metric is-wide"><small>${i18nT('town.siege.defBonus', '守城工事增益')}</small><b>${fortBonusTxt}</b></div>
            </div>
            ${threatCompareHtml}
            ${fortUpgradeHtml}
          </div>`;

        const caravanHtml = bld.stables_town
          ? `<div class="barracks done town-caravan-box">
              <div>
                <div class="town-caravan-title">${icon('move', 15)} <b>${i18nT('town.caravan.title', '皇家马厩 · 驻防驿车调度')}</b></div>
                <div class="town-caravan-desc">${i18nT('town.caravan.ready', '🐎 皇家马厩已竣工：全军英雄每日移动力 +2，骑士征募 -10%，驻防兵团可随时一键增援在阵英雄！')}</div>
              </div>
              ${garrison.length ? `<button type="button" class="btn-gold${takePrimary(true) ? ' btn-primary' : ''} btn-sm" data-g-take-all="1">↑ ${i18nT('town.dock.takeAll', '移入英雄')}</button>` : ''}
            </div>`
          : `<div class="barracks town-caravan-box">
              <span>${i18nT('town.caravan.locked', '尚未修建【皇家马厩】。建成后所有英雄每日移速 +2，骑士招募九折，并开启驿车远程补给！')}</span>
              <button type="button" data-go-build="1" class="btn-gold btn-sm">${en ? 'Go to Town Hall' : '前往建设'}</button>
            </div>`;
        bodyHtml = `
          ${siegeReadinessHtml}
          ${caravanHtml}
          <div class="castle-garrison-head">
            <div class="sec-title">${en ? 'Castle Garrison & Visiting Hero Roster' : '城防驻军与拜访英雄编队'}</div>
            <div class="castle-garrison-badges">
              <span class="army-power-pill">⚔ ${i18nT('army.power', '总战力')} <b>${hPower}</b></span>
              <span class="army-power-pill is-garrison">🏰 ${i18nT('army.garrisonPower', '驻防战力')} <b>${gPower}</b></span>
              <button type="button" class="btn-gold btn-sm" data-army-tidy="1" ${hero.army.length ? '' : 'disabled'}>✦ ${i18nT('hero.btn.tidy', '一键整编')}</button>
            </div>
          </div>
          <div class="barracks town-gar-transfer-box">
            <div class="town-gar-line">
              <span class="town-gar-lbl">${en ? 'Garrison:' : '城防驻军：'}</span>
              ${garrison.length ? garrison.map((g, gi) => {
                const gn = unitName(g.type, UNITS[g.type].name);
                return `<button type="button" class="btn-gold btn-sm" data-g-take="${gi}" title="${en ? 'Transfer to visiting hero' : '点击编入当前英雄'}">${unitBadge(g.type, 16)} ${gn} ×${g.count} ↑</button>`;
              }).join('') + `<button type="button" class="btn-gold btn-sm${takePrimary(true) ? ' btn-primary' : ''}" data-g-take-all="1">↑ ${i18nT('town.dock.takeAll', '移入英雄')}</button>` : `<span style="color:var(--text-dim)">${en ? 'Empty — click any Visiting Hero stack below or in the bottom bar to garrison' : '暂无驻军 · 点击下方或底部英雄部队槽位即可驻防'}</span>`}
            </div>
            <div class="town-gar-line">
              <span class="town-gar-lbl">${en ? 'Visiting:' : '拜访英雄：'}</span>
              ${hero.army.length > 1 ? hero.army.map((a, ai) => {
                const an = unitName(a.type, UNITS[a.type].name);
                return `<button type="button" class="btn-gold btn-sm" data-g-put="${ai}" title="${en ? 'Store in Castle Garrison' : '存入城堡驻防'}">${unitBadge(a.type, 16)} ${en ? 'Store' : '存'} ${an} ×${a.count}</button>`;
              }).join('') : `<small style="color:var(--text-dim)">${i18nT('town.dock.keepOne', '拜访英雄至少保留 1 支护卫部队')}</small>`}
            </div>
          </div>
          <div class="town-gar-tip">${i18nT('town.dock.swapHint', '左键点击两格互换 / 合并 / 转移 · 双击快转 · Shift+点击拆分')}</div>`;
      }

      // ===== 1. 顶部皇家指挥栏 (#town-header) + 每日经济收支明细悬浮卡 =====
      const incBd = inc.breakdown || {};
      const grailGoldHd = incBd.grailGold || 0;
      const civicGoldHd = Math.max(0, (incBd.bGold || 0) - grailGoldHd);
      const civicLblHd = (bld.capitol && bld.city_hall)
        ? (en ? 'Capitol + City Hall' : '皇家皇宫 + 议会大厅')
        : (bld.capitol ? (en ? 'Capitol' : '皇家皇宫') : (bld.city_hall ? (en ? 'City Hall' : '议会大厅') : (en ? 'Town Hall' : '城镇建筑')));
      const goldBdParts = [en ? `Royal Base +${incBd.base || 0}` : `王城基础 +${incBd.base || 0}`];
      if (civicGoldHd > 0) goldBdParts.push(`${civicLblHd} +${civicGoldHd}`);
      if (grailGoldHd > 0) goldBdParts.push(en ? `Grail Shrine +${grailGoldHd}` : `圣杯神殿 +${grailGoldHd}`);
      if (incBd.castleCapGold) goldBdParts.push(en ? `Captured Forts +${incBd.castleCapGold}` : `光复要塞 +${incBd.castleCapGold}`);
      if (incBd.minesGold) goldBdParts.push(en ? `Gold Mines +${incBd.minesGold}` : `金矿 +${incBd.minesGold}`);
      if (incBd.estatesGold) goldBdParts.push(en ? `Estates +${incBd.estatesGold}` : `理财术 +${incBd.estatesGold}`);
      if (incBd.heroSpecGold) goldBdParts.push(en ? `Hero Specialty +${incBd.heroSpecGold}` : `英雄专长 +${incBd.heroSpecGold}`);
      if (incBd.artGold) goldBdParts.push(en ? `Relics +${incBd.artGold}` : `传奇宝物 +${incBd.artGold}`);
      if (incBd.weekMult && incBd.weekMult !== 1) goldBdParts.push(en ? `Astral Week ×${incBd.weekMult}` : `周天象 ×${incBd.weekMult}`);
      const clickMktHint = i18nT('town.inc.clickMarket', '点击直达王国商行调配建材或市政厅升级');
      const goldTipAttr = `${i18nT('town.inc.goldTitle', '每日金币收入明细 (+{n}/天)').replace('{n}', String(inc.gold))}\n${goldBdParts.join(' · ')}\n${clickMktHint}`.replace(/"/g, '&quot;');

      const woodBdParts = [];
      if (incBd.minesWood) woodBdParts.push(en ? `Sawmills +${incBd.minesWood}` : `伐木场 +${incBd.minesWood}`);
      if (incBd.bonusMat) woodBdParts.push(en ? `Master Estates +${incBd.bonusMat}` : `宗师理财 +${incBd.bonusMat}`);
      if (incBd.weekMat) woodBdParts.push(en ? `Alchemy Week +${incBd.weekMat}` : `炼金周 +${incBd.weekMat}`);
      const woodTipAttr = `${i18nT('town.inc.woodTitle', '每日木材产出来源 (+{n}/天)').replace('{n}', String(inc.wood))}\n${woodBdParts.length ? woodBdParts.join(' · ') : i18nT('town.inc.noMat', '当前暂无矿脉日产 · 占领矿场或在商行兑换')}\n${clickMktHint}`.replace(/"/g, '&quot;');

      const oreBdParts = [];
      if (incBd.minesOre) oreBdParts.push(en ? `Ore Pits +${incBd.minesOre}` : `矿石场 +${incBd.minesOre}`);
      if (incBd.bonusMat) oreBdParts.push(en ? `Master Estates +${incBd.bonusMat}` : `宗师理财 +${incBd.bonusMat}`);
      if (incBd.weekMat) oreBdParts.push(en ? `Alchemy Week +${incBd.weekMat}` : `炼金周 +${incBd.weekMat}`);
      const oreTipAttr = `${i18nT('town.inc.oreTitle', '每日矿石产出来源 (+{n}/天)').replace('{n}', String(inc.ore))}\n${oreBdParts.length ? oreBdParts.join(' · ') : i18nT('town.inc.noMat', '当前暂无矿脉日产 · 占领矿场或在商行兑换')}\n${clickMktHint}`.replace(/"/g, '&quot;');

      // ===== 预计算可行动城务提醒（供顶栏离开按钮提示 + 底部页签金点 + 3D 快捷胶囊共用） =====
      const quickTypes = [
        ...(state.barracksUpgraded ? RECRUITABLE2 : RECRUITABLE),
        ...(bld.grail_shrine ? ['angel'] : []),
      ];
      const canAffordBld = (bid) => {
        if (bid === 'barracks') {
          return !state.barracksUpgraded && Object.entries(BARRACKS_COST).every(([k, v]) => (state.res[k] || 0) >= v);
        }
        const b = TOWN_BUILDINGS[bid];
        if (!b || bld[bid]) return false;
        const reqOk = (b.req || []).every(r => r === '__grail__' ? !!state.grailFound : !!bld[r]);
        return reqOk && Object.entries(b.cost || {}).every(([k, v]) => (state.res[k] || 0) >= v);
      };
      const dockBuildPrio = classBuildPrio;
      const buildReadyCount = dockBuildPrio.filter(bid => bid !== 'barracks' && canAffordBld(bid)).length;
      const dockRecBldId = buildQueue.length > 0
        ? buildQueue[0]
        : (dockBuildPrio.find(isBuildPrioItemReady) || null);
      const buildAdvisorReady = !!(dockRecBldId && canAffordBld(dockRecBldId));
      const buildAnyReady = buildReadyCount > 0;
      const canUpgradeBarracksNow = !state.barracksUpgraded && Object.entries(BARRACKS_COST).every(([k, v]) => (state.res[k] || 0) >= v);
      const recruitStockReady = canUpgradeBarracksNow || quickTypes.some(tp => {
        const owned = hero.army.find(a => a.type === tp);
        return (owned || hero.army.length < 7) && maxAffCost(effectiveUnitCost(tp)) > 0;
      });
      const nextMageDockId = !bld.mage_guild_2 ? 'mage_guild_2' : (!bld.mage_guild_3 ? 'mage_guild_3' : null);
      const mageUpgradeReady = !!(nextMageDockId && canAffordBld(nextMageDockId));
      const leaveTodoParts = [];
      if (buildReadyCount > 0) leaveTodoParts.push(i18nT('town.leave.todoBuild', '{n} 座建筑资源已备').replace('{n}', String(buildReadyCount)));
      if (canUpgradeBarracksNow) leaveTodoParts.push(i18nT('town.leave.todoBarracks', '兵营可升级精锐'));
      else if (recruitStockReady) leaveTodoParts.push(i18nT('town.leave.todoRecruit', '兵营有兵力可招募'));
      const hasTownTodo = leaveTodoParts.length > 0;
      const leaveTipAttr = escHtmlUi(hasTownTodo
        ? i18nT('town.leave.tipTodo', '离开主城返回大地图 (ESC)\n✦ 城内待办：{items}').replace('{items}', leaveTodoParts.join(' · '))
        : i18nT('town.leave.tipClean', '离开主城返回大地图 (ESC)\n✔ 城务妥善，随时可率军出征！')
      ).replace(/'/g, '&#39;');

      const camPresets = [
        ['overview', i18nT('town.cam.overview', '全景')],
        ['citadel',  i18nT('town.cam.citadel', '主堡')],
        ['barracks', i18nT('town.cam.barracks', '兵营')],
        ['arcane',   i18nT('town.cam.arcane', '魔法塔')],
        ['market',   i18nT('town.cam.market', '商行')],
        ['orbit',    i18nT('town.cam.orbit', '环绕')],
      ];
      const switcherHtml = castles.length > 1
        ? `<div class="town-switcher" role="group" aria-label="${i18nT('town.switchCastle', '切换城堡')}">
            ${castles.map((c, idx) => `<button type="button" class="town-sw-pill ${idx === activeCastleIdx ? 'active' : ''} is-${c.theme}" data-castle-idx="${idx}" aria-pressed="${idx === activeCastleIdx ? 'true' : 'false'}" title="${c.dispName}">${c.theme === 'dread' ? '☠' : '🏰'} ${c.dispName}</button>`).join('')}
          </div>`
        : '';
      const headerHtml = `
        <div class="town-hd-left">
          <div class="town-crest is-${activeTheme}">${icon(activeTheme === 'dread' ? 'skull' : 'castle', 20)}</div>
          <div class="town-title-stack">
            <div class="town-name-row">
              <span class="town-name">${activeCastle.dispName}</span>
              <button type="button" class="town-built-pill" data-go-build="1" title="${en ? 'Click to open Town Hall Construction Grid' : '点击打开市政建设树'}" aria-label="${en ? `Town structures built ${builtTotal12} of 12 — open Construction Grid` : `城镇竣工进度 ${builtTotal12}/12，点击打开市政建设树`}">✦ ${builtTotal12}/12</button>
            </div>
            ${switcherHtml}
          </div>
        </div>
        <div class="town-hd-center">
          <div class="town-res-strip">
            <span class="town-res-pill is-gold" role="button" tabindex="0" data-res-pill="gold" data-ctip="${goldTipAttr}" aria-label="${goldTipAttr.replace(/\n/g, ' · ')}">${icon('gold', 14)} <b>${state.res.gold}</b> <span class="th-inc">+${inc.gold}${i18nT('kw.daily', '/天')}</span></span>
            <span class="town-res-pill is-wood" role="button" tabindex="0" data-res-pill="wood" data-ctip="${woodTipAttr}" aria-label="${woodTipAttr.replace(/\n/g, ' · ')}">${icon('wood', 14)} <b>${state.res.wood}</b> <span class="th-inc">+${inc.wood}</span></span>
            <span class="town-res-pill is-ore" role="button" tabindex="0" data-res-pill="ore" data-ctip="${oreTipAttr}" aria-label="${oreTipAttr.replace(/\n/g, ' · ')}">${icon('ore', 14)} <b>${state.res.ore}</b> <span class="th-inc">+${inc.ore}</span></span>
          </div>
        </div>
        <div class="town-hd-right">
          <div class="town-cam-bar" role="group" aria-label="${i18nT('town.camAria', '3D 主城镜头预设视角')}">
            ${camPresets.map(([id, lbl], idx) => {
              const hk = id === 'orbit' ? `${idx + 1} / O` : String(idx + 1);
              const ariaHk = id === 'orbit' ? `${idx + 1} o` : String(idx + 1);
              const cTip = en ? `3D Camera Preset: ${lbl} (${hk})` : `切换 3D 主城视角：${lbl} (${hk})`;
              return `<button type="button" class="town-cam-btn ${activeCamPreset === id ? 'active' : ''}" data-cam-preset="${id}" aria-pressed="${activeCamPreset === id ? 'true' : 'false'}" aria-keyshortcuts="${ariaHk}" title="${cTip}" aria-label="${cTip}">${lbl}</button>`;
            }).join('')}
          </div>
          <button type="button" id="btn-town-showcase" class="btn-gold btn-sm town-showcase-btn ${showcaseMode ? 'btn-active' : ''}" aria-pressed="${showcaseMode ? 'true' : 'false'}" aria-keyshortcuts="H" title="${i18nT('town.showcase.tip', '纯景观赏模式 (H) — 隐藏界面沉浸欣赏全屏 3D 主城')}" aria-label="${i18nT('town.showcase.tip', '纯景观赏模式 (H)')}">👁</button>
          <button type="button" id="btn-town-blueprint" data-town-view-toggle="1" class="btn-gold btn-sm town-bp-toggle ${blueprintOpen ? 'btn-active' : ''}" aria-pressed="${blueprintOpen ? 'true' : 'false'}" aria-keyshortcuts="B" title="${i18nT('town.viewTip', '切换 3D 实景主城与 2D 交互式建筑蓝图全景 (B / 手柄 Start)')}" aria-label="${i18nT('town.viewTip', '切换 3D 实景主城与 2D 交互式建筑蓝图全景 (B / 手柄 Start)')}">🗺 ${blueprintOpen ? i18nT('town.view.3d', '3D 全景') : i18nT('town.view.bp', '2D 蓝图')}</button>
          <button type="button" id="btn-town-pills-toggle" class="btn-gold btn-sm town-pills-toggle ${pillsOpen ? 'btn-active' : ''}" aria-expanded="${pillsOpen ? 'true' : 'false'}" aria-controls="town-quick-pills" title="${i18nT('town.pillsToggleTip', '展开/收起 3D 建筑快捷导览与镜头预设')}" aria-label="${i18nT('town.pillsToggleTip', '展开/收起 3D 建筑快捷导览与镜头预设')}">${i18nT('town.pillsToggle', '建筑导览')}</button>
          <button type="button" id="btn-close-modal" data-town-leave-btn="1" class="btn-gold${!townPrimaryAssigned ? ' btn-primary' : ''} town-leave-btn ${hasTownTodo ? 'has-town-todo' : ''}" aria-keyshortcuts="Escape" aria-label="${leaveTipAttr.replace(/\n/g, ' · ')}" title="${leaveTipAttr}">${icon('castle', 14)} ${formatHotkeyLabelHtml(i18nT('town.leaveEsc', '离开主城 (ESC)'))}${hasTownTodo ? '<span class="town-leave-dot" aria-hidden="true"></span>' : ''}</button>
        </div>`;

      // ===== 2. 可折叠 2D 交互式建筑蓝图全景 (#town-blueprint-panel) — 始终常驻 DOM 保证 100% E2E 兼容 =====
      const bpHtml = `
        <div class="town-bp-head">
          <span class="town-bp-title">🗺 ${i18nT('town.bp.title', '2D 交互式建筑蓝图全景')}</span>
          <button type="button" id="btn-town-bp-close" class="btn-gold btn-sm">${i18nT('town.bp.close', '返回 3D')}</button>
        </div>
        ${renderTownPanorama({ ...state, _townTheme: activeTheme })}`;

      // ===== 3. 右侧半透明毛玻璃功能抽屉 (#town-drawer) =====
      const drawerMeta = {
        recruit:  { ico: 'sword',  title: i18nT('town.sub.recruit', '皇家兵营 · 招募与进阶') },
        build:    { ico: 'castle', title: i18nT('town.sub.build', '市政厅 · 城镇建设树') },
        mage:     { ico: 'book',   title: i18nT('town.sub.mage', '魔法高塔 · 奥术法术神殿') },
        tavern:   { ico: 'hero',   title: i18nT('town.sub.tavern', '英雄酒馆 · 招募与密报') },
        market:   { ico: 'gold',   title: i18nT('town.sub.market', '王国商行 · 交易与铁匠铺') },
        garrison: { ico: 'shield', title: i18nT('town.sub.garrison', '城防驻军 · 编队与驿站') },
      }[activeTab] || { ico: 'castle', title: i18nT('castle.title', '王国城堡') };
      const drawerHtml = `
        <button type="button" id="btn-town-drawer-expand" class="town-drawer-edge-handle" title="${i18nT('town.drawer.showTip', '展开当前主城功能面板')}" aria-label="${i18nT('town.drawer.show', '展开面板')}">◀ ${i18nT('town.drawer.show', '展开面板')}</button>
        <div class="town-drawer-head">
          <div class="town-drawer-title">${icon(drawerMeta.ico, 17)} <span>${drawerMeta.title}</span></div>
          <div class="town-drawer-tools">
            <button type="button" id="btn-town-drawer-toggle" class="town-drawer-min-btn" title="${i18nT('town.drawer.hideTip', '收起右侧功能抽屉，无遮挡纵览 3D 主城全景')}" aria-label="${i18nT('town.drawer.hide', '收起面板')}">−</button>
          </div>
        </div>
        <div id="town-drawer-body" class="town-drawer-body">${bodyHtml}</div>`;

      // ===== 4. 经典 HoMM3 全宽底部指令坞 (#town-dock) =====
      const hPowerDock = evalArmyPower(hero.army || []);
      const gPowerDock = evalArmyPower(garrison);
      const castleRemnants = findRemnantStacks(hero.army || [], { barracksUpgraded: !!state.barracksUpgraded });
      const evictRemBtnHtml = castleRemnants.length > 0
        ? `<button type="button" id="btn-evict-remnants" class="btn-gold btn-sm" title="${escHtmlUi(i18nT('castle.btn.evictRemnantsTip', '将残兵一键转入城防驻军以腾出招募槽位（保留至少 1 队护卫）'))}" aria-label="${escHtmlUi(i18nT('castle.btn.evictRemnantsTip', '将残兵一键转入城防驻军以腾出招募槽位（保留至少 1 队护卫）'))}">${i18nT('castle.btn.evictRemnants', '🏰残兵入驻({k})').replace('{k}', String(castleRemnants.length))}</button>`
        : '';
      const mageLvDock = bld.mage_guild_3 ? 3 : (bld.mage_guild_2 ? 2 : 1);
      const renderArmySlots = (rowKey, arr) => {
        let html = '';
        for (let i = 0; i < 7; i++) {
          const st = arr[i];
          const isSel = !!(selectedSlot && selectedSlot.row === rowKey && selectedSlot.idx === i);
          const isSwapTarget = !!(selectedSlot && !isSel);
          const isSplitFlash = splitFlashKeys.has(`${rowKey}:${i}`);
          if (st && UNITS[st.type]) {
            const u = UNITS[st.type];
            const uNm = unitName(st.type, u.name);
            const isElite = !!UPGRADE_BASE[st.type];
            const isMythic = st.type === 'angel';
            const tip = en
              ? `${uNm} ×${st.count} (ATK ${u.atk} DEF ${u.def} HP ${u.hp} SPD ${u.spd})\nClick to select & swap/merge · Double-click quick move · Shift+Click 50/50 split`
              : `${uNm} ×${st.count}（攻${u.atk} 防${u.def} 命${u.hp} 速${u.spd}）\n点击选中互换/合并 · 双击快捷转移 · Shift+点击对半拆分`;
            html += `<button type="button" class="town-army-slot is-filled ${isSel ? 'is-selected' : ''} ${isSwapTarget ? 'is-swap-target' : ''} ${isSplitFlash ? 'is-split-flash' : ''} ${isMythic ? 'is-mythic' : (isElite ? 'is-elite' : '')}" data-army-row="${rowKey}" data-slot-idx="${i}" title="${tip}" aria-label="${uNm} ×${st.count}">
              ${isSel ? '<span class="tas-sel-mark" aria-hidden="true">⇄</span>' : ''}
              <span class="tas-ico">${unitBadge(st.type, 24)}</span>
              <span class="tas-cnt">${st.count}</span>
            </button>`;
          } else {
            const dropHint = selectedSlot ? (en ? 'Click to move selected stack here' : '点击将已选部队移入此栏') : (en ? 'Empty Army Slot' : '空部队栏');
            html += `<button type="button" class="town-army-slot is-empty ${selectedSlot ? 'is-drop-ready' : ''} ${isSplitFlash ? 'is-split-flash' : ''}" data-army-row="${rowKey}" data-slot-idx="${i}" title="${dropHint}" aria-label="${dropHint}"></button>`;
          }
        }
        return html;
      };
      const selRowArr = selectedSlot ? (selectedSlot.row === 'garrison' ? garrison : hero.army) : null;
      const selStackObj = selectedSlot && selRowArr ? (selRowArr[selectedSlot.idx] || null) : null;
      const canSplitSel = !!(selStackObj && selStackObj.count >= 2 && selRowArr.length < 7);
      const armyHintText = selStackObj
        ? i18nT('town.dock.selected', '已选中【{name} ×{n}】— 点击另一格互换、合并或转移')
            .replace('{name}', unitName(selStackObj.type, UNITS[selStackObj.type]?.name || selStackObj.type))
            .replace('{n}', String(selStackObj.count))
        : i18nT('town.dock.swapHint', '左键点击两格互换 / 合并 / 转移 · 双击快转 · Shift+点击拆分');
      const splitBtnHtml = canSplitSel
        ? `<button type="button" id="btn-town-split-sel" class="town-split-pill" title="${i18nT('town.dock.splitTip', '将已选中的部队一分为二（快捷键：Shift+点击）')}">${i18nT('town.dock.splitBtn', '✂ 拆分')}</button>`
        : '';

      const heroesList = Array.isArray(state.heroes) && state.heroes.length > 1 ? state.heroes : [];
      const heroSwitcherHtml = heroesList.length > 1
        ? `<div id="town-hero-switcher" class="town-hero-switcher" role="group" aria-label="${i18nT('town.heroSwitch', '拜访英雄')}">
            ${heroesList.map((hItem, hi) => {
              const isAct = hItem === hero || hItem.id === hero.id;
              const hDisp = heroShortName(hItem);
              const tip = en
                ? `Switch visiting hero to ${hDisp} (Lv.${hItem.level || 1} · MP ${hItem.mp}/${hItem.mpMax})`
                : `切换拜访英雄为【${hDisp}】（Lv.${hItem.level || 1} · 魔力 ${hItem.mp}/${hItem.mpMax}）`;
              return `<button type="button" class="town-hs-pill ${isAct ? 'active' : ''}" data-town-hero-idx="${hi}" aria-pressed="${isAct ? 'true' : 'false'}" title="${tip}">${heroPortrait(hItem.classId, 15)}<span>${hDisp}</span><small>MP ${hItem.mp}</small></button>`;
            }).join('')}
          </div>`
        : '';

      const buildDotTip = buildAdvisorReady ? i18nT('town.dot.buildAdvisor', '军师推荐建筑已备齐资源，可立即建造！') : (buildAnyReady ? i18nT('town.dot.buildReady', '有新城镇建筑可立即兴建！') : '');
      const recruitDotTip = recruitStockReady ? i18nT('town.dot.recruitReady', '兵营有可立即招募的兵力或精锐升级！') : '';
      const mageDotTip = mageUpgradeReady ? i18nT('town.dot.mageReady', '魔法高塔可立即升级解锁更高阶奥术！') : '';

      const artCountHero = Array.isArray(hero.artifacts) ? hero.artifacts.length : 0;
      const heroSheetTip = i18nT('town.dock.heroSheetTip', '打开【{name}】英雄面板查看技能与更换神器装备').replace('{name}', heroShortName(hero));
      const heroSheetBtnHtml = typeof helpers.onOpenHeroSheet === 'function'
        ? `<button type="button" id="btn-town-hero-sheet" class="town-hero-sheet-btn" title="${heroSheetTip}" aria-label="${heroSheetTip}"><span>${i18nT('town.dock.heroSheet', '⚔ 装备')}</span>${artCountHero > 0 ? ` <small>${artCountHero}</small>` : ''}</button>`
        : '';

      const tabTip = (lbl, key, readyTip = '') => {
        const base = key ? `${lbl} (${key})` : lbl;
        return readyTip ? `${base}\n✦ ${readyTip}` : base;
      };
      const takeAllTip = garrison.length
        ? (en ? 'Transfer all garrison troops to visiting hero' : '一键将全部驻防部队编入拜访英雄')
        : (en ? 'Castle Garrison is empty — store troops here first' : '城防驻军为空，暂无可移入英雄的部队');
      const tidyArmyTip = hero.army.length
        ? (en ? 'Merge duplicate stacks and sort by tier & power' : '合并重复兵种并按阶位战力一键整编')
        : (en ? 'Hero currently has no army stacks to organize' : '当前英雄暂无可整编部队');
      const dockHtml = `
        <div class="town-dock-nav">
          <div class="town-nav-tabs" role="tablist" aria-label="${i18nT('tab.castleAria', '城堡功能页签')}">
            <button type="button" role="tab" aria-selected="${activeTab === 'recruit' ? 'true' : 'false'}" aria-keyshortcuts="R" class="tab-btn ${activeTab === 'recruit' ? 'active' : ''} ${recruitStockReady ? 'has-action' : ''}" data-tab="recruit" title="${tabTip(i18nT('town.sub.recruit', '皇家兵营 · 招募与进阶'), 'R', recruitDotTip)}">${icon('sword', 12)} <span>${i18nT('town.tab.recruit', '兵营')}</span>${recruitStockReady ? '<span class="town-tab-dot" data-tab-dot="recruit" aria-hidden="true"></span>' : ''}</button>
            <button type="button" role="tab" aria-selected="${activeTab === 'build' ? 'true' : 'false'}" class="tab-btn ${activeTab === 'build' ? 'active' : ''} ${buildAnyReady ? 'has-action' : ''}" data-tab="build" title="${tabTip(i18nT('town.sub.build', '市政厅 · 城镇建设树'), '', buildDotTip)}">${icon('castle', 12)} <span>${i18nT('town.tab.build', '建设')}</span> <em class="tnav-cnt">${builtTotal12}/12</em>${buildAnyReady ? `<span class="town-tab-dot ${buildAdvisorReady ? 'is-advisor' : ''}" data-tab-dot="build" aria-hidden="true"></span>` : ''}</button>
            <button type="button" role="tab" aria-selected="${activeTab === 'mage' ? 'true' : 'false'}" aria-keyshortcuts="A" class="tab-btn ${activeTab === 'mage' ? 'active' : ''} ${mageUpgradeReady ? 'has-action' : ''}" data-tab="mage" title="${tabTip(i18nT('town.sub.mage', '魔法高塔 · 奥术法术神殿'), 'A', mageDotTip)}">${icon('book', 12)} <span>${i18nT('town.tab.mage', '魔法塔')}</span> <em class="tnav-cnt">L${mageLvDock}</em>${mageUpgradeReady ? '<span class="town-tab-dot is-arcane" data-tab-dot="mage" aria-hidden="true"></span>' : ''}</button>
            <button type="button" role="tab" aria-selected="${activeTab === 'tavern' ? 'true' : 'false'}" aria-keyshortcuts="T" class="tab-btn ${activeTab === 'tavern' ? 'active' : ''}" data-tab="tavern" title="${tabTip(i18nT('town.sub.tavern', '英雄酒馆 · 招募与密报'), 'T')}">${icon('hero', 12)} <span>${i18nT('town.tab.tavern', '酒馆')}</span> <em class="tnav-cnt">${state.heroes?.length || 1}/3</em></button>
            <button type="button" role="tab" aria-selected="${activeTab === 'market' ? 'true' : 'false'}" aria-keyshortcuts="M" class="tab-btn ${activeTab === 'market' ? 'active' : ''}" data-tab="market" title="${tabTip(i18nT('town.sub.market', '王国商行 · 交易与铁匠铺'), 'M')}">${icon('gold', 12)} <span>${i18nT('town.tab.market', '商行')}</span></button>
            <button type="button" role="tab" aria-selected="${activeTab === 'garrison' ? 'true' : 'false'}" aria-keyshortcuts="G" class="tab-btn ${activeTab === 'garrison' ? 'active' : ''}" data-tab="garrison" title="${tabTip(i18nT('town.sub.garrison', '城防驻军 · 编队与驿站'), 'G')}">${icon('shield', 12)} <span>${i18nT('town.tab.garrison', '驻防')}</span></button>
          </div>
          <button type="button" id="btn-town-dock-drawer" class="btn-gold btn-sm town-dock-drawer-btn ${drawerCollapsed ? '' : 'btn-active'}" aria-pressed="${drawerCollapsed ? 'false' : 'true'}" title="${drawerCollapsed ? i18nT('town.drawer.showTip', '展开当前主城功能面板') : i18nT('town.drawer.hideTip', '收起右侧功能抽屉，无遮挡纵览 3D 主城全景')}">
            ${drawerCollapsed ? `◧ ${i18nT('town.drawer.show', '展开面板')}` : `👁 ${i18nT('town.drawer.hide', '收起面板')}`}
          </button>
        </div>

        <div class="town-dock-army">
          <div class="town-army-row" data-row-kind="garrison">
            <div class="town-army-lead" title="${i18nT('town.dock.garrison', '城防驻军')}">
              <span class="tal-crest">${icon('castle', 16)}</span>
              <div class="tal-meta">
                <span class="tal-name">${i18nT('town.dock.garrison', '城防驻军')}</span>
                <span id="castle-garrison-power" class="tal-pow">⚔ ${gPowerDock}</span>
              </div>
            </div>
            <div class="town-army-slots">${renderArmySlots('garrison', garrison)}</div>
            <button type="button" id="btn-g-take-all" class="btn-gold btn-sm town-army-act" ${garrison.length ? '' : 'disabled'} title="${takeAllTip}" aria-label="${takeAllTip}">↑ ${i18nT('town.dock.takeAll', '移入英雄')}</button>
          </div>
          <div class="town-army-row" data-row-kind="hero">
            <div class="town-army-lead is-hero" title="${heroShortName(hero)}">
              <span class="tal-ava">${heroPortrait(hero.classId, 26)}</span>
              <div class="tal-meta">
                <span class="tal-name">${heroShortName(hero)}</span>
                <span id="castle-hero-power" class="tal-pow">⚔ ${hPowerDock}</span>
              </div>
            </div>
            <div class="town-army-slots">${renderArmySlots('hero', hero.army || [])}</div>
            <button type="button" id="btn-castle-army-tidy" class="btn-gold btn-sm town-army-act" ${hero.army.length ? '' : 'disabled'} title="${tidyArmyTip}" aria-label="${tidyArmyTip}">✦ ${i18nT('town.dock.sort', '整编')}</button>
          </div>
          <div class="town-dock-foot-row">
            ${heroSwitcherHtml}
            ${heroSheetBtnHtml}
            ${evictRemBtnHtml}
            ${selStackObj ? `<div id="town-army-hint" class="town-army-hint is-selecting"><span>${armyHintText}</span>${splitBtnHtml}</div>` : ''}
          </div>
        </div>`;

      // ===== 5. 3D 建筑浮空快捷导览胶囊 (#town-quick-pills) =====
      const fortLvPill = bld.castle_keep ? 3 : (bld.citadel ? 2 : 1);
      const quickBldDefs = [
        {
          id: 'citadel',
          ico: 'castle',
          label: i18nT('town.qpill.citadel', '主堡'),
          badge: `L${fortLvPill}`,
          built: true,
          tab: 'build',
          action: canAffordBld('city_hall') || canAffordBld('capitol') || canAffordBld('citadel') || canAffordBld('castle_keep'),
        },
        {
          id: 'barracks',
          ico: 'sword',
          label: i18nT('town.qpill.barracks', '兵营'),
          badge: state.barracksUpgraded ? '★' : '',
          built: true,
          tab: 'recruit',
          action: recruitStockReady,
        },
        {
          id: 'mage_guild_2',
          ico: 'book',
          label: i18nT('town.qpill.mage', '魔法塔'),
          badge: `L${mageLvDock}`,
          built: true,
          tab: 'mage',
          action: mageUpgradeReady,
          arcane: true,
        },
        {
          id: 'tavern',
          ico: 'hero',
          label: i18nT('town.qpill.tavern', '酒馆'),
          badge: bld.tavern ? `${state.heroes?.length || 1}/3` : '',
          built: !!bld.tavern,
          tab: bld.tavern ? 'tavern' : 'build',
          action: !bld.tavern && canAffordBld('tavern'),
        },
        {
          id: 'marketplace',
          ico: 'gold',
          label: i18nT('town.qpill.market', '商行'),
          badge: '',
          built: !!bld.marketplace,
          tab: bld.marketplace ? 'market' : 'build',
          action: !bld.marketplace && canAffordBld('marketplace'),
        },
        (state.grailFound || bld.grail_shrine)
          ? {
              id: 'grail_shrine',
              ico: 'crown',
              label: i18nT('town.qpill.grail', '圣杯'),
              badge: bld.grail_shrine ? '👑' : '!',
              built: !!bld.grail_shrine,
              tab: bld.grail_shrine ? 'recruit' : 'build',
              action: !bld.grail_shrine && !!state.grailFound,
            }
          : {
              id: 'stables_town',
              ico: 'move',
              label: i18nT('town.qpill.stables', '马厩'),
              badge: bld.stables_town ? '+2' : '',
              built: !!bld.stables_town,
              tab: bld.stables_town ? 'garrison' : 'build',
              action: !bld.stables_town && canAffordBld('stables_town'),
            },
      ];
      const activePillFocusId = buildingToPillId(activeFocusBuildingId);
      const quickPillsHtml = quickBldDefs.map(q => {
        const isAct = activeTab === q.tab && !drawerCollapsed;
        const isFocused = activePillFocusId === q.id;
        const tipTpl = q.action
          ? i18nT('town.qpill.tipReady', '{name}（资源已备 · 可立即建造/升级）· 点击聚焦前往')
          : (q.built
              ? i18nT('town.qpill.tipBuilt', '{name}（已建成）· 点击聚焦 3D 镜头并打开面板')
              : i18nT('town.qpill.tipGhost', '{name}（尚未建造）· 点击聚焦空地并查看需求'));
        const tipTxt = tipTpl.replace('{name}', q.label);
        return `<button type="button" class="town-qpill ${q.built ? 'is-built' : 'is-ghost'} ${isAct ? 'is-active' : ''} ${isFocused ? 'is-focused' : ''} ${q.action ? 'has-action' : ''} ${q.arcane ? 'is-arcane' : ''}" data-quick-bld="${q.id}" data-quick-tab="${q.tab}" aria-pressed="${isFocused ? 'true' : 'false'}" title="${tipTxt}" aria-label="${tipTxt}">${icon(q.ico, 12)}<span>${q.label}</span>${q.badge ? `<em class="town-qpill-badge">${q.badge}</em>` : ''}${isFocused ? '<span class="town-qpill-eye" aria-hidden="true">👁</span>' : ''}${q.action ? '<span class="town-qpill-dot" aria-hidden="true"></span>' : ''}</button>`;
      }).join('');

      // 注入 DOM 并激活全屏主城状态
      ts.setAttribute('aria-label', i18nT('town.screenAria', '王国主城全景界面'));
      ts.classList.toggle('theme-dread', activeTheme === 'dread');
      ts.classList.toggle('is-standalone-fallback', !helpers.townScene);
      ts.classList.toggle('is-showcase', showcaseMode);
      if (typeof document !== 'undefined') document.body?.classList.toggle('town-showcase', showcaseMode);
      this._modalOnEsc = selectedSlot
        ? () => {
            const prevRow = selectedSlot.row;
            const prevIdx = selectedSlot.idx;
            selectedSlot = null;
            render();
            queueMicrotask(() => {
              ts.querySelector(`.town-army-slot[data-army-row="${prevRow}"][data-slot-idx="${prevIdx}"]`)?.focus?.({ preventScroll: true });
            });
          }
        : (showcaseMode
            ? () => {
                showcaseMode = false;
                playRichSfx('ui_tab');
                render();
              }
            : null);
      this.els.townHeader.innerHTML = headerHtml;
      if (this.els.townWhisper) {
        const showWhisper = !whisperDismissed && !showcaseMode && !blueprintOpen;
        if (showWhisper) {
          const dismissLbl = i18nT('town.whisper.dismiss', '知道了，不再提示');
          this.els.townWhisper.innerHTML = `<span class="tw-txt">${i18nT('town.whisper.text', '✦ 直接点击 3D 建筑进入功能 · 拖拽环绕 · 滚轮缩放 · 点击底部双排兵槽互换驻防')}</span><button type="button" id="btn-town-whisper-close" class="tw-close" title="${dismissLbl}" aria-label="${dismissLbl}">×</button>`;
          this.els.townWhisper.classList.remove('hidden');
          const twClose = $('btn-town-whisper-close');
          if (twClose) twClose.onclick = () => { playRichSfx('ui_tab'); dismissTownWhisper(); };
        } else {
          this.els.townWhisper.classList.add('hidden');
          this.els.townWhisper.innerHTML = '';
        }
      }
      this.els.townBpPanel.innerHTML = bpHtml;
      this.els.townBpPanel.classList.toggle('is-open', blueprintOpen);
      this.els.townDrawer.innerHTML = drawerHtml;
      this.els.townDrawer.classList.toggle('is-collapsed', drawerCollapsed);
      const drawerEffectivelyOpen = !drawerCollapsed && !showcaseMode;
      if (lastDrawerOpenSent !== drawerEffectivelyOpen) {
        lastDrawerOpenSent = drawerEffectivelyOpen;
        if (typeof helpers.onDrawerToggle === 'function') helpers.onDrawerToggle(drawerEffectivelyOpen);
        else helpers.townScene?.setDrawerOffset?.(drawerEffectivelyOpen);
      }
      if (this.els.townQuickPills) {
        this.els.townQuickPills.setAttribute('aria-label', i18nT('town.qpill.aria', '3D 主城建筑快捷导览'));
        this.els.townQuickPills.innerHTML = quickPillsHtml;
      }
      if (this.els.townHotkeyStrip) {
        this.els.townHotkeyStrip.textContent = i18nT('town.hotkeys', '⌨ 1–6 视角 · B 2D蓝图 · R 招募 · A 魔法塔 · T 酒馆 · M 商行 · G 驻防 · O 环绕 · H 纯景 · Tab 切城 · ESC 逐级返回');
      }
      if (this.els.townShowcaseExit) {
        this.els.townShowcaseExit.textContent = i18nT('town.showcase.exit', '👁 纯景观赏模式 · 按 H 或点击恢复主城界面');
        this.els.townShowcaseExit.classList.toggle('hidden', !showcaseMode);
        this.els.townShowcaseExit.onclick = () => {
          showcaseMode = false;
          playRichSfx('ui_tab');
          render();
        };
      }
      this.els.townDock.innerHTML = dockHtml;
      splitFlashKeys.clear();
      this._upgradeCustomTooltipsIn(ts);
      ts.classList.toggle('town-pills-open', pillsOpen);
      ts.classList.remove('hidden');
      if (typeof document !== 'undefined') document.body?.classList.add('town-open');

      const newBodyEl = $('town-drawer-body');
      if (newBodyEl && savedScrollTop > 0) newBodyEl.scrollTop = savedScrollTop;

      // 若有 3D 建筑或快速征募目标聚焦，平滑滚入视野
      if (focusedBuildingId && activeTab === 'build') {
        const cardEl = ts.querySelector(`[data-build-card="${focusedBuildingId}"]`);
        cardEl?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        focusedBuildingId = null;
      }
      if (focusedUnitType && activeTab === 'recruit') {
        const cardEl = ts.querySelector(`[data-unit-card="${focusedUnitType}"]`);
        cardEl?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
        focusedUnitType = null;
      }

      // ===== 绑定交互事件 =====
      const closeBtn = $('btn-close-modal');
      if (closeBtn) closeBtn.onclick = () => { playRichSfx('ui_tab'); this.closeModal(); onChange(); };

      // 页签切换 + 键盘 ←/→/↑/↓/Home/End 导航（3×2 网格全方向无障碍切页）
      const navTablist = ts.querySelector('.town-nav-tabs');
      ts.querySelectorAll('.tab-btn').forEach(btn => {
        btn.onclick = () => {
          const nextTab = btn.dataset.tab;
          if (!nextTab) return;
          activeTab = nextTab;
          drawerCollapsed = false;
          this.setTownHoverInfo(null);
          playRichSfx('parchment');
          render();
        };
      });
      if (navTablist) {
        navTablist.onkeydown = (e) => {
          if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.code)) return;
          const tabs = [...navTablist.querySelectorAll('.tab-btn')];
          if (tabs.length < 2) return;
          const focusIdx = tabs.indexOf(document.activeElement);
          const curIdx = focusIdx >= 0 ? focusIdx : Math.max(0, tabs.findIndex(t => t.classList.contains('active')));
          let nextIdx = curIdx;
          if (e.code === 'ArrowRight') nextIdx = (curIdx + 1) % tabs.length;
          else if (e.code === 'ArrowLeft') nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
          else if (e.code === 'ArrowDown') nextIdx = (curIdx + 3) % tabs.length;
          else if (e.code === 'ArrowUp') nextIdx = (curIdx - 3 + tabs.length) % tabs.length;
          else if (e.code === 'Home') nextIdx = 0;
          else if (e.code === 'End') nextIdx = tabs.length - 1;
          e.preventDefault();
          e.stopPropagation();
          tabs[nextIdx].click();
          queueMicrotask(() => ts.querySelector(`.tab-btn[data-tab="${activeTab}"]`)?.focus?.({ preventScroll: true }));
        };
      }
      // 顶部资源栏点击/回车快捷跳商行（或市政厅建设）
      ts.querySelectorAll('[data-res-pill]').forEach(pill => {
        const goEconomy = () => {
          activeTab = bld.marketplace ? 'market' : 'build';
          drawerCollapsed = false;
          playRichSfx('ui_tab');
          render();
        };
        pill.onclick = goEconomy;
        pill.onkeydown = (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            goEconomy();
          }
        };
      });
      // 镜头预设条 & 浮空 3D 快捷胶囊键盘左右切换
      const wireHorizontalArrowNav = (container, selector) => {
        if (!container) return;
        container.onkeydown = (e) => {
          if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.code)) return;
          const items = [...container.querySelectorAll(selector)];
          if (items.length < 2) return;
          const curIdx = Math.max(0, items.indexOf(document.activeElement));
          let nextIdx = curIdx;
          if (e.code === 'ArrowRight') nextIdx = (curIdx + 1) % items.length;
          else if (e.code === 'ArrowLeft') nextIdx = (curIdx - 1 + items.length) % items.length;
          else if (e.code === 'Home') nextIdx = 0;
          else if (e.code === 'End') nextIdx = items.length - 1;
          e.preventDefault();
          e.stopPropagation();
          items[nextIdx]?.focus?.({ preventScroll: true });
        };
      };
      wireHorizontalArrowNav(ts.querySelector('.town-cam-bar'), '.town-cam-btn');
      wireHorizontalArrowNav(this.els.townQuickPills, '.town-qpill');

      // 多城堡切换（翡翠王都 / 光复暗影要塞）
      ts.querySelectorAll('[data-castle-idx]').forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.castleIdx);
          if (!Number.isInteger(idx) || idx === activeCastleIdx || !castles[idx]) return;
          activeCastleIdx = idx;
          this.setTownHoverInfo(null);
          playRichSfx('ui_tab');
          helpers.onSwitchCastle?.(idx, castles[idx]);
          if (!helpers.onSwitchCastle && helpers.townScene) {
            helpers.townScene.open?.(state, { castleTheme: castles[idx].theme });
          }
          render();
        };
      });

      // 主城内多英雄快捷切换（无需退出城堡即可为多英雄换兵、补魔、招募）
      ts.querySelectorAll('[data-town-hero-idx]').forEach(btn => {
        btn.onclick = () => {
          const hi = Number(btn.dataset.townHeroIdx);
          if (!Array.isArray(state.heroes) || !state.heroes[hi]) return;
          selectedSlot = null;
          playRichSfx('ui_tab');
          const beforeHero = state.hero;
          if (typeof helpers.onSwitchHero === 'function') {
            helpers.onSwitchHero(hi);
          } else if (typeof window !== 'undefined' && typeof window.__game?.switchHero === 'function') {
            window.__game.switchHero(hi);
          }
          if (state.hero === beforeHero && state.heroes[hi] !== beforeHero) {
            state.activeHeroIdx = hi;
            state.hero = state.heroes[hi];
          }
          onChange();
          render();
        };
      });

      // 3D 镜头预设
      ts.querySelectorAll('[data-cam-preset]').forEach(btn => {
        btn.onclick = () => {
          const preset = btn.dataset.camPreset;
          if (!preset) return;
          activeCamPreset = preset;
          dismissTownWhisper();
          playRichSfx('ui_tab');
          helpers.onSelectCameraPreset?.(preset);
          if (!helpers.onSelectCameraPreset) helpers.townScene?.setCameraPreset?.(preset);
          render();
        };
      });

      // 3D 全景 / 2D 建筑蓝图切换 & 纯景观赏模式切换 (H)
      const scBtn = $('btn-town-showcase');
      if (scBtn) scBtn.onclick = () => {
        showcaseMode = !showcaseMode;
        this.setTownHoverInfo(null);
        playRichSfx('ui_tab');
        render();
      };
      const bpToggleBtn = $('btn-town-blueprint');
      if (bpToggleBtn) bpToggleBtn.onclick = () => {
        blueprintOpen = !blueprintOpen;
        this.setTownHoverInfo(null);
        playRichSfx('parchment');
        render();
      };
      const pillsToggleBtn = $('btn-town-pills-toggle');
      if (pillsToggleBtn) pillsToggleBtn.onclick = () => {
        pillsOpen = !pillsOpen;
        ts.classList.toggle('town-pills-open', pillsOpen);
        pillsToggleBtn.classList.toggle('btn-active', pillsOpen);
        pillsToggleBtn.setAttribute('aria-expanded', pillsOpen ? 'true' : 'false');
        playRichSfx('ui_tab');
      };
      const bpCloseBtn = $('btn-town-bp-close');
      if (bpCloseBtn) bpCloseBtn.onclick = () => {
        blueprintOpen = false;
        this.setTownHoverInfo(null);
        playRichSfx('ui_tab');
        render();
      };

      // 抽屉折叠 / 展开
      const toggleDrawer = () => {
        drawerCollapsed = !drawerCollapsed;
        this.setTownHoverInfo(null);
        playRichSfx('ui_tab');
        render();
      };
      const minBtn = $('btn-town-drawer-toggle');
      if (minBtn) minBtn.onclick = toggleDrawer;
      const expBtn = $('btn-town-drawer-expand');
      if (expBtn) expBtn.onclick = () => { drawerCollapsed = false; this.setTownHoverInfo(null); playRichSfx('ui_tab'); render(); };
      const dockDrawerBtn = $('btn-town-dock-drawer');
      if (dockDrawerBtn) dockDrawerBtn.onclick = toggleDrawer;

      // 底部指令坞一键直达英雄面板 / 神器装备栏（当 perf-engine 注入 onOpenHeroSheet 时显示）
      const heroSheetBtn = $('btn-town-hero-sheet');
      if (heroSheetBtn && typeof helpers.onOpenHeroSheet === 'function') {
        heroSheetBtn.onclick = () => {
          playRichSfx('parchment');
          this.setTownHoverInfo(null);
          helpers.onOpenHeroSheet();
        };
      }

      // 3D 建筑卡片聚焦镜头按钮 + 建筑卡片悬停 <-> 3D 快捷胶囊联动 + 前置建筑一键跳转 + 浮空 3D 建筑快捷导览胶囊
      const syncFocusedPillVisuals = (bid) => {
        activeFocusBuildingId = bid || null;
        const pillId = buildingToPillId(activeFocusBuildingId);
        ts.querySelectorAll('.town-qpill').forEach(p => {
          const hit = !!(pillId && p.dataset.quickBld === pillId);
          p.classList.toggle('is-focused', hit);
          p.setAttribute('aria-pressed', hit ? 'true' : 'false');
        });
        ts.querySelectorAll('[data-focus-bld]').forEach(fb => {
          const hit = !!(activeFocusBuildingId && fb.dataset.focusBld === activeFocusBuildingId);
          fb.classList.toggle('is-active', hit);
          fb.setAttribute('aria-pressed', hit ? 'true' : 'false');
          const sp = fb.querySelector('span');
          if (sp) sp.textContent = hit ? i18nT('town.focusActive', '已聚焦') : i18nT('town.focusBtn', '聚焦');
        });
      };
      ts.querySelectorAll('[data-focus-bld]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const bid = btn.dataset.focusBld;
          playRichSfx('ui_tab');
          syncFocusedPillVisuals(bid);
          helpers.onFocusBuilding?.(bid);
          if (!helpers.onFocusBuilding) helpers.townScene?.focusBuilding?.(bid);
        };
      });
      ts.querySelectorAll('.castle-bld-card[data-build-card]').forEach(card => {
        const bid = card.dataset.buildCard;
        const pillId = buildingToPillId(bid);
        const notifyHover = (targetId) => {
          helpers.onHighlightBuilding?.(targetId);
          helpers.onHoverBuilding?.(targetId);
          if (!helpers.onHighlightBuilding && !helpers.onHoverBuilding) {
            if (typeof helpers.townScene?.highlightBuilding === 'function') helpers.townScene.highlightBuilding(targetId);
            else helpers.townScene?.setHoverPlot?.(targetId);
          }
        };
        card.onmouseenter = () => {
          card.classList.add('is-card-hover-linked');
          if (pillId) ts.querySelector(`.town-qpill[data-quick-bld="${pillId}"]`)?.classList.add('is-hover-linked');
          notifyHover(bid);
        };
        card.onmouseleave = () => {
          card.classList.remove('is-card-hover-linked');
          if (pillId) ts.querySelector(`.town-qpill[data-quick-bld="${pillId}"]`)?.classList.remove('is-hover-linked');
          notifyHover(null);
        };
      });
      // Wave 8: 未满足的前置建筑胶囊一键滚屏定位 + 鎏金脉冲闪光 + 3D 地块高亮联动
      ts.querySelectorAll('[data-jump-prereq]').forEach(btn => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const targetId = btn.dataset.jumpPrereq;
          if (!targetId) return;
          const targetCard = ts.querySelector(`.castle-bld-card[data-build-card="${targetId}"]`);
          playRichSfx('ui_tab');
          if (targetCard) {
            ts.querySelectorAll('.castle-bld-card.is-prereq-flash').forEach(el => el.classList.remove('is-prereq-flash'));
            void targetCard.offsetWidth;
            targetCard.classList.add('is-prereq-flash');
            targetCard.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
            clearTimeout(this._prereqFlashTimer);
            this._prereqFlashTimer = setTimeout(() => targetCard.classList.remove('is-prereq-flash'), 1700);
            const focusTarget = targetCard.querySelector('button[data-build]:not([disabled]), [data-focus-bld]');
            focusTarget?.focus?.({ preventScroll: true });
          }
          const targetPillId = buildingToPillId(targetId);
          ts.querySelectorAll('.town-qpill.is-hover-linked').forEach(p => p.classList.remove('is-hover-linked'));
          if (targetPillId) ts.querySelector(`.town-qpill[data-quick-bld="${targetPillId}"]`)?.classList.add('is-hover-linked');
          helpers.onHighlightBuilding?.(targetId);
          helpers.onHoverBuilding?.(targetId);
          if (!helpers.onHighlightBuilding && !helpers.onHoverBuilding) {
            if (typeof helpers.townScene?.highlightBuilding === 'function') helpers.townScene.highlightBuilding(targetId);
            else helpers.townScene?.setHoverPlot?.(targetId);
          }
        };
      });
      ts.querySelectorAll('[data-quick-bld]').forEach(btn => {
        btn.onclick = () => {
          const bid = btn.dataset.quickBld;
          const targetTab = btn.dataset.quickTab || plotToTab[bid] || 'build';
          dismissTownWhisper();
          playRichSfx('ui_tab');
          activeFocusBuildingId = bid;
          helpers.onFocusBuilding?.(bid);
          if (!helpers.onFocusBuilding) helpers.townScene?.focusBuilding?.(bid);
          activeTab = targetTab;
          drawerCollapsed = false;
          if (targetTab === 'build') focusedBuildingId = bid;
          render();
        };
      });

      // 经典 HoMM3 双行 7 格部队栏交互（单击选中换位/合并/转移，双击快转，Shift+单击拆分）
      const handleSlotTransfer = (row, idx, shiftKey) => {
        const getArr = (r) => (r === 'garrison' ? garrison : (hero.army || (hero.army = [])));
        const arr = getArr(row);
        const cur = arr[idx] || null;
        if (shiftKey && cur && cur.count >= 2) {
          if (arr.length >= 7) {
            this.toast(i18nT('town.dock.splitFull', '该军团 7 格已满，无法继续拆分'), 'warn');
            return;
          }
          const half = Math.floor(cur.count / 2);
          cur.count -= half;
          const newIdx = arr.length;
          arr.push({ type: cur.type, count: half });
          splitFlashKeys = new Set([`${row}:${idx}`, `${row}:${newIdx}`]);
          selectedSlot = null;
          playRichSfx('formation');
          this.toast(i18nT('town.dock.splitOk', '已将【{name}】一分为二编队').replace('{name}', unitName(cur.type, UNITS[cur.type]?.name || cur.type)), 'good');
          onChange();
          render();
          return;
        }
        if (!selectedSlot) {
          if (!cur) return;
          selectedSlot = { row, idx };
          playRichSfx('ui_tab');
          render();
          return;
        }
        const { row: sRow, idx: sIdx } = selectedSlot;
        if (sRow === row && sIdx === idx) {
          selectedSlot = null;
          playRichSfx('ui_tab');
          render();
          return;
        }
        const srcArr = getArr(sRow);
        const dstArr = getArr(row);
        const src = srcArr[sIdx];
        if (!src) { selectedSlot = null; render(); return; }
        const dst = dstArr[idx] || null;

        if (!dst) {
          if (sRow === row) {
            srcArr.splice(sIdx, 1);
            srcArr.push(src);
            playRichSfx('formation');
          } else {
            if (sRow === 'hero' && srcArr.length <= 1) {
              this.toast(i18nT('town.dock.keepOne', '拜访英雄至少保留 1 支护卫部队'), 'warn');
              selectedSlot = null;
              render();
              return;
            }
            if (dstArr.length >= 7) {
              this.toast(en ? 'Target army slots full (max 7 stacks).' : '目标部队栏位已满（上限 7 队）', 'warn');
              selectedSlot = null;
              render();
              return;
            }
            srcArr.splice(sIdx, 1);
            dstArr.push(src);
            playRichSfx('horn');
            this.toast(i18nT('town.dock.moved', '已调遣【{name} ×{n}】')
              .replace('{name}', unitName(src.type, UNITS[src.type]?.name || src.type))
              .replace('{n}', String(src.count)), 'good');
          }
          selectedSlot = null;
          onChange();
          render();
          return;
        }
        if (dst.type === src.type) {
          if (sRow === 'hero' && row === 'garrison' && srcArr.length <= 1) {
            this.toast(i18nT('town.dock.keepOne', '拜访英雄至少保留 1 支护卫部队'), 'warn');
            selectedSlot = null;
            render();
            return;
          }
          dst.count += src.count;
          srcArr.splice(sIdx, 1);
          selectedSlot = null;
          playRichSfx('formation');
          this.toast(i18nT('town.dock.merged', '已合并同系【{name}】部队').replace('{name}', unitName(dst.type, UNITS[dst.type]?.name || dst.type)), 'good');
          onChange();
          render();
          return;
        }
        // 不同兵种：原地无缝互换（支持跨驻防/英雄互换且绝不破坏 1 队护卫规则）
        srcArr[sIdx] = dst;
        dstArr[idx] = src;
        selectedSlot = null;
        playRichSfx('formation');
        this.toast(i18nT('town.dock.swapped', '已完成部队换位编排'), 'good');
        onChange();
        render();
      };

      ts.querySelectorAll('.town-army-slot').forEach(btn => {
        const row = btn.dataset.armyRow;
        const idx = Number(btn.dataset.slotIdx);
        btn.onclick = (e) => handleSlotTransfer(row, idx, !!e.shiftKey);
        btn.onkeydown = (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            handleSlotTransfer(row, idx, !!e.shiftKey);
            queueMicrotask(() => {
              ts.querySelector(`.town-army-slot[data-army-row="${row}"][data-slot-idx="${idx}"]`)?.focus?.({ preventScroll: true });
            });
            return;
          }
          if (e.code === 'Escape' && selectedSlot) {
            e.preventDefault();
            e.stopPropagation();
            selectedSlot = null;
            render();
            queueMicrotask(() => {
              ts.querySelector(`.town-army-slot[data-army-row="${row}"][data-slot-idx="${idx}"]`)?.focus?.({ preventScroll: true });
            });
            return;
          }
          if (e.code === 'ArrowRight' || e.code === 'ArrowLeft' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
            e.preventDefault();
            e.stopPropagation();
            const targetRow = (e.code === 'ArrowUp' || e.code === 'ArrowDown')
              ? (row === 'garrison' ? 'hero' : 'garrison')
              : row;
            const targetIdx = e.code === 'ArrowRight' ? (idx + 1) % 7
              : (e.code === 'ArrowLeft' ? (idx + 6) % 7 : idx);
            ts.querySelector(`.town-army-slot[data-army-row="${targetRow}"][data-slot-idx="${targetIdx}"]`)?.focus?.({ preventScroll: true });
          }
        };
        btn.ondblclick = (e) => {
          e.preventDefault();
          selectedSlot = null;
          const srcArr = row === 'garrison' ? garrison : hero.army;
          const dstArr = row === 'garrison' ? hero.army : garrison;
          const st = srcArr[idx];
          if (!st) return;
          if (row === 'hero' && srcArr.length <= 1) {
            this.toast(i18nT('town.dock.keepOne', '拜访英雄至少保留 1 支护卫部队'), 'warn');
            return;
          }
          const ex = dstArr.find(x => x.type === st.type);
          if (!ex && dstArr.length >= 7) {
            this.toast(en ? 'Target army slots full (max 7 stacks).' : '目标部队栏位已满（上限 7 队）', 'warn');
            return;
          }
          srcArr.splice(idx, 1);
          if (ex) ex.count += st.count; else dstArr.push(st);
          playRichSfx('horn');
          onChange();
          render();
        };
      });
      const splitBtn = $('btn-town-split-sel');
      if (splitBtn && selectedSlot) {
        splitBtn.onclick = () => handleSlotTransfer(selectedSlot.row, selectedSlot.idx, true);
      }

      const restoreInvestFocus = (selectors) => {
        const act = typeof document !== 'undefined' ? document.activeElement : null;
        if (act && act !== document.body && act !== document.documentElement && act.isConnected) return;
        for (const sel of selectors) {
          const target = sel === '#btn-close-modal' ? $('btn-close-modal') : (this.els.townDrawer?.querySelector(sel) || ts.querySelector(sel));
          if (target && !target.disabled && typeof target.focus === 'function') {
            try { target.focus({ preventScroll: true }); } catch {}
            return;
          }
        }
      };

      // 展开/收起基础兵种（兵营已升级时默认折叠）
      const toggleBaseBtn = $('btn-toggle-base-units');
      if (toggleBaseBtn) toggleBaseBtn.onclick = () => {
        showBaseUnits = !showBaseUnits;
        playRichSfx('ui_tab');
        render();
        restoreInvestFocus(['#btn-toggle-base-units', '.tab-btn.active', '#btn-close-modal']);
      };

      // 一键整编（阵型感知：合并同系、自动择阵并安全排槽；驻防仅排序不改主将阵型）
      const doTidyArmy = () => {
        const res = planSmartArmyOrder(hero.army, hero);
        hero.army = res.army;
        hero.formation = res.formation;
        if (state.garrison?.length) state.garrison = planSmartArmyOrder(state.garrison, null, { keepFormation: true }).army;
        selectedSlot = null;
        const formDisp = formationName(res.formation, FORMATIONS[res.formation]?.name || res.formation);
        playRichSfx('formation');
        this.toast(
          i18nT('army.smartTidyToast', '✦ 一键整编：已合并同系并匹配【{form}】（战力 {pwr}）')
            .replace('{form}', formDisp)
            .replace('{pwr}', String(res.power)),
          'good'
        );
        onChange();
        render();
      };
      const casTidy = $('btn-castle-army-tidy');
      if (casTidy) casTidy.onclick = doTidyArmy;
      ts.querySelectorAll('[data-army-tidy]').forEach(b => { b.onclick = doTidyArmy; });

      // 残兵一键入驻城防（保留至少 1 队护卫）
      const evictRemBtn = $('btn-evict-remnants');
      if (evictRemBtn) evictRemBtn.onclick = () => {
        const rems = findRemnantStacks(hero.army || [], { barracksUpgraded: !!state.barracksUpgraded });
        if (!rems.length) return;
        const indices = rems.map(r => r.idx).sort((a, b) => b - a);
        let moved = 0;
        for (const ri of indices) {
          if (hero.army.length <= 1) break;
          const st = hero.army.splice(ri, 1)[0];
          if (st) { addStackToGarrison(state, st); moved++; }
        }
        if (moved <= 0) return;
        selectedSlot = null;
        playRichSfx('ui_tab');
        this.toast(i18nT('castle.toast.evictedRemnants', '🏰 已将 {k} 队残兵转入城防驻军').replace('{k}', String(moved)), 'good');
        onChange();
        render();
      };

      // 2D 建筑蓝图全景交互与 EN 双语净化
      const liveTip = $('pano-live-tip');
      if (en) {
        const b = state.buildings || {};
        const hasCjk = s => /[\u4e00-\u9fff]/.test(String(s || ''));
        const panoWrap = ts.querySelector('.town-pano-wrap');
        if (panoWrap && hasCjk(panoWrap.title || panoWrap.dataset.ctip)) {
          panoWrap.dataset.ctip = 'Click any structure in the town panorama to jump to its tab';
          panoWrap.removeAttribute('title');
        }
        const panoEn = {
          stables_town: {
            lbl: 'Stables',
            tip: b.stables_town ? 'Royal Stables (Built): +2 Daily Hero Movement' : 'Empty Plot: Build [Royal Stables] for +2 daily movement',
          },
          tavern: {
            lbl: 'Tavern',
            tip: b.tavern ? 'Hero Tavern (Click to hire secondary heroes)' : 'Empty Plot: Build [Hero Tavern] to hire up to 3 heroes',
          },
          barracks: {
            lbl: state.barracksUpgraded ? 'Elite Barracks ★' : 'Barracks',
            tip: state.barracksUpgraded ? 'Elite Guard Barracks (Upgraded · Click to recruit)' : 'Royal Barracks (Click to recruit or upgrade to Elite)',
          },
          citadel: {
            lbl: `${b.capitol ? 'Royal Capitol' : b.city_hall ? 'City Hall' : 'Royal Castle'}${b.grail_shrine ? ' · Grail' : ''}`,
            tip: `${b.castle_keep ? 'Grand Castle' : b.citadel ? 'Citadel Fortress' : 'Royal Castle'}${b.capitol ? ' · Royal Capitol' : b.city_hall ? ' · City Hall' : ''}`,
          },
          mage_guild_2: {
            lbl: b.mage_guild_3 ? 'Mage Guild III' : b.mage_guild_2 ? 'Mage Guild II' : 'Mage Guild',
            tip: b.mage_guild_3 ? 'Mage Guild Lv.3 (Tier-3 Spells & Dimension Door unlocked)' : b.mage_guild_2 ? 'Mage Guild Lv.2 (Tier-2 Spells & Town Portal unlocked)' : 'Empty Plot: Build [Mage Guild II/III] to unlock higher spells',
          },
          marketplace: {
            lbl: 'Market',
            tip: b.marketplace ? 'Kingdom Marketplace (Click to trade resources)' : 'Empty Plot: Build [Marketplace] to trade resources',
          },
          blacksmith: {
            lbl: 'Blacksmith',
            tip: b.blacksmith ? 'Royal Blacksmith (Click to purchase War Machines)' : 'Empty Plot: Build [Blacksmith] to buy Ballista & First Aid Tent',
          },
        };
        ts.querySelectorAll('.pano-node').forEach(node => {
          const info = panoEn[node.dataset.panoId];
          if (!info) return;
          const tEl = node.querySelector('title');
          if (tEl && hasCjk(tEl.textContent)) tEl.textContent = info.tip;
          const aLbl = node.getAttribute('aria-label');
          if (aLbl && hasCjk(aLbl)) node.setAttribute('aria-label', info.tip);
          const lEl = node.querySelector('.pano-lbl');
          if (lEl && hasCjk(lEl.textContent)) lEl.textContent = info.lbl;
        });
        const wkEl = ts.querySelector('.town-pano-week');
        if (wkEl && hasCjk(wkEl.textContent)) {
          const wk = state.weekEvent;
          wkEl.innerHTML = wk
            ? `✦ Astral Week: <b>${weekEventName(wk)}</b>${state.capturedCastles ? ` · 🏰 Castles ×${1 + state.capturedCastles}` : ''}`
            : `🏰 Strongholds Held: <b>${1 + (state.capturedCastles || 0)}</b>`;
        }
        if (liveTip && (hasCjk(liveTip.textContent) || hasCjk(liveTip.dataset.default))) {
          const builtCnt = Object.values(b).filter(Boolean).length + (state.barracksUpgraded ? 1 : 0);
          const defHtml = `Built <b>${builtCnt}</b>/12 structures · Hover or click any building to jump`;
          liveTip.dataset.default = defHtml;
          liveTip.innerHTML = defHtml;
        }
      }
      const panoSvg = ts.querySelector('.town-pano-svg');
      if (panoSvg) {
        panoSvg.setAttribute('role', 'group');
        panoSvg.setAttribute('aria-label', i18nT('castle.panoAria', '城镇全景交互建筑导航'));
      }
      const notifyBlueprintHover = (targetId) => {
        if (!this.isTownOpen()) return;
        helpers.onHighlightBuilding?.(targetId);
        helpers.onHoverBuilding?.(targetId);
        if (!helpers.onHighlightBuilding && !helpers.onHoverBuilding) {
          if (typeof helpers.townScene?.highlightBuilding === 'function') helpers.townScene.highlightBuilding(targetId);
          else helpers.townScene?.setHoverPlot?.(targetId);
        }
      };
      ts.querySelectorAll('.pano-node').forEach(node => {
        const tEl = node.querySelector('title');
        const tipTxt = tEl?.textContent?.trim() || node.dataset.ctip || node.dataset.panoId || '';
        if (tEl) tEl.remove();
        node.setAttribute('tabindex', '0');
        node.setAttribute('role', 'button');
        if (tipTxt) {
          node.dataset.ctip = tipTxt;
          node.setAttribute('aria-label', tipTxt);
        }
        const panoId = node.dataset.panoId || '';
        const showNodeTip = () => {
          if (panoId) notifyBlueprintHover(panoId);
          if (!liveTip) return;
          if (tipTxt) liveTip.innerHTML = `✦ <b>${tipTxt}</b>`;
        };
        const resetNodeTip = () => {
          notifyBlueprintHover(null);
          if (liveTip && liveTip.dataset.default) liveTip.innerHTML = liveTip.dataset.default;
        };
        const activateNode = () => {
          const targetTab = panoId === 'mage_guild_2' ? 'mage' : node.dataset.panoTab;
          dismissTownWhisper();
          this.setTownHoverInfo(null);
          if (panoId) {
            activeFocusBuildingId = panoId;
            if (targetTab === 'build') focusedBuildingId = panoId;
            helpers.onFocusBuilding?.(panoId);
            if (!helpers.onFocusBuilding) helpers.townScene?.focusBuilding?.(panoId);
          }
          const shouldCollapseBp = blueprintOpen && (typeof window !== 'undefined' && (window.innerWidth || 1280) < 960);
          if (shouldCollapseBp) blueprintOpen = false;
          if ((targetTab && (targetTab !== activeTab || drawerCollapsed)) || shouldCollapseBp) {
            if (targetTab) {
              activeTab = targetTab;
              drawerCollapsed = false;
            }
            playRichSfx('ui_tab');
            render();
            if (targetTab) {
              queueMicrotask(() => {
                ts.querySelector(`.tab-btn[data-tab="${targetTab}"]`)?.focus?.({ preventScroll: true });
              });
            }
          } else {
            if (panoId) syncFocusedPillVisuals(panoId);
            playRichSfx('ui_tab');
            showNodeTip();
          }
        };
        node.onclick = activateNode;
        node.onmouseenter = showNodeTip;
        node.onmouseleave = resetNodeTip;
        node.onfocus = showNodeTip;
        node.onblur = resetNodeTip;
        node.onkeydown = (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            activateNode();
          }
        };
      });
      const grailEl = ts.querySelector('.pano-grail');
      if (grailEl) {
        const gTip = en
          ? 'Grail Shrine of Sanctuary (Built · Click to recruit Archangels)'
          : '传说圣杯圣殿（已建成 · 点击招募圣殿天使）';
        grailEl.querySelector('title')?.remove();
        grailEl.setAttribute('tabindex', '0');
        grailEl.setAttribute('role', 'button');
        grailEl.dataset.ctip = gTip;
        grailEl.setAttribute('aria-label', gTip);
        const showGTip = () => { notifyBlueprintHover('grail_shrine'); if (liveTip) liveTip.innerHTML = `🏆 <b>${gTip}</b>`; };
        const resetGTip = () => { notifyBlueprintHover(null); if (liveTip && liveTip.dataset.default) liveTip.innerHTML = liveTip.dataset.default; };
        const activateGrail = () => {
          dismissTownWhisper();
          this.setTownHoverInfo(null);
          activeFocusBuildingId = 'grail_shrine';
          helpers.onFocusBuilding?.('grail_shrine');
          if (!helpers.onFocusBuilding) helpers.townScene?.focusBuilding?.('grail_shrine');
          const shouldCollapseBp = blueprintOpen && (typeof window !== 'undefined' && (window.innerWidth || 1280) < 960);
          if (shouldCollapseBp) blueprintOpen = false;
          if (activeTab !== 'recruit' || drawerCollapsed || shouldCollapseBp) {
            activeTab = 'recruit';
            drawerCollapsed = false;
            playRichSfx('ui_tab');
            render();
            queueMicrotask(() => {
              ts.querySelector('.tab-btn[data-tab="recruit"]')?.focus?.({ preventScroll: true });
            });
          } else {
            syncFocusedPillVisuals('grail_shrine');
            playRichSfx('ui_tab');
            showGTip();
          }
        };
        grailEl.onclick = activateGrail;
        grailEl.onmouseenter = showGTip;
        grailEl.onmouseleave = resetGTip;
        grailEl.onfocus = showGTip;
        grailEl.onblur = resetGTip;
        grailEl.onkeydown = (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            activateGrail();
          }
        };
      }
      const goTav = $('btn-go-build-tavern');
      if (goTav) goTav.onclick = () => { activeTab = 'build'; drawerCollapsed = false; playRichSfx('ui_tab'); render(); };
      ts.querySelectorAll('button[data-go-build]').forEach(btn => {
        btn.onclick = () => { activeTab = 'build'; drawerCollapsed = false; playRichSfx('ui_tab'); render(); };
      });
      ts.querySelectorAll('button[data-go-market]').forEach(btn => {
        btn.onclick = () => { activeTab = 'market'; drawerCollapsed = false; playRichSfx('ui_tab'); render(); };
      });

      // 兵营升级与城镇建筑建造共享执行器（避免与「第一笔王国投资」重复扣费/音效/横幅逻辑）
      const doUpgradeBarracks = () => {
        if (state.barracksUpgraded) return;
        if (!Object.entries(BARRACKS_COST).every(([k, v]) => (Number(state.res[k]) || 0) >= v)) return;
        const wasFirstInvest = isFirstInvestmentOpen;
        for (const [k, v] of Object.entries(BARRACKS_COST)) state.res[k] = Math.max(0, Math.floor((Number(state.res[k]) || 0) - v));
        state.barracksUpgraded = true;
        state.buildQueue = normalizeBuildQueue(state);
        playUiSfx('build');
        this.showTownBuildBanner(en ? 'Elite Royal Barracks' : '皇家精锐禁卫军兵营', 'sword', en ? 'All 5 Elite Guards & field promotion unlocked!' : '全部 5 种精锐部队招募与原地进阶已解锁！');
        this.toast(en ? 'Barracks upgraded! Elite Guards unlocked for recruitment & promotion.' : '兵营升级完成！精锐禁卫军开放招募与进阶', 'good');
        helpers.onBarracksUpgraded?.();
        helpers.townScene?.syncState?.(state, { justBuiltId: 'barracks' });
        onChange();
        render();
        if (wasFirstInvest) restoreInvestFocus(['#btn-upgrade-all:not([disabled])', 'button[data-type]:not([disabled])', '.tab-btn.active', '#btn-close-modal']);
      };
      const doBuildBuilding = (id) => {
        const b = TOWN_BUILDINGS[id];
        if (!b || bld[id]) return;
        const reqOk = (b.req || []).every(r => r === '__grail__' ? !!state.grailFound : !!bld[r]);
        const affordOk = Object.entries(b.cost || {}).every(([k, v]) => (Number(state.res[k]) || 0) >= v);
        if (!reqOk || !affordOk) return;
        const wasFirstInvest = isFirstInvestmentOpen;
        for (const [k, v] of Object.entries(b.cost)) state.res[k] = Math.max(0, Math.floor((Number(state.res[k]) || 0) - v));
        bld[id] = true;
        state.buildQueue = normalizeBuildQueue(state);
        playUiSfx('build');
        this.showTownBuildBanner(buildingName(id, b.name), b.icon, buildingDesc(id, b.desc));
        this.toast(en ? `[${buildingName(id, b.name)}] construction complete!` : `【${b.name}】建造完成！`, 'good');
        helpers.onBuild?.(id);
        if (helpers.townScene && helpers.townScene._justBuiltId !== id) {
          helpers.townScene.syncState?.(state, { justBuiltId: id });
        }
        onChange();
        render();
        if (wasFirstInvest) restoreInvestFocus(activeTab === 'recruit'
          ? ['#btn-recruit-all:not([disabled])', '#btn-up-barracks:not([disabled])', '.tab-btn.active', '#btn-close-modal']
          : ['#btn-advisor-smart-build:not([disabled])', '.tab-btn.active', '#btn-close-modal']);
      };

      // 兵营升级（单点去重：当 #btn-up-barracks 同时带 data-invest-barracks 时仅绑定一次 onclick）
      const upBtn = $('btn-up-barracks');
      if (upBtn) upBtn.onclick = doUpgradeBarracks;
      ts.querySelectorAll('button[data-invest-barracks]').forEach(btn => {
        if (btn !== upBtn) btn.onclick = doUpgradeBarracks;
      });

      // 招募部队
      ts.querySelectorAll('button[data-type]').forEach(btn => {
        btn.onclick = () => {
          const type = btn.dataset.type;
          const t = UNITS[type];
          const cost = effectiveUnitCost(type);
          let n = btn.dataset.n === 'max' ? maxAffCost(cost) : parseInt(btn.dataset.n);
          n = Math.min(n, maxAffCost(cost));
          if (n <= 0) return;
          const owned = hero.army.find(a => a.type === type);
          let evictedWeak = null;
          if (!owned && hero.army.length >= 7) {
            const evict = findEvictableWeakStack(hero.army, { type, count: n });
            if (!evict) {
              this.toast(en ? 'Army slots full (max 7 stacks).' : '英雄部队已满 7/7 格，请先驻防或合并', 'warn');
              return;
            }
            evictedWeak = hero.army.splice(evict.idx, 1)[0];
            addStackToGarrison(state, evictedWeak);
          }
          for (const [k, v] of Object.entries(cost)) state.res[k] -= v * n;
          if (owned) owned.count += n;
          else hero.army.push({ type, count: n });
          playUiSfx('recruit');
          if (evictedWeak) {
            const wNm = unitName(evictedWeak.type, UNITS[evictedWeak.type]?.name || evictedWeak.type);
            const uNm = unitName(type, t.name);
            this.toast(
              i18nT('castle.toast.evictRecruit', '⚔ 招募 {new}×{n}（残兵【{old}×{m}】已转城防驻军）')
                .replace('{new}', uNm)
                .replace('{n}', String(n))
                .replace('{old}', wNm)
                .replace('{m}', String(evictedWeak.count)),
              'good'
            );
          } else {
            this.toast(en ? `Recruited ${unitName(type, t.name)} ×${n}` : `招募了 ${t.name} x${n}`, 'good');
          }
          helpers.onRecruit?.(type, n);
          onChange();
          render();
        };
      });

      // 一键满募（优先高阶精锐与天使；7/7 满编时若新兵更强则自动腾退最弱残兵入驻城防）
      const recAllBtn = $('btn-recruit-all');
      if (recAllBtn) recAllBtn.onclick = () => {
        const order = [
          ...(bld.grail_shrine ? ['angel'] : []),
          ...(state.barracksUpgraded ? [...RECRUITABLE2].reverse() : [...RECRUITABLE].reverse()),
        ];
        const hired = [];
        const evictedList = [];
        for (const tp of order) {
          const owned = hero.army.find(a => a.type === tp);
          const cost = effectiveUnitCost(tp);
          const n = Math.min(maxAffCost(cost), 20);
          if (n <= 0) continue;
          if (!owned && hero.army.length >= 7) {
            const evict = findEvictableWeakStack(hero.army, { type: tp, count: n });
            if (!evict) continue;
            const weak = hero.army.splice(evict.idx, 1)[0];
            addStackToGarrison(state, weak);
            evictedList.push(weak);
          }
          for (const [k, v] of Object.entries(cost)) state.res[k] -= v * n;
          if (owned) owned.count += n;
          else hero.army.push({ type: tp, count: n });
          hired.push(`${unitName(tp, UNITS[tp].name)}+${n}`);
          helpers.onRecruit?.(tp, n);
        }
        if (!hired.length) {
          this.toast(en ? 'Insufficient resources or army full.' : '当前资源不足或英雄满编 7 格', 'warn');
          return;
        }
        playUiSfx('recruit');
        if (evictedList.length === 1 && hired.length === 1) {
          const w = evictedList[0];
          const [tpPlus] = hired;
          const mH = tpPlus.match(/^(.+)\+(\d+)$/);
          this.toast(
            i18nT('castle.toast.evictRecruit', '⚔ 招募 {new}×{n}（残兵【{old}×{m}】已转城防驻军）')
              .replace('{new}', mH ? mH[1] : tpPlus)
              .replace('{n}', mH ? mH[2] : '')
              .replace('{old}', unitName(w.type, UNITS[w.type]?.name || w.type))
              .replace('{m}', String(w.count)),
            'good'
          );
        } else if (evictedList.length > 0) {
          const evStr = evictedList.map(w => `${unitName(w.type, UNITS[w.type]?.name || w.type)}×${w.count}`).join(' · ');
          this.toast(
            en
              ? `⚔ Recruited All: ${hired.join(' · ')} (moved [${evStr}] to Garrison)`
              : `⚔ 一键满募完成：${hired.join(' · ')}（残兵【${evStr}】已转城防驻军）`,
            'good'
          );
        } else {
          this.toast(en ? `⚔ Recruited All: ${hired.join(' · ')}` : `⚔ 一键满募完成：${hired.join(' · ')}`, 'good');
        }
        onChange();
        render();
      };

      // 一键补兵（完全由 planSmartReinforce 驱动：队列预留/50%库存、专长加权、严格跳过淘汰基础阶）
      const autoRecEl = $('btn-auto-recruit');
      if (autoRecEl) autoRecEl.onclick = () => {
        const plan = planSmartReinforce(state);
        if (!plan.canExecute) {
          const hdNm = plan.reserveHeadId ? queueItemDisplayName(plan.reserveHeadId, en) : '';
          const msg = plan.reason === 'reserved_for_queue'
            ? i18nT('town.rec.smartDisQueue', '剩余资源已全部预留给队列【{head}】').replace('{head}', hdNm)
            : (plan.reason === 'army_full'
                ? i18nT('town.rec.smartDisFull', '军团 7/7 已满编，请先存入驻防或进阶现有兵种')
                : i18nT('town.rec.smartDisRes', '当前可用预算不足以招募 1 名兵种'));
          this.toast(msg, 'warn');
          return;
        }
        for (const k of ['gold', 'wood', 'ore']) {
          state.res[k] = Math.max(0, Math.floor((Number(state.res[k]) || 0) - (plan.cost[k] || 0)));
        }
        const added = [];
        for (const it of plan.items) {
          const owned = hero.army.find(a => a.type === it.type);
          if (owned) owned.count += it.count;
          else hero.army.push({ type: it.type, count: it.count });
          added.push(`${unitName(it.type, UNITS[it.type]?.name || it.type)}+${it.count}`);
          helpers.onRecruit?.(it.type, it.count);
        }
        playUiSfx('recruit');
        this.toast(i18nT('town.rec.smartDone', '⚡ 智能补兵完成：{items}（+{pwr} 战力）')
          .replace('{items}', added.join(' · '))
          .replace('{pwr}', String(plan.strategicPower)), 'good');
        onChange();
        render();
      };

      // 一键进阶麾下全部基础部队为精锐禁卫军
      const upAllEl = $('btn-upgrade-all');
      if (upAllEl) upAllEl.onclick = () => {
        const plan = [];
        const sum = {};
        for (const toType of RECRUITABLE2) {
          const fromType = UPGRADE_BASE[toType];
          const owned = hero.army.find(a => a.type === fromType);
          if (!owned || owned.count <= 0) continue;
          const toCost = effectiveUnitCost(toType), fromCost = UNITS[fromType].cost;
          for (const [k, v] of Object.entries(toCost)) {
            const d = Math.max(0, v - (fromCost[k] || 0)) * owned.count;
            if (d > 0) sum[k] = (sum[k] || 0) + d;
          }
          plan.push({ fromType, toType, count: owned.count });
        }
        if (!plan.length || !Object.entries(sum).every(([k, v]) => (state.res[k] || 0) >= v)) return;
        for (const [k, v] of Object.entries(sum)) state.res[k] -= v;
        let totalUp = 0;
        for (const it of plan) {
          const idx = hero.army.findIndex(a => a.type === it.fromType);
          if (idx < 0) continue;
          const cnt = hero.army[idx].count;
          hero.army.splice(idx, 1);
          const ex = hero.army.find(a => a.type === it.toType);
          if (ex) ex.count += cnt; else hero.army.push({ type: it.toType, count: cnt });
          totalUp += cnt;
          helpers.onRecruit?.(it.toType, cnt);
        }
        playRichSfx('upgrade_all');
        this.toast(en ? `★ Army Promoted! ${totalUp} troops upgraded to Elite Guards!` : `★ 全军焕新！共 ${totalUp} 名士兵一键进阶为皇家精锐禁卫军！`, 'good');
        onChange();
        render();
      };

      // 基础兵原地进阶为精锐兵
      ts.querySelectorAll('button[data-upgrade-from]').forEach(btn => {
        btn.onclick = () => {
          const from = btn.dataset.upgradeFrom, to = btn.dataset.upgradeTo;
          const idx = hero.army.findIndex(a => a.type === from);
          if (idx < 0) return;
          const cnt = hero.army[idx].count;
          const toCost = effectiveUnitCost(to), fromCost = UNITS[from].cost;
          const diff = {};
          for (const [k, v] of Object.entries(toCost)) {
            const d = Math.max(0, v - (fromCost[k] || 0)) * cnt;
            if (d > 0) diff[k] = d;
          }
          if (!Object.entries(diff).every(([k, v]) => (state.res[k] || 0) >= v)) return;
          for (const [k, v] of Object.entries(diff)) state.res[k] -= v;
          hero.army.splice(idx, 1);
          const existing = hero.army.find(a => a.type === to);
          if (existing) existing.count += cnt;
          else hero.army.push({ type: to, count: cnt });
          playRichSfx('build');
          this.toast(en ? `${unitName(from, UNITS[from].name)} ×${cnt} promoted to [${unitName(to, UNITS[to].name)}]!` : `${UNITS[from].name} x${cnt} 已全员进阶为【${UNITS[to].name}】！`, 'good');
          helpers.onRecruit?.(to, cnt);
          onChange();
          render();
        };
      });

      // 城堡驻防存入 / 取出 / 全部移入英雄
      ts.querySelectorAll('[data-g-put]').forEach(btn => {
        btn.onclick = () => {
          const ai = Number(btn.dataset.gPut);
          if (hero.army.length <= 1 || !hero.army[ai]) return;
          const st = hero.army.splice(ai, 1)[0];
          const g = state.garrison || (state.garrison = []);
          const ex = g.find(x => x.type === st.type);
          if (ex) ex.count += st.count; else g.push(st);
          selectedSlot = null;
          playRichSfx('formation');
          onChange(); render();
        };
      });
      ts.querySelectorAll('[data-g-take]').forEach(btn => {
        btn.onclick = () => {
          const gi = Number(btn.dataset.gTake);
          const g = state.garrison || [];
          const st = g[gi];
          if (!st) return;
          const ex = hero.army.find(x => x.type === st.type);
          if (!ex && hero.army.length >= 7) { this.toast(en ? 'Hero army slots full (max 7 stacks).' : '英雄部队栏位已满（上限 7 队）', 'warn'); return; }
          g.splice(gi, 1);
          if (ex) ex.count += st.count; else hero.army.push(st);
          selectedSlot = null;
          playRichSfx('horn');
          onChange(); render();
        };
      });
      const doTakeAllGarrison = () => {
        const g = state.garrison || [];
        let moved = 0;
        for (let gi = g.length - 1; gi >= 0; gi--) {
          const st = g[gi];
          const ex = hero.army.find(x => x.type === st.type);
          if (ex) { ex.count += st.count; g.splice(gi, 1); moved++; }
          else if (hero.army.length < 7) { hero.army.push(st); g.splice(gi, 1); moved++; }
        }
        selectedSlot = null;
        if (moved) { playRichSfx('horn'); this.toast(en ? `Transferred ${moved} garrison stack(s) into hero's army!` : `已将 ${moved} 支驻防部队全部编入英雄军团！`, 'good'); onChange(); render(); }
        else this.toast(en ? 'Hero army slots full (max 7 stacks).' : '英雄部队栏位已满（上限 7 队）', 'warn');
      };
      const gTakeAll = $('btn-g-take-all');
      if (gTakeAll) gTakeAll.onclick = doTakeAllGarrison;
      ts.querySelectorAll('[data-g-take-all]').forEach(b => { b.onclick = doTakeAllGarrison; });

      // 建造城镇建筑（同步触发 TownScene3D 实时 3D 建筑拔地而起！）
      ts.querySelectorAll('button[data-build]').forEach(btn => {
        btn.onclick = () => doBuildBuilding(btn.dataset.build);
      });

      // 建造队列加入 / 移出（含前置自动拓扑展开与依赖级联移除）
      ts.querySelectorAll('[data-queue-add]').forEach(btn => {
        btn.onclick = () => {
          const targetId = btn.dataset.queueAdd;
          const resAdd = resolveBuildQueueAddition(state, targetId);
          if (!resAdd.ok) {
            const msg = resAdd.reason === 'full'
              ? i18nT('town.queue.fullToast', '队列已满（需 {need} 格，剩 {free} 格），请先移出已有项目')
                  .replace('{need}', String(resAdd.needSlots))
                  .replace('{free}', String(resAdd.freeSlots))
              : i18nT('town.queue.cantAddToast', '当前项目无法排入建造队列');
            this.toast(msg, 'warn');
            return;
          }
          state.buildQueue = resAdd.queue;
          playRichSfx('ui_tab');
          const chainTxt = resAdd.added.map(aid => queueItemDisplayName(aid, en)).join(' → ');
          this.toast(i18nT('town.queue.addedToast', '已排入建造队列：{chain}').replace('{chain}', chainTxt), 'good');
          onChange();
          render();
          restoreInvestFocus([`[data-queue-remove="${targetId}"]:not([disabled])`, '#btn-advisor-smart-build:not([disabled])', '.tab-btn.active']);
        };
      });
      ts.querySelectorAll('[data-queue-remove]').forEach(btn => {
        btn.onclick = () => {
          const targetId = btn.dataset.queueRemove;
          const resRm = removeFromBuildQueue(state, targetId);
          if (!resRm.removed.length) return;
          state.buildQueue = resRm.queue;
          playRichSfx('ui_tab');
          const rmTxt = resRm.removed.map(rid => queueItemDisplayName(rid, en)).join(en ? ', ' : '、');
          const msg = resRm.removed.length > 1
            ? i18nT('town.queue.removedCascadeToast', '已移出队列（含依赖项）：{items}').replace('{items}', rmTxt)
            : i18nT('town.queue.removedToast', '已从队列移出：{items}').replace('{items}', rmTxt);
          this.toast(msg, 'good');
          onChange();
          render();
          restoreInvestFocus(['[data-queue-remove]:not([disabled])', `[data-queue-add="${targetId}"]:not([disabled])`, '.tab-btn.active']);
        };
      });

      // 酒馆招将 & 吟游诗人传闻
      const rmBtn = $('btn-tavern-rumor');
      if (rmBtn) rmBtn.onclick = () => { rumorIdx++; playRichSfx('ui_tab'); render(); };
      ts.querySelectorAll('button[data-hire]').forEach(btn => {
        btn.onclick = () => {
          const th = TAVERN_HEROES.find(x => x.id === btn.dataset.hire);
          if (!th || state.res.gold < th.cost) return;
          if (helpers.onHireHero?.(th)) {
            playUiSfx('tavern_hire');
            onChange();
            render();
          }
        };
      });

      // 市场交易（受光复敌方要塞数量加成：经典 H3 多城商贸优待汇率，严格防止负值/NaN/小数）
      const sanitizeRes = () => {
        for (const rk of ['gold', 'wood', 'ore']) {
          const raw = Number(state.res?.[rk]);
          state.res[rk] = Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
        }
      };
      const capMktOp = Math.min(2, state.capturedCastles || 0);
      const buyR = 350 - capMktOp * 50;
      const sellR = 300 + capMktOp * 60;
      const autoBalBtn = $('btn-market-autobal');
      if (autoBalBtn) autoBalBtn.onclick = () => {
        sanitizeRes();
        const curQueue = normalizeBuildQueue(state);
        const nid = curQueue.length > 0
          ? curQueue[0]
          : (classBuildPrio.find(isBuildPrioItemReady) || null);
        const nb = nid === 'barracks'
          ? getQueueItemMeta('barracks')
          : (nid ? TOWN_BUILDINGS[nid] : null);
        if (!nb) return;
        const nbName = nb.isBarracks ? queueItemDisplayName('barracks', en) : buildingName(nb.id, nb.name);
        const wp = Math.ceil(Math.max(0, (nb.cost.wood || 0) - state.res.wood) / 2);
        const op = Math.ceil(Math.max(0, (nb.cost.ore || 0) - state.res.ore) / 2);
        const costG = (wp + op) * buyR;
        if (costG <= 0 || state.res.gold < costG) return;
        state.res.gold = Math.max(0, state.res.gold - costG);
        state.res.wood += wp * 2;
        state.res.ore += op * 2;
        playUiSfx('coin_trade');
        this.toast(en
          ? `⚖ Auto-balanced materials for [${nbName}] (${wp ? `+${wp * 2} Wood ` : ''}${op ? `+${op * 2} Ore` : ''}, cost ${costG}g)!`
          : `⚖ 已为【${nbName}】一键补齐建材（${wp ? `+${wp * 2}木 ` : ''}${op ? `+${op * 2}矿` : ''}，耗 ${costG} 金）！`, 'good');
        onChange();
        render();
      };
      ts.querySelectorAll('button[data-trade]').forEach(btn => {
        btn.onclick = () => {
          sanitizeRes();
          const act = btn.dataset.trade;
          if (act === 'buy_wood' && state.res.gold >= buyR) { state.res.gold -= buyR; state.res.wood += 2; }
          else if (act === 'buy_wood_bulk' && state.res.gold >= buyR * 3) { state.res.gold -= buyR * 3; state.res.wood += 6; }
          else if (act === 'buy_ore' && state.res.gold >= buyR) { state.res.gold -= buyR; state.res.ore += 2; }
          else if (act === 'buy_ore_bulk' && state.res.gold >= buyR * 3) { state.res.gold -= buyR * 3; state.res.ore += 6; }
          else if (act === 'sell_wood' && state.res.wood >= 3) { state.res.wood -= 3; state.res.gold += sellR; }
          else if (act === 'sell_wood_bulk' && state.res.wood >= 9) { state.res.wood -= 9; state.res.gold += sellR * 3; }
          else if (act === 'sell_ore' && state.res.ore >= 3) { state.res.ore -= 3; state.res.gold += sellR; }
          else if (act === 'sell_ore_bulk' && state.res.ore >= 9) { state.res.ore -= 9; state.res.gold += sellR * 3; }
          else return;
          sanitizeRes();
          playUiSfx('coin_trade');
          onChange();
          render();
        };
      });

      // 购置战争器械
      ts.querySelectorAll('button[data-wm]').forEach(btn => {
        btn.onclick = () => {
          sanitizeRes();
          const m = WAR_MACHINES[btn.dataset.wm];
          if (!m || wm[m.id]) return;
          if (!Object.entries(m.cost || {}).every(([k, v]) => (Number(state.res[k]) || 0) >= v)) return;
          for (const [k, v] of Object.entries(m.cost)) state.res[k] = Math.max(0, Math.floor((Number(state.res[k]) || 0) - v));
          wm[m.id] = true;
          playUiSfx('anvil_forge');
          this.toast(en ? `Purchased War Machine: [${warMachineName(m.id, m.name)}]!` : `购置战争器械【${m.name}】！`, 'good');
          helpers.onBuyWarMachine?.(m.id);
          onChange();
          render();
        };
      });

      // 皇家神器锻造炉（把中后期多余木材/矿石熔铸为全王国未拥有高阶神器）
      const forgeBtn = $('btn-forge-relic');
      if (forgeBtn) forgeBtn.onclick = () => {
        if (state.res.gold < 2000 || state.res.wood < 6 || state.res.ore < 6) return;
        const owned = getKingdomOwnedArtifacts(state);
        const pool = Object.keys(ARTIFACTS_FULL).filter(k => !owned.has(k) && ARTIFACTS_FULL[k].rarity !== 'common');
        if (!pool.length) { this.toast(en ? 'You already own every high-tier legendary relic in the realm!' : '你已集齐大陆所有高阶传说神器！', 'good'); return; }
        state.res.gold -= 2000; state.res.wood -= 6; state.res.ore -= 6;
        const ak = pool[Math.floor(Math.random() * pool.length)];
        const a = ARTIFACTS_FULL[ak];
        helpers.onForgeArtifact?.(ak);
        if (!helpers.onForgeArtifact) helpers.onBuyArtifact?.(ak);
        playUiSfx('anvil_forge');
        this.toast(en ? `🔥 Relic Forged! Master Smith crafted & equipped [${artifactName(ak, a.name)}]!` : `🔥 神器出炉！铁匠宗师为你锻造了【${a.name}】并立即装备！`, 'good');
        onChange();
        render();
      };

      // 商行每日刷新货品（500金，每日限一次，全王国去重并保底 1 席补套）
      const restockBtn = $('btn-market-restock');
      if (restockBtn) restockBtn.onclick = () => {
        if (state.res.gold < 500 || state._marketRerollDay === state.day) return;
        state.res.gold -= 500;
        state._marketRerollDay = state.day;
        state.marketArtifacts = rollRestockArtifacts(state);
        state.marketSold = {};
        playUiSfx('coin_trade');
        this.toast(en ? '🔄 Royal Caravan delivered 3 fresh legendary relics!' : '🔄 皇家商队送来 3 件全新传奇货品！', 'good');
        onChange();
        render();
      };

      // 宝物商行购入与出售
      const ART_PRICE_BIND = { common: 900, rare: 1800, epic: 3200, legendary: 4800 };
      ts.querySelectorAll('button[data-buy-art]').forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.buyArt);
          const mStock = state.marketArtifacts || ['ring_haste', 'crown_kings', 'dragon_blade'];
          const ak = mStock[idx];
          const a = ARTIFACTS_FULL[ak];
          if (!a) return;
          state.marketSold = state.marketSold || {};
          if (state.marketSold[idx]) return;
          const price = ART_PRICE_BIND[a.rarity] || 1800;
          if (state.res.gold < price) return;
          state.res.gold -= price;
          state.marketSold[idx] = true;
          helpers.onBuyArtifact?.(ak);
          playUiSfx('coin_trade');
          this.toast(en ? `Purchased & equipped [${artifactName(ak, a.name)}]!` : `在宝物商行购得【${a.name}】并立即装备！`, 'good');
          onChange();
          render();
        };
      });
      ts.querySelectorAll('button[data-sell-stash]').forEach(btn => {
        btn.onclick = () => {
          if (btn.disabled) return;
          btn.disabled = true;
          const si = Number(btn.dataset.sellStash);
          const expectedKey = btn.dataset.sellKey;
          if (!Array.isArray(state.relicStash) || state.relicStash[si] !== expectedKey) {
            btn.disabled = false;
            return;
          }
          const val = Math.round((ART_PRICE_BIND[ARTIFACTS_FULL[expectedKey]?.rarity] || 900) * 0.5);
          if (helpers.onSellStashArtifact) {
            if (helpers.onSellStashArtifact(si, expectedKey, val) === false) {
              btn.disabled = false;
              return;
            }
          } else {
            state.relicStash.splice(si, 1);
            state.res.gold = (state.res.gold || 0) + val;
          }
          playUiSfx('coin_trade');
          this.toast(en ? `Sold [${artifactName(expectedKey, ARTIFACTS_FULL[expectedKey]?.name || expectedKey)}] from Stash for +${val} Gold` : `出售行囊【${ARTIFACTS_FULL[expectedKey]?.name || expectedKey}】换得金币 +${val}`, 'good');
          onChange();
          render();
        };
      });
      ts.querySelectorAll('button[data-sell-art]').forEach(btn => {
        btn.onclick = () => {
          if (btn.disabled) return;
          btn.disabled = true;
          const ai = Number(btn.dataset.sellArt);
          const ak = (hero.artifacts || [])[ai];
          if (!ak) { btn.disabled = false; return; }
          const val = Math.round((ART_PRICE_BIND[ARTIFACTS_FULL[ak]?.rarity] || 900) * 0.5);
          if (helpers.onSellArtifact && helpers.onSellArtifact(ak, val) === false) {
            btn.disabled = false;
            return;
          }
          playUiSfx('coin_trade');
          this.toast(en ? `Sold [${artifactName(ak, ARTIFACTS_FULL[ak]?.name || ak)}] for +${val} Gold` : `出售【${ARTIFACTS_FULL[ak]?.name || ak}】换得金币 +${val}`, 'good');
          onChange();
          render();
        };
      });

      this._townRerender = render;
      this._modalRerender = render;
      this._syncTownDrawerClearance();
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => this._syncTownDrawerClearance());
    };

    this._townState = state;
    this._townHelpers = helpers;
    this._townOnClose = () => { helpers.onCloseCastle?.(); };
    this._townController = {
      setTab: (tab) => {
        if (!['recruit', 'build', 'mage', 'tavern', 'market', 'garrison'].includes(tab)) return false;
        activeTab = tab;
        drawerCollapsed = false;
        this.setTownHoverInfo(null);
        render();
        return true;
      },
      selectBuilding: (bid) => {
        const id = String(bid || '');
        if (!id) return false;
        dismissTownWhisper();
        const bld = getBld();
        const isBuilt = id === 'barracks' || id === 'citadel' || id === 'mage_guild_2' ? true : !!bld[id];
        activeFocusBuildingId = id;
        activeTab = (!isBuilt && TOWN_BUILDINGS[id]) ? 'build' : (plotToTab[id] || 'build');
        drawerCollapsed = false;
        if (activeTab === 'build') focusedBuildingId = id;
        this.setTownHoverInfo(null);
        playRichSfx('ui_tab');
        render();
        return true;
      },
      setDrawerCollapsed: (collapsed) => {
        drawerCollapsed = !!collapsed;
        this.setTownHoverInfo(null);
        render();
        return true;
      },
      setBlueprintOpen: (open) => {
        blueprintOpen = !!open;
        this.setTownHoverInfo(null);
        render();
        return true;
      },
      setCamPreset: (preset) => {
        if (!preset) return false;
        activeCamPreset = String(preset);
        render();
        return true;
      },
      setCastleIdx: (idx) => {
        if (!Number.isInteger(idx) || idx < 0) return false;
        activeCastleIdx = idx;
        this.setTownHoverInfo(null);
        render();
        return true;
      },
      toggleShowcase: (force) => {
        showcaseMode = typeof force === 'boolean' ? force : !showcaseMode;
        this.setTownHoverInfo(null);
        playRichSfx('ui_tab');
        render();
        return showcaseMode;
      },
    };
    render();
  }

  maxAffordable(state, t) {
    let m = Infinity;
    for (const [k, v] of Object.entries(t.cost || {})) {
      if (!(v > 0)) continue;
      const have = Number(state.res?.[k]);
      const safeHave = Number.isFinite(have) ? Math.max(0, Math.floor(have)) : 0;
      m = Math.min(m, Math.floor(safeHave / v));
    }
    return m === Infinity ? 0 : Math.max(0, m);
  }

  // ---------- 英雄详细档案面板（属性/专长/宝物套装/编队调整/英雄换兵） ----------
  openHeroSheet(state, onChange, helpers = {}) {
    const { onSwitchHero, onTransferArmy, onUnequipArtifact, onEquipFromStash, onEquipResonances, onPullAllyArtifact } = helpers || {};
    const render = () => {
      const h = state.hero;
      const cls = HERO_CLASSES[h.classId];
      const arts = h.artifacts || [];
      const stash = state.relicStash || [];
      const otherHeroes = (state.heroes || []).filter(x => x && x !== h);
      // 计算已激活的套装（按不同组件去重）
      const setSummary = getHeroSetSummary(h);
      const setCounts = setSummary.setCounts;
      const enHs = getLang() === 'en';
      const setEntries = Object.entries(ARTIFACT_SETS);
      const resMatches = findStashResonanceMatches(h, stash);
      // Phase 15: 神器套装进度速览条（2 层极简布局：总加成条 + 进度条，全王国缺件定位 + 一键凑套/调来凑套）
      const setAllKeys = {};
      for (const [ak, ad] of Object.entries(ARTIFACTS_FULL)) {
        if (ad?.set) (setAllKeys[ad.set] ||= []).push(ak);
      }
      const ownedSet = new Set(arts);
      const progressSets = setEntries
        .map(([sk, sv]) => ({ sk, sv, c: setCounts[sk] || 0, need: sv.need || 2, keys: setAllKeys[sk] || [] }))
        .filter(x => x.c > 0)
        .sort((a, b) => (b.c >= b.need ? 1 : 0) - (a.c >= a.need ? 1 : 0) || b.c - a.c);
      const resBtnHtml = (resMatches.plan.length > 0 && onEquipResonances)
        ? (() => {
            let label;
            if (resMatches.plan.length === 1) {
              const sk = resMatches.plan[0].setKey;
              const sNm = artifactSetName(sk, ARTIFACT_SETS[sk]?.name || sk);
              label = i18nT('hero.set.equipOne', '✦ 一键凑齐【{set}】').replace('{set}', sNm);
            } else {
              label = i18nT('hero.set.equipMany', '✦ 一键激活 {n} 套').replace('{n}', String(resMatches.plan.length));
            }
            return `<button type="button" id="btn-equip-resonances" class="btn-gold btn-sm" data-equip-resonances="1">${label}</button>`;
          })()
        : '';
      const setProgressStripHtml = progressSets.length
        ? `<div id="hero-set-progress-strip" class="hs-set-strip">` +
          `<div class="hs-set-strip-head"><span class="hs-set-strip-title">${enHs ? 'Set Progress' : '套装进度'}</span>${resBtnHtml}</div>` +
          progressSets.map(({ sk, sv, c, need, keys }) => {
            const done = c >= need;
            const sNm = artifactSetName(sk, sv.name);
            const sBrief = enHs
              ? artifactSetDesc(sk, sv.desc).replace(/^2 pcs:\s*/i, '')
              : sv.desc.replace(/^集齐\s*\d+\s*件：/, '');
            const pieceChips = keys.map(ak => {
              const nm = artifactName(ak, ARTIFACTS_FULL[ak]?.name || ak);
              if (ownedSet.has(ak)) {
                return `<span class="hs-piece-chip is-owned">✔ ${nm}</span>`;
              }
              if (stash.includes(ak)) {
                return `<span class="hs-piece-chip is-stash">🎒 ${nm} (${i18nT('hero.set.stashTag', '行囊')})</span>`;
              }
              const allyOwner = otherHeroes.find(oh => (oh.artifacts || []).includes(ak));
              if (allyOwner) {
                const allyNm = heroShortName(allyOwner);
                const pullLbl = i18nT('hero.set.pull', '调来凑套');
                const pullAria = enHs ? `Pull ${nm} from ${allyNm}` : `从${allyNm}调来${nm}凑套`;
                const pullBtn = onPullAllyArtifact
                  ? `<button type="button" class="btn-gold btn-sm hs-pull-btn" data-pull-ally="${escHtmlUi(allyOwner.id)}" data-pull-art="${escHtmlUi(ak)}" aria-label="${escHtmlUi(pullAria)}" title="${escHtmlUi(pullAria)}">⇄ ${pullLbl}</button>`
                  : '';
                return `<span class="hs-piece-chip is-ally">🧭 ${nm} (${allyNm})</span>${pullBtn}`;
              }
              return `<span class="hs-piece-chip is-missing">◇ ${nm}</span>`;
            }).join('');
            return `<div class="hs-set-strip-item ${done ? 'is-complete' : 'is-partial'}" data-set-progress="${sk}" data-set-complete="${done ? '1' : '0'}">
              <div class="hs-set-strip-top">
                <span class="hs-set-strip-name">${done ? '★' : '◆'} ${sNm}</span>
                <span class="hs-set-strip-count">${c}/${need}${done ? ` · ${i18nT('hero.set.activeShort', '已激活')}` : ''}</span>
              </div>
              <div class="hs-set-strip-pieces">${pieceChips}</div>
              <div class="hs-set-strip-bonus">✦ ${sBrief}</div>
            </div>`;
          }).join('') + `</div>`
        : `<div id="hero-set-progress-strip" class="hs-set-strip-empty">${i18nT('hero.set.stripEmpty', '◇ 装备 2 件同系传奇神器即可激活套装共鸣')}</div>`;

      // Wave 30: 英雄档案装备宝物 + 传奇套装总属性加成速览条
      const rTot = {
        atk: 0, def: 0, mp: 0, spellPct: 0, battleSpd: 0, move: 0,
        goldDay: 0, moralePct: 0, luckPct: 0, dmgReduce: 0, dmgPct: 0, rangedBonus: 0, healPct: 0, mpDiscount: 0,
      };
      for (const ak of arts) {
        const e = ARTIFACTS_FULL[ak]?.eff || {};
        if (e.atk) rTot.atk += e.atk;
        if (e.def) rTot.def += e.def;
        if (e.mp) rTot.mp += e.mp;
        if (e.spellPct) rTot.spellPct += Math.round(e.spellPct * 100);
        if (e.battleSpd) rTot.battleSpd += e.battleSpd;
        if (e.move) rTot.move += e.move;
        if (e.goldDay) rTot.goldDay += e.goldDay;
        if (e.moralePct) rTot.moralePct += Math.round(e.moralePct * 100);
        if (e.luckPct) rTot.luckPct += Math.round(e.luckPct * 100);
        if (e.dmgReduce) rTot.dmgReduce += Math.round(e.dmgReduce * 100);
        if (e.rangedBonus) rTot.rangedBonus += Math.round(e.rangedBonus * 100);
        if (e.healPct) rTot.healPct += Math.round(e.healPct * 100);
      }
      let activeSetsN = 0;
      for (const [sk, sv] of Object.entries(ARTIFACT_SETS)) {
        if ((setCounts[sk] || 0) >= sv.need) {
          activeSetsN++;
          const b = sv.bonus || {};
          if (b.atk) rTot.atk += b.atk;
          if (b.def) rTot.def += b.def;
          if (b.spellPct) rTot.spellPct += Math.round(b.spellPct * 100);
          if (b.battleSpd) rTot.battleSpd += b.battleSpd;
          if (b.moralePct) rTot.moralePct += Math.round(b.moralePct * 100);
          if (b.luckPct) rTot.luckPct += Math.round(b.luckPct * 100);
          if (b.dmgPct) rTot.dmgPct += Math.round(b.dmgPct * 100);
          if (b.rangedBonus) rTot.rangedBonus += Math.round(b.rangedBonus * 100);
          if (b.mpDiscount) rTot.mpDiscount += b.mpDiscount;
        }
      }
      const relicTotalPills = [];
      if (rTot.atk) relicTotalPills.push(`<span class="hs-rt-chip is-atk">${enHs ? `+${rTot.atk} ATK` : `攻 +${rTot.atk}`}</span>`);
      if (rTot.def) relicTotalPills.push(`<span class="hs-rt-chip is-def">${enHs ? `+${rTot.def} DEF` : `防 +${rTot.def}`}</span>`);
      if (rTot.spellPct) relicTotalPills.push(`<span class="hs-rt-chip is-sp">${enHs ? `+${rTot.spellPct}% SP` : `法威 +${rTot.spellPct}%`}</span>`);
      if (rTot.mp) relicTotalPills.push(`<span class="hs-rt-chip is-mp">${enHs ? `+${rTot.mp} MP` : `魔 +${rTot.mp}`}</span>`);
      if (rTot.battleSpd) relicTotalPills.push(`<span class="hs-rt-chip is-spd">${enHs ? `+${rTot.battleSpd} SPD` : `速 +${rTot.battleSpd}`}</span>`);
      if (rTot.move) relicTotalPills.push(`<span class="hs-rt-chip is-move">${enHs ? `+${rTot.move} Move` : `移动 +${rTot.move}`}</span>`);
      if (rTot.goldDay) relicTotalPills.push(`<span class="hs-rt-chip is-gold">${enHs ? `+${rTot.goldDay}g/d` : `金 +${rTot.goldDay}/天`}</span>`);
      if (rTot.moralePct) relicTotalPills.push(`<span class="hs-rt-chip is-morale">${enHs ? `+${rTot.moralePct}% Morale` : `士气 +${rTot.moralePct}%`}</span>`);
      if (rTot.luckPct) relicTotalPills.push(`<span class="hs-rt-chip is-luck">${enHs ? `+${rTot.luckPct}% Luck` : `幸运 +${rTot.luckPct}%`}</span>`);
      if (rTot.dmgPct) relicTotalPills.push(`<span class="hs-rt-chip is-atk">${enHs ? `+${rTot.dmgPct}% DMG` : `伤害 +${rTot.dmgPct}%`}</span>`);
      if (rTot.dmgReduce) relicTotalPills.push(`<span class="hs-rt-chip is-def">${enHs ? `-${rTot.dmgReduce}% Taken` : `减伤 ${rTot.dmgReduce}%`}</span>`);
      if (rTot.rangedBonus) relicTotalPills.push(`<span class="hs-rt-chip is-atk">${enHs ? `+${rTot.rangedBonus}% Ranged` : `远程 +${rTot.rangedBonus}%`}</span>`);
      if (rTot.healPct) relicTotalPills.push(`<span class="hs-rt-chip is-luck">${enHs ? `+${rTot.healPct}% Heal` : `治疗 +${rTot.healPct}%`}</span>`);
      if (rTot.mpDiscount) relicTotalPills.push(`<span class="hs-rt-chip is-mp">${enHs ? `-${rTot.mpDiscount} Spell MP` : `耗魔 -${rTot.mpDiscount}`}</span>`);
      const relicTotalStripHtml = `<div id="hero-relic-total-strip" class="hs-relic-total-strip ${relicTotalPills.length ? 'has-bonuses' : 'is-empty'}">
        <span class="hs-rt-head">✦ ${i18nT('hero.relicTotal', '宝物总加成')}${activeSetsN > 0 ? ` <b class="hs-rt-set-tag">★ ${i18nT('hero.setActiveCount', '{n} 套共鸣激活').replace('{n}', String(activeSetsN))}</b>` : ''}</span>
        <div class="hs-rt-pills">${relicTotalPills.length ? relicTotalPills.join('') : `<span class="hs-rt-none">${i18nT('hero.relicNone', '暂未装备宝物 · 探索奇观或宝物商行获取')}</span>`}</div>
      </div>`;

      // 实时汇总士气率 / 幸运率 / 法术增幅（整合技能+职业+城镇建筑+宝物+套装+周天象）
      let moralePct = (h.skills?.leadership || 0) * 8 + (state.buildings?.tavern ? 3 : 0) + (state.buildings?.castle_keep ? 5 : 0) + Math.round((state.weekEvent?.moraleTemp || 0) * 100);
      let luckPct = (h.skills?.luck || 0) * 10 + Math.round((state.weekEvent?.luckTemp || 0) * 100);
      let spellPct = (h.skills?.sorcery || 0) * 15 + Math.round((cls?.spellBonus || 0) * 100) + (state.buildings?.mage_guild_3 ? 15 : 0);
      for (const ak of arts) {
        const e = ARTIFACTS_FULL[ak]?.eff || {};
        if (e.moralePct) moralePct += Math.round(e.moralePct * 100);
        if (e.luckPct) luckPct += Math.round(e.luckPct * 100);
        if (e.spellPct) spellPct += Math.round(e.spellPct * 100);
      }
      for (const [sk, sv] of Object.entries(ARTIFACT_SETS)) {
        if ((setCounts[sk] || 0) >= sv.need) {
          if (sv.bonus.moralePct) moralePct += Math.round(sv.bonus.moralePct * 100);
          if (sv.bonus.luckPct) luckPct += Math.round(sv.bonus.luckPct * 100);
          if (sv.bonus.spellPct) spellPct += Math.round(sv.bonus.spellPct * 100);
        }
      }

      const skillsHtml = Object.entries(h.skills || {}).filter(([, v]) => v > 0)
        .map(([k, v]) => {
          const nk = normalizeSkillKey(k);
          const skDef = SKILLS[nk] || SKILLS[k];
          const sm = SKILL_META[nk] || SKILL_META[k] || {};
          const maxLv = skDef?.max || 3;
          const maxed = v >= maxLv;
          const pipsHtml = this._renderSkillPips(v, maxLv);
          const gmTag = i18nT('skill.gmTag', '✦ 宗师质变');
          const sNm = skillName(nk, skDef?.name || '');
          const sDesc = skillDesc(nk, skDef?.desc || '');
          const pTitle = skillPerkTitle(nk, sm.perkTitle || '');
          const pDesc = skillPerkDesc(nk, sm.perkDesc || '');
          return `<div class="stat-box skill-badge-box ${maxed ? 'skill-box-gm' : ''}" data-skill-key="${nk}" data-skill-lv="${v}" title="${maxed ? (pDesc || sDesc) : sDesc}">
            <div class="sk-box-main">
              <span class="sk-box-title">${icon(sm.icon || 'star', 14)} <b>${sNm}</b></span>
              <b class="sk-lv-num">Lv.${v}/${maxLv}</b>
            </div>
            <div class="sk-box-pips-row">
              ${pipsHtml}
              ${maxed ? `<span class="sk-gm-chip">${gmTag}${pTitle ? ` · ${pTitle}` : ''}</span>` : ''}
            </div>
            ${maxed && pDesc ? `<div class="sk-box-perk">${pDesc}</div>` : `<div class="sk-box-desc">${sDesc}</div>`}
          </div>`;
        }).join('')
        || `<div style="font-size:12px;color:var(--text-dim)">${enHs ? 'No skills learned yet — level up to choose mastery' : '尚未习得技能，升级后可选择'}</div>`;

      const curForm = h.formation || 'balanced';
      const fDef = FORMATIONS[curForm] || FORMATIONS.balanced;
      // 3x8 迷你六角排布示意图（直观展示远程/前锋在战场左翼的落位！）
      const fCells = [];
      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 3; c++) {
          const si = fDef.slots.findIndex(([sc, sr]) => sc === c && sr === r);
          const isRangedSlot = fDef.rangedFirst && si === 0;
          const bg = si >= 0
            ? (isRangedSlot ? '#fbbf24' : '#3b82f6')
            : 'rgba(255,255,255,.06)';
          fCells.push(`<span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:14px;border-radius:3px;font-size:9px;font-weight:700;background:${bg};color:${si >= 0 ? '#0c0a07' : 'transparent'};margin-left:${r % 2 ? '8px' : '0'}">${si >= 0 ? (isRangedSlot ? (enHs ? 'R' : '弓') : si + 1) : '·'}</span>`);
        }
      }
      const formGridHtml = `<div class="form-mini-grid" style="display:grid;grid-template-columns:repeat(3,22px);gap:2px 4px;padding:6px 10px;background:rgba(12,9,5,.65);border:1px solid rgba(118,92,41,.38);border-radius:6px;flex-shrink:0" title="${enHs ? 'Left-wing battle deployment preview (gold = safe ranged corner)' : '左翼战场部署示意（数字为部队序号，金色为远程安全角位）'}">${fCells.join('')}</div>`;
      const ultEnDesc = {
        holy_rally: 'Grants all allies +2 ATK/DEF and 2 rds of Bless (1/battle).',
        arcane_surge: 'Restores +10 MP and resets your spellcast for this round (1/battle).',
        arrow_rain: 'Unleashes an armor-piercing volley striking all enemy stacks (1/battle).',
        iron_charge: 'Grants all allies +3 Speed and +20% melee damage for 2 rounds (1/battle).',
      };
      const ultCardHtml = cls?.ultimate ? `
        <div class="hero-ult-card" style="margin-top:10px;padding:8px 10px;border-radius:7px;background:linear-gradient(135deg,rgba(88,40,124,.38),rgba(24,18,12,.82));border:1px solid #c084fc">
          <div style="font-size:12px;color:#e9d5ff;font-weight:700">✦ ${enHs ? `Hero Ultimate [${i18nT('ult.' + cls.ultimate.id, cls.ultimate.name)}]` : `英雄战场绝技【${cls.ultimate.name}】`} <small style="color:var(--text-dim)">${enHs ? '(Key E · Once per Battle)' : '(快捷键 E · 每战一次)'}</small></div>
          <div style="font-size:11px;color:var(--text-mid);margin-top:3px;line-height:1.45">${enHs ? (ultEnDesc[cls.ultimate.id] || cls.ultimate.desc) : cls.ultimate.desc}</div>
        </div>` : '';
      const formHtml = `
        <h3 style="margin-top:12px">${i18nT('hero.form.title', '战场出阵阵型')}</h3>
        <div class="hs-form-wrap" style="display:flex;gap:10px;align-items:flex-start;margin-top:5px">
          <div style="flex:1;min-width:0">
            <div style="display:flex;gap:6px;flex-wrap:wrap" role="tablist" aria-label="${i18nT('tab.heroFormAria', '战场出阵阵型选择')}">
              ${Object.values(FORMATIONS).map(f => `
                <button type="button" role="tab" aria-selected="${curForm === f.id ? 'true' : 'false'}" class="btn-gold btn-sm ${curForm === f.id ? 'q-on active' : ''}" data-form="${f.id}" title="${formationDesc(f.id, f.desc)}">
                  ${icon(f.icon, 12)} ${formationName(f.id, f.name)}
                </button>`).join('')}
            </div>
            <div style="font-size:11px;color:var(--text-dim);margin-top:5px;line-height:1.5">${formationDesc(fDef.id, fDef.desc)}</div>
            ${ultCardHtml}
          </div>
          ${formGridHtml}
        </div>`;

      // 6 槽经典骑士装备纸娃娃网格（头盔/武器/盾牌/护甲/战靴/圣物饰品）+ 传奇套装共鸣微光 + 多余宝物副袋
      const SLOT_DEFS = [
        { key: 'helm',   label: enHs ? 'Helm'   : '头盔槽',   match: ['helm'] },
        { key: 'weapon', label: enHs ? 'Weapon' : '主手武器', match: ['weapon'] },
        { key: 'shield', label: enHs ? 'Shield' : '副手盾牌', match: ['shield'] },
        { key: 'armor',  label: enHs ? 'Armor'  : '胸甲护具', match: ['armor'] },
        { key: 'boots',  label: enHs ? 'Boots'  : '远征战靴', match: ['boots'] },
        { key: 'relic',  label: enHs ? 'Relic'  : '圣物饰品', match: ['relic', 'accessory'] },
      ];
      const renderPieceSetBadge = (a) => {
        const sk = a?.set;
        const sd = sk && ARTIFACT_SETS[sk];
        if (!sd) return { cls: '', html: '' };
        const cnt = setCounts[sk] || 0;
        const need = sd.need || 2;
        const setTip = artifactSetDesc(sk, sd.desc);
        if (cnt >= need) {
          return {
            cls: 'pd-set-active',
            html: `<div class="pd-set-pill active" data-set-status="active" title="${escHtmlUi(setTip)}">✦ ${cnt}/${need} ${i18nT('hero.set.activeShort', '已激活')}</div>`,
          };
        }
        return {
          cls: 'pd-set-partial',
          html: `<div class="pd-set-pill partial" data-set-status="partial" title="${escHtmlUi(setTip)}">◇ ${cnt}/${need}</div>`,
        };
      };
      const usedIdx = new Set();
      const slotCards = SLOT_DEFS.map(sd => {
        const ai = arts.findIndex((ak, idx) => !usedIdx.has(idx) && sd.match.includes(ARTIFACTS_FULL[ak]?.slot));
        if (ai >= 0) {
          usedIdx.add(ai);
          const ak = arts[ai];
          const a = ARTIFACTS_FULL[ak] || { name: ak, desc: '', rarity: 'common' };
          const setUi = renderPieceSetBadge(a);
          const aDisp = artifactName(ak, a.name);
          const aDescDisp = artifactDesc(ak, a.desc);
          return `<div class="pd-slot filled rarity-${a.rarity} ${setUi.cls}" role="group" tabindex="0" aria-label="${sd.label}: ${aDisp}" title="${aDescDisp}">
            <div class="pd-slot-lbl" style="display:flex;justify-content:space-between;align-items:center">
              <span>${sd.label} · ${rarityLabel(a.rarity, RARITY_LABEL[a.rarity] || '')}</span>
              ${onUnequipArtifact ? `<button type="button" class="btn-gold" data-unequip-art="${ak}" style="font-size:9.5px;line-height:1.2" title="${enHs ? 'Move to shared Kingdom Relic Stash' : '卸下收入王国宝物行囊供任意英雄调换'}" aria-label="${enHs ? `Unequip ${aDisp}` : `卸下${aDisp}`}">${enHs ? 'Unequip' : '卸下'}</button>` : ''}
            </div>
            <div style="font-weight:700;color:var(--gold)">${aDisp}</div>
            <div style="color:var(--text-mid);font-size:10.5px">${aDescDisp}</div>
            ${setUi.html}
          </div>`;
        }
        return `<div class="pd-slot">
          <div class="pd-slot-lbl">${sd.label}</div>
          <div style="color:rgba(156,138,104,.55);font-size:10.5px">${enHs ? 'Empty' : '未装备'}</div>
        </div>`;
      }).join('');
      const extras = arts.filter((_, idx) => !usedIdx.has(idx));
      const extraHtml = extras.length
        ? `<div class="equip-list" style="margin-top:6px">` + extras.map(ak => {
            const a = ARTIFACTS_FULL[ak] || { name: ak, desc: '', rarity: 'common' };
            const setUi = renderPieceSetBadge(a);
            const aDisp = artifactName(ak, a.name);
            const aDescDisp = artifactDesc(ak, a.desc);
            return `<div class="equip-slot rarity-${a.rarity} ${setUi.cls}" role="group" tabindex="0" aria-label="${aDisp}">
              <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
                <div style="font-weight:700;color:var(--gold)">${aDisp} <small style="color:var(--text-dim)">[${i18nT('hero.bagActive', '随身生效')}·${rarityLabel(a.rarity, RARITY_LABEL[a.rarity] || '')}]</small></div>
                ${onUnequipArtifact ? `<button type="button" class="btn-gold" data-unequip-art="${ak}" style="font-size:9.5px" title="${enHs ? 'Move to Kingdom Relic Stash' : '卸下收入王国宝物行囊'}" aria-label="${enHs ? `Unequip ${aDisp}` : `卸下${aDisp}`}">${enHs ? 'Unequip' : '卸下'}</button>` : ''}
              </div>
              <div style="color:var(--text-mid);margin-top:2px">${aDescDisp}</div>
              ${setUi.html}
            </div>`;
          }).join('') + `</div>` : '';
      const stashSorted = stash
        .map((ak, si) => ({ ak, si, completes: resMatches.completableStashIndices.has(si) }))
        .sort((a, b) => (b.completes ? 1 : 0) - (a.completes ? 1 : 0) || a.si - b.si);
      const stashSetLbl = i18nT('hero.stashSetBadge', '凑套');
      const stashHtml = stash.length
        ? `<div id="relic-stash-box" style="margin-top:7px;padding:6px 8px;background:rgba(28,22,12,.72);border:1px solid rgba(212,168,68,.42);border-radius:6px">
            <div style="font-size:11px;color:var(--gold);margin-bottom:5px;font-weight:700">🎒 ${enHs ? `Shared Kingdom Relic Stash (${stash.length}) · Equip on any hero` : `王国共享宝物行囊 (${stash.length}) · 任意英雄可随时穿戴切换套装`}</div>
            <div style="display:flex;gap:5px;flex-wrap:wrap">
              ${stashSorted.map(({ ak, si, completes }) => {
                const a = ARTIFACTS_FULL[ak] || { name: ak, desc: '', rarity: 'common', color: 0xffd76b };
                const aDisp = artifactName(ak, a.name);
                const aDescDisp = artifactDesc(ak, a.desc);
                const badge = completes ? ` <span class="hs-stash-set-badge">★${stashSetLbl}</span>` : '';
                return `<button type="button" class="btn-gold btn-sm${completes ? ' is-completes-set' : ''}" data-equip-stash="${si}" title="${escHtmlUi(aDescDisp)}" aria-label="${escHtmlUi(enHs ? `Equip ${aDisp}` : `穿戴${aDisp}`)}"><span class="dot" style="background:#${(a.color || 0xffd76b).toString(16).padStart(6, '0')}"></span>${aDisp}${badge} ${enHs ? '↑Equip' : '↑穿戴'}</button>`;
              }).join('')}
            </div>
          </div>` : '';
      const equipHtml = `<div class="paperdoll-grid">${slotCards}</div>${extraHtml}${stashHtml}`;

      const armyRawSum = h.army.reduce((s, a) => s + evalStackPowerRaw(a), 0);
      const armyPower = evalArmyPower(h.army);
      const totalUnits = h.army.reduce((s, a) => s + a.count, 0);
      const specSet = getHeroCombatSpecialtySet(h);
      const remnants = findRemnantStacks(h.army, { barracksUpgraded: !!state.barracksUpgraded });
      const remByIdx = new Map(remnants.map(r => [r.idx, r]));
      const typeCounts = new Map();
      for (const st of h.army) {
        if (st?.type) typeCounts.set(st.type, (typeCounts.get(st.type) || 0) + 1);
      }
      const hasStables = !!state.buildings?.stables_town;
      const makeRetireKey = (idx, st) => `${h.id || 'hero'}:${idx}:${st.type}:${st.count}`;
      if (this._retireConfirmKey && (hasStables || h.army.length <= 1 || !h.army.some((st, i) => makeRetireKey(i, st) === this._retireConfirmKey))) {
        clearTimeout(this._retireConfirmTimer);
        this._retireConfirmTimer = null;
        this._retireConfirmKey = null;
      }
      const UNIT_TIER = {
        pikeman: 1, pikeman2: 1, wolf: 1, skeleton: 1,
        archer: 2, archer2: 2, orc: 2,
        griffin: 3, griffin2: 3,
        swordsman: 4, swordsman2: 4, ghost: 4,
        champion: 5, champion2: 5,
        angel: 6, dragon: 6,
      };
      const armyHtml = h.army.map((a, idx) => {
        const t = UNITS[a.type];
        if (!t) return '';
        const traits = (UNIT_TRAITS[a.type] || []).map(tr => traitName(tr.id, tr.name)).join(' / ');
        const canSplit = a.count >= 2 && h.army.length < 7;
        const stRaw = evalStackPowerRaw(a);
        const stPow = evalStackPower(a);
        const pct = Math.round((stRaw / Math.max(1, armyRawSum)) * 100);
        const uTier = UNIT_TIER[a.type] || 1;
        const tierBadge = a.type === 'angel'
          ? `<span class="hs-tier-badge is-mythic">👑T${uTier}</span>`
          : (UPGRADE_BASE[a.type]
              ? `<span class="hs-tier-badge is-elite">★T${uTier}</span>`
              : `<span class="hs-tier-badge is-base">T${uTier}</span>`);
        const isSpec = specSet.has(a.type);
        const rem = remByIdx.get(idx);
        const hasDup = (typeCounts.get(a.type) || 0) > 1;
        const uDisp = unitName(a.type, t.name);
        const inspectTip = enHs
          ? `${uDisp} ×${a.count} · ATK ${t.atk} DEF ${t.def} DMG ${t.dmg[0]}-${t.dmg[1]} HP ${t.hp} SPD ${t.spd}${traits ? ' · ' + traits : ''} · Click for unit dossier`
          : `${uDisp} ×${a.count} · 攻${t.atk} 防${t.def} 伤${t.dmg[0]}-${t.dmg[1]} 血${t.hp} 速${t.spd}${traits ? ' · ' + traits : ''} · 点击查看兵种档案`;
        const retireKey = makeRetireKey(idx, a);
        const isRetireConfirm = !hasStables && this._retireConfirmKey === retireKey;
        const retireBtnHtml = h.army.length > 1
          ? (hasStables
              ? `<button type="button" class="btn-gold btn-sm" data-retire-stack="${idx}" title="${escHtmlUi(i18nT('army.btn.garrisonTip', '0 金币无损寄驻至城堡驻军（皇家马厩）'))}" aria-label="${escHtmlUi(i18nT('army.btn.garrisonTip', '0 金币无损寄驻至城堡驻军（皇家马厩）'))}">${i18nT('army.btn.garrison', '🐎寄驻')}</button>`
              : `<button type="button" class="btn-gold btn-sm${isRetireConfirm ? ' is-confirm-danger' : ''}" data-retire-stack="${idx}" title="${escHtmlUi(i18nT('army.btn.dismissTip', '再次点击确认永久遣散该编队'))}" aria-label="${escHtmlUi(isRetireConfirm ? i18nT('army.btn.confirmDismiss', '确认?') : `${i18nT('army.btn.dismiss', '遣散')} ${uDisp}`)}">${isRetireConfirm ? i18nT('army.btn.confirmDismiss', '确认?') : i18nT('army.btn.dismiss', '遣散')}</button>`)
          : '';
        return `<div class="army-manage-row${rem ? ' is-remnant' : ''}">
          <div class="army-manage-info">
            <button type="button" class="hs-unit-badge-btn" data-unit-inspect="${a.type}" data-unit-count="${a.count}" title="${escHtmlUi(inspectTip)}" aria-label="${escHtmlUi(inspectTip)}">${unitBadge(a.type, 16)}</button>
            <b>${uDisp}</b> ×${a.count} ${tierBadge}${isSpec ? ` <span class="hs-spec-badge">${i18nT('army.specBadge', '★专长')}</span>` : ''}${rem ? ` <span class="army-remnant-badge">${i18nT('army.remnantBadge', '残兵 {pct}%').replace('{pct}', String(rem.pct))}</span>` : ''}
            <span class="hs-stack-pwr">⚔ ${stPow} (${pct}%)</span>
          </div>
          <div class="army-manage-actions">
            ${hasDup ? `<button type="button" class="btn-gold btn-sm" data-merge-type="${a.type}" title="${escHtmlUi(i18nT('army.btn.mergeTip', '合并所有同名兵种至首个槽位'))}" aria-label="${escHtmlUi(`${i18nT('army.btn.merge', '合并')} ${uDisp}`)}">${i18nT('army.btn.merge', '合并')}</button>` : ''}
            <button type="button" class="btn-gold btn-sm" data-move-up="${idx}" ${idx === 0 ? 'disabled' : ''} title="${enHs ? 'Move stack up' : '上移队列顺位'}" aria-label="${enHs ? `Move ${uDisp} up` : `上移${uDisp}`}">↑</button>
            <button type="button" class="btn-gold btn-sm" data-split="${idx}" ${canSplit ? '' : 'disabled'} title="${enHs ? 'Split into two stacks' : '拆分为两队'}" aria-label="${enHs ? `Split ${uDisp} stack` : `拆分${uDisp}编队`}">${enHs ? 'Split' : '分兵'}</button>
            ${retireBtnHtml}
          </div>
        </div>`;
      }).join('');

      const transferHtml = otherHeroes.length ? `
        <div style="margin-top:10px;padding-top:8px;border-top:1px solid rgba(118,92,41,.35)">
          <div style="font-size:12px;color:var(--gold);margin-bottom:6px">${enHs ? 'Transfer Troops (dispatch a spare stack to another hero):' : '英雄间调兵（将当前英雄多余兵力调拨给其他英雄）：'}</div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            ${otherHeroes.map(oh => {
              const allyShort = enHs ? heroShortName(oh) : (oh.name || '英雄').split(' · ')[0];
              const candIdx = pickTransferCandidateIndex(h.army, oh.army, { barracksUpgraded: !!state.barracksUpgraded });
              if (candIdx >= 0 && h.army[candIdx]) {
                const cst = h.army[candIdx];
                const cDisp = unitName(cst.type, UNITS[cst.type]?.name || cst.type);
                const lbl = i18nT('army.btn.transferPick', '调【{unit}×{n}】给{ally}')
                  .replace('{unit}', cDisp).replace('{n}', String(cst.count)).replace('{ally}', allyShort);
                return `<button type="button" class="btn-gold btn-sm" data-give-to="${oh.id}" data-give-idx="${candIdx}">${lbl}</button>`;
              }
              const disLbl = h.army.length <= 1
                ? i18nT('army.btn.transferOnlyOne', '仅剩1队不可调往{ally}').replace('{ally}', allyShort)
                : i18nT('army.btn.transferFull', '{ally}栏位已满').replace('{ally}', allyShort);
              return `<button type="button" class="btn-gold btn-sm" data-give-to="${oh.id}" disabled>${disLbl}</button>`;
            }).join('')}
          </div>
        </div>` : '';

      const canCaravan = !!(state.buildings?.stables_town && state.garrison && state.garrison.length > 0);
      const caravanHtml = canCaravan ? `
        <div style="margin-top:8px;padding:7px 9px;background:rgba(52,38,14,.52);border:1px solid rgba(250,204,21,.42);border-radius:7px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
          <span style="font-size:11.5px;color:#fde68a">🐎 ${enHs ? `<b>Royal Caravan</b>: ${state.garrison.reduce((s, g) => s + g.count, 0)} garrison troops ready` : `<b>皇家马厩驿车</b>：城堡驻防待命 ${state.garrison.reduce((s, g) => s + g.count, 0)} 兵`}</span>
          <button type="button" id="btn-caravan-call" class="btn-gold btn-sm" ${(state.res?.gold || 0) >= 300 ? '' : 'disabled'} title="${enHs ? 'Pay 300 Gold to dispatch Castle Garrison directly to this hero' : '花费 300 金币由驿车跨图急调城堡驻防部队直接汇入当前英雄军团'}">${enHs ? 'Dispatch (300g)' : '急调增援 (300金)'}</button>
        </div>` : '';

      const heroTitleDisp = enHs
        ? `${heroShortName(h)} · ${i18nT('clstag.' + h.classId, cls?.title || 'Commander')}`
        : (h.name || '王国英雄');
      const thMatch = TAVERN_HEROES.find(x => x.id === h.id);
      const heroSpecDisp = cls
        ? (enHs
            ? `${i18nT('clstag.' + h.classId, cls.title)} · ${thMatch ? (tavernHeroCodexInfo(thMatch).specialty || i18nT('clsdesc.' + h.classId, cls.specialty)) : i18nT('clsdesc.' + h.classId, cls.specialty)}`
            : `${cls.title} · 专长：${h.personalSpecialty || cls.specialty}`)
        : '';
      this.openModal(
        `<div class="modal-title" style="display:flex;align-items:center;justify-content:center;gap:10px">${heroPortrait(h.classId, 38)} <span>${heroTitleDisp} · Lv.${h.level}</span></div>
         <div class="modal-res">${heroSpecDisp}</div>
         <div class="hero-sheet-grid">
           <div class="panel-box">
             <h3>${i18nT('hero.sec.stats', '核心属性')}</h3>
             <div class="stat-grid">
               <div class="stat-box"><span>${i18nT('hero.stat.atk', '攻击')}</span><b>${h.atk}</b></div>
               <div class="stat-box"><span>${i18nT('hero.stat.def', '防御')}</span><b>${h.def}</b></div>
               <div class="stat-box"><span>${i18nT('hero.stat.mp', '魔法值')}</span><b style="${h.mp > h.mpMax ? 'color:#c084fc' : ''}">${h.mp > h.mpMax ? '⚡' : ''}${h.mp}/${h.mpMax}</b></div>
               <div class="stat-box"><span>${i18nT('hero.stat.move', '移动力')}</span><b>${Math.floor(h.movePoints ?? 0)}/${h.moveMax ?? 15}</b></div>
               <div class="stat-box" title="${enHs ? 'High Morale grants an extra action in battle' : '高士气可触发额外连动一次'}"><span>${i18nT('hero.stat.ml', '士气 / 幸运')}</span><b style="color:#fde047">${moralePct}% / ${luckPct}%</b></div>
               <div class="stat-box" title="${enHs ? 'Combines Hero Class, Sorcery skill, Mage Guild III & equipped relics' : '综合大法师、魔力技能、三级魔法塔与神器'}"><span>${i18nT('hero.stat.sp', '法术增幅')}</span><b style="color:#c084fc">+${spellPct}%</b></div>
             </div>
             <h3 style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:8px">
               <span>${i18nT('hero.sec.skills', '已习得技能')}</span>
               ${(h.skillPoints || 0) > 0 ? `<button id="hs-alloc-sp" class="btn-gold btn-sm" type="button" style="border-color:#c084fc;color:#f3e8ff;background:linear-gradient(180deg,rgba(107,33,168,.85),rgba(59,7,100,.9))" title="${getLang() === 'en' ? 'Spend unallocated skill points' : '点击立即分配待选技能点'}">${getLang() === 'en' ? `★ Spend Points (${h.skillPoints})` : `★ 分配技能点 (${h.skillPoints})`}</button>` : ''}
             </h3>
             <div class="stat-grid hero-skills-grid">${skillsHtml}</div>
             <h3 style="margin-top:12px">${i18nT('hero.sec.relics', '宝物与传奇套装')}</h3>
             ${relicTotalStripHtml}
             ${setProgressStripHtml}
             ${equipHtml}
           </div>
           <div class="panel-box">
             <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;border-bottom:1px solid rgba(118,92,41,.35);padding-bottom:5px;flex-wrap:wrap">
               <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                 <h3 style="margin:0;border:0;padding:0;white-space:nowrap">${i18nT('hero.sec.army', '麾下军团')}</h3>
                 <span id="hero-army-might" class="army-power-pill">⚔ ${i18nT('army.power', '总战力')} <b>${armyPower}</b> <small>· ${totalUnits}${enHs ? '' : '兵'} (${h.army.length}/7)</small></span>
               </div>
               <div class="hs-army-head-actions">
                 ${(hasStables && remnants.length > 0) ? `<button type="button" id="btn-clear-remnants" class="btn-gold btn-sm" title="${escHtmlUi(i18nT('army.btn.clearRemnantsTip', '借助皇家马厩将所有残兵无损寄驻至城堡（保留至少 1 队护卫）'))}" aria-label="${escHtmlUi(i18nT('army.btn.clearRemnantsTip', '借助皇家马厩将所有残兵无损寄驻至城堡（保留至少 1 队护卫）'))}">${i18nT('army.btn.clearRemnants', '🐎驿寄残兵({k})').replace('{k}', String(remnants.length))}</button>` : ''}
                 <button type="button" id="btn-army-tidy" class="btn-gold btn-sm" style="flex-shrink:0" title="${escHtmlUi(i18nT('hero.btn.tidyTip', '合并同系兵种、按战力阶位智能排槽并匹配推荐阵型'))}">✦ ${i18nT('hero.btn.tidy', '一键整编')}</button>
               </div>
             </div>
             ${armyHtml || `<div style="font-size:12px;color:var(--text-dim)">${enHs ? 'No troops assigned' : '暂无部队'}</div>`}
             ${caravanHtml}
             ${formHtml}
             ${transferHtml}
           </div>
         </div>
         <div class="modal-btns">
           ${(state.heroes?.length || 1) > 1 ? `<button type="button" id="btn-next-hero-modal" class="btn-gold">${i18nT('hero.next', '切换下一位英雄')}</button>` : ''}
           <button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button>
         </div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      const spAllocBtn = $('hs-alloc-sp');
      if (spAllocBtn) spAllocBtn.onclick = () => { this.closeModal(); this.h.onOpenSkillPicker?.(); };
      const carBtn = $('btn-caravan-call');
      if (carBtn) carBtn.onclick = () => {
        if ((state.res?.gold || 0) < 300 || !state.garrison?.length) return;
        let moved = 0;
        const remain = [];
        for (const g of state.garrison) {
          const own = h.army.find(a => a.type === g.type);
          if (own) { own.count += g.count; moved += g.count; }
          else if (h.army.length < 7) { h.army.push({ type: g.type, count: g.count }); moved += g.count; }
          else remain.push(g);
        }
        if (moved <= 0) { this.toast(enHs ? 'Hero army slots full (max 7 stacks).' : '当前英雄部队栏位已满（上限 7 队）', 'warn'); return; }
        state.res.gold -= 300;
        state.garrison = remain;
        playRichSfx('horn');
        this.toast(enHs ? `🐎 Royal Caravan arrived! ${moved} garrison troops joined your army!` : `🐎 皇家驿车疾驰抵达！共 ${moved} 名城堡驻防精锐汇入军团！`, 'good');
        onChange();
        render();
      };
      const rerenderKeepFocus = () => {
        const prev = this._isRerenderingModal;
        this._isRerenderingModal = true;
        try { render(); } finally { this._isRerenderingModal = prev; }
      };
      const tidyBtn = $('btn-army-tidy');
      if (tidyBtn) tidyBtn.onclick = () => {
        this.clearInlineConfirmTimers();
        const res = planSmartArmyOrder(h.army, h);
        h.army = res.army;
        h.formation = res.formation;
        const formDisp = formationName(res.formation, FORMATIONS[res.formation]?.name || res.formation);
        playRichSfx('formation');
        this.toast(
          i18nT('army.smartTidyToast', '✦ 一键整编：已合并同系并匹配【{form}】（战力 {pwr}）')
            .replace('{form}', formDisp)
            .replace('{pwr}', String(res.power)),
          'good'
        );
        onChange();
        rerenderKeepFocus();
      };
      const clearRemBtn = $('btn-clear-remnants');
      if (clearRemBtn) clearRemBtn.onclick = () => {
        if (!state.buildings?.stables_town) return;
        this.clearInlineConfirmTimers();
        const curRems = findRemnantStacks(h.army, { barracksUpgraded: !!state.barracksUpgraded });
        if (!curRems.length) return;
        const indices = curRems.map(r => r.idx).sort((a, b) => b - a);
        let moved = 0;
        for (const ri of indices) {
          if (h.army.length <= 1) break;
          const st = h.army.splice(ri, 1)[0];
          if (st) { addStackToGarrison(state, st); moved++; }
        }
        if (moved <= 0) return;
        playRichSfx('ui_tab');
        this.toast(i18nT('army.toast.sentRemnants', '🐎 已驿寄 {k} 队残兵至城堡驻军').replace('{k}', String(moved)), 'good');
        onChange();
        rerenderKeepFocus();
      };
      const nh = $('btn-next-hero-modal');
      if (nh) nh.onclick = () => { onSwitchHero?.(); render(); };

      this.els.modalBox.querySelectorAll('[data-unit-inspect]').forEach(btn => {
        btn.onclick = () => {
          this.hideTooltip();
          this.openUnitInspect(btn.dataset.unitInspect, Number(btn.dataset.unitCount) || 0);
        };
      });
      this.els.modalBox.querySelectorAll('[data-merge-type]').forEach(btn => {
        btn.onclick = () => {
          this.clearInlineConfirmTimers();
          const tp = btn.dataset.mergeType;
          const firstIdx = h.army.findIndex(st => st?.type === tp);
          if (firstIdx < 0) return;
          let dupCount = 0;
          for (let i = h.army.length - 1; i > firstIdx; i--) {
            if (h.army[i]?.type === tp) {
              h.army[firstIdx].count += Number(h.army[i].count) || 0;
              h.army.splice(i, 1);
              dupCount++;
            }
          }
          if (dupCount <= 0) return;
          playRichSfx('ui_tab');
          const uDisp = unitName(tp, UNITS[tp]?.name || tp);
          this.toast(
            i18nT('army.toast.merged', '已合并同名兵种【{unit}】（共 {n} 名）')
              .replace('{unit}', uDisp)
              .replace('{n}', String(h.army[firstIdx].count)),
            'good'
          );
          onChange();
          rerenderKeepFocus();
        };
      });
      this.els.modalBox.querySelectorAll('[data-retire-stack]').forEach(btn => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.retireStack);
          if (!Number.isInteger(idx) || idx < 0 || idx >= h.army.length || h.army.length <= 1) return;
          const st = h.army[idx];
          if (!st) return;
          const uDisp = unitName(st.type, UNITS[st.type]?.name || st.type);
          if (state.buildings?.stables_town) {
            this.clearInlineConfirmTimers();
            const [removed] = h.army.splice(idx, 1);
            addStackToGarrison(state, removed);
            playRichSfx('ui_tab');
            this.toast(
              i18nT('army.toast.garrisonedStack', '🐎 已将【{unit}×{n}】无损寄驻至城堡驻军')
                .replace('{unit}', uDisp)
                .replace('{n}', String(removed.count)),
              'good'
            );
            onChange();
            rerenderKeepFocus();
            return;
          }
          const key = makeRetireKey(idx, st);
          if (this._retireConfirmKey !== key) {
            clearTimeout(this._retireConfirmTimer);
            this._retireConfirmKey = key;
            this._retireConfirmTimer = setTimeout(() => {
              if (this._retireConfirmKey !== key) return;
              this._retireConfirmKey = null;
              this._retireConfirmTimer = null;
              if (this.isModalOpen() && this._modalRerender === render) this.rerenderOpenModal();
            }, 3000);
            rerenderKeepFocus();
            return;
          }
          this.clearInlineConfirmTimers();
          if (h.army.length <= 1) return;
          const [removed] = h.army.splice(idx, 1);
          playRichSfx('ui_tab');
          this.toast(
            i18nT('army.toast.dismissedStack', '已遣散【{unit}×{n}】')
              .replace('{unit}', uDisp)
              .replace('{n}', String(removed.count)),
            'info'
          );
          onChange();
          rerenderKeepFocus();
        };
      });
      this.els.modalBox.querySelectorAll('[data-move-up]').forEach(btn => {
        btn.onclick = () => {
          const i = Number(btn.dataset.moveUp);
          if (i > 0) { this.clearInlineConfirmTimers(); [h.army[i - 1], h.army[i]] = [h.army[i], h.army[i - 1]]; onChange(); rerenderKeepFocus(); }
        };
      });
      this.els.modalBox.querySelectorAll('[data-split]').forEach(btn => {
        btn.onclick = () => {
          const i = Number(btn.dataset.split);
          const st = h.army[i];
          if (!st || st.count < 2 || h.army.length >= 7) return;
          this.clearInlineConfirmTimers();
          const half = Math.floor(st.count / 2);
          st.count -= half;
          h.army.splice(i + 1, 0, { type: st.type, count: half });
          onChange();
          rerenderKeepFocus();
        };
      });
      this.els.modalBox.querySelectorAll('[data-give-to]').forEach(btn => {
        btn.onclick = () => {
          if (btn.disabled) return;
          const ci = Number(btn.dataset.giveIdx);
          if (!Number.isInteger(ci) || ci < 0) return;
          if (onTransferArmy?.(btn.dataset.giveTo, ci)) { this.clearInlineConfirmTimers(); onChange(); rerenderKeepFocus(); }
        };
      });
      this.els.modalBox.querySelectorAll('[data-equip-resonances]').forEach(btn => {
        btn.onclick = () => {
          if (btn.disabled) return;
          btn.disabled = true;
          if (onEquipResonances?.()) { onChange(); render(); }
          else { btn.disabled = false; }
        };
      });
      this.els.modalBox.querySelectorAll('[data-pull-ally]').forEach(btn => {
        btn.onclick = () => {
          if (btn.disabled) return;
          btn.disabled = true;
          if (onPullAllyArtifact?.(btn.dataset.pullAlly, btn.dataset.pullArt)) { onChange(); render(); }
          else { btn.disabled = false; }
        };
      });
      this.els.modalBox.querySelectorAll('[data-unequip-art]').forEach(btn => {
        btn.onclick = () => {
          if (onUnequipArtifact?.(btn.dataset.unequipArt)) { onChange(); render(); }
        };
      });
      this.els.modalBox.querySelectorAll('.pd-slot.filled, .equip-slot').forEach(slot => {
        slot.onkeydown = (e) => {
          if ((e.key === 'Enter' || e.key === ' ') && e.target === slot) {
            const btn = slot.querySelector('[data-unequip-art]');
            if (btn) { e.preventDefault(); e.stopPropagation(); btn.click(); }
          }
        };
      });
      this.els.modalBox.querySelectorAll('[data-equip-stash]').forEach(btn => {
        btn.onclick = () => {
          if (onEquipFromStash?.(Number(btn.dataset.equipStash))) { onChange(); render(); }
        };
      });
      this.els.modalBox.querySelectorAll('[data-form]').forEach(btn => {
        btn.onclick = () => {
          h.formation = btn.dataset.form;
          onChange();
          render();
        };
      });
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 商业级战报殿堂公共渲染器（MVP 焦点卡 + 战术荣誉勋章 + 相对输出进度条） ----------
  _renderTacticalMedals(meta = null, totalLost = 0) {
    const en = getLang() === 'en';
    const tac = (meta && typeof meta === 'object')
      ? (meta.tactics || meta.tacticsStats || meta.meta?.tactics || null)
      : null;
    const isWin = meta ? (meta.win !== false) : false;
    const medals = [];
    if (tac && (tac.flankHits || 0) > 0) {
      const n = tac.flankHits;
      medals.push({
        id: 'flank', cls: 'br-medal-flank',
        label: `${i18nT('br.medal.flank', '⚡ 夹击破敌')}${n > 1 ? ` ×${n}` : ''}`,
        tip: en ? `Triggered ${n} flanking pincer strike(s) (+12% DMG)` : `本战共触发 ${n} 次侧翼夹击包抄增伤`,
      });
    }
    if (tac && (tac.joustHits || 0) > 0) {
      const n = tac.joustHits;
      medals.push({
        id: 'joust', cls: 'br-medal-joust',
        label: `${i18nT('br.medal.joust', '🏇 骑枪破阵')}${n > 1 ? ` ×${n}` : ''}`,
        tip: en ? `Delivered ${n} cavalry jousting charge(s)` : `本战发动 ${n} 次铁骑长枪冲锋破阵`,
      });
    }
    if (tac && (tac.celestialSmites || 0) > 0) {
      const n = tac.celestialSmites;
      medals.push({
        id: 'smite', cls: 'br-medal-smite',
        label: `${i18nT('br.medal.smite', '✦ 天界裁决')}${n > 1 ? ` ×${n}` : ''}`,
        tip: en ? `Unleashed ${n} Archangel Celestial Smite(s)` : `圣殿天使发动 ${n} 次天界裁决神圣打击`,
      });
    }
    if (tac && (tac.wallsBreached || 0) > 0) {
      const n = tac.wallsBreached;
      medals.push({
        id: 'siege', cls: 'br-medal-siege',
        label: `${i18nT('br.medal.siege', '🏰 破城先锋')}${n > 1 ? ` ×${n}` : ''}`,
        tip: en ? `Breached ${n} fortress wall segment(s)` : `攻城投石车轰塌 ${n} 段敌城石墙`,
      });
    }
    if (tac && (tac.luckyStrikes || 0) > 0) {
      const n = tac.luckyStrikes;
      medals.push({
        id: 'luck', cls: 'br-medal-luck',
        label: `${i18nT('br.medal.luck', '🍀 幸运暴击')}${n > 1 ? ` ×${n}` : ''}`,
        tip: en ? `Triggered ${n} double-damage Lucky Strike(s)` : `本战触发 ${n} 次幸运双倍暴击！`,
      });
    }
    if (meta && ((meta.revived || 0) > 0 || (meta.healed || 0) >= 60)) {
      const rv = meta.revived || 0;
      medals.push({
        id: 'revive', cls: 'br-medal-revive',
        label: `${i18nT('br.medal.revive', '✚ 圣光复苏')}${rv > 0 ? ` +${rv}` : ''}`,
        tip: en ? `Healed ${meta.healed || 0} HP${rv ? ` & revived ${rv} troop(s)` : ''}` : `累计圣光治疗 ${meta.healed || 0} 生命${rv ? `并复活 ${rv} 名士兵` : ''}`,
      });
    }
    if (meta && totalLost === 0 && isWin) {
      medals.push({
        id: 'flawless', cls: 'br-medal-flawless',
        label: i18nT('br.medal.flawless', '☀ 零伤亡大捷'),
        tip: en ? 'Achieved victory with zero unit casualties!' : '全军零阵亡完美统帅大捷！',
      });
    }
    const medalsHtml = medals.length
      ? `<div class="br-medals" aria-label="${i18nT('br.medalsTitle', '战术荣誉勋章')}">${medals.map(m =>
          `<span class="br-medal ${m.cls}" data-medal="${m.id}" title="${m.tip}">${m.label}</span>`
        ).join('')}</div>`
      : '';
    return { medals, medalsHtml };
  }

  _renderSquadBreakdownHtml(squads = [], meta = null) {
    const en = getLang() === 'en';
    const sorted = [...squads].sort((a, b) => (b.dmg || 0) - (a.dmg || 0));
    const totalDmg = Math.max(1, sorted.reduce((s, x) => s + (x.dmg || 0), 0));
    const totalLost = sorted.reduce((s, x) => s + (x.lost || 0), 0);
    const mvp = sorted[0] && (sorted[0].dmg || 0) > 0 ? sorted[0] : null;
    const mvpShare = mvp ? Math.round(((mvp.dmg || 0) / totalDmg) * 100) : 0;
    const { medals, medalsHtml } = this._renderTacticalMedals(meta, totalLost);
    const mvpHtml = mvp ? `
      <div class="br-mvp-spotlight">
        <div class="br-mvp-ico br-mvp-medallion">
          <span class="br-mvp-crown-dot" aria-hidden="true">👑</span>
          ${unitBadge(mvp.type, 36)}
        </div>
        <div class="br-mvp-meta">
          <div class="br-mvp-kicker">${i18nT('br.mvp', '👑 全场 MVP')}</div>
          <div class="br-mvp-name">${unitName(mvp.type, mvp.name)} <small>${mvp.lost ? `${mvp.start} → ${mvp.end} <span class="br-lost">(-${mvp.lost})</span>` : `${mvp.start} <span class="br-safe">(${i18nT('br.flawlessTag', '无损')})</span>`}</small></div>
          <div class="br-mvp-share-track"><div class="br-mvp-share-fill" style="width:${Math.max(8, mvpShare)}%"></div></div>
        </div>
        <div class="br-mvp-stat">
          <b>${mvp.dmg || 0}</b>
          <small>${i18nT('br.dmgShare', '伤害占比')} ${mvpShare}%</small>
        </div>
      </div>` : '';
    const flawlessLbl = i18nT('br.flawlessTag', '无损');
    const fallenLbl = i18nT('br.fallenTag', '全灭');
    const dmgShort = i18nT('br.dmgShort', '伤');
    const innerRows = sorted.map((sq, i) => {
      const dmgVal = Math.max(0, Number(sq.dmg) || 0);
      const share = dmgVal > 0 ? Math.round((dmgVal / totalDmg) * 100) : 0;
      const barPct = dmgVal > 0 ? Math.max(4, Math.min(100, share)) : 0;
      const isMvp = i === 0 && dmgVal > 0;
      const startN = Number(sq.start ?? sq.end ?? 0);
      const endN = Number(sq.end ?? 0);
      const lostN = Math.max(0, Number(sq.lost ?? (startN - endN)));
      const survChip = lostN === 0
        ? `<span class="br-surv-chip is-flawless">${startN} · ${flawlessLbl}</span>`
        : (endN <= 0
            ? `<span class="br-surv-chip is-fallen">${startN} → 0 · ${fallenLbl}</span>`
            : `<span class="br-surv-chip is-loss">${startN} → ${endN} (-${lostN})</span>`);
      return `<div class="br-squad-row br-ledger-row ${isMvp ? 'is-mvp' : ''}" data-unit-type="${sq.type}" data-dmg-share="${share}">
        <span class="br-ledger-medallion">${unitBadge(sq.type, 22)}</span>
        <div class="br-ledger-body">
          <div class="br-ledger-top">
            <span class="br-ledger-id">
              <b class="br-ledger-name">${unitName(sq.type, sq.name)}</b>
              ${isMvp ? `<span class="br-mvp-tag">👑 MVP</span>` : ''}
              ${survChip}
            </span>
            <span class="br-ledger-dmg"><b>${dmgVal}</b><small>${dmgShort}</small><span class="br-ledger-share">${share}%</span></span>
          </div>
          <div class="br-bar-track"><div class="br-bar-fill ${isMvp ? 'mvp' : ''}" style="width:${barPct}%"></div></div>
        </div>
      </div>`;
    }).join('');
    const rowsHtml = innerRows
      ? `<div class="br-ledger ${sorted.length >= 4 ? 'is-grid' : ''}">${innerRows}</div>`
      : '';
    return { sorted, totalDmg, totalLost, mvp, mvpHtml, medals, medalsHtml, rowsHtml };
  }

  /** 兼容别名：单场或历史数组战报入口 */
  showBattleResult(historyOrReport = []) {
    const list = Array.isArray(historyOrReport) ? historyOrReport : (historyOrReport ? [historyOrReport] : []);
    return this.openBattleReportModal(list);
  }

  // ---------- 详尽战役战报分析弹窗（支持切换近 8 场战役，呈现剧院级纹章/战术勋章/MVP 聚焦/军团战绩输出占比微账簿） ----------
  openBattleReportModal(history = []) {
    if (!history.length) { this.toast(i18nT('br.noHistory', '暂无历史战役记录'), ''); return; }
    let idx = 0;
    const render = () => {
      this.hideTooltip();
      const en = getLang() === 'en';
      const lr = history[idx];
      const { sorted: squads, totalDmg, totalLost, mvpHtml, medalsHtml, rowsHtml } = this._renderSquadBreakdownHtml(lr.squads || [], lr);
      const isWin = lr.win !== false;
      const lootArts = Array.isArray(lr.artifacts) ? lr.artifacts : (lr.artifact ? [lr.artifact] : []);
      const relicPills = lootArts.map(ak => {
        const a = ARTIFACTS_FULL[ak];
        const aDisp = artifactName(ak, a?.name || ak);
        return `<span class="br-pill relic">💎 ${i18nT('br.relicLoot', '宝物')} <b>${aDisp}</b></span>`;
      });
      const pills = [
        `<span class="br-pill">⏱ ${i18nT('br.rounds', '回合')} <b>${lr.rounds || 1}</b></span>`,
        `<span class="br-pill">💀 ${i18nT('br.kills', '歼敌')} <b>${lr.kills || 0}</b></span>`,
        `<span class="br-pill">⚔ ${i18nT('br.totalDmg', '总输出')} <b>${totalDmg}</b></span>`,
        (lr.reward > 0) && `<span class="br-pill gold">💰 ${i18nT('br.goldLoot', '金币')} <b>+${lr.reward}</b></span>`,
        (lr.xpGain > 0) && `<span class="br-pill purp">⭐ ${i18nT('br.xpGain', '经验')} <b>+${lr.xpGain}</b></span>`,
        (lr.healed > 0) && `<span class="br-pill heal">✚ ${en ? 'Heal' : '治疗'} <b>${lr.healed}${lr.revived ? ` (+${lr.revived})` : ''}</b></span>`,
        ...relicPills,
      ].filter(Boolean).join('');
      const outcomeBadge = totalLost === 0
        ? `<span class="br-outcome lossless">${i18nT('br.lossless', '🌟 零伤亡完美大捷！')}</span>`
        : `<span class="br-outcome ${isWin ? 'win' : 'lose'}">${isWin ? i18nT('br.victory', '⚔ 凯旋大捷') : i18nT('br.defeat', '☠ 惜败重整')} · ${en ? `Lost ${totalLost}` : `阵亡 ${totalLost} 名`}</span>`;
      const medalTag = !isWin
        ? i18nT('br.ribbonDefiant', '虽败犹荣')
        : totalLost === 0
          ? i18nT('br.ribbonFlawless', '零伤亡完胜')
          : (lr.rounds || 1) <= 3
            ? i18nT('br.ribbonQuick', '速胜奔袭')
            : i18nT('br.ribbonTactical', '凯旋授勋');
      const ribbonParts = [
        `<span class="br-rib-seg">⏱ ${i18nT('br.ribbonRounds', '回合')}: <b>${lr.rounds || 1}</b></span>`,
        (lr.xpGain > 0)
          ? `<span class="br-rib-seg is-xp">⭐ <b>+${lr.xpGain} XP</b></span>`
          : `<span class="br-rib-seg is-xp">⚔ <b>${totalDmg} ${en ? 'DMG' : '总伤'}</b></span>`,
        `<span class="br-rib-seg is-medal ${totalLost === 0 && isWin ? 'is-flawless' : (isWin ? 'is-win' : 'is-lose')}">🎖 ${medalTag}</span>`,
      ].join('<span class="br-rib-dot" aria-hidden="true">·</span>');
      this.openModal(
        `<div class="br-crest-head ${isWin ? 'win' : 'lose'}">
           <div class="br-crest-emblem">${icon('sword', 22)}</div>
           <div class="modal-title" style="margin-bottom:2px">${i18nT('br.title', '帝国战报详析')} · ${en ? `Day ${lr.day || 1}` : `第 ${lr.day || 1} 天`}</div>
           <div class="br-crest-sub"><b>${battleTitleLabel(lr.title, en ? 'Skirmish' : '遭遇战')}</b> ${outcomeBadge}</div>
         </div>
         <div id="br-summary-ribbon" class="br-summary-ribbon ${isWin ? 'is-win' : 'is-lose'}">${ribbonParts}</div>
         <div class="br-pills">${pills}</div>
         ${medalsHtml}
         ${mvpHtml}
         <div class="panel-box br-ledger-box">
           <div class="br-ledger-head">
             <h3 style="margin:0;border:0;padding:0">${i18nT('br.squadBreakdown', '参战军团输出与战损明细')}</h3>
             ${history.length > 1 ? `<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
               <button type="button" id="br-prev" class="btn-gold btn-sm" aria-label="${en ? 'Previous Battle Report' : '上一场战报'}" ${idx >= history.length - 1 ? 'disabled' : ''}>◀ ${en ? 'Prev' : '上一场'}</button>
               <small style="color:var(--text-dim)">${idx + 1} / ${history.length}</small>
               <button type="button" id="br-next" class="btn-gold btn-sm" aria-label="${en ? 'Next Battle Report' : '下一场战报'}" ${idx <= 0 ? 'disabled' : ''}>${en ? 'Next' : '下一场'} ▶</button>
             </div>` : ''}
           </div>
           ${rowsHtml}
         </div>
         <div class="modal-btns">
           <button id="btn-copy-report" class="btn-gold btn-sm" type="button" title="${en ? 'Copy battle report summary to clipboard' : '复制本场战役详析战报到剪贴板'}" aria-label="${en ? 'Copy battle report summary to clipboard' : '复制战役战报到剪贴板'}">${i18nT('br.copyBtn', en ? '📋 Copy Report & Map Link' : '📋 复制战报与同图链接')}</button>
           <button type="button" id="btn-close-modal" class="btn-gold">${en ? 'Close' : '关闭战报'}</button>
         </div>
         <div class="modal-key-hint">${i18nT('modal.returnMapHint', '按回车或空格键返回大地图')}</div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      const crBtn = $('btn-copy-report');
      if (crBtn) crBtn.onclick = () => {
        const titleDisp = battleTitleLabel(lr.title, en ? 'Skirmish' : '遭遇战');
        const scenMeta = lr.scenario ? i18nT('scen.' + lr.scenario, SCENARIOS[lr.scenario]?.name || lr.scenario) : '';
        const diffMeta = lr.diff ? i18nT({ easy: 'start.easy', normal: 'start.norm', hard: 'start.hard' }[lr.diff] || '', lr.diff) : '';
        const seedMeta = lr.mapSeed ? String(lr.mapSeed) : '';
        const shareMetaLine = [scenMeta, seedMeta, diffMeta].filter(Boolean).join(' · ');
        const challengeLine = (lr.mapSeed === 'ISLE-673' && lr.day === 1 && lr.win !== false && !lr.mutators?.length && !lr.campaignChapter)
          ? i18nT('br.challengeIsle673', '挑战同款种子：你能不靠疾风行军双收金矿与宝箱吗？')
          : '';
        const shareUrl = buildSeedShareUrl({
          seed: lr.mapSeed,
          scenario: lr.scenario,
          diff: lr.diff,
          heroClass: lr.heroClass,
          mutators: lr.mutators,
        });
        const shareLine = shareUrl
          ? i18nT('br.shareLink', en ? '👉 Play same map: {url}' : '👉 同图开战：{url}').replaceAll('{url}', shareUrl)
          : '';
        const lines = en ? [
          `⚔ [HoMM 3D · Battle Report] Day ${lr.day || 1} · ${titleDisp}`,
          ...(shareMetaLine ? [shareMetaLine] : []),
          `${lr.rounds || 1} Rounds | Kills ${lr.kills || 0} | Total DMG ${totalDmg} | ${totalLost === 0 ? 'Flawless Victory' : `Lost ${totalLost}`}${lr.healed ? ` | Heal ${lr.healed}` : ''}`,
          ...squads.map((sq, i) => `- ${i === 0 && sq.dmg > 0 ? '[MVP] ' : ''}${unitName(sq.type, sq.name)}: ${sq.dmg || 0} DMG (${Math.round(((sq.dmg || 0) / totalDmg) * 100)}%) · ${sq.start}→${sq.end}`),
          ...(challengeLine ? [challengeLine] : []),
          ...(shareLine ? [shareLine] : []),
        ].join('\n') : [
          `⚔【英雄无敌 3D · 战役战报】第 ${lr.day || 1} 天 · ${lr.title || '遭遇战'}`,
          ...(shareMetaLine ? [shareMetaLine] : []),
          `历时 ${lr.rounds || 1} 回合 | 歼敌 ${lr.kills || 0} | 总输出 ${totalDmg} | ${totalLost === 0 ? '零伤亡完美大捷' : `阵亡 ${totalLost} 名`}${lr.healed ? ` | 治疗 ${lr.healed}` : ''}`,
          ...squads.map((sq, i) => `- ${i === 0 && sq.dmg > 0 ? '[MVP] ' : ''}${sq.name}: 输出 ${sq.dmg || 0} (${Math.round(((sq.dmg || 0) / totalDmg) * 100)}%) · ${sq.start}→${sq.end}`),
          ...(challengeLine ? [challengeLine] : []),
          ...(shareLine ? [shareLine] : []),
        ].join('\n');
        this.copyTextSafe(lines, {
          btn: crBtn,
          onSuccess: () => {
            playRichSfx('ui_tab');
            if (crBtn.isConnected) crBtn.textContent = en ? '✔ Copied' : '✔ 已复制';
            this.toast(en ? '📋 Battle report copied to clipboard!' : '📋 已复制战役战报到剪贴板！', 'good');
          },
        });
      };
      const pv = $('br-prev'), nx = $('br-next');
      if (pv) pv.onclick = () => { if (idx < history.length - 1) { idx++; render(); } };
      if (nx) nx.onclick = () => { if (idx > 0) { idx--; render(); } };
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 王国作战室总览面板（K） ----------
  openKingdom(state, world, onSelectHero = null, opts = {}) {
    playUiSfx('scroll_open');
    const en = getLang() === 'en';
    const inc = this.computeDailyIncome(state);
    const objs = world ? [...world.objects.values()] : [];
    const enemyCastles = objs.filter(o => o.kind === 'enemyCastle').length;
    const enemyHeroes = world ? world.enemyHeroes.length : 0;
    const monstersLeft = objs.filter(o => o.kind === 'monster').length;
    const scKey = state.scenario || 'classic';
    const sc = SCENARIOS[scKey] || SCENARIOS.classic;
    const scName = i18nT('scen.' + scKey, sc.name);
    const bldObj = state.buildings || {};
    const bList = Object.entries(bldObj).filter(([, v]) => v).map(([k]) => buildingName(k, TOWN_BUILDINGS[k]?.name || k));
    const kwBuilt12 = Object.keys(TOWN_BUILDINGS).filter(k => !!bldObj[k]).length + (state.barracksUpgraded ? 1 : 0);
    const kwFortLv = bldObj.castle_keep ? 'Lv.3' : (bldObj.citadel ? 'Lv.2' : 'Lv.1');
    const capDailyTax = 500 + (bldObj.city_hall ? 500 : 0) + (bldObj.capitol ? 1000 : 0) + (bldObj.grail_shrine ? 2500 : 0);
    const chronicle = (state.chronicle || []).slice().reverse();
    const chronHtml = chronicle.length
      ? `<div class="chronicle-list">${chronicle.slice(0, 20).map(c => `<div class="chronicle-item"><b>${en ? `Day ${c.day}` : `第${c.day}天`}</b>${en ? localizeRuntimeText(c.text) : c.text}</div>`).join('')}</div>`
      : `<div style="font-size:12px;color:var(--text-dim);margin-top:4px">${en ? 'Your chronicle has just begun — await legendary deeds…' : '征程刚刚启幕，静候史诗书写…'}</div>`;
    const seedStr = world?.mapSeed ? String(world.mapSeed) : '';
    const seedBadge = seedStr
      ? `<button id="btn-copy-seed" type="button" class="btn-gold btn-sm" style="margin-left:10px;vertical-align:middle;font-size:11px;padding:2px 8px" title="${en ? 'Copy map seed to share or replay this archipelago!' : '点击复制本地图种子分享给好友复现同图！'}" aria-label="${en ? `Copy map seed ${seedStr}` : `复制地图种子 ${seedStr}`}">📋 ${en ? 'Seed' : '种子'}: ${seedStr}</button>`
      : '';
    const heroesList = state.heroes && state.heroes.length ? state.heroes : [state.hero];
    const totalMight = evalArmyPower([
      ...heroesList.flatMap(hr => hr.army || []),
      ...(state.garrison || []),
    ]);
    const garrisonCnt = (state.garrison || []).reduce((s, g) => s + g.count, 0);
    const totalMines = (state.mines?.sawmill || 0) + (state.mines?.ore || 0) + (state.mines?.gold || 0);
    const fortsHeld = 1 + (state.capturedCastles || 0);
    const daySuffix = i18nT('kw.daily', '/天');
    const wkSuffix = i18nT('kw.weekly', '/周');
    const minesDetail = en
      ? `(G:${state.mines.gold}·W:${state.mines.sawmill}·O:${state.mines.ore})`
      : `(金${state.mines.gold}·木${state.mines.sawmill}·矿${state.mines.ore})`;

    const bd = inc.breakdown || {};
    const castleCoreGold = (bd.base || 0) + Math.max(0, (bd.bGold || 0) - (bd.grailGold || 0)) + (bd.castleCapGold || 0);
    const extraHeroGold = (bd.estatesGold || 0) + (bd.heroSpecGold || 0) + (bd.artGold || 0);
    const goldSrcParts = [
      castleCoreGold > 0 && { cls: 'is-castle', txt: `${i18nT('kw.src.castle', '城堡')} +${castleCoreGold}` },
      (bd.minesGold || 0) > 0 && { cls: 'is-mine', txt: `${i18nT('kw.src.mines', '矿脉')} +${bd.minesGold}` },
      (bd.grailGold || 0) > 0 && { cls: 'is-grail', txt: `${i18nT('kw.src.grail', '圣杯')} +${bd.grailGold}` },
      extraHeroGold > 0 && { cls: 'is-estate', txt: `${i18nT('kw.src.estates', '理财/专长')} +${extraHeroGold}` },
      (bd.weekMult && bd.weekMult !== 1) && { cls: 'is-week', txt: `${i18nT('kw.src.week', '周天象')} ×${bd.weekMult}` },
    ].filter(Boolean);
    const woodSrcParts = [
      (bd.minesWood || 0) > 0 && { cls: 'is-mine', txt: `${i18nT('kw.src.mines', '矿脉')} +${bd.minesWood}` },
      (bd.bonusMat || 0) > 0 && { cls: 'is-estate', txt: `${i18nT('kw.src.estates', '理财/专长')} +${bd.bonusMat}` },
      (bd.weekMat || 0) > 0 && { cls: 'is-week', txt: `${i18nT('kw.src.week', '周天象')} +${bd.weekMat}` },
    ].filter(Boolean);
    const oreSrcParts = [
      (bd.minesOre || 0) > 0 && { cls: 'is-mine', txt: `${i18nT('kw.src.mines', '矿脉')} +${bd.minesOre}` },
      (bd.bonusMat || 0) > 0 && { cls: 'is-estate', txt: `${i18nT('kw.src.estates', '理财/专长')} +${bd.bonusMat}` },
      (bd.weekMat || 0) > 0 && { cls: 'is-week', txt: `${i18nT('kw.src.week', '周天象')} +${bd.weekMat}` },
    ].filter(Boolean);
    const renderSrcRow = (parts) => parts.length
      ? `<div class="kw-res-src">${parts.map(p => `<span class="kw-src-chip ${p.cls}">${p.txt}</span>`).join('')}</div>`
      : `<div class="kw-res-src"><span class="kw-src-chip">${i18nT('kw.src.mines', '矿脉')} +0</span></div>`;
    const goldTitle = goldSrcParts.map(p => p.txt).join(' · ') || `${i18nT('kw.src.castle', '城堡')} +${inc.gold}`;
    const woodTitle = woodSrcParts.map(p => p.txt).join(' · ') || `${i18nT('kw.src.mines', '矿脉')} +0`;
    const oreTitle = oreSrcParts.map(p => p.txt).join(' · ') || `${i18nT('kw.src.mines', '矿脉')} +0`;

    const resLedgerHtml = `
      <div class="kw-res-grid" id="kw-res-ledger">
        <div class="kw-res-tile is-gold" title="${goldTitle}">
          <div class="kw-res-top"><span class="kw-jewel">${icon('gold', 20)}</span><span class="kw-res-lbl">${i18nT('res.gold', '金币')}</span></div>
          <div class="kw-res-stock">${state.res.gold}</div>
          <div class="kw-res-proj"><span class="kw-day">+${inc.gold}${daySuffix}</span><span class="kw-wk">+${inc.gold * 7}${wkSuffix}</span></div>
          ${renderSrcRow(goldSrcParts)}
        </div>
        <div class="kw-res-tile is-wood" title="${woodTitle}">
          <div class="kw-res-top"><span class="kw-jewel">${icon('wood', 20)}</span><span class="kw-res-lbl">${i18nT('res.wood', '木材')}</span></div>
          <div class="kw-res-stock">${state.res.wood}</div>
          <div class="kw-res-proj"><span class="kw-day">+${inc.wood}${daySuffix}</span><span class="kw-wk">+${inc.wood * 7}${wkSuffix}</span></div>
          ${renderSrcRow(woodSrcParts)}
        </div>
        <div class="kw-res-tile is-ore" title="${oreTitle}">
          <div class="kw-res-top"><span class="kw-jewel">${icon('ore', 20)}</span><span class="kw-res-lbl">${i18nT('res.ore', '矿石')}</span></div>
          <div class="kw-res-stock">${state.res.ore}</div>
          <div class="kw-res-proj"><span class="kw-day">+${inc.ore}${daySuffix}</span><span class="kw-wk">+${inc.ore * 7}${wkSuffix}</span></div>
          ${renderSrcRow(oreSrcParts)}
        </div>
      </div>
      <div class="kw-territory-strip">
        <span class="kw-ter-pill is-might">${icon('sword', 12)} ${i18nT('kingdom.might', '帝国总战力')} <b>${totalMight}</b></span>
        <span class="kw-ter-pill">${icon('castle', 12)} ${i18nT('kw.forts', '控制要塞')} <b>${fortsHeld}</b></span>
        <span class="kw-ter-pill">${icon('ore', 12)} ${i18nT('kw.mines', '控制矿脉')} <b>${totalMines}</b> <small>${minesDetail}</small></span>
        <span class="kw-ter-pill">${icon('shield', 12)} ${i18nT('kw.garrison', '城堡驻军')} <b>${garrisonCnt}</b></span>
      </div>`;

    const heroRosterHtml = heroesList.map((hr, hi) => {
      const isAct = hi === (state.activeHeroIdx || 0);
      const cls = HERO_CLASSES[hr.classId];
      const clsLbl = cls ? i18nT('clstag.' + hr.classId, cls.title) : '';
      const mpMax = Math.max(1, Number(hr.moveMax ?? 15));
      const mpRem = Math.max(0, Math.floor(hr.movePoints ?? 0));
      const mpPct = Math.max(0, Math.min(100, Math.round((mpRem / mpMax) * 100)));
      const mpCls = (hr._sleeping || mpRem <= 0) ? 'mp-low' : (mpPct >= 50 ? 'mp-ok' : 'mp-mid');
      const armyBadges = (hr.army || []).map(a =>
        `<span class="kw-army-chip" title="${unitName(a.type, UNITS[a.type]?.name || a.type)} ×${a.count}">${unitBadge(a.type, 22)}<b>${a.count}</b></span>`
      ).join('') || `<span style="font-size:11px;color:var(--text-dim)">${en ? 'No Troops' : '无部队'}</span>`;
      const actionLbl = isAct ? i18nT('kw.focus', '📍 定位') : i18nT('kw.switch', '⚔ 切换');
      const heroCardAria = en
        ? `${heroShortName(hr)} Lv.${hr.level} (${clsLbl || 'Hero'}, Move ${mpRem}/${mpMax}) — ${isAct ? 'Focus camera on hero' : 'Switch active hero'}`
        : `${heroShortName(hr)} Lv.${hr.level}（移动 ${mpRem}/${mpMax}）— ${isAct ? '定位镜头至此英雄' : '切换并定位此英雄'}`;
      return `<div class="kw-hero-card ${isAct ? 'is-active' : ''}" data-k-hero="${hi}" role="tab" aria-selected="${isAct ? 'true' : 'false'}" tabindex="0" aria-label="${heroCardAria}" title="${en ? 'Click or press Enter to focus & select this hero' : '点击或按回车切换并定位镜头至此英雄'}">
        <div class="kw-hero-head">
          <span class="kw-hero-ava">${heroPortrait(hr.classId, 36)}</span>
          <div class="kw-hero-info">
            <div class="kw-hero-name-row">
              <b>${heroShortName(hr)}</b>
              <span class="kw-lv-pill">Lv.${hr.level}</span>
              ${clsLbl ? `<small class="kw-cls-lbl">${clsLbl}</small>` : ''}
              ${isAct ? `<span class="kw-act-pill">${i18nT('kw.activeHero', '★ 当前')}</span>` : ''}
            </div>
            <div class="kw-hero-stats">
              <span>${en ? 'ATK ' : '攻'}<b>${hr.atk}</b> / ${en ? 'DEF ' : '防'}<b>${hr.def}</b></span>
              <span>${en ? 'MP ' : '魔'}<b>${hr.mp}/${hr.mpMax}</b></span>
              <span class="kw-mp-inline">
                <span class="kw-mp-track"><span class="kw-mp-fill ${mpCls}" style="width:${mpPct}%"></span></span>
                <small>${mpRem}/${mpMax}</small>
              </span>
            </div>
          </div>
          ${onSelectHero ? `<span class="kw-hero-go">${actionLbl}</span>` : ''}
        </div>
        <div class="kw-army-strip">${armyBadges}</div>
      </div>`;
    }).join('');
    const capCount = Math.max(0, Number(state.capturedCastles) || 0);
    const castleEntries = [
      {
        idx: 0,
        theme: 'royal',
        name: i18nT('town.capitalRoyal', '翡翠王都圣城'),
        meta: `${i18nT('kw.taxLabel', '日税')} +${capDailyTax}${daySuffix} · 🛡 ${kwFortLv} · ✦ ${kwBuilt12}/12`,
      },
      ...Array.from({ length: capCount }, (_, i) => ({
        idx: i + 1,
        theme: 'dread',
        name: en ? `${i18nT('town.fortDread', 'Liberated Dread Keep')} #${i + 1}` : `光复暗影要塞 #${i + 1}`,
        meta: `${i18nT('kw.tributeLabel', '进贡')} +500${daySuffix} · ${i18nT('kw.recruitDisc', '征兵 -5%')} · ✦ ${kwBuilt12}/12`,
      })),
    ];
    const castlesStripHtml = `<div id="kw-castles-strip" class="kw-castles-list">
      ${castleEntries.map(c => {
        const enterLbl = i18nT('kw.enterTown', '进入 3D 主城');
        const btnAria = en ? `Enter 3D Town: ${c.name}` : `进入 3D 主城：${c.name}`;
        return `<div class="kw-castle-row ${c.theme === 'dread' ? 'is-dread' : 'is-royal'}">
          <span class="kw-c-crest">${icon(c.theme === 'dread' ? 'skull' : 'castle', 16)}</span>
          <div class="kw-c-meta">
            <div class="kw-c-name">${c.name}</div>
            <div class="kw-c-sub">${c.meta}</div>
          </div>
          <button type="button" class="btn-gold btn-sm kw-enter-town-btn ${c.theme === 'dread' ? 'is-dread' : ''}" data-kw-enter-castle="${c.idx}" aria-label="${btnAria}">🏛 ${enterLbl}</button>
        </div>`;
      }).join('')}
    </div>`;

    const history = (state.battleHistory && state.battleHistory.length)
      ? state.battleHistory
      : (state.lastBattleReport ? [state.lastBattleReport] : []);
    let histIdx = 0;
    const renderKingdom = () => {
      const lr = history[histIdx] || null;
      const reportHtml = lr && lr.squads?.length ? (() => {
        const maxDmg = Math.max(1, ...lr.squads.map(s => s.dmg));
        const navHtml = history.length > 1
          ? `<span style="float:right;display:inline-flex;gap:4px">
               <button type="button" class="btn-gold btn-sm" id="kh-prev" aria-label="${en ? 'Previous battle' : '上一场战报'}" ${histIdx >= history.length - 1 ? 'disabled' : ''}>◀</button>
               <small style="color:var(--text-dim);align-self:center">${histIdx + 1}/${history.length}</small>
               <button type="button" class="btn-gold btn-sm" id="kh-next" aria-label="${en ? 'Next battle' : '下一场战报'}" ${histIdx <= 0 ? 'disabled' : ''}>▶</button>
             </span>` : '';
        const lrTitle = battleTitleLabel(lr.title, en ? 'Skirmish' : '遭遇战');
        return `<h3 style="margin-top:12px">${en ? `Battle Log · ${lr.day ? `Day ${lr.day} ` : ''}${lrTitle} (${lr.rounds || 1} rds · ${lr.kills || 0} kills)` : `战役战报 · ${lr.day ? `第${lr.day}天 ` : ''}${lr.title || '遭遇战'}（${lr.rounds || 1}回合 · 杀敌${lr.kills || 0}）`}${navHtml}</h3>
          <div style="display:flex;flex-direction:column;gap:4px;margin-top:5px">` +
          lr.squads.map((sq, sqIdx) => {
            const pct = Math.max(4, Math.round(sq.dmg / maxDmg * 100));
            const isMvp = sqIdx === 0 && sq.dmg > 0;
            return `<div style="font-size:11.5px;background:rgba(18,13,8,.65);padding:4px 8px;border-radius:5px;${isMvp ? 'border:1px solid rgba(255,215,107,.48)' : ''}">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span>${unitBadge(sq.type, 14)} <b>${unitName(sq.type, sq.name)}</b>${isMvp ? ' <small style="color:#fde047;font-weight:700">👑 MVP</small>' : ''} (${sq.end}/${sq.start}${sq.lost ? ` <small style="color:#fca5a5">-${sq.lost}</small>` : ` <small style="color:#4ade80">${en ? '0 loss' : '无损'}</small>`})</span>
                <b style="color:var(--gold)">${sq.dmg} ${en ? 'DMG' : '伤'}</b>
              </div>
              <div style="height:4px;background:rgba(255,255,255,.08);border-radius:3px;margin-top:3px;overflow:hidden">
                <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#3b82f6,#ffd76b)"></div>
              </div>
            </div>`;
          }).join('') + `</div>`;
      })() : '';
      this.openModal(
        `<div class="modal-title">${icon('crown', 20)} ${i18nT('kingdom.title', '王国总览')} · ${scName}${seedBadge}</div>
         <div class="barracks done" style="margin-bottom:10px"><span>🧭 <b>${i18nT('kingdom.advisor', '皇家军师建言')}</b>${en ? ': ' : '：'}${this.getAdvisorTip(state, world)}</span></div>
         <div class="hero-sheet-grid">
           <div class="panel-box">
             <h3>${i18nT('kw.treasury', '国库与周产总览')}</h3>
             ${resLedgerHtml}
             <h3 style="margin-top:12px">${i18nT('kingdom.roster', '在编英雄军团总览')}</h3>
             <div class="kw-roster-list" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.kwRosterAria', '在编英雄军团快速切换')}">${heroRosterHtml}</div>
             <h3 style="margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:8px">
               <span>${en ? 'Imperial Chronicle' : '帝国编年史'}</span>
               ${chronicle.length ? `<button id="btn-copy-chronicles" class="btn-gold btn-sm" type="button" style="font-size:10.5px;padding:2px 7px" title="${en ? 'Copy Imperial Chronicle to clipboard' : '复制本局帝国编年史与战绩摘要到剪贴板'}" aria-label="${en ? 'Copy Imperial Chronicle to clipboard' : '复制本局帝国编年史到剪贴板'}">${en ? '📜 Copy Chronicle' : '📜 复制编年史'}</button>` : ''}
             </h3>
             ${chronHtml}
           </div>
           <div class="panel-box">
             <h3>${en ? 'War Intel & Grail Progress' : '战局情报与圣杯线索'}</h3>
             <div class="stat-grid">
               <div class="stat-box"><span>${en ? 'Battles Won' : '已胜场次'}</span><b>${state.battlesWon}</b></div>
               <div class="stat-box"><span>${en ? 'Total Kills' : '累计击杀'}</span><b>${state.totalKills}</b></div>
               <div class="stat-box"><span>${en ? 'Enemy Castles' : '敌方城堡'}</span><b style="color:#fca5a5">${enemyCastles}${en ? '' : ' 座'}</b></div>
               <div class="stat-box"><span>${en ? 'Enemy Heroes' : '敌方英雄'}</span><b style="color:#fca5a5">${enemyHeroes}${en ? '' : ' 名'}</b></div>
               <div class="stat-box"><span>${en ? 'Wild Monsters' : '野外魔物'}</span><b>${monstersLeft}${en ? '' : ' 处'}</b></div>
               <div class="stat-box"><span>${en ? 'Obelisks' : '方尖碑进度'}</span><b style="color:#fde047">${state.obelisksVisited || 0}/${state.obeliskTotal || 3}</b></div>
             </div>
             ${(() => {
               const obTotal = Math.max(1, state.obeliskTotal || 3);
               const obVisited = Math.min(obTotal, state.obelisksVisited || 0);
               const expGrid = world?.explored;
               const obObjs = objs.filter(o => o.kind === 'landmark' && o.data?.landmark === 'obelisk');
               const obScoutedUnvisited = obObjs.filter(o => !o.data?.visited && (!expGrid || expGrid[o.x]?.[o.y])).length;
               const grailObj = objs.find(o => o.kind === 'landmark' && o.data?.landmark === 'grail_site');
               const grailFound = !!state.grailFound;
               const grailRevealed = !grailFound && !!(world?.grailPos || grailObj || obVisited >= obTotal);
               const pips = [];
               for (let i = 0; i < obTotal; i++) {
                 if (i < obVisited) {
                   pips.push(`<span class="kw-ob-pip is-visited ${grailRevealed || grailFound ? 'is-unlocked' : ''}" title="${en ? 'Obelisk Deciphered' : '已参悟方尖碑'}">◆</span>`);
                 } else if (i < obVisited + obScoutedUnvisited) {
                   pips.push(`<span class="kw-ob-pip is-scouted" title="${en ? 'Obelisk Scouted (Unvisited)' : '已探明方尖碑（待参悟）'}">◈</span>`);
                 } else {
                   pips.push(`<span class="kw-ob-pip is-unknown" title="${en ? 'Unexplored Obelisk' : '未探明方尖碑'}">◇</span>`);
                 }
               }
               const rightCtrl = grailFound
                 ? `<span class="kw-ob-status is-found">👑 ${i18nT('kw.grailFound', '传说圣杯已掘出')}</span>`
                 : grailRevealed
                   ? `<button type="button" id="btn-kw-grail-atlas" class="kw-ob-atlas-btn is-grail" aria-label="${i18nT('kw.grailRevealedBtn', '圣杯坐标已破译 · 沙盘定位')}">✦ ${i18nT('kw.grailRevealedBtn', '圣杯坐标已破译 · 沙盘定位')}</button>`
                   : `<span class="kw-ob-status">${obVisited}/${obTotal}</span><button type="button" id="btn-kw-open-atlas" class="kw-ob-atlas-btn is-subtle" aria-label="${i18nT('map.worldmapTip', '打开全屏交互式战略世界沙盘 (T)')}">${icon('map', 11)} ${i18nT('kw.atlasJump', '战略沙盘 [T]')}</button>`;
               return `<div id="kw-obelisk-strip" class="kw-obelisk-strip ${grailRevealed ? 'is-grail-ready' : (grailFound ? 'is-grail-found' : '')}">
                 <div class="kw-ob-left">
                   <span class="kw-ob-title">${i18nT('kw.obeliskTitle', '远古方尖碑与圣杯线索')}</span>
                   <span class="kw-ob-pips" aria-label="${obVisited}/${obTotal}">${pips.join('')}</span>
                 </div>
                 <div class="kw-ob-right">${rightCtrl}</div>
               </div>`;
             })()}
             ${state.weekEvent ? `<div class="barracks done" style="margin-top:10px;margin-bottom:0"><span>✦ ${en ? 'Weekly Astrology' : '当前周天象'}${en ? ': ' : '：'}${weekEventName(state.weekEvent)} — ${weekEventDesc(state.weekEvent)}</span></div>` : ''}
             ${(() => {
               const mw = world?.type?.length || 36, mh = world?.type?.[0]?.length || 36;
               const discSet = new Set(state.discoveredRegions || ['royal_heartland']);
               const regSpots = [[0.24, 0.78], [0.50, 0.50], [0.24, 0.24], [0.76, 0.24], [0.76, 0.76]];
               const regTags = regSpots.map(([fx, fy]) => {
                 const rx = Math.floor(fx * mw), ry = Math.floor(fy * mh);
                 const rg = getRegionAt(rx, ry, state.scenario, mw, mh);
                 const ok = discSet.has(rg.id);
                 if (ok) {
                   const rJumpTip = i18nT('kw.regionJumpHint', '点击镜头飞跃至此疆域');
                   return `<button type="button" class="kw-reg-pill is-discovered" data-kw-region="${rg.id}" data-kw-tx="${rx}" data-kw-ty="${ry}" title="${rJumpTip}" aria-label="${rg.name} — ${rJumpTip}">✔ ${rg.name} <span class="kw-reg-go">🧭</span></button>`;
                 }
                 return `<span class="kw-reg-pill is-fog" data-kw-region="${rg.id}" title="${i18nT('kw.regionFogHint', '尚未探明，派遣英雄探索对应方位解锁')}">◇ ${i18nT('kw.unexplored', '未探明')}</span>`;
               }).join('');
               const regPct = Math.min(100, Math.round((discSet.size / 5) * 100));
               const muts = (state.mutators || []).map(mk => i18nT('mut.' + mk, MUTATORS[mk]?.name || mk)).filter(Boolean);
               const mutLine = muts.length ? `<div style="margin-top:6px;font-size:11px;color:#fbbf24">✦ ${en ? 'Challenge Mutators: ' : '挑战词条：'}${muts.join(' · ')}</div>` : '';
               const stashLen = (state.relicStash || []).length;
               const stashLine = stashLen ? `<div style="margin-top:4px;font-size:11px;color:#c084fc">🎒 ${en ? `Shared Kingdom Relic Stash: <b>${stashLen}</b>` : `王国共享行囊待配宝物：<b>${stashLen}</b> 件`}</div>` : '';
               return `<div id="kw-region-mastery-strip" class="kw-region-mastery">
                 <div class="kw-reg-head"><span>🗺 ${i18nT('kw.regionsTitle', '大陆五大疆域探索')}</span><span class="kw-reg-cnt">${discSet.size}/5</span></div>
                 <div class="kw-reg-bar"><span class="kw-reg-bar-fill" style="width:${regPct}%"></span></div>
                 <div class="kw-reg-pills">${regTags}</div>
                 ${mutLine}${stashLine}
               </div>`;
             })()}
             <h3 style="margin-top:12px">${i18nT('kw.castlesTitle', '王国城池总览')} (${fortsHeld})</h3>
             ${castlesStripHtml}
             <div style="font-size:11px;color:var(--text-dim);line-height:1.55;margin-top:5px">${bList.length ? bList.join(' · ') : (en ? 'Base Keep (prioritize City Hall & Heroes Tavern)' : '基础城堡（建议优先建造议会大厅与酒馆）')}</div>
             ${reportHtml}
           </div>
         </div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button></div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      const csBtn = $('btn-copy-seed');
      this.els.modalBox.querySelectorAll('[data-k-hero]').forEach(el => {
        el.onclick = () => {
          const hi = Number(el.dataset.kHero);
          this.closeModal();
          onSelectHero?.(hi);
        };
        el.addEventListener('keydown', (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            el.click();
          }
        });
      });
      this.els.modalBox.querySelectorAll('[data-kw-enter-castle]').forEach(btn => {
        btn.onclick = () => {
          const cIdx = Number(btn.dataset.kwEnterCastle) || 0;
          playRichSfx('parchment');
          if (typeof opts?.onEnterCastle === 'function') {
            opts.onEnterCastle(cIdx);
            return;
          }
          this.closeModal();
          const quickBtn = $('btn-castle-quick');
          if (quickBtn) {
            quickBtn.click();
            if (cIdx > 0) queueMicrotask(() => this.setTownCastleIdx?.(cIdx));
          }
        };
      });
      this.els.modalBox.querySelectorAll('[data-kw-region][data-kw-tx]').forEach(btn => {
        btn.onclick = () => {
          const tx = Number(btn.dataset.kwTx);
          const ty = Number(btn.dataset.kwTy);
          this.closeModal();
          this.h.onGlideToTile?.(tx, ty);
        };
      });
      const kwGrailBtn = $('btn-kw-grail-atlas');
      if (kwGrailBtn) kwGrailBtn.onclick = () => {
        this.closeModal();
        this.h.onQuestClick?.('grailAtlas');
      };
      const kwAtlasBtn = $('btn-kw-open-atlas');
      if (kwAtlasBtn) kwAtlasBtn.onclick = () => {
        this.closeModal();
        this.h.onQuestClick?.('worldmap');
      };
      if (csBtn && seedStr) csBtn.onclick = () => {
        const diffKey = opts?.diff || getDifficultyKey?.() || 'normal';
        const heroCls = state.hero?.classId || state.heroClass || 'paladin';
        const shareUrl = buildSeedShareUrl({
          seed: seedStr,
          scenario: scKey,
          diff: diffKey,
          heroClass: heroCls,
          mutators: state.mutators,
        });
        const normSeed = seedStr.trim().toUpperCase();
        const diffLabel = i18nT({ easy: 'start.easy', normal: 'start.norm', hard: 'start.hard' }[diffKey] || 'start.norm', diffKey);
        const copyVal = shareUrl
          ? i18nT(
              'share.kingdomSeed',
              en
                ? '🎲 [HoMM 3D] Map Seed {seed} ({scen} · {diff}): {url}'
                : '🎲《王座纪元》同图种子 {seed}（{scen}·{diff}）：{url}'
            )
              .replaceAll('{seed}', normSeed)
              .replaceAll('{scen}', scName)
              .replaceAll('{diff}', diffLabel)
              .replaceAll('{url}', shareUrl)
          : seedStr;
        this.copyTextSafe(copyVal, {
          btn: csBtn,
          onSuccess: () => {
            playRichSfx('ui_tab');
            if (csBtn.isConnected) csBtn.textContent = en ? `✔ Copied ${seedStr}` : `✔ 已复制 ${seedStr}`;
            this.toast(en ? `📋 Copied map seed [${seedStr}]!` : `📋 已复制地图种子【${seedStr}】，可在开局界面输入复现相同大陆！`, 'good');
          },
        });
      };
      const chBtn = $('btn-copy-chronicles');
      if (chBtn) chBtn.onclick = () => {
        const lines = [
          en ? `[Heroes of Might & Magic 3D — Imperial Chronicle]` : `【英雄无敌 3D · 王座纪元 — 帝国编年史】`,
          en
            ? `Scenario: ${scName} | Day ${state.day} | Total Might ${totalMight} | Wins ${state.battlesWon} | Kills ${state.totalKills}${seedStr ? ` | Seed ${seedStr}` : ''}`
            : `剧本：${SCENARIOS[state.scenario]?.name || state.scenario} | 第 ${state.day} 天 | 帝国总战力 ${totalMight} | 胜场 ${state.battlesWon} | 击杀 ${state.totalKills}${seedStr ? ` | 种子 ${seedStr}` : ''}`,
          ...(state.chronicle || []).map(c => en ? `- Day ${c.day}: ${localizeRuntimeText(c.text)}` : `- 第 ${c.day} 天：${c.text}`),
        ].join('\n');
        this.copyTextSafe(lines, {
          btn: chBtn,
          onSuccess: () => {
            playRichSfx('ui_tab');
            if (chBtn.isConnected) chBtn.textContent = en ? '✔ Copied' : '✔ 已复制';
            this.toast(en ? '📜 Copied Imperial Chronicle to clipboard!' : '📜 已复制帝国编年史全文到剪贴板！', 'good');
          },
        });
      };
      const prev = $('kh-prev'), next = $('kh-next');
      if (prev) prev.onclick = () => { if (histIdx < history.length - 1) { histIdx++; renderKingdom(); } };
      if (next) next.onclick = () => { if (histIdx > 0) { histIdx--; renderKingdom(); } };
      this._modalRerender = () => this.openKingdom(state, world, onSelectHero, opts);
    };
    renderKingdom();
  }

  // ---------- 3 章节联动剧情战役《王座纪元三部曲》选择弹窗 ----------
  openCampaignModal(onStartChapter) {
    playUiSfx('scroll_open');
    const render = () => {
      const prog = loadCampaign();
      const ch = prog.carryHero;
      const en = getLang() === 'en';
      const clearedNums = [1, 2, 3].filter(n => !!prog.cleared[n]);
      const allCleared = clearedNums.length === 3;
      const totalDays = clearedNums.reduce((s, n) => s + (prog.cleared[n]?.day || 0), 0);
      const campTitle = allCleared
        ? (en ? '👑 Eternal Sovereign of the Throne' : '👑 王座纪元永恒皇帝')
        : clearedNums.length === 2
          ? (en ? '⚔ Grand Marshal · Twin-Crown Vanquisher' : '⚔ 双王克星大元帅')
          : clearedNums.length === 1
            ? (en ? '🛡 Emerald Liberator' : '🛡 翡翠解放者')
            : (en ? '🌱 Rising Royal Commander' : '🌱 新晋王国统帅');

      const stepLabels = [
        i18nT('camp.stepper.ch1', '第一章 翡翠破晓'),
        i18nT('camp.stepper.ch2', '第二章 双王之影'),
        i18nT('camp.stepper.ch3', '终章 焦土终焉'),
      ];
      const romanMap = ['I', 'II', 'III'];
      const stepperHtml = `<div id="camp-stepper" class="camp-stepper" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.campStepAria', '三部曲战役章节导航')}">` +
        CAMPAIGN_CHAPTERS.map((c, idx) => {
          const unlocked = c.chapter <= prog.unlockedChapter;
          const cleared = !!prog.cleared[c.chapter];
          const isCurrent = unlocked && !cleared && c.chapter === prog.unlockedChapter;
          const stateCls = cleared ? 'is-cleared' : (isCurrent ? 'is-current' : (unlocked ? 'is-unlocked' : 'is-locked'));
          const statusSub = cleared
            ? (en ? `✔ Best ${prog.cleared[c.chapter].day}d` : `✔ ${prog.cleared[c.chapter].day}天通关`)
            : (unlocked ? (en ? '⚔ Ready' : '⚔ 可出征') : (en ? '🔒 Locked' : '🔒 未解锁'));
          const conn = idx < 2
            ? `<div class="camp-step-line ${cleared ? 'is-lit' : ''}" aria-hidden="true"><span>→</span></div>`
            : '';
          return `<button type="button" role="tab" aria-selected="${isCurrent ? 'true' : 'false'}" class="camp-step-node ${stateCls}" data-camp-step="${c.chapter}" aria-label="${stepLabels[idx]} — ${statusSub}" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}" ${unlocked ? '' : 'disabled'}>
            <span class="camp-step-orb">${cleared ? '✔' : romanMap[idx]}</span>
            <span class="camp-step-txt"><b>${stepLabels[idx]}</b><small>${statusSub}</small></span>
          </button>${conn}`;
        }).join('') + `</div>`;

      const chronicleBar = `
        <div id="camp-chronicle-bar" class="barracks ${clearedNums.length ? 'done' : ''}" style="margin-bottom:8px;justify-content:space-between;flex-wrap:wrap;gap:6px">
          <span style="font-size:12px">📜 <b>${en ? 'Throne Chronicle Hall' : '王座编年殿堂'}</b> · ${en ? 'Progress' : '进度'} <b>${clearedNums.length}/3</b>${en ? '' : ' 章'} · ${en ? 'Rank' : '军衔'} <b style="color:var(--gold)">${campTitle}</b>${clearedNums.length ? (en ? ` · Best Total <b>${totalDays}d</b>` : ` · 最佳累计 <b>${totalDays}</b> 天`) : ''}</span>
          ${clearedNums.length ? `<button id="btn-camp-share" class="btn-gold btn-sm" type="button">${en ? '📋 Copy Trilogy Record' : '📋 复制三部曲战绩'}</button>` : `<small style="color:var(--text-dim)">${en ? 'Clear chapters to record speedrun annals' : '通关各章即可点亮编年史速通纪录'}</small>`}
        </div>`;
      const carryArtNames = (ch?.artifacts || []).map(k => artifactName(k, ARTIFACTS_FULL[k]?.name || k));
      const carryArtHtml = carryArtNames.length
        ? `<div style="font-size:11px;color:#e9d5ff;margin-top:3px">✦ ${en ? 'Inherited Relics: ' : '继承神器：'}${carryArtNames.slice(0, 4).join(' · ')}${carryArtNames.length > 4 ? (en ? ` (+${carryArtNames.length - 4} more)` : ` 等 ${carryArtNames.length} 件`) : ''}</div>`
        : '';
      const carryBanner = ch
        ? `<div class="barracks done" style="margin-bottom:10px;justify-content:space-between">
             <div style="display:flex;align-items:center;gap:8px">
               ${heroPortrait(ch.classId, 32)}
               <div>
                 <span><b>${en ? 'Veteran Inherited Commander: ' : '历战继承统帅：'}</b>${heroShortName(ch)} Lv.${ch.level} ${en ? `(ATK ${ch.atk} DEF ${ch.def} MP ${ch.mpMax} · ${ch.artifacts?.length || 0} Relics)` : `（攻${ch.atk} 防${ch.def} 魔${ch.mpMax} · 随身神器 ${ch.artifacts?.length || 0} 件）`}</span>
                 ${carryArtHtml}
               </div>
             </div>
             <small style="color:#4ade80;flex-shrink:0">${en ? 'Auto-inherited in Ch. II / III' : '出征第二/三章自动继承'}</small>
           </div>`
        : `<div class="barracks" style="margin-bottom:10px"><span>${en ? 'Clear Chapter I to carry your Hero Level, Attributes, Skills & Legendary Relics across the Trilogy!' : '完成第一章后，你的英雄等级、属性、技能与全部传奇宝物将跨章节继承至后续史诗战役！'}</span></div>`;

      const cards = CAMPAIGN_CHAPTERS.map(c => {
        const unlocked = c.chapter <= prog.unlockedChapter;
        const cleared = prog.cleared[c.chapter];
        const ci = campaignChapterInfo(c);
        const diffLbl = en
          ? ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[c.diff] || 'Normal')
          : ({ easy: '简单', normal: '普通', hard: '困难' }[c.diff] || '普通');
        const crestIco = c.chapter === 3 ? 'dragon' : c.chapter === 2 ? 'crown' : 'sword';
        return `<div class="card camp-card camp-ch-${c.chapter} ${cleared ? 'card-built' : ''} ${unlocked ? '' : 'is-locked'}">
          <div>
            <div class="camp-crest-banner">
              <div class="camp-crest-medallion">${icon(crestIco, 22)}</div>
              <div class="camp-crest-meta">
                <div class="camp-roman">${c.roman || `CHAPTER ${c.chapter}`}</div>
                <div class="camp-crest-title">${ci.title}</div>
                <div class="camp-crest-sub">${ci.subtitle} · ${en ? 'Difficulty: ' : '难度：'}${diffLbl}</div>
              </div>
              <span class="camp-status-seal ${cleared ? 'is-cleared' : (unlocked ? 'is-open' : 'is-locked')}">
                ${cleared ? (en ? `✔ Best ${cleared.day}d` : `✔ 最佳 ${cleared.day} 天`) : (unlocked ? (en ? '⚔ Ready' : '⚔ 可出征') : (en ? '🔒 Locked' : '🔒 未解锁'))}
              </span>
            </div>
            <div class="card-stats camp-lore-text">${ci.lore}</div>
            <div class="card-trait camp-goal-ribbon">🎯 ${en ? 'Goal: ' : '目标：'}${ci.goal}</div>
            <div class="camp-reward-note">✦ ${ci.rewardTip}</div>
          </div>
          <div class="card-btns" style="margin-top:10px">
            <button type="button" data-camp-ch="${c.chapter}" class="${unlocked ? 'btn-primary' : ''}" ${unlocked ? '' : 'disabled'}>${unlocked ? (cleared ? (en ? 'Replay Chapter' : '重温此章') : (en ? '⚔ Embark' : '⚔ 启程出征')) : (en ? 'Clear Previous Chapter' : '需先通关前章')}</button>
          </div>
        </div>`;
      }).join('');

      this.openModal(
        `<div class="modal-title">${icon('crown', 20)} ${i18nT('camp.title', '剧情战役 · 《王座纪元三部曲》')}</div>
         ${allCleared ? `<div class="barracks done" style="justify-content:center;border-color:#fbbf24"><span>👑 ${en ? 'Crowned [Eternal Sovereign of the Age of Thrones]! All 3 Chapters Cleared!' : '恭喜加冕【王座三部曲永恒统帅】殿堂荣耀！三章全数通关！'}</span></div>` : ''}
         ${stepperHtml}
         ${chronicleBar}
         ${carryBanner}
         <div class="cards-wide camp-cards-grid">${cards}</div>
         <div class="modal-btns">
           <button type="button" id="btn-camp-reset" class="btn-gold btn-danger btn-sm">${i18nT('camp.reset', '重置战役进度')}</button>
           <button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.back', '返回主界面')}</button>
         </div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      const shareCamp = $('btn-camp-share');
      if (shareCamp) shareCamp.onclick = () => {
        const lines = clearedNums.map(n => en
          ? `Ch.${n}(${prog.cleared[n].day}d·${heroShortName({ name: prog.cleared[n].heroName })})`
          : `第${n}章(${prog.cleared[n].day}天·${prog.cleared[n].heroName})`).join(' | ');
        const txt = en
          ? `[Heroes of Might & Magic 3D · Age of Thrones] ${campTitle} · ${clearedNums.length}/3 Cleared (${totalDays}d total) · ${lines}`
          : `【英雄无敌 3D · 王座纪元三部曲】${campTitle} · 已通关 ${clearedNums.length}/3 章（累计 ${totalDays} 天）· ${lines}`;
        this.copyTextSafe(txt, {
          onSuccess: () => {
            this.toast(en ? '📋 Copied Trilogy Record to clipboard!' : '📋 已复制三部曲荣誉战绩到剪贴板！', 'good');
          },
        });
      };
      $('btn-camp-reset').onclick = () => {
        resetCampaign();
        this.toast(en ? 'Campaign Trilogy progress reset' : '剧情战役进度已重置', 'warn');
        render();
      };
      const openCh = (chNum) => {
        const def = CAMPAIGN_CHAPTERS.find(x => x.chapter === chNum);
        if (def && def.chapter <= prog.unlockedChapter) {
          this.openCampaignBriefing(def, prog, bonus => { this.closeModal(); onStartChapter?.(def, bonus); }, render);
        }
      };
      this.els.modalBox.querySelectorAll('[data-camp-ch]').forEach(btn => {
        btn.onclick = () => openCh(Number(btn.dataset.campCh));
      });
      this.els.modalBox.querySelectorAll('[data-camp-step]').forEach(btn => {
        btn.onclick = () => openCh(Number(btn.dataset.campStep));
      });
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 经典 H3 剧情战役战前简报卷轴 + 皇室诏令三选一开局红利 ----------
  openCampaignBriefing(chDef, prog, onLaunch, onBack) {
    let pickedIdx = 0;
    const bonuses = chDef.bonuses || [];
    const renderBrief = () => {
      const en = getLang() === 'en';
      const ci = campaignChapterInfo(chDef);
      const ch = chDef.chapter > 1 ? prog.carryHero : null;
      const decreeNum = ['I', 'II', 'III'];
      const bonusHtml = bonuses.map((b, i) => {
        const bi = campaignBonusInfo(b);
        return `
        <div class="card camp-decree-card ${i === pickedIdx ? 'card-built is-selected' : ''}" role="tab" tabindex="0" aria-selected="${i === pickedIdx ? 'true' : 'false'}" aria-label="${bi.title}: ${bi.desc}" data-camp-bonus="${i}" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">
          <div class="camp-decree-top">
            <span class="camp-decree-ribbon"><kbd class="sp-key">${i + 1}</kbd> ${en ? 'Decree' : '诏令'} ${decreeNum[i] || (i + 1)}</span>
            ${i === pickedIdx ? `<span class="camp-decree-check">${en ? '✔ Selected' : '✔ 已颁行'}</span>` : `<span class="camp-decree-pick">${en ? 'Click to select' : '点击择定'}</span>`}
          </div>
          <div class="camp-decree-body">
            <span class="camp-decree-orb">${icon(b.icon || 'star', 18)}</span>
            <div>
              <div class="camp-decree-title">${bi.title}</div>
              <div class="card-stats">${bi.desc}</div>
            </div>
          </div>
        </div>`;
      }).join('');
      this.openModal(
        `<div class="camp-brief-header camp-ch-${chDef.chapter}">
           <div class="camp-brief-roman">${chDef.roman || `CHAPTER ${chDef.chapter}`}</div>
           <div class="modal-title" style="margin-bottom:4px">${icon(chDef.chapter === 3 ? 'dragon' : chDef.chapter === 2 ? 'crown' : 'sword', 22)} ${ci.title}</div>
           <div class="camp-brief-orn" aria-hidden="true"></div>
         </div>
         <div class="panel-box camp-scroll-box">
           <div style="font-size:12.5px;line-height:1.85;color:var(--text-hi)">${ci.lore}</div>
           <div class="camp-goal-ribbon" style="margin-top:8px">🎯 ${en ? 'Objective: ' : '战役目标：'}<b>${ci.goal}</b></div>
         </div>
         ${ch ? `<div class="barracks done" style="margin-bottom:10px">
           ${heroPortrait(ch.classId, 28)}
           <span><b>${en ? 'Returning Veteran Commander: ' : '历战英雄回归：'}</b>${heroShortName(ch)} Lv.${ch.level} ${en ? `(ATK ${ch.atk} DEF ${ch.def} MP ${ch.mpMax} · ${ch.artifacts?.length || 0} Relics) marches to war!` : `（攻${ch.atk} 防${ch.def} 魔${ch.mpMax} · 神器 ${ch.artifacts?.length || 0} 件）将率军出征！`}</span>
         </div>` : ''}
         <div class="sec-title" style="margin-top:4px">${i18nT('camp.decree', '✦ 皇室战前诏令（三选一开局赏赐）')}</div>
         <div class="cards-wide camp-decree-grid" role="tablist" aria-label="${i18nT('tab.campDecreeAria', '皇室战前诏令选择')}">${bonusHtml}</div>
         <div class="modal-btns" style="margin-top:12px">
           <button type="button" id="btn-camp-back" class="btn-gold">${en ? 'Back to Chapters' : '返回章节'}</button>
           <button type="button" id="btn-camp-launch" class="btn-gold btn-primary">${en ? '⚔ Launch Campaign' : '⚔ 挥师出征'}</button>
         </div>`
      );
      this.els.modalBox.querySelectorAll('[data-camp-bonus]').forEach(el => {
        el.onclick = () => { pickedIdx = Number(el.dataset.campBonus); playRichSfx('ui_tab'); renderBrief(); };
      });
      $('btn-camp-back').onclick = () => onBack?.();
      $('btn-camp-launch').onclick = () => onLaunch?.(bonuses[pickedIdx] || null);
      this._modalRerender = renderBrief;
    };
    renderBrief();
  }

  // ---------- 战场实时部队战术档案弹窗（右键单位 / 点击行动队列徽章 / 按 I 键查阅） ----------
  showUnitInspect(st, battle) { return this.openBattleStackInspect(st, battle); }
  openBattleStackInspect(st, battle) {
    if (!st || !battle) return;
    playUiSfx('page');
    const render = () => {
      const en = getLang() === 'en';
      const t = st.t;
      const effSpd = battle.effSpd(st);
      const rune = battle.runeAt?.(st.col, st.row);
      const rdTxt = n => i18nT('dos.roundsLeft', '剩 {n} 回合').replace('{n}', String(n));
      const buffCards = [];
      if (st.blessRounds > 0) buffCards.push({ cls: 'is-gold', icon: '✨', name: en ? 'Bless' : '祝福', sub: en ? '+20% Max DMG' : '最大伤害 +20%', rd: rdTxt(st.blessRounds) });
      if (st.prayerRounds > 0) buffCards.push({ cls: 'is-sky', icon: '☀', name: en ? 'Prayer' : '天界祈祷', sub: en ? '+2 SPD/ATK/DEF' : '+2 速/攻/防', rd: rdTxt(st.prayerRounds) });
      if (st.bloodlustRounds > 0) buffCards.push({ cls: 'is-gold', icon: '🩸', name: en ? 'Bloodlust' : '嗜血狂暴', sub: en ? '+4 ATK · +15% Melee' : '攻+4 · 近战+15%', rd: rdTxt(st.bloodlustRounds) });
      if (st.shieldRounds > 0) buffCards.push({ cls: 'is-sky', icon: '🛡', name: en ? 'Stone Shield' : '石肤护盾', sub: en ? '-30% Melee DMG Taken' : '所受近战伤 -30%', rd: rdTxt(st.shieldRounds) });
      if ((st.spdBonus || 0) > 0 && !(st.prayerRounds > 0)) buffCards.push({ cls: 'is-buff', icon: '⚡', name: en ? 'Haste' : '攻击加速', sub: en ? `+${st.spdBonus} SPD` : `速度 +${st.spdBonus}`, rd: en ? 'Battle' : '本战有效' });
      if (st.defending) buffCards.push({ cls: 'is-buff', icon: '🔰', name: en ? 'Defending' : '防御姿态', sub: en ? '+35% DEF' : '防御力 +35%', rd: en ? '1 rd' : '本回合' });
      if (st.enraged) buffCards.push({ cls: 'is-debuff', icon: '🔥', name: en ? 'Dragon Rage' : '龙血狂怒', sub: en ? 'Frenzied Boss Aura' : '攻速与伤害激增', rd: en ? 'Active' : '持续生效' });
      if (st.slowRounds > 0) buffCards.push({ cls: 'is-debuff', icon: '❄', name: en ? 'Slow' : '减速', sub: en ? '-50% Movement SPD' : '速度减半', rd: rdTxt(st.slowRounds) });
      if (st.blindRounds > 0) buffCards.push({ cls: 'is-debuff', icon: '👁', name: en ? 'Blind' : '失明', sub: en ? 'Incapacitated' : '无法行动（受击解除）', rd: rdTxt(st.blindRounds) });
      if (rune) buffCards.push({ cls: rune.kind === 'power' ? 'is-gold' : 'is-buff', icon: '✦', name: en ? localizeRuntimeText(rune.name) : rune.name, sub: en ? 'Battlefield Rune' : '战场符文加持', rd: en ? 'On Hex' : '驻足生效' });

      const traitTone = (id) => {
        if (id === 'fly') return 'tb-sky';
        if (id === 'divine_smite' || id === 'angel_revive') return 'tb-holy';
        if (id === 'breath' || id === 'magic_immune' || id === 'rage') return 'tb-fire';
        if (id === 'undead' || id === 'drain') return 'tb-void';
        if (id === 'brace' || id === 'shieldwall') return 'tb-steel';
        return '';
      };
      const traitList = UNIT_TRAITS[st.type] || [];
      const traitBadgesHtml = traitList.length
        ? `<div class="cdx-trait-badges" style="margin-bottom:7px">${traitList.map(tr => `<span class="cdx-trait-badge ${traitTone(tr.id)}" title="${traitDesc(tr.id, tr.desc)}">✦ ${traitName(tr.id, tr.name)}</span>`).join('')}</div>`
        : '';
      const traits = traitList.map(tr =>
        `<div class="wm-leg-row"><span><b style="color:var(--gold)">✦ ${traitName(tr.id, tr.name)}</b></span><span style="text-align:right">${traitDesc(tr.id, tr.desc)}</span></div>`
      ).join('') || `<div style="font-size:12px;color:var(--text-dim)">${en ? 'Standard disciplined combat stack' : '标准精锐作战编队'}</div>`;

      const hpPct = Math.max(0, Math.min(100, Math.round((st.topHP / Math.max(1, t.hp)) * 100)));
      const hpStateCls = hpPct <= 35 ? 'low' : (hpPct <= 68 ? 'mid' : '');
      const totalHpPool = Math.max(0, (st.count - 1) * t.hp + st.topHP);
      const maxHpPool = Math.max(1, (st.maxCount || st.count) * t.hp);
      const poolPct = Math.max(0, Math.min(100, Math.round((totalHpPool / maxHpPool) * 100)));

      const hAtk = st.side === 0 ? (battle.hero?.atk || 0) : (battle.enemyHero?.atk || 0);
      const hDef = st.side === 0 ? (battle.hero?.def || 0) : (battle.enemyHero?.def || 0);
      const allUnits = Object.values(UNITS);
      const maxHp = Math.max(1, ...allUnits.map(u => u.hp || 0));
      const maxAtk = Math.max(1, ...allUnits.map(u => u.atk || 0));
      const maxDef = Math.max(1, ...allUnits.map(u => u.def || 0));
      const maxDmg = Math.max(1, ...allUnits.map(u => u.dmg?.[1] || 1));
      const maxSpd = Math.max(1, ...allUnits.map(u => u.spd || 0));

      const barHp = Math.max(5, Math.min(100, Math.round((t.hp / maxHp) * 100)));
      const barAtk = Math.max(6, Math.min(100, Math.round(((t.atk + hAtk) / (maxAtk + 6)) * 100)));
      const barDef = Math.max(6, Math.min(100, Math.round(((t.def + hDef) / (maxDef + 6)) * 100)));
      const barDmg = Math.max(6, Math.min(100, Math.round((t.dmg[1] / maxDmg) * 100)));
      const barSpd = Math.max(8, Math.min(100, Math.round((effSpd / maxSpd) * 100)));

      const isMvp = st.side === 0 && (st.totalDmgDealt || 0) >= 240;
      const activeSetNames = st.side === 0 ? (battle.heroBonus?.activeSets || []) : [];
      const dispSetNames = activeSetNames.map(s => battleSetTagLabel(s));
      const setPills = dispSetNames.length
        ? `<div class="barracks done" style="margin-bottom:8px;border-color:#fde047"><span>★ ${en ? 'Active Artifact Sets: ' : '生效传奇套装：'}<b>${dispSetNames.join(' · ')}</b></span></div>`
        : '';
      const retalInf = st.retaliationsLeft > 50;
      const retalReady = retalInf || (!st.retaliated && st.retaliationsLeft > 0);
      const retalDisplay = retalInf
        ? `<span style="color:#4ade80">${i18nT('dos.retalInf', '∞ 无限')}</span>`
        : `<span style="color:${retalReady ? '#86efac' : '#94a3b8'}">${st.retaliationsLeft} / ${st.maxRetal}</span>`;

      let ammoDisplay;
      if (t.shots) {
        const canFire = battle.canShoot(st);
        const ammoCountStr = st.infiniteAmmo ? i18nT('dos.ammoInf', '∞ 无限弹药') : `${st.shotsLeft} / ${t.shots}`;
        const ammoState = (st.side === 0 && battle.heroBonus?.noMeleePenalty)
          ? (en ? 'No Melee Penalty' : '近战直射')
          : (canFire ? (en ? 'Ready' : '可齐射') : (en ? 'Blocked/Empty' : '受阻/无箭'));
        ammoDisplay = `<b style="color:${canFire ? '#86efac' : '#fca5a5'}">🏹 ${ammoCountStr}</b><small style="color:var(--text-mid)">${ammoState}</small>`;
      } else {
        ammoDisplay = `<b>⚔ ${i18nT('dos.melee', '近战单位')}</b><small style="color:var(--text-mid)">${t.fly ? (en ? 'Flying' : '高空飞行') : (en ? 'Ground' : '地面部队')}</small>`;
      }

      const buffsHtml = buffCards.length
        ? `<div class="dos-buffs-grid">${buffCards.map(b =>
            `<div class="dos-buff-card ${b.cls}">
               <div><b>${b.icon} ${b.name}</b><span class="dos-buff-sub">${b.sub}</span></div>
               <span class="dos-buff-rd dos-rd-pill">${b.rd}</span>
             </div>`
          ).join('')}</div>`
        : `<div style="font-size:11.5px;color:var(--text-dim);margin-bottom:10px;text-align:center">${i18nT('dos.noBuffs', '当前无活跃法术增益或减益')}</div>`;

      this.openModal(
        `<div class="dos-head ${st.side === 0 ? 'ally' : 'enemy'}">
           <div class="dos-crest dos-medallion ${st.side === 0 ? 'is-ally' : 'is-enemy'}">${unitBadge(st.type, 36)}</div>
           <div class="dos-head-meta">
             <div class="dos-title-row">
               <span class="dos-name">${unitName(st.type, t.name)}</span>
               <span class="dos-side-pill">${st.side === 0 ? i18nT('dos.ally', '我方战团') : i18nT('dos.enemy', '敌方军团')} · ${st.count}/${st.maxCount}</span>
               ${isMvp ? `<span style="font-size:10.5px;padding:1px 7px;border-radius:999px;background:rgba(250,204,21,.22);border:1px solid #fde047;color:#fde047;font-weight:700">👑 ${en ? 'MVP' : '战神 MVP'}</span>` : ''}
             </div>
             <div style="font-size:11.5px;color:var(--text-mid);margin-top:2px">${en ? `Hex (${st.col}, ${st.row}) · Stack Power ${Math.round(totalHpPool * 0.65)}` : `战场坐标 (${st.col}, ${st.row}) · 存续率 ${poolPct}%`}</div>
           </div>
           <div class="dos-dmg-badge">
             <small>${i18nT('dos.battleDmg', '本战累计输出')}</small>
             <b>${st.totalDmgDealt || 0}</b>
           </div>
         </div>
         <div class="dos-hp-panel">
           <div class="dos-hp-box">
             <div class="dos-hp-top"><span>${i18nT('dos.topHp', '顶兵生命')}</span><b>${st.topHP} / ${t.hp} <small style="color:var(--text-dim)">(${hpPct}%)</small></b></div>
             <div class="dos-hp-track"><div class="dos-hp-fill top-hp ${hpStateCls}" style="width:${hpPct}%"></div></div>
           </div>
           <div class="dos-hp-box">
             <div class="dos-hp-top"><span>${i18nT('dos.totalHp', '总生命池')}</span><b>${totalHpPool} / ${maxHpPool} <small style="color:var(--text-dim)">(${poolPct}%)</small></b></div>
             <div class="dos-hp-track"><div class="dos-hp-fill pool-hp" style="width:${poolPct}%"></div></div>
           </div>
         </div>
         <div class="dos-stat-bars">
           <div class="cdx-bar-row"><span class="cdx-bar-lbl">${i18nT('cdx.stat.hp', '生命')}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-hp" style="width:${barHp}%"></div></div><b>${t.hp}</b></div>
           <div class="cdx-bar-row"><span class="cdx-bar-lbl">${i18nT('cdx.stat.atk', '攻击')}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-atk" style="width:${barAtk}%"></div></div><b>${t.atk}${hAtk ? `<small style="color:#86efac">+${hAtk}</small>` : ''}</b></div>
           <div class="cdx-bar-row"><span class="cdx-bar-lbl">${i18nT('cdx.stat.def', '防御')}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-def" style="width:${barDef}%"></div></div><b>${t.def}${hDef ? `<small style="color:#93c5fd">+${hDef}</small>` : ''}</b></div>
           <div class="cdx-bar-row"><span class="cdx-bar-lbl">${i18nT('dos.dmg', '伤害')}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-dmg" style="width:${barDmg}%"></div></div><b>${t.dmg[0]}-${t.dmg[1]}</b></div>
           <div class="cdx-bar-row" style="grid-column:1 / -1"><span class="cdx-bar-lbl">${i18nT('cdx.stat.spd', '速度')}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-spd" style="width:${barSpd}%"></div></div><b style="color:${effSpd > t.spd ? '#4ade80' : effSpd < t.spd ? '#93c5fd' : 'var(--gold)'}">${effSpd}${effSpd !== t.spd ? ` (${t.spd})` : ''}</b></div>
         </div>
         <div class="dos-counters">
           <div class="dos-counter ${retalReady ? 'is-ready' : 'is-spent'}">
             <small>${i18nT('dos.retal', '剩余反击')}</small>
             <b>${retalDisplay}</b>
           </div>
           <div class="dos-counter">
             <small>${i18nT('dos.ammo', '远程弹药')}</small>
             ${ammoDisplay}
           </div>
           <div class="dos-counter">
             <small>${i18nT('dos.battleDmg', '本战累计输出')}</small>
             <b style="color:#fde047">⚔ ${st.totalDmgDealt || 0} ${en ? 'DMG' : '伤'}</b>
           </div>
         </div>
         ${setPills}
         <div class="panel-box" style="margin-bottom:8px;padding:9px 11px">
           <h3 style="margin-bottom:6px">${i18nT('dos.buffsTitle', '当前战场状态与增益')}</h3>
           ${buffsHtml}
         </div>
         <div class="panel-box" style="padding:9px 11px">
           <h3 style="margin-bottom:6px">${i18nT('dos.traitsTitle', '兵种特技与战场协同')}</h3>
           ${traitBadgesHtml}
           <div class="wm-legend">${traits}</div>
         </div>
         <div class="modal-btns"><button type="button" id="btn-close-stack" class="btn-gold">${i18nT('dos.close', '返回战场')}</button></div>`
      );
      $('btn-close-stack').onclick = () => this.closeModal();
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 经典 H3 大地图右键快捷侦察弹窗（不消耗移动力，即时查看敌情/奇观/宝物详情） ----------
  openMapObjectInspect(obj, state, myPow = 0, foePow = 0, opts = null) {
    if (!obj) return;
    if (!this._isRerenderingModal) playRichSfx('ui_tab');
    const en = getLang() === 'en';
    const buildCastleScheduleHtml = (cSched) => {
      if (!cSched) return '';
      let cCls = '';
      let cTxt = '';
      if (cSched.visibleAtCap) {
        cCls = 'is-cap';
        cTxt = i18nT('enemy.castle.atCap', '🛡 在场敌将已满 ({vis}/{max}) · 暂缓派援')
          .replace('{vis}', String(cSched.visibleEnemyCount ?? cSched.maxHeroes ?? 1))
          .replace('{max}', String(cSched.maxHeroes ?? 1));
      } else {
        const dUntil = Math.max(1, Number(cSched.daysUntilSpawn) || 1);
        cCls = dUntil === 1 ? 'is-urgent' : 'is-upcoming';
        const baseTxt = dUntil === 1
          ? i18nT('enemy.castle.tomorrow', '⏳ 明日破晓派援（第 {day} 天 · 预计战力 {pow}）')
          : i18nT('enemy.castle.inDays', '⏳ {days} 天后派援（第 {day} 天 · 预计战力 {pow}）').replace('{days}', String(dUntil));
        const unlockTxt = cSched.tierUnlock === 'dragon'
          ? i18nT('enemy.castle.unlockDragon', ' · 解锁黑龙')
          : (cSched.tierUnlock === 'ghost' ? i18nT('enemy.castle.unlockGhost', ' · 解锁幽灵') : '');
        cTxt = baseTxt
          .replace('{day}', String(cSched.nextSpawnDay ?? ''))
          .replace('{pow}', String(cSched.nextPower ?? 0)) + unlockTxt;
      }
      return cTxt ? `<div class="scout-growth-line ${cCls}">${escHtmlUi(cTxt)}</div>` : '';
    };
    if (obj.kind === 'enemyCastle' && opts?.siegePreview) {
      const session = opts?._siegeSession || { settled: false, detailsOpen: false };
      const spv = opts.siegePreview;
      const assessment = spv.assessment || {};
      const today = spv.today || {};
      const tomorrow = spv.tomorrow || {};
      const stacks = Array.isArray(obj.data?.stacks) ? obj.data.stacks : [];
      const lead = stacks[0] || null;
      const totalFoes = stacks.reduce((s, x) => s + (Number(x?.count) || 0), 0);
      const rawName = obj.data?.name || '暗影要塞';
      const castleTitle = en ? `🏰 ${enemyNameLabel(rawName, 'Enemy Fortress')}` : `🏰 ${rawName}`;
      const subHead = en ? `Tile (${obj.x}, ${obj.y}) · ${totalFoes} Enemy Troops` : `坐标 (${obj.x}, ${obj.y}) · 共 ${totalFoes} 名敌军`;
      const medalHtml = lead
        ? `<span class="scout-medallion is-boss">${unitBadge(lead.type, 36)}</span>`
        : `<span class="scout-medallion is-boss">${icon('skull', 22)}</span>`;
      const isValid = !!assessment.valid;
      const isReady = isValid && !!assessment.ready;
      const tier = ['easy', 'even', 'hard', 'deadly'].includes(assessment.tier) ? assessment.tier : 'deadly';
      const vCls = !isValid ? 'is-danger' : (isReady ? 'is-ready' : (tier === 'deadly' ? 'is-danger' : 'is-short'));
      const vSym = isReady ? '✔' : (vCls === 'is-danger' ? '⚠' : '▲');
      const vFallback = tier === 'easy' ? '兵力压倒' : (tier === 'even' ? '兵力占优' : (tier === 'hard' ? '有战损风险' : '建议先整军'));
      const vTxt = i18nT(`siege.verdict.${isValid ? tier : 'deadly'}`, vFallback);
      const tgtTxt = isReady
        ? i18nT('siege.targetMet', '兵力已达参考线')
        : (isValid
            ? i18nT('siege.gapShort', '距参考线 {n}').replace('{n}', String(assessment.gap))
            : '');
      const rawMyPow = Number(assessment.myPow) || 0;
      const rawFoePow = Number(assessment.foePow) || 0;
      const dispMyPow = Math.max(0, Math.round(rawMyPow));
      const dispFoePow = Math.max(0, Math.round(rawFoePow));
      const myPct = Math.max(8, Math.min(92, Math.round((rawMyPow / Math.max(1, rawMyPow + rawFoePow)) * 100)));
      const formatReason = (reason) => {
        if (reason === 'reserved_for_queue') return i18nT('siege.reason.reserved', '资源已预留');
        if (reason === 'army_full') return i18nT('siege.reason.full', '无可用编队位');
        return i18nT('siege.reason.budget', '可用预算不足');
      };
      const renderPlanOutcome = (p) => {
        if (!p?.canExecute) {
          return `<span class="siege-compare-delta is-muted">—</span><span class="siege-compare-status">${escHtmlUi(formatReason(p?.reason))}</span>`;
        }
        const deltaTxt = i18nT('siege.powerDelta', '+{n} 战力').replace('{n}', String(Math.round(Number(p.strategicPower) || 0)));
        const statusTxt = p.reachesTarget
          ? i18nT('siege.reachesTarget', '可达参考线')
          : i18nT('siege.stillShort', '仍差 {n}').replace('{n}', String(p.afterGap));
        return `<span class="siege-compare-delta">${escHtmlUi(deltaTxt)}</span><span class="siege-compare-status">${escHtmlUi(statusTxt)}</span>`;
      };
      let compareRowsHtml = '';
      if (isReady) {
        compareRowsHtml = `<div class="siege-compare-row is-ready"><span class="siege-compare-status">${escHtmlUi(i18nT('siege.readyNoWait', '兵力已达参考线 · 无需为补兵等待'))}</span></div>`;
      } else if (tomorrow.uncertain) {
        compareRowsHtml = `<div class="siege-compare-row${today.reachesTarget ? ' is-recommended' : ''}"><span class="siege-compare-label">${escHtmlUi(i18nT('siege.today', '今日补兵'))}</span>${renderPlanOutcome(today)}</div>`
          + `<div class="siege-compare-row is-uncertain"><span class="siege-compare-status">${escHtmlUi(i18nT('siege.newWeek', '明早新周 · 收入与援军待定'))}</span></div>`;
      } else {
        const samePlan = Boolean(today.canExecute) === Boolean(tomorrow.canExecute)
          && Math.round(Number(today.strategicPower) || 0) === Math.round(Number(tomorrow.strategicPower) || 0)
          && Number(today.afterGap) === Number(tomorrow.afterGap)
          && Boolean(today.reachesTarget) === Boolean(tomorrow.reachesTarget)
          && (today.reason || '') === (tomorrow.reason || '');
        if (samePlan) {
          compareRowsHtml = `<div class="siege-compare-row${today.reachesTarget ? ' is-recommended' : ''}"><span class="siege-compare-label">${escHtmlUi(i18nT('siege.sameAsToday', '等一天不会增加可补兵力'))}</span>${renderPlanOutcome(today)}</div>`;
        } else {
          compareRowsHtml = `<div class="siege-compare-row${today.reachesTarget ? ' is-recommended' : ''}"><span class="siege-compare-label">${escHtmlUi(i18nT('siege.today', '今日补兵'))}</span>${renderPlanOutcome(today)}</div>`
            + `<div class="siege-compare-row${(!today.reachesTarget && tomorrow.reachesTarget) ? ' is-recommended' : ''}"><span class="siege-compare-label">${escHtmlUi(i18nT('siege.tomorrow', '明早补兵'))}</span>${renderPlanOutcome(tomorrow)}</div>`;
        }
      }
      let spellHtml = '';
      const sp = spv.spell;
      if (sp && sp.key) {
        const spLbl = spellName(sp.key, SPELLS[sp.key]?.name || sp.key);
        let spTxt = '';
        if (sp.newlyUnlocked) {
          spTxt = i18nT('siege.spell.unlocksTomorrow', '明早解锁{spell}').replace('{spell}', spLbl);
        } else if (Number(sp.dawnMp) > Number(sp.currentMp)) {
          spTxt = `${i18nT('siege.spell.manaTomorrow', '明早魔力 {now} → {next}').replace('{now}', String(sp.currentMp)).replace('{next}', String(sp.dawnMp))} · ${i18nT('siege.spell.availableTomorrow', '明早可施放{spell}').replace('{spell}', spLbl)}`;
        } else {
          spTxt = i18nT('siege.spell.availableTomorrow', '明早可施放{spell}').replace('{spell}', spLbl);
        }
        spellHtml = `<div class="siege-forecast">${escHtmlUi(spTxt)}</div>`;
      }
      const scheduleHtml = buildCastleScheduleHtml(opts?.castleSchedule);
      const rows = stacks.map(s => {
        const u = UNITS[s.type] || { name: s.type, atk: 0, def: 0, hp: 0, dmg: [0, 0] };
        const stTxt = en ? `ATK ${u.atk} DEF ${u.def} HP ${u.hp} DMG ${u.dmg[0]}-${u.dmg[1]}` : `攻${u.atk} 防${u.def} 血${u.hp} 伤${u.dmg[0]}-${u.dmg[1]}`;
        return `<div class="army-manage-row"><span>${unitBadge(s.type, 20)} <b>${unitName(s.type, u.name)} ×${s.count}</b></span><span style="color:var(--text-dim);font-size:11.5px">${stTxt}</span></div>`;
      }).join('');
      const moatKey = spv.hasFlyingTroops ? 'siege.rules.moatFly' : 'siege.rules.moatGround';
      const detailsHtml = `<details class="siege-details" id="siege-details"${session.detailsOpen ? ' open' : ''}>
        <summary id="siege-details-summary">${escHtmlUi(i18nT('siege.detailsTitle', '守军编成与战场规则'))}</summary>
        <div class="siege-details-body">
          ${rows}
          <div class="siege-rule-line">${escHtmlUi(i18nT('siege.defenderLine', '守将 攻3 防3 · 魔14（会施法）'))}</div>
          <div class="siege-rule-line">${escHtmlUi(i18nT('siege.rules.round2', '第 2 回合起，箭塔与投石车开始运作'))}</div>
          <div class="siege-rule-line">${escHtmlUi(i18nT(moatKey, spv.hasFlyingTroops ? '飞行部队可避开护城河伤害' : '地面部队涉入护城河会受伤'))}</div>
          <div class="siege-rule-line is-note">${escHtmlUi(i18nT('siege.rules.targetNote', '参考线按现有攻城兵力条件计算，未计入英雄、法术、城防与实际战损'))}</div>
        </div>
      </details>`;
      const rewardGold = Math.max(0, Math.round(Number(spv.rewardGold ?? obj.data?.reward) || 0));
      const rewardHtml = `<div class="siege-reward">${escHtmlUi(i18nT('siege.reward', '攻占 +{gold} 金 · 每日 +500 金').replace('{gold}', String(rewardGold)))}</div>`;
      const canAct = !!(opts?.isAdjacent && opts?.onEngage);
      const primaryBtn = isReady
        ? 'engage'
        : (today.canExecute && today.reachesTarget && opts?.onRecruit)
          ? 'recruit'
          : (!today.reachesTarget && !tomorrow.uncertain && tomorrow.canExecute && tomorrow.reachesTarget)
            ? 'hold'
            : (today.canExecute && opts?.onRecruit)
              ? 'recruit'
              : 'hold';
      const actionsHtml = canAct
        ? `<div class="modal-btns siege-actions">
             <button type="button" id="btn-close-modal" class="btn-gold${primaryBtn === 'hold' ? ' btn-primary' : ''}">${escHtmlUi(i18nT('siege.holdOff', '暂缓'))}</button>
             ${opts?.onRecruit ? `<button type="button" id="btn-siege-recruit" class="btn-gold${primaryBtn === 'recruit' ? ' btn-primary' : ''}">${escHtmlUi(i18nT('siege.recruit', '去补兵'))}</button>` : ''}
             <button type="button" id="btn-inspect-engage" class="btn-gold${primaryBtn === 'engage' ? ' btn-primary' : ''}">${escHtmlUi(i18nT('siege.attack', '攻城'))}</button>
           </div>`
        : `<div class="modal-btns siege-actions">
             <button type="button" id="btn-close-modal" class="btn-gold">${escHtmlUi(i18nT('scout.close', '关闭侦察'))}</button>
           </div>`;
      this.openModal(
        `<div class="siege-brief">
           <div class="scout-head">
             ${medalHtml}
             <div class="scout-head-meta">
               <div class="modal-title" style="margin:0;text-align:left;justify-content:flex-start">${escHtmlUi(castleTitle)} <span class="siege-title-badge">${escHtmlUi(i18nT('siege.title', '攻城军议'))}</span></div>
               <div class="scout-sub">${escHtmlUi(subHead)}</div>
             </div>
           </div>
           <div class="siege-verdict ${vCls}">
             <div class="siege-verdict-top">
               <span class="siege-verdict-main"><span aria-hidden="true">${vSym}</span> ${escHtmlUi(vTxt)}</span>
               ${tgtTxt ? `<span class="siege-verdict-gap">${escHtmlUi(tgtTxt)}</span>` : ''}
             </div>
             <div class="siege-verdict-pows">
               <span>${en ? 'You' : '我军'} <b class="siege-pow-ally">${dispMyPow}</b></span>
               <span>${en ? 'Garrison' : '守军'} <b class="siege-pow-foe">${dispFoePow}</b></span>
             </div>
             <div id="inspect-pow-bar" style="height:7px;background:rgba(239,68,68,.55);border-radius:4px;overflow:hidden;border:1px solid rgba(255,215,107,.35)">
               <div style="height:100%;width:${myPct}%;background:linear-gradient(90deg,#2563eb,#60a5fa)"></div>
             </div>
             <div class="siege-power-note">${escHtmlUi(i18nT('siege.powerNote', '仅比较兵力 · 守将攻3 防3 · 有箭塔'))}</div>
           </div>
           <div class="siege-compare">${compareRowsHtml}</div>
           ${spellHtml}
           ${scheduleHtml}
           ${detailsHtml}
           ${rewardHtml}
           ${actionsHtml}
         </div>`
      );
      const detEl = $('siege-details');
      if (detEl?.addEventListener) {
        detEl.addEventListener('toggle', () => { session.detailsOpen = !!detEl.open; });
      }
      const engBtn = $('btn-inspect-engage');
      const recBtn = $('btn-siege-recruit');
      const lockAndRun = (cb) => {
        if (session.settled) return;
        session.settled = true;
        if (engBtn) engBtn.disabled = true;
        if (recBtn) recBtn.disabled = true;
        this.closeModal();
        cb();
      };
      if (engBtn && opts?.onEngage) engBtn.onclick = () => lockAndRun(opts.onEngage);
      if (recBtn && opts?.onRecruit) recBtn.onclick = () => lockAndRun(opts.onRecruit);
      const closeBtn = $('btn-close-modal');
      if (closeBtn) closeBtn.onclick = () => this.closeModal();
      this._modalRerender = () => {
        const curDet = $('siege-details');
        if (curDet) session.detailsOpen = !!curDet.open;
        this.openMapObjectInspect(obj, state, myPow, foePow, { ...opts, _siegeSession: session });
      };
      return;
    }
    let title = i18nT('scout.title', '地图目标侦察'), subHead = '', medalHtml = `<span class="scout-medallion is-gold">${icon('eye', 22)}</span>`, body = '';
    if (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle') {
      const stacks = obj.data.stacks || [];
      const lead = stacks[0] || null;
      const foeRatio = foePow / Math.max(1, myPow);
      const [tierCls, tierKey, tierFallback] = foeRatio < 0.50
        ? ['tier-easy', 'threat.easy', '🟢 轻松碾压']
        : foeRatio < 0.92
          ? ['tier-even', 'threat.even', '🟡 旗鼓相当']
          : foeRatio < 1.38
            ? ['tier-hard', 'threat.hard', '🟠 劲敌警示']
            : ['tier-deadly', 'threat.deadly', '🔴 极度危险'];
      const ratioPct = Math.round(foeRatio * 100);
      const verdict = `<span class="tt-threat-badge ${tierCls}">${i18nT(tierKey, tierFallback)}</span> <small style="color:var(--text-dim)">(${en ? `Foe/You ${ratioPct}%` : `敌/我 ${ratioPct}%`})</small>`;
      const leadName = lead ? unitName(lead.type, UNITS[lead.type]?.name || lead.type) : (en ? 'Monsters' : '怪物');
      title = obj.kind === 'enemyCastle' ? (en ? `🏰 Enemy Fortress` : `🏰 敌方要塞 · ${obj.data.name || '暗影堡垒'}`)
        : obj.kind === 'enemyHero' ? (en ? `⚔ Enemy Lord` : `⚔ 敌方领主 · ${obj.data.name || '暗影骑士'}`)
        : (obj.data.boss ? (en ? '🐉 Final Boss · Black Dragon Lair' : '🐉 终极首领 · 黑龙巢穴') : (en ? `⚔ Wild Garrison · ${leadName}` : `⚔ 野外守军 · ${obj.data.name || UNITS[lead?.type]?.name || '怪物'}`));
      const totalFoes = stacks.reduce((s, x) => s + (x.count || 0), 0);
      subHead = en ? `Tile (${obj.x}, ${obj.y}) · ${totalFoes} Enemy Troops` : `坐标 (${obj.x}, ${obj.y}) · 共 ${totalFoes} 名敌军`;
      medalHtml = lead
        ? `<span class="scout-medallion ${obj.data.boss || obj.kind === 'enemyCastle' ? 'is-boss' : 'is-foe'}">${unitBadge(lead.type, 36)}</span>`
        : `<span class="scout-medallion is-foe">${icon('skull', 22)}</span>`;
      const rows = stacks.map(s => {
        const u = UNITS[s.type] || { name: s.type, atk: 0, def: 0, hp: 0, dmg: [0, 0] };
        const stTxt = en ? `ATK ${u.atk} DEF ${u.def} HP ${u.hp} DMG ${u.dmg[0]}-${u.dmg[1]}` : `攻${u.atk} 防${u.def} 血${u.hp} 伤${u.dmg[0]}-${u.dmg[1]}`;
        return `<div class="army-manage-row"><span>${unitBadge(s.type, 20)} <b>${unitName(s.type, u.name)} ×${s.count}</b></span><span style="color:var(--text-dim);font-size:11.5px">${stTxt}</span></div>`;
      }).join('');
      const myPct = Math.max(8, Math.min(92, Math.round((myPow / Math.max(1, myPow + foePow)) * 100)));
      const leadLv = (state?.hero?.skills || {}).leadership || 0;
      const dipThreshold = leadLv >= 2 ? 1.9 : (leadLv >= 1 ? 2.2 : 2.7);
      const dipChance = leadLv >= 2 ? 55 : (leadLv >= 1 ? 42 : 28);
      const dipHintHtml = (obj.kind === 'monster' && !obj.data.boss && foePow > 0 && myPow >= foePow * dipThreshold)
        ? `<div class="scout-dip-box">
             <div class="scout-dip-top">
               <span>${en
                 ? `🕊 <b>Diplomacy Forecast</b>: Overwhelming might grants <b style="color:#86efac">${dipChance}%</b> chance foes join or flee${leadLv > 0 ? ` (Leadership Lv.${leadLv})` : ''}!`
                 : `🕊 <b>经典外交预判</b>：我军兵威压制，抵近时有 <b style="color:#86efac">${dipChance}%</b> 概率触发敌军闻风归顺或弃宝逃散${leadLv > 0 ? `（领导术 Lv.${leadLv} 加成）` : ''}！`}</span>
             </div>
             <div class="scout-dip-track"><div class="scout-dip-fill" style="width:${dipChance}%"></div></div>
           </div>`
        : '';
      const mechTxt = obj.kind === 'enemyCastle'
        ? (en ? 'Fortress Siege · +500 Gold/d on Capture' : '攻城战 · 收复+500金/天')
        : (obj.data.boss ? (en ? 'Volcanic Arena · Magic Immune Boss' : '熔岩战场 · 魔法免疫') : (en ? 'Standard Field Skirmish' : '常规野外遭遇战'));
      let growthHtml = '';
      const gp = obj.kind === 'monster' ? opts?.growthPreview : null;
      if (gp) {
        let gCls = '';
        let gTxt = '';
        if (gp.atCap) {
          gCls = 'is-cap';
          gTxt = i18nT('growth.atCap', '✔ 守军已达成长上限');
        } else if (gp.growsTomorrow && gp.deltaTroops > 0) {
          gCls = 'is-urgent';
          gTxt = i18nT('growth.tomorrow', '🌙 趁夜突袭：明日成长 +{n} 兵（战力 {now}→{next}，+{pct}%）')
            .replace('{n}', String(gp.deltaTroops))
            .replace('{now}', String(gp.todayPower))
            .replace('{next}', String(gp.nextPower))
            .replace('{pct}', String(gp.deltaPct))
            + (gp.tierWorsens ? i18nT('growth.tierUp', ' · 威胁升级') : '');
        } else if (!gp.growsTomorrow && gp.deltaTroops > 0) {
          gCls = 'is-upcoming';
          gTxt = i18nT('growth.upcoming', '⏳ {days} 天后成长：+{n} 兵（战力 {now}→{next}）')
            .replace('{days}', String(gp.daysUntilGrowth))
            .replace('{n}', String(gp.deltaTroops))
            .replace('{now}', String(gp.todayPower))
            .replace('{next}', String(gp.nextPower))
            + (gp.tierWorsens ? i18nT('growth.tierUp', ' · 威胁升级') : '');
        }
        if (gTxt && en && Number(gp.deltaTroops) === 1) gTxt = gTxt.replace('+1 troops', '+1 troop');
        if (gTxt) growthHtml = `<div class="scout-growth-line ${gCls}">${escHtmlUi(gTxt)}</div>`;
      }
      const cSched = obj.kind === 'enemyCastle' ? opts?.castleSchedule : null;
      if (cSched) growthHtml = buildCastleScheduleHtml(cSched);
      const eFc = obj.kind === 'enemyHero' && opts?.enemyForecast?.state ? opts.enemyForecast : null;
      const eiState = obj.kind === 'enemyHero' && !eFc && (opts?.enemyIntent?.state === 'engage' || opts?.enemyIntent?.state === 'hold')
        ? opts.enemyIntent.state
        : null;
      const enemyIntentHtml = eFc
        ? `<div class="scout-enemy-intent is-${resolveEnemyCssCls(eFc)}">${escHtmlUi(formatEnemyForecastText(eFc))}</div>`
        : (eiState
            ? `<div class="scout-enemy-intent is-${eiState}">${escHtmlUi(i18nT(eiState === 'engage' ? 'enemy.intent.engage' : 'enemy.intent.hold', eiState === 'engage' ? (en ? '⚔ Can Engage Next Turn' : '⚔ 下回合可接战') : (en ? '🛡 Holding Attack' : '🛡 暂缓进攻')))}</div>`
            : '');
      const cmdStats = obj.kind === 'enemyHero' && opts?.commanderStats && Number.isFinite(Number(opts.commanderStats.atk))
        ? opts.commanderStats
        : null;
      const enemyCmdHtml = cmdStats
        ? `<div class="scout-enemy-cmd">${escHtmlUi(i18nT('enemy.cmd.line', '统帅 攻{atk} 防{def} · 魔{mp}（会施法）').replace('{atk}', String(cmdStats.atk)).replace('{def}', String(cmdStats.def)).replace('{mp}', String(cmdStats.mp)))}</div>`
        : '';
      const bossNoticeHtml = (obj.kind === 'monster' && obj.data?.boss)
        ? `<div class="scout-boss-notice">${escHtmlUi(i18nT('scout.bossFinalNotice', en ? '⚔ Final Battle: Defeating the Black Dragon clears the campaign; you can continue roaming afterward.' : '⚔ 终局决战预告：击败即通关，之后可继续漫游'))}</div>`
        : '';
      body = `
        <div class="barracks" style="margin-bottom:6px">
          <span>${en ? 'Threat Rating: ' : '战力评估：'}${verdict}</span>
          <span>${en ? 'You' : '我方'} <b style="color:#93c5fd">${myPow}</b> vs ${en ? 'Foe' : '敌方'} <b style="color:#fca5a5">${foePow}</b></span>
        </div>
        <div id="inspect-pow-bar" style="height:7px;background:rgba(239,68,68,.55);border-radius:4px;overflow:hidden;margin-bottom:10px;border:1px solid rgba(255,215,107,.35)">
          <div style="height:100%;width:${myPct}%;background:linear-gradient(90deg,#2563eb,#60a5fa)"></div>
        </div>
        ${bossNoticeHtml}
        ${growthHtml}
        ${enemyIntentHtml}
        ${enemyCmdHtml}
        ${dipHintHtml}
        <div class="panel-box" style="margin-bottom:10px">
          <h3>${en ? 'Scouted Enemy Roster' : '侦测敌军编成'}</h3>
          ${rows}
        </div>
        <div class="stat-grid">
          <div class="stat-box"><span>${en ? 'Est. Gold Loot' : '预计战利品金币'}</span><b>+${obj.data.reward || 0} ${en ? 'Gold' : '金'}</b></div>
          <div class="stat-box"><span>${en ? 'Battlefield Rules' : '战地特殊机制'}</span><b>${mechTxt}</b></div>
        </div>`;
    } else if (obj.kind === 'landmark') {
      const def = LANDMARKS[obj.data.landmark] || { name: '大陆奇观', desc: '', icon: 'star' };
      const lm = obj.data.landmark;
      const curWeek = Math.floor((Math.max(1, Number(state?.day) || 1) - 1) / 7) + 1;
      const weeklyUsed = !!(def.weekly && obj.data.lastWeek === curWeek);
      const done = !!(obj.data.visited || obj.data.cleared || obj.data.claimed || weeklyUsed);
      let extraStatus = '';
      if (lm === 'windmill') {
        extraStatus = weeklyUsed
          ? (en ? 'Used this week' : '本周已用')
          : (en ? 'Available this week: +250 Gold, +1 Wood, +1 Ore' : '本周可领：+250 金币、+1 木材、+1 矿石');
      } else if (lm === 'stables') {
        extraStatus = weeklyUsed
          ? (en ? 'Used this week' : '本周已用')
          : (en ? 'Available this week: +4 Move Points today' : '本周可用：今日移动力 +4');
      } else if (lm === 'library') {
        const lv = state?.hero?.level || 1;
        extraStatus = done ? (en ? 'Enlightenment already received' : '本局已接受启蒙赐福')
          : (lv >= 4 ? (en ? '✔ Hero is Lv.4+ — enter for permanent +2 all stats!' : '✔ 英雄已达 Lv.4，踏入即可永久全属性 +2！') : (en ? `Requires Hero Lv.4 (currently Lv.${lv})` : `需英雄达到 Lv.4 才可进入（当前 Lv.${lv}）`));
      } else if (lm === 'seer_hut') {
        if (obj.data.claimed) extraStatus = en ? '✔ Seer bounty completed and claimed' : '✔ 先知委托已完成并领奖';
        else if (obj.data.accepted) {
          const qk = obj.data.questKind;
          const cur = qk === 'slay_foes' ? (state?.totalKills || 0)
            : qk === 'level_hero' ? (state?.hero?.level || 1)
            : ((state?.mines?.sawmill || 0) + (state?.mines?.ore || 0) + (state?.mines?.gold || 0));
          const tgt = qk === 'slay_foes' ? 30 : qk === 'level_hero' ? 3 : 2;
          const lbl = qk === 'slay_foes' ? (en ? 'Slay Foes' : '斩杀敌军') : qk === 'level_hero' ? (en ? 'Reach Lv.3' : '英雄升至 Lv.3') : (en ? 'Capture Mines' : '占领矿场');
          extraStatus = en
            ? `Active Quest: ${lbl} (${Math.min(cur, tgt)}/${tgt})${cur >= tgt ? ' · ✔ Ready to claim!' : ''}`
            : `进行中委托：${lbl} (${Math.min(cur, tgt)}/${tgt})${cur >= tgt ? ' · ✔ 已达标可回神龛领奖！' : ''}`;
        } else {
          extraStatus = en ? 'Step in to accept a dynamic Seer Quest for relics & gold' : '踏入接取动态先知神龛委托（高额神器与金币赏赐）';
        }
      } else if (lm === 'mana_vortex') {
        const over = (state?.hero?.mp || 0) >= (state?.hero?.mpMax || 10) * 2;
        extraStatus = over
          ? (en ? 'Hero is already at 2× Mana Overcharge' : '当前英雄已处于 2× 双倍魔力超载状态')
          : (en ? `Supercharges Mana up to ${(state?.hero?.mpMax || 10) * 2} (persists overnight)` : `踏入立即将英雄魔力充能至 ${(state?.hero?.mpMax || 10) * 2}（次日不衰减）`);
      } else if (lm === 'lighthouse') {
        extraStatus = done ? (en ? '✔ Lighthouse lit (+1 daily Move for all heroes)' : '✔ 皇家舰队灯塔已点亮（全英雄每日移速 +1）') : (en ? 'Light to permanently grant +1 Max Move to all heroes' : '点亮后永久赋予我方所有英雄移动力上限 +1');
      } else if (lm === 'dragon_utopia') {
        extraStatus = done ? (en ? '✔ Ancient Dragon Utopia cleared' : '✔ 上古龙之圣殿已攻克') : (en ? '⚠ Mythic Risk: Defeat Ancient Dragons for 2 Legendary Relics & 5,000 Gold' : '⚠ 高危秘境：需击败远古黑龙与皇家狮鹫守军，奖励 2 件传奇神器与重金');
      }
      const statusLabel = weeklyUsed
        ? (en ? '✔ Used this week' : '✔ 本周已用')
        : (done
          ? (en ? '✔ Visited / Cleared' : '✔ 已参悟 / 已通关')
          : (def.weekly && obj.data.lastWeek
            ? (en ? '✦ Available again this week' : '✦ 本周已刷新（可前往互动）')
            : (en ? '✦ Unexplored (Ready)' : '✦ 尚未探索（可前往互动）')));
      title = landmarkName(lm, def.name);
      subHead = en ? `World Landmark · Tile (${obj.x}, ${obj.y})` : `大陆奇观 · 坐标 (${obj.x}, ${obj.y})`;
      medalHtml = `<span class="scout-medallion is-gold">${icon(def.icon || 'star', 22)}</span>`;
      body = `
        <div class="barracks ${done ? 'done' : ''}" style="margin-bottom:10px">
          <span>${en ? 'Status: ' : '状态：'}<b>${statusLabel}</b></span>
          <span>${en ? 'Tile: ' : '坐标：'}<b>(${obj.x}, ${obj.y})</b></span>
        </div>
        ${extraStatus ? `<div class="barracks" style="margin-bottom:10px;font-size:12px;border-color:rgba(192,132,252,.45)"><span>✦ ${extraStatus}</span></div>` : ''}
        <div class="panel-box"><div style="font-size:13.5px;line-height:1.8;color:var(--text-hi)">${landmarkDesc(lm, def.desc)}</div></div>`;
    } else if (obj.kind === 'artifact') {
      const a = ARTIFACTS_FULL[obj.data.art] || { name: '上古宝物', desc: '', rarity: 'rare', color: 0xfbbf24 };
      const hex = `#${(a.color ?? 0xfbbf24).toString(16).padStart(6, '0')}`;
      const setSt = getArtifactSetStatus(obj.data.art, state);
      const setDef = setSt.setDef;
      const setTitle = setDef ? artifactSetName(setSt.setKey, setDef.name) : '';
      const setDescRaw = setDef ? artifactSetDesc(setSt.setKey, setDef.desc) : '';
      const setBrief = setDescRaw.replace(/^集齐\s*\d+\s*件[：:]\s*/, '').replace(/^2\s*pcs:\s*/i, '');
      const eqSet = new Set(state?.hero?.artifacts || []);
      const stashList = Array.isArray(state?.relicStash) ? state.relicStash : [];
      const allyList = Array.isArray(state?.heroes) ? state.heroes.filter(oh => oh && oh !== state?.hero) : [];
      let setBannerHtml = '';
      if (setDef) {
        if (setSt.mode === 'completes') {
          const msg = en
            ? `✦ Completes [${setTitle}] (${setSt.eqCnt + 1}/${setSt.need}): ${setBrief}`
            : `✦ 拾取即激活【${setTitle}】(${setSt.eqCnt + 1}/${setSt.need})：${setBrief}`;
          setBannerHtml = `<div class="barracks done scout-set-warn" style="margin-bottom:10px;font-size:12px"><span>${msg}</span></div>`;
        } else if (setSt.mode === 'in_kingdom') {
          const msg = en
            ? `★ [${setTitle}] (1/${setSt.need} ${i18nT('hero.set.inKingdom', 'in Stash/Ally · Press H')})`
            : `★ 【${setTitle}】(1/${setSt.need} ${i18nT('hero.set.inKingdom', '在行囊/副将 · 按 H 凑齐')})`;
          setBannerHtml = `<div class="barracks" style="margin-bottom:10px;font-size:12px;border-color:rgba(192,132,252,.45)"><span>${msg}</span></div>`;
        } else if (setSt.mode === 'active') {
          const msg = en
            ? `✦ [${setTitle}] (${setSt.eqCnt}/${setSt.need} ${i18nT('hero.set.activeShort', 'Active')})`
            : `✦ 【${setTitle}】(${setSt.eqCnt}/${setSt.need} ${i18nT('hero.set.activeShort', '已激活')})`;
          setBannerHtml = `<div class="barracks done" style="margin-bottom:10px;font-size:12px"><span>${msg}</span></div>`;
        } else {
          const msg = en
            ? `★ [${setTitle}] (${setSt.eqCnt}/${setSt.need})`
            : `★ 【${setTitle}】(${setSt.eqCnt}/${setSt.need})`;
          setBannerHtml = `<div class="barracks" style="margin-bottom:10px;font-size:12px"><span>${msg}</span></div>`;
        }
      }
      const setPiecesHtml = setDef ? (() => {
        const mates = Object.entries(ARTIFACTS_FULL).filter(([, v]) => v.set === setSt.setKey);
        return `<div class="scout-set-pieces">` + mates.map(([mk, mv]) => {
          let cls = 'is-missing';
          let tag = en ? '◇ Missing' : '◇ 待寻';
          if (mk === obj.data.art) {
            cls = 'is-incoming';
            tag = en ? '✦ This Piece' : '✦ 本件';
          } else if (eqSet.has(mk)) {
            cls = 'is-owned';
            tag = en ? '✔ Equipped' : '✔ 已穿戴';
          } else if (stashList.includes(mk)) {
            cls = 'is-stash';
            tag = en ? `🎒 In ${i18nT('hero.set.stashTag', 'Stash')}` : `🎒 ${i18nT('hero.set.stashTag', '行囊')}`;
          } else {
            const allyOwner = allyList.find(oh => (oh.artifacts || []).includes(mk));
            if (allyOwner) {
              cls = 'is-ally';
              const aNm = heroShortName(allyOwner);
              tag = en ? `🧭 Ally (${aNm})` : `🧭 副将 (${aNm})`;
            }
          }
          return `<span class="scout-set-pill ${cls}">${tag} · ${artifactName(mk, mv.name)}</span>`;
        }).join('') + `</div>`;
      })() : '';
      const rarTxt = rarityLabel(a.rarity, RARITY_LABEL[a.rarity] || '稀有');
      title = `★ ${en ? 'Relic' : '遗落神器'} · ${artifactName(obj.data.art, a.name)}`;
      subHead = en ? `${rarTxt} Tier · Tile (${obj.x}, ${obj.y})` : `${rarTxt}品质 · 坐标 (${obj.x}, ${obj.y})`;
      medalHtml = `<span class="scout-medallion is-relic" style="border-color:${hex};box-shadow:0 0 14px ${hex}66"><span class="dot" style="background:${hex};width:14px;height:14px;margin:0;box-shadow:0 0 10px ${hex}"></span></span>`;
      body = `
        <div class="barracks done" style="margin-bottom:10px">
          <span>${en ? 'Rarity: ' : '品质：'}<b>${rarTxt}</b></span>
          <span>${setDef ? `${en ? 'Set: ' : '套装：'}${setTitle}` : (en ? 'Standalone Relic' : '独立传奇宝物')}</span>
        </div>
        ${setBannerHtml}
        ${setPiecesHtml}
        <div class="panel-box"><div style="font-size:13.5px;line-height:1.8;color:var(--text-hi)">${artifactDesc(obj.data.art, a.desc)}</div></div>`;
    } else if (obj.kind === 'mine') {
      const m = MINES[obj.data.mine] || { name: '王国矿场', income: {} };
      const incStr = Object.entries(m.income).map(([k, v]) => `${resName(k, RES_NAME[k] || k)} +${v}${i18nT('kw.daily', '/天')}`).join(' · ');
      const mIco = obj.data.mine === 'gold' ? 'gold' : (obj.data.mine === 'sawmill' ? 'wood' : 'ore');
      title = `⛏ ${mineName(obj.data.mine, m.name)}`;
      subHead = en ? `Resource Mine · Tile (${obj.x}, ${obj.y})` : `资源矿脉 · 坐标 (${obj.x}, ${obj.y})`;
      medalHtml = `<span class="scout-medallion is-gold">${icon(mIco, 22)}</span>`;
      body = `<div class="barracks ${obj.data.owned ? 'done' : ''}"><span>${en ? 'Control: ' : '归属：'}<b>${obj.data.owned ? (en ? '✔ Flagged by Your Kingdom' : '✔ 已插皇家蓝旗（每日进贡）') : (en ? 'Neutral (Step in to claim)' : '中立无主（踏入即可占领）')}</b></span><span>${en ? 'Output: ' : '产出：'}<b>${incStr}</b></span></div>`;
    } else if (obj.kind === 'castle') {
      title = `🏰 ${en ? (obj.data.captured ? 'Liberated Bastion' : 'Royal Capital') : (obj.data.name || '王国城堡')}`;
      subHead = en ? `Strategic Fortress · Tile (${obj.x}, ${obj.y})` : `战略要塞 · 坐标 (${obj.x}, ${obj.y})`;
      medalHtml = `<span class="scout-medallion is-ally">${icon('castle', 22)}</span>`;
      body = `<div class="barracks done"><span>${obj.data.captured
        ? (en ? 'Liberated forward fortress (+500 Gold/day, refills Mana & connects to Royal Castle supply)' : '已光复的前线要塞（每日 +500 金，进驻补满魔力并直通主城补给）')
        : (en ? 'Your Royal Capital — press C anytime for Town Hall, Recruit, Tavern & Marketplace' : '王国首都圣光主城（按 C 随时开启建设、招募、酒馆与商行）')}</span></div>`;
    } else if (obj.kind === 'pickup') {
      const nMap = en
        ? { gold: 'Gold Pile', wood: 'Timber Cache', ore: 'Ore Pile', chest: 'Ancient Chest (Gold / EXP)' }
        : { gold: '金币堆', wood: '伐木堆', ore: '矿石堆', chest: '古代宝箱（金币 / 经验二选一）' };
      const pIco = obj.data.res === 'wood' ? 'wood' : (obj.data.res === 'ore' ? 'ore' : 'gold');
      title = `💰 ${nMap[obj.data.res] || (en ? 'Supply Cache' : '资源补给')}`;
      subHead = en ? `Field Loot · Tile (${obj.x}, ${obj.y})` : `野外物资 · 坐标 (${obj.x}, ${obj.y})`;
      medalHtml = `<span class="scout-medallion is-gold">${icon(pIco, 22)}</span>`;
      body = `<div class="barracks"><span>${en ? 'Unclaimed supplies scattered in the wild — march through to collect.' : '散落于野外的无主物资，英雄行军途经即可直接拾取。'}</span></div>`;
    } else {
      return;
    }
    const isBossConfirmAdj = !!(obj.kind === 'monster' && obj.data?.boss && opts?.isAdjacent && opts?.onEngage);
    const engageBtnLbl = isBossConfirmAdj ? i18nT('scout.bossStart', '⚔ 开始决战') : i18nT('scout.engage', '⚔ 立即强袭迎战');
    const closeBtnLbl = isBossConfirmAdj ? i18nT('scout.bossPrepare', '先整军') : i18nT('scout.close', '关闭侦察');
    this.openModal(
      `<div class="scout-head">
         ${medalHtml}
         <div class="scout-head-meta">
           <div class="modal-title" style="margin:0;text-align:left;justify-content:flex-start">${title}</div>
           ${subHead ? `<div class="scout-sub">${subHead}</div>` : ''}
         </div>
       </div>
       ${body}
       <div class="modal-btns">
         ${opts?.isAdjacent && opts?.onEngage ? `<button type="button" id="btn-inspect-engage" class="btn-gold btn-primary">${engageBtnLbl}</button>` : ''}
         ${opts?.onEnterCastle ? `<button type="button" id="btn-inspect-castle" class="btn-gold btn-primary">${i18nT('scout.enterCastle', '🏰 进入城堡')}</button>` : ''}
         <button type="button" id="btn-close-modal" class="btn-gold">${closeBtnLbl}</button>
       </div>`
    );
    const engBtn = $('btn-inspect-engage');
    if (engBtn && opts?.onEngage) engBtn.onclick = () => { this.closeModal(); opts.onEngage(); };
    const casBtn = $('btn-inspect-castle');
    if (casBtn && opts?.onEnterCastle) casBtn.onclick = () => { this.closeModal(); opts.onEnterCastle(); };
    $('btn-close-modal').onclick = () => this.closeModal();
    this._modalRerender = () => this.openMapObjectInspect(obj, state, myPow, foePow, opts);
  }

  // ---------- 兵种详情卡片弹窗（点击英雄栏部队徽章立即查阅） ----------
  openUnitInspect(unitType, count = 0) {
    const u = UNITS[unitType];
    if (!u) return;
    if (!this._isRerenderingModal) playRichSfx('ui_tab');
    const en = getLang() === 'en';
    const uDisp = unitName(unitType, u.name);
    const traits = (UNIT_TRAITS[unitType] || []).map(tr =>
      `<div class="wm-leg-row"><span><b style="color:var(--gold)">✦ ${traitName(tr.id, tr.name)}</b></span><span style="text-align:right">${traitDesc(tr.id, tr.desc)}</span></div>`
    ).join('') || `<div style="font-size:12px;color:var(--text-dim)">${en ? 'Balanced disciplined core unit' : '均衡可靠的基础战团'}</div>`;
    const upKey = Object.entries(UPGRADE_BASE).find(([, base]) => base === unitType)?.[0];
    const baseKey = UPGRADE_BASE[unitType];
    const evoHtml = upKey
      ? `<div class="barracks" style="margin-top:8px;margin-bottom:0"><span>⬆ ${en
          ? `Upgrades at Elite Barracks into [<b>${unitName(upKey, UNITS[upKey].name)}</b>] (ATK ${UNITS[upKey].atk} DEF ${UNITS[upKey].def} HP ${UNITS[upKey].hp} SPD ${UNITS[upKey].spd})`
          : `可在升级兵营后进阶为精锐兵种：【<b>${UNITS[upKey].name}</b>】（攻${UNITS[upKey].atk} 防${UNITS[upKey].def} 血${UNITS[upKey].hp} 速${UNITS[upKey].spd}）`}</span></div>`
      : (baseKey ? `<div class="barracks done" style="margin-top:8px;margin-bottom:0"><span>★ ${en
          ? `Royal Elite Tier (Upgraded from [${unitName(baseKey, UNITS[baseKey].name)}])`
          : `皇家精锐兵种（由【${UNITS[baseKey].name}】进阶升格）`}</span></div>` : '');
    const costStr = u.cost
      ? Object.entries(u.cost).map(([k, v]) => `${resName(k, RES_NAME[k] || k)}${en ? ' ' : ''}${v}`).join(' · ')
      : (en ? 'Neutral / Mercenary' : '中立野生/雇佣');
    this.openModal(
      `<div class="modal-title" style="display:flex;align-items:center;justify-content:center;gap:10px">${unitBadge(unitType, 36)}<span>${uDisp}${count ? ` ×${count}` : ''}</span></div>
       <div class="stat-grid" style="margin-bottom:10px">
         <div class="stat-box"><span>${en ? 'ATK / DEF' : '攻击 / 防御'}</span><b>${u.atk} / ${u.def}</b></div>
         <div class="stat-box"><span>${count > 1 ? (en ? 'Unit / Stack DMG' : '单兵 / 整队伤害') : (en ? 'Unit Damage' : '单兵伤害')}</span><b>${u.dmg[0]}-${u.dmg[1]}${count > 1 ? ` <small style="color:#fde047">(${u.dmg[0] * count}-${u.dmg[1] * count})</small>` : ''}</b></div>
         <div class="stat-box"><span>${count > 1 ? (en ? 'Unit / Total HP' : '单兵 / 总生命') : (en ? 'Unit HP' : '单兵生命')}</span><b>${u.hp} HP${count > 1 ? ` <small style="color:#86efac">(${en ? 'Total ' : '总'}${u.hp * count})</small>` : ''}</b></div>
         <div class="stat-box"><span>${en ? 'Battle Speed' : '战场速度'}</span><b>${u.spd}${u.fly ? (en ? ' (Flying)' : ' (飞行)') : ''}</b></div>
         <div class="stat-box"><span>${en ? 'Ranged Ammo' : '远程弹药'}</span><b>${u.shots ? (en ? `${u.shots} Shots` : `${u.shots} 发`) : (en ? 'Melee Unit' : '近战单位')}</b></div>
         <div class="stat-box"><span>${en ? 'Recruit Cost' : '招募单价'}</span><b>${costStr}</b></div>
       </div>
       <div class="panel-box">
         <h3>${en ? 'Unit Traits & Abilities' : '兵种专属特技'}</h3>
         <div class="wm-legend">${traits}</div>
       </div>
       ${evoHtml}
       <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button></div>`
    );
    $('btn-close-modal').onclick = () => this.closeModal();
    this._modalRerender = () => this.openUnitInspect(unitType, count);
  }

  // ---------- 百科图鉴（兵种六维条/法术含冒险魔法/宝物4套装/17奇观/10传奇英雄 + 实时搜索） ----------
  openCodex() {
    playUiSfx('scroll_open');
    let tab = 'units';
    let unitFilter = 'all';
    let spellFilter = 'all';
    let query = '';
    let duelAtt = 'angel', duelDef = 'dragon', duelNa = 2, duelNd = 2, duelHeroAtk = 0;
    const allUnitVals = Object.values(UNITS);
    const statMax = {
      hp: Math.max(1, ...allUnitVals.map(u => u.hp || 0)),
      atk: Math.max(1, ...allUnitVals.map(u => u.atk || 0)),
      def: Math.max(1, ...allUnitVals.map(u => u.def || 0)),
      spd: Math.max(1, ...allUnitVals.map(u => u.spd || 0)),
    };
    const unitCategory = (k) => {
      if (['wolf', 'skeleton', 'orc', 'ghost', 'dragon'].includes(k)) return 'wild';
      if (k === 'angel' || !!UPGRADE_BASE[k]) return 'elite';
      return 'base';
    };
    const traitBadgeTone = (id) => {
      if (id === 'fly') return 'tb-sky';
      if (id === 'divine_smite' || id === 'angel_revive') return 'tb-holy';
      if (id === 'breath' || id === 'magic_immune' || id === 'rage') return 'tb-fire';
      if (id === 'undead' || id === 'drain') return 'tb-void';
      if (id === 'brace' || id === 'shieldwall') return 'tb-steel';
      return '';
    };
    const calcDuel = (ak, na, dk, nd, heroBonusAtk = 0) => {
      const a = UNITS[ak], d = UNITS[dk];
      if (!a || !d) return { min: 0, max: 0, killsMin: 0, killsMax: 0, notes: [] };
      const notes = [];
      let D = d.def;
      if ((dk === 'pikeman' || dk === 'pikeman2') && a.spd >= 7) { D = Math.round(D * 1.2); notes.push('反骑枪阵+20%防'); }
      const diff = (a.atk + heroBonusAtk) - D;
      if (heroBonusAtk > 0) notes.push(`英雄攻+${heroBonusAtk}`);
      let mult = diff >= 0 ? (1 + 0.05 * Math.min(diff, 20)) : Math.max(0.3, 1 - 0.025 * Math.min(-diff, 28));
      const shoot = !!(a.shots);
      if (shoot && (dk === 'swordsman' || dk === 'swordsman2')) { mult *= dk === 'swordsman2' ? 0.75 : 0.8; notes.push(`重盾抗箭-${dk === 'swordsman2' ? 25 : 20}%`); }
      if (ak === 'angel' && ['skeleton', 'ghost', 'dragon'].includes(dk)) { mult *= 1.25; notes.push('天界裁决+25%'); }
      const strikeMult = (ak === 'archer2' || ak === 'swordsman2') ? 2 : (ak === 'wolf' ? 1.6 : 1);
      if (strikeMult > 1) notes.push(ak === 'archer2' ? '双重连射×2' : (ak === 'wolf' ? '迅猛撕咬×1.6' : '十字连斩×2'));
      const min = Math.max(1, Math.round(a.dmg[0] * na * mult * strikeMult));
      const max = Math.max(1, Math.round(a.dmg[1] * na * mult * strikeMult));
      const pool = nd * d.hp;
      const killsMin = Math.min(nd, Math.floor(min / d.hp));
      const killsMax = Math.min(nd, Math.floor(max / d.hp));
      return { min, max, killsMin, killsMax, pool, notes };
    };
    const unitTierMeta = (k) => {
      const en = getLang() === 'en';
      if (k === 'angel') return { tag: en ? 'T6 Grail' : 'T6 圣杯', cls: 'grail' };
      if (k === 'dragon') return { tag: en ? 'T7 Boss' : 'T7 霸主', cls: 'wild' };
      if (UPGRADE_BASE[k]) return { tag: en ? 'Elite' : '精锐进阶', cls: 'elite' };
      if (['orc', 'wolf', 'skeleton', 'ghost'].includes(k)) return { tag: en ? 'Monster' : '野怪', cls: 'wild' };
      return { tag: en ? 'Core' : '王国基础', cls: '' };
    };
    const render = () => {
      const en = getLang() === 'en';
      const q = query.trim().toLowerCase();
      const match = (...parts) => !q || parts.join(' ').toLowerCase().includes(q);
      const totalSpells = Object.keys(SPELLS).length + Object.keys(ADVENTURE_SPELLS).length;
      const totalArts = Object.keys(ARTIFACTS_FULL).length;
      const totalLandmarks = Object.keys(LANDMARKS).length;
      const totalHeroes = Object.keys(HERO_CLASSES).length + TAVERN_HEROES.length;
      let body = '';
      if (tab === 'units') {
        const allEntries = Object.entries(UNITS);
        const ufCounts = { all: allEntries.length, base: 0, elite: 0, wild: 0 };
        for (const [k] of allEntries) ufCounts[unitCategory(k)]++;
        const list = allEntries.filter(([k, u]) => {
          if (unitFilter !== 'all' && unitCategory(k) !== unitFilter) return false;
          const trTxt = (UNIT_TRAITS[k] || []).map(x => `${x.name} ${x.desc} ${traitName(x.id, x.name)} ${traitDesc(x.id, x.desc)}`).join(' ');
          return match(k, u.name, unitName(k, u.name), trTxt, u.fly ? '飞行 flying' : '', u.shots ? '远程 ranged' : '近战 melee', unitTierMeta(k).tag);
        });
        const ufPills = [
          ['all', 'cdx.uf.all', '全部'],
          ['base', 'cdx.uf.base', '王国基础'],
          ['elite', 'cdx.uf.elite', '精锐进阶'],
          ['wild', 'cdx.uf.wild', '野怪首领'],
        ].map(([fk, ik, fb]) =>
          `<button type="button" class="wm-pill ${unitFilter === fk ? 'active' : ''}" data-cdx-uf="${fk}">${i18nT(ik, fb)} <small>(${ufCounts[fk]})</small></button>`
        ).join('');
        const unitFilterBar = `<div id="cdx-unit-filters" class="cdx-unit-filters">${ufPills}</div>`;
        const uOpts = Object.entries(UNITS).map(([k, u]) => `<option value="${k}">${unitName(k, u.name)}</option>`).join('');
        const fwd = calcDuel(duelAtt, duelNa, duelDef, duelNd, duelHeroAtk);
        const wiped = fwd.killsMin >= duelNd;
        const rangedNoRetal = !!(UNITS[duelAtt]?.shots);
        const rev = calcDuel(duelDef, Math.max(1, duelNd - Math.floor((fwd.killsMin + fwd.killsMax) / 2)), duelAtt, duelNa, 0);
        const retalHtml = wiped
          ? `<span class="cdx-duel-safe" style="color:#4ade80;font-weight:700">${en ? '✔ Guaranteed Wipe · No Retaliation!' : '✔ 稳定一击团灭 · 免受反击！'}</span>`
          : rangedNoRetal
            ? `<span class="cdx-duel-safe" style="color:#86efac">${en ? '🏹 Ranged Volley · No Melee Retaliation' : '🏹 远程齐射 · 不触发敌方近战反击'}</span>`
            : `<span class="cdx-duel-warn" style="color:#fca5a5">${en ? `Est. Retaliation: <b>${rev.min} ~ ${rev.max}</b> DMG (${rev.killsMin}~${rev.killsMax} lost)` : `残存反击预估：<b>${rev.min} ~ ${rev.max}</b> 伤（折损 ${rev.killsMin}~${rev.killsMax} 名）`}</span>`;
        const heroAtkOpts = [0, 3, 6, 10].map(v => `<option value="${v}" ${duelHeroAtk === v ? 'selected' : ''}>${en ? `Hero ATK +${v}` : `英雄攻+${v}`}</option>`).join('');
        const duelNotesDisp = fwd.notes.map(n => {
          if (!en) return n;
          const m = n.match(/^英雄攻\+(\d+)$/);
          return m ? `Hero ATK +${m[1]}` : combatNoteLabel(n);
        });
        const duelBox = `
          <div id="cdx-duel-box" class="panel-box" style="margin-bottom:10px;padding:9px 12px;border-color:rgba(255,215,107,.45)">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px">
              <b style="color:var(--gold);font-size:12.5px">⚔ ${en ? 'Unit Matchup & Damage Simulator' : '兵种克制与伤害演算沙盘'}</b>
              <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;font-size:12px">
                <select id="cdx-duel-att" class="seed-input" aria-label="${en ? 'Attacker unit' : '进攻方兵种'}" style="width:auto;min-width:104px;padding:3px 6px;font-size:12px">${uOpts.replace(`value="${duelAtt}"`, `value="${duelAtt}" selected`)}</select>
                <span>×</span><input id="cdx-duel-na" class="seed-input" type="number" min="1" max="999" value="${duelNa}" aria-label="${en ? 'Attacker unit count' : '进攻方数量'}" style="width:48px;padding:3px 5px;font-size:12px">
                <button id="btn-cdx-swap" type="button" class="btn-gold btn-sm" style="padding:2px 6px;font-size:11px" title="${en ? 'Swap attacker and defender' : '互换攻守双方兵种与数量'}" aria-label="${en ? 'Swap attacker and defender' : '互换攻守双方兵种与数量'}">⇄</button>
                <select id="cdx-duel-def" class="seed-input" aria-label="${en ? 'Defender unit' : '防守方兵种'}" style="width:auto;min-width:104px;padding:3px 6px;font-size:12px">${uOpts.replace(`value="${duelDef}"`, `value="${duelDef}" selected`)}</select>
                <span>×</span><input id="cdx-duel-nd" class="seed-input" type="number" min="1" max="999" value="${duelNd}" aria-label="${en ? 'Defender unit count' : '防守方数量'}" style="width:48px;padding:3px 5px;font-size:12px">
                <select id="cdx-duel-hero" class="seed-input" style="width:auto;padding:3px 6px;font-size:11.5px" title="${en ? 'Simulate attacker Hero ATK bonus' : '模拟进攻方英雄攻击力加成'}" aria-label="${en ? 'Simulate attacker Hero ATK bonus' : '模拟进攻方英雄攻击力加成'}">${heroAtkOpts}</select>
              </div>
            </div>
            <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px;color:var(--text-hi)">
              <span>${en ? `Est. First-Strike DMG: <b style="color:#fde047">${fwd.min} ~ ${fwd.max}</b> (Est. Kills <b class="cdx-duel-kills" style="color:#4ade80">${fwd.killsMin}~${fwd.killsMax}</b>)` : `先手预估伤害：<b style="color:#fde047">${fwd.min} ~ ${fwd.max}</b>（预计击杀 <b class="cdx-duel-kills" style="color:#4ade80">${fwd.killsMin}~${fwd.killsMax}</b> 名）`}${duelNotesDisp.length ? ` <small style="color:#93c5fd">[${duelNotesDisp.join(' · ')}]</small>` : ''}</span>
              ${retalHtml}
            </div>
          </div>`;
        const lblHp = i18nT('cdx.stat.hp', '生命');
        const lblAtk = i18nT('cdx.stat.atk', '攻击');
        const lblDef = i18nT('cdx.stat.def', '防御');
        const lblSpd = i18nT('cdx.stat.spd', '速度');
        body = duelBox + unitFilterBar + `<div class="cards-wide">` + list.map(([k, u]) => {
          const traitList = UNIT_TRAITS[k] || [];
          const badgesHtml = traitList.length
            ? `<div class="cdx-trait-badges">${traitList.map(x => `<span class="cdx-trait-badge ${traitBadgeTone(x.id)}" title="${traitDesc(x.id, x.desc)}">✦ ${traitName(x.id, x.name)}</span>`).join('')}</div>`
            : '';
          const tr = traitList.map(x => `<div><b>${traitName(x.id, x.name)}</b>${en ? ': ' : '：'}${traitDesc(x.id, x.desc)}</div>`).join('');
          const tm = unitTierMeta(k);
          const hpPct = Math.max(5, Math.min(100, Math.round((u.hp / statMax.hp) * 100)));
          const atkPct = Math.max(6, Math.min(100, Math.round((u.atk / statMax.atk) * 100)));
          const defPct = Math.max(6, Math.min(100, Math.round((u.def / statMax.def) * 100)));
          const spdPct = Math.max(8, Math.min(100, Math.round((u.spd / statMax.spd) * 100)));
          const uDisp = unitName(k, u.name);
          const uCardTip = en ? `Inspect ${uDisp} unit dossier` : `点击查阅【${u.name}】完整兵种进化档案`;
          return `<div class="card cdx-card-click cdx-unit-card ${tm.cls === 'elite' || tm.cls === 'grail' ? 'card-up' : ''}" role="button" tabindex="0" data-cdx-unit="${k}" data-cdx-cat="${unitCategory(k)}" title="${uCardTip}" aria-label="${uCardTip}">
            <div>
              <div class="cdx-card-head">
                <span class="cdx-unit-medallion is-${tm.cls || 'core'}">${unitBadge(k, 28)}</span>
                <div class="cdx-head-meta">
                  <div class="card-title" style="margin:0">${unitName(k, u.name)}</div>
                  <div class="card-stats" style="margin-top:1px">${en ? 'DMG' : '伤害'} ${u.dmg[0]}-${u.dmg[1]}${u.shots ? (en ? ` · Ranged ${u.shots}` : ` · 远程 ${u.shots} 箭`) : (en ? ' · Melee' : ' · 近战')}${u.fly ? (en ? ' · Flying' : ' · 飞行') : ''}</div>
                </div>
                <span class="cdx-tier-tag ${tm.cls}">${tm.tag}</span>
              </div>
              <div class="cdx-bars">
                <div class="cdx-bar-row"><span class="cdx-bar-lbl">${lblHp}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-hp" style="width:${hpPct}%"></div></div><b>${u.hp}</b></div>
                <div class="cdx-bar-row"><span class="cdx-bar-lbl">${lblAtk}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-atk" style="width:${atkPct}%"></div></div><b>${u.atk}</b></div>
                <div class="cdx-bar-row"><span class="cdx-bar-lbl">${lblDef}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-def" style="width:${defPct}%"></div></div><b>${u.def}</b></div>
                <div class="cdx-bar-row"><span class="cdx-bar-lbl">${lblSpd}</span><div class="cdx-bar-track"><div class="cdx-bar-fill stat-spd" style="width:${spdPct}%"></div></div><b>${u.spd}</b></div>
              </div>
              ${badgesHtml}
              <div class="card-trait">${tr || (en ? 'Standard combat unit' : '基础作战单位')}</div>
            </div>
          </div>`;
        }).join('') + `</div>`;
      } else if (tab === 'spells') {
        const holySet = new Set(['heal', 'bless', 'prayer', 'resurrect']);
        const allCombat = Object.entries(SPELLS);
        const allAdv = Object.entries(ADVENTURE_SPELLS);
        const matchSchool = (k, sc, isAdv) => {
          if (spellFilter === 'all') return true;
          if (spellFilter === 'adventure') return isAdv;
          if (spellFilter === 'earth_holy') return sc === 'earth' || (!isAdv && holySet.has(k));
          return sc === spellFilter;
        };
        const sfCounts = {
          all: allCombat.length + allAdv.length,
          fire: allCombat.filter(([k]) => (SPELL_META[k]?.school || 'air') === 'fire').length + allAdv.filter(([, s]) => s.school === 'fire').length,
          water: allCombat.filter(([k]) => (SPELL_META[k]?.school || 'air') === 'water').length + allAdv.filter(([, s]) => s.school === 'water').length,
          air: allCombat.filter(([k]) => (SPELL_META[k]?.school || 'air') === 'air').length + allAdv.filter(([, s]) => s.school === 'air').length,
          earth_holy: allCombat.filter(([k]) => (SPELL_META[k]?.school || 'air') === 'earth' || holySet.has(k)).length + allAdv.filter(([, s]) => s.school === 'earth').length,
          adventure: allAdv.length,
        };
        const sfPills = [
          ['all', 'cdx.sf.all', '全部法术', '✦ '],
          ['fire', 'cdx.sf.fire', '火系', icon('fire', 11) + ' '],
          ['water', 'cdx.sf.water', '水系', icon('water', 11) + ' '],
          ['air', 'cdx.sf.air', '气系', icon('air', 11) + ' '],
          ['earth_holy', 'cdx.sf.earth_holy', '土系 / 圣光', icon('earth', 11) + ' '],
          ['adventure', 'cdx.sf.adventure', '冒险魔法', icon('compass', 11) + ' '],
        ].map(([fk, ik, fb, ico]) =>
          `<button type="button" class="wm-pill ${spellFilter === fk ? 'active' : ''}" data-cdx-sf="${fk}">${ico}${i18nT(ik, fb)} <small>(${sfCounts[fk]})</small></button>`
        ).join('');
        const spellFilterBar = `<div id="cdx-spell-filters" class="cdx-unit-filters">${sfPills}</div>`;
        const list = allCombat.filter(([k, sp]) => {
          const meta = SPELL_META[k] || { tier: 1, school: 'air' };
          if (!matchSchool(k, meta.school, false)) return false;
          return match(k, sp.name, spellName(k, sp.name), sp.desc, spellDesc(k, sp.desc), SCHOOL_NAME[meta.school], schoolLabel(meta.school, meta.school), `${meta.tier}阶`, `tier ${meta.tier}`, '战场 combat');
        });
        const advList = allAdv.filter(([k, sp]) => {
          if (!matchSchool(k, sp.school, true)) return false;
          return match(k, sp.name, advSpellName(k, sp.name), sp.desc, advSpellDesc(k, sp.desc), SCHOOL_NAME[sp.school], schoolLabel(sp.school, sp.school), `${sp.tier}阶`, `tier ${sp.tier}`, '冒险 大地图 adventure');
        });
        body = spellFilterBar +
          (list.length ? `<div class="sec-title">⚔ ${en ? `Combat Four-School Grimoire (${list.length})` : `战场四系魔法典籍 (${list.length})`}</div><div class="cards-wide">` + list.map(([k, sp]) => {
            const meta = SPELL_META[k] || { tier: 1, school: 'air' };
            const isHoly = holySet.has(k);
            const schDisp = schoolLabel(meta.school, SCHOOL_NAME[meta.school]);
            return `<div class="card cdx-spell-card sp-school-${meta.school} ${meta.tier >= 3 ? 'card-up' : ''}" data-cdx-spell="${k}" data-cdx-school="${meta.school}">
              <div class="cdx-card-head">
                <span class="cdx-icon-medallion sp-orb-${meta.school}">${icon(isHoly ? 'star' : meta.school, 18)}</span>
                <div class="cdx-head-meta">
                  <div class="card-title" style="margin:0">${spellName(k, sp.name)}</div>
                  <small style="color:var(--text-dim)">${schDisp}${isHoly ? (en ? ' · Holy' : ' · 圣光') : ''} · ${en ? `Tier ${meta.tier}` : `${meta.tier}阶`}</small>
                </div>
                <span class="sp-cost-pill">◆ ${sp.cost} MP</span>
              </div>
              <div class="card-stats" style="margin-top:6px">${spellDesc(k, sp.desc)}</div>
            </div>`;
          }).join('') + `</div>` : '') +
          (advList.length ? `<div class="sec-title" style="margin-top:12px">🗺 ${en ? `Overworld Adventure Magic (${advList.length})` : `大地图战略冒险魔法 (${advList.length})`}</div><div class="cards-wide">` + advList.map(([k, sp]) => `
            <div class="card cdx-spell-card sp-school-${sp.school} ${sp.tier >= 3 ? 'card-up' : ''}" data-cdx-adv-spell="${k}" data-cdx-school="${sp.school}">
              <div class="cdx-card-head">
                <span class="cdx-icon-medallion sp-orb-${sp.school}">${icon(sp.school, 18)}</span>
                <div class="cdx-head-meta">
                  <div class="card-title" style="margin:0">${advSpellName(k, sp.name)}</div>
                  <small style="color:var(--text-dim)">${schoolLabel(sp.school, SCHOOL_NAME[sp.school])} · ${en ? `Tier ${sp.tier}` : `${sp.tier}阶`}</small>
                </div>
                <span class="sp-cost-pill">◆ ${sp.cost} MP</span>
              </div>
              <div class="card-stats" style="margin-top:6px">${advSpellDesc(k, sp.desc)}</div>
            </div>`).join('') + `</div>` : '');
      } else if (tab === 'artifacts') {
        const sets = `<div class="sec-title">👑 ${en ? `Legendary Artifact Sets (${Object.keys(ARTIFACT_SETS).length})` : `传奇宝物套装 (${Object.keys(ARTIFACT_SETS).length})`}</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr));gap:6px;margin-bottom:10px">` +
          Object.entries(ARTIFACT_SETS).map(([sk, s]) => `<div class="barracks done" style="margin-bottom:0;font-size:11.5px"><span>★ <b>${artifactSetName(sk, s.name)}</b> — ${artifactSetDesc(sk, s.desc)}</span></div>`).join('') + `</div>`;
        const list = Object.entries(ARTIFACTS_FULL).filter(([ak, a]) => {
          const sd = a.set ? ARTIFACT_SETS[a.set] : null;
          return match(
            ak, a.name, artifactName(ak, a.name), a.desc, artifactDesc(ak, a.desc),
            RARITY_LABEL[a.rarity], rarityLabel(a.rarity, a.rarity),
            sd ? sd.name : '', sd ? sd.desc : '',
            a.set ? artifactSetName(a.set, sd?.name || '') : '',
            a.set ? artifactSetDesc(a.set, sd?.desc || '') : ''
          );
        });
        body = sets + `<div class="cards-wide">` + list.map(([ak, a]) => {
          const hex = `#${a.color.toString(16).padStart(6, '0')}`;
          const rarDisp = rarityLabel(a.rarity, RARITY_LABEL[a.rarity]);
          const setNm = a.set ? artifactSetName(a.set, ARTIFACT_SETS[a.set]?.name || a.set) : '';
          return `<div class="card cdx-relic-card rarity-${a.rarity}" style="border-color:${a.rarity === 'legendary' ? '#fbbf24' : (a.rarity === 'epic' ? '#c084fc' : (a.rarity === 'rare' ? '#60a5fa' : 'var(--gold-border)'))}">
            <div class="cdx-card-head">
              <span class="cdx-relic-orb" style="border-color:${hex};box-shadow:0 0 10px ${hex}55"><span class="dot" style="background:${hex};width:11px;height:11px;margin:0;box-shadow:0 0 8px ${hex}"></span></span>
              <div class="cdx-head-meta">
                <div class="card-title" style="margin:0">${artifactName(ak, a.name)}</div>
              </div>
              <span class="cdx-tier-tag ${a.rarity === 'legendary' ? 'elite' : (a.rarity === 'epic' ? 'grail' : '')}">[${rarDisp}]</span>
            </div>
            <div class="card-stats" style="margin-top:6px">${artifactDesc(ak, a.desc)}${setNm ? `<div style="color:#fde68a;margin-top:3px">★ ${en ? 'Set: ' : '套装：'}${setNm}</div>` : ''}</div>
          </div>`;
        }).join('') + `</div>`;
      } else if (tab === 'heroes') {
        const starters = Object.values(HERO_CLASSES).filter(hc => {
          const ci = heroClassCodexInfo(hc);
          return match(hc.id, hc.name, ci.name, hc.title, ci.title, i18nT('clstag.' + hc.id, ''), hc.specialty, ci.specialty, hc.ultimate?.name, ci.ultName, ci.ultDesc);
        });
        const taverns = TAVERN_HEROES.filter(th => {
          const ti = tavernHeroCodexInfo(th);
          return match(th.id, th.name, ti.name, ti.specialty, th.classId, HERO_CLASSES[th.classId]?.title, i18nT('clstag.' + th.classId, ''), th.army.map(a => `${UNITS[a.type]?.name || ''} ${unitName(a.type, UNITS[a.type]?.name || a.type)}`).join(' '));
        });
        body = `<div class="sec-title">${en ? '4 Starting Legendary Commanders (with Battle Ultimates)' : '4 大起始传奇统帅（含专属战场绝技）'}</div><div class="cards-wide">` +
          starters.map(hc => {
            const ci = heroClassCodexInfo(hc);
            return `<div class="card card-up cdx-hero-card">
              <div class="pick-hero-row" style="align-items:flex-start;gap:10px">
                <span class="cdx-portrait-frame is-starter">${heroPortrait(hc.id, 42)}</span>
                <div style="min-width:0;flex:1">
                  <div class="card-title" style="margin-bottom:2px">${ci.name}<span class="cdx-tier-tag elite">${ci.title}</span></div>
                  <div class="card-stats">${ci.specialty}</div>
                  ${ci.ultName ? `<div class="card-trait">✦ ${en ? `Ultimate [${ci.ultName}]: ${ci.ultDesc}` : `绝技【${ci.ultName}】：${ci.ultDesc}`}</div>` : ''}
                </div>
              </div>
            </div>`;
          }).join('') +
          `</div><div class="sec-title" style="margin-top:10px">${en ? `${TAVERN_HEROES.length} Recruitable Tavern Lieutenants` : `${TAVERN_HEROES.length} 位酒馆可招募副英雄`}</div><div class="cards-wide">` +
          taverns.map(th => {
            const ti = tavernHeroCodexInfo(th);
            return `<div class="card cdx-hero-card">
              <div class="pick-hero-row" style="align-items:flex-start;gap:10px">
                <span class="cdx-portrait-frame">${heroPortrait(th.classId, 38)}</span>
                <div style="min-width:0;flex:1">
                  <div class="card-title" style="margin-bottom:2px">${ti.name} <span class="cdx-tier-tag">${th.cost}${en ? 'g' : '金'}</span></div>
                  <div class="card-stats">${en ? 'Starts with: ' : '自带：'}${th.army.map(a => `${unitName(a.type, UNITS[a.type]?.name || a.type)}×${a.count}`).join(en ? ', ' : '、')}</div>
                  ${ti.specialty ? `<div class="card-trait">✦ ${ti.specialty}</div>` : ''}
                </div>
              </div>
            </div>`;
          }).join('') + `</div>`;
      } else if (tab === 'skills') {
        const sList = Object.entries(SKILLS).filter(([sk, def]) => {
          const meta = SKILL_META[sk] || {};
          return match(sk, def.name, skillName(sk, def.name), def.desc, skillDesc(sk, def.desc), meta.perkTitle || '', skillPerkTitle(sk, ''), meta.perkDesc || '', skillPerkDesc(sk, ''));
        });
        body = `<div class="cards-wide">` + sList.map(([sk, def]) => {
          const meta = SKILL_META[sk] || {};
          const sNm = skillName(sk, def.name);
          const sDesc = skillDesc(sk, def.desc);
          const pTitle = skillPerkTitle(sk, meta.perkTitle || '');
          const pDesc = skillPerkDesc(sk, meta.perkDesc || '');
          return `<div class="card cdx-skill-card">
            <div>
              <div class="cdx-card-head">
                <span class="cdx-icon-medallion">${icon(meta.icon || 'star', 18)}</span>
                <div class="cdx-head-meta">
                  <div class="card-title" style="margin:0">${sNm}</div>
                  <div style="margin-top:2px">${this._renderSkillPips(def.max || 3, def.max || 3)}</div>
                </div>
                <span class="cdx-tier-tag elite">${en ? `Max Lv.${def.max || 3}` : `最高 Lv.${def.max || 3}`}</span>
              </div>
              <div class="card-stats" style="margin-top:6px;line-height:1.55">${sDesc}</div>
              ${pTitle ? `<div class="card-trait cdx-gm-box" style="margin-top:6px">★ ${en ? `Master Perk [${pTitle}]: ${pDesc}` : `宗师特技【${pTitle}】：${pDesc}`}</div>` : ''}
            </div>
          </div>`;
        }).join('') + `</div>`;
      } else {
        const list = Object.entries(LANDMARKS).filter(([lk, lm]) =>
          match(lk, lm.name, landmarkName(lk, lm.name), landmarkDesc(lk, lm.desc))
        );
        body = `<div class="cards-wide">` + list.map(([lk, lm]) => `
          <div class="card cdx-landmark-card">
            <div class="cdx-card-head">
              <span class="cdx-icon-medallion">${icon(lm.icon, 18)}</span>
              <div class="cdx-head-meta"><div class="card-title" style="margin:0">${landmarkName(lk, lm.name)}</div></div>
            </div>
            <div class="card-stats" style="margin-top:6px">${landmarkDesc(lk, lm.desc)}</div>
          </div>`).join('') + `</div>`;
      }

      const emptyTip = (body.includes('class="card')) ? '' : `<div class="barracks" style="justify-content:center"><span>${i18nT('cdx.empty', '未检索到匹配的图鉴条目，请尝试其他关键词')}</span></div>`;
      this.openModal(
        `<div class="modal-title">${icon('book', 20)} ${i18nT('codex.title', '英雄无敌百科图鉴')}</div>
         <div class="tab-bar" role="tablist" aria-label="${i18nT('tab.codexAria', '百科图鉴分类页签')}">
           <button type="button" role="tab" aria-selected="${tab === 'units' ? 'true' : 'false'}" class="tab-btn ${tab === 'units' ? 'active' : ''}" data-ct="units" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${i18nT('codex.tab.units', '兵种与特技')} (${Object.keys(UNITS).length})</button>
           <button type="button" role="tab" aria-selected="${tab === 'spells' ? 'true' : 'false'}" class="tab-btn ${tab === 'spells' ? 'active' : ''}" data-ct="spells" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${i18nT('codex.tab.spells', '魔法典籍')} (${totalSpells})</button>
           <button type="button" role="tab" aria-selected="${tab === 'artifacts' ? 'true' : 'false'}" class="tab-btn ${tab === 'artifacts' ? 'active' : ''}" data-ct="artifacts" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${i18nT('codex.tab.arts', '传奇宝物')} (${totalArts})</button>
           <button type="button" role="tab" aria-selected="${tab === 'landmarks' ? 'true' : 'false'}" class="tab-btn ${tab === 'landmarks' ? 'active' : ''}" data-ct="landmarks" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${i18nT('codex.tab.lands', '大陆奇观')} (${totalLandmarks})</button>
           <button type="button" role="tab" aria-selected="${tab === 'heroes' ? 'true' : 'false'}" class="tab-btn ${tab === 'heroes' ? 'active' : ''}" data-ct="heroes" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${i18nT('codex.tab.heroes', '传奇英雄')} (${totalHeroes})</button>
           <button type="button" role="tab" aria-selected="${tab === 'skills' ? 'true' : 'false'}" class="tab-btn ${tab === 'skills' ? 'active' : ''}" data-ct="skills" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${i18nT('codex.tab.skills', '技能宗师')} (${Object.keys(SKILLS).length})</button>
         </div>
         <div style="display:flex;justify-content:center;align-items:center;gap:6px;margin-bottom:10px">
           <input id="codex-search" class="seed-input" style="width:min(360px,84%);padding:6px 12px;font-size:12.5px" type="text" aria-label="${en ? 'Search Codex entries' : '检索百科图鉴条目'}" placeholder="${i18nT('codex.search', '🔍 输入关键词快速检索（如：飞行、次元之门、龙之圣殿、套装…）')}" value="${query.replace(/"/g, '&quot;')}">
           ${query.trim() ? `<button id="btn-codex-clear" class="btn-gold btn-sm" type="button" title="${en ? 'Clear search filter' : '清空检索关键词'}">${i18nT('codex.clear', '✕ 清空')}</button>` : ''}
         </div>
         ${body}${emptyTip}
         <div class="modal-key-hint">${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}</div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button></div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      this.els.modalBox.querySelectorAll('[data-ct]').forEach(b => {
        b.onclick = () => { tab = b.dataset.ct; playRichSfx('parchment'); render(); };
      });
      this.els.modalBox.querySelectorAll('[data-cdx-uf]').forEach(b => {
        b.onclick = () => { unitFilter = b.dataset.cdxUf || 'all'; playRichSfx('ui_tab'); render(); };
      });
      this.els.modalBox.querySelectorAll('[data-cdx-sf]').forEach(b => {
        b.onclick = () => { spellFilter = b.dataset.cdxSf || 'all'; playRichSfx('ui_tab'); render(); };
      });
      this.els.modalBox.querySelectorAll('[data-cdx-unit]').forEach(el => {
        el.onclick = () => this.openUnitInspect(el.dataset.cdxUnit, 0);
        el.addEventListener('keydown', (e) => {
          if (e.code === 'Enter' || e.code === 'Space') {
            e.preventDefault();
            e.stopPropagation();
            el.click();
          }
        });
      });
      const dAtt = $('cdx-duel-att'), dDef = $('cdx-duel-def'), dNa = $('cdx-duel-na'), dNd = $('cdx-duel-nd'), dHero = $('cdx-duel-hero'), dSwap = $('btn-cdx-swap');
      if (dAtt) dAtt.onchange = () => { duelAtt = dAtt.value; render(); };
      if (dDef) dDef.onchange = () => { duelDef = dDef.value; render(); };
      if (dNa) dNa.onchange = () => { duelNa = Math.max(1, Math.min(999, Number(dNa.value) || 1)); render(); };
      if (dNd) dNd.onchange = () => { duelNd = Math.max(1, Math.min(999, Number(dNd.value) || 1)); render(); };
      if (dHero) dHero.onchange = () => { duelHeroAtk = Number(dHero.value) || 0; render(); };
      if (dSwap) dSwap.onclick = () => { [duelAtt, duelDef] = [duelDef, duelAtt]; [duelNa, duelNd] = [duelNd, duelNa]; playRichSfx('ui_tab'); render(); };
      const inp = $('codex-search');
      if (inp) {
        if (query) { inp.focus(); inp.setSelectionRange(query.length, query.length); }
        inp.oninput = () => { query = inp.value; render(); };
      }
      const clrBtn = $('btn-codex-clear');
      if (clrBtn) clrBtn.onclick = () => { query = ''; playRichSfx('ui_tab'); render(); };
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 生涯成就与历史战绩（Steam 30 成就陈列馆 + 跨模式战绩总览 + 分类筛选） ----------
  openAchievements(records = []) {
    const prof = getProfile();
    const prog = achievementProgress();
    const rank = getCommanderRank();
    const camp = loadCampaign();
    const arenaRec = loadArenaRecord();
    const campCleared = [1, 2, 3].filter(ch => !!camp.cleared?.[ch]).length;
    const pct = prog.total ? Math.round(prog.done / prog.total * 100) : 0;
    let filter = 'all';

    const rarityTiers = ['common', 'rare', 'epic', 'legendary'];
    const tierStats = rarityTiers.map(rt => {
      const subset = ACHIEVEMENTS.filter(a => a.rarity === rt);
      const done = subset.filter(a => isUnlocked(a.id)).length;
      return { rt, done, total: subset.length, pct: subset.length ? Math.round((done / subset.length) * 100) : 0 };
    });

    const render = () => {
      const en = getLang() === 'en';
      const list = ACHIEVEMENTS.filter(a => {
        const ok = isUnlocked(a.id);
        if (filter === 'unlocked') return ok;
        if (filter === 'locked') return !ok;
        if (filter === 'legendary') return a.rarity === 'legendary';
        return true;
      });
      const doneLbl = i18nT('ach.seal.done', '✦ 已授勋');
      const lockLbl = i18nT('ach.seal.lock', '未解锁');
      const cards = list.map(a => {
        const ok = isUnlocked(a.id);
        return `<div class="ach-card ${ok ? 'unlocked' : 'is-locked'} rarity-${a.rarity}">
          <div class="ach-medallion rarity-${a.rarity}">${icon(a.icon, 20)}</div>
          <div class="ach-body">
            <div class="ach-title-row">
              <span class="ach-name" style="color:${ok ? 'var(--gold)' : 'var(--text-mid)'}">${achievementName(a.id, a.name)} ${ok ? '✔' : ''}</span>
              <span class="ach-wax-seal ${ok ? 'is-done' : 'is-lock'}">${ok ? doneLbl : lockLbl}</span>
            </div>
            <div class="ach-desc">${achievementDesc(a.id, a.desc)}</div>
            <div class="ach-foot-row"><span class="ach-rarity-pill rarity-${a.rarity}">${rarityLabel(a.rarity, RARITY_LABEL[a.rarity])}</span></div>
          </div>
        </div>`;
      }).join('') || `<div style="text-align:center;color:var(--text-dim);padding:16px">${en ? 'No achievements match this filter' : '当前筛选暂无成就'}</div>`;
      const catStripHtml = `<div class="ach-cat-strip" id="ach-cat-strip">` +
        tierStats.map(ts => {
          const lbl = i18nT('ach.cat.' + ts.rt, RARITY_LABEL[ts.rt]);
          return `<div class="ach-cat-pill rarity-${ts.rt} ${ts.done === ts.total && ts.total > 0 ? 'is-complete' : ''}">
            <div class="ach-cat-top"><span>${lbl}</span><b>${ts.done}/${ts.total}</b></div>
            <div class="ach-cat-track"><div class="ach-cat-fill" style="width:${ts.pct}%"></div></div>
          </div>`;
        }).join('') + `</div>`;
      const diffLblMap = en ? { easy: 'Easy', normal: 'Normal', hard: 'Hard' } : { easy: '简单', normal: '普通', hard: '困难' };
      const cleanRecDate = (raw) => {
        if (!raw) return '';
        const s = String(raw);
        if (!en) return s;
        return s.replace(/上午\s*/g, 'AM ').replace(/下午\s*/g, 'PM ').replace(/[年月]/g, '-').replace(/日/g, '').replace(/[\u4e00-\u9fff]+/g, '').replace(/\s+/g, ' ').trim();
      };
      const recHtml = records.length ? `<div class="sec-title">${en ? 'Recent Campaign Records' : '近期战役记录'}</div><div class="slot-list">` +
        records.slice(0, 5).map(r => `<div class="slot-row">
          <span><b>${r.result === 'win' ? (en ? '🏆 Victory' : '🏆 胜利') : (en ? '💀 Defeat' : '💀 战败')}</b> · ${en ? `Day ${r.day}` : `${r.day} 天`} · ${en ? `${r.battlesWon} Wins` : `胜 ${r.battlesWon} 场`} · ${en ? `${r.kills} Kills` : `击杀 ${r.kills}`}${r.score ? ` · <b style="color:#fde047">${r.score}${en ? ' pts' : '分'}</b>` : ''}</span>
          <span style="color:var(--text-dim)">${diffLblMap[r.diff] || (en ? 'Normal' : '普通')} · ${cleanRecDate(r.date)}</span>
        </div>`).join('') + `</div>` : '';
      const legendaryCnt = ACHIEVEMENTS.filter(a => a.rarity === 'legendary').length;
      const tabs = [
        ['all', i18nT('ach.tab.all', '全部'), ACHIEVEMENTS.length],
        ['unlocked', i18nT('ach.tab.unlocked', '已解锁'), prog.done],
        ['locked', i18nT('ach.tab.locked', '未解锁'), prog.total - prog.done],
        ['legendary', i18nT('ach.tab.legendary', '👑 传说成就'), legendaryCnt],
      ].map(([k, lb, cnt]) => {
        const fullTxt = `${lb} (${cnt})`;
        return `<button type="button" role="tab" aria-selected="${filter === k ? 'true' : 'false'}" class="wm-pill ${filter === k ? 'active' : ''}" data-achf="${k}" data-count="${cnt}" aria-label="${fullTxt}" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${fullTxt}</button>`;
      }).join('');
      const rTitle = rankTitle(rank.title);
      const rNext = rank.nextTitle ? rankTitle(rank.nextTitle) : null;
      const nextHint = rNext
        ? (en
            ? `Need <b>${Math.max(0, rank.nextPts - rank.pts)}</b> Honor Pts for [${rNext}]`
            : `距晋升【${rank.nextTitle}】还差 <b>${Math.max(0, rank.nextPts - rank.pts)}</b> 荣耀点`)
        : `<b style="color:#fde047">${en ? '✦ Max Mythic Commander Rank Achieved!' : '✦ 已登顶最高神话统帅军衔！'}</b>`;
      this.openModal(
        `<div class="modal-title">${icon('trophy', 20)} ${i18nT('ach.title', '生涯成就与名人堂')} (${prog.done}/${prog.total})</div>
         <div class="barracks done" style="flex-direction:column;gap:6px;align-items:stretch;margin-bottom:8px">
           <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
             <span>👑 ${en ? 'Commander Rank: ' : '统帅军衔：'}<b style="color:#fde047;font-size:14.5px">${rTitle}</b> (${en ? 'Honor ' : '荣耀点 '}${rank.pts} · ${nextHint})</span>
             <span style="color:var(--gold);font-size:12px">${en ? 'Completion ' : '全成就达成率 '}<b>${pct}%</b></span>
           </div>
           <div style="height:5px;background:rgba(255,255,255,.1);border-radius:3px;overflow:hidden">
             <div class="ach-prog-fill" style="height:100%;width:${pct}%;background:linear-gradient(90deg,#f59e0b,#fde047,#4ade80)"></div>
           </div>
         </div>
         <div class="stat-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:8px">
           <div class="stat-box"><span>${i18nT('ach.stat.wins', '战役通关 / 最快')}</span><b>${prof.stats.wins}${en ? '' : '次'} / ${prof.stats.bestDay ? (en ? `D${prof.stats.bestDay}` : prof.stats.bestDay + '天') : '—'}</b></div>
           <div class="stat-box"><span>${i18nT('ach.stat.camp', '三部曲剧情')}</span><b style="color:#fde047">${campCleared}/3 ${en ? 'Ch.' : '章'}</b></div>
           <div class="stat-box"><span>${i18nT('ach.stat.arena', '试炼塔纪录')}</span><b class="ach-arena-val" style="color:#4ade80">${arenaRec.bestWave ? (en ? `Wave ${arenaRec.bestWave}` : `第 ${arenaRec.bestWave} 层`) : (en ? 'Unclimbed' : '未登塔')}</b></div>
           <div class="stat-box"><span>${i18nT('ach.stat.combat', '总击杀 / 施法')}</span><b>${prof.stats.totalKills} / ${prof.stats.spellsCast}</b></div>
         </div>
         ${catStripHtml}
         <div class="wm-filters" role="tablist" aria-label="${i18nT('tab.achAria', '生涯成就分类筛选')}" style="margin-bottom:8px">${tabs}</div>
         <div class="ach-grid">${cards}</div>
         ${recHtml}
         <div class="modal-key-hint">${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}</div>
         <div class="modal-btns">
           <button id="btn-copy-career" class="btn-gold btn-sm" type="button" title="${en ? 'Copy Commander Honor Card to clipboard' : '复制生涯统帅荣誉名片与战绩摘要到剪贴板'}">${en ? '📋 Copy Honor Card' : '📋 复制荣誉名片'}</button>
           <button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button>
         </div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      const ccBtn = $('btn-copy-career');
      if (ccBtn) ccBtn.onclick = () => {
        const card = en
          ? [
              `👑 [Heroes of Might & Magic 3D — Commander Honor Card]`,
              `Rank: ${rTitle} (Honor ${rank.pts}) | Achievements: ${prog.done}/${prog.total} (${pct}%)`,
              `Victories: ${prof.stats.wins} (Best: ${prof.stats.bestDay ? `Day ${prof.stats.bestDay}` : '—'}) | Campaign: ${campCleared}/3 Ch.`,
              `Arena Best: ${arenaRec.bestWave ? `Wave ${arenaRec.bestWave}` : 'None'} | Total Kills: ${prof.stats.totalKills} | Spells Cast: ${prof.stats.spellsCast}`,
            ].join('\n')
          : [
              `👑【英雄无敌 3D · 王座纪元 — 统帅生涯荣誉名片】`,
              `军衔：${rank.title}（荣耀点 ${rank.pts}） | Steam 成就：${prog.done}/${prog.total} (${pct}%)`,
              `战役通关：${prof.stats.wins} 次（最快 ${prof.stats.bestDay ? prof.stats.bestDay + ' 天' : '—'}） | 三部曲剧情：${campCleared}/3 章`,
              `无尽试炼塔最高：${arenaRec.bestWave ? `第 ${arenaRec.bestWave} 层` : '未登塔'} | 累计击杀：${prof.stats.totalKills} | 累计施法：${prof.stats.spellsCast}`,
            ].join('\n');
        this.copyTextSafe(card, {
          btn: ccBtn,
          onSuccess: () => {
            playRichSfx('ui_tab');
            if (ccBtn.isConnected) ccBtn.textContent = en ? '✔ Copied Card' : '✔ 已复制名片';
            this.toast(en ? '📋 Copied Commander Honor Card to clipboard!' : '📋 已复制统帅生涯荣誉名片到剪贴板！', 'good');
          },
        });
      };
      this.els.modalBox.querySelectorAll('[data-achf]').forEach(btn => {
        btn.onclick = () => { playRichSfx('ui_tab'); filter = btn.dataset.achf; render(); };
      });
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 玩法指南 ----------
  openHelp() {
    let guideTab = 'all';
    const render = () => {
      const en = getLang() === 'en';
      const stratBox = en
        ? `<div class="panel-box">
             <h3>Four Game Modes &amp; World Strategy</h3>
             <div class="card-stats" style="font-size:12.5px;line-height:1.8">
               • <b>Four Modes</b>: 4 Sandbox Scenarios · 3-Chapter [Age of Thrones Trilogy] · Roguelite [Endless Arena Tower] · 16-Unit [Custom Skirmish] (with <code>SK1:</code> share codes &amp; AI spectator).<br>
               • <b>Towns &amp; Multi-Hero</b>: Press <b>C</b> to build 11 Town structures, recruit 3 lieutenants, and forge artifacts; <b>18 Relics / 6 Legendary Sets</b> swap freely via the Royal Relic Stash.<br>
               • <b>22 Landmarks &amp; Grail</b>: Study 3 Obelisks to unearth the Grail and erect the [Grail Shrine] for Tier-6 <b>Archangels</b>; explore Seer Shrines, Libraries, Lighthouses, Mana Vortexes, and Dragon Utopias!<br>
               • <b>Right-Click Scout &amp; Diplomacy</b>: Right-click any overworld monster, landmark, or relic to inspect enemy strength, diplomacy join odds, and set resonance without spending Move Points.
             </div>
           </div>`
        : `<div class="panel-box">
             <h3>四大游戏模式与大地图战略</h3>
             <div class="card-stats" style="font-size:12.5px;line-height:1.8">
               • <b>四大模式</b>：4 大自由战役剧本 · 3 章节联动《王座纪元三部曲》· 肉鸽【无尽试炼塔】· 全 16 兵种【自定义演武场】（含 <code>SK1:</code> 分享码与 AI 观战）。<br>
               • <b>城建与多英雄</b>：按 <b>C</b> 修筑 11 座核心城镇建筑、招 3 名传奇副将与锻造神器；<b>18 件宝物 / 6 套传奇套装</b>支持全王国共享行囊自由换装。<br>
               • <b>22 大奇观与圣杯</b>：参悟 3 座方尖碑掘出圣杯修建【圣杯神殿】解锁 6 阶<b>圣殿天使</b>；探索先知神龛、启蒙图书馆、星辰灯塔、魔力漩涡与龙之圣殿！<br>
               • <b>右键侦察与外交</b>：大地图右键点击任意敌军/奇观/宝物不耗移动力即时侦察战力、外交归顺率与套装共鸣。
             </div>
           </div>`;
      const combatBox = en
        ? `<div class="panel-box">
             <h3>Hex Tactics &amp; Essential Hotkeys</h3>
             <div class="card-stats" style="font-size:12.5px;line-height:1.8">
               • World Map: <b>WASD/Arrows</b> Pan · <b>Q/E &amp; RMB Drag</b> Orbit · <b>Wheel</b> Zoom · <b>F/Home</b> Focus Hero/Castle · <b>G</b> Resume Route · <b>Ctrl+Z</b> Undo · <b>P</b> Photo Mode<br>
               • Quick Panels: <b>C</b> 3D Town · <b>H</b> Hero · <b>M (1–6)</b> Adv. Magic · <b>T</b> World Atlas · <b>K</b> Kingdom · <b>B</b> Codex · <b>Tab/1–3/N</b> Cycle Hero · <b>Z</b> Rest/Wake · <b>Space</b> End Turn · <b>F9</b> Perf HUD · <b>F1</b> Guide<br>
               • Hex Battle: <b>W</b> Wait · <b>D</b> Defend · <b>S (1–6)</b> Spells · <b>E</b> Hero Ultimate · <b>I/RMB</b> Inspect · <b>T</b> Threat · <b>L</b> Log · <b>V</b> Camera · <b>A</b> Auto · <b>Q</b> Quick Resolve · <b>F</b> Speed · <b>R</b> Retreat · <b>1–3 / ←→</b> Modal Nav<br>
               • Unit Traits: Archangel Celestial Smite + Holy Revival, Marksman Double Shot, Royal Griffin Unlimited Retaliation, Crusader Double Strike, Champion Joust, Black Dragon Magic Immune + Breath!
             </div>
           </div>`
        : `<div class="panel-box">
             <h3>六角棋战术与全套快捷键</h3>
             <div class="card-stats" style="font-size:12.5px;line-height:1.8">
               • 大地图：<b>WASD/方向键</b>平移 · <b>Q/E 与右键拖拽</b>旋转 · <b>滚轮</b>缩放 · <b>F/Home</b> 定位英雄/回城 · <b>G</b> 跨日续行 · <b>Ctrl+Z</b> 撤销 · <b>P</b> 纯净摄影<br>
               • 快捷面板：<b>C</b> 3D主城 · <b>H</b> 英雄 · <b>M (1–6)</b> 冒险法术 · <b>T</b> 世界沙盘 · <b>K</b> 王国 · <b>B</b> 图鉴 · <b>Tab/1–3/N</b> 切英雄 · <b>Z</b> 休整/唤醒 · <b>空格</b>结束回合 · <b>F9</b> 性能监控 · <b>F1</b> 指南<br>
               • 战场：<b>W</b> 等待 · <b>D</b> 防御 · <b>S (1–6)</b> 魔法书 · <b>E</b> 绝技 · <b>I/右键</b> 档案 · <b>T</b> 危险域 · <b>L</b> 日志 · <b>V</b> 视角 · <b>A</b> 自动 · <b>Q</b> 快速演算 · <b>F</b> 变速 · <b>R</b> 撤退 · <b>1–3 / ←→</b> 弹窗导航<br>
               • 兵种特技：圣殿天使天界裁决+圣光复苏、神射手连射、皇家狮鹫无限反击、十字军连斩、骑士冲锋、黑龙魔免+龙息穿透！
             </div>
           </div>`;
      const townPerfBox = en
        ? `<div id="help-town-perf-box" class="panel-box help-town-perf-box">
             <h3>Full-Screen 3D Town Screen &amp; Performance Controls</h3>
             <div class="card-stats" style="font-size:12.5px;line-height:1.8">
               • <b>Enter 3D Town</b>: Press <b>C</b> or double-click any owned Castle to enter the full-bleed 3D Citadel (live biome valley harmonized to Classic / Highland / Skirmish / Ashen / Dread Fortress).<br>
               • <b>3D Camera, Blueprint &amp; Showcase</b>: Click any 3D building to open its panel · Drag to orbit · Wheel to zoom · <b>1–6</b> Camera Presets · <b>O</b> Valley Orbit · <b>B</b> 2D Blueprint toggle · <b>H</b> Pure Showcase · <b>Tab</b> Switch Castles · <b>ESC</b> Cascading Back (Modal → Showcase → Blueprint → Leave).<br>
               • <b>Command Dock &amp; Garrison</b>: <b>R</b> Recruit · <b>A</b> Mage Guild · <b>T</b> Tavern · <b>M</b> Market · <b>G</b> Garrison · Dual 7-Slot Army Bar (Click swap/merge · Double-click move · <b>Shift+Click</b> 50/50 split) · Quick-Hire <b>Shift+Click</b> +1 · <b>⚔ Relics</b> shortcut.<br>
               • <b>Performance &amp; Quality</b>: Press <b>F9</b> anytime to toggle the live FPS / Draw-Call / Tris Perf HUD; open Settings for <b>Auto / High / Medium / Low</b> adaptive quality (Low enables zero-blur Compositor Turbo).
             </div>
           </div>`
        : `<div id="help-town-perf-box" class="panel-box help-town-perf-box">
             <h3>全屏 3D 主城与性能画质操控</h3>
             <div class="card-stats" style="font-size:12.5px;line-height:1.8">
               • <b>进入 3D 主城</b>：按 <b>C</b> 或双击己方城堡直达无边框全屏 3D 王城圣殿（实时联动翡翠/高地/秋原/灰烬/暗影要塞生态谷地）。<br>
               • <b>3D 镜头、蓝图与纯景</b>：直接点击 3D 建筑进入对应面板 · 拖拽环绕 · 滚轮缩放 · <b>1–6</b> 镜头预设 · <b>O</b> 峡谷环绕 · <b>B</b> 切换 2D 蓝图 · <b>H</b> 纯景观赏 · <b>Tab</b> 多城堡秒切 · <b>ESC</b> 逐级返回（浮层 → 纯景 → 蓝图 → 离城）。<br>
               • <b>指令坞与双排驻军</b>：<b>R</b> 招募 · <b>A</b> 魔法塔 · <b>T</b> 酒馆 · <b>M</b> 商行 · <b>G</b> 驻防 · 底部双排 7 格驻军栏（点击互换/合并 · 双击快转 · <b>Shift+点击</b>对半拆分）· 快捷征募 <b>Shift+点击</b>+1 · <b>⚔ 装备</b>一键直达神器。<br>
               • <b>性能监控与画质</b>：随时按 <b>F9</b> 开关实时 FPS / Draw-Call / 面数监控 HUD；在系统设置中可切换 <b>自动 / 高 / 中 / 低</b> 智能画质（低档自动开启零模糊极速直出）。
             </div>
           </div>`;
      const bodyHtml = guideTab === 'strategy'
        ? `<div class="help-single-pane">${stratBox}</div>`
        : guideTab === 'town'
          ? `<div class="help-single-pane">${townPerfBox}</div>`
          : guideTab === 'combat'
            ? `<div class="help-single-pane">${combatBox}</div>`
            : `<div class="hero-sheet-grid">${stratBox}${combatBox}</div><div class="help-town-perf-wrap">${townPerfBox}</div>`;
      const kbdTip = i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签');
      this.openModal(
        `<div class="modal-title">${icon('compass', 20)} ${en ? "Field Guide · Age of Thrones Collector's Edition" : '征战指南 · 王座纪元典藏版'}</div>
         <div class="tab-bar" role="tablist" aria-label="${i18nT('tab.helpAria', '征战指南章节页签')}">
           <button type="button" role="tab" aria-selected="${guideTab === 'all' ? 'true' : 'false'}" class="tab-btn ${guideTab === 'all' ? 'active' : ''}" data-help-tab="all" title="${kbdTip}">${i18nT('help.tab.all', '✦ 全景总览')}</button>
           <button type="button" role="tab" aria-selected="${guideTab === 'strategy' ? 'true' : 'false'}" class="tab-btn ${guideTab === 'strategy' ? 'active' : ''}" data-help-tab="strategy" title="${kbdTip}">${i18nT('help.tab.strategy', '🏰 模式与大地图')}</button>
           <button type="button" role="tab" aria-selected="${guideTab === 'town' ? 'true' : 'false'}" class="tab-btn ${guideTab === 'town' ? 'active' : ''}" data-help-tab="town" title="${kbdTip}">${i18nT('help.tab.town', '🏛 3D主城与性能')}</button>
           <button type="button" role="tab" aria-selected="${guideTab === 'combat' ? 'true' : 'false'}" class="tab-btn ${guideTab === 'combat' ? 'active' : ''}" data-help-tab="combat" title="${kbdTip}">${i18nT('help.tab.combat', '⚔ 战术与快捷键')}</button>
         </div>
         ${bodyHtml}
         <div class="modal-key-hint">${kbdTip}</div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${en ? 'Start Conquering!' : '开始征服！'}</button></div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      this.els.modalBox.querySelectorAll('[data-help-tab]').forEach(btn => {
        btn.onclick = () => { guideTab = btn.dataset.helpTab || 'all'; playRichSfx('parchment'); render(); };
      });
      this._modalRerender = render;
    };
    render();
  }

  _bindMandatoryChoiceEsc(firstCardSelector, maxChoices = 3) {
    this._lastMandatoryEscToastAt = -Infinity;
    const n = Math.max(1, Number(maxChoices) || 3);
    const onEsc = () => {
      this._modalOnEsc = onEsc; // defensive re-arm so 2nd ESC never falls through
      const first = this.els?.modalBox?.querySelector?.(firstCardSelector);
      try { first?.focus?.({ preventScroll: true }); } catch (e) {}
      try { playRichSfx('ui_tab'); } catch (e) {}
      const now = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
      if (now - this._lastMandatoryEscToastAt > 650) {
        this._lastMandatoryEscToastAt = now;
        const msg = n === 1
          ? (getLang() === 'en' ? 'Choose an option first (press 1)' : '请先择定一项（按 1）')
          : n !== 3
            ? i18nT('choice.mustPickRange', '请先择定一项（按 1–{n}）').replace('{n}', String(n))
            : i18nT('modal.mustPickChoice', '请择定一项奖励（按 1/2/3）');
        this.toast?.(msg, 'warn');
      }
      return false;
    };
    this._modalOnEsc = onEsc;
  }

  // ---------- 王国破晓奇遇与抉择事件弹窗 ----------
  openKingdomEvent(ev, state, onPick) {
    if (!hasPickableEventChoice(ev, state)) return false;
    this.hideTooltip();
    const lang = getLang();
    const en = lang === 'en';
    const evInfo = kingdomEventInfo(ev);
    const cards = ev.choices.map((ch, idx) => {
      const p = getEventChoicePreview(ev, ch, state, lang);
      const ok = p.canPick;
      const lockAttr = ok ? '' : ` data-ev-lock-reason="${escHtmlUi(p.disabledReason)}"`;
      if (p.mapped) {
        const tail = ok ? p.cost : p.disabledReason;
        const cardAria = `${idx + 1}. ${p.action} — ${p.gain} · ${tail}`;
        const footHtml = ok
          ? `<div class="ev-cost-line ${p.isFree ? 'is-free' : 'is-cost'}">${escHtmlUi(p.cost)}</div>`
          : `<div class="ev-lock-line">${escHtmlUi(p.disabledReason)}</div>`;
        return `<div class="skill-card choice-card ev-choice-card ${ok ? '' : 'disabled'}" role="tab" tabindex="${ok ? '0' : '-1'}" aria-disabled="${ok ? 'false' : 'true'}" aria-label="${escHtmlUi(cardAria)}" data-ev-idx="${idx}"${lockAttr}>
          <div class="skill-name"><kbd class="sp-key">${idx + 1}</kbd><span class="ev-action-txt">${escHtmlUi(p.action)}</span></div>
          <div class="ev-gain-line">${escHtmlUi(p.gain)}</div>
          ${footHtml}
        </div>`;
      }
      const ci = evInfo.choices?.[idx] || {};
      const lbl = ci.label || ch.label || '';
      const costTxt = ci.costText || ch.costText || (en ? '✦ Free Choice' : '✦ 免费抉择');
      const descTxt = ci.desc || ch.desc || ch.hint || '';
      const cardAria = `${idx + 1}. ${lbl} — ${ok ? costTxt : p.disabledReason}`;
      return `<div class="skill-card choice-card ev-choice-card ${ok ? '' : 'disabled'}" role="tab" tabindex="${ok ? '0' : '-1'}" aria-disabled="${ok ? 'false' : 'true'}" aria-label="${escHtmlUi(cardAria)}" data-ev-idx="${idx}"${lockAttr}>
        <div class="skill-name"><kbd class="sp-key">${idx + 1}</kbd>${escHtmlUi(lbl)}</div>
        <div class="choice-reward-pill is-gold">${escHtmlUi(costTxt)}</div>
        <div class="skill-desc">${escHtmlUi(descTxt)}</div>
      </div>`;
    }).join('');
    const evHead = ev.chapter
      ? evInfo.title
      : `${en ? 'Dawn Event' : '破晓奇遇'} · ${evInfo.title}`;
    this.openModal(
      `<div class="choice-crest-head">
         <div class="choice-crest-orb">${icon(ev.icon || 'crown', 24)}</div>
         <div class="modal-title ev-modal-title">${escHtmlUi(evHead)}</div>
         <div class="modal-res ev-story-line">${escHtmlUi(evInfo.desc)}</div>
       </div>
       <div class="skill-cards ev-choice-grid" role="tablist" data-kbd-mode="focus" aria-label="${escHtmlUi(i18nT('tab.eventChoiceAria', '王国事件抉择'))}">${cards}</div>
       <div class="modal-key-hint">${escHtmlUi(formatChoiceKeyHint(ev.choices.length, lang))}</div>`
    );
    let picked = false;
    this._bindMandatoryChoiceEsc('.skill-card:not(.disabled)', ev.choices.length);
    this.els.modalBox?.querySelectorAll?.('[data-ev-idx]')?.forEach(el => {
      el.onclick = () => {
        if (picked) return;
        const idx = Number(el.dataset.evIdx);
        const ch = ev.choices[idx];
        if (ch && (!ch.canPick || ch.canPick(state))) {
          picked = true;
          playRichSfx('ui_tab');
          this.closeModal();
          onPick(ch, idx);
        }
      };
    });
    this._modalRerender = () => this.openKingdomEvent(ev, state, onPick);
    return true;
  }

  // ---------- 宝箱二选一（经典 H3 金币 vs 经验，支持升级预览） ----------
  openChestChoice(goldAmt, xpAmt, onPick, xpPreview = null) {
    const en = getLang() === 'en';
    const recPick = (xpPreview?.recPick === 'xp' || xpPreview?.recPick === 'gold') ? xpPreview.recPick : null;
    const recBadgeHtml = `<span class="choice-rec-badge">${escHtmlUi(i18nT('choice.recBadge', '★ 推荐'))}</span>`;
    let lvPill = '';
    let lvText = '';
    if (xpPreview && Number(xpPreview.toLv) > Number(xpPreview.fromLv)) {
      const spGain = Math.max(0, Number(xpPreview.spGain) || 0);
      lvText = en
        ? `Lv.${xpPreview.fromLv} → Lv.${xpPreview.toLv} (+${spGain} Skill Pt${spGain === 1 ? '' : 's'})`
        : i18nT('chest.levelUp', 'Lv.{from} → Lv.{to} (+{sp} 技能点)')
            .replace('{from}', String(xpPreview.fromLv))
            .replace('{to}', String(xpPreview.toLv))
            .replace('{sp}', String(spGain));
      lvPill = `<div class="choice-levelup-pill">${escHtmlUi(lvText)}</div>`;
    }
    const xpAria = en
      ? `Study Tactics: +${xpAmt} EXP${lvText ? ` (${lvText})` : ''}`
      : `研读兵书：+${xpAmt} 经验${lvText ? `（${lvText}）` : ''}`;
    this.openModal(
      `<div class="choice-crest-head">
         <div class="choice-crest-orb">${icon('gold', 24)}</div>
         <div class="modal-title" style="margin-bottom:3px">${en ? 'Ancient Treasure Chest' : '发现古代宝箱'}</div>
         <div class="modal-res" style="margin:0">${en ? 'Inside lie royal gold and lost tactical scrolls — choose one reward:' : '箱内藏有丰厚财宝与失传兵法残卷，请选择一项：'}</div>
       </div>
       <div class="skill-cards" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.chestAria', '古代宝箱奖励选择')}">
         <div class="skill-card choice-card is-gold${recPick === 'gold' ? ' is-rec-choice' : ''}" id="chest-gold" role="tab" tabindex="0" data-choice-num="1" aria-label="${en ? `Fill Treasury: +${goldAmt} Gold` : `充盈国库：+${goldAmt} 金币`}">
           ${recPick === 'gold' ? recBadgeHtml : ''}
           <div class="choice-card-orb is-gold">${icon('gold', 22)}</div>
           <div class="skill-name"><kbd class="sp-key">1</kbd>${en ? 'Fill Treasury' : '充盈国库'}</div>
           <div class="choice-reward-pill is-gold">${icon('gold', 13)} +${goldAmt} ${en ? 'Gold' : '金币'}</div>
           <div class="skill-desc">${en ? `Immediately gain <b>+${goldAmt}</b> Gold for castle construction & recruitment` : `立即获得 <b>+${goldAmt}</b> 金币用于城镇建设与招募精兵`}</div>
         </div>
         <div class="skill-card choice-card is-xp${recPick === 'xp' ? ' is-rec-choice' : ''}" id="chest-xp" role="tab" tabindex="0" data-choice-num="2" aria-label="${escHtmlUi(xpAria)}">
           ${recPick === 'xp' ? recBadgeHtml : ''}
           <div class="choice-card-orb is-xp">${icon('star', 22)}</div>
           <div class="skill-name"><kbd class="sp-key">2</kbd>${en ? 'Study Tactics' : '研读兵书'}</div>
           <div class="choice-reward-pill is-xp">${icon('star', 13)} +${xpAmt} EXP</div>
           ${lvPill}
           <div class="skill-desc">${en ? `Immediately gain <b>+${xpAmt}</b> Hero EXP to level up and earn skills faster` : `立即获得 <b>+${xpAmt}</b> 英雄经验，加快升级获取技能点`}</div>
         </div>
       </div>`
    );
    this._bindMandatoryChoiceEsc('#chest-gold, #chest-xp');
    $('chest-gold').onclick = () => { playUiSfx('choice_pick'); this.closeModal(); onPick('gold'); };
    $('chest-xp').onclick = () => { playUiSfx('choice_pick'); this.closeModal(); onPick('xp'); };
    this._modalRerender = () => this.openChestChoice(goldAmt, xpAmt, onPick, xpPreview);
  }

  // ---------- 角斗场二选一（永久 +2 攻 vs +2 防） ----------
  openArenaChoice(onPick) {
    const en = getLang() === 'en';
    this.openModal(
      `<div class="choice-crest-head">
         <div class="choice-crest-orb">${icon('sword', 24)}</div>
         <div class="modal-title" style="margin-bottom:3px">${en ? 'Royal Arena' : '皇家角斗场'}</div>
         <div class="modal-res" style="margin:0">${en ? 'A veteran instructor offers to train you in one permanent martial discipline:' : '资深教官愿为你传授一项永久战技：'}</div>
       </div>
       <div class="skill-cards" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.arenaChoiceAria', '皇家角斗场训练选择')}">
         <div class="skill-card choice-card is-crimson" id="arena-atk" role="tab" tabindex="0" data-choice-num="1" aria-label="${en ? 'Fierce Offense: Permanent ATK +2' : '凌厉攻势：永久攻击 +2'}">
           <div class="choice-card-orb is-crimson">${icon('sword', 22)}</div>
           <div class="skill-name"><kbd class="sp-key">1</kbd>${en ? 'Fierce Offense' : '凌厉攻势'}</div>
           <div class="choice-reward-pill is-crimson">${icon('sword', 13)} ${en ? 'Permanent ATK +2' : '永久攻击 +2'}</div>
           <div class="skill-desc">${en ? 'Current hero permanently gains <b>Attack +2</b>' : '当前英雄永久 <b>攻击 +2</b>'}</div>
         </div>
         <div class="skill-card choice-card is-sky" id="arena-def" role="tab" tabindex="0" data-choice-num="2" aria-label="${en ? 'Iron Bulwark: Permanent DEF +2' : '磐石铁壁：永久防御 +2'}">
           <div class="choice-card-orb is-sky">${icon('shield', 22)}</div>
           <div class="skill-name"><kbd class="sp-key">2</kbd>${en ? 'Iron Bulwark' : '磐石铁壁'}</div>
           <div class="choice-reward-pill is-sky">${icon('shield', 13)} ${en ? 'Permanent DEF +2' : '永久防御 +2'}</div>
           <div class="skill-desc">${en ? 'Current hero permanently gains <b>Defense +2</b>' : '当前英雄永久 <b>防御 +2</b>'}</div>
         </div>
       </div>`
    );
    this._bindMandatoryChoiceEsc('#arena-atk, #arena-def');
    $('arena-atk').onclick = () => { playUiSfx('choice_pick'); this.closeModal(); onPick('atk'); };
    $('arena-def').onclick = () => { playUiSfx('choice_pick'); this.closeModal(); onPick('def'); };
    this._modalRerender = () => this.openArenaChoice(onPick);
  }

  // ---------- 经典 H3 第 18 大地标【先知任务神龛】动态王国悬赏弹窗 ----------
  openSeerHut(obj, state, onClaim) {
    const en = getLang() === 'en';
    const qk = obj.data.questKind || 'slay_foes';
    const meta = {
      slay_foes: {
        title: en ? 'Banish Shadows · Combat Bounty' : '驱逐暗影 · 战功悬赏',
        req: en ? 'Slay at least 30 enemy troops in battle' : '累计在战场击杀至少 30 名敌军士兵',
        cur: state.totalKills || 0, target: 30,
        reward: en ? '1,800 Gold + 12 Halberdiers (or 12 Pikemen if base Barracks)' : '1800 金币 + 精锐枪兵 ×12（若未升兵营则为枪兵 ×12）',
      },
      level_hero: {
        title: en ? 'Commander Trial · Level Bounty' : '统帅历练 · 进阶悬赏',
        req: en ? 'Train your current hero to Lv.3 or higher' : '将当前英雄等级历练至 Lv.3 及以上',
        cur: state.hero?.level || 1, target: 3,
        reward: en ? '1 Random Rare/Epic Relic + 500 EXP!' : '随机 1 件稀有/史诗传奇神器 + 500 经验！',
      },
      claim_mines: {
        title: en ? 'Revive the Mines · Industry Bounty' : '复兴矿脉 · 建设悬赏',
        req: en ? 'Capture any 2 resource mines (Sawmill / Ore Pit / Gold Mine)' : '占领全岛任意 2 座资源矿场（伐木场 / 矿石场 / 金矿）',
        cur: (state.mines?.sawmill || 0) + (state.mines?.ore || 0) + (state.mines?.gold || 0), target: 2,
        reward: en ? '1,500 Gold + 12 Wood + 12 Ore!' : '1500 金币 + 木材 +12 + 矿石 +12！',
      },
    }[qk] || { title: en ? 'Seer Quest' : '先知委托', req: en ? 'Complete the trial' : '完成任务', cur: 0, target: 1, reward: en ? 'Rich Reward' : '丰厚奖励' };
    const ready = meta.cur >= meta.target;
    const pct = Math.min(100, Math.round((meta.cur / Math.max(1, meta.target)) * 100));
    const statusPillHtml = ready
      ? `<span class="seer-status-pill is-ready">${i18nT('seer.statusReady', '✔ 已达标 · 可立即领奖')}</span>`
      : `<span class="seer-status-pill is-progress">${i18nT('seer.statusActive', '进行中 · {cur}/{tgt}').replace('{cur}', String(Math.min(meta.cur, meta.target))).replace('{tgt}', String(meta.target))}</span>`;
    this.openModal(
      `<div class="choice-crest-head">
         <div class="choice-crest-orb is-xp">${icon('star', 24)}</div>
         <div class="modal-title" style="margin-bottom:2px">${en ? 'Seer’s Shrine' : '先知任务神龛'} · ${meta.title}</div>
       </div>
       <div class="panel-box" style="margin-bottom:10px">
         <div class="seer-status-row">
           <span style="font-size:12px;color:var(--text-dim);font-weight:700">${en ? 'Royal Oracle Commission' : '先知神谕委任'}</span>
           ${statusPillHtml}
         </div>
         <blockquote class="tavern-rumor-text" style="margin:0 0 8px;color:var(--text-hi)">${en ? '“Young commander, the stars guided you here. Fulfill this trial of the realm, and my ancient treasure is yours!”' : '“年轻的统帅，星辰指引你来到此地。若能完成这桩王国试炼，老朽愿将尘封的秘宝相赠！”'}</blockquote>
         <div style="margin-top:6px;font-size:12.5px;color:var(--gold)">✦ ${en ? 'Quest Goal: ' : '悬赏要求：'}<b>${meta.req}</b></div>
         <div style="margin-top:8px">
           <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px">
             <span>${en ? 'Current Progress' : '当前完成进度'}</span><b class="seer-prog-val ${ready ? 'is-ready' : ''}" style="color:${ready ? '#4ade80' : '#fde047'}">${Math.min(meta.cur, meta.target)} / ${meta.target} (${pct}%)</b>
           </div>
           <div style="height:7px;background:rgba(0,0,0,.55);border-radius:4px;overflow:hidden;border:1px solid rgba(118,92,41,.4)">
             <div class="seer-prog-fill ${ready ? 'is-ready' : ''}" style="height:100%;width:${pct}%;background:${ready ? 'linear-gradient(90deg,#22c55e,#86efac)' : 'linear-gradient(90deg,#b8882a,#ffd76b)'}"></div>
           </div>
         </div>
       </div>
       <div class="barracks done" style="margin-bottom:10px">
         <span>🎁 <b>${en ? 'Seer Reward' : '先知赏赐'}</b>${en ? ': ' : '：'}${meta.reward}</span>
       </div>
       <div class="modal-btns">
         ${ready ? `<button type="button" id="seer-claim" class="btn-gold btn-primary" aria-label="${en ? 'Claim Seer Reward' : '领取先知赏赐'}">${en ? '✦ Claim Seer Reward' : '✦ 领取先知赏赐'}</button>` : `<button type="button" id="seer-accept" class="btn-gold btn-primary" aria-label="${en ? 'Accept Seer Quest and Continue' : '铭记委托并继续征程'}">${en ? '✔ Accept Quest & Continue' : '✔ 铭记委托并继续征程'}</button>`}
         <button type="button" id="btn-close-modal" class="btn-gold" aria-label="${en ? 'Leave Seer Shrine' : '离开先知神龛'}">${en ? 'Leave Shrine' : '离开神龛'}</button>
       </div>`
    );
    const cl = $('seer-claim');
    if (cl) cl.onclick = () => { this.closeModal(); onClaim?.(); };
    const ac = $('seer-accept');
    if (ac) ac.onclick = () => { this.closeModal(); this.toast(en ? '📜 Seer Quest pinned to Campaign Goals!' : '📜 已将先知委托记入右上角战役目标！', 'good'); };
    $('btn-close-modal').onclick = () => this.closeModal();
    this._modalRerender = () => this.openSeerHut(obj, state, onClaim);
  }

  openDragonUtopiaConfirm(onEnter) {
    const en = getLang() === 'en';
    this.openModal(
      `<div class="modal-title">${icon('dragon', 20)} ${en ? 'Ancient Dragon Utopia · Mythic Vault' : '上古龙之圣殿 · 传说级秘境'}</div>
       <div class="modal-res" style="color:#fca5a5">${en ? 'Warning: Ancient Black Dragons, Royal Griffins & Wraiths guard this vault — deadly peril, mythic treasure!' : '警告：圣殿深处蛰伏着【远古黑龙 + 皇家狮鹫 + 幽灵】守卫军团，凶险异常，却藏有全大陆最丰厚的龙族重宝！'}</div>
       <div class="skill-cards" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.utopiaAria', '龙之圣殿行动抉择')}">
         <div class="skill-card choice-card" id="utopia-enter" role="tab" tabindex="0" data-choice-num="1" style="border-color:rgba(245,158,11,.6)">
           <div class="skill-name"><kbd class="sp-key">1</kbd>${icon('sword', 18)} ${en ? 'Assault Dragon Utopia' : '强袭上古龙之圣殿'}</div>
           <div class="skill-desc">${en ? 'Defeat the ancient dragons for <b>5,000 Gold</b> + <b>2 Epic/Legendary Relics</b> + <b>800 EXP</b>!' : '击溃守殿古龙必得 <b>5000 金币</b> + <b>2 件史诗/传说神器</b> + <b>800 经验</b>！'}</div>
         </div>
         <div class="skill-card choice-card" id="utopia-leave" role="tab" tabindex="0" data-choice-num="2">
           <div class="skill-name"><kbd class="sp-key">2</kbd>${icon('move', 18)} ${en ? 'Retreat for Now' : '暂且避其锋芒'}</div>
           <div class="skill-desc">${en ? 'Rally stronger elites and healing/shield magic before returning' : '先集结高阶精锐军团与治疗/防御法术后再来挑战'}</div>
         </div>
       </div>`
    );
    $('utopia-enter').onclick = () => { this.closeModal(); onEnter?.(); };
    $('utopia-leave').onclick = () => this.closeModal();
    this._modalRerender = () => this.openDragonUtopiaConfirm(onEnter);
  }

  // ---------- 远古失落宝库探险确认弹窗 ----------
  openVaultConfirm(onEnter) {
    const en = getLang() === 'en';
    this.openModal(
      `<div class="modal-title">${icon('trophy', 20)} ${en ? 'Ancient Lost Vault' : '远古失落宝库'}</div>
       <div class="modal-res">${en ? 'Formidable undead & orc guardians slumber within (Wraiths + Skeletons + Orcs), guarding priceless relics!' : '地宫内沉睡着强大的亡灵守护军团（幽灵 + 骷髅兵 + 兽人重卫），但深处藏有惊世重宝！'}</div>
       <div class="skill-cards" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.vaultAria', '远古宝库行动抉择')}">
         <div class="skill-card choice-card" id="vault-enter" role="tab" tabindex="0" data-choice-num="1">
           <div class="skill-name"><kbd class="sp-key">1</kbd>${icon('sword', 18)} ${en ? 'Storm the Vault' : '挥师强攻宝库'}</div>
           <div class="skill-desc">${en ? 'Defeat the guardians for <b>2,500 Gold</b> + <b>1 Epic/Legendary Relic</b>!' : '击溃守卫必得 <b>2500 金币</b> + <b>1 件史诗/传说传奇神器</b>！'}</div>
         </div>
         <div class="skill-card choice-card" id="vault-leave" role="tab" tabindex="0" data-choice-num="2">
           <div class="skill-name"><kbd class="sp-key">2</kbd>${icon('move', 18)} ${en ? 'Withdraw for Now' : '暂且撤离'}</div>
           <div class="skill-desc">${en ? 'Return when your legion is stronger' : '待军团兵强马壮后再来开启地宫'}</div>
         </div>
       </div>`
    );
    $('vault-enter').onclick = () => { this.closeModal(); onEnter(); };
    $('vault-leave').onclick = () => this.closeModal();
    this._modalRerender = () => this.openVaultConfirm(onEnter);
  }

  // ---------- 帝国魔法学院（经典 H3 4 门精选课程付费进修，每英雄限修 1 门） ----------
  openUniversity(obj, state, onLearn) {
    const en = getLang() === 'en';
    const h = state.hero;
    const courses = (obj.data.courses && obj.data.courses.length) ? obj.data.courses : ['offense', 'armorer', 'sorcery', 'logistics'];
    const fee = 1500;
    const cards = courses.map(rawSk => {
      const sk = normalizeSkillKey(rawSk);
      const def = SKILLS[sk];
      if (!def) return '';
      const meta = SKILL_META[sk] || {};
      const cur = h.skills?.[sk] || 0;
      const maxed = cur >= def.max;
      const goldDef = Math.max(0, fee - (state.res.gold || 0));
      const canPay = goldDef === 0;
      const nextLv = cur + 1;
      const sNm = skillName(sk, def.name);
      const sDesc = skillDesc(sk, def.desc);
      const pTitle = skillPerkTitle(sk, meta.perkTitle || '');
      const pDesc = skillPerkDesc(sk, meta.perkDesc || '');
      const perkTip = nextLv >= def.max && pTitle
        ? `<div class="card-trait">★ ${en ? `Unlocks Master Perk [${pTitle}]: ${pDesc}` : `满级解锁宗师特技【${pTitle}】：${pDesc}`}</div>`
        : '';
      const statusBadge = maxed
        ? `<span class="castle-stock-pill is-ready">${en ? 'Mastered' : '已满级'}</span>`
        : canPay
          ? `<span class="castle-stock-pill is-ready">${en ? `Lv.${cur} → Lv.${nextLv}` : `升至 Lv.${nextLv}`}</span>`
          : `<span class="castle-stock-pill is-short">${i18nT('tavern.needGold', '还差 {n} 金').replace('{n}', String(goldDef))}</span>`;
      return `<div class="card ${maxed ? 'card-built' : (canPay ? '' : 'is-unaffordable')}">
        <div>
          <div class="card-title">${icon(meta.icon || 'star', 16)} ${sNm} <small>Lv.${cur}/${def.max}</small> ${statusBadge}</div>
          <div class="card-stats">${sDesc}</div>
          ${perkTip}
        </div>
        <div>
          <div class="castle-cost-pills"><span class="castle-cost-pill ${canPay ? 'is-afford' : 'is-short'}">${icon('gold', 12)} <b>${fee}</b> ${resName('gold', '金币')}</span></div>
          <div class="card-btns">
            <button type="button" data-univ="${sk}" class="${!maxed && canPay ? 'btn-primary' : ''}" ${maxed || !canPay ? 'disabled' : ''} aria-label="${maxed ? (en ? `${sNm} already mastered` : `${sNm}已满级`) : canPay ? (en ? `Train ${sNm} to Lv.${nextLv} for ${fee} Gold` : `花费 ${fee} 金进修${sNm}至 Lv.${nextLv}`) : (en ? `Need ${goldDef} more Gold for ${sNm}` : `还差 ${goldDef} 金以进修${sNm}`)}">${maxed ? (en ? 'Mastered' : '已登峰造极') : canPay ? (en ? `Train to Lv.${nextLv}` : `进修至 Lv.${nextLv}`) : (en ? 'Not Enough Gold' : '金币不足')}</button>
          </div>
        </div>
      </div>`;
    }).join('');
    this.openModal(
      `<div class="modal-title">${icon('book', 20)} ${en ? 'Imperial University · Royal Studies' : '帝国魔法学院 · 皇家进修课程'}</div>
       <div class="modal-res">${en ? `Treasury <b>${state.res.gold}</b> Gold · <b>${heroShortName(h)}</b> may train 1 skill (once per hero)` : `国库金币 <b>${state.res.gold}</b> · <b>${(h.name || '英雄').split(' · ')[0]}</b> 可自选 1 门课程直接深造（每名英雄限修一次）`}</div>
       <div class="cards-wide">${cards}</div>
       <div class="modal-btns"><button type="button" id="btn-close-univ" class="btn-gold">${en ? 'Leave' : '暂不进修'}</button></div>`
    );
    $('btn-close-univ').onclick = () => this.closeModal();
    this.els.modalBox.querySelectorAll('[data-univ]').forEach(btn => {
      btn.onclick = () => {
        if (onLearn?.(btn.dataset.univ, fee)) this.closeModal();
      };
    });
    this._modalRerender = () => this.openUniversity(obj, state, onLearn);
  }

  // ---------- 暗影佣兵营地（雇佣中立异族部队：恶狼 / 兽人 / 幽灵） ----------
  openMercenaryCamp(obj, state, onChange) {
    const stock = obj.data.mercStock || (obj.data.mercStock = { wolf: 8, orc: 6, ghost: 4 });
    const render = () => {
      const en = getLang() === 'en';
      const hasStables = !!state.buildings?.stables_town;
      const validEvictKeys = new Set();
      const cards = MERCENARY_POOL.map(m => {
        const t = UNITS[m.type];
        const uDisp = unitName(m.type, t.name);
        const avail = Math.max(0, Number(stock[m.type]) || 0);
        const safeGold = Math.max(0, Number(state.res.gold) || 0);
        const afford = Math.min(avail, Math.floor(safeGold / m.gold));
        const traits = (UNIT_TRAITS[m.type] || []).map(tr => traitName(tr.id, tr.name)).join(' · ');
        const owned = state.hero.army.find(a => a.type === m.type);
        const isFull = !owned && state.hero.army.length >= 7;
        const evictInfo = (isFull && afford >= 1) ? findEvictableWeakStack(state.hero.army, { type: m.type, count: afford }) : null;
        let evictBtnHtml = '';
        if (evictInfo) {
          const evKey = `merc:${m.type}:${evictInfo.idx}:${evictInfo.stack.type}:${evictInfo.stack.count}`;
          validEvictKeys.add(evKey);
          const isConfirm = !hasStables && this._evictConfirmKey === evKey;
          const weakDisp = unitName(evictInfo.stack.type, UNITS[evictInfo.stack.type]?.name || evictInfo.stack.type);
          const evLbl = isConfirm
            ? i18nT('army.btn.confirmReplace', '确认替换?')
            : i18nT('army.btn.evictHire', '⇄ 腾退【{weak}×{m}】招募')
                .replace('{weak}', weakDisp)
                .replace('{m}', String(evictInfo.stack.count));
          const evTip = hasStables
            ? i18nT('army.btn.evictHireGarrisonTip', '皇家马厩：将【{weak}×{m}】无损寄驻城堡驻军并立即招募新兵')
                .replace('{weak}', weakDisp)
                .replace('{m}', String(evictInfo.stack.count))
            : i18nT('army.btn.evictHireDismissTip', '再次点击确认遣散【{weak}×{m}】并招募新兵')
                .replace('{weak}', weakDisp)
                .replace('{m}', String(evictInfo.stack.count));
          evictBtnHtml = `<button type="button" class="btn-gold btn-sm${isConfirm ? ' is-confirm-danger' : ''}" data-merc-evict="${m.type}" title="${escHtmlUi(evTip)}" aria-label="${escHtmlUi(evTip)}">${evLbl}</button>`;
        }
        return `<div class="card">
          <div>
            <div class="card-title">${unitBadge(m.type, 18)}${uDisp} <small>${en ? `Stock ${avail}` : `余 ${avail}`}</small></div>
            <div class="card-stats">${en ? `ATK ${t.atk} DEF ${t.def} · DMG ${t.dmg[0]}-${t.dmg[1]} · HP ${t.hp} SPD ${t.spd}${t.fly ? ' · Flying' : ''}` : `攻${t.atk} 防${t.def} · 伤${t.dmg[0]}-${t.dmg[1]} · 血${t.hp} 速${t.spd}${t.fly ? ' · 飞行' : ''}`}</div>
            ${traits ? `<div class="card-trait">✦ ${traits}</div>` : ''}
          </div>
          <div>
            <div class="card-cost">${en ? `${m.gold} Gold / unit` : `纯金币 ${m.gold} / 名`}</div>
            <div class="card-btns">
              <button type="button" data-merc="${m.type}" data-n="1" ${afford >= 1 && !isFull ? '' : 'disabled'}>${en ? 'Hire 1' : '雇佣 1'}</button>
              <button type="button" data-merc="${m.type}" data-n="all" ${afford >= 1 && !isFull ? '' : 'disabled'}>${en ? `Hire All (${afford})` : `全部雇佣 (${afford})`}</button>
              ${evictBtnHtml}
            </div>
          </div>
        </div>`;
      }).join('');
      if (this._evictConfirmKey && (hasStables || !validEvictKeys.has(this._evictConfirmKey))) {
        clearTimeout(this._evictConfirmTimer);
        this._evictConfirmTimer = null;
        this._evictConfirmKey = null;
      }
      this.openModal(
        `<div class="modal-title">${icon('skull', 20)} ${en ? 'Shadow Mercenary Camp' : '暗影佣兵营地'}</div>
         <div class="modal-res">${en ? `Treasury <b>${state.res.gold}</b> Gold · Hire fierce neutral mercenaries for pure Gold!` : `国库金币 <b>${state.res.gold}</b> · 无需木矿，以重金招募凶猛中立异族佣兵！`}</div>
         <div class="cards-wide">${cards}</div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${en ? 'Leave Camp' : '离开营地'}</button></div>`
      );
      $('btn-close-modal').onclick = () => { this.closeModal(); onChange(); };
      this.els.modalBox.querySelectorAll('[data-merc]').forEach(btn => {
        btn.onclick = () => {
          const type = btn.dataset.merc;
          const def = MERCENARY_POOL.find(x => x.type === type);
          const avail = Math.max(0, Number(stock[type]) || 0);
          const safeGold = Math.max(0, Number(state.res.gold) || 0);
          const maxN = Math.min(avail, Math.floor(safeGold / def.gold));
          const n = btn.dataset.n === 'all' ? maxN : Math.min(1, maxN);
          if (n <= 0 || def.gold * n > safeGold) return;
          const owned = state.hero.army.find(a => a.type === type);
          const enMc = getLang() === 'en';
          if (!owned && state.hero.army.length >= 7) { this.toast(enMc ? 'Army slots full (max 7 stacks).' : '部队栏位已满（上限 7 队）', 'warn'); return; }
          state.res.gold = Math.max(0, safeGold - def.gold * n);
          stock[type] -= n;
          if (owned) owned.count += n;
          else state.hero.army.push({ type, count: n });
          playUiSfx('recruit');
          this.toast(enMc ? `Hired Mercenaries: ${unitName(type, UNITS[type].name)} ×${n} joined your army!` : `雇佣中立佣兵：${UNITS[type].name} x${n} 加入军团！`, 'good');
          onChange();
          render();
        };
      });
      this.els.modalBox.querySelectorAll('[data-merc-evict]').forEach(btn => {
        btn.onclick = () => {
          const type = btn.dataset.mercEvict;
          const def = MERCENARY_POOL.find(x => x.type === type);
          if (!def) return;
          const avail = Math.max(0, Number(stock[type]) || 0);
          const safeGold = Math.max(0, Number(state.res.gold) || 0);
          const maxN = Math.min(avail, Math.floor(safeGold / def.gold));
          if (maxN < 1 || def.gold * maxN > safeGold) return;
          const owned = state.hero.army.find(a => a.type === type);
          const enMc = getLang() === 'en';
          if (owned || state.hero.army.length < 7) {
            state.res.gold = Math.max(0, safeGold - def.gold * maxN);
            stock[type] -= maxN;
            if (owned) owned.count += maxN;
            else state.hero.army.push({ type, count: maxN });
            playUiSfx('recruit');
            this.toast(enMc ? `Hired Mercenaries: ${unitName(type, UNITS[type].name)} ×${maxN} joined your army!` : `雇佣中立佣兵：${UNITS[type].name} x${maxN} 加入军团！`, 'good');
            onChange();
            render();
            return;
          }
          const evict = findEvictableWeakStack(state.hero.army, { type, count: maxN });
          if (!evict) { this.toast(enMc ? 'Army slots full (max 7 stacks).' : '部队栏位已满（上限 7 队）', 'warn'); return; }
          const evKey = `merc:${type}:${evict.idx}:${evict.stack.type}:${evict.stack.count}`;
          const newDisp = unitName(type, UNITS[type].name);
          const weakDisp = unitName(evict.stack.type, UNITS[evict.stack.type]?.name || evict.stack.type);
          if (state.buildings?.stables_town) {
            const [weak] = state.hero.army.splice(evict.idx, 1);
            addStackToGarrison(state, weak);
            state.res.gold = Math.max(0, safeGold - def.gold * maxN);
            stock[type] -= maxN;
            state.hero.army.push({ type, count: maxN });
            playUiSfx('recruit');
            this.toast(
              i18nT('castle.toast.evictRecruit', '⚔ 招募 {new}×{n}（残兵【{old}×{m}】已转城防驻军）')
                .replace('{new}', newDisp)
                .replace('{n}', String(maxN))
                .replace('{old}', weakDisp)
                .replace('{m}', String(weak.count)),
              'good'
            );
            onChange();
            render();
            return;
          }
          if (this._evictConfirmKey !== evKey) {
            clearTimeout(this._evictConfirmTimer);
            this._evictConfirmKey = evKey;
            this._evictConfirmTimer = setTimeout(() => {
              if (this._evictConfirmKey !== evKey) return;
              this._evictConfirmKey = null;
              this._evictConfirmTimer = null;
              if (this.isModalOpen() && this._modalRerender === render) this.rerenderOpenModal();
            }, 3000);
            this._isRerenderingModal = true;
            try { render(); } finally { this._isRerenderingModal = false; }
            return;
          }
          clearTimeout(this._evictConfirmTimer);
          this._evictConfirmTimer = null;
          this._evictConfirmKey = null;
          const [weak] = state.hero.army.splice(evict.idx, 1);
          state.res.gold = Math.max(0, safeGold - def.gold * maxN);
          stock[type] -= maxN;
          state.hero.army.push({ type, count: maxN });
          playUiSfx('recruit');
          this.toast(
            i18nT('army.toast.replaceHire', '⇄ 招募 {new}×{n}（已遣散【{old}×{m}】）')
              .replace('{new}', newDisp)
              .replace('{n}', String(maxN))
              .replace('{old}', weakDisp)
              .replace('{m}', String(weak.count)),
            'good'
          );
          onChange();
          render();
        };
      });
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 野外兵营招募 ----------
  openDwelling(obj, state, onChange) {
    const lm = LANDMARKS[obj.data.landmark];
    const type = lm.recruit;
    const t = UNITS[type];
    const render = () => {
      const enDw = getLang() === 'en';
      const hasStables = !!state.buildings?.stables_town;
      const avail = Math.max(0, Number(obj.data.stock) || 0);
      const afford = Math.min(avail, this.maxAffordable(state, t));
      const owned = state.hero.army.find(a => a.type === type);
      const isFull = !owned && state.hero.army.length >= 7;
      const evictInfo = (isFull && afford >= 1) ? findEvictableWeakStack(state.hero.army, { type, count: afford }) : null;
      const evKey = evictInfo ? `dw:${type}:${evictInfo.idx}:${evictInfo.stack.type}:${evictInfo.stack.count}` : null;
      if (this._evictConfirmKey && (hasStables || !evKey || this._evictConfirmKey !== evKey)) {
        clearTimeout(this._evictConfirmTimer);
        this._evictConfirmTimer = null;
        this._evictConfirmKey = null;
      }
      const isConfirm = !!(evKey && !hasStables && this._evictConfirmKey === evKey);
      const costText = Object.entries(t.cost).map(([k, v]) => `${resName(k, RES_NAME[k])} ${v}`).join(' · ');
      const uNm = unitName(type, t.name);
      const lmNm = landmarkName(obj.data.landmark, lm.name);
      const dwCostPills = `<div class="castle-cost-pills" style="margin-top:6px">${Object.entries(t.cost).filter(([, v]) => v > 0).map(([k, v]) => `<span class="castle-cost-pill ${(state.res[k] || 0) >= v ? 'is-afford' : 'is-short'}">${icon(k, 12)} <b>${v}</b> ${resName(k, RES_NAME[k])}</span>`).join('')}</div>`;
      const dwStockPill = avail <= 0
        ? `<span class="castle-stock-pill is-short">${enDw ? 'Sold Out' : '本周已空'}</span>`
        : isFull
          ? (evictInfo
              ? `<span class="castle-stock-pill is-evict" title="${escHtmlUi(i18nT('castle.stockEvictTip', '军团已满 7/7，但新兵强于最弱残兵：招募时自动将残兵转入城防驻军'))}">${i18nT('castle.stockEvict', '可腾退募 {n}').replace('{n}', String(afford))}</span>`
              : `<span class="castle-stock-pill is-full" title="${escHtmlUi(i18nT('castle.stockFullTip', '英雄部队已满 7 格，请先存入城堡驻防或合并同兵种'))}">${i18nT('castle.stockFull', '军团满编 7/7')}</span>`)
          : afford > 0
            ? `<span class="castle-stock-pill is-ready">${i18nT('castle.stockReady', '可募 {n}').replace('{n}', String(afford))}</span>`
            : `<span class="castle-stock-pill is-short">${i18nT('castle.stockShort', '资源不足')}</span>`;
      let evictBtnHtml = '';
      if (evictInfo) {
        const weakDisp = unitName(evictInfo.stack.type, UNITS[evictInfo.stack.type]?.name || evictInfo.stack.type);
        const evLbl = isConfirm
          ? i18nT('army.btn.confirmReplace', '确认替换?')
          : i18nT('army.btn.evictHire', '⇄ 腾退【{weak}×{m}】招募')
              .replace('{weak}', weakDisp)
              .replace('{m}', String(evictInfo.stack.count));
        const evTip = hasStables
          ? i18nT('army.btn.evictHireGarrisonTip', '皇家马厩：将【{weak}×{m}】无损寄驻城堡驻军并立即招募新兵')
              .replace('{weak}', weakDisp)
              .replace('{m}', String(evictInfo.stack.count))
          : i18nT('army.btn.evictHireDismissTip', '再次点击确认遣散【{weak}×{m}】并招募新兵')
              .replace('{weak}', weakDisp)
              .replace('{m}', String(evictInfo.stack.count));
        evictBtnHtml = `<button type="button" class="btn-gold btn-sm${isConfirm ? ' is-confirm-danger' : ''}" data-dw-evict="${type}" title="${escHtmlUi(evTip)}" aria-label="${escHtmlUi(evTip)}">${evLbl}</button>`;
      }
      this.openModal(
        `<div class="modal-title">${icon(lm.icon, 20)} ${lmNm}</div>
         <div class="modal-res">${enDw ? `Weekly Recruit [${uNm}]: <b>${avail}</b> available · Cost ${costText}` : `本周可招募【${t.name}】：<b>${avail}</b> 名 · 单价 ${costText}`}</div>
         <div class="card ${afford <= 0 || (isFull && !evictInfo) ? 'is-unaffordable' : ''}" style="max-width:380px;margin:0 auto">
           <div class="card-title">${unitBadge(type, 18)}${uNm} ${dwStockPill}</div>
           <div class="card-stats">${enDw ? `ATK ${t.atk} DEF ${t.def} · DMG ${t.dmg[0]}-${t.dmg[1]} · HP ${t.hp} SPD ${t.spd}` : `攻${t.atk} 防${t.def} · 伤${t.dmg[0]}-${t.dmg[1]} · 血${t.hp} 速${t.spd}`}</div>
           ${dwCostPills}
           <div class="card-btns" style="margin-top:10px">
             <button type="button" id="dw-1" ${afford >= 1 && !isFull ? '' : 'disabled'} aria-label="${enDw ? `Recruit 1 ${uNm}` : `招募 1 名${t.name}`}">${enDw ? 'Recruit 1' : '招募 1'}</button>
             <button type="button" id="dw-all" class="${afford >= 1 && !isFull ? 'btn-primary' : ''}" ${afford >= 1 && !isFull ? '' : 'disabled'} aria-label="${enDw ? `Recruit all ${afford} ${uNm}` : `全部招募 ${afford} 名${t.name}`}">${enDw ? `Recruit All (${afford})` : `全部招募 (${afford})`}</button>
             ${evictBtnHtml}
           </div>
         </div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${enDw ? 'Leave' : '离开'}</button></div>`
      );
      $('btn-close-modal').onclick = () => { this.closeModal(); onChange(); };
      const hire = n => {
        const liveAvail = Math.max(0, Number(obj.data.stock) || 0);
        const liveAfford = Math.min(liveAvail, this.maxAffordable(state, t));
        if (n <= 0 || n > liveAvail || n > liveAfford) return;
        if (!Object.entries(t.cost).every(([k, v]) => (Number(state.res[k]) || 0) >= v * n)) return;
        const liveOwned = state.hero.army.find(a => a.type === type);
        if (!liveOwned && state.hero.army.length >= 7) { this.toast(enDw ? 'Army slots full (max 7 stacks).' : '部队栏位已满（上限 7 队）', 'warn'); return; }
        for (const [k, v] of Object.entries(t.cost)) state.res[k] = Math.max(0, (Number(state.res[k]) || 0) - v * n);
        obj.data.stock = Math.max(0, liveAvail - n);
        if (liveOwned) liveOwned.count += n;
        else state.hero.army.push({ type, count: n });
        playUiSfx('recruit');
        this.toast(enDw ? `Recruited ${uNm} ×${n} at [${lmNm}]` : `在${lm.name}招募了 ${t.name} x${n}`, 'good');
        onChange();
        render();
      };
      $('dw-1').onclick = () => hire(1);
      $('dw-all').onclick = () => hire(afford);
      const dwEvBtn = this.els.modalBox.querySelector('[data-dw-evict]');
      if (dwEvBtn) {
        dwEvBtn.onclick = () => {
          const liveAvail = Math.max(0, Number(obj.data.stock) || 0);
          const liveAfford = Math.min(liveAvail, this.maxAffordable(state, t));
          if (liveAfford < 1 || !Object.entries(t.cost).every(([k, v]) => (Number(state.res[k]) || 0) >= v * liveAfford)) return;
          const liveOwned = state.hero.army.find(a => a.type === type);
          if (liveOwned || state.hero.army.length < 7) { hire(liveAfford); return; }
          const evict = findEvictableWeakStack(state.hero.army, { type, count: liveAfford });
          if (!evict) { this.toast(enDw ? 'Army slots full (max 7 stacks).' : '部队栏位已满（上限 7 队）', 'warn'); return; }
          const liveKey = `dw:${type}:${evict.idx}:${evict.stack.type}:${evict.stack.count}`;
          const weakDisp = unitName(evict.stack.type, UNITS[evict.stack.type]?.name || evict.stack.type);
          if (state.buildings?.stables_town) {
            const [weak] = state.hero.army.splice(evict.idx, 1);
            addStackToGarrison(state, weak);
            for (const [k, v] of Object.entries(t.cost)) state.res[k] = Math.max(0, (Number(state.res[k]) || 0) - v * liveAfford);
            obj.data.stock = Math.max(0, liveAvail - liveAfford);
            state.hero.army.push({ type, count: liveAfford });
            playUiSfx('recruit');
            this.toast(
              i18nT('castle.toast.evictRecruit', '⚔ 招募 {new}×{n}（残兵【{old}×{m}】已转城防驻军）')
                .replace('{new}', uNm)
                .replace('{n}', String(liveAfford))
                .replace('{old}', weakDisp)
                .replace('{m}', String(weak.count)),
              'good'
            );
            onChange();
            render();
            return;
          }
          if (this._evictConfirmKey !== liveKey) {
            clearTimeout(this._evictConfirmTimer);
            this._evictConfirmKey = liveKey;
            this._evictConfirmTimer = setTimeout(() => {
              if (this._evictConfirmKey !== liveKey) return;
              this._evictConfirmKey = null;
              this._evictConfirmTimer = null;
              if (this.isModalOpen() && this._modalRerender === render) this.rerenderOpenModal();
            }, 3000);
            this._isRerenderingModal = true;
            try { render(); } finally { this._isRerenderingModal = false; }
            return;
          }
          clearTimeout(this._evictConfirmTimer);
          this._evictConfirmTimer = null;
          this._evictConfirmKey = null;
          const [weak] = state.hero.army.splice(evict.idx, 1);
          for (const [k, v] of Object.entries(t.cost)) state.res[k] = Math.max(0, (Number(state.res[k]) || 0) - v * liveAfford);
          obj.data.stock = Math.max(0, liveAvail - liveAfford);
          state.hero.army.push({ type, count: liveAfford });
          playUiSfx('recruit');
          this.toast(
            i18nT('army.toast.replaceHire', '⇄ 招募 {new}×{n}（已遣散【{old}×{m}】）')
              .replace('{new}', uNm)
              .replace('{n}', String(liveAfford))
              .replace('{old}', weakDisp)
              .replace('{m}', String(weak.count)),
            'good'
          );
          onChange();
          render();
        };
      }
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 技能选择（升级） ----------
  /** 渲染 3 晶技能精通菱形徽章（初级 ◆ ◇ ◇ / 高级 ◆ ◆ ◇ / 宗师 ◆ ◆ ◆，支持升级预览脉冲） */
  _renderSkillPips(curLv = 0, maxLv = 3, nextLv = null) {
    const safeMax = Math.max(1, Number(maxLv) || 3);
    const cur = Math.max(0, Math.min(safeMax, Number(curLv) || 0));
    const nxt = nextLv !== null ? Math.max(cur, Math.min(safeMax, Number(nextLv) || 0)) : cur;
    const toPipCount = lv => (lv >= safeMax ? 3 : (lv <= 0 ? 0 : (safeMax === 2 ? 1 : Math.min(2, lv))));
    const curPips = toPipCount(cur);
    const nxtPips = toPipCount(nxt);
    const isGm = nxt >= safeMax;
    const tierLbl = isGm
      ? i18nT('skill.tier.exp', '宗师')
      : (nxtPips >= 2 ? i18nT('skill.tier.adv', '高级') : i18nT('skill.tier.basic', '初级'));
    const diamonds = [0, 1, 2].map(i => {
      const lit = i < curPips;
      const preview = !lit && i < nxtPips;
      const gmCls = isGm && (lit || preview) ? 'is-gm' : '';
      const cls = lit ? `is-lit ${gmCls}` : (preview ? `is-next ${gmCls}` : 'is-empty');
      return `<span class="sk-pip ${cls}" aria-hidden="true">${(lit || preview) ? '◆' : '◇'}</span>`;
    }).join('');
    return `<span class="sk-pips ${isGm ? 'is-gm' : ''}" title="${tierLbl} (${nxt}/${safeMax})">${diamonds}<span class="sk-tier-lbl">${tierLbl}</span></span>`;
  }

  /** 渲染 3 晶精通阶位晋升对比预览（◆ ◇ ◇ → ◆ ◆ ◇，含宗师鎏金发光） */
  _renderMasteryTransition(curLv = 0, maxLv = 3) {
    const safeMax = Math.max(1, Number(maxLv) || 3);
    const cur = Math.max(0, Math.min(safeMax, Number(curLv) || 0));
    const nxt = Math.min(safeMax, cur + 1);
    const toPips = lv => (lv >= safeMax ? 3 : (lv <= 0 ? 0 : (safeMax === 2 ? 1 : Math.min(2, lv))));
    const curP = toPips(cur);
    const nxtP = toPips(nxt);
    const isGm = nxt >= safeMax;
    const tierName = p => p >= 3
      ? i18nT('skill.tier.exp', '宗师')
      : (p === 2 ? i18nT('skill.tier.adv', '高级') : (p === 1 ? i18nT('skill.tier.basic', '初级') : i18nT('lv.tier.new', '未习得')));
    const beforeHtml = [0, 1, 2].map(i =>
      `<span class="sk-pip ${i < curP ? 'is-lit' : 'is-empty'}" aria-hidden="true">${i < curP ? '◆' : '◇'}</span>`
    ).join('');
    const afterHtml = [0, 1, 2].map(i => {
      const lit = i < curP;
      const gained = !lit && i < nxtP;
      const gmCls = isGm && (lit || gained) ? 'is-gm' : '';
      const cls = lit ? `is-lit ${gmCls}` : (gained ? `is-next ${gmCls}` : 'is-empty');
      return `<span class="sk-pip ${cls}" aria-hidden="true">${(lit || gained) ? '◆' : '◇'}</span>`;
    }).join('');
    return `<div class="sk-prog-preview ${isGm ? 'is-gm' : ''}" title="${tierName(curP)} → ${tierName(nxtP)} (Lv.${cur} → Lv.${nxt})">` +
      `<span class="sk-delta-pill ${isGm ? 'is-gm' : ''}">Lv.${cur} → Lv.${nxt}</span>` +
      `<span class="sk-prog-group">${beforeHtml}</span>` +
      `<span class="sk-prog-arrow" aria-hidden="true">→</span>` +
      `<span class="sk-prog-group">${afterHtml}</span>` +
      `<span class="sk-prog-tier">${tierName(nxtP)}</span>` +
    `</div>`;
  }

  openLevelUp(hero, onPick, opts = {}) { return this.openSkillChoice(hero, onPick, opts); }
  openLevelUpModal(hero, onPick, opts = {}) { return this.openSkillChoice(hero, onPick, opts); }
  openSkillChoice(hero, onPick, opts = {}) {
    const continuous = !!opts?.continuous;
    clearTimeout(this._skillPickUnlockTimer);
    this._skillPickUnlockTimer = null;
    const prevSkillOnClose = this._skillChoiceOnClose;
    this._skillChoiceOnClose = null;
    prevSkillOnClose?.();
    this._skillChoiceOnClose = typeof opts?.onClose === 'function' ? opts.onClose : null;
    let roundIdx = 0;
    let pickLocked = false;
    const curLvInit = Math.max(1, Number(hero?.level) || 2);
    const initialGain = (hero?._lastLevelGain && hero._lastLevelGain.to === curLvInit)
      ? { ...hero._lastLevelGain }
      : null;
    const drawRound = () => {
      const { pickedKeys, recKey: baseRecKey } = pickLevelUpSkills(hero);
      const rec = recommendLevelUpSkill(hero, pickedKeys, baseRecKey);
      return {
        pickedKeys,
        recKey: rec.recKey,
        reason: rec.reason,
        score: rec.score,
      };
    };
    let currentDraw = drawRound();
    const render = (inPlace = false) => {
      const en = getLang() === 'en';
      const lang = en ? 'en' : 'zh';
      const rawCtx = typeof opts?.getContext === 'function' ? (opts.getContext() || {}) : (opts?.ctx || {});
      const ctx = { ...rawCtx, lang };
      const ptsLeft = Math.max(1, Number(hero?.skillPoints) || 1);
      const recReasonKey = {
        mastery: 'lv.rec.mastery',
        deepen: 'lv.rec.deepen',
        class: 'lv.rec.class',
      };
      const recReasonFallback = {
        mastery: en ? 'Unlock Mastery' : '解锁宗师',
        deepen: en ? 'Deepen Build' : '延续专精',
        class: en ? 'Class Pick' : '职业推荐',
      };
      const mythicMeta = [
        { k: '__atk', icon: 'sword', name: en ? 'Warlord Temper' : '战神淬炼' },
        { k: '__def', icon: 'shield', name: en ? 'Aegis Bastion' : '圣盾铁壁' },
        { k: '__mp',  icon: 'book',   name: en ? 'Astral Wellspring' : '星泉启迪' },
      ];
      const { pickedKeys, recKey, reason } = currentDraw;
      const lvStepMythic = i18nT('lv.mythicDelta', en ? 'MAX → ★+1' : '满级 → ★+1');
      let cards;
      if (!pickedKeys.length) {
        // 全 8 技能登峰造极后的无限神话进阶三选一（杜绝后期技能点卡死！）
        cards = mythicMeta.map((m, idx) => {
          const pv = getSkillGainPreview(hero, m.k, ctx);
          const cardCls = ['skill-card', pv?.masteryText ? 'is-mastery-ready' : ''].filter(Boolean).join(' ');
          const ariaLbl = `${idx + 1}. ${m.name} ${pv?.coreText || ''}`.trim();
          return `<div class="${cardCls}" role="tab" tabindex="0" aria-label="${escHtmlUi(ariaLbl)}" data-skill="${m.k}" data-skill-num="${idx + 1}">
            <div class="skill-name"><kbd class="sp-key">${idx + 1}</kbd>${icon(m.icon, 16)} <span class="sk-title-text">${escHtmlUi(m.name)}</span><small class="sk-lv-step">${escHtmlUi(lvStepMythic)}</small></div>
            <div class="skill-desc skill-gain">${escHtmlUi(pv?.coreText || '')}</div>
            ${pv?.masteryText ? `<div class="skill-mastery">${escHtmlUi(pv.masteryText)}</div>` : ''}
          </div>`;
        }).join('');
      } else {
        cards = pickedKeys.map((k, idx) => {
          const s = SKILLS[k];
          const sm = SKILL_META[k] || {};
          const pv = getSkillGainPreview(hero, k, ctx);
          const isRec = !!(recKey && k === recKey);
          const sNm = skillName(k, s.name);
          const reasonLbl = reason ? i18nT(recReasonKey[reason] || 'lv.rec.class', recReasonFallback[reason] || '') : '';
          const lvStep = `Lv.${pv.curLv} → Lv.${pv.nextLv}`;
          const cardCls = ['skill-card', isRec ? 'is-class-rec' : '', pv.masteryText ? 'is-mastery-ready' : ''].filter(Boolean).join(' ');
          const ariaLbl = `${idx + 1}. ${sNm} ${lvStep} ${pv.coreText}${pv.masteryText ? ` · ${pv.masteryText}` : ''}`;
          return `<div class="${cardCls}" role="tab" tabindex="0" aria-label="${escHtmlUi(ariaLbl)}" data-skill="${k}" data-skill-num="${idx + 1}">
            ${isRec ? `<div class="sk-rec-badge" data-rec-reason="${escHtmlUi(reason || 'class')}">★ ${escHtmlUi(reasonLbl)}</div>` : ''}
            <div class="skill-name"><kbd class="sp-key">${idx + 1}</kbd>${icon(sm.icon || 'star', 16)} <span class="sk-title-text">${escHtmlUi(sNm)}</span><small class="sk-lv-step">${escHtmlUi(lvStep)}</small></div>
            <div class="skill-desc skill-gain">${escHtmlUi(pv.coreText)}</div>
            ${pv.masteryText ? `<div class="skill-mastery">${escHtmlUi(pv.masteryText)}</div>` : ''}
          </div>`;
        }).join('');
      }
      const curLv = Math.max(1, Number(hero?.level) || 1);
      const showGain = roundIdx === 0 && !!initialGain;
      const advanceText = showGain
        ? `<span>Lv.${initialGain.from}</span><span class="lv-arrow">→</span><span>Lv.${initialGain.to}</span>`
        : `<span>Lv.${curLv}</span>`;
      const gainParts = [];
      if (showGain) {
        if (Number(initialGain.atk) > 0) gainParts.push(`<span class="lv-stat-pill has-gain">⚔ ${i18nT('hero.atk', '攻')} <span class="lv-gain-delta">+${initialGain.atk}</span></span>`);
        if (Number(initialGain.def) > 0) gainParts.push(`<span class="lv-stat-pill has-gain">🛡 ${i18nT('hero.def', '防')} <span class="lv-gain-delta">+${initialGain.def}</span></span>`);
        if (Number(initialGain.mpMax) > 0) gainParts.push(`<span class="lv-stat-pill has-gain">✦ ${i18nT('hero.mp', '魔法')} <span class="lv-gain-delta">+${initialGain.mpMax}</span></span>`);
      }
      const statBadgesHtml = gainParts.length ? `<div class="lv-stat-badges">${gainParts.join('')}</div>` : '';
      const titleText = i18nT('lv.spendTitle', en ? 'Spend Points · {n} left' : '分配技能点 · 剩余{n}').replace('{n}', String(ptsLeft));
      const ptsText = i18nT('lv.ptsLeft', en ? '{n} left' : '剩余 {n}').replace('{n}', String(ptsLeft));
      const gridCls = pickLocked ? 'skill-cards is-lv-grid is-pick-locked' : 'skill-cards is-lv-grid';
      const gridBusy = pickLocked ? ' aria-busy="true"' : '';
      const html =
        `<div class="modal-title">${icon('star', 18)} ${escHtmlUi(titleText)}</div>
         <div class="lv-crest-banner is-lv-compact">
           <div class="lv-portrait-ring">${heroPortrait(hero.classId, 40)}</div>
           <div class="lv-crest-main">
             <div class="lv-crest-top">
               <span class="lv-hero-name">${escHtmlUi(heroShortName(hero))}</span>
               <span class="lv-advance-pill">${advanceText}</span>
               <span class="lv-pts-pill">${escHtmlUi(ptsText)}</span>
             </div>
             ${statBadgesHtml}
           </div>
         </div>
         <div class="${gridCls}" role="tablist" data-kbd-mode="focus" aria-label="${escHtmlUi(i18nT('lv.pickAria', '英雄升级专精选择'))}"${gridBusy}>${cards}</div>
         <div class="modal-key-hint">${escHtmlUi(i18nT('lv.keyHint', '按 1 / 2 / 3 或 ← / → + 回车快捷择定专精'))}</div>`;
      if (inPlace && this.els?.modalBox) {
        this.els.modalBox.innerHTML = html;
        this._upgradeCustomTooltipsIn?.(this.els.modalBox);
      } else {
        this._openingSkillChoice = true;
        try {
          this.openModal(html);
        } finally {
          this._openingSkillChoice = false;
        }
      }
      this._bindMandatoryChoiceEsc('.skill-card[data-skill]');
      this.els?.modalBox?.querySelectorAll?.('.skill-card')?.forEach(el => {
        el.onclick = () => {
          if (!continuous) {
            this.closeModal();
            onPick(el.dataset.skill);
            return;
          }
          if (pickLocked) return;
          pickLocked = true;
          const grid = this.els?.modalBox?.querySelector?.('.skill-cards');
          grid?.classList?.add?.('is-pick-locked');
          grid?.setAttribute?.('aria-busy', 'true');
          const res = onPick(el.dataset.skill);
          const rem = Math.max(0, Number(hero?.skillPoints) || 0);
          if (res?.done || rem <= 0) {
            clearTimeout(this._skillPickUnlockTimer);
            this._skillPickUnlockTimer = null;
            this._skillChoiceOnClose = null;
            this.closeModal();
            return;
          }
          roundIdx++;
          currentDraw = drawRound();
          render(true);
          const targetSel = currentDraw.recKey
            ? `.skill-card[data-skill="${currentDraw.recKey}"]`
            : '.skill-card[data-skill]';
          const focusEl = this.els?.modalBox?.querySelector?.(targetSel)
            || this.els?.modalBox?.querySelector?.('.skill-card[data-skill]');
          try { focusEl?.focus?.({ preventScroll: true }); } catch (e) {}
          const lockMs = Number.isFinite(opts.pickLockMs)
            ? Math.max(0, Math.min(150, opts.pickLockMs))
            : (isReducedMotion() ? 60 : 120);
          clearTimeout(this._skillPickUnlockTimer);
          this._skillPickUnlockTimer = setTimeout(() => {
            this._skillPickUnlockTimer = null;
            pickLocked = false;
            const curGrid = this.els?.modalBox?.querySelector?.('.skill-cards');
            curGrid?.classList?.remove?.('is-pick-locked');
            curGrid?.removeAttribute?.('aria-busy');
          }, lockMs);
        };
      });
      this._modalRerender = () => {
        if (!continuous) {
          render(false);
          return;
        }
        const prevSkill = (typeof document !== 'undefined' && this.els?.modalBox?.contains?.(document.activeElement))
          ? document.activeElement?.dataset?.skill
          : null;
        render(true);
        if (prevSkill) {
          const cards = this.els?.modalBox?.querySelectorAll?.('.skill-card[data-skill]')
            || this.els?.modalBox?.querySelectorAll?.('.skill-card')
            || [];
          const match = [...cards].find(c => c?.dataset?.skill === prevSkill);
          try { match?.focus?.({ preventScroll: true }); } catch (e) {}
        }
      };
    };
    render(false);
  }

  // ---------- 全屏交互式战略世界沙盘（羊皮纸图集联动 + 点击直飞镜头 + 分类过滤 + 典藏图例） ----------
  openWorldMap(state, world, onJumpTile, minimap = null, opts = {}) {
    if (!world || !world.built) return;
    playUiSfx('scroll_open');
    playRichSfx('atlas_lens');
    let filter = 'all';
    const SZ = 380;
    const MW = world.type.length, MH = world.type[0].length;
    const TERRAIN = { water: '#235985', grass: '#4f8f42', forest: '#2d6329', mountain: '#81868c' };

    const objs = [...world.objects.values()];
    const exp = world.explored;
    const isExp = (x, y) => !exp || (exp[x] && exp[x][y]);
    const expMines = objs.filter(o => o.kind === 'mine' && isExp(o.x, o.y));
    const expLandmarks = objs.filter(o => o.kind === 'landmark' && isExp(o.x, o.y));
    const expLandmarksRelics = objs.filter(o => (o.kind === 'landmark' || o.kind === 'artifact') && isExp(o.x, o.y));
    const visGrid = world.visible;
    const expEnemies = objs.filter(o => (o.kind === 'monster' || o.kind === 'enemyCastle') && isExp(o.x, o.y));
    const expEnemiesFilter = objs.filter(o => {
      if (!isExp(o.x, o.y)) return false;
      if (o.kind === 'monster' || o.kind === 'enemyCastle') return true;
      if (o.kind === 'enemyHero') return !visGrid || !!(visGrid[o.x] && visGrid[o.x][o.y]);
      return false;
    });
    const expBookmarksCount = [...(world.bookmarks || [])].filter(bk => {
      const [bx, by] = bk.split(',').map(Number);
      return Number.isFinite(bx) && Number.isFinite(by) && isExp(bx, by);
    }).length;
    let totalLand = 0, expLand = 0;
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (world.type[x][y] !== 'water') { totalLand++; if (isExp(x, y)) expLand++; }
    }
    const expPct = totalLand ? Math.round((expLand / totalLand) * 100) : 100;
    const grailSiteObj = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'grail_site');
    const grailCoord = (!state.grailFound && (world.grailPos || grailSiteObj))
      ? { x: (world.grailPos?.x ?? grailSiteObj.x), y: (world.grailPos?.y ?? grailSiteObj.y) }
      : null;
    const buildWaypoints = (isEn) => {
      const wps = [];
      if (world.castlePos) wps.push({ label: isEn ? '🏰 Royal Castle' : '🏰 王国城堡', x: world.castlePos.x, y: world.castlePos.y });
      if (world.hero) wps.push({ label: isEn ? '⚔ Active Hero' : '⚔ 当前英雄', x: world.hero.x, y: world.hero.y });
      for (const o of objs) {
        if (!isExp(o.x, o.y)) continue;
        if (o.kind === 'enemyCastle') wps.push({ label: isEn ? '🏴 Enemy Castle' : `🏴 ${o.data.name || '敌方城堡'}`, x: o.x, y: o.y });
        else if (o.kind === 'monster' && o.data.boss) wps.push({ label: isEn ? '🐉 Dragon Lair' : '🐉 黑龙巢穴', x: o.x, y: o.y });
        else if (o.kind === 'landmark' && o.data.landmark === 'grail_site') wps.push({ label: isEn ? '🏆 Grail Site' : '🏆 传说圣杯', x: o.x, y: o.y });
        else if (o.kind === 'landmark' && o.data.landmark === 'dragon_utopia' && !o.data.cleared) wps.push({ label: isEn ? '🔥 Dragon Utopia' : '🔥 龙之圣殿', x: o.x, y: o.y });
        else if (o.kind === 'landmark' && o.data.landmark === 'library') wps.push({ label: isEn ? '📖 Library' : '📖 启蒙图书馆', x: o.x, y: o.y });
        else if (o.kind === 'landmark' && o.data.landmark === 'seer_hut' && !o.data.claimed) wps.push({ label: isEn ? '🔮 Seer Shrine' : '🔮 先知神龛', x: o.x, y: o.y });
        else if (o.kind === 'landmark' && o.data.landmark === 'vault' && !o.data.cleared) wps.push({ label: isEn ? '💎 Lost Vault' : '💎 失落宝库', x: o.x, y: o.y });
      }
      let bmIdx = 1;
      for (const bk of (world.bookmarks || [])) {
        const [bx, by] = bk.split(',').map(Number);
        if (Number.isFinite(bx) && Number.isFinite(by)) {
          wps.push({ label: isEn ? `📌 Pin #${bmIdx++} (${bx},${by})` : `📌 书签#${bmIdx++} (${bx},${by})`, x: bx, y: by });
        }
      }
      if (grailCoord) {
        const dupIdx = wps.findIndex(w => w.x === grailCoord.x && w.y === grailCoord.y);
        if (dupIdx >= 0) wps.splice(dupIdx, 1);
        wps.unshift({ x: grailCoord.x, y: grailCoord.y, label: isEn ? '✦ Grail Site' : '✦ 圣杯圣地' });
      }
      return wps;
    };
    let hoverTile = (opts?.focusGrail && grailCoord) ? { x: grailCoord.x, y: grailCoord.y } : null;
    let lastTelemetry = null;
    // Phase 19: 沙盘敌将动向矢量预计算数据（零 findPath 开销）
    const enemyForecasts = Array.isArray(opts?.enemyForecasts) ? opts.enemyForecasts : [];
    // Phase 18: 会话级临时路线规划状态（严禁写入 state/world/hero/queuedGoal/localStorage）
    const planner = opts?.routePlanner || null;
    let planSession = null;
    const fmtMove1 = (val, clampTinyPos = false) => {
      const raw = Number(val) || 0;
      const r = Math.round(raw * 10) / 10;
      if (clampTinyPos && raw > 0.001 && r === 0) return '0.1';
      return Number.isInteger(r) ? String(r) : r.toFixed(1);
    };
    const getPlanAvail = () => {
      if (!planner || typeof planner.getAvailability !== 'function') {
        return { ok: false, visible: false, reason: null };
      }
      try {
        return planner.getAvailability() || { ok: false, visible: false, reason: null };
      } catch (e) {
        return { ok: false, visible: false, reason: null };
      }
    };
    const planReasonSpec = (reason, isNext = false) => {
      if (isNext) {
        if (reason === 'guard') return { key: 'wm.plan.nextGuard', fallback: '下一站有守军' };
        if (reason === 'unknown') return { key: 'wm.plan.nextUnknown', fallback: '下一站待确认' };
        return { key: 'wm.plan.invalid', fallback: '此目标暂不支持规划' };
      }
      if (reason === 'guard') return { key: 'wm.plan.guard', fallback: '路线有守军' };
      if (reason === 'unknown') return { key: 'wm.plan.unknown', fallback: '路线待确认' };
      if (reason === 'todayOnly') return { key: 'wm.plan.todayOnly', fallback: '今日无法抵达' };
      if (reason === 'queuedGoal') return { key: 'wm.plan.queuedLock', fallback: '已有跨日路线' };
      if (reason === 'busy') return { key: 'wm.plan.busy', fallback: '当前无法规划路线' };
      if (reason === 'changed' || reason === 'blocked_mid') return { key: 'wm.plan.changed', fallback: '路况已变，请重新规划' };
      return { key: 'wm.plan.invalid', fallback: '此目标暂不支持规划' };
    };
    const setPlanStatus = (reason, isNext = false) => {
      if (!planSession) return;
      const spec = planReasonSpec(reason, isNext);
      planSession.statusSpec = spec;
      planSession.statusMsg = i18nT(spec.key, spec.fallback);
    };
    const getPlanStatusText = () => {
      if (!planSession) return '';
      if (planSession.statusSpec) return i18nT(planSession.statusSpec.key, planSession.statusSpec.fallback);
      return planSession.statusMsg || '';
    };
    const resolvePlanPlaceName = (tx, ty) => {
      const desc = planner?.describeTarget?.(tx, ty);
      if (desc?.name) return desc.name;
      return describeAtlasTile(tx, ty).title;
    };
    const getSelectedPlanRoute = () => {
      if (!planSession?.planning || !planSession.plan?.ok) return null;
      return (planSession.selected === 'detour' && planSession.plan.detour)
        ? planSession.plan.detour
        : planSession.plan.direct;
    };

    const resolveHoverOwner = (tx, ty, obj, telemetry) => {
      if (telemetry && telemetry.x === tx && telemetry.y === ty) {
        if (telemetry.terrain === 'fog') return null;
        if (telemetry.objectKind === 'castle' || telemetry.objectKind === 'enemyCastle' || telemetry.objectKind === 'mine') {
          if (telemetry.owner === 'player') return 'player';
          if (telemetry.owner === 'enemy') return 'enemy';
          return 'neutral';
        }
        return null;
      }
      if (!obj) return null;
      if (obj.kind === 'castle') return 'player';
      if (obj.kind === 'enemyCastle') return 'enemy';
      if (obj.kind === 'mine') {
        if (obj.data?.owner === 'enemy') return 'enemy';
        return (obj.data?.owner === 'player' || obj.data?.owned) ? 'player' : 'neutral';
      }
      return null;
    };

    const describeAtlasTile = (tx, ty, telemetry = null) => {
      const enNow = getLang() === 'en';
      const ter = world.type[tx]?.[ty] || 'grass';
      const reg = getRegionAt(tx, ty, state.scenario, MW, MH);
      const discSet = new Set(state.discoveredRegions || ['royal_heartland']);
      const regLabel = (ter !== 'water' && discSet.has(reg.id)) ? reg.name : '';
      if (grailCoord && tx === grailCoord.x && ty === grailCoord.y) {
        return {
          title: `✦ ${enNow ? 'Grail Excavation Site' : '圣杯发掘圣地'}`,
          region: regLabel,
          owner: null,
        };
      }
      if ((telemetry && telemetry.terrain === 'fog') || (exp && !exp[tx]?.[ty] && ter !== 'water')) {
        return {
          title: `🌫 ${i18nT('wm.hoverFog', '未探索战争迷雾')}`,
          region: '',
          owner: null,
        };
      }

      const pHero = (world.playerHeroes || [world.hero]).find(ph => ph && ph.x === tx && ph.y === ty);
      if (pHero) {
        return { title: `⚔ ${enNow ? 'Hero' : '我方英雄'} · ${heroShortName(state.heroes?.[pHero.idx ?? 0] || state.hero)}`, region: regLabel, owner: null };
      }
      const obj = world.objects?.get?.(`${tx},${ty}`) || objs.find(o => o.x === tx && o.y === ty);
      const owner = resolveHoverOwner(tx, ty, obj, telemetry);
      const vis = world.visible;
      if (obj && !(obj.kind === 'enemyHero' && vis && !(vis[tx] && vis[tx][ty]))) {
        if (obj.kind === 'castle') return { title: `🏰 ${enNow ? (obj.data.captured ? 'Liberated Bastion' : 'Royal Castle') : (obj.data.name || '王国城堡')}`, region: regLabel, owner: owner || 'player' };
        if (obj.kind === 'enemyCastle') return { title: `🏴 ${enNow ? 'Enemy Fortress' : (obj.data.name || '敌方要塞')}`, region: regLabel, owner: owner || 'enemy' };
        if (obj.kind === 'enemyHero') return { title: `⚔ ${enNow ? 'Enemy Lord' : (obj.data.name || '敌方领主')}`, region: regLabel, owner: null };
        if (obj.kind === 'monster') {
          const lead = obj.data.stacks?.[0];
          const mLbl = obj.data.boss ? (enNow ? '🐉 Black Dragon Lair' : '🐉 黑龙巢穴') : `⚔ ${lead ? unitName(lead.type, UNITS[lead.type]?.name || lead.type) : (obj.data.name || (enNow ? 'Monsters' : '野外守军'))}`;
          return { title: mLbl, region: regLabel, owner: null };
        }
        if (obj.kind === 'mine') {
          const mDef = MINES[obj.data.mine];
          return { title: `⛏ ${mineName(obj.data.mine, mDef?.name || '矿场')}`, region: regLabel, owner: owner || 'neutral' };
        }
        if (obj.kind === 'landmark') {
          const lDef = LANDMARKS[obj.data.landmark];
          return { title: `✦ ${landmarkName(obj.data.landmark, lDef?.name || '大陆奇观')}`, region: regLabel, owner: null };
        }
        if (obj.kind === 'artifact') {
          const aDef = ARTIFACTS_FULL[obj.data.art];
          return { title: `★ ${artifactName(obj.data.art, aDef?.name || '遗落神器')}`, region: regLabel, owner: null };
        }
      }
      if (telemetry && telemetry.terrain !== 'fog' && (telemetry.objectKind === 'castle' || telemetry.objectKind === 'enemyCastle' || telemetry.objectKind === 'mine')) {
        const title = telemetry.objectKind === 'castle'
          ? `🏰 ${enNow ? 'Royal Castle' : '王国城堡'}`
          : telemetry.objectKind === 'enemyCastle'
            ? `🏴 ${enNow ? 'Enemy Fortress' : '敌方要塞'}`
            : `⛏ ${mineName(telemetry.mineKind || 'gold', MINES[telemetry.mineKind]?.name || '矿场')}`;
        return { title, region: regLabel, owner };
      }
      if (world.bookmarks?.has?.(`${tx},${ty}`)) {
        return { title: `📌 ${enNow ? 'Strategic Bookmark' : '战略金色书签'}`, region: regLabel, owner: null };
      }
      const terMap = {
        grass: i18nT('wm.ter.grass', '翡翠原野'),
        forest: i18nT('wm.ter.forest', '古老林地'),
        mountain: i18nT('wm.ter.mountain', '险峻山脉'),
        water: i18nT('wm.ter.water', '深蓝海域'),
      };
      return { title: `🗺 ${terMap[ter] || ter}`, region: regLabel, owner: null };
    };

    const resolveTravelTelemetry = (tx, ty, telemetry) => {
      if (telemetry && Object.prototype.hasOwnProperty.call(telemetry, 'estDist')) {
        if (telemetry.estDist == null || !Number.isFinite(telemetry.estDist)) return null;
        return { estDist: telemetry.estDist, estDays: telemetry.estDays };
      }
      const ter = world.type[tx]?.[ty] || 'grass';
      if ((telemetry && telemetry.terrain === 'fog') || (exp && !exp[tx]?.[ty]) || ter === 'water' || ter === 'mountain') {
        return null;
      }
      if (!world.hero || !Number.isFinite(world.hero.x) || !Number.isFinite(world.hero.y)) return null;
      const rawD = Math.hypot(tx - world.hero.x, ty - world.hero.y);
      const estDist = rawD < 0.001 ? 0 : Math.max(1, Math.round(rawD));
      let estDays = 0;
      if (estDist > 0) {
        const remMp = Math.max(0, world.hero.movePoints ?? 10);
        const dayMp = Math.max(1, world.hero.moveMax ?? 15);
        estDays = estDist <= remMp ? 1 : (1 + Math.ceil((estDist - remMp) / dayMp));
      }
      return { estDist, estDays };
    };

    let activeRoute = null;
    const updateHoverBar = () => {
      const bar = $('wm-hover-bar');
      if (!bar) return;
      if (planSession?.planning) {
        const prevAct = (typeof document !== 'undefined' && document.activeElement && bar.contains(document.activeElement))
          ? document.activeElement
          : null;
        const prevFocusId = prevAct?.id || null;
        const prevFocusRoute = prevAct?.dataset?.wmRoute || null;
        bar.classList.remove('is-live');
        bar.classList.add('is-plan-mode');
        const plan = planSession.plan;
        const ns = planSession.nextStop;
        const remVal = plan?.ok ? plan.movePoints : (world.hero?.movePoints ?? 0);
        const remHtml = `<span class="wm-plan-mp">${escHtmlUi(i18nT('wm.plan.remaining', '余{n}').replace('{n}', fmtMove1(remVal)))}</span>`;
        const statusText = getPlanStatusText();
        let destText = i18nT('wm.plan.pick', '选择目的地');
        let nextBtnHtml = '';
        if (plan?.ok && plan.target) {
          destText = resolvePlanPlaceName(plan.target.x, plan.target.y);
          if (plan.canPreviewNext) {
            if (ns?.ok && ns.target) {
              const nsName = resolvePlanPlaceName(ns.target.x, ns.target.y);
              const clrLbl = i18nT('wm.plan.nextClear', '清除下一站');
              nextBtnHtml = `<button type="button" id="btn-wm-plan-next" class="wm-pill wm-plan-next-btn active" aria-pressed="true" aria-label="${escHtmlUi(`${clrLbl}: ${nsName}`)}">${escHtmlUi(clrLbl)} · ${escHtmlUi(nsName)}</button>`;
            } else if (planSession.pickingNext) {
              const pickLbl = i18nT('wm.plan.nextPick', '点选下一站');
              nextBtnHtml = `<button type="button" id="btn-wm-plan-next" class="wm-pill wm-plan-next-btn active" aria-pressed="true">${escHtmlUi(pickLbl)}</button>`;
            } else {
              const nextLbl = i18nT('wm.plan.next', '试算下一站');
              nextBtnHtml = `<button type="button" id="btn-wm-plan-next" class="wm-pill wm-plan-next-btn" aria-pressed="false">${escHtmlUi(nextLbl)}</button>`;
            }
          }
        } else if (planSession.pickingNext) {
          destText = i18nT('wm.plan.nextPick', '点选下一站');
        }
        const headHtml = `<div class="wm-plan-head"><span class="wm-plan-dest">${escHtmlUi(destText)}</span>${remHtml}${nextBtnHtml}</div>`;
        let bodyHtml = '';
        if (plan?.ok) {
          const buildRouteBtn = (rk, routeObj, nsEntry) => {
            const isDetour = rk === 'detour';
            const isSel = planSession.selected === rk;
            const routeLbl = isDetour ? i18nT('wm.plan.detour', '探索绕行') : i18nT('wm.plan.direct', '直达');
            const costTxt = i18nT('wm.plan.cost', '耗{n}').replace('{n}', fmtMove1(routeObj.total));
            const revealTxt = i18nT('wm.plan.reveal', '新探{n}格').replace('{n}', String(routeObj.revealCount ?? 0));
            const extraTxt = (isDetour && routeObj.extraReveal > 0)
              ? ` · ${i18nT('wm.plan.extra', '多探{n}格').replace('{n}', String(routeObj.extraReveal))}`
              : '';
            let nsHtml = '';
            let ariaNs = '';
            if (ns?.ok && nsEntry) {
              const nsRemTxt = i18nT('wm.plan.remaining', '余{n}').replace('{n}', fmtMove1(nsEntry.remAfterFirst));
              if (nsEntry.reachable) {
                const okTxt = i18nT('wm.plan.nextOk', '下一站可达');
                nsHtml = `<span class="wm-plan-next-badge is-reach">✓ ${escHtmlUi(`${nsRemTxt} · ${okTxt}`)}</span>`;
                ariaNs = `, ${nsRemTxt}, ${okTxt}`;
              } else {
                const shortTxt = i18nT('wm.plan.nextShort', '下一站差{n}点').replace('{n}', fmtMove1(nsEntry.deficit, true));
                nsHtml = `<span class="wm-plan-next-badge is-short">! ${escHtmlUi(`${nsRemTxt} · ${shortTxt}`)}</span>`;
                ariaNs = `, ${nsRemTxt}, ${shortTxt}`;
              }
            }
            const ariaLbl = i18nT('wm.plan.ariaRoute', '切换为{route}路线，{cost}，{reveal}')
              .replace('{route}', routeLbl)
              .replace('{cost}', costTxt)
              .replace('{reveal}', revealTxt) + ariaNs;
            const swatchCls = isDetour ? 'wm-swatch-dashed' : 'wm-swatch-solid';
            return `<button type="button" id="btn-wm-route-${rk}" class="wm-route-opt ${isDetour ? 'is-detour' : 'is-direct'}${isSel ? ' active' : ''}" data-wm-route="${rk}" aria-pressed="${isSel ? 'true' : 'false'}" aria-label="${escHtmlUi(ariaLbl)}">`
              + `<span class="${swatchCls}" aria-hidden="true"></span>`
              + `<span class="wm-plan-meta"><b>${escHtmlUi(routeLbl)}</b> <span>${escHtmlUi(`${costTxt} · ${revealTxt}${extraTxt}`)}</span>${nsHtml}</span>`
              + `</button>`;
          };
          const detourBtn = plan.detour
            ? buildRouteBtn('detour', plan.detour, ns?.ok ? ns.detour : null)
            : '';
          const statusRow = statusText
            ? `<div class="wm-plan-status is-warn">${escHtmlUi(statusText)}</div>`
            : '';
          bodyHtml = `<div class="wm-plan-routes">${buildRouteBtn('direct', plan.direct, ns?.ok ? ns.direct : null)}${detourBtn}</div>${statusRow}`;
        } else {
          const hint = statusText || i18nT('wm.plan.pick', '选择目的地');
          bodyHtml = `<div class="wm-plan-routes"><span class="wm-plan-status${statusText ? ' is-warn' : ''}">${escHtmlUi(hint)}</span></div>`;
        }
        bar.innerHTML = `${headHtml}${bodyHtml}`;
        const nextBtn = $('btn-wm-plan-next');
        if (nextBtn) {
          nextBtn.onclick = () => {
            if (!planSession?.planning || !planSession.plan?.ok || planSession.submitted) return;
            if (planSession.nextStop?.ok) {
              planSession.nextStop = null;
              planSession.pickingNext = false;
              planSession.statusMsg = null;
              planSession.statusSpec = null;
            } else {
              planSession.pickingNext = !planSession.pickingNext;
              planSession.statusMsg = null;
              planSession.statusSpec = null;
            }
            draw();
            updateHoverBar();
          };
        }
        bar.querySelectorAll('[data-wm-route]').forEach(btn => {
          btn.onclick = () => {
            if (!planSession?.planning || !planSession.plan?.ok || planSession.submitted) return;
            const rk = btn.dataset.wmRoute === 'detour' && planSession.plan.detour ? 'detour' : 'direct';
            planSession.selected = rk;
            draw();
            updateHoverBar();
          };
        });
        if (prevFocusId || prevFocusRoute) {
          const restoreEl = prevFocusId
            ? $(prevFocusId)
            : bar.querySelector(`[data-wm-route="${prevFocusRoute}"]`);
          if (restoreEl && !restoreEl.disabled) {
            try { restoreEl.focus({ preventScroll: true }); } catch (e) {}
          }
        }
        return;
      }
      bar.classList.remove('is-plan-mode');
      if (!hoverTile) {
        bar.classList.remove('is-live');
        let routeHtml = '';
        if (activeRoute && activeRoute.steps > 0) {
          const rLbl = activeRoute.days > 0
            ? i18nT('wm.activeRouteDays', '🧭 远征路线 · {n} 格 · {d} 天')
                .replace('{n}', String(activeRoute.steps))
                .replace('{d}', String(activeRoute.days))
            : i18nT('wm.activeRouteSame', '🧭 远征路线 · {n} 格 · 当日')
                .replace('{n}', String(activeRoute.steps));
          routeHtml = `<span class="wm-hb-right"><span class="wm-route-pill" id="wm-route-pill" data-route-steps="${activeRoute.steps}" data-route-days="${activeRoute.days}">${rLbl}</span></span>`;
        }
        bar.innerHTML = `<span class="wm-hb-info">${i18nT('wm.hoverIdle', '🧭 移动鼠标测绘地块 · 点击瞬移镜头')}</span>${routeHtml}`;
        return;
      }
      const info = describeAtlasTile(hoverTile.x, hoverTile.y, lastTelemetry);
      const ownHtml = info.owner === 'player'
        ? `<span class="wm-own-pill is-ally" data-wm-owner="player">${i18nT('wm.own.player', '👑 我方')}</span>`
        : info.owner === 'enemy'
          ? `<span class="wm-own-pill is-enemy" data-wm-owner="enemy">${i18nT('wm.own.enemy', '☠ 敌方')}</span>`
          : info.owner === 'neutral'
            ? `<span class="wm-own-pill is-neutral" data-wm-owner="neutral">${i18nT('wm.own.neutral', '✦ 中立')}</span>`
            : '';
      let enemyIntentPillHtml = '';
      if (enemyForecasts.length > 0 && isExp(hoverTile.x, hoverTile.y) && world.visible?.[hoverTile.x]?.[hoverTile.y]) {
        const hovObj = world.objects?.get?.(`${hoverTile.x},${hoverTile.y}`);
        if (!world.objects?.get || hovObj?.kind === 'enemyHero') {
          const efMatch = enemyForecasts.find(e => e && e.x === hoverTile.x && e.y === hoverTile.y && e.state);
          if (efMatch) {
            const efCss = resolveEnemyCssCls(efMatch);
            enemyIntentPillHtml = `<span class="wm-enemy-intent-pill is-${escHtmlUi(efCss)}">${escHtmlUi(formatEnemyShortLabel(efMatch))}</span>`;
          }
        }
      }
      const travel = resolveTravelTelemetry(hoverTile.x, hoverTile.y, lastTelemetry);
      let travelHtml = '';
      if (travel && Number.isFinite(travel.estDist)) {
        const daysNum = Number.isFinite(travel.estDays) ? travel.estDays : 0;
        const tLabel = travel.estDist === 0
          ? i18nT('wm.travelSameDay', '当日可达')
          : (daysNum <= 0
              ? i18nT('wm.travelTilesSame', '约 {d} 格 · 当日可达').replace('{d}', String(travel.estDist))
              : i18nT('wm.travelTilesDays', '约 {d} 格 · {days} 天').replace('{d}', String(travel.estDist)).replace('{days}', String(daysNum)));
        travelHtml = `<span class="wm-travel-pill ${daysNum <= 0 ? 'is-same-day' : ''}" data-wm-dist="${travel.estDist}" data-wm-days="${daysNum}">🧭 ${tLabel}</span>`;
      }
      bar.classList.add('is-live');
      bar.innerHTML = `<span class="wm-hb-info"><b>${info.title}</b>${ownHtml}${enemyIntentPillHtml}${info.region ? `<span class="wm-hb-reg">${info.region}</span>` : ''}</span>` +
        `<span class="wm-hb-right">${travelHtml}<span class="wm-hb-coord">(${hoverTile.x}, ${hoverTile.y})</span><span class="wm-hb-hint">${i18nT('wm.hoverClick', '点击瞬移')}</span></span>`;
    };

    const draw = () => {
      const cv = $('wm-canvas');
      if (!cv) return;
      const c = cv.getContext('2d');
      const s = SZ / MW;
      const disc = new Set(state.discoveredRegions || ['royal_heartland']);
      // 优先调用 Wave 15/18/19/25/34/45/48 羊皮纸典藏制图渲染器（支持 filter 聚焦光环、单一数据源疆域水印、live camYaw 航向指针与 hoveredTelemetry）
      const atlasFilterKey = { all: 'all', mine: 'mines', landmark: 'landmarks', enemy: 'enemies', bookmark: 'bookmarks' }[filter] || 'all';
      const camYaw = (typeof world?.camAngle === 'number' && Number.isFinite(world.camAngle))
        ? world.camAngle
        : (typeof opts?.getCamYaw === 'function'
            ? (Number.isFinite(opts.getCamYaw()) ? opts.getCamYaw() : 0)
            : (typeof opts?.camYaw === 'number' && Number.isFinite(opts.camYaw) ? opts.camYaw : 0));
      const selectedRoute = getSelectedPlanRoute();
      const atlasRes = (typeof minimap?.renderToCanvas === 'function')
        ? minimap.renderToCanvas(cv, {
            showPath: true,
            showCompass: true,
            hoverTile,
            discoveredRegions: [...disc],
            showRegionLabels: true,
            grailRevealed: !!grailCoord,
            filter: atlasFilterKey,
            camYaw,
            pathSteps: selectedRoute ? selectedRoute.steps : undefined,
          })
        : null;
      lastTelemetry = hoverTile ? (atlasRes?.hoveredTelemetry || null) : null;
      cv.dataset.grailRevealed = grailCoord ? '1' : '0';
      cv.dataset.grailFocused = (opts?.focusGrail && grailCoord) ? '1' : '0';
      cv.dataset.atlasGrailSeal = atlasRes?.atlasGrailSealDrawn ? '1' : '0';
      cv.dataset.atlasFilter = atlasFilterKey;
      cv.dataset.camYaw = camYaw.toFixed(3);
      // Wave 33: 同步 World Wave 49 Strategic Atlas 活跃远征路线 ETA 遥测（优先单一数据源 atlasPathSteps/atlasPathDays，兼容预合并回退）
      if (atlasRes && typeof atlasRes.atlasPathSteps === 'number' && atlasRes.atlasPathSteps > 0) {
        activeRoute = {
          steps: atlasRes.atlasPathSteps,
          days: Number.isFinite(atlasRes.atlasPathDays) ? atlasRes.atlasPathDays : 1,
        };
      } else {
        const qRoute = (Array.isArray(world.queuedRoute) && world.queuedRoute.length > 0)
          ? world.queuedRoute
          : (Array.isArray(world.path) && world.path.length > 0 ? world.path : null);
        if (qRoute && qRoute.length > 0) {
          const steps = qRoute.length;
          const remMp = Math.max(0, world.hero?.movePoints ?? 10);
          const dayMp = Math.max(1, world.hero?.moveMax ?? 15);
          const days = steps <= remMp ? 0 : (1 + Math.ceil((steps - remMp) / dayMp));
          activeRoute = { steps, days };
        } else {
          activeRoute = null;
        }
      }
      cv.dataset.atlasPathSteps = String(activeRoute?.steps || 0);
      cv.dataset.atlasPathDays = String(activeRoute?.days || 0);
      // Wave 30: 若 World Wave 46 minimap.renderToCanvas 提供单一数据源 atlasDiscoveredCounts，则直接同步筛选页签计数（零重复、零透雾）
      if (atlasRes?.atlasDiscoveredCounts) {
        const dc = atlasRes.atlasDiscoveredCounts;
        const syncMap = { mine: dc.mines, landmark: dc.landmarks, enemy: dc.enemies, bookmark: dc.bookmarks };
        for (const [fk, val] of Object.entries(syncMap)) {
          if (typeof val !== 'number') continue;
          const pill = this.els.modalBox?.querySelector(`.wm-pill[data-wmf="${fk}"]`);
          if (pill) {
            pill.dataset.wmfCnt = String(val);
            const cntEl = pill.querySelector('.wm-filter-cnt');
            if (cntEl) cntEl.textContent = `(${val})`;
            const baseLbl = pill.dataset.wmfLbl || pill.textContent.replace(/\(\d+\)/, '').trim();
            pill.setAttribute('aria-label', `${baseLbl} (${val})`);
          }
        }
      }
      const isCb = typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
      cv.dataset.cbMode = isCb ? '1' : '0';
      const usedAtlas = !!(atlasRes && (filter === 'all' || typeof atlasRes.atlasFilterHighlightCount === 'number'));
      const suppressLegacyRegions = !!(atlasRes && (atlasRes.suppressLegacyRegionLabels || atlasRes.handlesRegionLabels));
      if (!usedAtlas) {
        for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
          const ty = world.type[x][y];
          if (exp && !exp[x][y] && ty !== 'water') {
            c.fillStyle = '#0c111e';
          } else {
            c.fillStyle = TERRAIN[ty] || '#111';
          }
          c.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s));
        }
        // 道路微亮线
        c.fillStyle = 'rgba(214,185,134,0.45)';
        for (const pk of (world.pathTiles || [])) {
          const [px, py] = pk.split(',').map(Number);
          if (!isExp(px, py)) continue;
          c.fillRect(px * s + 1, py * s + 1, Math.max(2, s - 2), Math.max(2, s - 2));
        }

        const vis = world.visible;
        for (const o of objs) {
          if (!isExp(o.x, o.y)) continue;
          if (o.kind === 'enemyHero' && vis && !(vis[o.x] && vis[o.x][o.y])) continue;
          if (filter === 'mine' && o.kind !== 'mine') continue;
          if (filter === 'landmark' && o.kind !== 'landmark' && o.kind !== 'artifact') continue;
          if (filter === 'enemy' && o.kind !== 'monster' && o.kind !== 'enemyHero' && o.kind !== 'enemyCastle') continue;
          if (filter === 'bookmark') continue;

          let col = '#ffe9b0', rad = 3.2;
          if (o.kind === 'castle') { col = isCb ? '#56B4E9' : '#60a5fa'; rad = 5.5; }
          else if (o.kind === 'enemyCastle') { col = isCb ? '#D55E00' : '#ef4444'; rad = 5.5; }
          else if (o.kind === 'monster') { col = isCb ? (o.data.boss ? '#D55E00' : '#E69F00') : (o.data.boss ? '#ff2222' : '#f97316'); rad = o.data.boss ? 5.8 : 3.5; }
          else if (o.kind === 'enemyHero') { col = isCb ? '#E69F00' : '#fb7185'; rad = 4.4; }
          else if (o.kind === 'mine') {
            col = o.data.mine === 'gold'
              ? (isCb ? '#F0E442' : '#fbbf24')
              : (o.data.mine === 'sawmill' ? (isCb ? '#009E73' : '#34d399') : (isCb ? '#56B4E9' : '#7dd3fc'));
            rad = 4.2;
          }
          else if (o.kind === 'artifact') { col = isCb ? '#CC79A7' : '#c084fc'; rad = 4.0; }
          else if (o.kind === 'landmark') {
            col = o.data.landmark === 'grail_site'
              ? (isCb ? '#F0E442' : '#fde047')
              : (o.data.landmark === 'obelisk' ? (isCb ? '#F0E442' : '#facc15') : (isCb ? '#009E73' : '#34d399'));
            rad = o.data.landmark === 'grail_site' ? 6.0 : 4.2;
          }

          c.fillStyle = col;
          c.beginPath();
          c.arc((o.x + 0.5) * s, (o.y + 0.5) * s, rad, 0, Math.PI * 2);
          c.fill();
          if (rad >= 5 || (o.kind === 'mine' && o.data.owned)) {
            c.strokeStyle = o.kind === 'mine' ? '#3b82f6' : '#fff';
            c.lineWidth = 1.4;
            c.stroke();
          }
        }
        // 我方英雄
        for (const ph of (world.playerHeroes || [world.hero])) {
          const isAct = ph === world.hero;
          c.fillStyle = isAct ? '#ffffff' : '#60a5fa';
          c.beginPath();
          c.arc((ph.x + 0.5) * s, (ph.y + 0.5) * s, isAct ? 5.2 : 4.2, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = '#1d4ed8';
          c.lineWidth = 1.8;
          c.stroke();
        }
        // 古金羊皮纸内框装饰线
        c.save();
        c.strokeStyle = 'rgba(212,168,68,0.48)';
        c.lineWidth = 1;
        c.strokeRect(4.5, 4.5, SZ - 9, SZ - 9);
        c.restore();
      }

      // 英雄跨日预设路线虚线与金色目标环
      const qg = world.hero?.queuedGoal;
      if (qg && (qg.x !== world.hero.x || qg.y !== world.hero.y)) {
        c.save();
        c.strokeStyle = 'rgba(253,224,71,0.88)';
        c.lineWidth = 1.8;
        c.setLineDash([5, 4]);
        c.beginPath();
        c.moveTo((world.hero.x + 0.5) * s, (world.hero.y + 0.5) * s);
        c.lineTo((qg.x + 0.5) * s, (qg.y + 0.5) * s);
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.arc((qg.x + 0.5) * s, (qg.y + 0.5) * s, 5.2, 0, Math.PI * 2);
        c.stroke();
        c.restore();
      }
      // 书签菱形
      if (filter === 'all' || filter === 'bookmark') {
        c.fillStyle = '#ffd76b';
        for (const bk of (world.bookmarks || [])) {
          const [bx, by] = bk.split(',').map(Number);
          if (!isExp(bx, by)) continue;
          const cx = (bx + 0.5) * s, cy = (by + 0.5) * s;
          c.beginPath();
          c.moveTo(cx, cy - 5); c.lineTo(cx + 5, cy); c.lineTo(cx, cy + 5); c.lineTo(cx - 5, cy);
          c.closePath(); c.fill();
        }
      }

      // 经典古地图测绘疆域水印（若 minimap.renderToCanvas 已通过单一数据源渲染疆域标签，则严格跳过旧叠加防止 ??? 重影）
      if (!suppressLegacyRegions) {
        const anchors = [
          [0.24, 0.78], [0.50, 0.50], [0.24, 0.24], [0.76, 0.24], [0.76, 0.76],
        ];
        c.save();
        c.font = 'bold 11px "Noto Sans SC", sans-serif';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        for (const [fx, fy] of anchors) {
          const rx = Math.floor(fx * MW), ry = Math.floor(fy * MH);
          const reg = getRegionAt(rx, ry, state.scenario, MW, MH);
          const label = disc.has(reg.id) ? reg.name : '???';
          const px = fx * SZ, py = fy * SZ;
          c.fillStyle = 'rgba(10,8,5,0.68)';
          c.fillText(label, px + 1, py + 1);
          c.fillStyle = disc.has(reg.id) ? 'rgba(255,244,210,0.88)' : 'rgba(180,170,150,0.45)';
          c.fillText(label, px, py);
        }
        c.restore();
      }

      // 滤波视图或无 renderToCanvas 时的黄铜测绘准星回退绘制（保证悬停任意滤镜都有精准十字标尺）
      if (hoverTile && !usedAtlas) {
        const hx = (hoverTile.x + 0.5) * s;
        const hy = (hoverTile.y + 0.5) * s;
        c.save();
        c.strokeStyle = 'rgba(255, 224, 120, 0.92)';
        c.lineWidth = 1.4;
        c.beginPath();
        c.arc(hx, hy, 7.5, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.moveTo(hx - 12, hy); c.lineTo(hx - 4, hy);
        c.moveTo(hx + 4, hy); c.lineTo(hx + 12, hy);
        c.moveTo(hx, hy - 12); c.lineTo(hx, hy - 4);
        c.moveTo(hx, hy + 4); c.lineTo(hx, hy + 12);
        c.stroke();
        c.fillStyle = '#fff8dc';
        c.beginPath();
        c.arc(hx, hy, 1.8, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }

      // Phase 18: 沙盘规划路线叠加与 Slice 4 额外揭雾方向刻度（严格裁切于已探索地块，零迷雾泄露）
      cv.dataset.planMode = planSession?.planning ? '1' : '0';
      cv.dataset.planRoute = selectedRoute ? planSession.selected : '';
      let drawnTicks = 0;
      if (planSession?.planning && planSession.plan?.ok && selectedRoute) {
        const drawW = atlasRes?.width || SZ;
        const drawH = atlasRes?.height || SZ;
        const drawDpr = atlasRes?.atlasDpr || 1;
        const sx = drawW / MW;
        const sy = drawH / MH;
        const cellMin = Math.min(sx, sy);
        const orig = planSession.plan.origin || world.hero;
        const isDetour = planSession.selected === 'detour' && !!planSession.plan.detour;
        const isPerfLow = typeof document !== 'undefined' && !!document.body?.classList?.contains('perf-low');
        c.save?.();
        c.setTransform?.(drawDpr, 0, 0, drawDpr, 0, 0);
        if (exp && typeof c.beginPath === 'function' && typeof c.rect === 'function' && typeof c.clip === 'function') {
          c.beginPath();
          for (let ex = 0; ex < MW; ex++) {
            const col = exp[ex];
            if (!col) continue;
            for (let ey = 0; ey < MH; ey++) {
              if (col[ey]) c.rect(ex * sx, ey * sy, sx, sy);
            }
          }
          c.clip();
        }
        // 直达实线金 vs 绕行虚线青/CB（形状+颜色双重区分）
        if (orig && Array.isArray(selectedRoute.steps) && selectedRoute.steps.length) {
          c.lineCap = 'round';
          c.lineJoin = 'round';
          const traceSteps = (start, steps) => {
            c.beginPath?.();
            c.moveTo?.((start.x + 0.5) * sx, (start.y + 0.5) * sy);
            for (const st of steps) {
              if (exp && !(exp[st.x] && exp[st.x][st.y])) break;
              c.lineTo?.((st.x + 0.5) * sx, (st.y + 0.5) * sy);
            }
          };
          if (isDetour) {
            c.setLineDash?.([5, 4]);
            c.strokeStyle = 'rgba(10, 14, 22, 0.78)';
            c.lineWidth = Math.max(3.0, cellMin * 0.38);
            traceSteps(orig, selectedRoute.steps);
            c.stroke?.();
            c.strokeStyle = isCb ? '#56B4E9' : '#38bdf8';
            c.lineWidth = Math.max(1.8, cellMin * 0.24);
            traceSteps(orig, selectedRoute.steps);
            c.stroke?.();
            c.setLineDash?.([]);
          } else {
            c.setLineDash?.([]);
            c.strokeStyle = 'rgba(14, 10, 6, 0.72)';
            c.lineWidth = Math.max(2.8, cellMin * 0.34);
            traceSteps(orig, selectedRoute.steps);
            c.stroke?.();
            c.strokeStyle = isCb ? '#F0E442' : '#fbbf24';
            c.lineWidth = Math.max(1.6, cellMin * 0.22);
            traceSteps(orig, selectedRoute.steps);
            c.stroke?.();
          }
        }
        // 下一站试算细点线预览（同样严格位于已探索裁切内）
        const ns = planSession.nextStop;
        if (ns?.ok && planSession.plan.target && Array.isArray(ns.steps) && ns.steps.length) {
          const nsEntry = isDetour && ns.detour ? ns.detour : ns.direct;
          c.setLineDash?.([2.5, 3]);
          c.lineCap = 'round';
          c.lineJoin = 'round';
          c.strokeStyle = nsEntry?.reachable
            ? (isCb ? '#F0E442' : '#fde047')
            : (isCb ? '#E69F00' : '#f59e0b');
          c.lineWidth = Math.max(1.4, cellMin * 0.18);
          c.beginPath?.();
          c.moveTo?.((planSession.plan.target.x + 0.5) * sx, (planSession.plan.target.y + 0.5) * sy);
          for (const st of ns.steps) {
            if (exp && !(exp[st.x] && exp[st.x][st.y])) break;
            c.lineTo?.((st.x + 0.5) * sx, (st.y + 0.5) * sy);
          }
          c.stroke?.();
          c.setLineDash?.([]);
        }
        // Slice 4: 额外揭雾方向短刻度（最多 32 枚，低画质自动降级跳过）
        if (!isPerfLow && isDetour && Array.isArray(planSession.plan.extraFrontierTicks) && planSession.plan.extraFrontierTicks.length) {
          const ticks = planSession.plan.extraFrontierTicks.slice(0, 32);
          const tickCol = isCb ? '#56B4E9' : '#38bdf8';
          const tickLen = Math.max(3.5, cellMin * 0.42);
          c.setLineDash?.([]);
          c.lineCap = 'round';
          for (const t of ticks) {
            if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.y)) continue;
            if (!Number.isFinite(t.dx) || !Number.isFinite(t.dy)) continue;
            if (t.x < 0 || t.x >= MW || t.y < 0 || t.y >= MH) continue;
            if (exp && !(exp[t.x] && exp[t.x][t.y])) continue;
            const len = Math.hypot(t.dx, t.dy) || 1;
            const ux = t.dx / len, uy = t.dy / len;
            const axisSpan = Math.abs(ux) >= Math.abs(uy) ? sx : sy;
            const innerSpan = Math.min(tickLen * 0.85, axisSpan * 0.78);
            const cx = (t.x + 0.5) * sx;
            const cy = (t.y + 0.5) * sy;
            const ex = cx + ux * (sx * 0.46);
            const ey = cy + uy * (sy * 0.46);
            const bx = ex - ux * innerSpan;
            const by = ey - uy * innerSpan;
            c.strokeStyle = 'rgba(10, 14, 22, 0.82)';
            c.lineWidth = 3.2;
            c.beginPath?.();
            c.moveTo?.(bx, by);
            c.lineTo?.(ex, ey);
            c.stroke?.();
            c.strokeStyle = tickCol;
            c.lineWidth = 1.6;
            c.beginPath?.();
            c.moveTo?.(bx, by);
            c.lineTo?.(ex, ey);
            c.stroke?.();
            drawnTicks++;
          }
        }
        c.restore?.();
      }
      cv.dataset.planExtraTicks = String(drawnTicks);

      // Phase 19: 沙盘可见敌将下回合确定性动向矢量（零 findPath，严格裁切于已探索地块）
      let drawnEnemyVectors = 0;
      const isPerfLowVec = typeof document !== 'undefined' && !!document.body?.classList?.contains('perf-low');
      if (!planSession?.planning && (filter === 'all' || filter === 'enemy') && !isPerfLowVec && enemyForecasts.length > 0) {
        const drawW = atlasRes?.width || SZ;
        const drawH = atlasRes?.height || SZ;
        const drawDpr = atlasRes?.atlasDpr || 1;
        const sx = drawW / MW;
        const sy = drawH / MH;
        const cellMin = Math.min(sx, sy);
        const vis = world.visible;
        const vecStates = new Set(['engage', 'chase', 'defend', 'raid_mine']);
        const vecCol = isCb ? '#D55E00' : '#fb7185';
        c.save?.();
        c.setTransform?.(drawDpr, 0, 0, drawDpr, 0, 0);
        if (exp && typeof c.beginPath === 'function' && typeof c.rect === 'function' && typeof c.clip === 'function') {
          c.beginPath();
          for (let ex = 0; ex < MW; ex++) {
            const col = exp[ex];
            if (!col) continue;
            for (let ey = 0; ey < MH; ey++) {
              if (col[ey]) c.rect(ex * sx, ey * sy, sx, sy);
            }
          }
          c.clip();
        }
        for (const ef of enemyForecasts) {
          if (!ef || !vecStates.has(ef.state)) continue;
          if (!Array.isArray(ef.nextTurnSteps) || ef.nextTurnSteps.length === 0) continue;
          if (!Number.isFinite(ef.x) || !Number.isFinite(ef.y)) continue;
          if (!isExp(ef.x, ef.y)) continue;
          const originVis = vis ? !!vis[ef.x]?.[ef.y] : isExp(ef.x, ef.y);
          if (!originVis) continue;
          const clippedSteps = [];
          for (const st of ef.nextTurnSteps) {
            if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.y)) break;
            if (!isExp(st.x, st.y)) break;
            clippedSteps.push(st);
          }
          if (clippedSteps.length === 0) continue;
          const last = clippedSteps[clippedSteps.length - 1];
          const prev = clippedSteps.length >= 2 ? clippedSteps[clippedSteps.length - 2] : { x: ef.x, y: ef.y };
          const endX = (last.x + 0.5) * sx;
          const endY = (last.y + 0.5) * sy;
          const prevX = (prev.x + 0.5) * sx;
          const prevY = (prev.y + 0.5) * sy;
          c.setLineDash?.([4, 3]);
          c.lineCap = 'round';
          c.lineJoin = 'round';
          c.strokeStyle = 'rgba(10, 10, 14, 0.72)';
          c.lineWidth = Math.max(2.6, cellMin * 0.30);
          c.beginPath?.();
          c.moveTo?.((ef.x + 0.5) * sx, (ef.y + 0.5) * sy);
          for (const st of clippedSteps) c.lineTo?.((st.x + 0.5) * sx, (st.y + 0.5) * sy);
          c.stroke?.();
          c.strokeStyle = vecCol;
          c.lineWidth = Math.max(1.5, cellMin * 0.20);
          c.beginPath?.();
          c.moveTo?.((ef.x + 0.5) * sx, (ef.y + 0.5) * sy);
          for (const st of clippedSteps) c.lineTo?.((st.x + 0.5) * sx, (st.y + 0.5) * sy);
          c.stroke?.();
          c.setLineDash?.([]);
          const ang = Math.atan2(endY - prevY, endX - prevX);
          const headLen = Math.max(4.5, cellMin * 0.55);
          c.fillStyle = vecCol;
          c.beginPath?.();
          c.moveTo?.(endX, endY);
          c.lineTo?.(endX - headLen * Math.cos(ang - 0.5), endY - headLen * Math.sin(ang - 0.5));
          c.lineTo?.(endX - headLen * Math.cos(ang + 0.5), endY - headLen * Math.sin(ang + 0.5));
          c.closePath?.();
          c.fill?.();
          drawnEnemyVectors++;
        }
        c.restore?.();
      }
      cv.dataset.enemyVectors = String(drawnEnemyVectors);
    };

    const rerenderKeepFocus = () => {
      const prev = this._isRerenderingModal;
      this._isRerenderingModal = true;
      try { render(); } finally { this._isRerenderingModal = prev; }
    };

    const render = () => {
      const en = getLang() === 'en';
      const avail = getPlanAvail();
      const isPlanning = !!(planSession && planSession.planning);
      const planBtnDisabled = !isPlanning && !avail.ok;
      const planBtnLabel = isPlanning
        ? i18nT('wm.plan.exit', '退出规划')
        : i18nT('wm.plan.open', '规划路线');
      const planBtnSpec = planReasonSpec(avail.reason, false);
      const planBtnTitle = planBtnDisabled ? i18nT(planBtnSpec.key, planBtnSpec.fallback) : planBtnLabel;
      const planToggleHtml = avail.visible
        ? `<button type="button" id="btn-wm-plan" class="wm-pill wm-plan-toggle ${isPlanning ? 'active' : ''}" aria-pressed="${isPlanning ? 'true' : 'false'}" aria-label="${escHtmlUi(planBtnTitle)}" title="${escHtmlUi(planBtnTitle)}"${planBtnDisabled ? ' disabled' : ''}>🧭 ${escHtmlUi(planBtnLabel)}</button>`
        : '';
      const canGo = !!(isPlanning && planSession.plan?.ok);
      const goBtnHtml = canGo
        ? `<button type="button" id="btn-wm-plan-go" class="btn-gold btn-primary"${planSession.submitted ? ' disabled' : ''}>${escHtmlUi(i18nT('wm.plan.go', '按此路线出发'))}</button>`
        : '';
      const waypoints = buildWaypoints(en);
      const filters = [
        ['all', i18nT('wm.f.all', '全部标注'), null],
        ['mine', i18nT('wm.f.mine', '矿场'), expMines.length],
        ['landmark', i18nT('wm.f.landmark', '奇观与宝物'), expLandmarksRelics.length],
        ['enemy', i18nT('wm.f.enemy', '敌军与敌堡'), expEnemiesFilter.length],
        ['bookmark', i18nT('wm.f.bookmark', '仅看书签'), expBookmarksCount],
      ];
      const atlasLegendHtml = `
        <div class="wm-atlas-legend-bar" id="wm-atlas-legend">
          <span><i class="wm-dot is-castle" style="background:#60a5fa;border:1px solid #fff"></i>${i18nT('wm.leg.castle', '城堡')}</span>
          <span><i class="wm-dot is-gold" style="background:#fbbf24"></i>${i18nT('wm.leg.gold', '金矿')}</span>
          <span><i class="wm-dot is-sawmill" style="background:#34d399"></i>${i18nT('wm.leg.sawmill', '伐木场')}</span>
          <span><i class="wm-dot is-ore" style="background:#7dd3fc"></i>${i18nT('wm.leg.ore', '矿石')}</span>
          <span><i class="wm-dot is-obelisk" style="background:#fde047"></i>${i18nT('wm.leg.obelisk', '方尖碑')}</span>
          <span><i class="wm-dot is-hero" style="background:#fff;border:1.5px solid #1d4ed8"></i>${i18nT('wm.leg.hero', '英雄')}</span>
        </div>`;
      const expRank = expPct >= 85
        ? (en ? '👑 Royal Cartographer' : '👑 皇家制图大师')
        : expPct >= 55
          ? (en ? '🧭 Grand Explorer' : '🧭 大陆开拓者')
          : expPct >= 25
            ? (en ? '🔭 Frontier Surveyor' : '🔭 边境测绘师')
            : (en ? '🌱 Apprentice Scout' : '🌱 见习斥候');
      this.openModal(
        `<div class="modal-title">${icon('map', 20)} ${i18nT('wm.title', '战略世界沙盘（点击任意处瞬移镜头）')}</div>
         <div class="wm-filters" role="tablist" aria-label="${i18nT('tab.atlasAria', '战略沙盘图层筛选')}">
           ${filters.map(([k, lbl, cnt]) => `<button type="button" role="tab" aria-selected="${filter === k ? 'true' : 'false'}" class="wm-pill ${filter === k ? 'active' : ''}" data-wmf="${k}" data-wmf-lbl="${lbl}" aria-label="${lbl}${cnt != null ? ` (${cnt})` : ''}" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}" ${cnt != null ? `data-wmf-cnt="${cnt}"` : ''}>${lbl}${cnt != null ? ` <span class="wm-filter-cnt">(${cnt})</span>` : ''}</button>`).join('')}${planToggleHtml}
         </div>
         <div class="worldmap-grid">
           <div class="wm-atlas-wrap">
             <canvas id="wm-canvas" class="wm-canvas" width="${SZ}" height="${SZ}" role="img" aria-label="${i18nT('wm.canvasAria', '交互式战略世界沙盘画布：点击任意地块平滑飞跃镜头')}"></canvas>
             <div class="wm-hover-bar" id="wm-hover-bar"><span class="wm-hb-info">${i18nT('wm.hoverIdle', '🧭 移动鼠标测绘地块 · 点击瞬移镜头')}</span></div>
             ${atlasLegendHtml}
           </div>
           <div class="panel-box">
             <h3>${en ? 'Scouted World Intel' : '已探明战场情报'}</h3>
             <div class="wm-legend">
               <div class="wm-leg-row" style="flex-direction:column;align-items:stretch;gap:4px">
                 <div style="display:flex;justify-content:space-between;font-size:11.5px"><span>🗺 ${en ? `Exploration · Realms ${(state.discoveredRegions || ['royal_heartland']).length}/5` : `大陆探索度 · 疆域 ${(state.discoveredRegions || ['royal_heartland']).length}/5`} · <small class="wm-exp-rank">${expRank}</small></span><b style="color:var(--gold)">${expPct}%</b></div>
                 <div style="height:5px;background:rgba(255,255,255,.08);border-radius:3px;overflow:hidden"><div class="wm-exp-fill" style="width:${expPct}%"></div></div>
               </div>
               <div class="wm-leg-row"><span><i class="wm-dot is-hero" style="background:#fff;border:1px solid #2563eb"></i>${en ? 'Allied Heroes' : '我方英雄'}</span><b>${(state.heroes || [state.hero]).length}${en ? '' : ' 位'}</b></div>
               <div class="wm-leg-row"><span><i class="wm-dot is-ore" style="background:#38bdf8"></i>${en ? 'Owned / Scouted Mines' : '已占 / 未占矿场'}</span><b>${expMines.filter(m => m.data.owned).length} / ${expMines.length}</b></div>
               <div class="wm-leg-row"><span><i class="wm-dot is-sawmill" style="background:#34d399"></i>${en ? 'Scouted Landmarks' : '已探明大陆奇观'}</span><b>${expLandmarks.length}${en ? '' : ' 处'}</b></div>
               <div class="wm-leg-row"><span><i class="wm-dot is-enemy" style="background:#f97316"></i>${en ? 'Scouted Enemy Camps' : '已探明敌军据点'}</span><b>${expEnemies.length}${en ? '' : ' 处'}</b></div>
               <div class="wm-leg-row"><span><i class="wm-dot is-obelisk" style="background:#ffd76b"></i>${en ? 'Ancient Obelisks' : '远古方尖碑进度'}</span><b>${state.obelisksVisited || 0}/${state.obeliskTotal || 3}</b></div>
               <div class="wm-leg-row"><span><i class="wm-dot is-gold" style="background:#ffd76b"></i>${en ? 'Map Bookmarks' : '已标记书签'}</span><b>${world.bookmarks ? world.bookmarks.size : 0}${en ? '' : ' 处'}</b></div>
             </div>
             <div style="margin-top:8px">
               <div style="font-size:11px;color:var(--gold);margin-bottom:4px;font-weight:700">🗺 ${en ? 'Five Realms Atlas (Click Discovered to Glide)' : '五大疆域探索图鉴（点击已探明直达）'}</div>
               <div style="display:flex;gap:4px;flex-wrap:wrap">
                 ${[[0.24, 0.78], [0.50, 0.50], [0.24, 0.24], [0.76, 0.24], [0.76, 0.76]].map(([fx, fy]) => {
                   const rx = Math.floor(fx * MW), ry = Math.floor(fy * MH);
                   const rg = getRegionAt(rx, ry, state.scenario, MW, MH);
                   const found = (state.discoveredRegions || ['royal_heartland']).includes(rg.id);
                   return `<button type="button" class="wm-pill ${found ? 'active' : ''}" data-wm-reg="${rx},${ry}" aria-label="${found ? (en ? `Glide camera to ${rg.name}` : `镜头飞跃至${rg.name}`) : (en ? 'Undiscovered region' : '未探明疆域')}" ${found ? '' : 'disabled'} style="font-size:10.5px;padding:2px 7px">${found ? `✔ ${rg.name}` : '🔒 ???'}</button>`;
                 }).join('')}
               </div>
             </div>
             <div style="margin-top:8px">
               <div style="font-size:11px;color:var(--gold);margin-bottom:5px;font-weight:700">${en ? 'Quick Camera Waypoints' : '快捷镜头定位'}</div>
               <div style="display:flex;gap:5px;flex-wrap:wrap">
                 ${waypoints.slice(0, 6).map(wp => `<button type="button" class="btn-gold btn-sm" data-wm-jump="${wp.x},${wp.y}" aria-label="${en ? `Glide camera to ${wp.label} (${wp.x}, ${wp.y})` : `镜头定位至 ${wp.label} (${wp.x}, ${wp.y})`}">${wp.label}</button>`).join('')}
               </div>
             </div>
             <div style="font-size:11.5px;color:var(--text-dim);margin-top:10px;line-height:1.6">
               ${en
                 ? '• Click anywhere on the parchment atlas to smoothly glide the 3D camera.<br>• Long-press any world tile to drop a golden bookmark for multi-day routes.'
                 : '• 点击左侧沙盘任意位置即可将 3D 镜头快速切换至该区域。<br>• 长按大地图地块可插下金色书签，方便跨日规划远征路线。'}
             </div>
           </div>
         </div>
         <div class="modal-btns">${goBtnHtml}<button type="button" id="btn-close-modal" class="btn-gold">${i18nT('wm.close', '关闭沙盘')}</button></div>`
      );
      draw();
      updateHoverBar();
      $('btn-close-modal').onclick = () => this.closeModal();
      const planBtn = $('btn-wm-plan');
      if (planBtn) {
        planBtn.onclick = () => {
          if (planSession?.planning) {
            planSession = null;
          } else {
            const curAvail = getPlanAvail();
            if (!curAvail.ok) return;
            planSession = {
              planning: true,
              pickingNext: false,
              plan: null,
              selected: 'direct',
              nextStop: null,
              statusMsg: null,
              statusSpec: null,
              submitted: false,
            };
          }
          rerenderKeepFocus();
        };
      }
      const goBtn = $('btn-wm-plan-go');
      if (goBtn) {
        goBtn.onclick = () => {
          if (!planSession?.planning || !planSession.plan?.ok || planSession.submitted) return;
          planSession.submitted = true;
          goBtn.disabled = true;
          let res = null;
          try {
            res = planner?.execute?.(planSession.plan, planSession.selected);
          } catch (e) {
            res = { ok: false, reason: 'changed' };
          }
          if (res?.ok) {
            this.closeModal();
            return;
          }
          planSession.plan = null;
          planSession.nextStop = null;
          planSession.pickingNext = false;
          planSession.submitted = false;
          setPlanStatus(res?.reason || 'blocked_mid', false);
          this.toast(getPlanStatusText(), 'warn');
          rerenderKeepFocus();
        };
      }
      this.els.modalBox.querySelectorAll('[data-wmf]').forEach(b => {
        b.onclick = () => { filter = b.dataset.wmf; rerenderKeepFocus(); };
      });
      this.els.modalBox.querySelectorAll('[data-wm-jump]').forEach(b => {
        b.onclick = () => {
          const [jx, jy] = b.dataset.wmJump.split(',').map(Number);
          this.closeModal();
          onJumpTile?.(jx, jy);
        };
      });
      this.els.modalBox.querySelectorAll('[data-wm-reg]').forEach(b => {
        b.onclick = () => {
          const [jx, jy] = b.dataset.wmReg.split(',').map(Number);
          this.closeModal();
          onJumpTile?.(jx, jy);
        };
      });
      const cv = $('wm-canvas');
      if (cv) {
        const clientToAtlasTile = (clientX, clientY) => {
          if (typeof cv.__atlasClientToTile === 'function') {
            const hit = cv.__atlasClientToTile(clientX, clientY);
            const hx = hit?.tx ?? hit?.x;
            const hy = hit?.ty ?? hit?.y;
            if (Number.isFinite(hx) && Number.isFinite(hy)) {
              return {
                x: Math.max(0, Math.min(MW - 1, Math.floor(hx))),
                y: Math.max(0, Math.min(MH - 1, Math.floor(hy))),
              };
            }
          }
          const r = cv.getBoundingClientRect();
          if (!r.width || !r.height) return null;
          const st = getComputedStyle(cv);
          const ow = cv.offsetWidth || r.width;
          const oh = cv.offsetHeight || r.height;
          const sx = ow > 0 ? (r.width / ow) : 1;
          const sy = oh > 0 ? (r.height / oh) : 1;
          const bL = parseFloat(st.borderLeftWidth) || cv.clientLeft || 0;
          const bR = parseFloat(st.borderRightWidth) || bL;
          const bT = parseFloat(st.borderTopWidth) || cv.clientTop || 0;
          const bB = parseFloat(st.borderBottomWidth) || bT;
          const padL = parseFloat(st.paddingLeft) || 0;
          const padR = parseFloat(st.paddingRight) || 0;
          const padT = parseFloat(st.paddingTop) || 0;
          const padB = parseFloat(st.paddingBottom) || 0;
          const cLeft = r.left + (bL + padL) * sx;
          const cTop = r.top + (bT + padT) * sy;
          const cW = Math.max(1, r.width - (bL + bR + padL + padR) * sx);
          const cH = Math.max(1, r.height - (bT + bB + padT + padB) * sy);
          return {
            x: Math.max(0, Math.min(MW - 1, Math.floor(((clientX - cLeft) / cW) * MW))),
            y: Math.max(0, Math.min(MH - 1, Math.floor(((clientY - cTop) / cH) * MH))),
          };
        };
        cv.onmousemove = e => {
          const hit = clientToAtlasTile(e.clientX, e.clientY);
          if (!hit) return;
          const { x: tx, y: ty } = hit;
          cv.dataset.hoverTile = `${tx},${ty}`;
          if (hoverTile && hoverTile.x === tx && hoverTile.y === ty) return;
          hoverTile = { x: tx, y: ty };
          draw();
          if (!planSession?.planning) updateHoverBar();
        };
        cv.onmouseleave = () => {
          delete cv.dataset.hoverTile;
          if (!hoverTile) return;
          hoverTile = null;
          draw();
          if (!planSession?.planning) updateHoverBar();
        };
        cv.onclick = e => {
          const hit = clientToAtlasTile(e.clientX, e.clientY);
          if (!hit) return;
          if (planSession?.planning) {
            if (planSession.submitted) return;
            if (planSession.pickingNext && planSession.plan?.ok && planSession.plan.canPreviewNext) {
              const res = planner?.evaluateNextStop?.(planSession.plan, hit.x, hit.y);
              planSession.pickingNext = false;
              if (res?.ok) {
                planSession.nextStop = res;
                planSession.statusMsg = null;
                planSession.statusSpec = null;
              } else {
                planSession.nextStop = null;
                setPlanStatus(res?.reason, true);
              }
              draw();
              updateHoverBar();
              return;
            }
            const res = planner?.buildOptions?.(hit.x, hit.y);
            planSession.pickingNext = false;
            planSession.nextStop = null;
            planSession.submitted = false;
            if (res?.ok) {
              planSession.plan = res;
              planSession.selected = 'direct';
              planSession.statusMsg = null;
              planSession.statusSpec = null;
            } else {
              planSession.plan = null;
              setPlanStatus(res?.reason, false);
            }
            rerenderKeepFocus();
            return;
          }
          this.closeModal();
          onJumpTile?.(hit.x, hit.y);
        };
      }
      updateHoverBar();
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 大地图战略冒险魔法面板（四系元素魔典筛选 + 实时效用精算 + 魔晶徽章） ----------
  openAdventureSpells(state, onCast, castles = [], opts = {}) {
    playUiSfx('scroll_open');
    const h = state.hero;
    const mageTier = state.buildings?.mage_guild_3 ? 3 : (state.buildings?.mage_guild_2 ? 2 : 1);
    const curWeek = Math.floor((state.day - 1) / 7) + 1;
    const allAdv = Object.values(ADVENTURE_SPELLS);
    const highlightSpell = opts?.highlightSpell || null;
    let autoFocusPending = !!highlightSpell;
    const advCounts = { all: allAdv.length, fire: 0, water: 0, air: 0, earth: 0 };
    for (const sp of allAdv) {
      if (sp.school in advCounts) advCounts[sp.school]++;
    }
    let curSchool = 'all';

    const advPotency = (sp) => {
      const en = getLang() === 'en';
      switch (sp.id) {
        case 'haste_march': return en ? 'Effect: +5 Move Points today' : '实算效用：立即恢复 +5 移动力';
        case 'view_earth': return en ? 'Effect: Reveals all Mines, Obelisks & Vaults' : '实算效用：揭晓全岛矿脉 / 方尖碑 / 宝库';
        case 'view_air': return en ? 'Effect: Clears 12-tile Fog Radius' : '实算效用：永久驱散周围 12 格战争迷雾';
        case 'town_portal': return castles.length > 1
          ? (en ? `Effect: Teleport to any of ${castles.length} Castles` : `实算效用：自由瞬移至 ${castles.length} 座掌控城堡`)
          : (en ? 'Effect: Instant Teleport to Home Castle' : '实算效用：瞬间跃迁回王国主城');
        case 'summon_guard': {
          const uName = state.barracksUpgraded ? (en ? '8 Halberdiers' : '8 名精锐枪兵') : (en ? '8 Pikemen' : '8 名枪兵');
          return en ? `Effect: Summons ${uName} (Weekly)` : `实算效用：隔空增援 ${uName}（每周一次）`;
        }
        case 'dimension_door': return en ? 'Effect: Blink up to 6 tiles across terrain' : '实算效用：6 格穿障瞬移（每日一次）';
        default: return '';
      }
    };

    const render = () => {
      this.hideTooltip();
      const en = getLang() === 'en';
      const pills = [
        ['all', i18nT('school.all', '全部')],
        ['fire', i18nT('school.fire', '火系')],
        ['water', i18nT('school.water', '水系')],
        ['air', i18nT('school.air', '气系')],
        ['earth', i18nT('school.earth', '土系')],
      ].map(([sk, lb]) => `<button type="button" role="tab" aria-selected="${curSchool === sk ? 'true' : 'false'}" aria-label="${lb} (${advCounts[sk] || 0})" class="wm-pill gr-school-pill ${sk !== 'all' ? `sp-school-${sk}` : ''} ${curSchool === sk ? 'active' : ''}" data-adv-school="${sk}" title="${i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签')}">${sk === 'all' ? '✦ ' : icon(sk, 11) + ' '}${lb}<small class="gr-pill-cnt">${advCounts[sk] || 0}</small></button>`).join('');

      const isAdvCastable = (sp) => {
        const uOk = sp.tier <= mageTier || (sp.archmageFreeTier && h.classId === 'archmage');
        const uDaily = sp.daily && (sp.id === 'dimension_door' ? h._dimDoorDay === state.day : h._hasteDay === state.day);
        const uWeekly = sp.weekly && state._summonWeek === curWeek;
        return uOk && !uDaily && !uWeekly && h.mp >= sp.cost;
      };
      const activeHighlight = (highlightSpell && allAdv.some(sp => sp.id === highlightSpell && isAdvCastable(sp)))
        ? highlightSpell
        : null;
      const list = allAdv.filter(sp => curSchool === 'all' || sp.school === curSchool);
      if (activeHighlight) {
        list.sort((a, b) => (a.id === activeHighlight ? -1 : b.id === activeHighlight ? 1 : 0));
      }
      const cards = list.map(sp => {
        const idx = allAdv.indexOf(sp);
        const isRec = !!(activeHighlight && sp.id === activeHighlight);
        const unlocked = sp.tier <= mageTier || (sp.archmageFreeTier && h.classId === 'archmage');
        const usedDaily = sp.daily && (sp.id === 'dimension_door' ? h._dimDoorDay === state.day : h._hasteDay === state.day);
        const usedWeekly = sp.weekly && state._summonWeek === curWeek;
        const noMp = h.mp < sp.cost;
        const mpDeficit = Math.max(0, sp.cost - (h.mp || 0));
        const dis = !unlocked || usedDaily || usedWeekly || noMp;
        const multiPortal = sp.id === 'town_portal' && castles.length > 1;
        const needMpTxt = i18nT('adv.needMp', '还差 {n} 魔力').replace('{n}', String(mpDeficit));
        const status = !unlocked ? (en ? `Need Guild Lv.${sp.tier}` : `需魔法塔 ${sp.tier} 级`)
          : usedDaily ? (en ? 'Used Today' : '今日已施放')
          : usedWeekly ? (en ? 'Used This Week' : '本周已施放')
          : noMp ? needMpTxt
          : multiPortal ? (en ? `Pick Castle (${castles.length})` : `选择城堡 (${castles.length} 座)`)
          : (en ? 'Cast Now' : '立即施放');
        const costCls = !unlocked ? 'is-locked' : (noMp ? 'sp-cost-short' : '');
        const potTxt = advPotency(sp);
        const deficitBadge = (unlocked && !usedDaily && !usedWeekly && noMp)
          ? `<span class="adv-mp-deficit" data-mp-deficit="${mpDeficit}">${needMpTxt}</span>`
          : '';
        const recBadge = isRec
          ? `<span class="adv-rec-badge">${i18nT('adv.recommended', '推荐补救')}</span>`
          : '';
        const spDisp = advSpellName(sp.id, sp.name);
        const advAria = !unlocked
          ? (en ? `${spDisp} locked: requires Mage Guild Lv.${sp.tier}` : `${spDisp}未解锁：需魔法塔 ${sp.tier} 级`)
          : usedDaily
            ? (en ? `${spDisp} already used today` : `${spDisp}今日已施放`)
            : usedWeekly
              ? (en ? `${spDisp} already used this week` : `${spDisp}本周已施放`)
              : noMp
                ? (en ? `Cannot cast ${spDisp}: need ${mpDeficit} more MP` : `无法施放${spDisp}：还差 ${mpDeficit} 魔力`)
                : (en ? `Cast ${spDisp} (${sp.cost} MP)` : `施放${spDisp}（耗魔 ${sp.cost}）`);
        return `<div class="card adv-spell-card sp-school-${sp.school} ${isRec ? 'is-recommended-spell' : ''} ${!unlocked ? 'card-built is-locked' : ''} ${dis && unlocked ? 'is-unaffordable' : ''} ${noMp && unlocked ? 'is-short-mp' : ''}" data-adv-school-card="${sp.school}">
          <div>
            <div class="sp-head" style="margin-bottom:4px">
              <b class="sp-name-wrap"><kbd class="sp-key">${idx + 1}</kbd><span class="sp-school-orb sp-orb-${sp.school}">${icon(sp.school, 13)}</span> ${spDisp}</b>
              <span class="sp-cost sp-cost-pill ${costCls}">◆ ${sp.cost} MP</span>
            </div>
            <div class="sp-meta-row" style="margin-bottom:4px">
              <span class="sp-tier-chip">${schoolLabel(sp.school, SCHOOL_NAME[sp.school] || sp.school)}</span>
              <span class="sp-tier-chip">T${sp.tier}</span>
              ${sp.archmageFreeTier && h.classId === 'archmage' ? `<span class="sp-scope sp-scope-all">${en ? 'Archmage Mastery' : '大法师天生精通'}</span>` : ''}
              ${recBadge}
              ${deficitBadge}
            </div>
            <div class="card-stats">${advSpellDesc(sp.id, sp.desc)}${multiPortal ? (en ? '<br><b style="color:#38bdf8">★ Expert Portal: Teleport freely to any controlled castle!</b>' : '<br><b style="color:#38bdf8">★ 专家回城：可自由瞬移至主城或光复要塞！</b>') : ''}</div>
            ${potTxt ? `<div class="sp-exact">✦ ${potTxt}</div>` : ''}
          </div>
          <div class="card-btns" style="margin-top:8px">
            <button type="button" data-adv="${sp.id}" data-adv-num="${idx + 1}" data-adv-deficit="${(unlocked && !usedDaily && !usedWeekly && noMp) ? mpDeficit : 0}" class="${dis ? '' : 'btn-primary'}" ${dis ? 'disabled' : ''} aria-label="${advAria}">${status}</button>
          </div>
        </div>`;
      }).join('') || `<div class="barracks" style="justify-content:center;grid-column:1/-1"><span>${i18nT('adv.emptySchool', '该学派暂无战略冒险法术，点击「全部」浏览全集')}</span></div>`;

      const mpMaxSafe = Math.max(1, h.mpMax || 10);
      const mpCur = Math.max(0, h.mp || 0);
      const mpOver = mpCur > mpMaxSafe;
      const mpPct = Math.max(0, Math.min(100, Math.round((mpCur / mpMaxSafe) * 100)));
      const mpTone = mpOver ? 'is-over' : (mpCur < 4 ? 'is-low' : 'is-ok');
      const manaBarHtml = `
        <div id="adv-mana-bar" class="adv-mana-bar ${mpTone}">
          <div class="adv-mp-head">
            <span class="adv-mp-lbl">${icon('mana', 14)} <b>MP ${mpCur}/${mpMaxSafe}</b>${mpOver ? ` <span class="adv-mp-over-tag">${i18nT('adv.overcharged', '⚡ 超载魔力')}</span>` : ''}</span>
            <span class="adv-mp-meta">${en ? `Mage Guild Lv.${mageTier}` : `魔法塔 Lv.${mageTier}`} · <kbd class="adv-hk-badge">1–6</kbd> ${i18nT('adv.quickHint', '快捷施法')}</span>
          </div>
          <div class="adv-mp-track"><span class="adv-mp-fill ${mpTone}" style="width:${mpPct}%"></span></div>
        </div>`;

      this.openModal(
        `<div class="modal-title">${icon('book', 20)} ${i18nT('adv.title', '战略冒险法术')} · ${heroShortName(h)}</div>
         ${manaBarHtml}
         <div class="wm-filters gr-filters" id="adv-school-filters" role="tablist" aria-label="${i18nT('tab.advAria', '冒险法术学派筛选')}" style="margin-bottom:10px">${pills}</div>
         <div class="cards-wide">${cards}</div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button></div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      this.els.modalBox.querySelectorAll('[data-adv-school]').forEach(btn => {
        btn.onclick = () => { autoFocusPending = false; playRichSfx('parchment'); curSchool = btn.dataset.advSchool || 'all'; render(); };
      });
      this.els.modalBox.querySelectorAll('[data-adv]').forEach(btn => {
        btn.onclick = () => {
          if (onCast?.(btn.dataset.adv)) this.closeModal();
        };
      });
      const shouldAutoFocus = autoFocusPending && !this._isRerenderingModal;
      autoFocusPending = false;
      if (shouldAutoFocus && activeHighlight) {
        const recBtn = this.els.modalBox?.querySelector(`[data-adv="${activeHighlight}"]`);
        if (recBtn && !recBtn.disabled) {
          requestAnimationFrame(() => {
            if (recBtn.isConnected && !recBtn.disabled) recBtn.focus({ preventScroll: true });
          });
        }
      }
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 专家回城术：多城堡时空传送目的地选择器 ----------
  openTownPortalPicker(castles, onPick) {
    const en = getLang() === 'en';
    const cards = castles.map((c, idx) => {
      const cName = en ? (c.captured ? `Liberated Bastion #${idx}` : 'Royal Capital') : c.name;
      return `
      <div class="skill-card choice-card" role="tab" tabindex="0" data-tp-idx="${idx}" data-choice-num="${idx + 1}" aria-label="${en ? `Teleport to ${cName} (${c.x}, ${c.y})` : `传送至${cName} (${c.x}, ${c.y})`}" style="cursor:pointer">
        <div class="skill-name"><kbd class="sp-key">${idx + 1}</kbd>${icon(c.captured ? 'sword' : 'crown', 17)} ${cName}</div>
        <div class="skill-desc">${c.captured ? (en ? 'Liberated forward bastion (rapid strike north & dragon wastes)' : '已光复的前线战略要塞（可快速突袭黑龙巢穴与远征北部疆域）') : (en ? 'Royal Capital (Town Hall, Elite Barracks, Grail & Tavern)' : '王国主城（支持修建建筑、进阶皇家精锐、参悟圣杯与酒馆招贤）')} · ${en ? 'Tile' : '坐标'} (${c.x}, ${c.y})</div>
      </div>`;
    }).join('');
    this.openModal(
      `<div class="modal-title">${icon('magic', 20)} ${en ? 'Expert Town Portal · Choose Destination' : '专家回城术 · 选择时空门目的地'}</div>
       <div class="modal-res">${en ? `You control <b>${castles.length}</b> castles — choose one to teleport instantly!` : `你已掌控 <b>${castles.length}</b> 座城堡，可任选其一瞬间跃迁！`}</div>
       <div class="skill-cards" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.tpAria', '时空门城堡目的地选择')}">${cards}</div>
       <div class="modal-btns"><button type="button" id="btn-close-tp" class="btn-gold">${en ? 'Cancel' : '取消'}</button></div>`
    );
    $('btn-close-tp').onclick = () => this.closeModal();
    this.els.modalBox.querySelectorAll('[data-tp-idx]').forEach(el => {
      el.onclick = () => onPick?.(castles[Number(el.dataset.tpIdx)]);
    });
    this._modalRerender = () => this.openTownPortalPicker(castles, onPick);
  }

  // ---------- 经典 H3 弱怪外交招安 / 逃散交涉 ----------
  openDiplomacyOffer(obj, canJoin, onChoice) {
    const lang = getLang();
    const en = lang === 'en';
    const dp = calcDiplomacyPreview(obj, canJoin, lang);
    const lead = obj?.data?.stacks?.[0];
    const opt1Id = dp.canJoin ? 'dip-join' : 'dip-flee';
    const opt1Cls = dp.canJoin ? 'is-gold' : 'is-sky';
    const opt1Aria = `1. ${dp.option1.action} — ${dp.option1.gain} · ${dp.option1.tradeoff}`;
    const opt2Aria = `2. ${dp.option2.action} — ${dp.option2.gain} · ${dp.option2.risk}`;
    this.openModal(
      `<div class="choice-crest-head">
         <div class="choice-crest-orb">${lead ? unitBadge(lead.type, 34) : icon('crown', 24)}</div>
         <div class="modal-title ev-modal-title">${escHtmlUi(en ? 'Enemies Cower in Awe!' : '敌军闻风丧胆！')}</div>
         <div class="modal-res ev-story-line">${escHtmlUi(dp.subtitle)}</div>
       </div>
       <div class="skill-cards dip-choice-grid" role="tablist" data-kbd-mode="focus" aria-label="${escHtmlUi(i18nT('tab.diplomacyAria', '外交交涉抉择'))}">
         <div class="skill-card choice-card dip-choice-card ${opt1Cls}" id="${opt1Id}" role="tab" tabindex="0" data-dip-num="1" aria-label="${escHtmlUi(opt1Aria)}">
           <div class="skill-name"><kbd class="sp-key">1</kbd><span class="ev-action-txt">${escHtmlUi(dp.option1.action)}</span></div>
           <div class="ev-gain-line">${escHtmlUi(dp.option1.gain)}</div>
           <div class="ev-cost-line is-cost">${escHtmlUi(dp.option1.tradeoff)}</div>
         </div>
         <div class="skill-card choice-card dip-choice-card is-crimson" id="dip-fight" role="tab" tabindex="0" data-dip-num="2" aria-label="${escHtmlUi(opt2Aria)}">
           <div class="skill-name"><kbd class="sp-key">2</kbd><span class="ev-action-txt">${escHtmlUi(dp.option2.action)}</span></div>
           <div class="ev-gain-line">${escHtmlUi(dp.option2.gain)}</div>
           <div class="ev-risk-line">${escHtmlUi(dp.option2.risk)}</div>
         </div>
       </div>
       <div class="modal-key-hint">${escHtmlUi(formatChoiceKeyHint(2, lang))}</div>`
    );
    let picked = false;
    const fire = (choice) => {
      if (picked) return;
      picked = true;
      playRichSfx('ui_tab');
      this.closeModal();
      onChoice(choice);
    };
    const bj = $('dip-join');
    if (bj) bj.onclick = () => fire('join');
    const bf = $('dip-flee');
    if (bf) bf.onclick = () => fire('flee');
    const bk = $('dip-fight');
    if (bk) bk.onclick = () => fire('fight');
    this._bindMandatoryChoiceEsc('.skill-card:not(.disabled)', 2);
    this._modalRerender = () => this.openDiplomacyOffer(obj, canJoin, onChoice);
  }

  // ---------- 双英雄大地图近距会师：部队与宝物交接面板 ----------
  openHeroExchange(state, otherIdx, onChange) {
    const render = () => {
      const en = getLang() === 'en';
      const hA = state.hero;
      const hB = state.heroes[otherIdx];
      if (!hA || !hB || hA === hB) { this.closeModal(); return; }
      const renderCol = (h, target, sideTag) => {
        const hDisp = en ? heroShortName(h) : (h.name || '英雄').split(' · ')[0];
        const armyRows = h.army.map((a, idx) => {
          const t = UNITS[a.type];
          const uDisp = unitName(a.type, t.name);
          const canSend = h.army.length > 1 && (target.army.some(x => x.type === a.type) || target.army.length < 7);
          const btnTxt = sideTag === 'a' ? (en ? 'Send Right →' : '调往右侧 →') : (en ? '← Send Left' : '← 调往左侧');
          return `<div class="army-manage-row">
            <div style="display:flex;align-items:center;gap:6px">${unitBadge(a.type, 16)}<b>${uDisp}</b> x${a.count}</div>
            <button type="button" class="btn-gold btn-sm" data-ex-army="${sideTag}:${idx}" ${canSend ? '' : 'disabled'} aria-label="${en ? `Transfer ${uDisp} from ${hDisp}` : `调遣${hDisp}的${uDisp}`}">${btnTxt}</button>
          </div>`;
        }).join('');
        const artRows = (h.artifacts || []).map((ak, idx) => {
          const def = ARTIFACTS_FULL[ak] || { name: ak, desc: '' };
          const aDisp = artifactName(ak, def.name);
          const aDesc = artifactDesc(ak, def.desc);
          const brief = aDesc ? aDesc.split(/[，,;]/)[0] : '';
          const btnTxt = sideTag === 'a' ? (en ? 'Give →' : '移交 →') : (en ? '← Give' : '← 移交');
          return `<div class="army-manage-row" title="${aDesc || aDisp}">
            <span style="font-size:12px;color:var(--gold)">★ ${aDisp} <small style="color:var(--text-dim)">${brief ? `(${brief})` : ''}</small></span>
            <button type="button" class="btn-gold btn-sm" data-ex-art="${sideTag}:${idx}" aria-label="${en ? `Transfer ${aDisp} from ${hDisp}` : `移交${hDisp}的${aDisp}`}">${btnTxt}</button>
          </div>`;
        }).join('') || `<div style="font-size:11.5px;color:var(--text-dim)">${en ? 'No relics equipped' : '无携带宝物'}</div>`;
        return `<div class="panel-box">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">
            ${heroPortrait(h.classId, 34)}
            <div><b style="color:var(--gold)">${hDisp} Lv.${h.level}</b><div style="font-size:11px;color:var(--text-dim)">${en ? `ATK ${h.atk} DEF ${h.def} MP ${h.mp}/${h.mpMax} · ` : `攻${h.atk} 防${h.def} 魔${h.mp}/${h.mpMax} · `}<b style="color:#fde68a">⚔ ${en ? 'Power ' : '战力 '}${evalArmyPower(h.army)}</b></div></div>
          </div>
          <h3>${en ? 'Army Stacks' : '部队编组'}</h3>${armyRows}
          <h3 style="margin-top:10px">${en ? 'Equipped Relics' : '随身宝物'}</h3>${artRows}
        </div>`;
      };
      const hADisp = en ? heroShortName(hA) : (hA.name || '英雄').split(' · ')[0];
      const hBDisp = en ? heroShortName(hB) : (hB.name || '英雄').split(' · ')[0];
      const planA = planHeroRally(hA, hB);
      const planB = planHeroRally(hB, hA);
      const rallyTip = escHtmlUi(i18nT('army.btn.rallyTip', '跨双英雄合并去重，前 7 强栈归主将并智能匹配阵型，副将保留最弱护卫栈'));
      const rallyBarHtml = `<div class="ex-rally-bar">
        <button type="button" id="btn-ex-rally-a" class="btn-gold btn-sm" ${planA.ok ? '' : 'disabled'} title="${rallyTip}">${i18nT('army.btn.rallyTo', '⚔ 主力集结至{hero}').replace('{hero}', hADisp)}</button>
        <button type="button" id="btn-ex-rally-b" class="btn-gold btn-sm" ${planB.ok ? '' : 'disabled'} title="${rallyTip}">${i18nT('army.btn.rallyTo', '⚔ 主力集结至{hero}').replace('{hero}', hBDisp)}</button>
      </div>`;
      this.openModal(
        `<div class="modal-title">${icon('hero', 20)} ${en ? 'Hero Meeting · Army & Relic Exchange' : '英雄会师 · 部队与宝物交接'}</div>
         ${rallyBarHtml}
         <div class="hero-sheet-grid">${renderCol(hA, hB, 'a')}${renderCol(hB, hA, 'b')}</div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${en ? 'Finish Exchange' : '完成交接'}</button></div>`
      );
      $('btn-close-modal').onclick = () => { this.closeModal(); onChange(); };
      const rerenderKeepFocus = () => {
        const prev = this._isRerenderingModal;
        this._isRerenderingModal = true;
        try { render(); } finally { this._isRerenderingModal = prev; }
      };
      const doRally = (target, other) => {
        const res = planHeroRally(target, other);
        if (!res.ok) return;
        target.army = res.mainArmy;
        target.formation = res.mainFormation;
        other.army = res.subArmy;
        const tDisp = en ? heroShortName(target) : (target.name || '英雄').split(' · ')[0];
        playRichSfx('formation');
        this.toast(
          i18nT('army.toast.rallyDone', '⚔ 主力已集结至【{hero}】（战力 {p0}→{p1}）')
            .replace('{hero}', tDisp)
            .replace('{p0}', String(res.beforePower))
            .replace('{p1}', String(res.afterPower)),
          'good'
        );
        onChange();
        rerenderKeepFocus();
      };
      const rallyABtn = $('btn-ex-rally-a');
      if (rallyABtn) rallyABtn.onclick = () => doRally(hA, hB);
      const rallyBBtn = $('btn-ex-rally-b');
      if (rallyBBtn) rallyBBtn.onclick = () => doRally(hB, hA);
      this.els.modalBox.querySelectorAll('[data-ex-army]').forEach(btn => {
        btn.onclick = () => {
          const [side, idxStr] = btn.dataset.exArmy.split(':');
          const src = side === 'a' ? hA : hB, dst = side === 'a' ? hB : hA;
          const idx = Number(idxStr);
          if (src.army.length <= 1 || !src.army[idx]) return;
          const st = src.army[idx];
          const ex = dst.army.find(x => x.type === st.type);
          if (!ex && dst.army.length >= 7) return;
          src.army.splice(idx, 1);
          if (ex) ex.count += st.count; else dst.army.push(st);
          playRichSfx('ui_tab');
          onChange();
          rerenderKeepFocus();
        };
      });
      this.els.modalBox.querySelectorAll('[data-ex-art]').forEach(btn => {
        btn.onclick = () => {
          const [side, idxStr] = btn.dataset.exArt.split(':');
          onChange('transferArtifact', side === 'a' ? hA : hB, side === 'a' ? hB : hA, Number(idxStr));
          rerenderKeepFocus();
        };
      });
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 快捷键速查浮层（F1 随时唤出，浮雕中世纪键帽 <kbd> 双栏速查 + 手柄键位） ----------
  openHotkeyCheatsheet() {
    playUiSfx('scroll_open');
    const render = () => {
      const en = getLang() === 'en';
      const keysHtml = (arr) => arr.map(k => `<kbd class="hk-key">${k}</kbd>`).join('<span class="hk-sep">/</span>');
      const mapRows = en ? [
        [['WASD', 'Q·E'], i18nT('cam.orbitDesc', 'Smooth Camera Pan / Q & E Orbit Rotation')],
        [['C'], 'Enter Castle (Panorama / Build / Recruit / Tavern)'],
        [['H'], 'Hero Sheet, Skills, Relic Sets & Army Split'],
        [['M', '1–6'], 'Adventure Magic Grimoire & Quick-Cast (Keys 1–6)'],
        [['T'], 'Interactive Full-Screen Strategic World Atlas'],
        [['K', 'B'], 'Kingdom Overview & Chronicle / Encyclopedia Codex'],
        [['Tab', '1–3', 'N'], 'Switch Active Hero (Skips Resting) / Jump to Ready Hero'],
        [['Z'], 'Rest / Wake Hero (Camp Lantern Cue)'],
        [['G', 'Ctrl+Z', 'Space'], 'Resume Route / Undo Last Step / End Turn'],
        [['F', 'Home', 'Hold'], 'Focus Active Hero / Center on Castle / Golden Bookmark'],
        [['P', 'F1'], 'Pure Photo Mode (Hide HUD) / Hotkeys Reference'],
      ] : [
        [['WASD', 'Q·E'], i18nT('cam.orbitDesc', '平滑平移镜头 / Q·E 键丝滑环绕旋转视角')],
        [['C', '点城'], '进入城堡（全景/建设/招兵/酒馆）'],
        [['H'], '英雄档案、技能、宝物套装与分兵'],
        [['M', '1–6'], '战略冒险法术魔典与 1–6 键快捷施放'],
        [['T'], '全屏交互式战略世界沙盘'],
        [['K', 'B'], '王国总览与编年史 / 百科图鉴'],
        [['Tab', '1–3', 'N'], '切换多英雄（自动跳过休整） / 跳至有移动力英雄'],
        [['Z'], '休整 / 唤醒英雄（营地琥珀灯环提示）'],
        [['G', 'Ctrl+Z', '空格'], '继续跨日预设路线 / 撤销上步 / 结束回合'],
        [['F', 'Home', '长按'], '定位当前英雄 / 镜头回城 / 标记或取消金色书签'],
        [['P', 'F1'], '纯净摄影模式（隐藏 HUD）/ 快捷键速查指南'],
      ];
      const batRows = en ? [
        [['R1 Click'], i18nT('hk.tacticsDesc', 'Pre-battle Tactics: Swap allies or move to cols 1–2 · Flanking +12%')],
        [['Hover'], 'Pick Melee Approach Angle (Charge / Flanking / Breath)'],
        [['W', 'D'], `Wait (Act Later) / Defend (+${Math.round(((DIFF?.defendBonus || 1.20) - 1) * 100)}% DEF)`],
        [['S', '1–6'], 'Open Combat Spellbook & Quick-Cast Spells (Keys 1–6)'],
        [['E'], 'Cast Hero Class Signature Ultimate (1/Battle)'],
        [['A', 'Q'], 'Toggle AI Auto-Battle / Quick Resolve'],
        [['I', 'RMB'], 'Inspect Live Stack Stats, Sets & Damage Totals'],
        [['V', 'L', 'T'], 'Cycle 3 Camera Angles / Combat Log / Danger Zone'],
        [['F', 'R'], 'Cycle 1x–3x Battle Speed / Tactical Retreat'],
        [['1–3', '←·→', 'Enter·Esc'], 'Quick-Pick Cards · Tablist Navigation · Confirm / Close'],
      ] : [
        [['首回合点友'], i18nT('hk.tacticsDesc', '战前战术布阵：自由换位或调整至前两列 · 侧翼近战触发夹击+12%')],
        [['悬停方位'], '选择不同切入格（触发冲锋 / 夹击包抄+12% / 躲龙息）'],
        [['W', 'D'], `等待后置行动 / 磐石防御 (+${Math.round(((DIFF?.defendBonus || 1.20) - 1) * 100)}% 防)`],
        [['S', '1–6'], '打开战斗魔法书 · 1–6 键快速施放元素法术'],
        [['E'], '发动当前职业专属战场绝技（每战一次）'],
        [['A', 'Q'], '切换 AI 自动战斗 / 快速演算'],
        [['I', '右键'], '查看部队实时战术档案、套装与输出统计'],
        [['V', 'L', 'T'], '切换 3 档镜头 / 战斗日志 / 全局敌军危险域'],
        [['F', 'R'], '循环切换 1x–3x 战斗倍速 / 战术撤退'],
        [['1–3', '←·→', 'Enter·Esc'], '升级与奇遇速选 · 页签方向键导航 · 确认 / 关闭弹窗'],
      ];
      const renderRows = rows => rows.map(([ks, v]) =>
        `<div class="hk-row"><span class="hk-keys">${keysHtml(ks)}</span><span class="hk-desc">${v}</span></div>`
      ).join('');
      this.openModal(
        `<div class="modal-title">${icon('book', 20)} ${i18nT('hk.title', '快捷键与核心机制速查 (F1)')}</div>
         <div class="hero-sheet-grid hk-grid">
           <div class="panel-box hk-panel">
             <h3>${icon('map', 14)} ${en ? 'World Map Strategic Commands' : '大地图战略指令'}</h3>
             <div class="hk-list">${renderRows(mapRows)}</div>
           </div>
           <div class="panel-box hk-panel">
             <h3>${icon('sword', 14)} ${en ? 'Hex Battlefield Tactical Commands' : '六角战场战术指令'}</h3>
             <div class="hk-list">${renderRows(batRows)}</div>
           </div>
         </div>
         <div class="panel-box hk-pad-panel" style="margin-top:10px">
           <h3>${icon('castle', 14)} ${en ? 'Full-Screen 3D Town Screen (C) & Perf HUD (F9)' : '全屏 3D 主城操控 (C) 与性能监控 (F9)'}</h3>
           <div class="hk-pad-grid">
             <div>${en
               ? '<b style="color:var(--gold)">3D Town Views:</b> <kbd class="hk-key">1–6</kbd> Presets · <kbd class="hk-key">O</kbd> Orbit · <kbd class="hk-key">B</kbd> 2D Blueprint · <kbd class="hk-key">H</kbd> Pure Showcase · <kbd class="hk-key">Tab</kbd> Castles'
               : '<b style="color:var(--gold)">3D 主城视角：</b><kbd class="hk-key">1–6</kbd> 预设镜头 · <kbd class="hk-key">O</kbd> 环绕 · <kbd class="hk-key">B</kbd> 2D 蓝图 · <kbd class="hk-key">H</kbd> 纯景模式 · <kbd class="hk-key">Tab</kbd> 切多城'}</div>
             <div>${en
               ? '<b style="color:var(--gold)">Tabs, Back &amp; Perf:</b> <kbd class="hk-key">R</kbd> Recruit · <kbd class="hk-key">A</kbd> Mage · <kbd class="hk-key">T</kbd> Tavern · <kbd class="hk-key">M</kbd> Market · <kbd class="hk-key">G</kbd> Garrison · <kbd class="hk-key">ESC</kbd> Cascade Back · <kbd class="hk-key">F9</kbd> Perf HUD'
               : '<b style="color:var(--gold)">页签、返回与监控：</b><kbd class="hk-key">R</kbd> 招募 · <kbd class="hk-key">A</kbd> 魔法塔 · <kbd class="hk-key">T</kbd> 酒馆 · <kbd class="hk-key">M</kbd> 商行 · <kbd class="hk-key">G</kbd> 驻防 · <kbd class="hk-key">ESC</kbd> 逐级返回 · <kbd class="hk-key">F9</kbd> 帧率监控'}</div>
           </div>
         </div>
         <div class="panel-box hk-pad-panel" style="margin-top:10px">
           <h3>🎮 ${en ? 'Native Steam Deck / Xbox Controller Controls' : 'Steam Deck / Xbox 手柄原生操控'}</h3>
           <div class="hk-pad-grid">
             <div>${en
               ? '<b style="color:var(--gold)">World Map / Town:</b> <kbd class="hk-pad">L-Stick</kbd> Pan · <kbd class="hk-pad">R-Stick</kbd> Orbit · <kbd class="hk-pad">X</kbd> Castle · <kbd class="hk-pad">Y</kbd> End Turn · <kbd class="hk-pad">Select</kbd> Showcase · <kbd class="hk-pad">Start</kbd> 2D Blueprint'
               : '<b style="color:var(--gold)">大地图 / 主城：</b><kbd class="hk-pad">左摇杆</kbd> 移镜 · <kbd class="hk-pad">右摇杆</kbd> 旋转 · <kbd class="hk-pad">X</kbd> 城堡 · <kbd class="hk-pad">Y</kbd> 结束回合 · <kbd class="hk-pad">Select</kbd> 纯景 · <kbd class="hk-pad">Start</kbd> 2D 蓝图'}</div>
             <div>${en
               ? '<b style="color:var(--gold)">Hex Battle:</b> <kbd class="hk-pad">Y</kbd> Wait · <kbd class="hk-pad">X</kbd> Defend · <kbd class="hk-pad">LT</kbd> Spells · <kbd class="hk-pad">RT</kbd> Ult · <kbd class="hk-pad">LB/RB</kbd> Cam/Speed · <kbd class="hk-pad">Start</kbd> Auto · <kbd class="hk-pad">B</kbd> Back'
               : '<b style="color:var(--gold)">六角战场：</b><kbd class="hk-pad">Y</kbd> 等待 · <kbd class="hk-pad">X</kbd> 防御 · <kbd class="hk-pad">LT</kbd> 魔法书 · <kbd class="hk-pad">RT</kbd> 绝技 · <kbd class="hk-pad">LB/RB</kbd> 视角/变速 · <kbd class="hk-pad">Start</kbd> 自动 · <kbd class="hk-pad">B</kbd> 返回'}</div>
           </div>
         </div>
         <div class="modal-btns"><button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button></div>`
      );
      $('btn-close-modal').onclick = () => this.closeModal();
      this._modalRerender = render;
    };
    render();
  }

  // ---------- 设置与多槽位存档（典藏版分组面板 + 全量中英双语即时热切换 + 智能画质与性能 HUD） ----------
  openSettings(opts) {
    const { muted, getMuted, quality, volumes, getVolumes: getLiveVolumes, dayLocked, uiScale, colorblind, ironman, perfHud, perfHudEnabled, getPerfHud, slots, getSlots, flashSlot, onMute, onVolume, onQuality, onDayLock, onUiScale, onColorblind, onTogglePerfHud, onSaveSlot, onLoadSlot, onReturnTitle, onExport, onImport, onLangChange, onOpenHeroSheet, onOpenKingdom, onOpenCodex, onOpenAchievements, offlineState, getOfflineState, onPrepareOffline, onCheckOffline } = opts;
    const quickLinks = [
      { id: 'set-quick-hero', label: i18nT('set.quick.hero', '英雄'), ico: 'hero', fn: onOpenHeroSheet },
      { id: 'set-quick-kingdom', label: i18nT('set.quick.kingdom', '王国'), ico: 'crown', fn: onOpenKingdom },
      { id: 'set-quick-codex', label: i18nT('set.quick.codex', '图鉴'), ico: 'book', fn: onOpenCodex },
      { id: 'set-quick-ach', label: i18nT('set.quick.ach', '成就'), ico: 'trophy', fn: onOpenAchievements },
    ].filter(q => typeof q.fn === 'function');
    const quickLinksHtml = quickLinks.length
      ? `<div class="panel-box set-group-panel set-quick-links" data-set-group="quick">
           <h3>🧭 ${i18nT('set.grp.quick', '快捷入口')}</h3>
           <div class="set-quick-grid" style="display:flex;gap:8px;flex-wrap:wrap">
             ${quickLinks.map(q => `<button type="button" id="${q.id}" class="btn-gold btn-sm">${icon(q.ico, 14)} ${escHtmlUi(q.label)}</button>`).join('')}
           </div>
         </div>`
      : '';
    const en = getLang() === 'en';
    const curMuted = typeof getMuted === 'function'
      ? !!getMuted()
      : (typeof this._mutedState === 'boolean' ? this._mutedState : !!muted);
    const liveVols = (typeof getLiveVolumes === 'function' ? getLiveVolumes() : null) || volumes || { master: 0.85, bgm: 0.7, sfx: 0.85 };
    const v = {
      master: Number.isFinite(liveVols.master) ? Math.max(0, Math.min(1, liveVols.master)) : 0.85,
      bgm: Number.isFinite(liveVols.bgm) ? Math.max(0, Math.min(1, liveVols.bgm)) : 0.7,
      sfx: Number.isFinite(liveVols.sfx) ? Math.max(0, Math.min(1, liveVols.sfx)) : 0.85,
    };
    const sc = uiScale || '1';
    let curQ = quality;
    let curSc = sc;
    let curPerfHud = typeof getPerfHud === 'function' ? !!getPerfHud() : !!(perfHudEnabled ?? perfHud);
    this.setPerfMode((opts.effectiveTier === 'low' || curQ === 'low') ? 'low' : curQ);
    const normalizeSlotDate = (raw) => {
      if (!raw) return '';
      const s = String(raw);
      if (!en) return s;
      return s
        .replace(/上午\s*/g, 'AM ')
        .replace(/下午\s*/g, 'PM ')
        .replace(/[年月]/g, '-')
        .replace(/日/g, '')
        .replace(/[\u4e00-\u9fff]+/g, '')
        .replace(/\s+/g, ' ')
        .trim();
    };
    const slotRows = ironman
      ? `<div class="barracks"><span>${en ? '☠ Ironman Mode active: manual save slots are locked to preserve hardcore honor!' : '☠ 当前处于【铁人模式】：手动多槽位存读档已锁定，以证硬核荣耀！'}</span></div>`
      : (slots || []).map(sl => {
        const m = sl.meta;
        const scName = m ? i18nT('scen.' + m.scenario, SCENARIOS[m.scenario]?.name || '翡翠龙岛') : '';
        const diffKey = m?.diff || 'normal';
        const diffLbl = m ? (en
          ? ({ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[diffKey] || 'Normal')
          : ({ easy: '简单', normal: '普通', hard: '困难' }[diffKey] || '普通')) : '';
        const wkNum = m ? (m.week || Math.floor(((m.day || 1) - 1) / 7) + 1) : 1;
        const dayStr = m ? (en ? `W${wkNum} · Day ${m.day || 1}` : `第${wkNum}周 · 第${m.day || 1}天`) : '';
        const goldChip = (m && Number.isFinite(m.gold))
          ? `<span class="slot-gold-pill">💰 ${m.gold}${en ? 'g' : '金'}</span>`
          : '';
        const dateClean = m ? normalizeSlotDate(m.date) : '';
        const isFlashed = flashSlot != null && Number(flashSlot) === Number(sl.slot);
        const info = m
          ? `<div class="slot-meta-wrap"><span class="slot-ava-ring">${heroPortrait(m.classId || 'paladin', 28)}</span><div class="slot-meta-txt"><div class="slot-head-line"><b>${en ? `Slot ${sl.slot}` : `槽位 ${sl.slot}`}</b><span class="slot-scen-pill">${scName}</span><span class="slot-diff-pill is-${diffKey}">${diffLbl}</span><span class="slot-day-pill">${dayStr}</span></div><div class="slot-sub-line"><b>${heroShortName({ name: m.heroName, classId: m.classId })}</b> <span class="slot-lv-tag">Lv.${m.level || 1}</span>${goldChip}${m.mutators ? ` <span class="slot-mut-tag">✦${m.mutators}</span>` : ''}${dateClean ? ` <small class="slot-date-txt">${dateClean}</small>` : ''}</div></div></div>`
          : `<div class="slot-meta-wrap"><span class="slot-empty-orb">${sl.slot}</span><div class="slot-meta-txt"><b>${en ? `Slot ${sl.slot}` : `槽位 ${sl.slot}`}</b> <i style="color:var(--text-dim);font-size:11.5px">${en ? 'Empty Archive' : '空存档槽位'}</i></div></div>`;
        return `
      <div class="slot-row slot-card ${m ? 'has-save' : ''} ${isFlashed ? 'is-saved-flash' : ''}" data-slot-card="${sl.slot}">
        ${info}
        <div style="display:flex;gap:6px;flex-shrink:0">
          <button type="button" class="btn-gold btn-sm ${isFlashed ? 'is-saved-btn' : ''}" data-slot-save="${sl.slot}" title="${i18nT('slot.quickSaveTip', '快速保存当前战局到此槽位')}">${isFlashed ? i18nT('slot.savedBadge', '✔ 已保存') : (en ? 'Save' : '保存')}</button>
          <button type="button" class="btn-gold btn-sm ${m ? 'btn-primary' : ''}" data-slot-load="${sl.slot}" title="${i18nT('slot.quickLoadTip', '读取此存档槽位并继续征战')}" ${m ? '' : 'disabled'}>${en ? 'Load' : '读取'}</button>
        </div>
      </div>`;
      }).join('');

    const qualityHintText = (qKey) => {
      const k = ['auto', 'high', 'medium', 'low'].includes(qKey) ? qKey : 'high';
      return i18nT('set.q.hint.' + k, '');
    };
    const buildPerfSummaryText = () => {
      const stats = opts.perfStats
        || (typeof window !== 'undefined' && typeof window.__game?.getPerfStats === 'function' ? window.__game.getPerfStats() : null);
      if (!stats) return '';
      const tier = String(stats.effectiveTier || curQ || 'auto').toUpperCase();
      const fps = Number.isFinite(stats.fps) ? Math.round(stats.fps) : 0;
      const ms = Number.isFinite(stats.avgMs) ? stats.avgMs.toFixed(1) : '0.0';
      const calls = Number.isFinite(stats.calls) ? stats.calls : 0;
      const trisK = Number.isFinite(stats.triangles) ? (stats.triangles / 1000).toFixed(1) : '0.0';
      return i18nT('set.perf.live', '⚡ 当前有效档位 {tier} · {fps} FPS ({ms}ms) · {calls} Calls · {tris}k Tris')
        .replace('{tier}', tier)
        .replace('{fps}', String(fps))
        .replace('{ms}', ms)
        .replace('{calls}', String(calls))
        .replace('{tris}', trisK);
    };
    const initPerfSummary = buildPerfSummaryText();
    const hasOffline = !!(offlineState || typeof getOfflineState === 'function' || typeof onPrepareOffline === 'function' || typeof onCheckOffline === 'function');
    const initOfflineSnapshot = hasOffline ? (typeof getOfflineState === 'function' ? getOfflineState() : offlineState) : null;
    const offSt = hasOffline ? formatOfflineUiState(initOfflineSnapshot) : null;
    const offlineHtml = hasOffline
      ? `<div id="set-offline-panel" class="panel-box set-group-panel set-offline-panel" data-set-group="offline" data-offline-status="${offSt.status}">
           <h3>📦 ${escHtmlUi(i18nT('set.grp.offline', '离线游玩与缓存自检'))}</h3>
           <div class="set-offline-row">
             <div class="set-offline-meta">
               <div class="set-offline-head"><span class="set-offline-lbl">${escHtmlUi(i18nT('set.offline.status', '离线核心状态'))}</span><span id="set-offline-badge" class="set-offline-badge is-${offSt.status}">${escHtmlUi(offSt.badgeText)}</span></div>
               <div id="set-offline-detail" class="set-offline-detail" role="status" aria-live="polite">${escHtmlUi(offSt.detailText)}</div>
               <div id="set-offline-opt" class="set-offline-opt">${escHtmlUi(i18nT('set.offline.optNote', '音乐、音效与在线字体为可选，不计入核心就绪'))}</div>
             </div>
             <div class="set-offline-actions">
               <button type="button" id="btn-offline-prepare" class="btn-gold btn-sm"${offSt.isBusy ? ' disabled aria-busy="true"' : ''}>${escHtmlUi(offSt.prepareLabel)}</button>
               <button type="button" id="btn-offline-recheck" class="btn-gold btn-sm"${offSt.isBusy ? ' disabled' : ''}>${escHtmlUi(i18nT('set.offline.recheck', '自检'))}</button>
             </div>
           </div>
         </div>`
      : '';

    this.openModal(
      `<div class="modal-title">${icon('gear', 20)} ${i18nT('set.title', '系统设置')}</div>
       <div class="set-groups">
         ${quickLinksHtml}
         <div class="panel-box set-group-panel" data-set-group="audio">
           <h3>🔊 ${i18nT('set.grp.audio', '音频与音量控制')}</h3>
           <div class="set-row">
             <span>${i18nT('set.mute', '全局静音')}</span>
             <button type="button" id="set-mute" class="btn-gold ${curMuted ? '' : 'q-on'}" aria-pressed="${curMuted ? 'true' : 'false'}">${curMuted ? (en ? 'Muted' : '已静音') : (en ? 'Audio On' : '开启中')}</button>
           </div>
           <div class="set-row">
             <span>${i18nT('set.vol', '主音量 / 音乐 / 音效')}</span>
             <div class="set-q">
               <label style="font-size:12px">${en ? 'All' : '主'} <input id="vol-master" class="vol-slider" type="range" min="0" max="100" value="${Math.round(v.master * 100)}" aria-label="${en ? 'Master Volume' : '主音量'}"></label>
               <label style="font-size:12px">${en ? 'BGM' : '乐'} <input id="vol-bgm" class="vol-slider" type="range" min="0" max="100" value="${Math.round(v.bgm * 100)}" aria-label="${en ? 'Music Volume' : '背景音乐音量'}"></label>
               <label style="font-size:12px">${en ? 'SFX' : '效'} <input id="vol-sfx" class="vol-slider" type="range" min="0" max="100" value="${Math.round(v.sfx * 100)}" aria-label="${en ? 'Sound Effects Volume' : '音效音量'}"></label>
               <button id="btn-sfx-test" class="btn-gold btn-sm" type="button" title="${en ? 'Play victory fanfare to test volume' : '试听凯旋号角检验音量'}">${i18nT('set.sfxTest', '🔊 试听')}</button>
             </div>
           </div>
         </div>
         <div class="panel-box set-group-panel" data-set-group="display">
           <h3>🎨 ${i18nT('set.grp.display', '画面、语言与无障碍')}</h3>
           <div class="set-row set-row-quality">
             <div class="set-q-top">
               <span>${i18nT('set.quality', '画面品质')}</span>
               <div class="set-q set-q-perf">
                 <button type="button" data-q="auto" class="btn-gold ${quality === 'auto' ? 'q-on' : ''}" aria-pressed="${quality === 'auto' ? 'true' : 'false'}">${i18nT('set.q.auto', '自动（智能稳帧）')}</button>
                 <button type="button" data-q="high" class="btn-gold ${quality === 'high' ? 'q-on' : ''}" aria-pressed="${quality === 'high' ? 'true' : 'false'}">${en ? 'High (Shadows+Bloom)' : '高（阴影+泛光）'}</button>
                 <button type="button" data-q="medium" class="btn-gold ${quality === 'medium' ? 'q-on' : ''}" aria-pressed="${quality === 'medium' ? 'true' : 'false'}">${en ? 'Medium' : '中（均衡）'}</button>
                 <button type="button" data-q="low" class="btn-gold ${quality === 'low' ? 'q-on' : ''}" aria-pressed="${quality === 'low' ? 'true' : 'false'}">${en ? 'Low (Eco)' : '低（省电流畅）'}</button>
               </div>
             </div>
             <div class="set-q-foot">
               <span id="set-quality-hint" class="set-q-hint">${qualityHintText(curQ)}</span>
               ${initPerfSummary ? `<span id="set-perf-summary" class="set-perf-pill">${initPerfSummary}</span>` : ''}
             </div>
           </div>
           <div class="set-row">
             <span>${i18nT('set.perfHud', '显示帧率 / 性能监控 HUD (F9)')}</span>
             <button type="button" id="set-perf-hud" class="btn-gold ${curPerfHud ? 'q-on' : ''}" aria-pressed="${curPerfHud ? 'true' : 'false'}">${curPerfHud ? i18nT('set.perfHudOn', '已开启 (F9)') : i18nT('set.perfHudOff', '已关闭 (F9)')}</button>
           </div>
           <div class="set-row">
             <span>${i18nT('set.daylock', '昼夜循环')}</span>
             <button type="button" id="set-daylock" class="btn-gold ${dayLocked ? 'q-on' : ''}" aria-pressed="${dayLocked ? 'true' : 'false'}">${dayLocked ? (en ? 'Always Clear Day' : '锁定晴朗白昼') : (en ? 'Auto Day / Night' : '自动昼夜流转')}</button>
           </div>
           <div class="set-row">
             <span>${en ? 'Display Language' : '界面语言 / Language'}</span>
             <div class="set-q">
               <button type="button" data-lang="zh" class="btn-gold ${!en ? 'q-on' : ''}" aria-pressed="${!en ? 'true' : 'false'}">${en ? 'Chinese (ZH)' : '简体中文'}</button>
               <button type="button" data-lang="en" class="btn-gold ${en ? 'q-on' : ''}" aria-pressed="${en ? 'true' : 'false'}">English</button>
             </div>
           </div>
           <div class="set-row">
             <span>${i18nT('set.cb', '无障碍配色（色盲高对比蓝/橙棋盘）')}</span>
             <button type="button" id="set-colorblind" class="btn-gold ${colorblind ? 'q-on' : ''}" aria-pressed="${colorblind ? 'true' : 'false'}">${colorblind ? (en ? 'Enabled (High Contrast)' : '已开启（高对比）') : (en ? 'Standard Fantasy' : '标准奇幻配色')}</button>
           </div>
           <div class="set-row">
             <span>${i18nT('set.uiscale', '界面缩放（高分屏/掌机适配）')}</span>
             <div class="set-q">
               <button type="button" data-uisc="0.9" class="btn-gold ${sc === '0.9' ? 'q-on' : ''}" aria-pressed="${sc === '0.9' ? 'true' : 'false'}">${en ? 'Compact 90%' : '紧凑 90%'}</button>
               <button type="button" data-uisc="1" class="btn-gold ${sc === '1' ? 'q-on' : ''}" aria-pressed="${sc === '1' ? 'true' : 'false'}">${en ? 'Normal 100%' : '标准 100%'}</button>
               <button type="button" data-uisc="1.1" class="btn-gold ${sc === '1.1' ? 'q-on' : ''}" aria-pressed="${sc === '1.1' ? 'true' : 'false'}">${en ? 'Large 110%' : '放大 110%'}</button>
             </div>
           </div>
         </div>
         <div class="panel-box set-group-panel" data-set-group="saves">
           <h3>💾 ${i18nT('set.grp.saves', '皇家档案与多槽位存档')}</h3>
           ${slotRows ? `<div class="slot-list" style="margin-bottom:8px">${slotRows}</div>` : ''}
           <div class="set-row" style="border-bottom:none;padding-bottom:2px">
             <span>${i18nT('set.savefile', '存档文件')}</span>
             <div class="set-q">
               <button type="button" id="set-export" class="btn-gold">${i18nT('set.export', '导出 JSON')}</button>
               <button type="button" id="set-import" class="btn-gold" ${ironman ? `disabled title="${en ? 'Disabled in Ironman Mode' : '铁人模式下禁用存档导入'}" aria-label="${en ? 'Import JSON disabled in Ironman Mode' : '铁人模式下禁用存档导入'}"` : ''}>${i18nT('set.import', '导入 JSON')}</button>
             </div>
             <input type="file" id="set-import-file" accept="application/json,.json" hidden>
           </div>
         </div>
         ${offlineHtml}
       </div>
       <div style="text-align:center;font-size:11px;color:var(--text-dim);margin-top:8px;letter-spacing:.4px">
         ${en
           ? '⚔ Heroes of Might & Magic 3D · Collector\'s Edition · 16 Units · 21 Spells · 22 Landmarks · 36 Steam Achievements · Steam Deck Ready'
           : '⚔ 英雄无敌 3D · 王座纪元典藏版 · 16 兵种 · 21 法术 · 22 奇观 · 36 项 Steam 成就 · 支持 Steam Deck 手柄'}
       </div>
       <div class="modal-btns">
         <button id="btn-open-hotkeys" class="btn-gold btn-sm" type="button" title="${en ? 'Open Keyboard & Steam Deck Controller Reference (F1)' : '打开快捷键与 Steam Deck 手柄速查面板 (F1)'}">${i18nT('set.hotkeys', '📖 F1 键位指南')}</button>
         ${onReturnTitle ? `<button type="button" id="btn-return-title" class="btn-gold btn-danger">${i18nT('set.returnTitle', '返回主菜单')}</button>` : ''}
         <button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button>
       </div>`
    );
    const hkBtn = $('btn-open-hotkeys');
    if (hkBtn) hkBtn.onclick = () => this.openHotkeyCheatsheet();
    for (const q of quickLinks) {
      const qBtn = $(q.id);
      if (qBtn) qBtn.onclick = () => { playRichSfx('ui_tab'); this.closeModal(); q.fn(); };
    }
    const readMuted = () => (typeof getMuted === 'function' ? !!getMuted() : !!this._mutedState);
    this._mutedState = curMuted;
    $('set-mute').onclick = () => {
      const nextM = !readMuted();
      onMute(nextM);
      this.updateMuteButton(nextM);
      if (!nextM) playRichSfx('ui_tab');
    };
    const bindVol = (id, key) => {
      const el = $(id);
      if (el) el.oninput = () => {
        const val = Math.max(0, Math.min(1, (Number(el.value) || 0) / 100));
        v[key] = val;
        onVolume?.({ [key]: val });
      };
    };
    bindVol('vol-master', 'master');
    bindVol('vol-bgm', 'bgm');
    bindVol('vol-sfx', 'sfx');
    const stBtn = $('btn-sfx-test');
    if (stBtn) stBtn.onclick = () => { playRichSfx('victory_fanfare'); this.toast(en ? '🔊 Testing Victory Fanfare SFX' : '🔊 正在试听凯旋号角音效', ''); };

    let cb = !!colorblind;
    const cbBtn = $('set-colorblind');
    if (cbBtn) cbBtn.onclick = () => {
      cb = !cb;
      playRichSfx('ui_tab');
      onColorblind?.(cb);
      cbBtn.textContent = cb ? (en ? 'Enabled (High Contrast)' : '已开启（高对比）') : (en ? 'Standard Fantasy' : '标准奇幻配色');
      cbBtn.classList.toggle('q-on', cb);
      cbBtn.setAttribute('aria-pressed', cb ? 'true' : 'false');
    };

    const perfHudBtn = $('set-perf-hud');
    if (perfHudBtn) perfHudBtn.onclick = () => {
      playRichSfx('ui_tab');
      const nextState = typeof onTogglePerfHud === 'function'
        ? onTogglePerfHud(!curPerfHud)
        : (typeof window !== 'undefined' && typeof window.__game?.togglePerfHud === 'function'
            ? window.__game.togglePerfHud()
            : !curPerfHud);
      curPerfHud = typeof nextState === 'boolean' ? nextState : !curPerfHud;
      perfHudBtn.textContent = curPerfHud ? i18nT('set.perfHudOn', '已开启 (F9)') : i18nT('set.perfHudOff', '已关闭 (F9)');
      perfHudBtn.classList.toggle('q-on', curPerfHud);
      perfHudBtn.setAttribute('aria-pressed', curPerfHud ? 'true' : 'false');
    };

    let dl = !!dayLocked;
    $('set-daylock').onclick = () => {
      dl = !dl;
      playRichSfx('ui_tab');
      onDayLock?.(dl);
      $('set-daylock').textContent = dl ? (en ? 'Always Clear Day' : '锁定晴朗白昼') : (en ? 'Auto Day / Night' : '自动昼夜流转');
      $('set-daylock').classList.toggle('q-on', dl);
      $('set-daylock').setAttribute('aria-pressed', dl ? 'true' : 'false');
    };

    this.els.modalBox.querySelectorAll('button[data-q]').forEach(btn => {
      btn.onclick = () => {
        playRichSfx('ui_tab');
        curQ = btn.dataset.q;
        this.setPerfMode(curQ);
        onQuality(curQ);
        this.els.modalBox.querySelectorAll('button[data-q]').forEach(b => {
          b.classList.toggle('q-on', b === btn);
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
        const qHintEl = $('set-quality-hint');
        if (qHintEl) qHintEl.textContent = qualityHintText(curQ);
        const pSumEl = $('set-perf-summary');
        if (pSumEl) {
          const fresh = buildPerfSummaryText();
          if (fresh) pSumEl.textContent = fresh;
        }
      };
    });
    this.els.modalBox.querySelectorAll('button[data-uisc]').forEach(btn => {
      btn.onclick = () => {
        playRichSfx('ui_tab');
        curSc = btn.dataset.uisc;
        onUiScale?.(curSc);
        this.els.modalBox.querySelectorAll('button[data-uisc]').forEach(b => {
          b.classList.toggle('q-on', b === btn);
          b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
        });
      };
    });
    this.els.modalBox.querySelectorAll('button[data-lang]').forEach(btn => {
      btn.onclick = () => {
        playRichSfx('ui_tab');
        setLang(btn.dataset.lang);
        this.syncStartProgressTooltips();
        this.renderStartPickers();
        this.syncStartSaveBrief?.();
        this.syncStartSaveArchiveBtn?.();
        if (onLangChange) onLangChange();
        else this.openSettings({ ...opts, muted: readMuted(), volumes: typeof getLiveVolumes === 'function' ? getLiveVolumes() : { ...v }, dayLocked: dl, colorblind: cb, quality: curQ, uiScale: curSc, perfHud: curPerfHud, offlineState: typeof getOfflineState === 'function' ? getOfflineState() : offlineState, flashSlot: null });
      };
    });
    this._modalRerender = () => this.openSettings({
      ...opts,
      muted: readMuted(),
      volumes: typeof getLiveVolumes === 'function' ? getLiveVolumes() : { ...v },
      dayLocked: dl,
      colorblind: typeof document !== 'undefined' ? document.body.classList.contains('cb-mode') : cb,
      quality: curQ,
      uiScale: (typeof document !== 'undefined' && document.documentElement?.dataset?.uiScale) || curSc,
      perfHud: curPerfHud,
      offlineState: typeof getOfflineState === 'function' ? getOfflineState() : offlineState,
      flashSlot: null,
    });
    this.els.modalBox.querySelectorAll('[data-slot-save]').forEach(btn => {
      btn.onclick = () => {
        const sNum = Number(btn.dataset.slotSave);
        const ok = onSaveSlot?.(sNum);
        playRichSfx('ui_tab');
        if (ok !== false && typeof getSlots === 'function') {
          this.openSettings({ ...opts, slots: getSlots(), muted: readMuted(), volumes: typeof getLiveVolumes === 'function' ? getLiveVolumes() : { ...v }, dayLocked: dl, colorblind: cb, quality: curQ, uiScale: curSc, offlineState: typeof getOfflineState === 'function' ? getOfflineState() : offlineState, flashSlot: sNum });
        }
      };
    });
    this.els.modalBox.querySelectorAll('[data-slot-load]').forEach(btn => {
      btn.onclick = () => { onLoadSlot?.(Number(btn.dataset.slotLoad)); this.closeModal(); };
    });
    const runOfflineAction = (fn) => {
      if (typeof fn !== 'function') return;
      const recover = () => {
        let curSnap = null;
        try {
          curSnap = typeof getOfflineState === 'function' ? getOfflineState() : offlineState;
        } catch (e) {
          curSnap = null;
        }
        const nextSnap = (curSnap && curSnap.status !== 'preparing')
          ? curSnap
          : { ...(curSnap || {}), status: 'missing', phase: 'noCache' };
        this.updateOfflineSection(nextSnap);
      };
      try {
        Promise.resolve(fn()).catch(recover);
      } catch (e) {
        recover();
      }
    };
    const offlinePrepBtn = $('btn-offline-prepare');
    if (offlinePrepBtn) offlinePrepBtn.onclick = () => runOfflineAction(onPrepareOffline);
    const offlineCheckBtn = $('btn-offline-recheck');
    if (offlineCheckBtn) offlineCheckBtn.onclick = () => runOfflineAction(onCheckOffline);

    $('set-export').onclick = () => {
      if (onExport) {
        const json = onExport();
        if (json) {
          const blob = new Blob([json], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `homm3d_save_${new Date().toISOString().slice(0, 10)}.json`;
          a.click();
          URL.revokeObjectURL(url);
          this.toast(en ? 'Save exported to JSON' : '存档已导出', 'good');
        } else this.toast(en ? 'No save data available to export' : '暂无可导出的存档', 'warn');
      }
    };
    $('set-import').onclick = () => $('set-import-file').click();
    $('set-import-file').onchange = (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (onImport) {
          const ok = onImport(reader.result);
          if (ok) this.closeModal();
        }
      };
      reader.readAsText(file);
    };
    const rt = $('btn-return-title');
    if (rt && onReturnTitle) rt.onclick = () => onReturnTitle();
    $('btn-close-modal').onclick = () => this.closeModal();
  }

  // ---------- 无尽试炼塔入口 / 战间 3 选 1 肉鸽草稿 / 试炼结算 ----------
  openArenaIntroModal(onBegin, onOpenSkirmish = null) {
    const dailyMod = getDailyArenaModifier();
    let hardcore = false;
    let useDaily = false;
    const render = () => {
      const rec = loadArenaRecord();
      const cls = HERO_CLASSES[this.selectedClass] || HERO_CLASSES.paladin;
      const en = getLang() === 'en';
      const w1 = getArenaWave(1, hardcore);
      const w1Line = w1.stacks.map(s => `${unitName(s.type, UNITS[s.type]?.name || s.type)}×${s.count}`).join(en ? ', ' : '、');
      const clsInfo = heroClassCodexInfo(cls);
      const dmInfo = arenaDailyModInfo(dailyMod);
      const classRecs = Object.values(HERO_CLASSES).map(hc => {
        const bw = rec.byClass?.[hc.id] || 0;
        const medal = bw >= 10 ? '👑 ' : bw >= 5 ? '🥈 ' : bw >= 3 ? '🥉 ' : '';
        const isSel = hc.id === this.selectedClass;
        const hcDisp = en ? i18nT('clstag.' + hc.id, hc.title) : (hc.name.split(' · ')[1] || hc.title);
        return `<div class="stat-box" style="${isSel ? 'border-color:var(--gold)' : ''}">
          <span style="display:flex;align-items:center;gap:5px">${heroPortrait(hc.id, 18)} ${hcDisp}</span>
          <b style="color:${bw ? '#4ade80' : 'var(--text-dim)'}">${bw ? (en ? `${medal}Floor ${bw}` : `${medal}第 ${bw} 层`) : (en ? 'Unclimbed' : '未挑战')}</b>
        </div>`;
      }).join('');
      const savedRun = loadArenaRun();
      const resumeBanner = savedRun ? `
        <div class="barracks done arena-resume-banner" style="margin-bottom:10px;border-color:#4ade80;background:rgba(20,58,36,.52)">
          <span>🔄 ${en
            ? `<b>Saved Tower Run</b>: Floor <b>${savedRun.wave}</b>${savedRun.hardcore ? ' (🔥Hardcore)' : ''} · ${heroShortName(savedRun.hero)} Lv.${savedRun.hero.level} (${savedRun.totalKills || 0} Kills)`
            : `<b>未完试炼进度</b>：第 <b>${savedRun.wave}</b> 层${savedRun.hardcore ? ' (🔥狂暴)' : ''} · ${savedRun.hero.name} Lv.${savedRun.hero.level}（击杀 ${savedRun.totalKills || 0}）`}</span>
          <button id="btn-arena-resume" class="btn-gold btn-primary btn-sm" type="button">${en ? `⚔ Resume Floor ${savedRun.wave}` : `⚔ 继续第 ${savedRun.wave} 层`}</button>
        </div>` : '';
      const milestoneDefs = en ? [
        { f: 3,  tag: '✦ 3F Perk',   sub: 'Breakthrough', key: true },
        { f: 5,  tag: '🏰 5F Siege',  sub: 'Shadow Keep',  key: false },
        { f: 6,  tag: '✦ 6F Perk',   sub: 'Breakthrough', key: true },
        { f: 7,  tag: '🐉 7F Twin',   sub: 'Molten Throne', key: false },
        { f: 9,  tag: '✦ 9F Apex',   sub: 'Grand Perk',   key: true },
        { f: 10, tag: '👑 10F Crown', sub: 'Eternal Trial', key: false },
      ] : [
        { f: 3,  tag: '✦ 3F 突破',   sub: '天赋突破', key: true },
        { f: 5,  tag: '🏰 5F 攻城',   sub: '暗影要塞', key: false },
        { f: 6,  tag: '✦ 6F 突破',   sub: '天赋突破', key: true },
        { f: 7,  tag: '🐉 7F 双龙',   sub: '熔岩王座', key: false },
        { f: 9,  tag: '✦ 9F 突破',   sub: '终极突破', key: true },
        { f: 10, tag: '👑 10F 王座',  sub: '永恒试炼', key: false },
      ];
      const milestonesHtml = `
        <div id="arena-milestones" class="arena-milestone-bar">
          <div class="arena-ms-head"><span>✦ ${i18nT('arena.milestones', '3/6/9 层突破 · 试炼塔里程碑')}</span><small>${en ? 'Floors 3/6/9 unlock Milestone Talent Breakthroughs' : '每逢 3/6/9 层解锁里程碑天赋突破'}</small></div>
          <div class="arena-ms-track">
            ${milestoneDefs.map(ms => {
              const reached = (rec.bestWave || 0) >= ms.f;
              return `<div class="arena-ms-node ${ms.key ? 'is-breakthrough' : 'is-boss'} ${reached ? 'is-reached' : ''}" data-ms-floor="${ms.f}">
                <b>${ms.tag}</b><small>${reached ? (en ? '✔ Cleared' : '✔ 已登顶') : ms.sub}</small>
              </div>`;
            }).join('')}
          </div>
        </div>`;
      this.openModal(
        `<div class="modal-title">${icon('trophy', 20)} ${i18nT('arena.title', '无尽试炼塔 · 肉鸽爬塔竞技场')}</div>
         <div class="arena-hero-banner">
           <div id="arena-floor-badge" class="arena-floor-orb ${rec.bestWave >= 10 ? 'is-mythic' : ''}">
             <span class="arena-floor-num">${rec.bestWave ? `${rec.bestWave}F` : '1F'}</span>
             <small>${rec.bestWave ? (en ? 'Best' : '最高层') : (en ? 'Start' : '启程')}</small>
           </div>
           <div class="arena-hero-summary">
             <div class="arena-summary-line">${en
               ? `Highest Floor: <b>${rec.bestWave ? `Floor ${rec.bestWave}` : 'Unclimbed'}</b>${rec.bestWave >= 10 ? ' <span class="arena-crown-pill">👑 Eternal Throne Lord</span>' : ''} · Career Wins <b>${rec.totalWins}</b>`
               : `最高突破记录：<b>${rec.bestWave ? `第 ${rec.bestWave} 层` : '尚未登塔'}</b>${rec.bestWave >= 10 ? ' <span class="arena-crown-pill">👑 永恒王座主宰</span>' : ''} · 累计试炼胜场 <b>${rec.totalWins}</b>`}</div>
             <div class="arena-summary-sub">${en
               ? 'Clear Floors 3/6/9 for Milestone Talent Breakthroughs, and storm Siege & Twin-Dragon Boss Thrones on Floors 5/7/10!'
               : '突破第 3/6/9 层触发【里程碑天赋突破】，第 5/7/10 层迎战攻城与传奇巨龙王座！'}</div>
           </div>
           <div class="arena-commander-pill">
             ${heroPortrait(cls.id, 30)}
             <div><small>${en ? 'Commander' : '出战统帅'}</small><b>${en ? `${clsInfo.name} · ${clsInfo.title}` : cls.name}</b></div>
           </div>
         </div>
         ${resumeBanner}
         ${milestonesHtml}
         <div class="stat-grid" style="grid-template-columns:repeat(4,1fr);margin-bottom:10px">${classRecs}</div>
         <div class="panel-box" style="margin-bottom:10px">
           <h3>${en ? 'Tower Rules & Roguelite Progression' : '试炼规则与肉鸽进阶'}</h3>
           <div class="wm-legend">
             <div class="wm-leg-row"><span>${en ? '⚔ 10 Handcrafted + Endless' : '⚔ 10大史诗预设 + 无尽层'}</span><span>${en
               ? 'Battle across Plains, Woodland, Citadel Siege, Twin-Dragon Throne, Celestial Sanctum, and Floor 10 Eternal Throne — then ascend into Endless Mythic Waves!'
               : '迎战草地、密林、攻城要塞、双龙王座、双天使圣域与第10层永恒王座，突破后进入无尽传奇！'}</span></div>
             <div class="wm-leg-row"><span>${en ? '✦ Post-Floor 3-Pick Draft' : '✦ 战后 3 选 1 赏赐'}</span><span>${en
               ? `Automatically revives ${hardcore ? '<b style="color:#fde047">40%</b>' : '25%'} fallen troops after each floor, then pick 1 of 3 [Elite Troops / Relics / Blessings]!`
               : `每胜一层自动抚恤复活 ${hardcore ? '<b style="color:#fde047">40%</b>' : '25%'} 伤兵，并从【精锐兵团 / 上古神器 / 圣殿祝福】中任选一项强化！`}</span></div>
             <div class="wm-leg-row"><span>${en ? '🛡 Auto Checkpoint Save' : '🛡 自动断点存档'}</span><span>${en
               ? 'Auto-saves Tower progress after every floor without touching your World Campaign saves — resume anytime!'
               : '通关每层自动保存爬塔进度，绝不覆盖大地图战役存档，随时可从上次层数续战！'}</span></div>
             <div class="wm-leg-row"><span>${en ? '👁 Floor 1 Scout Intel' : '👁 首层敌情预览'}</span><span style="color:#fca5a5">${arenaWaveTitle(w1)} (${w1Line})</span></div>
           </div>
         </div>
         <div class="arena-contracts-grid">
           <div class="barracks arena-contract-card is-hc ${hardcore ? 'is-active' : ''}" id="btn-arena-hc">
             <div class="arena-ct-body">
               <span class="arena-mut-pill pill-hc">${en ? '🔥 Hardcore Pact' : '🔥 狂暴契约'}</span>
               <span>${en
                 ? '<b>Hardcore Trial Pact</b>: Enemy armies +25% stronger, unlocking elite & legendary relic pools from Floor 1 with 40% post-battle revival!'
                 : '<b>狂暴试炼契约</b>：敌军兵力 +25%，但第 1 层起即解锁高阶精锐与史诗/传说神器池，且战后复活升至 40%！'}</span>
             </div>
             <button id="btn-arena-hc-toggle" class="btn-gold btn-sm ${hardcore ? 'q-on' : ''}" type="button" aria-pressed="${hardcore ? 'true' : 'false'}" aria-label="${en ? `Toggle Hardcore Trial Pact (${hardcore ? 'Active' : 'Off'})` : `切换狂暴试炼契约（${hardcore ? '已开启' : '未开启'}）`}">${hardcore ? (en ? '🔥 Active' : '🔥 已开启') : (en ? 'Off' : '未开启')}</button>
           </div>
           <div class="barracks arena-contract-card is-daily ${useDaily ? 'is-active' : ''}" id="btn-arena-daily">
             <div class="arena-ct-body">
               <span class="arena-mut-pill pill-daily">${en ? '⚡ Daily Mutator' : '⚡ 今日异变'}</span>
               <span>${en
                 ? `<b>Daily Trial Mutator [${dmInfo.name}]</b> (${dailyMod.date}): ${dmInfo.desc}`
                 : `<b>今日试炼异变【${dailyMod.name}】</b>（${dailyMod.date}）：${dailyMod.desc}`}</span>
             </div>
             <button id="btn-arena-daily-toggle" class="btn-gold btn-sm ${useDaily ? 'q-on' : ''}" type="button" aria-pressed="${useDaily ? 'true' : 'false'}" aria-label="${en ? `Toggle Daily Trial Mutator ${dmInfo.name} (${useDaily ? 'Enabled' : 'Off'})` : `切换今日试炼异变【${dailyMod.name}】（${useDaily ? '已启用' : '未启用'}）`}">${useDaily ? (en ? '⚡ Enabled' : '⚡ 已启用') : (en ? 'Off' : '未启用')}</button>
           </div>
         </div>
         <div class="modal-btns">
           <button type="button" id="btn-arena-go" class="btn-gold btn-primary">${icon('sword', 14)} ${hardcore ? (en ? 'Enter Hardcore Floor 1' : '开启狂暴第 1 层') : (en ? 'Enter Floor 1 Trial' : '踏入第 1 层试炼')}</button>
           ${onOpenSkirmish ? `<button id="btn-open-skirmish" class="btn-gold" type="button">${i18nT('skirmish.open', '⚔ 自定义战术演武场')}</button>` : ''}
           <button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.back', '返回主界面')}</button>
         </div>`
      );
      const resBtn = $('btn-arena-resume');
      if (resBtn && savedRun) resBtn.onclick = () => { this.closeModal(); onBegin?.({ resume: savedRun }); };
      $('btn-arena-hc').onclick = () => {
        const keepFocus = document.activeElement?.id === 'btn-arena-hc-toggle';
        hardcore = !hardcore; playRichSfx('ui_tab'); render();
        if (keepFocus) queueMicrotask(() => $('btn-arena-hc-toggle')?.focus({ preventScroll: true }));
      };
      $('btn-arena-daily').onclick = () => {
        const keepFocus = document.activeElement?.id === 'btn-arena-daily-toggle';
        useDaily = !useDaily; playRichSfx('ui_tab'); render();
        if (keepFocus) queueMicrotask(() => $('btn-arena-daily-toggle')?.focus({ preventScroll: true }));
      };
      $('btn-arena-go').onclick = () => { this.closeModal(); onBegin?.({ hardcore, dailyMod: useDaily ? dailyMod : null }); };
      const skBtn = $('btn-open-skirmish');
      if (skBtn && onOpenSkirmish) skBtn.onclick = () => { playRichSfx('ui_tab'); onOpenSkirmish(); };
      $('btn-close-modal').onclick = () => this.closeModal();
      this._modalRerender = render;
    };
    render();
  }

  openArenaDraftModal(arena, choices, nextWave, onPick, onExit) {
    const h = arena.hero;
    const render = () => {
      const en = getLang() === 'en';
      const curForm = h.formation || 'balanced';
      const armyChips = h.army.map(a => `<span class="chip">${unitBadge(a.type, 15)}${unitName(a.type, UNITS[a.type]?.name || a.type)}<b>${a.count}</b></span>`).join('');
      const formPills = Object.values(FORMATIONS).map(f =>
        `<button type="button" role="tab" aria-selected="${curForm === f.id ? 'true' : 'false'}" class="wm-pill ${curForm === f.id ? 'active' : ''}" data-arena-form="${f.id}" title="${formationDesc(f.id, f.desc)}">${formationName(f.id, f.name)}</button>`
      ).join('');
      const nextLine = nextWave.stacks.map(s => `${unitName(s.type, UNITS[s.type]?.name || s.type)}×${s.count}`).join(en ? ', ' : '、');
      const activeSetBadges = Object.entries(ARTIFACT_SETS)
        .filter(([sid, sd]) => new Set((h.artifacts || []).filter(k => ARTIFACTS_FULL[k]?.set === sid)).size >= (sd.need || 2))
        .map(([sid, sd]) => `<span class="set-tag" style="padding:1px 6px;border-radius:4px;background:rgba(192,132,252,.22);border:1px solid #c084fc;color:#e9d5ff;font-size:10.5px">★ ${artifactSetName(sid, sd.name)}</span>`)
        .join(' ');
      const cards = choices.map((ch, idx) => {
        const ci = arenaDraftChoiceInfo(ch);
        const synBanner = ci.completesSet
          ? `<div style="margin-top:6px;padding:4px 7px;border-radius:5px;background:rgba(168,85,247,.22);border:1px solid rgba(192,132,252,.65);color:#f3e8ff;font-size:11px;line-height:1.45">✦ ${en
              ? `<b>Completes Set [${ci.completesSet.name}]</b>: ${ci.completesSet.desc}`
              : `<b>凑齐套装【${ci.completesSet.name}】</b>：${ci.completesSet.desc}`}</div>`
          : (ci.setHint ? `<div style="margin-top:5px;color:#fde68a;font-size:10.5px">◈ ${en
              ? `Set Piece [${ci.setHint.name}] (2-pc: ${ci.setHint.desc})`
              : `传奇套装组件【${ci.setHint.name}】（收集 2 件：${ci.setHint.desc}）`}</div>` : '');
        const cardStyle = ci.completesSet
          ? 'cursor:pointer;border-color:#c084fc;box-shadow:0 0 18px rgba(192,132,252,.28)'
          : 'cursor:pointer';
        return `
        <div class="card card-up arena-draft-card" style="${cardStyle}" role="tab" tabindex="0" aria-label="${ci.title}: ${ci.desc}" data-arena-pick="${idx}">
          <div>
            <div class="card-title"><kbd class="sp-key">${idx + 1}</kbd>${icon(ch.icon || 'star', 15)} ${ci.title} <small style="color:${ci.completesSet ? '#e879f9' : '#4ade80'}">${ci.badge}</small></div>
            <div class="card-stats" style="margin-top:6px;line-height:1.55">${ci.desc}</div>
            ${synBanner}
          </div>
          <div class="card-btns" style="margin-top:10px">
            <button type="button" class="btn-gold btn-primary">${en ? `✦ Pick & Advance to Floor ${nextWave.wave}` : `✦ 选择并进军第 ${nextWave.wave} 层`}</button>
          </div>
        </div>`;
      }).join('');

      const isBossMilestone = arena.wave === 5 || arena.wave === 7 || arena.wave >= 10;
      const trophyBanner = isBossMilestone
        ? `<div class="barracks done" style="margin-bottom:8px;justify-content:center;border-color:#fbbf24;background:linear-gradient(90deg,rgba(120,82,16,.45),rgba(180,120,24,.35),rgba(120,82,16,.45))"><span>🏆 <b>${en
            ? `Epic Boss Triumph! Conquered Legendary Floor ${arena.wave}!`
            : `史诗首领捷报！成功攻破第 ${arena.wave} 层传奇王座！`}</b></span></div>`
        : '';
      const maxShown = Math.max(10, arena.wave + 2);
      const startFloor = Math.max(1, maxShown - 9);
      const ladderPills = [];
      for (let f = startFloor; f <= maxShown; f++) {
        const clearedF = f <= arena.wave;
        const nextF = f === arena.wave + 1;
        const isBreak = f % 3 === 0;
        const isBossF = f === 5 || f === 7 || f === 9 || f === 10;
        const tag = f === 5 ? '🏰' : f === 7 || f === 9 ? '🐉' : f === 10 ? '👑' : (isBreak ? '✦' : '');
        const cls = clearedF ? 'is-cleared' : (nextF ? 'is-next' : (isBreak ? 'is-break' : (isBossF ? 'is-boss' : 'is-future')));
        ladderPills.push(`<span class="arena-lad-pill ${cls}">${f}F${tag}</span>`);
      }
      const ladderTitle = en
        ? 'Tower Milestone Ladder: 3/6/9F Talent Breakthrough · 5F Citadel Siege · 7F Twin Dragons · 10F Eternal Throne'
        : '试炼塔里程碑阶梯：3/6/9F 天赋突破 · 5F 王城攻城 · 7F 熔岩双龙 · 10F 永恒王座';
      const ladderHtml = `<div id="arena-ladder" class="arena-ladder-bar" role="group" aria-label="${i18nT('tab.arenaLadderAria', '试炼塔里程碑阶梯')}" title="${ladderTitle}">${ladderPills.join('')}</div>`;
      const hDisp = en ? heroShortName(h) : h.name;

      this.openModal(
        `<div class="modal-title">${icon('crown', 20)} ${en ? `Floor ${arena.wave} Cleared!` : `第 ${arena.wave} 层试炼凯旋！`}</div>
         ${trophyBanner}
         ${ladderHtml}
         <div class="barracks" style="margin-bottom:10px">
           <span>${heroPortrait(h.classId, 28)} <b>${hDisp} Lv.${h.level}</b> · ${en ? `ATK ${h.atk} DEF ${h.def} · MP ${h.mp}/${h.mpMax} · Total Kills` : `攻${h.atk} 防${h.def} · 魔${h.mp}/${h.mpMax} · 累计击杀`} <b>${arena.totalKills}</b></span>
           <span style="color:#4ade80">✔ ${en ? `Post-battle revival restored ${arena.hardcore ? '40%' : '25%'} fallen troops` : `战后抚恤已自动复活 ${arena.hardcore ? '40%' : '25%'} 阵亡伤兵`}</span>
         </div>
         <div class="panel-box" style="margin-bottom:10px">
           <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:6px;margin-bottom:6px">
             <span style="font-size:12px;color:var(--gold);font-weight:700">${en ? 'Current Expedition Army' : '当前出征军团'}</span>
             <div style="display:flex;gap:5px;align-items:center" role="tablist" aria-label="${i18nT('tab.arenaFormAria', '下战阵型选择')}"><span style="font-size:11px;color:var(--text-dim)">${en ? 'Next Formation:' : '下战阵型：'}</span>${formPills}</div>
           </div>
           <div style="display:flex;gap:5px;flex-wrap:wrap">${armyChips}</div>
           ${activeSetBadges ? `<div style="margin-top:6px;display:flex;gap:5px;flex-wrap:wrap;align-items:center"><span style="font-size:11px;color:var(--text-dim)">${en ? 'Active Sets:' : '已激活套装：'}</span>${activeSetBadges}</div>` : ''}
         </div>
         <div class="sec-title">${en ? 'Choose 1 Roguelite Blessing (Pick 1 of 3)' : '选择一项战后肉鸽赏赐（3 选 1）'}</div>
         <div class="cards-wide" role="tablist" data-kbd-mode="focus" aria-label="${i18nT('tab.arenaDraftAria', '战后肉鸽赏赐三选一')}" style="grid-template-columns:repeat(auto-fit,minmax(min(230px,100%),1fr))">${cards}</div>
         <div class="barracks arena-next-scout" style="margin-top:10px;border-color:#dc2626">
           <span>👁 ${en ? 'Next Floor:' : '下层敌情：'} <b>${arenaWaveTitle(nextWave)}</b></span>
           <span style="color:#fca5a5">${nextLine}</span>
         </div>
         <div class="modal-btns">
           <button id="btn-arena-share" class="btn-gold" type="button">${en ? '📋 Copy Run Card' : '📋 复制当前战绩名片'}</button>
           <button type="button" id="btn-arena-exit" class="btn-gold btn-danger">${en ? 'Retire & Return to Title' : '光荣凯旋 · 返回主界面'}</button>
         </div>`
      );
      const shBtn = $('btn-arena-share');
      if (shBtn) shBtn.onclick = () => {
        const cardTxt = en
          ? `[Heroes 3D · Endless Arena Tower] Cleared Floor ${arena.wave}${arena.hardcore ? ' (🔥Hardcore)' : ''} · ${hDisp} Lv.${h.level} · Kills ${arena.totalKills} · Relics ${(h.artifacts || []).length}`
          : `【英雄无敌3D · 无尽试炼塔】已突破第 ${arena.wave} 层${arena.hardcore ? ' (🔥狂暴)' : ''} · ${h.name} Lv.${h.level} · 击杀 ${arena.totalKills} · 神器 ${(h.artifacts || []).length} 件`;
        this.copyTextSafe(cardTxt, {
          btn: shBtn,
          onSuccess: () => {
            playRichSfx('ui_tab');
            if (shBtn.isConnected) shBtn.textContent = en ? '✔ Copied Card' : '✔ 已复制战绩';
            this.toast(en ? '📋 Copied Arena Tower run card to clipboard!' : '📋 已复制试炼塔战绩名片到剪贴板！', 'good');
          },
        });
      };
      this.els.modalBox.querySelectorAll('[data-arena-form]').forEach(btn => {
        btn.onclick = () => {
          playRichSfx('ui_tab');
          h.formation = btn.dataset.arenaForm;
          render();
        };
      });
      this.els.modalBox.querySelectorAll('[data-arena-pick]').forEach(el => {
        el.onclick = () => {
          const ch = choices[Number(el.dataset.arenaPick)];
          this.closeModal();
          onPick?.(ch);
        };
      });
      $('btn-arena-exit').onclick = () => { this.closeModal(); onExit?.(); };
      this._modalRerender = render;
      this._modalOnEsc = () => { this.closeModal(); onExit?.(); };
    };
    render();
  }

  openArenaOverModal(arena, bestWave, onRetry, onExit) {
    let copied = false;
    const render = () => {
      const en = getLang() === 'en';
      const isCb = typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
      const cleared = Math.max(0, arena.wave - 1);
      const grade = (cleared >= 10 || (cleared >= 7 && arena.hardcore)) ? { g: 'S+', lbl: en ? 'Eternal Myth' : '永恒神话', col: '#fde047' }
        : (cleared >= 7 || (cleared >= 5 && arena.hardcore)) ? { g: 'S', lbl: en ? 'Grand Marshal' : '传奇大元帅', col: '#f59e0b' }
        : cleared >= 5 ? { g: 'A', lbl: en ? 'Royal Commander' : '王室统帅', col: isCb ? '#56B4E9' : '#c084fc' }
        : cleared >= 3 ? { g: 'B', lbl: en ? 'Elite Captain' : '精锐战将', col: isCb ? '#56B4E9' : '#60a5fa' }
        : { g: 'C', lbl: en ? 'Tower Initiate' : '初入试炼', col: '#94a3b8' };
      const arts = (arena.hero.artifacts || []).map(k => artifactName(k, ARTIFACTS_FULL[k]?.name || k));
      const artLine = arts.length ? arts.join(' · ') : (en ? 'None' : '无');
      const hDisp = en ? heroShortName(arena.hero) : arena.hero.name;
      const shareText = en
        ? `[Heroes 3D · Arena Tower Certificate] Grade ${grade.g} (${grade.lbl}) · Cleared Floor ${cleared}${arena.hardcore ? ' [🔥Hardcore]' : ''} · ${hDisp} Lv.${arena.hero.level} · Kills ${arena.totalKills} · Relics ${arts.length}`
        : `【英雄无敌3D · 无尽试炼塔战绩证书】评级 ${grade.g}（${grade.lbl}）· 突破第 ${cleared} 层${arena.hardcore ? ' [🔥狂暴契约]' : ''} · ${arena.hero.name} Lv.${arena.hero.level} · 累计击杀 ${arena.totalKills} · 收集神器 ${arts.length} 件`;
      this.openModal(
        `<div class="modal-title">${icon('trophy', 22)} ${en ? 'Endless Arena Tower · Honor Certificate' : '无尽试炼塔 · 荣誉战绩证书'}</div>
         <div class="panel-box" style="margin:10px 0;border-color:${grade.col};background:linear-gradient(180deg,rgba(42,30,14,.62),rgba(16,12,8,.82))">
           <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">
             <div style="display:flex;align-items:center;gap:10px">
               ${heroPortrait(arena.hero.classId, 46)}
               <div>
                 <div style="font-size:15px;font-weight:700;color:var(--gold)">${hDisp} Lv.${arena.hero.level} ${arena.hardcore ? `<small style="color:#fb923c">${en ? '🔥Hardcore Pact' : '🔥狂暴契约'}</small>` : ''}</div>
                 <div style="font-size:12px;color:var(--text-mid);margin-top:2px">${en
                   ? `Fell on Floor <b>${arena.wave}</b> · Cleared <b style="color:${isCb ? '#56B4E9' : '#4ade80'}">${cleared}</b> Floors · All-Time Best <b style="color:#fde047">Floor ${bestWave}</b>`
                   : `止步第 <b>${arena.wave}</b> 层 · 成功突破 <b style="color:${isCb ? '#56B4E9' : '#4ade80'}">${cleared}</b> 层 · 历史最高 <b style="color:#fde047">第 ${bestWave} 层</b>`}</div>
               </div>
             </div>
             <div style="text-align:center;padding:6px 14px;border-radius:10px;border:2px solid ${grade.col};background:rgba(0,0,0,.38)">
               <div style="font-size:26px;font-weight:900;line-height:1;color:${grade.col}">${grade.g}</div>
               <div style="font-size:10.5px;color:${grade.col};margin-top:2px">${grade.lbl}</div>
             </div>
           </div>
           <div class="stat-grid" style="grid-template-columns:repeat(3,1fr);margin-top:10px">
             <div class="stat-box"><span>${en ? 'Total Enemies Slain' : '累计击杀强敌'}</span><b>${arena.totalKills}</b></div>
             <div class="stat-box"><span>${en ? 'Hero ATK / DEF' : '英雄攻 / 防'}</span><b>${arena.hero.atk} / ${arena.hero.def}</b></div>
             <div class="stat-box"><span>${en ? 'Relics Collected' : '收集传奇神器'}</span><b>${arts.length}${en ? '' : ' 件'}</b></div>
           </div>
           <div style="font-size:11.5px;color:var(--text-dim);margin-top:8px">✨ ${en ? 'Equipped Relics:' : '随身神器：'} <span style="color:#d8b4fe">${artLine}</span></div>
         </div>
         <div class="modal-btns">
           <button id="btn-arena-copy" class="btn-gold" type="button">${copied ? (en ? '✔ Certificate Copied' : '✔ 已复制战绩证书') : (en ? '📋 Copy Certificate' : '📋 复制战绩证书')}</button>
           <button type="button" id="btn-arena-retry" class="btn-gold btn-primary">${en ? 'Challenge Again' : '再战试炼塔'}</button>
           <button type="button" id="btn-arena-home" class="btn-gold">${i18nT('ui.back', '返回主界面')}</button>
         </div>`
      );
      $('btn-arena-copy').onclick = () => {
        const ac = $('btn-arena-copy');
        this.copyTextSafe(shareText, {
          btn: ac,
          onSuccess: () => {
            playRichSfx('ui_tab');
            copied = true;
            if (ac && ac.isConnected) ac.textContent = en ? '✔ Certificate Copied' : '✔ 已复制战绩证书';
            this.toast(en ? '📋 Copied Arena Tower Honor Certificate to clipboard!' : '📋 已复制无尽试炼塔战绩证书到剪贴板！', 'good');
          },
          onRevert: () => { copied = false; },
        });
      };
      $('btn-arena-retry').onclick = () => { this.closeModal(); onRetry?.(); };
      $('btn-arena-home').onclick = () => { this.closeModal(); onExit?.(); };
      this._modalRerender = render;
      this._modalOnEsc = () => { this.closeModal(); onExit?.(); };
    };
    render();
  }

  // ---------- 自定义战术演武场配置与结算（支持自由微调双方兵力与随机史诗对局） ----------
  openSkirmishModal(onLaunch, onBack = null) {
    let presetId = SKIRMISH_PRESETS[0].id;
    let theme = SKIRMISH_PRESETS[0].theme;
    let classId = SKIRMISH_PRESETS[0].defaultClass || this.selectedClass || 'paladin';
    let scale = 1;
    let spectator = false;
    let customTitle = null;
    let selUnitP = 'angel';
    let selUnitE = 'dragon';
    let pArmy = SKIRMISH_PRESETS[0].playerArmy.map(a => ({ ...a }));
    let eArmy = SKIRMISH_PRESETS[0].enemyArmy.map(a => ({ ...a }));
    let wmState = { ...(SKIRMISH_PRESETS[0].warMachines || {}) };
    const syncPreset = (pr, sc = scale) => {
      customTitle = null;
      theme = pr.theme;
      classId = pr.defaultClass || classId;
      pArmy = pr.playerArmy.map(a => ({ type: a.type, count: Math.max(1, Math.round(a.count * sc)) }));
      eArmy = pr.enemyArmy.map(a => ({ ...a }));
      wmState = { ...(pr.warMachines || {}) };
    };
    const stepOf = (tp) => (tp === 'dragon' || tp === 'angel' || tp === 'champion' || tp === 'champion2') ? 1 : 2;
    const defaultAddCount = (tp) => (tp === 'dragon' || tp === 'angel') ? 2 : (tp === 'champion' || tp === 'champion2') ? 5 : (tp === 'griffin2' || tp === 'swordsman2' || tp === 'ghost') ? 10 : (tp === 'pikeman' || tp === 'archer' || tp === 'skeleton') ? 20 : 14;
    const calcPower = (arr) => arr.reduce((s, a) => {
      const u = UNITS[a.type];
      return s + (u ? Math.round(a.count * u.hp * (1 + (u.atk + u.def) * 0.05)) : 0);
    }, 0);
    const allUnitOpts = (cur) => Object.entries(UNITS).map(([k, u]) =>
      `<option value="${k}" ${k === cur ? 'selected' : ''}>${unitName(k, u.name)} (${getLang() === 'en' ? `HP ${u.hp}/ATK ${u.atk}` : `血${u.hp}/攻${u.atk}`})</option>`
    ).join('');
    const render = () => {
      const enSk = getLang() === 'en';
      const p = SKIRMISH_PRESETS.find(x => x.id === presetId) || SKIRMISH_PRESETS[0];
      const kbdTip = i18nT('tab.kbdHint', '使用 ← / → 方向键快捷切换页签');
      const presetCards = SKIRMISH_PRESETS.map(pr => {
        const active = !customTitle && pr.id === p.id;
        const pl = skirmishPresetLabel(pr);
        return `<div class="card sk-preset-card ${active ? 'card-built is-active' : ''}" role="tab" tabindex="0" aria-selected="${active ? 'true' : 'false'}" aria-label="${pl.title}" title="${kbdTip}" data-sk-preset="${pr.id}">
          <div class="sk-preset-head">
            <span class="sk-preset-orb">${icon(pr.icon || 'sword', 16)}</span>
            <div class="sk-preset-meta">
              <div class="sk-preset-title">${pl.title}</div>
              <span class="sk-preset-badge">${pl.badge}</span>
            </div>
            ${active ? '<span class="sk-preset-check">✔</span>' : ''}
          </div>
          <div class="card-stats sk-preset-desc">${pl.desc}</div>
        </div>`;
      }).join('');
      const themePills = SKIRMISH_THEMES.map(tm =>
        `<button type="button" role="tab" aria-selected="${theme === tm.id ? 'true' : 'false'}" class="wm-pill ${theme === tm.id ? 'active' : ''}" data-sk-theme="${tm.id}" title="${kbdTip}">${skirmishThemeLabel(tm)}</button>`
      ).join('');
      const clsPills = Object.values(HERO_CLASSES).map(hc =>
        `<button type="button" role="tab" aria-selected="${classId === hc.id ? 'true' : 'false'}" class="wm-pill ${classId === hc.id ? 'active' : ''}" data-sk-cls="${hc.id}" title="${kbdTip}">${heroPortrait(hc.id, 15)} ${heroShortName(hc)}</button>`
      ).join('');
      const scalePills = [
        { v: 0.75, lbl: i18nT('sk.scale.75', '硬核 75%') },
        { v: 1,    lbl: i18nT('sk.scale.100', '标准 100%') },
        { v: 1.25, lbl: i18nT('sk.scale.125', '精锐 125%') },
      ].map(sc => `<button type="button" role="tab" aria-selected="${scale === sc.v ? 'true' : 'false'}" class="wm-pill ${scale === sc.v ? 'active' : ''}" data-sk-scale="${sc.v}" title="${kbdTip}">${sc.lbl}</button>`).join('');
      const wmPills = [
        ['ballista', i18nT('sk.wm.ballista', '🏹 弩车')],
        ['tent', i18nT('sk.wm.tent', '✚ 帐篷')],
        ['ammo_cart', i18nT('sk.wm.ammo', '📦 弹药车')],
      ].map(([k, lbl]) => `<button type="button" aria-pressed="${wmState[k] ? 'true' : 'false'}" class="wm-pill ${wmState[k] ? 'active' : ''}" data-sk-wm="${k}">${lbl}</button>`).join('')
        + `<button type="button" id="btn-sk-spec" aria-pressed="${spectator ? 'true' : 'false'}" class="wm-pill ${spectator ? 'active' : ''}" title="${i18nT('sk.specTip', '开启后双方均由战术 AI 自动决战（战中可随时按 A 接管）')}">${enSk ? '🤖 AI Spectator' : '🤖 AI观战'}</button>`;
      const renderTroopRow = (a, idx, side, canDel) => {
        const stp = stepOf(a.type);
        const u = UNITS[a.type] || { name: a.type, hp: 10, atk: 2, def: 2, spd: 4 };
        const uDisp = unitName(a.type, u.name);
        const isEnemy = side === 'e';
        const statSub = enSk
          ? `HP ${u.hp} · ATK ${u.atk} · SPD ${u.spd}`
          : `血${u.hp} · 攻${u.atk} · 速${u.spd}`;
        return `<div class="sk-troop-row ${isEnemy ? 'is-enemy' : 'is-ally'}">
          <span class="sk-unit-crest">${unitBadge(a.type, 18)}</span>
          <div class="sk-troop-info">
            <span class="sk-u-title">${uDisp}<b class="sk-u-cnt">${a.count}</b></span>
            <span class="sk-u-sub">${statSub}</span>
          </div>
          <div class="sk-troop-ctrl">
            <button type="button" class="sk-adj-btn" data-sk-adj="${side}:${idx}:${-stp}" title="${enSk ? 'Decrease count' : '减少数量'}" aria-label="${enSk ? `Decrease ${uDisp} count` : `减少${uDisp}数量`}">−</button>
            <button type="button" class="sk-adj-btn is-plus" data-sk-adj="${side}:${idx}:${stp}" title="${enSk ? 'Increase count' : '增加数量'}" aria-label="${enSk ? `Increase ${uDisp} count` : `增加${uDisp}数量`}">+</button>
            ${canDel ? `<button type="button" class="sk-del-btn" data-sk-del="${side}:${idx}" title="${enSk ? 'Remove squad' : '移出编队'}" aria-label="${enSk ? `Remove ${uDisp} squad` : `移出${uDisp}编队`}">×</button>` : ''}
          </div>
        </div>`;
      };
      const myRows = pArmy.map((a, i) => renderTroopRow(a, i, 'p', pArmy.length > 1)).join('');
      const foeRows = eArmy.map((a, i) => renderTroopRow(a, i, 'e', eArmy.length > 1)).join('');
      const pPow = calcPower(pArmy), ePow = calcPower(eArmy);
      const totPow = Math.max(1, pPow + ePow);
      const pPct = Math.max(6, Math.min(94, Math.round((pPow / totPow) * 100)));
      const ePct = 100 - pPct;
      const balTone = Math.abs(pPct - 50) <= 6 ? 'even' : (pPct > 50 ? 'ally' : 'enemy');
      const balLabel = i18nT('sk.bal.' + balTone, balTone === 'even' ? '势均力敌' : (balTone === 'ally' ? '我军占优' : '敌军占优'));
      const artNames = (p.artifacts || []).map(k => artifactName(k, ARTIFACTS_FULL[k]?.name || k)).join(enSk ? ', ' : '、');
      const foeTitle = p.enemyHero?.name ? enemyNameLabel(p.enemyHero.name, i18nT('sk.wildLegion', '野外军团')) : i18nT('sk.wildLegion', '野外军团');
      const metaLine = enSk
        ? `Hero Lv.${p.heroLevel} · Mage Guild T${p.mageTier} · Relics: <b style="color:#c084fc">${artNames || 'None'}</b> (All 16 units customizable!)`
        : `英雄 Lv.${p.heroLevel} · 魔法塔 ${p.mageTier} 阶 · 神器：<b style="color:#c084fc">${artNames || '无'}</b>（支持全 16 兵种自由增编/裁撤与数量微调！）`;
      const addBar = (side, arr, curSel) => arr.length >= 6
        ? `<div style="font-size:10.5px;color:var(--text-dim);margin-top:5px">${i18nT('sk.addFull', '已满 6 编队（点击 × 可腾出编制）')}</div>`
        : `<div style="display:flex;gap:5px;margin-top:6px;align-items:center">
            <span id="sk-pick-med-${side}" class="sk-picker-medallion ${side === 'e' ? 'is-enemy' : 'is-ally'}">${unitBadge(curSel, 18)}</span>
            <select id="sk-add-sel-${side}" aria-label="${i18nT('sk.addUnitAria', '选择要增编的兵种')}" style="flex:1;min-width:0;padding:4px 6px;border-radius:5px;border:1px solid rgba(182,146,74,.4);background:rgba(12,9,6,.85);color:var(--text-hi);font-size:11px">${allUnitOpts(curSel)}</select>
            <button type="button" id="btn-sk-add-${side}" class="btn-gold btn-sm" style="padding:4px 8px;font-size:11px">${enSk ? '+ Add' : '+ 增编'}</button>
          </div>`;

      this.openModal(
        `<div class="modal-title">${icon('sword', 20)} ${i18nT('skirmish.title', '自定义战术演武场 · 自由沙盘对决')}</div>
         <div class="cards-wide sk-presets-grid" role="tablist" aria-label="${i18nT('sk.presetsAria', '演武场史诗预设')}" style="margin-bottom:10px">${presetCards}</div>
         <div class="panel-box" style="margin-bottom:10px">
           <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:6px">
             <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap" role="tablist" aria-label="${i18nT('sk.terrainAria', '战场地形选择')}"><span style="font-size:11.5px;color:var(--gold)">${i18nT('sk.terrain', '战场地形：')}</span>${themePills}</div>
             <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap" role="tablist" aria-label="${i18nT('sk.scaleAria', '我军规模选择')}"><span style="font-size:11.5px;color:var(--gold)">${i18nT('sk.scale', '我军规模：')}</span>${scalePills}</div>
           </div>
           <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;margin-bottom:6px">
             <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap" role="tablist" aria-label="${i18nT('sk.classAria', '统帅职业选择')}"><span style="font-size:11.5px;color:var(--gold)">${i18nT('sk.class', '统帅职业：')}</span>${clsPills}</div>
             <div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap" role="group" aria-label="${i18nT('sk.wmAria', '战争器械与观战开关')}"><span style="font-size:11.5px;color:var(--gold)">${i18nT('sk.wm', '战争器械：')}</span>${wmPills}</div>
           </div>
           <div style="font-size:11.5px;color:var(--text-dim);margin-bottom:8px">
             ✨ ${customTitle ? `<b style="color:#4ade80">🎲 ${customTitle}</b> · ` : ''}${metaLine}
           </div>
           <div id="sk-power-bar" class="sk-power-balance" data-ally-pct="${pPct}" data-enemy-pct="${ePct}" title="${i18nT('sk.powerBalance', '双方实时战力天平')}">
             <div class="sk-pb-top">
               <span>⚖ ${i18nT('sk.powerBalance', '双方实时战力天平')}</span>
               <span class="sk-pb-verdict is-${balTone}">${balLabel}</span>
             </div>
             <div class="sk-pb-row">
               <span class="sk-pb-lbl is-ally">🛡 ${pPct}% <small>(${pPow})</small></span>
               <div class="sk-pb-track">
                 <div class="sk-pb-fill-ally" style="width:${pPct}%"></div>
                 <div class="sk-pb-clash" style="left:${pPct}%"></div>
               </div>
               <span class="sk-pb-lbl is-enemy"><small>(${ePow})</small> ${ePct}% ☠</span>
             </div>
           </div>
           <div class="sk-armies-grid">
             <div class="sk-army-panel sk-ally-panel">
               <div class="sk-army-head is-ally"><span>${i18nT('sk.ally', '🛡 我方军团')} (${pArmy.length}/6)</span><span>${i18nT('sk.power', '战力')} <b>${pPow}</b></span></div>
               <div class="sk-troop-list">${myRows}</div>
               ${addBar('p', pArmy, selUnitP)}
             </div>
             <div class="sk-army-panel sk-enemy-panel">
               <div class="sk-army-head is-enemy"><span>${i18nT('sk.foe', '☠ 敌方军团')} (${eArmy.length}/6 · ${foeTitle})</span><span>${i18nT('sk.power', '战力')} <b>${ePow}</b></span></div>
               <div class="sk-troop-list">${foeRows}</div>
               ${addBar('e', eArmy, selUnitE)}
             </div>
           </div>
         </div>
         <div class="modal-btns">
           ${onBack ? `<button type="button" id="btn-sk-back" class="btn-gold">${i18nT('skirmish.back', '返回试炼塔')}</button>` : ''}
           <button id="btn-sk-rand" class="btn-gold" type="button">${i18nT('skirmish.rand', '🎲 随机史诗对局')}</button>
           <button id="btn-sk-share" class="btn-gold btn-sm" type="button" title="${enSk ? 'Copy SK1 skirmish code to share with friends' : '复制当前双方部队与地形配置码分享给好友挑战'}">${i18nT('sk.share', '📋 分享码')}</button>
           <button id="btn-sk-import" class="btn-gold btn-sm" type="button" title="${enSk ? 'Paste an SK1 skirmish code to load a match' : '粘贴好友分享的 SK1 演武码一键载入同款对局'}">${i18nT('sk.import', '📥 导入')}</button>
           <button type="button" id="btn-skirmish-go" class="btn-gold btn-primary">${i18nT('skirmish.go', '⚔ 立即开战')}</button>
           <button type="button" id="btn-close-modal" class="btn-gold">${i18nT('ui.close', '关闭')}</button>
         </div>
         <div id="sk-import-row" class="hidden" style="display:flex;gap:6px;margin-top:8px;align-items:center">
           <input id="sk-import-input" type="text" placeholder="${i18nT('sk.importPh', '粘贴 SK1:... 演武分享码')}" style="flex:1;padding:5px 8px;border-radius:6px;border:1px solid var(--gold-dark);background:rgba(12,9,6,.85);color:var(--text-hi);font-size:12px" />
           <button id="btn-sk-import-apply" class="btn-gold btn-sm btn-primary" type="button">${i18nT('sk.importApply', '载入对局')}</button>
         </div>`
      );
      this.els.modalBox.querySelectorAll('[data-sk-preset]').forEach(el => {
        el.onclick = () => {
          presetId = el.dataset.skPreset;
          const np = SKIRMISH_PRESETS.find(x => x.id === presetId) || SKIRMISH_PRESETS[0];
          syncPreset(np, scale);
          playRichSfx('ui_tab');
          render();
        };
      });
      this.els.modalBox.querySelectorAll('[data-sk-theme]').forEach(btn => {
        btn.onclick = () => { theme = btn.dataset.skTheme; playRichSfx('ui_tab'); render(); };
      });
      this.els.modalBox.querySelectorAll('[data-sk-cls]').forEach(btn => {
        btn.onclick = () => { classId = btn.dataset.skCls; playRichSfx('ui_tab'); render(); };
      });
      this.els.modalBox.querySelectorAll('[data-sk-scale]').forEach(btn => {
        btn.onclick = () => {
          scale = Number(btn.dataset.skScale) || 1;
          const np = SKIRMISH_PRESETS.find(x => x.id === presetId) || SKIRMISH_PRESETS[0];
          pArmy = np.playerArmy.map(a => ({ type: a.type, count: Math.max(1, Math.round(a.count * scale)) }));
          playRichSfx('ui_tab');
          render();
        };
      });
      this.els.modalBox.querySelectorAll('[data-sk-wm]').forEach(btn => {
        btn.onclick = () => { const k = btn.dataset.skWm; wmState[k] = !wmState[k]; playRichSfx('ui_tab'); render(); };
      });
      const specBtn = $('btn-sk-spec');
      if (specBtn) specBtn.onclick = () => { spectator = !spectator; playRichSfx('ui_tab'); render(); };
      this.els.modalBox.querySelectorAll('[data-sk-adj]').forEach(btn => {
        btn.onclick = () => {
          const [side, idxStr, dStr] = btn.dataset.skAdj.split(':');
          const arr = side === 'p' ? pArmy : eArmy;
          const idx = Number(idxStr), d = Number(dStr);
          if (!arr[idx]) return;
          arr[idx].count = Math.max(1, Math.min(99, arr[idx].count + d));
          playRichSfx('ui_tab');
          render();
        };
      });
      this.els.modalBox.querySelectorAll('[data-sk-del]').forEach(btn => {
        btn.onclick = () => {
          const [side, idxStr] = btn.dataset.skDel.split(':');
          const arr = side === 'p' ? pArmy : eArmy;
          if (arr.length <= 1) return;
          arr.splice(Number(idxStr), 1);
          playRichSfx('ui_tab');
          render();
        };
      });
      const wireAdd = (side, arr, setSel) => {
        const sel = $(`sk-add-sel-${side}`);
        const btn = $(`btn-sk-add-${side}`);
        const med = $(`sk-pick-med-${side}`);
        if (sel) sel.onchange = () => {
          setSel(sel.value);
          if (med) med.innerHTML = unitBadge(sel.value, 18);
        };
        if (btn && sel) btn.onclick = () => {
          const tp = sel.value;
          setSel(tp);
          if (!UNITS[tp]) return;
          const ex = arr.find(x => x.type === tp);
          const addCnt = defaultAddCount(tp);
          if (ex) {
            ex.count = Math.min(99, ex.count + addCnt);
          } else if (arr.length < 6) {
            arr.push({ type: tp, count: addCnt });
          }
          playRichSfx('coin');
          render();
        };
      };
      wireAdd('p', pArmy, v => { selUnitP = v; });
      wireAdd('e', eArmy, v => { selUnitE = v; });
      $('btn-sk-rand').onclick = () => {
        const pick = arr => arr[Math.floor(Math.random() * arr.length)];
        theme = pick(SKIRMISH_THEMES).id;
        classId = pick(Object.keys(HERO_CLASSES));
        const pPool = [
          { type: 'angel', count: 2 }, { type: 'champion2', count: 5 }, { type: 'griffin2', count: 10 },
          { type: 'archer2', count: 18 }, { type: 'swordsman2', count: 12 }, { type: 'pikeman2', count: 24 },
        ];
        const ePool = [
          { type: 'dragon', count: 2 }, { type: 'ghost', count: 14 }, { type: 'orc', count: 18 },
          { type: 'wolf', count: 16 }, { type: 'skeleton', count: 32 }, { type: 'champion2', count: 5 },
        ];
        const shuf = arr => [...arr].sort(() => Math.random() - 0.5).slice(0, 4).map(x => ({ ...x }));
        pArmy = shuf(pPool);
        eArmy = shuf(ePool);
        wmState = { ballista: Math.random() < 0.65, tent: Math.random() < 0.65, ammo_cart: Math.random() < 0.65 };
        customTitle = i18nT('sk.randTitle', '随机史诗沙盘对局');
        playRichSfx('horn');
        render();
      };
      $('btn-sk-share').onclick = () => {
        const payload = {
          p: presetId, t: theme, c: classId, s: scale, sp: spectator ? 1 : 0,
          w: [wmState.ballista ? 1 : 0, wmState.tent ? 1 : 0, wmState.ammo_cart ? 1 : 0],
          a: pArmy.map(x => [x.type, x.count]),
          e: eArmy.map(x => [x.type, x.count]),
        };
        const code = 'SK1:' + btoa(JSON.stringify(payload));
        const sb = $('btn-sk-share');
        this.copyTextSafe(code, {
          btn: sb,
          onSuccess: () => {
            playRichSfx('ui_tab');
            if (sb && sb.isConnected) sb.textContent = i18nT('sk.copied', '✔ 已复制');
            this.toast(enSk ? '📋 Copied SK1 Skirmish share code to clipboard!' : '📋 已复制自定义演武分享码（SK1）到剪贴板！', 'good');
          },
        });
      };
      $('btn-sk-import').onclick = () => {
        const row = $('sk-import-row');
        if (row) { row.classList.toggle('hidden'); $('sk-import-input')?.focus(); }
      };
      $('btn-sk-import-apply').onclick = () => {
        const raw = ($('sk-import-input')?.value || '').trim();
        if (!raw.startsWith('SK1:')) { this.toast(enSk ? 'Invalid share code: must start with SK1:' : '无效分享码：须以 SK1: 开头', 'warn'); return; }
        try {
          const obj = JSON.parse(atob(raw.slice(4)));
          const cleanArmy = arr => (Array.isArray(arr) ? arr : [])
            .filter(x => Array.isArray(x) && UNITS[x[0]] && Number.isFinite(Number(x[1])))
            .slice(0, 6)
            .map(([t, n]) => ({ type: t, count: Math.max(1, Math.min(99, Math.round(Number(n)))) }));
          const na = cleanArmy(obj.a), ne = cleanArmy(obj.e);
          if (!na.length || !ne.length) throw new Error('empty');
          if (SKIRMISH_PRESETS.some(x => x.id === obj.p)) presetId = obj.p;
          if (SKIRMISH_THEMES.some(x => x.id === obj.t)) theme = obj.t;
          if (HERO_CLASSES[obj.c]) classId = obj.c;
          if ([0.75, 1, 1.25].includes(Number(obj.s))) scale = Number(obj.s);
          if ('sp' in obj) spectator = !!obj.sp;
          if (Array.isArray(obj.w)) wmState = { ballista: !!obj.w[0], tent: !!obj.w[1], ammo_cart: !!obj.w[2] };
          pArmy = na; eArmy = ne; customTitle = i18nT('sk.importTitle', '导入好友演武对局');
          playRichSfx('relic_equip');
          this.toast(enSk ? '📥 Loaded SK1 skirmish match configuration!' : '📥 已成功载入演武分享码对局配置！', 'good');
          render();
        } catch (err) {
          this.toast(enSk ? 'Invalid SK1 share code format' : '演武分享码格式损坏，请核对后重试', 'warn');
        }
      };
      const bk = $('btn-sk-back');
      if (bk && onBack) bk.onclick = () => onBack();
      $('btn-skirmish-go').onclick = () => {
        this.closeModal();
        onLaunch?.({ presetId, title: customTitle || p.title, theme, classId, scale, spectator, playerArmy: pArmy, enemyArmy: eArmy, warMachines: wmState });
      };
      $('btn-close-modal').onclick = () => this.closeModal();
      this._modalRerender = render;
    };
    render();
  }

  openSkirmishResultModal(win, cfg, kills, report, onReplay, onConfig, onExit) {
    let copied = false;
    const render = () => {
      const en = getLang() === 'en';
      const isCb = typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
      const { sorted: squads, totalDmg, mvp, mvpHtml, medalsHtml, rowsHtml } = this._renderSquadBreakdownHtml(
        report?.squads || [],
        { ...(report || {}), win }
      );
      const totalStart = Math.max(1, squads.reduce((s, x) => s + (x.start || 0), 0));
      const totalEnd = squads.reduce((s, x) => s + (x.end || 0), 0);
      const survPct = Math.round((totalEnd / totalStart) * 100);
      const grade = !win ? { g: 'C', lbl: en ? 'Regroup' : '惜败重整', col: isCb ? '#fb923c' : '#fca5a5' }
        : survPct >= 100 ? { g: 'S+', lbl: en ? 'Flawless Mythic' : '零伤亡神话指挥', col: '#fde047' }
        : survPct >= 82  ? { g: 'S',  lbl: en ? 'Decisive Victory' : '精锐大捷', col: isCb ? '#56B4E9' : '#4ade80' }
        : survPct >= 55  ? { g: 'A',  lbl: en ? 'Triumphant' : '凯旋而归', col: isCb ? '#56B4E9' : '#60a5fa' }
        : { g: 'B', lbl: en ? 'Hard-Fought' : '浴血惨胜', col: '#fb923c' };
      const titleDisp = battleTitleLabel(cfg?.title, en ? 'Tactical Skirmish' : '战术演武');
      const pills = [
        `<span class="br-pill">📜 <b>${titleDisp}</b></span>`,
        `<span class="br-pill gold">🏅 ${en ? 'Grade' : '评级'} <b style="color:${grade.col}">${grade.g} · ${grade.lbl}</b> (${survPct}%)</span>`,
        `<span class="br-pill">⏱ ${i18nT('br.rounds', '回合')} <b>${report?.rounds || 1}</b></span>`,
        `<span class="br-pill">💀 ${i18nT('br.kills', '歼敌')} <b>${kills || 0}</b></span>`,
        `<span class="br-pill">⚔ ${i18nT('br.totalDmg', '总输出')} <b>${totalDmg}</b></span>`,
        (report?.healed > 0) && `<span class="br-pill heal">✚ ${en ? 'Heal' : '治疗'} <b>${report.healed}</b></span>`,
      ].filter(Boolean).join('');
      this.openModal(
        `<div class="br-crest-head ${win ? 'win' : 'lose'}">
           <div class="br-crest-emblem">${icon(win ? 'trophy' : 'skull', 24)}</div>
           <div class="modal-title end-title ${win ? 'win' : 'lose'}" style="margin-bottom:2px">${win ? (en ? '⚔ SKIRMISH VICTORY' : '⚔ 演武凯旋') : (en ? '☠ SKIRMISH DEFEAT' : '☠ 演武惜败')} · <span style="color:${grade.col}">${en ? `Rank ${grade.g}` : `${grade.g} 级`}</span></div>
         </div>
         <div class="br-pills">${pills}</div>
         ${medalsHtml}
         ${mvpHtml}
         ${rowsHtml ? `<div class="panel-box br-ledger-box"><h3 style="margin:0 0 6px;border:0;padding:0">${i18nT('br.squadBreakdown', '参战军团输出与战损明细')}</h3>${rowsHtml}</div>` : ''}
         <div class="modal-btns">
           <button type="button" id="btn-skirmish-replay" class="btn-gold btn-primary">🔄 ${en ? 'Rematch' : '再战一局'}</button>
           <button id="btn-sk-res-copy" class="btn-gold" type="button">${copied ? (en ? '✔ Copied' : '✔ 已复制战果') : (en ? '📋 Copy Result' : '📋 复制战果')}</button>
           <button type="button" id="btn-skirmish-cfg" class="btn-gold">⚙ ${en ? 'Edit Setup' : '调整演武配置'}</button>
           <button type="button" id="btn-skirmish-exit" class="btn-gold">🏠 ${en ? 'Main Menu' : '返回主界面'}</button>
         </div>`
      );
      const cpBtn = $('btn-sk-res-copy');
      if (cpBtn) cpBtn.onclick = () => {
        const txt = en
          ? `[HoMM 3D · Skirmish] ${titleDisp} — ${win ? 'Victory' : 'Defeat'} · Rank ${grade.g} (${survPct}% survived) · ${report?.rounds || 1} rds, ${kills || 0} kills, ${totalDmg} DMG${mvp ? ` · MVP ${unitName(mvp.type, mvp.name)}` : ''}`
          : `【英雄无敌3D · 战术演武场】《${cfg?.title || '战术演武'}》${win ? '胜利' : '惜败'} · 指挥评级 ${grade.g}（存活 ${survPct}%）· ${report?.rounds || 1} 回合歼敌 ${kills || 0} · 总输出 ${totalDmg}${mvp ? ` · MVP ${mvp.name}` : ''}`;
        this.copyTextSafe(txt, {
          btn: cpBtn,
          onSuccess: () => {
            playRichSfx('ui_tab');
            copied = true;
            if (cpBtn.isConnected) cpBtn.textContent = en ? '✔ Copied' : '✔ 已复制战果';
            this.toast(en ? '📋 Skirmish result copied to clipboard!' : '📋 已复制演武场战果评级到剪贴板！', 'good');
          },
          onRevert: () => { copied = false; },
        });
      };
      $('btn-skirmish-replay').onclick = () => { this.closeModal(); onReplay?.(); };
      $('btn-skirmish-cfg').onclick = () => { this.closeModal(); onConfig?.(); };
      $('btn-skirmish-exit').onclick = () => { this.closeModal(); onExit?.(); };
      this._modalRerender = render;
      this._modalOnEsc = () => { this.closeModal(); onExit?.(); };
    };
    render();
  }

  // ---------- 撤退确认 ----------
  confirmRetreat(onYes, opts = {}) {
    const en = getLang() === 'en';
    const ironNote = opts?.ironman
      ? `<div style="margin-top:8px;font-size:12px;color:#fca5a5">${en ? '☠ Ironman Mode: Retreat immediately saves the -25% troop loss (no reload).' : '☠ 铁人模式：撤退将立即覆盖存档记录 25% 战损，不可回档。'}</div>`
      : '';
    this.openModal(
      `<div class="modal-title">${en ? 'Confirm Retreat?' : '确认撤退？'}</div>
       <div class="end-stats">${en ? 'Retreating loses <b>25%</b> of each stack and ends this battle.' : '撤退将损失各部队 <b>25%</b> 兵力并结束战斗。'}${ironNote}</div>
       <div class="modal-btns">
         <button type="button" id="btn-retreat-yes" class="btn-gold btn-danger">${en ? 'Confirm Retreat' : '确认撤退'}</button>
         <button type="button" id="btn-retreat-no" class="btn-gold">${en ? 'Keep Fighting' : '继续战斗'}</button>
       </div>`
    );
    $('btn-retreat-yes').onclick = () => { this.closeModal(); onYes(); };
    $('btn-retreat-no').onclick = () => this.closeModal();
    this._modalRerender = () => this.confirmRetreat(onYes, opts);
  }

  // ---------- 胜利 CG ----------
  showVictoryCG(stats, onRestart, onContinue, epilogue = '黑龙巢穴已被摧毁，大陆重归和平！', onNextChapter = null, summary = null) {
    let copied = false;
    const render = () => {
      const en = getLang() === 'en';
      const statsHtml = typeof stats === 'function' ? stats() : stats;
      const epTxt = typeof epilogue === 'function' ? epilogue() : (en ? localizeRuntimeText(epilogue) : epilogue);
      const sumRibbon = summary ? `<div id="br-summary-ribbon" class="br-summary-ribbon is-win">
        <span class="br-rib-seg">⏱ ${i18nT('br.ribbonRounds', '回合')}: <b>${summary.rounds || 1}</b></span>
        <span class="br-rib-dot" aria-hidden="true">·</span>
        <span class="br-rib-seg is-xp">⭐ <b>+${summary.xpGain || 0} XP</b></span>
        <span class="br-rib-dot" aria-hidden="true">·</span>
        <span class="br-rib-seg is-medal ${summary.flawless ? 'is-flawless' : 'is-win'}">🎖 ${summary.flawless ? i18nT('br.ribbonFlawless', '零伤亡完胜') : i18nT('br.ribbonTactical', '凯旋授勋')}</span>
      </div>` : '';
      const nextRec = summary?.nextReplay;
      let restartBtnLabel = en ? 'New Campaign' : '重新开始';
      let nextRecHtml = '';
      if (nextRec && typeof nextRec === 'object') {
        const realIds = ['classic', 'twin_crowns', 'ashen', 'skirmish'];
        const clearedSc = (getProfile() || {}).clearedScenarios || {};
        const doneCount = Number.isFinite(Number(nextRec.done))
          ? Number(nextRec.done)
          : realIds.filter(id => !!clearedSc[id]).length;
        if (nextRec.kind === 'scenario') {
          const scKey = nextRec.scenario && Object.prototype.hasOwnProperty.call(SCENARIOS, nextRec.scenario) ? nextRec.scenario : 'classic';
          const hcKey = nextRec.heroClass && Object.prototype.hasOwnProperty.call(HERO_CLASSES, nextRec.heroClass) ? nextRec.heroClass : 'paladin';
          const scLabel = i18nT('scen.' + scKey, SCENARIOS[scKey]?.name || scKey);
          const hcFallback = HERO_CLASSES[hcKey]?.name?.split(' · ')?.[1] || HERO_CLASSES[hcKey]?.title || hcKey;
          const hcLabel = i18nT('clstag.' + hcKey, hcFallback);
          restartBtnLabel = i18nT('cg.restartScen', en ? '⚔ Play {scen} ({hero})' : '⚔ 挑战《{scen}》（{hero}）')
            .replaceAll('{scen}', scLabel)
            .replaceAll('{hero}', hcLabel);
          const recTxt = i18nT('cg.nextRecScen', en ? '🎯 Next Goal: Conquer [{scen}] (Realms {done}/4)' : '🎯 下一战推荐：征服《{scen}》（大陆皇冠 {done}/4）')
            .replaceAll('{scen}', scLabel)
            .replaceAll('{done}', String(doneCount));
          nextRecHtml = `<div class="cg-next-rec">${escHtmlUi(recTxt)}</div>`;
        } else if (nextRec.kind === 'hard') {
          restartBtnLabel = i18nT('cg.restartHard', en ? '🔥 New Hard Campaign' : '🔥 进阶【困难】新征程');
          const recTxt = i18nT('cg.nextRecHard', en ? '🎯 Next Goal: Conquer [Hard] Difficulty (Realms 4/4)' : '🎯 下一战推荐：进阶【困难】难度（大陆皇冠 4/4）');
          nextRecHtml = `<div class="cg-next-rec">${escHtmlUi(recTxt)}</div>`;
        } else if (nextRec.kind === 'dragon_fury') {
          restartBtnLabel = i18nT('cg.restartDragon', en ? '⚡ Dragon Fury Run' : '⚡ 挑战【巨龙狂潮】');
          const recTxt = i18nT('cg.nextRecDragon', en ? '🎯 Next Goal: Beat [Dragon Fury] Mutator (Realms 4/4)' : '🎯 下一战推荐：挑战【巨龙狂潮】词条（大陆皇冠 4/4）');
          nextRecHtml = `<div class="cg-next-rec">${escHtmlUi(recTxt)}</div>`;
        }
      }
      this.openModal(
        `<canvas id="cg-canvas"></canvas>
         <div class="cg-content">
           <div class="cg-title">${en ? 'VICTORY' : '胜 利'}</div>
           <div class="cg-sub">${epTxt}</div>
           ${sumRibbon}
           <div class="cg-stats">${statsHtml}${nextRecHtml}</div>
           <div class="modal-btns">
             ${onNextChapter ? `<button type="button" id="btn-cg-next-ch" class="btn-gold btn-primary">${en ? '⚔ Next Chapter (Carry Hero)' : '⚔ 进军下一章（继承英雄）'}</button>` : ''}
             <button type="button" id="btn-cg-continue" class="btn-gold ${onNextChapter ? 'cg-btn-secondary' : 'btn-primary'}">${en ? 'Continue Roaming' : '继续漫游'}</button>
             <button id="btn-cg-copy" class="btn-gold cg-btn-secondary" type="button">${copied ? (en ? '✔ Copied' : '✔ 已复制战报') : `📋 ${en ? 'Copy Chronicle' : '复制通关战报'}`}</button>
             <button type="button" id="btn-cg-restart" class="btn-gold cg-btn-secondary">${escHtmlUi(restartBtnLabel)}</button>
           </div>
           <div class="modal-key-hint">${i18nT('modal.returnMapHint', '按回车或空格键返回大地图')}</div>
         </div>`
      );
      $('btn-cg-copy').onclick = () => {
        const plain = `${en ? '[HoMM 3D · Grand Victory] ' : '【英雄无敌3D · 史诗凯旋】'}${epTxt} | ${String(statsHtml || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`;
        const shareTxt = formatVictoryShareText(summary, { en, fallbackText: plain });
        const cgb = $('btn-cg-copy');
        this.copyTextSafe(shareTxt, {
          btn: cgb,
          onSuccess: () => {
            playRichSfx('ui_tab');
            copied = true;
            if (cgb && cgb.isConnected) cgb.textContent = en ? '✔ Copied' : '✔ 已复制战报';
            this.toast(en ? '📋 Victory chronicle copied to clipboard!' : '📋 已复制史诗通关战报到剪贴板！', 'good');
          },
          onRevert: () => { copied = false; },
        });
      };
      $('btn-cg-restart').onclick = () => { this.stopConfetti(); this.closeModal(); onRestart?.(); };
      $('btn-cg-continue').onclick = () => { this.stopConfetti(); this.closeModal(); onContinue?.(); };
      if (onNextChapter) $('btn-cg-next-ch').onclick = () => { this.stopConfetti(); this.closeModal(); onNextChapter(); };
      this._modalRerender = render;
      this._modalOnEsc = () => { this.stopConfetti(); this.closeModal(); (onContinue || onRestart)?.(); };
      this.runConfetti();
    };
    render();
  }
  runConfetti() {
    this.stopConfetti();
    if (isReducedMotion()) return;
    const cv = $('cg-canvas');
    if (!cv) return;
    const lowPerf = typeof document !== 'undefined' && document.body?.classList?.contains('perf-low');
    const box = this.els.modalBox;
    cv.width = box.clientWidth; cv.height = box.clientHeight;
    const ctx = cv.getContext('2d');
    const colors = ['#ffd76b', '#ff8a5a', '#c26bff', '#7db3ff', '#7dff6a', '#ffe9b0'];
    const parts = [];
    const spawnBatch = lowPerf ? 2 : 4;
    const maxFrames = lowPerf ? 140 : 240;
    const spawn = () => {
      for (let i = 0; i < spawnBatch; i++) {
        parts.push({
          x: Math.random() * cv.width, y: -10,
          vx: (Math.random() - 0.5) * 1.6, vy: 1 + Math.random() * 2.2,
          s: 3 + Math.random() * 4, c: colors[Math.floor(Math.random() * colors.length)],
          r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
        });
      }
    };
    let frames = 0;
    const tick = () => {
      if (!$('cg-canvas')) { this.confettiTimer = 0; return; }
      if (frames++ < maxFrames) spawn();
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.x += p.vx; p.y += p.vy; p.r += p.vr;
        if (p.y > cv.height + 12) { parts.splice(i, 1); continue; }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        ctx.restore();
      }
      if (frames >= maxFrames && parts.length === 0) {
        this.confettiTimer = 0;
        return;
      }
      this.confettiTimer = requestAnimationFrame(tick);
    };
    tick();
  }
  stopConfetti() {
    if (this.confettiTimer) {
      cancelAnimationFrame(this.confettiTimer);
      this.confettiTimer = 0;
    }
  }

  // ---------- 结算画面 ----------
  showEnd(win, stats, onRestart, onContinue, onRetry = null, summary = null, onBackToMap = null) {
    let copied = false;
    const render = () => {
      const en = getLang() === 'en';
      const statsHtml = typeof stats === 'function' ? stats() : stats;
      const title = win ? (en ? 'VICTORY' : '胜 利') : (en ? 'DEFEAT' : '战 败');
      const sumRibbon = summary ? `<div id="br-summary-ribbon" class="br-summary-ribbon ${win ? 'is-win' : 'is-lose'}">
        <span class="br-rib-seg">⏱ ${i18nT('br.ribbonRounds', '回合')}: <b>${summary.rounds || 1}</b></span>
        <span class="br-rib-dot" aria-hidden="true">·</span>
        <span class="br-rib-seg is-xp">${summary.xpGain > 0 ? `⭐ <b>+${summary.xpGain} XP</b>` : `💀 <b>${summary.kills || 0} ${en ? 'Kills' : '击杀'}</b>`}</span>
        <span class="br-rib-dot" aria-hidden="true">·</span>
        <span class="br-rib-seg is-medal ${win ? (summary.flawless ? 'is-flawless' : 'is-win') : 'is-lose'}">🎖 ${win ? (summary.flawless ? i18nT('br.ribbonFlawless', '零伤亡完胜') : i18nT('br.ribbonTactical', '凯旋授勋')) : i18nT('br.ribbonDefiant', '虽败犹荣')}</span>
      </div>` : '';
      const hasBack = !win && !!onBackToMap;
      const retryLabel = hasBack
        ? escHtmlUi(i18nT('end.retryShort', '⚔ 再战本场'))
        : (en ? '⚔ Retry Battle' : '⚔ 重新挑战本场战斗');
      const restartPrimary = !hasBack && !(!win && onRetry) && !(win && onContinue);
      const endKeyHint = win && onContinue
        ? i18nT('modal.returnMapHint', '按回车或空格键返回大地图')
        : (hasBack
            ? i18nT('modal.defeatBackHint', '按回车或 ESC 退回战前地图')
            : (!win && onRetry
                ? i18nT('modal.retryHint', '按回车键重战本场')
                : i18nT('modal.restartHint', '按回车键重新启程')));
      this.openModal(
        `<div class="br-crest-head ${win ? 'win' : 'lose'}">
           <div class="br-crest-emblem">${icon(win ? 'trophy' : 'skull', 28)}</div>
           <div class="modal-title end-title ${win ? 'win' : 'lose'}" style="margin-bottom:2px">${title}</div>
         </div>
         ${sumRibbon}
         <div class="end-stats">${statsHtml}</div>
         <div class="modal-btns">
           ${hasBack ? `<button type="button" id="btn-back-prebattle" class="btn-gold btn-primary">${escHtmlUi(i18nT('end.backPrebattle', '↩ 退回战前地图'))}</button>` : ''}
           ${!win && onRetry ? `<button type="button" id="btn-retry-battle" class="btn-gold${hasBack ? '' : ' btn-primary'}">${retryLabel}</button>` : ''}
           ${win ? `<button id="btn-copy-end" class="btn-gold btn-sm" type="button" title="${en ? 'Copy victory honor summary to clipboard' : '复制本局通关荣誉评分与战绩卡片'}">${copied ? (en ? '✔ Copied' : '✔ 已复制') : `📋 ${en ? 'Copy Summary' : '复制战绩'}`}</button>` : ''}
           ${win && onContinue ? `<button type="button" id="btn-continue" class="btn-gold btn-primary">${en ? 'Continue Roaming' : '继续漫游'}</button>` : ''}
           <button type="button" id="btn-restart" class="btn-gold${restartPrimary ? ' btn-primary' : ''}">${en ? 'New Campaign' : '重新开始'}</button>
         </div>
         <div class="modal-key-hint">${endKeyHint}</div>`
      );
      const ceBtn = $('btn-copy-end');
      if (ceBtn) ceBtn.onclick = () => {
        const plain = (statsHtml || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{2,}/g, '\n').trim();
        const txt = `${en ? '🏆 [HoMM 3D · Age of Thrones — Campaign Victory]' : '🏆【英雄无敌 3D · 王座纪元 — 战役通关荣誉战绩】'}\n${plain}`;
        const shareTxt = formatVictoryShareText(summary, { en, fallbackText: txt });
        this.copyTextSafe(shareTxt, {
          btn: ceBtn,
          onSuccess: () => {
            playRichSfx('ui_tab');
            copied = true;
            if (ceBtn.isConnected) ceBtn.textContent = en ? '✔ Copied' : '✔ 已复制';
            this.toast(en ? '📋 Victory summary copied to clipboard!' : '📋 已复制战役通关荣誉战绩到剪贴板！', 'good');
          },
          onRevert: () => { copied = false; },
        });
      };
      const restartBtn = $('btn-restart');
      if (restartBtn) restartBtn.onclick = () => { this.closeModal(); onRestart?.(); };
      const contBtn = $('btn-continue');
      if (win && onContinue && contBtn) contBtn.onclick = () => { this.closeModal(); onContinue(); };
      const backBtn = $('btn-back-prebattle');
      if (hasBack && backBtn) backBtn.onclick = () => { this.closeModal(); onBackToMap(); };
      const retryBtn = $('btn-retry-battle');
      if (!win && onRetry && retryBtn) retryBtn.onclick = () => { this.closeModal(); onRetry(); };
      this._modalRerender = render;
      const onEsc = () => {
        if (win && onContinue) {
          this.closeModal();
          onContinue();
          return;
        }
        if (hasBack) {
          this.closeModal();
          onBackToMap();
          return;
        }
        this._modalOnEsc = onEsc;
        const rb = $('btn-restart');
        try { rb?.focus?.({ preventScroll: true }); } catch (e) {}
        return false;
      };
      this._modalOnEsc = onEsc;
    };
    render();
  }

  hideStart() { this.els.startScreen.classList.add('hidden'); }
}
