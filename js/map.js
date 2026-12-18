// ================= 冒险大地图 =================
import * as THREE from 'three';
import { UNITS, MAP, MINES, ARTIFACTS, SKILLS } from './config.js';
import { DIFF } from './difficulty.js';
import { makeNoise, fbm, rand, randInt, choice, clamp, Tweens, easeLinear, makeTextSprite, sfx, MinHeap, disposeObject3D, tiltNode } from './utils.js';
import { createHero, createCastle, createMine, createUnit, createLandmark, makePickup, makeArtifact } from './assets/factory.js';
import { makeDetailTexture, makeWaterTexture, makeCloudSprite, makeGlowSprite, makeMoonSprite, makeSkyMaterial } from './textures.js';
import { makeOceanMaterial, makeAtmosphereSkyMaterial, bakeShoreDistanceTexture } from './shaders.js';
import { LANDMARKS, MERCENARY_POOL, ARTIFACTS_FULL, ARTIFACT_SETS, SCENARIOS } from './content.js';

// 日夜循环（秒/周期）与关键帧（强化昼间饱和度与黄金黄昏质感）
const DAY_LEN = 240;
const SKY_KEYS = [
  { t: 0.0,  top: 0x0b1230, hor: 0x1d2a52, sunI: 0.22, hemiI: 0.38, fog: 0x142042, sunC: 0x99bfff, star: 1,   cloud: 0.28, glow: 0.12 },
  { t: 0.22, top: 0x4676c4, hor: 0xf6b98b, sunI: 1.05, hemiI: 0.72, fog: 0xd9b08e, sunC: 0xffd29b, star: 0,   cloud: 0.80, glow: 0.75 },
  { t: 0.35, top: 0x2c78d4, hor: 0xaad8f5, sunI: 1.58, hemiI: 1.02, fog: 0x8cc2eb, sunC: 0xfff5de, star: 0,   cloud: 0.95, glow: 0.45 },
  { t: 0.68, top: 0x2c78d4, hor: 0xaad8f5, sunI: 1.58, hemiI: 1.02, fog: 0x8cc2eb, sunC: 0xfff5de, star: 0,   cloud: 0.95, glow: 0.45 },
  { t: 0.80, top: 0x4b3b75, hor: 0xf58e58, sunI: 1.02, hemiI: 0.64, fog: 0xdca07c, sunC: 0xff9b4d, star: 0,   cloud: 0.72, glow: 0.85 },
  { t: 0.92, top: 0x0b1230, hor: 0x1d2a52, sunI: 0.22, hemiI: 0.38, fog: 0x142042, sunC: 0x99bfff, star: 1,   cloud: 0.28, glow: 0.12 },
  { t: 1.0,  top: 0x0b1230, hor: 0x1d2a52, sunI: 0.22, hemiI: 0.38, fog: 0x142042, sunC: 0x99bfff, star: 1,   cloud: 0.28, glow: 0.12 },
];

const { W: MW, H: MH, TILE } = MAP;
const key = (x, y) => x + ',' + y;

// 模块级共享柔光圆形粒子贴图（避免 PointsMaterial 默认渲染硬边方块，且 shared=true 保证零显存增长）
let _weatherDotTex = null;
function getWeatherDotTexture() {
  if (_weatherDotTex) return _weatherDotTex;
  const cv = document.createElement('canvas');
  cv.width = 32; cv.height = 32;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.72)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  _weatherDotTex = tex;
  return tex;
}

export class WorldMap {
  /**
   * @param {THREE.Scene} scene
   * @param {object} events { onPickup, onMine, onCastle, onArtifact, onEncounter, onArrive, toast }
   */
  constructor(scene, events) {
    this.scene = scene;
    this.events = events;
    this.type = [];          // 地块类型 water/grass/forest/mountain
    this.tileH = [];         // 地块高度
    this.objects = new Map(); // key -> { kind, x, y, mesh, label, data }
    this.pathTiles = new Set();
    this.moving = false;
    this.pending = null;      // 移动结束后的待触发对象
    this._undoState = null;   // 撤销快照 { x, y, movePoints, explored:Uint8Array, pending:[] }
    this.hero = { x: 4, y: MH - 6, movePoints: DIFF.moveMax, moveMax: DIFF.moveMax };
    this.time = 0;
    this.animated = [];       // 需要待机动画的网格
    this.enemyHeroes = [];    // 敌方英雄列表
    this.enemyTurn = false;   // 敌方行动阶段（锁定玩家输入）
    this.battlePending = null;
    this.day = 1;
    this.clouds = [];
    this.spawnCount = 0;
    this.lampMats = [];   // 夜间发光材质
    this.explored = null; // 战争迷雾：已探索标记 2D
    this.visible = null;  // 当前可见标记 2D
    this.fogMesh = null;  // 迷雾遮罩平面（CanvasTexture）
    this.bookmarks = new Set();      // 地图书签 "x,y" 集合
    this.bookmarkMeshes = new Map(); // 书签 3D 标记 "x,y" -> Mesh
    this._bookmarkGeo = null;        // 书签标记共享几何体（所有书签共用）
    this._bookmarkMat = null;        // 书签标记共享材质（所有书签共用）
    this.scenario = 'classic';       // 当前剧本 key（classic / twin_crowns / ashen / skirmish）
    this.mapSeed = null;             // 可选自定义地图种子
    this.forestCost = 2;             // 森林移动消耗（后勤学 Lv.2 宗师降至 1.3）
    this.lastHoverPath = null;       // 最近一次悬停路径统计（总消耗/预计抵达天数）
    this.showcaseMode = false;       // 标题界面全景展示模式（隐藏迷雾展示完整奇幻岛屿）
    this.dayLocked = false;          // 允许在设置里锁定晴朗白昼
    this.oceanMat = null;
    this.shoreTex = null;
    this.playerHeroes = [];          // 多英雄列表：[{ id, name, x, y, movePoints, moveMax, mesh }]
    this.activeHeroIdx = 0;
  }
  // 视野半径（受移动力影响，骑靴/后勤学也间接提升探索）
  get sightRadius() { return Math.max(4, Math.round(DIFF.moveMax / 3) + 2); }

  // ---------- 坐标 ----------
  tileWorld(x, y) {
    return {
      x: (x - MW / 2 + 0.5) * TILE,
      z: (y - MH / 2 + 0.5) * TILE,
      y: this.tileH[x][y],
    };
  }
  worldToTile(px, pz) {
    return { x: Math.floor(px / TILE + MW / 2), y: Math.floor(pz / TILE + MH / 2) };
  }
  inBounds(x, y) { return x >= 0 && y >= 0 && x < MW && y < MH; }

