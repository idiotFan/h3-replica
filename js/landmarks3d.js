// ================= 商业级 PBR 风格化 3D 建筑与大地图奇观地标 =================
import * as THREE from 'three';
import { makeGrailBeamMaterial, makePortalVortexMaterial } from './shaders.js';

// ---------- 高精度程序化纹理缓存（256² 石砖/屋瓦/木纹 + 凹凸贴图，零外部加载，永不发黑） ----------
const TEX_CACHE = new Map();

function seededRand(s) {
  let seed = s >>> 0;
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

export function getStoneTexture(baseHex = '#cfc7b8', mortarHex = '#8d8576') {
  const k = `stone2_${baseHex}_${mortarHex}`;
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(baseHex.charCodeAt(1) * 977 + 13);
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 4;
  const rh = S / rows, cw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const shade = 0.89 + rnd() * 0.20;
      const col = new THREE.Color(baseHex).multiplyScalar(shade);
      const bx = c * cw + off + 2.5, by = r * rh + 2.5, bw = cw - 5, bh = rh - 5;
      ctx.fillStyle = '#' + col.getHexString();
      ctx.fillRect(bx, by, bw, bh);
      // 顶部阳光倒角高光 + 底部微妙阴影（立体砌石感）
      ctx.fillStyle = 'rgba(255,252,240,0.18)';
      ctx.fillRect(bx, by, bw, 3);
      ctx.fillStyle = 'rgba(30,24,18,0.16)';
      ctx.fillRect(bx, by + bh - 3, bw, 3);
      for (let p = 0; p < 6; p++) {
        ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(20,16,12,0.10)';
        ctx.fillRect(bx + rnd() * (bw - 4), by + rnd() * (bh - 4), 4, 3);
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

export function getStoneBumpTexture() {
  if (TEX_CACHE.has('stone_bump')) return TEX_CACHE.get('stone_bump');
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 4, rh = S / rows, cw = S / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = '#e0e0e0';
      ctx.fillRect(c * cw + off + 3, r * rh + 3, cw - 6, rh - 6);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData.shared = true;
  TEX_CACHE.set('stone_bump', tex);
  return tex;
}

export function getRoofTexture(baseHex = '#2e62b5') {
  const k = `roof2_${baseHex}`;
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(baseHex.charCodeAt(2) * 313 + 7);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  const rowH = 24, colW = 28;
  for (let row = 0; row < Math.ceil(S / rowH) + 1; row++) {
    const y = row * rowH;
    const off = (row % 2) * (colW * 0.5);
    for (let x = -colW; x < S + colW; x += colW) {
      const shade = 0.88 + rnd() * 0.22;
      const col = new THREE.Color(baseHex).multiplyScalar(shade);
      ctx.fillStyle = '#' + col.getHexString();
      ctx.beginPath();
      ctx.arc(x + off + colW * 0.5, y + rowH * 0.45, colW * 0.52, 0, Math.PI, false);
      ctx.lineTo(x + off, y);
      ctx.lineTo(x + off + colW, y);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x + off + colW * 0.5, y + rowH * 0.36, colW * 0.44, 0.2, Math.PI - 0.2, false);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

export function getWoodTexture() {
  const k = 'wood_plank2';
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(9012);
  ctx.fillStyle = '#7e5830';
  ctx.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 32) {
    const shade = 0.86 + rnd() * 0.24;
    const c = new THREE.Color('#8e6538').multiplyScalar(shade);
    ctx.fillStyle = '#' + c.getHexString();
    ctx.fillRect(0, y + 2, S, 29);
    ctx.strokeStyle = 'rgba(55,32,12,0.18)';
    ctx.lineWidth = 1.2;
    for (let j = 0; j < 4; j++) {
      ctx.beginPath();
      const yy = y + 6 + j * 6;
      ctx.moveTo(0, yy);
      ctx.bezierCurveTo(80, yy + (rnd() - 0.5) * 4, 170, yy + (rnd() - 0.5) * 4, S, yy);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(32,18,6,0.34)';
    ctx.fillRect(0, y, S, 2.5);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

function getSearchlightBeamTexture() {
  const k = 'searchlight_beam_fade';
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const cv = document.createElement('canvas');
  cv.width = 32;
  cv.height = 128;
  const ctx = cv.getContext('2d');
  // ConeGeometry 顶点 (v=1 -> 画布顶部 y=0) 在灯笼源头最亮，敞口末端 (v=0 -> 画布底部 y=128) 平滑羽化至完全透明，彻底消除硬切圆口！
  const gr = ctx.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0.00, 'rgba(255,250,210,0.92)');
  gr.addColorStop(0.18, 'rgba(255,238,160,0.68)');
  gr.addColorStop(0.48, 'rgba(255,228,132,0.28)');
  gr.addColorStop(0.78, 'rgba(255,220,115,0.06)');
  gr.addColorStop(1.00, 'rgba(255,220,115,0.00)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 32, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

// ---------- 辅助构建函数（PBR Standard 兼具金属屋顶与石材凹凸质感，校准 envMapIntensity 防发白、关闭自阴影防变黑） ----------
const matL = (color, extra = {}) => new THREE.MeshStandardMaterial({
  color,
  roughness: extra.roughness ?? 0.78,
  metalness: extra.metalness ?? 0.06,
  envMapIntensity: extra.envMapIntensity ?? 0.45,
  ...extra,
});
function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = false; // 建筑关闭自阴影，彻底杜绝大建筑变黑
  parent.add(m);
  return m;
}

/**
 * 构建精美的中世纪城堡（支持根据建设等级升级外观！）
 * @param {'player'|'enemy'} faction
 * @param {object} [upgrades] { citadel, castle_keep, mage_guild_2, mage_guild_3, grail_shrine }
 */
export function makeGrandCastle(faction = 'player', upgrades = {}) {
  const enemy = faction === 'enemy';
  const g = new THREE.Group();

  // 校准 HDR PMREM 下的石灰岩与灰缝明度，凸显块石砌筑立体纹理（彻底避免白天过曝泛白）
  const stoneTex = getStoneTexture(enemy ? '#8d817b' : '#b5aa98', enemy ? '#473f3c' : '#61584d');
  const stoneBump = getStoneBumpTexture();
  const roofHex = enemy ? '#8f2525' : '#25539e';
  const roofTex = getRoofTexture(roofHex);
  const woodTex = getWoodTexture();

  const wallMat = matL(0xffffff, { map: stoneTex, bumpMap: stoneBump, bumpScale: 0.042, roughness: 0.85, metalness: 0.04, envMapIntensity: 0.45 });
  const trimMat = matL(enemy ? 0x776c67 : 0xc4b8a4, { roughness: 0.76, metalness: 0.06, envMapIntensity: 0.45 });
  const roofMat = matL(0xffffff, { map: roofTex, roughness: 0.56, metalness: 0.14, envMapIntensity: 0.45 });
  const goldMat = matL(0xf5cb52, { roughness: 0.28, metalness: 0.74, emissive: 0x6b4b00, emissiveIntensity: 0.28, envMapIntensity: 0.74 });
  const woodMat = matL(0xffffff, { map: woodTex, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.45 });
  const darkMat = matL(0x2a2016, { roughness: 0.90, metalness: 0.15, envMapIntensity: 0.40 });
  const ironMat = matL(0x4b5260, { roughness: 0.40, metalness: 0.68, envMapIntensity: 0.66 });
  const bannerMat = matL(enemy ? 0xc0322b : 0x2b6fe8, { side: THREE.DoubleSide, roughness: 0.68, metalness: 0.05, envMapIntensity: 0.48 });
  const shaderMats = [];

  const hasCitadel = !!upgrades.citadel || !!upgrades.castle_keep;
  const hasKeep = !!upgrades.castle_keep;
  const hasMage = !!upgrades.mage_guild_2 || !!upgrades.mage_guild_3;
  const hasGrail = !!upgrades.grail_shrine;

  // 1) 石砌高台基座
  addMesh(g, new THREE.BoxGeometry(3.2, 0.28, 3.2), trimMat, 0, 0.14, 0);

  // 2) 外城墙体（加高随城防等级）
  const wallH = hasKeep ? 1.42 : (hasCitadel ? 1.25 : 1.08);
  addMesh(g, new THREE.BoxGeometry(2.75, wallH, 2.75), wallMat, 0, 0.28 + wallH / 2, 0);

  // 石檐腰线
  addMesh(g, new THREE.BoxGeometry(2.86, 0.11, 2.86), trimMat, 0, 0.28 + wallH, 0);

  // 3) 环城女墙城垛
  const crenY = 0.28 + wallH + 0.14;
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue; // 正门留空给门楼
    const p = i * 0.56;
    addMesh(g, new THREE.BoxGeometry(0.28, 0.24, 0.16), trimMat, p, crenY, 1.34);
    addMesh(g, new THREE.BoxGeometry(0.28, 0.24, 0.16), trimMat, p, crenY, -1.34);
    addMesh(g, new THREE.BoxGeometry(0.16, 0.24, 0.28), trimMat, 1.34, crenY, p);
    addMesh(g, new THREE.BoxGeometry(0.16, 0.24, 0.28), trimMat, -1.34, crenY, p);
  }

  // 4) 正门拱门楼 + 吊桥 + 铁闸门齿 + 皇家石雕门徽 + 外墙扶壁
  addMesh(g, new THREE.BoxGeometry(1.18, wallH + 0.48, 0.58), wallMat, 0, 0.28 + (wallH + 0.48) / 2, 1.32);
  addMesh(g, new THREE.BoxGeometry(1.28, 0.12, 0.66), trimMat, 0, 0.28 + wallH + 0.48, 1.32);
  addMesh(g, new THREE.BoxGeometry(0.64, 0.78, 0.18), darkMat, 0, 0.66, 1.56);
  for (const gx of [-0.22, -0.08, 0.08, 0.22]) {
    addMesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.72, 6), ironMat, gx, 0.66, 1.62, false);
  }
  addMesh(g, new THREE.BoxGeometry(0.62, 0.04, 0.04), ironMat, 0, 0.80, 1.62, false);
  addMesh(g, new THREE.BoxGeometry(0.78, 0.11, 0.24), goldMat, 0, 1.09, 1.58);
  addMesh(g, new THREE.OctahedronGeometry(0.14, 0), goldMat, 0, 1.38, 1.64, false);
  addMesh(g, new THREE.BoxGeometry(0.70, 0.09, 0.62), woodMat, 0, 0.16, 1.86);
  for (const cx of [-0.32, 0.32]) {
    const chain = addMesh(g, new THREE.CylinderGeometry(0.016, 0.016, 0.82, 5), ironMat, cx, 0.52, 1.82, false);
    chain.rotation.x = 0.46;
  }
  for (const bx of [-0.88, 0.88]) {
    addMesh(g, new THREE.BoxGeometry(0.22, wallH * 0.86, 0.22), trimMat, bx, 0.28 + wallH * 0.43, 1.38);
    addMesh(g, new THREE.BoxGeometry(0.22, wallH * 0.86, 0.22), trimMat, bx, 0.28 + wallH * 0.43, -1.38);
  }

  // 门前双火盆（温暖自发光）
  const fireMat = new THREE.MeshBasicMaterial({ color: 0xffa63d });
  for (const sx of [-0.62, 0.62]) {
    addMesh(g, new THREE.CylinderGeometry(0.12, 0.08, 0.34, 8), trimMat, sx, 0.45, 1.66);
    const fl = addMesh(g, new THREE.OctahedronGeometry(0.11), fireMat, sx, 0.68, 1.66, false);
    fl.userData.lamp = true;
  }

  // 5) 四角圆柱箭塔 + 锥顶 + 金色塔尖
  const towerH = hasKeep ? 2.35 : (hasCitadel ? 2.08 : 1.85);
  const flags = [];
  for (const [tx, tz] of [[-1.32, -1.32], [1.32, -1.32], [-1.32, 1.32], [1.32, 1.32]]) {
    addMesh(g, new THREE.CylinderGeometry(0.36, 0.42, towerH, 10), wallMat, tx, 0.28 + towerH / 2, tz);
    addMesh(g, new THREE.CylinderGeometry(0.43, 0.41, 0.14, 10), trimMat, tx, 0.28 + towerH, tz);
    addMesh(g, new THREE.ConeGeometry(0.52, 0.78, 10), roofMat, tx, 0.28 + towerH + 0.44, tz);
    addMesh(g, new THREE.SphereGeometry(0.08, 8, 6), goldMat, tx, 0.28 + towerH + 0.85, tz, false);
    if (hasCitadel) {
      addMesh(g, new THREE.CylinderGeometry(0.018, 0.018, 0.55, 6), goldMat, tx, 0.28 + towerH + 1.12, tz, false);
      const tf = addMesh(g, new THREE.PlaneGeometry(0.32, 0.18), bannerMat, tx + 0.17, 0.28 + towerH + 1.28, tz, false);
      flags.push(tf);
    }
  }

  // 6) 中央主堡塔楼 + 双层尖顶 + 温暖发光花窗
  const keepH = hasKeep ? 2.4 : (hasCitadel ? 2.05 : 1.75);
  addMesh(g, new THREE.BoxGeometry(1.48, keepH, 1.48), wallMat, 0, 0.28 + wallH * 0.55 + keepH / 2, 0);
  const keepTop = 0.28 + wallH * 0.55 + keepH;
  addMesh(g, new THREE.BoxGeometry(1.58, 0.14, 1.58), trimMat, 0, keepTop, 0);
  addMesh(g, new THREE.ConeGeometry(1.18, 1.05, 4), roofMat, 0, keepTop + 0.56, 0).rotation.y = Math.PI / 4;
  addMesh(g, new THREE.SphereGeometry(0.12, 8, 6), goldMat, 0, keepTop + 1.12, 0, false);

  // 主堡四面发光窗（夜间自动亮起）
  const winMat = matL(0xffdf7a, { emissive: 0xffae33, emissiveIntensity: 0.65 });
  const winY = keepTop - 0.55;
  for (const wx of [-0.36, 0.36]) {
    const w1 = addMesh(g, new THREE.BoxGeometry(0.22, 0.34, 0.06), winMat, wx, winY, 0.75, false);
    const w2 = addMesh(g, new THREE.BoxGeometry(0.22, 0.34, 0.06), winMat, wx, winY, -0.75, false);
    w1.userData.lamp = w2.userData.lamp = true;
  }

  // 7) 魔法塔尖顶（建造魔法塔后出现紫色星界尖塔！）
  if (hasMage) {
    const mageMat = matL(0x7c3aed, { emissive: 0x5b21b6, emissiveIntensity: 0.5 });
    const crystalMat = matL(0xd8b4fe, { emissive: 0xa855f7, emissiveIntensity: 1.2 });
    addMesh(g, new THREE.CylinderGeometry(0.26, 0.32, 2.5, 8), wallMat, -0.82, 1.8, -0.72);
    addMesh(g, new THREE.ConeGeometry(0.36, 0.9, 8), mageMat, -0.82, 3.45, -0.72);
    const orb = addMesh(g, new THREE.OctahedronGeometry(0.18), crystalMat, -0.82, 4.12, -0.72, false);
    orb.userData.lamp = true;
  }

  // 8) 圣杯神殿体积光柱（自定义羽化圣光 GLSL Shader，彻底告别僵硬实体黄杆！）
  if (hasGrail) {
    const beamMat = makeGrailBeamMaterial(0xffe484, 0.52);
    shaderMats.push(beamMat);
    const beam = addMesh(g, new THREE.CylinderGeometry(0.22, 0.68, 6.2, 16, 1, true),
      beamMat, 0, keepTop + 3.1, 0, false);
    beam.userData.lamp = true;
    const grailHalo = addMesh(g, new THREE.TorusGeometry(0.55, 0.035, 8, 24), goldMat, 0, keepTop + 1.25, 0, false);
    grailHalo.rotation.x = Math.PI / 2;
    g.userData.grailHalo = grailHalo;
  }

  // 9) 最高旗杆 + 主帅战旗 + 温暖炊烟烟囱（为王城注入鲜活微缩世界气息）
  const flagTop = keepTop + 1.65;
  addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), goldMat, 0, flagTop - 0.1, 0, false);
  const mainFlag = addMesh(g, new THREE.PlaneGeometry(0.72, 0.40), bannerMat, 0.38, flagTop + 0.25, 0, false);
  // 旗面金徽
  addMesh(mainFlag, new THREE.PlaneGeometry(0.18, 0.18), goldMat, 0, 0, 0.01, false);
  // 后侧石砌烟囱与袅袅飘升炊烟团
  addMesh(g, new THREE.BoxGeometry(0.24, 0.72, 0.24), wallMat, 0.75, 0.28 + wallH + 0.32, -0.78);
  const smokePuffs = [];
  const smokeGeo = new THREE.SphereGeometry(0.14, 7, 6);
  for (let si = 0; si < 3; si++) {
    const smMat = new THREE.MeshBasicMaterial({ color: enemy ? 0x6b6060 : 0xf4efe6, transparent: true, opacity: 0.42, depthWrite: false });
    const puff = new THREE.Mesh(smokeGeo, smMat);
    puff.castShadow = false;
    puff.receiveShadow = false;
    puff.position.set(0.75, 0.28 + wallH + 0.78 + si * 0.48, -0.78);
    puff.userData.phase = si / 3;
    puff.userData.baseY = 0.28 + wallH + 0.76;
    g.add(puff);
    smokePuffs.push(puff);
  }
  g.userData.smokePuffs = smokePuffs;
  // 城门双侧烽火火盆（昼夜皆有暖焰律动，黑夜映亮主城与暗影要塞门楼！）
  const brazierCol = enemy ? 0xff4518 : 0xffaa22;
  const brazierMat = matL(brazierCol, { emissive: brazierCol, emissiveIntensity: 1.35 });
  const braziers = [];
  for (const bx of [-0.66, 0.66]) {
    addMesh(g, new THREE.CylinderGeometry(0.11, 0.08, 0.34, 6), darkMat, bx, 0.36, 1.36);
    const fl = addMesh(g, new THREE.OctahedronGeometry(0.13), brazierMat, bx, 0.62, 1.36, false);
    fl.userData.lamp = true;
    braziers.push(fl);
  }
  g.userData.braziers = braziers;
  g.userData.flag = mainFlag;
  g.userData.extraFlags = flags;
  g.userData.shaderMats = shaderMats;
  g.userData.isGrandCastle = true;
  return g;
}

/**
 * 构建大地图奇观地标 3D 模型（全部 22 种地标商业级 PBR 砖石/鱼鳞瓦/木纹/鎏金雕饰 + 温暖灯窗 + 零自阴影发黑）
 * @param {string} kind LANDMARKS key
 */
export function makeLandmarkMesh(kind) {
  const g = new THREE.Group();
  const stoneTex = getStoneTexture('#bdb29f', '#665d51');
  const stoneBump = getStoneBumpTexture();
  const woodTex = getWoodTexture();
  const stoneMat = matL(0xffffff, { map: stoneTex, bumpMap: stoneBump, bumpScale: 0.036, roughness: 0.85, metalness: 0.04, envMapIntensity: 0.45 });
  const trimMat = matL(0xc7bca8, { roughness: 0.76, metalness: 0.06, envMapIntensity: 0.45 });
  const marbleMat = matL(0xd6cfc0, { bumpMap: stoneBump, bumpScale: 0.016, roughness: 0.60, metalness: 0.08, envMapIntensity: 0.46 });
  const woodMat = matL(0xffffff, { map: woodTex, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.45 });
  const goldMat = matL(0xf5c542, { roughness: 0.28, metalness: 0.76, emissive: 0x6b4b00, emissiveIntensity: 0.28, envMapIntensity: 0.74 });
  const ironMat = matL(0x475262, { roughness: 0.40, metalness: 0.70, envMapIntensity: 0.66 });
  const winMat = matL(0xffdf7a, { emissive: 0xffa826, emissiveIntensity: 0.85, roughness: 0.35, envMapIntensity: 0.50 });
  const roofM = (hex) => matL(0xffffff, { map: getRoofTexture(hex), roughness: 0.56, metalness: 0.14, envMapIntensity: 0.45 });

  switch (kind) {
    case 'windmill': {
      // 磨坊石座 + 凹凸砖石塔身 + 鱼鳞陶瓦圆顶 + 温暖磨坊灯窗 + 粮袋木桶 + 鎏金轮毂风帆
      addMesh(g, new THREE.CylinderGeometry(0.68, 0.76, 0.20, 10), trimMat, 0, 0.10, 0);
      addMesh(g, new THREE.CylinderGeometry(0.44, 0.64, 1.48, 10), stoneMat, 0, 0.90, 0);
      addMesh(g, new THREE.CylinderGeometry(0.50, 0.48, 0.11, 10), woodMat, 0, 1.62, 0);
      addMesh(g, new THREE.ConeGeometry(0.60, 0.64, 10), roofM('#b34a2e'), 0, 1.98, 0);
      addMesh(g, new THREE.SphereGeometry(0.075, 8, 6), goldMat, 0, 2.33, 0, false);
      // 拱框木门 + 上层温暖灯窗 + 门旁面粉粮袋
      addMesh(g, new THREE.BoxGeometry(0.38, 0.52, 0.12), trimMat, 0, 0.38, 0.56);
      addMesh(g, new THREE.BoxGeometry(0.30, 0.46, 0.14), woodMat, 0, 0.35, 0.57);
      const millWin = addMesh(g, new THREE.BoxGeometry(0.18, 0.22, 0.08), winMat, 0.44, 1.02, 0.26, false);
      millWin.rotation.y = Math.PI / 3;
      millWin.userData.lamp = true;
      addMesh(g, new THREE.CylinderGeometry(0.14, 0.16, 0.26, 8), matL(0xd4c29a), -0.56, 0.24, 0.44);
      addMesh(g, new THREE.CylinderGeometry(0.11, 0.12, 0.22, 8), woodMat, 0.54, 0.22, 0.42);
      const hub = new THREE.Group();
      hub.position.set(0, 1.46, 0.54);
      addMesh(hub, new THREE.CylinderGeometry(0.10, 0.12, 0.14, 8), goldMat, 0, 0, 0.02, false).rotation.x = Math.PI / 2;
      const sailMat = matL(0xeadfc6, { side: THREE.DoubleSide, roughness: 0.78 });
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (Math.PI / 2) * i;
        addMesh(arm, new THREE.BoxGeometry(0.065, 1.00, 0.05), woodMat, 0, 0.50, 0);
        addMesh(arm, new THREE.BoxGeometry(0.28, 0.74, 0.02), sailMat, 0.15, 0.56, 0.03);
        addMesh(arm, new THREE.BoxGeometry(0.30, 0.03, 0.035), woodMat, 0.14, 0.34, 0.035, false);
        addMesh(arm, new THREE.BoxGeometry(0.30, 0.03, 0.035), woodMat, 0.14, 0.62, 0.035, false);
        addMesh(arm, new THREE.BoxGeometry(0.30, 0.03, 0.035), woodMat, 0.14, 0.90, 0.035, false);
        hub.add(arm);
      }
      g.add(hub);
      g.userData.spinner = hub;
      break;
    }
    case 'well': {
      // 魔法水井（阶梯石坛 + 砌石井圈 + 锻铁绞盘 + 蓝瓦亭顶 + 悬浮秘法水珠 + 动态水波纹）
      addMesh(g, new THREE.CylinderGeometry(0.76, 0.84, 0.14, 12), trimMat, 0, 0.07, 0);
      addMesh(g, new THREE.CylinderGeometry(0.58, 0.64, 0.54, 12), stoneMat, 0, 0.36, 0);
      addMesh(g, new THREE.TorusGeometry(0.59, 0.06, 6, 16), trimMat, 0, 0.62, 0).rotation.x = Math.PI / 2;
      const water = addMesh(g, new THREE.CylinderGeometry(0.50, 0.50, 0.08, 12),
        matL(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.95, roughness: 0.2 }), 0, 0.58, 0, false);
      water.userData.lamp = true;
      for (const sx of [-0.50, 0.50]) {
        addMesh(g, new THREE.CylinderGeometry(0.055, 0.065, 1.02, 6), woodMat, sx, 1.02, 0);
      }
      // 横梁绞盘与水桶挂链
      addMesh(g, new THREE.CylinderGeometry(0.04, 0.04, 1.08, 6), woodMat, 0, 1.24, 0).rotation.z = Math.PI / 2;
      addMesh(g, new THREE.TorusGeometry(0.11, 0.02, 6, 12), ironMat, 0.58, 1.24, 0, false).rotation.y = Math.PI / 2;
      addMesh(g, new THREE.ConeGeometry(0.84, 0.54, 4), roofM('#25539e'), 0, 1.72, 0).rotation.y = Math.PI / 4;
      addMesh(g, new THREE.OctahedronGeometry(0.09), goldMat, 0, 2.04, 0, false);
      const orb = addMesh(g, new THREE.OctahedronGeometry(0.15),
        matL(0x93c5fd, { emissive: 0x38bdf8, emissiveIntensity: 1.25 }), 0, 0.96, 0, false);
      orb.userData.lamp = true;
      g.userData.floatGem = orb;
      const ripple = addMesh(g, new THREE.RingGeometry(0.16, 0.40, 18),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
        0, 0.64, 0, false);
      ripple.rotation.x = -Math.PI / 2;
      g.userData.waterPulse = ripple;
      break;
    }
    case 'stables': {
      // 驿站马厩（石基半木马棚 + 鱼鳞红瓦双坡屋顶 + 鎏金马蹄徽章 + 暖光马厩壁灯 + 围栏草垛饮水槽）
      addMesh(g, new THREE.BoxGeometry(1.56, 0.14, 1.18), trimMat, 0, 0.07, -0.06);
      addMesh(g, new THREE.BoxGeometry(1.38, 0.80, 0.98), woodMat, 0, 0.52, -0.10);
      addMesh(g, new THREE.BoxGeometry(0.56, 0.64, 0.10), matL(0x23170d), 0, 0.44, 0.37);
      const stableRoof = roofM('#9e3d24');
      const r1 = addMesh(g, new THREE.BoxGeometry(1.58, 0.14, 0.72), stableRoof, 0, 1.06, -0.36);
      r1.rotation.x = -0.40;
      const r2 = addMesh(g, new THREE.BoxGeometry(1.58, 0.14, 0.72), stableRoof, 0, 1.06, 0.16);
      r2.rotation.x = 0.40;
      addMesh(g, new THREE.BoxGeometry(1.62, 0.09, 0.11), goldMat, 0, 1.22, -0.10);
      // 鎏金马蹄门徽 + 门旁暖灯
      addMesh(g, new THREE.TorusGeometry(0.14, 0.032, 6, 14, Math.PI * 1.35), goldMat, 0, 0.94, 0.42, false).rotation.z = -0.55;
      const lantern = addMesh(g, new THREE.OctahedronGeometry(0.085), winMat, 0.44, 0.72, 0.44, false);
      lantern.userData.lamp = true;
      // 前方木围栏 + 干草垛 + 饮水槽
      for (const fx of [-0.68, -0.24, 0.24, 0.68]) {
        addMesh(g, new THREE.CylinderGeometry(0.04, 0.045, 0.44, 6), woodMat, fx, 0.22, 0.76);
      }
      addMesh(g, new THREE.BoxGeometry(1.42, 0.065, 0.065), woodMat, 0, 0.36, 0.76);
      addMesh(g, new THREE.BoxGeometry(1.42, 0.055, 0.055), woodMat, 0, 0.20, 0.76);
      addMesh(g, new THREE.CylinderGeometry(0.22, 0.25, 0.32, 8), matL(0xd9b24c, { roughness: 0.92 }), -0.56, 0.18, 0.52);
      addMesh(g, new THREE.BoxGeometry(0.42, 0.18, 0.20), woodMat, 0.48, 0.16, 0.54);
      addMesh(g, new THREE.BoxGeometry(0.36, 0.04, 0.14), matL(0x38bdf8, { roughness: 0.2 }), 0.48, 0.24, 0.54, false);
      break;
    }
    case 'arena': {
      // 皇家角斗场（阶梯砂岩基台 + 八柱雕石廊 + 金顶柱头 + 四面皇家彩旗 + 双焰火盆 + 悬浮荣耀圣剑）
      addMesh(g, new THREE.CylinderGeometry(1.04, 1.14, 0.18, 14), trimMat, 0, 0.09, 0);
      addMesh(g, new THREE.CylinderGeometry(0.86, 0.92, 0.10, 14), matL(0xb89c6c, { roughness: 0.90 }), 0, 0.21, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * 0.80, pz = Math.sin(a) * 0.80;
        addMesh(g, new THREE.CylinderGeometry(0.10, 0.125, 0.98, 8), stoneMat, px, 0.68, pz);
        addMesh(g, new THREE.BoxGeometry(0.22, 0.09, 0.22), goldMat, px, 1.18, pz, false);
      }
      addMesh(g, new THREE.TorusGeometry(0.80, 0.11, 8, 20), stoneMat, 0, 1.24, 0).rotation.x = Math.PI / 2;
      addMesh(g, new THREE.TorusGeometry(0.80, 0.04, 6, 20), goldMat, 0, 1.33, 0, false).rotation.x = Math.PI / 2;
      // 环廊四面战旗
      const pRed = matL(0xb91c1c, { side: THREE.DoubleSide });
      const pBlue = matL(0x2563eb, { side: THREE.DoubleSide });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const px = Math.cos(a) * 0.82, pz = Math.sin(a) * 0.82;
        addMesh(g, new THREE.CylinderGeometry(0.02, 0.02, 0.64, 6), goldMat, px, 1.62, pz, false);
        const pf = addMesh(g, new THREE.PlaneGeometry(0.32, 0.18), i % 2 ? pRed : pBlue, px + 0.16, 1.82, pz, false);
        pf.rotation.y = -a;
      }
      // 前方双角斗火盆
      for (const bx of [-0.52, 0.52]) {
        addMesh(g, new THREE.CylinderGeometry(0.10, 0.08, 0.34, 6), ironMat, bx, 0.34, 0.92);
        const fl = addMesh(g, new THREE.OctahedronGeometry(0.11), winMat, bx, 0.56, 0.92, false);
        fl.userData.lamp = true;
      }
      // 悬浮荣耀金剑
      const swordGroup = new THREE.Group();
      swordGroup.position.set(0, 0.78, 0);
      addMesh(swordGroup, new THREE.ConeGeometry(0.11, 0.86, 4), goldMat, 0, 0.28, 0, false);
      addMesh(swordGroup, new THREE.BoxGeometry(0.42, 0.07, 0.08), goldMat, 0, -0.14, 0, false);
      addMesh(swordGroup, new THREE.CylinderGeometry(0.04, 0.04, 0.24, 6), ironMat, 0, -0.28, 0, false);
      g.add(swordGroup);
      g.userData.floatGem = swordGroup;
      break;
    }
    case 'tower': {
      // 瞭望高塔（石砌扶壁基座 + 凹凸石塔 + 暖窗箭孔 + 铸铁灯笼廊 + 蓝瓦尖顶 + 旋转探照光锥）
      addMesh(g, new THREE.CylinderGeometry(0.62, 0.74, 0.26, 8), trimMat, 0, 0.13, 0);
      addMesh(g, new THREE.CylinderGeometry(0.38, 0.54, 2.18, 8), stoneMat, 0, 1.26, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        addMesh(g, new THREE.BoxGeometry(0.16, 1.25, 0.24), trimMat, Math.cos(a) * 0.48, 0.82, Math.sin(a) * 0.48).rotation.y = -a;
      }
      const slit = addMesh(g, new THREE.BoxGeometry(0.14, 0.30, 0.08), winMat, 0, 1.48, 0.44, false);
      slit.userData.lamp = true;
      addMesh(g, new THREE.CylinderGeometry(0.58, 0.46, 0.22, 8), trimMat, 0, 2.38, 0);
      addMesh(g, new THREE.TorusGeometry(0.56, 0.035, 6, 16), ironMat, 0, 2.52, 0, false).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(g, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), ironMat, Math.cos(a) * 0.40, 2.70, Math.sin(a) * 0.40, false);
      }
      addMesh(g, new THREE.ConeGeometry(0.62, 0.68, 8), roofM('#25539e'), 0, 3.16, 0);
      addMesh(g, new THREE.OctahedronGeometry(0.10), goldMat, 0, 3.55, 0, false);
      const beacon = addMesh(g, new THREE.SphereGeometry(0.18, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe47a }), 0, 2.68, 0, false);
      beacon.userData.lamp = true;
      const beamPivot = new THREE.Group();
      beamPivot.position.set(0, 2.68, 0);
      const towerBeamMat = new THREE.MeshBasicMaterial({
        map: getSearchlightBeamTexture(), color: 0xffe88c, transparent: true, opacity: 0.55,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.62, 3.4, 16, 1, true), towerBeamMat);
      cone.rotation.z = Math.PI / 2;
      cone.position.x = 1.7;
      cone.receiveShadow = false;
      cone.userData.lamp = true;
      beamPivot.add(cone);
      g.add(beamPivot);
      g.userData.beaconSpin = beamPivot;
      break;
    }
    case 'shrine': {
      // 秘法圣殿（两级大理石神坛 + 鎏金阵纹 + 四柱金冠神亭 + 紫瓦穹冠 + 双火盆 + 悬浮奥术水晶环）
      addMesh(g, new THREE.CylinderGeometry(0.92, 1.04, 0.16, 8), stoneMat, 0, 0.08, 0);
      addMesh(g, new THREE.CylinderGeometry(0.76, 0.84, 0.14, 8), marbleMat, 0, 0.23, 0);
      addMesh(g, new THREE.TorusGeometry(0.56, 0.032, 6, 18), goldMat, 0, 0.31, 0, false).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const px = Math.cos(a) * 0.62, pz = Math.sin(a) * 0.62;
        addMesh(g, new THREE.CylinderGeometry(0.085, 0.11, 1.24, 8), marbleMat, px, 0.90, pz);
        addMesh(g, new THREE.CylinderGeometry(0.125, 0.10, 0.10, 8), goldMat, px, 1.50, pz, false);
        addMesh(g, new THREE.CylinderGeometry(0.11, 0.13, 0.10, 8), goldMat, px, 0.34, pz, false);
      }
      addMesh(g, new THREE.CylinderGeometry(0.78, 0.78, 0.14, 8), marbleMat, 0, 1.58, 0);
      addMesh(g, new THREE.ConeGeometry(0.72, 0.44, 8), roofM('#5a3282'), 0, 1.86, 0);
      addMesh(g, new THREE.OctahedronGeometry(0.11), goldMat, 0, 2.14, 0, false);
      for (const bx of [-0.56, 0.56]) {
        const fl = addMesh(g, new THREE.OctahedronGeometry(0.095),
          matL(0xd8b4fe, { emissive: 0xa855f7, emissiveIntensity: 1.1 }), bx, 0.44, 0.64, false);
        fl.userData.lamp = true;
      }
      const gem = addMesh(g, new THREE.OctahedronGeometry(0.26),
        matL(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 1.15 }), 0, 1.00, 0, false);
      const shrineHalo = addMesh(gem, new THREE.TorusGeometry(0.34, 0.025, 6, 18), goldMat, 0, 0, 0, false);
      shrineHalo.rotation.x = Math.PI / 3;
      gem.userData.lamp = true;
      g.userData.floatGem = gem;
      break;
    }
    case 'witch_hut': {
      // 隐士木屋（高脚木桩门廊 + 木板小屋 + 石砌歪烟囱 + 鱼鳞秘法紫尖顶 + 鎏金弯月顶饰 + 暖紫灯窗 + 冒泡绿坩埚）
      for (const [sx, sz] of [[-0.44, -0.42], [0.44, -0.42], [-0.44, 0.42], [0.44, 0.42]]) {
        addMesh(g, new THREE.CylinderGeometry(0.06, 0.075, 0.36, 6), woodMat, sx, 0.18, sz);
      }
      addMesh(g, new THREE.BoxGeometry(1.16, 0.08, 1.24), woodMat, 0, 0.36, 0.10);
      addMesh(g, new THREE.BoxGeometry(0.96, 0.84, 0.94), woodMat, 0, 0.82, -0.02);
      addMesh(g, new THREE.BoxGeometry(0.22, 0.86, 0.22), stoneMat, 0.44, 1.18, -0.32);
      const roof = addMesh(g, new THREE.ConeGeometry(0.94, 1.06, 7), roofM('#572e7a'), 0, 1.72, -0.02);
      roof.rotation.z = 0.10;
      addMesh(g, new THREE.TorusGeometry(0.12, 0.026, 6, 14, Math.PI * 1.4), goldMat, -0.08, 2.28, -0.02, false).rotation.z = 0.6;
      const win = addMesh(g, new THREE.BoxGeometry(0.26, 0.28, 0.08),
        matL(0xc4b5fd, { emissive: 0x9333ea, emissiveIntensity: 1.05 }), 0, 0.86, 0.46, false);
      win.userData.lamp = true;
      // 门前神秘女巫铁坩埚与翠绿发光药水
      addMesh(g, new THREE.SphereGeometry(0.18, 10, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), ironMat, -0.32, 0.50, 0.62);
      const brew = addMesh(g, new THREE.CylinderGeometry(0.14, 0.14, 0.04, 10),
        matL(0x34d399, { emissive: 0x10b981, emissiveIntensity: 1.25 }), -0.32, 0.56, 0.62, false);
      brew.userData.lamp = true;
      break;
    }
    case 'obelisk': {
      // 远古方尖碑（凹凸砌石基座 + 黑曜石金顶方尖碑 + 旋转符文金环 + 圣光柱）
      addMesh(g, new THREE.BoxGeometry(1.06, 0.22, 1.06), trimMat, 0, 0.11, 0);
      addMesh(g, new THREE.BoxGeometry(0.84, 0.20, 0.84), stoneMat, 0, 0.30, 0);
      addMesh(g, new THREE.CylinderGeometry(0.22, 0.38, 1.85, 4),
        matL(0x3a4152, { bumpMap: stoneBump, bumpScale: 0.025, roughness: 0.58, metalness: 0.22 }), 0, 1.28, 0).rotation.y = Math.PI / 4;
      addMesh(g, new THREE.ConeGeometry(0.23, 0.38, 4), goldMat, 0, 2.38, 0).rotation.y = Math.PI / 4;
      const rune = addMesh(g, new THREE.BoxGeometry(0.12, 0.95, 0.37),
        matL(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.1 }), 0, 1.28, 0, false);
      rune.userData.lamp = true;
      const obRing = addMesh(g, new THREE.TorusGeometry(0.40, 0.04, 6, 18), goldMat, 0, 2.25, 0, false);
      obRing.rotation.x = Math.PI / 2.3;
      g.userData.beaconSpin = obRing;
      const spireMat = makeGrailBeamMaterial(0xfde047, 0.36);
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.32, 3.6, 12, 1, true),
        spireMat
      );
      spire.position.y = 3.9;
      spire.receiveShadow = false;
      g.add(spire);
      g.userData.unvisitedBeam = spire;
      g.userData.shaderMats = [spireMat];
      break;
    }
    case 'dwelling_griffin': {
      // 狮鹫悬崖巢穴（三叠凹凸山岩峭壁 + 编织金草巨巢 + 鎏金狮鹫盾徽 + 崖边火炬 + 悬浮金徽）
      const crag1 = addMesh(g, new THREE.DodecahedronGeometry(0.78), stoneMat, 0, 0.56, 0);
      crag1.scale.set(1.12, 0.88, 1.05);
      addMesh(g, new THREE.DodecahedronGeometry(0.56), stoneMat, 0.34, 0.96, -0.14);
      addMesh(g, new THREE.DodecahedronGeometry(0.42), trimMat, -0.44, 0.42, 0.32);
      addMesh(g, new THREE.TorusGeometry(0.48, 0.13, 8, 16), matL(0x9a7538, { roughness: 0.90 }), 0.14, 1.40, -0.06).rotation.x = Math.PI / 2;
      addMesh(g, new THREE.TorusGeometry(0.36, 0.06, 6, 14), goldMat, 0.14, 1.48, -0.06, false).rotation.x = Math.PI / 2;
      // 悬崖暖火炬
      addMesh(g, new THREE.CylinderGeometry(0.035, 0.04, 0.45, 6), ironMat, -0.42, 0.82, 0.34);
      const torch = addMesh(g, new THREE.OctahedronGeometry(0.10), winMat, -0.42, 1.08, 0.34, false);
      torch.userData.lamp = true;
      const crest = addMesh(g, new THREE.OctahedronGeometry(0.22), goldMat, 0.14, 1.82, -0.06, false);
      g.userData.floatGem = crest;
      break;
    }
    case 'dwelling_archer': {
      // 林间箭塔（石基立柱 + 交错斜撑木架 + 箭楼哨阁 + 暖灯窗 + 翠绿鱼鳞瓦顶 + 同心靶架）
      addMesh(g, new THREE.BoxGeometry(1.18, 0.14, 1.18), trimMat, 0, 0.07, 0);
      for (const [x, z] of [[-0.42, -0.42], [0.42, -0.42], [-0.42, 0.42], [0.42, 0.42]]) {
        addMesh(g, new THREE.CylinderGeometry(0.065, 0.085, 1.28, 6), woodMat, x, 0.70, z);
      }
      addMesh(g, new THREE.BoxGeometry(0.92, 0.06, 0.06), woodMat, 0, 0.66, 0.42);
      addMesh(g, new THREE.BoxGeometry(0.92, 0.06, 0.06), woodMat, 0, 0.66, -0.42);
      addMesh(g, new THREE.BoxGeometry(1.12, 0.48, 1.12), woodMat, 0, 1.44, 0);
      addMesh(g, new THREE.BoxGeometry(1.18, 0.08, 1.18), goldMat, 0, 1.68, 0);
      const aWin = addMesh(g, new THREE.BoxGeometry(0.32, 0.18, 0.08), winMat, 0, 1.46, 0.56, false);
      aWin.userData.lamp = true;
      addMesh(g, new THREE.ConeGeometry(0.92, 0.64, 4), roofM('#2c7640'), 0, 2.02, 0).rotation.y = Math.PI / 4;
      addMesh(g, new THREE.ConeGeometry(0.06, 0.24, 4), goldMat, 0, 2.42, 0, false);
      // 精致红白金三环箭靶与支架
      addMesh(g, new THREE.CylinderGeometry(0.03, 0.035, 0.68, 5), woodMat, 0.78, 0.34, 0.48).rotation.z = -0.22;
      addMesh(g, new THREE.CylinderGeometry(0.26, 0.26, 0.07, 14), matL(0xe5dec8), 0.74, 0.46, 0.46).rotation.z = Math.PI / 2;
      addMesh(g, new THREE.CylinderGeometry(0.18, 0.18, 0.08, 14), matL(0xdc2626), 0.74, 0.46, 0.46).rotation.z = Math.PI / 2;
      addMesh(g, new THREE.CylinderGeometry(0.08, 0.08, 0.09, 12), goldMat, 0.74, 0.46, 0.46, false).rotation.z = Math.PI / 2;
      break;
    }
    case 'dwelling_swordsman': {
      // 骑士修道院（石阶基座 + 哥特扶壁石殿 + 皇家蓝瓦高顶 + 暖光花窗 + 鎏金十字圣徽）
      addMesh(g, new THREE.BoxGeometry(1.50, 0.18, 1.30), trimMat, 0, 0.09, 0);
      addMesh(g, new THREE.BoxGeometry(1.28, 0.98, 1.08), stoneMat, 0, 0.66, 0);
      for (const bx of [-0.66, 0.66]) {
        addMesh(g, new THREE.BoxGeometry(0.16, 0.88, 0.24), trimMat, bx, 0.60, 0.38);
        addMesh(g, new THREE.BoxGeometry(0.16, 0.88, 0.24), trimMat, bx, 0.60, -0.38);
      }
      addMesh(g, new THREE.BoxGeometry(0.42, 0.56, 0.10), woodMat, 0, 0.46, 0.55);
      addMesh(g, new THREE.BoxGeometry(0.48, 0.08, 0.14), goldMat, 0, 0.78, 0.55);
      for (const wx of [-0.38, 0.38]) {
        const sw = addMesh(g, new THREE.BoxGeometry(0.16, 0.34, 0.06), winMat, wx, 0.74, 0.55, false);
        sw.userData.lamp = true;
      }
      addMesh(g, new THREE.BoxGeometry(1.36, 0.10, 1.16), trimMat, 0, 1.18, 0);
      addMesh(g, new THREE.ConeGeometry(1.00, 0.80, 4), roofM('#25539e'), 0, 1.60, 0).rotation.y = Math.PI / 4;
      addMesh(g, new THREE.BoxGeometry(0.085, 0.48, 0.085), goldMat, 0, 2.20, 0, false);
      addMesh(g, new THREE.BoxGeometry(0.32, 0.085, 0.085), goldMat, 0, 2.28, 0, false);
      break;
    }
    case 'mercenary_camp': {
      // 暗影佣兵营地（绯红纹理大帅帐 + 副帐 + 尖木栅栏 + 武器架 + 围石跃动篝火）
      addMesh(g, new THREE.CylinderGeometry(1.08, 1.14, 0.08, 12), matL(0x7c684c, { roughness: 0.94 }), 0, 0.04, 0);
      addMesh(g, new THREE.ConeGeometry(0.82, 1.12, 6), roofM('#942c2c'), -0.16, 0.60, -0.12);
      addMesh(g, new THREE.SphereGeometry(0.08, 8, 6), goldMat, -0.16, 1.20, -0.12, false);
      addMesh(g, new THREE.ConeGeometry(0.52, 0.78, 6), roofM('#9a5b2c'), 0.52, 0.42, 0.24);
      addMesh(g, new THREE.SphereGeometry(0.06, 6, 5), goldMat, 0.52, 0.84, 0.24, false);
      // 尖木栅栏与横梁
      for (const [px, pz] of [[-0.80, 0.54], [-0.52, 0.74], [-0.24, 0.86], [0.76, -0.44], [0.58, -0.74]]) {
        addMesh(g, new THREE.ConeGeometry(0.08, 0.78, 5), woodMat, px, 0.40, pz);
      }
      // 篝火围石圈与动态火焰
      addMesh(g, new THREE.TorusGeometry(0.24, 0.06, 6, 10), stoneMat, 0.14, 0.10, 0.56).rotation.x = Math.PI / 2;
      const fire = addMesh(g, new THREE.OctahedronGeometry(0.17),
        matL(0xff8c2b, { emissive: 0xff5a18, emissiveIntensity: 1.25 }), 0.14, 0.26, 0.56, false);
      fire.userData.lamp = true;
      g.userData.campFire = fire;
      break;
    }
    case 'portal_a':
    case 'portal_b': {
      // 经典 H3 双向星界传送门（凹凸石拱柱 + 鎏金门楣雕纹 + 动态旋转星界涡流 GLSL 着色器）
      const col = kind === 'portal_a' ? 0x38bdf8 : 0xc084fc;
      const colB = kind === 'portal_a' ? 0x818cf8 : 0xf472b6;
      addMesh(g, new THREE.CylinderGeometry(0.84, 0.94, 0.22, 8), stoneMat, 0, 0.11, 0);
      addMesh(g, new THREE.BoxGeometry(0.26, 1.90, 0.30), stoneMat, -0.60, 1.08, 0);
      addMesh(g, new THREE.BoxGeometry(0.26, 1.90, 0.30), stoneMat, 0.60, 1.08, 0);
      addMesh(g, new THREE.BoxGeometry(1.58, 0.28, 0.36), stoneMat, 0, 2.08, 0);
      addMesh(g, new THREE.BoxGeometry(1.66, 0.08, 0.40), goldMat, 0, 2.24, 0, false);
      const vortex = addMesh(g, new THREE.TorusGeometry(0.47, 0.08, 8, 22),
        matL(col, { emissive: col, emissiveIntensity: 1.25 }), 0, 1.10, 0, false);
      vortex.userData.lamp = true;
      g.userData.spinner = vortex;
      const vMat = makePortalVortexMaterial(col, colB);
      const core = addMesh(g, new THREE.CircleGeometry(0.45, 22), vMat, 0, 1.10, 0, false);
      core.userData.lamp = true;
      g.userData.shaderMats = [vMat];
      break;
    }
    case 'vault': {
      // 远古失落宝库（黑曜与砌石三层金字塔 + 鎏金阶边 + 双守卫石碑 + 发光封印金门 + 悬浮圣物棱晶）
      const darkStone = matL(0x4b4640, { bumpMap: stoneBump, bumpScale: 0.032, roughness: 0.84 });
      addMesh(g, new THREE.BoxGeometry(1.74, 0.38, 1.74), darkStone, 0, 0.19, 0);
      addMesh(g, new THREE.BoxGeometry(1.78, 0.05, 1.78), goldMat, 0, 0.38, 0, false);
      addMesh(g, new THREE.BoxGeometry(1.30, 0.38, 1.30), stoneMat, 0, 0.59, 0);
      addMesh(g, new THREE.BoxGeometry(1.34, 0.05, 1.34), goldMat, 0, 0.78, 0, false);
      addMesh(g, new THREE.BoxGeometry(0.86, 0.38, 0.86), stoneMat, 0, 0.99, 0);
      addMesh(g, new THREE.ConeGeometry(0.60, 0.66, 4), goldMat, 0, 1.52, 0).rotation.y = Math.PI / 4;
      // 入口两侧守护小方尖碑
      for (const sx of [-0.52, 0.52]) {
        addMesh(g, new THREE.CylinderGeometry(0.06, 0.10, 0.72, 4), darkStone, sx, 0.42, 0.88).rotation.y = Math.PI / 4;
        addMesh(g, new THREE.ConeGeometry(0.07, 0.16, 4), goldMat, sx, 0.85, 0.88, false).rotation.y = Math.PI / 4;
      }
      addMesh(g, new THREE.BoxGeometry(0.54, 0.62, 0.14), goldMat, 0, 0.48, 0.84);
      const gate = addMesh(g, new THREE.BoxGeometry(0.40, 0.50, 0.16),
        matL(0xf59e0b, { emissive: 0xd97706, emissiveIntensity: 1.15 }), 0, 0.46, 0.85, false);
      gate.userData.lamp = true;
      const relicOrb = addMesh(g, new THREE.OctahedronGeometry(0.24),
        matL(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.3 }), 0, 2.20, 0, false);
      relicOrb.userData.lamp = true;
      g.userData.floatGem = relicOrb;
      break;
    }
    case 'university': {
      // 帝国魔法学院（大理石八角圆厅 + 鎏金柱头八柱廊 + 鱼鳞皇家蓝金穹顶 + 暖光窗 + 穹顶旋转星象浑天仪）
      const domeMat = roofM('#2558a8');
      addMesh(g, new THREE.CylinderGeometry(1.00, 1.10, 0.22, 10), stoneMat, 0, 0.11, 0);
      addMesh(g, new THREE.CylinderGeometry(0.78, 0.82, 1.04, 10), marbleMat, 0, 0.74, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * 0.86, pz = Math.sin(a) * 0.86;
        addMesh(g, new THREE.CylinderGeometry(0.072, 0.085, 1.04, 6), marbleMat, px, 0.74, pz);
        addMesh(g, new THREE.CylinderGeometry(0.10, 0.08, 0.08, 6), goldMat, px, 1.24, pz, false);
      }
      addMesh(g, new THREE.TorusGeometry(0.84, 0.06, 6, 20), goldMat, 0, 1.28, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, new THREE.SphereGeometry(0.78, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat, 0, 1.26, 0);
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const w = addMesh(g, new THREE.BoxGeometry(0.28, 0.40, 0.10), winMat, Math.sin(a) * 0.79, 0.68, Math.cos(a) * 0.79, false);
        w.rotation.y = a;
        w.userData.lamp = true;
      }
      const astro = new THREE.Group();
      astro.position.set(0, 2.30, 0);
      addMesh(astro, new THREE.TorusGeometry(0.34, 0.042, 8, 22), goldMat, 0, 0, 0, false);
      const innerRing = addMesh(astro, new THREE.TorusGeometry(0.23, 0.032, 6, 18),
        matL(0x60a5fa, { emissive: 0x3b82f6, emissiveIntensity: 1.25 }), 0, 0, 0, false);
      innerRing.rotation.x = Math.PI / 2;
      innerRing.userData.lamp = true;
      addMesh(astro, new THREE.OctahedronGeometry(0.10), goldMat, 0, 0, 0, false);
      g.add(astro);
      g.userData.spinner = astro;
      break;
    }
    case 'dragon_utopia': {
      // 经典 H3 上古龙之圣殿（黑曜熔金阶台 + 四角鎏金龙角柱 + 鎏金宝顶 + 双熔岩火盆 + 悬浮炽金龙心晶石）
      const obsMat = matL(0x2e2833, { bumpMap: stoneBump, bumpScale: 0.032, roughness: 0.58, metalness: 0.28, envMapIntensity: 0.52 });
      const lavaGlow = matL(0xff6b2b, { emissive: 0xea580c, emissiveIntensity: 1.25 });
      addMesh(g, new THREE.CylinderGeometry(1.12, 1.26, 0.24, 6), obsMat, 0, 0.12, 0);
      addMesh(g, new THREE.TorusGeometry(1.06, 0.032, 6, 18), lavaGlow, 0, 0.25, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, new THREE.CylinderGeometry(0.86, 0.96, 0.24, 6), obsMat, 0, 0.36, 0);
      for (const [px, pz] of [[-0.64, -0.54], [0.64, -0.54], [-0.64, 0.54], [0.64, 0.54]]) {
        addMesh(g, new THREE.CylinderGeometry(0.095, 0.12, 1.38, 6), obsMat, px, 1.08, pz);
        addMesh(g, new THREE.TorusGeometry(0.12, 0.028, 6, 10), goldMat, px, 1.66, pz, false).rotation.x = Math.PI / 2;
        addMesh(g, new THREE.ConeGeometry(0.15, 0.42, 5), goldMat, px, 1.94, pz);
      }
      addMesh(g, new THREE.CylinderGeometry(0.80, 0.84, 0.14, 6), obsMat, 0, 1.60, 0);
      addMesh(g, new THREE.ConeGeometry(0.78, 0.78, 6), roofM('#a16207'), 0, 2.02, 0);
      addMesh(g, new THREE.TorusGeometry(0.78, 0.045, 6, 12), goldMat, 0, 1.66, 0, false).rotation.x = Math.PI / 2;
      for (const bx of [-0.54, 0.54]) {
        addMesh(g, new THREE.CylinderGeometry(0.12, 0.09, 0.34, 6), obsMat, bx, 0.48, 0.86);
        const fl = addMesh(g, new THREE.OctahedronGeometry(0.15), lavaGlow, bx, 0.72, 0.86, false);
        fl.userData.lamp = true;
      }
      const heart = addMesh(g, new THREE.OctahedronGeometry(0.28),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.45 }), 0, 2.66, 0, false);
      heart.userData.lamp = true;
      g.userData.floatGem = heart;
      break;
    }
    case 'seer_hut': {
      // 经典 H3 先知任务神龛（青石圆坛 + 木柱亭 + 鱼鳞翠绿穹顶 + 旋转金环 + 悬浮翠金先知宝珠）
      addMesh(g, new THREE.CylinderGeometry(0.92, 1.02, 0.22, 8), stoneMat, 0, 0.11, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(g, new THREE.CylinderGeometry(0.08, 0.10, 1.18, 6), woodMat, Math.cos(a) * 0.62, 0.80, Math.sin(a) * 0.62);
      }
      addMesh(g, new THREE.ConeGeometry(0.98, 0.76, 8), roofM('#286b4e'), 0, 1.72, 0);
      addMesh(g, new THREE.TorusGeometry(0.94, 0.035, 6, 16), goldMat, 0, 1.38, 0, false).rotation.x = Math.PI / 2;
      const orb = addMesh(g, new THREE.OctahedronGeometry(0.24),
        matL(0x6ee7b7, { emissive: 0x10b981, emissiveIntensity: 1.3 }), 0, 0.96, 0, false);
      orb.userData.lamp = true;
      g.userData.floatGem = orb;
      const ring = addMesh(g, new THREE.TorusGeometry(0.42, 0.045, 6, 20), goldMat, 0, 2.26, 0, false);
      ring.rotation.x = Math.PI / 2.6;
      g.userData.beaconSpin = ring;
      const beamMat = makeGrailBeamMaterial(0x34d399, 0.34);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.30, 3.2, 12, 1, true),
        beamMat
      );
      beam.position.y = 3.55;
      beam.receiveShadow = false;
      g.add(beam);
      g.userData.unvisitedBeam = beam;
      g.userData.shaderMats = [beamMat];
      break;
    }
    case 'library': {
      // 经典 H3 启蒙图书馆（两级大理石阶台 + 六柱金冠廊 + 鱼鳞蓝金穹顶 + 暖光书阁 + 悬浮典籍星仪）
      const domeMat = roofM('#2958a8');
      addMesh(g, new THREE.CylinderGeometry(1.04, 1.14, 0.20, 12), marbleMat, 0, 0.10, 0);
      addMesh(g, new THREE.CylinderGeometry(0.90, 0.98, 0.16, 12), marbleMat, 0, 0.26, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 0.70, pz = Math.sin(a) * 0.70;
        addMesh(g, new THREE.CylinderGeometry(0.08, 0.095, 1.20, 8), marbleMat, px, 0.94, pz);
        addMesh(g, new THREE.CylinderGeometry(0.11, 0.085, 0.08, 8), goldMat, px, 1.52, pz, false);
      }
      addMesh(g, new THREE.CylinderGeometry(0.86, 0.86, 0.14, 12), goldMat, 0, 1.58, 0);
      addMesh(g, new THREE.SphereGeometry(0.78, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat, 0, 1.64, 0);
      addMesh(g, new THREE.ConeGeometry(0.14, 0.46, 8), goldMat, 0, 2.56, 0);
      const lampCore = addMesh(g, new THREE.CylinderGeometry(0.32, 0.36, 0.36, 8), winMat, 0, 0.52, 0, false);
      lampCore.userData.lamp = true;
      const tome = addMesh(g, new THREE.OctahedronGeometry(0.24),
        matL(0x93c5fd, { emissive: 0x3b82f6, emissiveIntensity: 1.45 }), 0, 1.04, 0, false);
      tome.userData.lamp = true;
      g.userData.floatGem = tome;
      const astrolabe = addMesh(g, new THREE.TorusGeometry(0.38, 0.04, 6, 22), goldMat, 0, 2.82, 0, false);
      astrolabe.rotation.x = Math.PI / 3;
      g.userData.beaconSpin = astrolabe;
      const beamMat = makeGrailBeamMaterial(0x60a5fa, 0.32);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.30, 3.0, 12, 1, true),
        beamMat
      );
      beam.position.y = 3.65;
      beam.receiveShadow = false;
      g.add(beam);
      g.userData.unvisitedBeam = beam;
      g.userData.shaderMats = [beamMat];
      break;
    }
    case 'rally_flag': {
      // 经典 H3 战旗集会坛（雕纹石阶 + 金枪战旗杆 + 绯金皇家誓师旗 + 四角铁金烽火盆）
      addMesh(g, new THREE.CylinderGeometry(0.88, 1.00, 0.24, 8), stoneMat, 0, 0.12, 0);
      addMesh(g, new THREE.CylinderGeometry(0.48, 0.58, 0.26, 8), goldMat, 0, 0.36, 0);
      addMesh(g, new THREE.CylinderGeometry(0.055, 0.072, 2.40, 8), goldMat, 0, 1.58, 0);
      for (const [bx, bz] of [[-0.64, -0.64], [0.64, -0.64], [-0.64, 0.64], [0.64, 0.64]]) {
        addMesh(g, new THREE.CylinderGeometry(0.09, 0.07, 0.36, 6), ironMat, bx, 0.34, bz);
        const fl = addMesh(g, new THREE.OctahedronGeometry(0.10), winMat, bx, 0.58, bz, false);
        fl.userData.lamp = true;
      }
      const finial = addMesh(g, new THREE.OctahedronGeometry(0.18),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.25 }), 0, 2.88, 0, false);
      finial.userData.lamp = true;
      g.userData.floatGem = finial;
      const flagMesh = addMesh(g, new THREE.PlaneGeometry(1.16, 0.70),
        matL(0xdc2626, { emissive: 0x991b1b, emissiveIntensity: 0.32, side: THREE.DoubleSide }), 0.58, 2.30, 0, false);
      g.userData.spinner = null;
      g.userData.beaconSpin = flagMesh;
      const trimT = addMesh(flagMesh, new THREE.BoxGeometry(1.16, 0.075, 0.02), goldMat, 0, 0.33, 0, false);
      const trimB = addMesh(flagMesh, new THREE.BoxGeometry(1.16, 0.075, 0.02), goldMat, 0, -0.33, 0, false);
      addMesh(flagMesh, new THREE.OctahedronGeometry(0.12), goldMat, 0, 0, 0.02, false);
      void trimT; void trimB;
      break;
    }
    case 'lighthouse': {
      // 经典 H3 海岸奇观【星辰灯塔】（礁石砌台 + 红白凹凸石塔 + 暖舷窗 + 铸铁观景廊 + 红瓦穹顶 + 双束探照灯 + 栈桥小帆船）
      addMesh(g, new THREE.CylinderGeometry(0.98, 1.16, 0.36, 8), stoneMat, 0, 0.18, 0);
      const ivoryMat = matL(0xd9d2c3, { bumpMap: stoneBump, bumpScale: 0.022, roughness: 0.76, envMapIntensity: 0.45 });
      const redBandMat = matL(0xab2424, { bumpMap: stoneBump, bumpScale: 0.022, roughness: 0.68, envMapIntensity: 0.45 });
      addMesh(g, new THREE.CylinderGeometry(0.62, 0.74, 0.85, 8), ivoryMat, 0, 0.76, 0);
      addMesh(g, new THREE.CylinderGeometry(0.54, 0.62, 0.65, 8), redBandMat, 0, 1.50, 0);
      addMesh(g, new THREE.CylinderGeometry(0.46, 0.54, 0.68, 8), ivoryMat, 0, 2.16, 0);
      const port1 = addMesh(g, new THREE.BoxGeometry(0.16, 0.22, 0.08), winMat, 0, 0.96, 0.66, false);
      const port2 = addMesh(g, new THREE.BoxGeometry(0.14, 0.20, 0.08), winMat, 0, 2.08, 0.50, false);
      port1.userData.lamp = port2.userData.lamp = true;
      addMesh(g, new THREE.CylinderGeometry(0.68, 0.60, 0.14, 8), ironMat, 0, 2.55, 0);
      addMesh(g, new THREE.TorusGeometry(0.66, 0.03, 6, 16), ironMat, 0, 2.68, 0, false).rotation.x = Math.PI / 2;
      const lantern = addMesh(g, new THREE.CylinderGeometry(0.36, 0.36, 0.52, 8),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.4 }), 0, 2.86, 0, false);
      lantern.userData.lamp = true;
      addMesh(g, new THREE.ConeGeometry(0.56, 0.62, 8), roofM('#ab2424'), 0, 3.42, 0);
      addMesh(g, new THREE.OctahedronGeometry(0.14), goldMat, 0, 3.78, 0, false);
      const beamHub = new THREE.Group();
      beamHub.position.set(0, 2.86, 0);
      const beamTex = getSearchlightBeamTexture();
      const beamOuterMat = new THREE.MeshBasicMaterial({
        map: beamTex, color: 0xfef08a, transparent: true, opacity: 0.52,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const beamCoreMat = new THREE.MeshBasicMaterial({
        map: beamTex, color: 0xfffbeb, transparent: true, opacity: 0.42,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      for (const dir of [-1, 1]) {
        const outerCone = new THREE.Mesh(new THREE.ConeGeometry(0.66, 3.0, 16, 1, true), beamOuterMat);
        outerCone.rotation.z = dir * Math.PI / 2;
        outerCone.position.x = dir * 1.55;
        outerCone.receiveShadow = false;
        const coreCone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 2.4, 12, 1, true), beamCoreMat);
        coreCone.rotation.z = dir * Math.PI / 2;
        coreCone.position.x = dir * 1.25;
        coreCone.receiveShadow = false;
        beamHub.add(outerCone, coreCone);
      }
      g.add(beamHub);
      g.userData.beaconSpin = beamHub;
      // 栈桥与系泊小帆船
      addMesh(g, new THREE.BoxGeometry(0.96, 0.08, 0.38), woodMat, 1.10, 0.14, 0.15);
      addMesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.36, 6), woodMat, 1.50, 0.16, 0.0);
      addMesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.36, 6), woodMat, 1.50, 0.16, 0.30);
      // 港边系泊小船
      addMesh(g, new THREE.BoxGeometry(0.42, 0.10, 0.18), woodMat, 1.15, 0.10, 0.56);
      addMesh(g, new THREE.CylinderGeometry(0.015, 0.015, 0.44, 5), woodMat, 1.15, 0.34, 0.56, false);
      addMesh(g, new THREE.PlaneGeometry(0.24, 0.28), matL(0xece4d4, { side: THREE.DoubleSide }), 1.24, 0.38, 0.56, false);
      break;
    }
    case 'mana_vortex': {
      // 经典 H3 星界魔力漩涡（黑曜石符文池 + 双层同心紫青晶环 + 悬浮跃动魔力结晶核）
      addMesh(g, new THREE.CylinderGeometry(0.94, 1.06, 0.24, 8),
        matL(0x2e2942, { bumpMap: stoneBump, bumpScale: 0.028 }), 0, 0.12, 0);
      addMesh(g, new THREE.TorusGeometry(0.86, 0.04, 6, 18), goldMat, 0, 0.25, 0, false).rotation.x = Math.PI / 2;
      const poolVortex = makePortalVortexMaterial(0x7c3aed, 0x38bdf8);
      const pool = addMesh(g, new THREE.CircleGeometry(0.76, 20), poolVortex, 0, 0.27, 0, false);
      pool.rotation.x = -Math.PI / 2;
      pool.userData.lamp = true;
      g.userData.shaderMats = [poolVortex];
      const ringHub = new THREE.Group();
      ringHub.position.set(0, 1.05, 0);
      const r1 = addMesh(ringHub, new THREE.TorusGeometry(0.62, 0.055, 8, 24),
        matL(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.25 }), 0, 0, 0, false);
      r1.rotation.x = Math.PI * 0.35;
      const r2 = addMesh(ringHub, new THREE.TorusGeometry(0.42, 0.045, 8, 20),
        matL(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 1.35 }), 0, 0, 0, false);
      r2.rotation.y = Math.PI * 0.4;
      r2.rotation.x = -Math.PI * 0.28;
      g.add(ringHub);
      g.userData.beaconSpin = ringHub;
      const core = addMesh(g, new THREE.OctahedronGeometry(0.24),
        matL(0xe0f2fe, { emissive: 0x38bdf8, emissiveIntensity: 1.5 }), 0, 1.08, 0, false);
      core.userData.lamp = true;
      g.userData.floatGem = core;
      break;
    }
    case 'grail_site': {
      // 传说圣杯埋藏点（动态体积圣光柱 + 旋转金环）
      const ring = addMesh(g, new THREE.TorusGeometry(0.7, 0.08, 8, 24), goldMat, 0, 0.18, 0, false);
      ring.rotation.x = Math.PI / 2;
      const gBeamMat = makeGrailBeamMaterial(0xffe484, 0.68);
      const beam = addMesh(g, new THREE.CylinderGeometry(0.26, 0.64, 5.6, 16, 1, true),
        gBeamMat, 0, 2.8, 0, false);
      beam.userData.lamp = true;
      g.userData.shaderMats = [gBeamMat];
      const cup = addMesh(g, new THREE.OctahedronGeometry(0.32),
        matL(0xffe484, { emissive: 0xf59e0b, emissiveIntensity: 1.4 }), 0, 1.2, 0, false);
      g.userData.floatGem = cup;
      break;
    }
    default: {
      addMesh(g, new THREE.OctahedronGeometry(0.4), goldMat, 0, 0.7, 0);
    }
  }

  g.userData.landmarkKind = kind;
  return g;
}
