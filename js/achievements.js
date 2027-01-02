// ================= 玩家生涯与 Steam 风格成就系统 =================
import { ACHIEVEMENTS } from './content.js';

const PROFILE_KEY = 'homm3d_profile_v1';

const DEFAULT_PROFILE = () => ({
  unlocked: {},          // id -> timestamp
  clearedScenarios: {},  // scenarioId -> bestDay
  clearedClasses: {},    // classId -> bestDay
  stats: {
    wins: 0,
    totalKills: 0,
    spellsCast: 0,
    landmarksVisited: 0,
    castlesConquered: 0,
    bestDay: null,
  },
});

let profile = loadProfile();
let onUnlockCallback = null;

function loadProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE();
    const parsed = JSON.parse(raw);
    return {
      unlocked: parsed.unlocked || {},
      clearedScenarios: parsed.clearedScenarios || {},
      clearedClasses: parsed.clearedClasses || {},
      stats: { ...DEFAULT_PROFILE().stats, ...(parsed.stats || {}) },
    };
  } catch (e) {
    return DEFAULT_PROFILE();
  }
}

function saveProfile() {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch (e) { /* 忽略存储异常 */ }
}

export function setAchievementListener(fn) {
  onUnlockCallback = fn;
}

export function getProfile() {
  return profile;
}

export function isUnlocked(id) {
  return !!profile.unlocked[id];
}

export function unlockAchievement(id) {
  if (profile.unlocked[id]) return false;
  const def = ACHIEVEMENTS.find(a => a.id === id);
  if (!def) return false;
  profile.unlocked[id] = Date.now();
  saveProfile();
  if (onUnlockCallback) onUnlockCallback(def);
  return true;
}

export function addCareerStat(key, delta = 1) {
  profile.stats[key] = (profile.stats[key] || 0) + delta;
  saveProfile();
  if (key === 'totalKills' && profile.stats.totalKills >= 500) unlockAchievement('killer_500');
  if (key === 'spellsCast' && profile.stats.spellsCast >= 10) unlockAchievement('spell_master');
  if (key === 'castlesConquered' && profile.stats.castlesConquered >= 1) unlockAchievement('castle_destroy');
}

export function recordVictory({ day, diff, scenario, heroClass }) {
  profile.stats.wins = (profile.stats.wins || 0) + 1;
  if (!profile.stats.bestDay || day < profile.stats.bestDay) profile.stats.bestDay = day;
  if (scenario) {
    profile.clearedScenarios = profile.clearedScenarios || {};
    const prev = profile.clearedScenarios[scenario];
    if (!prev || day < prev) profile.clearedScenarios[scenario] = day;
  }
  if (heroClass) {
    profile.clearedClasses = profile.clearedClasses || {};
    const prevCls = profile.clearedClasses[heroClass];
    if (!prevCls || day < prevCls) profile.clearedClasses[heroClass] = day;
  }
  saveProfile();
  unlockAchievement('dragon_slayer');
  if (day <= 12) unlockAchievement('speedrunner');
  if (diff === 'hard') unlockAchievement('hard_victor');
  if (scenario === 'twin_crowns' || scenario === 'ashen') unlockAchievement('twin_victory');
}

export function getCommanderRank() {
  const done = Object.keys(profile.unlocked).length;
  const wins = profile.stats.wins || 0;
  const pts = done * 10 + wins * 25;
  if (pts >= 320) return { title: '创世神话帝皇', tier: 'legendary', pts, nextTitle: null, nextPts: 320 };
  if (pts >= 220) return { title: '永恒至尊皇帝', tier: 'legendary', pts, nextTitle: '创世神话帝皇', nextPts: 320 };
  if (pts >= 140) return { title: '屠龙圣王',     tier: 'epic',      pts, nextTitle: '永恒至尊皇帝', nextPts: 220 };
  if (pts >= 80)  return { title: '王国大元帅',   tier: 'rare',      pts, nextTitle: '屠龙圣王',     nextPts: 140 };
  if (pts >= 30)  return { title: '银盾统帅',     tier: 'common',    pts, nextTitle: '王国大元帅',   nextPts: 80 };
  return { title: '见习领主', tier: 'common', pts, nextTitle: '银盾统帅', nextPts: 30 };
}

export function achievementProgress() {
  const total = ACHIEVEMENTS.length;
  const done = Object.keys(profile.unlocked).length;
  return { done, total };
}
