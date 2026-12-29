// ================= Steam 级六边形回合制战术战场 =================
import * as THREE from 'three';
import { UNITS, BATTLE, SPELLS } from './config.js';
import { DIFF, damageCoef } from './difficulty.js';
import { hexToWorld, hexNeighbors, hexDistance, Tweens, easeLinear, easeOut, rand, randInt, clamp, sfx, disposeObject3D, tiltNode } from './utils.js';
import { createUnit, createHero, makeObstacle, makeTree } from './assets/factory.js';
import { makeBallistaModel, makeFirstAidTentModel, makeAmmoCartModel } from './models.js';
import { playRigAnim, setRigBaseLoop, updateRigAnim } from './assets/rigging.js';
import { makeDetailTexture, makeCloudSprite, makeSoftParticleTexture, makeHexTileTexture, makeBattleDecalTexture, makeNaturalRockTexture } from './textures.js';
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

const key = (c, r) => c + ',' + r;
const OX = (BC - 1) * 1.5 / 2;
const OZ = ((BR - 1) + 0.5) * Math.sqrt(3) / 2;

const PLAYER_SLOTS = [[0, 4], [0, 2], [0, 6], [1, 3], [1, 5], [0, 1], [0, 7]];
const ENEMY_SLOTS  = [[12, 4], [12, 2], [12, 6], [11, 3], [11, 5], [12, 1], [12, 7]];

