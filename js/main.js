// ================= 主控制器 =================
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { MAP, BATTLE, UNITS, MINES, ARTIFACTS, SKILLS, SPELLS, UPGRADE_BASE, BARRACKS_COST } from './config.js';
import { DIFF, setDifficulty, getDifficultyKey } from './difficulty.js';
import { Tweens, easeOut, easeLinear, initAudio, sfx, clamp, setMuted, startBgm, stopBgm, preloadSfx, refreshBgmVolume, suspendUtilsAudio, resumeUtilsAudio, getUtilsPerfStats } from './utils.js';
import { WorldMap } from './map.js';
import { Battle } from './battle.js';
import { UI } from './ui.js';
import { Minimap } from './minimap.js';
import { preloadAllAssets, preloadGroup, getBootAssets, getBackgroundAssets, getLoaderCacheStats } from './assets/loader.js';
import { getFactoryPoolStats } from './assets/factory.js';
import { getRigPerfStats } from './assets/rigging.js';
import { getAngelPoolStats } from './assets/angel_model.js';
import {
  HERO_CLASSES, TAVERN_HEROES, TOWN_BUILDINGS, ADVENTURE_SPELLS, ARTIFACTS_FULL, ARTIFACT_SETS,
  LANDMARKS, SCENARIOS, MUTATORS, WEEK_EVENTS, UNIT_TRAITS,
} from './content.js';
import { KINGDOM_EVENTS } from './events.js';
import { setAchievementListener, unlockAchievement, addCareerStat, recordVictory } from './achievements.js';
import { getVolumes, setVolumes, startBattleMusic, stopBattleMusic, startCastleMusic, stopCastleMusic, startMapAmbience, stopMapAmbience, setMapNightFactor, setMapBiomeFactor, playRichSfx, playUiSfx, playSpellSchoolSfx, playUnitAttackSfx, getAudioSafetyStats, suspendAudioEngine, resumeAudioEngine } from './audio_ex.js';
import {
  setLang, getLang, t as i18nT, unitName, spellName, traitName,
  skillName, weekEventName, artifactName, artifactDesc, artifactSetName, artifactSetDesc,
  mineName, landmarkName, landmarkDesc, resName, battleTitleLabel, enemyNameLabel, heroShortName, localizeRuntimeText,
  worldObjectLabel, enemyHeroWorldLabel, skirmishPresetLabel,
  advSpellName, arenaWaveTitle, campaignBonusInfo, campaignChapterInfo,
  kingdomEventInfo, kingdomEventOutcome, normalizeSkillKey,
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
const _bootMetrics = { startedAt: performance.now(), doneAt: null, elapsedMs: null, firstFrameAt: null, firstFrameMs: null, firstWorldFrameAt: null, firstWorldFrameMs: null, bgAssetsDone: false, bgAssetsOk: 0, bgAssetsTotal: 0, bgAssetsFailed: 0 };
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
function setStartButtonsEnabled(on) {
  const hint = on ? '' : (getLang() === 'en' ? 'Loading assets, please wait…' : '资源加载中，稍候…');
  document.querySelectorAll('button[data-diff]').forEach(b => { b.disabled = !on; b.title = hint; });
  const c = document.getElementById('btn-continue-save');
  if (c) { c.disabled = !on; c.title = hint; }
}
setStartButtonsEnabled(false);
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
async function beginGame(fn) {
  if (startPending || state.mode !== 'start') return;
  startPending = true;
  try {
    if (!bootDone && bootPromise) await bootPromise;
  } catch (e) { /* boot 失败也允许开局（会走原语回退） */ }
  try {
    if (state.mode !== 'start') return; // await 期间已经开局了
    fn();
  } finally { startPending = false; }
}

// ---------- UI ----------
const ui = new UI({
  onStart: (diff, opts) => beginGame(() => { initAudio(); sfx('win'); setDifficulty(diff); startNewGame(opts); }),
  onStartRecommended: () => beginGame(() => { initAudio(); sfx('win'); startRecommendedGame(); }),
  onStartCampaign: (chDef, heroClass, bonus = null) => beginGame(() => {
    initAudio(); sfx('win');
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
  }),
  onStartArena: (heroClass, opts) => beginGame(() => {
    initAudio(); sfx('win');
    setDifficulty('normal');
    startArenaRun(heroClass || 'paladin', opts);
  }),
  onStartSkirmish: (cfg) => beginGame(() => {
    initAudio(); sfx('win');
    setDifficulty('normal');
    startSkirmishBattle(cfg);
  }),
  onContinueSave: () => beginGame(() => { initAudio(); continueGame(); }),
  onEndTurn: () => endTurn(),
  onPrimaryAction: () => executePrimaryAction(),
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
    playRichSfx('formation');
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
  onToggleMute: () => {
    const m = !state.muted;
    state.muted = m;
    setMuted(m);
    safeWriteStorage('homm_mute', m ? '1' : '0');
    ui.updateMuteButton(m);
    if (m) { stopBgm(); stopMapAmbience(); stopCastleMusic(); stopBattleMusic(); }
    else if (state.mode === 'map') { startBgm(); startMapAmbience(); }
    else if (state.mode === 'town') { startCastleMusic(); }
    else if (state.mode === 'battle' && battle) { startBattleMusic(!!battle.isBoss || !!battle.isSiege); }
    const enM = getLang() === 'en';
    ui.toast(m ? (enM ? '🔇 Audio Muted' : '🔇 已静音') : (enM ? '🔊 Audio Restored' : '🔊 声音已恢复'), '');
  },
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
      const visEnemies = (world.enemyHeroes || []).filter(eh => world.visible?.[eh.x]?.[eh.y]);
      target = pickNearest(visEnemies) || world.enemyHeroes?.[0] || null;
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
  const rares = Object.keys(ARTIFACTS_FULL).filter(k => ARTIFACTS_FULL[k].rarity === 'rare');
  const epics = Object.keys(ARTIFACTS_FULL).filter(k => ARTIFACTS_FULL[k].rarity === 'epic');
  const legs  = Object.keys(ARTIFACTS_FULL).filter(k => ARTIFACTS_FULL[k].rarity === 'legendary');
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  return [pick(rares), pick(epics), pick(legs)];
}

function addChronicle(text) {
  if (!state.chronicle) state.chronicle = [];
  state.chronicle.push({ day: state.day, text });
  if (state.chronicle.length > 60) state.chronicle.splice(0, state.chronicle.length - 60);
}

// 给英雄装备宝物 + 套装检查（支持全部 18 件传奇宝物，含撤销回滚与行囊穿戴防刷机制）
function applyArtifactEffect(h, worldH, art, fromStash = false) {
  const def = ARTIFACTS_FULL[art];
  if (!h || !def) return false;
  const e = def.eff || {};
  if (e.atk) h.atk += e.atk;
  if (e.def) h.def += e.def;
  if (e.move && worldH) {
    worldH.moveMax += e.move;
    if (!fromStash) worldH.movePoints += e.move;
  }
  if (e.mp) {
    h.mpMax += e.mp;
    if (!fromStash) h.mp += e.mp;
  }
  const beforeSet = def.set ? new Set((h.artifacts || []).filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size : 0;
  h.artifacts = h.artifacts || [];
  h.artifacts.push(art);
  if (h.artifacts.length >= 4) unlockAchievement('treasure_lord');
  // 检查套装是否刚被激活（按不同组件去重，避免重复件误触或反复刷属性）
  if (def.set) {
    const afterSet = new Set(h.artifacts.filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size;
    const setDef = ARTIFACT_SETS[def.set];
    if (setDef && beforeSet < setDef.need && afterSet >= setDef.need) {
      if (setDef.bonus.atk) h.atk += setDef.bonus.atk;
      if (setDef.bonus.def) h.def += setDef.bonus.def;
      const enSet = getLang() === 'en';
      ui.toast(enSet
        ? `★ Legendary Set [${artifactSetName(def.set, setDef.name)}] Activated! ${artifactSetDesc(def.set, setDef.desc)}`
        : `★ 传奇套装【${setDef.name}】激活！${setDef.desc}`, 'good');
      if (!fromStash) addChronicle(`激活传奇套装【${setDef.name}】！`);
      playRichSfx('grail');
      world?.spawnHeroBurst?.(0xc084fc);
      unlockAchievement('set_master');
      if (def.set === 'marksman') unlockAchievement('sharpshooter_set');
    }
  }
  return true;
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
  if (def?.set) {
    const afterSet = new Set(h.artifacts.filter(k => ARTIFACTS_FULL[k]?.set === def.set)).size;
    const setDef = ARTIFACT_SETS[def.set];
    if (setDef && beforeSet >= setDef.need && afterSet < setDef.need) {
      if (setDef.bonus.atk) h.atk = Math.max(1, h.atk - setDef.bonus.atk);
      if (setDef.bonus.def) h.def = Math.max(1, h.def - setDef.bonus.def);
    }
  }
  return true;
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
    playUiSfx('levelup');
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
      playUiSfx('build');
      addChronicle('完成皇家兵营升级，解锁精锐禁卫军');
      _townBuildAnimUntil = performance.now() + 1400;
      markShadowDirty();
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state, { justBuiltId: 'barracks' });
      }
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
      const b = TOWN_BUILDINGS[id];
      if (!b) return;
      playUiSfx('build');
      addChronicle(`建成城镇设施【${b.name}】`);
      if (b.mpBonus) {
        for (const h of state.heroes) { h.mpMax += b.mpBonus; h.mp += b.mpBonus; }
      }
      if (b.moveBonus) {
        for (const ph of world.playerHeroes) { ph.moveMax += b.moveBonus; ph.movePoints += b.moveBonus; }
      }
      if (id === 'grail_shrine') {
        for (const h of state.heroes) { h.atk += 2; h.def += 2; }
        playRichSfx('grail');
      }
      if (id === 'city_hall' || id === 'capitol') unlockAchievement('architect');
      if (id === 'capitol') unlockAchievement('emperor_rich');
      if (id === 'mage_guild_3') unlockAchievement('archmage_tower');
      world.rebuildCastleVisual(state.buildings);
      world.spawnCastleBurst(id === 'grail_shrine' ? 0xfde047 : id === 'mage_guild_3' ? 0xc084fc : 0x60a5fa);
      _townBuildAnimUntil = performance.now() + 1400;
      markShadowDirty();
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state, { justBuiltId: id });
      }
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
      revertArtifact(ak, state.hero, world.hero);
      state.res.gold += val;
      if (state.mode === 'town' && ts?.active) {
        markTownSyncedExplicitly();
        ts.syncState(state);
        markShadowDirty();
      }
      scheduleAutoSave();
    },
  });
  if (guideFlag('castle')) ui.guide('城堡中可招募部队、修建经济/魔法建筑、在酒馆招募第 2 名英雄！');
}

