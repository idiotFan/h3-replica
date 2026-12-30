// ================= 低多边形模型工厂（原语拼装 · 升级版） =================
import * as THREE from 'three';
import { UPGRADE_BASE } from './config.js';

const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const P = (c, o = {}) => new THREE.MeshStandardMaterial({
  color: c,
  roughness: o.roughness ?? 0.65,
  metalness: o.metalness ?? 0.12,
  envMapIntensity: o.envMapIntensity ?? 0.65,
  ...o,
});

// Wave 76/80：零 GC 0帧延迟实时 body.cb-mode 色盲模式 3D 阵营材质同步器（支持静态全子网格 + 战斗场景动态挂载旗帜/飘幡，标准蓝/红 <-> Okabe-Ito #56B4E9/#D55E00）
const _isCbModeNow = () => typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
function _attachCbSync(hostMesh, rootGroup, entries, onSync = null) {
  let lastCb = null;
  let lastChildCount = -1;
  const syncCbColor = () => {
    const cb = _isCbModeNow();
    const curCount = rootGroup ? rootGroup.children.length : 0;
    if (cb === lastCb && (!onSync || curCount === lastChildCount)) return;
    lastCb = cb;
    lastChildCount = curCount;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const mat = e.mat;
      if (!mat) continue;
      if (mat.color && e.stdCol !== undefined) mat.color.setHex(cb ? e.cbCol : e.stdCol);
      if (mat.emissive && e.stdEm !== undefined) {
        const emHex = cb ? e.cbEm : e.stdEm;
        mat.emissive.setHex(emHex);
        if (mat.userData) mat.userData._origEmissiveHex = emHex;
      }
    }
    if (onSync) onSync(cb, syncCbColor);
  };
  syncCbColor();
  if (hostMesh) hostMesh.onBeforeRender = syncCbColor;
  if (rootGroup) {
    const matSet = new Set();
    for (let i = 0; i < entries.length; i++) if (entries[i]?.mat) matSet.add(entries[i].mat);
    rootGroup.traverse((o) => {
      if (!o.isMesh || o === hostMesh || !o.material) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      for (let j = 0; j < ms.length; j++) {
        if (matSet.has(ms[j])) {
          if (!o.onBeforeRender || o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) {
            o.onBeforeRender = syncCbColor;
          }
          break;
        }
      }
    });
    if (onSync) {
      const origAdd = rootGroup.add.bind(rootGroup);
      rootGroup.add = function (...objs) {
        const res = origAdd(...objs);
        syncCbColor();
        return res;
      };
    }
    if (rootGroup.userData) rootGroup.userData.syncCbColor = syncCbColor;
  }
  return syncCbColor;
}
function _makeDynamicBannerSync(rootGroup, baseChildCount) {
  const dynEntries = [];
  const seenMats = new Set();
  const hookedMeshes = new WeakSet();
  return (cb, syncFn) => {
    const kids = rootGroup.children;
    for (let i = baseChildCount; i < kids.length; i++) {
      const ch = kids[i];
      if (!ch) continue;
      // 严禁触碰挂载在统帅高台上的英雄单位及其阵营底座（由 factory.js 自行同步）
      if (ch.userData?.type || ch.userData?.rig || ch.userData?.wrapper || ch.userData?.ring || ch.name === 'FactionRing') continue;
      ch.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        let matched = false;
        for (let mi = 0; mi < mats.length; mi++) {
          const m = mats[mi];
          if (!m || !m.color) continue;
          if (!m.userData) m.userData = {};
          const origHex = m.userData._cbStdHex !== undefined ? m.userData._cbStdHex : m.color.getHex();
          const r = (origHex >> 16) & 255, gr = (origHex >> 8) & 255, b = origHex & 255;
          const isRed = r >= 130 && r > gr * 1.45 && r > b * 1.45;
          const isBlue = b >= 140 && b > r * 1.45 && b > gr * 1.12;
          if (!isRed && !isBlue) continue;
          matched = true;
          if (!seenMats.has(m)) {
            m.userData._cbStdHex = origHex;
            const origEm = m.emissive ? (m.userData._cbStdEm !== undefined ? m.userData._cbStdEm : m.emissive.getHex()) : undefined;
            const origEmInt = m.emissive ? (m.userData._cbStdEmInt !== undefined ? m.userData._cbStdEmInt : (m.emissiveIntensity ?? 1)) : undefined;
            if (origEm !== undefined) {
              m.userData._cbStdEm = origEm;
              m.userData._cbStdEmInt = origEmInt;
            }
            seenMats.add(m);
            dynEntries.push({
              mat: m,
              stdCol: origHex,
              cbCol: isRed ? 0xd55e00 : 0x56b4e9,
              stdEm: origEm,
              stdEmInt: origEmInt,
              cbEm: isRed ? 0x5c2400 : 0x185078,
              cbEmInt: origEm !== undefined ? Math.max(origEmInt || 0, 0.55) : undefined,
            });
          }
        }
        if (matched && syncFn && !hookedMeshes.has(o)) {
          hookedMeshes.add(o);
          o.onBeforeRender = syncFn;
        }
      });
    }
    for (let i = 0; i < dynEntries.length; i++) {
      const e = dynEntries[i];
      e.mat.color.setHex(cb ? e.cbCol : e.stdCol);
      if (e.mat.emissive && e.stdEm !== undefined) {
        const emHex = cb ? e.cbEm : e.stdEm;
        e.mat.emissive.setHex(emHex);
        if (e.mat.userData) e.mat.userData._origEmissiveHex = emHex;
        if (e.stdEmInt !== undefined) {
          const emInt = cb ? e.cbEmInt : e.stdEmInt;
          e.mat.emissiveIntensity = emInt;
          if (e.mat.userData) e.mat.userData._origEmissiveIntensity = emInt;
        }
      }
    }
  };
}

// 几何体缓存（同规格共享，标记 shared 避免被 dispose，保障 8 连战 GPU 零增长）
const GEO_CACHE = new Map();
function cachedGeo(key, make) {
  if (!GEO_CACHE.has(key)) {
    const g = make();
    g.userData.shared = true;
    GEO_CACHE.set(key, g);
  }
  return GEO_CACHE.get(key);
}
const boxGeo = (w, h, d) => cachedGeo(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const cylGeo = (rt, rb, h, s) => cachedGeo(`c${rt},${rb},${h},${s}`, () => new THREE.CylinderGeometry(rt, rb, h, s));
const coneGeo = (r, h, s) => cachedGeo(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s));
const sphGeo = r => cachedGeo(`s${r}`, () => new THREE.SphereGeometry(r, 10, 8));
const octGeo = (r, d = 0) => cachedGeo(`o${r},${d}`, () => new THREE.OctahedronGeometry(r, d));
const dodecGeo = (r, d = 0) => cachedGeo(`d${r},${d}`, () => new THREE.DodecahedronGeometry(r, d));
const torusGeo = (r, t, rs = 8, ts = 24, arc = Math.PI * 2) =>
  cachedGeo(`t${r},${t},${rs},${ts},${arc.toFixed(3)}`, () => new THREE.TorusGeometry(r, t, rs, ts, arc));
const planeGeo = (w, h) => cachedGeo(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h));

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = false;
  return m;
}
function pbrPart(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = shadow;
  m.receiveShadow = false;
  return m;
}
const box = (w, h, d, c, x, y, z, o) => mesh(boxGeo(w, h, d), M(c, o), x, y, z);
const cyl = (rt, rb, h, c, x, y, z, seg = 8, o) => mesh(cylGeo(rt, rb, h, seg), M(c, o), x, y, z);
const cone = (r, h, c, x, y, z, seg = 8, o) => mesh(coneGeo(r, h, seg), M(c, o), x, y, z);
const sph = (r, c, x, y, z, o) => mesh(sphGeo(r), M(c, o), x, y, z);

const SKIN = 0xe8c39e;
const TEAM = [0x2c5fa8, 0x8a2a2a]; // 队伍色布料（蓝/红）

// ---------- 马（英雄/骑士共用 · 商业级 PBR 战马躯干，四向视角零压黑） ----------
function makeHorsebody(coat, dark) {
  const g = new THREE.Group();
  const coatMat = P(coat, { roughness: 0.60, metalness: 0.04, emissive: 0x3a2818, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
  const darkMat = P(dark, { roughness: 0.66, metalness: 0.06, emissive: 0x402c1c, emissiveIntensity: 0.46, envMapIntensity: 0.40 });
  const body = pbrPart(sphGeo(0.32), coatMat, 0, 0.56, 0);
  body.scale.set(1, 0.85, 1.6);
  g.add(body);
  const chest = pbrPart(sphGeo(0.24), coatMat, 0, 0.58, 0.42);
  chest.scale.set(0.9, 0.95, 1);
  g.add(chest);
  const neck = pbrPart(cylGeo(0.09, 0.14, 0.45, 8), coatMat, 0, 0.82, 0.5, 0.55, 0, 0);
  g.add(neck);
  const head = pbrPart(boxGeo(0.15, 0.17, 0.34), coatMat, 0, 1.0, 0.62, 0.35, 0, 0);
  g.add(head);
  g.add(pbrPart(coneGeo(0.04, 0.1, 8), darkMat, -0.06, 1.12, 0.52));
  g.add(pbrPart(coneGeo(0.04, 0.1, 8), darkMat, 0.06, 1.12, 0.52));
  // 鬃毛
  g.add(pbrPart(boxGeo(0.06, 0.3, 0.22), darkMat, 0, 0.95, 0.38));
  // 尾巴
  const tail = pbrPart(coneGeo(0.07, 0.45, 8), darkMat, 0, 0.55, -0.55, -2.2, 0, 0);
  g.add(tail);
  // 腿（用于行走摆动动画）
  const legs = [];
  [[-0.16, 0.32], [0.16, 0.32], [-0.16, -0.32], [0.16, -0.32]].forEach(([x, z]) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.42, z);
    leg.add(pbrPart(cylGeo(0.055, 0.04, 0.42, 8), coatMat, 0, -0.21, 0));
    leg.add(pbrPart(sphGeo(0.05), darkMat, 0, -0.42, 0));
    g.add(leg);
    legs.push(leg);
  });
  return { group: g, legs, head };
}

// ---------- 战场/野怪单位 ----------
let _primRingPhaseSeq = 0;
export function makeUnit(type, side) {
  const upgraded = !!UPGRADE_BASE[type] || type === 'sword2' || type === 'knight2';
  const baseType = UPGRADE_BASE[type]
    || (type === 'sword2' ? 'swordsman'
      : (type === 'cavalier' || type === 'knight2') ? 'champion'
      : type === 'wraith' ? 'ghost' : type);
  const g = new THREE.Group();
  const anim = {};
  const isCbNow = () => typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
  const stdHex = side === 0 ? 0x3b82f6 : 0xef4444;
  const cbHex = side === 0 ? 0x56b4e9 : 0xd55e00;
  let lastCb = isCbNow();
  const ringC = lastCb ? cbHex : stdHex;
  const ring = mesh(torusGeo(0.42, 0.05, 8, 24), M(ringC, {
    emissive: ringC,
    emissiveIntensity: side === 0 ? 0.62 : 0.68,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }), 0, 0.040, 0);
  ring.name = 'FactionRing';
  ring.rotation.x = -Math.PI / 2;
  ring.scale.set(1, 1, 0.72);
  ring.castShadow = false;
  const syncCbColor = () => {
    const cb = isCbNow();
    if (cb !== lastCb) {
      lastCb = cb;
      const hex = cb ? cbHex : stdHex;
      ring.material.color.setHex(hex);
      ring.material.emissive.setHex(hex);
    }
  };
  ring.userData.syncCbColor = syncCbColor;
  const _ringBaseEm = side === 0 ? 0.66 : 0.72;
  const _ringSpd = side === 1 ? 3.2 : 1.6;
  const _ringAmp = 0.12;
  const _ringSeq = ++_primRingPhaseSeq;
  const _ringPhase = ((((_ringSeq * 0.61803398875 + (Math.random() - 0.5) * 0.06) % 1) + 1) % 1) * Math.PI * 2;
  ring.onBeforeRender = () => {
    syncCbColor();
    const rawNow = performance.now();
    const nowSec = Number.isFinite(rawNow) ? rawNow * 0.001 : 0;
    const ang = (((nowSec * _ringSpd) % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
    ring.material.emissiveIntensity = _ringBaseEm * (1 + _ringAmp * Math.sin(ang + _ringPhase));
  };
  // Wave 89/90：深锻石青对比外压边，兼顾高亮雪地/沙地对比与同兵种阵营识别
  const ringBezel = mesh(torusGeo(0.478, 0.015, 6, 24), M(0x46556c, {
    emissive: 0x283448, emissiveIntensity: 0.65,
  }), 0, 0, -0.004);
  ringBezel.castShadow = false;
  ring.add(ringBezel);
  if (upgraded) {
    const goldRim = mesh(torusGeo(0.49, 0.022, 6, 24), new THREE.MeshBasicMaterial({
      color: 0xfde047, transparent: true, opacity: 0.90, depthWrite: false,
    }), 0, 0, 0.008);
    goldRim.castShadow = false;
    ring.add(goldRim);
  }
  g.add(ring);
  g.userData.ring = ring;
  const teamC = TEAM[side];

  // 人形单位通用件：队伍色披风（PBR 微暗部抬升，背光面零压黑，Wave 88 全面接入实时 cb-mode Okabe-Ito 同步）
  const capePbrMat = P(side === 0 ? 0x2f69c4 : 0xa83436, {
    side: THREE.DoubleSide, roughness: 0.60, metalness: 0.08,
    emissive: side === 0 ? 0x1a3260 : 0x521a20, emissiveIntensity: 0.40, envMapIntensity: 0.42,
  });
  const unitCbEntries = [
    { mat: capePbrMat, stdCol: side === 0 ? 0x2f69c4 : 0xa83436, cbCol: side === 0 ? 0x56b4e9 : 0xd55e00, stdEm: side === 0 ? 0x1a3260 : 0x521a20, cbEm: side === 0 ? 0x1a5078 : 0x622600 },
  ];
  const regCbTeam = (mat, stdCol, stdEm, cbCol = (side === 0 ? 0x56b4e9 : 0xd55e00), cbEm = (side === 0 ? 0x1a5078 : 0x622600)) => {
    unitCbEntries.push({ mat, stdCol, cbCol, stdEm, cbEm });
    return mat;
  };
  const addCape = (y = 0.62, w = 0.3, h = 0.42) => {
    const cape = pbrPart(planeGeo(w, h), capePbrMat, 0, y, -0.17, 0.22, 0, 0);
    g.add(cape);
    anim.cape = cape;
  };

  switch (baseType) {
    case 'pikeman': {
      // 收藏级枪兵 / 精锐枪兵雕塑：凹槽斧刃长戟 + 精钢起脊盔檐 + 铆钉胸甲腰带（精锐配鎏金戟穗与皇室肩饰，100% cachedGeo）
      const steelMat  = P(upgraded ? 0xd6e1ef : 0xb8c8dc, { roughness: 0.32, metalness: 0.62, emissive: 0x28384e, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
      const steelHi   = P(upgraded ? 0xecf4ff : 0xd6e2f2, { roughness: 0.22, metalness: 0.68, emissive: 0x2e4058, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
      const goldMat   = P(upgraded ? 0xffe26c : 0xe4b842, {
        roughness: 0.26, metalness: 0.70, envMapIntensity: 0.46,
        emissive: upgraded ? 0x563808 : 0x462e08, emissiveIntensity: upgraded ? 0.34 : 0.30,
      });
      const teamMat   = regCbTeam(P(side === 0 ? 0x316cc8 : 0xb03838, { roughness: 0.56, metalness: 0.08, emissive: side === 0 ? 0x1c3464 : 0x541a20, emissiveIntensity: 0.40, envMapIntensity: 0.42 }), side === 0 ? 0x316cc8 : 0xb03838, side === 0 ? 0x1c3464 : 0x541a20);
      const woodMat   = P(0x9a7344, { roughness: 0.70, metalness: 0.05, emissive: 0x3c2814, emissiveIntensity: 0.38, envMapIntensity: 0.38 });
      const leatherM  = P(0x845a36, { roughness: 0.72, metalness: 0.06, emissive: 0x402816, emissiveIntensity: 0.42, envMapIntensity: 0.38 });
      const skinMat   = P(SKIN, { roughness: 0.68, metalness: 0.04, emissive: 0x362820, emissiveIntensity: 0.28, envMapIntensity: 0.38 });

      // 1) 落地铁靴与护胫
      for (const s of [-1, 1]) {
        g.add(pbrPart(cylGeo(0.060, 0.054, 0.28, 8), steelMat, 0.085 * s, 0.18, 0));
        g.add(pbrPart(boxGeo(0.095, 0.07, 0.15), leatherM, 0.085 * s, 0.055, 0.025));
      }

      // 2) 精钢铆钉胸甲 + 皮革铆扣腰带 + 队色前襟
      g.add(pbrPart(cylGeo(0.165, 0.205, 0.44, 10), steelMat, 0, 0.53, 0));
      g.add(pbrPart(boxGeo(0.21, 0.30, 0.058), teamMat, 0, 0.52, 0.185));
      g.add(pbrPart(boxGeo(0.225, 0.036, 0.064), upgraded ? goldMat : steelHi, 0, 0.65, 0.188));
      g.add(pbrPart(boxGeo(0.225, 0.036, 0.064), upgraded ? goldMat : steelHi, 0, 0.38, 0.188));
      // 胸甲六枚铆钉
      for (const rx of [-0.085, 0.085]) {
        for (const ry of [0.43, 0.52, 0.61]) {
          g.add(pbrPart(sphGeo(0.016), upgraded ? goldMat : steelHi, rx, ry, 0.218));
        }
      }
      // 宽皮带与鎏金腰扣 + 垂裙甲
      g.add(pbrPart(cylGeo(0.208, 0.218, 0.072, 10), leatherM, 0, 0.36, 0));
      g.add(pbrPart(boxGeo(0.085, 0.068, 0.048), goldMat, 0, 0.36, 0.205));

      // 3) 叠层钢肩甲（精锐配皇室鎏金肩饰缘边与金钉）
      for (const s of [-1, 1]) {
        const sh = pbrPart(sphGeo(0.105), upgraded ? steelHi : steelMat, 0.215 * s, 0.70, 0);
        sh.scale.set(1.05, 0.82, 1.08); g.add(sh);
        if (upgraded) {
          g.add(pbrPart(torusGeo(0.094, 0.016, 6, 12, Math.PI), goldMat, 0.222 * s, 0.69, 0, 0, Math.PI / 2, -0.22 * s));
          g.add(pbrPart(coneGeo(0.028, 0.085, 6), goldMat, 0.225 * s, 0.77, 0, 0, 0, -0.4 * s));
        }
      }

      // 4) 头部 + 精钢起脊盔檐头盔（宽帽檐 + 中央钢脊 + 鎏金眉箍，精锐配羽饰）
      g.add(pbrPart(sphGeo(0.132), skinMat, 0, 0.88, 0));
      g.add(pbrPart(sphGeo(0.145), steelMat, 0, 0.93, 0));
      g.add(pbrPart(cylGeo(0.145, 0.205, 0.068, 12), steelHi, 0, 0.93, 0));           // 经典钢盔宽帽檐
      g.add(pbrPart(boxGeo(0.036, 0.14, 0.24), upgraded ? goldMat : steelHi, 0, 1.02, 0)); // 中央盔脊
      g.add(pbrPart(torusGeo(0.155, 0.015, 6, 14), goldMat, 0, 0.945, 0, Math.PI / 2, 0, 0));
      if (upgraded) {
        g.add(pbrPart(coneGeo(0.045, 0.16, 6), teamMat, 0, 1.13, -0.05, -0.48, 0, 0));
      }

      // 5) 凹槽斧刃长戟（长杆 + 精钢斧月刃 + 后刺喙 + 尖矛锋 + 精锐鎏金戟穗）
      const halberd = new THREE.Group();
      halberd.position.set(0.27, 0.66, 0.08);
      halberd.rotation.z = -0.10;
      halberd.add(pbrPart(cylGeo(0.026, 0.028, 1.24, 8), woodMat, 0, 0, 0));
      halberd.add(pbrPart(cylGeo(0.032, 0.032, 0.06, 8), goldMat, 0, 0.56, 0)); // 鎏金戟箍
      halberd.add(pbrPart(cylGeo(0.030, 0.030, 0.06, 8), steelMat, 0, -0.56, 0));
      // 凹槽竖矛锋
      halberd.add(pbrPart(coneGeo(0.050, 0.25, 4), steelHi, 0, 0.72, 0, 0, Math.PI / 4, 0));
      halberd.add(pbrPart(boxGeo(0.026, 0.16, 0.036), upgraded ? goldMat : steelMat, 0, 0.65, 0));
      // 斧月刃 + 凹槽脊 + 后破甲喙刺（Wave 93 加厚剪影防 24m 远景亚像素消失）
      halberd.add(pbrPart(boxGeo(0.028, 0.22, 0.16), steelHi, 0, 0.58, 0.088));
      halberd.add(pbrPart(boxGeo(0.036, 0.15, 0.068), steelMat, 0, 0.58, 0.048));
      halberd.add(pbrPart(coneGeo(0.036, 0.14, 4), steelHi, 0, 0.59, -0.078, -Math.PI * 0.45, 0, 0));
      if (upgraded) {
        // 精锐枪兵皇家鎏金丝穗
        halberd.add(pbrPart(sphGeo(0.032), goldMat, 0, 0.49, 0.03));
        halberd.add(pbrPart(coneGeo(0.048, 0.15, 8), goldMat, 0, 0.41, 0.045, 0.15, 0, 0));
        halberd.add(pbrPart(coneGeo(0.036, 0.12, 8), teamMat, 0, 0.37, 0.055, 0.18, 0, 0));
      }
      g.add(halberd);
      addCape(0.62, 0.30, 0.42);
      break;
    }
    case 'archer': {
      // 收藏级弓箭手 / 神射手雕塑：雕塑反曲弓臂与紧绷弓弦 + 三支羽箭箭囊 + 游侠风帽斗篷领（神射手配银金弓梢与绿金披风下摆）
      const tunicMat  = P(upgraded ? 0x42a258 : 0x4d9456, { roughness: 0.66, metalness: 0.05, emissive: 0x1e3e24, emissiveIntensity: 0.40, envMapIntensity: 0.40 });
      const hoodMat   = P(upgraded ? 0x348648 : 0x3f8048, { roughness: 0.64, metalness: 0.05, emissive: 0x204226, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
      const leatherM  = P(0x8f643a, { roughness: 0.72, metalness: 0.06, emissive: 0x402816, emissiveIntensity: 0.42, envMapIntensity: 0.38 });
      const bowWood   = P(upgraded ? 0xc29354 : 0xa27640, { roughness: 0.50, metalness: 0.12, emissive: 0x3c2814, emissiveIntensity: 0.38, envMapIntensity: 0.42 });
      const trimMat   = P(upgraded ? 0xf9d860 : 0xe2cc98, {
        roughness: 0.26, metalness: upgraded ? 0.70 : 0.40, envMapIntensity: 0.46,
        emissive: upgraded ? 0x4e3408 : 0x382e1c, emissiveIntensity: 0.34,
      });
      const fletchMat = P(upgraded ? 0xfff4c2 : 0xf4f0e4, { roughness: 0.52, metalness: 0.05, emissive: 0x342c22, emissiveIntensity: 0.26, envMapIntensity: 0.42 });
      const stringMat = P(0xf1ead8, { roughness: 0.60, metalness: 0.04, emissive: 0x342c22, emissiveIntensity: 0.26, envMapIntensity: 0.40 });
      const skinMat   = P(SKIN, { roughness: 0.68, metalness: 0.04, emissive: 0x362820, emissiveIntensity: 0.28, envMapIntensity: 0.38 });
      const teamMat   = regCbTeam(P(side === 0 ? 0x316cc8 : 0xb83838, { roughness: 0.56, metalness: 0.08, emissive: side === 0 ? 0x1a3466 : 0x541820, emissiveIntensity: 0.42, envMapIntensity: 0.42 }), side === 0 ? 0x316cc8 : 0xb83838, side === 0 ? 0x1a3466 : 0x541820);

      // 1) 落地游侠皮靴与轻捷长腿
      for (const s of [-1, 1]) {
        g.add(pbrPart(cylGeo(0.052, 0.046, 0.27, 8), leatherM, 0.08 * s, 0.17, 0));
        g.add(pbrPart(boxGeo(0.088, 0.065, 0.14), leatherM, 0.08 * s, 0.05, 0.025));
      }

      // 2) 翠林游侠束腰猎装 + 阵营胸章襟带与肩领饰边（Wave 88：确保正面敌我镜像对决辨识清晰，100% 接入 cb-mode）
      g.add(pbrPart(cylGeo(0.148, 0.195, 0.44, 10), tunicMat, 0, 0.52, 0));
      g.add(pbrPart(boxGeo(0.17, 0.24, 0.052), teamMat, 0, 0.50, 0.165));
      g.add(pbrPart(cylGeo(0.192, 0.202, 0.065, 10), leatherM, 0, 0.36, 0));
      g.add(pbrPart(boxGeo(0.075, 0.062, 0.042), trimMat, 0, 0.36, 0.195));
      // 游侠斗篷肩领（绕肩翻领 + 阵营领饰带 + 胸前金绿领扣）
      g.add(pbrPart(cylGeo(0.145, 0.235, 0.13, 12), hoodMat, 0, 0.72, -0.01));
      g.add(pbrPart(torusGeo(0.228, 0.020, 6, 16), teamMat, 0, 0.665, -0.01, Math.PI / 2, 0, 0));
      g.add(pbrPart(octGeo(0.038, 0), trimMat, 0, 0.68, 0.185));
      if (upgraded) {
        for (const s of [-1, 1]) {
          g.add(pbrPart(sphGeo(0.076), trimMat, 0.195 * s, 0.71, 0));
        }
      }

      // 3) 游侠面庞 + 深邃翠林尖顶兜帽与阵营兜帽饰带
      g.add(pbrPart(sphGeo(0.125), skinMat, 0, 0.87, 0.02));
      g.add(pbrPart(sphGeo(0.142), hoodMat, 0, 0.90, -0.02));
      g.add(pbrPart(coneGeo(0.155, 0.24, 9), hoodMat, 0, 1.03, -0.05, -0.26, 0, 0));
      g.add(pbrPart(boxGeo(0.052, 0.12, 0.15), teamMat, 0, 0.985, 0.005, -0.18, 0, 0, false));
      g.add(pbrPart(torusGeo(0.126, 0.014, 6, 14, Math.PI * 1.3), trimMat, 0, 0.89, 0.058, 0.14, 0, -Math.PI * 0.15));

      // 4) 背部斜挎箭囊 + 3 支清晰羽箭尾羽
      const quiver = new THREE.Group();
      quiver.position.set(-0.14, 0.64, -0.17);
      quiver.rotation.set(0.15, 0, 0.34);
      quiver.add(pbrPart(cylGeo(0.058, 0.044, 0.30, 8), leatherM, 0, 0, 0));
      quiver.add(pbrPart(torusGeo(0.058, 0.013, 6, 12), trimMat, 0, 0.145, 0, Math.PI / 2, 0, 0));
      for (let a = 0; a < 3; a++) {
        const ang = (a - 1) * 0.14;
        const ax = (a - 1) * 0.024, az = (a === 1 ? 0.02 : -0.014);
        quiver.add(pbrPart(cylGeo(0.011, 0.011, 0.22, 6), bowWood, ax, 0.18, az, 0, 0, ang));
        quiver.add(pbrPart(boxGeo(0.042, 0.068, 0.010), fletchMat, ax + Math.sin(ang) * 0.07, 0.26, az, 0, 0.5 * a, ang));
        quiver.add(pbrPart(boxGeo(0.010, 0.068, 0.042), a === 1 && upgraded ? trimMat : fletchMat, ax + Math.sin(ang) * 0.07, 0.26, az, 0, 0.5 * a, ang));
      }
      g.add(quiver);

      // 5) 雕塑反曲长弓（握手 + 上下反曲弓臂 + 银金弓梢 + 紧绷弓弦 + 待发长箭，Wave 93 强化 24m 剪影防亚像素消失）
      const bowGrp = new THREE.Group();
      bowGrp.position.set(0.25, 0.62, 0.12);
      bowGrp.rotation.y = 0.22;
      bowGrp.add(pbrPart(cylGeo(0.024, 0.024, 0.16, 8), leatherM, 0, 0, 0.04)); // 弓把
      const limbTop = pbrPart(torusGeo(0.21, 0.022, 6, 14, Math.PI * 0.58), bowWood, 0, 0.06, -0.15, 0, Math.PI / 2, -0.12);
      bowGrp.add(limbTop);
      const limbBot = pbrPart(torusGeo(0.21, 0.022, 6, 14, Math.PI * 0.58), bowWood, 0, -0.06, -0.15, 0, Math.PI / 2, -Math.PI * 0.58 + 0.12);
      bowGrp.add(limbBot);
      // 反曲弓梢（神射手配银金反曲弓尖）
      bowGrp.add(pbrPart(coneGeo(0.024, 0.092, 6), trimMat, 0, 0.30, -0.15, 0.55, 0, 0));
      bowGrp.add(pbrPart(coneGeo(0.024, 0.092, 6), trimMat, 0, -0.30, -0.15, Math.PI - 0.55, 0, 0));
      // 紧绷弓弦
      bowGrp.add(pbrPart(cylGeo(0.009, 0.009, 0.58, 5), stringMat, 0, 0, -0.15));
      // 搭弦长箭
      bowGrp.add(pbrPart(cylGeo(0.013, 0.013, 0.44, 6), bowWood, 0.016, 0.01, 0.04, Math.PI / 2, 0, 0));
      bowGrp.add(pbrPart(coneGeo(0.024, 0.075, 4), trimMat, 0.016, 0.01, 0.27, Math.PI / 2, 0, 0));
      g.add(bowGrp);

      // 游侠披风（神射手底部镶绿金下摆边）
      addCape(0.58, 0.28, 0.38);
      if (upgraded) {
        g.add(pbrPart(boxGeo(0.29, 0.042, 0.018), trimMat, 0, 0.40, -0.215, 0.22, 0, 0));
      }
      break;
    }
    case 'griffin': {
      // 收藏级狮鹫 / 皇家狮鹫雕塑：分层翼尖初级飞羽 + 鎏金胸领纹章 + 精雕金喙利爪（100% cachedGeo，receiveShadow=false，dark < 12%）
      const furMat   = P(upgraded ? 0xdba94c : 0xc9963d, { roughness: 0.70, metalness: 0.06, envMapIntensity: 0.42 });
      const furHiMat = P(upgraded ? 0xebd18e : 0xdcb464, { roughness: 0.66, metalness: 0.06, envMapIntensity: 0.42 });
      const plumMat  = P(upgraded ? 0xfaf4e6 : 0xf2e7d2, { roughness: 0.62, metalness: 0.04, envMapIntensity: 0.42 });
      const covMat   = P(upgraded ? 0xedd59e : 0xe1cda8, { roughness: 0.65, metalness: 0.05, envMapIntensity: 0.42 });
      const goldMat  = P(upgraded ? 0xffe26c : 0xf4c442, {
        roughness: 0.25, metalness: 0.70, envMapIntensity: 0.46,
        emissive: upgraded ? 0x422a04 : 0x281904, emissiveIntensity: upgraded ? 0.26 : 0.16,
      });
      const teamTrim = regCbTeam(P(side === 0 ? 0x326ec8 : 0xb23838, { roughness: 0.52, metalness: 0.14, emissive: side === 0 ? 0x163062 : 0x52181c, emissiveIntensity: 0.34, envMapIntensity: 0.42 }), side === 0 ? 0x326ec8 : 0xb23838, side === 0 ? 0x163062 : 0x52181c);
      const eyeMat   = P(0xffdf66, { roughness: 0.22, metalness: 0.15, emissive: 0x996000, emissiveIntensity: 0.58, envMapIntensity: 0.44 });
      const pupilMat = P(0x4c3624, { roughness: 0.42, metalness: 0.10, emissive: 0x1e140a, emissiveIntensity: 0.24, envMapIntensity: 0.38 });

      // 1) 矫健狮躯后半身 + 雄浑飞鹰白羽前胸 + 饱满狮臀
      const body = pbrPart(sphGeo(0.29), furMat, 0, 0.45, -0.04); body.scale.set(0.98, 0.76, 1.36); g.add(body);
      const chest = pbrPart(sphGeo(0.25), plumMat, 0, 0.52, 0.20); chest.scale.set(0.96, 0.94, 0.92); g.add(chest);
      const haunchL = pbrPart(sphGeo(0.14), furHiMat, -0.17, 0.38, -0.25); haunchL.scale.set(0.85, 1.05, 1.15); g.add(haunchL);
      const haunchR = pbrPart(sphGeo(0.14), furHiMat,  0.17, 0.38, -0.25); haunchR.scale.set(0.85, 1.05, 1.15); g.add(haunchR);

      // 2) 精雕鎏金胸领（颈环 + 阵营胸垂锦帘 + 战鞍披带 + 双翼肩战纹护甲 + 中央皇室纹章徽章）
      g.add(pbrPart(torusGeo(0.205, 0.030, 8, 20, Math.PI * 1.35), goldMat, 0, 0.57, 0.28, 0.62, 0, -Math.PI * 0.675));
      g.add(pbrPart(torusGeo(0.198, 0.028, 6, 16, Math.PI * 1.35), teamTrim, 0, 0.54, 0.31, 0.58, 0, -Math.PI * 0.675));
      g.add(pbrPart(boxGeo(0.28, 0.24, 0.082), teamTrim, 0, 0.42, 0.37, 0.24, 0, 0, false));
      g.add(pbrPart(boxGeo(0.48, 0.16, 0.38), teamTrim, 0, 0.59, -0.05, 0, 0, 0, false));
      for (const s of [-1, 1]) {
        g.add(pbrPart(boxGeo(0.14, 0.15, 0.20), teamTrim, 0.24 * s, 0.58, 0.10, 0.10, 0, -0.18 * s, false));
        g.add(pbrPart(torusGeo(0.068, 0.018, 6, 12), teamTrim, 0.16 * s, 0.27, 0.24, Math.PI / 2, 0, 0, false));
      }
      const crestMed = pbrPart(octGeo(0.062, 0), goldMat, 0, 0.50, 0.44, 0, Math.PI / 4, 0);
      crestMed.scale.set(0.92, 1.18, 0.45); g.add(crestMed);
      if (upgraded) {
        g.add(pbrPart(boxGeo(0.045, 0.14, 0.03), goldMat, -0.09, 0.52, 0.41, 0.22, -0.35, 0.18));
        g.add(pbrPart(boxGeo(0.045, 0.14, 0.03), goldMat,  0.09, 0.52, 0.41, 0.22,  0.35, -0.18));
      }

      // 3) 颈羽领簇 + 锐利鹰首 + 钩形金喙高光脊 + 双侧耳羽簇（皇家狮鹫配鎏金双桂冠羽饰）
      const neck = pbrPart(cylGeo(0.12, 0.17, 0.24, 10), plumMat, 0, 0.63, 0.32, 0.36, 0, 0); g.add(neck);
      const head = pbrPart(sphGeo(0.155), plumMat, 0, 0.74, 0.39); head.scale.set(0.94, 0.96, 1.12); g.add(head);
      g.add(pbrPart(boxGeo(0.18, 0.045, 0.14), covMat, 0, 0.81, 0.42, 0.18, 0, 0)); // 锐利鹰眉骨
      const beakTop = pbrPart(coneGeo(0.066, 0.17, 8), goldMat, 0, 0.72, 0.57, Math.PI * 0.54, 0, 0); g.add(beakTop);
      const beakHook = pbrPart(coneGeo(0.032, 0.085, 6), goldMat, 0, 0.67, 0.64, Math.PI * 0.82, 0, 0); g.add(beakHook);
      const beakLow = pbrPart(coneGeo(0.042, 0.10, 6), furMat, 0, 0.68, 0.54, Math.PI * 0.58, 0, 0); g.add(beakLow);
      for (const s of [-1, 1]) {
        g.add(pbrPart(sphGeo(0.032), eyeMat, 0.082 * s, 0.77, 0.48));
        g.add(pbrPart(sphGeo(0.015), pupilMat, 0.092 * s, 0.77, 0.505));
        g.add(pbrPart(coneGeo(0.036, 0.16, 6), upgraded ? goldMat : covMat, 0.10 * s, 0.86, 0.31, -0.78, 0.18 * s, -0.28 * s));
        if (upgraded) {
          g.add(pbrPart(coneGeo(0.028, 0.15, 6), goldMat, 0.055 * s, 0.91, 0.35, -0.58, 0.12 * s, -0.18 * s));
        }
      }
      if (upgraded) {
        g.add(pbrPart(torusGeo(0.115, 0.018, 6, 16, Math.PI * 1.15), goldMat, 0, 0.84, 0.38, 1.35, 0, -Math.PI * 0.575));
      }

      // 4) 四足落地（前鹰足精雕鎏金三爪 + 后狮爪，稳妥贴地 minY >= 0.02）
      for (const s of [-1, 1]) {
        // 前鹰腿与羽裤
        g.add(pbrPart(cylGeo(0.072, 0.050, 0.22, 8), plumMat, 0.16 * s, 0.32, 0.23, 0.10, 0, 0));
        g.add(pbrPart(cylGeo(0.044, 0.038, 0.20, 8), goldMat, 0.16 * s, 0.15, 0.25, -0.06, 0, 0));
        if (upgraded) g.add(pbrPart(torusGeo(0.052, 0.014, 6, 12), goldMat, 0.16 * s, 0.22, 0.24, Math.PI / 2, 0, 0));
        // 三趾鎏金锐爪
        for (const spread of [-0.36, 0, 0.36]) {
          g.add(pbrPart(coneGeo(0.022, 0.11, 6), goldMat, 0.16 * s + Math.sin(spread) * 0.04, 0.055, 0.30 + Math.cos(spread) * 0.03, Math.PI * 0.44, spread, 0));
        }
        // 后狮腿与金爪尖
        g.add(pbrPart(cylGeo(0.068, 0.050, 0.28, 8), furMat, 0.17 * s, 0.20, -0.26, -0.08, 0, 0));
        g.add(pbrPart(sphGeo(0.062), furHiMat, 0.17 * s, 0.065, -0.23));
        g.add(pbrPart(coneGeo(0.018, 0.065, 5), goldMat, 0.17 * s, 0.045, -0.17, Math.PI * 0.46, 0, 0));
      }

      // 5) 收藏级分层雕塑双翼（前缘翼骨脊 + 三层复羽 + 5 枚扇形展翼初级飞羽 + 皇家鎏金翼尖镶边）
      const mkWing = s => {
        const wing = new THREE.Group();
        wing.position.set(0.18 * s, 0.58, 0.02);
        // 翼肩前缘翼骨与皇家鎏金护翼条
        wing.add(pbrPart(cylGeo(0.038, 0.048, 0.44, 8), covMat, 0.20 * s, 0.06, 0.08, 0.06, -0.12 * s, -Math.PI * 0.46 * s));
        wing.add(pbrPart(sphGeo(0.075), plumMat, 0.05 * s, 0.04, 0.06));
        if (upgraded) {
          wing.add(pbrPart(boxGeo(0.38, 0.028, 0.042), goldMat, 0.21 * s, 0.085, 0.095, 0, -0.12 * s, 0.08 * s));
        }
        // 三层渐进复羽
        for (let i = 0; i < 3; i++) {
          const wLen = 0.44 - i * 0.08;
          const f = pbrPart(boxGeo(wLen, 0.034, 0.22 - i * 0.035), i === 1 ? covMat : plumMat, (0.24 - i * 0.015) * s, i * 0.048, -0.02 - i * 0.055, 0.04 * i, -0.10 * s, 0.06 * s);
          wing.add(f);
        }
        // 5 枚独立扇形翼尖初级飞羽（放射式逐层错落，极具雕塑羽毛层次感）
        for (let p = 0; p < 5; p++) {
          const fan = (p - 2) * 0.14;
          const pLen = 0.30 - Math.abs(p - 1) * 0.028;
          const px = (0.47 + (2 - Math.abs(p - 1.5)) * 0.045) * s;
          const py = 0.06 + (2 - p) * 0.026;
          const pz = -0.01 - p * 0.058;
          const pin = pbrPart(boxGeo(pLen, 0.022, 0.056), p % 2 === 0 ? plumMat : covMat, px, py, pz, 0.03, fan * s, (0.08 - p * 0.02) * s);
          wing.add(pin);
          if (upgraded || p <= 2) {
            const tip = pbrPart(coneGeo(0.026, 0.095, 5), upgraded ? goldMat : plumMat, px + pLen * 0.52 * s, py + 0.008, pz - 0.006, 0, fan * s, -Math.PI * 0.5 * s);
            wing.add(tip);
          }
        }
        wing.rotation.z = 0.34 * s;
        g.add(wing);
        return wing;
      };
      anim.wings = [mkWing(-1), mkWing(1)];
      anim.wingBase = -0.34;

      // 6) 弓形狮尾 + 鎏金尾穗簇
      g.add(pbrPart(cylGeo(0.028, 0.044, 0.34, 8), furMat, 0, 0.44, -0.46, 1.15, 0, 0));
      g.add(pbrPart(coneGeo(0.065, 0.18, 8), upgraded ? goldMat : furHiMat, 0, 0.34, -0.66, -1.65, 0, 0));
      break;
    }
    case 'swordsman': {
      // 收藏级剑士 / 十字军雕塑：浮雕鸢形盾中央十字凸脊 + 多层雕纹肩甲 + 皇室战袍下摆纹带 + 鎏金十字大剑（100% cachedGeo）
      const steelMat  = P(upgraded ? 0xd8e3f0 : 0xc0cde0, { roughness: 0.30, metalness: 0.64, emissive: 0x182230, emissiveIntensity: 0.16, envMapIntensity: 0.46 });
      const steelTrim = P(upgraded ? 0xedf5ff : 0xd8e4f4, { roughness: 0.22, metalness: 0.68, emissive: 0x202e42, emissiveIntensity: 0.22, envMapIntensity: 0.46 });
      const goldMat   = P(upgraded ? 0xffe26c : 0xe6ba42, {
        roughness: 0.24, metalness: 0.72, envMapIntensity: 0.46,
        emissive: upgraded ? 0x442c04 : 0x2a1b04, emissiveIntensity: upgraded ? 0.26 : 0.16,
      });
      const teamMat   = regCbTeam(P(side === 0 ? 0x316cc8 : 0xb23838, { roughness: 0.56, metalness: 0.08, emissive: side === 0 ? 0x0b1a3a : 0x2c0a0c, emissiveIntensity: 0.18, envMapIntensity: 0.42 }), side === 0 ? 0x316cc8 : 0xb23838, side === 0 ? 0x0b1a3a : 0x2c0a0c);
      const hemMat    = P(upgraded ? 0xffe26c : 0xf6ebd0, { roughness: 0.40, metalness: upgraded ? 0.64 : 0.14, envMapIntensity: 0.45 });
      const visorMat  = P(0x4c5b70, { roughness: 0.42, metalness: 0.42, emissive: 0x182230, emissiveIntensity: 0.28, envMapIntensity: 0.40 });
      const leatherM  = P(0x865b36, { roughness: 0.72, metalness: 0.06, emissive: 0x1a1008, emissiveIntensity: 0.16, envMapIntensity: 0.38 });

      // 1) 落地铁靴与双腿护胫 + 膝甲凸圆
      for (const s of [-1, 1]) {
        g.add(pbrPart(cylGeo(0.068, 0.060, 0.30, 8), steelMat, 0.095 * s, 0.19, 0));
        g.add(pbrPart(sphGeo(0.062), steelTrim, 0.095 * s, 0.27, 0.04));
        if (upgraded) g.add(pbrPart(torusGeo(0.060, 0.014, 6, 12), goldMat, 0.095 * s, 0.27, 0.01, Math.PI / 2, 0, 0));
        g.add(pbrPart(boxGeo(0.11, 0.08, 0.17), steelMat, 0.095 * s, 0.06, 0.03));
      }

      // 2) 精钢胸甲 + 皇室战袍下摆纹带（十字军配双层鎏金花丝纹边与胸前金十字）
      g.add(pbrPart(cylGeo(0.195, 0.225, 0.46, 10), steelMat, 0, 0.56, 0));
      g.add(pbrPart(cylGeo(0.228, 0.238, 0.075, 10), leatherM, 0, 0.40, 0));
      g.add(pbrPart(boxGeo(0.09, 0.075, 0.05), goldMat, 0, 0.40, 0.22)); // 鎏金腰带扣
      // 前后皇室战袍布帘 + 下摆装饰纹带
      g.add(pbrPart(boxGeo(0.23, 0.46, 0.055), teamMat, 0, 0.48, 0.205));
      g.add(pbrPart(boxGeo(0.236, 0.048, 0.062), hemMat, 0, 0.285, 0.208)); // 战袍下摆金/象牙纹带
      g.add(pbrPart(boxGeo(0.236, 0.032, 0.060), goldMat, 0, 0.69, 0.205));  // 领口鎏金边
      if (upgraded) {
        g.add(pbrPart(boxGeo(0.238, 0.024, 0.064), goldMat, 0, 0.345, 0.209)); // 第二重金丝边
        g.add(pbrPart(boxGeo(0.040, 0.24, 0.065), goldMat, 0, 0.53, 0.212));   // 十字军胸前鎏金圣十字
        g.add(pbrPart(boxGeo(0.15, 0.040, 0.065), goldMat, 0, 0.57, 0.212));
      }

      // 3) 多层雕塑圆弧护肩（圆顶主甲 + 叠层护臂甲片 + 立领护颈脊 + 鎏金镶边）
      for (const s of [-1, 1]) {
        const pauldron = pbrPart(sphGeo(0.132), steelTrim, 0.245 * s, 0.74, 0.01);
        pauldron.scale.set(1.06, 0.84, 1.12); g.add(pauldron);
        g.add(pbrPart(boxGeo(0.12, 0.075, 0.17), steelMat, 0.265 * s, 0.66, 0.01, 0, 0, -0.24 * s));
        g.add(pbrPart(torusGeo(0.115, 0.018, 6, 14, Math.PI), goldMat, 0.255 * s, 0.72, 0.01, 0, Math.PI * 0.5, -0.22 * s));
        g.add(pbrPart(boxGeo(0.036, 0.095, 0.13), steelTrim, 0.175 * s, 0.82, 0.01, 0, 0, 0.28 * s)); // 护颈立翼
        if (upgraded) {
          g.add(pbrPart(coneGeo(0.036, 0.11, 6), goldMat, 0.265 * s, 0.83, 0.01, 0, 0, -0.45 * s)); // 十字军鎏金肩翼冠饰
        }
      }

      // 4) 精钢重盔 + 面甲呼吸槽 + 鎏金十字鼻梁 + 羽冠（十字军加镶皇冠金箍）
      g.add(pbrPart(sphGeo(0.145), steelTrim, 0, 0.96, 0));
      g.add(pbrPart(cylGeo(0.142, 0.148, 0.15, 10), steelMat, 0, 0.93, 0.01));
      g.add(pbrPart(boxGeo(0.19, 0.042, 0.06), visorMat, 0, 0.95, 0.125));
      g.add(pbrPart(boxGeo(0.032, 0.18, 0.042), goldMat, 0, 0.96, 0.142));
      g.add(pbrPart(boxGeo(0.20, 0.028, 0.042), goldMat, 0, 0.985, 0.138));
      g.add(pbrPart(coneGeo(0.055, 0.17, 6), teamMat, 0, 1.13, -0.02, -0.30, 0, 0));
      if (upgraded) {
        g.add(pbrPart(torusGeo(0.148, 0.020, 6, 16), goldMat, 0, 1.03, 0, Math.PI / 2, 0, 0));
        g.add(pbrPart(coneGeo(0.038, 0.14, 6), goldMat, 0, 1.16, 0.01, -0.18, 0, 0));
      }

      // 5) 精锻骑士阔剑（护手十字格 + 剑脊凸楞 + 剑锋 + 鎏金剑首）
      g.add(pbrPart(cylGeo(0.024, 0.024, 0.16, 8), leatherM, 0.30, 0.48, 0.12, 0.18, 0, -0.10));
      g.add(pbrPart(sphGeo(0.038), goldMat, 0.29, 0.39, 0.10));
      g.add(pbrPart(boxGeo(0.045, 0.040, 0.22), goldMat, 0.31, 0.56, 0.14, 0.18, 0, -0.10));
      g.add(pbrPart(boxGeo(0.032, 0.48, 0.095), steelTrim, 0.33, 0.81, 0.19, 0.18, 0, -0.10));
      g.add(pbrPart(boxGeo(0.040, 0.44, 0.026), upgraded ? goldMat : steelMat, 0.33, 0.81, 0.19, 0.18, 0, -0.10));
      g.add(pbrPart(coneGeo(0.048, 0.14, 4), steelTrim, 0.35, 1.10, 0.24, 0.18, Math.PI / 4, -0.10));

      // 6) 浮雕鸢形大盾（收尖盾底 + 外围立体斜边盾框 + 中央浮雕十字凸脊与八面鎏金盾脐）
      const shieldGrp = new THREE.Group();
      shieldGrp.position.set(-0.31, 0.56, 0.11);
      shieldGrp.rotation.y = 0.22;
      shieldGrp.add(pbrPart(boxGeo(0.056, 0.30, 0.30), teamMat, 0, 0.08, 0));
      const kiteTip = pbrPart(coneGeo(0.152, 0.24, 4), teamMat, 0, -0.19, 0, Math.PI, Math.PI / 4, 0);
      kiteTip.scale.set(0.24, 1, 1.0); shieldGrp.add(kiteTip);
      // 立体斜边外盾框（顶部 + 两侧 + 鎏金护边）
      const rimMat = upgraded ? goldMat : steelTrim;
      shieldGrp.add(pbrPart(boxGeo(0.072, 0.038, 0.33), rimMat, 0, 0.23, 0));
      shieldGrp.add(pbrPart(boxGeo(0.070, 0.31, 0.036), rimMat, 0, 0.08,  0.155));
      shieldGrp.add(pbrPart(boxGeo(0.070, 0.31, 0.036), rimMat, 0, 0.08, -0.155));
      shieldGrp.add(pbrPart(boxGeo(0.068, 0.23, 0.032), rimMat, 0, -0.15,  0.078, -0.58, 0, 0));
      shieldGrp.add(pbrPart(boxGeo(0.068, 0.23, 0.032), rimMat, 0, -0.15, -0.078,  0.58, 0, 0));
      // 中央浮雕鎏金十字凸脊 + 立体八面盾脐
      shieldGrp.add(pbrPart(boxGeo(0.082, 0.44, 0.052), goldMat, -0.006, -0.01, 0));
      shieldGrp.add(pbrPart(boxGeo(0.082, 0.052, 0.29), goldMat, -0.006, 0.08, 0));
      const boss = pbrPart(octGeo(0.068, 0), goldMat, -0.038, 0.08, 0, 0, 0, Math.PI / 4);
      boss.scale.set(0.62, 1.0, 1.0); shieldGrp.add(boss);
      if (upgraded) {
        // 十字军四象限鎏金花丝铆钉
        for (const [sy, sz] of [[0.16, 0.08], [0.16, -0.08], [-0.02, 0.08], [-0.02, -0.08]]) {
          shieldGrp.add(pbrPart(sphGeo(0.024), goldMat, -0.034, sy, sz));
        }
      }
      g.add(shieldGrp);
      addCape(0.68, 0.36, 0.48);
      break;
    }
    case 'champion': {
      // 收藏级骑士 / 精英骑士雕塑：扇贝马披鎏金镶边 + 骑枪燕尾飘幡 + 雕塑羽冠面甲 + 战马额甲（100% cachedGeo）
      const armorCol  = side === 0 ? (upgraded ? 0x426db8 : 0x3f68b2) : (upgraded ? 0xb03838 : 0x9c3434);
      const armorMat  = regCbTeam(P(armorCol, { roughness: 0.40, metalness: 0.36, emissive: side === 0 ? 0x1e3866 : 0x561a1e, emissiveIntensity: 0.42, envMapIntensity: 0.44 }), armorCol, side === 0 ? 0x1e3866 : 0x561a1e);
      const steelMat  = P(upgraded ? 0xe0ebf8 : 0xd2dfee, { roughness: 0.23, metalness: 0.66, emissive: 0x2a3a52, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
      const goldMat   = P(upgraded ? 0xffe26c : 0xe8bc44, {
        roughness: 0.24, metalness: 0.70, envMapIntensity: 0.46,
        emissive: upgraded ? 0x5c3e08 : 0x4c3208, emissiveIntensity: 0.36,
      });
      const clothMat  = regCbTeam(P(side === 0 ? 0x316cc8 : 0xb23636, { roughness: 0.58, metalness: 0.08, emissive: side === 0 ? 0x1c3464 : 0x541a20, emissiveIntensity: 0.46, envMapIntensity: 0.42 }), side === 0 ? 0x316cc8 : 0xb23636, side === 0 ? 0x1c3464 : 0x541a20);
      const plumeHi   = P(upgraded ? 0xfff4c2 : 0xf4e4c1, { roughness: 0.56, metalness: 0.10, emissive: 0x383022, emissiveIntensity: 0.30, envMapIntensity: 0.42 });

      // 战马与骑手整体抬升 +0.05 确保马蹄精确贴地 minY = 0.000
      const cav = new THREE.Group();
      cav.position.y = 0.05;
      g.add(cav);
      // 战马（精英骑士配雪白骏马，基础骑士配温润明亮栗红战马，彻底消除侧向暗压）
      const h = makeHorsebody(upgraded ? 0xe0dad0 : 0x9e7246, upgraded ? 0x9e978c : 0x74553a);
      cav.add(h.group);
      anim.legs = h.legs;

      // 1) 战马精钢鎏金额甲（马面甲 + 金鼻刺 + 马颈护片 + 四足精钢护踝）
      cav.add(pbrPart(boxGeo(0.165, 0.048, 0.32), steelMat, 0, 1.07, 0.65, 0.35, 0, 0));
      cav.add(pbrPart(coneGeo(0.028, 0.13, 6), goldMat, 0, 1.13, 0.72, 0.55, 0, 0));
      cav.add(pbrPart(boxGeo(0.13, 0.24, 0.08), steelMat, 0, 0.90, 0.56, 0.55, 0, 0));
      for (const leg of h.legs) {
        leg.add(pbrPart(cylGeo(0.056, 0.050, 0.11, 8), upgraded ? goldMat : steelMat, 0, -0.32, 0));
      }

      // 2) 扇贝下摆战马披挂马衣（双侧 5 瓣扇贝流苏 + 胸臀披挂 + 鎏金压边，精英骑士额外配帝王菱纹金饰）
      cav.add(pbrPart(boxGeo(0.52, 0.24, 0.76), clothMat, 0, 0.54, -0.01));
      cav.add(pbrPart(boxGeo(0.545, 0.048, 0.785), goldMat, 0, 0.65, -0.01)); // 鞍座鎏金饰带
      cav.add(pbrPart(boxGeo(0.46, 0.20, 0.10), clothMat, 0, 0.53, 0.42));   // 前胸马披
      cav.add(pbrPart(boxGeo(0.48, 0.036, 0.11), goldMat, 0, 0.43, 0.425));  // 前胸金边
      for (const s of [-1, 1]) {
        cav.add(pbrPart(boxGeo(0.032, 0.036, 0.77), goldMat, 0.262 * s, 0.425, -0.01));
        for (let sc = 0; sc < 5; sc++) {
          const sz = -0.30 + sc * 0.15;
          const tab = pbrPart(cylGeo(0.062, 0.042, 0.028, 6), clothMat, 0.264 * s, 0.39, sz, 0, 0, Math.PI / 2);
          cav.add(tab);
          cav.add(pbrPart(torusGeo(0.052, 0.012, 6, 10, Math.PI), goldMat, 0.274 * s, 0.395, sz, 0, Math.PI / 2, Math.PI));
          if (upgraded && sc % 2 === 1) {
            cav.add(pbrPart(octGeo(0.045, 0), goldMat, 0.272 * s, 0.54, sz, 0, 0, 0));
          }
        }
      }
      // 高背鎏金马鞍桥
      cav.add(pbrPart(boxGeo(0.32, 0.14, 0.06), goldMat, 0, 0.74, -0.22));
      cav.add(pbrPart(boxGeo(0.30, 0.12, 0.05), goldMat, 0, 0.73,  0.18));

      // 3) 骑手重甲躯干 + 多层雕纹肩甲 + 臂盾 + 雕塑三叠羽冠面甲头盔
      cav.add(pbrPart(cylGeo(0.145, 0.175, 0.42, 10), armorMat, 0, 0.96, -0.02));
      cav.add(pbrPart(boxGeo(0.20, 0.24, 0.06), steelMat, 0, 1.00, 0.14));
      cav.add(pbrPart(boxGeo(0.22, 0.045, 0.07), goldMat, 0, 1.02, 0.145));
      for (const s of [-1, 1]) {
        const pd = pbrPart(sphGeo(0.108), upgraded ? goldMat : steelMat, 0.20 * s, 1.12, -0.01);
        pd.scale.set(1.05, 0.85, 1.10); cav.add(pd);
        cav.add(pbrPart(torusGeo(0.095, 0.016, 6, 12, Math.PI), goldMat, 0.205 * s, 1.10, -0.01, 0, Math.PI / 2, -0.2 * s));
      }
      // 骑士头盔 + 尖突面甲 + 三段飘逸羽冠（精英骑士鎏金冠饰）
      cav.add(pbrPart(sphGeo(0.132), steelMat, 0, 1.29, -0.01));
      cav.add(pbrPart(coneGeo(0.095, 0.18, 6), steelMat, 0, 1.28, 0.11, Math.PI * 0.48, 0, 0)); // 尖嘴骑枪面甲
      cav.add(pbrPart(torusGeo(0.128, 0.018, 6, 14), goldMat, 0, 1.33, -0.01, Math.PI / 2, 0, 0));
      cav.add(pbrPart(sphGeo(0.045), goldMat, 0, 1.43, -0.02)); // 羽冠金座
      // 三叠雕塑流动羽冠
      cav.add(pbrPart(coneGeo(0.056, 0.22, 7), clothMat, 0, 1.50, -0.09, -0.62, 0, 0));
      cav.add(pbrPart(coneGeo(0.048, 0.22, 7), upgraded ? goldMat : plumeHi, 0, 1.47, -0.21, -1.08, 0, 0));
      cav.add(pbrPart(coneGeo(0.036, 0.18, 6), clothMat, 0, 1.39, -0.32, -1.42, 0, 0));
      // 左臂骑士小盾
      cav.add(pbrPart(boxGeo(0.05, 0.26, 0.22), clothMat, -0.24, 0.98, 0.10, 0, 0.25, 0));
      cav.add(pbrPart(boxGeo(0.06, 0.045, 0.24), goldMat, -0.24, 0.98, 0.10, 0, 0.25, 0));
      cav.add(pbrPart(boxGeo(0.06, 0.28, 0.045), goldMat, -0.24, 0.98, 0.10, 0, 0.25, 0));

      // 4) 精雕骑士长枪 + 鎏金圆锥护手盘（Vamplate）+ 鎏金燕尾战幡（Wave 93 强化枪杆/枪尖 24m 剪影）
      const lance = pbrPart(cylGeo(0.024, 0.040, 1.34, 8), upgraded ? goldMat : P(0x9a7542, { roughness: 0.56, metalness: 0.18, emissive: 0x3c2814, emissiveIntensity: 0.38, envMapIntensity: 0.38 }), 0.22, 1.04, 0.28, 1.12, 0, 0);
      cav.add(lance);
      cav.add(pbrPart(coneGeo(0.092, 0.16, 10), goldMat, 0.22, 0.93, 0.06, 1.12, 0, 0)); // 鎏金锥形护手盘
      cav.add(pbrPart(coneGeo(0.054, 0.22, 6), steelMat, 0.22, 1.36, 0.92, 1.12, 0, 0)); // 精钢枪尖
      const pennonGeo = cachedGeo('cav_pennon_swallowtail_v1', () => {
        const bg = new THREE.BufferGeometry();
        // 双叉燕尾战幡（锚定于枪杆顶端侧向向后舒展飘扬）
        const v = new Float32Array([
          0, 0.09, 0,   0, -0.09, 0,    0.04, 0.01, -0.28,
          0, 0.09, 0,   0.04, 0.01, -0.28,  0.07, 0.095, -0.46,
          0, -0.09, 0,  0.07, -0.095, -0.46, 0.04, 0.01, -0.28,
        ]);
        bg.setAttribute('position', new THREE.BufferAttribute(v, 3));
        bg.computeVertexNormals();
        return bg;
      });
      const pennonMat = P(upgraded ? 0xf5c542 : (side === 0 ? 0x3b82f6 : 0xdc2626), {
        side: THREE.DoubleSide, roughness: 0.42, metalness: upgraded ? 0.55 : 0.12,
        emissive: upgraded ? 0x543a08 : (side === 0 ? 0x1a3668 : 0x56181c), emissiveIntensity: 0.38, envMapIntensity: 0.44,
      });
      if (!upgraded) regCbTeam(pennonMat, side === 0 ? 0x3b82f6 : 0xdc2626, side === 0 ? 0x1a3668 : 0x56181c);
      const pennon = pbrPart(pennonGeo, pennonMat, 0.23, 1.24, 0.72, 0.16, 0.14, 0, false);
      cav.add(pennon);
      cav.add(pbrPart(torusGeo(0.036, 0.012, 6, 10), goldMat, 0.22, 1.26, 0.74, 1.12, 0, 0)); // 战幡金箍
      const cape = pbrPart(planeGeo(0.32, 0.46), capePbrMat, 0, 0.96, -0.31, 0.25, 0, 0);
      cav.add(cape);
      anim.cape = cape;
      break;
    }
    case 'wolf': {
      // 收藏级冰原恐狼雕塑：冷银灰分层锋锐肩颈鬃毛 + 警觉双层立耳 + 獠牙咆哮吻部 + 健硕后臀与蓬松双色尾羽（100% cachedGeo）
      const furMain   = P(0x8e98aa, { roughness: 0.76, metalness: 0.04, emissive: 0x283244, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
      const furMane   = P(0xbac4d4, { roughness: 0.72, metalness: 0.04, emissive: 0x2a3444, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
      const furDark   = P(0x6e798c, { roughness: 0.74, metalness: 0.06, emissive: 0x2e3a4e, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
      const earInner  = P(0xd09e94, { roughness: 0.70, metalness: 0.02, emissive: 0x382422, emissiveIntensity: 0.30, envMapIntensity: 0.38 });
      const noseMat   = P(0x525a68, { roughness: 0.38, metalness: 0.14, emissive: 0x2c3648, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
      const mouthMat  = P(0xb6484c, { roughness: 0.60, metalness: 0.04, emissive: 0x4a1a1e, emissiveIntensity: 0.36, envMapIntensity: 0.38 });
      const fangIvory = P(0xf5efe0, { roughness: 0.38, metalness: 0.06, emissive: 0x383428, emissiveIntensity: 0.28, envMapIntensity: 0.44 });
      const eyeGold   = P(0xffe066, { roughness: 0.18, metalness: 0.10, emissive: 0xe59c10, emissiveIntensity: 0.80, envMapIntensity: 0.44 });

      // 1) 流线猛兽躯干、浅银胸腹、背脊暗纹与健硕肩臀肌群
      const chest = pbrPart(sphGeo(0.24), furMain, 0, 0.42, 0.14);
      chest.scale.set(0.92, 0.92, 1.12);
      const waist = pbrPart(sphGeo(0.18), furMain, 0, 0.39, -0.15);
      waist.scale.set(0.84, 0.80, 1.18);
      const belly = pbrPart(sphGeo(0.19), furMane, 0, 0.34, 0.10, 0, 0, 0, false);
      belly.scale.set(0.80, 0.72, 1.12);
      const spineStripe = pbrPart(boxGeo(0.12, 0.075, 0.56), furDark, 0, 0.565, -0.02, -0.06, 0, 0, false);
      g.add(chest, waist, belly, spineStripe);
      for (const s of [-1, 1]) {
        const shoulder = pbrPart(sphGeo(0.128), furMain, 0.142 * s, 0.40, 0.20);
        shoulder.scale.set(0.82, 1.06, 0.98);
        const haunch = pbrPart(sphGeo(0.142), furMain, 0.138 * s, 0.37, -0.25);
        haunch.scale.set(0.78, 1.10, 1.16);
        g.add(shoulder, haunch);
      }

      // 2) 分层锋锐肩颈鬃毛领（9 簇交错冷银/岩灰角状毛簇环绕颈项与肩胛）
      const maneSpikes = [
        [0,      0.60, 0.24, -0.78,  0.00,  0.00, furMane, 0.078, 0.21],
        [-0.12,  0.57, 0.24, -0.68, -0.25,  0.52, furMane, 0.072, 0.20],
        [ 0.12,  0.57, 0.24, -0.68,  0.25, -0.52, furMane, 0.072, 0.20],
        [-0.175, 0.49, 0.21, -0.68, -0.32,  0.62, furMain, 0.058, 0.18],
        [ 0.175, 0.49, 0.21, -0.68,  0.32, -0.62, furMain, 0.058, 0.18],
        [-0.145, 0.40, 0.26, -0.45, -0.26,  0.58, furMane, 0.054, 0.16],
        [ 0.145, 0.40, 0.26, -0.45,  0.26, -0.58, furMane, 0.054, 0.16],
        [ 0.00,  0.36, 0.34,  0.72,  0.00,  0.00, furMane, 0.076, 0.18], // 胸前尖鬃簇
        [ 0.00,  0.62, 0.10, -0.96,  0.00,  0.00, furDark, 0.064, 0.18], // 后颈立脊毛
      ];
      for (const [mx, my, mz, rx, ry, rz, mat, r, h] of maneSpikes) {
        g.add(pbrPart(coneGeo(r, h, 4), mat, mx, my, mz, rx, ry, rz, false));
      }

      // 3) 雕塑级恶狼颅首、警觉双层立耳、怒目金瞳与裸露象牙獠牙
      g.add(
        pbrPart(boxGeo(0.20, 0.17, 0.22), furMain, 0, 0.56, 0.41),
        pbrPart(boxGeo(0.15, 0.06, 0.18), furDark, 0, 0.645, 0.40, 0.08, 0, 0, false), // 颅顶暗毛
        pbrPart(boxGeo(0.112, 0.088, 0.19), furMain, 0, 0.535, 0.575),                  // 上吻鼻梁
        pbrPart(boxGeo(0.082, 0.044, 0.15), furMane, 0, 0.502, 0.575, 0, 0, 0, false), // 上唇银毛
        pbrPart(sphGeo(0.032), noseMat, 0, 0.558, 0.672, 0, 0, 0, false),              // 狼鼻尖
        pbrPart(boxGeo(0.092, 0.046, 0.155), furMane, 0, 0.464, 0.548, 0.20, 0, 0),    //  snarling 下颌
        pbrPart(boxGeo(0.072, 0.022, 0.11), mouthMat, 0, 0.492, 0.555, 0.12, 0, 0, false)
      );
      for (const s of [-1, 1]) {
        g.add(
          // 颊侧锋锐毛簇
          pbrPart(coneGeo(0.040, 0.115, 4), furMane, 0.112 * s, 0.525, 0.395, -0.35, 0.32 * s, -0.95 * s, false),
          // 警觉双层立耳（外耳岩灰 + 内耳暖粉）
          pbrPart(coneGeo(0.052, 0.15, 4), furDark, 0.076 * s, 0.695, 0.375, 0.16, 0, -0.14 * s),
          pbrPart(coneGeo(0.028, 0.096, 4), earInner, 0.076 * s, 0.688, 0.398, 0.16, 0, -0.14 * s, false),
          // 怒眉与炽金狼瞳
          pbrPart(boxGeo(0.054, 0.022, 0.048), furDark, 0.062 * s, 0.612, 0.492, 0.14, 0, -0.22 * s, false),
          pbrPart(sphGeo(0.027), eyeGold, 0.064 * s, 0.584, 0.502, 0, 0, 0, false),
          // 上下裸露象牙尖獠牙
          pbrPart(coneGeo(0.013, 0.052, 5), fangIvory, 0.038 * s, 0.492, 0.625, Math.PI, 0, 0, false),
          pbrPart(coneGeo(0.011, 0.040, 5), fangIvory, 0.032 * s, 0.478, 0.605, 0.12, 0, 0, false)
        );
      }

      // 4) 四条健硕落地狼腿、飞节与象牙利爪（严格 minY >= 0）
      for (const s of [-1, 1]) {
        // 前腿
        g.add(
          pbrPart(cylGeo(0.048, 0.036, 0.22, 7), furMain, 0.138 * s, 0.23, 0.21, -0.06, 0, 0),
          pbrPart(cylGeo(0.035, 0.030, 0.14, 7), furMane, 0.138 * s, 0.09, 0.22, 0.05, 0, 0),
          pbrPart(boxGeo(0.072, 0.044, 0.105), furMane, 0.138 * s, 0.028, 0.245, 0, 0, 0, false),
          pbrPart(coneGeo(0.012, 0.038, 4), fangIvory, 0.122 * s, 0.018, 0.305, Math.PI / 2, 0, 0, false),
          pbrPart(coneGeo(0.012, 0.038, 4), fangIvory, 0.154 * s, 0.018, 0.305, Math.PI / 2, 0, 0, false)
        );
        // 后腿（带奔袭飞节折角）
        g.add(
          pbrPart(cylGeo(0.052, 0.036, 0.20, 7), furMain, 0.142 * s, 0.23, -0.26, 0.24, 0, 0),
          pbrPart(cylGeo(0.034, 0.028, 0.15, 7), furMane, 0.142 * s, 0.095, -0.28, -0.14, 0, 0),
          pbrPart(boxGeo(0.070, 0.044, 0.102), furMane, 0.142 * s, 0.028, -0.255, 0, 0, 0, false),
          pbrPart(coneGeo(0.011, 0.035, 4), fangIvory, 0.142 * s, 0.018, -0.198, Math.PI / 2, 0, 0, false)
        );
      }

      // 5) 渐细蓬松多段双色尾羽（岩灰基部 + 丰满中段 + 冰银翘尖）
      g.add(
        pbrPart(cylGeo(0.042, 0.058, 0.18, 7), furDark, 0, 0.43, -0.43, -1.25, 0, 0),
        pbrPart(sphGeo(0.074), furMain, 0, 0.47, -0.55),
        pbrPart(coneGeo(0.068, 0.22, 6), furMain, 0, 0.51, -0.66, -1.35, 0, 0),
        pbrPart(coneGeo(0.046, 0.15, 6), furMane, 0, 0.55, -0.77, -1.22, 0, 0, false)
      );
      break;
    }
    case 'skeleton': {
      // 收藏级骷髅勇士雕塑：古铜尖冠颅骨头盔 + 浮雕骨肋纹圆盾 + 立体肋骨胸腔与裂刃古剑（100% cachedGeo）
      const boneMat   = P(0xeee8d8, { roughness: 0.64, metalness: 0.04, emissive: 0x1a1812, emissiveIntensity: 0.14, envMapIntensity: 0.40 });
      const boneShade = P(0xd6ceb9, { roughness: 0.70, metalness: 0.04, emissive: 0x181510, emissiveIntensity: 0.16, envMapIntensity: 0.40 });
      const bronzeMat = P(0xb89052, { roughness: 0.36, metalness: 0.56, emissive: 0x2a1c08, emissiveIntensity: 0.24, envMapIntensity: 0.45 });
      const ironMat   = P(0x8c98aa, { roughness: 0.36, metalness: 0.58, emissive: 0x1c2432, emissiveIntensity: 0.24, envMapIntensity: 0.45 });
      const bladeMat  = P(0xd4e0ef, { roughness: 0.24, metalness: 0.66, emissive: 0x202e42, emissiveIntensity: 0.24, envMapIntensity: 0.46 });
      const eyeGlow   = P(0x7ef2c8, { roughness: 0.22, metalness: 0.10, emissive: 0x14b8a6, emissiveIntensity: 0.85, envMapIntensity: 0.44 });

      // 1) 落地胫骨足掌 + 骨盆 + 脊柱
      for (const s of [-1, 1]) {
        g.add(pbrPart(cylGeo(0.032, 0.028, 0.32, 6), boneMat, 0.085 * s, 0.20, 0));
        g.add(pbrPart(sphGeo(0.042), boneShade, 0.085 * s, 0.22, 0.01));
        g.add(pbrPart(boxGeo(0.075, 0.045, 0.13), boneShade, 0.085 * s, 0.045, 0.025));
      }
      g.add(pbrPart(boxGeo(0.20, 0.09, 0.12), boneShade, 0, 0.38, 0));
      g.add(pbrPart(cylGeo(0.045, 0.052, 0.38, 8), boneShade, 0, 0.58, -0.02));
      // 4 层立体环绕肋骨 + 锁骨
      for (let i = 0; i < 4; i++) {
        const w = 0.23 - i * 0.016;
        g.add(pbrPart(torusGeo(w * 0.52, 0.018, 6, 12, Math.PI * 1.45), boneMat, 0, 0.48 + i * 0.078, 0.02, Math.PI / 2, 0, -Math.PI * 0.225));
      }
      g.add(pbrPart(boxGeo(0.042, 0.24, 0.032), boneMat, 0, 0.59, 0.105)); // 胸骨柄

      // 2) 骷髅颅首 + 冥翠荧光眼窝 + 锯齿古铜颅冠头盔
      g.add(pbrPart(sphGeo(0.132), boneMat, 0, 0.90, 0));
      g.add(pbrPart(boxGeo(0.12, 0.068, 0.10), boneShade, 0, 0.81, 0.055)); // 下颌骨
      for (const s of [-1, 1]) {
        g.add(pbrPart(sphGeo(0.030), eyeGlow, 0.048 * s, 0.91, 0.115));
      }
      // 颅冠王盔（古铜冠箍 + 5 枚锋利王冠尖刺 + 鼻梁铁护）
      g.add(pbrPart(torusGeo(0.134, 0.022, 6, 14), bronzeMat, 0, 0.97, 0, Math.PI / 2, 0, 0));
      g.add(pbrPart(sphGeo(0.128), ironMat, 0, 0.985, -0.01));
      g.add(pbrPart(boxGeo(0.028, 0.11, 0.035), bronzeMat, 0, 0.94, 0.13));
      for (let sp = 0; sp < 5; sp++) {
        const ang = (sp / 5) * Math.PI * 2;
        g.add(pbrPart(coneGeo(0.024, 0.105, 4), bronzeMat, Math.sin(ang) * 0.125, 1.045, Math.cos(ang) * 0.125, Math.cos(ang) * 0.22, 0, -Math.sin(ang) * 0.22));
      }

      // 3) 骨臂 + 古墓弯刃钢剑
      g.add(pbrPart(cylGeo(0.026, 0.024, 0.36, 6), boneMat, 0.20, 0.62, 0.02, 0, 0, 0.52));
      g.add(pbrPart(sphGeo(0.045), bronzeMat, 0.19, 0.74, 0));
      g.add(pbrPart(boxGeo(0.035, 0.035, 0.18), bronzeMat, 0.32, 0.56, 0.10, 0.18, 0, -0.10));
      g.add(pbrPart(boxGeo(0.028, 0.44, 0.075), bladeMat, 0.34, 0.78, 0.15, 0.18, 0, -0.10));
      g.add(pbrPart(coneGeo(0.040, 0.12, 4), bladeMat, 0.355, 1.04, 0.20, 0.18, Math.PI / 4, -0.10));

      // 4) 浮雕骨肋纹圆盾（古铜圆盾 + 铆钉铁框 + 4 道骨肋放射浮雕 + 中央圆脐）
      const buckler = new THREE.Group();
      buckler.position.set(-0.24, 0.57, 0.10);
      buckler.rotation.set(0, 0.28, 0);
      buckler.add(pbrPart(cylGeo(0.185, 0.185, 0.036, 14), bronzeMat, 0, 0, 0, 0, 0, Math.PI / 2));
      buckler.add(pbrPart(torusGeo(0.185, 0.020, 6, 16), ironMat, -0.01, 0, 0, 0, Math.PI / 2, 0));
      for (let r = 0; r < 4; r++) {
        const ra = (r / 4) * Math.PI;
        buckler.add(pbrPart(boxGeo(0.048, 0.31, 0.024), boneMat, -0.014, 0, 0, ra, 0, 0));
      }
      buckler.add(pbrPart(sphGeo(0.056), ironMat, -0.032, 0, 0));
      g.add(buckler);
      break;
    }
    case 'orc': {
      // 收藏级兽人狂战士雕塑：锻钢缺口重战斧 + 角饰重铁肩甲 + 獠牙战盔与铜钉战裙（100% cachedGeo）
      const skinMat   = P(0x78984e, { roughness: 0.68, metalness: 0.04, emissive: 0x2a3c1a, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
      const skinDark  = P(0x64823e, { roughness: 0.72, metalness: 0.04, emissive: 0x2c3e1c, emissiveIntensity: 0.46, envMapIntensity: 0.38 });
      const ironMat   = P(0x8a96a8, { roughness: 0.36, metalness: 0.58, emissive: 0x2c384c, emissiveIntensity: 0.40, envMapIntensity: 0.46 });
      const bladeHi   = P(0xdce6f4, { roughness: 0.24, metalness: 0.66, emissive: 0x2c3c54, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
      const brassMat  = P(0xdeb046, { roughness: 0.30, metalness: 0.66, emissive: 0x48300e, emissiveIntensity: 0.36, envMapIntensity: 0.45 });
      const leatherM  = P(0x8a5e3a, { roughness: 0.72, metalness: 0.06, emissive: 0x422816, emissiveIntensity: 0.44, envMapIntensity: 0.38 });
      const tuskMat   = P(0xf5eed8, { roughness: 0.48, metalness: 0.05, emissive: 0x383226, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
      const eyeMat    = P(0xffd048, { roughness: 0.24, metalness: 0.12, emissive: 0xb45309, emissiveIntensity: 0.62, envMapIntensity: 0.44 });

      // 1) 粗壮铁靴腿 + 铜钉兽皮战裙腰带
      for (const s of [-1, 1]) {
        g.add(pbrPart(cylGeo(0.076, 0.068, 0.28, 8), skinDark, 0.105 * s, 0.19, 0));
        g.add(pbrPart(boxGeo(0.125, 0.085, 0.175), leatherM, 0.105 * s, 0.06, 0.025));
      }
      g.add(pbrPart(cylGeo(0.215, 0.255, 0.46, 10), skinMat, 0, 0.55, 0));
      g.add(pbrPart(cylGeo(0.252, 0.268, 0.10, 10), leatherM, 0, 0.37, 0));
      g.add(pbrPart(boxGeo(0.11, 0.095, 0.055), brassMat, 0, 0.37, 0.245)); // 粗犷铜腰扣
      g.add(pbrPart(boxGeo(0.08, 0.40, 0.28), leatherM, 0, 0.56, 0.02, 0, 0, 0.62)); // 斜挎皮带

      // 2) 狰狞兽人首级（宽下颌 + 双曲象牙獠牙 + 炽金双目 + 铁眉环）
      g.add(pbrPart(sphGeo(0.158), skinMat, 0, 0.90, 0.02));
      g.add(pbrPart(boxGeo(0.21, 0.09, 0.13), skinDark, 0, 0.82, 0.10));
      g.add(pbrPart(boxGeo(0.20, 0.045, 0.12), skinDark, 0, 0.955, 0.10));
      for (const s of [-1, 1]) {
        g.add(pbrPart(coneGeo(0.028, 0.11, 6), tuskMat, 0.068 * s, 0.86, 0.165, 0.25, 0, -0.18 * s));
        g.add(pbrPart(sphGeo(0.024), eyeMat, 0.055 * s, 0.92, 0.15));
      }
      g.add(pbrPart(torusGeo(0.145, 0.018, 6, 12), ironMat, 0, 0.985, 0.01, Math.PI / 2, 0, 0));

      // 3) 非对称角饰重铁肩甲（左肩巨型双角铁肩甲 + 铜铆钉；右肩铁箍皮护肩）
      const pauldronL = pbrPart(sphGeo(0.148), ironMat, -0.255, 0.75, 0);
      pauldronL.scale.set(1.12, 0.86, 1.14); g.add(pauldronL);
      g.add(pbrPart(torusGeo(0.132, 0.020, 6, 12, Math.PI), brassMat, -0.265, 0.73, 0, 0, Math.PI / 2, 0.22));
      g.add(pbrPart(coneGeo(0.036, 0.17, 6), tuskMat, -0.32, 0.87, 0.05, 0.25, 0, 0.58));  // 肩甲前弯角
      g.add(pbrPart(coneGeo(0.032, 0.15, 6), tuskMat, -0.30, 0.85, -0.06, -0.25, 0, 0.52)); // 肩甲后弯角
      g.add(pbrPart(sphGeo(0.105), leatherM, 0.235, 0.73, 0));
      g.add(pbrPart(torusGeo(0.095, 0.016, 6, 10, Math.PI), ironMat, 0.242, 0.72, 0, 0, Math.PI / 2, -0.2));

      // 4) 锻钢缺口重战斧（粗木铁箍柄 + 厚重钢斧身 + 战损缺口刃 + 后尖刺）
      const axe = new THREE.Group();
      axe.position.set(0.32, 0.66, 0.10);
      axe.rotation.set(0.20, 0, -0.36);
      axe.add(pbrPart(cylGeo(0.030, 0.036, 0.78, 8), leatherM, 0, 0, 0));
      axe.add(pbrPart(sphGeo(0.044), brassMat, 0, -0.38, 0));
      axe.add(pbrPart(cylGeo(0.042, 0.042, 0.10, 8), brassMat, 0, 0.26, 0));
      // 锻钢主斧面（上下分片塑造清晰战损缺口轮廓） + 锐利亮钢刃缘 + 后尖锤刺
      axe.add(pbrPart(boxGeo(0.042, 0.13, 0.19), ironMat, 0, 0.34, 0.095));
      axe.add(pbrPart(boxGeo(0.042, 0.11, 0.17), ironMat, 0, 0.19, 0.085));
      axe.add(pbrPart(boxGeo(0.022, 0.13, 0.05), bladeHi, 0, 0.34, 0.195));
      axe.add(pbrPart(boxGeo(0.022, 0.11, 0.045), bladeHi, 0, 0.19, 0.175));
      axe.add(pbrPart(coneGeo(0.040, 0.14, 4), ironMat, 0, 0.27, -0.095, -Math.PI / 2, 0, 0));
      g.add(axe);
      break;
    }
    case 'ghost': {
      // 收藏级幽灵 / 怨灵雕塑：多层半透明灵能斗篷 + 荧光青白兜帽边沿 + 锐利灵爪与悬浮魂火（保留 anim.ghostMats，100% cachedGeo）
      const cloakCore = P(0xcceaff, {
        transparent: true, opacity: 0.76, depthWrite: false, roughness: 0.34, metalness: 0.06,
        emissive: 0x3b86be, emissiveIntensity: 0.66, envMapIntensity: 0.44, side: THREE.DoubleSide,
      });
      const cloakOuter = P(0xadd8fa, {
        transparent: true, opacity: 0.62, depthWrite: false, roughness: 0.40, metalness: 0.06,
        emissive: 0x3276ad, emissiveIntensity: 0.58, envMapIntensity: 0.42, side: THREE.DoubleSide,
      });
      const cowlRim = P(0x9cf7ff, {
        roughness: 0.22, metalness: 0.12,
        emissive: 0x38bdf8, emissiveIntensity: 0.96, envMapIntensity: 0.46,
      });
      const eyeMat = P(0xd8feff, {
        roughness: 0.18, metalness: 0.05,
        emissive: 0x7dd3fc, emissiveIntensity: 1.15, envMapIntensity: 0.46,
      });
      anim.ghostMats = [cloakCore, cloakOuter];

      // 1) 三层立体半透明灵能披风裙摆 + 4 缕飘曳幽灵尾焰（严格浮离 minY >= 0.05，半透明灵体关闭实心投射阴影）
      g.add(pbrPart(coneGeo(0.24, 0.74, 12), cloakCore, 0, 0.56, 0, 0, 0, 0, false));
      g.add(pbrPart(coneGeo(0.32, 0.56, 12), cloakOuter, 0, 0.48, -0.03, 0, 0, 0, false));
      g.add(pbrPart(cylGeo(0.18, 0.29, 0.24, 10), cloakOuter, 0, 0.76, -0.01, 0, 0, 0, false)); // 披肩灵衣上层
      g.add(pbrPart(torusGeo(0.20, 0.018, 6, 16), cowlRim, 0, 0.62, 0, Math.PI / 2, 0, 0)); // 灵能束腰光环
      const wisps = [
        [-0.16, 0.24,  0.08, 0.44, 0.12],
        [ 0.16, 0.23, -0.06, -0.42, -0.10],
        [ 0.00, 0.22, -0.18, 0.05, -0.42],
        [-0.08, 0.25,  0.16, 0.22, 0.34],
      ];
      for (const [wx, wy, wz, rz, rx] of wisps) {
        g.add(pbrPart(coneGeo(0.11, 0.34, 7), cloakOuter, wx, wy, wz, rx, 0, rz, false));
      }

      // 2) 深邃灵帽头罩 + 荧光青白发光帽沿（Cowl Rim）+ 炽亮幽蓝双目
      g.add(pbrPart(sphGeo(0.145), cloakCore, 0, 1.00, 0, 0, 0, 0, false));
      g.add(pbrPart(coneGeo(0.185, 0.30, 10), cloakOuter, 0, 1.11, -0.04, -0.32, 0, 0, false));
      g.add(pbrPart(torusGeo(0.148, 0.022, 8, 18, Math.PI * 1.48), cowlRim, 0, 1.00, 0.065, 0.16, 0, -Math.PI * 0.24));
      for (const s of [-1, 1]) {
        g.add(pbrPart(sphGeo(0.036), eyeMat, 0.055 * s, 1.01, 0.13));
      }

      // 3) 舒展幽灵袖袍 + 三趾荧光灵爪 + 环绕魂火晶粒
      for (const s of [-1, 1]) {
        g.add(pbrPart(coneGeo(0.075, 0.36, 7), cloakOuter, 0.24 * s, 0.75, 0.09, 0.28, 0, -0.88 * s, false));
        for (const spread of [-0.26, 0, 0.26]) {
          g.add(pbrPart(coneGeo(0.014, 0.11, 5), cowlRim, 0.36 * s + spread * 0.02, 0.67 + spread * 0.04, 0.18, 0.95, spread, -0.5 * s));
        }
        g.add(pbrPart(octGeo(0.032, 0), cowlRim, 0.32 * s, 0.98 + (s > 0 ? 0.06 : -0.04), -0.06));
      }
      break;
    }
    case 'dragon': {
      // 收藏级火山黑龙雕塑：黑曜绯鳞分层背棘冠 + 炽金熔岩胸喉裂纹 + 关节肋骨翼指与象牙翼拇爪 + 倒刺矛刃尾（100% cachedGeo）
      const scaleObs   = P(0x5e4a5b, { roughness: 0.46, metalness: 0.26, emissive: 0x482c3a, emissiveIntensity: 0.58, envMapIntensity: 0.44 });
      const scaleRidge = P(0x884a54, { roughness: 0.40, metalness: 0.34, emissive: 0x582832, emissiveIntensity: 0.56, envMapIntensity: 0.46 });
      const underBelly = P(0xaa6646, { roughness: 0.58, metalness: 0.14, emissive: 0x562a16, emissiveIntensity: 0.52, envMapIntensity: 0.42 });
      const moltenGlow = P(0xffa638, { roughness: 0.24, metalness: 0.10, emissive: 0xe85d0a, emissiveIntensity: 0.80, envMapIntensity: 0.44 });
      const wingMem    = P(0x963a44, { side: THREE.DoubleSide, roughness: 0.54, metalness: 0.10, emissive: 0x5c222a, emissiveIntensity: 0.56, envMapIntensity: 0.42 });
      const hornIvory  = P(0xeee2c6, { roughness: 0.44, metalness: 0.12, emissive: 0x3e3628, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
      const eyeAmber   = P(0xffe066, { roughness: 0.18, metalness: 0.10, emissive: 0xffa812, emissiveIntensity: 0.82, envMapIntensity: 0.44 });

      // 局部通用共享圆柱骨杆工具（复用单位高 cylGeo，零额外未共享几何体）
      const _upAxis = new THREE.Vector3(0, 1, 0);
      const addStrut = (parent, mat, ax, ay, az, bx, by, bz, rTop, rBot, cast = true) => {
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const len = Math.hypot(dx, dy, dz);
        if (len < 1e-4) return;
        const m = new THREE.Mesh(cylGeo(rTop, rBot, 1, 6), mat);
        m.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
        m.scale.set(1, len, 1);
        m.quaternion.setFromUnitVectors(_upAxis, new THREE.Vector3(dx / len, dy / len, dz / len));
        m.castShadow = cast;
        m.receiveShadow = false;
        parent.add(m);
      };

      // 1) 雄浑黑曜鳞躯干、分段铜腹甲与炽金熔岩胸喉裂纹（彻底消除暗部糊团）
      const torso = pbrPart(sphGeo(0.39), scaleObs, 0, 0.54, 0.02);
      torso.scale.set(0.96, 0.78, 1.40);
      const hump = pbrPart(sphGeo(0.28), scaleRidge, 0, 0.66, 0.25);
      hump.scale.set(1.10, 0.76, 0.82);
      const belly = pbrPart(sphGeo(0.33), underBelly, 0, 0.44, 0.08, 0, 0, 0, false);
      belly.scale.set(0.84, 0.58, 1.28);
      g.add(torso, hump, belly);

      // 胸腹分段鳞片 + 5 道炽金熔岩胸喉发光裂纹肋条
      for (let bi = 0; bi < 4; bi++) {
        const bz = -0.22 + bi * 0.17;
        const bw = 0.34 - Math.abs(bi - 1.5) * 0.04;
        g.add(pbrPart(boxGeo(bw, 0.055, 0.12), underBelly, 0, 0.34 + bi * 0.04, bz, -0.18 + bi * 0.08, 0, 0, false));
      }
      const magmaChest = [
        [0, 0.45, 0.535, 0.18,  0.024, 0.042,  0.26],
        [0, 0.53, 0.560, 0.20,  0.026, 0.042,  0.04],
        [0, 0.61, 0.545, 0.16,  0.024, 0.040, -0.22],
        [0, 0.75, 0.598, 0.11,  0.022, 0.034, -0.28],
        [0, 0.89, 0.694, 0.095, 0.020, 0.032, -0.32],
      ];
      for (const [fx, fy, fz, fw, fh, fd, rx] of magmaChest) {
        g.add(pbrPart(boxGeo(fw, fh, fd), moltenGlow, fx, fy, fz, rx, 0, 0, false));
      }
      // 胸骨中央熔岩纵裂心脉 + 两侧贴合胸甲的斜向熔岩肋纹（Wave 85 纵脉加厚防共面 Z-Fight）
      g.add(pbrPart(boxGeo(0.028, 0.17, 0.044), moltenGlow, 0, 0.53, 0.560, 0.04, 0, 0, false));
      for (const s of [-1, 1]) {
        g.add(
          pbrPart(boxGeo(0.14, 0.16, 0.22), scaleRidge, 0.17 * s, 0.56, 0.32, 0.16, -0.28 * s, 0.24 * s, false),
          pbrPart(boxGeo(0.095, 0.022, 0.036), moltenGlow, 0.155 * s, 0.53, 0.505, 0.08, -0.45 * s, 0.18 * s, false)
        );
      }

      // 2) S 曲鳞颈 + 雕塑级双角龙颅、张颌炽炎龙口与象牙獠牙
      g.add(
        pbrPart(sphGeo(0.175), scaleObs, 0, 0.74, 0.43),
        pbrPart(sphGeo(0.150), scaleObs, 0, 0.89, 0.55),
        pbrPart(sphGeo(0.132), scaleRidge, 0, 1.02, 0.64),
        // 龙颅 + 锥形吻脊 + 鼻孔棱
        pbrPart(boxGeo(0.25, 0.19, 0.32), scaleObs, 0, 1.11, 0.78),
        pbrPart(boxGeo(0.175, 0.125, 0.25), scaleRidge, 0, 1.10, 0.96),
        pbrPart(boxGeo(0.17, 0.072, 0.27), scaleObs, 0, 0.985, 0.88, 0.16, 0, 0),          // 下颌
        pbrPart(boxGeo(0.115, 0.032, 0.16), moltenGlow, 0, 1.032, 0.92, 0.08, 0, 0, false) // 龙口炽焰内膛
      );
      for (const s of [-1, 1]) {
        g.add(
          pbrPart(boxGeo(0.055, 0.038, 0.07), scaleRidge, 0.058 * s, 1.158, 1.045, 0, 0, 0, false),
          pbrPart(boxGeo(0.068, 0.034, 0.12), scaleRidge, 0.095 * s, 1.19, 0.86, 0.08, 0, -0.24 * s, false),
          pbrPart(sphGeo(0.042), eyeAmber, 0.096 * s, 1.152, 0.895, 0, 0, 0, false),
          // 象牙主冠角 + 侧颊护角 + 獠牙（Wave 93 强化 24m 剪影读感）
          pbrPart(coneGeo(0.056, 0.30, 6), hornIvory, 0.092 * s, 1.27, 0.64, -0.78, 0, -0.20 * s),
          pbrPart(coneGeo(0.034, 0.18, 5), hornIvory, 0.145 * s, 1.14, 0.66, -0.62, 0.20 * s, -0.68 * s, false),
          pbrPart(coneGeo(0.017, 0.068, 5), hornIvory, 0.058 * s, 1.045, 1.02, Math.PI, 0, 0, false),
          pbrPart(coneGeo(0.015, 0.054, 5), hornIvory, 0.050 * s, 1.018, 0.97, 0.18, 0, 0, false)
        );
      }

      // 3) 分层黑曜绯红背棘冠（10 枚沿颈背尾错落排布的棱形棘片 + 熔岩棘根）
      const dorsalCrest = [
        [0, 1.16, 0.60, -0.78, 0.028, 0.11, scaleRidge],
        [0, 1.05, 0.52, -0.70, 0.036, 0.14, scaleObs],
        [0, 0.93, 0.44, -0.72, 0.044, 0.18, scaleRidge],
        [0, 0.82, 0.26, -0.55, 0.050, 0.20, scaleObs],
        [0, 0.83, 0.06, -0.42, 0.052, 0.21, scaleRidge],
        [0, 0.79, -0.16, -0.48, 0.048, 0.19, scaleObs],
        [0, 0.71, -0.38, -0.60, 0.042, 0.17, scaleRidge],
        [0, 0.62, -0.62, -0.72, 0.036, 0.14, scaleObs],
        [0, 0.55, -0.88, -0.82, 0.030, 0.12, scaleRidge],
        [0, 0.52, -1.12, -0.90, 0.024, 0.10, scaleObs],
      ];
      for (let di = 0; di < dorsalCrest.length; di++) {
        const [dx, dy, dz, rx, r, h, mat] = dorsalCrest[di];
        g.add(pbrPart(coneGeo(r, h, 4), mat, dx, dy, dz, rx, 0, 0, false));
        if (di >= 2 && di <= 6) {
          g.add(pbrPart(octGeo(0.024), moltenGlow, dx, dy - 0.05, dz + 0.02, 0, 0, 0, false));
        }
      }

      // 4) 关节肋骨翼指 + 象牙翼拇爪 + 多瓣暗绯龙翼膜（完整保留 anim.wings 与 anim.wingBase）
      const mkWing = s => {
        const wing = new THREE.Group();
        wing.position.set(0.28 * s, 0.70, -0.02);
        const sh = [0, 0, 0];
        const wr = [0.40 * s, 0.36, -0.06];
        const f1 = [1.04 * s, 0.60, -0.18];
        const f2 = [0.88 * s, 0.24, -0.52];
        const f3 = [0.54 * s, 0.04, -0.66];
        const fl = [0.06 * s, -0.12, -0.34];

        // 翼肩肌球与肘腕关节
        wing.add(
          pbrPart(sphGeo(0.072), scaleRidge, sh[0], sh[1], sh[2]),
          pbrPart(sphGeo(0.056), scaleRidge, wr[0], wr[1], wr[2], 0, 0, 0, false),
          // 象牙翼拇爪（腕关节前上方翘起）
          pbrPart(coneGeo(0.032, 0.16, 5), hornIvory, wr[0] + 0.03 * s, wr[1] + 0.08, wr[2] + 0.05, 0.42, 0, -0.38 * s, false)
        );
        // 翼臂主梁 + 3 根放射状关节肋骨翼指
        addStrut(wing, scaleRidge, sh[0], sh[1], sh[2], wr[0], wr[1], wr[2], 0.036, 0.042);
        addStrut(wing, scaleRidge, wr[0], wr[1], wr[2], f1[0], f1[1], f1[2], 0.020, 0.034);
        addStrut(wing, scaleRidge, wr[0], wr[1], wr[2], f2[0], f2[1], f2[2], 0.017, 0.028);
        addStrut(wing, scaleRidge, wr[0], wr[1], wr[2], f3[0], f3[1], f3[2], 0.015, 0.024);
        // 翼膜炽金熔岩细脉
        addStrut(wing, moltenGlow, wr[0], wr[1] - 0.01, wr[2] - 0.02, (wr[0] + f2[0]) * 0.55, (wr[1] + f2[1]) * 0.52, (wr[2] + f2[2]) * 0.55, 0.008, 0.012, false);

        const memGeo = cachedGeo(`drg_wing_mem_v2_${s}`, () => {
          const bg = new THREE.BufferGeometry();
          // 左右翼对称绕序（s < 0 对调每三角形后两顶点），确保双翼膜法线一致朝上外侧
          const tri = (p0, p1, p2) => (s > 0 ? [...p0, ...p1, ...p2] : [...p0, ...p2, ...p1]);
          const v = new Float32Array([
            ...tri(wr, f1, f2), // 前外扇膜（腕 -> 翼指1 -> 翼指2）
            ...tri(wr, f2, f3), // 中扇膜（腕 -> 翼指2 -> 翼指3）
            ...tri(sh, wr, f3), // 内扇膜（肩 -> 腕 -> 翼指3）
            ...tri(sh, f3, fl), // 胁腹联膜（肩 -> 翼指3 -> 侧腹）
          ]);
          bg.setAttribute('position', new THREE.BufferAttribute(v, 3));
          bg.computeVertexNormals();
          return bg;
        });
        const mem = new THREE.Mesh(memGeo, wingMem);
        mem.castShadow = true;
        mem.receiveShadow = false;
        wing.add(mem);

        wing.rotation.z = 0.14 * s;
        g.add(wing);
        return wing;
      };
      anim.wings = [mkWing(-1), mkWing(1)];
      anim.wingBase = -0.14;

      // 5) 多段 S 曲龙尾 + 雕塑级倒刺矛刃尾尖
      g.add(
        pbrPart(cylGeo(0.085, 0.135, 0.48, 8), scaleObs, 0, 0.50, -0.62, -1.78, 0, 0),
        pbrPart(cylGeo(0.055, 0.085, 0.44, 7), scaleRidge, 0, 0.44, -0.98, -1.52, 0, 0),
        pbrPart(cylGeo(0.032, 0.054, 0.34, 6), scaleObs, 0, 0.47, -1.28, -1.36, 0, 0),
        // 倒刺黑曜矛刃尾尖（中央尖刃 + 两侧倒钩 + 炽金熔岩尾核）
        pbrPart(coneGeo(0.095, 0.28, 4), scaleRidge, 0, 0.52, -1.50, -1.42, 0, 0),
        pbrPart(octGeo(0.042), moltenGlow, 0, 0.50, -1.44, 0, 0, 0, false),
        pbrPart(coneGeo(0.046, 0.18, 4), hornIvory, -0.075, 0.50, -1.42, -1.85, 0.35, 0.65, false),
        pbrPart(coneGeo(0.046, 0.18, 4), hornIvory,  0.075, 0.50, -1.42, -1.85, -0.35, -0.65, false)
      );

      // 6) 四条落地龙肢与象牙三趾巨爪（缩放 1.3x 后依然严格 minY = 0）
      for (const [lx, lz, isFront] of [[-0.26, 0.24, true], [0.26, 0.24, true], [-0.27, -0.28, false], [0.27, -0.28, false]]) {
        const sx = Math.sign(lx);
        g.add(
          pbrPart(sphGeo(isFront ? 0.115 : 0.132), scaleObs, lx, 0.35, lz),
          pbrPart(cylGeo(0.074, 0.058, 0.28, 7), scaleRidge, lx, 0.19, lz + (isFront ? 0.02 : -0.02), isFront ? -0.10 : 0.12, 0, 0),
          pbrPart(boxGeo(0.13, 0.06, 0.15), scaleObs, lx, 0.04, lz + 0.04, 0, 0, 0, false)
        );
        for (const ci of [-1, 0, 1]) {
          g.add(pbrPart(coneGeo(0.018, 0.078, 4), hornIvory, lx + ci * 0.042, 0.026, lz + 0.135, Math.PI / 2 + 0.12, ci * 0.18 * sx, 0, false));
        }
      }
      g.scale.setScalar(1.3);
      break;
    }
    case 'goblin': {
      // 收藏级洞窟哥布林掠夺者雕塑：后掠长尖耳 + 锯齿缺口砍肉钢刀 + 铁脐橡木圆盾 + 斜挎皮质武装带与琥珀狡瞳（100% cachedGeo）
      const skinMat    = P(0x84ae54, { roughness: 0.62, metalness: 0.04, emissive: 0x2c3c1c, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
      const skinLight  = P(0xa0c46e, { roughness: 0.60, metalness: 0.04, emissive: 0x2e3f1e, emissiveIntensity: 0.30, envMapIntensity: 0.40 });
      const tunicMat   = P(0xa26f48, { roughness: 0.74, metalness: 0.04, emissive: 0x3a2618, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
      const leatherMat = P(0x885c3a, { roughness: 0.70, metalness: 0.06, emissive: 0x3c2718, emissiveIntensity: 0.40, envMapIntensity: 0.40 });
      const woodMat    = P(0xaa7b4c, { roughness: 0.72, metalness: 0.04, emissive: 0x362414, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
      const steelMat   = P(0xd6e2f2, { roughness: 0.24, metalness: 0.64, emissive: 0x283850, emissiveIntensity: 0.30, envMapIntensity: 0.46 });
      const ironMat    = P(0x8693a6, { roughness: 0.36, metalness: 0.56, emissive: 0x263246, emissiveIntensity: 0.32, envMapIntensity: 0.45 });
      const brassMat   = P(0xe4b246, { roughness: 0.30, metalness: 0.64, emissive: 0x382408, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
      const clothMat   = regCbTeam(P(side === 0 ? 0x346ec8 : 0xb83838, { roughness: 0.62, metalness: 0.06, emissive: side === 0 ? 0x163062 : 0x56161c, emissiveIntensity: 0.42, envMapIntensity: 0.40 }), side === 0 ? 0x346ec8 : 0xb83838, side === 0 ? 0x163062 : 0x56161c);
      const eyeAmber   = P(0xffe048, { roughness: 0.18, metalness: 0.10, emissive: 0xf59e0b, emissiveIntensity: 0.84, envMapIntensity: 0.44 });
      const toothMat   = P(0xf4ecd8, { roughness: 0.46, metalness: 0.04, envMapIntensity: 0.42 });

      // 1) 敏捷落地皮靴、屈膝双腿、阵营腰带与斜挎皮质武装带
      for (const s of [-1, 1]) {
        g.add(
          pbrPart(boxGeo(0.088, 0.072, 0.145), leatherMat, 0.105 * s, 0.040, 0.025),
          pbrPart(cylGeo(0.048, 0.044, 0.055, 7), leatherMat, 0.105 * s, 0.10, 0.005, 0, 0, 0, false),
          pbrPart(cylGeo(0.046, 0.038, 0.22, 7), skinMat, 0.105 * s, 0.22, 0, 0.08, 0, -0.06 * s)
        );
      }
      const gobClothHost = pbrPart(boxGeo(0.28, 0.11, 0.18), clothMat, 0, 0.34, 0);
      g.add(
        gobClothHost,
        pbrPart(boxGeo(0.295, 0.056, 0.195), leatherMat, 0, 0.39, 0.005, 0, 0, 0, false),
        pbrPart(boxGeo(0.068, 0.054, 0.034), brassMat, 0, 0.39, 0.108, 0, 0, 0, false), // 黄铜腰扣
        pbrPart(boxGeo(0.075, 0.085, 0.065), leatherMat, -0.155, 0.36, 0.04, 0, 0, 0.12, false), // 战利品皮囊
        // 微微前倾的掠夺者皮甲胸膛 + 双肩阵营战巾与前襟战徽带
        pbrPart(boxGeo(0.27, 0.28, 0.19), tunicMat, 0, 0.54, 0.02, 0.10, 0, 0),
        pbrPart(boxGeo(0.11, 0.12, 0.10), clothMat,  0.145, 0.62, 0.02, 0.08, 0, -0.22, false),
        pbrPart(boxGeo(0.10, 0.11, 0.10), clothMat, -0.145, 0.61, 0.02, 0.08, 0,  0.22, false),
        // 斜挎皮质武装带（前胸 + 后背 + 3 枚黄铜铆扣）
        pbrPart(boxGeo(0.062, 0.36, 0.032), leatherMat, 0, 0.55, 0.122, 0.10, 0, -0.68, false),
        pbrPart(boxGeo(0.062, 0.36, 0.032), leatherMat, 0, 0.54, -0.084, 0.10, 0, 0.68, false),
        pbrPart(boxGeo(0.046, 0.038, 0.028), brassMat, -0.07, 0.60, 0.134, 0.10, 0, -0.68, false),
        pbrPart(boxGeo(0.046, 0.038, 0.028), brassMat,  0.00, 0.55, 0.136, 0.10, 0, -0.68, false),
        pbrPart(boxGeo(0.046, 0.038, 0.028), brassMat,  0.07, 0.50, 0.138, 0.10, 0, -0.68, false)
      );

      // 2) 狡黠哥布林首级、后掠长尖耳、勾鼻、阵营战巾额带、琥珀亮眼与双枚獠齿
      g.add(
        pbrPart(sphGeo(0.142), skinMat, 0, 0.78, 0.055),
        pbrPart(boxGeo(0.14, 0.062, 0.11), skinLight, 0, 0.70, 0.105, 0, 0, 0, false),
        pbrPart(coneGeo(0.036, 0.115, 5), skinLight, 0, 0.765, 0.215, Math.PI * 0.56, 0, 0, false), // 鹰勾鼻
        pbrPart(torusGeo(0.138, 0.022, 6, 14), clothMat, 0, 0.855, 0.045, Math.PI / 2 + 0.14, 0, 0, false), // 阵营掠夺者额带
        pbrPart(boxGeo(0.058, 0.042, 0.024), ironMat, 0, 0.865, 0.178, 0.14, 0, 0, false) // 铁额牌
      );
      for (const s of [-1, 1]) {
        g.add(
          // 后掠长尖耳（哥布林标志剪影）
          pbrPart(coneGeo(0.046, 0.23, 5), skinMat, 0.195 * s, 0.805, 0.025, -0.26, -0.22 * s, -1.24 * s),
          pbrPart(coneGeo(0.026, 0.14, 4), skinLight, 0.185 * s, 0.80, 0.042, -0.26, -0.22 * s, -1.24 * s, false),
          // 怒眉、炽亮琥珀眼与下颌尖牙
          pbrPart(boxGeo(0.058, 0.022, 0.036), skinLight, 0.056 * s, 0.832, 0.168, 0, 0, -0.26 * s, false),
          pbrPart(sphGeo(0.028), eyeAmber, 0.054 * s, 0.798, 0.172, 0, 0, 0, false),
          pbrPart(coneGeo(0.012, 0.038, 4), toothMat, 0.036 * s, 0.715, 0.162, 0.12, 0, 0, false)
        );
      }
      g.add(pbrPart(torusGeo(0.024, 0.006, 5, 10), brassMat, -0.245, 0.785, 0.018, 0, 0.4, 0, false)); // 左耳铜环

      // 3) 右臂 + 缺口锯齿精钢掠夺砍刀
      g.add(
        pbrPart(cylGeo(0.044, 0.036, 0.28, 7), skinMat, 0.20, 0.56, 0.06, -0.35, 0, -0.45),
        pbrPart(cylGeo(0.042, 0.040, 0.075, 7), leatherMat, 0.255, 0.48, 0.12, -0.35, 0, -0.45, false),
        // 刀柄 + 护手 + 宽背锯齿缺口砍刀
        pbrPart(cylGeo(0.020, 0.020, 0.16, 6), leatherMat, 0.29, 0.46, 0.17, 0.48, 0, -0.18, false),
        pbrPart(sphGeo(0.028), brassMat, 0.275, 0.39, 0.135, 0, 0, 0, false),
        pbrPart(boxGeo(0.034, 0.034, 0.12), ironMat, 0.305, 0.535, 0.205, 0.48, 0, -0.18, false),
        pbrPart(boxGeo(0.024, 0.34, 0.115), steelMat, 0.335, 0.695, 0.295, 0.48, 0, -0.18),
        pbrPart(boxGeo(0.018, 0.11, 0.14), steelMat, 0.355, 0.855, 0.385, 0.48, 0, -0.18) // 宽刀首
      );
      // 刀背三枚锋利锯齿与缺口棱
      for (let ti = 0; ti < 3; ti++) {
        g.add(pbrPart(coneGeo(0.018, 0.055, 4), steelMat, 0.33 + ti * 0.010, 0.61 + ti * 0.088, 0.21 + ti * 0.046, -0.95, 0, -0.18, false));
      }

      // 4) 左臂 + 铁脐橡木掠夺圆盾（木盾面 + 精钢箍环 + 穹顶铁脐与4枚铆钉）
      g.add(
        pbrPart(cylGeo(0.042, 0.036, 0.26, 7), skinMat, -0.20, 0.55, 0.06, -0.25, 0, 0.42),
        pbrPart(cylGeo(0.040, 0.038, 0.070, 7), leatherMat, -0.245, 0.49, 0.12, -0.25, 0, 0.42, false)
      );
      const buckler = new THREE.Group();
      buckler.position.set(-0.275, 0.52, 0.185);
      buckler.rotation.set(0.10, -0.52, 0.12);
      buckler.add(
        pbrPart(cylGeo(0.195, 0.195, 0.036, 12), woodMat, 0, 0, 0, Math.PI / 2, 0, 0),
        pbrPart(boxGeo(0.355, 0.095, 0.042), clothMat, 0, 0, 0.004, 0, 0, 0.28, false), // 盾面阵营彩绘战纹带（cb-mode 实时同步）
        pbrPart(torusGeo(0.195, 0.018, 6, 16), steelMat, 0, 0, 0, 0, 0, 0, false),
        pbrPart(sphGeo(0.066), ironMat, 0, 0, 0.015, 0, 0, 0, false),
        pbrPart(coneGeo(0.022, 0.058, 5), brassMat, 0, 0, 0.085, Math.PI / 2, 0, 0, false)
      );
      for (let ri = 0; ri < 4; ri++) {
        const ra = (ri / 4) * Math.PI * 2 + Math.PI / 4;
        buckler.add(pbrPart(sphGeo(0.015), ironMat, Math.cos(ra) * 0.142, Math.sin(ra) * 0.142, 0.022, 0, 0, 0, false));
      }
      g.add(buckler);
      break;
    }
    case 'angel': {
      // 6 阶圣杯传奇奇迹兵种回退雕塑（PBR 校准，env <= 0.46，四向视角零压黑）
      const robeMat  = P(0xfaf7ef, { roughness: 0.58, metalness: 0.04, emissive: 0x1e1c16, emissiveIntensity: 0.16, envMapIntensity: 0.42 });
      const goldMat  = P(0xf8cf52, { roughness: 0.24, metalness: 0.68, emissive: 0xd97706, emissiveIntensity: 0.48, envMapIntensity: 0.46 });
      const sashMat  = regCbTeam(P(side === 0 ? 0x2d68d0 : 0xd43038, { roughness: 0.54, metalness: 0.08, emissive: side === 0 ? 0x163062 : 0x481018, emissiveIntensity: 0.26, envMapIntensity: 0.42 }), side === 0 ? 0x2d68d0 : 0xd43038, side === 0 ? 0x163062 : 0x481018);
      const skinMat  = P(SKIN,     { roughness: 0.64, metalness: 0.04, emissive: 0x1a120a, emissiveIntensity: 0.12, envMapIntensity: 0.40 });
      const haloMat  = P(0xffe670, { roughness: 0.20, metalness: 0.24, emissive: 0xfde047, emissiveIntensity: 1.05, envMapIntensity: 0.46 });
      const bladeMat = P(0xfff0a2, { roughness: 0.18, metalness: 0.30, emissive: 0xfde047, emissiveIntensity: 0.96, envMapIntensity: 0.46 });
      const wingMat  = P(0xfffbf0, { roughness: 0.48, metalness: 0.04, emissive: 0xfef3c7, emissiveIntensity: 0.30, side: THREE.DoubleSide, envMapIntensity: 0.44 });
      // 洁白战袍下摆 + 金甲胸甲
      g.add(pbrPart(coneGeo(0.32, 0.72, 10), robeMat, 0, 0.42, 0));
      g.add(pbrPart(cylGeo(0.18, 0.22, 0.46, 8), goldMat, 0, 0.88, 0));
      g.add(pbrPart(boxGeo(0.14, 0.36, 0.08), sashMat, 0, 0.46, 0.24)); // 皇室绯红腰带
      g.add(pbrPart(sphGeo(0.15), skinMat, 0, 1.24, 0));
      // 头顶悬浮圣光环
      g.add(pbrPart(torusGeo(0.17, 0.025, 8, 20), haloMat, 0, 1.48, 0, Math.PI / 2, 0, 0, false));
      // 双肩金甲与炽金光刃大剑
      g.add(pbrPart(sphGeo(0.10), goldMat, -0.22, 1.04, 0));
      g.add(pbrPart(sphGeo(0.10), goldMat,  0.22, 1.04, 0));
      g.add(pbrPart(boxGeo(0.055, 1.08, 0.10), bladeMat, 0.30, 1.18, 0.28, 0.28, 0, 0));
      g.add(pbrPart(boxGeo(0.24, 0.05, 0.06), goldMat, 0.30, 0.74, 0.14));
      // 舒展双层纯白圣光羽翼（战斗中自动扇动）
      const mkAngelWing = s => {
        const w = new THREE.Group();
        w.position.set(0.16 * s, 1.02, -0.14);
        w.add(
          pbrPart(boxGeo(0.76, 0.32, 0.04), wingMat, 0.36 * s, 0.22, -0.06, 0, 0, s * 0.42),
          pbrPart(boxGeo(0.58, 0.24, 0.04), wingMat, 0.26 * s, -0.04, -0.10, 0, 0, s * 0.15)
        );
        w.rotation.y = -s * 0.32;
        g.add(w);
        return w;
      };
      anim.wings = [mkAngelWing(-1), mkAngelWing(1)];
      anim.wingBase = 0.22;
      g.scale.setScalar(1.22);
      break;
    }
  }
  // Wave 88：全原语兵种阵营披风/战袍/护盾/战幡统一接入零 GC 实时 cb-mode 同步
  const bodyCbSync = _attachCbSync(null, g, unitCbEntries);
  g.userData.syncCbColor = () => { syncCbColor(); bodyCbSync(); };
  // 精锐形态：全系已内置专属皇室鎏金升级饰件，统一微放大增强视觉压迫感
  if (upgraded) {
    g.scale.multiplyScalar(1.07);
  }
  g.userData.type = type;
  g.userData.side = side;
  g.userData.anim = anim;
  return g;
}

// ---------- 英雄（收藏级双阵营骑马统帅雕塑：圣殿骑马统帅 / 暗影黑骑士领主，100% cachedGeo，minY=0） ----------
export function makeHero(faction = 'player') {
  const enemy = faction === 'enemy';
  const g = new THREE.Group();

  // PBR 材质校准：envMapIntensity <= 0.46, 四向视角暗像素零死角, 与 battle.flashHit 100% 兼容
  const horseCoat  = enemy
    ? P(0x625666, { roughness: 0.54, metalness: 0.14, emissive: 0x3a2e3e, emissiveIntensity: 0.54, envMapIntensity: 0.42 })
    : P(0xf4eee2, { roughness: 0.52, metalness: 0.04, emissive: 0x343028, emissiveIntensity: 0.24, envMapIntensity: 0.42 });
  const horseMane  = enemy
    ? P(0x8e3e4a, { roughness: 0.62, metalness: 0.10, emissive: 0x52202a, emissiveIntensity: 0.52, envMapIntensity: 0.40 })
    : P(0xe0d3b8, { roughness: 0.64, metalness: 0.04, emissive: 0x342c22, emissiveIntensity: 0.24, envMapIntensity: 0.40 });
  const hoofMat    = enemy
    ? P(0x7c6056, { roughness: 0.46, metalness: 0.34, emissive: 0x422820, emissiveIntensity: 0.44, envMapIntensity: 0.44 })
    : P(0x766e66, { roughness: 0.54, metalness: 0.16, emissive: 0x2c2824, emissiveIntensity: 0.30, envMapIntensity: 0.40 });
  const clothMat   = enemy
    ? P(0xba2c3a, { roughness: 0.54, metalness: 0.08, emissive: 0x5c1a22, emissiveIntensity: 0.48, envMapIntensity: 0.42, side: THREE.DoubleSide })
    : P(0x2d68d0, { roughness: 0.54, metalness: 0.08, emissive: 0x163062, emissiveIntensity: 0.32, envMapIntensity: 0.42, side: THREE.DoubleSide });
  const armorMat   = enemy
    ? P(0x747e92, { roughness: 0.32, metalness: 0.56, emissive: 0x323c52, emissiveIntensity: 0.48, envMapIntensity: 0.46 })
    : P(0xd8e2f2, { roughness: 0.24, metalness: 0.66, emissive: 0x26344a, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const trimMat    = enemy
    ? P(0xdc9d46, { roughness: 0.28, metalness: 0.64, emissive: 0x58360e, emissiveIntensity: 0.38, envMapIntensity: 0.46 })
    : P(0xf6cc52, { roughness: 0.25, metalness: 0.68, emissive: 0x623e04, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const leatherMat = P(enemy ? 0x7c523e : 0x906038, { roughness: 0.70, metalness: 0.06, emissive: 0x3e2618, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
  const accentGlow = enemy
    ? P(0xff6b38, { roughness: 0.20, metalness: 0.12, emissive: 0xf43f5e, emissiveIntensity: 0.84, envMapIntensity: 0.46 })
    : P(0xfff0a8, { roughness: 0.20, metalness: 0.46, emissive: 0xe69e18, emissiveIntensity: 0.56, envMapIntensity: 0.46 });
  const plumeOrHorn = enemy
    ? P(0xeee4cc, { roughness: 0.40, metalness: 0.10, emissive: 0x383228, emissiveIntensity: 0.30, envMapIntensity: 0.44 })
    : P(0xe42e34, { roughness: 0.54, metalness: 0.06, emissive: 0x441016, emissiveIntensity: 0.30, envMapIntensity: 0.40 });
  const visorDark  = P(0x4c5b70, { roughness: 0.38, metalness: 0.44, emissive: 0x2a3648, emissiveIntensity: 0.42, envMapIntensity: 0.40 });

  // 1) 收藏级披甲战马（严格 minY = 0，完整保留 legs 四肢摆动节点数组与 +Z 正前方朝向）
  const horse = new THREE.Group();
  const hBody = pbrPart(sphGeo(0.32), horseCoat, 0, 0.61, 0);
  hBody.scale.set(0.96, 0.84, 1.58);
  const hChest = pbrPart(sphGeo(0.245), horseCoat, 0, 0.63, 0.40);
  hChest.scale.set(0.92, 0.94, 1.04);
  const hNeck = pbrPart(cylGeo(0.095, 0.155, 0.46, 8), horseCoat, 0, 0.87, 0.49, 0.54, 0, 0);
  const hHead = pbrPart(boxGeo(0.155, 0.165, 0.34), horseCoat, 0, 1.06, 0.62, 0.36, 0, 0);
  const hMuzzle = pbrPart(boxGeo(0.115, 0.105, 0.13), horseCoat, 0, 0.99, 0.77, 0.36, 0, 0, false);
  horse.add(hBody, hChest, hNeck, hHead, hMuzzle);

  // 战马额甲面铠（Chamfron）、鎏金/青铜马笼头缰绳、战马双耳与眼睛
  horse.add(
    pbrPart(boxGeo(0.125, 0.048, 0.31), armorMat, 0, 1.115, 0.65, 0.36, 0, 0, false),
    pbrPart(boxGeo(0.042, 0.032, 0.28), trimMat,  0, 1.135, 0.66, 0.36, 0, 0, false),
    pbrPart(coneGeo(0.030, 0.115, 4), enemy ? plumeOrHorn : trimMat, 0, 1.175, 0.69, 0.72, 0, 0, false),
    // 缰绳鼻箍与颊带
    pbrPart(torusGeo(0.072, 0.012, 5, 12), trimMat, 0, 1.005, 0.735, 0.36, 0, 0, false),
    pbrPart(boxGeo(0.175, 0.022, 0.22), trimMat, 0, 1.045, 0.62, 0.36, 0, 0, false)
  );
  for (const s of [-1, 1]) {
    horse.add(
      pbrPart(coneGeo(0.036, 0.11, 5), horseCoat, 0.056 * s, 1.175, 0.52, -0.14, 0, -0.16 * s, false),
      pbrPart(sphGeo(0.022), enemy ? accentGlow : visorDark, 0.078 * s, 1.08, 0.66, 0, 0, 0, false),
      pbrPart(torusGeo(0.024, 0.007, 5, 10), trimMat, 0.078 * s, 0.99, 0.73, 0, Math.PI / 2, 0, false),
      // 鎏金/青铜缰绳（从马衔铁连至骑手鞍前）
      pbrPart(cylGeo(0.009, 0.009, 0.62, 5), trimMat, 0.115 * s, 0.96, 0.44, 1.48, 0.12 * s, 0, false)
    );
  }
  // 分层流动马鬃与蓬松双段马尾
  for (let mi = 0; mi < 4; mi++) {
    horse.add(pbrPart(boxGeo(0.068, 0.11, 0.13), horseMane, 0, 1.12 - mi * 0.095, 0.46 - mi * 0.055, 0.48, 0, 0, false));
  }
  horse.add(
    pbrPart(cylGeo(0.055, 0.072, 0.26, 7), horseMane, 0, 0.64, -0.54, -2.05, 0, 0),
    pbrPart(coneGeo(0.078, 0.34, 7), horseMane, 0, 0.44, -0.66, -2.45, 0, 0, false)
  );

  // 战马豪华马衣披挂（Caparison：胸垂布 + 两侧裙甲披挂 + 鎏金滚边 + 纹章徽饰）与高背马鞍
  horse.add(
    pbrPart(boxGeo(0.50, 0.36, 0.28), clothMat, 0, 0.56, 0.48, 0.12, 0, 0),
    pbrPart(boxGeo(0.52, 0.044, 0.30), trimMat, 0, 0.39, 0.50, 0.12, 0, 0, false),
    pbrPart(octGeo(0.062), trimMat, 0, 0.58, 0.635, 0, 0, 0, false), // 马胸纹章扣
    // 马鞍与前后鞍桥
    pbrPart(boxGeo(0.36, 0.09, 0.42), leatherMat, 0, 0.88, -0.02),
    pbrPart(boxGeo(0.34, 0.12, 0.075), trimMat, 0, 0.94, 0.17, -0.22, 0, 0, false),
    pbrPart(boxGeo(0.36, 0.15, 0.085), trimMat, 0, 0.96, -0.22, 0.24, 0, 0, false)
  );
  for (const s of [-1, 1]) {
    horse.add(
      pbrPart(boxGeo(0.048, 0.34, 0.86), clothMat, 0.295 * s, 0.57, -0.04),
      pbrPart(boxGeo(0.056, 0.042, 0.88), trimMat, 0.302 * s, 0.405, -0.04, 0, 0, 0, false),
      // 马鞍侧裙纹章（圣殿十字 / 暗影菱棘）
      pbrPart(boxGeo(0.026, 0.15, 0.042), trimMat, 0.326 * s, 0.59, -0.04, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.042, 0.14), trimMat, 0.326 * s, 0.61, -0.04, 0, 0, 0, false)
    );
    if (enemy) {
      // 暗影战马侧甲尖棘
      horse.add(
        pbrPart(boxGeo(0.062, 0.14, 0.24), armorMat, 0.29 * s, 0.68, 0.28, 0, 0.15 * s, 0, false),
        pbrPart(coneGeo(0.030, 0.12, 4), plumeOrHorn, 0.34 * s, 0.72, 0.34, 0.35, 0, -1.05 * s, false)
      );
    }
  }

  // 四条精准落地马腿（leg.y = 0.46, 蹄底 y = -0.46 -> 世界坐标严格 minY = 0.000）
  const legs = [];
  for (const [lx, lz] of [[-0.165, 0.33], [0.165, 0.33], [-0.165, -0.33], [0.165, -0.33]]) {
    const leg = new THREE.Group();
    leg.position.set(lx, 0.46, lz);
    leg.add(
      pbrPart(cylGeo(0.056, 0.042, 0.38, 7), horseCoat, 0, -0.19, 0),
      pbrPart(boxGeo(0.088, 0.085, 0.095), armorMat, 0, -0.22, 0.01, 0, 0, 0, false), // 护膝马甲
      pbrPart(cylGeo(0.046, 0.052, 0.08, 7), hoofMat, 0, -0.42, 0.005)                // 马蹄底面精确位于 -0.46
    );
    horse.add(leg);
    legs.push(leg);
  }
  g.add(horse);

  // 2) 骑马统帅身躯、护腿、多层肩甲与雕花胸甲
  g.add(
    pbrPart(cylGeo(0.155, 0.195, 0.44, 10), armorMat, 0, 1.13, -0.02),
    pbrPart(boxGeo(0.24, 0.15, 0.16), armorMat, 0, 1.24, 0.04),
    pbrPart(boxGeo(0.22, 0.052, 0.19), trimMat, 0, 1.00, -0.02, 0, 0, 0, false), // 统帅金带
    pbrPart(boxGeo(0.13, 0.22, 0.045), clothMat, 0, 0.96, 0.145, -0.18, 0, 0, false),
    // 胸前圣徽 / 熔岩徽印
    pbrPart(boxGeo(0.18, 0.036, 0.04), trimMat, 0, 1.24, 0.145, 0, 0, 0, false),
    pbrPart(boxGeo(0.040, 0.18, 0.04), trimMat, 0, 1.22, 0.145, 0, 0, 0, false),
    pbrPart(octGeo(0.042), accentGlow, 0, 1.24, 0.165, 0, 0, 0, false)
  );
  for (const s of [-1, 1]) {
    // 骑手披甲护腿与马镫
    g.add(
      pbrPart(cylGeo(0.058, 0.048, 0.34, 7), armorMat, 0.215 * s, 0.86, 0.02, -0.18, 0, 0.12 * s),
      pbrPart(boxGeo(0.085, 0.068, 0.14), trimMat, 0.235 * s, 0.69, 0.06, 0, 0, 0, false),
      // 多层重型肩甲（圣殿鎏金圆肩 / 暗影锯齿双刺肩甲）
      pbrPart(sphGeo(0.115), armorMat, 0.22 * s, 1.31, -0.02),
      pbrPart(torusGeo(0.105, 0.018, 6, 14), trimMat, 0.225 * s, 1.27, -0.02, Math.PI / 2, 0.28 * s, 0, false)
    );
    if (enemy) {
      g.add(
        pbrPart(coneGeo(0.042, 0.19, 4), armorMat, 0.285 * s, 1.40, -0.02, 0, 0, -0.58 * s),
        pbrPart(coneGeo(0.030, 0.14, 4), plumeOrHorn, 0.315 * s, 1.34, 0.04, 0.22, 0, -0.92 * s, false)
      );
    } else {
      g.add(
        pbrPart(boxGeo(0.036, 0.085, 0.14), trimMat, 0.24 * s, 1.38, -0.02, 0, 0, -0.22 * s, false),
        pbrPart(sphGeo(0.032), trimMat, 0.22 * s, 1.32, 0.085, 0, 0, 0, false)
      );
    }
  }

  // 3) 雕塑级战盔（圣殿羽冠鎏金大盔 / 暗影双角赤瞳魔盔）
  g.add(
    pbrPart(cylGeo(0.125, 0.132, 0.23, 10), armorMat, 0, 1.49, -0.01),
    pbrPart(sphGeo(0.128), armorMat, 0, 1.59, -0.01),
    pbrPart(torusGeo(0.132, 0.020, 6, 16), trimMat, 0, 1.56, -0.01, Math.PI / 2, 0, 0, false) // 盔冠箍
  );
  if (enemy) {
    // 暗影领主：尖棱面甲 + 炽红发光眼缝 + 外展双骨角
    g.add(
      pbrPart(boxGeo(0.18, 0.09, 0.09), armorMat, 0, 1.47, 0.105),
      pbrPart(boxGeo(0.145, 0.026, 0.042), accentGlow, 0, 1.515, 0.135, 0, 0, 0, false), // 炽红发光面甲缝
      pbrPart(boxGeo(0.036, 0.18, 0.22), trimMat, 0, 1.66, -0.02, 0, 0, 0, false)
    );
    for (const s of [-1, 1]) {
      g.add(
        pbrPart(coneGeo(0.042, 0.26, 6), plumeOrHorn, 0.155 * s, 1.66, -0.01, -0.22, 0, -0.78 * s),
        pbrPart(coneGeo(0.024, 0.14, 5), plumeOrHorn, 0.255 * s, 1.77, -0.04, -0.35, 0, -0.28 * s, false)
      );
    }
  } else {
    // 圣殿统帅：十字鎏金面甲格栅 + 高耸绯红三段羽毛大冠
    g.add(
      pbrPart(boxGeo(0.165, 0.026, 0.042), visorDark, 0, 1.515, 0.122, 0, 0, 0, false),
      pbrPart(boxGeo(0.034, 0.20, 0.055), trimMat, 0, 1.50, 0.125, 0, 0, 0, false),
      pbrPart(boxGeo(0.17, 0.032, 0.050), trimMat, 0, 1.48, 0.120, 0, 0, 0, false),
      // 三段舒展绯红羽冠
      pbrPart(coneGeo(0.056, 0.22, 6), plumeOrHorn, 0, 1.74, -0.03, -0.32, 0, 0),
      pbrPart(sphGeo(0.068), plumeOrHorn, 0, 1.72, -0.14),
      pbrPart(coneGeo(0.062, 0.24, 6), plumeOrHorn, 0, 1.61, -0.25, -2.25, 0, 0, false)
    );
  }

  // 4) 飘逸双扣统帅大披风（完整保留 anim.cape 随风摆动）
  const cape = new THREE.Group();
  cape.position.set(0, 1.32, -0.17);
  cape.rotation.x = 0.26;
  cape.add(
    pbrPart(planeGeo(0.42, 0.62), clothMat, 0, -0.30, -0.04, 0, 0, 0, false),
    pbrPart(boxGeo(0.43, 0.045, 0.022), trimMat, 0, -0.59, -0.04, 0, 0, 0, false)
  );
  g.add(cape);
  for (const s of [-1, 1]) {
    g.add(pbrPart(sphGeo(0.038), trimMat, 0.14 * s, 1.32, -0.13, 0, 0, 0, false));
  }

  // 5) 左臂 + 浮雕骑士盾（圣殿蓝金十字盾 / 暗影铁棘棱晶盾）
  g.add(pbrPart(cylGeo(0.048, 0.042, 0.30, 7), armorMat, -0.25, 1.15, 0.08, -0.45, 0, 0.22));
  const shield = new THREE.Group();
  shield.position.set(-0.31, 1.12, 0.21);
  shield.rotation.set(0.06, -0.42, 0.08);
  shield.add(
    pbrPart(boxGeo(0.30, 0.38, 0.045), clothMat, 0, 0.04, 0),
    pbrPart(coneGeo(0.16, 0.16, 4), clothMat, 0, -0.21, 0, Math.PI, Math.PI / 4, 0),
    pbrPart(boxGeo(0.325, 0.036, 0.056), trimMat, 0, 0.225, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.034, 0.39, 0.056), trimMat, -0.15, 0.04, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.034, 0.39, 0.056), trimMat,  0.15, 0.04, 0, 0, 0, 0, false)
  );
  if (enemy) {
    shield.add(
      pbrPart(octGeo(0.068), accentGlow, 0, 0.02, 0.042, 0, 0, 0, false),
      pbrPart(coneGeo(0.024, 0.095, 4), plumeOrHorn, 0, 0.18, 0.045, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.024, 0.095, 4), plumeOrHorn, 0, -0.14, 0.045, Math.PI / 2, 0, 0, false)
    );
  } else {
    shield.add(
      pbrPart(boxGeo(0.20, 0.042, 0.026), trimMat, 0, 0.07, 0.032, 0, 0, 0, false),
      pbrPart(boxGeo(0.044, 0.30, 0.026), trimMat, 0, 0.01, 0.032, 0, 0, 0, false),
      pbrPart(sphGeo(0.042), accentGlow, 0, 0.07, 0.044, 0, 0, 0, false)
    );
  }
  g.add(shield);

  // 6) 右臂 + 统帅战刃（圣殿辉光宽剑 / 暗影熔岩纹魔剑）
  g.add(pbrPart(cylGeo(0.050, 0.044, 0.30, 7), armorMat, 0.25, 1.20, 0.12, -0.82, 0, -0.22));
  const weapon = new THREE.Group();
  weapon.position.set(0.31, 1.24, 0.28);
  weapon.rotation.set(0.42, 0, -0.16);
  weapon.add(
    pbrPart(cylGeo(0.022, 0.022, 0.20, 6), leatherMat, 0, -0.08, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.038), trimMat, 0, -0.20, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.24, 0.044, 0.055), trimMat, 0, 0.03, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.078, 0.68, 0.026), enemy ? armorMat : accentGlow, 0, 0.39, 0),
    pbrPart(boxGeo(0.026, 0.60, 0.036), enemy ? accentGlow : trimMat, 0, 0.38, 0, 0, 0, 0, false), // 剑脊辉纹 / 熔岩魔脉
    pbrPart(coneGeo(0.048, 0.18, 4), enemy ? armorMat : accentGlow, 0, 0.81, 0, 0, Math.PI / 4, 0)
  );
  if (enemy) {
    weapon.add(
      pbrPart(coneGeo(0.028, 0.11, 4), trimMat, -0.13, 0.07, 0, 0, 0, 0.45, false),
      pbrPart(coneGeo(0.028, 0.11, 4), trimMat,  0.13, 0.07, 0, 0, 0, -0.45, false)
    );
  }
  g.add(weapon);

  // 7) 统帅战旗（完整保留 anim.flag）
  g.add(
    pbrPart(cylGeo(0.022, 0.022, 1.24, 6), leatherMat, -0.22, 1.38, -0.35),
    pbrPart(coneGeo(0.042, 0.14, 5), trimMat, -0.22, 2.04, -0.35, 0, 0, 0, false)
  );
  const flag = new THREE.Group();
  flag.position.set(-0.22, 1.82, -0.35);
  const heroFlagMesh = pbrPart(planeGeo(0.46, 0.28), clothMat, 0.23, 0, 0, 0, 0, 0, false);
  flag.add(
    heroFlagMesh,
    pbrPart(boxGeo(0.46, 0.028, 0.014), trimMat, 0.23,  0.13, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.46, 0.028, 0.014), trimMat, 0.23, -0.13, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.045), enemy ? accentGlow : trimMat, 0.22, 0, 0.012, 0, 0, 0, false)
  );
  g.add(flag);

  g.userData.type = enemy ? 'hero_enemy' : 'hero_player';
  g.userData.side = enemy ? 1 : 0;
  g.userData.anim = { legs, cape, flag };
  const heroCbEntries = [
    { mat: clothMat, stdCol: enemy ? 0xba2c3a : 0x2d68d0, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x5c1a22 : 0x163062, cbEm: enemy ? 0x5c2400 : 0x185078 },
  ];
  if (!enemy) {
    heroCbEntries.push({ mat: plumeOrHorn, stdCol: 0xe42e34, cbCol: 0xd55e00, stdEm: 0x441016, cbEm: 0x622600 });
  }
  _attachCbSync(heroFlagMesh, g, heroCbEntries);
  return g;
}

// ---------- 城堡（PBR 全时段月光校准版：100% cachedGeo、envMapIntensity <= 0.48、Noon/Dusk/Midnight 全视角 0% 发黑、minY = 0） ----------
export function makeCastle(faction = 'player') {
  const enemy = faction === 'enemy';
  const wallMat = P(enemy ? 0x8e847c : 0xc6beb0, {
    roughness: 0.80, metalness: 0.06,
    emissive: enemy ? 0x2a2422 : 0x262420, emissiveIntensity: enemy ? 0.36 : 0.24, envMapIntensity: 0.44,
  });
  const roofMat = P(enemy ? 0xb42e36 : 0x3b72c8, {
    roughness: 0.52, metalness: 0.14,
    emissive: enemy ? 0x4a1218 : 0x142c5c, emissiveIntensity: enemy ? 0.44 : 0.36, envMapIntensity: 0.46,
  });
  const gateMat = P(0x7c5534, {
    roughness: 0.78, metalness: 0.06,
    emissive: 0x2c1c0e, emissiveIntensity: 0.34, envMapIntensity: 0.42,
  });
  const poleMat = P(0xa88248, {
    roughness: 0.46, metalness: 0.34,
    emissive: 0x38280e, emissiveIntensity: 0.24, envMapIntensity: 0.46,
  });
  const goldMat = P(0xf2c446, {
    roughness: 0.26, metalness: 0.66,
    emissive: 0x6b4800, emissiveIntensity: 0.26, envMapIntensity: 0.48,
  });
  const winMat = P(enemy ? 0xff7a42 : 0xffdf78, {
    roughness: 0.22, metalness: 0.10,
    emissive: enemy ? 0xee4418 : 0xffaa24, emissiveIntensity: 0.96, envMapIntensity: 0.46,
  });
  const flagMat = P(enemy ? 0xd2323c : 0x3b82f6, {
    roughness: 0.56, metalness: 0.10,
    emissive: enemy ? 0x521218 : 0x163472, emissiveIntensity: 0.42, envMapIntensity: 0.45, side: THREE.DoubleSide,
  });
  const g = new THREE.Group();
  g.add(pbrPart(boxGeo(2.6, 1.1, 2.6), wallMat, 0, 0.55, 0));
  // 城垛
  for (let i = -1; i <= 1; i++) {
    g.add(
      pbrPart(boxGeo(0.3, 0.25, 0.15), wallMat, i * 0.8, 1.22,  1.28),
      pbrPart(boxGeo(0.3, 0.25, 0.15), wallMat, i * 0.8, 1.22, -1.28),
      pbrPart(boxGeo(0.15, 0.25, 0.3), wallMat,  1.28, 1.22, i * 0.8),
      pbrPart(boxGeo(0.15, 0.25, 0.3), wallMat, -1.28, 1.22, i * 0.8)
    );
  }
  g.add(
    pbrPart(boxGeo(1.3, 1.7, 1.3), wallMat, 0, 1.4, 0),
    pbrPart(coneGeo(1.05, 0.8, 4), roofMat, 0, 2.65, 0)
  );
  [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]].forEach(([x, z]) => {
    g.add(
      pbrPart(cylGeo(0.34, 0.38, 1.9, 10), wallMat, x, 0.95, z),
      pbrPart(coneGeo(0.45, 0.6, 10), roofMat, x, 2.2, z),
      pbrPart(octGeo(0.065), goldMat, x, 2.54, z, 0, 0, 0, false)
    );
  });
  g.add(
    pbrPart(boxGeo(0.6, 0.7, 0.15), gateMat, 0, 0.35, 1.32),
    pbrPart(boxGeo(0.68, 0.06, 0.18), goldMat, 0, 0.72, 1.32, 0, 0, 0, false)
  );
  // 发光窗（夜间更亮）
  const win1 = pbrPart(boxGeo(0.18, 0.24, 0.05), winMat, -0.3, 1.5, 0.66, 0, 0, 0, false);
  const win2 = pbrPart(boxGeo(0.18, 0.24, 0.05), winMat,  0.3, 1.5, 0.66, 0, 0, 0, false);
  win1.userData.lamp = win2.userData.lamp = true;
  g.add(win1, win2);
  g.add(pbrPart(cylGeo(0.02, 0.02, 1.0, 8), poleMat, 0, 3.4, 0, 0, 0, 0, false));
  const flag = pbrPart(planeGeo(0.5, 0.3), flagMat, 0.27, 3.7, 0, 0, 0, 0, false);
  g.add(flag);
  g.userData.flag = flag;
  _attachCbSync(flag, g, [
    { mat: flagMat, stdCol: enemy ? 0xd2323c : 0x3b82f6, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x521218 : 0x163472, cbEm: enemy ? 0x6e2c00 : 0x1c5680 },
    { mat: roofMat, stdCol: enemy ? 0xb42e36 : 0x3b72c8, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x4a1218 : 0x142c5c, cbEm: enemy ? 0x6a2800 : 0x1a5078 },
  ]);
  return g;
}

// ---------- 博物馆级大地图资源矿场（金矿/伐木场/采石矿：全共享 cachedGeo，maxEnv <= 0.48，dark < 12%，minY = 0） ----------
export function makeMine(kind) {
  const g = new THREE.Group();
  const oakMat   = P(0x90643a, { roughness: 0.78, metalness: 0.04, emissive: 0x402a16, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
  const oakLight = P(0xaa7b4c, { roughness: 0.74, metalness: 0.04, emissive: 0x3c2816, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
  const oakDark  = P(0x7c5432, { roughness: 0.80, metalness: 0.04, emissive: 0x442c18, emissiveIntensity: 0.46, envMapIntensity: 0.40 });
  const ironMat  = P(0x6c7a8e, { roughness: 0.34, metalness: 0.56, emissive: 0x28364a, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const steelMat = P(0xc8d8eb, { roughness: 0.22, metalness: 0.62, emissive: 0x202c3e, emissiveIntensity: 0.18, envMapIntensity: 0.48 });
  const brassMat = P(0xf2c144, { roughness: 0.26, metalness: 0.68, emissive: 0x6b4800, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const lampMat  = P(0xffe07d, { roughness: 0.24, metalness: 0.12, emissive: 0xffa624, emissiveIntensity: 0.96, envMapIntensity: 0.46 });

  const addPortalLantern = (x, y, z, rotY = 0) => {
    const lGrp = new THREE.Group();
    lGrp.position.set(x, y, z);
    lGrp.rotation.y = rotY;
    lGrp.add(
      pbrPart(boxGeo(0.036, 0.034, 0.14), ironMat, 0, 0.075, 0.045, 0, 0, 0, false),
      pbrPart(torusGeo(0.020, 0.006, 5, 10), brassMat, 0, 0.062, 0.095, 0, Math.PI / 2, 0, false),
      pbrPart(coneGeo(0.066, 0.054, 6), brassMat, 0, 0.036, 0.095, 0, 0, 0, false),
      pbrPart(torusGeo(0.056, 0.008, 5, 12), brassMat, 0, 0.012, 0.095, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.046, 0.008, 5, 12), brassMat, 0, -0.058, 0.095, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.044, 0.038, 6), brassMat, 0, -0.082, 0.095, Math.PI, 0, 0, false)
    );
    const core = pbrPart(octGeo(0.054), lampMat, 0, -0.022, 0.095, 0, 0, 0, false);
    core.userData.lamp = true;
    lGrp.add(core);
    g.add(lGrp);
  };
  const addRailTrack = (zStart, count = 4, step = 0.20) => {
    const len = count * step + 0.14;
    const zMid = zStart + (count - 1) * step * 0.5;
    for (let i = 0; i < count; i++) {
      g.add(pbrPart(boxGeo(0.48, 0.032, 0.068), oakDark, 0, 0.016, zStart + i * step, 0, 0, 0, false));
    }
    for (const rx of [-0.15, 0.15]) {
      g.add(pbrPart(boxGeo(0.032, 0.034, len), ironMat, rx, 0.044, zMid, 0, 0, 0, false));
    }
  };

  if (kind === 'sawmill' || kind === 'wood') {
    const roofMat   = P(0x906034, { roughness: 0.74, metalness: 0.05, emissive: 0x442816, emissiveIntensity: 0.44, envMapIntensity: 0.42 });
    const shingleB  = P(0xa26e3d, { roughness: 0.72, metalness: 0.05, emissive: 0x422816, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
    const barkWarm  = P(0xa27244, { roughness: 0.80, metalness: 0.03, emissive: 0x402816, emissiveIntensity: 0.40, envMapIntensity: 0.40 });
    const heartwood = P(0xead6ae, { roughness: 0.74, metalness: 0.02, emissive: 0x3c2e1c, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const doorDark  = P(0x6e4e34, { roughness: 0.82, metalness: 0.04, emissive: 0x4a2c14, emissiveIntensity: 0.46, envMapIntensity: 0.38 });
    // 1) 伐木工坊主屋 + 四角重木立柱 + 叠瓦斜坡屋顶（含木瓦楞与鎏金脊饰）
    g.add(
      pbrPart(boxGeo(1.16, 0.08, 0.96), oakDark, 0, 0.04, -0.04),
      pbrPart(boxGeo(1.12, 0.68, 0.90), oakMat, 0, 0.40, -0.04),
      pbrPart(boxGeo(0.42, 0.50, 0.10), doorDark, 0, 0.29, 0.42),
      pbrPart(boxGeo(0.48, 0.06, 0.12), oakDark, 0, 0.56, 0.42, 0, 0, 0, false),
      // 倾斜木瓦屋顶 + 三层交错屋瓦条 + 屋脊重木梁与鎏金脊冠
      pbrPart(boxGeo(1.36, 0.09, 1.14), roofMat, 0, 0.82, -0.04, 0, 0, 0.12),
      pbrPart(boxGeo(1.38, 0.036, 0.28), shingleB, 0, 0.875, -0.34, 0, 0, 0.12, false),
      pbrPart(boxGeo(1.38, 0.036, 0.28), shingleB, 0, 0.875,  0.00, 0, 0, 0.12, false),
      pbrPart(boxGeo(1.38, 0.036, 0.28), shingleB, 0, 0.875,  0.34, 0, 0, 0.12, false),
      pbrPart(boxGeo(0.11, 0.09, 1.18), oakDark, 0.62, 0.91, -0.04, 0, 0, 0, false),
      pbrPart(boxGeo(0.06, 0.045, 1.20), brassMat, 0.62, 0.96, -0.04, 0, 0, 0, false),
      pbrPart(octGeo(0.044), brassMat, 0.62, 0.985,  0.54, 0, 0, 0, false),
      pbrPart(octGeo(0.044), brassMat, 0.62, 0.985, -0.62, 0, 0, 0, false)
    );
    for (const [px, pz] of [[-0.56, -0.49], [0.56, -0.49], [-0.56, 0.41], [0.56, 0.41]]) {
      g.add(
        pbrPart(boxGeo(0.10, 0.74, 0.10), oakDark, px, 0.37, pz),
        pbrPart(boxGeo(0.115, 0.07, 0.115), ironMat, px, 0.08, pz, 0, 0, 0, false)
      );
    }
    addPortalLantern(0.32, 0.60, 0.44, 0);
    addPortalLantern(-0.32, 0.60, 0.44, 0);
    const sawWin = pbrPart(boxGeo(0.035, 0.22, 0.24), lampMat, -0.57, 0.46, -0.04, 0, 0, 0, false);
    sawWin.userData.lamp = true;
    g.add(
      sawWin,
      pbrPart(boxGeo(0.048, 0.032, 0.28), oakDark, -0.575, 0.58, -0.04, 0, 0, 0, false),
      pbrPart(boxGeo(0.048, 0.032, 0.28), brassMat, -0.575, 0.34, -0.04, 0, 0, 0, false)
    );
    addRailTrack(0.48, 3, 0.20);

    // 2) 右侧水力木制大锯轮（g.userData.wheel 完整保留）+ 前侧精钢圆形齿锯木工锯台
    const wheel = new THREE.Group();
    wheel.position.set(0.64, 0.36, -0.04);
    wheel.add(
      pbrPart(torusGeo(0.30, 0.048, 8, 16), oakDark, 0, 0, 0, 0, Math.PI / 2, 0),
      pbrPart(torusGeo(0.335, 0.018, 6, 16), ironMat, 0, 0, 0, 0, Math.PI / 2, 0, false),
      pbrPart(cylGeo(0.068, 0.068, 0.14, 10), ironMat, 0, 0, 0, 0, 0, Math.PI / 2, false),
      pbrPart(octGeo(0.042), brassMat, 0.08, 0, 0, 0, 0, 0, false)
    );
    for (let wi = 0; wi < 4; wi++) {
      const wa = (wi / 4) * Math.PI;
      wheel.add(
        pbrPart(boxGeo(0.042 + wi * 0.002, 0.58, 0.036), oakLight, 0, 0, 0, wa, 0, 0, false),
        pbrPart(sphGeo(0.018), brassMat, 0.036, Math.sin(wa) * 0.28, Math.cos(wa) * 0.28, 0, 0, 0, false),
        pbrPart(sphGeo(0.018), brassMat, 0.036, -Math.sin(wa) * 0.28, -Math.cos(wa) * 0.28, 0, 0, 0, false)
      );
    }
    for (let pi = 0; pi < 8; pi++) {
      const pa = (pi / 8) * Math.PI * 2;
      wheel.add(pbrPart(boxGeo(0.11, 0.028, 0.072), oakMat, 0, Math.sin(pa) * 0.31, Math.cos(pa) * 0.31, pa, 0, 0, false));
    }
    g.add(wheel);
    g.userData.wheel = wheel;

    // 户外精钢圆锯机台（精钢锯片 + 8 枚锯齿 + 锯马架 + 正在锯切的半开橡木板）
    const sawBench = new THREE.Group();
    sawBench.position.set(0.56, 0, 0.56);
    sawBench.add(
      pbrPart(boxGeo(0.36, 0.05, 0.24), oakDark, 0, 0.26, 0),
      pbrPart(boxGeo(0.048, 0.26, 0.048), oakMat, -0.14, 0.13, -0.09),
      pbrPart(boxGeo(0.048, 0.26, 0.048), oakMat,  0.14, 0.13, -0.09),
      pbrPart(boxGeo(0.048, 0.26, 0.048), oakMat, -0.14, 0.13,  0.09),
      pbrPart(boxGeo(0.048, 0.26, 0.048), oakMat,  0.14, 0.13,  0.09),
      pbrPart(cylGeo(0.135, 0.135, 0.016, 16), steelMat, 0, 0.31, 0, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.036, 0.036, 0.034, 8), brassMat, 0, 0.31, 0, Math.PI / 2, 0, 0, false),
      pbrPart(boxGeo(0.38, 0.042, 0.085), heartwood, 0.02, 0.305, 0.055, 0, 0, 0, false)
    );
    for (let si = 0; si < 8; si++) {
      const sa = (si / 8) * Math.PI * 2;
      sawBench.add(pbrPart(boxGeo(0.024, 0.034, 0.014), steelMat, Math.cos(sa) * 0.138, 0.31 + Math.sin(sa) * 0.138, 0, 0, 0, sa + 0.3, false));
    }
    g.add(sawBench);

    // 3) 左侧铁箍原木垛 + 齐整码放刨光橡木方料捆
    for (const [lx, ly, lz] of [[-0.78, 0.11, 0.24], [-0.78, 0.11, 0.48], [-0.78, 0.30, 0.36]]) {
      g.add(
        pbrPart(cylGeo(0.105, 0.105, 0.84, 8), barkWarm, lx, ly, lz, 0, 0, Math.PI / 2),
        pbrPart(cylGeo(0.082, 0.082, 0.855, 8), heartwood, lx, ly, lz, 0, 0, Math.PI / 2, false)
      );
    }
    for (const sx of [-0.96, -0.60]) {
      const strap = pbrPart(torusGeo(0.205, 0.013, 5, 14), ironMat, sx, 0.212, 0.36, 0, Math.PI / 2, 0, false);
      strap.scale.set(1.14, 0.94, 1);
      g.add(strap);
    }
    // 齐整刨光橡木板束（垫枕木精准贴地 y = 0 + 锻铁捆扎带）
    for (let bi = 0; bi < 3; bi++) {
      g.add(pbrPart(boxGeo(0.56, 0.056, 0.24), bi % 2 ? heartwood : oakLight, -0.78, 0.030 + bi * 0.062, -0.18));
    }
    for (const bx of [-0.92, -0.64]) {
      g.add(
        pbrPart(boxGeo(0.034, 0.20, 0.26), ironMat, bx, 0.10, -0.18, 0, 0, 0, false),
        pbrPart(octGeo(0.018), brassMat, bx, 0.205, -0.18, 0, 0, 0, false)
      );
    }
  } else {
    const isGold = kind === 'gold';
    const rockMain   = P(isGold ? 0x8a7d66 : 0x747e90, { roughness: 0.82, metalness: 0.08, emissive: isGold ? 0x3a3020 : 0x2a3444, emissiveIntensity: isGold ? 0.40 : 0.38, envMapIntensity: 0.42 });
    const rockSub    = P(isGold ? 0x9e8f72 : 0x8892a4, { roughness: 0.78, metalness: 0.12, emissive: isGold ? 0x362d1e : 0x283242, emissiveIntensity: isGold ? 0.36 : 0.34, envMapIntensity: 0.44 });
    const portalDark = P(isGold ? 0x5f4e3e : 0x566070, { roughness: 0.84, metalness: 0.06, emissive: isGold ? 0x4e3216 : 0x263c5a, emissiveIntensity: isGold ? 0.48 : 0.44, envMapIntensity: 0.38 });
    const oreMat = isGold
      ? P(0xf7ca44, { roughness: 0.22, metalness: 0.68, emissive: 0x785000, emissiveIntensity: 0.34, envMapIntensity: 0.48 })
      : P(0x60a5fa, { roughness: 0.18, metalness: 0.42, emissive: 0x1d4ed8, emissiveIntensity: 0.42, envMapIntensity: 0.48 });
    const pyriteMat  = P(0xf3cf72, { roughness: 0.20, metalness: 0.70, emissive: 0x6b4c08, emissiveIntensity: 0.26, envMapIntensity: 0.48 });

    // 1) 山体矿洞岩壁 + 雕琢山脊岩簇 + 铁箍加固重木拱门框（4 枚锻铁转角螺栓加固板与黄铜铆钉，严控 minY = 0）
    g.add(
      pbrPart(boxGeo(1.24, 0.88, 1.00), rockMain, 0, 0.44, -0.22),
      pbrPart(dodecGeo(0.36), rockSub, -0.44, 0.56, -0.26, 0.2, 0.5, 0.1),
      pbrPart(dodecGeo(0.34), rockSub,  0.46, 0.55, -0.24, 0.4, 0.9, 0.2),
      pbrPart(dodecGeo(0.32), rockMain, 0.02, 0.88, -0.28, 0.3, 0.2, 0.4),
      pbrPart(dodecGeo(0.28), rockSub, -0.34, 0.84, -0.18, 0.2, 0.7, 0.3),
      pbrPart(dodecGeo(0.26), rockMain, 0.38, 0.82, -0.16, 0.3, -0.4, 0.2),
      pbrPart(boxGeo(0.58, 0.62, 0.18), portalDark, 0, 0.31, 0.28, 0, 0, 0, false),
      // 门框重木柱与横梁 + 左右斜撑
      pbrPart(boxGeo(0.11, 0.72, 0.13), oakMat, -0.34, 0.36, 0.34),
      pbrPart(boxGeo(0.11, 0.72, 0.13), oakMat,  0.34, 0.36, 0.34),
      pbrPart(boxGeo(0.86, 0.12, 0.15), oakDark, 0, 0.73, 0.34),
      pbrPart(boxGeo(0.18, 0.06, 0.11), oakLight, -0.24, 0.62, 0.34, 0, 0,  0.65, false),
      pbrPart(boxGeo(0.18, 0.06, 0.11), oakLight,  0.24, 0.62, 0.34, 0, 0, -0.65, false)
    );
    // 门框四角锻铁螺栓加固板与黄铜铆钉
    for (const bx of [-0.34, 0.34]) {
      g.add(
        pbrPart(boxGeo(0.13, 0.13, 0.16), ironMat, bx, 0.71, 0.34, 0, 0, 0, false),
        pbrPart(boxGeo(0.13, 0.10, 0.15), ironMat, bx, 0.05, 0.34, 0, 0, 0, false),
        pbrPart(sphGeo(0.016), brassMat, bx, 0.71, 0.425, 0, 0, 0, false),
        pbrPart(sphGeo(0.016), brassMat, bx, 0.05, 0.420, 0, 0, 0, false)
      );
    }
    addPortalLantern(0.38, 0.64, 0.40, 0);
    addPortalLantern(-0.38, 0.64, 0.40, 0);
    addRailTrack(0.34, 4, 0.19);

    if (isGold) {
      // 2a) 金矿专属：门楣雕花鎏金交叉矿镐纹章拱心牌
      const plaque = new THREE.Group();
      plaque.position.set(0, 0.76, 0.425);
      plaque.add(
        pbrPart(boxGeo(0.30, 0.21, 0.028), brassMat, 0, 0, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.24, 0.155, 0.032), portalDark, 0, 0, 0.004, 0, 0, 0, false),
        // 交叉迷你鎏金矿镐浮雕（Wave 85 微阶防共面 Z-Fight）
        pbrPart(boxGeo(0.16, 0.020, 0.018), oakLight, 0, -0.01, 0.024, 0, 0,  0.72, false),
        pbrPart(boxGeo(0.16, 0.020, 0.021), oakLight, 0, -0.01, 0.0245, 0, 0, -0.72, false),
        pbrPart(boxGeo(0.09, 0.022, 0.020), brassMat,  0.042, 0.042, 0.028, 0, 0, -0.72, false),
        pbrPart(boxGeo(0.09, 0.022, 0.020), brassMat, -0.042, 0.042, 0.028, 0, 0,  0.72, false),
        pbrPart(octGeo(0.026), oreMat, 0, 0.01, 0.032, 0, 0, 0, false)
      );
      g.add(plaque);

      // 2b) 停靠在铁轨上的满溢金块重型铁箍矿车（车轮精准贴合轨顶）
      const cart = new THREE.Group();
      cart.position.set(0, 0.06, 0.68);
      cart.add(
        pbrPart(boxGeo(0.34, 0.18, 0.40), oakDark, 0, 0.16, 0),
        pbrPart(boxGeo(0.37, 0.036, 0.43), ironMat, 0, 0.24, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.36, 0.036, 0.42), ironMat, 0, 0.08, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.04, 0.20, 0.42), ironMat, -0.16, 0.16, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.04, 0.20, 0.42), ironMat,  0.16, 0.16, 0, 0, 0, 0, false),
        // 满溢车厢的金块与多面金晶堆
        pbrPart(dodecGeo(0.115), oreMat,  0.00, 0.28,  0.00, 0.2, 0.4, 0.1, false),
        pbrPart(dodecGeo(0.088), oreMat, -0.09, 0.26,  0.09, 0.5, 0.2, 0.3, false),
        pbrPart(dodecGeo(0.084), oreMat,  0.09, 0.27, -0.08, 0.3, 0.7, 0.2, false),
        pbrPart(octGeo(0.072), pyriteMat,  0.07, 0.32,  0.08, 0.2, 0.5, 0.3, false),
        pbrPart(octGeo(0.064), brassMat,  -0.07, 0.31, -0.07, 0.4, 0.2, 0.1, false)
      );
      for (const [wx, wz] of [[-0.15, -0.12], [0.15, -0.12], [-0.15, 0.12], [0.15, 0.12]]) {
        cart.add(
          pbrPart(cylGeo(0.056, 0.056, 0.032, 10), ironMat, wx, 0.056, wz, 0, 0, Math.PI / 2, false),
          pbrPart(sphGeo(0.018), brassMat, wx + Math.sign(wx) * 0.018, 0.056, wz, 0, 0, 0, false)
        );
      }
      g.add(cart);

      // 岩体嵌金矿脉与门侧金块堆 + 精雕多面金晶闪棱与铁轨铜道钉
      g.add(
        pbrPart(octGeo(0.10), oreMat, -0.46, 0.72, 0.02, 0.3, 0.4, 0.2, false),
        pbrPart(octGeo(0.09), oreMat,  0.52, 0.66, 0.04, 0.2, -0.5, 0.3, false),
        pbrPart(octGeo(0.062), pyriteMat, -0.36, 0.88, -0.02, 0.4, 0.2, 0.5, false),
        pbrPart(octGeo(0.056), pyriteMat,  0.34, 0.84,  0.00, 0.1, 0.7, 0.3, false),
        pbrPart(dodecGeo(0.18), oreMat, 0.60, 0.18, 0.48),
        pbrPart(dodecGeo(0.15), rockSub, 0.82, 0.15, 0.36),
        pbrPart(octGeo(0.11), pyriteMat, 0.72, 0.26, 0.56, 0.3, 0.5, 0.2, false)
      );
      for (let ti = 0; ti < 4; ti++) {
        const tz = 0.34 + ti * 0.19;
        g.add(
          pbrPart(sphGeo(0.013), brassMat, -0.19, 0.036, tz, 0, 0, 0, false),
          pbrPart(sphGeo(0.013), brassMat,  0.19, 0.036, tz, 0, 0, 0, false)
        );
      }
    } else {
      // 3a) 采石矿专属：岩壁多面精钢/黄铁矿/蓝晶石脉嵌条
      g.add(
        pbrPart(coneGeo(0.095, 0.32, 6), steelMat,  0.48, 0.76,  0.04, 0.26, 0.4, -0.34, false),
        pbrPart(coneGeo(0.088, 0.28, 6), oreMat,   -0.46, 0.74,  0.06, 0.22, -0.5, 0.36, false),
        pbrPart(boxGeo(0.10, 0.10, 0.10), pyriteMat, 0.58, 0.56,  0.18, 0.4, 0.6, 0.2, false),
        pbrPart(boxGeo(0.24, 0.042, 0.056), steelMat, 0.44, 0.44, 0.28, 0.15, -0.3, 0.42, false),
        pbrPart(boxGeo(0.22, 0.042, 0.056), oreMat,  -0.48, 0.46, 0.26, -0.1, 0.35, -0.36, false),
        // 门楣精钢石楔徽
        pbrPart(boxGeo(0.22, 0.16, 0.036), ironMat, 0, 0.75, 0.42, 0, 0, 0, false),
        pbrPart(octGeo(0.055), oreMat, 0, 0.75, 0.45, 0, 0, 0, false)
      );

      // 3b) 门左重型木构悬臂矿石吊车（立柱石墩 + 斜撑吊臂 + 黄铜滑轮 + 垂吊铁链与盛满矿石的铁箍吊桶）
      const crane = new THREE.Group();
      crane.position.set(-0.62, 0, 0.52);
      crane.add(
        pbrPart(boxGeo(0.22, 0.12, 0.22), rockSub, 0, 0.06, 0),
        pbrPart(boxGeo(0.095, 0.94, 0.095), oakMat, 0, 0.52, 0),
        pbrPart(boxGeo(0.115, 0.08, 0.115), ironMat, 0, 0.16, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.115, 0.08, 0.115), ironMat, 0, 0.92, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.48, 0.085, 0.085), oakDark, 0.18, 0.94, 0),
        pbrPart(boxGeo(0.32, 0.065, 0.065), oakLight, 0.12, 0.78, 0, 0, 0, 0.78, false),
        // 吊臂前端黄铜滑轮、锻铜吊钩与垂吊锻铁锁链
        pbrPart(cylGeo(0.056, 0.056, 0.032, 10), brassMat, 0.36, 0.88, 0, Math.PI / 2, 0, 0, false),
        pbrPart(sphGeo(0.020), ironMat, 0.36, 0.88, 0.020, 0, 0, 0, false),
        pbrPart(torusGeo(0.028, 0.009, 5, 10, Math.PI * 1.35), brassMat, 0.36, 0.525, 0, 0, 0, -2.4, false),
        pbrPart(cylGeo(0.012, 0.012, 0.36, 6), ironMat, 0.36, 0.68, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.024, 0.007, 5, 10), ironMat, 0.36, 0.76, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.024, 0.007, 5, 10), ironMat, 0.36, 0.66, 0, 0, Math.PI / 2, 0, false),
        pbrPart(torusGeo(0.024, 0.007, 5, 10), ironMat, 0.36, 0.56, 0, 0, 0, 0, false),
        // 盛满矿石的铁箍吊桶（悬于 y = 0.34..0.50）
        pbrPart(cylGeo(0.115, 0.088, 0.155, 8), oakDark, 0.36, 0.41, 0),
        pbrPart(torusGeo(0.114, 0.013, 5, 12), ironMat, 0.36, 0.47, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.098, 0.012, 5, 12), ironMat, 0.36, 0.36, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.105, 0.008, 5, 12, Math.PI), ironMat, 0.36, 0.49, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.068), oreMat,    0.34, 0.50,  0.02, 0.2, 0.5, 0.1, false),
        pbrPart(octGeo(0.058), steelMat,  0.40, 0.49, -0.02, 0.4, 0.2, 0.3, false),
        pbrPart(octGeo(0.048), pyriteMat, 0.35, 0.52, -0.03, 0.1, 0.7, 0.2, false)
      );
      g.add(crane);
      addPortalLantern(-0.62, 0.80, 0.58, 0);
      // 矿洞内侧深壁暖光坑道灯（Warm interior tunnel lantern, userData.lamp = true）
      const tunLamp = pbrPart(octGeo(0.048), lampMat, -0.14, 0.48, 0.31, 0, 0.4, 0, false);
      tunLamp.userData.lamp = true;
      g.add(tunLamp, pbrPart(torusGeo(0.050, 0.009, 5, 10), brassMat, -0.14, 0.51, 0.31, Math.PI / 2, 0, 0, false));

      // 门右矿石簇与原石堆
      g.add(
        pbrPart(dodecGeo(0.18), oreMat, 0.60, 0.18, 0.48),
        pbrPart(dodecGeo(0.15), rockSub, 0.82, 0.15, 0.36),
        pbrPart(octGeo(0.11), steelMat, 0.72, 0.26, 0.56, 0.3, 0.5, 0.2, false)
      );
    }
  }
  // Wave 77/84：零 GC 实时同步已占领矿场阵营旗（尊重 g.userData.flagOwner：player 蓝/天蓝 <-> enemy 红/橘橙，兼容 body.cb-mode 一帧切换！）
  let _lastMineCb = null;
  let _lastMineFlag = null;
  let _lastMineOwner = null;
  const syncMineFlagCb = () => {
    const flag = g.userData?.flag;
    if (!flag || !flag.material?.color) { _lastMineFlag = null; _lastMineOwner = null; return; }
    const cb = _isCbModeNow();
    const owner = g.userData?.flagOwner || 'player';
    if (cb === _lastMineCb && flag === _lastMineFlag && owner === _lastMineOwner) return;
    _lastMineCb = cb;
    _lastMineFlag = flag;
    _lastMineOwner = owner;
    const isEnemy = owner === 'enemy';
    flag.material.color.setHex(isEnemy ? (cb ? 0xd55e00 : 0xef4444) : (cb ? 0x56b4e9 : 0x3b82f6));
    if (flag.material.emissive && flag.material.emissive.getHex() !== 0) {
      flag.material.emissive.setHex(isEnemy ? (cb ? 0x5c2400 : 0x6b1414) : (cb ? 0x185078 : 0x142c68));
    }
  };
  g.userData.syncCbColor = syncMineFlagCb;
  let _mineHookHost = null;
  g.traverse((o) => { if (!_mineHookHost && o.isMesh) _mineHookHost = o; });
  if (_mineHookHost) {
    const _prevMineObg = _mineHookHost.onBeforeRender;
    _mineHookHost.onBeforeRender = function (...args) {
      syncMineFlagCb();
      if (typeof _prevMineObg === 'function') _prevMineObg.apply(this, args);
    };
  }
  return g;
}

// ---------- 博物馆级木材原木垛拾取物（树皮松木 + 浅奶油年轮端面 + 锻铁绑链 + 斜倚伐木手斧 + 劈木铁楔与木屑） ----------
export function makeWood() {
  const g = new THREE.Group();
  const barkDark  = P(0x885d36, { roughness: 0.84, metalness: 0.02, emissive: 0x462c18, emissiveIntensity: 0.46, envMapIntensity: 0.42 });
  const barkWarm  = P(0x9a6b3e, { roughness: 0.80, metalness: 0.02, emissive: 0x442c18, emissiveIntensity: 0.42, envMapIntensity: 0.44 });
  const cambium   = P(0xb2824b, { roughness: 0.78, metalness: 0.02, emissive: 0x3c2a18, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
  const sapCream  = P(0xefdeb8, { roughness: 0.72, metalness: 0.02, emissive: 0x3a2e1e, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
  const ringAmber = P(0xc89d60, { roughness: 0.76, metalness: 0.02, emissive: 0x3e2a18, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
  const heartPith = P(0x966738, { roughness: 0.80, metalness: 0.02, emissive: 0x442a18, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
  const hickory   = P(0xc49256, { roughness: 0.72, metalness: 0.04, emissive: 0x3c2816, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
  const leather   = P(0x82502c, { roughness: 0.78, metalness: 0.04, emissive: 0x442816, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
  const ironChain = P(0x647286, { roughness: 0.36, metalness: 0.50, emissive: 0x283648, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const steelEdge = P(0xdfe8f4, { roughness: 0.22, metalness: 0.54, emissive: 0x304056, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const brassPin  = P(0xf2c144, { roughness: 0.28, metalness: 0.64, emissive: 0x6b4800, emissiveIntensity: 0.30, envMapIntensity: 0.48 });

  // 1) 垫底双横枕木托（精准落于 y = 0，避免原木陷土并呈现林场精致码放感）
  for (const sx of [-0.26, 0.26]) {
    g.add(
      pbrPart(cylGeo(0.036, 0.038, 0.64, 8), barkDark, sx, 0.038, 0, Math.PI / 2, 0, 0),
      pbrPart(cylGeo(0.026, 0.026, 0.65, 8), sapCream, sx, 0.038, 0, Math.PI / 2, 0, 0, false)
    );
  }

  // 2) 3-2-1 树皮松木原木金字塔（每根皆具外树皮 + 纵向树皮木纹脊 + 韧皮层 + 浅奶油木白边材 + 琥珀年轮 + 心材髓心 6 层精细木理！）
  const logDefs = [
    [0, 0.155, -0.22, 0.88, 0],
    [0, 0.155,  0.00, 0.90, 1],
    [0, 0.155,  0.22, 0.86, 0],
    [0, 0.340, -0.11, 0.88, 1],
    [0, 0.340,  0.11, 0.86, 0],
    [0, 0.525,  0.00, 0.88, 1],
  ];
  for (let i = 0; i < logDefs.length; i++) {
    const [lx, ly, lz, len, alt] = logDefs[i];
    g.add(
      pbrPart(cylGeo(0.106, 0.110, len, 12), alt ? barkWarm : barkDark, lx, ly, lz, 0, 0, Math.PI / 2),
      pbrPart(cylGeo(0.095, 0.095, len + 0.008, 12), cambium, lx, ly, lz, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.086, 0.086, len + 0.014, 12), sapCream, lx, ly, lz, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.056, 0.056, len + 0.018, 10), ringAmber, lx, ly, lz, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.026, 0.026, len + 0.022, 8), heartPith, lx, ly, lz, 0, 0, Math.PI / 2, false)
    );
    // 外露原木斜切树皮木纹脊与年轮端面放射细纹（Beveled log bark-grain ribs）
    if (i === 2 || i === 4 || i === 5) {
      g.add(
        pbrPart(boxGeo(len * 0.82, 0.018, 0.020), alt ? barkDark : barkWarm, lx, ly + 0.098, lz + 0.036, 0.34, 0, 0, false),
        pbrPart(boxGeo(len * 0.74, 0.016, 0.018), barkDark, lx + 0.03, ly + 0.042, lz + 0.100, 0.15, 0, 0, false),
        pbrPart(octGeo(0.022), barkDark, (i % 2 ? 0.12 : -0.16), ly + 0.05, lz + 0.095, 0.2, 0.4, 0, false)
      );
    }
  }

  // 3) 紧贴三角垛体的锻铁捆扎铁链双箍 + 前侧锻铜锁扣搭板与黄铜锁销（Forged-brass cinch clasps）
  for (const cx of [-0.21, 0.21]) {
    const chainRing = pbrPart(torusGeo(0.285, 0.016, 6, 18), ironChain, cx, 0.29, 0, 0, Math.PI / 2, 0, false);
    chainRing.scale.set(1.06, 0.94, 1);
    g.add(chainRing);
    for (let li = 0; li < 6; li++) {
      const a = (li / 6) * Math.PI * 2 + 0.30;
      const ly = 0.29 + Math.sin(a) * 0.268;
      const lz = Math.cos(a) * 0.302;
      if (ly < 0.06) continue;
      g.add(pbrPart(torusGeo(0.024, 0.008, 5, 10), ironChain, cx, ly, lz, a + 0.5, 0.35, 0, false));
    }
    g.add(
      pbrPart(boxGeo(0.052, 0.072, 0.038), ironChain, cx, 0.24, 0.312, 0.2, 0, 0, false),
      pbrPart(boxGeo(0.042, 0.054, 0.044), brassPin,  cx, 0.24, 0.318, 0.2, 0, 0, false),
      pbrPart(cylGeo(0.012, 0.012, 0.066, 6), brassPin, cx, 0.24, 0.326, 0, 0, Math.PI / 2, false),
      pbrPart(octGeo(0.014), brassPin, cx, 0.275, 0.330, 0, 0, 0, false),
      pbrPart(octGeo(0.014), brassPin, cx, 0.205, 0.322, 0, 0, 0, false)
    );
  }

  // 4) 斜倚在原木垛右前缘（远离铁链零穿模！）的精致伐木手斧（核桃木柄 + 皮革握把 + 黄铜护箍 + 锻铁斧首 + 闪亮精钢斧刃）
  const axe = new THREE.Group();
  axe.position.set(0.35, 0.268, 0.39);
  axe.rotation.set(0.40, -0.52, -0.32);
  axe.add(
    pbrPart(cylGeo(0.020, 0.024, 0.52, 8), hickory, 0, 0, 0),
    pbrPart(cylGeo(0.025, 0.026, 0.14, 8), leather, 0, -0.16, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.025, 0.006, 5, 10), brassPin, 0, -0.09, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.026, 0.007, 5, 10), brassPin, 0,  0.14, 0, Math.PI / 2, 0, 0, false),
    // 锻铁斧颈与亮银扇形精钢斧刃
    pbrPart(boxGeo(0.072, 0.092, 0.042), ironChain, 0.01, 0.20, 0),
    pbrPart(boxGeo(0.112, 0.132, 0.026), ironChain, -0.055, 0.205, 0, 0, 0, 0.10),
    pbrPart(boxGeo(0.052, 0.148, 0.015), steelEdge, -0.112, 0.210, 0, 0, 0, 0.10, false),
    pbrPart(boxGeo(0.036, 0.068, 0.040), ironChain, 0.054, 0.20, 0, 0, 0, 0, false)
  );
  g.add(axe);

  // 5) 前左侧劈开半圆薪木 + 楔入裂缝的亮银锻铁劈木楔 + 散落新鲜浅奶油木屑片 + Wave 60 盘绳、护木铁扒钉、林场黄铜提灯与竖码薪柴（精准贴地 minY = 0，零增高）
  const ropeMat   = P(0xd4b678, { roughness: 0.86, metalness: 0.02, emissive: 0x3a2e1c, emissiveIntensity: 0.34, envMapIntensity: 0.38 });
  const woodLanMat = P(0xffe999, { roughness: 0.18, metalness: 0.14, emissive: 0xf59e0b, emissiveIntensity: 1.15, envMapIntensity: 0.46 });
  const splitLog = new THREE.Group();
  splitLog.position.set(-0.24, 0.076, 0.40);
  splitLog.rotation.y = 0.32;
  splitLog.add(
    pbrPart(cylGeo(0.072, 0.075, 0.34, 8), barkWarm, 0, 0, 0, 0, 0, Math.PI / 2),
    pbrPart(cylGeo(0.058, 0.058, 0.352, 8), sapCream, 0, 0, 0, 0, 0, Math.PI / 2, false),
    pbrPart(coneGeo(0.046, 0.135, 4), ironChain, 0.02, 0.088, 0.01, Math.PI, Math.PI / 4, -0.14),
    pbrPart(boxGeo(0.058, 0.022, 0.058), steelEdge, 0.01, 0.152, 0.01, 0, 0, -0.14, false)
  );
  g.add(splitLog);
  // 原木垛两侧锻铁防滚木楔钉与端面黄铜标牌（Timber-dog iron clamps）
  for (const sx of [-0.43, 0.43]) {
    g.add(
      pbrPart(boxGeo(0.018, 0.16, 0.022), ironChain, sx, 0.25, 0.11, 0.32, 0, 0, false),
      pbrPart(boxGeo(0.018, 0.16, 0.022), ironChain, sx, 0.25, -0.11, -0.32, 0, 0, false),
      pbrPart(octGeo(0.016), brassPin, sx + Math.sign(sx) * 0.010, 0.34, 0.11, 0, 0, 0, false)
    );
  }
  // 右前侧盘绕三圈麻绳 + 左后角林场黄铜安全提灯（精准落地 minY = 0）
  for (let ri = 0; ri < 3; ri++) {
    g.add(pbrPart(torusGeo(0.092 - ri * 0.010, 0.014, 6, 14), ropeMat, 0.14, 0.016 + ri * 0.022, 0.39, Math.PI / 2, 0, 0, false));
  }
  const wlX = -0.44, wlZ = 0.28;
  const wLanCore = pbrPart(cylGeo(0.044, 0.044, 0.095, 8), woodLanMat, wlX, 0.092, wlZ, 0, 0, 0, false);
  wLanCore.userData.lamp = true;
  g.add(
    pbrPart(cylGeo(0.066, 0.072, 0.036, 8), brassPin, wlX, 0.018, wlZ),
    wLanCore,
    pbrPart(torusGeo(0.054, 0.008, 5, 10), ironChain, wlX, 0.050, wlZ, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.054, 0.008, 5, 10), ironChain, wlX, 0.138, wlZ, Math.PI / 2, 0, 0, false),
    pbrPart(coneGeo(0.070, 0.052, 8), brassPin, wlX, 0.170, wlZ),
    pbrPart(torusGeo(0.028, 0.007, 5, 10), brassPin, wlX, 0.208, wlZ, 0, 0.5, 0, false)
  );
  // 后侧两根垫垛防滚短桩（精确落地 minY = 0）
  for (const bx of [-0.30, 0.30]) {
    g.add(
      pbrPart(cylGeo(0.032, 0.036, 0.32, 6), barkDark, bx, 0.166, -0.36, 0.12, 0, 0, false),
      pbrPart(torusGeo(0.036, 0.008, 5, 10), ironChain, bx, 0.286, -0.34, Math.PI / 2, 0, 0, false)
    );
  }
  for (const [wx, wz, ry, sx] of [[-0.04, 0.44, 0.4, 0.09], [0.09, 0.41, -0.6, 0.075], [-0.38, 0.34, 1.1, 0.08]]) {
    g.add(pbrPart(boxGeo(sx, 0.018, 0.036), sapCream, wx, 0.016, wz, 0.05, ry, 0.08, false));
  }
  return g;
}

// ---------- 资源拾取物（商业级 PBR 收藏道具：HDR 金属反差校准零泛光，全共享几何零泄漏） ----------
export function makePickup(kind) {
  if (kind === 'wood') return makeWood();
  const g = new THREE.Group();
  if (kind === 'gold') {
    const goldBright = P(0xfad24d, { roughness: 0.22, metalness: 0.70, emissive: 0x7a5204, emissiveIntensity: 0.34, envMapIntensity: 0.48 });
    const goldRich = P(0xe0a928, { roughness: 0.28, metalness: 0.66, emissive: 0x664204, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
    const goldGlint = P(0xfff2ad, { roughness: 0.22, metalness: 0.70, emissive: 0x996804, emissiveIntensity: 0.36, envMapIntensity: 0.48 });
    const leatherMat = P(0x905a34, { roughness: 0.74, metalness: 0.05, emissive: 0x442614, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
    const leatherDark = P(0x7a4c2b, { roughness: 0.78, metalness: 0.04, emissive: 0x422414, emissiveIntensity: 0.46, envMapIntensity: 0.38 });
    const cordMat = P(0xdeb655, { roughness: 0.46, metalness: 0.36, emissive: 0x3e2c14, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
    const rubyJewel = P(0xf43f5e, { roughness: 0.14, metalness: 0.26, emissive: 0xe11d48, emissiveIntensity: 0.56, envMapIntensity: 0.48 });
    const sapphJewel = P(0x38bdf8, { roughness: 0.14, metalness: 0.26, emissive: 0x0284c7, emissiveIntensity: 0.52, envMapIntensity: 0.48 });
    // 鼓胀皮质金币袋（主体 + 压边底托 + 皇家金印徽章与束带扣环 + 束口褶 + 金色抽绳与双流苏）
    const pouch = pbrPart(sphGeo(0.24), leatherMat, -0.18, 0.225, -0.08);
    pouch.scale.set(1.0, 0.90, 0.96);
    g.add(
      pouch,
      pbrPart(cylGeo(0.20, 0.23, 0.05, 12), leatherDark, -0.18, 0.028, -0.08),
      pbrPart(cylGeo(0.11, 0.16, 0.10, 10), leatherMat, -0.18, 0.42, -0.08),
      pbrPart(coneGeo(0.14, 0.12, 10), leatherMat, -0.18, 0.50, -0.08, Math.PI, 0, 0),
      pbrPart(torusGeo(0.115, 0.022, 6, 14), cordMat, -0.18, 0.43, -0.08, Math.PI / 2, 0, 0, false),
      // 抽绳黄铜束扣 + 双鎏金流苏穗与钱袋正面皇家鎏金火漆印徽（带镶金外环与宝石星核）
      pbrPart(boxGeo(0.048, 0.036, 0.032), goldBright, -0.10, 0.43, 0.025, 0, 0.42, 0, false),
      pbrPart(coneGeo(0.026, 0.085, 6), cordMat, -0.08, 0.37, -0.02, 0.22, 0, -0.28, false),
      pbrPart(torusGeo(0.022, 0.006, 5, 8), goldGlint, -0.09, 0.405, -0.01, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.024, 0.075, 6), cordMat, -0.14, 0.36, 0.04, 0.32, 0, 0.18, false),
      pbrPart(torusGeo(0.020, 0.006, 5, 8), goldGlint, -0.14, 0.395, 0.03, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.068, 0.068, 0.018, 12), goldBright, -0.18, 0.215, 0.145, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.068, 0.011, 6, 12), goldGlint, -0.18, 0.215, 0.154, 0, 0, 0, false),
      pbrPart(octGeo(0.028), rubyJewel, -0.18, 0.215, 0.165, 0, 0, 0, false)
    );
    // 三叠错落厚金币塔（压边金币交替反光 + 塔顶璀璨星光棱）
    const stackDefs = [
      [0.16, 0.06, 5],
      [0.02, 0.24, 3],
      [0.26, -0.16, 4],
    ];
    for (const [sx, sz, n] of stackDefs) {
      for (let i = 0; i < n; i++) {
        const coin = pbrPart(cylGeo(0.115, 0.118, 0.044, 14), i % 2 ? goldBright : goldRich,
          sx + (i % 2 ? 0.008 : -0.006), 0.024 + i * 0.044, sz + (i % 2 ? -0.006 : 0.007));
        g.add(coin);
      }
      g.add(pbrPart(torusGeo(0.116, 0.009, 5, 14), goldGlint, sx, 0.046 + (n - 1) * 0.044, sz, Math.PI / 2, 0, 0, false));
    }
    const gStar = pbrPart(octGeo(0.036), goldGlint, 0.16, 0.275, 0.06, 0.2, 0.6, 0.1, false);
    gStar.userData.lamp = true;
    g.add(gStar);
    // 环绕皮袋与金堆的璀璨散落金币环 + Wave 59 皇家鎏金高脚圣杯、红绿宝石与三叠梯形金锭（严格贴地 minY === 0.000）
    const emeraldJewel = P(0x34d399, { roughness: 0.14, metalness: 0.26, emissive: 0x059669, emissiveIntensity: 0.54, envMapIntensity: 0.48 });
    const scatterCoins = [
      [-0.08, 0.036, 0.31, 0.08, 0.2, -0.06, 0.092, goldBright],
      [0.34, 0.036, 0.12, -0.06, 0.4, 0.09, 0.088, goldRich],
      [-0.36, 0.036, 0.14, 0.06, -0.3, 0.09, 0.082, goldGlint],
      [-0.42, 0.034, -0.06, -0.04, 0.5, -0.08, 0.076, goldBright],
      [-0.28, 0.034, -0.32, 0.06, 0.2, 0.06, 0.084, goldRich],
      [0.06, 0.034, -0.30, -0.05, -0.2, 0.08, 0.080, goldGlint],
      [0.38, 0.034, -0.06, 0.05, 0.7, -0.09, 0.078, goldBright],
      [0.24, 0.036, 0.28, -0.08, 0.3, 0.06, 0.086, goldGlint],
      // 斜倚于钱袋边缘的竖立反光金币（底缘与包围盒严控 >= 0）
      [-0.02, 0.132, 0.08, 0.42, 0.4, 0.58, 0.078, goldGlint],
    ];
    for (const [cx, cy, cz, rx, ry, rz, r, mat] of scatterCoins) {
      g.add(pbrPart(cylGeo(r, r, 0.028, 12), mat, cx, cy, cz, rx, ry, rz, false));
    }
    // 钱袋皮肩带与鎏金铆钉压扣（增强近景层次）
    for (const [rx, ry, rz] of [[-0.28, 0.31, 0.07], [-0.08, 0.31, 0.07], [-0.30, 0.16, 0.06], [-0.06, 0.16, 0.06]]) {
      g.add(pbrPart(sphGeo(0.016), goldGlint, rx, ry, rz, 0, 0, 0, false));
    }
    // 倒角梯形皇家金锭（Beveled trapezoidal bullion ingots：底棱台 + 顶倒角面 + 铭印金脊，精确贴地 minY = 0）
    const addBevelIngot = (ix, iy, iz, ry, rz, sc, matMain, matTop) => {
      const ig = new THREE.Group();
      ig.position.set(ix, iy, iz);
      ig.rotation.set(0, ry, rz);
      ig.scale.setScalar(sc);
      ig.add(
        pbrPart(boxGeo(0.24, 0.050, 0.126), matMain, 0, 0.025, 0),
        pbrPart(boxGeo(0.195, 0.036, 0.094), matTop, 0, 0.066, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.12, 0.012, 0.044), goldGlint, 0, 0.088, 0, 0, 0, 0, false)
      );
      g.add(ig);
    };
    addBevelIngot(-0.20, 0.000, 0.20,  0.42, 0.00, 1.00, goldRich,   goldBright);
    addBevelIngot(-0.06, 0.082, 0.17, -0.54, 0.05, 0.86, goldBright, goldGlint);
    addBevelIngot( 0.06, 0.000, -0.22, -0.28, 0.00, 0.92, goldRich,   goldBright);
    // 皇家鎏金宝石圣杯与红绒冠环（矗立于右后侧，严格贴地 minY = 0 且 <= 0.44 零增高）
    const gobX = 0.24, gobZ = -0.28;
    const gobGem = pbrPart(octGeo(0.026), rubyJewel, gobX, 0.28, gobZ + 0.088, 0, 0, 0, false);
    gobGem.userData.lamp = true;
    g.add(
      pbrPart(cylGeo(0.055, 0.082, 0.036, 10), goldRich, gobX, 0.018, gobZ),
      pbrPart(cylGeo(0.024, 0.032, 0.14, 8), goldBright, gobX, 0.105, gobZ, 0, 0, 0, false),
      pbrPart(torusGeo(0.036, 0.010, 5, 10), goldGlint, gobX, 0.11, gobZ, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.092, 0.052, 0.15, 12), goldBright, gobX, 0.245, gobZ),
      pbrPart(torusGeo(0.092, 0.012, 6, 14), goldGlint, gobX, 0.32, gobZ, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.078, 0.078, 0.02, 10), rubyJewel, gobX, 0.305, gobZ, 0, 0, 0, false),
      gobGem
    );
    // 散落于钱堆前的迷你皇家玺戒与三色多面宝石（严格贴地 minY = 0）
    g.add(
      pbrPart(torusGeo(0.056, 0.013, 6, 12), goldGlint, -0.34, 0.014, 0.28, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.024), rubyJewel, -0.34, 0.028, 0.335, 0, 0, 0, false)
    );
    const rGem = pbrPart(octGeo(0.042), rubyJewel, 0.14, 0.068, 0.26, 0.25, 0.5, 0.15, false);
    const sGem = pbrPart(octGeo(0.038), sapphJewel, -0.26, 0.066, 0.27, 0.3, -0.4, 0.2, false);
    const eGem = pbrPart(octGeo(0.036), emeraldJewel, 0.34, 0.064, -0.22, 0.2, 0.6, -0.2, false);
    rGem.userData.lamp = sGem.userData.lamp = eGem.userData.lamp = true;
    g.add(rGem, sGem, eGem);
  } else if (kind === 'ore') {
    const rockDark = P(0x727e92, { roughness: 0.82, metalness: 0.12, emissive: 0x2e3a50, emissiveIntensity: 0.44, envMapIntensity: 0.42 });
    const rockMid = P(0x8490a4, { roughness: 0.76, metalness: 0.16, emissive: 0x2c384e, emissiveIntensity: 0.40, envMapIntensity: 0.44 });
    const ironGlint = P(0xc8d8eb, { roughness: 0.22, metalness: 0.66, emissive: 0x2c3c54, emissiveIntensity: 0.30, envMapIntensity: 0.48 });
    const pyriteGlint = P(0xf3cf72, { roughness: 0.22, metalness: 0.68, emissive: 0x6b4c08, emissiveIntensity: 0.30, envMapIntensity: 0.48 });
    const sapphireVein = P(0x60b5ff, { roughness: 0.15, metalness: 0.38, emissive: 0x1d4ed8, emissiveIntensity: 0.56, envMapIntensity: 0.48 });
    const amberVein = P(0xfbbf24, { roughness: 0.15, metalness: 0.38, emissive: 0xd97706, emissiveIntensity: 0.58, envMapIntensity: 0.48 });
    const pickHandle = P(0xb07e48, { roughness: 0.72, metalness: 0.04, emissive: 0x3c2614, emissiveIntensity: 0.38, envMapIntensity: 0.42 });
    const pickLeather = P(0x865430, { roughness: 0.76, metalness: 0.04, emissive: 0x402614, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
    const lanternGlass = P(0xffe999, { roughness: 0.18, metalness: 0.15, emissive: 0xf59e0b, emissiveIntensity: 1.18, envMapIntensity: 0.46 });
    // Wave 59：贴地采石石盘 + 木托盘交错双锻铁矿锭 + 斜倚精钢矿镐 + 矿工黄铜安全提灯 + 碎石护边（精准贴地 minY = 0，零增高）
    g.add(
      pbrPart(cylGeo(0.38, 0.46, 0.06, 8), rockDark, 0, 0.03, 0),
      pbrPart(torusGeo(0.41, 0.022, 6, 12), rockMid, 0, 0.056, 0, Math.PI / 2, 0, 0, false),
      // 垫底木条与交错双层倒角铁锭/黄铁矿锭
      pbrPart(boxGeo(0.28, 0.024, 0.20), pickLeather, 0.25, 0.012, 0.32, 0, -0.42, 0, false),
      pbrPart(boxGeo(0.21, 0.052, 0.10), ironGlint, 0.24, 0.050, 0.32, 0, -0.42, 0),
      pbrPart(boxGeo(0.16, 0.026, 0.070), pyriteGlint, 0.24, 0.084, 0.32, 0, -0.42, 0, false),
      pbrPart(boxGeo(0.18, 0.044, 0.086), ironGlint, 0.27, 0.118, 0.30, 0, 0.24, 0),
      pbrPart(boxGeo(0.13, 0.018, 0.054), pyriteGlint, 0.27, 0.146, 0.30, 0, 0.24, 0, false)
    );
    // 斜倚矿石簇右前侧的精钢双尖矿工镐（核桃木柄 + 皮革握把 + 黄铜护箍 + 锻钢双弧镐刃，底端严控 >= 0.02）
    const pick = new THREE.Group();
    pick.position.set(-0.34, 0.31, 0.28);
    pick.rotation.set(0.32, 0.48, 0.28);
    pick.add(
      pbrPart(cylGeo(0.018, 0.022, 0.56, 8), pickHandle, 0, 0, 0),
      pbrPart(cylGeo(0.024, 0.025, 0.14, 8), pickLeather, 0, -0.17, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.024, 0.006, 5, 10), pyriteGlint, 0, -0.10, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.025, 0.007, 5, 10), pyriteGlint, 0,  0.17, 0, Math.PI / 2, 0, 0, false),
      pbrPart(boxGeo(0.068, 0.070, 0.044), rockMid, 0, 0.23, 0),
      pbrPart(coneGeo(0.032, 0.18, 4), ironGlint, -0.11, 0.22, 0, 0, 0,  1.42),
      pbrPart(coneGeo(0.030, 0.16, 4), ironGlint,  0.10, 0.22, 0, 0, 0, -1.42)
    );
    g.add(pick);
    // 矿堆前左侧黄铜矿工安全提灯（精准落地 minY = 0，userData.lamp = true）
    const lanX = -0.14, lanZ = 0.40;
    const mLanCore = pbrPart(cylGeo(0.046, 0.046, 0.10, 8), lanternGlass, lanX, 0.095, lanZ, 0, 0, 0, false);
    mLanCore.userData.lamp = true;
    g.add(
      pbrPart(cylGeo(0.068, 0.074, 0.036, 8), pyriteGlint, lanX, 0.018, lanZ),
      mLanCore,
      pbrPart(torusGeo(0.056, 0.008, 5, 10), rockDark, lanX, 0.052, lanZ, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.056, 0.008, 5, 10), rockDark, lanX, 0.142, lanZ, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.072, 0.055, 8), pyriteGlint, lanX, 0.175, lanZ),
      pbrPart(torusGeo(0.030, 0.007, 5, 10), pyriteGlint, lanX, 0.215, lanZ, 0, 0.4, 0, false)
    );
    // 散落矿盘四周的棱角矿石碎块与蓝/琥珀微晶簇（精准贴地 minY = 0）
    for (const [rx, rz, sc, mat] of [[-0.44, -0.06, 0.095, rockMid], [0.44, -0.04, 0.088, rockDark], [-0.04, -0.42, 0.092, rockMid], [0.36, -0.28, 0.078, rockDark]]) {
      const rb = pbrPart(dodecGeo(sc), mat, rx, sc * 0.96, rz, 0.15, rx * 3, 0.10, false);
      rb.scale.set(1.16, 0.62, 1.0);
      g.add(rb);
    }
    const oreGrp = new THREE.Group();
    oreGrp.position.y = 0.092;
    const baseRock = pbrPart(dodecGeo(0.32), rockDark, 0, 0.22, 0, 0.15, 0.4, 0.08);
    baseRock.scale.set(1.18, 0.66, 1.05);
    const sideRock = pbrPart(dodecGeo(0.20), rockMid, 0.26, 0.20, 0.14, 0.4, 0.9, 0.15);
    const backRock = pbrPart(dodecGeo(0.18), rockDark, -0.24, 0.18, -0.14, 0.25, 1.4, 0.3);
    oreGrp.add(baseRock, sideRock, backRock);
    // 精铁尖晶 + 蓝宝石与琥珀双色多面结晶矿脉簇（全簇严控 minY = 0.00，晶簇破岩探出全视角闪耀）
    const shards = [
      [0.02, 0.48, 0.00, 0.10, 0.3, -0.08, 0.125, 0.48, ironGlint],
      [-0.17, 0.42, 0.12, 0.34, 0.6, 0.36, 0.105, 0.38, sapphireVein],
      [0.18, 0.40, -0.12, -0.26, 0.2, -0.34, 0.10, 0.36, ironGlint],
      [-0.04, 0.36, 0.25, 0.46, 0.1, 0.18, 0.088, 0.30, sapphireVein],
      [0.27, 0.41, 0.16, 0.28, -0.4, -0.40, 0.102, 0.36, amberVein],
      [0.14, 0.35, 0.27, 0.48, -0.2, -0.24, 0.086, 0.29, amberVein],
      [-0.22, 0.33, -0.06, -0.18, 0.8, 0.46, 0.082, 0.28, amberVein],
      [-0.08, 0.35, -0.22, -0.36, 0.4, 0.18, 0.078, 0.26, sapphireVein],
      [0.32, 0.31, -0.02, 0.12, 0.5, -0.58, 0.072, 0.24, pyriteGlint],
      [-0.26, 0.30, 0.16, 0.42, -0.3, 0.52, 0.070, 0.23, sapphireVein],
    ];
    for (const [x, y, z, rx, ry, rz, r, h, mat] of shards) {
      const isGlowVein = mat === sapphireVein || mat === amberVein;
      const sh = pbrPart(coneGeo(r, h, 6), mat, x, y, z, rx, ry, rz, !isGlowVein);
      if (isGlowVein) sh.userData.lamp = true;
      oreGrp.add(sh);
    }
    // 岩体表层斜切金属闪耀矿脉嵌条 + 多面黄铁矿立方晶与银钢矿棱（大地图各角度均闪金属锋芒）
    const oreSaphOct = pbrPart(octGeo(0.105), sapphireVein, -0.14, 0.29, 0.25, 0.3, 0.6, 0.2, false);
    const oreAmbOct  = pbrPart(octGeo(0.095), amberVein, 0.26, 0.27, 0.30, 0.4, -0.5, 0.3, false);
    const oreRearGem = pbrPart(octGeo(0.084), sapphireVein, -0.12, 0.28, -0.26, -0.2, 0.4, 0.3, false);
    oreSaphOct.userData.lamp = oreAmbOct.userData.lamp = oreRearGem.userData.lamp = true;
    oreGrp.add(
      oreSaphOct, oreAmbOct, oreRearGem,
      pbrPart(octGeo(0.082), ironGlint, 0.06, 0.25, -0.26, 0.4, 0.7, -0.2, false),
      pbrPart(boxGeo(0.24, 0.040, 0.056), sapphireVein, -0.16, 0.19, 0.31, 0.2, 0.35, -0.42, false),
      pbrPart(boxGeo(0.22, 0.040, 0.056), amberVein, 0.28, 0.18, 0.31, -0.15, -0.45, 0.38, false),
      pbrPart(boxGeo(0.26, 0.036, 0.052), ironGlint, 0.02, 0.20, 0.33, 0.18, 0.12, 0.32, false),
      pbrPart(boxGeo(0.095, 0.095, 0.095), pyriteGlint, -0.26, 0.22, 0.18, 0.45, 0.55, 0.32, false),
      pbrPart(boxGeo(0.082, 0.082, 0.082), ironGlint, 0.34, 0.20, -0.06, 0.32, -0.62, 0.44, false)
    );
    g.add(oreGrp);
  } else {
    // 博物馆级锻铁铰链鎏金秘宝宝箱（温润胡桃橡木 + 锻铁包角铁箍 + 雕花金饰锁搭扣与锁眼护板 + 宝石微光与溢出珠币）
    const woodMat = P(0x7d4c27, { roughness: 0.68, metalness: 0.05, emissive: 0x442814, emissiveIntensity: 0.46, envMapIntensity: 0.42 });
    const woodLidMat = P(0x915b30, { roughness: 0.64, metalness: 0.05, emissive: 0x482c16, emissiveIntensity: 0.44, envMapIntensity: 0.44 });
    const ironMat = P(0x5d6b7e, { roughness: 0.36, metalness: 0.56, emissive: 0x2c3a4e, emissiveIntensity: 0.40, envMapIntensity: 0.46 });
    const goldTrim = P(0xf5c844, { roughness: 0.22, metalness: 0.70, emissive: 0x764e04, emissiveIntensity: 0.34, envMapIntensity: 0.48 });
    const claspGlow = P(0xfcd55a, { roughness: 0.18, metalness: 0.56, emissive: 0xd98a00, emissiveIntensity: 0.48, envMapIntensity: 0.48 });
    const rubyMat = P(0xf43f5e, { roughness: 0.15, metalness: 0.28, emissive: 0xe11d48, emissiveIntensity: 0.58, envMapIntensity: 0.48 });
    const sapphireMat = P(0x38bdf8, { roughness: 0.15, metalness: 0.28, emissive: 0x0284c7, emissiveIntensity: 0.56, envMapIntensity: 0.48 });
    const emeraldMat = P(0x34d399, { roughness: 0.15, metalness: 0.28, emissive: 0x059669, emissiveIntensity: 0.56, envMapIntensity: 0.48 });
    g.add(
      pbrPart(boxGeo(0.62, 0.32, 0.42), woodMat, 0, 0.17, 0),
      pbrPart(boxGeo(0.66, 0.05, 0.46), ironMat, 0, 0.025, 0),
      pbrPart(boxGeo(0.65, 0.045, 0.45), goldTrim, 0, 0.31, 0)
    );
    // 锻铁包边箍带 + 铆钉 + 四角铁护角 + 左右锻铁提环
    for (const bx of [-0.24, 0.24]) {
      g.add(
        pbrPart(boxGeo(0.065, 0.34, 0.45), ironMat, bx, 0.17, 0),
        pbrPart(boxGeo(0.032, 0.34, 0.46), goldTrim, bx, 0.17, 0),
        // 前侧对称锻铜双搭扣舌与锁销（Forged-brass double front clasp hasps）
        pbrPart(boxGeo(0.054, 0.092, 0.026), goldTrim, bx, 0.295, 0.232, 0, 0, 0, false),
        pbrPart(octGeo(0.017), claspGlow, bx, 0.295, 0.248, 0, 0, 0, false),
        // 后置雕花锻铁合页与销轴
        pbrPart(cylGeo(0.022, 0.022, 0.095, 8), ironMat, bx, 0.33, -0.225, 0, 0, Math.PI / 2, false),
        pbrPart(boxGeo(0.072, 0.14, 0.026), ironMat, bx, 0.25, -0.222, 0, 0, 0, false),
        pbrPart(sphGeo(0.015), goldTrim, bx, 0.20, -0.236, 0, 0, 0, false),
        pbrPart(sphGeo(0.015), goldTrim, bx, 0.11, 0.232, 0, 0, 0, false),
        pbrPart(sphGeo(0.015), goldTrim, bx, 0.25, 0.232, 0, 0, 0, false)
      );
    }
    for (const sx of [-0.32, 0.32]) {
      g.add(
        pbrPart(boxGeo(0.035, 0.09, 0.09), ironMat, sx, 0.19, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.052, 0.013, 6, 12), goldTrim, sx + Math.sign(sx) * 0.015, 0.16, 0, 0, Math.PI / 2, 0, false)
      );
    }
    for (const [cx, cz] of [[-0.31, -0.21], [0.31, -0.21], [-0.31, 0.21], [0.31, 0.21]]) {
      g.add(
        pbrPart(boxGeo(0.055, 0.33, 0.055), ironMat, cx, 0.17, cz, 0, 0, 0, false),
        pbrPart(boxGeo(0.062, 0.052, 0.062), goldTrim, cx, 0.04, cz, 0, 0, 0, false),
        pbrPart(sphGeo(0.018), goldTrim, cx, 0.12, cz + Math.sign(cz) * 0.022, 0, 0, 0, false),
        pbrPart(sphGeo(0.018), goldTrim, cx, 0.24, cz + Math.sign(cz) * 0.022, 0, 0, 0, false)
      );
    }
    // 铰接半开拱顶箱盖（含锻铁拱箍 + 中央金饰脊带 + 垂挂鎏金锁搭舌 + 顶面铆钉）
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.33, -0.20);
    lidPivot.rotation.x = -0.34;
    const archLid = pbrPart(cylGeo(0.205, 0.205, 0.62, 12), woodLidMat, 0, 0.04, 0.20, 0, 0, Math.PI / 2);
    archLid.scale.set(0.65, 1, 1);
    lidPivot.add(
      archLid,
      pbrPart(boxGeo(0.64, 0.06, 0.42), woodLidMat, 0, 0.03, 0.20),
      pbrPart(boxGeo(0.065, 0.16, 0.44), ironMat, -0.24, 0.07, 0.20),
      pbrPart(boxGeo(0.065, 0.16, 0.44), ironMat, 0.24, 0.07, 0.20),
      pbrPart(boxGeo(0.032, 0.17, 0.45), goldTrim, -0.24, 0.07, 0.20, 0, 0, 0, false),
      pbrPart(boxGeo(0.032, 0.17, 0.45), goldTrim, 0.24, 0.07, 0.20, 0, 0, 0, false),
      pbrPart(boxGeo(0.046, 0.165, 0.445), goldTrim, 0, 0.075, 0.20, 0, 0, 0, false),
      pbrPart(boxGeo(0.65, 0.04, 0.05), goldTrim, 0, 0.03, 0.41),
      // 箱盖前缘雕花鎏金锁搭舌与顶脊铆钉
      pbrPart(boxGeo(0.095, 0.095, 0.032), goldTrim, 0, -0.015, 0.426, 0.12, 0, 0, false),
      pbrPart(octGeo(0.024), claspGlow, 0, -0.045, 0.444, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldTrim, -0.24, 0.155, 0.20, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldTrim,  0.24, 0.155, 0.20, 0, 0, 0, false)
    );
    g.add(lidPivot);
    // 箱内满溢金宝辉光、红蓝绿三色切面宝石 + 华丽鎏金盾形锁扣与铆钉护板 + 门前散落金币
    const cGlowBed = pbrPart(boxGeo(0.50, 0.08, 0.30), claspGlow, 0, 0.32, 0.02, 0, 0, 0, false);
    const cRuby = pbrPart(octGeo(0.044), rubyMat, 0.02, 0.38, 0.14, 0.25, 0.3, 0, false);
    const cSaph = pbrPart(octGeo(0.042), sapphireMat, 0.14, 0.37, 0.07, 0.3, 0.5, 0, false);
    const cEmer = pbrPart(octGeo(0.038), emeraldMat, -0.04, 0.37, -0.03, 0.2, 0.2, 0.4, false);
    const cLockGem = pbrPart(octGeo(0.046), rubyMat, 0, 0.26, 0.266, 0, 0, 0, false);
    cGlowBed.userData.lamp = cRuby.userData.lamp = cSaph.userData.lamp = cEmer.userData.lamp = cLockGem.userData.lamp = true;
    g.add(
      cGlowBed,
      pbrPart(octGeo(0.048), goldTrim, -0.14, 0.37, 0.08, 0, 0.4, 0, false),
      cRuby, cSaph, cEmer,
      // 华丽鎏金锁扣盾牌 + 锻铁外框 + 锁眼外环 + 锁心耀眼绯红宝石微光 + 4 枚锁板金铆钉
      pbrPart(boxGeo(0.175, 0.175, 0.036), ironMat, 0, 0.26, 0.220, 0, 0, 0, false),
      pbrPart(boxGeo(0.145, 0.150, 0.048), goldTrim, 0, 0.26, 0.228),
      pbrPart(torusGeo(0.052, 0.013, 6, 12), ironMat, 0, 0.26, 0.252, 0, 0, 0, false),
      cLockGem,
      pbrPart(sphGeo(0.013), claspGlow, -0.056, 0.315, 0.254, 0, 0, 0, false),
      pbrPart(sphGeo(0.013), claspGlow,  0.056, 0.315, 0.254, 0, 0, 0, false),
      pbrPart(sphGeo(0.013), claspGlow, -0.056, 0.205, 0.254, 0, 0, 0, false),
      pbrPart(sphGeo(0.013), claspGlow,  0.056, 0.205, 0.254, 0, 0, 0, false),
      // Wave 59：箱口倾泻金币珠串、前坪迷你金锭叠堆、四爪鎏金护角足与红绒箱内衬（严格 minY = 0，零增高）
      pbrPart(boxGeo(0.54, 0.020, 0.34), P(0x991b1b, { roughness: 0.78, envMapIntensity: 0.38 }), 0, 0.305, 0.01, 0, 0, 0, false),
      pbrPart(cylGeo(0.058, 0.058, 0.024, 10), goldTrim, -0.16, 0.024, 0.29, 0.05, 0, -0.05, false),
      pbrPart(cylGeo(0.054, 0.054, 0.024, 10), claspGlow, 0.18, 0.024, 0.27, -0.05, 0.3, 0.05, false),
      pbrPart(cylGeo(0.052, 0.052, 0.024, 10), goldTrim, -0.06, 0.022, 0.33, 0, 0.2, 0, false),
      pbrPart(cylGeo(0.048, 0.048, 0.024, 10), claspGlow, -0.06, 0.046, 0.33, 0, 0.5, 0, false),
      pbrPart(cylGeo(0.050, 0.050, 0.024, 10), goldTrim,  0.08, 0.022, 0.32, 0, -0.3, 0, false),
      pbrPart(cylGeo(0.046, 0.046, 0.024, 10), claspGlow, -0.26, 0.022, 0.28, 0, 0.4, 0, false),
      // 门前交叉迷你倒角金条 + 挂落箱沿的鎏金红宝石珠链
      pbrPart(boxGeo(0.14, 0.036, 0.072), goldTrim,  0.26, 0.018, 0.32, 0, -0.46, 0, false),
      pbrPart(boxGeo(0.11, 0.022, 0.052), claspGlow, 0.26, 0.044, 0.32, 0, -0.46, 0, false),
      pbrPart(boxGeo(0.13, 0.032, 0.066), goldTrim, -0.28, 0.016, 0.31, 0,  0.52, 0, false),
      pbrPart(torusGeo(0.056, 0.010, 5, 12), claspGlow, 0.22, 0.31, 0.22, 0.35, 0.22, 0, false),
      pbrPart(torusGeo(0.048, 0.010, 5, 12), goldTrim, -0.21, 0.31, 0.22, 0.38, -0.20, 0, false)
    );
    const cPearlA = pbrPart(octGeo(0.028), emeraldMat, 0.23, 0.27, 0.255, 0.2, 0.4, 0, false);
    const cPearlB = pbrPart(octGeo(0.028), sapphireMat, -0.22, 0.27, 0.255, 0.3, -0.3, 0, false);
    const cSpillGem = pbrPart(octGeo(0.034), rubyMat, 0.02, 0.052, 0.34, 0.2, 0.5, 0.1, false);
    cPearlA.userData.lamp = cPearlB.userData.lamp = cSpillGem.userData.lamp = true;
    g.add(cPearlA, cPearlB, cSpillGem);
    for (const [fx, fz] of [[-0.31, -0.21], [0.31, -0.21], [-0.31, 0.21], [0.31, 0.21]]) {
      g.add(pbrPart(cylGeo(0.032, 0.040, 0.036, 6), goldTrim, fx, 0.018, fz, 0, 0, 0, false));
    }
  }
  return g;
}

// ---------- 宝物（鎏金八角符文圣座 + 发光嵌边 + 悬浮双环与清晰反差多面晶核，HDR 零泛光过曝） ----------
export function makeArtifact(color) {
  const g = new THREE.Group();
  const baseCol = color || 0xf59e0b;
  const stoneMat = P(0xc4baa8, { roughness: 0.78, metalness: 0.08, envMapIntensity: 0.44 });
  const plinthDark = P(0x686274, { roughness: 0.68, metalness: 0.18, emissive: 0x201e2c, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
  const bronzeMat = P(0x926e3c, { roughness: 0.38, metalness: 0.62, emissive: 0x2e200d, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
  const goldMat = P(0xf5c844, { roughness: 0.22, metalness: 0.72, emissive: 0x6e4900, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const gemMat = P(baseCol, { roughness: 0.16, metalness: 0.32, emissive: baseCol, emissiveIntensity: 0.44, envMapIntensity: 0.48 });
  const ringGlowMat = P(baseCol, { roughness: 0.22, metalness: 0.50, emissive: baseCol, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const plinthGlowMat = P(baseCol, { roughness: 0.22, metalness: 0.26, emissive: baseCol, emissiveIntensity: 0.64, envMapIntensity: 0.46 });

  // 三级鎏金八角符文石台（底层石阶 + 鎏金八角压边 + 深灰符文腰带 + 柔和自发光嵌边槽 + 顶冠八角符钉）
  const rimInlay = pbrPart(cylGeo(0.352, 0.352, 0.026, 8), plinthGlowMat, 0, 0.135, 0, 0, 0, 0, false);
  rimInlay.userData.lamp = true;
  const wellInlay = pbrPart(cylGeo(0.205, 0.205, 0.022, 8), plinthGlowMat, 0, 0.236, 0, 0, 0, 0, false);
  wellInlay.userData.lamp = true;
  g.add(
    pbrPart(cylGeo(0.42, 0.46, 0.056, 8), goldMat, 0, 0.028, 0),
    pbrPart(cylGeo(0.34, 0.41, 0.09, 8), stoneMat, 0, 0.095, 0),
    rimInlay,
    pbrPart(torusGeo(0.355, 0.018, 6, 16), bronzeMat, 0, 0.152, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.26, 0.31, 0.075, 8), plinthDark, 0, 0.188, 0),
    pbrPart(cylGeo(0.275, 0.285, 0.028, 8), goldMat, 0, 0.232, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.215, 0.014, 6, 16), goldMat, 0, 0.248, 0, Math.PI / 2, 0, 0, false),
    wellInlay
  );
  // 四向落地锻铜阶梯扣脚（Forged-brass stepped plinth corner clasps，精确贴地 minY = 0）+ Wave 59 四向石阶、腰带铭纹与四角微焰圣座
  for (let ci = 0; ci < 4; ci++) {
    const ca = (ci / 4) * Math.PI * 2;
    const clGrp = new THREE.Group();
    clGrp.rotation.y = ca;
    clGrp.add(
      pbrPart(boxGeo(0.11, 0.14, 0.075), bronzeMat, 0.41, 0.07, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.08, 0.15, 0.085), goldMat,   0.40, 0.078, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.14, 0.044, 0.18), stoneMat,  0.48, 0.022, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.032, 0.016, 0.19), goldMat,  0.54, 0.046, 0, 0, 0, 0, false)
    );
    const clEye = pbrPart(octGeo(0.022), plinthGlowMat, 0.455, 0.095, 0, 0, 0, 0, false);
    const clFlare = pbrPart(octGeo(0.024), plinthGlowMat, 0.41, 0.175, 0, 0, 0, 0, false);
    clEye.userData.lamp = clFlare.userData.lamp = true;
    clGrp.add(clEye, clFlare);
    g.add(clGrp);
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.add(
      pbrPart(octGeo(0.024), goldMat, Math.cos(a) * 0.36, 0.155, Math.sin(a) * 0.36, 0, -a, 0, false),
      pbrPart(boxGeo(0.026, 0.068, 0.018), goldMat, Math.cos(a) * 0.285, 0.190, Math.sin(a) * 0.285, 0, -a, 0, false)
    );
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(
      pbrPart(torusGeo(0.042, 0.008, 5, 10), goldMat, Math.cos(a) * 0.24, 0.248, Math.sin(a) * 0.24, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.036, 0.19, 4), goldMat, Math.cos(a) * 0.24, 0.315, Math.sin(a) * 0.24, Math.sin(a) * 0.26, 0, -Math.cos(a) * 0.26)
    );
    const pBead = pbrPart(octGeo(0.018), plinthGlowMat, Math.cos(a) * 0.268, 0.415, Math.sin(a) * 0.268, 0, 0, 0, false);
    pBead.userData.lamp = true;
    g.add(pBead);
  }

  // 中央悬浮璀璨宝钻 + 鎏金赤道戒托 + 交叉子午线金丝笼拱 + 悬浮迷你圣物王冠花丝
  const gem = pbrPart(octGeo(0.26), gemMat, 0, 0.74, 0, 0, 0, 0, false);
  gem.scale.set(0.92, 1.24, 0.92);
  const bezel = pbrPart(torusGeo(0.25, 0.022, 6, 16), goldMat, 0, 0, 0, Math.PI / 2, 0, 0, false);
  gem.add(
    bezel,
    // 交叉鎏金子午花丝抱箍
    pbrPart(torusGeo(0.245, 0.013, 5, 16), goldMat, 0, 0, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.245, 0.013, 5, 16), goldMat, 0, 0, 0, 0, Math.PI / 2, 0, false),
    // 晶冠上方悬浮迷你皇家圣物冠冕花丝（随宝钻同步轻盈旋转起伏）
    pbrPart(torusGeo(0.115, 0.012, 6, 14), goldMat, 0, 0.295, 0, Math.PI / 2, 0, 0, false),
    pbrPart(octGeo(0.032), ringGlowMat, 0, 0.355, 0, 0, Math.PI / 4, 0, false)
  );
  for (let ci = 0; ci < 4; ci++) {
    const ca = (ci / 4) * Math.PI * 2;
    gem.add(pbrPart(coneGeo(0.018, 0.064, 4), goldMat, Math.cos(ca) * 0.112, 0.332, Math.sin(ca) * 0.112, 0, -ca, 0, false));
  }
  g.add(gem);

  // 双层交错圣物星环（外环鎏金带四向金珠 + 内环奥术能流环与四向花丝星芒钉）
  const outerRing = new THREE.Group();
  outerRing.position.set(0, 0.74, 0);
  const rOut = pbrPart(torusGeo(0.45, 0.028, 8, 24), goldMat, 0, 0, 0, 0.32, 0, 0.24, false);
  outerRing.add(rOut);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    rOut.add(pbrPart(octGeo(0.042), goldMat, Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0, 0, 0, 0, false));
  }
  const rIn = pbrPart(torusGeo(0.35, 0.020, 8, 20), ringGlowMat, 0, 0, 0, -0.58, 0.45, -0.30, false);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    rIn.add(pbrPart(octGeo(0.028), goldMat, Math.cos(a) * 0.35, Math.sin(a) * 0.35, 0, 0, 0, 0, false));
    const sat = pbrPart(octGeo(0.022), plinthGlowMat, Math.cos(a + Math.PI / 4) * 0.35, Math.sin(a + Math.PI / 4) * 0.35, 0, 0, 0, 0, false);
    sat.userData.lamp = true;
    rIn.add(sat);
  }
  outerRing.add(rIn);
  g.add(outerRing);

  g.userData.gem = gem;
  g.userData.spinRing = outerRing;
  return g;
}

// ---------- 通用战场障碍物（PBR 苔石簇 / 奇幻古树桩，100% cachedGeo 零泄漏、receiveShadow=false、minY=0、dark<10%） ----------
export function makeObstacle(variant = null) {
  const g = new THREE.Group();
  const isRock = variant === 'rock' ? true : (variant === 'stump' ? false : Math.random() < 0.5);
  if (isRock) {
    const earthPad = P(0x6d7d52, { roughness: 0.90, metalness: 0.02, emissive: 0x24301c, emissiveIntensity: 0.36, envMapIntensity: 0.38 });
    const rockMain = P(0x889098, { roughness: 0.84, metalness: 0.06, emissive: 0x2a3442, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
    const rockSub  = P(0xa0a8b0, { roughness: 0.78, metalness: 0.06, emissive: 0x2e3846, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
    const mossMat  = P(0x529248, { roughness: 0.82, metalness: 0.02, emissive: 0x1e3c1c, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const fernMat  = P(0x66aa54, { roughness: 0.78, metalness: 0.02, emissive: 0x22401e, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
    const quartzMat = P(0xe0f2fe, { roughness: 0.20, metalness: 0.18, emissive: 0x38bdf8, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
    const bloomMat  = P(0xfde68a, { roughness: 0.58, metalness: 0.04, emissive: 0x3e3214, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    // 贴地泥苔石座 + 环绕苔卵石 + 水晶晶脉与蕨草小花（精确 minY = 0, maxR <= 0.56）
    g.add(pbrPart(cylGeo(0.46, 0.54, 0.08, 8), earthPad, 0, 0.04, 0));
    const r1 = pbrPart(dodecGeo(0.32), rockMain, -0.04, 0.34, -0.02, 0.12, 0.3, -0.08);
    r1.scale.set(1.06, 0.88, 0.98);
    const r2 = pbrPart(dodecGeo(0.21), rockSub, 0.27, 0.24, 0.18, -0.10, -0.4, 0.08);
    r2.scale.set(1.04, 0.86, 0.94);
    const r3 = pbrPart(dodecGeo(0.15), rockMain, -0.26, 0.18, 0.16, 0.08, 0.6, 0.10);
    const moss1 = pbrPart(sphGeo(0.20), mossMat, -0.05, 0.58, -0.01, 0, 0, 0, false);
    moss1.scale.set(1.12, 0.36, 0.96);
    const moss2 = pbrPart(boxGeo(0.18, 0.055, 0.16), mossMat, 0.26, 0.41, 0.17, -0.06, -0.35, 0, false);
    g.add(
      r1, r2, r3, moss1, moss2,
      pbrPart(dodecGeo(0.095), rockSub,  0.04, 0.108,  0.34, 0.1, 0.4, 0, false),
      pbrPart(dodecGeo(0.082), rockMain,-0.34, 0.094, -0.14, 0.1, 0.9, 0, false),
      pbrPart(dodecGeo(0.078), rockSub,  0.32, 0.090, -0.22, 0.1, 1.4, 0, false),
      pbrPart(coneGeo(0.048, 0.16, 5), quartzMat, -0.14, 0.44, 0.20, 0.36, 0.3, 0.28, false),
      pbrPart(coneGeo(0.036, 0.12, 5), quartzMat, -0.07, 0.41, 0.24, 0.48, -0.2, -0.18, false),
      pbrPart(boxGeo(0.065, 0.22, 0.022), fernMat, -0.24, 0.15, -0.24, -0.42, 0.5, 0.18, false),
      pbrPart(boxGeo(0.060, 0.20, 0.022), fernMat,  0.14, 0.14, -0.30, -0.46, -0.3, -0.16, false),
      pbrPart(boxGeo(0.055, 0.18, 0.020), fernMat,  0.22, 0.13,  0.28,  0.42,  0.4, -0.15, false),
      pbrPart(octGeo(0.032), bloomMat,  0.26, 0.21, 0.32, 0, 0, 0, false),
      pbrPart(octGeo(0.028), bloomMat, -0.26, 0.22, -0.26, 0, 0, 0, false)
    );
  } else {
    const mossPad  = P(0x5b7c46, { roughness: 0.88, metalness: 0.02, emissive: 0x22361c, emissiveIntensity: 0.38, envMapIntensity: 0.38 });
    const trunkMat = P(0x825a38, { roughness: 0.84, metalness: 0.03, emissive: 0x422a18, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
    const barkLit  = P(0x9a6e46, { roughness: 0.80, metalness: 0.03, emissive: 0x442c1a, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
    const leaf1    = P(0x448840, { roughness: 0.76, metalness: 0.03, emissive: 0x1e3e1c, emissiveIntensity: 0.38, envMapIntensity: 0.42 });
    const leaf2    = P(0x62a84c, { roughness: 0.72, metalness: 0.03, emissive: 0x24441e, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
    const leafSun  = P(0x8cc654, { roughness: 0.68, metalness: 0.03, emissive: 0x2c461c, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
    const stoneMat = P(0x9aa098, { roughness: 0.84, metalness: 0.04, emissive: 0x2c343c, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const shroomCap = P(0xe85a3c, { roughness: 0.48, metalness: 0.04, emissive: 0xc2410c, emissiveIntensity: 0.62, envMapIntensity: 0.44 });
    const shroomStem = P(0xf3ebd8, { roughness: 0.72, metalness: 0.02, emissive: 0x3c3424, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
    // 贴地苔藓根盘 + 树根 + 林下红顶伞菇与蕨叶（精确 minY = 0, maxR <= 0.54）
    g.add(
      pbrPart(cylGeo(0.42, 0.50, 0.08, 8), mossPad, 0, 0.04, 0),
      pbrPart(cylGeo(0.14, 0.22, 0.54, 8), trunkMat, 0, 0.29, 0),
      pbrPart(dodecGeo(0.12), stoneMat, 0.26, 0.14, 0.18, 0.1, 0.5, 0, false),
      pbrPart(dodecGeo(0.10), stoneMat, -0.24, 0.12, -0.16, 0.1, -0.4, 0, false)
    );
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      g.add(pbrPart(boxGeo(0.08, 0.22, 0.18), i % 2 === 0 ? trunkMat : barkLit, Math.cos(a) * 0.18, 0.16, Math.sin(a) * 0.18, 0, -a + Math.PI / 2, 0.34, false));
    }
    for (const [mx, mz, sc] of [[-0.22, 0.24, 1.0], [-0.14, 0.30, 0.74], [0.24, -0.22, 0.82]]) {
      const cap = pbrPart(coneGeo(0.068 * sc, 0.055 * sc, 8), shroomCap, mx, 0.08 + 0.105 * sc, mz, 0, 0, 0, false);
      cap.userData.lamp = true;
      g.add(
        pbrPart(cylGeo(0.022 * sc, 0.028 * sc, 0.09 * sc, 6), shroomStem, mx, 0.08 + 0.045 * sc, mz, 0, 0, 0, false),
        cap
      );
    }
    g.add(
      pbrPart(boxGeo(0.060, 0.18, 0.020), leaf2, 0.28, 0.13, -0.06, 0.15, 0.8, -0.40, false),
      pbrPart(boxGeo(0.055, 0.16, 0.020), leafSun, -0.30, 0.12, 0.08, -0.12, -0.6, 0.38, false)
    );
    const c1 = pbrPart(dodecGeo(0.32), leaf1,    0.00, 0.68,  0.00, 0.15, 0.2, 0.10);
    const c2 = pbrPart(dodecGeo(0.24), leaf2,    0.18, 0.78,  0.10, 0.10, 0.8, -0.10);
    const c3 = pbrPart(dodecGeo(0.22), leaf2,   -0.16, 0.74, -0.08, -0.10, 1.4, 0.12);
    const c4 = pbrPart(dodecGeo(0.18), leafSun,  0.04, 0.90,  0.04, 0.12, 0.5, 0, false);
    c1.scale.set(1.08, 0.86, 1.04);
    c4.scale.set(1.10, 0.76, 1.06);
    g.add(c1, c2, c3, c4);
  }
  return g;
}

// 雕塑波浪锯齿松冠层共享几何（与大地图手雕奇幻松林风格统一，100% cachedGeo 零泄漏）
const scallopedPineGeo = (r, h, segs = 12, jag = 0.24) => cachedGeo(`spine_${r}_${h}_${segs}_${jag}`, () => {
  const g = new THREE.ConeGeometry(r, h, segs, 3);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad < 1e-4) continue;
    const ang = Math.atan2(z, x);
    // 0(顶) -> 1(底裙边)
    const t = Math.max(0, Math.min(1, (h * 0.5 - y) / h));
    const lobe = Math.cos(ang * (segs * 0.5)); // 交错伸展松枝尖角与凹缺
    const asym = 1 + 0.08 * Math.sin(ang * 3 + 0.7);
    const scaleR = (1 + jag * lobe * t) * asym;
    pos.setX(i, x * scaleR);
    pos.setZ(i, z * scaleR);
    // 伸出枝梢微微下垂，营造真实针叶垂枝剪影
    pos.setY(i, y - lobe * 0.075 * h * t * t);
  }
  g.computeVertexNormals();
  // ConeGeometry 顶锥接缝退化顶点在重算法线后会产生零法线，显式归一为朝上针叶顶法线
  const norm = g.attributes.normal;
  for (let i = 0; i < norm.count; i++) {
    const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
    if (!Number.isFinite(nx) || !Number.isFinite(ny) || !Number.isFinite(nz) || (nx * nx + ny * ny + nz * nz) < 0.25) {
      norm.setXYZ(i, 0, 1, 0);
    }
  }
  norm.needsUpdate = true;
  return g;
});

// ---------- 装饰树（四层手雕波浪锯齿高山针叶古松 + 贴地苔石树根座 + 次表面柔光翠松渐层，100% cachedGeo、minY=0、dark<10%） ----------
export function makeTree() {
  const g = new THREE.Group();
  const mossPad  = P(0x568046, { roughness: 0.88, metalness: 0.02, emissive: 0x162814, emissiveIntensity: 0.24, envMapIntensity: 0.38 });
  const trunkMat = P(0x825a3a, { roughness: 0.86, metalness: 0.03, emissive: 0x26180c, emissiveIntensity: 0.28, envMapIntensity: 0.40 });
  const rootMat  = P(0x724e32, { roughness: 0.88, metalness: 0.03, emissive: 0x26180c, emissiveIntensity: 0.30, envMapIntensity: 0.38 });
  const pineBase = P(0x2f7444, { roughness: 0.82, metalness: 0.03, emissive: 0x12301c, emissiveIntensity: 0.28, envMapIntensity: 0.40 });
  const pineLow  = P(0x3a864e, { roughness: 0.80, metalness: 0.03, emissive: 0x14341e, emissiveIntensity: 0.26, envMapIntensity: 0.42 });
  const pineMid  = P(0x4b9c5a, { roughness: 0.76, metalness: 0.03, emissive: 0x18381e, emissiveIntensity: 0.24, envMapIntensity: 0.43 });
  const pineTop  = P(0x62b464, { roughness: 0.72, metalness: 0.03, emissive: 0x1e3c1c, emissiveIntensity: 0.22, envMapIntensity: 0.44 });

  const stoneMat = P(0x9aa29a, { roughness: 0.84, metalness: 0.04, envMapIntensity: 0.42 });
  const coneMat  = P(0xa87644, { roughness: 0.78, metalness: 0.04, envMapIntensity: 0.42 });

  // 贴地苔石树根基盘 + 粗壮锥形主干 + 三向抓地树根 + 苔石与林下蕨叶松果（精确贴地 minY === 0）
  g.add(
    pbrPart(cylGeo(0.28, 0.36, 0.08, 7), mossPad, 0, 0.04, 0),
    pbrPart(cylGeo(0.11, 0.20, 0.80, 7), trunkMat, 0, 0.40, 0),
    pbrPart(dodecGeo(0.10), stoneMat,  0.24, 0.112,  0.16, 0.1, 0.4, 0, false),
    pbrPart(dodecGeo(0.085), stoneMat, -0.22, 0.098, 0.14, 0.1, 1.1, 0, false),
    pbrPart(boxGeo(0.058, 0.18, 0.020), pineMid,  0.26, 0.13, -0.14, -0.25, 0.5, -0.32, false),
    pbrPart(boxGeo(0.052, 0.16, 0.020), pineTop, -0.24, 0.12, -0.18, -0.28, -0.4, 0.30, false)
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const rG = new THREE.Group();
    rG.rotation.y = a;
    rG.add(pbrPart(coneGeo(0.085, 0.30, 5), rootMat, 0, 0.19, 0.16, 0.42, 0, 0));
    g.add(rG);
  }
  for (const [cx, cy, cz] of [[0.46, 0.64, 0.22], [-0.40, 0.94, -0.18], [0.24, 1.32, -0.26], [-0.18, 1.62, 0.22]]) {
    g.add(pbrPart(octGeo(0.042), coneMat, cx, cy, cz, 0.2, 0.5, 0, false));
  }

  // 四层手雕波浪锯齿松冠（错角叠翠 + 垂枝松裙剪影）
  const t1 = pbrPart(scallopedPineGeo(0.76, 0.64, 12, 0.24), pineBase, 0.02, 0.84, -0.02, 0.04, 0.00, -0.03);
  const t2 = pbrPart(scallopedPineGeo(0.62, 0.58, 12, 0.23), pineLow, -0.03, 1.28, 0.03, -0.03, 0.48, 0.04);
  const t3 = pbrPart(scallopedPineGeo(0.47, 0.54, 10, 0.22), pineMid, 0.02, 1.70, -0.02, 0.03, 0.94, -0.03);
  const t4 = pbrPart(scallopedPineGeo(0.30, 0.50, 10, 0.20), pineTop, -0.01, 2.12, 0.01, -0.02, 1.40, 0.02);
  // 三簇手雕探出侧枝桠
  const b1 = pbrPart(scallopedPineGeo(0.36, 0.44, 10, 0.22), pineBase, 0.38, 0.82, 0.22, 0.18, 0.4, -0.26);
  const b2 = pbrPart(scallopedPineGeo(0.32, 0.42, 10, 0.22), pineLow, -0.34, 1.10, -0.20, -0.16, 1.1, 0.24);
  const b3 = pbrPart(scallopedPineGeo(0.26, 0.38, 8, 0.20), pineMid, 0.22, 1.48, -0.26, -0.15, 1.9, -0.18);
  g.add(t1, t2, t3, t4, b1, b2, b3);
  return g;
}

// =========================================================================
// 博物馆级 3D 战场战争器械构造器（归一化高度 1.0–1.35，精准贴地 y=0，正朝 +X 战场方向）
// 100% cachedGeo（unsharedGeo = 0），receiveShadow = false，envMapIntensity <= 0.52
// =========================================================================

// 共享辐条铁箍橡木车轮辅助构造器（底缘精准落于 y = 0）
function buildSpokedWheel(radius, oakMat, ironMat, brassMat) {
  const w = new THREE.Group();
  const tireTube = 0.024;
  const tireR = radius - tireTube;
  const felloeR = tireR - 0.026;
  w.add(
    pbrPart(torusGeo(tireR, tireTube, 8, 20), ironMat, 0, 0, 0),
    pbrPart(torusGeo(felloeR, 0.028, 7, 18), oakMat, 0, 0, 0),
    pbrPart(cylGeo(0.068, 0.076, 0.13, 10), oakMat, 0, 0, 0, Math.PI / 2, 0, 0),
    pbrPart(cylGeo(0.042, 0.048, 0.155, 10), brassMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
    pbrPart(octGeo(0.030), brassMat, 0, 0, 0.082, 0, 0, 0, false),
    pbrPart(octGeo(0.030), brassMat, 0, 0, -0.082, 0, 0, 0, false)
  );
  const spokeLen = felloeR * 1.94;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI;
    w.add(pbrPart(cylGeo(0.017, 0.020, spokeLen, 6), oakMat, 0, 0, 0, 0, 0, a, false));
  }
  return w;
}

/**
 * 皇家重型扭力弩车（Ballista）
 * 橡木炮架 + 双铁箍辐条战轮 + 双扭力绞绳鼓 + 反曲精钢弓臂与紧绷弓弦 + 凹槽箭道与装填鎏金重弩箭 + 皇家黄铜盾徽
 */
export function makeBallistaModel() {
  const g = new THREE.Group();
  const oakMat = P(0x8c6136, { roughness: 0.76, metalness: 0.04, emissive: 0x362414, emissiveIntensity: 0.44, envMapIntensity: 0.42 });
  const oakDark = P(0x744e2d, { roughness: 0.80, metalness: 0.04, emissive: 0x322012, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
  const ironMat = P(0x606e82, { roughness: 0.34, metalness: 0.56, emissive: 0x243246, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const steelMat = P(0xcfdff0, { roughness: 0.22, metalness: 0.62, emissive: 0x1e2c3e, emissiveIntensity: 0.18, envMapIntensity: 0.48 });
  const brassMat = P(0xf2c244, { roughness: 0.24, metalness: 0.68, emissive: 0x664400, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const ropeMat = P(0xcfb176, { roughness: 0.82, metalness: 0.04, emissive: 0x2a2212, emissiveIntensity: 0.20, envMapIntensity: 0.38 });
  const royalBlue = P(0x2f68ce, { roughness: 0.52, metalness: 0.14, emissive: 0x122b66, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
  const fletchGold = P(0xf7cb48, { roughness: 0.28, metalness: 0.48, emissive: 0x7a4f00, emissiveIntensity: 0.26, envMapIntensity: 0.46 });

  // 1) 双铁箍辐条战轮（含锻铁轮毂盖与黄铜轴销，轮半径 0.34，精准贴地 y = 0）+ 粗橡木车轴与铁轴箍
  const wheelR = 0.34;
  const wheels = [];
  for (const sz of [-0.46, 0.46]) {
    const sgn = Math.sign(sz);
    const wh = buildSpokedWheel(wheelR, oakMat, ironMat, brassMat);
    wh.add(
      pbrPart(torusGeo(0.058, 0.011, 6, 12), brassMat, 0, 0, sgn * 0.070, 0, 0, 0, false),
      pbrPart(cylGeo(0.036, 0.050, 0.032, 6), ironMat, 0, 0, sgn * 0.088, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.022), brassMat, 0, 0, sgn * 0.108, 0, 0, 0, false)
    );
    wh.position.set(0.08, wheelR, sz);
    g.add(wh);
    wheels.push(wh);
  }
  g.add(
    pbrPart(boxGeo(0.12, 0.12, 0.94), oakDark, 0.08, wheelR, 0),
    pbrPart(boxGeo(0.14, 0.14, 0.08), ironMat, 0.08, wheelR, -0.34, 0, 0, 0, false),
    pbrPart(boxGeo(0.14, 0.14, 0.08), ironMat, 0.08, wheelR, 0.34, 0, 0, 0, false)
  );

  // 2) 斜坡橡木炮架底盘 + 落地驻锄尾架 + 锻铜八齿绞盘棘轮与止回棘爪
  for (const sz of [-0.20, 0.20]) {
    g.add(
      pbrPart(boxGeo(0.96, 0.095, 0.085), oakMat, -0.14, 0.31, sz, 0, 0, 0.34),
      pbrPart(boxGeo(0.09, 0.42, 0.08), oakDark, 0.10, 0.55, sz, 0, 0, -0.12)
    );
  }
  g.add(
    pbrPart(boxGeo(0.16, 0.08, 0.50), ironMat, -0.58, 0.04, 0),
    pbrPart(boxGeo(0.14, 0.09, 0.48), oakDark, -0.32, 0.22, 0),
    pbrPart(boxGeo(0.32, 0.09, 0.50), oakDark, 0.14, 0.40, 0),
    // 后置锻铁绞盘滚筒与双侧八齿锻铜棘轮 + 锻铁止回棘爪
    pbrPart(cylGeo(0.048, 0.048, 0.36, 8), ironMat, -0.44, 0.54, 0, Math.PI / 2, 0, 0),
    pbrPart(cylGeo(0.016, 0.016, 0.24, 6), oakMat, -0.44, 0.54, 0.23, 0.4, 0, 0, false),
    pbrPart(cylGeo(0.016, 0.016, 0.24, 6), oakMat, -0.44, 0.54, -0.23, -0.4, 0, 0, false)
  );
  for (const gz of [-0.19, 0.19]) {
    const gear = new THREE.Group();
    gear.position.set(-0.44, 0.54, gz);
    gear.add(
      pbrPart(cylGeo(0.072, 0.072, 0.030, 12), brassMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.032, 0.032, 0.040, 8), ironMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(boxGeo(0.072, 0.020, 0.018), ironMat, 0.040, 0.082, 0, 0, 0, -0.28, false)
    );
    for (let ti = 0; ti < 8; ti++) {
      const ta = (ti / 8) * Math.PI * 2;
      gear.add(pbrPart(boxGeo(0.022, 0.030, 0.026), brassMat, Math.cos(ta) * 0.076, Math.sin(ta) * 0.076, 0, 0, 0, ta, false));
    }
    g.add(gear);
  }

  // 3) 弩身发射台组（轻微仰角朝向 +X，内含凹槽箭道、双扭力弹簧鼓、反曲钢弓臂、紧绷弓弦、装填金羽重箭与皇家黄铜盾徽）
  const deck = new THREE.Group();
  deck.position.set(0.02, 0.72, 0);
  deck.rotation.z = 0.09;
  deck.add(
    pbrPart(boxGeo(1.14, 0.085, 0.18), oakMat, -0.02, 0, 0),
    // 凹槽发射滑轨左右铜镶护边
    pbrPart(boxGeo(1.08, 0.045, 0.042), oakDark, -0.01, 0.06, -0.068),
    pbrPart(boxGeo(1.08, 0.045, 0.042), oakDark, -0.01, 0.06, 0.068),
    pbrPart(boxGeo(1.06, 0.018, 0.016), brassMat, -0.01, 0.085, -0.068, 0, 0, 0, false),
    pbrPart(boxGeo(1.06, 0.018, 0.016), brassMat, -0.01, 0.085, 0.068, 0, 0, 0, false),
    // 后置扳机铁爪盒 + 前置重型锻铁防撞横梁
    pbrPart(boxGeo(0.14, 0.085, 0.14), ironMat, -0.34, 0.075, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.19, 0.065, 0.76), oakDark, 0.30, -0.09, 0),
    pbrPart(boxGeo(0.19, 0.065, 0.76), oakDark, 0.30, 0.25, 0),
    pbrPart(boxGeo(0.12, 0.34, 0.065), oakMat, 0.30, 0.08, -0.14),
    pbrPart(boxGeo(0.12, 0.34, 0.065), oakMat, 0.30, 0.08, 0.14),
    // 顶部皇家准星框、黄铜十字瞄具、仰角黄铜刻度弧与尖饰（精确拉伸总高至 ~1.12 世界单位；Wave 84 纵杆微阶防近景共面 Z-Fight）
    pbrPart(torusGeo(0.068, 0.015, 6, 14), brassMat, 0.30, 0.34, 0, 0, Math.PI / 2, 0, false),
    pbrPart(boxGeo(0.013, 0.12, 0.010), brassMat, 0.30, 0.34, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.010, 0.010, 0.12), brassMat, 0.30, 0.34, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.11, 0.011, 5, 12, Math.PI * 0.55), brassMat, 0.24, 0.25, 0.14, 0, 0, -0.25, false),
    pbrPart(octGeo(0.036), brassMat, 0.30, 0.425, 0, 0, 0, 0, false),
    // 正前（+X）皇家黄铜纹章护盾板与锻铜盾脐环
    pbrPart(boxGeo(0.035, 0.24, 0.20), brassMat, 0.41, 0.07, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.040, 0.18, 0.14), royalBlue, 0.418, 0.07, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.044, 0.009, 6, 12), brassMat, 0.436, 0.07, 0, 0, Math.PI / 2, 0, false),
    pbrPart(octGeo(0.042), brassMat, 0.442, 0.07, 0, 0, 0, 0, false)
  );
  const ballistaShieldHost = deck.children[deck.children.length - 3];
  // 弩身发射台两侧高位皇家纹章侧盾与锻铜中心盾脐（位于战轮轮缘之上，3/4 与侧视特写 100% 无遮挡！）
  for (const sgn of [-1, 1]) {
    const shZ = sgn * 0.102;
    deck.add(
      pbrPart(boxGeo(0.42, 0.155, 0.024), brassMat, -0.04, 0.02, shZ, 0, 0, 0, false),
      pbrPart(boxGeo(0.35, 0.108, 0.028), royalBlue, -0.04, 0.02, shZ + sgn * 0.002, 0, 0, 0, false),
      pbrPart(cylGeo(0.036, 0.046, 0.024, 8), brassMat, -0.04, 0.02, shZ + sgn * 0.015, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.044, 0.008, 6, 12), brassMat, -0.04, 0.02, shZ + sgn * 0.016, 0, 0, 0, false),
      pbrPart(octGeo(0.024), brassMat, -0.04, 0.02, shZ + sgn * 0.028, 0, 0, 0, false),
      pbrPart(sphGeo(0.014), brassMat, -0.175, 0.02, shZ + sgn * 0.015, 0, 0, 0, false),
      pbrPart(sphGeo(0.014), brassMat,  0.095, 0.02, shZ + sgn * 0.015, 0, 0, 0, false)
    );
  }

  // 双侧扭力绞绳弹簧鼓（铁环锁紧 + 顶底黄铜棘轮盖）
  for (const sz of [-0.26, 0.26]) {
    deck.add(
      pbrPart(cylGeo(0.095, 0.095, 0.30, 12), ropeMat, 0.30, 0.08, sz),
      pbrPart(torusGeo(0.098, 0.016, 6, 14), ironMat, 0.30, 0.00, sz, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.098, 0.016, 6, 14), ironMat, 0.30, 0.16, sz, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.11, 0.11, 0.045, 10), brassMat, 0.30, 0.285, sz, 0, 0, 0, false),
      pbrPart(torusGeo(0.112, 0.012, 5, 14), brassMat, 0.30, 0.305, sz, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.11, 0.11, 0.045, 10), brassMat, 0.30, -0.125, sz, 0, 0, 0, false),
      pbrPart(octGeo(0.032), brassMat, 0.30, 0.33, sz, 0, 0, 0, false)
    );
  }

  // 反曲精钢弓臂 + 鎏金弓梢 + 紧绷双股弓弦
  const bowArms = new THREE.Group();
  for (const dir of [-1, 1]) {
    bowArms.add(
      pbrPart(boxGeo(0.068, 0.052, 0.34), steelMat, 0.24, 0.085, dir * 0.41, 0, -dir * 0.34, 0),
      pbrPart(boxGeo(0.052, 0.044, 0.28), steelMat, 0.12, 0.085, dir * 0.65, 0, -dir * 0.62, 0),
      pbrPart(octGeo(0.036), brassMat, 0.04, 0.085, dir * 0.76, 0, 0, 0, false)
    );
    // 紧绷拉弦（自弓梢 (0.04, 0.085, ±0.76) 拉至扳机 (-0.30, 0.085, 0)）
    const dx = -0.34, dz = -dir * 0.76;
    const strLen = Math.hypot(dx, dz);
    const strAng = Math.atan2(dx, dz);
    bowArms.add(pbrPart(cylGeo(0.011, 0.011, strLen, 6), ropeMat, -0.13, 0.085, dir * 0.38, Math.PI / 2, 0, -strAng, false));
  }
  deck.add(bowArms);

  // 已装填的鎏金羽重型破甲弩箭（箭尖指向 +X）
  const bolt = new THREE.Group();
  bolt.position.set(0.18, 0.095, 0);
  bolt.add(
    pbrPart(cylGeo(0.022, 0.026, 0.98, 8), oakMat, 0, 0, 0, 0, 0, -Math.PI / 2),
    pbrPart(cylGeo(0.030, 0.028, 0.06, 8), brassMat, 0.47, 0, 0, 0, 0, -Math.PI / 2, false),
    pbrPart(coneGeo(0.058, 0.22, 4), steelMat, 0.60, 0, 0, 0, 0, -Math.PI / 2),
    pbrPart(boxGeo(0.18, 0.008, 0.085), fletchGold, -0.38, 0, 0, 0.22, 0, 0, false),
    pbrPart(boxGeo(0.174, 0.085, 0.008), fletchGold, -0.38, 0, 0, 0, 0, 0, false)
  );
  deck.add(bolt);
  g.add(deck);

  // Wave 79：锻铜战地挂灯（userData.lamp = true，午夜/黄昏战场剪影层次更清晰，100% cachedGeo 零增高）
  const balLanGlow = P(0xffe284, { roughness: 0.22, metalness: 0.14, emissive: 0xffaa24, emissiveIntensity: 1.04, envMapIntensity: 0.46 });
  const balLan = new THREE.Group();
  balLan.position.set(-0.34, 0.50, 0.28);
  balLan.add(
    pbrPart(boxGeo(0.026, 0.026, 0.09), ironMat, 0, 0.055, -0.025, 0, 0, 0, false),
    pbrPart(coneGeo(0.052, 0.042, 6), brassMat, 0, 0.032, 0.012, 0, 0, 0, false),
    pbrPart(torusGeo(0.044, 0.007, 5, 10), brassMat, 0, -0.036, 0.012, Math.PI / 2, 0, 0, false)
  );
  const balLanCore = pbrPart(octGeo(0.040), balLanGlow, 0, -0.008, 0.012, 0, 0, 0, false);
  balLanCore.userData.lamp = true;
  balLan.add(balLanCore);
  g.add(balLan);

  // Wave 93 近景微叙事细节：左侧炮架外挂备用重弩箭皮革箭囊（3 支钢尖金羽重箭）+ 后驻锄锻铁锚环与仰角黄铜游标
  const balQuiv = new THREE.Group();
  balQuiv.position.set(-0.22, 0.40, -0.295);
  balQuiv.rotation.set(0.10, 0, -0.42);
  balQuiv.add(
    pbrPart(cylGeo(0.056, 0.046, 0.30, 8), oakDark, 0, 0, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.058, 0.010, 5, 12), brassMat, 0,  0.12, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.052, 0.010, 5, 12), ironMat,  0, -0.08, 0, Math.PI / 2, 0, 0, false)
  );
  for (let qi = -1; qi <= 1; qi++) {
    balQuiv.add(
      pbrPart(cylGeo(0.009, 0.009, 0.34, 6), oakMat, qi * 0.022, 0.14, (qi === 0 ? 0.018 : -0.012), 0, 0, qi * 0.06, false),
      pbrPart(coneGeo(0.022, 0.068, 4), steelMat, qi * 0.026, 0.33, (qi === 0 ? 0.018 : -0.012), 0, 0, qi * 0.06, false),
      pbrPart(boxGeo(0.036, 0.055, 0.008), fletchGold, qi * 0.020, 0.22, (qi === 0 ? 0.018 : -0.012), 0, 0.4 * qi, qi * 0.06, false)
    );
  }
  g.add(
    balQuiv,
    pbrPart(torusGeo(0.042, 0.011, 5, 10), ironMat, -0.66, 0.058, 0, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(0.036, 0.085, 0.024), brassMat, -0.58, 0.095, 0.17, 0, 0, 0.24, false),
    pbrPart(boxGeo(0.036, 0.085, 0.024), brassMat, -0.58, 0.095, -0.17, 0, 0, 0.24, false)
  );
  for (const wh of wheels) {
    for (let si = 0; si < 4; si++) {
      const sa = (si / 4) * Math.PI * 2 + Math.PI / 4;
      wh.add(pbrPart(sphGeo(0.013), brassMat, Math.cos(sa) * (wheelR - 0.028), Math.sin(sa) * (wheelR - 0.028), 0.044, 0, 0, 0, false));
      wh.add(pbrPart(sphGeo(0.013), brassMat, Math.cos(sa) * (wheelR - 0.028), Math.sin(sa) * (wheelR - 0.028), -0.044, 0, 0, 0, false));
    }
  }

  g.userData.warMachine = 'ballista';
  g.userData.bolt = bolt;
  g.userData.bowArms = bowArms;
  g.userData.wheels = wheels;
  _attachCbSync(ballistaShieldHost, g, [
    { mat: royalBlue, stdCol: 0x2f68ce, cbCol: 0x56b4e9, stdEm: 0x122b66, cbEm: 0x185078 },
  ]);
  return g;
}

/**
 * 皇家战地急救帐篷（First Aid Tent）
 * 八角木骨白绯条纹军帐 + 鎏金尖顶 + 敞开正前（+X）拱形帷幔 + 黄金圣十字圣杯徽 + 药箱与暖光铁艺挂灯（userData.lamp）
 */
export function makeFirstAidTentModel() {
  const g = new THREE.Group();
  const canvasCream = P(0xf5eddb, { roughness: 0.76, metalness: 0.02, emissive: 0x443622, emissiveIntensity: 0.34, envMapIntensity: 0.43, side: THREE.DoubleSide });
  const crimsonMat = P(0xc82a34, { roughness: 0.68, metalness: 0.06, emissive: 0x681c22, emissiveIntensity: 0.56, envMapIntensity: 0.44, side: THREE.DoubleSide });
  const oakMat = P(0x865b34, { roughness: 0.78, metalness: 0.05, emissive: 0x3e2816, emissiveIntensity: 0.38, envMapIntensity: 0.42 });
  const darkWood = P(0x704b2a, { roughness: 0.82, metalness: 0.04, emissive: 0x3a2514, emissiveIntensity: 0.40, envMapIntensity: 0.40 });
  const ropeMat = P(0xcfb176, { roughness: 0.82, metalness: 0.04, emissive: 0x2a2212, emissiveIntensity: 0.20, envMapIntensity: 0.38 });
  const goldMat = P(0xf5c844, { roughness: 0.24, metalness: 0.68, emissive: 0x6b4900, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const ironMat = P(0x606e82, { roughness: 0.34, metalness: 0.56, emissive: 0x1e2a3c, emissiveIntensity: 0.28, envMapIntensity: 0.46 });
  const lampGlow = P(0xffe284, { roughness: 0.22, metalness: 0.14, emissive: 0xffaa24, emissiveIntensity: 0.96, envMapIntensity: 0.46 });
  const potionMat = P(0x34d399, { roughness: 0.16, metalness: 0.24, emissive: 0x059669, emissiveIntensity: 0.58, envMapIntensity: 0.48 });
  const rubyPhial = P(0xf43f5e, { roughness: 0.14, metalness: 0.22, emissive: 0xe11d48, emissiveIntensity: 0.78, envMapIntensity: 0.48 });
  const amberPhial = P(0xfbbf24, { roughness: 0.14, metalness: 0.24, emissive: 0xd97706, emissiveIntensity: 0.74, envMapIntensity: 0.48 });

  // 1) 八角木质低地台（精确贴地 y = 0）+ 8 根八角立柱、紧绷麻绳拉索与雕花鎏金地钉尖饰
  g.add(
    pbrPart(cylGeo(0.58, 0.62, 0.05, 8), darkWood, 0, 0.025, 0),
    pbrPart(cylGeo(0.54, 0.56, 0.02, 8), oakMat, 0, 0.055, 0, 0, 0, 0, false)
  );
  const poleR = 0.51;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * poleR, pz = Math.sin(a) * poleR;
    g.add(
      pbrPart(cylGeo(0.024, 0.028, 0.68, 6), oakMat, px, 0.38, pz),
      pbrPart(sphGeo(0.032), goldMat, px, 0.73, pz, 0, 0, 0, false)
    );
    // 非入口 7 面垂挂白绯相间帐壁（+X 方向 a = ±pi/8 间为敞开医疗正门！）
    const midA = (i / 8) * Math.PI * 2;
    if (i !== 0) {
      const wx = Math.cos(midA) * (poleR - 0.02), wz = Math.sin(midA) * (poleR - 0.02);
      g.add(pbrPart(boxGeo(0.028, 0.64, 0.39), i % 2 === 0 ? crimsonMat : canvasCream, wx, 0.37, wz, 0, -midA, 0));
    }
    // 帐篷四角外拉风绳 + 雕花鎏金顶冠木地钉
    if (i % 2 === 1) {
      const pegGrp = new THREE.Group();
      pegGrp.rotation.y = -a;
      pegGrp.add(
        pbrPart(coneGeo(0.020, 0.095, 6), oakMat, 0.70, 0.048, 0, 0, 0, 0, false),
        pbrPart(cylGeo(0.025, 0.020, 0.024, 6), goldMat, 0.70, 0.094, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.020), goldMat, 0.70, 0.118, 0, 0, 0, 0, false),
        // 底座锻铁角扣 + 从立柱顶檐 (r=0.51, y=0.71) 绷紧斜拉至地钉 (r=0.70, y=0.09) 的风绳与黄铜松紧螺扣
        pbrPart(boxGeo(0.068, 0.056, 0.068), ironMat, 0.56, 0.028, 0, 0, 0, 0, false),
        pbrPart(cylGeo(0.006, 0.006, 0.65, 5), ropeMat, 0.605, 0.40, 0, 0, 0, 0.298, false),
        pbrPart(cylGeo(0.015, 0.015, 0.065, 6), goldMat, 0.642, 0.28, 0, 0, 0, 0.298, false)
      );
      g.add(pegGrp);
    }
  }
  // 正前（+X）敞开帐门两侧绯红系带帷幕 + 拱形金边门楣帷幔
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(cylGeo(0.055, 0.075, 0.62, 8), crimsonMat, 0.48, 0.36, dir * 0.21, dir * 0.08, 0, 0),
      pbrPart(torusGeo(0.068, 0.015, 6, 12), goldMat, 0.48, 0.32, dir * 0.21, Math.PI / 2, 0, 0, false)
    );
  }
  g.add(
    pbrPart(torusGeo(0.21, 0.028, 6, 14, Math.PI), crimsonMat, 0.50, 0.64, 0, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.23, 0.014, 6, 14, Math.PI), goldMat, 0.51, 0.64, 0, 0, Math.PI / 2, 0, false)
  );

  // 2) 白绯条纹八角军帐穹顶 + 檐下波浪挂饰 + 鎏金尖顶旗饰（总高 ~1.30）
  g.add(
    pbrPart(coneGeo(0.62, 0.44, 8), canvasCream, 0, 0.93, 0, 0, Math.PI / 8, 0),
    pbrPart(torusGeo(0.58, 0.024, 6, 8), goldMat, 0, 0.71, 0, Math.PI / 2, 0, Math.PI / 8, false)
  );
  // 4 条对称绯红穹顶覆片与 8 块檐边绯金流苏饰片（呈现经典红白条纹军帐！）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const vx = Math.cos(a) * 0.56, vz = Math.sin(a) * 0.56;
    if (i !== 0) {
      g.add(pbrPart(boxGeo(0.024, 0.08, 0.32), i % 2 === 0 ? crimsonMat : goldMat, vx, 0.68, vz, 0, -a, 0, false));
    }
    if (i % 2 === 1) {
      const grp = new THREE.Group();
      grp.rotation.y = -a;
      // 梯形绯红条纹片精准贴合八角锥顶坡面（顶收于金冠颈下，底齐于金檐环）
      grp.add(pbrPart(cylGeo(0.014, 0.132, 0.56, 4), crimsonMat, 0.285, 0.915, 0, 0, Math.PI / 4, 0.955, false));
      g.add(grp);
    }
  }
  // 鎏金冠顶尖塔 + 黄铜圣十字饰环 + 小型医疗飘幡
  const tentPennantMesh = pbrPart(planeGeo(0.20, 0.10), crimsonMat, -0.11, 1.24, 0, 0, 0, 0, false);
  g.add(
    pbrPart(cylGeo(0.055, 0.085, 0.06, 8), goldMat, 0, 1.15, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.068, 0.010, 5, 12), goldMat, 0, 1.18, 0, Math.PI / 2, 0, 0, false),
    pbrPart(sphGeo(0.044), goldMat, 0, 1.21, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.018, 0.018, 0.12), goldMat, 0, 1.255, 0, 0, 0, 0, false),
    pbrPart(coneGeo(0.028, 0.13, 6), goldMat, 0, 1.275, 0, 0, 0, 0, false),
    tentPennantMesh
  );

  // 3) 正前（+X）斜切金框绯红医疗纹章盾徽（黄金圣十字 + 圣杯浮雕 + 四角鎏金铆钉）
  const crest = new THREE.Group();
  crest.position.set(0.49, 0.83, 0);
  crest.rotation.z = 0.28;
  crest.add(
    pbrPart(boxGeo(0.026, 0.258, 0.228), goldMat, -0.004, 0, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.032, 0.218, 0.186), crimsonMat, 0.002, 0, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.038, 0.15, 0.036), goldMat, 0.012, 0.01, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.038, 0.036, 0.13), goldMat, 0.012, 0.03, 0, 0, 0, 0, false),
    // 迷你圣杯底座与杯盏浮雕 + 四角鎏金铆钉
    pbrPart(cylGeo(0.038, 0.018, 0.045, 8), goldMat, 0.026, -0.02, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.028, 0.032, 0.016, 8), goldMat, 0.026, -0.06, 0, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016,  0.105, -0.090, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016,  0.105,  0.090, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016, -0.105, -0.090, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016, -0.105,  0.090, 0, 0, 0, false)
  );
  g.add(crest);

  // 4) 帐内敞开可见木制医药箱 + 帐门外侧陈旧橡木药剂圆凳（摆满微光红宝石/琥珀治愈药瓶）+ 锻铜圣堂挂灯（userData.lamp = true）
  const chest = new THREE.Group();
  chest.position.set(0.14, 0.065, -0.10);
  chest.rotation.y = 0.24;
  chest.add(
    pbrPart(boxGeo(0.24, 0.18, 0.34), oakMat, 0, 0.09, 0),
    pbrPart(boxGeo(0.26, 0.035, 0.36), ironMat, 0, 0.17, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.25, 0.19, 0.036), ironMat, 0, 0.09, -0.12, 0, 0, 0, false),
    pbrPart(boxGeo(0.25, 0.19, 0.036), ironMat, 0, 0.09, 0.12, 0, 0, 0, false),
    pbrPart(boxGeo(0.02, 0.08, 0.024), goldMat, 0.125, 0.10, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.02, 0.024, 0.08), goldMat, 0.125, 0.10, 0, 0, 0, 0, false),
    // 药箱顶部治愈翡翠药瓶与绷带卷
    pbrPart(cylGeo(0.028, 0.034, 0.085, 8), potionMat, 0.02, 0.23, 0.07, 0, 0, 0, false),
    pbrPart(cylGeo(0.022, 0.026, 0.065, 8), potionMat, -0.04, 0.22, -0.05, 0, 0, 0, false),
    pbrPart(cylGeo(0.032, 0.032, 0.10, 8), canvasCream, 0.04, 0.21, -0.08, Math.PI / 2, 0, 0.4, false)
  );
  g.add(chest);

  // 帐门右侧外置风化橡木三足药剂补给凳（精确贴地 y = 0），托举微光红宝石/琥珀治愈药瓶与卷绷带
  const stool = new THREE.Group();
  stool.position.set(0.57, 0, -0.34);
  stool.add(
    pbrPart(cylGeo(0.118, 0.108, 0.030, 10), oakMat, 0, 0.21, 0),
    pbrPart(torusGeo(0.112, 0.008, 5, 12), ironMat, 0, 0.20, 0, Math.PI / 2, 0, 0, false)
  );
  for (let li = 0; li < 3; li++) {
    const la = (li / 3) * Math.PI * 2 + 0.35;
    stool.add(pbrPart(cylGeo(0.015, 0.018, 0.205, 6), darkWood, Math.cos(la) * 0.068, 0.106, Math.sin(la) * 0.068, Math.sin(la) * 0.08, 0, -Math.cos(la) * 0.08));
  }
  const phial1 = pbrPart(cylGeo(0.020, 0.032, 0.082, 8), rubyPhial, 0.035, 0.266, 0.028, 0, 0, 0, false);
  const phial2 = pbrPart(cylGeo(0.018, 0.028, 0.068, 8), amberPhial, -0.042, 0.259, 0.018, 0, 0, 0, false);
  phial1.userData.lamp = phial2.userData.lamp = true;
  stool.add(
    phial1,
    pbrPart(cylGeo(0.015, 0.017, 0.022, 6), goldMat, 0.035, 0.312, 0.028, 0, 0, 0, false),
    pbrPart(cylGeo(0.012, 0.012, 0.018, 6), darkWood, 0.035, 0.328, 0.028, 0, 0, 0, false),
    phial2,
    pbrPart(cylGeo(0.014, 0.016, 0.020, 6), goldMat, -0.042, 0.298, 0.018, 0, 0, 0, false),
    pbrPart(cylGeo(0.010, 0.010, 0.016, 6), darkWood, -0.042, 0.312, 0.018, 0, 0, 0, false),
    pbrPart(cylGeo(0.026, 0.026, 0.084, 8), canvasCream, 0.00, 0.250, -0.048, 0, 0.5, Math.PI / 2, false)
  );
  g.add(stool);

  // 门柱外侧锻铜圣堂暖光挂灯（带吊环、四柱铜笼框与暖光灯核 userData.lamp = true）
  const lanGrp = new THREE.Group();
  lanGrp.position.set(0.55, 0.62, 0.23);
  lanGrp.add(
    pbrPart(boxGeo(0.15, 0.028, 0.028), ironMat, 0.03, 0.075, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.022, 0.006, 5, 10), goldMat, 0.095, 0.062, 0, 0, 0, 0, false),
    pbrPart(coneGeo(0.064, 0.052, 6), goldMat, 0.095, 0.032, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.056, 0.008, 5, 12), goldMat, 0.095, 0.008, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.046, 0.008, 5, 12), goldMat, 0.095, -0.062, 0, Math.PI / 2, 0, 0, false),
    pbrPart(coneGeo(0.044, 0.040, 6), goldMat, 0.095, -0.086, 0, Math.PI, 0, 0, false),
    pbrPart(octGeo(0.016), goldMat, 0.095, -0.112, 0, 0, 0, 0, false)
  );
  for (let mi = 0; mi < 4; mi++) {
    const ma = (mi / 4) * Math.PI * 2 + Math.PI / 4;
    lanGrp.add(pbrPart(cylGeo(0.005, 0.005, 0.076, 5), goldMat, 0.095 + Math.cos(ma) * 0.048, -0.027, Math.sin(ma) * 0.048, 0, 0, 0, false));
  }
  const lanCore = pbrPart(octGeo(0.048), lampGlow, 0.095, -0.027, 0, 0, 0, 0, false);
  lanCore.userData.lamp = true;
  lanGrp.add(lanCore);
  g.add(lanGrp);

  const innerCandle = pbrPart(octGeo(0.044), lampGlow, 0.02, 0.56, 0.08, 0, 0, 0, false);
  innerCandle.userData.lamp = true;
  g.add(innerCandle);

  // Wave 93 近景微叙事细节：360° 帐壁三向鎏金圣十字医疗纹章盾徽（左右/后方视角均清晰可辨，自动同步 cb-mode）+ 地钉缠绳环 + 战地皮药包与药酒小桶
  for (const ma of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const wallMed = new THREE.Group();
    wallMed.position.set(Math.cos(ma) * 0.506, 0.43, Math.sin(ma) * 0.506);
    wallMed.rotation.y = -ma;
    wallMed.add(
      pbrPart(boxGeo(0.018, 0.24, 0.20), goldMat, 0, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.20, 0.16), canvasCream, 0.004, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.034, 0.14, 0.038), crimsonMat, 0.008, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.038, 0.038, 0.13), crimsonMat, 0.008, 0.01, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.020), goldMat, 0.028, 0.01, 0, 0, 0, 0, false)
    );
    g.add(wallMed);
  }
  for (let i = 1; i < 8; i += 2) {
    const pa = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.add(pbrPart(torusGeo(0.028, 0.008, 5, 10), ropeMat, Math.cos(pa) * 0.70, 0.068, Math.sin(pa) * 0.70, Math.PI / 2, 0, 0, false));
  }
  // 帐侧外置医官皮质药囊与铁箍草药补给桶（精确落地 minY > 0.005）
  const medKeg = new THREE.Group();
  medKeg.position.set(-0.46, 0, 0.42);
  medKeg.rotation.y = 0.55;
  medKeg.add(
    pbrPart(cylGeo(0.092, 0.084, 0.24, 10), oakMat, 0, 0.125, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.093, 0.010, 5, 12), ironMat, 0, 0.185, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.089, 0.010, 5, 12), goldMat, 0, 0.075, 0, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.12, 0.09), darkWood, 0.15, 0.068, 0.05, 0, -0.35, 0, false),
    pbrPart(boxGeo(0.165, 0.032, 0.098), goldMat, 0.15, 0.095, 0.05, 0, -0.35, 0, false),
    pbrPart(octGeo(0.018), goldMat, 0.18, 0.075, 0.095, 0, 0, 0, false)
  );
  g.add(medKeg);

  g.userData.warMachine = 'tent';
  _attachCbSync(tentPennantMesh, g, [
    { mat: crimsonMat, stdCol: 0xc82a34, cbCol: 0xd55e00, stdEm: 0x681c22, cbEm: 0x642800 },
    { mat: potionMat,  stdCol: 0x34d399, cbCol: 0x009e73, stdEm: 0x059669, cbEm: 0x00664b },
    { mat: rubyPhial,  stdCol: 0xf43f5e, cbCol: 0xcc79a7, stdEm: 0xe11d48, cbEm: 0x8a3d68 },
  ]);
  return g;
}

/**
 * 皇家军需弹药补给车（Ammo Cart）
 * 双铁箍辐条战轮橡木板车 + 锻铁包角 + 满载银簇羽箭的叠放箭筒木桶 + 盘卷麻绳 + 备用反曲弓胚
 */
export function makeAmmoCartModel() {
  const g = new THREE.Group();
  const oakMat = P(0x8c6136, { roughness: 0.76, metalness: 0.04, emissive: 0x362414, emissiveIntensity: 0.44, envMapIntensity: 0.42 });
  const oakLight = P(0xa47548, { roughness: 0.74, metalness: 0.04, emissive: 0x342312, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
  const oakDark = P(0x744e2d, { roughness: 0.80, metalness: 0.04, emissive: 0x322012, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
  const ironMat = P(0x606e82, { roughness: 0.34, metalness: 0.56, emissive: 0x243246, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const steelMat = P(0xcfdff0, { roughness: 0.22, metalness: 0.62, emissive: 0x1e2c3e, emissiveIntensity: 0.18, envMapIntensity: 0.48 });
  const brassMat = P(0xf2c244, { roughness: 0.24, metalness: 0.68, emissive: 0x664400, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const ropeMat = P(0xc9aa6e, { roughness: 0.86, metalness: 0.04, emissive: 0x2a2212, emissiveIntensity: 0.20, envMapIntensity: 0.38 });
  const featherWhite = P(0xf0e9d8, { roughness: 0.74, metalness: 0.04, envMapIntensity: 0.42 });
  const featherRed = P(0xd02e32, { roughness: 0.68, metalness: 0.06, emissive: 0x4c1216, emissiveIntensity: 0.38, envMapIntensity: 0.44 });
  const fletchGold = P(0xf7cb48, { roughness: 0.28, metalness: 0.50, emissive: 0x7a4f00, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const royalBlue = P(0x2f68ce, { roughness: 0.54, metalness: 0.14, emissive: 0x122b66, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
  const leatherMat = P(0x84522f, { roughness: 0.78, metalness: 0.05, emissive: 0x2c1a0e, emissiveIntensity: 0.34, envMapIntensity: 0.40 });

  // 1) 双铁箍辐条车轮（含锻铜外轮毂穹帽与护环，精准贴地 y = 0）+ 粗橡木车轴 + 雕花橡木双牵引车辕与锻铜套环
  const wheelR = 0.32;
  const wheels = [];
  for (const sz of [-0.44, 0.44]) {
    const sgn = Math.sign(sz);
    const wh = buildSpokedWheel(wheelR, oakMat, ironMat, brassMat);
    // 锻铁六角轮毂盖、黄铜护环与横插轴销（近景特写清晰闪亮）
    wh.add(
      pbrPart(torusGeo(0.058, 0.011, 6, 12), brassMat, 0, 0, sgn * 0.072, 0, 0, 0, false),
      pbrPart(cylGeo(0.036, 0.054, 0.032, 6), ironMat, 0, 0, sgn * 0.088, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.009, 0.009, 0.075, 6), brassMat, 0, 0, sgn * 0.104, 0, 0, 0, false)
    );
    wh.position.set(-0.04, wheelR, sz);
    g.add(wh);
    wheels.push(wh);
  }
  g.add(
    pbrPart(boxGeo(0.11, 0.11, 0.90), oakDark, -0.04, wheelR, 0),
    // 朝 +X 双雕花橡木牵引车辕（前端锥形收尖 + 黄铜箍环 + 挽具牵引铁环）+ 牵引横木 + 铁靴驻车前撑腿（底端 y = 0）
    pbrPart(boxGeo(0.56, 0.056, 0.056), oakMat, 0.62, 0.36, -0.26),
    pbrPart(boxGeo(0.56, 0.056, 0.056), oakMat, 0.62, 0.36,  0.26),
    pbrPart(cylGeo(0.022, 0.034, 0.14, 8), oakLight, 0.94, 0.36, -0.26, 0, 0, -Math.PI / 2),
    pbrPart(cylGeo(0.022, 0.034, 0.14, 8), oakLight, 0.94, 0.36,  0.26, 0, 0, -Math.PI / 2),
    pbrPart(cylGeo(0.036, 0.036, 0.042, 8), brassMat, 0.89, 0.36, -0.26, 0, 0, Math.PI / 2, false),
    pbrPart(cylGeo(0.036, 0.036, 0.042, 8), brassMat, 0.89, 0.36,  0.26, 0, 0, Math.PI / 2, false),
    pbrPart(torusGeo(0.032, 0.008, 6, 12), brassMat, 1.02, 0.36, -0.26, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.032, 0.008, 6, 12), brassMat, 1.02, 0.36,  0.26, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(0.055, 0.055, 0.58), oakDark, 0.82, 0.36, 0),
    pbrPart(boxGeo(0.055, 0.34, 0.055), oakDark, 0.44, 0.17, -0.26),
    pbrPart(boxGeo(0.055, 0.34, 0.055), oakDark, 0.44, 0.17,  0.26),
    pbrPart(boxGeo(0.068, 0.048, 0.068), ironMat, 0.44, 0.024, -0.26, 0, 0, 0, false),
    pbrPart(boxGeo(0.068, 0.048, 0.068), ironMat, 0.44, 0.024,  0.26, 0, 0, 0, false)
  );

  // 2) 橡木补给车厢 + 四角锻铁包角铁箍 + 侧壁加固铁带与皇家军需纹章盾牌 + 皇家黄铜前车徽
  g.add(
    pbrPart(boxGeo(0.88, 0.075, 0.72), oakDark, -0.02, 0.39, 0),
    pbrPart(boxGeo(0.88, 0.26, 0.055), oakMat, -0.02, 0.54, -0.34),
    pbrPart(boxGeo(0.88, 0.26, 0.055), oakMat, -0.02, 0.54, 0.34),
    pbrPart(boxGeo(0.055, 0.26, 0.72), oakMat, 0.40, 0.54, 0),
    pbrPart(boxGeo(0.055, 0.26, 0.72), oakMat, -0.44, 0.54, 0),
    // 车厢顶沿锻铁护边条与前车徽
    pbrPart(boxGeo(0.90, 0.028, 0.064), ironMat, -0.02, 0.675, -0.34, 0, 0, 0, false),
    pbrPart(boxGeo(0.90, 0.028, 0.064), ironMat, -0.02, 0.675,  0.34, 0, 0, 0, false),
    pbrPart(boxGeo(0.032, 0.16, 0.14), brassMat, 0.432, 0.55, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.036), brassMat, 0.452, 0.55, 0, 0, 0, 0, false),
    // 后挡板黄铜锁扣铰链与锻铁铆钉
    pbrPart(boxGeo(0.028, 0.044, 0.24), brassMat, -0.472, 0.60, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.028, 0.044, 0.24), brassMat, -0.472, 0.48, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.024), brassMat, -0.486, 0.54, 0, 0, 0, 0, false)
  );
  // 车厢双侧加固锻铁肋带与蓝金军需纹章盾饰
  let ammoCrestHost = null;
  for (const sz of [-0.368, 0.368]) {
    const sgn = Math.sign(sz);
    const ammoBlueCrest = pbrPart(boxGeo(0.22, 0.095, 0.026), royalBlue, -0.01, 0.55, sz + sgn * 0.010, 0, 0, 0, false);
    if (!ammoCrestHost) ammoCrestHost = ammoBlueCrest;
    g.add(
      pbrPart(boxGeo(0.044, 0.28, 0.022), ironMat, -0.22, 0.54, sz, 0, 0, 0, false),
      pbrPart(boxGeo(0.044, 0.28, 0.022), ironMat,  0.20, 0.54, sz, 0, 0, 0, false),
      pbrPart(boxGeo(0.28, 0.135, 0.022), brassMat, -0.01, 0.55, sz + sgn * 0.008, 0, 0, 0, false),
      ammoBlueCrest,
      pbrPart(octGeo(0.024), brassMat, -0.01, 0.55, sz + sgn * 0.026, 0, 0, 0, false)
    );
  }
  for (const [cx, cz] of [[-0.45, -0.35], [0.41, -0.35], [-0.45, 0.35], [0.41, 0.35]]) {
    g.add(
      pbrPart(boxGeo(0.075, 0.31, 0.075), ironMat, cx, 0.54, cz, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), brassMat, cx + Math.sign(cx) * 0.032, 0.63, cz, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), brassMat, cx + Math.sign(cx) * 0.032, 0.46, cz, 0, 0, 0, false)
    );
  }

  // 3) 3 只铁箍箭筒木桶 + 鎏金羽重矢 + 铁箍弩箭补给木箱与盘卷麻绳（高度自然延伸至 ~1.10）
  const addArrow = (parent, x, y, z, rx, rz, fletchKind = 0) => {
    const fMat = fletchKind === 0 ? fletchGold : (fletchKind === 1 ? featherRed : featherWhite);
    const aGrp = new THREE.Group();
    aGrp.position.set(x, y, z);
    aGrp.rotation.set(rx, 0, rz);
    aGrp.add(
      pbrPart(cylGeo(0.011, 0.011, 0.48, 6), oakLight, 0, 0.22, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.025, 0.085, 4), steelMat, 0, 0.49, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.046, 0.090, 0.008), fMat, 0, 0.36, 0, 0, 0.4, 0, false),
      pbrPart(boxGeo(0.008, 0.090, 0.046), fMat, 0, 0.36, 0, 0, 0.4, 0, false)
    );
    parent.add(aGrp);
  };
  const barrelDefs = [
    [-0.19, 0.62, -0.14, 0.04, 0.08],
    [-0.18, 0.62, 0.16, -0.05, -0.06],
    [0.14, 0.60, -0.14, 0.06, -0.10],
  ];
  for (let bi = 0; bi < barrelDefs.length; bi++) {
    const [bx, by, bz, rx, rz] = barrelDefs[bi];
    const bGrp = new THREE.Group();
    bGrp.position.set(bx, by, bz);
    bGrp.rotation.set(rx, 0, rz);
    bGrp.add(
      pbrPart(cylGeo(0.145, 0.132, 0.38, 10), oakLight, 0, 0, 0),
      pbrPart(cylGeo(0.130, 0.130, 0.02, 10), oakDark, 0, 0.185, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.142, 0.015, 6, 14), ironMat, 0, -0.10, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.146, 0.015, 6, 14), brassMat, 0, 0.10, 0, Math.PI / 2, 0, 0, false)
    );
    const arrowOffsets = [
      [0, 0, 0.02, -0.04], [-0.055, 0.045, 0.12, 0.10], [0.055, 0.04, -0.10, -0.12],
      [-0.04, -0.055, -0.12, 0.08], [0.048, -0.05, 0.10, -0.08],
    ];
    for (let ai = 0; ai < arrowOffsets.length; ai++) {
      const [ax, az, arx, arz] = arrowOffsets[ai];
      addArrow(bGrp, ax, 0.04, az, arx, arz, (ai + bi) % 3);
    }
    g.add(bGrp);
  }
  // 前右角铁箍重弩箭补给箱（敞口齐整码放金羽破甲重箭）+ 旁侧捆扎皮革箭囊
  const crate = new THREE.Group();
  crate.position.set(0.16, 0.525, 0.14);
  crate.rotation.y = -0.14;
  crate.add(
    pbrPart(boxGeo(0.26, 0.19, 0.24), oakDark, 0, 0, 0),
    pbrPart(boxGeo(0.275, 0.032, 0.255), ironMat, 0, -0.075, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.275, 0.032, 0.255), ironMat, 0,  0.075, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.056, 0.072, 0.024), brassMat, 0.135, 0.01, 0, 0, 0, 0, false)
  );
  for (const bz of [-0.06, 0, 0.06]) {
    crate.add(
      pbrPart(cylGeo(0.012, 0.012, 0.34, 6), oakLight, 0.02, 0.115, bz, 0, 0, -Math.PI / 2, false),
      pbrPart(coneGeo(0.024, 0.065, 4), steelMat, 0.20, 0.115, bz, 0, 0, -Math.PI / 2, false),
      pbrPart(boxGeo(0.065, 0.038, 0.008), fletchGold, -0.12, 0.115, bz, 0, 0, 0, false)
    );
  }
  g.add(crate);

  g.add(
    pbrPart(cylGeo(0.072, 0.062, 0.32, 8), leatherMat, -0.02, 0.60, 0.22, -0.14, 0, -0.12),
    pbrPart(torusGeo(0.070, 0.013, 6, 12), brassMat, -0.02, 0.68, 0.22, Math.PI / 2 - 0.14, 0, -0.12, false)
  );
  addArrow(g, -0.02, 0.62, 0.22, -0.10, -0.08, 0);
  addArrow(g, -0.05, 0.62, 0.20, -0.06, 0.06, 1);
  // 车厢右侧外挂备用盘绳
  g.add(pbrPart(torusGeo(0.10, 0.022, 7, 16), ropeMat, -0.24, 0.54, 0.40, 0, 0, 0, false));

  // 4) 车厢左侧外挂雕刻紫杉木备用反曲弓胚（含黄铜弓把与紧绷弓弦）
  const bowGrp = new THREE.Group();
  bowGrp.position.set(-0.02, 0.58, -0.40);
  bowGrp.rotation.set(0, 0, 0.18);
  bowGrp.add(
    pbrPart(torusGeo(0.32, 0.022, 6, 16, Math.PI * 0.86), oakLight, 0, -0.10, 0, 0, 0, Math.PI * 0.07, false),
    pbrPart(cylGeo(0.028, 0.028, 0.10, 8), brassMat, 0, 0.22, 0, 0, 0, Math.PI / 2, false),
    pbrPart(cylGeo(0.008, 0.008, 0.61, 6), ropeMat, 0, -0.02, 0, 0, 0, Math.PI / 2, false)
  );
  g.add(bowGrp);

  // Wave 79：前右车柱锻铜军需夜行灯笼（userData.lamp = true，午夜/黄昏轮廓明晰，100% cachedGeo 零增高）
  const ammoLanGlow = P(0xffe284, { roughness: 0.22, metalness: 0.14, emissive: 0xffaa24, emissiveIntensity: 1.04, envMapIntensity: 0.46 });
  const ammoLan = new THREE.Group();
  ammoLan.position.set(0.45, 0.72, 0.35);
  ammoLan.add(
    pbrPart(cylGeo(0.012, 0.012, 0.12, 6), ironMat, -0.02, -0.02, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.08, 0.020, 0.020), ironMat, 0.02, 0.04, 0, 0, 0, 0, false),
    pbrPart(coneGeo(0.048, 0.038, 6), brassMat, 0.055, 0.018, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.040, 0.007, 5, 10), brassMat, 0.055, -0.042, 0, Math.PI / 2, 0, 0, false)
  );
  const ammoLanCore = pbrPart(octGeo(0.038), ammoLanGlow, 0.055, -0.016, 0, 0, 0, 0, false);
  ammoLanCore.userData.lamp = true;
  ammoLan.add(ammoLanCore);
  g.add(ammoLan);

  // Wave 93 近景微叙事细节：后栏捆扎防雨帆布卷（双皮革铜扣束带）+ 右侧外挂锻铁驻车轮楔与挂钩
  g.add(
    pbrPart(cylGeo(0.056, 0.056, 0.62, 10), featherWhite, -0.46, 0.70, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.059, 0.010, 5, 12), leatherMat, -0.46, 0.70, -0.18, 0, 0, 0, false),
    pbrPart(torusGeo(0.059, 0.010, 5, 12), leatherMat, -0.46, 0.70,  0.18, 0, 0, 0, false),
    pbrPart(boxGeo(0.026, 0.026, 0.032), brassMat, -0.518, 0.70, -0.18, 0, 0, 0, false),
    pbrPart(boxGeo(0.026, 0.026, 0.032), brassMat, -0.518, 0.70,  0.18, 0, 0, 0, false),
    // 右侧外挂驻车轮楔与黄铜挂环
    pbrPart(torusGeo(0.022, 0.006, 5, 10), brassMat, 0.25, 0.56, 0.39, 0, Math.PI / 2, 0, false),
    pbrPart(coneGeo(0.052, 0.11, 3), oakDark, 0.25, 0.49, 0.395, 0, 0, 0.35, false),
    pbrPart(boxGeo(0.082, 0.018, 0.032), ironMat, 0.25, 0.46, 0.395, 0, 0, 0.35, false)
  );

  g.userData.warMachine = 'ammo';
  g.userData.wheels = wheels;
  _attachCbSync(ammoCrestHost, g, [
    { mat: royalBlue,  stdCol: 0x2f68ce, cbCol: 0x56b4e9, stdEm: 0x122b66, cbEm: 0x185078 },
    { mat: featherRed, stdCol: 0xd02e32, cbCol: 0xd55e00, stdEm: 0x4c1216, cbEm: 0x642800 },
  ]);
  return g;
}

/**
 * 博物馆级皇家攻城投石车（Siege Catapult）
 * 重型榫卯橡木底盘 + 四只铁箍辐条战轮 + 粗麻扭力绞绳与棘轮绞盘 + 绯金皇家攻城盾侧板 + 可绕 armPivot 抛射的铁框火石投臂
 * 归一化高度 h ~ 1.56，精准贴地 y = 0，正朝 +X 战场方向，100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeSiegeCatapultModel() {
  const g = new THREE.Group();
  const oakMat     = P(0x8c6136, { roughness: 0.76, metalness: 0.04, emissive: 0x362414, emissiveIntensity: 0.44, envMapIntensity: 0.42 });
  const oakLight   = P(0xa47546, { roughness: 0.72, metalness: 0.04, emissive: 0x342312, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
  const oakDark    = P(0x744e2d, { roughness: 0.80, metalness: 0.04, emissive: 0x3c2818, emissiveIntensity: 0.50, envMapIntensity: 0.40 });
  const ironMat    = P(0x627084, { roughness: 0.34, metalness: 0.56, emissive: 0x2d3e56, emissiveIntensity: 0.45, envMapIntensity: 0.46 });
  const brassMat   = P(0xf4c546, { roughness: 0.24, metalness: 0.68, emissive: 0x6b4800, emissiveIntensity: 0.25, envMapIntensity: 0.48 });
  const ropeMat    = P(0xd4b67c, { roughness: 0.82, metalness: 0.04, emissive: 0x2a2212, emissiveIntensity: 0.20, envMapIntensity: 0.40 });
  const crimsonMat = P(0xc82a34, { roughness: 0.54, metalness: 0.14, emissive: 0x4e1218, emissiveIntensity: 0.42, envMapIntensity: 0.44 });
  const stoneCore  = P(0x6e6258, { roughness: 0.82, metalness: 0.10, emissive: 0x4e1e0a, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
  const magmaGlow  = P(0xff922b, { roughness: 0.28, metalness: 0.12, emissive: 0xff5a12, emissiveIntensity: 1.24, envMapIntensity: 0.48 });
  const flameCore  = P(0xfff099, { roughness: 0.22, metalness: 0.10, emissive: 0xffc830, emissiveIntensity: 1.36, envMapIntensity: 0.48 });

  // 1) 四只重型铁箍辐条战轮（轮半径 0.29，底缘严密贴地 y = 0）+ 双粗橡木轮轴与锻铁轴箍
  const wheelR = 0.29;
  const wheels = [];
  for (const wx of [-0.46, 0.46]) {
    g.add(
      pbrPart(boxGeo(0.11, 0.11, 0.98), oakDark, wx, wheelR, 0),
      pbrPart(boxGeo(0.13, 0.13, 0.075), ironMat, wx, wheelR, -0.36, 0, 0, 0, false),
      pbrPart(boxGeo(0.13, 0.13, 0.075), ironMat, wx, wheelR,  0.36, 0, 0, 0, false)
    );
    for (const wz of [-0.49, 0.49]) {
      const sgn = Math.sign(wz);
      const wh = buildSpokedWheel(wheelR, oakMat, ironMat, brassMat);
      wh.add(
        pbrPart(torusGeo(0.052, 0.010, 6, 12), brassMat, 0, 0, sgn * 0.064, 0, 0, 0, false),
        pbrPart(cylGeo(0.032, 0.046, 0.030, 6), ironMat, 0, 0, sgn * 0.080, Math.PI / 2, 0, 0, false),
        pbrPart(octGeo(0.020), brassMat, 0, 0, sgn * 0.098, 0, 0, 0, false)
      );
      wh.position.set(wx, wheelR, wz);
      g.add(wh);
      wheels.push(wh);
    }
  }

  // 2) 重型榫卯橡木主车架纵梁、三道横梁、厚木甲板与四角锻铁包角铆钉
  let catapultShieldHost = null;
  for (const sz of [-0.35, 0.35]) {
    g.add(pbrPart(boxGeo(1.42, 0.13, 0.11), oakMat, 0, 0.36, sz));
    // 纵梁两段斜撑加固与 A 字重型立柱构架
    g.add(
      pbrPart(boxGeo(0.10, 0.76, 0.10), oakMat, 0.32, 0.76, sz, 0, 0, 0.28),
      pbrPart(boxGeo(0.10, 0.84, 0.10), oakDark, -0.14, 0.76, sz, 0, 0, -0.46),
      pbrPart(boxGeo(0.14, 0.14, 0.13), ironMat, 0.18, 1.07, sz, 0, 0, 0, false),
      pbrPart(sphGeo(0.022), brassMat, 0.18, 1.07, sz + Math.sign(sz) * 0.068, 0, 0, 0, false)
    );
    // 绯金皇家攻城盾侧护板（金框 + 绯红盾面 + 中央锻铜穹顶盾脐圈与四角鎏金铆钉）
    const shZ = sz + Math.sign(sz) * 0.072;
    const sgn = Math.sign(sz);
    const catShieldFace = pbrPart(boxGeo(0.68, 0.17, 0.034), crimsonMat, 0.0, 0.47, shZ, 0, 0, 0, false);
    if (!catapultShieldHost) catapultShieldHost = catShieldFace;
    g.add(
      pbrPart(boxGeo(0.76, 0.24, 0.028), brassMat, 0.0, 0.47, shZ, 0, 0, 0, false),
      catShieldFace,
      pbrPart(cylGeo(0.048, 0.064, 0.026, 10), brassMat, 0.0, 0.47, shZ + sgn * 0.018, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.062, 0.010, 6, 14), brassMat, 0.0, 0.47, shZ + sgn * 0.020, 0, 0, 0, false),
      pbrPart(octGeo(0.038), brassMat, -0.22, 0.47, shZ + sgn * 0.018, 0, 0, 0, false),
      pbrPart(octGeo(0.044), brassMat,  0.00, 0.47, shZ + sgn * 0.032, 0, 0, 0, false),
      pbrPart(octGeo(0.038), brassMat,  0.22, 0.47, shZ + sgn * 0.018, 0, 0, 0, false),
      pbrPart(sphGeo(0.015), brassMat, -0.33, 0.545, shZ + sgn * 0.016, 0, 0, 0, false),
      pbrPart(sphGeo(0.015), brassMat,  0.33, 0.545, shZ + sgn * 0.016, 0, 0, 0, false),
      pbrPart(sphGeo(0.015), brassMat, -0.33, 0.395, shZ + sgn * 0.016, 0, 0, 0, false),
      pbrPart(sphGeo(0.015), brassMat,  0.33, 0.395, shZ + sgn * 0.016, 0, 0, 0, false)
    );
  }
  for (const cx of [-0.62, 0.0, 0.62]) {
    g.add(pbrPart(boxGeo(0.11, 0.12, 0.82), oakDark, cx, 0.36, 0));
  }
  for (const [bx, bz] of [[-0.68, -0.35], [0.68, -0.35], [-0.68, 0.35], [0.68, 0.35]]) {
    g.add(
      pbrPart(boxGeo(0.11, 0.15, 0.13), ironMat, bx, 0.36, bz, 0, 0, 0, false),
      pbrPart(sphGeo(0.020), brassMat, bx, 0.36, bz + Math.sign(bz) * 0.068, 0, 0, 0, false)
    );
  }
  g.add(
    pbrPart(boxGeo(1.22, 0.046, 0.60), oakLight, 0, 0.435, 0),
    // 顶部横置减震挡臂重梁（加裹缓冲麻绳软垫 + 中央黄铜瞄准垂球标尺）
    pbrPart(boxGeo(0.15, 0.15, 0.82), oakMat, 0.18, 1.07, 0),
    pbrPart(cylGeo(0.095, 0.095, 0.28, 10), ropeMat, 0.18, 1.07, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.098, 0.014, 6, 14), ironMat, 0.18, 1.07, -0.13, 0, 0, 0, false),
    pbrPart(torusGeo(0.098, 0.014, 6, 14), ironMat, 0.18, 1.07,  0.13, 0, 0, 0, false),
    pbrPart(torusGeo(0.068, 0.013, 6, 14), brassMat, 0.18, 1.21, 0, 0, Math.PI / 2, 0, false),
    pbrPart(boxGeo(0.010, 0.11, 0.010), brassMat, 0.18, 1.21, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.028), brassMat, 0.18, 1.29, 0, 0, 0, 0, false)
  );

  // 3) 粗麻扭力绞绳鼓 + 两侧锻铁棘轮齿盘 + 后置卷扬收臂绞盘与拉绳
  g.add(pbrPart(cylGeo(0.112, 0.112, 0.72, 12), ropeMat, 0.22, 0.48, 0, Math.PI / 2, 0, 0));
  for (const rz of [-0.24, -0.12, 0, 0.12, 0.24]) {
    g.add(pbrPart(torusGeo(0.115, 0.014, 5, 14), ironMat, 0.22, 0.48, rz, 0, 0, 0, false));
  }
  for (const sz of [-0.42, 0.42]) {
    const sgn = Math.sign(sz);
    // 前置扭力鼓锻铁棘轮 + 8 枚锻铜锁齿 + 中心铜环
    const tGear = new THREE.Group();
    tGear.position.set(0.22, 0.48, sz);
    tGear.add(
      pbrPart(cylGeo(0.125, 0.125, 0.04, 12), ironMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.068, 0.012, 6, 12), brassMat, 0, 0, sgn * 0.018, 0, 0, 0, false),
      pbrPart(octGeo(0.042), brassMat, 0, 0, sgn * 0.025, 0, 0, 0, false)
    );
    for (let ti = 0; ti < 8; ti++) {
      const ta = (ti / 8) * Math.PI * 2;
      tGear.add(pbrPart(boxGeo(0.024, 0.034, 0.030), brassMat, Math.cos(ta) * 0.128, Math.sin(ta) * 0.128, 0, 0, 0, ta, false));
    }
    g.add(tGear);

    // 后置绞盘支座与锻铜八齿棘轮 + 锻铁止回棘爪 + 木柄
    g.add(
      pbrPart(boxGeo(0.08, 0.26, 0.075), oakDark, -0.58, 0.54, sz * 0.84),
      pbrPart(cylGeo(0.016, 0.016, 0.24, 6), oakLight, -0.58, 0.60, sz * 1.05, 0.45 * sgn, 0, 0, false)
    );
    const wGear = new THREE.Group();
    wGear.position.set(-0.58, 0.60, sz * 0.96);
    wGear.add(
      pbrPart(cylGeo(0.082, 0.082, 0.032, 12), brassMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.036, 0.036, 0.042, 8), ironMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(boxGeo(0.082, 0.022, 0.020), ironMat, 0.046, 0.092, 0, 0, 0, -0.26, false)
    );
    for (let ti = 0; ti < 8; ti++) {
      const ta = (ti / 8) * Math.PI * 2;
      wGear.add(pbrPart(boxGeo(0.022, 0.032, 0.026), brassMat, Math.cos(ta) * 0.086, Math.sin(ta) * 0.086, 0, 0, 0, ta, false));
    }
    g.add(wGear);
  }
  g.add(
    pbrPart(cylGeo(0.064, 0.064, 0.72, 10), ironMat, -0.58, 0.60, 0, Math.PI / 2, 0, 0),
    pbrPart(cylGeo(0.074, 0.074, 0.34, 10), ropeMat, -0.58, 0.60, 0, Math.PI / 2, 0, 0, false)
  );

  // 4) 绕扭力轴旋转的攻城抛石长臂（armPivot，默认蓄力后仰 rz = 0.58，总高 ~1.58）+ 锻铁石兜 + 炽焰攻城巨石（slingStone）
  const armPivot = new THREE.Group();
  armPivot.position.set(0.22, 0.48, 0);
  armPivot.rotation.z = 0.58;
  armPivot.add(
    pbrPart(boxGeo(0.10, 0.94, 0.095), oakLight, 0, 0.46, 0),
    pbrPart(boxGeo(0.115, 0.06, 0.11), ironMat, 0, 0.24, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.115, 0.06, 0.11), ironMat, 0, 0.58, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.115, 0.06, 0.11), brassMat, 0, 0.82, 0, 0, 0, 0, false),
    // 锻铁肋条巨石抛兜（Bowl cup + 黄铜口环 + 侧加固铁爪）
    pbrPart(cylGeo(0.188, 0.112, 0.135, 10), ironMat, 0, 0.95, 0),
    pbrPart(torusGeo(0.188, 0.017, 6, 16), brassMat, 0, 1.01, 0, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(0.036, 0.156, 0.35), ironMat, 0, 0.95, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.35, 0.15, 0.036), ironMat, 0, 0.95, 0, 0, 0, 0, false)
  );
  // 炽焰裂纹攻城巨石（slingStone，含自发光岩浆核与火舌）
  const slingStone = new THREE.Group();
  slingStone.position.set(0, 1.045, 0);
  slingStone.add(pbrPart(dodecGeo(0.155), stoneCore, 0, 0, 0, 0.3, 0.5, 0.2));
  const f1 = pbrPart(octGeo(0.090), magmaGlow, 0.068, 0.075, 0.058, 0.4, 0.2, 0.3, false);
  const f2 = pbrPart(octGeo(0.082), magmaGlow, -0.075, 0.068, -0.048, -0.3, 0.6, 0.2, false);
  const f3 = pbrPart(coneGeo(0.072, 0.145, 6), flameCore, 0.0, 0.13, 0.0, 0.1, 0.4, -0.1, false);
  f1.userData.lamp = f2.userData.lamp = f3.userData.lamp = true;
  slingStone.add(f1, f2, f3);
  armPivot.add(slingStone);
  g.add(armPivot);

  // Wave 93 近景微叙事细节：前车头锻铁防撞横杠与双黄铜牵引环 + 后绞盘制动棘轮拉杆 + 备用粗麻绞绳卷 + 车架斜撑黄铜连接铁板
  g.add(
    pbrPart(boxGeo(0.068, 0.085, 0.86), ironMat, 0.725, 0.36, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.044, 0.011, 5, 12), brassMat, 0.775, 0.36, -0.24, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.044, 0.011, 5, 12), brassMat, 0.775, 0.36,  0.24, Math.PI / 2, 0, 0, false),
    pbrPart(octGeo(0.024), brassMat, 0.76, 0.36, 0, 0, 0, 0, false),
    // 后车台盘卷备用扭力麻绳与右侧绞盘锻铁制动杆
    pbrPart(torusGeo(0.095, 0.024, 6, 14), ropeMat, -0.34, 0.485, -0.18, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.088, 0.022, 6, 14), ropeMat, -0.34, 0.515, -0.18, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.014, 0.018, 0.34, 6), ironMat, -0.58, 0.74, 0.39, 0.22, 0, -0.28, false),
    pbrPart(sphGeo(0.028), brassMat, -0.625, 0.90, 0.425, 0, 0, 0, false)
  );
  for (const sz of [-0.35, 0.35]) {
    const sgn = Math.sign(sz);
    g.add(
      pbrPart(boxGeo(0.14, 0.14, 0.024), ironMat, 0.32, 0.45, sz + sgn * 0.062, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), brassMat, 0.32, 0.45, sz + sgn * 0.076, 0, 0, 0, false)
    );
  }

  g.userData.warMachine = 'catapult';
  g.userData.armPivot = armPivot;
  g.userData.slingStone = slingStone;
  g.userData.wheels = wheels;
  _attachCbSync(catapultShieldHost, g, [
    { mat: crimsonMat, stdCol: 0xc82a34, cbCol: 0xd55e00, stdEm: 0x4e1218, cbEm: 0x622600 },
  ]);
  return g;
}

/**
 * 博物馆级战场仪仗军旗（Battle Banner Standard）
 * @param {number} [side=0] 0 = 皇家蓝金阵营 / 1 = 暗黑绯铁阵营
 * 精准贴地 y = 0，总高 ~2.26，宽幅朝向 +Z 战场视角，100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeBattleBannerStandard(side = 0) {
  const enemy = side === 1;
  const g = new THREE.Group();
  const stonePlinth = P(enemy ? 0x8a7f7e : 0xbcb29f, { roughness: 0.78, metalness: 0.08, emissive: 0x2c282c, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
  const poleOak     = P(enemy ? 0x8a5d42 : 0x8e6238, { roughness: 0.74, metalness: 0.05, emissive: 0x362416, emissiveIntensity: 0.38, envMapIntensity: 0.42 });
  const ironMat     = P(enemy ? 0x748296 : 0x6a788c, { roughness: 0.34, metalness: 0.50, emissive: 0x283446, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
  const goldMat     = P(enemy ? 0xeaa938 : 0xf5c844, { roughness: 0.24, metalness: 0.66, emissive: 0x6e4a00, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const clothMain   = P(enemy ? 0xdc3b42 : 0x2e64cc, { roughness: 0.60, metalness: 0.08, emissive: enemy ? 0x6c1f26 : 0x183878, emissiveIntensity: enemy ? 0.56 : 0.46, envMapIntensity: 0.44, side: THREE.DoubleSide });
  const clothAccent = P(enemy ? 0xb82c34 : 0x244ea6, { roughness: 0.64, metalness: 0.08, emissive: enemy ? 0x601b22 : 0x142e66, emissiveIntensity: enemy ? 0.54 : 0.44, envMapIntensity: 0.42, side: THREE.DoubleSide });
  const emberGem    = P(enemy ? 0xff6b2b : 0xfff099, { roughness: 0.20, metalness: 0.18, emissive: enemy ? 0xe63612 : 0xf59e0b, emissiveIntensity: 1.15, envMapIntensity: 0.46 });

  // 1) 八角雕石旗座 + 浮雕纹章铭牌 + 四向金钉 + 锻铁插筒与黄铜束环（精准贴地 y = 0）
  g.add(
    pbrPart(cylGeo(0.22, 0.27, 0.10, 8), stonePlinth, 0, 0.05, 0),
    pbrPart(torusGeo(0.225, 0.014, 6, 8), goldMat, 0, 0.10, 0, Math.PI / 2, 0, Math.PI / 8, false),
    pbrPart(cylGeo(0.11, 0.15, 0.11, 8), ironMat, 0, 0.145, 0),
    pbrPart(torusGeo(0.115, 0.016, 6, 14), goldMat, 0, 0.195, 0, Math.PI / 2, 0, 0, false),
    // 铁箍包头高耸橡木旗杆（y = 0.14 .. 1.98）
    pbrPart(cylGeo(0.032, 0.040, 1.84, 10), poleOak, 0, 1.06, 0),
    pbrPart(cylGeo(0.044, 0.044, 0.075, 10), ironMat, 0, 0.42, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.040, 0.040, 0.070, 10), goldMat, 0, 1.18, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.042, 0.042, 0.085, 10), goldMat, 0, 1.82, 0, 0, 0, 0, false)
  );
  // 石座前后浮雕鎏金纹章铭牌（Embossed plinth heraldic plaques）+ 侧向金铆钉
  for (const pz of [-0.215, 0.215]) {
    const sgn = Math.sign(pz);
    g.add(
      pbrPart(boxGeo(0.165, 0.082, 0.022), goldMat,   0, 0.064, pz, -sgn * 0.22, 0, 0, false),
      pbrPart(boxGeo(0.125, 0.052, 0.026), clothMain, 0, 0.064, pz + sgn * 0.005, -sgn * 0.22, 0, 0, false),
      pbrPart(octGeo(0.020), goldMat,                 0, 0.066, pz + sgn * 0.018, 0, 0, 0, false)
    );
  }
  for (const px of [-0.22, 0.22]) {
    g.add(pbrPart(sphGeo(0.016), goldMat, px, 0.068, 0, 0, 0, 0, false));
  }

  // 2) 雕塑鎏金长枪矛尖顶冠（Lance-finial spearhead：玩家日冕翼护鎏金长枪；敌方暗铁双翼倒钩长枪 + 炽红烬石核）
  if (enemy) {
    g.add(
      pbrPart(cylGeo(0.056, 0.046, 0.06, 8), ironMat, 0, 1.98, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.062, 0.014, 6, 12), goldMat, 0, 1.96, 0, Math.PI / 2, 0, 0, false),
      pbrPart(boxGeo(0.16, 0.024, 0.032), goldMat, 0, 2.01, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.068, 0.30, 4), ironMat, 0, 2.15, 0, 0, Math.PI / 4, 0),
      pbrPart(coneGeo(0.036, 0.24, 4), goldMat, 0, 2.14, 0, 0, Math.PI / 4, 0, false),
      pbrPart(coneGeo(0.028, 0.15, 4), ironMat, -0.09, 2.04, 0, 0, 0,  0.52, false),
      pbrPart(coneGeo(0.028, 0.15, 4), ironMat,  0.09, 2.04, 0, 0, 0, -0.52, false)
    );
    const gem = pbrPart(octGeo(0.046), emberGem, 0, 2.03, 0, 0, 0, 0, false);
    gem.userData.lamp = true;
    g.add(gem);
  } else {
    g.add(
      pbrPart(torusGeo(0.068, 0.015, 6, 14), goldMat, 0, 1.96, 0, Math.PI / 2, 0, 0, false),
      pbrPart(sphGeo(0.052), goldMat, 0, 2.01, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.17, 0.024, 0.030), goldMat, 0, 2.04, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.024, 0.11, 4), goldMat, -0.088, 2.08, 0, 0, 0,  0.42, false),
      pbrPart(coneGeo(0.024, 0.11, 4), goldMat,  0.088, 2.08, 0, 0, 0, -0.42, false),
      pbrPart(coneGeo(0.066, 0.27, 4), goldMat, 0, 2.19, 0, 0, Math.PI / 4, 0)
    );
    const spearGem = pbrPart(octGeo(0.032), emberGem, 0, 2.04, 0.024, 0, 0, 0, false);
    spearGem.userData.lamp = true;
    g.add(spearGem);
  }

  // 3) 雕饰前置横杆 + 编织丝绸斜拉吊索（Braided silk crossbar cords）+ 两端矛饰与双结垂挂金流苏
  const barZ = 0.064;
  g.add(
    pbrPart(boxGeo(0.056, 0.056, 0.092), enemy ? ironMat : goldMat, 0, 1.82, barZ * 0.5, 0, 0, 0, false),
    pbrPart(cylGeo(0.022, 0.022, 0.86, 8), enemy ? ironMat : goldMat, 0, 1.82, barZ, 0, 0, Math.PI / 2)
  );
  for (const sx of [-0.44, 0.44]) {
    const dir = Math.sign(sx);
    g.add(
      // 从矛颈 (0, 1.94, 0.015) 斜拉至横杆外端 (dir*0.40, 1.83, barZ) 的丝金编织吊索与金绳珠
      pbrPart(cylGeo(0.010, 0.010, 0.42, 6), clothMain, dir * 0.20, 1.885, 0.040, 0.10, 0, dir * 1.29, false),
      pbrPart(sphGeo(0.018), goldMat, dir * 0.14, 1.90, 0.032, 0, 0, 0, false),
      pbrPart(sphGeo(0.018), goldMat, dir * 0.28, 1.86, 0.048, 0, 0, 0, false),
      pbrPart(sphGeo(0.036), goldMat, sx, 1.82, barZ, 0, 0, 0, false),
      pbrPart(coneGeo(0.028, 0.095, 6), enemy ? ironMat : goldMat, sx + dir * 0.055, 1.82, barZ, 0, 0, -dir * Math.PI / 2, false),
      // 垂挂双结编织丝金流苏绳穗
      pbrPart(cylGeo(0.009, 0.009, 0.26, 5), clothMain, sx, 1.68, barZ, 0, 0, 0, false),
      pbrPart(torusGeo(0.018, 0.006, 5, 10), goldMat, sx, 1.72, barZ, Math.PI / 2, 0, 0, false),
      pbrPart(sphGeo(0.026), goldMat, sx, 1.56, barZ, 0, 0, 0, false),
      pbrPart(coneGeo(0.042, 0.12, 8), goldMat, sx, 1.48, barZ, 0, 0, 0, false),
      pbrPart(octGeo(0.020), goldMat, sx, 1.40, barZ, 0, 0, 0, false)
    );
  }

  // 4) 垂挂扇贝燕尾刺绣军旗主体（bannerCloth 挂点支持战场微风拂动，整面清朗悬于旗杆前方零遮挡！）+ 双面浮雕阵营纹章盾徽
  const bannerCloth = new THREE.Group();
  bannerCloth.position.set(0, 1.80, barZ);
  // 旗面顶挂环（4 枚金扣）
  for (const rx of [-0.26, -0.09, 0.09, 0.26]) {
    bannerCloth.add(pbrPart(torusGeo(0.026, 0.007, 5, 10), goldMat, rx, 0.015, 0, 0, Math.PI / 2, 0, false));
  }
  // 旗面主体 + 两侧镶金刺绣纵边 + 中央深色竖纹底衬 + 底部三联扇贝燕尾垂舌与金穗
  const mainClothMesh = pbrPart(boxGeo(0.68, 0.80, 0.024), clothMain, 0, -0.42, 0);
  bannerCloth.add(
    mainClothMesh,
    pbrPart(boxGeo(0.28, 0.78, 0.027), clothAccent, 0, -0.42, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.044, 0.82, 0.028), goldMat, -0.32, -0.42, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.044, 0.82, 0.028), goldMat,  0.32, -0.42, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.68, 0.036, 0.028), goldMat, 0, -0.03, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.68, 0.036, 0.028), goldMat, 0, -0.81, 0, 0, 0, 0, false)
  );
  for (const lx of [-0.22, 0, 0.22]) {
    const lH = lx === 0 ? 0.28 : 0.21;
    bannerCloth.add(
      pbrPart(coneGeo(0.112, lH, 4), clothMain, lx, -0.82 - lH * 0.48, 0, Math.PI, Math.PI / 4, 0, false),
      pbrPart(octGeo(0.028), goldMat, lx, -0.84 - lH * 0.96, 0, 0, 0, 0, false)
    );
  }
  // 双面浮雕盾徽中心（正反两面皆精美可见！XYZ 欧拉先绕自身 Y 轴对齐八角面再绕 X 倾至 +Z 零斜切！）+ 鎏金纹章饰边与四角铆钉
  for (const fz of [-0.020, 0.020]) {
    const sgn = Math.sign(fz);
    bannerCloth.add(
      pbrPart(cylGeo(0.155, 0.155, 0.016, 8), goldMat, 0, -0.40, fz, Math.PI / 2, Math.PI / 8, 0, false),
      pbrPart(torusGeo(0.168, 0.012, 6, 16), goldMat, 0, -0.40, fz + sgn * 0.004, 0, 0, 0, false),
      pbrPart(cylGeo(0.118, 0.118, 0.020, 8), enemy ? ironMat : clothMain, 0, -0.40, fz, Math.PI / 2, Math.PI / 8, 0, false),
      // 上下纹章人字金绣饰带 + 盾徽四向鎏金鸢尾菱尖
      pbrPart(boxGeo(0.46, 0.020, 0.010), goldMat, 0, -0.14, fz + sgn * 0.004, 0, 0, 0, false),
      pbrPart(boxGeo(0.46, 0.020, 0.010), goldMat, 0, -0.66, fz + sgn * 0.004, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat,  0.00, -0.215, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat,  0.00, -0.585, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat, -0.185, -0.40, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat,  0.185, -0.40, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat, -0.26, -0.09, fz + sgn * 0.006, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat,  0.26, -0.09, fz + sgn * 0.006, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat, -0.26, -0.74, fz + sgn * 0.006, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat,  0.26, -0.74, fz + sgn * 0.006, 0, 0, 0, false)
    );
    const boss = pbrPart(octGeo(0.056), enemy ? emberGem : goldMat, 0, -0.40, fz + sgn * 0.016, 0, 0, 0, false);
    if (enemy) boss.userData.lamp = true;
    bannerCloth.add(boss);
    // 十字金饰星芒条（Wave 84 纵条微阶防近景共面 Z-Fight）
    bannerCloth.add(
      pbrPart(boxGeo(0.22, 0.026, 0.014), goldMat, 0, -0.40, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.24, 0.017), goldMat, 0, -0.40, fz + sgn * 0.008, 0, 0, 0, false)
    );
  }
  g.add(bannerCloth);

  g.userData.battleBanner = true;
  g.userData.side = side;
  g.userData.bannerCloth = bannerCloth;
  _attachCbSync(mainClothMesh, g, [
    { mat: clothMain,   stdCol: enemy ? 0xdc3b42 : 0x2e64cc, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x6c1f26 : 0x183878, cbEm: enemy ? 0x6e2c00 : 0x1c5680 },
    { mat: clothAccent, stdCol: enemy ? 0xb82c34 : 0x244ea6, cbCol: enemy ? 0xb24a00 : 0x3c92c8, stdEm: enemy ? 0x601b22 : 0x142e66, cbEm: enemy ? 0x562000 : 0x144064 },
  ]);
  return g;
}

/**
 * 博物馆级战场四角青铜火盆（Arena Corner Brazier）
 * @param {boolean} [isLava=false] true = 熔岩黑曜炽红火盆 / false = 王国石灰岩金铜火盆
 * 精准贴地 y = 0，总高 ~1.36，含 userData.{brazier:true, flame} 与 userData.lamp 发光炭床/火冠
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeBattleBrazierModel(isLava = false) {
  const g = new THREE.Group();
  const stoneMain  = P(isLava ? 0x766a78 : 0xc4baa8, { roughness: 0.82, metalness: 0.08, emissive: isLava ? 0x2c120a : 0x000000, emissiveIntensity: isLava ? 0.26 : 0, envMapIntensity: 0.42 });
  const stoneTrim  = P(isLava ? 0x8e7e86 : 0xd9d0be, { roughness: 0.76, metalness: 0.10, emissive: isLava ? 0x281008 : 0x000000, emissiveIntensity: isLava ? 0.22 : 0, envMapIntensity: 0.44 });
  const ironMat    = P(0x6e7d92, { roughness: 0.36, metalness: 0.48, emissive: 0x242e3e, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const bronzeMat  = P(isLava ? 0xb8723a : 0xc88a34, { roughness: 0.32, metalness: 0.56, emissive: 0x582c0c, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const brassMat   = P(0xf2c144, { roughness: 0.26, metalness: 0.64, emissive: 0x684600, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const emberMat   = P(isLava ? 0xff4c1a : 0xff7b1c, { roughness: 0.30, metalness: 0.10, emissive: isLava ? 0xe6290c : 0xf95c10, emissiveIntensity: 1.24, envMapIntensity: 0.46 });
  const flameOuter = P(isLava ? 0xff5a1f : 0xff9a24, { roughness: 0.28, metalness: 0.08, emissive: isLava ? 0xeb3410 : 0xff7314, emissiveIntensity: 1.26, envMapIntensity: 0.46 });
  const flameCore  = P(isLava ? 0xffd275 : 0xfff3a8, { roughness: 0.20, metalness: 0.06, emissive: isLava ? 0xff9c2a : 0xffd645, emissiveIntensity: 1.42, envMapIntensity: 0.46 });

  // 1) 二级雕花八角石座（底缘严密贴地 y = 0）+ 熔岩/鎏金嵌边环
  g.add(
    pbrPart(cylGeo(0.36, 0.42, 0.12, 8), stoneMain, 0, 0.06, 0),
    pbrPart(cylGeo(0.27, 0.33, 0.14, 8), stoneTrim, 0, 0.19, 0)
  );
  const plinthCollar = pbrPart(torusGeo(0.285, 0.022, 6, 16), isLava ? emberMat : brassMat, 0, 0.26, 0, Math.PI / 2, 0, 0, false);
  if (isLava) plinthCollar.userData.lamp = true;
  g.add(plinthCollar);

  // 2) 锻铁三足弧拱支架 + 中部约束铁环 + 黄铜铆钉
  g.add(
    pbrPart(torusGeo(0.185, 0.024, 6, 16), ironMat, 0, 0.50, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.23, 0.020, 6, 16), bronzeMat, 0, 0.72, 0, Math.PI / 2, 0, 0, false)
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
    const ca = Math.cos(a), sa = Math.sin(a);
    const legGrp = new THREE.Group();
    legGrp.rotation.y = -a;
    legGrp.add(
      pbrPart(boxGeo(0.058, 0.56, 0.058), ironMat, 0.21, 0.52, 0, 0, 0, 0.14),
      pbrPart(boxGeo(0.074, 0.08, 0.074), bronzeMat, 0.24, 0.28, 0, 0, 0, 0, false),
      pbrPart(sphGeo(0.024), brassMat, 0.22, 0.50, 0, 0, 0, 0, false),
      // 锻铁卷草弧形三足撑臂（Curved forged-iron scroll tripod buttresses + 黄铜卷心铆钉）
      pbrPart(torusGeo(0.082, 0.017, 6, 12, Math.PI * 1.22), ironMat, 0.285, 0.34, 0, 0, 0, -0.35, false),
      pbrPart(sphGeo(0.020), brassMat, 0.32, 0.34, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.074, 0.015, 6, 12, Math.PI * 1.15), ironMat, 0.255, 0.72, 0, 0, 0,  2.45, false),
      pbrPart(sphGeo(0.018), brassMat, 0.29, 0.73, 0, 0, 0, 0, false),
      // 火盆外缘垂挂青铜狮首提环
      pbrPart(sphGeo(0.036), brassMat, 0.34, 0.87, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.062, 0.013, 6, 12), brassMat, 0.37, 0.81, 0, 0, Math.PI / 2, 0, false)
    );
    g.add(legGrp);
    // 底部小石墩脚爪
    g.add(pbrPart(octGeo(0.036), bronzeMat, ca * 0.26, 0.27, sa * 0.26, 0, 0, 0, false));
  }

  // 3) 铆接雕纹青铜大火盆 + 鎏金卷草花丝沿环 + 锻铁透火炽炭格栅肋（Coal-grate ember ribs, userData.lamp）+ 12 枚锤纹铆钉
  g.add(
    pbrPart(cylGeo(0.36, 0.20, 0.26, 12), bronzeMat, 0, 0.85, 0),
    pbrPart(torusGeo(0.36, 0.028, 7, 18), ironMat, 0, 0.98, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.345, 0.014, 6, 18), brassMat, 0, 0.995, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.376, 0.011, 6, 18), brassMat, 0, 0.955, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.285, 0.016, 6, 16), ironMat, 0, 0.80, 0, Math.PI / 2, 0, 0, false)
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(pbrPart(sphGeo(0.017), i % 2 === 0 ? brassMat : bronzeMat, Math.cos(a) * 0.356, 0.935, Math.sin(a) * 0.356, 0, 0, 0, false));
    if (i % 2 === 0) {
      // 6 道透火炽炭格栅条 + 盆沿鎏金卷草拱弧（Sculpted gilded scroll-ring filigree）
      const rGrp = new THREE.Group();
      rGrp.rotation.y = a;
      const eRib = pbrPart(boxGeo(0.024, 0.10, 0.068), emberMat, 0.305, 0.87, 0, 0, 0, -0.42, false);
      eRib.userData.lamp = true;
      rGrp.add(
        eRib,
        pbrPart(boxGeo(0.026, 0.14, 0.022), ironMat, 0.302, 0.87, -0.044, 0, 0, -0.42, false),
        pbrPart(boxGeo(0.026, 0.14, 0.022), ironMat, 0.302, 0.87,  0.044, 0, 0, -0.42, false),
        pbrPart(sphGeo(0.016), brassMat, 0.270, 0.79, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.036, 0.0085, 5, 10, Math.PI * 1.15), brassMat, 0.378, 0.965, 0, 0, Math.PI / 2, 0.22, false),
        pbrPart(octGeo(0.015), brassMat, 0.382, 1.002, 0, 0, 0, 0, false)
      );
      g.add(rGrp);
    }
  }

  // 4) 炽热发红炭床与内圈白炽火炭核（Inner ember bed, userData.lamp = true）
  const coalBed = pbrPart(cylGeo(0.31, 0.26, 0.065, 10), emberMat, 0, 0.97, 0, 0, 0, 0, false);
  const innerAshRing = pbrPart(torusGeo(0.24, 0.026, 6, 14), flameOuter, 0, 0.992, 0, Math.PI / 2, 0, 0, false);
  coalBed.userData.lamp = innerAshRing.userData.lamp = true;
  g.add(coalBed, innerAshRing);
  for (const [cx, cz, s] of [[-0.12, 0.08, 0.055], [0.13, -0.06, 0.052], [0.02, -0.14, 0.048], [-0.08, -0.10, 0.044], [0.10, 0.11, 0.050]]) {
    const ch = pbrPart(octGeo(s), emberMat, cx, 1.00, cz, 0.4, 0.6, 0.2, false);
    ch.userData.lamp = true;
    g.add(ch);
  }
  for (const [cx, cz, s] of [[-0.06, 0.04, 0.036], [0.07, -0.05, 0.034], [0.01, 0.09, 0.032], [-0.04, -0.07, 0.030]]) {
    const hotNug = pbrPart(octGeo(s), flameCore, cx, 1.015, cz, 0.3, 0.8, 0.1, false);
    hotNug.userData.lamp = true;
    g.add(hotNug);
  }

  // 5) 多层跃动火冠（userData.flame 供战斗帧循环实时摇曳伸缩，总高 ~1.36）
  const flame = new THREE.Group();
  flame.position.set(0, 1.00, 0);
  const coreTongue = pbrPart(coneGeo(0.115, 0.36, 7), flameCore, 0, 0.18, 0, 0, 0, 0, false);
  coreTongue.userData.lamp = true;
  flame.add(coreTongue);
  for (let fi = 0; fi < 4; fi++) {
    const fa = (fi / 4) * Math.PI * 2 + 0.35;
    const t = pbrPart(coneGeo(0.088, 0.27, 6), flameOuter, Math.cos(fa) * 0.095, 0.125, Math.sin(fa) * 0.095, Math.sin(fa) * 0.22, fa, -Math.cos(fa) * 0.22, false);
    t.userData.lamp = true;
    flame.add(t);
  }
  const innerGem = pbrPart(octGeo(0.095), flameCore, 0, 0.09, 0, 0, 0.5, 0, false);
  innerGem.userData.lamp = true;
  flame.add(innerGem);
  g.add(flame);

  g.userData.brazier = true;
  g.userData.isLava = isLava;
  g.userData.flame = flame;
  return g;
}

/**
 * 博物馆级攻城瓮城箭楼哨塔（Siege Barbican Gatehouse Tower）
 * 正面朝向 -X（面向攻城方），精准贴地 y = 0，总高 ~3.40
 * 八角阶梯石基 + 扶壁箭孔石塔身 + 暗黑绯铁纹章盾 + 叠涩挑廊托臂（Machicolations）+ 垛口双暖光壁灯 + 绯铁尖塔顶
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeSiegeBarbicanTowerModel() {
  const g = new THREE.Group();
  const stonePlinth = P(0x9e958a, { roughness: 0.86, metalness: 0.05, emissive: 0x161418, emissiveIntensity: 0.18, envMapIntensity: 0.42 });
  const stoneWall   = P(0xb8ae9e, { roughness: 0.82, metalness: 0.04, emissive: 0x141216, emissiveIntensity: 0.14, envMapIntensity: 0.44 });
  const stoneTrim   = P(0xcfc6b6, { roughness: 0.74, metalness: 0.05, envMapIntensity: 0.44 });
  const ironMat     = P(0x68768c, { roughness: 0.32, metalness: 0.56, emissive: 0x202a3c, emissiveIntensity: 0.28, envMapIntensity: 0.46 });
  const bronzeMat   = P(0xd0923c, { roughness: 0.30, metalness: 0.62, emissive: 0x52300a, emissiveIntensity: 0.26, envMapIntensity: 0.48 });
  const crimsonRoof = P(0xc02e38, { roughness: 0.52, metalness: 0.12, emissive: 0x3c0e14, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const goldMat     = P(0xebb93d, { roughness: 0.28, metalness: 0.68, emissive: 0x624200, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const slitGlow    = P(0xffa438, { roughness: 0.24, metalness: 0.10, emissive: 0xf96214, emissiveIntensity: 1.24, envMapIntensity: 0.46 });
  const lampCore    = P(0xfff1a6, { roughness: 0.20, metalness: 0.08, emissive: 0xffc838, emissiveIntensity: 1.38, envMapIntensity: 0.46 });

  // 1) 八角斜壁石基座（底缘严密贴地 y = 0）+ 雕石倒角压线与鎏金基座腰带
  g.add(
    pbrPart(cylGeo(0.76, 0.92, 0.44, 8), stonePlinth, 0, 0.22, 0),
    pbrPart(cylGeo(0.80, 0.78, 0.08, 8), stoneTrim, 0, 0.46, 0),
    pbrPart(torusGeo(0.81, 0.020, 6, 8), goldMat, 0, 0.495, 0, Math.PI / 2, 0, Math.PI / 8, false),
    // 主八角箭楼石塔身（y = 0.46 .. 2.08）+ 中部雕石腰线与古铜腰箍、四向棱角扶壁
    pbrPart(cylGeo(0.64, 0.72, 1.62, 8), stoneWall, 0, 1.27, 0),
    pbrPart(torusGeo(0.685, 0.030, 6, 16), stoneTrim, 0, 1.22, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.698, 0.015, 6, 16), bronzeMat, 0, 1.252, 0, Math.PI / 2, 0, 0, false)
  );
  for (const [rx, rz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]]) {
    g.add(pbrPart(boxGeo(0.13, 1.56, 0.13), stoneTrim, rx, 1.26, rz, 0, Math.PI / 4, 0));
  }

  // 2) 三处面向攻城方（-X 与 ±45° 侧翼）的锻铁十字箭孔窗 + 雕花鎏金纹章拱心牌（内嵌暖红橙自发光火光 userData.lamp = true）
  for (const ang of [Math.PI, Math.PI * 0.75, -Math.PI * 0.75]) {
    const sGrp = new THREE.Group();
    sGrp.rotation.y = ang; // local +X -> ang 方向（Math.PI 时朝 -X！）
    sGrp.add(
      pbrPart(boxGeo(0.06, 0.44, 0.18), ironMat, 0.65, 1.62, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.06, 0.10, 0.28), ironMat, 0.65, 1.66, 0, 0, 0, 0, false),
      // 箭孔正上方雕石鎏金绯心纹章拱心牌（Carved heraldic keystone plaque）
      pbrPart(boxGeo(0.075, 0.17, 0.22), stoneTrim, 0.65, 1.93, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.085, 0.13, 0.17), goldMat,   0.658, 1.93, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.092, 0.09, 0.12), crimsonRoof, 0.664, 1.93, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.028), goldMat,               0.715, 1.93, 0, 0, 0, 0, false)
    );
    const glV = pbrPart(boxGeo(0.072, 0.34, 0.075), slitGlow, 0.655, 1.62, 0, 0, 0, 0, false);
    const glH = pbrPart(boxGeo(0.072, 0.045, 0.20), slitGlow, 0.655, 1.66, 0, 0, 0, 0, false);
    glV.userData.lamp = glH.userData.lamp = true;
    sGrp.add(glV, glH);
    g.add(sGrp);
  }

  // 3) 朝向攻城方（-X）的暗黑绯铁皇家纹章盾徽（shieldGrp 旋转 -PI/2 使局部 +Z 严正朝 -X，八角盾徽 100% 饱满对称！）
  const shieldGrp = new THREE.Group();
  shieldGrp.position.set(-0.69, 0.96, 0);
  shieldGrp.rotation.y = -Math.PI / 2;
  shieldGrp.add(
    pbrPart(cylGeo(0.24, 0.24, 0.040, 8), ironMat, 0, 0, 0, Math.PI / 2, Math.PI / 8, 0, false),
    pbrPart(cylGeo(0.19, 0.19, 0.048, 8), crimsonRoof, 0, 0, 0.008, Math.PI / 2, Math.PI / 8, 0, false),
    pbrPart(boxGeo(0.32, 0.036, 0.030), goldMat, 0, 0, 0.022, 0, 0, 0, false),
    pbrPart(boxGeo(0.036, 0.34, 0.034), goldMat, 0, 0, 0.022, 0, 0, 0, false),
    pbrPart(coneGeo(0.040, 0.15, 4), ironMat, -0.14, 0.24, 0.015, 0, 0,  0.34, false),
    pbrPart(coneGeo(0.040, 0.15, 4), ironMat,  0.14, 0.24, 0.015, 0, 0, -0.34, false)
  );
  const shieldGem = pbrPart(octGeo(0.068), slitGlow, 0, 0, 0.042, 0, 0, 0, false);
  shieldGem.userData.lamp = true;
  shieldGrp.add(shieldGem);
  g.add(shieldGrp);

  // 4) 叠涩挑廊石托臂（8 块 Machicolations 悬臂石托）+ 外挑八角垛口战廊 + 8 块带铁刺城垛
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const cGrp = new THREE.Group();
    cGrp.rotation.y = a;
    cGrp.add(
      pbrPart(boxGeo(0.18, 0.24, 0.13), stoneTrim, 0.67, 2.04, 0, 0, 0, 0.24, false),
      // 垛口石砖 + 顶盖 + 哥特铁棘刺
      pbrPart(boxGeo(0.15, 0.22, 0.24), stoneWall, 0.72, 2.45, 0),
      pbrPart(boxGeo(0.18, 0.045, 0.27), stoneTrim, 0.72, 2.57, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.028, 0.14, 4), ironMat, 0.72, 2.66, 0, 0, 0, 0, false)
    );
    g.add(cGrp);
  }
  g.add(
    pbrPart(cylGeo(0.80, 0.72, 0.26, 8), stoneTrim, 0, 2.22, 0),
    pbrPart(torusGeo(0.80, 0.026, 6, 16), goldMat, 0, 2.34, 0, Math.PI / 2, 0, 0, false)
  );

  // 5) 攻城面（-X）垛口与箭孔双层古铜壁挂火炬灯架（Bronze embrasure torch sconces, userData.lamp = true）
  const addBronzeSconce = (bx, by, bz, scale = 1.0) => {
    const scGrp = new THREE.Group();
    scGrp.position.set(bx, by, bz);
    scGrp.scale.setScalar(scale);
    scGrp.add(
      pbrPart(boxGeo(0.036, 0.14, 0.085), bronzeMat, 0.00, 0.02, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.16, 0.034, 0.034), bronzeMat, -0.06, 0.00, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.024, 0.028, 0.24, 6), bronzeMat, -0.13, 0.09, 0, 0, 0, 0.15, false),
      pbrPart(cylGeo(0.068, 0.038, 0.078, 8), bronzeMat, -0.15, 0.22, 0, 0, 0, 0.15, false),
      pbrPart(torusGeo(0.068, 0.014, 6, 12), goldMat, -0.155, 0.26, 0, Math.PI / 2, 0, 0.15, false)
    );
    const lFlame = pbrPart(coneGeo(0.066, 0.20, 6), slitGlow, -0.16, 0.36, 0, 0, 0, 0.08, false);
    const lCore  = pbrPart(octGeo(0.044), lampCore, -0.158, 0.32, 0, 0, 0.4, 0, false);
    lFlame.userData.lamp = lCore.userData.lamp = true;
    scGrp.add(lFlame, lCore);
    g.add(scGrp);
  };
  for (const sz of [-0.36, 0.36]) addBronzeSconce(-0.78, 2.22, sz, 1.0);
  for (const sz of [-0.26, 0.26]) addBronzeSconce(-0.67, 1.44, sz, 0.86);

  // 6) 绯红铁脊高耸锥形箭楼尖顶 + 4 道锻铁瓦脊 + 鎏金塔尖纹章十字横梁刹（Gilded turret spire crossbar，总高 ~3.64）
  const barbicanRoofCone = pbrPart(coneGeo(0.75, 0.80, 8), crimsonRoof, 0, 2.86, 0);
  g.add(
    barbicanRoofCone,
    pbrPart(torusGeo(0.74, 0.022, 6, 16), ironMat, 0, 2.47, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.072, 0.095, 0.07, 8), goldMat, 0, 3.24, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.084, 0.018, 6, 12), goldMat, 0, 3.28, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.024, 0.036, 0.38, 6), goldMat, 0, 3.44, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.034, 0.034, 0.34), goldMat, 0, 3.45, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.052), goldMat, 0, 3.63, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.032), goldMat, 0, 3.45, -0.18, 0, 0, 0, false),
    pbrPart(octGeo(0.032), goldMat, 0, 3.45,  0.18, 0, 0, 0, false)
  );
  for (let ri = 0; ri < 4; ri++) {
    const ra = (ri / 4) * Math.PI * 2 + Math.PI / 4;
    const ribGrp = new THREE.Group();
    ribGrp.rotation.y = ra;
    ribGrp.add(
      pbrPart(boxGeo(0.028, 0.98, 0.028), ironMat, 0.36, 2.84, 0, 0, 0, 0.72, false),
      pbrPart(octGeo(0.032), goldMat, 0.73, 2.48, 0, 0, 0, 0, false)
    );
    g.add(ribGrp);
  }

  g.userData.barbicanTower = true;
  const _barbBaseChildren = g.children.length;
  _attachCbSync(barbicanRoofCone, g, [
    { mat: crimsonRoof, stdCol: 0xc02e38, cbCol: 0xd55e00, stdEm: 0x3c0e14, cbEm: 0x622600 },
  ], _makeDynamicBannerSync(g, _barbBaseChildren));
  return g;
}

/**
 * 博物馆级战场统帅高台（Battlefield Hero Command Dais）
 * @param {number} [side=0] 0 = 王国白石鎏金阵营 / 1 = 暗黑玄岩绯铁阵营
 * 顶面平台精确位于 y = 0.46（总高 ~0.485），外半径 1.44，精准贴地 y = 0
 * 含 userData.{dais:true, side, sigil}，sigil 为 transparent + depthWrite:false 中心阵营符文网格供施法共鸣驱动
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeHeroDaisModel(side = 0) {
  const enemy = side === 1;
  const g = new THREE.Group();
  const stoneBase   = P(enemy ? 0x766b78 : 0xbdb3a0, { roughness: 0.82, metalness: 0.08, emissive: enemy ? 0x221c26 : 0x141210, emissiveIntensity: enemy ? 0.30 : 0.10, envMapIntensity: 0.42 });
  const stoneDeck   = P(enemy ? 0x8a7d8a : 0xd6cebe, { roughness: 0.76, metalness: 0.08, emissive: enemy ? 0x221c26 : 0x141210, emissiveIntensity: enemy ? 0.26 : 0.08, envMapIntensity: 0.44 });
  const stonePillar = P(enemy ? 0x807482 : 0xcbc2b0, { roughness: 0.78, metalness: 0.08, emissive: enemy ? 0x221c26 : 0x141210, emissiveIntensity: enemy ? 0.28 : 0.08, envMapIntensity: 0.44 });
  const inlayWell   = P(enemy ? 0x462432 : 0x22488a, { roughness: 0.56, metalness: 0.20, emissive: enemy ? 0x360e18 : 0x10285c, emissiveIntensity: 0.44, envMapIntensity: 0.46 });
  const trimMetal   = P(enemy ? 0x6e788c : 0xf2c144, { roughness: 0.30, metalness: 0.62, emissive: enemy ? 0x202838 : 0x664400, emissiveIntensity: enemy ? 0.32 : 0.22, envMapIntensity: 0.48 });
  const goldStud    = P(enemy ? 0xe5a432 : 0xf7cb48, { roughness: 0.26, metalness: 0.72, emissive: 0x684600, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const factionMat  = P(enemy ? 0xc2252c : 0x2563eb, { roughness: 0.46, metalness: 0.24, emissive: enemy ? 0x7f1419 : 0x1d4ed8, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
  const urnFinial   = P(enemy ? 0xff7038 : 0xfde68a, { roughness: 0.24, metalness: 0.35, emissive: enemy ? 0xd93814 : 0xd97706, emissiveIntensity: 0.68, envMapIntensity: 0.46 });

  // 1) 双层雕石八角统帅底座（下层外径 1.44，上层台面严齐 y = 0.46，底缘严密贴地 y = 0）
  //    外缘采用 8 边同相八角包边（rz = PI/8 与八角石座棱角 100% 严丝合缝）
  g.add(
    pbrPart(cylGeo(1.34, 1.44, 0.22, 8), stoneBase, 0, 0.11, 0, 0, Math.PI / 8, 0),
    pbrPart(torusGeo(1.35, 0.026, 6, 8), trimMetal, 0, 0.22, 0, Math.PI / 2, 0, Math.PI / 8, false),
    pbrPart(cylGeo(1.12, 1.18, 0.24, 8), stoneDeck, 0, 0.34, 0, 0, Math.PI / 8, 0),
    pbrPart(torusGeo(1.13, 0.024, 6, 8), goldStud, 0, 0.460, 0, Math.PI / 2, 0, Math.PI / 8, false)
  );

  // 2) 8 根倒角八角棱柱扶壁：鎏金底箍 + 双竖向黄铜阶钉 + 四角纹章角瓮 + 4 面阶沿纹章盾牌嵌框（严离顶面立足圈，落地 minY = 0）
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const pGrp = new THREE.Group();
    pGrp.rotation.y = a;
    pGrp.add(
      pbrPart(boxGeo(0.18, 0.43, 0.19), stonePillar, 1.21, 0.215, 0),
      pbrPart(boxGeo(0.20, 0.036, 0.21), goldStud,  1.21, 0.018, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.20, 0.042, 0.21), trimMetal, 1.21, 0.434, 0, 0, 0, 0, false),
      // 柱面双枚黄铜阶钉（Corner brass riser-studs）
      pbrPart(octGeo(0.026), goldStud, 1.312, 0.14, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.026), goldStud, 1.312, 0.32, 0, 0, 0, 0, false)
    );
    if (i % 2 === 0) {
      // 4 座微型鎏金纹章角瓮（底座 + 束腰瓮体 + 阵营珐琅箍 + 盖冠 + 棱钻尖顶，紧凑高 y = 0.455..0.675）
      pGrp.add(
        pbrPart(cylGeo(0.056, 0.072, 0.036, 8), trimMetal, 1.21, 0.472, 0, 0, 0, 0, false),
        pbrPart(cylGeo(0.078, 0.048, 0.072, 8), goldStud,  1.21, 0.526, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.076, 0.012, 6, 12), factionMat, 1.21, 0.556, 0, Math.PI / 2, 0, 0, false),
        pbrPart(cylGeo(0.056, 0.076, 0.032, 8), goldStud,  1.21, 0.578, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.038), urnFinial,                  1.21, 0.625, 0, 0, Math.PI / 4, 0, false)
      );
    } else {
      pGrp.add(pbrPart(octGeo(0.036), goldStud, 1.21, 0.456, 0, 0, 0, 0, false));
    }
    g.add(pGrp);

    // 8 面阶梯立面黄铜铆钉 + 4 正方位立体纹章盾牌嵌框（Heraldic shield bezel trims）
    const faceAng = (i / 8) * Math.PI * 2;
    const fGrp = new THREE.Group();
    fGrp.rotation.y = faceAng;
    fGrp.add(
      pbrPart(octGeo(0.022), goldStud, 1.32, 0.11, -0.22, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldStud, 1.32, 0.11,  0.22, 0, 0, 0, false)
    );
    if (i % 2 === 0) {
      fGrp.add(
        pbrPart(boxGeo(0.042, 0.24, 0.24), goldStud,   1.26, 0.22, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.048, 0.18, 0.18), factionMat, 1.265, 0.22, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.058, 0.16, 0.028), goldStud,  1.271, 0.22, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.054, 0.028, 0.16), goldStud,  1.27, 0.22, 0, 0, 0, 0, false)
      );
      const sBoss = pbrPart(octGeo(0.032), urnFinial, 1.298, 0.22, 0, 0, Math.PI / 4, 0, false);
      sBoss.userData.lamp = true;
      fGrp.add(sBoss);
    }
    g.add(fGrp);
  }

  // 3) 台面阵营嵌金纹章圆环 + 深邃琉璃珐琅底盘（衬托中心发光阵营符文，蓝金/绯黑高对比零过曝！）
  g.add(
    pbrPart(torusGeo(0.90, 0.030, 6, 20), factionMat, 0, 0.463, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.66, 0.020, 6, 20), goldStud, 0, 0.464, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.63, 0.63, 0.008, 20), inlayWell, 0, 0.462, 0, 0, 0, 0, false)
  );

  // 4) 中心发光阵营八芒星符文徽记（sigil 为水平 THREE.Mesh，rotation=(0,0,0) 可直接旋 y 轴，transparent:true, depthWrite:false）
  const sigilMat = new THREE.MeshBasicMaterial({
    color: enemy ? 0xff7038 : 0x56d0ff,
    transparent: true,
    opacity: 0.86,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
  const sigil = pbrPart(cylGeo(0.13, 0.13, 0.008, 8), sigilMat, 0, 0.468, 0, 0, 0, 0, false);
  sigil.userData.lamp = true;
  // 双层发光星环 + 八芒星射线共用 sigilMat（随 sigil.material.opacity 与 sigil.rotation.y 同步施法共鸣！）
  sigil.add(
    pbrPart(torusGeo(0.54, 0.024, 6, 24), sigilMat, 0, 0.003, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.32, 0.015, 6, 20), sigilMat, 0, 0.003, 0, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(1.02, 0.0014, 0.044), sigilMat, 0, 0.0030, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.044, 0.0014, 1.02), sigilMat, 0, 0.0052, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.84, 0.0014, 0.032), sigilMat, 0, 0.0074, 0, 0, Math.PI / 4, 0, false),
    pbrPart(boxGeo(0.84, 0.0014, 0.032), sigilMat, 0, 0.0096, 0, 0, -Math.PI / 4, 0, false)
  );
  g.add(sigil);

  g.userData.dais = true;
  const _daisBaseChildren = g.children.length;
  _attachCbSync(sigil, g, [
    { mat: factionMat, stdCol: enemy ? 0xc2252c : 0x2563eb, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x7f1419 : 0x1d4ed8, cbEm: enemy ? 0x8a3800 : 0x1b6ea0 },
    { mat: sigilMat,   stdCol: enemy ? 0xff7038 : 0x56d0ff, cbCol: enemy ? 0xd55e00 : 0x56b4e9 },
    { mat: inlayWell,  stdCol: enemy ? 0x462432 : 0x22488a, cbCol: enemy ? 0x4a2410 : 0x16446b, stdEm: enemy ? 0x360e18 : 0x10285c, cbEm: enemy ? 0x381606 : 0x0c2c4a },
  ], _makeDynamicBannerSync(g, _daisBaseChildren));
  g.userData.side = side;
  g.userData.sigil = sigil;
  return g;
}

/**
 * 博物馆级攻城要塞城门拱楼（Siege Gatehouse Archway）
 * 正面朝向 -X（面向攻城方），总高 ~3.14，精准贴地 y = 0
 * 中央净空拱门宽 1.82 × 净高 1.66（兵种畅行无阻！）+ 密合拱券石环 + 升起锻铁闸门尖齿 + 两侧吊桥重铁链 + 绯金拱心盾徽 + 双门柱暖光火炬
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeSiegeGateArchModel() {
  const g = new THREE.Group();
  const stonePlinth = P(0x988f84, { roughness: 0.86, metalness: 0.05, emissive: 0x100e0d, emissiveIntensity: 0.10, envMapIntensity: 0.42 });
  const stoneWall   = P(0xb9af9f, { roughness: 0.82, metalness: 0.04, emissive: 0x0e0c0a, emissiveIntensity: 0.08, envMapIntensity: 0.44 });
  const stoneTrim   = P(0xd0c7b8, { roughness: 0.74, metalness: 0.05, envMapIntensity: 0.44 });
  const ironMat     = P(0x647288, { roughness: 0.32, metalness: 0.58, emissive: 0x1c2536, emissiveIntensity: 0.24, envMapIntensity: 0.46 });
  const steelMat    = P(0xdce8fa, { roughness: 0.20, metalness: 0.64, emissive: 0x24344a, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const crimsonMat  = P(0xc42c36, { roughness: 0.50, metalness: 0.12, emissive: 0x28080c, emissiveIntensity: 0.16, envMapIntensity: 0.46 });
  const royalBlue   = P(0x2e68d0, { roughness: 0.50, metalness: 0.12, emissive: 0x0a183a, emissiveIntensity: 0.16, envMapIntensity: 0.44 });
  const goldMat     = P(0xf6ca4e, { roughness: 0.24, metalness: 0.68, emissive: 0x6e4a00, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const flameOuter  = P(0xff8e24, { roughness: 0.28, metalness: 0.08, emissive: 0xf95c10, emissiveIntensity: 1.24, envMapIntensity: 0.46 });
  const flameCore   = P(0xfff3a8, { roughness: 0.20, metalness: 0.06, emissive: 0xffd240, emissiveIntensity: 1.40, envMapIntensity: 0.46 });

  // 1) 双侧重型城门石墩（z = ±1.26，内基座边缘 ±0.91，中央 1.82 宽 × 1.66 净高 100% 无障碍通行！）
  for (const sz of [-1.26, 1.26]) {
    g.add(
      // 斜壁石基座（底缘严密贴地 y = 0）
      pbrPart(boxGeo(1.04, 0.34, 0.70), stonePlinth, 0, 0.17, sz),
      pbrPart(boxGeo(0.96, 0.08, 0.66), stoneTrim, 0, 0.38, sz, 0, 0, 0, false),
      // 城门主石墩与中腰/拱脚雕石线脚
      pbrPart(boxGeo(0.88, 2.34, 0.62), stoneWall, 0, 1.57, sz),
      pbrPart(boxGeo(0.94, 0.08, 0.66), stoneTrim, 0, 1.04, sz, 0, 0, 0, false),
      pbrPart(boxGeo(0.96, 0.10, 0.68), stoneTrim, 0, 1.72, sz, 0, 0, 0, false),
      // 面向攻城方（-X）的加固石扶壁
      pbrPart(boxGeo(0.16, 1.58, 0.24), stoneTrim, -0.46, 1.14, sz + Math.sign(sz) * 0.16)
    );
  }

  // 2) 城门上部石砌楣墙 + 拱腋填角 + 9 块严丝合缝椭圆法线放射状拱券楔石（底缘严格 >= 1.69，零缝隙零阻挡！）
  g.add(
    pbrPart(boxGeo(0.86, 0.76, 3.12), stoneWall, 0, 2.36, 0),
    pbrPart(boxGeo(0.98, 0.12, 3.24), stoneTrim, 0, 2.76, 0),
    pbrPart(boxGeo(1.00, 0.04, 3.26), goldMat, 0, 2.83, 0, 0, 0, 0, false),
    // 左右拱腋填石，严密衔接门墩与上方拱券楣墙
    pbrPart(boxGeo(0.84, 0.26, 0.38), stoneWall, 0, 1.92, -0.84, 0, 0, 0, false),
    pbrPart(boxGeo(0.84, 0.26, 0.38), stoneWall, 0, 1.92,  0.84, 0, 0, 0, false)
  );
  // 门洞上方 9 块严密咬合放射状雕石拱券（使用真实椭圆外法线角 atan2(b*sin, a*cos) 确保弧线平滑连续！）
  const archA = 0.94, archB = 0.34;
  for (let vi = 0; vi < 9; vi++) {
    const t = vi / 8;
    const ang = -Math.PI * 0.44 + t * Math.PI * 0.88;
    const isKey = vi === 4;
    const vz = Math.sin(ang) * archA;
    const vy = 1.75 + Math.cos(ang) * archB + (isKey ? 0.03 : 0);
    const normAng = Math.atan2(archB * Math.sin(ang), archA * Math.cos(ang));
    g.add(pbrPart(
      boxGeo(isKey ? 0.18 : 0.14, isKey ? 0.24 : 0.17, isKey ? 0.28 : 0.26),
      vi % 2 === 0 ? stoneTrim : stoneWall,
      -0.46, vy, vz, normAng, 0, 0, false
    ));
  }
  for (const cz of [-1.32, -0.80, -0.28, 0.28, 0.80, 1.32]) {
    g.add(pbrPart(boxGeo(0.14, 0.16, 0.12), stoneTrim, -0.48, 2.66, cz, 0, 0, 0.24, false));
  }
  // 楣墙两侧镶金铆钉盾牌微饰（与中央皇家拱心盾徽呼应）
  for (const sz of [-0.76, 0.76]) {
    g.add(
      pbrPart(boxGeo(0.05, 0.24, 0.18), goldMat, -0.45, 2.38, sz, 0, 0, 0, false),
      pbrPart(boxGeo(0.06, 0.18, 0.12), crimsonMat, -0.46, 2.38, sz, 0, 0, 0, false)
    );
  }

  // 3) 门楼顶部 5 块带鎏金托环与哥特铁尖刺的城垛（总高严控 exact maxY = 3.17）
  for (const mz of [-1.30, -0.65, 0, 0.65, 1.30]) {
    g.add(
      pbrPart(boxGeo(0.24, 0.22, 0.38), stoneWall, -0.34, 2.94, mz),
      pbrPart(boxGeo(0.28, 0.045, 0.42), stoneTrim, -0.34, 3.06, mz, 0, 0, 0, false),
      pbrPart(torusGeo(0.032, 0.008, 5, 10), goldMat, -0.34, 3.085, mz, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.026, 0.10, 4), ironMat, -0.34, 3.12, mz, 0, 0, 0, false)
    );
  }

  // 4) 高悬的锻铁闸门七齿精钢锐刺（Portcullis teeth：齿尖严控于 y = 1.67 > 1.65，门洞 0..1.65 100% 净空 obstructed = 0！）
  g.add(
    pbrPart(boxGeo(0.095, 0.075, 1.92), ironMat, -0.32, 1.85, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.075, 0.058, 1.92), ironMat, -0.32, 2.01, 0, 0, 0, 0, false)
  );
  for (const gz of [-0.75, -0.50, -0.25, 0, 0.25, 0.50, 0.75]) {
    g.add(
      pbrPart(cylGeo(0.024, 0.024, 0.27, 6), ironMat, -0.32, 1.93, gz, 0, 0, 0, false),
      pbrPart(octGeo(0.026), goldMat, -0.37, 1.85, gz, 0, 0, 0, false),
      pbrPart(octGeo(0.024), ironMat, -0.37, 2.01, gz, 0, 0, 0, false), // 上横梁锻铁铆钉
      // 向下锻铁护座 + 精钢寒光闸门尖齿（底端严格位于 y = 1.67 > 1.65！）
      pbrPart(cylGeo(0.036, 0.032, 0.04, 6), ironMat, -0.32, 1.80, gz, 0, 0, 0, false),
      pbrPart(coneGeo(0.042, 0.145, 4), steelMat, -0.32, 1.745, gz, Math.PI, Math.PI / 4, 0, false)
    );
  }
  // 闸门格栅锻铁交叉加强斜撑（严格位于 y = 1.93，100% 保持门洞净空 obstructed = 0）
  for (const xz of [-0.625, -0.125, 0.125, 0.625]) {
    g.add(
      pbrPart(boxGeo(0.036, 0.22, 0.028), ironMat, -0.33, 1.93, xz,  0.86, 0, 0, false),
      pbrPart(boxGeo(0.040, 0.22, 0.028), ironMat, -0.33, 1.93, xz, -0.86, 0, 0, false)
    );
  }

  // 5) 攻城面（-X）拱心鎏金皇家纹章盾牌与三叉王冠（crestGrp 旋转 -PI/2 使纹章盾面 100% 正对 -X，下盾尖 Z 轴压薄严密贴墙！）
  const crestGrp = new THREE.Group();
  crestGrp.position.set(-0.47, 2.40, 0);
  crestGrp.rotation.y = -Math.PI / 2;
  const goldShieldTip = pbrPart(coneGeo(0.325, 0.22, 4), goldMat, 0, -0.25, 0, Math.PI, Math.PI / 4, 0, false);
  goldShieldTip.scale.set(1, 1, 0.13);
  const crimsonShieldTip = pbrPart(coneGeo(0.255, 0.17, 4), crimsonMat, 0, -0.215, 0.012, Math.PI, Math.PI / 4, 0, false);
  crimsonShieldTip.scale.set(1, 1, 0.14);
  crestGrp.add(
    // 哥特鸢尾盾鎏金外框与薄型贴墙下收盾尖
    pbrPart(boxGeo(0.46, 0.34, 0.042), goldMat, 0, 0.03, 0, 0, 0, 0, false),
    goldShieldTip,
    // 四分绯红/皇家蓝纹章盾面
    pbrPart(boxGeo(0.185, 0.145, 0.048), crimsonMat, -0.095,  0.10, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.185, 0.145, 0.048), royalBlue,   0.095,  0.10, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.185, 0.145, 0.048), royalBlue,  -0.095, -0.05, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.185, 0.145, 0.048), crimsonMat,  0.095, -0.05, 0.008, 0, 0, 0, false),
    crimsonShieldTip,
    // 盾面鎏金十字纹章肋条
    pbrPart(boxGeo(0.39, 0.042, 0.032), goldMat, 0, 0.025, 0.026, 0, 0, 0, false),
    pbrPart(boxGeo(0.042, 0.44, 0.032), goldMat, 0, -0.02, 0.026, 0, 0, 0, false),
    // 盾顶三叉鎏金迷你王冠
    pbrPart(boxGeo(0.30, 0.055, 0.046), goldMat, 0, 0.23, 0.012, 0, 0, 0, false),
    pbrPart(coneGeo(0.036, 0.10, 4), goldMat, -0.10, 0.295, 0.016, 0, Math.PI / 4, 0, false),
    pbrPart(coneGeo(0.044, 0.13, 4), goldMat,  0.00, 0.310, 0.016, 0, Math.PI / 4, 0, false),
    pbrPart(coneGeo(0.036, 0.10, 4), goldMat,  0.10, 0.295, 0.016, 0, Math.PI / 4, 0, false)
  );
  const keyGem = pbrPart(octGeo(0.068), flameOuter, 0, 0.025, 0.046, 0, 0, 0, false);
  keyGem.userData.lamp = true;
  crestGrp.add(keyGem);
  g.add(crestGrp);

  // 6) 两侧吊桥重铁链（严贴门柱边缘 z = ±0.98，从上方壁环 (-0.45,1.84) 斜拉至前方石锚座 (-1.00,0.18)，绝不阻挡门道！）
  for (const cz of [-0.98, 0.98]) {
    g.add(
      // 城墙上方铁链孔环
      pbrPart(torusGeo(0.068, 0.018, 6, 12), ironMat, -0.45, 1.84, cz, 0, Math.PI / 2, 0, false),
      // 斜拉重铁链（负 rz 使顶端朝 +X 壁环倾斜）与前方落地石锚墩
      pbrPart(cylGeo(0.024, 0.024, 1.74, 6), ironMat, -0.725, 1.01, cz, 0, 0, -0.32, false),
      pbrPart(boxGeo(0.18, 0.16, 0.18), stonePlinth, -1.00, 0.08, cz),
      pbrPart(torusGeo(0.052, 0.015, 6, 12), ironMat, -1.00, 0.18, cz, 0, Math.PI / 2, 0, false)
    );
    // 沿铁链点缀 4 枚立式锻铁链环
    for (let li = 0; li < 4; li++) {
      const f = (li + 0.5) / 4;
      g.add(pbrPart(torusGeo(0.042, 0.012, 5, 10), ironMat, -0.46 - f * 0.52, 1.80 - f * 1.56, cz, 0, li % 2 ? Math.PI / 2 : 0, -0.32, false));
    }
  }

  // 7) 双门柱攻城面暖光壁挂火炬（userData.lamp = true）
  for (const tz of [-1.30, 1.30]) {
    const tGrp = new THREE.Group();
    tGrp.position.set(-0.48, 1.38, tz);
    tGrp.add(
      pbrPart(boxGeo(0.16, 0.042, 0.042), ironMat, -0.05, 0.0, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.028, 0.032, 0.30, 6), ironMat, -0.14, 0.11, 0, 0, 0, 0.16, false),
      pbrPart(cylGeo(0.072, 0.042, 0.085, 6), ironMat, -0.17, 0.27, 0, 0, 0, 0.16, false),
      pbrPart(torusGeo(0.072, 0.015, 5, 12), goldMat, -0.18, 0.31, 0, Math.PI / 2, 0, 0.16, false)
    );
    const fl = pbrPart(coneGeo(0.072, 0.22, 6), flameOuter, -0.19, 0.42, 0, 0, 0, 0.10, false);
    const cr = pbrPart(octGeo(0.048), flameCore, -0.185, 0.38, 0, 0, 0.4, 0, false);
    const emb1 = pbrPart(octGeo(0.034), flameOuter, -0.17, 0.31, -0.04, 0.2, 0.3, 0, false);
    const emb2 = pbrPart(octGeo(0.032), flameCore,  -0.17, 0.31,  0.04, -0.2, 0.5, 0, false);
    fl.userData.lamp = cr.userData.lamp = emb1.userData.lamp = emb2.userData.lamp = true;
    tGrp.add(fl, cr, emb1, emb2);
    g.add(tGrp);
  }
  // 门柱外侧扶壁暖光壁挂炭火盆（严守门洞净空，仅位于 z = ±1.44 扶壁外缘）
  for (const ez of [-1.44, 1.44]) {
    g.add(
      pbrPart(boxGeo(0.14, 0.038, 0.048), ironMat, -0.58, 0.94, ez, 0, 0, 0, false),
      pbrPart(cylGeo(0.072, 0.046, 0.09, 6), ironMat, -0.65, 1.00, ez, 0, 0, 0, false),
      pbrPart(torusGeo(0.074, 0.014, 5, 12), goldMat, -0.65, 1.045, ez, Math.PI / 2, 0, 0, false)
    );
    const coalA = pbrPart(octGeo(0.056), flameOuter, -0.65, 1.08, ez, 0, 0.3, 0, false);
    const coalB = pbrPart(octGeo(0.036), flameCore,  -0.65, 1.11, ez, 0, 0.7, 0, false);
    coalA.userData.lamp = coalB.userData.lamp = true;
    g.add(coalA, coalB);
  }
  // 门洞内侧高拱壁灯（严格悬于 y = 1.86 > 1.66，|z| = 0.88，100% 保持门洞净空 obstructed = 0，照亮背面拱道！）
  for (const iz of [-0.88, 0.88]) {
    g.add(
      pbrPart(torusGeo(0.044, 0.010, 5, 10), goldMat, 0.30, 1.88, iz, Math.PI / 2, 0, 0, false)
    );
    const iLamp = pbrPart(octGeo(0.042), flameCore, 0.30, 1.85, iz, 0, 0.4, 0, false);
    iLamp.userData.lamp = true;
    g.add(iLamp);
  }

  g.userData.siegeGateArch = true;
  _attachCbSync(crimsonShieldTip, g, [
    { mat: crimsonMat, stdCol: 0xc42c36, cbCol: 0xd55e00, stdEm: 0x28080c, cbEm: 0x5a2400 },
    { mat: royalBlue,  stdCol: 0x2e68d0, cbCol: 0x56b4e9, stdEm: 0x0a183a, cbEm: 0x164a6e },
  ]);
  return g;
}

/**
 * 博物馆级攻城要塞城墙段与破壁废墟（Siege Fortress Wall Segment & Breached Rubble）
 * 宽 ~1.48 (Z轴) × 厚 ~0.68 (X轴)，正面朝向 -X（面向攻城方），精准贴地 y = 0
 * @param {boolean} [breached=false] false = 完好高墙 (h ~ 2.25) / true = 爆破残垣低洼废墟 (h ~ 0.62，可通行)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeSiegeWallSegmentModel(breached = false) {
  const g = new THREE.Group();
  const stonePlinth = P(0x948b80, { roughness: 0.86, metalness: 0.06, envMapIntensity: 0.42 });
  const stoneWall   = P(0xb8ae9e, { roughness: 0.82, metalness: 0.05, envMapIntensity: 0.44 });
  const stoneTrim   = P(0xd0c7b8, { roughness: 0.74, metalness: 0.06, envMapIntensity: 0.44 });
  const ashStone    = P(0x827870, { roughness: 0.88, metalness: 0.06, envMapIntensity: 0.40 });
  const woodMat     = P(0x8f653f, { roughness: 0.78, metalness: 0.06, envMapIntensity: 0.42 });
  const woodSplinter= P(0xc49a68, { roughness: 0.72, metalness: 0.04, envMapIntensity: 0.42 });
  const ironMat     = P(0x5a6578, { roughness: 0.36, metalness: 0.54, emissive: 0x1c2432, emissiveIntensity: 0.22, envMapIntensity: 0.46 });
  const goldMat     = P(0xf0c244, { roughness: 0.28, metalness: 0.66, emissive: 0x624200, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const royalBlue   = P(0x2862cc, { roughness: 0.48, metalness: 0.14, emissive: 0x0e2860, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
  const crimsonMat  = P(0xc8323a, { roughness: 0.50, metalness: 0.12, emissive: 0x420c12, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
  const flameOuter  = P(0xff8e24, { roughness: 0.28, metalness: 0.08, emissive: 0xf95c10, emissiveIntensity: 1.24, envMapIntensity: 0.46 });
  const flameCore   = P(0xfff3a8, { roughness: 0.20, metalness: 0.06, emissive: 0xffd240, emissiveIntensity: 1.40, envMapIntensity: 0.46 });

  if (!breached) {
    // === 完好城墙段 (h ~ 2.24, widthZ = 1.48, thicknessX ~ 0.68) ===
    // 1) 斜壁石基座与主砌石墙体（底缘严密贴地 y = 0）
    g.add(
      pbrPart(boxGeo(0.68, 0.34, 1.48), stonePlinth, 0, 0.17, 0),
      pbrPart(boxGeo(0.64, 0.08, 1.48), stoneTrim, 0, 0.38, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.56, 1.46, 1.46), stoneWall, 0, 1.15, 0),
      // 中腰雕石水平线脚与顶部挑檐石线
      pbrPart(boxGeo(0.62, 0.08, 1.48), stoneTrim, 0, 1.04, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.68, 0.10, 1.48), stoneTrim, -0.02, 1.91, 0),
      pbrPart(boxGeo(0.70, 0.03, 1.48), goldMat, -0.02, 1.97, 0, 0, 0, 0, false)
    );

    // 2) 面向攻城方（-X）的双侧壁柱、交错角石块（Ashlar quoin stones）与叠涩托臂装饰带
    for (const pz of [-0.56, 0.56]) {
      g.add(
        pbrPart(boxGeo(0.11, 1.48, 0.20), stoneTrim, -0.30, 1.14, pz),
        pbrPart(boxGeo(0.14, 0.09, 0.24), stonePlinth, -0.31, 0.38, pz, 0, 0, 0, false),
        pbrPart(boxGeo(0.14, 0.08, 0.23), stoneTrim, -0.31, 1.83, pz, 0, 0, 0, false),
        pbrPart(boxGeo(0.06, 0.16, 0.14), stonePlinth, -0.34, 0.66, pz, 0, 0, 0, false),
        pbrPart(boxGeo(0.06, 0.16, 0.14), stonePlinth, -0.34, 1.44, pz, 0, 0, 0, false)
      );
    }
    for (const cz of [-0.54, -0.18, 0.18, 0.54]) {
      g.add(pbrPart(boxGeo(0.13, 0.15, 0.11), stoneTrim, -0.33, 1.81, cz, 0, 0, 0.24, false));
    }

    // 3) 3 块带风化斜坡压顶石冠（Weathered beveled crenellation capstones）的城垛 + 雕石垛口线脚 + 3 枚鎏金纹章盾徽
    const merlonZs = [-0.50, 0, 0.50];
    for (let mi = 0; mi < merlonZs.length; mi++) {
      const mz = merlonZs[mi];
      g.add(
        pbrPart(boxGeo(0.22, 0.21, 0.32), stoneWall, -0.22, 2.09, mz),
        pbrPart(boxGeo(0.26, 0.045, 0.36), stoneTrim, -0.22, 2.22, mz, 0, 0, 0, false),
        pbrPart(boxGeo(0.20, 0.036, 0.31), stonePlinth, -0.22, 2.256, mz, 0, 0, 0.05, false),
        pbrPart(octGeo(0.016), goldMat, -0.345, 2.23, mz - 0.15, 0, 0, 0, false),
        pbrPart(octGeo(0.016), goldMat, -0.345, 2.23, mz + 0.15, 0, 0, 0, false),
        // 城垛两侧雕石斜面垛口护边（Carved limestone embrasure cheek mouldings）
        pbrPart(boxGeo(0.24, 0.19, 0.028), stoneTrim, -0.22, 2.09, mz - 0.162, 0, 0, 0, false),
        pbrPart(boxGeo(0.24, 0.19, 0.028), stoneTrim, -0.22, 2.09, mz + 0.162, 0, 0, 0, false)
      );
      // 攻城面鎏金城垛纹章盾牌（Gilded merlon heraldic shield plaque）
      const pG = new THREE.Group();
      pG.position.set(-0.34, 2.095, mz);
      pG.rotation.y = -Math.PI / 2;
      const tipG = pbrPart(coneGeo(0.105, 0.064, 4), goldMat, 0, -0.072, 0, Math.PI, Math.PI / 4, 0, false);
      tipG.scale.set(1, 1, 0.18);
      const enamelMat = mi === 1 ? crimsonMat : royalBlue;
      pG.add(
        pbrPart(boxGeo(0.155, 0.12, 0.022), goldMat, 0, 0.012, 0, 0, 0, 0, false),
        tipG,
        pbrPart(boxGeo(0.122, 0.092, 0.024), enamelMat, 0, 0.012, 0.005, 0, 0, 0, false),
        pbrPart(boxGeo(0.112, 0.018, 0.016), goldMat, 0, 0.016, 0.016, 0, 0, 0, false),
        pbrPart(boxGeo(0.018, 0.135, 0.016), goldMat, 0, -0.004, 0.016, 0, 0, 0, false),
        pbrPart(octGeo(0.019), goldMat, 0, 0.016, 0.022, 0, 0, 0, false)
      );
      g.add(pG);
    }
    // 垛口底部雕石斜面窗台石线脚（Embrasure sill mouldings）
    for (const ez of [-0.25, 0.25]) {
      g.add(
        pbrPart(boxGeo(0.25, 0.052, 0.18), stoneTrim, -0.22, 2.008, ez, 0, 0, 0.10, false),
        pbrPart(boxGeo(0.27, 0.022, 0.19), stonePlinth, -0.23, 1.985, ez, 0, 0, 0, false)
      );
    }
    // 后侧马道护石栏边
    g.add(pbrPart(boxGeo(0.22, 0.08, 1.46), stonePlinth, 0.17, 1.94, 0, 0, 0, 0, false));

    // 4) 中央雕石箭孔门套线脚 + 凹嵌锻铁十字箭孔（Carved limestone embrasure mouldings + warm arrow slit）
    g.add(
      pbrPart(boxGeo(0.06, 0.52, 0.24), stonePlinth, -0.29, 1.38, 0, 0, 0, 0, false),
      // 箭孔左右雕石壁柱框、阶梯过梁帽檐、中央拱心石与下窗台线脚
      pbrPart(boxGeo(0.088, 0.56, 0.062), stoneTrim, -0.305, 1.38, -0.145, 0, 0, 0, false),
      pbrPart(boxGeo(0.088, 0.56, 0.062), stoneTrim, -0.305, 1.38,  0.145, 0, 0, 0, false),
      pbrPart(boxGeo(0.105, 0.072, 0.37), stoneTrim, -0.312, 1.675, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.118, 0.098, 0.095), stoneTrim, -0.318, 1.685, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat, -0.375, 1.685, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.102, 0.062, 0.35), stoneTrim, -0.312, 1.095, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.04, 0.44, 0.14), ironMat, -0.31, 1.38, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.04, 0.10, 0.28), ironMat, -0.31, 1.42, 0, 0, 0, 0, false)
    );
    const slitV = pbrPart(boxGeo(0.03, 0.36, 0.045), flameOuter, -0.325, 1.38, 0, 0, 0, 0, false);
    const slitH = pbrPart(boxGeo(0.03, 0.045, 0.20), flameOuter, -0.325, 1.42, 0, 0, 0, 0, false);
    slitV.userData.lamp = slitH.userData.lamp = true;
    g.add(slitV, slitH);

    // 5) 攻城面壁挂锻铁火炬架（userData.lamp = true）
    const tGrp = new THREE.Group();
    tGrp.position.set(-0.34, 1.18, -0.56);
    tGrp.add(
      pbrPart(boxGeo(0.14, 0.036, 0.036), ironMat, -0.04, 0, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.024, 0.028, 0.26, 6), ironMat, -0.12, 0.10, 0, 0, 0, 0.16, false),
      pbrPart(cylGeo(0.062, 0.036, 0.072, 6), ironMat, -0.15, 0.24, 0, 0, 0, 0.16, false),
      pbrPart(torusGeo(0.062, 0.013, 5, 12), goldMat, -0.16, 0.28, 0, Math.PI / 2, 0, 0.16, false)
    );
    const fl = pbrPart(coneGeo(0.064, 0.19, 6), flameOuter, -0.17, 0.38, 0, 0, 0, 0.10, false);
    const cr = pbrPart(octGeo(0.042), flameCore, -0.165, 0.34, 0, 0, 0.4, 0, false);
    fl.userData.lamp = cr.userData.lamp = true;
    tGrp.add(fl, cr);
    g.add(tGrp);
  } else {
    // === 破壁爆破残垣低洼废墟 (h ~ 0.62，兵种畅通跨越，零负 Y 穿地！) ===
    // 1) 焦灼断裂基座与两侧锯齿状残墙断壁 + 倒角残石包边线脚（Stone rubble bevels）
    g.add(
      pbrPart(boxGeo(0.68, 0.16, 1.46), ashStone, 0, 0.08, 0),
      // 左侧断裂残垣 + 倒角砌石斜切块
      pbrPart(boxGeo(0.62, 0.38, 0.36), stonePlinth, 0.02, 0.19, -0.54),
      pbrPart(boxGeo(0.46, 0.22, 0.26), stoneWall, 0.04, 0.46, -0.56, 0.06, 0.08, -0.08),
      pbrPart(boxGeo(0.32, 0.08, 0.28), stoneTrim, -0.08, 0.39, -0.54, 0.08, 0.12, 0.14, false),
      pbrPart(boxGeo(0.24, 0.12, 0.20), stoneTrim, -0.18, 0.22, -0.36, 0.12, -0.24, 0.16, false),
      // 右侧阶梯断壁（最高点严控 ~0.61）+ 断裂挑檐残块
      pbrPart(boxGeo(0.62, 0.42, 0.38), stonePlinth, -0.01, 0.21, 0.53),
      pbrPart(boxGeo(0.48, 0.22, 0.28), stoneWall, 0.01, 0.49, 0.55, -0.06, -0.08, 0.06),
      pbrPart(boxGeo(0.34, 0.075, 0.30), stoneTrim, -0.09, 0.42, 0.52, -0.08, -0.14, -0.12, false),
      pbrPart(boxGeo(0.22, 0.11, 0.22), stoneTrim,  0.16, 0.23, 0.36, -0.10, 0.28, -0.14, false)
    );

    // 2) 四散翻滚的倒角雕石碎块与焦裂城垛压顶残块（严格贴地 minY === 0）
    const rubbleSpecs = [
      [boxGeo(0.28, 0.18, 0.24), stoneWall,   -0.22, 0.13, -0.20, 0.14,  0.42,  0.10],
      [boxGeo(0.24, 0.16, 0.22), stoneTrim,    0.20, 0.12, -0.28, -0.10, -0.36, 0.12],
      [boxGeo(0.30, 0.18, 0.26), stoneWall,   -0.16, 0.15,  0.16, 0.12, -0.28, -0.14],
      [boxGeo(0.22, 0.16, 0.20), stoneTrim,    0.24, 0.13,  0.22, -0.12, 0.52, -0.10],
      [boxGeo(0.20, 0.14, 0.18), ashStone,    -0.02, 0.18, -0.04, 0.16,  0.70,  0.12],
      [boxGeo(0.22, 0.14, 0.20), stonePlinth, -0.34, 0.10,  0.44, 0.08,  0.26,  0.10],
      [boxGeo(0.20, 0.14, 0.18), stoneWall,    0.30, 0.10, -0.46, -0.08, -0.44, 0.08],
      [boxGeo(0.18, 0.12, 0.16), stoneTrim,   -0.32, 0.09, -0.42, 0.10,  0.34, -0.08],
      // 翻倒的雕石城垛压顶残石与残存鎏金线脚饰条（Beveled cornice & coping fragments）
      [boxGeo(0.26, 0.06, 0.30), stoneTrim,   -0.24, 0.12,  0.02, 0.12,  0.28, -0.18],
      [boxGeo(0.24, 0.03, 0.26), goldMat,     -0.24, 0.155, 0.02, 0.12,  0.28, -0.18],
      [boxGeo(0.22, 0.07, 0.24), stoneTrim,    0.18, 0.11, -0.04, -0.14, -0.52, 0.12],
      [boxGeo(0.24, 0.065, 0.22), stoneTrim,  -0.12, 0.14,  0.34,  0.14, -0.32,  0.14],
      [boxGeo(0.22, 0.03, 0.20), goldMat,     -0.12, 0.178, 0.34,  0.14, -0.32,  0.14],
      // 炸弯的锻铁城垛加固锚条残件
      [boxGeo(0.045, 0.042, 0.34), ironMat,   -0.26, 0.18, -0.12,  0.16,  0.48,  0.22],
      [boxGeo(0.045, 0.042, 0.28), ironMat,    0.14, 0.17,  0.12, -0.12, -0.58, -0.18],
      // 破口边缘交错残缺石块与碎砾（Rubble-edge stepped masonry courses，严守 minY === 0）
      [boxGeo(0.18, 0.12, 0.16), stoneWall,   -0.14, 0.33, -0.34,  0.04,  0.14, -0.06],
      [boxGeo(0.18, 0.12, 0.16), stoneWall,    0.12, 0.35,  0.34, -0.04, -0.12,  0.08],
      [dodecGeo(0.082), stoneTrim,            -0.38, 0.108,  0.12,  0.2,  0.5,  0.1],
      [dodecGeo(0.074), stoneWall,             0.36, 0.100, -0.14,  0.1,  1.1,  0.2],
      [dodecGeo(0.068), ashStone,             -0.06, 0.094,  0.56,  0.2,  0.8,  0.1],
      [dodecGeo(0.072), stonePlinth,           0.08, 0.098, -0.58,  0.1,  1.4,  0.1],
    ];
    for (const [geo, mat, rx, ry, rz, ax, ay, az] of rubbleSpecs) {
      g.add(pbrPart(geo, mat, rx, ry, rz, ax, ay, az));
    }
    // 破口焦砾深处微弱余烬火星（userData.lamp = true）
    const emA = pbrPart(octGeo(0.034), flameOuter, -0.08, 0.175, -0.06, 0.3, 0.6, 0.1, false);
    const emB = pbrPart(octGeo(0.026), flameCore,   0.06, 0.168,  0.08, 0.2, 0.9, 0.2, false);
    emA.userData.lamp = emB.userData.lamp = true;
    g.add(emA, emB);

    // 3) 折断劈裂的橡木城垛粗横梁 + 鲜白木刺断口 + 锻铁加固箍与铆钉（Splintered oak parapet beams）
    const addSplinterBeam = (bx, by, bz, bw, bh, bl, rx, ry, rz) => {
      const bG = new THREE.Group();
      bG.position.set(bx, by, bz);
      bG.rotation.set(rx, ry, rz);
      bG.add(
        pbrPart(boxGeo(bw, bh, bl), woodMat, 0, 0, 0),
        // 锻铁加固抱箍与鎏金方头铆钉
        pbrPart(boxGeo(bw + 0.022, bh + 0.022, 0.085), ironMat, 0, 0,  bl * 0.18, 0, 0, 0, false),
        pbrPart(octGeo(0.018), goldMat, -(bw * 0.5 + 0.015), 0, bl * 0.18, 0, 0, 0, false),
        pbrPart(octGeo(0.018), goldMat,  (bw * 0.5 + 0.015), 0, bl * 0.18, 0, 0, 0, false)
      );
      // 梁两端参差劈裂的浅色橡木木刺断口（Jagged splintered ends）
      for (const sDir of [-1, 1]) {
        const endZ = sDir * (bl * 0.5);
        bG.add(
          pbrPart(coneGeo(bh * 0.34, 0.15, 4), woodSplinter, -bw * 0.18,  bh * 0.14, endZ + sDir * 0.068, sDir * Math.PI / 2, 0, 0.25, false),
          pbrPart(coneGeo(bh * 0.26, 0.13, 4), woodSplinter,  bw * 0.20, -bh * 0.12, endZ + sDir * 0.058, sDir * Math.PI / 2, 0, -0.35, false),
          pbrPart(coneGeo(bh * 0.22, 0.11, 4), woodMat,       0,          bh * 0.02, endZ + sDir * 0.048, sDir * Math.PI / 2, 0, 0.65, false)
        );
      }
      g.add(bG);
    };
    addSplinterBeam(-0.04, 0.28, -0.08, 0.14, 0.13, 0.84,  0.16,  0.34,  0.12);
    addSplinterBeam( 0.16, 0.22,  0.24, 0.12, 0.11, 0.54, -0.14, -0.46, -0.10);
    addSplinterBeam(-0.18, 0.24, -0.38, 0.10, 0.10, 0.44,  0.10,  0.62,  0.18);

    // 4) 爆破弹坑闷烧余烬微光石（面向攻城方清晰闪耀余火，userData.lamp = true）
    const embers = [
      [octGeo(0.075), flameOuter, -0.22, 0.22,  0.02],
      [octGeo(0.048), flameCore,  -0.21, 0.25,  0.01],
      [octGeo(0.068), flameOuter, -0.08, 0.25, -0.26],
      [octGeo(0.044), flameCore,  -0.07, 0.27, -0.25],
      [octGeo(0.062), flameOuter, -0.24, 0.21,  0.28],
    ];
    for (const [geo, mat, ex, ey, ez] of embers) {
      const em = pbrPart(geo, mat, ex, ey, ez, 0.3, 0.6, 0.2, false);
      em.userData.lamp = true;
      g.add(em);
    }
    // 5) Wave 65 破壁残垣战争叙事增丰（67m -> ~86m，严守 minY=0, maxY<=0.6235 畅通通行）：
    // 翻落碎裂的王室纹章盾牌 + 折断攻城木梯残节 + 嵌入残木的攻城箭矢 + 焦石余火炭层
    const shieldFrag = new THREE.Group();
    shieldFrag.position.set(-0.24, 0.20, 0.28);
    shieldFrag.rotation.set(-0.78, 0.42, 0.34);
    shieldFrag.add(
      pbrPart(boxGeo(0.20, 0.16, 0.024), goldMat,   0, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.16, 0.12, 0.028), royalBlue, 0, 0, 0.004, 0, 0, 0, false),
      pbrPart(boxGeo(0.14, 0.022, 0.016), goldMat,  0, 0, 0.016, 0, 0, 0, false),
      pbrPart(boxGeo(0.022, 0.12, 0.016), goldMat,  0, 0, 0.016, 0, 0, 0, false),
      pbrPart(octGeo(0.024),             goldMat,   0, 0, 0.022, 0, 0, 0, false)
    );
    g.add(shieldFrag);
    // 断折攻城云梯残段（双侧木梯柱 + 3 根梯级 + 锻铁攀城挂钩）
    const ladderG = new THREE.Group();
    ladderG.position.set(0.22, 0.24, -0.18);
    ladderG.rotation.set(0.24, -0.66, 0.42);
    ladderG.add(
      pbrPart(boxGeo(0.036, 0.036, 0.54), woodMat, -0.09, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.036, 0.036, 0.54), woodMat,  0.09, 0, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.014, 0.014, 0.18, 6), woodSplinter, 0, 0, -0.16, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.014, 0.014, 0.18, 6), woodSplinter, 0, 0,  0.00, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.014, 0.014, 0.18, 6), woodSplinter, 0, 0,  0.16, 0, 0, Math.PI / 2, false),
      pbrPart(torusGeo(0.028, 0.009, 5, 10), ironMat, -0.09, 0.01, 0.27, 0, Math.PI / 2, 0, false),
      pbrPart(torusGeo(0.028, 0.009, 5, 10), ironMat,  0.09, 0.01, 0.27, 0, Math.PI / 2, 0, false)
    );
    g.add(ladderG);
    // 3 支斜钉在焦木横梁与残石间的攻城羽箭 + 2 颗闷烧余火炭核
    for (const [ax, ay, az, arx, ary, arz] of [[-0.08, 0.36, -0.12, 0.38, 0.3, -0.45], [0.10, 0.34, 0.18, -0.34, -0.4, 0.42], [-0.18, 0.33, -0.34, 0.28, 0.5, 0.36]]) {
      g.add(
        pbrPart(cylGeo(0.008, 0.008, 0.28, 5), woodSplinter, ax, ay, az, arx, ary, arz, false),
        pbrPart(coneGeo(0.020, 0.055, 4), crimsonMat, ax, ay + 0.11, az, arx, ary, arz, false)
      );
    }
    const coalA = pbrPart(octGeo(0.036), flameCore,  0.14, 0.19,  0.02, 0.2, 0.4, 0, false);
    const coalB = pbrPart(octGeo(0.032), flameOuter, -0.14, 0.20, 0.18, 0.3, 0.8, 0, false);
    coalA.userData.lamp = coalB.userData.lamp = true;
    g.add(coalA, coalB);
  }

  g.userData.siegeWall = true;
  g.userData.breached = !!breached;
  let _wallCbHost = null;
  g.traverse((o) => { if (!_wallCbHost && o.isMesh) _wallCbHost = o; });
  _attachCbSync(_wallCbHost, g, [
    { mat: royalBlue,  stdCol: 0x2862cc, cbCol: 0x56b4e9, stdEm: 0x0e2860, cbEm: 0x184e74 },
    { mat: crimsonMat, stdCol: 0xc8323a, cbCol: 0xd55e00, stdEm: 0x420c12, cbEm: 0x642800 },
  ]);
  return g;
}

/**
 * 博物馆级战场宏伟主城要塞远景（Battlefield Siege Fortress Keep Backdrop）
 * 正面朝向 -X（耸立于攻城战场第 12 列东侧远景），总高 ~8.55，精准贴地 y = 0
 * 多阶哥特石砌主堡 + 4 根台阶飞扶壁 + 尖顶暖橙彩窗 + 双前置八角箭楼 + 双后翼角塔 + 绯红板岩四坡大屋顶 + 鎏金脊刹 + 铁箍王室盾徽
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeSiegeFortressKeepModel() {
  const g = new THREE.Group();
  const stonePlinth = P(0x9e958a, { roughness: 0.86, metalness: 0.05, emissive: 0x2e2a34, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
  const stoneWall   = P(0xbeb5a6, { roughness: 0.82, metalness: 0.04, emissive: 0x2e2a34, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
  const stoneTrim   = P(0xd4cbb9, { roughness: 0.74, metalness: 0.05, emissive: 0x2c2832, emissiveIntensity: 0.28, envMapIntensity: 0.44 });
  const slateRoof   = P(0xb43842, { roughness: 0.52, metalness: 0.14, emissive: 0x4e1a24, emissiveIntensity: 0.44, envMapIntensity: 0.44 });
  const roofDark    = P(0x9c303a, { roughness: 0.56, metalness: 0.14, emissive: 0x441620, emissiveIntensity: 0.42, envMapIntensity: 0.44 });
  const ironMat     = P(0x66748a, { roughness: 0.32, metalness: 0.58, emissive: 0x2a3648, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
  const woodMat     = P(0x946840, { roughness: 0.74, metalness: 0.05, emissive: 0x362212, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
  const goldMat     = P(0xf6ca4e, { roughness: 0.24, metalness: 0.68, emissive: 0x704c00, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const winGlow     = P(0xffa030, { roughness: 0.24, metalness: 0.08, emissive: 0xf96a14, emissiveIntensity: 1.24, envMapIntensity: 0.46 });
  const winCore     = P(0xfff4b0, { roughness: 0.18, metalness: 0.06, emissive: 0xffd54a, emissiveIntensity: 1.40, envMapIntensity: 0.46 });

  // 1) 宏伟阶梯石砌基台与主堡厚重幕墙（底缘严密贴地 y = 0）
  g.add(
    pbrPart(boxGeo(4.5, 0.72, 7.6), stonePlinth, 0, 0.36, 0),
    pbrPart(boxGeo(4.2, 0.18, 7.3), stoneTrim, 0, 0.81, 0, 0, 0, 0, false),
    pbrPart(boxGeo(3.8, 4.42, 6.6), stoneWall, 0, 3.09, 0),
    // 中腰水平雕石腰线与顶部叠涩悬挑檐口
    pbrPart(boxGeo(4.02, 0.18, 6.82), stoneTrim, 0, 2.68, 0, 0, 0, 0, false),
    pbrPart(boxGeo(4.22, 0.24, 7.02), stoneTrim, 0, 5.34, 0),
    pbrPart(boxGeo(4.28, 0.07, 7.08), goldMat, 0, 5.49, 0, 0, 0, 0, false)
  );

  // 2) 攻城面（-X）4 根哥特阶梯扶壁 + 叠涩托臂 + 7 块屋顶城垛
  for (const bz of [-2.35, -0.88, 0.88, 2.35]) {
    g.add(
      pbrPart(boxGeo(0.50, 2.50, 0.42), stonePlinth, -2.02, 1.25, bz),
      pbrPart(boxGeo(0.54, 0.12, 0.46), stoneTrim, -2.04, 2.54, bz, 0, 0, 0, false),
      pbrPart(boxGeo(0.36, 2.68, 0.34), stoneWall, -1.98, 3.92, bz),
      pbrPart(boxGeo(0.42, 0.12, 0.40), stoneTrim, -2.00, 5.30, bz, 0, 0, 0, false),
      pbrPart(coneGeo(0.16, 0.36, 4), stoneTrim, -2.00, 5.54, bz, 0, Math.PI / 4, 0, false)
    );
  }
  for (const cz of [-2.70, -1.80, -0.90, 0, 0.90, 1.80, 2.70]) {
    g.add(pbrPart(boxGeo(0.26, 0.26, 0.18), stoneTrim, -2.06, 5.14, cz, 0, 0, 0.24, false));
  }
  for (const mz of [-2.64, -1.76, -0.88, 0, 0.88, 1.76, 2.64]) {
    g.add(
      pbrPart(boxGeo(0.30, 0.34, 0.52), stoneWall, -1.94, 5.68, mz),
      pbrPart(boxGeo(0.36, 0.08, 0.58), stoneTrim, -1.94, 5.88, mz, 0, 0, 0, false)
    );
  }

  // 3) 凹嵌铁箍铆钉交叉横梁橡木堡门 + 暖光壁挂炭火盆 + 3 扇主立面尖顶哥特暖橙发光彩窗（Lancet Windows, userData.lamp = true）
  g.add(
    pbrPart(boxGeo(0.22, 1.66, 1.24), stoneTrim, -1.94, 1.54, 0),
    pbrPart(boxGeo(0.18, 1.48, 0.96), woodMat, -1.98, 1.46, 0),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, -2.07, 1.12, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, -2.07, 1.56, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, -2.07, 1.98, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.06, 1.46, 0.08), ironMat, -2.07, 1.46, 0, 0, 0, 0, false),
    // 堡门斜向锻铁交叉撑条 + 双重拉环
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.34,  0.24,  0.74, 0, 0, false),
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.34, -0.24, -0.74, 0, 0, false),
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.78,  0.24, -0.74, 0, 0, false),
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.78, -0.24,  0.74, 0, 0, false),
    pbrPart(torusGeo(0.085, 0.018, 6, 12), goldMat, -2.11, 1.44, -0.22, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.085, 0.018, 6, 12), goldMat, -2.11, 1.44,  0.22, 0, Math.PI / 2, 0, false)
  );
  // 12 枚锻铁方锥门钉（沿三道横铁箍整齐排布）
  for (const dy of [1.12, 1.56, 1.98]) {
    for (const dz of [-0.38, -0.14, 0.14, 0.38]) {
      g.add(pbrPart(octGeo(0.032), ironMat, -2.11, dy, dz, 0, 0, 0, false));
    }
  }
  // 4 盏攻城面门侧及扶壁壁挂暖光炭火壁灯（Warm glowing wall-sconce embers, userData.lamp = true）
  for (const [sx, sy, sz] of [[-2.04, 1.80, -0.76], [-2.04, 1.80, 0.76], [-2.30, 2.08, -2.35], [-2.30, 2.08, 2.35]]) {
    g.add(
      pbrPart(boxGeo(0.18, 0.045, 0.055), ironMat, sx - 0.08, sy, sz, 0, 0, 0, false),
      pbrPart(cylGeo(0.095, 0.060, 0.12, 6), ironMat, sx - 0.17, sy + 0.08, sz, 0, 0, 0, false),
      pbrPart(torusGeo(0.096, 0.018, 5, 12), goldMat, sx - 0.17, sy + 0.14, sz, Math.PI / 2, 0, 0, false)
    );
    const sEmber = pbrPart(coneGeo(0.082, 0.22, 6), winGlow, sx - 0.17, sy + 0.24, sz, 0, 0, 0, false);
    const sCore  = pbrPart(octGeo(0.052), winCore, sx - 0.17, sy + 0.19, sz, 0, 0.4, 0, false);
    sEmber.userData.lamp = sCore.userData.lamp = true;
    g.add(sEmber, sCore);
  }
  const addLancetWindow = (wx, wy, wz, sc = 1) => {
    const wg = new THREE.Group();
    wg.position.set(wx, wy, wz);
    wg.scale.setScalar(sc);
    wg.add(
      pbrPart(boxGeo(0.14, 1.18, 0.62), stoneTrim, 0, 0, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.38, 0.42, 4), stoneTrim, -0.02, 0.76, 0, 0, Math.PI / 4, 0, false)
    );
    const gl = pbrPart(boxGeo(0.08, 1.02, 0.44), winGlow, -0.06, 0, 0, 0, 0, 0, false);
    const cr = pbrPart(boxGeo(0.06, 0.78, 0.24), winCore, -0.08, -0.02, 0, 0, 0, 0, false);
    const tp = pbrPart(coneGeo(0.24, 0.30, 4), winGlow, -0.06, 0.64, 0, 0, Math.PI / 4, 0, false);
    gl.userData.lamp = cr.userData.lamp = tp.userData.lamp = true;
    wg.add(
      gl, cr, tp,
      pbrPart(boxGeo(0.04, 1.06, 0.05), ironMat, -0.10, 0.02, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.04, 0.05, 0.46), ironMat, -0.10, 0.14, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.04, 0.05, 0.46), ironMat, -0.10, -0.22, 0, 0, 0, 0, false)
    );
    g.add(wg);
  };
  for (const wz of [-1.62, 0, 1.62]) {
    addLancetWindow(-1.90, 3.68, wz, 1.0);
  }
  // 背光面（+X 后墙）双扇哥特暖橙长窗（照亮午夜/黄昏后立面，零越界零增高！）
  for (const wz of [-1.52, 1.52]) {
    const rw = new THREE.Group();
    rw.position.set(1.90, 3.68, wz);
    rw.rotation.y = Math.PI;
    rw.add(
      pbrPart(boxGeo(0.14, 1.18, 0.62), stoneTrim, 0, 0, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.38, 0.42, 4), stoneTrim, -0.02, 0.76, 0, 0, Math.PI / 4, 0, false)
    );
    const rGl = pbrPart(boxGeo(0.08, 1.02, 0.44), winGlow, -0.06, 0, 0, 0, 0, 0, false);
    const rCr = pbrPart(boxGeo(0.06, 0.78, 0.24), winCore, -0.08, -0.02, 0, 0, 0, 0, false);
    rGl.userData.lamp = rCr.userData.lamp = true;
    rw.add(rGl, rCr);
    g.add(rw);
  }

  // 4) 主堡攻城面中央王室铁箍八角盾徽（crestGrp 旋转 -PI/2 使八角盾面 100% 对称朝向 -X！）
  const crestGrp = new THREE.Group();
  crestGrp.position.set(-2.06, 4.86, 0);
  crestGrp.rotation.y = -Math.PI / 2;
  const keepCrestEnamel = pbrPart(cylGeo(0.36, 0.36, 0.09, 8), slateRoof, 0, 0, 0.015, Math.PI / 2, Math.PI / 8, 0, false);
  crestGrp.add(
    pbrPart(cylGeo(0.46, 0.46, 0.07, 8), goldMat, 0, 0, 0, Math.PI / 2, Math.PI / 8, 0, false),
    keepCrestEnamel,
    pbrPart(boxGeo(0.62, 0.07, 0.05), goldMat, 0, 0, 0.04, 0, 0, 0, false),
    pbrPart(boxGeo(0.07, 0.64, 0.054), goldMat, 0, 0, 0.04, 0, 0, 0, false)
  );
  const keepGem = pbrPart(octGeo(0.12), winGlow, 0, 0, 0.075, 0, 0, 0, false);
  keepGem.userData.lamp = true;
  crestGrp.add(keepGem);
  g.add(crestGrp);

  // 5) 高耸中央天守顶楼 + 哥特大教堂鎏金玫瑰彩窗石花格（Rose Window Tracery）+ 绯红板岩四坡大屋顶 + 双纹章十字屋脊金刹
  g.add(
    pbrPart(boxGeo(3.25, 1.48, 3.55), stoneWall, 0.12, 6.12, 0),
    pbrPart(boxGeo(3.48, 0.20, 3.78), stoneTrim, 0.12, 6.92, 0),
    pbrPart(boxGeo(3.54, 0.06, 3.84), goldMat, 0.12, 7.04, 0, 0, 0, 0, false),
    // 绯红板岩高耸四坡大亭顶（底 7.04 -> 顶 8.34，四面均等挑檐）+ 实体板岩脊台与鎏金屋脊冠
    pbrPart(coneGeo(2.68, 1.32, 4), slateRoof, 0.12, 7.70, 0, 0, Math.PI / 4, 0),
    pbrPart(boxGeo(0.56, 0.36, 1.18), roofDark, 0.12, 8.05, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.62, 0.07, 1.24), stoneTrim, 0.12, 8.24, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.20, 0.10, 1.20), goldMat, 0.12, 8.31, 0, 0, 0, 0, false),
    // 中央鎏金主刹与南北双纹章十字横梁脊刹（严密生根于屋脊石台，峰值 y = 8.76）
    pbrPart(cylGeo(0.036, 0.068, 0.32, 6), goldMat, 0.12, 8.48, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.095), goldMat, 0.12, 8.58, 0, 0, 0, 0, false)
  );
  // 双屋脊鎏金纹章十字横梁刹（z = ±0.50，直插屋脊石台零悬空！）
  for (const fz of [-0.50, 0.50]) {
    g.add(
      pbrPart(cylGeo(0.028, 0.044, 0.44, 6), goldMat, 0.12, 8.51, fz, 0, 0, 0, false),
      pbrPart(boxGeo(0.042, 0.042, 0.34), goldMat, 0.12, 8.60, fz, 0, 0, 0, false),
      pbrPart(octGeo(0.056), goldMat, 0.12, 8.74, fz, 0, 0, 0, false),
      pbrPart(octGeo(0.036), goldMat, 0.12, 8.60, fz - 0.18, 0, 0, 0, false),
      pbrPart(octGeo(0.036), goldMat, 0.12, 8.60, fz + 0.18, 0, 0, 0, false)
    );
  }

  // 天守顶楼攻城面（-X）中央大教堂哥特鎏金玫瑰彩窗（石质雕花窗圈 + 暖金彩窗盘 + 八辐鎏金窗棂石花格）+ 左右侧窗
  const roseGrp = new THREE.Group();
  roseGrp.position.set(-1.52, 6.14, 0);
  roseGrp.rotation.y = -Math.PI / 2;
  const roseGlass = pbrPart(cylGeo(0.49, 0.49, 0.04, 20), winGlow, 0, 0, 0.015, Math.PI / 2, 0, 0, false);
  const roseOculus = pbrPart(cylGeo(0.17, 0.17, 0.052, 16), winCore, 0, 0, 0.025, Math.PI / 2, 0, 0, false);
  roseGlass.userData.lamp = roseOculus.userData.lamp = true;
  roseGrp.add(
    pbrPart(torusGeo(0.55, 0.062, 8, 24), stoneTrim, 0, 0, 0.02, 0, 0, 0, false),
    pbrPart(torusGeo(0.49, 0.030, 6, 20), goldMat,   0, 0, 0.042, 0, 0, 0, false),
    roseGlass,
    roseOculus,
    pbrPart(torusGeo(0.24, 0.024, 6, 16), stoneTrim, 0, 0, 0.048, 0, 0, 0, false),
    pbrPart(torusGeo(0.17, 0.018, 6, 14), goldMat,   0, 0, 0.055, 0, 0, 0, false)
  );
  // 八辐鎏金哥特玫瑰窗棂 + 八枚外瓣金花饰钉
  for (let ri = 0; ri < 4; ri++) {
    const ra = (ri / 4) * Math.PI;
    roseGrp.add(pbrPart(boxGeo(0.034, 0.96, 0.036 + ri * 0.0025), goldMat, 0, 0, 0.046, 0, 0, ra, false));
  }
  for (let pi = 0; pi < 8; pi++) {
    const pa = (pi / 8) * Math.PI * 2 + Math.PI / 8;
    roseGrp.add(pbrPart(octGeo(0.042), goldMat, Math.cos(pa) * 0.37, Math.sin(pa) * 0.37, 0.052, 0, 0, 0, false));
  }
  g.add(roseGrp);
  for (const cz of [-1.18, 1.18]) {
    addLancetWindow(-1.50, 6.16, cz, 0.62);
  }

  // 6) 四座阶梯八角箭楼（双前置高大瓮城角楼 x = -1.65 + 双后翼辅助角塔 x = +1.55）
  const buildKeepTower = (tx, tz, tall = true) => {
    const tG = new THREE.Group();
    tG.position.set(tx, 0, tz);
    const shH = tall ? 4.82 : 4.26;
    const topY = 0.72 + shH;
    tG.add(
      // 八角石墩底台（贴地 y = 0）
      pbrPart(cylGeo(0.84, 0.98, 0.72, 8), stonePlinth, 0, 0.36, 0, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(0.74, 0.82, shH, 8), stoneWall, 0, 0.72 + shH * 0.5, 0, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(0.82, 0.82, 0.14, 8), stoneTrim, 0, 2.70, 0, 0, Math.PI / 8, 0, false),
      // 顶部悬挑雉堞女墙与鎏金檐圈
      pbrPart(cylGeo(0.94, 0.78, 0.30, 8), stoneTrim, 0, topY + 0.15, 0, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(0.96, 0.94, 0.36, 8), stoneWall, 0, topY + 0.46, 0, 0, Math.PI / 8, 0),
      pbrPart(torusGeo(0.94, 0.045, 6, 8), goldMat, 0, topY + 0.64, 0, Math.PI / 2, 0, Math.PI / 8, false),
      // 绯红板岩高耸八角锥顶与鎏金宝珠尖刹
      pbrPart(coneGeo(1.12, tall ? 1.88 : 1.62, 8), tall ? slateRoof : roofDark, 0, topY + 0.64 + (tall ? 0.94 : 0.81), 0, 0, Math.PI / 8, 0),
      pbrPart(octGeo(0.11), goldMat, 0, topY + 0.64 + (tall ? 1.92 : 1.66), 0, 0, 0, 0, false)
    );
    // 前置双箭楼的攻城面叠涩托臂、暖橙发光箭窗与双纹章十字顶刹横梁
    if (tall) {
      tG.add(
        pbrPart(cylGeo(0.026, 0.036, 0.40, 6), goldMat, 0, topY + 2.66, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.038, 0.038, 0.30), goldMat, 0, topY + 2.74, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.034), goldMat, 0, topY + 2.74, -0.16, 0, 0, 0, false),
        pbrPart(octGeo(0.034), goldMat, 0, topY + 2.74,  0.16, 0, 0, 0, false)
      );
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        tG.add(pbrPart(boxGeo(0.18, 0.24, 0.14), stoneTrim, Math.cos(a) * 0.84, topY + 0.04, Math.sin(a) * 0.84, 0, -a, -0.22, false));
      }
      for (const wy of [2.10, 4.10]) {
        const sl = pbrPart(boxGeo(0.08, 0.72, 0.26), winGlow, -0.78, wy, 0, 0, 0, 0, false);
        const sc = pbrPart(boxGeo(0.06, 0.50, 0.12), winCore, -0.80, wy, 0, 0, 0, 0, false);
        sl.userData.lamp = sc.userData.lamp = true;
        tG.add(
          pbrPart(boxGeo(0.10, 0.82, 0.36), stoneTrim, -0.74, wy, 0, 0, 0, 0, false),
          sl, sc
        );
      }
    }
    g.add(tG);
  };
  buildKeepTower(-1.66, -3.42, true);
  buildKeepTower(-1.66,  3.42, true);
  buildKeepTower( 1.56, -3.32, false);
  buildKeepTower( 1.56,  3.32, false);

  // 7) 城垣双暖光烽火盆（userData.lamp = true）
  for (const bz of [-1.76, 1.76]) {
    g.add(
      pbrPart(cylGeo(0.20, 0.14, 0.22, 6), ironMat, -2.02, 5.62, bz, 0, 0, 0, false),
      pbrPart(torusGeo(0.20, 0.032, 5, 10), goldMat, -2.02, 5.73, bz, Math.PI / 2, 0, 0, false)
    );
    const fl = pbrPart(coneGeo(0.17, 0.40, 6), winGlow, -2.02, 5.93, bz, 0, 0, 0, false);
    const cr = pbrPart(octGeo(0.10), winCore, -2.02, 5.84, bz, 0, 0.5, 0, false);
    fl.userData.lamp = cr.userData.lamp = true;
    g.add(fl, cr);
  }

  g.userData.siegeFortressKeep = true;
  _attachCbSync(keepCrestEnamel, g, [
    { mat: slateRoof, stdCol: 0xb43842, cbCol: 0xd55e00, stdEm: 0x4e1a24, cbEm: 0x5c2400 },
    { mat: roofDark,  stdCol: 0x9c303a, cbCol: 0xb34b00, stdEm: 0x441620, cbEm: 0x481c00 },
  ]);
  return g;
}

/**
 * 博物馆级皇家锦标赛八角军帐亭（Royal Tournament Pavilion — 草原战场北翼外景）
 * 正面朝向 +Z，总高 ~4.20，精准贴地 y = 0
 * @param {number} [side=0] 0 = 象牙白×皇家蓝金 / 1 = 象牙白×绯红鎏金
 * 含 userData.{tournamentPavilion:true, side, pennant}（pennant 挂于顶刹可随风飘摇）与暖光门廊吊灯 (userData.lamp = true)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.50)
 */
export function makeTournamentPavilionModel(side = 0) {
  const enemy = side === 1;
  const g = new THREE.Group();
  const creamCloth   = P(0xf2ead8, { roughness: 0.72, metalness: 0.04, emissive: 0x3c3426, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
  const creamShade   = P(0xe1d5bc, { roughness: 0.76, metalness: 0.04, emissive: 0x383024, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
  const factionCloth = P(enemy ? 0xce343e : 0x2a62cc, { roughness: 0.60, metalness: 0.08, emissive: enemy ? 0x6a1e26 : 0x163472, emissiveIntensity: enemy ? 0.56 : 0.44, envMapIntensity: 0.44 });
  const factionDeep  = P(enemy ? 0xb42a36 : 0x224da4, { roughness: 0.64, metalness: 0.08, emissive: enemy ? 0x621b22 : 0x142e64, emissiveIntensity: enemy ? 0.54 : 0.42, envMapIntensity: 0.42 });
  const woodMat      = P(0x946640, { roughness: 0.74, metalness: 0.05, emissive: 0x382616, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
  const ironMat      = P(0x68768c, { roughness: 0.34, metalness: 0.56, emissive: 0x202a3c, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const brassMat     = P(0xdfb038, { roughness: 0.30, metalness: 0.66, emissive: 0x5c3e00, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const goldMat      = P(0xefc042, { roughness: 0.28, metalness: 0.68, emissive: 0x604000, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const lanternGlow  = P(0xffa434, { roughness: 0.24, metalness: 0.06, emissive: 0xff7a14, emissiveIntensity: 1.28, envMapIntensity: 0.46 });
  const lanternCore  = P(0xfff4b8, { roughness: 0.18, metalness: 0.06, emissive: 0xffda52, emissiveIntensity: 1.40, envMapIntensity: 0.46 });

  // 1) 八角木质地台底座与鎏金边圈（精准贴地 y = 0）
  g.add(
    pbrPart(cylGeo(1.44, 1.52, 0.12, 8), woodMat, 0, 0.06, 0, 0, Math.PI / 8, 0),
    pbrPart(torusGeo(1.45, 0.028, 6, 8), goldMat, 0, 0.12, 0, Math.PI / 2, 0, Math.PI / 8, false)
  );

  // 2) 八角帐幕墙体（7 面交替象牙白/阵营色帷幕 + 正面 +Z 敞开式鎏金束带迎宾门帘）与 8 根雕花橡木帐柱
  g.add(pbrPart(cylGeo(1.16, 1.22, 1.76, 8), creamShade, 0, 1.00, 0, 0, Math.PI / 8, 0));
  const panelR = 1.22;
  const panelW = 2 * panelR * Math.tan(Math.PI / 8) * 0.98;
  for (let i = 0; i < 8; i++) {
    const faceAng = (i / 8) * Math.PI * 2;
    const isFront = i === 0; // +Z 正面入口
    if (!isFront) {
      const fGrp = new THREE.Group();
      fGrp.rotation.y = faceAng;
      fGrp.add(
        pbrPart(boxGeo(panelW, 1.78, 0.06), i % 2 === 0 ? creamCloth : factionCloth, 0, 1.01, panelR),
        pbrPart(boxGeo(panelW * 0.96, 0.06, 0.08), goldMat, 0, 0.17, panelR + 0.01, 0, 0, 0, false)
      );
      g.add(fGrp);
    }
    // 8 根八角棱角雕花橡木柱 + 金座中段鎏金环箍与金帽
    const cornerAng = faceAng + Math.PI / 8;
    const cGrp = new THREE.Group();
    cGrp.rotation.y = cornerAng;
    cGrp.add(
      pbrPart(cylGeo(0.044, 0.052, 1.84, 6), woodMat, 0, 1.02, 1.32),
      pbrPart(cylGeo(0.068, 0.072, 0.10, 6), goldMat, 0, 0.17, 1.32, 0, 0, 0, false),
      pbrPart(torusGeo(0.058, 0.014, 5, 10), brassMat, 0, 1.00, 1.32, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.064, 0.056, 0.09, 6), goldMat, 0, 1.90, 1.32, 0, 0, 0, false)
    );
    g.add(cGrp);
  }
  // 正面（+Z）门廊入口双柱 + 多褶垂坠皇家锦缎束带迎宾帷幕（Draped royal silk tie-back curtains + 金穗流苏）
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(cylGeo(0.048, 0.056, 1.92, 6), woodMat, dir * 0.56, 0.98, 1.38),
      pbrPart(cylGeo(0.072, 0.076, 0.12, 6), goldMat, dir * 0.56, 0.14, 1.38, 0, 0, 0, false),
      pbrPart(torusGeo(0.062, 0.015, 5, 10), brassMat, dir * 0.56, 1.02, 1.38, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.060, 0.014, 5, 10), goldMat, dir * 0.56, 1.82, 1.38, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.068), goldMat, dir * 0.56, 1.98, 1.38, 0, 0, 0, false),
      // 上段丰盈收拢丝绸帷褶（由门楣中央优雅斜曳至两侧鎏金束帘环）
      pbrPart(cylGeo(0.11, 0.075, 0.94, 8), factionCloth, dir * 0.34, 1.40, 1.28, 0, 0, dir * 0.28),
      pbrPart(cylGeo(0.085, 0.062, 0.90, 8), factionDeep, dir * 0.44, 1.38, 1.25, 0, 0, dir * 0.14),
      pbrPart(cylGeo(0.075, 0.058, 0.88, 8), factionCloth, dir * 0.26, 1.44, 1.31, 0, 0, dir * 0.38, false),
      // 鎏金束帘丝带扣环与垂挂金流苏穗
      pbrPart(torusGeo(0.115, 0.024, 6, 14), goldMat, dir * 0.48, 0.95, 1.30, Math.PI / 2, 0, dir * 0.15, false),
      pbrPart(cylGeo(0.012, 0.012, 0.14, 5), goldMat, dir * 0.40, 0.86, 1.35, 0, 0, -dir * 0.14, false),
      pbrPart(coneGeo(0.034, 0.09, 6), goldMat, dir * 0.38, 0.77, 1.36, 0, 0, 0, false),
      // 下段优雅外展垂地锦缎帘裙与金边下摆（精准落于木质地台 y = 0.12 上）
      pbrPart(cylGeo(0.078, 0.135, 0.82, 8), factionCloth, dir * 0.49, 0.54, 1.30, 0, 0, -dir * 0.05),
      pbrPart(cylGeo(0.065, 0.110, 0.80, 8), factionDeep,  dir * 0.43, 0.54, 1.26, 0, 0, -dir * 0.03, false),
      pbrPart(torusGeo(0.132, 0.018, 5, 12), goldMat,      dir * 0.50, 0.15, 1.30, Math.PI / 2, 0, 0, false)
    );
  }
  // 门楣顶拱波浪丝绸垂幔与鎏金滚边
  g.add(
    pbrPart(boxGeo(1.22, 0.10, 0.14), woodMat, 0, 1.88, 1.36, 0, 0, 0, false),
    pbrPart(torusGeo(0.48, 0.048, 6, 14, Math.PI), factionDeep, 0, 1.88, 1.34, 0, 0, Math.PI, false),
    pbrPart(torusGeo(0.49, 0.018, 5, 14, Math.PI), goldMat,     0, 1.86, 1.36, 0, 0, Math.PI, false)
  );

  // 3) 八瓣清晰交替红白/蓝白条纹锥顶篷盖（共享定制三角篷瓣 cachedGeo + 8 根鎏金篷脊 + 扇贝流苏檐边）
  const goreGeo = cachedGeo('pav_canopy_gore_v1', () => {
    const r = 1.56, h = 1.44;
    const halfA = Math.PI / 8;
    const x1 = -Math.sin(halfA) * r, z1 = Math.cos(halfA) * r;
    const x2 =  Math.sin(halfA) * r, z2 = Math.cos(halfA) * r;
    const verts = new Float32Array([
      0, h, 0,   x1, 0, z1,   x2, 0, z2,
    ]);
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    bg.computeVertexNormals();
    return bg;
  });
  const roofY = 1.92;
  // 内衬防透光底锥
  g.add(pbrPart(coneGeo(1.48, 1.38, 8), creamShade, 0, roofY + 0.69, 0, 0, Math.PI / 8, 0));
  for (let i = 0; i < 8; i++) {
    const faceAng = (i / 8) * Math.PI * 2;
    const gGrp = new THREE.Group();
    gGrp.position.y = roofY;
    gGrp.rotation.y = faceAng;
    const gore = pbrPart(goreGeo, i % 2 === 0 ? factionCloth : creamCloth, 0, 0, 0);
    gGrp.add(gore);
    // 扇贝形垂檐流苏（Scalloped valance trim，精准收窄于八角单面宽度内零邻面穿插）
    for (const sx of [-0.34, 0, 0.34]) {
      gGrp.add(
        pbrPart(boxGeo(0.28, 0.18, 0.045), i % 2 === 0 ? factionDeep : creamCloth, sx, -0.09, 1.45, 0, 0, 0, false),
        pbrPart(cylGeo(0.11, 0.11, 0.048, 8), goldMat, sx, -0.19, 1.45, Math.PI / 2, Math.PI / 8, 0, false)
      );
    }
    g.add(gGrp);

    // 8 根八角斜向鎏金篷脊装饰条（从檐角 r=1.56, y=1.92 汇聚至顶刹 r=0, y=3.36）+ 檐角鎏金棱晶挂坠
    const ribAng = faceAng + Math.PI / 8;
    const rGrp = new THREE.Group();
    rGrp.rotation.y = ribAng;
    const ribLen = Math.hypot(1.56, 1.44);
    const tiltX = Math.atan2(1.56, 1.44);
    rGrp.add(
      pbrPart(cylGeo(0.020, 0.024, ribLen, 5), goldMat, 0, roofY + 0.72, 0.78, -tiltX, 0, 0, false),
      pbrPart(octGeo(0.044), goldMat, 0, roofY + 0.02, 1.56, 0, 0, 0, false)
    );
    g.add(rGrp);
  }
  g.add(pbrPart(torusGeo(1.54, 0.036, 6, 8), goldMat, 0, roofY, 0, Math.PI / 2, 0, Math.PI / 8, false));

  // 4) 正面（+Z）鎏金骑士比武纹章尖底鸢尾盾（Knight's tournament crest shield + 交叉比武长枪 + 三叉王冠，Z 轴压薄严密贴檐！）
  const shieldGrp = new THREE.Group();
  shieldGrp.position.set(0, 2.02, 1.54);
  const goldPavTip = pbrPart(coneGeo(0.285, 0.20, 4), goldMat, 0, -0.22, 0, Math.PI, Math.PI / 4, 0, false);
  goldPavTip.scale.set(1, 1, 0.14);
  const facPavTip = pbrPart(coneGeo(0.22, 0.15, 4), factionCloth, 0, -0.19, 0.012, Math.PI, Math.PI / 4, 0, false);
  facPavTip.scale.set(1, 1, 0.15);
  shieldGrp.add(
    // 盾后交叉迷你鎏金骑士比武长枪
    pbrPart(cylGeo(0.012, 0.022, 0.88, 6), goldMat, 0, 0.04, -0.026, 0, 0,  0.54, false),
    pbrPart(cylGeo(0.012, 0.022, 0.88, 6), goldMat, 0, 0.04, -0.026, 0, 0, -0.54, false),
    // 鸢尾纹章盾金框与四分纹章盾面
    pbrPart(boxGeo(0.40, 0.30, 0.040), goldMat, 0, 0.02, 0, 0, 0, 0, false),
    goldPavTip,
    pbrPart(boxGeo(0.16, 0.125, 0.046), factionCloth, -0.082,  0.082, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.125, 0.046), creamCloth,    0.082,  0.082, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.125, 0.046), creamCloth,   -0.082, -0.044, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.125, 0.046), factionCloth,  0.082, -0.044, 0.008, 0, 0, 0, false),
    facPavTip,
    pbrPart(boxGeo(0.35, 0.036, 0.030), goldMat, 0, 0.018, 0.026, 0, 0, 0, false),
    pbrPart(boxGeo(0.036, 0.39, 0.030), goldMat, 0, -0.02, 0.026, 0, 0, 0, false),
    // 骑士盾顶三叉鎏金王冠
    pbrPart(boxGeo(0.26, 0.048, 0.042), goldMat, 0, 0.195, 0.012, 0, 0, 0, false),
    pbrPart(coneGeo(0.032, 0.09, 4), goldMat, -0.085, 0.255, 0.016, 0, Math.PI / 4, 0, false),
    pbrPart(coneGeo(0.038, 0.11, 4), goldMat,  0.000, 0.268, 0.016, 0, Math.PI / 4, 0, false),
    pbrPart(coneGeo(0.032, 0.09, 4), goldMat,  0.085, 0.255, 0.016, 0, Math.PI / 4, 0, false)
  );
  const sGem = pbrPart(octGeo(0.062), lanternGlow, 0, 0.018, 0.046, 0, 0, 0, false);
  sGem.userData.lamp = true;
  shieldGrp.add(sGem);
  g.add(shieldGrp);

  // 5) 门廊锻铜四框吊挂提灯（Hanging brass entrance lantern, userData.lamp = true）
  const lantGrp = new THREE.Group();
  lantGrp.position.set(0, 1.66, 1.54);
  lantGrp.add(
    pbrPart(boxGeo(0.042, 0.042, 0.28), brassMat, 0, 0.16, -0.08, 0, 0, 0, false),
    pbrPart(torusGeo(0.032, 0.009, 5, 10), brassMat, 0, 0.12, 0.04, 0, Math.PI / 2, 0, false),
    pbrPart(cylGeo(0.012, 0.012, 0.10, 5), brassMat, 0, 0.07, 0.04, 0, 0, 0, false),
    pbrPart(coneGeo(0.12, 0.095, 6), brassMat, 0, 0.015, 0.04, 0, 0, 0, false),
    pbrPart(torusGeo(0.105, 0.014, 5, 12), goldMat, 0, -0.025, 0.04, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.086, 0.012, 5, 12), goldMat, 0, -0.175, 0.04, Math.PI / 2, 0, 0, false),
    pbrPart(coneGeo(0.082, 0.072, 6), brassMat, 0, -0.215, 0.04, Math.PI, 0, 0, false),
    pbrPart(octGeo(0.028), goldMat, 0, -0.265, 0.04, 0, 0, 0, false)
  );
  for (let mi = 0; mi < 4; mi++) {
    const ma = (mi / 4) * Math.PI * 2 + Math.PI / 4;
    lantGrp.add(pbrPart(cylGeo(0.008, 0.008, 0.16, 5), brassMat, Math.cos(ma) * 0.088, -0.10, 0.04 + Math.sin(ma) * 0.088, 0, 0, 0, false));
  }
  const lGlass = pbrPart(cylGeo(0.082, 0.068, 0.155, 6), lanternGlow, 0, -0.10, 0.04, 0, 0, 0, false);
  const lCore  = pbrPart(octGeo(0.050), lanternCore, 0, -0.10, 0.04, 0, 0.4, 0, false);
  lGlass.userData.lamp = lCore.userData.lamp = true;
  lantGrp.add(lGlass, lCore);
  g.add(lantGrp);

  // 6) 鎏金顶冠尖刹、多道鎏金环箍与迎风三角军旗（userData.pennant，总高严控 <= 4.22 零增高）
  g.add(
    pbrPart(cylGeo(0.14, 0.26, 0.14, 8), goldMat, 0, 3.38, 0, 0, Math.PI / 8, 0, false),
    pbrPart(torusGeo(0.185, 0.024, 6, 14), brassMat, 0, 3.45, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.072, 0.016, 5, 12), goldMat,  0, 3.66, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.032, 0.048, 0.72, 6), goldMat, 0, 3.76, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.058, 0.014, 5, 12), brassMat, 0, 4.03, 0, Math.PI / 2, 0, 0, false),
    pbrPart(octGeo(0.088), goldMat, 0, 4.13, 0, 0, 0, 0, false)
  );
  const penGeo = cachedGeo('pav_pennant_tri_v1', () => {
    const verts = new Float32Array([
      0,  0.16, 0,   0, -0.16, 0,   0.86, 0, 0.03,
      0,  0.16, 0,   0.86, 0, 0.03,  0, -0.16, 0,
    ]);
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    bg.computeVertexNormals();
    return bg;
  });
  const pennantGrp = new THREE.Group();
  pennantGrp.position.set(0, 3.90, 0);
  const pennantClothMesh = pbrPart(penGeo, factionCloth, 0.03, 0, 0, 0, 0, 0, false);
  pennantGrp.add(
    pennantClothMesh,
    pbrPart(boxGeo(0.46, 0.035, 0.025), goldMat, 0.26, 0, 0.012, 0, 0, 0, false)
  );
  g.add(pennantGrp);

  g.userData.tournamentPavilion = true;
  g.userData.side = side;
  g.userData.pennant = pennantGrp;
  _attachCbSync(pennantClothMesh, g, [
    { mat: factionCloth, stdCol: enemy ? 0xce343e : 0x2a62cc, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x6a1e26 : 0x163472, cbEm: enemy ? 0x6b2c00 : 0x1a547d },
    { mat: factionDeep,  stdCol: enemy ? 0xb42a36 : 0x224da4, cbCol: enemy ? 0xb04800 : 0x388fc4, stdEm: enemy ? 0x621b22 : 0x142e64, cbEm: enemy ? 0x542000 : 0x144062 },
  ]);
  return g;
}

/**
 * 博物馆级林地凯尔特符文巨石碑（Forest Rune Monolith — 森林战场史诗外景）
 * 总高 ~3.22，精准贴地 y = 0
 * 阶梯苔藓古石基台 + 削角凯尔特立石碑体 + 翠绿苔藓肩冠 + 发光青碧符文刻痕 (userData.lamp = true) + 石龛悬浮菱晶 (userData.crystal)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeForestRuneMonolithModel() {
  const g = new THREE.Group();
  const mossStone   = P(0x7c8675, { roughness: 0.88, metalness: 0.05, envMapIntensity: 0.40 });
  const menhirStone = P(0x9a9f94, { roughness: 0.84, metalness: 0.06, envMapIntensity: 0.42 });
  const chiselStone = P(0xb3b8ac, { roughness: 0.78, metalness: 0.06, envMapIntensity: 0.44 });
  const darkNiche   = P(0x465652, { roughness: 0.88, metalness: 0.08, envMapIntensity: 0.40 });
  const mossCap     = P(0x4a8c47, { roughness: 0.86, metalness: 0.04, envMapIntensity: 0.40 });
  const mossBright  = P(0x64aa58, { roughness: 0.82, metalness: 0.04, envMapIntensity: 0.42 });
  const runeGlow    = P(0x1ee3b5, { roughness: 0.22, metalness: 0.14, emissive: 0x0bc499, emissiveIntensity: 1.28, envMapIntensity: 0.48 });
  const runeCore    = P(0xbffef0, { roughness: 0.16, metalness: 0.10, emissive: 0x60fde0, emissiveIntensity: 1.42, envMapIntensity: 0.48 });
  const runeGold    = P(0xf5d061, { roughness: 0.26, metalness: 0.52, emissive: 0x10b981, emissiveIntensity: 0.68, envMapIntensity: 0.48 });
  const antiqueGold = P(0xe8bd48, { roughness: 0.30, metalness: 0.66, emissive: 0x5c3e00, emissiveIntensity: 0.20, envMapIntensity: 0.48 });

  // 1) 沧桑阶梯苔藓古石基座与 4 块环绕祭坛界石（精准贴地 y = 0）
  g.add(
    pbrPart(cylGeo(1.06, 1.24, 0.22, 7), mossStone, 0, 0.11, 0, 0, 0.2, 0),
    pbrPart(torusGeo(0.95, 0.022, 6, 14), antiqueGold, 0, 0.225, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.82, 0.94, 0.18, 7), menhirStone, 0, 0.30, 0, 0, 0.5, 0)
  );
  // 基座发光秘法符环（userData.lamp = true）
  const baseRing = pbrPart(torusGeo(0.76, 0.024, 6, 20), runeGlow, 0, 0.395, 0, Math.PI / 2, 0, 0, false);
  baseRing.userData.lamp = true;
  g.add(baseRing);
  // 四角风化苔藓石墩 + 鎏金祭坛棱锥小刹 + 环绕石坛的 10 枚苔藓仪式卵石（Mossy base ritual pebbles，精准贴地 minY = 0！）
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rx = Math.cos(a) * 1.06, rz = Math.sin(a) * 0.94;
    g.add(
      pbrPart(boxGeo(0.28, 0.28, 0.24), mossStone, rx, 0.14, rz, 0, a, 0),
      pbrPart(boxGeo(0.24, 0.07, 0.22), mossCap, rx, 0.29, rz, 0, a, 0, false),
      pbrPart(octGeo(0.038), antiqueGold, rx, 0.355, rz, 0, a, 0, false)
    );
  }
  const pebbleSpecs = [
    [-1.24, 0.18, 0.11, 0.3], [-1.06, 0.72, 0.095, 1.1], [-0.46, 1.18, 0.105, 0.6],
    [ 0.14, 1.24, 0.115, 2.1], [ 0.68, 1.06, 0.095, 0.8], [ 1.20, 0.42, 0.11, 1.7],
    [ 1.24,-0.28, 0.10, 0.4],  [ 0.78,-1.04, 0.105, 2.4], [-0.22,-1.22, 0.11, 1.2],
    [-0.96,-0.84, 0.095, 0.5],
  ];
  for (let pi = 0; pi < pebbleSpecs.length; pi++) {
    const [px, pz, pr, ry] = pebbleSpecs[pi];
    const peb = pbrPart(dodecGeo(pr), pi % 2 === 0 ? mossStone : chiselStone, px, pr * 0.62, pz, 0, ry, 0, false);
    peb.scale.set(1.25, 0.56, 1.08);
    g.add(peb);
    if (pi % 3 === 0) {
      const mTuft = pbrPart(sphGeo(pr * 0.52), mossBright, px, pr * 0.92, pz, 0, 0, 0, false);
      mTuft.scale.set(1.15, 0.45, 1.15);
      g.add(mTuft);
    } else if (pi % 3 === 1) {
      const rDot = pbrPart(octGeo(0.036), runeGold, px, pr * 1.05, pz, 0, ry, 0, false);
      rDot.userData.lamp = true;
      g.add(rDot);
    }
  }

  // 2) 削角渐收凯尔特立石主碑 + 中央镂空石龛（容纳悬浮符文水晶！）
  g.add(
    // 下段宽厚立石基柱与两侧斜削倒角
    pbrPart(boxGeo(0.92, 1.18, 0.54), menhirStone, 0, 0.96, 0),
    pbrPart(boxGeo(0.20, 1.12, 0.44), chiselStone, -0.45, 0.96, 0, 0, 0.36, 0.06),
    pbrPart(boxGeo(0.20, 1.12, 0.44), chiselStone,  0.45, 0.96, 0, 0, -0.36, -0.06),
    // 中段左右立石壁柱 + 凹嵌深石背板，围合出立体石龛（y = 1.54..2.38）
    pbrPart(boxGeo(0.28, 0.86, 0.48), menhirStone, -0.32, 1.96, 0),
    pbrPart(boxGeo(0.28, 0.86, 0.48), menhirStone,  0.32, 1.96, 0),
    pbrPart(boxGeo(0.44, 0.86, 0.16), darkNiche,    0.00, 1.96, -0.16, 0, 0, 0, false),
    pbrPart(boxGeo(0.64, 0.08, 0.52), chiselStone,  0.00, 1.55, 0.02, 0, 0, 0, false),
    // 上段渐收碑冠与风化尖峰（峰值严控 ~3.22）
    pbrPart(boxGeo(0.86, 0.42, 0.48), menhirStone, 0, 2.58, 0),
    pbrPart(boxGeo(0.66, 0.32, 0.42), chiselStone, 0.02, 2.91, 0, 0, 0, -0.04),
    pbrPart(coneGeo(0.30, 0.32, 4), chiselStone, 0.03, 3.12, 0, 0, Math.PI / 4, -0.06)
  );

  // 3) 有机铺覆的翠绿苔藓肩冠（Moss shoulder caps）
  const mossClusters = [
    [boxGeo(0.34, 0.10, 0.44), mossCap,    -0.36, 2.79, 0.02,  0.06,  0.10,  0.14],
    [boxGeo(0.28, 0.09, 0.38), mossBright,  0.34, 2.78, 0.03, -0.05, -0.12, -0.14],
    [boxGeo(0.32, 0.09, 0.46), mossCap,    -0.44, 1.54, 0.02,  0.04,  0.08,  0.12],
    [boxGeo(0.26, 0.08, 0.42), mossBright,  0.42, 1.54, 0.02, -0.04, -0.08, -0.12],
    [boxGeo(0.46, 0.08, 0.34), mossCap,    -0.56, 0.41, 0.34,  0.04,  0.42,  0.06],
    [boxGeo(0.40, 0.08, 0.30), mossBright,  0.54, 0.41, 0.32, -0.04, -0.38, -0.06],
  ];
  for (const [geo, mat, mx, my, mz, ax, ay, az] of mossClusters) {
    g.add(pbrPart(geo, mat, mx, my, mz, ax, ay, az, false));
  }

  // 4) 前后两面垂直嵌刻青碧发光凯尔特符文刻痕（userData.lamp = true）
  for (const sideZ of [0.28, -0.28]) {
    const glyphBars = [
      // 下段主干垂直符文 + 菱形交叉节点
      [boxGeo(0.055, 0.78, 0.026), runeGlow,  0.00, 0.96, sideZ, 0, 0, 0],
      [boxGeo(0.026, 0.70, 0.032), runeCore,  0.00, 0.96, sideZ, 0, 0, 0],
      [boxGeo(0.28,  0.048, 0.026), runeGlow, 0.00, 1.18, sideZ, 0, 0,  0.52],
      [boxGeo(0.28,  0.048, 0.030), runeGlow, 0.00, 1.18, sideZ, 0, 0, -0.52],
      [boxGeo(0.24,  0.045, 0.026), runeGlow, 0.00, 0.80, sideZ, 0, 0,  0.48],
      [boxGeo(0.24,  0.045, 0.030), runeGlow, 0.00, 0.80, sideZ, 0, 0, -0.48],
      // 上段碑冠发光圣徽
      [octGeo(0.11), runeGlow, 0.00, 2.62, sideZ * 0.92, 0, 0, 0],
      [octGeo(0.06), runeCore, 0.00, 2.62, sideZ * 0.94, 0, 0, 0],
    ];
    for (const [geo, mat, gx, gy, gz, ax, ay, az] of glyphBars) {
      const m = pbrPart(geo, mat, gx, gy, gz, ax, ay, az, false);
      m.userData.lamp = true;
      g.add(m);
    }
  }
  // 4b) 环绕立石主干与石龛双侧壁柱的翠金螺旋符文带（Glowing incised emerald-gold rune spiral bands, userData.lamp = true）
  for (const [sy, tilt] of [[0.64, 0.16], [1.04, -0.16], [1.38, 0.14]]) {
    const band = pbrPart(boxGeo(0.96, 0.038, 0.57), runeGold, 0, sy, 0, 0, 0, tilt, false);
    band.userData.lamp = true;
    g.add(band);
  }
  for (const px of [-0.32, 0.32]) {
    for (const [sy, tilt] of [[1.74, 0.22], [1.98, -0.22], [2.22, 0.22]]) {
      const pBand = pbrPart(boxGeo(0.305, 0.034, 0.505), runeGold, px, sy, 0, 0, 0, Math.sign(px) * tilt, false);
      pBand.userData.lamp = true;
      g.add(pBand);
    }
    const pNode = pbrPart(octGeo(0.044), runeGlow, px, 1.98, 0.26, 0, 0, 0, false);
    pNode.userData.lamp = true;
    g.add(pNode);
  }
  const crownSpiral = pbrPart(boxGeo(0.89, 0.038, 0.51), runeGold, 0, 2.50, 0, 0, 0, 0.10, false);
  crownSpiral.userData.lamp = true;
  g.add(
    crownSpiral,
    // 石龛上下鎏金台沿、前后圣徽金环框与碑肩低姿金棱角刹（严控 <= 3.10 零增高）
    pbrPart(boxGeo(0.68, 0.030, 0.54), antiqueGold, 0, 1.59, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(0.88, 0.032, 0.50), antiqueGold, 0, 2.385, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.132, 0.016, 5, 14), antiqueGold, 0, 2.62,  0.262, 0, 0, 0, false),
    pbrPart(torusGeo(0.132, 0.016, 5, 14), antiqueGold, 0, 2.62, -0.262, 0, 0, 0, false),
    pbrPart(octGeo(0.044), antiqueGold, -0.37, 2.86, 0.02, 0, 0, 0, false),
    pbrPart(octGeo(0.044), antiqueGold,  0.37, 2.86, 0.02, 0, 0, 0, false)
  );

  // 5) 石龛中央悬浮切面秘法符文晶石 + 鎏金星象仪外环（userData.crystal 供战斗主循环上下浮游与自转！）
  const crystalGrp = new THREE.Group();
  crystalGrp.position.set(0, 1.98, 0.04);
  const cOuter = pbrPart(octGeo(0.155), runeGlow, 0, 0, 0, 0, 0, 0, false);
  cOuter.scale.set(0.84, 1.72, 0.84);
  const cInner = pbrPart(octGeo(0.095), runeCore, 0, 0, 0, 0, Math.PI / 4, 0, false);
  cInner.scale.set(0.76, 1.48, 0.76);
  const cOrbit = pbrPart(torusGeo(0.21, 0.015, 5, 16), runeGlow, 0, 0, 0, Math.PI / 2 - 0.35, 0.25, 0, false);
  const cGoldRing = pbrPart(torusGeo(0.238, 0.011, 5, 16), antiqueGold, 0, 0, 0, Math.PI / 2 + 0.38, -0.28, 0, false);
  cOuter.userData.lamp = cInner.userData.lamp = cOrbit.userData.lamp = true;
  crystalGrp.add(cOuter, cInner, cOrbit, cGoldRing);
  g.add(crystalGrp);

  g.userData.forestRuneMonolith = true;
  g.userData.crystal = crystalGrp;
  return g;
}

/**
 * 博物馆级荒漠古神庙断柱廊（Desert Temple Colonnade — 焦土/荒漠战场史诗外景）
 * 正面朝向 +Z，总高 ~3.80，精准贴地 y = 0
 * 阶梯风化砂岩柱基台 + 3 根槽纹神庙石柱（2 根矗立承托断裂鎏金日轮石楣梁，1 根中段折断伴滚落石柱鼓）
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeDesertTempleColonnadeModel() {
  const g = new THREE.Group();
  const sandBase  = P(0xc8a97a, { roughness: 0.88, metalness: 0.04, envMapIntensity: 0.40 });
  const sandStone = P(0xddc294, { roughness: 0.84, metalness: 0.05, envMapIntensity: 0.42 });
  const sandLight = P(0xecd6ad, { roughness: 0.78, metalness: 0.05, envMapIntensity: 0.44 });
  const sandCarve = P(0xb79362, { roughness: 0.86, metalness: 0.05, envMapIntensity: 0.40 });
  const lapisMat  = P(0x28568f, { roughness: 0.56, metalness: 0.16, envMapIntensity: 0.44 });
  const goldMat   = P(0xf0be40, { roughness: 0.30, metalness: 0.66, emissive: 0x624000, emissiveIntensity: 0.20, envMapIntensity: 0.48 });

  // 1) 两阶风化砂岩神庙柱座基台 + 鎏金阶沿线脚（Stylobate，底缘严密贴地 y = 0）
  g.add(
    pbrPart(boxGeo(4.46, 0.22, 1.70), sandBase,  0, 0.11, 0),
    pbrPart(boxGeo(4.08, 0.20, 1.42), sandStone, 0, 0.32, 0),
    pbrPart(boxGeo(4.12, 0.028, 1.46), goldMat,  0, 0.425, 0, 0, 0, 0, false),
    pbrPart(boxGeo(3.94, 0.06, 1.30), sandLight, 0, 0.45, 0, 0, 0, 0, false)
  );

  // 2) 槽纹多立克/古埃及奇幻石柱构建器（2 根矗立全高柱 + 1 根中段折断残柱，含柱基与柱身鎏金环箍）
  const buildColumn = (cx, intact) => {
    const colG = new THREE.Group();
    colG.position.set(cx, 0.48, 0);
    // 柱础方座与鎏金环箍
    colG.add(
      pbrPart(boxGeo(0.64, 0.12, 0.64), sandLight, 0, 0.06, 0),
      pbrPart(torusGeo(0.28, 0.044, 6, 12), sandCarve, 0, 0.14, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.285, 0.018, 6, 14), goldMat,  0, 0.185, 0, Math.PI / 2, 0, 0, false)
    );
    const shaftH = intact ? 2.24 : 1.16;
    colG.add(
      pbrPart(cylGeo(intact ? 0.24 : 0.26, 0.28, shaftH, 12), sandStone, 0, 0.12 + shaftH * 0.5, 0),
      pbrPart(torusGeo(0.272, 0.018, 6, 14), lapisMat, 0, 0.92, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.275, 0.016, 6, 14), goldMat,  0, 0.97, 0, Math.PI / 2, 0, 0, false)
    );
    if (intact) {
      colG.add(pbrPart(torusGeo(0.264, 0.016, 6, 14), goldMat, 0, 1.62, 0, Math.PI / 2, 0, 0, false));
    }
    // 6 条立体凹槽棱脊（Fluted ribs）勾勒古典石柱光影层次
    for (let fi = 0; fi < 6; fi++) {
      const a = (fi / 6) * Math.PI * 2;
      colG.add(pbrPart(
        boxGeo(0.042, shaftH * 0.94, 0.042),
        sandLight,
        Math.cos(a) * 0.255, 0.12 + shaftH * 0.5, Math.sin(a) * 0.255,
        0, -a, 0, false
      ));
    }
    if (intact) {
      // 柱颈青金石与鎏金双环 + 雕塑古埃及莲花钟形柱头（Carved lotus-bell column capital：8 瓣放射莲瓣浮雕与金蕾）+ 方形柱顶板
      colG.add(
        pbrPart(torusGeo(0.255, 0.026, 6, 12), lapisMat, 0, 2.22, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.260, 0.022, 6, 12), goldMat,  0, 2.29, 0, Math.PI / 2, 0, 0, false),
        pbrPart(cylGeo(0.43, 0.24, 0.26, 12), sandLight, 0, 2.44, 0),
        pbrPart(torusGeo(0.42, 0.022, 6, 16), goldMat,   0, 2.55, 0, Math.PI / 2, 0, 0, false),
        pbrPart(boxGeo(0.76, 0.12, 0.76), sandStone, 0, 2.62, 0),
        pbrPart(boxGeo(0.78, 0.035, 0.78), lapisMat, 0, 2.57, 0, 0, 0, 0, false)
      );
      for (let li = 0; li < 8; li++) {
        const la = (li / 8) * Math.PI * 2;
        const pGrp = new THREE.Group();
        pGrp.rotation.y = la;
        pGrp.add(
          pbrPart(boxGeo(0.052, 0.27, 0.088), li % 2 === 0 ? goldMat : sandCarve, 0.34, 2.43, 0, 0, 0, -0.46, false),
          pbrPart(octGeo(0.032), goldMat, 0.425, 2.55, 0, 0, 0, 0, false)
        );
        colG.add(pGrp);
      }
    } else {
      // 折断石柱参差不齐的断裂顶茬
      colG.add(
        pbrPart(boxGeo(0.28, 0.22, 0.30), sandLight, -0.09, 1.34,  0.06,  0.14, 0.25,  0.12),
        pbrPart(boxGeo(0.24, 0.16, 0.24), sandCarve,  0.11, 1.31, -0.07, -0.12, -0.30, -0.16)
      );
    }
    g.add(colG);
  };
  buildColumn(-1.42, true);
  buildColumn( 0.00, true);
  buildColumn( 1.42, false);

  // 3) 滚落在右侧地面上的断落槽纹柱鼓与碎石（含环箍精确贴地 minY = 0！）
  const drumGrp = new THREE.Group();
  drumGrp.position.set(1.86, 0.278, 0.86);
  drumGrp.rotation.y = 0.42;
  drumGrp.add(
    pbrPart(cylGeo(0.25, 0.26, 0.78, 12), sandStone, 0, 0, 0, 0, 0, Math.PI / 2),
    pbrPart(torusGeo(0.255, 0.022, 5, 12), lapisMat, 0.26, 0, 0, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.258, 0.018, 5, 12), goldMat,  0.32, 0, 0, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.256, 0.016, 5, 12), goldMat, -0.30, 0, 0, 0, Math.PI / 2, 0, false)
  );
  g.add(
    drumGrp,
    pbrPart(boxGeo(0.46, 0.20, 0.42), sandLight, 1.12, 0.10, 1.04, 0, 0.38, 0),
    pbrPart(boxGeo(0.32, 0.16, 0.28), sandBase,  2.26, 0.08, 0.34, 0, -0.45, 0),
    pbrPart(boxGeo(0.26, 0.14, 0.24), sandCarve, 1.56, 0.07, 1.24, 0, 0.22, 0)
  );

  // 4) 跨越两根完整立柱的残损雕石檐楣梁 + 鎏金圣日翼轮浮雕（总高严控 ~3.80）
  g.add(
    // 主石楣梁（x: -1.96..+0.68）与断裂悬伸端
    pbrPart(boxGeo(2.64, 0.32, 0.74), sandStone, -0.64, 3.28, 0),
    pbrPart(boxGeo(0.42, 0.24, 0.68), sandCarve,  0.76, 3.26, 0, 0, 0, -0.10),
    // 古埃及凹槽挑檐与鎏金饰带
    pbrPart(boxGeo(2.88, 0.20, 0.92), sandLight, -0.66, 3.54, 0),
    pbrPart(boxGeo(2.84, 0.06, 0.95), goldMat,   -0.66, 3.66, 0, 0, 0, 0, false),
    pbrPart(boxGeo(2.58, 0.10, 0.80), sandStone, -0.74, 3.74, 0, 0, 0, 0, false),
    // 顶部风化角饰块 + 低姿鎏金冠盖与正面花结浮雕（峰值严控 <= 3.81 零增高）
    pbrPart(boxGeo(0.38, 0.14, 0.38), sandLight, -1.72, 3.74, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.41, 0.028, 0.41), goldMat,  -1.72, 3.795, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.036), goldMat,              -1.72, 3.74, 0.20, 0, 0, 0, false),
    pbrPart(boxGeo(0.38, 0.14, 0.38), sandLight,  0.00, 3.74, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.41, 0.028, 0.41), goldMat,   0.00, 3.795, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.036), goldMat,               0.00, 3.74, 0.20, 0, 0, 0, false)
  );

  // 正面（+Z）鎏金有翼日轮神庙浮雕（Gilded Winged Sun-Disk Relief）+ 檐楣鎏金日轮圆徽浮雕与齿饰带
  const sunGlow = P(0xffe078, { roughness: 0.22, metalness: 0.32, emissive: 0xf59e0b, emissiveIntensity: 0.92, envMapIntensity: 0.48 });
  const sunGrp = new THREE.Group();
  sunGrp.position.set(-0.71, 3.30, 0.39);
  const sunCore = pbrPart(cylGeo(0.14, 0.14, 0.045, 14), goldMat, 0, 0, 0, Math.PI / 2, 0, 0, false);
  const sunBoss = pbrPart(octGeo(0.062), sunGlow, 0, 0, 0.032, 0, 0, 0, false);
  sunBoss.userData.lamp = true;
  sunGrp.add(
    sunCore, sunBoss,
    pbrPart(torusGeo(0.145, 0.022, 6, 16), lapisMat, 0, 0, 0.014, 0, 0, 0, false)
  );
  for (const dir of [-1, 1]) {
    sunGrp.add(
      pbrPart(boxGeo(0.56, 0.055, 0.032), goldMat,  dir * 0.42,  0.055, 0.01, 0, 0, -dir * 0.06, false),
      pbrPart(boxGeo(0.46, 0.048, 0.030), lapisMat, dir * 0.38,  0.000, 0.01, 0, 0, -dir * 0.04, false),
      pbrPart(boxGeo(0.36, 0.042, 0.028), goldMat,  dir * 0.33, -0.052, 0.01, 0, 0, -dir * 0.02, false)
    );
  }
  g.add(sunGrp);

  // 左右及背面檐楣鎏金日轮浮雕圆徽（Gilded solar-disc relief medallions）+ 檐下 10 枚鎏金神庙齿饰块
  const addSolarMedallion = (mx, my, mz, rotY = 0) => {
    const mG = new THREE.Group();
    mG.position.set(mx, my, mz);
    mG.rotation.y = rotY;
    mG.add(
      pbrPart(cylGeo(0.125, 0.125, 0.034, 14), goldMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.102, 0.016, 6, 14), lapisMat, 0, 0, 0.014, 0, 0, 0, false)
    );
    for (let ri = 0; ri < 4; ri++) {
      const ra = (ri / 4) * Math.PI;
      mG.add(pbrPart(boxGeo(0.018, 0.22, 0.016 + ri * 0.002), goldMat, 0, 0, 0.018, 0, 0, ra, false));
    }
    const mb = pbrPart(octGeo(0.042), sunGlow, 0, 0, 0.026, 0, 0, 0, false);
    mb.userData.lamp = true;
    mG.add(mb);
    g.add(mG);
  };
  addSolarMedallion(-1.58, 3.30,  0.38, 0);
  addSolarMedallion( 0.16, 3.30,  0.38, 0);
  addSolarMedallion(-0.71, 3.30, -0.38, Math.PI);
  for (let di = 0; di < 10; di++) {
    const dx = -1.86 + di * 0.265;
    g.add(pbrPart(boxGeo(0.09, 0.055, 0.06), goldMat, dx, 3.43, 0.415, 0, 0, 0, false));
  }

  g.userData.desertTempleColonnade = true;
  return g;
}

/**
 * 博物馆级黑龙火山王座黑曜双角巨拱（Dragon Throne Arch — 黑龙巢穴 Boss 战场北侧双熔岩瀑核心外景）
 * 正面朝向 +Z，总高 ~5.62，总宽 ~6.40 (X轴)，精准贴地 y = 0
 * 阶梯火山玄武岩露台 + 熔岩脉龙纹黑曜基座铭牌 + 背脊鳞棘双弯黑曜龙角 + 炽燃锻铁链扣与悬吊熔核火球 (userData.coreOrb)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeDragonThroneArchModel() {
  const g = new THREE.Group();
  // 校准玄武岩暖紫灰受光与火山熔岩漫反射底辉，兼顾暗黑压迫感与低暗像素（日间 0% / 午夜熔岩映辉轮廓清晰）
  const basaltBase = P(0x6c575e, { roughness: 0.82, metalness: 0.14, emissive: 0x421e18, emissiveIntensity: 0.48, envMapIntensity: 0.44 });
  const basaltMid  = P(0x7e686f, { roughness: 0.76, metalness: 0.18, emissive: 0x3a1a16, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
  const basaltEdge = P(0x968086, { roughness: 0.68, metalness: 0.20, emissive: 0x301614, emissiveIntensity: 0.34, envMapIntensity: 0.48 });
  const ironMat    = P(0x5c6678, { roughness: 0.36, metalness: 0.54, emissive: 0x1e2432, emissiveIntensity: 0.22, envMapIntensity: 0.46 });
  const goldMat    = P(0xecb840, { roughness: 0.28, metalness: 0.66, emissive: 0x623c00, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const magmaOuter = P(0xff6b1c, { roughness: 0.24, metalness: 0.10, emissive: 0xf94a0c, emissiveIntensity: 1.32, envMapIntensity: 0.48 });
  const magmaCore  = P(0xfff0a0, { roughness: 0.16, metalness: 0.08, emissive: 0xffcc38, emissiveIntensity: 1.46, envMapIntensity: 0.48 });

  // 1) 阶梯火山玄武岩王座露台 + 中央炽热熔岩裂槽 + 正面熔岩裂脉黑曜龙纹基座铭牌（底缘严密贴地 y = 0）
  g.add(
    pbrPart(boxGeo(6.40, 0.34, 2.28), basaltBase, 0, 0.17, 0),
    pbrPart(boxGeo(5.52, 0.28, 1.88), basaltMid,  0, 0.48, 0),
    pbrPart(boxGeo(5.26, 0.06, 1.72), basaltEdge, 0, 0.63, 0, 0, 0, 0, false)
  );
  const hearthLava = pbrPart(boxGeo(2.86, 0.04, 0.66), magmaOuter, 0, 0.65, 0.08, 0, 0, 0, false);
  const hearthCore = pbrPart(boxGeo(2.20, 0.05, 0.26), magmaCore,  0, 0.66, 0.08, 0, 0, 0, false);
  hearthLava.userData.lamp = hearthCore.userData.lamp = true;
  g.add(hearthLava, hearthCore);

  // 王座基座正面熔岩裂脉黑曜龙纹铭牌（Molten-veined obsidian crest plaque，严控 y >= 0.05 保持 minY === 0）
  const plaqueGrp = new THREE.Group();
  plaqueGrp.position.set(0, 0.33, 1.15);
  plaqueGrp.add(
    pbrPart(boxGeo(1.46, 0.52, 0.11), basaltEdge, 0, 0, 0, 0, 0, 0, false),
    pbrPart(boxGeo(1.52, 0.048, 0.14), goldMat, 0,  0.26, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(1.52, 0.048, 0.14), goldMat, 0, -0.25, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(0.055, 0.54, 0.14), goldMat, -0.73, 0, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(0.055, 0.54, 0.14), goldMat,  0.73, 0, 0.01, 0, 0, 0, false),
    // 浮雕黑曜龙盾纹与双微雕龙角
    pbrPart(boxGeo(0.68, 0.34, 0.075), basaltBase, 0, 0.01, 0.045, 0, 0, 0, false),
    pbrPart(coneGeo(0.058, 0.24, 4), basaltEdge, -0.34, 0.11, 0.068, 0, 0,  0.52, false),
    pbrPart(coneGeo(0.058, 0.24, 4), basaltEdge,  0.34, 0.11, 0.068, 0, 0, -0.52, false)
  );
  // 4 角鎏金锚钉 + 对称分叉炽燃熔岩脉纹与中央熔核龙晶
  for (const px of [-0.66, 0.66]) {
    for (const py of [-0.19, 0.19]) {
      plaqueGrp.add(pbrPart(octGeo(0.032), goldMat, px, py, 0.082, 0, 0, 0, false));
    }
  }
  const crestVeinSpecs = [
    [0.055, 0.36, 0.032,  0.00,  0.00, 0.088, 0],
    [0.36,  0.042, 0.028, -0.34,  0.06, 0.072,  0.22],
    [0.36,  0.042, 0.028,  0.34,  0.06, 0.072, -0.22],
    [0.28,  0.036, 0.026, -0.44, -0.09, 0.070, -0.28],
    [0.28,  0.036, 0.026,  0.44, -0.09, 0.070,  0.28],
  ];
  for (const [vw, vh, vd, vx, vy, vz, vrz] of crestVeinSpecs) {
    const vO = pbrPart(boxGeo(vw, vh, vd), magmaOuter, vx, vy, vz, 0, 0, vrz, false);
    const vC = pbrPart(boxGeo(vw * 0.68, vh * 0.56, vd + 0.012), magmaCore, vx, vy, vz + 0.006, 0, 0, vrz, false);
    vO.userData.lamp = vC.userData.lamp = true;
    plaqueGrp.add(vO, vC);
  }
  const crestGem = pbrPart(octGeo(0.078), magmaCore, 0, 0.01, 0.115, 0, 0.4, 0, false);
  crestGem.userData.lamp = true;
  plaqueGrp.add(crestGem);
  g.add(plaqueGrp);

  // 露台前缘棱角火山岩墩 + Wave 93 四角熔岩火盆、内侧锻铁锚链桩与前阶黑曜龙爪岩护（严格保持 minY === 0、零增高）
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(boxGeo(0.76, 0.42, 0.62), basaltBase, dir * 2.74, 0.21, 0.88, 0, dir * 0.24, 0),
      pbrPart(boxGeo(0.46, 0.24, 0.44), basaltEdge, dir * 1.72, 0.12, 1.12, 0, -dir * 0.30, 0),
      // 前阶雕凿黑曜龙爪护齿与内侧锻铁拴链短柱
      pbrPart(coneGeo(0.078, 0.32, 4), basaltEdge, dir * 1.18, 0.22, 1.18, 0.42, Math.PI / 4, -dir * 0.22, false),
      pbrPart(cylGeo(0.088, 0.112, 0.30, 8), ironMat, dir * 1.56, 0.78, 0.62, 0, 0, 0, false),
      pbrPart(torusGeo(0.092, 0.018, 5, 12), goldMat, dir * 1.56, 0.90, 0.62, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.048), goldMat, dir * 1.56, 0.96, 0.62, 0, 0, 0, false)
    );
    // 前后双角火山玄武岩露台炽焰火盆（userData.lamp = true, castShadow = false）
    for (const bz of [0.84, -0.84]) {
      const bx = dir * 2.68;
      const by = bz > 0 ? 0.42 : 0.34;
      g.add(
        pbrPart(cylGeo(0.14, 0.18, 0.14, 8), ironMat, bx, by + 0.07, bz, 0, 0, 0, false),
        pbrPart(cylGeo(0.21, 0.13, 0.12, 8), ironMat, bx, by + 0.20, bz, 0, 0, 0, false),
        pbrPart(torusGeo(0.21, 0.022, 6, 12), goldMat, bx, by + 0.26, bz, Math.PI / 2, 0, 0, false)
      );
      const bMagma = pbrPart(octGeo(0.13), magmaOuter, bx, by + 0.32, bz, 0, 0.3, 0, false);
      const bCore  = pbrPart(coneGeo(0.085, 0.22, 5), magmaCore, bx, by + 0.40, bz, 0, 0.5, 0, false);
      bMagma.userData.lamp = bCore.userData.lamp = true;
      g.add(bMagma, bCore);
    }
  }

  // 2) 左右对称弯弧黑曜龙角巨碑（5 阶逐级收束弧弯龙角 + 背脊黑曜鳞棘列 + 侧翼副龙刺 + 正反双面熔岩脉）
  const hornSegs = [
    // [xAbs, y, w, h, d, rzSign, veinH]
    [2.32, 1.16, 1.18, 1.16, 1.14, -0.14, 0.86],
    [2.46, 2.18, 1.04, 1.12, 1.00,  0.08, 0.82],
    [2.16, 3.16, 0.90, 1.08, 0.88,  0.38, 0.78],
    [1.48, 4.02, 0.76, 1.02, 0.76,  0.68, 0.72],
    [0.72, 4.62, 0.60, 0.92, 0.64,  0.32, 0.60],
  ];
  for (const dir of [-1, 1]) {
    // 巨碑厚重八角底座
    g.add(
      pbrPart(cylGeo(0.72, 0.88, 0.48, 8), basaltBase, dir * 2.26, 0.86, 0, 0, Math.PI / 8, 0),
      pbrPart(torusGeo(0.74, 0.042, 6, 8), goldMat,    dir * 2.26, 1.08, 0, Math.PI / 2, 0, Math.PI / 8, false)
    );
    for (let si = 0; si < hornSegs.length; si++) {
      const [xa, sy, sw, sh, sd, rzS, vh] = hornSegs[si];
      const segMat = si % 2 === 0 ? basaltMid : basaltBase;
      const seg = new THREE.Group();
      seg.position.set(dir * xa, sy, 0);
      seg.rotation.z = dir * rzS;
      seg.add(
        pbrPart(boxGeo(sw, sh, sd), segMat, 0, 0, 0),
        pbrPart(boxGeo(sw * 1.05, 0.09, sd * 1.05), basaltEdge, 0, sh * 0.44, 0, 0, 0, 0, false),
        pbrPart(boxGeo(sw * 1.08, 0.045, sd * 1.08), si === 2 ? goldMat : ironMat, 0, -sh * 0.36, 0, 0, 0, 0, false)
      );
      // 沿双弯龙角外脊攀升的黑曜鳞棘列（Dorsal obsidian scale-ridge spines — 强化黑龙脊骨剪影！）
      for (const yOff of [-sh * 0.22, sh * 0.20]) {
        const spScale = 1 - si * 0.10;
        const spine = pbrPart(
          coneGeo(0.145 * spScale, 0.48 * spScale, 4),
          basaltEdge,
          dir * (sw * 0.62), yOff, 0,
          0, Math.PI / 4, -dir * 0.96, false
        );
        spine.scale.set(0.90, 1.0, 0.56);
        const rootGlow = pbrPart(
          boxGeo(0.048, 0.15 * spScale, 0.095 * spScale),
          magmaOuter,
          dir * (sw * 0.50), yOff, 0,
          0, 0, 0, false
        );
        rootGlow.userData.lamp = true;
        seg.add(
          spine,
          rootGlow,
          pbrPart(boxGeo(0.10, 0.048, sd * 0.46), goldMat, dir * (sw * 0.48), yOff - 0.065, 0, 0, 0, 0, false)
        );
      }
      // 攻城正反双面熔岩裂隙符文脉（userData.lamp = true）
      for (const fz of [sd * 0.51, -sd * 0.51]) {
        const vOut = pbrPart(boxGeo(0.11, vh, 0.036), magmaOuter, 0, 0, fz, 0, 0, 0, false);
        const vIn  = pbrPart(boxGeo(0.045, vh * 0.84, 0.044), magmaCore, 0, 0, fz, 0, 0, 0, false);
        vOut.userData.lamp = vIn.userData.lamp = true;
        seg.add(vOut, vIn);
      }
      g.add(seg);
    }
    // 顶部冲天弯龙角尖峰（左右双主角尖 y ~ 5.56）
    g.add(
      pbrPart(coneGeo(0.32, 0.96, 6), basaltEdge, dir * 0.58, 5.14, 0, 0, 0, -dir * 0.16),
      // 侧翼斜伸副龙刺（强化黑龙双角剪影！）
      pbrPart(coneGeo(0.28, 1.18, 6), basaltEdge, dir * 2.84, 3.24, 0, 0, 0, -dir * 0.46),
      pbrPart(coneGeo(0.20, 0.78, 5), basaltMid,  dir * 2.74, 2.26, 0, 0, 0, -dir * 0.58)
    );
  }

  // 3) 拱顶黑曜拱心冠桥 + Wave 55 鎏金黑曜拱心楔石符文列 + 中央三叉王冠尖峰（总高严控 ~5.64，零增高）
  g.add(
    pbrPart(boxGeo(1.76, 0.48, 0.74), basaltMid,  0, 4.54, 0),
    pbrPart(boxGeo(1.94, 0.12, 0.82), basaltEdge, 0, 4.82, 0, 0, 0, 0, false),
    pbrPart(boxGeo(1.88, 0.05, 0.84), goldMat,    0, 4.90, 0, 0, 0, 0, false),
    pbrPart(coneGeo(0.26, 0.76, 4), basaltEdge, 0, 5.26, 0, 0, Math.PI / 4, 0),
    // 拱心雕花楔石框座（Gilded-obsidian voussoir keystone housing，严控 y <= 4.90）
    pbrPart(boxGeo(0.42, 0.54, 0.80), basaltEdge, 0, 4.54, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.46, 0.045, 0.84), goldMat,   0, 4.82, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.46, 0.045, 0.84), goldMat,   0, 4.28, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.052, 0.48, 0.82), goldMat, -0.22, 4.54, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.052, 0.48, 0.82), goldMat,  0.22, 4.54, 0, 0, 0, 0, false)
  );
  // 前后双面拱心熔核主晶 + 左右 4 组鎏金拱券楔石炽燃符文（Archway voussoir keystone runes）
  for (const fz of [1, -1]) {
    const archGem  = pbrPart(octGeo(0.18), magmaOuter, 0, 4.56, fz * 0.40, 0, 0, 0, false);
    const archCore = pbrPart(octGeo(0.10), magmaCore,  0, 4.56, fz * 0.44, 0, 0.4, 0, false);
    archGem.userData.lamp = archCore.userData.lamp = true;
    g.add(archGem, archCore);
    for (const vx of [-0.68, -0.44, 0.44, 0.68]) {
      g.add(
        pbrPart(boxGeo(0.18, 0.34, 0.058), basaltEdge, vx, 4.54, fz * 0.382, 0, 0, 0, false),
        pbrPart(boxGeo(0.19, 0.036, 0.068), goldMat,   vx, 4.72, fz * 0.388, 0, 0, 0, false),
        pbrPart(boxGeo(0.19, 0.036, 0.068), goldMat,   vx, 4.36, fz * 0.388, 0, 0, 0, false)
      );
      const rOut = pbrPart(boxGeo(0.038, 0.20, 0.032), magmaOuter, vx, 4.54, fz * 0.415, 0, 0, 0, false);
      const rIn  = pbrPart(boxGeo(0.018, 0.14, 0.042), magmaCore,  vx, 4.54, fz * 0.420, 0, 0, 0, false);
      rOut.userData.lamp = rIn.userData.lamp = true;
      g.add(rOut, rIn);
    }
  }

  // 4) 拱门中央锻铁重链 + 炽燃熔锻链扣 + Wave 55 炽燃余烬锁链勋章（Ember chain medallions）+ 悬吊熔核火球 (userData.coreOrb)
  const addGlowingShackle = (sx, sy, sz, rotY = 0, rotZ = 0) => {
    const shG = new THREE.Group();
    shG.position.set(sx, sy, sz);
    shG.rotation.set(0, rotY, rotZ);
    shG.add(
      pbrPart(boxGeo(0.135, 0.088, 0.135), ironMat, 0, 0, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.088, 0.022, 6, 12), ironMat, 0, 0, 0, 0, 0, 0, false)
    );
    const emberRing = pbrPart(torusGeo(0.068, 0.014, 5, 10), magmaOuter, 0, 0, 0, 0, Math.PI / 2, 0, false);
    const pinF = pbrPart(octGeo(0.036), magmaCore, 0, 0,  0.072, 0, 0, 0, false);
    const pinB = pbrPart(octGeo(0.036), magmaCore, 0, 0, -0.072, 0, 0, 0, false);
    emberRing.userData.lamp = pinF.userData.lamp = pinB.userData.lamp = true;
    shG.add(emberRing, pinF, pinB);
    g.add(shG);
  };
  const addEmberMedallion = (mx, my, mz, sc = 1) => {
    const medG = new THREE.Group();
    medG.position.set(mx, my, mz);
    medG.scale.setScalar(sc);
    medG.add(
      pbrPart(cylGeo(0.16, 0.16, 0.072, 8), ironMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.164, 0.022, 6, 12), goldMat, 0, 0, 0, 0, 0, 0, false)
    );
    const eRingF = pbrPart(torusGeo(0.112, 0.016, 5, 10), magmaOuter, 0, 0,  0.036, 0, 0, 0, false);
    const eRingB = pbrPart(torusGeo(0.112, 0.016, 5, 10), magmaOuter, 0, 0, -0.036, 0, 0, 0, false);
    const eBossF = pbrPart(octGeo(0.058), magmaCore, 0, 0,  0.056, 0, 0, 0, false);
    const eBossB = pbrPart(octGeo(0.058), magmaCore, 0, 0, -0.056, 0, 0, 0, false);
    eRingF.userData.lamp = eRingB.userData.lamp = eBossF.userData.lamp = eBossB.userData.lamp = true;
    medG.add(eRingF, eRingB, eBossF, eBossB);
    g.add(medG);
  };
  g.add(
    pbrPart(cylGeo(0.036, 0.036, 0.92, 6), ironMat, 0, 3.92, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.075, 0.020, 5, 10), ironMat, 0, 4.22, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.075, 0.020, 5, 10), ironMat, 0, 3.92, 0, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.075, 0.020, 5, 10), ironMat, 0, 3.62, 0, 0, 0, 0, false)
  );
  addGlowingShackle(0, 4.28, 0, 0, 0);
  addEmberMedallion(0, 4.26, 0, 1.06);
  addGlowingShackle(0, 3.55, 0, Math.PI / 2, 0);
  // 两侧斜拉稳定铁链与 3 组炽燃锻铁链扣 + 龙角锚点余烬锁链勋章（从龙角内壁 (±1.34, 4.02) 斜牵至火球护环 (±0.44, 3.24)）
  for (const dir of [-1, 1]) {
    g.add(pbrPart(cylGeo(0.026, 0.026, 1.18, 6), ironMat, dir * 0.88, 3.62, 0, 0, 0, -dir * 0.84, false));
    addGlowingShackle(dir * 1.24, 3.94, 0, 0, -dir * 0.84);
    addEmberMedallion(dir * 1.24, 3.94, 0, 0.92);
    addGlowingShackle(dir * 0.88, 3.62, 0, Math.PI / 2, -dir * 0.84);
    addEmberMedallion(dir * 0.88, 3.62, 0, 0.72);
    addGlowingShackle(dir * 0.52, 3.30, 0, 0, -dir * 0.84);
  }
  const coreOrb = new THREE.Group();
  coreOrb.position.set(0, 3.04, 0);
  const orbOuter = pbrPart(sphGeo(0.32), magmaOuter, 0, 0, 0, 0, 0, 0, false);
  const orbInner = pbrPart(octGeo(0.22), magmaCore,  0, 0, 0, 0.4, 0.5, 0, false);
  orbOuter.userData.lamp = orbInner.userData.lamp = true;
  coreOrb.add(
    orbOuter, orbInner,
    pbrPart(torusGeo(0.43, 0.032, 6, 16), ironMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.43, 0.028, 6, 16), ironMat, 0, 0, 0, 0, 0, Math.PI / 4, false),
    pbrPart(torusGeo(0.43, 0.028, 6, 16), goldMat, 0, 0, 0, 0, Math.PI / 2, -Math.PI / 4, false)
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    coreOrb.add(pbrPart(octGeo(0.055), goldMat, Math.cos(a) * 0.45, 0, Math.sin(a) * 0.45, 0, 0, 0, false));
  }
  g.add(coreOrb);

  g.userData.dragonThroneArch = true;
  g.userData.coreOrb = coreOrb;
  return g;
}

/**
 * 博物馆级攻城重型橡木铁包防箭大盾（Siege Pavise Tower-Shield — 攻城方阵地掩体）
 * 防护面朝向 +X（斜向抵挡城墙箭雨），总高 ~1.45，精准贴地 y = 0
 * 5 条倒角橡木盾板 + 锻铁观测护眉罩/皇家十字鎏金铆钉阵 + 后撑橡木脚架与抓地锻铁锚钉靴 + 侧挂战箭束
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeSiegePaviseShieldModel() {
  const g = new THREE.Group();
  const oakMain   = P(0x9c6b40, { roughness: 0.76, metalness: 0.05, emissive: 0x3a2616, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
  const oakLight  = P(0xb28052, { roughness: 0.74, metalness: 0.05, emissive: 0x382516, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
  const ironMat   = P(0x6e7b8f, { roughness: 0.40, metalness: 0.46, emissive: 0x2a364a, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const royalBlue = P(0x2b68d6, { roughness: 0.50, metalness: 0.14, emissive: 0x183c82, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
  const goldMat   = P(0xf2c446, { roughness: 0.28, metalness: 0.66, emissive: 0x664400, emissiveIntensity: 0.26, envMapIntensity: 0.48 });
  const leather   = P(0x845232, { roughness: 0.74, metalness: 0.08, emissive: 0x3c2516, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
  const fletchRed = P(0xd0303a, { roughness: 0.60, metalness: 0.06, emissive: 0x5a181e, emissiveIntensity: 0.46, envMapIntensity: 0.44 });
  const birchMat  = P(0xdec89e, { roughness: 0.70, metalness: 0.04, emissive: 0x362e20, emissiveIntensity: 0.28, envMapIntensity: 0.42 });
  const lampCore  = P(0xffe696, { roughness: 0.20, metalness: 0.10, emissive: 0xffa828, emissiveIntensity: 1.05, envMapIntensity: 0.46 });

  // 1) 后倾 10.3°（rz = +0.18）的橡木重型防箭塔盾主体（底部铁靴严密贴地 y = 0，顶冠严控 ~1.45）
  const shieldGrp = new THREE.Group();
  shieldGrp.position.set(0.14, 0.04, 0);
  shieldGrp.rotation.z = 0.18;

  // 5 条交替木纹垂直橡木厚盾板 + 盾顶阶梯弧冠
  for (let pi = 0; pi < 5; pi++) {
    const pz = (pi - 2) * 0.172;
    const isOuter = pi === 0 || pi === 4;
    const pH = isOuter ? 1.24 : (pi === 2 ? 1.38 : 1.32);
    shieldGrp.add(pbrPart(boxGeo(0.085, pH, 0.162), pi % 2 === 0 ? oakMain : oakLight, 0, pH * 0.5, pz));
  }
  // 锻铁厚重外框包边（左右竖条 + 顶底护铁靴）与十字加强铁带
  shieldGrp.add(
    pbrPart(boxGeo(0.105, 1.26, 0.052), ironMat, 0, 0.63, -0.44),
    pbrPart(boxGeo(0.105, 1.26, 0.052), ironMat, 0, 0.63,  0.44),
    pbrPart(boxGeo(0.110, 0.055, 0.92), ironMat, 0, 0.028, 0),
    pbrPart(boxGeo(0.105, 0.052, 0.56), ironMat, 0, 1.38, 0, 0, 0, 0, false),
    // 3 道水平锻铁加强带 + 垂直中心铁脊
    pbrPart(boxGeo(0.102, 0.068, 0.88), ironMat, 0.01, 0.30, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.102, 0.068, 0.88), ironMat, 0.01, 0.72, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.102, 0.068, 0.82), ironMat, 0.01, 1.14, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.102, 1.32, 0.068), ironMat, 0.01, 0.68, 0, 0, 0, 0, false),
    // 鎏金侧框细线与底靴护金压边（零增高）
    pbrPart(boxGeo(0.022, 1.18, 0.020), goldMat, 0.056, 0.63, -0.44, 0, 0, 0, false),
    pbrPart(boxGeo(0.022, 1.18, 0.020), goldMat, 0.056, 0.63,  0.44, 0, 0, 0, false),
    pbrPart(boxGeo(0.024, 0.024, 0.88), goldMat, 0.058, 0.06, 0, 0, 0, 0, false)
  );
  // +X 防护面皇家蓝金纹章饰带、锻铁斜挑观测护眉板（Iron brow-guard plate）与中央十字鎏金盾心凸饰
  const paviseBand = pbrPart(boxGeo(0.026, 0.32, 0.84), royalBlue, 0.044, 0.72, 0, 0, 0, 0, false);
  shieldGrp.add(
    paviseBand,
    pbrPart(boxGeo(0.032, 0.028, 0.85), goldMat,  0.046, 0.88, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.032, 0.028, 0.85), goldMat,  0.046, 0.56, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.11, 0.13, 0.055, 8), ironMat, 0.062, 0.72, 0, 0, 0, -Math.PI / 2, false),
    pbrPart(torusGeo(0.126, 0.016, 6, 14), goldMat, 0.066, 0.72, 0, 0, Math.PI / 2, 0, false),
    pbrPart(octGeo(0.058), goldMat, 0.096, 0.72, 0, 0, 0, 0, false),
    // 上方弓手观察射击缝铁框 + 挑檐式斜倾锻铁护眉罩与两侧护颊肋板
    pbrPart(boxGeo(0.110, 0.14, 0.24), ironMat, 0.01, 1.14, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.145, 0.036, 0.34), ironMat, 0.084, 1.225, 0, 0, 0, -0.34, false),
    pbrPart(boxGeo(0.024, 0.018, 0.35), goldMat, 0.150, 1.202, 0, 0, 0, -0.34, false),
    pbrPart(boxGeo(0.092, 0.072, 0.024), ironMat, 0.070, 1.190, -0.156, 0, 0, 0, false),
    pbrPart(boxGeo(0.092, 0.072, 0.024), ironMat, 0.070, 1.190,  0.156, 0, 0, 0, false)
  );
  // 皇家十字鎏金铆钉阵（Royal gilded cross-boss rivet array：中轴 + 横带 12 枚精细金铆钉 + 四角框钉）
  for (const ry of [0.34, 0.44, 0.54, 0.90, 1.00, 1.08]) {
    shieldGrp.add(pbrPart(octGeo(0.020), goldMat, 0.066, ry, 0, 0, 0, 0, false));
  }
  for (const rz of [-0.35, -0.26, -0.17, 0.17, 0.26, 0.35]) {
    shieldGrp.add(pbrPart(octGeo(0.020), goldMat, 0.066, 0.72, rz, 0, 0, 0, false));
  }
  for (const rz of [-0.34, 0.34]) {
    for (const ry of [0.30, 1.14]) {
      shieldGrp.add(pbrPart(octGeo(0.024), goldMat, 0.064, ry, rz, 0, 0, 0, false));
    }
  }
  g.add(shieldGrp);

  // 2) 底部左右铁靴接地垫片 + 3 枚前缘破土铁齿（保证 minY === 0.000 严密贴地！）+ 后侧斜撑橡木脚架与锻铁抓地锚钉靴
  g.add(
    pbrPart(boxGeo(0.14, 0.06, 0.90), ironMat, 0.15, 0.03, 0)
  );
  for (const fz of [-0.36, 0, 0.36]) {
    g.add(
      pbrPart(boxGeo(0.065, 0.056, 0.048), ironMat, 0.23, 0.028, fz, 0, 0, 0, false),
      pbrPart(octGeo(0.018), goldMat, 0.24, 0.062, fz, 0, 0, 0, false)
    );
  }
  for (const sz of [-0.26, 0.26]) {
    g.add(
      // 从盾背后侧 (-0.02, 1.00) 斜撑至地面木桩 (-0.54, 0.06)
      pbrPart(boxGeo(0.075, 1.08, 0.075), oakMain, -0.28, 0.52, sz, 0, 0, -0.50),
      pbrPart(boxGeo(0.22, 0.08, 0.16), ironMat, -0.56, 0.04, sz),
      // 橡木脚架下端锻铁包靴套箍与铆钉
      pbrPart(boxGeo(0.102, 0.12, 0.102), ironMat, -0.50, 0.12, sz, 0, 0, -0.50, false),
      pbrPart(octGeo(0.018), goldMat, -0.50, 0.12, sz + (sz > 0 ? 0.056 : -0.056), 0, 0, 0, false)
    );
    // 每只后撑脚靴配双枚抓地锻铁锚桩钉（Forged-iron foot spikes，底端精确平齐 minY === 0.000！）
    for (const [sx, sdz] of [[-0.635, -0.044], [-0.495, 0.044]]) {
      g.add(
        pbrPart(cylGeo(0.021, 0.014, 0.15, 6), ironMat, sx, 0.075, sz + sdz, 0, 0, 0, false),
        pbrPart(torusGeo(0.026, 0.008, 5, 10), ironMat, sx, 0.145, sz + sdz, Math.PI / 2, 0, 0, false),
        pbrPart(coneGeo(0.027, 0.042, 4), goldMat, sx, 0.170, sz + sdz, 0, Math.PI / 4, 0, false)
      );
    }
  }
  g.add(pbrPart(boxGeo(0.065, 0.065, 0.60), oakLight, -0.34, 0.42, 0, 0, 0, 0, false));

  // 3) 盾后侧挂皮革战箭筒与 6 支红羽白杆重箭束（Side arrow-bundle quiver rack）
  const qGrp = new THREE.Group();
  qGrp.position.set(-0.14, 0.48, 0.44);
  qGrp.rotation.set(0.08, 0, 0.18);
  qGrp.add(
    pbrPart(cylGeo(0.086, 0.072, 0.46, 8), leather, 0, 0, 0),
    pbrPart(torusGeo(0.086, 0.014, 5, 12), goldMat, 0, 0.21, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.076, 0.014, 5, 12), ironMat, 0, -0.14, 0, Math.PI / 2, 0, 0, false)
  );
  for (let ai = 0; ai < 6; ai++) {
    const aa = (ai / 6) * Math.PI * 2;
    const ax = Math.cos(aa) * 0.036, az = Math.sin(aa) * 0.036;
    qGrp.add(
      pbrPart(cylGeo(0.009, 0.009, 0.34, 5), birchMat, ax, 0.34, az, az * 2.4, 0, -ax * 2.4, false),
      pbrPart(coneGeo(0.022, 0.085, 4), ai % 2 === 0 ? fletchRed : goldMat, ax * 1.45, 0.49, az * 1.45, az * 2.4, 0, -ax * 2.4, false)
    );
  }
  g.add(qGrp);
  // Wave 81：盾后左侧攻城挂钩暖光黄铜战灯（与右侧箭筒对称平衡，点亮黄昏/午夜攻城防线，100% cachedGeo，minY = 0）
  const pLan = new THREE.Group();
  pLan.position.set(-0.14, 0.72, -0.44);
  pLan.add(
    pbrPart(boxGeo(0.032, 0.030, 0.11), ironMat, 0, 0.068, 0.03, 0, 0, 0, false),
    pbrPart(coneGeo(0.056, 0.044, 6), goldMat, 0, 0.034, -0.02, 0, 0, 0, false),
    pbrPart(torusGeo(0.048, 0.008, 5, 10), goldMat, 0, 0.012, -0.02, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.040, 0.008, 5, 10), goldMat, 0, -0.048, -0.02, Math.PI / 2, 0, 0, false),
    pbrPart(coneGeo(0.038, 0.032, 6), goldMat, 0, -0.070, -0.02, Math.PI, 0, 0, false)
  );
  const pLanCore = pbrPart(octGeo(0.044), lampCore, 0, -0.018, -0.02, 0, 0, 0, false);
  pLanCore.userData.lamp = true;
  pLan.add(pLanCore);
  g.add(pLan);

  g.userData.siegePavise = true;
  _attachCbSync(paviseBand, g, [
    { mat: royalBlue, stdCol: 0x2b68d6, cbCol: 0x56b4e9, stdEm: 0x183c82, cbEm: 0x1a547c },
    { mat: fletchRed, stdCol: 0xd0303a, cbCol: 0xd55e00, stdEm: 0x5a181e, cbEm: 0x662800 },
  ]);
  return g;
}

/**
 * 博物馆级战场战术符文浮晶（Battlefield Tactical Rune Crystal — power / heal / mana 符文格悬浮核心）
 * 以原点为中心对称（y ∈ [-0.38, +0.38]，总高 ~0.76），可直接替换战场符文格单八面体悬浮旋转！
 * @param {number} [colorHex=0xfde047] 符文晶石色（力量金 0xfde047 / 圣愈翠 0x4ade80 / 魔源湛蓝 0x38bdf8）
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeBattleRuneCrystalModel(colorHex = 0xfde047) {
  const g = new THREE.Group();
  const baseCol = new THREE.Color(colorHex);
  const coreCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.62);

  const crystalMat = P(colorHex, {
    roughness: 0.18, metalness: 0.16,
    emissive: colorHex, emissiveIntensity: 0.94,
    envMapIntensity: 0.48,
  });
  const coreMat = P(coreCol.getHex(), {
    roughness: 0.14, metalness: 0.10,
    emissive: coreCol.getHex(), emissiveIntensity: 1.24,
    envMapIntensity: 0.48,
  });
  const goldFiligree = P(0xf2c246, {
    roughness: 0.24, metalness: 0.72,
    emissive: 0x6a4600, emissiveIntensity: 0.24,
    envMapIntensity: 0.48,
  });

  // 1) 双尖修长切面秘法主晶 + 炽亮白金内芯（主晶高 0.650）
  const mainPrism = pbrPart(octGeo(0.145), crystalMat, 0, 0, 0, 0, 0, 0, false);
  mainPrism.scale.set(0.86, 2.24, 0.86);
  const innerCore = pbrPart(octGeo(0.088), coreMat, 0, 0, 0, 0, Math.PI / 4, 0, false);
  innerCore.scale.set(0.74, 1.88, 0.74);
  mainPrism.userData.lamp = innerCore.userData.lamp = true;
  g.add(mainPrism, innerCore);

  // 1b) 上下两极精致鎏金冠顶尖饰（Delicate gilded crown tip finials）
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(torusGeo(0.044, 0.0085, 6, 12), goldFiligree, 0, dir * 0.275, 0, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.022, 0.078, 6), goldFiligree, 0, dir * 0.335, 0, dir > 0 ? 0 : Math.PI, 0, 0, false)
    );
    for (let pi = 0; pi < 4; pi++) {
      const pa = (pi / 4) * Math.PI * 2 + Math.PI / 4;
      const prong = pbrPart(
        boxGeo(0.011, 0.052, 0.011),
        goldFiligree,
        Math.cos(pa) * 0.040, dir * 0.292, Math.sin(pa) * 0.040,
        0, -pa, dir * 0.34, false
      );
      g.add(prong);
    }
    const tipSpark = pbrPart(octGeo(0.016), coreMat, 0, dir * 0.376, 0, 0, 0, 0, false);
    tipSpark.userData.lamp = true;
    g.add(tipSpark);
  }

  // 2) 中央鎏金束腰镶爪环 + 上下渐收鎏金晶座镶爪箍与四向立体护晶金爪（Gilded crystal-socket clasps）
  g.add(
    pbrPart(torusGeo(0.132, 0.014, 6, 12), goldFiligree, 0, 0, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.104, 0.011, 6, 14), goldFiligree, 0,  0.118, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.104, 0.011, 6, 14), goldFiligree, 0, -0.118, 0, Math.PI / 2, 0, 0, false)
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const cGrp = new THREE.Group();
    cGrp.rotation.y = a;
    cGrp.add(
      pbrPart(octGeo(0.022), goldFiligree, 0.135, 0, 0, 0, 0, 0, false),
      // 紧贴棱晶四脊的上下抱合护晶金爪
      pbrPart(boxGeo(0.018, 0.125, 0.020), goldFiligree, 0.118,  0.062, 0, 0, 0,  0.22, false),
      pbrPart(boxGeo(0.018, 0.125, 0.020), goldFiligree, 0.118, -0.062, 0, 0, 0, -0.22, false),
      pbrPart(coneGeo(0.015, 0.044, 4),    goldFiligree, 0.095,  0.142, 0, 0, 0,  0.46, false),
      pbrPart(coneGeo(0.015, 0.044, 4),    goldFiligree, 0.095, -0.142, 0, Math.PI, 0, 0.46, false)
    );
    const uRiv = pbrPart(octGeo(0.015), coreMat, 0.108,  0.118, 0, 0, 0, 0, false);
    const dRiv = pbrPart(octGeo(0.015), coreMat, 0.108, -0.118, 0, 0, 0, 0, false);
    uRiv.userData.lamp = dRiv.userData.lamp = true;
    cGrp.add(uRiv, dRiv);
    g.add(cGrp);
  }

  // 3) 三道纤细斜交鎏金花丝圣光弧环 + 环内双微雕菱晶符文星尘（Twin orbiting micro-diamond rune specks）
  const arcSpecs = [
    [0.240, 0.012, Math.PI * 1.48,  0.58,  0.22,  0.42],
    [0.212, 0.011, Math.PI * 1.40, -0.64,  1.15, -0.36],
    [0.186, 0.010, Math.PI * 1.32,  1.08, -0.74,  0.66],
  ];
  for (const [r, t, arc, rx, ry, rz] of arcSpecs) {
    const aGrp = new THREE.Group();
    aGrp.rotation.set(rx, ry, rz);
    aGrp.add(pbrPart(torusGeo(r, t, 5, 18, arc), goldFiligree, 0, 0, 0, 0, 0, 0, false));
    // 弧环两端璀璨星芒微珠
    const b0 = pbrPart(octGeo(0.020), coreMat, r, 0, 0, 0, 0, 0, false);
    const b1 = pbrPart(octGeo(0.020), coreMat, Math.cos(arc) * r, Math.sin(arc) * r, 0, 0, 0, 0, false);
    b0.userData.lamp = b1.userData.lamp = true;
    aGrp.add(b0, b1);
    // 环内双枚微雕悬浮符文菱晶星尘（orbiting inside each filigree halo）+ Wave 66 第三微光星尘与金花丝托环
    const sr = r * 0.78;
    for (const [sa, sz] of [[arc * 0.28, 0.028], [arc * 0.64, -0.028], [arc * 0.92, 0.018]]) {
      const sx = Math.cos(sa) * sr, sy = Math.sin(sa) * sr;
      const speck = pbrPart(octGeo(0.017), coreMat, sx, sy, sz, 0.4, 0.6, 0, false);
      speck.userData.lamp = true;
      aGrp.add(
        speck,
        pbrPart(torusGeo(0.024, 0.0045, 4, 8), goldFiligree, sx, sy, sz, Math.PI / 3, sa, 0, false)
      );
    }
    g.add(aGrp);
  }
  // Wave 66 四向赤道鎏金花丝晶冠微饰（68m -> 78m，严格保持 ±0.392 晶簇包络不变）
  for (let ei = 0; ei < 4; ei++) {
    const ea = (ei / 4) * Math.PI * 2 + Math.PI / 4;
    const ex = Math.cos(ea) * 0.148, ez = Math.sin(ea) * 0.148;
    const eGem = pbrPart(octGeo(0.018), coreMat, ex, 0, ez, 0, ea, 0, false);
    eGem.userData.lamp = true;
    g.add(eGem);
  }

  g.userData.runeCrystal = true;
  g.userData.colorHex = colorHex;
  const cbRuneHex = colorHex === 0x4ade80 ? 0x009e73 : (colorHex === 0x38bdf8 ? 0x56b4e9 : (colorHex === 0xfde047 ? 0xf0e442 : colorHex));
  if (cbRuneHex !== colorHex) {
    const cbCoreHex = new THREE.Color(cbRuneHex).lerp(new THREE.Color(0xffffff), 0.62).getHex();
    _attachCbSync(mainPrism, g, [
      { mat: crystalMat, stdCol: colorHex, cbCol: cbRuneHex, stdEm: colorHex, cbEm: cbRuneHex },
      { mat: coreMat,    stdCol: coreCol.getHex(), cbCol: cbCoreHex, stdEm: coreCol.getHex(), cbEm: cbCoreHex },
    ]);
  }
  return g;
}

/**
 * 博物馆级远山皇家石砌王城剪影（Distant Citadel Backdrop — 草原战场北岭远景天际线）
 * 正面朝向 +Z，总高 ~6.22，总宽 ~7.20 (X轴)，精准贴地 y = 0
 * 阶梯山岩城堡幕墙 + 铁栅城门拱廓 + 四塔鎏金悬旗横杆 + 主堡哥特花窗暖光竖棂 (userData.lamp) + 迎风顶旗 (userData.flag)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeDistantCitadelBackdropModel() {
  const g = new THREE.Group();
  const hillStone   = P(0x989d8b, { roughness: 0.90, metalness: 0.04, emissive: 0x242828, emissiveIntensity: 0.28, envMapIntensity: 0.38 });
  const stoneWall   = P(0xcac2b2, { roughness: 0.82, metalness: 0.05, emissive: 0x282a30, emissiveIntensity: 0.26, envMapIntensity: 0.42 });
  const stoneTrim   = P(0xdfd8c9, { roughness: 0.76, metalness: 0.06, emissive: 0x26282e, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
  const azureSlate  = P(0x2c5eab, { roughness: 0.56, metalness: 0.16, emissive: 0x18305a, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
  const azureDark   = P(0x244e92, { roughness: 0.58, metalness: 0.14, emissive: 0x162a50, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
  const ironMat     = P(0x556074, { roughness: 0.38, metalness: 0.52, emissive: 0x1b2332, emissiveIntensity: 0.22, envMapIntensity: 0.46 });
  const gateDark    = P(0x5c4d3e, { roughness: 0.86, emissive: 0x422810, emissiveIntensity: 0.40, envMapIntensity: 0.38 });
  const goldMat     = P(0xf0c244, { roughness: 0.28, metalness: 0.66, emissive: 0x604000, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const winGlow     = P(0xffe08a, { roughness: 0.24, metalness: 0.06, emissive: 0xffa62e, emissiveIntensity: 1.18, envMapIntensity: 0.46 });
  const bannerMat   = P(0x2563eb, { roughness: 0.58, metalness: 0.08, emissive: 0x0b2258, emissiveIntensity: 0.18, envMapIntensity: 0.44, side: THREE.DoubleSide });

  // 1) 阶梯山岭石基台、倒角托座线脚与外城城垣（总宽 7.20，精准贴地 y = 0，零增高）
  g.add(
    pbrPart(boxGeo(7.20, 0.54, 3.00), hillStone, 0, 0.27, 0),
    pbrPart(boxGeo(6.84, 0.12, 2.84), stoneWall, 0, 0.54, 0, 0, 0, 0, false),
    pbrPart(boxGeo(6.48, 0.24, 2.66), stoneTrim, 0, 0.66, 0, 0, 0, 0, false),
    pbrPart(boxGeo(5.96, 1.66, 2.28), stoneWall, 0, 1.56, 0),
    pbrPart(boxGeo(6.14, 0.16, 2.44), stoneTrim, 0, 2.44, 0),
    pbrPart(boxGeo(6.18, 0.05, 2.48), goldMat,   0, 2.54, 0, 0, 0, 0, false)
  );
  // 外城前墙 7 块城垛 + 4 根石扶壁 + 石砌城门拱廓与锻铁吊闸栅肋（Stone gatehouse portcullis ribs）
  for (let i = -3; i <= 3; i++) {
    g.add(
      pbrPart(boxGeo(0.46, 0.28, 0.26), stoneWall, i * 0.82, 2.68, 1.06),
      pbrPart(boxGeo(0.52, 0.06, 0.30), stoneTrim, i * 0.82, 2.84, 1.06, 0, 0, 0, false)
    );
  }
  for (const bx of [-2.05, -0.78, 0.78, 2.05]) {
    g.add(pbrPart(boxGeo(0.28, 1.62, 0.30), stoneTrim, bx, 1.54, 1.18));
  }
  g.add(
    pbrPart(boxGeo(0.98, 1.28, 0.24), stoneTrim, 0, 1.40, 1.16),
    pbrPart(boxGeo(1.06, 0.12, 0.28), stoneTrim, 0, 2.04, 1.18, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.18, 0.30), goldMat,   0, 2.04, 1.20, 0, 0, 0, false),
    pbrPart(boxGeo(0.64, 0.96, 0.24), gateDark,  0, 1.25, 1.18, 0, 0, 0, false)
  );
  // 城门锻铁纵横吊闸栅肋（5 根竖肋 + 3 根横肋 + 底部 5 枚铁闸齿）
  for (const rx of [-0.22, -0.11, 0, 0.11, 0.22]) {
    g.add(
      pbrPart(boxGeo(0.028, 0.90, 0.032), ironMat, rx, 1.27, 1.305, 0, 0, 0, false),
      pbrPart(coneGeo(0.022, 0.072, 4), ironMat, rx, 0.80, 1.305, Math.PI, Math.PI / 4, 0, false)
    );
  }
  for (const ry of [0.96, 1.24, 1.52]) {
    g.add(pbrPart(boxGeo(0.60, 0.028, 0.036), ironMat, 0, ry, 1.305, 0, 0, 0, false));
  }
  for (const gx of [-0.41, 0.41]) {
    g.add(pbrPart(octGeo(0.036), goldMat, gx, 1.48, 1.29, 0, 0, 0, false));
  }
  // 城门两侧暖光青铜火炬壁灯与檐口鎏金牙饰（Warm gatehouse sconces + cornice dentils）
  for (const sx of [-0.56, 0.56]) {
    const gLamp = pbrPart(octGeo(0.052), winGlow, sx, 1.62, 1.29, 0, 0.4, 0, false);
    gLamp.userData.lamp = true;
    g.add(
      pbrPart(boxGeo(0.06, 0.12, 0.08), ironMat, sx, 1.54, 1.26, 0, 0, 0, false),
      pbrPart(torusGeo(0.048, 0.011, 5, 10), goldMat, sx, 1.59, 1.29, Math.PI / 2, 0, 0, false),
      gLamp
    );
  }
  for (const dx of [-2.40, -1.60, -0.80, 0.80, 1.60, 2.40]) {
    g.add(pbrPart(boxGeo(0.14, 0.07, 0.08), goldMat, dx, 2.38, 1.23, 0, 0, 0, false));
  }

  // 2) 双外侧蔚蓝板岩尖顶角塔（x = ±2.92）+ 双内翼过渡哨楼（x = ±1.66），全配精细鎏金悬旗横杆与皇蓝燕尾旗
  const buildSpireTower = (tx, tz, rad, shaftH, spireH, darkRoof = false) => {
    const tG = new THREE.Group();
    tG.position.set(tx, 0, tz);
    const topY = 0.54 + shaftH;
    const apexY = topY + 0.24 + spireH;
    tG.add(
      pbrPart(cylGeo(rad * 1.10, rad * 1.24, 0.54, 8), hillStone, 0, 0.27, 0, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(rad * 0.94, rad * 1.04, shaftH, 8), stoneWall, 0, 0.54 + shaftH * 0.5, 0, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(rad * 1.12, rad * 0.98, 0.24, 8), stoneTrim, 0, topY + 0.12, 0, 0, Math.PI / 8, 0),
      pbrPart(torusGeo(rad * 1.10, 0.036, 6, 8), goldMat, 0, topY + 0.25, 0, Math.PI / 2, 0, Math.PI / 8, false),
      pbrPart(coneGeo(rad * 1.32, spireH, 8), darkRoof ? azureDark : azureSlate, 0, topY + 0.24 + spireH * 0.5, 0, 0, Math.PI / 8, 0),
      // 尖塔鎏金顶杆 + 精致鎏金悬旗横杆（Delicate gilded banner crossbar）与皇室蓝金燕尾悬旗
      pbrPart(cylGeo(0.018, 0.028, 0.36, 6), goldMat, 0, apexY + 0.16, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.078), goldMat, 0, apexY + 0.35, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.42, 0.026, 0.026), goldMat, 0, apexY + 0.20, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.026), goldMat, -0.21, apexY + 0.20, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.026), goldMat,  0.21, apexY + 0.20, 0, 0, 0, 0, false),
      pbrPart(planeGeo(0.28, 0.34), bannerMat, 0, apexY + 0.01, 0.018, 0, 0, 0, false),
      pbrPart(boxGeo(0.29, 0.024, 0.018), goldMat, 0, apexY + 0.17, 0.018, 0, 0, 0, false),
      pbrPart(boxGeo(0.29, 0.024, 0.018), goldMat, 0, apexY - 0.15, 0.018, 0, 0, 0, false)
    );
    // 塔身两层温暖 sunlit 哥特细棂小窗（userData.lamp = true）
    for (const wy of [topY - 0.65, topY - 1.55]) {
      if (wy < 1.1) continue;
      const wz = rad * 0.96;
      const w = pbrPart(boxGeo(0.18, 0.34, 0.08), winGlow, 0, wy, wz, 0, 0, 0, false);
      w.userData.lamp = true;
      tG.add(
        w,
        pbrPart(boxGeo(0.24, 0.036, 0.11), stoneTrim, 0, wy - 0.18, wz + 0.01, 0, 0, 0, false),
        pbrPart(boxGeo(0.022, 0.33, 0.022), goldMat,  0, wy, wz + 0.044, 0, 0, 0, false),
        pbrPart(boxGeo(0.18, 0.020, 0.022), goldMat,  0, wy + 0.02, wz + 0.044, 0, 0, 0, false)
      );
    }
    g.add(tG);
  };
  buildSpireTower(-2.92,  0.22, 0.54, 2.74, 1.58, false);
  buildSpireTower( 2.92,  0.22, 0.54, 2.74, 1.58, false);
  buildSpireTower(-1.66, -0.34, 0.44, 2.48, 1.28, true);
  buildSpireTower( 1.66, -0.34, 0.44, 2.48, 1.28, true);

  // 3) 中央宏伟山花王宫主堡 + 温暖阳光哥特尖拱花窗（精细竖棂与横棂）+ 蔚蓝四坡大屋顶 + 鎏金王冠顶旗（峰值严控 ~6.22）
  g.add(
    pbrPart(boxGeo(2.58, 2.32, 2.02), stoneWall, 0, 3.42, -0.10),
    pbrPart(boxGeo(2.78, 0.18, 2.20), stoneTrim, 0, 4.62, -0.10),
    pbrPart(boxGeo(2.84, 0.06, 2.26), goldMat,   0, 4.74, -0.10, 0, 0, 0, false),
    // 主堡双侧壁柱
    pbrPart(boxGeo(0.24, 2.26, 0.24), stoneTrim, -1.24, 3.42, 0.88),
    pbrPart(boxGeo(0.24, 2.26, 0.24), stoneTrim,  1.24, 3.42, 0.88),
    // 主堡陡坡蔚蓝大亭顶（底 4.74 -> 顶 5.84）+ 鎏金屋脊
    pbrPart(coneGeo(2.04, 1.12, 4), azureSlate, 0, 5.30, -0.10, 0, Math.PI / 4, 0),
    pbrPart(boxGeo(0.84, 0.10, 0.14), goldMat, 0, 5.82, -0.10, 0, 0, 0, false),
    pbrPart(cylGeo(0.028, 0.042, 0.46, 6), goldMat, 0, 6.02, -0.10, 0, 0, 0, false),
    pbrPart(octGeo(0.075), goldMat, 0, 6.22, -0.10, 0, 0, 0, false)
  );
  // 主堡正面 3 扇温暖阳光哥特尖拱花窗（精细哥特竖棂与暖光尖拱顶，userData.lamp = true）
  for (const wx of [-0.66, 0, 0.66]) {
    const hoodArch = pbrPart(coneGeo(0.22, 0.18, 4), stoneTrim, wx, 4.13, 0.92, 0, Math.PI / 4, 0, false);
    hoodArch.scale.set(1, 1, 0.26);
    const lancetTop = pbrPart(coneGeo(0.135, 0.13, 4), winGlow, wx, 4.05, 0.955, 0, Math.PI / 4, 0, false);
    lancetTop.scale.set(1, 1, 0.26);
    const kw = pbrPart(boxGeo(0.22, 0.50, 0.10), winGlow, wx, 3.74, 0.94, 0, 0, 0, false);
    const mullionGlow = pbrPart(octGeo(0.036), winGlow, wx, 3.96, 1.005, 0, 0, 0, false);
    lancetTop.userData.lamp = kw.userData.lamp = mullionGlow.userData.lamp = true;
    g.add(
      pbrPart(boxGeo(0.32, 0.62, 0.08), stoneTrim, wx, 3.74, 0.92, 0, 0, 0, false),
      pbrPart(boxGeo(0.36, 0.042, 0.12), goldMat,  wx, 3.42, 0.94, 0, 0, 0, false),
      hoodArch, kw, lancetTop, mullionGlow,
      // 哥特花窗精细鎏金竖棂 + 双道横棂（Gothic mullion strips）
      pbrPart(boxGeo(0.024, 0.52, 0.022), goldMat, wx, 3.76, 0.996, 0, 0, 0, false),
      pbrPart(boxGeo(0.22, 0.022, 0.022), goldMat, wx, 3.63, 0.996, 0, 0, 0, false),
      pbrPart(boxGeo(0.22, 0.022, 0.022), goldMat, wx, 3.85, 0.996, 0, 0, 0, false)
    );
  }
  // 主堡顶旗（userData.flag 供战斗主循环迎风轻摆）
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, 6.08, -0.10);
  const citadelMainFlag = pbrPart(planeGeo(0.74, 0.30), bannerMat, 0.38, 0, 0, 0, 0, 0, false);
  flagPivot.add(
    citadelMainFlag,
    pbrPart(boxGeo(0.74, 0.04, 0.016), goldMat, 0.38,  0.14, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.74, 0.04, 0.016), goldMat, 0.38, -0.14, 0, 0, 0, 0, false)
  );
  g.add(flagPivot);

  g.userData.distantCitadel = true;
  g.userData.flag = flagPivot;
  _attachCbSync(citadelMainFlag, g, [
    { mat: bannerMat,  stdCol: 0x2563eb, cbCol: 0x56b4e9, stdEm: 0x0b2258, cbEm: 0x164c72 },
    { mat: azureSlate, stdCol: 0x2c5eab, cbCol: 0x4ca6dc, stdEm: 0x18305a, cbEm: 0x18486e },
    { mat: azureDark,  stdCol: 0x244e92, cbCol: 0x3b8ec4, stdEm: 0x162a50, cbEm: 0x143e60 },
  ]);
  return g;
}

/**
 * 博物馆级战场围墙雕石界柱（Arena Perimeter Wall Pier — 全面升级 5 大战场围栏柱墩）
 * 总高严控 ~1.06，精准贴地 y = 0
 * @param {boolean} [isLava=false] false = 中世纪倒角石灰岩浮雕鎏金狮首徽与锻铁壁环柱 / true = 火山玄武岩炽燃熔岩符文徽与铁链余烬环柱
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeArenaPillarModel(isLava = false) {
  const g = new THREE.Group();
  const plinthMat = P(isLava ? 0x6b565c : 0xa39a8b, {
    roughness: 0.84, metalness: isLava ? 0.14 : 0.06,
    emissive: isLava ? 0x522418 : 0x24221e, emissiveIntensity: isLava ? 0.50 : 0.24,
    envMapIntensity: 0.42,
  });
  const shaftMat = P(isLava ? 0x7e686e : 0xc2b9a8, {
    roughness: 0.78, metalness: isLava ? 0.16 : 0.06,
    emissive: isLava ? 0x4a2016 : 0x22201c, emissiveIntensity: isLava ? 0.46 : 0.20,
    envMapIntensity: 0.44,
  });
  const capMat = P(isLava ? 0x947d82 : 0xd8d0c1, {
    roughness: 0.72, metalness: isLava ? 0.16 : 0.06,
    emissive: isLava ? 0x401c14 : 0x201e1a, emissiveIntensity: isLava ? 0.40 : 0.16,
    envMapIntensity: 0.44,
  });
  const brassMat = P(isLava ? 0xeaa93a : 0xf0c244, {
    roughness: 0.28, metalness: 0.66, emissive: 0x603f00, emissiveIntensity: 0.22, envMapIntensity: 0.48,
  });
  const ironMat = P(0x636f82, {
    roughness: 0.38, metalness: 0.50, emissive: 0x1d2534, emissiveIntensity: 0.22, envMapIntensity: 0.46,
  });

  // 1) 阶梯倒角石柱底台 + 精雕底缘线脚（精准贴地 minY = 0）
  g.add(
    pbrPart(boxGeo(0.56, 0.14, 0.56), plinthMat, 0, 0.07, 0),
    pbrPart(boxGeo(0.52, 0.030, 0.52), brassMat,  0, 0.146, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.48, 0.08, 0.48), capMat,    0, 0.18, 0, 0, 0, 0, false)
  );

  // 2) 八角削角主柱身 + 四角凸雕棱柱（Chamfered octagonal shaft）
  g.add(
    pbrPart(cylGeo(0.24, 0.26, 0.60, 8), shaftMat, 0, 0.52, 0, 0, Math.PI / 8, 0)
  );
  const emberMat = isLava
    ? P(0xff7424, { roughness: 0.24, metalness: 0.08, emissive: 0xf9500e, emissiveIntensity: 1.28, envMapIntensity: 0.46 })
    : null;
  const emberCore = isLava
    ? P(0xfff0a0, { roughness: 0.18, metalness: 0.06, emissive: 0xffd040, emissiveIntensity: 1.42, envMapIntensity: 0.46 })
    : null;

  for (const [px, pz] of [[-0.19, -0.19], [0.19, -0.19], [-0.19, 0.19], [0.19, 0.19]]) {
    g.add(pbrPart(boxGeo(0.085, 0.58, 0.085), capMat, px, 0.52, pz, 0, 0, 0, false));
    if (isLava) {
      const seam = pbrPart(boxGeo(0.022, 0.44, 0.022), emberMat, px * 1.20, 0.52, pz * 1.20, 0, 0, 0, false);
      seam.userData.lamp = true;
      g.add(seam);
    }
  }

  // 3) 阶梯柱头挑檐、鎏金檐口饰带与削角四面锥冠（总高严控 ~1.065 零增高）
  g.add(
    pbrPart(boxGeo(0.48, 0.07, 0.48), plinthMat, 0, 0.855, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.52, 0.026, 0.52), brassMat, 0, 0.896, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.56, 0.07, 0.56), capMat,    0, 0.925, 0),
    pbrPart(coneGeo(0.24, 0.11, 4),   capMat,    0, 1.015, 0, 0, Math.PI / 4, 0, false),
    pbrPart(octGeo(0.045),            brassMat,  0, 1.065, 0, 0, 0, 0, false)
  );
  for (const [cx, cz] of [[-0.24, -0.24], [0.24, -0.24], [-0.24, 0.24], [0.24, 0.24]]) {
    g.add(pbrPart(octGeo(0.018), brassMat, cx, 0.968, cz, 0, 0, 0, false));
  }

  // 4) 前后两面浮雕鎏金狮首圆徽 + 锻铁壁挂拉环 / 火山熔岩符文徽 + 铁链余烬环（userData.lamp = true）
  for (const dirZ of [-1, 1]) {
    const faceG = new THREE.Group();
    faceG.position.set(0, 0.56, dirZ * 0.236);
    if (dirZ < 0) faceG.rotation.y = Math.PI;
    if (!isLava) {
      // 浮雕鎏金狮首圆徽（Carved gilded lion-medallion boss：8 瓣狮鬃浮雕 + 立体狮首鼻梁 + 锻铁壁环与四角铆钉）
      faceG.add(
        pbrPart(cylGeo(0.114, 0.114, 0.026, 8), brassMat, 0, 0.04, 0, Math.PI / 2, Math.PI / 8, 0, false),
        pbrPart(torusGeo(0.112, 0.014, 6, 14),  brassMat, 0, 0.04, 0.012, 0, 0, 0, false),
        // 狮首主浮雕吻部、眉骨与双耳
        pbrPart(cylGeo(0.044, 0.056, 0.036, 6), brassMat, 0, 0.042, 0.018, Math.PI / 2, 0, 0, false),
        pbrPart(boxGeo(0.072, 0.022, 0.026),    brassMat, 0, 0.068, 0.024, 0, 0, 0, false),
        pbrPart(octGeo(0.022),                  brassMat, 0, 0.020, 0.034, 0, 0, 0, false),
        // 狮口锻铁挂环固定扣与厚重锻铁栓马环
        pbrPart(boxGeo(0.028, 0.034, 0.032),    ironMat,  0, -0.008, 0.024, 0, 0, 0, false),
        pbrPart(torusGeo(0.074, 0.016, 6, 14),  ironMat,  0, -0.066, 0.024, 0, 0, 0, false)
      );
      // 8 瓣放射状鎏金狮鬃浮雕块
      for (let mi = 0; mi < 8; mi++) {
        const ma = (mi / 8) * Math.PI * 2;
        faceG.add(pbrPart(
          boxGeo(0.024, 0.042, 0.016), brassMat,
          Math.cos(ma) * 0.088, 0.04 + Math.sin(ma) * 0.088, 0.015,
          0, 0, ma - Math.PI / 2, false
        ));
      }
      // 4 角鎏金铭钉
      for (const [rx, ry] of [[-0.098, 0.145], [0.098, 0.145], [-0.098, -0.065], [0.098, -0.065]]) {
        faceG.add(pbrPart(octGeo(0.016), brassMat, rx, ry, 0.008, 0, 0, 0, false));
      }
    } else {
      // 火山炽燃熔岩符文徽 + 铁链余烬环（Wave 64 升级：8 瓣放射状锻铁龙鳞浮雕 + 四角铆钉 + 熔岩符文核心，与石柱收藏级齐平）
      faceG.add(
        pbrPart(cylGeo(0.118, 0.118, 0.028, 8), ironMat,  0, 0.04, 0, Math.PI / 2, Math.PI / 8, 0, false),
        pbrPart(torusGeo(0.115, 0.015, 6, 14),  brassMat, 0, 0.04, 0.012, 0, 0, 0, false),
        pbrPart(torusGeo(0.076, 0.016, 6, 14),  ironMat,  0, -0.068, 0.024, 0, 0, 0, false)
      );
      for (let mi = 0; mi < 8; mi++) {
        const ma = (mi / 8) * Math.PI * 2;
        faceG.add(pbrPart(
          boxGeo(0.022, 0.040, 0.015), mi % 2 === 0 ? brassMat : ironMat,
          Math.cos(ma) * 0.092, 0.04 + Math.sin(ma) * 0.092, 0.014,
          0, 0, ma - Math.PI / 2, false
        ));
      }
      for (const [rx, ry] of [[-0.098, 0.145], [0.098, 0.145], [-0.098, -0.065], [0.098, -0.065]]) {
        faceG.add(pbrPart(octGeo(0.016), brassMat, rx, ry, 0.008, 0, 0, 0, false));
      }
      const rV = pbrPart(boxGeo(0.024, 0.155, 0.026), emberMat,  0, 0.04, 0.020, 0, 0, 0, false);
      const rH = pbrPart(boxGeo(0.135, 0.024, 0.022), emberMat,  0, 0.04, 0.020, 0, 0, 0, false);
      const gem = pbrPart(octGeo(0.048),              emberCore, 0, 0.04, 0.032, 0, 0.4, 0, false);
      const link1 = pbrPart(torusGeo(0.036, 0.011, 5, 10), emberMat,  0, -0.012, 0.028, 0, Math.PI / 2, 0, false);
      const link2 = pbrPart(octGeo(0.028),                 emberCore, 0, -0.142, 0.026, 0, 0, 0, false);
      rV.userData.lamp = rH.userData.lamp = gem.userData.lamp = link1.userData.lamp = link2.userData.lamp = true;
      faceG.add(rV, rH, gem, link1, link2);
    }
    g.add(faceG);
  }
  if (isLava) {
    // Wave 64 熔岩柱身双锻铁包箍 + 四角余烬檐钉（严控 maxY = 1.11 不变，minY = 0）
    g.add(
      pbrPart(torusGeo(0.256, 0.015, 5, 16), ironMat, 0, 0.28, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.244, 0.015, 5, 16), ironMat, 0, 0.76, 0, Math.PI / 2, 0, 0, false)
    );
    for (const [gx, gz] of [[-0.22, -0.22], [0.22, -0.22], [-0.22, 0.22], [0.22, 0.22]]) {
      const capEmber = pbrPart(octGeo(0.020), emberCore, gx, 0.858, gz, 0, 0.4, 0, false);
      capEmber.userData.lamp = true;
      g.add(capEmber);
    }
  } else {
    // Wave 65 石柱收藏级增丰（61m -> ~79m，与熔岩柱 73m 齐平超越，严控 minY=0, maxY=1.11 不变）：
    // 上下鎏金柱颈箍环 + 四角雕石柱头涡卷托臂 + 四向基台倒角压脚块 + 侧面鎏金桂冠饰环
    g.add(
      pbrPart(torusGeo(0.256, 0.014, 5, 16), brassMat, 0, 0.28, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.244, 0.014, 5, 16), brassMat, 0, 0.76, 0, Math.PI / 2, 0, 0, false)
    );
    for (const [cx, cz] of [[-0.21, -0.21], [0.21, -0.21], [-0.21, 0.21], [0.21, 0.21]]) {
      g.add(
        // 柱头四角雕石涡卷托臂 + 鎏金托珠
        pbrPart(boxGeo(0.075, 0.065, 0.075), capMat,   cx, 0.805, cz, 0, Math.PI / 4, 0, false),
        pbrPart(octGeo(0.020),               brassMat, cx * 1.12, 0.805, cz * 1.12, 0, 0, 0, false),
        // 底座四角倒角石护墩
        pbrPart(boxGeo(0.09, 0.07, 0.09),    plinthMat, cx * 1.16, 0.165, cz * 1.16, 0, Math.PI / 4, 0, false)
      );
    }
    for (const dirX of [-1, 1]) {
      g.add(
        pbrPart(torusGeo(0.066, 0.011, 5, 12), brassMat, dirX * 0.244, 0.54, 0, 0, Math.PI / 2, 0, false),
        pbrPart(octGeo(0.016), brassMat, dirX * 0.248, 0.65, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.016), brassMat, dirX * 0.248, 0.41, 0, 0, 0, 0, false)
      );
    }
  }

  // 5) 左右（±X）双侧面辅助锻铁系环与圆徽座（确保任意视角饱满细节！）
  for (const dirX of [-1, 1]) {
    const sideG = new THREE.Group();
    sideG.position.set(dirX * 0.236, 0.52, 0);
    sideG.rotation.y = dirX > 0 ? Math.PI / 2 : -Math.PI / 2;
    sideG.add(
      pbrPart(cylGeo(0.062, 0.062, 0.022, 8), brassMat, 0, 0.02, 0, Math.PI / 2, Math.PI / 8, 0, false),
      pbrPart(torusGeo(0.054, 0.013, 5, 12),  ironMat,  0, -0.042, 0.018, 0, 0, 0, false)
    );
    if (isLava) {
      const sGem = pbrPart(octGeo(0.030), emberCore, 0, 0.02, 0.018, 0, 0, 0, false);
      sGem.userData.lamp = true;
      sideG.add(sGem);
    } else {
      sideG.add(pbrPart(octGeo(0.024), brassMat, 0, 0.02, 0.016, 0, 0, 0, false));
    }
    g.add(sideG);
  }

  g.userData.arenaPillar = true;
  g.userData.isLava = !!isLava;
  return g;
}

/**
 * 博物馆级四大战场生态战术六角格障碍物（Battlefield Tactical Hex Obstacles）
 * 严格限定单六角格占地半径 r <= 0.68，总高 ~0.88–1.46，精准贴地 minY = 0
 * @param {'grass'|'forest'|'waste'|'dragon'} [biome='grass']
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48, dark < 18%)
 */
export function makeBattleObstacleModel(biome = 'grass') {
  const g = new THREE.Group();
  const key = (biome === 'forest' || biome === 'waste' || biome === 'dragon') ? biome : 'grass';

  if (key === 'grass') {
    // 1) 草原战场：苔藓花岗岩巨石簇 + 雕石路标碑 + 蕨类草簇与 3 朵暖色草花 (h ~ 1.08, r <= 0.65)
    const earthPad   = P(0x6d7d52, { roughness: 0.90, metalness: 0.02, emissive: 0x28321e, emissiveIntensity: 0.34, envMapIntensity: 0.38 });
    const granMain   = P(0x9ea29a, { roughness: 0.84, metalness: 0.05, emissive: 0x2c2e2c, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const granLight  = P(0xb8bcb2, { roughness: 0.78, metalness: 0.05, emissive: 0x2a2c2a, emissiveIntensity: 0.26, envMapIntensity: 0.44 });
    const markerStn  = P(0xcac2b2, { roughness: 0.78, metalness: 0.06, emissive: 0x2c2a24, emissiveIntensity: 0.26, envMapIntensity: 0.44 });
    const mossMat    = P(0x4e9248, { roughness: 0.84, metalness: 0.03, emissive: 0x224020, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
    const fernMat    = P(0x5ea64e, { roughness: 0.80, metalness: 0.03, emissive: 0x264422, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const goldMat    = P(0xf0c244, { roughness: 0.28, metalness: 0.66, emissive: 0x604000, emissiveIntensity: 0.20, envMapIntensity: 0.48 });
    const bloomGold  = P(0xffdf6b, { roughness: 0.56, metalness: 0.04, emissive: 0x705400, emissiveIntensity: 0.16, envMapIntensity: 0.44 });
    const bloomCoral = P(0xf47b6a, { roughness: 0.56, metalness: 0.04, emissive: 0x5c1f18, emissiveIntensity: 0.14, envMapIntensity: 0.44 });

    // 贴地苔藓石盘基垫（minY = 0, 严控 AABB maxR <= 0.63）
    g.add(pbrPart(cylGeo(0.50, 0.56, 0.10, 8), earthPad, 0, 0.05, 0, 0, 0, 0));
    // 主副花岗岩风化巨石簇 + 绿苔肩冠
    const b1 = pbrPart(dodecGeo(0.32), granMain, -0.13, 0.31, -0.02, 0.12, 0.4, -0.08);
    b1.scale.set(1.04, 0.90, 0.96);
    const b2 = pbrPart(dodecGeo(0.22), granLight, 0.22, 0.23, 0.16, -0.14, -0.5, 0.10);
    b2.scale.set(1.04, 0.82, 0.92);
    const b3 = pbrPart(dodecGeo(0.14), granMain, -0.30, 0.17, 0.21, 0.1, 0.8, 0.12);
    g.add(
      b1, b2, b3,
      pbrPart(boxGeo(0.28, 0.075, 0.25), mossMat, -0.14, 0.56, -0.02, 0.06, 0.3, 0.08, false),
      pbrPart(boxGeo(0.20, 0.065, 0.18), mossMat,  0.22, 0.38,  0.15, -0.08, -0.4, -0.06, false)
    );
    // 迷你雕石牧野路标碑（鎏金符文边框线脚 + 鎏金十字圣标 + 金顶饰，高 ~1.10）
    const markerG = new THREE.Group();
    markerG.position.set(0.16, 0.48, -0.15);
    markerG.rotation.set(0, -0.26, -0.04);
    markerG.add(
      pbrPart(boxGeo(0.24, 0.78, 0.16), markerStn, 0, 0, 0),
      pbrPart(boxGeo(0.29, 0.08, 0.21), granLight, 0, -0.35, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.28, 0.08, 0.20), granLight, 0,  0.41, 0, 0, 0, 0, false),
      // 鎏金石刻符文装饰带与细金线框（Gilded stone rune trim）
      pbrPart(boxGeo(0.295, 0.030, 0.215), goldMat, 0,  0.36, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.26,  0.024, 0.18),  goldMat, 0, -0.02, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.14, 0.16, 4),   granLight, 0,  0.52, 0, 0, Math.PI / 4, 0, false),
      pbrPart(octGeo(0.038),            goldMat,   0,  0.61, 0, 0, 0, 0, false),
      // 正面鎏金十字圣标与左右双竖符文边线 + Wave 64 背面鎏金符文带与石基倒角砌块（360°全视角饱满）
      pbrPart(boxGeo(0.12, 0.028, 0.03), goldMat,  0,     0.18, 0.082, 0, 0, 0, false),
      pbrPart(boxGeo(0.028, 0.16, 0.03), goldMat,  0,     0.18, 0.082, 0, 0, 0, false),
      pbrPart(boxGeo(0.018, 0.28, 0.02), goldMat, -0.088, 0.18, 0.080, 0, 0, 0, false),
      pbrPart(boxGeo(0.018, 0.28, 0.02), goldMat,  0.088, 0.18, 0.080, 0, 0, 0, false),
      pbrPart(boxGeo(0.12, 0.026, 0.026), goldMat, 0,     0.18, -0.082, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.15, 0.026), goldMat, 0,     0.18, -0.082, 0, 0, 0, false),
      pbrPart(boxGeo(0.32, 0.055, 0.24),  granMain, 0, -0.40, 0, 0, 0, 0, false)
    );
    g.add(markerG);
    // Wave 64 战场故事微雕：倚靠巨石的古旧皇家纹章圆盾与断刃铁剑 + 倒角条石块与苔藓厚垫（严守 minY=0, maxY<=1.129, r<=0.63）
    const relicIron   = P(0x768496, { roughness: 0.36, metalness: 0.56, emissive: 0x283446, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
    const relicShield = P(0x9a2828, { roughness: 0.60, metalness: 0.16, emissive: 0x4c1416, emissiveIntensity: 0.42, envMapIntensity: 0.44 });
    const relicLeather= P(0x785032, { roughness: 0.80, metalness: 0.06, emissive: 0x382414, emissiveIntensity: 0.38, envMapIntensity: 0.40 });
    const relicG = new THREE.Group();
    relicG.position.set(-0.22, 0.24, 0.22);
    relicG.rotation.set(-0.34, 0.42, 0.10);
    relicG.add(
      pbrPart(cylGeo(0.155, 0.155, 0.030, 12), relicShield, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.152, 0.018, 5, 14),   goldMat,     0, 0, 0.010, 0, 0, 0, false),
      pbrPart(octGeo(0.044),                   goldMat,     0, 0, 0.024, 0, 0.4, 0, false),
      pbrPart(boxGeo(0.022, 0.22, 0.014),      goldMat,     0, 0, 0.018, 0, 0, 0, false),
      pbrPart(boxGeo(0.22, 0.022, 0.014),      goldMat,     0, 0, 0.018, 0, 0, 0, false)
    );
    g.add(relicG);
    const swordRelic = new THREE.Group();
    swordRelic.position.set(0.04, 0.30, 0.18);
    swordRelic.rotation.set(0.18, -0.32, -0.44);
    swordRelic.add(
      pbrPart(boxGeo(0.038, 0.34, 0.014), relicIron,    0,  0.14, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.135, 0.026, 0.028), goldMat,     0, -0.02, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.016, 0.018, 0.11, 6), relicLeather, 0, -0.085, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.026),               goldMat,     0, -0.145, 0, 0, 0, 0, false)
    );
    g.add(swordRelic);
    // 阶梯倒角残垣砌石与多层苔藓草垫
    g.add(
      pbrPart(boxGeo(0.26, 0.10, 0.18), granLight, -0.32, 0.09, -0.18, 0,  0.46, 0, false),
      pbrPart(boxGeo(0.22, 0.04, 0.15), mossMat,   -0.32, 0.15, -0.18, 0,  0.46, 0, false),
      pbrPart(boxGeo(0.24, 0.09, 0.16), markerStn,  0.32, 0.085, 0.06, 0, -0.32, 0, false),
      pbrPart(boxGeo(0.20, 0.036, 0.13), mossMat,   0.32, 0.14,  0.06, 0, -0.32, 0, false),
      pbrPart(boxGeo(0.22, 0.06, 0.18), mossMat,   -0.06, 0.11, -0.32, 0,  0.22, 0, false),
      pbrPart(dodecGeo(0.092), granMain,  -0.06, 0.14, 0.36, 0.14, 0.3, 0.1, false),
      pbrPart(dodecGeo(0.078), granLight,  0.14, 0.12, -0.36, 0.10, -0.4, 0.08, false)
    );
    // 5 片舒展蕨类草叶 + 2 枚苔藓溪卵石 + 5 朵草原暖色野花（Wave 54 贴地微雕增丰，maxY 严格不变）
    g.add(
      pbrPart(dodecGeo(0.085), granLight,  0.36, 0.105, -0.02, 0.14,  0.70, 0.08, false),
      pbrPart(dodecGeo(0.072), granMain,  -0.34, 0.095, -0.22, 0.12, -0.55, 0.10, false)
    );
    const ferns = [
      [-0.32, 0.16,  0.12,  0.42,  0.80,  0.46],
      [-0.20, 0.18,  0.30,  0.54,  0.25,  0.22],
      [ 0.32, 0.16, -0.18, -0.40, -0.60, -0.48],
      [ 0.06, 0.16,  0.34,  0.58, -0.18, -0.12],
      [-0.08, 0.16, -0.32, -0.52,  0.30,  0.18],
      [ 0.24, 0.16,  0.30,  0.50, -0.45, -0.28],
      [-0.36, 0.16, -0.08, -0.38,  0.72,  0.36],
    ];
    for (const [fx, fy, fz, ax, ay, az] of ferns) {
      g.add(pbrPart(boxGeo(0.08, 0.28, 0.025), fernMat, fx, fy, fz, ax, ay, az, false));
    }
    const blooms = [
      [-0.28, 0.26,  0.34, bloomGold],
      [ 0.04, 0.28,  0.40, bloomCoral],
      [ 0.38, 0.26, -0.14, bloomGold],
      [-0.34, 0.25, -0.18, bloomCoral],
      [ 0.28, 0.24,  0.34, bloomGold],
    ];
    for (const [bx, by, bz, bMat] of blooms) {
      g.add(
        pbrPart(cylGeo(0.012, 0.014, 0.18, 5), fernMat, bx, by - 0.10, bz, 0, 0, 0, false),
        pbrPart(octGeo(0.052), bMat, bx, by, bz, 0.3, 0.5, 0, false)
      );
    }
    // Wave 66 草原/攻城障碍收藏级全覆（55m -> ~77m，严守 minY=0, maxY<=1.1290, r<=0.63）：
    // 斜插巨石旁的折断皇家军旗矛杆与蓝金残幡 + 路标石碑四角鎏金铆钉与倒角石栏块 + 苔藓野花微簇
    const bannerBlue = P(0x285ec0, { roughness: 0.54, metalness: 0.14, emissive: 0x0d224a, emissiveIntensity: 0.18, envMapIntensity: 0.44, side: THREE.DoubleSide });
    const spearG = new THREE.Group();
    spearG.position.set(-0.26, 0.46, -0.18);
    spearG.rotation.set(-0.18, 0.36, 0.24);
    spearG.add(
      pbrPart(cylGeo(0.015, 0.018, 0.74, 6), relicLeather, 0, 0, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.022, 0.022, 0.05, 6), goldMat,      0, 0.35, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.030, 0.13, 4),       relicIron,    0, 0.44, 0, 0, Math.PI / 4, 0, false),
      pbrPart(planeGeo(0.24, 0.13),          bannerBlue,   0.13, 0.26, 0, 0, 0.14, -0.12, false),
      pbrPart(boxGeo(0.24, 0.018, 0.010),    goldMat,      0.13, 0.32, 0, 0, 0.14, -0.12, false),
      pbrPart(boxGeo(0.24, 0.018, 0.010),    goldMat,      0.13, 0.20, 0, 0, 0.14, -0.12, false)
    );
    g.add(spearG);
    // 路标碑基四角鎏金铭钉 + 周边青石踏步砖、小卵石与草花簇
    for (const [rx, rz] of [[-0.14, -0.10], [0.14, -0.10], [-0.14, 0.10], [0.14, 0.10]]) {
      markerG.add(pbrPart(octGeo(0.018), goldMat, rx, -0.35, rz, 0, 0, 0, false));
    }
    g.add(
      pbrPart(boxGeo(0.20, 0.06, 0.15), granMain,  -0.14, 0.08,  0.40, 0,  0.22, 0, false),
      pbrPart(boxGeo(0.16, 0.03, 0.12), mossMat,   -0.14, 0.12,  0.40, 0,  0.22, 0, false),
      pbrPart(boxGeo(0.18, 0.06, 0.14), granLight,  0.34, 0.08, -0.26, 0, -0.52, 0, false),
      pbrPart(boxGeo(0.14, 0.03, 0.11), mossMat,    0.34, 0.12, -0.26, 0, -0.52, 0, false),
      pbrPart(dodecGeo(0.065), granLight,  0.18, 0.11,  0.38, 0.12,  0.6, 0.08, false),
      pbrPart(dodecGeo(0.058), granMain,  -0.40, 0.10,  0.14, 0.10, -0.4, 0.08, false),
      pbrPart(cylGeo(0.011, 0.013, 0.16, 5), fernMat, -0.18, 0.16, -0.38, 0.12, 0, 0.10, false),
      pbrPart(octGeo(0.044), bloomGold,  -0.17, 0.24, -0.38, 0.2, 0.4, 0, false),
      pbrPart(cylGeo(0.011, 0.013, 0.15, 5), fernMat,  0.38, 0.15,  0.16, -0.10, 0, -0.12, false),
      pbrPart(octGeo(0.042), bloomCoral,  0.39, 0.23,  0.16, 0.3, -0.5, 0, false),
      pbrPart(boxGeo(0.072, 0.24, 0.022), fernMat,  0.00, 0.16, -0.40, -0.48,  0.14,  0.12, false),
      pbrPart(boxGeo(0.072, 0.24, 0.022), fernMat,  0.38, 0.16,  0.22,  0.46, -0.68, -0.18, false)
    );
  } else if (key === 'forest') {
    // 2) 森林战场：深纹古橡倒木 + 淡木年轮切面 + 空心树节枯枝 + 苔藓垫 + 蕨叶 + 4 朵暖琥珀发光林菇 (h ~ 0.94, r <= 0.66)
    const forestPad  = P(0x526b44, { roughness: 0.90, metalness: 0.02, emissive: 0x283822, emissiveIntensity: 0.38, envMapIntensity: 0.38 });
    const barkMain   = P(0x7c5334, { roughness: 0.84, metalness: 0.04, emissive: 0x3e2a18, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
    const barkRidge  = P(0x966942, { roughness: 0.80, metalness: 0.04, emissive: 0x3e2a18, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
    const heartPale  = P(0xe4cea2, { roughness: 0.74, metalness: 0.03, emissive: 0x3a3022, emissiveIntensity: 0.28, envMapIntensity: 0.42 });
    const heartRing  = P(0xc09a64, { roughness: 0.78, metalness: 0.03, emissive: 0x3a2c1c, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
    const mossMat    = P(0x4b8f46, { roughness: 0.84, metalness: 0.03, emissive: 0x244222, emissiveIntensity: 0.38, envMapIntensity: 0.40 });
    const fernMat    = P(0x62a854, { roughness: 0.80, metalness: 0.03, emissive: 0x284624, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const stemMat    = P(0xefe4c8, { roughness: 0.76, metalness: 0.02, emissive: 0x383226, emissiveIntensity: 0.28, envMapIntensity: 0.42 });
    const mushAmber  = P(0xffa430, { roughness: 0.28, metalness: 0.06, emissive: 0xf57c14, emissiveIntensity: 1.18, envMapIntensity: 0.46 });
    const mushCore   = P(0xfff0a8, { roughness: 0.22, metalness: 0.04, emissive: 0xffd248, emissiveIntensity: 1.32, envMapIntensity: 0.46 });

    g.add(pbrPart(cylGeo(0.49, 0.56, 0.08, 8), forestPad, 0, 0.04, 0, 0, 0, 0));

    // 斜卧倒木主体组（长 0.86，严控单格 AABB 半径 maxR <= 0.63）
    const logGrp = new THREE.Group();
    logGrp.position.set(0, 0.27, 0);
    logGrp.rotation.y = 0.38;
    logGrp.add(
      pbrPart(cylGeo(0.20, 0.24, 0.84, 9), barkMain, 0, 0, 0, 0, 0, Math.PI / 2),
      // 淡色切面与同心年轮木纹
      pbrPart(cylGeo(0.17, 0.20, 0.86, 9), heartPale, 0, 0, 0, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.10, 0.12, 0.872, 8), heartRing, 0, 0, 0, 0, 0, Math.PI / 2, false),
      // 顶部向上斜伸的空心树节断枝（最高点 y ~ 0.92）
      pbrPart(cylGeo(0.085, 0.125, 0.56, 7), barkMain, -0.12, 0.34, -0.02, 0.06, 0, 0.24),
      pbrPart(torusGeo(0.078, 0.018, 5, 10), barkRidge, -0.18, 0.61, 0.00, Math.PI / 2 + 0.06, 0, 0.24, false),
      // 覆于倒木背脊的绒绿苔藓垫
      pbrPart(boxGeo(0.44, 0.08, 0.26), mossMat, 0.12, 0.21, 0.02, 0.08, 0.12, -0.06, false),
      pbrPart(boxGeo(0.24, 0.07, 0.22), mossMat, -0.22, 0.19, -0.04, -0.08, -0.10, 0.08, false)
    );
    // 5 条立体树皮棱脊
    for (let ri = 0; ri < 5; ri++) {
      const ra = -Math.PI * 0.42 + (ri / 4) * Math.PI * 0.84;
      logGrp.add(pbrPart(boxGeo(0.80, 0.040, 0.044), barkRidge, 0, Math.cos(ra) * 0.215, Math.sin(ra) * 0.215, ra, 0, 0, false));
    }
    g.add(logGrp);

    // 树旁苔藓溪石 + 6 片蕨类叶簇（Wave 54 森林微雕增丰，maxY 严格不变）
    g.add(
      pbrPart(dodecGeo(0.082), barkRidge, -0.36, 0.102, 0.10, 0.12,  0.60, 0.08, false),
      pbrPart(dodecGeo(0.070), mossMat,    0.38, 0.092, 0.12, 0.10, -0.45, 0.08, false)
    );
    for (const [fx, fz, ay] of [[-0.26, 0.34, 0.4], [0.28, 0.30, -0.5], [-0.30, -0.28, 2.4], [0.34, -0.24, -2.2], [-0.08, -0.36, 1.5], [0.12, 0.38, -0.2]]) {
      g.add(pbrPart(boxGeo(0.085, 0.28, 0.024), fernMat, fx, 0.16, fz, 0.48, ay, 0.18, false));
    }
    // 4 朵主荧光林菇 + 5 枚根畔微光琥珀孢子芽 + 倒木表皮双簇层叠琥珀木耳菌环（Layered mushroom rings on oak log, userData.lamp = true）
    const mushSpecs = [
      [ 0.12, 0.56,  0.04, 1.00],
      [ 0.26, 0.54,  0.12, 0.78],
      [-0.14, 0.18,  0.34, 0.92],
      [ 0.34, 0.16, -0.16, 0.82],
      [-0.22, 0.14,  0.26, 0.58],
      [-0.04, 0.15,  0.38, 0.54],
      [ 0.24, 0.14, -0.24, 0.56],
      [ 0.08, 0.15, -0.32, 0.50],
      [-0.34, 0.14,  0.02, 0.48],
    ];
    for (const [mx, my, mz, sc] of mushSpecs) {
      g.add(pbrPart(cylGeo(0.022 * sc, 0.032 * sc, 0.15 * sc, 6), stemMat, mx, my, mz, 0, 0, 0, false));
      const cap = pbrPart(coneGeo(0.095 * sc, 0.085 * sc, 8), mushAmber, mx, my + 0.09 * sc, mz, 0, 0, 0, false);
      const glow = pbrPart(octGeo(0.042 * sc), mushCore, mx, my + 0.06 * sc, mz, 0, 0.4, 0, false);
      cap.userData.lamp = glow.userData.lamp = true;
      g.add(cap, glow);
    }
    // 倒木侧壁两处三层阶梯伞状木耳菌环（Tiered shelf-fungi rings）
    const shelfSpecs = [
      [-0.24, 0.36, 0.20, 0.075], [-0.20, 0.42, 0.18, 0.058], [-0.17, 0.47, 0.16, 0.044],
      [ 0.22, 0.33, 0.16, 0.072], [ 0.26, 0.39, 0.14, 0.056], [ 0.28, 0.44, 0.12, 0.042],
    ];
    for (const [sx, sy, sz, sr] of shelfSpecs) {
      const sh = pbrPart(cylGeo(sr, sr * 0.72, 0.024, 8), mushAmber, sx, sy, sz, 0.12, sx * 2, 0, false);
      const rim = pbrPart(torusGeo(sr * 0.84, 0.008, 4, 10), mushCore, sx, sy + 0.010, sz, Math.PI / 2 + 0.12, 0, 0, false);
      sh.userData.lamp = rim.userData.lamp = true;
      g.add(sh, rim);
    }
    // Wave 65 森林倒木微雕增丰（60m -> ~78m，严守 minY=0, maxY<=0.9172, r<=0.63）：
    // 1) 嵌入苔垫的远古森林青苔符文石片（配淡翡翠发光林符）+ 4 根盘结断根 + 林地野花与倒木苔藓枕垫
    const sylvanStone = P(0x889488, { roughness: 0.82, metalness: 0.06, envMapIntensity: 0.42 });
    const sylvanRune  = P(0x6ef0b4, { roughness: 0.24, metalness: 0.08, emissive: 0x22c88a, emissiveIntensity: 1.15, envMapIntensity: 0.46 });
    const runeSlab = new THREE.Group();
    runeSlab.position.set(-0.28, 0.26, -0.26);
    runeSlab.rotation.set(0.10, 0.62, 0.14);
    runeSlab.add(
      pbrPart(boxGeo(0.22, 0.40, 0.09), sylvanStone, 0, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.20, 0.05, 0.10), mossMat,     0, 0.20, 0, 0, 0, 0, false)
    );
    const sGlyphV = pbrPart(boxGeo(0.022, 0.20, 0.020), sylvanRune, 0, 0.02, 0.046, 0, 0, 0, false);
    const sGlyphL = pbrPart(boxGeo(0.08,  0.020, 0.020), sylvanRune, -0.02, 0.05, 0.046, 0, 0, 0.52, false);
    const sGlyphR = pbrPart(boxGeo(0.08,  0.020, 0.020), sylvanRune,  0.02, -0.01, 0.046, 0, 0, -0.52, false);
    sGlyphV.userData.lamp = sGlyphL.userData.lamp = sGlyphR.userData.lamp = true;
    runeSlab.add(sGlyphV, sGlyphL, sGlyphR);
    g.add(runeSlab);
    // 盘结露地枯根爪 + 溪石苔枕 + 4 枝林间蕨叶小芽
    const rootSpurs = [
      [-0.36, 0.16,  0.22, 0.30,  0.52,  0.48],
      [ 0.36, 0.15, -0.18, 0.26, -0.46, -0.50],
      [ 0.26, 0.14,  0.30, 0.24,  0.80, -0.42],
      [-0.14, 0.15, -0.34, 0.26, -0.82,  0.40],
    ];
    for (const [rx, ry, rz, rl, ary, arz] of rootSpurs) {
      g.add(pbrPart(cylGeo(0.024, 0.046, rl, 6), barkMain, rx, ry, rz, 0.42, ary, arz, false));
    }
    g.add(
      pbrPart(dodecGeo(0.068), sylvanStone, 0.04, 0.10,  0.42, 0.12, 0.4, 0.08, false),
      pbrPart(dodecGeo(0.062), mossMat,    -0.06, 0.10, -0.40, 0.10, -0.3, 0.08, false),
      pbrPart(boxGeo(0.18, 0.055, 0.14), mossMat, -0.32, 0.11, -0.08, 0, 0.4, 0, false),
      pbrPart(boxGeo(0.16, 0.050, 0.13), mossMat,  0.32, 0.10,  0.08, 0, -0.3, 0, false),
      pbrPart(cylGeo(0.012, 0.014, 0.16, 5), fernMat, -0.06, 0.16,  0.42, 0.18, 0, 0.10, false),
      pbrPart(octGeo(0.036), mushCore, -0.05, 0.24, 0.43, 0.2, 0.5, 0, false),
      pbrPart(cylGeo(0.012, 0.014, 0.15, 5), fernMat,  0.38, 0.15,  0.02, -0.14, 0, -0.12, false),
      pbrPart(octGeo(0.034), mushCore,  0.39, 0.23, 0.02, 0.3, -0.4, 0, false)
    );
  } else if (key === 'waste') {
    // 3) 荒漠战场：风化砂岩柱鼓 + 青金鎏金檐边日轮石碑 + 沙丘石基台 (h ~ 1.18, r <= 0.63)
    const sandPlinth = P(0xc8a97a, { roughness: 0.88, metalness: 0.04, envMapIntensity: 0.40 });
    const sandMain   = P(0xddc294, { roughness: 0.84, metalness: 0.05, envMapIntensity: 0.42 });
    const sandLight  = P(0xecd6ad, { roughness: 0.78, metalness: 0.05, envMapIntensity: 0.44 });
    const sandCarve  = P(0xb79362, { roughness: 0.86, metalness: 0.05, envMapIntensity: 0.40 });
    const lapisMat   = P(0x2b62a4, { roughness: 0.52, metalness: 0.16, emissive: 0x0c2448, emissiveIntensity: 0.20, envMapIntensity: 0.44 });
    const goldMat    = P(0xf0be40, { roughness: 0.30, metalness: 0.66, emissive: 0x624000, emissiveIntensity: 0.22, envMapIntensity: 0.48 });

    // 流沙风化底座（minY = 0, 严控 AABB maxR <= 0.63）
    g.add(pbrPart(cylGeo(0.49, 0.56, 0.12, 7), sandPlinth, 0, 0.06, 0, 0, 0.15, 0));

    // 左侧风化槽纹神庙柱鼓（配青金石与鎏金残环）
    const drumG = new THREE.Group();
    drumG.position.set(-0.20, 0.35, 0.12);
    drumG.rotation.set(0.06, 0.32, 0.05);
    drumG.add(
      pbrPart(cylGeo(0.22, 0.24, 0.48, 10), sandMain, 0, 0, 0),
      // 砂岩沉积层理浮雕环带（Wave 54 Sandstone strata relief bands）
      pbrPart(cylGeo(0.244, 0.248, 0.034, 10), sandCarve, 0, -0.14, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.236, 0.240, 0.028, 10), sandLight, 0, -0.02, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.228, 0.022, 5, 12), lapisMat, 0,  0.14, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.232, 0.018, 5, 12), goldMat,  0,  0.19, 0, Math.PI / 2, 0, 0, false)
    );
    for (let fi = 0; fi < 6; fi++) {
      const a = (fi / 6) * Math.PI * 2;
      drumG.add(pbrPart(boxGeo(0.036, 0.42, 0.036), sandLight, Math.cos(a) * 0.23, 0, Math.sin(a) * 0.23, 0, -a, 0, false));
    }
    g.add(drumG);

    // 右侧倾斜裂纹砂岩日轮石碑 + 青金石鎏金饰带边线（Lapis-gold frieze edging，总高 ~1.18）
    const steleG = new THREE.Group();
    steleG.position.set(0.18, 0.58, -0.08);
    steleG.rotation.set(0.04, -0.26, -0.14);
    steleG.add(
      pbrPart(boxGeo(0.42, 0.94, 0.17), sandMain, 0, 0, 0),
      pbrPart(boxGeo(0.32, 0.14, 0.18), sandLight, -0.03, 0.50, 0, 0, 0, 0.06, false),
      pbrPart(boxGeo(0.44, 0.06, 0.19), sandCarve, 0, -0.44, 0, 0, 0, 0, false),
      // 碑基砂岩水平沉积层理阶纹（Sandstone strata accents）
      pbrPart(boxGeo(0.452, 0.026, 0.194), sandLight, 0, -0.28, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.448, 0.022, 0.192), sandCarve, 0, -0.16, 0, 0, 0, 0, false),
      // 顶部与底部青金石/鎏金饰带檐边 + 双侧鎏金边框线脚
      pbrPart(boxGeo(0.44, 0.042, 0.195), lapisMat, 0,  0.41, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.45, 0.026, 0.200), goldMat,  0,  0.445, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.45, 0.028, 0.200), goldMat,  0, -0.395, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.82, 0.186), goldMat, -0.205, 0.02, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.82, 0.186), goldMat,  0.205, 0.02, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.040),              goldMat, -0.03, 0.59, 0, 0, 0, 0, false)
    );
    // 前后双面蚀刻鎏金日轮圣纹（rx=PI/2 正对 ±Z）+ 四角鎏金锚钉
    for (const sz of [0.095, -0.095]) {
      steleG.add(
        pbrPart(cylGeo(0.095, 0.095, 0.025, 12), goldMat,  0, 0.14, sz, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.105, 0.016, 5, 14),   lapisMat, 0, 0.14, sz, 0, 0, 0, false),
        pbrPart(boxGeo(0.30, 0.032, 0.022),      goldMat,  0, 0.14, sz, 0, 0, 0, false),
        pbrPart(boxGeo(0.034, 0.34, 0.022),      lapisMat, 0, -0.14, sz, 0, 0, 0, false),
        pbrPart(boxGeo(0.18, 0.030, 0.022),      goldMat,  0, -0.04, sz, 0, 0, 0, false),
        pbrPart(octGeo(0.018), goldMat, -0.15,  0.34, sz, 0, 0, 0, false),
        pbrPart(octGeo(0.018), goldMat,  0.15,  0.34, sz, 0, 0, 0, false),
        pbrPart(octGeo(0.018), goldMat, -0.15, -0.32, sz, 0, 0, 0, false),
        pbrPart(octGeo(0.018), goldMat,  0.15, -0.32, sz, 0, 0, 0, false)
      );
    }
    g.add(steleG);
    // 散落风化砂岩碎块、风蚀砾石 + Wave 64 古沙海彩陶双耳罐、枯漠灌草簇与青金圣石铭座（45m -> ~59m，严守 minY=0, maxY<=1.2145, r<=0.63）
    const urnClay   = P(0xc47e52, { roughness: 0.72, metalness: 0.06, emissive: 0x2a1408, emissiveIntensity: 0.14, envMapIntensity: 0.42 });
    const dryShrub  = P(0x9a9c4e, { roughness: 0.76, metalness: 0.03, emissive: 0x262810, emissiveIntensity: 0.20, envMapIntensity: 0.42 });
    g.add(
      pbrPart(boxGeo(0.22, 0.14, 0.18), sandCarve,  0.24, 0.14,  0.28, 0, 0.42, 0),
      pbrPart(boxGeo(0.16, 0.10, 0.14), sandLight, -0.32, 0.11, -0.24, 0, -0.36, 0),
      pbrPart(dodecGeo(0.082), sandLight, -0.02, 0.112,  0.38, 0.12,  0.40, 0.08, false),
      pbrPart(dodecGeo(0.072), sandCarve,  0.38, 0.102,  0.04, 0.10, -0.52, 0.08, false),
      // 倾斜沙海双耳陶罐（立式主罐 + 侧卧残罐，古神庙遗迹叙事）
      pbrPart(cylGeo(0.056, 0.072, 0.18, 8), urnClay,  -0.34, 0.19,  0.28, 0.06, 0.2, 0.08, false),
      pbrPart(cylGeo(0.042, 0.052, 0.06, 8), urnClay,  -0.34, 0.30,  0.28, 0.06, 0.2, 0.08, false),
      pbrPart(torusGeo(0.044, 0.011, 5, 10), goldMat,  -0.34, 0.32,  0.28, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.046, 0.010, 5, 10), lapisMat, -0.34, 0.22,  0.28, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.048, 0.060, 0.15, 8), urnClay,   0.04, 0.16,  0.34, 1.32, 0.5, 0.15, false),
      pbrPart(torusGeo(0.040, 0.010, 5, 10), goldMat,   0.08, 0.17,  0.40, 0.24, 0.5, 0, false),
      // 沙丘基台边沿耐旱灌草丛与小型风化阶石
      pbrPart(boxGeo(0.055, 0.22, 0.022), dryShrub, -0.38, 0.17, -0.06,  0.42,  0.70,  0.26, false),
      pbrPart(boxGeo(0.050, 0.20, 0.022), dryShrub, -0.34, 0.17, -0.12, -0.38,  0.30,  0.24, false),
      pbrPart(boxGeo(0.052, 0.21, 0.022), dryShrub,  0.34, 0.17, -0.26, -0.44, -0.60, -0.24, false),
      pbrPart(boxGeo(0.048, 0.19, 0.022), dryShrub,  0.38, 0.16, -0.20,  0.38, -0.82, -0.20, false),
      pbrPart(boxGeo(0.18, 0.07, 0.14),   sandLight, 0.28, 0.085, -0.30, 0, -0.48, 0, false),
      pbrPart(boxGeo(0.14, 0.026, 0.11),  lapisMat,  0.28, 0.126, -0.30, 0, -0.48, 0, false)
    );
    // Wave 66 荒漠战场障碍收藏级全覆（57m -> ~77m，严守 minY=0, maxY<=1.2145, r<=0.63）：
    // 柱鼓顶面日轮青金嵌饰与鎏金角钉 + 半埋黄沙的古铜圣甲虫盾徽 + 断裂柱头涡卷残石与干草小簇
    drumG.add(
      pbrPart(cylGeo(0.14, 0.14, 0.024, 8), lapisMat, 0, 0.246, 0, 0, Math.PI / 8, 0, false),
      pbrPart(torusGeo(0.142, 0.014, 5, 12), goldMat, 0, 0.254, 0, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.036), goldMat, 0, 0.264, 0, 0, 0.4, 0, false)
    );
    for (let di = 0; di < 4; di++) {
      const da = (di / 4) * Math.PI * 2 + Math.PI / 4;
      drumG.add(pbrPart(octGeo(0.016), goldMat, Math.cos(da) * 0.19, 0.246, Math.sin(da) * 0.19, 0, 0, 0, false));
    }
    const scarabMed = new THREE.Group();
    scarabMed.position.set(0.02, 0.14, 0.20);
    scarabMed.rotation.set(-0.42, 0.24, 0.12);
    scarabMed.add(
      pbrPart(cylGeo(0.11, 0.11, 0.022, 10), goldMat,  0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.075, 0.075, 0.026, 8), lapisMat, 0, 0, 0.004, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.030), goldMat, 0, 0, 0.018, 0, 0, 0, false),
      pbrPart(boxGeo(0.16, 0.018, 0.014), goldMat, 0, 0, 0.014, 0, 0, 0, false)
    );
    g.add(scarabMed);
    g.add(
      // 散落断裂雕石柱头残块、陶片与耐旱金草
      pbrPart(boxGeo(0.16, 0.08, 0.12), sandLight, -0.18, 0.10, -0.34, 0,  0.34, 0, false),
      pbrPart(boxGeo(0.14, 0.03, 0.10), goldMat,   -0.18, 0.146, -0.34, 0, 0.34, 0, false),
      pbrPart(torusGeo(0.052, 0.016, 5, 10), sandCarve, -0.26, 0.13, -0.30, Math.PI / 2, 0.2, 0, false),
      pbrPart(boxGeo(0.14, 0.06, 0.10), urnClay,    0.34, 0.10,  0.16, 0.12, -0.5, 0.16, false),
      pbrPart(dodecGeo(0.062), sandLight, -0.36, 0.10,  0.08, 0.10,  0.6, 0.08, false),
      pbrPart(dodecGeo(0.058), sandCarve,  0.14, 0.10, -0.38, 0.12, -0.4, 0.08, false),
      pbrPart(boxGeo(0.048, 0.20, 0.020), dryShrub, -0.10, 0.16, -0.38, -0.40,  0.22,  0.20, false),
      pbrPart(boxGeo(0.046, 0.18, 0.020), dryShrub,  0.18, 0.15,  0.38,  0.42, -0.34, -0.18, false),
      pbrPart(boxGeo(0.044, 0.17, 0.020), dryShrub, -0.38, 0.15,  0.18,  0.36,  0.66,  0.24, false)
    );
  } else {
    // 4) 黑龙火山战场：非对称黑曜石尖峰簇 + 锐利黑曜晶刺 + 单条斜切炽燃熔岩裂脉（严禁对称双点！h ~ 1.44, r <= 0.63）
    const basaltBase = P(0x6b565c, { roughness: 0.84, metalness: 0.14, emissive: 0x522418, emissiveIntensity: 0.48, envMapIntensity: 0.44 });
    const basaltMid  = P(0x7e686e, { roughness: 0.78, metalness: 0.18, emissive: 0x4a2016, emissiveIntensity: 0.44, envMapIntensity: 0.46 });
    const basaltEdge = P(0x967f84, { roughness: 0.70, metalness: 0.22, emissive: 0x401c14, emissiveIntensity: 0.38, envMapIntensity: 0.48 });
    const obsidianSh = P(0x886b7c, { roughness: 0.36, metalness: 0.42, emissive: 0x4e223a, emissiveIntensity: 0.44, envMapIntensity: 0.48 });
    const magmaOuter = P(0xff6b1c, { roughness: 0.24, metalness: 0.10, emissive: 0xf94a0c, emissiveIntensity: 1.32, envMapIntensity: 0.48 });
    const magmaCore  = P(0xfff0a0, { roughness: 0.16, metalness: 0.08, emissive: 0xffcc38, emissiveIntensity: 1.46, envMapIntensity: 0.48 });

    // 阶梯火山玄武岩基台（minY = 0, 严控 AABB maxR <= 0.63）
    g.add(
      pbrPart(cylGeo(0.46, 0.55, 0.16, 7), basaltBase, 0, 0.08, 0, 0, 0, 0),
      pbrPart(cylGeo(0.35, 0.42, 0.14, 7), basaltMid, -0.02, 0.22, -0.02, 0, 0.25, 0)
    );
    // 非对称三叉黑曜石火山尖峰簇 + 5 枚斜刺锐利黑曜石晶簇（Sharp obsidian crystal shards，非对称构图）
    g.add(
      pbrPart(coneGeo(0.27, 1.30, 6), basaltMid,  -0.06, 0.80, -0.04, -0.05, 0.2,  0.10),
      pbrPart(coneGeo(0.19, 0.84, 5), basaltEdge,  0.24, 0.52,  0.14,  0.12, 0.7, -0.24),
      pbrPart(coneGeo(0.15, 0.56, 5), basaltBase, -0.28, 0.36,  0.20,  0.16, -0.4, 0.30),
      pbrPart(boxGeo(0.20, 0.16, 0.18), basaltEdge, 0.24, 0.16, -0.24, 0, 0.5, 0)
    );
    const shards = [
      [-0.24, 0.44, -0.18, 0.088, 0.54, -0.28,  0.30,  0.34, true],
      [ 0.30, 0.36, -0.10, 0.076, 0.46, -0.18, -0.45, -0.38, false],
      [ 0.12, 0.42,  0.28, 0.072, 0.42,  0.32,  0.20, -0.18, true],
      [-0.36, 0.28,  0.02, 0.066, 0.38,  0.06,  0.50,  0.44, false],
      [ 0.04, 0.32, -0.32, 0.070, 0.40, -0.36,  0.10, -0.10, true],
    ];
    for (const [sx, sy, sz, sr, sh, rx, ry, rz, hasTip] of shards) {
      g.add(pbrPart(coneGeo(sr, sh, 4), obsidianSh, sx, sy, sz, rx, ry, rz, false));
      if (hasTip) {
        const spark = pbrPart(octGeo(0.032), magmaCore, sx, sy + sh * 0.42, sz, 0.3, 0.5, 0, false);
        spark.userData.lamp = true;
        g.add(spark);
      }
    }
    // 单条贴壁斜切炽燃熔岩裂隙主脉 + 底部裂口熔池（严贴主峰椎面零悬空，100% 非对称自然岩浆脉！）
    const veinG = new THREE.Group();
    veinG.position.set(-0.04, 0.58, 0.13);
    veinG.rotation.set(-0.22, 0.16, 0.16);
    const vOut = pbrPart(boxGeo(0.062, 0.58, 0.042), magmaOuter, 0, 0, 0, 0, 0, 0, false);
    const vIn  = pbrPart(boxGeo(0.026, 0.50, 0.052), magmaCore,  0, 0, 0, 0, 0, 0, false);
    vOut.userData.lamp = vIn.userData.lamp = true;
    veinG.add(vOut, vIn);
    const baseCrack = pbrPart(boxGeo(0.28, 0.04, 0.10), magmaOuter, 0.04, 0.30, 0.22, 0, -0.35, 0, false);
    const baseCore  = pbrPart(boxGeo(0.18, 0.05, 0.045), magmaCore, 0.04, 0.305, 0.22, 0, -0.35, 0, false);
    // Wave 54：玄武岩基台两条非对称炽燃渗出岩浆细脉与余烬星点（Glowing base magma veins，清晰贴伏下阶岩肩，严格非对称）
    const seepLOut  = pbrPart(boxGeo(0.056, 0.028, 0.24), magmaOuter, -0.34, 0.165,  0.14, 0,  0.68, 0, false);
    const seepLIn   = pbrPart(boxGeo(0.024, 0.036, 0.19), magmaCore,  -0.34, 0.168,  0.14, 0,  0.68, 0, false);
    const seepROut  = pbrPart(boxGeo(0.052, 0.028, 0.22), magmaOuter,  0.34, 0.165, -0.16, 0, -0.82, 0, false);
    const seepRIn   = pbrPart(boxGeo(0.022, 0.036, 0.17), magmaCore,   0.34, 0.168, -0.16, 0, -0.82, 0, false);
    const emberL    = pbrPart(octGeo(0.026), magmaCore, -0.38, 0.22,  0.20, 0.2, 0.6, 0, false);
    const emberR    = pbrPart(octGeo(0.024), magmaCore,  0.36, 0.21, -0.22, 0.3, -0.5, 0, false);
    baseCrack.userData.lamp = baseCore.userData.lamp = true;
    seepLOut.userData.lamp = seepLIn.userData.lamp = seepROut.userData.lamp = seepRIn.userData.lamp = true;
    emberL.userData.lamp = emberR.userData.lamp = true;
    // Wave 64 火山黑曜石障碍博物馆级增丰（24m -> ~58m，严守 minY=0, maxY<=1.4808, r<=0.63, 非对称构造）：
    const forgeIron = P(0x636f82, { roughness: 0.38, metalness: 0.54, emissive: 0x1e2534, emissiveIntensity: 0.22, envMapIntensity: 0.46 });
    const brassBand = P(0xd89c36, { roughness: 0.30, metalness: 0.64, emissive: 0x543408, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
    // 1) 六角柱状玄武岩阶梯护墩（Hexagonal stepped basalt column ribs，绕基台高低错落）
    const basaltCols = [
      [-0.36, 0.22,  0.10, 0.11, 0.32, basaltEdge],
      [-0.22, 0.18, -0.34, 0.10, 0.26, basaltMid],
      [ 0.14, 0.20, -0.36, 0.11, 0.30, basaltBase],
      [ 0.38, 0.17,  0.02, 0.10, 0.24, basaltEdge],
      [ 0.20, 0.19,  0.34, 0.10, 0.28, basaltMid],
      [-0.14, 0.16,  0.38, 0.09, 0.22, basaltBase],
    ];
    for (const [cx, cy, cz, cr, ch, mat] of basaltCols) {
      g.add(
        pbrPart(cylGeo(cr * 0.88, cr, ch, 6), mat, cx, cy, cz, 0, cx * 2, 0),
        pbrPart(cylGeo(cr * 0.72, cr * 0.86, 0.028, 6), basaltEdge, cx, cy + ch * 0.5 + 0.014, cz, 0, cx * 2, 0, false)
      );
    }
    // 2) 锻铁龙缚禁箍与青铜铆钉链环（束缚主黑曜尖峰下腰，增强黑暗城堡战争故事感）
    const collarG = new THREE.Group();
    collarG.position.set(-0.06, 0.42, -0.04);
    collarG.rotation.set(-0.05, 0.2, 0.10);
    collarG.add(
      pbrPart(torusGeo(0.22, 0.020, 6, 14), forgeIron, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.225, 0.010, 5, 14), brassBand, 0, 0.016, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.052, 0.014, 5, 10), forgeIron, 0.23, -0.03, 0.02, 0, 0.4, 0, false),
      pbrPart(torusGeo(0.046, 0.012, 5, 10), forgeIron, 0.24, -0.09, 0.05, 0, 1.3, 0, false),
      pbrPart(torusGeo(0.052, 0.014, 5, 10), forgeIron, -0.22, -0.03, 0.04, 0, -0.5, 0, false)
    );
    for (let ri = 0; ri < 6; ri++) {
      const ra = (ri / 6) * Math.PI * 2;
      collarG.add(pbrPart(octGeo(0.020), brassBand, Math.cos(ra) * 0.235, 0.006, Math.sin(ra) * 0.235, 0, 0, 0, false));
    }
    g.add(collarG);
    // 3) 斜生紫黑曜晶小簇 + 炽热熔岩裂脉副枝 + 基台火山熔渣碎石（严贴地面 minY = 0）
    const miniShards = [
      [ 0.16, 0.50, -0.18, 0.052, 0.34, -0.24,  0.40, -0.32],
      [-0.24, 0.52,  0.08, 0.050, 0.32,  0.22, -0.35,  0.34],
      [ 0.06, 0.26,  0.34, 0.046, 0.26,  0.38,  0.15, -0.12],
      [-0.32, 0.24, -0.22, 0.048, 0.28, -0.32,  0.50,  0.28],
    ];
    for (const [sx, sy, sz, sr, sh, rx, ry, rz] of miniShards) {
      g.add(pbrPart(coneGeo(sr, sh, 4), obsidianSh, sx, sy, sz, rx, ry, rz, false));
      const em = pbrPart(octGeo(0.022), magmaCore, sx, sy + sh * 0.38, sz, 0.2, 0.5, 0, false);
      em.userData.lamp = true;
      g.add(em);
    }
    // 背面副炽燃裂隙（确保 360°视角均可赏见岩浆脉）+ 基台熔渣碎石
    const backVeinOut = pbrPart(boxGeo(0.048, 0.42, 0.036), magmaOuter, -0.12, 0.52, -0.16, 0.20, -0.25, -0.18, false);
    const backVeinIn  = pbrPart(boxGeo(0.020, 0.36, 0.044), magmaCore,  -0.12, 0.52, -0.16, 0.20, -0.25, -0.18, false);
    backVeinOut.userData.lamp = backVeinIn.userData.lamp = true;
    g.add(
      backVeinOut, backVeinIn,
      pbrPart(dodecGeo(0.095), basaltBase, -0.40, 0.125, -0.08, 0.14,  0.60, 0.10, false),
      pbrPart(dodecGeo(0.085), basaltEdge,  0.38, 0.115,  0.22, 0.12, -0.45, 0.08, false),
      pbrPart(dodecGeo(0.078), basaltMid,   0.04, 0.108, -0.42, 0.10,  0.35, 0.12, false)
    );
    // Wave 66 黑龙火山障碍收藏级全覆（60m -> ~78m，严守 minY=0, maxY<=1.4808, r<=0.63）：
    // 上腰第二道锻铁禁箍与青铜铆钉 + 4 枚侧生锐利黑曜晶刃 + 4 块玄武岩外圈压脚石与炽热余烬晶粒
    const upperCollar = new THREE.Group();
    upperCollar.position.set(-0.07, 0.78, -0.05);
    upperCollar.rotation.set(-0.05, 0.2, 0.10);
    upperCollar.add(
      pbrPart(torusGeo(0.148, 0.016, 6, 14), forgeIron, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.152, 0.008, 5, 14), brassBand, 0, 0.012, 0, Math.PI / 2, 0, 0, false)
    );
    for (let ui = 0; ui < 4; ui++) {
      const ua = (ui / 4) * Math.PI * 2 + Math.PI / 4;
      upperCollar.add(pbrPart(octGeo(0.016), brassBand, Math.cos(ua) * 0.16, 0.004, Math.sin(ua) * 0.16, 0, 0, 0, false));
    }
    g.add(upperCollar);
    const flankBlades = [
      [-0.36, 0.36,  0.22, 0.044, 0.28,  0.28,  0.44,  0.42],
      [ 0.34, 0.34,  0.24, 0.042, 0.26,  0.26, -0.48, -0.38],
      [ 0.26, 0.38, -0.26, 0.046, 0.30, -0.30, -0.36, -0.34],
      [-0.28, 0.36, -0.28, 0.044, 0.28, -0.28,  0.42,  0.36],
    ];
    for (const [bx, by, bz, br, bh, rx, ry, rz] of flankBlades) {
      g.add(pbrPart(coneGeo(br, bh, 4), obsidianSh, bx, by, bz, rx, ry, rz, false));
      const fSpk = pbrPart(octGeo(0.018), magmaCore, bx, by + bh * 0.40, bz, 0.2, 0.4, 0, false);
      fSpk.userData.lamp = true;
      g.add(fSpk);
    }
    g.add(
      pbrPart(boxGeo(0.16, 0.08, 0.12), basaltEdge, -0.26, 0.09,  0.38, 0,  0.38, 0, false),
      pbrPart(boxGeo(0.15, 0.08, 0.12), basaltMid,   0.36, 0.09, -0.18, 0, -0.44, 0, false),
      pbrPart(boxGeo(0.14, 0.07, 0.11), basaltBase, -0.32, 0.085, -0.30, 0, 0.62, 0, false),
      pbrPart(boxGeo(0.15, 0.07, 0.11), basaltEdge,  0.28, 0.085,  0.32, 0, -0.58, 0, false)
    );
    g.add(veinG, baseCrack, baseCore, seepLOut, seepLIn, seepROut, seepRIn, emberL, emberR);
  }

  g.userData.battleObstacle = true;
  g.userData.biome = key;
  return g;
}

/**
 * 博物馆级火山熔岩瀑布绝壁（Battlefield Dragon Lair Lava-Fall Cliff Massif）
 * 正面朝向 +Z，总高 ~4.88，总宽 ~5.20，精准贴地 minY = 0
 * 阶梯六角玄武岩绝壁 + 倒悬玄武岩獠牙石钟乳泻流拱 + 奔涌熔岩瀑布 (userData.lavaFlow) + 悬浮熔岩飞沫火花潭 (userData.lavaSplash)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48, dark < 10%)
 */
export function makeBattleLavaCliffModel() {
  const g = new THREE.Group();
  const basaltBase = P(0x665258, { roughness: 0.84, metalness: 0.14, emissive: 0x54261a, emissiveIntensity: 0.50, envMapIntensity: 0.44 });
  const basaltMid  = P(0x786268, { roughness: 0.78, metalness: 0.16, emissive: 0x4c2218, emissiveIntensity: 0.46, envMapIntensity: 0.46 });
  const basaltTop  = P(0x8e767b, { roughness: 0.72, metalness: 0.18, emissive: 0x421e16, emissiveIntensity: 0.40, envMapIntensity: 0.48 });
  const lavaOuter  = P(0xff6b1c, { roughness: 0.24, metalness: 0.08, emissive: 0xf94a0c, emissiveIntensity: 1.32, envMapIntensity: 0.46 });
  const lavaCore   = P(0xfff0a0, { roughness: 0.16, metalness: 0.06, emissive: 0xffd040, emissiveIntensity: 1.46, envMapIntensity: 0.46 });

  // 1) 宽厚阶梯火山岩台基与后壁主山体（底缘严密贴地 y = 0，总宽 ~5.16）
  g.add(
    pbrPart(boxGeo(5.12, 0.70, 2.76), basaltBase, 0, 0.35, -0.22),
    pbrPart(boxGeo(4.36, 3.44, 1.48), basaltMid,  0, 2.18, -0.92),
    pbrPart(boxGeo(3.62, 0.54, 1.24), basaltTop,  0, 4.10, -0.98)
  );

  // 2) 左右两侧巨人堤道式层叠六角玄武岩崖壁与侧扶壁（夹峙中央熔岩峡槽！）
  const leftCols = [
    [-1.42, 4.32, 0.18, 0.66, 0.74, basaltMid],
    [-2.06, 3.36, -0.10, 0.56, 0.64, basaltBase],
    [-1.78, 2.48, 0.68, 0.48, 0.56, basaltTop],
    [-2.30, 1.72, 0.38, 0.40, 0.46, basaltMid],
    [-1.24, 4.82, -0.54, 0.52, 0.60, basaltTop],
  ];
  for (const dir of [-1, 1]) {
    for (const [cx, ch, cz, rt, rb, mat] of leftCols) {
      const hAdj = dir > 0 ? ch * 0.96 : ch;
      g.add(
        pbrPart(cylGeo(rt, rb, hAdj, 6), mat, dir * Math.abs(cx), hAdj * 0.5, cz, 0, 0.25 * dir, 0),
        pbrPart(cylGeo(rt * 0.92, rt, 0.12, 6), basaltTop, dir * Math.abs(cx), hAdj + 0.05, cz, 0, 0.25 * dir, 0, false)
      );
    }
    // 峡谷下唇双侧向上斜刺的玄武岩火山獠牙岩峰 + Wave 54 侧壁柱缝炽燃岩浆渗脉与台基火裂
    g.add(
      pbrPart(coneGeo(0.24, 0.86, 5), basaltTop, dir * 1.16, 1.12, 0.82, 0.14, 0.3 * dir, -dir * 0.24, false),
      pbrPart(coneGeo(0.18, 0.64, 5), basaltMid, dir * 1.44, 0.84, 1.02, 0.18, -0.2 * dir, -dir * 0.32, false)
    );
    const colCrackO = pbrPart(boxGeo(0.068, 1.18, 0.068), lavaOuter, dir * 1.56, 1.54, 1.04, 0, 0.28 * dir, -dir * 0.06, false);
    const colCrackI = pbrPart(boxGeo(0.030, 1.02, 0.082), lavaCore,  dir * 1.56, 1.54, 1.04, 0, 0.28 * dir, -dir * 0.06, false);
    const baseVeinO = pbrPart(boxGeo(0.090, 0.034, 0.62), lavaOuter, dir * 2.02, 0.71, 0.96, 0, -0.44 * dir, 0, false);
    const baseVeinI = pbrPart(boxGeo(0.038, 0.044, 0.48), lavaCore,  dir * 2.02, 0.715, 0.96, 0, -0.44 * dir, 0, false);
    colCrackO.userData.lamp = colCrackI.userData.lamp = baseVeinO.userData.lamp = baseVeinI.userData.lamp = true;
    g.add(colCrackO, colCrackI, baseVeinO, baseVeinI);
  }

  // 3) 横跨瀑布顶部的天然火山玄武岩拱梁 + 7 根倒悬玄武岩獠牙石钟乳（Volcanic basalt fang stalactites）+ 顶部蓄槽
  g.add(
    pbrPart(boxGeo(2.44, 0.58, 0.96), basaltMid,  0, 3.92, 0.22),
    pbrPart(boxGeo(2.12, 0.24, 0.86), basaltTop,  0, 4.30, 0.18, 0, 0, 0, false),
    pbrPart(boxGeo(0.76, 0.62, 0.86), basaltBase, -1.04, 3.56, 0.24, 0, 0, -0.28),
    pbrPart(boxGeo(0.76, 0.62, 0.86), basaltBase,  1.04, 3.56, 0.24, 0, 0,  0.28)
  );
  // 倒悬于泻流拱唇的 7 根锯齿状火山玄武岩獠牙钟乳 + 牙尖炙红熔岩滴珠（userData.lamp = true）
  const fangSpecs = [
    [-0.94, 3.40, 0.66, 0.19, 0.78,  0.12],
    [-0.62, 3.48, 0.70, 0.15, 0.64,  0.06],
    [-0.30, 3.56, 0.72, 0.12, 0.48,  0.04],
    [ 0.00, 3.58, 0.74, 0.11, 0.42,  0.00],
    [ 0.30, 3.55, 0.72, 0.12, 0.50, -0.04],
    [ 0.62, 3.47, 0.70, 0.15, 0.66, -0.06],
    [ 0.94, 3.38, 0.66, 0.19, 0.80, -0.12],
  ];
  for (let fi = 0; fi < fangSpecs.length; fi++) {
    const [fx, fy, fz, fr, fl, frz] = fangSpecs[fi];
    g.add(pbrPart(coneGeo(fr, fl, 5), fi % 2 === 0 ? basaltTop : basaltMid, fx, fy, fz, Math.PI, fi * 0.4, frz, false));
    // 獠牙钟乳尖端凝结发光熔岩滴
    const drip = pbrPart(octGeo(fr * 0.26), fi % 2 === 0 ? lavaCore : lavaOuter, fx, fy - fl * 0.50, fz, 0.3, 0.5, 0, false);
    drip.userData.lamp = true;
    g.add(drip);
  }
  const topBasin = pbrPart(boxGeo(1.36, 0.16, 0.88), lavaOuter, 0, 3.52, 0.08, 0, 0, 0, false);
  const topCore  = pbrPart(boxGeo(0.84, 0.18, 0.64), lavaCore,  0, 3.54, 0.14, 0, 0, 0, false);
  topBasin.userData.lamp = topCore.userData.lamp = true;
  g.add(topBasin, topCore);

  // 4) 奔涌炽燃熔岩瀑布泻流（直贯底部沸腾熔潭零缝隙！userData.lavaFlow 供战斗主循环驱动熔岩脉动）
  const lavaFlow = new THREE.Group();
  lavaFlow.position.set(0, 1.76, 0.66);
  const flowOuter = pbrPart(boxGeo(1.06, 3.52, 0.26), lavaOuter, 0, 0, 0, -0.15, 0, 0, false);
  const flowCore  = pbrPart(boxGeo(0.52, 3.46, 0.30), lavaCore,  0, 0, 0.02, -0.15, 0, 0, false);
  flowOuter.userData.lamp = flowCore.userData.lamp = true;
  lavaFlow.add(flowOuter, flowCore);
  for (const ry of [-1.06, -0.12, 0.82]) {
    const rip = pbrPart(boxGeo(0.92, 0.18, 0.32), lavaCore, 0, ry, 0.03 - ry * 0.15, -0.15, 0, 0, false);
    rip.userData.lamp = true;
    lavaFlow.add(rip);
  }
  g.add(lavaFlow);

  // 5) 底部沸腾熔岩深潭、飞溅火沫与腾空熔岩火花群（Glowing suspended lava-spray sparks，userData.lavaSplash 驱动动态脉动）
  const lavaSplash = new THREE.Group();
  lavaSplash.position.set(0, 0.08, 1.08);
  const poolOuter = pbrPart(cylGeo(1.16, 1.26, 0.16, 12), lavaOuter, 0, 0, 0, 0, 0, 0, false);
  const poolCore  = pbrPart(cylGeo(0.68, 0.76, 0.17, 10), lavaCore,  0, 0.015, -0.06, 0, 0, 0, false);
  const foamRing  = pbrPart(torusGeo(0.84, 0.075, 6, 14), lavaCore,  0, 0.08, 0, Math.PI / 2, 0, 0, false);
  poolOuter.userData.lamp = poolCore.userData.lamp = foamRing.userData.lamp = true;
  lavaSplash.add(poolOuter, poolCore, foamRing);
  const drops = [
    [-0.54, 0.28,  0.18, 0.09],
    [ 0.48, 0.34,  0.22, 0.08],
    [-0.22, 0.44,  0.42, 0.07],
    [ 0.24, 0.38,  0.48, 0.085],
    [ 0.00, 0.52,  0.26, 0.075],
    // 腾空飞溅的悬浮炽燃熔岩星火粒子群（Suspended lava-spray sparks above plunge pool）
    [-0.86, 0.62,  0.34, 0.052],
    [ 0.82, 0.68,  0.28, 0.055],
    [-0.64, 0.94,  0.12, 0.048],
    [ 0.60, 0.98,  0.16, 0.046],
    [-0.36, 1.22,  0.04, 0.044],
    [ 0.38, 1.18,  0.10, 0.046],
    [ 0.04, 1.38,  0.14, 0.050],
    [-0.94, 0.38,  0.56, 0.045],
    [ 0.92, 0.42,  0.52, 0.045],
  ];
  for (let di = 0; di < drops.length; di++) {
    const [dx, dy, dz, dr] = drops[di];
    const dp = pbrPart(octGeo(dr), di % 3 === 1 ? lavaOuter : lavaCore, dx, dy, dz, 0.3, 0.6, 0.2, false);
    dp.userData.lamp = true;
    lavaSplash.add(dp);
  }
  // 4 道斜向腾跃的细长熔岩喷溅火丝（Arcing molten spray streaks）
  const streaks = [
    [-0.72, 0.54, 0.26, 0.22, 0.46],
    [ 0.70, 0.58, 0.24, 0.22, -0.46],
    [-0.44, 0.86, 0.34, 0.32, 0.28],
    [ 0.46, 0.84, 0.32, 0.30, -0.28],
  ];
  for (const [sx, sy, sz, ax, az] of streaks) {
    const st = pbrPart(boxGeo(0.028, 0.16, 0.028), lavaCore, sx, sy, sz, ax, 0, az, false);
    st.userData.lamp = true;
    lavaSplash.add(st);
  }
  g.add(lavaSplash);

  // 潭缘火山护岸玄武岩碎岩（精准贴地 minY === 0.000）
  const rimRocks = [
    [-1.36, 0.37, 1.12, 0.30], [ 1.38, 0.35, 1.10, 0.28],
    [-0.98, 0.29, 1.66, 0.22], [ 0.96, 0.31, 1.64, 0.24],
    [-0.36, 0.25, 1.92, 0.18], [ 0.40, 0.25, 1.90, 0.18],
  ];
  for (const [rx, ry, rz, rr] of rimRocks) {
    g.add(pbrPart(dodecGeo(rr), basaltBase, rx, ry, rz, 0.2, rx, 0.1));
  }

  g.userData.lavaCliff = true;
  g.userData.lavaFlow = lavaFlow;
  g.userData.lavaSplash = lavaSplash;
  return g;
}

/**
 * 博物馆级巨人堤道式火山玄武岩六角柱簇尖峰（Battlefield Dragon Lair Basalt Spire Cluster）
 * 总高 ~4.22，底半径 ~1.28，精准贴地 minY = 0，彻底告别纯黑单圆锥！
 * 7 根双阶倒角顶盖六角玄武岩棱柱 + 斜出黑曜主尖牙 + 放射状炽燃根裂余烬与熔岩环 (userData.lamp = true)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48, dark < 10%)
 */
export function makeBattleBasaltSpireModel() {
  const g = new THREE.Group();
  const basaltBase = P(0x68545a, { roughness: 0.84, metalness: 0.14, emissive: 0x54261a, emissiveIntensity: 0.50, envMapIntensity: 0.44 });
  const basaltMid  = P(0x7a646a, { roughness: 0.78, metalness: 0.16, emissive: 0x4c2218, emissiveIntensity: 0.46, envMapIntensity: 0.46 });
  const basaltTop  = P(0x90797f, { roughness: 0.70, metalness: 0.20, emissive: 0x421e16, emissiveIntensity: 0.40, envMapIntensity: 0.48 });
  const lavaOuter  = P(0xff6b1c, { roughness: 0.24, metalness: 0.08, emissive: 0xf94a0c, emissiveIntensity: 1.32, envMapIntensity: 0.46 });
  const lavaCore   = P(0xfff0a0, { roughness: 0.16, metalness: 0.06, emissive: 0xffd040, emissiveIntensity: 1.46, envMapIntensity: 0.46 });

  // 1) 阶梯火山岩台基 + 底部炽燃熔岩裂隙光环 + 6 道放射状发光根裂余烬（Molten root-crack embers，minY = 0）
  g.add(pbrPart(cylGeo(1.06, 1.26, 0.24, 7), basaltBase, 0, 0.12, 0, 0, 0.3, 0));
  const lavaCollar = pbrPart(torusGeo(0.84, 0.068, 6, 14), lavaOuter, 0, 0.25, 0, Math.PI / 2, 0, 0, false);
  const lavaInner  = pbrPart(torusGeo(0.84, 0.030, 5, 14), lavaCore,  0, 0.275, 0, Math.PI / 2, 0, 0, false);
  lavaCollar.userData.lamp = lavaInner.userData.lamp = true;
  g.add(lavaCollar, lavaInner);
  for (let ri = 0; ri < 6; ri++) {
    const ra = (ri / 6) * Math.PI * 2 + 0.25;
    const rx = Math.cos(ra) * 0.96, rz = Math.sin(ra) * 0.96;
    const crackO = pbrPart(boxGeo(0.072, 0.042, 0.42), lavaOuter, rx, 0.23, rz, 0, -ra + Math.PI / 2, 0, false);
    const crackC = pbrPart(boxGeo(0.030, 0.052, 0.32), lavaCore,  rx, 0.24, rz, 0, -ra + Math.PI / 2, 0, false);
    const spark  = pbrPart(octGeo(0.044), lavaCore, Math.cos(ra) * 1.06, 0.34 + (ri % 2) * 0.10, Math.sin(ra) * 1.06, 0.3, ra, 0, false);
    crackO.userData.lamp = crackC.userData.lamp = spark.userData.lamp = true;
    g.add(crackO, crackC, spark);
  }

  // 2) 7 根巨人堤道式高低错落六角玄武岩棱柱（双层倒角玄武岩冠板 cap-plates + 岩肩余烬光带！）
  const cols = [
    // [x, z, r, h, mat]
    [ 0.00,  0.00, 0.35, 3.04, basaltMid],
    [-0.50,  0.22, 0.28, 2.48, basaltTop],
    [ 0.52,  0.16, 0.27, 2.08, basaltMid],
    [-0.24, -0.52, 0.29, 2.66, basaltBase],
    [ 0.38, -0.44, 0.25, 1.66, basaltTop],
    [-0.64, -0.30, 0.22, 1.32, basaltMid],
    [ 0.12,  0.58, 0.24, 1.12, basaltBase],
  ];
  for (let ci = 0; ci < cols.length; ci++) {
    const [cx, cz, cr, ch, mat] = cols[ci];
    g.add(
      pbrPart(cylGeo(cr * 0.94, cr, ch, 6), mat, cx, ch * 0.5, cz, 0, 0.2, 0),
      // 双阶倒角六角玄武岩顶盖板（Beveled hexagonal basalt column cap-plates）
      pbrPart(cylGeo(cr * 0.88, cr * 1.00, 0.085, 6), basaltTop, cx, ch + 0.04, cz, 0, 0.2, 0, false),
      pbrPart(cylGeo(cr * 0.72, cr * 0.86, 0.070, 6), basaltTop, cx, ch + 0.115, cz, 0, 0.2, 0, false)
    );
    if (ci >= 1 && ci <= 3) {
      const capEmber = pbrPart(torusGeo(cr * 0.84, 0.016, 5, 6), lavaOuter, cx, ch + 0.08, cz, Math.PI / 2, 0, 0.2, false);
      capEmber.userData.lamp = true;
      g.add(capEmber);
    }
  }

  // 3) 冲天斜刺黑曜石主尖牙（峰值 y = 4.22）+ 主嵌壁熔岩微脉 + Wave 54 柱间三道炽燃熔岩纵缝与贴地碎岩台肩
  g.add(
    pbrPart(coneGeo(0.32, 1.88, 6), basaltTop, 0.08, 3.30, -0.04, 0.06, 0.35, -0.14),
    pbrPart(boxGeo(0.32, 0.14, 0.26), basaltMid, -0.88, 0.07,  0.64, 0,  0.42, 0),
    pbrPart(boxGeo(0.28, 0.12, 0.24), basaltTop,  0.84, 0.06, -0.62, 0, -0.38, 0)
  );
  const veinG = new THREE.Group();
  veinG.position.set(0.06, 1.56, 0.34);
  veinG.rotation.set(-0.04, 0.12, 0.10);
  const vOut = pbrPart(boxGeo(0.09, 1.32, 0.05), lavaOuter, 0, 0, 0, 0, 0, 0, false);
  const vIn  = pbrPart(boxGeo(0.038, 1.16, 0.06), lavaCore, 0, 0, 0, 0, 0, 0, false);
  vOut.userData.lamp = vIn.userData.lamp = true;
  veinG.add(vOut, vIn);
  g.add(veinG);
  const sideSeams = [
    [-0.28, 1.06,  0.34, 1.02,  0.42],
    [ 0.38, 0.92,  0.30, 0.88, -0.52],
    [-0.44, 0.86, -0.32, 0.80,  2.35],
  ];
  for (const [fx, fy, fz, fh, fry] of sideSeams) {
    const sOut = pbrPart(boxGeo(0.062, fh, 0.042), lavaOuter, fx, fy, fz, 0, fry, 0.05, false);
    const sIn  = pbrPart(boxGeo(0.026, fh * 0.86, 0.052), lavaCore, fx, fy, fz, 0, fry, 0.05, false);
    sOut.userData.lamp = sIn.userData.lamp = true;
    g.add(sOut, sIn);
  }
  // 4) Wave 65 玄武岩尖峰收藏级增丰（56m -> ~80m，严守 minY=0, maxY<=4.2828）：
  // 紫黑曜岩侧刺晶簇 + 4 根外围低阶护墩玄武岩柱 + 主柱锻铁龙缚禁箍与青铜铆钉 + 腾升余烬火星
  const obsCrystal = P(0x886b82, { roughness: 0.34, metalness: 0.44, emissive: 0x4e223a, emissiveIntensity: 0.46, envMapIntensity: 0.48 });
  const spireIron  = P(0x636f82, { roughness: 0.38, metalness: 0.54, emissive: 0x283244, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
  const spireBrass = P(0xd89c36, { roughness: 0.30, metalness: 0.64, emissive: 0x543408, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const outerCols = [
    [-0.92, -0.06, 0.19, 0.72, basaltMid],
    [ 0.90,  0.14, 0.18, 0.64, basaltTop],
    [-0.22,  0.92, 0.17, 0.58, basaltBase],
    [ 0.24, -0.90, 0.19, 0.68, basaltMid],
  ];
  for (const [ox, oz, or, oh, omat] of outerCols) {
    g.add(
      pbrPart(cylGeo(or * 0.92, or, oh, 6), omat, ox, oh * 0.5, oz, 0, 0.3, 0),
      pbrPart(cylGeo(or * 0.76, or * 0.92, 0.06, 6), basaltTop, ox, oh + 0.03, oz, 0, 0.3, 0, false)
    );
  }
  const spireShards = [
    [-0.56, 1.82,  0.42, 0.13, 0.92,  0.26,  0.34,  0.38],
    [ 0.62, 1.48,  0.30, 0.12, 0.84,  0.22, -0.40, -0.42],
    [-0.34, 1.98, -0.58, 0.12, 0.86, -0.32,  0.20,  0.28],
    [ 0.46, 1.24, -0.54, 0.11, 0.76, -0.28, -0.36, -0.34],
    [ 0.18, 1.10,  0.66, 0.10, 0.68,  0.36,  0.12, -0.20],
  ];
  for (const [sx, sy, sz, sr, sh, rx, ry, rz] of spireShards) {
    g.add(pbrPart(coneGeo(sr, sh, 4), obsCrystal, sx, sy, sz, rx, ry, rz, false));
    const spTip = pbrPart(octGeo(0.042), lavaCore, sx, sy + sh * 0.42, sz, 0.2, 0.5, 0, false);
    spTip.userData.lamp = true;
    g.add(spTip);
  }
  // 主尖峰中腰锻铁龙缚禁箍 + 4 枚青铜铆钉
  g.add(
    pbrPart(torusGeo(0.365, 0.034, 6, 16), spireIron,  0, 2.28, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.372, 0.014, 5, 16), spireBrass, 0, 2.31, 0, Math.PI / 2, 0, 0, false)
  );
  for (let ri = 0; ri < 4; ri++) {
    const ra = (ri / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(pbrPart(octGeo(0.036), spireBrass, Math.cos(ra) * 0.385, 2.28, Math.sin(ra) * 0.385, 0, 0, 0, false));
  }

  g.userData.basaltSpire = true;
  return g;
}

/**
 * 博物馆级三大战场生态雕塑乔木（Battlefield Biome Perimeter Trees — 替换通用单调外围树）
 * 精准贴地 minY = 0，100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48, dark < 10%)
 * @param {'grass'|'forest'|'waste'} [biome='grass']
 *   - 'grass'  : 皇家牧野巨橡（苔藓根石 + 盘结板根 + 向阳金翠冠簇, h ~ 3.45）
 *   - 'forest' : 远古林地哨卫松柏（雕凿外张松根 + 苔藓根石 + 五阶松冠 + 12 枚琥珀提灯花蕾, h ~ 4.02）
 *   - 'waste'  : 荒漠风蚀扭曲金合欢（向阳砂岩垒石基座 + 荒漠丛草点缀 + 迎风弯干伞冠, h ~ 3.12）
 */
export function makeBattleTreeModel(biome = 'grass') {
  const g = new THREE.Group();
  const key = (biome === 'forest' || biome === 'waste') ? biome : 'grass';

  if (key === 'grass') {
    // 1) 皇家牧野巨橡（Royal Meadow Oak, h ~ 3.45）
    const mossBase  = P(0x557b42, { roughness: 0.90, metalness: 0.02, emissive: 0x263820, emissiveIntensity: 0.34, envMapIntensity: 0.38 });
    const stoneMoss = P(0x9ca096, { roughness: 0.84, metalness: 0.04, emissive: 0x2a2c28, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const barkMain  = P(0x7f5738, { roughness: 0.84, metalness: 0.04, emissive: 0x3a2616, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
    const barkLight = P(0x9a6c46, { roughness: 0.80, metalness: 0.04, emissive: 0x382516, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const leafDeep  = P(0x3e8840, { roughness: 0.76, metalness: 0.03, emissive: 0x224624, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
    const leafMid   = P(0x54a44a, { roughness: 0.72, metalness: 0.03, emissive: 0x244822, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const leafSun   = P(0x80bc4a, { roughness: 0.68, metalness: 0.03, emissive: 0x28401a, emissiveIntensity: 0.26, envMapIntensity: 0.44 });
    const leafCrown = P(0x9cd056, { roughness: 0.66, metalness: 0.03, emissive: 0x2a4018, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
    const bloomGold = P(0xffdf6b, { roughness: 0.54, metalness: 0.04, emissive: 0x705400, emissiveIntensity: 0.16, envMapIntensity: 0.44 });
    const bloomCoral = P(0xf47b6a, { roughness: 0.54, metalness: 0.04, emissive: 0x5c1f18, emissiveIntensity: 0.14, envMapIntensity: 0.44 });

    // 贴地根丘 + 5 根外张粗壮橡木板根扶壁 + 4 块嵌苔根石（Mossy base stones，minY === 0）
    g.add(
      pbrPart(cylGeo(0.56, 0.70, 0.14, 8), mossBase, 0, 0.07, 0),
      pbrPart(cylGeo(0.18, 0.30, 1.56, 8), barkMain, 0, 0.82, 0)
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.2;
      const rG = new THREE.Group();
      rG.rotation.y = a;
      rG.add(pbrPart(boxGeo(0.14, 0.34, 0.34), i % 2 === 0 ? barkMain : barkLight, 0, 0.26, 0.28, 0.44, 0, 0));
      g.add(rG);
    }
    const baseStones = [
      [-0.46, 0.23,  0.34, 0.18],
      [ 0.48, 0.21,  0.28, 0.16],
      [-0.24, 0.21, -0.48, 0.16],
      [ 0.36, 0.23, -0.40, 0.18],
    ];
    for (const [sx, sy, sz, sr] of baseStones) {
      g.add(
        pbrPart(dodecGeo(sr), stoneMoss, sx, sy, sz, 0.15, sx * 2, 0.1),
        pbrPart(boxGeo(sr * 1.4, 0.055, sr * 1.3), leafMid, sx, sy + sr * 0.72, sz, 0.08, sx, 0, false)
      );
    }
    // Wave 54：根石间隙舒展林地蕨叶与暖色牧野草花（Woodland ferns & wildflowers，maxY 严格不变）
    const oakFerns = [
      [-0.56, 0.20,  0.04,  0.46,  0.90,  0.34],
      [ 0.10, 0.20,  0.54,  0.56, -0.10, -0.18],
      [ 0.54, 0.20, -0.06, -0.44, -0.82, -0.36],
      [-0.08, 0.20, -0.54, -0.52,  0.22,  0.20],
      [-0.36, 0.22,  0.46,  0.50,  0.48,  0.24],
    ];
    for (const [fx, fy, fz, ax, ay, az] of oakFerns) {
      g.add(pbrPart(boxGeo(0.095, 0.32, 0.026), leafMid, fx, fy, fz, ax, ay, az, false));
    }
    const oakBlooms = [
      [-0.50, 0.28,  0.14, bloomGold],
      [ 0.18, 0.27,  0.56, bloomCoral],
      [ 0.52, 0.28, -0.16, bloomGold],
      [-0.18, 0.26, -0.56, bloomCoral],
    ];
    for (const [bx, by, bz, bMat] of oakBlooms) {
      g.add(
        pbrPart(cylGeo(0.012, 0.014, 0.18, 5), leafMid, bx, by - 0.10, bz, 0, 0, 0, false),
        pbrPart(octGeo(0.052), bMat, bx, by, bz, 0.25, 0.5, 0, false)
      );
    }
    // 三叉外展粗木主枝
    const boughs = [
      [ 0.36, 1.82,  0.14,  0.14, 0.2, -0.58],
      [-0.38, 1.88, -0.10, -0.12, 0.4,  0.62],
      [ 0.04, 1.90, -0.34, -0.56, 0.0,  0.08],
    ];
    for (const [bx, by, bz, ax, ay, az] of boughs) {
      g.add(pbrPart(cylGeo(0.08, 0.14, 0.96, 6), barkLight, bx, by, bz, ax, ay, az));
    }
    // 12 团错落丰茂的多层向阳橡树冠簇（含 4 团顶层暖阳金翠叶簇 Sunlit canopy clusters，峰值 y ~ 3.45）
    const lobes = [
      [ 0.00, 2.76,  0.00, 0.78, leafMid,   1.15, 0.86, 1.12],
      [-0.64, 2.38,  0.24, 0.56, leafDeep,  1.08, 0.82, 1.04],
      [ 0.68, 2.34,  0.18, 0.58, leafMid,   1.10, 0.84, 1.06],
      [ 0.08, 2.42, -0.62, 0.56, leafDeep,  1.06, 0.84, 1.02],
      [-0.44, 2.50, -0.44, 0.50, leafMid,   1.04, 0.86, 1.04],
      [ 0.48, 2.58, -0.36, 0.52, leafSun,   1.06, 0.82, 1.02],
      [-0.18, 2.98,  0.22, 0.48, leafSun,   1.12, 0.82, 1.08],
      [ 0.28, 2.94,  0.16, 0.46, leafSun,   1.08, 0.80, 1.04],
      // 向阳顶冠暖金翠簇
      [ 0.04, 3.16,  0.06, 0.36, leafCrown, 1.16, 0.78, 1.10],
      [ 0.56, 2.74,  0.34, 0.34, leafCrown, 1.08, 0.76, 1.04],
      [-0.52, 2.72,  0.36, 0.34, leafSun,   1.08, 0.78, 1.04],
      [ 0.26, 2.86, -0.44, 0.32, leafCrown, 1.06, 0.76, 1.02],
    ];
    for (const [lx, ly, lz, lr, mat, sx, sy, sz] of lobes) {
      const m = pbrPart(dodecGeo(lr), mat, lx, ly, lz, 0.2, lx + lz, 0.15);
      m.scale.set(sx, sy, sz);
      g.add(m);
    }
    // Wave 64 皇家牧野巨橡精雕增丰（43m -> ~69m，严守 minY=0, maxY<=3.6521）：
    // 1) 树干纵棱树皮筋脊 + 树节木瘤 + 3 枚低枝次级横杈 + 2 组橡木树皮暖金木耳菌阶
    const oakFungus = P(0xdca854, { roughness: 0.68, metalness: 0.04, emissive: 0x3a260a, emissiveIntensity: 0.16, envMapIntensity: 0.42 });
    for (let bi = 0; bi < 6; bi++) {
      const ba = (bi / 6) * Math.PI * 2 + 0.18;
      g.add(pbrPart(boxGeo(0.055, 1.32, 0.068), bi % 2 === 0 ? barkLight : barkMain, Math.cos(ba) * 0.22, 0.84, Math.sin(ba) * 0.22, 0, -ba, 0, false));
    }
    g.add(
      pbrPart(dodecGeo(0.11), barkLight, 0.18, 1.12,  0.14, 0.2, 0.5, 0.1, false),
      pbrPart(dodecGeo(0.09), barkMain, -0.16, 1.38, -0.12, 0.1, -0.4, 0.2, false),
      // 次级托冠枝杈
      pbrPart(cylGeo(0.055, 0.090, 0.72, 6), barkMain,   0.54, 2.04, -0.26, -0.24,  0.30, -0.78, false),
      pbrPart(cylGeo(0.055, 0.090, 0.72, 6), barkLight, -0.52, 2.06,  0.22,  0.26, -0.28,  0.76, false),
      pbrPart(cylGeo(0.050, 0.085, 0.68, 6), barkMain,   0.12, 2.10,  0.42,  0.66,  0.10, -0.14, false),
      // 树干侧面阶梯林地木耳菌环
      pbrPart(cylGeo(0.095, 0.070, 0.028, 7), oakFungus, -0.22, 0.66,  0.18, 0.10, 0.5, 0, false),
      pbrPart(cylGeo(0.072, 0.054, 0.024, 7), oakFungus, -0.20, 0.74,  0.19, 0.10, 0.5, 0, false),
      pbrPart(cylGeo(0.085, 0.062, 0.026, 7), oakFungus,  0.22, 0.56, -0.14, -0.10, -0.4, 0, false),
      pbrPart(cylGeo(0.064, 0.048, 0.022, 7), oakFungus,  0.21, 0.63, -0.15, -0.10, -0.4, 0, false)
    );
    // 2) 中层丰茂光影叶簇（高度严格控制在 y <= 2.98，maxY 零增高）+ 根丘苔藓护墩
    const subLobes = [
      [-0.78, 2.16, -0.18, 0.36, leafDeep,  1.06, 0.78, 1.02],
      [ 0.76, 2.14, -0.16, 0.36, leafMid,   1.06, 0.78, 1.02],
      [ 0.04, 2.24,  0.66, 0.38, leafSun,   1.10, 0.78, 1.04],
      [-0.42, 2.22,  0.54, 0.34, leafMid,   1.04, 0.80, 1.00],
      [ 0.44, 2.26,  0.50, 0.34, leafCrown, 1.06, 0.78, 1.02],
      [-0.18, 2.28, -0.68, 0.36, leafDeep,  1.08, 0.80, 1.02],
    ];
    for (const [lx, ly, lz, lr, mat, sx, sy, sz] of subLobes) {
      const sm = pbrPart(dodecGeo(lr), mat, lx, ly, lz, 0.16, lx * 2 + lz, 0.12, false);
      sm.scale.set(sx, sy, sz);
      g.add(sm);
    }
    for (let mi = 0; mi < 3; mi++) {
      const ma = (mi / 3) * Math.PI * 2 + 0.52;
      g.add(pbrPart(boxGeo(0.24, 0.08, 0.18), mossBase, Math.cos(ma) * 0.44, 0.14, Math.sin(ma) * 0.44, 0, -ma, 0, false));
    }
    // Wave 66 皇家牧野巨橡收藏级全覆（67m -> 79m，严守 minY=0, maxY<=3.6521）：
    // 4 根外延根须爪 + 4 簇攀树常青藤蔓叶 + 4 团树冠外缘层次叶簇（高度 <= 3.06，maxY 严格不变）
    for (let ri = 0; ri < 4; ri++) {
      const ra = (ri / 4) * Math.PI * 2 + 0.55;
      g.add(pbrPart(cylGeo(0.028, 0.052, 0.34, 6), ri % 2 === 0 ? barkLight : barkMain, Math.cos(ra) * 0.42, 0.21, Math.sin(ra) * 0.42, 0.52, -ra, 0.32, false));
    }
    for (const [ix, iy, iz, iry] of [[0.20, 0.92, 0.18, 0.4], [-0.21, 1.18, 0.16, -0.5], [0.16, 1.42, -0.18, 2.2], [-0.18, 0.78, -0.20, -2.4]]) {
      g.add(pbrPart(boxGeo(0.11, 0.22, 0.036), leafMid, ix, iy, iz, 0.12, iry, 0.18, false));
    }
    const extraOakLobes = [
      [-0.70, 2.66, -0.18, 0.30, leafSun,   1.06, 0.76, 1.02],
      [ 0.72, 2.64, -0.12, 0.30, leafCrown, 1.06, 0.76, 1.02],
      [-0.14, 2.62,  0.64, 0.32, leafMid,   1.08, 0.76, 1.04],
      [ 0.16, 2.74, -0.62, 0.30, leafSun,   1.06, 0.76, 1.02],
    ];
    for (const [lx, ly, lz, lr, mat, sx, sy, sz] of extraOakLobes) {
      const m = pbrPart(dodecGeo(lr), mat, lx, ly, lz, 0.14, lx + lz, 0.10, false);
      m.scale.set(sx, sy, sz);
      g.add(m);
    }
  } else if (key === 'forest') {
    // 2) 远古林地哨卫松柏（Ancient Sylvan Sentinel Pine, h ~ 4.02）
    const rockMat   = P(0x8c9486, { roughness: 0.86, metalness: 0.04, envMapIntensity: 0.40 });
    const mossMat   = P(0x4f924b, { roughness: 0.84, metalness: 0.03, envMapIntensity: 0.40 });
    const barkDark  = P(0x745238, { roughness: 0.84, metalness: 0.04, envMapIntensity: 0.40 });
    const barkRoot  = P(0x8a6444, { roughness: 0.80, metalness: 0.04, envMapIntensity: 0.42 });
    const pineDeep  = P(0x327448, { roughness: 0.78, metalness: 0.04, envMapIntensity: 0.40 });
    const pineMid   = P(0x438e56, { roughness: 0.74, metalness: 0.04, envMapIntensity: 0.42 });
    const pineSun   = P(0x60aa66, { roughness: 0.70, metalness: 0.04, envMapIntensity: 0.44 });
    const lichenMat = P(0xc8d484, { roughness: 0.76, metalness: 0.03, envMapIntensity: 0.42 });
    const budGlow   = P(0xffd058, { roughness: 0.24, metalness: 0.06, emissive: 0xf59214, emissiveIntensity: 1.24, envMapIntensity: 0.46 });
    const budCore   = P(0xfff6c4, { roughness: 0.18, metalness: 0.04, emissive: 0xffe070, emissiveIntensity: 1.38, envMapIntensity: 0.46 });

    // 阶梯苔藓根石 + 5 根雕凿外张松柏板根（Sculpted trunk roots）+ 挺拔古柏主干（minY = 0）
    g.add(
      pbrPart(cylGeo(0.54, 0.68, 0.18, 7), rockMat, 0, 0.09, 0, 0, 0.2, 0),
      pbrPart(cylGeo(0.08, 0.24, 3.24, 8), barkDark, 0, 1.66, 0)
    );
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.15;
      const rG = new THREE.Group();
      rG.rotation.y = a;
      rG.add(pbrPart(boxGeo(0.12, 0.34, 0.36), i % 2 === 0 ? barkRoot : barkDark, 0, 0.24, 0.24, 0.48, 0, 0));
      g.add(rG);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      g.add(
        pbrPart(boxGeo(0.32, 0.24, 0.28), rockMat, Math.cos(a) * 0.44, 0.12, Math.sin(a) * 0.44, 0, -a, 0),
        pbrPart(boxGeo(0.28, 0.07, 0.24), mossMat, Math.cos(a) * 0.44, 0.25, Math.sin(a) * 0.44, 0, -a, 0, false)
      );
      // Wave 54：根石间隙古林蕨叶与发光琥珀幼菇（Woodland ferns & glowing root spore buds）
      const fa = a + Math.PI / 4;
      g.add(pbrPart(boxGeo(0.095, 0.30, 0.026), mossMat, Math.cos(fa) * 0.54, 0.19, Math.sin(fa) * 0.54, 0.48, -fa, 0.18, false));
      const mx = Math.cos(fa + 0.22) * 0.48, mz = Math.sin(fa + 0.22) * 0.48;
      g.add(pbrPart(cylGeo(0.016, 0.022, 0.11, 6), lichenMat, mx, 0.14, mz, 0, 0, 0, false));
      const mCap = pbrPart(coneGeo(0.064, 0.056, 7), budGlow, mx, 0.21, mz, 0, 0, 0, false);
      const mCore = pbrPart(octGeo(0.028), budCore, mx, 0.19, mz, 0, 0.4, 0, false);
      mCap.userData.lamp = mCore.userData.lamp = true;
      g.add(mCap, mCore);
    }
    // 五阶错峰雕塑针叶松冠（总高严控 ~4.02）
    const tiers = [
      [1.46, 1.12, 0.96, pineDeep, 0.00],
      [2.02, 0.94, 0.88, pineMid,  0.45],
      [2.56, 0.76, 0.82, pineDeep, 0.90],
      [3.08, 0.56, 0.76, pineMid,  1.35],
      [3.60, 0.36, 0.84, pineSun,  1.80],
    ];
    for (const [ty, tr, th, mat, ry] of tiers) {
      g.add(pbrPart(coneGeo(tr, th, 7), mat, 0, ty, 0, 0, ry, 0));
    }
    // 檐下垂挂淡金地衣帘须 + 三阶 12 枚精细琥珀提灯荧光花蕾（Crisp amber lantern-buds, userData.lamp = true）
    const addLanternBud = (bx, by, bz, sc = 1) => {
      g.add(pbrPart(cylGeo(0.012, 0.012, 0.12 * sc, 5), lichenMat, bx, by + 0.08 * sc, bz, 0, 0, 0, false));
      const bOut = pbrPart(octGeo(0.076 * sc), budGlow, bx, by, bz, 0, bx + bz, 0, false);
      const bIn  = pbrPart(octGeo(0.044 * sc), budCore, bx, by - 0.01, bz, 0, 0.4, 0, false);
      bOut.userData.lamp = bIn.userData.lamp = true;
      g.add(bOut, bIn);
    };
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const lx = Math.cos(a) * 0.94, lz = Math.sin(a) * 0.94;
      g.add(pbrPart(coneGeo(0.062, 0.34, 5), lichenMat, lx, 0.86, lz, Math.PI, 0, 0, false));
      addLanternBud(Math.cos(a) * 1.04, 0.96, Math.sin(a) * 1.04, 1.0);
      const a2 = a + Math.PI / 4;
      addLanternBud(Math.cos(a2) * 0.86, 1.54, Math.sin(a2) * 0.86, 0.88);
      const a3 = a + Math.PI / 8;
      addLanternBud(Math.cos(a3) * 0.68, 2.12, Math.sin(a3) * 0.68, 0.76);
    }
  } else {
    // 3) 荒漠风蚀扭曲金合欢（Arid Desert Twisted Acacia, h ~ 3.12）
    const sandStone  = P(0xc8aa7c, { roughness: 0.88, metalness: 0.04, envMapIntensity: 0.40 });
    const sandLight  = P(0xe0c496, { roughness: 0.82, metalness: 0.04, envMapIntensity: 0.42 });
    const woodBleach = P(0x987b5e, { roughness: 0.82, metalness: 0.04, emissive: 0x241a10, emissiveIntensity: 0.18, envMapIntensity: 0.42 });
    const woodPale   = P(0xb09274, { roughness: 0.78, metalness: 0.04, emissive: 0x261c12, emissiveIntensity: 0.16, envMapIntensity: 0.42 });
    const tuftOlive  = P(0x88984a, { roughness: 0.74, metalness: 0.03, emissive: 0x2e3416, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const tuftGold   = P(0xb0b65c, { roughness: 0.70, metalness: 0.03, emissive: 0x363818, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
    const dryGrass   = P(0xcfb860, { roughness: 0.72, metalness: 0.03, emissive: 0x342c14, emissiveIntensity: 0.24, envMapIntensity: 0.42 });

    // 向阳砂岩垒石基座 + Wave 54 水平砂岩沉积层理阶板 + 荒漠卵石堆（minY === 0）+ 6 簇荒漠干草点缀
    g.add(
      pbrPart(cylGeo(0.56, 0.72, 0.16, 7), sandStone, 0, 0.08, 0, 0, 0.2, 0),
      pbrPart(cylGeo(0.62, 0.67, 0.044, 7), sandLight, 0, 0.088, 0, 0, 0.2, 0, false),
      pbrPart(boxGeo(0.38, 0.24, 0.30), sandLight, -0.34, 0.12,  0.22, 0, 0.35, 0),
      pbrPart(boxGeo(0.42, 0.036, 0.34), sandStone, -0.34, 0.18,  0.22, 0, 0.35, 0, false),
      pbrPart(boxGeo(0.32, 0.20, 0.26), sandStone,  0.38, 0.10, -0.18, 0, -0.42, 0),
      pbrPart(boxGeo(0.36, 0.032, 0.30), sandLight,  0.38, 0.16, -0.18, 0, -0.42, 0, false),
      pbrPart(boxGeo(0.24, 0.06, 0.18), sandLight, -0.18, 0.03,  0.56, 0,  0.24, 0, false),
      pbrPart(boxGeo(0.22, 0.05, 0.16), sandStone,  0.26, 0.025, -0.52, 0, -0.30, 0, false)
    );
    const pebbles = [
      [ 0.32, 0.17,  0.36, 0.13],
      [-0.44, 0.16, -0.26, 0.12],
      [ 0.04, 0.17,  0.48, 0.12],
      [-0.12, 0.16, -0.46, 0.11],
      [ 0.48, 0.15,  0.10, 0.10],
      [-0.24, 0.26,  0.22, 0.09],
    ];
    for (const [px, py, pz, pr] of pebbles) {
      g.add(pbrPart(dodecGeo(pr), pr > 0.11 ? sandLight : sandStone, px, py, pz, 0.12, px * 3, 0.08, false));
    }
    for (let ti = 0; ti < 6; ti++) {
      const ta = (ti / 6) * Math.PI * 2 + 0.3;
      const tx = Math.cos(ta) * 0.50, tz = Math.sin(ta) * 0.50;
      g.add(
        pbrPart(boxGeo(0.045, 0.26, 0.022), ti % 2 === 0 ? dryGrass : tuftOlive, tx, 0.18, tz, 0.38, -ta, 0.16, false),
        pbrPart(boxGeo(0.036, 0.20, 0.020), tuftGold, tx * 0.92, 0.16, tz * 0.92, -0.34, -ta + 0.4, -0.14, false)
      );
    }
    // 迎风曲折二段枯木主干 + 平滑树杈主节 + 3 根严密相连的水平伸展伞盖大枝（零断缝！minY === 0）
    g.add(
      pbrPart(cylGeo(0.16, 0.24, 1.24, 7), woodBleach, -0.06, 0.68, 0, 0.06, 0,  0.16),
      pbrPart(cylGeo(0.12, 0.16, 1.12, 7), woodPale,    0.04, 1.66, -0.04, -0.08, 0, -0.26),
      pbrPart(sphGeo(0.13),                woodPale,    0.16, 2.12, -0.06),
      // 三根由主干分叉点 (0.16, 2.12, -0.06) 无缝向外伸展的金合欢大枝
      pbrPart(cylGeo(0.055, 0.095, 1.20, 6), woodPale,    0.62, 2.34,  0.12,  0.22, 0.18, -1.10),
      pbrPart(cylGeo(0.055, 0.092, 1.16, 6), woodBleach, -0.34, 2.28,  0.14,  0.26, -0.24,  1.12),
      pbrPart(cylGeo(0.050, 0.088, 1.08, 6), woodPale,    0.04, 2.38, -0.48, -1.04, 0.0,   0.18)
    );
    // 8 团日晒橄榄金平展伞状稀疏树冠（峰值严控 ~3.12）
    const pads = [
      [ 0.18, 2.86, -0.08, 0.66, tuftGold,  1.45, 0.42, 1.32],
      [ 1.06, 2.58,  0.28, 0.56, tuftOlive, 1.48, 0.38, 1.26],
      [-0.86, 2.48,  0.34, 0.54, tuftOlive, 1.42, 0.38, 1.24],
      [-0.14, 2.70, -0.82, 0.52, tuftGold,  1.38, 0.38, 1.28],
      [ 0.72, 2.72, -0.36, 0.46, tuftGold,  1.36, 0.36, 1.22],
      [-0.46, 2.66,  0.02, 0.44, tuftOlive, 1.32, 0.38, 1.18],
      [ 0.34, 2.98,  0.18, 0.34, dryGrass,  1.30, 0.34, 1.18],
      [-0.64, 2.64,  0.48, 0.32, dryGrass,  1.24, 0.34, 1.14],
    ];
    for (const [px, py, pz, pr, mat, sx, sy, sz] of pads) {
      const m = pbrPart(dodecGeo(pr), mat, px, py, pz, 0.1, px, 0.1);
      m.scale.set(sx, sy, sz);
      g.add(m);
    }
    // Wave 64 荒漠扭曲金合欢精雕增丰（40m -> ~68m，严守 minY=0, maxY<=3.3006）：
    // 1) 5 根紧扣砂岩丘的苍白露地盘根 + 主干树节扭棱 + 根畔风蚀青金石古道标石垒
    const lapisRelic = P(0x2b62a4, { roughness: 0.52, metalness: 0.16, emissive: 0x0c2448, emissiveIntensity: 0.18, envMapIntensity: 0.44 });
    const goldRelic  = P(0xe8b63c, { roughness: 0.30, metalness: 0.64, emissive: 0x5c3c04, emissiveIntensity: 0.20, envMapIntensity: 0.48 });
    for (let ri = 0; ri < 5; ri++) {
      const ra = (ri / 5) * Math.PI * 2 + 0.15;
      const rG = new THREE.Group();
      rG.rotation.y = ra;
      rG.add(pbrPart(boxGeo(0.11, 0.26, 0.34), ri % 2 === 0 ? woodBleach : woodPale, 0, 0.22, 0.24, 0.50, 0, 0, false));
      g.add(rG);
    }
    // 根侧荒漠青金鎏金小道标石（Desert waymarker cairn，增强沙海探索叙事）
    g.add(
      pbrPart(boxGeo(0.18, 0.34, 0.14), sandLight,  0.42, 0.27, 0.24, 0, -0.38, -0.06, false),
      pbrPart(boxGeo(0.20, 0.036, 0.16), lapisRelic, 0.42, 0.36, 0.24, 0, -0.38, -0.06, false),
      pbrPart(boxGeo(0.21, 0.024, 0.17), goldRelic,  0.42, 0.39, 0.24, 0, -0.38, -0.06, false),
      pbrPart(octGeo(0.032),             goldRelic,  0.42, 0.46, 0.24, 0,  0.4,  0,     false)
    );
    // 2) 主干扭曲风蚀木棱 + 4 根次级伞冠细叉 + 5 簇树冠下垂枯藤 + 5 团中层层次叶簇（高度 <= 2.90，maxY 严格不变）
    g.add(
      pbrPart(boxGeo(0.055, 1.08, 0.062), woodPale,   -0.18, 0.72,  0.08,  0.06,  0.3,  0.16, false),
      pbrPart(boxGeo(0.052, 1.02, 0.058), woodBleach,  0.08, 0.70, -0.10,  0.06, -0.4,  0.16, false),
      pbrPart(dodecGeo(0.10),             woodBleach, -0.12, 1.18,  0.06,  0.2,   0.4,  0.1,  false),
      pbrPart(cylGeo(0.034, 0.062, 0.78, 6), woodPale,    0.88, 2.52, -0.14, -0.24,  0.32, -1.16, false),
      pbrPart(cylGeo(0.034, 0.060, 0.76, 6), woodBleach, -0.68, 2.46, -0.10, -0.22, -0.34,  1.14, false),
      pbrPart(cylGeo(0.032, 0.058, 0.72, 6), woodPale,    0.34, 2.56,  0.38,  0.74,  0.22, -0.64, false),
      pbrPart(cylGeo(0.032, 0.056, 0.70, 6), woodBleach, -0.34, 2.52, -0.44, -0.82, -0.20,  0.54, false)
    );
    const vines = [
      [ 0.92, 2.26,  0.32, 0.34],
      [-0.78, 2.18,  0.28, 0.32],
      [ 0.08, 2.40, -0.74, 0.30],
      [ 0.56, 2.42, -0.32, 0.28],
      [-0.36, 2.34,  0.18, 0.30],
    ];
    for (const [vx, vy, vz, vh] of vines) {
      g.add(pbrPart(coneGeo(0.044, vh, 5), dryGrass, vx, vy, vz, Math.PI, vx * 2, 0, false));
    }
    const extraPads = [
      [ 1.24, 2.50, -0.06, 0.36, tuftGold,  1.38, 0.34, 1.20],
      [-1.08, 2.42, -0.04, 0.34, tuftOlive, 1.36, 0.34, 1.18],
      [ 0.48, 2.66,  0.52, 0.38, tuftOlive, 1.32, 0.36, 1.22],
      [-0.44, 2.60, -0.56, 0.36, tuftGold,  1.34, 0.34, 1.20],
      [ 0.04, 2.74,  0.36, 0.36, dryGrass,  1.28, 0.34, 1.16],
    ];
    for (const [px, py, pz, pr, mat, sx, sy, sz] of extraPads) {
      const m = pbrPart(dodecGeo(pr), mat, px, py, pz, 0.08, px * 2, 0.08, false);
      m.scale.set(sx, sy, sz);
      g.add(m);
    }
    // Wave 66 荒漠金合欢收藏级全覆（66m -> 78m，严守 minY=0, maxY<=3.3006）：
    // 4 块风化砂岩台肩护石 + 4 根树冠细叉小枝 + 4 团外沿日晒金橄榄树冠小簇（高度 <= 2.86）
    g.add(
      pbrPart(boxGeo(0.26, 0.09, 0.18), sandStone, -0.46, 0.095,  0.42, 0,  0.42, 0, false),
      pbrPart(boxGeo(0.24, 0.09, 0.18), sandLight,  0.48, 0.095, -0.38, 0, -0.48, 0, false),
      pbrPart(boxGeo(0.22, 0.08, 0.16), sandLight, -0.44, 0.090, -0.42, 0,  0.64, 0, false),
      pbrPart(boxGeo(0.22, 0.08, 0.16), sandStone,  0.44, 0.090,  0.42, 0, -0.62, 0, false),
      pbrPart(cylGeo(0.024, 0.044, 0.56, 5), woodPale,    0.86, 2.46,  0.34,  0.34, 0.24, -1.04, false),
      pbrPart(cylGeo(0.024, 0.044, 0.54, 5), woodBleach, -0.74, 2.42,  0.30,  0.32, -0.26, 1.06, false),
      pbrPart(cylGeo(0.022, 0.040, 0.50, 5), woodPale,   -0.16, 2.50, -0.72, -1.02, 0.12,  0.22, false),
      pbrPart(cylGeo(0.022, 0.040, 0.48, 5), woodBleach,  0.54, 2.52, -0.42, -0.78, -0.22, -0.82, false)
    );
    const crownFringe = [
      [ 1.06, 2.66,  0.46, 0.28, dryGrass,  1.30, 0.32, 1.16],
      [-0.92, 2.58,  0.46, 0.28, tuftGold,  1.28, 0.32, 1.14],
      [-0.14, 2.74, -0.96, 0.28, tuftOlive, 1.30, 0.32, 1.16],
      [ 0.68, 2.78, -0.56, 0.28, dryGrass,  1.26, 0.32, 1.14],
    ];
    for (const [px, py, pz, pr, mat, sx, sy, sz] of crownFringe) {
      const m = pbrPart(dodecGeo(pr), mat, px, py, pz, 0.08, px + pz, 0.08, false);
      m.scale.set(sx, sy, sz);
      g.add(m);
    }
  }

  g.userData.battleTree = true;
  g.userData.biome = key;
  return g;
}
