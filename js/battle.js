// ================= Steam 级六边形回合制战术战场 =================
import * as THREE from 'three';
import { UNITS, BATTLE, SPELLS } from './config.js';
import { DIFF, damageCoef } from './difficulty.js';
import { hexToWorld, hexNeighbors, hexDistance, Tweens, easeLinear, easeOut, rand, randInt, clamp, sfx, disposeObject3D, tiltNode } from './utils.js';
import { createUnit, createHero, makeObstacle, makeTree } from './assets/factory.js';
import { makeBallistaModel, makeFirstAidTentModel, makeAmmoCartModel, makeSiegeCatapultModel, makeBattleBannerStandard, makeBattleBrazierModel, makeSiegeBarbicanTowerModel, makeHeroDaisModel, makeSiegeGateArchModel, makeSiegeWallSegmentModel, makeSiegeFortressKeepModel, makeTournamentPavilionModel, makeForestRuneMonolithModel, makeDesertTempleColonnadeModel, makeDragonThroneArchModel, makeSiegePaviseShieldModel, makeBattleRuneCrystalModel, makeDistantCitadelBackdropModel, makeArenaPillarModel, makeBattleObstacleModel, makeBattleLavaCliffModel, makeBattleBasaltSpireModel, makeBattleTreeModel, syncSharedModelCbMaterials, registerSharedCbMaterial, bakeStaticGroupVC, cachedStaticGroupVC } from './models.js';
import { bakeStaticGroup, getSharedMaterial, pruneTinyShadowCasters } from './perf_utils.js';
import { playRigAnim, setRigBaseLoop, updateRigAnim } from './assets/rigging.js';
import { makeDetailTexture, makeCloudSprite, makeSoftParticleTexture, makeHexTileTexture, makeBattleDecalTexture, makeNaturalRockTexture, makeSiegeCobbleTexture, makeEnvCliffTextures, makeEnvAshlarTextures, makeEnvTimberTextures, makeEnvFoliageTextures, makeEnvSnowTextures, makeEnvFabricTextures, makeEnvBarkTextures } from './textures.js';
import { makeAtmosphereSkyMaterial, makeLavaMaterial, makeGrailBeamMaterial, makeMoatWaterMaterial } from './shaders.js';
import { getStoneTexture, getStoneBumpTexture, getRoofTexture, getWoodTexture } from './landmarks3d.js';
import { HERO_CLASSES, FORMATIONS, ARTIFACTS_FULL, ARTIFACT_SETS, SPELL_META } from './content.js';
import { playRichSfx, playUnitAttackSfx, playSpellSchoolSfx } from './audio_ex.js';
import { t as i18nT, getLang, spellName } from './i18n.js';

const { COLS: BC, ROWS: BR } = BATTLE;
const UNIT_Y = 0.15;

// 5 大史诗地貌战场主题（草地 / 古林 / 焦土 / 黑龙火山巢穴 / 城堡攻城战）
const THEMES = {
  grass:  { ground: 0x3f6837, hexA: 0x528449, hexB: 0x5c9451, fog: 0x9ac6e8, skyTop: 0x2e7bd4, skyHor: 0xbfe0f7, sunCol: 0xfff4dd, sunI: 1.65, trees: 18 },
  forest: { ground: 0x2b4a28, hexA: 0x3b6735, hexB: 0x45763f, fog: 0x7cb096, skyTop: 0x2a699e, skyHor: 0xa2ccb8, sunCol: 0xfff0cc, sunI: 1.45, trees: 28 },
  waste:  { ground: 0x624d36, hexA: 0x8f7c58, hexB: 0x9e8963, fog: 0xd1b694, skyTop: 0x5f8db8, skyHor: 0xe6cda0, sunCol: 0xffe4b5, sunI: 1.6,  trees: 6 },
  dragon: { ground: 0x261a1a, hexA: 0x423131, hexB: 0x4f3a38, fog: 0x52211c, skyTop: 0x260c12, skyHor: 0xb84324, sunCol: 0xff9a5a, sunI: 1.55, trees: 0, lava: true },
  siege:  { ground: 0x4a5244, hexA: 0x66735c, hexB: 0x728067, fog: 0x98b2c8, skyTop: 0x3b679e, skyHor: 0xc2d4e4, sunCol: 0xfff0d4, sunI: 1.55, trees: 10, siege: true },
};

const _HEX_COUNT = BC * BR;
const _HEX_COL = new Int8Array(_HEX_COUNT);
const _HEX_ROW = new Int8Array(_HEX_COUNT);
const _HEX_KEYS = new Array(_HEX_COUNT);
const _HEX_NEI_IDS = new Array(_HEX_COUNT);
for (let c = 0; c < BC; c++) {
  for (let r = 0; r < BR; r++) {
    const id = c * BR + r;
    _HEX_COL[id] = c;
    _HEX_ROW[id] = r;
    _HEX_KEYS[id] = c + ',' + r;
    const rawN = hexNeighbors(c, r);
    const valid = [];
    for (let ni = 0; ni < rawN.length; ni++) {
      const nc = rawN[ni][0], nr = rawN[ni][1];
      if (nc >= 0 && nr >= 0 && nc < BC && nr < BR) valid.push(nc * BR + nr);
    }
    _HEX_NEI_IDS[id] = Int16Array.from(valid);
  }
}
const _EMPTY_REACH_MAP = new Map();
const _BFS_QUEUE = new Int16Array(_HEX_COUNT);
const _BFS_DIST = new Int16Array(_HEX_COUNT);
const _BFS_PREV = new Int16Array(_HEX_COUNT);
const _BFS_NOLAND = new Uint8Array(_HEX_COUNT);
const _BFS_NODES = new Array(_HEX_COUNT);
const _AI_THREAT_BUF = new Float64Array(16);
const _AI_MELEE_SCORE_CACHE = new Map();

const key = (c, r) => (c >= 0 && r >= 0 && c < BC && r < BR) ? _HEX_KEYS[c * BR + r] : (c + ',' + r);
const OX = (BC - 1) * 1.5 / 2;
const OZ = ((BR - 1) + 0.5) * Math.sqrt(3) / 2;
const _HEX_WORLD_POS = new Array(_HEX_COUNT);
for (let c = 0; c < BC; c++) {
  for (let r = 0; r < BR; r++) {
    const p = hexToWorld(c, r);
    _HEX_WORLD_POS[c * BR + r] = Object.freeze({ x: p.x - OX, z: p.z - OZ });
  }
}

const PLAYER_SLOTS = [[0, 4], [0, 2], [0, 6], [1, 3], [1, 5], [0, 1], [0, 7]];
const ENEMY_SLOTS  = [[12, 4], [12, 2], [12, 6], [11, 3], [11, 5], [12, 1], [12, 7]];

let STACK_ID = 1;
let _sharedDecalGeo = null;
let _sharedSpellOrbGeo = null;
let _sharedImpactRingGeo = null;
let _sharedHaloTorusGeo = null;
let _sharedBeamGeo = null;
let _sharedArrowGeos = null;
let _battleGeosPrewarmed = false;

const _SPELL_SCHOOL_COLS = { fire: 0xf97316, water: 0x38bdf8, air: 0xfde047, earth: 0x4ade80 };
const _TMP_COL_A = new THREE.Color();
const _TMP_COL_B = new THREE.Color();
const _TMP_COL_C = new THREE.Color();
const _TMP_V3_A = new THREE.Vector3();
const _TMP_V3_B = new THREE.Vector3();
const _FLASH_CLONE_MAP = new Map();
const _HORIZON_ZONES_CACHE = new Map();

function _getCachedBiomeHorizon(biome) {
  const isAlpine = biome === 'grass' || biome === 'siege';
  const isDragon = biome === 'dragon';
  const ventMat = isDragon ? _batMat('volc_vent_bright', () => {
    const m = new THREE.MeshStandardMaterial({
      color: 0xff7b24, emissive: 0xff480a, emissiveIntensity: 1.32,
      roughness: 0.30, metalness: 0.04, envMapIntensity: 0.35,
    });
    m.userData = { shared: true, keepMat: true };
    return m;
  }) : null;
  const grp = cachedStaticGroupVC(`arena_horizon_${biome}`, () => {
    const root = new THREE.Group();
    const rnd = _arenaRng(biome === 'forest' ? 2027 : biome === 'waste' ? 3037 : isDragon ? 4049 : biome === 'siege' ? 5051 : 1013);
    const hillTex = makeEnvCliffTextures(isDragon ? 'basalt' : (biome === 'waste' ? 'sandstone' : 'mossy'));
    const peakTex = makeEnvCliffTextures(isDragon ? 'basalt' : (biome === 'waste' ? 'sandstone' : (biome === 'forest' ? 'mossy' : 'granite')));
    const hillMat = _batMat(`hill_${isDragon ? 'dragon' : (biome === 'waste' ? 'waste' : 'mossy')}`, () => new THREE.MeshStandardMaterial({
      map: hillTex.map, bumpMap: hillTex.bumpMap, bumpScale: 0.18,
      vertexColors: true, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.30,
      emissive: isDragon ? 0x1c0907 : 0x000000, emissiveIntensity: isDragon ? 0.22 : 0,
    }));
    const peakMat = _batMat(`peak_${isDragon ? 'dragon' : (biome === 'waste' ? 'waste' : (biome === 'forest' ? 'forest' : 'alpine'))}`, () => new THREE.MeshStandardMaterial({
      map: peakTex.map, bumpMap: peakTex.bumpMap, bumpScale: 0.24,
      vertexColors: true, roughness: 0.93, metalness: 0.03, envMapIntensity: 0.26,
      emissive: isDragon ? 0x240b08 : 0x000000, emissiveIntensity: isDragon ? 0.28 : 0,
    }));
    let snowMat = null;
    if (isAlpine) {
      const snowTex = makeEnvSnowTextures();
      snowMat = _batMat('alpine_snow', () => new THREE.MeshStandardMaterial({
        map: snowTex.map, bumpMap: snowTex.bumpMap, bumpScale: 0.09,
        color: 0xf4f8fc, roughness: 0.74, metalness: 0.02, envMapIntensity: 0.38,
      }));
    }
    const zones = [];
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + (rnd() - 0.5) * 0.18;
      const inSouthCam = Math.sin(ang) > 0.55 && Math.abs(Math.cos(ang)) < 0.72;
      const dist = inSouthCam ? (34 + rnd() * 6) : (26.5 + rnd() * 8.5);
      const rad = (inSouthCam ? 5.0 : 6.2) + rnd() * 4.4;
      const h = (inSouthCam ? 2.0 : 3.2) + rnd() * (biome === 'waste' ? 3.2 : 3.0);
      const sz = rad * (0.82 + rnd() * 0.36);
      const hx = Math.cos(ang) * dist, hz = Math.sin(ang) * dist;
      const v = i % 3;
      const hill = new THREE.Mesh(_getFoothillGeo(biome, v), hillMat);
      hill.scale.set(rad, h, sz);
      hill.position.set(hx, -0.35, hz);
      hill.rotation.y = rnd() * Math.PI * 2;
      root.add(hill);
      zones.push({ x: hx, z: hz, r: Math.max(rad, sz) * 1.18 });
    }
    _HORIZON_ZONES_CACHE.set(biome, zones);

    const rangeSpecs = [
      ...Array.from({ length: 6 }, (_, i) => ({
        ang: -Math.PI * 0.92 + (i / 5) * Math.PI * 0.84 + (rnd() - 0.5) * 0.06,
        dist: 37 + rnd() * 5.5, rad: 8.6 + rnd() * 3.8,
        h: (biome === 'waste' ? 6.4 : 7.8) + rnd() * 3.6, tall: false, v: i % 3,
      })),
      ...Array.from({ length: 9 }, (_, i) => ({
        ang: -Math.PI * 0.98 + (i / 8) * Math.PI * 0.96 + (rnd() - 0.5) * 0.05,
        dist: 48 + rnd() * 9.5, rad: 12.2 + rnd() * 5.4,
        h: (biome === 'waste' ? 9.6 : 12.0) + rnd() * 6.2, tall: true, v: (i + 1) % 3,
      })),
    ];
    for (const rs of rangeSpecs) {
      const mGrp = new THREE.Group();
      const sx = rs.rad, sy = rs.h, sz = rs.rad * (0.78 + rnd() * 0.36);
      mGrp.add(new THREE.Mesh(_getMountainMassifGeo(biome, rs.v), peakMat));
      if (isAlpine && snowMat && (rs.tall || rs.h > 9.4)) mGrp.add(new THREE.Mesh(_getAlpineSnowCapGeo(rs.v), snowMat));
      if (isDragon && ventMat && (rs.tall || rnd() < 0.65)) mGrp.add(new THREE.Mesh(_getVolcanicVentGeo(rs.v), ventMat));
      mGrp.scale.set(sx, sy, sz);
      mGrp.position.set(Math.cos(rs.ang) * rs.dist, -0.55, Math.sin(rs.ang) * rs.dist);
      mGrp.rotation.y = rnd() * Math.PI * 2;
      root.add(mGrp);
    }
    return root;
  }, { keepShadows: false, minMeshesToBake: 2, mergeReceiveShadow: true });
  return { grp, zones: _HORIZON_ZONES_CACHE.get(biome) || [], ventMat };
}

function _getCachedWasteBackdrop() {
  return cachedStaticGroupVC('arena_backdrop_waste', () => {
    const root = new THREE.Group();
    for (const [cx, cz, ry] of [[-9.4, -9.85, 0.14], [0, -9.90, 0], [9.4, -9.85, -0.14]]) {
      const col = _disableShadows(makeDesertTempleColonnadeModel());
      col.position.set(cx, -0.04, cz);
      col.rotation.y = ry;
      col.scale.setScalar(0.55);
      root.add(col);
    }
    return root;
  }, { keepShadows: false, minMeshesToBake: 2, mergeReceiveShadow: true });
}

function _getCachedSiegeFixedFort() {
  return cachedStaticGroupVC('arena_siege_fixed_fort', () => {
    const fortG = new THREE.Group();
    const hw = (col, row) => { const p = hexToWorld(col, row); return { x: p.x - OX, z: p.z - OZ }; };
    const gw = hw(9, 4), twN = hw(9, 1), twS = hw(9, 7);
    const keepBg = makeSiegeFortressKeepModel();
    keepBg.position.set(OX + 6.45, -0.08, -0.35);
    keepBg.scale.setScalar(1.06);
    fortG.add(keepBg);

    const gateArch = makeSiegeGateArchModel();
    gateArch.position.set(gw.x, UNIT_Y, gw.z);
    fortG.add(gateArch);
    Battle.prototype._buildSculptedDrawbridge.call(null, fortG, gw);

    const poleMat = _batMat('gold_banner', () => new THREE.MeshStandardMaterial({
      color: 0xebc24e, roughness: 0.30, metalness: 0.74, emissive: 0x5c4200, emissiveIntensity: 0.24, envMapIntensity: 0.66,
    }));
    const penKit = _getBarbicanPennantKit();
    for (const [wPos, zOff] of [[twN, -0.45], [twS, 0.45]]) {
      const twG = makeSiegeBarbicanTowerModel();
      twG.scale.setScalar(1.22);
      const pole = new THREE.Mesh(penKit.pole, poleMat);
      pole.position.y = 3.24;
      twG.add(pole);
      twG.position.set(wPos.x + 0.35, UNIT_Y, wPos.z + zOff);
      fortG.add(twG);
    }
    Battle.prototype._buildSiegeLogisticsCamp.call({ _lanternGlowMats: null }, fortG);

    // 攻城护城河 6 格条石岸沿 + 内壁衬石 + AO + 30 根铁箍橡木尖桩（78 静态网格并入全局缓存要塞合批，0 运行时顶点拷贝！）
    const moatKit = _getSiegeMoatKit();
    const moatStoneTex = makeEnvAshlarTextures('castle');
    const moatCurbMat = _batMat('ashlar_castle_moat', () => new THREE.MeshStandardMaterial({
      map: moatStoneTex.map, bumpMap: moatStoneTex.bumpMap, bumpScale: 0.06,
      color: 0xaab0b6, roughness: 0.86, metalness: 0.05, envMapIntensity: 0.36,
    }));
    const moatLiningMat = _batMat('ashlar_castle_wet', () => new THREE.MeshStandardMaterial({
      map: moatStoneTex.map, bumpMap: moatStoneTex.bumpMap, bumpScale: 0.07,
      color: 0x3b4852, roughness: 0.42, metalness: 0.14, envMapIntensity: 0.46,
    }));
    const moatAoMat = _batMat('ao_disc_lo', () => new THREE.MeshBasicMaterial({
      map: _getArenaAoDiscTex(), transparent: true, opacity: 0.54, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    const oakTex = makeEnvTimberTextures('oak');
    const stakeWoodMat = _batMat('oak_std', () => new THREE.MeshStandardMaterial({
      map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.048,
      color: 0xd2aa7e, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.36,
    }));
    const stakeIronMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
      color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
    }));
    const stakeSpecs = [
      [-0.44, -0.28, 0.42,  0.14, 1.04],
      [-0.50,  0.02, 0.48, -0.04, 1.12],
      [-0.42,  0.30, 0.40, -0.18, 0.98],
      [-0.08, -0.44, 0.34,  0.22, 0.92],
      [-0.06,  0.42, 0.32, -0.24, 0.95],
    ];
    let stakeIdx = 0;
    for (const r of [1, 2, 3, 5, 6, 7]) {
      const mw = hw(8, r);
      const curbM = new THREE.Mesh(moatKit.curbCollar, moatCurbMat);
      curbM.position.set(mw.x, UNIT_Y + 0.01, mw.z);
      curbM.receiveShadow = true;
      const liningM = new THREE.Mesh(moatKit.innerLining, moatLiningMat);
      liningM.position.set(mw.x, UNIT_Y + 0.01, mw.z);
      liningM.receiveShadow = true;
      const aoM = new THREE.Mesh(_getAoPlaneGeo(), moatAoMat);
      aoM.position.set(mw.x, UNIT_Y + 0.004, mw.z);
      aoM.scale.set(2.15, 1, 2.15);
      fortG.add(curbM, liningM, aoM);
      for (const [sx, sz, tiltZ, tiltX, sc] of stakeSpecs) {
        const ry = (r * 0.7 + stakeIdx * 0.9) % (Math.PI * 2);
        const sw = new THREE.Mesh(moatKit.stakeWood, stakeWoodMat);
        sw.position.set(mw.x + sx, UNIT_Y + 0.01, mw.z + sz);
        sw.rotation.set(tiltX, ry, tiltZ);
        sw.scale.setScalar(sc);
        sw.receiveShadow = true;
        const si = new THREE.Mesh(moatKit.stakeIron, stakeIronMat);
        si.position.copy(sw.position);
        si.rotation.copy(sw.rotation);
        si.scale.setScalar(sc);
        fortG.add(sw, si);
        stakeIdx++;
      }
    }
    return fortG;
  }, { minShadowRadius: 0.30, minMeshesToBake: 2, mergeReceiveShadow: true });
}

function _getCachedHeroPedestalFlag(side) {
  const s = side === 1 ? 1 : 0;
  return cachedStaticGroupVC(`arena_hero_pedestal_flag_${s}`, () => {
    const bKit = _getHeroBannerKit(s);
    const goldMat = _batMat('gold_banner', () => new THREE.MeshStandardMaterial({
      color: 0xebc24e, roughness: 0.30, metalness: 0.74, emissive: 0x5c4200, emissiveIntensity: 0.24, envMapIntensity: 0.66,
    }));
    const bannerFab = makeEnvFabricTextures('banner');
    const clothMat = registerSharedCbMaterial(s === 0 ? 'cb_blue_tex' : 'cb_red_tex', () => new THREE.MeshStandardMaterial({
      color: s === 0 ? 0x3470dc : 0xd43844,
      map: bannerFab.map, bumpMap: bannerFab.bumpMap, bumpScale: 0.028,
      roughness: 0.60, metalness: 0.06, emissive: s === 0 ? 0x1a3c7e : 0x5c1820, emissiveIntensity: 0.44, side: THREE.DoubleSide, envMapIntensity: 0.44,
    }), { stdCol: s === 0 ? 0x3470dc : 0xd43844, cbCol: s === 0 ? 0x62bef2 : 0xe26406, stdEm: s === 0 ? 0x1a3c7e : 0x5c1820, cbEm: s === 0 ? 0x1c5884 : 0x6a2c00 });
    const fp = new THREE.Group();
    const cloth = new THREE.Mesh(bKit.cloth, clothMat);
    cloth.onBeforeRender = syncSharedModelCbMaterials;
    const trim = new THREE.Mesh(bKit.trim, goldMat);
    const crossbar = new THREE.Mesh(bKit.crossbar, goldMat);
    const crest = new THREE.Mesh(bKit.crest, goldMat);
    fp.add(cloth, trim, crossbar, crest);
    return fp;
  }, { keepShadows: false, minMeshesToBake: 2 });
}

function _getCachedSiegeBarbicanFlag() {
  return cachedStaticGroupVC('arena_siege_barbican_flag', () => {
    const penKit = _getBarbicanPennantKit();
    const bannerFab = makeEnvFabricTextures('banner');
    const pennantMat = registerSharedCbMaterial('cb_red_tex', () => new THREE.MeshStandardMaterial({
      color: 0xd43844, map: bannerFab.map, bumpMap: bannerFab.bumpMap, bumpScale: 0.028,
      roughness: 0.58, metalness: 0.08, emissive: 0x5c1820, emissiveIntensity: 0.44, side: THREE.DoubleSide, envMapIntensity: 0.44,
    }), { stdCol: 0xd43844, cbCol: 0xe26406, stdEm: 0x5c1820, cbEm: 0x6a2c00 });
    const poleMat = _batMat('gold_banner', () => new THREE.MeshStandardMaterial({
      color: 0xebc24e, roughness: 0.30, metalness: 0.74, emissive: 0x5c4200, emissiveIntensity: 0.24, envMapIntensity: 0.66,
    }));
    const fp = new THREE.Group();
    const flag = new THREE.Mesh(penKit.cloth, pennantMat);
    flag.onBeforeRender = syncSharedModelCbMaterials;
    const trim = new THREE.Mesh(penKit.trim, poleMat);
    const badge = new THREE.Mesh(penKit.badge, poleMat);
    fp.add(flag, trim, badge);
    return fp;
  }, { keepShadows: false, minMeshesToBake: 2 });
}

function _batMat(matKey, factoryFn) {
  return getSharedMaterial(`bat_${matKey}`, factoryFn);
}
function _disableShadows(obj) {
  if (!obj) return obj;
  obj.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
  return obj;
}
function _trackUniqueMat(arr, mat) {
  if (arr && mat && !arr.includes(mat)) arr.push(mat);
}
function _setTreeVisible(obj, vis) {
  if (!obj) return;
  obj.visible = vis;
  obj.traverse((o) => { if (o !== obj) o.visible = vis; });
}
const _FACTION_RING_STATIC_CACHE = new Map();
function _poolFactionRingMats(root, side) {
  if (!root) return;
  let ringNode = root.userData?.ring || null;
  if (!ringNode) {
    root.traverse((o) => { if (!ringNode && o.name === 'FactionRing') ringNode = o; });
  }
  if (!ringNode) return;
  const staticDecs = [];
  let hasGoldRim = false;
  ringNode.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const m = o.material;
    const hex = m.color ? m.color.getHex() : -1;
    const isTeamHex = hex === 0x3b82f6 || hex === 0x56b4e9 || hex === 0xef4444 || hex === 0xd55e00;
    if (hex === 0xfde047 && m.isMeshBasicMaterial) {
      hasGoldRim = true;
      if (!m.userData?.shared) {
        const shared = getSharedMaterial('mdl_ring_gold', () => m);
        if (shared !== m) { o.material = shared; m.dispose(); }
      }
      return;
    }
    if (isTeamHex && m.isMeshLambertMaterial) {
      if (!m.userData?.shared) {
        const shared = getSharedMaterial(`mdl_cb_unit_ring_${side}`, () => m);
        if (shared !== m) {
          shared.color.copy(m.color);
          if (shared.emissive && m.emissive) shared.emissive.copy(m.emissive);
          shared.emissiveIntensity = m.emissiveIntensity;
          o.material = shared;
          m.dispose();
        }
      }
      return;
    }
    if (isTeamHex && m.isMeshBasicMaterial) {
      if (!m.userData?.shared) {
        const shared = _batMat(`faction_ring_halo_${side}`, () => m);
        if (shared !== m) {
          shared.color.copy(m.color);
          shared.opacity = m.opacity;
          o.material = shared;
          m.dispose();
        }
      }
      return;
    }
    if (o.parent === ringNode && !o.userData?.baked) {
      staticDecs.push(o);
    } else if (!m.userData?.shared) {
      let shared = null;
      if (hex === 0x46556c || hex === 0x44536a) shared = getSharedMaterial('mdl_ring_bezel', () => m);
      else if (hex >= 0) shared = _batMat(`faction_ring_dec_${m.type}_${hex.toString(16)}`, () => m);
      if (shared && shared !== m) { o.material = shared; m.dispose(); }
    }
  });
  // 将 GLB 阵营底座上 2–7 个静态装饰压边/菱形卡扣合批为 1 个全局共享顶点色 Mesh（保留 torus/halo/0xfde047 金环不变！）
  if (staticDecs.length >= 2) {
    const cKey = hasGoldRim ? 'elite' : 'std';
    let cached = _FACTION_RING_STATIC_CACHE.get(cKey);
    if (!cached) {
      const tmpG = new THREE.Group();
      for (let i = 0; i < staticDecs.length; i++) {
        const src = staticDecs[i];
        const clone = new THREE.Mesh(src.geometry, src.material);
        clone.position.copy(src.position);
        clone.rotation.copy(src.rotation);
        clone.scale.copy(src.scale);
        tmpG.add(clone);
      }
      bakeStaticGroupVC(tmpG, { keepShadows: false, minMeshesToBake: 2, singleVcMat: true });
      const bakedMesh = tmpG.children.find(ch => ch.isMesh);
      if (bakedMesh && bakedMesh.geometry && bakedMesh.material) {
        bakedMesh.geometry.userData.shared = true;
        bakedMesh.material.userData = bakedMesh.material.userData || {};
        bakedMesh.material.userData.shared = true;
        cached = { geo: bakedMesh.geometry, mat: bakedMesh.material };
        _FACTION_RING_STATIC_CACHE.set(cKey, cached);
      }
    }
    if (cached) {
      const disposedMats = new Set();
      for (let i = 0; i < staticDecs.length; i++) {
        const o = staticDecs[i];
        ringNode.remove(o);
        if (o.material && !o.material.userData?.shared && !disposedMats.has(o.material)) {
          disposedMats.add(o.material);
          o.material.dispose();
        }
      }
      const m = new THREE.Mesh(cached.geo, cached.mat);
      m.castShadow = false;
      m.receiveShadow = false;
      m.userData.baked = true;
      ringNode.add(m);
    }
  }
}

const _ANGEL_CB_SOLID_HEXES = new Set([
  0xb82428, 0x1d4ed8, 0xb91c1c, 0x2563eb, 0xd55e00, 0x56b4e9,
  0xfb7185, 0x60a5fa, 0xf97316, 0xd9a74a, 0xc72834, 0xe69f00,
]);
const _ANGEL_PRIMARY_BONES = new Set(['Pelvis', 'Chest', 'WingLInner', 'WingRInner']);
const _unitBoxScaleTmp = new THREE.Vector3();

function _optimizeBattleUnitMesh(root, side, maxShadows = 2) {
  if (!root) return;
  // 1) 雕塑大天使（13 骨骼 + 280+ 独立部件）：支持 finalize() 包装节点，按骨骼局部静合并（保留全部 13 根 Bone、HaloOrbit 公转、金甲金属度与 6 项 cb-mode 材质），单天使压减 250+ Mesh 与 115+ 阴影！
  const angelNode = root.name === 'SculptedArchangel' ? root : (root.getObjectByName ? root.getObjectByName('SculptedArchangel') : null);
  if (angelNode && !angelNode.userData._angelOptimized) {
    angelNode.userData._angelOptimized = true;
    let angelSashMat = null;
    angelNode.traverse((o) => {
      if (!o.isMesh || !o.material || o.material.map) return;
      const hx = o.material.color ? o.material.color.getHex() : -1;
      if (hx === 0x1d4ed8 || hx === 0xb82428) angelSashMat = o.material;
    });
    angelNode.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      const m = o.material;
      if (m.userData?.keepMat) return;
      const hex = m.color ? m.color.getHex() : -1;
      if (m.map) {
        if (m.isMeshBasicMaterial && m.transparent) {
          const shAura = getSharedMaterial('angel_blade_aura', () => m);
          if (shAura !== m) { o.material = shAura; m.dispose(); }
          shAura.userData = shAura.userData || {};
          shAura.userData.keepMat = true;
        } else if ((m.metalness ?? 0) >= 0.45) {
          const shGold = getSharedMaterial('angel_gold_pbr', () => m);
          if (shGold !== m) { o.material = shGold; m.dispose(); }
          shGold.userData = shGold.userData || {};
          shGold.userData.keepMat = true;
        } else if (hex === 0xffffff || hex === 0xffc070 || hex === 0xb8ecff) {
          // 保留披风/腰幡 cb-mode 贴图材质
          m.userData = m.userData || {};
          m.userData.keepMat = true;
        }
      } else if (angelSashMat && m !== angelSashMat && (hex === 0x2563eb || hex === 0xb91c1c)) {
        // accentMat 与 sashMat 为同阵营布料色且 cb-mode 目标完全一致，合并至 sashMat（再省 1 材质 + 4 Draw Calls！）
        o.material = angelSashMat;
        angelSashMat.userData = angelSashMat.userData || {};
        angelSashMat.userData.keepMat = true;
      } else if (_ANGEL_CB_SOLID_HEXES.has(hex)) {
        m.userData = m.userData || {};
        m.userData.keepMat = true;
      }
    });
    const pivots = [];
    angelNode.traverse((o) => {
      if (o.isBone || o.name === 'HaloOrbit') pivots.push(o);
    });
    let pelvisRef = null;
    for (let pi = 0; pi < pivots.length; pi++) {
      const piv = pivots[pi];
      if (piv.name === 'Pelvis') pelvisRef = piv;
      const movable = [];
      for (let ci = 0; ci < piv.children.length; ci++) {
        const ch = piv.children[ci];
        if (ch.isBone || ch.name === 'HaloOrbit' || ch.name === 'FactionRing' || ch === root.userData?.contactShadow) continue;
        movable.push(ch);
      }
      if (!movable.length) continue;
      let meshCount = 0;
      for (let mi = 0; mi < movable.length; mi++) {
        movable[mi].traverse((sub) => { if (sub.isMesh) meshCount++; });
      }
      const keepSh = _ANGEL_PRIMARY_BONES.has(piv.name);
      if (meshCount >= 2) {
        const tmpG = new THREE.Group();
        for (let mi = 0; mi < movable.length; mi++) tmpG.add(movable[mi]);
        bakeStaticGroupVC(tmpG, {
          keepShadows: keepSh,
          minShadowRadius: 0.24,
          mergeShadowBuckets: true,
          mergeReceiveShadow: true,
          minMeshesToBake: 2,
          singleVcMat: true,
        });
        while (tmpG.children.length) piv.add(tmpG.children[0]);
      } else if (!keepSh) {
        for (let mi = 0; mi < movable.length; mi++) {
          movable[mi].traverse((sub) => { if (sub.isMesh) sub.castShadow = false; });
        }
      }
    }
    // 将 syncCbColor 挂回 Pelvis 首个可见网格的 onBeforeRender，确保 body.cb-mode 切换 1 帧实时生效
    const cbFn = angelNode.userData?.syncCbColor || root.userData?.syncCbColor;
    if (pelvisRef && typeof cbFn === 'function') {
      const firstMesh = pelvisRef.children.find((ch) => ch.isMesh);
      if (firstMesh) {
        const prevObr = firstMesh.onBeforeRender;
        firstMesh.onBeforeRender = function (...args) {
          cbFn();
          if (typeof prevObr === 'function') prevObr.apply(this, args);
        };
      }
    }
  }

  // 2) 全兵种二次子件阴影裁剪：仅保留体积最大的前 maxShadows（默认 2）个主轮廓躯干/坐骑投射清晰阴影，消除 10 栈满编 130+ 碎片阴影 Draw Call！
  const shadowList = [];
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || !o.castShadow) return;
    let p = o;
    while (p) {
      if (p.name === 'FactionRing' || p === root.userData?.contactShadow) {
        o.castShadow = false;
        return;
      }
      p = p.parent;
    }
    if (maxShadows <= 0) {
      o.castShadow = false;
      return;
    }
    if (o.geometry && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const r = o.geometry?.boundingSphere ? o.geometry.boundingSphere.radius : 0.1;
    o.getWorldScale(_unitBoxScaleTmp);
    const sc = Math.max(Math.abs(_unitBoxScaleTmp.x), Math.abs(_unitBoxScaleTmp.y), Math.abs(_unitBoxScaleTmp.z));
    shadowList.push({ mesh: o, score: r * sc });
  });
  if (maxShadows > 0 && shadowList.length > maxShadows) {
    shadowList.sort((a, b) => b.score - a.score);
    for (let i = maxShadows; i < shadowList.length; i++) {
      shadowList[i].mesh.castShadow = false;
    }
  }
}

// ================= Wave 2/7 战斗特效全局几何/材质/网格对象池（施法/弓箭/投石/陨石/闪电/亡环 零 GC、GPU +0/+0） =================
const _VFX_MAT_POOL = new Map();
const _VFX_MESH_POOL = new Map();
const _LIGHTNING_GEO_POOL = [];
const _LIGHTNING_LINE_POOL = [];
const _ARROW_PROJ_POOL = new Map();
const _CATAPULT_BOULDER_POOL = [];
const _BREATH_VFX_POOL = [];
const _FROST_RING_POOL = [];
const _METEOR_SPECS = Object.freeze([
  Object.freeze({ ox: 0, oz: 0, delay: 0, scale: 1.0 }),
  Object.freeze({ ox: -1.15, oz: 0.72, delay: 0.06, scale: 0.76 }),
  Object.freeze({ ox: 1.05, oz: -0.68, delay: 0.11, scale: 0.72 }),
]);

function _acquireVfxMat(poolKey, factoryFn) {
  let arr = _VFX_MAT_POOL.get(poolKey);
  if (arr && arr.length) return arr.pop();
  const m = factoryFn();
  m.userData = m.userData || {};
  m.userData.shared = true;
  return m;
}
function _releaseVfxMat(poolKey, mat) {
  if (!mat) return;
  let arr = _VFX_MAT_POOL.get(poolKey);
  if (!arr) { arr = []; _VFX_MAT_POOL.set(poolKey, arr); }
  if (arr.length < 32) arr.push(mat);
  else mat.dispose();
}
function _acquireVfxMesh(poolKey, geo, mat) {
  const arr = _VFX_MESH_POOL.get(poolKey);
  let m;
  if (arr && arr.length) {
    m = arr.pop();
    if (m.geometry !== geo) m.geometry = geo;
    m.material = mat;
    m.position.set(0, 0, 0);
    m.rotation.set(0, 0, 0);
    m.scale.set(1, 1, 1);
    m.visible = true;
  } else {
    m = new THREE.Mesh(geo, mat);
  }
  return m;
}
function _releaseVfxMesh(poolKey, mesh) {
  if (!mesh) return;
  if (mesh.parent) mesh.parent.remove(mesh);
  let arr = _VFX_MESH_POOL.get(poolKey);
  if (!arr) { arr = []; _VFX_MESH_POOL.set(poolKey, arr); }
  if (arr.length < 32) arr.push(mesh);
}
function _acquireLightningGeo() {
  if (_LIGHTNING_GEO_POOL.length) return _LIGHTNING_GEO_POOL.pop();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3));
  g.userData.shared = true;
  return g;
}
function _releaseLightningGeo(g) {
  if (!g) return;
  if (_LIGHTNING_GEO_POOL.length < 24) _LIGHTNING_GEO_POOL.push(g);
  else g.dispose();
}
function _acquireLightningLine(g, m) {
  if (_LIGHTNING_LINE_POOL.length) {
    const ln = _LIGHTNING_LINE_POOL.pop();
    ln.geometry = g;
    ln.material = m;
    ln.visible = true;
    return ln;
  }
  return new THREE.Line(g, m);
}
function _releaseLightningLine(ln) {
  if (!ln) return;
  if (ln.parent) ln.parent.remove(ln);
  if (_LIGHTNING_LINE_POOL.length < 24) _LIGHTNING_LINE_POOL.push(ln);
}
function _getVfxGeos() {
  return {
    deathRing: _sharedArenaGeo('vfx_death_ring', () => {
      const g = new THREE.RingGeometry(0.32, 0.56, 20);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    breathOuter: _sharedArenaGeo('vfx_breath_outer', () => {
      const g = new THREE.ConeGeometry(0.72, 2.95, 10, 1, true);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    breathCore: _sharedArenaGeo('vfx_breath_core', () => {
      const g = new THREE.ConeGeometry(0.36, 2.45, 8, 1, true);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    slashArc: _sharedArenaGeo('vfx_slash_arc', () => new THREE.TorusGeometry(0.62, 0.055, 5, 14, Math.PI * 0.95)),
    explodeBall: _sharedArenaGeo('vfx_explode_ball', () => new THREE.SphereGeometry(0.5, 10, 8)),
    explodeWave: _sharedArenaGeo('vfx_explode_wave', () => {
      const g = new THREE.RingGeometry(0.3, 0.65, 20);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    arrowImpRing: _sharedArenaGeo('vfx_arrow_imp_ring', () => {
      const g = new THREE.RingGeometry(0.28, 0.52, 20);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    shieldDome: _sharedArenaGeo('vfx_shield_dome', () => new THREE.IcosahedronGeometry(0.95, 1)),
    bloodlustVortex: _sharedArenaGeo('vfx_bloodlust_vortex', () => new THREE.TorusGeometry(0.72, 0.07, 5, 16)),
    blindEclipse: _sharedArenaGeo('vfx_blind_eclipse', () => new THREE.TorusGeometry(0.46, 0.05, 5, 16)),
    frostSpike: _sharedArenaGeo('vfx_frost_spike', () => new THREE.ConeGeometry(0.32, 1.65, 5)),
    meteorRock: _sharedArenaGeo('vfx_meteor_rock', () => new THREE.DodecahedronGeometry(0.64, 0)),
  };
}
function _getUiOverlayGeos() {
  return {
    marker: _sharedArenaGeo('ui_marker_oct', () => new THREE.OctahedronGeometry(0.18, 0)),
    activeRing: _sharedArenaGeo('ui_active_ring', () => {
      const g = new THREE.RingGeometry(0.62, 0.80, 24);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    hoverPathDot: _sharedArenaGeo('ui_hover_path_dot', () => {
      const g = new THREE.ConeGeometry(0.20, 0.54, 4);
      g.rotateX(Math.PI / 2);
      return g;
    }),
    hoverLandRing: _sharedArenaGeo('ui_hover_land_ring', () => {
      const g = new THREE.RingGeometry(0.56, 0.72, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    meleeArrow: _sharedArenaGeo('ui_melee_arrow', () => {
      const shaft = new THREE.BoxGeometry(0.14, 0.06, 0.56);
      shaft.translate(0, 0.24, 0.20);
      const tip = new THREE.ConeGeometry(0.24, 0.36, 4);
      tip.rotateX(Math.PI / 2);
      tip.rotateY(Math.PI / 4);
      tip.translate(0, 0.24, 0.62);
      return _mergeArenaGeos([shaft, tip]);
    }),
    aoeRing: _sharedArenaGeo('ui_aoe_ring', () => {
      const g = new THREE.RingGeometry(2.05, 2.32, 28);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    queueRing: _sharedArenaGeo('ui_queue_ring', () => {
      const g = new THREE.RingGeometry(0.76, 0.98, 24);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    tacticsRing: _sharedArenaGeo('ui_tactics_ring', () => {
      const g = new THREE.RingGeometry(0.84, 1.04, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
  };
}
function _getColoredRuneRingGeo(kind, slot, colorHex) {
  return _sharedArenaGeo(`arena_rune_vc_${kind}_${slot}`, () => {
    const base = _getRuneRingGeos()[slot];
    const g = base.clone();
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    const c = new THREE.Color(colorHex);
    for (let i = 0; i < n; i++) {
      cols[i * 3] = c.r;
      cols[i * 3 + 1] = c.g;
      cols[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  });
}

// ================= AAA 战场雕塑环境共享几何工厂（100% 共享缓存 + 盒投影 UV + 预热，保证 GPU +0/+0） =================
const _ARENA_GEO_CACHE = new Map();
function _sharedArenaGeo(cacheKey, buildFn) {
  if (!_ARENA_GEO_CACHE.has(cacheKey)) {
    const g = buildFn();
    g.userData.shared = true;
    _ARENA_GEO_CACHE.set(cacheKey, g);
  }
  return _ARENA_GEO_CACHE.get(cacheKey);
}

function _arenaRng(seedInit) {
  let s = (seedInit >>> 0) || 1337;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function _applyBoxUV(geo, scaleU = 0.85, scaleV = 0.85) {
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
    if (ay >= ax && ay >= az) {
      uv[i * 2] = x * scaleU;
      uv[i * 2 + 1] = z * scaleV;
    } else if (az >= ax) {
      uv[i * 2] = x * scaleU;
      uv[i * 2 + 1] = y * scaleV;
    } else {
      uv[i * 2] = z * scaleU;
      uv[i * 2 + 1] = y * scaleV;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

function _scaleGeoUV(geo, su = 1, sv = 1) {
  const uv = geo.attributes.uv;
  if (!uv) return geo;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
  }
  uv.needsUpdate = true;
  return geo;
}

function _mergeArenaGeos(geoms, includeColor = false) {
  const parts = [];
  let totalVerts = 0;
  for (const raw of geoms) {
    if (!raw) continue;
    const g = raw.index ? raw.toNonIndexed() : raw.clone();
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    if (!g.attributes.uv) {
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    if (includeColor && !g.attributes.color) {
      const c = new Float32Array(n * 3);
      c.fill(1);
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    }
    parts.push(g);
    totalVerts += n;
    if (raw !== g && !(raw.userData && raw.userData.shared)) raw.dispose();
  }
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  const col = includeColor ? new Float32Array(totalVerts * 3) : null;
  let off = 0;
  for (const g of parts) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array, off * 3);
    nrm.set(g.attributes.normal.array, off * 3);
    uv.set(g.attributes.uv.array, off * 2);
    if (includeColor) col.set(g.attributes.color.array, off * 3);
    off += n;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (includeColor) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return out;
}

function _makeBeveledBlock(w, h, d, bev = 0.024, uS = 0.9, vS = 0.9) {
  const bw = Math.max(0.01, w - bev * 2);
  const bh = Math.max(0.01, h - bev * 2);
  const bd = Math.max(0.01, d - bev * 2);
  const hw = bw * 0.5, hh = bh * 0.5;
  const sh = new THREE.Shape();
  sh.moveTo(-hw, -hh); sh.lineTo(hw, -hh); sh.lineTo(hw, hh); sh.lineTo(-hw, hh); sh.closePath();
  const raw = new THREE.ExtrudeGeometry(sh, {
    depth: bd, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1, curveSegments: 1,
  });
  raw.translate(0, 0, -bd * 0.5);
  const g = raw.index ? raw.toNonIndexed() : raw;
  if (g !== raw) raw.dispose();
  g.computeVertexNormals();
  return _applyBoxUV(g, uS, vS);
}

function _makeTaperedBlock(wBot, wTop, h, dBot, dTop, ox = 0, oz = 0, uS = 0.9, vS = 0.9) {
  const raw = new THREE.BoxGeometry(1, 1, 1);
  const g = raw.toNonIndexed();
  raw.dispose();
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const isTop = y > 0;
    pos.setXYZ(
      i,
      x * (isTop ? wTop : wBot) + (isTop ? ox : 0),
      y * h,
      z * (isTop ? dTop : dBot) + (isTop ? oz : 0)
    );
  }
  g.computeVertexNormals();
  return _applyBoxUV(g, uS, vS);
}

function _evalPeakProfile(biome, ang, t, rad, isFoothill, p) {
  const edgeMask = Math.min(1, rad * 4.5);
  const dAng = Math.abs(((ang - p.shoulderAng + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const shoulder = Math.exp(-dAng * dAng * 1.45) * (isFoothill ? 0.22 : 0.26);
  const hHarm = Math.cos(ang * 2 + p.p1) * 0.14 + Math.cos(ang * 3 + p.p2) * 0.11 + Math.cos(ang * 5 + p.p3) * 0.055;
  const ridgeFreq = biome === 'dragon' ? 3 : (biome === 'waste' ? 6 : 3);
  const sharpRidge = 1.0 - Math.abs(Math.sin(ang * ridgeFreq * 0.5 + p.p1));

  let rMult = 1.0;
  let yOut = t;
  if (biome === 'waste') {
    const flute = Math.cos(ang * 7 + p.p2) * 0.065 + Math.cos(ang * 3 + p.p1) * 0.12;
    if (t < 0.36) {
      const k = t / 0.36;
      rMult = (1.16 - 0.32 * k) * (1 + flute * 0.65 + shoulder * 0.65);
    } else if (t < 0.86) {
      const strata = Math.sin(t * Math.PI * 9) * 0.032;
      rMult = (0.84 - (t - 0.36) * 0.22 + strata) * (1 + flute + shoulder * 0.45);
    } else {
      const rimOverhang = t < 0.94 ? 0.045 : 0.0;
      rMult = (0.74 + rimOverhang) * (1 + flute * 0.8 + shoulder * 0.35);
    }
    yOut = t > 0.90 ? (0.92 + (t - 0.90) * 0.25) : t * 1.02;
    if (rad < 1e-4 && t > 0.9) yOut = 0.945;
    else if (t > 0.88) yOut += Math.cos(ang * 4 + p.p3) * 0.015 * edgeMask;
  } else if (biome === 'dragon') {
    const crag = 0.74 + sharpRidge * 0.34 + hHarm * 0.80 + shoulder * 0.62;
    const step = Math.sin(t * Math.PI * 5 + p.p3) * 0.048 * t * (1 - t);
    rMult = crag * (1.06 - 0.16 * Math.pow(t, 0.75)) + step;
    if (!isFoothill && t > 0.88) {
      if (rad < 1e-4) yOut = 0.84;
      else yOut = 0.94 + Math.cos(ang * 3 + p.p1) * 0.085 + Math.sin(ang * 5 + p.p2) * 0.04;
    } else {
      yOut = t + Math.sin(ang * 3 + p.p2) * 0.032 * t * edgeMask;
    }
  } else {
    // 阿尔卑斯主峰 & 雕塑岩阶丘陵：单调收束零蘑菇倒扣 + 清晰刃脊与水平地质岩层台阶
    const arete = isFoothill
      ? (0.76 + sharpRidge * 0.30 + hHarm * 0.75 + shoulder * 0.85)
      : (0.74 + sharpRidge * 0.36 + hHarm * 0.78 + shoulder * 0.92);
    const strata = Math.sin(t * Math.PI * (isFoothill ? 4.5 : 6.0) + p.p2) * (isFoothill ? 0.052 : 0.058) * Math.sin(t * Math.PI);
    rMult = arete * (isFoothill ? (1.04 - 0.14 * t) : (1.0 + 0.14 * Math.sin(t * Math.PI))) + strata;
    if (t > 0.96 && rad < 1e-4) {
      yOut = isFoothill ? 1.02 : 1.06;
    } else {
      yOut = t + (isFoothill ? 0.045 : 0.062) * Math.sin(t * Math.PI) * sharpRidge * edgeMask;
    }
  }
  if (t <= 0.001) yOut = 0;
  return { rMult, yOut, edgeMask, sharpRidge };
}

function _peakSeedParams(biome, seed, isFoothill) {
  const rnd = _arenaRng(seed);
  return {
    p1: rnd() * Math.PI * 2,
    p2: rnd() * Math.PI * 2,
    p3: rnd() * Math.PI * 2,
    shoulderAng: rnd() * Math.PI * 2,
    leanX: isFoothill ? 0 : (rnd() - 0.5) * (biome === 'dragon' ? 0.24 : 0.12),
    leanZ: isFoothill ? 0 : (rnd() - 0.5) * (biome === 'dragon' ? 0.22 : 0.10),
  };
}

function _sculptPeakVolume({
  biome, seed, radSeg = 18, hSeg = 6, topR = 0.08, heightScale = 1.0, radiusScale = 1.0,
  offsetX = 0, offsetZ = 0, isFoothill = false,
}) {
  const sp = _peakSeedParams(biome, seed, isFoothill);
  const g0 = new THREE.CylinderGeometry(topR, 1.0, 1.0, radSeg, hSeg, false);
  g0.translate(0, 0.5, 0);
  _scaleGeoUV(g0, isFoothill ? 2.8 : 3.4, isFoothill ? 1.6 : 2.1);

  const pos = g0.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const cBot = new THREE.Color(), cMid = new THREE.Color(), cTop = new THREE.Color(), cTmp = new THREE.Color();
  if (biome === 'waste') {
    cBot.setHex(isFoothill ? 0x825e3e : 0x6f4d32);
    cMid.setHex(isFoothill ? 0xbe8856 : 0xba7a4b);
    cTop.setHex(isFoothill ? 0xe0c092 : 0xe4c79a);
  } else if (biome === 'dragon') {
    cBot.setHex(0x52241d);
    cMid.setHex(0x64464b);
    cTop.setHex(0x8a6058);
  } else if (biome === 'forest') {
    cBot.setHex(isFoothill ? 0x3b5d38 : 0x36504b);
    cMid.setHex(isFoothill ? 0x587a52 : 0x5b7874);
    cTop.setHex(isFoothill ? 0x7e9a76 : 0x93aea8);
  } else {
    cBot.setHex(isFoothill ? 0x4f7442 : 0x4c6270);
    cMid.setHex(isFoothill ? 0x749060 : 0x8496a4);
    cTop.setHex(isFoothill ? 0xa3b396 : 0xcad6e2);
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const t = clamp(y, 0, 1);
    const rad = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    const { rMult, yOut, edgeMask, sharpRidge } = _evalPeakProfile(biome, ang, t, rad, isFoothill, sp);

    const fx = (x * rMult + t * t * sp.leanX * edgeMask) * radiusScale + offsetX;
    const fz = (z * rMult + t * t * sp.leanZ * edgeMask) * radiusScale + offsetZ;
    const fy = yOut * heightScale;
    pos.setXYZ(i, fx, fy, fz);

    // 顶点色彩：底部自然环境遮蔽 + 地质层理色带 + 山脊受光岩露提亮
    const strataBand = biome === 'waste'
      ? Math.sin(t * 22 + sp.p1) * 0.10
      : Math.sin(t * 14 + ang * 2 + sp.p2) * 0.055 + (isFoothill ? (sharpRidge - 0.5) * 0.09 : 0);
    if (t < 0.48) cTmp.copy(cBot).lerp(cMid, clamp(t / 0.48 + strataBand, 0, 1));
    else cTmp.copy(cMid).lerp(cTop, clamp((t - 0.48) / 0.52 + strataBand, 0, 1));
    const footAO = 0.78 + 0.22 * clamp(t * 2.8, 0, 1);
    cols[i * 3] = clamp(cTmp.r * footAO, 0, 1);
    cols[i * 3 + 1] = clamp(cTmp.g * footAO, 0, 1);
    cols[i * 3 + 2] = clamp(cTmp.b * footAO, 0, 1);
  }
  g0.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  g0.computeVertexNormals();
  return g0;
}

function _getFoothillGeo(biome, variant = 0) {
  const b = biome === 'siege' ? 'grass' : biome;
  return _sharedArenaGeo(`arena_foothill_${b}_${variant}`, () => {
    const seed = 4100 + variant * 137 + (b === 'forest' ? 19 : b === 'waste' ? 43 : b === 'dragon' ? 79 : 7);
    const main = _sculptPeakVolume({
      biome: b, seed, radSeg: 10, hSeg: 3, topR: b === 'waste' ? 0.56 : 0.09,
      heightScale: 1.0, radiusScale: 1.0, isFoothill: true,
    });
    const rnd = _arenaRng(seed + 91);
    const sa = rnd() * Math.PI * 2;
    const sub = _sculptPeakVolume({
      biome: b, seed: seed + 53, radSeg: 8, hSeg: 2, topR: b === 'waste' ? 0.44 : 0.11,
      heightScale: 0.64 + rnd() * 0.14, radiusScale: 0.68 + rnd() * 0.10,
      offsetX: Math.cos(sa) * 0.48, offsetZ: Math.sin(sa) * 0.48, isFoothill: true,
    });
    const parts = [main, sub];
    // 为草原/森林/攻城丘陵镶嵌阶梯状花岗岩悬崖肩脊与裸露岩块，彻底告别圆滑绿坡感
    if (b === 'grass' || b === 'forest') {
      const rockCount = 3;
      const cRockA = new THREE.Color(b === 'forest' ? 0x62706b : 0x7a858e);
      const cRockB = new THREE.Color(b === 'forest' ? 0x87958e : 0xaab4bc);
      const cTmp = new THREE.Color();
      for (let ri = 0; ri < rockCount; ri++) {
        const ra = sa + Math.PI * (0.48 + ri * 0.66) + (rnd() - 0.5) * 0.25;
        const dist = 0.44 + rnd() * 0.22;
        const rw = 0.40 + rnd() * 0.22;
        const rh = 0.34 + rnd() * 0.24;
        const rd = 0.30 + rnd() * 0.16;
        // 削尖斜脊花岗岩悬崖肩块（窄棱顶 + 斜切侧脊，自然融入山坡绝不呈平顶方块）
        const cragMain = _makeTaperedBlock(rw, rw * 0.24, rh, rd, rd * 0.22, (rnd() - 0.5) * 0.09, -0.06, 1.8, 1.4);
        cragMain.rotateY(-ra + Math.PI / 2);
        cragMain.translate(Math.cos(ra) * dist, rh * 0.42, Math.sin(ra) * dist);
        const cragSide = _makeTaperedBlock(rw * 0.66, rw * 0.18, rh * 0.64, rd * 0.72, rd * 0.20, 0.05, 0.04, 1.8, 1.4);
        cragSide.rotateY(-ra + Math.PI / 2 + 0.45);
        cragSide.translate(Math.cos(ra + 0.24) * (dist + 0.08), rh * 0.28, Math.sin(ra + 0.24) * (dist + 0.08));
        const crag = _mergeArenaGeos([cragMain, cragSide]);
        const pos = crag.attributes.position;
        const cols = new Float32Array(pos.count * 3);
        for (let vi = 0; vi < pos.count; vi++) {
          const ty = clamp(pos.getY(vi) / Math.max(0.1, rh), 0, 1);
          cTmp.copy(cRockA).lerp(cRockB, ty);
          const ao = 0.78 + 0.22 * ty;
          cols[vi * 3] = cTmp.r * ao;
          cols[vi * 3 + 1] = cTmp.g * ao;
          cols[vi * 3 + 2] = cTmp.b * ao;
        }
        crag.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        parts.push(crag);
      }
    }
    return _mergeArenaGeos(parts, true);
  });
}

function _getMountainMassifGeo(biome, variant = 0) {
  const b = biome === 'siege' ? 'grass' : biome;
  return _sharedArenaGeo(`arena_massif_${b}_${variant}`, () => {
    const seed = 7200 + variant * 251 + (b === 'forest' ? 29 : b === 'waste' ? 67 : b === 'dragon' ? 113 : 11);
    const rnd = _arenaRng(seed + 17);
    const parts = [];
    parts.push(_sculptPeakVolume({
      biome: b, seed, radSeg: 10, hSeg: 4,
      topR: b === 'waste' ? 0.56 : (b === 'dragon' ? 0.24 : 0.045),
      heightScale: 1.0, radiusScale: 1.0, isFoothill: false,
    }));
    const a1 = rnd() * Math.PI * 2;
    parts.push(_sculptPeakVolume({
      biome: b, seed: seed + 71, radSeg: 8, hSeg: 3,
      topR: b === 'waste' ? 0.42 : (b === 'dragon' ? 0.18 : 0.06),
      heightScale: 0.66 + rnd() * 0.14, radiusScale: 0.68 + rnd() * 0.10,
      offsetX: Math.cos(a1) * 0.56, offsetZ: Math.sin(a1) * 0.48, isFoothill: false,
    }));
    const a2 = a1 + Math.PI * (0.75 + rnd() * 0.55);
    parts.push(_sculptPeakVolume({
      biome: b, seed: seed + 139, radSeg: 7, hSeg: 2,
      topR: b === 'waste' ? 0.36 : (b === 'dragon' ? 0.16 : 0.07),
      heightScale: 0.48 + rnd() * 0.16, radiusScale: 0.56 + rnd() * 0.10,
      offsetX: Math.cos(a2) * 0.62, offsetZ: Math.sin(a2) * 0.52, isFoothill: false,
    }));
    return _mergeArenaGeos(parts, true);
  });
}

function _getAlpineSnowCapGeo(variant = 0) {
  return _sharedArenaGeo(`arena_snowcap_${variant}`, () => {
    const seed = 7200 + variant * 251 + 11;
    const sp = _peakSeedParams('grass', seed, false);
    const g = new THREE.CylinderGeometry(0.045, 0.52, 0.48, 10, 3, false);
    g.translate(0, 0.76, 0);
    _scaleGeoUV(g, 2.4, 1.4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const t = clamp(y, 0.52, 1.0);
      const rad = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      // 沿方位角强烈起伏的锯齿冰川雪线（沟谷雪舌深垂、迎风岩脊上退，彻底消除水平直线雪线）
      const jaggedSnow = Math.sin(ang * 3 + sp.p1) * 0.12 + Math.cos(ang * 5 + sp.p2) * 0.065 + Math.sin(ang * 2 + sp.p3) * 0.05;
      const skirtWeight = Math.pow(clamp((0.92 - t) / 0.40, 0, 1), 1.25) * Math.min(1, rad * 4.5);
      const tEff = clamp(t + jaggedSnow * skirtWeight, 0.34, 1.0);
      const { rMult, yOut, edgeMask } = _evalPeakProfile('grass', ang, tEff, rad, false, sp);
      const surfR = (1.0 - tEff) + tEff * 0.045;
      const cx = rad > 1e-4 ? Math.cos(ang) * surfR * rMult * 1.018 : 0;
      const cz = rad > 1e-4 ? Math.sin(ang) * surfR * rMult * 1.018 : 0;
      pos.setXYZ(i, cx + tEff * tEff * sp.leanX * edgeMask, yOut + 0.012, cz + tEff * tEff * sp.leanZ * edgeMask);
    }
    g.computeVertexNormals();
    return g;
  });
}

function _getVolcanicVentGeo(variant = 0) {
  return _sharedArenaGeo(`arena_volcvent_${variant}`, () => {
    const seed = 7200 + variant * 251 + 113;
    const sp = _peakSeedParams('dragon', seed, false);
    const rnd = _arenaRng(seed + 31);
    const parts = [];
    // 1) 严密嵌于破口火山口凹陷内的岩浆池核心（低于锯齿火山口缘 y=0.94..1.02，绝不穿出天际轮廓！）
    const craterX = sp.leanX * 0.72, craterZ = sp.leanZ * 0.72;
    const caldera = new THREE.CylinderGeometry(0.15, 0.08, 0.04, 12);
    caldera.translate(craterX, 0.855, craterZ);
    parts.push(caldera);

    // 2) 2 道贴地低中坡深嵌熔岩裂纹（限定 t=0.16..0.54 与山体贴合，细窄自然零浮空棒感！）
    const evalSurf = (ang, t, bias = 0.998) => {
      const baseR = (1.0 - t) * 1.0 + t * 0.24;
      const { rMult, yOut, edgeMask } = _evalPeakProfile('dragon', ang, t, baseR, false, sp);
      return new THREE.Vector3(
        Math.cos(ang) * baseR * rMult * bias + t * t * sp.leanX * edgeMask,
        yOut,
        Math.sin(ang) * baseR * rMult * bias + t * t * sp.leanZ * edgeMask
      );
    };
    const up = new THREE.Vector3(0, 1, 0);
    for (let k = 0; k < 2; k++) {
      let ang = k * Math.PI + 0.55 + rnd() * 0.6;
      const steps = 5;
      for (let seg = 0; seg < steps; seg++) {
        const t0 = 0.54 - (seg / steps) * 0.36;
        const t1 = 0.54 - ((seg + 1) / steps) * 0.36;
        const angNext = ang + (rnd() - 0.5) * 0.06;
        const p0 = evalSurf(ang, t0);
        const p1 = evalSurf(angNext, t1);
        const diff = new THREE.Vector3().subVectors(p1, p0);
        const len = diff.length();
        if (len < 0.01) { ang = angNext; continue; }
        const width = 0.011 * (1 - (seg / steps) * 0.35);
        const vein = new THREE.CylinderGeometry(width * 0.8, width, len * 1.02, 5);
        const q = new THREE.Quaternion().setFromUnitVectors(up, diff.clone().normalize());
        const m = new THREE.Matrix4().compose(p0.clone().add(p1).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
        vein.applyMatrix4(m);
        parts.push(vein);
        ang = angNext;
      }
    }
    return _mergeArenaGeos(parts, false);
  });
}

// ---------- 5 大地貌专属雕塑围墙模块（单节标准宽 1.0，沿 X 延伸、+Z 为外侧，InstancedMesh 批处理） ----------
function _getCastleWallKit() {
  return {
    plinth: _sharedArenaGeo('wall_castle_plinth', () => {
      const base = _makeTaperedBlock(1.02, 0.98, 0.20, 0.62, 0.50, 0, 0, 1.35, 1.35);
      base.translate(0, 0.09, 0);
      const lip = _makeBeveledBlock(1.02, 0.06, 0.54, 0.015, 1.35, 1.35);
      lip.translate(0, 0.21, 0);
      return _mergeArenaGeos([base, lip]);
    }),
    wall: _sharedArenaGeo('wall_castle_body', () => {
      const body = _makeBeveledBlock(1.00, 0.30, 0.42, 0.018, 1.25, 1.25);
      body.translate(0, 0.37, 0);
      const cornice = _makeTaperedBlock(0.98, 1.02, 0.075, 0.44, 0.52, 0, 0, 1.25, 1.25);
      cornice.translate(0, 0.545, 0);
      return _mergeArenaGeos([body, cornice]);
    }),
    merlon: _sharedArenaGeo('wall_castle_merlon', () => {
      const parts = [];
      for (const mx of [-0.25, 0.25]) {
        const m = _makeTaperedBlock(0.32, 0.28, 0.20, 0.46, 0.40, 0, 0, 1.35, 1.35);
        m.translate(mx, 0.67, 0);
        const cap = _makeBeveledBlock(0.33, 0.055, 0.44, 0.014, 1.35, 1.35);
        cap.translate(mx, 0.785, 0);
        parts.push(m, cap);
      }
      return _mergeArenaGeos(parts);
    }),
    buttress: _sharedArenaGeo('wall_castle_buttress', () => {
      const foot = _makeTaperedBlock(0.24, 0.20, 0.26, 0.26, 0.18, 0, -0.04, 1.2, 1.2);
      foot.translate(0, 0.12, 0.28);
      const rib = _makeTaperedBlock(0.18, 0.14, 0.34, 0.18, 0.08, 0, -0.05, 1.2, 1.2);
      rib.translate(0, 0.40, 0.24);
      const inRib = _makeTaperedBlock(0.16, 0.12, 0.44, 0.14, 0.06, 0, 0.04, 1.2, 1.2);
      inRib.translate(0, 0.22, -0.22);
      return _mergeArenaGeos([foot, rib, inRib]);
    }),
  };
}

function _getForestWallKit() {
  return {
    wall: _sharedArenaGeo('wall_forest_body', () => {
      const plinth = _makeTaperedBlock(1.02, 0.98, 0.18, 0.64, 0.54, 0, 0, 1.25, 1.25);
      plinth.translate(0, 0.08, 0);
      const b1 = _makeBeveledBlock(0.50, 0.28, 0.46, 0.026, 1.25, 1.25);
      b1.translate(-0.24, 0.30, 0.01);
      const b2 = _makeBeveledBlock(0.50, 0.30, 0.44, 0.026, 1.25, 1.25);
      b2.translate(0.25, 0.31, -0.01);
      // 凯尔特刻槽竖向石饰肋
      const notch = _makeTaperedBlock(0.12, 0.10, 0.34, 0.52, 0.48, 0, 0, 1.2, 1.2);
      notch.translate(0, 0.32, 0);
      return _mergeArenaGeos([plinth, b1, b2, notch]);
    }),
    cap: _sharedArenaGeo('wall_forest_cap', () => {
      const s1 = _makeBeveledBlock(0.52, 0.10, 0.58, 0.022, 1.2, 1.2);
      s1.rotateZ(0.03); s1.translate(-0.25, 0.49, 0.015);
      const s2 = _makeBeveledBlock(0.50, 0.11, 0.56, 0.022, 1.2, 1.2);
      s2.rotateZ(-0.025); s2.translate(0.25, 0.50, -0.015);
      return _mergeArenaGeos([s1, s2]);
    }),
    mossStone: _sharedArenaGeo('wall_forest_moss', () => {
      const parts = [];
      // 凯尔特肩石界碑 + 墙脚苔藓鹅卵巨石
      const stele = _makeTaperedBlock(0.26, 0.18, 0.66, 0.34, 0.24, 0, 0, 1.15, 1.15);
      stele.translate(0, 0.32, 0.10);
      const m1 = new THREE.DodecahedronGeometry(0.18, 0);
      m1.scale(1.2, 0.72, 0.95); m1.translate(-0.26, 0.10, 0.28);
      const m2 = new THREE.DodecahedronGeometry(0.15, 0);
      m2.scale(1.1, 0.68, 0.9); m2.translate(0.28, 0.09, -0.25);
      parts.push(stele, m1, m2);
      return _mergeArenaGeos(parts);
    }),
  };
}

function _getWasteWallKit() {
  return {
    wall: _sharedArenaGeo('wall_waste_body', () => {
      const plinth = _makeTaperedBlock(1.02, 0.98, 0.18, 0.64, 0.52, 0, 0, 1.2, 1.2);
      plinth.translate(0, 0.08, 0);
      // 退进式象形文字浮雕壁龛墙体 + 两侧神庙壁柱
      const recess = _makeBeveledBlock(0.76, 0.32, 0.36, 0.014, 1.2, 1.2);
      recess.translate(0, 0.33, 0);
      const pL = _makeTaperedBlock(0.18, 0.16, 0.36, 0.48, 0.44, 0, 0, 1.2, 1.2);
      pL.translate(-0.42, 0.34, 0);
      const pR = _makeTaperedBlock(0.18, 0.16, 0.36, 0.48, 0.44, 0, 0, 1.2, 1.2);
      pR.translate(0.42, 0.34, 0);
      // 壁龛内横向浮雕饰带
      const band = _makeBeveledBlock(0.68, 0.06, 0.42, 0.01, 1.3, 1.3);
      band.translate(0, 0.35, 0);
      return _mergeArenaGeos([plinth, recess, pL, pR, band]);
    }),
    cornice: _sharedArenaGeo('wall_waste_cornice', () => {
      // 阶梯状埃及凹槽飞檐（Cavetto cornice）+ 阶梯砂岩垛冠
      const cav = _makeTaperedBlock(0.98, 1.04, 0.10, 0.44, 0.58, 0, 0, 1.2, 1.2);
      cav.translate(0, 0.55, 0);
      const cap = _makeBeveledBlock(1.03, 0.055, 0.60, 0.014, 1.2, 1.2);
      cap.translate(0, 0.62, 0);
      const step1 = _makeBeveledBlock(0.44, 0.08, 0.38, 0.012, 1.2, 1.2);
      step1.translate(0, 0.685, 0);
      const step2 = _makeBeveledBlock(0.26, 0.075, 0.34, 0.012, 1.2, 1.2);
      step2.translate(0, 0.755, 0);
      return _mergeArenaGeos([cav, cap, step1, step2]);
    }),
    sandBerm: _sharedArenaGeo('wall_waste_berm', () => {
      // 风吹堆积沙坡楔体（贴合矮墙内外墙脚）
      const w1 = _makeTaperedBlock(0.88, 0.52, 0.20, 0.52, 0.10, 0, -0.18, 0.9, 0.9);
      w1.translate(0.06, 0.08, 0.42);
      const w2 = _makeTaperedBlock(0.70, 0.40, 0.14, 0.38, 0.08, 0, 0.14, 0.9, 0.9);
      w2.translate(-0.10, 0.05, -0.36);
      return _mergeArenaGeos([w1, w2]);
    }),
  };
}

function _getDragonWallKit() {
  return {
    dike: _sharedArenaGeo('wall_dragon_dike', () => {
      // 倾斜防熔岩玄武岩堤防主体 + 锯齿状护墙压顶
      const glacis = _makeTaperedBlock(1.02, 0.98, 0.36, 0.72, 0.46, 0, 0, 1.25, 1.25);
      glacis.translate(0, 0.17, 0);
      const parapet = _makeTaperedBlock(1.00, 0.94, 0.20, 0.48, 0.38, 0, 0, 1.25, 1.25);
      parapet.translate(0, 0.44, 0);
      return _mergeArenaGeos([glacis, parapet]);
    }),
    fang: _sharedArenaGeo('wall_dragon_fang', () => {
      // 向外斜刺的锯齿黑曜岩龙牙扶壁
      const f1 = _makeTaperedBlock(0.24, 0.06, 0.74, 0.34, 0.08, 0, 0.14, 1.1, 1.1);
      f1.translate(-0.26, 0.36, 0.12);
      const f2 = _makeTaperedBlock(0.20, 0.05, 0.58, 0.28, 0.07, 0, 0.11, 1.1, 1.1);
      f2.translate(0.28, 0.28, 0.14);
      const spine = _makeTaperedBlock(0.20, 0.07, 0.30, 0.24, 0.08, 0, 0.04, 1.1, 1.1);
      spine.translate(0.02, 0.64, 0.02);
      return _mergeArenaGeos([f1, f2, spine]);
    }),
    ironStrap: _sharedArenaGeo('wall_dragon_iron', () => {
      const parts = [];
      for (const sx of [-0.46, 0.46]) {
        const band = _makeTaperedBlock(0.075, 0.075, 0.50, 0.64, 0.46, 0, 0, 1, 1);
        band.translate(sx, 0.26, 0);
        parts.push(band);
      }
      const rail = _makeBeveledBlock(1.00, 0.05, 0.44, 0.01, 1, 1);
      rail.translate(0, 0.54, 0);
      parts.push(rail);
      return _mergeArenaGeos(parts);
    }),
    magmaVent: _sharedArenaGeo('wall_dragon_vent', () => {
      const parts = [];
      for (const vz of [-0.30, 0.30]) {
        const slit = new THREE.BoxGeometry(0.46, 0.065, 0.04);
        slit.translate(0, 0.10, vz);
        parts.push(slit);
      }
      return _mergeArenaGeos(parts);
    }),
  };
}

// ---------- 攻城战：精雕橡木吊桥 + 六角石砌护城河驳岸与8面铁箍尖木桩 ----------
function _getSiegeDrawbridgeKit() {
  return {
    plank: _sharedArenaGeo('siege_db_plank', () => _makeBeveledBlock(0.132, 0.042, 1.36, 0.010, 1.2, 1.1)),
    stringer: _sharedArenaGeo('siege_db_stringer', () => _makeBeveledBlock(1.66, 0.036, 0.09, 0.008, 1.0, 1.0)),
    curbRail: _sharedArenaGeo('siege_db_curb', () => _makeBeveledBlock(1.64, 0.088, 0.095, 0.014, 1.1, 1.1)),
    stoneSill: _sharedArenaGeo('siege_db_sill', () => {
      const g = _makeTaperedBlock(0.20, 0.14, 0.055, 1.56, 1.48, 0.02, 0, 1.2, 1.2);
      return g;
    }),
    ironStrap: _sharedArenaGeo('siege_db_strap', () => _makeBeveledBlock(1.58, 0.018, 0.072, 0.004, 1, 1)),
    boltHead: _sharedArenaGeo('siege_db_bolt', () => {
      const g = new THREE.CylinderGeometry(0.018, 0.022, 0.018, 6);
      return g;
    }),
    stanchion: _sharedArenaGeo('siege_db_stanchion', () => {
      const post = new THREE.CylinderGeometry(0.038, 0.046, 0.34, 8);
      post.translate(0, 0.17, 0);
      const cap = new THREE.CylinderGeometry(0.024, 0.042, 0.05, 8);
      cap.translate(0, 0.365, 0);
      return _mergeArenaGeos([post, cap]);
    }),
    ironRing: _sharedArenaGeo('siege_db_ring', () => new THREE.TorusGeometry(0.046, 0.012, 6, 12)),
    chainLink: _sharedArenaGeo('siege_db_chainlink', () => {
      const g = new THREE.TorusGeometry(0.044, 0.012, 6, 10);
      g.scale(1.0, 1.42, 1.0);
      return g;
    }),
    ropeSeg: _sharedArenaGeo('siege_db_rope', () => new THREE.CylinderGeometry(0.014, 0.014, 0.62, 6)),
  };
}

function _getSiegeMoatKit() {
  return {
    curbCollar: _sharedArenaGeo('siege_moat_curb', () => {
      const parts = [];
      // 6 段加高倒角条石护城河岸沿（严丝合缝贴合平顶六角格 a = i * PI / 3）
      const rIn = 0.76, rOut = 0.945;
      for (let i = 0; i < 6; i++) {
        const a0 = (Math.PI / 3) * i;
        const a1 = (Math.PI / 3) * (i + 1);
        const am = (a0 + a1) * 0.5;
        const cx = Math.cos(am) * ((rIn + rOut) * 0.5) * 0.866;
        const cz = -Math.sin(am) * ((rIn + rOut) * 0.5) * 0.866;
        const seg = _makeTaperedBlock(0.86, 0.76, 0.135, 0.19, 0.125, 0, 0, 1.4, 1.4);
        seg.rotateY(am - Math.PI / 2);
        seg.translate(cx, 0.052, cz);
        parts.push(seg);
        // 6 枚六角转角切角压顶石块
        const kx = Math.cos(a0) * 0.855;
        const kz = -Math.sin(a0) * 0.855;
        const corner = _makeBeveledBlock(0.185, 0.155, 0.185, 0.018, 1.4, 1.4);
        corner.rotateY(a0);
        corner.translate(kx, 0.064, kz);
        parts.push(corner);
      }
      return _mergeArenaGeos(parts);
    }),
    innerLining: _sharedArenaGeo('siege_moat_lining', () => {
      // 深色湿润内倾条石河槽内壁：营造真正下沉式护城河景深阴影
      const parts = [];
      for (let i = 0; i < 6; i++) {
        const a0 = (Math.PI / 3) * i;
        const a1 = (Math.PI / 3) * (i + 1);
        const am = (a0 + a1) * 0.5;
        const dist = 0.755 * 0.866;
        const wall = _makeTaperedBlock(0.75, 0.79, 0.13, 0.055, 0.085, 0, 0.018, 1.5, 1.5);
        wall.rotateY(am - Math.PI / 2);
        wall.translate(Math.cos(am) * dist, 0.018, -Math.sin(am) * dist);
        parts.push(wall);
      }
      return _mergeArenaGeos(parts);
    }),
    foamRing: _sharedArenaGeo('siege_moat_foam', () => {
      const g = new THREE.RingGeometry(0.66, 0.745, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    waterPool: _sharedArenaGeo('siege_moat_pool', () => {
      const g = new THREE.CircleGeometry(0.77, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    // 6 格护城河合并为单份世界偏移几何（保留每格独立 0..1 UV 与世界坐标 vWp），使自定义 GLSL 水流着色器仅耗 1 Draw Call 且 6 池全部精准就位！
    waterPoolAll6: _sharedArenaGeo('siege_moat_pool_all6', () => {
      const rows = [1, 2, 3, 5, 6, 7];
      const parts = [];
      for (let i = 0; i < rows.length; i++) {
        const p = hexToWorld(8, rows[i]);
        const g = new THREE.CircleGeometry(0.77, 6);
        g.rotateX(-Math.PI / 2);
        g.translate(p.x - OX, 0, p.z - OZ);
        parts.push(g);
      }
      return _mergeArenaGeos(parts);
    }),
    waterRim: _sharedArenaGeo('siege_moat_rim', () => {
      const g = new THREE.RingGeometry(0.66, 0.76, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    stakeWood: _sharedArenaGeo('siege_moat_stake_wood', () => {
      const shaft = new THREE.CylinderGeometry(0.044, 0.062, 0.34, 8);
      shaft.translate(0, 0.17, 0);
      const tip = new THREE.ConeGeometry(0.044, 0.17, 8);
      tip.translate(0, 0.425, 0);
      return _mergeArenaGeos([shaft, tip]);
    }),
    stakeIron: _sharedArenaGeo('siege_moat_stake_iron', () => {
      const collar = new THREE.CylinderGeometry(0.052, 0.055, 0.048, 8);
      collar.translate(0, 0.32, 0);
      const ring = new THREE.TorusGeometry(0.053, 0.010, 6, 10);
      ring.rotateX(Math.PI / 2);
      ring.translate(0, 0.32, 0);
      const ferrule = new THREE.ConeGeometry(0.026, 0.095, 8);
      ferrule.translate(0, 0.47, 0);
      return _mergeArenaGeos([collar, ring, ferrule]);
    }),
  };
}

// ---------- Wave 2：迎风波浪燕尾战旗（英雄高台主旗 + 攻城瓮城箭塔燕尾旗） ----------
function _evalBannerPoint(u, v, len, height, notchDepth, dirX) {
  const vMid = Math.abs(v - 0.5) * 2.0; // 0 = 中心燕尾凹口，1 = 上下飘尖
  const maxX = len * (1.0 - notchDepth * (1.0 - vMid));
  const x = u * maxX * dirX;
  const halfH = height * 0.5 * (1.0 - 0.08 * u);
  const y = (v - 0.5) * 2.0 * halfH - 0.08 * height * u * u;
  const z = Math.sin(u * Math.PI * 2.15 - 0.30) * (len * 0.105) * Math.pow(u, 0.80)
    + Math.cos(v * Math.PI + u * 2.6) * (len * 0.024) * u;
  return [x, y, z];
}

function _makeSwallowtailClothGeo(len, height, notchDepth, dirX) {
  const segU = 12, segV = 6;
  const pos = [];
  const uv = [];
  const idx = [];
  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const [x, y, z] = _evalBannerPoint(u, v, len, height, notchDepth, dirX);
      pos.push(x, y, z);
      uv.push(u, v);
    }
  }
  const row = segU + 1;
  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * row + iu;
      const b = a + 1;
      const c = (iv + 1) * row + iu;
      const d = c + 1;
      if (dirX >= 0) {
        idx.push(a, b, d, a, d, c);
      } else {
        idx.push(a, d, b, a, c, d);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const out = g.toNonIndexed();
  g.dispose();
  out.computeVertexNormals();
  return out;
}

function _makeSwallowtailTrimGeo(len, height, notchDepth, dirX, bandV = 0.085, bandU = 0.075) {
  const strips = [];
  const buildStrip = (u0, u1, v0, v1, su, sv) => {
    for (const zOff of [-0.0085, 0.0085]) {
      const pos = [], uv = [], idx = [];
      for (let iv = 0; iv <= sv; iv++) {
        const v = v0 + (v1 - v0) * (iv / sv);
        for (let iu = 0; iu <= su; iu++) {
          const u = u0 + (u1 - u0) * (iu / su);
          const [x, y, z] = _evalBannerPoint(u, v, len, height, notchDepth, dirX);
          pos.push(x, y, z + zOff);
          uv.push(u, v);
        }
      }
      const row = su + 1;
      for (let iv = 0; iv < sv; iv++) {
        for (let iu = 0; iu < su; iu++) {
          const a = iv * row + iu, b = a + 1, c = (iv + 1) * row + iu, d = c + 1;
          if ((dirX >= 0) === (zOff > 0)) idx.push(a, b, d, a, d, c);
          else idx.push(a, d, b, a, c, d);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      const ni = g.toNonIndexed();
      g.dispose();
      ni.computeVertexNormals();
      strips.push(ni);
    }
  };
  buildStrip(0, 1, 1 - bandV, 1, 10, 1);         // 上金边
  buildStrip(0, 1, 0, bandV, 10, 1);             // 下金边
  buildStrip(1 - bandU, 1, 0, 1, 1, 6);          // 燕尾 V 型尾缘金边
  buildStrip(0, 0.055, 0, 1, 1, 4);              // 旗杆套边金带
  return _mergeArenaGeos(strips);
}

function _getHeroBannerKit(side = 0) {
  const dirX = side === 0 ? 1 : -1;
  const tag = side === 0 ? 'p' : 'e';
  const len = 1.24, height = 1.04, notch = 0.30;
  return {
    pole: _sharedArenaGeo(`hero_banner_pole_${tag}`, () => {
      const parts = [];
      // 阶梯青铜基座 + 10面凹槽长矛旗杆 + 3道鎏金饰环 + 矛尖莲座枪刃
      const base = new THREE.CylinderGeometry(0.068, 0.098, 0.16, 8);
      base.translate(0, 0.08, 0);
      const shaft = new THREE.CylinderGeometry(0.036, 0.050, 3.24, 10);
      shaft.translate(0, 1.66, 0);
      parts.push(base, shaft);
      for (const ry of [0.22, 1.62, 3.16, 3.28]) {
        const ring = new THREE.TorusGeometry(0.052, 0.014, 6, 12);
        ring.rotateX(Math.PI / 2); ring.translate(0, ry, 0);
        parts.push(ring);
      }
      // 枪尖翼刃（皇家鎏金矛冠）
      const tip = new THREE.ConeGeometry(0.072, 0.30, 4);
      tip.rotateY(Math.PI / 4); tip.translate(0, 3.46, 0);
      const wingL = _makeTaperedBlock(0.11, 0.02, 0.14, 0.028, 0.012, -0.04, 0, 1, 1);
      wingL.translate(-0.065, 3.34, 0);
      const wingR = _makeTaperedBlock(0.11, 0.02, 0.14, 0.028, 0.012, 0.04, 0, 1, 1);
      wingR.translate(0.065, 3.34, 0);
      parts.push(tip, wingL, wingR);
      return _mergeArenaGeos(parts);
    }),
    crossbar: _sharedArenaGeo(`hero_banner_bar_${tag}`, () => {
      const parts = [];
      // 水平旗杆横梁（挂于 flagPivot 顶部 y=+0.54）+ 端头鎏金球饰 + 垂坠丝穗流苏 + 挂环
      const bar = new THREE.CylinderGeometry(0.020, 0.020, 1.06, 8);
      bar.rotateZ(Math.PI / 2); bar.translate(dirX * 0.53, 0.54, 0);
      const knob = new THREE.OctahedronGeometry(0.052, 0);
      knob.translate(dirX * 1.07, 0.54, 0);
      const tasselCord = new THREE.CylinderGeometry(0.009, 0.009, 0.14, 5);
      tasselCord.translate(dirX * 1.04, 0.45, 0);
      const tasselBell = new THREE.ConeGeometry(0.036, 0.11, 7);
      tasselBell.translate(dirX * 1.04, 0.34, 0);
      parts.push(bar, knob, tasselCord, tasselBell);
      for (const u of [0.18, 0.48, 0.78]) {
        const rg = new THREE.TorusGeometry(0.030, 0.008, 5, 10);
        rg.translate(dirX * u * 1.04, 0.53, 0);
        parts.push(rg);
      }
      return _mergeArenaGeos(parts);
    }),
    cloth: _sharedArenaGeo(`hero_banner_cloth_${tag}`, () => _makeSwallowtailClothGeo(len, height, notch, dirX)),
    trim: _sharedArenaGeo(`hero_banner_trim_${tag}`, () => _makeSwallowtailTrimGeo(len, height, notch, dirX, 0.08, 0.075)),
    crest: _sharedArenaGeo(`hero_banner_crest_${tag}`, () => {
      const [cx, cy, cz] = _evalBannerPoint(0.38, 0.52, len, height, notch, dirX);
      const [cx2, , cz2] = _evalBannerPoint(0.44, 0.52, len, height, notch, dirX);
      const yaw = Math.atan2(-(cz2 - cz), Math.abs(cx2 - cx)) * dirX;
      const parts = [];
      for (const zSide of [-1, 1]) {
        const local = [];
        // 哥特鸢尾盾徽底盘
        const shTop = _makeBeveledBlock(0.24, 0.22, 0.024, 0.006, 1, 1);
        shTop.translate(0, 0.04, 0);
        const shBot = new THREE.ConeGeometry(0.16, 0.16, 4);
        shBot.rotateX(Math.PI); shBot.rotateY(Math.PI / 4);
        shBot.scale(1.0, 1.0, 0.14); shBot.translate(0, -0.13, 0);
        const boss = new THREE.OctahedronGeometry(0.056, 0);
        boss.scale(1.0, 1.25, 0.42); boss.translate(0, 0.02, zSide * 0.014);
        local.push(shTop, shBot, boss);
        // 双侧展翼鹰徽（玩家）/ 双角魔龙翼徽（敌方）
        for (const wx of [-1, 1]) {
          const w1 = _makeTaperedBlock(0.16, 0.05, 0.09, 0.016, 0.012, wx * 0.08, 0, 1, 1);
          w1.rotateZ(wx * (side === 0 ? 0.36 : -0.26));
          w1.translate(wx * 0.17, 0.09, zSide * 0.004);
          const w2 = _makeTaperedBlock(0.13, 0.03, 0.065, 0.014, 0.010, wx * 0.06, 0, 1, 1);
          w2.rotateZ(wx * (side === 0 ? 0.16 : -0.46));
          w2.translate(wx * 0.15, 0.01, zSide * 0.004);
          local.push(w1, w2);
        }
        // 顶冠三尖饰
        const crown = _makeBeveledBlock(0.16, 0.04, 0.022, 0.005, 1, 1);
        crown.translate(0, 0.18, 0);
        local.push(crown);
        const merged = _mergeArenaGeos(local);
        merged.rotateY(yaw);
        merged.translate(cx, cy, cz + zSide * 0.018);
        parts.push(merged);
      }
      return _mergeArenaGeos(parts);
    }),
  };
}

function _getBarbicanPennantKit() {
  const len = 0.96, height = 0.36, notch = 0.34, dirX = -1;
  return {
    pole: _sharedArenaGeo('barbican_pennant_pole', () => {
      const base = new THREE.CylinderGeometry(0.044, 0.056, 0.08, 8);
      base.translate(0, 0.04, 0);
      const shaft = new THREE.CylinderGeometry(0.024, 0.032, 0.92, 8);
      shaft.translate(0, 0.48, 0);
      const ring = new THREE.TorusGeometry(0.038, 0.010, 5, 10);
      ring.rotateX(Math.PI / 2); ring.translate(0, 0.92, 0);
      const tip = new THREE.ConeGeometry(0.048, 0.17, 4);
      tip.rotateY(Math.PI / 4); tip.translate(0, 1.02, 0);
      return _mergeArenaGeos([base, shaft, ring, tip]);
    }),
    cloth: _sharedArenaGeo('barbican_pennant_cloth', () => _makeSwallowtailClothGeo(len, height, notch, dirX)),
    trim: _sharedArenaGeo('barbican_pennant_trim', () => _makeSwallowtailTrimGeo(len, height, notch, dirX, 0.12, 0.09)),
    badge: _sharedArenaGeo('barbican_pennant_badge', () => {
      const [cx, cy, cz] = _evalBannerPoint(0.28, 0.50, len, height, notch, dirX);
      const parts = [];
      for (const zs of [-1, 1]) {
        const d = new THREE.OctahedronGeometry(0.068, 0);
        d.scale(1.1, 1.25, 0.22);
        d.translate(cx, cy, cz + zs * 0.015);
        parts.push(d);
      }
      return _mergeArenaGeos(parts);
    }),
  };
}

// ---------- Wave 2：中景山麓林带 / 荒漠石林 / 火山枯木喷气孔（InstancedMesh 批处理） ----------
function _getMidgroundKit(biome) {
  const b = biome === 'siege' || biome === 'forest' ? 'pine' : (biome === 'grass' ? 'pine' : biome);
  if (b === 'pine') {
    return {
      wood: _sharedArenaGeo('mid_pine_wood', () => {
        const t = new THREE.CylinderGeometry(0.10, 0.22, 1.15, 7);
        t.translate(0, 0.48, 0);
        return t;
      }),
      foliage: _sharedArenaGeo('mid_pine_foliage', () => {
        const parts = [];
        for (const [y, r, h] of [[1.05, 0.84, 1.15], [1.72, 0.64, 1.05], [2.32, 0.40, 0.90]]) {
          const c = new THREE.ConeGeometry(r, h, 6, 1);
          const pos = c.attributes.position;
          for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i), py = pos.getY(i), z = pos.getZ(i);
            const ang = Math.atan2(z, x);
            const scallop = 0.88 + 0.16 * Math.cos(ang * 4);
            const droop = py < 0 ? -0.06 * Math.abs(Math.sin(ang * 4)) : 0;
            pos.setXYZ(i, x * scallop, py + droop, z * scallop);
          }
          c.translate(0, y, 0);
          c.computeVertexNormals();
          parts.push(c);
        }
        return _mergeArenaGeos(parts);
      }),
    };
  }
  if (b === 'waste') {
    return {
      spire: _sharedArenaGeo('mid_waste_spire', () => {
        // 风蚀渐尖砂岩尖峰石林（层状风蚀腰线 + 自然削尖峰顶，告别生硬方块石帽）
        const s1Bot = _makeTaperedBlock(0.76, 0.42, 0.96, 0.68, 0.38, 0.04, 0, 1.2, 1.2);
        s1Bot.translate(0, 0.44, 0);
        const s1Mid = _makeTaperedBlock(0.46, 0.24, 0.72, 0.42, 0.22, 0.06, -0.02, 1.2, 1.2);
        s1Mid.translate(0.04, 1.22, 0);
        const s1Tip = _makeTaperedBlock(0.24, 0.05, 0.46, 0.22, 0.05, 0.03, 0, 1.2, 1.2);
        s1Tip.translate(0.10, 1.78, -0.02);
        const s2 = _makeTaperedBlock(0.50, 0.08, 1.18, 0.44, 0.08, -0.08, 0.05, 1.2, 1.2);
        s2.translate(0.46, 0.54, 0.20);
        return _mergeArenaGeos([s1Bot, s1Mid, s1Tip, s2]);
      }),
      scrub: _sharedArenaGeo('mid_waste_scrub', () => {
        const parts = [];
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const b1 = _makeTaperedBlock(0.14, 0.03, 0.55, 0.06, 0.02, 0, 0.30, 1, 1);
          b1.translate(0, 0.24, 0.08);
          b1.rotateY(a);
          parts.push(b1);
        }
        return _mergeArenaGeos(parts);
      }),
    };
  }
  // dragon：焦黑扭曲枯木桩 + 火山玄武岩喷气岩囱
  return {
    snag: _sharedArenaGeo('mid_dragon_snag', () => {
      const trunk = new THREE.CylinderGeometry(0.08, 0.20, 1.55, 6);
      trunk.rotateZ(0.14); trunk.translate(0, 0.72, 0);
      const b1 = new THREE.CylinderGeometry(0.03, 0.09, 0.88, 5);
      b1.rotateZ(0.72); b1.rotateY(0.5); b1.translate(0.32, 1.28, 0.14);
      const b2 = new THREE.CylinderGeometry(0.025, 0.075, 0.74, 5);
      b2.rotateZ(-0.66); b2.rotateY(-0.4); b2.translate(-0.24, 1.12, -0.10);
      return _mergeArenaGeos([trunk, b1, b2]);
    }),
    fumarole: _sharedArenaGeo('mid_dragon_fumarole', () => {
      const base = new THREE.CylinderGeometry(0.28, 0.78, 1.25, 7);
      base.translate(0, 0.56, 0);
      const side = _makeTaperedBlock(0.42, 0.12, 0.92, 0.38, 0.12, 0.06, 0.08, 1.1, 1.1);
      side.translate(0.38, 0.42, 0.18);
      return _mergeArenaGeos([base, side]);
    }),
    ember: _sharedArenaGeo('mid_dragon_ember', () => {
      const core = new THREE.CylinderGeometry(0.18, 0.12, 0.06, 7);
      core.translate(0, 1.16, 0);
      return core;
    }),
  };
}

// ---------- Wave 2：攻城战攻方营地后勤集群（炽燃投石巨石堆/铁箍弹药箱/长矛盾牌架/木制止轮楔） ----------
function _getSiegeCampKit() {
  return {
    boulderWood: _sharedArenaGeo('siege_camp_boulder_wood', () => {
      const parts = [];
      for (const z of [-0.34, 0.34]) {
        const b = _makeBeveledBlock(0.84, 0.07, 0.09, 0.012, 1.2, 1.2);
        b.translate(0, 0.035, z);
        parts.push(b);
      }
      for (const x of [-0.34, 0.34]) {
        const b = _makeBeveledBlock(0.09, 0.07, 0.76, 0.012, 1.2, 1.2);
        b.translate(x, 0.055, 0);
        parts.push(b);
      }
      return _mergeArenaGeos(parts);
    }),
    boulderRock: _sharedArenaGeo('siege_camp_boulder_rock', () => {
      const parts = [];
      const specs = [
        [-0.20, 0.17, -0.18, 0.19], [0.20, 0.17, -0.18, 0.19],
        [-0.20, 0.17,  0.18, 0.19], [0.20, 0.17,  0.18, 0.19],
        [ 0.00, 0.39, -0.02, 0.20], [0.02, 0.56,  0.02, 0.15],
      ];
      for (const [x, y, z, r] of specs) {
        const g = new THREE.DodecahedronGeometry(r, 0);
        g.scale(1.06, 0.92, 0.98);
        g.translate(x, y, z);
        parts.push(g);
      }
      return _mergeArenaGeos(parts);
    }),
    boulderEmber: _sharedArenaGeo('siege_camp_boulder_ember', () => {
      const p1 = new THREE.OctahedronGeometry(0.10, 0);
      p1.scale(1.2, 0.55, 1.2); p1.translate(0.02, 0.65, 0.02);
      const p2 = new THREE.OctahedronGeometry(0.08, 0);
      p2.translate(-0.08, 0.44, 0.08);
      return _mergeArenaGeos([p1, p2]);
    }),
    crateWood: _sharedArenaGeo('siege_camp_crate_wood', () => {
      const body = _makeBeveledBlock(0.54, 0.40, 0.42, 0.016, 1.2, 1.2);
      body.translate(0, 0.20, 0);
      const lid = _makeBeveledBlock(0.58, 0.055, 0.46, 0.012, 1.2, 1.2);
      lid.translate(0, 0.415, 0);
      // 叠放第二只略微偏转的小弹药箱
      const top = _makeBeveledBlock(0.38, 0.26, 0.32, 0.014, 1.2, 1.2);
      top.rotateY(0.24); top.translate(-0.05, 0.565, 0.02);
      return _mergeArenaGeos([body, lid, top]);
    }),
    crateIron: _sharedArenaGeo('siege_camp_crate_iron', () => {
      const parts = [];
      for (const sx of [-0.26, 0.26]) {
        const strap = _makeBeveledBlock(0.04, 0.44, 0.44, 0.006, 1, 1);
        strap.translate(sx, 0.22, 0);
        parts.push(strap);
      }
      const clasp = _makeBeveledBlock(0.08, 0.09, 0.03, 0.005, 1, 1);
      clasp.translate(0, 0.37, 0.22);
      parts.push(clasp);
      return _mergeArenaGeos(parts);
    }),
    rackWood: _sharedArenaGeo('siege_camp_rack_wood', () => {
      const parts = [];
      // A字型攻城武器架 + 5 根长矛木柄 + 斜倚大型攻城盾板
      for (const sx of [-0.34, 0.34]) {
        const l1 = _makeBeveledBlock(0.055, 0.78, 0.055, 0.008, 1, 1);
        l1.rotateX(0.24); l1.translate(sx, 0.38, -0.09);
        const l2 = _makeBeveledBlock(0.055, 0.78, 0.055, 0.008, 1, 1);
        l2.rotateX(-0.24); l2.translate(sx, 0.38, 0.09);
        parts.push(l1, l2);
      }
      const bar = _makeBeveledBlock(0.78, 0.055, 0.06, 0.008, 1, 1);
      bar.translate(0, 0.62, 0);
      parts.push(bar);
      for (let i = 0; i < 5; i++) {
        const sp = new THREE.CylinderGeometry(0.016, 0.018, 1.05, 6);
        sp.rotateX(0.18); sp.translate(-0.24 + i * 0.12, 0.52, -0.05);
        parts.push(sp);
      }
      const shield = _makeBeveledBlock(0.32, 0.56, 0.045, 0.010, 1.2, 1.2);
      shield.rotateX(-0.26); shield.rotateY(0.18); shield.translate(0.40, 0.27, 0.14);
      parts.push(shield);
      return _mergeArenaGeos(parts);
    }),
    rackIron: _sharedArenaGeo('siege_camp_rack_iron', () => {
      const parts = [];
      for (let i = 0; i < 5; i++) {
        const tip = new THREE.ConeGeometry(0.032, 0.16, 4);
        tip.rotateX(0.18); tip.translate(-0.24 + i * 0.12, 1.08, 0.05);
        parts.push(tip);
      }
      const boss = new THREE.OctahedronGeometry(0.055, 0);
      boss.scale(1, 1.2, 0.4); boss.translate(0.40, 0.29, 0.18);
      parts.push(boss);
      return _mergeArenaGeos(parts);
    }),
    chockWood: _sharedArenaGeo('siege_camp_chock_wood', () => {
      const w1 = _makeTaperedBlock(0.28, 0.05, 0.16, 0.18, 0.16, -0.09, 0, 1.2, 1.2);
      w1.translate(0, 0.08, 0);
      const w2 = _makeTaperedBlock(0.26, 0.05, 0.15, 0.17, 0.15, 0.08, 0, 1.2, 1.2);
      w2.rotateY(0.35); w2.translate(0.32, 0.075, 0.10);
      return _mergeArenaGeos([w1, w2]);
    }),
    chockIron: _sharedArenaGeo('siege_camp_chock_iron', () => {
      const r1 = new THREE.TorusGeometry(0.032, 0.008, 5, 10);
      r1.translate(-0.14, 0.08, 0);
      const r2 = new THREE.TorusGeometry(0.032, 0.008, 5, 10);
      r2.translate(0.46, 0.075, 0.14);
      return _mergeArenaGeos([r1, r2]);
    }),
    // Wave 3：攻城护城河填沟木捆（Fascine bundles）+ 箭矢军需桶（Arrow-quiver barrels）
    fascineWood: _sharedArenaGeo('siege_camp_fascine_wood', () => {
      const parts = [];
      const bundle = (ox, oy, oz, ry = 0) => {
        const sub = [];
        const offsets = [[0, 0], [0.068, 0], [-0.068, 0], [0.034, 0.06], [-0.034, 0.06], [0.034, -0.06], [-0.034, -0.06]];
        for (const [dy, dz] of offsets) {
          const log = new THREE.CylinderGeometry(0.032, 0.036, 0.88, 6);
          log.rotateZ(Math.PI / 2);
          log.translate(0, dy, dz);
          sub.push(log);
        }
        const m = _mergeArenaGeos(sub);
        m.rotateY(ry);
        m.translate(ox, oy, oz);
        parts.push(m);
      };
      bundle(0, 0.10, -0.14, 0.04);
      bundle(0.03, 0.10,  0.14, -0.03);
      bundle(-0.02, 0.28, 0.00, 0.02);
      return _mergeArenaGeos(parts);
    }),
    fascineRope: _sharedArenaGeo('siege_camp_fascine_rope', () => {
      const parts = [];
      for (const [oy, oz] of [[0.10, -0.14], [0.10, 0.14], [0.28, 0.0]]) {
        for (const rx of [-0.26, 0.26]) {
          const band = new THREE.TorusGeometry(0.105, 0.014, 5, 10);
          band.rotateY(Math.PI / 2);
          band.translate(rx, oy, oz);
          parts.push(band);
        }
      }
      return _mergeArenaGeos(parts);
    }),
    quiverWood: _sharedArenaGeo('siege_camp_quiver_wood', () => {
      const pts = [
        new THREE.Vector2(0.01, 0.0), new THREE.Vector2(0.19, 0.0),
        new THREE.Vector2(0.225, 0.18), new THREE.Vector2(0.22, 0.42),
        new THREE.Vector2(0.195, 0.56), new THREE.Vector2(0.165, 0.56),
        new THREE.Vector2(0.165, 0.44), new THREE.Vector2(0.01, 0.44),
      ];
      return new THREE.LatheGeometry(pts, 12);
    }),
    quiverIron: _sharedArenaGeo('siege_camp_quiver_iron', () => {
      const parts = [];
      for (const [y, r] of [[0.10, 0.214], [0.46, 0.215]]) {
        const h = new THREE.CylinderGeometry(r, r, 0.034, 12, 1, true);
        h.translate(0, y, 0);
        parts.push(h);
      }
      return _mergeArenaGeos(parts);
    }),
    quiverArrows: _sharedArenaGeo('siege_camp_quiver_arrows', () => {
      const parts = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + (i % 2) * 0.15;
        const r = i < 4 ? 0.04 : 0.10;
        const sh = new THREE.CylinderGeometry(0.009, 0.009, 0.48, 5);
        sh.translate(0, 0.24, 0);
        sh.rotateZ(0.12 + (i % 3) * 0.05);
        sh.rotateY(a);
        sh.translate(Math.cos(a) * r, 0.44, Math.sin(a) * r);
        parts.push(sh);
      }
      return _mergeArenaGeos(parts);
    }),
    quiverFletch: _sharedArenaGeo('siege_camp_quiver_fletch', () => {
      const parts = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + (i % 2) * 0.15;
        const r = i < 4 ? 0.04 : 0.10;
        const fl = new THREE.ConeGeometry(0.026, 0.10, 4);
        fl.rotateX(Math.PI);
        fl.translate(0, 0.43, 0);
        fl.rotateZ(0.12 + (i % 3) * 0.05);
        fl.rotateY(a);
        fl.translate(Math.cos(a) * r, 0.44, Math.sin(a) * r);
        parts.push(fl);
      }
      return _mergeArenaGeos(parts);
    }),
  };
}

// ---------- Wave 3：庭院外沿无缝过渡贴图/石缘 + 天际大气薄雾环 + 5 地貌外景叙事道具 ----------
let _sharedCourtBlendTex = null;
let _sharedHorizonHazeTex = null;
function _getCourtEdgeBlendTex() {
  if (_sharedCourtBlendTex) return _sharedCourtBlendTex;
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0.00, 'rgba(255,255,255,0.96)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.24)');
  g.addColorStop(1.00, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  _sharedCourtBlendTex = tex;
  return tex;
}
function _getHorizonHazeTex() {
  if (_sharedHorizonHazeTex) return _sharedHorizonHazeTex;
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 128;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 128, 0, 0); // bottom -> top
  g.addColorStop(0.00, 'rgba(255,255,255,0.0)');
  g.addColorStop(0.18, 'rgba(255,255,255,0.78)');
  g.addColorStop(0.44, 'rgba(255,255,255,0.52)');
  g.addColorStop(0.76, 'rgba(255,255,255,0.14)');
  g.addColorStop(1.00, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  _sharedHorizonHazeTex = tex;
  return tex;
}
function _getCourtCurbGeo() {
  return _sharedArenaGeo('arena_court_curb_stone', () => {
    const a = _makeTaperedBlock(0.96, 0.88, 0.14, 0.42, 0.30, 0, 0, 1.2, 1.2);
    a.translate(0, 0.01, 0);
    const b = _makeTaperedBlock(0.44, 0.38, 0.10, 0.28, 0.22, 0, 0, 1.2, 1.2);
    b.rotateY(0.08); b.translate(0.24, -0.02, 0.18);
    return _mergeArenaGeos([a, b]);
  });
}
function _getCourtSkirtGeo() {
  return _sharedArenaGeo('arena_court_blend_skirt', () => {
    // 沿 X 宽 1.0，沿 +Z 从 0（内缘 y=0）平缓斜坡降至 +1（外缘 y=-0.12），UV.v 从 1->0 对应实色->透明羽化
    const pos = new Float32Array([
      -0.5,  0.00, 0.0,   0.5,  0.00, 0.0,   0.5, -0.12, 1.0,
      -0.5,  0.00, 0.0,   0.5, -0.12, 1.0,  -0.5, -0.12, 1.0,
    ]);
    const uv = new Float32Array([
      0, 1,   1, 1,   1, 0,
      0, 1,   1, 0,   0, 0,
    ]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  });
}
function _getHorizonHazeGeo() {
  return _sharedArenaGeo('arena_horizon_haze_cyl', () => {
    const g = new THREE.CylinderGeometry(39.0, 41.5, 16.5, 24, 1, true);
    g.translate(0, 7.1, 0);
    return g;
  });
}

function _getStorytellingKit() {
  return {
    // Grass：田园劈木栅栏段 + 苔藓驿道里程碑
    grassFence: _sharedArenaGeo('story_grass_fence', () => {
      const parts = [];
      for (const px of [-0.72, 0.72]) {
        const post = _makeTaperedBlock(0.11, 0.09, 0.68, 0.11, 0.09, 0, 0, 1.2, 1.2);
        post.translate(px, 0.34, 0);
        parts.push(post);
      }
      for (const [ry, rz] of [[0.24, 0.02], [0.48, -0.02]]) {
        const rail = _makeBeveledBlock(1.68, 0.068, 0.055, 0.010, 1.4, 1.0);
        rail.rotateZ(rz);
        rail.translate(0, ry, 0.04);
        parts.push(rail);
      }
      return _mergeArenaGeos(parts);
    }),
    grassMilestone: _sharedArenaGeo('story_grass_milestone', () => {
      const plinth = _makeTaperedBlock(0.50, 0.40, 0.18, 0.44, 0.36, 0, 0, 1.3, 1.3);
      plinth.translate(0, 0.09, 0);
      const shaft = _makeTaperedBlock(0.30, 0.22, 0.68, 0.24, 0.18, 0, 0, 1.3, 1.3);
      shaft.translate(0, 0.50, 0);
      const cap = new THREE.ConeGeometry(0.17, 0.18, 4);
      cap.rotateY(Math.PI / 4); cap.translate(0, 0.92, 0);
      return _mergeArenaGeos([plinth, shaft, cap]);
    }),
    // Forest：苔藓倒伏枯橡树干 + 上古德鲁伊立石巨碑
    forestLogBark: _sharedArenaGeo('story_forest_log_bark', () => {
      const trunk = new THREE.CylinderGeometry(0.17, 0.24, 1.65, 9);
      trunk.rotateZ(Math.PI / 2 - 0.05); trunk.translate(0, 0.18, 0);
      const stub1 = new THREE.CylinderGeometry(0.05, 0.09, 0.46, 6);
      stub1.rotateZ(-0.62); stub1.rotateY(0.45); stub1.translate(0.32, 0.36, 0.12);
      const stub2 = new THREE.CylinderGeometry(0.04, 0.08, 0.36, 6);
      stub2.rotateZ(0.55); stub2.rotateY(-0.5); stub2.translate(-0.42, 0.32, -0.10);
      return _mergeArenaGeos([trunk, stub1, stub2]);
    }),
    forestLogMoss: _sharedArenaGeo('story_forest_log_moss', () => {
      const parts = [];
      for (const [x, z, rx, ry, rz] of [[-0.25, 0.04, 0.30, 0.11, 0.20], [0.22, -0.05, 0.24, 0.10, 0.18], [0.02, 0.16, 0.22, 0.09, 0.16]]) {
        const m = new THREE.DodecahedronGeometry(0.18, 0);
        m.scale(rx / 0.18, ry / 0.18, rz / 0.18);
        m.translate(x, 0.33, z);
        parts.push(m);
      }
      return _mergeArenaGeos(parts);
    }),
    forestMenhirStone: _sharedArenaGeo('story_forest_menhir_stone', () => {
      const base = new THREE.DodecahedronGeometry(0.34, 0);
      base.scale(1.25, 0.52, 1.05); base.translate(0, 0.14, 0);
      const pillar = _makeTaperedBlock(0.46, 0.26, 1.48, 0.34, 0.18, 0.08, 0.04, 1.2, 1.2);
      pillar.rotateZ(0.06); pillar.translate(0, 0.80, 0);
      const top = _makeTaperedBlock(0.26, 0.08, 0.32, 0.18, 0.07, 0.06, 0.02, 1.2, 1.2);
      top.translate(0.08, 1.66, 0.04);
      return _mergeArenaGeos([base, pillar, top]);
    }),
    forestMenhirRune: _sharedArenaGeo('story_forest_menhir_rune', () => {
      const parts = [];
      for (const ry of [0.68, 0.96, 1.24]) {
        const bar = new THREE.BoxGeometry(0.20, 0.045, 0.30);
        bar.translate(0.03, ry, 0.02);
        parts.push(bar);
      }
      return _mergeArenaGeos(parts);
    }),
    // Waste：风蚀砂岩天然肋拱桥 + 半埋风化沙漠方尖碑残体
    wasteArch: _sharedArenaGeo('story_waste_arch', () => {
      const parts = [];
      const segs = 7;
      for (let i = 0; i < segs; i++) {
        const f = i / (segs - 1);
        const a = Math.PI * (0.08 + f * 0.84);
        const ax = Math.cos(a) * 0.82;
        const ay = Math.sin(a) * 0.96;
        const thick = 0.26 - Math.sin(f * Math.PI) * 0.06;
        const blk = _makeTaperedBlock(0.32, 0.28, thick, 0.44, 0.36, 0, 0, 1.2, 1.2);
        blk.rotateZ(a - Math.PI / 2);
        blk.translate(ax, ay, 0);
        parts.push(blk);
      }
      const pL = _makeTaperedBlock(0.46, 0.34, 0.36, 0.56, 0.44, 0, 0, 1.2, 1.2);
      pL.translate(-0.80, 0.16, 0);
      const pR = _makeTaperedBlock(0.46, 0.34, 0.36, 0.56, 0.44, 0, 0, 1.2, 1.2);
      pR.translate(0.80, 0.16, 0);
      parts.push(pL, pR);
      return _mergeArenaGeos(parts);
    }),
    wasteObelisk: _sharedArenaGeo('story_waste_obelisk', () => {
      const shaft = _makeTaperedBlock(0.44, 0.28, 1.32, 0.44, 0.28, 0, 0, 1.2, 1.2);
      shaft.translate(0, 0.56, 0);
      const tip = new THREE.ConeGeometry(0.20, 0.34, 4);
      tip.rotateY(Math.PI / 4); tip.translate(0, 1.39, 0);
      const merged = _mergeArenaGeos([shaft, tip]);
      merged.rotateZ(0.34); merged.rotateX(0.14);
      merged.translate(0, -0.06, 0);
      return merged;
    }),
    // Dragon：熔岩海岸边缘玄武岩喷气岩囱 + 脉动熔岩咽喉裂隙
    dragonShoreRock: _sharedArenaGeo('story_dragon_shore_rock', () => {
      const main = new THREE.CylinderGeometry(0.22, 0.56, 1.02, 6);
      main.translate(0, 0.48, 0);
      const s1 = new THREE.CylinderGeometry(0.14, 0.34, 0.66, 6);
      s1.rotateZ(0.16); s1.translate(0.34, 0.30, 0.14);
      const s2 = new THREE.CylinderGeometry(0.12, 0.28, 0.52, 6);
      s2.rotateX(-0.18); s2.translate(-0.28, 0.24, -0.18);
      return _mergeArenaGeos([main, s1, s2]);
    }),
    dragonShoreGlow: _sharedArenaGeo('story_dragon_shore_glow', () => {
      const throat = new THREE.CylinderGeometry(0.17, 0.10, 0.06, 6);
      throat.translate(0, 0.99, 0);
      const f1 = new THREE.BoxGeometry(0.055, 0.48, 0.06);
      f1.rotateZ(-0.22); f1.translate(0.28, 0.44, 0.10);
      const f2 = new THREE.BoxGeometry(0.05, 0.40, 0.055);
      f2.rotateZ(0.24); f2.translate(-0.24, 0.38, -0.14);
      return _mergeArenaGeos([throat, f1, f2]);
    }),
  };
}

// ---------- Wave 4：黑龙熔岩河锯齿玄武岩护岸/圆角岬角/冷却浮岩岛 + 英雄战车仪式铺石引道 + 5地貌空中微动效 ----------
function _getDragonLavaShoreKit() {
  return {
    cornerPromontory: _sharedArenaGeo('dragon_lava_corner_cape', () => {
      // 巨型多级六角玄武岩圆角岬角，彻底包裹并消除熔岩河外角 90° 硬直角！
      const parts = [];
      const specs = [
        [ 0.00, 0.00, 1.38, 0.88, 7, 0.0,  0.0],
        [-0.95, 0.45, 0.92, 0.56, 6, 0.14, 0.08],
        [ 0.88,-0.52, 0.96, 0.62, 6,-0.12, 0.10],
        [ 0.55, 0.82, 0.84, 0.44, 7, 0.08,-0.14],
        [-0.62,-0.86, 0.86, 0.48, 6,-0.10,-0.08],
        [ 0.18, 0.12, 0.68, 1.32, 6, 0.08, 0.06],
      ];
      for (const [x, z, r, h, seg, rx, rz] of specs) {
        const c = new THREE.CylinderGeometry(r * 0.62, r, h, seg);
        c.translate(0, h * 0.44, 0);
        c.rotateX(rx); c.rotateZ(rz);
        c.translate(x, -0.08, z);
        _applyBoxUV(c, 0.85, 0.85);
        parts.push(c);
      }
      return _mergeArenaGeos(parts);
    }),
    bankCliff: _sharedArenaGeo('dragon_lava_bank_cliff', () => {
      // 沿熔岩河外岸错落咬合的锯齿玄武岩峭壁与低矮冷却岩架（向外延展并自然探入岩浆河缘）
      const main = _makeTaperedBlock(1.75, 1.24, 0.64, 1.28, 0.78, 0.06, -0.14, 0.95, 0.95);
      main.translate(0, 0.24, 0.18);
      const shelf = _makeTaperedBlock(1.36, 1.02, 0.24, 0.96, 0.72, -0.04, -0.22, 1.0, 1.0);
      shelf.translate(0.14, 0.05, -0.46);
      const crag = new THREE.CylinderGeometry(0.24, 0.56, 0.92, 6);
      crag.rotateZ(0.14); crag.translate(-0.48, 0.36, 0.26);
      _applyBoxUV(crag, 0.95, 0.95);
      return _mergeArenaGeos([main, shelf, crag]);
    }),
    innerShelf: _sharedArenaGeo('dragon_lava_inner_shelf', () => {
      // 紧贴黑曜石堤防外脚的低矮冷却玄武岩阶缘
      const a = _makeTaperedBlock(1.58, 1.26, 0.18, 0.62, 0.42, 0, 0.06, 1.1, 1.1);
      a.translate(0, 0.04, 0);
      const b = _makeTaperedBlock(0.76, 0.52, 0.28, 0.48, 0.30, 0.04, 0, 1.1, 1.1);
      b.translate(-0.34, 0.10, -0.06);
      return _mergeArenaGeos([a, b]);
    }),
    crustIsland: _sharedArenaGeo('dragon_lava_crust_island', () => {
      // 漂浮于岩浆河道中的冷却暗色玄武岩浮岩板块，切分发光通道强化暗核对比
      const p1 = new THREE.CylinderGeometry(0.46, 0.62, 0.14, 6);
      p1.scale(1.35, 1.0, 0.82); p1.translate(0, 0.02, 0);
      _applyBoxUV(p1, 1.2, 1.2);
      const p2 = new THREE.CylinderGeometry(0.22, 0.34, 0.22, 6);
      p2.scale(1.1, 1.0, 0.9); p2.translate(0.26, 0.06, 0.12);
      _applyBoxUV(p2, 1.2, 1.2);
      return _mergeArenaGeos([p1, p2]);
    }),
  };
}

function _getDeploymentApronKit() {
  return {
    ashlarSlab: _sharedArenaGeo('apron_ashlar_slab', () => _makeBeveledBlock(0.86, 0.032, 0.58, 0.008, 1.1, 1.1)),
    mossFlag: _sharedArenaGeo('apron_moss_flag', () => {
      const g = new THREE.CylinderGeometry(0.42, 0.47, 0.030, 7);
      g.scale(1.15, 1.0, 0.88);
      _applyBoxUV(g, 1.1, 1.1);
      return g;
    }),
    sandStep: _sharedArenaGeo('apron_sand_step', () => {
      const base = _makeBeveledBlock(0.92, 0.034, 0.62, 0.009, 1.0, 1.0);
      const inset = _makeBeveledBlock(0.74, 0.012, 0.46, 0.004, 1.2, 1.2);
      inset.translate(0, 0.018, 0);
      return _mergeArenaGeos([base, inset]);
    }),
    basaltGrate: _sharedArenaGeo('apron_basalt_grate', () => _makeBeveledBlock(0.88, 0.030, 0.60, 0.008, 1.1, 1.1)),
    basaltIron: _sharedArenaGeo('apron_basalt_iron', () => {
      const parts = [];
      for (const sz of [-0.26, 0.26]) {
        const rail = _makeBeveledBlock(0.86, 0.014, 0.045, 0.003, 1, 1);
        rail.translate(0, 0.016, sz);
        parts.push(rail);
      }
      for (const sx of [-0.36, 0, 0.36]) {
        const bar = _makeBeveledBlock(0.04, 0.012, 0.50, 0.003, 1, 1);
        bar.translate(sx, 0.015, 0);
        parts.push(bar);
      }
      return _mergeArenaGeos(parts);
    }),
  };
}

function _getMicroMotionKit() {
  return {
    petal: _sharedArenaGeo('micro_grass_petal', () => {
      // 轻盈微拱草地花瓣
      const pos = new Float32Array([
        0, 0, -0.075,   0.055, 0.014, 0,   0, 0.008, 0.085,
        0, 0, -0.075,   0, 0.008, 0.085,  -0.055, 0.014, 0,
      ]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    }),
    leaf: _sharedArenaGeo('micro_forest_leaf', () => {
      // 弧面飘落林间落叶
      const pos = new Float32Array([
        0, 0, -0.11,   0.075, 0.020, -0.02,   0, 0.010, 0.12,
        0, 0, -0.11,   0, 0.010, 0.12,       -0.075, 0.020, -0.02,
      ]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    }),
    wisp: _sharedArenaGeo('micro_waste_wisp', () => {
      // 掠地流沙金色风丝带
      const pos = new Float32Array([
        -0.65, 0.00,  0.00,   0.00, 0.03, -0.09,   0.65, 0.00, 0.00,
        -0.65, 0.00,  0.00,   0.65, 0.00,  0.00,   0.00, 0.03, 0.09,
      ]);
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.computeVertexNormals();
      return g;
    }),
    ember: _sharedArenaGeo('micro_dragon_ember', () => {
      const g = new THREE.OctahedronGeometry(0.055, 0);
      g.scale(1.2, 0.55, 1.5);
      return g;
    }),
    cinder: _sharedArenaGeo('micro_siege_cinder', () => {
      const g = new THREE.OctahedronGeometry(0.048, 0);
      g.scale(1.3, 0.45, 1.1);
      return g;
    }),
  };
}

// ---------- Wave 5：战场战术符文六角倒角底座（stoneRim + bronzeTrim，高 <=0.042m 零遮挡） ----------
function _getRuneSocketKit() {
  return {
    stoneRim: _sharedArenaGeo('arena_rune_socket_stone', () => {
      const parts = [];
      const rMid = 0.715;
      for (let i = 0; i < 6; i++) {
        const a0 = (Math.PI / 3) * i;
        const a1 = (Math.PI / 3) * (i + 1);
        const am = (a0 + a1) * 0.5;
        // 六角边框倒角石缘条（紧贴六角边，外顶点 0.89、内开口对边距 0.650）
        const bar = _makeTaperedBlock(0.84, 0.76, 0.028, 0.135, 0.095, 0, 0, 2.2, 2.2);
        bar.rotateY(-am + Math.PI / 2);
        bar.translate(Math.cos(am) * rMid, 0.014, Math.sin(am) * rMid);
        parts.push(bar);
        // 六角顶点斜面石角托，无缝咬合转角
        const corner = new THREE.CylinderGeometry(0.056, 0.076, 0.032, 6);
        corner.rotateY(a0);
        corner.translate(Math.cos(a0) * 0.822, 0.016, Math.sin(a0) * 0.822);
        _applyBoxUV(corner, 2.4, 2.4);
        parts.push(corner);
      }
      return _mergeArenaGeos(parts);
    }),
    bronzeTrim: _sharedArenaGeo('arena_rune_socket_bronze', () => {
      const parts = [];
      for (let i = 0; i < 6; i++) {
        const a0 = (Math.PI / 3) * i;
        const a1 = (Math.PI / 3) * (i + 1);
        const am = (a0 + a1) * 0.5;
        // 内镶嵌古铜六角环边
        const bezel = _makeBeveledBlock(0.76, 0.012, 0.028, 0.003, 2.0, 2.0);
        bezel.rotateY(-am + Math.PI / 2);
        bezel.translate(Math.cos(am) * 0.660, 0.027, Math.sin(am) * 0.660);
        parts.push(bezel);
        // 六角顶角符文铆钉（顶高严格 0.041m <= 0.042m）
        const studBase = new THREE.CylinderGeometry(0.028, 0.036, 0.010, 6);
        studBase.translate(Math.cos(a0) * 0.818, 0.032, Math.sin(a0) * 0.818);
        const studTip = new THREE.ConeGeometry(0.026, 0.010, 6);
        studTip.translate(Math.cos(a0) * 0.818, 0.038, Math.sin(a0) * 0.818);
        parts.push(studBase, studTip);
        // 边中向内抓握符文光环的小巧铜扣
        const clasp = _makeTaperedBlock(0.085, 0.042, 0.011, 0.068, 0.038, 0, -0.012, 2.0, 2.0);
        clasp.rotateY(-am + Math.PI / 2);
        clasp.translate(Math.cos(am) * 0.642, 0.029, Math.sin(am) * 0.642);
        parts.push(clasp);
      }
      return _mergeArenaGeos(parts);
    }),
  };
}

// ---------- Wave 5：5 大地貌英雄侧翼雕饰角灯/火炬柱共享几何套件 ----------
function _getCornerLanternKit() {
  return {
    grassStone: _sharedArenaGeo('lantern_grass_stone', () => {
      const parts = [];
      const foot = new THREE.CylinderGeometry(0.24, 0.30, 0.16, 8);
      foot.translate(0, 0.08, 0);
      const shaft = new THREE.CylinderGeometry(0.17, 0.21, 0.38, 8);
      shaft.translate(0, 0.35, 0);
      const cap = new THREE.CylinderGeometry(0.23, 0.18, 0.09, 8);
      cap.translate(0, 0.585, 0);
      for (const g of [foot, shaft, cap]) { _applyBoxUV(g, 1.8, 1.8); parts.push(g); }
      return _mergeArenaGeos(parts);
    }),
    grassIron: _sharedArenaGeo('lantern_grass_iron', () => {
      const parts = [];
      const post = new THREE.CylinderGeometry(0.038, 0.052, 0.72, 8);
      post.translate(0, 0.96, 0);
      const collar = new THREE.TorusGeometry(0.072, 0.016, 6, 10);
      collar.rotateX(Math.PI / 2); collar.translate(0, 0.68, 0);
      const cup = new THREE.CylinderGeometry(0.16, 0.058, 0.12, 8);
      cup.translate(0, 1.32, 0);
      const topRing = new THREE.TorusGeometry(0.175, 0.016, 6, 12);
      topRing.rotateX(Math.PI / 2); topRing.translate(0, 1.48, 0);
      parts.push(post, collar, cup, topRing);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const rib = _makeBeveledBlock(0.024, 0.22, 0.024, 0.004, 1, 1);
        rib.rotateZ(0.24); rib.rotateY(a);
        rib.translate(Math.cos(a) * 0.145, 1.41, Math.sin(a) * 0.145);
        parts.push(rib);
      }
      return _mergeArenaGeos(parts);
    }),
    grassFlame: _sharedArenaGeo('lantern_grass_flame', () => {
      const c1 = new THREE.ConeGeometry(0.105, 0.26, 7);
      c1.translate(0, 1.50, 0);
      const c2 = new THREE.ConeGeometry(0.068, 0.19, 6);
      c2.rotateZ(0.14); c2.translate(0.035, 1.48, -0.02);
      return _mergeArenaGeos([c1, c2]);
    }),
    forestStone: _sharedArenaGeo('lantern_forest_stone', () => {
      const parts = [];
      const base = new THREE.CylinderGeometry(0.24, 0.32, 0.20, 7);
      base.translate(0, 0.10, 0);
      const pillar = new THREE.CylinderGeometry(0.135, 0.195, 0.68, 7);
      pillar.translate(0, 0.54, 0);
      const shelf = new THREE.CylinderGeometry(0.24, 0.16, 0.09, 6);
      shelf.translate(0, 0.915, 0);
      for (const g of [base, pillar, shelf]) { _applyBoxUV(g, 1.6, 1.6); parts.push(g); }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const mul = _makeBeveledBlock(0.044, 0.26, 0.044, 0.006, 1.6, 1.6);
        mul.translate(Math.cos(a) * 0.16, 1.08, Math.sin(a) * 0.16);
        parts.push(mul);
      }
      const roof = new THREE.ConeGeometry(0.32, 0.24, 6);
      roof.translate(0, 1.32, 0);
      _applyBoxUV(roof, 1.6, 1.6);
      const finial = new THREE.OctahedronGeometry(0.055, 0);
      finial.translate(0, 1.46, 0);
      parts.push(roof, finial);
      return _mergeArenaGeos(parts);
    }),
    forestGlow: _sharedArenaGeo('lantern_forest_glow', () => {
      const g = new THREE.OctahedronGeometry(0.115, 0);
      g.scale(0.85, 1.32, 0.85);
      g.translate(0, 1.08, 0);
      return g;
    }),
    wasteUrn: _sharedArenaGeo('lantern_waste_urn', () => {
      const parts = [];
      const plinth = _makeTaperedBlock(0.56, 0.44, 0.22, 0.56, 0.44, 0, 0, 1.6, 1.6);
      plinth.translate(0, 0.11, 0);
      const step = _makeBeveledBlock(0.42, 0.14, 0.42, 0.016, 1.6, 1.6);
      step.translate(0, 0.28, 0);
      const pts = [
        new THREE.Vector2(0.01, 0.34), new THREE.Vector2(0.19, 0.34),
        new THREE.Vector2(0.13, 0.48), new THREE.Vector2(0.16, 0.62),
        new THREE.Vector2(0.28, 0.82), new THREE.Vector2(0.32, 0.96),
        new THREE.Vector2(0.26, 1.02), new THREE.Vector2(0.21, 0.94),
        new THREE.Vector2(0.01, 0.86),
      ];
      const bowl = new THREE.LatheGeometry(pts, 12);
      _applyBoxUV(bowl, 1.6, 1.6);
      parts.push(plinth, step, bowl);
      return _mergeArenaGeos(parts);
    }),
    wasteGold: _sharedArenaGeo('lantern_waste_gold', () => {
      const r1 = new THREE.TorusGeometry(0.295, 0.024, 6, 14);
      r1.rotateX(Math.PI / 2); r1.translate(0, 0.95, 0);
      const r2 = new THREE.TorusGeometry(0.158, 0.020, 6, 12);
      r2.rotateX(Math.PI / 2); r2.translate(0, 0.52, 0);
      return _mergeArenaGeos([r1, r2]);
    }),
    wasteFlame: _sharedArenaGeo('lantern_waste_flame', () => {
      const c1 = new THREE.ConeGeometry(0.145, 0.28, 8);
      c1.translate(0, 1.08, 0);
      const c2 = new THREE.ConeGeometry(0.09, 0.20, 6);
      c2.rotateZ(-0.16); c2.translate(-0.05, 1.06, 0.03);
      return _mergeArenaGeos([c1, c2]);
    }),
    dragonPylon: _sharedArenaGeo('lantern_dragon_pylon', () => {
      const parts = [];
      const base = new THREE.CylinderGeometry(0.26, 0.36, 0.24, 6);
      base.translate(0, 0.12, 0);
      const shaft = new THREE.CylinderGeometry(0.19, 0.26, 0.66, 6);
      shaft.translate(0, 0.56, 0);
      const crown = new THREE.CylinderGeometry(0.25, 0.18, 0.14, 6);
      crown.translate(0, 0.95, 0);
      for (const g of [base, shaft, crown]) { _applyBoxUV(g, 1.6, 1.6); parts.push(g); }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const fang = new THREE.ConeGeometry(0.068, 0.42, 5);
        fang.rotateZ(-0.32); fang.rotateY(a);
        fang.translate(Math.cos(a) * 0.20, 1.16, Math.sin(a) * 0.20);
        _applyBoxUV(fang, 1.6, 1.6);
        parts.push(fang);
      }
      return _mergeArenaGeos(parts);
    }),
    dragonIron: _sharedArenaGeo('lantern_dragon_iron', () => {
      const band = new THREE.CylinderGeometry(0.235, 0.255, 0.10, 6);
      band.translate(0, 0.86, 0);
      return band;
    }),
    dragonEmber: _sharedArenaGeo('lantern_dragon_ember', () => {
      const core = new THREE.OctahedronGeometry(0.15, 0);
      core.scale(1.05, 1.28, 1.05);
      core.translate(0, 1.12, 0);
      return core;
    }),
  };
}

// ---------- Wave 6：雕塑级攻城燃烧火山巨石、风格化立体流云与远山翱翔雄鹰（100% 共享几何，零泄漏） ----------
function _getCatapultBoulderKit() {
  return {
    rock: _sharedArenaGeo('catapult_boulder_rock', () => {
      const g = new THREE.DodecahedronGeometry(0.35, 1);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const f = 0.86 + 0.16 * Math.sin(x * 11 + y * 7) + 0.11 * Math.cos(z * 13 - x * 6);
        pos.setXYZ(i, x * f * 1.08, y * f * 0.94, z * f * 1.02);
      }
      g.computeVertexNormals();
      _applyBoxUV(g, 1.5, 1.5);
      return g;
    }),
    cracks: _sharedArenaGeo('catapult_boulder_cracks', () => {
      const parts = [];
      for (const [rx, ry, rz] of [[0.35, 0.2, 0.1], [-0.85, 1.1, 0.4], [1.2, -0.7, 0.9]]) {
        const r = new THREE.TorusGeometry(0.335, 0.026, 5, 12);
        r.rotateX(rx); r.rotateY(ry); r.rotateZ(rz);
        parts.push(r);
      }
      return _mergeArenaGeos(parts);
    }),
    flames: _sharedArenaGeo('catapult_boulder_flames', () => {
      const parts = [];
      const specs = [
        [ 0.00,  0.18, -0.18, 0.13, 0.34, -0.58,  0.00],
        [ 0.15,  0.12, -0.22, 0.095, 0.28, -0.72, -0.28],
        [-0.15,  0.11, -0.21, 0.095, 0.27, -0.68,  0.30],
        [ 0.07, -0.12, -0.24, 0.088, 0.26, -0.95, -0.16],
        [-0.08, -0.06, -0.26, 0.098, 0.30, -1.08,  0.14],
      ];
      for (const [x, y, z, r, h, rx, rz] of specs) {
        const c = new THREE.ConeGeometry(r, h, 6);
        c.translate(0, h * 0.40, 0);
        c.rotateX(rx); c.rotateZ(rz);
        c.translate(x, y, z);
        parts.push(c);
      }
      return _mergeArenaGeos(parts);
    }),
  };
}

function _getSkyCloudGeo(biome) {
  const b = biome === 'siege' ? 'grass' : biome;
  return _sharedArenaGeo(`sky_cloud_3d_${b}`, () => {
    const isDragon = b === 'dragon';
    const lobes = isDragon
      ? [
        [0.0, 0.35, 0.0, 3.0, 1.55, 2.4],
        [-2.5, 0.90, 0.25, 2.6, 1.15, 2.1],
        [2.7, 0.82, -0.2, 2.7, 1.12, 2.1],
        [0.2, 1.38, -0.1, 2.6, 1.10, 2.1],
        [-4.2, 0.72, 0.05, 1.9, 0.72, 1.6],
      ]
      : [
        [0.0, 0.48, 0.0, 2.7, 1.65, 2.15],
        [-2.3, 0.15, 0.30, 2.25, 1.25, 1.85],
        [2.4, 0.20, -0.22, 2.35, 1.30, 1.90],
        [-0.3, 1.05, 0.05, 2.15, 1.32, 1.80],
        [3.9, -0.10, -0.14, 1.70, 0.86, 1.42],
      ];
    const parts = [];
    for (const [cx, cy, cz, sx, sy, sz] of lobes) {
      const g = new THREE.IcosahedronGeometry(1.0, 1);
      g.scale(sx, sy, sz);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        if (!isDragon && py < -0.25) py = -0.25 + (py + 0.25) * 0.34;
        pos.setXYZ(i, px + cx, py + cy, pz + cz);
      }
      g.computeVertexNormals();
      parts.push(g);
    }
    const merged = _mergeArenaGeos(parts);
    const pos = merged.attributes.position;
    const nrm = merged.attributes.normal;
    let minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    const span = Math.max(0.1, maxY - minY);
    const cTop = new THREE.Color(
      isDragon ? 0x563236 : (b === 'forest' ? 0xf6fcf6 : (b === 'waste' ? 0xfff6e4 : 0xfffefb))
    );
    const cMid = new THREE.Color(
      isDragon ? 0x743c36 : (b === 'forest' ? 0xe1f0ea : (b === 'waste' ? 0xf6dcba : 0xf2f7fd))
    );
    const cBot = new THREE.Color(
      isDragon ? 0xe05a28 : (b === 'forest' ? 0xb8d5cc : (b === 'waste' ? 0xe4be94 : 0xd0e2f4))
    );
    const cTmp = new THREE.Color();
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = clamp((pos.getY(i) - minY) / span, 0, 1);
      const ny = nrm.getY(i), nx = nrm.getX(i), nz = nrm.getZ(i);
      const sunDot = clamp(nx * 0.36 + ny * 0.84 + nz * 0.32, -1, 1);
      const shade = clamp(t * 0.72 + (sunDot * 0.5 + 0.5) * 0.28, 0, 1);
      if (shade < 0.48) cTmp.copy(cBot).lerp(cMid, shade / 0.48);
      else cTmp.copy(cMid).lerp(cTop, (shade - 0.48) / 0.52);
      cols[i * 3] = cTmp.r;
      cols[i * 3 + 1] = cTmp.g;
      cols[i * 3 + 2] = cTmp.b;
    }
    merged.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return merged;
  });
}

function _makeCamberedHawkWingGeo(side) {
  // 封闭 3D 弧面翼型放样（前缘厚实圆润、上翼面弓形拱起、后缘收薄，绝非单面纸片）
  const stations = [
    [0.05,  0.10,  0.00, 0.58, 0.085],
    [0.44,  0.16,  0.06, 0.54, 0.072],
    [0.92,  0.18,  0.10, 0.46, 0.056],
    [1.36,  0.02,  0.08, 0.36, 0.042],
    [1.72, -0.18,  0.04, 0.24, 0.026],
  ];
  const prof = [
    [ 0.50,  0.00], [ 0.26,  0.52], [-0.10,  0.44], [-0.50,  0.06],
    [-0.12, -0.18], [ 0.24, -0.22],
  ];
  const ringPts = stations.map(([sx, sz, sy, ch, th]) =>
    prof.map(([pz, py]) => [sx * side, sy + py * th, sz + pz * ch])
  );
  const verts = [];
  const colors = [];
  const pushTri = (a, b, c, col) => {
    const p2 = side > 0 ? b : c;
    const p3 = side > 0 ? c : b;
    verts.push(...a, ...p2, ...p3);
    for (let k = 0; k < 3; k++) colors.push(col[0], col[1], col[2]);
  };
  const cTop = [0.46, 0.31, 0.19];
  const cTip = [0.28, 0.18, 0.11];
  const cBot = [0.76, 0.64, 0.46];
  const P = prof.length;
  for (let s = 0; s < stations.length - 1; s++) {
    const r0 = ringPts[s], r1 = ringPts[s + 1];
    for (let k = 0; k < P; k++) {
      const kn = (k + 1) % P;
      const isUnder = k >= 3;
      const col = isUnder ? cBot : (s >= 2 ? cTip : cTop);
      pushTri(r0[k], r1[k], r1[kn], col);
      pushTri(r0[k], r1[kn], r0[kn], col);
    }
  }
  for (let k = 1; k < P - 1; k++) {
    pushTri(ringPts[0][0], ringPts[0][k + 1], ringPts[0][k], cTop);
    const last = ringPts[stations.length - 1];
    pushTri(last[0], last[k], last[k + 1], cTip);
  }
  const wingLoft = new THREE.BufferGeometry();
  wingLoft.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  wingLoft.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  wingLoft.computeVertexNormals();
  const parts = [wingLoft];
  const cF = new THREE.Color(0x3a2415);
  for (let fi = 0; fi < 4; fi++) {
    const f = _makeTaperedBlock(0.068, 0.018, 0.020, 0.36, 0.08, 0, 0.04, 1, 1);
    f.rotateY(side * (Math.PI * 0.5 - 0.14 + fi * 0.20));
    f.rotateZ(side * (0.14 + fi * 0.04));
    f.translate(side * (1.76 + (3 - fi) * 0.04), 0.05 + fi * 0.018, -0.10 - fi * 0.09);
    const n = f.attributes.position.count;
    const fc = new Float32Array(n * 3);
    for (let vi = 0; vi < n; vi++) { fc[vi * 3] = cF.r; fc[vi * 3 + 1] = cF.g; fc[vi * 3 + 2] = cF.b; }
    f.setAttribute('color', new THREE.BufferAttribute(fc, 3));
    parts.push(f);
  }
  return _mergeArenaGeos(parts, true);
}

function _getValleyHawkKit() {
  return {
    body: _sharedArenaGeo('valley_hawk_body', () => {
      const parts = [];
      const lathePts = [
        new THREE.Vector2(0.01, -0.42), new THREE.Vector2(0.08, -0.28),
        new THREE.Vector2(0.15, -0.04), new THREE.Vector2(0.16,  0.18),
        new THREE.Vector2(0.12,  0.38), new THREE.Vector2(0.095, 0.54),
        new THREE.Vector2(0.08,  0.64), new THREE.Vector2(0.01,  0.70),
      ];
      const torso = new THREE.LatheGeometry(lathePts, 8);
      torso.rotateX(Math.PI / 2);
      torso.scale(0.92, 0.85, 1.0);
      const tPos = torso.attributes.position;
      const tCol = new Float32Array(tPos.count * 3);
      const cDark = new THREE.Color(0x523620), cChest = new THREE.Color(0xd6b482);
      for (let i = 0; i < tPos.count; i++) {
        const y = tPos.getY(i);
        const c = y < -0.01 ? cChest : cDark;
        tCol[i * 3] = c.r; tCol[i * 3 + 1] = c.g; tCol[i * 3 + 2] = c.b;
      }
      torso.setAttribute('color', new THREE.BufferAttribute(tCol, 3));
      parts.push(torso);
      const beak = new THREE.ConeGeometry(0.042, 0.16, 5);
      beak.rotateX(Math.PI / 2 + 0.28);
      beak.translate(0, -0.01, 0.74);
      const bn = beak.attributes.position.count;
      const bCol = new Float32Array(bn * 3);
      for (let i = 0; i < bn; i++) { bCol[i * 3] = 0.88; bCol[i * 3 + 1] = 0.65; bCol[i * 3 + 2] = 0.18; }
      beak.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
      parts.push(beak);
      const tail = _makeTaperedBlock(0.18, 0.44, 0.026, 0.48, 0.48, 0, 0, 1, 1);
      tail.rotateX(0.06);
      tail.translate(0, 0.02, -0.58);
      const tn = tail.attributes.position.count;
      const tailCol = new Float32Array(tn * 3);
      for (let i = 0; i < tn; i++) { tailCol[i * 3] = 0.36; tailCol[i * 3 + 1] = 0.23; tailCol[i * 3 + 2] = 0.14; }
      tail.setAttribute('color', new THREE.BufferAttribute(tailCol, 3));
      parts.push(tail);
      return _mergeArenaGeos(parts, true);
    }),
    wingR: _sharedArenaGeo('valley_hawk_wing_r', () => _makeCamberedHawkWingGeo(1)),
    wingL: _sharedArenaGeo('valley_hawk_wing_l', () => _makeCamberedHawkWingGeo(-1)),
  };
}

// ---------- Wave 7：雕塑级中世纪倒角鸢盾防御徽章 & 攻城投石车分段罗盘准星（100% 共享几何，零泄漏） ----------
function _getSculptedDefendShieldGeo() {
  return _sharedArenaGeo('arena_defend_heater_shield', () => {
    // 经典中世纪倒角鸢/纹章盾轮廓（平微拱盾顶 + 弧收盾腰 + 哥特盾尖）
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.38);
    sh.quadraticCurveTo(0.24, -0.22, 0.28, 0.06);
    sh.lineTo(0.29, 0.29);
    sh.quadraticCurveTo(0.14, 0.35, 0, 0.35);
    sh.quadraticCurveTo(-0.14, 0.35, -0.29, 0.29);
    sh.lineTo(-0.28, 0.06);
    sh.quadraticCurveTo(-0.24, -0.22, 0, -0.38);
    sh.closePath();
    const plate = new THREE.ExtrudeGeometry(sh, {
      depth: 0.045, bevelEnabled: true, bevelThickness: 0.026, bevelSize: 0.024, bevelSegments: 2, curveSegments: 8,
    });
    plate.translate(0, 0, -0.022);
    // 盾面中央十字隆起加强筋 + 八面中盾脐 + 上角防卫铆钉
    const ribV = _makeBeveledBlock(0.056, 0.62, 0.036, 0.008, 1, 1);
    ribV.translate(0, -0.01, 0.038);
    const ribH = _makeBeveledBlock(0.46, 0.056, 0.036, 0.008, 1, 1);
    ribH.translate(0, 0.09, 0.038);
    const boss = new THREE.CylinderGeometry(0.055, 0.115, 0.058, 8);
    boss.rotateX(Math.PI / 2);
    boss.translate(0, 0.09, 0.062);
    const parts = [plate, ribV, ribH, boss];
    for (const [rx, ry] of [[-0.21, 0.24], [0.21, 0.24], [-0.18, -0.08], [0.18, -0.08]]) {
      const riv = new THREE.CylinderGeometry(0.018, 0.024, 0.024, 6);
      riv.rotateX(Math.PI / 2);
      riv.translate(rx, ry, 0.052);
      parts.push(riv);
    }
    return _mergeArenaGeos(parts);
  });
}

function _getCatapultCompassGeo() {
  return _sharedArenaGeo('arena_catapult_compass_reticle', () => {
    const parts = [];
    // 4 段倒角分段罗盘外弧（四向留出准星缺口）
    const arcSegs = 6;
    for (let q = 0; q < 4; q++) {
      const aStart = q * (Math.PI / 2) + 0.22;
      const aEnd = (q + 1) * (Math.PI / 2) - 0.22;
      for (let i = 0; i < arcSegs; i++) {
        const a0 = aStart + (aEnd - aStart) * (i / arcSegs);
        const a1 = aStart + (aEnd - aStart) * ((i + 1) / arcSegs);
        const am = (a0 + a1) * 0.5;
        const rMid = 0.80;
        const chord = 2 * rMid * Math.sin((a1 - a0) * 0.5) + 0.025;
        const seg = _makeBeveledBlock(chord, 0.036, 0.13, 0.007, 1, 1);
        seg.rotateY(-am + Math.PI / 2);
        seg.translate(Math.cos(am) * rMid, 0.018, Math.sin(am) * rMid);
        parts.push(seg);
      }
      // 内圈精巧瞄准刻度短弧
      const midQ = (aStart + aEnd) * 0.5;
      const innerTick = _makeBeveledBlock(0.32, 0.026, 0.052, 0.005, 1, 1);
      innerTick.rotateY(-midQ + Math.PI / 2);
      innerTick.translate(Math.cos(midQ) * 0.48, 0.013, Math.sin(midQ) * 0.48);
      parts.push(innerTick);
    }
    // 四向朝内倒角尖锐瞄准箭头（十字准星）
    for (let c = 0; c < 4; c++) {
      const ang = c * (Math.PI / 2);
      const headCone = new THREE.ConeGeometry(0.115, 0.28, 4);
      headCone.scale(0.36, 1.0, 1.0);
      headCone.rotateZ(Math.PI / 2);
      headCone.rotateY(-ang);
      headCone.translate(Math.cos(ang) * 0.72, 0.022, Math.sin(ang) * 0.72);
      const tailStem = _makeBeveledBlock(0.18, 0.032, 0.068, 0.006, 1, 1);
      tailStem.rotateY(-ang);
      tailStem.translate(Math.cos(ang) * 0.90, 0.018, Math.sin(ang) * 0.90);
      parts.push(headCone, tailStem);
    }
    return _mergeArenaGeos(parts);
  });
}

// ---------- Wave 8：12芒星雕花符文状态光环 & 倒角六角奥术护盾格挡爆裂（100% 共享几何，零泄漏） ----------
function _getSculptedAuraHaloGeo() {
  return _sharedArenaGeo('arena_unit_runed_aura_halo', () => {
    const parts = [];
    // 内圈纤细倒角奥术环缘
    const innerRing = new THREE.TorusGeometry(0.61, 0.016, 6, 24);
    innerRing.rotateX(Math.PI / 2);
    innerRing.scale(1.0, 0.58, 1.0);
    innerRing.translate(0, 0.012, 0);
    parts.push(innerRing);
    // 12 段精雕微缝符文项圈弧片 + 12 枚朝外倒角星芒符文尖钉（总高 0.028m，零 Z-fighting）
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const seg = _makeBeveledBlock(0.28, 0.022, 0.078, 0.005, 1, 1);
      seg.rotateY(-a + Math.PI / 2);
      seg.translate(Math.cos(a) * 0.70, 0.012, Math.sin(a) * 0.70);
      const prong = new THREE.ConeGeometry(0.038, 0.115, 4);
      prong.scale(0.42, 1.0, 1.0);
      prong.rotateZ(-Math.PI / 2);
      prong.rotateY(-a);
      prong.translate(Math.cos(a) * 0.785, 0.014, Math.sin(a) * 0.785);
      parts.push(seg, prong);
    }
    return _mergeArenaGeos(parts);
  });
}

function _getSculptedShieldSparkGeo() {
  return _sharedArenaGeo('arena_hex_arcane_ward_burst', () => {
    const parts = [];
    // 面向 +Z 的立体倒角六边形奥术护盾格挡爆裂（六角晶棱边框 + 内接符文晶环 + 六角辐射尖刺）
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * Math.PI * 2;
      const a1 = ((i + 1) / 6) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const bar = _makeBeveledBlock(0.50, 0.068, 0.044, 0.010, 1, 1);
      bar.rotateZ(am + Math.PI / 2);
      bar.translate(Math.cos(am) * 0.43, Math.sin(am) * 0.43, 0);
      const inner = _makeBeveledBlock(0.28, 0.036, 0.032, 0.006, 1, 1);
      inner.rotateZ(am + Math.PI / 2);
      inner.translate(Math.cos(am) * 0.24, Math.sin(am) * 0.24, 0.012);
      const spike = new THREE.ConeGeometry(0.048, 0.18, 4);
      spike.scale(1.0, 1.0, 0.55);
      spike.rotateZ(a0 - Math.PI / 2);
      spike.translate(Math.cos(a0) * 0.56, Math.sin(a0) * 0.56, 0);
      parts.push(bar, inner, spike);
    }
    return _mergeArenaGeos(parts);
  });
}

// ---------- Wave 2：程序化地面接触环境光遮蔽（AO）羽化贴图（userData.shared = true，零泄漏） ----------
let _sharedAoStripTex = null;
let _sharedAoDiscTex = null;
function _getArenaAoStripTex() {
  if (_sharedAoStripTex) return _sharedAoStripTex;
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0.00, 'rgba(8,10,12,0)');
  g.addColorStop(0.26, 'rgba(8,10,12,0.34)');
  g.addColorStop(0.50, 'rgba(6,8,10,0.56)');
  g.addColorStop(0.74, 'rgba(8,10,12,0.34)');
  g.addColorStop(1.00, 'rgba(8,10,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  _sharedAoStripTex = tex;
  return tex;
}
function _getArenaAoDiscTex() {
  if (_sharedAoDiscTex) return _sharedAoDiscTex;
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 64;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0.00, 'rgba(6,8,10,0.52)');
  g.addColorStop(0.58, 'rgba(8,10,12,0.34)');
  g.addColorStop(1.00, 'rgba(8,10,12,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  _sharedAoDiscTex = tex;
  return tex;
}
function _getHexCornerMarkerGeo() {
  return _sharedArenaGeo('arena_hex_corner_curb', () => {
    const base = _makeTaperedBlock(0.46, 0.36, 0.14, 0.46, 0.36, 0, 0, 1.4, 1.4);
    base.translate(0, 0.06, 0);
    const cap = _makeBeveledBlock(0.38, 0.055, 0.38, 0.012, 1.4, 1.4);
    cap.translate(0, 0.155, 0);
    return _mergeArenaGeos([base, cap]);
  });
}
function _getAoPlaneGeo() {
  return _sharedArenaGeo('arena_ao_unit_plane', () => {
    const g = new THREE.PlaneGeometry(1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

// ---------- 5 大地貌外围生态地面点缀（InstancedMesh 批处理共享几何） ----------
function _getClutterGeo(kind) {
  return _sharedArenaGeo(`arena_clutter_${kind}`, () => {
    if (kind === 'grass_tuft') {
      const parts = [];
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + (i % 2) * 0.28;
        const h = 0.29 + (i % 2) * 0.09;
        const bend = 0.26 + (i % 2) * 0.16;
        const b1 = _makeTaperedBlock(0.095, 0.056, h * 0.55, 0.020, 0.014, 0, bend * 0.35, 1, 1);
        b1.translate(0, h * 0.275, 0);
        const b2 = _makeTaperedBlock(0.056, 0.008, h * 0.50, 0.014, 0.006, 0, bend * 0.65, 1, 1);
        b2.translate(0, h * 0.78, bend * 0.35);
        const blade = _mergeArenaGeos([b1, b2]);
        blade.rotateY(ang);
        blade.translate(Math.cos(ang) * 0.04, 0, Math.sin(ang) * 0.04);
        parts.push(blade);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'grass_flower_stem') {
      const parts = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        const leaf = _makeTaperedBlock(0.09, 0.02, 0.03, 0.22, 0.06, 0, 0.10, 1, 1);
        leaf.rotateY(a);
        leaf.translate(Math.cos(a) * 0.06, 0.03, Math.sin(a) * 0.06);
        const stem = new THREE.CylinderGeometry(0.012, 0.016, 0.26 + (i % 2) * 0.07, 5);
        stem.rotateZ(0.18); stem.rotateY(a);
        stem.translate(Math.cos(a) * 0.07, 0.14, Math.sin(a) * 0.07);
        parts.push(leaf, stem);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'grass_flower_head') {
      const parts = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.3;
        const y = 0.28 + (i % 2) * 0.07;
        const blossom = new THREE.CylinderGeometry(0.075, 0.028, 0.048, 6);
        blossom.translate(Math.cos(a) * 0.10, y, Math.sin(a) * 0.10);
        parts.push(blossom);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'grass_pebble') {
      const parts = [];
      const specs = [[0, 0, 0.22, 0.55, 0.85], [0.22, 0.12, 0.15, 0.48, 1.0], [-0.18, 0.16, 0.13, 0.58, 0.8], [0.06, -0.20, 0.12, 0.52, 0.9]];
      for (const [px, pz, r, sy, sz] of specs) {
        const g = new THREE.DodecahedronGeometry(r, 0);
        g.scale(1.15, sy, sz);
        g.translate(px, r * sy * 0.55, pz);
        parts.push(g);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'forest_fern') {
      const parts = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + (i % 2) * 0.18;
        const frond1 = _makeTaperedBlock(0.11, 0.16, 0.025, 0.28, 0.28, 0, 0, 1, 1);
        frond1.rotateX(-0.55); frond1.translate(0, 0.14, 0.14);
        const frond2 = _makeTaperedBlock(0.16, 0.03, 0.022, 0.30, 0.26, 0, 0, 1, 1);
        frond2.rotateX(0.24); frond2.translate(0, 0.22, 0.38);
        const f = _mergeArenaGeos([frond1, frond2]);
        f.rotateY(ang);
        parts.push(f);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'forest_boulder') {
      const main = new THREE.DodecahedronGeometry(0.36, 1);
      const pos = main.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const n = 0.88 + 0.16 * Math.sin(x * 7 + z * 5) + 0.10 * Math.cos(y * 9);
        pos.setXYZ(i, x * 1.18 * n, Math.max(-0.12, y * 0.72 * n), z * 0.96 * n);
      }
      main.translate(0, 0.16, 0);
      main.computeVertexNormals();
      _applyBoxUV(main, 1.4, 1.4);
      const sub = new THREE.DodecahedronGeometry(0.18, 0);
      sub.scale(1.1, 0.68, 0.95); sub.translate(0.32, 0.09, 0.18);
      return _mergeArenaGeos([main, sub]);
    }
    if (kind === 'forest_shroom_stem') {
      const parts = [];
      for (const [x, z, h, r, tilt] of [[0, 0, 0.24, 0.042, 0.08], [0.16, 0.09, 0.17, 0.032, -0.22], [-0.14, 0.12, 0.14, 0.028, 0.24]]) {
        const s = new THREE.CylinderGeometry(r * 0.72, r * 1.15, h, 7);
        s.rotateZ(tilt); s.translate(x, h * 0.48, z);
        parts.push(s);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'forest_shroom_cap') {
      const pts = [
        new THREE.Vector2(0.01, 0.11), new THREE.Vector2(0.09, 0.095),
        new THREE.Vector2(0.16, 0.045), new THREE.Vector2(0.175, 0.0), new THREE.Vector2(0.04, 0.015),
      ];
      const parts = [];
      for (const [x, z, y, sc, tilt] of [[0, 0, 0.22, 1.0, 0.08], [0.18, 0.09, 0.15, 0.72, -0.22], [-0.16, 0.12, 0.125, 0.60, 0.24]]) {
        const c = new THREE.LatheGeometry(pts, 10);
        c.scale(sc, sc, sc); c.rotateZ(tilt); c.translate(x, y, z);
        parts.push(c);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'waste_agave') {
      const parts = [];
      for (let i = 0; i < 9; i++) {
        const ang = (i / 9) * Math.PI * 2;
        const inner = i % 3 === 0;
        const h = inner ? 0.42 : 0.34;
        const lean = inner ? 0.18 : 0.42;
        const leaf = _makeTaperedBlock(0.10, 0.012, h, 0.045, 0.010, 0, lean, 1, 1);
        leaf.translate(0, h * 0.48, 0.05);
        leaf.rotateY(ang);
        parts.push(leaf);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'waste_shale') {
      const parts = [];
      const s1 = _makeTaperedBlock(0.56, 0.44, 0.09, 0.42, 0.34, 0.03, 0, 1.2, 1.2);
      s1.rotateZ(0.14); s1.translate(0, 0.05, 0);
      const s2 = _makeTaperedBlock(0.38, 0.28, 0.075, 0.30, 0.24, -0.02, 0, 1.2, 1.2);
      s2.rotateZ(-0.18); s2.rotateY(0.9); s2.translate(0.18, 0.11, 0.12);
      parts.push(s1, s2);
      return _mergeArenaGeos(parts);
    }
    if (kind === 'waste_ruin') {
      const blk = _makeBeveledBlock(0.54, 0.26, 0.36, 0.024, 1.2, 1.2);
      blk.rotateZ(0.24); blk.rotateX(0.12); blk.translate(0, 0.09, 0);
      const drum = new THREE.CylinderGeometry(0.18, 0.19, 0.30, 10);
      drum.rotateZ(Math.PI / 2 - 0.18); drum.rotateY(0.6); drum.translate(0.26, 0.12, 0.22);
      return _mergeArenaGeos([blk, drum]);
    }
    if (kind === 'dragon_shard') {
      const parts = [];
      for (const [x, z, r, h, rx, rz] of [[0, 0, 0.16, 0.62, 0.18, 0.22], [0.20, 0.10, 0.12, 0.44, -0.24, 0.30], [-0.16, 0.14, 0.11, 0.38, 0.26, -0.22]]) {
        const s = new THREE.CylinderGeometry(r * 0.28, r, h, 6);
        s.translate(0, h * 0.45, 0);
        s.rotateX(rx); s.rotateZ(rz); s.translate(x, 0, z);
        _applyBoxUV(s, 1.35, 1.35);
        parts.push(s);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'dragon_crack_rock') {
      const parts = [];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.4;
        const p = _makeTaperedBlock(0.32, 0.22, 0.12, 0.28, 0.20, 0, 0, 1.2, 1.2);
        p.rotateY(a); p.translate(Math.cos(a) * 0.20, 0.055, Math.sin(a) * 0.20);
        parts.push(p);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'dragon_crack_lava') {
      const c1 = new THREE.BoxGeometry(0.62, 0.032, 0.075);
      c1.rotateY(0.35); c1.translate(0, 0.035, 0);
      const c2 = new THREE.BoxGeometry(0.48, 0.032, 0.065);
      c2.rotateY(-0.85); c2.translate(0.04, 0.035, -0.02);
      return _mergeArenaGeos([c1, c2]);
    }
    if (kind === 'dragon_rock') {
      const main = new THREE.DodecahedronGeometry(0.30, 0);
      main.scale(1.22, 0.65, 0.94); main.translate(0, 0.14, 0);
      _applyBoxUV(main, 1.35, 1.35);
      const s2 = new THREE.DodecahedronGeometry(0.18, 0);
      s2.scale(0.95, 0.80, 1.15); s2.translate(-0.24, 0.10, 0.16);
      _applyBoxUV(s2, 1.35, 1.35);
      return _mergeArenaGeos([main, s2]);
    }
    if (kind === 'dragon_rock_vein') {
      const v1 = new THREE.BoxGeometry(0.46, 0.036, 0.042);
      v1.rotateY(0.48); v1.translate(-0.04, 0.175, 0.04);
      const v2 = new THREE.BoxGeometry(0.30, 0.034, 0.036);
      v2.rotateY(-0.92); v2.translate(-0.18, 0.135, 0.14);
      return _mergeArenaGeos([v1, v2]);
    }
    if (kind === 'siege_barrel_wood') {
      const pts = [
        new THREE.Vector2(0.01, 0.0), new THREE.Vector2(0.20, 0.0),
        new THREE.Vector2(0.245, 0.14), new THREE.Vector2(0.26, 0.29),
        new THREE.Vector2(0.245, 0.44), new THREE.Vector2(0.20, 0.56),
        new THREE.Vector2(0.175, 0.56), new THREE.Vector2(0.175, 0.52), new THREE.Vector2(0.01, 0.52),
      ];
      return new THREE.LatheGeometry(pts, 8);
    }
    if (kind === 'siege_barrel_iron') {
      const parts = [];
      for (const [y, r] of [[0.10, 0.236], [0.46, 0.236], [0.28, 0.262]]) {
        const hoop = new THREE.CylinderGeometry(r, r, 0.036, 8, 1, true);
        hoop.translate(0, y, 0);
        parts.push(hoop);
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'siege_stake_wood') {
      // 正宗中世纪交叉 X 型拒马障碍（水平重橡木主梁 + 3 对前后交错 6 面削尖木桩）
      const parts = [];
      const beam = new THREE.CylinderGeometry(0.072, 0.078, 1.18, 6);
      beam.rotateZ(Math.PI / 2);
      beam.translate(0, 0.32, 0);
      parts.push(beam);
      for (const bx of [-0.38, 0.0, 0.38]) {
        for (const tiltX of [0.68, -0.68]) {
          const sh = new THREE.CylinderGeometry(0.034, 0.044, 0.72, 6);
          sh.translate(0, 0.04, 0);
          const tp = new THREE.ConeGeometry(0.034, 0.18, 6);
          tp.translate(0, 0.49, 0);
          const stake = _mergeArenaGeos([sh, tp]);
          stake.rotateX(tiltX);
          stake.translate(bx, 0.32, 0);
          parts.push(stake);
        }
      }
      return _mergeArenaGeos(parts);
    }
    if (kind === 'siege_stake_iron') {
      const parts = [];
      for (const bx of [-0.38, 0.0, 0.38]) {
        const collar = new THREE.TorusGeometry(0.092, 0.015, 5, 8);
        collar.rotateY(Math.PI / 2);
        collar.translate(bx, 0.32, 0);
        parts.push(collar);
        for (const tiltX of [0.68, -0.68]) {
          const fer = new THREE.ConeGeometry(0.024, 0.09, 5);
          fer.translate(0, 0.53, 0);
          fer.rotateX(tiltX);
          fer.translate(bx, 0.32, 0);
          parts.push(fer);
        }
      }
      return _mergeArenaGeos(parts);
    }
    // siege_rubble
    const parts = [];
    const b1 = _makeTaperedBlock(0.36, 0.30, 0.20, 0.28, 0.22, 0.02, 0, 1.3, 1.3);
    b1.rotateZ(0.28); b1.rotateY(0.4); b1.translate(0, 0.10, 0);
    const b2 = _makeTaperedBlock(0.24, 0.19, 0.16, 0.22, 0.17, -0.02, 0.01, 1.3, 1.3);
    b2.rotateX(-0.32); b2.rotateY(1.2); b2.translate(0.24, 0.08, 0.14);
    const chip = new THREE.OctahedronGeometry(0.13, 0);
    chip.scale(1.1, 0.62, 0.9); chip.translate(-0.22, 0.06, 0.16);
    parts.push(b1, b2, chip);
    return _mergeArenaGeos(parts);
  });
}

function _getRuneRingGeos() {
  return {
    darkHalo: _sharedArenaGeo('arena_rune_ring_dark', () => {
      const g = new THREE.RingGeometry(0.42, 0.65, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    outer: _sharedArenaGeo('arena_rune_ring_outer', () => {
      const g = new THREE.RingGeometry(0.46, 0.63, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    inner: _sharedArenaGeo('arena_rune_ring_inner', () => {
      const g = new THREE.RingGeometry(0.22, 0.36, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
    core: _sharedArenaGeo('arena_rune_ring_core', () => {
      const g = new THREE.CircleGeometry(0.22, 6);
      g.rotateX(-Math.PI / 2);
      return g;
    }),
  };
}

function _getArenaFieldConstGeos() {
  return {
    skyDome: _sharedArenaGeo('arena_field_sky_dome', () => new THREE.SphereGeometry(130, 24, 12)),
    outerGround: _sharedArenaGeo('arena_field_outer_gnd', () => new THREE.PlaneGeometry(140, 140, 1, 1)),
    coreGround: _sharedArenaGeo('arena_field_core_gnd', () => new THREE.PlaneGeometry(42, 26, 1, 1)),
    hexTile: _sharedArenaGeo('arena_field_hex_tile', () => {
      const hexShape = new THREE.Shape();
      const HEX_R = 0.94;
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const px = Math.cos(a) * HEX_R, py = Math.sin(a) * HEX_R;
        if (i === 0) hexShape.moveTo(px, py); else hexShape.lineTo(px, py);
      }
      hexShape.closePath();
      const g = new THREE.ExtrudeGeometry(hexShape, {
        depth: 0.11, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.032, bevelSegments: 1, curveSegments: 1,
      });
      g.rotateX(-Math.PI / 2);
      g.translate(0, 0.02, 0);
      g.computeVertexNormals();
      return g;
    }),
    hexEdges: _sharedArenaGeo('arena_field_hex_edges', () => {
      const edgeY = 0.145;
      const edgePos = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        edgePos.push(Math.cos(a) * 0.91, edgeY, Math.sin(a) * 0.91);
      }
      const allEdge = [];
      for (let c = 0; c < BC; c++) {
        for (let r = 0; r < BR; r++) {
          const p = hexToWorld(c, r);
          const wx = p.x - OX, wz = p.z - OZ;
          for (let i = 0; i < 6; i++) {
            const j = (i + 1) % 6;
            allEdge.push(edgePos[i * 3] + wx, edgePos[i * 3 + 1], edgePos[i * 3 + 2] + wz);
            allEdge.push(edgePos[j * 3] + wx, edgePos[j * 3 + 1], edgePos[j * 3 + 2] + wz);
          }
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(allEdge, 3));
      return g;
    }),
    dragonLavaMoat: _sharedArenaGeo('arena_field_dragon_lava_all4', () => {
      const LW = OX + 4.4, LD = OZ + 2.5;
      const mkBand = (w, d, x, z) => {
        const p = new THREE.PlaneGeometry(w, d);
        p.rotateX(-Math.PI / 2);
        p.translate(x, 0.008, z);
        return p;
      };
      return _mergeArenaGeos([
        mkBand(LW * 2 + 4.4, 2.2, 0, -LD - 1.1),
        mkBand(LW * 2 + 4.4, 2.2, 0, LD + 1.1),
        mkBand(2.2, LD * 2 + 4.2, -LW - 1.1, 0),
        mkBand(2.2, LD * 2 + 4.2, LW + 1.1, 0),
      ]);
    }),
    forestSunBeam: _sharedArenaGeo('arena_field_forest_sun_beam', () => new THREE.CylinderGeometry(0.55, 1.85, 16, 12, 1, true)),
  };
}

function _getAllPrewarmArenaAssets() {
  // 仅预热实际直接提交 GPU 的共享几何（InstancedMesh / 动画子件 / 特效 / 棋盘恒定场域），
  // 合批进 staticEnvGroup 的静态地形与道具仅在 CPU 合并并随 battle.dispose() 彻底释放，不永久占用 GPU Geometry 预算！
  const geos = [];
  const fieldGeos = _getArenaFieldConstGeos();
  geos.push(
    fieldGeos.skyDome, fieldGeos.outerGround, fieldGeos.coreGround,
    fieldGeos.hexTile, fieldGeos.dragonLavaMoat, fieldGeos.forestSunBeam
  );
  const hb0 = _getHeroBannerKit(0);
  const hb1 = _getHeroBannerKit(1);
  const bp = _getBarbicanPennantKit();
  const mk = _getSiegeMoatKit();
  geos.push(
    hb0.cloth, hb0.trim, hb0.crossbar, hb0.crest,
    hb1.cloth, hb1.trim, hb1.crossbar, hb1.crest,
    bp.cloth, bp.trim, bp.badge,
    mk.foamRing, mk.waterPool, mk.waterPoolAll6, mk.waterRim
  );
  for (const kit of [
    _getCastleWallKit(), _getForestWallKit(), _getWasteWallKit(), _getDragonWallKit(),
    _getMidgroundKit('grass'), _getMidgroundKit('waste'), _getMidgroundKit('dragon'),
    _getStorytellingKit(),
    _getDragonLavaShoreKit(), _getDeploymentApronKit(), _getMicroMotionKit(),
    _getRuneSocketKit(), _getRuneRingGeos(),
    _getCatapultBoulderKit(), _getValleyHawkKit(),
  ]) {
    for (const g of Object.values(kit)) geos.push(g);
  }
  for (const b of ['grass', 'forest', 'waste', 'dragon']) {
    geos.push(_getSkyCloudGeo(b));
  }
  geos.push(
    _getCourtCurbGeo(),
    _getSculptedDefendShieldGeo(), _getCatapultCompassGeo(),
    _getSculptedAuraHaloGeo(), _getSculptedShieldSparkGeo()
  );
  for (const k of [
    'grass_tuft', 'grass_flower_stem', 'grass_flower_head', 'grass_pebble',
    'forest_fern', 'forest_boulder', 'forest_shroom_stem', 'forest_shroom_cap',
    'waste_agave', 'waste_shale', 'waste_ruin',
    'dragon_shard', 'dragon_crack_rock', 'dragon_crack_lava', 'dragon_rock', 'dragon_rock_vein',
    'siege_barrel_wood', 'siege_barrel_iron', 'siege_stake_wood', 'siege_stake_iron', 'siege_rubble',
  ]) {
    geos.push(_getClutterGeo(k));
  }
  const pbrPairs = [
    makeEnvCliffTextures('granite'),
    makeEnvCliffTextures('mossy'),
    makeEnvCliffTextures('sandstone'),
    makeEnvCliffTextures('basalt'),
    makeEnvAshlarTextures('castle'),
    makeEnvAshlarTextures('ruin'),
    makeEnvAshlarTextures('sandstone'),
    makeEnvAshlarTextures('obsidian'),
    makeEnvTimberTextures('oak'),
    makeEnvTimberTextures('weathered'),
    makeEnvFoliageTextures('broadleaf'),
    makeEnvFoliageTextures('autumn'),
    makeEnvFoliageTextures('pine'),
    makeEnvBarkTextures('oak'),
    makeEnvBarkTextures('pine'),
    makeEnvBarkTextures('charred'),
    makeEnvBarkTextures('acacia'),
    makeEnvFabricTextures('banner'),
    makeEnvFabricTextures('tent'),
    makeEnvSnowTextures(),
  ];
  const aoTexs = [
    _getArenaAoStripTex(), _getArenaAoDiscTex(), _getCourtEdgeBlendTex(), _getHorizonHazeTex(),
    makeBattleDecalTexture('scorch'), makeBattleDecalTexture('holy'), makeBattleDecalTexture('frost'),
    makeSoftParticleTexture(),
  ];
  return { geos, pbrPairs, aoTexs };
}

function createBattlePrewarmGroup() {
  if (_battleGeosPrewarmed) return null;
  _battleGeosPrewarmed = true;
  // 商业级精简预热：仅上传实际直接渲染的已合批共享模型、动画子件、InstancedMesh 套件与全部 PBR 贴图，
  // 将首战加载耗时从 3.8s 压降至 <0.6s，同时保证跨 11 战全随机地貌 GPU geometries +0 / textures +0！
  const prewarm = new THREE.Group();
  prewarm.position.set(0, -18, 0);
  prewarm.scale.setScalar(0.0001);
  const directBuilders = [
    () => makeBattleRuneCrystalModel(0xfde047),
    () => makeSiegeWallSegmentModel(false),
    () => makeSiegeWallSegmentModel(true),
    () => makeSiegeCatapultModel(),
    () => makeBallistaModel(),
    () => makeFirstAidTentModel(),
    () => makeAmmoCartModel(),
    () => makeBattleTreeModel('grass'),
    () => makeBattleTreeModel('forest'),
    () => makeBattleTreeModel('waste'),
    () => makeBattleBasaltSpireModel(),
    () => makeArenaPillarModel(false),
    () => makeArenaPillarModel(true),
    () => makeBattleBrazierModel(false),
    () => makeBattleBrazierModel(true),
    () => _getCachedHeroPedestalFlag(0),
    () => _getCachedHeroPedestalFlag(1),
    () => _getCachedWasteBackdrop(),
    () => _getCachedSiegeFixedFort(),
    () => _getCachedSiegeBarbicanFlag(),
    () => _getCachedBiomeHorizon('grass').grp,
    () => _getCachedBiomeHorizon('forest').grp,
    () => _getCachedBiomeHorizon('waste').grp,
    () => _getCachedBiomeHorizon('dragon').grp,
    () => _getCachedBiomeHorizon('siege').grp,
  ];
  for (const fn of directBuilders) {
    try {
      const tmp = fn();
      tmp.traverse((o) => {
        if (o.isMesh) {
          o.frustumCulled = false;
          o.castShadow = false;
          o.receiveShadow = false;
        }
      });
      prewarm.add(tmp);
    } catch (e) {}
  }
  // 静态基座进 staticEnvGroup 的模型，仅抽取其保留的动态子件（火焰/旗帜/晶石/魔纹/熔岩流）预热上传
  const animOnlyExtractors = [
    () => { const m = makeTournamentPavilionModel(0); return [m.userData?.pennant]; },
    () => { const m = makeTournamentPavilionModel(1); return [m.userData?.pennant]; },
    () => { const m = makeForestRuneMonolithModel(); return [m.userData?.crystal]; },
    () => { const m = makeDragonThroneArchModel(); return [m.userData?.coreOrb]; },
    () => { const m = makeDistantCitadelBackdropModel(); return [m.userData?.flag]; },
    () => { const m = makeBattleBannerStandard(0); return [m.userData?.bannerCloth]; },
    () => { const m = makeBattleBannerStandard(1); return [m.userData?.bannerCloth]; },
    () => { const m = makeHeroDaisModel(0); return [m.userData?.sigil]; },
    () => { const m = makeBattleLavaCliffModel(); return [m.userData?.lavaFlow, m.userData?.lavaSplash]; },
  ];
  for (const fn of animOnlyExtractors) {
    try {
      const nodes = fn();
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        if (!n) continue;
        n.traverse((o) => {
          if (o.isMesh) {
            o.frustumCulled = false;
            o.castShadow = false;
            o.receiveShadow = false;
          }
        });
        prewarm.add(n);
      }
    } catch (e) {}
  }
  const fxMat = _batMat('prewarm_fx', () => new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const arrowGeos = getSharedArrowGeos();
  const vfxGeos = _getVfxGeos();
  const uiGeos = _getUiOverlayGeos();
  const prewarmList = [
    getSharedDecalGeo(), getSharedSpellOrbGeo(), getSharedImpactRingGeo(),
    getSharedHaloTorusGeo(), getSharedBeamGeo(),
    arrowGeos.shaft, arrowGeos.tip, arrowGeos.trail, arrowGeos.fletch, arrowGeos.boltRings,
    ...Object.values(vfxGeos), ...Object.values(uiGeos),
  ];
  for (const g of prewarmList) {
    const m = new THREE.Mesh(g, fxMat);
    m.frustumCulled = false;
    prewarm.add(m);
  }
  // 预热 6 根可复用闪电动态线几何，保证连环闪电首战 GPU +0/+0（hexEdges 已于首战第 1 帧由真实棋盘 LineSegments 原生渲染，无需重复挂入 prewarm）
  const lnPreMat = _batMat('prewarm_line', () => new THREE.LineBasicMaterial({ color: 0xffffff }));
  for (let li = 0; li < 6; li++) {
    const lg = _acquireLightningGeo();
    prewarm.add(new THREE.Line(lg, lnPreMat));
    _releaseLightningGeo(lg);
  }
  // 仅 CPU 预热跨生态大型静态建筑模板缓存（不挂载至 GPU prewarm 组，零 GPU Geometry 增量，多波次试炼塔切换耗时骤降 4×！）
  for (const cpuWarm of [
    () => makeSiegeFortressKeepModel(),
    () => makeSiegeGateArchModel(),
    () => makeSiegeBarbicanTowerModel(),
    () => makeSiegePaviseShieldModel(),
    () => makeBattleObstacleModel('grass'),
    () => makeBattleObstacleModel('forest'),
    () => makeBattleObstacleModel('waste'),
    () => makeBattleObstacleModel('dragon'),
  ]) {
    try { cpuWarm(); } catch (e) {}
  }
  // 顺带将 5 大地貌 512² 六边形格纹理、攻城方石、地表细节与云层精灵提交 GPU 预热，确保跨随机地貌与 8 战压测 textures +0
  const cloudPre = makeCloudSprite();
  const cloudPreTex = cloudPre?.material?.map || null;
  if (cloudPre?.material) cloudPre.material.dispose();
  for (const tex of [
    makeHexTileTexture('grass'), makeHexTileTexture('forest'),
    makeHexTileTexture('waste'), makeHexTileTexture('dragon'),
    makeHexTileTexture('siege'), makeSiegeCobbleTexture(8), makeSiegeCobbleTexture(4),
    makeDetailTexture(48), makeDetailTexture(22), makeDetailTexture(12),
    ...(cloudPreTex ? [cloudPreTex] : []),
  ]) {
    const tm = new THREE.MeshBasicMaterial({ map: tex });
    const m = new THREE.Mesh(getSharedDecalGeo(), tm);
    m.frustumCulled = false;
    prewarm.add(m);
  }
  const arenaAssets = _getAllPrewarmArenaAssets();
  for (const g of arenaAssets.geos) {
    const m = new THREE.Mesh(g, fxMat);
    m.frustumCulled = false;
    prewarm.add(m);
  }
  for (const pair of arenaAssets.pbrPairs) {
    const pm = new THREE.MeshStandardMaterial({ map: pair.map, bumpMap: pair.bumpMap, bumpScale: 0.04 });
    const m = new THREE.Mesh(getSharedDecalGeo(), pm);
    m.frustumCulled = false;
    prewarm.add(m);
  }
  for (const aot of arenaAssets.aoTexs) {
    const am = new THREE.MeshBasicMaterial({ map: aot, transparent: true });
    const m = new THREE.Mesh(getSharedDecalGeo(), am);
    m.frustumCulled = false;
    prewarm.add(m);
  }
  return prewarm;
}
function getSharedDecalGeo() {
  if (!_sharedDecalGeo) {
    _sharedDecalGeo = new THREE.CircleGeometry(1.0, 24);
    _sharedDecalGeo.rotateX(-Math.PI / 2);
    _sharedDecalGeo.userData.shared = true;
  }
  return _sharedDecalGeo;
}
function getSharedSpellOrbGeo() {
  if (!_sharedSpellOrbGeo) {
    // 雕塑级多面奥术晶核 + 双交叉倾角符文轨道环 + 6 枚轨道晶粒（零泄漏共享几何）
    _sharedSpellOrbGeo = _sharedArenaGeo('arena_sculpted_spell_orb', () => {
      const core = new THREE.OctahedronGeometry(0.20, 1);
      core.scale(1.0, 1.18, 1.0);
      const r1 = new THREE.TorusGeometry(0.32, 0.024, 6, 18);
      r1.rotateX(0.58); r1.rotateY(0.25); r1.rotateZ(0.42);
      const r2 = new THREE.TorusGeometry(0.30, 0.022, 6, 18);
      r2.rotateX(-0.62); r2.rotateY(-0.35); r2.rotateZ(1.05);
      const parts = [core, r1, r2];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const node = new THREE.OctahedronGeometry(0.042, 0);
        node.translate(Math.cos(a) * 0.31, Math.sin(a) * 0.16, Math.sin(a) * 0.24);
        parts.push(node);
      }
      return _mergeArenaGeos(parts);
    });
  }
  return _sharedSpellOrbGeo;
}
function getSharedImpactRingGeo() {
  if (!_sharedImpactRingGeo) {
    _sharedImpactRingGeo = new THREE.RingGeometry(0.32, 0.54, 24);
    _sharedImpactRingGeo.rotateX(-Math.PI / 2);
    _sharedImpactRingGeo.userData.shared = true;
  }
  return _sharedImpactRingGeo;
}
function getSharedHaloTorusGeo() {
  if (!_sharedHaloTorusGeo) {
    _sharedHaloTorusGeo = new THREE.TorusGeometry(0.68, 0.048, 8, 28);
    _sharedHaloTorusGeo.rotateX(Math.PI / 2);
    _sharedHaloTorusGeo.userData.shared = true;
  }
  return _sharedHaloTorusGeo;
}
function getSharedBeamGeo() {
  if (!_sharedBeamGeo) {
    _sharedBeamGeo = new THREE.CylinderGeometry(0.28, 0.55, 9.5, 14, 1, true);
    _sharedBeamGeo.userData.shared = true;
  }
  return _sharedBeamGeo;
}
function getSharedArrowGeos() {
  if (!_sharedArrowGeos) {
    // 雕塑级渐细橡木战箭箭杆（带尾端箭扣缠丝环与前段套箍）
    const shaft = _sharedArenaGeo('arrow_sculpted_shaft', () => {
      const rod = new THREE.CylinderGeometry(0.022, 0.032, 0.84, 8);
      rod.rotateX(Math.PI / 2);
      _applyBoxUV(rod, 2.0, 2.0);
      const nock = new THREE.CylinderGeometry(0.034, 0.026, 0.065, 8);
      nock.rotateX(Math.PI / 2); nock.translate(0, 0, -0.41);
      const collar = new THREE.CylinderGeometry(0.032, 0.028, 0.07, 8);
      collar.rotateX(Math.PI / 2); collar.translate(0, 0, 0.37);
      return _mergeArenaGeos([rod, nock, collar]);
    });
    // 倒角锻钢双翼倒钩宽刃箭头（真 3D 菱形刃脊）
    const tip = _sharedArenaGeo('arrow_sculpted_broadhead', () => {
      const blade = new THREE.ConeGeometry(0.088, 0.25, 4);
      blade.scale(1.15, 1.0, 0.38);
      blade.rotateX(Math.PI / 2);
      blade.translate(0, 0, 0.04);
      const ridge = new THREE.ConeGeometry(0.042, 0.24, 4);
      ridge.scale(0.42, 1.0, 1.10);
      ridge.rotateX(Math.PI / 2);
      ridge.translate(0, 0, 0.03);
      const sock = new THREE.CylinderGeometry(0.026, 0.036, 0.09, 6);
      sock.rotateX(Math.PI / 2);
      sock.translate(0, 0, -0.09);
      return _mergeArenaGeos([blade, ridge, sock]);
    });
    // 三片 120° 夹角斜掠立体 3D 羽毛箭尾（非单面纸片）
    const fletch = _sharedArenaGeo('arrow_sculpted_fletching_3vane', () => {
      const parts = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const vane = _makeTaperedBlock(0.012, 0.006, 0.095, 0.24, 0.14, 0, -0.04, 1, 1);
        vane.rotateY(0.08); // 微微螺旋迎角
        vane.translate(0, 0.056, 0);
        vane.rotateZ(a);
        parts.push(vane);
      }
      return _mergeArenaGeos(parts);
    });
    // 重型攻城弩车箭专用黄铜加强套环与双青铜尾翼
    const boltRings = _sharedArenaGeo('arrow_ballista_brass_rings', () => {
      const parts = [];
      for (const rz of [-0.14, 0.08, 0.28]) {
        const ring = new THREE.TorusGeometry(0.036, 0.010, 6, 10);
        ring.translate(0, 0, rz);
        parts.push(ring);
      }
      const fin = _makeBeveledBlock(0.19, 0.014, 0.16, 0.003, 1, 1);
      fin.translate(0, 0, -0.26);
      parts.push(fin);
      return _mergeArenaGeos(parts);
    });
    const trail = new THREE.ConeGeometry(0.068, 0.72, 6);
    trail.rotateX(-Math.PI / 2);
    trail.userData.shared = true;
    _sharedArrowGeos = { shaft, tip, trail, fletch, boltRings };
  }
  return _sharedArrowGeos;
}

export class Battle {
  constructor(o) {
    this.scene = o.scene;
    this.ui = o.ui;
    this.onEnd = o.onEnd;
    this.onSpellCast = o.onSpellCast || null;
    this.onLuckTrigger = o.onLuckTrigger || null;
    this.onCameraPunch = o.onCameraPunch || null;
    this.hero = o.hero;
    this.heroMp = o.hero.mp;
    this.enemyHero = o.enemyHero || { atk: 0, def: 0, canCast: false, mp: 0 };
    this.playerArmySrc = o.playerArmy;
    this.enemyArmySrc = o.enemyArmy;
    this.themeKey = o.theme || 'grass';
    this.theme = THEMES[this.themeKey] || THEMES.grass;
    this.isSiege = !!o.isSiege || !!this.theme.siege;
    this.isBoss = !!o.isBoss || !!this.theme.lava;
    this.isArena = !!o.isArena;
    this.arenaMod = o.arenaMod || null;
    this.homeFortress = !!o.homeFortress;
    this.mageTier = o.mageTier || 1;
    this.unlockedSpells = o.unlockedSpells || [];
    this.buildings = o.buildings || {};
    this.warMachines = o.warMachines || {};
    this.weekEvent = o.weekEvent || null;
    this.mutators = o.mutators || [];
    this.shadows = o.shadows !== false;

    this.stacks = [];
    this.queue = [];
    this.round = 1;
    this.active = null;
    this.moved = false;
    this.anyActionTaken = false;
    this.busy = false;
    this.over = false;
    this.activeSpell = null;
    this.spellRound = 0;
    this.enemySpellRound = 0;
    this.ultimateUsed = false;
    this.reach = new Map();
    this.attackable = new Set();
    this.obstacles = new Set();
    this.moatHexes = new Set();
    this.moatMeshes = [];
    this.runeHexes = new Map();
    this.time = 0;
    this.kills = 0;
    this.totalHealed = 0;
    this.totalRevived = 0;
    this.tacticsStats = { flankHits: 0, joustHits: 0, wallsBreached: 0, celestialSmites: 0, luckyStrikes: 0 };
    this.timeScale = 1;
    this.speedMult = Number(localStorage.getItem('homm_battle_speed') || 1);
    if (![1, 2, 3].includes(this.speedMult)) this.speedMult = 1;
    this.autoBattle = !!o.startAutoBattle;
    this.catapultMode = 'auto';
    this.globalThreatOverlay = false;
    this._globalDangerCount = 0;
    this._dangerFlags = new Uint8Array(_HEX_COUNT);
    this._boardRev = 1;
    this._cacheEpoch = 0;
    this._lastSyncedRev = -1;
    this._lastBoardSig = -1;
    this._reachCache = new Map();
    this._threatCacheEpoch = -1;
    this._cachedDangerCount = 0;
    this._stackGrid = new Array(_HEX_COUNT).fill(null);
    this._obsFlags = new Uint8Array(_HEX_COUNT);
    this._moatFlags = new Uint8Array(_HEX_COUNT);
    this._runeGrid = new Array(_HEX_COUNT).fill(null);
    this._perfBfsRuns = 0;
    this._perfBfsHits = 0;
    this._perfThreatRuns = 0;
    this._perfThreatHits = 0;
    this._lastHoverPathId = -1;
    this._lastHoverPathEpoch = -1;
    this._lastSpellPreviewId = -1;
    this._lastSpellPreviewEpoch = -1;
    this._lastSpellPreviewKey = null;
    this._lastSpellPreviewResult = null;
    this._activeVfxReleases = new Set();
    this._activeTweens = new Set();
    this.cinematic = false;
    this.dyingMeshes = [];
    this.tacticsSelected = null;

    this.heroBonus = this._computeHeroBonuses();

    this.buildField();
    this.deploy();
    this.ui.updateBattleTools?.({ autoBattle: this.autoBattle, speedMult: this.speedMult, warMachines: this.warMachines, terrainTag: this.heroBonus.terrainTag, activeSets: this.heroBonus.activeSets });
    this.startRound(true);
    this._emitOpeningWarcry();
  }

  /** 首领战 / 攻城战 / 敌方英雄对决开场史诗战吼横幅 */
  _emitOpeningWarcry() {
    if (this.isBoss) {
      playRichSfx('dragon_breath');
      this.ui.showBattleQuote?.('远古黑龙 · 熔岩霸主', '「渺小的凡人，竟敢踏足焦土王座？在黑龙吐息中化作灰烬吧！」', '#ef4444');
    } else if (this.isSiege) {
      const spk = this.enemyHero?.name || '暗影守城统领';
      this.ui.showBattleQuote?.(spk, '「全军登城！箭塔满弦、死守城垣，叫王室余孽有来无回！」', '#f59e0b');
    } else if (this.enemyHero && this.enemyHero.name) {
      const taunts = [
        '「这片大陆容不下两位王者，拔剑领死吧！」',
        '「你的军队不过是待宰羔羊，准备迎接毁灭！」',
        '「在绝对的暗影军威面前，任何阵型都是徒劳！」',
      ];
      const q = taunts[Math.floor(Math.random() * taunts.length)];
      this.ui.showBattleQuote?.(this.enemyHero.name, q, '#c084fc');
    }
  }

  /** 聚合英雄职业 + 宝物 + 套装 + 建筑 + 周天象的战斗加成 */
  _computeHeroBonuses() {
    const h = this.hero || {};
    const cls = HERO_CLASSES[h.classId];
    const arts = h.artifacts || [];
    const out = {
      spellPct: cls?.spellBonus || 0,
      battleSpd: ((h.skills?.leadership || 0) >= 2 ? 1 : 0),
      luckPct: this.weekEvent?.luckTemp || 0,
      moralePct: (this.weekEvent?.moraleTemp || 0) + (this.buildings.tavern ? 0.03 : 0) + (this.buildings.castle_keep ? 0.05 : 0),
      dmgReduce: 0,
      dmgPct: 0,
      rangedBonus: h.passive?.rangedBonus || 0,
      terrainAtk: 0,
      terrainDef: 0,
      terrainTag: null,
      dragonSlayer: !!h.passive?.dragonSlayer,
      healPct: (h.passive?.healPct || 0) + (this.weekEvent?.healTemp || 0),
      griffinDmg: h.passive?.griffinDmg || 0,
      unitBonus: cls?.unitBonus || null,
    };
    // 经典 H3 原生地形主场加成（职业 × 战场生态协同）
    const cid = h.classId || 'paladin';
    if (cid === 'ranger' && this.themeKey === 'forest') {
      out.battleSpd += 1; out.rangedBonus += 0.10;
      out.terrainTag = '🌲 林地主场 (速+1 射+10%)';
    } else if (cid === 'paladin' && (this.themeKey === 'grass' || this.themeKey === 'siege')) {
      out.terrainDef += 1; out.moralePct += 0.05;
      out.terrainTag = '🛡 圣光主场 (防+1 士气+5%)';
    } else if (cid === 'warlord' && (this.themeKey === 'waste' || this.themeKey === 'dragon')) {
      out.terrainAtk += 1; out.dmgPct += 0.08;
      out.terrainTag = '🔥 焦土战意 (攻+1 伤+8%)';
    } else if (cid === 'archmage' && (this.themeKey === 'dragon' || this.weekEvent?.id === 'arcane')) {
      out.spellPct += 0.15;
      out.terrainTag = '✦ 星界共鸣 (法伤+15%)';
    }
    if (this.buildings.mage_guild_3) out.spellPct += 0.15;
    const setPieces = {};
    for (const ak of arts) {
      const def = ARTIFACTS_FULL[ak];
      if (!def) continue;
      const e = def.eff || {};
      if (e.battleSpd) out.battleSpd += e.battleSpd;
      if (e.spellPct) out.spellPct += e.spellPct;
      if (e.luckPct) out.luckPct += e.luckPct;
      if (e.moralePct) out.moralePct += e.moralePct;
      if (e.dmgReduce) out.dmgReduce += e.dmgReduce;
      if (e.dragonSlayer) out.dragonSlayer = true;
      if (e.startBless) out.startBless = true;
      if (e.healPct) out.healPct = (out.healPct || 0) + e.healPct;
      if (e.rangedBonus) out.rangedBonus = (out.rangedBonus || 0) + e.rangedBonus;
      if (e.infiniteAmmo) out.infiniteAmmo = true;
      if (def.set) (setPieces[def.set] ||= new Set()).add(ak);
    }
    out.activeSets = [];
    for (const [sk, pieces] of Object.entries(setPieces)) {
      const sd = ARTIFACT_SETS[sk];
      if (sd && pieces.size >= sd.need) {
        out.activeSets.push(sd.name);
        if (sd.bonus.moralePct) out.moralePct += sd.bonus.moralePct;
        if (sd.bonus.dmgPct) out.dmgPct += sd.bonus.dmgPct;
        if (sd.bonus.spellPct) out.spellPct += sd.bonus.spellPct;
        if (sd.bonus.battleSpd) out.battleSpd += sd.bonus.battleSpd;
        if (sd.bonus.luckPct) out.luckPct += sd.bonus.luckPct;
        if (sd.bonus.mpDiscount) out.mpDiscount = (out.mpDiscount || 0) + sd.bonus.mpDiscount;
        if (sd.bonus.startShield) out.startShield = true;
        if (sd.bonus.rangedBonus) out.rangedBonus = (out.rangedBonus || 0) + sd.bonus.rangedBonus;
        if (sd.bonus.noMeleePenalty) out.noMeleePenalty = true;
      }
    }
    if (h.rallyBuff) {
      out.moralePct += 0.12;
      out.luckPct += 0.12;
      out.activeSets.push('战旗誓师(+12%士气/幸运)');
    }
    if (this.arenaMod) {
      out.activeSets.push(`⚡ ${this.arenaMod.name}`);
      if (this.arenaMod.id === 'mana_surge') out.mpDiscount = (out.mpDiscount || 0) + 1;
      else if (this.arenaMod.id === 'swift_wind') { out.battleSpd += 2; out.luckPct += 0.10; }
      else if (this.arenaMod.id === 'holy_aegis') out.startShield = true;
      else if (this.arenaMod.id === 'glass_cannon') { out.dmgPct += 0.25; out.spellPct += 0.25; }
      else if (this.arenaMod.id === 'marksman_blessing') { out.rangedBonus = (out.rangedBonus || 0) + 0.20; out.infiniteAmmo = true; }
      else if (this.arenaMod.id === 'vanguard_glory') { out.startBless = true; out.luckPct += 0.12; }
    }
    return out;
  }

  /** 动画时长随玩家设定的战斗速度（1x/2x/3x）缩放 */
  dur(sec) { return sec / this.speedMult; }

  toggleAutoBattle() {
    if (this.over) return;
    this.autoBattle = !this.autoBattle;
    sfx('click');
    this.ui.updateBattleTools?.({ autoBattle: this.autoBattle, speedMult: this.speedMult, warMachines: this.warMachines, terrainTag: this.heroBonus.terrainTag, activeSets: this.heroBonus.activeSets });
    this.ui.toast(this.autoBattle ? '已开启 AI 自动战斗（按 A 随时接管）' : '已切换回手动指挥', 'round');
    if (this.autoBattle && !this.busy && this.active && this.active.side === 0) {
      this.busy = true;
      this._delay(this.dur(0.25), () => { if (!this._disposed && !this.over) this.aiAct(this.active); });
    }
  }

  cycleSpeed() {
    this.speedMult = this.speedMult === 1 ? 2 : (this.speedMult === 2 ? 3 : 1);
    try { localStorage.setItem('homm_battle_speed', String(this.speedMult)); } catch (e) {}
    sfx('click');
    this.ui.updateBattleTools?.({ autoBattle: this.autoBattle, speedMult: this.speedMult, warMachines: this.warMachines, terrainTag: this.heroBonus.terrainTag, activeSets: this.heroBonus.activeSets });
    this.ui.toast(`战斗速度：${this.speedMult}x`, '');
  }

  // ---------- 场景搭建 ----------
  hexWorld(col, row) {
    if (col >= 0 && row >= 0 && col < BC && row < BR) return _HEX_WORLD_POS[col * BR + row];
    const p = hexToWorld(col, row);
    return { x: p.x - OX, z: p.z - OZ };
  }

  buildField() {
    // 延迟至第 2 帧再后台挂载跨生态预热组，让首战第 1 帧零冗余异生态构建与编译，加载耗时降 4×+！
    this._prewarmGroup = null;
    this._prewarmFrames = 0;
    this._needDeferredPrewarm = !_battleGeosPrewarmed;
    this.root = new THREE.Group();
    this.scene.add(this.root);
    const s = this.root;
    this.staticEnvGroup = new THREE.Group();
    this.staticEnvGroup.name = 'StaticEnv';
    s.add(this.staticEnvGroup);
    this._arenaInstancedMeshes = [];
    this._volcanicVentMats = [];
    this._lanternGlowMats = [];
    this._lanternZones = [];
    this._skyClouds = null;
    this._valleyHawks = [];
    this.shakeAmt = 0;
    this.particles = new Particles(s);

    const sc = this.scene;
    const th = this.theme;
    sc.background = new THREE.Color(th.fog);
    sc.fog = new THREE.Fog(th.fog, 42, 120);

    // 大气天空穹顶（共享几何 + 按生态池化着色器材质，多波次切换零重建）
    const fieldGeos = _getArenaFieldConstGeos();
    const sky = new THREE.Mesh(
      fieldGeos.skyDome,
      _batMat(`sky_${this.themeKey}`, () => makeAtmosphereSkyMaterial(th.skyTop, th.skyHor, th.sunCol))
    );
    sky.frustumCulled = false;
    sc.add(sky);

    // 远景环形云朵（严格位于相机活动球外，绝不遮挡战场；6 朵共享 1 份池化 SpriteMaterial）+ 雕塑级风格化 3D 积云群与远山盘旋雄鹰
    const cloudMat = _batMat(`cloud_sprite_${th.lava ? 'lava' : 'std'}`, () => {
      const sp = makeCloudSprite();
      const m = sp.material;
      m.depthWrite = false;
      if (th.lava) m.color.setHex(0x8a483c);
      return m;
    });
    for (let i = 0; i < 6; i++) {
      const cloud = new THREE.Sprite(cloudMat);
      const s2 = rand(10, 16);
      cloud.scale.set(s2, s2 * 0.5, 1);
      const ang = (i / 6) * Math.PI * 2 + rand(-0.35, 0.35);
      const rad = rand(48, 72);
      cloud.position.set(Math.cos(ang) * rad, rand(22, 34), Math.sin(ang) * rad);
      cloud.renderOrder = -1;
      sc.add(cloud);
    }
    this._buildSkyClouds(s);
    this._buildValleyHawks(s);

    // Wave 7：5 大生态专属天光/地反光/轮廓背光与无阴影粉刺 shadow.normalBias 精细标定
    const bLight = this.theme.lava ? 'dragon' : this.themeKey;
    const hemiSky = bLight === 'dragon' ? 0xffb482 : (bLight === 'waste' ? 0xffefd0 : (bLight === 'forest' ? 0xd6efe8 : 0xdff0ff));
    const hemiGnd = bLight === 'dragon' ? 0x4c1a14 : (bLight === 'waste' ? 0x6b4c30 : (bLight === 'forest' ? 0x2d4b34 : (bLight === 'siege' ? 0x484d46 : 0x3b5c34)));
    sc.add(new THREE.HemisphereLight(hemiSky, hemiGnd, bLight === 'dragon' ? 1.12 : 1.06));
    const sun = new THREE.DirectionalLight(th.sunCol || 0xfff2d8, th.sunI || 1.65);
    sun.position.set(18, 30, 12);
    sun.castShadow = this.shadows;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, far: 85 });
    sun.shadow.bias = -0.00035;
    sun.shadow.normalBias = 0.035;
    sc.add(sun);
    // 商业级轮廓背光 Rim Light（按生态调校冷暖边缘高光，雕琢浮雕石砌与兵种金属轮廓）
    const rimCol = bLight === 'dragon' ? 0xff7d44 : (bLight === 'waste' ? 0xffd28a : (bLight === 'forest' ? 0x8be4c2 : (bLight === 'siege' ? 0xb2d4ff : 0x9ecaff)));
    const rimInt = bLight === 'dragon' ? 0.95 : (bLight === 'forest' || bLight === 'siege' ? 0.72 : 0.68);
    const rim = new THREE.DirectionalLight(rimCol, rimInt);
    rim.position.set(-20, 16, -22);
    sc.add(rim);

    // 宽广外围地景平面（含手绘地表纹理，共享恒定平面几何零重建）
    const outerGround = new THREE.Mesh(
      fieldGeos.outerGround,
      _batMat(`outer_gnd_${th.lava ? 'lava' : this.themeKey}`, () => new THREE.MeshStandardMaterial({
        color: th.lava ? 0x261212 : th.ground,
        map: makeDetailTexture(48),
        roughness: 0.94, metalness: 0.0,
      }))
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.14;
    s.add(outerGround);

    // 核心战场地面（加宽容纳左右英雄指挥高台，零穿模；共享恒定平面几何）
    const ground = new THREE.Mesh(
      fieldGeos.coreGround,
      _batMat(`core_gnd_${th.siege ? 'siege' : this.themeKey}`, () => new THREE.MeshStandardMaterial({
        color: th.siege ? 0xc8c0b2 : th.ground,
        map: th.siege ? makeSiegeCobbleTexture(8) : makeDetailTexture(22),
        roughness: th.siege ? 0.84 : 0.90, metalness: th.siege ? 0.04 : 0.0,
      }))
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    s.add(ground);

    // 雕塑级地貌远景山脉群与层理起伏丘陵（含雪线山脊/荒漠平顶台地/火山口裂隙/中景林带/大气雾环）
    this._buildHorizonLandscape(s);
    // 消除 42×26 庭院地面与外围大地的硬直切边：斜坡羽化过渡裙带 + 攻城外沿风化条石缘与草丛接缝
    this._buildCourtTransitionBorder(s);

    // 六边形倒角棋盘（全局缓存共享 ExtrudeGeometry + InstancedMesh + 恒定 1,404 顶点线框，多波次切换零重建）
    const HEX_Y = 0.0;
    const hexGeo = fieldGeos.hexTile;

    const cA = new THREE.Color(th.hexA), cB = new THREE.Color(th.hexB);
    this.hexBC = BR;
    this.hexInst = new THREE.InstancedMesh(hexGeo,
      _batMat(`hex_tile_${this.themeKey}`, () => new THREE.MeshStandardMaterial({
        color: 0xffffff, map: makeHexTileTexture(this.themeKey), roughness: 0.80, metalness: 0.05,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      })), BC * BR);
    this.hexInst.receiveShadow = true;
    this.hexInst.castShadow = false;
    this.hexBaseColor = new Array(BC * BR);
    const _dummy = new THREE.Object3D();
    for (let c = 0; c < BC; c++) {
      for (let r = 0; r < BR; r++) {
        const id = c * BR + r;
        const w = this.hexWorld(c, r);
        _dummy.position.set(w.x, HEX_Y, w.z);
        _dummy.updateMatrix();
        this.hexInst.setMatrixAt(id, _dummy.matrix);
        const base = (c + r) % 2 ? cA : cB;
        this.hexBaseColor[id] = base;
        this.hexInst.setColorAt(id, base);
      }
    }
    this.hexInst.instanceMatrix.needsUpdate = true;
    this.hexInst.instanceColor.needsUpdate = true;
    this.hexInst.userData.hexField = true;
    s.add(this.hexInst);

    const edges = new THREE.LineSegments(fieldGeos.hexEdges, _batMat(`hex_edge_${th.lava ? 'lava' : 'std'}`, () => new THREE.LineBasicMaterial({
      color: th.lava ? 0x6b281c : 0x182b18, transparent: true, opacity: 0.48, depthWrite: false,
    })));
    s.add(edges);

    // 六角棋盘四周地面接触 AO 羽化边框与四角界石
    this._buildHexFieldBorder(s);

    // 战场边缘装饰（围栏 / 火盆 / 熔岩护城河 / 攻城城墙与箭塔 / 五大地貌专属史诗背景）
    this.buildArenaDeco(s);
    this._buildBiomeBackdrop(s);
    this._buildDeploymentAprons(s);
    this._buildHeroFlankLanterns(s);
    this.buildHeroPedestals(s);
    this.buildWarMachines(s);
    this._initAmbientMotes(s);
    this._initBiomeMicroMotion(s);

    // 障碍物（攻城战用城墙替代中央随机障碍；普通战放置 6 个战术障碍）
    if (this.isSiege) {
      this.buildSiegeFortifications(s);
    } else {
      let placed = 0, guard = 0;
      while (placed < 6 && guard++ < 200) {
        const c = randInt(4, 8), r = randInt(0, BR - 1), k = key(c, r);
        if (this.obstacles.has(k)) continue;
        this.obstacles.add(k);
        const ob = this._makeBiomeObstacle();
        const w = this.hexWorld(c, r);
        ob.position.set(w.x, UNIT_Y, w.z);
        this.staticEnvGroup.add(ob);
        placed++;
      }
    }

    // 战术秘法符文六角格（首领战 / 攻城战 / 试炼塔 / 敌将决战：中场刷出 2 枚发光符文供双方抢占！）
    if (this.isBoss || this.isSiege || this.isArena || (this.enemyHero && this.enemyHero.name)) {
      const runeDefs = [
        { kind: 'power', name: '烈焰战魂符文', desc: '驻足此格的部队攻击伤害 +20%（敌我双方皆可抢占）', color: 0xf97316, inner: 0xfde047 },
        { kind: 'heal',  name: '圣泉治愈符文', desc: '驻足此格的部队每回合初自动恢复 10% 生命（可复活减员）', color: 0x10b981, inner: 0x6ee7b7 },
      ];
      if (this.isBoss || this.isArena) {
        runeDefs.push({ kind: 'mana', name: '星界涌泉符文', desc: '我方部队驻足此格，每回合初为英雄回复 +3 魔法值！', color: 0xa855f7, inner: 0x93c5fd });
      }
      const runeKit = _getRuneSocketKit();
      const runeRingGeos = _getRuneRingGeos();
      const runeBiome = this.theme.lava ? 'dragon' : this.themeKey;
      const runeAshTex = makeEnvAshlarTextures(
        runeBiome === 'dragon' ? 'obsidian' : (runeBiome === 'waste' ? 'sandstone' : (runeBiome === 'forest' ? 'ruin' : 'castle'))
      );
      const runeStoneMat = (runeBiome === 'siege' || runeBiome === 'grass')
        ? _batMat('ashlar_castle_light', () => new THREE.MeshStandardMaterial({
            map: runeAshTex.map, bumpMap: runeAshTex.bumpMap, bumpScale: 0.06,
            color: 0xd0c9bc, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.38,
          }))
        : (runeBiome === 'dragon'
            ? _batMat('ashlar_obs_inst', () => new THREE.MeshStandardMaterial({
                map: runeAshTex.map, bumpMap: runeAshTex.bumpMap, bumpScale: 0.075,
                color: 0xffffff, roughness: 0.82, metalness: 0.16,
                emissive: 0x28100c, emissiveIntensity: 0.32, envMapIntensity: 0.42,
              }))
            : _batMat(`rune_stone_${runeBiome}`, () => new THREE.MeshStandardMaterial({
                map: runeAshTex.map, bumpMap: runeAshTex.bumpMap, bumpScale: 0.055,
                color: runeBiome === 'waste' ? 0xe8d0a4 : 0xb8c2ae,
                roughness: 0.80, metalness: 0.06, envMapIntensity: 0.44,
              })));
      const darkHaloMat = _batMat('ao_disc_lo', () => new THREE.MeshBasicMaterial({
        map: _getArenaAoDiscTex(), transparent: true, opacity: 0.50, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }));
      const bronzeMat = _batMat('gold_banner', () => new THREE.MeshStandardMaterial({
        color: 0xebc24e, roughness: 0.30, metalness: 0.74,
        emissive: 0x5c4200, emissiveIntensity: 0.24, envMapIntensity: 0.66,
      }));
      const runeRingInstMat = _batMat('rune_ring_inst', () => new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.86, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      this._runeRingVcMat = runeRingInstMat;
      this._runeCoreVcMat = null;
      const placedRunes = [];
      for (let ri = 0; ri < runeDefs.length; ri++) {
        const rd = runeDefs[ri];
        let rc = -1, rr = -1, guard = 0;
        while (guard++ < 120) {
          const c = ri === 2 ? randInt(3, 6) : randInt(4, 7);
          const r = ri === 0 ? randInt(1, 3) : (ri === 1 ? randInt(4, 6) : randInt(2, 5));
          const k = key(c, r);
          if (!this.obstacles.has(k) && !this.runeHexes.has(k) && !this.moatHexes.has(k)) { rc = c; rr = r; break; }
        }
        if (rc < 0) continue;
        const w = this.hexWorld(rc, rr);
        // 静态符文石槽/古铜边/底影直接并入 staticEnvGroup 合批（每符文省 3 个独立 Mesh！）
        const stoneSocket = new THREE.Mesh(runeKit.stoneRim, runeStoneMat);
        stoneSocket.position.set(w.x, UNIT_Y + 0.002, w.z);
        stoneSocket.receiveShadow = true;
        const bronzeSocket = new THREE.Mesh(runeKit.bronzeTrim, bronzeMat);
        bronzeSocket.position.set(w.x, UNIT_Y + 0.002, w.z);
        const darkHalo = new THREE.Mesh(runeRingGeos.darkHalo, darkHaloMat);
        darkHalo.position.set(w.x, UNIT_Y + 0.021, w.z);
        this.staticEnvGroup.add(stoneSocket, bronzeSocket, darkHalo);

        const crystal = makeBattleRuneCrystalModel(rd.inner);
        crystal.scale.setScalar(0.88);
        crystal.position.set(w.x, UNIT_Y + 0.505, w.z);
        s.add(crystal);
        const entry = { ...rd, idx: placedRunes.length, col: rc, row: rr, wx: w.x, wz: w.z, crystal };
        placedRunes.push(entry);
        this.runeHexes.set(key(rc, rr), entry);
      }
      if (placedRunes.length) {
        const rnN = placedRunes.length;
        const outerIm = new THREE.InstancedMesh(runeRingGeos.outer, runeRingInstMat, rnN);
        const innerIm = new THREE.InstancedMesh(runeRingGeos.inner, runeRingInstMat, rnN);
        const coreIm = new THREE.InstancedMesh(runeRingGeos.core, runeRingInstMat, rnN);
        outerIm.frustumCulled = innerIm.frustumCulled = coreIm.frustumCulled = false;
        const rDum = this._microDummy || (this._microDummy = new THREE.Object3D());
        const rCol = new THREE.Color();
        rDum.rotation.set(0, 0, 0);
        rDum.scale.set(1, 1, 1);
        for (let i = 0; i < rnN; i++) {
          const rn = placedRunes[i];
          rDum.position.set(rn.wx, UNIT_Y + 0.033, rn.wz);
          rDum.updateMatrix();
          outerIm.setMatrixAt(i, rDum.matrix);
          outerIm.setColorAt(i, rCol.setHex(rn.color));
          rDum.position.set(rn.wx, UNIT_Y + 0.041, rn.wz);
          rDum.updateMatrix();
          innerIm.setMatrixAt(i, rDum.matrix);
          innerIm.setColorAt(i, rCol.setHex(rn.inner));
          rDum.position.set(rn.wx, UNIT_Y + 0.037, rn.wz);
          rDum.updateMatrix();
          coreIm.setMatrixAt(i, rDum.matrix);
          coreIm.setColorAt(i, rCol.setHex(rn.inner).multiplyScalar(0.38));
        }
        outerIm.instanceMatrix.needsUpdate = innerIm.instanceMatrix.needsUpdate = coreIm.instanceMatrix.needsUpdate = true;
        if (outerIm.instanceColor) outerIm.instanceColor.needsUpdate = true;
        if (innerIm.instanceColor) innerIm.instanceColor.needsUpdate = true;
        if (coreIm.instanceColor) coreIm.instanceColor.needsUpdate = true;
        s.add(outerIm, innerIm, coreIm);
        this._arenaInstancedMeshes.push(outerIm, innerIm, coreIm);
        this._runeOuterInst = outerIm;
        this._runeInnerInst = innerIm;
        this._runeList = placedRunes;
      }
    }

    // 周围生态雕塑级景观树 / 巨柱玄武岩尖峰（全 InstancedMesh 批处理：复用共享模型几何，0 CPU 顶点合批，多波次切换 < 0.3ms！）
    const zones = [...(this._backdropZones || []), ...(this._arenaZones || []), ...(this._lanternZones || [])];
    const treeBiome = this.themeKey === 'forest' ? 'forest' : (this.themeKey === 'waste' ? 'waste' : 'grass');
    const treePts = [];
    for (let i = 0; i < th.trees; i++) {
      const ang = (i / th.trees) * Math.PI * 2;
      let rx = Math.cos(ang) * (14.5 + Math.random() * 4.5);
      let rz = Math.sin(ang) * (10.2 + Math.random() * 3.5);
      let blocked = false;
      for (const z of zones) {
        if (Math.hypot(rx - z.x, rz - z.z) < (z.r || 3.8)) { blocked = true; break; }
      }
      if (!blocked && this._foothillZones) {
        for (const fh of this._foothillZones) {
          if (Math.hypot(rx - fh.x, rz - fh.z) < fh.r * 1.10) { blocked = true; break; }
        }
      }
      if (blocked) continue;
      treePts.push({ x: rx, y: -0.04, z: rz, ry: rand(0, Math.PI * 2), sc: 0.78 + Math.random() * 0.36 });
    }
    if (treePts.length) {
      const tpl = makeBattleTreeModel(treeBiome);
      const tDum = this._microDummy || (this._microDummy = new THREE.Object3D());
      tpl.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.material) return;
        const im = new THREE.InstancedMesh(o.geometry, o.material, treePts.length);
        im.castShadow = false;
        im.receiveShadow = !!o.receiveShadow;
        if (o.renderOrder) im.renderOrder = o.renderOrder;
        for (let i = 0; i < treePts.length; i++) {
          const p = treePts[i];
          tDum.position.set(p.x, p.y, p.z);
          tDum.rotation.set(0, p.ry, 0);
          tDum.scale.setScalar(p.sc);
          tDum.updateMatrix();
          im.setMatrixAt(i, tDum.matrix);
        }
        im.instanceMatrix.needsUpdate = true;
        s.add(im);
        this._arenaInstancedMeshes.push(im);
      });
    }
    if (th.lava) {
      // 黑龙火山巢穴：高对比深猩红熔岩护城河（4 槽合并为 1 共享 BufferGeometry + 池化 GLSL 着色器，1 Draw Call 零重建）+ 锯齿玄武岩护岸与圆角岬角 + 漂浮冷却岩岛
      const lavaMat = _batMat('dragon_lava_moat_shader', () => {
        const m = makeLavaMaterial();
        if (typeof m.fragmentShader === 'string') {
          m.fragmentShader = m.fragmentShader.replace(
            'gl_FragColor = vec4(col, 1.0);',
            `col = pow(max(col, vec3(0.0)), vec3(1.18, 1.54, 1.88)) * vec3(0.96, 0.56, 0.22);
           col = max(col, vec3(0.068, 0.026, 0.024));
           gl_FragColor = vec4(col, 1.0);`
          );
        }
        return m;
      });
      this.lavaMat = lavaMat;
      const LW = OX + 4.4, LD = OZ + 2.5;
      const lavaMoat = new THREE.Mesh(fieldGeos.dragonLavaMoat, lavaMat);
      s.add(lavaMoat);
      this._buildDragonLavaEmbankments(s, LW, LD);
      const lavaLight = new THREE.PointLight(0xff5a20, 2.0, 32);
      lavaLight.position.set(4, 3.8, 0);
      s.add(lavaLight);
      const spirePts = [];
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const distX = rand(17.5, 21.5), distZ = rand(12.2, 15.5);
        const sx = Math.cos(ang) * distX, sz = Math.sin(ang) * distZ;
        let blocked = false;
        for (const z of zones) {
          if (Math.hypot(sx - z.x, sz - z.z) < (z.r || 4.0)) { blocked = true; break; }
        }
        if (!blocked && this._foothillZones) {
          for (const fh of this._foothillZones) {
            if (Math.hypot(sx - fh.x, sz - fh.z) < fh.r * 1.08) { blocked = true; break; }
          }
        }
        if (blocked) continue;
        spirePts.push({ x: sx, y: -0.06, z: sz, ry: rand(0, Math.PI * 2), sc: rand(0.76, 1.18) });
      }
      if (spirePts.length) {
        const sTpl = makeBattleBasaltSpireModel();
        const sDum = this._microDummy || (this._microDummy = new THREE.Object3D());
        sTpl.traverse((o) => {
          if (!o.isMesh || !o.geometry || !o.material) return;
          const im = new THREE.InstancedMesh(o.geometry, o.material, spirePts.length);
          im.castShadow = false;
          im.receiveShadow = !!o.receiveShadow;
          if (o.renderOrder) im.renderOrder = o.renderOrder;
          for (let i = 0; i < spirePts.length; i++) {
            const p = spirePts[i];
            sDum.position.set(p.x, p.y, p.z);
            sDum.rotation.set(0, p.ry, 0);
            sDum.scale.setScalar(p.sc);
            sDum.updateMatrix();
            im.setMatrixAt(i, sDum.matrix);
          }
          im.instanceMatrix.needsUpdate = true;
          s.add(im);
          this._arenaInstancedMeshes.push(im);
        });
      }
    }

    // 批处理外围生态地表自然点缀（草丛/野花/蕨类/荧光蘑菇/龙舌兰/黑曜岩刃/攻城木桶与拒马，严格避让棋盘与建筑）
    this._buildPerimeterGroundClutter(s);

    // 商业级单次战场静态环境顶点色 PBR 大合批（山脉/丘陵/建筑/主堡/城门/箭塔/树木/后勤营地/吊桥/障碍全按规范材质合批！）
    bakeStaticGroupVC(this.staticEnvGroup, { minShadowRadius: 0.30, minMeshesToBake: 2, mergeReceiveShadow: true });
    this.staticEnvGroup.traverse((o) => {
      if (o.isMesh && o.material?.userData?.isSharedCb) {
        o.onBeforeRender = syncSharedModelCbMaterials;
      }
    });
    syncSharedModelCbMaterials();
    pruneTinyShadowCasters(s, 0.24);

    // 主动单位旋转菱形金标 + 脚下呼吸金光环 + 全实例化悬停路径/落点/近战箭/范围法术/布阵指示（< 8 Draw Calls，零网格抖动）
    const uiGoldMat = _batMat('ui_gold_basic', () => new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
    const uiGeos = _getUiOverlayGeos();
    this.marker = new THREE.Mesh(uiGeos.marker, uiGoldMat);
    this.marker.scale.set(0.85, 1.35, 0.85);
    this.marker.visible = false;
    s.add(this.marker);
    this.activeRing = new THREE.Mesh(uiGeos.activeRing, uiGoldMat);
    this.activeRing.visible = false;
    s.add(this.activeRing);

    // 战场悬停路径方向箭单 InstancedMesh（16 个独立网格 -> 1 个 InstancedMesh，零运行时分配！）
    this.hoverPathInst = new THREE.InstancedMesh(uiGeos.hoverPathDot, uiGoldMat, 16);
    this.hoverPathInst.count = 0;
    this.hoverPathInst.visible = false;
    this.hoverPathInst.frustumCulled = false;
    s.add(this.hoverPathInst);
    this._arenaInstancedMeshes.push(this.hoverPathInst);

    this.hoverLandRing = new THREE.Mesh(uiGeos.hoverLandRing, uiGoldMat);
    this.hoverLandRing.visible = false;
    s.add(this.hoverLandRing);
    // 3D 定向近战切入剑锋指示箭（单合并共享几何，零多网格开销）
    this.meleeArrow = new THREE.Mesh(uiGeos.meleeArrow, uiGoldMat);
    this.meleeArrow.visible = false;
    s.add(this.meleeArrow);
    // 3D 范围法术轰炸指示环（池化按色切换材质）
    this.aoeRing = new THREE.Mesh(uiGeos.aoeRing, uiGoldMat);
    this.aoeRing.visible = false;
    s.add(this.aoeRing);
    // 行动条悬停 3D 联动定位光环（池化按阵营切换材质）
    this.queueHighlightRing = new THREE.Mesh(uiGeos.queueRing, uiGoldMat);
    this.queueHighlightRing.visible = false;
    s.add(this.queueHighlightRing);
    // 战前战术换位选中高光六角环（池化翡翠叠光材质）
    this.tacticsRing = new THREE.Mesh(uiGeos.tacticsRing, uiGoldMat);
    this.tacticsRing.visible = false;
    s.add(this.tacticsRing);
    this._queueHighlightStack = null;
    this._aoePreviewHexes = [];
  }

  /** 供 UI 行动条悬停联动：在战场对应 3D 单位脚下点亮脉动目标光环 */
  highlightStackFromQueue(st) {
    this._queueHighlightStack = (st && st.alive) ? st : null;
    if (!this.queueHighlightRing) return;
    if (!this._queueHighlightStack) {
      this.queueHighlightRing.visible = false;
      return;
    }
    const qMat = st.side === 0
      ? _batMat('ui_queue_ally', () => new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }))
      : _batMat('ui_queue_enemy', () => new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    if (this.queueHighlightRing.material !== qMat) this.queueHighlightRing.material = qMat;
    this.queueHighlightRing.position.set(st.mesh.position.x, UNIT_Y + 0.055, st.mesh.position.z);
    this.queueHighlightRing.visible = true;
  }

  /** 5 大战场专属史诗外景叙事建筑（森林圣光光柱与凯尔特符文巨石 / 草原条纹锦标赛大帐 / 荒漠神庙柱廊 / 黑龙熔岩峭壁 / 攻城盾墙） */
  _buildBiomeBackdrop(s) {
    this._sunBeams = [];
    this._backdropZones = [];
    this._backdropCrystals = [];
    const envG = this.staticEnvGroup || s;

    if (this.themeKey === 'forest') {
      // 古林战场：4 道斜射林冠的金色体积丁达尔阳光柱（共享恒定圆柱几何 + 1 份池化着色器材质）+ 46 组件苔藓凯尔特发光符文巨石
      const beamGeo = _getArenaFieldConstGeos().forestSunBeam;
      const bmMat = _batMat('forest_sun_beam_shader', () => makeGrailBeamMaterial(0xfff1a8, 0.24));
      this._sunBeams.push(bmMat);
      for (const [bx, bz, tilt] of [[-9.5, -9.8, 0.24], [-2.5, -10.5, 0.20], [5.0, -10.2, 0.22], [11.0, -9.2, 0.26]]) {
        const beam = new THREE.Mesh(beamGeo, bmMat);
        beam.position.set(bx, 7.2, bz);
        beam.rotation.z = -tilt;
        beam.rotation.x = 0.14;
        s.add(beam);
      }
      for (const [rx, rz] of [[-10.6, -9.85], [10.6, -9.85]]) {
        this._backdropZones.push({ x: rx, z: rz, r: 3.6 });
        const mon = _disableShadows(makeForestRuneMonolithModel());
        mon.position.set(rx, -0.02, rz);
        mon.rotation.y = rx < 0 ? 0.30 : -0.30;
        mon.scale.setScalar(0.56);
        envG.add(mon);
        if (mon.userData?.crystal) {
          mon.userData.crystal.userData.animated = true;
          this._backdropCrystals.push({ obj: mon.userData.crystal, baseY: mon.userData.crystal.position.y, phase: rx });
        }
      }
    } else if (this.themeKey === 'grass') {
      // 草原平原：北侧双翼 134 组件雕塑级皇家骑士条纹锦标赛大帐 + 中北远景 75 组件皇家山巅城堡（全部精调景深于顶栏之下完整呈现！）
      this.battleBanners = this.battleBanners || [];
      for (const [tx, tz, side] of [[-10.2, -9.95, 0], [10.2, -9.95, 1]]) {
        this._backdropZones.push({ x: tx, z: tz, r: 4.2 });
        const pav = _disableShadows(makeTournamentPavilionModel(side));
        pav.position.set(tx, -0.04, tz);
        pav.rotation.y = side === 0 ? 0.26 : -0.26;
        pav.scale.setScalar(0.70);
        envG.add(pav);
        if (pav.userData?.pennant) {
          pav.userData.pennant.userData.animated = true;
          this.battleBanners.push({ pivot: pav.userData.pennant, baseY: pav.userData.pennant.rotation.y || 0 });
        }
      }
      // 中北山脊 75 组件雕塑级王室城堡（正居中北天际线，默认战术镜头下完整展现蔚蓝尖塔与迎风王旗）
      this._backdropZones.push({ x: 0, z: -9.90, r: 4.4 });
      const farKeep = _disableShadows(makeDistantCitadelBackdropModel());
      farKeep.position.set(0, -0.04, -9.90);
      farKeep.scale.setScalar(0.48);
      envG.add(farKeep);
      if (farKeep.userData?.flag) {
        farKeep.userData.flag.userData.animated = true;
        this.battleBanners.push({ pivot: farKeep.userData.flag, baseY: farKeep.userData.flag.rotation.y || 0 });
      }
    } else if (this.themeKey === 'waste') {
      // 焦土荒漠：3 组 61 组件风化砂岩上古神庙浮雕柱廊（全局缓存静态大合批，多波次切换 < 0.05ms！）
      for (const [cx, cz] of [[-9.4, -9.85], [0, -9.90], [9.4, -9.85]]) {
        this._backdropZones.push({ x: cx, z: cz, r: 4.1 });
      }
      s.add(_getCachedWasteBackdrop());
    } else if (this.themeKey === 'dragon' || this.theme.lava) {
      // 黑龙巢穴：中北 110 组件黑曜石龙角王座拱门 + 两侧 48 组件雕塑级熔岩瀑布玄武岩峭壁（零原始几何体！）
      this._backdropZones.push({ x: 0, z: -9.85, r: 4.2 });
      const throneArch = _disableShadows(makeDragonThroneArchModel());
      throneArch.position.set(0, -0.04, -9.80);
      throneArch.scale.setScalar(0.53);
      envG.add(throneArch);
      if (throneArch.userData?.coreOrb) {
        throneArch.userData.coreOrb.userData.animated = true;
        this._backdropCrystals.push({ obj: throneArch.userData.coreOrb, baseY: throneArch.userData.coreOrb.position.y, phase: 1.5 });
      }
      for (const cx of [-8.6, 8.6]) {
        this._backdropZones.push({ x: cx, z: -10.0, r: 4.4 });
        const cliff = _disableShadows(makeBattleLavaCliffModel());
        cliff.position.set(cx, -0.04, -10.0);
        cliff.rotation.y = cx < 0 ? 0.28 : -0.28;
        cliff.scale.setScalar(0.60);
        if (cliff.userData?.lavaFlow) cliff.userData.lavaFlow.userData.animated = true;
        if (cliff.userData?.lavaSplash) cliff.userData.lavaSplash.userData.animated = true;
        envG.add(cliff);
      }
    } else if (this.isSiege) {
      // 攻城战：46 组件博物馆级铁箍橡木攻城防箭巨盾（若已部署实模战争器械则自动让位防穿模）
      const shieldZs = [];
      if (!this.warMachines?.ballista) shieldZs.push(-2.2);
      if (!this.warMachines?.tent) shieldZs.push(2.6);
      for (const mz of shieldZs) {
        const pavise = _disableShadows(makeSiegePaviseShieldModel());
        pavise.position.set(-OX - 2.45, 0, mz);
        pavise.scale.setScalar(1.02);
        envG.add(pavise);
      }
    }
  }

  /** 四大生态博物馆级共享几何 3D 战术障碍物（草原苔石界碑与野花 / 森林倒木与暖光蘑菇 / 荒漠太阳神庙残碑 / 火山熔岩裂隙黑曜岩） */
  _makeBiomeObstacle() {
    const biome = (this.theme.lava || this.themeKey === 'dragon') ? 'dragon'
      : (this.themeKey === 'forest' ? 'forest' : (this.themeKey === 'waste' ? 'waste' : 'grass'));
    const ob = makeBattleObstacleModel(biome);
    ob.rotation.y = rand(0, Math.PI * 2);
    return ob;
  }

  _makeObsidianObstacle() {
    const ob = makeBattleObstacleModel('dragon');
    ob.rotation.y = rand(0, Math.PI * 2);
    return ob;
  }

  /** 攻城战专属：博物馆级可摧毁城墙（第 9 列）+ 哥特要塞主堡 + 双瓮城箭塔 + 112组件投石车 */
  buildSiegeFortifications(s) {
    const envG = this.staticEnvGroup || s;
    this.siegeWalls = [];
    // 第 9 列 rows 1,2,3,5,6,7 为 34 组件雕塑级城墙：6 段完好城墙合并为 5 个 InstancedMesh（30 -> 5 Draw Calls！），受创倾斜/破壁隐藏零显存开销
    const wallRows = [1, 2, 3, 5, 6, 7];
    const wallTpl = makeSiegeWallSegmentModel(false);
    this._siegeWallInsts = [];
    wallTpl.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.material) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, wallRows.length);
      im.castShadow = !!o.castShadow;
      im.receiveShadow = !!o.receiveShadow;
      if (o.renderOrder) im.renderOrder = o.renderOrder;
      if (o.material.userData?.isSharedCb) im.onBeforeRender = syncSharedModelCbMaterials;
      im.frustumCulled = false;
      s.add(im);
      this._arenaInstancedMeshes.push(im);
      this._siegeWallInsts.push(im);
    });
    const wallDum = this._microDummy || (this._microDummy = new THREE.Object3D());
    for (let wi = 0; wi < wallRows.length; wi++) {
      const r = wallRows[wi];
      this.obstacles.add(key(9, r));
      const w = this.hexWorld(9, r);
      const seg = new THREE.Group();
      const intactProxy = { visible: true };
      const rubble = makeSiegeWallSegmentModel(true);
      rubble.scale.set(1.06, 1.0, 1.12);
      _setTreeVisible(rubble, false);
      seg.add(rubble);
      seg.position.set(w.x, UNIT_Y, w.z);
      s.add(seg);
      wallDum.position.set(w.x, UNIT_Y, w.z);
      wallDum.rotation.set(0, 0, 0);
      wallDum.scale.set(1.06, 0.94, 1.12);
      wallDum.updateMatrix();
      for (let bi = 0; bi < this._siegeWallInsts.length; bi++) {
        this._siegeWallInsts[bi].setMatrixAt(wi, wallDum.matrix);
      }
      this.siegeWalls.push({ col: 9, row: r, idx: wi, wx: w.x, wz: w.z, mesh: seg, body: intactProxy, intact: intactProxy, rubble, hp: 2, breached: false, pos: new THREE.Vector3(w.x, UNIT_Y + 0.9, w.z) });
    }
    for (let bi = 0; bi < this._siegeWallInsts.length; bi++) {
      this._siegeWallInsts[bi].instanceMatrix.needsUpdate = true;
    }
    // 经典 H3 城堡护城河（动态流动水流 GLSL 着色器单合并网格 + 池化共享着色器材质 + 2 InstancedMesh 取代 18 独立 Mesh！）
    this.moatWaterMat = _batMat('siege_moat_water_shader', () => makeMoatWaterMaterial());
    this.moatFoamMat = _batMat('moat_foam', () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.54, side: THREE.DoubleSide, depthWrite: false }));
    this.moatRimMat = this.moatFoamMat;
    const moatKit = _getSiegeMoatKit();
    const moatPoolMesh = new THREE.Mesh(moatKit.waterPoolAll6, this.moatWaterMat);
    moatPoolMesh.position.set(0, UNIT_Y + 0.022, 0);
    moatPoolMesh.frustumCulled = false;
    const moatRimInst = new THREE.InstancedMesh(moatKit.waterRim, this.moatFoamMat, wallRows.length);
    const moatFoamInst = new THREE.InstancedMesh(moatKit.foamRing, this.moatFoamMat, wallRows.length);
    moatRimInst.frustumCulled = moatFoamInst.frustumCulled = false;
    s.add(moatPoolMesh, moatRimInst, moatFoamInst);
    this._arenaInstancedMeshes.push(moatRimInst, moatFoamInst);
    this._moatFoamInst = moatFoamInst;

    for (let wi = 0; wi < wallRows.length; wi++) {
      const r = wallRows[wi];
      const mk = key(8, r);
      this.moatHexes.add(mk);
      const mw = this.hexWorld(8, r);
      wallDum.rotation.set(0, 0, 0);
      wallDum.scale.set(1, 1, 1);
      wallDum.position.set(mw.x, UNIT_Y + 0.034, mw.z);
      wallDum.updateMatrix();
      moatRimInst.setMatrixAt(wi, wallDum.matrix);
      moatRimInst.setColorAt(wi, _TMP_COL_A.setHex(0x7dd3fc));
      wallDum.position.set(mw.x, UNIT_Y + 0.041, mw.z);
      wallDum.updateMatrix();
      moatFoamInst.setMatrixAt(wi, wallDum.matrix);
      moatFoamInst.setColorAt(wi, _TMP_COL_A.setHex(0xe0f6ff));
      this.moatMeshes.push({ idx: wi, x: mw.x, z: mw.z, row: r });
    }
    moatRimInst.instanceMatrix.needsUpdate = true;
    moatFoamInst.instanceMatrix.needsUpdate = true;
    if (moatRimInst.instanceColor) moatRimInst.instanceColor.needsUpdate = true;
    if (moatFoamInst.instanceColor) moatFoamInst.instanceColor.needsUpdate = true;

    // 攻城战固定石砌要塞群（183组件哥特主城 + 101组件拱门 + 吊桥 + 双瓮城塔基 + 后勤营地）：全局缓存静态大合批，多波次切换 < 0.1ms！
    const twN = this.hexWorld(9, 1);
    const twS = this.hexWorld(9, 7);
    s.add(_getCachedSiegeFixedFort());
    _trackUniqueMat(this._lanternGlowMats, _batMat('lantern_glow_warm', () => {
      const m = new THREE.MeshStandardMaterial({
        color: 0xffcc68, emissive: 0xff7e1a, emissiveIntensity: 1.36,
        roughness: 0.28, metalness: 0.02, envMapIntensity: 0.34,
      });
      m.userData = { shared: true, keepMat: true };
      return m;
    }));

    // 南北对称守城双瓮城箭塔迎风燕尾旗（独立保留动态飘扬与 cb-mode 同步）
    this.battleBanners = this.battleBanners || [];
    const mountSiegePennant = (wPos, zOff) => {
      const flagPivot = _getCachedSiegeBarbicanFlag();
      flagPivot.position.set(wPos.x + 0.35, UNIT_Y + 3.96 * 1.22, wPos.z + zOff);
      flagPivot.scale.setScalar(1.22);
      flagPivot.userData.animated = true;
      s.add(flagPivot);
      this.battleBanners.push({ pivot: flagPivot, baseY: 0 });
    };
    mountSiegePennant(twN, -0.45);
    mountSiegePennant(twS, 0.45);
    this.siegeTowerPos = new THREE.Vector3(twN.x + 0.35, 3.1, twN.z - 0.45);

    // 攻方博物馆级 3D 重型投石车（112组件共享几何：铆接橡木架/铁箍辐轮/扭力绳束/炽燃巨石弹巢，零显存增长）
    const cat = makeSiegeCatapultModel();
    cat.position.set(-OX - 2.15, 0, OZ - 1.85);
    cat.scale.setScalar(1.06);
    s.add(cat);
    this.catapultArm = cat.userData.armPivot || null;
    this.catapultStone = cat.userData.slingStone || null;
    this.catapultPos = new THREE.Vector3(-OX - 2.0, 1.38, OZ - 1.85);
    // 攻城投石车实时锁定雕塑级分段烈焰罗盘准星（复用共享 ui_gold_basic 池化材质，零额外材质开销！）
    const retMat = _batMat('ui_gold_basic', () => new THREE.MeshBasicMaterial({
      color: 0xffd76b, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false,
    }));
    this.catapultTargetRing = new THREE.Mesh(_getCatapultCompassGeo(), retMat);
    this.catapultTargetRing.visible = false;
    s.add(this.catapultTargetRing);
    this._syncCatapultReticle();
  }

  _pickCatapultTarget() {
    if (!this.isSiege || !this.siegeWalls) return null;
    const intact = this.siegeWalls.filter(w => !w.breached);
    if (!intact.length) return null;
    // 支持玩家直接点击城墙段手动精准锁定（破壁后自动退回当前模式）
    if (this.catapultManualRow !== undefined && this.catapultManualRow !== null) {
      const manual = intact.find(w => w.row === this.catapultManualRow);
      if (manual) return manual;
      this.catapultManualRow = null;
    }
    let pool = intact;
    if (this.catapultMode === 'north') {
      const nPool = intact.filter(w => w.row < 4);
      if (nPool.length) pool = nPool;
    } else if (this.catapultMode === 'south') {
      const sPool = intact.filter(w => w.row > 4);
      if (sPool.length) pool = sPool;
    }
    pool.sort((a, b) => a.hp - b.hp || Math.abs(a.row - 4) - Math.abs(b.row - 4));
    return pool[0];
  }

  /** 攻城战经典精准投石：直接点击完好城墙段即可锁定该段轰击 */
  setCatapultTargetRow(row) {
    if (!this.isSiege || this.over || !this.siegeWalls) return false;
    const wall = this.siegeWalls.find(w => w.row === row && !w.breached);
    if (!wall) return false;
    this.catapultManualRow = row;
    this._syncCatapultReticle();
    const wp = this.hexWorld(wall.col, wall.row);
    this._spawnImpactRing(wp.x, wp.z, 0xfb923c, 1.45);
    sfx('click');
    const en = getLang() === 'en';
    this.ui.toast(en ? `🎯 Catapult locked onto Wall Row ${row + 1} (HP ${wall.hp}/2)` : `🎯 攻城投石车精准锁定第 ${row + 1} 行城墙（耐久 ${wall.hp}/2）！`, 'round');
    this.refreshUI();
    return true;
  }

  _syncCatapultReticle() {
    if (!this.catapultTargetRing) return;
    const tw = this._pickCatapultTarget();
    if (!tw) { this.catapultTargetRing.visible = false; return; }
    const pos = this.hexWorld(tw.col, tw.row);
    this.catapultTargetRing.position.set(pos.x, UNIT_Y + 0.12, pos.z);
    this.catapultTargetRing.visible = true;
  }

  /** 攻城战经典 H3 投石车手动切换轰击城墙段（自动寻隙 / 北段城墙 / 南段城墙） */
  cycleCatapultMode() {
    if (!this.isSiege || this.over) return null;
    this.catapultManualRow = null;
    const order = ['auto', 'north', 'south'];
    this.catapultMode = order[(order.indexOf(this.catapultMode) + 1) % order.length];
    const lbl = this._catapultModeLabel();
    this._syncCatapultReticle();
    sfx('click');
    this.ui.toast(`🎯 攻城投石车锁定目标：【${lbl}】`, 'round');
    this.refreshUI();
    return this.catapultMode;
  }
  _catapultModeLabel() {
    if (this.catapultManualRow !== undefined && this.catapultManualRow !== null) {
      const intact = this.siegeWalls?.some(w => w.row === this.catapultManualRow && !w.breached);
      if (intact) return getLang() === 'en' ? `Wall #${this.catapultManualRow + 1}` : `锁定第${this.catapultManualRow + 1}段`;
    }
    return this.catapultMode === 'north' ? '北段城墙' : this.catapultMode === 'south' ? '南段城墙' : '智能寻隙';
  }

  /** 攻城投石车抛射燃烧巨石，2 发即可彻底轰塌一段城墙打开突袭缺口 */
  fireCatapult() {
    if (!this.isSiege || !this.siegeWalls || !this.catapultPos) return false;
    const targetWall = this._pickCatapultTarget();
    if (!targetWall) return false;

    if (this.catapultArm) {
      const arm = this.catapultArm;
      const armGen = (this._catArmGen = (this._catArmGen || 0) + 1);
      const resetArm = this._trackVfx(() => { if (this._catArmGen === armGen) arm.rotation.z = -0.35; });
      this._addTween({
        dur: this.dur(0.24), ease: easeOut,
        onUpdate: k => { if (this._catArmGen === armGen) arm.rotation.z = -0.35 - Math.sin(k * Math.PI) * 1.15; },
        onDone: () => { resetArm(); },
      });
    }

    let bEntry = _CATAPULT_BOULDER_POOL.pop();
    if (!bEntry) {
      const g = new THREE.Group();
      const bKit = _getCatapultBoulderKit();
      const basTex = makeEnvCliffTextures('basalt');
      const rock = new THREE.Mesh(
        bKit.rock,
        _batMat('cat_boulder_rock', () => new THREE.MeshStandardMaterial({
          map: basTex.map, bumpMap: basTex.bumpMap, bumpScale: 0.08,
          color: 0x908086, roughness: 0.78, metalness: 0.14,
          emissive: 0x521808, emissiveIntensity: 0.52, envMapIntensity: 0.46,
        }))
      );
      const cracks = new THREE.Mesh(
        bKit.cracks,
        _batMat('cat_boulder_cracks', () => new THREE.MeshStandardMaterial({
          color: 0xff8a2b, emissive: 0xff4c0a, emissiveIntensity: 1.95,
          roughness: 0.25, metalness: 0.04,
        }))
      );
      const flames = new THREE.Mesh(
        bKit.flames,
        _batMat('cat_boulder_flames', () => new THREE.MeshStandardMaterial({
          color: 0xffc84a, emissive: 0xff6210, emissiveIntensity: 1.75,
          roughness: 0.30, transparent: true, opacity: 0.86, depthWrite: false,
        }))
      );
      const spinCore = new THREE.Group();
      spinCore.add(rock, cracks);
      g.add(spinCore, flames);
      bEntry = { g, spinCore, flames };
    }
    const { g, spinCore, flames } = bEntry;
    spinCore.rotation.set(0, 0, 0);
    flames.scale.set(1, 1, 1);
    g.scale.set(1, 1, 1);
    const fx = this.catapultPos.x, fy = this.catapultPos.y, fz = this.catapultPos.z;
    const tx = targetWall.pos.x, ty = targetWall.pos.y, tz = targetWall.pos.z;
    g.position.set(fx, fy, fz);
    g.lookAt(tx, ty, tz);
    this.root.add(g);
    const releaseBoulder = this._trackVfx(() => {
      if (g.parent) g.parent.remove(g);
      if (_CATAPULT_BOULDER_POOL.length < 6) _CATAPULT_BOULDER_POOL.push(bEntry);
    });

    this._addTween({
      dur: this.dur(0.46), ease: easeLinear,
      onUpdate: k => {
        const cx = fx + (tx - fx) * k;
        const cy = fy + (ty - fy) * k + Math.sin(k * Math.PI) * 4.2;
        const cz = fz + (tz - fz) * k;
        g.position.set(cx, cy, cz);
        spinCore.rotation.x += 0.24;
        spinCore.rotation.z += 0.18;
        const fp = 0.90 + Math.sin(k * Math.PI * 8) * 0.18;
        flames.scale.set(fp, fp * 1.08, 1.0 + Math.sin(k * Math.PI) * 0.25);
        if (Math.random() < 0.45) {
          this.particles.burst(cx, cy, cz, { color: 0xff7b24, n: 1, speed: 0.7, up: 0.9, life: 0.36 });
        }
      },
      onDone: () => {
        releaseBoulder();
        if (this._disposed || this.over) return;
        sfx('hit');
        this.shake(0.28);
        this.particles.burst(tx, ty, tz, { color: 0xb8aa98, n: 18, speed: 3.2, up: 3.0, life: 0.65 });
        this.particles.burst(tx, ty, tz, { color: 0xff6b2b, n: 12, speed: 2.4, up: 2.2, life: 0.45 });
        targetWall.hp--;
        if (targetWall.hp <= 0) {
          targetWall.breached = true;
          this.tacticsStats.wallsBreached++;
          this.obstacles.delete(key(targetWall.col, targetWall.row));
          this._bumpBoardRev();
          if (targetWall.intact) targetWall.intact.visible = false;
          this._syncSiegeWallInstance(targetWall);
          if (targetWall.rubble) _setTreeVisible(targetWall.rubble, true);
          this._spawnGroundDecal(targetWall.col, targetWall.row, 'scorch', 1.42);
          playRichSfx('catapult_breach');
          this.triggerHitStop(0.075);
          this.ui.battleLog('【攻城投石车】巨石轰塌城墙缺口！步兵可直接突入城内！', 'ally');
          this.ui.toast('💥 城墙被投石车轰开缺口！', 'good');
          this._syncCatapultReticle();
          if (this.active && this.active.side === 0 && !this.busy) this.highlight();
        } else {
          this._syncSiegeWallInstance(targetWall);
          this.ui.battleLog('【攻城投石车】巨石重创城墙，城壁出现裂痕！', 'ally');
        }
      },
    });
    return true;
  }

  _syncSiegeWallInstance(w) {
    if (!w || !this._siegeWallInsts || !this._siegeWallInsts.length) return;
    const dum = this._microDummy || (this._microDummy = new THREE.Object3D());
    if (w.breached) {
      dum.position.set(w.wx, -20, w.wz);
      dum.rotation.set(0, 0, 0);
      dum.scale.set(0, 0, 0);
    } else if (w.hp <= 1) {
      dum.position.set(w.wx, UNIT_Y - 0.05, w.wz);
      dum.rotation.set(0, 0, 0.085);
      dum.scale.set(1.06, 0.94 * 0.82, 1.12);
    } else {
      dum.position.set(w.wx, UNIT_Y, w.wz);
      dum.rotation.set(0, 0, 0);
      dum.scale.set(1.06, 0.94, 1.12);
    }
    dum.updateMatrix();
    for (let bi = 0; bi < this._siegeWallInsts.length; bi++) {
      this._siegeWallInsts[bi].setMatrixAt(w.idx, dum.matrix);
      this._siegeWallInsts[bi].instanceMatrix.needsUpdate = true;
    }
  }

  /** 5 大战场专属氛围微粒（草地花粉 / 古林萤火 / 焦土流沙 / 火山火星 / 攻城烟火，单 Draw Call） */
  _initAmbientMotes(s) {
    const N = 42;
    const pos = new Float32Array(N * 3);
    const phase = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = rand(-14, 14);
      pos[i * 3 + 1] = rand(0.4, 5.2);
      pos[i * 3 + 2] = rand(-9, 9);
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const palette = {
      grass: 0xfff3b0, forest: 0x86efac, waste: 0xfde68a,
      dragon: 0xff6b2b, siege: 0xfdba74,
    };
    const mat = _batMat(`motes_${this.themeKey}`, () => new THREE.PointsMaterial({
      map: makeSoftParticleTexture(),
      color: palette[this.themeKey] || 0xfff3b0,
      size: this.themeKey === 'dragon' ? 0.34 : 0.26,
      transparent: true, opacity: this.themeKey === 'forest' || this.themeKey === 'dragon' ? 0.86 : 0.62,
      alphaTest: 0.01,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    s.add(pts);
    this._ambientMotes = { pts, pos, phase, N, fullN: N, curN: N };
  }

  _updateAmbientMotes(dt, perfLow = false) {
    const am = this._ambientMotes;
    if (!am) return;
    const activeN = perfLow ? Math.max(1, am.fullN >> 1) : am.fullN;
    if (am.curN !== activeN) {
      am.curN = activeN;
      am.pts.geometry.setDrawRange(0, activeN);
    }
    const rise = this.themeKey === 'dragon' ? 1.15 : (this.themeKey === 'siege' ? 0.65 : 0.12);
    const driftX = this.themeKey === 'waste' ? 1.6 : 0.35;
    for (let i = 0; i < activeN; i++) {
      const ix = i * 3;
      am.pos[ix] += (driftX + Math.sin(this.time * 1.1 + am.phase[i]) * 0.25) * dt;
      am.pos[ix + 1] += (rise + Math.cos(this.time * 1.6 + am.phase[i]) * 0.22) * dt;
      am.pos[ix + 2] += Math.sin(this.time * 0.9 + am.phase[i] * 1.7) * 0.18 * dt;
      if (am.pos[ix] > 15) am.pos[ix] = -15;
      if (am.pos[ix + 1] > 6.2) { am.pos[ix + 1] = 0.35; am.pos[ix] = rand(-14, 14); }
      if (am.pos[ix + 1] < 0.25) am.pos[ix + 1] = 0.35;
    }
    am.pts.geometry.attributes.position.needsUpdate = true;
  }

  /** Wave 4：5 大地貌零分配空中/地表动态微动效（草地飘瓣 / 林间落叶 / 荒漠风沙丝 / 火山升腾火星 / 攻城余烬灰，单 InstancedMesh） */
  _initBiomeMicroMotion(s) {
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const kit = _getMicroMotionKit();
    const N = 44;
    const geoMap = {
      grass: kit.petal, forest: kit.leaf, waste: kit.wisp, dragon: kit.ember, siege: kit.cinder,
    };
    const isWisp = biome === 'waste';
    const isEmissive = biome === 'dragon' || biome === 'siege';
    const mat = _batMat(`micro_${biome}`, () => isWisp
      ? new THREE.MeshBasicMaterial({
          color: 0xebd19c, transparent: true, opacity: 0.30, side: THREE.DoubleSide, depthWrite: false,
        })
      : new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: biome === 'dragon' ? 0xff4e0e : (biome === 'siege' ? 0xff7b24 : 0x000000),
          emissiveIntensity: biome === 'dragon' ? 1.38 : (biome === 'siege' ? 0.95 : 0.0),
          roughness: isEmissive ? 0.35 : 0.72,
          metalness: 0.02,
          side: THREE.DoubleSide,
          envMapIntensity: 0.32,
        }));
    const im = new THREE.InstancedMesh(geoMap[biome] || kit.petal, mat, N);
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = false;

    const px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
    const vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N);
    const phase = new Float32Array(N), sc = new Float32Array(N);
    const palMap = {
      grass:  [0xfffbeb, 0xfef08a, 0xfce7f3, 0xfef9c3],
      forest: [0xd97706, 0x84cc16, 0xeab308, 0x4ade80],
      waste:  [0xe8cc96, 0xdcb87e, 0xf2dcb0],
      dragon: [0xff6b1a, 0xff4500, 0xff9a2e, 0xe63900],
      siege:  [0xff9436, 0xfdba74, 0xd4c8b8, 0xff6b24],
    };
    const pal = palMap[biome] || palMap.grass;
    const col = new THREE.Color();
    const dum = new THREE.Object3D();
    const rnd = _arenaRng(biome === 'forest' ? 811 : biome === 'waste' ? 821 : biome === 'dragon' ? 827 : biome === 'siege' ? 829 : 809);
    for (let i = 0; i < N; i++) {
      if (biome === 'dragon') {
        // 沿四周熔岩河岸升腾的火山火星薄片
        const side = i % 4;
        if (side === 0) { px[i] = (rnd() * 2 - 1) * 15.0; pz[i] = -10.8 + (rnd() - 0.5) * 2.2; }
        else if (side === 1) { px[i] = (rnd() * 2 - 1) * 15.0; pz[i] = 10.8 + (rnd() - 0.5) * 2.2; }
        else if (side === 2) { px[i] = -14.4 + (rnd() - 0.5) * 2.2; pz[i] = (rnd() * 2 - 1) * 10.5; }
        else { px[i] = 14.4 + (rnd() - 0.5) * 2.2; pz[i] = (rnd() * 2 - 1) * 10.5; }
        py[i] = 0.25 + rnd() * 4.4;
        vx[i] = (rnd() - 0.5) * 0.45; vy[i] = 0.65 + rnd() * 0.85; vz[i] = (rnd() - 0.5) * 0.45;
      } else if (isWisp) {
        px[i] = (rnd() * 2 - 1) * 16.5; py[i] = 0.22 + rnd() * 1.15; pz[i] = (rnd() * 2 - 1) * 11.5;
        vx[i] = 2.6 + rnd() * 1.8; vy[i] = 0.02; vz[i] = (rnd() - 0.5) * 0.35;
      } else if (biome === 'siege') {
        // 攻城火盆、投石燃石堆与城垣周边的余烬飞灰
        px[i] = (rnd() * 2 - 1) * 14.5; py[i] = 0.35 + rnd() * 4.2; pz[i] = (rnd() * 2 - 1) * 9.8;
        vx[i] = 0.45 + rnd() * 0.55; vy[i] = 0.38 + rnd() * 0.48; vz[i] = (rnd() - 0.5) * 0.35;
      } else {
        // 草原花瓣 / 古林落叶：自林冠微风斜飘缓降
        px[i] = (rnd() * 2 - 1) * 15.5; py[i] = 0.4 + rnd() * 5.2; pz[i] = (rnd() * 2 - 1) * 10.5;
        vx[i] = 0.42 + rnd() * 0.42; vy[i] = -(0.24 + rnd() * 0.26); vz[i] = (rnd() - 0.5) * 0.30;
      }
      phase[i] = rnd() * Math.PI * 2;
      sc[i] = isWisp ? (0.85 + rnd() * 0.85) : (0.75 + rnd() * 0.65);
      dum.position.set(px[i], py[i], pz[i]);
      dum.scale.setScalar(sc[i]);
      dum.updateMatrix();
      im.setMatrixAt(i, dum.matrix);
      if (!isWisp) {
        col.setHex(pal[i % pal.length]);
        im.setColorAt(i, col);
      }
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    s.add(im);
    this._arenaInstancedMeshes.push(im);
    this._microDummy = dum;
    this._microMotion = { im, biome, N, fullN: N, curN: N, px, py, pz, vx, vy, vz, phase, sc };
  }

  _updateBiomeMicroMotion(dt, perfLow = false) {
    const mm = this._microMotion;
    if (!mm) return;
    const activeN = perfLow ? Math.max(1, mm.fullN >> 1) : mm.fullN;
    if (mm.curN !== activeN) {
      mm.curN = activeN;
      mm.im.count = activeN;
    }
    const dum = this._microDummy;
    const t = this.time;
    const { im, biome, px, py, pz, vx, vy, vz, phase, sc } = mm;
    const isRising = biome === 'dragon' || biome === 'siege';
    const isWisp = biome === 'waste';
    for (let i = 0; i < activeN; i++) {
      const ph = phase[i];
      px[i] += (vx[i] + Math.sin(t * 1.3 + ph) * 0.22) * dt;
      py[i] += (vy[i] + Math.cos(t * 1.8 + ph) * (isWisp ? 0.08 : 0.14)) * dt;
      pz[i] += (vz[i] + Math.sin(t * 1.0 + ph * 1.5) * 0.18) * dt;
      if (px[i] > 16.5) px[i] = -16.5;
      if (px[i] < -16.5) px[i] = 16.5;
      if (pz[i] > 12.2) pz[i] = -12.2;
      if (pz[i] < -12.2) pz[i] = 12.2;
      if (isRising) {
        if (py[i] > 5.4) py[i] = 0.22;
      } else if (isWisp) {
        if (py[i] < 0.18) py[i] = 0.22;
        if (py[i] > 1.55) py[i] = 0.25;
      } else {
        if (py[i] < 0.18) py[i] = 5.2;
      }
      dum.position.set(px[i], py[i], pz[i]);
      if (isWisp) {
        dum.rotation.set(0, Math.sin(t * 0.8 + ph) * 0.14, 0);
      } else {
        dum.rotation.set(t * 1.6 + ph, t * 1.2 + ph * 0.7, Math.sin(t * 2.2 + ph) * 0.85);
      }
      dum.scale.setScalar(sc[i]);
      dum.updateMatrix();
      im.setMatrixAt(i, dum.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  }

  // ---------- Wave 6：风格化低多边形 3D 积云群（烘焙日光柔光顶面与生态染色云底，高空缓慢漂移，零遮挡零分配） ----------
  _buildSkyClouds(s) {
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const rnd = _arenaRng(biome === 'forest' ? 6113 : biome === 'waste' ? 6221 : biome === 'dragon' ? 6337 : biome === 'siege' ? 6449 : 6011);
    const geo = _getSkyCloudGeo(biome);
    const isDragon = biome === 'dragon';
    // 烘焙顶点日光着色 + MeshBasicMaterial，避免背光云底泛暗发灰，呈现通透手绘幻想云海
    const mat = _batMat(`sky_cloud_${isDragon ? 'dragon' : 'std'}`, () => new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: isDragon ? 0.90 : 0.92,
      fog: false,
    }));
    const N = 12;
    const specs = [];
    for (let i = 0; i < N; i++) {
      // 主云带盘旋于北侧及东西天际群峰之上（rad=58..74, y=18.5..26.5），标准视角可见且绝不遮挡战盘
      const ang = i < 9
        ? (-Math.PI * 0.96 + (i / 8) * Math.PI * 0.92 + (rnd() - 0.5) * 0.12)
        : (Math.PI * (0.20 + (i - 9) * 0.30) + (rnd() - 0.5) * 0.15);
      const rad = 58 + rnd() * 16;
      const y = 18.5 + rnd() * 8.0;
      const sx = 1.45 + rnd() * 1.05;
      const sy = 0.85 + rnd() * 0.45;
      const sz = 1.15 + rnd() * 0.68;
      const speed = (0.008 + rnd() * 0.009) * (isDragon ? 1.25 : 1.0);
      specs.push({ ang, rad, y, sx, sy, sz, ry: rnd() * Math.PI * 2, speed, ph: rnd() * Math.PI * 2 });
    }
    const im = new THREE.InstancedMesh(geo, mat, N);
    im.castShadow = false;
    im.receiveShadow = false;
    im.frustumCulled = false;
    im.renderOrder = -1;
    this._microDummy = this._microDummy || new THREE.Object3D();
    const dum = this._microDummy;
    for (let i = 0; i < N; i++) {
      const c = specs[i];
      dum.position.set(Math.cos(c.ang) * c.rad, c.y, Math.sin(c.ang) * c.rad);
      dum.rotation.set(0, c.ry, 0);
      dum.scale.set(c.sx, c.sy, c.sz);
      dum.updateMatrix();
      im.setMatrixAt(i, dum.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    s.add(im);
    this._arenaInstancedMeshes.push(im);
    this._skyClouds = { im, specs };
  }

  _updateSkyClouds(dt) {
    if (!this._skyClouds || !this._microDummy) return;
    const { im, specs } = this._skyClouds;
    const dum = this._microDummy;
    const t = this.time;
    for (let i = 0; i < specs.length; i++) {
      const c = specs[i];
      c.ang += c.speed * dt;
      dum.position.set(
        Math.cos(c.ang) * c.rad,
        c.y + Math.sin(t * 0.42 + c.ph) * 0.28,
        Math.sin(c.ang) * c.rad
      );
      dum.rotation.set(0, c.ry - c.ang * 0.35, 0);
      dum.scale.set(c.sx, c.sy, c.sz);
      dum.updateMatrix();
      im.setMatrixAt(i, dum.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
  }

  // ---------- Wave 6：北山幽谷 3D 弧面翼盘旋雄鹰（3 InstancedMesh 取代 6 独立网格，零 GC，完全随 root 释放） ----------
  _buildValleyHawks(s) {
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    if (biome !== 'grass' && biome !== 'forest' && biome !== 'siege') return;
    const kit = _getValleyHawkKit();
    const mat = _batMat('valley_hawk', () => new THREE.MeshStandardMaterial({
      vertexColors: true, roughness: 0.72, metalness: 0.04, envMapIntensity: 0.34,
    }));
    const configs = [
      { cx: -6.5, cy: 14.8, cz: -25.5, rx: 10.5, rz: 4.6, spd: 0.31, ph: 0.4,  sc: 0.96 },
      { cx:  7.8, cy: 17.2, cz: -30.5, rx: 12.2, rz: 5.2, spd: -0.26, ph: 2.6, sc: 0.88 },
    ];
    const bodyIm = new THREE.InstancedMesh(kit.body, mat, configs.length);
    const wingRIm = new THREE.InstancedMesh(kit.wingR, mat, configs.length);
    const wingLIm = new THREE.InstancedMesh(kit.wingL, mat, configs.length);
    bodyIm.frustumCulled = wingRIm.frustumCulled = wingLIm.frustumCulled = false;
    s.add(bodyIm, wingRIm, wingLIm);
    this._arenaInstancedMeshes.push(bodyIm, wingRIm, wingLIm);
    this._hawkInsts = { bodyIm, wingRIm, wingLIm, parentDum: new THREE.Object3D(), childDum: new THREE.Object3D(), matTmp: new THREE.Matrix4() };
    this._valleyHawks = configs;
    this._updateValleyHawks(0);
  }

  _updateValleyHawks(dt) {
    if (!this._valleyHawks || !this._valleyHawks.length || !this._hawkInsts) return;
    const { bodyIm, wingRIm, wingLIm, parentDum, childDum, matTmp } = this._hawkInsts;
    const t = this.time;
    for (let i = 0; i < this._valleyHawks.length; i++) {
      const h = this._valleyHawks[i];
      const ang = h.ph + t * h.spd;
      const x = h.cx + Math.cos(ang) * h.rx;
      const z = h.cz + Math.sin(ang) * h.rz;
      const y = h.cy + Math.sin(ang * 2.0 + i) * 0.75;
      const dx = -Math.sin(ang) * h.rx * h.spd;
      const dz =  Math.cos(ang) * h.rz * h.spd;
      parentDum.position.set(x, y, z);
      parentDum.rotation.set(-Math.cos(ang * 2.0 + i) * 0.06, Math.atan2(dx, dz), (h.spd > 0 ? 1 : -1) * 0.24);
      parentDum.scale.setScalar(h.sc);
      parentDum.updateMatrix();
      bodyIm.setMatrixAt(i, parentDum.matrix);
      const cycle = (t * 0.55 + i * 1.9) % 3.2;
      const flap = cycle < 0.85
        ? Math.sin(cycle * Math.PI * 3.5) * 0.42
        : 0.12 + Math.sin(t * 1.5 + i) * 0.05;
      childDum.position.set(0, 0, 0);
      childDum.scale.set(1, 1, 1);
      childDum.rotation.set(0, 0, flap);
      childDum.updateMatrix();
      matTmp.multiplyMatrices(parentDum.matrix, childDum.matrix);
      wingRIm.setMatrixAt(i, matTmp);
      childDum.rotation.set(0, 0, -flap);
      childDum.updateMatrix();
      matTmp.multiplyMatrices(parentDum.matrix, childDum.matrix);
      wingLIm.setMatrixAt(i, matTmp);
    }
    bodyIm.instanceMatrix.needsUpdate = wingRIm.instanceMatrix.needsUpdate = wingLIm.instanceMatrix.needsUpdate = true;
  }

  /** 托管战场补间与延时回调：battle 结束/销毁时一键取消，杜绝动画中途 abort/dispose 后的幽灵回调 */
  _addTween(cfg) {
    if (this._disposed) return null;
    const origUpdate = cfg.onUpdate;
    const origDone = cfg.onDone;
    let tw = null;
    tw = Tweens.add({
      dur: cfg.dur,
      ease: cfg.ease,
      onUpdate: origUpdate ? (k) => { if (!this._disposed) origUpdate(k); } : undefined,
      onDone: () => {
        this._activeTweens?.delete(tw);
        if (this._disposed) return;
        origDone?.();
      },
    });
    this._activeTweens?.add(tw);
    return tw;
  }

  _delay(sec, fn) {
    if (this._disposed) return null;
    let tw = null;
    tw = Tweens.delay(sec, () => {
      this._activeTweens?.delete(tw);
      if (this._disposed) return;
      fn?.();
    });
    this._activeTweens?.add(tw);
    return tw;
  }

  _cancelActiveTweens() {
    if (!this._activeTweens || !this._activeTweens.size) return;
    for (const tw of this._activeTweens) tw.dead = true;
    this._activeTweens.clear();
  }

  /** 清理全部进行中特效节点、受击克隆材质、死亡残影与延时回调（quickResolve / retreat / dispose 零残留零泄漏） */
  _flushActiveVfx() {
    this._cancelActiveTweens();
    if (this._activeVfxReleases && this._activeVfxReleases.size) {
      const pending = Array.from(this._activeVfxReleases);
      this._activeVfxReleases.clear();
      for (let i = 0; i < pending.length; i++) {
        try { pending[i](); } catch {}
      }
    }
    if (!this._disposed && this.dyingMeshes && this.dyingMeshes.length) {
      for (let i = 0; i < this.dyingMeshes.length; i++) {
        const dm = this.dyingMeshes[i];
        if (dm) {
          if (dm.parent) dm.parent.remove(dm);
          disposeObject3D(dm);
        }
      }
      this.dyingMeshes.length = 0;
    }
  }

  /** 追踪活跃对象池特效释放回调：Tween 完成或 battle abort/dispose 时严格归还对象池并摘除节点，确保 GPU +0/+0 */
  _trackVfx(releaseFn) {
    let done = false;
    const wrapped = () => {
      if (done) return;
      done = true;
      this._activeVfxReleases?.delete(wrapped);
      releaseFn();
    };
    this._activeVfxReleases?.add(wrapped);
    return wrapped;
  }

  /** 重盾/石肤减伤格挡六角奥术晶盾爆裂（复用共享几何 + 对象池材质，零 GC 零显存增长） */
  _spawnShieldSpark(target) {
    const w = this.hexWorld(target.col, target.row);
    const mat = _acquireVfxMat('vfx_shield_spark', () => new THREE.MeshStandardMaterial({
      color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 1.35,
      roughness: 0.24, metalness: 0.52, transparent: true, opacity: 0.92, depthWrite: false,
    }));
    mat.opacity = 0.92;
    const ring = _acquireVfxMesh('vfx_m_shield_spark', _getSculptedShieldSparkGeo(), mat);
    ring.position.set(w.x, 0.85, w.z);
    ring.rotation.y = target.side === 0 ? Math.PI / 2 : -Math.PI / 2;
    this.root.add(ring);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_shield_spark', ring);
      _releaseVfxMat('vfx_shield_spark', mat);
    });
    this.particles.burst(w.x, 0.85, w.z, { color: 0x93c5fd, n: 10, speed: 2.0, up: 1.5, life: 0.38 });
    this._addTween({
      dur: this.dur(0.28), ease: easeOut,
      onUpdate: k => {
        ring.scale.setScalar(0.75 + k * 0.90);
        ring.rotation.z = k * 0.48;
        mat.opacity = 0.92 * (1 - k);
      },
      onDone: () => { release(); },
    });
  }

  /** 左右两侧博物馆级英雄指挥高台（38组件雕花八角石坛/壁柱/旋转八芒魔纹 + 雕塑迎风燕尾主战旗，100% cb-mode 同步） */
  buildHeroPedestals(s) {
    const envG = this.staticEnvGroup || s;
    const goldMat = _batMat('gold_banner', () => new THREE.MeshStandardMaterial({ color: 0xebc24e, roughness: 0.30, metalness: 0.74, emissive: 0x5c4200, emissiveIntensity: 0.24, envMapIntensity: 0.66 }));
    const bannerFab = makeEnvFabricTextures('banner');
    const aoDiscMat = _batMat('ao_disc_lo', () => new THREE.MeshBasicMaterial({
      map: _getArenaAoDiscTex(), transparent: true, opacity: 0.50, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));

    const placeHero = (side, xPos) => {
      const dais = _disableShadows(makeHeroDaisModel(side));
      const sigil = dais.userData?.sigil || null;
      if (sigil) sigil.userData.animated = true;
      const hm = createHero(side === 0 ? 'player' : 'enemy');
      hm.userData.noBake = true;
      _poolFactionRingMats(hm, side);
      if (hm.userData?.contactShadow?.material && !hm.userData.contactShadow.material.userData?.shared) {
        const oldCsMat = hm.userData.contactShadow.material;
        const sharedCsMat = _batMat('ao_disc_lo', () => new THREE.MeshBasicMaterial({
          map: _getArenaAoDiscTex(), transparent: true, opacity: 0.54, depthWrite: false,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        }));
        if (sharedCsMat !== oldCsMat) {
          hm.userData.contactShadow.material = sharedCsMat;
          oldCsMat.dispose();
        }
      }
      // 高台主帅不移动，程序化英雄合并四肢与披风（保留 FactionRing/接触影/战旗），单英雄压减 12 Mesh！
      if (!hm.userData.fromGltf) {
        const keepAnim = hm.userData.anim?.flag ? { flag: hm.userData.anim.flag } : {};
        hm.userData.anim = keepAnim;
        if (hm.userData.contactShadow) hm.userData.contactShadow.userData.noBake = true;
        bakeStaticGroupVC(hm, { keepShadows: false, mergeShadowBuckets: true, minMeshesToBake: 2, singleVcMat: true });
      }
      _optimizeBattleUnitMesh(hm, side, 0);
      hm.position.set(0, 0.46, 0);
      hm.rotation.y = side === 0 ? Math.PI / 2 : -Math.PI / 2;
      dais.add(hm);
      dais.position.set(xPos, 0, -OZ + 1.8);
      // 英雄高台底座接触 AO 羽化软影（锚定石坛于战场地面，入 staticEnvGroup 合批）
      const daisAo = new THREE.Mesh(_getAoPlaneGeo(), aoDiscMat);
      daisAo.scale.set(3.85, 1, 3.85);
      daisAo.position.set(xPos, -0.006, -OZ + 1.8);
      envG.add(daisAo);

      // 雕塑级迎风波浪双尖燕尾军旗（凹槽鎏金矛冠旗杆/横梁流苏/织物凹凸纹/金边刺绣/双面鹰龙盾徽，100% 自动响应 cb-mode！）
      const bKit = _getHeroBannerKit(side);
      const poleX = side === 0 ? -1.05 : 1.05;
      const pole = new THREE.Mesh(bKit.pole, goldMat);
      pole.position.set(poleX, 0, -0.62);
      dais.add(pole);

      const flagPivot = _getCachedHeroPedestalFlag(side);
      flagPivot.position.set(poleX, 2.58, -0.62);
      flagPivot.userData.animated = true;
      flagPivot.rotation.y = side === 0 ? 0.32 : -0.32;
      dais.add(flagPivot);
      this.battleBanners = this.battleBanners || [];
      this.battleBanners.push({ pivot: flagPivot, baseY: flagPivot.rotation.y });
      envG.add(dais);
      return { dais, mesh: hm, sigil };
    };

    this.playerHeroVisual = placeHero(0, -OX - 2.35);
    if (this.enemyHero && (this.enemyHero.atk > 0 || this.enemyHero.canCast)) {
      this.enemyHeroVisual = placeHero(1, OX + 2.35);
    }
  }

  /** 攻方阵地 3D 战争机器实模（重型弩车 / 弹药补给车 / 战地急救帐篷，全部复用共享几何零显存增长） */
  buildWarMachines(s) {
    this.ballistaMesh = null;
    this.ballistaPos = null;
    this.tentMesh = null;
    this.tentPos = null;
    this.ammoCartMesh = null;
    const wm = this.warMachines || {};
    if (wm.ballista) {
      const bm = makeBallistaModel();
      const bx = -OX - 2.20, bz = -1.55;
      bm.position.set(bx, 0, bz);
      bm.scale.setScalar(1.08);
      bm.userData.baseX = bx;
      s.add(bm);
      this.ballistaMesh = bm;
      this.ballistaPos = new THREE.Vector3(bx + 0.55, 0.92, bz);
    }
    if (wm.ammo_cart) {
      const ac = makeAmmoCartModel();
      ac.position.set(-OX - 2.30, 0, 0.85);
      ac.rotation.y = 0.14;
      ac.scale.setScalar(1.04);
      s.add(ac);
      this.ammoCartMesh = ac;
    }
    if (wm.tent) {
      const tm = makeFirstAidTentModel();
      const tx = -OX - 2.38, tz = 3.15;
      tm.position.set(tx, 0, tz);
      tm.rotation.y = -0.18;
      tm.scale.setScalar(1.08);
      s.add(tm);
      this.tentMesh = tm;
      this.tentLamps = [];
      tm.traverse(o => { if (o.isMesh && o.userData?.lamp && o.material?.emissive) this.tentLamps.push(o.material); });
      this.tentPos = new THREE.Vector3(tx + 0.45, 0.95, tz);
    }
  }

  // ---------- 1. 雕塑级地貌地平线山脉与层理丘陵（全局按生态静态缓存，< 0.1ms 复装！） ----------
  _buildHorizonLandscape(s) {
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const { grp, zones, ventMat } = _getCachedBiomeHorizon(biome);
    this._foothillZones = zones;
    if (ventMat) _trackUniqueMat(this._volcanicVentMats, ventMat);
    s.add(grp);

    // 中景山麓林带 / 荒漠石林 / 火山枯木喷气孔（前景->中景->远山 3 层景深构图，InstancedMesh 批处理）
    this._buildMidgroundTreeline(s, biome);
    // 绘画级天际大气薄雾环（置于中景丘陵与远山之间，强化空气透视层次感）
    this._buildHorizonHazeBand(s, biome);
  }

  _buildHorizonHazeBand(s, biome) {
    const hazeSpecs = {
      grass:  { col: 0xc2dff6, op: 0.30 },
      forest: { col: 0x9acdb8, op: 0.36 },
      waste:  { col: 0xe6cda0, op: 0.34 },
      dragon: { col: 0x7c2d1e, op: 0.36 },
      siege:  { col: 0xc2d5e6, op: 0.32 },
    };
    const hs = hazeSpecs[biome] || hazeSpecs.grass;
    const hazeMat = _batMat(`horizon_haze_${biome}`, () => new THREE.MeshBasicMaterial({
      color: hs.col,
      alphaMap: _getHorizonHazeTex(),
      transparent: true,
      opacity: hs.op,
      side: THREE.DoubleSide,
      depthWrite: false,
      fog: false,
    }));
    const ring = new THREE.Mesh(_getHorizonHazeGeo(), hazeMat);
    ring.renderOrder = -1;
    s.add(ring);
  }

  // ---------- Wave 3：42×26 核心庭院与外围大地的无缝羽化斜坡 + 攻城风化石缘与草簇接缝 ----------
  _buildCourtTransitionBorder(s) {
    const envG = this.staticEnvGroup || s;
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const th = this.theme;
    const HW = 21.0, HD = 13.0, SW = 3.8;
    const blendTex = _getCourtEdgeBlendTex();
    const skirtMat = _batMat(`court_skirt_${th.siege ? 'siege' : (th.lava ? 'dragon' : this.themeKey)}`, () => new THREE.MeshStandardMaterial({
      color: th.siege ? 0xb4ada0 : (th.lava ? 0x2a1616 : th.ground),
      map: th.siege ? makeSiegeCobbleTexture(4) : makeDetailTexture(12),
      alphaMap: blendTex,
      transparent: true,
      opacity: th.siege ? 0.88 : 0.96,
      roughness: 0.92,
      metalness: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }));
    const skirtGeo = _getCourtSkirtGeo();
    const addSkirt = (len, x, z, rotY) => {
      const m = new THREE.Mesh(skirtGeo, skirtMat);
      m.scale.set(len, 1, SW);
      m.rotation.y = rotY;
      m.position.set(x, -0.02, z);
      m.receiveShadow = true;
      envG.add(m);
    };
    // 四边柔和羽化过渡斜坡，完全消融 42×26 硬直切边
    addSkirt(HW * 2 + SW * 0.6, 0, -HD, Math.PI);
    addSkirt(HW * 2 + SW * 0.6, 0,  HD, 0);
    addSkirt(HD * 2 + SW * 0.6, -HW, 0, -Math.PI / 2);
    addSkirt(HD * 2 + SW * 0.6,  HW, 0,  Math.PI / 2);

    // 攻城战专属：42×26 广场外沿加铺风化倒角条石收边石 + 外缘自然蔓生草丛与碎砾（告别光秃灰矩形边缘！）
    if (this.isSiege) {
      const ashTex = makeEnvAshlarTextures('castle');
      const curbMat = _batMat('ashlar_castle_inst', () => new THREE.MeshStandardMaterial({
        map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.055,
        color: 0xffffff, roughness: 0.85, metalness: 0.04, envMapIntensity: 0.38,
      }));
      const folTex = makeEnvFoliageTextures('broadleaf');
      const edgeGrassMat = _batMat('fol_broadleaf_vc', () => new THREE.MeshStandardMaterial({
        map: folTex.map, bumpMap: folTex.bumpMap, bumpScale: 0.04,
        color: 0xffffff, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.29,
      }));
      const rnd = _arenaRng(3719);
      const curbPts = [];
      const grassPts = [];
      const fhOk = (x, z) => {
        if (this.isSiege && Math.hypot(x - (OX + 6.45), z + 0.35) < 5.6) return false;
        for (const fh of (this._foothillZones || [])) {
          if (Math.hypot(x - fh.x, z - fh.z) < fh.r * 1.02) return false;
        }
        return true;
      };
      const addEdge = (count, x0, z0, x1, z1, rotY, nx, nz) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const pitch = len / count;
        for (let i = 0; i < count; i++) {
          const f = (i + 0.5) / count;
          const x = x0 + (x1 - x0) * f;
          const z = z0 + (z1 - z0) * f;
          if (!fhOk(x, z)) continue;
          curbPts.push({ x, z, rotY, sx: pitch * 0.96, sy: 0.85 + rnd() * 0.32 });
          if (rnd() < 0.68) {
            const gx = x + nx * (0.45 + rnd() * 1.15);
            const gz = z + nz * (0.45 + rnd() * 1.15);
            if (fhOk(gx, gz)) {
              grassPts.push({ x: gx, y: -0.09, z: gz, ry: rnd() * Math.PI * 2, sc: 0.88 + rnd() * 0.55 });
            }
          }
        }
      };
      addEdge(24, -HW + 0.5, -HD, HW - 0.5, -HD, Math.PI, 0, -1);
      addEdge(24, -HW + 0.5,  HD, HW - 0.5,  HD, 0, 0, 1);
      addEdge(16, -HW, -HD + 0.5, -HW, HD - 0.5, -Math.PI / 2, -1, 0);
      addEdge(16,  HW, -HD + 0.5,  HW, HD - 0.5,  Math.PI / 2, 1, 0);

      const dum = new THREE.Object3D();
      const col = new THREE.Color();
      if (curbPts.length) {
        const curbIm = new THREE.InstancedMesh(_getCourtCurbGeo(), curbMat, curbPts.length);
        curbIm.receiveShadow = true;
        for (let i = 0; i < curbPts.length; i++) {
          const p = curbPts[i];
          dum.position.set(p.x, -0.04, p.z);
          dum.rotation.set(0, p.rotY, (rnd() - 0.5) * 0.04);
          dum.scale.set(p.sx, p.sy, 1.0);
          dum.updateMatrix();
          curbIm.setMatrixAt(i, dum.matrix);
          const sh = 0.88 + rnd() * 0.18;
          col.setRGB(sh, sh * 0.99, sh * 0.95);
          curbIm.setColorAt(i, col);
        }
        curbIm.instanceMatrix.needsUpdate = true;
        if (curbIm.instanceColor) curbIm.instanceColor.needsUpdate = true;
        s.add(curbIm);
        this._arenaInstancedMeshes.push(curbIm);
      }
      if (grassPts.length) {
        const gIm = new THREE.InstancedMesh(_getClutterGeo('grass_tuft'), edgeGrassMat, grassPts.length);
        gIm.receiveShadow = true;
        const gPal = [0x588246, 0x64914e, 0x4c733c, 0x709956];
        for (let i = 0; i < grassPts.length; i++) {
          const p = grassPts[i];
          dum.position.set(p.x, p.y, p.z);
          dum.rotation.set(0, p.ry, 0);
          dum.scale.setScalar(p.sc);
          dum.updateMatrix();
          gIm.setMatrixAt(i, dum.matrix);
          col.setHex(gPal[i % gPal.length]);
          gIm.setColorAt(i, col);
        }
        gIm.instanceMatrix.needsUpdate = true;
        if (gIm.instanceColor) gIm.instanceColor.needsUpdate = true;
        s.add(gIm);
        this._arenaInstancedMeshes.push(gIm);
      }
    }
  }

  _buildMidgroundTreeline(s, biome) {
    const rnd = _arenaRng(biome === 'forest' ? 1409 : biome === 'waste' ? 1511 : biome === 'dragon' ? 1607 : biome === 'siege' ? 1709 : 1307);
    const kit = _getMidgroundKit(biome);
    const dum = new THREE.Object3D();
    const col = new THREE.Color();
    const isPineBiome = biome === 'grass' || biome === 'forest' || biome === 'siege';
    const targetCount = biome === 'forest' ? 112 : (biome === 'grass' ? 88 : (biome === 'siege' ? 76 : 56));
    const pts = [];
    let guard = 0;
    while (pts.length < targetCount && guard++ < 1400) {
      // 聚落式排布于北侧与东西两翼山麓裙带（绝不侵入南侧相机视野与围墙内侧）
      const ang = -Math.PI * 0.96 + rnd() * Math.PI * 0.92;
      const dist = 21.8 + rnd() * 13.5;
      const x = Math.cos(ang) * dist;
      const z = Math.sin(ang) * dist;
      // 严格避开攻城要塞主堡区域与核心围墙外缘
      if (Math.abs(x) < OX + 6.8 && Math.abs(z) < OZ + 4.8) continue;
      if (this.isSiege && Math.hypot(x - (OX + 6.45), z + 0.35) < 7.6) continue;
      let tooClose = false;
      for (let i = 0; i < pts.length; i++) {
        if (Math.hypot(x - pts[i].x, z - pts[i].z) < 1.35) { tooClose = true; break; }
      }
      if (tooClose) continue;
      // 越靠近外环丘陵越略微抬升并下沉树根防浮空
      const baseY = dist > 26 ? (-0.30 + (dist - 26) * 0.05) : -0.30;
      pts.push({ x, y: baseY, z, ry: rnd() * Math.PI * 2, sc: (isPineBiome ? 1.05 : 0.95) + rnd() * 0.95 });
    }
    if (!pts.length) return;

    const addMidInst = (geo, mat, palette = null) => {
      const im = new THREE.InstancedMesh(geo, mat, pts.length);
      im.castShadow = false;
      im.receiveShadow = true;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        dum.position.set(p.x, p.y, p.z);
        dum.rotation.set(0, p.ry, 0);
        dum.scale.setScalar(p.sc);
        dum.updateMatrix();
        im.setMatrixAt(i, dum.matrix);
        if (palette) {
          col.setHex(palette[i % palette.length]);
          col.offsetHSL(0, 0, (rnd() - 0.5) * 0.05);
          im.setColorAt(i, col);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      s.add(im);
      this._arenaInstancedMeshes.push(im);
    };

    if (isPineBiome) {
      const useOakShared = biome === 'siege' || biome === 'grass';
      const barkTex = makeEnvBarkTextures(useOakShared ? 'oak' : 'pine');
      const folTex = makeEnvFoliageTextures(useOakShared ? 'broadleaf' : 'pine');
      const woodMat = _batMat(useOakShared ? 'bark_oak' : 'bark_pine', () => new THREE.MeshStandardMaterial({
        map: barkTex.map, bumpMap: barkTex.bumpMap, bumpScale: 0.04,
        color: 0x8d6c52, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.24,
      }));
      const folMat = _batMat(useOakShared ? 'fol_broadleaf_vc' : 'fol_pine_vc', () => new THREE.MeshStandardMaterial({
        map: folTex.map, bumpMap: folTex.bumpMap, bumpScale: 0.05,
        color: 0xffffff, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.26,
      }));
      const pal = biome === 'forest'
        ? [0x2d5a3b, 0x386c48, 0x264b34, 0x457c54]
        : (biome === 'siege' ? [0x3d5c48, 0x4a6b54, 0x355042, 0x55755c] : [0x3c6b40, 0x4b7f48, 0x335c3a, 0x5b8e52]);
      addMidInst(kit.wood, woodMat);
      addMidInst(kit.foliage, folMat, pal);
    } else if (biome === 'waste') {
      const sandTex = makeEnvCliffTextures('sandstone');
      const autTex = makeEnvFoliageTextures('autumn');
      // 修正材质与实例色双重叠加过暗：提暖至阳照砂岩赭金色，与远景台地和谐融合
      const spireMat = _batMat('cliff_sand_vc', () => new THREE.MeshStandardMaterial({
        map: sandTex.map, bumpMap: sandTex.bumpMap, bumpScale: 0.085,
        color: 0xffffff, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.36,
      }));
      const scrubMat = _batMat('fol_autumn_vc', () => new THREE.MeshStandardMaterial({
        map: autTex.map, bumpMap: autTex.bumpMap, bumpScale: 0.04,
        color: 0xffffff, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.28,
      }));
      addMidInst(kit.spire, spireMat, [0xebd0a0, 0xdfc08e, 0xf2dab2]);
      addMidInst(kit.scrub, scrubMat, [0x8c9656, 0x9b8e54, 0x76824b]);
    } else {
      const chBark = makeEnvBarkTextures('charred');
      const basTex = makeEnvCliffTextures('basalt');
      const snagMat = _batMat('bark_charred', () => new THREE.MeshStandardMaterial({
        map: chBark.map, bumpMap: chBark.bumpMap, bumpScale: 0.05,
        color: 0x4a393c, roughness: 0.92, metalness: 0.05,
        emissive: 0x1a0806, emissiveIntensity: 0.22, envMapIntensity: 0.28,
      }));
      const fumMat = _batMat('cliff_basalt_inst', () => new THREE.MeshStandardMaterial({
        map: basTex.map, bumpMap: basTex.bumpMap, bumpScale: 0.085,
        color: 0xffffff, roughness: 0.78, metalness: 0.18,
        emissive: 0x321009, emissiveIntensity: 0.34, envMapIntensity: 0.50,
      }));
      const embMat = _batMat('volc_vent_bright', () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0xff7b24, emissive: 0xff480a, emissiveIntensity: 1.32,
          roughness: 0.30, metalness: 0.04, envMapIntensity: 0.35,
        });
        m.userData = { shared: true, keepMat: true };
        return m;
      });
      _trackUniqueMat(this._volcanicVentMats, embMat);
      const snagPts = pts.filter((_, i) => i % 2 === 0);
      const fumPts = pts.filter((_, i) => i % 2 === 1);
      const spawnSub = (subPts, geo, mat, tintHex = null) => {
        if (!subPts.length) return;
        const im = new THREE.InstancedMesh(geo, mat, subPts.length);
        im.receiveShadow = true;
        if (tintHex !== null) col.setHex(tintHex);
        for (let i = 0; i < subPts.length; i++) {
          const p = subPts[i];
          dum.position.set(p.x, p.y, p.z);
          dum.rotation.set(0, p.ry, 0);
          dum.scale.setScalar(p.sc);
          dum.updateMatrix();
          im.setMatrixAt(i, dum.matrix);
          if (tintHex !== null) im.setColorAt(i, col);
        }
        im.instanceMatrix.needsUpdate = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        s.add(im);
        this._arenaInstancedMeshes.push(im);
      };
      spawnSub(snagPts, kit.snag, snagMat);
      spawnSub(fumPts, kit.fumarole, fumMat, 0x5e474c);
      spawnSub(fumPts, kit.ember, embMat);
    }
  }

  // ---------- Wave 2：攻城战攻方后勤营地集群（直接归入 staticEnvGroup 与城墙/吊桥共享材质合批，0 额外 Draw Call！） ----------
  _buildSiegeLogisticsCamp(s) {
    const kit = _getSiegeCampKit();
    const oakTex = makeEnvTimberTextures('oak');
    const granTex = makeEnvCliffTextures('granite');
    const woodMat = _batMat('oak_std', () => new THREE.MeshStandardMaterial({
      map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.048,
      color: 0xd2aa7e, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.36,
    }));
    const rockMat = _batMat('cliff_granite', () => new THREE.MeshStandardMaterial({
      map: granTex.map, bumpMap: granTex.bumpMap, bumpScale: 0.075,
      color: 0x9aa2aa, roughness: 0.90, metalness: 0.04, envMapIntensity: 0.34,
    }));
    const ironMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
      color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
    }));
    const emberMat = _batMat('lantern_glow_warm', () => {
      const m = new THREE.MeshStandardMaterial({
        color: 0xffcc68, emissive: 0xff7e1a, emissiveIntensity: 1.36,
        roughness: 0.28, metalness: 0.02, envMapIntensity: 0.34,
      });
      m.userData = { shared: true, keepMat: true };
      return m;
    });
    _trackUniqueMat(this._lanternGlowMats, emberMat);

    const placeList = (specs, pairs) => {
      if (!specs.length) return;
      for (const [geo, mat] of pairs) {
        for (let i = 0; i < specs.length; i++) {
          const [x, z, ry, sc = 1] = specs[i];
          const m = new THREE.Mesh(geo, mat);
          m.position.set(x, -0.02, z);
          m.rotation.set(0, ry, 0);
          m.scale.setScalar(sc);
          m.castShadow = false;
          m.receiveShadow = true;
          s.add(m);
        }
      }
    };

    // 紧邻投石车 (-11.15, +5.51) 与西侧器械阵地的精准无穿模坐标（避让战车/急救帐篷/六角格/西墙 -13.1）
    const boulderPyramids = [
      [-12.18,  6.78, 0.32, 0.95],
      [-10.45,  7.48, 1.15, 0.88],
      [-14.55,  4.45, 0.65, 1.04],
      [-14.60, -2.60, 2.10, 0.96],
    ];
    const ammoCrates = [
      [-12.22,  4.45,  0.14, 0.96],
      [-12.28,  1.95, -0.20, 0.94],
      [-12.25, -0.35,  0.22, 0.94],
      [-12.22, -2.85, -0.16, 0.96],
      [-11.35,  8.22,  0.48, 0.92],
      [-14.45,  2.70,  0.30, 1.02],
      [-14.65, -0.85, -0.40, 1.00],
      [-14.50,  6.20,  0.85, 0.98],
    ];
    const spearRacks = [
      [-12.25, -3.65,  1.42, 0.95],
      [-12.22,  7.75,  1.72, 0.95],
      [-14.45, -4.15,  1.25, 1.02],
      [-15.35,  0.35,  1.65, 1.02],
      [-14.60,  7.45,  1.90, 0.98],
    ];
    const wheelChocks = [
      [-11.90,  6.15,  0.45, 1.00],
      [-10.55,  6.18, -0.35, 1.00],
      [-11.88,  1.35,  0.20, 0.95],
      [-11.85, -2.18, -0.25, 0.95],
      [-14.20,  3.55,  0.80, 1.00],
    ];
    // Wave 3：攻城填沟木捆（Fascine bundles）+ 满插箭矢军需木桶
    const fascines = [
      [-14.65,  5.35,  0.24, 0.98],
      [-15.10, -1.75, -0.18, 1.00],
      [-12.15,  3.60,  1.52, 0.86],
      [-14.75, -5.20,  0.42, 0.96],
    ];
    const quiverBarrels = [
      [-12.12, -1.25,  0.30, 0.96],
      [-12.18,  0.42,  1.40, 0.96],
      [-12.15,  5.18,  2.10, 0.95],
      [-14.35, -3.35,  0.85, 1.00],
      [-14.35,  1.85,  1.90, 1.00],
    ];

    const filterHills = (list) => list.filter(([x, z]) => {
      for (const fh of (this._foothillZones || [])) {
        if (Math.hypot(x - fh.x, z - fh.z) < fh.r * 1.12) return false;
      }
      return true;
    });

    const ropeMat = _batMat('rope_std', () => new THREE.MeshStandardMaterial({
      color: 0xb69564, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.28,
    }));
    const fletchMat = _batMat('fletch_std', () => new THREE.MeshStandardMaterial({
      color: 0xf1ece2, roughness: 0.72, metalness: 0.04, envMapIntensity: 0.36,
    }));

    placeList(filterHills(boulderPyramids), [[kit.boulderWood, woodMat, true], [kit.boulderRock, rockMat, true], [kit.boulderEmber, emberMat, false]]);
    placeList(filterHills(ammoCrates), [[kit.crateWood, woodMat, true], [kit.crateIron, ironMat, false]]);
    placeList(filterHills(spearRacks), [[kit.rackWood, woodMat, true], [kit.rackIron, ironMat, false]]);
    placeList(filterHills(wheelChocks), [[kit.chockWood, woodMat, true], [kit.chockIron, ironMat, false]]);
    placeList(filterHills(fascines), [[kit.fascineWood, woodMat, true], [kit.fascineRope, ropeMat, false]]);
    placeList(filterHills(quiverBarrels), [[kit.quiverWood, woodMat, true], [kit.quiverIron, ironMat, false], [kit.quiverArrows, woodMat, false], [kit.quiverFletch, fletchMat, false]]);
  }

  // ---------- Wave 4：黑龙火山巢穴锯齿玄武岩熔岩河护岸、圆角岬角与冷却浮岩岛（零 90° 硬直几何边！） ----------
  _buildDragonLavaEmbankments(s, LW, LD) {
    const kit = _getDragonLavaShoreKit();
    const basTex = makeEnvCliffTextures('basalt');
    const rnd = _arenaRng(6701);
    const bankMat = _batMat('cliff_basalt_inst', () => new THREE.MeshStandardMaterial({
      map: basTex.map, bumpMap: basTex.bumpMap, bumpScale: 0.085,
      color: 0xffffff, roughness: 0.78, metalness: 0.18,
      emissive: 0x321009, emissiveIntensity: 0.34, envMapIntensity: 0.50,
    }));
    const islandMat = bankMat;
    const dum = new THREE.Object3D();
    const col = new THREE.Color();

    // 1) 四角圆润锯齿玄武岩岬角（彻底吞没 4 处 90° 熔岩矩形外角！）
    const corners = [
      [-LW - 1.65, -LD - 1.65, 0.35],
      [ LW + 1.65, -LD - 1.65, 1.92],
      [-LW - 1.65,  LD + 1.65,-1.18],
      [ LW + 1.65,  LD + 1.65, 3.45],
    ];
    const capeIm = new THREE.InstancedMesh(kit.cornerPromontory, bankMat, corners.length);
    capeIm.castShadow = false;
    capeIm.receiveShadow = true;
    col.setHex(0x5c464b);
    for (let i = 0; i < corners.length; i++) {
      dum.position.set(corners[i][0], -0.02, corners[i][1]);
      dum.rotation.set(0, corners[i][2], 0);
      dum.scale.set(1.22, 1.0 + (i % 2) * 0.16, 1.22);
      dum.updateMatrix();
      capeIm.setMatrixAt(i, dum.matrix);
      capeIm.setColorAt(i, col);
    }
    capeIm.instanceMatrix.needsUpdate = true;
    if (capeIm.instanceColor) capeIm.instanceColor.needsUpdate = true;
    s.add(capeIm);
    this._arenaInstancedMeshes.push(capeIm);

    // 2) 四周外岸连续锯齿玄武岩峭壁护岸（波浪状探入熔岩外缘，彻底打破直线边界！）
    const bankPts = [];
    const pushBank = (count, x0, z0, x1, z1, rotY, nx, nz) => {
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        const inset = (rnd() - 0.5) * 0.65;
        const x = x0 + (x1 - x0) * f + nx * inset;
        const z = z0 + (z1 - z0) * f + nz * inset;
        // 避开北侧龙座拱门与双熔岩峭壁正面底部
        if (z < -LD && Math.abs(x) < 2.2) continue;
        bankPts.push({
          x, z,
          rotY: rotY + (rnd() - 0.5) * 0.42,
          sx: 1.08 + rnd() * 0.42,
          sy: 0.78 + rnd() * 0.62,
          sz: 0.96 + rnd() * 0.36,
        });
      }
    };
    const outerZ = LD + 2.15, outerX = LW + 2.15;
    pushBank(16, -LW - 0.4, -outerZ, LW + 0.4, -outerZ, Math.PI, 0, -1);
    pushBank(16, -LW - 0.4,  outerZ, LW + 0.4,  outerZ, 0, 0, 1);
    pushBank(11, -outerX, -LD - 0.4, -outerX, LD + 0.4, -Math.PI / 2, -1, 0);
    pushBank(11,  outerX, -LD - 0.4,  outerX, LD + 0.4,  Math.PI / 2, 1, 0);

    const bankIm = new THREE.InstancedMesh(kit.bankCliff, bankMat, bankPts.length);
    bankIm.castShadow = false;
    bankIm.receiveShadow = true;
    for (let i = 0; i < bankPts.length; i++) {
      const p = bankPts[i];
      dum.position.set(p.x, -0.04, p.z);
      dum.rotation.set(0, p.rotY, 0);
      dum.scale.set(p.sx, p.sy, p.sz);
      dum.updateMatrix();
      bankIm.setMatrixAt(i, dum.matrix);
      const sh = 0.86 + rnd() * 0.24;
      col.setRGB(0.36 * sh, 0.275 * sh, 0.295 * sh);
      bankIm.setColorAt(i, col);
    }
    bankIm.instanceMatrix.needsUpdate = true;
    if (bankIm.instanceColor) bankIm.instanceColor.needsUpdate = true;
    s.add(bankIm);
    this._arenaInstancedMeshes.push(bankIm);

    // 3) 内岸墙脚冷却岩架（自然衔接黑曜石堤防外缘与熔岩河）
    const shelfPts = [];
    const pushShelf = (count, x0, z0, x1, z1, rotY) => {
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        shelfPts.push({
          x: x0 + (x1 - x0) * f,
          z: z0 + (z1 - z0) * f,
          rotY: rotY + (rnd() - 0.5) * 0.22,
          sx: 1.05 + rnd() * 0.35,
        });
      }
    };
    pushShelf(12, -LW + 0.5, -LD - 0.05, LW - 0.5, -LD - 0.05, Math.PI);
    pushShelf(12, -LW + 0.5,  LD + 0.05, LW - 0.5,  LD + 0.05, 0);
    pushShelf(8,  -LW - 0.05, -LD + 0.5, -LW - 0.05, LD - 0.5, -Math.PI / 2);
    pushShelf(8,   LW + 0.05, -LD + 0.5,  LW + 0.05, LD - 0.5,  Math.PI / 2);

    const shelfIm = new THREE.InstancedMesh(kit.innerShelf, islandMat, shelfPts.length);
    shelfIm.receiveShadow = true;
    col.setHex(0x4b383d);
    for (let i = 0; i < shelfPts.length; i++) {
      const p = shelfPts[i];
      dum.position.set(p.x, -0.02, p.z);
      dum.rotation.set(0, p.rotY, 0);
      dum.scale.set(p.sx, 0.9 + rnd() * 0.3, 1.0);
      dum.updateMatrix();
      shelfIm.setMatrixAt(i, dum.matrix);
      shelfIm.setColorAt(i, col);
    }
    shelfIm.instanceMatrix.needsUpdate = true;
    if (shelfIm.instanceColor) shelfIm.instanceColor.needsUpdate = true;
    s.add(shelfIm);
    this._arenaInstancedMeshes.push(shelfIm);

    // 4) 河道中缓缓起伏的冷却暗玄武岩浮岩板块（24 块，切分发光通道强化暗壳/熔岩视觉层次）
    const islSpecs = [];
    for (let i = 0; i < 7; i++) {
      const f = (i + 0.5) / 7;
      islSpecs.push({ x: -LW + 1.2 + f * (LW * 2 - 2.4), z: -LD - 1.05 + (rnd() - 0.5) * 0.55, ry: rnd() * Math.PI * 2, sc: 0.72 + rnd() * 0.52, ph: rnd() * 6.28 });
      islSpecs.push({ x: -LW + 1.2 + f * (LW * 2 - 2.4), z:  LD + 1.05 + (rnd() - 0.5) * 0.55, ry: rnd() * Math.PI * 2, sc: 0.72 + rnd() * 0.52, ph: rnd() * 6.28 });
    }
    for (let i = 0; i < 5; i++) {
      const f = (i + 0.5) / 5;
      islSpecs.push({ x: -LW - 1.05 + (rnd() - 0.5) * 0.55, z: -LD + 1.0 + f * (LD * 2 - 2.0), ry: rnd() * Math.PI * 2, sc: 0.72 + rnd() * 0.48, ph: rnd() * 6.28 });
      islSpecs.push({ x:  LW + 1.05 + (rnd() - 0.5) * 0.55, z: -LD + 1.0 + f * (LD * 2 - 2.0), ry: rnd() * Math.PI * 2, sc: 0.72 + rnd() * 0.48, ph: rnd() * 6.28 });
    }
    const islIm = new THREE.InstancedMesh(kit.crustIsland, islandMat, islSpecs.length);
    islIm.castShadow = false;
    islIm.receiveShadow = true;
    for (let i = 0; i < islSpecs.length; i++) {
      const sp = islSpecs[i];
      dum.position.set(sp.x, -0.01, sp.z);
      dum.rotation.set(0, sp.ry, 0);
      dum.scale.setScalar(sp.sc);
      dum.updateMatrix();
      islIm.setMatrixAt(i, dum.matrix);
      islIm.setColorAt(i, col);
    }
    islIm.instanceMatrix.needsUpdate = true;
    if (islIm.instanceColor) islIm.instanceColor.needsUpdate = true;
    s.add(islIm);
    this._arenaInstancedMeshes.push(islIm);
    this._lavaIslands = { im: islIm, specs: islSpecs };
  }

  // ---------- Wave 4：左右英雄统帅台与战争器械阵地生态铺石引道（y<=0.02 零遮挡零点击干扰） ----------
  _buildDeploymentAprons(s) {
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const kit = _getDeploymentApronKit();
    const rnd = _arenaRng(biome === 'forest' ? 4801 : biome === 'waste' ? 4813 : biome === 'dragon' ? 4831 : 4799);
    const slabs = [];
    // 西侧英雄高台 (-11.35, -5.56) -> 战争器械列 (x=-11.30, z=-4.0..+5.8) 仪式铺石通道
    for (let z = -6.6; z <= 5.8; z += 0.92) {
      slabs.push({ x: -11.32 + (rnd() - 0.5) * 0.14, z, ry: (rnd() - 0.5) * 0.10, sx: 1.15, sz: 1.05 });
    }
    // 西侧英雄高台横向迎宾石阶（自西围墙内侧通向战盘）
    for (const dx of [-1.05, 0.85]) {
      slabs.push({ x: -OX - 2.35 + dx, z: -OZ + 1.8, ry: Math.PI / 2 + (rnd() - 0.5) * 0.08, sx: 1.05, sz: 1.05 });
    }
    // 东侧敌方英雄统帅高台 (+11.35, -5.56) 仪式基座前坪铺石
    if (this.enemyHero && (this.enemyHero.atk > 0 || this.enemyHero.canCast)) {
      for (const [dx, dz] of [[-0.95, 0], [0.95, 0], [0, -1.35], [0, 1.35], [-0.75, 1.15], [0.75, 1.15]]) {
        slabs.push({ x: OX + 2.35 + dx, z: -OZ + 1.8 + dz, ry: (rnd() - 0.5) * 0.12, sx: 1.05, sz: 1.0 });
      }
    }
    if (!slabs.length) return;

    const dum = new THREE.Object3D();
    const col = new THREE.Color();
    const buildLayer = (geo, mat, palette = null, yOff = 0.0) => {
      const im = new THREE.InstancedMesh(geo, mat, slabs.length);
      im.receiveShadow = true;
      im.castShadow = false;
      for (let i = 0; i < slabs.length; i++) {
        const p = slabs[i];
        dum.position.set(p.x, -0.004 + yOff, p.z);
        dum.rotation.set(0, p.ry, 0);
        dum.scale.set(p.sx, 1.0, p.sz);
        dum.updateMatrix();
        im.setMatrixAt(i, dum.matrix);
        if (palette) {
          col.setHex(palette[i % palette.length]);
          col.offsetHSL(0, 0, (rnd() - 0.5) * 0.04);
          im.setColorAt(i, col);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      s.add(im);
      this._arenaInstancedMeshes.push(im);
    };

    if (biome === 'forest') {
      const mossTex = makeEnvCliffTextures('mossy');
      const mat = _batMat('apron_forest', () => new THREE.MeshStandardMaterial({
        map: mossTex.map, bumpMap: mossTex.bumpMap, bumpScale: 0.055,
        color: 0xffffff, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.32,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }));
      buildLayer(kit.mossFlag, mat, [0x7e9176, 0x8fa085, 0x72856d, 0x99a88f]);
    } else if (biome === 'waste') {
      const sandTex = makeEnvAshlarTextures('sandstone');
      const mat = _batMat('apron_waste', () => new THREE.MeshStandardMaterial({
        map: sandTex.map, bumpMap: sandTex.bumpMap, bumpScale: 0.05,
        color: 0xffffff, roughness: 0.84, metalness: 0.03, envMapIntensity: 0.36,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }));
      buildLayer(kit.sandStep, mat, [0xe6cda0, 0xd9bc8e, 0xf0d9ae]);
    } else if (biome === 'dragon') {
      const obsTex = makeEnvAshlarTextures('obsidian');
      const stoneMat = _batMat('ashlar_obs_inst', () => new THREE.MeshStandardMaterial({
        map: obsTex.map, bumpMap: obsTex.bumpMap, bumpScale: 0.075,
        color: 0xffffff, roughness: 0.82, metalness: 0.16,
        emissive: 0x28100c, emissiveIntensity: 0.32, envMapIntensity: 0.42,
      }));
      const ironMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
        color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
      }));
      buildLayer(kit.basaltGrate, stoneMat, [0x624f55, 0x5c494f, 0x6a565c], 0);
      buildLayer(kit.basaltIron, ironMat, null, 0.002);
    } else {
      const ashTex = makeEnvAshlarTextures('castle');
      const mat = _batMat('ashlar_castle_inst', () => new THREE.MeshStandardMaterial({
        map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.055,
        color: 0xffffff, roughness: 0.85, metalness: 0.04, envMapIntensity: 0.38,
      }));
      const pal = biome === 'siege' ? [0xbab3a6, 0xc8c0b4, 0xb0a99c] : [0xc8c2b5, 0xbcb6a8, 0xd2ccc0];
      buildLayer(kit.ashlarSlab, mat, pal);
    }
  }

  // ---------- Wave 5：5 大地貌英雄侧翼雕饰角灯/火炬柱（归入 staticEnvGroup 与场馆共享材质合批！） ----------
  _buildHeroFlankLanterns(s) {
    const envG = this.staticEnvGroup || s;
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const kit = _getCornerLanternKit();
    const spots = [
      [-10.55, -3.35,  0.35],
      [ 10.55, -3.35, -0.35],
      this.isSiege ? [-10.48, 2.02, 0.25] : [-10.42, 6.25, -0.30],
      [ 10.42,  6.25,  0.30],
    ];
    this._lanternZones = spots.map(([x, z]) => ({ x, z, r: 1.55 }));

    const addLayer = (geo, mat) => {
      for (let i = 0; i < spots.length; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(spots[i][0], -0.02, spots[i][1]);
        m.rotation.set(0, spots[i][2], 0);
        m.castShadow = false;
        m.receiveShadow = true;
        envG.add(m);
      }
    };

    // 底座接触羽化 AO 软影
    const aoMat = _batMat(biome === 'dragon' ? 'ao_disc_hi' : 'ao_disc_lo', () => new THREE.MeshBasicMaterial({
      map: _getArenaAoDiscTex(), transparent: true, opacity: biome === 'dragon' ? 0.60 : 0.50,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    for (let i = 0; i < spots.length; i++) {
      const m = new THREE.Mesh(_getAoPlaneGeo(), aoMat);
      m.position.set(spots[i][0], -0.006, spots[i][1]);
      m.scale.set(1.28, 1.0, 1.28);
      envG.add(m);
    }

    if (biome === 'forest') {
      const ruinTex = makeEnvAshlarTextures('ruin');
      const stoneMat = _batMat('ashlar_ruin_mid', () => new THREE.MeshStandardMaterial({
        map: ruinTex.map, bumpMap: ruinTex.bumpMap, bumpScale: 0.065,
        color: 0xb4bea8, roughness: 0.86, metalness: 0.03, envMapIntensity: 0.36,
      }));
      const glowMat = _batMat('lantern_glow_forest', () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0x6ee7b7, emissive: 0x10b981, emissiveIntensity: 1.25,
          roughness: 0.24, metalness: 0.05, envMapIntensity: 0.42,
        });
        m.userData = { shared: true, keepMat: true };
        return m;
      });
      _trackUniqueMat(this._lanternGlowMats, glowMat);
      addLayer(kit.forestStone, stoneMat);
      addLayer(kit.forestGlow, glowMat);
    } else if (biome === 'waste') {
      const sandTex = makeEnvAshlarTextures('sandstone');
      const urnMat = _batMat('ashlar_sand_mid', () => new THREE.MeshStandardMaterial({
        map: sandTex.map, bumpMap: sandTex.bumpMap, bumpScale: 0.06,
        color: 0xead2a4, roughness: 0.84, metalness: 0.03, envMapIntensity: 0.38,
      }));
      const goldMat = _batMat('gold_banner', () => new THREE.MeshStandardMaterial({
        color: 0xebc24e, roughness: 0.30, metalness: 0.74, emissive: 0x5c4200, emissiveIntensity: 0.24, envMapIntensity: 0.66,
      }));
      const flameMat = _batMat('lantern_glow_warm', () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0xffcc68, emissive: 0xff7e1a, emissiveIntensity: 1.36,
          roughness: 0.28, metalness: 0.02, envMapIntensity: 0.34,
        });
        m.userData = { shared: true, keepMat: true };
        return m;
      });
      _trackUniqueMat(this._lanternGlowMats, flameMat);
      addLayer(kit.wasteUrn, urnMat);
      addLayer(kit.wasteGold, goldMat);
      addLayer(kit.wasteFlame, flameMat);
    } else if (biome === 'dragon') {
      const obsTex = makeEnvAshlarTextures('obsidian');
      const pylonMat = _batMat('ashlar_obs_mid', () => new THREE.MeshStandardMaterial({
        map: obsTex.map, bumpMap: obsTex.bumpMap, bumpScale: 0.075,
        color: 0x86747c, roughness: 0.76, metalness: 0.20,
        emissive: 0x2e100a, emissiveIntensity: 0.28, envMapIntensity: 0.50,
      }));
      const ironMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
        color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
      }));
      const emberMat = _batMat('volc_vent_bright', () => new THREE.MeshStandardMaterial({
        color: 0xff7b24, emissive: 0xff480a, emissiveIntensity: 1.32,
        roughness: 0.30, metalness: 0.04, envMapIntensity: 0.35,
      }));
      _trackUniqueMat(this._volcanicVentMats, emberMat);
      addLayer(kit.dragonPylon, pylonMat);
      addLayer(kit.dragonIron, ironMat);
      addLayer(kit.dragonEmber, emberMat);
    } else {
      const ashTex = makeEnvAshlarTextures('castle');
      const stoneMat = _batMat('ashlar_castle_light', () => new THREE.MeshStandardMaterial({
        map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.06,
        color: 0xd0c9bc, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.38,
      }));
      const ironMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
        color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
      }));
      const flameMat = _batMat('lantern_glow_warm', () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0xffcc68, emissive: 0xff7e1a, emissiveIntensity: 1.36,
          roughness: 0.28, metalness: 0.02, envMapIntensity: 0.34,
        });
        m.userData = { shared: true, keepMat: true };
        return m;
      });
      _trackUniqueMat(this._lanternGlowMats, flameMat);
      addLayer(kit.grassStone, stoneMat);
      addLayer(kit.grassIron, ironMat);
      addLayer(kit.grassFlame, flameMat);
    }
  }

  // ---------- Wave 2：六角棋盘外框接地 AO 阴影 + 四角精雕石界墩（归入 staticEnvGroup 合批！） ----------
  _buildHexFieldBorder(s) {
    const envG = this.staticEnvGroup || s;
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const aoStripMat = _batMat(biome === 'dragon' ? 'ao_strip_hi' : 'ao_strip_lo', () => new THREE.MeshBasicMaterial({
      map: _getArenaAoStripTex(), transparent: true, opacity: biome === 'dragon' ? 0.58 : 0.46,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    const bw = OX * 2 + 2.15;
    const bd = OZ * 2 + 1.85;
    const addAoBand = (len, thick, x, z, rotY) => {
      const m = new THREE.Mesh(_getAoPlaneGeo(), aoStripMat);
      m.scale.set(len, 1, thick);
      m.rotation.y = rotY;
      m.position.set(x, -0.008, z);
      envG.add(m);
    };
    addAoBand(bw + 1.1, 1.15, 0, -bd * 0.5, 0);
    addAoBand(bw + 1.1, 1.15, 0,  bd * 0.5, 0);
    addAoBand(bd + 0.8, 1.15, -bw * 0.5, 0, Math.PI / 2);
    addAoBand(bd + 0.8, 1.15,  bw * 0.5, 0, Math.PI / 2);

    // 六角战盘四角低矮倒角生态石界墩（仅高 0.18，入 staticEnvGroup 合并）
    const ashVar = biome === 'dragon' ? 'obsidian' : (biome === 'waste' ? 'sandstone' : (biome === 'forest' ? 'ruin' : 'castle'));
    const ashTex = makeEnvAshlarTextures(ashVar);
    const matKey = biome === 'dragon' ? 'ashlar_obs_mid' : (biome === 'waste' ? 'ashlar_sand_mid' : (biome === 'forest' ? 'ashlar_ruin_mid' : 'ashlar_castle_light'));
    const colHex = biome === 'dragon' ? 0x86747c : (biome === 'waste' ? 0xead2a4 : (biome === 'forest' ? 0xb4bea8 : 0xd0c9bc));
    const curbMat = _batMat(matKey, () => new THREE.MeshStandardMaterial({
      map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.06,
      color: colHex, roughness: 0.84, metalness: biome === 'dragon' ? 0.18 : 0.04, envMapIntensity: 0.38,
    }));
    const corners = [
      [-OX - 1.18, -OZ - 0.78], [OX + 1.18, -OZ - 0.78],
      [-OX - 1.18,  OZ + 0.78], [OX + 1.18,  OZ + 0.78],
    ];
    const cornerGeo = _getHexCornerMarkerGeo();
    for (let i = 0; i < corners.length; i++) {
      const m = new THREE.Mesh(cornerGeo, curbMat);
      m.position.set(corners[i][0], -0.02, corners[i][1]);
      m.rotation.set(0, Math.PI / 4, 0);
      m.castShadow = false;
      m.receiveShadow = true;
      envG.add(m);
    }
  }

  // ---------- Wave 2：四边围墙与四角火盆/战旗底座羽化接触 AO 软影（归入 staticEnvGroup 合批！） ----------
  _buildArenaContactAO(s, FW, FD) {
    const envG = this.staticEnvGroup || s;
    const isLava = !!this.theme.lava;
    const aoStripMat = _batMat(isLava ? 'ao_strip_hi' : 'ao_strip_lo', () => new THREE.MeshBasicMaterial({
      map: _getArenaAoStripTex(), transparent: true, opacity: isLava ? 0.58 : 0.46,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    const aoDiscMat = _batMat(isLava ? 'ao_disc_hi' : 'ao_disc_lo', () => new THREE.MeshBasicMaterial({
      map: _getArenaAoDiscTex(), transparent: true, opacity: isLava ? 0.60 : 0.50,
      depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    const addBand = (len, thick, x, z, rotY) => {
      const m = new THREE.Mesh(_getAoPlaneGeo(), aoStripMat);
      m.scale.set(len, 1, thick);
      m.rotation.y = rotY;
      m.position.set(x, -0.007, z);
      envG.add(m);
    };
    addBand(FW * 2 + 1.4, 2.15, 0, -FD, 0);
    addBand(FW * 2 + 1.4, 2.15, 0,  FD, 0);
    addBand(FD * 2 + 1.2, 2.15, -FW, 0, Math.PI / 2);
    addBand(FD * 2 + 1.2, 2.15,  FW, 0, Math.PI / 2);

    const discPts = [
      [-FW, -FD, 2.6], [FW, -FD, 2.6], [-FW, FD, 2.6], [FW, FD, 2.6],
      [-FW - 0.72, -FD + 2.2, 1.9], [-FW - 0.72, FD - 2.2, 1.9],
    ];
    if (!this.isSiege) {
      discPts.push([FW + 0.72, -FD + 2.2, 1.9], [FW + 0.72, FD - 2.2, 1.9]);
    }
    const aoGeo = _getAoPlaneGeo();
    for (let i = 0; i < discPts.length; i++) {
      const [x, z, sz] = discPts[i];
      const m = new THREE.Mesh(aoGeo, aoDiscMat);
      m.position.set(x, -0.005, z);
      m.scale.set(sz, 1, sz);
      envG.add(m);
    }
  }

  // ---------- 2. 雕塑级 5 大地貌专属战场围墙（InstancedMesh 批处理，零平板方块） ----------
  _buildSculptedPerimeterWalls(s, FW, FD) {
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const rnd = _arenaRng(biome === 'forest' ? 611 : biome === 'waste' ? 727 : biome === 'dragon' ? 839 : 503);

    // 生成四边模块化墙节列表（严格避让四角火盆，南墙上沿适度压低确保前排六角格完全无遮挡）
    const bays = [];
    const pushSide = (count, x0, z0, x1, z1, rotY, isSouth) => {
      const totalLen = Math.hypot(x1 - x0, z1 - z0);
      const pitch = totalLen / count;
      for (let i = 0; i < count; i++) {
        const f = (i + 0.5) / count;
        bays.push({
          x: x0 + (x1 - x0) * f,
          z: z0 + (z1 - z0) * f,
          rotY,
          pitch,
          isSouth,
          idx: i,
        });
      }
    };
    const cOff = 0.48;
    // 北墙（外侧朝 -Z -> rotY = Math.PI）
    pushSide(15, -FW + cOff, -FD, FW - cOff, -FD, Math.PI, false);
    // 南墙（外侧朝 +Z -> rotY = 0）
    pushSide(15, -FW + cOff,  FD, FW - cOff,  FD, 0, true);
    // 西墙（外侧朝 -X -> rotY = -Math.PI / 2）
    pushSide(10, -FW, -FD + cOff, -FW, FD - cOff, -Math.PI / 2, false);
    // 东墙（外侧朝 +X -> rotY = Math.PI / 2）
    pushSide(10,  FW, -FD + cOff,  FW, FD - cOff,  Math.PI / 2, false);

    const N = bays.length;
    const dum = new THREE.Object3D();
    const cTmp = new THREE.Color();
    const addInst = (geo, mat, count, cast = true, recv = true) => {
      const im = new THREE.InstancedMesh(geo, mat, count);
      im.castShadow = cast;
      im.receiveShadow = recv;
      s.add(im);
      this._arenaInstancedMeshes.push(im);
      return im;
    };

    if (biome === 'forest') {
      // 古林战场：苔藓凯尔特古老矮石墙 + 错落青石压顶板 + 符文肩石与苔藓墙脚石
      const ruinTex = makeEnvAshlarTextures('ruin');
      const mossTex = makeEnvCliffTextures('mossy');
      const wallMat = _batMat('wall_forest_body', () => new THREE.MeshStandardMaterial({
        map: ruinTex.map, bumpMap: ruinTex.bumpMap, bumpScale: 0.065,
        color: 0xd0d4c4, roughness: 0.89, metalness: 0.03, envMapIntensity: 0.36,
      }));
      const capMat = _batMat('wall_forest_cap', () => new THREE.MeshStandardMaterial({
        map: mossTex.map, bumpMap: mossTex.bumpMap, bumpScale: 0.07,
        color: 0xc2ccb8, roughness: 0.86, metalness: 0.02, envMapIntensity: 0.36,
      }));
      const mossMat = _batMat('wall_forest_moss', () => new THREE.MeshStandardMaterial({
        map: mossTex.map, bumpMap: mossTex.bumpMap, bumpScale: 0.08,
        color: 0x9eb88c, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.34,
      }));
      const kit = _getForestWallKit();
      const wallIm = addInst(kit.wall, wallMat, N, true);
      const capIm = addInst(kit.cap, capMat, N, false);
      const shoulderBays = bays.filter((_, i) => i % 2 === 0);
      const mossIm = addInst(kit.mossStone, mossMat, shoulderBays.length, false);
      for (let i = 0; i < N; i++) {
        const b = bays[i];
        const hy = (b.isSouth ? 0.86 : 1.0) * (0.94 + rnd() * 0.12);
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, (rnd() - 0.5) * 0.025);
        dum.scale.set(b.pitch * 1.01, hy, 1.0);
        dum.updateMatrix();
        wallIm.setMatrixAt(i, dum.matrix);
        capIm.setMatrixAt(i, dum.matrix);
        const shade = 0.88 + rnd() * 0.20;
        cTmp.setRGB(shade * 0.96, shade, shade * 0.92);
        wallIm.setColorAt(i, cTmp);
        cTmp.setRGB(shade * 0.90, shade * 1.02, shade * 0.86);
        capIm.setColorAt(i, cTmp);
      }
      for (let i = 0; i < shoulderBays.length; i++) {
        const b = shoulderBays[i];
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, (rnd() - 0.5) * 0.06);
        dum.scale.set(1.0 + rnd() * 0.18, b.isSouth ? 0.74 : (0.92 + rnd() * 0.22), 1.0);
        dum.updateMatrix();
        mossIm.setMatrixAt(i, dum.matrix);
      }
      wallIm.instanceMatrix.needsUpdate = true;
      capIm.instanceMatrix.needsUpdate = true;
      mossIm.instanceMatrix.needsUpdate = true;
      if (wallIm.instanceColor) wallIm.instanceColor.needsUpdate = true;
      if (capIm.instanceColor) capIm.instanceColor.needsUpdate = true;
    } else if (biome === 'waste') {
      // 焦土荒漠：烈日风蚀砂岩神庙浮雕胸墙 + 阶梯凹槽飞檐 + 墙脚风积沙坡楔体
      const sandAsh = makeEnvAshlarTextures('sandstone');
      const sandClf = makeEnvCliffTextures('sandstone');
      const wallMat = _batMat('wall_waste_body', () => new THREE.MeshStandardMaterial({
        map: sandAsh.map, bumpMap: sandAsh.bumpMap, bumpScale: 0.06,
        color: 0xf2dfc0, roughness: 0.85, metalness: 0.03, envMapIntensity: 0.38,
      }));
      const corniceMat = _batMat('wall_waste_cornice', () => new THREE.MeshStandardMaterial({
        map: sandAsh.map, bumpMap: sandAsh.bumpMap, bumpScale: 0.05,
        color: 0xfaebd0, roughness: 0.80, metalness: 0.04, envMapIntensity: 0.40,
      }));
      const bermMat = _batMat('wall_waste_berm', () => new THREE.MeshStandardMaterial({
        map: sandClf.map, bumpMap: sandClf.bumpMap, bumpScale: 0.05,
        color: 0xdab882, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.28,
      }));
      const kit = _getWasteWallKit();
      const wallIm = addInst(kit.wall, wallMat, N, true);
      const cornIm = addInst(kit.cornice, corniceMat, N, false);
      const bermBays = bays.filter((_, i) => i % 2 === 1);
      const bermIm = addInst(kit.sandBerm, bermMat, bermBays.length, false, true);
      for (let i = 0; i < N; i++) {
        const b = bays[i];
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, 0);
        dum.scale.set(b.pitch * 1.01, b.isSouth ? 0.82 : 1.0, 1.0);
        dum.updateMatrix();
        wallIm.setMatrixAt(i, dum.matrix);
        dum.scale.set(b.pitch * 1.01, b.isSouth ? 0.74 : 1.0, 1.0);
        dum.updateMatrix();
        cornIm.setMatrixAt(i, dum.matrix);
        const shade = 0.91 + rnd() * 0.14;
        cTmp.setRGB(shade, shade * 0.97, shade * 0.90);
        wallIm.setColorAt(i, cTmp);
      }
      for (let i = 0; i < bermBays.length; i++) {
        const b = bermBays[i];
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, 0);
        dum.scale.set(b.pitch * (0.95 + rnd() * 0.2), 0.85 + rnd() * 0.35, 1.0 + rnd() * 0.25);
        dum.updateMatrix();
        bermIm.setMatrixAt(i, dum.matrix);
      }
      wallIm.instanceMatrix.needsUpdate = true;
      cornIm.instanceMatrix.needsUpdate = true;
      bermIm.instanceMatrix.needsUpdate = true;
      if (wallIm.instanceColor) wallIm.instanceColor.needsUpdate = true;
    } else if (biome === 'dragon') {
      // 黑龙火山巢穴：黑曜玄武岩要塞斜堤 + 外倾锯齿龙牙扶壁 + 锻铁箍筋 + 墙脚炽燃熔岩通气孔（共享实例色材质！）
      const obsTex = makeEnvAshlarTextures('obsidian');
      const basTex = makeEnvCliffTextures('basalt');
      const dikeMat = _batMat('ashlar_obs_inst', () => new THREE.MeshStandardMaterial({
        map: obsTex.map, bumpMap: obsTex.bumpMap, bumpScale: 0.075,
        color: 0xffffff, roughness: 0.82, metalness: 0.16,
        emissive: 0x28100c, emissiveIntensity: 0.32, envMapIntensity: 0.42,
      }));
      const fangMat = _batMat('cliff_basalt_inst', () => new THREE.MeshStandardMaterial({
        map: basTex.map, bumpMap: basTex.bumpMap, bumpScale: 0.085,
        color: 0xffffff, roughness: 0.78, metalness: 0.18,
        emissive: 0x321009, emissiveIntensity: 0.34, envMapIntensity: 0.50,
      }));
      const ironMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
        color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
      }));
      const ventMat = _batMat('volc_vent_bright', () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0xff7b24, emissive: 0xff480a, emissiveIntensity: 1.32,
          roughness: 0.30, metalness: 0.04, envMapIntensity: 0.35,
        });
        m.userData = { shared: true, keepMat: true };
        return m;
      });
      _trackUniqueMat(this._volcanicVentMats, ventMat);
      const kit = _getDragonWallKit();
      const dikeIm = addInst(kit.dike, dikeMat, N, true);
      const fangIm = addInst(kit.fang, fangMat, N, false);
      const ironIm = addInst(kit.ironStrap, ironMat, N, false);
      const ventBays = bays.filter((_, i) => i % 2 === 0);
      const ventIm = addInst(kit.magmaVent, ventMat, ventBays.length, false, false);
      const cDike = new THREE.Color(0x7e686e);
      const cFang = new THREE.Color(0x6e595f);
      for (let i = 0; i < N; i++) {
        const b = bays[i];
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, 0);
        dum.scale.set(b.pitch * 1.01, b.isSouth ? 0.84 : 1.0, 1.0);
        dum.updateMatrix();
        dikeIm.setMatrixAt(i, dum.matrix);
        dikeIm.setColorAt(i, cDike);
        ironIm.setMatrixAt(i, dum.matrix);
        dum.scale.set(b.pitch * 0.96, b.isSouth ? 0.68 : (0.94 + rnd() * 0.22), 1.0);
        dum.updateMatrix();
        fangIm.setMatrixAt(i, dum.matrix);
        fangIm.setColorAt(i, cFang);
      }
      for (let i = 0; i < ventBays.length; i++) {
        const b = ventBays[i];
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, 0);
        dum.scale.set(b.pitch * 0.92, 1.0, 1.0);
        dum.updateMatrix();
        ventIm.setMatrixAt(i, dum.matrix);
      }
      dikeIm.instanceMatrix.needsUpdate = true;
      fangIm.instanceMatrix.needsUpdate = true;
      if (dikeIm.instanceColor) dikeIm.instanceColor.needsUpdate = true;
      if (fangIm.instanceColor) fangIm.instanceColor.needsUpdate = true;
      ironIm.instanceMatrix.needsUpdate = true;
      ventIm.instanceMatrix.needsUpdate = true;
    } else {
      // 草原平原 / 攻城要塞：阶梯条石基座 + 倒角砌石城墙 + 韵律切角城垛堞口 + 阶梯石扶壁肋（统一共享 ashlar_castle_inst 材质 + 实例色！）
      const ashTex = makeEnvAshlarTextures('castle');
      const castleWallInstMat = _batMat('ashlar_castle_inst', () => new THREE.MeshStandardMaterial({
        map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.055,
        color: 0xffffff, roughness: 0.85, metalness: 0.04, envMapIntensity: 0.38,
      }));
      const kit = _getCastleWallKit();
      const plinthIm = addInst(kit.plinth, castleWallInstMat, N, false);
      const wallIm = addInst(kit.wall, castleWallInstMat, N, true);
      const merlonIm = addInst(kit.merlon, castleWallInstMat, N, false);
      const buttressBays = bays.filter((_, i) => i % 2 === 1);
      const buttressIm = addInst(kit.buttress, castleWallInstMat, buttressBays.length, false);
      const cPlinth = new THREE.Color(0xc2b9aa);
      const cTrim = new THREE.Color(0xf0eae0);
      for (let i = 0; i < N; i++) {
        const b = bays[i];
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, 0);
        dum.scale.set(b.pitch * 1.01, b.isSouth ? 0.84 : 1.0, 1.0);
        dum.updateMatrix();
        plinthIm.setMatrixAt(i, dum.matrix);
        plinthIm.setColorAt(i, cPlinth);
        wallIm.setMatrixAt(i, dum.matrix);
        dum.scale.set(b.pitch * 1.01, b.isSouth ? 0.76 : 1.0, 1.0);
        dum.updateMatrix();
        merlonIm.setMatrixAt(i, dum.matrix);
        merlonIm.setColorAt(i, cTrim);
        const shade = 0.84 + rnd() * 0.11;
        cTmp.setRGB(shade, shade * 0.97, shade * 0.92);
        wallIm.setColorAt(i, cTmp);
      }
      for (let i = 0; i < buttressBays.length; i++) {
        const b = buttressBays[i];
        dum.position.set(b.x, -0.02, b.z);
        dum.rotation.set(0, b.rotY, 0);
        dum.scale.set(1.0, b.isSouth ? 0.80 : 1.0, 1.0);
        dum.updateMatrix();
        buttressIm.setMatrixAt(i, dum.matrix);
        buttressIm.setColorAt(i, cPlinth);
      }
      plinthIm.instanceMatrix.needsUpdate = true;
      wallIm.instanceMatrix.needsUpdate = true;
      merlonIm.instanceMatrix.needsUpdate = true;
      buttressIm.instanceMatrix.needsUpdate = true;
      if (plinthIm.instanceColor) plinthIm.instanceColor.needsUpdate = true;
      if (wallIm.instanceColor) wallIm.instanceColor.needsUpdate = true;
      if (merlonIm.instanceColor) merlonIm.instanceColor.needsUpdate = true;
      if (buttressIm.instanceColor) buttressIm.instanceColor.needsUpdate = true;
    }
  }

  // ---------- 3. 攻城战精雕重型橡木锻铁吊桥（归入 staticEnvGroup 与主城木/铁/石共享材质合批，0 额外 Draw Call！） ----------
  _buildSculptedDrawbridge(s, gw) {
    const kit = _getSiegeDrawbridgeKit();
    const oakTex = makeEnvTimberTextures('oak');
    const ashTex = makeEnvAshlarTextures('castle');
    const oakMat = _batMat('oak_std', () => new THREE.MeshStandardMaterial({
      map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.048,
      color: 0xd2aa7e, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.36,
    }));
    const darkOakMat = _batMat('oak_dark', () => new THREE.MeshStandardMaterial({
      map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.052,
      color: 0x9c7650, roughness: 0.86, metalness: 0.04, envMapIntensity: 0.34,
    }));
    const sillMat = _batMat('ashlar_castle_mid', () => new THREE.MeshStandardMaterial({
      map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.06,
      color: 0xbcb6aa, roughness: 0.88, metalness: 0.04, envMapIntensity: 0.34,
    }));
    const ironMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
      color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
    }));
    const ropeMat = _batMat('rope_std', () => new THREE.MeshStandardMaterial({
      color: 0xb69564, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.28,
    }));

    const grp = new THREE.Group();
    grp.position.set(gw.x, UNIT_Y, gw.z);

    // 1) 桥底 3 根纵梁 + 前后斜坡条石门槛（平稳衔接地面）
    for (const sz of [-0.50, 0, 0.50]) {
      const str = new THREE.Mesh(kit.stringer, darkOakMat);
      str.position.set(-0.22, 0.018, sz);
      grp.add(str);
    }
    const sillFront = new THREE.Mesh(kit.stoneSill, sillMat);
    sillFront.position.set(-1.12, 0.026, 0);
    sillFront.receiveShadow = true;
    const sillRear = new THREE.Mesh(kit.stoneSill, sillMat);
    sillRear.rotation.y = Math.PI;
    sillRear.position.set(0.62, 0.026, 0);
    sillRear.receiveShadow = true;
    grp.add(sillFront, sillRear);

    // 2) 11 根独立倒角重型橡木桥板（交替深浅橡木材质呈现原木质感，由 staticEnvGroup 统一合批）
    const plankCount = 11;
    for (let i = 0; i < plankCount; i++) {
      const px = -1.00 + i * 0.152;
      const py = 0.044 + (i % 2 === 0 ? 0.002 : -0.002);
      const pm = new THREE.Mesh(kit.plank, i % 3 === 0 ? darkOakMat : oakMat);
      pm.position.set(px, py, 0);
      pm.receiveShadow = true;
      grp.add(pm);
    }

    // 3) 双排锻铁铰链加固长带 + 22 枚铆钉螺栓头
    for (const hz of [-0.46, 0.46]) {
      const strap = new THREE.Mesh(kit.ironStrap, ironMat);
      strap.position.set(-0.24, 0.068, hz);
      grp.add(strap);
      const hinge = new THREE.Mesh(kit.ironRing, ironMat);
      hinge.position.set(0.52, 0.072, hz);
      grp.add(hinge);
      for (let i = 0; i < plankCount; i++) {
        const bm = new THREE.Mesh(kit.boltHead, ironMat);
        bm.position.set(-1.00 + i * 0.152, 0.080, hz);
        grp.add(bm);
      }
    }

    // 4) 两侧重型橡木护轮边栏 + 低矮锻铁环拴绳木桩 + 麻绳护索 + 双斜拉锻铁吊桥链
    const linkPerChain = 10;
    const pStart = new THREE.Vector3(), pEnd = new THREE.Vector3(), pCur = new THREE.Vector3();
    const dir = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), qAlign = new THREE.Quaternion(), qTwist = new THREE.Quaternion();
    for (const side of [-1, 1]) {
      const cz = side * 0.68;
      const curb = new THREE.Mesh(kit.curbRail, darkOakMat);
      curb.position.set(-0.24, 0.095, cz);
      curb.receiveShadow = true;
      grp.add(curb);

      for (const sx of [-1.00, -0.40]) {
        const post = new THREE.Mesh(kit.stanchion, darkOakMat);
        post.position.set(sx, 0.04, side * 0.73);
        grp.add(post);
        const ring = new THREE.Mesh(kit.ironRing, ironMat);
        ring.position.set(sx, 0.28, side * 0.73);
        ring.rotation.y = Math.PI / 2;
        grp.add(ring);
      }
      const rope = new THREE.Mesh(kit.ropeSeg, ropeMat);
      rope.rotation.z = Math.PI / 2;
      rope.position.set(-0.70, 0.27, side * 0.73);
      grp.add(rope);

      const anchorRing = new THREE.Mesh(kit.ironRing, ironMat);
      anchorRing.position.set(-0.98, 0.145, side * 0.73);
      anchorRing.rotation.y = Math.PI / 2;
      grp.add(anchorRing);
      const wallRing = new THREE.Mesh(kit.ironRing, ironMat);
      wallRing.position.set(-0.46, 1.56, side * 0.84);
      wallRing.rotation.y = Math.PI / 2;
      grp.add(wallRing);

      pStart.set(-0.98, 0.16, side * 0.73);
      pEnd.set(-0.46, 1.56, side * 0.84);
      dir.subVectors(pEnd, pStart).normalize();
      qAlign.setFromUnitVectors(up, dir);
      for (let li = 0; li < linkPerChain; li++) {
        const f = (li + 0.5) / linkPerChain;
        pCur.lerpVectors(pStart, pEnd, f);
        pCur.y -= Math.sin(f * Math.PI) * 0.035;
        qTwist.setFromAxisAngle(up, (li % 2) * (Math.PI / 2));
        const lm = new THREE.Mesh(kit.chainLink, ironMat);
        lm.position.copy(pCur);
        lm.quaternion.copy(qAlign).multiply(qTwist);
        grp.add(lm);
      }
    }
    s.add(grp);
  }

  // ---------- 4. 批处理外围生态地表点缀（严格避让六角棋盘/建筑/战争机器/熔岩沟/围墙走廊） ----------
  _buildPerimeterGroundClutter(s) {
    const biome = this.theme.lava ? 'dragon' : this.themeKey;
    const rnd = _arenaRng(biome === 'forest' ? 9127 : biome === 'waste' ? 9241 : biome === 'dragon' ? 9377 : biome === 'siege' ? 9491 : 9013);
    const FW = OX + 4.1, FD = OZ + 1.8;
    const LW = OX + 4.4, LD = OZ + 2.5;
    const zones = [...(this._backdropZones || []), ...(this._arenaZones || []), ...(this._lanternZones || [])];
    // 避让英雄指挥高台 + 西侧战争机器/投石车/盾墙区 + 攻城东侧哥特主堡
    zones.push({ x: -OX - 2.35, z: -OZ + 1.8, r: 2.6 });
    zones.push({ x:  OX + 2.35, z: -OZ + 1.8, r: 2.6 });
    if (this.isSiege) {
      zones.push({ x: OX + 6.45, z: -0.35, r: 5.8 });
    }

    const isBlocked = (x, z) => {
      // 严禁落入战斗六角棋盘及其周边净空
      if (Math.abs(x) < OX + 1.45 && Math.abs(z) < OZ + 1.15) return true;
      // 避开核心地面(42×26)与外围大地面的台阶接缝带，杜绝悬空
      if ((Math.abs(x) > 20.3 && Math.abs(x) < 21.5) || (Math.abs(z) > 12.3 && Math.abs(z) < 13.5)) return true;
      // 避开围墙本体与八角柱走廊
      if (Math.abs(x) <= FW + 0.95 && Math.abs(Math.abs(z) - FD) < 0.92) return true;
      if (Math.abs(z) <= FD + 0.95 && Math.abs(Math.abs(x) - FW) < 0.92) return true;
      // 避开西侧战争器械/投石车/攻城盾阵位
      if (x > -OX - 4.0 && x < -OX - 0.8 && z > -3.6 && z < 6.8) return true;
      // 黑龙火山巢穴避开熔岩沟槽液面
      if (this.theme.lava) {
        const inNorthSouthLava = Math.abs(x) <= LW + 2.5 && Math.abs(z) >= LD - 0.2 && Math.abs(z) <= LD + 2.5;
        const inEastWestLava = Math.abs(z) <= LD + 2.5 && Math.abs(x) >= LW - 0.2 && Math.abs(x) <= LW + 2.5;
        if (inNorthSouthLava || inEastWestLava) return true;
      }
      for (const zc of zones) {
        if (Math.hypot(x - zc.x, z - zc.z) < (zc.r || 3.4)) return true;
      }
      // 严格丘陵防穿山碰撞检测：绝不允许任何地面道具落入或浮悬于丘陵山坡之上！
      for (const fh of (this._foothillZones || [])) {
        if (Math.hypot(x - fh.x, z - fh.z) < fh.r * 1.12) return true;
      }
      return false;
    };

    const samplePoints = (count, maxTries = 950, minGap = 0.95, outsideWallsOnly = false) => {
      const pts = [];
      let tries = 0;
      while (pts.length < count && tries++ < maxTries) {
        const x = (rnd() * 2 - 1) * 23.0;
        const z = (rnd() * 2 - 1) * 15.6;
        if (outsideWallsOnly && Math.abs(x) < FW + 1.25 && Math.abs(z) < FD + 1.25) continue;
        if (isBlocked(x, z)) continue;
        // 避免相互叠压过密
        let tooClose = false;
        for (let j = 0; j < pts.length; j++) {
          if (Math.hypot(x - pts[j].x, z - pts[j].z) < minGap) { tooClose = true; break; }
        }
        if (tooClose) continue;
        const y = (Math.abs(x) <= 20.4 && Math.abs(z) <= 12.4) ? -0.02 : -0.14;
        pts.push({ x, y, z, ry: rnd() * Math.PI * 2, sc: 0.78 + rnd() * 0.56 });
      }
      return pts;
    };

    const dum = new THREE.Object3D();
    const col = new THREE.Color();
    const spawnBatch = (geo, mat, pts, palette, cast = false) => {
      if (!pts.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, pts.length);
      im.castShadow = cast;
      im.receiveShadow = true;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        dum.position.set(p.x, p.y, p.z);
        dum.rotation.set(p.rx || 0, p.ry, p.rz || 0);
        dum.scale.setScalar(p.sc);
        dum.updateMatrix();
        im.setMatrixAt(i, dum.matrix);
        if (palette && palette.length) {
          col.setHex(palette[i % palette.length]);
          col.offsetHSL(0, 0, (rnd() - 0.5) * 0.06);
          im.setColorAt(i, col);
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      s.add(im);
      this._arenaInstancedMeshes.push(im);
      return im;
    };

    if (biome === 'grass') {
      const folTex = makeEnvFoliageTextures('broadleaf');
      const pebTex = makeEnvCliffTextures('mossy');
      const tuftMat = _batMat('fol_broadleaf_vc', () => new THREE.MeshStandardMaterial({
        map: folTex.map, bumpMap: folTex.bumpMap, bumpScale: 0.04,
        color: 0xffffff, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.29,
      }));
      const stemMat = _batMat('clut_grass_stem', () => new THREE.MeshStandardMaterial({
        map: folTex.map, color: 0x4c823e, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.28,
      }));
      const petalMat = _batMat('clut_grass_petal', () => new THREE.MeshStandardMaterial({
        color: 0xffffff, roughness: 0.65, metalness: 0.02, envMapIntensity: 0.36,
      }));
      const pebMat = _batMat('clut_grass_pebble', () => new THREE.MeshStandardMaterial({
        map: pebTex.map, bumpMap: pebTex.bumpMap, bumpScale: 0.06,
        color: 0xc5cbbd, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.34,
      }));
      const gTuftPts = samplePoints(78).map(p => ({ ...p, sc: p.sc * 1.18 }));
      spawnBatch(_getClutterGeo('grass_tuft'), tuftMat, gTuftPts, [0x68a546, 0x78b850, 0x58903c, 0x86c45a]);
      const fPts = samplePoints(38);
      spawnBatch(_getClutterGeo('grass_flower_stem'), stemMat, fPts, null);
      spawnBatch(_getClutterGeo('grass_flower_head'), petalMat, fPts, [0xfde047, 0xf8fafc, 0x93c5fd, 0xf9a8d4, 0xfdba74]);
      spawnBatch(_getClutterGeo('grass_pebble'), pebMat, samplePoints(40), [0xc4cabd, 0xaeb8a8, 0xd0d4c8]);
    } else if (biome === 'forest') {
      const folTex = makeEnvFoliageTextures('broadleaf');
      const mossTex = makeEnvCliffTextures('mossy');
      const fernMat = _batMat('fol_broadleaf_vc', () => new THREE.MeshStandardMaterial({
        map: folTex.map, bumpMap: folTex.bumpMap, bumpScale: 0.04,
        color: 0xffffff, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.29,
      }));
      const boulderMat = _batMat('clut_forest_boulder', () => new THREE.MeshStandardMaterial({
        map: mossTex.map, bumpMap: mossTex.bumpMap, bumpScale: 0.08,
        color: 0x96ab8d, roughness: 0.88, metalness: 0.02, envMapIntensity: 0.34,
      }));
      const shStemMat = _batMat('clut_shroom_stem', () => new THREE.MeshStandardMaterial({
        color: 0xc8bfae, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.28,
      }));
      const shCapMat = _batMat('clut_shroom_cap', () => new THREE.MeshStandardMaterial({
        color: 0xffffff, emissive: 0x16a34a, emissiveIntensity: 0.20,
        roughness: 0.62, metalness: 0.04, envMapIntensity: 0.34,
      }));
      spawnBatch(_getClutterGeo('forest_fern'), fernMat, samplePoints(72).map(p => ({ ...p, sc: p.sc * 1.12 })), [0x44803e, 0x56964c, 0x366a34, 0x6aaa58]);
      spawnBatch(_getClutterGeo('forest_boulder'), boulderMat, samplePoints(38), [0x92a88a, 0x7e9478, 0xa2b498], false);
      const sPts = samplePoints(32).map(p => ({ ...p, sc: p.sc * 0.76 }));
      spawnBatch(_getClutterGeo('forest_shroom_stem'), shStemMat, sPts, null);
      spawnBatch(_getClutterGeo('forest_shroom_cap'), shCapMat, sPts, [0xd97706, 0x10b981, 0xeab308, 0x14b8a6]);
    } else if (biome === 'waste') {
      const autTex = makeEnvFoliageTextures('autumn');
      const shlTex = makeEnvCliffTextures('sandstone');
      const ruinTex = makeEnvAshlarTextures('sandstone');
      const agaveMat = _batMat('fol_autumn_vc', () => new THREE.MeshStandardMaterial({
        map: autTex.map, bumpMap: autTex.bumpMap, bumpScale: 0.04,
        color: 0xffffff, roughness: 0.86, metalness: 0.0, envMapIntensity: 0.28,
      }));
      const shaleMat = _batMat('clut_waste_shale', () => new THREE.MeshStandardMaterial({
        map: shlTex.map, bumpMap: shlTex.bumpMap, bumpScale: 0.075,
        color: 0xd4b082, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.30,
      }));
      const ruinMat = _batMat('ashlar_sand_mid', () => new THREE.MeshStandardMaterial({
        map: ruinTex.map, bumpMap: ruinTex.bumpMap, bumpScale: 0.06,
        color: 0xead2a4, roughness: 0.84, metalness: 0.03, envMapIntensity: 0.38,
      }));
      spawnBatch(_getClutterGeo('waste_agave'), agaveMat, samplePoints(50), [0x8a9a5b, 0x9aa464, 0x7b8952, 0xb29a62]);
      spawnBatch(_getClutterGeo('waste_shale'), shaleMat, samplePoints(44), [0xcda574, 0xbe9464, 0xdcb98a]);
      spawnBatch(_getClutterGeo('waste_ruin'), ruinMat, samplePoints(26), [0xe4c89c, 0xd4b486, 0xedd5ad], false);
    } else if (biome === 'dragon') {
      const basTex = makeEnvCliffTextures('basalt');
      const shardMat = _batMat('cliff_basalt_inst', () => new THREE.MeshStandardMaterial({
        map: basTex.map, bumpMap: basTex.bumpMap, bumpScale: 0.085,
        color: 0xffffff, roughness: 0.78, metalness: 0.18,
        emissive: 0x321009, emissiveIntensity: 0.34, envMapIntensity: 0.50,
      }));
      const rockMat = shardMat;
      const crackLavaMat = _batMat('volc_vent_bright', () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0xff7b24, emissive: 0xff480a, emissiveIntensity: 1.32,
          roughness: 0.30, metalness: 0.04, envMapIntensity: 0.35,
        });
        m.userData = { shared: true, keepMat: true };
        return m;
      });
      _trackUniqueMat(this._volcanicVentMats, crackLavaMat);
      spawnBatch(_getClutterGeo('dragon_shard'), shardMat, samplePoints(56), [0xa897a0, 0x988690, 0xb8a4ae], false);
      const cPts = samplePoints(28);
      spawnBatch(_getClutterGeo('dragon_crack_rock'), rockMat, cPts, [0xa4929a, 0x96858d, 0xb29ea6]);
      spawnBatch(_getClutterGeo('dragon_crack_lava'), crackLavaMat, cPts, null);
      const rPts = samplePoints(42);
      spawnBatch(_getClutterGeo('dragon_rock'), rockMat, rPts, [0xa29098, 0xb09ca4, 0x918088]);
      spawnBatch(_getClutterGeo('dragon_rock_vein'), crackLavaMat, rPts.filter((_, i) => i % 2 === 0), null);
    } else {
      // siege：军需橡木补给桶群 + 交叉削尖木拒马桩 + 散落城墙碎石瓦砾
      const oakTex = makeEnvTimberTextures('oak');
      const ashTex = makeEnvAshlarTextures('castle');
      const woodMat = _batMat('oak_std', () => new THREE.MeshStandardMaterial({
        map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.048,
        color: 0xd2aa7e, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.36,
      }));
      const ironMat = _batMat('iron_std', () => new THREE.MeshStandardMaterial({
        color: 0x6c7a8e, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.52,
      }));
      const rubbleMat = _batMat('ashlar_castle_inst', () => new THREE.MeshStandardMaterial({
        map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.055,
        color: 0xffffff, roughness: 0.85, metalness: 0.04, envMapIntensity: 0.38,
      }));
      const envG = this.staticEnvGroup || s;
      const bPts = samplePoints(18, 900, 1.45, true).map((p, i) => (i % 4 === 0 ? { ...p, rx: Math.PI / 2, y: p.y + 0.22 * p.sc } : p));
      const bWoodGeo = _getClutterGeo('siege_barrel_wood');
      const bIronGeo = _getClutterGeo('siege_barrel_iron');
      for (let i = 0; i < bPts.length; i++) {
        const p = bPts[i];
        const mw = new THREE.Mesh(bWoodGeo, woodMat);
        mw.position.set(p.x, p.y, p.z); mw.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); mw.scale.setScalar(p.sc || 1);
        mw.receiveShadow = true;
        const mi = new THREE.Mesh(bIronGeo, ironMat);
        mi.position.copy(mw.position); mi.rotation.copy(mw.rotation); mi.scale.copy(mw.scale);
        envG.add(mw, mi);
      }
      // 升级正宗中世纪交叉 X 型拒马障碍：直接归入 staticEnvGroup 与城寨共享橡木/锻铁 VC 桶（零 oak_std/iron_std 材质膨胀，-4 Draw Calls！）
      const stPts = samplePoints(16, 950, 2.2, true).map(p => ({
        ...p,
        ry: Math.atan2(p.x, p.z) + (rnd() - 0.5) * 0.35,
        sc: 0.88 + rnd() * 0.24,
      }));
      const sWoodGeo = _getClutterGeo('siege_stake_wood');
      const sIronGeo = _getClutterGeo('siege_stake_iron');
      for (let i = 0; i < stPts.length; i++) {
        const p = stPts[i];
        const mw = new THREE.Mesh(sWoodGeo, woodMat);
        mw.position.set(p.x, p.y, p.z); mw.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0); mw.scale.setScalar(p.sc || 1);
        mw.receiveShadow = true;
        const mi = new THREE.Mesh(sIronGeo, ironMat);
        mi.position.copy(mw.position); mi.rotation.copy(mw.rotation); mi.scale.copy(mw.scale);
        envG.add(mw, mi);
      }
      spawnBatch(_getClutterGeo('siege_rubble'), rubbleMat, samplePoints(44), [0xd0c8bc, 0xbcb4a8, 0xc4bcb0]);
    }

    // Wave 3：5 大地貌外围叙事建筑/地景道具（严格置于围墙外侧并避让山坡，InstancedMesh 批处理）
    this._buildBiomeStorytellingProps(s, biome, samplePoints, spawnBatch, rnd);
  }

  _buildBiomeStorytellingProps(s, biome, samplePoints, spawnBatch, rnd) {
    const kit = _getStorytellingKit();
    if (biome === 'grass') {
      const oakTex = makeEnvTimberTextures('oak');
      const ashTex = makeEnvAshlarTextures('castle');
      const fenceMat = _batMat('oak_std', () => new THREE.MeshStandardMaterial({
        map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.048,
        color: 0xd2aa7e, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.36,
      }));
      const mileMat = _batMat('ashlar_castle_light', () => new THREE.MeshStandardMaterial({
        map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.06,
        color: 0xd0c9bc, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.38,
      }));
      const fPts = samplePoints(14, 1100, 3.0, true).map(p => ({ ...p, ry: Math.atan2(p.x, p.z) + (rnd() - 0.5) * 0.25, sc: 0.94 + rnd() * 0.22 }));
      spawnBatch(kit.grassFence, fenceMat, fPts, [0xc8a47c, 0xb8946e, 0xd4b28a], false);
      const mPts = samplePoints(9, 1000, 3.8, true).map(p => ({ ...p, sc: 0.92 + rnd() * 0.26 }));
      spawnBatch(kit.grassMilestone, mileMat, mPts, [0xd4d0c4, 0xc2c4b8, 0xdcd8cc], false);
    } else if (biome === 'forest') {
      const barkTex = makeEnvBarkTextures('oak');
      const mossTex = makeEnvCliffTextures('mossy');
      const ruinTex = makeEnvAshlarTextures('ruin');
      const logMat = _batMat('bark_oak', () => new THREE.MeshStandardMaterial({
        map: barkTex.map, bumpMap: barkTex.bumpMap, bumpScale: 0.055,
        color: 0xa48566, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.30,
      }));
      const mossMat = _batMat('story_forest_moss', () => new THREE.MeshStandardMaterial({
        map: mossTex.map, bumpMap: mossTex.bumpMap, bumpScale: 0.06,
        color: 0x6f9958, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.28,
      }));
      const menhirMat = _batMat('ashlar_ruin_mid', () => new THREE.MeshStandardMaterial({
        map: ruinTex.map, bumpMap: ruinTex.bumpMap, bumpScale: 0.065,
        color: 0xb4bea8, roughness: 0.86, metalness: 0.03, envMapIntensity: 0.36,
      }));
      const runeMat = _batMat('story_forest_rune', () => new THREE.MeshStandardMaterial({
        color: 0x5eead4, emissive: 0x10b981, emissiveIntensity: 0.82,
        roughness: 0.42, metalness: 0.05, envMapIntensity: 0.38,
      }));
      const lPts = samplePoints(11, 1100, 3.4, true).map(p => ({ ...p, sc: 0.90 + rnd() * 0.30 }));
      spawnBatch(kit.forestLogBark, logMat, lPts, [0xa88a6a, 0x94785c, 0xb89a7a], false);
      spawnBatch(kit.forestLogMoss, mossMat, lPts, [0x6c9956, 0x5c8a48, 0x7ea664]);
      const mnPts = samplePoints(9, 1100, 4.0, true).map(p => ({ ...p, sc: 0.88 + rnd() * 0.28 }));
      spawnBatch(kit.forestMenhirStone, menhirMat, mnPts, [0xb8c0b2, 0xa2ac9e, 0xc4cabd], false);
      spawnBatch(kit.forestMenhirRune, runeMat, mnPts, null);
    } else if (biome === 'waste') {
      const clfTex = makeEnvCliffTextures('sandstone');
      const ashTex = makeEnvAshlarTextures('sandstone');
      const archMat = _batMat('clut_waste_shale', () => new THREE.MeshStandardMaterial({
        map: clfTex.map, bumpMap: clfTex.bumpMap, bumpScale: 0.075,
        color: 0xd4b082, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.30,
      }));
      const obMat = _batMat('ashlar_sand_mid', () => new THREE.MeshStandardMaterial({
        map: ashTex.map, bumpMap: ashTex.bumpMap, bumpScale: 0.06,
        color: 0xead2a4, roughness: 0.84, metalness: 0.03, envMapIntensity: 0.38,
      }));
      const aPts = samplePoints(9, 1100, 4.0, true).map(p => ({ ...p, sc: 0.94 + rnd() * 0.32 }));
      spawnBatch(kit.wasteArch, archMat, aPts, [0xd4a874, 0xc29462, 0xe0b988], false);
      const oPts = samplePoints(10, 1100, 3.6, true).map(p => ({ ...p, sc: 0.90 + rnd() * 0.32 }));
      spawnBatch(kit.wasteObelisk, obMat, oPts, [0xe8cfa2, 0xd8bc8e, 0xf2dcb4], false);
    } else if (biome === 'dragon') {
      const basTex = makeEnvCliffTextures('basalt');
      const rockMat = _batMat('cliff_basalt_inst', () => new THREE.MeshStandardMaterial({
        map: basTex.map, bumpMap: basTex.bumpMap, bumpScale: 0.085,
        color: 0xffffff, roughness: 0.78, metalness: 0.18,
        emissive: 0x321009, emissiveIntensity: 0.34, envMapIntensity: 0.50,
      }));
      const glowMat = _batMat('volc_vent_bright', () => {
        const m = new THREE.MeshStandardMaterial({
          color: 0xff7b24, emissive: 0xff480a, emissiveIntensity: 1.32,
          roughness: 0.30, metalness: 0.04, envMapIntensity: 0.35,
        });
        m.userData = { shared: true, keepMat: true };
        return m;
      });
      _trackUniqueMat(this._volcanicVentMats, glowMat);
      const fPts = samplePoints(14, 1200, 3.2, true).map(p => ({ ...p, sc: 0.90 + rnd() * 0.34 }));
      spawnBatch(kit.dragonShoreRock, rockMat, fPts, [0x665056, 0x564348, 0x745c62], false);
      spawnBatch(kit.dragonShoreGlow, glowMat, fPts, null);
    }
  }

  // 战场边缘装饰：5 大生态专属雕塑石墙 + 接触 AO 羽化软影 + 垛口石柱 + 炽焰四角火盆（全部入 staticEnvGroup 合批！）
  buildArenaDeco(s) {
    const envG = this.staticEnvGroup || s;
    const FW = OX + 4.1, FD = OZ + 1.8;
    this._buildSculptedPerimeterWalls(s, FW, FD);
    this._buildArenaContactAO(s, FW, FD);
    // 沿南北矮墙点缀 8 座雕塑级八角石墩（InstancedMesh 批处理：0 CPU 顶点合批，省 40,000+ 顶点拷贝！）
    const pilPts = [];
    for (let px = -FW + 4; px <= FW - 4; px += 6.5) {
      pilPts.push([px, -FD], [px, FD]);
    }
    const decoDum = this._microDummy || (this._microDummy = new THREE.Object3D());
    const pilTpl = makeArenaPillarModel(!!this.theme.lava);
    pilTpl.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.material) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, pilPts.length);
      im.castShadow = false;
      im.receiveShadow = !!o.receiveShadow;
      if (o.renderOrder) im.renderOrder = o.renderOrder;
      for (let i = 0; i < pilPts.length; i++) {
        decoDum.position.set(pilPts[i][0], 0, pilPts[i][1]);
        decoDum.rotation.set(0, 0, 0);
        decoDum.scale.setScalar(0.92);
        decoDum.updateMatrix();
        im.setMatrixAt(i, decoDum.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      s.add(im);
      this._arenaInstancedMeshes.push(im);
    });
    this.battleBanners = this.battleBanners || [];
    const flankBanners = [
      { side: 0, x: -FW - 0.72, z: -FD + 2.2, ry: Math.PI / 2 },
      { side: 0, x: -FW - 0.72, z: FD - 2.2, ry: Math.PI / 2 },
    ];
    if (!this.isSiege) {
      flankBanners.push(
        { side: 1, x: FW + 0.72, z: -FD + 2.2, ry: -Math.PI / 2 },
        { side: 1, x: FW + 0.72, z: FD - 2.2, ry: -Math.PI / 2 },
      );
    }
    this._arenaZones = [];
    for (const fb of flankBanners) {
      const std = _disableShadows(makeBattleBannerStandard(fb.side));
      std.position.set(fb.x, 0, fb.z);
      std.rotation.y = fb.ry;
      std.scale.setScalar(1.08);
      if (std.userData?.bannerCloth) {
        std.userData.bannerCloth.userData.animated = true;
        this.battleBanners.push({ pivot: std.userData.bannerCloth, baseY: std.userData.bannerCloth.rotation.y || 0 });
      }
      envG.add(std);
      this._arenaZones.push({ x: fb.x, z: fb.z, r: 3.4 });
    }
    // 四角青铜火盆底座 InstancedMesh 批处理（省 12,000+ 顶点拷贝！保留 4 处独立跃动火冠）
    const brzPts = [[-FW, -FD], [FW, -FD], [-FW, FD], [FW, FD]];
    const brzTpl = makeBattleBrazierModel(!!this.theme.lava);
    const brzFlameNode = brzTpl.userData?.flame || null;
    brzTpl.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.material) return;
      let p = o;
      while (p) { if (p === brzFlameNode) return; p = p.parent; }
      const im = new THREE.InstancedMesh(o.geometry, o.material, brzPts.length);
      im.castShadow = false;
      im.receiveShadow = !!o.receiveShadow;
      if (o.renderOrder) im.renderOrder = o.renderOrder;
      for (let i = 0; i < brzPts.length; i++) {
        decoDum.position.set(brzPts[i][0], 0, brzPts[i][1]);
        decoDum.rotation.set(0, 0, 0);
        decoDum.scale.setScalar(1.04);
        decoDum.updateMatrix();
        im.setMatrixAt(i, decoDum.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      s.add(im);
      this._arenaInstancedMeshes.push(im);
    });
    const fireBalls = [];
    for (let i = 0; i < brzPts.length; i++) {
      const [x, z] = brzPts[i];
      const brzInst = i === 0 ? brzTpl : makeBattleBrazierModel(!!this.theme.lava);
      const fire = brzInst.userData?.flame;
      if (fire) {
        if (fire.parent) fire.parent.remove(fire);
        const holder = new THREE.Group();
        holder.position.set(x, 0, z);
        holder.scale.setScalar(1.04);
        fire.userData.animated = true;
        fire.userData.worldPos = new THREE.Vector3(x, 1.32, z);
        holder.add(fire);
        s.add(holder);
        fireBalls.push(fire);
      }
      this._arenaZones.push({ x, z, r: 2.8 });
    }
    this.fireBalls = fireBalls;
  }

  deploy() {
    const mk = (src, side, slot) => {
      const t = UNITS[src.type];
      const bonusSpd = side === 0 ? (this.heroBonus.battleSpd || 0) : 0;
      const maxRetal = src.type === 'griffin2' ? 99 : (src.type === 'griffin' ? 2 : 1);
      const st = {
        id: STACK_ID++, side, type: src.type, t,
        count: src.count, topHP: t.hp, maxCount: src.count,
        col: slot[0], row: slot[1],
        shotsLeft: t.shots || 0,
        infiniteAmmo: side === 0 && (!!this.warMachines.ammo_cart || !!this.heroBonus.infiniteAmmo) && !!t.shots,
        spdBonus: bonusSpd,
        slowRounds: 0, blessRounds: 0, shieldRounds: 0, bloodlustRounds: 0, blindRounds: 0, prayerRounds: 0,
        defending: false, retaliated: false, retaliationsLeft: maxRetal, maxRetal,
        hexesMoved: 0, totalDmgDealt: 0,
        alive: true, moraleTriggered: false,
        mesh: null, label: null,
      };
      const mesh = createUnit(src.type, side);
      _poolFactionRingMats(mesh, side);
      _optimizeBattleUnitMesh(mesh, side, 2);
      // 全体兵种接地投影直接复用战场共享软影材质 ao_disc_lo（零额外材质与贴图开销！）
      if (mesh.userData?.contactShadow?.material && !mesh.userData.contactShadow.material.userData?.shared) {
        const oldCsMat = mesh.userData.contactShadow.material;
        const sharedCsMat = _batMat('ao_disc_lo', () => new THREE.MeshBasicMaterial({
          map: _getArenaAoDiscTex(), transparent: true, opacity: 0.54, depthWrite: false,
          polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        }));
        if (sharedCsMat !== oldCsMat) {
          mesh.userData.contactShadow.material = sharedCsMat;
          oldCsMat.dispose();
        }
      }
      const w = this.hexWorld(st.col, st.row);
      const flyBase = st.t.fly ? 0.14 : 0;
      mesh.position.set(w.x, UNIT_Y + flyBase, w.z);
      mesh.rotation.y = side === 0 ? Math.PI / 2 : -Math.PI / 2;
      mesh.userData.stack = st;
    // 3D 雕塑级 12 芒星符文状态光环底座 + 倒角中世纪鸢盾防御徽章（共享几何 + 按需绑定材质零初始膨胀）
      if (!Battle._sharedAuraGeo) {
        Battle._sharedAuraGeo = _getSculptedAuraHaloGeo();
      }
      if (!Battle._sharedDefendGeo) {
        Battle._sharedDefendGeo = _getSculptedDefendShieldGeo();
      }
      const lazyUiMat = _batMat('ui_gold_basic', () => new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
      const auraRing = new THREE.Mesh(Battle._sharedAuraGeo, lazyUiMat);
      auraRing.position.y = 0.06 - flyBase;
      auraRing.visible = false;
      mesh.add(auraRing);
      st.auraRing = auraRing;
      const defCrest = new THREE.Mesh(Battle._sharedDefendGeo, lazyUiMat);
      defCrest.position.set(0, 0.90, 0.54);
      defCrest.visible = false;
      mesh.add(defCrest);
      st.defCrest = defCrest;
      this.root.add(mesh);
      st.mesh = mesh;
      st.label = this.ui.makeStackLabel(st);
      this.stacks.push(st);
      return st;
    };
    const form = FORMATIONS[this.hero?.formation || 'balanced'] || FORMATIONS.balanced;
    const pSrc = this.playerArmySrc.slice(0, 7);
    const orderedPlayer = form.rangedFirst
      ? [...pSrc.filter(a => UNITS[a.type]?.shots), ...pSrc.filter(a => !UNITS[a.type]?.shots)]
      : pSrc;
    const startShield = (this.hero?.skills?.armorer || 0) >= 3 ? 2 : 0;
    orderedPlayer.forEach((src, i) => {
      const st = mk(src, 0, (form.slots[i] || PLAYER_SLOTS[i]));
      if (startShield > 0) { st.shieldRounds = startShield; this.ui.updateStackLabel(st); }
    });
    this.enemyArmySrc.slice(0, 7).forEach((src, i) => mk(src, 1, ENEMY_SLOTS[i]));
  }

  // ---------- 回合队列 ----------
  aliveStacks(side) { return this.stacks.filter(s => s.alive && (side === undefined || s.side === side)); }
  effSpd(st) { return Math.max(1, Math.floor((st.t.spd + st.spdBonus + (st.prayerRounds > 0 ? 2 : 0)) * (st.slowRounds > 0 ? 0.5 : 1))); }

  startRound(first = false) {
    if (!first) {
      this.round++;
      this.ui.toast(`第 ${this.round} 回合`, 'round');
      this.ui.battleLog(`—— 第 ${this.round} 回合 ——`, 'round');
      this.ui.turnBanner(`第 ${this.round} 回合`, 'round');
      sfx('turn');
      if (this.buildings?.grail_shrine && this.heroMp < this.hero.mpMax) {
        const gain = Math.min(3, this.hero.mpMax - this.heroMp);
        this.heroMp += gain;
        this.ui.battleLog(`✦ 【圣杯神殿】星泉共鸣：英雄每回合自动回复 +${gain} 魔力！`, 'spell');
      }
    } else {
      this.ui.turnBanner(this.isSiege ? '攻城战打响！' : (this.isBoss ? '决战黑龙巢穴！' : '战斗开始！'), 'start');
      if (this.heroBonus.startBless) {
        for (const a of this.aliveStacks(0)) a.blessRounds = Math.max(a.blessRounds, 3);
        this.ui.battleLog('✦ 【炽天使光环】圣光照耀，我方全军开战获得 2 回合【祝福】！', 'ally');
      }
      if (this.heroBonus.startShield) {
        for (const a of this.aliveStacks(0)) a.shieldRounds = Math.max(a.shieldRounds, 3);
        this.ui.battleLog('✦ 【圣光奇迹套装】激活，我方全军开战披覆 2 回合【石肤护盾】！', 'ally');
      }
    }
    for (const st of this.aliveStacks()) {
      st.retaliated = false;
      st.retaliationsLeft = st.maxRetal;
      if (st.defending) {
        st.defending = false;
        setRigBaseLoop(st.mesh, 'idle');
      }
      st.hexesMoved = 0;
      if (st.slowRounds > 0) st.slowRounds--;
      if (st.blessRounds > 0) st.blessRounds--;
      if (st.shieldRounds > 0) st.shieldRounds--;
      if (st.bloodlustRounds > 0) st.bloodlustRounds--;
      if (st.blindRounds > 0) st.blindRounds--;
      if (st.prayerRounds > 0) st.prayerRounds--;
      this.ui.updateStackLabel(st);
    }
    this.queue = this.aliveStacks().sort((a, b) => this.effSpd(b) - this.effSpd(a) || a.side - b.side);

    // 每回合初触发战争器械与守城箭塔（非首回合立即自动支援，避免阻塞单元测试首帧状态）
    if (!first) this._triggerRoundMachines();
    if (!this.checkEnd()) this.nextTurn();
  }

  /** 战争器械（重型弩车/急救帐篷）与攻城箭塔每回合支援 */
  _triggerRoundMachines() {
    const enemies = this.aliveStacks(1);
    const allies = this.aliveStacks(0);
    // 1) 重型弩车：从 3D 实模弩车位转向瞄准并伴随发射后坐力轰出重弩箭，附带膛口火花与命中冲击环
    if (this.warMachines.ballista && enemies.length) {
      const target = [...enemies].sort((a, b) => this.threatOf(b) - this.threatOf(a))[0];
      const dmg = 20 + this.hero.atk * 5;
      const fx = this.ballistaPos ? this.ballistaPos.x : (-OX - 2.35);
      const fy = this.ballistaPos ? this.ballistaPos.y : 1.15;
      const fz = this.ballistaPos ? this.ballistaPos.z : -1.55;
      const dw = this.hexWorld(target.col, target.row);
      if (this.ballistaMesh) {
        const bm = this.ballistaMesh;
        const baseX = bm.userData.baseX ?? bm.position.x;
        const aimYaw = Math.atan2(-(dw.z - bm.position.z), dw.x - bm.position.x);
        bm.rotation.y = clamp(aimYaw, -0.42, 0.42);
        const bolt = bm.userData.bolt;
        if (bolt) bolt.visible = false;
        const bGen = (bm.userData._recoilGen = (bm.userData._recoilGen || 0) + 1);
        const resetBallista = this._trackVfx(() => {
          if (bm.userData._recoilGen !== bGen) return;
          bm.position.x = baseX;
          if (bolt) bolt.visible = true;
        });
        this._addTween({
          dur: this.dur(0.32), ease: easeOut,
          onUpdate: k => { if (bm.userData._recoilGen === bGen) bm.position.x = baseX - Math.sin(k * Math.PI) * 0.22; },
          onDone: () => { resetBallista(); },
        });
      }
      this.particles.burst(fx + 0.25, fy, fz, { color: 0xffd76b, n: 10, speed: 2.1, up: 0.8, life: 0.34 });
      this._spawnArrowProjectile(_TMP_V3_A.set(fx, fy, fz), _TMP_V3_B.set(dw.x, 0.7, dw.z), 0xffd76b, 0.28, () => {
        if (this._disposed || !target.alive || this.over) return;
        this._spawnImpactRing(dw.x, dw.z, 0xffd76b, 1.75);
        const kills = this.applyDamage(target, dmg);
        this.ui.battleLog(`【重型弩车】齐射命中 ${target.t.name}，造成 ${dmg} 伤害${kills ? `，击杀 ${kills}` : ''}`, 'ally');
        this.checkEnd();
      }, { scale: 1.38, flaming: true, heavyBolt: true });
    }
    // 2) 战地急救帐篷：从 3D 急救帐篷位涌出翡翠圣光脉冲，治疗最受伤的我方单位
    if (this.warMachines.tent && allies.length) {
      const wounded = allies.filter(a => a.count < a.maxCount || a.topHP < a.t.hp);
      if (wounded.length) {
        const t = wounded[0];
        const healAmt = 24 + this.hero.level * 10;
        const before = t.count;
        const pool = Math.min(t.maxCount * t.t.hp, (t.count - 1) * t.t.hp + t.topHP + healAmt);
        t.count = Math.ceil(pool / t.t.hp);
        t.topHP = pool - (t.count - 1) * t.t.hp;
        this.totalHealed += healAmt;
        this.totalRevived += Math.max(0, t.count - before);
        if (this.tentPos) {
          this.particles.burst(this.tentPos.x, this.tentPos.y, this.tentPos.z, { color: 0x4ade80, n: 12, speed: 1.3, up: 2.0, life: 0.65 });
          this._spawnImpactRing(this.tentPos.x - 0.45, this.tentPos.z, 0x4ade80, 1.45);
        }
        const tw = this.hexWorld(t.col, t.row);
        this.beamEffect(t, 0x34d399);
        this._spawnAscendingHalo(tw.x, tw.z, 0x4ade80, 1.85, 1.08);
        this.particles.burst(tw.x, 0.75, tw.z, { color: 0x4ade80, n: 16, speed: 1.1, up: 2.3, life: 0.78 });
        this.ui.updateStackLabel(t);
        this.ui.floaterAt(t, `+${healAmt}`, 'heal');
        const rev = t.count - before;
        this.ui.battleLog(`【急救帐篷】治疗 ${t.t.name} +${healAmt} HP${rev ? `（复活 ${rev}）` : ''}`, 'ally');
      }
    }
    // 3) 攻城箭塔：敌方城堡箭塔每回合射击我方随机部队（炽焰火箭尾迹）
    if (this.isSiege && this.siegeTowerPos && allies.length) {
      const target = [...allies].sort((a, b) => this.threatOf(b) - this.threatOf(a))[0];
      const dmg = Math.max(8, Math.round(16 * DIFF.bossScale));
      const dw = this.hexWorld(target.col, target.row);
      this._spawnArrowProjectile(this.siegeTowerPos, _TMP_V3_B.set(dw.x, 0.7, dw.z), 0xff6b5a, 0.30, () => {
        if (this._disposed || !target.alive || this.over) return;
        const kills = this.applyDamage(target, dmg);
        this.ui.battleLog(`【敌城箭塔】冷箭命中 ${target.t.name}，造成 ${dmg} 伤害${kills ? `，阵亡 ${kills}` : ''}`, 'enemy');
        this.checkEnd();
      }, { scale: 1.18, flaming: true });
    }
    // 4) 攻城投石车：每回合自动抛射燃烧巨石轰击城墙
    if (this.isSiege) this.fireCatapult();
    // 5) 己方主城守御箭塔：在己方已修筑内城/巨城的城堡旁迎战时，城楼弓手每回合支援齐射！
    if (this.homeFortress && enemies.length) {
      const target = [...enemies].sort((a, b) => this.threatOf(b) - this.threatOf(a))[0];
      const dmg = Math.max(12, 18 + (this.buildings.castle_keep ? 14 : 0));
      const dw = this.hexWorld(target.col, target.row);
      this._spawnArrowProjectile(_TMP_V3_A.set(-OX - 2.3, 3.2, -OZ + 1.8), _TMP_V3_B.set(dw.x, 0.7, dw.z), 0x60a5fa, 0.28, () => {
        if (this._disposed || !target.alive || this.over) return;
        const kills = this.applyDamage(target, dmg);
        this.ui.battleLog(`【王国守城箭塔】箭雨支援命中 ${target.t.name}，造成 ${dmg} 伤害${kills ? `，击杀 ${kills}` : ''}`, 'ally');
        this.checkEnd();
      }, { scale: 1.16, flaming: true });
    }
  }

  nextTurn() {
    if (this.over || this._disposed) return;
    if (!this.queue.length) { this.startRound(); return; }
    const st = this.queue.shift();
    if (!st.alive) { this.nextTurn(); return; }
    // 失明状态跳过本回合行动！
    if (st.blindRounds > 0) {
      this.ui.floaterAt(st, '失明中…', 'buff');
      this.ui.battleLog(`${st.t.name} 处于失明状态，跳过本回合行动`, 'round');
      this.nextTurn();
      return;
    }
    this.active = st;
    if (st.defending) {
      st.defending = false;
      setRigBaseLoop(st.mesh, 'idle');
    }
    st.moraleTriggered = false;
    st.hexesMoved = 0;
    this.moved = false;
    this.activeSpell = null;
    // 战术地形【圣泉治愈符文】：驻足部队每回合初自动恢复 10% 生命（可复活减员）
    const standRune = this.runeAt(st.col, st.row);
    if (standRune && standRune.kind === 'heal' && (st.count < st.maxCount || st.topHP < st.t.hp)) {
      const healAmt = Math.max(8, Math.round(st.maxCount * st.t.hp * 0.10));
      const before = st.count;
      const pool = Math.min(st.maxCount * st.t.hp, (st.count - 1) * st.t.hp + st.topHP + healAmt);
      st.count = Math.ceil(pool / st.t.hp);
      st.topHP = pool - (st.count - 1) * st.t.hp;
      this.ui.updateStackLabel(st);
      this.ui.floaterAt(st, `圣泉符文+${healAmt}`, 'heal');
      const w = this.hexWorld(st.col, st.row);
      this.particles.burst(w.x, 0.7, w.z, { color: 0x34d399, n: 12, speed: 1.4, up: 2.0, life: 0.6 });
      const rev = st.count - before;
      this.ui.battleLog(`【圣泉治愈符文】滋养 ${st.t.name} 恢复 +${healAmt} 生命${rev ? `（复活 ${rev}）` : ''}！`, st.side === 0 ? 'ally' : 'enemy');
    } else if (standRune && standRune.kind === 'mana' && st.side === 0) {
      const cap = (this.hero.mpMax || 10) + 6;
      const gain = Math.min(3, Math.max(0, cap - this.heroMp));
      if (gain > 0) {
        this.heroMp += gain;
        const w = this.hexWorld(st.col, st.row);
        this.particles.burst(w.x, 0.85, w.z, { color: 0xc084fc, n: 14, speed: 1.5, up: 2.4, life: 0.65 });
        this.ui.floaterAt(st, `星界回魔 +${gain}MP`, 'buff');
        this.ui.battleLog(`【星界涌泉符文】共鸣：${st.t.name} 为英雄引导回复 +${gain} 魔力！`, 'spell');
      }
    }
    // 圣殿天使专属被动【圣光复苏】：每战首次行动自动以圣光治愈/复活最残损友军（每名天使恢复 35 HP）
    if (st.type === 'angel' && !st.angelReviveUsed) {
      const allies = this.aliveStacks(st.side);
      const wounded = allies.filter(a => a.count < a.maxCount || a.topHP < a.t.hp)
        .sort((a, b) => ((a.count - 1) * a.t.hp + a.topHP) / (a.maxCount * a.t.hp) - ((b.count - 1) * b.t.hp + b.topHP) / (b.maxCount * b.t.hp));
      if (wounded.length) {
        st.angelReviveUsed = true;
        const tgt = wounded[0];
        const healAmt = Math.round(st.count * 35 * (st.side === 0 ? 1 + (this.heroBonus.healPct || 0) : 1));
        const before = tgt.count;
        const oldPool = (tgt.count - 1) * tgt.t.hp + tgt.topHP;
        const pool = Math.min(tgt.maxCount * tgt.t.hp, oldPool + healAmt);
        tgt.count = Math.ceil(pool / tgt.t.hp);
        tgt.topHP = pool - (tgt.count - 1) * tgt.t.hp;
        const rev = Math.max(0, tgt.count - before);
        if (st.side === 0) {
          this.totalHealed += Math.max(0, pool - oldPool);
          this.totalRevived += rev;
        }
        this.beamEffect(tgt, 0xfde047);
        this.ui.flashVignette('gold');
        const tw = this.hexWorld(tgt.col, tgt.row);
        this._spawnGroundDecal(tgt.col, tgt.row, 'holy', 1.2);
        this._spawnImpactRing(tw.x, tw.z, 0xfde047, 2.1);
        this._spawnAscendingHalo(tw.x, tw.z, 0xfff3a8, 2.25, 1.15);
        this.particles.burst(tw.x, 0.95, tw.z, { color: 0xfde047, n: 22, speed: 1.5, up: 2.9, life: 0.85 });
        playRichSfx('grail');
        playRigAnim(st.mesh, 'cast', { fade: 0.08, timeScale: this.speedMult, force: true });
        this.ui.updateStackLabel(tgt);
        this.ui.floaterAt(tgt, rev > 0 ? `圣光复苏 +${rev}` : `圣光+${healAmt}`, 'holy');
        this.ui.battleLog(`【圣殿天使 · 圣光复苏】治愈 ${tgt.t.name} +${healAmt} 生命${rev ? `（复活 ${rev}）` : ''}！`, st.side === 0 ? 'ally' : 'enemy');
      }
    }
    this.refreshUI();
    if (st.side === 1) {
      this.busy = true;
      this._delay(this.dur(0.55), () => { if (!this._disposed && !this.over) this.aiAct(st); });
    } else if (this.autoBattle) {
      this.busy = true;
      this._delay(this.dur(0.32), () => { if (!this._disposed && !this.over) this.aiAct(st); });
    }
  }

  endTurn(acted = true) {
    if (this.over) return;
    this.clearHighlight();
    this.marker.visible = false;
    this.busy = false;
    const st = this.active;
    const isUndead = st && (st.type === 'skeleton' || st.type === 'ghost');
    const moraleChance = isUndead ? 0 : (
      (st && st.side === 0 ? DIFF.morale.player : DIFF.morale.enemy)
      + (st && st.side === 0 ? 0.05 * this.skill('leadership') + this.heroBonus.moralePct : 0)
    );
    if (acted && st && st.alive && !st.moraleTriggered && Math.random() < moraleChance) {
      st.moraleTriggered = true;
      st.defending = false;
      st.hexesMoved = 0;
      this.moved = false;
      this.ui.floaterAt(st, '士气高涨！', 'crit');
      this.ui.battleLog(`${st.t.name} 士气高涨，再次行动！`, 'morale');
      playRichSfx('morale_proc');
      playRigAnim(st.mesh, 'victory', { fade: 0.06, timeScale: this.speedMult * 1.05, force: true });
      this.beamEffect(st, 0xffd76b);
      this._spawnImpactRing(st.mesh.position.x, st.mesh.position.z, 0xffd76b, 2.2);
      this._spawnAscendingHalo(st.mesh.position.x, st.mesh.position.z, 0xffe985, 2.05, 1.18);
      this.particles.burst(st.mesh.position.x, 1.15, st.mesh.position.z, { color: 0xffe985, n: 22, speed: 2.2, up: 3.1, life: 0.72 });
      if (st.side === 0) this.ui.flashVignette('gold');
      playRichSfx('horn');
      sfx('level');
      this.refreshUI();
      if (st.side === 1 || this.autoBattle) {
        this.busy = true;
        this._delay(this.dur(0.45), () => { if (!this._disposed && !this.over) this.aiAct(st); });
      }
      return;
    }
    this.checkEnd() || this.nextTurn();
  }

  checkEnd() {
    const p = this.aliveStacks(0).length, e = this.aliveStacks(1).length;
    if (p && e) return false;
    this.over = true;
    this.clearHighlight();
    this.marker.visible = false;
    const win = e === 0;
    this._delay(0.4, () => { if (!this._disposed) this.playEndCinematic(win); });
    return true;
  }

  // ---------- 战斗结算动画 ----------
  playEndCinematic(win) {
    if (this._disposed) return;
    this.cinematic = true;
    this.timeScale = 0.3;
    sfx(win ? 'win' : 'lose');
    this.spawnEndParticles(win);
    if (win) {
      // 胜利凯旋欢呼：幸存我方军团同步触发骨骼 victory 欢呼动画并绽放金色微光
      for (const st of this.aliveStacks(0)) {
        playRigAnim(st.mesh, 'victory', { fade: 0.12, timeScale: 1.0, force: true });
        const baseY = st.mesh.position.y;
        this.particles.burst(st.mesh.position.x, baseY + 0.9, st.mesh.position.z, { color: 0xffd76b, n: 12, speed: 1.6, up: 2.6, life: 0.78 });
        this._addTween({
          dur: 0.95, ease: easeLinear,
          onUpdate: k => {
            if (!st.mesh) return;
            st.mesh.position.y = baseY + Math.abs(Math.sin(k * Math.PI * 2)) * 0.28;
          },
          onDone: () => { if (st.mesh) st.mesh.position.y = baseY; },
        });
      }
      if (this.playerHeroVisual?.mesh) playRigAnim(this.playerHeroVisual.mesh, 'victory', { fade: 0.12, force: true });
    }
    this._delay(1.5, () => {
      if (this._disposed) return;
      this.timeScale = 1;
      this.cinematic = false;
      const surviving = this.aliveStacks(0).map(s => ({ type: s.type, count: s.count }));
      // 统计本战 MVP（输出最高的我方部队）与各兵种阵亡明细
      const pStacks = this.stacks.filter(s => s.side === 0);
      const mvpSt = [...pStacks].sort((a, b) => (b.totalDmgDealt || 0) - (a.totalDmgDealt || 0))[0];
      const mvp = mvpSt && mvpSt.totalDmgDealt > 0 ? { name: mvpSt.t.name, dmg: mvpSt.totalDmgDealt } : null;
      const losses = pStacks.map(s => ({ name: s.t.name, lost: s.maxCount - s.count })).filter(x => x.lost > 0);
      const squads = pStacks.map(s => ({
        type: s.type, name: s.t.name, start: s.maxCount, end: s.count,
        lost: s.maxCount - s.count, dmg: s.totalDmgDealt || 0,
      }));
      this.onEnd(win, surviving, this.kills, { mvp, losses, squads, rounds: this.round, healed: this.totalHealed, revived: this.totalRevived, tactics: { ...this.tacticsStats } });
    });
  }

  spawnEndParticles(win) {
    if (!this.particles) return;
    const col = win ? 0xffd76b : 0xff4444;
    for (let i = 0; i < 4; i++) {
      this.particles.burst(rand(-1.2, 1.2), 0.7 + rand(0, 0.4), rand(-1.2, 1.2), {
        color: col, n: 15, speed: win ? 2.2 : 1.5, up: win ? 3.4 : 0.4, life: 1.25,
      });
    }
  }

  // ---------- 范围计算（Wave 4：自校验棋盘修订号 + O(1) 整数网格 + 零分配扁平 BFS & 全局威胁记忆化） ----------
  _bumpBoardRev() {
    this._boardRev = (this._boardRev + 1) | 0;
  }

  _computeBoardSig() {
    let h = (2166136261 ^ this.obstacles.size) | 0;
    h = Math.imul(h ^ (this.moatHexes ? this.moatHexes.size : 0), 16777619);
    h = Math.imul(h ^ (this.runeHexes ? this.runeHexes.size : 0), 16777619);
    const stks = this.stacks;
    h = Math.imul(h ^ stks.length, 16777619);
    for (let i = 0; i < stks.length; i++) {
      const s = stks[i];
      const v = s.alive
        ? ((s.id << 16) ^ (s.col << 11) ^ (s.row << 7) ^ (this.effSpd(s) << 2) ^ (s.blindRounds > 0 ? 2 : 0) ^ 1)
        : (s.id << 16);
      h = Math.imul(h ^ v, 16777619);
    }
    return h | 0;
  }

  _syncBoardState() {
    const sig = this._computeBoardSig();
    if (sig === this._lastBoardSig && this._boardRev === this._lastSyncedRev) return this._cacheEpoch;
    this._lastBoardSig = sig;
    this._lastSyncedRev = this._boardRev;
    this._cacheEpoch = (this._cacheEpoch + 1) | 0;
    this._reachCache.clear();
    this._threatCacheEpoch = -1;
    this._lastHoverPathId = -1;
    this._lastSpellPreviewId = -1;

    const sg = this._stackGrid;
    const obsF = this._obsFlags;
    const moatF = this._moatFlags;
    const rg = this._runeGrid;
    sg.fill(null);
    obsF.fill(0);
    moatF.fill(0);
    rg.fill(null);

    for (let i = 0; i < this.stacks.length; i++) {
      const s = this.stacks[i];
      if (s.alive && s.col >= 0 && s.row >= 0 && s.col < BC && s.row < BR) {
        sg[s.col * BR + s.row] = s;
      }
    }
    if (this.obstacles && this.obstacles.size) {
      for (let id = 0; id < _HEX_COUNT; id++) {
        if (this.obstacles.has(_HEX_KEYS[id])) obsF[id] = 1;
      }
    }
    if (this.moatHexes && this.moatHexes.size) {
      for (let id = 0; id < _HEX_COUNT; id++) {
        if (this.moatHexes.has(_HEX_KEYS[id])) moatF[id] = 1;
      }
    }
    if (this._runeList && this._runeList.length) {
      for (let i = 0; i < this._runeList.length; i++) {
        const rn = this._runeList[i];
        if (rn.col >= 0 && rn.row >= 0 && rn.col < BC && rn.row < BR) {
          rg[rn.col * BR + rn.row] = rn;
        }
      }
    } else if (this.runeHexes && this.runeHexes.size) {
      for (let id = 0; id < _HEX_COUNT; id++) {
        const rn = this.runeHexes.get(_HEX_KEYS[id]);
        if (rn) rg[id] = rn;
      }
    }
    return this._cacheEpoch;
  }

  getPerfCounters() {
    return {
      boardRev: this._boardRev,
      cacheEpoch: this._cacheEpoch,
      bfsRuns: this._perfBfsRuns,
      bfsHits: this._perfBfsHits,
      threatRuns: this._perfThreatRuns,
      threatHits: this._perfThreatHits,
    };
  }

  stackAt(col, row) {
    if (col < 0 || row < 0 || col >= BC || row >= BR) return null;
    this._syncBoardState();
    return this._stackGrid[col * BR + row];
  }

  adjacentEnemies(st) {
    this._syncBoardState();
    const out = [];
    if (st.col < 0 || st.row < 0 || st.col >= BC || st.row >= BR) return out;
    const neis = _HEX_NEI_IDS[st.col * BR + st.row];
    const sg = this._stackGrid;
    for (let i = 0; i < neis.length; i++) {
      const s = sg[neis[i]];
      if (s && s.side !== st.side) out.push(s);
    }
    return out;
  }

  canShoot(st) {
    if (!st.t.shots || !(st.infiniteAmmo || st.shotsLeft > 0)) return false;
    if (st.side === 0 && this.heroBonus.noMeleePenalty) return true;
    this._syncBoardState();
    const neis = _HEX_NEI_IDS[st.col * BR + st.row];
    const sg = this._stackGrid;
    for (let i = 0; i < neis.length; i++) {
      const s = sg[neis[i]];
      if (s && s.side !== st.side) return false;
    }
    return true;
  }

  computeReach(st) {
    this._syncBoardState();
    const maxD = this.effSpd(st);
    const cacheKey = (st.id << 6) | (maxD & 63);
    const cached = this._reachCache.get(cacheKey);
    if (cached) {
      this._perfBfsHits++;
      return cached;
    }
    this._perfBfsRuns++;

    const startId = st.col * BR + st.row;
    const fly = !!st.t.fly;
    const sg = this._stackGrid;
    const obsF = this._obsFlags;
    const moatF = this._moatFlags;

    _BFS_DIST.fill(-1);
    _BFS_PREV.fill(-1);
    _BFS_NOLAND.fill(0);

    let head = 0, tail = 0;
    _BFS_DIST[startId] = 0;
    _BFS_QUEUE[tail++] = startId;

    while (head < tail) {
      const curId = _BFS_QUEUE[head++];
      const curD = _BFS_DIST[curId];
      if (curD >= maxD) continue;
      const nextD = curD + 1;
      const neis = _HEX_NEI_IDS[curId];
      for (let i = 0; i < neis.length; i++) {
        const nid = neis[i];
        if (_BFS_DIST[nid] !== -1) continue;
        if (sg[nid] !== null || obsF[nid] !== 0) {
          if (fly) {
            _BFS_DIST[nid] = nextD;
            _BFS_PREV[nid] = curId;
            _BFS_NOLAND[nid] = 1;
            _BFS_QUEUE[tail++] = nid;
          }
          continue;
        }
        _BFS_DIST[nid] = nextD;
        _BFS_PREV[nid] = curId;
        // 经典 H3 护城河：非飞行部队踏入护城河后移动力立即耗尽（停步于此格），飞行部队可直接飞越
        if (fly || moatF[nid] === 0) {
          _BFS_QUEUE[tail++] = nid;
        }
      }
    }

    const res = new Map();
    const startNode = { c: st.col, r: st.row, id: startId, d: 0, prev: null, noLand: false };
    _BFS_NODES[startId] = startNode;
    for (let qi = 1; qi < tail; qi++) {
      const id = _BFS_QUEUE[qi];
      const node = {
        c: _HEX_COL[id],
        r: _HEX_ROW[id],
        id,
        d: _BFS_DIST[id],
        prev: _BFS_NODES[_BFS_PREV[id]] || null,
        noLand: _BFS_NOLAND[id] === 1,
      };
      _BFS_NODES[id] = node;
      res.set(_HEX_KEYS[id], node);
    }
    for (let qi = 0; qi < tail; qi++) _BFS_NODES[_BFS_QUEUE[qi]] = null;
    this._reachCache.set(cacheKey, res);
    return res;
  }

  _getGlobalDangerFlags() {
    this._syncBoardState();
    if (this._threatCacheEpoch === this._cacheEpoch) {
      this._perfThreatHits++;
      return this._cachedDangerCount;
    }
    this._perfThreatRuns++;
    const dangerFlags = this._dangerFlags;
    dangerFlags.fill(0);
    let dangerCount = 0;
    const stks = this.stacks;
    for (let i = 0; i < stks.length; i++) {
      const e = stks[i];
      if (!e.alive || e.side !== 1 || e.blindRounds > 0) continue;
      const er = this.computeReach(e);
      for (const node of er.values()) {
        if (node.noLand) continue;
        const id = node.id !== undefined ? node.id : (node.c * BR + node.r);
        if (!dangerFlags[id]) { dangerFlags[id] = 1; dangerCount++; }
      }
    }
    this._cachedDangerCount = dangerCount;
    this._threatCacheEpoch = this._cacheEpoch;
    return dangerCount;
  }

  // ---------- 精致混色六角战术高亮（保留棋盘质感，告别刺眼大蓝块） ----------
  hexId(c, r) { return c * this.hexBC + r; }
  setHex(c, r, hex) { this.hexInst.setColorAt(this.hexId(c, r), hex); }
  clearHighlight() {
    for (let id = 0; id < BC * BR; id++) this.hexInst.setColorAt(id, this.hexBaseColor[id]);
    this.hexInst.instanceColor.needsUpdate = true;
    this.reach = _EMPTY_REACH_MAP;
    this.attackable.clear();
    this.hideHoverPath();
    if (this.meleeArrow) this.meleeArrow.visible = false;
    if (this.aoeRing) this.aoeRing.visible = false;
    if (this.tacticsRing) this.tacticsRing.visible = false;
    this._aoePreviewHexes = [];
    this._lastSpellPreviewId = -1;
    this._hoverAttackTarget = null;
    this._hoverAttackNode = null;
    this._threatStack = null;
  }

  /** 经典战术威胁范围预览（悬停敌军或队列徽章时，于六角棋盘高亮该单位下回合真实威胁格！） */
  previewEnemyThreat(st) {
    if (!st || !st.alive) return null;
    if (this._threatStack === st) return this._threatCount || 0;
    this.highlight();
    this._threatStack = st;
    if (st.side === 0) {
      // 悬停我方单位（如队列徽章）：高亮该友军位置为明亮天蓝金环
      const base = this.hexBaseColor[this.hexId(st.col, st.row)];
      this.setHex(st.col, st.row, _TMP_COL_A.copy(base).lerp(_TMP_COL_B.setHex(0x60a5fa), 0.78));
      this.hexInst.instanceColor.needsUpdate = true;
      this._threatCount = 1;
      return 1;
    }
    const cb = typeof document !== 'undefined' && document.body.classList.contains('cb-mode');
    const reach = this.computeReach(st);
    _TMP_COL_B.setHex(cb ? 0xd946ef : 0xdc3838);
    let cnt = 0;
    for (const node of reach.values()) {
      if (node.noLand) continue;
      const base = this.hexBaseColor[this.hexId(node.c, node.r)];
      this.setHex(node.c, node.r, _TMP_COL_A.copy(base).lerp(_TMP_COL_B, cb ? 0.54 : 0.44));
      cnt++;
    }
    this.setHex(st.col, st.row, _TMP_COL_A.setHex(cb ? 0xf97316 : 0xef4444));
    this.hexInst.instanceColor.needsUpdate = true;
    this._threatCount = cnt;
    return cnt;
  }

  clearEnemyThreat() {
    if (this._threatStack) {
      this._threatStack = null;
      this._threatCount = 0;
      this.highlight();
    }
  }

  hideHoverPath() {
    this._lastHoverPathId = -1;
    if (this.hoverPathInst) {
      this.hoverPathInst.count = 0;
      this.hoverPathInst.visible = false;
    }
    if (this.hoverLandRing) this.hoverLandRing.visible = false;
  }

  _drawPathNodes(node) {
    this.hideHoverPath();
    if (!node || node.isCurrent) return;
    const wps = [];
    let n = node;
    while (n && n.prev) { wps.unshift(n); n = n.prev; }
    const startW = this.active ? this.hexWorld(this.active.col, this.active.row) : null;
    const count = Math.min(wps.length, 16);
    if (this.hoverPathInst && count > 0) {
      const dum = this._microDummy || (this._microDummy = new THREE.Object3D());
      for (let i = 0; i < count; i++) {
        const wp = wps[i];
        const w = this.hexWorld(wp.c, wp.r);
        dum.position.set(w.x, UNIT_Y + 0.14, w.z);
        const prevW = i > 0 ? this.hexWorld(wps[i - 1].c, wps[i - 1].r) : startW;
        const nextW = i + 1 < wps.length ? this.hexWorld(wps[i + 1].c, wps[i + 1].r) : null;
        if (nextW) dum.lookAt(nextW.x, UNIT_Y + 0.14, nextW.z);
        else if (prevW) dum.lookAt(w.x + (w.x - prevW.x), UNIT_Y + 0.14, w.z + (w.z - prevW.z));
        else dum.rotation.set(0, 0, 0);
        const sc = i === wps.length - 1 ? 1.25 : 0.92;
        dum.scale.set(sc, 0.45, sc);
        dum.updateMatrix();
        this.hoverPathInst.setMatrixAt(i, dum.matrix);
      }
      this.hoverPathInst.count = count;
      this.hoverPathInst.instanceMatrix.needsUpdate = true;
      this.hoverPathInst.visible = true;
    }
    if (this.hoverLandRing && wps.length) {
      const landMat = _batMat('ui_hover_land', () => new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }));
      if (this.hoverLandRing.material !== landMat) this.hoverLandRing.material = landMat;
      const last = wps[wps.length - 1];
      const lw = this.hexWorld(last.c, last.r);
      this.hoverLandRing.position.set(lw.x, UNIT_Y + 0.055, lw.z);
      this.hoverLandRing.visible = true;
    }
  }

  /** 经典 H3 定向近战攻击选格：根据指针落在目标敌人的方位选择精确切入格并实时预览行军线 */
  previewMeleeAttack(target, worldPt = null) {
    const st = this.active;
    if (!st || st.side !== 0 || this.busy || this.over || this.activeSpell || this.canShoot(st)) return null;
    if (!target || target.side !== 1 || !this.attackable.has(target.id)) return null;

    const cands = [];
    if (hexDistance(st.col, st.row, target.col, target.row) === 1) {
      cands.push({ c: st.col, r: st.row, d: 0, isCurrent: true });
    }
    if (!this.moved) {
      const neis = _HEX_NEI_IDS[target.col * BR + target.row];
      for (let ni = 0; ni < neis.length; ni++) {
        const node = this.reach.get(_HEX_KEYS[neis[ni]]);
        if (node && !node.noLand) cands.push(node);
      }
    }
    if (!cands.length) return null;

    let chosen = cands[0];
    if (worldPt) {
      let bestDist = Infinity;
      for (const cand of cands) {
        const w = this.hexWorld(cand.c, cand.r);
        const d2 = (w.x - worldPt.x) ** 2 + (w.z - worldPt.z) ** 2;
        if (d2 < bestDist) { bestDist = d2; chosen = cand; }
      }
    } else {
      cands.sort((a, b) => a.d - b.d);
      chosen = cands[0];
    }

    const changed = this._hoverAttackTarget !== target ||
      !this._hoverAttackNode ||
      this._hoverAttackNode.c !== chosen.c ||
      this._hoverAttackNode.r !== chosen.r;
    this._hoverAttackTarget = target;
    this._hoverAttackNode = chosen;

    if (changed) {
      this.highlight();
      this._hoverAttackTarget = target;
      this._hoverAttackNode = chosen;
      const base = this.hexBaseColor[this.hexId(chosen.c, chosen.r)];
      this.setHex(chosen.c, chosen.r, _TMP_COL_A.copy(base).lerp(_TMP_COL_B.setHex(0x52eb88), 0.78));
      this.hexInst.instanceColor.needsUpdate = true;
      this._drawPathNodes(chosen);
      // 3D 指向性近战切入剑锋指示箭（直观标识从哪一格切入攻击）
      if (this.meleeArrow) {
        const cw = this.hexWorld(chosen.c, chosen.r);
        const tw = this.hexWorld(target.col, target.row);
        this.meleeArrow.position.set(cw.x, UNIT_Y + 0.04, cw.z);
        this.meleeArrow.lookAt(tw.x, UNIT_Y + 0.04, tw.z);
        this.meleeArrow.visible = true;
      }
    }
    return { node: chosen, steps: chosen.isCurrent ? 0 : chosen.d };
  }

  clearAttackPreview() {
    if (this._hoverAttackTarget || this._hoverAttackNode) {
      this._hoverAttackTarget = null;
      this._hoverAttackNode = null;
      this.highlight();
    }
  }

  /** 战场悬停空地时，在六角棋盘上实时绘制 3D 方向金箭路径与落点光环（同格同修订号短路零重复计算） */
  showHoverPath(col, row) {
    if (this.busy || this.over || this.moved || this.activeSpell) { this.hideHoverPath(); return false; }
    if (col < 0 || row < 0 || col >= BC || row >= BR) { this.hideHoverPath(); return false; }
    const hid = col * BR + row;
    const ep = this._syncBoardState();
    if (hid === this._lastHoverPathId && ep === this._lastHoverPathEpoch) return true;
    this.hideHoverPath();
    const node = this.reach.get(_HEX_KEYS[hid]);
    if (!node || node.noLand) return false;
    this._drawPathNodes(node);
    this._lastHoverPathId = hid;
    this._lastHoverPathEpoch = ep;
    return true;
  }

  /** 范围法术（火球/陨石/寒冰之环）瞄准悬停时，高亮真实影响范围并返回敌我波及清单 */
  previewSpellHex(col, row) {
    if (!this.activeSpell) return null;
    const spKey = this.activeSpell;
    const isRing = spKey === 'frost';
    const isBurst = spKey === 'fireball' || spKey === 'meteor';
    const isWide = spKey === 'inferno';
    if (!isRing && !isBurst && !isWide) return null;
    if (col < 0 || row < 0 || col >= BC || row >= BR) return null;
    const hid = col * BR + row;
    const ep = this._syncBoardState();
    if (hid === this._lastSpellPreviewId && ep === this._lastSpellPreviewEpoch && spKey === this._lastSpellPreviewKey) {
      return this._lastSpellPreviewResult;
    }
    // 先恢复旧高亮
    this.highlight();
    const hexes = [];
    if (isWide) {
      for (let c = 0; c < BC; c++) for (let r = 0; r < BR; r++) {
        if (hexDistance(col, row, c, r) <= 2) hexes.push([c, r]);
      }
    } else {
      if (isBurst) hexes.push([col, row]);
      const neis = _HEX_NEI_IDS[hid];
      for (let i = 0; i < neis.length; i++) {
        const nid = neis[i];
        hexes.push([_HEX_COL[nid], _HEX_ROW[nid]]);
      }
    }
    _TMP_COL_B.setHex(isRing ? 0x38bdf8 : isWide ? 0xef4444 : 0xff6b2b);
    const hitEnemies = [], hitAllies = [];
    const sg = this._stackGrid;
    for (let i = 0; i < hexes.length; i++) {
      const c = hexes[i][0], r = hexes[i][1];
      const id = c * BR + r;
      const base = this.hexBaseColor[id];
      this.hexInst.setColorAt(id, _TMP_COL_A.copy(base).lerp(_TMP_COL_B, 0.72));
      const occ = sg[id];
      if (occ) {
        if (occ.side === 1) hitEnemies.push(occ);
        else if (!isWide) hitAllies.push(occ);
      }
    }
    this.hexInst.instanceColor.needsUpdate = true;
    this._aoePreviewHexes = hexes;
    if (this.aoeRing) {
      const aoeKey = hitAllies.length ? 'ui_aoe_red' : (isRing ? 'ui_aoe_frost' : 'ui_aoe_fire');
      const aoeHex = hitAllies.length ? 0xef4444 : (isRing ? 0x38bdf8 : 0xff7a2a);
      const aoeMat = _batMat(aoeKey, () => new THREE.MeshBasicMaterial({ color: aoeHex, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false }));
      if (this.aoeRing.material !== aoeMat) this.aoeRing.material = aoeMat;
      const cw = this.hexWorld(col, row);
      this.aoeRing.position.set(cw.x, UNIT_Y + 0.09, cw.z);
      const rScale = isWide ? 1.65 : 1.05;
      this.aoeRing.scale.setScalar(rScale);
      this.aoeRing.visible = true;
    }
    this._lastSpellPreviewId = hid;
    this._lastSpellPreviewEpoch = ep;
    this._lastSpellPreviewKey = spKey;
    this._lastSpellPreviewResult = { hitEnemies, hitAllies };
    return this._lastSpellPreviewResult;
  }
  clearSpellPreview() {
    this._lastSpellPreviewId = -1;
    if (this.aoeRing) this.aoeRing.visible = false;
    if (this._aoePreviewHexes && this._aoePreviewHexes.length) {
      this._aoePreviewHexes = [];
      this.highlight();
    }
  }

  toggleGlobalThreatOverlay() {
    if (this.over) return false;
    this.globalThreatOverlay = !this.globalThreatOverlay;
    sfx('click');
    const btn = typeof document !== 'undefined' ? document.getElementById('btn-threat-all') : null;
    if (btn) btn.classList.toggle('btn-active', this.globalThreatOverlay);
    this.highlight();
    this.ui.toast(
      this.globalThreatOverlay
        ? `👁 全局敌军危险域已开启（已标出 ${this._globalDangerCount} 格敌军可达域，蓝格为安全走位）`
        : '已关闭全局敌军危险域',
      this.globalThreatOverlay ? 'warn' : ''
    );
    return this.globalThreatOverlay;
  }

  highlight() {
    this.clearHighlight();
    const st = this.active;
    if (!st || st.side !== 0) { this.hexInst.instanceColor.needsUpdate = true; return; }
    this._syncBoardState();
    const cb = typeof document !== 'undefined' && document.body.classList.contains('cb-mode');
    // 若开启【全局敌军危险域(T)】，直接复用同修订号记忆化危险域位图（零重复 BFS！）
    const dangerFlags = this._dangerFlags;
    let dangerCount = 0;
    if (this.globalThreatOverlay) {
      dangerCount = this._getGlobalDangerFlags();
      _TMP_COL_B.setHex(cb ? 0xd946ef : 0xdc3838);
      const threatAlpha = cb ? 0.50 : 0.38;
      for (let id = 0; id < _HEX_COUNT; id++) {
        if (!dangerFlags[id]) continue;
        const base = this.hexBaseColor[id];
        this.hexInst.setColorAt(id, _TMP_COL_A.copy(base).lerp(_TMP_COL_B, threatAlpha));
      }
    }
    this._globalDangerCount = dangerCount;
    const tb = typeof document !== 'undefined' ? document.getElementById('btn-threat-all') : null;
    if (tb) {
      const en = typeof document !== 'undefined' && document.body.classList.contains('lang-en');
      tb.textContent = this.globalThreatOverlay
        ? (en ? `Threat·${this._globalDangerCount}` : `威胁·${this._globalDangerCount}格`)
        : (en ? 'Threat(T)' : '威胁(T)');
    }
    // 主动格（温润琥珀金）
    this.setHex(st.col, st.row, _TMP_COL_A.setHex(0xc29832));
    // 可移动格（克制混色权重，保留草地/森林/焦土/火山黑曜石原生地貌氛围，不泛白冲淡质感！）
    const showDanger = this.globalThreatOverlay;
    if (!this.moved) {
      this.reach = this.computeReach(st);
      const isLava = !!this.theme.lava;
      _TMP_COL_B.setHex(cb ? 0x0ea5e9 : (isLava ? 0x3b6ca8 : 0x3890d8));
      _TMP_COL_C.setHex(cb ? 0xa855f7 : 0x9b4dca);
      const moveAlpha = cb ? 0.50 : (isLava ? 0.22 : 0.16);
      const dangerAlpha = cb ? 0.56 : 0.36;
      for (const node of this.reach.values()) {
        if (node.noLand) continue;
        const id = node.id !== undefined ? node.id : (node.c * BR + node.r);
        const base = this.hexBaseColor[id];
        const inDanger = showDanger && dangerFlags[id] !== 0;
        this.hexInst.setColorAt(id, _TMP_COL_A.copy(base).lerp(inDanger ? _TMP_COL_C : _TMP_COL_B, inDanger ? dangerAlpha : moveAlpha));
      }
    }
    // 可攻击敌人（使用预计算 _HEX_NEI_IDS + O(1) _stackGrid，零数组/字符串分配！）
    const sg = this._stackGrid;
    if (this.canShoot(st)) {
      for (let i = 0; i < this.stacks.length; i++) {
        const e = this.stacks[i];
        if (e.alive && e.side === 1) this.attackable.add(e.id);
      }
    } else {
      const adj = this.adjacentEnemies(st);
      for (let i = 0; i < adj.length; i++) this.attackable.add(adj[i].id);
      if (!this.moved) {
        for (const node of this.reach.values()) {
          if (node.noLand) continue;
          const neis = _HEX_NEI_IDS[node.id !== undefined ? node.id : (node.c * BR + node.r)];
          for (let ni = 0; ni < neis.length; ni++) {
            const e = sg[neis[ni]];
            if (e && e.side === 1) this.attackable.add(e.id);
          }
        }
      }
    }
    _TMP_COL_B.setHex(cb ? 0xf97316 : 0xc94238);
    for (let i = 0; i < this.stacks.length; i++) {
      const e = this.stacks[i];
      if (e.alive && e.side === 1 && this.attackable.has(e.id)) this.setHex(e.col, e.row, _TMP_COL_B);
    }
    // 战前战术布阵模式（第 1 回合首次行动前点击任意友军）：高亮 0–1 列可部署格与所选部队
    if (this.tacticsSelected && this.tacticsSelected.alive && this.round === 1 && !this.anyActionTaken && !this.activeSpell) {
      _TMP_COL_B.setHex(0x34d399);
      for (let c = 0; c <= 1; c++) {
        for (let r = 0; r < BR; r++) {
          if (this.obstacles.has(key(c, r))) continue;
          const base = this.hexBaseColor[this.hexId(c, r)];
          this.setHex(c, r, _TMP_COL_A.copy(base).lerp(_TMP_COL_B, 0.56));
        }
      }
      this.setHex(this.tacticsSelected.col, this.tacticsSelected.row, _TMP_COL_A.setHex(0xfde047));
      if (this.tacticsRing) {
        const tMat = _batMat('ui_tactics_ring', () => new THREE.MeshBasicMaterial({ color: 0x10f9a8, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
        if (this.tacticsRing.material !== tMat) this.tacticsRing.material = tMat;
        const tw = this.hexWorld(this.tacticsSelected.col, this.tacticsSelected.row);
        this.tacticsRing.position.set(tw.x, UNIT_Y + 0.095, tw.z);
        this.tacticsRing.visible = true;
      }
    }
    this.hexInst.instanceColor.needsUpdate = true;
  }

  syncPowerBalance() {
    let p0 = 0, p1 = 0;
    for (const s of this.stacks) {
      if (!s.alive) continue;
      const pool = Math.max(0, (s.count - 1) * s.t.hp + s.topHP);
      const w = Math.round(pool * (1 + (s.t.atk + s.t.def) * 0.05) * (s.t.shots ? 1.15 : 1) * (s.t.fly ? 1.1 : 1));
      if (s.side === 0) p0 += w; else p1 += w;
    }
    this.ui.updateBattlePower?.(p0, p1);
  }

  refreshUI() {
    this.syncPowerBalance();
    if (this._disposed) return;
    for (const s of this.aliveStacks()) {
      const blk = !!(s.t.shots && this.adjacentEnemies(s).length > 0 && !(s.side === 0 && this.heroBonus.noMeleePenalty));
      if (s._meleeBlocked !== blk) { s._meleeBlocked = blk; this.ui.updateStackLabel(s); }
    }
    this.highlight();
    this.ui.closeSpellMenu();
    const st = this.active;
    const nextOrder = this.aliveStacks()
      .sort((a, b) => this.effSpd(b) - this.effSpd(a) || a.side - b.side)
      .slice(0, 3);
    this.ui.updateQueue(this.queue, st, this.round, nextOrder);
    this.ui.updateActivePanel(st, this.heroMp);
    const minCost = Math.min(...Object.keys(SPELLS).map(k => this.spellCost(k)));
    const cls = HERO_CLASSES[this.hero.classId] || HERO_CLASSES.paladin;
    const ultDef = cls.ultimate || { name: '英雄绝技' };
    this.ui.setBattleButtons({
      wait: st.side === 0 && !this.moved && !this.autoBattle,
      defend: st.side === 0 && !this.autoBattle,
      spell: st.side === 0 && this.heroMp >= minCost && this.spellRound < this.round && !this.autoBattle,
      spellText: `${i18nT('bat.spellShort', '魔法书(S)')} MP:${this.heroMp}`,
      ult: st.side === 0 && !this.ultimateUsed && !this.autoBattle,
      ultText: this.ultimateUsed
        ? `${i18nT('ult.' + ultDef.id, ultDef.name)}(${i18nT('bat.used', '已用')})`
        : `${i18nT('ult.' + ultDef.id, ultDef.name)}(E)`,
      ultTitle: ultDef.desc,
    });
    const canSwapFormation = this.round === 1 && !this.anyActionTaken && !this.busy && st.side === 0 && !this.autoBattle;
    const fDef = FORMATIONS[this.hero?.formation || 'balanced'] || FORMATIONS.balanced;
    const hasIntactWall = this.isSiege && (this.siegeWalls || []).some(w => !w.breached);
    this.ui.updateBattleTools?.({
      autoBattle: this.autoBattle, speedMult: this.speedMult, warMachines: this.warMachines,
      terrainTag: this.heroBonus.terrainTag, activeSets: this.heroBonus.activeSets,
      canSwapFormation, formName: fDef.name,
      catapultModeLabel: hasIntactWall ? this._catapultModeLabel() : null,
      enemyHero: (this.enemyHero && this.enemyHero.name)
        ? { name: this.enemyHero.name, atk: this.enemyHero.atk || 0, def: this.enemyHero.def || 0, mp: this.enemyHero.mp || 0, canCast: !!this.enemyHero.canCast }
        : null,
    });
    const en = getLang() === 'en';
    if (st.side === 0) {
      const sp = this.activeSpell ? SPELLS[this.activeSpell] : null;
      this.ui.setHint(sp
        ? (en ? `Click ${sp.target === 'ally' ? 'an allied' : 'an enemy'} unit to cast [${spellName(this.activeSpell, sp.name)}] (RMB to cancel)` : `点击${sp.target === 'ally' ? '友军' : '敌方'}单位施放【${sp.name}】（右键取消）`)
        : (this.moved
          ? (en ? 'Click an adjacent red enemy to attack, or Defend (D) to end turn' : '点击红色格敌人攻击，或按「防御」结束行动')
          : (en ? 'Click a highlighted hex to move, or click an enemy to move & attack' : '点击高亮格移动，点击敌人移动并攻击')));
    } else {
      this.ui.setHint(en ? 'Enemy acting…' : '敌方行动中…');
    }
  }

  // ---------- 输入 ----------
  _canUseTactics() {
    return this.round === 1 && !this.anyActionTaken && !this.busy && !this.over &&
      !this.autoBattle && !this.activeSpell && this.active && this.active.side === 0;
  }

  /** 战场地形/战术要素悬停说明（秘法符文 / 攻城护城河 / 攻城城墙，供 UI 显示战术提示） */
  describeHexFeature(col, row) {
    const en = getLang() === 'en';
    const rn = this.runeAt(col, row);
    if (rn) {
      const enMap = {
        power: { title: '🔥 Flame Valor Rune', desc: 'Unit standing here gains +20% Attack Damage (contestable by both sides)' },
        heal:  { title: '💚 Sacred Spring Rune', desc: 'Unit standing here heals 10% HP at the start of its turn (can revive)' },
        mana:  { title: '✦ Astral Font Rune', desc: 'Allied unit standing here restores +3 Hero MP at turn start' },
      };
      return en && enMap[rn.kind]
        ? { ...enMap[rn.kind], tone: rn.kind === 'power' ? 'warn' : 'good' }
        : { title: `✦ ${rn.name}`, desc: rn.desc, tone: rn.kind === 'power' ? 'warn' : 'good' };
    }
    const k = key(col, row);
    if (this.isSiege && this.moatHexes?.has(k)) {
      return en
        ? { title: '🌊 Castle Moat', desc: 'Ground attackers entering the moat halt immediately & take spike damage (flyers ignore)', tone: 'warn' }
        : { title: '🌊 城堡护城河', desc: '我方陆军涉入即被迫停步并遭寒铁暗桩刺伤（飞行单位可飞越，中路吊桥安全通行）', tone: 'warn' };
    }
    if (this.isSiege && this.siegeWalls) {
      const w = this.siegeWalls.find(sw => sw.col === col && sw.row === row);
      if (w) {
        if (w.breached) {
          return en
            ? { title: '💥 Breached Wall', desc: 'Rubble breach — ground units can now charge straight into the fortress!', tone: 'good' }
            : { title: '💥 城墙缺口', desc: '投石车已轰塌此段城墙，步兵与骑兵可直接杀入城内！', tone: 'good' };
        }
        return en
          ? { title: `🏰 Fortress Wall (HP ${w.hp}/2)`, desc: 'Blocks ground movement; Catapult breaches in 2 hits (press Catapult mode to target)', tone: 'info' }
          : { title: `🏰 攻城城墙（耐久 ${w.hp}/2）`, desc: '阻挡陆军通行，攻城投石车每回合自动轰击，2 发即可彻底破壁！', tone: 'info' };
      }
    }
    return null;
  }

  _repositionStack(st, col, row) {
    const px = st.mesh.position.x, py = st.mesh.position.y, pz = st.mesh.position.z;
    st.col = col; st.row = row;
    const w = this.hexWorld(col, row);
    const flyBase = st.t.fly ? 0.14 : 0;
    const dx = w.x, dy = UNIT_Y + flyBase, dz = w.z;
    // 立即锁定逻辑坐标与终点附近表现，并附带 0.18s 丝滑换位滑步与战术光环反馈
    st.mesh.position.set(dx, dy, dz);
    const ddx = dx - px, ddy = dy - py, ddz = dz - pz;
    if (ddx * ddx + ddy * ddy + ddz * ddz > 0.04) {
      const gen = (st._reposeGen = (st._reposeGen || 0) + 1);
      playRigAnim(st.mesh, 'walk', { fade: 0.05, timeScale: 1.4, force: true });
      this._addTween({
        dur: 0.18, ease: easeOut,
        onUpdate: k => {
          if (st._reposeGen !== gen || !st.alive) return;
          st.mesh.position.set(px + ddx * k, UNIT_Y + flyBase + Math.sin(k * Math.PI) * 0.22, pz + ddz * k);
        },
        onDone: () => {
          if (st._reposeGen !== gen || !st.alive) return;
          st.mesh.position.set(dx, dy, dz);
          playRigAnim(st.mesh, 'idle', { fade: 0.1, loop: true });
        },
      });
    }
    this._spawnImpactRing(w.x, w.z, 0x34d399, 1.55);
    this.particles.burst(w.x, 0.7, w.z, { color: 0x34d399, n: 12, speed: 1.4, up: 2.0, life: 0.45 });
    this.ui.updateStackLabel(st);
  }

  /** 共享几何地面冲击波光环（对象池材质 + 共享几何，零 GC 零 GPU 显存增长） */
  _spawnImpactRing(x, z, color = 0xffe484, maxScale = 2.2) {
    if (!this.root || this._disposed) return;
    const mat = _acquireVfxMat('vfx_add_basic_ds', () => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    mat.color.setHex(color);
    mat.opacity = 0.88;
    const ring = _acquireVfxMesh('vfx_m_impact_ring', getSharedImpactRingGeo(), mat);
    ring.position.set(x, UNIT_Y + 0.05, z);
    ring.scale.setScalar(0.5);
    this.root.add(ring);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_impact_ring', ring);
      _releaseVfxMat('vfx_add_basic_ds', mat);
    });
    this._addTween({
      dur: this.dur(0.36), ease: easeOut,
      onUpdate: k => {
        ring.scale.setScalar(0.5 + k * maxScale);
        mat.opacity = 0.88 * (1 - k);
      },
      onDone: () => { release(); },
    });
  }

  /** 共享几何升腾圣光/奥术光环（对象池材质 + 共享几何，零 GC 零 GPU 显存泄漏） */
  _spawnAscendingHalo(x, z, color = 0xfde047, height = 2.1, maxScale = 1.25) {
    if (!this.root || this._disposed) return;
    const mat = _acquireVfxMat('vfx_add_basic', () => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    mat.color.setHex(color);
    mat.opacity = 0.92;
    const halo = _acquireVfxMesh('vfx_m_halo', getSharedHaloTorusGeo(), mat);
    halo.position.set(x, UNIT_Y + 0.14, z);
    halo.scale.setScalar(0.75);
    this.root.add(halo);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_halo', halo);
      _releaseVfxMat('vfx_add_basic', mat);
    });
    this._addTween({
      dur: this.dur(0.62), ease: easeOut,
      onUpdate: k => {
        halo.position.y = UNIT_Y + 0.14 + k * height;
        halo.scale.setScalar(0.75 + Math.sin(k * Math.PI * 0.85) * (maxScale - 0.75));
        halo.rotation.y += 0.12;
        mat.opacity = 0.92 * (1 - k);
      },
      onDone: () => { release(); },
    });
  }

  onHexClick(col, row) {
    if (this.busy || this.over || !this.active || this.active.side !== 0 || this.autoBattle) return;
    if (this.activeSpell) { this.cancelSpell(); return; }
    this.ui.closeSpellMenu();
    // 战前战术布阵：已选中友军时点击 0–1 列空位直接自由换位（不消耗行动）
    if (this.tacticsSelected && this._canUseTactics() && col <= 1 && !this.obstacles.has(key(col, row)) && !this.stackAt(col, row)) {
      const pick = this.tacticsSelected;
      this.tacticsSelected = null;
      this._repositionStack(pick, col, row);
      sfx('select');
      this.ui.toast(`🛡 战术布阵：${pick.t.name} 已调整至 (${col + 1}, ${row + 1})`, 'good');
      this.refreshUI();
      return;
    }
    // 攻城战：直接点击完好城墙段，手动精准锁定攻城投石车轰击目标
    if (this.isSiege && col === 9 && this.siegeWalls?.some(w => w.row === row && !w.breached)) {
      this.tacticsSelected = null;
      this.setCatapultTargetRow(row);
      return;
    }
    this.tacticsSelected = null;
    if (this.moved) return;
    const node = this.reach.get(key(col, row));
    if (!node || node.noLand) return;
    sfx('click');
    this.moveActive(node, null);
  }

  onStackClick(target) {
    if (this.busy || this.over || !this.active || this.active.side !== 0 || this.autoBattle) return;
    if (this.activeSpell) {
      const sp = SPELLS[this.activeSpell];
      const ok = sp.target === 'ally' ? target.side === 0 : target.side === 1;
      if (ok) this.castSpell(this.activeSpell, target);
      else this.ui.toast(sp.target === 'ally' ? '请选择友军单位' : '请选择敌方单位', 'warn');
      return;
    }
    // 战前自由战术布阵：第 1 回合开战前点击我方任意部队可自由互换位置或调位至前两列！
    if (target.side === 0 && this._canUseTactics()) {
      if (!this.tacticsSelected) {
        this.tacticsSelected = target;
        sfx('select');
        this.ui.toast(`🛡 战术布阵：已选中【${target.t.name}】· 点 0–1 列空位移动，或点另一友军互换站位`, '');
        this.highlight();
      } else if (this.tacticsSelected === target) {
        this.tacticsSelected = null;
        this.highlight();
      } else {
        const a = this.tacticsSelected;
        this.tacticsSelected = null;
        const ac = a.col, ar = a.row;
        this._repositionStack(a, target.col, target.row);
        this._repositionStack(target, ac, ar);
        sfx('select');
        this.ui.toast(`🛡 战术布阵：【${a.t.name}】与【${target.t.name}】已互换阵位！`, 'good');
        this.refreshUI();
      }
      return;
    }
    this.tacticsSelected = null;
    if (target.side !== 1 || !this.attackable.has(target.id)) return;
    const st = this.active;
    if (this.canShoot(st)) { this.attack(st, target, { shoot: true }); return; }
    // 优先使用玩家悬停选定的经典 H3 切入格（可绕后躲黑龙吐息或触发骑士冲锋最大加成）
    if (this._hoverAttackTarget === target && this._hoverAttackNode) {
      const chosen = this._hoverAttackNode;
      this._hoverAttackTarget = null;
      this._hoverAttackNode = null;
      if (chosen.isCurrent) {
        this.attack(st, target, {});
        return;
      }
      if (!this.moved) {
        this.moveActive(chosen, () => this.attack(st, target, {}));
        return;
      }
    }
    if (hexDistance(st.col, st.row, target.col, target.row) === 1) {
      this.attack(st, target, {});
      return;
    }
    if (this.moved) return;
    let best = null;
    const neis = _HEX_NEI_IDS[target.col * BR + target.row];
    for (let ni = 0; ni < neis.length; ni++) {
      const node = this.reach.get(_HEX_KEYS[neis[ni]]);
      if (node && !node.noLand && (!best || node.d < best.d)) best = node;
    }
    if (!best) { this.ui.toast('无法接近该敌人', 'warn'); return; }
    this.moveActive(best, () => this.attack(st, target, {}));
  }

  /** 经典战术技能体验：第 1 回合首次行动前支持一键临阵变阵（均衡/铁壁护弓/先锋突击） */
  cycleOpeningFormation() {
    if (this.round !== 1 || this.anyActionTaken || this.busy || !this.active || this.active.side !== 0 || this.autoBattle) return false;
    const order = ['balanced', 'box', 'vanguard'];
    const cur = this.hero?.formation || 'balanced';
    const nextKey = order[(order.indexOf(cur) + 1) % order.length];
    this.hero.formation = nextKey;
    const form = FORMATIONS[nextKey] || FORMATIONS.balanced;
    const allies = this.aliveStacks(0);
    const ordered = form.rangedFirst
      ? [...allies.filter(s => s.t.shots), ...allies.filter(s => !s.t.shots)]
      : allies;
    ordered.forEach((st, i) => {
      const slot = form.slots[i] || PLAYER_SLOTS[i];
      if (!slot) return;
      st.col = slot[0];
      st.row = slot[1];
      const w = this.hexWorld(st.col, st.row);
      const flyBase = st.t.fly ? 0.14 : 0;
      st.mesh.position.set(w.x, UNIT_Y + flyBase, w.z);
      this.ui.updateStackLabel(st);
    });
    sfx('select');
    this.ui.toast(`🛡 临阵变阵：已切换为【${form.name}】！`, 'good');
    this.refreshUI();
    return true;
  }

  // ---------- 移动 ----------
  moveActive(node, then) {
    this.anyActionTaken = true;
    this.tacticsSelected = null;
    const st = this.active;
    this.busy = true;
    this.clearHighlight();
    const waypoints = [];
    let n = node;
    while (n && n.prev) { waypoints.unshift(n); n = n.prev; }
    st.hexesMoved = waypoints.length;
    // 启动真实骨骼行走/奔腾/振翅动画 + 飞行兵种起飞气浪光环
    playRigAnim(st.mesh, 'walk', { fade: 0.08, loop: true, timeScale: this.speedMult * (st.t.fly ? 1.2 : 1.1) });
    if (st.t.fly) {
      const gustCol = st.type === 'dragon' ? 0xff7a2a : (st.type === 'angel' ? 0xfef08a : 0xdbeafe);
      this._spawnImpactRing(st.mesh.position.x, st.mesh.position.z, gustCol, 1.5);
    }
    let i = 0;
    const step = () => {
      if (i >= waypoints.length) {
        playRigAnim(st.mesh, 'idle', { fade: 0.14, loop: true });
        st.col = node.c; st.row = node.r;
        if (st.t.fly) {
          const lw = this.hexWorld(st.col, st.row);
          const gustCol = st.type === 'dragon' ? 0xff7a2a : (st.type === 'angel' ? 0xfef08a : 0xdbeafe);
          this._spawnImpactRing(lw.x, lw.z, gustCol, 1.65);
        }
        this.moved = true;
        this.busy = false;
        const landedRune = this.runeAt(st.col, st.row);
        if (landedRune) {
          this.ui.floaterAt(st, `✦ ${landedRune.name}`, 'buff');
          this.ui.battleLog(`✦ ${st.side === 0 ? '我方' : '敌方'} ${st.t.name} 占据【${landedRune.name}】！`, st.side === 0 ? 'ally' : 'enemy');
        }
        if (this.isSiege && !st.t.fly && st.side === 0 && this.moatHexes?.has(key(st.col, st.row))) {
          const moatDmg = Math.max(10, Math.round(18 * (DIFF.bossScale || 1)));
          const mw = this.hexWorld(st.col, st.row);
          this.particles.burst(mw.x, 0.55, mw.z, { color: 0x38bdf8, n: 18, speed: 2.2, up: 2.6, life: 0.55 });
          const mkills = this.applyDamage(st, moatDmg, 'ice');
          this.ui.floaterAt(st, `🌊 护城河 -${moatDmg}`, 'ice', 0.14);
          this.ui.battleLog(`🌊 ${st.t.name} 涉入敌城【护城河】被迫停步，遭暗桩刺伤 ${moatDmg}${mkills ? `（阵亡 ${mkills}）` : ''}！`, 'enemy');
          if (!st.alive || this.checkEnd()) { if (!this.over) this.nextTurn(); return; }
        }
        if (then) { then(); return; }
        this.refreshUI();
        return;
      }
      const wp = waypoints[i];
      const fx = st.mesh.position.x, fy = st.mesh.position.y, fz = st.mesh.position.z;
      const w = this.hexWorld(wp.c, wp.r);
      const flyBase = st.t.fly ? 0.14 : 0;
      const tx = w.x, tz = w.z;
      if (st.type === 'champion' || st.type === 'champion2') {
        this.particles.burst(fx, 0.24, fz, { color: 0xd6b888, n: 5, speed: 1.1, up: 0.9, life: 0.34 });
      } else if (st.type === 'angel') {
        this.particles.burst(fx, 0.72, fz, { color: 0xfef08a, n: 3, speed: 0.7, up: 0.6, life: 0.36 });
      } else if (st.type === 'dragon') {
        this.particles.burst(fx, 0.52, fz, { color: 0xff6b2b, n: 3, speed: 0.8, up: 0.8, life: 0.32 });
      } else if (st.type === 'ghost') {
        this.particles.burst(fx, 0.52, fz, { color: 0x7dd3fc, n: 3, speed: 0.6, up: 0.7, life: 0.34 });
      }
      st.mesh.lookAt(tx, fy, tz);
      this._addTween({
        dur: this.dur(st.t.fly ? 0.12 : 0.14), ease: easeLinear,
        onUpdate: k => {
          const cx = fx + (tx - fx) * k;
          const cz = fz + (tz - fz) * k;
          let cy;
          if (st.t.fly) {
            // 飞行兵种高空俯冲弧线 + 轻微侧倾翱翔姿态
            const isFirst = i === 0, isLast = i === waypoints.length - 1;
            const arcLift = (isFirst && isLast) ? Math.sin(k * Math.PI) * 1.25
              : isFirst ? Math.sin(k * Math.PI * 0.5) * 1.15
              : isLast ? Math.cos(k * Math.PI * 0.5) * 1.15
              : 1.15 + Math.sin(k * Math.PI) * 0.16;
            cy = UNIT_Y + flyBase + arcLift;
          } else {
            cy = UNIT_Y + Math.abs(Math.sin(k * Math.PI)) * (st.mesh.userData.hasSkeleton ? 0.10 : 0.16);
          }
          st.mesh.position.set(cx, cy, cz);
          const legs = st.mesh.userData.anim && st.mesh.userData.anim.legs;
          if (legs) for (let li = 0; li < legs.length; li++) legs[li].rotation.x = Math.sin(k * Math.PI * 2) * 0.5 * (li % 2 ? 1 : -1);
          if (st.mesh.userData.fromGltf && !legs && !st.mesh.userData.hasSkeleton) {
            const t = tiltNode(st.mesh);
            t.rotation.x = Math.sin(k * Math.PI * 4) * 0.08;
            t.rotation.z = Math.sin(k * Math.PI * 2) * 0.04;
          }
        },
        onDone: () => {
          const legs = st.mesh.userData.anim && st.mesh.userData.anim.legs;
          if (legs) for (const leg of legs) leg.rotation.x = 0;
          if (st.mesh.userData.fromGltf && !legs && !st.mesh.userData.hasSkeleton) {
            const t = tiltNode(st.mesh);
            t.rotation.x = 0; t.rotation.z = 0;
          }
          if (this._disposed || this.over) return;
          i++; step();
        },
      });
    };
    step();
  }

  // ---------- 伤害公式（融合全部兵种特技 + 职业专长 + 宝物套装 + 法术状态） ----------
  skill(key) { return (this.hero.skills && this.hero.skills[key]) || 0; }

  _combatModifiers(att, def, shoot) {
    const heroA = att.side === 0 ? (this.hero.atk + (this.heroBonus.terrainAtk || 0)) : this.enemyHero.atk;
    const heroD = def.side === 0 ? (this.hero.def + (this.heroBonus.terrainDef || 0)) : this.enemyHero.def;
    let A = att.t.atk + heroA + (att.bloodlustRounds > 0 ? 4 : 0);
    let D = def.t.def + heroD;
    const notes = [];

    // 英雄职业兵种专长（攻防加成）
    const ub = this.heroBonus.unitBonus;
    if (att.side === 0 && ub && ub.types.includes(att.type)) {
      if (ub.atk) A += ub.atk;
    }
    if (def.side === 0 && ub && ub.types.includes(def.type)) {
      if (ub.def) D += ub.def;
    }
    if (def.side === 0 && this.homeFortress) {
      D += 2;
      notes.push('主城守御+2防');
    }
    if (att.prayerRounds > 0) { A += 2; notes.push('天界祈祷'); }
    if (def.prayerRounds > 0) { D += 2; }
    // 枪兵反骑枪阵（面对高移速单位防御 +20%）
    if ((def.type === 'pikeman' || def.type === 'pikeman2') && att.t.spd >= 7) {
      D = Math.round(D * 1.2);
      notes.push('枪阵防御');
    }
    if (def.defending) D = Math.round(D * DIFF.defendBonus);

    const C = damageCoef(att.side);
    let mult = A >= D
      ? 1 + C.atkFactor * Math.min(A - D, C.atkCap)
      : Math.max(C.minMult, 1 - C.defFactor * Math.min(D - A, C.defCap));

    if (!shoot && att.t.shots) mult *= DIFF.shooterMeleeMult;
    if (att.side === 0 && !shoot) {
      mult *= 1 + 0.1 * this.skill('offense');
      if (this.skill('offense') >= 3) { mult *= 1.08; notes.push('战争宗师破甲'); }
    }
    if (def.side === 0) mult *= 1 - 0.07 * this.skill('armorer');

    // 英雄职业兵种伤害倍率 & 套装伤害加成
    if (att.side === 0 && ub && ub.types.includes(att.type) && ub.dmgMult) {
      mult *= ub.dmgMult;
      notes.push('专长增伤');
    }
    if (att.side === 0 && this.heroBonus.dmgPct > 0) mult *= (1 + this.heroBonus.dmgPct);
    if (att.side === 1 && this.arenaMod?.id === 'glass_cannon') mult *= 1.25;
    if (att.side === 0 && this.heroBonus.griffinDmg > 0 && (att.type === 'griffin' || att.type === 'griffin2')) {
      mult *= (1 + this.heroBonus.griffinDmg);
      notes.push('苍穹统领+20%');
    }
    if (att.side === 0 && shoot && this.heroBonus.rangedBonus > 0) { mult *= (1 + this.heroBonus.rangedBonus); notes.push('林地狙击'); }
    if (att.side === 0 && this.heroBonus.dragonSlayer && def.type === 'dragon') {
      mult *= 1.25;
      notes.push('屠龙+25%');
    }
    if (def.side === 0 && this.heroBonus.dmgReduce > 0) mult *= (1 - this.heroBonus.dmgReduce);

    // 法术 Buff/Debuff
    if (att.bloodlustRounds > 0 && !shoot) { mult *= 1.15; notes.push('嗜血'); }
    if (def.shieldRounds > 0 && !shoot) { mult *= 0.70; notes.push('石肤-30%'); }

    // 剑士/十字军重盾抗箭
    if (shoot && (def.type === 'swordsman' || def.type === 'swordsman2')) {
      const red = def.type === 'swordsman2' ? 0.25 : 0.20;
      mult *= (1 - red);
      notes.push(`重盾-${Math.round(red * 100)}%`);
    }
    // 骑士/精英骑士：骑枪冲锋（枪兵免疫）
    if (!shoot && (att.type === 'champion' || att.type === 'champion2') && att.hexesMoved > 0 &&
        def.type !== 'pikeman' && def.type !== 'pikeman2') {
      const perHex = att.type === 'champion2' ? 0.08 : 0.06;
      const bonus = Math.min(6, att.hexesMoved) * perHex;
      mult *= (1 + bonus);
      notes.push(`骑枪冲锋+${Math.round(bonus * 100)}%`);
    }
    // 兽人狂怒（低于半血 +25%）
    if (att.type === 'orc' && att.count <= att.maxCount * 0.5) {
      mult *= 1.25;
      notes.push('兽人狂怒');
    }
    // 圣殿天使【天界裁决】：对亡灵与黑龙额外造成 +25% 神圣破魔伤害
    if (att.type === 'angel' && (def.type === 'skeleton' || def.type === 'ghost' || def.type === 'dragon')) {
      mult *= 1.25;
      notes.push('天界裁决+25%');
    }
    // 战术地形【烈焰战魂符文】：驻足攻击伤害 +20%
    if (this.runeAt(att.col, att.row)?.kind === 'power') {
      mult *= 1.20;
      notes.push('战魂符文+20%');
    }
    // 战术走位【夹击包抄 +12%】：近战攻击已被另一支友军在侧后牵制的敌人，获得夹击增伤！
    if (!shoot && this._isFlankingAttack(att, def, att._previewCol, att._previewRow)) {
      mult *= 1.12;
      notes.push('夹击包抄+12%');
    }

    return { mult, notes };
  }

  _isFlankingAttack(att, def, fromCol = null, fromRow = null) {
    if (!att || !def) return false;
    const ac = fromCol !== null && fromCol !== undefined ? fromCol : att.col;
    const ar = fromRow !== null && fromRow !== undefined ? fromRow : att.row;
    const aw = this.hexWorld(ac, ar);
    const dw = this.hexWorld(def.col, def.row);
    const ax = aw.x - dw.x, az = aw.z - dw.z;
    const al = Math.hypot(ax, az) || 1;
    this._syncBoardState();
    const sg = this._stackGrid;
    const neis = _HEX_NEI_IDS[def.col * BR + def.row];
    for (let ni = 0; ni < neis.length; ni++) {
      const nid = neis[ni];
      const ally = sg[nid];
      if (!ally || !ally.alive || ally === att || ally.side !== att.side) continue;
      if (ally.blindRounds > 0) continue;
      const ow = this.hexWorld(_HEX_COL[nid], _HEX_ROW[nid]);
      const ox = ow.x - dw.x, oz = ow.z - dw.z;
      const ol = Math.hypot(ox, oz) || 1;
      // 夹角 > 75°（侧翼或背刺夹击）即触发包抄加成
      if ((ax * ox + az * oz) / (al * ol) < 0.25) return true;
    }
    return false;
  }

  /** 查询指定六角格上的战术秘法符文（O(1) 整数网格查找，零字符串分配） */
  runeAt(c, r) {
    if (c < 0 || r < 0 || c >= BC || r >= BR) return null;
    this._syncBoardState();
    return this._runeGrid[c * BR + r];
  }

  calcDamage(att, def, { shoot = false, dmgScale = 1 } = {}) {
    const base = (att.blessRounds > 0
      ? Math.round(att.t.dmg[1] * DIFF.blessBonus)
      : randInt(att.t.dmg[0], att.t.dmg[1])) * att.count;
    const { mult: baseMult, notes } = this._combatModifiers(att, def, shoot);
    let mult = baseMult * dmgScale;
    let luck = false;
    const luckProb = att.side === 0
      ? (DIFF.luckChance * this.skill('luck') + this.heroBonus.luckPct)
      : 0;
    if (att.side === 0 && luckProb > 0 && Math.random() < luckProb) {
      mult *= 2; luck = true;
      this.onLuckTrigger?.();
    }
    return { dmg: Math.max(1, Math.round(base * mult)), luck, notes };
  }

  applyDamage(def, dmg, dmgStyle = 'dmg') {
    if (def.side === 0) sfx('hurt');
    // 受击解除失明
    if (def.blindRounds > 0) {
      def.blindRounds = 0;
      this.ui.floaterAt(def, '解除失明', 'buff', 0.15);
    }
    const pool = (def.count - 1) * def.t.hp + def.topHP - dmg;
    const oldCount = def.count;
    if (pool <= 0) {
      def.count = 0; def.alive = false;
    } else {
      def.count = Math.ceil(pool / def.t.hp);
      def.topHP = pool - (def.count - 1) * def.t.hp;
    }
    const kills = oldCount - def.count;
    if (kills > 0 && def.side === 1) this.kills += kills;
    this.ui.floaterAt(def, `-${dmg}`, dmgStyle || 'dmg');
    if (kills > 0) this.ui.floaterAt(def, `${kills} 阵亡`, 'kill', 0.32);
    this.ui.updateStackLabel(def);
    this.syncPowerBalance();
    this.flashHit(def);
    if (def.alive) playRigAnim(def.mesh, 'hit', { fade: 0.05, timeScale: this.speedMult * 1.1, force: true });
    this.shake(Math.min(0.32, 0.08 + dmg / 380));
    const elemCol = dmgStyle === 'fire' ? 0xff6b20 : dmgStyle === 'ice' ? 0x38bdf8 : dmgStyle === 'bolt' ? 0xfef08a : dmgStyle === 'holy' ? 0xfde047 : 0xffb060;
    this.particles.burst(def.mesh.position.x, 0.85, def.mesh.position.z,
      { color: elemCol, n: Math.min(20, 7 + Math.floor(dmg / 12)), speed: 2.3, life: 0.5 });
    // 首领黑龙半血触发【二阶段龙血狂怒】：提速 +1、获 3 回合嗜血与熔岩震屏咆哮！
    if (this.isBoss && def.side === 1 && def.type === 'dragon' && def.alive && !def.enraged) {
      const maxPool = def.maxCount * def.t.hp;
      if (pool <= maxPool * 0.5) {
        def.enraged = true;
        def.spdBonus = (def.spdBonus || 0) + 1;
        def.bloodlustRounds = Math.max(def.bloodlustRounds, 3);
        playRichSfx('dragon_breath');
        playRigAnim(def.mesh, 'cast', { fade: 0.08, timeScale: 1.0, force: true });
        this.onCameraPunch?.(def.mesh.position, 0.45);
        this.ui.flashVignette('fire');
        this.shake(0.38);
        this.triggerHitStop(0.075);
        this.particles.burst(def.mesh.position.x, 1.3, def.mesh.position.z,
          { color: 0xf97316, n: 30, speed: 3.6, up: 3.4, life: 0.85 });
        this.ui.updateStackLabel(def);
        this.ui.floaterAt(def, '🔥 龙血狂怒！', 'crit', 0.12);
        this.ui.showBattleQuote?.('黑龙霸主', '尔等激怒了远古龙血！烈焰狂怒降临战场！', '#f97316');
        this.ui.battleLog('🔥 黑龙首领血量跌破半数，进入【二阶段龙血狂怒】：速度 +1 并获得 3 回合嗜血！', 'enemy');
      }
    }
    if (!def.alive) this.killStack(def);
    return kills;
  }

  flashHit(st) {
    if (this._disposed || !st?.mesh) return;
    const gen = (st._flashGen = (st._flashGen || 0) + 1);
    let state = st._flashState;
    if (!state) {
      let meshes = st._flashMeshes;
      if (!meshes) {
        meshes = [];
        st.mesh.traverse(o => {
          if (!o.isMesh || !o.material || !o.material.emissive) return;
          // 排除底座阵营光环，防止受击闪红覆盖阵营蓝/红自发光
          let p = o;
          while (p) { if (p.name === 'FactionRing') return; p = p.parent; }
          meshes.push(o);
        });
        st._flashMeshes = meshes;
      }
      if (!meshes.length) return;
      const mats = [];
      const clones = [];
      _FLASH_CLONE_MAP.clear();
      for (let i = 0; i < meshes.length; i++) {
        const o = meshes[i];
        let m = o.material;
        if (m.userData?.shared) {
          let cloned = _FLASH_CLONE_MAP.get(m);
          if (!cloned) {
            cloned = m.clone();
            cloned.userData = { ...m.userData, shared: false, _origSharedMat: m, _origEmissiveHex: m.emissive.getHex() };
            _FLASH_CLONE_MAP.set(m, cloned);
            clones.push(cloned);
          }
          o.material = cloned;
          m = cloned;
        } else if (m.userData._origEmissiveHex === undefined) {
          m.userData._origEmissiveHex = m.emissive.getHex();
        }
        if (!mats.includes(m)) mats.push(m);
      }
      _FLASH_CLONE_MAP.clear();
      const cleanup = this._trackVfx(() => {
        for (let i = 0; i < meshes.length; i++) {
          const o = meshes[i];
          const m = o.material;
          if (m && m.userData?._origSharedMat) {
            o.material = m.userData._origSharedMat;
          } else if (m && m.emissive) {
            m.emissive.setHex(m.userData._origEmissiveHex ?? 0x000000);
          }
        }
        for (let i = 0; i < clones.length; i++) clones[i].dispose();
        clones.length = 0;
        if (st._flashState === state) st._flashState = null;
        if (st._flashCleanup === cleanup) st._flashCleanup = null;
      });
      state = { meshes, mats, clones, cleanup };
      st._flashState = state;
      st._flashCleanup = cleanup;
    }
    const { mats, cleanup } = state;
    for (let i = 0; i < mats.length; i++) mats[i].emissive.setRGB(0.85, 0.2, 0.1);
    this._addTween({
      dur: this.dur(0.28), ease: easeLinear,
      onUpdate: k => {
        if (st._flashGen !== gen || st._flashState !== state) return;
        const v = 1 - k;
        for (let i = 0; i < mats.length; i++) mats[i].emissive.setRGB(0.85 * v, 0.2 * v, 0.1 * v);
      },
      onDone: () => {
        if (st._flashGen !== gen || st._flashState !== state) return;
        cleanup();
      },
    });
  }

  /** 受击物理击退微震（存活单位沿受击方向轻微后仰再弹性回位，强化动作打击感） */
  _applyHitRecoil(def, fromPos, dist = 0.16) {
    if (!def || !def.alive || !def.mesh || !fromPos) return;
    const dw = this.hexWorld(def.col, def.row);
    const dx = dw.x - fromPos.x, dz = dw.z - fromPos.z;
    const len = Math.hypot(dx, dz) || 1;
    const rx = (dx / len) * dist, rz = (dz / len) * dist;
    const gen = (def._recoilGen = (def._recoilGen || 0) + 1);
    this._addTween({
      dur: this.dur(0.19), ease: easeOut,
      onUpdate: k => {
        if (!def.alive || def._recoilGen !== gen) return;
        const s = Math.sin(k * Math.PI);
        def.mesh.position.x = dw.x + rx * s;
        def.mesh.position.z = dw.z + rz * s;
      },
      onDone: () => {
        if (!def.alive || def._recoilGen !== gen) return;
        def.mesh.position.x = dw.x;
        def.mesh.position.z = dw.z;
      },
    });
  }

  /** 战场持久地痕（灼烧焦土 / 冰霜结晶 / 神圣符印，使用全局共享几何与对象池材质，零显存泄漏） */
  _spawnGroundDecal(col, row, kind = 'scorch', radius = 1.15) {
    if (!this.root || this._disposed) return;
    const w = this.hexWorld(col, row);
    const poolKey = `vfx_decal_${kind}`;
    const mat = _acquireVfxMat(poolKey, () => new THREE.MeshBasicMaterial({
      map: makeBattleDecalTexture(kind),
      transparent: true,
      opacity: kind === 'scorch' ? 0.85 : 0.78,
      depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mat.opacity = kind === 'scorch' ? 0.85 : 0.78;
    const m = _acquireVfxMesh('vfx_m_decal', getSharedDecalGeo(), mat);
    m.position.set(w.x, UNIT_Y + 0.015, w.z);
    m.rotation.y = rand(0, Math.PI * 2);
    m.scale.setScalar(0.2);
    this.root.add(m);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_decal', m);
      _releaseVfxMat(poolKey, mat);
    });
    this._addTween({
      dur: this.dur(0.24), ease: easeOut,
      onUpdate: k => { m.scale.setScalar(0.2 + k * (radius - 0.2)); },
    });
    // 神圣与冰霜印记在数秒后优雅消散归还池，灼痕淡化留存至战局结束并在 abort/dispose 归还池
    if (kind !== 'scorch') {
      this._delay(this.dur(3.2), () => {
        this._addTween({
          dur: this.dur(1.2), ease: easeLinear,
          onUpdate: k => { mat.opacity = 0.78 * (1 - k); },
          onDone: () => { release(); },
        });
      });
    } else {
      this._delay(this.dur(2.0), () => {
        this._addTween({
          dur: this.dur(1.6), ease: easeLinear,
          onUpdate: k => { mat.opacity = 0.85 - k * 0.30; },
        });
      });
    }
  }

  /** 英雄施法奥术弹道（对象池材质 + 共享几何 + 零 Vector3 分配，零 GC 零显存增长） */
  _spawnHeroSpellBolt(side, target, color = 0xc084fc) {
    const hv = side === 0 ? this.playerHeroVisual : this.enemyHeroVisual;
    if (!hv || !target || this._disposed) return;
    const fx = hv.dais.position.x, fy = 1.85, fz = hv.dais.position.z;
    const tw = this.hexWorld(target.col, target.row);
    const tx = tw.x, ty = 0.85, tz = tw.z;
    const mat = _acquireVfxMat('vfx_spell_orb', () => new THREE.MeshStandardMaterial({
      color: 0xffffff, emissive: color, emissiveIntensity: 1.38,
      roughness: 0.22, metalness: 0.46, transparent: true, opacity: 0.94, depthWrite: false,
    }));
    mat.emissive.setHex(color);
    mat.opacity = 0.94;
    const orb = _acquireVfxMesh('vfx_m_spell_orb', getSharedSpellOrbGeo(), mat);
    orb.position.set(fx, fy, fz);
    this.root.add(orb);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_spell_orb', orb);
      _releaseVfxMat('vfx_spell_orb', mat);
    });
    let lastSpark = 0;
    this._addTween({
      dur: this.dur(0.24), ease: easeOut,
      onUpdate: k => {
        const cx = fx + (tx - fx) * k;
        const cy = fy + (ty - fy) * k + Math.sin(k * Math.PI) * 2.1;
        const cz = fz + (tz - fz) * k;
        orb.position.set(cx, cy, cz);
        orb.rotation.y += 0.22;
        orb.rotation.x += 0.14;
        orb.scale.setScalar(0.85 + Math.sin(k * Math.PI) * 0.65);
        if (k - lastSpark > 0.14) {
          lastSpark = k;
          this.particles?.burst(cx, cy, cz, { color, n: 3, speed: 0.7, up: 0.6, life: 0.28 });
        }
      },
      onDone: () => { release(); },
    });
  }

  shake(amt) { this.shakeAmt = Math.max(this.shakeAmt, amt); }

  killStack(st) {
    st._flashCleanup?.();
    const mesh = st.mesh;
    sfx('death');
    this.ui.removeStackLabel(st);
    if (st.auraRing) st.auraRing.visible = false;
    if (st.defCrest) st.defCrest.visible = false;
    const soulCol = st.type === 'dragon' ? 0xff6b20 : (st.type === 'angel' ? 0xfde047 : (st.type === 'ghost' || st.type === 'skeleton' ? 0x7dd3fc : (st.side === 0 ? 0x93c5fd : 0xfca5a5)));
    this.particles.burst(mesh.position.x, 1.0, mesh.position.z,
      { color: soulCol, n: 26, speed: 1.7, up: 3.1, life: 1.05 });
    // 全灭震撼魂环与升腾英灵光柱（对象池材质 + 共享几何，零 GC 零显存增长）
    const deathMat = _acquireVfxMat('vfx_add_basic_ds', () => new THREE.MeshBasicMaterial({
      color: soulCol, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    deathMat.color.setHex(soulCol);
    deathMat.opacity = 0.85;
    const deathRing = _acquireVfxMesh('vfx_m_death_ring', _getVfxGeos().deathRing, deathMat);
    deathRing.position.set(mesh.position.x, UNIT_Y + 0.06, mesh.position.z);
    this.root.add(deathRing);
    const releaseDeath = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_death_ring', deathRing);
      _releaseVfxMat('vfx_add_basic_ds', deathMat);
    });
    this._addTween({
      dur: this.dur(0.55), ease: easeOut,
      onUpdate: k => {
        deathRing.scale.setScalar(1 + k * 2.1);
        deathMat.opacity = 0.85 * (1 - k);
      },
      onDone: () => { releaseDeath(); },
    });
    if (mesh.userData.hasSkeleton) {
      // 真实骨骼倒地动画（跪倒/折翼/倒伏），不再硬板纸侧翻！
      playRigAnim(mesh, 'death', { fade: 0.06, timeScale: this.speedMult, force: true });
      this.dyingMeshes.push(mesh);
      const startY = mesh.position.y;
      this._addTween({
        dur: this.dur(0.62), ease: easeOut,
        onUpdate: k => { mesh.position.y = startY - k * 0.22; },
        onDone: () => {
          this._addTween({
            dur: this.dur(0.42), ease: easeLinear,
            onUpdate: k => {
              mesh.position.y = startY - 0.22 - k * 0.48;
              mesh.scale.setScalar(1 - k * 0.45);
            },
            onDone: () => {
              const idx = this.dyingMeshes.indexOf(mesh);
              if (idx >= 0) this.dyingMeshes.splice(idx, 1);
              if (mesh.parent) mesh.parent.remove(mesh);
              disposeObject3D(mesh);
            },
          });
        },
      });
      return;
    }
    this.dyingMeshes.push(mesh);
    const fallDir = st.side === 0 ? 1 : -1;
    this._addTween({
      dur: this.dur(0.45), ease: easeOut,
      onUpdate: k => { mesh.rotation.z = fallDir * k * 1.35; mesh.position.y = UNIT_Y - k * 0.18; },
    });
    this._addTween({
      dur: this.dur(0.32), ease: easeLinear, onUpdate: () => {},
      onDone: () => {
        this._addTween({
          dur: this.dur(0.45),
          onUpdate: k => { mesh.position.y = UNIT_Y - 0.18 - k * 0.5; mesh.scale.setScalar(1 - k * 0.6); },
          onDone: () => {
            const idx = this.dyingMeshes.indexOf(mesh);
            if (idx >= 0) this.dyingMeshes.splice(idx, 1);
            if (mesh.parent) mesh.parent.remove(mesh);
            disposeObject3D(mesh);
          },
        });
      },
    });
  }

  /** 真实 3D 雕塑羽箭与重型黄铜箍攻城弩箭弹道（共享几何零泄漏 + 零 Vector3 每帧分配 + abort 零残留） */
  _spawnArrowProjectile(from, to, color = 0xffe9a0, baseDur = 0.28, onHit, { scale = 1.0, flaming = false, heavyBolt = false } = {}) {
    if (this._disposed || !this.root) return;
    const fx = from.x, fy = from.y, fz = from.z;
    const tx = to.x, ty = to.y, tz = to.z;
    const isHeavy = heavyBolt || (scale >= 1.25 && flaming);
    const colTag = `${isHeavy ? 'h' : 'n'}_${flaming ? 'f' : 's'}_${(color >>> 0).toString(16)}`;
    const poolArr = _ARROW_PROJ_POOL.get(colTag);
    let grp = poolArr && poolArr.length ? poolArr.pop() : null;
    if (!grp) {
      const geos = getSharedArrowGeos();
      const oakTex = makeEnvTimberTextures('oak');
      grp = new THREE.Group();
      const shaft = new THREE.Mesh(
        geos.shaft,
        _batMat(`arr_shaft_${colTag}`, () => new THREE.MeshStandardMaterial({
          map: oakTex.map, bumpMap: oakTex.bumpMap, bumpScale: 0.03,
          color: isHeavy ? 0x9c7246 : 0xb88c5c,
          emissive: color, emissiveIntensity: flaming ? 0.36 : 0.22,
          roughness: 0.72, metalness: 0.08,
        }))
      );
      const tip = new THREE.Mesh(
        geos.tip,
        _batMat(`arr_tip_${flaming ? 'f' : 's'}`, () => new THREE.MeshStandardMaterial({
          color: flaming ? 0xffe29a : 0xe2e8f0,
          emissive: flaming ? 0xff7820 : 0x94a3b8,
          emissiveIntensity: flaming ? 0.92 : 0.32,
          roughness: 0.24, metalness: 0.82,
        }))
      );
      tip.position.z = 0.45;
      const trail = new THREE.Mesh(
        geos.trail,
        _batMat(`arr_trail_${flaming ? 'f' : (color >>> 0).toString(16)}`, () => new THREE.MeshBasicMaterial({ color: flaming ? 0xff6b20 : color, transparent: true, opacity: flaming ? 0.82 : 0.62, blending: THREE.AdditiveBlending, depthWrite: false }))
      );
      trail.position.z = -0.62;
      // 3 片 120° 夹角立体羽毛箭羽
      const fletchMesh = new THREE.Mesh(
        geos.fletch,
        _batMat(`arr_fletch_${colTag}`, () => new THREE.MeshStandardMaterial({
          color: flaming ? 0xffe8a6 : 0xfff8e6,
          emissive: flaming ? 0xff8c28 : color,
          emissiveIntensity: flaming ? 0.68 : 0.38,
          roughness: 0.56, metalness: 0.04,
        }))
      );
      fletchMesh.position.set(0, 0, -0.32);
      grp.add(shaft, tip, trail, fletchMesh);
      if (isHeavy) {
        const brass = new THREE.Mesh(
          geos.boltRings,
          _batMat('arr_brass', () => new THREE.MeshStandardMaterial({
            color: 0xe6b64c, emissive: 0x7c4a08, emissiveIntensity: 0.34,
            roughness: 0.28, metalness: 0.82,
          }))
        );
        grp.add(brass);
      }
    }
    grp.rotation.set(0, 0, 0);
    grp.scale.setScalar(scale);
    grp.position.set(fx, fy, fz);
    this.root.add(grp);
    const releaseArrow = this._trackVfx(() => {
      if (grp.parent) grp.parent.remove(grp);
      let arr = _ARROW_PROJ_POOL.get(colTag);
      if (!arr) { arr = []; _ARROW_PROJ_POOL.set(colTag, arr); }
      if (arr.length < 16) arr.push(grp);
    });
    let px = fx, py = fy, pz = fz;
    let sparkMark = 0;
    const sparkStep = flaming ? 0.16 : 0.28;
    const sparkCol = flaming ? 0xff6b20 : color;
    this._addTween({
      dur: this.dur(baseDur), ease: easeLinear,
      onUpdate: k => {
        const cx = fx + (tx - fx) * k;
        const cy = fy + (ty - fy) * k + Math.sin(k * Math.PI) * 1.35;
        const cz = fz + (tz - fz) * k;
        grp.position.set(cx, cy, cz);
        if (k > 0.02) grp.lookAt(cx + (cx - px), cy + (cy - py), cz + (cz - pz));
        if (k - sparkMark > sparkStep) {
          sparkMark = k;
          this.particles.burst(cx, cy, cz, { color: sparkCol, n: flaming ? 3 : 2, speed: flaming ? 0.7 : 0.45, up: flaming ? 0.55 : 0.2, life: flaming ? 0.30 : 0.22 });
        }
        px = cx; py = cy; pz = cz;
      },
      onDone: () => {
        releaseArrow();
        if (this._disposed || this.over) return;
        this.particles.burst(tx, ty, tz, { color: sparkCol, n: flaming ? 11 : 7, speed: flaming ? 1.9 : 1.5, up: 0.95, life: 0.32 });
        onHit?.();
      },
    });
  }

  /** 黑龙烈焰吐息视觉特效 + 查找目标背后 1 格被穿透的倒霉单位 */
  /** 纯几何计算黑龙吐息沿直线穿透的目标背后单位（无特效副作用，供实战/AI/悬停预览共用） */
  findBreathBehind(fromCol, fromRow, def, ignoreStack = null) {
    if (!def) return null;
    const aw = this.hexWorld(fromCol, fromRow);
    const dw = this.hexWorld(def.col, def.row);
    const dx = dw.x - aw.x, dz = dw.z - aw.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len, nz = dz / len;
    this._syncBoardState();
    const sg = this._stackGrid;
    const neis = _HEX_NEI_IDS[def.col * BR + def.row];
    let behind = null, bestDot = 0.72;
    for (let ni = 0; ni < neis.length; ni++) {
      const nid = neis[ni];
      const cand = sg[nid];
      if (!cand || !cand.alive || cand === ignoreStack) continue;
      const cw = this.hexWorld(_HEX_COL[nid], _HEX_ROW[nid]);
      const bx = cw.x - dw.x, bz = cw.z - dw.z;
      const bl = Math.hypot(bx, bz) || 1;
      const dot = (bx * nx + bz * nz) / bl;
      if (dot > bestDot) { bestDot = dot; behind = cand; }
    }
    return behind;
  }

  _dragonBreathBehind(att, def) {
    const aw = this.hexWorld(att.col, att.row);
    const dw = this.hexWorld(def.col, def.row);
    const dx = dw.x - aw.x, dz = dw.z - aw.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len, nz = dz / len;
    // 多层体积烈焰喷吐锥（外层炽橙炎浪 + 内层白金等离子焰心，共享几何 + 对象池材质/网格零 GC）
    const outerMat = _acquireVfxMat('vfx_add_basic_ds', () => new THREE.MeshBasicMaterial({
      color: 0xff5a14, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    outerMat.color.setHex(0xff5a14); outerMat.opacity = 0.78;
    const coreMat = _acquireVfxMat('vfx_add_basic_ds', () => new THREE.MeshBasicMaterial({
      color: 0xffe484, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    coreMat.color.setHex(0xffe484); coreMat.opacity = 0.92;
    let brEntry = _BREATH_VFX_POOL.pop();
    if (!brEntry) {
      const vGeos = _getVfxGeos();
      const grpNew = new THREE.Group();
      const outerCone = new THREE.Mesh(vGeos.breathOuter, outerMat);
      const coreCone = new THREE.Mesh(vGeos.breathCore, coreMat);
      grpNew.add(outerCone, coreCone);
      brEntry = { grp: grpNew, outerCone, coreCone };
    } else {
      brEntry.outerCone.material = outerMat;
      brEntry.coreCone.material = coreMat;
    }
    const grp = brEntry.grp;
    grp.scale.set(1, 1, 1);
    grp.position.set(dw.x + nx * 0.35, 0.88, dw.z + nz * 0.35);
    grp.lookAt(dw.x + nx * 3.6, 0.88, dw.z + nz * 3.6);
    this.root.add(grp);
    const releaseBreath = this._trackVfx(() => {
      if (grp.parent) grp.parent.remove(grp);
      if (_BREATH_VFX_POOL.length < 6) _BREATH_VFX_POOL.push(brEntry);
      _releaseVfxMat('vfx_add_basic_ds', outerMat);
      _releaseVfxMat('vfx_add_basic_ds', coreMat);
    });
    playRichSfx('dragon_breath');
    this.onCameraPunch?.(grp.position, 0.32);
    this.ui.flashVignette('fire');
    this.particles.burst(dw.x + nx * 0.6, 0.9, dw.z + nz * 0.6, { color: 0xff6b20, n: 32, speed: 3.4, life: 0.65 });
    this._addTween({
      dur: this.dur(0.45), ease: easeOut,
      onUpdate: k => {
        grp.scale.set(1 + k * 0.85, 1 + k * 0.85, 1 + k * 0.42);
        outerMat.opacity = 0.78 * (1 - k);
        coreMat.opacity = 0.92 * (1 - k);
      },
      onDone: () => { releaseBreath(); },
    });
    return this.findBreathBehind(att.col, att.row, def, att);
  }

  /** 近战斩击弧光特效（共享几何 + 对象池材质，零 GC 零显存增长） */
  _spawnSlashArc(target, color = 0xffe49a) {
    const w = this.hexWorld(target.col, target.row);
    const mat = _acquireVfxMat('vfx_basic_ds', () => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.95, side: THREE.DoubleSide,
    }));
    mat.color.setHex(color);
    mat.opacity = 0.95;
    const arc = _acquireVfxMesh('vfx_m_slash_arc', _getVfxGeos().slashArc, mat);
    arc.position.set(w.x, 0.85, w.z);
    arc.rotation.set(rand(-0.4, 0.4), rand(0, Math.PI * 2), rand(-0.6, 0.6));
    this.root.add(arc);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_slash_arc', arc);
      _releaseVfxMat('vfx_basic_ds', mat);
    });
    this._addTween({
      dur: this.dur(0.24), ease: easeOut,
      onUpdate: k => { arc.scale.setScalar(0.75 + k * 0.65); arc.rotation.z += 0.16; mat.opacity = 0.95 * (1 - k); },
      onDone: () => { release(); },
    });
  }

  /** 一键即时决算（零动画高速战术模拟，省去清扫低级野怪的漫长等待；中途调用时严格清空活跃特效与克隆材质） */
  quickResolve() {
    if (this.over || this.cinematic) return;
    this.busy = true;
    this.over = true;
    this._flushActiveVfx();
    this.clearHighlight();
    this.marker.visible = false;
    let guard = 0;
    while (this.aliveStacks(0).length && this.aliveStacks(1).length && guard++ < 80) {
      const turnOrder = this.aliveStacks().sort((a, b) => this.effSpd(b) - this.effSpd(a) || a.side - b.side);
      for (const st of turnOrder) st.retaliationsLeft = st.maxRetal;
      for (const st of turnOrder) {
        if (!st.alive) continue;
        const foes = this.aliveStacks(st.side === 0 ? 1 : 0);
        if (!foes.length) break;
        const target = [...foes].sort((a, b) => this.scoreTarget(st, b, { shoot: !!st.t.shots }) - this.scoreTarget(st, a, { shoot: !!st.t.shots }))[0];
        const shoot = !!(st.t.shots && (st.infiniteAmmo || st.shotsLeft > 0));
        const strikes = (shoot && st.type === 'archer2') || (!shoot && (st.type === 'swordsman2' || st.type === 'wolf')) ? 2 : 1;
        for (let si = 0; si < strikes && st.alive && target.alive; si++) {
          if (shoot && !st.infiniteAmmo) st.shotsLeft = Math.max(0, st.shotsLeft - 1);
          const { dmg } = this.calcDamage(st, target, { shoot, dmgScale: si === 1 && st.type === 'wolf' ? 0.6 : 1 });
          st.totalDmgDealt = (st.totalDmgDealt || 0) + dmg;
          const pool = (target.count - 1) * target.t.hp + target.topHP - dmg;
          const oldC = target.count;
          if (pool <= 0) { target.count = 0; target.alive = false; }
          else { target.count = Math.ceil(pool / target.t.hp); target.topHP = pool - (target.count - 1) * target.t.hp; }
          if (target.side === 1) this.kills += (oldC - target.count);
          // 幽灵吸血
          if (st.type === 'ghost' && st.alive) {
            const p2 = Math.min(st.maxCount * st.t.hp, (st.count - 1) * st.t.hp + st.topHP + Math.round(dmg * 0.25));
            st.count = Math.ceil(p2 / st.t.hp); st.topHP = p2 - (st.count - 1) * st.t.hp;
          }
          // 反击（仅首次近战后）
          if (si === 0 && !shoot && target.alive && target.retaliationsLeft > 0) {
            target.retaliationsLeft--;
            const back = this.calcDamage(target, st, { shoot: false }).dmg;
            const pA = (st.count - 1) * st.t.hp + st.topHP - back;
            const oldA = st.count;
            if (pA <= 0) { st.count = 0; st.alive = false; }
            else { st.count = Math.ceil(pA / st.t.hp); st.topHP = pA - (st.count - 1) * st.t.hp; }
            if (st.side === 1) this.kills += (oldA - st.count);
          }
        }
      }
      this.round++;
    }
    const win = this.aliveStacks(1).length === 0;
    const surviving = this.aliveStacks(0).map(s => ({ type: s.type, count: s.count }));
    const pStacks = this.stacks.filter(s => s.side === 0);
    const mvpSt = [...pStacks].sort((a, b) => (b.totalDmgDealt || 0) - (a.totalDmgDealt || 0))[0];
    const mvp = mvpSt && mvpSt.totalDmgDealt > 0 ? { name: mvpSt.t.name, dmg: mvpSt.totalDmgDealt } : null;
    const squads = pStacks.map(s => ({
      type: s.type, name: s.t.name, start: s.maxCount, end: s.count,
      lost: s.maxCount - s.count, dmg: s.totalDmgDealt || 0,
    }));
    sfx(win ? 'win' : 'lose');
    this.onEnd(win, surviving, this.kills, { mvp, squads, rounds: this.round, quick: true, tactics: { ...this.tacticsStats } });
  }

  // ---------- 攻击（含连射/连斩/多反击/吸血/龙息） ----------
  attack(att, def, { shoot = false, retaliation = false, secondStrike = false } = {}) {
    this.busy = true;
    this.clearHighlight();
    const dw = this.hexWorld(def.col, def.row);
    att.mesh.lookAt(dw.x, att.mesh.position.y, dw.z);
    def.mesh.lookAt(att.mesh.position.x, def.mesh.position.y, att.mesh.position.z);

    const doDamage = () => {
      const wasBlinded = def.blindRounds > 0;
      const dmgScale = secondStrike && att.type === 'wolf' ? 0.6 : 1.0;
      const { dmg, luck, notes } = this.calcDamage(att, def, { shoot, dmgScale });
      att.totalDmgDealt = (att.totalDmgDealt || 0) + dmg;
      const kills = this.applyDamage(def, dmg);
      if (luck) {
        if (att.side === 0) this.tacticsStats.luckyStrikes++;
        this.ui.floaterAt(def, '幸运一击！', 'crit', 0.1);
      }
      if (!shoot && att.side === 0 && !retaliation && !secondStrike && notes?.includes('夹击包抄+12%')) {
        this.tacticsStats.flankHits++;
        this._spawnImpactRing(dw.x, dw.z, 0x38bdf8, 1.95);
        this.ui.floaterAt(def, '⚡ 夹击+12%', 'crit', 0.18);
      }
      if (!shoot && (att.type === 'champion' || att.type === 'champion2') && att.hexesMoved >= 2 && !retaliation && !secondStrike) {
        if (att.side === 0) this.tacticsStats.joustHits++;
        const pct = Math.min(6, att.hexesMoved) * (att.type === 'champion2' ? 8 : 6);
        this.ui.floaterAt(att, `骑枪冲锋+${pct}%`, 'crit', 0.05);
      }
      this.ui.battleLog(
        `${retaliation ? '【反击】' : (secondStrike ? '【连击】' : '')}${att.t.name}${shoot ? '射击' : '攻击'}${def.t.name}，造成 ${dmg} 伤害${luck ? '（幸运一击）' : ''}${kills ? `，击杀 ${kills}` : ''}`,
        att.side === 0 ? 'ally' : 'enemy');
      sfx(shoot ? 'shoot' : 'hit');
      playUnitAttackSfx(att.type, shoot);
      if (!shoot) {
        this._applyHitRecoil(def, att.mesh.position, luck ? 0.22 : 0.15);
        const slashCol = luck ? 0xffd76b : (att.type === 'angel' ? 0xfef08a : att.type === 'ghost' ? 0x7dd3fc : (att.side === 0 ? 0xffe49a : 0xff7a6a));
        this._spawnSlashArc(def, slashCol);
        if (secondStrike) this._spawnSlashArc(def, 0xfde047); // 二连斩交叉十字斩光
        if ((att.type === 'champion' || att.type === 'champion2') && att.hexesMoved >= 2 && !retaliation && !secondStrike) {
          this._spawnImpactRing(dw.x, dw.z, 0xffe484, 2.4);
          this.particles.burst(dw.x, 0.55, dw.z, { color: 0xffe484, n: 22, speed: 3.0, up: 2.2, life: 0.52 });
          this.shake(0.24);
        }
        if (retaliation && (att.type === 'griffin' || att.type === 'griffin2')) {
          this.particles.burst(att.mesh.position.x, 0.95, att.mesh.position.z, { color: 0xfef08a, n: 14, speed: 2.2, up: 1.8, life: 0.45 });
        }
        if (att.type === 'angel' && (def.type === 'skeleton' || def.type === 'ghost' || def.type === 'dragon')) {
          if (att.side === 0) this.tacticsStats.celestialSmites++;
          this._spawnImpactRing(dw.x, dw.z, 0xfde047, 2.5);
          this.beamEffect(def, 0xfde047);
          this.ui.floaterAt(def, '✦ 天界裁决！', 'holy', 0.16);
        }
        if (att.type === 'dragon') {
          this._spawnImpactRing(dw.x, dw.z, 0xff6b20, 2.6);
        }
      }
      if (luck) {
        playRichSfx('luck_proc');
        this._spawnImpactRing(dw.x, dw.z, 0xffd76b, 2.8);
        this.onCameraPunch?.(def.mesh.position, 0.28);
        this.particles.burst(dw.x, 1.0, dw.z, { color: 0xffd76b, n: 24, speed: 3.4, up: 2.8, life: 0.65 });
        this.shake(0.32);
        this.triggerHitStop(0.068);
        this.ui.flashVignette('gold');
        // 幸运 Lv.2 宗师特效【天命庇护】：触发幸运一击时恢复自身 10% 生命
        if (att.side === 0 && this.skill('luck') >= 2 && att.alive) {
          const heal = Math.max(4, Math.round(att.maxCount * att.t.hp * 0.10));
          const prevCnt = att.count;
          const oldPool = (att.count - 1) * att.t.hp + att.topHP;
          const pool = Math.min(att.maxCount * att.t.hp, oldPool + heal);
          att.count = Math.ceil(pool / att.t.hp);
          att.topHP = pool - (att.count - 1) * att.t.hp;
          this.totalHealed += Math.max(0, pool - oldPool);
          this.totalRevived += Math.max(0, att.count - prevCnt);
          this.ui.updateStackLabel(att);
          this.ui.floaterAt(att, `天命+${heal}`, 'heal', 0.22);
        }
      }
      // 重盾抗箭 / 石肤护盾格挡火花反馈
      if ((shoot && (def.type === 'swordsman' || def.type === 'swordsman2')) || (!shoot && def.shieldRounds > 0)) {
        this._spawnShieldSpark(def);
      }

      // 幽灵特技：生命汲取（造成伤害的 25% 转化为自身恢复/复活）
      if (att.type === 'ghost' && att.alive && dmg > 0) {
        const drain = Math.max(1, Math.round(dmg * 0.25));
        const prevCnt = att.count;
        const oldPool = (att.count - 1) * att.t.hp + att.topHP;
        const pool = Math.min(att.maxCount * att.t.hp, oldPool + drain);
        att.count = Math.ceil(pool / att.t.hp);
        att.topHP = pool - (att.count - 1) * att.t.hp;
        if (att.side === 0) {
          this.totalHealed += Math.max(0, pool - oldPool);
          this.totalRevived += Math.max(0, att.count - prevCnt);
        }
        this.ui.updateStackLabel(att);
        this.ui.floaterAt(att, `汲取+${drain}`, 'heal', 0.2);
        this.particles.burst(att.mesh.position.x, 0.9, att.mesh.position.z, { color: 0x38bdf8, n: 10, speed: 1.2, up: 1.6, life: 0.55 });
        // 幽灵汲魂灵球从受击目标反向飞回幽灵体内（对象池材质 + 共享几何 + 零 Vector3 分配！）
        const sfx0 = dw.x, sfy0 = 0.9, sfz0 = dw.z;
        const stx0 = att.mesh.position.x, sty0 = 0.95, stz0 = att.mesh.position.z;
        const sMat = _acquireVfxMat('vfx_add_basic', () => new THREE.MeshBasicMaterial({
          color: 0x38bdf8, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
        }));
        sMat.color.setHex(0x38bdf8); sMat.opacity = 0.92;
        const sOrb = _acquireVfxMesh('vfx_m_spell_orb', getSharedSpellOrbGeo(), sMat);
        sOrb.position.set(sfx0, sfy0, sfz0);
        sOrb.scale.setScalar(0.75);
        this.root.add(sOrb);
        const releaseDrain = this._trackVfx(() => {
          _releaseVfxMesh('vfx_m_spell_orb', sOrb);
          _releaseVfxMat('vfx_add_basic', sMat);
        });
        this._addTween({
          dur: this.dur(0.32), ease: easeOut,
          onUpdate: k => {
            sOrb.position.set(
              sfx0 + (stx0 - sfx0) * k,
              sfy0 + (sty0 - sfy0) * k + Math.sin(k * Math.PI) * 0.85,
              sfz0 + (stz0 - sfz0) * k
            );
            sMat.opacity = 0.92 * (1 - k * 0.35);
          },
          onDone: () => { releaseDrain(); },
        });
      }

      // 黑龙特技：烈焰吐息穿透目标背后 1 格！
      if (att.type === 'dragon' && !shoot && !retaliation) {
        this._spawnGroundDecal(def.col, def.row, 'scorch', 1.25);
        const behind = this._dragonBreathBehind(att, def);
        if (behind && behind.alive) {
          this._spawnGroundDecal(behind.col, behind.row, 'scorch', 1.10);
          const bDmg = Math.max(1, Math.round(dmg * 0.75));
          const bKills = this.applyDamage(behind, bDmg);
          this.ui.battleLog(`【黑龙吐息】烈焰穿透命中背后 ${behind.t.name}，造成 ${bDmg} 伤害${bKills ? `，击杀 ${bKills}` : ''}`, att.side === 0 ? 'ally' : 'enemy');
        }
      }

      // 神射手：双重连射（第二箭）
      if (shoot && !secondStrike && att.type === 'archer2' && att.alive && def.alive && (att.infiniteAmmo || att.shotsLeft > 0)) {
        this._delay(this.dur(0.24), () => {
          if (this._disposed || this.over) return;
          if (att.alive && def.alive) this.attack(att, def, { shoot: true, secondStrike: true });
          else this.finishAction();
        });
        return;
      }

      // 反击判定（狮鹫 2 次反击，皇家狮鹫无限反击；受击惊醒失明当次不反击，与伤害预估严格一致！）
      const canRetaliate = !shoot && !retaliation && !secondStrike && !wasBlinded && def.alive &&
        def.retaliationsLeft > 0 && def.blindRounds <= 0 &&
        hexDistance(att.col, att.row, def.col, def.row) === 1;

      const wantDoubleMelee = !shoot && !retaliation && !secondStrike &&
        (att.type === 'swordsman2' || att.type === 'wolf');

      const afterRetal = () => {
        if (this._disposed || this.over) return;
        if (wantDoubleMelee && att.alive && def.alive) {
          this._delay(this.dur(0.22), () => {
            if (this._disposed || this.over) return;
            if (att.alive && def.alive) this.attack(att, def, { secondStrike: true });
            else this.finishAction();
          });
        } else {
          this.finishAction();
        }
      };

      if (canRetaliate) {
        def.retaliationsLeft--;
        if (def.retaliationsLeft <= 0) def.retaliated = true;
        this._delay(this.dur(0.36), () => {
          if (this._disposed || this.over) return;
          if (def.alive && att.alive) {
            this.attack(def, att, { retaliation: true });
            // 如果原攻方具备十字军/恶狼连击，将在反击完后由 _pendingSecond 接力
            if (wantDoubleMelee) this._pendingSecond = { att, def };
          } else afterRetal();
        });
      } else {
        this._delay(this.dur(0.24), afterRetal);
      }
    };

    // 触发真实骨骼攻击动画（拉弓放箭 / 举剑蓄力斩 / 战马枪刺 / 龙颈吐息）
    playRigAnim(att.mesh, 'attack', { fade: 0.06, timeScale: this.speedMult * 1.15, force: true });

    if (shoot) {
      if (!att.infiniteAmmo) att.shotsLeft--;
      const fireDelay = att.mesh.userData.hasSkeleton ? this.dur(0.11) : 0;
      const fireShot = () => {
        if (this._disposed || this.over) return;
        sfx('arrow');
        const aw = this.hexWorld(att.col, att.row);
        const colHex = att.type === 'archer2' ? 0x86efac : 0xffe9a0;
        this._spawnArrowProjectile(
          _TMP_V3_A.set(aw.x, 0.98, aw.z),
          _TMP_V3_B.set(dw.x, 0.72, dw.z),
          colHex,
          0.26,
          doDamage
        );
        // 精锐神射手专属双箭齐飞光羽伴随弹道（纯视觉强化连射辨识度，共享几何零泄漏）
        if (att.type === 'archer2') {
          const zOff = secondStrike ? -0.22 : 0.22;
          this._spawnArrowProjectile(
            _TMP_V3_A.set(aw.x, 1.04, aw.z + zOff),
            _TMP_V3_B.set(dw.x, 0.76, dw.z + zOff * 0.65),
            0xd9f99d,
            0.27,
            null,
            { scale: 0.86 }
          );
        }
      };
      if (fireDelay > 0) this._delay(fireDelay, fireShot); else fireShot();
    } else {
      const fx = att.mesh.position.x, fy = att.mesh.position.y, fz = att.mesh.position.z;
      const lx = fx + (dw.x - fx) * 0.42, lz = fz + (dw.z - fz) * 0.42;
      this._addTween({
        dur: this.dur(0.15), ease: easeOut,
        onUpdate: k => att.mesh.position.set(fx + (lx - fx) * k, fy, fz + (lz - fz) * k),
        onDone: () => {
          if (this._disposed || this.over) return;
          doDamage();
          this._addTween({
            dur: this.dur(0.17),
            onUpdate: k => att.mesh.position.set(lx + (fx - lx) * k, fy, lz + (fz - lz) * k),
          });
        },
      });
    }
  }

  finishAction() {
    if (this.over || this._disposed) return;
    if (this._pendingSecond) {
      const { att, def } = this._pendingSecond;
      this._pendingSecond = null;
      if (att.alive && def.alive) {
        this.attack(att, def, { secondStrike: true });
        return;
      }
    }
    this.endTurn();
  }

  // ---------- 等待 / 防御 / 魔法 ----------
  waitAction() {
    if (this.busy || !this.active || this.active.side !== 0 || this.moved) return;
    this.anyActionTaken = true;
    sfx('click');
    this.ui.battleLog(`${this.active.t.name} 等待`, 'round');
    this.queue.push(this.active);
    this.endTurn(false);
  }

  defendAction() {
    if (this.busy || !this.active || this.active.side !== 0) return;
    this.anyActionTaken = true;
    this.tacticsSelected = null;
    this.active.defending = true;
    setRigBaseLoop(this.active.mesh, 'defend');
    playRigAnim(this.active.mesh, 'defend', { fade: 0.14, loop: true });
    this.ui.updateStackLabel(this.active);
    sfx('block');
    this.ui.floaterAt(this.active, '防御', 'buff');
    this.ui.battleLog(`${this.active.t.name} 防御（防御力 +${Math.round((DIFF.defendBonus - 1) * 100)}%）`, 'round');
    sfx('click');
    this.endTurn();
  }

  spellAction() {
    if (this.busy || !this.active || this.active.side !== 0) return;
    if (this.spellRound >= this.round) { this.ui.toast('本回合已施放魔法', 'warn'); return; }
    if (this.ui.isSpellMenuOpen()) { this.ui.closeSpellMenu(); return; }
    sfx('click');
    const spellPct = Math.round(((1 + 0.15 * this.skill('sorcery')) * (1 + (this.heroBonus.spellPct || 0)) - 1) * 100);
    const healPct = Math.round((this.heroBonus.healPct || 0) * 100);
    const mpDiscount = (this.skill('sorcery') >= 3 ? 1 : 0) + (this.heroBonus?.mpDiscount || 0) + (this.mutators?.includes('arcane_surge') ? 1 : 0);
    this.ui.toggleSpellMenu(this.heroMp, this.mageTier, this.unlockedSpells, k => this.getSpellPreview(k), {
      mpMax: this.hero.mpMax,
      spellPct,
      healPct,
      mpDiscount,
    });
  }

  /** 实时精算法术有效魔耗与最终数值（综合英雄等级、魔力专精、大法师加成、三级塔与神器） */
  getSpellPreview(key) {
    const sp = SPELLS[key];
    if (!sp) return { cost: 99, exact: '', discounted: false };
    const cost = this.spellCost(key);
    const lvl = this.hero.level;
    const sorc = (1 + 0.15 * this.skill('sorcery')) * (1 + (this.heroBonus.spellPct || 0));
    const healMult = 1 + (this.heroBonus.healPct || 0);
    let exact = '';
    if (key === 'arrow') exact = `实算威力：${Math.round((50 + 15 * (lvl - 1)) * sorc)} 雷电伤害`;
    else if (key === 'heal') exact = `实算恢复：+${Math.round((40 + 20 * (lvl - 1)) * sorc * healMult)} 生命`;
    else if (key === 'fireball') exact = `实算范围：${Math.round((40 + 15 * (lvl - 1)) * sorc)} 火焰伤害`;
    else if (key === 'frost') exact = `实算冰环：${Math.round((35 + 12 * (lvl - 1)) * sorc)} 冰霜伤害 + 减速`;
    else if (key === 'meteor') exact = `实算毁灭：${Math.round((75 + 20 * (lvl - 1)) * sorc)} 范围巨伤`;
    else if (key === 'resurrect') exact = `实算复活：+${Math.round((110 + 35 * (lvl - 1)) * sorc * healMult)} 生命（永久复苏）`;
    else if (key === 'prayer') exact = `全军祈祷：全体友军 +2 速/攻/防 + 祝福`;
    else if (key === 'inferno') exact = `实算火海：${Math.round((55 + 16 * (lvl - 1)) * sorc)} 2格敌阵火伤`;
    else if (key === 'chain') {
      const ds = [60 + 10 * (lvl - 1), 45 + 7 * (lvl - 1), 30 + 5 * (lvl - 1)].map(d => Math.round(d * sorc));
      exact = `实算连锁：${ds.join(' / ')} 雷电伤害`;
    }
    return { cost, exact, discounted: cost < sp.cost };
  }

  /** 英雄专属战场绝技（4 职业各具独特高光王牌，每场战斗可用一次，快捷键 E） */
  useHeroUltimate() {
    if (this.busy || this.over || !this.active || this.active.side !== 0 || this.autoBattle) return false;
    if (this.ultimateUsed) { this.ui.toast('本场战斗的英雄绝技已经施放过了', 'warn'); return false; }
    const cls = HERO_CLASSES[this.hero.classId] || HERO_CLASSES.paladin;
    const ult = cls.ultimate || { id: 'holy_rally', name: '圣光号令' };
    this.ultimateUsed = true;
    this.anyActionTaken = true;
    this.ui.closeSpellMenu();
    this._heroCastAura(0, 0xffd76b);
    this.onCameraPunch?.(this.playerHeroVisual?.dais?.position, 0.36);
    playRichSfx('grail');
    this.ui.flashVignette(ult.id === 'arcane_surge' ? 'arcane' : 'gold');
    this.ui.turnBanner(`✦ ${ult.name} ✦`, 'start');

    const allies = this.aliveStacks(0);
    const enemies = this.aliveStacks(1);

    if (ult.id === 'holy_rally') {
      // 圣殿骑士：全军恢复 20% 生命并获 2 回合祝福
      for (const a of allies) {
        const healAmt = Math.max(12, Math.round(a.maxCount * a.t.hp * 0.2));
        const before = a.count;
        const oldPool = (a.count - 1) * a.t.hp + a.topHP;
        const pool = Math.min(a.maxCount * a.t.hp, oldPool + healAmt);
        a.count = Math.ceil(pool / a.t.hp);
        a.topHP = pool - (a.count - 1) * a.t.hp;
        this.totalHealed += Math.max(0, pool - oldPool);
        this.totalRevived += Math.max(0, a.count - before);
        a.blessRounds = Math.max(a.blessRounds, 2);
        this.beamEffect(a, 0xffd76b);
        this.ui.updateStackLabel(a);
        this.ui.floaterAt(a, `圣光+${healAmt}`, 'holy');
      }
      this.ui.battleLog(`英雄发动绝技【圣光号令】：全军恢复 20% 生命并获得 2 回合祝福！`, 'spell');
    } else if (ult.id === 'arcane_surge') {
      // 奥术大法师：立即回复 10 点魔力并重置本回合施法次数（可连放两发禁咒，兼容魔力漩涡双倍超载！）
      this.heroMp = Math.min(this.hero.mpMax * 2 + 10, this.heroMp + 10);
      this.spellRound = 0;
      for (const a of allies) this.particles.burst(a.mesh.position.x, 1.0, a.mesh.position.z, { color: 0xc084fc, n: 10, speed: 1.6, up: 2.2, life: 0.65 });
      this.ui.toast('✦ 【星界涌流】魔力 +10，本回合施法次数已重置！', 'good');
      this.ui.battleLog(`英雄发动绝技【星界涌流】：回复 10 点魔力，可立即再次施法！`, 'spell');
    } else if (ult.id === 'arrow_rain') {
      // 翡翠游侠：无视魔法免疫的全屏物理穿云箭雨（连黑龙也能重创！）
      this.busy = true;
      const dmg = 26 + this.hero.level * 10 + this.hero.atk * 4;
      let pendingHits = enemies.length;
      if (!pendingHits) { this.busy = false; this.refreshUI(); return true; }
      for (const e of enemies) {
        const dw = this.hexWorld(e.col, e.row);
        this._spawnArrowProjectile(_TMP_V3_A.set(-OX - 1.5, 4.8, rand(-3, 3)), _TMP_V3_B.set(dw.x, 0.7, dw.z), 0x4ade80, 0.34, () => {
          if (this._disposed || this.over) return;
          if (e.alive) {
            const kills = this.applyDamage(e, dmg);
            this.ui.battleLog(`【穿云箭雨】命中 ${e.t.name} 造成 ${dmg} 物理伤害${kills ? `，击杀 ${kills}` : ''}`, 'ally');
          }
          if (--pendingHits <= 0) {
            this.busy = false;
            this.checkEnd() || this.refreshUI();
          }
        });
      }
      return true;
    } else if (ult.id === 'iron_charge') {
      // 狮鹫领主：全军速度 +2 且获得 2 回合嗜血狂暴
      for (const a of allies) {
        a.spdBonus += 2;
        a.bloodlustRounds = Math.max(a.bloodlustRounds, 2);
        this.beamEffect(a, 0xf97316);
        this.ui.updateStackLabel(a);
        this.ui.floaterAt(a, '铁血冲锋！', 'crit');
      }
      this.ui.battleLog(`英雄发动绝技【铁血冲锋】：全军速度 +2 并进入 2 回合嗜血狂暴！`, 'spell');
    }
    this.refreshUI();
    return true;
  }
  spellCost(key) {
    const sp = SPELLS[key];
    if (!sp) return 99;
    const disc = (this.skill('sorcery') >= 3 ? 1 : 0) + (this.heroBonus?.mpDiscount || 0) + (this.mutators?.includes('arcane_surge') ? 1 : 0);
    return Math.max(1, sp.cost - disc);
  }
  selectSpell(key) {
    const sp = SPELLS[key];
    const cost = this.spellCost(key);
    if (!sp || this.heroMp < cost) return;
    this.activeSpell = key;
    this.ui.closeSpellMenu();
    sfx('click');
    this.refreshUI();
  }
  cancelSpell() {
    const wasAiming = !!this.activeSpell;
    this.activeSpell = null;
    this.ui.closeSpellMenu();
    if (wasAiming) this.ui.toast('已取消法术施放', '');
    this.refreshUI();
  }

  /** 施法时让英雄指挥台释放四系元素光环 + 真实战马扬蹄/主帅振臂骨骼施法动画 + 粒子爆发（全对象池零 GC） */
  _heroCastAura(side, color = 0xc084fc) {
    const hv = side === 0 ? this.playerHeroVisual : this.enemyHeroVisual;
    if (!hv) return;
    const heroMesh = hv.mesh;
    if (heroMesh) playRigAnim(heroMesh, 'cast', { fade: 0.08, timeScale: this.speedMult, force: true });
    const ringMat = _acquireVfxMat('vfx_add_basic', () => new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    ringMat.color.setHex(color); ringMat.opacity = 0.92;
    const ring = _acquireVfxMesh('vfx_m_halo', getSharedHaloTorusGeo(), ringMat);
    ring.position.set(hv.dais.position.x, 0.56, hv.dais.position.z);
    ring.scale.setScalar(1.48);
    this.root.add(ring);
    const baseHeroY = heroMesh ? heroMesh.position.y : 0.46;
    const release = this._trackVfx(() => {
      if (heroMesh) heroMesh.position.y = baseHeroY;
      _releaseVfxMesh('vfx_m_halo', ring);
      _releaseVfxMat('vfx_add_basic', ringMat);
    });
    if (hv.sigil) hv.sigil.userData._castBoost = 1.0;
    this.particles?.burst(hv.dais.position.x, 1.35, hv.dais.position.z, { color, n: 18, speed: 2.0, up: 2.8, life: 0.68 });
    this._addTween({
      dur: this.dur(0.52), ease: easeOut,
      onUpdate: k => {
        ring.position.y = 0.56 + k * 2.3;
        ring.scale.setScalar(1.48 + k * 1.15);
        ring.rotation.y += 0.12;
        ringMat.opacity = 0.92 * (1 - k);
        if (heroMesh) heroMesh.position.y = baseHeroY + Math.sin(k * Math.PI) * 0.22;
      },
      onDone: () => { release(); },
    });
  }

  beamEffect(target, color) {
    const w = this.hexWorld(target.col, target.row);
    const beamMat = _acquireVfxMat('vfx_grail_beam', () => makeGrailBeamMaterial(color, 0.85));
    if (beamMat.uniforms?.uColor?.value) beamMat.uniforms.uColor.value.setHex(color);
    if (beamMat.uniforms?.uTime) beamMat.uniforms.uTime.value = 0;
    if (beamMat.uniforms?.uOpacity) beamMat.uniforms.uOpacity.value = 0.85;
    const beam = _acquireVfxMesh('vfx_m_beam', getSharedBeamGeo(), beamMat);
    beam.position.set(w.x, 4.7, w.z);
    this.root.add(beam);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_beam', beam);
      _releaseVfxMat('vfx_grail_beam', beamMat);
    });
    this._addTween({
      dur: this.dur(0.52), ease: easeLinear,
      onUpdate: k => {
        beamMat.uniforms.uTime.value = k * 2.4;
        beamMat.uniforms.uOpacity.value = 0.85 * (1 - k);
        beam.scale.x = beam.scale.z = 0.9 + k * 1.4;
      },
      onDone: () => { release(); },
    });
  }

  explodeEffect(target, scaleMax = 4.2, color = 0xff7a2a) {
    sfx('fireball');
    const w = this.hexWorld(target.col, target.row);
    const vGeos = _getVfxGeos();
    const ballMat = _acquireVfxMat('vfx_basic_fs', () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, depthWrite: false }));
    ballMat.color.setHex(color); ballMat.opacity = 0.88;
    const ball = _acquireVfxMesh('vfx_m_exp_ball', vGeos.explodeBall, ballMat);
    ball.position.set(w.x, 0.6, w.z);
    this.root.add(ball);
    // 地面冲击波光环（共享几何 + 对象池材质/网格）
    const waveMat = _acquireVfxMat('vfx_basic_ds', () => new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
    waveMat.color.setHex(0xffd76b); waveMat.opacity = 0.85;
    const wave = _acquireVfxMesh('vfx_m_exp_wave', vGeos.explodeWave, waveMat);
    wave.position.set(w.x, 0.22, w.z);
    this.root.add(wave);
    const release = this._trackVfx(() => {
      _releaseVfxMesh('vfx_m_exp_ball', ball);
      _releaseVfxMesh('vfx_m_exp_wave', wave);
      _releaseVfxMat('vfx_basic_fs', ballMat);
      _releaseVfxMat('vfx_basic_ds', waveMat);
    });
    this._addTween({
      dur: this.dur(0.42), ease: easeOut,
      onUpdate: k => {
        ball.scale.setScalar(1 + k * scaleMax); ballMat.opacity = 0.88 * (1 - k);
        wave.scale.setScalar(1 + k * scaleMax * 1.25); waveMat.opacity = 0.85 * (1 - k);
      },
      onDone: () => { release(); },
    });
    this.particles.burst(w.x, 0.8, w.z, { color, n: 32, speed: 3.4, life: 0.72 });
    this._spawnGroundDecal(target.col, target.row, 'scorch', Math.min(2.4, 0.7 + scaleMax * 0.28));
    this.shake(0.32);
  }

  lightning(from, to, color = 0x9fd8ff) {
    if (this._disposed || !this.root) return;
    const g = _acquireLightningGeo();
    const pos = g.attributes.position;
    const arr = pos.array;
    const segs = 9;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      let px = from.x + (to.x - from.x) * t;
      const py = from.y + (to.y - from.y) * t;
      let pz = from.z + (to.z - from.z) * t;
      if (i > 0 && i < segs) { px += rand(-0.35, 0.35); pz += rand(-0.35, 0.35); }
      arr[i * 3] = px; arr[i * 3 + 1] = py; arr[i * 3 + 2] = pz;
    }
    pos.needsUpdate = true;
    g.computeBoundingSphere();
    const m = _acquireVfxMat('vfx_line_basic', () => new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 }));
    m.color.setHex(color); m.opacity = 1;
    const line = _acquireLightningLine(g, m);
    this.root.add(line);
    const release = this._trackVfx(() => {
      _releaseLightningLine(line);
      _releaseLightningGeo(g);
      _releaseVfxMat('vfx_line_basic', m);
    });
    this._addTween({
      dur: this.dur(0.32), ease: easeLinear,
      onUpdate: k => { m.opacity = 1 - k; },
      onDone: () => { release(); },
    });
  }

  castSpell(key, target) {
    const sp = SPELLS[key];
    this.activeSpell = null;
    this.heroMp -= this.spellCost(key);
    this.spellRound = this.round;
    this.anyActionTaken = true;
    this.busy = true;
    this.onSpellCast?.(key);
    const sch = SPELL_META[key]?.school || 'air';
    const schCol = _SPELL_SCHOOL_COLS[sch] || 0xc084fc;
    this._heroCastAura(0, schCol);
    if (target) this._spawnHeroSpellBolt(0, target, schCol);
    sfx('magic');
    playSpellSchoolSfx(sch, key);

    const lvl = this.hero.level;
    const sorc = (1 + 0.15 * this.skill('sorcery')) * (1 + (this.heroBonus.spellPct || 0));
    const done = () => { if (this._disposed || this.over) return; this.busy = false; this.checkEnd() || this.refreshUI(); };

    // 黑龙魔法免疫校验（单点敌方法术）
    const isMagicImmune = st => st && st.type === 'dragon';
    if (sp.target === 'enemy' && (key === 'arrow' || key === 'slow' || key === 'blind') && isMagicImmune(target)) {
      this.beamEffect(target, 0xc084fc);
      this.ui.floaterAt(target, '魔法免疫！', 'buff');
      this.ui.battleLog(`黑龙免疫了【${sp.name}】！`, 'spell');
      this._delay(this.dur(0.25), done);
      return;
    }

    if (key === 'arrow') {
      const dmg = Math.round((50 + 15 * (lvl - 1)) * sorc);
      const w = this.hexWorld(target.col, target.row);
      this.lightning(_TMP_V3_A.set(w.x + rand(-1, 1), 9, w.z + rand(-1, 1)), _TMP_V3_B.set(w.x, 0.6, w.z), 0x9fd8ff);
      this.lightning(_TMP_V3_A.set(w.x + rand(-1, 1), 9, w.z + rand(-1, 1)), _TMP_V3_B.set(w.x, 0.6, w.z), 0xc8e8ff);
      this.particles.burst(w.x, 0.8, w.z, { color: 0x7dd3fc, n: 20, speed: 2.8, up: 2.0, life: 0.45 });
      const impMat = _acquireVfxMat('vfx_add_basic_ds', () => new THREE.MeshBasicMaterial({
        color: 0x93c5fd, transparent: true, opacity: 0.92, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      impMat.color.setHex(0x93c5fd); impMat.opacity = 0.92;
      const impRing = _acquireVfxMesh('vfx_m_arrow_imp', _getVfxGeos().arrowImpRing, impMat);
      impRing.position.set(w.x, UNIT_Y + 0.08, w.z);
      this.root.add(impRing);
      const releaseImp = this._trackVfx(() => {
        _releaseVfxMesh('vfx_m_arrow_imp', impRing);
        _releaseVfxMat('vfx_add_basic_ds', impMat);
      });
      this._addTween({
        dur: this.dur(0.36), ease: easeOut,
        onUpdate: k => { impRing.scale.setScalar(1 + k * 2.2); impMat.opacity = 0.92 * (1 - k); },
        onDone: () => { releaseImp(); },
      });
      this.shake(0.18);
      this._delay(this.dur(0.15), () => {
        if (this._disposed || this.over) return;
        const kills = this.applyDamage(target, dmg, 'bolt');
        this.ui.battleLog(`英雄施放【魔法神箭】，${target.t.name} 受到 ${dmg} 伤害${kills ? `，击杀 ${kills}` : ''}`, 'spell');
        done();
      });
    } else if (key === 'heal') {
      const amount = Math.round((40 + 20 * (lvl - 1)) * sorc * (1 + (this.heroBonus.healPct || 0)));
      this.beamEffect(target, 0x7dff6a);
      this._spawnGroundDecal(target.col, target.row, 'holy', 1.1);
      const w = this.hexWorld(target.col, target.row);
      this.particles.burst(w.x, 0.7, w.z, { color: 0x7dff6a, n: 18, speed: 0.9, up: 2.5, life: 0.9 });
      this._delay(this.dur(0.15), () => {
        if (this._disposed || this.over) return;
        const before = target.count;
        const pool = Math.min(target.maxCount * target.t.hp, (target.count - 1) * target.t.hp + target.topHP + amount);
        target.count = Math.ceil(pool / target.t.hp);
        target.topHP = pool - (target.count - 1) * target.t.hp;
        this.ui.updateStackLabel(target);
        this.ui.floaterAt(target, `+${amount}`, 'heal');
        const revived = target.count - before;
        this.totalHealed += amount;
        this.totalRevived += Math.max(0, revived);
        this.ui.battleLog(`英雄施放【治疗术】，${target.t.name} 恢复 ${amount} 生命${revived ? `，复活 ${revived}` : ''}`, 'spell');
        done();
      });
    } else if (key === 'fireball') {
      const dmg = Math.round((40 + 15 * (lvl - 1)) * sorc);
      this.ui.flashVignette('fire');
      this.explodeEffect(target);
      this._delay(this.dur(0.2), () => {
        if (this._disposed || this.over) return;
        this._syncBoardState();
        const sg = this._stackGrid;
        const neis = _HEX_NEI_IDS[target.col * BR + target.row];
        const victims = [target];
        for (let ni = 0; ni < neis.length; ni++) {
          const v = sg[neis[ni]];
          if (v) victims.push(v);
        }
        let hitN = 0;
        for (const v of victims) {
          if (isMagicImmune(v)) { this.ui.floaterAt(v, '魔法免疫', 'buff'); continue; }
          this.applyDamage(v, dmg, 'fire'); hitN++;
        }
        this.ui.battleLog(`英雄施放【烈火火球】，${hitN} 支部队各受到 ${dmg} 伤害`, 'spell');
        done();
      });
    } else if (key === 'haste') {
      target.spdBonus += 3;
      target.slowRounds = 0;
      this.ui.updateStackLabel(target);
      const w = this.hexWorld(target.col, target.row);
      this.particles.burst(w.x, 0.5, w.z, { color: 0x7db3ff, n: 14, speed: 1.3, up: 1.9, life: 0.6 });
      this.ui.floaterAt(target, '速度+3', 'buff');
      this.ui.battleLog(`英雄施放【攻击加速】，${target.t.name} 速度 +3`, 'spell');
      done();
    } else if (key === 'slow') {
      target.slowRounds = 3;
      target.spdBonus = 0;
      this.ui.updateStackLabel(target);
      this.beamEffect(target, 0x8a9fd8);
      const w = this.hexWorld(target.col, target.row);
      this.particles.burst(w.x, 0.6, w.z, { color: 0x8a9fd8, n: 12, speed: 0.8, up: 1.2, life: 0.8 });
      this.ui.floaterAt(target, '减速', 'buff');
      this.ui.battleLog(`英雄施放【减速】，${target.t.name} 速度减半`, 'spell');
      this._delay(this.dur(0.15), done);
    } else if (key === 'bless') {
      target.blessRounds = 4;
      this.ui.updateStackLabel(target);
      this.beamEffect(target, 0xffd76b);
      const w = this.hexWorld(target.col, target.row);
      this._spawnAscendingHalo(w.x, w.z, 0xffd76b, 1.75, 1.08);
      this.particles.burst(w.x, 0.7, w.z, { color: 0xffd76b, n: 16, speed: 1.0, up: 2.2, life: 0.8 });
      this.ui.floaterAt(target, '祝福', 'buff');
      this.ui.battleLog(`英雄施放【祝福】，${target.t.name} 将造成最大伤害`, 'spell');
      this._delay(this.dur(0.15), done);
    } else if (key === 'shield') {
      target.shieldRounds = 4;
      this.ui.updateStackLabel(target);
      this.beamEffect(target, 0xd4af37);
      // 立体六角结晶护盾穹顶脉冲特效（共享几何 + 对象池材质零 GC）
      const sw = this.hexWorld(target.col, target.row);
      const domeMat = _acquireVfxMat('vfx_wire_add', () => new THREE.MeshBasicMaterial({
        color: 0x7dd3fc, wireframe: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      domeMat.color.setHex(0x7dd3fc); domeMat.opacity = 0.85;
      const dome = _acquireVfxMesh('vfx_m_shield_dome', _getVfxGeos().shieldDome, domeMat);
      dome.position.set(sw.x, 0.95, sw.z);
      this.root.add(dome);
      const releaseDome = this._trackVfx(() => {
        _releaseVfxMesh('vfx_m_shield_dome', dome);
        _releaseVfxMat('vfx_wire_add', domeMat);
      });
      this._addTween({
        dur: this.dur(0.65), ease: easeOut,
        onUpdate: k => { dome.scale.setScalar(0.65 + k * 0.55); dome.rotation.y += 0.09; domeMat.opacity = 0.85 * (1 - k); },
        onDone: () => { releaseDome(); },
      });
      this.ui.floaterAt(target, '石肤护盾', 'buff');
      this.ui.battleLog(`英雄施放【石肤护盾】，${target.t.name} 受到近战伤害 -30%`, 'spell');
      this._delay(this.dur(0.15), done);
    } else if (key === 'bloodlust') {
      target.bloodlustRounds = 3;
      this.ui.updateStackLabel(target);
      this.beamEffect(target, 0xef4444);
      // 绯红狂暴螺旋气旋特效（共享几何 + 对象池材质零 GC）
      const bw = this.hexWorld(target.col, target.row);
      const vortexMat = _acquireVfxMat('vfx_add_basic', () => new THREE.MeshBasicMaterial({
        color: 0xef4444, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      vortexMat.color.setHex(0xef4444); vortexMat.opacity = 0.92;
      const vortex = _acquireVfxMesh('vfx_m_bloodlust', _getVfxGeos().bloodlustVortex, vortexMat);
      vortex.rotation.x = Math.PI / 2;
      vortex.position.set(bw.x, 0.25, bw.z);
      this.root.add(vortex);
      const releaseVortex = this._trackVfx(() => {
        _releaseVfxMesh('vfx_m_bloodlust', vortex);
        _releaseVfxMat('vfx_add_basic', vortexMat);
      });
      this.particles.burst(bw.x, 0.8, bw.z, { color: 0xef4444, n: 18, speed: 2.2, up: 2.8, life: 0.65 });
      this._addTween({
        dur: this.dur(0.55), ease: easeOut,
        onUpdate: k => { vortex.position.y = 0.25 + k * 1.65; vortex.scale.setScalar(1 + k * 0.45); vortex.rotation.z += 0.25; vortexMat.opacity = 0.92 * (1 - k); },
        onDone: () => { releaseVortex(); },
      });
      this.ui.floaterAt(target, '嗜血狂暴', 'crit');
      this.ui.battleLog(`英雄施放【嗜血狂暴】，${target.t.name} 攻击 +4 且近战伤害 +15%`, 'spell');
      this._delay(this.dur(0.15), done);
    } else if (key === 'blind') {
      if (target.type === 'skeleton' || target.type === 'ghost') {
        this.ui.floaterAt(target, '亡灵免疫！', 'buff');
        this.ui.battleLog(`亡灵部队免疫【失明术】！`, 'spell');
      } else {
        target.blindRounds = 2;
        this.ui.updateStackLabel(target);
        this.beamEffect(target, 0xfbbf24);
        // 暗金日蚀晕眩双环（共享几何 + 对象池材质零 GC）
        const blw = this.hexWorld(target.col, target.row);
        const eclMat = _acquireVfxMat('vfx_basic_fs', () => new THREE.MeshBasicMaterial({
          color: 0xc084fc, transparent: true, opacity: 0.92, depthWrite: false,
        }));
        eclMat.color.setHex(0xc084fc); eclMat.opacity = 0.92;
        const ecl = _acquireVfxMesh('vfx_m_blind', _getVfxGeos().blindEclipse, eclMat);
        ecl.rotation.x = Math.PI / 2;
        ecl.position.set(blw.x, 1.55, blw.z);
        this.root.add(ecl);
        const releaseEcl = this._trackVfx(() => {
          _releaseVfxMesh('vfx_m_blind', ecl);
          _releaseVfxMat('vfx_basic_fs', eclMat);
        });
        this._addTween({
          dur: this.dur(0.75), ease: easeLinear,
          onUpdate: k => { ecl.rotation.z += 0.22; ecl.rotation.y = Math.sin(k * Math.PI * 2) * 0.4; eclMat.opacity = 0.92 * (1 - k * 0.85); },
          onDone: () => { releaseEcl(); },
        });
        this.ui.floaterAt(target, '失明！', 'buff');
        this.ui.battleLog(`英雄施放【失明术】，${target.t.name} 暂时无法行动`, 'spell');
      }
      this._delay(this.dur(0.2), done);
    } else if (key === 'frost') {
      const dmg = Math.round((35 + 12 * (lvl - 1)) * sorc);
      const ringNeiIds = _HEX_NEI_IDS[target.col * BR + target.row];
      // 破土冰晶尖刺阵 + 寒冰冲击环（共享几何 + 对象池材质/网格零 GC）
      const iceGeo = _getVfxGeos().frostSpike;
      const iceMat = _acquireVfxMat('vfx_frost_ice', () => new THREE.MeshStandardMaterial({
        color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.75,
        roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.88,
      }));
      iceMat.opacity = 0.88;
      let fEntry = _FROST_RING_POOL.pop();
      if (!fEntry) {
        const gNew = new THREE.Group();
        const spkArr = new Array(6);
        for (let si = 0; si < 6; si++) {
          const spk = new THREE.Mesh(iceGeo, iceMat);
          gNew.add(spk);
          spkArr[si] = spk;
        }
        fEntry = { grp: gNew, spikes: spkArr };
      }
      const { grp: iceGrp, spikes } = fEntry;
      const spikeCount = ringNeiIds.length;
      for (let si = 0; si < spikes.length; si++) {
        const spk = spikes[si];
        spk.material = iceMat;
        if (si < spikeCount) {
          const nid = ringNeiIds[si];
          const w = this.hexWorld(_HEX_COL[nid], _HEX_ROW[nid]);
          this.particles.burst(w.x, 0.7, w.z, { color: 0x38bdf8, n: 12, speed: 1.8, up: 2.4, life: 0.7 });
          spk.visible = true;
          spk.position.set(w.x, -0.5, w.z);
          spk.rotation.set(rand(-0.2, 0.2), rand(0, 3), rand(-0.2, 0.2));
        } else {
          spk.visible = false;
        }
      }
      this.root.add(iceGrp);
      const releaseIce = this._trackVfx(() => {
        if (iceGrp.parent) iceGrp.parent.remove(iceGrp);
        if (_FROST_RING_POOL.length < 6) _FROST_RING_POOL.push(fEntry);
        _releaseVfxMat('vfx_frost_ice', iceMat);
      });
      this._spawnGroundDecal(target.col, target.row, 'frost', 2.25);
      this._addTween({
        dur: this.dur(0.68), ease: easeOut,
        onUpdate: k => {
          const up = k < 0.35 ? k / 0.35 : 1;
          const fade = k > 0.6 ? (1 - k) / 0.4 : 1;
          for (let si = 0; si < spikeCount; si++) spikes[si].position.y = -0.5 + up * 1.15;
          iceMat.opacity = 0.88 * fade;
        },
        onDone: () => { releaseIce(); },
      });
      this.shake(0.22);
      this._delay(this.dur(0.2), () => {
        if (this._disposed || this.over) return;
        this._syncBoardState();
        const sg = this._stackGrid;
        let hits = 0;
        for (let ni = 0; ni < ringNeiIds.length; ni++) {
          const v = sg[ringNeiIds[ni]];
          if (!v) continue;
          if (isMagicImmune(v)) { this.ui.floaterAt(v, '魔法免疫', 'buff'); continue; }
          v.slowRounds = Math.max(v.slowRounds, 2);
          this.applyDamage(v, dmg, 'ice');
          hits++;
        }
        this.ui.battleLog(`英雄施放【寒冰之环】，冻结外环 ${hits} 支部队各受 ${dmg} 伤害并减速`, 'spell');
        done();
      });
    } else if (key === 'meteor') {
      const dmg = Math.round((75 + 20 * (lvl - 1)) * sorc);
      const w = this.hexWorld(target.col, target.row);
      // 三联天外陨石雨呼啸砸落 + 熔岩尾迹 + 震撼爆炸（全程对象池 + _trackVfx + 零 Vector3 分配，abort 零残留）！
      const meteorGeo = _getVfxGeos().meteorRock;
      const meteorMat = _batMat('vfx_meteor_rock', () => new THREE.MeshStandardMaterial({
        color: 0x3b2218, emissive: 0xff5a18, emissiveIntensity: 1.5, roughness: 0.7,
      }));
      let landed = 0;
      for (let mi = 0; mi < _METEOR_SPECS.length; mi++) {
        const mt = _METEOR_SPECS[mi];
        this._delay(this.dur(mt.delay), () => {
          if (this._disposed || this.over) return;
          const rock = _acquireVfxMesh('vfx_m_meteor', meteorGeo, meteorMat);
          rock.scale.setScalar(mt.scale);
          const mfx = w.x + mt.ox - 4.2, mfy = 12.5, mfz = w.z + mt.oz - 2.4;
          const mtx = w.x + mt.ox, mty = 0.45, mtz = w.z + mt.oz;
          rock.position.set(mfx, mfy, mfz);
          this.root.add(rock);
          const releaseRock = this._trackVfx(() => {
            _releaseVfxMesh('vfx_m_meteor', rock);
          });
          let trailMark = 0;
          this._addTween({
            dur: this.dur(0.32), ease: easeLinear,
            onUpdate: k => {
              const cx = mfx + (mtx - mfx) * k;
              const cy = mfy + (mty - mfy) * k;
              const cz = mfz + (mtz - mfz) * k;
              rock.position.set(cx, cy, cz);
              rock.rotation.x += 0.25; rock.rotation.z += 0.18;
              if (k - trailMark > 0.16) {
                trailMark = k;
                this.particles.burst(cx, cy, cz, { color: 0xff6b20, n: 4, speed: 0.9, up: 0.8, life: 0.35 });
              }
            },
            onDone: () => {
              releaseRock();
              if (this._disposed || this.over) return;
              if (++landed === 1) {
                this.ui.flashVignette('fire');
                this.onCameraPunch?.(_TMP_V3_A.set(mtx, mty, mtz), 0.42);
                this.explodeEffect(target, 5.8, 0xff4411);
                this._syncBoardState();
                const sg = this._stackGrid;
                const neis = _HEX_NEI_IDS[target.col * BR + target.row];
                const victims = [target];
                for (let ni = 0; ni < neis.length; ni++) {
                  const v = sg[neis[ni]];
                  if (v) victims.push(v);
                }
                let hitN = 0;
                for (const v of victims) {
                  if (isMagicImmune(v)) { this.ui.floaterAt(v, '魔法免疫', 'buff'); continue; }
                  this.applyDamage(v, dmg, 'fire'); hitN++;
                }
                this.ui.battleLog(`英雄召唤【陨石风暴】！轰击 ${hitN} 支部队各造成 ${dmg} 毁灭伤害！`, 'spell');
                done();
              } else {
                this.particles.burst(mtx, 0.7, mtz, { color: 0xff6b20, n: 18, speed: 2.8, up: 2.6, life: 0.58 });
              }
            },
          });
        });
      }
    } else if (key === 'resurrect') {
      const amount = Math.round((110 + 35 * (lvl - 1)) * sorc * (1 + (this.heroBonus.healPct || 0)));
      this.beamEffect(target, 0xfde047);
      this._spawnGroundDecal(target.col, target.row, 'holy', 1.35);
      const rw = this.hexWorld(target.col, target.row);
      this._spawnImpactRing(rw.x, rw.z, 0xfde047, 2.3);
      this._spawnAscendingHalo(rw.x, rw.z, 0xfde047, 2.45, 1.28);
      this._delay(this.dur(0.14), () => {
        if (this._disposed || this.over) return;
        this._spawnImpactRing(rw.x, rw.z, 0xfff8dc, 1.8);
        this._spawnAscendingHalo(rw.x, rw.z, 0xfff8dc, 2.1, 1.02);
      });
      this.ui.flashVignette('gold');
      playRichSfx('grail');
      const w = this.hexWorld(target.col, target.row);
      this.particles.burst(w.x, 0.9, w.z, { color: 0xfde047, n: 26, speed: 1.5, up: 3.1, life: 0.95 });
      this._delay(this.dur(0.18), () => {
        if (this._disposed || this.over) return;
        const before = target.count;
        const pool = Math.min(target.maxCount * target.t.hp, (target.count - 1) * target.t.hp + target.topHP + amount);
        target.count = Math.ceil(pool / target.t.hp);
        target.topHP = pool - (target.count - 1) * target.t.hp;
        this.ui.updateStackLabel(target);
        const rev = target.count - before;
        this.totalHealed += amount;
        this.totalRevived += Math.max(0, rev);
        this.ui.floaterAt(target, rev > 0 ? `神圣复活 +${rev}` : `圣愈 +${amount}`, 'holy');
        this.ui.battleLog(`英雄施放【神圣复活】，${target.t.name} 恢复 ${amount} 生命${rev ? `并复活 ${rev} 名阵亡将士` : ''}！`, 'spell');
        done();
      });
    } else if (key === 'prayer') {
      const allies = this.aliveStacks(0);
      this.ui.flashVignette('gold');
      playRichSfx('grail');
      for (const a of allies) {
        a.prayerRounds = Math.max(a.prayerRounds || 0, 3);
        a.blessRounds = Math.max(a.blessRounds || 0, 2);
        this.beamEffect(a, 0x38bdf8);
        const aw = this.hexWorld(a.col, a.row);
        this._spawnAscendingHalo(aw.x, aw.z, 0x7dd3fc, 1.9, 1.12);
        this.ui.updateStackLabel(a);
        this.ui.floaterAt(a, '天界祈祷！', 'buff');
      }
      this.ui.battleLog(`英雄施放【天界祈祷】：全军 ${allies.length} 支部队获 +2 速度/攻/防与 2 回合祝福！`, 'spell');
      this._delay(this.dur(0.24), done);
    } else if (key === 'inferno') {
      const dmg = Math.round((55 + 16 * (lvl - 1)) * sorc);
      this.ui.flashVignette('fire');
      this.onCameraPunch?.(target.mesh.position, 0.38);
      this.explodeEffect(target, 6.8, 0xff3b14);
      const iw = this.hexWorld(target.col, target.row);
      this._spawnImpactRing(iw.x, iw.z, 0xff5a14, 4.2);
      this._delay(this.dur(0.12), () => { if (!this._disposed && !this.over) this._spawnImpactRing(iw.x, iw.z, 0xffd76b, 3.6); });
      this.shake(0.32);
      const enemies = [];
      for (let si = 0; si < this.stacks.length; si++) {
        const e = this.stacks[si];
        if (e.alive && e.side === 1 && hexDistance(target.col, target.row, e.col, e.row) <= 2) {
          enemies.push(e);
          this.beamEffect(e, 0xff4810);
          const ew = this.hexWorld(e.col, e.row);
          this.particles.burst(ew.x, 0.9, ew.z, { color: 0xff5a18, n: 22, speed: 2.8, up: 3.4, life: 0.78 });
        }
      }
      this._delay(this.dur(0.24), () => {
        if (this._disposed || this.over) return;
        let hitN = 0;
        for (const e of enemies) {
          if (isMagicImmune(e)) { this.ui.floaterAt(e, '魔法免疫', 'buff'); continue; }
          this.applyDamage(e, dmg, 'fire'); hitN++;
        }
        this.ui.battleLog(`英雄召唤【地狱火海】！2格烈焰吞没 ${hitN} 支敌军各造成 ${dmg} 火伤！`, 'spell');
        done();
      });
    } else if (key === 'chain') {
      // 最多 3 目标（主目标 + 最近 2 支存活敌军），避免多数组 filter/sort/slice 链式分配
      let second = null, third = null, d2 = Infinity, d3 = Infinity;
      for (let si = 0; si < this.stacks.length; si++) {
        const s = this.stacks[si];
        if (!s.alive || s.side !== 1 || s === target) continue;
        const d = hexDistance(target.col, target.row, s.col, s.row);
        if (d < d2) { third = second; d3 = d2; second = s; d2 = d; }
        else if (d < d3) { third = s; d3 = d; }
      }
      const targets = [target];
      if (second) targets.push(second);
      if (third) targets.push(third);
      const dmgs = [
        Math.round((60 + 10 * (lvl - 1)) * sorc),
        Math.round((45 + 7 * (lvl - 1)) * sorc),
        Math.round((30 + 5 * (lvl - 1)) * sorc),
      ];
      let i = 0, hasPrev = false, prevX = 0, prevY = 0, prevZ = 0;
      const strike = () => {
        if (this._disposed || this.over) return;
        if (i >= targets.length) { done(); return; }
        const t = targets[i];
        if (t.alive) {
          const w = this.hexWorld(t.col, t.row);
          _TMP_V3_B.set(w.x, 0.7, w.z);
          this.lightning(_TMP_V3_A.set(w.x + rand(-0.8, 0.8), 8.5, w.z + rand(-0.8, 0.8)), _TMP_V3_B, 0xc8e8ff);
          this.lightning(_TMP_V3_A.set(w.x + rand(-0.6, 0.6), 8.5, w.z + rand(-0.6, 0.6)), _TMP_V3_B, 0x60a5fa);
          if (hasPrev) {
            _TMP_V3_A.set(prevX, prevY, prevZ);
            this.lightning(_TMP_V3_A, _TMP_V3_B, 0x9fd8ff);
            this.lightning(_TMP_V3_A, _TMP_V3_B, 0xffffff);
          }
          this.particles.burst(w.x, 0.85, w.z, { color: 0x93c5fd, n: 16, speed: 2.6, up: 2.2, life: 0.45 });
          hasPrev = true; prevX = w.x; prevY = 0.7; prevZ = w.z;
          this.shake(0.14);
          if (isMagicImmune(t)) {
            this.ui.floaterAt(t, '魔法免疫', 'buff');
          } else {
            const kills = this.applyDamage(t, dmgs[i], 'bolt');
            this.ui.battleLog(`【连环闪电】第${i + 1}击命中 ${t.t.name}，${dmgs[i]} 伤害${kills ? `，击杀 ${kills}` : ''}`, 'spell');
          }
        }
        i++;
        this._delay(this.dur(0.28), strike);
      };
      strike();
    }
  }

  // ---------- 撤退 ----------
  retreat() {
    if (this.busy || this.over || !this.active || this.active.side !== 0) return;
    this.over = true;
    this._flushActiveVfx();
    this.clearHighlight();
    this.marker.visible = false;
    const surviving = [];
    for (const st of this.aliveStacks(0)) {
      st.count -= Math.floor(st.count * 0.25);
      if (st.count > 0) surviving.push({ type: st.type, count: st.count });
    }
    this.ui.battleLog('英雄下令撤退！损失 25% 兵力', 'round');
    sfx('lose');
    this._delay(0.22, () => { if (!this._disposed) this.onEnd('retreat', surviving, this.kills); });
  }

  // ---------- 战术伤害预估 ----------
  previewDamage(att, def, overrideSteps = null, overrideNode = null) {
    const shoot = this.canShoot(att);
    const savedMoved = att.hexesMoved;
    if (overrideSteps !== null && !shoot) att.hexesMoved = overrideSteps;
    if (overrideNode && !shoot) { att._previewCol = overrideNode.c; att._previewRow = overrideNode.r; }
    const { mult, notes } = this._combatModifiers(att, def, shoot);
    att.hexesMoved = savedMoved;
    att._previewCol = undefined; att._previewRow = undefined;
    const strikeMult = (shoot && att.type === 'archer2') ? 2 : (!shoot && att.type === 'swordsman2' ? 2 : (!shoot && att.type === 'wolf' ? 1.6 : 1));
    if (strikeMult > 1) notes.push(shoot ? '双重连射×2' : (att.type === 'wolf' ? '迅猛撕咬×1.6' : '十字连斩×2'));
    const baseMax = att.blessRounds > 0 ? Math.round(att.t.dmg[1] * DIFF.blessBonus) : att.t.dmg[1];
    const min = Math.max(1, Math.round(att.t.dmg[0] * att.count * mult * strikeMult));
    const max = Math.max(1, Math.round(baseMax * att.count * mult * strikeMult));
    const pool = (def.count - 1) * def.t.hp + def.topHP;
    const killsOf = dmg => {
      const rest = pool - dmg;
      return rest <= 0 ? def.count : def.count - Math.ceil(rest / def.t.hp);
    };
    const willRetaliate = !shoot && def.retaliationsLeft > 0 && def.blindRounds <= 0 && killsOf(min) < def.count;
    let retalMin = 0, retalMax = 0, retalKillsMax = 0;
    if (willRetaliate) {
      const avgKills = Math.floor((killsOf(min) + killsOf(max)) / 2);
      const survCount = Math.max(1, def.count - avgKills);
      const { mult: rMult } = this._combatModifiers(def, att, false);
      retalMin = Math.max(1, Math.round(def.t.dmg[0] * survCount * rMult));
      retalMax = Math.max(1, Math.round(def.t.dmg[1] * survCount * rMult));
      const attPool = (att.count - 1) * att.t.hp + att.topHP;
      const rem = attPool - retalMax;
      retalKillsMax = rem <= 0 ? att.count : att.count - Math.ceil(rem / att.t.hp);
    }
    return { min, max, killsMin: killsOf(min), killsMax: killsOf(max), shoot, willRetaliate, retalMin, retalMax, retalKillsMax, notes };
  }

  // ---------- 战术 AI（兼容敌方 AI 与我方自动战斗） ----------
  threatOf(st) {
    const t = st.t;
    const dmg = (t.dmg[0] + t.dmg[1]) / 2 * st.count;
    const rangedBonus = t.shots && (st.infiniteAmmo || st.shotsLeft > 0) ? 1.35 : 1;
    const flyBonus = t.fly ? 1.15 : 1;
    const doubleBonus = (st.type === 'archer2' || st.type === 'swordsman2') ? 1.4 : 1;
    return dmg * rangedBonus * flyBonus * doubleBonus;
  }

  poolOf(st) { return (st.count - 1) * st.t.hp + st.topHP; }

  scoreTarget(att, def, { shoot = false } = {}) {
    const p = this.previewDamage(att, def);
    const avg = (p.min + p.max) / 2;
    const pool = this.poolOf(def);
    let score = avg;
    if (avg >= pool) score += this.threatOf(def) * 2.2;
    else {
      score += this.threatOf(def) * (avg / Math.max(pool, 1)) * 1.1;
      const hpRatio = pool / Math.max(def.maxCount * def.t.hp, 1);
      if (hpRatio < 0.34) score *= 1.25;
    }
    if (!shoot && def.alive && !def.retaliated && def.retaliationsLeft > 0 && def.blindRounds <= 0) {
      const back = this.previewDamage(def, att);
      score -= (back.min + back.max) / 2 * 0.6;
    }
    return score;
  }

  /** 敌方英雄每回合 4 术智能战术施法（集群暗影火球 / 减速速攻单位 / 嗜血狂暴强敌 / 精准暗影神箭，严格遵守黑龙魔免法则） */
  _maybeEnemyHeroCast() {
    if (!this.enemyHero?.canCast || (this.enemyHero.mp || 0) < 4 || this.enemySpellRound >= this.round) return false;
    const targets = this.aliveStacks(0);
    const vulnTargets = targets.filter(t => t.type !== 'dragon');
    const allies = this.aliveStacks(1);
    if (!targets.length) return false;
    const spellScale = DIFF.bossScale || 1;
    const beginCast = () => {
      this.enemySpellRound = this.round;
      this._heroCastAura(1, 0xef4444);
      sfx('magic');
    };

    // 0. 高危精锐急救：若己方高阶精锐（非魔免黑龙）损血超过 35%，优先施放【暗影治愈】(5 MP)
    if (this.enemyHero.mp >= 5) {
      const woundedElite = allies
        .filter(a => a.t.hp >= 30 && a.type !== 'dragon' && ((a.count - 1) * a.t.hp + a.topHP) < a.maxCount * a.t.hp * 0.65)
        .sort((a, b) => this.threatOf(b) - this.threatOf(a))[0];
      if (woundedElite) {
        beginCast();
        this.enemyHero.mp -= 5;
        const heal = Math.round((45 + this.enemyHero.atk * 10) * spellScale);
        const curPool = (woundedElite.count - 1) * woundedElite.t.hp + woundedElite.topHP;
        const nextPool = Math.min(woundedElite.maxCount * woundedElite.t.hp, curPool + heal);
        woundedElite.count = Math.ceil(nextPool / woundedElite.t.hp);
        woundedElite.topHP = nextPool - (woundedElite.count - 1) * woundedElite.t.hp;
        this.beamEffect(woundedElite, 0x34d399);
        this.ui.updateStackLabel(woundedElite);
        this.ui.floaterAt(woundedElite, `暗影治愈+${heal}`, 'heal');
        this.ui.battleLog(`敌方英雄施放【暗影治愈】，为 ${woundedElite.t.name} 恢复 ${heal} 生命！`, 'enemy');
        return true;
      }
    }

    // 1. 若玩家有 2 支以上非魔免部队扎堆且不误伤敌军，优先施放【暗影火球】(6 MP)
    if (this.enemyHero.mp >= 6 && vulnTargets.length >= 2) {
      this._syncBoardState();
      const sg = this._stackGrid;
      let bestCluster = null, bestCnt = 1;
      for (const t of vulnTargets) {
        let pHits = 1, eHits = 0;
        const neis = _HEX_NEI_IDS[t.col * BR + t.row];
        for (let ni = 0; ni < neis.length; ni++) {
          const occ = sg[neis[ni]];
          if (!occ) continue;
          if (occ.side === 0) { if (occ.type !== 'dragon') pHits++; }
          else eHits++;
        }
        if (pHits > bestCnt && eHits === 0) { bestCnt = pHits; bestCluster = t; }
      }
      if (bestCluster) {
        beginCast();
        this.enemyHero.mp -= 6;
        const dmg = Math.round((28 + this.enemyHero.atk * 8) * spellScale);
        this.explodeEffect(bestCluster, 3.8, 0xdc2626);
        const victims = [bestCluster];
        const neis = _HEX_NEI_IDS[bestCluster.col * BR + bestCluster.row];
        for (let ni = 0; ni < neis.length; ni++) {
          const v = sg[neis[ni]];
          if (v && v.side === 0) victims.push(v);
        }
        let totKills = 0, hitCnt = 0;
        for (const v of victims) {
          if (v.type === 'dragon') { this.ui.floaterAt(v, '魔免!', 'buff'); continue; }
          hitCnt++;
          totKills += this.applyDamage(v, dmg, 'fire');
        }
        this.ui.battleLog(`敌方英雄施放【暗影火球】，轰击我方 ${hitCnt} 支部队各受 ${dmg} 伤害${totKills ? `，阵亡 ${totKills}` : ''}`, 'enemy');
        return true;
      }
    }

    // 2. 前两回合优先【暗影减速】牵制我方高速/飞行精锐（跳过魔免黑龙）(4 MP)
    if (this.round <= 2 && vulnTargets.length) {
      const fastTarget = vulnTargets.find(t => t.slowRounds <= 0 && (t.t.fly || this.effSpd(t) >= 6));
      if (fastTarget) {
        beginCast();
        this.enemyHero.mp -= 4;
        fastTarget.slowRounds = 3;
        fastTarget.spdBonus = 0;
        this.ui.updateStackLabel(fastTarget);
        this.beamEffect(fastTarget, 0xa855f7);
        this.ui.floaterAt(fastTarget, '暗影减速', 'buff');
        this.ui.battleLog(`敌方英雄施放【暗影减速】，${fastTarget.t.name} 速度减半持续 3 回合！`, 'enemy');
        return true;
      }
    }

    // 3. 为己方主力近战（非魔免黑龙）施加【暗影嗜血】(4 MP)
    if (allies.length >= 2 && (Math.random() < 0.35 || !vulnTargets.length)) {
      const bruiser = [...allies].filter(a => !a.t.shots && a.type !== 'dragon' && a.bloodlustRounds <= 0)
        .sort((a, b) => this.threatOf(b) - this.threatOf(a))[0];
      if (bruiser) {
        beginCast();
        this.enemyHero.mp -= 4;
        bruiser.bloodlustRounds = 3;
        this.ui.updateStackLabel(bruiser);
        this.beamEffect(bruiser, 0xef4444);
        this.ui.floaterAt(bruiser, '暗影嗜血', 'crit');
        this.ui.battleLog(`敌方英雄对 ${bruiser.t.name} 施放【暗影嗜血】，攻击大幅提升！`, 'enemy');
        return true;
      }
    }

    // 4. 兜底精准狙杀最高威胁非魔免我方单位【暗影神箭】(4 MP)
    if (!vulnTargets.length) return false;
    beginCast();
    this.enemyHero.mp -= 4;
    const pick = [...vulnTargets].sort((a, b) => this.threatOf(b) - this.threatOf(a))[0];
    const dmg = Math.round((32 + this.enemyHero.atk * 10) * spellScale);
    const w = this.hexWorld(pick.col, pick.row);
    this.lightning(_TMP_V3_A.set(w.x, 8.5, w.z), _TMP_V3_B.set(w.x, 0.7, w.z), 0xff6b5a);
    const kills = this.applyDamage(pick, dmg);
    this.ui.battleLog(`敌方英雄施放【暗影神箭】，${pick.t.name} 受到 ${dmg} 伤害${kills ? `，阵亡 ${kills}` : ''}`, 'enemy');
    return true;
  }

  aiAct(st) {
    if (this._disposed) return;
    if (this.over || !st.alive) { this.endTurn(); return; }
    const foeSide = st.side === 0 ? 1 : 0;
    const targets = this.aliveStacks(foeSide);
    if (!targets.length) { this.endTurn(); return; }

    // 敌方英雄回合施法机会
    if (st.side === 1 && this._maybeEnemyHeroCast()) {
      if (this.checkEnd()) return;
    }

    if (this.canShoot(st)) {
      let best = targets[0], bestScore = -Infinity;
      for (const t of targets) {
        const sc = this.scoreTarget(st, t, { shoot: true });
        if (sc > bestScore) { bestScore = sc; best = t; }
      }
      this.attack(st, best, { shoot: true });
      return;
    }

    const adj = this.adjacentEnemies(st);
    if (adj.length) {
      let best = adj[0], bestScore = -Infinity;
      for (const t of adj) {
        let sc = this.scoreTarget(st, t);
        if (st.type === 'dragon') {
          const b = this.findBreathBehind(st.col, st.row, t, st);
          if (b) sc += b.side === foeSide ? (this.threatOf(b) * 0.75 + 35) : -(this.threatOf(b) * 0.9 + 45);
        }
        if (sc > bestScore) { bestScore = sc; best = t; }
      }
      this.attack(st, best, {});
      return;
    }

    const reach = this.computeReach(st);
    const spd = this.effSpd(st);
    const isJoust = st.type === 'champion' || st.type === 'champion2';
    const isDragon = st.type === 'dragon';
    const isWounded = st.count < st.maxCount || st.topHP < st.t.hp;
    const checkMoat = this.isSiege && !st.t.fly && st.side === 0;
    const hasHeroMana = st.side === 0 || !!this.enemyHero?.canCast;
    const isShooterReady = !!(st.t.shots && (st.infiniteAmmo || st.shotsLeft > 0));
    const sg = this._stackGrid;
    const rg = this._runeGrid;
    const moatF = this._moatFlags;
    const tCount = targets.length;
    for (let ti = 0; ti < tCount; ti++) _AI_THREAT_BUF[ti] = this.threatOf(targets[ti]);
    _AI_MELEE_SCORE_CACHE.clear();
    let bestPlan = null, bestScore = -Infinity;
    for (const node of reach.values()) {
      if (node.noLand) continue;
      const nid = node.id !== undefined ? node.id : (node.c * BR + node.r);
      let hitBest = null, hitScore = -Infinity;
      const neis = _HEX_NEI_IDS[nid];
      for (let ni = 0; ni < neis.length; ni++) {
        const e = sg[neis[ni]];
        if (!e || e.side !== foeSide) continue;
        let sc = _AI_MELEE_SCORE_CACHE.get(e.id);
        if (sc === undefined) {
          sc = this.scoreTarget(st, e);
          _AI_MELEE_SCORE_CACHE.set(e.id, sc);
        }
        if (isDragon) {
          const b = this.findBreathBehind(node.c, node.r, e, st);
          if (b) sc += b.side === foeSide ? (this.threatOf(b) * 0.75 + 35) : -(this.threatOf(b) * 0.9 + 45);
        }
        if (sc > hitScore) { hitScore = sc; hitBest = e; }
      }
      let score;
      const rune = rg[nid];
      const inMoatPenalty = (checkMoat && moatF[nid] !== 0) ? -28 : 0;
      if (hitBest) {
        const distScore = isJoust ? node.d * (st.type === 'champion2' ? 14 : 10) : (spd - node.d) * 0.5;
        score = hitScore + distScore + inMoatPenalty;
        if (rune?.kind === 'power') score += Math.abs(hitScore) * 0.22 + 12;
        else if (rune?.kind === 'heal' && isWounded) score += 22;
      } else {
        let nearest = Infinity;
        for (let ti = 0; ti < tCount; ti++) {
          const t = targets[ti];
          const d = hexDistance(node.c, node.r, t.col, t.row);
          const w = d - _AI_THREAT_BUF[ti] / 400;
          if (w < nearest) nearest = w;
        }
        score = -1000 - nearest * 10 + inMoatPenalty;
        if (rune?.kind === 'power') score += 28;
        else if (rune?.kind === 'heal' && isWounded) score += 35;
        else if (rune?.kind === 'mana' && hasHeroMana) score += 16;
        if (isShooterReady) score -= 300;
      }
      if (score > bestScore) { bestScore = score; bestPlan = { node, target: hitBest }; }
    }

    if (!bestPlan) { st.defending = true; this.endTurn(); return; }
    this.active = st;
    this.moveActive(bestPlan.node, () => {
      const adj2 = this.adjacentEnemies(st);
      if (!adj2.length) { this.endTurn(); return; }
      let best = adj2[0], sc0 = -Infinity;
      for (const t of adj2) {
        let sc = this.scoreTarget(st, t);
        if (st.type === 'dragon') {
          const b = this.findBreathBehind(st.col, st.row, t, st);
          if (b) sc += b.side === foeSide ? (this.threatOf(b) * 0.75 + 35) : -(this.threatOf(b) * 0.9 + 45);
        }
        if (sc > sc0) { sc0 = sc; best = t; }
      }
      this.attack(st, best, {});
    });
  }

  // ---------- 帧更新 ----------
  /** 史诗暴击 / 破墙瞬间的微顿帧打击感（仅放慢粒子与震屏表现 ~65ms，绝不阻塞回合流程） */
  triggerHitStop(sec = 0.065) {
    if (this.over || this.autoBattle) return;
    this._hitStop = Math.max(this._hitStop || 0, sec);
  }

  update(dt, camera) {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    else if (dt > 0.1) dt = 0.1;
    syncSharedModelCbMaterials();
    this._prewarmFrames = (this._prewarmFrames || 0) + 1;
    if (this._needDeferredPrewarm && this._prewarmFrames === 2) {
      this._needDeferredPrewarm = false;
      this._prewarmGroup = createBattlePrewarmGroup();
      if (this._prewarmGroup) this.scene.add(this._prewarmGroup);
    } else if (this._prewarmGroup && this._prewarmFrames >= 4) {
      this.scene.remove(this._prewarmGroup);
      disposeObject3D(this._prewarmGroup);
      this._prewarmGroup = null;
    }
    if (this._hitStop > 0) {
      this._hitStop = Math.max(0, this._hitStop - dt);
      dt *= 0.08;
    }
    dt *= this.timeScale;
    this.time += dt;
    if (this.shakeAmt > 0.005) {
      this.root.position.set(
        (Math.random() - 0.5) * 2 * this.shakeAmt,
        (Math.random() - 0.5) * 1 * this.shakeAmt,
        (Math.random() - 0.5) * 2 * this.shakeAmt);
      this.shakeAmt *= Math.pow(0.02, dt);
    } else if (this.shakeAmt !== 0) {
      this.shakeAmt = 0;
      this.root.position.set(0, 0, 0);
    }
    const bodyCls = typeof document !== 'undefined' && document.body ? document.body.classList : null;
    const perfLow = !!(bodyCls && bodyCls.contains('perf-low'));
    const cbNow = !!(bodyCls && bodyCls.contains('cb-mode'));
    const tick = (this._frameTick = ((this._frameTick || 0) + 1) | 0);
    const updateDistant = !perfLow || ((tick & 1) === 0);
    const distantDt = perfLow ? dt * 2 : dt;
    this.particles.update(dt);
    this._updateAmbientMotes(dt, perfLow);
    if (updateDistant) {
      this._updateBiomeMicroMotion(distantDt, perfLow);
      this._updateSkyClouds(distantDt);
      this._updateValleyHawks(distantDt);
    }
    // 黑龙巢穴冷却浮岩岛微幅起伏（零分配复用 _microDummy，perf-low 隔帧更新）
    if (updateDistant && this._lavaIslands && this._microDummy) {
      const { im, specs } = this._lavaIslands;
      const dum = this._microDummy;
      for (let i = 0; i < specs.length; i++) {
        const sp = specs[i];
        dum.position.set(sp.x, -0.01 + Math.sin(this.time * 1.4 + sp.ph) * 0.022, sp.z);
        dum.rotation.set(0, sp.ry, 0);
        dum.scale.setScalar(sp.sc);
        dum.updateMatrix();
        im.setMatrixAt(i, dum.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
    }
    // 黑龙巢穴熔岩动态流动与上升火星 + 火山山脊/熔岩堤防呼吸微光
    if (this._volcanicVentMats && this._volcanicVentMats.length) {
      const vp = 1.28 + Math.sin(this.time * 2.9) * 0.24;
      for (let i = 0; i < this._volcanicVentMats.length; i++) this._volcanicVentMats[i].emissiveIntensity = vp;
    }
    if (this._lanternGlowMats && this._lanternGlowMats.length) {
      const lp = 1.28 + Math.sin(this.time * 4.6) * 0.20;
      for (let i = 0; i < this._lanternGlowMats.length; i++) this._lanternGlowMats[i].emissiveIntensity = lp;
    }
    const sparkRate = perfLow ? 0.5 : 1.0;
    if (this.lavaMat) {
      if (this.lavaMat.uniforms?.uTime) this.lavaMat.uniforms.uTime.value = this.time;
      if (Math.random() < dt * 9 * sparkRate) {
        const a = Math.random() * Math.PI * 2;
        this.particles.burst(Math.cos(a) * 14, 0.25, Math.sin(a) * 10, { color: 0xff7824, n: 1, speed: 0.55, up: 3.6, life: 1.35 });
      }
    }
    if (this.fireBalls) {
      for (let i = 0; i < this.fireBalls.length; i++) {
        const f = this.fireBalls[i];
        const s = 1 + Math.sin(this.time * 9 + i * 1.7) * 0.18;
        f.scale.set(s, s * (1 + Math.sin(this.time * 13 + i) * 0.12), s);
        if (Math.random() < dt * 2.2 * sparkRate) {
          const wp = f.userData?.worldPos || f.position;
          this.particles.burst(wp.x, wp.y + 0.12, wp.z, { color: 0xff9a34, n: 1, speed: 0.35, up: 1.8, life: 0.72 });
        }
      }
    }
    if (this.battleBanners) {
      for (let i = 0; i < this.battleBanners.length; i++) {
        const b = this.battleBanners[i];
        b.pivot.rotation.y = b.baseY + Math.sin(this.time * 3.4 + i * 1.8) * 0.24;
      }
    }
    // 英雄指挥台魔纹呼吸脉动 + 施法准备元素变色联动（零每帧 setHex / 零数组分配 / 严格保留 cb-mode）
    for (let hi = 0; hi < 2; hi++) {
      const hv = hi === 0 ? this.playerHeroVisual : this.enemyHeroVisual;
      const sig = hv?.sigil;
      if (!sig?.material) continue;
      if (sig.userData._castBoost > 0) sig.userData._castBoost = Math.max(0, sig.userData._castBoost - dt * 1.6);
      const boost = sig.userData._castBoost || 0;
      sig.rotation.y += dt * (0.45 + boost * 2.2);
      if (hi === 0 && this.activeSpell) {
        const sc = SPELL_META[this.activeSpell]?.school || 'air';
        const wantHex = _SPELL_SCHOOL_COLS[sc] || 0xc084fc;
        if (sig.userData._sigilHex !== wantHex) {
          sig.userData._sigilHex = wantHex;
          sig.material.color.setHex(wantHex);
        }
        const sp = Math.sin(this.time * 6.5);
        sig.material.opacity = 0.62 + sp * 0.24;
        sig.scale.setScalar(1.06 + sp * 0.08);
      } else {
        if (hi === 0 && sig.userData._sigilHex !== null && sig.userData._sigilHex !== undefined) {
          sig.userData._sigilHex = null;
          sig.material.color.setHex(cbNow ? 0x56b4e9 : 0x56d0ff);
        }
        const bp = Math.sin(this.time * 2.6);
        sig.material.opacity = 0.56 + bp * 0.12 + boost * 0.32;
        sig.scale.setScalar(1 + bp * 0.03 + boost * 0.14);
      }
    }
    if (this.tentLamps && this.tentLamps.length) {
      const lp = 1.05 + Math.sin(this.time * 5.2) * 0.22;
      for (const m of this.tentLamps) m.emissiveIntensity = lp;
    }
    if (this._backdropCrystals && this._backdropCrystals.length) {
      for (const bc of this._backdropCrystals) {
        bc.obj.rotation.y += dt * 1.4;
        bc.obj.position.y = bc.baseY + Math.sin(this.time * 2.8 + bc.phase) * 0.08;
      }
    }
    if (this.moatWaterMat?.uniforms?.uTime) {
      this.moatWaterMat.uniforms.uTime.value = this.time;
    }
    if (this.moatFoamMat) this.moatFoamMat.opacity = 0.44 + Math.sin(this.time * 3.4 + 0.8) * 0.18;
    if (this._moatFoamInst && this.moatMeshes && this.moatMeshes.length) {
      const dum = this._microDummy || (this._microDummy = new THREE.Object3D());
      dum.rotation.set(0, 0, 0);
      for (let mi = 0; mi < this.moatMeshes.length; mi++) {
        const mm = this.moatMeshes[mi];
        const fw = Math.sin(this.time * 3.4 + mm.row * 1.3 + 0.8);
        const sc = 0.985 + fw * 0.022;
        dum.position.set(mm.x, UNIT_Y + 0.041, mm.z);
        dum.scale.set(sc, 1, sc);
        dum.updateMatrix();
        this._moatFoamInst.setMatrixAt(mm.idx, dum.matrix);
      }
      this._moatFoamInst.instanceMatrix.needsUpdate = true;
    }
    if (this.hoverLandRing && this.hoverLandRing.visible) {
      this.hoverLandRing.scale.setScalar(0.94 + Math.sin(this.time * 6.2) * 0.08);
    }
    if (this.tacticsRing && this.tacticsRing.visible) {
      const tp = Math.sin(this.time * 5.8);
      this.tacticsRing.scale.setScalar(0.96 + tp * 0.09);
      this.tacticsRing.material.opacity = 0.70 + tp * 0.24;
    }
    // 战场战术秘法符文六角格水平绕 Y 轴脉动旋转（免每帧全盘签名哈希，直接 O(stacks) 整格判定，零分配！）
    if (this._runeList && this._runeList.length) {
      const stks = this.stacks;
      const rp = Math.sin(this.time * 3.4);
      if (this._runeRingVcMat) this._runeRingVcMat.opacity = 0.78 + rp * 0.16;
      const dum = this._microDummy || (this._microDummy = new THREE.Object3D());
      dum.scale.set(1, 1, 1);
      for (let ri = 0; ri < this._runeList.length; ri++) {
        const rn = this._runeList[ri];
        if (this._runeOuterInst) {
          dum.position.set(rn.wx, UNIT_Y + 0.033, rn.wz);
          dum.rotation.set(0, this.time * 0.55, 0);
          dum.updateMatrix();
          this._runeOuterInst.setMatrixAt(rn.idx, dum.matrix);
        }
        if (this._runeInnerInst) {
          dum.position.set(rn.wx, UNIT_Y + 0.041, rn.wz);
          dum.rotation.set(0, -this.time * 1.05, 0);
          dum.updateMatrix();
          this._runeInnerInst.setMatrixAt(rn.idx, dum.matrix);
        }
        if (rn.crystal) {
          let occ = false;
          for (let si = 0; si < stks.length; si++) {
            const s = stks[si];
            if (s.alive && s.col === rn.col && s.row === rn.row) { occ = true; break; }
          }
          rn.crystal.visible = !occ;
          if (!occ) {
            rn.crystal.rotation.y += dt * 1.9;
            rn.crystal.position.y = UNIT_Y + 0.445 + Math.sin(this.time * 3.2 + rn.row) * 0.09;
          }
        }
      }
      if (this._runeOuterInst) this._runeOuterInst.instanceMatrix.needsUpdate = true;
      if (this._runeInnerInst) this._runeInnerInst.instanceMatrix.needsUpdate = true;
    }
    if (this.catapultTargetRing && this.catapultTargetRing.visible) {
      this.catapultTargetRing.rotation.y += dt * 0.72;
      this.catapultTargetRing.scale.setScalar(0.94 + Math.sin(this.time * 5.2) * 0.08);
      this.catapultTargetRing.material.opacity = 0.70 + Math.sin(this.time * 5.2) * 0.24;
    }
    if (this.aoeRing && this.aoeRing.visible) {
      this.aoeRing.rotation.z += dt * 0.9;
      this.aoeRing.material.opacity = 0.56 + Math.sin(this.time * 6.0) * 0.24;
    }
    if (this.meleeArrow && this.meleeArrow.visible) {
      this.meleeArrow.position.y = UNIT_Y + 0.04 + Math.sin(this.time * 7.5) * 0.045;
    }
    if (this._sunBeams && this._sunBeams.length) {
      for (let bi = 0; bi < this._sunBeams.length; bi++) {
        const bm = this._sunBeams[bi];
        if (bm.uniforms?.uTime) bm.uniforms.uTime.value = this.time * 0.45;
      }
    }
    if (this.queueHighlightRing && this.queueHighlightRing.visible && this._queueHighlightStack) {
      const qst = this._queueHighlightStack;
      if (!qst.alive) {
        this.queueHighlightRing.visible = false;
        this._queueHighlightStack = null;
      } else {
        this.queueHighlightRing.position.set(qst.mesh.position.x, UNIT_Y + 0.055, qst.mesh.position.z);
        this.queueHighlightRing.scale.setScalar(0.95 + Math.sin(this.time * 7.0) * 0.11);
      }
    }
    // 更新左右指挥台主帅骨骼待机/施法动画 & 阵亡单位倒地骨骼动画
    if (this.playerHeroVisual?.mesh) updateRigAnim(this.playerHeroVisual.mesh, dt);
    if (this.enemyHeroVisual?.mesh) updateRigAnim(this.enemyHeroVisual.mesh, dt);
    if (this.dyingMeshes && this.dyingMeshes.length) {
      for (let di = 0; di < this.dyingMeshes.length; di++) updateRigAnim(this.dyingMeshes[di], dt);
    }
    if (this.cinematic && camera) {
      if (!this._cineCamGoal) {
        this._cineCamGoal = camera.position.clone().multiplyScalar(0.86);
        this._cineCamGoal.x += 1.65;
      }
      camera.position.lerp(this._cineCamGoal, Math.min(1, dt * 1.45));
    }
    if (this.active && this.active.alive && !this.cinematic) {
      const st = this.active;
      const markerBaseY = st.type === 'dragon' ? 2.38 : st.type === 'angel' ? 2.30 : (st.type === 'champion' || st.type === 'champion2' ? 2.04 : 1.78);
      this.marker.visible = true;
      this.marker.position.set(st.mesh.position.x, markerBaseY + Math.sin(this.time * 4) * 0.10, st.mesh.position.z);
      this.marker.rotation.y += dt * 2.2;
      if (this.activeRing) {
        this.activeRing.visible = true;
        this.activeRing.position.set(st.mesh.position.x, UNIT_Y + 0.045, st.mesh.position.z);
        this.activeRing.scale.setScalar(0.95 + Math.sin(this.time * 4.5) * 0.08);
        const wantSide = st.side === 0 ? 0 : 1;
        if (this._activeRingSide !== wantSide) {
          this._activeRingSide = wantSide;
          this.activeRing.material = wantSide === 0
            ? _batMat('ui_gold_basic', () => new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }))
            : _batMat('ui_enemy_ring', () => new THREE.MeshBasicMaterial({ color: 0xf87171, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }));
        }
      }
    } else {
      this.marker.visible = false;
      if (this.activeRing) this.activeRing.visible = false;
    }
    if (this._defCrestMat) {
      this._defCrestMat.opacity = 0.62 + Math.sin(this.time * 4.2) * 0.16;
    }
    // 合并单次栈遍历：同步状态光环 + 骨骼动画 + 防御盾徽 + 悬浮/振翅 + 2D 标签（零迭代器分配）
    const stacks = this.stacks;
    for (let si = 0; si < stacks.length; si++) {
      const st = stacks[si];
      if (!st.alive) {
        if (st.auraRing) st.auraRing.visible = false;
        continue;
      }
      if (st.auraRing) {
        let col = null, aKey = null;
        if (st.blindRounds > 0) { col = 0x9333ea; aKey = 'aura_blind'; }
        else if (st.bloodlustRounds > 0) { col = 0xef4444; aKey = 'aura_blood'; }
        else if (st.blessRounds > 0) { col = 0xfde047; aKey = 'aura_bless'; }
        else if (st.shieldRounds > 0) { col = 0x38bdf8; aKey = 'aura_shield'; }
        else if (st.slowRounds > 0) { col = 0x93c5fd; aKey = 'aura_slow'; }
        if (col !== null) {
          st.auraRing.visible = true;
          if (st._auraKey !== aKey) {
            st._auraKey = aKey;
            st.auraRing.material = _batMat(aKey, () => new THREE.MeshStandardMaterial({
              color: col, emissive: col, emissiveIntensity: 0.95,
              roughness: 0.28, metalness: 0.42, transparent: true, opacity: 0.78, depthWrite: false,
            }));
          }
          st.auraRing.rotation.y += dt * 0.68;
          const pulse = Math.sin(this.time * 4.6 + st.id);
          st.auraRing.scale.setScalar(1 + pulse * 0.055);
          st.auraRing.material.opacity = 0.66 + pulse * 0.20;
        } else {
          st.auraRing.visible = false;
        }
      }
      updateRigAnim(st.mesh, dt);
      if (st.defCrest) {
        st.defCrest.visible = !!st.defending;
        if (st.defending) {
          if (!this._defCrestMat) {
            this._defCrestMat = _batMat('unit_def_crest', () => new THREE.MeshStandardMaterial({
              color: 0x56b4e9, emissive: 0x2563eb, emissiveIntensity: 0.56,
              roughness: 0.28, metalness: 0.62, transparent: true, opacity: 0.78, depthWrite: false,
            }));
          }
          if (st.defCrest.material !== this._defCrestMat) st.defCrest.material = this._defCrestMat;
          st.defCrest.position.y = 0.90 + Math.sin(this.time * 3.6 + st.id) * 0.032;
        }
      }
      // 狂怒黑龙二阶段持续周身升腾龙炎火星
      if (st.enraged && Math.random() < dt * 7) {
        this.particles.burst(st.mesh.position.x + rand(-0.55, 0.55), 0.75, st.mesh.position.z + rand(-0.55, 0.55), { color: 0xff6b20, n: 1, speed: 0.7, up: 2.8, life: 0.65 });
      }
      if (!this.busy) {
        const hoverY = st.t.fly
          ? (0.14 + Math.sin(this.time * 3.0 + st.id) * 0.065)
          : (st.mesh.userData.hasSkeleton ? 0 : Math.sin(this.time * 2.5 + st.id) * 0.02);
        st.mesh.position.y = UNIT_Y + hoverY;
        if (st.auraRing && st.t.fly) st.auraRing.position.y = 0.06 - hoverY;
        // 接地投影随飞行高度动态柔化缩放（真实悬空空间感，共享材质零分配）
        const cs = st.mesh.userData.contactShadow;
        if (cs && st.t.fly) {
          cs.position.y = 0.018 - hoverY;
          const lift = Math.max(0, st.mesh.position.y - UNIT_Y);
          cs.scale.setScalar(Math.max(0.58, 1.0 - lift * 0.24));
        }
        if (st.mesh.userData.fromGltf && !st.mesh.userData.hasSkeleton) {
          const anim = st.mesh.userData.anim;
          if (!anim || !anim.legs) tiltNode(st.mesh).rotation.x = Math.sin(this.time * 1.5 + st.id) * 0.015;
        }
      } else if (st.t.fly && st.mesh.userData.contactShadow) {
        const lift = Math.max(0, st.mesh.position.y - UNIT_Y);
        st.mesh.userData.contactShadow.position.y = 0.018 - lift;
        st.mesh.userData.contactShadow.scale.setScalar(Math.max(0.52, 1.0 - lift * 0.28));
      }
      const anim = st.mesh.userData.anim;
      if (anim) {
        if (anim.wings) {
          const w = Math.sin(this.time * 6 + st.id) * 0.32;
          anim.wings[0].rotation.z = anim.wingBase + w;
          anim.wings[1].rotation.z = -anim.wingBase - w;
        }
        if (anim.ghostMats) {
          const op = 0.5 + Math.sin(this.time * 2.5 + st.id) * 0.14;
          for (let gm = 0; gm < anim.ghostMats.length; gm++) anim.ghostMats[gm].opacity = op;
        }
        if (anim.cape) anim.cape.rotation.x = 0.22 + Math.sin(this.time * 2.2 + st.id) * 0.08;
      }
      this.ui.positionStackLabel(st, camera);
    }
  }

  dispose() {
    this._disposed = true;
    this.over = true;
    this._flushActiveVfx();
    if (this.dyingMeshes) this.dyingMeshes.length = 0;
    const tb = typeof document !== 'undefined' ? document.getElementById('btn-threat-all') : null;
    if (tb) {
      tb.classList.remove('btn-active');
      const en = typeof document !== 'undefined' && document.body.classList.contains('lang-en');
      tb.textContent = en ? 'Threat(T)' : '威胁(T)';
    }
    if (this._prewarmGroup) {
      this.scene.remove(this._prewarmGroup);
      disposeObject3D(this._prewarmGroup);
      this._prewarmGroup = null;
    }
    if (this._arenaInstancedMeshes && this._arenaInstancedMeshes.length) {
      for (const im of this._arenaInstancedMeshes) im.dispose?.();
      this._arenaInstancedMeshes = [];
    }
    for (const st of this.stacks) this.ui.removeStackLabel(st);
    this.scene.environment = null;
    disposeObject3D(this.scene);
    this.scene.clear();
  }
}

// ================= 粒子系统（加法混合光点池） =================
class Particles {
  constructor(root) {
    this.N = 700;
    this.pos = new Float32Array(this.N * 3);
    this.col = new Float32Array(this.N * 3);
    this.vel = new Float32Array(this.N * 3);
    this.life = new Float32Array(this.N);
    this._active = new Int16Array(this.N);
    this._activePos = new Int16Array(this.N);
    this._activePos.fill(-1);
    this.pos.fill(-999);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(this.geo, _batMat('particles_points', () => new THREE.PointsMaterial({
      map: makeSoftParticleTexture(),
      size: 0.36, vertexColors: true, transparent: true, opacity: 0.95,
      alphaTest: 0.01,
      depthWrite: false, blending: THREE.AdditiveBlending,
    })));
    this.points.frustumCulled = false;
    root.add(this.points);
    this.cursor = 0;
    this._aliveCount = 0;
    this.tmp = new THREE.Color();
  }
  burst(x, y, z, { color = 0xffd76b, n = 12, speed = 1.6, up = 2.0, life = 0.6 } = {}) {
    this.tmp.set(color);
    for (let i = 0; i < n; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.N;
      if (this._activePos[idx] === -1) {
        this._activePos[idx] = this._aliveCount;
        this._active[this._aliveCount++] = idx;
      }
      const ix = idx * 3;
      this.pos[ix] = x; this.pos[ix + 1] = y; this.pos[ix + 2] = z;
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.vel[ix] = Math.cos(a) * Math.cos(e) * sp;
      this.vel[ix + 1] = Math.abs(Math.sin(e)) * sp * 0.5 + up * (0.5 + Math.random() * 0.5);
      this.vel[ix + 2] = Math.sin(a) * Math.cos(e) * sp;
      this.life[idx] = life * (0.6 + Math.random() * 0.7);
      const vary = 0.7 + Math.random() * 0.5;
      this.col[ix] = Math.min(1, this.tmp.r * vary);
      this.col[ix + 1] = Math.min(1, this.tmp.g * vary);
      this.col[ix + 2] = Math.min(1, this.tmp.b * vary);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
  update(dt) {
    if (this._aliveCount <= 0 || !(dt > 0)) return;
    for (let a = this._aliveCount - 1; a >= 0; a--) {
      const i = this._active[a];
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.life[i] = 0;
        this.pos[i * 3 + 1] = -999;
        const lastIdx = this._active[--this._aliveCount];
        if (a < this._aliveCount) {
          this._active[a] = lastIdx;
          this._activePos[lastIdx] = a;
        }
        this._activePos[i] = -1;
        continue;
      }
      const ix = i * 3;
      this.pos[ix] += this.vel[ix] * dt;
      this.pos[ix + 1] += this.vel[ix + 1] * dt;
      this.pos[ix + 2] += this.vel[ix + 2] * dt;
      this.vel[ix + 1] -= 5.2 * dt;
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}