let STACK_ID = 1;
let _sharedDecalGeo = null;
let _sharedSpellOrbGeo = null;
let _sharedImpactRingGeo = null;
let _sharedHaloTorusGeo = null;
let _sharedBeamGeo = null;
let _sharedArrowGeos = null;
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
    _sharedSpellOrbGeo = new THREE.SphereGeometry(0.24, 10, 8);
    _sharedSpellOrbGeo.userData.shared = true;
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
    const shaft = new THREE.CylinderGeometry(0.028, 0.028, 0.72, 6);
    shaft.rotateX(Math.PI / 2);
    shaft.userData.shared = true;
    const tip = new THREE.ConeGeometry(0.065, 0.2, 6);
    tip.rotateX(Math.PI / 2);
    tip.userData.shared = true;
    const trail = new THREE.ConeGeometry(0.068, 0.68, 5);
    trail.rotateX(-Math.PI / 2);
    trail.userData.shared = true;
    const fletch = new THREE.PlaneGeometry(0.14, 0.22);
    fletch.userData.shared = true;
    _sharedArrowGeos = { shaft, tip, trail, fletch };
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
      Tweens.delay(this.dur(0.25), () => this.aiAct(this.active));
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
    const p = hexToWorld(col, row);
    return { x: p.x - OX, z: p.z - OZ };
  }

  buildField() {
    this.root = new THREE.Group();
    this.scene.add(this.root);
    const s = this.root;
    this.shakeAmt = 0;
    this.particles = new Particles(s);

    const sc = this.scene;
    const th = this.theme;
    sc.background = new THREE.Color(th.fog);
    sc.fog = new THREE.Fog(th.fog, 42, 120);

    // 大气天空穹顶
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(130, 24, 12),
      makeAtmosphereSkyMaterial(th.skyTop, th.skyHor, th.sunCol)
    );
    sky.frustumCulled = false;
    sc.add(sky);

    // 远景环形云朵（严格位于相机活动球外，绝不遮挡战场）
    for (let i = 0; i < 6; i++) {
      const cloud = makeCloudSprite();
      const s2 = rand(10, 16);
      cloud.scale.set(s2, s2 * 0.5, 1);
      const ang = (i / 6) * Math.PI * 2 + rand(-0.35, 0.35);
      const rad = rand(48, 72);
      cloud.position.set(Math.cos(ang) * rad, rand(22, 34), Math.sin(ang) * rad);
      cloud.renderOrder = -1;
      if (cloud.material) {
        cloud.material.depthWrite = false;
        if (th.lava) cloud.material.color.setHex(0x8a483c);
      }
      sc.add(cloud);
    }

    sc.add(new THREE.HemisphereLight(th.lava ? 0xffb080 : 0xdff0ff, th.lava ? 0x3b120e : 0x304c2c, 1.05));
    const sun = new THREE.DirectionalLight(th.sunCol || 0xfff2d8, th.sunI || 1.65);
    sun.position.set(18, 30, 12);
    sun.castShadow = this.shadows;
    sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, far: 85 });
    sun.shadow.bias = -0.0005;
    sc.add(sun);
    // 商业级轮廓背光 Rim Light（不投阴影零开销，勾勒黑龙/重甲骑士金属边光）
    const rim = new THREE.DirectionalLight(th.lava ? 0xff7b42 : 0x9ecaff, th.lava ? 0.85 : 0.65);
    rim.position.set(-20, 16, -22);
    sc.add(rim);

    // 宽广外围地景平面（含手绘地表纹理，告别单调纯色平板）
    const outerGround = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140, 1, 1),
      new THREE.MeshStandardMaterial({
        color: th.lava ? 0x261212 : th.ground,
        map: makeDetailTexture(48),
        roughness: 0.94, metalness: 0.0,
      })
    );
    outerGround.rotation.x = -Math.PI / 2;
    outerGround.position.y = -0.25;
    s.add(outerGround);

    // 核心战场地面（加宽容纳左右英雄指挥高台，零穿模）
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 26, 1, 1),
      new THREE.MeshStandardMaterial({
        color: th.ground, map: makeDetailTexture(22),
        roughness: 0.90, metalness: 0.0,
      })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.02;
    ground.receiveShadow = true;
    s.add(ground);

    // 远景丘陵环带 + 地貌远景轮廓山脉（大幅增强战场史诗纵深感）
    const hillMat = new THREE.MeshStandardMaterial({ color: th.lava ? 0x3b1d1d : th.ground, roughness: 0.92, metalness: 0.02, envMapIntensity: 0.35 });
    const farPeakMat = new THREE.MeshStandardMaterial({
      color: th.lava ? 0x2c1418 : (this.themeKey === 'waste' ? 0x7a5c3c : 0x35505e),
      roughness: 0.95, metalness: 0.0, envMapIntensity: 0.28,
    });
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * Math.PI * 2;
      const dist = rand(26, 36);
      const r = rand(4.5, 9.5);
      const h = rand(2.2, 5.2);
      const hill = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), hillMat);
      hill.position.set(Math.cos(ang) * dist, h * 0.35 - 0.5, Math.sin(ang) * dist);
      s.add(hill);
    }
    // 远方山脊剪影环（仅在后景与两侧，绝不挡镜头）
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI * 0.95 + (i / 11) * Math.PI * 0.9; // 集中在战场北侧/东西两侧背景
      const dist = rand(42, 54);
      const r = rand(9, 15);
      const h = rand(7.5, 13.5);
      const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), farPeakMat);
      peak.position.set(Math.cos(ang) * dist, h * 0.42 - 1.0, Math.sin(ang) * dist);
      peak.rotation.y = rand(0, Math.PI);
      s.add(peak);
    }

    // 六边形倒角棋盘（InstancedMesh + 微浮雕棋盘表面纹理）
    const HEX_Y = 0.0;
    const hexShape = new THREE.Shape();
    const HEX_R = 0.94;
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = Math.cos(a) * HEX_R, py = Math.sin(a) * HEX_R;
      if (i === 0) hexShape.moveTo(px, py); else hexShape.lineTo(px, py);
    }
    hexShape.closePath();
    const hexGeo = new THREE.ExtrudeGeometry(hexShape, {
      depth: 0.11, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.032, bevelSegments: 3, curveSegments: 1,
    });
    hexGeo.rotateX(-Math.PI / 2);
    hexGeo.translate(0, 0.02, 0);
    hexGeo.computeVertexNormals();

    const cA = new THREE.Color(th.hexA), cB = new THREE.Color(th.hexB);
    this.hexBC = BR;
    this.hexInst = new THREE.InstancedMesh(hexGeo,
      new THREE.MeshStandardMaterial({
        color: 0xffffff, map: makeHexTileTexture(), roughness: 0.80, metalness: 0.05,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      }), BC * BR);
    this.hexInst.receiveShadow = true;
    this.hexInst.castShadow = false;
    this.hexBaseColor = [];
    const _dummy = new THREE.Object3D();
    const edgeY = 0.145;
    const edgePos = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      edgePos.push(Math.cos(a) * 0.91, edgeY, Math.sin(a) * 0.91);
    }
    const allEdge = [];
    for (let c = 0; c < BC; c++) {
      for (let r = 0; r < BR; r++) {
        const id = c * BR + r;
        const w = this.hexWorld(c, r);
        _dummy.position.set(w.x, HEX_Y, w.z);
        _dummy.updateMatrix();
        this.hexInst.setMatrixAt(id, _dummy.matrix);
        const base = (c + r) % 2 ? cA : cB;
        this.hexBaseColor[id] = base.clone();
        this.hexInst.setColorAt(id, base);
        for (let i = 0; i < 6; i++) {
          const j = (i + 1) % 6;
          allEdge.push(edgePos[i * 3] + w.x, edgePos[i * 3 + 1], edgePos[i * 3 + 2] + w.z);
          allEdge.push(edgePos[j * 3] + w.x, edgePos[j * 3 + 1], edgePos[j * 3 + 2] + w.z);
        }
      }
    }
    this.hexInst.instanceMatrix.needsUpdate = true;
    this.hexInst.instanceColor.needsUpdate = true;
    this.hexInst.userData.hexField = true;
    s.add(this.hexInst);

    const edgeGeo = new THREE.BufferGeometry();
    edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(allEdge, 3));
    const edges = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({
      color: th.lava ? 0x6b281c : 0x182b18, transparent: true, opacity: 0.48, depthWrite: false,
    }));
    s.add(edges);

    // 战场边缘装饰（围栏 / 火盆 / 熔岩护城河 / 攻城城墙与箭塔 / 五大地貌专属史诗背景）
    this.buildArenaDeco(s);
    this._buildBiomeBackdrop(s);
    this.buildHeroPedestals(s);
    this.buildWarMachines(s);
    this._initAmbientMotes(s);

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
        s.add(ob);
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
        const grp = new THREE.Group();
        grp.position.set(w.x, UNIT_Y + 0.025, w.z);
        const darkHalo = new THREE.Mesh(
          new THREE.RingGeometry(0.48, 0.76, 6),
          new THREE.MeshBasicMaterial({ color: 0x0b0e16, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
        );
        darkHalo.rotation.x = -Math.PI / 2;
        const outer = new THREE.Mesh(
          new THREE.RingGeometry(0.54, 0.72, 6),
          new THREE.MeshBasicMaterial({ color: rd.color, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false })
        );
        outer.rotation.x = -Math.PI / 2;
        outer.position.y = 0.008;
        const inner = new THREE.Mesh(
          new THREE.RingGeometry(0.22, 0.36, 6),
          new THREE.MeshBasicMaterial({ color: rd.inner, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })
        );
        inner.rotation.x = -Math.PI / 2;
        inner.position.y = 0.016;
        const core = new THREE.Mesh(
          new THREE.CircleGeometry(0.22, 6),
          new THREE.MeshBasicMaterial({ color: rd.inner, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
        );
        core.rotation.x = -Math.PI / 2;
        core.position.y = 0.012;
        const crystal = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.18, 0),
          new THREE.MeshBasicMaterial({ color: rd.inner, transparent: true, opacity: 0.9 })
        );
        crystal.position.y = 0.44;
        grp.add(darkHalo, outer, inner, core, crystal);
        s.add(grp);
        this.runeHexes.set(key(rc, rr), { ...rd, col: rc, row: rr, grp, outer, inner, core, crystal });
      }
    }

    // 周围景观树 / 黑曜石尖峰（严格避开外景营帐/符文石/神庙柱廊/熔岩峭壁，绝不穿模！）
    const zones = this._backdropZones || [];
    for (let i = 0; i < th.trees; i++) {
      const ang = (i / th.trees) * Math.PI * 2;
      let rx = Math.cos(ang) * (14.5 + Math.random() * 4.5);
      let rz = Math.sin(ang) * (10.2 + Math.random() * 3.5);
      let blocked = false;
      for (const z of zones) {
        if (Math.hypot(rx - z.x, rz - z.z) < (z.r || 3.8)) { blocked = true; break; }
      }
      if (blocked) continue;
      const t = makeTree();
      t.position.set(rx, -0.05, rz);
      t.scale.setScalar(1.05 + Math.random() * 0.78);
      s.add(t);
    }
    if (th.lava) {
      // 黑龙火山巢穴：动态熔岩裂纹护城沟 + 暖橙火山点光源 + 黑曜石尖峰
      const lavaMat = makeLavaMaterial();
      this.lavaMat = lavaMat;
      const LW = OX + 4.4, LD = OZ + 2.5;
      const addLavaBand = (w, d, x, z) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lavaMat);
        m.rotation.x = -Math.PI / 2;
        m.position.set(x, 0.01, z);
        s.add(m);
      };
      addLavaBand(LW * 2 + 4.8, 2.2, 0, -LD - 1.1);
      addLavaBand(LW * 2 + 4.8, 2.2, 0, LD + 1.1);
      addLavaBand(2.2, LD * 2 + 4.4, -LW - 1.1, 0);
      addLavaBand(2.2, LD * 2 + 4.4, LW + 1.1, 0);
      const lavaLight = new THREE.PointLight(0xff6b2b, 2.2, 32);
      lavaLight.position.set(4, 3.8, 0);
      s.add(lavaLight);
      // 火山黑曜石玄武岩尖峰群（带底部熔岩反光与阶梯簇岩，告别纯黑单锥！）
      const obsMat = new THREE.MeshStandardMaterial({
        color: 0x4c363a, roughness: 0.86, metalness: 0.12,
        emissive: 0x61190a, emissiveIntensity: 0.34, envMapIntensity: 0.45,
      });
      const emberBaseMat = new THREE.MeshBasicMaterial({ color: 0xff6b20, transparent: true, opacity: 0.72 });
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const distX = rand(18.5, 23), distZ = rand(13.2, 16.5);
        const h = rand(3.2, 6.2), r = rand(0.85, 1.45);
        const cg = new THREE.Group();
        cg.position.set(Math.cos(ang) * distX, -0.2, Math.sin(ang) * distZ);
        const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), obsMat);
        mainSpire.position.y = h * 0.45;
        mainSpire.rotation.set(rand(-0.12, 0.12), rand(0, 3), rand(-0.18, 0.18));
        const sideSpire = new THREE.Mesh(new THREE.ConeGeometry(r * 0.62, h * 0.58, 5), obsMat);
        sideSpire.position.set(r * 0.55, h * 0.25, r * 0.25);
        sideSpire.rotation.z = -0.32;
        const baseGlow = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r * 1.15, 0.35, 6), emberBaseMat);
        baseGlow.position.y = 0.15;
        cg.add(mainSpire, sideSpire, baseGlow);
        s.add(cg);
      }
    }

    // 主动单位旋转菱形金标 + 脚下呼吸金光环（精巧克制且随高大兵种自动抬高，绝不遮挡天使光环/黑龙龙角）
    this.marker = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: 0xffdf70 })
    );
    this.marker.scale.set(0.85, 1.35, 0.85);
    this.marker.visible = false;
    s.add(this.marker);
    this.activeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.80, 28),
      new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false })
    );
    this.activeRing.rotation.x = -Math.PI / 2;
    this.activeRing.visible = false;
    s.add(this.activeRing);

    // 战场悬停路径方向箭池（升级为 3D 方向金箭 + 落点战术光环）
    this.hoverPathDots = [];
    const hpGeo = new THREE.ConeGeometry(0.20, 0.54, 4);
    hpGeo.rotateX(Math.PI / 2);
    const hpMat = new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.94 });
    for (let i = 0; i < 16; i++) {
      const d = new THREE.Mesh(hpGeo, hpMat);
      d.scale.set(1.0, 0.42, 1.0);
      d.visible = false;
      s.add(d);
      this.hoverPathDots.push(d);
    }
    this.hoverLandRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.72, 6),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })
    );
    this.hoverLandRing.rotation.x = -Math.PI / 2;
    this.hoverLandRing.visible = false;
    s.add(this.hoverLandRing);
    // 3D 定向近战切入剑锋指示箭（悬停可攻击敌军时在精确切入格指向敌军）
    this.meleeArrow = new THREE.Group();
    const arrowMat = new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.92 });
    const aShaft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.56), arrowMat);
    aShaft.position.set(0, 0.24, 0.20);
    const aTip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.36, 4), arrowMat);
    aTip.rotation.x = Math.PI / 2;
    aTip.rotation.y = Math.PI / 4;
    aTip.position.set(0, 0.24, 0.62);
    this.meleeArrow.add(aShaft, aTip);
    this.meleeArrow.visible = false;
    s.add(this.meleeArrow);
    // 3D 范围法术轰炸指示环（悬停火球/陨石/寒冰/火海时脉动标定爆炸边界）
    this.aoeRing = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.32, 36),
      new THREE.MeshBasicMaterial({ color: 0xff6b2b, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false })
    );
    this.aoeRing.rotation.x = -Math.PI / 2;
    this.aoeRing.visible = false;
    s.add(this.aoeRing);
    // 行动条悬停 3D 联动定位光环（悬停 #queue 任意兵种芯片时即时照亮战场对应 3D 部队）
    this.queueHighlightRing = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 0.98, 28),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    this.queueHighlightRing.rotation.x = -Math.PI / 2;
    this.queueHighlightRing.visible = false;
    s.add(this.queueHighlightRing);
    // 战前战术换位选中高光六角环（外径大于所有兵种阵营光环，确保重骑/圣殿天使选中时清晰可见）
    this.tacticsRing = new THREE.Mesh(
      new THREE.RingGeometry(0.84, 1.04, 6),
      new THREE.MeshBasicMaterial({ color: 0x10f9a8, transparent: true, opacity: 0.95, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.tacticsRing.rotation.x = -Math.PI / 2;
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
    this.queueHighlightRing.material.color.setHex(st.side === 0 ? 0x38bdf8 : 0xf43f5e);
    this.queueHighlightRing.position.set(st.mesh.position.x, UNIT_Y + 0.055, st.mesh.position.z);
    this.queueHighlightRing.visible = true;
  }

  /** 5 大战场专属史诗外景叙事建筑（森林圣光丁达尔光柱 / 草原锦标赛营帐与远山城堡 / 荒漠神庙断柱廊 / 黑龙岩浆瀑布峭壁 / 攻城盾墙军械） */
  _buildBiomeBackdrop(s) {
    this._sunBeams = [];
    this._backdropZones = [];
    const stoneTex = getStoneTexture('#968b7c', '#544d44');
    const stoneMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xd6cfc2, roughness: 0.90, metalness: 0.03, envMapIntensity: 0.38 });
    const woodMat = new THREE.MeshStandardMaterial({ map: getWoodTexture(), color: 0xb8966e, roughness: 0.88, envMapIntensity: 0.38 });

    if (this.themeKey === 'forest') {
      // 古林战场：4 道斜射林冠的金色体积丁达尔阳光柱 + 苔藓符文古石
      for (const [bx, bz, tilt] of [[-9.5, -9.8, 0.24], [-2.5, -10.5, 0.20], [5.0, -10.2, 0.22], [11.0, -9.2, 0.26]]) {
        const bmMat = makeGrailBeamMaterial(0xfff1a8, 0.24);
        const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.85, 16, 12, 1, true), bmMat);
        beam.position.set(bx, 7.2, bz);
        beam.rotation.z = -tilt;
        beam.rotation.x = 0.14;
        s.add(beam);
        this._sunBeams.push(bmMat);
      }
      const runeMat = new THREE.MeshStandardMaterial({ color: 0x5eead4, emissive: 0x14b8a6, emissiveIntensity: 0.9, roughness: 0.4 });
      for (const [rx, rz] of [[-12.5, -10.2], [12.5, -10.2]]) {
        this._backdropZones.push({ x: rx, z: rz, r: 3.6 });
        const monolith = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.8, 0.6), stoneMat);
        monolith.position.set(rx, 1.3, rz); monolith.rotation.y = rx < 0 ? 0.3 : -0.3; s.add(monolith);
        const rune = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), runeMat);
        rune.position.set(rx, 1.85, rz + 0.34); s.add(rune);
      }
    } else if (this.themeKey === 'grass') {
      // 草原平原：北侧皇家骑士锦标赛营帐（带条纹帷幕、三角战旗与严格避树区）+ 完整取景的远山城堡
      const tentClothMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc4, roughness: 0.86, envMapIntensity: 0.40 });
      const goldFinMat = new THREE.MeshStandardMaterial({ color: 0xe8c04d, metalness: 0.65, roughness: 0.36, envMapIntensity: 0.6 });
      const trimBandMat = new THREE.MeshStandardMaterial({ color: 0xd4a93a, roughness: 0.55, metalness: 0.35, envMapIntensity: 0.5 });
      for (const [tx, tz, col] of [[-10.2, -11.4, 0x2456b8], [10.2, -11.4, 0xa82424]]) {
        this._backdropZones.push({ x: tx, z: tz, r: 4.2 });
        const tg = new THREE.Group();
        tg.position.set(tx, -0.05, tz);
        const body = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.32, 1.55, 8), tentClothMat);
        body.position.y = 0.78; tg.add(body);
        const rMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.74, envMapIntensity: 0.42 });
        const valance = new THREE.Mesh(new THREE.CylinderGeometry(1.36, 1.36, 0.22, 8), rMat);
        valance.position.y = 1.52; tg.add(valance);
        const goldBand = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.04, 6, 16), trimBandMat);
        goldBand.rotation.x = Math.PI / 2; goldBand.position.y = 1.62; tg.add(goldBand);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(1.48, 1.48, 8), rMat);
        roof.position.y = 2.34; tg.add(roof);
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.95, 6), goldFinMat);
        pole.position.y = 3.45; tg.add(pole);
        const pen = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.28), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: 0.7 }));
        pen.position.set(0.38, 3.74, 0); tg.add(pen);
        s.add(tg);
      }
      // 远景山脊城堡剪影（前移至 z=-24 完整框入视野不裁顶）
      const farKeep = new THREE.Group();
      farKeep.position.set(0, 0.55, -24.5);
      farKeep.scale.setScalar(0.78);
      const keepSilMat = new THREE.MeshStandardMaterial({ color: 0x647a8e, roughness: 0.94, envMapIntensity: 0.25 });
      const keepRoofSil = new THREE.MeshStandardMaterial({ color: 0x3b5878, roughness: 0.85, envMapIntensity: 0.28 });
      const kBody = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.6, 2.8), keepSilMat);
      kBody.position.y = 1.8; farKeep.add(kBody);
      for (const kx of [-2.8, 0, 2.8]) {
        const th = kx === 0 ? 5.6 : 4.4;
        const kt = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.82, th, 8), keepSilMat);
        kt.position.set(kx, th * 0.5, 0); farKeep.add(kt);
        const kr = new THREE.Mesh(new THREE.ConeGeometry(0.98, 1.65, 8), keepRoofSil);
        kr.position.set(kx, th + 0.8, 0); farKeep.add(kr);
      }
      s.add(farKeep);
    } else if (this.themeKey === 'waste') {
      // 焦土荒漠：风化上古神庙断柱廊与斜立石门（复用共享自然岩贴图 + 材质暖砂染色，零额外纹理增长）
      const sandStone = new THREE.MeshStandardMaterial({ map: makeNaturalRockTexture('#8e948c', '#545b54'), color: 0xe6cfa4, roughness: 0.90, envMapIntensity: 0.42 });
      for (let i = 0; i < 6; i++) {
        const px = -12.5 + i * 5.0;
        this._backdropZones.push({ x: px, z: -11.8, r: 3.4 });
        const ph = (i % 2 === 0) ? 3.8 : 2.5;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, ph, 8), sandStone);
        col.position.set(px, ph * 0.5 - 0.05, -11.8);
        if (i === 3) col.rotation.z = 0.14;
        s.add(col);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.28, 1.05), sandStone);
        cap.position.set(px, ph + 0.05, -11.8); s.add(cap);
      }
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.48, 0.92), sandStone);
      lintel.position.set(-10.0, 4.05, -11.8); s.add(lintel);
    } else if (this.themeKey === 'dragon' || this.theme.lava) {
      // 黑龙巢穴：两侧玄武岩熔岩拱门峭壁 + 贴合岩坡直泻入河的熔岩瀑布与飞溅熔池（复用共享自然岩贴图，零额外纹理增长！）
      const cliffTex = makeNaturalRockTexture('#8e948c', '#545b54');
      const cliffMat = new THREE.MeshStandardMaterial({ map: cliffTex, color: 0x5c3e46, roughness: 0.92, metalness: 0.12, emissive: 0x3b0f06, emissiveIntensity: 0.26, envMapIntensity: 0.36 });
      const fallLavaMat = this.lavaMat || makeLavaMaterial();
      if (!this.lavaMat) this.lavaMat = fallLavaMat;
      for (const cx of [-8.8, 8.8]) {
        this._backdropZones.push({ x: cx, z: -12.6, r: 4.5 });
        const grp = new THREE.Group();
        grp.position.set(cx, 0, -12.6);
        // 左右岩肩夹持熔岩口，形成自然瀑布泄洪道
        const shoulderL = new THREE.Mesh(new THREE.DodecahedronGeometry(2.35, 0), cliffMat);
        shoulderL.scale.set(1.0, 2.05, 0.95); shoulderL.position.set(-1.95, 2.1, -0.6); grp.add(shoulderL);
        const shoulderR = new THREE.Mesh(new THREE.DodecahedronGeometry(2.25, 0), cliffMat);
        shoulderR.scale.set(1.0, 1.95, 0.95); shoulderR.position.set(1.95, 2.0, -0.6); grp.add(shoulderR);
        const backPeak = new THREE.Mesh(new THREE.ConeGeometry(3.4, 7.2, 6), cliffMat);
        backPeak.position.set(0, 3.4, -2.2); grp.add(backPeak);
        const archCap = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.95, 1.6), cliffMat);
        archCap.position.set(0, 4.35, -0.45); archCap.rotation.z = cx < 0 ? 0.06 : -0.06; grp.add(archCap);
        // 顺坡直泻入熔岩护城河的熔岩流带（从 y=4.05 无缝落至 y=0.04 熔池！）
        const lavaFall = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 4.35), fallLavaMat);
        lavaFall.position.set(0, 2.05, 0.42);
        lavaFall.rotation.x = -0.24;
        grp.add(lavaFall);
        // 底部飞溅发光熔池
        const splash = new THREE.Mesh(new THREE.CircleGeometry(1.35, 14), fallLavaMat);
        splash.rotation.x = -Math.PI / 2;
        splash.position.set(0, 0.06, 1.12);
        grp.add(splash);
        s.add(grp);
      }
    } else if (this.isSiege) {
      // 攻城战：攻方侧木质攻城防箭盾墙（若已部署实模战争器械则自动让位防穿模）
      const shieldZs = [];
      if (!this.warMachines?.ballista) shieldZs.push(-2.4);
      if (!this.warMachines?.tent) shieldZs.push(2.6);
      for (const mz of shieldZs) {
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 1.65), woodMat);
        shield.position.set(-OX - 2.65, 0.62, mz);
        shield.rotation.z = -0.22;
        shield.castShadow = true; s.add(shield);
        const prop = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.12, 0.14), woodMat);
        prop.position.set(-OX - 2.95, 0.32, mz); prop.rotation.z = 0.55; s.add(prop);
      }
    }
  }

  /** 四大生态专属 3D 战术障碍物（草原自然花岗岩苔石 / 森林风化橡木倒木与暖光蘑菇 / 荒漠风化神庙断柱 / 火山黑曜石裂纹尖晶） */
  _makeBiomeObstacle() {
    if (this.theme.lava || this.themeKey === 'dragon') return this._makeObsidianObstacle();
    const g = new THREE.Group();
    if (this.themeKey === 'forest') {
      // 森林风化橡木倒木（暖褐树皮 + 浅色木芯断切面 + 断枝岔节 + 柔和苔藓与暖玉林间菇）
      const woodMat = new THREE.MeshStandardMaterial({ map: getWoodTexture(), color: 0xb88b5a, roughness: 0.88, envMapIntensity: 0.36 });
      const endGrainMat = new THREE.MeshStandardMaterial({ color: 0xd8be94, roughness: 0.90, envMapIntensity: 0.34 });
      const mossMat = new THREE.MeshStandardMaterial({ color: 0x45823d, roughness: 0.92, envMapIntensity: 0.32 });
      const yaw = rand(-1.45, 1.45);
      const logGrp = new THREE.Group();
      logGrp.rotation.y = yaw;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.31, 1.42, 9), woodMat);
      log.rotation.z = Math.PI / 2;
      log.position.set(0, 0.25, 0);
      log.castShadow = true;
      logGrp.add(log);
      for (const [ex, er] of [[-0.715, 0.22], [0.715, 0.28]]) {
        const cut = new THREE.Mesh(new THREE.CircleGeometry(er, 9), endGrainMat);
        cut.rotation.y = ex < 0 ? -Math.PI / 2 : Math.PI / 2;
        cut.position.set(ex, 0.25, 0);
        logGrp.add(cut);
      }
      // 断枝岔节增强自然有机轮廓
      const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.36, 6), woodMat);
      stub.position.set(0.22, 0.44, 0.16); stub.rotation.set(0.55, 0.2, -0.45); logGrp.add(stub);
      const moss1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), mossMat);
      moss1.scale.set(1.5, 0.36, 0.95); moss1.position.set(-0.18, 0.46, 0.04); logGrp.add(moss1);
      const moss2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), mossMat);
      moss2.scale.set(1.2, 0.34, 0.85); moss2.position.set(0.30, 0.42, -0.06); logGrp.add(moss2);
      const stemMat = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.85 });
      const capMat = new THREE.MeshStandardMaterial({ color: 0xf4c878, emissive: 0xd98a2b, emissiveIntensity: 0.42, roughness: 0.65 });
      for (let i = 0; i < 3; i++) {
        const sx = -0.32 + i * 0.26, sz = (i % 2 ? 0.16 : -0.14);
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.038, 0.16, 5), stemMat);
        st.position.set(sx, 0.50, sz); logGrp.add(st);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.085, 7), capMat);
        cap.position.set(sx, 0.60, sz); logGrp.add(cap);
      }
      g.add(logGrp);
      return g;
    }
    if (this.themeKey === 'waste') {
      // 荒漠风化神庙断柱 + 倾斜石碑（复用共享自然岩贴图，零额外显存）
      const sandMat = new THREE.MeshStandardMaterial({ map: makeNaturalRockTexture('#8e948c', '#545b54'), color: 0xe5cca0, roughness: 0.90, envMapIntensity: 0.38 });
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.92), sandMat);
      base.position.y = 0.12; base.castShadow = true; g.add(base);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 1.18, 8), sandMat);
      col.position.set(-0.08, 0.78, -0.04); col.rotation.z = 0.09; col.castShadow = true; g.add(col);
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.42), sandMat);
      slab.position.set(0.32, 0.28, 0.22); slab.rotation.set(0.2, 0.4, -0.35); slab.castShadow = true; g.add(slab);
      return g;
    }
    // 草原：自然花岗岩风化苔石簇（绝无砌砖线！）+ 精致野花
    const rockMat = new THREE.MeshStandardMaterial({
      map: makeNaturalRockTexture('#8e948c', '#545b54'),
      color: 0xffffff, roughness: 0.92, metalness: 0.03, envMapIntensity: 0.36,
    });
    const mossMat = new THREE.MeshStandardMaterial({ color: 0x4b873e, roughness: 0.92, envMapIntensity: 0.30 });
    const r1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 0), rockMat);
    r1.scale.set(1.16, 0.84, 0.94); r1.position.set(-0.06, 0.40, 0); r1.rotation.set(0.3, rand(0, 3), 0.1); r1.castShadow = true; g.add(r1);
    const r2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), rockMat);
    r2.scale.set(1.1, 0.78, 0.95); r2.position.set(0.38, 0.24, 0.22); r2.rotation.set(0.6, rand(0, 3), 0.2); r2.castShadow = true; g.add(r2);
    const r3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), rockMat);
    r3.position.set(-0.42, 0.18, 0.26); r3.rotation.set(0.2, rand(0, 3), 0.5); g.add(r3);
    const moss1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), mossMat);
    moss1.scale.set(1.2, 0.28, 0.95); moss1.position.set(-0.10, 0.76, 0.02); g.add(moss1);
    const moss2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), mossMat);
    moss2.scale.set(1.1, 0.26, 0.9); moss2.position.set(0.34, 0.46, 0.20); g.add(moss2);
    const flowerCols = [0xe8cf5a, 0xe8e0c4, 0xd48ad8];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const fl = new THREE.Mesh(new THREE.SphereGeometry(0.068, 5, 4), new THREE.MeshStandardMaterial({ color: flowerCols[i % flowerCols.length], roughness: 0.85, envMapIntensity: 0.25 }));
      fl.position.set(Math.cos(a) * 0.54, 0.14, Math.sin(a) * 0.48);
      g.add(fl);
    }
    return g;
  }

  _makeObsidianObstacle() {
    const g = new THREE.Group();
    const rockTex = makeNaturalRockTexture('#8e948c', '#545b54');
    const m = new THREE.MeshStandardMaterial({
      map: rockTex, color: 0x624a56, roughness: 0.84, metalness: 0.18,
      emissive: 0x3b1208, emissiveIntensity: 0.34, envMapIntensity: 0.42,
    });
    const darkRock = new THREE.MeshStandardMaterial({
      map: rockTex, color: 0x48353f, roughness: 0.78, metalness: 0.26,
      emissive: 0x280c06, emissiveIntensity: 0.26, envMapIntensity: 0.44,
    });
    const fissureMat = new THREE.MeshStandardMaterial({
      color: 0xff7020, emissive: 0xff4e0a, emissiveIntensity: 1.35, roughness: 0.3,
    });
    // 不规则阶梯黑曜石岩座 + 交错斜棱玄武岩晶簇
    const base = new THREE.Mesh(new THREE.DodecahedronGeometry(0.60, 0), darkRock);
    base.scale.set(1.18, 0.34, 1.04);
    base.position.y = 0.15; base.rotation.y = rand(0, 3); base.castShadow = true; base.receiveShadow = true; g.add(base);
    const s1 = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.48, 5), m);
    s1.scale.set(1.05, 1.0, 0.78);
    s1.position.set(-0.06, 0.80, -0.02); s1.rotation.set(0.08, rand(0, 3), -0.11); s1.castShadow = true; g.add(s1);
    const s2 = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.02, 5), darkRock);
    s2.position.set(0.36, 0.54, 0.16); s2.rotation.set(0.16, 0.9, -0.34); s2.castShadow = true; g.add(s2);
    const s3 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.84, 5), m);
    s3.position.set(-0.34, 0.46, 0.12); s3.rotation.set(-0.14, 1.9, 0.32); s3.castShadow = true; g.add(s3);
    const s4 = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.64, 5), darkRock);
    s4.position.set(0.08, 0.38, -0.34); s4.rotation.set(-0.30, 0.4, 0.14); s4.castShadow = true; g.add(s4);
    // 单道斜贯岩体的狭长熔岩裂隙脉纹（彻底消除对称双亮点像"眼睛"的违和感！）
    const vein1 = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.62, 0.08), fissureMat);
    vein1.position.set(0.10, 0.44, 0.22);
    vein1.rotation.set(0.18, 0.35, -0.38);
    g.add(vein1);
    const vein2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.36, 0.07), fissureMat);
    vein2.position.set(-0.18, 0.28, 0.26);
    vein2.rotation.set(0.24, -0.4, 0.52);
    g.add(vein2);
    return g;
  }

  /** 攻城战专属：石砖纹理可摧毁城墙（第 9 列）+ 守城箭塔 + 攻方 3D 投石车 */
  buildSiegeFortifications(s) {
    const stoneTex = getStoneTexture('#a39785', '#544d43');
    const stoneBump = getStoneBumpTexture();
    const trimTex = getStoneTexture('#bcb19f', '#6d6559');
    const roofTex = getRoofTexture('#8c2626');
    const woodTex = getWoodTexture();
    const wallMat = new THREE.MeshStandardMaterial({ map: stoneTex, bumpMap: stoneBump, bumpScale: 0.045, color: 0xffffff, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.42 });
    const trimMat = new THREE.MeshStandardMaterial({ map: trimTex, color: 0xffffff, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.45 });
    const roofMat = new THREE.MeshStandardMaterial({ map: roofTex, color: 0xffffff, roughness: 0.60, metalness: 0.12, envMapIntensity: 0.55 });
    const woodMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.86, metalness: 0.03, envMapIntensity: 0.42 });

    this.siegeWalls = [];
    // 第 9 列 rows 1,2,3,5,6,7 为坚固可破城墙（含箭垛/木质马道/墙体扶壁），row 4 为城门缺口
    const wallRows = [1, 2, 3, 5, 6, 7];
    for (const r of wallRows) {
      this.obstacles.add(key(9, r));
      const w = this.hexWorld(9, r);
      const seg = new THREE.Group();
      const segMat = wallMat.clone();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.52, 1.68), segMat);
      body.position.y = 0.76; body.castShadow = true; body.receiveShadow = true; seg.add(body);
      // 外墙石扶壁 + 内侧木质守城马道
      const buttress = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.18, 0.34), trimMat);
      buttress.position.set(-0.52, 0.59, 0); seg.add(buttress);
      const walkway = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.10, 1.62), woodMat);
      walkway.position.set(0.46, 1.24, 0); seg.add(walkway);
      const crens = [buttress, walkway];
      for (const dz of [-0.52, 0, 0.52]) {
        const cren = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.34), trimMat);
        cren.position.set(-0.3, 1.68, dz); seg.add(cren);
        crens.push(cren);
      }
      seg.position.set(w.x, UNIT_Y, w.z);
      s.add(seg);
      this.siegeWalls.push({ col: 9, row: r, mesh: seg, body, mat: segMat, crens, hp: 2, breached: false, pos: new THREE.Vector3(w.x, UNIT_Y + 0.9, w.z) });
    }
    // 经典 H3 城堡护城河（动态流动水流 GLSL 着色器 + 寒铁暗桩，中路吊桥安全通行！）
    this.moatWaterMat = makeMoatWaterMaterial();
    const moatRimMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });
    const stakeMat = new THREE.MeshStandardMaterial({ color: 0xb8c4d4, roughness: 0.45, metalness: 0.55, envMapIntensity: 0.5 });
    for (const r of wallRows) {
      const mk = key(8, r);
      this.moatHexes.add(mk);
      const mw = this.hexWorld(8, r);
      const mg = new THREE.Group();
      mg.position.set(mw.x, UNIT_Y + 0.03, mw.z);
      const pool = new THREE.Mesh(new THREE.CircleGeometry(0.86, 6), this.moatWaterMat);
      pool.rotation.x = -Math.PI / 2;
      pool.rotation.z = Math.PI / 6;
      mg.add(pool);
      const rim = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.87, 6), moatRimMat.clone());
      rim.rotation.x = -Math.PI / 2;
      rim.rotation.z = Math.PI / 6;
      rim.position.y = 0.015;
      mg.add(rim);
      for (let si = 0; si < 3; si++) {
        const ang = (si / 3) * Math.PI * 2 + 0.5;
        const st = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.25, 4), stakeMat);
        st.position.set(Math.cos(ang) * 0.42, 0.12, Math.sin(ang) * 0.42);
        mg.add(st);
      }
      s.add(mg);
      this.moatMeshes.push({ pool, rim, row: r });
    }
    // 攻城战右侧宏伟主城要塞远景（紧贴东侧围墙外拔地而起，再现经典 H3 攻城压迫感！）
    const keepBg = new THREE.Group();
    keepBg.position.set(OX + 6.6, -0.1, -0.4);
    const keepMain = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.4, 6.2), wallMat);
    keepMain.position.y = 2.7; keepMain.castShadow = true; keepBg.add(keepMain);
    const keepTopTrim = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.28, 6.5), trimMat);
    keepTopTrim.position.y = 5.45; keepBg.add(keepTopTrim);
    const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 2.8, 4), roofMat);
    keepRoof.position.y = 6.95; keepRoof.rotation.y = Math.PI / 4; keepBg.add(keepRoof);
    const keepWinMat = new THREE.MeshStandardMaterial({ color: 0xffd27a, emissive: 0xff8c24, emissiveIntensity: 1.15 });
    for (const wz of [-1.8, 0, 1.8]) {
      const kw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.48), keepWinMat);
      kw.position.set(-1.92, 3.6, wz); keepBg.add(kw);
    }
    for (const [tx, tz] of [[-1.6, -3.2], [-1.6, 3.2], [1.6, -3.2], [1.6, 3.2]]) {
      const kt = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 6.6, 10), wallMat);
      kt.position.set(tx, 3.3, tz); keepBg.add(kt);
      const kr = new THREE.Mesh(new THREE.ConeGeometry(1.08, 1.85, 10), roofMat);
      kr.position.set(tx, 7.5, tz); keepBg.add(kr);
    }
    s.add(keepBg);
    // 城门拱柱 + 木质吊桥 + 升起的铁栅门齿（row 4 两侧立柱，视觉壮观且允许部队杀入城内）
    const gw = this.hexWorld(9, 4);
    for (const dz of [-0.78, 0.78]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.34, 2.38, 8), trimMat);
      pillar.position.set(gw.x, UNIT_Y + 1.19, gw.z + dz);
      pillar.castShadow = true;
      s.add(pillar);
    }
    const arch = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.44, 1.90), trimMat);
    arch.position.set(gw.x, UNIT_Y + 2.40, gw.z);
    s.add(arch);
    // 木质城门吊桥（平铺地面不阻挡通行）与城门铁栅
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.06, 1.32), woodMat);
    bridge.position.set(gw.x - 0.15, UNIT_Y + 0.04, gw.z);
    s.add(bridge);
    const ironMat = new THREE.MeshLambertMaterial({ color: 0x3b3d42 });
    for (const dz of [-0.45, -0.15, 0.15, 0.45]) {
      const spike = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.46, 0.08), ironMat);
      spike.position.set(gw.x, UNIT_Y + 2.02, gw.z + dz);
      s.add(spike);
    }

    // 南北对称守城双箭塔（城墙两端对称耸立 + 迎风飘扬的绯红要塞战旗，北塔每回合自动射箭支援守军）
    this.battleBanners = this.battleBanners || [];
    const pennantMat = new THREE.MeshLambertMaterial({ color: 0xb91c1c, side: THREE.DoubleSide });
    const poleMat = new THREE.MeshLambertMaterial({ color: 0xd4a844 });
    const makeSiegeTower = (wPos, zOff) => {
      const twG = new THREE.Group();
      const tb = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.68, 3.0, 8), wallMat);
      tb.position.y = 1.5; tb.castShadow = true; twG.add(tb);
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.62, 0.24, 8), trimMat);
      collar.position.y = 3.02; twG.add(collar);
      const tr = new THREE.Mesh(new THREE.ConeGeometry(0.86, 1.20, 8), roofMat);
      tr.position.y = 3.68; tr.castShadow = true; twG.add(tr);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), poleMat);
      pole.position.y = 4.62; twG.add(pole);
      const flagPivot = new THREE.Group();
      flagPivot.position.set(0, 4.92, 0);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.28), pennantMat);
      flag.position.set(-0.34, 0, 0);
      flagPivot.add(flag);
      twG.add(flagPivot);
      this.battleBanners.push({ pivot: flagPivot, baseY: 0 });
      twG.position.set(wPos.x + 0.35, UNIT_Y, wPos.z + zOff);
      s.add(twG);
    };
    const twN = this.hexWorld(9, 1);
    makeSiegeTower(twN, -0.45);
    const twS = this.hexWorld(9, 7);
    makeSiegeTower(twS, 0.45);
    this.siegeTowerPos = new THREE.Vector3(twN.x + 0.35, 3.1, twN.z - 0.45);

    // 攻方 3D 重型投石车（木铁框架 + 扭力绳轴 + 炽燃巨石弹巢，每回合自动轰墙！）
    const cat = new THREE.Group();
    const ironCatMat = new THREE.MeshStandardMaterial({ color: 0x3f444d, roughness: 0.45, metalness: 0.68, envMapIntensity: 0.6 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb89660, roughness: 0.92, metalness: 0.0, envMapIntensity: 0.4 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.24, 1.12), woodMat);
    frame.position.y = 0.28; frame.castShadow = true; cat.add(frame);
    // 铁箍加固横梁与扭力绳卷轴
    const bandF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 1.18), ironCatMat);
    bandF.position.set(0.55, 0.28, 0); cat.add(bandF);
    const bandB = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 1.18), ironCatMat);
    bandB.position.set(-0.55, 0.28, 0); cat.add(bandB);
    const torsion = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 1.16, 10), ropeMat);
    torsion.rotation.x = Math.PI / 2; torsion.position.set(0.22, 0.52, 0); cat.add(torsion);
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.86, envMapIntensity: 0.4 });
    for (const [wx, wz] of [[-0.54, -0.60], [0.54, -0.60], [-0.54, 0.60], [0.54, 0.60]]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 12), wheelMat);
      wh.rotation.x = Math.PI / 2; wh.position.set(wx, 0.26, wz); cat.add(wh);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.16, 8), ironCatMat);
      hub.rotation.x = Math.PI / 2; hub.position.set(wx, 0.26, wz); cat.add(hub);
    }
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.20, 1.02, 1.02), woodMat);
    post.position.set(0.28, 0.78, 0); post.castShadow = true; cat.add(post);
    const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 1.14), ironCatMat);
    crossbar.position.set(0.28, 1.24, 0); cat.add(crossbar);
    const armPivot = new THREE.Group();
    armPivot.position.set(0.18, 0.72, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.14, 0.16), woodMat);
    arm.position.set(-0.48, 0.12, 0);
    armPivot.add(arm);
    const cup = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 0), new THREE.MeshStandardMaterial({ color: 0x5c463c, emissive: 0xff5a18, emissiveIntensity: 0.75, roughness: 0.8 }));
    cup.position.set(-1.12, 0.24, 0);
    armPivot.add(cup);
    armPivot.rotation.z = -0.35;
    cat.add(armPivot);
    cat.position.set(-OX - 2.15, 0, OZ - 1.85);
    s.add(cat);
    this.catapultArm = armPivot;
    this.catapultPos = new THREE.Vector3(-OX - 2.0, 1.35, OZ - 1.85);
    // 攻城投石车实时锁定准星环（清晰标注下一发巨石轰击的城墙段）
    const retGeo = new THREE.RingGeometry(0.68, 0.88, 24);
    retGeo.rotateX(-Math.PI / 2);
    const retMat = new THREE.MeshBasicMaterial({
      color: 0xfb923c, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false,
    });
    this.catapultTargetRing = new THREE.Mesh(retGeo, retMat);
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
      Tweens.add({
        dur: this.dur(0.24), ease: easeOut,
        onUpdate: k => { arm.rotation.z = -0.35 - Math.sin(k * Math.PI) * 1.15; },
        onDone: () => { arm.rotation.z = -0.35; },
      });
    }

    const g = new THREE.Group();
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.28, 0),
      new THREE.MeshLambertMaterial({ color: 0x5c534a, emissive: 0xff5a1f, emissiveIntensity: 0.7 })
    );
    g.add(rock);
    const from = this.catapultPos.clone();
    const to = targetWall.pos.clone();
    g.position.copy(from);
    this.root.add(g);

    Tweens.add({
      dur: this.dur(0.46), ease: easeLinear,
      onUpdate: k => {
        g.position.lerpVectors(from, to, k);
        g.position.y += Math.sin(k * Math.PI) * 4.2;
        rock.rotation.x += 0.24;
        rock.rotation.z += 0.18;
      },
      onDone: () => {
        this.root.remove(g);
        disposeObject3D(g);
        if (this.over) return;
        sfx('hit');
        this.shake(0.28);
        this.particles.burst(to.x, to.y, to.z, { color: 0xb8aa98, n: 18, speed: 3.2, up: 3.0, life: 0.65 });
        this.particles.burst(to.x, to.y, to.z, { color: 0xff6b2b, n: 12, speed: 2.4, up: 2.2, life: 0.45 });
        targetWall.hp--;
        if (targetWall.hp <= 0) {
          targetWall.breached = true;
          this.tacticsStats.wallsBreached++;
          this.obstacles.delete(key(targetWall.col, targetWall.row));
          targetWall.body.scale.set(1.15, 0.16, 1.05);
          targetWall.body.position.y = 0.12;
          // 崩塌碎石堆（强化破城视觉成就感，零碰撞阻挡）
          const rubbleMat = targetWall.mat;
          for (let ri = 0; ri < 5; ri++) {
            const rb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18 + (ri % 3) * 0.06, 0), rubbleMat);
            rb.position.set((ri - 2) * 0.24, 0.14 + (ri % 2) * 0.06, (ri % 2 ? 0.35 : -0.32));
            rb.rotation.set(ri, ri * 1.4, 0.4);
            targetWall.mesh.add(rb);
          }
          playRichSfx('catapult_breach');
          this.triggerHitStop(0.075);
          targetWall.mat.color.setHex(0x6e655c);
          for (const c of targetWall.crens) c.visible = false;
          this.ui.battleLog('【攻城投石车】巨石轰塌城墙缺口！步兵可直接突入城内！', 'ally');
          this.ui.toast('💥 城墙被投石车轰开缺口！', 'good');
          this._syncCatapultReticle();
          if (this.active && this.active.side === 0 && !this.busy) this.highlight();
        } else {
          targetWall.body.scale.set(1, 0.72, 1);
          targetWall.body.position.y = 0.55;
          targetWall.body.rotation.z = 0.08;
          targetWall.mat.color.setHex(0x9a8f82);
          this.ui.battleLog('【攻城投石车】巨石重创城墙，城壁出现裂痕！', 'ally');
        }
      },
    });
    return true;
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
    const mat = new THREE.PointsMaterial({
      map: makeSoftParticleTexture(),
      color: palette[this.themeKey] || 0xfff3b0,
      size: this.themeKey === 'dragon' ? 0.34 : 0.26,
      transparent: true, opacity: this.themeKey === 'forest' || this.themeKey === 'dragon' ? 0.86 : 0.62,
      alphaTest: 0.01,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    s.add(pts);
    this._ambientMotes = { pts, pos, phase, N };
  }

  _updateAmbientMotes(dt) {
    const am = this._ambientMotes;
    if (!am) return;
    const rise = this.themeKey === 'dragon' ? 1.15 : (this.themeKey === 'siege' ? 0.65 : 0.12);
    const driftX = this.themeKey === 'waste' ? 1.6 : 0.35;
    for (let i = 0; i < am.N; i++) {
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

  /** 重盾/石肤减伤格挡金色火花环 */
  _spawnShieldSpark(target) {
    const w = this.hexWorld(target.col, target.row);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.54, 16),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9, side: THREE.DoubleSide })
    );
    ring.position.set(w.x, 0.85, w.z);
    ring.rotation.y = target.side === 0 ? Math.PI / 2 : -Math.PI / 2;
    this.root.add(ring);
    this.particles.burst(w.x, 0.85, w.z, { color: 0x93c5fd, n: 10, speed: 2.0, up: 1.5, life: 0.38 });
    Tweens.add({
      dur: this.dur(0.28), ease: easeOut,
      onUpdate: k => { ring.scale.setScalar(0.8 + k * 0.85); ring.material.opacity = 0.9 * (1 - k); },
      onDone: () => { disposeObject3D(ring); this.root.remove(ring); },
    });
  }

  /** 左右两侧英雄指挥高台（雕花双层石坛 + 阵营金环 + 迎风旗帜，展现主帅临阵施法气势！） */
  buildHeroPedestals(s) {
    const stoneTex = getStoneTexture('#968b7c', '#534c44');
    const daisMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xd6cec0, roughness: 0.88, metalness: 0.04, envMapIntensity: 0.45 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8c04d, roughness: 0.34, metalness: 0.72, emissive: 0x5c4200, emissiveIntensity: 0.26, envMapIntensity: 0.75 });

    const placeHero = (side, xPos) => {
      const dais = new THREE.Group();
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.24, 1.44, 0.22, 8), daisMat);
      lower.position.y = 0.11; lower.receiveShadow = true; lower.castShadow = true; dais.add(lower);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.16, 0.26, 8), daisMat);
      base.position.y = 0.33; base.receiveShadow = true; base.castShadow = true; dais.add(base);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.055, 8, 24), goldMat);
      rim.rotation.x = Math.PI / 2; rim.position.y = 0.46; dais.add(rim);
      const sigil = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.90, 24),
        new THREE.MeshBasicMaterial({ color: side === 0 ? 0x60a5fa : 0xf87171, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false })
      );
      sigil.rotation.x = -Math.PI / 2; sigil.position.y = 0.47; dais.add(sigil);
      const hm = createHero(side === 0 ? 'player' : 'enemy');
      hm.position.set(0, 0.46, 0);
      hm.rotation.y = side === 0 ? Math.PI / 2 : -Math.PI / 2;
      dais.add(hm);
      dais.position.set(xPos, 0, -OZ + 1.8);
      // 阵营战旗（挂于旗杆侧方，迎风舒展招展 + 鎏金徽章）
      const poleX = side === 0 ? -1.05 : 1.05;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, 3.25, 6), goldMat);
      pole.position.set(poleX, 1.62, -0.62);
      dais.add(pole);
      const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
      finial.position.set(poleX, 3.28, -0.62);
      dais.add(finial);
      const flagPivot = new THREE.Group();
      flagPivot.position.set(poleX, 2.58, -0.62);
      const cloth = new THREE.Mesh(
        new THREE.PlaneGeometry(0.98, 1.18, 3, 2),
        new THREE.MeshStandardMaterial({ color: side === 0 ? 0x2563eb : 0xb91c1c, roughness: 0.65, metalness: 0.08, side: THREE.DoubleSide })
      );
      cloth.position.x = side === 0 ? 0.50 : -0.50;
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), goldMat);
      crest.scale.set(1, 1.25, 0.25);
      crest.position.set(side === 0 ? 0.50 : -0.50, 0.05, 0);
      flagPivot.add(cloth, crest);
      flagPivot.rotation.y = side === 0 ? 0.35 : -0.35;
      dais.add(flagPivot);
      this.battleBanners = this.battleBanners || [];
      this.battleBanners.push({ pivot: flagPivot, baseY: flagPivot.rotation.y });
      s.add(dais);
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

  // 战场边缘装饰：石砌矮墙 + 垛口石柱 + 炽焰四角火盆（克制 envMapIntensity 突出砌石质感）
  buildArenaDeco(s) {
    const wallTex = getStoneTexture(this.theme.lava ? '#493436' : '#7b7366', this.theme.lava ? '#24181a' : '#4a433b');
    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: 0xffffff, roughness: 0.90, metalness: 0.02, envMapIntensity: 0.42 });
    const trimMat = new THREE.MeshStandardMaterial({ color: this.theme.lava ? 0x583834 : 0x938a7c, roughness: 0.86, metalness: 0.04, envMapIntensity: 0.42 });
    const FW = OX + 4.1, FD = OZ + 1.8;
    const mkWall = (w, d, x, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.50, d), wallMat);
      m.position.set(x, 0.17, z);
      m.castShadow = m.receiveShadow = true;
      s.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.09, d + 0.08), trimMat);
      cap.position.set(x, 0.45, z);
      s.add(cap);
    };
    mkWall(FW * 2 + 1, 0.40, 0, -FD);
    mkWall(FW * 2 + 1, 0.40, 0, FD);
    mkWall(0.40, FD * 2, -FW, 0);
    mkWall(0.40, FD * 2, FW, 0);
    // 沿南北矮墙点缀石柱墩
    for (let px = -FW + 4; px <= FW - 4; px += 6.5) {
      for (const pz of [-FD, FD]) {
        const pil = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.62), trimMat);
        pil.position.set(px, 0.28, pz); pil.castShadow = true; s.add(pil);
      }
    }
    const fireBalls = [];
    for (const [x, z] of [[-FW, -FD], [FW, -FD], [-FW, FD], [FW, FD]]) {
      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.48, 0.55, 8), trimMat);
      ped.position.set(x, 0.28, z); ped.castShadow = true; s.add(ped);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.22, 0.36, 8), wallMat);
      bowl.position.set(x, 0.72, z); bowl.castShadow = true; s.add(bowl);
      const fire = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 1),
        new THREE.MeshBasicMaterial({ color: 0xff9a34 })
      );
      fire.position.set(x, 1.04, z); s.add(fire);
      fireBalls.push(fire);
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
      const w = this.hexWorld(st.col, st.row);
      const flyBase = st.t.fly ? 0.14 : 0;
      mesh.position.set(w.x, UNIT_Y + flyBase, w.z);
      mesh.rotation.y = side === 0 ? Math.PI / 2 : -Math.PI / 2;
      mesh.userData.stack = st;
    // 3D 状态光环底座 + 防御六角盾徽（共享几何零显存增长）
      if (!Battle._sharedAuraGeo) {
        Battle._sharedAuraGeo = new THREE.RingGeometry(0.56, 0.74, 24);
        Battle._sharedAuraGeo.rotateX(-Math.PI / 2);
        Battle._sharedAuraGeo.userData.shared = true;
      }
      if (!Battle._sharedDefendGeo) {
        Battle._sharedDefendGeo = new THREE.CylinderGeometry(0.38, 0.30, 0.06, 6);
        Battle._sharedDefendGeo.rotateX(Math.PI / 2);
        Battle._sharedDefendGeo.userData.shared = true;
      }
      const auraRing = new THREE.Mesh(
        Battle._sharedAuraGeo,
        new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
      );
      auraRing.position.y = 0.06 - flyBase;
      auraRing.visible = false;
      mesh.add(auraRing);
      st.auraRing = auraRing;
      const defCrest = new THREE.Mesh(
        Battle._sharedDefendGeo,
        new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.52, side: THREE.DoubleSide, depthWrite: false })
      );
      defCrest.position.set(0, 0.85, 0.52);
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
      const from = this.ballistaPos ? this.ballistaPos.clone() : new THREE.Vector3(-OX - 2.35, 1.15, -1.55);
      const dw = this.hexWorld(target.col, target.row);
      if (this.ballistaMesh) {
        const bm = this.ballistaMesh;
        const baseX = bm.userData.baseX ?? bm.position.x;
        const aimYaw = Math.atan2(-(dw.z - bm.position.z), dw.x - bm.position.x);
        bm.rotation.y = clamp(aimYaw, -0.42, 0.42);
        const bolt = bm.userData.bolt;
        if (bolt) bolt.visible = false;
        Tweens.add({
          dur: this.dur(0.32), ease: easeOut,
          onUpdate: k => {
            if (this._disposed) return;
            bm.position.x = baseX - Math.sin(k * Math.PI) * 0.22;
          },
          onDone: () => {
            if (this._disposed) return;
            bm.position.x = baseX;
            if (bolt) bolt.visible = true;
          },
        });
      }
      this.particles.burst(from.x + 0.25, from.y, from.z, { color: 0xffd76b, n: 10, speed: 2.1, up: 0.8, life: 0.34 });
      this._spawnArrowProjectile(from, new THREE.Vector3(dw.x, 0.7, dw.z), 0xffd76b, 0.28, () => {
        if (!target.alive || this.over) return;
        this._spawnImpactRing(dw.x, dw.z, 0xffd76b, 1.75);
        const kills = this.applyDamage(target, dmg);
        this.ui.battleLog(`【重型弩车】齐射命中 ${target.t.name}，造成 ${dmg} 伤害${kills ? `，击杀 ${kills}` : ''}`, 'ally');
        this.checkEnd();
      }, { scale: 1.38, flaming: true });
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
      this._spawnArrowProjectile(this.siegeTowerPos.clone(), new THREE.Vector3(dw.x, 0.7, dw.z), 0xff6b5a, 0.30, () => {
        if (!target.alive || this.over) return;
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
      const from = new THREE.Vector3(-OX - 2.3, 3.2, -OZ + 1.8);
      this._spawnArrowProjectile(from, new THREE.Vector3(dw.x, 0.7, dw.z), 0x60a5fa, 0.28, () => {
        if (!target.alive || this.over) return;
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
      Tweens.delay(this.dur(0.55), () => this.aiAct(st));
    } else if (this.autoBattle) {
      this.busy = true;
      Tweens.delay(this.dur(0.32), () => this.aiAct(st));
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
      if (st.side === 1 || this.autoBattle) { this.busy = true; Tweens.delay(this.dur(0.45), () => this.aiAct(st)); }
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
    Tweens.delay(0.4, () => this.playEndCinematic(win));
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
        Tweens.add({
          dur: 0.95, ease: easeLinear,
          onUpdate: k => {
            if (this._disposed || !st.mesh) return;
            st.mesh.position.y = baseY + Math.abs(Math.sin(k * Math.PI * 2)) * 0.28;
          },
          onDone: () => { if (!this._disposed && st.mesh) st.mesh.position.y = baseY; },
        });
      }
      if (this.playerHeroVisual?.mesh) playRigAnim(this.playerHeroVisual.mesh, 'victory', { fade: 0.12, force: true });
    }
    Tweens.delay(1.5, () => {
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
    const N = 60;
    const pos = new Float32Array(N * 3);
    const vel = [];
    for (let i = 0; i < N; i++) {
      pos[i * 3] = rand(-1.2, 1.2);
      pos[i * 3 + 1] = 0.5 + rand(-0.2, 0.2);
      pos[i * 3 + 2] = rand(-1.2, 1.2);
      const a = Math.random() * Math.PI * 2, r = rand(0.5, 1.6);
      vel.push({ x: Math.cos(a) * r, y: win ? rand(2.2, 3.8) : rand(-2.6, -1.2), z: Math.sin(a) * r });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: win ? 0xffd76b : 0xff4444, size: 0.3, transparent: true, opacity: 1,
      depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.root.add(points);
    const D = 1.5;
    let prevK = 0;
    Tweens.add({
      dur: D, ease: easeLinear,
      onUpdate: k => {
        const dt = (k - prevK) * D; prevK = k;
        for (let i = 0; i < N; i++) {
          pos[i * 3] += vel[i].x * dt;
          pos[i * 3 + 1] += vel[i].y * dt;
          pos[i * 3 + 2] += vel[i].z * dt;
        }
        geo.attributes.position.needsUpdate = true;
        mat.opacity = 1 - k;
      },
      onDone: () => { this.root.remove(points); geo.dispose(); mat.dispose(); },
    });
  }

  // ---------- 范围计算 ----------
  stackAt(col, row) {
    return this.stacks.find(s => s.alive && s.col === col && s.row === row) || null;
  }
  adjacentEnemies(st) {
    return hexNeighbors(st.col, st.row)
      .map(([c, r]) => this.stackAt(c, r))
      .filter(s => s && s.side !== st.side);
  }
  canShoot(st) {
    return st.t.shots && (st.infiniteAmmo || st.shotsLeft > 0) && (this.adjacentEnemies(st).length === 0 || (st.side === 0 && !!this.heroBonus.noMeleePenalty));
  }

  computeReach(st) {
    const res = new Map();
    const start = { c: st.col, r: st.row, d: 0, prev: null, noLand: false };
    res.set(key(start.c, start.r), start);
    const q = [start];
    const maxD = this.effSpd(st);
    while (q.length) {
      const cur = q.shift();
      if (cur.d >= maxD) continue;
      for (const [nc, nr] of hexNeighbors(cur.c, cur.r)) {
        if (nc < 0 || nr < 0 || nc >= BC || nr >= BR) continue;
        const k = key(nc, nr);
        if (res.has(k)) continue;
        const occ = this.stackAt(nc, nr), blocked = this.obstacles.has(k);
        if (occ || blocked) {
          if (st.t.fly) {
            const node = { c: nc, r: nr, d: cur.d + 1, prev: cur, noLand: true };
            res.set(k, node); q.push(node);
          }
          continue;
        }
        const node = { c: nc, r: nr, d: cur.d + 1, prev: cur, noLand: false };
        res.set(k, node);
        // 经典 H3 护城河：非飞行部队踏入护城河后移动力立即耗尽（停步于此格），飞行部队可直接飞越
        if (st.t.fly || !this.moatHexes?.has(k)) q.push(node);
      }
    }
    res.delete(key(st.col, st.row));
    return res;
  }

  // ---------- 精致混色六角战术高亮（保留棋盘质感，告别刺眼大蓝块） ----------
  hexId(c, r) { return c * this.hexBC + r; }
  setHex(c, r, hex) { this.hexInst.setColorAt(this.hexId(c, r), hex); }
  clearHighlight() {
    for (let id = 0; id < BC * BR; id++) this.hexInst.setColorAt(id, this.hexBaseColor[id]);
    this.hexInst.instanceColor.needsUpdate = true;
    this.reach.clear();
    this.attackable.clear();
    this.hideHoverPath();
    if (this.meleeArrow) this.meleeArrow.visible = false;
    if (this.aoeRing) this.aoeRing.visible = false;
    if (this.tacticsRing) this.tacticsRing.visible = false;
    this._aoePreviewHexes = [];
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
      this.setHex(st.col, st.row, base.clone().lerp(new THREE.Color(0x60a5fa), 0.78));
      this.hexInst.instanceColor.needsUpdate = true;
      this._threatCount = 1;
      return 1;
    }
    const cb = typeof document !== 'undefined' && document.body.classList.contains('cb-mode');
    const reach = this.computeReach(st);
    const dangerTint = new THREE.Color(cb ? 0xd946ef : 0xdc3838);
    let cnt = 0;
    for (const node of reach.values()) {
      if (node.noLand) continue;
      const base = this.hexBaseColor[this.hexId(node.c, node.r)];
      this.setHex(node.c, node.r, base.clone().lerp(dangerTint, cb ? 0.54 : 0.44));
      cnt++;
    }
    this.setHex(st.col, st.row, new THREE.Color(cb ? 0xf97316 : 0xef4444));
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
    if (this.hoverPathDots) for (const d of this.hoverPathDots) d.visible = false;
    if (this.hoverLandRing) this.hoverLandRing.visible = false;
  }

  _drawPathNodes(node) {
    this.hideHoverPath();
    if (!node || node.isCurrent) return;
    const wps = [];
    let n = node;
    while (n && n.prev) { wps.unshift(n); n = n.prev; }
    const startW = this.active ? this.hexWorld(this.active.col, this.active.row) : null;
    wps.slice(0, this.hoverPathDots.length).forEach((wp, i) => {
      const w = this.hexWorld(wp.c, wp.r);
      const dot = this.hoverPathDots[i];
      dot.position.set(w.x, UNIT_Y + 0.14, w.z);
      const prevW = i > 0 ? this.hexWorld(wps[i - 1].c, wps[i - 1].r) : startW;
      const nextW = i + 1 < wps.length ? this.hexWorld(wps[i + 1].c, wps[i + 1].r) : null;
      if (nextW) dot.lookAt(nextW.x, UNIT_Y + 0.14, nextW.z);
      else if (prevW) dot.lookAt(w.x + (w.x - prevW.x), UNIT_Y + 0.14, w.z + (w.z - prevW.z));
      dot.scale.set(i === wps.length - 1 ? 1.25 : 0.92, 0.45, i === wps.length - 1 ? 1.25 : 0.92);
      dot.visible = true;
    });
    if (this.hoverLandRing && wps.length) {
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
      for (const [c, r] of hexNeighbors(target.col, target.row)) {
        const node = this.reach.get(key(c, r));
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
      this.setHex(chosen.c, chosen.r, base.clone().lerp(new THREE.Color(0x52eb88), 0.78));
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

  /** 战场悬停空地时，在六角棋盘上实时绘制 3D 方向金箭路径与落点光环 */
  showHoverPath(col, row) {
    this.hideHoverPath();
    if (this.busy || this.over || this.moved || this.activeSpell) return false;
    const node = this.reach.get(key(col, row));
    if (!node || node.noLand) return false;
    this._drawPathNodes(node);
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
    // 先恢复旧高亮
    this.highlight();
    const hexes = [];
    if (isWide) {
      for (let c = 0; c < BC; c++) for (let r = 0; r < BR; r++) {
        if (hexDistance(col, row, c, r) <= 2) hexes.push([c, r]);
      }
    } else {
      if (isBurst) hexes.push([col, row]);
      for (const [c, r] of hexNeighbors(col, row)) {
        if (c >= 0 && r >= 0 && c < BC && r < BR) hexes.push([c, r]);
      }
    }
    const tint = new THREE.Color(isRing ? 0x38bdf8 : isWide ? 0xef4444 : 0xff6b2b);
    const hitEnemies = [], hitAllies = [];
    for (const [c, r] of hexes) {
      const base = this.hexBaseColor[this.hexId(c, r)];
      this.setHex(c, r, base.clone().lerp(tint, 0.72));
      const occ = this.stackAt(c, r);
      if (occ) {
        if (occ.side === 1) hitEnemies.push(occ);
        else if (!isWide) hitAllies.push(occ);
      }
    }
    this.hexInst.instanceColor.needsUpdate = true;
    this._aoePreviewHexes = hexes;
    if (this.aoeRing) {
      const cw = this.hexWorld(col, row);
      this.aoeRing.position.set(cw.x, UNIT_Y + 0.09, cw.z);
      const rScale = isWide ? 1.65 : 1.05;
      this.aoeRing.scale.setScalar(rScale);
      this.aoeRing.material.color.setHex(hitAllies.length ? 0xef4444 : (isRing ? 0x38bdf8 : 0xff7a2a));
      this.aoeRing.visible = true;
    }
    return { hitEnemies, hitAllies };
  }
  clearSpellPreview() {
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
    const cb = typeof document !== 'undefined' && document.body.classList.contains('cb-mode');
    // 若开启【全局敌军危险域(T)】，先统计所有存活敌军下回合可达区域
    const dangerSet = new Set();
    if (this.globalThreatOverlay) {
      for (const e of this.aliveStacks(1)) {
        if (e.blindRounds > 0) continue;
        const er = this.computeReach(e);
        for (const node of er.values()) {
          if (!node.noLand) dangerSet.add(key(node.c, node.r));
        }
      }
      const dangerTint = new THREE.Color(cb ? 0xd946ef : 0xdc3838);
      for (const dk of dangerSet) {
        const [dc, dr] = dk.split(',').map(Number);
        const base = this.hexBaseColor[this.hexId(dc, dr)];
        this.setHex(dc, dr, base.clone().lerp(dangerTint, cb ? 0.50 : 0.38));
      }
    }
    this._globalDangerCount = dangerSet.size;
    const tb = typeof document !== 'undefined' ? document.getElementById('btn-threat-all') : null;
    if (tb) {
      const en = typeof document !== 'undefined' && document.body.classList.contains('lang-en');
      tb.textContent = this.globalThreatOverlay
        ? (en ? `Threat·${this._globalDangerCount}` : `威胁·${this._globalDangerCount}格`)
        : (en ? 'Threat(T)' : '威胁(T)');
    }
    // 主动格（温润琥珀金）
    this.setHex(st.col, st.row, new THREE.Color(0xc29832));
    // 可移动格（克制混色权重，保留草地/森林/焦土/火山黑曜石原生地貌氛围，不泛白冲淡质感！）
    if (!this.moved) {
      this.reach = this.computeReach(st);
      const isLava = !!this.theme.lava;
      const tintMove = new THREE.Color(cb ? 0x0ea5e9 : (isLava ? 0x3b6ca8 : 0x3890d8));
      const tintContested = new THREE.Color(cb ? 0xa855f7 : 0x9b4dca);
      const moveAlpha = cb ? 0.50 : (isLava ? 0.22 : 0.16);
      const dangerAlpha = cb ? 0.56 : 0.36;
      for (const node of this.reach.values()) {
        if (node.noLand) continue;
        const base = this.hexBaseColor[this.hexId(node.c, node.r)];
        const inDanger = dangerSet.has(key(node.c, node.r));
        this.setHex(node.c, node.r, base.clone().lerp(inDanger ? tintContested : tintMove, inDanger ? dangerAlpha : moveAlpha));
      }
    }
    // 可攻击敌人
    if (this.canShoot(st)) {
      for (const e of this.aliveStacks(1)) this.attackable.add(e.id);
    } else {
      for (const e of this.adjacentEnemies(st)) this.attackable.add(e.id);
      if (!this.moved) {
        for (const node of this.reach.values()) {
          if (node.noLand) continue;
          for (const [c, r] of hexNeighbors(node.c, node.r)) {
            const e = this.stackAt(c, r);
            if (e && e.side === 1) this.attackable.add(e.id);
          }
        }
      }
    }
    const atkC = new THREE.Color(cb ? 0xf97316 : 0xc94238);
    for (const e of this.aliveStacks(1)) {
      if (this.attackable.has(e.id)) this.setHex(e.col, e.row, atkC);
    }
    // 战前战术布阵模式（第 1 回合首次行动前点击任意友军）：高亮 0–1 列可部署格与所选部队
    if (this.tacticsSelected && this.tacticsSelected.alive && this.round === 1 && !this.anyActionTaken && !this.activeSpell) {
      const tacTint = new THREE.Color(0x34d399);
      for (let c = 0; c <= 1; c++) {
        for (let r = 0; r < BR; r++) {
          if (this.obstacles.has(key(c, r))) continue;
          const base = this.hexBaseColor[this.hexId(c, r)];
          this.setHex(c, r, base.clone().lerp(tacTint, 0.56));
        }
      }
      this.setHex(this.tacticsSelected.col, this.tacticsSelected.row, new THREE.Color(0xfde047));
      if (this.tacticsRing) {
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
    const prevPos = st.mesh.position.clone();
    st.col = col; st.row = row;
    const w = this.hexWorld(col, row);
    const flyBase = st.t.fly ? 0.14 : 0;
    const dest = new THREE.Vector3(w.x, UNIT_Y + flyBase, w.z);
    // 立即锁定逻辑坐标与终点附近表现，并附带 0.18s 丝滑换位滑步与战术光环反馈
    st.mesh.position.copy(dest);
    if (prevPos.distanceToSquared(dest) > 0.04) {
      const gen = (st._reposeGen = (st._reposeGen || 0) + 1);
      playRigAnim(st.mesh, 'walk', { fade: 0.05, timeScale: 1.4, force: true });
      Tweens.add({
        dur: 0.18, ease: easeOut,
        onUpdate: k => {
          if (this._disposed || st._reposeGen !== gen || !st.alive) return;
          st.mesh.position.lerpVectors(prevPos, dest, k);
          st.mesh.position.y = UNIT_Y + flyBase + Math.sin(k * Math.PI) * 0.22;
        },
        onDone: () => {
          if (this._disposed || st._reposeGen !== gen || !st.alive) return;
          st.mesh.position.copy(dest);
          playRigAnim(st.mesh, 'idle', { fade: 0.1, loop: true });
        },
      });
    }
    this._spawnImpactRing(w.x, w.z, 0x34d399, 1.55);
    this.particles.burst(w.x, 0.7, w.z, { color: 0x34d399, n: 12, speed: 1.4, up: 2.0, life: 0.45 });
    this.ui.updateStackLabel(st);
  }

  /** 共享几何地面冲击波光环（骑枪冲锋/天界裁决/黑龙重击/暴击/战术换位共用，零 GPU 显存增长） */
  _spawnImpactRing(x, z, color = 0xffe484, maxScale = 2.2) {
    if (!this.root || this._disposed) return;
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const ring = new THREE.Mesh(getSharedImpactRingGeo(), mat);
    ring.position.set(x, UNIT_Y + 0.05, z);
    ring.scale.setScalar(0.5);
    this.root.add(ring);
    Tweens.add({
      dur: this.dur(0.36), ease: easeOut,
      onUpdate: k => {
        if (this._disposed) return;
        ring.scale.setScalar(0.5 + k * maxScale);
        mat.opacity = 0.88 * (1 - k);
      },
      onDone: () => { if (!this._disposed) { mat.dispose(); this.root.remove(ring); } },
    });
  }

  /** 共享几何升腾圣光/奥术光环（神圣复活/天界祈祷/祝福/天使复苏/急救帐篷共用，零 GPU 显存泄漏） */
  _spawnAscendingHalo(x, z, color = 0xfde047, height = 2.1, maxScale = 1.25) {
    if (!this.root || this._disposed) return;
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.92,
      blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const halo = new THREE.Mesh(getSharedHaloTorusGeo(), mat);
    halo.position.set(x, UNIT_Y + 0.14, z);
    halo.scale.setScalar(0.75);
    this.root.add(halo);
    Tweens.add({
      dur: this.dur(0.62), ease: easeOut,
      onUpdate: k => {
        if (this._disposed) return;
        halo.position.y = UNIT_Y + 0.14 + k * height;
        halo.scale.setScalar(0.75 + Math.sin(k * Math.PI * 0.85) * (maxScale - 0.75));
        halo.rotation.y += 0.12;
        mat.opacity = 0.92 * (1 - k);
      },
      onDone: () => { if (!this._disposed) { mat.dispose(); this.root.remove(halo); } },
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
    for (const [c, r] of hexNeighbors(target.col, target.row)) {
      const node = this.reach.get(key(c, r));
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
      const from = st.mesh.position.clone();
      const w = this.hexWorld(wp.c, wp.r);
      const flyBase = st.t.fly ? 0.14 : 0;
      const toPos = new THREE.Vector3(w.x, UNIT_Y + flyBase, w.z);
      if (st.type === 'champion' || st.type === 'champion2') {
        this.particles.burst(from.x, 0.24, from.z, { color: 0xd6b888, n: 5, speed: 1.1, up: 0.9, life: 0.34 });
      } else if (st.type === 'angel') {
        this.particles.burst(from.x, 0.72, from.z, { color: 0xfef08a, n: 3, speed: 0.7, up: 0.6, life: 0.36 });
      } else if (st.type === 'dragon') {
        this.particles.burst(from.x, 0.52, from.z, { color: 0xff6b2b, n: 3, speed: 0.8, up: 0.8, life: 0.32 });
      } else if (st.type === 'ghost') {
        this.particles.burst(from.x, 0.52, from.z, { color: 0x7dd3fc, n: 3, speed: 0.6, up: 0.7, life: 0.34 });
      }
      st.mesh.lookAt(w.x, from.y, w.z);
      Tweens.add({
        dur: this.dur(st.t.fly ? 0.12 : 0.14), ease: easeLinear,
        onUpdate: k => {
          st.mesh.position.lerpVectors(from, toPos, k);
          if (st.t.fly) {
            // 飞行兵种高空俯冲弧线 + 轻微侧倾翱翔姿态
            const isFirst = i === 0, isLast = i === waypoints.length - 1;
            const arcLift = (isFirst && isLast) ? Math.sin(k * Math.PI) * 1.25
              : isFirst ? Math.sin(k * Math.PI * 0.5) * 1.15
              : isLast ? Math.cos(k * Math.PI * 0.5) * 1.15
              : 1.15 + Math.sin(k * Math.PI) * 0.16;
            st.mesh.position.y = UNIT_Y + flyBase + arcLift;
          } else {
            st.mesh.position.y = UNIT_Y + Math.abs(Math.sin(k * Math.PI)) * (st.mesh.userData.hasSkeleton ? 0.10 : 0.16);
          }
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
    for (const [nc, nr] of hexNeighbors(def.col, def.row)) {
      const ally = this.stackAt(nc, nr);
      if (!ally || !ally.alive || ally === att || ally.side !== att.side) continue;
      if (ally.blindRounds > 0) continue;
      const ow = this.hexWorld(nc, nr);
      const ox = ow.x - dw.x, oz = ow.z - dw.z;
      const ol = Math.hypot(ox, oz) || 1;
      // 夹角 > 75°（侧翼或背刺夹击）即触发包抄加成
      if ((ax * ox + az * oz) / (al * ol) < 0.25) return true;
    }
    return false;
  }

  /** 查询指定六角格上的战术秘法符文 */
  runeAt(c, r) {
    return this.runeHexes?.get(key(c, r)) || null;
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
    const mats = [];
    st.mesh.traverse(o => {
      if (!o.isMesh || !o.material || !o.material.emissive) return;
      // 排除底座阵营光环，防止受击闪红覆盖阵营蓝/红自发光
      let p = o;
      while (p) { if (p.name === 'FactionRing') return; p = p.parent; }
      mats.push(o.material);
    });
    if (!mats.length) return;
    const gen = (st._flashGen = (st._flashGen || 0) + 1);
    for (const m of mats) {
      if (m.userData._origEmissiveHex === undefined) {
        m.userData._origEmissiveHex = m.emissive.getHex();
      }
      m.emissive.setRGB(0.85, 0.2, 0.1);
    }
    Tweens.add({
      dur: this.dur(0.28), ease: easeLinear,
      onUpdate: k => {
        if (this._disposed || st._flashGen !== gen) return;
        const v = 1 - k;
        for (const m of mats) m.emissive.setRGB(0.85 * v, 0.2 * v, 0.1 * v);
      },
      onDone: () => {
        if (this._disposed || st._flashGen !== gen) return;
        for (const m of mats) m.emissive.setHex(m.userData._origEmissiveHex ?? 0x000000);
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
    Tweens.add({
      dur: this.dur(0.19), ease: easeOut,
      onUpdate: k => {
        if (this._disposed || !def.alive || def._recoilGen !== gen) return;
        const s = Math.sin(k * Math.PI);
        def.mesh.position.x = dw.x + rx * s;
        def.mesh.position.z = dw.z + rz * s;
      },
      onDone: () => {
        if (this._disposed || !def.alive || def._recoilGen !== gen) return;
        def.mesh.position.x = dw.x;
        def.mesh.position.z = dw.z;
      },
    });
  }

  /** 战场持久地痕（灼烧焦土 / 冰霜结晶 / 神圣符印，使用全局共享几何与贴图，零显存泄漏） */
  _spawnGroundDecal(col, row, kind = 'scorch', radius = 1.15) {
    if (!this.root || this._disposed) return;
    const w = this.hexWorld(col, row);
    const mat = new THREE.MeshBasicMaterial({
      map: makeBattleDecalTexture(kind),
      transparent: true,
      opacity: kind === 'scorch' ? 0.85 : 0.78,
      depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const m = new THREE.Mesh(getSharedDecalGeo(), mat);
    m.position.set(w.x, UNIT_Y + 0.015, w.z);
    m.rotation.y = rand(0, Math.PI * 2);
    m.scale.setScalar(0.2);
    this.root.add(m);
    Tweens.add({
      dur: this.dur(0.24), ease: easeOut,
      onUpdate: k => { if (!this._disposed) m.scale.setScalar(0.2 + k * (radius - 0.2)); },
    });
    // 神圣与冰霜印记在数秒后优雅消散，灼痕则淡化留存至战局结束（随 root 统一回收）
    if (kind !== 'scorch') {
      Tweens.delay(this.dur(3.2), () => {
        if (this._disposed) return;
        Tweens.add({
          dur: this.dur(1.2), ease: easeLinear,
          onUpdate: k => { if (!this._disposed) mat.opacity = 0.78 * (1 - k); },
          onDone: () => { if (!this._disposed) { mat.dispose(); this.root.remove(m); } },
        });
      });
    } else {
      Tweens.delay(this.dur(2.0), () => {
        if (this._disposed) return;
        Tweens.add({
          dur: this.dur(1.6), ease: easeLinear,
          onUpdate: k => { if (!this._disposed) mat.opacity = 0.85 - k * 0.30; },
        });
      });
    }
  }

  /** 英雄施法奥术弹道（从指挥高台英雄手中射向目标格的弧线能量球与拖尾星火） */
  _spawnHeroSpellBolt(side, target, color = 0xc084fc) {
    const hv = side === 0 ? this.playerHeroVisual : this.enemyHeroVisual;
    if (!hv || !target || this._disposed) return;
    const from = new THREE.Vector3(hv.dais.position.x, 1.85, hv.dais.position.z);
    const tw = this.hexWorld(target.col, target.row);
    const to = new THREE.Vector3(tw.x, 0.85, tw.z);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
    const orb = new THREE.Mesh(getSharedSpellOrbGeo(), mat);
    orb.position.copy(from);
    this.root.add(orb);
    let lastSpark = 0;
    Tweens.add({
      dur: this.dur(0.24), ease: easeOut,
      onUpdate: k => {
        if (this._disposed) return;
        orb.position.lerpVectors(from, to, k);
        orb.position.y += Math.sin(k * Math.PI) * 2.1;
        orb.scale.setScalar(0.85 + Math.sin(k * Math.PI) * 0.65);
        if (k - lastSpark > 0.14) {
          lastSpark = k;
          this.particles?.burst(orb.position.x, orb.position.y, orb.position.z, { color, n: 3, speed: 0.7, up: 0.6, life: 0.28 });
        }
      },
      onDone: () => {
        if (!this._disposed) { mat.dispose(); this.root.remove(orb); }
      },
    });
  }

  shake(amt) { this.shakeAmt = Math.max(this.shakeAmt, amt); }

  killStack(st) {
    const mesh = st.mesh;
    sfx('death');
    this.ui.removeStackLabel(st);
    if (st.auraRing) st.auraRing.visible = false;
    if (st.defCrest) st.defCrest.visible = false;
    const soulCol = st.type === 'dragon' ? 0xff6b20 : (st.type === 'angel' ? 0xfde047 : (st.type === 'ghost' || st.type === 'skeleton' ? 0x7dd3fc : (st.side === 0 ? 0x93c5fd : 0xfca5a5)));
    this.particles.burst(mesh.position.x, 1.0, mesh.position.z,
      { color: soulCol, n: 26, speed: 1.7, up: 3.1, life: 1.05 });
    // 全灭震撼魂环与升腾英灵光柱（强化歼灭整支部队的仪式感，播完即刻释放零泄漏）
    const deathRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.56, 24),
      new THREE.MeshBasicMaterial({ color: soulCol, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    deathRing.rotation.x = -Math.PI / 2;
    deathRing.position.set(mesh.position.x, UNIT_Y + 0.06, mesh.position.z);
    this.root.add(deathRing);
    Tweens.add({
      dur: this.dur(0.55), ease: easeOut,
      onUpdate: k => {
        if (this._disposed) return;
        deathRing.scale.setScalar(1 + k * 2.1);
        deathRing.material.opacity = 0.85 * (1 - k);
      },
      onDone: () => { if (!this._disposed) { disposeObject3D(deathRing); this.root.remove(deathRing); } },
    });
    if (mesh.userData.hasSkeleton) {
      // 真实骨骼倒地动画（跪倒/折翼/倒伏），不再硬板纸侧翻！
      playRigAnim(mesh, 'death', { fade: 0.06, timeScale: this.speedMult, force: true });
      this.dyingMeshes.push(mesh);
      const startY = mesh.position.y;
      Tweens.add({
        dur: this.dur(0.62), ease: easeOut,
        onUpdate: k => { if (!this._disposed) mesh.position.y = startY - k * 0.22; },
        onDone: () => {
          Tweens.add({
            dur: this.dur(0.42), ease: easeLinear,
            onUpdate: k => {
              if (this._disposed) return;
              mesh.position.y = startY - 0.22 - k * 0.48;
              mesh.scale.setScalar(1 - k * 0.45);
            },
            onDone: () => {
              const idx = this.dyingMeshes.indexOf(mesh);
              if (idx >= 0) this.dyingMeshes.splice(idx, 1);
              this.root.remove(mesh);
              disposeObject3D(mesh);
            },
          });
        },
      });
      return;
    }
    const fallDir = st.side === 0 ? 1 : -1;
    Tweens.add({
      dur: this.dur(0.45), ease: easeOut,
      onUpdate: k => { mesh.rotation.z = fallDir * k * 1.35; mesh.position.y = UNIT_Y - k * 0.18; },
    });
    Tweens.add({
      dur: this.dur(0.32), ease: easeLinear, onUpdate: () => {},
      onDone: () => {
        Tweens.add({
          dur: this.dur(0.45),
          onUpdate: k => { mesh.position.y = UNIT_Y - 0.18 - k * 0.5; mesh.scale.setScalar(1 - k * 0.6); },
          onDone: () => { this.root.remove(mesh); disposeObject3D(mesh); },
        });
      },
    });
  }

  /** 真实 3D 羽箭弹道（共享几何零泄漏 + 随速度切线朝向 + 发光/炽焰尾迹粒子） */
  _spawnArrowProjectile(from, to, color = 0xffe9a0, baseDur = 0.28, onHit, { scale = 1.0, flaming = false } = {}) {
    const geos = getSharedArrowGeos();
    const grp = new THREE.Group();
    const shaft = new THREE.Mesh(geos.shaft, new THREE.MeshBasicMaterial({ color }));
    const tip = new THREE.Mesh(geos.tip, new THREE.MeshBasicMaterial({ color: flaming ? 0xffd180 : 0xffffff }));
    tip.position.z = 0.42;
    const trail = new THREE.Mesh(
      geos.trail,
      new THREE.MeshBasicMaterial({ color: flaming ? 0xff6b20 : color, transparent: true, opacity: flaming ? 0.82 : 0.66, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    trail.position.z = -0.60;
    // 十字立体箭羽（提升远程射击/箭雨/弩车飞行辨识度）
    const fletchMat = new THREE.MeshBasicMaterial({ color: flaming ? 0xffe4a0 : 0xfff8e1, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
    const fl1 = new THREE.Mesh(geos.fletch, fletchMat);
    fl1.position.set(0, 0, -0.32); fl1.rotation.x = Math.PI / 2;
    const fl2 = new THREE.Mesh(geos.fletch, fletchMat);
    fl2.position.set(0, 0, -0.32); fl2.rotation.y = Math.PI / 2; fl2.rotation.x = Math.PI / 2;
    grp.add(shaft, tip, trail, fl1, fl2);
    if (scale !== 1.0) grp.scale.setScalar(scale);
    grp.position.copy(from);
    this.root.add(grp);
    const prev = from.clone();
    const cur = new THREE.Vector3();
    let sparkMark = 0;
    const sparkStep = flaming ? 0.16 : 0.28;
    const sparkCol = flaming ? 0xff6b20 : color;
    Tweens.add({
      dur: this.dur(baseDur), ease: easeLinear,
      onUpdate: k => {
        if (this._disposed) return;
        cur.lerpVectors(from, to, k);
        cur.y += Math.sin(k * Math.PI) * 1.35;
        grp.position.copy(cur);
        if (k > 0.02) grp.lookAt(cur.clone().sub(prev).add(cur));
        if (k - sparkMark > sparkStep) {
          sparkMark = k;
          this.particles.burst(cur.x, cur.y, cur.z, { color: sparkCol, n: flaming ? 3 : 2, speed: flaming ? 0.7 : 0.45, up: flaming ? 0.55 : 0.2, life: flaming ? 0.30 : 0.22 });
        }
        prev.copy(cur);
      },
      onDone: () => {
        if (!this._disposed) this.particles.burst(to.x, to.y, to.z, { color: sparkCol, n: flaming ? 11 : 7, speed: flaming ? 1.9 : 1.5, up: 0.95, life: 0.32 });
        disposeObject3D(grp);
        this.root.remove(grp);
        if (!this._disposed) onHit?.();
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
    let behind = null, bestDot = 0.72;
    for (const [c, r] of hexNeighbors(def.col, def.row)) {
      const cand = this.stackAt(c, r);
      if (!cand || !cand.alive || cand === ignoreStack) continue;
      const cw = this.hexWorld(c, r);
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
    // 多层体积烈焰喷吐锥（外层炽橙炎浪 + 内层白金等离子焰心）
    const grp = new THREE.Group();
    grp.position.set(dw.x + nx * 0.35, 0.88, dw.z + nz * 0.35);
    grp.lookAt(dw.x + nx * 3.6, 0.88, dw.z + nz * 3.6);
    const outerCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.72, 2.95, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xff5a14, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    outerCone.rotateX(-Math.PI / 2);
    const coreCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 2.45, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffe484, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    coreCone.rotateX(-Math.PI / 2);
    grp.add(outerCone, coreCone);
    this.root.add(grp);
    playRichSfx('dragon_breath');
    this.onCameraPunch?.(grp.position, 0.32);
    this.ui.flashVignette('fire');
    this.particles.burst(dw.x + nx * 0.6, 0.9, dw.z + nz * 0.6, { color: 0xff6b20, n: 32, speed: 3.4, life: 0.65 });
    Tweens.add({
      dur: this.dur(0.45), ease: easeOut,
      onUpdate: k => {
        if (this._disposed) return;
        grp.scale.set(1 + k * 0.85, 1 + k * 0.85, 1 + k * 0.42);
        outerCone.material.opacity = 0.78 * (1 - k);
        coreCone.material.opacity = 0.92 * (1 - k);
      },
      onDone: () => { if (this._disposed) return; disposeObject3D(grp); this.root.remove(grp); },
    });
    return this.findBreathBehind(att.col, att.row, def, att);
  }

  /** 近战斩击弧光特效（剑光/利爪挥砍瞬间划破空间） */
  _spawnSlashArc(target, color = 0xffe49a) {
    const w = this.hexWorld(target.col, target.row);
    const arc = new THREE.Mesh(
      new THREE.TorusGeometry(0.62, 0.055, 6, 18, Math.PI * 0.95),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: THREE.DoubleSide })
    );
    arc.position.set(w.x, 0.85, w.z);
    arc.rotation.set(rand(-0.4, 0.4), rand(0, Math.PI * 2), rand(-0.6, 0.6));
    this.root.add(arc);
    Tweens.add({
      dur: this.dur(0.24), ease: easeOut,
      onUpdate: k => { arc.scale.setScalar(0.75 + k * 0.65); arc.rotation.z += 0.16; arc.material.opacity = 0.95 * (1 - k); },
      onDone: () => { disposeObject3D(arc); this.root.remove(arc); },
    });
  }

  /** 一键即时决算（零动画高速战术模拟，省去清扫低级野怪的漫长等待） */
  quickResolve() {
    if (this.over || this.cinematic) return;
    this.busy = true;
    this.over = true;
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
        // 幽灵汲魂灵球从受击目标反向飞回幽灵体内（直观呈现生命汲取！）
        const sFrom = new THREE.Vector3(dw.x, 0.9, dw.z);
        const sTo = new THREE.Vector3(att.mesh.position.x, 0.95, att.mesh.position.z);
        const sMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
        const sOrb = new THREE.Mesh(getSharedSpellOrbGeo(), sMat);
        sOrb.position.copy(sFrom);
        sOrb.scale.setScalar(0.75);
        this.root.add(sOrb);
        Tweens.add({
          dur: this.dur(0.32), ease: easeOut,
          onUpdate: k => {
            if (this._disposed) return;
            sOrb.position.lerpVectors(sFrom, sTo, k);
            sOrb.position.y += Math.sin(k * Math.PI) * 0.85;
            sMat.opacity = 0.92 * (1 - k * 0.35);
          },
          onDone: () => { if (!this._disposed) { sMat.dispose(); this.root.remove(sOrb); } },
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
        Tweens.delay(this.dur(0.24), () => {
          if (att.alive && def.alive && !this.over) this.attack(att, def, { shoot: true, secondStrike: true });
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
        if (wantDoubleMelee && att.alive && def.alive && !this.over) {
          Tweens.delay(this.dur(0.22), () => {
            if (att.alive && def.alive && !this.over) this.attack(att, def, { secondStrike: true });
            else this.finishAction();
          });
        } else {
          this.finishAction();
        }
      };

      if (canRetaliate) {
        def.retaliationsLeft--;
        if (def.retaliationsLeft <= 0) def.retaliated = true;
        Tweens.delay(this.dur(0.36), () => {
          if (def.alive && att.alive && !this.over) {
            this.attack(def, att, { retaliation: true });
            // 如果原攻方具备十字军/恶狼连击，将在反击完后由 _pendingSecond 接力
            if (wantDoubleMelee) this._pendingSecond = { att, def };
          } else afterRetal();
        });
      } else {
        Tweens.delay(this.dur(0.24), afterRetal);
      }
    };

    // 触发真实骨骼攻击动画（拉弓放箭 / 举剑蓄力斩 / 战马枪刺 / 龙颈吐息）
    playRigAnim(att.mesh, 'attack', { fade: 0.06, timeScale: this.speedMult * 1.15, force: true });

    if (shoot) {
      if (!att.infiniteAmmo) att.shotsLeft--;
      const fireDelay = att.mesh.userData.hasSkeleton ? this.dur(0.11) : 0;
      const fireShot = () => {
        if (this._disposed) return;
        sfx('arrow');
        const aw = this.hexWorld(att.col, att.row);
        const colHex = att.type === 'archer2' ? 0x86efac : 0xffe9a0;
        this._spawnArrowProjectile(
          new THREE.Vector3(aw.x, 0.98, aw.z),
          new THREE.Vector3(dw.x, 0.72, dw.z),
          colHex,
          0.26,
          doDamage
        );
        // 精锐神射手专属双箭齐飞光羽伴随弹道（纯视觉强化连射辨识度，共享几何零泄漏）
        if (att.type === 'archer2') {
          const zOff = secondStrike ? -0.22 : 0.22;
          this._spawnArrowProjectile(
            new THREE.Vector3(aw.x, 1.04, aw.z + zOff),
            new THREE.Vector3(dw.x, 0.76, dw.z + zOff * 0.65),
            0xd9f99d,
            0.27,
            null,
            { scale: 0.86 }
          );
        }
      };
      if (fireDelay > 0) Tweens.delay(fireDelay, fireShot); else fireShot();
    } else {
      const from = att.mesh.position.clone();
      const lunge = new THREE.Vector3(dw.x, from.y, dw.z).sub(from).multiplyScalar(0.42).add(from);
      Tweens.add({
        dur: this.dur(0.15), ease: easeOut,
        onUpdate: k => att.mesh.position.lerpVectors(from, lunge, k),
        onDone: () => {
          doDamage();
          Tweens.add({
            dur: this.dur(0.17),
            onUpdate: k => att.mesh.position.lerpVectors(lunge, from, k),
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
        const start = new THREE.Vector3(-OX - 1.5, 4.8, rand(-3, 3));
        this._spawnArrowProjectile(start, new THREE.Vector3(dw.x, 0.7, dw.z), 0x4ade80, 0.34, () => {
          if (e.alive && !this.over) {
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

  /** 施法时让英雄指挥台释放四系元素光环 + 真实战马扬蹄/主帅振臂骨骼施法动画 + 粒子爆发 */
  _heroCastAura(side, color = 0xc084fc) {
    const hv = side === 0 ? this.playerHeroVisual : this.enemyHeroVisual;
    if (!hv) return;
    const heroMesh = hv.mesh;
    if (heroMesh) playRigAnim(heroMesh, 'cast', { fade: 0.08, timeScale: this.speedMult, force: true });
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false });
    const ring = new THREE.Mesh(getSharedHaloTorusGeo(), ringMat);
    ring.position.set(hv.dais.position.x, 0.56, hv.dais.position.z);
    ring.scale.setScalar(1.48);
    this.root.add(ring);
    if (hv.sigil) hv.sigil.userData._castBoost = 1.0;
    this.particles?.burst(hv.dais.position.x, 1.35, hv.dais.position.z, { color, n: 18, speed: 2.0, up: 2.8, life: 0.68 });
    const baseHeroY = heroMesh ? heroMesh.position.y : 0.46;
    Tweens.add({
      dur: this.dur(0.52), ease: easeOut,
      onUpdate: k => {
        if (this._disposed) return;
        ring.position.y = 0.56 + k * 2.3;
        ring.scale.setScalar(1.48 + k * 1.15);
        ring.rotation.y += 0.12;
        ringMat.opacity = 0.92 * (1 - k);
        if (heroMesh) heroMesh.position.y = baseHeroY + Math.sin(k * Math.PI) * 0.22;
      },
      onDone: () => {
        if (heroMesh) heroMesh.position.y = baseHeroY;
        ringMat.dispose();
        this.root.remove(ring);
      },
    });
  }

  beamEffect(target, color) {
    const w = this.hexWorld(target.col, target.row);
    const beamMat = makeGrailBeamMaterial(color, 0.85);
    const beam = new THREE.Mesh(getSharedBeamGeo(), beamMat);
    beam.position.set(w.x, 4.7, w.z);
    this.root.add(beam);
    Tweens.add({
      dur: this.dur(0.52), ease: easeLinear,
      onUpdate: k => {
        if (this._disposed) return;
        beamMat.uniforms.uTime.value = k * 2.4;
        beamMat.uniforms.uOpacity.value = 0.85 * (1 - k);
        beam.scale.x = beam.scale.z = 0.9 + k * 1.4;
      },
      onDone: () => { if (this._disposed) return; disposeObject3D(beam); this.root.remove(beam); },
    });
  }

  explodeEffect(target, scaleMax = 4.2, color = 0xff7a2a) {
    sfx('fireball');
    const w = this.hexWorld(target.col, target.row);
    const ball = new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 12, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88 })
    );
    ball.position.set(w.x, 0.6, w.z);
    this.root.add(ball);
    // 地面冲击波光环
    const wave = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.65, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd76b, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    wave.rotation.x = -Math.PI / 2;
    wave.position.set(w.x, 0.22, w.z);
    this.root.add(wave);
    Tweens.add({
      dur: this.dur(0.42), ease: easeOut,
      onUpdate: k => {
        if (this._disposed) return;
        ball.scale.setScalar(1 + k * scaleMax); ball.material.opacity = 0.88 * (1 - k);
        wave.scale.setScalar(1 + k * scaleMax * 1.25); wave.material.opacity = 0.85 * (1 - k);
      },
      onDone: () => { if (this._disposed) return; disposeObject3D(ball); disposeObject3D(wave); this.root.remove(ball); this.root.remove(wave); },
    });
    this.particles.burst(w.x, 0.8, w.z, { color, n: 32, speed: 3.4, life: 0.72 });
    this._spawnGroundDecal(target.col, target.row, 'scorch', Math.min(2.4, 0.7 + scaleMax * 0.28));
    this.shake(0.32);
  }

  lightning(from, to, color = 0x9fd8ff) {
    const pts = [];
    const segs = 9;
    for (let i = 0; i <= segs; i++) {
      const p = from.clone().lerp(to, i / segs);
      if (i > 0 && i < segs) { p.x += rand(-0.35, 0.35); p.z += rand(-0.35, 0.35); }
      pts.push(p);
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1 });
    const line = new THREE.Line(g, m);
    this.root.add(line);
    Tweens.add({
      dur: this.dur(0.32), ease: easeLinear,
      onUpdate: k => { if (this._disposed) return; m.opacity = 1 - k; },
      onDone: () => { if (this._disposed) return; this.root.remove(line); g.dispose(); m.dispose(); },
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
    const schoolColors = { fire: 0xf97316, water: 0x38bdf8, air: 0xfde047, earth: 0x4ade80 };
    const sch = SPELL_META[key]?.school || 'air';
    const schCol = schoolColors[sch] || 0xc084fc;
    this._heroCastAura(0, schCol);
    if (target) this._spawnHeroSpellBolt(0, target, schCol);
    sfx('magic');
    playSpellSchoolSfx(sch, key);

    const lvl = this.hero.level;
    const sorc = (1 + 0.15 * this.skill('sorcery')) * (1 + (this.heroBonus.spellPct || 0));
    const done = () => { if (this._disposed) return; this.busy = false; this.checkEnd() || this.refreshUI(); };

    // 黑龙魔法免疫校验（单点敌方法术）
    const isMagicImmune = st => st && st.type === 'dragon';
    if (sp.target === 'enemy' && ['arrow', 'slow', 'blind'].includes(key) && isMagicImmune(target)) {
      this.beamEffect(target, 0xc084fc);
      this.ui.floaterAt(target, '魔法免疫！', 'buff');
      this.ui.battleLog(`黑龙免疫了【${sp.name}】！`, 'spell');
      Tweens.delay(this.dur(0.25), done);
      return;
    }

    if (key === 'arrow') {
      const dmg = Math.round((50 + 15 * (lvl - 1)) * sorc);
      const w = this.hexWorld(target.col, target.row);
      this.lightning(new THREE.Vector3(w.x + rand(-1, 1), 9, w.z + rand(-1, 1)), new THREE.Vector3(w.x, 0.6, w.z), 0x9fd8ff);
      this.lightning(new THREE.Vector3(w.x + rand(-1, 1), 9, w.z + rand(-1, 1)), new THREE.Vector3(w.x, 0.6, w.z), 0xc8e8ff);
      this.particles.burst(w.x, 0.8, w.z, { color: 0x7dd3fc, n: 20, speed: 2.8, up: 2.0, life: 0.45 });
      const impRing = new THREE.Mesh(
        new THREE.RingGeometry(0.28, 0.52, 24),
        new THREE.MeshBasicMaterial({ color: 0x93c5fd, transparent: true, opacity: 0.92, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      impRing.rotation.x = -Math.PI / 2;
      impRing.position.set(w.x, UNIT_Y + 0.08, w.z);
      this.root.add(impRing);
      Tweens.add({
        dur: this.dur(0.36), ease: easeOut,
        onUpdate: k => { if (!this._disposed) { impRing.scale.setScalar(1 + k * 2.2); impRing.material.opacity = 0.92 * (1 - k); } },
        onDone: () => { if (!this._disposed) { disposeObject3D(impRing); this.root.remove(impRing); } },
      });
      this.shake(0.18);
      Tweens.delay(this.dur(0.15), () => {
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
      Tweens.delay(this.dur(0.15), () => {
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
      Tweens.delay(this.dur(0.2), () => {
        const victims = [target];
        for (const [c, r] of hexNeighbors(target.col, target.row)) {
          const v = this.stackAt(c, r);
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
      Tweens.delay(this.dur(0.15), done);
    } else if (key === 'bless') {
      target.blessRounds = 4;
      this.ui.updateStackLabel(target);
      this.beamEffect(target, 0xffd76b);
      const w = this.hexWorld(target.col, target.row);
      this._spawnAscendingHalo(w.x, w.z, 0xffd76b, 1.75, 1.08);
      this.particles.burst(w.x, 0.7, w.z, { color: 0xffd76b, n: 16, speed: 1.0, up: 2.2, life: 0.8 });
      this.ui.floaterAt(target, '祝福', 'buff');
      this.ui.battleLog(`英雄施放【祝福】，${target.t.name} 将造成最大伤害`, 'spell');
      Tweens.delay(this.dur(0.15), done);
    } else if (key === 'shield') {
      target.shieldRounds = 4;
      this.ui.updateStackLabel(target);
      this.beamEffect(target, 0xd4af37);
      // 立体六角结晶护盾穹顶脉冲特效
      const sw = this.hexWorld(target.col, target.row);
      const dome = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.95, 1),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, wireframe: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      dome.position.set(sw.x, 0.95, sw.z);
      this.root.add(dome);
      Tweens.add({
        dur: this.dur(0.65), ease: easeOut,
        onUpdate: k => { if (!this._disposed) { dome.scale.setScalar(0.65 + k * 0.55); dome.rotation.y += 0.09; dome.material.opacity = 0.85 * (1 - k); } },
        onDone: () => { if (!this._disposed) { disposeObject3D(dome); this.root.remove(dome); } },
      });
      this.ui.floaterAt(target, '石肤护盾', 'buff');
      this.ui.battleLog(`英雄施放【石肤护盾】，${target.t.name} 受到近战伤害 -30%`, 'spell');
      Tweens.delay(this.dur(0.15), done);
    } else if (key === 'bloodlust') {
      target.bloodlustRounds = 3;
      this.ui.updateStackLabel(target);
      this.beamEffect(target, 0xef4444);
      // 绯红狂暴螺旋气旋特效
      const bw = this.hexWorld(target.col, target.row);
      const vortex = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.07, 6, 20),
        new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      vortex.rotation.x = Math.PI / 2;
      vortex.position.set(bw.x, 0.25, bw.z);
      this.root.add(vortex);
      this.particles.burst(bw.x, 0.8, bw.z, { color: 0xef4444, n: 18, speed: 2.2, up: 2.8, life: 0.65 });
      Tweens.add({
        dur: this.dur(0.55), ease: easeOut,
        onUpdate: k => { if (!this._disposed) { vortex.position.y = 0.25 + k * 1.65; vortex.scale.setScalar(1 + k * 0.45); vortex.rotation.z += 0.25; vortex.material.opacity = 0.92 * (1 - k); } },
        onDone: () => { if (!this._disposed) { disposeObject3D(vortex); this.root.remove(vortex); } },
      });
      this.ui.floaterAt(target, '嗜血狂暴', 'crit');
      this.ui.battleLog(`英雄施放【嗜血狂暴】，${target.t.name} 攻击 +4 且近战伤害 +15%`, 'spell');
      Tweens.delay(this.dur(0.15), done);
    } else if (key === 'blind') {
      if (target.type === 'skeleton' || target.type === 'ghost') {
        this.ui.floaterAt(target, '亡灵免疫！', 'buff');
        this.ui.battleLog(`亡灵部队免疫【失明术】！`, 'spell');
      } else {
        target.blindRounds = 2;
        this.ui.updateStackLabel(target);
        this.beamEffect(target, 0xfbbf24);
        // 暗金日蚀晕眩双环
        const blw = this.hexWorld(target.col, target.row);
        const ecl = new THREE.Mesh(
          new THREE.TorusGeometry(0.46, 0.05, 6, 20),
          new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.92, depthWrite: false })
        );
        ecl.rotation.x = Math.PI / 2;
        ecl.position.set(blw.x, 1.55, blw.z);
        this.root.add(ecl);
        Tweens.add({
          dur: this.dur(0.75), ease: easeLinear,
          onUpdate: k => { if (!this._disposed) { ecl.rotation.z += 0.22; ecl.rotation.y = Math.sin(k * Math.PI * 2) * 0.4; ecl.material.opacity = 0.92 * (1 - k * 0.85); } },
          onDone: () => { if (!this._disposed) { disposeObject3D(ecl); this.root.remove(ecl); } },
        });
        this.ui.floaterAt(target, '失明！', 'buff');
        this.ui.battleLog(`英雄施放【失明术】，${target.t.name} 暂时无法行动`, 'spell');
      }
      Tweens.delay(this.dur(0.2), done);
    } else if (key === 'frost') {
      const dmg = Math.round((35 + 12 * (lvl - 1)) * sorc);
      const ringHexes = hexNeighbors(target.col, target.row);
      // 破土冰晶尖刺阵 + 寒冰冲击环
      const iceGrp = new THREE.Group();
      const iceMat = new THREE.MeshStandardMaterial({
        color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.75,
        roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.88,
      });
      const spikes = [];
      for (const [c, r] of ringHexes) {
        if (c < 0 || r < 0 || c >= BC || r >= BR) continue;
        const w = this.hexWorld(c, r);
        this.particles.burst(w.x, 0.7, w.z, { color: 0x38bdf8, n: 12, speed: 1.8, up: 2.4, life: 0.7 });
        const spk = new THREE.Mesh(new THREE.ConeGeometry(0.32, 1.65, 5), iceMat);
        spk.position.set(w.x, -0.5, w.z);
        spk.rotation.set(rand(-0.2, 0.2), rand(0, 3), rand(-0.2, 0.2));
        iceGrp.add(spk);
        spikes.push(spk);
      }
      this.root.add(iceGrp);
      this._spawnGroundDecal(target.col, target.row, 'frost', 2.25);
      Tweens.add({
        dur: this.dur(0.68), ease: easeOut,
        onUpdate: k => {
          if (this._disposed) return;
          const up = k < 0.35 ? k / 0.35 : 1;
          const fade = k > 0.6 ? (1 - k) / 0.4 : 1;
          for (const spk of spikes) spk.position.y = -0.5 + up * 1.15;
          iceMat.opacity = 0.88 * fade;
        },
        onDone: () => { if (!this._disposed) { disposeObject3D(iceGrp); this.root.remove(iceGrp); } },
      });
      this.shake(0.22);
      Tweens.delay(this.dur(0.2), () => {
        let hits = 0;
        for (const [c, r] of ringHexes) {
          const v = this.stackAt(c, r);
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
      // 三联天外陨石雨呼啸砸落 + 熔岩尾迹 + 震撼爆炸！
      const meteors = [
        { ox: 0, oz: 0, delay: 0, scale: 1.0 },
        { ox: -1.15, oz: 0.72, delay: 0.06, scale: 0.76 },
        { ox: 1.05, oz: -0.68, delay: 0.11, scale: 0.72 },
      ];
      let landed = 0;
      for (const mt of meteors) {
        Tweens.delay(this.dur(mt.delay), () => {
          if (this._disposed) return;
          const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.64 * mt.scale, 0),
            new THREE.MeshStandardMaterial({ color: 0x3b2218, emissive: 0xff5a18, emissiveIntensity: 1.5, roughness: 0.7 })
          );
          const mFrom = new THREE.Vector3(w.x + mt.ox - 4.2, 12.5, w.z + mt.oz - 2.4);
          const mTo = new THREE.Vector3(w.x + mt.ox, 0.45, w.z + mt.oz);
          rock.position.copy(mFrom);
          this.root.add(rock);
          let trailMark = 0;
          Tweens.add({
            dur: this.dur(0.32), ease: easeLinear,
            onUpdate: k => {
              if (this._disposed) return;
              rock.position.lerpVectors(mFrom, mTo, k);
              rock.rotation.x += 0.25; rock.rotation.z += 0.18;
              if (k - trailMark > 0.16) {
                trailMark = k;
                this.particles.burst(rock.position.x, rock.position.y, rock.position.z, { color: 0xff6b20, n: 4, speed: 0.9, up: 0.8, life: 0.35 });
              }
            },
            onDone: () => {
              disposeObject3D(rock); this.root.remove(rock);
              if (this._disposed) return;
              if (++landed === 1) {
                this.ui.flashVignette('fire');
                this.onCameraPunch?.(mTo, 0.42);
                this.explodeEffect(target, 5.8, 0xff4411);
                const victims = [target];
                for (const [c, r] of hexNeighbors(target.col, target.row)) {
                  const v = this.stackAt(c, r);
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
                this.particles.burst(mTo.x, 0.7, mTo.z, { color: 0xff6b20, n: 18, speed: 2.8, up: 2.6, life: 0.58 });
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
      Tweens.delay(this.dur(0.14), () => {
        if (!this._disposed) {
          this._spawnImpactRing(rw.x, rw.z, 0xfff8dc, 1.8);
          this._spawnAscendingHalo(rw.x, rw.z, 0xfff8dc, 2.1, 1.02);
        }
      });
      this.ui.flashVignette('gold');
      playRichSfx('grail');
      const w = this.hexWorld(target.col, target.row);
      this.particles.burst(w.x, 0.9, w.z, { color: 0xfde047, n: 26, speed: 1.5, up: 3.1, life: 0.95 });
      Tweens.delay(this.dur(0.18), () => {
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
      Tweens.delay(this.dur(0.24), done);
    } else if (key === 'inferno') {
      const dmg = Math.round((55 + 16 * (lvl - 1)) * sorc);
      this.ui.flashVignette('fire');
      this.onCameraPunch?.(target.mesh.position, 0.38);
      this.explodeEffect(target, 6.8, 0xff3b14);
      const iw = this.hexWorld(target.col, target.row);
      this._spawnImpactRing(iw.x, iw.z, 0xff5a14, 4.2);
      Tweens.delay(this.dur(0.12), () => { if (!this._disposed) this._spawnImpactRing(iw.x, iw.z, 0xffd76b, 3.6); });
      this.shake(0.32);
      const enemies = this.aliveStacks(1).filter(e => hexDistance(target.col, target.row, e.col, e.row) <= 2);
      for (const e of enemies) {
        this.beamEffect(e, 0xff4810);
        const ew = this.hexWorld(e.col, e.row);
        this.particles.burst(ew.x, 0.9, ew.z, { color: 0xff5a18, n: 22, speed: 2.8, up: 3.4, life: 0.78 });
      }
      Tweens.delay(this.dur(0.24), () => {
        let hitN = 0;
        for (const e of enemies) {
          if (isMagicImmune(e)) { this.ui.floaterAt(e, '魔法免疫', 'buff'); continue; }
          this.applyDamage(e, dmg, 'fire'); hitN++;
        }
        this.ui.battleLog(`英雄召唤【地狱火海】！2格烈焰吞没 ${hitN} 支敌军各造成 ${dmg} 火伤！`, 'spell');
        done();
      });
    } else if (key === 'chain') {
      const targets = [target];
      const others = this.aliveStacks(1).filter(s => s !== target)
        .sort((a, b) => hexDistance(target.col, target.row, a.col, a.row) - hexDistance(target.col, target.row, b.col, b.row));
      targets.push(...others.slice(0, 2));
      const dmgs = [60 + 10 * (lvl - 1), 45 + 7 * (lvl - 1), 30 + 5 * (lvl - 1)].map(d => Math.round(d * sorc));
      let i = 0, prevPos = null;
      const strike = () => {
        if (i >= targets.length) { done(); return; }
        const t = targets[i];
        if (t.alive) {
          const w = this.hexWorld(t.col, t.row);
          const toPos = new THREE.Vector3(w.x, 0.7, w.z);
          this.lightning(new THREE.Vector3(w.x + rand(-0.8, 0.8), 8.5, w.z + rand(-0.8, 0.8)), toPos, 0xc8e8ff);
          this.lightning(new THREE.Vector3(w.x + rand(-0.6, 0.6), 8.5, w.z + rand(-0.6, 0.6)), toPos, 0x60a5fa);
          if (prevPos) {
            this.lightning(prevPos, toPos, 0x9fd8ff);
            this.lightning(prevPos, toPos, 0xffffff);
          }
          this.particles.burst(w.x, 0.85, w.z, { color: 0x93c5fd, n: 16, speed: 2.6, up: 2.2, life: 0.45 });
          prevPos = toPos;
          this.shake(0.14);
          if (isMagicImmune(t)) {
            this.ui.floaterAt(t, '魔法免疫', 'buff');
          } else {
            const kills = this.applyDamage(t, dmgs[i], 'bolt');
            this.ui.battleLog(`【连环闪电】第${i + 1}击命中 ${t.t.name}，${dmgs[i]} 伤害${kills ? `，击杀 ${kills}` : ''}`, 'spell');
          }
        }
        i++;
        Tweens.delay(this.dur(0.28), strike);
      };
      strike();
    }
  }

  // ---------- 撤退 ----------
  retreat() {
    if (this.busy || this.over || !this.active || this.active.side !== 0) return;
    this.over = true;
    this.clearHighlight();
    this.marker.visible = false;
    const surviving = [];
    for (const st of this.aliveStacks(0)) {
      st.count -= Math.floor(st.count * 0.25);
      if (st.count > 0) surviving.push({ type: st.type, count: st.count });
    }
    this.ui.battleLog('英雄下令撤退！损失 25% 兵力', 'round');
    sfx('lose');
    Tweens.delay(0.22, () => this.onEnd('retreat', surviving, this.kills));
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
      const hpRatio = pool / Math.max(this.poolOf({ ...def, count: def.maxCount, topHP: def.t.hp }), 1);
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
      let bestCluster = null, bestCnt = 1;
      for (const t of vulnTargets) {
        let pHits = 1, eHits = 0;
        for (const [nc, nr] of hexNeighbors(t.col, t.row)) {
          const occ = this.stackAt(nc, nr);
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
        for (const [nc, nr] of hexNeighbors(bestCluster.col, bestCluster.row)) {
          const v = this.stackAt(nc, nr);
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
    this.lightning(new THREE.Vector3(w.x, 8.5, w.z), new THREE.Vector3(w.x, 0.7, w.z), 0xff6b5a);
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
    let bestPlan = null, bestScore = -Infinity;
    for (const node of reach.values()) {
      if (node.noLand) continue;
      let hitBest = null, hitScore = -Infinity;
      for (const [c, r] of hexNeighbors(node.c, node.r)) {
        const e = this.stackAt(c, r);
        if (!e || e.side !== foeSide) continue;
        let sc = this.scoreTarget(st, e);
        if (st.type === 'dragon') {
          const b = this.findBreathBehind(node.c, node.r, e, st);
          if (b) sc += b.side === foeSide ? (this.threatOf(b) * 0.75 + 35) : -(this.threatOf(b) * 0.9 + 45);
        }
        if (sc > hitScore) { hitScore = sc; hitBest = e; }
      }
      let score;
      const rune = this.runeAt(node.c, node.r);
      const isWounded = st.count < st.maxCount || st.topHP < st.t.hp;
      const inMoatPenalty = (this.isSiege && !st.t.fly && st.side === 0 && this.moatHexes?.has(key(node.c, node.r))) ? -28 : 0;
      if (hitBest) {
        const distScore = isJoust ? node.d * (st.type === 'champion2' ? 14 : 10) : (spd - node.d) * 0.5;
        score = hitScore + distScore + inMoatPenalty;
        if (rune?.kind === 'power') score += Math.abs(hitScore) * 0.22 + 12;
        else if (rune?.kind === 'heal' && isWounded) score += 22;
      } else {
        let nearest = Infinity;
        for (const t of targets) {
          const d = hexDistance(node.c, node.r, t.col, t.row);
          const w = d - this.threatOf(t) / 400;
          if (w < nearest) nearest = w;
        }
        score = -1000 - nearest * 10 + inMoatPenalty;
        if (rune?.kind === 'power') score += 28;
        else if (rune?.kind === 'heal' && isWounded) score += 35;
        else if (rune?.kind === 'mana' && (st.side === 0 || this.enemyHero?.canCast)) score += 16;
        if (st.t.shots && (st.infiniteAmmo || st.shotsLeft > 0)) score -= 300;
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
    this.particles.update(dt);
    this._updateAmbientMotes(dt);
    // 黑龙巢穴熔岩动态流动与上升火星
    if (this.lavaMat) {
      if (this.lavaMat.uniforms?.uTime) this.lavaMat.uniforms.uTime.value = this.time;
      if (Math.random() < dt * 9) {
        const a = Math.random() * Math.PI * 2;
        this.particles.burst(Math.cos(a) * 14, 0.25, Math.sin(a) * 10, { color: 0xff7824, n: 1, speed: 0.55, up: 3.6, life: 1.35 });
      }
    }
    if (this.fireBalls) {
      for (let i = 0; i < this.fireBalls.length; i++) {
        const f = this.fireBalls[i];
        const s = 1 + Math.sin(this.time * 9 + i * 1.7) * 0.18;
        f.scale.set(s, s * (1 + Math.sin(this.time * 13 + i) * 0.12), s);
        if (Math.random() < dt * 2.2) {
          this.particles.burst(f.position.x, f.position.y + 0.15, f.position.z, { color: 0xff9a34, n: 1, speed: 0.35, up: 1.8, life: 0.72 });
        }
      }
    }
    if (this.battleBanners) {
      for (let i = 0; i < this.battleBanners.length; i++) {
        const b = this.battleBanners[i];
        b.pivot.rotation.y = b.baseY + Math.sin(this.time * 3.4 + i * 1.8) * 0.24;
      }
    }
    // 英雄指挥台魔纹呼吸脉动（施法时短暂爆发增亮）+ 急救帐篷灯笼微光律动
    for (const hv of [this.playerHeroVisual, this.enemyHeroVisual]) {
      if (!hv?.sigil?.material) continue;
      if (hv.sigil.userData._castBoost > 0) hv.sigil.userData._castBoost = Math.max(0, hv.sigil.userData._castBoost - dt * 1.6);
      const boost = hv.sigil.userData._castBoost || 0;
      hv.sigil.material.opacity = 0.30 + Math.sin(this.time * 2.6) * 0.08 + boost * 0.45;
      hv.sigil.scale.setScalar(1 + Math.sin(this.time * 2.6) * 0.03 + boost * 0.14);
    }
    if (this.tentLamps && this.tentLamps.length) {
      const lp = 1.05 + Math.sin(this.time * 5.2) * 0.22;
      for (const m of this.tentLamps) m.emissiveIntensity = lp;
    }
    if (this.moatWaterMat?.uniforms?.uTime) {
      this.moatWaterMat.uniforms.uTime.value = this.time;
    }
    if (this.moatMeshes && this.moatMeshes.length) {
      for (const mm of this.moatMeshes) {
        const wv = Math.sin(this.time * 2.8 + mm.row * 0.9);
        mm.rim.material.opacity = 0.48 + wv * 0.16;
      }
    }
    if (this.hoverLandRing && this.hoverLandRing.visible) {
      this.hoverLandRing.scale.setScalar(0.94 + Math.sin(this.time * 6.2) * 0.08);
    }
    if (this.tacticsRing && this.tacticsRing.visible) {
      const tp = Math.sin(this.time * 5.8);
      this.tacticsRing.scale.setScalar(0.96 + tp * 0.09);
      this.tacticsRing.material.opacity = 0.70 + tp * 0.24;
    }
    // 战场战术秘法符文六角格脉动旋转（空置时上方浮现微光晶石，部队进驻后晶石隐匿不穿模）
    if (this.runeHexes && this.runeHexes.size) {
      for (const rn of this.runeHexes.values()) {
        rn.outer.rotation.z += dt * 0.55;
        rn.inner.rotation.z -= dt * 1.05;
        const p = Math.sin(this.time * 3.4 + rn.col);
        rn.outer.material.opacity = 0.78 + p * 0.16;
        rn.inner.material.opacity = 0.74 + p * 0.18;
        rn.core.material.opacity = 0.28 + p * 0.10;
        if (rn.crystal) {
          const occ = this.stackAt(rn.col, rn.row);
          rn.crystal.visible = !occ;
          if (!occ) {
            rn.crystal.rotation.y += dt * 1.9;
            rn.crystal.position.y = 0.42 + Math.sin(this.time * 3.2 + rn.row) * 0.09;
          }
        }
      }
    }
    // 实时同步 3D 部队状态光环颜色与律动（祝福/嗜血/石肤护盾/减速/失明）
    for (const st of this.stacks) {
      if (!st.auraRing) continue;
      if (!st.alive) { st.auraRing.visible = false; continue; }
      let col = null;
      if (st.blindRounds > 0) col = 0x9333ea;
      else if (st.bloodlustRounds > 0) col = 0xef4444;
      else if (st.blessRounds > 0) col = 0xfde047;
      else if (st.shieldRounds > 0) col = 0x38bdf8;
      else if (st.slowRounds > 0) col = 0x93c5fd;
      if (col !== null) {
        st.auraRing.visible = true;
        st.auraRing.material.color.setHex(col);
        const pulse = Math.sin(this.time * 4.6 + st.id);
        st.auraRing.scale.setScalar(1 + pulse * 0.06);
        st.auraRing.material.opacity = 0.62 + pulse * 0.22;
      } else {
        st.auraRing.visible = false;
      }
    }
    if (this.catapultTargetRing && this.catapultTargetRing.visible) {
      this.catapultTargetRing.scale.setScalar(0.92 + Math.sin(this.time * 5.4) * 0.11);
      this.catapultTargetRing.material.opacity = 0.62 + Math.sin(this.time * 5.4) * 0.28;
    }
    if (this.aoeRing && this.aoeRing.visible) {
      this.aoeRing.rotation.z += dt * 0.9;
      this.aoeRing.material.opacity = 0.56 + Math.sin(this.time * 6.0) * 0.24;
    }
    if (this.meleeArrow && this.meleeArrow.visible) {
      this.meleeArrow.position.y = UNIT_Y + 0.04 + Math.sin(this.time * 7.5) * 0.045;
    }
    if (this._sunBeams && this._sunBeams.length) {
      for (const bm of this._sunBeams) {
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
    // 英雄施法准备时点亮指挥高台法术元素符环
    if (this.playerHeroVisual?.sigil) {
      const sig = this.playerHeroVisual.sigil;
      if (this.activeSpell) {
        const schCols = { fire: 0xf97316, water: 0x38bdf8, air: 0xfde047, earth: 0x4ade80 };
        const sc = SPELL_META[this.activeSpell]?.school || 'air';
        sig.material.color.setHex(schCols[sc] || 0xc084fc);
        sig.material.opacity = 0.62 + Math.sin(this.time * 6.5) * 0.24;
        sig.scale.setScalar(1.06 + Math.sin(this.time * 6.5) * 0.08);
      } else {
        sig.material.color.setHex(0x60a5fa);
        sig.material.opacity = 0.34;
        sig.scale.setScalar(1);
      }
    }
    // 更新左右指挥台主帅骨骼待机/施法动画 & 阵亡单位倒地骨骼动画
    if (this.playerHeroVisual?.mesh) updateRigAnim(this.playerHeroVisual.mesh, dt);
    if (this.enemyHeroVisual?.mesh) updateRigAnim(this.enemyHeroVisual.mesh, dt);
    if (this.dyingMeshes && this.dyingMeshes.length) {
      for (const dm of this.dyingMeshes) updateRigAnim(dm, dt);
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
        this.activeRing.material.color.setHex(st.side === 0 ? 0xffd76b : 0xf87171);
      }
    } else {
      this.marker.visible = false;
      if (this.activeRing) this.activeRing.visible = false;
    }
    for (const st of this.stacks) {
      if (!st.alive) continue;
      updateRigAnim(st.mesh, dt);
      if (st.defCrest) {
        st.defCrest.visible = !!st.defending;
        if (st.defending) st.defCrest.material.opacity = 0.42 + Math.sin(this.time * 4.2 + st.id) * 0.16;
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
        // 接地投影随飞行高度动态柔化缩放（真实悬空空间感）
        const cs = st.mesh.userData.contactShadow;
        if (cs && st.t.fly) {
          cs.position.y = 0.018 - hoverY;
          const lift = Math.max(0, st.mesh.position.y - UNIT_Y);
          cs.material.opacity = Math.max(0.28, 0.78 - lift * 0.25);
        }
        if (st.mesh.userData.fromGltf && !st.mesh.userData.hasSkeleton) {
          const anim = st.mesh.userData.anim;
          if (!anim || !anim.legs) tiltNode(st.mesh).rotation.x = Math.sin(this.time * 1.5 + st.id) * 0.015;
        }
      } else if (st.t.fly && st.mesh.userData.contactShadow) {
        const lift = Math.max(0, st.mesh.position.y - UNIT_Y);
        st.mesh.userData.contactShadow.position.y = 0.018 - lift;
        st.mesh.userData.contactShadow.material.opacity = Math.max(0.22, 0.78 - lift * 0.34);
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
          for (const m of anim.ghostMats) m.opacity = op;
        }
        if (anim.cape) anim.cape.rotation.x = 0.22 + Math.sin(this.time * 2.2 + st.id) * 0.08;
      }
      this.ui.positionStackLabel(st, camera);
    }
  }

  dispose() {
    this._disposed = true;
    this.over = true;
    const tb = typeof document !== 'undefined' ? document.getElementById('btn-threat-all') : null;
    if (tb) {
      tb.classList.remove('btn-active');
      const en = typeof document !== 'undefined' && document.body.classList.contains('lang-en');
      tb.textContent = en ? 'Threat(T)' : '威胁(T)';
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
    this.pos.fill(-999);
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({
      map: makeSoftParticleTexture(),
      size: 0.36, vertexColors: true, transparent: true, opacity: 0.95,
      alphaTest: 0.01,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    root.add(this.points);
    this.cursor = 0;
    this.tmp = new THREE.Color();
  }
  burst(x, y, z, { color = 0xffd76b, n = 12, speed = 1.6, up = 2.0, life = 0.6 } = {}) {
    this.tmp.set(color);
    for (let i = 0; i < n; i++) {
      const idx = this.cursor;
      this.cursor = (this.cursor + 1) % this.N;
      this.pos[idx * 3] = x; this.pos[idx * 3 + 1] = y; this.pos[idx * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI - Math.PI / 2;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.vel[idx * 3] = Math.cos(a) * Math.cos(e) * sp;
      this.vel[idx * 3 + 1] = Math.abs(Math.sin(e)) * sp * 0.5 + up * (0.5 + Math.random() * 0.5);
      this.vel[idx * 3 + 2] = Math.sin(a) * Math.cos(e) * sp;
      this.life[idx] = life * (0.6 + Math.random() * 0.7);
      const vary = 0.7 + Math.random() * 0.5;
      this.col[idx * 3] = Math.min(1, this.tmp.r * vary);
      this.col[idx * 3 + 1] = Math.min(1, this.tmp.g * vary);
      this.col[idx * 3 + 2] = Math.min(1, this.tmp.b * vary);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
  update(dt) {
    let any = false;
    for (let i = 0; i < this.N; i++) {
      if (this.life[i] <= 0) continue;
      any = true;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -999; continue; }
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.vel[i * 3 + 1] -= 5.2 * dt;
    }
    if (any) this.geo.attributes.position.needsUpdate = true;
  }
}
