// ================= 主控制器 =================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MAP, BATTLE, UNITS, MINES, ARTIFACTS, SKILLS, SPELLS, UPGRADE_BASE, BARRACKS_COST, RECRUITABLE, RECRUITABLE2 } from './config.js';
import { DIFF, setDifficulty, getDifficultyKey } from './difficulty.js';
import { Tweens, easeOut, easeLinear, initAudio, sfx, clamp, setMuted, startBgm, stopBgm, preloadSfx, refreshBgmVolume, suspendUtilsAudio, resumeUtilsAudio, getUtilsPerfStats } from './utils.js';
import { WorldMap } from './map.js';
import { Battle } from './battle.js';
import {
  UI, normalizeBuildQueue, isReducedMotion, buildSeedShareUrl, effectiveUnitCostFor,
  getWisdomMasteryNewSpells, formatSkillGrowthSummaryToast,
  getKingdomOwnedArtifacts, getArtifactSetStatus, getHeroSetSummary,
  findStashResonanceMatches, rollRestockArtifacts, wouldSellingEquippedBreakSet,
  getRandomEventArtifactPool, hasPickableEventChoice, getEventChoicePreview,
  calcDiplomacyPreview, formatChoiceKeyHint,
  evalStackPowerRaw, evalStackPower, evalArmyPower, getHeroCombatSpecialtySet,
  planSmartArmyOrder, findRemnantStacks, findEvictableWeakStack, planHeroRally,
  pickTransferCandidateIndex,
  planSmartReinforce, getSiegeSpellReadiness, getSiegeBattleSpellCost,
} from './ui.js';
import { Minimap } from './minimap.js';
import { preloadAllAssets, preloadGroup, getBootAssets, getBackgroundAssets, getCached, getLoaderCacheStats } from './assets/loader.js';
import { UNIT_ASSETS, HERO_ASSETS } from './assets/manifest.js';
import { getFactoryPoolStats } from './assets/factory.js';
import { getRigPerfStats } from './assets/rigging.js';
import { getAngelPoolStats } from './assets/angel_model.js';
import {
  HERO_CLASSES, TAVERN_HEROES, TOWN_BUILDINGS, ADVENTURE_SPELLS, ARTIFACTS_FULL, ARTIFACT_SETS,
  LANDMARKS, SCENARIOS, MUTATORS, WEEK_EVENTS, UNIT_TRAITS,
} from './content.js';
import { KINGDOM_EVENTS } from './events.js';
import { setAchievementListener, unlockAchievement, addCareerStat, recordVictory, getProfile } from './achievements.js';
import { getVolumes, setVolumes, startBattleMusic, stopBattleMusic, startCastleMusic, stopCastleMusic, startMapAmbience, stopMapAmbience, setMapNightFactor, setMapBiomeFactor, playRichSfx, playUiSfx, playSpellSchoolSfx, playUnitAttackSfx, getAudioSafetyStats, suspendAudioEngine, resumeAudioEngine } from './audio_ex.js';
import {
  setLang, getLang, t as i18nT, unitName, spellName, traitName,
  skillName, weekEventName, artifactName, artifactDesc, artifactSetName, artifactSetDesc,
  mineName, landmarkName, landmarkDesc, resName, buildingName, battleTitleLabel, enemyNameLabel, heroShortName, localizeRuntimeText,
  worldObjectLabel, enemyHeroWorldLabel, skirmishPresetLabel,
  advSpellName, arenaWaveTitle, campaignBonusInfo, campaignChapterInfo,
  kingdomEventInfo, kingdomEventOutcome, normalizeSkillKey, formatHotkeyLabelHtml,
} from './i18n.js';
import { CAMPAIGN_CHAPTERS, CAMPAIGN_DISPATCHES, loadCampaign, saveCampaign, recordCampaignChapterWin } from './campaign.js';
import { createArenaStartingArmy, getArenaWave, rollArenaDraftChoices, recordArenaWave, loadArenaRecord, saveArenaRun, loadArenaRun, clearArenaRun, SKIRMISH_PRESETS } from './arena.js';
import { getRegionAt } from './regions.js';
import { initGamepad, pollGamepad, isGamepadConnected } from './gamepad.js';
import { TownScene3D } from './town_scene.js';
import { createFrameMonitor, getSceneStats, getSharedMaterialCacheSize } from './perf_utils.js';
import {
  makeDetailTexture, makeHexTileTexture, makeSiegeCobbleTexture, makeBattleDecalTexture,
  makeEnvBarkTextures, makeEnvFoliageTextures, makeEnvCliffTextures, makeEnvAshlarTextures, makeEnvTimberTextures,
  getTextureCacheStats,
} from './textures.js';
import {
  makeLavaMaterial, makeMoatWaterMaterial, makeGrailBeamMaterial, makePortalVortexMaterial, makeAtmosphereSkyMaterial,
} from './shaders.js';

// ---------- 冒烟测试参数（?smoke=map|battle） ----------
const SMOKE = new URLSearchParams(location.search).get('smoke');

// ---------- Phase 11: 分享种子回流解析与战报高光状态 ----------
function parseInboundSeedParams(search) {
  const params = new URLSearchParams(search || '');
  if (params.get('smoke')) return null;
  const seed = String(params.get('seed') || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{1,16}$/.test(seed)) return null;
  const rawS = String(params.get('s') || '').trim();
  const scenario = Object.prototype.hasOwnProperty.call(SCENARIOS, rawS) ? rawS : 'classic';
  const rawD = String(params.get('d') || '').trim();
  const diff = (rawD === 'easy' || rawD === 'normal' || rawD === 'hard') ? rawD : 'normal';
  const rawC = String(params.get('c') || '').trim();
  const heroClass = Object.prototype.hasOwnProperty.call(HERO_CLASSES, rawC) ? rawC : 'paladin';
  const mutators = [];
  const seenM = new Set();
  const rawM = String(params.get('m') || '');
  if (rawM) {
    for (const part of rawM.split(',')) {
      const k = part.trim();
      if (!k || seenM.has(k) || !Object.prototype.hasOwnProperty.call(MUTATORS, k)) continue;
      seenM.add(k);
      mutators.push(k);
      if (mutators.length >= 6) break;
    }
  }
  return { seed, scenario, diff, heroClass, mutators };
}
let _inboundSeedChallenge = SMOKE ? null : parseInboundSeedParams(typeof location !== 'undefined' ? location.search : '');
function isInboundDefaultRecommended(cfg) {
  return !!(
    cfg &&
    cfg.seed === RECOMMENDED_RUN.mapSeed &&
    cfg.scenario === RECOMMENDED_RUN.scenario &&
    cfg.diff === RECOMMENDED_RUN.diff &&
    cfg.heroClass === RECOMMENDED_RUN.heroClass &&
    (!cfg.mutators || !cfg.mutators.length)
  );
}
function clearInboundSeedQuery(
  loc = (typeof location !== 'undefined' ? location : null),
  hist = (typeof history !== 'undefined' ? history : null),
) {
  _inboundSeedChallenge = null;
  ui.clearInboundSeedChallenge?.();
  if (loc?.search && typeof hist?.replaceState === 'function') {
    const params = new URLSearchParams(loc.search);
    if (['seed', 's', 'd', 'c', 'm'].some(k => params.has(k))) {
      hist.replaceState(null, '', `${loc.pathname || ''}${loc.hash || ''}`);
    }
  }
}
function shouldHighlightBattleReport({ win = true, isRecommendedEarly = false, startPlayerTotal = 0, endTotal = 0, rounds = 1, kills = 0 } = {}) {
  if (!win || isRecommendedEarly) return false;
  return (startPlayerTotal > 0 && endTotal >= startPlayerTotal) || (rounds <= 2 && kills >= 10);
}
let _battleReportHighlighted = false;
function setBattleReportHighlight(on) {
  _battleReportHighlighted = !!on;
  if (typeof document !== 'undefined') {
    const btn = document.getElementById('btn-last-report');
    if (btn) {
      if (_battleReportHighlighted) btn.setAttribute('data-highlight', '1');
      else btn.removeAttribute('data-highlight');
    }
  }
}

// ---------- 设备与画质（须在渲染器之前） ----------
const IS_MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (('ontouchstart' in window) && Math.min(window.innerWidth, window.innerHeight) < 820);
function safeReadStorage(key, fallback = null) {
  try { return localStorage.getItem(key); } catch (e) { return fallback; }
}
function safeWriteStorage(key, val) {
  try { localStorage.setItem(key, String(val)); return true; } catch (e) { return false; }
}
const rawQuality = safeReadStorage('homm_quality');
const savedQuality = ['auto', 'high', 'medium', 'low'].includes(rawQuality) ? rawQuality : null;
const savedMute = safeReadStorage('homm_mute');
const rawUiScale = safeReadStorage('homm_uiscale');
const savedUiScale = ['0.9', '1', '1.1'].includes(rawUiScale) ? rawUiScale : '1';
setMuted(savedMute === '1');

// ---------- 渲染器 ----------
const container = document.getElementById('game');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: !IS_MOBILE, powerPreference: 'high-performance' });
} catch (e) {
  document.body.innerHTML = '<div style="color:#fff;padding:40px;font-size:20px">当前环境不支持 WebGL，无法运行游戏。</div>';
  throw e;
}
let _isSoftwareGpu = false;
try {
  const gl = renderer.getContext();
  const dbg = gl?.getExtension?.('WEBGL_debug_renderer_info');
  const rStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl?.getParameter?.(gl.RENDERER) || '');
  _isSoftwareGpu = /swiftshader|llvmpipe|software|mesa offscreen|basic render/i.test(rStr);
} catch (e) {}
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, IS_MOBILE ? 1.25 : 1.5));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
let _webglContextLost = false;
const _bootMetrics = {
  startedAt: performance.now(), doneAt: null, elapsedMs: null,
  firstFrameAt: null, firstFrameMs: null,
  firstWorldFrameAt: null, firstWorldFrameMs: null,
  navToFirstFrameMs: null, navToFirstWorldFrameMs: null, navToBootDoneMs: null,
  coreTotal: 0, coreOk: 0, coreFallback: 0, coreTimedOut: false, coreDegraded: false,
  coreBuildingsRequested: 0, bootConcurrency: 0, bgConcurrency: 0,
  modelWaitStartedAt: null, modelWaitMs: null,
  worldBuildStartedAt: null, worldBuildMs: null, worldBuildCount: 0,
  bgAssetsDone: false, bgAssetsOk: 0, bgAssetsTotal: 0, bgAssetsFailed: 0,
};
const BOOT_ITEM_TIMEOUT_MS = 8000;
const BOOT_GROUP_TIMEOUT_MS = 10000;
let _coreBootPaths = [];
let _degradedToastShown = false;
let _lastLoopModelCheckTs = 0;

function buildSlimBootAssets(raw = getBootAssets()) {
  return {
    units: [...(raw?.units || [])],
    heroes: [...(raw?.heroes || [])],
    buildings: [],
  };
}

function getAssetConcurrency(isMobile = IS_MOBILE) {
  return {
    boot: isMobile ? 3 : 5,
    bg: isMobile ? 2 : 4,
  };
}

function getGroupGlbPaths(groups) {
  const out = [];
  const seen = new Set();
  const push = (p) => { if (p && !seen.has(p)) { seen.add(p); out.push(p); } };
  for (const k of (groups?.units || [])) {
    if (UNIT_ASSETS[k]?.path) push(UNIT_ASSETS[k].path);
  }
  for (const k of (groups?.heroes || [])) {
    if (HERO_ASSETS[k]?.path) push(HERO_ASSETS[k].path);
  }
  return out;
}

function countCachedPaths(paths) {
  let n = 0;
  for (const p of paths) {
    if (getCached(p)) n++;
  }
  return n;
}

function computeNavElapsedMs(perfNowTs, navStart = (performance?.getEntriesByType?.('navigation')?.[0]?.startTime ?? 0)) {
  if (!Number.isFinite(perfNowTs)) return null;
  const base = Number.isFinite(navStart) ? navStart : 0;
  return +Math.max(0, perfNowTs - base).toFixed(1);
}

function createDeferredModelRefresher({
  canRefreshNow,
  getCachedCount,
  doRefresh,
  scheduleTimer = setTimeout,
  clearTimer = clearTimeout,
  debounceMs = 150,
  initialCachedCount = 0,
} = {}) {
  let pending = false;
  let timer = null;
  let refreshCount = 0;
  let lastRefreshedCount = Math.max(0, Number(initialCachedCount) || 0);

  const safeCachedCount = () => {
    const n = Number(getCachedCount?.());
    return Number.isFinite(n) && n >= 0 ? n : 0;
  };
  const cancelTimer = () => {
    if (timer !== null) {
      try { clearTimer(timer); } catch (e) {}
      timer = null;
    }
  };
  const syncCachedCount = (n) => {
    const next = Math.max(0, Number(n) || 0);
    lastRefreshedCount = next;
    if (pending && safeCachedCount() <= lastRefreshedCount) {
      pending = false;
      cancelTimer();
    }
  };
  const flush = () => {
    cancelTimer();
    if (!pending) return false;
    if (!canRefreshNow?.()) {
      pending = true;
      return false;
    }
    const cur = safeCachedCount();
    if (cur <= lastRefreshedCount) {
      pending = false;
      return false;
    }
    pending = false;
    lastRefreshedCount = cur;
    refreshCount++;
    doRefresh?.();
    return true;
  };
  const notifyModelsArrived = () => {
    pending = true;
    cancelTimer();
    timer = scheduleTimer(() => {
      timer = null;
      flush();
    }, debounceMs);
  };
  const checkAndNotify = () => {
    if (safeCachedCount() > lastRefreshedCount) {
      notifyModelsArrived();
      return true;
    }
    return false;
  };
  const onReturnToMap = () => {
    if (safeCachedCount() > lastRefreshedCount) pending = true;
    if (!pending) return false;
    return flush();
  };
  return {
    syncCachedCount,
    notifyModelsArrived,
    checkAndNotify,
    flush,
    onReturnToMap,
    isPending: () => pending,
    getStats: () => ({ refreshCount, lastRefreshedCount, pending }),
  };
}

const OFFLINE_SHELL_PATHS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/main.js',
  './js/config.js',
  './js/difficulty.js',
  './js/utils.js',
  './js/map.js',
  './js/battle.js',
  './js/ui.js',
  './js/minimap.js',
  './js/textures.js',
  './js/shaders.js',
  './js/icons.js',
  './js/portraits.js',
  './js/perf_utils.js',
  './js/town_scene.js',
  './js/town_view.js',
  './js/events.js',
  './js/i18n.js',
  './js/campaign.js',
  './js/arena.js',
  './js/regions.js',
  './js/gamepad.js',
  './js/content.js',
  './js/achievements.js',
  './js/landmarks3d.js',
  './js/audio_ex.js',
  './js/models.js',
  './js/assets/manifest.js',
  './js/assets/loader.js',
  './js/assets/rigging.js',
  './js/assets/angel_model.js',
  './js/assets/factory.js',
];

const REQUIRED_CDN_BASE_URLS = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/RenderPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/postprocessing/OutputPass.js',
  'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/loaders/GLTFLoader.js',
];

const THREE_CDN_MODULE_RE = /^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.160\.0\/.*\.(?:m?js)(?:\?.*)?$/i;

function buildOfflineAssetManifest({
  baseUrl = (typeof location !== 'undefined' ? location.href : 'http://localhost/'),
  resourceEntries = (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('resource') : []),
  bootAssets = buildSlimBootAssets(getBootAssets()),
  bgAssets = getBackgroundAssets(),
} = {}) {
  const resolveUrl = (p) => new URL(p, baseUrl).href;
  const shell = OFFLINE_SHELL_PATHS.map(resolveUrl);
  const cdnSet = new Set(REQUIRED_CDN_BASE_URLS);
  if (Array.isArray(resourceEntries)) {
    for (const entry of resourceEntries) {
      const name = typeof entry === 'string' ? entry : entry?.name;
      if (typeof name === 'string' && THREE_CDN_MODULE_RE.test(name)) cdnSet.add(name);
    }
  }
  const glbSet = new Set();
  for (const p of getGroupGlbPaths(bootAssets)) glbSet.add(resolveUrl(p));
  for (const p of getGroupGlbPaths(bgAssets)) glbSet.add(resolveUrl(p));
  return {
    shell,
    cdn: [...cdnSet],
    glbs: [...glbSet],
    optional: { categories: ['audio', 'fonts'], excludedFromCore: true },
  };
}

function createOfflineManager({
  sw = (typeof navigator !== 'undefined' ? navigator.serviceWorker : null),
  cachesApi = (typeof caches !== 'undefined' ? caches : null),
  fetchFn = (typeof fetch === 'function' ? (...args) => fetch(...args) : null),
  getResourceEntries = () => (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function' ? performance.getEntriesByType('resource') : []),
  baseUrl = (typeof location !== 'undefined' ? location.href : 'http://localhost/'),
  bootAssets = buildSlimBootAssets(getBootAssets()),
  bgAssets = getBackgroundAssets(),
  concurrency = 2,
  swWaitTimeoutMs = 4000,
  versionTimeoutMs = 2500,
  settleMs = 250,
  onChange = null,
} = {}) {
  const emptyCounts = (m) => ({
    shell: { ok: 0, total: m.shell.length },
    cdn: { ok: 0, total: m.cdn.length },
    glbs: { ok: 0, total: m.glbs.length },
  });
  const initManifest = buildOfflineAssetManifest({
    baseUrl,
    resourceEntries: getResourceEntries?.() || [],
    bootAssets,
    bgAssets,
  });
  let snapshot = {
    status: 'uncontrolled',
    phase: 'idle',
    version: null,
    cacheName: null,
    counts: emptyCounts(initManifest),
    missingTotal: initManifest.shell.length + initManifest.cdn.length + initManifest.glbs.length,
    missingUrls: [],
    done: 0,
    total: 0,
    failed: 0,
    optional: { ...initManifest.optional },
    checkedAt: null,
  };
  let inflightPrepare = null;

  const cloneSnapshot = () => ({
    ...snapshot,
    counts: {
      shell: { ...snapshot.counts.shell },
      cdn: { ...snapshot.counts.cdn },
      glbs: { ...snapshot.counts.glbs },
    },
    missingUrls: snapshot.missingUrls.slice(),
    optional: { ...snapshot.optional, categories: [...(snapshot.optional?.categories || [])] },
  });

  const emit = (patch) => {
    snapshot = { ...snapshot, ...patch };
    const out = cloneSnapshot();
    try { onChange?.(out); } catch (e) {}
    return out;
  };

  const getManifest = () => buildOfflineAssetManifest({
    baseUrl,
    resourceEntries: getResourceEntries?.() || [],
    bootAssets,
    bgAssets,
  });

  const queryVersion = (controller) => new Promise((resolve) => {
    if (!controller || typeof controller.postMessage !== 'function') {
      resolve(null);
      return;
    }
    let settled = false;
    let timer = null;
    let port1 = null;
    const finish = (val) => {
      if (settled) return;
      settled = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      if (port1) {
        try { port1.onmessage = null; } catch (e) {}
        try { port1.close?.(); } catch (e) {}
        port1 = null;
      }
      resolve(val);
    };
    timer = setTimeout(() => finish(null), versionTimeoutMs);
    try {
      if (typeof MessageChannel === 'function') {
        const ch = new MessageChannel();
        port1 = ch.port1;
        port1.onmessage = (ev) => {
          const d = ev?.data;
          if (d && d.type === 'VERSION' && d.cache) {
            finish({ version: d.version || null, cache: d.cache });
          } else {
            finish(null);
          }
        };
        controller.postMessage({ type: 'GET_VERSION' }, [ch.port2]);
      } else {
        finish(null);
      }
    } catch (e) {
      finish(null);
    }
  });

  const waitForController = () => new Promise((resolve) => {
    if (!sw) { resolve(null); return; }
    if (sw.controller) { resolve(sw.controller); return; }
    let settled = false;
    let timer = null;
    const onCtrlChange = () => {
      if (sw.controller) finish(sw.controller);
    };
    const finish = (ctrl) => {
      if (settled) return;
      settled = true;
      if (timer !== null) { clearTimeout(timer); timer = null; }
      try { sw.removeEventListener?.('controllerchange', onCtrlChange); } catch (e) {}
      resolve(ctrl || null);
    };
    timer = setTimeout(() => finish(sw.controller || null), swWaitTimeoutMs);
    try { sw.addEventListener?.('controllerchange', onCtrlChange); } catch (e) {}
    if (sw.ready && typeof sw.ready.then === 'function') {
      sw.ready.then(() => {
        if (sw.controller) finish(sw.controller);
      }).catch(() => {});
    }
  });

  const inspect = async ({ emitChange = true } = {}) => {
    const manifest = getManifest();
    const controller = sw?.controller || null;
    const apply = (patch) => (emitChange ? emit(patch) : ((snapshot = { ...snapshot, ...patch }), cloneSnapshot()));
    if (!controller) {
      return apply({
        status: 'uncontrolled',
        phase: 'idle',
        version: null,
        cacheName: null,
        counts: emptyCounts(manifest),
        missingTotal: manifest.shell.length + manifest.cdn.length + manifest.glbs.length,
        missingUrls: [],
        done: 0,
        total: 0,
        failed: 0,
        optional: { ...manifest.optional },
        checkedAt: Date.now(),
      });
    }
    const ver = await queryVersion(controller);
    const cacheName = ver?.cache || null;
    if (!cacheName || !cachesApi || typeof cachesApi.open !== 'function') {
      return apply({
        status: 'missing',
        phase: 'noCache',
        version: ver?.version || null,
        cacheName: null,
        counts: emptyCounts(manifest),
        missingTotal: manifest.shell.length + manifest.cdn.length + manifest.glbs.length,
        missingUrls: [...manifest.shell, ...manifest.cdn, ...manifest.glbs],
        done: 0,
        total: 0,
        failed: 0,
        optional: { ...manifest.optional },
        checkedAt: Date.now(),
      });
    }
    let cache = null;
    try { cache = await cachesApi.open(cacheName); } catch (e) { cache = null; }
    if (!cache || typeof cache.match !== 'function') {
      return apply({
        status: 'missing',
        phase: 'noCache',
        version: ver?.version || null,
        cacheName,
        counts: emptyCounts(manifest),
        missingTotal: manifest.shell.length + manifest.cdn.length + manifest.glbs.length,
        missingUrls: [...manifest.shell, ...manifest.cdn, ...manifest.glbs],
        done: 0,
        total: 0,
        failed: 0,
        optional: { ...manifest.optional },
        checkedAt: Date.now(),
      });
    }
    const checkGroup = async (urls) => {
      let ok = 0;
      const missing = [];
      for (const u of urls) {
        let res = null;
        try { res = await cache.match(u); } catch (e) { res = null; }
        if (res && res.ok) ok++;
        else missing.push(u);
      }
      return { ok, total: urls.length, missing };
    };
    const [shell, cdn, glbs] = await Promise.all([
      checkGroup(manifest.shell),
      checkGroup(manifest.cdn),
      checkGroup(manifest.glbs),
    ]);
    const missingUrls = [...shell.missing, ...cdn.missing, ...glbs.missing];
    const counts = {
      shell: { ok: shell.ok, total: shell.total },
      cdn: { ok: cdn.ok, total: cdn.total },
      glbs: { ok: glbs.ok, total: glbs.total },
    };
    return apply({
      status: missingUrls.length === 0 ? 'ready' : 'missing',
      phase: 'idle',
      version: ver?.version || null,
      cacheName,
      counts,
      missingTotal: missingUrls.length,
      missingUrls,
      optional: { ...manifest.optional },
      checkedAt: Date.now(),
    });
  };

  const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

  const prepare = () => {
    if (inflightPrepare) return inflightPrepare;
    inflightPrepare = (async () => {
      try {
        emit({ status: 'preparing', phase: 'waitingSw', done: 0, total: 0, failed: 0 });
        const controller = await waitForController();
        if (!controller) {
          return emit({ status: 'uncontrolled', phase: 'idle', done: 0, total: 0, failed: 0 });
        }
        emit({ status: 'preparing', phase: 'checking' });
        const checked = await inspect({ emitChange: false });
        if (checked.status === 'ready') {
          return emit({ status: 'ready', phase: 'idle', done: 0, total: 0, failed: 0 });
        }
        const targets = checked.missingUrls.slice();
        if (!targets.length) {
          return emit({ status: checked.status, phase: 'idle', done: 0, total: 0, failed: 0 });
        }
        if (!fetchFn) {
          return emit({ status: 'missing', phase: 'idle', done: 0, total: targets.length, failed: targets.length });
        }
        const pageOrigin = new URL(baseUrl).origin;
        let done = 0;
        let failed = 0;
        let nextIdx = 0;
        emit({ status: 'preparing', phase: 'fetching', done: 0, total: targets.length, failed: 0 });
        const maxConc = Math.max(1, Math.min(targets.length, concurrency));
        const worker = async () => {
          while (nextIdx < targets.length) {
            const url = targets[nextIdx++];
            let ok = false;
            try {
              const sameOrigin = new URL(url, baseUrl).origin === pageOrigin;
              const reqInit = sameOrigin
                ? { method: 'GET', credentials: 'same-origin' }
                : { method: 'GET', mode: 'cors', credentials: 'omit' };
              const res = await fetchFn(url, reqInit);
              if (res && res.ok) {
                if (typeof res.arrayBuffer === 'function') {
                  try { await res.arrayBuffer(); } catch (e) {}
                }
                ok = true;
              }
            } catch (e) {
              ok = false;
            }
            if (!ok) failed++;
            done++;
            emit({ status: 'preparing', phase: 'fetching', done, total: targets.length, failed });
          }
        };
        const workers = [];
        for (let i = 0; i < maxConc; i++) workers.push(worker());
        await Promise.all(workers);

        emit({ status: 'preparing', phase: 'verifying', done, total: targets.length, failed });
        if (failed < targets.length) await sleep(settleMs);
        let verified = await inspect({ emitChange: false });
        if (verified.status !== 'ready' && failed === 0) {
          await sleep(settleMs);
          verified = await inspect({ emitChange: false });
        }
        return emit({
          status: verified.status,
          phase: 'idle',
          version: verified.version,
          cacheName: verified.cacheName,
          counts: verified.counts,
          missingTotal: verified.missingTotal,
          missingUrls: verified.missingUrls,
          done,
          total: targets.length,
          failed,
          optional: verified.optional,
          checkedAt: verified.checkedAt,
        });
      } finally {
        inflightPrepare = null;
      }
    })();
    return inflightPrepare;
  };

  return {
    getSnapshot: cloneSnapshot,
    queryVersion,
    waitForController,
    inspect,
    prepare,
  };
}
renderer.domElement.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  _webglContextLost = true;
  _lastLoopNow = 0;
  disposeComposer();
}, false);
renderer.domElement.addEventListener('webglcontextrestored', () => {
  _webglContextLost = false;
  _lastAppliedShadowEnabled = !renderer.shadowMap.enabled;
  applyQuality();
  markShadowDirty();
  if (townScene?.active) townScene.syncState?.(state);
}, false);
container.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 500);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.enablePan = true;
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };

// ---------- 游戏状态 ----------
function createBaseHero(opts = {}) {
  return {
    id: opts.id || 'main',
    name: opts.name || '王国英雄',
    classId: opts.classId || 'paladin',
    level: 1, xp: 0,
    atk: DIFF.heroStart.atk, def: DIFF.heroStart.def,
    mp: DIFF.heroStart.mp, mpMax: DIFF.heroStart.mpMax,
    skills: {}, skillPoints: 0,
    artifacts: [],
    formation: 'balanced',
    army: opts.army || [
      { type: 'pikeman', count: 25 },
      { type: 'archer', count: 12 },
      { type: 'griffin', count: 4 },
      { type: 'swordsman', count: 6 },
    ],
  };
}

const state = {
  quality: savedQuality || 'auto',
  muted: savedMute === '1',
  dayLocked: safeReadStorage('homm_daylock') === '1',
  uiScale: savedUiScale,
  colorblind: safeReadStorage('homm_colorblind') === '1',
  mode: 'start', // start | map | town | battle
  scenario: 'classic',
  heroClass: 'paladin',
  campaignChapter: null,
  mutators: [],
  day: 1,
  res: { gold: 3000, wood: 15, ore: 15 },
  mines: { sawmill: 0, ore: 0, gold: 0 },
  hero: createBaseHero(),
  heroes: [],
  activeHeroIdx: 0,
  buildings: {},
  warMachines: {},
  garrison: [],
  relicStash: [],
  weekEvent: null,
  obelisksVisited: 0,
  obeliskTotal: 3,
  grailFound: false,
  landmarksVisited: 0,
  unlockedSpells: [],
  chronicle: [],
  discoveredRegions: ['royal_heartland'],
  capturedCastles: 0,
  lastBattleReport: null,
  battleHistory: [],
  battlesWon: 0,
  totalKills: 0,
  barracksUpgraded: false,
  buildQueue: [],
  _day2InvestHandled: false,
  won: false,
  over: false,
};
state.heroes = [state.hero];

// ---------- 场景 ----------
const mapScene = new THREE.Scene();
let battleScene = null;
let battle = null;
let _lastBattleEmphasis = null;

function getFirstBattleTutorialStage(b = battle, st = state) {
  if (!b || b.over || b._disposed || b.activeSpell || b.autoBattle || b._takeoverPending) return 'none';
  if (b.active?.side !== 0) return 'none';
  if ((b.round || 1) > 1) return 'none';
  if (!isRecommendedDay1Context() || !st || st.battlesWon !== 0 || (st.hero?.classId || st.heroClass) !== 'paladin') {
    return 'none';
  }
  const troopActed = !!(
    b._firstTutDone ||
    b.moved ||
    (b.anyActionTaken && !b.ultimateUsed) ||
    (b.stacks || []).some(s => s.side === 0 && (
      (s.totalDmgDealt || 0) > 0 ||
      !!s.defending ||
      (s.hexesMoved || 0) > 0 ||
      !!s.moraleTriggered
    )) ||
    (b._firstTutInitialActiveId != null && b.active?.id != null && b.active.id !== b._firstTutInitialActiveId)
  );
  if (troopActed) {
    b._firstTutDone = true;
    return 'none';
  }
  if (b._firstTutInitialActiveId == null && b.active?.id != null) {
    b._firstTutInitialActiveId = b.active.id;
  }
  if (!b.ultimateUsed) return 'ult';
  const hasAttackable = typeof b.attackable?.size === 'number'
    ? b.attackable.size > 0
    : (Array.isArray(b.attackable) ? b.attackable.length > 0 : false);
  return hasAttackable ? 'attack' : 'none';
}

function getSavedBattleSpeedPref() {
  const raw = safeReadStorage('homm_battle_speed');
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const n = Number(raw);
  return [1, 2, 3].includes(n) ? n : null;
}

function applyAutoTempSpeed(b = battle) {
  if (!b) return false;
  if (getSavedBattleSpeedPref() !== null) {
    b._autoTempSpeedPrev = null;
    b._autoSpeedOverriddenByUser = false;
    return false;
  }
  if (b._autoTempSpeedPrev == null) {
    const cur = Number(b.speedMult);
    b._autoTempSpeedPrev = [1, 2, 3].includes(cur) ? cur : 1;
  }
  b._autoSpeedOverriddenByUser = false;
  b.speedMult = 2;
  return true;
}

function restoreAutoTempSpeed(b = battle) {
  if (!b) return false;
  if (b._autoTempSpeedPrev != null && !b._autoSpeedOverriddenByUser) {
    b.speedMult = b._autoTempSpeedPrev;
    b._autoTempSpeedPrev = null;
    return true;
  }
  b._autoTempSpeedPrev = null;
  return false;
}

function getBattleAutoUiState(b = battle) {
  if (!b || b.over || b._disposed) {
    return { mode: 'off', auto: false, takeoverPending: false, speedMult: 1 };
  }
  const takeoverPending = !!b._takeoverPending;
  const auto = !takeoverPending && !!b.autoBattle;
  const mode = takeoverPending ? 'pending' : (auto ? 'auto' : 'off');
  const speedMult = [1, 2, 3].includes(Number(b.speedMult)) ? Number(b.speedMult) : 1;
  return { mode, auto, takeoverPending, speedMult };
}

function disableManualBattleButtonsForAuto(b = battle) {
  if (!b) return;
  const cls = HERO_CLASSES[b.hero?.classId] || HERO_CLASSES.paladin;
  const ultDef = cls.ultimate || { name: '英雄绝技' };
  ui.setBattleButtons({
    wait: false,
    defend: false,
    spell: false,
    spellText: `${i18nT('bat.spellShort', '魔法书(S)')} MP:${b.heroMp ?? 0}`,
    ult: false,
    ultText: b.ultimateUsed
      ? `${i18nT('ult.' + ultDef.id, ultDef.name)}(${i18nT('bat.used', '已用')})`
      : `${i18nT('ult.' + ultDef.id, ultDef.name)}(E)`,
    ultTitle: ultDef.desc,
  });
}

function syncBattleTakeoverState(b = battle) {
  if (!b || b._disposed || !b._takeoverPending) return 'none';
  if (b.over) {
    b._takeoverPending = false;
    b._autoTempSpeedPrev = null;
    ui?.setAutoBattleIndicator?.('off');
    return 'ended';
  }
  if (!b.busy && b.active?.side === 0) {
    b._takeoverPending = false;
    restoreAutoTempSpeed(b);
    b.refreshUI?.();
    ui?.syncBattleToggleAria?.({ auto: false, speed: b.speedMult || 1 });
    ui?.setAutoBattleIndicator?.('off', { speedMult: b.speedMult || 1 });
    ui?.toast?.(getLang() === 'en' ? 'Manual command restored' : '已恢复手动指挥', 'round');
    return 'completed';
  }
  return 'pending';
}

function computeBattleEmphasis(b = battle, st = state, isPhoto = photoMode) {
  if (!b || b.over || b._disposed || isPhoto) return 'none';
  if (b.autoBattle || b._takeoverPending) return 'auto';
  if (getFirstBattleTutorialStage(b, st) === 'ult' && !b.busy) return 'ult';
  if (!b.activeSpell && !b.busy && b.active?.side === 0) {
    const hasAttackable = typeof b.attackable?.size === 'number'
      ? b.attackable.size > 0
      : (Array.isArray(b.attackable) ? b.attackable.length > 0 : false);
    if (hasAttackable) return 'target';
  }
  return 'none';
}

function syncBattleEmphasisState() {
  const em = computeBattleEmphasis(battle, state, photoMode);
  if (em !== _lastBattleEmphasis) {
    _lastBattleEmphasis = em;
    ui?.setBattleEmphasis?.(em);
  }
  return em;
}

function formatBattleVictoryToast({ reward = 0, xpGain = 0, startPlayerTotal = 0, endTotal = 0, levelText = '', lang = getLang() } = {}) {
  const losses = Math.max(0, (Number(startPlayerTotal) || 0) - (Number(endTotal) || 0));
  if (lang === 'en') {
    return `Victory · ${losses === 0 ? 'No losses' : `${losses} lost`} · +${reward} Gold · +${xpGain} XP${levelText}`;
  }
  return `胜利 · ${losses === 0 ? '零战损' : `损失${losses}兵`} · +${reward}金 · +${xpGain}经验${levelText}`;
}
let townScene = null;
let _townPrevMode = 'map';
let _townActiveCastleIdx = 0;
let _closingTown = false;
let _townSelectHandledInClick = false;
let _townPointerUpClickTs = 0;
let _lastTownPointerWasTouch = false;
let _lastTownTouchUpX = -9999;
let _lastTownTouchUpY = -9999;
let _lastTownMoveTs = 0;
let _townDragActive = false;
let _townDragMoved = false;
let _townLastX = 0;
let _townLastY = 0;
let _townTouchMode = null;
let _townTouchX = 0;
let _townTouchY = 0;
let _townTouchStartX = 0;
let _townTouchStartY = 0;
let _townTouchDragged = false;
let _townPinchDist = 0;
let _townBuildAnimUntil = 0;
let _townFadeTimer = null;
let _townFadeRaf = 0;
let _townActiveTab = 'recruit';
let _lastCastleClickTs = 0;
let _lastCastleClickKey = '';
const TOWN_CAM_PRESETS = ['overview', 'citadel', 'barracks', 'arcane', 'market', 'orbit'];
const TOWN_TABS_ORDER = ['recruit', 'build', 'mage', 'tavern', 'market', 'garrison'];

function clearTownFade() {
  if (_townFadeRaf) { cancelAnimationFrame(_townFadeRaf); _townFadeRaf = 0; }
  if (_townFadeTimer) { clearTimeout(_townFadeTimer); _townFadeTimer = null; }
  const el = document.getElementById('scene-fade');
  if (el) {
    el.style.transition = '';
    el.style.opacity = '';
  }
}

function flashTownFade() {
  if (SMOKE) return;
  const el = document.getElementById('scene-fade');
  if (!el) return;
  if (_townFadeRaf) { cancelAnimationFrame(_townFadeRaf); _townFadeRaf = 0; }
  if (_townFadeTimer) { clearTimeout(_townFadeTimer); _townFadeTimer = null; }
  el.style.transition = 'none';
  el.style.opacity = '0.52';
  _townFadeRaf = requestAnimationFrame(() => {
    _townFadeRaf = 0;
    el.style.transition = 'opacity 160ms ease-out';
    el.style.opacity = '0';
  });
  _townFadeTimer = setTimeout(() => {
    el.style.transition = '';
    el.style.opacity = '';
    _townFadeTimer = null;
  }, 190);
}

function clearTownHoverState() {
  cancelPendingHoverRaycast();
  townScene?.onPointerMove?.(99, 99);
  ui.setTownHoverInfo?.(null);
}

// ---------- 商业级三点布光 PMREM 奇幻天穹环境贴图（赋予盔甲/金饰/龙鳞冷暖高光反射）----------
const pmrem = new THREE.PMREMGenerator(renderer);
pmrem.compileEquirectangularShader();
const _envScene = new THREE.Scene();
_envScene.background = new THREE.Color(0x6da6dc);
// 上层苍穹渐变穹顶 + 下层草地暖土漫反射 + 黄金太阳高光盘 + 侧后冷青补光片
const _envSky = new THREE.Mesh(
  new THREE.SphereGeometry(20, 24, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `varying vec3 vDir; void main(){
      vec3 d = normalize(vDir);
      vec3 zenith = vec3(0.22, 0.48, 0.82);
      vec3 horizon = vec3(0.86, 0.88, 0.84);
      vec3 ground = vec3(0.24, 0.30, 0.22);
      vec3 col = d.y >= 0.0 ? mix(horizon, zenith, pow(d.y, 0.55)) : mix(horizon * 0.72, ground, pow(-d.y, 0.45));
      // 主暖太阳高光核（让金属盔甲呈现暖金边缘高光）
      vec3 sunD = normalize(vec3(0.55, 0.68, 0.38));
      float s = max(dot(d, sunD), 0.0);
      col += vec3(2.4, 2.0, 1.45) * pow(s, 28.0) + vec3(0.65, 0.52, 0.32) * pow(s, 4.0);
      // 侧后冷蓝天空补光（勾勒暗色铠甲与黑龙轮廓）
      vec3 rimD = normalize(vec3(-0.68, 0.42, -0.58));
      col += vec3(0.42, 0.68, 1.05) * pow(max(dot(d, rimD), 0.0), 6.0);
      gl_FragColor = vec4(col, 1.0);
    }`,
  })
);
_envScene.add(_envSky);
const envMap = pmrem.fromScene(_envScene, 0.03).texture;
_envSky.geometry.dispose();
_envSky.material.dispose();
pmrem.dispose();
mapScene.environment = envMap;

// ---------- 懒加载后期处理（仅 bloomEnabled === true 时分配 FBO，切换 medium/low 自动释放 ~25MB 显存且零泄漏）----------
let composer = null;
let renderPass = null;
let bloomPass = null;
let outputPass = null;
let bloomEnabled = false;

function ensureComposer() {
  if (_webglContextLost) return null;
  if (composer) return composer;
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  composer = new EffectComposer(renderer);
  composer.setPixelRatio?.(renderer.getPixelRatio());
  composer.setSize(w, h);
  renderPass = new RenderPass(mapScene, camera);
  composer.addPass(renderPass);
  // 半分辨率 Bloom（泛光本身即柔和模糊，半分辨率观感无损且大幅提升帧率）
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2))),
    0.42,  // strength：精致发光强度
    0.45,  // radius：柔和扩散半径
    0.86,  // threshold：只让亮度>0.86 的高光发光（圣光/法术/火盆/夜灯）
  );
  composer.addPass(bloomPass);
  outputPass = new OutputPass();
  composer.addPass(outputPass);
  return composer;
}

function disposeComposer() {
  if (!composer) return;
  try { bloomPass?.dispose?.(); } catch (e) {}
  try { outputPass?.dispose?.(); } catch (e) {}
  try { renderPass?.dispose?.(); } catch (e) {}
  try { composer.dispose?.(); } catch (e) {}
  composer = null;
  renderPass = null;
  bloomPass = null;
  outputPass = null;
}

// ---------- 启动就绪门禁 ----------
// boot() 是异步的（预加载 glTF 后才建世界），但 loop() 会在首帧后立刻移除 #loading，
// 于是在 boot 完成前难度按钮就可点 → 世界被构建两次。这里在 boot 完成前禁用开始按钮，
// 并让 onStart / onContinueSave 显式 await bootPromise，双保险。
let bootDone = false;
let bootPromise = null;   // 在文件末尾赋值
let startPending = false; // 防止连点导致重复开局
let _bootPrebuiltShowcaseClean = false;
function setStartButtonsEnabled(on) {
  const effectiveOn = !!on && !startPending;
  const hint = effectiveOn ? '' : (getLang() === 'en' ? 'Loading assets, please wait…' : '资源加载中，稍候…');
  const btns = new Set(document.querySelectorAll('button[data-diff]'));
  for (const id of ['btn-start-recommended', 'btn-continue-save', 'btn-start-campaign', 'btn-start-arena']) {
    const el = document.getElementById(id);
    if (el) btns.add(el);
  }
  for (const b of btns) {
    b.disabled = !effectiveOn;
    if (!effectiveOn) {
      if (
        b.id === 'btn-continue-save' &&
        b.title &&
        b.title !== 'Loading assets, please wait…' &&
        b.title !== '资源加载中，稍候…' &&
        b.dataset.prevTitle === undefined
      ) {
        b.dataset.prevTitle = b.title;
      }
      b.title = hint;
    } else if (b.id === 'btn-continue-save' && b.dataset.prevTitle !== undefined) {
      b.title = b.dataset.prevTitle;
      delete b.dataset.prevTitle;
    } else if (b.id === 'btn-continue-save') {
      if (b.title === 'Loading assets, please wait…' || b.title === '资源加载中，稍候…') b.title = '';
    } else {
      b.title = hint;
    }
  }
}
function triggerHeroUltimate() {
  if (!battle) return false;
  if (battle.useHeroUltimate?.()) {
    if (battle.busy && battle.ultimateUsed) battle.refreshUI?.();
    syncBattleEmphasisState();
    return true;
  }
  if (!battle.over && !battle.ultimateUsed && !battle.autoBattle && battle.active?.side === 0 && battle.busy) {
    clearTimeout(battle._ultBufTimer);
    const bRef = battle;
    const retry = (left) => {
      if (battle !== bRef || bRef._disposed || bRef.over || bRef.ultimateUsed || bRef.autoBattle) return;
      if (!bRef.busy) {
        if (bRef.useHeroUltimate?.()) {
          if (bRef.busy && bRef.ultimateUsed) bRef.refreshUI?.();
          syncBattleEmphasisState();
        }
        return;
      }
      if (left > 0) bRef._ultBufTimer = setTimeout(() => retry(left - 1), 25);
    };
    bRef._ultBufTimer = setTimeout(() => retry(28), 25);
  }
  return false;
}
async function beginGame(fn, triggerBtn = null) {
  if (startPending || state.mode !== 'start') return;
  startPending = true;
  const btn = triggerBtn || null;
  const prevDisabled = btn ? !!btn.disabled : false;
  const prevHtml = btn ? btn.innerHTML : '';
  const prevAriaBusy = btn ? btn.getAttribute('aria-busy') : null;
  const prevWasEntering = btn ? btn.classList.contains('is-entering') : false;
  const prevLang = getLang();
  let showedEntering = false;
  if (!bootDone) {
    setStartButtonsEnabled(false);
    if (btn) {
      showedEntering = true;
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.classList.add('is-entering');
      btn.textContent = i18nT('start.entering', prevLang === 'en' ? 'Entering…' : '正在进入…');
    }
    try {
      if (!bootDone && bootPromise) await bootPromise;
    } catch (e) { /* boot 失败也允许开局（会走原语回退） */ }
  }
  try {
    if (state.mode !== 'start') return; // await 期间已经开局了
    fn();
  } finally {
    const langChanged = getLang() !== prevLang;
    if (btn && showedEntering) {
      if (prevAriaBusy === null) btn.removeAttribute('aria-busy');
      else btn.setAttribute('aria-busy', prevAriaBusy);
      if (!prevWasEntering) btn.classList.remove('is-entering');
      if (btn.id === 'btn-continue-save') {
        if (langChanged) delete btn.dataset.prevTitle;
        else btn.innerHTML = prevHtml;
      } else if (langChanged && btn.id === 'btn-start-recommended') {
        btn.textContent = i18nT('start.startRec', getLang() === 'en' ? 'Start Campaign' : '开始征程');
      } else {
        btn.innerHTML = prevHtml;
      }
      if (langChanged && btn.id !== 'btn-continue-save' && btn.id !== 'btn-start-recommended') {
        ui.renderStartPickers?.();
      }
      btn.disabled = prevDisabled;
    }
    startPending = false;
    setStartButtonsEnabled(true);
    if (btn && showedEntering && langChanged && btn.id === 'btn-continue-save') {
      syncContinueSaveButton();
    }
  }
}

// ---------- UI ----------
let _muteToggleGen = 0;
function applyMuteState(muted, { showToast = false } = {}) {
  const m = !!muted;
  const gen = ++_muteToggleGen;
  state.muted = m;
  setMuted(m);
  safeWriteStorage('homm_mute', m ? '1' : '0');
  ui.updateMuteButton(m);
  if (m) {
    stopBgm();
    stopMapAmbience();
    stopCastleMusic();
    stopBattleMusic();
    suspendUtilsAudio();
  } else {
    const isHidden = !!(_visibilityGuard?.isHiddenPaused || (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')));
    if (!isHidden) {
      const p = resumeUtilsAudio();
      initAudio();
      const restartForMode = () => {
        const stillHidden = !!(_visibilityGuard?.isHiddenPaused || (typeof document !== 'undefined' && (document.hidden || document.visibilityState === 'hidden')));
        if (gen !== _muteToggleGen || state.muted || stillHidden) return;
        if (state.mode === 'map') { startBgm(); startMapAmbience(); }
        else if (state.mode === 'town') { startCastleMusic(); }
        else if (state.mode === 'battle' && battle) { startBattleMusic(!!battle.isBoss || !!battle.isSiege); }
      };
      Promise.resolve(p).then(restartForMode).catch(() => {});
    }
  }
  if (showToast) {
    const enM = getLang() === 'en';
    ui.toast(m ? (enM ? '🔇 Audio Muted' : '🔇 已静音') : (enM ? '🔊 Audio Restored' : '🔊 声音已恢复'), '');
  }
  return m;
}

const ui = new UI({
  onStart: (diff, opts, triggerEl) => {
    const el = triggerEl || document.querySelector(`button[data-diff="${diff}"]`);
    return launchWithOverwriteGuard(
      () => beginGame(() => { initAudio(); playRichSfx('royal_horn'); setDifficulty(diff); startNewGame(opts); }, el),
      el,
    );
  },
  onStartRecommended: (triggerEl) => beginGame(() => { initAudio(); playRichSfx('royal_horn'); startRecommendedGame(); }, triggerEl || document.getElementById('btn-start-recommended')),
  onStartCampaign: (chDef, heroClass, bonus = null, triggerEl = null) => {
    const el = triggerEl || document.getElementById('btn-start-campaign');
    return launchWithOverwriteGuard(
      () => beginGame(() => {
        initAudio(); playRichSfx('royal_horn');
        setDifficulty(chDef.diff || 'normal');
        const prog = loadCampaign();
        startNewGame({
          scenario: chDef.scenario,
          heroClass: (chDef.chapter > 1 && prog.carryHero?.classId) ? prog.carryHero.classId : (heroClass || 'paladin'),
          mapSeed: chDef.seed,
          campaignChapter: chDef.chapter,
          carryHero: chDef.chapter > 1 ? prog.carryHero : null,
          campaignBonus: bonus,
        });
      }, el),
      el,
    );
  },
  onOpenStartSaves: () => {
    const curSave = readSaveWithRecovery({ writeBack: false }).save;
    ui.openStartSaveArchiveModal?.({
      slots: listSaveSlots(),
      getSlots: () => listSaveSlots(),
      hasAutoSave: !!curSave,
      onLoadSlot: slot => beginGame(() => { initAudio(); loadFromSlot(slot); }),
      onExport: () => exportSaveJson(),
      onImport: text => importSaveJson(text),
    });
  },
  onStartArena: (heroClass, opts, triggerEl = null) => beginGame(() => {
    initAudio(); playRichSfx('royal_horn');
    setDifficulty('normal');
    startArenaRun(heroClass || 'paladin', opts);
  }, triggerEl || document.getElementById('btn-start-arena')),
  onStartSkirmish: (cfg) => beginGame(() => {
    initAudio(); playRichSfx('royal_horn');
    setDifficulty('normal');
    startSkirmishBattle(cfg);
  }),
  onContinueSave: (triggerEl) => beginGame(() => { initAudio(); continueGame(); }, triggerEl || document.getElementById('btn-continue-save')),
  onEndTurn: () => endTurn(),
  onPrimaryAction: () => executePrimaryAction(),
  onPrimaryActionPreview: (show) => previewPrimaryActionPath(show),
  getBattleAutoState: () => getBattleAutoUiState(),
  getBattleHintOverride: () => {
    const stage = getFirstBattleTutorialStage(battle, state);
    if (stage === 'ult') {
      return i18nT('bat.firstTip', getLang() === 'en'
        ? 'Light Command E · Bless for 2 rounds, save 4 MP'
        : '圣光号令 E · 全军祝福 2 回合，留 4 魔力');
    }
    if (stage === 'attack') {
      return i18nT('bat.firstAttackTip', getLang() === 'en'
        ? 'Click an enemy to attack'
        : '点击敌人攻击');
    }
    return null;
  },
  onWait: () => {
    if (!battle || battle.over || battle.busy || battle.autoBattle || battle.active?.side !== 0) return;
    battle._firstTutDone = true;
    battle.waitAction();
    syncBattleEmphasisState();
  },
  onDefend: () => {
    if (!battle || battle.over || battle.busy || battle.autoBattle || battle.active?.side !== 0) return;
    battle._firstTutDone = true;
    battle.defendAction();
    syncBattleEmphasisState();
  },
  onSpell: () => {
    if (!battle || battle.over || battle.busy || battle.autoBattle || battle.active?.side !== 0) return;
    const wasOpen = ui.isSpellMenuOpen();
    battle.spellAction();
    if (!wasOpen && ui.isSpellMenuOpen()) playUiSfx('page');
  },
  onHeroUltimate: () => triggerHeroUltimate(),
  onAutoBattle: () => toggleBattleAuto(),
  onQuickResolve: () => battle && battle.quickResolve?.(),
  onCycleSpeed: () => cycleBattleSpeed(),
  onSwapBattleFormation: () => {
    if (!battle) return;
    const prevForm = battle.formation;
    battle.cycleOpeningFormation?.();
    if (battle.formation !== prevForm) {
      playUiSfx('swap');
      playRichSfx('formation');
    }
  },
  onSmartFormation: () => {
    if (!battle || battle.busy || battle.over || battle.autoBattle) return;
    if (battle.round !== 1 || battle.anyActionTaken || battle.active?.side !== 0) return;
    const allies = battle.aliveStacks(0);
    if (!allies.length) return;
    const rows = BATTLE.ROWS || 9;
    const isFree = (c, r, used) =>
      c >= 0 && c <= 1 && r >= 0 && r < rows &&
      !battle.obstacles?.has(`${c},${r}`) && !used.has(`${c},${r}`);
    const takeSlot = (prefs, used) => {
      for (const [c, r] of prefs) {
        if (isFree(c, r, used)) { used.add(`${c},${r}`); return { c, r }; }
      }
      for (let c = 1; c >= 0; c--) {
        for (let r = 0; r < rows; r++) {
          if (isFree(c, r, used)) { used.add(`${c},${r}`); return { c, r }; }
        }
      }
      return null;
    };
    const ranged = [], heavy = [], flankers = [];
    for (const st of allies) {
      if ((st.t?.shots || 0) > 0) ranged.push(st);
      else if (st.t?.fly || st.type === 'champion' || st.type === 'champion2' || st.type === 'wolf') flankers.push(st);
      else heavy.push(st);
    }
    const powerOf = st => (st.count || 1) * (st.t?.hp || 10) * (1 + ((st.t?.atk || 0) + (st.t?.def || 0)) * 0.05);
    ranged.sort((a, b) => powerOf(b) - powerOf(a));
    heavy.sort((a, b) => powerOf(b) - powerOf(a));
    flankers.sort((a, b) => (b.t?.spd || 0) - (a.t?.spd || 0) || powerOf(b) - powerOf(a));

    const rearPrefs = [[0, 4], [0, 2], [0, 6], [0, 3], [0, 5], [0, 1], [0, 7], [0, 0], [0, 8], [1, 4], [1, 2], [1, 6]];
    const frontCenterPrefs = [[1, 4], [1, 3], [1, 5], [1, 2], [1, 6], [1, 1], [1, 7], [1, 0], [1, 8], [0, 4], [0, 3], [0, 5]];
    const flankPrefs = [[1, 1], [1, 7], [1, 0], [1, 8], [1, 2], [1, 6], [0, 0], [0, 8], [0, 1], [0, 7], [1, 3], [1, 5]];

    const used = new Set();
    const assignments = [];
    for (const st of ranged) { const s = takeSlot(rearPrefs, used); if (s) assignments.push([st, s]); }
    for (const st of heavy) { const s = takeSlot(frontCenterPrefs, used); if (s) assignments.push([st, s]); }
    for (const st of flankers) { const s = takeSlot(flankPrefs, used); if (s) assignments.push([st, s]); }

    battle.tacticsSelected = null;
    for (const [st, slot] of assignments) {
      if (typeof battle._repositionStack === 'function') {
        battle._repositionStack(st, slot.c, slot.r);
      } else {
        st.col = slot.c; st.row = slot.r;
      }
    }
    playUiSfx('formation');
    battle.refreshUI?.();
    const en = getLang() === 'en';
    ui.toast(en
      ? '⚔ Smart Formation applied: Ranged rear · Heavy vanguard · Flyers & Cavalry on flanks!'
      : '⚔ 智能布阵完成：远程后置护航 · 重装居中 · 飞骑两翼包抄！', 'good');
  },
  onFinishTactics: () => {
    if (!battle || battle.busy || battle.over) return;
    battle.anyActionTaken = true;
    battle.tacticsSelected = null;
    playRichSfx('ui_tab');
    playUiSfx('tactics_lock');
    battle.refreshUI?.();
  },
  onCycleCatapultAim: () => battle && battle.cycleCatapultMode?.(),
  getSiegeStatus: () => {
    if (!battle || !battle.isSiege) return null;
    return {
      mode: battle.catapultMode || 'auto',
      manualRow: battle.catapultManualRow ?? null,
      walls: (battle.siegeWalls || []).map(w => ({
        row: w.row,
        hp: Math.max(0, Number(w.hp ?? (w.breached ? 0 : 2))),
        breached: !!w.breached,
      })),
    };
  },
  onCycleCamera: () => cycleBattleCamera(),
  onToggleThreatOverlay: () => toggleBattleThreatOverlay(),
  onRetreat: () => requestBattleRetreat(),
  onSettings: () => openSettings(),
  onToggleMute: () => applyMuteState(!state.muted, { showToast: true }),
  onSelectSpell: key => {
    if (!battle) return;
    battle.selectSpell(key);
    _spellHoverInfo = null;
    syncSpellCastBar();
  },
  onCancelSpell: () => cancelBattleSpellTargeting(true),
  onCancelDimensionDoor: () => cancelDimensionDoorTargeting(true),
  onSwitchHeroIdx: idx => switchHero(idx),
  onUndo: () => undoMove(),
  onCenterHero: () => { focusHeroSmooth(0.32); },
  onToggleHeroSleep: () => toggleHeroSleep(),
  onAdventureSpell: () => openAdventureSpellModal(),
  onOpenCastle: () => openCastleModal(),
  onOpenHeroSheet: () => openHeroSheetModal(),
  onOpenSkillPicker: () => offerSkillChoices(),
  onOpenKingdom: () => openKingdomModal(),
  onGlideToTile: (tx, ty) => {
    if (state.mode !== 'map' || !world?.built) return;
    const w = world.tileWorld(tx, ty);
    camFreeGoal.set(w.x, 0, w.z);
    cameraFree = true;
    glideCameraTo(w.x, w.z, 18, 14, 0.36, { freeAfter: true });
    world.pingTile?.(tx, ty, 0xffd76b);
    world?.pulseFocusTile?.(tx, ty, 0xfde047);
    minimap?.pingTile?.(tx, ty, '#fde047');
    playUiSfx('compass_chime');
  },
  onOpenAchievements: () => ui.openAchievements(loadRecords()),
  onLangChange: () => syncAllLanguageUI(),
  onQuestClick: (qKey) => {
    if (state.mode !== 'map' || state.over || !world || !world.built) return;
    if (qKey === 'worldmap') { openWorldMapModal(); return; }
    if (qKey === 'grailAtlas') { playUiSfx('grail'); openWorldMapModal({ focusGrail: true }); return; }
    if (qKey === 'barracks') {
      if (!state.barracksUpgraded) { openCastleModal('recruit'); return; }
      if (world.castlePos) {
        const cw = world.tileWorld(world.castlePos.x, world.castlePos.y);
        focusWorldPos(cw.x, cw.z, { dur: 0.42 });
        world.pingTile?.(world.castlePos.x, world.castlePos.y, 0xffd76b);
        minimap?.pingTile?.(world.castlePos.x, world.castlePos.y, '#fde047');
        playUiSfx('compass_chime');
        sfx('select');
      }
      return;
    }
    const en = getLang() === 'en';
    const objs = [...world.objects.values()];
    const exp = world.explored;
    const isExp = o => !exp || (exp[o.x] && exp[o.x][o.y]);
    const distFromHero = o => world.hero ? Math.hypot(o.x - world.hero.x, o.y - world.hero.y) : 0;
    const pickNearest = arr => arr.slice().sort((a, b) => distFromHero(a) - distFromHero(b))[0] || null;
    const panTowardFog = (goalTile, labelZh, labelEn) => {
      const origin = world.hero ? world.tileWorld(world.hero.x, world.hero.y) : { x: controls.target.x, z: controls.target.z };
      const dest = world.tileWorld(goalTile.x, goalTile.y);
      const dx = dest.x - origin.x;
      const dz = dest.z - origin.z;
      const dist = Math.hypot(dx, dz) || 1;
      const step = clamp(dist * 0.34, 4.5, 11.5);
      const nx = origin.x + (dx / dist) * step;
      const nz = origin.z + (dz / dist) * step;
      focusWorldPos(nx, nz, { dur: 0.44 });
      const dirKey = compassDirectionKey(goalTile.x - (world.hero?.x ?? Math.round(MAP.W / 2)), goalTile.y - (world.hero?.y ?? Math.round(MAP.H / 2)));
      const dirLbl = i18nT('qt.dir.' + dirKey, dirKey);
      const msg = i18nT('qt.fogCompass', '🧭 【{name}】尚在【{dir}】迷雾深处，已沿方位微移视野！')
        .replace('{name}', en ? labelEn : labelZh)
        .replace('{dir}', dirLbl);
      ui.toast(msg, 'round');
      playUiSfx('compass_chime');
      sfx('select');
    };

    let target = null;
    let pingColor = 0xffd76b;
    if (qKey === 'roam') {
      const targetRoam = world.hero || world.castlePos;
      if (targetRoam) {
        const rw = world.tileWorld(targetRoam.x, targetRoam.y);
        focusWorldPos(rw.x, rw.z, { dur: 0.42 });
        world.pingTile?.(targetRoam.x, targetRoam.y, 0x60a5fa);
        minimap?.pingTile?.(targetRoam.x, targetRoam.y, '#60a5fa');
        playUiSfx('compass_chime');
        sfx('select');
      } else {
        openWorldMapModal();
      }
      return;
    }
    if (qKey === 'midgame') {
      const mo = getMidgameObjective();
      if (mo?.locateTarget) {
        if (mo.locateTarget.explored) {
          target = mo.locateTarget;
          pingColor = (mo.targetKind === 'boss' || mo.targetKind === 'enemyCastle') ? 0xf87171 : 0xffd76b;
        } else {
          panTowardFog(mo.locateTarget, '黑龙巢穴', 'Black Dragon Lair');
          return;
        }
      } else {
        qKey = 'boss';
      }
    }
    if (qKey === 'boss') {
      const bossObj = objs.find(o => o.kind === 'monster' && o.data.boss) || world.bossPos || null;
      if (!bossObj) { ui.toast(en ? '✔ Black Dragon Lair already conquered!' : '✔ 黑龙巢穴已被征服！', 'good'); return; }
      if (!isExp(bossObj)) { panTowardFog(bossObj, '黑龙巢穴', 'Black Dragon Lair'); return; }
      target = bossObj;
      pingColor = 0xf87171;
    } else if (qKey === 'enemyCastle') {
      const allEC = objs.filter(o => o.kind === 'enemyCastle');
      const expEC = allEC.filter(isExp);
      if (expEC.length) {
        target = pickNearest(expEC);
        pingColor = 0xf87171;
      } else if (allEC.length) {
        panTowardFog(pickNearest(allEC), '敌方城堡', 'Enemy Castle');
        return;
      } else {
        const cap = objs.find(o => o.kind === 'castle' && o.data?.captured) || world.castlePos;
        target = cap || null;
        pingColor = 0x60a5fa;
      }
    } else if (qKey === 'grail') {
      if (state.grailFound && !state.buildings?.grail_shrine) { openCastleModal('build'); return; }
      const grailSite = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'grail_site');
      if (grailSite) {
        target = grailSite;
        pingColor = 0xfde047;
      } else {
        const unvisitedObs = objs.filter(o => o.kind === 'landmark' && o.data.landmark === 'obelisk' && !o.data.visited);
        const expObs = unvisitedObs.filter(isExp);
        if (expObs.length) {
          target = pickNearest(expObs);
          pingColor = 0xffd76b;
        } else if (unvisitedObs.length) {
          panTowardFog(pickNearest(unvisitedObs), '远古方尖碑', 'Ancient Obelisk');
          return;
        } else if (world.castlePos) {
          target = world.castlePos;
          pingColor = 0xfde047;
        }
      }
    } else if (qKey === 'seer') {
      const seer = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'seer_hut');
      if (seer && !isExp(seer)) { panTowardFog(seer, '先知任务神龛', 'Seer Hut'); return; }
      target = seer || null;
    } else if (qKey === 'enemyHero') {
      const picked = typeof pickTopVisibleEnemyThreat === 'function' ? pickTopVisibleEnemyThreat() : null;
      const visEnemies = (world.enemyHeroes || []).filter(eh => eh && world.visible?.[eh.x]?.[eh.y] && world.objects?.get?.(`${eh.x},${eh.y}`) === eh);
      target = picked?.eh || pickNearest(visEnemies) || null;
      pingColor = 0xf87171;
    }
    if (target) {
      const w = world.tileWorld(target.x, target.y);
      focusWorldPos(w.x, w.z, { dur: 0.45 });
      world.pingTile?.(target.x, target.y, pingColor);
      minimap?.pingTile?.(target.x, target.y, pingColor === 0xf87171 ? '#f87171' : '#fde047');
      playUiSfx('compass_chime');
      sfx('select');
    }
  },
  onQueueHover: (stackId, ev) => {
    if (state.mode !== 'battle' || !battle || battle.over) return;
    const st = battle.stacks.find(s => s.id === stackId && s.alive);
    if (!st) return;
    battle?.highlightStackFromQueue?.(st);
    if (battle.busy || battle.activeSpell) return;
    const reachCnt = battle.previewEnemyThreat(st);
    ui.showTooltip(ev.clientX, ev.clientY - 12, ui.formatQueueUnitTooltip(st, battle, reachCnt), { allowTouch: true });
  },
  onQueueLeave: () => {
    battle?.highlightStackFromQueue?.(null);
    if (battle && !battle.activeSpell) battle.clearEnemyThreat();
    ui.hideTooltip();
  },
  onQueueClick: (stackId) => {
    if (state.mode !== 'battle' || !battle || battle.over) return;
    battle?.highlightStackFromQueue?.(null);
    const st = battle.stacks.find(s => s.id === stackId && s.alive);
    if (st) ui.openBattleStackInspect(st, battle);
  },
  getCamera: () => camera,
});
setAchievementListener(def => ui.showAchievementToast(def));
// 统一包装 ui.closeModal：无论通过按钮、ESC、还是 E2E 直接调用 ui.closeModal()，离开主城必同步恢复 state.mode === 'map'
const _origUiCloseModal = ui.closeModal.bind(ui);
ui.closeModal = function (...args) {
  const res = _origUiCloseModal(...args);
  // 若全屏 #town-screen 处于显示态，关闭叠加在主城上的普通弹窗（如 F1/设置）时严禁把玩家踢出主城！
  const tsEl = document.getElementById('town-screen');
  const townScreenVisible = !!(tsEl && !tsEl.classList.contains('hidden'));
  if (state.mode === 'town' && !_closingTown && !townScreenVisible) {
    closeTownScreen({ fromCloseModal: true });
  } else if (state.mode === 'map' && !state.over && world?.built) {
    queueMicrotask(() => { if (state.mode === 'map' && !state.over && world?.built) refreshUI(); });
  }
  return res;
};
// 战场单位血条 DOM 投影脏坐标缓存（偏移 <0.5px 且可见性不变时跳过 style 写入，消除 60Hz 样式重算）
const _lblProjV = new THREE.Vector3();
const _refreshUiStats = { calls: 0, topbarSkips: 0, heroBarSkips: 0, questSkips: 0, heroTabSkips: 0, labelSkips: 0, labelProjSkips: 0 };
const _origPosStackLabel = typeof ui.positionStackLabel === 'function' ? ui.positionStackLabel.bind(ui) : null;
if (_origPosStackLabel) {
  ui.positionStackLabel = function (st, cam) {
    if (!st?.label || !st?.mesh || !cam) return;
    const retalSpent = !!(st.alive && (st.retaliated || st.retaliationsLeft <= 0));
    if (st._lblRetalSpent !== retalSpent) {
      if (typeof ui._renderStackLabelInner === 'function') {
        ui._renderStackLabelInner(st.label, st);
      } else {
        st._lblLastX = NaN;
        st._lblLastVis = null;
        return _origPosStackLabel(st, cam);
      }
    }
    _lblProjV.copy(st.mesh.position);
    _lblProjV.y += st.type === 'dragon' ? 2.25
      : st.type === 'angel' ? 2.15
      : (st.type === 'champion' || st.type === 'champion2') ? 1.88
      : 1.56;
    _lblProjV.project(cam);
    const behind = _lblProjV.z > 1;
    const sx = (_lblProjV.x * 0.5 + 0.5) * window.innerWidth;
    const sy = (-_lblProjV.y * 0.5 + 0.5) * window.innerHeight;
    if (st._lblLastVis === !behind && (behind || (Math.abs(sx - st._lblLastX) < 0.5 && Math.abs(sy - st._lblLastY) < 0.5))) {
      _refreshUiStats.labelProjSkips++;
      return;
    }
    st._lblLastVis = !behind;
    st._lblLastX = sx;
    st._lblLastY = sy;
    if (behind) {
      st.label.style.display = 'none';
    } else {
      if (st.label.style.display !== 'block') st.label.style.display = 'block';
      st.label.style.transform = `translate(-50%,-100%) translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
    }
  };
}

// ---------- 拾取账本（供 undoMove 回滚 main.js 侧的资源 / 宝物属性） ----------
// map.js 的 undoMove 会对每一件本次移动中拾取的东西回调 events.onUndoPickup(kind, data)。
// 账本保证幂等：一次发放只能被回滚一次，重复调用（或对没发放过的东西调用）静默忽略。
const GRANT_LOG_MAX = 32;
const grantLog = []; // { kind, data }
function logGrant(kind, data) {
  grantLog.push({ kind, data });
  if (grantLog.length > GRANT_LOG_MAX) grantLog.splice(0, grantLog.length - GRANT_LOG_MAX);
}
function sameGrantData(kind, a, b) {
  if (a === b) return true;                       // map.js 直接回传 obj.data 引用时命中
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  if (kind === 'pickup') return a.res === b.res && a.amount === b.amount;
  if (kind === 'mine') return a.mine === b.mine;
  if (kind === 'artifact') return a.art === b.art;
  return false;
}
function takeGrant(kind, data) {
  // 两趟：先按对象引用精确匹配（map.js 复用原 data 对象，正常都命中），
  // 再退化到按字段匹配（存档往返 / 深拷贝场景）。都从最新一条往回找。
  for (let pass = 0; pass < 2; pass++) {
    for (let i = grantLog.length - 1; i >= 0; i--) {
      const g = grantLog[i];
      if (g.kind !== kind) continue;
      const hit = pass === 0 ? g.data === data : sameGrantData(kind, g.data, data);
      if (!hit) continue;
      grantLog.splice(i, 1);
      return g.data;   // 以发放时记录的 data 为准，避免调用方传残缺对象
    }
  }
  return null;
}
function clearGrantLog() { grantLog.length = 0; }

function rollMarketArtifacts() {
  return rollMarketArtifactsForState(state);
}

function rollMarketArtifactsForState(st, rng = Math.random) {
  const owned = getKingdomOwnedArtifacts(st);
  const keys = Object.keys(ARTIFACTS_FULL);
  const pickTier = (rarity) => {
    const tier = keys.filter(k => ARTIFACTS_FULL[k].rarity === rarity);
    if (!tier.length) return null;
    const unowned = tier.filter(k => !owned.has(k));
    const pool = unowned.length ? unowned : tier;
    return pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))];
  };
  return [pickTier('rare'), pickTier('epic'), pickTier('legendary')].filter(Boolean);
}

function stripSetDescPrefix(desc) {
  return String(desc || '')
    .replace(/^(?:集齐\s*\d+\s*件\s*[:：]\s*|\d+\s*pcs?\s*[:：]\s*)/i, '')
    .replace(/[！!]+$/, '')
    .trim();
}

function addChronicle(text) {
  if (!state.chronicle) state.chronicle = [];
  state.chronicle.push({ day: state.day, text });
  if (state.chronicle.length > 60) state.chronicle.splice(0, state.chronicle.length - 60);
}

// 给英雄装备宝物 + 套装检查（支持全部 18 件传奇宝物，含撤销回滚与行囊穿戴防刷机制）
function applyArtifactEffect(h, worldH, art, fromStash = false, opts = null) {
  let _fromStash = false;
  let _opts = opts;
  if (fromStash && typeof fromStash === 'object') {
    _opts = fromStash;
    _fromStash = !!_opts.fromStash;
  } else {
    _fromStash = !!fromStash;
  }
  const silentSetToast = !!_opts?.silentSetToast;
  const silentSfx = !!_opts?.silentSfx;
  const def = ARTIFACTS_FULL[art];
  if (!h || !def) return false;
  const e = def.eff || {};
  if (e.atk) h.atk += e.atk;
  if (e.def) h.def += e.def;
  if (e.move && worldH) {
    worldH.moveMax += e.move;
    if (!_fromStash) worldH.movePoints += e.move;
  }
  if (e.mp) {
    h.mpMax += e.mp;
    if (!_fromStash) h.mp += e.mp;
  }
  const beforeSet = def.set ? new Set((h.artifacts || []).filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size : 0;
  h.artifacts = h.artifacts || [];
  h.artifacts.push(art);
  if (h.artifacts.length >= 4) unlockAchievement('treasure_lord');
  let activatedSet = null;
  // 检查套装是否刚被激活（按不同组件去重，避免重复件误触或反复刷属性）
  if (def.set) {
    const afterSet = new Set(h.artifacts.filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size;
    const setDef = ARTIFACT_SETS[def.set];
    if (setDef && beforeSet < setDef.need && afterSet >= setDef.need) {
      activatedSet = def.set;
      if (setDef.bonus.atk) h.atk += setDef.bonus.atk;
      if (setDef.bonus.def) h.def += setDef.bonus.def;
      if (!silentSetToast) {
        const enSet = getLang() === 'en';
        ui.toast(enSet
          ? `★ Legendary Set [${artifactSetName(def.set, setDef.name)}] Activated! ${artifactSetDesc(def.set, setDef.desc)}`
          : `★ 传奇套装【${setDef.name}】激活！${setDef.desc}`, 'good');
      }
      if (!_fromStash) addChronicle(`激活传奇套装【${setDef.name}】！`);
      if (!silentSfx) {
        playRichSfx('grail');
        world?.spawnHeroBurst?.(0xc084fc);
      }
      unlockAchievement('set_master');
      if (def.set === 'marksman') unlockAchievement('sharpshooter_set');
    }
  }
  return activatedSet || true;
}

// 回滚一件宝物的属性加成（导出给 map.js / 调试用；严格先校验持有再扣属性，杜绝非持有误扣）
function revertArtifact(art, targetHero = null, targetWorldHero = null) {
  const h = targetHero || state.hero;
  const wh = targetWorldHero || world.hero;
  if (!h || !Array.isArray(h.artifacts)) return false;
  const idx = h.artifacts.lastIndexOf(art);
  if (idx < 0) return false;
  const def = ARTIFACTS_FULL[art];
  const e = def?.eff || {};
  const beforeSet = def?.set ? new Set(h.artifacts.filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size : 0;
  h.artifacts.splice(idx, 1);
  if (e.atk) h.atk = Math.max(1, h.atk - e.atk);
  if (e.def) h.def = Math.max(1, h.def - e.def);
  if (e.move && wh) {
    wh.moveMax = Math.max(1, wh.moveMax - e.move);
    wh.movePoints = Math.min(wh.movePoints, wh.moveMax);
  }
  if (e.mp) {
    h.mpMax = Math.max(1, h.mpMax - e.mp);
    h.mp = Math.min(h.mp, h.mpMax);
  }
  let brokenSet = null;
  if (def?.set) {
    const afterSet = new Set(h.artifacts.filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size;
    const setDef = ARTIFACT_SETS[def.set];
    if (setDef && beforeSet >= setDef.need && afterSet < setDef.need) {
      brokenSet = def.set;
      if (setDef.bonus.atk) h.atk = Math.max(1, h.atk - setDef.bonus.atk);
      if (setDef.bonus.def) h.def = Math.max(1, h.def - setDef.bonus.def);
    }
  }
  return brokenSet || true;
}

function formatArtifactPickupFeedback(artKey, beforeSnap, afterSnap, activatedSetKey, setCountAfter = 0, en = (getLang() === 'en')) {
  const useEn = typeof en === 'boolean' ? en : (getLang() === 'en');
  const def = ARTIFACTS_FULL[artKey] || ARTIFACTS[artKey] || { name: useEn ? 'Relic' : '神秘宝物', desc: '' };
  const aDisp = artifactName(artKey, useEn ? artKey : def.name);
  const b = beforeSnap || {};
  const a = afterSnap || {};
  const e = def.eff || {};

  const primaryParts = [];
  const coreDeltas = [];
  const pushPrimary = (key, labelZh, labelEn) => {
    const bv = Number(b[key]);
    const av = Number(a[key]);
    if (!Number.isFinite(bv) || !Number.isFinite(av) || av === bv) return;
    const d = av - bv;
    const sign = d > 0 ? '+' : '';
    primaryParts.push(useEn ? `${labelEn} ${bv}→${av}` : `${labelZh} ${bv}→${av}`);
    coreDeltas.push(useEn ? `${labelEn} ${sign}${d}` : `${labelZh}${sign}${d}`);
  };
  pushPrimary('atk', '攻', 'ATK');
  pushPrimary('def', '防', 'DEF');
  pushPrimary('mpMax', '魔上限', 'Max MP');
  pushPrimary('moveMax', '移动', 'Move');

  const secondaryParts = [];
  if (e.dragonSlayer) secondaryParts.push(useEn ? '+25% vs Dragons' : '对龙伤害+25%');
  if (e.battleSpd) secondaryParts.push(useEn ? `Army Speed +${e.battleSpd}` : `全军速度+${e.battleSpd}`);
  if (e.spellPct) secondaryParts.push(useEn ? `Spell DMG +${Math.round(e.spellPct * 100)}%` : `法术威力+${Math.round(e.spellPct * 100)}%`);
  if (e.luckPct) secondaryParts.push(useEn ? `Luck +${Math.round(e.luckPct * 100)}%` : `幸运+${Math.round(e.luckPct * 100)}%`);
  if (e.moralePct) secondaryParts.push(useEn ? `Morale +${Math.round(e.moralePct * 100)}%` : `士气+${Math.round(e.moralePct * 100)}%`);
  if (e.dmgReduce) secondaryParts.push(useEn ? `-${Math.round(e.dmgReduce * 100)}% DMG taken` : `减伤${Math.round(e.dmgReduce * 100)}%`);
  if (e.startBless) secondaryParts.push(useEn ? 'Start Bless (2 rds)' : '开战祝福2回合');
  if (e.healPct) secondaryParts.push(useEn ? `Heal/Revive +${Math.round(e.healPct * 100)}%` : `治疗/复活+${Math.round(e.healPct * 100)}%`);
  if (e.rangedBonus) secondaryParts.push(useEn ? `Ranged DMG +${Math.round(e.rangedBonus * 100)}%` : `远程伤害+${Math.round(e.rangedBonus * 100)}%`);
  if (e.infiniteAmmo) secondaryParts.push(useEn ? 'Infinite Ammo' : '无限弹药');
  if (e.goldDay) secondaryParts.push(useEn ? `+${e.goldDay}g/day` : `每日金币+${e.goldDay}`);

  const allGainParts = [...primaryParts, ...secondaryParts];
  const gain = allGainParts.length
    ? allGainParts.join(' · ')
    : (artifactDesc(artKey, useEn ? '' : def.desc) || (useEn ? 'Bonus Applied' : '属性提升'));
  const coreDelta = coreDeltas[0] || secondaryParts[0] || (useEn ? 'Relic Found' : '获得宝物');
  const floater = `✦ ${aDisp} · ${coreDelta}`;

  let toast = '';
  const setKey = activatedSetKey || def.set;
  const setDef = setKey ? ARTIFACT_SETS[setKey] : null;
  if (activatedSetKey && setDef) {
    const need = setDef.need || 2;
    const setNm = artifactSetName(activatedSetKey, useEn ? activatedSetKey : setDef.name);
    const setBrief = stripSetDescPrefix(artifactSetDesc(activatedSetKey, useEn ? '' : setDef.desc));
    toast = useEn
      ? `★ Equipped [${aDisp}] (${gain}) · [${setNm}] (${need}/${need}) Active: ${setBrief}!`
      : `★ 拾取【${aDisp}】(${gain}) · 激活【${setNm}】(${need}/${need})：${setBrief}！`;
  } else if (def.set && setDef && setCountAfter === 1) {
    const need = setDef.need || 2;
    const setNm = artifactSetName(def.set, useEn ? def.set : setDef.name);
    toast = useEn
      ? `✦ Equipped [${aDisp}]: ${gain} (${setNm} 1/${need})`
      : `✦ 拾取【${aDisp}】：${gain}（${setNm} 1/${need}）`;
  } else if (def.set && setDef && setCountAfter >= (setDef.need || 2)) {
    const setNm = artifactSetName(def.set, useEn ? def.set : setDef.name);
    toast = useEn
      ? `✦ Equipped [${aDisp}]: ${gain} (${setNm} Active)`
      : `✦ 拾取【${aDisp}】：${gain}（${setNm} 已激活）`;
  } else {
    toast = useEn
      ? `✦ Equipped [${aDisp}]: ${gain}`
      : `✦ 拾取【${aDisp}】：${gain}`;
  }
  return { floater, toast, toastTone: 'good' };
}

function bindHeroMoveGetters(h, worldHeroObj) {
  Object.defineProperty(h, 'movePoints', { get: () => worldHeroObj.movePoints, configurable: true });
  Object.defineProperty(h, 'moveMax', { get: () => worldHeroObj.moveMax, configurable: true });
}

function grantHeroXp(h, xpGain) {
  const en = getLang() === 'en';
  h.xp += xpGain;
  let levelText = '';
  let leveled = false;
  const prevLv = h.level || 1;
  let dAtk = 0, dDef = 0, dMp = 0;
  while (h.xp >= h.level * DIFF.xpThreshold) {
    h.xp -= h.level * DIFF.xpThreshold;
    h.level++;
    if (h.level % 2) { h.atk++; dAtk++; } else { h.def++; dDef++; }
    h.mpMax += 2; h.mp = Math.max(h.mp + 2, h.mpMax); dMp += 2;
    h.skillPoints++;
    leveled = true;
    levelText = en ? ` · Reached Lv.${h.level} (+1 Skill Pt)!` : ` · 升到 Lv.${h.level}，获得技能点！`;
  }
  if (leveled) {
    h._lastLevelGain = { from: prevLv, to: h.level, atk: dAtk, def: dDef, mpMax: dMp };
    playRichSfx('levelup');
  }
  if (leveled && state.mode === 'map') {
    world?.spawnHeroBurst?.(0xffd76b);
    if (world?.hero) world?.spawnCelebrationBurst?.(world.hero.x, world.hero.y, 0xffd76b, 'gold');
    world?.boostHeroTrail?.(3.2);
    worldFloater(en ? `⭐ Level ${h.level}!` : `⭐ Lv.${h.level} 晋升！`, 'crit');
  }
  return levelText;
}

function switchHero(idx) {
  if (state.mode !== 'map' || world.moving || world.enemyTurn) return;
  if (idx < 0 || idx >= state.heroes.length) return;
  const cancelledDimDoor = world?.dimDoorActive ? cancelDimensionDoorTargeting(false) : false;
  if (idx === state.activeHeroIdx) {
    focusHeroSmooth(0.36);
    playUiSfx('compass_chime');
    if (cancelledDimDoor) refreshUI();
    return;
  }
  if (!world.switchActiveHero(idx)) return;
  state.activeHeroIdx = idx;
  state.hero = state.heroes[idx];
  world.forestCost = ((state.hero.skills?.logistics || 0) >= 2) ? 1.3 : 2;
  bindHeroMoveGetters(state.hero, world.hero);
  ui.setUndoAvailable(false);
  cameraFree = false;
  glideCameraTo(world.heroMesh.position.x, world.heroMesh.position.z, 17, 13);
  if (world?.hero) {
    if (typeof world.pulseFocusTile === 'function') world.pulseFocusTile(world.hero.x, world.hero.y, 0x60a5fa);
    else world.pingTile?.(world.hero.x, world.hero.y, 0x60a5fa);
  }
  playUiSfx('compass_chime');
  sfx('select');
  const en = getLang() === 'en';
  const hNm = en ? heroShortName(state.hero) : (state.hero.name || heroShortName(state.hero));
  const mpCurNum = world.hero?.movePoints ?? state.hero.move ?? 0;
  const mpMaxNum = world.hero?.moveMax ?? state.hero.moveMax ?? 15;
  const mpCur = fmtMove1(mpCurNum);
  const mpMax = fmtMove1(mpMaxNum);
  const isSleep = !!(state.hero._sleeping || state.hero.sleeping);
  const restTag = isSleep ? i18nT('hero.switchResting', ' · 💤 休整中') : '';
  ui.toast(
    i18nT('hero.switchToast', '🧭 当前英雄：{name} · 移动力 {mp}/{max}{rest}')
      .replace('{name}', hNm)
      .replace('{mp}', mpCur)
      .replace('{max}', mpMax)
      .replace('{rest}', restTag),
    (mpCurNum > 0 && !isSleep) ? 'good' : ''
  );
  refreshUI();
}

function buildTavernRumors() {
  const en = getLang() === 'en';
  const objs = world ? [...world.objects.values()] : [];
  const wLen = world?.type?.length || 40;
  const hLen = world?.type?.[0]?.length || 40;
  const regOf = (o) => getRegionAt(o.x, o.y, state.scenario, wLen, hLen)?.name || (en ? 'the Realm' : '奇幻大陆');
  const list = [];
  const utopia = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'dragon_utopia');
  if (utopia && !utopia.data.cleared) {
    list.push(en
      ? `Bard's Whisper: The Ancient Dragon Utopia lies hidden in [${regOf(utopia)}] (${utopia.x},${utopia.y}), guarded by elder dragons hoarding 5,000 Gold and 2 legendary relics!`
      : `吟游诗人低语：传说秘境【上古龙之圣殿】隐匿于【${regOf(utopia)}】（坐标 ${utopia.x},${utopia.y}），守殿古龙正守护着 5000 金币与双件传奇神器！`);
  }
  const lib = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'library');
  if (lib) {
    const obLeft = Math.max(0, (state.obeliskTotal || 3) - (state.obelisksVisited || 0));
    list.push(en
      ? `Wandering Scholar: The Library of Enlightenment stands in [${regOf(lib)}] (${lib.x},${lib.y}) — Lv.4+ heroes gain permanent stat boosts; ${obLeft} Ancient Obelisk(s) remain unvisited.`
      : `游方学者传闻：【启蒙图书馆】矗立在【${regOf(lib)}】（坐标 ${lib.x},${lib.y}），Lv.4 统帅研读可获永久全属性飞跃；大陆尚余 ${obLeft} 座远古方尖碑未参悟。`);
  }
  const boss = objs.find(o => o.kind === 'monster' && o.data.boss);
  const ecCnt = objs.filter(o => o.kind === 'enemyCastle').length;
  if (boss) {
    const bp = armyPower(boss.data.stacks || []);
    const mp = armyPower(state.hero?.army || []);
    list.push(en
      ? `Border Scout Report: The northeastern [Black Dragon Lair] holds est. Power ${bp} (your army: ${mp}); ${ecCnt} enemy fortress(es) and ${world?.enemyHeroes?.length || 0} enemy warlord(s) roam the north.`
      : `边境斥候急报：东北角【黑龙巢穴】当前估算战力约 ${bp}（我军现战力 ${mp}）；尚余 ${ecCnt} 座敌方要塞与 ${world?.enemyHeroes?.length || 0} 名敌方领主活跃于北方。`);
  }
  const seer = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'seer_hut' && !o.data.claimed);
  if (seer) {
    list.push(en
      ? `Mystic Oracle: The Seer's Quest Shrine awaits in [${regOf(seer)}] (${seer.x},${seer.y}) — fulfill the bounty to earn elite reinforcements or legendary relics!`
      : `神秘占卜师来信：【先知任务神龛】就在【${regOf(seer)}】（坐标 ${seer.x},${seer.y}），完成先知委托即可收获精锐兵团或传说宝物！`);
  }
  const lh = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'lighthouse' && !o.data.visited);
  if (lh) {
    list.push(en
      ? `Sailor's Ballad: The Starlight Lighthouse rises in [${regOf(lh)}] (${lh.x},${lh.y}) — lighting it clears coastal fog and grants +1 permanent Max Move to all heroes!`
      : `水手酒馆歌谣：海岸奇观【星辰灯塔】伫立在【${regOf(lh)}】（坐标 ${lh.x},${lh.y}），点亮后可驱散十里海雾并让全军英雄永久移动力上限 +1！`);
  }
  const mv = objs.find(o => o.kind === 'landmark' && o.data.landmark === 'mana_vortex');
  if (mv) {
    list.push(en
      ? `Arcane Walker: The Astral Mana Vortex swirls in [${regOf(mv)}] (${mv.x},${mv.y}) — supercharge your hero's Mana to 2× Max MP once per week!`
      : `秘法行者密报：【星界魔力漩涡】涌动于【${regOf(mv)}】（坐标 ${mv.x},${mv.y}），每周可令英雄魔力瞬间超载至双倍上限 (2× MP)！`);
  }
  if (!list.length) {
    list.push(en
      ? `Innkeeper's Toast: Songs of your victories ring out across all five regions of the realm!`
      : '酒馆掌柜举杯相庆：全大陆捷报频传，英雄的威名早已响彻五大生态疆域！');
  }
  return list;
}

function ensureTownScene() {
  if (!townScene) {
    townScene = new TownScene3D({ envMap, renderer });
    townScene.onResize(window.innerWidth, window.innerHeight);
  }
  return townScene;
}

function getOwnedCastles() {
  const en = getLang() === 'en';
  const list = [];
  if (world?.objects) {
    for (const o of world.objects.values()) {
      if (o.kind !== 'castle') continue;
      const captured = !!o.data?.captured;
      list.push({
        id: captured ? `captured_${o.x}_${o.y}` : 'capital',
        name: captured
          ? (en ? enemyNameLabel(o.data?.name, 'Liberated Bastion') : (o.data?.name || '光复要塞'))
          : (en ? 'Royal Capital' : '王国主城'),
        theme: captured ? 'dread' : 'royal',
        x: o.x,
        y: o.y,
        captured,
      });
    }
  }
  if (!list.length) {
    list.push({
      id: 'capital',
      name: en ? 'Royal Capital' : '王国主城',
      theme: 'royal',
      x: world?.castlePos?.x ?? 0,
      y: world?.castlePos?.y ?? 0,
      captured: false,
    });
  }
  list.sort((a, b) => (a.captured ? 1 : 0) - (b.captured ? 1 : 0));
  return list;
}

function handleTownHoverBuilding(info) {
  ui.setTownHoverInfo?.(info || null);
  renderer.domElement.style.cursor = info ? 'pointer' : 'default';
}

function getActiveTownTab() {
  const activeEl = document.querySelector('#town-screen .town-dock-btn.active[data-tab], #town-screen .tab-btn.active[data-tab], #modal-box .tab-btn.active[data-tab]');
  if (activeEl?.dataset?.tab && TOWN_TABS_ORDER.includes(activeEl.dataset.tab)) {
    _townActiveTab = activeEl.dataset.tab;
  }
  return _townActiveTab || 'recruit';
}

function selectTownTabSafe(tab) {
  if (!tab) return false;
  if (TOWN_TABS_ORDER.includes(tab)) _townActiveTab = tab;
  if (typeof ui.setTownTab === 'function') {
    ui.setTownTab(tab);
    return true;
  }
  if (typeof ui.selectTownTab === 'function') {
    ui.selectTownTab(tab);
    return true;
  }
  const tabBtn = document.querySelector(`#town-screen .town-dock-btn[data-tab="${tab}"], #town-screen .tab-btn[data-tab="${tab}"], #modal-box .tab-btn[data-tab="${tab}"]`);
  if (tabBtn) {
    tabBtn.click();
    return true;
  }
  return false;
}

function cycleTownTab(dir = 1) {
  const cur = getActiveTownTab();
  const idx = TOWN_TABS_ORDER.indexOf(cur);
  const next = TOWN_TABS_ORDER[((idx < 0 ? 0 : idx) + (dir >= 0 ? 1 : TOWN_TABS_ORDER.length - 1)) % TOWN_TABS_ORDER.length];
  selectTownTabSafe(next);
  playRichSfx('ui_tab');
  return next;
}

function cycleTownCameraPreset(dir = 1) {
  if (!townScene) return null;
  const cur = townScene.camPreset || 'overview';
  const idx = TOWN_CAM_PRESETS.indexOf(cur);
  const next = TOWN_CAM_PRESETS[((idx < 0 ? 0 : idx) + (dir >= 0 ? 1 : TOWN_CAM_PRESETS.length - 1)) % TOWN_CAM_PRESETS.length];
  townScene.setCameraPreset?.(next);
  ui.setTownCameraPreset?.(next);
  markShadowDirty();
  playRichSfx('ui_tab');
  return next;
}

function resolveTownScenarioKey(rawScenario = state.scenario) {
  const s = rawScenario || 'classic';
  if (s === 'twin_crowns') return 'highland';
  if (s === 'highland' || s === 'ashen' || s === 'skirmish' || s === 'classic') return s;
  const biome = SCENARIOS[s]?.biome;
  if (biome === 'highland' || biome === 'ashen') return biome;
  return 'classic';
}

function getWorldTimeOfDay() {
  if (state.dayLocked || world?.dayLocked) return 'day';
  const p = (((world?.dayTime || 0) / 240) % 1 + 1) % 1;
  if (p >= 0.22 && p < 0.36) return 'dawn';
  if (p >= 0.36 && p < 0.68) return 'day';
  if (p >= 0.68 && p < 0.84) return 'dusk';
  return 'night';
}

function switchTownCastle(idx) {
  const latestCastles = getOwnedCastles();
  const nextIdx = clamp(Number(idx) || 0, 0, Math.max(0, latestCastles.length - 1));
  _townActiveCastleIdx = nextIdx;
  const chosen = latestCastles[nextIdx] || latestCastles[0];
  const ts = ensureTownScene();
  ts.open(state, {
    castleTheme: chosen?.theme || 'royal',
    timeOfDay: getWorldTimeOfDay(),
    scenario: resolveTownScenarioKey(state.scenario),
    onSelectBuilding: handleTownSelectBuilding,
    onHoverBuilding: handleTownHoverBuilding,
  });
  syncTownSceneShadows();
  markShadowDirty();
  ui.setTownActiveCastle?.(nextIdx, chosen);
  playRichSfx('ui_tab');
  return chosen;
}

function switchTownHero(heroIdx) {
  const nextIdx = Number(heroIdx);
  if (!Number.isInteger(nextIdx) || nextIdx < 0 || nextIdx >= state.heroes.length) return false;
  if (nextIdx === state.activeHeroIdx) return true;
  if (typeof world.selectHero === 'function') world.selectHero(nextIdx);
  else if (typeof world.switchActiveHero === 'function') world.switchActiveHero(nextIdx);
  state.activeHeroIdx = nextIdx;
  state.hero = state.heroes[nextIdx];
  world.forestCost = ((state.hero.skills?.logistics || 0) >= 2) ? 1.3 : 2;
  if (world.hero) bindHeroMoveGetters(state.hero, world.hero);
  if (state.mode === 'town' && townScene?.active) {
    townScene.syncState(state);
    markShadowDirty();
  }
  playRichSfx('ui_tab');
  refreshUI();
  scheduleAutoSave();
  return true;
}

function handleTownSelectBuilding(info) {
  if (!info) return;
  _townSelectHandledInClick = true;
  if (townScene && info.id) townScene.focusBuilding?.(info.id);
  markShadowDirty();
  playRichSfx('ui_tab');
  if (typeof ui.selectTownBuilding === 'function' && info.id) {
    ui.selectTownBuilding(info.id);
  } else if (info.tab) {
    selectTownTabSafe(info.tab);
  }
}

function closeTownScreen({ fromCloseModal = false, fromUi = false, restoreMode = true } = {}) {
  if (_closingTown) return;
  if (state.mode !== 'town' && !(townScene && townScene.active)) return;
  _closingTown = true;
  try {
    cancelPendingHoverRaycast();
    _townDragActive = false;
    _townDragMoved = false;
    _townTouchMode = null;
    _townTouchDragged = false;
    _townPinchDist = 0;
    ui.setTownHoverInfo?.(null);
    if (townScene) townScene.close();
    stopCastleMusic();
    renderer.domElement.style.cursor = 'default';
    if (!fromCloseModal && !fromUi && ui.isModalOpen()) {
      _origUiCloseModal();
    }
    if (restoreMode) {
      const targetMode = _townPrevMode || 'map';
      state.mode = targetMode;
      const markedDay2Invest = isRecommendedDay2Context() && !state._day2InvestHandled;
      if (markedDay2Invest) state._day2InvestHandled = true;
      syncMapSceneShadowPause();
      if (targetMode === 'map') {
        flashTownFade();
        ui.setMode('map');
        controls.enabled = true;
        refreshUI();
        if (!state.muted) { startBgm(); startMapAmbience(); }
        minimap?.markDirty?.();
        modelRefresher?.onReturnToMap?.();
      }
      if (markedDay2Invest) scheduleAutoSave(120);
      markShadowDirty();
      _autoGraceUntil = performance.now() + 2000;
    }
  } finally {
    _closingTown = false;
  }
}

let _mapShadowsPaused = false;
const _sceneSunCache = new WeakMap();
const _qualitySwitchMetrics = { count: 0, lastMs: 0, maxMs: 0 };

function getScenePrimarySuns(sc, forceRefresh = false) {
  if (!sc) return [];
  const cached = !forceRefresh ? _sceneSunCache.get(sc) : null;
  if (cached && cached.childLen === sc.children.length) {
    let alive = cached.lights.length > 0;
    for (let i = 0; i < cached.lights.length; i++) {
      if (!cached.lights[i].parent) { alive = false; break; }
    }
    if (alive) return cached.lights;
  }
  const lights = [];
  sc.traverse(o => {
    if (o.isDirectionalLight) {
      const wantsShadow = o.userData._isPrimarySun ?? (o.castShadow || ((o.shadow?.mapSize?.width || 512) >= 1024));
      if (wantsShadow) {
        o.userData._isPrimarySun = true;
        lights.push(o);
      }
    }
  });
  _sceneSunCache.set(sc, { childLen: sc.children.length, lights });
  return lights;
}

function syncMapSceneShadowPause() {
  const prof = resolveQualityProfile();
  const pauseMapShadow = state.mode === 'battle' || state.mode === 'town';
  _mapShadowsPaused = pauseMapShadow;
  const mapShadowsOn = prof.shadows && !pauseMapShadow;
  const suns = getScenePrimarySuns(mapScene);
  for (let i = 0; i < suns.length; i++) {
    suns[i].castShadow = mapShadowsOn;
  }
  if (!pauseMapShadow) markShadowDirty();
}

function disposeBattleSafe() {
  cancelPendingHoverRaycast();
  cancelBattleIntroCam();
  resetBattleCameraPunch();
  _spellHoverInfo = null;
  ui?.hideSpellCastBar?.();
  if (battle) {
    clearTimeout(battle._ultBufTimer);
    battle._takeoverPending = false;
    battle._autoTempSpeedPrev = null;
    battle._autoSpeedOverriddenByUser = false;
    battle.dispose();
    battle = null;
  }
  _lastAutoInd = null;
  _lastBattleEmphasis = null;
  ui?.setAutoBattleIndicator?.('off');
  ui?.setBattleEmphasis?.('none');
  if (battleScene) {
    battleScene.environment = null;
    battleScene.clear();
    battleScene = null;
  }
}

function syncTownSceneShadows() {
  if (!townScene?.scene) return;
  const prof = resolveQualityProfile();
  const suns = getScenePrimarySuns(townScene.scene);
  for (let i = 0; i < suns.length; i++) {
    const o = suns[i];
    o.castShadow = prof.shadows;
    if (prof.shadows && o.shadow?.mapSize && o.shadow.mapSize.width !== prof.shadowSize) {
      o.shadow.mapSize.set(prof.shadowSize, prof.shadowSize);
      o.shadow.map?.dispose();
      o.shadow.map = null;
    }
  }
}

function openKingdomModal() {
  if (state.over) return;
  ui.openKingdom(state, world, hi => switchHero(hi), {
    onEnterCastle: (idx = 0) => {
      ui.closeModal();
      openCastleModal('build', idx);
    },
  });
}

function applyBarracksUpgradeEffects({ markTownSyncedExplicitly = null, silentSfx = false } = {}) {
  state.buildQueue = normalizeBuildQueue(state);
  if (!silentSfx) playUiSfx('build');
  addChronicle('完成皇家兵营升级，解锁精锐禁卫军');
  _townBuildAnimUntil = performance.now() + 1400;
  markShadowDirty();
  if (state.mode === 'town' && townScene?.active) {
    if (typeof markTownSyncedExplicitly === 'function') markTownSyncedExplicitly();
    townScene.syncState(state, { justBuiltId: 'barracks' });
  }
  return true;
}

function applyTownBuildingEffects(id, { markTownSyncedExplicitly = null, silentSfx = false } = {}) {
  const b = TOWN_BUILDINGS[id];
  if (!b) return false;
  state.buildQueue = normalizeBuildQueue(state);
  if (!silentSfx) playUiSfx('build');
  addChronicle(`建成城镇设施【${b.name}】`);
  if (b.mpBonus) {
    for (const h of (state.heroes || [])) { h.mpMax += b.mpBonus; h.mp += b.mpBonus; }
  }
  if (b.moveBonus) {
    for (const ph of (world?.playerHeroes || [])) { ph.moveMax += b.moveBonus; ph.movePoints += b.moveBonus; }
  }
  if (id === 'grail_shrine') {
    for (const h of (state.heroes || [])) { h.atk += 2; h.def += 2; }
    if (!silentSfx) playRichSfx('grail');
  }
  if (id === 'city_hall' || id === 'capitol') unlockAchievement('architect');
  if (id === 'capitol') unlockAchievement('emperor_rich');
  if (id === 'mage_guild_3') unlockAchievement('archmage_tower');
  world?.rebuildCastleVisual?.(state.buildings);
  world?.spawnCastleBurst?.(id === 'grail_shrine' ? 0xfde047 : id === 'mage_guild_3' ? 0xc084fc : 0x60a5fa);
  _townBuildAnimUntil = performance.now() + 1400;
  markShadowDirty();
  if (state.mode === 'town' && townScene?.active) {
    if (typeof markTownSyncedExplicitly === 'function') markTownSyncedExplicitly();
    townScene.syncState(state, { justBuiltId: id });
  }
  return true;
}

function processDawnBuildQueue(st = state) {
  if (!st || !st.res) return null;
  st.buildQueue = normalizeBuildQueue(st);
  if (!st.buildQueue.length) return null;
  const headId = st.buildQueue[0];
  if (headId === 'barracks') {
    if (st.barracksUpgraded || !canAffordCost(st.res, BARRACKS_COST)) return null;
    for (const [k, v] of Object.entries(BARRACKS_COST)) {
      st.res[k] = Math.max(0, Math.floor((st.res[k] || 0) - (v || 0)));
    }
    st.barracksUpgraded = true;
    if (st === state) {
      applyBarracksUpgradeEffects({ silentSfx: true });
      playUiSfx('build');
    } else {
      st.buildQueue = normalizeBuildQueue(st);
    }
    return { id: 'barracks', nameZh: '精锐兵营', nameEn: 'Elite Barracks' };
  }
  const b = TOWN_BUILDINGS[headId];
  if (!b || headId === 'grail_shrine') return null;
  st.buildings = st.buildings || {};
  if (st.buildings[headId]) return null;
  const reqsMet = (b.req || []).every(r => r === '__grail__' ? !!st.grailFound : !!st.buildings[r]);
  if (!reqsMet || !canAffordCost(st.res, b.cost)) return null;
  for (const [k, v] of Object.entries(b.cost || {})) {
    st.res[k] = Math.max(0, Math.floor((st.res[k] || 0) - (v || 0)));
  }
  st.buildings[headId] = true;
  if (st === state) {
    applyTownBuildingEffects(headId, { silentSfx: true });
    playUiSfx('build');
  } else {
    if (b.mpBonus && Array.isArray(st.heroes)) {
      for (const h of st.heroes) { h.mpMax += b.mpBonus; h.mp += b.mpBonus; }
    }
    st.buildQueue = normalizeBuildQueue(st);
  }
  return { id: headId, nameZh: b.name, nameEn: buildingName(headId, b.name) };
}

function openCastleModal(initialTab = 'recruit', modalOpts = {}) {
  const opts = (typeof modalOpts === 'number')
    ? { castleIdx: modalOpts }
    : (modalOpts && typeof modalOpts === 'object' ? modalOpts : {});
  if ((state.mode !== 'map' && state.mode !== 'town') || state.over) return;
  const enteringTown = state.mode !== 'town';
  if (enteringTown) {
    _townPrevMode = state.mode;
    cancelMapCamGlide();
    if (world?.dimDoorActive) cancelDimensionDoorTargeting(false);
    world?.setHoverTile?.(null);
    world?.hidePath?.();
    ui.hideTooltip();
    keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.KeyQ = keys.KeyE = false;
    camOrbitVel = 0;
    controls.enabled = false;
    state.mode = 'town';
    syncMapSceneShadowPause();
    flashTownFade();
    ui.setMode('town');
    stopBattleMusic();
    stopBgm();
    stopMapAmbience();
    playRichSfx('castle_enter');
    if (!state.muted) startCastleMusic();
    _autoGraceUntil = performance.now() + 2500;
  }
  _townActiveTab = TOWN_TABS_ORDER.includes(initialTab) ? initialTab : 'recruit';
  const castles = getOwnedCastles();
  const reqIdx = Number.isInteger(opts.castleIdx) ? opts.castleIdx : _townActiveCastleIdx;
  _townActiveCastleIdx = clamp(reqIdx, 0, Math.max(0, castles.length - 1));
  const activeCastle = castles[_townActiveCastleIdx] || castles[0];
  const castleTheme = opts.castleTheme || activeCastle?.theme || 'royal';
  const timeOfDay = opts.timeOfDay || getWorldTimeOfDay();
  const scenario = resolveTownScenarioKey(opts.scenario || state.scenario);
  const ts = ensureTownScene();
  ts.open(state, {
    castleTheme,
    timeOfDay,
    scenario,
    onSelectBuilding: handleTownSelectBuilding,
    onHoverBuilding: handleTownHoverBuilding,
  });
  syncTownSceneShadows();
  markShadowDirty();

  let _townSyncedExplicitly = false;
  const markTownSyncedExplicitly = () => {
    _townSyncedExplicitly = true;
    queueMicrotask(() => { _townSyncedExplicitly = false; });
  };

  ui.openCastle(state, () => {
    refreshUI();
    if (!_townSyncedExplicitly && state.mode === 'town' && townScene?.active) {
      townScene.syncState(state);
      markShadowDirty();
    }
    scheduleAutoSave();
  }, {
    initialTab,
    townScene: ts,
    castles,
    activeCastleIdx: _townActiveCastleIdx,
    castleTheme,
    timeOfDay,
    scenario,
    onCloseCastle: () => closeTownScreen({ fromUi: true }),
    onSwitchCastle: (idx) => switchTownCastle(idx),
    onSwitchHero: (heroIdx) => switchTownHero(heroIdx),
    onOpenHeroSheet: () => {
      closeTownScreen({ restoreMode: true });
      openHeroSheetModal();
    },
    onDrawerToggle: (isOpen) => {
      ts.setDrawerOffset?.(!!isOpen);
      markShadowDirty();
    },
    onSelectCameraPreset: (preset) => {
      ts.setCameraPreset?.(preset);
      markShadowDirty();
      playRichSfx('ui_tab');
    },
    onFocusBuilding: (buildingId) => {
      ts.focusBuilding?.(buildingId);
      markShadowDirty();
    },
    onHighlightBuilding: (buildingId) => {
      ts.highlightBuilding?.(buildingId);
      markShadowDirty();
    },
    getRumors: () => buildTavernRumors(),
    onBarracksUpgraded: () => {
      applyBarracksUpgradeEffects({ markTownSyncedExplicitly });
      scheduleAutoSave();
    },
    onRecruit: (type) => {
      playUiSfx('recruit');
      if (UPGRADE_BASE[type]) unlockAchievement('elite_army');
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
        markShadowDirty();
      }
      scheduleAutoSave();
    },
    onBuild: (id) => {
      if (!applyTownBuildingEffects(id, { markTownSyncedExplicitly })) return;
      refreshUI();
      scheduleAutoSave();
    },
    onHireHero: (th) => {
      if (state.heroes.length >= 3 || state.res.gold < th.cost) return false;
      state.res.gold -= th.cost;
      const cls = HERO_CLASSES[th.classId];
      const nh = createBaseHero({
        id: th.id, name: th.name, classId: th.classId,
        army: th.army.map(a => ({ ...a })),
      });
      if (cls) {
        nh.atk += cls.bonus.atk || 0;
        nh.def += cls.bonus.def || 0;
        nh.mpMax += cls.bonus.mp || 0;
        nh.mp = nh.mpMax;
        Object.assign(nh.skills, cls.startSkills || {});
      }
      // 应用酒馆英雄独立个人专长（防御/魔力/移动力/王国金币/预解锁法术/战场被动）
      if (th.specialty) nh.personalSpecialty = th.specialty;
      if (th.startSkills) Object.assign(nh.skills, th.startSkills);
      if (th.bonusAtk) nh.atk += th.bonusAtk;
      if (th.bonusDef) nh.def += th.bonusDef;
      if (th.bonusMp) { nh.mpMax += th.bonusMp; nh.mp = nh.mpMax; }
      if (th.goldDay) nh.goldDay = th.goldDay;
      if (th.passive) nh.passive = { ...th.passive };
      if (th.grantSpell && !(state.unlockedSpells || []).includes(th.grantSpell)) {
        state.unlockedSpells = state.unlockedSpells || [];
        state.unlockedSpells.push(th.grantSpell);
      }
      // 应用已有城镇全局加成（魔法塔/马厩/圣杯）
      if (state.buildings.mage_guild_2) { nh.mpMax += 3; nh.mp += 3; }
      if (state.buildings.mage_guild_3) { nh.mpMax += 4; nh.mp += 4; }
      if (state.buildings.grail_shrine) { nh.atk += 2; nh.def += 2; }
      const baseMove = DIFF.moveMax + (cls?.bonus?.move || 0) + (th.bonusMove || 0) + ((nh.skills.logistics || 0) * 2) + (state.buildings.stables_town ? 2 : 0);
      const wEntry = world.spawnPlayerHeroMesh({ id: nh.id, name: nh.name, movePoints: baseMove, moveMax: baseMove });
      bindHeroMoveGetters(nh, wEntry);
      state.heroes.push(nh);
      addChronicle(`在酒馆招募英雄【${nh.name}】出征`);
      unlockAchievement('two_heroes');
      const enHire = getLang() === 'en';
      ui.toast(enHire
        ? `Recruited Hero [${heroShortName(nh)}]! Press Tab to switch heroes`
        : `招募了新英雄【${nh.name}】！按 Tab 切换操控`, 'good');
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
        markShadowDirty();
      }
      refreshUI();
      scheduleAutoSave();
      return true;
    },
    onBuyWarMachine: () => {
      unlockAchievement('war_engineer');
      _townBuildAnimUntil = performance.now() + 1000;
      markShadowDirty();
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
      }
      scheduleAutoSave();
    },
    onBuyArtifact: (ak) => {
      applyArtifactEffect(state.hero, world.hero, ak);
      playUiSfx('equip');
      addChronicle(`在皇家宝物商行购入【${ARTIFACTS_FULL[ak]?.name || ak}】`);
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
        markShadowDirty();
      }
      scheduleAutoSave();
    },
    onForgeArtifact: (ak) => {
      applyArtifactEffect(state.hero, world.hero, ak);
      playUiSfx('equip');
      addChronicle(`在皇家神器锻造炉亲手锻造【${ARTIFACTS_FULL[ak]?.name || ak}】`);
      unlockAchievement('relic_forger');
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
        markShadowDirty();
      }
      scheduleAutoSave();
    },
    onSellArtifact: (ak, val) => {
      if (!Number.isFinite(val) || val <= 0) return false;
      if (!revertArtifact(ak, state.hero, world.hero)) return false;
      state.res.gold += val;
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
        markShadowDirty();
      }
      scheduleAutoSave();
      return true;
    },
    onSellStashArtifact: (stashIdx, expectedKey, val) => {
      if (!Number.isInteger(stashIdx) || !Array.isArray(state.relicStash)) return false;
      if (stashIdx < 0 || stashIdx >= state.relicStash.length) return false;
      if (state.relicStash[stashIdx] !== expectedKey) return false;
      if (!Number.isFinite(val) || val <= 0) return false;
      state.relicStash.splice(stashIdx, 1);
      state.res.gold += val;
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
        markShadowDirty();
      }
      scheduleAutoSave();
      return true;
    },
  });
  if (!(isRecommendedRunBaseContext() && state.day <= 2) && guideFlag('castle')) ui.guide('城堡中可招募部队、修建经济/魔法建筑、在酒馆招募第 2 名英雄！');
}

function triggerRandomEvent(specificId = null) {
  if (state.mode !== 'map' || state.over || ui.isModalOpen()) return false;
  state._seenEvents = state._seenEvents || [];
  let ev = null;
  let shouldResetSeen = false;
  if (specificId) {
    ev = CAMPAIGN_DISPATCHES.find(e => e.id === specificId) || KINGDOM_EVENTS.find(e => e.id === specificId) || null;
    if (!ev || !hasPickableEventChoice(ev, state)) return false;
  } else {
    if (state.campaignChapter) {
      ev = CAMPAIGN_DISPATCHES.find(d => d.chapter === state.campaignChapter && state.day >= d.day && !state._seenEvents.includes(d.id) && hasPickableEventChoice(d, state)) || null;
    }
    if (!ev) {
      const unseenPickable = KINGDOM_EVENTS.filter(e => !state._seenEvents.includes(e.id) && hasPickableEventChoice(e, state));
      if (unseenPickable.length > 0) {
        ev = unseenPickable[Math.floor(Math.random() * unseenPickable.length)];
      } else {
        const allPickable = KINGDOM_EVENTS.filter(e => hasPickableEventChoice(e, state));
        if (!allPickable.length) return false;
        shouldResetSeen = KINGDOM_EVENTS.every(e => state._seenEvents.includes(e.id));
        ev = allPickable[Math.floor(Math.random() * allPickable.length)];
      }
    }
  }
  if (!ev || !hasPickableEventChoice(ev, state)) return false;
  let settled = false;
  const opened = ui.openKingdomEvent(ev, state, (ch, chIdx) => {
    if (settled) return;
    if (ch?.canPick && !ch.canPick(state)) return;
    settled = true;
    armEndTurnKeyGuard(420);
    let shouldOfferSkills = false;
    let activatedSet = null;
    const msg = ch.apply(state, {
      grantXp: xp => { const lt = grantHeroXp(state.hero, xp); if (lt) shouldOfferSkills = true; },
      revealAround: r => world.revealRadius(world.hero.x, world.hero.y, r),
      revealRadius: r => world.revealRadius(world.hero.x, world.hero.y, r),
      revealBoss: () => {
        if (world.bossPos) world.revealRadius(world.bossPos.x, world.bossPos.y, 7);
        for (const o of world.objects.values()) {
          if (o.kind === 'enemyCastle') world.revealRadius(o.x, o.y, 6);
        }
      },
      addMove: n => { world.hero.movePoints += n; },
      worldHero: world.hero,
      grantArtifact: ak => {
        if (ARTIFACTS_FULL[ak]) {
          const res = applyArtifactEffect(state.hero, world.hero, ak, false, { silentSetToast: true });
          if (typeof res === 'string') activatedSet = res;
        }
      },
      grantRandomArtifact: () => {
        const cand = getRandomEventArtifactPool(state);
        if (!cand.length) {
          const lt = grantHeroXp(state.hero, 500);
          if (lt) shouldOfferSkills = true;
          return null;
        }
        const pick = cand[Math.floor(Math.random() * cand.length)];
        const res = applyArtifactEffect(state.hero, world.hero, pick, false, { silentSetToast: true });
        if (typeof res === 'string') activatedSet = res;
        return getLang() === 'en' ? artifactName(pick, ARTIFACTS_FULL[pick].name) : ARTIFACTS_FULL[pick].name;
      },
    });
    for (const rk of ['gold', 'wood', 'ore']) {
      state.res[rk] = Math.max(0, Math.round(Number(state.res[rk]) || 0));
    }
    playRichSfx('coin');
    const outMsg = kingdomEventOutcome(ev, chIdx, msg);
    const evTitle = kingdomEventInfo(ev).title || ev.title;
    const setDef = activatedSet && ARTIFACT_SETS[activatedSet];
    const setSuffix = setDef
      ? (getLang() === 'en'
        ? ` · Activated [${artifactSetName(activatedSet, setDef.name)}]`
        : ` · 激活【${setDef.name}】`)
      : '';
    ui.toast(`✦ ${outMsg}${setSuffix}`, 'good');
    addChronicle(getLang() === 'en' ? `${evTitle}: ${outMsg}` : `${ev.title}：${msg}`);
    refreshUI();
    saveGame();
    if (shouldOfferSkills) offerSkillChoices();
  });
  if (opened === false) return false;
  if (shouldResetSeen) state._seenEvents = [];
  if (!state._seenEvents.includes(ev.id)) state._seenEvents.push(ev.id);
  playRichSfx('castle_enter');
  return true;
}

function openAdventureSpellModal(opts = {}) {
  if (state.mode !== 'map' || world.moving || world.enemyTurn || state.over) return;
  playUiSfx('page');
  ui.openAdventureSpells(state, key => castAdventureSpell(key), world.getPlayerCastles(), opts);
}

function castAdventureSpell(spellKey, targetCastle = null) {
  const sp = ADVENTURE_SPELLS[spellKey];
  if (!sp || state.mode !== 'map' || world.moving || world.enemyTurn) return false;
  const en = getLang() === 'en';
  const spDisp = advSpellName(spellKey, sp.name);
  const h = state.hero;
  const mageTier = state.buildings?.mage_guild_3 ? 3 : (state.buildings?.mage_guild_2 ? 2 : 1);
  const unlocked = sp.tier <= mageTier || (sp.archmageFreeTier && h.classId === 'archmage');
  if (!unlocked) { ui.toast(en ? `Requires Mage Guild Lv.${sp.tier} to cast [${spDisp}]` : `需要修建魔法塔 ${sp.tier} 级方可施放【${sp.name}】`, 'warn'); return false; }
  if (h.mp < sp.cost) { ui.toast(en ? 'Not enough Hero Mana' : '英雄魔力不足', 'warn'); return false; }
  const curWeek = Math.floor((state.day - 1) / 7) + 1;
  if (sp.daily && (spellKey === 'dimension_door' ? h._dimDoorDay === state.day : h._hasteDay === state.day)) {
    ui.toast(en ? `[${spDisp}] already cast today` : `今日已施放过【${sp.name}】`, 'warn'); return false;
  }
  if (sp.weekly && state._summonWeek === curWeek) { ui.toast(en ? 'Summon Guard already cast this week' : '本周已施放过圣殿召唤', 'warn'); return false; }

  if (spellKey === 'haste_march') {
    h.mp -= sp.cost;
    h._hasteDay = state.day;
    world.hero.movePoints += 5;
    sfx('magic');
    worldFloater(en ? '✦ Move +5' : '✦ 移动力 +5', 'buff');
    ui.toast(en ? 'Cast [Wind March]: +5 Move Points today!' : '施放【疾风行军】：当前英雄今日移动力 +5！', 'good');
  } else if (spellKey === 'view_earth') {
    h.mp -= sp.cost;
    let found = 0;
    for (const o of world.objects.values()) {
      if (o.kind === 'mine' || (o.kind === 'landmark' && (o.data.landmark === 'obelisk' || o.data.landmark === 'vault' || o.data.landmark === 'dragon_utopia' || o.data.landmark === 'university'))) {
        world.revealRadius(o.x, o.y, 2);
        found++;
      }
    }
    sfx('magic');
    world.spawnHeroBurst(0x4ade80);
    worldFloater(en ? '✦ View Earth' : '✦ 大地洞察', 'heal');
    ui.toast(en ? `Cast [View Earth]: Revealed ${found} Mines, Obelisks & Vaults (Press T for Atlas)!` : `施放【大地洞察】：全岛 ${found} 处矿脉、方尖碑与古宝库方位已点亮（按 T 查看世界沙盘）！`, 'good');
  } else if (spellKey === 'view_air') {
    h.mp -= sp.cost;
    world.revealRadius(world.hero.x, world.hero.y, 12);
    sfx('magic');
    worldFloater(en ? '✦ Eagle Eye' : '✦ 苍鹰视野', 'buff');
    ui.toast(en ? 'Cast [Eagle Eye]: Cleared 12-tile Fog of War radius!' : '施放【苍鹰视野】：周围 12 格战争迷雾彻底驱散！', 'good');
  } else if (spellKey === 'town_portal') {
    const castles = world.getPlayerCastles();
    if (!targetCastle && castles.length > 1) {
      ui.openTownPortalPicker(castles, chosen => {
        if (castAdventureSpell('town_portal', chosen)) ui.closeModal();
      });
      return false;
    }
    const chosen = targetCastle || castles[0] || world.castlePos;
    const dest = world.teleportHeroToCastle(chosen);
    if (!dest) { ui.toast(en ? 'Castle gate is blocked — cannot open Town Portal' : '目标城堡门前已被占满，无法开启时空门', 'warn'); return false; }
    h.mp -= sp.cost;
    cameraFree = false;
    setCameraMap(true);
    playRichSfx('grail');
    world.spawnHeroBurst(0x38bdf8);
    world?.spawnPortalRipple?.(dest.x, dest.y, 0x38bdf8);
    minimap?.pingTile?.(dest.x, dest.y, '#38bdf8');
    const cname = chosen?.name || '王国城堡正门';
    const cnameEn = chosen?.captured ? 'Liberated Bastion' : 'Royal Castle';
    worldFloater(en ? `✦ Portal · ${cnameEn}` : `✦ 传送 · ${cname.split(' · ')[0]}`, 'crit');
    ui.toast(en ? `Cast [Town Portal]: Teleported to [${cnameEn}]!` : `施放【回城术】：瞬间传送至【${cname}】门前！`, 'good');
    addChronicle(`${(h.name || '英雄').split(' · ')[0]} 施放【回城术】瞬抵${cname}`);
    unlockAchievement('portal_walker');
  } else if (spellKey === 'summon_guard') {
    const uType = state.barracksUpgraded ? 'pikeman2' : 'pikeman';
    const uDisp = unitName(uType, UNITS[uType].name);
    const owned = h.army.find(a => a.type === uType);
    h.mp -= sp.cost;
    state._summonWeek = curWeek;
    if (!owned && h.army.length >= 7) {
      state.garrison = Array.isArray(state.garrison) ? state.garrison : [];
      const garOwned = state.garrison.find(a => a.type === uType);
      if (garOwned) garOwned.count += 8;
      else state.garrison.push({ type: uType, count: 8 });
      playRichSfx('horn');
      worldFloater(en ? `✦ Garrison +${uDisp} ×8` : `✦ 驻军 +${UNITS[uType].name}×8`, 'heal');
      ui.toast(en ? `Cast [Summon Guard]: ${uDisp} ×8 sent to Castle Garrison!` : `施放【圣殿召唤】：${UNITS[uType].name}×8 已增援至城堡驻军！`, 'good');
    } else {
      if (owned) owned.count += 8; else h.army.push({ type: uType, count: 8 });
      playRichSfx('horn');
      worldFloater(en ? `✦ Summon ${uDisp} ×8` : `✦ 召唤 ${UNITS[uType].name}x8`, 'heal');
      ui.toast(en ? `Cast [Summon Guard]: ${uDisp} ×8 reinforced your army!` : `施放【圣殿召唤】：${UNITS[uType].name} x8 跨越空间加入麾下！`, 'good');
    }
  } else if (spellKey === 'dimension_door') {
    world.setDimensionDoorMode(true);
    sfx('magic');
    queueMicrotask(() => syncDimensionDoorBar());
    return true;
  }
  addCareerStat('spellsCast', 1);
  refreshUI();
  saveGame();
  return true;
}

/** 执行次元之门跨障瞬移到指定地块 */
function executeDimensionDoor(tx, ty) {
  if (!world.dimDoorActive) return false;
  const en = getLang() === 'en';
  const sp = ADVENTURE_SPELLS.dimension_door;
  const h = state.hero;
  if (h.mp < sp.cost) {
    world.setDimensionDoorMode(false);
    ui.hideDimensionDoorBar();
    renderer.domElement.style.cursor = 'default';
    ui.toast(en ? 'Not enough Hero Mana' : '英雄魔力不足', 'warn');
    return false;
  }
  const dest = world.teleportHeroToTile(tx, ty);
  if (!dest) {
    ui.toast(en ? 'Target out of 6-tile range or blocked (click inside purple ring, or ESC to cancel)' : '目标位置超出 6 格范围或无法落脚（点击紫环内空地，或按 Esc 取消）', 'warn');
    return false;
  }
  world.setDimensionDoorMode(false);
  ui.hideDimensionDoorBar();
  renderer.domElement.style.cursor = 'default';
  h.mp -= sp.cost;
  h._dimDoorDay = state.day;
  cameraFree = false;
  setCameraMap(true);
  playRichSfx('dimension_door');
  world.spawnHeroBurst(0xc084fc);
  world?.spawnPortalRipple?.(tx, ty, 0x38bdf8);
  minimap?.pingTile?.(tx, ty, '#38bdf8');
  worldFloater(en ? '✦ Dimension Door' : '✦ 次元之门跃迁', 'crit');
  ui.toast(en ? `Cast [Dimension Door]: Blinked to (${tx}, ${ty})!` : `施放【次元之门】：穿山越岭瞬移至 (${tx}, ${ty})！`, 'good');
  addChronicle(`${(h.name || '英雄').split(' · ')[0]} 施放【次元之门】跨越空间天险`);
  unlockAchievement('portal_walker');
  unlockAchievement('spell_archmaster');
  addCareerStat('spellsCast', 1);
  checkRegionDiscovery();
  refreshUI();
  saveGame();
  return true;
}

/** 踏入新大陆生态疆域时触发电影级探索发现横幅与探索经验奖励 */
function checkRegionDiscovery() {
  if (state.mode !== 'map' || state.over || !world || !world.built) return null;
  const reg = getRegionAt(world.hero.x, world.hero.y, state.scenario, MAP.W, MAP.H);
  state.discoveredRegions = state.discoveredRegions || ['royal_heartland'];
  if (reg && !state.discoveredRegions.includes(reg.id)) {
    state.discoveredRegions.push(reg.id);
    grantHeroXp(state.hero, 60);
    playUiSfx('discover');
    ui.showRegionDiscovery(reg, { xp: 60 });
    worldFloater(getLang() === 'en' ? '+60 XP' : '+60 经验', 'xp');
    addChronicle(`探索发现新疆域【${reg.name}】`);
    if (state.discoveredRegions.length >= 5) unlockAchievement('cartographer');
    return reg;
  }
  return null;
}

function openHeroSheetModal() {
  if (state.mode !== 'map' || state.over) return;
  sfx('click');
  ui.openHeroSheet(state, () => { refreshUI(); scheduleAutoSave(); }, {
    onSwitchHero: () => {
      if (state.heroes.length > 1) switchHero((state.activeHeroIdx + 1) % state.heroes.length);
    },
    onTransferArmy: (targetId, stackIdx = -1) => {
      const en = getLang() === 'en';
      const target = state.heroes.find(x => x.id === targetId);
      const src = state.hero;
      if (!target || src.army.length <= 1) {
        ui.toast(en ? 'Active hero must keep at least 1 stack' : '至少须保留 1 支部队护卫当前英雄', 'warn');
        return false;
      }
      const idx = (Number.isInteger(stackIdx) && stackIdx >= 0 && stackIdx < src.army.length)
        ? stackIdx
        : pickTransferCandidateIndex(src.army, target.army, { barracksUpgraded: !!state.barracksUpgraded });
      if (idx < 0 || !src.army[idx]) {
        ui.toast(en ? 'Target hero army slots full' : '目标英雄部队栏位已满', 'warn');
        return false;
      }
      const existing = target.army.find(a => a.type === src.army[idx].type);
      if (!existing && target.army.length >= 7) {
        ui.toast(en ? 'Target hero army slots full' : '目标英雄部队栏位已满', 'warn');
        return false;
      }
      const [moving] = src.army.splice(idx, 1);
      if (existing) existing.count += moving.count;
      else target.army.push(moving);
      sfx('click');
      ui.toast(en
        ? `Transferred ${unitName(moving.type, UNITS[moving.type].name)} ×${moving.count} to ${heroShortName(target)}`
        : `已将 ${UNITS[moving.type].name}x${moving.count} 调遣给 ${(target.name || '英雄').split(' · ')[0]}`, 'good');
      return true;
    },
    onUnequipArtifact: (artKey) => {
      const en = getLang() === 'en';
      const h = state.hero;
      if (!h.artifacts || !h.artifacts.includes(artKey)) return false;
      const wh = world.playerHeroes[state.heroes.indexOf(h)] || world.hero;
      const rev = revertArtifact(artKey, h, wh);
      if (!rev) return false;
      state.relicStash = state.relicStash || [];
      state.relicStash.push(artKey);
      playRichSfx('ui_tab');
      const aDisp = artifactName(artKey, ARTIFACTS_FULL[artKey]?.name || artKey);
      if (typeof rev === 'string' && ARTIFACT_SETS[rev]) {
        const setNm = artifactSetName(rev, ARTIFACT_SETS[rev].name);
        ui.toast(en
          ? `🎒 Stored [${aDisp}] in Stash ([${setNm}] resonance lost)`
          : `🎒 已卸下【${aDisp}】入行囊（【${setNm}】共鸣已解除）`, 'warn');
      } else {
        ui.toast(en
          ? `🎒 Stored [${aDisp}] in Royal Relic Stash`
          : `🎒 已将【${aDisp}】卸下收入王国宝物行囊`, '');
      }
      return true;
    },
    onEquipFromStash: (stashIdx) => {
      const en = getLang() === 'en';
      const stash = state.relicStash || [];
      if (!Number.isInteger(stashIdx) || stashIdx < 0 || stashIdx >= stash.length) return false;
      const ak = stash[stashIdx];
      if (!ak) return false;
      const h = state.hero;
      const wh = world.playerHeroes[state.heroes.indexOf(h)] || world.hero;
      stash.splice(stashIdx, 1);
      const res = applyArtifactEffect(h, wh, ak, true, { silentSetToast: true });
      if (!res) {
        stash.splice(stashIdx, 0, ak);
        return false;
      }
      playUiSfx('equip');
      const aDisp = artifactName(ak, ARTIFACTS_FULL[ak]?.name || ak);
      if (typeof res === 'string' && ARTIFACT_SETS[res]) {
        const setDef = ARTIFACT_SETS[res];
        const setNm = artifactSetName(res, setDef.name);
        const setBrief = stripSetDescPrefix(artifactSetDesc(res, setDef.desc));
        const need = setDef.need || 2;
        ui.toast(en
          ? `★ Equipped [${aDisp}] from Stash · [${setNm}] (${need}/${need}) Active: ${setBrief}!`
          : `★ 已从行囊穿戴【${aDisp}】· 激活【${setNm}】(${need}/${need})：${setBrief}！`, 'good');
      } else {
        ui.toast(en
          ? `✦ Equipped [${aDisp}] from Royal Stash!`
          : `✦ 已从王国行囊穿戴【${aDisp}】！`, 'good');
      }
      return true;
    },
    onEquipResonances: () => {
      const en = getLang() === 'en';
      const h = state.hero;
      const stash = state.relicStash;
      if (!h || !Array.isArray(stash) || !stash.length) return false;
      const match = findStashResonanceMatches(h, stash);
      const plan = match?.plan || [];
      if (!plan.length) return false;
      const wh = world.playerHeroes[state.heroes.indexOf(h)] || world.hero;
      const sorted = [...plan].sort((a, b) => b.stashIdx - a.stashIdx);
      const equipped = [];
      for (const item of sorted) {
        if (stash[item.stashIdx] !== item.artKey) continue;
        stash.splice(item.stashIdx, 1);
        const res = applyArtifactEffect(h, wh, item.artKey, true, { silentSetToast: true, silentSfx: true });
        if (res) equipped.push({ ...item, activatedSet: typeof res === 'string' ? res : null });
        else stash.splice(item.stashIdx, 0, item.artKey);
      }
      if (!equipped.length) return false;
      const activatedSets = [...new Set(
        equipped.map(it => it.activatedSet).filter(sk => sk && ARTIFACT_SETS[sk])
      )];
      if (activatedSets.length) {
        playRichSfx('grail');
        world?.spawnHeroBurst?.(0xc084fc);
      } else {
        playUiSfx('equip');
      }
      if (activatedSets.length === 1) {
        const sk = activatedSets[0];
        const setDef = ARTIFACT_SETS[sk];
        const setNm = artifactSetName(sk, setDef.name);
        const setBrief = stripSetDescPrefix(artifactSetDesc(sk, setDef.desc));
        const need = setDef.need || 2;
        ui.toast(en
          ? `★ Resonance Complete! Activated [${setNm}] (${need}/${need}): ${setBrief}!`
          : `★ 一键凑套达成！激活【${setNm}】(${need}/${need})：${setBrief}！`, 'good');
      } else if (activatedSets.length >= 2) {
        const setNames = activatedSets.map(sk => artifactSetName(sk, ARTIFACT_SETS[sk].name));
        ui.toast(en
          ? `★ Activated ${activatedSets.length} Sets from Stash: ${setNames.join(', ')}!`
          : `★ 一键激活 ${activatedSets.length} 套共鸣：【${setNames.join('】【')}】！`, 'good');
      } else {
        ui.toast(en
          ? `✦ Equipped ${equipped.length} set piece(s) from Stash!`
          : `✦ 已从行囊穿戴 ${equipped.length} 件套装部件！`, 'good');
      }
      return true;
    },
    onPullAllyArtifact: (allyHeroId, artKey) => {
      const en = getLang() === 'en';
      const h = state.hero;
      const ally = state.heroes.find(x => String(x.id) === String(allyHeroId));
      if (!h || !ally || ally === h || !Array.isArray(ally.artifacts) || !ally.artifacts.includes(artKey)) return false;
      const srcIdx = state.heroes.indexOf(ally);
      const dstIdx = state.heroes.indexOf(h);
      const srcW = world.playerHeroes[srcIdx];
      const dstW = world.playerHeroes[dstIdx];
      const rev = revertArtifact(artKey, ally, srcW);
      if (!rev) return false;
      const res = applyArtifactEffect(h, dstW, artKey, true, { silentSetToast: true });
      if (!res) {
        applyArtifactEffect(ally, srcW, artKey, true, { silentSetToast: true, silentSfx: true });
        return false;
      }
      playUiSfx('equip');
      const aDisp = artifactName(artKey, ARTIFACTS_FULL[artKey]?.name || artKey);
      const allyNm = en ? heroShortName(ally) : (ally.name || '副将').split(' · ')[0];
      const notes = [];
      if (typeof res === 'string' && ARTIFACT_SETS[res]) {
        const sDef = ARTIFACT_SETS[res];
        const sNm = artifactSetName(res, sDef.name);
        const sBrief = stripSetDescPrefix(artifactSetDesc(res, sDef.desc));
        const need = sDef.need || 2;
        notes.push(en ? `[${sNm}] (${need}/${need}) Active: ${sBrief}` : `激活【${sNm}】(${need}/${need})：${sBrief}`);
      }
      if (typeof rev === 'string' && ARTIFACT_SETS[rev]) {
        const bNm = artifactSetName(rev, ARTIFACT_SETS[rev].name);
        notes.push(en ? `${allyNm} lost [${bNm}]` : `${allyNm}解除【${bNm}】`);
      }
      const tail = notes.length ? ` · ${notes.join(' · ')}` : '';
      ui.toast(en
        ? `⇄ Pulled [${aDisp}] from ${allyNm}${tail}`
        : `⇄ 已从 ${allyNm} 调来【${aDisp}】${tail}`, 'good');
      return true;
    },
  });
}

function handleLandmark(obj) {
  const en = getLang() === 'en';
  const lk = obj.data.landmark;
  const h = state.hero;
  const curWeek = Math.floor((state.day - 1) / 7) + 1;
  state.landmarksVisited = (state.landmarksVisited || 0) + 1;
  addCareerStat('landmarksVisited', 1);
  if (state.landmarksVisited >= 5) unlockAchievement('explorer');

  if (lk === 'windmill') {
    if (obj.data.lastWeek === curWeek) { ui.toast(en ? 'Windmill supplies already collected this week' : '风车本周的物资已经领取过了', ''); return; }
    obj.data.lastWeek = curWeek;
    state.res.gold += 250;
    state.res.wood += 1;
    state.res.ore += 1;
    ui.toast(en ? 'Windmill supplied +250 Gold, +1 Wood, +1 Ore' : '风车磨坊补给：+250 金币、+1 木材、+1 矿石', 'good');
    worldFloater(en ? '+250g +1W +1O' : '+250金 +1木 +1矿', 'gold', obj);
    playRichSfx('coin');
  } else if (lk === 'well') {
    if (obj.data.lastDay === state.day && h.mp >= h.mpMax) { ui.toast(en ? 'Hero Mana is already full' : '英雄魔法值已满', ''); return; }
    obj.data.lastDay = state.day;
    h.mp = Math.max(h.mp, h.mpMax);
    sfx('magic');
    worldFloater(en ? '⚡ Mana Full' : '⚡ 魔力回满', 'mana', obj);
    ui.toast(en ? `Drank from the Magic Well — Mana fully restored (${h.mp}/${h.mpMax})!` : `饮用魔法水井之水，魔法值完全恢复 (${h.mp}/${h.mpMax})！`, 'good');
  } else if (lk === 'stables') {
    if (obj.data.lastWeek === curWeek) { ui.toast(en ? 'Fresh mounts already claimed at Stables this week' : '本周已在驿站马厩更换过骏马', ''); return; }
    obj.data.lastWeek = curWeek;
    world.hero.movePoints += 4;
    sfx('level');
    worldFloater(en ? '🐎 Move +4' : '🐎 移动力 +4', 'buff', obj);
    ui.toast(en ? 'Waystation Stables provided fresh horses: +4 Move Points today!' : '驿站马厩为你备好快马：今日移动力 +4！', 'good');
  } else if (lk === 'tower') {
    if (!obj.data.visited) {
      obj.data.visited = true;
      world.markLandmarkVisited(obj);
      world.revealRadius(obj.x, obj.y, 10);
      sfx('level');
      worldFloater(en ? '🔭 Fog Cleared' : '🔭 视野驱散', 'buff', obj);
      ui.toast(en ? 'Ascended the Observatory — vast surrounding fog cleared!' : '登上瞭望高塔，周围大片战争迷雾被驱散！', 'good');
    } else {
      ui.toast(en ? 'This Observatory view is already fully scouted' : '此瞭望高塔的视野已全部探索', '');
    }
  } else if (lk === 'arena') {
    const vh = obj.data.visitedHeroes || (obj.data.visitedHeroes = []);
    if (vh.includes(h.id)) { ui.toast(en ? 'This hero has already trained at the Royal Arena' : '当前英雄已在皇家角斗场受训过', ''); return; }
    ui.openArenaChoice(choice => {
      const enA = getLang() === 'en';
      vh.push(h.id);
      if (choice === 'atk') { h.atk += 2; ui.toast(enA ? 'Arena Training complete: Permanent ATK +2!' : '角斗场特训完成：永久攻击 +2！', 'good'); worldFloater(enA ? '⚔ ATK +2' : '⚔ 攻击 +2', 'gold', obj); }
      else { h.def += 2; ui.toast(enA ? 'Arena Training complete: Permanent DEF +2!' : '角斗场特训完成：永久防御 +2！', 'good'); worldFloater(enA ? '🛡 DEF +2' : '🛡 防御 +2', 'gold', obj); }
      sfx('level');
      refreshUI();
      saveGame();
    });
    return;
  } else if (lk === 'shrine') {
    const vh = obj.data.visitedHeroes || (obj.data.visitedHeroes = []);
    if (vh.includes(h.id)) { ui.toast(en ? 'This hero has already studied at this Magic Shrine' : '当前英雄已参悟过此秘法圣殿', ''); return; }
    vh.push(h.id);
    h.mpMax += 3; h.mp += 3;
    const rareSpells = ['frost', 'blind', 'meteor'].filter(s => !state.unlockedSpells.includes(s));
    let msg = en ? 'Magic Shrine studied: Max Mana +3' : '参悟秘法圣殿：魔力上限 +3';
    let spLabel = '';
    if (rareSpells.length) {
      const sp = rareSpells[0];
      state.unlockedSpells.push(sp);
      spLabel = en ? spellName(sp, sp) : ({ frost: '寒冰之环', blind: '失明术', meteor: '陨石风暴' }[sp]);
      msg += en ? `, and unlocked rare spell [${spLabel}]!` : `，并提前领悟高阶法术【${spLabel}】！`;
    }
    sfx('magic');
    world?.spawnCelebrationBurst?.(obj.x, obj.y, null, 'arcane');
    world?.boostHeroTrail?.(3.2);
    worldFloater(spLabel ? (en ? `✨ MP+3 · ${spLabel}` : `✨ 魔力+3 · 领悟${spLabel}`) : (en ? '✨ Max MP +3' : '✨ 魔力上限 +3'), 'mana', obj);
    ui.toast(msg, 'good');
  } else if (lk === 'witch_hut') {
    const vh = obj.data.visitedHeroes || (obj.data.visitedHeroes = []);
    if (vh.includes(h.id)) { ui.toast(en ? 'The Witch has already imparted all wisdom to this hero' : '隐士已经向这位英雄倾囊相授了', ''); return; }
    const avail = Object.entries(SKILLS).filter(([k, s]) => (h.skills[k] || 0) < s.max);
    if (!avail.length) { ui.toast(en ? 'Hero has already mastered every skill!' : '英雄已精通全部技能！', 'good'); return; }
    vh.push(h.id);
    const [sk, sDef] = avail[Math.floor(Math.random() * avail.length)];
    const prevSkLv = Number(h.skills[sk]) || 0;
    h.skills[sk] = prevSkLv + 1;
    let witchExtra = '';
    if (sk === 'logistics') {
      if (world?.hero) { world.hero.moveMax = (Number(world.hero.moveMax) || 0) + 2; world.hero.movePoints = (Number(world.hero.movePoints) || 0) + 2; }
      if (h.skills[sk] >= 2 && world) {
        world.forestCost = 1.3;
        if (prevSkLv < 2) witchExtra = en ? ' (Forest Cost 2 → 1.3)' : '（森林消耗 2 → 1.3）';
      }
    }
    if (sk === 'wisdom') {
      h.mpMax = (Number(h.mpMax) || 0) + 4;
      h.mp = (Number(h.mp) || 0) + 4;
      if (h.skills[sk] >= 3) {
        state.unlockedSpells = state.unlockedSpells || [];
        const mageTier = state.buildings?.mage_guild_3 ? 3 : (state.buildings?.mage_guild_2 ? 2 : 1);
        const newSpells = getWisdomMasteryNewSpells({ mageTier, unlockedSpells: state.unlockedSpells });
        for (const sp of ['frost', 'blind']) {
          if (!state.unlockedSpells.includes(sp)) state.unlockedSpells.push(sp);
        }
        if (newSpells.length) {
          const spLbls = newSpells.map(sp => spellName(sp, en ? sp : ({ frost: '寒冰之环', blind: '失明术' }[sp] || sp))).join(en ? ', ' : '、');
          witchExtra = en ? ` · Learned ${spLbls}` : ` · 领悟${spLbls}`;
        }
      }
    }
    sfx('level');
    const skDisp = skillName(sk, sDef.name);
    worldFloater(en ? `✦ ${skDisp} Lv.${h.skills[sk]}` : `✦ 习得 ${sDef.name} Lv.${h.skills[sk]}`, 'relic', obj);
    ui.toast(en ? `Witch Hut taught [${skDisp}] Lv.${h.skills[sk]} for free!${witchExtra}` : `隐士小屋赐教：免费习得【${sDef.name}】Lv.${h.skills[sk]}！${witchExtra}`, 'good');
  } else if (lk === 'obelisk') {
    if (obj.data.visited) { ui.toast(en ? `Obelisk already studied (${state.obelisksVisited}/${state.obeliskTotal})` : `此方尖碑已参悟（进度 ${state.obelisksVisited}/${state.obeliskTotal}）`, ''); return; }
    obj.data.visited = true;
    world.markLandmarkVisited(obj);
    state.obelisksVisited = (state.obelisksVisited || 0) + 1;
    sfx('level');
    world?.spawnCelebrationBurst?.(obj.x, obj.y, null, 'arcane');
    world?.boostHeroTrail?.(3.2);
    if (state.obelisksVisited >= state.obeliskTotal && !state.grailFound) {
      const site = world.spawnGrailSite();
      addChronicle('参悟全部远古方尖碑，圣杯位置显圣于岛心！');
      playRichSfx('grail');
      worldFloater(en ? '✦ Grail Site Revealed!' : '✦ 圣杯坐标已显圣!', 'holy', obj);
      ui.toast(en ? '★ All 3 Obelisks deciphered! The golden Grail Pillar has appeared at the island center!' : '★ 三座方尖碑全部参悟！传说圣杯的金色光柱已在岛屿中央现身！', 'good');
      if (site) {
        const sw = world.tileWorld(site.x, site.y);
        camFreeGoal.set(sw.x, 0, sw.z);
        cameraFree = true;
        glideCameraTo(sw.x, sw.z, 18, 14);
      }
    } else {
      worldFloater(en ? `🗿 Grail Clues ${state.obelisksVisited}/${state.obeliskTotal}` : `🗿 圣杯线索 ${state.obelisksVisited}/${state.obeliskTotal}`, 'gold', obj);
      ui.toast(en ? `Studied Ancient Obelisk! (Grail Clues ${state.obelisksVisited}/${state.obeliskTotal})` : `参悟了远古方尖碑！（圣杯线索 ${state.obelisksVisited}/${state.obeliskTotal}）`, 'good');
    }
  } else if (lk === 'grail_site') {
    world.removeObject(obj);
    state.grailFound = true;
    addChronicle('掘出传说圣杯！');
    playRichSfx('grail');
    world.spawnHeroBurst(0xfde047);
    world?.spawnCelebrationBurst?.(obj.x, obj.y, 0xfde047, 'gold');
    world?.boostHeroTrail?.(3.2);
    worldFloater(en ? '👑 Holy Grail Unearthed!' : '👑 掘出传说圣杯!', 'holy', obj);
    unlockAchievement('grail_hunter');
    ui.toast(en ? '★ Holy Grail unearthed! Open Castle -> Town Hall to build the [Grail Shrine] for free!' : '★ 掘出传说圣杯！打开城堡「城镇建设」免费修建【圣杯神殿】获得终极帝国加成！', 'good');
  } else if (lk === 'mercenary_camp') {
    ui.openMercenaryCamp(obj, state, () => { refreshUI(); saveGame(); });
    return;
  } else if (lk === 'university') {
    obj.data.visitedHeroes = obj.data.visitedHeroes || [];
    if (obj.data.visitedHeroes.includes(h.id)) {
      ui.toast(en ? 'This hero has already graduated from the Magic University (send another hero!)' : '此英雄已在帝国魔法学院完成深造（可派遣其他副英雄前来求学）', '');
      return;
    }
    ui.openUniversity(obj, state, (sk, fee) => {
      const enU = getLang() === 'en';
      const def = SKILLS[sk];
      if (!def || state.res.gold < fee) return false;
      const cur = h.skills[sk] || 0;
      if (cur >= def.max) return false;
      state.res.gold = Math.max(0, state.res.gold - fee);
      h.skills[sk] = Math.min(def.max, cur + 1);
      if (sk === 'logistics') {
        world.hero.moveMax += 2; world.hero.movePoints += 2;
        if (h.skills[sk] >= 2) world.forestCost = 1.3;
      }
      if (sk === 'wisdom') {
        h.mpMax += 4; h.mp += 4;
        if (h.skills[sk] >= 3) {
          for (const sp of ['frost', 'blind']) if (!state.unlockedSpells.includes(sp)) state.unlockedSpells.push(sp);
        }
      }
      obj.data.visitedHeroes.push(h.id);
      playRichSfx('grail');
      world.spawnHeroBurst(0x60a5fa);
      const skDisp = skillName(sk, def.name);
      worldFloater(enU ? `✦ ${skDisp} Lv.${h.skills[sk]}` : `✦ 习得 ${def.name} Lv.${h.skills[sk]}`, 'mana', obj);
      ui.toast(enU ? `University Graduation: Learned [${skDisp}] Lv.${h.skills[sk]}!` : `帝国魔法学院毕业：习得【${def.name}】Lv.${h.skills[sk]}！`, 'good');
      addChronicle(`${(h.name || '英雄').split(' · ')[0]} 于帝国魔法学院进修【${def.name}】Lv.${h.skills[sk]}`);
      refreshUI();
      saveGame();
      return true;
    });
    return;
  } else if (lk === 'portal_a' || lk === 'portal_b') {
    const destKind = lk === 'portal_a' ? 'portal_b' : 'portal_a';
    const dest = world.teleportHeroToLandmark(destKind);
    if (dest) {
      cameraFree = false;
      const w = world.tileWorld(dest.x, dest.y);
      glideCameraTo(w.x, w.z, 17, 13);
      playRichSfx('grail');
      world.spawnHeroBurst(0xc084fc);
      worldFloater(en ? '✦ Astral Blink' : '✦ 星界瞬移', 'mana', dest);
      ui.toast(en
        ? `Stepped through [${landmarkName(lk, LANDMARKS[lk].name)}] to [${landmarkName(destKind, LANDMARKS[destKind].name)}]!`
        : `穿越【${LANDMARKS[lk].name}】，瞬间传送至【${LANDMARKS[destKind].name}】！`, 'good');
      unlockAchievement('portal_walker');
    } else {
      ui.toast(en ? 'The linked Astral Portal did not respond' : '另一端星界传送门未响应', 'warn');
    }
  } else if (lk === 'vault') {
    if (obj.data.cleared) { ui.toast(en ? 'All treasures in this Lost Vault have already been claimed' : '远古失落宝库中的珍宝已被你全部取走', ''); return; }
    ui.openVaultConfirm(() => {
      const sc = DIFF.monsterScale || 1;
      const vaultEnc = {
        kind: 'monster', x: obj.x, y: obj.y,
        data: {
          name: '远古宝库守护军团',
          isVault: true,
          vaultObj: obj,
          reward: 2500,
          stacks: [
            { type: 'ghost', count: Math.max(5, Math.round(8 * sc)) },
            { type: 'skeleton', count: Math.max(14, Math.round(22 * sc)) },
            { type: 'orc', count: Math.max(6, Math.round(10 * sc)) },
          ],
        },
      };
      startBattle(vaultEnc);
    });
    return;
  } else if (lk === 'dragon_utopia') {
    if (obj.data.cleared) { ui.toast(en ? 'All elder dragon treasures in Dragon Utopia have already been claimed' : '上古龙之圣殿中的龙族重宝已被你收入囊中', ''); return; }
    playRichSfx('utopia_roar');
    ui.openDragonUtopiaConfirm(() => {
      const sc = DIFF.monsterScale || 1;
      const utopiaEnc = {
        kind: 'monster', x: obj.x, y: obj.y,
        data: {
          name: '上古龙之圣殿 · 守殿龙群',
          isUtopia: true,
          utopiaObj: obj,
          theme: 'dragon',
          reward: 5000,
          stacks: [
            { type: 'dragon', count: sc >= 1.2 ? 2 : 1 },
            { type: 'griffin2', count: Math.max(3, Math.round(4 * sc)) },
            { type: 'ghost', count: Math.max(5, Math.round(7 * sc)) },
          ],
        },
      };
      startBattle(utopiaEnc);
    });
    return;
  } else if (lk === 'mana_vortex') {
    if (obj.data.lastWeek === curWeek) {
      ui.toast(en ? 'Mana Vortex energy is depleted this week — refills next Monday!' : '星界魔力漩涡本周灵力已竭，将于下周一破晓重新汇聚！', '');
      return;
    }
    const targetMp = h.mpMax * 2;
    if (h.mp >= targetMp) {
      ui.toast(en ? `Hero Mana is already at 2× Overcharge (${h.mp}/${h.mpMax})!` : `英雄魔力已处于双倍超载巅峰 (${h.mp}/${h.mpMax})！`, '');
      return;
    }
    obj.data.lastWeek = curWeek;
    h.mp = targetMp;
    playRichSfx('dimension_door');
    world.spawnHeroBurst(0xa855f7);
    world?.spawnCelebrationBurst?.(obj.x, obj.y, null, 'arcane');
    world?.boostHeroTrail?.(3.2);
    worldFloater(en ? `🌀 2× Mana (${h.mp}/${h.mpMax})` : `🌀 双倍魔力超载 (${h.mp}/${h.mpMax})`, 'mana', obj);
    ui.toast(en ? `🌀 Mana Vortex surged your Mana to 2× Overcharge (${h.mp}/${h.mpMax})!` : `🌀 沐浴【星界魔力漩涡】！当前魔力飙升至双倍超载 (${h.mp}/${h.mpMax})，次日不会衰减！`, 'good');
    addChronicle(`引动【星界魔力漩涡】获得双倍魔力超载 (${h.mp} MP)`);
    unlockAchievement('mana_overlord');
    refreshUI();
    saveGame();
    return;
  } else if (lk === 'lighthouse') {
    if (obj.data.visited) {
      ui.toast(en ? 'The Starlight Lighthouse already burns bright over all sea lanes!' : '星辰灯塔已在王国光辉下熊熊燃烧，持续照耀全岛航道！', '');
      return;
    }
    obj.data.visited = true;
    world.markLandmarkVisited(obj);
    world.revealRadius(obj.x, obj.y, 10);
    for (const ph of (world.playerHeroes || [world.hero])) {
      ph.moveMax += 1;
      ph.movePoints += 2;
    }
    playRichSfx('grail');
    world.spawnHeroBurst(0xfef08a);
    worldFloater(en ? '🗼 Lighthouse Lit · Max Move +1' : '🗼 星辰灯塔点亮 · 全英雄移上限+1', 'gold', obj);
    ui.toast(en ? '🗼 Lit the Coastal Lighthouse! Cleared 10-tile fog, +1 permanent Max Move & +2 today for all heroes!' : '🗼 点亮海岸【星辰灯塔】！驱散 10 格海岸迷雾，全英雄永久移动力上限 +1、今日 +2！', 'good');
    addChronicle(`点亮海岸奇观【星辰灯塔】，全英雄永久行军上限 +1`);
    unlockAchievement('lighthouse_keeper');
    refreshUI();
    saveGame();
    return;
  } else if (lk === 'rally_flag') {
    obj.data.usedDays = obj.data.usedDays || {};
    const alreadyToday = obj.data.usedDays[h.id] === state.day;
    h.rallyBuff = true;
    unlockAchievement('rally_commander');
    if (!alreadyToday) {
      obj.data.usedDays[h.id] = state.day;
      world.hero.movePoints += 3;
      playRichSfx('horn');
      world.spawnHeroBurst(0xf87171);
      worldFloater(en ? '🚩 Rally · Move+3 · Morale/Luck+12%' : '🚩 战旗誓师 · 移+3 · 士气/幸运+12%', 'gold', obj);
      ui.toast(en ? '🚩 Rallied at the Banner Shrine! +3 Move today, +12% Morale & Luck next battle!' : '🚩 誓师【战旗集会坛】！今日移动力 +3，下场战斗全军士气 +12%、幸运 +12%！', 'good');
    } else {
      ui.toast(en ? '🚩 Rally Buff active: +12% Morale & Luck next battle (+3 Move refreshes tomorrow)' : '🚩 战旗誓师状态已就绪：下场战斗全军士气 +12%、幸运 +12%（明日可再获 +3 移动力）', 'good');
    }
    refreshUI();
    saveGame();
    return;
  } else if (lk === 'library') {
    obj.data.visitedHeroes = obj.data.visitedHeroes || [];
    if (obj.data.visitedHeroes.includes(h.id)) {
      ui.toast(en ? 'This hero already studied at the Library (send another Lv.4+ hero!)' : '此英雄已于启蒙图书馆研读过上古典籍（可派遣其他 Lv.4+ 副英雄前来）', '');
      return;
    }
    if ((h.level || 1) < 4) {
      ui.toast(en ? `Library of Enlightenment requires Hero Lv.4+ (current Lv.${h.level || 1})!` : `启蒙图书馆藏有深奥古籍，需英雄达到 Lv.4 方可研读（当前 Lv.${h.level || 1}）！`, 'warn');
      return;
    }
    obj.data.visitedHeroes.push(h.id);
    h.atk += 2;
    h.def += 2;
    h.mpMax += 4;
    h.mp += 4;
    world.hero.moveMax += 2;
    world.hero.movePoints += 2;
    if (obj.data.visitedHeroes.length >= (state.heroes?.length || 1)) {
      obj.data.visited = true;
      world.markLandmarkVisited(obj);
    }
    playRichSfx('grail');
    world.spawnHeroBurst(0x60a5fa);
    world?.spawnCelebrationBurst?.(obj.x, obj.y, null, 'arcane');
    world?.boostHeroTrail?.(3.2);
    worldFloater(en ? '📖 All Stats +2 · MP+4 · Move+2' : '📖 启蒙全属性 +2 · 魔+4 · 移+2', 'mana', obj);
    const hShort = (h.name || '英雄').split(' · ')[0];
    ui.toast(en
      ? `📖 ${heroShortName(h)} studied at the Library of Enlightenment! Permanent ATK+2, DEF+2, Max MP+4, Move+2!`
      : `📖 ${hShort} 研读【启蒙图书馆】上古典籍！永久 攻+2、防+2、魔力上限+4、每日移动力+2！`, 'good');
    addChronicle(`${hShort} 参悟【启蒙图书馆】，全属性获得史诗飞跃！`);
    refreshUI();
    saveGame();
    return;
  } else if (lk === 'seer_hut') {
    if (obj.data.claimed) { ui.toast(en ? 'The Seer has already bestowed their relic — may the stars guide you!' : '先知已将秘宝相赠，愿星辰指引你的帝国！', ''); return; }
    obj.data.accepted = true;
    refreshUI();
    ui.openSeerHut(obj, state, () => {
      const enS = getLang() === 'en';
      obj.data.claimed = true;
      obj.data.visited = true;
      world.markLandmarkVisited(obj);
      const qk = obj.data.questKind || 'slay_foes';
      let msg = '';
      let msgEn = '';
      if (qk === 'slay_foes') {
        state.res.gold += 1800;
        const tp = state.barracksUpgraded ? 'pikeman2' : 'pikeman';
        const ex = h.army.find(a => a.type === tp);
        if (ex) ex.count += 12;
        else if (h.army.length < 7) h.army.push({ type: tp, count: 12 });
        else {
          state.garrison = state.garrison || [];
          const gEx = state.garrison.find(g => g.type === tp);
          if (gEx) gEx.count += 12; else state.garrison.push({ type: tp, count: 12 });
        }
        msg = `完成先知战功委托：获得 1800 金币与 ${UNITS[tp].name} ×12！`;
        msgEn = `Seer's Bounty complete: +1,800 Gold & ${unitName(tp, UNITS[tp].name)} ×12!`;
      } else if (qk === 'level_hero') {
        const owned = getKingdomOwnedArtifacts(state);
        const pool = Object.keys(ARTIFACTS_FULL).filter(k => !owned.has(k) && (ARTIFACTS_FULL[k].rarity === 'rare' || ARTIFACTS_FULL[k].rarity === 'epic'));
        const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : 'ring_haste';
        applyArtifactEffect(h, world.hero, pick);
        playUiSfx('equip');
        const lt = grantHeroXp(h, 500);
        if (lt) offerSkillChoices();
        msg = `完成先知历练委托：获赠传奇宝物【${ARTIFACTS_FULL[pick]?.name || pick}】与 +500 经验！`;
        msgEn = `Seer's Trial complete: Granted [${artifactName(pick, ARTIFACTS_FULL[pick]?.name || pick)}] & +500 XP!`;
      } else {
        state.res.gold += 1500; state.res.wood += 12; state.res.ore += 12;
        msg = '完成先知矿脉委托：获得 1500 金币、木材 +12、矿石 +12！';
        msgEn = "Seer's Tribute complete: +1,500 Gold, +12 Wood & +12 Ore!";
      }
      playUiSfx('seer_claim');
      playRichSfx('grail');
      world.spawnHeroBurst(0x34d399);
      worldFloater(enS ? '★ Seer Quest Complete!' : '★ 先知委托达成!', 'relic', obj);
      addChronicle(msg);
      ui.toast(`★ ${enS ? msgEn : msg}`, 'good');
      refreshUI();
      saveGame();
    });
    return;
  } else if (lk && lk.startsWith('dwelling_')) {
    ui.openDwelling(obj, state, () => { refreshUI(); saveGame(); });
    return;
  }
  refreshUI();
  saveGame();
}

/** 将大地图对象/格坐标解析为带高度偏移的 3D 世界坐标（兼容 tileToWorld / tileCenter / tileWorld） */
function getWorldTilePos3D(target = null, yOffset = 2.15) {
  if (target) {
    if (target.isVector3) return new THREE.Vector3(target.x, target.y + yOffset, target.z);
    if (Number.isFinite(target.x) && Number.isFinite(target.y) && !Number.isFinite(target.z)) {
      const tw = world.tileToWorld?.(target.x, target.y)
        || world.tileCenter?.(target.x, target.y)
        || (world.inBounds?.(target.x, target.y) ? world.tileWorld?.(target.x, target.y) : null);
      if (tw && Number.isFinite(tw.x) && Number.isFinite(tw.z)) {
        return new THREE.Vector3(tw.x, (Number.isFinite(tw.y) ? tw.y : 0) + yOffset, tw.z);
      }
    }
    if (target.mesh?.position) {
      return new THREE.Vector3(target.mesh.position.x, target.mesh.position.y + yOffset, target.mesh.position.z);
    }
    if (Number.isFinite(target.x) && Number.isFinite(target.z)) {
      return new THREE.Vector3(target.x, (Number.isFinite(target.y) ? target.y : 0) + yOffset, target.z);
    }
  }
  if (world.heroMesh?.position) {
    return new THREE.Vector3(world.heroMesh.position.x, world.heroMesh.position.y + yOffset, world.heroMesh.position.z);
  }
  return null;
}

function worldFloater(text, style = 'gold', target = null) {
  if (state.mode !== 'map' || !text) return null;
  const pos = getWorldTilePos3D(target, 2.2);
  if (!pos) return null;
  return ui.worldFloaterAt(pos, camera, localizeRuntimeText(text), style);
}

/** 计算军队综合战力（供大地图悬停威胁度评估） */
function armyPower(stacks = []) {
  let p = 0;
  for (const s of stacks) {
    const u = UNITS[s.type];
    if (!u) continue;
    const per = u.hp * 0.65 + (u.dmg[0] + u.dmg[1]) * 1.9 + u.atk * 2.2 + u.def * 1.6;
    p += s.count * per * (u.shots ? 1.25 : 1) * (u.fly ? 1.15 : 1);
  }
  return p;
}

// ---------- Phase 10: 敌军分档调度 / 协同 / 公平增援 / 意图预测（仅经典无词条第 4 天起启用） ----------
const _enemySpawnStandby = new Set();

const ENEMY_AI_TUNING = Object.freeze({
  easy: Object.freeze({ minChaseRatio: 1.15, spawnStandbyDays: 1, minSpawnDist: 6 }),
  normal: Object.freeze({ minChaseRatio: 0.90, spawnStandbyDays: 1, minSpawnDist: 4 }),
  hard: Object.freeze({ minChaseRatio: 0.70, spawnStandbyDays: 0, minSpawnDist: 3 }),
});

function getEnemyAiTuning(diffKey = getDifficultyKey()) {
  return ENEMY_AI_TUNING[diffKey] || ENEMY_AI_TUNING.normal;
}

function isEnemyAiV2Active(st = state) {
  return !!(
    st?.scenario === 'classic' &&
    !st.campaignChapter &&
    !st.arena?.active &&
    !st.skirmish &&
    !(st.mutators?.length) &&
    (Number(st.day) || 0) >= 4
  );
}

function chebyshevDist(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

function getAllPlayerHeroTiles(w = world) {
  const out = [];
  const seen = new Set();
  const pushHero = (h) => {
    if (!h || !Number.isFinite(h.x) || !Number.isFinite(h.y)) return;
    const k = `${h.x},${h.y}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ x: h.x, y: h.y });
  };
  if (w?.hero) pushHero(w.hero);
  if (Array.isArray(w?.playerHeroes)) {
    for (const ph of w.playerHeroes) pushHero(ph);
  }
  return out;
}

function canEnemyEngageInTurn(eh, hx, hy, w = world, stepsPerDay = DIFF.enemyStepsPerDay) {
  if (!eh || !w || !Number.isFinite(hx) || !Number.isFinite(hy)) return false;
  if (chebyshevDist(eh.x, eh.y, hx, hy) <= 1) return true;
  if (typeof w.findPath !== 'function') return false;
  const enemyPass = (x, y) => (x === hx && y === hy) || (typeof w.enemyPassable === 'function' ? w.enemyPassable(eh, x, y) : true);
  const path = w.findPath(eh.x, eh.y, hx, hy, enemyPass);
  if (!path || !Array.isArray(path.steps) || !path.steps.length) return false;
  const steps = path.steps.slice(0, Math.max(0, Number(stepsPerDay) || 0));
  let cx = eh.x, cy = eh.y;
  for (const st of steps) {
    if (st.x === hx && st.y === hy) break;
    if (typeof w.enemyPassable === 'function' && !w.enemyPassable(eh, st.x, st.y)) break;
    cx = st.x;
    cy = st.y;
  }
  return chebyshevDist(cx, cy, hx, hy) <= 1;
}

function evaluateEnemyHeroDecision(eh, ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  const diff = ctx?.diff ?? DIFF;
  const diffKey = ctx?.diffKey ?? getDifficultyKey();
  const standbySet = ctx?.standbySet ?? _enemySpawnStandby;
  const tuning = getEnemyAiTuning(diffKey);
  if (!eh || !w?.hero || !Number.isFinite(w.hero.x) || !Number.isFinite(w.hero.y)) {
    return {
      eh, action: 'patrol', ratio: 0, dist: Infinity,
      isAdjacent: false, castleThreatened: false, inChaseRange: false,
      meetsRatio: false, canEngage: false,
    };
  }
  const hx = w.hero.x, hy = w.hero.y;
  const ratio = armyPower(eh.data?.stacks || []) / Math.max(1, armyPower(st?.hero?.army || []));
  const dist = chebyshevDist(eh.x, eh.y, hx, hy);
  const isAdjacent = dist <= 1;
  const castleThreatened = [...(w.objects?.values?.() || [])].some(
    o => o.kind === 'enemyCastle' && chebyshevDist(o.x, o.y, hx, hy) <= 8
  );
  const inChaseRange = dist <= diff.enemyChaseRange;
  const meetsRatio = ratio >= tuning.minChaseRatio;
  const canEngage = canEnemyEngageInTurn(eh, hx, hy, w, diff.enemyStepsPerDay);
  const inStandby = !!standbySet?.has?.(eh);
  let action;
  // Newly spawned reinforcements wait 1 turn on easy/normal, unless already adjacent
  // or the player has entered within 8 tiles of an enemy castle (defense override).
  if (inStandby && !isAdjacent && !castleThreatened) {
    action = 'standby_spawn';
  } else if (inChaseRange) {
    action = (isAdjacent || castleThreatened || meetsRatio) ? 'chase' : 'hold';
  } else if (castleThreatened) {
    action = 'defend_castle';
  } else {
    action = 'patrol';
  }
  return { eh, action, ratio, dist, isAdjacent, castleThreatened, inChaseRange, meetsRatio, canEngage };
}

function planEnemyTurnActions(ctx = null) {
  const w = ctx?.world ?? world;
  const diffKey = ctx?.diffKey ?? getDifficultyKey();
  const heroes = Array.isArray(w?.enemyHeroes) ? [...w.enemyHeroes] : [];
  const decisions = heroes.map((eh, origIdx) => ({
    ...evaluateEnemyHeroDecision(eh, ctx),
    origIdx,
  }));
  if (diffKey === 'normal' || diffKey === 'hard') {
    const engagePriority = (d) => {
      if (!d.canEngage || d.action === 'standby_spawn' || d.action === 'hold') return 0;
      if (d.meetsRatio && (d.action === 'chase' || d.action === 'defend_castle')) return 2;
      if (d.action === 'chase' || d.action === 'defend_castle') return 1;
      return 0;
    };
    decisions.sort((a, b) => {
      const dp = engagePriority(b) - engagePriority(a);
      if (dp !== 0) return dp;
      if (b.ratio !== a.ratio) return b.ratio - a.ratio;
      if (a.dist !== b.dist) return a.dist - b.dist;
      return a.origIdx - b.origIdx;
    });
  }
  return decisions;
}

async function runScheduledEnemyTurn(ctx = null) {
  const w = ctx?.world ?? world;
  const standbySet = ctx?.standbySet ?? _enemySpawnStandby;
  if (!w) {
    standbySet?.clear?.();
    return;
  }
  const standbySnapshot = standbySet ? [...standbySet] : [];
  w.enemyTurn = true;
  try {
    const planned = planEnemyTurnActions(ctx);
    for (const d of planned) {
      if (w.battlePending) break;
      if (d.action === 'standby_spawn' || d.action === 'hold') continue;
      if (typeof w.moveEnemyHero === 'function') await w.moveEnemyHero(d.eh);
      if (w.battlePending) break;
    }
  } finally {
    if (w) w.enemyTurn = false;
    if (typeof standbySet?.delete === 'function') {
      for (const eh of standbySnapshot) standbySet.delete(eh);
    } else {
      standbySet?.clear?.();
    }
  }
}

function findFairEnemySpawnTile(castle, ctx = null) {
  if (!castle) return null;
  const w = ctx?.world ?? world;
  if (!w) return null;
  const diffKey = ctx?.diffKey ?? getDifficultyKey();
  const tuning = getEnemyAiTuning(diffKey);
  const minDist = tuning.minSpawnDist;
  const playerTiles = getAllPlayerHeroTiles(w);
  const occupiedEnemies = new Set(
    (Array.isArray(w.enemyHeroes) ? w.enemyHeroes : [])
      .filter(eh => eh && Number.isFinite(eh.x) && Number.isFinite(eh.y))
      .map(eh => `${eh.x},${eh.y}`)
  );
  const candidates = [];
  for (let dx = -2; dx <= 2; dx++) {
    for (let dy = -2; dy <= 2; dy++) {
      const x = castle.x + dx;
      const y = castle.y + dy;
      if (typeof w.inBounds === 'function' && !w.inBounds(x, y)) continue;
      const tileType = w.type?.[x]?.[y];
      if (tileType !== 'grass' && tileType !== 'forest') continue;
      const k = `${x},${y}`;
      if (w.objects?.has?.(k)) continue;
      if (occupiedEnemies.has(k)) continue;
      if (playerTiles.some(pt => pt.x === x && pt.y === y)) continue;
      if (playerTiles.some(pt => chebyshevDist(x, y, pt.x, pt.y) < minDist)) continue;
      candidates.push({ x, y });
    }
  }
  if (!candidates.length) return null;
  if (typeof ctx?.pickFn === 'function') return ctx.pickFn(candidates);
  return candidates[Math.floor(Math.random() * candidates.length)];
}

function getEnemyHeroIntent(eh, ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  if (!isEnemyAiV2Active(st) || !eh || eh.kind !== 'enemyHero') return null;
  if (w?.visible && !w.visible[eh.x]?.[eh.y]) return null;
  const d = evaluateEnemyHeroDecision(eh, ctx);
  const en = (ctx?.lang ?? getLang()) === 'en';
  if ((d.action === 'chase' || d.action === 'defend_castle') && d.canEngage) {
    return {
      state: 'engage',
      ratio: d.ratio,
      dist: d.dist,
      canEngage: true,
      text: i18nT('enemy.intent.engage', en ? '⚔ Can Engage Next Turn' : '⚔ 下回合可接战'),
    };
  }
  if (d.action === 'hold') {
    return {
      state: 'hold',
      ratio: d.ratio,
      dist: d.dist,
      canEngage: d.canEngage,
      text: i18nT('enemy.intent.hold', en ? '🛡 Holding Attack' : '🛡 暂缓进攻'),
    };
  }
  return null;
}

function selectBorderAlertThreat(ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  if (!isEnemyAiV2Active(st) || !w) return null;
  const heroes = Array.isArray(w.enemyHeroes) ? w.enemyHeroes : [];
  let best = null;
  for (const eh of heroes) {
    if (!eh || eh.kind !== 'enemyHero') continue;
    if (!w.visible?.[eh.x]?.[eh.y]) continue;
    const d = evaluateEnemyHeroDecision(eh, ctx);
    const intent = getEnemyHeroIntent(eh, ctx);
    const dHero = w.hero ? Math.hypot(eh.x - w.hero.x, eh.y - w.hero.y) : Infinity;
    const dCast = w.castlePos ? Math.hypot(eh.x - w.castlePos.x, eh.y - w.castlePos.y) : 99;
    let tier = 0;
    let kind = null;
    let mineKind = null;
    let mineLabel = null;
    if (intent?.state === 'engage') {
      tier = 2;
      kind = 'engage';
    } else {
      const fc = typeof getEnemyHeroForecast === 'function' ? getEnemyHeroForecast(eh, ctx) : null;
      if (fc?.state === 'raid_mine') {
        tier = 1.5;
        kind = 'raid_mine';
        mineKind = fc.mineKind;
        mineLabel = fc.mineName;
      } else if (d.action !== 'hold' && (dHero <= 7 || dCast <= 7)) {
        tier = 1;
        kind = 'approach';
      }
    }
    if (tier === 0) continue;
    const cand = kind === 'raid_mine'
      ? { eh, tier, kind, mineKind, mineName: mineLabel, ratio: d.ratio, dist: d.dist }
      : { eh, tier, kind, ratio: d.ratio, dist: d.dist };
    if (
      !best ||
      cand.tier > best.tier ||
      (cand.tier === best.tier && cand.ratio > best.ratio) ||
      (cand.tier === best.tier && cand.ratio === best.ratio && cand.dist < best.dist)
    ) {
      best = cand;
    }
  }
  return best;
}

function isTileExploredIn(w, x, y) {
  return !!(w?.explored?.[x]?.[y]);
}

function isEnemyHeroVisibleLive(eh, w = world) {
  return !!(eh && eh.kind === 'enemyHero' && w?.objects?.get?.(`${eh.x},${eh.y}`) === eh && w?.visible?.[eh.x]?.[eh.y] === true);
}

function isEnemyForecastGated(st) {
  return !!(st?.arena?.active || st?.skirmish || (st?.scenario === 'classic' && !st.campaignChapter && !(st.mutators?.length) && (Number(st.day) || 1) < 4));
}

function getEnemyCommanderStats(day = state.day, diff = DIFF) {
  const d = Math.max(1, Number(day) || 1);
  return {
    atk: 1 + Math.floor(d / (diff?.enemyHeroAtkRate || 8)),
    def: 1 + Math.floor(d / (diff?.enemyHeroDefRate || 10)),
    mp: 8 + d,
    canCast: true,
  };
}

function traceEnemyPathToAdjacent(eh, tx, ty, w, stepsPerDay, passOverride = null) {
  if (!eh || !Number.isFinite(eh.x) || !Number.isFinite(eh.y) || !Number.isFinite(tx) || !Number.isFinite(ty)) {
    return { reachable: false, stepsNeed: null, etaTurns: null, nextTurnSteps: [] };
  }
  if (chebyshevDist(eh.x, eh.y, tx, ty) <= 1) {
    return { reachable: true, stepsNeed: 0, etaTurns: 1, nextTurnSteps: [] };
  }
  if (!w || typeof w.findPath !== 'function') {
    return { reachable: false, stepsNeed: null, etaTurns: null, nextTurnSteps: [] };
  }
  const passFn = (x, y) => (x === tx && y === ty) || (passOverride
    ? passOverride(x, y)
    : (typeof w.enemyPassable === 'function' ? w.enemyPassable(eh, x, y) : true));
  const path = w.findPath(eh.x, eh.y, tx, ty, passFn);
  if (!path?.steps?.length) {
    return { reachable: false, stepsNeed: null, etaTurns: null, nextTurnSteps: [] };
  }
  const validSteps = [];
  for (let i = 0; i < path.steps.length; i++) {
    const st = path.steps[i];
    if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.y)) break;
    if (st.x === tx && st.y === ty) break;
    const ok = passOverride
      ? passOverride(st.x, st.y)
      : (typeof w.enemyPassable === 'function' ? w.enemyPassable(eh, st.x, st.y) : true);
    if (!ok) break;
    validSteps.push(st);
  }
  const adjIdx = validSteps.findIndex(s => chebyshevDist(s.x, s.y, tx, ty) <= 1);
  if (adjIdx < 0) {
    return { reachable: false, stepsNeed: null, etaTurns: null, nextTurnSteps: [] };
  }
  const stepsNeed = adjIdx + 1;
  const maxSteps = Math.max(1, Number(stepsPerDay) || 8);
  const etaTurns = Math.max(1, Math.ceil(stepsNeed / maxSteps));
  const nextTurnSteps = validSteps.slice(0, Math.min(maxSteps, stepsNeed)).map(s => ({ x: s.x, y: s.y }));
  return { reachable: true, stepsNeed, etaTurns, nextTurnSteps };
}

function getEnemyHeroForecast(eh, ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  const diff = ctx?.diff ?? DIFF;
  const diffKey = ctx?.diffKey ?? getDifficultyKey();
  const standbySet = ctx?.standbySet ?? (typeof _enemySpawnStandby !== 'undefined' ? _enemySpawnStandby : null);
  const stepsPerDay = Math.max(1, Number(diff.enemyStepsPerDay) || 8);
  const en = (ctx?.lang ?? getLang()) === 'en';
  if (!eh || eh.kind !== 'enemyHero' || isEnemyForecastGated(st) || !isEnemyHeroVisibleLive(eh, w) || !w?.hero || !Number.isFinite(w.hero.x) || !Number.isFinite(w.hero.y)) {
    return null;
  }
  const v2 = isEnemyAiV2Active(st);
  const tuning = getEnemyAiTuning(diffKey);
  const hx = w.hero.x;
  const hy = w.hero.y;
  const ratio = armyPower(eh.data?.stacks || []) / Math.max(1, armyPower(st?.hero?.army || []));
  const dist = chebyshevDist(eh.x, eh.y, hx, hy);
  const isAdjacent = dist <= 1;
  const threatenedCastle = [...(w.objects?.values?.() || [])].find(
    o => o && o.kind === 'enemyCastle' && isTileExploredIn(w, o.x, o.y) && chebyshevDist(o.x, o.y, hx, hy) <= 8
  ) || null;
  const castleThreatened = !!threatenedCastle;
  const inChaseRange = dist <= diff.enemyChaseRange;
  const meetsRatio = ratio >= tuning.minChaseRatio;
  const inStandby = v2 && !!standbySet?.has?.(eh);
  const nearMine = [...(w.objects?.values?.() || [])].find(
    o => o && o.kind === 'mine' && o.data?.owned && isTileExploredIn(w, o.x, o.y) && chebyshevDist(o.x, o.y, eh.x, eh.y) <= 6
  ) || null;

  let fState = 'patrol';
  let etaTurns = null;
  let stepsNeed = null;
  let nextTurnSteps = [];
  let target = null;
  let mineKind = null;
  let mLabel = null;
  let castleName = null;

  if (inStandby && !isAdjacent && !castleThreatened) {
    fState = 'standby';
  } else if (inChaseRange) {
    if (v2 && !isAdjacent && !castleThreatened && !meetsRatio) {
      fState = 'hold';
    } else {
      const tr = traceEnemyPathToAdjacent(eh, hx, hy, w, stepsPerDay);
      if (tr.reachable && tr.etaTurns === 1) {
        fState = 'engage';
        etaTurns = 1;
        stepsNeed = tr.stepsNeed;
        nextTurnSteps = tr.nextTurnSteps;
        target = { x: hx, y: hy };
      } else if (tr.reachable && castleThreatened && v2 && (!meetsRatio || inStandby)) {
        fState = 'defend';
        etaTurns = tr.etaTurns;
        stepsNeed = tr.stepsNeed;
        nextTurnSteps = tr.nextTurnSteps;
        target = { x: hx, y: hy };
        castleName = threatenedCastle?.data?.name || null;
      } else if (tr.reachable) {
        fState = 'chase';
        etaTurns = tr.etaTurns;
        stepsNeed = tr.stepsNeed;
        nextTurnSteps = tr.nextTurnSteps;
        target = { x: hx, y: hy };
      } else {
        fState = 'patrol';
      }
    }
  } else if (castleThreatened) {
    const tr = traceEnemyPathToAdjacent(eh, hx, hy, w, stepsPerDay);
    if (tr.reachable && tr.etaTurns === 1) {
      fState = 'engage';
      etaTurns = 1;
      stepsNeed = tr.stepsNeed;
      nextTurnSteps = tr.nextTurnSteps;
      target = { x: hx, y: hy };
    } else if (tr.reachable) {
      fState = 'defend';
      etaTurns = tr.etaTurns;
      stepsNeed = tr.stepsNeed;
      nextTurnSteps = tr.nextTurnSteps;
      target = { x: hx, y: hy };
      castleName = threatenedCastle?.data?.name || null;
    } else {
      fState = 'patrol';
    }
  } else if (nearMine) {
    const tr = traceEnemyPathToAdjacent(eh, nearMine.x, nearMine.y, w, stepsPerDay);
    if (tr.reachable) {
      fState = 'raid_mine';
      etaTurns = tr.etaTurns;
      stepsNeed = tr.stepsNeed;
      nextTurnSteps = tr.nextTurnSteps;
      mineKind = nearMine.data.mine;
      const rawM = MINES[mineKind]?.name || (en ? 'Mine' : '矿场');
      mLabel = typeof mineName === 'function' ? mineName(mineKind, rawM) : rawM;
      target = { x: nearMine.x, y: nearMine.y };
    } else {
      fState = 'patrol';
    }
  } else {
    fState = 'patrol';
  }

  const commanderStats = getEnemyCommanderStats(st.day, diff);
  let text;
  if (fState === 'engage') {
    text = i18nT('enemy.intent.engage', en ? '⚔ Can Engage Next Turn' : '⚔ 下回合可接战');
  } else if (fState === 'hold') {
    text = i18nT('enemy.intent.hold', en ? '🛡 Holding Attack' : '🛡 暂缓进攻');
  } else if (fState === 'chase') {
    text = i18nT('enemy.intent.chase', en ? '⚔ Chasing · ETA {n} turns' : '⚔ 追击中 · 约 {n} 回合接战')
      .replace('{n}', String(etaTurns ?? 2));
  } else if (fState === 'defend') {
    text = i18nT('enemy.intent.defend', en ? '🛡 Returning to Fort · ETA {n}t' : '🛡 回防要塞 · 约 {n} 回合')
      .replace('{n}', String(etaTurns ?? 1));
  } else if (fState === 'raid_mine') {
    text = etaTurns === 1
      ? i18nT('enemy.intent.raid1', en ? '⛏ Raiding [{mine}] next turn' : '⛏ 下回合劫掠【{mine}】')
          .replace('{mine}', mLabel || (en ? 'Mine' : '矿场'))
      : i18nT('enemy.intent.raidN', en ? '⛏ Raiding [{mine}] · ETA {n}t' : '⛏ 劫掠【{mine}】· 约 {n} 回合')
          .replace('{mine}', mLabel || (en ? 'Mine' : '矿场'))
          .replace('{n}', String(etaTurns));
  } else if (fState === 'standby') {
    text = i18nT('enemy.intent.standby', en ? '⏳ New Garrison Standby (1t)' : '⏳ 新援待命（下回合解除）');
  } else {
    text = i18nT('enemy.intent.patrol', en ? '🧭 Patrolling' : '🧭 巡逻游荡');
  }

  return {
    state: fState,
    cssCls: fState === 'raid_mine' ? 'raid' : fState,
    etaTurns,
    stepsNeed,
    ratio,
    dist,
    canEngage: fState === 'engage',
    nextTurnSteps,
    target,
    mineKind,
    mineName: mLabel,
    castleName,
    commanderStats,
    text,
  };
}

function resolveTodayLandingTile(targetTile, hoverPath, previewSteps, movePoints, heroTile = world?.hero) {
  if (!targetTile || !hoverPath) return null;
  if (hoverPath.days === 1) return { x: targetTile.x, y: targetTile.y };
  const mp = Number(movePoints) || 0;
  const steps = Array.isArray(previewSteps) ? previewSteps : [];
  let acc = 0;
  let last = null;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (!st || !Number.isFinite(st.x) || !Number.isFinite(st.y)) break;
    const sc = (Number.isFinite(st.cost) && st.cost > 0)
      ? st.cost
      : (typeof world?.tileCost === 'function' ? world.tileCost(st.x, st.y) : 1);
    if (acc + sc > mp + 0.001) break;
    acc += sc;
    last = { x: st.x, y: st.y };
  }
  if (last) return last;
  return (heroTile && Number.isFinite(heroTile.x) && Number.isFinite(heroTile.y))
    ? { x: heroTile.x, y: heroTile.y }
    : null;
}

function evaluateTileEnemyExposure(tx, ty, ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  const diff = ctx?.diff ?? DIFF;
  const diffKey = ctx?.diffKey ?? getDifficultyKey();
  const standbySet = ctx?.standbySet ?? (typeof _enemySpawnStandby !== 'undefined' ? _enemySpawnStandby : null);
  if (!w || isEnemyForecastGated(st) || !Number.isFinite(tx) || !Number.isFinite(ty)) return null;
  const stepsPerDay = Math.max(1, Number(diff.enemyStepsPerDay) || 8);
  const v2 = isEnemyAiV2Active(st);
  const tuning = getEnemyAiTuning(diffKey);
  const exploredCastleThreat = [...(w.objects?.values?.() || [])].some(
    o => o && o.kind === 'enemyCastle' && isTileExploredIn(w, o.x, o.y) && chebyshevDist(o.x, o.y, tx, ty) <= 8
  );
  const heroes = Array.isArray(w.enemyHeroes) ? w.enemyHeroes : [];
  const myPow = Math.max(1, armyPower(st?.hero?.army || []));
  let best = null;
  for (const eh of heroes) {
    if (!isEnemyHeroVisibleLive(eh, w)) continue;
    const dist = chebyshevDist(eh.x, eh.y, tx, ty);
    if (dist > stepsPerDay + 1) continue;
    const isAdjacent = dist <= 1;
    const inChaseRange = dist <= diff.enemyChaseRange;
    if (!inChaseRange && !exploredCastleThreat) continue;
    const ratio = armyPower(eh.data?.stacks || []) / myPow;
    const inStandby = v2 && !!standbySet?.has?.(eh);
    if (inStandby && !isAdjacent && !exploredCastleThreat) continue;
    if (v2 && !isAdjacent && !exploredCastleThreat && ratio < tuning.minChaseRatio) continue;
    const passOverride = (x, y) => {
      if (w.hero && x === w.hero.x && y === w.hero.y) {
        if (typeof w.inBounds === 'function' && !w.inBounds(x, y)) return false;
        const tt = w.type?.[x]?.[y];
        if (tt === 'water' || tt === 'mountain') return false;
        const o = w.objects?.get?.(`${x},${y}`);
        if (o && o !== eh) return false;
        if (Array.isArray(w.playerHeroes) && w.playerHeroes.some(ph => ph && ph !== w.hero && ph.x === x && ph.y === y)) return false;
        return true;
      }
      return typeof w.enemyPassable === 'function' ? w.enemyPassable(eh, x, y) : true;
    };
    const tr = traceEnemyPathToAdjacent(eh, tx, ty, w, stepsPerDay, passOverride);
    if (!tr.reachable || tr.etaTurns !== 1) continue;
    const cand = {
      eh,
      state: 'engage',
      name: eh.data?.name || '暗影领主',
      ratio,
      dist,
      stepsNeed: tr.stepsNeed,
      wakesStandby: inStandby,
      wakesDefense: exploredCastleThreat && (!inChaseRange || inStandby || (v2 && ratio < tuning.minChaseRatio)),
    };
    if (!best || cand.ratio > best.ratio || (cand.ratio === best.ratio && cand.dist < best.dist)) {
      best = cand;
    }
  }
  return best;
}

function getEnemyCastleSchedule(castleObj, ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  const diff = ctx?.diff ?? DIFF;
  if (!castleObj || castleObj.kind !== 'enemyCastle' || st?.arena?.active || st?.skirmish || !isTileExploredIn(w, castleObj.x, castleObj.y)) {
    return null;
  }
  const day = Math.max(1, Number(st?.day) || 1);
  const interval = Math.max(1, Number(diff?.enemyReinforceInterval) || 5);
  const nextSpawnDay = (Math.floor(day / interval) + 1) * interval;
  const daysUntilSpawn = nextSpawnDay - day;
  const prevSpawnDay = Math.max(0, nextSpawnDay - interval);
  const r = diff.enemyArmyDayRate;
  const nextStacks = [
    { type: 'skeleton', count: 8 + Math.floor(nextSpawnDay * r.skeleton) },
    { type: 'orc', count: 5 + Math.floor(nextSpawnDay * r.orc) },
    { type: 'wolf', count: 6 + Math.floor(nextSpawnDay * r.wolf) },
  ];
  if (nextSpawnDay >= diff.enemyGhostDay) {
    nextStacks.push({ type: 'ghost', count: 3 + Math.floor(nextSpawnDay / 5) });
  }
  if (nextSpawnDay >= diff.enemyDragonDay) {
    nextStacks.push({ type: 'dragon', count: 1 });
  }
  const nextPower = Math.round(armyPower(nextStacks));
  const tierUnlock = (prevSpawnDay < diff.enemyDragonDay && nextSpawnDay >= diff.enemyDragonDay)
    ? 'dragon'
    : ((prevSpawnDay < diff.enemyGhostDay && nextSpawnDay >= diff.enemyGhostDay) ? 'ghost' : null);
  let visibleEnemyCount = 0;
  for (const eh of (w?.enemyHeroes || [])) {
    if (isEnemyHeroVisibleLive(eh, w)) visibleEnemyCount++;
  }
  const maxHeroes = Math.max(1, Number(diff.enemyMaxHeroes) || 2);
  const visibleAtCap = visibleEnemyCount >= maxHeroes;
  return { nextSpawnDay, daysUntilSpawn, interval, nextStacks, nextPower, tierUnlock, visibleEnemyCount, maxHeroes, visibleAtCap };
}

function pickTopVisibleEnemyThreat(ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  const heroes = Array.isArray(w?.enemyHeroes) ? w.enemyHeroes : [];
  const hx = w?.hero?.x;
  const hy = w?.hero?.y;
  const myPow = Math.max(1, armyPower(st?.hero?.army || []));
  let best = null;
  for (const eh of heroes) {
    if (!isEnemyHeroVisibleLive(eh, w)) continue;
    const fc = typeof getEnemyHeroForecast === 'function' ? getEnemyHeroForecast(eh, ctx) : null;
    const ratio = fc ? fc.ratio : (armyPower(eh.data?.stacks || []) / myPow);
    const dist = fc ? fc.dist : (Number.isFinite(hx) && Number.isFinite(hy) ? chebyshevDist(eh.x, eh.y, hx, hy) : Infinity);
    let rank = 0;
    if (fc?.state === 'engage') rank = 6;
    else if (fc?.state === 'raid_mine') rank = fc.etaTurns === 1 ? 5 : 4;
    else if (fc?.state === 'chase' || fc?.state === 'defend') rank = 3;
    else if (fc?.state === 'standby') rank = 2;
    else if (fc?.state === 'hold') rank = 1;
    const eta = fc?.etaTurns ?? 99;
    const cand = { eh, forecast: fc, rank, ratio, dist, eta };
    if (
      !best
      || cand.rank > best.rank
      || (cand.rank === best.rank && cand.eta < best.eta)
      || (cand.rank === best.rank && cand.eta === best.eta && cand.ratio > best.ratio)
      || (cand.rank === best.rank && cand.eta === best.eta && cand.ratio === best.ratio && cand.dist < best.dist)
      || (cand.rank === best.rank && cand.eta === best.eta && cand.ratio === best.ratio && cand.dist === best.dist && (cand.eh.y - best.eh.y) < 0)
      || (cand.rank === best.rank && cand.eta === best.eta && cand.ratio === best.ratio && cand.dist === best.dist && cand.eh.y === best.eh.y && (cand.eh.x - best.eh.x) < 0)
    ) {
      best = cand;
    }
  }
  return best ? { eh: best.eh, forecast: best.forecast, rank: best.rank, ratio: best.ratio, dist: best.dist } : null;
}

/** 预测野怪下次成长的兵力、战力与威胁层级变化（只读，与 endTurn / map.growMonsters 严格一致） */
function getMonsterGrowthPreview(obj, st = state, diff = DIFF) {
  if (!obj || obj.kind !== 'monster') return null;
  const growStep = st?.mutators?.includes('dragon_fury') ? 2 : 3;
  const day = Math.max(1, Number(st?.day) || 1);
  const growsTomorrow = ((day + 1) % growStep === 0);
  const daysUntilGrowth = growStep - (day % growStep);
  const stacks = Array.isArray(obj.data?.stacks) ? obj.data.stacks : [];
  const hasBase = Array.isArray(obj.data?.baseCounts) && obj.data.baseCounts.length === stacks.length;
  const baseCounts = hasBase ? obj.data.baseCounts : stacks.map(s => Number(s.count) || 0);
  const curGrowCount = hasBase ? (Number(obj.data?.growCount) || 0) : 0;
  const nextGrowCount = curGrowCount + 1;
  const rate = Number(diff?.monsterGrowRate) || 0;
  const maxGrow = Number(diff?.monsterGrowMax) || 0;
  const curMult = 1 + Math.min(maxGrow, rate * curGrowCount);
  const nextMult = 1 + Math.min(maxGrow, rate * nextGrowCount);
  const nextStacks = stacks.map((s, i) => ({ ...s, count: Math.ceil((Number(baseCounts[i]) || 0) * nextMult) }));
  const todayCount = stacks.reduce((a, s) => a + (Number(s.count) || 0), 0);
  const nextCount = nextStacks.reduce((a, s) => a + (Number(s.count) || 0), 0);
  const deltaTroops = Math.max(0, nextCount - todayCount);
  const atCap = (rate * curGrowCount >= maxGrow - 1e-9) || (nextMult <= curMult + 1e-9);
  const todayPowerRaw = armyPower(stacks);
  const nextPowerRaw = armyPower(nextStacks);
  const myPow = Math.max(1, armyPower(st?.hero?.army || []));
  const threatTierOf = (r) => (r < 0.50 ? 0 : r < 0.92 ? 1 : r < 1.38 ? 2 : 3);
  const tierNow = threatTierOf(todayPowerRaw / myPow);
  const tierNext = threatTierOf(nextPowerRaw / myPow);
  const tierWorsens = tierNext > tierNow;
  const todayPower = Math.round(todayPowerRaw);
  const nextPower = Math.round(nextPowerRaw);
  const deltaPower = Math.max(0, nextPower - todayPower);
  const deltaPct = todayPower > 0 ? Math.round((deltaPower / todayPower) * 100) : 0;
  return {
    growStep, growsTomorrow, daysUntilGrowth, curGrowCount, nextGrowCount,
    atCap, todayCount, nextCount, deltaTroops,
    todayPower, nextPower, deltaPower, deltaPct,
    tierNow, tierNext, tierWorsens,
  };
}

/** 构造大地图悬停详尽战术提示 */
function buildMapHoverHtml(obj) {
  if (!obj) return '';
  const hoverPath = arguments.length > 1 ? arguments[1] : null;
  const en = getLang() === 'en';
  if (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle') {
    const myPow = Math.max(1, armyPower(state.hero.army));
    const foePow = armyPower(obj.data.stacks || []);
    const ratio = foePow / myPow;
    const [tierCls, tierKey, tierFallback] = ratio < 0.50
      ? ['tier-easy', 'threat.easy', '🟢 轻松碾压']
      : ratio < 0.92
        ? ['tier-even', 'threat.even', '🟡 旗鼓相当']
        : ratio < 1.38
          ? ['tier-hard', 'threat.hard', '🟠 劲敌警示']
          : ['tier-deadly', 'threat.deadly', '🔴 极度危险'];
    const badge = i18nT(tierKey, tierFallback);
    const ratioPct = Math.round(ratio * 100);
    const list = (obj.data.stacks || []).map(s => `${unitName(s.type, UNITS[s.type]?.name || s.type)} ×${s.count}`).join(' · ');
    const leadType = obj.data.stacks?.[0]?.type;
    const rawTitle = obj.data.name || (leadType ? (UNITS[leadType]?.name || leadType) : (en ? 'Enemy Force' : '敌军'));
    const title = en
      ? (obj.kind === 'enemyHero'
          ? enemyNameLabel(rawTitle, 'Shadow Lord')
          : obj.kind === 'enemyCastle'
            ? enemyNameLabel(rawTitle, 'Enemy Castle')
            : (obj.data.boss ? 'Black Dragon Lair' : battleTitleLabel(rawTitle, leadType ? unitName(leadType, leadType) : 'Enemy Force')))
      : rawTitle;
    const myShare = Math.max(8, Math.min(92, Math.round((myPow / (myPow + Math.max(1, foePow))) * 100)));
    const powBar = `<div class="tt-pow-wrap"><div class="tt-pow-meta"><span>${en ? 'Ally' : '我军战力'} <b>${Math.round(myPow)}</b></span><span class="tt-pow-ratio">${en ? 'Foe/Ally' : '敌/我'} ${ratioPct}%</span><span>${en ? 'Foe' : '敌军'} <b>${Math.round(foePow)}</b></span></div><div class="tt-pow-track"><div class="tt-pow-fill" style="width:${myShare}%"></div></div></div>`;
    let siegeCls = '';
    let siegeText = '';
    if (obj.kind === 'enemyCastle') {
      const rawMy = armyPower(state.hero.army);
      const myPowRaw = Number.isFinite(rawMy) && rawMy > 0 ? rawMy : 0;
      const siegeValid = Number.isFinite(foePow) && foePow > 0;
      const siegeReady = siegeValid && myPowRaw > 0 && (foePow / Math.max(1, myPowRaw)) < 0.92;
      const siegeGap = (!siegeValid || siegeReady)
        ? 0
        : (myPowRaw <= 0
            ? Math.max(1, Math.floor(foePow / 0.92) + 1)
            : Math.max(1, Math.floor(foePow / 0.92 - myPowRaw) + 1));
      siegeCls = siegeReady
        ? ' is-ready'
        : ((!siegeValid || myPowRaw <= 0 || (foePow / myPowRaw) >= 1.38) ? ' is-danger' : '');
      siegeText = !siegeValid
        ? i18nT('siege.verdict.deadly', en ? 'Reinforce First' : '建议先整军')
        : siegeReady
          ? i18nT('siege.hover.ready', en ? '⚔ Troop advantage · Watch the defense tower' : '⚔ 兵力已占优 · 留意守城箭塔')
          : i18nT('siege.hover.short', en ? '⚔ {n} power short of target · Tower & Moat' : '⚔ 距攻城参考线 {n} · 箭塔与护城河').replace('{n}', String(siegeGap));
    }
    const guardTip = obj.data.boss
      ? `<div class="tt-warn">${en ? '🔥 Boss Alert: Black Dragons are Magic Immune — use ranged volleys & Archangels!' : '🔥 首领预警：黑龙免疫伤害/控制法术，善用远程齐射与圣殿天使！'}</div>`
      : obj.kind === 'enemyCastle'
        ? `<div class="tt-warn tt-siege-line${siegeCls}">${siegeText}</div>`
        : obj.kind === 'monster'
          ? `<div class="tt-warn">${en ? '⚠ Stepping into any adjacent tile triggers interception (Right-click to Scout)' : '⚠ 踏入周围 8 格将触发拦截战斗（右键可快速侦察）'}</div>`
          : '';
    const gp = obj.kind === 'monster' ? getMonsterGrowthPreview(obj) : null;
    let growthHtml = '';
    if (gp && !gp.atCap && gp.deltaTroops > 0) {
      const cls = gp.growsTomorrow ? 'is-urgent' : 'is-upcoming';
      const baseTxt = gp.growsTomorrow
        ? i18nT('growth.tomorrow', en
            ? '🌙 Night Raid: Tomorrow +{n} troops (Power {now}→{next}, +{pct}%)'
            : '🌙 趁夜突袭：明日成长 +{n} 兵（战力 {now}→{next}，+{pct}%）')
        : i18nT('growth.upcoming', en
            ? '⏳ Grows in {days}d: +{n} troops (Power {now}→{next})'
            : '⏳ {days} 天后成长：+{n} 兵（战力 {now}→{next}）');
      const tierTxt = gp.tierWorsens
        ? i18nT('growth.tierUp', en ? ' · Tier Up' : ' · 威胁升级')
        : '';
      const rawTxt = baseTxt
        .replace('{n}', String(gp.deltaTroops))
        .replace('{now}', String(gp.todayPower))
        .replace('{next}', String(gp.nextPower))
        .replace('{pct}', String(gp.deltaPct))
        .replace('{days}', String(gp.daysUntilGrowth));
      const txt = ((en && gp.deltaTroops === 1) ? rawTxt.replace(/\+1 troops\b/g, '+1 troop') : rawTxt) + tierTxt;
      growthHtml = `<div class="tt-growth ${cls}">${txt}</div>`;
    }
    if (!growthHtml && obj.kind === 'enemyCastle' && typeof getEnemyCastleSchedule === 'function') {
      const cs = getEnemyCastleSchedule(obj);
      if (cs) {
        const cls = cs.visibleAtCap ? 'is-cap' : (cs.daysUntilSpawn === 1 ? 'is-urgent' : 'is-upcoming');
        let txt;
        if (cs.visibleAtCap) {
          txt = i18nT('enemy.castle.atCap', en
            ? '🛡 Enemy lords at cap ({vis}/{max}) · Hold spawn'
            : '🛡 在场敌将已满 ({vis}/{max}) · 暂缓派援')
            .replace('{vis}', String(cs.visibleEnemyCount))
            .replace('{max}', String(cs.maxHeroes));
        } else {
          const baseTxt = cs.daysUntilSpawn === 1
            ? i18nT('enemy.castle.tomorrow', en
                ? '⏳ Reinforces tomorrow (Day {day} · Est. Power {pow})'
                : '⏳ 明日破晓派援（第 {day} 天 · 预计战力 {pow}）')
            : i18nT('enemy.castle.inDays', en
                ? '⏳ Reinforces in {days}d (Day {day} · Est. Power {pow})'
                : '⏳ {days} 天后派援（第 {day} 天 · 预计战力 {pow}）');
          const unlockTxt = cs.tierUnlock === 'dragon'
            ? i18nT('enemy.castle.unlockDragon', en ? ' · Unlocks Black Dragon' : ' · 解锁黑龙')
            : cs.tierUnlock === 'ghost'
              ? i18nT('enemy.castle.unlockGhost', en ? ' · Unlocks Ghosts' : ' · 解锁幽灵')
              : '';
          txt = baseTxt
            .replace('{days}', String(cs.daysUntilSpawn))
            .replace('{day}', String(cs.nextSpawnDay))
            .replace('{pow}', String(cs.nextPower)) + unlockTxt;
        }
        growthHtml = `<div class="tt-growth ${cls}">${txt}</div>`;
      }
    }
    const isLegacyIntentArg = arguments.length > 2;
    let enemyIntentHtml = '';
    if (obj.kind === 'enemyHero') {
      if (isLegacyIntentArg) {
        const enemyIntent = arguments[2];
        const eiText = enemyIntent?.text || (enemyIntent?.state === 'engage'
          ? i18nT('enemy.intent.engage', en ? '⚔ Can Engage Next Turn' : '⚔ 下回合可接战')
          : enemyIntent?.state === 'hold'
            ? i18nT('enemy.intent.hold', en ? '🛡 Holding Attack' : '🛡 暂缓进攻')
            : '');
        if ((enemyIntent?.state === 'engage' || enemyIntent?.state === 'hold') && eiText) {
          enemyIntentHtml = `<div class="tt-enemy-intent is-${enemyIntent.state}">${eiText}</div>`;
        }
      } else if (typeof getEnemyHeroForecast === 'function') {
        const fc = getEnemyHeroForecast(obj);
        if (fc?.text) {
          enemyIntentHtml = `<div class="tt-enemy-intent is-${fc.cssCls}">${fc.text}</div>`;
        }
        const allowCmd = !!fc || (typeof isEnemyForecastGated === 'function' && !isEnemyForecastGated(state) && typeof isEnemyHeroVisibleLive === 'function' && isEnemyHeroVisibleLive(obj));
        if (allowCmd && typeof getEnemyCommanderStats === 'function') {
          const cs = fc?.commanderStats || getEnemyCommanderStats(state.day, DIFF);
          enemyIntentHtml += `<div class="tt-enemy-cmd">${i18nT('enemy.cmd.line', en ? 'Lord ATK {atk} DEF {def} · MP {mp} (Casts)' : '统帅 攻{atk} 防{def} · 魔{mp}（会施法）')
            .replace('{atk}', String(cs.atk))
            .replace('{def}', String(cs.def))
            .replace('{mp}', String(cs.mp))}</div>`;
        }
      } else if (typeof getEnemyHeroIntent === 'function') {
        const enemyIntent = getEnemyHeroIntent(obj);
        const eiText = enemyIntent?.text || (enemyIntent?.state === 'engage'
          ? i18nT('enemy.intent.engage', en ? '⚔ Can Engage Next Turn' : '⚔ 下回合可接战')
          : enemyIntent?.state === 'hold'
            ? i18nT('enemy.intent.hold', en ? '🛡 Holding Attack' : '🛡 暂缓进攻')
            : '');
        if ((enemyIntent?.state === 'engage' || enemyIntent?.state === 'hold') && eiText) {
          enemyIntentHtml = `<div class="tt-enemy-intent is-${enemyIntent.state}">${eiText}</div>`;
        }
      }
    }
    return `<div class="tt-head-row"><b>${title}</b><span class="tt-threat-badge ${tierCls}">${badge}</span></div>${powBar}` +
      `<span style="color:#d8c8a0">${list}</span><br>` +
      `<span style="color:#fbbf24">${en ? 'Loot: Gold' : '战利品：金币'} +${obj.data.reward || 0}</span>${growthHtml}${enemyIntentHtml}${guardTip}`;
  }
  if (obj.kind === 'mine') {
    const m = MINES[obj.data.mine];
    const mTitle = mineName(obj.data.mine, m.name);
    const inc = Object.entries(m.income).map(([k, v]) => en
      ? `${resName(k, k)} +${v}/day`
      : `${{ gold: '金币', wood: '木材', ore: '矿石' }[k]}+${v}/天`).join(' ');
    return `<b>${mTitle}</b><br>${en ? 'Yield: ' : '产出：'}${inc}<br>` +
      (obj.data.owned
        ? `<span class="tt-safe">${en ? '✔ Controlled by your Kingdom' : '✔ 已被我方占领'}</span>`
        : `<span class="tt-trait">${en ? 'Click to capture for daily income' : '点击占领以获得每日收益'}</span>`);
  }
  if (obj.kind === 'artifact') {
    const artKey = obj.data.art;
    const a = ARTIFACTS_FULL[artKey] || ARTIFACTS[artKey] || { name: en ? 'Relic' : '宝物', desc: '' };
    const aNm = artifactName(artKey, a.name);
    const aDesc = artifactDesc(artKey, a.desc);
    const setKey = a.set;
    const setDef = setKey && ARTIFACT_SETS[setKey];
    let setStr = '';
    if (setDef) {
      const need = setDef.need || 2;
      const setNm = typeof artifactSetName === 'function'
        ? artifactSetName(setKey, en ? setKey : setDef.name)
        : (en ? setKey : setDef.name);
      const eqSet = new Set(state?.hero?.artifacts || []);
      let eqCnt = 0;
      for (const ok of eqSet) {
        if (ARTIFACTS_FULL[ok]?.set === setKey) eqCnt++;
      }
      const hasSelf = eqSet.has(artKey);
      const otherOwned = new Set(state?.relicStash || []);
      if (Array.isArray(state?.heroes)) {
        for (const oh of state.heroes) {
          if (oh && oh !== state?.hero && Array.isArray(oh.artifacts)) {
            for (const ok of oh.artifacts) otherOwned.add(ok);
          }
        }
      }
      let hasOther = false;
      for (const ok of otherOwned) {
        if (ok !== artKey && !eqSet.has(ok) && ARTIFACTS_FULL[ok]?.set === setKey) {
          hasOther = true;
          break;
        }
      }
      if (eqCnt >= need) {
        setStr = `<div class="tt-safe">${en ? `✦ [${setNm}] (${eqCnt}/${need} Active)` : `✦ 【${setNm}】(${eqCnt}/${need} 已激活)`}</div>`;
      } else if (eqCnt === need - 1 && !hasSelf) {
        let brief = '';
        if (typeof artifactSetDesc === 'function') {
          const rawBrief = artifactSetDesc(setKey, en ? '' : setDef.desc);
          brief = String(rawBrief || '').replace(/^(?:集齐\s*\d+\s*件\s*[:：]\s*|\d+\s*pcs?\s*[:：]\s*)/i, '').trim();
        }
        const suffix = brief ? (en ? `: ${brief}` : `：${brief}`) : '';
        setStr = `<div class="tt-safe">${en ? `✦ Completes [${setNm}] (${need}/${need})${suffix}` : `✦ 拾取即激活【${setNm}】(${need}/${need})${suffix}`}</div>`;
      } else if (eqCnt === 0 && hasOther) {
        setStr = `<div class="tt-trait">${en ? `★ [${setNm}] (1/${need} in Stash/Ally · Press H)` : `★ 【${setNm}】(1/${need} 在行囊/副将 · 按 H 凑齐)`}</div>`;
      } else if (eqCnt >= 1 && hasSelf) {
        setStr = `<div class="tt-trait">${en ? `★ [${setNm}] (Equipped · ${eqCnt}/${need})` : `★ 【${setNm}】(已穿本件 · ${eqCnt}/${need})`}</div>`;
      } else {
        setStr = `<div class="tt-trait">${en ? `★ [${setNm}] (0/${need})` : `★ 【${setNm}】(0/${need})`}</div>`;
      }
    }
    return `<b>${aNm}</b><br>${aDesc}${setStr}`;
  }
  if (obj.kind === 'landmark') {
    const lk = obj.data.landmark;
    if (lk === 'grail_site') {
      return en
        ? `<b style="color:#fde047">★ Legendary Grail Site ★</b><br>Dig up the Grail and bring it home to construct the Grail Shrine!`
        : `<b style="color:#fde047">★ 传说圣杯埋藏点 ★</b><br>立即前往掘出圣杯并带回城堡修建圣杯神殿！`;
    }
    const def = LANDMARKS[lk] || { name: en ? 'Landmark' : '大陆奇观', desc: '' };
    const lmNm = landmarkName(lk, def.name);
    const lmDesc = landmarkDesc(lk, def.desc);
    const curWeek = Math.floor(((state.day || 1) - 1) / 7) + 1;
    let status = '';
    if (def.weeklyStock) status = `<div class="tt-safe">${en ? `Available to recruit: ${obj.data.stock || 0}` : `当前可招募：${obj.data.stock || 0} 名`}</div>`;
    else if (lk === 'vault') status = obj.data.cleared ? `<div style="color:var(--text-dim)">${en ? '✔ Vault cleared' : '✔ 已征服清空'}</div>` : `<div class="tt-warn">${en ? '⚔ Fierce guardians · Guaranteed Epic/Legendary Relic' : '⚔ 守卫强悍 · 必掉史诗/传说神器'}</div>`;
    else if (lk === 'dragon_utopia') status = obj.data.cleared ? `<div style="color:var(--text-dim)">${en ? '✔ Dragon Utopia conquered' : '✔ 已征服上古龙殿'}</div>` : `<div class="tt-warn">${en ? '🔥 Mythic Vault · 5,000 Gold + 2 Legendary Relics!' : '🔥 传说级秘境 · 5000 金币 + 双传奇神器！'}</div>`;
    else if (lk === 'seer_hut') status = obj.data.claimed ? `<div style="color:var(--text-dim)">${en ? '✔ Seer Quest completed' : '✔ 先知委托已完成'}</div>` : (obj.data.accepted ? `<div class="tt-safe">${en ? '📜 Quest active · Return when complete' : '📜 委托进行中 · 达标后回访领奖'}</div>` : `<div class="tt-trait">${en ? '✦ Click to accept Seer Bounty Quest' : '✦ 点击接取先知悬赏任务'}</div>`);
    else if (lk === 'library') {
      const done = (obj.data.visitedHeroes || []).includes(state.hero?.id);
      status = done
        ? `<div style="color:var(--text-dim)">${en ? '✔ Already studied by this hero' : '✔ 本英雄已研读古籍'}</div>`
        : ((state.hero?.level || 1) >= 4
            ? `<div class="tt-safe">${en ? '✨ Lv.4+ Ready · Permanent All-Stat Surge!' : '✨ 已达 Lv.4 · 可永久全属性飞跃！'}</div>`
            : `<div class="tt-warn">${en ? `📖 Requires Hero Lv.4+ (Current Lv.${state.hero?.level || 1})` : `📖 需 Lv.4 研读（当前 Lv.${state.hero?.level || 1}）`}</div>`);
    } else if (lk === 'rally_flag') {
      const doneToday = obj.data.usedDays?.[state.hero?.id] === state.day;
      status = doneToday
        ? `<div class="tt-safe">${en ? '✔ Rallied today (+12% Morale/Luck next battle)' : '✔ 今日已誓师（下战士气/幸运+12%）'}</div>`
        : `<div class="tt-safe">${en ? '🚩 Click to Rally: +3 Move today · +12% Morale/Luck next battle' : '🚩 点击誓师：今日移+3 · 下战士气/幸运+12%'}</div>`;
    } else if (lk === 'lighthouse') {
      status = obj.data.visited
        ? `<div class="tt-safe">${en ? '✔ Lit · +1 Permanent Max Move for all heroes' : '✔ 已点亮 · 全英雄永久移上限 +1'}</div>`
        : `<div class="tt-trait">${en ? '🗼 Click to light · +1 Permanent Max Move for all heroes' : '🗼 点击点亮海岸 · 全英雄永久移上限 +1'}</div>`;
    } else if (lk === 'mana_vortex') {
      status = obj.data.lastWeek === curWeek
        ? `<div style="color:var(--text-dim)">${en ? 'Depleted this week (Refills next Monday)' : '本周魔力已汲取（下周一刷新）'}</div>`
        : `<div class="tt-safe">${en ? '🌀 Available: Overcharge Mana to 2× Max MP!' : '🌀 本周可用：魔力超载至 2× 上限！'}</div>`;
    } else if (lk === 'windmill') {
      status = obj.data.lastWeek === curWeek
        ? `<div style="color:var(--text-dim)">${i18nT('map.weeklyUsed', en ? 'Used this week' : '本周已用')}</div>`
        : `<div class="tt-safe">${i18nT('map.windmillReady', en ? '✦ Available: +250g · +1 Wood · +1 Ore' : '✦ 本周可领：+250金 · +1木 · +1矿')}</div>`;
    } else if (lk === 'stables') {
      if (obj.data.lastWeek === curWeek) {
        status = `<div class="tt-stables-used">${i18nT('map.weeklyUsed', en ? 'Used this week' : '本周已用')}</div>`;
      } else if (hoverPath && !hoverPath.ambush) {
        if (hoverPath.days === 1) {
          const _r1 = (v) => Math.round(Number(v || 0) * 10) / 10;
          const _fm1 = (v) => { const r = _r1(v); return Number.isInteger(r) ? String(r) : r.toFixed(1); };
          const cost = _r1(hoverPath.cost);
          const net = _r1(4 - cost);
          if (net > 0.001) {
            const txt = i18nT('map.stablesNetGain', en ? 'Cost {cost} · Net +{net} Move today' : '耗{cost} · 今日净赚{net}移动力')
              .replace('{cost}', _fm1(cost))
              .replace('{net}', _fm1(net));
            status = `<div class="tt-stables-net is-gain">${txt}</div>`;
          } else if (Math.abs(net) <= 0.001) {
            const txt = i18nT('map.stablesNetEven', en ? 'Cost {cost} · Break-even Move today' : '耗{cost} · 今日移动持平')
              .replace('{cost}', _fm1(cost));
            status = `<div class="tt-stables-net is-even">${txt}</div>`;
          } else {
            const loss = _r1(Math.abs(net));
            const txt = i18nT('map.stablesNetLoss', en ? 'Cost {cost} · Net -{loss} Move today' : '耗{cost} · 今日净亏{loss}移动力')
              .replace('{cost}', _fm1(cost))
              .replace('{loss}', _fm1(loss));
            status = `<div class="tt-stables-net is-loss">${txt}</div>`;
          }
        } else {
          status = `<div class="tt-trait">${i18nT('map.stablesMultiDay', en ? 'Available this week (+4 Move on arrival day)' : '本周可用（抵达当日 +4 移动力）')}</div>`;
        }
      } else if (hoverPath && hoverPath.ambush) {
        status = '';
      } else {
        status = `<div class="tt-safe">${i18nT('map.stablesReady', en ? '✦ Available this week: +4 Move today' : '✦ 本周可用：今日移动力 +4')}</div>`;
      }
    } else if (obj.data.visited) status = `<div style="color:var(--text-dim)">${en ? 'Visited' : '已访问'}</div>`;
    return `<b>${lmNm}</b><br>${lmDesc}${status}`;
  }
  if (obj.kind === 'pickup') {
    if (obj.data.res === 'chest') {
      return en
        ? `<b>Ancient Treasure Chest</b><br>Choose: <b>+${obj.data.amount} Gold</b> or <b>+${Math.round(obj.data.amount * 0.25)} EXP</b>`
        : `<b>古代宝箱</b><br>拾取可任选：<b>+${obj.data.amount} 金币</b> 或 <b>+${Math.round(obj.data.amount * 0.25)} 经验</b>`;
    }
    const rn = en ? resName(obj.data.res, 'Resource') : ({ gold: '金币', wood: '木材', ore: '矿石' }[obj.data.res] || '资源');
    return en ? `<b>${rn} Pile</b><br>Collect +${obj.data.amount} ${rn}` : `<b>${rn}堆</b><br>拾取获得 +${obj.data.amount} ${rn}`;
  }
  if (obj.kind === 'castle') {
    return obj.data?.captured
      ? (en
          ? `<b>${enemyNameLabel(obj.data.name, 'Liberated Bastion')}</b><br><span class="tt-safe">✔ Liberated Fortress (+500 Gold/day tribute)</span><br>Click to recruit troops & manage garrison`
          : `<b>${obj.data.name || '光复要塞'}</b><br><span class="tt-safe">✔ 已收复前线城堡（每日进贡 +500 金）</span><br>点击可就地招募部队与驻防调兵`)
      : (en
          ? `<b>Royal Castle</b><br>Click or press <b>C</b> to recruit troops, construct buildings & manage garrison`
          : `<b>王国城堡</b><br>点击或按 <b>C</b> 进入招募部队、建造设施与驻防调兵`);
  }
  return '';
}

function syncContinueSaveButton(saved = null) {
  const bc = document.getElementById('btn-continue-save');
  if (!bc) return;
  const sv = saved || (typeof readSaveWithRecovery === 'function' ? readSaveWithRecovery({ writeBack: false }).save : readSave());
  const slots = typeof listSaveSlots === 'function' ? listSaveSlots() : [];
  if (!sv || validateSave(sv)) {
    bc.classList.add('hidden');
    if (bc.dataset) bc.dataset.won = '0';
    ui.setStartHasSave?.(false);
    ui.setStartSaveBrief?.(null);
    ui.syncStartSaveArchiveBtn?.(slots);
    return;
  }
  bc.classList.remove('hidden');
  ui.setStartHasSave?.(true);
  const bs = sv.state;
  const isWon = !!bs?.won;
  if (bc.dataset) bc.dataset.won = isWon ? '1' : '0';
  const isEn = getLang() === 'en';
  const useShort = !!document.getElementById('btn-start-recommended');
  const lbl = useShort
    ? i18nT('start.continueShort', isEn ? 'Continue' : '继续征程')
    : i18nT('start.continue', isEn ? 'Continue Campaign' : '继续上次征程');
  if (bs?.hero) {
    const day = bs.day || 1;
    const lv = bs.hero.level || 1;
    const scKey = bs.scenario || 'classic';
    const scName = i18nT('scen.' + scKey, SCENARIOS[scKey]?.name || (isEn ? 'Emerald Isle' : '翡翠龙岛'));
    const hShort = heroShortName(bs.hero);
    const metaTxt = isWon
      ? (isEn ? `👑 Cleared · Day ${day} · Lv.${lv}` : `👑 已通关 · 第${day}天 · Lv.${lv}`)
      : (isEn ? `Day ${day} · Lv.${lv}` : `第${day}天 · Lv.${lv}`);
    bc.title = isWon
      ? (isEn ? `Cleared ${hShort} Lv.${lv} · Day ${day} (${scName})` : `已通关 ${hShort} Lv.${lv} · 第 ${day} 天（${scName}）`)
      : (isEn ? `Resume ${hShort} Lv.${lv} · Day ${day} (${scName})` : `继续 ${hShort} Lv.${lv} · 第 ${day} 天（${scName}）`);
    bc.innerHTML = `<span class="save-resume-lbl">${lbl}</span><span class="save-meta-pill" data-day="${day}" data-lv="${lv}"${isWon ? ' data-won="1"' : ''}>${metaTxt}</span>`;
  } else {
    bc.textContent = lbl;
  }
  ui.setStartSaveBrief?.(sv);
  ui.syncStartSaveArchiveBtn?.(slots);
  if (isWon && (typeof _inboundSeedChallenge === 'undefined' || !_inboundSeedChallenge)) {
    if (typeof applySmartReplayPreselect === 'function') applySmartReplayPreselect(sv);
  }
}

function returnToTitleScreen() {
  _skillChoiceSessionActive = false;
  ui.resetTopbarResourceBaseline?.();
  setBattleReportHighlight(false);
  if (!state.arena?.active && !state.skirmish) saveGame();
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  state.arena = null;
  state.skirmish = null;
  preBattleSnapshot = null;
  togglePhotoMode(false, { silent: true });
  world.setDimensionDoorMode?.(false);
  ui.hideDimensionDoorBar();
  ui.hideWeekBanner?.();
  ui.hideRegionDiscovery?.();
  ui.setEnemyTurnBanner?.(false);
  world?.setWeekEventTint?.('default');
  ui.closeSpellMenu();
  ui.clearStackHoverPreview();
  ui.hideTooltip();
  ui.setUndoAvailable(false);
  clearTimeout(_campaignDecreeTimer);
  _campaignDecreeTimer = null;
  clearTownFade();
  _worldSessionGen++;
  cancelPointerTracking();
  if (ui.els?.toasts) ui.els.toasts.innerHTML = '';
  renderer.domElement.style.cursor = 'default';
  stopBgm();
  stopMapAmbience();
  stopCastleMusic();
  stopBattleMusic();
  disposeBattleSafe();
  if (minimap) { minimap.dispose?.(); minimap = null; }
  const mmWrap = document.getElementById('minimap');
  if (mmWrap) mmWrap.innerHTML = '';
  cancelMapCamGlide();
  keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.KeyQ = keys.KeyE = false;
  camOrbitVel = 0;
  state.mode = 'start';
  modelRefresher?.onReturnToMap?.();
  _day1DoubleHaulFired = false;
  state.buildQueue = [];
  state._day2InvestHandled = false;
  _cachedPrimaryAction = null;
  _sharedMidgameObjective = undefined;
  _paPreviewActive = false;
  _autoPingedPaTargets.clear();
  _enemySpawnStandby.clear();
  _bootPrebuiltShowcaseClean = false;
  invalidateUiMemo();
  syncMapSceneShadowPause();
  ui.setMode('start');
  ui.closeModal();
  const ss = document.getElementById('start-screen');
  if (ss) {
    ss.classList.remove('hidden');
    ss.scrollTop = 0;
  }
  _smartReplayPreselectApplied = false;
  syncContinueSaveButton();
  ui.renderStartPickers();
  ui.syncStartProgressTooltips();
  world.setShowcaseMode(true);
  controls.enabled = false;
}

// ---------- 地图事件 ----------
const world = new WorldMap(mapScene, {
  toast: (m, c) => ui.toast(m, c),
  // undoMove 回滚钩子：kind ∈ 'pickup' | 'mine' | 'artifact'，data 为对应 obj.data
  onUndoPickup(kind, data) {
    const d = takeGrant(kind, data);
    if (!d) return false; // 没发放过 / 已回滚过 —— 幂等空转
    if (kind === 'pickup') {
      const amt = Number(d.amount) || 0;
      if (d.res === 'gold' || d.res === 'chest') state.res.gold = Math.max(0, state.res.gold - amt);
      else if (d.res === 'wood') state.res.wood = Math.max(0, state.res.wood - amt);
      else state.res.ore = Math.max(0, state.res.ore - amt);
    } else if (kind === 'mine') {
      if (state.mines[d.mine] > 0) state.mines[d.mine]--;
      if (_day1DoubleHaulFired) {
        const { mine } = getDay1TargetObjects();
        if (!mine || !mine.data?.owned) _day1DoubleHaulFired = false;
      }
    } else if (kind === 'artifact') {
      revertArtifact(d.art);
    }
    refreshUI();
    return true;
  },
  onPickup(obj) {
    const d = obj.data;
    // 古代宝箱在正式游玩时弹出经典 H3「金币 vs 经验」二选一；冒烟模式下直接发金币保持无阻塞
    if (d.res === 'chest' && !SMOKE) {
      world.clearUndo();
      ui.setUndoAvailable(false);
      const goldAmt = d.amount;
      const xpAmt = Math.round(goldAmt * 0.25);
      const xpPreview = previewHeroXpGain(state.hero, xpAmt);
      const tomorrowGold = ui.computeDailyIncome?.(state)?.gold || 0;
      const recPick = getChestRecommendedPick(xpPreview, state.res?.gold || 0, tomorrowGold);
      if (recPick) xpPreview.recPick = recPick;
      world?.spawnPickupSparkle?.(obj.x, obj.y, 0xfbbf24);
      sfx('pickup');
      ui.openChestChoice(goldAmt, xpAmt, pick => {
        const enChest = getLang() === 'en';
        let shouldOfferSkills = false;
        if (pick === 'gold') {
          state.res.gold += goldAmt;
          playRichSfx('coin');
          worldFloater(enChest ? `+${goldAmt} Gold` : `+${goldAmt} 金币`, 'gold', obj);
          ui.toast(enChest ? `Treasure Chest: +${goldAmt} Gold` : `从宝箱获得金币 +${goldAmt}`, 'good');
        } else {
          const lvTxt = grantHeroXp(state.hero, xpAmt);
          sfx('level');
          worldFloater(enChest ? `+${xpAmt} XP` : `+${xpAmt} 经验`, 'xp', obj);
          ui.toast(enChest ? `Tome of War: +${xpAmt} XP${lvTxt}` : `研读宝箱兵书：经验 +${xpAmt}${lvTxt}`, 'good');
          shouldOfferSkills = true;
        }
        maybeTriggerDay1DoubleHaul();
        refreshUI();
        saveGame();
        if (shouldOfferSkills) offerSkillChoices();
      }, xpPreview);
      return;
    }
    const enPick = getLang() === 'en';
    const pickSparkCol = d.res === 'chest' ? 0xfbbf24 : d.res === 'gold' ? 0xfde047 : d.res === 'wood' ? 0x84cc16 : 0x94a3b8;
    world?.spawnPickupSparkle?.(obj.x, obj.y, pickSparkCol);
    if (d.res === 'gold' || d.res === 'chest') {
      state.res.gold += d.amount;
      if (d.res === 'chest') ui.toast(enPick ? `Collected +${d.amount} Gold` : `获得金币 +${d.amount}`, 'good');
      worldFloater(enPick ? `+${d.amount} Gold` : `+${d.amount} 金币`, 'gold', obj);
      playRichSfx('coin');
    } else if (d.res === 'wood') {
      state.res.wood += d.amount;
      worldFloater(enPick ? `+${d.amount} Wood` : `+${d.amount} 木材`, 'wood', obj);
      sfx('pickup');
    } else {
      state.res.ore += d.amount;
      worldFloater(enPick ? `+${d.amount} Ore` : `+${d.amount} 矿石`, 'ore', obj);
      sfx('pickup');
    }
    logGrant('pickup', d);
    refreshUI();
  },
  onMine(obj) {
    const en = getLang() === 'en';
    const m = MINES[obj.data.mine];
    const mDisp = mineName(obj.data.mine, m.name);
    state.mines[obj.data.mine]++;
    logGrant('mine', obj.data);
    const inc = Object.entries(m.income).map(([k, v]) => en
      ? `${{ gold: 'Gold', wood: 'Wood', ore: 'Ore' }[k]} +${v}/d`
      : `${{ gold: '金币', wood: '木材', ore: '矿石' }[k]}+${v}/天`).join(' ');
    const mineStyle = obj.data.mine === 'sawmill' ? 'wood' : (obj.data.mine === 'ore' ? 'ore' : 'gold');
    ui.toast(en ? `Captured ${mDisp} (${inc})` : `占领了${m.name}（${inc}）`, 'good');
    worldFloater(en ? `🚩 Captured ${mDisp} · ${inc}` : `🚩 占领${m.name} · ${inc}`, mineStyle, obj);
    if (state.mines.sawmill > 0 && state.mines.ore > 0 && state.mines.gold > 0) unlockAchievement('mine_baron');
    const triggeredDoubleHaul = maybeTriggerDay1DoubleHaul();
    sfx('pickup');
    refreshUI();
    if (triggeredDoubleHaul) saveGame();
    else scheduleAutoSave(120);
  },
  onCastle(obj) {
    const en = getLang() === 'en';
    if (obj?.data?.captured && state.hero) {
      if (state.hero.mp < state.hero.mpMax) state.hero.mp = state.hero.mpMax;
      ui.toast(en
        ? `🏰 Entered Liberated Bastion [${enemyNameLabel(obj.data.name, 'Liberated Bastion')}] · Royal supplies & full Mana restored!`
        : `🏰 进驻光复前线要塞【${obj.data.name || '光复要塞'}】· 已接通皇家补给并补满魔力！`, 'good');
      refreshUI();
    }
    openCastleModal();
  },
  onArtifact(obj) {
    const en = getLang() === 'en';
    const artKey = obj.data.art;
    const beforeSnap = {
      atk: state.hero?.atk || 0,
      def: state.hero?.def || 0,
      mpMax: state.hero?.mpMax || 0,
      moveMax: world.hero?.moveMax ?? state.hero?.moveMax ?? 0,
    };
    const res = applyArtifactEffect(state.hero, world.hero, artKey, false, { silentSetToast: true });
    const afterSnap = {
      atk: state.hero?.atk || 0,
      def: state.hero?.def || 0,
      mpMax: state.hero?.mpMax || 0,
      moveMax: world.hero?.moveMax ?? state.hero?.moveMax ?? 0,
    };
    const def = ARTIFACTS_FULL[artKey];
    const setCountAfter = def?.set
      ? new Set((state.hero?.artifacts || []).filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size
      : 0;
    const activatedSetKey = typeof res === 'string' ? res : null;
    const fb = formatArtifactPickupFeedback(artKey, beforeSnap, afterSnap, activatedSetKey, setCountAfter, en);
    logGrant('artifact', obj.data);
    world?.spawnPickupSparkle?.(obj.x, obj.y, 0x38bdf8);
    ui.toast(fb.toast, fb.toastTone || 'good');
    worldFloater(fb.floater, 'relic', obj);
    playUiSfx('equip');
    refreshUI();
  },
  onLandmark(obj) {
    handleLandmark(obj);
  },
  onEnemyRaidMine(eh, mineObj) {
    const en = getLang() === 'en';
    const mk = mineObj?.data?.mine;
    if (mk && state.mines[mk] > 0) state.mines[mk]--;
    const mName = mineName(mk, MINES[mk]?.name || '矿场');
    const ehNm = enemyNameLabel(eh.data?.name, 'Shadow Lord');
    sfx('lose');
    ui.toast(en ? `⚔ Alert! ${ehNm} raided your [${mName}]!` : `⚔ 警报！${eh.data?.name || '敌方英雄'} 劫掠了我方的【${MINES[mk]?.name || '矿场'}】！`, 'warn');
    addChronicle(`${eh.data?.name || '敌方英雄'} 突袭劫掠了我方【${MINES[mk]?.name || '矿场'}】`);
    refreshUI();
  },
  onHeroMeet(otherIdx) {
    if (state.mode !== 'map' || state.over || otherIdx === state.activeHeroIdx) return;
    sfx('select');
    ui.openHeroExchange(state, otherIdx, (action, srcH, dstH, artIdx) => {
      if (action === 'transferArtifact' && srcH && dstH && srcH.artifacts?.[artIdx]) {
        const ak = srcH.artifacts[artIdx];
        const srcW = world.playerHeroes[state.heroes.indexOf(srcH)];
        const dstW = world.playerHeroes[state.heroes.indexOf(dstH)];
        revertArtifact(ak, srcH, srcW);
        applyArtifactEffect(dstH, dstW, ak, true);
        playUiSfx('equip');
      }
      refreshUI();
      saveGame();
    });
  },
  onEncounter(obj) {
    if (obj?.kind === 'monster' && obj.data?.boss) {
      openBossFinalConfirm(obj, { isAdjacent: true });
      return;
    }
    if (obj?.kind === 'enemyCastle') {
      openSiegeDecision(obj, { isAdjacent: true });
      return;
    }
    // 经典 H3 外交机制：非 Boss 野怪在实力悬殊时有概率闻风丧胆，提议归顺或逃散（冒烟模式与推荐第二天兽人教学战跳过保持确定性）
    const skipDay2RecDiplomacy = isRecommendedDay2Context() && obj.x === REC_DAY2_COORDS.orc.x && obj.y === REC_DAY2_COORDS.orc.y;
    if (!SMOKE && !skipDay2RecDiplomacy && obj.kind === 'monster' && !obj.data.boss && !obj.data.diplomacyAsked) {
      obj.data.diplomacyAsked = true;
      const myPow = armyPower(state.hero.army);
      const foePow = Math.max(1, armyPower(obj.data.stacks || []));
      const leadLv = (state.hero.skills || {}).leadership || 0;
      const threshold = leadLv >= 2 ? 1.9 : (leadLv >= 1 ? 2.2 : 2.7);
      const chance = leadLv >= 2 ? 0.55 : (leadLv >= 1 ? 0.42 : 0.28);
      if (myPow >= foePow * threshold && Math.random() < chance) {
        const lead = obj.data.stacks?.[0];
        const canJoin = !!lead && (state.hero.army.some(a => a.type === lead.type) || state.hero.army.length < 7);
        let dipSettled = false;
        ui.openDiplomacyOffer(obj, canJoin, choice => {
          if (dipSettled) return;
          dipSettled = true;
          armEndTurnKeyGuard(420);
          if (choice === 'fight') { startBattle(obj); return; }
          const halfGold = Math.round((obj.data.reward || 0) * 0.5);
          state.res.gold += halfGold;
          const enDip = getLang() === 'en';
          if (choice === 'join' && lead) {
            const ex = state.hero.army.find(a => a.type === lead.type);
            if (ex) ex.count += lead.count;
            else if (state.hero.army.length < 7) state.hero.army.push({ type: lead.type, count: lead.count });
            else {
              state.garrison = state.garrison || [];
              const gEx = state.garrison.find(g => g.type === lead.type);
              if (gEx) gEx.count += lead.count; else state.garrison.push({ type: lead.type, count: lead.count });
            }
            playRichSfx('horn');
            const uZh = UNITS[lead.type]?.name || lead.type;
            const uEn = unitName(lead.type, uZh);
            ui.toast(enDip
              ? `Diplomacy Success! ${uEn} ×${lead.count} joined your army (+${halfGold} Gold)!`
              : `招安成功！${uZh} x${lead.count} 归顺麾下，另获金币 +${halfGold}`, 'good');
            addChronicle(enDip
              ? `Diplomacy: recruited ${uEn} ×${lead.count} (+${halfGold} Gold)`
              : `威震敌胆：招安 ${uZh} x${lead.count}（+${halfGold}金）`);
          } else {
            playRichSfx('coin');
            ui.toast(enDip
              ? `Outmatched foes fled! Collected +${halfGold} abandoned Gold`
              : `弱敌望风而逃，捡取遗落金币 +${halfGold}`, 'good');
            const foeLabel = lead
              ? (enDip ? `${unitName(lead.type, UNITS[lead.type]?.name || lead.type)} ×${lead.count}` : `${UNITS[lead.type]?.name || lead.type} x${lead.count}`)
              : (enDip ? 'Wandering foes' : '弱敌');
            addChronicle(enDip
              ? `Let flee: ${foeLabel} scattered (+${halfGold} Gold)`
              : `威震敌胆：放行${foeLabel}（+${halfGold}金）`);
          }
          world.removeObject(obj);
          refreshUI();
          saveGame();
        });
        return;
      }
    }
    startBattle(obj);
  },
  onArrive() { wakeActiveHeroIfSleeping(true); checkRegionDiscovery(); refreshUI(); if (world._undoState) ui.setUndoAvailable(true); },
});
// 英雄移动力镜像到 state.hero 方便 UI
bindHeroMoveGetters(state.hero, world.hero);

// Wave 27: 经典 HOMM3 英雄营地休整 / 唤醒同步（与 World Wave 39 暖琥珀 3D 营地灯环无缝联动）
function setHeroSleeping(idx, sleeping) {
  const hi = Number.isInteger(idx) ? idx : state.activeHeroIdx;
  const hr = state.heroes[hi];
  if (!hr) return false;
  const next = !!sleeping;
  hr._sleeping = next;
  hr.sleeping = next;
  const wh = world?.playerHeroes?.[hi];
  if (wh) { wh.sleeping = next; wh._sleeping = next; }
  if (hi === state.activeHeroIdx && world?.hero) {
    world.hero.sleeping = next;
    world.hero._sleeping = next;
  }
  return next;
}
function wakeActiveHeroIfSleeping(silent = false) {
  const hr = state.hero;
  if (!hr) return false;
  if (!(hr._sleeping || hr.sleeping || world?.hero?.sleeping || world?.hero?._sleeping)) return false;
  setHeroSleeping(state.activeHeroIdx, false);
  if (!silent) {
    playUiSfx('camp_chime');
    const en = getLang() === 'en';
    const nm = heroShortName(hr);
    ui.toast(en ? `☀ ${nm} awakened to march` : `☀ ${nm} 已结束休整启程行军`, '');
  }
  refreshUI();
  return true;
}
function toggleHeroSleep(idx = state.activeHeroIdx) {
  if (state.mode !== 'map' || state.over || world?.moving || world?.enemyTurn) return false;
  const hi = Number.isInteger(idx) ? idx : state.activeHeroIdx;
  const hr = state.heroes[hi];
  if (!hr) return false;
  const next = setHeroSleeping(hi, !(hr._sleeping || hr.sleeping));
  playUiSfx('camp_chime');
  const en = getLang() === 'en';
  const nm = heroShortName(hr);
  ui.toast(next
    ? (en ? `💤 ${nm} resting at camp (skipped by Tab/N, wakes on move or tomorrow)` : `💤 ${nm} 已在营地休整（Tab/N 自动跳过，移动或次日自动唤醒）`)
    : (en ? `☀ ${nm} awakened and ready for orders` : `☀ ${nm} 已结束休整恢复待命`), '');
  refreshUI();
  return next;
}
function cycleHeroSmartTab() {
  if (state.heroes.length <= 1) return false;
  // 优先切换下一位未休整且有剩余移动力的英雄；其次下一位未休整英雄；最后顺序兜底
  for (let off = 1; off < state.heroes.length; off++) {
    const ni = (state.activeHeroIdx + off) % state.heroes.length;
    const nh = state.heroes[ni];
    if (!(nh?._sleeping || nh?.sleeping) && (world.playerHeroes[ni]?.movePoints || 0) >= 1) {
      switchHero(ni);
      return true;
    }
  }
  for (let off = 1; off < state.heroes.length; off++) {
    const ni = (state.activeHeroIdx + off) % state.heroes.length;
    const nh = state.heroes[ni];
    if (!(nh?._sleeping || nh?.sleeping)) {
      switchHero(ni);
      return true;
    }
  }
  switchHero((state.activeHeroIdx + 1) % state.heroes.length);
  return true;
}
// 下达行军指令（点击大地图 / G 续行 / 直接调用 clickTile）时自动唤醒休整中的当前英雄
const _origWorldClickTile = world.clickTile.bind(world);
world.clickTile = (x, y) => {
  const isDifferentTile = !world.hero || (world.hero.x !== x || world.hero.y !== y);
  if (isDifferentTile && state.mode === 'map' && !state.over && !world.moving && !world.enemyTurn) {
    wakeActiveHeroIfSleeping();
  }
  return _origWorldClickTile(x, y);
};

// ---------- 存档（自动存档 + 3 个手动槽位） ----------
const SAVE_KEY = 'homm3d_save';
const SLOT_PREFIX = 'homm3d_slot_';
let _autoSaveTimer = null;
let _pendingSaveRecoveryNotice = null;
let _smartReplayPreselectApplied = false;
const _saveMetrics = { writes: 0, coalesced: 0, lastMs: 0, maxMs: 0 };
function formatRecoveryToast(type, day) {
  const en = getLang() === 'en';
  if (type === 'backup') {
    const d = Number(day) || 1;
    return i18nT('save.restoredBackup', en
      ? `🛡 Save corrupted — auto-restored last safe backup (Day ${d})`
      : `🛡 主存档异常，已自动恢复至上一安全存档（第 ${d} 天）`).replace(/\{day\}/g, String(d));
  }
  return i18nT('save.corruptedReset', en
    ? '⚠ Auto-save corrupted — safely reset (manual slots intact)'
    : '⚠ 自动存档已损坏，已安全重置（手动槽位不受影响）');
}
function shouldGuardOverwriteSave(sv) {
  return !!(
    sv?.state &&
    !sv.state.won &&
    ((Number(sv.state.day) || 1) >= 2 || (Number(sv.state.battlesWon) || 0) >= 1)
  );
}
function pickBackupSlot(slots = []) {
  const list = Array.isArray(slots) ? slots : [];
  for (let slot = 1; slot <= 3; slot++) {
    const entry = list.find(x => x?.slot === slot);
    if (!entry?.meta) return slot;
  }
  return 3;
}
function launchWithOverwriteGuard(launchFn, triggerEl = null) {
  if (startPending) return;
  const curSave = readSaveWithRecovery({ writeBack: false }).save;
  if (!shouldGuardOverwriteSave(curSave)) {
    launchFn();
    return;
  }
  const slots = listSaveSlots();
  const backupSlot = pickBackupSlot(slots);
  const isIronman = !!curSave.state?.mutators?.includes('ironman');
  ui.confirmOverwriteSave({
    save: curSave,
    backupSlot,
    isIronman,
    onBackupAndStart: () => {
      if (!isIronman) {
        const savedOk = safeWriteStorage(SLOT_PREFIX + backupSlot, JSON.stringify(curSave));
        if (!savedOk) {
          const en = typeof getLang === 'function' && getLang() === 'en';
          ui.toast?.(en
            ? `⚠ Storage full — backup to Slot ${backupSlot} failed; current save was kept`
            : `⚠ 存储空间不足，备份至槽位 ${backupSlot} 失败，已保留当前存档`, 'warn');
          return;
        }
        ui.syncStartSaveArchiveBtn?.(listSaveSlots());
      }
      launchFn();
    },
    onStartDirect: () => {
      launchFn();
    },
    onCancel: () => {
      triggerEl?.focus?.();
    },
  });
}
function computeNextReplayRecommendation(profile, currentRun = {}) {
  const SCEN_ORDER = ['classic', 'twin_crowns', 'ashen', 'skirmish'];
  const CLASS_ORDER = ['paladin', 'archmage', 'ranger', 'warlord'];
  const clearedScen = profile?.clearedScenarios || {};
  const clearedCls = profile?.clearedClasses || {};
  const doneScenCount = SCEN_ORDER.filter(id => !!clearedScen[id]).length;
  const nextUnclearedCls = CLASS_ORDER.find(c => !clearedCls[c]);
  const altDiffCls = CLASS_ORDER.find(c => c !== currentRun.heroClass) || CLASS_ORDER[0];
  if (doneScenCount < 4) {
    const nextScen = SCEN_ORDER.find(id => !clearedScen[id]);
    return {
      kind: 'scenario',
      scenario: nextScen,
      heroClass: nextUnclearedCls || altDiffCls,
      diff: currentRun.diff || 'normal',
      mutators: [],
      done: doneScenCount,
    };
  }
  if (!profile?.unlocked?.hard_victor && currentRun.diff !== 'hard') {
    return {
      kind: 'hard',
      scenario: currentRun.scenario || 'classic',
      heroClass: nextUnclearedCls || currentRun.heroClass || 'paladin',
      diff: 'hard',
      mutators: [],
      done: 4,
    };
  }
  return {
    kind: 'dragon_fury',
    scenario: currentRun.scenario || 'classic',
    heroClass: nextUnclearedCls || currentRun.heroClass || 'paladin',
    diff: 'hard',
    mutators: ['dragon_fury'],
    done: 4,
  };
}
function applySmartReplayPreselect(sv) {
  if (!sv?.state?.won || _inboundSeedChallenge || _smartReplayPreselectApplied) return false;
  const rec = computeNextReplayRecommendation(getProfile(), {
    diff: sv.diff || sv.state.diff || 'normal',
    scenario: sv.state.scenario || 'classic',
    heroClass: sv.state.hero?.classId || sv.state.heroClass || 'paladin',
    mutators: Array.isArray(sv.state.mutators) ? sv.state.mutators : [],
  });
  _smartReplayPreselectApplied = true;
  ui.applySmartVictoryPreselect?.(rec);
  return true;
}
function saveNeedsRepair(raw) {
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(raw) || !isObj(raw.state)) return true;
  if (raw.v !== 2) return true;
  if (raw.state.buildQueue == null) return true;
  const badStack = a => !isObj(a) || typeof a.type !== 'string' || !UNITS[a.type] || !Number.isFinite(a.count) || a.count <= 0;
  if (!isObj(raw.state.hero) || !Array.isArray(raw.state.hero.army) || raw.state.hero.army.some(badStack)) return true;
  if (Array.isArray(raw.state.heroes)) {
    if (raw.state.heroes.some(h => isObj(h) && Array.isArray(h.army) && h.army.some(badStack))) return true;
    if (raw.state.heroes.length > 0) {
      const idx = raw.state.activeHeroIdx;
      if (!Number.isInteger(idx) || idx < 0 || idx >= raw.state.heroes.length) return true;
      const act = raw.state.heroes[idx];
      if (isObj(act) && Array.isArray(act.army) && act.army.length < 1) return true;
    }
  } else if (raw.state.activeHeroIdx !== 0 && raw.state.activeHeroIdx != null) {
    return true;
  }
  return false;
}
function repairSaveV2(raw) {
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(raw)) return null;
  let out;
  try {
    out = JSON.parse(JSON.stringify(raw));
  } catch (e) {
    return null;
  }
  if (!isObj(out) || !isObj(out.state)) return null;
  if (out.v === undefined || out.v === null || out.v === 1) out.v = 2;
  if (out.state.buildQueue == null) out.state.buildQueue = [];
  const isValidStack = a => isObj(a) && typeof a.type === 'string' && !!UNITS[a.type] && Number.isFinite(a.count) && a.count > 0;
  if (!isObj(out.state.hero) || !Array.isArray(out.state.hero.army)) return null;
  out.state.hero.army = out.state.hero.army.filter(isValidStack);
  if (out.state.hero.army.length < 1) return null;
  if (Array.isArray(out.state.heroes) && out.state.heroes.length > 0) {
    for (let i = 0; i < out.state.heroes.length; i++) {
      if (isObj(out.state.heroes[i]) && Array.isArray(out.state.heroes[i].army)) {
        out.state.heroes[i].army = out.state.heroes[i].army.filter(isValidStack);
      }
    }
    const maxIdx = Math.max(0, out.state.heroes.length - 1);
    const rawIdx = Number(out.state.activeHeroIdx);
    out.state.activeHeroIdx = Number.isFinite(rawIdx) ? Math.max(0, Math.min(maxIdx, Math.floor(rawIdx))) : 0;
    const activeH = out.state.heroes[out.state.activeHeroIdx];
    if (isObj(activeH) && Array.isArray(activeH.army) && activeH.army.length < 1) {
      if (out.state.activeHeroIdx === 0 && out.state.hero.army.length >= 1) {
        activeH.army = out.state.hero.army.map(a => ({ ...a }));
      } else {
        return null;
      }
    }
  } else {
    out.state.activeHeroIdx = 0;
  }
  return validateSave(out) ? null : out;
}
function readSaveWithRecovery({ writeBack = true } = {}) {
  if (_autoSaveTimer !== null) {
    saveGame(SAVE_KEY);
  }
  let mainRaw = null;
  let bakRaw = null;
  try { mainRaw = localStorage.getItem(SAVE_KEY); } catch (e) { mainRaw = null; }
  try { bakRaw = localStorage.getItem(SAVE_KEY + '_bak'); } catch (e) { bakRaw = null; }
  const tryLoad = (rawStr) => {
    if (!rawStr) return { save: null, repaired: false };
    let parsed;
    try { parsed = JSON.parse(rawStr); } catch (e) { return { save: null, repaired: false }; }
    const bad = validateSave(parsed);
    const needsRepair = !!bad || (typeof saveNeedsRepair === 'function'
      ? saveNeedsRepair(parsed)
      : (parsed?.v !== 2 || parsed?.state?.buildQueue == null
        || (Array.isArray(parsed?.state?.hero?.army) && parsed.state.hero.army.some(a => !a || typeof a !== 'object' || Array.isArray(a) || !Number.isFinite(a.count) || a.count <= 0))
        || (Array.isArray(parsed?.state?.heroes) && (
          parsed.state.heroes.some(h => Array.isArray(h?.army) && h.army.some(a => !a || typeof a !== 'object' || Array.isArray(a) || !Number.isFinite(a.count) || a.count <= 0))
          || (parsed.state.heroes.length > 0 && (!Number.isInteger(parsed.state.activeHeroIdx) || parsed.state.activeHeroIdx < 0 || parsed.state.activeHeroIdx >= parsed.state.heroes.length))
        ))));
    if (!needsRepair) return { save: parsed, repaired: false };
    const repaired = repairSaveV2(parsed);
    if (repaired) return { save: repaired, repaired: true };
    return { save: null, repaired: false };
  };
  if (!mainRaw && !bakRaw) {
    return { save: null, source: 'none', corrupted: false, day: null };
  }
  const mainRes = tryLoad(mainRaw);
  if (mainRes.save) {
    if (mainRes.repaired && writeBack) {
      safeWriteStorage(SAVE_KEY, JSON.stringify(mainRes.save));
    }
    return {
      save: mainRes.save,
      source: 'main',
      repaired: !!mainRes.repaired,
      corrupted: false,
      day: mainRes.save.state?.day || 1,
    };
  }
  const bakRes = tryLoad(bakRaw);
  if (bakRes.save) {
    if (writeBack) {
      safeWriteStorage(SAVE_KEY, JSON.stringify(bakRes.save));
    }
    return {
      save: bakRes.save,
      source: 'backup',
      corrupted: true,
      day: bakRes.save.state?.day || 1,
    };
  }
  if (mainRaw) {
    try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    return { save: null, source: 'reset', corrupted: true, day: null };
  }
  return { save: null, source: 'none', corrupted: false, day: null };
}
function cancelPendingAutoSave() {
  if (_autoSaveTimer !== null) {
    clearTimeout(_autoSaveTimer);
    _autoSaveTimer = null;
  }
}
function readSave(keyName = SAVE_KEY) {
  // 若存在待刷盘的防抖自动存档，读取前立即同步落盘，保证 readSave() 永远拿到最新状态（100% E2E 兼容）
  if (keyName === SAVE_KEY && _autoSaveTimer !== null) {
    saveGame(SAVE_KEY);
  }
  try {
    const s = localStorage.getItem(keyName);
    return s ? JSON.parse(s) : null;
  } catch (e) { return null; }
}
function buildSavePayload() {
  const serHero = (h, idx = 0) => {
    const wh = world.playerHeroes?.[idx] || (idx === 0 ? world.hero : null);
    const qg = wh?.queuedGoal;
    const serQg = (qg && Number.isFinite(qg.x) && Number.isFinite(qg.y))
      ? {
          x: qg.x,
          y: qg.y,
          targetX: Number.isFinite(qg.targetX) ? qg.targetX : qg.x,
          targetY: Number.isFinite(qg.targetY) ? qg.targetY : qg.y,
        }
      : null;
    return {
      id: h.id || 'main', name: h.name || '王国英雄', classId: h.classId || 'paladin',
      formation: h.formation || 'balanced',
      level: h.level, xp: h.xp, atk: h.atk, def: h.def,
      mp: h.mp, mpMax: h.mpMax, army: h.army,
      skills: h.skills, skillPoints: h.skillPoints, artifacts: h.artifacts || [],
      personalSpecialty: h.personalSpecialty || null,
      goldDay: h.goldDay || 0,
      passive: h.passive ? { ...h.passive } : null,
      _sleeping: !!h._sleeping,
      rallyBuff: !!h.rallyBuff,
      _hasteDay: h._hasteDay || 0,
      _dimDoorDay: h._dimDoorDay || 0,
      queuedGoal: serQg,
    };
  };
  return {
    v: 2,
    savedAt: new Date().toLocaleString('zh-CN'),
    diff: getDifficultyKey(),
    world: world.serialize(),
    state: {
      scenario: state.scenario, heroClass: state.heroClass,
      campaignChapter: state.campaignChapter || null,
      mutators: state.mutators || [],
      day: state.day, res: state.res, mines: state.mines,
      hero: serHero(state.heroes[0] || state.hero, 0),
      heroes: state.heroes.map((h, i) => serHero(h, i)),
      activeHeroIdx: state.activeHeroIdx,
      buildings: state.buildings,
      warMachines: state.warMachines,
      garrison: state.garrison || [],
      relicStash: state.relicStash || [],
      weekEvent: state.weekEvent,
      obelisksVisited: state.obelisksVisited,
      obeliskTotal: state.obeliskTotal,
      grailFound: state.grailFound,
      landmarksVisited: state.landmarksVisited,
      unlockedSpells: state.unlockedSpells,
      chronicle: (state.chronicle || []).slice(-60),
      discoveredRegions: state.discoveredRegions || ['royal_heartland'],
      capturedCastles: state.capturedCastles || 0,
      battleHistory: (state.battleHistory || []).slice(0, 8),
      marketArtifacts: state.marketArtifacts || null,
      marketSold: state.marketSold || {},
      _marketRerollDay: state._marketRerollDay || 0,
      _summonWeek: state._summonWeek || 0,
      _seenEvents: (state._seenEvents || []).slice(-30),
      battlesWon: state.battlesWon, totalKills: state.totalKills,
      barracksUpgraded: state.barracksUpgraded,
      buildQueue: normalizeBuildQueue(state),
      _day2InvestHandled: !!state._day2InvestHandled,
      won: state.won,
    },
  };
}
function saveGame(keyName = SAVE_KEY) {
  if (keyName === SAVE_KEY) cancelPendingAutoSave();
  if ((state.mode !== 'map' && state.mode !== 'town') || state.over || state.arena?.active || state.skirmish) return false;
  const t0 = performance.now();
  try {
    const payload = buildSavePayload();
    if (typeof validateSave === 'function' && validateSave(payload)) return false;
    const json = JSON.stringify(payload);
    if (keyName === SAVE_KEY && typeof localStorage?.getItem === 'function') {
      try {
        const prevRaw = localStorage.getItem(SAVE_KEY);
        if (prevRaw && prevRaw !== json) {
          const prevParsed = JSON.parse(prevRaw);
          if (typeof validateSave !== 'function' || !validateSave(prevParsed)) {
            localStorage.setItem(SAVE_KEY + '_bak', prevRaw);
          }
        }
      } catch (e) { /* 忽略备份异常，不阻塞主档写入 */ }
    }
    localStorage.setItem(keyName, json);
    const dtMs = +(performance.now() - t0).toFixed(2);
    _saveMetrics.writes++;
    _saveMetrics.lastMs = dtMs;
    if (dtMs > _saveMetrics.maxMs) _saveMetrics.maxMs = dtMs;
    return true;
  } catch (e) { return false; }
}

function scheduleAutoSave(delayMs = 150) {
  if ((state.mode !== 'map' && state.mode !== 'town') || state.over || state.arena?.active || state.skirmish) return false;
  if (_autoSaveTimer !== null) {
    _saveMetrics.coalesced++;
    clearTimeout(_autoSaveTimer);
  }
  const gen = _worldSessionGen;
  _autoSaveTimer = setTimeout(() => {
    _autoSaveTimer = null;
    if (gen !== _worldSessionGen) return;
    saveGame(SAVE_KEY);
  }, Math.max(16, delayMs));
  return true;
}
function listSaveSlots() {
  return [1, 2, 3].map(slot => {
    const raw = readSave(SLOT_PREFIX + slot);
    const d = (raw && !validateSave(raw)) ? raw : null;
    return {
      slot,
      meta: d && d.state ? {
        day: d.state.day || 1,
        week: Math.floor(((d.state.day || 1) - 1) / 7) + 1,
        level: d.state.hero?.level || 1,
        gold: Number.isFinite(d.state.res?.gold) ? d.state.res.gold : null,
        date: d.savedAt || '',
        scenario: d.state.scenario || 'classic',
        classId: d.state.hero?.classId || 'paladin',
        heroName: (d.state.hero?.name || '英雄').split(' · ')[0],
        diff: d.diff || 'normal',
        mutators: Array.isArray(d.state.mutators) ? d.state.mutators.length : 0,
      } : null,
    };
  });
}
function loadFromSlot(slot) {
  const en = getLang() === 'en';
  if (state.mode !== 'start' && state.mutators?.includes('ironman')) {
    ui.toast(en ? '☠ Ironman Mode: Manual slot loading disabled' : '☠ 铁人模式禁用手动槽位读档', 'warn');
    return false;
  }
  const data = readSave(SLOT_PREFIX + slot);
  if (!data || validateSave(data)) { ui.toast(en ? 'Save slot data is invalid or corrupted' : '槽位存档无效或已损坏', 'warn'); return false; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
  _skillChoiceSessionActive = false;
  ui.resetTopbarResourceBaseline?.();
  setBattleReportHighlight(false);
  togglePhotoMode(false, { silent: true });
  cancelPendingAutoSave();
  disposeBattleSafe();
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  clearTimeout(_campaignDecreeTimer);
  _campaignDecreeTimer = null;
  clearTownFade();
  _worldSessionGen++;
  _townActiveCastleIdx = 0;
  state.arena = null;
  state.skirmish = null;
  preBattleSnapshot = null;
  stopBattleMusic();
  stopCastleMusic();
  ui.hideWeekBanner?.();
  ui.hideRegionDiscovery?.();
  ui.closeModal();
  disposeWorldSafe();
  _bootPrebuiltShowcaseClean = false;
  _autoPingedPaTargets.clear();
  _enemySpawnStandby.clear();
  _paPreviewActive = false;
  if (data.diff) setDifficulty(data.diff);
  applySavedState(data.state);
  world.scenario = state.scenario || 'classic';
  world.dayLocked = state.dayLocked;
  world.build(data.world);
  modelRefresher?.syncCachedCount?.(getLoaderCacheStats().cachedGlbs);
  world.fromSave = true;
  syncMultiHeroBindings();
  world.setHeroDisplayName(state.hero.name);
  syncWeekEventWorldTint();
  if (Object.keys(state.buildings || {}).length) world.rebuildCastleVisual(state.buildings);
  _day1DoubleHaulFired = false;
  _cachedPrimaryAction = null;
  _sharedMidgameObjective = undefined;
  enterMap();
  if (isRecommendedDay1()) {
    const { mine, chest } = getDay1TargetObjects();
    if (mine && mine.data?.owned && !chest) _day1DoubleHaulFired = true;
  }
  ui.toast(en ? `Loaded manual Save Slot ${slot}` : `已读取手动存档槽位 ${slot}`, 'good');
  return true;
}
// 存档结构校验：返回 null 表示合法，否则返回中文原因（用于 toast）
// 只放行真正能被 applySavedState + world.build 消费的结构，避免导入畸形数据后
// 静默启动失败并顺带把原存档冲掉。
function validateSave(data) {
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(data)) return '顶层不是存档对象';
  const st = data.state, w = data.world;
  if (!isObj(st)) return '缺少 state 字段';
  if (!isObj(w)) return '缺少 world 字段';
  // --- state ---
  if (!Number.isFinite(st.day) || st.day < 1) return 'state.day 非法';
  if (!isObj(st.res) || ['gold', 'wood', 'ore'].some(k => !Number.isFinite(st.res[k]))) return 'state.res 非法';
  if (!isObj(st.mines) || ['sawmill', 'ore', 'gold'].some(k => !Number.isFinite(st.mines[k]))) return 'state.mines 非法';
  if (!isObj(st.hero)) return '缺少 state.hero';
  const h = st.hero;
  if (['level', 'xp', 'atk', 'def', 'mp', 'mpMax'].some(k => !Number.isFinite(h[k]))) return 'state.hero 属性非法';
  if (!Array.isArray(h.army)) return 'state.hero.army 不是数组';
  if (h.army.some(a => !isObj(a) || typeof a.type !== 'string' || !UNITS[a.type] || !Number.isFinite(a.count)))
    return 'state.hero.army 含非法部队';
  if (st.buildQueue != null && !Array.isArray(st.buildQueue)) return 'state.buildQueue 非法';
  // --- world ---
  if (!Array.isArray(w.types) || w.types.length !== MAP.H) return `world.types 必须是 ${MAP.H} 行`;
  if (w.types.some(r => typeof r !== 'string' || r.length !== MAP.W)) return `world.types 每行须为 ${MAP.W} 字符`;
  if (!Array.isArray(w.objects)) return 'world.objects 不是数组';
  if (w.objects.some(o => !isObj(o) || typeof o.kind !== 'string' ||
      !Number.isFinite(o.x) || !Number.isFinite(o.y) || !isObj(o.data)))
    return 'world.objects 含非法对象';
  if (!isObj(w.hero) || !Number.isFinite(w.hero.x) || !Number.isFinite(w.hero.y) ||
      !Number.isFinite(w.hero.movePoints) || !Number.isFinite(w.hero.moveMax))
    return 'world.hero 非法';
  if (w.hero.x < 0 || w.hero.x >= MAP.W || w.hero.y < 0 || w.hero.y >= MAP.H) return 'world.hero 坐标越界';
  for (const k of ['startPos', 'castlePos', 'bossPos']) {
    if (!isObj(w[k]) || !Number.isFinite(w[k].x) || !Number.isFinite(w[k].y)) return `world.${k} 非法`;
  }
  if (w.paths != null && !Array.isArray(w.paths)) return 'world.paths 非法';
  if (w.bookmarks != null && !Array.isArray(w.bookmarks)) return 'world.bookmarks 非法';
  if (w.explored != null && (!Array.isArray(w.explored) || w.explored.length !== MAP.W)) return 'world.explored 非法';
  return null;
}

function syncMultiHeroBindings() {
  for (let i = 0; i < state.heroes.length; i++) {
    const slp = !!(state.heroes[i]._sleeping || state.heroes[i].sleeping);
    state.heroes[i]._sleeping = slp;
    state.heroes[i].sleeping = slp;
    if (world.playerHeroes[i]) {
      bindHeroMoveGetters(state.heroes[i], world.playerHeroes[i]);
      world.playerHeroes[i].sleeping = slp;
      world.playerHeroes[i]._sleeping = slp;
      const qg = state.heroes[i].queuedGoal;
      if (qg && Number.isFinite(qg.x) && Number.isFinite(qg.y) && qg.x >= 0 && qg.x < MAP.W && qg.y >= 0 && qg.y < MAP.H) {
        world.playerHeroes[i].queuedGoal = {
          x: qg.x,
          y: qg.y,
          targetX: Number.isFinite(qg.targetX) ? qg.targetX : qg.x,
          targetY: Number.isFinite(qg.targetY) ? qg.targetY : qg.y,
        };
      }
    }
  }
  const idx = clamp(state.activeHeroIdx || 0, 0, Math.max(0, state.heroes.length - 1));
  state.activeHeroIdx = idx;
  state.hero = state.heroes[idx];
  if (world.playerHeroes[idx]) {
    world.activeHeroIdx = idx;
    world.hero = world.playerHeroes[idx];
    world.heroMesh = world.hero.mesh;
    world.hero.sleeping = !!state.hero.sleeping;
    world.hero._sleeping = !!state.hero._sleeping;
  }
  world.forestCost = ((state.hero?.skills?.logistics || 0) >= 2) ? 1.3 : 2;
}

function applySavedState(s) {
  _enemySpawnStandby.clear();
  if (s.diff) setDifficulty(s.diff);
  state.scenario = s.scenario || 'classic';
  state.heroClass = s.heroClass || 'paladin';
  state.campaignChapter = s.campaignChapter || null;
  state.mutators = Array.isArray(s.mutators) ? s.mutators : [];
  state.day = s.day; state.res = s.res; state.mines = s.mines;
  state.buildings = s.buildings || {};
  state.warMachines = s.warMachines || {};
  state.garrison = Array.isArray(s.garrison) ? s.garrison : [];
  state.relicStash = Array.isArray(s.relicStash) ? s.relicStash : [];
  state.weekEvent = s.weekEvent || null;
  state.obelisksVisited = s.obelisksVisited || 0;
  state.obeliskTotal = s.obeliskTotal || 3;
  state.grailFound = !!s.grailFound;
  state.landmarksVisited = s.landmarksVisited || 0;
  state.unlockedSpells = s.unlockedSpells || [];
  state.chronicle = Array.isArray(s.chronicle) ? s.chronicle.slice(-60) : [];
  state.discoveredRegions = Array.isArray(s.discoveredRegions) && s.discoveredRegions.length ? s.discoveredRegions : ['royal_heartland'];
  state.capturedCastles = s.capturedCastles || 0;
  state.battleHistory = Array.isArray(s.battleHistory) ? s.battleHistory.slice(0, 8) : [];
  state.lastBattleReport = state.battleHistory[0] || null;
  if (Array.isArray(s.marketArtifacts) && s.marketArtifacts.length) state.marketArtifacts = s.marketArtifacts;
  state.marketSold = (s.marketSold && typeof s.marketSold === 'object') ? s.marketSold : {};
  state._marketRerollDay = s._marketRerollDay || 0;
  state._summonWeek = s._summonWeek || 0;
  state._seenEvents = Array.isArray(s._seenEvents) ? s._seenEvents : [];
  if (Array.isArray(s.heroes) && s.heroes.length) {
    state.heroes = s.heroes.map(h => {
      const merged = Object.assign(createBaseHero(), h, { skills: h.skills || {}, artifacts: h.artifacts || [] });
      merged._sleeping = !!(merged._sleeping || merged.sleeping);
      merged.sleeping = merged._sleeping;
      if (!merged.personalSpecialty && merged.id) {
        const tv = TAVERN_HEROES.find(x => x.id === merged.id);
        if (tv) {
          merged.personalSpecialty = tv.specialty;
          if (!merged.goldDay && tv.goldDay) merged.goldDay = tv.goldDay;
          if (!merged.passive && tv.passive) merged.passive = { ...tv.passive };
        }
      }
      return merged;
    });
    state.activeHeroIdx = clamp(s.activeHeroIdx || 0, 0, state.heroes.length - 1);
    state.hero = state.heroes[state.activeHeroIdx];
  } else {
    Object.assign(state.hero, s.hero);
    state.hero.skills = s.hero.skills || {};
    state.hero.skillPoints = s.hero.skillPoints || 0;
    state.hero.artifacts = s.hero.artifacts || [];
    state.heroes = [state.hero];
    state.activeHeroIdx = 0;
  }
  state.battlesWon = s.battlesWon || 0; state.won = !!s.won;
  state.totalKills = s.totalKills || 0;
  state.barracksUpgraded = !!s.barracksUpgraded;
  state.buildQueue = Array.isArray(s.buildQueue) ? s.buildQueue.filter(id => id === 'barracks' || (Object.hasOwn(TOWN_BUILDINGS, id) && id !== 'grail_shrine')).slice(0, 3) : [];
  state.buildQueue = normalizeBuildQueue(state);
  state._day2InvestHandled = !!s._day2InvestHandled;
}
window.addEventListener('beforeunload', () => saveGame());
// pagehide 比 beforeunload 可靠（移动端 / bfcache 场景 beforeunload 常不触发），
// 两个都挂：存档 + 停掉音频。BGM 一旦被浏览器完整缓冲，光关服务器是停不下来的，
// 必须显式 stop 并挂起双音频层 AudioContext，否则切走标签页/关页面后音乐或 DSP 线程仍在消耗 CPU。
window.addEventListener('pagehide', () => { saveGame(); stopMapAmbience(); stopCastleMusic(); stopBattleMusic(); suspendUtilsAudio(); });
// 切到后台就静音、挂起双音频层 AudioContext 并暂停高耗悬停/键鼠状态，切回来再平滑唤醒恢复（后台标签页 0.0% WebAudio DSP 占用）
const _visibilityGuard = { hiddenPauseCount: 0, visibleResumeCount: 0, isHiddenPaused: false };
function handleVisibilityStateChange(isHidden) {
  if (isHidden) {
    _visibilityGuard.isHiddenPaused = true;
    _visibilityGuard.hiddenPauseCount++;
    _lastLoopNow = 0;
    cancelPendingHoverRaycast();
    cancelPointerTracking();
    _controlsDragging = false;
    _townDragActive = false;
    _townDragMoved = false;
    keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.KeyQ = keys.KeyE = false;
    camOrbitVel = 0;
    stopMapAmbience();
    stopCastleMusic();
    stopBattleMusic();
    suspendUtilsAudio();
  } else {
    _visibilityGuard.isHiddenPaused = false;
    _visibilityGuard.visibleResumeCount++;
    _lastLoopNow = 0;
    clock.getDelta();
    markShadowDirty();
    minimap?.markDirty?.();
    const restartActiveAudio = () => {
      if (_visibilityGuard.isHiddenPaused || state.muted) return;
      if (state.mode === 'map') { startBgm(); startMapAmbience(); }
      else if (state.mode === 'town') { startCastleMusic(); }
      else if (state.mode === 'battle' && battle) { startBattleMusic(!!battle.isBoss || !!battle.isSiege); }
    };
    if (!state.muted) Promise.resolve(resumeUtilsAudio()).then(restartActiveAudio).catch(() => {});
  }
}
document.addEventListener('visibilitychange', () => {
  handleVisibilityStateChange(document.hidden || document.visibilityState === 'hidden');
});

// ---------- 相机模式与电影级丝滑镜头运镜 ----------
let battleCamPreset = 0;
const BATTLE_CAM_PRESETS = [
  { key: 'cam.classic', name: '标准战术视角', pos: [0, 16, 13.5], target: [0, 0, 0.5] },
  { key: 'cam.low',     name: '电影低空英雄视角', pos: [-2.8, 9.8, 16.8], target: [0.5, 0.6, 0.0] },
  { key: 'cam.high',    name: '高空全局棋盘视角', pos: [0, 23.5, 6.2], target: [0, 0, 0.4] },
];
const easeInOutCubic = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);

let _mapCamTween = null;
function cancelMapCamGlide() {
  if (_mapCamTween) {
    _mapCamTween.dead = true;
    _mapCamTween = null;
  }
}

function glideCameraTo(tx, tz, camY = 17, camDz = 13, dur = 0.32, opts = null) {
  cancelMapCamGlide();
  const fromT = controls.target.clone();
  const toT = new THREE.Vector3(tx, 0, tz);
  const fromP = camera.position.clone();
  const toP = opts?.preserveOffset
    ? fromP.clone().sub(fromT).add(toT)
    : new THREE.Vector3(tx, camY, tz + camDz);
  if (opts?.freeAfter === true) {
    cameraFree = true;
    camFreeGoal.copy(toT);
  }
  _mapCamTween = Tweens.add({
    dur, ease: easeInOutCubic,
    onUpdate: k => {
      if (state.mode !== 'map') { cancelMapCamGlide(); return; }
      controls.target.lerpVectors(fromT, toT, k);
      camera.position.lerpVectors(fromP, toP, k);
      if (cameraFree) camFreeGoal.copy(controls.target);
    },
    onDone: () => {
      _mapCamTween = null;
      if (opts?.freeAfter === false) cameraFree = false;
      else if (cameraFree) camFreeGoal.copy(controls.target);
    },
  });
}

function focusHeroSmooth(dur = 0.32) {
  if (state.mode !== 'map' || !world?.heroMesh) return false;
  camOrbitVel = 0;
  const hp = world.heroMesh.position;
  // 过渡期间保持 cameraFree=true 防止默认跟随 lerp 与平滑飞跃打架，落地后自动恢复跟随
  cameraFree = true;
  glideCameraTo(hp.x, hp.z, hp.y + 17, 13, dur, { freeAfter: false });
  if (world?.hero) world?.pulseFocusTile?.(world.hero.x, world.hero.y, 0xfde047);
  sfx('select');
  return true;
}

/** 平滑飞跃大地图镜头至指定世界坐标（自动约束边界并切为自由观察态，防止跟随抖动） */
function focusWorldPos(xOrPos, zOrOpts, optsMaybe = null) {
  if (state.mode !== 'map' || !world?.built) return false;
  let wx, wz, opts;
  if (xOrPos && typeof xOrPos === 'object') {
    wx = Number(xOrPos.x);
    wz = Number(xOrPos.z ?? xOrPos.y);
    opts = zOrOpts || {};
  } else {
    wx = Number(xOrPos);
    wz = Number(zOrOpts);
    opts = optsMaybe || {};
  }
  if (!Number.isFinite(wx) || !Number.isFinite(wz)) return false;
  const halfW = ((world.type?.length || MAP.W) * MAP.TILE) * 0.5;
  const halfH = ((world.type?.[0]?.length || MAP.H) * MAP.TILE) * 0.5;
  wx = clamp(wx, -halfW + 2, halfW - 2);
  wz = clamp(wz, -halfH + 2, halfH - 2);
  camOrbitVel = 0;
  cameraFree = true;
  camFreeGoal.set(wx, 0, wz);
  const dur = Number.isFinite(opts.dur) ? opts.dur : 0.45;
  glideCameraTo(wx, wz, opts.camY ?? 17, opts.camDz ?? 13, dur, {
    freeAfter: opts.freeAfter ?? true,
    preserveOffset: opts.preserveOffset ?? false,
  });
  return true;
}

/** 根据格位偏移 (dx, dy) 计算 8 方位罗盘键（+x 为东，-y 为北） */
function compassDirectionKey(dx, dy) {
  if (Math.hypot(dx, dy) < 0.01) return 'N';
  const deg = (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360;
  const dirs = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
  return dirs[Math.round(deg / 45) % 8];
}

/** 按法术学派与命中节拍触发分层元素命中音效（火爆/冰碎/雷裂/圣钟，AudioContext 挂起时安全零报错） */
function playSpellImpactAccent(spKey) {
  if (state.muted || !spKey) return;
  const map = {
    fireball:  ['fire_hit', 160],
    inferno:   ['fire_hit', 175],
    meteor:    ['fire_hit', 260],
    frost:     ['ice_shatter', 140],
    arrow:     ['bolt_crack', 110],
    chain:     ['bolt_crack', 95],
    heal:      ['holy_bell', 120],
    bless:     ['holy_bell', 115],
    prayer:    ['holy_bell', 125],
    resurrect: ['holy_bell', 135],
  };
  const cfg = map[spKey];
  if (!cfg) return;
  const [sfxKind, delayMs] = cfg;
  const activeBattle = battle;
  setTimeout(() => {
    if (state.muted || !activeBattle || activeBattle._disposed) return;
    playUiSfx(sfxKind);
  }, delayMs);
}

let _spellHoverInfo = null;
function syncSpellCastBar(hoverOverride = undefined) {
  if (hoverOverride !== undefined) _spellHoverInfo = hoverOverride;
  if (state.mode !== 'battle' || !battle || photoMode || battle.over || battle.busy || !battle.activeSpell) {
    _spellHoverInfo = null;
    ui.hideSpellCastBar();
    return null;
  }
  const key = battle.activeSpell;
  const preview = battle.getSpellPreview?.(key) || null;
  const allyCount = battle.aliveStacks ? battle.aliveStacks(0).length : 0;
  return ui.setSpellCastBar({ key, preview, hover: _spellHoverInfo, allyCount });
}

function syncDimensionDoorBar() {
  if (state.mode !== 'map' || photoMode || !world?.dimDoorActive || ui.isModalOpen()) {
    ui.hideDimensionDoorBar();
    if (state.mode === 'map' && renderer.domElement.style.cursor === 'crosshair') {
      renderer.domElement.style.cursor = 'default';
    }
    return null;
  }
  renderer.domElement.style.cursor = 'crosshair';
  return ui.setDimensionDoorBar(true, ADVENTURE_SPELLS.dimension_door?.cost || 6);
}

function cancelDimensionDoorTargeting(withFeedback = true) {
  const wasActive = !!world?.dimDoorActive;
  if (wasActive) world.setDimensionDoorMode(false);
  ui.hideDimensionDoorBar();
  ui.hideTooltip();
  if (renderer.domElement.style.cursor === 'crosshair') renderer.domElement.style.cursor = 'default';
  if (wasActive) {
    armEndTurnKeyGuard(360);
    if (withFeedback) {
      playUiSfx('parchment');
      ui.toast(getLang() === 'en' ? 'Dimension Door targeting cancelled' : '已取消【次元之门】瞄准', '');
      if (state.mode === 'map' && !state.over && world?.built) refreshUI();
    }
  }
  return wasActive;
}

/** 统一战场自动战斗切换（同步禁用/恢复手动按钮、清理法术瞄准并诚实处理当前行动后接管） */
function toggleBattleAuto() {
  if (!battle || battle.over || battle._disposed) return false;
  if (battle._takeoverPending) return false;
  if (!battle.autoBattle) {
    battle._firstTutDone = true;
    cancelBattleSpellTargeting(false);
    applyAutoTempSpeed(battle);
    battle.toggleAutoBattle?.();
    const isAuto = !!battle.autoBattle;
    ui.updateBattleTools?.({ autoBattle: isAuto, speedMult: battle.speedMult || 1, takeoverPending: false });
    ui.syncBattleToggleAria?.({ auto: isAuto, speed: battle.speedMult || 1 });
    ui.setAutoBattleIndicator(!photoMode && isAuto && !battle.over ? 'auto' : 'off', { speedMult: battle.speedMult || 1 });
    if (!battle.over && isAuto) {
      disableManualBattleButtonsForAuto(battle);
    }
    syncBattleEmphasisState();
    return isAuto;
  }
  battle.autoBattle = false;
  sfx('click');
  if (!battle.busy && battle.active?.side === 0) {
    battle._takeoverPending = false;
    restoreAutoTempSpeed(battle);
    battle.refreshUI?.();
    ui.syncBattleToggleAria?.({ auto: false, speed: battle.speedMult || 1 });
    ui.setAutoBattleIndicator('off', { speedMult: battle.speedMult || 1 });
    syncBattleEmphasisState();
    ui.toast(getLang() === 'en' ? 'Manual command restored' : '已切换回手动指挥', 'round');
  } else {
    battle._takeoverPending = true;
    disableManualBattleButtonsForAuto(battle);
    ui.updateBattleTools?.({ autoBattle: false, speedMult: battle.speedMult || 1, takeoverPending: true });
    ui.syncBattleToggleAria?.({ auto: false, speed: battle.speedMult || 1 });
    ui.setAutoBattleIndicator(!photoMode ? 'pending' : 'off', { speedMult: battle.speedMult || 1 });
    syncBattleEmphasisState();
    ui.toast(getLang() === 'en' ? 'Will take over after this action' : '将在当前行动后接管手动指挥', 'round');
  }
  return false;
}

/** 统一战场动画倍速切换（1x/2x/3x，同步按钮 ARIA 状态且保留攻城/布阵徽章） */
function cycleBattleSpeed() {
  if (!battle || battle.over || battle._disposed) return 1;
  battle.cycleSpeed?.();
  battle._autoSpeedOverriddenByUser = true;
  battle._autoTempSpeedPrev = null;
  ui.syncBattleToggleAria?.({ speed: battle.speedMult || 1 });
  if (battle.autoBattle && !battle.over && !photoMode) {
    ui.setAutoBattleIndicator('auto', { speedMult: battle.speedMult || 1 });
  }
  return battle.speedMult || 1;
}

/** 统一战场撤退请求（敌方行动或动画中拦截并提示，避免弹出无效确认窗） */
function requestBattleRetreat() {
  if (!battle || battle.over || battle._disposed) return false;
  if (battle.busy || battle._takeoverPending || !battle.active || battle.active.side !== 0) {
    ui.toast(getLang() === 'en'
      ? 'Wait for your unit\'s turn to retreat'
      : '请等待我方单位行动回合再执行撤退', 'warn');
    return false;
  }
  if (battle.autoBattle) {
    restoreAutoTempSpeed(battle);
    battle.autoBattle = false;
    battle._takeoverPending = false;
    ui.setAutoBattleIndicator('off', { speedMult: battle.speedMult || 1 });
    battle.refreshUI?.();
    syncBattleEmphasisState();
  }
  cancelBattleSpellTargeting(false);
  ui.confirmRetreat(() => {
    if (!battle || battle.over || battle.busy || battle._takeoverPending || !battle.active || battle.active.side !== 0) return;
    battle.retreat();
  }, { ironman: !!state.mutators?.includes('ironman') });
  return true;
}

let _battleIntroCamTween = null;
function cancelBattleIntroCam() {
  if (_battleIntroCamTween) {
    _battleIntroCamTween.dead = true;
    _battleIntroCamTween = null;
  }
}
controls.addEventListener('start', () => {
  _controlsDragging = true;
  cancelPendingHoverRaycast();
  cancelBattleIntroCam();
  cancelMapCamGlide();
});
controls.addEventListener('end', () => {
  _controlsDragging = false;
});

function cycleBattleCamera() {
  if (state.mode !== 'battle') return;
  cancelBattleIntroCam();
  battleCamPreset = (battleCamPreset + 1) % BATTLE_CAM_PRESETS.length;
  const p = BATTLE_CAM_PRESETS[battleCamPreset];
  const portraitScale = camera.aspect < 1 ? Math.min(2.55, 1.18 / Math.max(0.45, camera.aspect)) : 1;
  const fromT = controls.target.clone();
  const toT = new THREE.Vector3(...p.target);
  const fromP = camera.position.clone();
  const toP = new THREE.Vector3(p.pos[0] * portraitScale, p.pos[1] * portraitScale, p.pos[2] * portraitScale);
  sfx('click');
  _battleIntroCamTween = Tweens.add({
    dur: 0.38,
    ease: easeInOutCubic,
    onUpdate: k => {
      if (state.mode !== 'battle') { cancelBattleIntroCam(); return; }
      controls.target.lerpVectors(fromT, toT, k);
      camera.position.lerpVectors(fromP, toP, k);
    },
    onDone: () => { _battleIntroCamTween = null; },
  });
  const label = i18nT(p.key, p.name);
  ui.syncBattleToggleAria?.({ camPreset: battleCamPreset });
  ui.toast(getLang() === 'en' ? `Camera: ${label}` : `战场镜头：${label}`, '');
}

function toggleBattleThreatOverlay() {
  if (!battle) return false;
  const on = !!battle.toggleGlobalThreatOverlay?.();
  ui.syncBattleToggleAria?.({ threat: on });
  return on;
}

let _camPunchTween = null;
function resetBattleCameraPunch() {
  cancelBattleIntroCam();
  if (_camPunchTween) { _camPunchTween.dead = true; _camPunchTween = null; }
  if (camera.fov !== 50) {
    camera.fov = 50;
    camera.updateProjectionMatrix();
  }
}

/** 电影级非侵入式镜头 FOV 冲击感（绝不干扰 OrbitControls 目标与位置） */
function triggerBattleCameraPunch(worldPos, strength = 0.3) {
  if (isReducedMotion()) {
    if ((_camPunchTween || (state.mode === 'battle' && camera?.fov !== 50)) && typeof resetBattleCameraPunch === 'function') {
      resetBattleCameraPunch();
    }
    return;
  }
  void worldPos;
  if (state.mode !== 'battle') return;
  cancelBattleIntroCam();
  if (_camPunchTween) { _camPunchTween.dead = true; _camPunchTween = null; }
  const s = clamp(Number(strength) || 0.3, 0.08, 0.85);
  const drop = s * 7.5;
  _camPunchTween = Tweens.add({
    dur: 0.38,
    ease: easeLinear,
    onUpdate: k => {
      if (state.mode !== 'battle') {
        resetBattleCameraPunch();
        return;
      }
      const env = k < 0.24
        ? Math.sin((k / 0.24) * (Math.PI / 2))
        : Math.pow(1 - (k - 0.24) / 0.76, 2.2);
      camera.fov = 50 - drop * env;
      camera.updateProjectionMatrix();
    },
    onDone: () => {
      _camPunchTween = null;
      if (camera.fov !== 50) {
        camera.fov = 50;
        camera.updateProjectionMatrix();
      }
    },
  });
}

function setCameraMap(snap = false) {
  resetBattleCameraPunch();
  cancelMapCamGlide();
  controls.minDistance = 8; controls.maxDistance = 45;
  controls.minPolarAngle = 0.3; controls.maxPolarAngle = 1.25;
  const hp = world.heroMesh.position;
  if (snap) {
    camOrbitVel = 0;
    controls.target.copy(hp);
    camera.position.set(hp.x, hp.y + 17, hp.z + 13);
  }
}
function setCameraBattle() {
  resetBattleCameraPunch();
  cancelMapCamGlide();
  keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.KeyQ = keys.KeyE = false;
  camOrbitVel = 0;
  battleCamPreset = 0;
  const portraitScale = camera.aspect < 1 ? Math.min(2.55, 1.18 / Math.max(0.45, camera.aspect)) : 1;
  controls.minDistance = 9; controls.maxDistance = Math.round(32 * portraitScale);
  controls.minPolarAngle = 0.25; controls.maxPolarAngle = 1.2;
  const toT = new THREE.Vector3(0, 0, 0.5);
  const toP = new THREE.Vector3(0, 16 * portraitScale, 13.5 * portraitScale);
  const fromT = new THREE.Vector3(0, 0.35, 0.85);
  const fromP = new THREE.Vector3(0, 18.6 * portraitScale, 16.2 * portraitScale);
  controls.target.copy(fromT);
  camera.position.copy(fromP);
  // 0.45s 电影级入场镜头平缓落位（玩家拖拽/缩放/触发镜头微震时立即让权）
  _battleIntroCamTween = Tweens.add({
    dur: 0.45, ease: easeOut,
    onUpdate: k => {
      if (state.mode !== 'battle') { cancelBattleIntroCam(); return; }
      controls.target.lerpVectors(fromT, toT, k);
      camera.position.lerpVectors(fromP, toP, k);
    },
    onDone: () => { _battleIntroCamTween = null; },
  });
}

// ---------- 游戏流程 ----------
let minimap = null;
let _campaignDecreeTimer = null;
let _worldSessionGen = 0;
function disposeWorldSafe() {
  _bootPrebuiltShowcaseClean = false;
  cancelPendingHoverRaycast();
  _sceneSunCache.delete(mapScene);
  const meshes = [];
  if (world?.heroMesh) meshes.push(world.heroMesh);
  for (const ph of (world?.playerHeroes || [])) if (ph?.mesh) meshes.push(ph.mesh);
  for (const eh of (world?.enemyHeroes || [])) if (eh?.mesh) meshes.push(eh.mesh);
  for (const o of (world?.objects?.values?.() || [])) if (o?.mesh) meshes.push(o.mesh);
  world.dispose();
  for (const m of meshes) {
    if (m?.userData?.rig) m.userData.rig = null;
    m?.traverse?.(c => { if (c?.userData?.rig) c.userData.rig = null; });
  }
}
let cameraFree = false;
let camOrbitVel = 0;
const camFreeGoal = new THREE.Vector3();
const _camBefore = new THREE.Vector3();
const _camDelta = new THREE.Vector3();
const keys = {};
const _panDir = new THREE.Vector3();
const _panDelta = new THREE.Vector3();

function resetState(opts = null) {
  state.scenario = (opts && opts.scenario) || 'classic';
  state.heroClass = (opts && opts.heroClass) || 'paladin';
  state.campaignChapter = (opts && opts.campaignChapter) || null;
  state.mutators = (opts && Array.isArray(opts.mutators)) ? [...opts.mutators] : [];
  const sc = SCENARIOS[state.scenario] || SCENARIOS.classic;
  state.day = 1;
  state.res = { ...DIFF.startRes };
  if (opts && sc.startGoldBonus) state.res.gold += sc.startGoldBonus;
  if (state.mutators.includes('blitz_wealth')) {
    state.res.gold += 3000; state.res.wood += 15; state.res.ore += 15;
  }
  state.mines = { sawmill: 0, ore: 0, gold: 0 };
  const cls = opts ? (HERO_CLASSES[state.heroClass] || HERO_CLASSES.paladin) : null;
  const h = createBaseHero({
    id: 'main',
    name: cls ? cls.name : '王国英雄',
    classId: state.heroClass,
  });
  if (cls) {
    h.atk += cls.bonus.atk || 0;
    h.def += cls.bonus.def || 0;
    h.mpMax += cls.bonus.mp || 0;
    h.mp = h.mpMax;
    Object.assign(h.skills, cls.startSkills || {});
  }
  if (state.mutators.includes('arcane_surge')) {
    h.mpMax = h.mpMax * 2;
    h.mp = h.mpMax;
  }
  if (state.mutators.includes('elite_vanguard')) {
    h.army = [
      { type: 'pikeman2', count: 20 },
      { type: 'archer2', count: 10 },
      { type: 'griffin2', count: 4 },
      { type: 'swordsman2', count: 6 },
    ];
  }
  state.hero = h;
  state.heroes = [h];
  state.activeHeroIdx = 0;
  state.buildings = {};
  state.warMachines = {};
  state.garrison = [];
  state.relicStash = [];
  state.weekEvent = null;
  state.obelisksVisited = 0;
  state.obeliskTotal = 3;
  state.grailFound = false;
  state.landmarksVisited = 0;
  state.unlockedSpells = [];
  state.chronicle = [];
  state.discoveredRegions = ['royal_heartland'];
  state.capturedCastles = 0;
  state.marketArtifacts = rollMarketArtifacts();
  state.marketSold = {};
  state.lastBattleReport = null;
  state.battleHistory = [];
  state.battlesWon = 0; state.totalKills = 0; state.barracksUpgraded = state.mutators.includes('elite_vanguard');
  state.buildQueue = [];
  state._day2InvestHandled = false;
  state.won = false; state.over = false;
  clearGrantLog();
}

function getMapCameraYaw() {
  if (typeof world?.camAngle === 'number' && Number.isFinite(world.camAngle)) return world.camAngle;
  if (controls && typeof controls.getAzimuthalAngle === 'function') {
    const az = controls.getAzimuthalAngle();
    if (Number.isFinite(az)) return az;
  }
  if (camera && controls?.target) {
    return Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z);
  }
  return 0;
}

function openWorldMapModal(opts = {}) {
  if (state.mode !== 'map' || state.over) return;
  _atlasRouteExecuting = false;
  sfx('click');
  const enemyForecasts = [];
  if (typeof getEnemyHeroForecast === 'function' && Array.isArray(world?.enemyHeroes)) {
    for (const eh of world.enemyHeroes) {
      const fc = getEnemyHeroForecast(eh);
      if (!fc) continue;
      enemyForecasts.push({
        x: eh.x,
        y: eh.y,
        name: eh.data?.name || '暗影领主',
        state: fc.state,
        cssCls: fc.cssCls,
        etaTurns: fc.etaTurns,
        mineKind: fc.mineKind,
        mineName: fc.mineName,
        nextTurnSteps: fc.nextTurnSteps,
      });
    }
  }
  const atlasOpts = {
    ...opts,
    camYaw: getMapCameraYaw(),
    getCamYaw: getMapCameraYaw,
    enemyForecasts,
    routePlanner: {
      getAvailability: () => canUseAtlasRoutePlanner(),
      buildOptions: (tx, ty) => buildAtlasRouteOptions(tx, ty),
      evaluateNextStop: (plan, nx, ny) => evaluateAtlasNextStop(plan, nx, ny),
      describeTarget: (tx, ty) => getAtlasTargetInfo(tx, ty),
      execute: (plan, kind) => executeAtlasRoute(plan, kind, { fromAtlas: true }),
    },
  };
  ui.openWorldMap(state, world, (tx, ty) => {
    const w = world.tileWorld(tx, ty);
    camFreeGoal.set(w.x, 0, w.z);
    cameraFree = true;
    glideCameraTo(w.x, w.z, 18, 14);
    world.pingTile?.(tx, ty, 0xffd76b);
    world?.pulseFocusTile?.(tx, ty, 0xfde047);
    minimap?.pingTile?.(tx, ty, '#fde047');
    playUiSfx('compass_chime');
  }, minimap, atlasOpts);
}

function enterMap() {
  _bootPrebuiltShowcaseClean = false;
  _paPreviewActive = false;
  _atlasRouteExecuting = false;
  if (battle || battleScene) disposeBattleSafe();
  togglePhotoMode(false, { silent: true });
  world.setShowcaseMode(false);
  if (minimap) { minimap.dispose?.(); minimap = null; }
  const mmWrap = document.getElementById('minimap');
  mmWrap.innerHTML = '';
  const mmTip = i18nT('map.minimapTip', '全屏战略沙盘 (T) · 点击平移镜头');
  mmWrap.removeAttribute('title');
  mmWrap.setAttribute('aria-label', mmTip);
  const mmStage = document.createElement('div');
  mmStage.className = 'mm-stage';
  mmWrap.appendChild(mmStage);
  let lastMinimapJumpTs = 0;
  minimap = new Minimap(world, mmStage, (tx, ty) => {
    // 点击/拖动小地图：0.32s 三次缓动丝滑飞跃镜头（连续拖动时自动短平滑跟手，操作 WASD/鼠标拖拽立即让权）
    const w = world.tileWorld(tx, ty);
    const now = performance.now();
    const rapidDrag = (now - lastMinimapJumpTs) < 85;
    lastMinimapJumpTs = now;
    glideCameraTo(w.x, w.z, 17, 13, rapidDrag ? 0.10 : 0.32, { preserveOffset: true, freeAfter: true });
  }, () => world.worldToTile(controls.target.x, controls.target.z));
  if (minimap?.cv) minimap.cv.removeAttribute('title');
  const wmBtn = document.createElement('button');
  wmBtn.type = 'button';
  wmBtn.id = 'btn-worldmap';
  wmBtn.innerHTML = formatHotkeyLabelHtml(i18nT('map.worldmap', getLang() === 'en' ? 'Map T' : '沙盘 T'), { bareKey: true });
  const wmTip = i18nT('map.worldmapTip', '打开全屏交互式战略世界沙盘 (T)');
  wmBtn.setAttribute('aria-label', wmTip);
  wmBtn.onclick = e => { e.stopPropagation(); ui.hideTooltip(); openWorldMapModal(); };
  ui.bindWorldmapButtonTooltip?.(wmBtn);
  mmWrap.appendChild(wmBtn);
  ui.hideStart();
  state.mode = 'map';
  _lastBiomeTgtX = NaN;
  _lastBiomeTgtZ = NaN;
  invalidateUiMemo();
  syncMapSceneShadowPause();
  ui.setMode('map');
  controls.enabled = true;
  setCameraMap(true);
  refreshUI(true);
  // 确保画布可聚焦，WASD 才能稳定收到按键
  renderer.domElement.tabIndex = 0;
  renderer.domElement.style.outline = 'none';
  renderer.domElement.focus({ preventScroll: true });
  // BGM 回到 1.4MB 的轻量循环曲，与首屏 glb 并发已无明显影响，恢复立即启动。
  // （曾因换成 4.6MB 完整曲目而延后 2 秒，现已无必要。）
  preloadSfx();                        // 预热音效文件，避免首次触发时才现拉造成延迟
  stopBattleMusic();
  stopCastleMusic();
  startBgm();
  if (!state.muted) startMapAmbience();
  maybeClearStartDegradedStatus();
  const corePaths = _coreBootPaths.length ? _coreBootPaths : getGroupGlbPaths(buildSlimBootAssets(getBootAssets()));
  if (_bootMetrics.coreDegraded && !_degradedToastShown && countCachedPaths(corePaths) < corePaths.length) {
    _degradedToastShown = true;
    ui.toast(i18nT('boot.degradedToast', getLang() === 'en' ? 'Some models use simplified visuals' : '部分模型使用简化外观'), 'warn');
  }
  modelRefresher?.onReturnToMap?.();
  if (_pendingSaveRecoveryNotice?.type === 'backup') {
    const noticeDay = _pendingSaveRecoveryNotice.day;
    _pendingSaveRecoveryNotice = null;
    ui.toast(formatRecoveryToast('backup', noticeDay), 'warn');
  }
  guideStep();
}

// 新手引导：按里程碑推进（localStorage 记录进度，仅首次出现）
const GUIDE_KEY = 'homm3d_guide';
const RECOMMENDED_RUN = {
  scenario: 'classic',
  heroClass: 'paladin',
  mapSeed: 'ISLE-673',
  mutators: [],
  diff: 'normal',
};
const REC_DAY1_COORDS = {
  guard: { x: 9, y: 35 },
  mine: { x: 10, y: 35 },
  chest: { x: 8, y: 29 },
};
const REC_DAY2_COORDS = {
  gold: { x: 11, y: 29 },
  tower: { x: 14, y: 27 },
  orc: { x: 17, y: 29 },
  boots: { x: 16, y: 30 },
  windmill: { x: 17, y: 24 },
};
let _day1DoubleHaulFired = false;
let _lastPrimaryActionSig = '';
let _cachedPrimaryAction = null;
let _sharedMidgameObjective = undefined;
let _paPreviewActive = false;
const _autoPingedPaTargets = new Set();

function round1(v) {
  return Math.round(Number(v || 0) * 10) / 10;
}
function fmtMove1(v) {
  const r = round1(v);
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
}
function isGuideDone(step) {
  try {
    const parsed = JSON.parse(localStorage.getItem(GUIDE_KEY) || '{}');
    return !!(parsed && typeof parsed === 'object' && !Array.isArray(parsed) && parsed[step]);
  } catch (e) {
    return false;
  }
}
function guideFlag(step) {
  let done = {};
  try {
    const parsed = JSON.parse(localStorage.getItem(GUIDE_KEY) || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) done = parsed;
  } catch (e) {
    done = {};
  }
  if (done[step]) return false;
  done[step] = true;
  try { localStorage.setItem(GUIDE_KEY, JSON.stringify(done)); } catch (e) {}
  return true;
}
function isRecommendedFirstRun() {
  return !isGuideDone('recommendedDone');
}
const REC_SEED_RE = /(?:^|[^A-Z0-9-])ISLE-673(?=$|[^A-Z0-9-])/;
function isRecommendedRunBaseContext() {
  const seedMatch = world?.mapSeed
    ? world.mapSeed === RECOMMENDED_RUN.mapSeed
    : REC_SEED_RE.test(typeof state.chronicle?.[0] === 'string' ? state.chronicle[0] : (state.chronicle?.[0]?.text || ''));
  return !!(
    !state.over &&
    !state.arena?.active &&
    !state.skirmish &&
    !state.campaignChapter &&
    !(state.mutators?.length) &&
    state.scenario === 'classic' &&
    getDifficultyKey() === 'normal' &&
    world?.built &&
    seedMatch
  );
}
function isRecommendedDay1Context() {
  return isRecommendedRunBaseContext() && state.day === 1;
}
function isRecommendedDay1() {
  return state.mode === 'map' && isRecommendedDay1Context();
}
function isRecommendedDay2Context() {
  return isRecommendedRunBaseContext() && state.day === 2;
}
function isRecommendedDay2() {
  return state.mode === 'map' && isRecommendedDay2Context();
}
function isFirstKingdomInvestmentOpen(st = state) {
  return !st?.barracksUpgraded && Object.keys(TOWN_BUILDINGS).every(k => !st?.buildings?.[k]);
}
function canAffordCost(res, cost) {
  if (!res || !cost) return false;
  for (const k in cost) {
    if ((res[k] || 0) < (cost[k] || 0)) return false;
  }
  return true;
}
function canAffordFirstKingdomInvestment(st = state) {
  return canAffordCost(st?.res, TOWN_BUILDINGS.city_hall?.cost) || canAffordCost(st?.res, BARRACKS_COST);
}
function getDay2TargetObjects() {
  if (!world?.objects) return { gold: null, tower: null, orc: null, boots: null, windmill: null };
  const curWeek = Math.floor((Math.max(1, Number(state.day) || 1) - 1) / 7) + 1;
  const exactGold = world.objects.get(`${REC_DAY2_COORDS.gold.x},${REC_DAY2_COORDS.gold.y}`);
  const gold = (exactGold && exactGold.kind === 'pickup' && exactGold.data?.res === 'gold') ? exactGold : null;
  const exactTower = world.objects.get(`${REC_DAY2_COORDS.tower.x},${REC_DAY2_COORDS.tower.y}`);
  const tower = (exactTower && exactTower.kind === 'landmark' && exactTower.data?.landmark === 'tower' && !exactTower.data?.visited) ? exactTower : null;
  const exactOrc = world.objects.get(`${REC_DAY2_COORDS.orc.x},${REC_DAY2_COORDS.orc.y}`);
  const orc = (exactOrc && exactOrc.kind === 'monster' && !exactOrc.data?.boss) ? exactOrc : null;
  const exactBoots = world.objects.get(`${REC_DAY2_COORDS.boots.x},${REC_DAY2_COORDS.boots.y}`);
  const boots = (exactBoots && exactBoots.kind === 'artifact' && exactBoots.data?.art === 'boots') ? exactBoots : null;
  const exactWindmill = world.objects.get(`${REC_DAY2_COORDS.windmill.x},${REC_DAY2_COORDS.windmill.y}`);
  const windmill = (exactWindmill && exactWindmill.kind === 'landmark' && exactWindmill.data?.landmark === 'windmill' && exactWindmill.data?.lastWeek !== curWeek) ? exactWindmill : null;
  return { gold, tower, orc, boots, windmill };
}
function startRecommendedGame() {
  if (_inboundSeedChallenge) {
    const cfg = _inboundSeedChallenge;
    setDifficulty(cfg.diff);
    startNewGame({
      scenario: cfg.scenario,
      heroClass: cfg.heroClass,
      mapSeed: cfg.seed,
      mutators: [...(cfg.mutators || [])],
    });
    return;
  }
  setDifficulty(RECOMMENDED_RUN.diff);
  const useSeed = isRecommendedFirstRun();
  startNewGame({
    scenario: RECOMMENDED_RUN.scenario,
    heroClass: RECOMMENDED_RUN.heroClass,
    mapSeed: useSeed ? RECOMMENDED_RUN.mapSeed : null,
    mutators: [...RECOMMENDED_RUN.mutators],
  });
}
function isTileExplored(x, y) {
  return !world?.explored || !!world.explored[x]?.[y];
}
function getDay1TargetObjects() {
  if (!world?.objects) return { guard: null, mine: null, chest: null };
  const exactGuard = world.objects.get(`${REC_DAY1_COORDS.guard.x},${REC_DAY1_COORDS.guard.y}`);
  const guard = (exactGuard && exactGuard.kind === 'monster' && !exactGuard.data?.boss) ? exactGuard : null;
  const exactMine = world.objects.get(`${REC_DAY1_COORDS.mine.x},${REC_DAY1_COORDS.mine.y}`);
  const mine = (exactMine && exactMine.kind === 'mine' && exactMine.data?.mine === 'gold') ? exactMine : null;
  const exactChest = world.objects.get(`${REC_DAY1_COORDS.chest.x},${REC_DAY1_COORDS.chest.y}`);
  const chest = (exactChest && exactChest.kind === 'pickup' && exactChest.data?.res === 'chest') ? exactChest : null;
  return { guard, mine, chest };
}
function isPathUnguarded(path) {
  if (!path?.steps?.length) return false;
  for (let i = 0; i < path.steps.length; i++) {
    const st = path.steps[i];
    if (world.guardAt(st.x, st.y)) return false;
  }
  return true;
}
function getOrdinaryTargetInfo(tx, ty) {
  if (!isTileExplored(tx, ty)) return null;
  const obj = world.objects?.get?.(`${tx},${ty}`);
  if (!obj) {
    const t = world.type?.[tx]?.[ty];
    if (!t || t === 'water' || t === 'mountain') return null;
    return { name: getLang() === 'en' ? 'Destination' : '目标地块', kind: 'tile' };
  }
  if (obj.kind === 'pickup') {
    const name = obj.data?.res === 'chest'
      ? (getLang() === 'en' ? 'Chest' : '宝箱')
      : (resName?.(obj.data?.res, obj.data?.res) || (getLang() === 'en' ? 'Resource' : '资源'));
    return { name, kind: 'pickup', obj };
  }
  if (obj.kind === 'mine' && !obj.data?.owned) {
    const m = MINES[obj.data?.mine];
    const name = mineName(obj.data?.mine, m?.name || (getLang() === 'en' ? 'Mine' : '矿场'));
    return { name, kind: 'mine', obj };
  }
  if (obj.kind === 'artifact') {
    const ak = obj.data?.art;
    const name = artifactName(ak, ARTIFACTS_FULL[ak]?.name || (getLang() === 'en' ? 'Artifact' : '宝物'));
    return { name, kind: 'artifact', obj };
  }
  if (obj.kind === 'landmark') {
    const lk = obj.data?.landmark;
    const def = LANDMARKS[lk];
    if (!def) return null;
    if (lk === 'vault' || lk === 'dragon_utopia') return null;
    const curWeek = Math.floor((Math.max(1, Number(state.day) || 1) - 1) / 7) + 1;
    if (def.once && obj.data?.visited) return null;
    if (def.weekly && obj.data?.lastWeek === curWeek) return null;
    if (lk === 'well' && obj.data?.lastDay === state.day) return null;
    if (lk === 'library' && (state.hero?.level || 1) < 4) return null;
    if (lk === 'rally_flag' && obj.data?.usedDays?.[state.hero?.id] === state.day) return null;
    if (lk === 'mana_vortex' && (state.hero?.mp || 0) >= (state.hero?.mpMax || 0) * 2) return null;
    if (Array.isArray(obj.data?.visitedHeroes) && obj.data.visitedHeroes.includes(state.hero?.id)) return null;
    const name = landmarkName(lk, def.name || (getLang() === 'en' ? 'Landmark' : '奇观'));
    return { name, kind: 'landmark', obj };
  }
  return null;
}
// ---------- Phase 18：远征测绘（世界沙盘路线规划与执行，零改存档/迷雾零泄露） ----------
const ATLAS_PLAN_CFG = Object.freeze({
  minDay: 3,
  minDirectCost: 4,
  waypointOffset: 2,
  maxExtraCost: 2,
  minExtraReveal: 6,
  maxFrontierTicks: 32,
  eps: 0.001,
});
let _atlasRouteExecuting = false;

function getAtlasDims(w = world) {
  const mw = w?.type?.length || MAP.W;
  const mh = w?.type?.[0]?.length || MAP.H;
  return { mw, mh };
}
function isAtlasInBounds(x, y, w = world) {
  const { mw, mh } = getAtlasDims(w);
  return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < mw && y >= 0 && y < mh;
}
function isAtlasTileExplored(x, y, w = world) {
  if (!isAtlasInBounds(x, y, w)) return false;
  return !w?.explored || !!w.explored[x]?.[y];
}
function isExplored3x3(x, y, w = world) {
  if (!isAtlasInBounds(x, y, w)) return false;
  const { mw, mh } = getAtlasDims(w);
  const x0 = Math.max(0, x - 1), x1 = Math.min(mw - 1, x + 1);
  const y0 = Math.max(0, y - 1), y1 = Math.min(mh - 1, y + 1);
  for (let nx = x0; nx <= x1; nx++) {
    for (let ny = y0; ny <= y1; ny++) {
      if (!isAtlasTileExplored(nx, ny, w)) return false;
    }
  }
  return true;
}
function exploredGuardAt(x, y, w = world) {
  if (!w?.objects?.get || !isAtlasInBounds(x, y, w)) return null;
  const { mw, mh } = getAtlasDims(w);
  const x0 = Math.max(0, x - 1), x1 = Math.min(mw - 1, x + 1);
  const y0 = Math.max(0, y - 1), y1 = Math.min(mh - 1, y + 1);
  for (let nx = x0; nx <= x1; nx++) {
    for (let ny = y0; ny <= y1; ny++) {
      if (!isAtlasTileExplored(nx, ny, w)) continue;
      const o = w.objects.get(`${nx},${ny}`);
      if (o && o.kind === 'monster') return o;
    }
  }
  return null;
}
function hasOtherPlayerHeroAt(x, y, w = world) {
  if (!Array.isArray(w?.playerHeroes)) return false;
  const activeIdx = Number.isInteger(w.activeHeroIdx) ? w.activeHeroIdx : -1;
  for (let i = 0; i < w.playerHeroes.length; i++) {
    const ph = w.playerHeroes[i];
    if (!ph) continue;
    if (activeIdx >= 0 ? i === activeIdx : ph === w.hero) continue;
    if (ph === w.hero) continue;
    if (ph.x === x && ph.y === y) return true;
  }
  return false;
}
function exploredPassFn(x, y, w = world) {
  if (!isAtlasInBounds(x, y, w)) return false;
  if (!isAtlasTileExplored(x, y, w)) return false;
  const t = w.type?.[x]?.[y];
  if (!t || t === 'water' || t === 'mountain') return false;
  const obj = w.objects?.get?.(`${x},${y}`);
  if (obj) {
    const k = obj.kind;
    if (k === 'monster' || k === 'castle' || k === 'enemyCastle') return false;
    if (k === 'enemyHero') {
      const isVis = !w.visible || !!w.visible[x]?.[y];
      if (isVis) return false;
    }
  }
  return true;
}
function getAtlasStepCost(x, y, diag, w = world) {
  const base = w?.type?.[x]?.[y] === 'forest' ? (Number(w.forestCost) || 2) : 1;
  return base * (diag ? 1.5 : 1);
}
function canUseAtlasRoutePlanner(st = state, w = world) {
  const visible = !!(
    st &&
    (Number(st.day) || 0) >= ATLAS_PLAN_CFG.minDay &&
    st.mode === 'map' &&
    !st.over &&
    !st.arena?.active &&
    !st.skirmish &&
    !photoMode &&
    w?.built &&
    w?.hero
  );
  if (!visible) return { ok: false, visible: false, reason: 'unavailable' };
  if (w.moving || w.enemyTurn || w.dimDoorActive || st.hero?._sleeping || st.hero?.sleeping || w.hero?._sleeping || w.hero?.sleeping) {
    return { ok: false, visible: true, reason: 'busy' };
  }
  const qg = w.hero.queuedGoal;
  if (qg && (qg.x !== w.hero.x || qg.y !== w.hero.y)) {
    return { ok: false, visible: true, reason: 'queuedGoal' };
  }
  if ((Number(w.hero.movePoints) || 0) < 1) {
    return { ok: false, visible: true, reason: 'todayOnly' };
  }
  return { ok: true, visible: true, reason: null };
}
function getAtlasTargetInfo(tx, ty) {
  if (!world?.hero || !isAtlasInBounds(tx, ty, world)) return null;
  if (tx === world.hero.x && ty === world.hero.y) return null;
  if (!isTileExplored(tx, ty)) return null;
  if (hasOtherPlayerHeroAt(tx, ty, world)) return null;
  const obj = world.objects?.get?.(`${tx},${ty}`);
  if (obj) {
    const k = obj.kind;
    if (k === 'enemyHero') {
      if (world.visible && !world.visible[tx]?.[ty]) {
        const t = world.type?.[tx]?.[ty];
        if (!t || t === 'water' || t === 'mountain') return null;
        return { name: getLang() === 'en' ? 'Destination' : '目标地块', kind: 'tile', obj: null };
      }
      return null;
    }
    if (k === 'monster' || k === 'enemyCastle' || k === 'castle') return null;
    if (k === 'mine' && obj.data?.owned) return null;
    if (k === 'landmark') {
      const lk = obj.data?.landmark;
      if (lk === 'portal_a' || lk === 'portal_b' || lk === 'vault' || lk === 'dragon_utopia') return null;
      if (lk === 'library') {
        const def = LANDMARKS[lk];
        if (!def) return null;
        if (def.once && obj.data?.visited) return null;
        if (Array.isArray(obj.data?.visitedHeroes) && obj.data.visitedHeroes.includes(state.hero?.id)) return null;
        return {
          name: landmarkName(lk, def.name || (getLang() === 'en' ? 'Library' : '图书馆')),
          kind: 'landmark',
          obj,
        };
      }
    }
  }
  const info = getOrdinaryTargetInfo(tx, ty);
  if (!info) return null;
  return { name: info.name, kind: info.kind, obj: info.obj || null };
}
function canPreviewNextStopFromTarget(targetInfo) {
  if (!targetInfo) return false;
  if (targetInfo.kind === 'tile') return true;
  if (targetInfo.kind === 'pickup') return targetInfo.obj?.data?.res !== 'chest';
  if (targetInfo.kind === 'mine') return !targetInfo.obj?.data?.owned;
  if (targetInfo.kind === 'landmark') {
    const lk = targetInfo.obj?.data?.landmark;
    if (lk === 'windmill' || lk === 'well' || lk === 'mana_vortex') return true;
    if (lk === 'obelisk') {
      const visited = Number(state.obelisksVisited) || 0;
      const total = Number(state.obeliskTotal) || 3;
      return (visited + 1) < total;
    }
  }
  return false;
}
function computeRouteRevealMask(steps, w = world) {
  const { mw, mh } = getAtlasDims(w);
  const mask = new Uint8Array(mw * mh);
  if (!Array.isArray(steps) || !steps.length || !Array.isArray(w?.explored) || !w.explored.length) {
    return { mask, count: 0 };
  }
  const r = Math.max(0, Number(w.sightRadius) || 0);
  const r2 = r * r;
  let count = 0;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (!st || !isAtlasInBounds(st.x, st.y, w)) continue;
    const cx = st.x, cy = st.y;
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(mw - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(mh - 1, Math.ceil(cy + r));
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx;
      const dx2 = dx * dx;
      const expCol = w.explored[x];
      const base = x * mh;
      for (let y = y0; y <= y1; y++) {
        const dy = y - cy;
        if (dx2 + dy * dy <= r2) {
          if (!expCol?.[y]) {
            const idx = base + y;
            if (!mask[idx]) {
              mask[idx] = 1;
              count++;
            }
          }
        }
      }
    }
  }
  return { mask, count };
}
function countRouteReveal(steps, w = world) {
  return computeRouteRevealMask(steps, w).count;
}
function isAtlasRouteEligible(path, target, opts = null) {
  const w = opts?.world || world;
  const eps = ATLAS_PLAN_CFG.eps;
  if (!w?.hero || !path || !Array.isArray(path.steps) || !path.steps.length || !target) {
    return { ok: false, reason: 'invalid', cost: 0, steps: [] };
  }
  const origin = opts?.origin || { x: w.hero.x, y: w.hero.y };
  if (!isAtlasInBounds(origin.x, origin.y, w) || !isAtlasInBounds(target.x, target.y, w)) {
    return { ok: false, reason: 'invalid', cost: 0, steps: [] };
  }
  const visited = new Set([`${origin.x},${origin.y}`]);
  let prevX = origin.x, prevY = origin.y;
  let liveTotal = 0;
  const outSteps = [];
  for (let i = 0; i < path.steps.length; i++) {
    const st = path.steps[i];
    if (!st || !isAtlasInBounds(st.x, st.y, w)) {
      return { ok: false, reason: 'invalid', cost: 0, steps: [] };
    }
    const dx = st.x - prevX, dy = st.y - prevY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) {
      return { ok: false, reason: 'invalid', cost: 0, steps: [] };
    }
    const k = `${st.x},${st.y}`;
    if (visited.has(k)) {
      return { ok: false, reason: 'duplicate', cost: 0, steps: [] };
    }
    visited.add(k);
    const diag = dx !== 0 && dy !== 0;
    if (
      !isAtlasTileExplored(st.x, st.y, w) ||
      (diag && (!isAtlasTileExplored(prevX, st.y, w) || !isAtlasTileExplored(st.x, prevY, w))) ||
      !isExplored3x3(st.x, st.y, w)
    ) {
      return { ok: false, reason: 'unknown', cost: 0, steps: [] };
    }
    if (!exploredPassFn(st.x, st.y, w) || (diag && (!exploredPassFn(prevX, st.y, w) || !exploredPassFn(st.x, prevY, w)))) {
      return { ok: false, reason: 'invalid', cost: 0, steps: [] };
    }
    if (exploredGuardAt(st.x, st.y, w)) {
      return { ok: false, reason: 'guard', cost: 0, steps: [] };
    }
    if (i < path.steps.length - 1) {
      const obj = w.objects?.get?.(k);
      if (obj && (obj.kind === 'landmark' || obj.kind === 'artifact' || (obj.kind === 'pickup' && obj.data?.res === 'chest'))) {
        return { ok: false, reason: 'blocked_mid', cost: 0, steps: [] };
      }
      if (hasOtherPlayerHeroAt(st.x, st.y, w)) {
        return { ok: false, reason: 'blocked_mid', cost: 0, steps: [] };
      }
    }
    const stepCost = getAtlasStepCost(st.x, st.y, diag, w);
    if (typeof st.cost !== 'number' || !Number.isFinite(st.cost) || Math.abs(st.cost - stepCost) > eps) {
      return { ok: false, reason: 'changed', cost: 0, steps: [] };
    }
    liveTotal += stepCost;
    outSteps.push({ x: st.x, y: st.y, cost: stepCost });
    prevX = st.x;
    prevY = st.y;
  }
  if (prevX !== target.x || prevY !== target.y) {
    return { ok: false, reason: 'invalid', cost: 0, steps: [] };
  }
  if (typeof path.total === 'number' && (!Number.isFinite(path.total) || Math.abs(path.total - liveTotal) > eps)) {
    return { ok: false, reason: 'changed', cost: 0, steps: [] };
  }
  const movePoints = Number.isFinite(opts?.movePoints) ? opts.movePoints : (Number(w.hero.movePoints) || 0);
  if (!opts?.allowOverBudget && liveTotal > movePoints + eps) {
    return { ok: false, reason: 'todayOnly', cost: liveTotal, steps: outSteps };
  }
  return { ok: true, reason: null, cost: liveTotal, steps: outSteps };
}
function evaluateAtlasDetour(base, candidate, opts = null) {
  if (!base || !candidate || !Array.isArray(base.steps) || !base.steps.length || !Array.isArray(candidate.steps) || !candidate.steps.length) {
    return { ok: false, extraCost: 0, extraReveal: 0, score: 0 };
  }
  const eps = ATLAS_PLAN_CFG.eps;
  const movePoints = Number.isFinite(opts?.movePoints) ? opts.movePoints : (Number(world?.hero?.movePoints) || 0);
  const baseTotal = Number(base.total);
  const candTotal = Number(candidate.total);
  const baseReveal = Number(base.revealCount);
  const candReveal = Number(candidate.revealCount);
  if (!Number.isFinite(baseTotal) || !Number.isFinite(candTotal) || !Number.isFinite(baseReveal) || !Number.isFinite(candReveal)) {
    return { ok: false, extraCost: 0, extraReveal: 0, score: 0 };
  }
  const sameSteps = base.steps.length === candidate.steps.length &&
    base.steps.every((s, idx) => s.x === candidate.steps[idx]?.x && s.y === candidate.steps[idx]?.y);
  const extraCost = candTotal - baseTotal;
  const extraReveal = candReveal - baseReveal;
  if (sameSteps || candTotal > movePoints + eps || extraCost > ATLAS_PLAN_CFG.maxExtraCost + eps || extraReveal < ATLAS_PLAN_CFG.minExtraReveal) {
    return { ok: false, extraCost, extraReveal, score: 0 };
  }
  const score = extraReveal / (Math.max(0, extraCost) + 1);
  return { ok: true, extraCost, extraReveal, score };
}
function buildAtlasFrontierTicks(directMask, detourMask, w = world) {
  const { mw, mh } = getAtlasDims(w);
  const extraMask = new Uint8Array(mw * mh);
  let extraDiffCount = 0;
  for (let i = 0; i < extraMask.length; i++) {
    if (detourMask[i] && !directMask[i]) {
      extraMask[i] = 1;
      extraDiffCount++;
    }
  }
  if (!extraDiffCount) return { extraDiffCount: 0, extraFrontierTicks: [] };
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const candidates = [];
  for (let x = 0; x < mw; x++) {
    for (let y = 0; y < mh; y++) {
      if (!isAtlasTileExplored(x, y, w)) continue;
      for (let d = 0; d < 4; d++) {
        const dx = dirs[d][0], dy = dirs[d][1];
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || nx >= mw || ny < 0 || ny >= mh) continue;
        if (extraMask[nx * mh + ny]) {
          candidates.push({ x, y, dx, dy });
          break;
        }
      }
    }
  }
  const maxTicks = ATLAS_PLAN_CFG.maxFrontierTicks;
  if (candidates.length <= maxTicks) {
    return { extraDiffCount, extraFrontierTicks: candidates };
  }
  const picked = [];
  for (let i = 0; i < maxTicks; i++) {
    picked.push(candidates[Math.floor((i * candidates.length) / maxTicks)]);
  }
  return { extraDiffCount, extraFrontierTicks: picked };
}
function buildAtlasRouteOptions(tx, ty) {
  const avail = canUseAtlasRoutePlanner();
  if (!avail.ok) return { ok: false, reason: avail.reason || 'unavailable' };
  const hx = world.hero.x, hy = world.hero.y;
  const targetInfo = getAtlasTargetInfo(tx, ty);
  if (!targetInfo) {
    if (isAtlasInBounds(tx, ty, world) && !(tx === hx && ty === hy) && !isTileExplored(tx, ty)) {
      return { ok: false, reason: 'unknown' };
    }
    return { ok: false, reason: 'invalid' };
  }
  if (!isExplored3x3(tx, ty, world)) return { ok: false, reason: 'unknown' };
  if (exploredGuardAt(tx, ty, world)) return { ok: false, reason: 'guard' };

  const movePoints = Number(world.hero.movePoints) || 0;
  const rawDirect = world.findPath(hx, hy, tx, ty, exploredPassFn);
  if (!rawDirect || !Array.isArray(rawDirect.steps) || !rawDirect.steps.length) {
    return { ok: false, reason: 'invalid' };
  }
  const directCheck = isAtlasRouteEligible(rawDirect, { x: tx, y: ty }, { movePoints, origin: { x: hx, y: hy } });
  if (!directCheck.ok) return { ok: false, reason: directCheck.reason };

  const directMaskObj = computeRouteRevealMask(directCheck.steps, world);
  const direct = {
    kind: 'direct',
    steps: directCheck.steps,
    total: directCheck.cost,
    revealCount: directMaskObj.count,
    extraCost: 0,
    extraReveal: 0,
    score: 0,
    waypoint: null,
  };

  let bestDetour = null;
  let bestDetourMask = null;
  if (direct.total >= ATLAS_PLAN_CFG.minDirectCost - ATLAS_PLAN_CFG.eps) {
    let mid = direct.steps[0];
    let acc = 0;
    const half = direct.total / 2;
    for (let i = 0; i < direct.steps.length; i++) {
      acc += direct.steps[i].cost;
      if (acc >= half - ATLAS_PLAN_CFG.eps) { mid = direct.steps[i]; break; }
    }
    const off = ATLAS_PLAN_CFG.waypointOffset;
    const offsets = [[off, 0], [-off, 0], [0, off], [0, -off]];
    const EPS_CMP = 1e-9;
    for (let oi = 0; oi < offsets.length; oi++) {
      const wx = mid.x + offsets[oi][0];
      const wy = mid.y + offsets[oi][1];
      if (!isAtlasInBounds(wx, wy, world) || (wx === hx && wy === hy) || (wx === tx && wy === ty)) continue;
      if (!isExplored3x3(wx, wy, world) || !exploredPassFn(wx, wy, world) || exploredGuardAt(wx, wy, world)) continue;
      const leg1 = world.findPath(hx, hy, wx, wy, exploredPassFn);
      if (!leg1 || !Array.isArray(leg1.steps) || !leg1.steps.length) continue;
      const leg2 = world.findPath(wx, wy, tx, ty, exploredPassFn);
      if (!leg2 || !Array.isArray(leg2.steps) || !leg2.steps.length) continue;
      const combined = {
        steps: leg1.steps.concat(leg2.steps),
        total: (Number(leg1.total) || 0) + (Number(leg2.total) || 0),
      };
      const candCheck = isAtlasRouteEligible(combined, { x: tx, y: ty }, { movePoints, origin: { x: hx, y: hy } });
      if (!candCheck.ok) continue;
      const candMaskObj = computeRouteRevealMask(candCheck.steps, world);
      const candidate = {
        kind: 'detour',
        steps: candCheck.steps,
        total: candCheck.cost,
        revealCount: candMaskObj.count,
        waypoint: { x: wx, y: wy },
      };
      const ev = evaluateAtlasDetour(direct, candidate, { movePoints });
      if (!ev.ok) continue;
      const better = !bestDetour
        || ev.score > bestDetour.score + EPS_CMP
        || (Math.abs(ev.score - bestDetour.score) <= EPS_CMP && (
          ev.extraCost < bestDetour.extraCost - EPS_CMP
          || (Math.abs(ev.extraCost - bestDetour.extraCost) <= EPS_CMP && (
            candCheck.steps.length < bestDetour.steps.length
            || (candCheck.steps.length === bestDetour.steps.length && (
              wx < bestDetour.waypoint.x
              || (wx === bestDetour.waypoint.x && wy < bestDetour.waypoint.y)
            ))
          ))
        ));
      if (better) {
        bestDetour = {
          ...candidate,
          extraCost: ev.extraCost,
          extraReveal: ev.extraReveal,
          score: ev.score,
        };
        bestDetourMask = candMaskObj.mask;
      }
    }
  }

  const frontier = bestDetourMask
    ? buildAtlasFrontierTicks(directMaskObj.mask, bestDetourMask, world)
    : { extraDiffCount: 0, extraFrontierTicks: [] };
  const heroIdx = Number.isInteger(world.activeHeroIdx)
    ? world.activeHeroIdx
    : (Number.isInteger(state.activeHeroIdx) ? state.activeHeroIdx : 0);
  return {
    ok: true,
    reason: null,
    heroIdx,
    heroId: state.hero?.id ?? world.hero?.id ?? 'main',
    day: state.day,
    movePoints: world.hero.movePoints,
    origin: { x: hx, y: hy },
    target: { x: tx, y: ty },
    targetKind: targetInfo.kind,
    canPreviewNext: canPreviewNextStopFromTarget(targetInfo),
    direct,
    detour: bestDetour,
    extraDiffCount: frontier.extraDiffCount,
    extraFrontierTicks: frontier.extraFrontierTicks,
  };
}
function evaluateAtlasNextStop(plan, nextX, nextY) {
  if (!plan?.ok || !plan.canPreviewNext || !plan.target || !plan.direct) {
    return { ok: false, reason: 'invalid' };
  }
  if (!isAtlasInBounds(nextX, nextY, world) || (nextX === plan.target.x && nextY === plan.target.y)) {
    return { ok: false, reason: 'invalid' };
  }
  if (!isTileExplored(nextX, nextY)) return { ok: false, reason: 'unknown' };
  const targetInfo = getAtlasTargetInfo(nextX, nextY);
  if (!targetInfo) return { ok: false, reason: 'invalid' };
  if (!isExplored3x3(nextX, nextY, world)) return { ok: false, reason: 'unknown' };
  if (exploredGuardAt(nextX, nextY, world)) return { ok: false, reason: 'guard' };

  const path = world.findPath(plan.target.x, plan.target.y, nextX, nextY, exploredPassFn);
  if (!path || !Array.isArray(path.steps) || !path.steps.length) {
    return { ok: false, reason: 'invalid' };
  }
  const check = isAtlasRouteEligible(path, { x: nextX, y: nextY }, { allowOverBudget: true, origin: plan.target });
  if (!check.ok) return { ok: false, reason: check.reason };

  const calcReach = (route) => {
    const remAfterFirst = Math.max(0, Number(plan.movePoints) - Number(route.total));
    const deficitRaw = check.cost - remAfterFirst;
    return {
      remAfterFirst,
      deficit: Math.max(0, deficitRaw),
      reachable: deficitRaw <= ATLAS_PLAN_CFG.eps,
    };
  };
  return {
    ok: true,
    reason: null,
    target: { x: nextX, y: nextY },
    steps: check.steps,
    total: check.cost,
    direct: calcReach(plan.direct),
    detour: plan.detour ? calcReach(plan.detour) : null,
  };
}
function executeAtlasRoute(plan, selectedKind = 'direct', opts = null) {
  if (_atlasRouteExecuting) return { ok: false, reason: 'busy' };
  if (!plan?.ok || !plan.origin || !plan.target || !plan.direct) return { ok: false, reason: 'changed' };
  const route = selectedKind === 'detour'
    ? plan.detour
    : (selectedKind === 'direct' ? plan.direct : null);
  if (!route || !Array.isArray(route.steps) || !route.steps.length) return { ok: false, reason: 'changed' };
  if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || photoMode) {
    return { ok: false, reason: 'changed' };
  }
  const modalOpen = !!ui.isModalOpen?.();
  if (modalOpen) {
    const allowAtlasModal = !!(opts?.fromAtlas && (typeof document === 'undefined' || !document.getElementById || document.getElementById('wm-canvas')));
    if (!allowAtlasModal) return { ok: false, reason: 'changed' };
  }
  if (!world?.built || !world?.hero || world.moving || world.enemyTurn || world.dimDoorActive) {
    return { ok: false, reason: 'changed' };
  }
  const liveHeroIdx = Number.isInteger(world.activeHeroIdx)
    ? world.activeHeroIdx
    : (Number.isInteger(state.activeHeroIdx) ? state.activeHeroIdx : 0);
  const liveHeroId = state.hero?.id ?? world.hero?.id ?? 'main';
  if (plan.heroIdx !== liveHeroIdx || plan.heroId !== liveHeroId || plan.day !== state.day) {
    return { ok: false, reason: 'changed' };
  }
  if (state.hero?._sleeping || state.hero?.sleeping || world.hero?._sleeping || world.hero?.sleeping) {
    return { ok: false, reason: 'changed' };
  }
  if (world.hero.x !== plan.origin.x || world.hero.y !== plan.origin.y) {
    return { ok: false, reason: 'changed' };
  }
  const qg = world.hero.queuedGoal;
  if (qg && (qg.x !== world.hero.x || qg.y !== world.hero.y)) {
    return { ok: false, reason: 'queuedGoal' };
  }
  const liveTarget = getAtlasTargetInfo(plan.target.x, plan.target.y);
  if (!liveTarget || (plan.targetKind && liveTarget.kind !== plan.targetKind)) {
    return { ok: false, reason: 'changed' };
  }

  const eps = ATLAS_PLAN_CFG.eps;
  const visited = new Set([`${world.hero.x},${world.hero.y}`]);
  let prevX = world.hero.x, prevY = world.hero.y;
  let liveTotal = 0;
  const validatedSteps = [];
  for (let i = 0; i < route.steps.length; i++) {
    const st = route.steps[i];
    if (!st || !isAtlasInBounds(st.x, st.y, world)) return { ok: false, reason: 'changed' };
    const dx = st.x - prevX, dy = st.y - prevY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== 1) return { ok: false, reason: 'changed' };
    const k = `${st.x},${st.y}`;
    if (visited.has(k)) return { ok: false, reason: 'changed' };
    visited.add(k);
    const diag = dx !== 0 && dy !== 0;
    if (
      !isExplored3x3(st.x, st.y, world) ||
      !exploredPassFn(st.x, st.y, world) ||
      !world.passable(st.x, st.y) ||
      (diag && (
        !exploredPassFn(prevX, st.y, world) || !exploredPassFn(st.x, prevY, world) ||
        !world.passable(prevX, st.y) || !world.passable(st.x, prevY)
      )) ||
      world.guardAt(st.x, st.y)
    ) {
      return { ok: false, reason: 'changed' };
    }
    if (i < route.steps.length - 1) {
      const obj = world.objects?.get?.(k);
      if (obj && (obj.kind === 'landmark' || obj.kind === 'artifact' || (obj.kind === 'pickup' && obj.data?.res === 'chest'))) {
        return { ok: false, reason: 'changed' };
      }
      if (hasOtherPlayerHeroAt(st.x, st.y, world)) {
        return { ok: false, reason: 'changed' };
      }
    }
    const stepCost = getAtlasStepCost(st.x, st.y, diag, world);
    if (typeof st.cost !== 'number' || !Number.isFinite(st.cost) || Math.abs(st.cost - stepCost) > eps) {
      return { ok: false, reason: 'changed' };
    }
    liveTotal += stepCost;
    validatedSteps.push({ x: st.x, y: st.y, cost: stepCost });
    prevX = st.x;
    prevY = st.y;
  }
  if (prevX !== plan.target.x || prevY !== plan.target.y) return { ok: false, reason: 'changed' };
  if (Math.abs(liveTotal - Number(route.total)) > eps) return { ok: false, reason: 'changed' };
  if ((Number(world.hero.movePoints) || 0) < liveTotal - eps) return { ok: false, reason: 'changed' };

  _atlasRouteExecuting = true;
  try {
    world.pending = null;
    world.walk({ steps: validatedSteps, total: liveTotal });
  } finally {
    _atlasRouteExecuting = false;
  }
  return { ok: true, kind: selectedKind, total: liveTotal, steps: validatedSteps };
}
function summarizePathEnRouteLoot(steps, opts = null) {
  let gold = 0, wood = 0, ore = 0, chests = 0, count = 0;
  if (!Array.isArray(steps) || !steps.length) {
    return { gold, wood, ore, chests, count, hasGain: false, resourceScore: 0 };
  }
  const movePoints = opts && Number.isFinite(opts.movePoints)
    ? opts.movePoints
    : (world?.hero?.movePoints ?? 0);
  const targetTile = opts?.targetTile || null;
  const seen = new Set();
  let acc = 0;
  for (let i = 0; i < steps.length; i++) {
    const st = steps[i];
    if (!st) continue;
    acc += Number(st.cost) || 0;
    if (acc > movePoints + 0.001) break;
    if (world?.guardAt?.(st.x, st.y)) break;
    if (targetTile && st.x === targetTile.x && st.y === targetTile.y) continue;
    const key = `${st.x},${st.y}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isTileExplored(st.x, st.y)) continue;
    const o = world?.objects?.get?.(key);
    if (!o || o.kind !== 'pickup') continue;
    const res = o.data?.res;
    if (res === 'gold') {
      const a = Math.max(0, Number(o.data?.amount) || 0);
      if (a > 0) { gold += a; count++; }
    } else if (res === 'wood') {
      const a = Math.max(0, Number(o.data?.amount) || 0);
      if (a > 0) { wood += a; count++; }
    } else if (res === 'ore') {
      const a = Math.max(0, Number(o.data?.amount) || 0);
      if (a > 0) { ore += a; count++; }
    } else if (res === 'chest') {
      chests += 1;
      count++;
    }
  }
  return {
    gold, wood, ore, chests, count,
    hasGain: count > 0,
    resourceScore: (gold / 100) + (wood * 1.2) + (ore * 1.2),
  };
}
function formatPathEnRouteHtml(summary) {
  if (!summary || !summary.hasGain) return '';
  const en = getLang() === 'en';
  const parts = [];
  if (summary.gold > 0) {
    parts.push(i18nT('map.enRouteGold', en ? '+{n}g' : '+{n}金').replace('{n}', String(summary.gold)));
  }
  if (summary.wood > 0) {
    parts.push(i18nT('map.enRouteWood', en ? '+{n} Wood' : '+{n}木').replace('{n}', String(summary.wood)));
  }
  if (summary.ore > 0) {
    parts.push(i18nT('map.enRouteOre', en ? '+{n} Ore' : '+{n}矿').replace('{n}', String(summary.ore)));
  }
  if (summary.chests > 0) {
    parts.push(i18nT('map.enRouteChest', en ? 'Chest ×{n}' : '宝箱×{n}').replace('{n}', String(summary.chests)));
  }
  if (!parts.length) return '';
  return `<div class="tt-enroute">${i18nT('map.enRoute', en ? 'En route: {items}' : '顺路 {items}').replace('{items}', parts.join(' · '))}</div>`;
}
function getExploreTargetBaseScore(obj) {
  if (!obj) return 0;
  if (obj.kind === 'pickup') {
    const res = obj.data?.res;
    if (res === 'gold' || res === 'chest') return (Number(obj.data?.amount) || 0) / 100;
    if (res === 'wood' || res === 'ore') return (Number(obj.data?.amount) || 0) * 1.2;
    return 0;
  }
  if (obj.kind === 'mine' && !obj.data?.owned) return 10;
  if (obj.kind === 'landmark') {
    if (obj.data?.landmark === 'windmill') return 6;
    if (obj.data?.landmark === 'tower') return 5;
  }
  return 0;
}
function findBestDay3Exploration() {
  const day = Number(state.day) || 1;
  if (day < 3) return null;
  const isSleep = !!(state.hero?._sleeping || state.hero?.sleeping);
  const hero = world?.hero;
  const mp = hero?.movePoints || 0;
  if (isSleep || !hero || mp < 1 || !world?.objects) return null;
  const curWeek = Math.floor((Math.max(1, day) - 1) / 7) + 1;
  const candidates = [];
  for (const obj of world.objects.values()) {
    if (!obj || (obj.x === hero.x && obj.y === hero.y)) continue;
    if (!isTileExplored(obj.x, obj.y)) continue;
    let eligible = false;
    if (obj.kind === 'pickup') {
      const r = obj.data?.res;
      eligible = (r === 'gold' || r === 'wood' || r === 'ore' || r === 'chest');
    } else if (obj.kind === 'mine') {
      eligible = !obj.data?.owned;
    } else if (obj.kind === 'landmark') {
      const lk = obj.data?.landmark;
      eligible = (lk === 'windmill' && obj.data?.lastWeek !== curWeek)
        || (lk === 'tower' && !obj.data?.visited);
    }
    if (!eligible) continue;
    const info = getOrdinaryTargetInfo(obj.x, obj.y);
    if (!info) continue;
    const dx = obj.x - hero.x;
    const dy = obj.y - hero.y;
    candidates.push({ obj, info, distSq: dx * dx + dy * dy });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => (a.distSq - b.distSq) || (a.obj.y - b.obj.y) || (a.obj.x - b.obj.x));
  const shortlist = candidates.slice(0, 8);
  let best = null;
  for (let i = 0; i < shortlist.length; i++) {
    const cand = shortlist[i];
    const obj = cand.obj;
    const path = world.findPath(hero.x, hero.y, obj.x, obj.y);
    if (!path?.steps?.length) continue;
    if (path.total > 8 + 0.001 || path.total > mp + 0.001) continue;
    if (!isPathUnguarded(path)) continue;
    let blockedByMid = false;
    for (let si = 0; si < path.steps.length; si++) {
      const st = path.steps[si];
      if (!st || (st.x === obj.x && st.y === obj.y)) continue;
      const mid = world.objects.get(`${st.x},${st.y}`);
      if (mid && (mid.kind === 'landmark' || (mid.kind === 'pickup' && mid.data?.res === 'chest'))) {
        blockedByMid = true;
        break;
      }
    }
    if (blockedByMid) continue;
    if (typeof evaluateTileEnemyExposure === 'function') {
      const expRisk = evaluateTileEnemyExposure(obj.x, obj.y);
      if (expRisk && expRisk.ratio >= 0.92) continue;
    }
    const baseScore = getExploreTargetBaseScore(obj);
    const enRoute = summarizePathEnRouteLoot(path.steps, { movePoints: mp, targetTile: { x: obj.x, y: obj.y } });
    const totalScore = baseScore + enRoute.resourceScore;
    const finalScore = totalScore / (path.total + 2);
    let better = !best;
    if (!better) {
      if (finalScore > best.finalScore + 1e-9) {
        better = true;
      } else if (Math.abs(finalScore - best.finalScore) <= 1e-9) {
        if (path.total < best.path.total - 1e-9) better = true;
        else if (Math.abs(path.total - best.path.total) <= 1e-9 && totalScore > best.totalScore + 1e-9) better = true;
        else if (Math.abs(path.total - best.path.total) <= 1e-9 && Math.abs(totalScore - best.totalScore) <= 1e-9 && cand.distSq < best.distSq) better = true;
      }
    }
    if (better) {
      best = { obj, info: cand.info, path, enRoute, totalScore, finalScore, distSq: cand.distSq };
    }
  }
  if (!best) return null;
  const en = getLang() === 'en';
  const o = best.obj;
  const costStr = fmtMove1(best.path.total);
  let subText = null;
  if (best.enRoute.count > 0) {
    subText = i18nT('pa.exploreEnRouteSub', en ? 'Cost {cost} · +{n} en route' : '耗{cost} · 顺收{n}处')
      .replace('{cost}', costStr)
      .replace('{n}', String(best.enRoute.count));
  } else if (o.kind === 'pickup') {
    const r = o.data?.res;
    const amt = String(Math.max(0, Number(o.data?.amount) || 0));
    if (r === 'gold') {
      subText = i18nT('pa.exploreGoldSub', en ? 'Cost {cost} · +{n}g' : '耗{cost} · +{n}金')
        .replace('{cost}', costStr).replace('{n}', amt);
    } else if (r === 'wood') {
      subText = i18nT('pa.exploreWoodSub', en ? 'Cost {cost} · +{n} Wood' : '耗{cost} · +{n}木')
        .replace('{cost}', costStr).replace('{n}', amt);
    } else if (r === 'ore') {
      subText = i18nT('pa.exploreOreSub', en ? 'Cost {cost} · +{n} Ore' : '耗{cost} · +{n}矿')
        .replace('{cost}', costStr).replace('{n}', amt);
    } else if (r === 'chest') {
      subText = i18nT('pa.exploreChestSub', en ? 'Cost {cost} · Gold/XP' : '耗{cost} · 金/经验')
        .replace('{cost}', costStr);
    }
  } else if (o.kind === 'mine') {
    const mInc = MINES[o.data?.mine]?.income || {};
    const incStr = Object.entries(mInc).map(([k, v]) => en
      ? (k === 'gold' ? `+${v}g/d` : `+${v} ${resName(k, k === 'wood' ? 'Wood' : (k === 'ore' ? 'Ore' : k))}/d`)
      : `+${v}${{ gold: '金', wood: '木', ore: '矿' }[k] || k}/日`).join(' ');
    subText = i18nT('pa.exploreMineSub', en ? 'Cost {cost} · {inc}' : '耗{cost} · {inc}')
      .replace('{cost}', costStr).replace('{inc}', incStr);
  } else if (o.kind === 'landmark') {
    if (o.data?.landmark === 'windmill') {
      subText = i18nT('pa.exploreWindmillSub', en ? 'Cost {cost} · +250g +1W +1O' : '耗{cost} · +250金+1木+1矿')
        .replace('{cost}', costStr);
    } else if (o.data?.landmark === 'tower') {
      subText = i18nT('pa.exploreTowerSub', en ? 'Cost {cost} · Clear Fog' : '耗{cost} · 驱散迷雾')
        .replace('{cost}', costStr);
    }
  }
  const kind = o.kind === 'pickup' ? 'loot' : (o.kind === 'mine' ? 'capture' : 'visit');
  return makePrimaryAction({
    kind,
    target: { x: o.x, y: o.y },
    cost: best.path.total,
    enabled: true,
    targetName: best.info.name,
    subText,
  });
}
// ---------- Phase 12: 中后期目标链与终局收束 ----------
function computePowerRatio(foeStacks, heroArmy = state.hero?.army) {
  const myPow = armyPower(Array.isArray(heroArmy) ? heroArmy : []);
  const foePow = armyPower(Array.isArray(foeStacks) ? foeStacks : []);
  return { myPow, foePow, ratio: foePow / Math.max(1, myPow) };
}
function getMidgameThreatTier(ratio) {
  const r = Number.isFinite(ratio) ? ratio : Infinity;
  if (r < 0.92) return 'ready';
  if (r < 1.38) return 'hard';
  return 'deadly';
}
function canHeroActuallyRecruit(st = state) {
  const hero = st?.hero || st?.heroes?.[st?.activeHeroIdx || 0];
  const army = Array.isArray(hero?.army) ? hero.army : [];
  const fits = (tp) => !!tp && (army.some(a => a && a.type === tp) || army.length < 7);
  if (Array.isArray(st?.garrison)) {
    for (let i = 0; i < st.garrison.length; i++) {
      const g = st.garrison[i];
      if (g && Number(g.count) > 0 && fits(g.type)) return true;
    }
  }
  const pool = st?.barracksUpgraded
    ? [...RECRUITABLE2, ...(st?.buildings?.grail_shrine ? ['angel'] : [])]
    : RECRUITABLE;
  for (let i = 0; i < pool.length; i++) {
    const tp = pool[i];
    if (!fits(tp)) continue;
    const cost = typeof effectiveUnitCostFor === 'function' ? effectiveUnitCostFor(st, tp) : UNITS[tp]?.cost;
    if (cost && canAffordCost(st?.res, cost)) return true;
  }
  return false;
}
function findFogFrontierStep(goalTile, hero, mp) {
  if (!goalTile || !hero || !Number.isFinite(mp) || mp < 1 || !world?.explored || !world?.type) return null;
  const W = world.type.length || MAP.W;
  const H = world.type[0]?.length || MAP.H;
  const heroDistGoal = Math.hypot(goalTile.x - hero.x, goalTile.y - hero.y);
  const isBlk = (x, y) => {
    if (world.blockingAt) return !!world.blockingAt(x, y);
    const o = world.objects?.get?.(`${x},${y}`);
    return !!(o && (o.kind === 'monster' || o.kind === 'castle' || o.kind === 'enemyHero' || o.kind === 'enemyCastle'));
  };
  const candidates = [];
  for (let x = 0; x < W; x++) {
    const eCol = world.explored[x];
    const tCol = world.type[x];
    if (!eCol || !tCol) continue;
    for (let y = 0; y < H; y++) {
      if ((x === hero.x && y === hero.y) || !eCol[y]) continue;
      const t = tCol[y];
      const pass = world.passable ? world.passable(x, y) : (!!t && t !== 'water' && t !== 'mountain');
      if (!pass || isBlk(x, y) || world.guardAt?.(x, y)) continue;
      let adjUnexp = false;
      for (let dx = -1; dx <= 1 && !adjUnexp; dx++) {
        const nx = x + dx;
        if (nx < 0 || nx >= W) continue;
        for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const ny = y + dy;
          if (ny < 0 || ny >= H) continue;
          if (!world.explored[nx]?.[ny]) { adjUnexp = true; break; }
        }
      }
      if (!adjUnexp) continue;
      const dGoal = Math.hypot(goalTile.x - x, goalTile.y - y);
      if (!(dGoal < heroDistGoal - 0.5)) continue;
      candidates.push({ x, y, dGoal, distSq: (x - hero.x) ** 2 + (y - hero.y) ** 2 });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => (a.dGoal - b.dGoal) || (a.distSq - b.distSq) || (a.y - b.y) || (a.x - b.x));
  const shortlist = candidates.slice(0, 6);
  const dirKey = compassDirectionKey(goalTile.x - hero.x, goalTile.y - hero.y);
  const savedPaths = [];
  for (let i = 0; i < shortlist.length; i++) {
    const cand = shortlist[i];
    const path = world.findPath(hero.x, hero.y, cand.x, cand.y);
    if (!path?.steps?.length) continue;
    if (path.total <= mp + 0.001 && isPathUnguarded(path) && path.steps.every(st => st && isTileExplored(st.x, st.y))) {
      return { tile: { x: cand.x, y: cand.y }, cost: round1(path.total), dirKey };
    }
    savedPaths.push(path);
  }
  for (let i = 0; i < savedPaths.length; i++) {
    const steps = savedPaths[i].steps;
    let acc = 0;
    let last = null;
    for (let si = 0; si < steps.length; si++) {
      const st = steps[si];
      if (!st || !isTileExplored(st.x, st.y) || isBlk(st.x, st.y) || world.guardAt?.(st.x, st.y)) break;
      const t = world.type[st.x]?.[st.y];
      const pass = world.passable ? world.passable(st.x, st.y) : (!!t && t !== 'water' && t !== 'mountain');
      if (!pass) break;
      const sc = (Number.isFinite(st.cost) && st.cost > 0)
        ? st.cost
        : (typeof world.tileCost === 'function' ? world.tileCost(st.x, st.y) : (t === 'forest' ? (world.forestCost || 2) : 1));
      if (acc + sc > mp + 0.001) break;
      acc += sc;
      last = st;
    }
    if (last && Math.hypot(goalTile.x - last.x, goalTile.y - last.y) < heroDistGoal - 0.25) {
      return { tile: { x: last.x, y: last.y }, cost: round1(acc), dirKey };
    }
  }
  return null;
}
function findBestEnRouteGuard(goalTile, hero, mp) {
  if (!hero || !Number.isFinite(mp) || mp < 1 || !world?.objects) return null;
  const baseGoalDist = goalTile ? Math.hypot(goalTile.x - hero.x, goalTile.y - hero.y) : 0;
  const candidates = [];
  for (const o of world.objects.values()) {
    if (!o || o.kind !== 'monster' || o.data?.boss) continue;
    if (!isTileExplored(o.x, o.y)) continue;
    const pr = computePowerRatio(o.data?.stacks || []);
    if (!(pr.ratio < 0.92)) continue;
    const dist = Math.hypot(o.x - hero.x, o.y - hero.y);
    const detour = dist + (goalTile ? Math.hypot(goalTile.x - o.x, goalTile.y - o.y) - baseGoalDist : 0);
    candidates.push({ obj: o, ratio: pr.ratio, detour, distSq: (o.x - hero.x) ** 2 + (o.y - hero.y) ** 2 });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => (a.detour - b.detour) || (a.distSq - b.distSq) || (a.obj.y - b.obj.y) || (a.obj.x - b.obj.x));
  const shortlist = candidates.slice(0, 6);
  let best = null;
  for (let i = 0; i < shortlist.length; i++) {
    const c = shortlist[i];
    const adj = world.bestAdjacentTile?.(c.obj);
    if (!adj || !adj.path || adj.path.total > mp + 0.001) continue;
    if (adj.path.total > 0) {
      const steps = adj.path.steps;
      if (!steps?.length) continue;
      let intercepted = false;
      for (let si = 0; si < steps.length; si++) {
        const g = world.guardAt?.(steps[si].x, steps[si].y);
        if (g && g !== c.obj) { intercepted = true; break; }
      }
      if (intercepted) continue;
    }
    if (!best || c.detour < best.detour - 1e-9 || (Math.abs(c.detour - best.detour) <= 1e-9 && (
      adj.path.total < best.adj.path.total - 1e-9
      || (Math.abs(adj.path.total - best.adj.path.total) <= 1e-9 && (c.obj.y - best.obj.y || c.obj.x - best.obj.x) < 0)
    ))) {
      best = { obj: c.obj, adj, ratio: c.ratio, detour: c.detour };
    }
  }
  return best ? { obj: best.obj, adj: best.adj, ratio: best.ratio } : null;
}
function getUrgentEnemyInterceptAction(midObj = null) {
  if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || state.won) return null;
  if ((Number(state.day) || 1) < 4 || midObj?.stage === 'boss') return null;
  if (!world?.built || !world?.hero || !!(state.hero?._sleeping || state.hero?.sleeping)) return null;
  const mp = world.hero.movePoints || 0;
  if (mp < 1 || world.hero.queuedGoal) return null;
  if (typeof getEnemyHeroForecast !== 'function' || !Array.isArray(world.enemyHeroes)) return null;
  let best = null;
  for (const eh of world.enemyHeroes) {
    if (!isEnemyHeroVisibleLive(eh, world)) continue;
    const fc = getEnemyHeroForecast(eh);
    if (!fc) continue;
    if (fc.state !== 'raid_mine' && fc.state !== 'engage' && fc.state !== 'standby' && fc.state !== 'chase' && fc.state !== 'defend') continue;
    if ((fc.state === 'chase' || fc.state === 'defend') && (fc.etaTurns == null || fc.etaTurns > 2)) continue;
    if (fc.ratio >= 0.92) continue;
    const adj = typeof world.bestAdjacentTile === 'function' ? world.bestAdjacentTile(eh) : null;
    if (!adj?.path || adj.path.total > mp + 0.001) continue;
    let guarded = false;
    const steps = Array.isArray(adj.path.steps) ? adj.path.steps : [];
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      if (!s) continue;
      const g = typeof world.guardAt === 'function' ? world.guardAt(s.x, s.y) : null;
      if (g && g !== eh) { guarded = true; break; }
    }
    if (guarded) continue;
    const prio = fc.state === 'raid_mine' ? (fc.etaTurns === 1 ? 4 : 3) : fc.state === 'engage' ? 2 : 1;
    const cand = { eh, fc, adj, prio };
    if (
      !best
      || cand.prio > best.prio
      || (cand.prio === best.prio && cand.adj.path.total < best.adj.path.total - 1e-9)
      || (cand.prio === best.prio && Math.abs(cand.adj.path.total - best.adj.path.total) <= 1e-9 && cand.fc.ratio < best.fc.ratio - 1e-9)
      || (cand.prio === best.prio && Math.abs(cand.adj.path.total - best.adj.path.total) <= 1e-9 && Math.abs(cand.fc.ratio - best.fc.ratio) <= 1e-9 && (cand.eh.y - best.eh.y) < 0)
      || (cand.prio === best.prio && Math.abs(cand.adj.path.total - best.adj.path.total) <= 1e-9 && Math.abs(cand.fc.ratio - best.fc.ratio) <= 1e-9 && cand.eh.y === best.eh.y && (cand.eh.x - best.eh.x) < 0)
    ) {
      best = cand;
    }
  }
  if (!best) return null;
  const en = getLang() === 'en';
  const rawName = best.eh.data?.name || '暗影领主';
  const dispName = en ? enemyNameLabel(rawName, 'Shadow Lord') : rawName.slice(0, 6);
  const costStr = fmtMove1(best.adj.path.total);
  const isNow = best.adj.path.total <= 0.001;
  let subText;
  if (best.fc.state === 'raid_mine') {
    const rawM = best.fc.mineKind ? (MINES[best.fc.mineKind]?.name || (en ? 'Mine' : '矿场')) : (best.fc.mineName || (en ? 'Mine' : '矿场'));
    const mLabel = best.fc.mineKind && typeof mineName === 'function' ? mineName(best.fc.mineKind, rawM) : rawM;
    subText = i18nT(isNow ? 'pa.interceptRaidNow' : 'pa.interceptRaidSub', isNow
      ? (en ? 'Engage · Guard {mine}' : '立即接战 · 护住{mine}')
      : (en ? 'Move {cost} · Guard {mine}' : '移动 {cost} · 护住{mine}'))
      .replace('{cost}', costStr)
      .replace('{mine}', mLabel);
  } else if (best.fc.state === 'standby') {
    subText = i18nT(isNow ? 'pa.interceptStandbyNow' : 'pa.interceptStandbySub', isNow
      ? (en ? 'Engage · First Strike' : '立即接战 · 趁待命先手')
      : (en ? 'Move {cost} · First Strike' : '移动 {cost} · 趁待命先手'))
      .replace('{cost}', costStr);
  } else {
    subText = i18nT(isNow ? 'pa.interceptNow' : 'pa.interceptSub', isNow
      ? (en ? 'Engage · Strike First' : '立即接战 · 先手歼敌')
      : (en ? 'Move {cost} · Strike First' : '移动 {cost} · 先手歼敌'))
      .replace('{cost}', costStr);
  }
  return makePrimaryAction({
    kind: 'fight',
    target: { x: best.eh.x, y: best.eh.y },
    cost: best.adj.path.total,
    enabled: true,
    targetName: dispName,
    label: i18nT('pa.intercept', en ? 'Intercept {name}' : '拦截 {name}').replace('{name}', dispName),
    subText,
  });
}
function getMidgameCacheSig() {
  const garCount = (state.garrison || []).reduce((s, g) => s + Math.max(0, g?.count || 0), 0);
  const myPow = Math.round(armyPower(state.hero?.army || []));
  let bossBit = 0;
  let bossPow = 0;
  let ecMask = 0;
  let ecPowSum = 0;
  if (world?.objects) {
    for (const o of world.objects.values()) {
      if (!o) continue;
      if (o.kind === 'monster' && o.data?.boss) {
        if (isTileExplored(o.x, o.y)) bossBit = 1;
        bossPow = Math.round(armyPower(o.data?.stacks || []));
      } else if (o.kind === 'enemyCastle') {
        ecMask = ecMask * 2 + (isTileExplored(o.x, o.y) ? 1 : 0);
        ecPowSum += armyPower(o.data?.stacks || []);
      }
    }
  }
  let visEnemySig = '';
  if (Array.isArray(world?.enemyHeroes) && world.enemyHeroes.length) {
    const parts = [];
    const sb = typeof _enemySpawnStandby !== 'undefined' ? _enemySpawnStandby : null;
    for (const eh of world.enemyHeroes) {
      if (!eh || eh.kind !== 'enemyHero') continue;
      if (world.objects?.get?.(`${eh.x},${eh.y}`) !== eh) continue;
      if (world.visible?.[eh.x]?.[eh.y] !== true) continue;
      const sbBit = sb?.has?.(eh) ? 1 : 0;
      parts.push(`${eh.x},${eh.y},${Math.round(armyPower(eh.data?.stacks || []))},${sbBit}`);
    }
    if (parts.length) {
      parts.sort();
      visEnemySig = parts.join(';');
    }
  }
  return `${state.won ? 1 : 0}:${myPow}:${bossBit}:${bossPow}:${ecMask}:${Math.round(ecPowSum)}:${canHeroActuallyRecruit(state) ? 1 : 0}:${garCount}:${visEnemySig}`;
}
function getMidgameObjective() {
  if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || !world?.built || !world?.hero) {
    return null;
  }
  if (state.won) {
    return {
      stage: 'roam',
      won: true,
      suppressGeneralExplore: true,
      bossExplored: true,
      bossRatio: null,
      threatTier: null,
      dirKey: null,
      castleName: null,
      targetKind: 'roam',
      locateTarget: null,
      action: null,
    };
  }
  const day = Number(state.day) || 1;
  if (day < 4) return null;
  const en = getLang() === 'en';
  const hero = world.hero;
  const mp = hero.movePoints || 0;
  const isSleep = !!(state.hero?._sleeping || state.hero?.sleeping);
  const canAct = !isSleep && mp >= 1;
  let bossObj = null;
  const enemyCastles = [];
  const ownedCastles = [];
  if (world.objects) {
    for (const o of world.objects.values()) {
      if (!o) continue;
      if (o.kind === 'monster' && o.data?.boss) bossObj = o;
      else if (o.kind === 'enemyCastle') enemyCastles.push(o);
      else if (o.kind === 'castle') ownedCastles.push(o);
    }
  }
  const bossExplored = !!(bossObj && isTileExplored(bossObj.x, bossObj.y));
  const bossRatio = bossExplored ? computePowerRatio(bossObj.data?.stacks || []).ratio : null;
  const bossTier = bossExplored ? getMidgameThreatTier(bossRatio) : null;
  const bossTile = bossObj ? { x: bossObj.x, y: bossObj.y } : (world.bossPos ? { x: world.bossPos.x, y: world.bossPos.y } : null);
  const capturedCount = Number(state.capturedCastles) || 0;

  // Priority 1: 黑龙决战
  if (bossObj && bossExplored && bossRatio < 0.92) {
    const bossAdj = world.bestAdjacentTile?.(bossObj);
    let action = null;
    if (bossAdj && canAct) {
      const costVal = bossAdj.path?.total ?? 0;
      action = makePrimaryAction({
        kind: 'boss',
        target: { x: bossObj.x, y: bossObj.y },
        cost: costVal,
        enabled: true,
        targetName: en ? 'Black Dragon Lair' : '黑龙巢穴',
        label: i18nT('pa.boss', en ? 'Face Black Dragon' : '决战黑龙巢穴'),
        subText: costVal === 0
          ? i18nT('pa.bossSubNow', en ? 'Engage · Final Battle' : '立即接战 · 击败即通关')
          : i18nT('pa.bossSub', en ? 'Move {cost} · Final Battle' : '移动 {cost} · 击败即通关').replace('{cost}', fmtMove1(costVal)),
      });
    }
    return {
      stage: 'boss',
      won: false,
      suppressGeneralExplore: true,
      bossExplored: true,
      bossRatio,
      threatTier: 'ready',
      dirKey: null,
      castleName: null,
      targetKind: 'boss',
      locateTarget: { x: bossObj.x, y: bossObj.y, explored: true },
      action,
    };
  }

  // Priority 2: 夺取据点（第4–7天且尚未攻占敌堡）
  if (day >= 4 && day <= 7 && capturedCount === 0 && enemyCastles.length) {
    const readyEC = [];
    for (let i = 0; i < enemyCastles.length; i++) {
      const ec = enemyCastles[i];
      if (!isTileExplored(ec.x, ec.y)) continue;
      const ratio = computePowerRatio(ec.data?.stacks || []).ratio;
      if (ratio < 0.92) {
        readyEC.push({ ec, ratio, distSq: (ec.x - hero.x) ** 2 + (ec.y - hero.y) ** 2 });
      }
    }
    if (readyEC.length) {
      readyEC.sort((a, b) => (a.distSq - b.distSq) || (a.ec.y - b.ec.y) || (a.ec.x - b.ec.x));
      const shortlist = readyEC.slice(0, 6);
      let best = null;
      for (let i = 0; i < shortlist.length; i++) {
        const c = shortlist[i];
        const adj = world.bestAdjacentTile?.(c.ec);
        if (!adj || !adj.path) continue;
        const tot = adj.path.total;
        if (!best
          || tot < best.tot - 1e-9
          || (Math.abs(tot - best.tot) <= 1e-9 && (
            c.ratio < best.ratio - 1e-9
            || (Math.abs(c.ratio - best.ratio) <= 1e-9 && (
              c.distSq < best.distSq
              || (c.distSq === best.distSq && ((c.ec.y - best.ec.y) || (c.ec.x - best.ec.x)) < 0)
            ))
          ))) {
          best = { ec: c.ec, ratio: c.ratio, distSq: c.distSq, adj, tot };
        }
      }
      if (best) {
        const bestEC = best.ec;
        const shortFort = (bestEC.data?.name || i18nT('pa.siegeDefault', '暗黑堡垒')).slice(0, 6);
        let action = null;
        if (canAct) {
          action = makePrimaryAction({
            kind: 'siege',
            target: { x: bestEC.x, y: bestEC.y },
            cost: best.tot,
            enabled: true,
            targetName: en ? i18nT('pa.siegeDefault', 'Enemy Fort') : shortFort,
            label: i18nT('pa.siege', en ? 'Siege {name}' : '攻占{name}').replace('{name}', en ? 'Enemy Fort' : shortFort),
            subText: best.tot === 0
              ? i18nT('pa.siegeSubNow', en ? 'Siege Now · +500g/d' : '立即攻城 · 日增500金')
              : i18nT('pa.siegeSub', en ? 'Move {cost} · +500g/d' : '移动 {cost} · 日增500金').replace('{cost}', fmtMove1(best.tot)),
          });
        }
        return {
          stage: 'siege',
          won: false,
          suppressGeneralExplore: false,
          bossExplored,
          bossRatio,
          threatTier: bossTier,
          dirKey: (!bossExplored && bossTile) ? compassDirectionKey(bossTile.x - hero.x, bossTile.y - hero.y) : null,
          castleName: bestEC.data?.name || null,
          targetKind: 'enemyCastle',
          locateTarget: { x: bestEC.x, y: bestEC.y, explored: true },
          action,
        };
      }
    }
  }

  // Priority 3: 整军推进
  const dirKey = (!bossExplored && bossTile) ? compassDirectionKey(bossTile.x - hero.x, bossTile.y - hero.y) : null;
  let nearestCastle = null;
  if ((canAct || !bossTile) && ownedCastles.length) {
    const cList = ownedCastles.map(c => ({ c, distSq: (c.x - hero.x) ** 2 + (c.y - hero.y) ** 2 }))
      .sort((a, b) => (a.distSq - b.distSq) || (a.c.y - b.c.y) || (a.c.x - b.c.x))
      .slice(0, 6);
    let bestC = null;
    for (let i = 0; i < cList.length; i++) {
      const adj = world.bestAdjacentTile?.(cList[i].c);
      if (!adj || !adj.path) continue;
      const tot = adj.path.total;
      if (!bestC
        || tot < bestC.tot - 1e-9
        || (Math.abs(tot - bestC.tot) <= 1e-9 && (
          cList[i].distSq < bestC.distSq
          || (cList[i].distSq === bestC.distSq && ((cList[i].c.y - bestC.c.y) || (cList[i].c.x - bestC.c.x)) < 0)
        ))) {
        bestC = { c: cList[i].c, distSq: cList[i].distSq, tot };
      }
    }
    nearestCastle = bestC?.c || null;
  }
  const locateTarget = (bossObj && bossExplored)
    ? { x: bossObj.x, y: bossObj.y, explored: true }
    : (bossTile ? { x: bossTile.x, y: bossTile.y, explored: false }
      : (nearestCastle ? { x: nearestCastle.x, y: nearestCastle.y, explored: isTileExplored(nearestCastle.x, nearestCastle.y) } : null));
  let targetKind = (bossObj && bossExplored) ? 'boss' : (bossTile ? 'fog' : (nearestCastle ? 'castle' : null));
  let action = null;
  if (canAct) {
    const canRecruit = canHeroActuallyRecruit(state) && !!nearestCastle;
    const isTooStrong = (bossObj && bossExplored && bossRatio >= 0.92)
      || (day <= 7 && capturedCount === 0 && enemyCastles.some(ec => isTileExplored(ec.x, ec.y) && computePowerRatio(ec.data?.stacks || []).ratio >= 0.92));
    const mkReinforce = () => {
      targetKind = 'castle';
      const sub = bossTier === 'deadly'
        ? i18nT('pa.threatDeadlySub', en ? 'Deadly · Reinforce' : '极危 · 优先补兵')
        : bossTier === 'hard'
          ? i18nT('pa.threatHardSub', en ? 'Rival · Build Army' : '劲敌 · 建议整军')
          : i18nT('pa.reinforceSub', en ? '0 MP · Recruit Troops' : '0 步 · 城堡招兵增援');
      return makePrimaryAction({
        kind: 'reinforce',
        target: { x: nearestCastle.x, y: nearestCastle.y },
        cost: 0,
        enabled: true,
        targetName: nearestCastle.data?.name || (en ? 'Castle' : '城堡'),
        label: i18nT('pa.reinforce', en ? 'Reinforce Army' : '回城整军补兵'),
        subText: sub,
      });
    };
    const mkGuard = (g) => {
      targetKind = 'monster';
      const gCost = fmtMove1(g.adj.path.total);
      const rew = Math.max(0, Number(g.obj.data?.reward) || 0);
      const sub = (bossTier === 'deadly' || bossTier === 'hard')
        ? i18nT('pa.clearGuardBuildSub', en ? 'Move {cost} · Build Army' : '移动 {cost} · 整军练兵').replace('{cost}', gCost)
        : i18nT('pa.clearGuardSub', en ? 'Move {cost} · +{n}g' : '移动 {cost} · 战利+{n}金').replace('{cost}', gCost).replace('{n}', String(rew));
      return makePrimaryAction({
        kind: 'fight',
        target: { x: g.obj.x, y: g.obj.y },
        cost: g.adj.path.total,
        enabled: true,
        targetName: g.obj.data?.name || null,
        label: i18nT('pa.clearGuard', en ? 'Clear Route Guard' : '清除沿途守军'),
        subText: sub,
      });
    };
    const mkScout = (step) => {
      targetKind = 'fog';
      const dirLbl = i18nT('qt.dir.' + (step.dirKey || dirKey || 'N'), step.dirKey || dirKey || 'N');
      return makePrimaryAction({
        kind: 'scout',
        target: { x: step.tile.x, y: step.tile.y },
        cost: step.cost,
        enabled: true,
        label: i18nT('pa.scoutLair', en ? 'Scout {dir} · Lair' : '向{dir}探路龙巢').replace('{dir}', dirLbl),
        subText: i18nT('pa.scoutSub', en ? 'Move {cost} · Clear Fog' : '移动 {cost} · 探索迷雾').replace('{cost}', fmtMove1(step.cost)),
      });
    };
    if (isTooStrong) {
      if (canRecruit) action = mkReinforce();
      else {
        const g = findBestEnRouteGuard(bossTile, hero, mp);
        if (g) action = mkGuard(g);
        else if (!bossExplored && bossTile) {
          const step = findFogFrontierStep(bossTile, hero, mp);
          if (step) action = mkScout(step);
        }
      }
    } else if (!bossExplored) {
      const step = bossTile ? findFogFrontierStep(bossTile, hero, mp) : null;
      if (step) action = mkScout(step);
      else {
        const g = findBestEnRouteGuard(bossTile, hero, mp);
        if (g) action = mkGuard(g);
        else if (canRecruit) action = mkReinforce();
      }
    }
  }
  return {
    stage: 'buildup',
    won: false,
    suppressGeneralExplore: false,
    bossExplored,
    bossRatio,
    threatTier: bossTier,
    dirKey,
    castleName: null,
    targetKind,
    locateTarget,
    action,
  };
}
function openBossFinalConfirm(bossObj, { isAdjacent = true } = {}) {
  if (!bossObj) return;
  const myP = armyPower(state.hero?.army || []);
  const foeP = bossObj.data?.stacks ? armyPower(bossObj.data.stacks) : 0;
  const adj = !!isAdjacent;
  ui.openMapObjectInspect(bossObj, state, myP, foeP, {
    isAdjacent: adj,
    isFinalBossConfirm: true,
    onEngage: adj ? () => startBattle(bossObj) : null,
    growthPreview: getMonsterGrowthPreview(bossObj),
  });
}
// ---------- Phase 20: 兵临城下 · 攻城前最后一眼（纯函数预览 + 提交校验 + 统一入口） ----------
function getSiegePowerAssessment(foeStacks, heroArmy = state.hero?.army) {
  const myArmy = Array.isArray(heroArmy) ? heroArmy : [];
  const rawMyPow = armyPower(myArmy);
  const myPow = Number.isFinite(rawMyPow) && rawMyPow > 0 ? rawMyPow : 0;
  if (!Array.isArray(foeStacks) || !foeStacks.length) {
    return { myPow, foePow: 0, ratio: 0, tier: 'deadly', ready: false, gap: 0, valid: false };
  }
  const foePow = armyPower(foeStacks);
  if (foePow <= 0 || !Number.isFinite(foePow)) {
    return { myPow, foePow: 0, ratio: 0, tier: 'deadly', ready: false, gap: 0, valid: false };
  }
  if (myPow <= 0) {
    return {
      myPow: 0,
      foePow,
      ratio: foePow,
      tier: 'deadly',
      ready: false,
      gap: Math.max(1, Math.floor(foePow / 0.92) + 1),
      valid: true,
    };
  }
  const { ratio } = computePowerRatio(foeStacks, myArmy);
  const ready = ratio < 0.92;
  const gap = ready ? 0 : Math.max(1, Math.floor(foePow / 0.92 - myPow) + 1);
  const tier = ratio < 0.50 ? 'easy' : ratio < 0.92 ? 'even' : ratio < 1.38 ? 'hard' : 'deadly';
  return { myPow, foePow, ratio, tier, ready, gap, valid: true };
}
function previewSiegeDawnState(st, dailyIncome = null) {
  const cloneHero = (h) => {
    if (!h || typeof h !== 'object') {
      return { army: [], skills: {}, artifacts: [], passive: {}, mp: 0, mpMax: 0 };
    }
    return {
      ...h,
      army: Array.isArray(h.army) ? h.army.filter(a => a && typeof a === 'object').map(a => ({ ...a })) : [],
      skills: h.skills && typeof h.skills === 'object' ? { ...h.skills } : {},
      artifacts: Array.isArray(h.artifacts) ? [...h.artifacts] : [],
      passive: h.passive && typeof h.passive === 'object' ? { ...h.passive } : {},
      mp: Number(h.mp) || 0,
      mpMax: Number(h.mpMax) || 0,
    };
  };
  const srcHeroes = Array.isArray(st?.heroes) && st.heroes.length ? st.heroes : (st?.hero ? [st.hero] : []);
  const heroes = srcHeroes.map(cloneHero);
  const rawIdx = Number(st?.activeHeroIdx) || 0;
  const activeHeroIdx = heroes.length ? Math.max(0, Math.min(heroes.length - 1, Math.floor(rawIdx))) : 0;
  const sim = {
    res: {
      ...(st?.res && typeof st.res === 'object' ? st.res : {}),
      gold: Number(st?.res?.gold) || 0,
      wood: Number(st?.res?.wood) || 0,
      ore: Number(st?.res?.ore) || 0,
    },
    mines: st?.mines && typeof st.mines === 'object' ? { ...st.mines } : {},
    buildings: st?.buildings && typeof st.buildings === 'object' ? { ...st.buildings } : {},
    buildQueue: Array.isArray(st?.buildQueue) ? [...st.buildQueue] : [],
    barracksUpgraded: !!st?.barracksUpgraded,
    capturedCastles: Number(st?.capturedCastles) || 0,
    grailFound: !!st?.grailFound,
    day: Math.max(1, Number(st?.day) || 1) + 1,
    heroClass: st?.heroClass,
    weekEvent: st?.weekEvent && typeof st.weekEvent === 'object' ? { ...st.weekEvent } : null,
    mutators: Array.isArray(st?.mutators) ? [...st.mutators] : [],
    unlockedSpells: Array.isArray(st?.unlockedSpells) ? [...st.unlockedSpells] : [],
    garrison: Array.isArray(st?.garrison) ? st.garrison.filter(g => g && typeof g === 'object').map(g => ({ ...g })) : [],
    activeHeroIdx,
    heroes,
  };
  sim.hero = sim.heroes[sim.activeHeroIdx] || { army: [], skills: {}, artifacts: [], passive: {}, mp: 0, mpMax: 0 };
  const weekMp = Number(sim.weekEvent?.mpTemp) || 0;
  for (const h of sim.heroes) {
    h.mp = Math.max(Number(h.mp) || 0, (Number(h.mpMax) || 0) + weekMp);
  }
  const inc = dailyIncome || ui.computeDailyIncome(st) || { gold: 0, wood: 0, ore: 0 };
  sim.res.gold += Number(inc.gold) || 0;
  sim.res.wood += Number(inc.wood) || 0;
  sim.res.ore += Number(inc.ore) || 0;
  const dawnBuilt = processDawnBuildQueue(sim);
  return { simState: sim, dailyIncome: inc, dawnBuilt };
}
function previewSiegeReinforcement(st, foeStacks) {
  const plan = planSmartReinforce(st) || {};
  const baseArmy = Array.isArray(st?.hero?.army)
    ? st.hero.army
    : (Array.isArray(st?.heroes?.[st?.activeHeroIdx || 0]?.army) ? st.heroes[st.activeHeroIdx || 0].army : []);
  const mergedArmy = baseArmy.filter(a => a && typeof a === 'object').map(a => ({ ...a }));
  const items = Array.isArray(plan.items) ? plan.items.map(it => (it && typeof it === 'object' ? { ...it } : it)) : [];
  if (plan.canExecute) {
    for (const it of items) {
      if (!it || !it.type) continue;
      const cnt = Math.max(0, Math.floor(Number(it.count) || 0));
      if (cnt <= 0) continue;
      const ex = mergedArmy.find(a => a.type === it.type);
      if (ex) ex.count = (Number(ex.count) || 0) + cnt;
      else mergedArmy.push({ type: it.type, count: cnt });
    }
  }
  const afterAssess = getSiegePowerAssessment(foeStacks, mergedArmy);
  const cost = plan.cost && typeof plan.cost === 'object'
    ? { gold: Number(plan.cost.gold) || 0, wood: Number(plan.cost.wood) || 0, ore: Number(plan.cost.ore) || 0 }
    : { gold: 0, wood: 0, ore: 0 };
  return {
    canExecute: !!plan.canExecute,
    items,
    totalCount: Number(plan.totalCount) || 0,
    strategicPower: Number(plan.strategicPower) || 0,
    cost,
    afterGap: afterAssess.gap,
    afterRatio: afterAssess.ratio,
    reachesTarget: !!plan.canExecute && afterAssess.valid && afterAssess.ready,
    reason: plan.reason || '',
  };
}
function getSiegeDecisionPreview(obj, ctx = null) {
  const st = ctx?.state ?? state;
  const w = ctx?.world ?? world;
  if (!obj || obj.kind !== 'enemyCastle' || !isTileExploredIn(w, obj.x, obj.y) || w?.objects?.get?.(`${obj.x},${obj.y}`) !== obj || st?.arena?.active || st?.skirmish) {
    return null;
  }
  const foeStacks = Array.isArray(obj.data?.stacks) ? obj.data.stacks : [];
  const heroArmy = st?.hero?.army || st?.heroes?.[st?.activeHeroIdx || 0]?.army || [];
  const assessment = getSiegePowerAssessment(foeStacks, heroArmy);
  const today = previewSiegeReinforcement(st, foeStacks);
  const isNewWeekTomorrow = (Math.max(1, Number(st.day) || 1) % 7) === 0;
  let tomorrow;
  let spell = null;
  if (isNewWeekTomorrow) {
    tomorrow = {
      uncertain: true,
      canExecute: false,
      strategicPower: 0,
      cost: { gold: 0, wood: 0, ore: 0 },
      afterGap: 0,
      afterRatio: assessment.ratio,
      reachesTarget: false,
      reason: 'new_week',
    };
  } else {
    const { simState } = previewSiegeDawnState(st, ctx?.dailyIncome || null);
    tomorrow = { uncertain: false, ...previewSiegeReinforcement(simState, foeStacks) };
    spell = typeof getSiegeSpellReadiness === 'function' ? getSiegeSpellReadiness(st, simState) : null;
  }
  const hasFlyingTroops = Array.isArray(heroArmy) && heroArmy.some(a => a && Number(a.count) > 0 && !!UNITS[a.type]?.fly);
  const rewardGold = Math.max(0, Number(obj.data?.reward) || 0);
  return { assessment, today, tomorrow, spell, rewardGold, hasFlyingTroops };
}
function validateSiegeCommit(obj, snap, { requireAdjacent = true } = {}) {
  return !!(
    snap && snap.gen === _worldSessionGen &&
    state.mode === 'map' &&
    !state.over && !state.arena?.active && !state.skirmish &&
    state.activeHeroIdx === snap.heroIdx && state.hero === snap.heroRef &&
    !!world?.built && !world.moving && !world.enemyTurn &&
    !!obj && obj.kind === 'enemyCastle' && world.objects?.get?.(`${obj.x},${obj.y}`) === obj &&
    isTileExploredIn(world, obj.x, obj.y) &&
    (!requireAdjacent || !!world.adjacentTo?.(obj))
  );
}
function openSiegeDecision(obj, { isAdjacent } = {}) {
  if (state.mode !== 'map' || state.over || !world?.built || world.moving || world.enemyTurn) return false;
  const preview = getSiegeDecisionPreview(obj);
  if (!preview) return false;
  const adj = isAdjacent === undefined ? !!world?.adjacentTo?.(obj) : !!isAdjacent;
  const snap = { gen: _worldSessionGen, heroIdx: state.activeHeroIdx, heroRef: state.hero };
  let committed = false;
  ui.openMapObjectInspect(obj, state, Math.round(preview.assessment.myPow), Math.round(preview.assessment.foePow), {
    isAdjacent: adj,
    siegePreview: preview,
    castleSchedule: getEnemyCastleSchedule(obj),
    onEngage: adj ? () => {
      if (committed || !validateSiegeCommit(obj, snap, { requireAdjacent: true })) return false;
      committed = true;
      startBattle(obj);
      return true;
    } : null,
    onRecruit: adj ? () => {
      if (committed || !validateSiegeCommit(obj, snap, { requireAdjacent: false })) return false;
      committed = true;
      openCastleModal('recruit');
      return true;
    } : null,
  });
  return true;
}
function makePrimaryAction(fields) {
  return {
    kind: fields.kind,
    target: fields.target ? { x: fields.target.x, y: fields.target.y } : null,
    cost: fields.cost != null && Number.isFinite(fields.cost) ? round1(fields.cost) : null,
    deficit: fields.deficit != null && Number.isFinite(fields.deficit) ? round1(fields.deficit) : null,
    enabled: fields.enabled !== false,
    targetName: fields.targetName ?? null,
    incomeGold: fields.incomeGold != null && Number.isFinite(fields.incomeGold) ? fields.incomeGold : null,
    readyHeroesCount: Number.isFinite(fields.readyHeroesCount) ? fields.readyHeroesCount : 0,
    spellCost: fields.spellCost != null && Number.isFinite(fields.spellCost) ? fields.spellCost : null,
    label: fields.label ?? null,
    subText: fields.subText ?? null,
  };
}
function getPrimaryAction() {
  if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || ui.isModalOpen() || !world?.built || !world?.hero) {
    return null;
  }
  if (world.moving || world.enemyTurn || world.dimDoorActive) {
    return _cachedPrimaryAction ? { ..._cachedPrimaryAction, enabled: false } : null;
  }
  const en = getLang() === 'en';
  const hero = world.hero;
  const mp = hero.movePoints || 0;
  const heroMp = state.hero?.mp || 0;
  const hasteCost = ADVENTURE_SPELLS.haste_march?.cost || 4;
  const canCastHaste = heroMp >= hasteCost && state.hero?._hasteDay !== state.day;
  const isSleep = !!(state.hero?._sleeping || state.hero?.sleeping);

  // a) 玩家自主设定的跨日路线 queuedGoal 优先
  const qg = hero.queuedGoal;
  if (!isSleep && qg && Number.isFinite(qg.x) && Number.isFinite(qg.y) && (hero.x !== qg.x || hero.y !== qg.y)) {
    const targetX = qg.targetX ?? qg.x;
    const targetY = qg.targetY ?? qg.y;
    const qgTargetObj = world.objects?.get?.(`${targetX},${targetY}`);
    const isStaleOwnedMine = !!(qgTargetObj && qgTargetObj.kind === 'mine' && qgTargetObj.data?.owned);
    if (!isStaleOwnedMine) {
      const info = getOrdinaryTargetInfo(targetX, targetY);
      const path = world.findPath(hero.x, hero.y, qg.x, qg.y);
      if (path?.steps?.length > 0) {
        if (info && isPathUnguarded(path)) {
          const deficit = path.total - mp;
          if (deficit > 0.001 && deficit <= 5.001 && canCastHaste) {
            return makePrimaryAction({
              kind: 'march',
              target: { x: qg.x, y: qg.y },
              cost: path.total,
              deficit,
              enabled: true,
              targetName: info.name,
              spellCost: hasteCost,
            });
          }
        }
        if (mp >= 1) {
          const rawDeficit = path.total - mp;
          const enRoute = rawDeficit <= 0.001
            ? summarizePathEnRouteLoot(path.steps, { movePoints: mp, targetTile: { x: targetX, y: targetY } })
            : null;
          const subText = enRoute && enRoute.count > 0
            ? i18nT('pa.exploreEnRouteSub', en ? 'Cost {cost} · +{n} en route' : '耗{cost} · 顺收{n}处')
                .replace('{cost}', fmtMove1(path.total))
                .replace('{n}', String(enRoute.count))
            : null;
          return makePrimaryAction({
            kind: 'continue',
            target: { x: targetX, y: targetY },
            cost: path.total,
            deficit: rawDeficit > 0.001 ? rawDeficit : null,
            enabled: true,
            targetName: info?.name || null,
            subText,
          });
        }
      }
    }
  }

  // b) 推荐首日目标（仅检查已探索且仍然存在的目标）
  if (isRecommendedDay1()) {
    const canMove = mp >= 1 && !isSleep;
    const { guard, mine, chest } = getDay1TargetObjects();
    if (guard && isTileExplored(guard.x, guard.y)) {
      if (canMove) {
        const adj = world.bestAdjacentTile(guard);
        if (adj) {
          const st0 = guard.data?.stacks?.[0];
          const gName = st0?.type ? unitName(st0.type, UNITS[st0.type]?.name || (en ? 'Guard' : '守卫')) : (en ? 'Ghost Guard' : '幽灵守卫');
          return makePrimaryAction({
            kind: 'fight',
            target: { x: guard.x, y: guard.y },
            cost: adj.path?.total ?? null,
            enabled: true,
            targetName: gName,
          });
        }
      }
    } else if (mine && !mine.data?.owned && isTileExplored(mine.x, mine.y)) {
      const mName = mineName(mine.data?.mine, MINES[mine.data?.mine]?.name || (en ? 'Gold Mine' : '金矿'));
      const path = world.findPath(hero.x, hero.y, mine.x, mine.y);
      if (path?.steps?.length > 0) {
        if (isPathUnguarded(path)) {
          const deficit = path.total - mp;
          if (deficit > 0.001 && deficit <= 5.001 && canCastHaste) {
            return makePrimaryAction({
              kind: 'march',
              target: { x: mine.x, y: mine.y },
              cost: path.total,
              deficit,
              enabled: true,
              targetName: mName,
              spellCost: hasteCost,
            });
          }
        }
        if (canMove) {
          return makePrimaryAction({
            kind: 'capture',
            target: { x: mine.x, y: mine.y },
            cost: path.total,
            enabled: true,
            targetName: mName,
          });
        }
      }
    } else if (chest && isTileExplored(chest.x, chest.y)) {
      const cName = en ? 'Chest' : '宝箱';
      const path = world.findPath(hero.x, hero.y, chest.x, chest.y);
      if (path?.steps?.length > 0) {
        if (isPathUnguarded(path)) {
          const deficit = path.total - mp;
          if (deficit > 0.001 && deficit <= 5.001 && canCastHaste) {
            return makePrimaryAction({
              kind: 'march',
              target: { x: chest.x, y: chest.y },
              cost: path.total,
              deficit,
              enabled: true,
              targetName: cName,
              spellCost: hasteCost,
            });
          }
        }
        if (canMove) {
          return makePrimaryAction({
            kind: 'loot',
            target: { x: chest.x, y: chest.y },
            cost: path.total,
            enabled: true,
            targetName: cName,
          });
        }
      }
    }
  } else if (isRecommendedDay2() && (state.activeHeroIdx || 0) === 0) {
    const canMove = mp >= 1 && !isSleep;
    if (!isSleep && !state._day2InvestHandled && isFirstKingdomInvestmentOpen(state) && canAffordFirstKingdomInvestment(state)) {
      return makePrimaryAction({
        kind: 'invest',
        cost: 0,
        enabled: true,
        subText: i18nT('pa.investSub', en ? '0 MP · Build & Recruit' : '0 步 · 建议会/升兵营'),
      });
    }
    const { gold, tower, orc, boots, windmill } = getDay2TargetObjects();
    if (gold && tower && isTileExplored(gold.x, gold.y)) {
      const path = world.findPath(hero.x, hero.y, gold.x, gold.y);
      if (path?.steps?.length > 0) {
        if (isPathUnguarded(path)) {
          const deficit = path.total - mp;
          if (deficit > 0.001 && deficit <= 5.001 && canCastHaste) {
            return makePrimaryAction({
              kind: 'march',
              target: { x: gold.x, y: gold.y },
              cost: path.total,
              deficit,
              enabled: true,
              targetName: en ? 'Gold Pile' : '金堆',
              spellCost: hasteCost,
            });
          }
        }
        if (canMove) {
          return makePrimaryAction({
            kind: 'loot',
            target: { x: gold.x, y: gold.y },
            cost: path.total,
            enabled: true,
            targetName: en ? 'Gold Pile' : '金堆',
            subText: i18nT('pa.goldSub', en ? 'Cost {cost} · +{n}g' : '移动 {cost} · +{n} 金')
              .replace('{cost}', fmtMove1(path.total))
              .replace('{n}', String(gold.data?.amount || 700)),
          });
        }
      }
    } else if (tower && isTileExplored(tower.x, tower.y)) {
      const tName = landmarkName('tower', LANDMARKS.tower?.name || (en ? 'Watchtower' : '瞭望高塔'));
      if (!isSleep && hero.x === tower.x && hero.y === tower.y) {
        return makePrimaryAction({
          kind: 'visit',
          target: { x: tower.x, y: tower.y },
          cost: 0,
          enabled: true,
          targetName: tName,
          subText: i18nT('pa.towerSubNow', en ? 'Ascend · Clear Fog' : '立即登塔 · 驱散迷雾'),
        });
      }
      const path = world.findPath(hero.x, hero.y, tower.x, tower.y);
      if (path?.steps?.length > 0) {
        if (isPathUnguarded(path)) {
          const deficit = path.total - mp;
          if (deficit > 0.001 && deficit <= 5.001 && canCastHaste) {
            return makePrimaryAction({
              kind: 'march',
              target: { x: tower.x, y: tower.y },
              cost: path.total,
              deficit,
              enabled: true,
              targetName: tName,
              spellCost: hasteCost,
            });
          }
        }
        if (canMove) {
          return makePrimaryAction({
            kind: 'visit',
            target: { x: tower.x, y: tower.y },
            cost: path.total,
            enabled: true,
            targetName: tName,
            subText: i18nT('pa.towerSub', en ? 'Cost {cost} · Clear Fog' : '移动 {cost} · 驱散迷雾')
              .replace('{cost}', fmtMove1(path.total)),
          });
        }
      }
    } else if (orc && isTileExplored(orc.x, orc.y)) {
      const adj = world.bestAdjacentTile(orc);
      if (adj && !isSleep && (adj.path?.total === 0 || canMove)) {
        const st0 = orc.data?.stacks?.[0];
        const oName = st0?.type ? unitName(st0.type, UNITS[st0.type]?.name || (en ? 'Orc' : '兽人')) : (en ? 'Orc' : '兽人');
        const gp = getMonsterGrowthPreview(orc);
        const costVal = adj.path?.total ?? 0;
        const subText = (gp && !gp.atCap && gp.growsTomorrow && gp.deltaPct > 0)
          ? (costVal > 0
              ? i18nT('pa.raidSub', en ? 'Cost {cost} · +{pct}% tmrw' : '移动 {cost} · 明日 +{pct}%')
                  .replace('{cost}', fmtMove1(costVal))
                  .replace('{pct}', String(gp.deltaPct))
              : i18nT('pa.raidSubNow', en ? 'Engage · +{pct}% tmrw' : '立即开战 · 明日 +{pct}%')
                  .replace('{pct}', String(gp.deltaPct)))
          : null;
        return makePrimaryAction({
          kind: 'raid',
          target: { x: orc.x, y: orc.y },
          cost: costVal,
          enabled: true,
          targetName: oName,
          subText,
        });
      }
    } else if (boots && isTileExplored(boots.x, boots.y)) {
      const path = world.findPath(hero.x, hero.y, boots.x, boots.y);
      if (path?.steps?.length > 0) {
        const bName = artifactName('boots', ARTIFACTS_FULL.boots?.name || (en ? 'Boots of Speed' : '速度之靴'));
        if (isPathUnguarded(path)) {
          const deficit = path.total - mp;
          if (deficit > 0.001 && deficit <= 5.001 && canCastHaste) {
            return makePrimaryAction({
              kind: 'march',
              target: { x: boots.x, y: boots.y },
              cost: path.total,
              deficit,
              enabled: true,
              targetName: bName,
              spellCost: hasteCost,
            });
          }
        }
        if (canMove) {
          return makePrimaryAction({
            kind: 'loot',
            target: { x: boots.x, y: boots.y },
            cost: path.total,
            enabled: true,
            targetName: bName,
            subText: i18nT('pa.bootsSub', en ? 'Cost {cost} · +3 Move/d' : '移动 {cost} · 每日 +3 步')
              .replace('{cost}', fmtMove1(path.total)),
          });
        }
      }
    } else if (windmill && isTileExplored(windmill.x, windmill.y)) {
      const wName = landmarkName('windmill', LANDMARKS.windmill?.name || (en ? 'Windmill' : '风车磨坊'));
      if (!isSleep && hero.x === windmill.x && hero.y === windmill.y) {
        return makePrimaryAction({
          kind: 'visit',
          target: { x: windmill.x, y: windmill.y },
          cost: 0,
          enabled: true,
          targetName: wName,
          subText: i18nT('pa.windmillSubNow', en ? 'Claim Weekly Loot' : '立即领取每周补给'),
        });
      }
      const path = world.findPath(hero.x, hero.y, windmill.x, windmill.y);
      if (path?.steps?.length > 0) {
        const deficit = path.total - mp;
        if (isPathUnguarded(path) && deficit > 0.001 && deficit <= 5.001 && canCastHaste) {
          return makePrimaryAction({
            kind: 'march',
            target: { x: windmill.x, y: windmill.y },
            cost: path.total,
            deficit,
            enabled: true,
            targetName: wName,
            spellCost: hasteCost,
          });
        }
        if (canMove && deficit <= 0.001) {
          return makePrimaryAction({
            kind: 'visit',
            target: { x: windmill.x, y: windmill.y },
            cost: path.total,
            enabled: true,
            targetName: wName,
            subText: i18nT('pa.windmillSub', en ? 'Cost {cost} · Weekly Loot' : '移动 {cost} · 周常补给')
              .replace('{cost}', fmtMove1(path.total)),
          });
        }
      }
    }
  }

  const midObj = (typeof _sharedMidgameObjective !== 'undefined' && _sharedMidgameObjective !== undefined)
    ? _sharedMidgameObjective
    : (typeof getMidgameObjective === 'function' ? getMidgameObjective() : null);
  if (midObj?.stage !== 'boss' && typeof getUrgentEnemyInterceptAction === 'function') {
    const ia = getUrgentEnemyInterceptAction(midObj);
    if (ia) return ia;
  }
  if (midObj) {
    if (midObj.action) return midObj.action;
    if (!midObj.suppressGeneralExplore) {
      const exploreAction = findBestDay3Exploration();
      if (exploreAction) return exploreAction;
    }
  } else {
    const exploreAction = findBestDay3Exploration();
    if (exploreAction) return exploreAction;
  }

  // c) 通用行动收束：切换就绪英雄 / 结束回合
  if (mp < 1 || isSleep) {
    let readyHeroesCount = 0;
    let firstReadyIdx = -1;
    let allNonSleepingDone = true;
    const hLen = state.heroes?.length || 0;
    for (let off = 0; off < hLen; off++) {
      const i = (state.activeHeroIdx + off) % hLen;
      const hh = state.heroes[i];
      const hSleep = !!(hh?._sleeping || hh?.sleeping);
      const hMp = world.playerHeroes?.[i]?.movePoints ?? (i === state.activeHeroIdx ? mp : 0);
      if (!hSleep && hMp >= 1) {
        allNonSleepingDone = false;
        if (i !== state.activeHeroIdx) {
          readyHeroesCount++;
          if (firstReadyIdx < 0) firstReadyIdx = i;
        }
      }
    }
    if (readyHeroesCount > 0) {
      return makePrimaryAction({
        kind: 'nextHero',
        targetName: firstReadyIdx >= 0 ? heroShortName(state.heroes[firstReadyIdx]) : null,
        enabled: true,
        readyHeroesCount,
      });
    }
    if (allNonSleepingDone) {
      return makePrimaryAction({
        kind: 'endTurn',
        incomeGold: ui.computeDailyIncome(state).gold,
        enabled: true,
      });
    }
  }
  return null;
}
function previewPrimaryActionPath(show) {
  if (!show) {
    if (_paPreviewActive) {
      _paPreviewActive = false;
      if (!world?.pending && !world?.moving) {
        world?.hidePath?.();
        if (world?.hoverRing) world.hoverRing.visible = false;
        world?.setHoverTile?.(null);
      }
    }
    return;
  }
  if (
    state.mode !== 'map' ||
    state.over ||
    ui.isModalOpen?.() ||
    photoMode ||
    _controlsDragging ||
    world?.moving ||
    world?.enemyTurn ||
    world?.dimDoorActive ||
    !world?.built ||
    !_cachedPrimaryAction?.target ||
    (world?._destPinGroup?.visible && !_paPreviewActive)
  ) {
    return;
  }
  const tgt = _cachedPrimaryAction.target;
  if (!isTileExplored(tgt.x, tgt.y)) return;
  const obj = world.hoverTile?.(tgt.x, tgt.y);
  const hpNow = world.lastHoverPath;
  const isCombatTarget = !!(hpNow?.ambush || (obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')));
  const isInteractTarget = !!(obj && (obj.kind === 'castle' || obj.kind === 'mine' || obj.kind === 'landmark' || obj.kind === 'pickup' || obj.kind === 'artifact'));
  const hoverIntent = isCombatTarget ? 'combat' : (isInteractTarget ? 'interact' : 'walk');
  const hoverTint = isCombatTarget ? 0xef4444 : (isInteractTarget ? 0xfde047 : (hpNow?.days > 1 ? 0xfbbf24 : 0x4ade80));
  if (world?._previewPathSteps?.length && typeof world.showPath === 'function') {
    world.showPath(world._previewPathSteps, hoverIntent);
  }
  world.setHoverTile?.(tgt.x, tgt.y, hoverTint);
  _paPreviewActive = true;
}
function computePrimaryActionCameraNudge(heroTile, targetTile, camTile) {
  if (!heroTile || !targetTile || !camTile) return null;
  const dist = Math.hypot(targetTile.x - camTile.x, targetTile.y - camTile.y);
  if (!Number.isFinite(dist) || dist <= 7) return null;
  return {
    x: heroTile.x + (targetTile.x - heroTile.x) * 0.35,
    y: heroTile.y + (targetTile.y - heroTile.y) * 0.35,
    dist,
    dur: 0.28,
  };
}
function maybeAutoPingPrimaryAction(action) {
  if (
    !isRecommendedRunBaseContext() ||
    state.day > 2 ||
    state.mode !== 'map' ||
    ui.isModalOpen?.() ||
    world?.moving ||
    world?.enemyTurn ||
    world?.dimDoorActive ||
    photoMode ||
    !action?.target ||
    !isTileExplored(action.target.x, action.target.y)
  ) {
    return false;
  }
  const key = `${state.day}:${action.target.x},${action.target.y}`;
  if (_autoPingedPaTargets.has(key)) return false;
  _autoPingedPaTargets.add(key);
  world.pingTile?.(action.target.x, action.target.y, 0xffd76b);
  minimap?.pingTile?.(action.target.x, action.target.y, '#fde047');
  const camTile = world.worldToTile?.(controls.target.x, controls.target.z);
  const nudge = !_controlsDragging ? computePrimaryActionCameraNudge(world.hero, action.target, camTile) : null;
  if (nudge && world.tileWorld) {
    const hw = world.tileWorld(world.hero.x, world.hero.y);
    const tw = world.tileWorld(action.target.x, action.target.y);
    focusWorldPos(
      hw.x + (tw.x - hw.x) * 0.35,
      hw.z + (tw.z - hw.z) * 0.35,
      { dur: 0.28, preserveOffset: true, freeAfter: true }
    );
  }
  return true;
}
function getChestRecommendedPick(xpPreview, currentGold, tomorrowIncomeGold) {
  const curGold = Math.max(0, Number(currentGold) || 0);
  const tmrInc = Math.max(0, Number(tomorrowIncomeGold) || 0);
  if (xpPreview && Number(xpPreview.toLv) > Number(xpPreview.fromLv) && (curGold + tmrInc) >= 3890) return 'xp';
  if (curGold < 2000) return 'gold';
  return null;
}
function executePrimaryAction() {
  if (photoMode || state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || ui.isModalOpen()) return false;
  if (!world?.built || world.moving || world.enemyTurn || world.dimDoorActive) return false;
  _paPreviewActive = false;
  const action = getPrimaryAction();
  if (!action || !action.enabled) return false;
  if (action.kind === 'invest' || action.kind === 'reinforce') {
    openCastleModal('recruit');
    ui.triggerPrimaryActionFeedback?.();
    return true;
  }
  if (action.kind === 'fight' || action.kind === 'capture' || action.kind === 'loot' || action.kind === 'raid' || action.kind === 'visit' || action.kind === 'boss' || action.kind === 'siege' || action.kind === 'scout') {
    if (!action.target) return false;
    world.clickTile(action.target.x, action.target.y);
    if (typeof playUiSfx === 'function') playUiSfx('choice_pick');
    ui.triggerPrimaryActionFeedback?.();
    return true;
  }
  if (action.kind === 'march') {
    openAdventureSpellModal({ highlightSpell: 'haste_march' });
    ui.triggerPrimaryActionFeedback?.();
    return true;
  }
  if (action.kind === 'continue') {
    world.continueQueuedRoute();
    refreshUI();
    if (typeof playUiSfx === 'function') playUiSfx('choice_pick');
    ui.triggerPrimaryActionFeedback?.();
    return true;
  }
  if (action.kind === 'nextHero') {
    for (let off = 1; off < state.heroes.length; off++) {
      const ni = (state.activeHeroIdx + off) % state.heroes.length;
      const nh = state.heroes[ni];
      if (!(nh?._sleeping || nh?.sleeping) && (world.playerHeroes?.[ni]?.movePoints || 0) >= 1) {
        switchHero(ni);
        ui.triggerPrimaryActionFeedback?.();
        return true;
      }
    }
    return false;
  }
  if (action.kind === 'endTurn') {
    endTurn();
    return true;
  }
  return false;
}
function previewHeroXpGain(h, xpGain) {
  const fromLv = h?.level || 1;
  let lv = fromLv;
  let xp = (h?.xp || 0) + (xpGain || 0);
  let spGain = 0;
  const threshBase = Math.max(1, Number(DIFF.xpThreshold) || 100);
  while (xp >= lv * threshBase) {
    xp -= lv * threshBase;
    lv++;
    spGain++;
  }
  return { fromLv, toLv: lv, spGain, xpGain: xpGain || 0 };
}
function maybeTriggerDay1DoubleHaul() {
  if (_day1DoubleHaulFired || !isRecommendedDay1()) return false;
  const { mine, chest } = getDay1TargetObjects();
  if (!(mine && mine.data?.owned) || !!chest) return false;
  _day1DoubleHaulFired = true;
  guideFlag('recommendedDone');
  const en = getLang() === 'en';
  const inc = ui.computeDailyIncome(state);
  ui.toast(
    en
      ? `Day 1 Double Haul! Gold Mine +300/d (Tomorrow +${inc.gold}g)`
      : `首日双收 · 金矿 +300/天，明日预计 +${inc.gold} 金`,
    'good'
  );
  world?.spawnHeroBurst?.(0xfde047);
  world?.boostHeroTrail?.(2.5);
  playUiSfx('victory');
  return true;
}
function guideStep() {
  if (isRecommendedDay1() || (isRecommendedRunBaseContext() && state.day <= 2)) return;
  if (guideFlag('enter')) ui.guide('点击地块移动英雄 · 滚轮缩放 · 右键拖拽旋转视角');
}

function startNewGame(opts = null) {
  _skillChoiceSessionActive = false;
  setBattleReportHighlight(false);
  ui.resetTopbarResourceBaseline?.();
  _day1DoubleHaulFired = false;
  state._day2InvestHandled = false;
  _cachedPrimaryAction = null;
  _sharedMidgameObjective = undefined;
  _paPreviewActive = false;
  _autoPingedPaTargets.clear();
  _enemySpawnStandby.clear();
  cancelPendingAutoSave();
  disposeBattleSafe();
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  clearTimeout(_campaignDecreeTimer);
  _campaignDecreeTimer = null;
  clearTownFade();
  _worldSessionGen++;
  _townActiveCastleIdx = 0;
  togglePhotoMode(false, { silent: true });
  state.arena = null;
  state.skirmish = null;
  preBattleSnapshot = null;
  stopBattleMusic();
  stopCastleMusic();
  world.setDimensionDoorMode?.(false);
  ui.hideDimensionDoorBar();
  ui.hideWeekBanner?.();
  ui.hideRegionDiscovery?.();
  if (ui.els?.toasts) ui.els.toasts.innerHTML = '';
  renderer.domElement.style.cursor = 'default';
  const reqScenario = (opts && opts.scenario) || 'classic';
  const reqHeroClass = (opts && opts.heroClass) || 'paladin';
  const reqSeed = (opts && opts.mapSeed) || null;
  const reqMutators = (opts && Array.isArray(opts.mutators)) ? opts.mutators : [];
  const canReuseShowcase = !!(
    _bootPrebuiltShowcaseClean &&
    opts &&
    !opts.carryHero &&
    !opts.campaignChapter &&
    !opts.campaignBonus &&
    !reqMutators.length &&
    reqScenario === 'classic' &&
    reqHeroClass === 'paladin' &&
    reqSeed === 'ISLE-673' &&
    getDifficultyKey() === 'normal' &&
    world.built &&
    !world.fromSave &&
    world.showcaseMode &&
    world.scenario === 'classic' &&
    world.mapSeed === 'ISLE-673' &&
    state.day === 1 &&
    !state.battlesWon &&
    !state.over &&
    !state.won
  );
  _bootPrebuiltShowcaseClean = false;
  if (canReuseShowcase) {
    resetState(opts);
    world.scenario = state.scenario;
    world.mapSeed = reqSeed;
    world.day = state.day;
    world.dayLocked = state.dayLocked;
    world.setShowcaseMode(false);
    world.pending = null;
    world._undoState = null;
    world.queuedGoal = null;
    if (world.hero) world.hero.queuedGoal = null;
    world.hidePath?.();
    world.fromSave = false;
  } else {
    disposeWorldSafe();
    resetState(opts);
    world.scenario = state.scenario;
    world.mapSeed = reqSeed;
    world.dayLocked = state.dayLocked;
    world.build(null);
    modelRefresher?.syncCachedCount?.(getLoaderCacheStats().cachedGlbs);
    world.fromSave = false;
  }
  // 应用英雄职业与剧本的初始移动力加成
  const sc = SCENARIOS[state.scenario] || SCENARIOS.classic;
  const cls = opts ? HERO_CLASSES[state.heroClass] : null;
  const extraMove = (cls?.bonus?.move || 0) + (opts && sc.startMoveBonus ? sc.startMoveBonus : 0);
  if (canReuseShowcase) {
    world.hero.moveMax = DIFF.moveMax + extraMove;
    world.hero.movePoints = world.hero.moveMax;
  } else if (extraMove > 0) {
    world.hero.moveMax += extraMove;
    world.hero.movePoints = world.hero.moveMax;
  }
  // 跨章节战役英雄继承（第二/三章继承前章英雄等级、属性、别名归一化技能、阵型、随身神器与王国行囊神器！）
  if (opts && opts.carryHero) {
    const ch = opts.carryHero;
    state.hero.level = Math.max(state.hero.level, ch.level || 1);
    state.hero.atk = Math.max(state.hero.atk, ch.atk || state.hero.atk);
    state.hero.def = Math.max(state.hero.def, ch.def || state.hero.def);
    state.hero.mpMax = Math.max(state.hero.mpMax, ch.mpMax || state.hero.mpMax);
    state.hero.mp = state.hero.mpMax;
    state.hero.formation = ch.formation || 'balanced';
    const normSkills = {};
    for (const [rawK, rawV] of Object.entries(state.hero.skills || {})) {
      const nk = normalizeSkillKey(rawK);
      const maxLv = SKILLS[nk]?.max || 3;
      const v = Math.min(maxLv, Math.max(0, Number(rawV) || 0));
      if (v > 0) normSkills[nk] = Math.max(normSkills[nk] || 0, v);
    }
    for (const [rawK, rawV] of Object.entries(ch.skills || {})) {
      const nk = normalizeSkillKey(rawK);
      if (!SKILLS[nk]) continue;
      const maxLv = SKILLS[nk]?.max || 3;
      const v = Math.min(maxLv, Math.max(0, Number(rawV) || 0));
      if (v > 0) normSkills[nk] = Math.max(normSkills[nk] || 0, v);
    }
    state.hero.skills = normSkills;
    if (state.hero.skills.logistics) {
      world.hero.moveMax += state.hero.skills.logistics * 2;
      world.hero.movePoints = world.hero.moveMax;
    }
    const carriedArts = [];
    for (const ak of (ch.artifacts || [])) {
      if (ARTIFACTS_FULL[ak] && !carriedArts.includes(ak)) carriedArts.push(ak);
    }
    state.hero.artifacts = carriedArts.slice(0, 6);
    for (const ak of state.hero.artifacts) {
      const e = ARTIFACTS_FULL[ak]?.eff || {};
      if (e.move) { world.hero.moveMax += e.move; world.hero.movePoints += e.move; }
    }
    if (Array.isArray(ch.relicStash) && ch.relicStash.length) {
      state.relicStash = ch.relicStash.filter(ak => !!ARTIFACTS_FULL[ak]).slice(0, 12);
    }
  }
  // 经典 H3 剧情战役战前皇室诏令三选一开局赏赐
  if (opts && opts.campaignBonus && opts.campaignBonus.eff) {
    const cb = opts.campaignBonus;
    const ef = cb.eff;
    if (ef.gold) state.res.gold += ef.gold;
    if (ef.wood) state.res.wood += ef.wood;
    if (ef.ore) state.res.ore += ef.ore;
    if (ef.unit && ef.count) {
      const own = state.hero.army.find(a => a.type === ef.unit);
      if (own) own.count += ef.count;
      else if (state.hero.army.length < 7) state.hero.army.push({ type: ef.unit, count: ef.count });
    }
    if (ef.warMachines) {
      for (const wm of ef.warMachines) state.warMachines[wm] = true;
    }
    if (ef.artifact) {
      applyArtifactEffect(state.hero, world.hero, ef.artifact);
    }
    addChronicle(`领受战前皇室诏令【${cb.title}】：${cb.desc}`);
    clearTimeout(_campaignDecreeTimer);
    _campaignDecreeTimer = setTimeout(() => {
      _campaignDecreeTimer = null;
      if (state.mode !== 'map' || !world?.built || state.over) return;
      world?.spawnHeroBurst?.(0xfde047);
      const bi = campaignBonusInfo(cb);
      ui.toast(getLang() === 'en'
        ? `★ Royal Decree Active [${bi.title}]: ${bi.desc}`
        : `★ 皇室诏令生效【${cb.title}】：${cb.desc}`, 'good');
    }, 350);
  }
  syncMultiHeroBindings();
  world.setHeroDisplayName(state.hero.name);
  // 挑战词条生效：全图洞察 / 巨龙狂潮 / 法力狂潮 / 精锐先锋
  if (state.mutators.includes('fogless')) world.revealRadius(20, 20, 45);
  if (state.mutators.includes('dragon_fury')) {
    const boss = [...world.objects.values()].find(o => o.kind === 'monster' && o.data.boss);
    if (boss) {
      boss.data.stacks.forEach(s => { s.count = Math.max(1, Math.round(s.count * 1.4)); });
      world.refreshLabel(boss);
    }
  }
  if (state.mutators.includes('arcane_surge')) {
    for (const o of world.objects.values()) {
      if (o.kind === 'monster' && !o.data.boss && Array.isArray(o.data.stacks)) {
        o.data.stacks.forEach(s => { s.count = Math.max(1, Math.round(s.count * 1.2)); });
        if (Array.isArray(o.data.baseCounts)) o.data.baseCounts = o.data.stacks.map(s => s.count);
        world.refreshLabel(o);
      }
    }
  }
  if (state.mutators.includes('elite_vanguard')) {
    for (const o of world.objects.values()) {
      if ((o.kind === 'enemyCastle' || (o.kind === 'monster' && o.data.boss)) && Array.isArray(o.data.stacks)) {
        o.data.stacks.forEach(s => { s.count = Math.max(1, Math.round(s.count * 1.25)); });
        world.refreshLabel(o);
      }
    }
  }
  const mutStr = state.mutators.length ? ` · 词条：${state.mutators.map(k => MUTATORS[k]?.name || k).join(' ')}` : '';
  addChronicle(`率领【${state.hero.name}】开启《${sc.name}》征程${world.mapSeed ? `（种子 ${world.mapSeed}）` : ''}${mutStr}`);
  _pendingSaveRecoveryNotice = null;
  syncWeekEventWorldTint();
  enterMap();
  saveGame(SAVE_KEY);
  if (!SMOKE) clearInboundSeedQuery();
  if (isRecommendedDay1()) {
    const en = getLang() === 'en';
    ui.toast(
      en
        ? 'Day 1 Goal: Defeat the mine guard and claim both Gold Mine & Chest today!'
        : '首日目标：击败金矿守卫，今日内带回金矿与宝箱！',
      'good'
    );
    const guardObj = getDay1TargetObjects().guard;
    if (guardObj && isTileExplored(guardObj.x, guardObj.y)) {
      const gKey = `1:${guardObj.x},${guardObj.y}`;
      if (!_autoPingedPaTargets.has(gKey)) {
        world.pingTile?.(guardObj.x, guardObj.y, 0xffd76b);
        _autoPingedPaTargets.add(gKey);
      }
    }
  } else {
    ui.toast(getLang() === 'en'
      ? `[${i18nT('scen.' + state.scenario, sc.name)}] Campaign begins! Press C for Castle, F1 for Hotkeys.`
      : `【${sc.name}】征程启幕！按 C 建城招兵，按 F1 查看全快捷键`, 'good');
  }
}
function syncWeekEventWorldTint() {
  world?.setWeekEventTint?.(state.weekEvent?.id || 'default');
}
let _importedSavePending = false;
function continueGame() {
  setBattleReportHighlight(false);
  ui.resetTopbarResourceBaseline?.();
  _day1DoubleHaulFired = false;
  _cachedPrimaryAction = null;
  _skillChoiceSessionActive = false;
  const opts = arguments[0] || null;
  state._day2InvestHandled = false;
  _paPreviewActive = false;
  _autoPingedPaTargets.clear();
  _enemySpawnStandby.clear();
  _bootPrebuiltShowcaseClean = false;
  cancelPendingAutoSave();
  disposeBattleSafe();
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  clearTimeout(_campaignDecreeTimer);
  _campaignDecreeTimer = null;
  clearTownFade();
  _worldSessionGen++;
  _townActiveCastleIdx = 0;
  togglePhotoMode(false, { silent: true });
  state.arena = null;
  state.skirmish = null;
  preBattleSnapshot = null;
  stopBattleMusic();
  stopCastleMusic();
  ui.hideWeekBanner?.();
  ui.hideRegionDiscovery?.();
  ui.closeModal();
  renderer.domElement.style.cursor = 'default';
  const importedDay = Number.isFinite(Number(opts?.importedDay)) ? Number(opts.importedDay) : null;
  const mainRawCheck = readSave(SAVE_KEY);
  const mainInvalid = !mainRawCheck || !!validateSave(mainRawCheck);
  if (_importedSavePending || !world.fromSave || mainInvalid) {
    const rec = readSaveWithRecovery({ writeBack: true });
    if (rec.source === 'reset') {
      _pendingSaveRecoveryNotice = null;
      _importedSavePending = false;
      syncContinueSaveButton(null);
      ui.toast(formatRecoveryToast('reset'), 'warn');
      return false;
    }
    if (rec.save) {
      const candidates = [{ save: rec.save, fromBackup: rec.source === 'backup' }];
      if (rec.source !== 'backup') {
        let bakParsed = null;
        try {
          const bakRaw = localStorage.getItem(SAVE_KEY + '_bak');
          if (bakRaw) {
            const p = JSON.parse(bakRaw);
            const bakNeedsRepair = !!validateSave(p) || saveNeedsRepair(p);
            bakParsed = bakNeedsRepair ? repairSaveV2(p) : p;
          }
        } catch (e) { bakParsed = null; }
        if (bakParsed) candidates.push({ save: bakParsed, fromBackup: true });
      }
      let builtOk = false;
      for (const cand of candidates) {
        try {
          disposeWorldSafe();
          if (cand.save.diff) setDifficulty(cand.save.diff);
          applySavedState(cand.save.state);
          world.scenario = state.scenario || 'classic';
          world.dayLocked = state.dayLocked;
          world.build(cand.save.world);
          modelRefresher?.syncCachedCount?.(getLoaderCacheStats().cachedGlbs);
          world.fromSave = true;
          builtOk = true;
          if (cand.fromBackup) {
            if (rec.source !== 'backup') safeWriteStorage(SAVE_KEY, JSON.stringify(cand.save));
            _pendingSaveRecoveryNotice = { type: 'backup', day: cand.save.state?.day || 1 };
          }
          break;
        } catch (e) {
          console.warn('[continueGame] 存档世界构建失败，尝试下一候选', e);
          disposeWorldSafe();
        }
      }
      if (!builtOk) {
        try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
        _pendingSaveRecoveryNotice = null;
        _importedSavePending = false;
        syncContinueSaveButton(null);
        ui.toast(formatRecoveryToast('reset'), 'warn');
        return false;
      }
    } else {
      _importedSavePending = false;
      syncContinueSaveButton(null);
      return false;
    }
    _importedSavePending = false;
  }
  world.dayLocked = state.dayLocked;
  syncMultiHeroBindings();
  world.setHeroDisplayName(state.hero.name);
  if (Object.keys(state.buildings || {}).length) world.rebuildCastleVisual(state.buildings);
  syncWeekEventWorldTint();
  const prevRecoveryNotice = _pendingSaveRecoveryNotice;
  _pendingSaveRecoveryNotice = null;
  enterMap();
  if (isRecommendedDay1()) {
    const { mine, chest } = getDay1TargetObjects();
    if (mine && mine.data?.owned && !chest) _day1DoubleHaulFired = true;
  }
  const en = getLang() === 'en';
  if (prevRecoveryNotice?.type === 'backup') {
    ui.toast(formatRecoveryToast('backup', prevRecoveryNotice.day), 'warn');
  } else if (importedDay !== null) {
    ui.toast(i18nT('save.importedLoaded', en
      ? `📥 Save imported & loaded (Day ${importedDay})`
      : `📥 存档已导入并载入（第 ${importedDay} 天）`).replace(/\{day\}/g, String(importedDay)), 'good');
  } else {
    ui.toast(en ? 'Save loaded — resuming your campaign!' : '存档已读取，继续你的征程', 'good');
  }
  return true;
}

function endTurn() {
  if (state.mode !== 'map' || world.moving || world.enemyTurn || state.over) return;
  setBattleReportHighlight(false);
  if (world?.dimDoorActive) cancelDimensionDoorTargeting(false);
  for (let i = 0; i < state.heroes.length; i++) setHeroSleeping(i, false);
  const wasRecDay1 = isRecommendedDay1();
  state.day++;
  world.day = state.day;
  if (wasRecDay1) guideFlag('recommendedDone');

  // 每 7 天触发经典 H3 周天象事件 + 野外兵营刷新 + 周免费增援
  const isNewWeek = state.day > 1 && (state.day - 1) % 7 === 0;
  if (isNewWeek) {
    const ev = WEEK_EVENTS[Math.floor(Math.random() * WEEK_EVENTS.length)];
    state.weekEvent = ev;
    state.marketArtifacts = rollMarketArtifacts();
    state.marketSold = {};
    let growthMult = 1;
    if (state.buildings.citadel) growthMult += 0.35;
    if (state.buildings.castle_keep) growthMult += 0.50;
    if (state.buildings.grail_shrine) growthMult += 1.0;
    world.onNewWeek(growthMult);
    // 免费周增援部队加入主英雄（若已升级精锐兵营则直接增援精锐形态；若 7 格满编则自动入驻城堡驻防绝不浪费！）
    const grantUnit = ({ type, count }) => {
      const upType = state.barracksUpgraded ? Object.entries(UPGRADE_BASE).find(([, b]) => b === type)?.[0] : null;
      const realType = upType || type;
      const bonusCount = Math.max(1, Math.round(count * growthMult));
      const owned = state.heroes[0].army.find(a => a.type === realType);
      if (owned) owned.count += bonusCount;
      else if (state.heroes[0].army.length < 7) state.heroes[0].army.push({ type: realType, count: bonusCount });
      else {
        state.garrison = state.garrison || [];
        const gEx = state.garrison.find(g => g.type === realType);
        if (gEx) gEx.count += bonusCount; else state.garrison.push({ type: realType, count: bonusCount });
      }
    };
    if (ev.freeUnit) grantUnit(ev.freeUnit);
    if (ev.freeUnits) ev.freeUnits.forEach(grantUnit);
    syncWeekEventWorldTint();
    playRichSfx('week');
    addChronicle(`新周天象降临：【${ev.name}】`);
    ui.showWeekBanner(ev, state.day);
    ui.toast(getLang() === 'en'
      ? `✦ Astrologers Proclaim: [${weekEventName(ev)}]!`
      : `✦ 新周天象降临：【${ev.name}】`, 'week');
  }
  // Wave 24: 联动 World Wave 35 晨曦金辉扫过（每日晨辉 / 新周帝国鎏金脉冲）
  world?.triggerDawnPulse?.(isNewWeek);

  // 所有已招募玩家英雄恢复每日移动力与魔法值
  const weekMove = state.weekEvent?.moveTemp || 0;
  const weekMp = state.weekEvent?.mpTemp || 0;
  for (let i = 0; i < world.playerHeroes.length; i++) {
    const ph = world.playerHeroes[i];
    if (ph) ph.movePoints = ph.moveMax + weekMove;
  }
  for (const h of state.heroes) {
    h.mp = Math.max(h.mp, h.mpMax + weekMp);
  }

  world._undoState = null;
  clearGrantLog();
  ui.setUndoAvailable(false);

  // 王国每日总收入（城堡基础 + 议会/皇宫/圣杯 + 矿场 + 理财术 + 宝物 + 丰收之周）
  const enTurn = getLang() === 'en';
  const inc = ui.computeDailyIncome(state);
  state.res.gold += inc.gold; state.res.wood += inc.wood; state.res.ore += inc.ore;
  const dawnBuilt = processDawnBuildQueue(state);
  if (!isNewWeek) playUiSfx('turn_ding');
  worldFloater(enTurn
    ? `+${inc.gold}g${inc.wood ? ` +${inc.wood}W` : ''}${inc.ore ? ` +${inc.ore}O` : ''}`
    : `+${inc.gold}金${inc.wood ? ` +${inc.wood}木` : ''}${inc.ore ? ` +${inc.ore}矿` : ''}`, 'crit');
  ui.toast(enTurn
    ? `Day ${state.day}: Gold +${inc.gold} · Wood +${inc.wood} · Ore +${inc.ore}${dawnBuilt ? ` · 🏰 Queue built [${dawnBuilt.nameEn}]` : ''}`
    : `第 ${state.day} 天：金币+${inc.gold} 木材+${inc.wood} 矿石+${inc.ore}${dawnBuilt ? ` · 🏰 队列建成【${dawnBuilt.nameZh}】` : ''}`, 'good');
  refreshUI();
  // 野怪每 3 天增长兵力（巨龙狂潮词条下每 2 天增长！）
  const growStep = state.mutators?.includes('dragon_fury') ? 2 : 3;
  if (state.day % growStep === 0) {
    world.growMonsters();
    syncWorldMapLabels();
    ui.toast(enTurn ? 'Neutral creatures across the realm have grown stronger…' : '野外的怪物势力壮大了…', 'warn');
  }
  maybeSpawnEnemy();
  if (world.enemyHeroes.length) syncWorldMapLabels();
  world.battlePending = null;
  if (world.enemyHeroes.length) {
    const turnGen = _worldSessionGen;
    ui.setEnemyTurnBanner(true, `⚔ 敌方领主正在调兵遣将（${world.enemyHeroes.length} 支敌军）…`);
    const enemyTurnPromise = isEnemyAiV2Active() ? runScheduledEnemyTurn() : world.runEnemyTurn();
    enemyTurnPromise.then(() => {
      ui.setEnemyTurnBanner(false);
      if (turnGen !== _worldSessionGen || state.mode !== 'map' || !world?.built || state.over) return;
      world.updateFog();
      refreshUI();
      if (world.battlePending) {
        const eh = world.battlePending;
        world.battlePending = null;
        ui.toast(getLang() === 'en'
          ? `${enemyNameLabel(eh.data.name, 'Shadow Lord')} attacks your hero!`
          : `${eh.data.name} 向你发起了进攻！`, 'warn');
        startBattle(eh);
      } else {
        // 敌方领主逼近警报：经典无词条第 4 天起按威胁优先级最多提示 1 条；其余模式保持原 7 格警戒逻辑
        if (isEnemyAiV2Active()) {
          const alert = selectBorderAlertThreat();
          if (alert) {
            const enAlert = getLang() === 'en';
            const rawName = alert.eh.data?.name || '暗影领主';
            const dispName = enAlert ? enemyNameLabel(rawName, 'Shadow Lord') : rawName;
            const msgKey = alert.kind === 'engage'
              ? 'enemy.alert.engage'
              : (alert.kind === 'raid_mine' ? 'enemy.alert.raid' : 'enemy.alert.approach');
            const mRaw = alert.mineKind ? (MINES[alert.mineKind]?.name || (enAlert ? 'Mine' : '矿场')) : (alert.mineName || (enAlert ? 'Mine' : '矿场'));
            const mDisp = alert.mineKind && typeof mineName === 'function' ? mineName(alert.mineKind, mRaw) : mRaw;
            const fallback = alert.kind === 'engage'
              ? (enAlert ? `⚠ Border Alert: [${dispName}] can engage next turn!` : `⚠ 边防警报：敌将【${dispName}】下回合可接战！`)
              : (alert.kind === 'raid_mine'
                  ? (enAlert ? `⚠ Border Alert: [${dispName}] raiding your [${mDisp}]!` : `⚠ 边防警报：敌将【${dispName}】正突袭我方【${mDisp}】！`)
                  : (enAlert ? `⚠ Border Alert: Enemy commander [${dispName}] approaching!` : `⚠ 边防警报：敌将【${dispName}】已逼近我方防线！`));
            world.pingTile?.(alert.eh.x, alert.eh.y, 0xef4444);
            playRichSfx('horn');
            ui.toast(i18nT(msgKey, fallback).replace('{name}', dispName).replace('{mine}', mDisp), 'warn');
          }
        } else {
          const nearFoe = (world.enemyHeroes || []).find(eh => {
            if (!world.visible?.[eh.x]?.[eh.y]) return false;
            const dHero = Math.hypot(eh.x - world.hero.x, eh.y - world.hero.y);
            const dCast = world.castlePos ? Math.hypot(eh.x - world.castlePos.x, eh.y - world.castlePos.y) : 99;
            return dHero <= 7 || dCast <= 7;
          });
          if (nearFoe) {
            world.pingTile?.(nearFoe.x, nearFoe.y, 0xef4444);
            playRichSfx('horn');
            ui.toast(getLang() === 'en'
              ? `⚠ Border Alert: Enemy commander [${enemyNameLabel(nearFoe.data?.name, 'Shadow Lord')}] approaching!`
              : `⚠ 边防警报：敌将【${nearFoe.data?.name || '暗影领主'}】已逼近我方防线！`, 'warn');
          }
        }
        scheduleAutoSave(120);
        if (!SMOKE && state.day >= 4 && (state.day - 4) % 5 === 0) triggerRandomEvent();
      }
    }).catch(() => {
      ui.setEnemyTurnBanner(false);
      if (world) world.enemyTurn = false;
      if (turnGen === _worldSessionGen && state.mode === 'map' && world?.built && !state.over) refreshUI();
    });
  } else {
    scheduleAutoSave(120);
    if (!SMOKE && state.day >= 4 && (state.day - 4) % 5 === 0) triggerRandomEvent();
  }
}

// 撤销上一次移动
function undoMove() {
  const en = getLang() === 'en';
  if (state.mutators?.includes('ironman')) { ui.toast(en ? '☠ Ironman Mode: Undo Move disabled' : '☠ 铁人模式禁用移动撤销', 'warn'); return; }
  if (state.mode !== 'map' || world.moving) return;
  const ok = world.undoMove();
  if (ok) {
    // map.js 已通过 onUndoPickup 回滚本次移动的资源 / 宝物；清空账本，避免跨次误回滚
    clearGrantLog();
    sfx('click');
    refreshUI();
    ui.toast(en ? 'Move undone' : '已撤销移动', 'good');
    ui.setUndoAvailable(false);
  }
}

// ---------- 设置（静音 / 商业级 4 档自适应画质与性能引擎） ----------
const frameMonitor = createFrameMonitor(45);
const DRS_LADDER = [1.5, 1.25, 1.0, 0.85];
let _effectiveTier = IS_MOBILE ? 'medium' : 'high';
let _autoLevel = IS_MOBILE ? 2 : 0; // 0: high, 1: high-nobloom, 2: medium, 3: low
let _drsStep = IS_MOBILE ? 1 : 0;   // 0: 1.5, 1: 1.25, 2: 1.0, 3: 0.85
let _autoGraceUntil = performance.now() + 3500;
let _autoLastCheckAt = 0;
let _autoLastStepAt = 0;
let _autoSlowStrikes = 0;
let _autoFastStrikes = 0;
let _perfHudVisible = false;
let _perfHudEl = null;
let _lastPerfHudTs = 0;
let _lastPerfHudTxt = '';
let _lastLoopNow = 0;
let _modalThrottleFrame = 0;
let _lastAppliedShadowEnabled = renderer.shadowMap.enabled;
let _lastAppliedShadowType = renderer.shadowMap.type;
let _shadowDirty = true;
let _lastShadowUpdateAt = 0;
let _shadowIdleSkipToggle = false;
let _shadowPassesCount = 0;
let _shadowSkippedCount = 0;
let _shCamX = NaN, _shCamY = NaN, _shCamZ = NaN;
let _shTgtX = NaN, _shTgtY = NaN, _shTgtZ = NaN;
let _shHeroX = -999, _shHeroY = -999, _shWorldRev = -1;

const _battleLoadMetrics = {
  count: 0,
  firstMs: null,
  lastMs: null,
  minMs: null,
  maxMs: null,
  avgMs: null,
  _sumMs: 0,
  lastTheme: null,
  lastIsSiege: false,
  lastIsBoss: false,
};
const _prewarmState = {
  scheduled: false,
  done: false,
  slicesRun: 0,
  totalSlices: 7,
  totalMs: 0,
  shadersCompiled: 0,
};

function markShadowDirty() {
  _shadowDirty = true;
  if (renderer?.shadowMap?.enabled) renderer.shadowMap.needsUpdate = true;
}

function recordBattleLoad(ms, meta = {}) {
  const val = +Math.max(0, ms).toFixed(1);
  _battleLoadMetrics.count++;
  _battleLoadMetrics._sumMs += val;
  if (_battleLoadMetrics.firstMs === null) _battleLoadMetrics.firstMs = val;
  _battleLoadMetrics.lastMs = val;
  _battleLoadMetrics.minMs = _battleLoadMetrics.minMs === null ? val : Math.min(_battleLoadMetrics.minMs, val);
  _battleLoadMetrics.maxMs = _battleLoadMetrics.maxMs === null ? val : Math.max(_battleLoadMetrics.maxMs, val);
  _battleLoadMetrics.avgMs = +(_battleLoadMetrics._sumMs / _battleLoadMetrics.count).toFixed(1);
  _battleLoadMetrics.lastTheme = meta.theme || null;
  _battleLoadMetrics.lastIsSiege = !!meta.isSiege;
  _battleLoadMetrics.lastIsBoss = !!meta.isBoss;
  _autoGraceUntil = performance.now() + 2500;
  markShadowDirty();
}

function getBattleLoadMetrics() {
  return {
    count: _battleLoadMetrics.count,
    firstMs: _battleLoadMetrics.firstMs,
    lastMs: _battleLoadMetrics.lastMs,
    minMs: _battleLoadMetrics.minMs,
    maxMs: _battleLoadMetrics.maxMs,
    avgMs: _battleLoadMetrics.avgMs,
    lastTheme: _battleLoadMetrics.lastTheme,
    lastIsSiege: _battleLoadMetrics.lastIsSiege,
    lastIsBoss: _battleLoadMetrics.lastIsBoss,
    prewarm: { ..._prewarmState },
  };
}

function syncShadowMapCadence(nowMs, activeCam) {
  if (!renderer.shadowMap.enabled) return;
  const cx = activeCam?.position?.x ?? 0;
  const cy = activeCam?.position?.y ?? 0;
  const cz = activeCam?.position?.z ?? 0;
  const camMoved = !Number.isFinite(_shCamX) ||
    Math.abs(cx - _shCamX) > 0.02 || Math.abs(cy - _shCamY) > 0.02 || Math.abs(cz - _shCamZ) > 0.02;
  let mapMoved = false;
  if (state.mode === 'map') {
    const tx = controls.target.x, ty = controls.target.y, tz = controls.target.z;
    const hx = world?.hero?.x ?? -999, hy = world?.hero?.y ?? -999;
    const wRev = world?._worldStateRev || 0;
    mapMoved = !Number.isFinite(_shTgtX) ||
      Math.abs(tx - _shTgtX) > 0.02 || Math.abs(ty - _shTgtY) > 0.02 || Math.abs(tz - _shTgtZ) > 0.02 ||
      hx !== _shHeroX || hy !== _shHeroY || wRev !== _shWorldRev ||
      !!world?.moving || !!world?.enemyTurn || !!_mapCamTween || Math.abs(camOrbitVel) > 0.002 ||
      keys.KeyW || keys.KeyA || keys.KeyS || keys.KeyD;
  }

  const isStartMode = state.mode === 'start';
  const fullRateBattle = state.mode === 'battle' && (_effectiveTier === 'high' || !!battle?.busy);
  const fullRateMap = state.mode === 'map' && (state.quality === 'high' || mapMoved);
  const fullRateTown = state.mode === 'town' && (_townDragActive || nowMs < _townBuildAnimUntil);
  // 标题页缓慢环绕镜头忽略 camMoved，改走稳态 ~20Hz 阴影节拍，确保首屏丝滑
  const mustUpdate = _shadowDirty || (!isStartMode && camMoved) || fullRateBattle || fullRateMap || fullRateTown;

  let shouldRaster = mustUpdate;
  if (!shouldRaster) {
    // 静止状态下启用智能阴影刷新节奏：town / auto / medium 隔帧跳过冗余光栅化，稳态保持 ~20Hz
    _shadowIdleSkipToggle = !_shadowIdleSkipToggle;
    shouldRaster = !_shadowIdleSkipToggle && ((nowMs - _lastShadowUpdateAt) >= 50);
  }

  if (shouldRaster) {
    renderer.shadowMap.needsUpdate = true;
    _shadowDirty = false;
    _lastShadowUpdateAt = nowMs;
    _shCamX = cx; _shCamY = cy; _shCamZ = cz;
    if (state.mode === 'map') {
      _shTgtX = controls.target.x; _shTgtY = controls.target.y; _shTgtZ = controls.target.z;
      _shHeroX = world?.hero?.x ?? -999; _shHeroY = world?.hero?.y ?? -999;
      _shWorldRev = world?._worldStateRev || 0;
    }
    _shadowPassesCount++;
  } else {
    renderer.shadowMap.needsUpdate = false;
    _shadowSkippedCount++;
  }
}

/** 分片异步空闲预热：在标题页/大地图空闲间隙逐步预烘焙共享战棋纹理、主城场景缓存与自定义 GLSL 着色器程序，彻底消除首战/首法术/首进主城卡顿且严格 GPU +0/+0 */
function scheduleIdlePrewarm() {
  if (_prewarmState.scheduled || SMOKE) return;
  _prewarmState.scheduled = true;
  const tasks = [
    () => { makeDetailTexture(22); makeDetailTexture(12); makeSiegeCobbleTexture(8); makeSiegeCobbleTexture(4); },
    () => { makeHexTileTexture('grass'); makeHexTileTexture('forest'); },
    () => { makeHexTileTexture('waste'); makeHexTileTexture('dragon'); makeHexTileTexture('siege'); },
    () => { makeBattleDecalTexture('scorch'); makeBattleDecalTexture('frost'); makeBattleDecalTexture('holy'); },
    () => {
      makeEnvCliffTextures('granite'); makeEnvAshlarTextures('castle');
      makeEnvTimberTextures('weathered'); makeEnvFoliageTextures('neutral'); makeEnvBarkTextures('oak');
    },
    () => {
      const ts = ensureTownScene();
      if (typeof ts.prewarm === 'function') ts.prewarm();
    },
    () => {
      if (_webglContextLost) return;
      const ts = townScene;
      if (ts?.scene && ts?.camera) renderer.compile(ts.scene, ts.camera);
    },
    () => {
      if (_webglContextLost) return;
      // 离屏 1-三角形哑网格预编译 5 个核心自定义 GLSL ShaderMaterial（编译完立刻释放几何与材质，GPU 显存严格 +0/+0！）
      const dummyScene = new THREE.Scene();
      const dummyCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
      dummyCam.position.z = 1;
      const triGeo = new THREE.BufferGeometry();
      triGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0, 0.5, 0]), 3));
      triGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
      triGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0.5, 1]), 2));
      const mats = [
        makeLavaMaterial(),
        makeMoatWaterMaterial(),
        makeGrailBeamMaterial(),
        makePortalVortexMaterial(),
        makeAtmosphereSkyMaterial(),
      ];
      try {
        for (let i = 0; i < mats.length; i++) {
          dummyScene.add(new THREE.Mesh(triGeo, mats[i]));
        }
        renderer.compile(dummyScene, dummyCam);
        _prewarmState.shadersCompiled = mats.length;
      } finally {
        triGeo.dispose();
        for (let i = 0; i < mats.length; i++) mats[i].dispose();
        dummyScene.clear();
      }
    },
  ];
  _prewarmState.totalSlices = tasks.length;
  let idx = 0;
  let yieldedForSlice = false;
  const sched = (fn) => {
    if (typeof window.requestIdleCallback === 'function') {
      window.requestIdleCallback(fn, { timeout: 550 });
    } else {
      setTimeout(fn, 140);
    }
  };
  const step = (deadline) => {
    if (idx >= tasks.length) {
      _prewarmState.done = true;
      return;
    }
    if (document.hidden || _webglContextLost || state.mode === 'battle' || world?.moving) {
      setTimeout(() => sched(step), 400);
      return;
    }
    // 遵循浏览器空闲预算：若当前帧剩余空闲不足 2ms 且未超时，最多礼让 1 次给下一空闲片以防掉帧同时永不饿死
    if (!yieldedForSlice && deadline && !deadline.didTimeout && typeof deadline.timeRemaining === 'function' && deadline.timeRemaining() < 2) {
      yieldedForSlice = true;
      sched(step);
      return;
    }
    yieldedForSlice = false;
    const t0 = performance.now();
    try { tasks[idx](); } catch (e) { /* 静默回退，不影响主流程 */ }
    _prewarmState.totalMs = +(_prewarmState.totalMs + (performance.now() - t0)).toFixed(1);
    idx++;
    _prewarmState.slicesRun = idx;
    if (idx < tasks.length) sched(step);
    else _prewarmState.done = true;
  };
  setTimeout(() => sched(step), 450);
}

function resolveQualityProfile() {
  const isAuto = state.quality === 'auto';
  let tier = state.quality;
  if (isAuto) {
    tier = _autoLevel === 0 ? 'high'
      : (_autoLevel === 1 ? 'high-nobloom'
      : (_autoLevel === 2 ? 'medium' : 'low'));
  }
  const drsCap = DRS_LADDER[clamp(_drsStep, 0, DRS_LADDER.length - 1)];
  if (tier === 'high') {
    return {
      effectiveTier: 'high',
      dprCap: isAuto ? drsCap : (IS_MOBILE ? 1.25 : 1.5),
      shadows: true,
      shadowSize: IS_MOBILE ? 1024 : 1536,
      shadowType: THREE.PCFSoftShadowMap,
      bloom: true,
    };
  }
  if (tier === 'high-nobloom') {
    return {
      effectiveTier: 'high-nobloom',
      dprCap: isAuto ? drsCap : (IS_MOBILE ? 1.25 : 1.5),
      shadows: true,
      shadowSize: 1024,
      shadowType: THREE.PCFSoftShadowMap,
      bloom: false,
    };
  }
  if (tier === 'medium') {
    return {
      effectiveTier: 'medium',
      dprCap: isAuto ? Math.min(1.25, drsCap) : 1.25,
      shadows: true,
      shadowSize: 1024,
      shadowType: THREE.PCFShadowMap,
      bloom: false,
    };
  }
  return {
    effectiveTier: 'low',
    dprCap: isAuto ? Math.min(1.0, drsCap) : 1.0,
    shadows: false,
    shadowSize: 0,
    shadowType: THREE.PCFShadowMap,
    bloom: false,
  };
}

function applyQuality() {
  const _qT0 = performance.now();
  const prof = resolveQualityProfile();
  _effectiveTier = prof.effectiveTier;
  // 同步 body.perf-low 合成器极速类（low 画质或 auto 降档至 low 自动关闭高耗 backdrop-filter 模糊）
  document.body?.classList?.toggle('perf-low', _effectiveTier === 'low');

  const nextDpr = Math.min(window.devicePixelRatio || 1, prof.dprCap);
  const dprChanged = Math.abs(renderer.getPixelRatio() - nextDpr) > 0.001;
  if (dprChanged) {
    renderer.setPixelRatio(nextDpr);
  }

  const shadowToggled = _lastAppliedShadowEnabled !== prof.shadows;
  const shadowTypeChanged = prof.shadows && (_lastAppliedShadowType !== prof.shadowType);
  renderer.shadowMap.enabled = prof.shadows;
  renderer.shadowMap.type = prof.shadowType;
  if (shadowToggled || shadowTypeChanged) {
    markShadowDirty();
  }
  _lastAppliedShadowEnabled = prof.shadows;
  _lastAppliedShadowType = prof.shadowType;

  // medium / low / high-nobloom 彻底释放 EffectComposer / UnrealBloomPass FBO 显存，high 按需懒分配
  bloomEnabled = prof.bloom;
  if (bloomEnabled) {
    ensureComposer();
    if (dprChanged && composer) {
      composer.setPixelRatio?.(nextDpr);
      composer.setSize(window.innerWidth, window.innerHeight);
      bloomPass?.setSize(Math.max(1, Math.floor(window.innerWidth / 2)), Math.max(1, Math.floor(window.innerHeight / 2)));
    }
  } else {
    disposeComposer();
  }

  const needMatRefresh = shadowToggled || shadowTypeChanged;
  const seenMats = needMatRefresh ? new Set() : null;
  for (const sc of [mapScene, battleScene, townScene?.scene]) {
    if (!sc) continue;
    // O(1) 缓存主光更新：高/中画质切换或 DRS 动态调档彻底免除 10,000+ 节点全场景遍历！
    const suns = getScenePrimarySuns(sc);
    const pauseMapShadow = sc === mapScene && (state.mode === 'battle' || state.mode === 'town');
    if (sc === mapScene) _mapShadowsPaused = pauseMapShadow;
    for (let i = 0; i < suns.length; i++) {
      const o = suns[i];
      o.castShadow = pauseMapShadow ? false : prof.shadows;
      if (prof.shadows && o.shadow && o.shadow.mapSize) {
        if (o.shadow.mapSize.width !== prof.shadowSize) {
          o.shadow.mapSize.set(prof.shadowSize, prof.shadowSize);
          o.shadow.map?.dispose();
          o.shadow.map = null;
        }
      }
    }
    // 仅当阴影总开关或阴影滤波类型真实切换时才标记材质重编译（彻底根除切换画质时的全场景着色器风暴！）
    if (seenMats) {
      sc.traverse(o => {
        if (o.material) {
          const arr = Array.isArray(o.material) ? o.material : [o.material];
          for (let i = 0; i < arr.length; i++) {
            const m = arr[i];
            if (m && !seenMats.has(m)) {
              seenMats.add(m);
              m.needsUpdate = true;
            }
          }
        }
      });
    }
  }
  const qElapsed = +(performance.now() - _qT0).toFixed(2);
  _qualitySwitchMetrics.count++;
  _qualitySwitchMetrics.lastMs = qElapsed;
  if (qElapsed > _qualitySwitchMetrics.maxMs) _qualitySwitchMetrics.maxMs = qElapsed;
}

function setQualityMode(q) {
  const valid = ['auto', 'high', 'medium', 'low'].includes(q) ? q : 'auto';
  state.quality = valid;
  safeWriteStorage('homm_quality', valid);
  if (valid === 'auto') {
    _autoLevel = IS_MOBILE ? 2 : 0;
    _drsStep = IS_MOBILE ? 1 : 0;
    _autoSlowStrikes = 0;
    _autoFastStrikes = 0;
    _autoGraceUntil = performance.now() + 3000;
    frameMonitor.reset();
  }
  applyQuality();
  return _effectiveTier;
}

function maybeStepAdaptiveQuality(nowMs, opts = null) {
  if (state.quality !== 'auto' || (_isSoftwareGpu && !opts?.bypassSoftwareGpu)) return;
  if (nowMs < _autoGraceUntil || (nowMs - _autoLastCheckAt) < 1500) return;
  _autoLastCheckAt = nowMs;
  const stats = frameMonitor.getStats();
  if (stats.samples < 45) return;

  const minLevel = IS_MOBILE ? 2 : 0;
  const minDrs = IS_MOBILE ? 1 : 0;
  // 动态分辨率缩放（DRS 1.5 -> 1.25 -> 1.0 -> 0.85）+ 分级特效自适应降档/回升（带冷却与迟滞防抖）
  if (stats.p95Ms > 38) {
    _autoFastStrikes = 0;
    _autoSlowStrikes++;
    if (_autoSlowStrikes >= 2 && (nowMs - _autoLastStepAt) >= 4500) {
      let changed = false;
      if (_autoLevel === 0) {
        _autoLevel = 1; // 优先关闭 Bloom 零清晰度损失降负载
        changed = true;
      } else if (_drsStep < DRS_LADDER.length - 1) {
        _drsStep++;
        if (_drsStep >= 2 && _autoLevel < 2) _autoLevel = 2;
        changed = true;
      } else if (_autoLevel < 3 && stats.p95Ms > 42) {
        _autoLevel = 3; // 最终档关闭实时阴影
        changed = true;
      }
      if (changed) {
        _autoSlowStrikes = 0;
        _autoLastStepAt = nowMs;
        _autoGraceUntil = nowMs + 2500;
        frameMonitor.reset();
        applyQuality();
      }
    }
  } else if (stats.p95Ms < 18 && stats.avgMs < 14) {
    _autoSlowStrikes = 0;
    _autoFastStrikes++;
    // 连续 6 秒（4 × 1.5s）稳定流畅才逐级回升 DRS 与特效，彻底杜绝抖动振荡
    if (_autoFastStrikes >= 4 && (nowMs - _autoLastStepAt) >= 6000) {
      let changed = false;
      if (_autoLevel > 2) {
        _autoLevel = 2;
        changed = true;
      } else if (_drsStep > minDrs) {
        _drsStep--;
        if (_drsStep <= 1 && _autoLevel > 1 && minLevel < 2) _autoLevel = 1;
        changed = true;
      } else if (_autoLevel > minLevel) {
        _autoLevel--;
        changed = true;
      }
      if (changed) {
        _autoFastStrikes = 0;
        _autoLastStepAt = nowMs;
        _autoGraceUntil = nowMs + 3500;
        frameMonitor.reset();
        applyQuality();
      }
    }
  } else {
    _autoSlowStrikes = 0;
    _autoFastStrikes = 0;
  }
}

function ensurePerfHudEl() {
  if (_perfHudEl && _perfHudEl.isConnected) return _perfHudEl;
  let el = document.getElementById('perf-hud-pill');
  if (!el) {
    el = document.createElement('div');
    el.id = 'perf-hud-pill';
    el.setAttribute('aria-live', 'off');
    el.style.cssText = 'position:fixed;top:48px;left:10px;z-index:9999;pointer-events:none;' +
      'padding:4px 9px;border-radius:6px;background:rgba(10,13,20,0.82);' +
      'border:1px solid rgba(212,175,90,0.50);color:#f7e8c4;' +
      'font:600 11px/1.35 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;' +
      'letter-spacing:0.2px;text-shadow:0 1px 2px #000;backdrop-filter:blur(4px);display:none;';
    document.body.appendChild(el);
  }
  _perfHudEl = el;
  return el;
}

function updatePerfHud(nowMs, force = false) {
  if (!_perfHudVisible) return;
  if (!force && (nowMs - _lastPerfHudTs) < 250) return;
  _lastPerfHudTs = nowMs;
  const el = ensurePerfHudEl();
  const fm = frameMonitor.getStats();
  const calls = renderer?.info?.render?.calls ?? 0;
  const tris = renderer?.info?.render?.triangles ?? 0;
  const geos = renderer?.info?.memory?.geometries ?? 0;
  const texs = renderer?.info?.memory?.textures ?? 0;
  const triK = (tris / 1000).toFixed(1);
  const shdw = renderer.shadowMap.enabled ? (renderer.shadowMap.needsUpdate ? 'ON' : 'HOLD') : 'OFF';
  const txt = `${fm.fps} FPS | ${fm.avgMs.toFixed(1)}ms | ${calls} Calls | ${triK}k Tris | Shdw:${shdw} | ${geos}/${texs} | ${_effectiveTier.toUpperCase()}`;
  if (txt !== _lastPerfHudTxt) {
    _lastPerfHudTxt = txt;
    el.textContent = txt;
  }
}

function togglePerfHud(force) {
  _perfHudVisible = (typeof force === 'boolean') ? force : !_perfHudVisible;
  const el = ensurePerfHudEl();
  el.style.display = _perfHudVisible ? 'block' : 'none';
  if (_perfHudVisible) updatePerfHud(performance.now(), true);
  return _perfHudVisible;
}

function getPerfStats() {
  const fm = frameMonitor.getStats();
  const activeScene = state.mode === 'town'
    ? (townScene?.scene || null)
    : (state.mode === 'battle' ? battleScene : mapScene);
  const scStats = getSceneStats(activeScene, renderer);
  return {
    mode: state.mode,
    quality: state.quality,
    effectiveTier: _effectiveTier,
    perfLowClass: !!document.body?.classList?.contains('perf-low'),
    bloomEnabled,
    composerAllocated: !!composer,
    shadowsEnabled: !!renderer.shadowMap.enabled,
    mapShadowsPaused: _mapShadowsPaused,
    pixelRatio: +renderer.getPixelRatio().toFixed(2),
    drsScale: DRS_LADDER[clamp(_drsStep, 0, DRS_LADDER.length - 1)],
    isSoftwareGpu: _isSoftwareGpu,
    contextLost: _webglContextLost,
    hasContextLostGuard: true,
    bootMs: _bootMetrics.elapsedMs,
    firstFrameMs: _bootMetrics.firstFrameMs,
    firstWorldFrameMs: _bootMetrics.firstWorldFrameMs,
    perfHud: _perfHudVisible,
    minimapDraws: minimap?.getDrawCount?.() ?? 0,
    minimapLastRedrawMs: minimap?.getLastRedrawMs?.() ?? 0,
    shadowPasses: _shadowPassesCount,
    shadowSkipped: _shadowSkippedCount,
    prewarmDone: _prewarmState.done,
    shadersPrecompiled: _prewarmState.shadersCompiled,
    uiMemoStats: { ..._refreshUiStats },
    raycastThrottle: { ..._raycastThrottleStats },
    fps: fm.fps,
    avgMs: fm.avgMs,
    p50Ms: fm.p50Ms,
    p95Ms: fm.p95Ms,
    samples: fm.samples,
    ...scStats,
  };
}

function benchmarkScene(frames = 15) {
  const n = clamp(Math.round(Number(frames) || 15), 3, 180);
  return new Promise((resolve) => {
    const samples = [];
    let lastTs = 0;
    let count = 0;
    const tick = (ts) => {
      if (lastTs > 0) {
        samples.push(Math.max(0.5, ts - lastTs));
        count++;
      }
      lastTs = ts;
      if (count < n) {
        requestAnimationFrame(tick);
        return;
      }
      samples.sort((a, b) => a - b);
      let sum = 0;
      for (let i = 0; i < samples.length; i++) sum += samples[i];
      const avgMs = +(sum / samples.length).toFixed(1);
      const p50Ms = +samples[Math.floor(samples.length * 0.5)].toFixed(1);
      const p95Ms = +samples[Math.min(samples.length - 1, Math.floor(samples.length * 0.95))].toFixed(1);
      const activeScene = state.mode === 'town'
        ? (townScene?.scene || null)
        : (state.mode === 'battle' ? battleScene : mapScene);
      const scStats = getSceneStats(activeScene, renderer);
      resolve({
        frames: samples.length,
        mode: state.mode,
        quality: state.quality,
        effectiveTier: _effectiveTier,
        drsScale: DRS_LADDER[clamp(_drsStep, 0, DRS_LADDER.length - 1)],
        fps: Math.round(1000 / Math.max(1, avgMs)),
        avgMs,
        p50Ms,
        p95Ms,
        calls: scStats.calls,
        triangles: scStats.triangles,
        meshes: scStats.meshes,
        visibleMeshes: scStats.visibleMeshes,
        castShadows: scStats.castShadows,
        geometries: scStats.geometries,
        textures: scStats.textures,
        programs: scStats.programs,
      });
    };
    requestAnimationFrame(tick);
  });
}

function getEngineHealth() {
  return {
    bootMs: _bootMetrics.elapsedMs,
    firstFrameMs: _bootMetrics.firstFrameMs,
    firstWorldFrameMs: _bootMetrics.firstWorldFrameMs,
    prewarmSlices: _prewarmState.slicesRun,
    prewarmTotalSlices: _prewarmState.totalSlices,
    prewarmDone: _prewarmState.done,
    prewarmTotalMs: _prewarmState.totalMs,
    shadersPrecompiled: _prewarmState.shadersCompiled,
    drsScale: DRS_LADDER[clamp(_drsStep, 0, DRS_LADDER.length - 1)],
    effectiveTier: _effectiveTier,
    perfLowClass: !!document.body?.classList?.contains('perf-low'),
    composerAllocated: !!composer,
    hasContextLostGuard: true,
    contextLost: _webglContextLost,
    mapShadowsPaused: _mapShadowsPaused,
    uiMemoStats: { ..._refreshUiStats },
    raycastThrottle: { ..._raycastThrottleStats },
    visibilityGuard: { ..._visibilityGuard },
    qualitySwitch: { ..._qualitySwitchMetrics },
    saveMetrics: { ..._saveMetrics, pendingAutoSave: _autoSaveTimer !== null },
    minimapLastRedrawMs: minimap?.getLastRedrawMs?.() ?? 0,
    minimapListeners: minimap?.activeListenerCount ?? 0,
    pendingTownFadeTimers: (_townFadeTimer ? 1 : 0) + (_townFadeRaf ? 1 : 0),
    battleLoads: getBattleLoadMetrics(),
    textureCache: getTextureCacheStats(),
  };
}

function getPerfReport() {
  const perf = getPerfStats();
  const health = getEngineHealth();
  const textures = getTextureCacheStats();
  const battleLoads = getBattleLoadMetrics();
  const domPerf = typeof ui?.getDomPerfStats === 'function' ? ui.getDomPerfStats() : null;
  const audio = getAudioSafetyStats();
  const utils = getUtilsPerfStats();
  const factory = getFactoryPoolStats();
  const rigging = getRigPerfStats();
  const loader = getLoaderCacheStats();
  const angel = getAngelPoolStats();
  const sharedMaterials = getSharedMaterialCacheSize();
  const jsHeapMB = (typeof performance !== 'undefined' && performance.memory && Number.isFinite(performance.memory.usedJSHeapSize))
    ? +(performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(2)
    : null;
  return {
    timestamp: Date.now(),
    mode: state.mode,
    scenario: state.scenario,
    townScenario: resolveTownScenarioKey(state.scenario),
    perf,
    health,
    textures,
    battleLoads,
    domPerf,
    audio,
    utils,
    factory,
    rigging,
    loader,
    angel,
    sharedMaterials,
    boot: {
      coreTotal: _bootMetrics.coreTotal,
      coreOk: _bootMetrics.coreOk,
      coreFallback: _bootMetrics.coreFallback,
      coreTimedOut: _bootMetrics.coreTimedOut,
      coreDegraded: _bootMetrics.coreDegraded,
      coreBuildingsRequested: _bootMetrics.coreBuildingsRequested,
      bootConcurrency: _bootMetrics.bootConcurrency,
      bgConcurrency: _bootMetrics.bgConcurrency,
      modelWaitMs: _bootMetrics.modelWaitMs,
      worldBuildMs: _bootMetrics.worldBuildMs,
      worldBuildCount: _bootMetrics.worldBuildCount,
      bootMs: _bootMetrics.elapsedMs,
      firstFrameMs: _bootMetrics.firstFrameMs,
      firstWorldFrameMs: _bootMetrics.firstWorldFrameMs,
      navToFirstFrameMs: _bootMetrics.navToFirstFrameMs,
      navToFirstWorldFrameMs: _bootMetrics.navToFirstWorldFrameMs,
      navToBootDoneMs: _bootMetrics.navToBootDoneMs,
      deferredRefreshCount: modelRefresher?.getStats?.().refreshCount ?? 0,
      deferredRefreshPending: modelRefresher?.isPending?.() ?? false,
    },
    bgAssets: {
      done: _bootMetrics.bgAssetsDone,
      ok: _bootMetrics.bgAssetsOk,
      total: _bootMetrics.bgAssetsTotal,
      failed: _bootMetrics.bgAssetsFailed,
    },
    jsHeapMB,
  };
}
function applyUiScale(sc) {
  const val = ['0.9', '1', '1.1'].includes(String(sc)) ? String(sc) : '1';
  state.uiScale = val;
  safeWriteStorage('homm_uiscale', val);
  document.documentElement.dataset.uiScale = val;
  for (const id of ['topbar', 'herobar', 'quest-tracker', 'battlebar', 'modal-box']) {
    const el = document.getElementById(id);
    if (el) el.style.zoom = val;
  }
  ui?._syncBattlebarClearance?.();
  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(() => ui?._syncBattlebarClearance?.());
  }
}

function applyColorblind(on, { rerenderModal = true } = {}) {
  state.colorblind = !!on;
  safeWriteStorage('homm_colorblind', state.colorblind ? '1' : '0');
  document.body.classList.toggle('cb-mode', state.colorblind);
  if (battle) {
    battle.highlight?.();
    if (battle.threatOverlay) battle.showAllEnemyThreats?.();
  }
  if (rerenderModal && ui?.isModalOpen?.()) {
    ui.refreshOpenModalI18n?.();
  }
}

function exportSaveJson() {
  saveGame();
  try {
    const stored = localStorage.getItem(SAVE_KEY);
    if (stored) return stored;
  } catch (e) {}
  if ((state.mode === 'map' || state.mode === 'town') && !state.over && !state.arena?.active && !state.skirmish) {
    try { return JSON.stringify(buildSavePayload()); } catch (e) {}
  }
  return null;
}
function importSaveJson(text, { hotLoad = true } = {}) {
  const en = getLang() === 'en';
  if (state.mode !== 'start' && state.mutators?.includes('ironman')) {
    ui.toast(en ? '☠ Ironman Mode: Save import disabled during an active run' : '☠ 铁人模式进行中禁用导入存档', 'warn');
    return false;
  }
  if (hotLoad && state.mode === 'start' && typeof startPending !== 'undefined' && startPending) {
    ui.toast(en ? 'Loading is in progress — please try importing again shortly' : '正在进入游戏，请稍后再试导入存档', 'warn');
    return false;
  }
  let data;
  try { data = JSON.parse(text); } catch (e) {
    ui.toast(en ? 'Import failed: invalid JSON save file' : '导入失败：不是合法的 JSON 存档', 'warn');
    return false;
  }
  const bad = validateSave(data);
  const needsRepair = !!bad || (typeof saveNeedsRepair === 'function'
    ? saveNeedsRepair(data)
    : (data?.v !== 2 || data?.state?.buildQueue == null
      || (Array.isArray(data?.state?.hero?.army) && data.state.hero.army.some(a => !a || typeof a !== 'object' || Array.isArray(a) || !Number.isFinite(a.count) || a.count <= 0))
      || (Array.isArray(data?.state?.heroes) && (
        data.state.heroes.some(h => Array.isArray(h?.army) && h.army.some(a => !a || typeof a !== 'object' || Array.isArray(a) || !Number.isFinite(a.count) || a.count <= 0))
        || (data.state.heroes.length > 0 && (!Number.isInteger(data.state.activeHeroIdx) || data.state.activeHeroIdx < 0 || data.state.activeHeroIdx >= data.state.heroes.length))
      ))));
  if (needsRepair) {
    const repaired = repairSaveV2(data);
    if (repaired) {
      data = repaired;
    } else {
      let enReason = bad ? 'malformed save structure' : 'invalid hero or army data';
      let zhReason = bad || 'state.hero.army 含非法或空部队';
      if (bad) {
        if (bad.includes('state.hero')) enReason = 'invalid hero or army data';
        else if (bad.includes('state.res') || bad.includes('state.mines') || bad.includes('state.day')) enReason = 'invalid economy or day data';
        else if (bad.includes('world.types')) enReason = 'invalid world map dimensions';
        else if (bad.includes('world.')) enReason = 'corrupted world map data';
        else if (bad.includes('缺少')) enReason = 'missing required save fields';
      }
      ui.toast(en ? `Import failed: ${enReason}` : `导入失败：${zhReason}`, 'warn');
      return false;
    }
  }
  const cleanJson = JSON.stringify(data);
  try {
    const prevRaw = localStorage.getItem(SAVE_KEY);
    if (prevRaw && prevRaw !== cleanJson) {
      const prevParsed = JSON.parse(prevRaw);
      if (!validateSave(prevParsed)) localStorage.setItem(SAVE_KEY + '_bak', prevRaw);
    }
  } catch (e) { /* 忽略备份异常 */ }
  if (!safeWriteStorage(SAVE_KEY, cleanJson)) {
    ui.toast(en ? '⚠ Storage full or restricted — save file could not be persisted' : '⚠ 浏览器存储空间不足或权限受限，无法写入导入存档', 'warn');
    return false;
  }
  _importedSavePending = true;
  if (hotLoad) {
    const importedDay = data.state?.day || 1;
    if (state.mode === 'start') {
      beginGame(() => { initAudio(); continueGame({ importedDay }); });
    } else {
      continueGame({ importedDay });
    }
  }
  return true;
}

function openSettings() {
  ui.openSettings({
    muted: state.muted,
    getMuted: () => !!state.muted,
    quality: state.quality,
    effectiveTier: _effectiveTier,
    perfHud: _perfHudVisible,
    perfHudEnabled: _perfHudVisible,
    getPerfHud: () => _perfHudVisible,
    onTogglePerfHud: on => togglePerfHud(on),
    volumes: getVolumes(),
    getVolumes: () => getVolumes(),
    dayLocked: state.dayLocked,
    uiScale: state.uiScale,
    colorblind: state.colorblind,
    ironman: !!state.mutators?.includes('ironman'),
    slots: (state.mode === 'map' || state.mode === 'town') ? listSaveSlots() : [],
    getSlots: () => ((state.mode === 'map' || state.mode === 'town') ? listSaveSlots() : []),
    onUiScale: sc => applyUiScale(sc),
    onColorblind: on => applyColorblind(on, { rerenderModal: false }),
    onMute: m => applyMuteState(m, { showToast: false }),
    onLangChange: () => syncAllLanguageUI(),
    onVolume: v => {
      setVolumes(v);
      refreshBgmVolume();
    },
    onQuality: q => setQualityMode(q),
    onDayLock: locked => {
      state.dayLocked = locked;
      world.setDayLocked(locked);
      safeWriteStorage('homm_daylock', locked ? '1' : '0');
      syncDayPhasePill();
      if (state.mode === 'town' && townScene?.active) {
        townScene.syncState(state, { timeOfDay: getWorldTimeOfDay() });
        markShadowDirty();
      }
    },
    onSaveSlot: slot => {
      const en = getLang() === 'en';
      if (state.mutators?.includes('ironman')) {
        ui.toast(en ? '☠ Ironman Mode: Manual save slots are locked' : '☠ 铁人模式已锁定手动存档槽位', 'warn');
        return false;
      }
      if ((state.mode !== 'map' && state.mode !== 'town') || state.over || state.arena?.active || state.skirmish) {
        ui.toast(i18nT('save.townMapOnly', en
          ? 'Saving is only available on the World Map or in Castle'
          : '仅可在大地图或主城模式下保存'), 'warn');
        return false;
      }
      if (saveGame(SLOT_PREFIX + slot)) {
        ui.toast(en ? `Saved to Slot ${slot}` : `已保存到手动槽位 ${slot}`, 'good');
        return true;
      }
      ui.toast(en ? `⚠ Storage full or restricted — Save Slot ${slot} could not be written` : `⚠ 浏览器存储空间不足或权限受限，手动槽位 ${slot} 写入失败`, 'warn');
      return false;
    },
    onLoadSlot: slot => loadFromSlot(slot),
    onReturnTitle: () => returnToTitleScreen(),
    onExport: () => exportSaveJson(),
    onImport: (text) => importSaveJson(text),
    onOpenHeroSheet: state.mode === 'map' ? () => openHeroSheetModal() : null,
    onOpenKingdom: (state.mode === 'map' || state.mode === 'battle') ? () => openKingdomModal() : null,
    onOpenCodex: (state.mode === 'map' || state.mode === 'battle') ? () => { playUiSfx('page'); ui.openCodex(); } : null,
    onOpenAchievements: (state.mode === 'map' || state.mode === 'battle') ? () => ui.openAchievements(loadRecords()) : null,
    offlineState: offlineManager.getSnapshot(),
    getOfflineState: () => offlineManager.getSnapshot(),
    onCheckOffline: () => offlineManager.inspect(),
    onPrepareOffline: async () => {
      const st = await offlineManager.prepare();
      const en = getLang() === 'en';
      if (st.status === 'ready') {
        ui.toast(i18nT('set.offline.toastReady', en ? 'Offline package ready' : '离线包已就绪'), 'good');
      } else if (st.status === 'uncontrolled') {
        ui.toast(i18nT('set.offline.toastUncontrolled', en ? 'Service Worker not active yet — reload and retry' : '离线服务尚未接管，请刷新后重试'), 'warn');
      } else if (st.status === 'missing') {
        const tpl = i18nT('set.offline.toastMissing', en ? '{missing} offline files still missing' : '仍有 {missing} 个离线文件缺失');
        ui.toast(tpl.replace('{missing}', String(st.missingTotal || 0)), 'warn');
      }
      return st;
    },
  });
  Promise.resolve().then(() => offlineManager.inspect()).catch(() => {});
}

function maybeSpawnEnemy() {
  const castle = [...world.objects.values()].find(o => o.kind === 'enemyCastle');
  if (!castle || state.day % DIFF.enemyReinforceInterval !== 0 || world.enemyHeroes.length >= DIFF.enemyMaxHeroes) return null;
  if (isEnemyAiV2Active()) {
    const pos = findFairEnemySpawnTile(castle);
    if (!pos) return null;
    const eh = world.spawnEnemyHero(pos.x, pos.y);
    if (!eh) return null;
    if (getEnemyAiTuning().spawnStandbyDays > 0) _enemySpawnStandby.add(eh);
    ui.toast(getLang() === 'en'
      ? `Enemy Castle dispatched [${enemyNameLabel(eh.data.name, 'Shadow Lord')}]!`
      : `敌方城堡派出了【${eh.data.name}】！`, 'warn');
    sfx('lose');
    return eh;
  }
  // 在城堡附近找空地
  for (let i = 0; i < 20; i++) {
    const x = castle.x + Math.floor(Math.random() * 5) - 2;
    const y = castle.y + Math.floor(Math.random() * 5) - 2;
    if (world.inBounds(x, y) && (world.type[x][y] === 'grass' || world.type[x][y] === 'forest') &&
        !world.objects.has(x + ',' + y) && !(x === world.hero.x && y === world.hero.y)) {
      const eh = world.spawnEnemyHero(x, y);
      ui.toast(getLang() === 'en'
        ? `Enemy Castle dispatched [${enemyNameLabel(eh.data.name, 'Shadow Lord')}]!`
        : `敌方城堡派出了【${eh.data.name}】！`, 'warn');
      sfx('lose');
      return eh;
    }
  }
  return null;
}

function startArenaRun(classId = 'paladin', opts = null) {
  _enemySpawnStandby.clear();
  _bootPrebuiltShowcaseClean = false;
  cancelPendingAutoSave();
  disposeBattleSafe();
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  clearTimeout(_campaignDecreeTimer);
  _campaignDecreeTimer = null;
  clearTownFade();
  _worldSessionGen++;
  state.skirmish = null;
  togglePhotoMode(false, { silent: true });
  world.setDimensionDoorMode?.(false);
  ui.hideDimensionDoorBar();
  if (opts && opts.resume && opts.resume.hero) {
    const sv = opts.resume;
    state.arena = {
      active: true,
      hardcore: !!sv.hardcore,
      dailyMod: sv.dailyMod || null,
      wave: Math.max(1, sv.wave || 1),
      totalKills: sv.totalKills || 0,
      hero: Object.assign(createBaseHero(), sv.hero, {
        skills: { ...(sv.hero.skills || {}) },
        artifacts: [...(sv.hero.artifacts || [])],
        army: (sv.hero.army || []).map(a => ({ ...a })),
      }),
      mageTier: sv.mageTier || 1,
      unlockedSpells: [...(sv.unlockedSpells || [])],
    };
    state.over = false;
    ui.hideStart();
    world.setShowcaseMode(false);
    controls.enabled = true;
    ui.toast(getLang() === 'en'
      ? `🔄 Resuming Endless Arena Tower · Wave ${state.arena.wave}!`
      : `🔄 续战无尽试炼塔第 ${state.arena.wave} 层！`, 'good');
    launchArenaWave();
    return;
  }
  clearArenaRun();
  const cls = HERO_CLASSES[classId] || HERO_CLASSES.paladin;
  const h = createBaseHero({
    id: 'arena_hero',
    name: cls.name,
    classId: cls.id,
    army: createArenaStartingArmy(cls.id),
  });
  h.atk += (cls.bonus?.atk || 0) + 1;
  h.def += (cls.bonus?.def || 0) + 1;
  h.mpMax += (cls.bonus?.mp || 0) + 2;
  h.mp = h.mpMax;
  Object.assign(h.skills, cls.startSkills || {});
  const dailyMod = opts?.dailyMod || null;
  if (dailyMod?.id === 'mana_surge') { h.mpMax += 10; h.mp = h.mpMax; }
  state.arena = {
    active: true,
    hardcore: !!opts?.hardcore,
    dailyMod,
    wave: 1,
    totalKills: 0,
    hero: h,
    mageTier: cls.id === 'archmage' ? 2 : 1,
    unlockedSpells: [],
  };
  state.over = false;
  ui.hideStart();
  world.setShowcaseMode(false);
  controls.enabled = true;
  launchArenaWave();
}

function launchArenaWave() {
  const ar = state.arena;
  if (!ar || !ar.active) return;
  if (ar.wave >= 2) saveArenaRun(ar);
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  disposeBattleSafe();
  const _arenaLoadT0 = performance.now();
  battleScene = new THREE.Scene();
  battleScene.environment = envMap;
  const wDef = getArenaWave(ar.wave, !!ar.hardcore);
  ar.hero.mp = ar.hero.mpMax;
  const titanMult = ar.dailyMod?.id === 'titan_clash' ? 1.35 : 1;
  const startArmy = ar.hero.army.map(a => ({ ...a }));
  const battlePlayerArmy = ar.hero.army.map(a => ({ type: a.type, count: Math.max(1, Math.round(a.count * titanMult)) }));
  const battleEnemyArmy = wDef.stacks.map(s => ({ type: s.type, count: Math.max(1, Math.round(s.count * titanMult)) }));
  flashSceneFade();
  state.mode = 'battle';
  _cachedPrimaryAction = null;
  _lastPrimaryActionSig = '';
  ui.updatePrimaryAction?.(null);
  syncMapSceneShadowPause();
  ui.setMode('battle');
  setCameraBattle();
  stopBgm();
  stopMapAmbience();
  stopCastleMusic();
  stopBattleMusic();
  if (!state.muted) {
    playUiSfx('siege_horn');
    startBattleMusic(!!wDef.isBoss || !!wDef.isSiege);
  }
  if (wDef.isBoss && ar.hero.army.some(a => a.type === 'angel')) {
    unlockAchievement('dragon_archangel');
  }
  let arenaBat = null;
  arenaBat = battle = new Battle({
    scene: battleScene,
    playerArmy: battlePlayerArmy,
    enemyArmy: battleEnemyArmy,
    hero: ar.hero,
    enemyHero: wDef.enemyHero || null,
    theme: wDef.theme || 'grass',
    isSiege: !!wDef.isSiege,
    isBoss: !!wDef.isBoss,
    isArena: true,
    arenaMod: ar.dailyMod || null,
    homeFortress: false,
    mageTier: ar.mageTier,
    unlockedSpells: ar.unlockedSpells,
    buildings: {},
    warMachines: { tent: ar.wave >= 3, ballista: ar.wave >= 5, ammo_cart: ar.wave >= 4 },
    weekEvent: null,
    shadows: resolveQualityProfile().shadows,
    ui,
    onSpellCast: (spKey) => {
      _spellHoverInfo = null;
      ui.hideSpellCastBar();
      playSpellImpactAccent(spKey);
      addCareerStat('spellsCast', 1);
      if (['meteor', 'resurrect', 'prayer', 'inferno'].includes(spKey)) unlockAchievement('spell_archmaster');
    },
    onLuckTrigger: () => unlockAchievement('lucky_strike'),
    onCameraPunch: (p, s) => triggerBattleCameraPunch(p, s),
    onEnd: (win, surviving, kills, report) => {
      if (battle !== arenaBat || arenaBat?._disposed) return;
      onArenaWaveEnd(win, surviving, kills || 0, startArmy, report);
    },
  });
  if (!battle.over && !battle.busy && !battle.autoBattle && battle.active?.side === 0) {
    battle.refreshUI?.();
    syncBattleEmphasisState();
  }
  recordBattleLoad(performance.now() - _arenaLoadT0, { theme: wDef.theme || 'grass', isSiege: !!wDef.isSiege, isBoss: !!wDef.isBoss });
  ui.toast(getLang() === 'en'
    ? `🗼 Endless Arena Tower · ${arenaWaveTitle(wDef)}`
    : `🗼 无尽试炼塔 · ${wDef.title}`, 'round');
}

function onArenaWaveEnd(win, surviving, kills, startArmy, report) {
  disposeBattleSafe();
  togglePhotoMode(false, { silent: true });
  stopBattleMusic();
  const ar = state.arena;
  if (!ar || !ar.active) return;
  ar.totalKills += kills;
  addCareerStat('totalKills', kills);

  if (win === true) {
    addCareerStat('battlesWon', 1);
    if (ar.wave >= 5) {
      unlockAchievement('arena_champion');
      if (ar.hardcore) unlockAchievement('arena_ascended');
    }
    if (ar.wave >= 10) unlockAchievement('arena_wave10');
    const rec = recordArenaWave(ar.wave, ar.hero.classId);
    // 战后抚恤复活伤兵（常规 25% / 狂暴契约 40%，titan_clash 需折算回标准编制防滚雪球膨胀）
    const titanMult = ar.dailyMod?.id === 'titan_clash' ? 1.35 : 1;
    const revRate = ar.dailyMod?.id === 'holy_aegis' ? 0.18 : (ar.hardcore ? 0.40 : 0.25);
    const nextArmy = [];
    for (const st of startArmy) {
      const rawRem = (surviving || []).find(x => x.type === st.type)?.count || 0;
      const rem = titanMult > 1 ? Math.min(st.count, Math.round(rawRem / titanMult)) : Math.min(st.count, rawRem);
      const lost = Math.max(0, st.count - rem);
      const count = rem + Math.ceil(lost * revRate);
      if (count > 0) nextArmy.push({ type: st.type, count });
    }
    ar.hero.army = nextArmy.length ? nextArmy : [{ type: 'pikeman', count: 12 }];
    // 每层自动成长 1 级属性
    ar.hero.level++;
    if (ar.hero.level % 2) ar.hero.atk++; else ar.hero.def++;
    ar.hero.mpMax += 2;
    ar.hero.mp = ar.hero.mpMax;

    const choices = rollArenaDraftChoices(ar.wave, ar.hero, !!ar.hardcore);
    const nextWave = getArenaWave(ar.wave + 1, !!ar.hardcore);
    if (ar.wave === 5 || ar.wave === 7 || ar.wave >= 10) playUiSfx('victory');
    else playRichSfx('achievement');
    ui.openArenaDraftModal(ar, choices, nextWave, pick => {
      if (pick.id === 'troop') {
        const ex = ar.hero.army.find(a => a.type === pick.unitType);
        if (ex) ex.count += pick.unitCount;
        else if (ar.hero.army.length < 7) ar.hero.army.push({ type: pick.unitType, count: pick.unitCount });
        else ar.hero.army[0].count += pick.unitCount;
      } else if (pick.id === 'artifact' && pick.artifactKey) {
        applyArtifactEffect(ar.hero, null, pick.artifactKey);
      } else if (pick.id === 'stats') {
        ar.hero.atk += 2; ar.hero.def += 2; ar.hero.mpMax += 6; ar.hero.mp = ar.hero.mpMax;
      } else if (pick.id === 'revive_buff') {
        ar.hero.army.forEach(a => { a.count = Math.max(a.count + 1, Math.round(a.count * 1.25)); });
        ar.hero.atk += 1; ar.hero.def += 1;
      } else if (pick.id === 'arcane_mastery') {
        ar.mageTier = 3;
        ar.hero.mpMax += 6; ar.hero.mp = ar.hero.mpMax;
        const sk = ar.hero.classId === 'archmage' ? 'sorcery' : 'offense';
        ar.hero.skills[sk] = Math.min(3, (ar.hero.skills[sk] || 0) + 1);
      } else if (pick.id === 'talent_breakthrough' && pick.skillKey) {
        const sk = pick.skillKey;
        ar.hero.skills[sk] = Math.min(SKILLS[sk]?.max || 3, (ar.hero.skills[sk] || 0) + 1);
        ar.hero.army.forEach(a => { a.count = Math.max(a.count + 1, Math.round(a.count * 1.20)); });
        ar.hero.mp = ar.hero.mpMax;
      }
      playRichSfx('upgrade_all');
      ar.wave++;
      launchArenaWave();
    }, () => {
      saveArenaRun({ ...ar, wave: ar.wave + 1 });
      returnToTitleScreen();
    });
    void rec;
  } else {
    const rec = loadArenaRecord();
    clearArenaRun();
    playUiSfx('defeat');
    ui.openArenaOverModal(ar, rec.bestWave, () => {
      startArenaRun(ar.hero.classId, { hardcore: !!ar.hardcore, dailyMod: ar.dailyMod || null });
    }, () => {
      returnToTitleScreen();
    });
  }
}

function startSkirmishBattle(cfg = {}) {
  _enemySpawnStandby.clear();
  _bootPrebuiltShowcaseClean = false;
  cancelPendingAutoSave();
  disposeBattleSafe();
  clearTimeout(_campaignDecreeTimer);
  _campaignDecreeTimer = null;
  clearTownFade();
  _worldSessionGen++;
  state.arena = null;
  togglePhotoMode(false, { silent: true });
  world.setDimensionDoorMode?.(false);
  ui.hideDimensionDoorBar();
  const preset = SKIRMISH_PRESETS.find(p => p.id === cfg.presetId) || SKIRMISH_PRESETS[0];
  const classId = cfg.classId || preset.defaultClass || 'paladin';
  const theme = cfg.theme || preset.theme || 'grass';
  const scale = Number(cfg.scale) || 1;
  const cls = HERO_CLASSES[classId] || HERO_CLASSES.paladin;
  const pArmySrc = Array.isArray(cfg.playerArmy) && cfg.playerArmy.length
    ? cfg.playerArmy.map(a => ({ type: a.type, count: Math.max(1, Math.round(a.count)) }))
    : preset.playerArmy.map(a => ({ type: a.type, count: Math.max(1, Math.round(a.count * scale)) }));
  const eArmySrc = Array.isArray(cfg.enemyArmy) && cfg.enemyArmy.length
    ? cfg.enemyArmy.map(a => ({ type: a.type, count: Math.max(1, Math.round(a.count)) }))
    : preset.enemyArmy.map(s => ({ ...s }));
  const wmCfg = cfg.warMachines ? { ...cfg.warMachines } : { ...(preset.warMachines || {}) };
  const h = createBaseHero({
    id: 'skirmish_hero',
    name: cls.name,
    classId: cls.id,
    army: pArmySrc,
  });
  h.level = preset.heroLevel || 5;
  h.atk = (preset.atk || 4) + (cls.bonus?.atk || 0);
  h.def = (preset.def || 4) + (cls.bonus?.def || 0);
  h.mpMax = (preset.mpMax || 18) + (cls.bonus?.mp || 0);
  h.mp = h.mpMax;
  h.skills = { ...(cls.startSkills || {}), ...(preset.skills || {}) };
  for (const art of (preset.artifacts || [])) applyArtifactEffect(h, null, art);
  h.mp = h.mpMax;

  const finalCfg = { presetId: preset.id, title: cfg.title || preset.title, classId, theme, scale, spectator: !!cfg.spectator, playerArmy: pArmySrc, enemyArmy: eArmySrc, warMachines: wmCfg };
  state.skirmish = finalCfg;
  state.arena = null;
  state.over = false;
  ui.hideStart();
  world.setShowcaseMode(false);
  controls.enabled = true;
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  disposeBattleSafe();
  const _skirmLoadT0 = performance.now();
  battleScene = new THREE.Scene();
  battleScene.environment = envMap;
  flashSceneFade();
  state.mode = 'battle';
  _cachedPrimaryAction = null;
  _lastPrimaryActionSig = '';
  ui.updatePrimaryAction?.(null);
  syncMapSceneShadowPause();
  ui.setMode('battle');
  setCameraBattle();
  stopBgm();
  stopMapAmbience();
  stopCastleMusic();
  stopBattleMusic();
  const isSiege = theme === 'siege';
  const isBoss = eArmySrc.some(s => s.type === 'dragon');
  if (!state.muted) {
    playUiSfx('siege_horn');
    startBattleMusic(isBoss || isSiege);
  }
  let skirmBat = null;
  skirmBat = battle = new Battle({
    scene: battleScene,
    playerArmy: h.army.map(a => ({ ...a })),
    enemyArmy: eArmySrc.map(s => ({ ...s })),
    hero: h,
    enemyHero: preset.enemyHero ? { ...preset.enemyHero } : null,
    theme,
    isSiege,
    isBoss,
    isArena: true,
    homeFortress: false,
    mageTier: preset.mageTier || 2,
    unlockedSpells: preset.mageTier >= 3 ? ['meteor', 'resurrect', 'prayer', 'inferno', 'chain', 'frost', 'blind'] : ['frost', 'blind'],
    buildings: {},
    warMachines: wmCfg,
    weekEvent: null,
    shadows: resolveQualityProfile().shadows,
    startAutoBattle: !!cfg.spectator,
    ui,
    onSpellCast: (spKey) => {
      _spellHoverInfo = null;
      ui.hideSpellCastBar();
      playSpellImpactAccent(spKey);
    },
    onLuckTrigger: () => {},
    onCameraPunch: (p, s) => triggerBattleCameraPunch(p, s),
    onEnd: (win, surviving, kills, report) => {
      if (battle !== skirmBat || skirmBat?._disposed) return;
      onSkirmishEnd(win, surviving, kills || 0, report, finalCfg);
    },
  });
  if (cfg.spectator && battle.autoBattle) {
    applyAutoTempSpeed(battle);
    ui.updateBattleTools?.({ autoBattle: true, speedMult: battle.speedMult || 1, takeoverPending: false });
    ui.setAutoBattleIndicator(!photoMode ? 'auto' : 'off', { speedMult: battle.speedMult || 1 });
    syncBattleEmphasisState();
  } else if (!battle.over && !battle.busy && !battle.autoBattle && battle.active?.side === 0) {
    battle.refreshUI?.();
    syncBattleEmphasisState();
  }
  recordBattleLoad(performance.now() - _skirmLoadT0, { theme, isSiege, isBoss });
  const enSk = getLang() === 'en';
  const skTitle = enSk ? (skirmishPresetLabel(preset)?.title || 'Custom Skirmish') : finalCfg.title;
  ui.toast(
    cfg.spectator
      ? (enSk ? `🤖 AI vs AI Spectator Skirmish · ${skTitle} (Press A to take command)` : `🤖 双AI观战演武 · ${finalCfg.title}（按 A 随时接管手动指挥）`)
      : (enSk ? `⚔ Custom Skirmish · ${skTitle}` : `⚔ 自定义演武场 · ${finalCfg.title}`),
    'round'
  );
}

function onSkirmishEnd(win, surviving, kills, report, cfg) {
  disposeBattleSafe();
  togglePhotoMode(false, { silent: true });
  stopBattleMusic();
  playUiSfx(win === true ? 'royal_victory' : 'defeat');
  if (win === true) unlockAchievement('skirmish_victor');
  ui.openSkirmishResultModal(
    win === true,
    cfg,
    kills,
    report,
    () => startSkirmishBattle(cfg),
    () => {
      returnToTitleScreen();
      ui.openSkirmishModal(newCfg => startSkirmishBattle(newCfg));
    },
    () => returnToTitleScreen()
  );
}

function flashSceneFade() {
  if (isReducedMotion()) return;
  const el = document.getElementById('scene-fade');
  if (!el) return;
  el.classList.add('flash');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('flash')));
}

let preBattleSnapshot = null;

function restorePreBattleMapState(snap = preBattleSnapshot) {
  if (!snap) return false;
  state.over = false;
  state.hero.army = snap.army.map(a => ({ ...a }));
  state.hero.mp = snap.mp;
  preBattleSnapshot = null;
  state.mode = 'map';
  syncMapSceneShadowPause();
  cameraFree = false;
  armEndTurnKeyGuard(420);
  ui.setMode('map');
  if (!state.muted) { startBgm(); startMapAmbience(); }
  setCameraMap(true);
  refreshUI();
  saveGame();
  modelRefresher?.onReturnToMap?.();
  ui.toast(i18nT('end.returnedMapToast', getLang() === 'en' ? 'Returned to map before battle — army & mana restored.' : '已退回战前地图，兵力与魔力已完全恢复。'), 'good');
  return true;
}

function restartFreshCampaignFromEnd() {
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + '_bak'); } catch (e) {}
  ui.closeModal?.();
  if (isRecommendedFirstRun()) startRecommendedGame();
  else startNewGame({ scenario: state.scenario || 'classic', heroClass: state.heroClass || 'paladin' });
  syncContinueSaveButton?.();
}

function startBattle(encounterObj) {
  _skillChoiceSessionActive = false;
  _paPreviewActive = false;
  const _battleLoadT0 = performance.now();
  disposeBattleSafe();
  closeTownScreen({ restoreMode: false, fromCloseModal: true });
  togglePhotoMode(false, { silent: true });
  world?.setDimensionDoorMode?.(false);
  ui.hideDimensionDoorBar();
  ui.closeModal();
  flashSceneFade();
  if (!state.mutators?.includes('ironman') && !state.arena?.active) {
    preBattleSnapshot = {
      heroId: state.hero.id,
      army: state.hero.army.map(a => ({ ...a })),
      mp: state.hero.mp,
      encounterObj,
    };
  } else {
    preBattleSnapshot = null;
  }
  state.mode = 'battle';
  _cachedPrimaryAction = null;
  _lastPrimaryActionSig = '';
  ui.updatePrimaryAction?.(null);
  syncMapSceneShadowPause();
  world.pending = null;
  world._undoState = null;
  world?.setHoverTile?.(null);
  world?.hidePath?.();
  clearGrantLog();
  ui.setUndoAvailable(false);
  battleScene = new THREE.Scene();
  battleScene.environment = envMap;
  const enemyArmy = encounterObj.data.stacks.map(s => ({ ...s }));
  let enemyHero = { atk: 0, def: 0, canCast: false };
  if (encounterObj.kind === 'enemyHero')
    enemyHero = { atk: 1 + Math.floor(state.day / DIFF.enemyHeroAtkRate), def: 1 + Math.floor(state.day / DIFF.enemyHeroDefRate), canCast: true, mp: 8 + state.day };
  else if (encounterObj.kind === 'enemyCastle')
    enemyHero = { atk: 3, def: 3, canCast: true, mp: 14 };
  ui.setMode('battle');
  setCameraBattle();
  stopBgm();
  stopMapAmbience();
  stopCastleMusic();
  stopBattleMusic();
  if (!state.muted) {
    const isEpicBattle = !!encounterObj.data.boss || !!encounterObj.data.isUtopia || encounterObj.kind === 'enemyCastle';
    if (isEpicBattle) playUiSfx('siege_horn');
    else playRichSfx('horn');
    startBattleMusic(isEpicBattle);
  }

  // 按遭遇类型与地形选择专属史诗战场主题（含黑龙火山巢穴、龙之圣殿与攻城战！）
  const tileT = world.type[world.hero.x][world.hero.y];
  let theme = tileT === 'forest' ? 'forest' : (state.scenario === 'ashen' ? 'waste' : (Math.random() < 0.18 ? 'waste' : 'grass'));
  if (encounterObj.data.boss || encounterObj.data.isUtopia) theme = 'dragon';
  else if (encounterObj.kind === 'enemyCastle') theme = 'siege';

  const startPlayerTotal = state.hero.army.reduce((s, a) => s + a.count, 0);
  const mageTier = state.buildings.mage_guild_3 ? 3 : (state.buildings.mage_guild_2 ? 2 : 1);
  const homeFortress = !!(
    encounterObj.kind !== 'enemyCastle' && !encounterObj.data.boss &&
    world.castlePos && (state.buildings.citadel || state.buildings.castle_keep) &&
    Math.max(Math.abs(world.hero.x - world.castlePos.x), Math.abs(world.hero.y - world.castlePos.y)) <= 2
  );
  const wmPass = { ...(state.warMachines || {}), ...(homeFortress ? { home_fortress: true } : {}) };

  if (encounterObj.data.boss && state.hero.army.some(a => a.type === 'angel')) {
    unlockAchievement('dragon_archangel');
  }
  let worldBat = null;
  worldBat = battle = new Battle({
    scene: battleScene,
    playerArmy: state.hero.army.map(a => ({ ...a })),
    enemyArmy,
    hero: state.hero,
    enemyHero,
    theme,
    isSiege: encounterObj.kind === 'enemyCastle',
    isBoss: !!encounterObj.data.boss,
    homeFortress,
    mageTier,
    unlockedSpells: state.unlockedSpells || [],
    buildings: state.buildings || {},
    warMachines: wmPass,
    weekEvent: state.weekEvent || null,
    mutators: state.mutators || [],
    shadows: resolveQualityProfile().shadows,
    ui,
    onSpellCast: (spKey) => {
      _spellHoverInfo = null;
      ui.hideSpellCastBar();
      playSpellImpactAccent(spKey);
      addCareerStat('spellsCast', 1);
      if (['meteor', 'resurrect', 'prayer', 'inferno'].includes(spKey)) unlockAchievement('spell_archmaster');
    },
    onLuckTrigger: () => unlockAchievement('lucky_strike'),
    onCameraPunch: (p, s) => triggerBattleCameraPunch(p, s),
    onEnd: (win, surviving, kills, report) => {
      if (battle !== worldBat || worldBat?._disposed) return;
      onBattleEnd(win, surviving, encounterObj, kills || 0, startPlayerTotal, report);
    },
  });
  if (!battle.over && !battle.busy && !battle.autoBattle && battle.active?.side === 0) {
    battle.refreshUI?.();
    syncBattleEmphasisState();
  }
  recordBattleLoad(performance.now() - _battleLoadT0, { theme, isSiege: encounterObj.kind === 'enemyCastle', isBoss: !!encounterObj.data.boss });
  const enStart = getLang() === 'en';
  const title = encounterObj.data.boss
    ? (enStart ? '⚔ Final Showdown: Black Dragon Lair!' : '⚔ 决战黑龙巢穴！')
    : encounterObj.kind === 'enemyHero'
      ? (enStart ? `${enemyNameLabel(encounterObj.data.name, 'Shadow Lord')} charges into battle!` : `${encounterObj.data.name} 杀到阵前！`)
      : encounterObj.kind === 'enemyCastle'
        ? (enStart ? `🏰 Siege Battle: Assaulting [${enemyNameLabel(encounterObj.data.name, 'Enemy Castle')}]!` : `🏰 攻城战：进军【${encounterObj.data.name || '敌方城堡'}】！`)
        : (enStart ? 'Enemies engaged — Battle Begins!' : '遭遇敌人，战斗开始！');
  ui.toast(title, 'warn');
}

// 升级后弹出技能选择（单会话连续多点结算）
let _skillChoiceSessionActive = false;

function settleHeroSkillPick(h, key, opts = {}) {
  const worldRef = opts.world || world;
  const stateRef = opts.state || state;
  if (!h || !key) return { ok: false, key, isMythic: false, level: 0, newSpells: [], forestMastered: false, masteryUnlocked: false };
  h.skills = h.skills || {};
  stateRef.unlockedSpells = stateRef.unlockedSpells || [];
  const mageTier = stateRef?.buildings?.mage_guild_3 ? 3 : (stateRef?.buildings?.mage_guild_2 ? 2 : 1);
  if (key === '__atk') {
    h.atk = (Number(h.atk) || 0) + 1;
    return { ok: true, key, isMythic: true, level: h.atk, newSpells: [], forestMastered: false, masteryUnlocked: false };
  }
  if (key === '__def') {
    h.def = (Number(h.def) || 0) + 1;
    return { ok: true, key, isMythic: true, level: h.def, newSpells: [], forestMastered: false, masteryUnlocked: false };
  }
  if (key === '__mp') {
    h.mpMax = (Number(h.mpMax) || 0) + 4;
    h.mp = (Number(h.mp) || 0) + 4;
    return { ok: true, key, isMythic: true, level: h.mpMax, newSpells: [], forestMastered: false, masteryUnlocked: false };
  }
  if (SKILLS[key]) {
    const maxLv = SKILLS[key].max || 3;
    const prevLv = Number(h.skills[key]) || 0;
    const newLv = Math.min(maxLv, prevLv + 1);
    h.skills[key] = newLv;
    let newSpells = [];
    let forestMastered = false;
    const masteryUnlocked = prevLv < maxLv && newLv >= maxLv;
    if (key === 'logistics') {
      const matchesStateHero = !stateRef?.hero || stateRef.hero === h || (h.id != null && stateRef.hero.id === h.id);
      const isWorldHeroOwner = !!worldRef?.hero && matchesStateHero && (!worldRef.playerHeroes || !Number.isInteger(stateRef?.activeHeroIdx) || worldRef.playerHeroes[stateRef.activeHeroIdx] === worldRef.hero);
      if (isWorldHeroOwner) {
        worldRef.hero.moveMax = (Number(worldRef.hero.moveMax) || 0) + 2;
        worldRef.hero.movePoints = (Number(worldRef.hero.movePoints) || 0) + 2;
      }
      if (newLv >= 2) {
        if (worldRef && (isWorldHeroOwner || (!worldRef.hero && matchesStateHero))) worldRef.forestCost = 1.3;
        if (prevLv < 2) forestMastered = true;
      }
    }
    if (key === 'wisdom') {
      h.mpMax = (Number(h.mpMax) || 0) + 4;
      h.mp = (Number(h.mp) || 0) + 4;
      if (newLv >= 3) {
        newSpells = getWisdomMasteryNewSpells({ mageTier, unlockedSpells: stateRef.unlockedSpells });
        for (const sp of ['frost', 'blind']) {
          if (!stateRef.unlockedSpells.includes(sp)) stateRef.unlockedSpells.push(sp);
        }
      }
    }
    return { ok: true, key, isMythic: false, level: newLv, newSpells, forestMastered, masteryUnlocked };
  }
  return { ok: false, key, isMythic: false, level: 0, newSpells: [], forestMastered: false, masteryUnlocked: false };
}

function offerSkillChoices(opts = {}) {
  const h = state.hero;
  if (!h || (Number(h.skillPoints) || 0) <= 0 || _skillChoiceSessionActive) return false;
  _skillChoiceSessionActive = true;
  const sessionPicks = [];
  ui.openSkillChoice(h, key => {
    if (!key || (Number(h.skillPoints) || 0) <= 0) {
      _skillChoiceSessionActive = false;
      return { done: true };
    }
    const settled = settleHeroSkillPick(h, key);
    if (!settled.ok) return { done: false, remaining: h.skillPoints, settled };
    h.skillPoints = Math.max(0, (Number(h.skillPoints) || 0) - 1);
    sessionPicks.push(settled);
    if (h.skillPoints <= 0) h._lastLevelGain = null;
    playUiSfx('choice_pick');
    refreshUI();
    saveGame();
    if (h.skillPoints <= 0) {
      _skillChoiceSessionActive = false;
      const summary = formatSkillGrowthSummaryToast(sessionPicks, getLang());
      if (summary) ui.toast(summary, 'good');
      return { done: true, settled };
    }
    return { done: false, remaining: h.skillPoints, settled };
  }, {
    continuous: true,
    getContext: () => ({
      mageTier: state.buildings?.mage_guild_3 ? 3 : (state.buildings?.mage_guild_2 ? 2 : 1),
      unlockedSpells: state.unlockedSpells || [],
      diff: DIFF,
    }),
    pickLockMs: opts.pickLockMs,
    onClose: () => { _skillChoiceSessionActive = false; },
  });
  return true;
}

function onBattleEnd(result, surviving, encounterObj, kills, startPlayerTotal = 0, report = null) {
  if (!battle || battle._disposed) return;
  togglePhotoMode(false, { silent: true });
  stopBattleMusic();
  renderer.domElement.style.cursor = 'default';
  flashSceneFade();
  const h = state.hero;
  h.mp = Number.isFinite(battle.heroMp) ? battle.heroMp : (h.mp || 0);
  if (h.rallyBuff) h.rallyBuff = false;
  state.totalKills += kills;
  if (kills > 0) addCareerStat('totalKills', kills);
  disposeBattleSafe();

  // 撤退：损失 25% 兵力逃回地图（严格保留英雄等级、神器与技能；铁人模式遵守永久删档/覆盖存档规则）
  if (result === 'retreat') {
    if (!surviving.length) {
      playUiSfx('defeat');
      setBattleReportHighlight(false);
      state.over = true;
      state.mode = 'map';
      syncMapSceneShadowPause();
      cameraFree = false;
      armEndTurnKeyGuard(420);
      ui.setMode('map');
      setCameraMap(true);
      modelRefresher?.onReturnToMap?.();
      const isIronman = !!state.mutators?.includes('ironman');
      if (isIronman) {
        try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + '_bak'); } catch (e) {}
      }
      const canBack = !isIronman && preBattleSnapshot && preBattleSnapshot.encounterObj === encounterObj;
      const canRetry = canBack;
      const enRet = getLang() === 'en';
      const retNote = canBack
        ? `<br><small style="color:#93c5fd">${enRet ? '✦ Click [Return to Map] below to restore your pre-battle army & mana, or retry this battle.' : '✦ 可点击下方「退回战前地图」完全恢复战前兵力与魔力，或再战本场。'}</small>`
        : (isIronman
          ? `<br><small style="color:#fca5a5">${enRet ? '☠ Ironman Permadeath — run save erased; start a fresh campaign' : '☠ 铁人硬核模式：败亡已清除本局存档，请开启全新征程'}</small>`
          : '');
      ui.showEnd(false,
        enRet
          ? `Retreat failed — your army has fallen…<br>Survived ${state.day} Days · ${state.battlesWon} Victories · Hero Lv.${h.level}${retNote}`
          : `撤退失败，军队全军覆没…<br>坚持 ${state.day} 天 · 获胜 ${state.battlesWon} 场 · 英雄 Lv.${h.level}${retNote}`,
        () => restartFreshCampaignFromEnd(), null,
        canRetry ? () => {
          state.over = false;
          state.hero.army = preBattleSnapshot.army.map(a => ({ ...a }));
          state.hero.mp = preBattleSnapshot.mp;
          refreshUI();
          startBattle(preBattleSnapshot.encounterObj);
        } : null,
        { rounds: report?.rounds || 1, xpGain: 0, kills, flawless: false },
        canBack ? () => restorePreBattleMapState(preBattleSnapshot) : null);
      return;
    }
    setBattleReportHighlight(false);
    h.army = surviving;
    h.mp = 0;
    state.mode = 'map';
    syncMapSceneShadowPause();
    cameraFree = false;
    armEndTurnKeyGuard(360);
    ui.setMode('map');
    if (!state.muted) { startBgm(); startMapAmbience(); }
    setCameraMap(true);
    refreshUI();
    saveGame();
    modelRefresher?.onReturnToMap?.();
    ui.toast(getLang() === 'en'
      ? 'Retreated safely — lost 25% troops and remaining Mana.'
      : '撤退成功，损失 25% 兵力，魔法值耗尽', 'warn');
    return;
  }

  const win = result === true;
  if (win) {
    const enEnd = getLang() === 'en';
    state.battlesWon++;
    unlockAchievement('first_blood');
    const endTotal = surviving.reduce((s, a) => s + a.count, 0);
    if (startPlayerTotal > 0 && endTotal >= startPlayerTotal) unlockAchievement('flawless');

    h.army = surviving;
    const reward = encounterObj.data.reward || 0;
    state.res.gold += reward;
    const xpGain = Math.round(encounterObj.data.stacks.reduce((s, st) => s + UNITS[st.type].hp * st.count, 0) / 8);
    const levelText = grantHeroXp(h, xpGain);
    if (encounterObj.data.isUtopia && encounterObj.data.utopiaObj) {
      encounterObj.data.utopiaObj.data.cleared = true;
      world.markLandmarkVisited(encounterObj.data.utopiaObj);
      grantHeroXp(h, 800);
      const picks = [];
      const picksEn = [];
      for (let ri = 0; ri < 2; ri++) {
        const owned = getKingdomOwnedArtifacts(state);
        const rarePool = Object.keys(ARTIFACTS_FULL).filter(k => !owned.has(k) && (ARTIFACTS_FULL[k].rarity === 'epic' || ARTIFACTS_FULL[k].rarity === 'legendary'));
        const pick = rarePool.length ? rarePool[Math.floor(Math.random() * rarePool.length)] : (ri === 0 ? 'dragon_blade' : 'dragon_scale');
        applyArtifactEffect(h, world.hero, pick);
        picks.push(ARTIFACTS_FULL[pick]?.name || pick);
        picksEn.push(artifactName(pick, ARTIFACTS_FULL[pick]?.name || pick));
      }
      playRichSfx('grail');
      world.spawnHeroBurst(0xf59e0b);
      unlockAchievement('utopia_raider');
      addChronicle(`攻破传说秘境【上古龙之圣殿】，夺得 5000 金币与双神器【${picks.join('、')}】！`);
      ui.toast(enEnd
        ? `★ Conquered Dragon Utopia! Claimed 5,000 Gold, +800 XP & dual relics [${picksEn.join('] & [')}]!`
        : `★ 征服上古龙之圣殿！斩获 5000 金币、+800 经验与双神器【${picks.join('】【')}】！`, 'good');
    } else if (encounterObj.data.isVault && encounterObj.data.vaultObj) {
      encounterObj.data.vaultObj.data.cleared = true;
      world.markLandmarkVisited(encounterObj.data.vaultObj);
      const owned = getKingdomOwnedArtifacts(state);
      const rarePool = Object.keys(ARTIFACTS_FULL).filter(k => !owned.has(k) && (ARTIFACTS_FULL[k].rarity === 'epic' || ARTIFACTS_FULL[k].rarity === 'legendary'));
      const pick = rarePool.length ? rarePool[Math.floor(Math.random() * rarePool.length)] : 'crown_kings';
      applyArtifactEffect(h, world.hero, pick);
      playRichSfx('grail');
      const aName = ARTIFACTS_FULL[pick]?.name || pick;
      addChronicle(`攻破远古失落宝库，斩获传奇神器【${aName}】与 2500 金币！`);
      ui.toast(enEnd
        ? `★ Conquered Lost Vault! Claimed 2,500 Gold & legendary relic [${artifactName(pick, aName)}]!`
        : `★ 征服远古宝库！斩获 2500 金币与传奇神器【${aName}】！`, 'good');
    } else if (encounterObj.kind === 'enemyCastle') {
      // 经典 H3 征服机制：收复敌方城堡化为我方蓝色前线要塞（+500金/天且可就地招兵！）
      world.captureEnemyCastle(encounterObj);
      world?.spawnCelebrationBurst?.(encounterObj.x, encounterObj.y, 0x60a5fa, 'victory');
      world?.boostHeroTrail?.(3.2);
      playUiSfx('grail');
      state.capturedCastles = (state.capturedCastles || 0) + 1;
      addCareerStat('castlesConquered', 1);
      addChronicle(`光复敌方城堡【${encounterObj.data.name || '暗黑堡垒'}】（每日额外进贡 +500 金）！`);
      ui.toast(enEnd
        ? `★ Liberated [${enemyNameLabel(encounterObj.data.name, 'Enemy Castle')}]! Raised Royal Banner (+500 Gold/day & forward recruitment)!`
        : `★ 光复【${encounterObj.data.name || '敌方城堡'}】！改悬皇家蓝旗，每日进贡 +500 金且可前线招兵！`, 'good');
    } else {
      world.removeObject(encounterObj);
      world.collectAt(world.hero.x, world.hero.y);
      if (encounterObj.kind === 'enemyHero') {
        addChronicle(`击败敌方英雄【${encounterObj.data.name}】`);
        ui.toast(enEnd
          ? `Defeated ${enemyNameLabel(encounterObj.data.name, 'Shadow Lord')}!`
          : `击退了${encounterObj.data.name}！`, 'good');
      }
    }
    if (encounterObj.data.boss) {
      const wasAlreadyWon = !!state.won;
      setBattleReportHighlight(false);
      if (!wasAlreadyWon) addChronicle('斩杀暗黑巨龙，统御奇幻大陆！');
      playUiSfx('royal_victory');
      state.won = true;
      state.mode = 'map';
      syncMapSceneShadowPause();
      ui.setMode('map');
      if (!state.muted) { startBgm(); startMapAmbience(); }
      setCameraMap();
      refreshUI(true);
      saveGame();
      modelRefresher?.onReturnToMap?.();
      const armyLeft = h.army.reduce((s, a) => s + a.count, 0);
      const diffKey = getDifficultyKey();
      const diffMult = { easy: 0.85, normal: 1.0, hard: 1.35 }[diffKey] || 1.0;
      const rawScore = 200
        + Math.max(0, 140 - state.day * 4)
        + (state.buildings?.grail_shrine ? 60 : 0)
        + (state.capturedCastles || 0) * 35
        + ((state.discoveredRegions?.length || 1) >= 5 ? 30 : 0)
        + (state.mutators?.includes('ironman') ? 45 : 0)
        + (state.mutators?.includes('dragon_fury') ? 40 : 0);
      const campScore = Math.round(rawScore * diffMult);
      const vRankZh = campScore >= 420 ? '👑 S+ · 天界大天使级'
        : campScore >= 340 ? '🔥 S · 远古黑龙级'
        : campScore >= 260 ? '⚔ A · 圣殿骑士级'
        : '🛡 B · 皇家狮鹫级';
      const vRankEn = campScore >= 420 ? '👑 S+ · Celestial Archangel'
        : campScore >= 340 ? '🔥 S · Elder Black Dragon'
        : campScore >= 260 ? '⚔ A · Royal Templar'
        : '🛡 B · Griffin Captain';
      let chDefSaved = state.campaignChapter ? (CAMPAIGN_CHAPTERS.find(x => x.chapter === state.campaignChapter) || null) : null;
      let victoryRecordBadge = null;
      if (!wasAlreadyWon) {
        const prevScenBestDay = getProfile()?.clearedScenarios?.[state.scenario] || null;
        saveRecord('win', campScore, vRankZh);
        recordVictory({ day: state.day, diff: diffKey, scenario: state.scenario, heroClass: h.classId || state.heroClass || 'paladin' });
        const doneScenCount = ['classic', 'twin_crowns', 'ashen', 'skirmish'].filter(id => !!getProfile()?.clearedScenarios?.[id]).length;
        if (!prevScenBestDay) {
          victoryRecordBadge = { kind: 'first', scenario: state.scenario || 'classic', done: doneScenCount };
        } else if (state.day < prevScenBestDay) {
          victoryRecordBadge = { kind: 'speedrun', prev: prevScenBestDay, delta: prevScenBestDay - state.day };
        }
        if (state.campaignChapter) {
          const cProg = recordCampaignChapterWin(state.campaignChapter, h, state.day);
          if (cProg.carryHero) {
            const cleanSkills = {};
            for (const [rawK, rawV] of Object.entries(cProg.carryHero.skills || {})) {
              const nk = normalizeSkillKey(rawK);
              if (!SKILLS[nk]) continue;
              const v = Math.min(SKILLS[nk]?.max || 3, Math.max(0, Number(rawV) || 0));
              if (v > 0) cleanSkills[nk] = Math.max(cleanSkills[nk] || 0, v);
            }
            cProg.carryHero.skills = cleanSkills;
            cProg.carryHero.relicStash = (state.relicStash || []).filter(ak => !!ARTIFACTS_FULL[ak]).slice(0, 12);
            saveCampaign(cProg);
          }
          if (cProg.cleared[1] && cProg.cleared[2] && cProg.cleared[3]) unlockAchievement('campaign_trilogy');
          chDefSaved = CAMPAIGN_CHAPTERS.find(x => x.chapter === state.campaignChapter) || chDefSaved;
        }
      }
      const best = bestRecord();
      const buildClsEp = () => {
        const enEp = getLang() === 'en';
        return enEp ? ({
          paladin: 'The Paladin Commander reforges the Golden Crown — light and order shine across the archipelago for a century!',
          archmage: 'The Archmage seals the dragonflame within the Astral Spire — the ley lines return to luminous peace!',
          ranger: 'The Emerald Ranger\'s silver shafts pierce the ancient shroud — the woodlands greet a free dawn!',
          warlord: 'The Griffin Warlord plants iron banners atop the scorched throne — legends echo across every realm!',
        }[h.classId || state.heroClass] || 'The Black Dragon Lair has fallen, and peace returns to the realm!') : ({
          paladin: '圣殿骑士重铸黄金王冠，光明与秩序再度照耀群岛百年！',
          archmage: '奥术大法师将龙焰封印入星界尖塔，魔网重归宁静与繁荣！',
          ranger: '翡翠游侠的银箭射穿千年阴霾，古林与村落重迎自由晨风！',
          warlord: '狮鹫领主的铁血旌旗插上焦土王座，威名传颂整片奇幻大陆！',
        }[h.classId || state.heroClass] || '黑龙巢穴已被摧毁，大陆重归和平！');
      };
      const buildCgStatsHtml = () => {
        const enCg = getLang() === 'en';
        const skillText = Object.entries(h.skills).filter(([, v]) => v > 0)
          .map(([k, v]) => {
            const nk = normalizeSkillKey(k);
            const lbl = skillName(nk, SKILLS[nk]?.name || '');
            return `${lbl}${enCg ? ` ${v}` : v}`;
          }).join(' · ') || (enCg ? 'None' : '无');
        const vRank = enCg ? vRankEn : vRankZh;
        const chInfo = chDefSaved ? campaignChapterInfo(chDefSaved) : null;
        const campBanner = state.campaignChapter
          ? (state.campaignChapter < 3
              ? (enCg
                  ? `<br><span class="cg-camp-ok" style="color:#4ade80;font-weight:700">★ Campaign [${chInfo?.title || `Chapter ${state.campaignChapter}`}] Cleared! Next chapter unlocked — Hero stats &amp; relics carried over!</span>`
                  : `<br><span class="cg-camp-ok" style="color:#4ade80;font-weight:700">★ 剧情战役【${chDefSaved?.title || ''}】凯旋！下一章已解锁，英雄属性与神器已存档继承！</span>`)
              : (enCg
                  ? `<br><span style="color:#fde047;font-weight:700">👑 [Age of Thrones Trilogy] All 3 Chapters Cleared! Crowned Eternal Sovereign!</span>`
                  : `<br><span style="color:#fde047;font-weight:700">👑 《王座纪元三部曲》三章全数通关！加冕永恒统帅！</span>`))
          : '';
        const bestText = best
          ? (enCg
              ? `<br><span class="cg-best">Best Record: Cleared in ${best.day}d (${{ easy: 'Easy', normal: 'Normal', hard: 'Hard' }[best.diff] || 'Normal'})</span>`
              : `<br><span class="cg-best">最佳：${best.day} 天通关（${{ easy: '简单', normal: '普通', hard: '困难' }[best.diff] || '普通'}）</span>`)
          : '';
        const honorTags = [];
        if (state.buildings?.grail_shrine) honorTags.push(enCg ? '👑 Grail Sanctuary Era' : '👑 圣杯神殿纪元');
        if (state.mutators?.includes('ironman')) honorTags.push(enCg ? '☠ Ironman Conqueror' : '☠ 铁人硬核通关');
        if (state.mutators?.includes('dragon_fury')) honorTags.push(enCg ? '🔥 Dragon Fury Slayer' : '🔥 巨龙狂潮征服者');
        const honorHtml = honorTags.length ? `<br><span style="color:#fde68a;font-size:12.5px">${enCg ? 'Honors: ' : '荣誉勋带：'}${honorTags.join(' · ')}</span>` : '';
        let recordBadgeHtml = '';
        if (victoryRecordBadge?.kind === 'first') {
          const scLbl = i18nT('scen.' + victoryRecordBadge.scenario, SCENARIOS[victoryRecordBadge.scenario]?.name || (enCg ? 'Emerald Isle' : '翡翠龙岛'));
          const txt = i18nT('cg.badgeFirst', enCg
            ? `👑 First Conquest of [${scLbl}] (${victoryRecordBadge.done}/4)`
            : `👑 首次征服《${scLbl}》（${victoryRecordBadge.done}/4）`)
            .replace(/\{scen\}/g, scLbl)
            .replace(/\{done\}/g, String(victoryRecordBadge.done));
          recordBadgeHtml = `<div class="cg-record-badge is-first">${txt}</div>`;
        } else if (victoryRecordBadge?.kind === 'speedrun') {
          const txt = i18nT('cg.badgeSpeedrun', enCg
            ? `⚡ New Speedrun Record! -${victoryRecordBadge.delta}d faster (was ${victoryRecordBadge.prev}d)`
            : `⚡ 新速通纪录！提前 ${victoryRecordBadge.delta} 天（原 ${victoryRecordBadge.prev} 天）`)
            .replace(/\{delta\}/g, String(victoryRecordBadge.delta))
            .replace(/\{prev\}/g, String(victoryRecordBadge.prev));
          recordBadgeHtml = `<div class="cg-record-badge is-speedrun">${txt}</div>`;
        }
        return enCg
          ? `${recordBadgeHtml}<div style="font-size:15px;color:#fde047;font-weight:700;margin-bottom:6px">🏆 Hall of Heroes Score ${campScore} · ${vRank}</div>` +
            `Cleared in <b>${state.day}</b> Days · <b>${state.battlesWon}</b> Victories · <b>${state.totalKills}</b> Kills<br>` +
            `Hero Lv.${h.level} (ATK ${h.atk} DEF ${h.def}) · Surviving Troops ${armyLeft}<br>` +
            `<span class="cg-skills">${skillText}</span>${bestText}${honorHtml}${campBanner}`
          : `${recordBadgeHtml}<div style="font-size:15px;color:#fde047;font-weight:700;margin-bottom:6px">🏆 英雄殿堂评分 ${campScore} 分 · ${vRank}</div>` +
            `用时 <b>${state.day}</b> 天 · 获胜 <b>${state.battlesWon}</b> 场 · 累计击杀 <b>${state.totalKills}</b><br>` +
            `英雄 Lv.${h.level}（攻${h.atk} 防${h.def}） · 剩余兵力 ${armyLeft}<br>` +
            `<span class="cg-skills">${skillText}</span>${bestText}${honorHtml}${campBanner}`;
      };
      const nextChDef = (state.campaignChapter && state.campaignChapter < 3)
        ? CAMPAIGN_CHAPTERS.find(x => x.chapter === state.campaignChapter + 1) : null;
      const nextRec = computeNextReplayRecommendation(getProfile(), {
        diff: diffKey,
        scenario: state.scenario || 'classic',
        heroClass: h.classId || state.heroClass || 'paladin',
        mutators: state.mutators?.length ? [...state.mutators] : [],
      });
      ui.showVictoryCG(
        buildCgStatsHtml,
        () => {
          try {
            const cur = localStorage.getItem(SAVE_KEY);
            if (cur) {
              const parsed = JSON.parse(cur);
              if (!validateSave(parsed)) localStorage.setItem(SAVE_KEY + '_bak', cur);
            }
          } catch (e) { /* 忽略备份异常 */ }
          ui.stopConfetti?.();
          ui.closeModal?.();
          setDifficulty(nextRec.diff || 'normal');
          startNewGame({
            scenario: nextRec.scenario,
            heroClass: nextRec.heroClass,
            mutators: [...(nextRec.mutators || [])],
          });
          syncContinueSaveButton?.();
        },
        () => { armEndTurnKeyGuard(420); refreshUI(); offerSkillChoices(); },
        buildClsEp,
        nextChDef ? () => {
          const progNow = loadCampaign();
          ui.openCampaignBriefing(nextChDef, progNow, bonus => {
            ui.closeModal();
            setDifficulty(nextChDef.diff || 'normal');
            startNewGame({
              scenario: nextChDef.scenario,
              heroClass: progNow.carryHero?.classId || nextChDef.heroClass,
              mapSeed: nextChDef.seed,
              mutators: nextChDef.mutators || [],
              campaignChapter: nextChDef.chapter,
              carryHero: progNow.carryHero || null,
              campaignBonus: bonus || null,
            });
          }, () => ui.closeModal());
        } : null,
        { rounds: report?.rounds || 1, xpGain, kills, flawless: startPlayerTotal > 0 && endTotal >= startPlayerTotal, mapSeed: world?.mapSeed || null, scenario: state.scenario || 'classic', diff: diffKey, heroClass: h.classId || state.heroClass || 'paladin', mutators: state.mutators?.length ? [...state.mutators] : [], day: state.day, campScore, rankZh: vRankZh, rankEn: vRankEn, nextReplay: nextRec });
      return;
    }
    const enWin = getLang() === 'en';
    if (report) {
      const rec = {
        day: state.day,
        title: encounterObj.data.name || UNITS[encounterObj.data.stacks?.[0]?.type]?.name || '遭遇战',
        win: true,
        reward,
        xpGain,
        rounds: report.rounds || 1,
        kills,
        healed: report.healed || 0,
        revived: report.revived || 0,
        squads: report.squads || [],
        tactics: report.tactics ? { ...report.tactics } : (report.meta?.tactics ? { ...report.meta.tactics } : null),
        scenario: state.scenario,
        diff: getDifficultyKey(),
        mapSeed: world?.mapSeed || null,
        campaignChapter: state.campaignChapter || null,
        mutators: state.mutators?.length ? [...state.mutators] : null,
        heroClass: state.hero?.classId || state.heroClass || 'paladin',
      };
      state.lastBattleReport = rec;
      state.battleHistory = state.battleHistory || [];
      state.battleHistory.unshift(rec);
      if (state.battleHistory.length > 8) state.battleHistory.length = 8;
    }
    const recDay1 = isRecommendedDay1Context();
    const d1Objs = recDay1 ? getDay1TargetObjects() : null;
    const mineGuardCleared = !!(recDay1 && !d1Objs.guard && d1Objs.mine && !d1Objs.mine.data?.owned);
    playUiSfx('victory');
    ui.toast(formatBattleVictoryToast({
      reward,
      xpGain,
      startPlayerTotal,
      endTotal,
      levelText,
      lang: enWin ? 'en' : 'zh',
    }), 'good');
    const suppressRecEarlyGuide = isRecommendedRunBaseContext() && state.day <= 2;
    setBattleReportHighlight(!!report && shouldHighlightBattleReport({
      win: true,
      isRecommendedEarly: suppressRecEarlyGuide,
      startPlayerTotal,
      endTotal,
      rounds: report?.rounds || 1,
      kills,
    }));
    if (!suppressRecEarlyGuide) {
      if (!mineGuardCleared && guideFlag('firstWin')) {
        ui.guide(enWin
          ? 'Press C to build & recruit in Castle · Flag mines & landmarks · Visit 3 Obelisks to uncover the Grail!'
          : '按 C 打开城堡建城招兵 · 占领矿场与奇观 · 集齐 3 座方尖碑寻获圣杯！');
      }
    }
    state.mode = 'map';
    syncMapSceneShadowPause();
    armEndTurnKeyGuard(420);
    ui.setMode('map');
    if (!state.muted) { startBgm(); startMapAmbience(); }
    setCameraMap();
    refreshUI();
    saveGame();
    modelRefresher?.onReturnToMap?.();
    offerSkillChoices();
  } else {
    const enLose = getLang() === 'en';
    playUiSfx('defeat');
    setBattleReportHighlight(false);
    state.over = true;
    saveRecord('lose');
    state.mode = 'map';
    syncMapSceneShadowPause();
    armEndTurnKeyGuard(420);
    ui.setMode('map');
    setCameraMap();
    modelRefresher?.onReturnToMap?.();
    const isIronman = !!state.mutators?.includes('ironman');
    if (isIronman) {
      try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_KEY + '_bak'); } catch (e) {}
    }
    const canBack = !isIronman && preBattleSnapshot && preBattleSnapshot.encounterObj === encounterObj;
    const canRetry = canBack;
    const retryNote = canBack
      ? `<br><small style="color:#93c5fd">${enLose ? '✦ Click [Return to Map] below to restore your pre-battle army & mana, or retry this battle.' : '✦ 可点击下方「退回战前地图」完全恢复战前兵力与魔力，或再战本场。'}</small>`
      : (isIronman ? `<br><small style="color:#fca5a5">${enLose ? '☠ Ironman Permadeath — run save erased; start a fresh campaign' : '☠ 铁人硬核模式：败亡已清除本局存档，请开启全新征程'}</small>` : '');
    ui.showEnd(false,
      enLose
        ? `Your army has fallen in battle…<br>Survived ${state.day} Days · ${state.battlesWon} Victories · ${state.totalKills} Kills · Hero Lv.${h.level}${retryNote}`
        : `你的军队全军覆没…<br>坚持 ${state.day} 天 · 获胜 ${state.battlesWon} 场 · 累计击杀 ${state.totalKills} · 英雄 Lv.${h.level}${retryNote}`,
      () => restartFreshCampaignFromEnd(), null,
      canRetry ? () => {
        state.over = false;
        state.hero.army = preBattleSnapshot.army.map(a => ({ ...a }));
        state.hero.mp = preBattleSnapshot.mp;
        refreshUI();
        startBattle(preBattleSnapshot.encounterObj);
      } : null,
      { rounds: report?.rounds || 1, xpGain: 0, kills, flawless: false },
      canBack ? () => restorePreBattleMapState(preBattleSnapshot) : null);
  }
}

// ---------- 战绩存档 ----------
const RECORD_KEY = 'homm3d_records';
function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(RECORD_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}
function saveRecord(result, score = null, rank = null) {
  // 「最近 10 局」：新记录插到最前，超出裁掉最旧的。
  // （旧实现按 胜利优先+天数升序 排序后 slice(0,10)，攒够 10 胜后新记录会被直接丢弃。）
  const recs = loadRecords();
  recs.unshift({
    result, diff: getDifficultyKey(), day: state.day, battlesWon: state.battlesWon,
    kills: state.totalKills, level: state.hero.level, atk: state.hero.atk, def: state.hero.def,
    score: Number.isFinite(score) ? score : undefined,
    rank: rank || undefined,
    date: new Date().toLocaleDateString('zh-CN'),
    ts: Date.now(),
  });
  try { localStorage.setItem(RECORD_KEY, JSON.stringify(recs.slice(0, 10))); } catch (e) { /* 存储不可用时忽略 */ }
}
// 最近 10 局里通关天数最少的一局（列表不再预排序，这里显式求最优）
function bestRecord() {
  return loadRecords()
    .filter(r => r && r.result === 'win' && Number.isFinite(r.day))
    .sort((a, b) => a.day - b.day)[0] || null;
}

/** Wave 26: 重绘 3D 大地图浮标贴图（立即 dispose 旧贴图保持 +0/+0 GPU，完美适配中/英不同画布尺寸热切换） */
function redrawTextSpriteInPlace(sprite, text, { size = 40, color = '#fff4d6', bg = 'rgba(18,14,10,0.86)', border = 'rgba(218,179,90,0.82)', pad = 16, scale = 0.85 } = {}) {
  if (!sprite || !sprite.isSprite || !sprite.material) return false;
  const desired = String(text ?? '');
  if (!desired) return false;
  if (sprite.userData._lblText === desired) return false;
  const cv = document.createElement('canvas');
  let ctx = cv.getContext('2d');
  if (!ctx) return false;
  const lines = desired.split('\n');
  const font = `700 ${size}px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`;
  ctx.font = font;
  const w = Math.max(...lines.map(l => ctx.measureText(l).width));
  cv.width = Math.max(16, Math.ceil(w + pad * 2.4));
  cv.height = Math.max(16, Math.ceil(size * 1.32 * lines.length + pad * 1.6));
  ctx = cv.getContext('2d');
  const r = 14, bw = 3;
  const grad = ctx.createLinearGradient(0, 0, 0, cv.height);
  grad.addColorStop(0, 'rgba(36,28,16,0.92)');
  grad.addColorStop(1, bg);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(r, bw); ctx.arcTo(cv.width - bw, bw, cv.width - bw, cv.height - bw, r);
  ctx.arcTo(cv.width - bw, cv.height - bw, bw, cv.height - bw, r);
  ctx.arcTo(bw, cv.height - bw, bw, bw, r); ctx.arcTo(bw, bw, cv.width - bw, bw, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.88)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = color;
  lines.forEach((l, i) => ctx.fillText(l, cv.width / 2, pad * 0.8 + size * 0.66 + i * size * 1.32));
  const oldMap = sprite.material.map;
  const newTex = new THREE.CanvasTexture(cv);
  newTex.colorSpace = THREE.SRGBColorSpace;
  sprite.material.map = newTex;
  sprite.material.needsUpdate = true;
  if (oldMap && !oldMap.userData?.shared) oldMap.dispose();
  sprite.scale.set((cv.width / 114) * scale, (cv.height / 114) * scale, 1);
  sprite.userData._lblText = desired;
  return true;
}

/** 同步全部 3D 大地图实体（英雄、城堡、矿场、拾取物、宝物、奇观、野怪、敌将）浮标为当前语言（脏签名记忆化，零冗余遍历） */
let _lastWorldLabelsSig = '';
let _lastTopbarSig = '';
let _lastHeroBarSig = '';
let _lastQuestSig = '';
let _lastHeroTabsSig = '';
let _lastMuteSig = null;

function invalidateUiMemo() {
  _lastWorldLabelsSig = '';
  _lastTopbarSig = '';
  _lastHeroBarSig = '';
  _lastQuestSig = '';
  _lastHeroTabsSig = '';
  _lastMuteSig = null;
  _lastPrimaryActionSig = '';
}

function syncWorldMapLabels(force = false) {
  if (!world || !world.built) return;
  const sig = `${getLang()}|${world._worldStateRev || 0}|${world.objects?.size || 0}|${world.playerHeroes?.length || 0}|${world.enemyHeroes?.length || 0}|${state.heroes?.length || 0}`;
  if (!force && sig === _lastWorldLabelsSig) {
    _refreshUiStats.labelSkips++;
    return;
  }
  _lastWorldLabelsSig = sig;
  const objStyle = (obj) => {
    const d = obj.data || {};
    if (obj.kind === 'castle') return { scale: 0.85, color: '#a8d4ff', border: 'rgba(79,159,255,0.9)' };
    if (obj.kind === 'enemyCastle') return { scale: 0.85, color: '#ffaca0', border: 'rgba(239,68,68,0.9)' };
    if (obj.kind === 'mine') return d.owned ? { scale: 0.78, color: '#86efac', border: 'rgba(74,222,128,0.8)' } : { scale: 0.85, color: '#fff4d6', border: 'rgba(218,179,90,0.85)' };
    if (obj.kind === 'artifact') return { scale: 0.85, color: '#e9d5ff', border: 'rgba(192,132,252,0.9)' };
    if (obj.kind === 'landmark') {
      if (d.landmark === 'grail_site') return { scale: 0.85, color: '#fde047', border: 'rgba(253,224,71,0.95)' };
      if (d.landmark === 'dragon_utopia') return { scale: 0.85, color: '#fde047', border: 'rgba(239,68,68,0.92)' };
      return { scale: 0.85, color: '#a7f3d0', border: 'rgba(52,211,153,0.85)' };
    }
    if (obj.kind === 'monster') {
      return d.boss
        ? { scale: 0.85, color: '#ffd76b', border: 'rgba(245,158,11,0.95)' }
        : { scale: 0.85, color: '#ffb4a8', border: 'rgba(239,68,68,0.88)' };
    }
    return { scale: 0.85, color: '#fff4d6', border: 'rgba(218,179,90,0.85)' };
  };
  for (const obj of world.objects.values()) {
    if (!obj?.label) continue;
    const lbl = worldObjectLabel(obj);
    if (lbl) redrawTextSpriteInPlace(obj.label, lbl, objStyle(obj));
  }
  const pHeroes = world.playerHeroes || (world.hero ? [world.hero] : []);
  pHeroes.forEach((ph, idx) => {
    const tag = ph?.mesh?.children?.find?.(c => c.isSprite);
    if (!tag) return;
    const hState = state.heroes?.[idx] || state.hero || ph;
    const txt = heroShortName(hState);
    redrawTextSpriteInPlace(tag, txt, { scale: 0.62, color: idx === 0 ? '#a8d4ff' : '#93c5fd', border: 'rgba(79,159,255,0.9)' });
  });
  for (const eh of (world.enemyHeroes || [])) {
    if (!eh?.label) continue;
    const lbl = enemyHeroWorldLabel(eh);
    if (lbl) redrawTextSpriteInPlace(eh.label, lbl, { scale: 0.8, color: '#ff8a7a', border: 'rgba(218,179,90,0.82)' });
  }
}

/** 统一中/英双语热切换同步器：即时重绘全量 HUD、3D 浮标、战斗日志、魔法书、瞄准条与当前打开弹窗（0 残留） */
function syncAllLanguageUI() {
  invalidateUiMemo();
  ui.renderStartPickers?.();
  ui.syncInboundSeedUi?.();
  ui.syncStartProgressTooltips?.();
  if (!startPending) {
    syncContinueSaveButton();
  } else {
    const busyBtn = document.querySelector('#start-screen button[aria-busy="true"]');
    if (busyBtn) {
      if (busyBtn.id === 'btn-continue-save') delete busyBtn.dataset.prevTitle;
      busyBtn.textContent = i18nT('start.entering', getLang() === 'en' ? 'Entering…' : '正在进入…');
    }
  }
  ui.syncStartSaveBrief?.();
  ui.syncStartSaveArchiveBtn?.(listSaveSlots());
  syncWorldMapLabels(true);
  syncDayPhasePill();
  ui.syncGuideToasts?.();
  ui.syncBattleLogI18n?.();
  ui.updateMuteButton(state.muted);
  if (state.mode === 'map') {
    refreshUI(true);
    syncDimensionDoorBar();
  } else if (state.mode === 'battle' && battle) {
    syncBattleTakeoverState(battle);
    ui.updateTopbar?.(state);
    if (battle.stacks) battle.stacks.forEach(s => ui.updateStackLabel(s));
    ui._preserveSpellMenuDuringLangSync = true;
    try { battle.refreshUI?.(); } finally { ui._preserveSpellMenuDuringLangSync = false; }
    const showTacNow = !photoMode && !battle.activeSpell && battle.round === 1 && !battle.anyActionTaken && !battle.over && !battle.autoBattle && !battle._takeoverPending && !battle.busy && battle.active?.side === 0;
    ui.setTacticsRibbonVisible(showTacNow, !!battle.tacticsSelected);
    const autoState = getBattleAutoUiState(battle);
    _lastAutoInd = photoMode ? 'off:1' : `${autoState.mode}:${autoState.speedMult}`;
    ui.setAutoBattleIndicator(photoMode ? 'off' : autoState.mode, { speedMult: autoState.speedMult });
    syncBattleEmphasisState();
    ui.refreshSpellMenuI18n?.();
    syncSpellCastBar();
  } else {
    ui.updateTopbar?.(state);
  }
  ui.refreshOpenModalI18n?.();
}

function refreshUI(force = false) {
  _refreshUiStats.calls++;
  if ((state.res?.gold || 0) >= 10000) unlockAchievement('emperor_rich');
  if ((state.hero?.mp || 0) >= (state.hero?.mpMax || 10) * 2) unlockAchievement('mana_overlord');
  world?.syncHeroAuras?.(state.heroes);
  const garCount = (state.garrison || []).reduce((s, g) => s + Math.max(0, g?.count || 0), 0);
  world?.syncCastleGarrison?.(garCount);
  if (state.mode !== 'town') syncWorldMapLabels(force);
  syncDayPhasePill();

  const lang = getLang();
  const bldObj = state.buildings || {};
  let bldSig = '';
  for (const k in bldObj) if (bldObj[k]) bldSig += k + ',';
  const paQg = world?.hero?.queuedGoal;
  const paHeroesSig = (state.heroes || []).map((hh, i) =>
    `${hh?._sleeping ? 1 : 0}:${Math.floor((world?.playerHeroes?.[i]?.movePoints ?? 0) * 10)}`
  ).join(',');
  const midSig = getMidgameCacheSig();
  let midObj;
  const paSig = [
    lang, state.mode, state.over?1:0, state.arena?.active?1:0, state.skirmish?1:0,
    state.campaignChapter||'', state.scenario, state.day, getDifficultyKey(),
    world?.mapSeed||'', state.mutators?.length||0, state.hero?.classId||'',
    state.activeHeroIdx, world?.hero?.x??-1, world?.hero?.y??-1,
    Math.floor((world?.hero?.movePoints??0)*10), Math.floor((state.hero?.mp??0)*10),
    Math.floor((state.hero?.mpMax??0)*10), state.hero?.level||1,
    state.hero?._hasteDay||0, state.hero?._sleeping?1:0,
    paQg?`${paQg.x},${paQg.y},${paQg.targetX??paQg.x},${paQg.targetY??paQg.y}`:'',
    world?._worldStateRev||0, world?.objects?.size||0,
    world?.moving?1:0, world?.enemyTurn?1:0, world?.dimDoorActive?1:0,
    ui.isModalOpen?.()?1:0, paHeroesSig,
    state.mines?.gold||0, state.mines?.sawmill||0, state.mines?.ore||0,
    state.res?.gold||0, state.res?.wood||0, state.res?.ore||0,
    state.landmarksVisited||0, state.barracksUpgraded?1:0, state._day2InvestHandled?1:0,
    state.capturedCastles||0, bldSig, world?.forestCost || 2, state.won?1:0, midSig,
  ].join('|');
  if (_paPreviewActive && (ui.isModalOpen?.() || photoMode || state.mode !== 'map')) {
    previewPrimaryActionPath(false);
  }
  if (force || paSig !== _lastPrimaryActionSig) {
    _lastPrimaryActionSig = paSig;
    if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || ui.isModalOpen?.() || !world?.built || !world?.hero) {
      if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish) _cachedPrimaryAction = null;
      ui.updatePrimaryAction?.(null);
    } else if (world.moving || world.enemyTurn || world.dimDoorActive) {
      ui.updatePrimaryAction?.(_cachedPrimaryAction ? { ..._cachedPrimaryAction, enabled: false } : null);
    } else {
      midObj = getMidgameObjective();
      _sharedMidgameObjective = midObj;
      let nextPa; try { nextPa = getPrimaryAction(); } finally { _sharedMidgameObjective = undefined; }
      _cachedPrimaryAction = nextPa;
      ui.updatePrimaryAction?.(nextPa);
      maybeAutoPingPrimaryAction(nextPa);
    }
  }
  const paBtnEl = document.getElementById('btn-primary-action');
  const paTopActive = (paBtnEl && !paBtnEl.classList.contains('hidden') && paBtnEl.classList.contains('is-primary')) ? 1 : 0;
  let hGoldSig = '';
  if (state.heroes) {
    for (let i = 0; i < state.heroes.length; i++) {
      const hh = state.heroes[i];
      const hMp10 = Math.floor((world?.playerHeroes?.[i]?.movePoints ?? hh?.movePoints ?? 0) * 10);
      hGoldSig += `${hh?.goldDay || 0}:${hh?.woodDay || 0}:${hh?.oreDay || 0}:${hh?.skills?.estates || 0}:${hh?.artifacts?.length || 0}:${hMp10}:${hh?._sleeping ? 1 : 0},`;
    }
  }
  const bqSig = (state.buildQueue || []).join(',');
  const topbarSig = `${lang}|${state.mode}|${state.day}|${state.res?.gold}|${state.res?.wood}|${state.res?.ore}|${state.mines?.sawmill}|${state.mines?.ore}|${state.mines?.gold}|${state.capturedCastles}|${state.weekEvent?.id || ''}|${state.barracksUpgraded ? 1 : 0}|${garCount}|${bldSig}|${bqSig}|${hGoldSig}|${paTopActive}`;
  if (force || topbarSig !== _lastTopbarSig) {
    _lastTopbarSig = topbarSig;
    ui.updateTopbar(state);
  } else {
    _refreshUiStats.topbarSkips++;
  }

  const h = state.hero;
  let armySig = '';
  if (h?.army) {
    for (let i = 0; i < h.army.length; i++) armySig += `${h.army[i].type}:${h.army[i].count},`;
  }
  const mpCur10 = Math.floor((world?.hero?.movePoints ?? h?.movePoints ?? 0) * 10);
  const mpMax10 = Math.floor((world?.hero?.moveMax ?? h?.moveMax ?? 0) * 10);
  const heroSig = `${lang}|${state.activeHeroIdx}|${h?.id}|${h?.name}|${h?.level}|${h?.xp}|${h?.atk}|${h?.def}|${h?.mp}|${h?.mpMax}|${h?.skillPoints}|${mpCur10}|${mpMax10}|${(h?.artifacts || []).join(',')}|${state.relicStash?.length || 0}|${armySig}|${h?.formation || ''}|${h?._sleeping ? 1 : 0}|${state.barracksUpgraded ? 1 : 0}`;
  if (force || heroSig !== _lastHeroBarSig) {
    _lastHeroBarSig = heroSig;
    ui.updateHeroBar(state.hero, state.relicStash, { barracksUpgraded: !!state.barracksUpgraded });
  } else {
    _refreshUiStats.heroBarSkips++;
  }

  const questSig = `${lang}|${state.scenario}|${state.day}|${state.barracksUpgraded ? 1 : 0}|${state.obelisksVisited}|${state.grailFound ? 1 : 0}|${bldObj.grail_shrine ? 1 : 0}|${state.capturedCastles}|${world?._worldStateRev || 0}|${world?.objects?.size || 0}|${world?.enemyHeroes?.length || 0}|${state.activeHeroIdx}|${world?.hero?.x ?? -1}|${world?.hero?.y ?? -1}|${state.res?.gold || 0}|${state.won ? 1 : 0}|${midSig}`;
  if (force || questSig !== _lastQuestSig) {
    _lastQuestSig = questSig;
    if (midObj === undefined) midObj = (state.mode === 'map' && !state.over && world?.built && world?.hero) ? getMidgameObjective() : null;
    const topEnemyThreat = (state.mode === 'map' && !state.over && world?.built && world?.hero && typeof pickTopVisibleEnemyThreat === 'function')
      ? pickTopVisibleEnemyThreat()
      : null;
    ui.updateQuestTracker(state, world, midObj, topEnemyThreat);
  } else {
    _refreshUiStats.questSkips++;
  }

  if (force || _lastMuteSig !== state.muted) {
    _lastMuteSig = state.muted;
    ui.updateMuteButton(state.muted);
  }

  if (state.mode === 'map') {
    let tabsSig = `${lang}|${state.activeHeroIdx}|`;
    for (let i = 0; i < (state.heroes?.length || 0); i++) {
      const hh = state.heroes[i];
      tabsSig += `${hh?.id}:${hh?._sleeping ? 1 : 0}:${Math.floor((world?.playerHeroes?.[i]?.movePoints ?? 0) * 10)}|`;
    }
    if (force || tabsSig !== _lastHeroTabsSig) {
      _lastHeroTabsSig = tabsSig;
      ui.updateHeroTabs(state.heroes, state.activeHeroIdx, idx => switchHero(idx));
    } else {
      _refreshUiStats.heroTabSkips++;
    }
  } else if (ui.els?.heroTabs) {
    _lastHeroTabsSig = '';
    ui.els.heroTabs.classList.add('hidden');
  }
  const repBtn = document.getElementById('btn-last-report');
  if (repBtn) {
    const hasHist = !!(state.battleHistory && state.battleHistory.length > 0);
    repBtn.classList.toggle('hidden', !hasHist);
    if (hasHist && _battleReportHighlighted) repBtn.setAttribute('data-highlight', '1');
    else repBtn.removeAttribute('data-highlight');
  }
  const contBtn = document.getElementById('btn-continue-route');
  if (contBtn) {
    const qg = world?.hero?.queuedGoal;
    const show = !!qg && (world.hero.x !== qg.x || world.hero.y !== qg.y);
    contBtn.classList.toggle('hidden', !show);
  }
  const interBtn = document.getElementById('btn-tile-interact');
  if (interBtn && world?.hero) {
    const under = world.objects?.get?.(`${world.hero.x},${world.hero.y}`);
    const isLm = under && under.kind === 'landmark';
    interBtn.classList.toggle('hidden', !isLm);
    if (isLm) {
      const lmKey = under.data?.landmark;
      const lmName = landmarkName(lmKey, LANDMARKS[lmKey]?.name || (getLang() === 'en' ? 'Landmark' : '奇观'));
      interBtn.textContent = `✦ ${lmName}`;
      const lmTip = getLang() === 'en' ? `Click to revisit [${lmName}]` : `一键重访脚下【${lmName}】`;
      interBtn.dataset.otipT = `✦ ${lmName}`;
      interBtn.dataset.otipD = lmTip;
      interBtn.setAttribute('aria-label', lmTip);
      interBtn.removeAttribute('title');
    }
  }
}
document.getElementById('btn-tile-interact')?.addEventListener('click', () => {
  if (state.mode !== 'map' || state.over || world.moving) return;
  const under = world.objects?.get?.(`${world.hero.x},${world.hero.y}`);
  if (under && under.kind === 'landmark') handleLandmark(under);
});
document.getElementById('btn-continue-route')?.addEventListener('click', () => {
  if (state.mode !== 'map' || state.over) return;
  world?.continueQueuedRoute?.();
  refreshUI();
});
document.getElementById('btn-last-report')?.addEventListener('click', () => {
  if (state.mode !== 'map' || state.over) return;
  setBattleReportHighlight(false);
  ui.openBattleReportModal(state.battleHistory || []);
});
['r-gold', 'r-wood', 'r-ore'].forEach(rid => {
  const pill = document.getElementById(rid)?.parentElement;
  if (pill) {
    pill.style.cursor = 'pointer';
    pill.addEventListener('click', () => {
      if (state.mode !== 'map' || state.over || ui.isModalOpen()) return;
      openCastleModal(state.buildings?.marketplace ? 'market' : 'build');
    });
  }
});

// ---------- 顶栏昼夜天时日晷 & 纯净摄影模式（P 键） ----------
let _dayPhaseEl = null;
let _lastPhaseText = '';
let _lastDayLockedFlag = null;
function syncDayPhasePill() {
  if (!_dayPhaseEl || !_dayPhaseEl.isConnected) _dayPhaseEl = document.getElementById('btn-day-phase');
  const el = _dayPhaseEl;
  if (!el || !world) return;
  const locked = !!(state.dayLocked || world.dayLocked);
  const en = getLang() === 'en';
  let txt;
  if (locked) {
    txt = en ? '☀ Always Day' : '☀ 常昼';
  } else {
    const p = ((world.dayTime || 0) / 240) % 1;
    txt = (p >= 0.22 && p < 0.36) ? (en ? '🌅 Dawn' : '🌅 晨曦')
      : (p >= 0.36 && p < 0.68) ? (en ? '☀ Noon' : '☀ 正午')
      : (p >= 0.68 && p < 0.84) ? (en ? '🌇 Dusk' : '🌇 黄昏')
      : (en ? '🌙 Night' : '🌙 静夜');
  }
  if (txt !== _lastPhaseText) {
    _lastPhaseText = txt;
    el.textContent = txt;
  }
  if (locked !== _lastDayLockedFlag) {
    _lastDayLockedFlag = locked;
    el.classList.toggle('locked', locked);
  }
}
document.getElementById('btn-day-phase')?.addEventListener('click', () => {
  state.dayLocked = !state.dayLocked;
  world.setDayLocked(state.dayLocked);
  safeWriteStorage('homm_daylock', state.dayLocked ? '1' : '0');
  syncDayPhasePill();
  sfx('click');
  ui.toast(state.dayLocked
    ? (getLang() === 'en' ? '☀ Clear Daytime Locked' : '☀ 已锁定晴朗常昼光照')
    : (getLang() === 'en' ? '🌓 Dynamic Day/Night Cycle Restored' : '🌓 已恢复动态昼夜天时流转'), 'good');
});

let photoMode = false;
let _photoIdleTimer = null;
function togglePhotoMode(force = null, opts = {}) {
  const silent = !!opts?.silent;
  const prev = photoMode;
  if (state.mode !== 'map' && state.mode !== 'battle') {
    photoMode = false;
  } else {
    photoMode = force === null ? !photoMode : !!force;
  }
  document.body.classList.toggle('photo-mode', photoMode);
  const pill = document.getElementById('photo-exit-pill');
  if (_photoIdleTimer) { clearTimeout(_photoIdleTimer); _photoIdleTimer = null; }
  if (pill) {
    if (photoMode) {
      pill.textContent = i18nT('photo.exit', '📷 摄影模式 · 按 P / ESC 退出');
    }
    pill.classList.toggle('hidden', !photoMode);
    pill.classList.remove('photo-idle');
    if (photoMode) {
      _photoIdleTimer = setTimeout(() => { if (photoMode) pill.classList.add('photo-idle'); }, 2200);
    }
  }
  if (photoMode) {
    battle?.highlightStackFromQueue?.(null);
    ui.setTacticsRibbonVisible(false);
    _lastAutoInd = 'off:1';
    ui.setAutoBattleIndicator('off');
    syncBattleEmphasisState();
    ui.hideSpellCastBar();
    ui.hideDimensionDoorBar();
    ui.hideRegionDiscovery();
    ui.closeSpellMenu();
    ui.clearStackHoverPreview();
    ui.hideTooltip();
    world?.setHoverTile?.(null);
    world?.hidePath?.();
  } else if (state.mode === 'battle' && battle && !battle.over && !battle._disposed) {
    syncBattleTakeoverState(battle);
    const showTac = !battle.activeSpell && battle.round === 1 && !battle.anyActionTaken && !battle.over && !battle.autoBattle && !battle._takeoverPending && !battle.busy && battle.active?.side === 0;
    ui.setTacticsRibbonVisible(showTac, !!battle.tacticsSelected);
    const autoState = getBattleAutoUiState(battle);
    _lastAutoInd = `${autoState.mode}:${autoState.speedMult}`;
    ui.setAutoBattleIndicator(autoState.mode, { speedMult: autoState.speedMult });
    syncBattleEmphasisState();
    syncSpellCastBar();
  } else if (state.mode === 'map') {
    syncDimensionDoorBar();
  }
  if (photoMode !== prev && !silent && (state.mode === 'map' || state.mode === 'battle')) {
    if (force === null) sfx('select');
    ui.toast(
      photoMode
        ? i18nT('photo.entered', '📷 已进入纯净摄影模式（按 P / ESC 退出）')
        : i18nT('photo.exited', '📷 已退出纯净摄影模式'),
      ''
    );
  }
  return photoMode;
}
document.getElementById('photo-exit-pill')?.addEventListener('click', () => togglePhotoMode(false));

// ---------- 输入 ----------
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
let lastMoveTs = 0;

/**
 * 纯状态机工厂：统一管理触控/鼠标点击、峰值位移拖拽锁存、长按书签与多指互斥。
 * - 触控（map & battle）：拖拽锁存与长按取消统一 8px 阈值（即使手指滑回起点也不误触点击/移动/攻击/书签）。
 * - 桌面鼠标：点击拖拽阈值 6px，长按取消阈值 5px（保持既有桌面手感不变）。
 * - 多指：任意第 2 根触控指针进入即锁存 multiTouchLocked=true，直至 activeTouchPointers.size === 0 才解锁。
 */
function createTouchGestureTracker({
  touchDragThreshold = 8,
  mouseClickThreshold = 6,
  mouseLongPressThreshold = 5,
  longPressMs = 500,
  setTimer = (...args) => setTimeout(...args),
  clearTimer = id => clearTimeout(id),
} = {}) {
  const activeTouchPointers = new Set();
  let multiTouchLocked = false;
  let activePointerId = null;
  let downPos = null;
  let longPressTimer = null;
  let longPressFired = false;

  function clearLongPress() {
    if (longPressTimer !== null) {
      clearTimer(longPressTimer);
      longPressTimer = null;
    }
  }

  function onPointerDown({ pointerId = 0, clientX = 0, clientY = 0, button = 0, pointerType = 'mouse', isPrimary = true } = {}) {
    // 关键：无条件先清掉上一个未完成的长按定时器，否则多指按下会泄漏定时器，
    // 捏合缩放时凭空生成书签。
    clearLongPress();
    const isTouch = pointerType === 'touch';
    const loneNonPrimaryTouch = isTouch && isPrimary === false && activePointerId === null && activeTouchPointers.size === 0 && !multiTouchLocked;
    if (loneNonPrimaryTouch) {
      downPos = null;
      longPressFired = false;
      return { accepted: false, multiTouch: false, downPos: null };
    }
    if (isTouch) activeTouchPointers.add(pointerId);
    const secondaryWhileActive = activePointerId !== null && activePointerId !== pointerId;
    const touchMulti = isTouch && (activeTouchPointers.size >= 2 || multiTouchLocked || (isPrimary === false && (activePointerId !== null || activeTouchPointers.size >= 2)));
    if (touchMulti) {
      multiTouchLocked = true;
      downPos = null;
      longPressFired = false;
      return { accepted: false, multiTouch: true, downPos: null };
    }
    if (secondaryWhileActive) {
      if (activeTouchPointers.size > 0) multiTouchLocked = true;
      downPos = null;
      longPressFired = false;
      return { accepted: false, multiTouch: activeTouchPointers.size > 0, downPos: null };
    }
    if (multiTouchLocked) {
      downPos = null;
      longPressFired = false;
      return { accepted: false, multiTouch: true, downPos: null };
    }
    if (isPrimary === false) {
      downPos = null;
      longPressFired = false;
      return { accepted: false, multiTouch: false, downPos: null };
    }
    activePointerId = pointerId;
    longPressFired = false;
    downPos = { x: clientX, y: clientY, b: button, touch: isTouch, maxMoved: 0, dragLocked: false };
    return { accepted: true, multiTouch: false, downPos };
  }

  function armLongPress(onFire) {
    clearLongPress();
    longPressFired = false;
    if (!downPos || multiTouchLocked || activeTouchPointers.size > 1) return false;
    const expectedPtrId = activePointerId;
    const snapDown = downPos;
    longPressTimer = setTimer(() => {
      longPressTimer = null;
      const lpLimit = snapDown.touch ? touchDragThreshold : mouseLongPressThreshold;
      if (
        multiTouchLocked ||
        !downPos ||
        downPos !== snapDown ||
        activePointerId !== expectedPtrId ||
        downPos.dragLocked ||
        downPos.maxMoved > lpLimit ||
        activeTouchPointers.size > 1
      ) {
        return;
      }
      const fired = typeof onFire === 'function' ? onFire() !== false : true;
      if (fired) longPressFired = true;
    }, longPressMs);
    return true;
  }

  function onPointerMove({ pointerId, clientX = 0, clientY = 0, pointerType } = {}) {
    if (!downPos || activePointerId === null || (pointerId !== undefined && pointerId !== activePointerId)) {
      return { moved: 0, maxMoved: downPos?.maxMoved || 0, dragLocked: !!downPos?.dragLocked, cancelledLongPress: false, ignored: true };
    }
    const isTouch = pointerType === 'touch' || !!downPos.touch;
    const moved = Math.hypot(clientX - downPos.x, clientY - downPos.y);
    downPos.maxMoved = Math.max(downPos.maxMoved, moved);
    const dragLimit = isTouch ? touchDragThreshold : mouseClickThreshold;
    const lpLimit = isTouch ? touchDragThreshold : mouseLongPressThreshold;
    let cancelledLongPress = false;
    if (downPos.maxMoved > dragLimit) {
      downPos.dragLocked = true;
    }
    if (longPressTimer !== null && downPos.maxMoved > lpLimit) {
      clearLongPress();
      cancelledLongPress = true;
    }
    return { moved, maxMoved: downPos.maxMoved, dragLocked: downPos.dragLocked, cancelledLongPress, ignored: false };
  }

  function onPointerUp({ pointerId, clientX = 0, clientY = 0, pointerType } = {}) {
    const isTouchEvent = pointerType === 'touch';
    if (isTouchEvent && pointerId !== undefined) {
      activeTouchPointers.delete(pointerId);
    }
    // 非主指针抬起（捏合的第二根手指）：只清理定时器，不改 longPressFired、不判定点击。
    if (activePointerId !== null && pointerId !== undefined && pointerId !== activePointerId) {
      clearLongPress();
      if (activeTouchPointers.size === 0) {
        multiTouchLocked = false;
        if (!downPos) activePointerId = null;
      }
      return {
        ignored: true,
        multiTouch: multiTouchLocked || isTouchEvent,
        wasLongPress: false,
        hasDownPos: false,
        shouldClick: false,
        dragLocked: false,
        moved: 0,
        peakMoved: 0,
        isTouch: isTouchEvent,
        btnCode: -1,
      };
    }
    if (pointerId !== undefined) activeTouchPointers.delete(pointerId);
    activePointerId = null;
    clearLongPress();
    const wasMultiTouch = multiTouchLocked;
    const wasLongPress = longPressFired;
    longPressFired = false;
    const snap = downPos;
    downPos = null;
    if (activeTouchPointers.size === 0) {
      multiTouchLocked = false;
    }
    if (wasMultiTouch || !snap) {
      return {
        ignored: wasMultiTouch || !snap,
        multiTouch: wasMultiTouch,
        wasLongPress,
        hasDownPos: false,
        shouldClick: false,
        dragLocked: false,
        moved: 0,
        peakMoved: 0,
        isTouch: isTouchEvent || !!snap?.touch,
        btnCode: snap?.b ?? -1,
      };
    }
    const isTouch = isTouchEvent || !!snap.touch;
    const moved = Math.hypot(clientX - snap.x, clientY - snap.y);
    const peakMoved = Math.max(snap.maxMoved, moved);
    const dragLimit = isTouch ? touchDragThreshold : mouseClickThreshold;
    const dragLocked = !!snap.dragLocked || peakMoved > dragLimit;
    const shouldClick = !wasLongPress && !dragLocked;
    return {
      ignored: false,
      multiTouch: false,
      wasLongPress,
      hasDownPos: true,
      shouldClick,
      dragLocked,
      moved,
      peakMoved,
      isTouch,
      btnCode: snap.b,
    };
  }

  function onWindowPointerEnd(pointerId) {
    if (pointerId !== undefined) activeTouchPointers.delete(pointerId);
    if (pointerId !== undefined && pointerId === activePointerId) {
      clearLongPress();
      downPos = null;
      longPressFired = false;
      activePointerId = null;
    }
    if (activeTouchPointers.size === 0) {
      multiTouchLocked = false;
      if (!downPos) activePointerId = null;
    }
  }

  function cancel() {
    clearLongPress();
    longPressFired = false;
    downPos = null;
    activePointerId = null;
    activeTouchPointers.clear();
    multiTouchLocked = false;
  }

  return {
    activeTouchPointers,
    get multiTouchLocked() { return multiTouchLocked; },
    get activePointerId() { return activePointerId; },
    get downPos() { return downPos; },
    get longPressFired() { return longPressFired; },
    get hasLongPressTimer() { return longPressTimer !== null; },
    clearLongPress,
    armLongPress,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onWindowPointerEnd,
    cancel,
  };
}

const gestureTracker = createTouchGestureTracker();

function setPointer(e) {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
}

// three r160 的 Raycaster 不检查 object.visible，雾下对象照样能被命中。
// 所有对地图对象的射线检测都必须先按可见性过滤。
function visibleObjMeshes() {
  return [...world.objects.values()].map(o => o.mesh).filter(m => m && m.visible);
}

// 取消当前指针交互（多指、pointercancel、失焦时调用）
// Three.js r160 OrbitControls 在 pointercancel / 合成 pointerup 时会无条件调用 releasePointerCapture，先守卫 hasPointerCapture 防止抛 NotFoundError
if (typeof renderer.domElement.releasePointerCapture === 'function' && typeof renderer.domElement.hasPointerCapture === 'function') {
  const _origReleaseCap = renderer.domElement.releasePointerCapture.bind(renderer.domElement);
  renderer.domElement.releasePointerCapture = (pid) => {
    try {
      if (renderer.domElement.hasPointerCapture(pid)) _origReleaseCap(pid);
    } catch (e) {}
  };
}
function cancelPointerTracking() {
  gestureTracker.cancel();
  _controlsDragging = false;
  _townDragActive = false;
  _townDragMoved = false;
  _townTouchMode = null;
  _townTouchDragged = false;
  _townPinchDist = 0;
  renderer.domElement.style.cursor = 'default';
  if (state.mode === 'town') clearTownHoverState();
}

renderer.domElement.addEventListener('pointerdown', e => {
  const downRes = gestureTracker.onPointerDown(e);
  if (!downRes.accepted) {
    if (downRes.multiTouch || state.mode === 'town') {
      _townDragActive = false;
      if (state.mode === 'town') clearTownHoverState();
    }
    return;
  }
  if (state.mode === 'town' && townScene && townScene.active && e.button === 0 && isTownCanvasInteractive(e)) {
    if (e.pointerType === 'touch') {
      // 移动端触摸轨道由 touchstart/touchmove 独占驱动，杜绝与 pointermove 双倍旋转并抑制幽灵悬停钉
      _townDragActive = false;
      _townDragMoved = false;
      clearTownHoverState();
      return;
    }
    _townDragActive = true;
    _townDragMoved = false;
    _townLastX = e.clientX;
    _townLastY = e.clientY;
    return;
  }
  if (e.button === 2 && state.mode === 'map') cameraFree = true; // 右键拖拽进入自由观察
  // 点击画布抢回焦点，保证 WASD 可用
  if (document.activeElement !== renderer.domElement) {
    renderer.domElement.focus({ preventScroll: true });
  }
  // 长按地块标记/取消书签（仅大地图左键）
  if (e.button === 0 && state.mode === 'map' && world && world.built) {
    setPointer(e);
    raycaster.setFromCamera(pointer, camera);
    let tile = null;
    const objMeshes = visibleObjMeshes();
    let hits = raycaster.intersectObjects(objMeshes, true);
    if (hits.length) {
      let g = hits[0].object;
      while (g && !g.userData.tile) g = g.parent;
      if (g) tile = g.userData.tile;
    }
    if (!tile) {
      hits = raycaster.intersectObject(world.terrain);
      if (hits.length) tile = world.worldToTile(hits[0].point.x, hits[0].point.z);
    }
    if (tile) {
      const bt = tile;
      gestureTracker.armLongPress(() => {
        if (world && world.built && !world.moving && !world.enemyTurn && !state.over && !ui.isModalOpen()) {
          world.toggleBookmark(bt.x, bt.y);
          return true;
        }
        return false;
      });
    }
  }
});
renderer.domElement.addEventListener('pointerup', e => {
  const res = gestureTracker.onPointerUp(e);
  if (res.ignored) {
    // 非主指针抬起（捏合的第二根手指）：只清理定时器，不改 longPressFired、不判定点击。
    if (res.multiTouch && state.mode === 'town') {
      _townDragActive = false;
      _townDragMoved = false;
      if (res.isTouch) clearTownHoverState();
    }
    return;
  }
  const wasTownDragged = _townDragMoved || _townTouchDragged;
  const isTouchPtr = res.isTouch;
  _townDragActive = false;
  _townDragMoved = false;
  _townTouchDragged = false;
  if (isTouchPtr && state.mode === 'town') clearTownHoverState();
  if (res.wasLongPress || !res.hasDownPos) return;
  const btnCode = res.btnCode;
  if (state.mode === 'town' && (wasTownDragged || res.peakMoved > (isTouchPtr ? 10 : 5))) {
    _townPointerUpClickTs = performance.now();
    _lastTownPointerWasTouch = isTouchPtr;
    _lastTownTouchUpX = e.clientX;
    _lastTownTouchUpY = e.clientY;
    renderer.domElement.style.cursor = 'default';
    return; // 拖拽旋转/双指捏合主城镜头后抑制误点建筑及后续延迟 synthetic click
  }
  if (res.dragLocked) return; // 拖拽视角不算点击（触控 8px / 鼠标 6px 峰值位移锁存）
  // 经典 H3 右键短按侦察：大地图右键点击可见对象弹出即时情报卡片（不消耗移动力，不影响右键拖拽旋转！）
  if (btnCode === 2) {
    if (state.mode === 'map' && !world.moving && !world.enemyTurn && !state.over && !ui.isModalOpen()) {
      setPointer(e);
      raycaster.setFromCamera(pointer, camera);
      const objMeshes = visibleObjMeshes();
      const hits = raycaster.intersectObjects(objMeshes, true);
      let hitObj = null;
      if (hits.length) {
        let g = hits[0].object;
        while (g && !g.userData.tile) g = g.parent;
        if (g) hitObj = world.objects.get(`${g.userData.tile.x},${g.userData.tile.y}`) || null;
      }
      if (!hitObj) {
        const th = raycaster.intersectObject(world.terrain);
        if (th.length) {
          const t = world.worldToTile(th[0].point.x, th[0].point.z);
          if (world.explored?.[t.x]?.[t.y]) {
            const cand = world.objects.get(`${t.x},${t.y}`);
            if (cand && cand.mesh?.visible) hitObj = cand;
          }
        }
      }
      if (hitObj) {
        if (hitObj.kind === 'enemyCastle') {
          openSiegeDecision(hitObj, { isAdjacent: world.adjacentTo(hitObj) });
        } else {
          const myP = armyPower(state.hero?.army || []);
          const foeP = hitObj.data?.stacks ? armyPower(hitObj.data.stacks) : 0;
          const canEngageNow = (hitObj.kind === 'monster' || hitObj.kind === 'enemyHero') && world.adjacentTo(hitObj);
          ui.openMapObjectInspect(hitObj, state, myP, foeP, {
            isAdjacent: canEngageNow,
            isFinalBossConfirm: !!(hitObj.kind === 'monster' && hitObj.data?.boss),
            onEngage: canEngageNow ? () => startBattle(hitObj) : null,
            onEnterCastle: hitObj.kind === 'castle' ? () => openCastleModal() : null,
            growthPreview: getMonsterGrowthPreview(hitObj),
            enemyIntent: hitObj.kind === 'enemyHero' ? getEnemyHeroIntent(hitObj) : null,
            enemyForecast: hitObj.kind === 'enemyHero' && typeof getEnemyHeroForecast === 'function' ? getEnemyHeroForecast(hitObj) : null,
            commanderStats: hitObj.kind === 'enemyHero' && typeof getEnemyCommanderStats === 'function' && typeof isEnemyForecastGated === 'function' && !isEnemyForecastGated(state) && typeof isEnemyHeroVisibleLive === 'function' && isEnemyHeroVisibleLive(hitObj, world) ? getEnemyCommanderStats(state.day, DIFF) : null,
          });
        }
      }
    } else if (state.mode === 'battle' && battle && !battle.activeSpell && !ui.isModalOpen()) {
      // 经典 H3 战场右键单位即时侦察卡（点击单位模型或其脚下六角格均可弹出完整属性/增益/战绩面板）
      setPointer(e);
      raycaster.setFromCamera(pointer, camera);
      const unitMeshes = battle.stacks.filter(s => s.alive).map(s => s.mesh);
      let hitSt = null;
      const uHits = raycaster.intersectObjects(unitMeshes, true);
      if (uHits.length) {
        let g = uHits[0].object;
        while (g && !g.userData.stack) g = g.parent;
        if (g?.userData?.stack) hitSt = g.userData.stack;
      }
      if (!hitSt && battle.hexInst) {
        const hHits = raycaster.intersectObject(battle.hexInst);
        if (hHits.length && hHits[0].instanceId !== undefined) {
          const id = hHits[0].instanceId;
          hitSt = battle.stackAt(Math.floor(id / battle.hexBC), id % battle.hexBC) || null;
        }
      }
      if (hitSt) {
        sfx('click');
        ui.openBattleStackInspect(hitSt, battle);
      }
    }
    return;
  }
  if (btnCode !== 0) return;
  setPointer(e);
  if (state.mode === 'town' && townScene && townScene.active) {
    if (isTownCanvasInteractive(e)) {
      _townPointerUpClickTs = performance.now();
      _lastTownPointerWasTouch = isTouchPtr;
      _lastTownTouchUpX = e.clientX;
      _lastTownTouchUpY = e.clientY;
      _townSelectHandledInClick = false;
      const hit = townScene.onPointerClick(pointer.x, pointer.y);
      if (hit && !_townSelectHandledInClick) handleTownSelectBuilding(hit);
      if (isTouchPtr) clearTownHoverState();
    }
    return;
  }
  raycaster.setFromCamera(pointer, camera);
  if (state.mode === 'map' && !world.moving && !world.enemyTurn && !state.over && !ui.isModalOpen()) {
    cameraFree = false; // 点击大地图恢复跟随英雄
    // 先测对象（过滤雾下不可见对象），再测地形
    if (world.dimDoorActive) {
      const th = raycaster.intersectObject(world.terrain);
      if (th.length) {
        const t = world.worldToTile(th[0].point.x, th[0].point.z);
        executeDimensionDoor(t.x, t.y);
      }
      return;
    }
    const triggerMapTileClick = (tx, ty) => {
      _paPreviewActive = false;
      const obj = world.objects?.get?.(`${tx},${ty}`);
      if (obj && obj.kind === 'castle') {
        const nowClick = performance.now();
        const cKey = `${tx},${ty}`;
        if (_lastCastleClickKey === cKey && (nowClick - _lastCastleClickTs) <= 380) {
          _lastCastleClickTs = 0;
          _lastCastleClickKey = '';
          if (openOwnCastleAtTile(tx, ty)) return;
        }
        _lastCastleClickTs = nowClick;
        _lastCastleClickKey = cKey;
      } else {
        _lastCastleClickTs = 0;
        _lastCastleClickKey = '';
      }
      const isCombat = !!(world.lastHoverPath?.ambush || (obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')));
      const isInteract = !!(obj && (obj.kind === 'castle' || obj.kind === 'mine' || obj.kind === 'landmark' || obj.kind === 'pickup' || obj.kind === 'artifact'));
      const intent = isCombat ? 'combat' : (isInteract ? 'interact' : 'walk');
      world?.spawnClickRipple?.(tx, ty, intent);
      world.clickTile(tx, ty);
    };
    const objMeshes = visibleObjMeshes();
    let hits = raycaster.intersectObjects(objMeshes, true);
    if (hits.length) {
      let g = hits[0].object;
      while (g && !g.userData.tile) g = g.parent;
      if (g) { triggerMapTileClick(g.userData.tile.x, g.userData.tile.y); return; }
    }
    hits = raycaster.intersectObject(world.terrain);
    if (hits.length) {
      const t = world.worldToTile(hits[0].point.x, hits[0].point.z);
      triggerMapTileClick(t.x, t.y);
    }
  } else if (state.mode === 'battle' && battle && !ui.isModalOpen()) {
    ui.clearStackHoverPreview();
    const runBattleActionWithSwapSfx = (fn) => {
      const sel = battle.tacticsSelected;
      const prevPos = sel ? `${sel.col},${sel.row}` : null;
      fn();
      if (sel && !battle.tacticsSelected && `${sel.col},${sel.row}` !== prevPos) {
        playUiSfx('swap');
        playRichSfx('formation');
      }
    };
    // 先测单位，再测格子
    const unitMeshes = battle.stacks.filter(s => s.alive).map(s => s.mesh);
    let hits = raycaster.intersectObjects(unitMeshes, true);
    if (hits.length) {
      let g = hits[0].object;
      while (g && !g.userData.stack) g = g.parent;
      if (g) { runBattleActionWithSwapSfx(() => battle.onStackClick(g.userData.stack)); return; }
    }
    hits = raycaster.intersectObject(battle.hexInst);
    if (hits.length && hits[0].instanceId !== undefined) {
      const id = hits[0].instanceId;
      const col = Math.floor(id / battle.hexBC), row = id % battle.hexBC;
      // 点到单位所在格 = 点到该单位（放宽点选判定，不必精确命中模型）
      const occ = battle.stackAt(col, row);
      if (occ) { runBattleActionWithSwapSfx(() => battle.onStackClick(occ)); return; }
      runBattleActionWithSwapSfx(() => battle.onHexClick(col, row));
    }
  }
});

function openOwnCastleAtTile(tx, ty) {
  if (state.mode !== 'map' || state.over || ui.isModalOpen() || world?.dimDoorActive || photoMode || !world?.built) return false;
  const obj = world.objects?.get?.(`${tx},${ty}`);
  if (!obj || obj.kind !== 'castle') return false;
  if (!world.moving) world.pending = null;
  world.hidePath?.();
  const castles = getOwnedCastles();
  const cIdx = castles.findIndex(c => c.x === obj.x && c.y === obj.y);
  openCastleModal('recruit', {
    castleIdx: cIdx >= 0 ? cIdx : 0,
    castleTheme: obj.data?.captured ? 'dread' : 'royal',
  });
  return true;
}

renderer.domElement.addEventListener('dblclick', e => {
  if (state.mode !== 'map' || state.over || ui.isModalOpen() || world?.dimDoorActive || photoMode || !world?.built) return;
  if (e.target !== renderer.domElement) return;
  setPointer(e);
  raycaster.setFromCamera(pointer, camera);
  const objMeshes = visibleObjMeshes();
  let hits = raycaster.intersectObjects(objMeshes, true);
  if (hits.length) {
    let g = hits[0].object;
    while (g && !g.userData.tile) g = g.parent;
    if (g && openOwnCastleAtTile(g.userData.tile.x, g.userData.tile.y)) return;
  }
  hits = raycaster.intersectObject(world.terrain);
  if (hits.length) {
    const t = world.worldToTile(hits[0].point.x, hits[0].point.z);
    openOwnCastleAtTile(t.x, t.y);
  }
});

function isTownCanvasInteractive(e) {
  if (!e || e.target !== renderer.domElement) return false;
  const modalEl = document.getElementById('modal');
  if (modalEl && !modalEl.classList.contains('hidden')) {
    const box = document.getElementById('modal-box');
    if (box) {
      const r = box.getBoundingClientRect();
      if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return false;
    }
  }
  return true;
}

let _hoverRafId = 0;
let _pendingHoverDirty = false;
let _lastHoverRaycastAt = 0;
let _lastRaycastClientX = NaN;
let _lastRaycastClientY = NaN;
let _lastRaycastMode = '';
let _controlsDragging = false;
const _pendingHoverPos = { clientX: 0, clientY: 0, target: null };
const _hoverUnitMeshes = [];
const _hoverWallMeshes = [];
const _raycastThrottleStats = {
  eventsReceived: 0,
  coalescedSkips: 0,
  deadzoneSkips: 0,
  dragSkips: 0,
  raycastsExecuted: 0,
};

function cancelPendingHoverRaycast() {
  if (_hoverRafId) {
    cancelAnimationFrame(_hoverRafId);
    _hoverRafId = 0;
  }
  _pendingHoverDirty = false;
  _lastRaycastClientX = NaN;
  _lastRaycastClientY = NaN;
  _lastRaycastMode = '';
}

function forwardTownPointerMove(e) {
  if (state.mode !== 'town' || !townScene || !townScene.active) return;
  if (!isTownCanvasInteractive(e)) {
    ui.setTownHoverInfo?.(null);
    renderer.domElement.style.cursor = 'default';
    return;
  }
  setPointer(e);
  const info = townScene.onPointerMove(pointer.x, pointer.y);
  ui.setTownHoverInfo?.(info || null);
  renderer.domElement.style.cursor = info ? 'pointer' : 'default';
}

function runHoverRaycast(clientX, clientY, target) {
  _lastRaycastClientX = clientX;
  _lastRaycastClientY = clientY;
  _lastRaycastMode = state.mode;
  _lastHoverRaycastAt = performance.now();
  _raycastThrottleStats.raycastsExecuted++;
  const evLike = { clientX, clientY, target: target || renderer.domElement };
  if (state.mode === 'town') {
    forwardTownPointerMove(evLike);
    return;
  }
  setPointer(evLike);
  if (state.mode === 'map' && !world.moving) {
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObject(world.terrain);
    if (hits.length) {
      const t = world.worldToTile(hits[0].point.x, hits[0].point.z);
      if (world.dimDoorActive) {
        world.hidePath();
        world?.setHoverTile?.(t.x, t.y, 0xc084fc);
        renderer.domElement.style.cursor = 'crosshair';
        ui.hideTooltip();
        return;
      }
      const obj = world.hoverTile(t.x, t.y);
      const hpNow = world.lastHoverPath;
      const isCombatTarget = !!(hpNow?.ambush || (obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')));
      const isInteractTarget = !!(obj && (obj.kind === 'castle' || obj.kind === 'mine' || obj.kind === 'landmark' || obj.kind === 'pickup' || obj.kind === 'artifact'));
      const hoverIntent = isCombatTarget ? 'combat' : (isInteractTarget ? 'interact' : 'walk');
      const hoverTint = isCombatTarget ? 0xef4444 : (isInteractTarget ? 0xfde047 : (hpNow?.days > 1 ? 0xfbbf24 : 0x4ade80));
      world?.setHoverTile?.(t.x, t.y, hoverTint);
      if (world?._previewPathSteps?.length && typeof world.showPath === 'function' && !world._destPinGroup?.visible) {
        world.showPath(world._previewPathSteps, hoverIntent);
      }
      renderer.domElement.style.cursor = obj ? 'pointer' : 'default';
      if (!ui.isModalOpen() && !photoMode) {
        const hp = hpNow;
        const en = getLang() === 'en';
        const eta = hp
          ? `<div style="color:${hp.days === 1 ? '#4ade80' : '#fbbf24'};font-size:11px;margin-top:3px">🥾 ${
              en
                ? (hp.days === 1 ? `Reachable this turn (${hp.cost} Move)` : `ETA ${hp.days} days (${hp.cost} Move total)`)
                : (hp.days === 1 ? `本回合直达（耗 ${hp.cost} 移动力）` : `预计 ${hp.days} 天抵达（共 ${hp.cost} 移动力）`)
            }</div>`
          : '';
        const ambushLine = hp && hp.ambush
          ? `<div class="tt-warn tt-ambush">${i18nT('map.ambushWarn', '⚔ 埋伏预警：路线途经【{name}】警戒圈，将被拦截开战！').replace('{name}', hp.ambush)}</div>`
          : '';
        const enRouteSummary = hpNow && world?._previewPathSteps?.length
          ? summarizePathEnRouteLoot(world._previewPathSteps, {
              movePoints: world.hero?.movePoints ?? 0,
              targetTile: { x: t.x, y: t.y },
            })
          : null;
        const enRouteHtml = formatPathEnRouteHtml(enRouteSummary);
        let exposureHtml = '';
        const isSameTurnCombat = !!(hpNow?.days === 1 && obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle'));
        if (!isSameTurnCombat && hpNow && typeof resolveTodayLandingTile === 'function' && typeof evaluateTileEnemyExposure === 'function') {
          const landingTile = resolveTodayLandingTile(t, hpNow, world._previewPathSteps, world.hero?.movePoints ?? 0, world.hero);
          const exRisk = landingTile ? evaluateTileEnemyExposure(landingTile.x, landingTile.y) : null;
          if (exRisk) {
            const exDispName = en ? enemyNameLabel(exRisk.name, 'Shadow Lord') : exRisk.name;
            const exKey = exRisk.wakesDefense ? 'enemy.exposure.wake' : 'enemy.exposure.catch';
            const exFallback = exRisk.wakesDefense
              ? (en ? '⚠ Ending turn here: wakes [{name}] to engage' : '⚠ 今日停驻此格：将惊动【{name}】回防接战')
              : (en ? '⚠ Ending turn here: [{name}] can engage next turn' : '⚠ 今日停驻此格：下回合将被【{name}】追上接战');
            exposureHtml = `<div class="tt-warn tt-enemy-exposure">${i18nT(exKey, exFallback).replace('{name}', exDispName)}</div>`;
          }
        }
        const ambushWarn = ambushLine + exposureHtml;
        if (obj) {
          const stablesHoverPath = hpNow || ((world.hero && world.hero.x === t.x && world.hero.y === t.y)
            ? { cost: 0, days: 1, ambush: null }
            : null);
          const html = buildMapHoverHtml(obj, stablesHoverPath);
          if (html) ui.showTooltip(clientX, clientY, html + eta + ambushWarn + enRouteHtml);
          else if (ambushWarn) ui.showTooltip(clientX, clientY, ambushWarn + eta + enRouteHtml);
          else ui.hideTooltip();
        } else if (hp && hp.ambush) {
          const warnTitle = `<b style="color:#fca5a5">${i18nT('map.ambushTitle', '⚠ 警戒行军路线')}</b>`;
          ui.showTooltip(clientX, clientY, warnTitle + ambushWarn + eta + enRouteHtml);
        } else if (exposureHtml) {
          const expTitle = `<b class="tt-exposure-title">${i18nT('enemy.exposure.title', en ? '⚠ Exposure Warning' : '⚠ 停驻暴露预警')}</b>`;
          ui.showTooltip(clientX, clientY, expTitle + exposureHtml + eta + enRouteHtml);
        } else if (enRouteHtml) {
          ui.showTooltip(clientX, clientY, eta + enRouteHtml);
        } else {
          ui.hideTooltip();
        }
      } else {
        ui.hideTooltip();
      }
    } else {
      world.hoverRing.visible = false;
      world?.setHoverTile?.(null);
      world.hidePath();
      ui.hideTooltip();
    }
  } else if (state.mode === 'battle' && battle) {
    const st = battle.active;
    let shown = false;
    let pointerCursor = false;
    raycaster.setFromCamera(pointer, camera);
    let hoverHex = null;
    const hHits = raycaster.intersectObject(battle.hexInst);
    if (hHits.length && hHits[0].instanceId !== undefined) {
      const id = hHits[0].instanceId;
      hoverHex = { col: Math.floor(id / battle.hexBC), row: id % battle.hexBC };
    }
    let hoveredStack = null;
    _hoverUnitMeshes.length = 0;
    for (let i = 0; i < battle.stacks.length; i++) {
      const bs = battle.stacks[i];
      if (bs.alive && bs.mesh) _hoverUnitMeshes.push(bs.mesh);
    }
    const uHits = raycaster.intersectObjects(_hoverUnitMeshes, true);
    if (uHits.length) {
      let g = uHits[0].object;
      while (g && !g.userData.stack) g = g.parent;
      hoveredStack = (g && g.userData.stack) || null;
    } else {
      // 攻城战悬停高耸 3D 城墙体时精准归属至城墙所在六角格（不穿透误指后方空格）
      if (battle.isSiege && battle.siegeWalls?.length) {
        _hoverWallMeshes.length = 0;
        for (let i = 0; i < battle.siegeWalls.length; i++) {
          const w = battle.siegeWalls[i];
          if (!w.breached && w.mesh) _hoverWallMeshes.push(w.mesh);
        }
        if (_hoverWallMeshes.length) {
          const wHits = raycaster.intersectObjects(_hoverWallMeshes, true);
          if (wHits.length && (!hHits.length || wHits[0].distance <= hHits[0].distance + 0.05)) {
            const wg = wHits[0].object;
            const hitWall = battle.siegeWalls.find(w => w.mesh && (wg === w.mesh || wg.parent === w.mesh || wg.parent?.parent === w.mesh));
            if (hitWall) hoverHex = { col: hitWall.col, row: hitWall.row };
          }
        }
      }
      if (hoverHex) hoveredStack = battle.stackAt(hoverHex.col, hoverHex.row);
    }

    if (st && st.side === 0 && !battle.busy && battle.activeSpell) {
      ui.clearStackHoverPreview();
      battle.hideHoverPath();
      const spKey = battle.activeSpell;
      const pv = battle.getSpellPreview?.(spKey);
      const targetHex = hoveredStack ? { col: hoveredStack.col, row: hoveredStack.row } : hoverHex;
      if (targetHex && ['fireball', 'meteor', 'frost', 'inferno'].includes(spKey)) {
        const aoe = battle.previewSpellHex(targetHex.col, targetHex.row);
        if (aoe) {
          _spellHoverInfo = {
            kind: 'aoe',
            hitEnemies: aoe.hitEnemies.length,
            hitAllies: aoe.hitAllies.length,
            immuneCount: aoe.hitEnemies.filter(x => x.type === 'dragon').length,
          };
          const spName = { fireball: '烈火火球', meteor: '陨石风暴', frost: '寒冰之环', inferno: '地狱火海' }[spKey];
          const foeTxt = aoe.hitEnemies.length
            ? aoe.hitEnemies.map(x => x.type === 'dragon' ? `${x.t.name}(🛡魔免)` : x.t.name).join('、')
            : '无敌军';
          const allyWarn = aoe.hitAllies.length ? `<div class="tt-warn">⚠ 误伤警告：波及我方 ${aoe.hitAllies.map(x => x.t.name).join('、')}！</div>` : '<div class="tt-safe">✓ 无友军误伤</div>';
          const exactLine = pv?.exact ? `<div class="tt-trait">${pv.exact}</div>` : '';
          ui.showTooltip(clientX, clientY, `<b>${spName} 范围预览</b><br>命中敌军：${foeTxt}${exactLine}${allyWarn}`);
          shown = true;
        } else {
          _spellHoverInfo = null;
        }
      } else {
        battle.clearSpellPreview();
        _spellHoverInfo = null;
        if (spKey === 'prayer') {
          _spellHoverInfo = { kind: 'all_allies', allyCount: battle.aliveStacks(0).length };
        }
        if (hoveredStack) {
          const spDef = SPELLS[spKey];
          const isHostile = ['arrow', 'chain', 'slow', 'blind'].includes(spKey);
          const isSupport = ['heal', 'resurrect', 'haste', 'bless', 'shield', 'bloodlust'].includes(spKey);
          if (isHostile && hoveredStack.side === 1) {
            const immuneDragon = hoveredStack.type === 'dragon';
            const immuneUndead = spKey === 'blind' && (hoveredStack.type === 'skeleton' || hoveredStack.type === 'ghost');
            if (spKey === 'chain') {
              _spellHoverInfo = {
                kind: 'chain',
                chainCount: Math.min(3, battle.aliveStacks(1).length),
                targetName: unitName(hoveredStack.type, hoveredStack.t.name),
                immuneDragon,
              };
            } else {
              _spellHoverInfo = {
                kind: 'single',
                targetName: unitName(hoveredStack.type, hoveredStack.t.name),
                immuneDragon,
                immuneUndead,
              };
            }
            const enSp = getLang() === 'en';
            const spTitle = spellName(spKey, spDef?.name || spKey);
            const tgtTitle = unitName(hoveredStack.type, hoveredStack.t.name);
            const immuneWarn = immuneDragon
              ? `<div class="tt-warn">${enSp ? '🛡 Black Dragon [Magic Immune]: Hostile spells completely blocked!' : '🛡 黑龙【魔法免疫】：敌对法术将被完全抵挡！'}</div>`
              : immuneUndead
                ? `<div class="tt-warn">${enSp ? '💀 [Undead]: Immune to mind-affecting Blind!' : '💀 【亡灵之躯】：免疫心智失明法术！'}</div>`
                : (pv?.exact ? `<div class="tt-safe">✦ ${pv.exact}</div>` : `<div class="tt-safe">${enSp ? `✓ Ready to cast [${spTitle}]` : `✓ 可施放【${spTitle}】`}</div>`);
            ui.showTooltip(clientX, clientY, `<b>${enSp ? 'Cast' : '施放'} ${spTitle} → ${tgtTitle}</b>${immuneWarn}`);
            shown = true;
          } else if (isSupport && hoveredStack.side === 0) {
            const enSp = getLang() === 'en';
            const spTitle = spellName(spKey, spDef?.name || spKey);
            const tgtTitle = unitName(hoveredStack.type, hoveredStack.t.name);
            _spellHoverInfo = { kind: 'single', targetName: tgtTitle };
            const infoLine = pv?.exact ? `<div class="tt-safe">✦ ${pv.exact}</div>` : `<div class="tt-safe">${enSp ? `✓ Buff [${tgtTitle}]` : `✓ 为【${tgtTitle}】施加增益`}</div>`;
            ui.showTooltip(clientX, clientY, `<b>${enSp ? 'Cast' : '施放'} ${spTitle} → ${tgtTitle}</b>${infoLine}`);
            shown = true;
          }
        }
      }
      syncSpellCastBar();
    } else if (st && st.side === 0 && !battle.busy) {
      battle.clearSpellPreview();
      if (hoveredStack && hoveredStack.side === 1 && battle.attackable.has(hoveredStack.id)) {
        battle.clearEnemyThreat();
        const hitPt = uHits.length ? uHits[0].point : (hHits.length ? hHits[0].point : null);
        const meleePick = !battle.canShoot(st) ? battle.previewMeleeAttack(hoveredStack, hitPt) : null;
        if (!meleePick) { battle.clearAttackPreview(); battle.hideHoverPath(); }
        const p = battle.previewDamage(st, hoveredStack, meleePick ? meleePick.steps : null, meleePick ? meleePick.node : null);
        let breathTarget = null;
        if (st.type === 'dragon' && !p.shoot) {
          const fc = meleePick?.node ? meleePick.node.c : st.col;
          const fr = meleePick?.node ? meleePick.node.r : st.row;
          breathTarget = battle.findBreathBehind?.(fc, fr, hoveredStack, st) || null;
        }
        ui.setStackHoverPreview(hoveredStack, p);
        ui.showTooltip(clientX, clientY, ui.formatBattleAttackTooltip(st, hoveredStack, p, { meleePick, breathTarget }));
        shown = true;
        pointerCursor = true;
      } else if (hoveredStack) {
        ui.clearStackHoverPreview();
        battle.clearAttackPreview();
        battle.hideHoverPath();
        const en = getLang() === 'en';
        let threatHtml = '';
        if (hoveredStack.side === 1) {
          const reachCnt = battle.previewEnemyThreat(hoveredStack);
          threatHtml = battle.canShoot(hoveredStack)
            ? `<div class="tt-warn">${en ? '🏹 Ranged Fire: Full-arena threat' : '🏹 远程火力：全图射程威胁'}</div>`
            : `<div class="tt-warn">${en ? `⚔ Threat Zone: ${reachCnt} reachable hexes next turn` : `⚔ 威胁范围：棋盘红格显示其下回合可达 ${reachCnt} 格`}</div>`;
        } else {
          battle.clearEnemyThreat();
          const isUnd = hoveredStack.type === 'skeleton' || hoveredStack.type === 'ghost';
          const mPct = isUnd ? 0 : Math.round(((DIFF.morale?.player || 0.12) + 0.05 * battle.skill('leadership') + (battle.heroBonus.moralePct || 0)) * 100);
          const lPct = Math.round(((DIFF.luckChance || 0.06) * battle.skill('luck') + (battle.heroBonus.luckPct || 0)) * 100);
          const rn = battle.runeAt(hoveredStack.col, hoveredStack.row);
          const rnDisp = rn ? (en ? localizeRuntimeText(rn.name) : rn.name) : '';
          threatHtml = `<div class="tt-safe">${en ? `✦ Morale ${mPct}% · Luck ${lPct}%` : `✦ 实时士气 ${mPct}% · 幸运 ${lPct}%`}${rn ? (en ? ` · On [${rnDisp}]` : ` · 驻足【${rnDisp}】`) : ''}</div>`;
          if (battle.round === 1 && !battle.anyActionTaken && !battle.activeSpell) {
            const tacText = battle.tacticsSelected === hoveredStack
              ? i18nT('tt.tacticsSelected', '🛡 战前战术布阵（已选中）：点前两列空位调位，或点另一友军互换')
              : i18nT('tt.tacticsTip', '🛡 战前战术布阵：左键点击可自由换位或调整至前两列');
            threatHtml += `<div class="tt-flank">${tacText}</div>`;
          }
        }
        const t = hoveredStack.t;
        const tr = (UNIT_TRAITS[hoveredStack.type] || []).map(x => traitName(x.id, x.name)).join(' · ');
        const retalStr = hoveredStack.retaliationsLeft > 50 ? (en ? 'Unlimited' : '无限') : hoveredStack.retaliationsLeft;
        ui.showTooltip(clientX, clientY,
          `<b style="color:${hoveredStack.side === 0 ? '#93c5fd' : '#fca5a5'}">${hoveredStack.side === 0 ? (en ? 'Ally' : '我方') : (en ? 'Enemy' : '敌方')} · ${unitName(hoveredStack.type, t.name)} x${hoveredStack.count}</b><br>` +
          `${en ? 'HP' : '生命'} ${hoveredStack.topHP}/${t.hp} · ${en ? 'ATK' : '攻'}${t.atk} ${en ? 'DEF' : '防'}${t.def} · ${en ? 'DMG' : '伤'}${t.dmg[0]}-${t.dmg[1]} · ${en ? 'SPD' : '速'}${battle.effSpd(hoveredStack)}<br>` +
          `${en ? 'Retaliations Left: ' : '剩余反击：'}${retalStr}${threatHtml}` +
          (tr ? `<div class="tt-trait">✦ ${tr}</div>` : ''));
        shown = true;
        pointerCursor = true;
      } else if (hoverHex) {
        ui.clearStackHoverPreview();
        battle.clearAttackPreview();
        battle.clearEnemyThreat();
        const canStep = battle.showHoverPath(hoverHex.col, hoverHex.row);
        const canTacticsDrop = battle.tacticsSelected && battle.round === 1 && !battle.anyActionTaken && !battle.activeSpell
          && hoverHex.col <= 1 && !battle.obstacles?.has(`${hoverHex.col},${hoverHex.row}`) && !battle.stackAt(hoverHex.col, hoverHex.row);
        if (canTacticsDrop) {
          ui.showTooltip(clientX, clientY,
            `<b style="color:#fde047">${i18nT('tt.tacticsDrop', '🛡 战术布阵落位点')}</b>` +
            `<div class="tt-flank">${i18nT('tt.tacticsDropDesc', '✔ 点击将【{name}】调整至此格（不消耗行动）').replace('{name}', unitName(battle.tacticsSelected.type, battle.tacticsSelected.t.name))}</div>`);
          shown = true;
          pointerCursor = true;
        } else {
          const feat = getBattleHexFeature(battle, hoverHex.col, hoverHex.row);
          if (feat) {
            const tone = String(feat.tone || '').toLowerCase();
            const isClaimable = canStep && feat.claimable !== false && !['wall', 'siege', 'moat', 'water'].includes(tone);
            ui.showTooltip(clientX, clientY, ui.formatHexFeatureTooltip(feat, { canStep: isClaimable }));
            shown = true;
          }
          pointerCursor = canStep;
        }
      } else {
        ui.clearStackHoverPreview();
        battle.clearAttackPreview();
        battle.clearEnemyThreat();
        battle.hideHoverPath();
      }
    } else {
      ui.clearStackHoverPreview();
    }
    if (battle.activeSpell) renderer.domElement.style.cursor = 'crosshair';
    else if (pointerCursor) renderer.domElement.style.cursor = 'pointer';
    else renderer.domElement.style.cursor = 'default';
    if (!shown) ui.hideTooltip();
  }
}

function flushHoverRaycast() {
  _hoverRafId = 0;
  if (!_pendingHoverDirty || document.hidden || _webglContextLost || _controlsDragging || _townDragActive) {
    _pendingHoverDirty = false;
    return;
  }
  _pendingHoverDirty = false;
  if (state.mode === _lastRaycastMode &&
      Math.hypot(_pendingHoverPos.clientX - _lastRaycastClientX, _pendingHoverPos.clientY - _lastRaycastClientY) < 2) {
    _raycastThrottleStats.deadzoneSkips++;
    return;
  }
  runHoverRaycast(_pendingHoverPos.clientX, _pendingHoverPos.clientY, _pendingHoverPos.target);
}

function scheduleHoverRaycast(e) {
  if (!e || document.hidden || _webglContextLost) return;
  if (e.pointerType === 'touch') {
    _raycastThrottleStats.touchSkips = (_raycastThrottleStats.touchSkips || 0) + 1;
    return;
  }
  if (state.mode !== 'map' && state.mode !== 'town' && state.mode !== 'battle') return;
  _raycastThrottleStats.eventsReceived++;
  if (_controlsDragging || _townDragActive || (e.buttons && e.buttons !== 0)) {
    _raycastThrottleStats.dragSkips++;
    return;
  }
  if (state.mode === _lastRaycastMode &&
      Math.hypot(e.clientX - _lastRaycastClientX, e.clientY - _lastRaycastClientY) < 2) {
    _raycastThrottleStats.deadzoneSkips++;
    return;
  }
  const now = performance.now();
  // 首帧零延迟触发（0ms 响应且兼容单次合成事件），同帧高频 500–1000Hz 指针事件自动合批至下一 rAF 仅执行 1 次射线检测！
  if (!_hoverRafId && (now - _lastHoverRaycastAt) >= 16) {
    runHoverRaycast(e.clientX, e.clientY, e.target);
    _pendingHoverDirty = false;
    _hoverRafId = requestAnimationFrame(flushHoverRaycast);
    return;
  }
  _pendingHoverPos.clientX = e.clientX;
  _pendingHoverPos.clientY = e.clientY;
  _pendingHoverPos.target = e.target;
  _pendingHoverDirty = true;
  _raycastThrottleStats.coalescedSkips++;
  if (!_hoverRafId) {
    _hoverRafId = requestAnimationFrame(flushHoverRaycast);
  }
}

renderer.domElement.addEventListener('mousemove', e => {
  scheduleHoverRaycast(e);
});

renderer.domElement.addEventListener('click', e => {
  if (state.mode !== 'town' || !townScene || !townScene.active) return;
  // 避免与真实 pointerup/touchend 重复触发（触屏浏览器合成 click 在弱机/高负载下延迟可达 ~500ms，同点 28px 内采用 750ms 防双击窗），同时兼容脚本直接派发 synthetic click
  const elapsed = performance.now() - _townPointerUpClickTs;
  if (_lastTownPointerWasTouch) {
    const nearTouch = Math.hypot(e.clientX - _lastTownTouchUpX, e.clientY - _lastTownTouchUpY) < 28;
    if (elapsed < 900 && nearTouch) {
      _lastTownPointerWasTouch = false;
      return;
    }
  } else if (elapsed < 100) {
    return;
  }
  if (!isTownCanvasInteractive(e)) return;
  setPointer(e);
  _townSelectHandledInClick = false;
  const hit = townScene.onPointerClick(pointer.x, pointer.y);
  if (hit && !_townSelectHandledInClick) handleTownSelectBuilding(hit);
});

function isTownTouchInteractive(e) {
  if (!e || e.target !== renderer.domElement) return false;
  if (e.target?.closest?.('#town-drawer, #town-dock, #town-header, #town-blueprint-panel, #modal-box')) return false;
  const modalEl = document.getElementById('modal');
  if (modalEl && !modalEl.classList.contains('hidden')) {
    const box = document.getElementById('modal-box');
    const t0 = e.touches?.[0];
    if (box && t0) {
      const r = box.getBoundingClientRect();
      if (t0.clientX >= r.left && t0.clientX <= r.right && t0.clientY >= r.top && t0.clientY <= r.bottom) return false;
    }
  }
  return true;
}

renderer.domElement.addEventListener('touchstart', e => {
  if (state.mode !== 'town' || !townScene || !townScene.active) return;
  if (!isTownTouchInteractive(e)) return;
  clearTownHoverState();
  if (e.touches.length === 1) {
    _townTouchMode = 'orbit';
    _townTouchStartX = _townTouchX = e.touches[0].clientX;
    _townTouchStartY = _townTouchY = e.touches[0].clientY;
    _townTouchDragged = false;
  } else if (e.touches.length >= 2) {
    if (e.cancelable) e.preventDefault();
    _townTouchMode = 'pinch';
    _townTouchDragged = true;
    _townPinchDist = Math.hypot(
      e.touches[1].clientX - e.touches[0].clientX,
      e.touches[1].clientY - e.touches[0].clientY,
    );
  }
}, { passive: false });

renderer.domElement.addEventListener('touchmove', e => {
  if (state.mode !== 'town' || !townScene || !townScene.active || !_townTouchMode) return;
  if (e.touches.length >= 2) {
    if (e.cancelable) e.preventDefault();
    _townTouchDragged = true;
    const dist = Math.hypot(
      e.touches[1].clientX - e.touches[0].clientX,
      e.touches[1].clientY - e.touches[0].clientY,
    );
    if (_townTouchMode === 'pinch' && _townPinchDist > 0) {
      const pinchDelta = (_townPinchDist - dist) * 2.2;
      if (Math.abs(pinchDelta) > 0.5) {
        townScene.onWheel?.(pinchDelta);
        markShadowDirty();
      }
    }
    _townTouchMode = 'pinch';
    _townPinchDist = dist;
  } else if (e.touches.length === 1 && _townTouchMode === 'orbit') {
    const dx = e.touches[0].clientX - _townTouchX;
    const dy = e.touches[0].clientY - _townTouchY;
    const totalMoved = Math.hypot(e.touches[0].clientX - _townTouchStartX, e.touches[0].clientY - _townTouchStartY);
    if (totalMoved > 6) _townTouchDragged = true;
    if (Math.abs(dx) + Math.abs(dy) > 1.5) {
      if (e.cancelable) e.preventDefault();
      _townTouchX = e.touches[0].clientX;
      _townTouchY = e.touches[0].clientY;
      townScene.onPointerDrag?.(dx, dy);
      markShadowDirty();
    }
  }
}, { passive: false });

const _endTownTouch = e => {
  if (state.mode !== 'town') { _townTouchMode = null; _townPinchDist = 0; _townTouchDragged = false; return; }
  clearTownHoverState();
  if (!e.touches || e.touches.length === 0) {
    if (_townTouchDragged) {
      _townPointerUpClickTs = performance.now();
      _lastTownPointerWasTouch = true;
      _lastTownTouchUpX = _townTouchX;
      _lastTownTouchUpY = _townTouchY;
    }
    _townTouchMode = null;
    _townPinchDist = 0;
  } else if (e.touches.length === 1) {
    _townTouchMode = 'orbit';
    _townTouchX = e.touches[0].clientX;
    _townTouchY = e.touches[0].clientY;
    _townPinchDist = 0;
  }
};
renderer.domElement.addEventListener('touchend', _endTownTouch);
renderer.domElement.addEventListener('touchcancel', _endTownTouch);

renderer.domElement.addEventListener('wheel', e => {
  if (state.mode !== 'town' || !townScene || !townScene.active) return;
  if (!isTownCanvasInteractive(e)) return;
  e.preventDefault();
  townScene.onWheel?.(e.deltaY);
  markShadowDirty();
}, { passive: false });

renderer.domElement.addEventListener('pointermove', e => {
  if (state.mode === 'town') {
    if (e.pointerType === 'touch') {
      gestureTracker.onPointerMove(e);
      _raycastThrottleStats.touchSkips = (_raycastThrottleStats.touchSkips || 0) + 1;
      return;
    }
    if (_townDragActive && townScene && townScene.active) {
      const moveRes = gestureTracker.onPointerMove(e);
      const totalMoved = moveRes.ignored ? 0 : moveRes.maxMoved;
      if (totalMoved > 5) {
        _townDragMoved = true;
        const dx = e.clientX - _townLastX;
        const dy = e.clientY - _townLastY;
        _townLastX = e.clientX;
        _townLastY = e.clientY;
        townScene.onPointerDrag?.(dx, dy);
        markShadowDirty();
        renderer.domElement.style.cursor = 'grabbing';
        ui.setTownHoverInfo?.(null);
      }
      _raycastThrottleStats.dragSkips++;
      return;
    }
    scheduleHoverRaycast(e);
    return;
  }
  // 记录峰值位移：触控 8px 锁存拖拽并取消长按；鼠标 6px 锁存拖拽 / 5px 取消长按
  gestureTracker.onPointerMove(e);
  scheduleHoverRaycast(e);
});

/** 查询战场空六角格地形特征（优先调用 battle.describeHexFeature，并兼容符文/护城河/城墙兜底） */
function getBattleHexFeature(bat, col, row) {
  if (!bat) return null;
  if (typeof bat.describeHexFeature === 'function') {
    return bat.describeHexFeature(col, row) || null;
  }
  const rune = bat.runeAt?.(col, row);
  if (rune) {
    const ico = rune.kind === 'power' ? '🔥' : (rune.kind === 'mana' ? '✨' : '💚');
    const tone = rune.kind === 'power' ? 'fire' : (rune.kind === 'mana' ? 'mana' : 'heal');
    return { title: `${ico} ${rune.name}`, desc: rune.desc, tone, claimable: true };
  }
  if (bat.moatHexes?.has(`${col},${row}`)) {
    return {
      title: i18nT('tt.moatTitle', '🌊 护城河'),
      desc: i18nT('tt.moatDesc', '非飞行陆军踏入将立即停步并遭暗桩刺伤！飞行兵种可飞越，中路木质吊桥可安全通过。'),
      tone: 'water',
      claimable: false,
    };
  }
  if (bat.isSiege && bat.siegeWalls?.length) {
    const wall = bat.siegeWalls.find(w => w.col === col && w.row === row);
    if (wall) {
      if (wall.breached) {
        return {
          title: i18nT('tt.wallBreachedTitle', '🧱 已轰塌城墙缺口'),
          desc: i18nT('tt.wallBreachedDesc', '投石车已轰开缺口，我方陆军可直接长驱直入！'),
          tone: 'heal',
          claimable: false,
        };
      }
      return {
        title: i18nT('tt.wallTitle', '🏰 守城城墙 {hp}/2').replace('{hp}', String(Math.max(0, wall.hp ?? 2))),
        desc: i18nT('tt.wallDesc', '坚固城墙阻挡陆军通行；己方投石车每回合自动轰击，2 发即可轰塌缺口（飞行兵种可直越）。'),
        tone: 'wall',
        claimable: false,
      };
    }
  }
  return null;
}
renderer.domElement.addEventListener('pointerleave', () => {
  cancelPendingHoverRaycast();
  if (state.mode === 'town') {
    townScene?.onPointerMove?.(99, 99);
    ui.setTownHoverInfo?.(null);
    renderer.domElement.style.cursor = 'default';
    return;
  }
  ui.clearStackHoverPreview();
  world?.setHoverTile?.(null);
  if (state.mode === 'map' && !world.moving) world?.hidePath?.();
  if (_spellHoverInfo) {
    _spellHoverInfo = null;
    if (state.mode === 'battle' && battle?.activeSpell) syncSpellCastBar();
  }
  if (state.mode === 'map' || state.mode === 'battle') ui.hideTooltip();
});

// 指针被系统取消（多指手势接管、滚动接管、触摸中断）：必须清定时器，
// 否则 500ms 后会在一个用户早已放弃的地块上凭空标出书签。
// 注意：不监听 lostpointercapture —— OrbitControls 每次正常抬手都会释放指针捕获，
// 那会在我们的 pointerup 之前把 downPos 清掉，导致所有点击失效。
renderer.domElement.addEventListener('pointercancel', cancelPointerTracking);
window.addEventListener('pointerup', e => {
  gestureTracker.onWindowPointerEnd(e?.pointerId);
  _controlsDragging = false;
  if (_townDragActive && gestureTracker.activeTouchPointers.size === 0) {
    _townDragActive = false;
    _townDragMoved = false;
    renderer.domElement.style.cursor = 'default';
  }
});
window.addEventListener('pointercancel', e => {
  gestureTracker.onWindowPointerEnd(e?.pointerId);
  if (gestureTracker.activeTouchPointers.size === 0) {
    _controlsDragging = false;
    if (_townDragActive) {
      _townDragActive = false;
      _townDragMoved = false;
      renderer.domElement.style.cursor = 'default';
    }
  }
});
window.addEventListener('blur', () => {
  _controlsDragging = false;
  cancelPendingHoverRaycast();
});

let _endTurnKeyGuardUntil = 0;
function armEndTurnKeyGuard(ms = 400) {
  _endTurnKeyGuardUntil = Math.max(_endTurnKeyGuardUntil, performance.now() + ms);
}
function cancelBattleSpellTargeting(withFeedback = true) {
  const wasTargeting = !!(battle && battle.activeSpell);
  const wasOpen = ui.isSpellMenuOpen();
  _spellHoverInfo = null;
  ui.hideTooltip();
  // battle.cancelSpell() 已在 wasTargeting 时触发单条本地化提示，避免重复弹双 toast
  battle?.cancelSpell();
  if (wasOpen) ui.closeSpellMenu({ restoreFocus: true });
  ui.hideSpellCastBar();
  if (renderer.domElement.style.cursor === 'crosshair') renderer.domElement.style.cursor = 'default';
  if (withFeedback && (wasTargeting || wasOpen)) {
    playUiSfx('parchment');
  }
  return wasTargeting || wasOpen;
}

renderer.domElement.addEventListener('contextmenu', e => {
  e.preventDefault();
  if (battle && battle.activeSpell) {
    cancelBattleSpellTargeting(true);
  } else if (state.mode === 'map' && world?.dimDoorActive) {
    cancelDimensionDoorTargeting(true);
  }
});

function mapKey(e) {
  const c = e.code, k = (e.key || '').toLowerCase();
  if (c === 'KeyW' || c === 'ArrowUp' || k === 'w') return 'KeyW';
  if (c === 'KeyA' || c === 'ArrowLeft' || k === 'a') return 'KeyA';
  if (c === 'KeyS' || c === 'ArrowDown' || k === 's') return 'KeyS';
  if (c === 'KeyD' || c === 'ArrowRight' || k === 'd') return 'KeyD';
  if (c === 'KeyQ' || k === 'q') return 'KeyQ';
  if (c === 'KeyE' || k === 'e') return 'KeyE';
  return null;
}
// capture 阶段监听，避免被其它元素抢走
document.addEventListener('keydown', e => {
  if (e.code === 'F9') {
    e.preventDefault();
    if (!e.repeat) togglePerfHud();
    return;
  }
  if (e.code === 'F1') {
    e.preventDefault();
    ui.hideTooltip();
    if (photoMode) togglePhotoMode(false, { silent: true });
    armEndTurnKeyGuard(360);
    if (ui.isModalOpen()) {
      if (typeof ui._modalOnEsc !== 'function') ui.closeModal();
    } else {
      ui.openHotkeyCheatsheet();
    }
    return;
  }
  if (e.code === 'Escape') {
    ui.hideTooltip();
    if (photoMode) {
      e.preventDefault();
      e.stopPropagation();
      armEndTurnKeyGuard(360);
      togglePhotoMode(false);
      return;
    }
    // 严格按顶层 z-index 栈级联关闭：
    // 1) 主城模式叠加弹窗（如 F1/设置）-> 仅关弹窗不离城；2) 主城纯净摄影 -> 2D 蓝图 -> 离开主城；
    // 3) 兼容基线 #modal 城堡弹窗 -> 关闭弹窗并离开主城
    const _modalOverlayEl = document.getElementById('modal');
    const _modalOverlayVisible = !!(_modalOverlayEl && !_modalOverlayEl.classList.contains('hidden'));
    const _townScreenEl = document.getElementById('town-screen');
    const _townScreenVisible = !!(_townScreenEl && !_townScreenEl.classList.contains('hidden'));
    if (state.mode === 'town' && _townScreenVisible) {
      e.preventDefault();
      e.stopPropagation();
      armEndTurnKeyGuard(360);
      if (_modalOverlayVisible) {
        if (typeof ui._modalOnEsc === 'function') {
          const fn = ui._modalOnEsc;
          const keep = fn() === false;
          if (!keep && ui._modalOnEsc === fn) ui._modalOnEsc = null;
          if (keep) return;
        } else {
          ui.closeModal();
        }
        return;
      }
      if (_townScreenEl.classList.contains('is-showcase')) {
        if (typeof ui.toggleTownShowcase === 'function') ui.toggleTownShowcase(false);
        else document.getElementById('btn-town-showcase')?.click?.();
        return;
      }
      const _bpPanel = document.getElementById('town-blueprint-panel');
      if (_bpPanel && !_bpPanel.classList.contains('hidden')) {
        document.getElementById('btn-town-blueprint')?.click?.();
        return;
      }
      closeTownScreen();
      return;
    }
    if (ui.isModalOpen()) {
      e.preventDefault();
      e.stopPropagation();
      armEndTurnKeyGuard(360);
      if (typeof ui._modalOnEsc === 'function') {
        const fn = ui._modalOnEsc;
        const keep = fn() === false;
        if (!keep && ui._modalOnEsc === fn) ui._modalOnEsc = null;
        if (keep) return;
      } else {
        ui.closeModal();
      }
      if (state.mode === 'town') closeTownScreen({ fromCloseModal: true });
      return;
    }
    if (state.mode === 'town') {
      e.preventDefault();
      e.stopPropagation();
      armEndTurnKeyGuard(360);
      closeTownScreen();
      return;
    }
    if (ui.isSpellMenuOpen() || battle?.activeSpell) {
      e.preventDefault();
      e.stopPropagation();
      armEndTurnKeyGuard(360);
      cancelBattleSpellTargeting(true);
      return;
    }
    if (world.dimDoorActive) {
      e.preventDefault();
      e.stopPropagation();
      cancelDimensionDoorTargeting(true);
      return;
    }
    if (state.mode === 'battle' && ui.isBattleLogOpen?.()) {
      e.preventDefault();
      e.stopPropagation();
      playUiSfx('parchment');
      ui.toggleBattleLog({ restoreFocus: true });
      return;
    }
    if (state.mode === 'map' || state.mode === 'battle') {
      e.preventDefault();
      e.stopPropagation();
      openSettings();
      return;
    }
  }
  // 全屏 3D 主城快捷键（1-6 镜头预设 · Tab 切换多城 · B 2D蓝图 · H 纯净欣赏 · O 全景巡航 · R/A/T/M/G 页签）
  if (state.mode === 'town') {
    const _mEl = document.getElementById('modal');
    const _tEl = document.getElementById('town-screen');
    const _stackedModal = !!(_mEl && !_mEl.classList.contains('hidden') && _tEl && !_tEl.classList.contains('hidden'));
    if (!_stackedModal) {
      const tAct = document.activeElement;
      const tTag = tAct?.tagName;
      const editingInput = tTag === 'INPUT' || tTag === 'TEXTAREA' || tTag === 'SELECT' || !!tAct?.isContentEditable;
      if (!editingInput && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (/^(Digit|Numpad)[1-6]$/.test(e.code)) {
          const idx = Number(e.code.slice(-1)) - 1;
          const preset = TOWN_CAM_PRESETS[idx];
          if (preset) {
            e.preventDefault();
            e.stopPropagation();
            townScene?.setCameraPreset?.(preset);
            ui.setTownCameraPreset?.(preset);
            markShadowDirty();
            playRichSfx('ui_tab');
            return;
          }
        }
        if (e.code === 'Tab') {
          const castles = getOwnedCastles();
          if (castles.length > 1) {
            e.preventDefault();
            e.stopPropagation();
            switchTownCastle((_townActiveCastleIdx + 1) % castles.length);
            return;
          }
        }
        if (e.code === 'KeyO') {
          e.preventDefault();
          e.stopPropagation();
          const nextPreset = townScene?.camPreset === 'orbit' ? 'overview' : 'orbit';
          townScene?.setCameraPreset?.(nextPreset);
          ui.setTownCameraPreset?.(nextPreset);
          markShadowDirty();
          playRichSfx('ui_tab');
          return;
        }
        if (e.code === 'KeyH') {
          e.preventDefault();
          e.stopPropagation();
          if (typeof ui.toggleTownShowcase === 'function') ui.toggleTownShowcase();
          else document.getElementById('btn-town-showcase')?.click?.();
          playRichSfx('ui_tab');
          return;
        }
        if (e.code === 'KeyB') {
          e.preventDefault();
          e.stopPropagation();
          const bpBtn = document.getElementById('btn-town-blueprint');
          if (bpBtn) {
            bpBtn.click();
          } else if (selectTownTabSafe('build')) {
            playRichSfx('ui_tab');
          }
          return;
        }
        const townTabMap = { KeyR: 'recruit', KeyT: 'tavern', KeyM: 'market', KeyG: 'garrison', KeyA: 'mage' };
        const targetTownTab = townTabMap[e.code];
        if (targetTownTab) {
          e.preventDefault();
          e.stopPropagation();
          if (selectTownTabSafe(targetTownTab)) playRichSfx('ui_tab');
          return;
        }
        // 在 #town-screen 激活期间隔离所有底层大地图快捷键（防 Space 结束回合 / K 王国 / WASD 误触）
        if (_tEl && !_tEl.classList.contains('hidden')) return;
      }
    }
  }
  if (e.code === 'Tab' && (ui.isModalOpen() || ui.isSpellMenuOpen())) {
    if (ui.handleOverlayFocusTrap?.(e)) return;
  }
  if (ui.isModalOpen()) {
    const actEl = document.activeElement;
    const tag = actEl?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !actEl?.isContentEditable) {
      const isHorizArrow = e.code === 'ArrowLeft' || e.code === 'ArrowRight';
      const isVertArrow = e.code === 'ArrowUp' || e.code === 'ArrowDown';
      if (isHorizArrow || isVertArrow || e.code === 'Home' || e.code === 'End') {
        const tablist = actEl?.closest?.('#modal-box [role="tablist"]')
          || document.querySelector('#modal-box [role="tablist"]');
        if (tablist) {
          const isFocusMode = tablist.dataset.kbdMode === 'focus';
          const tabs = [...tablist.querySelectorAll('[role="tab"]:not([disabled]):not(.disabled):not([aria-disabled="true"])')];
          if (tabs.length >= 2 && (!isVertArrow || isFocusMode)) {
            const isTabFocused = !!(actEl && tablist.contains(actEl) && actEl.getAttribute('role') === 'tab');
            if ((isHorizArrow || (isVertArrow && isFocusMode)) || isTabFocused) {
              const curIdx = isFocusMode && isTabFocused
                ? Math.max(0, tabs.indexOf(actEl))
                : Math.max(0, tabs.findIndex(t =>
                    t.getAttribute('aria-selected') === 'true' || t.classList.contains('active') || t === actEl
                  ));
              let nextIdx = curIdx;
              if (e.code === 'ArrowRight' || (e.code === 'ArrowDown' && isFocusMode)) nextIdx = (curIdx + 1) % tabs.length;
              else if (e.code === 'ArrowLeft' || (e.code === 'ArrowUp' && isFocusMode)) nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
              else if (e.code === 'Home') nextIdx = 0;
              else if (e.code === 'End') nextIdx = tabs.length - 1;
              e.preventDefault();
              if (isFocusMode) {
                tabs[nextIdx].focus({ preventScroll: true });
              } else {
                const tlIdx = [...document.querySelectorAll('#modal-box [role="tablist"]')].indexOf(tablist);
                tabs[nextIdx].click();
                queueMicrotask(() => {
                  const lists = document.querySelectorAll('#modal-box [role="tablist"]');
                  const sameList = (tlIdx >= 0 && lists[tlIdx]) ? lists[tlIdx] : lists[0];
                  const activeTabEl = sameList?.querySelector('[role="tab"][aria-selected="true"]')
                    || sameList?.querySelector('[role="tab"].active');
                  activeTabEl?.focus?.({ preventScroll: true });
                });
              }
              return;
            }
          }
        }
      }
      if (/^(Digit|Numpad)[1-6]$/.test(e.code)) {
        if (e.repeat) { e.preventDefault(); return; }
        const n = Number(e.code.slice(-1));
        const target =
          document.querySelector(`#modal-box button[data-adv-num="${n}"]:not([disabled])`)
          || (n <= 3 && document.querySelector(`#modal-box .skill-card[data-skill-num="${n}"]`))
          || (n <= 3 && document.querySelector(`#modal-box [data-arena-pick="${n - 1}"]`))
          || (n <= 3 && document.querySelector(`#modal-box [data-camp-bonus="${n - 1}"]`))
          || (n <= 2 && document.querySelector(`#modal-box [data-dip-num="${n}"]`))
          || (n <= 6 && document.querySelector(`#modal-box [data-choice-num="${n}"]:not([disabled])`))
          || (n <= 3 && document.querySelector(`#modal-box .skill-card[data-ev-idx="${n - 1}"]:not(.disabled)`));
        if (target) { e.preventDefault(); armEndTurnKeyGuard(380); target.click(); return; }
        const disAdv = document.querySelector(`#modal-box button[data-adv-num="${n}"][disabled]`);
        if (disAdv) {
          e.preventDefault();
          sfx('click');
          const defMp = Number(disAdv.dataset.advDeficit || 0);
          if (defMp > 0) {
            ui.toast(i18nT('adv.needMp', '还差 {n} 魔力').replace('{n}', String(defMp)), 'warn');
          } else {
            ui.toast(disAdv.textContent?.trim() || '', 'warn');
          }
          return;
        }
        const disEv = n <= 3 ? document.querySelector(`#modal-box .skill-card[data-ev-idx="${n - 1}"].disabled`) : null;
        if (disEv) {
          e.preventDefault();
          sfx('click');
          const reason = disEv.dataset.evLockReason?.trim();
          if (reason) ui.toast(reason, 'warn');
          return;
        }
      }
      const inModalBtn = tag === 'BUTTON' && !!actEl?.closest('#modal-box');
      if (tag === 'SUMMARY' && actEl?.closest('#modal-box') && (e.code === 'Enter' || e.code === 'Space')) {
        if (e.repeat) e.preventDefault();
        return;
      }
      const focusedCard = actEl?.closest?.('#modal-box .choice-card:not(.disabled), #modal-box [data-arena-pick], #modal-box .camp-decree-card, #modal-box [role="tab"]:not([disabled]), #modal-box [role="button"]:not([disabled])');
      const triggerEl = el => {
        if (!el) return;
        if (typeof el.click === 'function') el.click();
        else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      };
      if (e.code === 'Enter') {
        if (e.repeat) { e.preventDefault(); return; }
        if (focusedCard && !inModalBtn) {
          e.preventDefault();
          armEndTurnKeyGuard(420);
          triggerEl(focusedCard);
        } else if (!inModalBtn) {
          const prim = document.querySelector('#modal-box #btn-camp-launch, #modal-box #btn-skirmish-go, #modal-box #seer-claim, #modal-box #seer-accept')
            || document.querySelector('#modal-box .modal-btns .btn-primary:not([disabled])')
            || document.querySelector('#modal-box #btn-close-modal:not([disabled])');
          if (prim) { e.preventDefault(); armEndTurnKeyGuard(420); triggerEl(prim); }
        } else {
          armEndTurnKeyGuard(420);
        }
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (e.repeat) return;
        const activeInteractive = (tag === 'BUTTON' && actEl?.closest('#modal-box')) ? actEl : focusedCard;
        const dismissBtn = activeInteractive || document.querySelector('#modal-box #btn-close-modal:not([disabled]), #modal-box .modal-btns .btn-primary:not([disabled])');
        armEndTurnKeyGuard(420);
        if (dismissBtn) triggerEl(dismissBtn);
      }
    }
    return;
  }
  if (ui.isSpellMenuOpen()) {
    const actEl = document.activeElement;
    const tag = actEl?.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !actEl?.isContentEditable) {
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Home' || e.code === 'End') {
        const tablist = document.querySelector('#spell-menu [role="tablist"]');
        if (tablist) {
          const tabs = [...tablist.querySelectorAll('[role="tab"]:not([disabled]):not(.disabled):not([aria-disabled="true"])')];
          if (tabs.length >= 2) {
            const curIdx = Math.max(0, tabs.findIndex(t => t.getAttribute('aria-selected') === 'true' || t.classList.contains('active')));
            let nextIdx = curIdx;
            if (e.code === 'ArrowRight') nextIdx = (curIdx + 1) % tabs.length;
            else if (e.code === 'ArrowLeft') nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
            else if (e.code === 'Home') nextIdx = 0;
            else if (e.code === 'End') nextIdx = tabs.length - 1;
            e.preventDefault();
            e.stopPropagation();
            tabs[nextIdx].click();
            queueMicrotask(() => {
              const activeTabEl = document.querySelector('#spell-menu [role="tablist"] [role="tab"][aria-selected="true"]');
              activeTabEl?.focus?.({ preventScroll: true });
            });
            return;
          }
        }
      }
      if ((e.code === 'Enter' || e.code === 'Space') && actEl?.closest?.('#spell-menu .spell-item:not(.disabled)')) {
        e.preventDefault();
        e.stopPropagation();
        actEl.closest('#spell-menu .spell-item:not(.disabled)').click();
        return;
      }
      if (/^(Digit|Numpad)[1-6]$/.test(e.code)) {
        const n = e.code.slice(-1);
        const item = document.querySelector(`#spell-menu .spell-item[data-sp-num="${n}"]:not(.disabled)`);
        if (item) { e.preventDefault(); item.click(); return; }
      }
      if (e.code === 'KeyS' && state.mode === 'battle' && battle) {
        e.preventDefault();
        battle.spellAction();
        return;
      }
    }
    // 魔法书展开期间屏蔽底层大地图/战场快捷键（防止误触 P 摄影、Space 防御、R 撤退、Q 速战等）
    return;
  }
  // 全局输入框/文本域/下拉框与组合快捷键保护：严禁在输入种子/搜索/导入存档或 Ctrl+C/R/T/A 时误触游戏快捷键
  {
    const _actEl = document.activeElement;
    const _actTag = _actEl?.tagName;
    if (_actTag === 'INPUT' || _actTag === 'TEXTAREA' || _actTag === 'SELECT' || _actEl?.isContentEditable) return;
    if ((e.ctrlKey || e.metaKey || e.altKey) && !(state.mode === 'map' && e.code === 'KeyZ')) return;
  }
  if (e.code === 'KeyP' && (state.mode === 'map' || state.mode === 'battle')) {
    e.preventDefault();
    if (!e.repeat) togglePhotoMode();
    return;
  }
  if (e.repeat) {
    if (state.mode === 'map' && mapKey(e)) { e.preventDefault(); return; }
  }
  if (photoMode) {
    // 摄影模式下仅允许大地图 WASD/方向键平移与 Q/E 环绕镜头，防止误触空格结束回合或战场撤退
    const k = state.mode === 'map' ? mapKey(e) : null;
    if (k) { keys[k] = true; e.preventDefault(); }
    return;
  }
  if (e.code === 'Space' && state.mode === 'map') {
    const actEl = document.activeElement;
    const isKbdBtn = actEl && actEl !== document.body && actEl.offsetParent !== null &&
      actEl.matches?.(':focus-visible') &&
      ((actEl.tagName === 'BUTTON' && actEl.id !== 'btn-endturn') || actEl.getAttribute?.('role') === 'button');
    if (isKbdBtn) return;
    e.preventDefault();
    const now = performance.now();
    if (e.repeat || now < _endTurnKeyGuardUntil || (now - (ui._lastModalCloseAt || 0)) < 380) return;
    endTurn();
    return;
  }
  if (state.mode === 'map') {
    if (e.code === 'KeyC') { openCastleModal(); return; }
    if (e.code === 'KeyH') { openHeroSheetModal(); return; }
    if (e.code === 'KeyM') { openAdventureSpellModal(); return; }
    if (e.code === 'KeyT') { openWorldMapModal(); return; }
    if (e.code === 'KeyK') { openKingdomModal(); return; }
    if (e.code === 'KeyB') { playUiSfx('page'); ui.openCodex(); return; }
    if (e.code === 'KeyG') { world?.continueQueuedRoute?.(); refreshUI(); return; }
    if (e.code === 'KeyZ') {
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); undoMove(); }
      else if (!e.repeat) { toggleHeroSleep(); }
      return;
    }
    if (e.code === 'KeyF' && world.heroMesh) {
      focusHeroSmooth(0.32);
      return;
    }
    if (e.code === 'Home' && world.castlePos) {
      const cw = world.tileWorld(world.castlePos.x, world.castlePos.y);
      glideCameraTo(cw.x, cw.z, 18, 14, 0.32, { freeAfter: true });
      (world.pulseFocusTile || world.pingTile)?.call(world, world.castlePos.x, world.castlePos.y, 0xfde047);
      sfx('select');
      return;
    }
    if (e.code === 'KeyN' && state.heroes.length > 1) {
      // 经典 H3 N 键：快速切换到下一位未休整且尚有剩余移动力的英雄
      for (let off = 1; off <= state.heroes.length; off++) {
        const ni = (state.activeHeroIdx + off) % state.heroes.length;
        const nh = state.heroes[ni];
        if (!(nh?._sleeping || nh?.sleeping) && (world.playerHeroes[ni]?.movePoints || 0) >= 1) { switchHero(ni); return; }
      }
      ui.toast(getLang() === 'en' ? 'All awake heroes have used their movement today. Press Space to end turn.' : '所有待命英雄今日移动力均已耗尽，可按空格结束回合', '');
      return;
    }
    if (e.code === 'Digit1' && state.heroes.length >= 1) { switchHero(0); return; }
    if (e.code === 'Digit2' && state.heroes.length >= 2) { switchHero(1); return; }
    if (e.code === 'Digit3' && state.heroes.length >= 3) { switchHero(2); return; }
    if (e.code === 'Tab' && state.heroes.length > 1) {
      e.preventDefault();
      cycleHeroSmartTab();
      return;
    }
    const mk = mapKey(e);
    if (mk) {
      e.preventDefault();
      keys[mk] = true;
      if (mk !== 'KeyQ' && mk !== 'KeyE') cameraFree = true;
    }
    return;
  }
  if (state.mode === 'battle' && battle) {
    const actTag = document.activeElement?.tagName;
    if (ui.isSpellMenuOpen() && /^(Digit|Numpad)[1-6]$/.test(e.code) && actTag !== 'INPUT' && actTag !== 'TEXTAREA' && actTag !== 'SELECT') {
      const n = e.code.slice(-1);
      const item = document.querySelector(`#spell-menu .spell-item[data-sp-num="${n}"]:not(.disabled)`);
      if (item) { e.preventDefault(); item.click(); return; }
    }
    if (e.code === 'Space') {
      e.preventDefault();
      if (!battle.autoBattle && !battle.busy && !battle.over && battle.active?.side === 0) {
        battle._firstTutDone = true;
        battle.defendAction();
        syncBattleEmphasisState();
      }
      return;
    }
    if (e.code === 'KeyW' && !battle.autoBattle && !battle.busy && !battle.over && battle.active?.side === 0) {
      battle._firstTutDone = true;
      battle.waitAction();
      syncBattleEmphasisState();
    }
    if (e.code === 'KeyD' && !battle.autoBattle && !battle.busy && !battle.over && battle.active?.side === 0) {
      battle._firstTutDone = true;
      battle.defendAction();
      syncBattleEmphasisState();
    }
    if (e.code === 'KeyS' && !battle.autoBattle && !battle.busy && !battle.over && battle.active?.side === 0) {
      const wasOpen = ui.isSpellMenuOpen();
      battle.spellAction();
      if (!wasOpen && ui.isSpellMenuOpen()) playUiSfx('page');
    }
    if (e.code === 'KeyE') triggerHeroUltimate();
    if (e.code === 'KeyA') { if (e.repeat) return; toggleBattleAuto(); }
    if (e.code === 'KeyQ') battle.quickResolve?.();
    if (e.code === 'KeyF') { if (e.repeat) return; cycleBattleSpeed(); }
    if (e.code === 'KeyL') ui.toggleBattleLog();
    if (e.code === 'KeyV') cycleBattleCamera();
    if (e.code === 'KeyT') toggleBattleThreatOverlay();
    if (e.code === 'KeyI' && battle.active) ui.openBattleStackInspect(battle.active, battle);
    if (e.code === 'KeyR') requestBattleRetreat();
  }
}, true);
document.addEventListener('keyup', e => {
  const mk = mapKey(e);
  if (mk) keys[mk] = false;
}, true);
window.addEventListener('blur', () => {
  keys.KeyW = keys.KeyA = keys.KeyS = keys.KeyD = keys.KeyQ = keys.KeyE = false;
  camOrbitVel = 0;
  cancelPointerTracking(); // 失焦时不会再收到 pointerup，必须主动清掉长按定时器
});

let _lastResizeW = window.innerWidth;
let _lastResizeH = window.innerHeight;
let _lastIsLandscape = window.innerWidth > window.innerHeight;
function handleViewportResize({ force = false, cancelGestures = false } = {}) {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  const isLandscape = w > h;
  const orientationFlipped = isLandscape !== _lastIsLandscape;
  if (cancelGestures || orientationFlipped) {
    cancelPointerTracking();
  }
  if (!force && !orientationFlipped && w === _lastResizeW && h === _lastResizeH) return;
  _lastResizeW = w;
  _lastResizeH = h;
  _lastIsLandscape = isLandscape;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) {
    composer.setPixelRatio?.(renderer.getPixelRatio());
    composer.setSize(w, h);
    bloomPass?.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  }
  if (townScene) townScene.onResize(w, h);
  requestAnimationFrame(() => {
    ui?._syncBattlebarClearance?.();
    ui?._syncTownDrawerClearance?.();
  });
}
let _orientationResizeTimer = 0;
let _orientationResizeRaf = 0;
window.addEventListener('resize', () => handleViewportResize());
window.addEventListener('orientationchange', () => {
  cancelPointerTracking();
  if (_orientationResizeRaf && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(_orientationResizeRaf);
    _orientationResizeRaf = 0;
  }
  if (_orientationResizeTimer) {
    clearTimeout(_orientationResizeTimer);
    _orientationResizeTimer = 0;
  }
  _orientationResizeRaf = requestAnimationFrame(() => {
    _orientationResizeRaf = 0;
    handleViewportResize({ force: true });
  });
  _orientationResizeTimer = setTimeout(() => {
    _orientationResizeTimer = 0;
    handleViewportResize({ force: true });
  }, 180);
});
window.visualViewport?.addEventListener?.('resize', () => handleViewportResize());

// ---------- 主循环（零每帧堆分配 · 全屏主城隔离渲染 · 标签隐藏与阻塞弹窗功耗节流） ----------
const clock = new THREE.Clock();
const _gpOffset = new THREE.Vector3();
const _gpUpAxis = new THREE.Vector3(0, 1, 0);
let smokeFrames = 0;
let _lastBiomeAudioAt = 0;
let _lastBiomeTgtX = NaN;
let _lastBiomeTgtZ = NaN;
let _lastBattleRef = null;
let _lastBattleFlankHits = 0;
let _lastBattleRound = -1;
let _lastBattleActiveId = null;
let _lastTacticsShow = null;
let _lastTacticsSel = null;
let _lastAutoInd = null;
let _frameDt = 0.016;

const _gamepadCtx = {
  mode: 'start',
  modalOpen: false,
  onPan: (ax, ay) => {
    cancelMapCamGlide();
    const speed = 18 * _frameDt;
    camera.getWorldDirection(_panDir);
    _panDir.y = 0;
    if (_panDir.lengthSq() < 1e-6) _panDir.set(0, 0, -1);
    else _panDir.normalize();
    _panDelta.set(_panDir.z, 0, -_panDir.x).multiplyScalar(-ax * speed);
    _panDir.multiplyScalar(-ay * speed);
    _panDelta.add(_panDir);
    controls.target.add(_panDelta);
    camera.position.add(_panDelta);
    cameraFree = true;
    camFreeGoal.copy(controls.target);
  },
  onRightStick: (rx, ry) => {
    if (state.mode === 'town' && townScene?.active) {
      if (rx !== 0) {
        townScene.onPointerDrag?.(rx * _frameDt * 240, 0);
        markShadowDirty();
      }
      if (ry !== 0) {
        townScene.onWheel?.(ry * _frameDt * 420);
        markShadowDirty();
      }
      return;
    }
    cancelMapCamGlide();
    _gpOffset.copy(camera.position).sub(controls.target);
    if (rx !== 0) {
      _gpOffset.applyAxisAngle(_gpUpAxis, -rx * _frameDt * 1.9);
    }
    if (ry !== 0) {
      const len = _gpOffset.length();
      const nextLen = clamp(len * (1 + ry * _frameDt * 1.15), controls.minDistance || 9, controls.maxDistance || 38);
      _gpOffset.setLength(nextLen);
    }
    camera.position.copy(controls.target).add(_gpOffset);
  },
  onButton: btn => {
    if (state.mode === 'town' && townScene?.active) {
      if (btn === 'B') { closeTownScreen(); return; }
      if (btn === 'LB') { cycleTownTab(-1); return; }
      if (btn === 'RB') { cycleTownTab(1); return; }
      if (btn === 'LT') { cycleTownCameraPreset(-1); return; }
      if (btn === 'RT') { cycleTownCameraPreset(1); return; }
      if (btn === 'SELECT') { ui.toggleTownShowcase?.(); playRichSfx('ui_tab'); return; }
      if (btn === 'START') { document.getElementById('btn-town-blueprint')?.click(); return; }
      if (btn === 'Y') {
        const castles = getOwnedCastles();
        if (castles.length > 1) switchTownCastle((_townActiveCastleIdx + 1) % castles.length);
        return;
      }
      return;
    }
    if (btn === 'B') {
      if (photoMode) { togglePhotoMode(false); return; }
      if (world.dimDoorActive) {
        cancelDimensionDoorTargeting(true);
        return;
      }
      if (ui.isSpellMenuOpen() || battle?.activeSpell) { _spellHoverInfo = null; battle?.cancelSpell(); ui.hideSpellCastBar(); return; }
      if (ui.isModalOpen()) { ui.closeModal(); return; }
      if (state.mode === 'town') { closeTownScreen(); return; }
      if (state.mode === 'map' || state.mode === 'battle') openSettings();
      return;
    }
    if (ui.isModalOpen() || photoMode) return;
    if (state.mode === 'map') {
      if (btn === 'A') executePrimaryAction();
      else if (btn === 'X') openCastleModal();
      else if (btn === 'Y') endTurn();
      else if (btn === 'START') openWorldMapModal();
      else if (btn === 'SELECT') openHeroSheetModal();
      else if (btn === 'LT') openAdventureSpellModal();
      else if (btn === 'RT' && world.heroMesh) { focusHeroSmooth(0.32); }
      else if (btn === 'UP') openKingdomModal();
      else if (btn === 'DOWN') ui.openCodex();
      else if ((btn === 'LB' || btn === 'RB') && state.heroes.length > 1) {
        switchHero((state.activeHeroIdx + (btn === 'RB' ? 1 : state.heroes.length - 1)) % state.heroes.length);
      }
    } else if (state.mode === 'battle' && battle) {
      if (btn === 'Y') {
        if (!battle.autoBattle && !battle.busy && !battle.over && battle.active?.side === 0) battle._firstTutDone = true;
        battle.waitAction();
        syncBattleEmphasisState();
      } else if (btn === 'X') {
        if (!battle.autoBattle && !battle.busy && !battle.over && battle.active?.side === 0) battle._firstTutDone = true;
        battle.defendAction();
        syncBattleEmphasisState();
      }
      else if (btn === 'LT') battle.spellAction();
      else if (btn === 'RT') triggerHeroUltimate();
      else if (btn === 'START') toggleBattleAuto();
      else if (btn === 'SELECT' && battle.active) ui.openBattleStackInspect(battle.active, battle);
      else if (btn === 'RB') cycleBattleSpeed();
      else if (btn === 'LB') cycleBattleCamera();
    }
  },
};

function renderActiveScene(sceneObj, camObj, nowMs = performance.now()) {
  syncShadowMapCadence(nowMs, camObj);
  if (bloomEnabled && !_webglContextLost) {
    const comp = ensureComposer();
    if (comp) {
      renderPass.scene = sceneObj;
      renderPass.camera = camObj;
      renderer.info.autoReset = false;
      renderer.info.reset();
      try {
        comp.render();
      } finally {
        renderer.info.autoReset = true;
      }
      return;
    }
  }
  renderer.render(sceneObj, camObj);
}

/** 根据大地图镜头焦点坐标平滑计算东北火山焦域与海岸水域声场权重（零每帧堆分配） */
function syncMapBiomeAudio(nowMs = performance.now()) {
  if (nowMs - _lastBiomeAudioAt < 120) return;
  _lastBiomeAudioAt = nowMs;
  if (!world?.built || !world.type?.length) return;
  const cx = controls.target.x, cz = controls.target.z;
  if (Math.abs(cx - _lastBiomeTgtX) < 0.15 && Math.abs(cz - _lastBiomeTgtZ) < 0.15) return;
  _lastBiomeTgtX = cx;
  _lastBiomeTgtZ = cz;
  const wLen = world.type.length || MAP.W;
  const hLen = world.type[0]?.length || MAP.H;
  const tx = clamp(Math.floor(cx / MAP.TILE + MAP.W / 2), 0, wLen - 1);
  const ty = clamp(Math.floor(cz / MAP.TILE + MAP.H / 2), 0, hLen - 1);

  // 东北黑龙火山焦域权重（结合距龙巢距离、东北象限与灰烬剧本基线）
  let volcanic = state.scenario === 'ashen' ? 0.38 : 0;
  const bx = world.bossPos ? world.bossPos.x : Math.round(wLen * 0.80);
  const by = world.bossPos ? world.bossPos.y : Math.round(hLen * 0.18);
  const bossDist = Math.hypot(tx - bx, ty - by);
  volcanic = Math.max(volcanic, clamp(1 - bossDist / 11.5, 0, 1));
  const rx = tx / Math.max(1, wLen);
  const ry = ty / Math.max(1, hLen);
  if (rx > 0.50 && ry < 0.50) {
    const neK = clamp(((rx - 0.50) / 0.38) * ((0.50 - ry) / 0.38), 0, 1);
    volcanic = Math.max(volcanic, neK * 0.72);
  }

  // 海岸远潮权重（5×5 步长 2 采样周边 9 格水域占比，零分配）
  let waterHits = 0;
  for (let dx = -4; dx <= 4; dx += 4) {
    for (let dy = -4; dy <= 4; dy += 4) {
      const sx = tx + dx, sy = ty + dy;
      if (sx < 0 || sy < 0 || sx >= wLen || sy >= hLen || world.type[sx]?.[sy] === 'water') {
        waterHits++;
      }
    }
  }
  const coastal = clamp((waterHits / 9) * 1.45, 0, 1) * (1 - volcanic * 0.42);
  setMapBiomeFactor(volcanic, coastal);
}
const modelRefresher = createDeferredModelRefresher({
  canRefreshNow: () => !!(world && world.built && state.mode !== 'battle' && !world.moving && !_webglContextLost),
  getCachedCount: () => getLoaderCacheStats().cachedGlbs || 0,
  doRefresh: () => {
    try { world.refreshObjectMeshes(); } catch (e) { console.warn('[boot] 刷新对象模型异常', e); }
  },
  initialCachedCount: getLoaderCacheStats().cachedGlbs || 0,
});

function maybeClearStartDegradedStatus() {
  if (!_bootMetrics.coreDegraded) return false;
  const paths = _coreBootPaths.length ? _coreBootPaths : getGroupGlbPaths(buildSlimBootAssets(getBootAssets()));
  const total = paths.length;
  const ok = countCachedPaths(paths);
  if (ok > _bootMetrics.coreOk) {
    _bootMetrics.coreOk = ok;
    _bootMetrics.coreFallback = Math.max(0, total - ok);
  }
  if (total > 0 && ok >= total) {
    _bootMetrics.coreDegraded = false;
    _bootMetrics.coreFallback = 0;
    if (bootDone) {
      ui.setBootProgress?.('ready', { ok, total, fallback: 0, degraded: false });
    }
    return true;
  }
  return false;
}

const offlineManager = createOfflineManager({
  onChange: (snap) => {
    try { ui.updateOfflineSection?.(snap); } catch (e) {}
  },
});

window.addEventListener('online', () => {
  modelRefresher?.checkAndNotify?.();
  maybeClearStartDegradedStatus();
});

function loop() {
  requestAnimationFrame(loop);
  // 标签页后台隐藏或 WebGL 上下文丢失：彻底跳过 GPU 渲染与逻辑更新，零能耗空转
  if (document.hidden || _webglContextLost) {
    _lastLoopNow = 0;
    clock.getDelta();
    return;
  }
  const nowMs = performance.now();
  const frameMs = _lastLoopNow > 0 ? (nowMs - _lastLoopNow) : 16.7;
  _lastLoopNow = nowMs;
  const dt = clamp(clock.getDelta(), 0, 0.05);
  _frameDt = dt;
  Tweens.update(dt);
  const inTownGp = state.mode === 'town' && !!townScene?.active;
  _gamepadCtx.mode = inTownGp ? 'battle' : state.mode;
  _gamepadCtx.modalOpen = inTownGp ? false : ui.isModalOpen();
  pollGamepad(dt, _gamepadCtx);

  let didRender = false;
  let isThrottled = false;

  if (state.mode === 'start') {
    // 开始画面：金色阳光下低空环绕展示奇幻群岛与城堡（无黑雾）
    if (world.built) {
      world.update(dt, camera);
      const t = nowMs * 0.000075;
      const cx = world.castlePos ? (world.castlePos.x - MAP.W / 2 + 0.5) * MAP.TILE * 0.35 : 0;
      const cz = world.castlePos ? (world.castlePos.y - MAP.H / 2 + 0.5) * MAP.TILE * 0.35 : 0;
      camera.position.set(cx + Math.cos(t) * 44, 24 + Math.sin(t * 2) * 3, cz + Math.sin(t) * 44);
      camera.lookAt(cx, 1.2, cz);
    }
    renderActiveScene(mapScene, camera, nowMs);
    didRender = true;
  } else if (state.mode === 'town' && townScene) {
    // 全屏 3D 主城模式：彻底隔离渲染，严禁更新或绘制大地图 mapScene 与 minimap！
    townScene.update(dt);
    renderActiveScene(townScene.scene, townScene.camera, nowMs);
    didRender = true;
  } else if (state.mode === 'map') {
    const modalOpen = ui.isModalOpen();
    let skipRender = false;
    if (modalOpen) {
      // 阻塞模态框打开期间将大地图后台渲染节流至 ~15 FPS（每 4 帧渲染 1 帧），UI 点击丝滑零风扇噪音
      isThrottled = true;
      _modalThrottleFrame = (_modalThrottleFrame + 1) & 3;
      skipRender = (_modalThrottleFrame !== 0);
    } else {
      _modalThrottleFrame = 0;
    }
    if (!skipRender) {
      const worldDt = modalOpen ? Math.min(dt * 4, 0.08) : dt;
      world.update(worldDt, camera);
      // 同步昼夜节律至大地图生态音频（白昼鸟鸣 / 夜晚虫鸣枭啼）与顶栏日晷
      const dayPhase = ((world.dayTime || 0) / 240) % 1;
      const nightAmt = (dayPhase < 0.22 || dayPhase > 0.80) ? 1 : (dayPhase < 0.30 ? (0.30 - dayPhase) / 0.08 : (dayPhase > 0.72 ? (dayPhase - 0.72) / 0.08 : 0));
      setMapNightFactor(nightAmt);
      syncMapBiomeAudio(nowMs);
      syncDayPhasePill();
      // Q / E 键丝滑环绕旋转镜头（绕 controls.target 绕 Y 轴，经典 PC 策略手感，模态框打开时静默停转）
      const rotTarget = (!modalOpen ? ((keys.KeyQ ? 1 : 0) - (keys.KeyE ? 1 : 0)) : 0) * 1.55;
      camOrbitVel += (rotTarget - camOrbitVel) * Math.min(1, worldDt * 11);
      if (Math.abs(camOrbitVel) > 0.002) {
        cancelMapCamGlide();
        _gpOffset.copy(camera.position).sub(controls.target);
        _gpOffset.applyAxisAngle(_gpUpAxis, camOrbitVel * worldDt);
        camera.position.copy(controls.target).add(_gpOffset);
      } else {
        camOrbitVel = 0;
      }
      // WASD / 方向键平移：target 与 camera 同步平移，避免 OrbitControls 抵消
      let panX = 0, panZ = 0;
      if (!modalOpen) {
        if (keys.KeyW) panZ -= 1;
        if (keys.KeyS) panZ += 1;
        if (keys.KeyA) panX -= 1;
        if (keys.KeyD) panX += 1;
      }
      const panning = panX !== 0 || panZ !== 0;
      if (panning) {
        cancelMapCamGlide();
        const speed = 18 * worldDt; // 适中速度
        camera.getWorldDirection(_panDir);
        _panDir.y = 0;
        if (_panDir.lengthSq() < 1e-6) _panDir.set(0, 0, -1);
        else _panDir.normalize();
        // 右 = forward × up；WASD 方向按手感校正
        _panDelta.set(_panDir.z, 0, -_panDir.x).multiplyScalar(-panX * speed);
        _panDir.multiplyScalar(-panZ * speed);
        _panDelta.add(_panDir);
        controls.target.add(_panDelta);
        camera.position.add(_panDelta);
        cameraFree = true;
        camFreeGoal.copy(controls.target);
      } else if (!_mapCamTween && !cameraFree) {
        // 仅非自由观察且无飞跃补间时跟随英雄
        const goal = world.heroMesh.position;
        _camBefore.copy(controls.target);
        controls.target.lerp(goal, 1 - Math.pow(0.001, worldDt));
        camera.position.add(_camDelta.copy(controls.target).sub(_camBefore));
      } else if (!_mapCamTween) {
        // 自由观察静止时保持 target，防止阻尼把视角拽走
        camFreeGoal.copy(controls.target);
      }
      if (minimap && !modalOpen) minimap.update(dt);
      controls.update();
      renderActiveScene(mapScene, camera, nowMs);
      didRender = true;
    }
  } else if (state.mode === 'battle' && battle) {
    battle.update(dt, camera);
    const curActiveId = battle.active?.id ?? null;
    if (battle !== _lastBattleRef) {
      _lastBattleRef = battle;
      _lastBattleFlankHits = battle.tacticsStats?.flankHits || 0;
      _lastBattleRound = battle.round;
      _lastBattleActiveId = curActiveId;
      _lastTacticsShow = null;
      _lastTacticsSel = null;
      _lastAutoInd = null;
      _lastBattleEmphasis = null;
    } else {
      const curFlanks = battle.tacticsStats?.flankHits || 0;
      if (curFlanks > _lastBattleFlankHits) {
        _lastBattleFlankHits = curFlanks;
        playUiSfx('flank');
      }
      if (battle.round !== _lastBattleRound || curActiveId !== _lastBattleActiveId) {
        _lastBattleRound = battle.round;
        _lastBattleActiveId = curActiveId;
        if (!battle.over && !battle.autoBattle && battle.active?.side === 0) {
          playUiSfx('turn_ding');
        }
      }
    }
    syncBattleTakeoverState(battle);
    if (!battle.over && !battle.busy && !battle.autoBattle && !battle._takeoverPending && battle.active?.side === 0 && ui.els.btnDefend?.disabled) {
      battle.refreshUI?.();
    }
    const showTactics = !photoMode && !battle.activeSpell && battle.round === 1 && !battle.anyActionTaken && !battle.over && !battle.autoBattle && !battle._takeoverPending && !battle.busy && battle.active?.side === 0;
    const tacticsSel = !!battle.tacticsSelected;
    if (showTactics !== _lastTacticsShow || tacticsSel !== _lastTacticsSel) {
      _lastTacticsShow = showTactics;
      _lastTacticsSel = tacticsSel;
      ui.setTacticsRibbonVisible(showTactics, tacticsSel);
    }
    const autoState = getBattleAutoUiState(battle);
    const autoIndSig = photoMode ? 'off:1' : `${autoState.mode}:${autoState.speedMult}`;
    if (autoIndSig !== _lastAutoInd) {
      _lastAutoInd = autoIndSig;
      ui.setAutoBattleIndicator(photoMode ? 'off' : autoState.mode, { speedMult: autoState.speedMult });
    }
    syncBattleEmphasisState();
    syncSpellCastBar();
    controls.update();
    renderActiveScene(battleScene, camera, nowMs);
    didRender = true;
  }

  if (didRender && !isThrottled) {
    frameMonitor.push(frameMs);
    maybeStepAdaptiveQuality(nowMs);
  }
  updatePerfHud(nowMs);

  if (world.built && state.mode !== 'battle' && !world.moving &&
      (_bootMetrics.coreDegraded || modelRefresher.isPending()) &&
      (nowMs - _bootMetrics.startedAt < 90000) &&
      (nowMs - _lastLoopModelCheckTs >= 2000)) {
    _lastLoopModelCheckTs = nowMs;
    modelRefresher.checkAndNotify();
    maybeClearStartDegradedStatus();
  }

  if (SMOKE && bootDone) {
    const d = document.getElementById('smoke');
    if (d && !d.textContent && ++smokeFrames >= 45) d.textContent = 'OK';
  }
  // 首帧与首个 3D 世界帧冷启动 TTF 遥测
  if (!loop.firstFrameDone) {
    loop.firstFrameDone = true;
    _bootMetrics.firstFrameAt = performance.now();
    _bootMetrics.firstFrameMs = +(_bootMetrics.firstFrameAt - _bootMetrics.startedAt).toFixed(1);
    _bootMetrics.navToFirstFrameMs = computeNavElapsedMs(_bootMetrics.firstFrameAt);
    const l = document.getElementById('loading');
    if (l) { l.classList.add('fade'); setTimeout(() => l.remove(), 700); }
  }
  if (!loop.firstWorldFrameDone && world.built && didRender) {
    loop.firstWorldFrameDone = true;
    _bootMetrics.firstWorldFrameAt = performance.now();
    _bootMetrics.firstWorldFrameMs = +(_bootMetrics.firstWorldFrameAt - _bootMetrics.startedAt).toFixed(1);
    _bootMetrics.navToFirstWorldFrameMs = computeNavElapsedMs(_bootMetrics.firstWorldFrameAt);
  }
}
loop();

// ---------- 调试句柄 ----------
window.__game = { state, world, ui, getBattle: () => battle, getMinimap: () => minimap, getTownScene: () => townScene,
  getPerfStats, getEngineHealth, getPerfReport, getTextureCacheStats, getWorldTimeOfDay, resolveTownScenarioKey, benchmarkScene, togglePerfHud, setPerfHud: (on) => togglePerfHud(!!on), isPerfHudVisible: () => _perfHudVisible,
  setQuality: setQualityMode, getBattleLoadMetrics, closeTownScreen, switchTownHero, isContextLost: () => _webglContextLost,
  startBattle, startArenaRun, startSkirmishBattle, endTurn, processDawnBuildQueue, saveGame, readSave, maybeSpawnEnemy,
  ENEMY_AI_TUNING, isEnemyAiV2Active, getEnemyAiTuning, evaluateEnemyHeroDecision, planEnemyTurnActions, runScheduledEnemyTurn, findFairEnemySpawnTile, getEnemyHeroIntent, selectBorderAlertThreat,
  getEnemyCommanderStats, getEnemyHeroForecast, resolveTodayLandingTile, evaluateTileEnemyExposure, getEnemyCastleSchedule, pickTopVisibleEnemyThreat, getUrgentEnemyInterceptAction,
  castAdventureSpell, executeDimensionDoor, checkRegionDiscovery, triggerRandomEvent, togglePhotoMode, isPhotoMode: () => photoMode, armyPower,
  setLang: (l) => {
    const r = setLang(l);
    syncAllLanguageUI();
    return r;
  }, getLang, syncAllLanguageUI, syncWorldMapLabels, syncContinueSaveButton,
  setColorblind: (on) => applyColorblind(on, { rerenderModal: true }),
  setUiScale: (sc) => applyUiScale(sc),
  cycleBattleCamera, getBattleCamPreset: () => battleCamPreset, playUiSfx, playRichSfx, playSpellSchoolSfx, playUnitAttackSfx, getAudioSafetyStats, suspendAudioEngine, resumeAudioEngine, suspendUtilsAudio, resumeUtilsAudio, getUtilsPerfStats,
  sfx, setVolumes, getVolumes, toggleBattleAuto, cycleBattleSpeed, requestBattleRetreat,
  stopAllMusic: () => { stopBgm(); stopBattleMusic(); stopCastleMusic(); stopMapAmbience(); }, setMapBiomeFactor, worldFloater,
  getBattleHexFeature: (col, row) => getBattleHexFeature(battle, col, row),
  focusHeroSmooth, focusWorldPos, glideCameraTo, cancelMapCamGlide, isMapCamGliding: () => !!_mapCamTween,
  syncSpellCastBar, syncDimensionDoorBar, cancelDimensionDoorTargeting, syncWeekEventWorldTint,
  setHeroSleeping, toggleHeroSleep, cycleHeroSmartTab, switchHero, openWorldMapModal, openKingdomModal, openCastleModal, openAdventureSpellModal, offerSkillChoices, settleHeroSkillPick, isSkillChoiceSessionActive: () => _skillChoiceSessionActive,
  simulateAutoDrsStep: (frameMs, nowMs, opts = { bypassSoftwareGpu: true }) => {
    if (Number.isFinite(frameMs) && frameMs > 0) frameMonitor.push(frameMs);
    maybeStepAdaptiveQuality(Number.isFinite(nowMs) ? nowMs : performance.now(), opts);
    return { tier: _effectiveTier, autoLevel: _autoLevel, drsStep: _drsStep, drsScale: DRS_LADDER[clamp(_drsStep, 0, DRS_LADDER.length - 1)], bloomEnabled, perfLow: document.body.classList.contains('perf-low') };
  },
  cancelBattleSpellTargeting, armEndTurnKeyGuard, getEndTurnKeyGuardUntil: () => _endTurnKeyGuardUntil,
  createTouchGestureTracker, cancelPointerTracking,
  getGpuMemory: () => ({ ...renderer.info.memory }),
  getCamTarget: () => controls.target, getCamPos: () => camera.position, triggerBattleCameraPunch,
  applyMuteState, flashSceneFade, isReducedMotion,
  // 联调/回归用
  validateSave, repairSaveV2, readSaveWithRecovery, shouldGuardOverwriteSave, pickBackupSlot, computeNextReplayRecommendation,
  getPendingSaveRecoveryNotice: () => _pendingSaveRecoveryNotice,
  applyArtifactEffect, revertArtifact, grantHeroXp, handleLandmark, buildMapHoverHtml, refreshUI, loadRecords, bestRecord,
  rollMarketArtifacts, rollMarketArtifactsForState, formatArtifactPickupFeedback,
  getKingdomOwnedArtifacts, getArtifactSetStatus, getHeroSetSummary,
  findStashResonanceMatches, rollRestockArtifacts, wouldSellingEquippedBreakSet,
  getRandomEventArtifactPool, hasPickableEventChoice, getEventChoicePreview,
  calcDiplomacyPreview, formatChoiceKeyHint,
  evalStackPowerRaw, evalStackPower, evalArmyPower, getHeroCombatSpecialtySet,
  planSmartArmyOrder, findRemnantStacks, findEvictableWeakStack, planHeroRally,
  pickTransferCandidateIndex,
  saveToSlot: (slot) => saveGame(SLOT_PREFIX + slot), loadFromSlot, listSaveSlots, exportSaveJson, importSaveJson,
  returnToTitleScreen, startNewGame, continueGame, enterMap,
  getPrimaryAction, executePrimaryAction, isRecommendedDay1, isRecommendedFirstRun, startRecommendedGame, getMonsterGrowthPreview,
  beginGame, setStartButtonsEnabled, previewPrimaryActionPath, maybeAutoPingPrimaryAction, computePrimaryActionCameraNudge,
  getChestRecommendedPick, restorePreBattleMapState, restartFreshCampaignFromEnd,
  summarizePathEnRouteLoot, formatPathEnRouteHtml, getExploreTargetBaseScore, findBestDay3Exploration,
  canUseAtlasRoutePlanner, getAtlasTargetInfo, countRouteReveal, computeRouteRevealMask,
  isAtlasRouteEligible, evaluateAtlasDetour, buildAtlasRouteOptions, evaluateAtlasNextStop,
  executeAtlasRoute, canPreviewNextStopFromTarget,
  computePowerRatio, getMidgameThreatTier, canHeroActuallyRecruit, findFogFrontierStep, findBestEnRouteGuard,
  getMidgameObjective, getMidgameCacheSig, openBossFinalConfirm,
  getSiegePowerAssessment, previewSiegeDawnState, previewSiegeReinforcement, getSiegeDecisionPreview,
  validateSiegeCommit, openSiegeDecision, getSiegeSpellReadiness, getSiegeBattleSpellCost,
  buildSlimBootAssets, getAssetConcurrency, createDeferredModelRefresher,
  OFFLINE_SHELL_PATHS, REQUIRED_CDN_BASE_URLS, buildOfflineAssetManifest, createOfflineManager,
  getOfflineStatus: () => offlineManager.getSnapshot(),
  checkOfflineReadiness: () => offlineManager.inspect(),
  prepareOfflineAssets: () => offlineManager.prepare(),
  computeNavElapsedMs,
  buildSeedShareUrl, parseInboundSeedParams, clearInboundSeedQuery,
  shouldHighlightBattleReport, setBattleReportHighlight,
  isBattleReportHighlighted: () => _battleReportHighlighted,
  getInboundSeedChallenge: () => _inboundSeedChallenge,
  isBootDone: () => bootDone, whenBootReady: () => bootPromise };

// ---------- 启动：预加载 glTF → 构建世界 ----------
let _preBootInboundApplied = false;
let _preBootInboundHasSave = null;
controls.enabled = false;
if (!SMOKE && _inboundSeedChallenge) {
  const _raw = readSave();
  const _ok = _raw && !validateSave(_raw) ? _raw : null;
  _preBootInboundHasSave = !!_ok;
  _preBootInboundApplied = true;
  ui.applyInboundSeedChallenge?.(_inboundSeedChallenge, { hasSave: _preBootInboundHasSave });
}

async function boot() {
  const tip = document.querySelector('#loading .load-tip');
  const fill = document.querySelector('#loading .load-fill');
  const bootAssets = buildSlimBootAssets(getBootAssets());
  _coreBootPaths = getGroupGlbPaths(bootAssets);
  const bootTotal = _coreBootPaths.length;
  const conc = getAssetConcurrency(IS_MOBILE);
  _bootMetrics.coreTotal = bootTotal;
  _bootMetrics.coreBuildingsRequested = (bootAssets.buildings || []).length;
  _bootMetrics.bootConcurrency = conc.boot;
  _bootMetrics.bgConcurrency = conc.bg;
  _bootMetrics.modelWaitStartedAt = performance.now();
  const timeoutsBefore = getLoaderCacheStats().timeouts || 0;
  let bootWaitEnded = false;
  let groupTimer = null;
  let preloadThrew = false;
  let raceRes = { timedOut: false, res: { total: bootTotal, ok: 0 } };
  try {
    ui.setBootProgress?.('models', { done: 0, ok: 0, total: bootTotal });
    const bootPreloadPromise = preloadGroup(bootAssets, (ratio, label) => {
      if (bootWaitEnded) return;
      const m = typeof label === 'string' ? label.match(/(\d+)\s*\/\s*(\d+)/) : null;
      const done = m ? Number(m[1]) : Math.round(clamp(Number(ratio) || 0, 0, 1) * bootTotal);
      if (tip) tip.textContent = label || '加载资源…';
      if (fill) {
        fill.style.animation = 'none';
        fill.style.marginLeft = '0';
        fill.style.width = `${Math.max(8, Math.round(ratio * 100))}%`;
      }
      ui.setBootProgress?.('models', { done, total: bootTotal });
    }, { concurrency: conc.boot, timeoutMs: BOOT_ITEM_TIMEOUT_MS });
    bootPreloadPromise.then(() => {
      if (bootWaitEnded) {
        modelRefresher.checkAndNotify();
        maybeClearStartDegradedStatus();
      }
    }).catch(() => {});
    const timeoutPromise = new Promise((resolve) => {
      groupTimer = setTimeout(() => {
        groupTimer = null;
        resolve({ timedOut: true, res: null });
      }, BOOT_GROUP_TIMEOUT_MS);
    });
    raceRes = await Promise.race([
      bootPreloadPromise.then((res) => ({ timedOut: false, res })),
      timeoutPromise,
    ]);
  } catch (e) {
    preloadThrew = true;
    console.warn('[boot] 资源预加载异常，使用原语回退', e);
    if (tip) tip.textContent = '使用程序化模型';
  } finally {
    bootWaitEnded = true;
    if (groupTimer !== null) {
      clearTimeout(groupTimer);
      groupTimer = null;
    }
  }
  _bootMetrics.modelWaitMs = +(performance.now() - _bootMetrics.modelWaitStartedAt).toFixed(1);
  const coreOk = (preloadThrew || raceRes.timedOut)
    ? countCachedPaths(_coreBootPaths)
    : (Number.isFinite(raceRes.res?.ok) ? raceRes.res.ok : countCachedPaths(_coreBootPaths));
  const coreFallback = Math.max(0, bootTotal - coreOk);
  const coreTimedOut = !!raceRes.timedOut || ((getLoaderCacheStats().timeouts || 0) > timeoutsBefore);
  const coreDegraded = coreFallback > 0 || coreTimedOut;
  _bootMetrics.coreOk = coreOk;
  _bootMetrics.coreFallback = coreFallback;
  _bootMetrics.coreTimedOut = coreTimedOut;
  _bootMetrics.coreDegraded = coreDegraded;
  if (tip && !preloadThrew) {
    tip.textContent = bootTotal
      ? (coreDegraded ? `模型 ${coreOk}/${bootTotal}（部分回退）` : `模型 ${coreOk}/${bootTotal}`)
      : '程序化模型就绪';
  }
  ui.setBootProgress?.('world', { ok: coreOk, total: bootTotal, fallback: coreFallback, degraded: coreDegraded });
  const bootRecovery = SMOKE ? { save: null, source: 'none', corrupted: false, day: null } : readSaveWithRecovery({ writeBack: true });
  let bootSave = bootRecovery.save;
  if (bootRecovery.source === 'backup') {
    _pendingSaveRecoveryNotice = { type: 'backup', day: bootRecovery.day || bootSave?.state?.day || 1 };
    console.warn(`[boot] 主存档异常，已自动回滚至备份存档（第 ${_pendingSaveRecoveryNotice.day} 天）`);
  } else if (bootRecovery.source === 'reset') {
    _pendingSaveRecoveryNotice = { type: 'reset' };
    console.warn('[boot] 自动存档与备份均已损坏，已安全重置主存档（手动槽位不受影响）');
  }
  // 【难度恢复】saveGame 把 diff 写在存档顶层，而 applySavedState 读的是 s.diff（state 内层，
  // 恒 undefined）。必须在 applySavedState / world.build 之前把难度设回去，否则读档后
  // 整局都跑在 normal 数值上，且世界会按 normal 烘焙。无 diff 的旧存档回落 normal。
  if (bootSave) setDifficulty(bootSave.diff || (bootSave.state && bootSave.state.diff) || 'normal');

  // 建世界互斥：boot 是异步的，理论上世界可能已被 startNewGame 建好，重复 build 会造成
  // 对象翻倍（实测 79 vs 基线 42）。
  if (!world.built) {
    _bootMetrics.worldBuildStartedAt = performance.now();
    try {
      if (bootSave) {
        const buildCandidates = [{ save: bootSave, fromBackup: bootRecovery.source === 'backup' }];
        if (bootRecovery.source !== 'backup') {
          let bakParsed = null;
          try {
            const bakRaw = localStorage.getItem(SAVE_KEY + '_bak');
            if (bakRaw) {
              const p = JSON.parse(bakRaw);
              bakParsed = !validateSave(p) ? p : repairSaveV2(p);
            }
          } catch (e) { bakParsed = null; }
          if (bakParsed) buildCandidates.push({ save: bakParsed, fromBackup: true });
        }
        let builtFromSave = false;
        for (const cand of buildCandidates) {
          try {
            setDifficulty(cand.save.diff || (cand.save.state && cand.save.state.diff) || 'normal');
            applySavedState(cand.save.state);
            world.scenario = state.scenario || 'classic';
            _bootMetrics.worldBuildCount++;
            world.build(cand.save.world);
            syncMultiHeroBindings();
            syncWeekEventWorldTint();
            if (Object.keys(state.buildings || {}).length) world.rebuildCastleVisual(state.buildings);
            world.fromSave = true;
            bootSave = cand.save;
            builtFromSave = true;
            if (cand.fromBackup) {
              safeWriteStorage(SAVE_KEY, JSON.stringify(cand.save));
              _pendingSaveRecoveryNotice = { type: 'backup', day: cand.save.state?.day || 1 };
            }
            break;
          } catch (e) {
            console.warn('[boot] 存档世界构建失败，尝试下一候选', e);
            disposeWorldSafe();
          }
        }
        if (!builtFromSave) {
          console.warn('[boot] 存档恢复失败，安全回退全新世界');
          try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
          bootSave = null;
          _pendingSaveRecoveryNotice = { type: 'reset' };
          setDifficulty('normal');
          resetState(null);
          _bootMetrics.worldBuildCount++;
          world.build(null);
          syncMultiHeroBindings();
          world.fromSave = false;
        }
      } else if (!SMOKE && _inboundSeedChallenge && !isInboundDefaultRecommended(_inboundSeedChallenge)) {
        const cfg = _inboundSeedChallenge;
        setDifficulty(cfg.diff);
        resetState({
          scenario: cfg.scenario,
          heroClass: cfg.heroClass,
          mutators: [...(cfg.mutators || [])],
        });
        world.scenario = cfg.scenario;
        world.mapSeed = cfg.seed;
        world.dayLocked = state.dayLocked;
        _bootMetrics.worldBuildCount++;
        world.build(null);
        syncMultiHeroBindings();
        world.fromSave = false;
      } else if (!SMOKE && isRecommendedFirstRun()) {
        setDifficulty(RECOMMENDED_RUN.diff);
        resetState({
          scenario: RECOMMENDED_RUN.scenario,
          heroClass: RECOMMENDED_RUN.heroClass,
          mutators: [...RECOMMENDED_RUN.mutators],
        });
        world.scenario = RECOMMENDED_RUN.scenario;
        world.mapSeed = RECOMMENDED_RUN.mapSeed;
        world.dayLocked = state.dayLocked;
        _bootMetrics.worldBuildCount++;
        world.build(null);
        syncMultiHeroBindings();
        world.fromSave = false;
        _bootPrebuiltShowcaseClean = true;
      } else if (!SMOKE && _inboundSeedChallenge) {
        setDifficulty(RECOMMENDED_RUN.diff);
        resetState({
          scenario: RECOMMENDED_RUN.scenario,
          heroClass: RECOMMENDED_RUN.heroClass,
          mutators: [...RECOMMENDED_RUN.mutators],
        });
        world.scenario = RECOMMENDED_RUN.scenario;
        world.mapSeed = RECOMMENDED_RUN.mapSeed;
        world.dayLocked = state.dayLocked;
        _bootMetrics.worldBuildCount++;
        world.build(null);
        syncMultiHeroBindings();
        world.fromSave = false;
        _bootPrebuiltShowcaseClean = true;
      } else {
        _bootMetrics.worldBuildCount++;
        world.build(null);
        syncMultiHeroBindings();
        world.fromSave = false;
      }
    } finally {
      _bootMetrics.worldBuildMs = +(performance.now() - _bootMetrics.worldBuildStartedAt).toFixed(1);
    }
    modelRefresher.syncCachedCount(getLoaderCacheStats().cachedGlbs);
  }
  if (bootSave && state.mode === 'start' && !startPending) {
    syncContinueSaveButton(bootSave);
  } else if (!bootSave && _pendingSaveRecoveryNotice?.type === 'reset' && state.mode === 'start' && !startPending) {
    syncContinueSaveButton(null);
  }
  if (!SMOKE && _inboundSeedChallenge && state.mode === 'start' && !startPending) {
    if (!_preBootInboundApplied || _preBootInboundHasSave !== !!bootSave) {
      _preBootInboundHasSave = !!bootSave;
      _preBootInboundApplied = true;
      ui.applyInboundSeedChallenge?.(_inboundSeedChallenge, { hasSave: !!bootSave });
    }
  }
  if (state.mode === 'start' && !SMOKE && world.built) {
    world.setShowcaseMode(true);
  }
  applyQuality();
  if (state.uiScale && state.uiScale !== '1') applyUiScale(state.uiScale);
  if (state.colorblind) document.body.classList.add('cb-mode');
  initGamepad(msg => ui.toast(msg, 'good'));

  // 世界就绪：立刻放开开始按钮，随后在空闲切片中流式加载后台 GLB 资产与预热着色器，绝不阻塞首屏交互！
  _bootMetrics.doneAt = performance.now();
  _bootMetrics.elapsedMs = +(_bootMetrics.doneAt - _bootMetrics.startedAt).toFixed(1);
  _bootMetrics.navToBootDoneMs = computeNavElapsedMs(_bootMetrics.doneAt);
  bootDone = true;
  setStartButtonsEnabled(true);
  ui.setBootProgress?.('ready', { ok: coreOk, total: bootTotal, fallback: coreFallback, degraded: coreDegraded });
  if (!SMOKE && state.mode === 'start' && _pendingSaveRecoveryNotice?.type === 'reset') {
    _pendingSaveRecoveryNotice = null;
    ui.toast(formatRecoveryToast('reset'), 'warn');
  }
  scheduleIdlePrewarm();
  const kickBgAssets = () => {
    // 后台流式预加载限制并发（桌面 4 / 移动 2），消除 12 个 GLB 同时反序列化造成的主线程顿挫与弱网超时
    Promise.resolve().then(() => preloadGroup(getBackgroundAssets(), undefined, { concurrency: conc.bg })).then((bgRes) => {
      const ok = bgRes?.ok || 0;
      const total = bgRes?.total || 0;
      _bootMetrics.bgAssetsDone = true;
      _bootMetrics.bgAssetsOk = ok;
      _bootMetrics.bgAssetsTotal = total;
      _bootMetrics.bgAssetsFailed = Math.max(0, total - ok);
      modelRefresher.checkAndNotify();
      maybeClearStartDegradedStatus();
    }).catch((e) => {
      _bootMetrics.bgAssetsDone = true;
      console.warn('[boot] 后台资产加载异常，已安全保持原语回退', e);
    });
  };
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(kickBgAssets, { timeout: 1200 });
  } else {
    setTimeout(kickBgAssets, 300);
  }

  // 冒烟测试钩子
  if (SMOKE) {
    const d = document.createElement('div');
    d.id = 'smoke';
    d.style.display = 'none';
    document.body.appendChild(d);
    window.addEventListener('error', e => { d.textContent = 'ERR:' + e.message; });
    enterMap();
    if (SMOKE === 'battle') {
      const obj = [...world.objects.values()].find(o => o.kind === 'monster' && !o.data.boss);
      if (obj) startBattle(obj);
    }
  }
}

bootPromise = boot().catch((e) => {
  console.error(e);
  const tip = document.querySelector('#loading .load-tip');
  if (tip) tip.textContent = '启动失败，请刷新重试';
  ui.setBootProgress?.('error', {});
  // 即使 boot 出错也要放开按钮，否则开始界面彻底卡死
  bootDone = true;
  setStartButtonsEnabled(true);
});
