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

// ---------- 辅助构建函数（PBR Standard 兼具金属屋顶与石材凹凸质感，保持高明度防变黑） ----------
const matL = (color, extra = {}) => new THREE.MeshStandardMaterial({
  color,
  roughness: extra.roughness ?? 0.78,
  metalness: extra.metalness ?? 0.06,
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

  const stoneTex = getStoneTexture(enemy ? '#aba09a' : '#e2dacb', enemy ? '#675e5a' : '#9e9484');
  const stoneBump = getStoneBumpTexture();
  const roofHex = enemy ? '#9c2d2d' : '#2c5ca8';
  const roofTex = getRoofTexture(roofHex);
  const woodTex = getWoodTexture();

  const wallMat = matL(0xffffff, { map: stoneTex, bumpMap: stoneBump, bumpScale: 0.035, roughness: 0.84, metalness: 0.04 });
  const trimMat = matL(enemy ? 0x8a7f78 : 0xebe4d6, { roughness: 0.72, metalness: 0.08 });
  const roofMat = matL(0xffffff, { map: roofTex, roughness: 0.56, metalness: 0.14 });
  const goldMat = matL(0xf5cb52, { roughness: 0.30, metalness: 0.72, emissive: 0x6b4b00, emissiveIntensity: 0.32 });
  const woodMat = matL(0xffffff, { map: woodTex, roughness: 0.82, metalness: 0.04 });
  const darkMat = matL(0x2a2016, { roughness: 0.9, metalness: 0.15 });
  const ironMat = matL(0x4b5260, { roughness: 0.42, metalness: 0.65 });
  const bannerMat = matL(enemy ? 0xc0322b : 0x2b6fe8, { side: THREE.DoubleSide, roughness: 0.68, metalness: 0.05 });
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
 * 构建大地图奇观地标 3D 模型
 * @param {string} kind LANDMARKS key
 */
export function makeLandmarkMesh(kind) {
  const g = new THREE.Group();
  const stoneTex = getStoneTexture('#d8d0c0', '#8f8778');
  const woodTex = getWoodTexture();
  const stoneMat = matL(0xffffff, { map: stoneTex });
  const woodMat = matL(0xffffff, { map: woodTex });
  const goldMat = matL(0xf5c542, { emissive: 0x6b4b00, emissiveIntensity: 0.35 });

  switch (kind) {
    case 'windmill': {
      // 磨坊塔身 + 屋顶 + 旋转风帆
      addMesh(g, new THREE.CylinderGeometry(0.42, 0.62, 1.45, 8), stoneMat, 0, 0.72, 0);
      addMesh(g, new THREE.ConeGeometry(0.56, 0.55, 8), matL(0xb34a2e), 0, 1.68, 0);
      addMesh(g, new THREE.BoxGeometry(0.32, 0.46, 0.1), woodMat, 0, 0.24, 0.56);
      const hub = new THREE.Group();
      hub.position.set(0, 1.32, 0.52);
      const sailMat = matL(0xf5ebd6, { side: THREE.DoubleSide });
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (Math.PI / 2) * i;
        addMesh(arm, new THREE.BoxGeometry(0.06, 0.92, 0.05), woodMat, 0, 0.46, 0);
        addMesh(arm, new THREE.BoxGeometry(0.26, 0.68, 0.02), sailMat, 0.14, 0.52, 0.03);
        hub.add(arm);
      }
      g.add(hub);
      g.userData.spinner = hub;
      break;
    }
    case 'well': {
      // 魔法水井
      addMesh(g, new THREE.CylinderGeometry(0.58, 0.64, 0.52, 12), stoneMat, 0, 0.26, 0);
      const water = addMesh(g, new THREE.CylinderGeometry(0.46, 0.46, 0.08, 12),
        matL(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.9 }), 0, 0.50, 0, false);
      water.userData.lamp = true;
      for (const sx of [-0.46, 0.46]) addMesh(g, new THREE.CylinderGeometry(0.05, 0.05, 0.95, 6), woodMat, sx, 0.85, 0);
      addMesh(g, new THREE.ConeGeometry(0.75, 0.45, 4), matL(0x2d68b8), 0, 1.50, 0).rotation.y = Math.PI / 4;
      const orb = addMesh(g, new THREE.OctahedronGeometry(0.14),
        matL(0x93c5fd, { emissive: 0x38bdf8, emissiveIntensity: 1.2 }), 0, 0.88, 0, false);
      g.userData.floatGem = orb;
      const ripple = addMesh(g, new THREE.RingGeometry(0.16, 0.38, 18),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
        0, 0.56, 0, false);
      ripple.rotation.x = -Math.PI / 2;
      g.userData.waterPulse = ripple;
      break;
    }
    case 'stables': {
      // 驿站马厩
      addMesh(g, new THREE.BoxGeometry(1.35, 0.78, 0.95), woodMat, 0, 0.39, -0.1);
      const r1 = addMesh(g, new THREE.BoxGeometry(1.52, 0.12, 0.65), matL(0x9a3d28), 0, 0.92, -0.35);
      r1.rotation.x = -0.38;
      const r2 = addMesh(g, new THREE.BoxGeometry(1.52, 0.12, 0.65), matL(0x9a3d28), 0, 0.92, 0.15);
      r2.rotation.x = 0.38;
      // 围栏与草垛
      addMesh(g, new THREE.BoxGeometry(1.4, 0.08, 0.08), woodMat, 0, 0.32, 0.75);
      addMesh(g, new THREE.CylinderGeometry(0.22, 0.25, 0.32, 8), matL(0xe5c158), -0.55, 0.16, 0.52);
      addMesh(g, new THREE.BoxGeometry(0.28, 0.28, 0.06), goldMat, 0, 0.85, 0.39);
      break;
    }
    case 'arena': {
      // 皇家角斗场（环柱石圈 + 战旗）
      addMesh(g, new THREE.CylinderGeometry(0.95, 1.02, 0.18, 12), matL(0xc8b282), 0, 0.09, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addMesh(g, new THREE.CylinderGeometry(0.11, 0.13, 0.95, 6), stoneMat, Math.cos(a) * 0.78, 0.56, Math.sin(a) * 0.78);
      }
      addMesh(g, new THREE.TorusGeometry(0.78, 0.10, 6, 16), stoneMat, 0, 1.06, 0).rotation.x = Math.PI / 2;
      const sword = addMesh(g, new THREE.ConeGeometry(0.14, 0.95, 4), goldMat, 0, 0.65, 0);
      g.userData.floatGem = sword;
      break;
    }
    case 'tower': {
      // 瞭望高塔（带旋转灯塔金光锥）
      addMesh(g, new THREE.CylinderGeometry(0.36, 0.52, 2.25, 8), stoneMat, 0, 1.12, 0);
      addMesh(g, new THREE.CylinderGeometry(0.52, 0.44, 0.22, 8), stoneMat, 0, 2.28, 0);
      addMesh(g, new THREE.ConeGeometry(0.55, 0.55, 8), matL(0x2f65bd), 0, 2.9, 0);
      const beacon = addMesh(g, new THREE.SphereGeometry(0.18, 8, 6),
        new THREE.MeshBasicMaterial({ color: 0xffe47a }), 0, 2.55, 0, false);
      beacon.userData.lamp = true;
      const beamPivot = new THREE.Group();
      beamPivot.position.set(0, 2.55, 0);
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.55, 3.2, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffe88c, transparent: true, opacity: 0.22,
          side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
        })
      );
      cone.rotation.z = Math.PI / 2;
      cone.position.x = 1.6;
      cone.userData.lamp = true;
      beamPivot.add(cone);
      g.add(beamPivot);
      g.userData.beaconSpin = beamPivot;
      break;
    }
    case 'shrine': {
      // 秘法圣殿（大理石神柱 + 悬浮奥术水晶）
      addMesh(g, new THREE.CylinderGeometry(0.82, 0.92, 0.22, 8), stoneMat, 0, 0.11, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(g, new THREE.CylinderGeometry(0.09, 0.11, 1.2, 8), matL(0xece6d8), Math.cos(a) * 0.62, 0.8, Math.sin(a) * 0.62);
      }
      addMesh(g, new THREE.CylinderGeometry(0.72, 0.72, 0.14, 8), matL(0xece6d8), 0, 1.44, 0);
      const gem = addMesh(g, new THREE.OctahedronGeometry(0.28),
        matL(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 1.15 }), 0, 0.95, 0, false);
      gem.userData.lamp = true;
      g.userData.floatGem = gem;
      break;
    }
    case 'witch_hut': {
      // 隐士木屋
      addMesh(g, new THREE.BoxGeometry(0.95, 0.82, 0.95), woodMat, 0, 0.55, 0);
      const roof = addMesh(g, new THREE.ConeGeometry(0.88, 0.92, 6), matL(0x4c2b6b), 0, 1.4, 0);
      roof.rotation.z = 0.12;
      const win = addMesh(g, new THREE.BoxGeometry(0.24, 0.26, 0.08),
        matL(0xc4b5fd, { emissive: 0x9333ea, emissiveIntensity: 1.0 }), 0, 0.62, 0.48, false);
      win.userData.lamp = true;
      break;
    }
    case 'obelisk': {
      // 远古方尖碑
      addMesh(g, new THREE.BoxGeometry(0.95, 0.28, 0.95), stoneMat, 0, 0.14, 0);
      addMesh(g, new THREE.CylinderGeometry(0.22, 0.38, 1.85, 4), matL(0x3a4152), 0, 1.18, 0).rotation.y = Math.PI / 4;
      addMesh(g, new THREE.ConeGeometry(0.22, 0.36, 4), goldMat, 0, 2.28, 0).rotation.y = Math.PI / 4;
      const rune = addMesh(g, new THREE.BoxGeometry(0.12, 0.95, 0.35),
        matL(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.1 }), 0, 1.18, 0, false);
      rune.userData.lamp = true;
      const obRing = addMesh(g, new THREE.TorusGeometry(0.38, 0.04, 6, 18), goldMat, 0, 2.15, 0, false);
      obRing.rotation.x = Math.PI / 2.3;
      g.userData.beaconSpin = obRing;
      const spireMat = makeGrailBeamMaterial(0xfde047, 0.36);
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.32, 3.6, 12, 1, true),
        spireMat
      );
      spire.position.y = 3.8;
      g.add(spire);
      g.userData.unvisitedBeam = spire;
      g.userData.shaderMats = [spireMat];
      break;
    }
    case 'dwelling_griffin': {
      // 狮鹫悬崖巢穴
      addMesh(g, new THREE.DodecahedronGeometry(0.75), stoneMat, 0, 0.55, 0);
      addMesh(g, new THREE.DodecahedronGeometry(0.55), stoneMat, 0.35, 0.95, -0.15);
      addMesh(g, new THREE.TorusGeometry(0.45, 0.12, 6, 12), matL(0x9a7538), 0.15, 1.38, -0.05).rotation.x = Math.PI / 2;
      const crest = addMesh(g, new THREE.OctahedronGeometry(0.20), goldMat, 0.15, 1.72, -0.05, false);
      g.userData.floatGem = crest;
      break;
    }
    case 'dwelling_archer': {
      // 林间箭塔
      for (const [x, z] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
        addMesh(g, new THREE.CylinderGeometry(0.06, 0.08, 1.25, 6), woodMat, x, 0.62, z);
      }
      addMesh(g, new THREE.BoxGeometry(1.05, 0.42, 1.05), woodMat, 0, 1.32, 0);
      addMesh(g, new THREE.ConeGeometry(0.85, 0.58, 4), matL(0x2f7a41), 0, 1.82, 0).rotation.y = Math.PI / 4;
      // 箭靶
      addMesh(g, new THREE.CylinderGeometry(0.24, 0.24, 0.08, 12), matL(0xef4444), 0.72, 0.45, 0.45).rotation.z = Math.PI / 2;
      break;
    }
    case 'dwelling_swordsman': {
      // 骑士修道院
      addMesh(g, new THREE.BoxGeometry(1.25, 0.92, 1.05), stoneMat, 0, 0.46, 0);
      addMesh(g, new THREE.ConeGeometry(0.92, 0.72, 4), matL(0x2f65bd), 0, 1.28, 0).rotation.y = Math.PI / 4;
      addMesh(g, new THREE.BoxGeometry(0.08, 0.42, 0.08), goldMat, 0, 1.82, 0, false);
      addMesh(g, new THREE.BoxGeometry(0.28, 0.08, 0.08), goldMat, 0, 1.88, 0, false);
      break;
    }
    case 'mercenary_camp': {
      // 暗影佣兵营地（尖木栅栏 + 绯红战帐 + 营地火堆）
      addMesh(g, new THREE.ConeGeometry(0.78, 1.05, 5), matL(0x8c2d2d), -0.15, 0.52, -0.1);
      addMesh(g, new THREE.ConeGeometry(0.48, 0.72, 5), matL(0x9a5b2c), 0.48, 0.36, 0.25);
      for (const [px, pz] of [[-0.75, 0.55], [-0.45, 0.72], [0.72, -0.45], [0.55, -0.72]]) {
        addMesh(g, new THREE.ConeGeometry(0.08, 0.72, 5), woodMat, px, 0.36, pz);
      }
      const fire = addMesh(g, new THREE.OctahedronGeometry(0.16),
        matL(0xff8c2b, { emissive: 0xff5a18, emissiveIntensity: 1.2 }), 0.12, 0.20, 0.55, false);
      fire.userData.lamp = true;
      g.userData.campFire = fire;
      break;
    }
    case 'portal_a':
    case 'portal_b': {
      // 经典 H3 双向星界传送门（双石拱柱 + 动态旋转星界涡流 GLSL 着色器）
      const col = kind === 'portal_a' ? 0x38bdf8 : 0xc084fc;
      const colB = kind === 'portal_a' ? 0x818cf8 : 0xf472b6;
      addMesh(g, new THREE.CylinderGeometry(0.76, 0.86, 0.2, 8), stoneMat, 0, 0.1, 0);
      addMesh(g, new THREE.BoxGeometry(0.24, 1.85, 0.28), stoneMat, -0.58, 1.05, 0);
      addMesh(g, new THREE.BoxGeometry(0.24, 1.85, 0.28), stoneMat, 0.58, 1.05, 0);
      addMesh(g, new THREE.BoxGeometry(1.52, 0.26, 0.34), stoneMat, 0, 2.02, 0);
      const vortex = addMesh(g, new THREE.TorusGeometry(0.46, 0.08, 8, 20),
        matL(col, { emissive: col, emissiveIntensity: 1.25 }), 0, 1.08, 0, false);
      vortex.userData.lamp = true;
      g.userData.spinner = vortex;
      const vMat = makePortalVortexMaterial(col, colB);
      const core = addMesh(g, new THREE.CircleGeometry(0.44, 20), vMat, 0, 1.08, 0, false);
      core.userData.lamp = true;
      g.userData.shaderMats = [vMat];
      break;
    }
    case 'vault': {
      // 远古失落宝库（阶梯金字塔地宫 + 璀璨金顶封印）
      addMesh(g, new THREE.BoxGeometry(1.65, 0.38, 1.65), matL(0x4b4640), 0, 0.19, 0);
      addMesh(g, new THREE.BoxGeometry(1.25, 0.38, 1.25), stoneMat, 0, 0.57, 0);
      addMesh(g, new THREE.BoxGeometry(0.84, 0.38, 0.84), stoneMat, 0, 0.95, 0);
      addMesh(g, new THREE.ConeGeometry(0.55, 0.62, 4), goldMat, 0, 1.45, 0).rotation.y = Math.PI / 4;
      const gate = addMesh(g, new THREE.BoxGeometry(0.42, 0.52, 0.12),
        matL(0xf59e0b, { emissive: 0xd97706, emissiveIntensity: 1.1 }), 0, 0.44, 0.82, false);
      gate.userData.lamp = true;
      const relicOrb = addMesh(g, new THREE.OctahedronGeometry(0.24),
        matL(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.3 }), 0, 2.12, 0, false);
      relicOrb.userData.lamp = true;
      g.userData.floatGem = relicOrb;
      break;
    }
    case 'university': {
      // 帝国魔法学院（经典 H3 白色大理石八角圆厅 + 皇家蓝金穹顶 + 穹顶旋转星象浑天仪）
      const marbleMat = matL(0xe5e0d4);
      const domeMat = matL(0x2558a8);
      addMesh(g, new THREE.CylinderGeometry(0.95, 1.05, 0.22, 8), stoneMat, 0, 0.11, 0);
      addMesh(g, new THREE.CylinderGeometry(0.76, 0.80, 1.02, 8), marbleMat, 0, 0.72, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addMesh(g, new THREE.CylinderGeometry(0.075, 0.085, 1.02, 6), marbleMat, Math.cos(a) * 0.84, 0.72, Math.sin(a) * 0.84);
      }
      addMesh(g, new THREE.SphereGeometry(0.74, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat, 0, 1.20, 0);
      const win = addMesh(g, new THREE.BoxGeometry(0.32, 0.42, 0.12),
        matL(0xffe082, { emissive: 0xf59e0b, emissiveIntensity: 1.0 }), 0, 0.62, 0.78, false);
      win.userData.lamp = true;
      const astro = new THREE.Group();
      astro.position.set(0, 2.22, 0);
      addMesh(astro, new THREE.TorusGeometry(0.32, 0.04, 8, 20), goldMat, 0, 0, 0, false);
      const innerRing = addMesh(astro, new THREE.TorusGeometry(0.22, 0.032, 6, 16),
        matL(0x60a5fa, { emissive: 0x3b82f6, emissiveIntensity: 1.2 }), 0, 0, 0, false);
      innerRing.rotation.x = Math.PI / 2;
      innerRing.userData.lamp = true;
      g.add(astro);
      g.userData.spinner = astro;
      break;
    }
    case 'dragon_utopia': {
      // 经典 H3 上古龙之圣殿（黑曜阶梯宝台 + 鎏金龙角拱殿 + 双焰火盆 + 悬浮红金龙心晶石）
      const obsMat = matL(0x2a242c);
      const lavaGlow = matL(0xff6b2b, { emissive: 0xea580c, emissiveIntensity: 1.25 });
      addMesh(g, new THREE.CylinderGeometry(1.08, 1.22, 0.24, 6), obsMat, 0, 0.12, 0);
      addMesh(g, new THREE.CylinderGeometry(0.84, 0.94, 0.24, 6), obsMat, 0, 0.36, 0);
      // 四角鎏金龙柱与双火盆
      for (const [px, pz] of [[-0.62, -0.52], [0.62, -0.52], [-0.62, 0.52], [0.62, 0.52]]) {
        addMesh(g, new THREE.CylinderGeometry(0.09, 0.11, 1.35, 6), obsMat, px, 1.05, pz);
        addMesh(g, new THREE.ConeGeometry(0.14, 0.36, 5), goldMat, px, 1.88, pz);
      }
      // 鎏金穹顶冠冕
      addMesh(g, new THREE.ConeGeometry(0.74, 0.72, 6), goldMat, 0, 1.86, 0);
      // 前方双赤焰火盆
      for (const bx of [-0.52, 0.52]) {
        const fl = addMesh(g, new THREE.OctahedronGeometry(0.14), lavaGlow, bx, 0.66, 0.84, false);
        fl.userData.lamp = true;
      }
      // 悬浮龙心晶石
      const heart = addMesh(g, new THREE.OctahedronGeometry(0.28),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.45 }), 0, 2.55, 0, false);
      heart.userData.lamp = true;
      g.userData.floatGem = heart;
      break;
    }
    case 'seer_hut': {
      // 经典 H3 先知任务神龛（青苔圆坛 + 翠金穹顶亭 + 旋转预言星环 + 悬浮翠金先知宝珠）
      addMesh(g, new THREE.CylinderGeometry(0.88, 0.98, 0.22, 8), stoneMat, 0, 0.11, 0);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(g, new THREE.CylinderGeometry(0.08, 0.10, 1.15, 6), woodMat, Math.cos(a) * 0.62, 0.78, Math.sin(a) * 0.62);
      }
      addMesh(g, new THREE.ConeGeometry(0.95, 0.72, 8), matL(0x286b4e), 0, 1.68, 0);
      const orb = addMesh(g, new THREE.OctahedronGeometry(0.24),
        matL(0x6ee7b7, { emissive: 0x10b981, emissiveIntensity: 1.3 }), 0, 0.96, 0, false);
      orb.userData.lamp = true;
      g.userData.floatGem = orb;
      const ring = addMesh(g, new THREE.TorusGeometry(0.42, 0.045, 6, 20), goldMat, 0, 2.22, 0, false);
      ring.rotation.x = Math.PI / 2.6;
      g.userData.beaconSpin = ring;
      const beamMat = makeGrailBeamMaterial(0x34d399, 0.34);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.30, 3.2, 12, 1, true),
        beamMat
      );
      beam.position.y = 3.5;
      g.add(beam);
      g.userData.unvisitedBeam = beam;
      g.userData.shaderMats = [beamMat];
      break;
    }
    case 'library': {
      // 经典 H3 启蒙图书馆（白玉大理石阶台 + 六柱古典穹顶 + 悬浮蓝金典籍星仪）
      const marbleMat = matL(0xe5e0d4);
      const domeMat = matL(0x2d5ca8);
      addMesh(g, new THREE.CylinderGeometry(1.02, 1.12, 0.20, 12), marbleMat, 0, 0.10, 0);
      addMesh(g, new THREE.CylinderGeometry(0.88, 0.96, 0.16, 12), marbleMat, 0, 0.26, 0);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addMesh(g, new THREE.CylinderGeometry(0.08, 0.095, 1.18, 8), marbleMat, Math.cos(a) * 0.68, 0.92, Math.sin(a) * 0.68);
      }
      // 柱顶环檐与蓝金半球穹顶
      addMesh(g, new THREE.CylinderGeometry(0.84, 0.84, 0.14, 12), goldMat, 0, 1.54, 0);
      addMesh(g, new THREE.SphereGeometry(0.76, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), domeMat, 0, 1.60, 0);
      // 穹顶金色尖塔与星仪环
      addMesh(g, new THREE.ConeGeometry(0.14, 0.45, 8), goldMat, 0, 2.52, 0);
      const tome = addMesh(g, new THREE.OctahedronGeometry(0.24),
        matL(0x93c5fd, { emissive: 0x3b82f6, emissiveIntensity: 1.45 }), 0, 0.96, 0, false);
      tome.userData.lamp = true;
      g.userData.floatGem = tome;
      const astrolabe = addMesh(g, new THREE.TorusGeometry(0.36, 0.038, 6, 20), goldMat, 0, 2.78, 0, false);
      astrolabe.rotation.x = Math.PI / 3;
      g.userData.beaconSpin = astrolabe;
      const beamMat = makeGrailBeamMaterial(0x60a5fa, 0.32);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.10, 0.30, 3.0, 12, 1, true),
        beamMat
      );
      beam.position.y = 3.6;
      g.add(beam);
      g.userData.unvisitedBeam = beam;
      g.userData.shaderMats = [beamMat];
      break;
    }
    case 'rally_flag': {
      // 经典 H3 战旗集会坛（雕纹石阶 + 金枪战旗杆 + 飘扬绯金皇家誓师旗 + 四角火盆）
      addMesh(g, new THREE.CylinderGeometry(0.84, 0.96, 0.24, 8), stoneMat, 0, 0.12, 0);
      addMesh(g, new THREE.CylinderGeometry(0.45, 0.54, 0.26, 8), matL(0xc8a951), 0, 0.36, 0);
      addMesh(g, new THREE.CylinderGeometry(0.055, 0.07, 2.35, 8), goldMat, 0, 1.55, 0);
      const finial = addMesh(g, new THREE.OctahedronGeometry(0.18),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.25 }), 0, 2.82, 0, false);
      finial.userData.lamp = true;
      g.userData.floatGem = finial;
      const flagMesh = addMesh(g, new THREE.PlaneGeometry(1.12, 0.68),
        matL(0xdc2626, { emissive: 0x991b1b, emissiveIntensity: 0.35, side: THREE.DoubleSide }), 0.56, 2.26, 0, false);
      g.userData.spinner = null;
      g.userData.beaconSpin = flagMesh;
      const trim = addMesh(g, new THREE.BoxGeometry(1.12, 0.08, 0.02), goldMat, 0.56, 2.60, 0, false);
      flagMesh.add(trim);
      trim.position.set(0, 0.32, 0);
      break;
    }
    case 'lighthouse': {
      // 经典 H3 海岸奇观【星辰灯塔】（礁石基座 + 红白环纹八角灯塔 + 铸铁观景廊 + 双束旋转金光探照灯！）
      addMesh(g, new THREE.CylinderGeometry(0.95, 1.12, 0.35, 8), stoneMat, 0, 0.18, 0);
      const ivoryMat = matL(0xf5f0e1);
      const redBandMat = matL(0xb91c1c);
      addMesh(g, new THREE.CylinderGeometry(0.62, 0.74, 0.85, 8), ivoryMat, 0, 0.76, 0);
      addMesh(g, new THREE.CylinderGeometry(0.54, 0.62, 0.65, 8), redBandMat, 0, 1.50, 0);
      addMesh(g, new THREE.CylinderGeometry(0.46, 0.54, 0.68, 8), ivoryMat, 0, 2.16, 0);
      addMesh(g, new THREE.CylinderGeometry(0.66, 0.58, 0.14, 8), matL(0x334155), 0, 2.55, 0);
      const lantern = addMesh(g, new THREE.CylinderGeometry(0.36, 0.36, 0.52, 8),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.4 }), 0, 2.86, 0, false);
      lantern.userData.lamp = true;
      addMesh(g, new THREE.ConeGeometry(0.54, 0.58, 8), redBandMat, 0, 3.40, 0);
      addMesh(g, new THREE.OctahedronGeometry(0.14), goldMat, 0, 3.76, 0, false);
      const beamHub = new THREE.Group();
      beamHub.position.set(0, 2.86, 0);
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false });
      for (const dir of [-1, 1]) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 8, 1, true), beamMat);
        cone.rotation.z = dir * Math.PI / 2;
        cone.position.x = dir * 1.3;
        beamHub.add(cone);
      }
      g.add(beamHub);
      g.userData.beaconSpin = beamHub;
      // 灯塔脚下的迷你木质栈桥与系泊小帆船，丰富海港生活细节
      const pierMat = matL(0x7c5330);
      addMesh(g, new THREE.BoxGeometry(0.92, 0.08, 0.36), pierMat, 1.08, 0.14, 0.15);
      addMesh(g, new THREE.CylinderGeometry(0.04, 0.04, 0.36, 6), pierMat, 1.48, 0.16, 0.0);
      addMesh(g, new THREE.CylinderGeometry(0.04, 0.04, 0.36, 6), pierMat, 1.48, 0.16, 0.30);
      break;
    }
    case 'mana_vortex': {
      // 经典 H3 星界魔力漩涡（黑曜石符文池 + 双层同心紫青晶环 + 悬浮跃动魔力结晶核）
      addMesh(g, new THREE.CylinderGeometry(0.92, 1.04, 0.24, 8), matL(0x2e2942), 0, 0.12, 0);
      const poolVortex = makePortalVortexMaterial(0x7c3aed, 0x38bdf8);
      const pool = addMesh(g, new THREE.CircleGeometry(0.76, 20), poolVortex, 0, 0.27, 0, false);
      pool.rotation.x = -Math.PI / 2;
      pool.userData.lamp = true;
      g.userData.shaderMats = [poolVortex];
      const ringHub = new THREE.Group();
      ringHub.position.set(0, 1.05, 0);
      const r1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.62, 0.055, 8, 24),
        matL(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.25 })
      );
      r1.rotation.x = Math.PI * 0.35;
      const r2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.42, 0.045, 8, 20),
        matL(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 1.35 })
      );
      r2.rotation.y = Math.PI * 0.4;
      r2.rotation.x = -Math.PI * 0.28;
      ringHub.add(r1, r2);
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