function triggerRandomEvent(specificId = null) {
  if (state.mode !== 'map' || state.over || ui.isModalOpen()) return false;
  state._seenEvents = state._seenEvents || [];
  let ev = specificId ? (CAMPAIGN_DISPATCHES.find(e => e.id === specificId) || KINGDOM_EVENTS.find(e => e.id === specificId)) : null;
  if (!ev && state.campaignChapter) {
    ev = CAMPAIGN_DISPATCHES.find(d => d.chapter === state.campaignChapter && state.day >= d.day && !state._seenEvents.includes(d.id)) || null;
  }
  if (!ev) {
    let pool = KINGDOM_EVENTS.filter(e => !state._seenEvents.includes(e.id));
    if (!pool.length) { state._seenEvents = []; pool = KINGDOM_EVENTS; }
    ev = pool[Math.floor(Math.random() * pool.length)];
  }
  if (!ev) return false;
  state._seenEvents.push(ev.id);
  playRichSfx('castle_enter');
  ui.openKingdomEvent(ev, state, (ch, chIdx) => {
    const msg = ch.apply(state, {
      grantXp: xp => { const lt = grantHeroXp(state.hero, xp); if (lt) offerSkillChoices(); },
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
      grantArtifact: ak => { if (ARTIFACTS_FULL[ak]) applyArtifactEffect(state.hero, world.hero, ak); },
      grantRandomArtifact: () => {
        const owned = new Set(state.hero.artifacts || []);
        const cand = Object.keys(ARTIFACTS_FULL).filter(k => !owned.has(k) && ARTIFACTS_FULL[k].rarity !== 'common');
        if (!cand.length) {
          const lt = grantHeroXp(state.hero, 500);
          if (lt) offerSkillChoices();
          return null;
        }
        const pick = cand[Math.floor(Math.random() * cand.length)];
        applyArtifactEffect(state.hero, world.hero, pick);
        return getLang() === 'en' ? artifactName(pick, ARTIFACTS_FULL[pick].name) : ARTIFACTS_FULL[pick].name;
      },
    });
    for (const rk of ['gold', 'wood', 'ore']) {
      state.res[rk] = Math.max(0, Math.round(Number(state.res[rk]) || 0));
    }
    playRichSfx('coin');
    const outMsg = kingdomEventOutcome(ev, chIdx, msg);
    const evTitle = kingdomEventInfo(ev).title || ev.title;
    ui.toast(`✦ ${outMsg}`, 'good');
    addChronicle(getLang() === 'en' ? `${evTitle}: ${outMsg}` : `${ev.title}：${msg}`);
    refreshUI();
    saveGame();
  });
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
    const owned = h.army.find(a => a.type === uType);
    if (!owned && h.army.length >= 7) { ui.toast(en ? 'Hero army slots full (max 7 stacks)' : '英雄部队栏位已满（上限 7 队）', 'warn'); return false; }
    h.mp -= sp.cost;
    state._summonWeek = curWeek;
    if (owned) owned.count += 8; else h.army.push({ type: uType, count: 8 });
    playRichSfx('horn');
    const uDisp = unitName(uType, UNITS[uType].name);
    worldFloater(en ? `✦ Summon ${uDisp} ×8` : `✦ 召唤 ${UNITS[uType].name}x8`, 'heal');
    ui.toast(en ? `Cast [Summon Guard]: ${uDisp} ×8 reinforced your army!` : `施放【圣殿召唤】：${UNITS[uType].name} x8 跨越空间加入麾下！`, 'good');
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
    onTransferArmy: (targetId) => {
      const en = getLang() === 'en';
      const target = state.heroes.find(x => x.id === targetId);
      const src = state.hero;
      if (!target || src.army.length <= 1) {
        ui.toast(en ? 'Active hero must keep at least 1 stack' : '至少须保留 1 支部队护卫当前英雄', 'warn');
        return false;
      }
      const moving = src.army[src.army.length - 1];
      const existing = target.army.find(a => a.type === moving.type);
      if (!existing && target.army.length >= 7) {
        ui.toast(en ? 'Target hero army slots full' : '目标英雄部队栏位已满', 'warn');
        return false;
      }
      src.army.pop();
      if (existing) existing.count += moving.count;
      else target.army.push(moving);
      sfx('click');
      ui.toast(en
        ? `Transferred ${unitName(moving.type, UNITS[moving.type].name)} ×${moving.count} to ${heroShortName(target)}`
        : `已将 ${UNITS[moving.type].name}x${moving.count} 调遣给 ${(target.name || '英雄').split(' · ')[0]}`, 'good');
      return true;
    },
    onCourierArtifact: (targetId) => {
      const en = getLang() === 'en';
      const target = state.heroes.find(x => x.id === targetId);
      const src = state.hero;
      if (!target || !src.artifacts?.length || state.res.gold < 100) return false;
      const ak = src.artifacts[src.artifacts.length - 1];
      const srcW = world.playerHeroes[state.heroes.indexOf(src)];
      const dstW = world.playerHeroes[state.heroes.indexOf(target)];
      state.res.gold -= 100;
      revertArtifact(ak, src, srcW);
      applyArtifactEffect(target, dstW, ak, true);
      playUiSfx('equip');
      ui.toast(en
        ? `📦 Royal Courier delivered [${artifactName(ak, ARTIFACTS_FULL[ak]?.name || ak)}] to ${heroShortName(target)}!`
        : `📦 驿车快马送达！已将【${ARTIFACTS_FULL[ak]?.name || ak}】转交给 ${(target.name || '英雄').split(' · ')[0]}！`, 'good');
      return true;
    },
    onUnequipArtifact: (artKey) => {
      const en = getLang() === 'en';
      const h = state.hero;
      if (!h.artifacts || !h.artifacts.includes(artKey)) return false;
      const wh = world.playerHeroes[state.heroes.indexOf(h)] || world.hero;
      revertArtifact(artKey, h, wh);
      state.relicStash = state.relicStash || [];
      state.relicStash.push(artKey);
      playRichSfx('ui_tab');
      ui.toast(en
        ? `🎒 Stored [${artifactName(artKey, ARTIFACTS_FULL[artKey]?.name || artKey)}] in Royal Relic Stash`
        : `🎒 已将【${ARTIFACTS_FULL[artKey]?.name || artKey}】卸下收入王国宝物行囊`, '');
      return true;
    },
    onEquipFromStash: (stashIdx) => {
      const en = getLang() === 'en';
      const stash = state.relicStash || [];
      const ak = stash[stashIdx];
      if (!ak) return false;
      const h = state.hero;
      const wh = world.playerHeroes[state.heroes.indexOf(h)] || world.hero;
      stash.splice(stashIdx, 1);
      applyArtifactEffect(h, wh, ak, true);
      playUiSfx('equip');
      ui.toast(en
        ? `✦ Equipped [${artifactName(ak, ARTIFACTS_FULL[ak]?.name || ak)}] from Royal Stash!`
        : `✦ 已从王国行囊穿戴【${ARTIFACTS_FULL[ak]?.name || ak}】！`, 'good');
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
    const roll = Math.random();
    if (roll < 0.45) {
      const g = 400 + Math.floor(Math.random() * 4) * 100;
      state.res.gold += g;
      ui.toast(en ? `Windmill granted +${g} Gold` : `风车磨坊赠予金币 +${g}`, 'good');
      worldFloater(en ? `+${g} Gold` : `+${g} 金币`, 'gold', obj);
    } else if (roll < 0.72) {
      const w = 3 + Math.floor(Math.random() * 3);
      state.res.wood += w;
      ui.toast(en ? `Windmill granted +${w} Wood` : `风车磨坊赠予木材 +${w}`, 'good');
      worldFloater(en ? `+${w} Wood` : `+${w} 木材`, 'wood', obj);
    } else {
      const o = 3 + Math.floor(Math.random() * 3);
      state.res.ore += o;
      ui.toast(en ? `Windmill granted +${o} Ore` : `风车磨坊赠予矿石 +${o}`, 'good');
      worldFloater(en ? `+${o} Ore` : `+${o} 矿石`, 'ore', obj);
    }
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
    ui.toast(en ? 'Royal Stables provided fresh horses: +4 Move Points today!' : '驿站马厩为你备好快马：今日移动力 +4！', 'good');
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
    h.skills[sk] = (h.skills[sk] || 0) + 1;
    if (sk === 'logistics') { world.hero.moveMax += 2; world.hero.movePoints += 2; }
    if (sk === 'wisdom') { h.mpMax += 4; h.mp += 4; }
    sfx('level');
    const skDisp = skillName(sk, sDef.name);
    worldFloater(en ? `✦ ${skDisp} Lv.${h.skills[sk]}` : `✦ 习得 ${sDef.name} Lv.${h.skills[sk]}`, 'relic', obj);
    ui.toast(en ? `Witch Hut taught [${skDisp}] Lv.${h.skills[sk]} for free!` : `隐士小屋赐教：免费习得【${sDef.name}】Lv.${h.skills[sk]}！`, 'good');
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
    playUiSfx('grail');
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
        const owned = new Set(h.artifacts || []);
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
    const guardTip = obj.data.boss
      ? `<div class="tt-warn">${en ? '🔥 Boss Alert: Black Dragons are Magic Immune — use ranged volleys & Archangels!' : '🔥 首领预警：黑龙免疫伤害/控制法术，善用远程齐射与圣殿天使！'}</div>`
      : obj.kind === 'enemyCastle'
        ? `<div class="tt-warn">${en ? '🏰 Siege Alert: Destructible stone walls & watchtowers — Catapult fires automatically!' : '🏰 攻城预警：拥有可破石墙与守城箭塔，投石车将自动轰墙！'}</div>`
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
    return `<div class="tt-head-row"><b>${title}</b><span class="tt-threat-badge ${tierCls}">${badge}</span></div>${powBar}` +
      `<span style="color:#d8c8a0">${list}</span><br>` +
      `<span style="color:#fbbf24">${en ? 'Loot: Gold' : '战利品：金币'} +${obj.data.reward || 0}</span>${growthHtml}${guardTip}`;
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
    const a = ARTIFACTS_FULL[obj.data.art] || ARTIFACTS[obj.data.art] || { name: en ? 'Relic' : '宝物', desc: '' };
    const aNm = artifactName(obj.data.art, a.name);
    const aDesc = artifactDesc(obj.data.art, a.desc);
    const ownedAll = new Set([...(state.hero?.artifacts || []), ...(state.relicStash || [])]);
    const completes = a.set && ARTIFACT_SETS[a.set] && !ownedAll.has(obj.data.art)
      && [...ownedAll].some(ok => ARTIFACTS_FULL[ok]?.set === a.set);
    const setNm = a.set && ARTIFACT_SETS[a.set] ? artifactSetName(a.set, ARTIFACT_SETS[a.set].name) : '';
    const setStr = setNm
      ? (completes
          ? `<div class="tt-safe">${en ? `✦ Completes Legendary Set [${setNm}]!` : `✦ 拾取即凑齐传奇套装【${setNm}】！`}</div>`
          : `<div class="tt-trait">${en ? `★ Part of [${setNm}]` : `★ 属于【${setNm}】`}</div>`)
      : '';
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
  const sv = saved || readSave();
  if (!sv || validateSave(sv)) {
    bc.classList.add('hidden');
    ui.setStartHasSave?.(false);
    return;
  }
  bc.classList.remove('hidden');
  ui.setStartHasSave?.(true);
  const bs = sv.state;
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
    const metaTxt = isEn ? `Day ${day} · Lv.${lv}` : `第${day}天 · Lv.${lv}`;
    bc.title = isEn
      ? `Resume ${hShort} Lv.${lv} · Day ${day} (${scName})`
      : `继续 ${hShort} Lv.${lv} · 第 ${day} 天（${scName}）`;
    bc.innerHTML = `<span class="save-resume-lbl">${lbl}</span><span class="save-meta-pill" data-day="${day}" data-lv="${lv}">${metaTxt}</span>`;
  } else {
    bc.textContent = lbl;
  }
}