  // ---------- 生成 ----------
  build(saved = null) {
    const s = this.scene;
    s.background = new THREE.Color(0x87b5e0);
    s.fog = new THREE.Fog(0x87b5e0, 70, 180);

    // 光照
    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x3d5a3a, 0.95);
    s.add(this.hemi);
    const sun = new THREE.DirectionalLight(0xfff2d8, 1.5);
    sun.position.set(50, 70, 25);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -65, right: 65, top: 65, bottom: -65, far: 220 });
    sun.shadow.bias = -0.0006;
    s.add(sun);
    this.sun = sun;
    this.dayTime = DAY_LEN * 0.36; // 从上午开始
    this.buildSky(s);

    if (saved) this.loadTerrain(saved);
    else this.genTerrainTypes();
    if (saved?.scenario) this.scenario = saved.scenario;
    this.buildTerrainMesh();
    this.buildWater();
    this.buildVegetation();
    this.buildAtmosphere();
    if (saved) {
      if (saved.scenario) this.scenario = saved.scenario;
      if (saved.mapSeed !== undefined) this.mapSeed = saved.mapSeed;
      for (const o of saved.objects) {
        if (o.kind === 'enemyHero') this.addEnemyHero(o.x, o.y, o.data.stacks, o.data.name);
        else {
          const added = this.addObject(o.kind, o.x, o.y, o.data);
          if (o.kind === 'landmark' && (o.data?.visited || o.data?.cleared || o.data?.claimed)) {
            this.markLandmarkVisited(added);
          }
        }
      }
      this.hero.x = saved.hero.x; this.hero.y = saved.hero.y;
      this.hero.movePoints = saved.hero.movePoints;
      this.hero.moveMax = saved.hero.moveMax;
    } else {
      // 重置英雄到出生点 + 刷新移动力（确保新难度生效）
      this.hero.x = this.startPos.x;
      this.hero.y = this.startPos.y;
      this.hero.movePoints = DIFF.moveMax;
      this.hero.moveMax = DIFF.moveMax;
      this.placeObjects();
    }
    // 夜间城堡暖金灯火点光源（新局与读档均生效，日间强度为 0 零消耗，入夜点亮城门与庭院）
    if (this.castlePos) {
      const cwL = this.tileWorld(this.castlePos.x, this.castlePos.y);
      this.castleNightLight = new THREE.PointLight(0xffb454, 0, 15, 1.5);
      this.castleNightLight.position.set(cwL.x, cwL.y + 3.2, cwL.z + 1.0);
      this.scene.add(this.castleNightLight);
    }
    // 东北黑龙巢穴赤红熔岩余烬光源（新局与读档均生效；未探索或屠龙后强度归零，不透穿迷雾）
    if (this.bossPos) {
      const bwL = this.tileWorld(this.bossPos.x, this.bossPos.y);
      this.bossLairLight = new THREE.PointLight(0xff4210, 0, 14, 1.5);
      this.bossLairLight.position.set(bwL.x, bwL.y + 3.0, bwL.z);
      this.scene.add(this.bossLairLight);
    }
    this.buildHero();
    // 恢复副英雄实体（多英雄存档）
    if (saved && Array.isArray(saved.extraHeroes)) {
      for (const eh of saved.extraHeroes) {
        this.spawnPlayerHeroMesh(eh);
      }
    }
    this.buildHover();
    this.buildFog();
    // 恢复存档中的书签标记
    if (this._pendingBookmarks) {
      for (const bk of this._pendingBookmarks) {
        const [bx, by] = bk.split(',').map(Number);
        if (this.inBounds(bx, by)) {
          this.bookmarks.add(bk);
          this.addBookmarkMesh(bx, by);
        }
      }
      this._pendingBookmarks = null;
    }
    this.built = true;
  }

  // ---------- 天空穹顶 / 星月 ----------
  buildSky(s) {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(235, 32, 16), makeAtmosphereSkyMaterial());
    this.sky.frustumCulled = false;
    s.add(this.sky);
    // 星星
    const starPos = new Float32Array(500 * 3);
    for (let i = 0; i < 500; i++) {
      const a = Math.random() * Math.PI * 2, e = Math.random() * Math.PI * 0.48;
      starPos[i * 3] = Math.cos(a) * Math.cos(e) * 200;
      starPos[i * 3 + 1] = Math.sin(e) * 200 + 4;
      starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 200;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false,
    }));
    this.stars.frustumCulled = false;
    s.add(this.stars);
    // 太阳与月亮
    this.sunSprite = makeGlowSprite('rgba(255,244,214,1)', 'rgba(255,190,80,0)');
    this.sunSprite.scale.setScalar(42);
    s.add(this.sunSprite);
    this.moonSprite = makeMoonSprite();
    this.moonSprite.scale.setScalar(34);
    s.add(this.moonSprite);
  }

  // 日夜循环更新（节流到 ~12Hz，避免每帧 GC 压力）
  _dnT = 0;
  _cA = new THREE.Color(); _cB = new THREE.Color(); _cTmp = new THREE.Color();
  updateDayNight() {
    if (!this.sky || !this.sun) return;
    this._dnT += 1; // 由 update 调用，约 60 次/秒
    if (this._dnT % 5 !== 0) return; // 每 5 帧更新一次视觉
    const t = (this.dayTime / DAY_LEN) % 1;
    // 关键帧插值
    let a = SKY_KEYS[0], b = SKY_KEYS[SKY_KEYS.length - 1];
    for (let i = 0; i < SKY_KEYS.length - 1; i++) {
      if (t >= SKY_KEYS[i].t && t <= SKY_KEYS[i + 1].t) { a = SKY_KEYS[i]; b = SKY_KEYS[i + 1]; break; }
    }
    const k = b.t === a.t ? 0 : (t - a.t) / (b.t - a.t);
    const cA = this._cA.set(a.top), cB = this._cB.set(b.top);
    this.sky.material.uniforms.topColor.value.copy(cA).lerp(cB, k);
    cA.set(a.hor); cB.set(b.hor);
    this.sky.material.uniforms.horizonColor.value.copy(cA).lerp(cB, k);
    cA.set(a.fog); cB.set(b.fog);
    this.scene.fog.color.copy(cA).lerp(cB, k);
    this.scene.background.copy(cA).lerp(cB, k);
    this.sun.intensity = a.sunI + (b.sunI - a.sunI) * k;
    cA.set(a.sunC); cB.set(b.sunC);
    this.sun.color.copy(cA).lerp(cB, k);
    this.hemi.intensity = a.hemiI + (b.hemiI - a.hemiI) * k;
    // 太阳/月亮位置
    const ang = (t - 0.25) * Math.PI * 2;
    const sy = Math.sin(ang);
    this.sun.position.set(Math.cos(ang) * 70, sy * 70, 0.35 * 70);
    this.sunSprite.position.set(Math.cos(ang) * 195, sy * 195, 0.35 * 195);
    const starK = a.star + (b.star - a.star) * k;
    this.sunSprite.material.opacity = clamp(1 - starK * 1.5, 0, 1) * clamp(sy * 3 + 0.4, 0, 1);
    this.moonSprite.position.set(-Math.cos(ang) * 195, -sy * 195, -0.35 * 195);
    this.moonSprite.material.opacity = starK * 0.95;
    this.stars.material.opacity = starK;
    // 同步大气天空光晕与海洋着色器光照
    if (this.sky?.material?.uniforms?.sunDir) {
      this.sky.material.uniforms.sunDir.value.copy(this.sun.position).normalize();
      this.sky.material.uniforms.sunColor.value.copy(this.sun.color);
      this.sky.material.uniforms.sunGlow.value = (a.glow ?? 0.45) + ((b.glow ?? 0.45) - (a.glow ?? 0.45)) * k;
    }
    if (this.oceanMat) {
      this.oceanMat.uniforms.uSunDir.value.copy(this.sun.position).normalize();
      this.oceanMat.uniforms.uSunColor.value.copy(this.sun.color);
      this.oceanMat.uniforms.uSunInt.value = this.sun.intensity;
      this.oceanMat.uniforms.uSkyColor.value.copy(this.sky.material.uniforms.horizonColor.value);
      this.oceanMat.uniforms.uFogColor.value.copy(this.scene.fog.color);
    }
    const cloudOp = (a.cloud + (b.cloud - a.cloud) * k) * 0.52;
    for (const c of this.clouds) c.material.opacity = cloudOp;
    // 夜间灯火（带轻微烛火呼吸起伏 + 城堡庭院暖金夜灯）
    const baseLamp = 0.4 + starK * 1.6;
    for (let i = 0; i < this.lampMats.length; i++) {
      const flick = starK > 0.12 ? (Math.sin(this.time * 4.2 + i * 1.7) * 0.14 * starK) : 0;
      this.lampMats[i].emissiveIntensity = baseLamp + flick;
    }
    if (this.castleNightLight) {
      this.castleNightLight.intensity = starK > 0.08
        ? starK * (2.25 + Math.sin(this.time * 3.8) * 0.25)
        : 0;
    }
    if (this.bossLairLight && this.bossPos) {
      const bossKey = `${this.bossPos.x},${this.bossPos.y}`;
      const bossAlive = !!this.objects.get(bossKey)?.data?.boss;
      const bossSeen = this.fogFree || !!(this.explored && this.explored[this.bossPos.x]?.[this.bossPos.y]);
      this.bossLairLight.intensity = (bossAlive && bossSeen)
        ? (1.55 + starK * 1.15 + Math.sin(this.time * 3.1) * 0.42)
        : 0;
    }
  }

  // ---------- 存档序列化 ----------
  loadTerrain(saved) {
    const ch = { w: 'water', g: 'grass', f: 'forest', m: 'mountain' };
    this.type = [];
    for (let x = 0; x < MW; x++) {
      this.type[x] = [];
      for (let y = 0; y < MH; y++) this.type[x][y] = ch[saved.types[y][x]] || 'grass';
    }
    this.startPos = saved.startPos;
    this.castlePos = saved.castlePos;
    this.bossPos = saved.bossPos;
    this.pathTiles = new Set(saved.paths || []);
    this._pendingExplored = saved.explored || null; // buildFog 会读取
    this._pendingBookmarks = saved.bookmarks || null; // build() 中恢复
  }
  serialize() {
    const ch = { water: 'w', grass: 'g', forest: 'f', mountain: 'm' };
    const types = [];
    for (let y = 0; y < MH; y++) {
      let row = '';
      for (let x = 0; x < MW; x++) row += ch[this.type[x][y]];
      types.push(row);
    }
    const mainH = (this.playerHeroes && this.playerHeroes[0]) || this.hero;
    return {
      scenario: this.scenario,
      mapSeed: this.mapSeed || null,
      types,
      paths: [...this.pathTiles],
      objects: [...this.objects.values()].map(o => ({ kind: o.kind, x: o.x, y: o.y, data: o.data })),
      hero: { x: mainH.x, y: mainH.y, movePoints: mainH.movePoints, moveMax: mainH.moveMax },
      extraHeroes: this.playerHeroes.slice(1).map(h => ({ id: h.id, name: h.name, x: h.x, y: h.y, movePoints: h.movePoints, moveMax: h.moveMax })),
      startPos: this.startPos, castlePos: this.castlePos, bossPos: this.bossPos,
      explored: this.explored ? this.explored.map(col => col.map(v => v ? 1 : 0).join('')) : null,
      bookmarks: [...this.bookmarks],
    };
  }

  genTerrainTypes() {
    let baseSeed;
    if (this.mapSeed != null && String(this.mapSeed).trim() !== '') {
      const s = String(this.mapSeed).trim();
      const num = Number(s);
      if (Number.isFinite(num) && num !== 0) baseSeed = Math.abs(Math.floor(num)) % 99991 + 1;
      else {
        let h = 2166136261;
        for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        baseSeed = (Math.abs(h) % 99991) + 1;
      }
    } else {
      baseSeed = randInt(1, 999);
      this.mapSeed = `ISLE-${baseSeed}`;
    }
    const n1 = makeNoise(baseSeed), n2 = makeNoise(baseSeed + 137);
    const nC = makeNoise(baseSeed + 271); // 大陆遮罩噪声
    this.type = [];
    const cx = MW / 2 - 0.5, cy = MH / 2 - 0.5;
    const maxR = Math.min(MW, MH) / 2 - 1.5;
    const BORDER = 2; // 外圈强制海水，保证四周环海
    for (let x = 0; x < MW; x++) {
      this.type[x] = [];
      for (let y = 0; y < MH; y++) {
        let t = 'grass';
        // 地图最外圈强制为海
        if (x < BORDER || y < BORDER || x >= MW - BORDER || y >= MH - BORDER) {
          t = 'water';
        } else {
          // 异形大陆：椭圆距离 + 多频噪声撕出港湾/半岛
          const dx = (x - cx) / maxR, dy = (y - cy) / maxR;
          const dist = Math.sqrt(dx * dx * 0.92 + dy * dy * 1.08); // 略扁
          const nA = fbm(nC, x * 0.08, y * 0.08, 4);
          const nB = fbm(nC, x * 0.15 + 40, y * 0.15 + 40, 3);
          const edge = dist + (nA - 0.5) * 0.38 + (nB - 0.5) * 0.18;
          if (edge > 0.78) t = 'water';
          else {
            const h = fbm(n1, x * 0.09, y * 0.09, 4);
            const f = fbm(n2, x * 0.12 + 50, y * 0.12 + 50, 3);
            if (h > 0.62 && edge < 0.55) t = 'mountain';
            else if (f > 0.55) t = 'forest';
            else t = 'grass';
          }
        }
        this.type[x][y] = t;
      }
    }
    // 出生点 / 城堡 / Boss 区域圆形平滑清空（避免海岸出现方角）
    const clear = (cx, cy, r) => {
      const r2 = r * r + 1.1;
      for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++)
        if (this.inBounds(x, y) && (x - cx) ** 2 + (y - cy) ** 2 <= r2) this.type[x][y] = 'grass';
    };
    this.startPos = { x: 4, y: MH - 6 };
    this.castlePos = { x: 8, y: MH - 6 };
    this.bossPos = { x: MW - 6, y: 5 };
    this.enemyCastlePos = { x: Math.floor(MW / 2), y: 4 };
    clear(this.startPos.x, this.startPos.y, 2);
    clear(this.castlePos.x, this.castlePos.y, 2);
    clear(this.bossPos.x, this.bossPos.y, 2);
    clear(this.enemyCastlePos.x, this.enemyCastlePos.y, 2);
    // 随机漫步开辟主路，保证连通
    this.carvePath(this.startPos.x, this.startPos.y, this.bossPos.x, this.bossPos.y);
    this.carvePath(this.startPos.x, this.startPos.y, this.castlePos.x, this.castlePos.y);
    this.carvePath(this.castlePos.x, this.castlePos.y, this.enemyCastlePos.x, this.enemyCastlePos.y);
  }

  carvePath(x0, y0, x1, y1) {
    let x = x0, y = y0, guard = 0;
    while ((x !== x1 || y !== y1) && guard++ < 2000) {
      if (this.inBounds(x, y)) { this.type[x][y] = 'grass'; this.pathTiles.add(key(x, y)); }
      if (Math.random() < 0.5) {
        const sx = x + randInt(-1, 1), sy = y + randInt(-1, 1);
        if (this.inBounds(sx, sy)) this.type[sx][sy] = 'grass';
      }
      const dx = Math.sign(x1 - x), dy = Math.sign(y1 - y);
      if (x !== x1 && (Math.random() < 0.6 || y === y1)) x += dx;
      else if (y !== y1) y += dy;
      x = clamp(x, 1, MW - 2); y = clamp(y, 1, MH - 2);
    }
  }

  baseHeight(t, x, y) {
    const j = makeNoise(7)(x * 0.5, y * 0.5);
    switch (t) {
      case 'water': return -1.5;
      case 'forest': return 0.35 + j * 0.2;
      case 'mountain': return 2.1 + j * 1.1;
      default: return 0.08 + j * 0.18;
    }
  }

  buildTerrainMesh() {
    // 顶点高度 = 相邻地块均值（平滑）
    const vh = [];
    for (let gx = 0; gx <= MW; gx++) {
      vh[gx] = [];
      for (let gz = 0; gz <= MH; gz++) {
        let sum = 0, n = 0;
        for (const [dx, dz] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) {
          const tx = gx + dx, tz = gz + dz;
          if (this.inBounds(tx, tz)) { sum += this.baseHeight(this.type[tx][tz], tx, tz); n++; }
        }
        vh[gx][gz] = n ? sum / n : 0;
      }
    }
    this.vh = vh;
    // 地块高度 = 四角均值
    this.tileH = [];
    for (let x = 0; x < MW; x++) {
      this.tileH[x] = [];
      for (let y = 0; y < MH; y++)
        this.tileH[x][y] = (vh[x][y] + vh[x + 1][y] + vh[x][y + 1] + vh[x + 1][y + 1]) / 4;
    }

    const geo = new THREE.PlaneGeometry(MW * TILE, MH * TILE, MW, MH);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    const biome = scDef.biome || 'emerald';
    const cGrass  = new THREE.Color(biome === 'ashen' ? 0x6f6845 : biome === 'highland' ? 0x5d9652 : 0x5db348);
    const cGrass2 = new THREE.Color(biome === 'ashen' ? 0x595238 : biome === 'highland' ? 0x4b7f48 : 0x48943c);
    const cSand   = new THREE.Color(biome === 'ashen' ? 0x8f7d65 : 0xd8c38a);
    const cRock   = new THREE.Color(biome === 'ashen' ? 0x4a4548 : 0x7c828c);
    const cSnow   = new THREE.Color(biome === 'ashen' ? 0x7c5850 : 0xf0f4f8);
    const cDeep   = new THREE.Color(biome === 'ashen' ? 0x4a4c35 : 0x3a6d33);
    const cDirt   = new THREE.Color(biome === 'ashen' ? 0x6f5a46 : 0xa88a5b);
    const cFoam   = new THREE.Color(0xe6f2ec);
    const cScorch = new THREE.Color(0x3a2b2a);
    const cEmber  = new THREE.Color(0x8c3520);
    const tmp = new THREE.Color();
    const vertAt = {}; // "gx,gz" -> 顶点索引
    const bx = this.bossPos ? this.bossPos.x : MW - 6;
    const by = this.bossPos ? this.bossPos.y : 5;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), pz = pos.getZ(i);
      const gx = clamp(Math.round(px / TILE + MW / 2), 0, MW);
      const gz = clamp(Math.round(pz / TILE + MH / 2), 0, MH);
      vertAt[gx + ',' + gz] = i;
      const h = vh[gx][gz];
      pos.setY(i, h);
      if (h < -0.52) { tmp.copy(cSand); if (h > -0.78) tmp.lerp(cFoam, 0.35); }
      else if (h < -0.15) tmp.copy(cSand).lerp(cGrass, clamp((h + 0.52) / 0.37, 0, 1));
      else if (h < 0.48) tmp.copy(cGrass).lerp(cGrass2, Math.random());
      else if (h < 1.15) tmp.copy(cDeep).lerp(cGrass2, Math.random() * 0.45);
      else if (h < 2.45) tmp.copy(cRock);
      else tmp.copy(cSnow);
      // 东北黑龙巢穴周边的焦土火山地貌 + 北方敌堡暗影侵蚀地貌
      if (h > -0.45) {
        const dBoss = Math.hypot(gx - bx, gz - by);
        if (dBoss < 5.2) {
          const k = Math.pow(1 - dBoss / 5.2, 1.35);
          tmp.lerp(dBoss < 2.2 && Math.random() < 0.35 ? cEmber : cScorch, k * 0.85);
        }
        if (this.enemyCastlePos) {
          const dEC = Math.hypot(gx - this.enemyCastlePos.x, gz - this.enemyCastlePos.y);
          if (dEC < 4.8) tmp.lerp(cScorch, Math.pow(1 - dEC / 4.8, 1.5) * 0.52);
        }
      }
      tmp.offsetHSL(0, 0, (Math.random() - 0.5) * 0.032);
      colors[i * 3] = tmp.r; colors[i * 3 + 1] = tmp.g; colors[i * 3 + 2] = tmp.b;
    }
    // 主路染成石子驿道（颜色 + 微降高度）
    for (const pk of this.pathTiles) {
      const [px, py] = pk.split(',').map(Number);
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const vi = vertAt[(px + dx) + ',' + (py + dy)];
        if (vi === undefined) continue;
        tmp.setRGB(colors[vi * 3], colors[vi * 3 + 1], colors[vi * 3 + 2]);
        tmp.lerp(cDirt, 0.65);
        colors[vi * 3] = tmp.r; colors[vi * 3 + 1] = tmp.g; colors[vi * 3 + 2] = tmp.b;
        if (pos.getY(vi) > 0.1) pos.setY(vi, pos.getY(vi) - 0.045);
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: makeDetailTexture(48) });
    this.terrain = new THREE.Mesh(geo, mat);
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
  }

  buildWater() {
    // 风格化奇幻海洋 Shader：延展至天际线并完全融入雾气，彻底无边界缝隙
    const ws = MW * TILE * 5.2, hs = MH * TILE * 5.2;
    const geo = new THREE.PlaneGeometry(ws, hs, 72, 72);
    geo.rotateX(-Math.PI / 2);
    if (this.shoreTex) { this.shoreTex.dispose(); this.shoreTex = null; }
    this.shoreTex = bakeShoreDistanceTexture(this.type, MW, MH);
    this.oceanMat = makeOceanMaterial(this.shoreTex, MW * TILE, MH * TILE);
    this.waterTex = this.shoreTex;
    this.water = new THREE.Mesh(geo, this.oceanMat);
    this.water.position.y = -0.52;
    this.water.receiveShadow = false;
    this.scene.add(this.water);
  }

  // 云朵 / 草簇 / 野花
  buildAtmosphere() {
    for (let i = 0; i < 10; i++) {
      const cloud = makeCloudSprite();
      const sc = rand(9, 17);
      cloud.scale.set(sc, sc * 0.46, 1);
      cloud.position.set(rand(-70, 70), rand(28, 38), rand(-70, 70));
      cloud.userData.speed = rand(0.4, 1.0);
      this.scene.add(cloud);
      this.clouds.push(cloud);
    }
    // 草簇（实例化小锥体）
    const grassSpots = [];
    const flowerSpots = [];
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (this.type[x][y] === 'grass') {
        if (Math.random() < 0.42) grassSpots.push([x, y]);
        if (Math.random() < 0.08) flowerSpots.push([x, y]);
      }
    }
    const dummy = new THREE.Object3D();
    const tuft = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.09, 0.32, 5),
      new THREE.MeshLambertMaterial({ color: 0x6fbf5f }), grassSpots.length * 2);
    let i = 0;
    const tuftColor = new THREE.Color();
    const tuftTileOf = new Int32Array(grassSpots.length * 2 * 2);   // 每格 2 株
    for (const [x, y] of grassSpots) {
      const w = this.tileWorld(x, y);
      for (let k = 0; k < 2; k++) {
        dummy.position.set(w.x + rand(-0.8, 0.8), w.y + 0.14, w.z + rand(-0.8, 0.8));
        dummy.scale.setScalar(rand(0.7, 1.4));
        dummy.rotation.set(rand(-0.15, 0.15), rand(0, Math.PI * 2), rand(-0.15, 0.15));
        dummy.updateMatrix();
        tuft.setMatrixAt(i, dummy.matrix);
        tuft.setColorAt(i, tuftColor.setHSL(0.29 + Math.random() * 0.06, 0.5, 0.32 + Math.random() * 0.15));
        tuftTileOf[i * 2] = x; tuftTileOf[i * 2 + 1] = y;
        i++;
      }
    }
    tuft.instanceColor.needsUpdate = true;
    this.scene.add(tuft);
    // 注册进迷雾隐藏机制——否则未探索黑区上会露出绿色小锥体（远看像小树）
    this._veg = this._veg || [];
    this._veg.push({ meshes: [tuft], tileOf: tuftTileOf, base: [tuft.instanceMatrix.array.slice()] });
    // 野花
    const flower = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 6, 5),
      new THREE.MeshLambertMaterial({ color: 0xffffff }), flowerSpots.length);
    const fColor = new THREE.Color();
    const palette = [0xffe9f0, 0xffd76b, 0xc58aff, 0xff9a8a, 0xffffff];
    flowerSpots.forEach(([x, y], idx) => {
      const w = this.tileWorld(x, y);
      dummy.position.set(w.x + rand(-0.8, 0.8), w.y + 0.12, w.z + rand(-0.8, 0.8));
      dummy.scale.setScalar(rand(0.8, 1.3));
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      flower.setMatrixAt(idx, dummy.matrix);
      flower.setColorAt(idx, fColor.set(choice(palette)));
    });
    flower.instanceColor.needsUpdate = true;
    this.scene.add(flower);
    const flowerTileOf = new Int32Array(flowerSpots.length * 2);
    flowerSpots.forEach(([x, y], idx) => { flowerTileOf[idx * 2] = x; flowerTileOf[idx * 2 + 1] = y; });
    this._veg = this._veg || [];
    this._veg.push({ meshes: [flower], tileOf: flowerTileOf, base: [flower.instanceMatrix.array.slice()] });   // 白色小点在黑区上极显眼
    // 蝴蝶（草地飞舞）
    this.butterflies = [];
    const bColors = [0xffe9f0, 0xffd76b, 0xc58aff, 0x9fd8ff];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshLambertMaterial({ color: choice(bColors), side: THREE.DoubleSide });
      const w1 = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.1), mat);
      const w2 = new THREE.Mesh(new THREE.PlaneGeometry(0.13, 0.1), mat);
      w1.position.x = -0.06; w2.position.x = 0.06;
      g.add(w1, w2);
      // 随机选一块草地做活动中心
      let bx = 0, bz = 0;
      for (let tries = 0; tries < 40; tries++) {
        const x = randInt(2, MW - 3), y = randInt(2, MH - 3);
        if (this.type[x][y] === 'grass') { const w = this.tileWorld(x, y); bx = w.x; bz = w.z; break; }
      }
      g.userData = { w1, w2, cx: bx, cz: bz, r: rand(2, 5), ph: rand(0, Math.PI * 2), sp: rand(0.35, 0.7), h: rand(1, 2.2) };
      this.scene.add(g);
      this.butterflies.push(g);
    }
    // 沿海盘旋海鸥/雄鹰（高空展翅飞翔，增添活世界氛围）
    this.birds = [];
    const birdMat = new THREE.MeshLambertMaterial({ color: 0xf4f4f6, side: THREE.DoubleSide });
    for (let bi = 0; bi < 6; bi++) {
      const bg = new THREE.Group();
      const bw1 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.18), birdMat);
      const bw2 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.18), birdMat);
      bw1.position.x = -0.26; bw2.position.x = 0.26;
      bg.add(bw1, bw2);
      bg.userData = { w1: bw1, w2: bw2, r: rand(20, 36), ph: rand(0, Math.PI * 2), sp: rand(0.12, 0.22), h: rand(10, 16) };
      this.scene.add(bg);
      this.birds.push(bg);
    }
    // 驿道暖光石灯柱（沿主路稀疏点缀，黄昏/夜晚亮起暖金灯火，且受战争迷雾正确遮蔽）
    const lanternSpots = [];
    let lStep = 0;
    for (const pk of this.pathTiles) {
      if (lStep++ % 6 !== 0) continue;
      const [lx, ly] = pk.split(',').map(Number);
      if (this.inBounds(lx, ly) && this.type[lx][ly] === 'grass') lanternSpots.push([lx, ly]);
    }
    if (lanternSpots.length) {
      const nL = lanternSpots.length;
      const post = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.055, 0.9, 6), new THREE.MeshLambertMaterial({ color: 0x5c4a32 }), nL);
      const lampMat = new THREE.MeshLambertMaterial({ color: 0xffe484, emissive: 0xffaa22, emissiveIntensity: 0.7 });
      this.lampMats.push(lampMat);
      const lamp = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.11), lampMat, nL);
      const lTileOf = new Int32Array(nL * 2);
      lanternSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const ox = w.x + 0.62, oz = w.z + 0.55;
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.position.set(ox, w.y + 0.45, oz);
        dummy.updateMatrix();
        post.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(ox, w.y + 0.96, oz);
        dummy.updateMatrix();
        lamp.setMatrixAt(idx, dummy.matrix);
        lTileOf[idx * 2] = x; lTileOf[idx * 2 + 1] = y;
      });
      this.scene.add(post, lamp);
      this._veg = this._veg || [];
      this._veg.push({ meshes: [post, lamp], tileOf: lTileOf, base: [post.instanceMatrix.array.slice(), lamp.instanceMatrix.array.slice()] });
    }
    // 英雄扬尘（对象池）
    this.dustPool = [];
    for (let i = 0; i < 14; i++) {
      const d = makeGlowSprite('rgba(216,208,192,0.55)', 'rgba(216,208,192,0)', 64);
      d.visible = false;
      this.scene.add(d);
      this.dustPool.push({ sp: d, life: 0 });
    }
    this.dustCursor = 0;

    // 剧本专属动态天气环境微粒（单次 GPU DrawCall，零纹理开销）
    const sc = this.scenario || 'classic';
    const wMode = sc === 'ashen' ? 'embers' : sc === 'twin_crowns' ? 'snow' : 'pollen';
    this.weatherMode = wMode;
    const nP = 90;
    const wPos = new Float32Array(nP * 3);
    const wSeed = new Float32Array(nP);
    for (let pi = 0; pi < nP; pi++) {
      wPos[pi * 3] = rand(-34, 34);
      wPos[pi * 3 + 1] = rand(1.4, 13.5);
      wPos[pi * 3 + 2] = rand(-34, 34);
      wSeed[pi] = rand(0, Math.PI * 2);
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    const wMat = new THREE.PointsMaterial({
      map: getWeatherDotTexture(),
      color: wMode === 'embers' ? 0xfb923c : wMode === 'snow' ? 0xe0f2fe : 0xfef08a,
      size: wMode === 'embers' ? 0.62 : wMode === 'snow' ? 0.54 : 0.50,
      transparent: true,
      opacity: wMode === 'embers' ? 0.80 : wMode === 'snow' ? 0.72 : 0.56,
      alphaTest: 0.02,
      depthTest: true,
      depthWrite: false,
      blending: wMode === 'snow' ? THREE.NormalBlending : THREE.AdditiveBlending,
    });
    this.weatherPoints = new THREE.Points(wGeo, wMat);
    this.weatherPoints.userData.seeds = wSeed;
    this.scene.add(this.weatherPoints);

    // 夜间林间奇幻萤火虫（复用共享光点纹理，黄昏与黑夜于密林间轻盈浮舞，白昼自动隐匿零干扰）
    const forestSpots = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      if (this.type[x][y] === 'forest') forestSpots.push([x, y]);
    }
    if (forestSpots.length) {
      const fCnt = Math.min(48, forestSpots.length * 2);
      const fPos = new Float32Array(fCnt * 3);
      const fBase = new Float32Array(fCnt * 3);
      const fPh = new Float32Array(fCnt);
      for (let fi = 0; fi < fCnt; fi++) {
        const [fx, fy] = forestSpots[Math.floor(Math.random() * forestSpots.length)];
        const fw = this.tileWorld(fx, fy);
        const bx = fw.x + rand(-0.9, 0.9), by = fw.y + rand(0.55, 1.85), bz = fw.z + rand(-0.9, 0.9);
        fPos[fi * 3] = fBase[fi * 3] = bx;
        fPos[fi * 3 + 1] = fBase[fi * 3 + 1] = by;
        fPos[fi * 3 + 2] = fBase[fi * 3 + 2] = bz;
        fPh[fi] = rand(0, Math.PI * 2);
      }
      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
      const fMat = new THREE.PointsMaterial({
        map: getWeatherDotTexture(),
        color: 0xd9f99d,
        size: 0.42,
        transparent: true,
        opacity: 0,
        alphaTest: 0.02,
        depthTest: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      this.fireflies = new THREE.Points(fGeo, fMat);
      this.fireflies.userData = { base: fBase, ph: fPh };
      this.fireflies.visible = false;
      this.scene.add(this.fireflies);
    }
  }

  spawnDust(pos) {
    const d = this.dustPool[this.dustCursor++ % this.dustPool.length];
    const tileT = this.hero ? this.type?.[this.hero.x]?.[this.hero.y] : 'grass';
    const tint = this.scenario === 'ashen' ? 0xfdba74
      : tileT === 'forest' ? 0x86efac
      : this.scenario === 'twin_crowns' ? 0xe0f2fe
      : 0xfef3c7;
    if (d.sp.material?.color) d.sp.material.color.setHex(tint);
    d.sp.position.set(pos.x + rand(-0.2, 0.2), pos.y + 0.1, pos.z + rand(-0.2, 0.2));
    d.sp.scale.setScalar(0.5);
    d.sp.visible = true;
    d.life = 0.55;
  }

  /** 根据主城驻防兵力实时升降城门皇家驻军战旗（无驻军时彻底释放显存） */
  syncCastleGarrison(totalCount = 0) {
    const castle = [...this.objects.values()].find(o => o.kind === 'castle' && !o.data?.captured);
    if (!castle?.mesh) return;
    const hasGarrison = totalCount > 0;
    const cur = !!castle.mesh.userData.garrisonBanner;
    if (hasGarrison === cur) return;
    if (!hasGarrison && castle.mesh.userData.garrisonBanner) {
      castle.mesh.remove(castle.mesh.userData.garrisonBanner);
      disposeObject3D(castle.mesh.userData.garrisonBanner);
      castle.mesh.userData.garrisonBanner = null;
      return;
    }
    const grp = new THREE.Group();
    grp.position.set(-1.18, 0, 1.05);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.045, 1.85, 6),
      new THREE.MeshLambertMaterial({ color: 0xe6c86e })
    );
    pole.position.y = 0.92;
    const cloth = new THREE.Mesh(
      new THREE.PlaneGeometry(0.68, 0.44),
      new THREE.MeshLambertMaterial({ color: 0x2563eb, emissive: 0x1d4ed8, emissiveIntensity: 0.32, side: THREE.DoubleSide })
    );
    cloth.position.set(0.36, 1.56, 0);
    const finial = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11),
      new THREE.MeshBasicMaterial({ color: 0xffd76b })
    );
    finial.position.y = 1.90;
    grp.add(pole, cloth, finial);
    grp.userData.cloth = cloth;
    castle.mesh.add(grp);
    castle.mesh.userData.garrisonBanner = grp;
  }

  /** 切换常昼晴空 / 动态昼夜循环 */
  setDayLocked(locked) {
    this.dayLocked = !!locked;
    if (this.dayLocked) {
      this.dayTime = DAY_LEN * 0.5;
      this._dnT = 4;
      this.updateDayNight();
    }
  }

  /** 高阶/套装统帅大地图 3D 荣耀冠冕光环（Lv.3+ 金环 / 激活传奇套装紫金星环，随 heroMesh 自动释放零泄漏） */
  syncHeroAuras(heroesData = []) {
    if (!this.playerHeroes) return;
    for (let i = 0; i < this.playerHeroes.length; i++) {
      const ph = this.playerHeroes[i];
      const hd = heroesData[i];
      if (!ph?.mesh || !hd) continue;
      const arts = hd.artifacts || [];
      let hasSet = false;
      for (const [sk, s] of Object.entries(ARTIFACT_SETS)) {
        if (arts.filter(k => ARTIFACTS_FULL[k]?.set === sk).length >= (s.need || 2)) { hasSet = true; break; }
      }
      const want = hasSet ? 'mythic' : ((hd.level || 1) >= 3 ? 'gold' : null);
      const cur = ph.mesh.userData.auraTier || null;
      if (want === cur) continue;
      if (ph.mesh.userData.auraGroup) {
        ph.mesh.remove(ph.mesh.userData.auraGroup);
        disposeObject3D(ph.mesh.userData.auraGroup);
        ph.mesh.userData.auraGroup = null;
      }
      ph.mesh.userData.auraTier = want;
      if (!want) continue;
      const col = want === 'mythic' ? 0xd946ef : 0xffd76b;
      const grp = new THREE.Group();
      grp.position.y = 0.08;
      const outer = new THREE.Mesh(
        new THREE.RingGeometry(0.62, 0.76, 28),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false })
      );
      outer.rotation.x = -Math.PI / 2;
      grp.add(outer);
      // 4 枚环绕星芒微晶
      const gemGeo = new THREE.OctahedronGeometry(0.085);
      const gemMat = new THREE.MeshBasicMaterial({ color: want === 'mythic' ? 0xf5d0fe : 0xfef08a });
      for (let g = 0; g < 4; g++) {
        const ang = (g / 4) * Math.PI * 2;
        const gm = new THREE.Mesh(gemGeo, gemMat);
        gm.position.set(Math.cos(ang) * 0.70, 0.14, Math.sin(ang) * 0.70);
        grp.add(gm);
      }
      ph.mesh.add(grp);
      ph.mesh.userData.auraGroup = grp;
    }
  }

  /** 大地图 3D 英雄荣耀光柱与扩散光环（共享几何体复用池，升级/圣杯/套装/瞬移零 GPU 几何体抖动） */
  spawnHeroBurst(color = 0xffd76b) {
    if (!this.heroMesh || !this.scene) return;
    if (!this._heroBurstRingGeo) {
      this._heroBurstRingGeo = new THREE.RingGeometry(0.42, 0.68, 24);
      this._heroBurstRingGeo.userData.shared = true;
      this._heroBurstBeamGeo = new THREE.CylinderGeometry(0.28, 0.48, 4.6, 12, 1, true);
      this._heroBurstBeamGeo.userData.shared = true;
    }
    const p = this.heroMesh.position;
    const grp = new THREE.Group();
    grp.position.set(p.x, p.y + 0.15, p.z);
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this._heroBurstRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
    const beam = new THREE.Mesh(this._heroBurstBeamGeo, beamMat);
    beam.position.y = 2.3;
    grp.add(ring, beam);
    this.scene.add(grp);
    Tweens.add({
      dur: 0.85, ease: easeLinear,
      onUpdate: k => {
        ring.scale.setScalar(1 + k * 2.6);
        ring.position.y = k * 1.4;
        ringMat.opacity = 0.9 * (1 - k);
        beam.scale.set(1 + k * 0.6, 1 + k * 0.35, 1 + k * 0.6);
        beamMat.opacity = 0.55 * (1 - k);
      },
      onDone: () => {
        this.scene.remove(grp);
        disposeObject3D(grp);
      },
    });
  }

  /** 城镇重大建筑竣工时的城堡 3D 欢庆光柱（共享几何体复用池，自动释放零显存残留） */
  spawnCastleBurst(color = 0xfde047) {
    if (!this.castlePos || !this.scene) return;
    if (!this._castleBurstRingGeo) {
      this._castleBurstRingGeo = new THREE.RingGeometry(1.1, 1.55, 28);
      this._castleBurstRingGeo.userData.shared = true;
      this._castleBurstBeamGeo = new THREE.CylinderGeometry(0.65, 1.15, 7.2, 16, 1, true);
      this._castleBurstBeamGeo.userData.shared = true;
    }
    const w = this.tileWorld(this.castlePos.x, this.castlePos.y);
    const grp = new THREE.Group();
    grp.position.set(w.x, w.y + 0.3, w.z);
    const ringMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(this._castleBurstRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    const beamMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const beam = new THREE.Mesh(this._castleBurstBeamGeo, beamMat);
    beam.position.y = 3.6;
    grp.add(ring, beam);
    this.scene.add(grp);
    Tweens.add({
      dur: 0.95, ease: easeLinear,
      onUpdate: k => {
        ring.scale.setScalar(1 + k * 2.1);
        ring.position.y = k * 2.2;
        ringMat.opacity = 0.88 * (1 - k);
        beam.scale.set(1 + k * 0.45, 1 + k * 0.25, 1 + k * 0.45);
        beamMat.opacity = 0.45 * (1 - k);
      },
      onDone: () => {
        this.scene.remove(grp);
        disposeObject3D(grp);
      },
    });
  }

  /** 大地图 3D 点击地块扩散波纹光环（共享几何体复用池，自动释放零显存残留） */
  spawnMoveRipple(x, y, color = 0x4ade80) {
    if (!this.inBounds(x, y) || !this.scene) return;
    if (!this._rippleOuterGeo) {
      this._rippleOuterGeo = new THREE.RingGeometry(0.32, 0.48, 24);
      this._rippleOuterGeo.userData.shared = true;
      this._rippleInnerGeo = new THREE.RingGeometry(0.14, 0.24, 24);
      this._rippleInnerGeo.userData.shared = true;
    }
    const w = this.tileWorld(x, y);
    const grp = new THREE.Group();
    grp.position.set(w.x, w.y + 0.09, w.z);
    const mat1 = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false });
    const r1 = new THREE.Mesh(this._rippleOuterGeo, mat1);
    r1.rotation.x = -Math.PI / 2;
    const mat2 = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
    const r2 = new THREE.Mesh(this._rippleInnerGeo, mat2);
    r2.rotation.x = -Math.PI / 2;
    r2.position.y = 0.01;
    grp.add(r1, r2);
    this.scene.add(grp);
    Tweens.add({
      dur: 0.42, ease: easeLinear,
      onUpdate: k => {
        r1.scale.setScalar(0.55 + k * 1.45);
        r2.scale.setScalar(0.4 + k * 1.85);
        mat1.opacity = 0.88 * (1 - k);
        mat2.opacity = 0.65 * (1 - k);
      },
      onDone: () => {
        this.scene.remove(grp);
        disposeObject3D(grp);
      },
    });
  }

  buildVegetation() {
    // 茂密层次森林（双层松树 + 奇幻阔叶橡树）+ 峻峭雪顶山峰 + 礁石
    const pineSpots = [];
    const oakSpots = [];
    const rockTiles = [];
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (this.type[x][y] === 'forest') {
        const n = randInt(2, 3);
        for (let k = 0; k < n; k++) {
          if (Math.random() < 0.68) pineSpots.push([x, y]);
          else oakSpots.push([x, y]);
        }
      }
      if (this.type[x][y] === 'mountain') rockTiles.push([x, y]);
    }
    const dummy = new THREE.Object3D();
    this._veg = this._veg || [];

    // 1) 双层丰满松树（树干 + 下层宽冠 + 上层尖冠）
    if (pineSpots.length) {
      const nP = pineSpots.length;
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.15, 0.72, 6), new THREE.MeshLambertMaterial({ color: 0x6b4b28 }), nP);
      const crown1 = new THREE.InstancedMesh(new THREE.ConeGeometry(0.62, 1.18, 7), new THREE.MeshLambertMaterial({ color: 0xffffff }), nP);
      const crown2 = new THREE.InstancedMesh(new THREE.ConeGeometry(0.44, 0.98, 7), new THREE.MeshLambertMaterial({ color: 0xffffff }), nP);
      trunk.castShadow = crown1.castShadow = crown2.castShadow = true;
      const lc1 = new THREE.Color(), lc2 = new THREE.Color();
      const tileOf = new Int32Array(nP * 2);
      const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
      const isAshen = scDef.biome === 'ashen';
      pineSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.88, 1.48);
        const ox = w.x + rand(-0.72, 0.72), oz = w.z + rand(-0.72, 0.72);
        const rotY = rand(0, Math.PI * 2);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.setScalar(sc);
        dummy.position.set(ox, w.y + 0.34 * sc, oz);
        dummy.updateMatrix();
        trunk.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(ox, w.y + 1.02 * sc, oz);
        dummy.updateMatrix();
        crown1.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(ox, w.y + 1.62 * sc, oz);
        dummy.updateMatrix();
        crown2.setMatrixAt(idx, dummy.matrix);
        const hue = isAshen ? 0.08 + Math.random() * 0.06 : 0.29 + Math.random() * 0.07;
        const sat = isAshen ? 0.32 : 0.48 + Math.random() * 0.12;
        const lit = 0.23 + Math.random() * 0.11;
        crown1.setColorAt(idx, lc1.setHSL(hue, sat, lit));
        crown2.setColorAt(idx, lc2.setHSL(hue, sat, lit + 0.06));
        tileOf[idx * 2] = x; tileOf[idx * 2 + 1] = y;
      });
      crown1.instanceColor.needsUpdate = true;
      crown2.instanceColor.needsUpdate = true;
      this.scene.add(trunk, crown1, crown2);
      this._veg.push({
        meshes: [trunk, crown1, crown2], tileOf,
        base: [trunk.instanceMatrix.array.slice(), crown1.instanceMatrix.array.slice(), crown2.instanceMatrix.array.slice()],
      });
    }

    // 2) 奇幻阔叶橡树（增加树种层次与剪影变化）
    if (oakSpots.length) {
      const nO = oakSpots.length;
      const oTrunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.10, 0.16, 0.78, 6), new THREE.MeshLambertMaterial({ color: 0x705030 }), nO);
      const oLeaf = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.58, 0), new THREE.MeshLambertMaterial({ color: 0xffffff }), nO);
      oTrunk.castShadow = oLeaf.castShadow = true;
      const oc = new THREE.Color();
      const tileOf = new Int32Array(nO * 2);
      oakSpots.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.85, 1.35);
        const ox = w.x + rand(-0.7, 0.7), oz = w.z + rand(-0.7, 0.7);
        dummy.rotation.set(0, rand(0, Math.PI * 2), 0);
        dummy.scale.setScalar(sc);
        dummy.position.set(ox, w.y + 0.36 * sc, oz);
        dummy.updateMatrix();
        oTrunk.setMatrixAt(idx, dummy.matrix);
        dummy.position.set(ox, w.y + 1.05 * sc, oz);
        dummy.scale.set(sc * 1.1, sc * 0.88, sc * 1.1);
        dummy.updateMatrix();
        oLeaf.setMatrixAt(idx, dummy.matrix);
        oLeaf.setColorAt(idx, oc.setHSL(0.24 + Math.random() * 0.08, 0.50, 0.30 + Math.random() * 0.12));
        tileOf[idx * 2] = x; tileOf[idx * 2 + 1] = y;
      });
      oLeaf.instanceColor.needsUpdate = true;
      this.scene.add(oTrunk, oLeaf);
      this._veg.push({
        meshes: [oTrunk, oLeaf], tileOf,
        base: [oTrunk.instanceMatrix.array.slice(), oLeaf.instanceMatrix.array.slice()],
      });
    }

    // 3) 峻峭山峰 + 雪顶 + 巨岩（让山脉更有史诗感）
    if (rockTiles.length) {
      const nR = rockTiles.length;
      const peaks = new THREE.InstancedMesh(new THREE.ConeGeometry(1.02, 2.25, 6), new THREE.MeshLambertMaterial({ color: 0xffffff }), nR);
      const snows = new THREE.InstancedMesh(new THREE.ConeGeometry(0.46, 0.92, 6), new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }), nR);
      const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.46), new THREE.MeshLambertMaterial({ color: 0x767c86 }), nR);
      peaks.castShadow = rocks.castShadow = true;
      const pc = new THREE.Color();
      const rockTileOf = new Int32Array(nR * 2);
      rockTiles.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        const sc = rand(0.75, 1.35);
        const ox = w.x + rand(-0.22, 0.22), oz = w.z + rand(-0.22, 0.22);
        const ry = rand(0, Math.PI * 2);
        dummy.rotation.set(0, ry, 0);
        dummy.scale.set(sc, sc * rand(0.85, 1.25), sc);
        dummy.position.set(ox, w.y + 0.52 * sc, oz);
        dummy.updateMatrix();
        peaks.setMatrixAt(idx, dummy.matrix);
        peaks.setColorAt(idx, pc.setHSL(0.60, 0.08, 0.42 + Math.random() * 0.12));
        // 高山峰顶附雪帽
        if (sc > 0.96) {
          dummy.position.set(ox, w.y + 1.22 * sc, oz);
          dummy.scale.set(sc * 0.96, sc * 0.96, sc * 0.96);
          dummy.updateMatrix();
          snows.setMatrixAt(idx, dummy.matrix);
        } else {
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          snows.setMatrixAt(idx, dummy.matrix);
        }
        dummy.position.set(w.x + rand(-0.6, 0.6), w.y + 0.12, w.z + rand(-0.6, 0.6));
        dummy.scale.setScalar(rand(0.55, 1.15));
        dummy.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
        dummy.updateMatrix();
        rocks.setMatrixAt(idx, dummy.matrix);
        rockTileOf[idx * 2] = x; rockTileOf[idx * 2 + 1] = y;
      });
      peaks.instanceColor.needsUpdate = true;
      this.scene.add(peaks, snows, rocks);
      this._veg.push({
        meshes: [peaks, snows, rocks], tileOf: rockTileOf,
        base: [peaks.instanceMatrix.array.slice(), snows.instanceMatrix.array.slice(), rocks.instanceMatrix.array.slice()],
      });
    }

    // 4) 海岸风化礁石群（沿临海陆地边缘自然点缀，已纳入战争迷雾联动）
    const shoreRocks = [];
    for (let x = 2; x < MW - 2; x++) for (let y = 2; y < MH - 2; y++) {
      if (this.type[x][y] !== 'grass') continue;
      if (this.pathTiles.has(key(x, y))) continue;
      const nearWater = this.type[x - 1][y] === 'water' || this.type[x + 1][y] === 'water' ||
        this.type[x][y - 1] === 'water' || this.type[x][y + 1] === 'water';
      if (nearWater && Math.random() < 0.24) shoreRocks.push([x, y]);
    }
    if (shoreRocks.length) {
      const nS = shoreRocks.length;
      const sRock = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.32, 0), new THREE.MeshLambertMaterial({ color: 0x7b7a72 }), nS);
      const sTileOf = new Int32Array(nS * 2);
      shoreRocks.forEach(([x, y], idx) => {
        const w = this.tileWorld(x, y);
        dummy.position.set(w.x + rand(-0.68, 0.68), w.y + 0.04, w.z + rand(-0.68, 0.68));
        dummy.scale.set(rand(0.7, 1.35), rand(0.45, 0.85), rand(0.7, 1.35));
        dummy.rotation.set(rand(0, 2), rand(0, 3), rand(0, 2));
        dummy.updateMatrix();
        sRock.setMatrixAt(idx, dummy.matrix);
        sTileOf[idx * 2] = x; sTileOf[idx * 2 + 1] = y;
      });
      this.scene.add(sRock);
      this._veg.push({ meshes: [sRock], tileOf: sTileOf, base: [sRock.instanceMatrix.array.slice()] });
    }

    // 5) 奇幻草甸野花簇（明快田园点彩，焦土地貌自动跳过，已纳入战争迷雾联动）
    const scBiome = (SCENARIOS[this.scenario] || SCENARIOS.classic).biome;
    if (scBiome !== 'ashen') {
      const flowerSpots = [];
      for (let x = 3; x < MW - 3; x++) for (let y = 3; y < MH - 3; y++) {
        if (this.type[x][y] !== 'grass' || this.pathTiles.has(key(x, y))) continue;
        if (Math.random() < 0.28) {
          flowerSpots.push([x, y]);
          if (Math.random() < 0.45) flowerSpots.push([x, y]);
        }
      }
      if (flowerSpots.length) {
        const nF = flowerSpots.length;
        const flMesh = new THREE.InstancedMesh(
          new THREE.DodecahedronGeometry(0.10, 0),
          new THREE.MeshBasicMaterial({ color: 0xffffff }),
          nF
        );
        const fPalette = [0xfef08a, 0xffffff, 0xf9a8d4, 0xc4b5fd, 0xfde047];
        const fc = new THREE.Color();
        const fTileOf = new Int32Array(nF * 2);
        flowerSpots.forEach(([x, y], idx) => {
          const w = this.tileWorld(x, y);
          dummy.position.set(w.x + rand(-0.78, 0.78), w.y + 0.08, w.z + rand(-0.78, 0.78));
          dummy.scale.set(rand(0.8, 1.35), rand(0.6, 1.05), rand(0.8, 1.35));
          dummy.rotation.set(0, rand(0, Math.PI * 2), 0);
          dummy.updateMatrix();
          flMesh.setMatrixAt(idx, dummy.matrix);
          flMesh.setColorAt(idx, fc.setHex(fPalette[idx % fPalette.length]));
          fTileOf[idx * 2] = x; fTileOf[idx * 2 + 1] = y;
        });
        flMesh.instanceColor.needsUpdate = true;
        this.scene.add(flMesh);
        this._veg.push({ meshes: [flMesh], tileOf: fTileOf, base: [flMesh.instanceMatrix.array.slice()] });
      }
    }
  }

  // ---------- 对象放置 ----------
  reachableSet() {
    // 从起点 BFS（忽略对象，只看地形）
    const seen = new Set([key(this.startPos.x, this.startPos.y)]);
    const q = [[this.startPos.x, this.startPos.y]];
    while (q.length) {
      const [x, y] = q.shift();
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        if (!this.inBounds(nx, ny) || seen.has(k)) continue;
        const t = this.type[nx][ny];
        if (t === 'water' || t === 'mountain') continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    return seen;
  }

  placeObjects() {
    const reach = this.reachableSet();
    const used = new Set();
    const distStart = (x, y) => Math.max(Math.abs(x - this.startPos.x), Math.abs(y - this.startPos.y));
    const freeTile = (minDist = 5, avoidPath = true, guaranteed = false) => {
      for (let tries = 0; tries < 400; tries++) {
        const x = randInt(2, MW - 3), y = randInt(2, MH - 3), k = key(x, y);
        if (this.type[x][y] !== 'grass' || !reach.has(k) || used.has(k)) continue;
        if (avoidPath && this.pathTiles.has(k)) continue;
        if (distStart(x, y) < minDist) continue;
        let ok = true;
        for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++)
          if (used.has(key(x + dx, y + dy))) ok = false;
        if (!ok) continue;
        used.add(k);
        return { x, y };
      }
      if (!guaranteed) return null;
      // 关键地标/方尖碑/传送门/秘境保底扫描：按约束由严到宽遍扫可达地块，确保 100% 必出不漏！
      const passes = [
        { d: minDist, pad: true, path: avoidPath },
        { d: Math.max(5, minDist - 5), pad: true, path: false },
        { d: 4, pad: false, path: false },
      ];
      for (const ps of passes) {
        const cands = [];
        for (let x = 2; x <= MW - 3; x++) for (let y = 2; y <= MH - 3; y++) {
          const k = key(x, y);
          if (this.type[x][y] !== 'grass' || !reach.has(k) || used.has(k) || this.objects.has(k)) continue;
          if (ps.path && this.pathTiles.has(k)) continue;
          if (distStart(x, y) < ps.d) continue;
          if (ps.pad) {
            let ok = true;
            for (let dx = -1; dx <= 1 && ok; dx++) for (let dy = -1; dy <= 1 && ok; dy++)
              if (used.has(key(x + dx, y + dy))) ok = false;
            if (!ok) continue;
          }
          cands.push({ x, y });
        }
        if (cands.length) {
          const pick = choice(cands);
          used.add(key(pick.x, pick.y));
          return pick;
        }
      }
      return null;
    };

    // 预先锁定所有固定地标坐标（英雄出生点/主城/黑龙巢穴/敌方主堡），杜绝任何奇观或方尖碑被后续覆盖！
    if (this.startPos) used.add(key(this.startPos.x, this.startPos.y));
    if (this.bossPos) used.add(key(this.bossPos.x, this.bossPos.y));
    if (this.enemyCastlePos) used.add(key(this.enemyCastlePos.x, this.enemyCastlePos.y));

    // 城堡
    this.addObject('castle', this.castlePos.x, this.castlePos.y, {});
    used.add(key(this.castlePos.x, this.castlePos.y));

    // 全局野怪间隔守卫：避免矿场/宝物/奇观/巡逻野怪的警戒圈重叠造成双连埋伏
    const monsterPos = [];
    const farFromMonsters = (x, y, minCheb = 4) =>
      monsterPos.every(mp => Math.max(Math.abs(mp.x - x), Math.abs(mp.y - y)) > minCheb);
    const placeGuardNear = (px, py, mt, mult) => {
      const g = this.freeNeighbor(px, py, used, reach);
      if (!g) return false;
      if (!farFromMonsters(g.x, g.y, 4)) return false;
      this.addMonster(g.x, g.y, mt, mult);
      used.add(key(g.x, g.y));
      monsterPos.push({ x: g.x, y: g.y });
      return true;
    };
    const freeGuardedTile = (minDist) => {
      for (let t = 0; t < 10; t++) {
        const cand = freeTile(minDist);
        if (!cand) return null;
        if (farFromMonsters(cand.x, cand.y, 5) || t === 9) return cand;
        used.delete(key(cand.x, cand.y));
      }
      return null;
    };

    // 矿场 + 守卫
    for (const mk of ['sawmill', 'ore', 'gold']) {
      const p = freeGuardedTile(6); if (!p) continue;
      this.addObject('mine', p.x, p.y, { mine: mk, owned: false });
      placeGuardNear(p.x, p.y, mk === 'gold' ? 'ghost' : 'skeleton', 1.0);
    }

    // 宝物 + 守卫（4 件经典基础宝物 + 剧本附加传奇/史诗神器）
    const scDef = SCENARIOS[this.scenario] || SCENARIOS.classic;
    for (const ak of Object.keys(ARTIFACTS)) {
      const p = freeGuardedTile(8); if (!p) continue;
      this.addObject('artifact', p.x, p.y, { art: ak });
      placeGuardNear(p.x, p.y, choice(['orc', 'ghost', 'skeleton']), 1.3);
    }
    const extraArtPool = Object.keys(ARTIFACTS_FULL).filter(k => !ARTIFACTS[k]);
    const extraArtCount = scDef.extraArtifacts || 3;
    for (let ai = 0; ai < extraArtCount && extraArtPool.length; ai++) {
      const pickIdx = randInt(0, extraArtPool.length - 1);
      const ak = extraArtPool.splice(pickIdx, 1)[0];
      const p = freeGuardedTile(12); if (!p) continue;
      this.addObject('artifact', p.x, p.y, { art: ak });
      placeGuardNear(p.x, p.y, choice(['ghost', 'orc']), 1.55);
    }

    // 大地图奇观地标：3 座方尖碑（100% 保底必出，集齐揭示圣杯）+ 风车/水井/马厩/角斗场/瞭望塔/圣殿/隐士屋/野外兵营
    for (let oi = 0; oi < 3; oi++) {
      const p = freeTile(9 + oi * 4, true, true); if (!p) continue;
      this.addObject('landmark', p.x, p.y, { landmark: 'obelisk', visited: false });
    }
    const landmarkPool = [
      'windmill', 'windmill', 'well', 'stables', 'tower', 'arena', 'shrine', 'witch_hut',
      'dwelling_archer', 'dwelling_griffin', 'dwelling_swordsman', 'mercenary_camp',
    ];
    for (const lk of landmarkPool.slice(0, Math.max(12, scDef.extraLandmarks || 12))) {
      const minD = lk.startsWith('dwelling') || lk === 'arena' || lk === 'shrine' || lk === 'mercenary_camp' ? 9 : 5;
      const p = freeTile(minD); if (!p) continue;
      const lDef = LANDMARKS[lk];
      const lData = { landmark: lk, visited: false, lastWeek: 0, lastDay: 0, visitedHeroes: [] };
      if (lDef?.weeklyStock) lData.stock = lDef.weeklyStock;
      if (lDef?.mercenary) {
        lData.mercStock = {};
        for (const m of MERCENARY_POOL) lData.mercStock[m.type] = m.weeklyStock;
      }
      this.addObject('landmark', p.x, p.y, lData);
      // 珍贵野外兵营与圣殿配备守卫
      if (lk.startsWith('dwelling') || lk === 'shrine') {
        placeGuardNear(p.x, p.y, choice(['wolf', 'skeleton', 'orc']), 1.15);
      }
    }
    // 双向星界传送门（南门近主场 / 北门通远方）+ 远古失落宝库秘境 + 魔法学院 + 龙之圣殿（100% 保底生成）
    const pSouth = freeTile(6, true, true), pNorth = freeTile(15, true, true);
    if (pSouth && pNorth) {
      this.addObject('landmark', pSouth.x, pSouth.y, { landmark: 'portal_a', visited: false });
      this.addObject('landmark', pNorth.x, pNorth.y, { landmark: 'portal_b', visited: false });
    }
    const pVault = freeTile(11, true, true);
    if (pVault) {
      this.addObject('landmark', pVault.x, pVault.y, { landmark: 'vault', cleared: false, visited: false });
    }
    // 经典 H3 帝国魔法学院（4 门随机精选英雄技能课程，支持付费精修至宗师！）
    const pUniv = freeTile(8, true, true);
    if (pUniv) {
      const pool = Object.keys(SKILLS).slice();
      const courses = [];
      while (courses.length < 4 && pool.length) {
        const idx = randInt(0, pool.length - 1);
        courses.push(pool.splice(idx, 1)[0]);
      }
      this.addObject('landmark', pUniv.x, pUniv.y, { landmark: 'university', courses, visitedHeroes: [] });
    }
    // 经典 H3 传说秘境【上古龙之圣殿】（高危高回报：5000 金币 + 2 件高阶传奇神器）
    const pUtopia = freeTile(13, true, true);
    if (pUtopia) {
      this.addObject('landmark', pUtopia.x, pUtopia.y, { landmark: 'dragon_utopia', cleared: false, visited: false });
    }
    // 经典 H3 第 18 大地标【先知任务神龛】（随机生成动态悬赏任务，完成即可回神龛领大奖！）
    const pSeer = freeTile(6, true, true);
    if (pSeer) {
      const qTypes = ['slay_foes', 'level_hero', 'claim_mines'];
      const questKind = choice(qTypes);
      this.addObject('landmark', pSeer.x, pSeer.y, { landmark: 'seer_hut', questKind, accepted: false, claimed: false, visited: false });
    }
    // 经典 H3 第 19 大地标【启蒙图书馆】（英雄达 Lv.4+ 研读古代典籍，永久 攻+2/防+2/魔+4/移+2！）
    const pLib = freeTile(8, true, true);
    if (pLib) {
      this.addObject('landmark', pLib.x, pLib.y, { landmark: 'library', visitedHeroes: [] });
    }
    // 经典 H3 第 20 大地标【战旗集会坛】（誓师加移动力 +3，并赋予下场战斗全军士气/幸运 +12%！）
    const pRally = freeTile(5, true, true);
    if (pRally) {
      this.addObject('landmark', pRally.x, pRally.y, { landmark: 'rally_flag', usedDays: {} });
    }
    // 经典 H3 第 21 大地标【星辰灯塔】（伫立于远离城堡 >=4 格的临海可达崖岸，绝不遮挡主城剪影）
    const coastCands = [];
    for (let x = 2; x <= MW - 3; x++) for (let y = 2; y <= MH - 3; y++) {
      const k = key(x, y);
      if (this.type[x][y] !== 'grass' || !reach.has(k) || used.has(k) || this.objects.has(k) || this.pathTiles.has(k)) continue;
      if (distStart(x, y) < 6) continue;
      if (this.castlePos && Math.hypot(x - this.castlePos.x, y - this.castlePos.y) < 4.5) continue;
      const nearSea = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => this.type[x + dx]?.[y + dy] === 'water');
      if (nearSea) coastCands.push({ x, y });
    }
    let pLight = coastCands.length ? choice(coastCands) : freeTile(7, true, true);
    if (pLight) {
      used.add(key(pLight.x, pLight.y));
      this.addObject('landmark', pLight.x, pLight.y, { landmark: 'lighthouse', visited: false });
    }
    // 经典 H3 第 22 大地标【星界魔力漩涡】（每周一次将英雄当前魔力超载至 2× mpMax！）
    const pVortex = freeTile(7, true, true);
    if (pVortex) {
      this.addObject('landmark', pVortex.x, pVortex.y, { landmark: 'mana_vortex', lastWeek: 0 });
    }

    // 普通野怪（严格保持警戒圈间隔，杜绝双连埋伏重叠）
    const monsterTypes = ['wolf', 'wolf', 'skeleton', 'skeleton', 'orc', 'orc', 'ghost', 'wolf', 'orc', 'ghost'];
    for (const mt of monsterTypes) {
      let p = null;
      for (let t = 0; t < 12 && !p; t++) {
        const cand = freeTile(6);
        if (!cand) break;
        if (farFromMonsters(cand.x, cand.y, 4)) p = cand;
        else used.delete(key(cand.x, cand.y));
      }
      if (!p) continue;
      this.addMonster(p.x, p.y, mt, 1.0);
      monsterPos.push(p);
    }

    // 资源拾取
    const pickups = ['gold', 'gold', 'gold', 'gold', 'chest', 'chest', 'wood', 'wood', 'wood', 'ore', 'ore', 'ore', 'gold', 'chest'];
    for (const pk of pickups) {
      const p = freeTile(3, false); if (!p) continue;
      const amount = pk === 'gold' ? randInt(3, 8) * 100 : pk === 'chest' ? randInt(8, 16) * 100 : randInt(4, 8);
      this.addObject('pickup', p.x, p.y, { res: pk, amount });
    }

    // 决胜战兵力随难度与剧本缩放（difficulty.js 的 bossScale：0.7 / 1.0 / 1.4）。
    const bMult = DIFF.bossScale * (scDef.bossGuardMult || 1.0);
    const bs = n => Math.max(1, Math.round(n * bMult));

    // Boss 黑龙巢穴
    this.addObject('monster', this.bossPos.x, this.bossPos.y, {
      stacks: [{ type: 'dragon', count: bs(2) }, { type: 'ghost', count: bs(10) }, { type: 'orc', count: bs(15) }],
      reward: 5000, boss: true, name: '黑龙巢穴',
    });

    // 敌方城堡（定期派出敌方英雄）
    this.addObject('enemyCastle', this.enemyCastlePos.x, this.enemyCastlePos.y, {
      stacks: [{ type: 'orc', count: bs(12) }, { type: 'skeleton', count: bs(18) }, { type: 'wolf', count: bs(10) }, { type: 'ghost', count: bs(6) }],
      reward: 3000, name: '暗影要塞',
    });
    used.add(key(this.enemyCastlePos.x, this.enemyCastlePos.y));
    const ep = this.freeNeighbor(this.enemyCastlePos.x, this.enemyCastlePos.y, used, reach);
    if (ep) this.spawnEnemyHero(ep.x, ep.y);

    // 「双王争霸」剧本额外放置第二座敌方要塞！
    if ((scDef.enemyCastles || 1) >= 2) {
      const c2 = freeTile(16, true, true);
      if (c2) {
        this.addObject('enemyCastle', c2.x, c2.y, {
          stacks: [{ type: 'orc', count: bs(10) }, { type: 'skeleton', count: bs(16) }, { type: 'ghost', count: bs(8) }],
          reward: 3200, name: '血棘堡垒',
        });
        const ep2 = this.freeNeighbor(c2.x, c2.y, used, reach);
        if (ep2) this.spawnEnemyHero(ep2.x, ep2.y);
      }
    }
  }

  // 敌方英雄军队（随天数增强，系数受难度控制）
  enemyArmyComp(day) {
    const r = DIFF.enemyArmyDayRate;
    const army = [
      { type: 'skeleton', count: 8 + Math.floor(day * r.skeleton) },
      { type: 'orc', count: 5 + Math.floor(day * r.orc) },
      { type: 'wolf', count: 6 + Math.floor(day * r.wolf) },
    ];
    if (day >= DIFF.enemyGhostDay) army.push({ type: 'ghost', count: 3 + Math.floor(day / 5) });
    if (day >= DIFF.enemyDragonDay) army.push({ type: 'dragon', count: 1 });
    return army;
  }
  spawnEnemyHero(x, y) {
    const names = ['黑暗骑士', '亡灵巫师', '野蛮人王', '暗影领主'];
    return this.addEnemyHero(x, y, this.enemyArmyComp(this.day), names[this.spawnCount++ % names.length]);
  }

  freeNeighbor(x, y, used, reach) {
    const cands = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (this.inBounds(nx, ny) && this.type[nx][ny] === 'grass' && !used.has(k) && reach.has(k) && !this.objects.has(k))
        cands.push({ x: nx, y: ny });
    }
    return cands.length ? choice(cands) : null;
  }

  addMonster(x, y, type, scale) {
    const d = Math.max(Math.abs(x - this.startPos.x), Math.abs(y - this.startPos.y));
    const base = { wolf: [10, 18], skeleton: [12, 20], orc: [8, 14], ghost: [6, 10] }[type];
    const count = Math.round(randInt(base[0], base[1]) * (1 + d / DIFF.monsterDistFactor) * scale * DIFF.monsterScale);
    // 兵力多时拆成多队列，战斗更难缠
    const parts = count >= 24 ? 3 : count >= 10 ? 2 : 1;
    const stacks = [];
    for (let i = 0; i < parts; i++) stacks.push({ type, count: Math.ceil(count / parts) });
    const total = stacks.reduce((s, st) => s + st.count, 0);
    const hpSum = UNITS[type].hp * total;
    this.addObject('monster', x, y, {
      stacks,
      reward: Math.round(hpSum * 2.5 * DIFF.monsterRewardRate) + 100,
      baseCounts: stacks.map(s => s.count), // 记录基础兵力，供线性成长用
      growCount: 0,
    });
  }

  addObject(kind, x, y, data) {
    let mesh, labelText = '', labelY = 2.2, labelColor = '#fff4d6', labelBorder = 'rgba(218,179,90,0.85)';
    if (kind === 'castle') { mesh = createCastle('player', data.upgrades || {}); labelText = data.name || '王国城堡'; labelY = 5.8; labelColor = '#a8d4ff'; labelBorder = 'rgba(79,159,255,0.9)'; }
    else if (kind === 'enemyCastle') { mesh = createCastle('enemy', { citadel: true }); labelText = data.name || '敌方城堡'; labelY = 6.1; labelColor = '#ffaca0'; labelBorder = 'rgba(239,68,68,0.9)'; }
    else if (kind === 'mine') {
      mesh = createMine(data.mine);
      labelText = MINES[data.mine].name;
      labelY = 2.3;
      // 读档或已占领矿场自动补插皇家蓝旗
      if (data.owned) this._attachMineFlag(mesh);
    }
    else if (kind === 'pickup') {
      mesh = makePickup(data.res);
      labelText = { gold: '金币', wood: '木材', ore: '矿石', chest: '宝箱' }[data.res];
      labelY = 1.65;
    }
    else if (kind === 'artifact') {
      const aDef = ARTIFACTS_FULL[data.art] || ARTIFACTS[data.art] || { name: '宝物', color: 0xffd76b };
      mesh = makeArtifact(aDef.color);
      // 传奇宝物底环微光，穿林也一目了然
      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.04, 6, 18),
        new THREE.MeshBasicMaterial({ color: aDef.color || 0xffd76b, transparent: true, opacity: 0.72 })
      );
      halo.rotation.x = Math.PI / 2;
      halo.position.y = 0.08;
      mesh.add(halo);
      labelText = aDef.name;
      labelY = 1.95;
      labelColor = '#e9d5ff';
      labelBorder = 'rgba(192,132,252,0.9)';
    }
    else if (kind === 'landmark') {
      const lm = LANDMARKS[data.landmark] || { name: '奇观' };
      mesh = createLandmark(data.landmark);
      labelText = data.landmark === 'grail_site' ? '★ 传说圣杯 ★' : lm.name;
      labelY = data.landmark === 'tower' || data.landmark === 'obelisk' ? 3.2 : (data.landmark === 'dragon_utopia' ? 3.05 : (data.landmark === 'library' ? 2.95 : 2.45));
      labelColor = data.landmark === 'grail_site' || data.landmark === 'dragon_utopia' ? '#fde047' : '#a7f3d0';
      labelBorder = data.landmark === 'dragon_utopia' ? 'rgba(239,68,68,0.92)' : (data.landmark === 'grail_site' ? 'rgba(253,224,71,0.95)' : 'rgba(52,211,153,0.85)');
    }
    else if (kind === 'monster') {
      const mainType = data.stacks[0].type;
      mesh = createUnit(mainType, 1);
      // scale 必须作用到 factory.finalize 返回的 wrapper：wrapper 内 root.position.y = -minY
      // 是自动落地补偿量，只缩放 root 会让补偿量不跟着放大，模型底部沉进地面（boss 龙尤其明显）。
      // 缩放 wrapper 则补偿量一起缩放，底部始终贴合 y=0。与 refreshObjectMeshes 保持一致。
      mesh.scale.multiplyScalar(data.boss ? 1.5 : 1.15);
      const total = data.stacks.reduce((s, st) => s + st.count, 0);
      // 强力野怪营地旁点缀微光篝火（黄昏与黑夜点亮冒险氛围）
      if (total >= 14 || data.boss) {
        const camp = new THREE.Group();
        const logM = new THREE.MeshLambertMaterial({ color: 0x4b321d });
        const l1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.34, 5), logM);
        l1.rotation.z = Math.PI / 2; l1.position.y = 0.05; camp.add(l1);
        const l2 = l1.clone(); l2.rotation.y = Math.PI / 2; camp.add(l2);
        const ember = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.11, 0),
          new THREE.MeshBasicMaterial({ color: data.boss ? 0xff4518 : 0xffa030 })
        );
        ember.position.y = 0.14;
        ember.userData.lamp = true;
        camp.add(ember);
        camp.position.set(0.55, 0, 0.42);
        mesh.add(camp);
      }
      labelText = data.name || `${UNITS[mainType].name} x${total}`;
      labelY = data.boss ? 3.4 : 2.15;
      labelColor = data.boss ? '#ffd76b' : '#ffb4a8';
      labelBorder = data.boss ? 'rgba(245,158,11,0.95)' : 'rgba(239,68,68,0.88)';
    }
    const w = this.tileWorld(x, y);
    mesh.position.set(w.x, w.y, w.z);
    mesh.userData.tile = { x, y };
    this.scene.add(mesh);
    const label = makeTextSprite(labelText, { scale: 0.85, color: labelColor, border: labelBorder });
    label.position.set(w.x, w.y + labelY, w.z);
    this.scene.add(label);
    const obj = { kind, x, y, mesh, label, data, baseY: w.y };
    const prevObj = this.objects.get(key(x, y));
    if (prevObj) this.removeObject(prevObj);
    this.objects.set(key(x, y), obj);
    // 登记夜间发光材质
    mesh.traverse(o => { if (o.userData.lamp && o.material) this.lampMats.push(o.material); });
    if (kind === 'artifact' || kind === 'pickup' || kind === 'monster' || kind === 'mine' ||
        kind === 'castle' || kind === 'enemyCastle' || kind === 'landmark') this.animated.push(obj);
    return obj;
  }

  /** 攻陷敌方城堡后将其收复为我方皇家蓝色前线要塞（每日进贡 +500 金且支持前线招兵！） */
  captureEnemyCastle(obj) {
    if (!obj || obj.kind !== 'enemyCastle') return null;
    const { x, y } = obj;
    const oldName = obj.data?.name || '暗影要塞';
    this.removeObject(obj);
    const captured = this.addObject('castle', x, y, {
      captured: true,
      name: `光复 · ${oldName}`,
      upgrades: { citadel: true },
    });
    this.updateFog();
    return captured;
  }

  /** 根据城镇建设进度实时升级大地图城堡 3D 模型 */
  rebuildCastleVisual(upgrades = {}) {
    const castle = [...this.objects.values()].find(o => o.kind === 'castle' && !o.data?.captured);
    if (!castle) return;
    castle.data.upgrades = { ...upgrades };
    const old = castle.mesh;
    const neu = createCastle('player', castle.data.upgrades);
    neu.position.copy(old.position);
    neu.userData.tile = old.userData.tile;
    const oldMats = new Set();
    old.traverse(o => { if (o.userData.lamp && o.material) oldMats.add(o.material); });
    if (oldMats.size) this.lampMats = this.lampMats.filter(m => !oldMats.has(m));
    this.scene.remove(old);
    disposeObject3D(old);
    this.scene.add(neu);
    castle.mesh = neu;
    neu.traverse(o => { if (o.userData.lamp && o.material) this.lampMats.push(o.material); });
    this.updateFog();
  }

  // ---------- 敌方英雄 ----------
  addEnemyHero(x, y, army, name) {
    const mesh = createHero('enemy');
    const w = this.tileWorld(x, y);
    mesh.position.set(w.x, w.y, w.z);
    mesh.userData.tile = { x, y };
    this.scene.add(mesh);
    const total = army.reduce((s, a) => s + a.count, 0);
    const label = makeTextSprite(`${name}\n兵力 ${total}`, { scale: 0.8, color: '#ff8a7a' });
    label.position.set(w.x, w.y + 2.5, w.z);
    this.scene.add(label);
    const eh = {
      kind: 'enemyHero', x, y, mesh, label, baseY: w.y,
      data: { stacks: army.map(a => ({ ...a })), name, reward: 600 + total * 15 },
    };
    this.objects.set(key(x, y), eh);
    this.enemyHeroes.push(eh);
    this.animated.push(eh);
    return eh;
  }

  // 后台资产加载完成后，把仍用原语回退的对象模型替换为 glb（仅替换有 glb 缓存的）
  refreshObjectMeshes() {
    if (!this.built) return;
    for (const obj of this.objects.values()) {
      const old = obj.mesh;
      if (!old || old.userData.fromGltf) continue; // 已是 glb 或无 mesh
      let neu = null;
      try {
        if (obj.kind === 'castle') neu = createCastle('player');
        else if (obj.kind === 'enemyCastle') neu = createCastle('enemy');
        else if (obj.kind === 'mine') neu = createMine(obj.data.mine);
        else if (obj.kind === 'monster') {
          neu = createUnit(obj.data.stacks[0].type, 1);
          // 与 addObject 一致：缩放 wrapper（自动落地补偿量随之缩放，不会沉地）
          neu.scale.multiplyScalar(obj.data.boss ? 1.5 : 1.15);
        }
      } catch (e) { continue; }
      if (!neu || !neu.userData.fromGltf) continue; // 仍是原语，跳过
      // 保留变换
      neu.position.copy(old.position);
      neu.userData.tile = old.userData.tile;
      // 替换场景节点
      this.scene.remove(old);
      disposeObject3D(old);
      this.scene.add(neu);
      obj.mesh = neu;
      // 登记夜间发光材质
      neu.traverse(o => { if (o.userData.lamp && o.material) this.lampMats.push(o.material); });
    }
    // 敌方英雄
    for (const eh of this.enemyHeroes) {
      const old = eh.mesh;
      if (!old || old.userData.fromGltf) continue;
      const neu = createHero('enemy');
      if (!neu || !neu.userData.fromGltf) continue;
      neu.position.copy(old.position);
      neu.userData.tile = old.userData.tile;
      this.scene.remove(old);
      disposeObject3D(old);
      this.scene.add(neu);
      eh.mesh = neu;
    }
    // 玩家英雄
    if (this.heroMesh && !this.heroMesh.userData.fromGltf) {
      const old = this.heroMesh;
      const neu = createHero('player');
      if (neu && neu.userData.fromGltf) {
        neu.position.copy(old.position);
        // 名字标签转移到新 mesh
        const tag = old.children.find(c => c.isSprite);
        if (tag) { old.remove(tag); neu.add(tag); }
        this.scene.remove(old);
        disposeObject3D(old);
        this.scene.add(neu);
        this.heroMesh = neu;
      }
    }
    // 新建的 mesh 默认 visible=true，会把雾下的野怪/敌堡/敌方英雄一起点亮
    // （实测后台资产加载完成时 41 个雾下对象有 20 个被点亮）。必须重放一次迷雾。
    this.updateFog();
  }

  /** 给已占领矿场插上皇家蓝旗（采集与读档共用，保证视觉一致） */
  _attachMineFlag(mesh) {
    if (!mesh || mesh.userData.flag) return;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.05, 6), new THREE.MeshLambertMaterial({ color: 0x8a6b3d }));
    pole.position.set(0.6, 1.25, 0.4);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.25), new THREE.MeshLambertMaterial({ color: 0x3b82f6, side: THREE.DoubleSide }));
    flag.position.set(0.81, 1.62, 0.4);
    pole.userData.mineFlag = true;
    flag.userData.mineFlag = true;
    mesh.add(pole, flag);
    mesh.userData.flag = flag;
  }

  /** 更新主英雄 3D 头顶名牌文字（与玩家所选职业名同步） */
  setHeroDisplayName(name) {
    if (!this.heroMesh || !name) return;
    const oldTag = this.heroMesh.children.find(c => c.isSprite);
    if (oldTag) { this.heroMesh.remove(oldTag); disposeObject3D(oldTag); }
    const shortName = name.split(' · ')[0];
    const tag = makeTextSprite(shortName, { scale: 0.62, color: '#a8d4ff', border: 'rgba(79,159,255,0.9)' });
    tag.position.set(0, 2.55, 0);
    tag.visible = !this.showcaseMode;
    this.heroMesh.add(tag);
  }
  // 重建对象头顶标签（兵力变化后调用）
  /** 将已参悟/已通关的大地图奇观标记为已完成（熄灭未探索光柱 + 浮标缀以翡翠 ✓） */
  markLandmarkVisited(obj) {
    if (!obj || obj.kind !== 'landmark') return;
    if (obj.mesh?.userData?.unvisitedBeam) {
      obj.mesh.userData.unvisitedBeam.visible = false;
    }
    if (!obj.label) return;
    const def = LANDMARKS[obj.data.landmark] || { name: '奇观' };
    const text = `${def.name} ✓`;
    const pos = obj.label.position.clone();
    const vis = obj.label.visible;
    this.scene.remove(obj.label);
    disposeObject3D(obj.label);
    const label = makeTextSprite(text, { scale: 0.78, color: '#86efac', border: 'rgba(74,222,128,0.8)' });
    label.position.copy(pos);
    label.visible = vis;
    this.scene.add(label);
    obj.label = label;
  }

  refreshLabel(obj) {
    if (!obj.label) return;
    this.scene.remove(obj.label);
    disposeObject3D(obj.label);
    const total = obj.data.stacks.reduce((s, st) => s + st.count, 0);
    const text = obj.data.name || `${UNITS[obj.data.stacks[0].type].name} x${total}`;
    const label = makeTextSprite(text, { scale: 0.85, color: '#ff9a8a' });
    const w = this.tileWorld(obj.x, obj.y);
    label.position.set(w.x, w.y + (obj.data.boss ? 3.2 : 2.0), w.z);
    this.scene.add(label);
    obj.label = label;
  }

  // 野怪随时间增长（线性增量，有上限，避免复利爆炸）
  growMonsters() {
    for (const o of this.objects.values()) {
      if (o.kind !== 'monster') continue;
      if (!o.data.baseCounts) {
        o.data.baseCounts = o.data.stacks.map(s => s.count);
        o.data.growCount = 0;
      }
      o.data.growCount++;
      const mult = 1 + Math.min(DIFF.monsterGrowMax, DIFF.monsterGrowRate * o.data.growCount);
      o.data.stacks.forEach((s, i) => s.count = Math.ceil(o.data.baseCounts[i] * mult));
      o.data.reward = Math.round(o.data.reward * 1.02);
      this.refreshLabel(o);
    }
  }

  removeObject(obj) {
    if (!obj) return;
    const k = key(obj.x, obj.y);
    const cur = this.objects.get(k);
    if (cur && cur !== obj) {
      this.objects.delete(k);
      if (cur.mesh) { this.scene.remove(cur.mesh); disposeObject3D(cur.mesh); }
      if (cur.label) { this.scene.remove(cur.label); disposeObject3D(cur.label); }
      const ci = this.animated.indexOf(cur);
      if (ci >= 0) this.animated.splice(ci, 1);
      const cj = this.enemyHeroes.indexOf(cur);
      if (cj >= 0) this.enemyHeroes.splice(cj, 1);
    } else {
      this.objects.delete(k);
    }
    if (obj.mesh) { this.scene.remove(obj.mesh); disposeObject3D(obj.mesh); }
    if (obj.label) { this.scene.remove(obj.label); disposeObject3D(obj.label); }
    const i = this.animated.indexOf(obj);
    if (i >= 0) this.animated.splice(i, 1);
    const j = this.enemyHeroes.indexOf(obj);
    if (j >= 0) this.enemyHeroes.splice(j, 1);
  }

  // 敌方英雄通行规则：避开水/山/对象/玩家
  enemyPassable(eh, x, y) {
    if (!this.inBounds(x, y)) return false;
    const t = this.type[x][y];
    if (t === 'water' || t === 'mountain') return false;
    if (x === this.hero.x && y === this.hero.y) return false;
    const o = this.objects.get(key(x, y));
    return !o || o === eh;
  }

  moveEnemyHero(eh) {
    return new Promise(resolve => {
      const hx = this.hero.x, hy = this.hero.y;
      const dist = Math.max(Math.abs(eh.x - hx), Math.abs(eh.y - hy));
      let target = null;
      if (dist <= DIFF.enemyChaseRange) {
        target = { x: hx, y: hy }; // 追击玩家
      } else {
        // 策略升级：若玩家逼近任意一座敌方城堡 8 格内，敌方英雄主动回防截击！
        const threatenedCastle = [...this.objects.values()].find(
          o => o.kind === 'enemyCastle' && Math.max(Math.abs(o.x - hx), Math.abs(o.y - hy)) <= 8
        );
        if (threatenedCastle) {
          target = { x: hx, y: hy };
        } else {
          // 策略 AI：若周边 6 格内有我方已占领矿场，主动突袭劫掠！
          const nearMine = [...this.objects.values()].find(
            o => o.kind === 'mine' && o.data.owned &&
              Math.max(Math.abs(o.x - eh.x), Math.abs(o.y - eh.y)) <= 6
          );
          if (nearMine) {
            target = { x: nearMine.x, y: nearMine.y, raidMine: nearMine };
          } else {
            for (let i = 0; i < 12; i++) { // 巡逻游荡
              const tx = clamp(eh.x + randInt(-8, 8), 1, MW - 2), ty = clamp(eh.y + randInt(-8, 8), 1, MH - 2);
              if (this.enemyPassable(eh, tx, ty)) { target = { x: tx, y: ty }; break; }
            }
          }
        }
      }
      if (!target) { resolve(); return; }
      const enemyPass = (x, y) => (x === target.x && y === target.y) || this.enemyPassable(eh, x, y);
      const path = this.findPath(eh.x, eh.y, target.x, target.y, enemyPass);
      if (!path || !path.steps.length) {
        if (Math.max(Math.abs(eh.x - hx), Math.abs(eh.y - hy)) <= 1) this.battlePending = eh;
        resolve();
        return;
      }
      const steps = path.steps.slice(0, DIFF.enemyStepsPerDay);
      let i = 0;
      const finish = () => {
        const adj = Math.max(Math.abs(eh.x - hx), Math.abs(eh.y - hy)) <= 1;
        if (adj) this.battlePending = eh;
        else if (target?.raidMine && target.raidMine.data.owned &&
            Math.max(Math.abs(eh.x - target.raidMine.x), Math.abs(eh.y - target.raidMine.y)) <= 1) {
          target.raidMine.data.owned = false;
          this._removeMineFlag(target.raidMine);
          this.events.onEnemyRaidMine?.(eh, target.raidMine);
        }
        resolve();
      };
      const _ehFrom = new THREE.Vector3();
      const _ehTo = new THREE.Vector3();
      const step = () => {
        if (i >= steps.length) { finish(); return; }
        const st = steps[i];
        if (st.x === hx && st.y === hy) { finish(); return; } // 不进入玩家格，相邻即交战
        if (!this.enemyPassable(eh, st.x, st.y)) { finish(); return; }
        _ehFrom.copy(eh.mesh.position);
        const w = this.tileWorld(st.x, st.y);
        _ehTo.set(w.x, w.y, w.z);
        eh.mesh.lookAt(w.x, _ehFrom.y, w.z);
        Tweens.add({
          dur: 0.16, ease: easeLinear,
          onUpdate: k => {
            eh.mesh.position.lerpVectors(_ehFrom, _ehTo, k);
            eh.mesh.position.y = w.y + Math.abs(Math.sin(k * Math.PI)) * 0.15;
            // 单 mesh glb 模型：整体前后倾斜模拟马蹄节奏
            if (eh.mesh.userData.fromGltf) {
              const t = tiltNode(eh.mesh);
              t.rotation.x = Math.sin(k * Math.PI * 4) * 0.08;
              t.rotation.z = Math.sin(k * Math.PI * 2) * 0.04;
            }
          },
          onDone: () => {
            if (eh.mesh.userData.fromGltf) {
              const t = tiltNode(eh.mesh);
              t.rotation.x = 0;
              t.rotation.z = 0;
            }
            this.objects.delete(key(eh.x, eh.y));
            eh.x = st.x; eh.y = st.y;
            eh.baseY = w.y; // 关键：待机动画以 baseY 为基准，不更新会把敌方英雄拉回出生点地形高度
            eh.mesh.userData.tile = { x: st.x, y: st.y };
            eh.label.position.set(w.x, w.y + 2.5, w.z);
            this.objects.set(key(st.x, st.y), eh);
            i++; step();
          },
        });
      };
      step();
    });
  }

  async runEnemyTurn() {
    this.enemyTurn = true;
    for (const eh of [...this.enemyHeroes]) {
      if (this.battlePending) break;
      await this.moveEnemyHero(eh);
    }
    this.enemyTurn = false;
  }

  // ---------- 场景销毁（开新游戏时重建） ----------
  dispose() {
    if (this._fogTex) { this._fogTex.dispose(); this._fogTex = null; }
    if (this.shoreTex) { this.shoreTex.dispose(); this.shoreTex = null; }
    this.oceanMat = null;
    this._fogCanvas = null; this._fogCtx = null;
    this.fogMesh = null;
    this._veg = null;
    this.fireflies = null;
    this.weatherPoints = null;
    this.explored = null; this.visible = null;
    this._pendingExplored = null;
    this._pendingBookmarks = null;
    this.bookmarks.clear();
    this.bookmarkMeshes.clear();
    if (this._bookmarkGeo) { this._bookmarkGeo.dispose(); this._bookmarkGeo = null; }
    if (this._bookmarkMat) { this._bookmarkMat.dispose(); this._bookmarkMat = null; }
    for (const k of ['_heroBurstRingGeo', '_heroBurstBeamGeo', '_castleBurstRingGeo', '_castleBurstBeamGeo', '_rippleOuterGeo', '_rippleInnerGeo']) {
      if (this[k]) { this[k].dispose(); this[k] = null; }
    }
    disposeObject3D(this.scene);
    this.scene.clear();
    this._pingRing = null;
    this._pingLife = 0;
    this.castleNightLight = null;
    this.bossLairLight = null;
    this.objects.clear();
    this.enemyHeroes = [];
    this.playerHeroes = [];
    this.activeHeroIdx = 0;
    this.animated = [];
    this.clouds = [];
    this.lampMats = [];
    this.pathTiles.clear();
    this.built = false;
    this.enemyTurn = false;
    this.battlePending = null;
    this.moving = false;
    this.pending = null;
    this._undoState = null;
  }

  // ---------- 英雄与多英雄管理 ----------
  buildHero() {
    this.heroMesh = createHero('player');
    const w = this.tileWorld(this.hero.x, this.hero.y);
    this.heroMesh.position.set(w.x, w.y, w.z);
    this.scene.add(this.heroMesh);
    const nameTag = makeTextSprite('我方英雄', { scale: 0.62, color: '#a8d4ff', border: 'rgba(79,159,255,0.9)' });
    nameTag.position.set(0, 2.55, 0);
    this.heroMesh.add(nameTag);
    this.hero.mesh = this.heroMesh;
    this.playerHeroes = [this.hero];
    this.activeHeroIdx = 0;
  }

  /** 在城堡旁生成一位新招募的玩家副英雄实体 */
  spawnPlayerHeroMesh(hInfo) {
    let sx = hInfo.x, sy = hInfo.y;
    if (sx == null || sy == null) {
      // 在城堡周围找一个空格出生
      const c = this.castlePos || this.startPos;
      outer: for (let r = 1; r <= 3; r++) {
        for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
          const nx = c.x + dx, ny = c.y + dy;
          if (this.passable(nx, ny) && !this.playerHeroes.some(ph => ph.x === nx && ph.y === ny)) {
            sx = nx; sy = ny; break outer;
          }
        }
      }
      if (sx == null) { sx = this.startPos.x; sy = this.startPos.y; }
    }
    const mesh = createHero('player');
    const w = this.tileWorld(sx, sy);
    mesh.position.set(w.x, w.y, w.z);
    this.scene.add(mesh);
    const shortName = (hInfo.name || '副英雄').split(' · ')[0];
    const tag = makeTextSprite(shortName, { scale: 0.62, color: '#93c5fd', border: 'rgba(79,159,255,0.9)' });
    tag.position.set(0, 2.55, 0);
    mesh.add(tag);
    const entry = {
      id: hInfo.id,
      name: hInfo.name,
      x: sx, y: sy,
      movePoints: hInfo.movePoints ?? DIFF.moveMax,
      moveMax: hInfo.moveMax ?? DIFF.moveMax,
      mesh,
    };
    this.playerHeroes.push(entry);
    this.updateFog();
    return entry;
  }

  /** 返回玩家拥有的所有城堡列表（主城在前，光复的前线敌城在后） */
  getPlayerCastles() {
    const list = [];
    for (const o of this.objects.values()) {
      if (o.kind !== 'castle') continue;
      list.push({
        x: o.x, y: o.y,
        captured: !!o.data?.captured,
        name: o.data?.captured ? (o.data.name || '光复 · 暗影要塞') : '王国首都 · 圣光主城',
      });
    }
    list.sort((a, b) => Number(a.captured) - Number(b.captured));
    return list;
  }

  /** 回城术：瞬间将当前活跃英雄传送至指定城堡（默认主城）门前空地并刷新视野 */
  teleportHeroToCastle(targetPos = null) {
    const pos = targetPos || this.castlePos;
    if (!pos) return null;
    const cx = pos.x, cy = pos.y;
    let dest = null;
    for (let rad = 1; rad <= 3 && !dest; rad++) {
      for (let dx = -rad; dx <= rad && !dest; dx++) {
        for (let dy = -rad; dy <= rad && !dest; dy++) {
          const x = cx + dx, y = cy + dy;
          if (!this.inBounds(x, y) || !this.passable(x, y)) continue;
          if (this.objects.has(key(x, y))) continue;
          if (this.playerHeroes.some(ph => ph !== this.hero && ph.x === x && ph.y === y)) continue;
          dest = { x, y };
        }
      }
    }
    if (!dest) return null;
    this.clearUndo();
    this.hero.x = dest.x;
    this.hero.y = dest.y;
    const w = this.tileWorld(dest.x, dest.y);
    this.heroMesh.position.set(w.x, w.y, w.z);
    if (this.dustPool) {
      for (let i = 0; i < 6; i++) this.spawnDust(this.heroMesh.position);
    }
    this.updateFog();
    return dest;
  }

  /** 双向星界传送门：将当前英雄瞬间传送至配对的另一端传送门 */
  teleportHeroToLandmark(targetKind) {
    const destObj = [...this.objects.values()].find(o => o.kind === 'landmark' && o.data.landmark === targetKind);
    if (!destObj) return null;
    this.clearUndo();
    this.hero.x = destObj.x;
    this.hero.y = destObj.y;
    const w = this.tileWorld(destObj.x, destObj.y);
    this.heroMesh.position.set(w.x, w.y, w.z);
    if (this.dustPool) {
      for (let i = 0; i < 8; i++) this.spawnDust(this.heroMesh.position);
    }
    this.updateFog();
    return { x: destObj.x, y: destObj.y };
  }

  /** 次元之门：开启/关闭 6 格空间跃迁范围紫金光环（关闭时彻底释放几何体，零显存泄漏） */
  setDimensionDoorMode(active) {
    this.dimDoorActive = !!active;
    if (this._dimDoorRing) {
      this.scene.remove(this._dimDoorRing);
      disposeObject3D(this._dimDoorRing);
      this._dimDoorRing = null;
    }
    if (active && this.heroMesh && this.scene) {
      const mat = new THREE.MeshBasicMaterial({ color: 0xc084fc, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(6 * TILE - 0.25, 6 * TILE + 0.12, 64), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(this.heroMesh.position.x, this.heroMesh.position.y + 0.35, this.heroMesh.position.z);
      this.scene.add(ring);
      this._dimDoorRing = ring;
    }
  }

  /** 次元之门：校验距离 <= 6 且已探索可通行无阻挡后瞬间跨障传送 */
  teleportHeroToTile(tx, ty) {
    if (!this.inBounds(tx, ty) || !this.passable(tx, ty)) return null;
    if (this.explored && this.explored[tx] && !this.explored[tx][ty]) return null;
    if (Math.hypot(tx - this.hero.x, ty - this.hero.y) > 6.35) return null;
    const occ = this.objects.get(key(tx, ty));
    if (occ && (occ.kind === 'monster' || occ.kind === 'enemyHero' || occ.kind === 'castle' || occ.kind === 'enemyCastle')) return null;
    if (this.playerHeroes.some(ph => ph !== this.hero && ph.x === tx && ph.y === ty)) return null;
    this.clearUndo();
    this.hero.x = tx;
    this.hero.y = ty;
    const w = this.tileWorld(tx, ty);
    this.heroMesh.position.set(w.x, w.y, w.z);
    if (this.dustPool) {
      for (let i = 0; i < 8; i++) this.spawnDust(this.heroMesh.position);
    }
    this.updateFog();
    this.collectAt(tx, ty, null);
    return { x: tx, y: ty };
  }

  /** 切换当前操控的活跃玩家英雄 */
  switchActiveHero(idx) {
    if (idx < 0 || idx >= this.playerHeroes.length || this.moving) return false;
    this.activeHeroIdx = idx;
    this.hero = this.playerHeroes[idx];
    this.heroMesh = this.hero.mesh;
    this._undoState = null;
    this.hidePath();
    this.updateFog();
    return true;
  }

  /** 瞭望塔等奇观：永久驱散指定半径内的战争迷雾 */
  revealRadius(cx, cy, r = 9) {
    if (!this.explored) return;
    const r2 = r * r;
    for (let x = Math.max(0, cx - r); x <= Math.min(MW - 1, cx + r); x++) {
      for (let y = Math.max(0, cy - r); y <= Math.min(MH - 1, cy + r); y++) {
        if ((x - cx) ** 2 + (y - cy) ** 2 <= r2) this.explored[x][y] = true;
      }
    }
    this.updateFog();
  }

  /** 集齐 3 座方尖碑后在岛屿中心附近生成发光圣杯埋藏点 */
  spawnGrailSite() {
    const reach = this.reachableSet();
    let best = null;
    for (let tries = 0; tries < 250; tries++) {
      const x = randInt(8, MW - 9), y = randInt(8, MH - 9), k = key(x, y);
      if (this.type[x][y] === 'grass' && reach.has(k) && !this.objects.has(k)) {
        best = { x, y }; break;
      }
    }
    if (!best) return null;
    const obj = this.addObject('landmark', best.x, best.y, { landmark: 'grail_site', visited: false });
    this.revealRadius(best.x, best.y, 4);
    return obj;
  }

  /** 每周刷新风车与野外兵营产量 */
  onNewWeek(growthMult = 1) {
    for (const o of this.objects.values()) {
      if (o.kind !== 'landmark') continue;
      const lm = LANDMARKS[o.data.landmark];
      if (lm?.weeklyStock) {
        o.data.stock = (o.data.stock || 0) + Math.max(1, Math.round(lm.weeklyStock * growthMult));
      }
      if (lm?.mercenary) {
        o.data.mercStock = o.data.mercStock || {};
        for (const m of MERCENARY_POOL) {
          o.data.mercStock[m.type] = (o.data.mercStock[m.type] || 0) + Math.max(1, Math.round(m.weeklyStock * growthMult));
        }
      }
    }
  }

  buildHover() {
    this.hoverRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.065, 8, 28),
      new THREE.MeshBasicMaterial({ color: 0xffe9b0, transparent: true, opacity: 0.92 })
    );
    this.hoverRing.rotation.x = -Math.PI / 2;
    this.hoverRing.visible = false;
    this.scene.add(this.hoverRing);
    // 路径预览点（双色对象池：本回合可达翡翠金 / 超出移动力琥珀橙）
    this.pathDots = [];
    const dotGeo = new THREE.OctahedronGeometry(0.16, 0);
    this._pathMatOk = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    this._pathMatFar = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    for (let i = 0; i < 36; i++) {
      const d = new THREE.Mesh(dotGeo, this._pathMatOk);
      d.visible = false;
      this.scene.add(d);
      this.pathDots.push(d);
    }
  }
  hidePath() { if (this.pathDots) for (const d of this.pathDots) d.visible = false; }

  // ---------- 地图书签 ----------
  // 确保书签标记的共享几何体/材质已创建（懒加载，所有书签共用一份以节省显存）
  _ensureBookmarkAssets() {
    if (!this._bookmarkGeo) {
      this._bookmarkGeo = new THREE.TorusGeometry(0.45, 0.07, 8, 20);
      this._bookmarkMat = new THREE.MeshBasicMaterial({
        color: 0xffd76b, transparent: true, opacity: 0.95,
        depthTest: false, depthWrite: false, // 始终可见，方便回头寻找
      });
    }
  }
  // 在地块上方添加书签标记（发光圆环，y=2.0）
  addBookmarkMesh(x, y) {
    this._ensureBookmarkAssets();
    const k = key(x, y);
    if (this.bookmarkMeshes.has(k)) return;
    const w = this.tileWorld(x, y);
    const ring = new THREE.Mesh(this._bookmarkGeo, this._bookmarkMat);
    ring.position.set(w.x, w.y + 2.0, w.z);
    ring.renderOrder = 1000; // 绘制在迷雾之上
    this.scene.add(ring);
    this.bookmarkMeshes.set(k, ring);
  }
  // 移除书签标记
  removeBookmarkMesh(x, y) {
    const k = key(x, y);
    const ring = this.bookmarkMeshes.get(k);
    if (ring) { this.scene.remove(ring); this.bookmarkMeshes.delete(k); }
  }
  // 切换书签状态：有则移除，无则添加
  toggleBookmark(x, y) {
    if (!this.inBounds(x, y)) return;
    const k = key(x, y);
    if (this.bookmarks.has(k)) {
      this.bookmarks.delete(k);
      this.removeBookmarkMesh(x, y);
      sfx('select');
      this.events.toast('已取消标记', '');
    } else {
      this.bookmarks.add(k);
      this.addBookmarkMesh(x, y);
      sfx('select');
      this.events.toast('已标记地点', 'good');
    }
  }

  // ---------- 战争迷雾 ----------
  // 单张 CanvasTexture 覆盖全图，双线性过滤 + 径向渐变实现平滑视野边缘
  buildFog() {
    this.explored = [];
    this.visible = [];
    for (let x = 0; x < MW; x++) {
      this.explored[x] = new Array(MH).fill(false);
      this.visible[x] = new Array(MH).fill(false);
    }
    // 恢复存档的已探索区域
    if (this._pendingExplored) {
      for (let x = 0; x < MW; x++) {
        const col = this._pendingExplored[x];
        if (!col) continue;
        for (let y = 0; y < MH; y++) this.explored[x][y] = col[y] === '1';
      }
      this._pendingExplored = null;
    }
    // 高超采样画布：每格 16 像素 + Mipmap 双线性过滤，消除方块感
    const SS = 16;
    const cv = document.createElement('canvas');
    cv.width = MW * SS; cv.height = MH * SS;
    this._fogCanvas = cv;
    this._fogCtx = cv.getContext('2d');
    this._fogSS = SS;
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.flipY = true; // canvas 顶行 ↔ tile y=0（与 PlaneGeometry 默认 UV 对齐）
    this._fogTex = tex;
    // 覆盖全图的平面 —— 必须与地形【同尺寸、同细分、同起伏】。
    //
    // 曾经是一张压在 y=0.12 的纯平面。配 depthTest=false 时它糊住城堡（见下方材质注释）；
    // 只把 depthTest 改成 true 又会露馅：地形有起伏，凡是高于 0.12 的地方地形赢了深度
    // 测试，未探索区反而显出来。所以平面必须贴着地形走 —— 复用 this.vh 的逐顶点高度，
    // 抬高一个固定薄层。这样雾既能被更近的高物体正确遮挡，又能严丝合缝盖住地面。
    const geo = new THREE.PlaneGeometry(MW * TILE, MH * TILE, MW, MH);
    geo.rotateX(-Math.PI / 2);
    {
      const pos = geo.attributes.position;
      const LIFT = 0.12;                       // 贴地薄层，避免与地形 z-fighting
      for (let i = 0; i < pos.count; i++) {
        const gx = clamp(Math.round(pos.getX(i) / TILE + MW / 2), 0, MW);
        const gz = clamp(Math.round(pos.getZ(i) / TILE + MH / 2), 0, MH);
        pos.setY(i, (this.vh[gx] && this.vh[gx][gz] !== undefined ? this.vh[gx][gz] : 0) + LIFT);
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
    // ⚠ depthTest 必须为 true。
    //
    // 曾经设成 false（想让未探索区的树/建筑被雾完全盖住），但那会让这张位于
    // y=0.12 的平面**无视深度、画在所有物体之上**：从低角度看时，远处未探索格
    // 的近黑色雾会糊在投影到同一屏幕位置的近处高物体上。城堡是场上最高的物体，
    // 受害最严重——实测城堡区域纯黑像素占比 25.9%，看起来就是「一个大黑块」，
    // 开启 depthTest 后降到 12.3%（剩下的才是城堡背后真正该黑的背景）。
    //
    // 未探索区的遮挡改由两条各司其职的机制保证：
    //   1. 对象（城堡/矿场/野怪）—— updateFog 里 `o.mesh.visible = expl`，本就已隐藏
    //   2. 植被（树/岩石，InstancedMesh 无法按格 visible）—— _updateVegetationFog()
    //      把未探索格的实例缩放归零
    const mat = new THREE.MeshBasicMaterial({
      map: tex, transparent: true, depthWrite: false, depthTest: true,
      color: 0xffffff,
    });
    this.fogMesh = new THREE.Mesh(geo, mat);
    this.fogMesh.renderOrder = 999; // 透明队列中最后绘制，覆盖所有物体
    // position.y 保持 0：高度已烘进顶点（见上方），再整体抬高会破坏贴合
    this.scene.add(this.fogMesh);
    this.updateFog(true);
  }
  // 标记英雄周围视野为可见+已探索
  revealAround(cx, cy) {
    const r = this.sightRadius;
    const r2 = r * r;
    for (let x = Math.max(0, cx - r); x <= Math.min(MW - 1, cx + r); x++) {
      for (let y = Math.max(0, cy - r); y <= Math.min(MH - 1, cy + r); y++) {
        const dx = x - cx, dy = y - cy;
        if (dx * dx + dy * dy <= r2) {
          this.explored[x][y] = true;
          this.visible[x][y] = true;
        }
      }
    }
  }
  // 重算可见区域并重绘迷雾纹理 + 刷新对象可见性
  updateFog(initial = false) {
    if (!this.fogMesh) return;
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) this.visible[x][y] = false;
    this.revealAround(this.hero.x, this.hero.y);
    // 所有已招募的玩家英雄均同步提供视野
    for (const ph of this.playerHeroes) {
      if (ph && ph !== this.hero) this.revealAround(ph.x, ph.y);
    }
    // 城堡提供少量常驻视野
    const castle = [...this.objects.values()].find(o => o.kind === 'castle');
    if (castle) {
      const r = 3, r2 = r * r;
      for (let x = Math.max(0, castle.x - r); x <= Math.min(MW - 1, castle.x + r); x++)
        for (let y = Math.max(0, castle.y - r); y <= Math.min(MH - 1, castle.y + r); y++)
          if ((x - castle.x) ** 2 + (y - castle.y) ** 2 <= r2) this.explored[x][y] = true;
    }
    this._drawFogTexture();
    this._updateVegetationFog();
    // 对象可见性：敌方英雄仅当前可见显示，其余已探索即显示
    for (const o of this.objects.values()) {
      if (!o.mesh) continue;
      const vis = this.visible[o.x] && this.visible[o.x][o.y];
      const expl = this.explored[o.x] && this.explored[o.x][o.y];
      o.mesh.visible = o.kind === 'enemyHero' ? vis : expl;
      if (o.label) o.label.visible = o.mesh.visible;
    }
  }
  /** 标题全景展示模式：在开始画面隐藏迷雾并露出植被与建筑，正式开局后立即恢复迷雾 */
  setShowcaseMode(on) {
    this.showcaseMode = !!on;
    if (this.fogMesh) this.fogMesh.visible = !this.showcaseMode;
    this._updateVegetationFog();
    if (this.showcaseMode) {
      for (const o of this.objects.values()) {
        if (o.mesh) o.mesh.visible = true;
        if (o.label) o.label.visible = false; // 标题背景干净无浮字
      }
      if (this.heroMesh) {
        const tag = this.heroMesh.children.find(c => c.isSprite);
        if (tag) tag.visible = false;
      }
    } else {
      if (this.heroMesh) {
        const tag = this.heroMesh.children.find(c => c.isSprite);
        if (tag) tag.visible = true;
      }
      this.updateFog();
    }
  }

  // 按已探索状态隐藏植被实例。
  // InstancedMesh 是单次 draw call，没法像普通对象那样按格 .visible=false，
  // 所以改写实例矩阵：未探索格的实例缩放归零（等于不可见），已探索恢复原矩阵。
  // 只在状态真正变化时写回 GPU，避免每次移动都全量上传。
  _updateVegetationFog() {
    if (!this._veg || !this.explored) return;
    for (const grp of this._veg) {
      const { meshes, tileOf, base } = grp;
      const n = tileOf.length / 2;
      let dirty = false;
      grp.hidden = grp.hidden || new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        const x = tileOf[i * 2], y = tileOf[i * 2 + 1];
        const expl = this.showcaseMode || (this.explored[x] && this.explored[x][y]);
        const want = expl ? 0 : 1;
        if (grp.hidden[i] === want) continue;
        grp.hidden[i] = want;
        dirty = true;
        for (let m = 0; m < meshes.length; m++) {
          const arr = meshes[m].instanceMatrix.array, src = base[m], o = i * 16;
          if (want) { for (let k = 0; k < 16; k++) arr[o + k] = 0; }   // 全零矩阵 = 退化不可见
          else { for (let k = 0; k < 16; k++) arr[o + k] = src[o + k]; }
        }
      }
      if (dirty) for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    }
  }

  // 将 explored/visible 状态绘制到迷雾画布（深邃暮蓝风暴云雾质感）
  _drawFogTexture() {
    const ctx = this._fogCtx, SS = this._fogSS;
    const W = MW * SS, H = MH * SS;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, W, H);
    // 1) 基底：未探索=深邃暮蓝云帷（alpha≥242 确保 e2e9 严格遮蔽），已探索=柔和薄雾（保留鲜艳地貌）
    // ★ 水格一律不画雾，保持全透明。
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (this.type[x][y] === 'water') continue;   // 水格永远清澈
      ctx.fillStyle = this.explored[x][y] ? 'rgba(18,26,48,0.42)' : 'rgba(14,22,42,0.95)';
      ctx.fillRect(x * SS, y * SS, SS, SS);
    }
    // 2) 可见格：径向渐变擦出软边圆形视野（destination-out 减小已有 alpha）
    ctx.globalCompositeOperation = 'destination-out';
    const R = SS * 1.45;
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (!this.visible[x][y]) continue;
      const cx = (x + 0.5) * SS, cy = (y + 0.5) * SS;
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.58, 'rgba(0,0,0,0.93)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    }
    // 3) 重绘未探索格，并在其内部叠加连续柔和暮蓝云雾（零格块锯齿，且严格保持 alpha≥244）
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = 'rgba(13,20,38,0.96)';
    for (let x = 0; x < MW; x++) for (let y = 0; y < MH; y++) {
      if (this.type[x][y] === 'water') continue;
      if (!this.explored[x][y]) {
        ctx.fillRect(x * SS, y * SS, SS, SS);
      }
    }
    // 用 source-atop 只在已有非透明雾像素上绘制大型平滑柔和云团高光（绝不溢出到清澈水面！）
    ctx.globalCompositeOperation = 'source-atop';
    for (let cx = 2; cx < MW; cx += 4) {
      for (let cy = 2; cy < MH; cy += 4) {
        if (this.type[cx]?.[cy] === 'water' || this.explored[cx]?.[cy]) continue;
        const px = (cx + ((cx * 7 + cy * 13) % 5 - 2) * 0.35) * SS;
        const py = (cy + ((cx * 11 + cy * 3) % 5 - 2) * 0.35) * SS;
        const rad = SS * 3.4;
        const cg = ctx.createRadialGradient(px, py, 0, px, py, rad);
        cg.addColorStop(0, 'rgba(42,60,98,0.28)');
        cg.addColorStop(0.6, 'rgba(28,42,74,0.12)');
        cg.addColorStop(1, 'rgba(13,20,38,0)');
        ctx.fillStyle = cg;
        ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    this._fogTex.needsUpdate = true;
  }

  // ---------- 通行与寻路 ----------
  blockingAt(x, y) {
    const o = this.objects.get(key(x, y));
    return o && (o.kind === 'monster' || o.kind === 'castle' || o.kind === 'enemyHero' || o.kind === 'enemyCastle');
  }
  // 野怪警戒圈：该格是否处于某野怪相邻 8 格内（踏入即遭拦截）
  guardAt(x, y) {
    for (const o of this.objects.values()) {
      if (o.kind !== 'monster') continue;
      if (Math.max(Math.abs(o.x - x), Math.abs(o.y - y)) <= 1) return o;
    }
    return null;
  }
  passable(x, y) {
    if (!this.inBounds(x, y)) return false;
    const t = this.type[x][y];
    return t !== 'water' && t !== 'mountain' && !this.blockingAt(x, y);
  }
  tileCost(x, y) { return this.type[x][y] === 'forest' ? (this.forestCost || 2) : 1; }

  findPath(sx, sy, tx, ty, passFn = null) {
    if (sx === tx && sy === ty) return { steps: [], total: 0 };
    const canPass = passFn || ((x, y) => this.passable(x, y));
    const open = new MinHeap();
    const gScore = new Map([[key(sx, sy), 0]]);
    const came = new Map();
    open.push({ x: sx, y: sy }, 0);
    const H = (x, y) => Math.max(Math.abs(x - tx), Math.abs(y - ty));
    let found = false;
    while (open.size) {
      const cur = open.pop();
      const ck = key(cur.x, cur.y);
      const cg = gScore.get(ck);
      if (cur.x === tx && cur.y === ty) { found = true; break; }
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const nx = cur.x + dx, ny = cur.y + dy;
        if (!canPass(nx, ny)) continue;
        const diag = dx !== 0 && dy !== 0;
        // 禁止穿墙角（两侧都必须可通行，不能贴障碍角斜滑）
        if (diag && (!canPass(cur.x + dx, cur.y) || !canPass(cur.x, cur.y + dy))) continue;
        const cost = cg + (diag ? 1.5 : 1) * this.tileCost(nx, ny);
        const nk = key(nx, ny);
        if (cost < (gScore.get(nk) ?? Infinity)) {
          gScore.set(nk, cost);
          came.set(nk, { x: cur.x, y: cur.y, cost: cost - cg });
          open.push({ x: nx, y: ny }, cost + H(nx, ny));
        }
      }
    }
    if (!found) return null;
    // 回溯
    const steps = [];
    let ck = key(tx, ty), cx = tx, cy = ty;
    while (came.has(ck)) {
      const p = came.get(ck);
      steps.unshift({ x: cx, y: cy, cost: p.cost });
      cx = p.x; cy = p.y; ck = key(cx, cy);
    }
    return { steps, total: gScore.get(key(tx, ty)) };
  }

  bestAdjacentTile(obj) {
    let best = null, bestPath = null;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const nx = obj.x + dx, ny = obj.y + dy;
      if (!this.passable(nx, ny)) continue;
      if (nx === this.hero.x && ny === this.hero.y) return { x: nx, y: ny, path: { steps: [], total: 0 } };
      const p = this.findPath(this.hero.x, this.hero.y, nx, ny);
      if (p && (!bestPath || p.total < bestPath.total)) { best = { x: nx, y: ny }; bestPath = p; }
    }
    return best ? { ...best, path: bestPath } : null;
  }

  adjacentTo(obj) {
    return Math.max(Math.abs(obj.x - this.hero.x), Math.abs(obj.y - this.hero.y)) <= 1;
  }

  // ---------- 点击交互 ----------
  clickTile(x, y) {
    if (this.moving || this.enemyTurn) return;
    const obj = this.objects.get(key(x, y));
    if (obj && (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')) {
      this.spawnMoveRipple(x, y, 0xf87171);
      if (this.adjacentTo(obj)) { this.clearUndo(); this.events.onEncounter(obj); return; }
      const t = this.bestAdjacentTile(obj);
      if (!t) { this.events.toast('无法接近目标', 'warn'); return; }
      this.pending = obj;
      this.walk(t.path);
      return;
    }
    if (obj && obj.kind === 'castle') {
      this.spawnMoveRipple(x, y, 0x60a5fa);
      if (this.adjacentTo(obj)) { this.events.onCastle(obj); return; }
      const t = this.bestAdjacentTile(obj);
      if (!t) { this.events.toast('无法接近城堡', 'warn'); return; }
      this.pending = obj;
      this.walk(t.path);
      return;
    }
    if (obj && obj.kind === 'landmark' && x === this.hero.x && y === this.hero.y) {
      this.spawnMoveRipple(x, y, 0x60a5fa);
      this.events.onLandmark?.(obj);
      return;
    }
    // 点击另一位我方英雄：若相邻立即打开双英雄交接面板，否则先靠近
    const otherHeroIdx = this.playerHeroes.findIndex((ph, idx) => idx !== this.activeHeroIdx && ph.x === x && ph.y === y);
    if (otherHeroIdx >= 0) {
      this.spawnMoveRipple(x, y, 0x60a5fa);
      const other = this.playerHeroes[otherHeroIdx];
      if (Math.max(Math.abs(this.hero.x - other.x), Math.abs(this.hero.y - other.y)) <= 1) {
        this.events.onHeroMeet?.(otherHeroIdx);
        return;
      }
      const t = this.bestAdjacentTile(other);
      if (t) {
        this.pending = { kind: 'friendlyHero', heroIdx: otherHeroIdx };
        this.walk(t.path);
        return;
      }
    }
    if (!this.passable(x, y)) { this.events.toast('此处无法通行', 'warn'); return; }
    const p = this.findPath(this.hero.x, this.hero.y, x, y);
    if (p) {
      this.spawnMoveRipple(x, y, obj ? 0x60a5fa : 0x4ade80);
      this.walk(p);
    }
  }

  walk(path) {
    if (!path || !path.steps.length) { if (this.hero) this.hero.queuedGoal = null; this.arrive(); return; }
    // 按剩余移动力截断，并记录跨日远征预设路线供次日按 G 键一键续行（经典 H3 体验！）
    const steps = [];
    let rest = this.hero.movePoints;
    for (const st of path.steps) {
      if (st.cost > rest + 0.001) break;
      rest -= st.cost;
      steps.push(st);
    }
    if (path.steps.length > steps.length) {
      const last = path.steps[path.steps.length - 1];
      this.hero.queuedGoal = {
        x: last.x, y: last.y,
        targetX: (this.pending && this.pending.x !== undefined) ? this.pending.x : last.x,
        targetY: (this.pending && this.pending.y !== undefined) ? this.pending.y : last.y,
      };
    } else {
      this.hero.queuedGoal = null;
    }
    if (!steps.length) { this.events.toast('移动力不足，请结束回合（明日按 G 可继续此路线）', 'warn'); this.pending = null; this.events.onArrive?.(); return; }
    // 移动开始前记录完整撤销快照（位置 + 移动力 + 迷雾位图），路上 collectAt 触发的
    // 每一项世界变更再记入 pending，供 undoMove 逆序回滚（否则撤销只退人不退资源＝无限刷）
    this._undoState = {
      x: this.hero.x, y: this.hero.y, movePoints: this.hero.movePoints,
      explored: this._snapshotExplored(),
      pending: [],
    };
    this.moving = true;
    this.hidePath();
    this.hoverRing.visible = false;
    let i = 0;
    const step = () => {
      if (i >= steps.length) { this.moving = false; this.arrive(); return; }
      const st = steps[i];
      const from = this.heroMesh.position.clone();
      const w = this.tileWorld(st.x, st.y);
      const toPos = new THREE.Vector3(w.x, w.y, w.z);
      this.heroMesh.lookAt(w.x, from.y, w.z);
      Tweens.add({
        dur: 0.2 * (st.cost > 1.4 ? 1.35 : 1), ease: easeLinear,
        onUpdate: k => {
          this.heroMesh.position.lerpVectors(from, toPos, k);
          this.heroMesh.position.y = w.y + Math.abs(Math.sin(k * Math.PI)) * 0.18;
          // 单 mesh 模型：整体前后倾斜模拟马蹄节奏（无骨骼也能有动感）
          if (this.heroMesh.userData.fromGltf) {
            const t = tiltNode(this.heroMesh);                        // 写子节点，勿写被 lookAt 控制的本体
            t.rotation.x = Math.sin(k * Math.PI * 4) * 0.08;          // 前后颠簸
            t.rotation.z = Math.sin(k * Math.PI * 2) * 0.04;          // 左右轻晃
          }
          // 原语模型：马腿摆动
          const legs = this.heroMesh.userData.anim && this.heroMesh.userData.anim.legs;
          if (legs) for (let li = 0; li < legs.length; li++) legs[li].rotation.x = Math.sin(k * Math.PI * 2) * 0.5 * (li % 2 ? 1 : -1);
        },
        onDone: () => {
          const legs = this.heroMesh.userData.anim && this.heroMesh.userData.anim.legs;
          if (legs) for (const leg of legs) leg.rotation.x = 0;
          if (this.heroMesh.userData.fromGltf) {
            const t = tiltNode(this.heroMesh);
            t.rotation.x = 0;
            t.rotation.z = 0;
          }
          this.hero.x = st.x; this.hero.y = st.y;
          this.hero.movePoints = Math.max(0, this.hero.movePoints - st.cost);
          this.updateFog();
          sfx('move');
          if (this.dustPool) { this.spawnDust(this.heroMesh.position); this.spawnDust(this.heroMesh.position); }
          // 野怪警戒圈拦截：踏入相邻格立即遭遇战，打赢后再拾取（见 onBattleEnd）
          const guard = this.guardAt(st.x, st.y);
          if (guard) {
            this.moving = false;
            this.pending = null;
            if (this.hero) this.hero.queuedGoal = null;
            this.clearUndo(); // 战斗会改变世界状态，被拦截后不允许撤销
            this.hidePath();
            const gName = guard.data.name || UNITS[guard.data.stacks[0].type].name;
            this.events.toast(`${gName} 拦截了你的去路！`, 'warn');
            this.events.onEncounter(guard);
            return;
          }
          this.collectAt(st.x, st.y);
          this.events.onArrive();
          i++; step();
        },
      });
    };
    step();
  }

  collectAt(x, y) {
    const obj = this.objects.get(key(x, y));
    if (!obj) return;
    const undo = this._undoState;
    if (obj.kind === 'pickup') {
      if (undo) undo.pending.push({ kind: 'pickup', x: obj.x, y: obj.y, data: obj.data });
      this.removeObject(obj);
      this.events.onPickup(obj);
    }
    else if (obj.kind === 'mine' && !obj.data.owned) {
      obj.data.owned = true;
      this._attachMineFlag(obj.mesh);
      if (undo) undo.pending.push({ kind: 'mine', x: obj.x, y: obj.y, data: obj.data, obj });
      this.events.onMine(obj);
    }
    else if (obj.kind === 'artifact') {
      if (undo) undo.pending.push({ kind: 'artifact', x: obj.x, y: obj.y, data: obj.data });
      this.removeObject(obj);
      this.events.onArtifact(obj);
    }
    else if (obj.kind === 'landmark') {
      // 奇观地标访问不可撤销（会改属性/迷雾/圣杯），先清撤销再交由 main.js 结算
      this.clearUndo();
      this.events.onLandmark?.(obj);
    }
  }

  arrive() {
    const p = this.pending;
    this.pending = null;
    if (p && (p.kind === 'monster' || p.kind === 'enemyHero' || p.kind === 'enemyCastle') &&
        this.objects.has(key(p.x, p.y)) && this.adjacentTo(p)) {
      this.clearUndo(); // 进入战斗后不允许撤销
      this.events.onEncounter(p);
      return;
    }
    if (p && p.kind === 'castle' && this.adjacentTo(p)) {
      this.events.onCastle(p);
      return;
    }
    if (p && p.kind === 'friendlyHero') {
      const other = this.playerHeroes[p.heroIdx];
      if (other && Math.max(Math.abs(this.hero.x - other.x), Math.abs(this.hero.y - other.y)) <= 1) {
        this.events.onHeroMeet?.(p.heroIdx);
        return;
      }
    }
    this.events.onArrive();
  }

  /** 经典 H3 G 键：继续沿当前英雄昨日截断的跨日远征路线前进 */
  continueQueuedRoute() {
    if (this.moving || this.enemyTurn || !this.hero || !this.hero.queuedGoal) return false;
    const q = this.hero.queuedGoal;
    if (this.hero.x === q.x && this.hero.y === q.y) {
      this.hero.queuedGoal = null;
      return false;
    }
    if ((this.hero.movePoints || 0) < 1) {
      this.events.toast('今日移动力不足，请按空格结束回合后再按 G 继续行军', 'warn');
      return false;
    }
    this.pingTile?.(q.targetX ?? q.x, q.targetY ?? q.y, 0x4ade80);
    this.clickTile(q.targetX ?? q.x, q.targetY ?? q.y);
    return true;
  }

  // ---------- 撤销 ----------
  // 清除撤销快照（战斗 / 结束回合等不可逆事件后调用）
  clearUndo() { this._undoState = null; }

  // 迷雾 explored 位图快照 / 还原（撤销后不能白送已探索区域）
  _snapshotExplored() {
    if (!this.explored) return null;
    const snap = new Uint8Array(MW * MH);
    for (let x = 0; x < MW; x++) {
      const col = this.explored[x];
      if (!col) continue;
      for (let y = 0; y < MH; y++) if (col[y]) snap[x * MH + y] = 1;
    }
    return snap;
  }
  _restoreExplored(snap) {
    if (!snap || !this.explored) return;
    for (let x = 0; x < MW; x++) {
      const col = this.explored[x];
      if (!col) continue;
      for (let y = 0; y < MH; y++) col[y] = snap[x * MH + y] === 1;
    }
  }
  // 摘掉矿场占领旗（按 userData.mineFlag 标记查找，mesh 被 refreshObjectMeshes 换过也不会误删）
  _removeMineFlag(obj) {
    const m = obj && obj.mesh;
    if (!m || typeof m.remove !== 'function' || !Array.isArray(m.children)) return;
    for (const c of m.children.filter(c => c.userData && c.userData.mineFlag)) {
      m.remove(c);
      disposeObject3D(c);
    }
    if (m.userData) m.userData.flag = null;
  }

  // 撤销上一次移动：回到移动前位置、恢复移动力，并逆序回滚路上拿到的一切（仅一次）
  undoMove() {
    if (!this._undoState || this.moving) return false;
    const snap = this._undoState;
    this._undoState = null; // 先清空：回滚过程中的 addObject 不应再记账，且只能撤销一次
    // 1) 逆序回滚 collectAt 造成的世界变更
    const pending = snap.pending || [];
    for (let i = pending.length - 1; i >= 0; i--) {
      const rec = pending[i];
      // 1a) 场景回滚（重建网格 / 摘旗）——独立 try：这里失败只是画面残留
      try {
        if (rec.kind === 'pickup' || rec.kind === 'artifact') {
          // 重新放回被删除的资源堆 / 宝物（复用原 data 对象，数量与种类不变）
          if (!this.objects.has(key(rec.x, rec.y))) this.addObject(rec.kind, rec.x, rec.y, rec.data);
        } else if (rec.kind === 'mine') {
          rec.data.owned = false; // 先退状态再摘旗，摘旗抛错也不会留下"已占领"
          this._removeMineFlag(rec.obj || this.objects.get(key(rec.x, rec.y)));
        }
      } catch (e) {
        console.warn('[undoMove] 场景回滚失败（继续回滚数值）', rec, e);
      }
      // 1b) 数值回滚（资源数量 / 矿场计数 / 宝物属性加成）——必须独立 try，
      //     否则上面任何一处抛错都会吞掉这一步，退了人却没退资源＝刷资源漏洞复活
      try {
        if (typeof this.events.onUndoPickup === 'function') this.events.onUndoPickup(rec.kind, rec.data);
      } catch (e) {
        console.warn('[undoMove] 数值回滚失败', rec, e);
      }
    }
    // 2) 回滚英雄位置与移动力
    this.hero.x = snap.x;
    this.hero.y = snap.y;
    this.hero.movePoints = snap.movePoints;
    const w = this.tileWorld(this.hero.x, this.hero.y);
    this.heroMesh.position.set(w.x, w.y, w.z);
    // 3) 回滚迷雾（explored 只增不减，不还原就等于白送视野）
    this._restoreExplored(snap.explored);
    this.updateFog();
    this.hidePath();
    return true;
  }

  // ---------- 悬停 ----------
  hoverTile(x, y) {
    this.hidePath();
    this.lastHoverPath = null;
    if (!this.inBounds(x, y) || this.type[x][y] === 'water' || this.type[x][y] === 'mountain') {
      this.hoverRing.visible = false;
      return null;
    }
    // 战争迷雾也要挡逻辑：未探索格不暴露格上对象（否则光标形状/环色能摸出黑雾下的怪物与宝物）
    if (this.explored && this.explored[x] && !this.explored[x][y]) {
      this.hoverRing.visible = false;
      return null;
    }
    const w = this.tileWorld(x, y);
    this.hoverRing.position.set(w.x, w.y + 0.12, w.z);
    this.hoverRing.visible = true;
    const obj = this.objects.get(key(x, y));
    // 敌方英雄仅在当前视野内才暴露（与 updateFog 的可见性规则一致）
    const hidden = obj && obj.kind === 'enemyHero' && !(this.visible && this.visible[x] && this.visible[x][y]);
    if (hidden) {
      this.hoverRing.material.color.set(0xffe9b0);
      return null;
    }
    this.hoverRing.material.color.set(
      !obj ? 0x6ee7b7
        : (obj.kind === 'monster' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle') ? 0xff5a4a
        : (obj.kind === 'artifact' || obj.kind === 'pickup' || obj.data?.landmark === 'dragon_utopia' || obj.data?.landmark === 'grail_site') ? 0xffd76b
        : 0x38bdf8
    );
    // 路径预览（支持空地及可交互目标；本回合可达用翡翠色，超步数用琥珀橙色，经典 H3 风格）
    if (!this.moving && !(x === this.hero.x && y === this.hero.y)) {
      let p = null;
      if (obj && (obj.kind === 'monster' || obj.kind === 'castle' || obj.kind === 'enemyHero' || obj.kind === 'enemyCastle')) {
        const adj = this.bestAdjacentTile(obj);
        if (adj) p = adj.path;
      } else if (this.passable(x, y)) {
        p = this.findPath(this.hero.x, this.hero.y, x, y);
      }
      if (p && p.steps.length) {
        let acc = 0;
        p.steps.slice(0, this.pathDots.length).forEach((st, i) => {
          acc += st.cost;
          const dot = this.pathDots[i];
          const sw = this.tileWorld(st.x, st.y);
          dot.position.set(sw.x, sw.y + 0.28, sw.z);
          dot.material = acc <= this.hero.movePoints + 0.001 ? this._pathMatOk : this._pathMatFar;
          dot.visible = true;
        });
        const totalCost = p.total;
        const rem = Math.max(0, this.hero.movePoints);
        const days = totalCost <= rem + 0.001 ? 1 : 1 + Math.ceil((totalCost - rem) / Math.max(1, this.hero.moveMax));
        this.lastHoverPath = { cost: +totalCost.toFixed(1), days };
      }
    }
    return obj;
  }

  /** 在大地图指定地块闪烁 3D 战略定位信标光环（复用单个网格零 GPU 泄漏） */
  pingTile(tx, ty, color = 0xffd76b) {
    if (!this.scene) return;
    if (!this._pingRing) {
      const geo = new THREE.RingGeometry(0.62, 0.96, 28);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false, depthTest: false,
      });
      this._pingRing = new THREE.Mesh(geo, mat);
      this._pingRing.renderOrder = 16;
      this._pingRing.visible = false;
      this.scene.add(this._pingRing);
    }
    const w = this.tileWorld(tx, ty);
    this._pingRing.position.set(w.x, Math.max(0.24, (this.height?.[tx]?.[ty] || 0) + 0.24), w.z);
    this._pingRing.material.color.setHex(color);
    this._pingRing.visible = true;
    this._pingLife = 1.9;
    this._pingMax = 1.9;
  }

  // ---------- 帧更新 ----------
  update(dt) {
    this.time += dt;
    if (!this.dayLocked) this.dayTime += dt;
    this.updateDayNight();
    if (this._pingRing && this._pingLife > 0) {
      this._pingLife = Math.max(0, this._pingLife - dt);
      const prog = 1 - (this._pingLife / (this._pingMax || 1.9));
      const wave = (prog * 2) % 1;
      this._pingRing.scale.setScalar(0.55 + wave * 2.15);
      this._pingRing.material.opacity = (1 - wave) * (1 - prog * 0.35) * 0.92;
      if (this._pingLife <= 0) this._pingRing.visible = false;
    }
    if (this.hoverRing && this.hoverRing.visible) {
      this.hoverRing.scale.setScalar(1 + Math.sin(this.time * 5.2) * 0.06);
    }
    if (this._dimDoorRing) {
      this._dimDoorRing.rotation.z += dt * 0.35;
      this._dimDoorRing.material.opacity = 0.56 + Math.sin(this.time * 4.2) * 0.2;
    }
    if (this.oceanMat) {
      this.oceanMat.uniforms.uTime.value = this.time;
    } else {
      this.water.position.y = -0.55 + Math.sin(this.time * 0.8) * 0.05;
      if (this.waterTex) {
        this.waterTex.offset.x += dt * 0.015;
        this.waterTex.offset.y += dt * 0.009;
      }
    }
    for (const c of this.clouds) {
      c.position.x += c.userData.speed * dt;
      if (c.position.x > 80) c.position.x = -80;
    }
    // 蝴蝶与高空海鸥
    if (this.butterflies) {
      for (const b of this.butterflies) {
        const u = b.userData;
        const a = this.time * u.sp + u.ph;
        b.position.set(u.cx + Math.cos(a) * u.r, u.h + Math.sin(this.time * 2 + u.ph) * 0.35, u.cz + Math.sin(a) * u.r);
        b.rotation.y = -a + Math.PI / 2;
        const flap = Math.sin(this.time * 16 + u.ph) * 0.7;
        u.w1.rotation.y = 0.5 + flap;
        u.w2.rotation.y = -0.5 - flap;
      }
    }
    if (this.birds) {
      for (const bd of this.birds) {
        const u = bd.userData;
        const a = this.time * u.sp + u.ph;
        bd.position.set(Math.cos(a) * u.r, u.h + Math.sin(this.time * 0.9 + u.ph) * 0.9, Math.sin(a) * u.r);
        bd.rotation.y = -a;
        const flap = Math.sin(this.time * 5.2 + u.ph) * 0.42;
        u.w1.rotation.z = flap;
        u.w2.rotation.z = -flap;
      }
    }
    // 扬尘
    if (this.dustPool) {
      for (const d of this.dustPool) {
        if (!d.sp.visible) continue;
        d.life -= dt;
        if (d.life <= 0) { d.sp.visible = false; continue; }
        d.sp.position.y += dt * 0.5;
        d.sp.scale.setScalar(d.sp.scale.x + dt * 1.2);
        d.sp.material.opacity = d.life * 0.9;
      }
    }
    // 剧本专属动态天气微粒更新（火山灰烬上涌 / 高原微雪飘落 / 草原金芒浮游）
    if (this.weatherPoints) {
      const pos = this.weatherPoints.geometry.attributes.position;
      const arr = pos.array;
      const seeds = this.weatherPoints.userData.seeds;
      const mode = this.weatherMode;
      const n = seeds.length;
      for (let i = 0; i < n; i++) {
        const i3 = i * 3;
        const ph = seeds[i];
        if (mode === 'embers') {
          arr[i3] += Math.sin(this.time * 1.4 + ph) * dt * 0.65;
          arr[i3 + 1] += dt * (1.1 + (i % 5) * 0.16);
          arr[i3 + 2] += Math.cos(this.time * 1.1 + ph) * dt * 0.55;
          if (arr[i3 + 1] > 14.5) arr[i3 + 1] = 1.2;
        } else if (mode === 'snow') {
          arr[i3] += (0.55 + Math.sin(this.time * 1.2 + ph) * 0.45) * dt;
          arr[i3 + 1] -= dt * (0.95 + (i % 4) * 0.14);
          arr[i3 + 2] += Math.cos(this.time * 0.9 + ph) * dt * 0.35;
          if (arr[i3 + 1] < 1.1) arr[i3 + 1] = 13.8;
          if (arr[i3] > 35) arr[i3] = -35;
        } else {
          arr[i3] += Math.sin(this.time * 0.8 + ph) * dt * 0.45;
          arr[i3 + 1] += Math.sin(this.time * 1.3 + ph * 2) * dt * 0.25;
          arr[i3 + 2] += Math.cos(this.time * 0.7 + ph) * dt * 0.45;
        }
      }
      pos.needsUpdate = true;
    }
    // 夜间林间奇幻萤火虫平滑呼吸与渐隐渐现
    if (this.fireflies) {
      const ph = ((this.dayTime || 0) / DAY_LEN) % 1;
      const nightAmt = (ph < 0.22 || ph > 0.80) ? 1 : (ph < 0.30 ? (0.30 - ph) / 0.08 : (ph > 0.72 ? (ph - 0.72) / 0.08 : 0));
      if (nightAmt < 0.05) {
        this.fireflies.visible = false;
      } else {
        this.fireflies.visible = true;
        this.fireflies.material.opacity = nightAmt * (0.62 + Math.sin(this.time * 3.1) * 0.22);
        const fPos = this.fireflies.geometry.attributes.position;
        const arr = fPos.array;
        const base = this.fireflies.userData.base;
        const seeds = this.fireflies.userData.ph;
        for (let fi = 0; fi < seeds.length; fi++) {
          const i3 = fi * 3, sp = seeds[fi];
          arr[i3] = base[i3] + Math.sin(this.time * 1.1 + sp) * 0.45;
          arr[i3 + 1] = base[i3 + 1] + Math.sin(this.time * 1.7 + sp * 1.4) * 0.28;
          arr[i3 + 2] = base[i3 + 2] + Math.cos(this.time * 0.95 + sp) * 0.45;
        }
        fPos.needsUpdate = true;
      }
    }
    for (const o of this.animated) {
      if (o.kind === 'artifact') {
        o.mesh.position.y = o.baseY + 0.15 + Math.sin(this.time * 2 + o.x) * 0.12;
        o.mesh.rotation.y += dt * 1.5;
      } else if (o.kind === 'monster') {
        o.mesh.position.y = o.baseY + Math.abs(Math.sin(this.time * 2.2 + o.x * 1.3)) * 0.08;
        // 单 mesh glb 模型待机：轻微呼吸式起伏
        if (o.mesh.userData.fromGltf) {
          tiltNode(o.mesh).rotation.x = Math.sin(this.time * 1.5 + o.x) * 0.015;
        }
        // 野怪待机动画：振翅 / 幽灵波动
        const anim = o.mesh.userData.anim;
        if (anim && anim.wings) {
          const w = Math.sin(this.time * 5 + o.x) * 0.3;
          anim.wings[0].rotation.z = anim.wingBase + w;
          anim.wings[1].rotation.z = -anim.wingBase - w;
        }
        if (anim && anim.ghostMats) {
          const op = 0.5 + Math.sin(this.time * 2.5 + o.x) * 0.14;
          for (const m of anim.ghostMats) m.opacity = op;
        }
      } else if (o.kind === 'pickup') {
        o.mesh.rotation.y += dt * 0.8;
      } else if (o.kind === 'enemyHero') {
        // 敌方英雄待机：轻微呼吸式起伏 + 旗帜/披风动画
        if (!this.enemyTurn) {
          o.mesh.position.y = o.baseY + Math.sin(this.time * 2.5 + o.x) * 0.03;
          if (o.mesh.userData.fromGltf) {
            tiltNode(o.mesh).rotation.x = Math.sin(this.time * 1.5 + o.x) * 0.015;
          }
        }
        const eAnim = o.mesh.userData.anim;
        if (eAnim) {
          if (eAnim.flag) eAnim.flag.rotation.y = Math.sin(this.time * 3 + o.x) * 0.25;
          if (eAnim.cape) eAnim.cape.rotation.x = 0.25 + Math.sin(this.time * 2.2 + o.x) * 0.07;
        }
      } else if (o.kind === 'mine') {
        const mf = o.mesh.userData.flag;
        if (mf) mf.rotation.y = Math.sin(this.time * 4.2 + o.x * 1.7) * 0.28;
      } else if (o.kind === 'castle' || o.kind === 'enemyCastle') {
        const f = o.mesh.userData.flag;
        if (f) f.rotation.y = Math.sin(this.time * 3 + o.x) * 0.3;
        if (o.mesh.userData.braziers) {
          for (let bi = 0; bi < o.mesh.userData.braziers.length; bi++) {
            const br = o.mesh.userData.braziers[bi];
            const sc = 0.88 + Math.sin(this.time * 8.5 + bi * 2.1 + o.x) * 0.16;
            br.scale.set(sc, sc * 1.15, sc);
          }
        }
        if (o.mesh.userData.extraFlags) {
          for (let fi = 0; fi < o.mesh.userData.extraFlags.length; fi++) {
            o.mesh.userData.extraFlags[fi].rotation.y = Math.sin(this.time * 3.4 + o.x + fi) * 0.28;
          }
        }
        if (o.mesh.userData.garrisonBanner?.userData?.cloth) {
          o.mesh.userData.garrisonBanner.userData.cloth.rotation.y = Math.sin(this.time * 4.4 + o.x) * 0.32;
        }
        if (o.mesh.userData.smokePuffs) {
          for (const puff of o.mesh.userData.smokePuffs) {
            const p = (this.time * 0.28 + puff.userData.phase) % 1;
            puff.position.y = puff.userData.baseY + p * 1.45;
            puff.position.x = 0.75 + Math.sin(p * Math.PI * 2 + o.x) * 0.16;
            puff.scale.setScalar(0.65 + p * 1.15);
            puff.material.opacity = Math.sin(p * Math.PI) * 0.46;
          }
        }
      } else if (o.kind === 'landmark') {
        if (o.mesh.userData.spinner) o.mesh.userData.spinner.rotation.z -= dt * 1.4;
        if (o.mesh.userData.beaconSpin) o.mesh.userData.beaconSpin.rotation.y += dt * 0.95;
        if (o.mesh.userData.floatGem) {
          o.mesh.userData.floatGem.rotation.y += dt * 1.8;
          o.mesh.userData.floatGem.position.y += Math.sin(this.time * 3 + o.x) * dt * 0.14;
        }
        if (o.mesh.userData.waterPulse) {
          const wp = (this.time * 0.85 + o.x * 0.3) % 1;
          o.mesh.userData.waterPulse.scale.setScalar(0.55 + wp * 0.65);
          o.mesh.userData.waterPulse.material.opacity = (1 - wp) * 0.6;
        }
        if (o.mesh.userData.campFire) {
          const cf = 0.88 + Math.sin(this.time * 9.5 + o.x) * 0.18;
          o.mesh.userData.campFire.scale.set(cf, cf * 1.2, cf);
        }
      }
    }
    // 书签标记旋转动画（圆环绕法线自转，吸引视线）
    for (const ring of this.bookmarkMeshes.values()) {
      ring.rotation.z += dt * 1.5;
    }
    if (!this.moving) {
      this.heroMesh.position.y = this.tileH[this.hero.x][this.hero.y] + Math.sin(this.time * 2.5) * 0.03;
      // 单 mesh 模型待机：轻微呼吸式起伏（模拟马匹站立时的轻微摆动）
      if (this.heroMesh.userData.fromGltf) {
        tiltNode(this.heroMesh).rotation.x = Math.sin(this.time * 1.5) * 0.015;
      }
    }
    if (this.playerHeroes) {
      for (const ph of this.playerHeroes) {
        const ag = ph?.mesh?.userData?.auraGroup;
        if (ag) {
          ag.rotation.y += dt * 1.15;
          ag.position.y = 0.08 + Math.sin(this.time * 2.6) * 0.025;
        }
      }
    }
    const hAnim = this.heroMesh.userData.anim;
    if (hAnim) {
      if (hAnim.flag) hAnim.flag.rotation.y = Math.sin(this.time * 3) * 0.25;
      if (hAnim.cape) hAnim.cape.rotation.x = 0.25 + Math.sin(this.time * 2.2) * 0.07;
    }
  }
}