function returnToTitleScreen() {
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
  _day1DoubleHaulFired = false;
  state._day2InvestHandled = false;
  _cachedPrimaryAction = null;
  invalidateUiMemo();
  syncMapSceneShadowPause();
  ui.setMode('start');
  ui.closeModal();
  const ss = document.getElementById('start-screen');
  if (ss) {
    ss.classList.remove('hidden');
    ss.scrollTop = 0;
  }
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
    if (d.res === 'gold' || d.res === 'chest') { state.res.gold += d.amount; ui.toast(enPick ? `Collected +${d.amount} Gold` : `获得金币 +${d.amount}`, 'good'); worldFloater(enPick ? `+${d.amount} Gold` : `+${d.amount} 金币`, 'gold', obj); playRichSfx('coin'); }
    else if (d.res === 'wood') { state.res.wood += d.amount; ui.toast(enPick ? `Collected +${d.amount} Wood` : `获得木材 +${d.amount}`, 'good'); worldFloater(enPick ? `+${d.amount} Wood` : `+${d.amount} 木材`, 'wood', obj); }
    else { state.res.ore += d.amount; ui.toast(enPick ? `Collected +${d.amount} Ore` : `获得矿石 +${d.amount}`, 'good'); worldFloater(enPick ? `+${d.amount} Ore` : `+${d.amount} 矿石`, 'ore', obj); }
    logGrant('pickup', d);
    sfx('pickup');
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
    const a = ARTIFACTS_FULL[obj.data.art] || ARTIFACTS[obj.data.art] || { name: '神秘宝物', desc: '' };
    const aDisp = artifactName(obj.data.art, a.name);
    const aDescDisp = artifactDesc(obj.data.art, a.desc);
    applyArtifactEffect(state.hero, world.hero, obj.data.art);
    logGrant('artifact', obj.data);
    world?.spawnPickupSparkle?.(obj.x, obj.y, 0x38bdf8);
    ui.toast(en ? `Equipped Relic [${aDisp}]: ${aDescDisp}` : `拾取宝物【${a.name}】：${a.desc}`, 'good');
    worldFloater(en ? `✦ Relic Found · ${aDisp}` : `✦ 发现宝物 · ${a.name}`, 'relic', obj);
    playUiSfx('equip');
    sfx('level');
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
        sfx('pickup');
      }
      refreshUI();
      saveGame();
    });
  },
  onEncounter(obj) {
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
        ui.openDiplomacyOffer(obj, canJoin, choice => {
          if (choice === 'fight') { startBattle(obj); return; }
          const halfGold = Math.round((obj.data.reward || 0) * 0.5);
          state.res.gold += halfGold;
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
            const enDip = getLang() === 'en';
            ui.toast(enDip
              ? `Diplomacy Success! ${unitName(lead.type, UNITS[lead.type].name)} ×${lead.count} joined your army (+${halfGold} Gold)!`
              : `招安成功！${UNITS[lead.type].name} x${lead.count} 归顺麾下，另获金币 +${halfGold}`, 'good');
            addChronicle(`威震敌胆：招安 ${UNITS[lead.type].name} x${lead.count}`);
          } else {
            playRichSfx('coin');
            const enDip = getLang() === 'en';
            ui.toast(enDip
              ? `Outmatched foes fled! Collected +${halfGold} abandoned Gold`
              : `弱敌望风而逃，捡取遗落金币 +${halfGold}`, 'good');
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
const _saveMetrics = { writes: 0, coalesced: 0, lastMs: 0, maxMs: 0 };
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
    localStorage.setItem(keyName, JSON.stringify(buildSavePayload()));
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
  if (state.mutators?.includes('ironman')) {
    ui.toast(en ? '☠ Ironman Mode: Manual slot loading disabled' : '☠ 铁人模式禁用手动槽位读档', 'warn');
    return false;
  }
  const data = readSave(SLOT_PREFIX + slot);
  if (!data || validateSave(data)) { ui.toast(en ? 'Save slot data is invalid or corrupted' : '槽位存档无效或已损坏', 'warn'); return false; }
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) {}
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
  if (data.diff) setDifficulty(data.diff);
  applySavedState(data.state);
  world.scenario = state.scenario || 'classic';
  world.dayLocked = state.dayLocked;
  world.build(data.world);
  world.fromSave = true;
  syncMultiHeroBindings();
  world.setHeroDisplayName(state.hero.name);
  syncWeekEventWorldTint();
  if (Object.keys(state.buildings || {}).length) world.rebuildCastleVisual(state.buildings);
  _day1DoubleHaulFired = false;
  _cachedPrimaryAction = null;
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
  state.battlesWon = s.battlesWon || 0; state.won = s.won;
  state.totalKills = s.totalKills || 0;
  state.barracksUpgraded = !!s.barracksUpgraded;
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
    Promise.resolve(resumeUtilsAudio()).then(restartActiveAudio).catch(() => {});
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
  sfx('click');
  const atlasOpts = { ...opts, camYaw: getMapCameraYaw(), getCamYaw: getMapCameraYaw };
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
  if (battle || battleScene) disposeBattleSafe();
  togglePhotoMode(false, { silent: true });
  world.setShowcaseMode(false);
  if (minimap) { minimap.dispose?.(); minimap = null; }
  const mmWrap = document.getElementById('minimap');
  mmWrap.innerHTML = '';
  const mmTip = i18nT('map.minimapTip', '全屏战略沙盘 (T) · 点击平移镜头');
  mmWrap.removeAttribute('title');
  mmWrap.setAttribute('aria-label', mmTip);
  let lastMinimapJumpTs = 0;
  minimap = new Minimap(world, mmWrap, (tx, ty) => {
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
  wmBtn.textContent = getLang() === 'en' ? 'Map T' : '沙盘 T';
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
          return makePrimaryAction({
            kind: 'continue',
            target: { x: targetX, y: targetY },
            cost: path.total,
            deficit: rawDeficit > 0.001 ? rawDeficit : null,
            enabled: true,
            targetName: info?.name || null,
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
function executePrimaryAction() {
  if (photoMode || state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || ui.isModalOpen()) return false;
  if (!world?.built || world.moving || world.enemyTurn || world.dimDoorActive) return false;
  const action = getPrimaryAction();
  if (!action || !action.enabled) return false;
  if (action.kind === 'invest') {
    openCastleModal('recruit');
    return true;
  }
  if (action.kind === 'fight' || action.kind === 'capture' || action.kind === 'loot' || action.kind === 'raid' || action.kind === 'visit') {
    if (!action.target) return false;
    world.clickTile(action.target.x, action.target.y);
    return true;
  }
  if (action.kind === 'march') {
    openAdventureSpellModal({ highlightSpell: 'haste_march' });
    return true;
  }
  if (action.kind === 'continue') {
    world.continueQueuedRoute();
    refreshUI();
    return true;
  }
  if (action.kind === 'nextHero') {
    for (let off = 1; off < state.heroes.length; off++) {
      const ni = (state.activeHeroIdx + off) % state.heroes.length;
      const nh = state.heroes[ni];
      if (!(nh?._sleeping || nh?.sleeping) && (world.playerHeroes?.[ni]?.movePoints || 0) >= 1) {
        switchHero(ni);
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
  if (isRecommendedDay1()) return;
  if (guideFlag('enter')) ui.guide('点击地块移动英雄 · 滚轮缩放 · 右键拖拽旋转视角');
}

function startNewGame(opts = null) {
  _day1DoubleHaulFired = false;
  state._day2InvestHandled = false;
  _cachedPrimaryAction = null;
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
  disposeWorldSafe();
  resetState(opts);
  world.scenario = state.scenario;
  world.mapSeed = (opts && opts.mapSeed) || null;
  world.dayLocked = state.dayLocked;
  world.build(null);
  world.fromSave = false;
  // 应用英雄职业与剧本的初始移动力加成
  const sc = SCENARIOS[state.scenario] || SCENARIOS.classic;
  const cls = opts ? HERO_CLASSES[state.heroClass] : null;
  const extraMove = (cls?.bonus?.move || 0) + (opts && sc.startMoveBonus ? sc.startMoveBonus : 0);
  if (extraMove > 0) {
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
  syncWeekEventWorldTint();
  enterMap();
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
      world.pingTile?.(guardObj.x, guardObj.y, 0xffd76b);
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
  _day1DoubleHaulFired = false;
  _cachedPrimaryAction = null;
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
  if (_importedSavePending || !world.fromSave) {
    const data = readSave(SAVE_KEY);
    if (data && !validateSave(data)) {
      disposeWorldSafe();
      if (data.diff) setDifficulty(data.diff);
      applySavedState(data.state);
      world.scenario = state.scenario || 'classic';
      world.dayLocked = state.dayLocked;
      world.build(data.world);
      world.fromSave = true;
    }
    _importedSavePending = false;
  }
  world.dayLocked = state.dayLocked;
  syncMultiHeroBindings();
  world.setHeroDisplayName(state.hero.name);
  if (Object.keys(state.buildings || {}).length) world.rebuildCastleVisual(state.buildings);
  syncWeekEventWorldTint();
  enterMap();
  if (isRecommendedDay1()) {
    const { mine, chest } = getDay1TargetObjects();
    if (mine && mine.data?.owned && !chest) _day1DoubleHaulFired = true;
  }
  ui.toast(getLang() === 'en' ? 'Save loaded — resuming your campaign!' : '存档已读取，继续你的征程', 'good');
}

function endTurn() {
  if (state.mode !== 'map' || world.moving || world.enemyTurn || state.over) return;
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
  sfx('click');
  worldFloater(enTurn
    ? `+${inc.gold}g${inc.wood ? ` +${inc.wood}W` : ''}${inc.ore ? ` +${inc.ore}O` : ''}`
    : `+${inc.gold}金${inc.wood ? ` +${inc.wood}木` : ''}${inc.ore ? ` +${inc.ore}矿` : ''}`, 'crit');
  ui.toast(enTurn
    ? `Day ${state.day}: Gold +${inc.gold} · Wood +${inc.wood} · Ore +${inc.ore}`
    : `第 ${state.day} 天：金币+${inc.gold} 木材+${inc.wood} 矿石+${inc.ore}`, 'good');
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
    world.runEnemyTurn().then(() => {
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
        // 敌方领主逼近警报：若有可见敌将闯入主城或英雄 7 格警戒范围内，闪烁赤红定位环提醒防备！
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
function importSaveJson(text) {
  const en = getLang() === 'en';
  let data;
  try { data = JSON.parse(text); } catch (e) {
    ui.toast(en ? 'Import failed: invalid JSON save file' : '导入失败：不是合法的 JSON 存档', 'warn');
    return false;
  }
  const bad = validateSave(data);
  if (bad) {
    let enReason = 'malformed save structure';
    if (bad.includes('state.hero')) enReason = 'invalid hero or army data';
    else if (bad.includes('state.res') || bad.includes('state.mines') || bad.includes('state.day')) enReason = 'invalid economy or day data';
    else if (bad.includes('world.types')) enReason = 'invalid world map dimensions';
    else if (bad.includes('world.')) enReason = 'corrupted world map data';
    else if (bad.includes('缺少')) enReason = 'missing required save fields';
    ui.toast(en ? `Import failed: ${enReason}` : `导入失败：${bad}`, 'warn');
    return false;
  }
  if (!safeWriteStorage(SAVE_KEY, text)) {
    ui.toast(en ? '⚠ Storage full or restricted — save file could not be persisted' : '⚠ 浏览器存储空间不足或权限受限，无法写入导入存档', 'warn');
    return false;
  }
  _importedSavePending = true;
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
    slots: state.mode === 'map' ? listSaveSlots() : [],
    getSlots: () => (state.mode === 'map' ? listSaveSlots() : []),
    onUiScale: sc => applyUiScale(sc),
    onColorblind: on => applyColorblind(on, { rerenderModal: false }),
    onMute: m => {
      state.muted = m;
      setMuted(m);
      safeWriteStorage('homm_mute', m ? '1' : '0');
      ui.updateMuteButton(m);
      if (m) { stopBgm(); stopMapAmbience(); stopCastleMusic(); stopBattleMusic(); }
      else if (state.mode === 'map') { startBgm(); startMapAmbience(); }
      else if (state.mode === 'town') { startCastleMusic(); }
      else if (state.mode === 'battle' && battle) { startBattleMusic(!!battle.isBoss || !!battle.isSiege); }
    },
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
      if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish) {
        ui.toast(en ? 'Saving is only available on the World Map' : '仅可在大地图模式下保存', 'warn');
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
  });
}

function maybeSpawnEnemy() {
  const castle = [...world.objects.values()].find(o => o.kind === 'enemyCastle');
  if (!castle || state.day % DIFF.enemyReinforceInterval !== 0 || world.enemyHeroes.length >= DIFF.enemyMaxHeroes) return;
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
      return;
    }
  }
}

function startArenaRun(classId = 'paladin', opts = null) {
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
  const el = document.getElementById('scene-fade');
  if (!el) return;
  el.classList.add('flash');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.remove('flash')));
}

let preBattleSnapshot = null;

function startBattle(encounterObj) {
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
  sfx('hit');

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

// 升级后弹出技能选择（可连续多点）
function offerSkillChoices() {
  const h = state.hero;
  if (h.skillPoints <= 0) return;
  ui.openSkillChoice(h, key => {
    if (!key) return;
    const en = getLang() === 'en';
    h.skillPoints--;
    if (key === '__atk') {
      h.atk += 1;
      ui.toast(en ? '★ Mythic Ascension [Warlord Temper]: Permanent ATK +1!' : '★ 神话进阶【战神淬炼】：永久攻击力 +1！', 'good');
    } else if (key === '__def') {
      h.def += 1;
      ui.toast(en ? '★ Mythic Ascension [Aegis Bastion]: Permanent DEF +1!' : '★ 神话进阶【圣盾铁壁】：永久防御力 +1！', 'good');
    } else if (key === '__mp') {
      h.mpMax += 4; h.mp += 4;
      ui.toast(en ? '★ Mythic Ascension [Astral Wellspring]: Permanent Max MP +4!' : '★ 神话进阶【星泉启迪】：永久魔力上限 +4！', 'good');
    } else if (SKILLS[key]) {
      h.skills[key] = Math.min(SKILLS[key].max || 3, (h.skills[key] || 0) + 1);
      // 立即生效类技能
      if (key === 'logistics') {
        world.hero.moveMax += 2; world.hero.movePoints += 2;
        if (h.skills[key] >= 2) {
          world.forestCost = 1.3;
          ui.toast(en ? '★ Master Perk [Gale Scout] Unlocked: Forest march cost reduced to 1.3!' : '★ 解锁宗师特效【疾风斥候】：森林移动消耗降至 1.3！', 'good');
        }
      }
      if (key === 'wisdom') {
        h.mpMax += 4; h.mp += 4;
        if (h.skills[key] >= 3) {
          for (const sp of ['frost', 'blind']) if (!state.unlockedSpells.includes(sp)) state.unlockedSpells.push(sp);
          ui.toast(en ? '★ Master Perk [Sage Wellspring] Unlocked: All Tier-2 spells learned!' : '★ 解锁宗师特效【贤者之源】：自动领悟全部 2 阶强力法术！', 'good');
        }
      }
      ui.toast(en
        ? `Learned [${skillName(key, SKILLS[key].name)}] Lv.${h.skills[key]}`
        : `习得【${SKILLS[key].name}】${h.skills[key]} 级`, 'good');
    }
    if (h.skillPoints <= 0) h._lastLevelGain = null;
    sfx('level');
    refreshUI();
    saveGame();
    offerSkillChoices(); // 还有技能点继续选
  });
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
      state.over = true;
      state.mode = 'map';
      syncMapSceneShadowPause();
      cameraFree = false;
      armEndTurnKeyGuard(420);
      ui.setMode('map');
      setCameraMap(true);
      const isIronman = !!state.mutators?.includes('ironman');
      if (isIronman) {
        try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
      }
      const enRet = getLang() === 'en';
      const ironNote = isIronman
        ? `<br><small style="color:#fca5a5">${enRet ? '☠ Ironman Permadeath — run save erased; start a fresh campaign' : '☠ 铁人硬核模式：败亡已清除本局存档，请开启全新征程'}</small>`
        : '';
      ui.showEnd(false,
        enRet
          ? `Retreat failed — your army has fallen…<br>Survived ${state.day} Days · ${state.battlesWon} Victories · Hero Lv.${h.level}${ironNote}`
          : `撤退失败，军队全军覆没…<br>坚持 ${state.day} 天 · 获胜 ${state.battlesWon} 场 · 英雄 Lv.${h.level}${ironNote}`,
        () => location.reload(), null, null,
        { rounds: report?.rounds || 1, xpGain: 0, kills, flawless: false });
      return;
    }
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
        const owned = new Set(h.artifacts || []);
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
      const owned = new Set(h.artifacts || []);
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
      saveGame();
      addChronicle('斩杀暗黑巨龙，统御奇幻大陆！');
      playUiSfx('royal_victory');
      state.won = true;
      state.mode = 'map';
      syncMapSceneShadowPause();
      ui.setMode('map');
      if (!state.muted) startBgm();
      setCameraMap();
      refreshUI();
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
      saveRecord('win', campScore, vRankZh);
      recordVictory({ day: state.day, diff: diffKey, scenario: state.scenario });
      let chDefSaved = null;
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
        chDefSaved = CAMPAIGN_CHAPTERS.find(x => x.chapter === state.campaignChapter) || null;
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
        return enCg
          ? `<div style="font-size:15px;color:#fde047;font-weight:700;margin-bottom:6px">🏆 Hall of Heroes Score ${campScore} · ${vRank}</div>` +
            `Cleared in <b>${state.day}</b> Days · <b>${state.battlesWon}</b> Victories · <b>${state.totalKills}</b> Kills<br>` +
            `Hero Lv.${h.level} (ATK ${h.atk} DEF ${h.def}) · Surviving Troops ${armyLeft}<br>` +
            `<span class="cg-skills">${skillText}</span>${bestText}${honorHtml}${campBanner}`
          : `<div style="font-size:15px;color:#fde047;font-weight:700;margin-bottom:6px">🏆 英雄殿堂评分 ${campScore} 分 · ${vRank}</div>` +
            `用时 <b>${state.day}</b> 天 · 获胜 <b>${state.battlesWon}</b> 场 · 累计击杀 <b>${state.totalKills}</b><br>` +
            `英雄 Lv.${h.level}（攻${h.atk} 防${h.def}） · 剩余兵力 ${armyLeft}<br>` +
            `<span class="cg-skills">${skillText}</span>${bestText}${honorHtml}${campBanner}`;
      };
      const nextChDef = (state.campaignChapter && state.campaignChapter < 3)
        ? CAMPAIGN_CHAPTERS.find(x => x.chapter === state.campaignChapter + 1) : null;
      ui.showVictoryCG(
        buildCgStatsHtml,
        () => location.reload(),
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
        { rounds: report?.rounds || 1, xpGain, kills, flawless: startPlayerTotal > 0 && endTotal >= startPlayerTotal });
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
    if (!mineGuardCleared && guideFlag('firstWin')) {
      ui.guide(enWin
        ? 'Press C to build & recruit in Castle · Flag mines & landmarks · Visit 3 Obelisks to uncover the Grail!'
        : '按 C 打开城堡建城招兵 · 占领矿场与奇观 · 集齐 3 座方尖碑寻获圣杯！');
    }
    state.mode = 'map';
    syncMapSceneShadowPause();
    armEndTurnKeyGuard(420);
    ui.setMode('map');
    if (!state.muted) { startBgm(); startMapAmbience(); }
    setCameraMap();
    refreshUI();
    saveGame();
    offerSkillChoices();
  } else {
    const enLose = getLang() === 'en';
    playUiSfx('defeat');
    state.over = true;
    saveRecord('lose');
    state.mode = 'map';
    syncMapSceneShadowPause();
    armEndTurnKeyGuard(420);
    ui.setMode('map');
    setCameraMap();
    const isIronman = !!state.mutators?.includes('ironman');
    if (isIronman) {
      try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
    }
    const canRetry = !isIronman && preBattleSnapshot && preBattleSnapshot.encounterObj === encounterObj;
    const retryNote = canRetry
      ? `<br><small style="color:#93c5fd">${enLose ? '✦ Click [Retry Battle] below to restore your pre-battle army and fight again!' : '✦ 可点击下方「重新挑战本场战斗」恢复战前兵力再战一局！'}</small>`
      : (isIronman ? `<br><small style="color:#fca5a5">${enLose ? '☠ Ironman Permadeath — run save erased; start a fresh campaign' : '☠ 铁人硬核模式：败亡已清除本局存档，请开启全新征程'}</small>` : '');
    ui.showEnd(false,
      enLose
        ? `Your army has fallen in battle…<br>Survived ${state.day} Days · ${state.battlesWon} Victories · ${state.totalKills} Kills · Hero Lv.${h.level}${retryNote}`
        : `你的军队全军覆没…<br>坚持 ${state.day} 天 · 获胜 ${state.battlesWon} 场 · 累计击杀 ${state.totalKills} · 英雄 Lv.${h.level}${retryNote}`,
      () => location.reload(), null,
      canRetry ? () => {
        state.over = false;
        state.hero.army = preBattleSnapshot.army.map(a => ({ ...a }));
        state.hero.mp = preBattleSnapshot.mp;
        refreshUI();
        startBattle(preBattleSnapshot.encounterObj);
      } : null,
      { rounds: report?.rounds || 1, xpGain: 0, kills, flawless: false });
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
  ui.syncStartProgressTooltips?.();
  syncContinueSaveButton();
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
  const paSig = [
    lang, state.mode, state.over ? 1 : 0, state.arena?.active ? 1 : 0, state.skirmish ? 1 : 0,
    state.campaignChapter || '', state.scenario, state.day, getDifficultyKey(),
    world?.mapSeed || '', state.mutators?.length || 0, state.hero?.classId || '',
    state.activeHeroIdx, world?.hero?.x ?? -1, world?.hero?.y ?? -1,
    Math.floor((world?.hero?.movePoints ?? 0) * 10),
    Math.floor((state.hero?.mp ?? 0) * 10),
    Math.floor((state.hero?.mpMax ?? 0) * 10),
    state.hero?.level || 1,
    state.hero?._hasteDay || 0,
    state.hero?._sleeping ? 1 : 0,
    paQg ? `${paQg.x},${paQg.y},${paQg.targetX ?? paQg.x},${paQg.targetY ?? paQg.y}` : '',
    world?._worldStateRev || 0,
    world?.objects?.size || 0,
    world?.moving ? 1 : 0,
    world?.enemyTurn ? 1 : 0,
    world?.dimDoorActive ? 1 : 0,
    ui.isModalOpen?.() ? 1 : 0,
    paHeroesSig,
    state.mines?.gold || 0, state.mines?.sawmill || 0, state.mines?.ore || 0,
    state.res?.gold || 0, state.res?.wood || 0, state.res?.ore || 0,
    state.landmarksVisited || 0,
    state.barracksUpgraded ? 1 : 0, state._day2InvestHandled ? 1 : 0,
    state.capturedCastles || 0, bldSig,
  ].join('|');
  if (force || paSig !== _lastPrimaryActionSig) {
    _lastPrimaryActionSig = paSig;
    if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish || ui.isModalOpen?.() || !world?.built || !world?.hero) {
      if (state.mode !== 'map' || state.over || state.arena?.active || state.skirmish) _cachedPrimaryAction = null;
      ui.updatePrimaryAction?.(null);
    } else if (world.moving || world.enemyTurn || world.dimDoorActive) {
      ui.updatePrimaryAction?.(_cachedPrimaryAction ? { ..._cachedPrimaryAction, enabled: false } : null);
    } else {
      const nextPa = getPrimaryAction();
      _cachedPrimaryAction = nextPa;
      ui.updatePrimaryAction?.(nextPa);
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
  const topbarSig = `${lang}|${state.mode}|${state.day}|${state.res?.gold}|${state.res?.wood}|${state.res?.ore}|${state.mines?.sawmill}|${state.mines?.ore}|${state.mines?.gold}|${state.capturedCastles}|${state.weekEvent?.id || ''}|${state.barracksUpgraded ? 1 : 0}|${garCount}|${bldSig}|${hGoldSig}|${paTopActive}`;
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
  const heroSig = `${lang}|${state.activeHeroIdx}|${h?.id}|${h?.name}|${h?.level}|${h?.xp}|${h?.atk}|${h?.def}|${h?.mp}|${h?.mpMax}|${h?.skillPoints}|${mpCur10}|${mpMax10}|${h?.artifacts?.length || 0}|${armySig}|${h?.formation || ''}|${h?._sleeping ? 1 : 0}`;
  if (force || heroSig !== _lastHeroBarSig) {
    _lastHeroBarSig = heroSig;
    ui.updateHeroBar(state.hero);
  } else {
    _refreshUiStats.heroBarSkips++;
  }

  const questSig = `${lang}|${state.scenario}|${state.day}|${state.barracksUpgraded ? 1 : 0}|${state.obelisksVisited}|${state.grailFound ? 1 : 0}|${bldObj.grail_shrine ? 1 : 0}|${state.capturedCastles}|${world?._worldStateRev || 0}|${world?.objects?.size || 0}|${world?.enemyHeroes?.length || 0}`;
  if (force || questSig !== _lastQuestSig) {
    _lastQuestSig = questSig;
    ui.updateQuestTracker(state, world);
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
  if (repBtn) repBtn.classList.toggle('hidden', !(state.battleHistory && state.battleHistory.length > 0));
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
let downPos = null;
let lastMoveTs = 0;
let longPressTimer = null;   // 长按书签定时器
let longPressFired = false;  // 长按是否已触发（避免 pointerup 再执行点击移动）
let activePointerId = null;  // 只跟踪主指针，第二根手指（捏合/旋转）不参与点击/长按判定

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
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  longPressFired = false;
  downPos = null;
  activePointerId = null;
  _townDragActive = false;
  _townDragMoved = false;
  _townTouchMode = null;
  _townTouchDragged = false;
  _townPinchDist = 0;
  renderer.domElement.style.cursor = 'default';
  if (state.mode === 'town') clearTownHoverState();
}

renderer.domElement.addEventListener('pointerdown', e => {
  // 关键：无条件先清掉上一个未完成的长按定时器，否则多指按下会泄漏定时器，
  // 捏合缩放时凭空生成书签。
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  // 第二根手指按下：进入多指手势，整段交互都不算点击
  if (activePointerId !== null && activePointerId !== e.pointerId) {
    downPos = null;
    longPressFired = false;
    _townDragActive = false;
    if (state.mode === 'town') clearTownHoverState();
    return;
  }
  if (e.isPrimary === false) { downPos = null; return; }
  activePointerId = e.pointerId;
  downPos = { x: e.clientX, y: e.clientY, b: e.button, touch: e.pointerType === 'touch' };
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
    longPressFired = false;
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
      longPressTimer = setTimeout(() => {
        longPressTimer = null;
        if (world && world.built && !world.moving && !world.enemyTurn && !state.over) {
          longPressFired = true;
          world.toggleBookmark(bt.x, bt.y);
        }
      }, 500);
    }
  }
});
renderer.domElement.addEventListener('pointerup', e => {
  // 非主指针抬起（捏合的第二根手指）：只清理定时器，不改 longPressFired、不判定点击。
  // 旧实现在这里把 longPressFired 清成 false，导致主指针那次抬手被误判为普通点击。
  if (activePointerId !== null && e.pointerId !== activePointerId) {
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    return;
  }
  activePointerId = null;
  // 取消长按定时器；若长按已触发书签则跳过点击移动
  if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
  const wasLongPress = longPressFired;
  longPressFired = false;
  const wasTownDragged = _townDragMoved || _townTouchDragged;
  const isTouchPtr = e.pointerType === 'touch' || !!downPos?.touch;
  _townDragActive = false;
  _townDragMoved = false;
  _townTouchDragged = false;
  if (isTouchPtr && state.mode === 'town') clearTownHoverState();
  if (wasLongPress) { downPos = null; return; }
  if (!downPos) return;
  const btnCode = downPos.b;
  const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
  downPos = null;
  if (state.mode === 'town' && (wasTownDragged || moved > (isTouchPtr ? 10 : 5))) {
    _townPointerUpClickTs = performance.now();
    _lastTownPointerWasTouch = isTouchPtr;
    _lastTownTouchUpX = e.clientX;
    _lastTownTouchUpY = e.clientY;
    renderer.domElement.style.cursor = 'default';
    return; // 拖拽旋转/双指捏合主城镜头后抑制误点建筑及后续延迟 synthetic click
  }
  if (moved > (IS_MOBILE || isTouchPtr ? 14 : 6)) return; // 拖拽视角不算点击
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
        const myP = armyPower(state.hero?.army || []);
        const foeP = hitObj.data?.stacks ? armyPower(hitObj.data.stacks) : 0;
        const canEngageNow = (hitObj.kind === 'monster' || hitObj.kind === 'enemyHero' || hitObj.kind === 'enemyCastle') && world.adjacentTo(hitObj);
        ui.openMapObjectInspect(hitObj, state, myP, foeP, {
          isAdjacent: canEngageNow,
          onEngage: canEngageNow ? () => startBattle(hitObj) : null,
          onEnterCastle: hitObj.kind === 'castle' ? () => openCastleModal() : null,
          growthPreview: getMonsterGrowthPreview(hitObj),
        });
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
  if (state.mode === 'map' && !world.moving && !world.enemyTurn && !state.over) {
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
  } else if (state.mode === 'battle' && battle) {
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
        const ambushWarn = hp && hp.ambush
          ? `<div class="tt-warn tt-ambush">${i18nT('map.ambushWarn', '⚔ 埋伏预警：路线途经【{name}】警戒圈，将被拦截开战！').replace('{name}', hp.ambush)}</div>`
          : '';
        if (obj) {
          const html = buildMapHoverHtml(obj);
          if (html) ui.showTooltip(clientX, clientY, html + eta + ambushWarn);
          else if (ambushWarn) ui.showTooltip(clientX, clientY, ambushWarn + eta);
          else ui.hideTooltip();
        } else if (hp && hp.ambush) {
          const warnTitle = `<b style="color:#fca5a5">${i18nT('map.ambushTitle', '⚠ 警戒行军路线')}</b>`;
          ui.showTooltip(clientX, clientY, warnTitle + ambushWarn + eta);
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
      _raycastThrottleStats.touchSkips = (_raycastThrottleStats.touchSkips || 0) + 1;
      return;
    }
    if (_townDragActive && townScene && townScene.active) {
      const totalMoved = downPos ? Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) : 0;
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
  // 长按过程中移动超过 5px 则取消书签触发
  if (longPressTimer && downPos) {
    if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) {
      clearTimeout(longPressTimer);
      longPressTimer = null;
    }
  }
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
window.addEventListener('pointerup', () => {
  _controlsDragging = false;
  if (_townDragActive) {
    _townDragActive = false;
    _townDragMoved = false;
    downPos = null;
    activePointerId = null;
    renderer.domElement.style.cursor = 'default';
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
          ui._modalOnEsc = null;
          fn();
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
        ui._modalOnEsc = null;
        fn();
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
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'Home' || e.code === 'End') {
        const tablist = actEl?.closest?.('#modal-box [role="tablist"]')
          || document.querySelector('#modal-box [role="tablist"]');
        if (tablist) {
          const tabs = [...tablist.querySelectorAll('[role="tab"]:not([disabled]):not(.disabled):not([aria-disabled="true"])')];
          if (tabs.length >= 2) {
            const isTabFocused = !!(actEl && tablist.contains(actEl) && actEl.getAttribute('role') === 'tab');
            if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') || isTabFocused) {
              const curIdx = Math.max(0, tabs.findIndex(t =>
                t.getAttribute('aria-selected') === 'true' || t.classList.contains('active') || t === actEl
              ));
              let nextIdx = curIdx;
              if (e.code === 'ArrowRight') nextIdx = (curIdx + 1) % tabs.length;
              else if (e.code === 'ArrowLeft') nextIdx = (curIdx - 1 + tabs.length) % tabs.length;
              else if (e.code === 'Home') nextIdx = 0;
              else if (e.code === 'End') nextIdx = tabs.length - 1;
              e.preventDefault();
              if (tablist.dataset.kbdMode === 'focus') {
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
      }
      const inModalBtn = tag === 'BUTTON' && !!actEl?.closest('#modal-box');
      const focusedCard = actEl?.closest?.('#modal-box .choice-card:not(.disabled), #modal-box [data-arena-pick], #modal-box .camp-decree-card, #modal-box [role="tab"]:not([disabled]), #modal-box [role="button"]:not([disabled])');
      const triggerEl = el => {
        if (!el) return;
        if (typeof el.click === 'function') el.click();
        else el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
      };
      if (e.code === 'Enter') {
        if (focusedCard && !inModalBtn) {
          e.preventDefault();
          armEndTurnKeyGuard(420);
          triggerEl(focusedCard);
        } else if (!inModalBtn) {
          const prim = document.querySelector('#modal-box #btn-camp-launch, #modal-box #btn-skirmish-go, #modal-box #seer-claim, #modal-box #seer-accept, #modal-box .modal-btns .btn-primary:not([disabled]), #modal-box #btn-close-modal:not([disabled])');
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
window.addEventListener('resize', () => {
  const w = Math.max(1, window.innerWidth);
  const h = Math.max(1, window.innerHeight);
  if (w === _lastResizeW && h === _lastResizeH) return;
  _lastResizeW = w;
  _lastResizeH = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  if (composer) {
    composer.setPixelRatio?.(renderer.getPixelRatio());
    composer.setSize(w, h);
    bloomPass?.setSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)));
  }
  if (townScene) townScene.onResize(w, h);
  requestAnimationFrame(() => ui?._syncBattlebarClearance?.());
});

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

  if (SMOKE && bootDone) {
    const d = document.getElementById('smoke');
    if (d && !d.textContent && ++smokeFrames >= 45) d.textContent = 'OK';
  }
  // 首帧与首个 3D 世界帧冷启动 TTF 遥测
  if (!loop.firstFrameDone) {
    loop.firstFrameDone = true;
    _bootMetrics.firstFrameAt = performance.now();
    _bootMetrics.firstFrameMs = +(_bootMetrics.firstFrameAt - _bootMetrics.startedAt).toFixed(1);
    const l = document.getElementById('loading');
    if (l) { l.classList.add('fade'); setTimeout(() => l.remove(), 700); }
  }
  if (!loop.firstWorldFrameDone && world.built && didRender) {
    loop.firstWorldFrameDone = true;
    _bootMetrics.firstWorldFrameAt = performance.now();
    _bootMetrics.firstWorldFrameMs = +(_bootMetrics.firstWorldFrameAt - _bootMetrics.startedAt).toFixed(1);
  }
}
loop();

// ---------- 调试句柄 ----------
window.__game = { state, world, ui, getBattle: () => battle, getMinimap: () => minimap, getTownScene: () => townScene,
  getPerfStats, getEngineHealth, getPerfReport, getTextureCacheStats, getWorldTimeOfDay, resolveTownScenarioKey, benchmarkScene, togglePerfHud, setPerfHud: (on) => togglePerfHud(!!on), isPerfHudVisible: () => _perfHudVisible,
  setQuality: setQualityMode, getBattleLoadMetrics, closeTownScreen, switchTownHero, isContextLost: () => _webglContextLost,
  startBattle, startArenaRun, startSkirmishBattle, endTurn, saveGame, readSave, maybeSpawnEnemy,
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
  setHeroSleeping, toggleHeroSleep, cycleHeroSmartTab, switchHero, openWorldMapModal, openKingdomModal, openCastleModal, openAdventureSpellModal, offerSkillChoices,
  simulateAutoDrsStep: (frameMs, nowMs, opts = { bypassSoftwareGpu: true }) => {
    if (Number.isFinite(frameMs) && frameMs > 0) frameMonitor.push(frameMs);
    maybeStepAdaptiveQuality(Number.isFinite(nowMs) ? nowMs : performance.now(), opts);
    return { tier: _effectiveTier, autoLevel: _autoLevel, drsStep: _drsStep, drsScale: DRS_LADDER[clamp(_drsStep, 0, DRS_LADDER.length - 1)], bloomEnabled, perfLow: document.body.classList.contains('perf-low') };
  },
  cancelBattleSpellTargeting, armEndTurnKeyGuard, getEndTurnKeyGuardUntil: () => _endTurnKeyGuardUntil,
  getGpuMemory: () => ({ ...renderer.info.memory }),
  getCamTarget: () => controls.target, getCamPos: () => camera.position, triggerBattleCameraPunch,
  // 联调/回归用
  validateSave, applyArtifactEffect, revertArtifact, grantHeroXp, handleLandmark, buildMapHoverHtml, refreshUI, loadRecords, bestRecord,
  saveToSlot: (slot) => saveGame(SLOT_PREFIX + slot), loadFromSlot, listSaveSlots, exportSaveJson, importSaveJson,
  returnToTitleScreen, startNewGame, continueGame, enterMap,
  getPrimaryAction, executePrimaryAction, isRecommendedDay1, isRecommendedFirstRun, startRecommendedGame, getMonsterGrowthPreview,
  isBootDone: () => bootDone, whenBootReady: () => bootPromise };

// ---------- 启动：预加载 glTF → 构建世界 ----------
controls.enabled = false;

async function boot() {
  const tip = document.querySelector('#loading .load-tip');
  const fill = document.querySelector('#loading .load-fill');
  try {
    // 分阶段加载：先加载启动必需的核心资产（玩家英雄+城堡+初始兵种+矿场），
    // 进入游戏后后台加载剩余资产（野怪+敌方+精锐兵种），大幅缩短首屏等待。
    const bootAssets = getBootAssets();
    const res = await preloadGroup(bootAssets, (ratio, label) => {
      if (tip) tip.textContent = label || '加载资源…';
      if (fill) {
        fill.style.animation = 'none';
        fill.style.marginLeft = '0';
        fill.style.width = `${Math.max(8, Math.round(ratio * 100))}%`;
      }
    });
    if (tip) tip.textContent = res.total ? `模型 ${res.ok}/${res.total}` : '程序化模型就绪';
  } catch (e) {
    console.warn('[boot] 资源预加载异常，使用原语回退', e);
    if (tip) tip.textContent = '使用程序化模型';
  }
  const rawBootSave = SMOKE ? null : readSave();
  const bootSave = (rawBootSave && !validateSave(rawBootSave)) ? rawBootSave : null;
  if (rawBootSave && !bootSave) {
    console.warn('[boot] 检测到损坏的自动存档结构，已安全回退为全新世界');
  }
  // 【难度恢复】saveGame 把 diff 写在存档顶层，而 applySavedState 读的是 s.diff（state 内层，
  // 恒 undefined）。必须在 applySavedState / world.build 之前把难度设回去，否则读档后
  // 整局都跑在 normal 数值上，且世界会按 normal 烘焙。无 diff 的旧存档回落 normal。
  if (bootSave) setDifficulty(bootSave.diff || (bootSave.state && bootSave.state.diff) || 'normal');

  // 建世界互斥：boot 是异步的，理论上世界可能已被 startNewGame 建好，重复 build 会造成
  // 对象翻倍（实测 79 vs 基线 42）。
  if (!world.built) {
    if (bootSave) {
      try {
        applySavedState(bootSave.state);
        world.scenario = state.scenario || 'classic';
        world.build(bootSave.world);
        syncMultiHeroBindings();
        syncWeekEventWorldTint();
        if (Object.keys(state.buildings || {}).length) world.rebuildCastleVisual(state.buildings);
        world.fromSave = true;
      } catch (e) {
        console.warn('[boot] 存档恢复失败，安全回退全新世界', e);
        disposeWorldSafe();
        resetState(null);
        world.build(null);
        syncMultiHeroBindings();
        world.fromSave = false;
      }
    } else {
      world.build(null);
      syncMultiHeroBindings();
      world.fromSave = false;
    }
  }
  if (bootSave && state.mode === 'start') {
    syncContinueSaveButton(bootSave);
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
  bootDone = true;
  setStartButtonsEnabled(true);
  scheduleIdlePrewarm();
  const kickBgAssets = () => {
    // 后台流式预加载限制并发为 4，消除 12 个 GLB 同时反序列化造成的主线程顿挫与弱网超时
    Promise.resolve().then(() => preloadGroup(getBackgroundAssets(), undefined, { concurrency: 4 })).then((bgRes) => {
      const ok = bgRes?.ok || 0;
      const total = bgRes?.total || 0;
      _bootMetrics.bgAssetsDone = true;
      _bootMetrics.bgAssetsOk = ok;
      _bootMetrics.bgAssetsTotal = total;
      _bootMetrics.bgAssetsFailed = Math.max(0, total - ok);
      if (ok > 0 && world && world.built && state.mode !== 'battle') {
        try { world.refreshObjectMeshes(); } catch (e) { console.warn('[boot] 刷新对象模型异常', e); }
      }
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
  // 即使 boot 出错也要放开按钮，否则开始界面彻底卡死
  bootDone = true;
  setStartButtonsEnabled(true);
});
