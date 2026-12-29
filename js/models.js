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

// ---------- 马（英雄/骑士共用） ----------
function makeHorsebody(coat, dark) {
  const g = new THREE.Group();
  const body = sph(0.32, coat, 0, 0.56, 0);
  body.scale.set(1, 0.85, 1.6);
  g.add(body);
  const chest = sph(0.24, coat, 0, 0.58, 0.42);
  chest.scale.set(0.9, 0.95, 1);
  g.add(chest);
  const neck = cyl(0.09, 0.14, 0.45, coat, 0, 0.82, 0.5);
  neck.rotation.x = 0.55;
  g.add(neck);
  const head = box(0.15, 0.17, 0.34, coat, 0, 1.0, 0.62);
  head.rotation.x = 0.35;
  g.add(head);
  g.add(cone(0.04, 0.1, dark, -0.06, 1.12, 0.52));
  g.add(cone(0.04, 0.1, dark, 0.06, 1.12, 0.52));
  // 鬃毛
  g.add(box(0.06, 0.3, 0.22, dark, 0, 0.95, 0.38));
  // 尾巴
  const tail = cone(0.07, 0.45, dark, 0, 0.55, -0.55);
  tail.rotation.x = -2.2;
  g.add(tail);
  // 腿（用于行走摆动动画）
  const legs = [];
  [[-0.16, 0.32], [0.16, 0.32], [-0.16, -0.32], [0.16, -0.32]].forEach(([x, z]) => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.42, z);
    const upper = cyl(0.055, 0.04, 0.42, coat, 0, -0.21, 0);
    leg.add(upper);
    leg.add(sph(0.05, dark, 0, -0.42, 0));
    g.add(leg);
    legs.push(leg);
  });
  return { group: g, legs, head };
}

// ---------- 战场/野怪单位 ----------
export function makeUnit(type, side) {
  const upgraded = !!UPGRADE_BASE[type];
  const baseType = UPGRADE_BASE[type] || type;
  const g = new THREE.Group();
  const anim = {};
  const ringC = upgraded ? 0xd4af37 : (side === 0 ? 0x3b82f6 : 0xef4444);
  const ring = mesh(torusGeo(0.42, 0.05, 8, 24), M(ringC), 0, 0.04, 0);
  ring.rotation.x = -Math.PI / 2;
  ring.castShadow = false;
  g.add(ring);
  g.userData.ring = ring;
  const teamC = TEAM[side];

  // 人形单位通用件：队伍色披风
  const addCape = (y = 0.62, w = 0.3, h = 0.42) => {
    const cape = mesh(planeGeo(w, h), M(teamC, { side: THREE.DoubleSide }), 0, y, -0.17);
    cape.rotation.x = 0.22;
    g.add(cape);
    anim.cape = cape;
  };

  switch (baseType) {
    case 'pikeman': {
      g.add(cyl(0.16, 0.21, 0.5, 0x7f96b8, 0, 0.5, 0));
      g.add(box(0.2, 0.3, 0.05, teamC, 0, 0.48, 0.19)); // 队色胸甲
      g.add(sph(0.14, SKIN, 0, 0.88, 0));
      g.add(cone(0.16, 0.22, 0x5a6b80, 0, 1.02, 0));
      const spear = cyl(0.022, 0.022, 1.15, 0x8a6b3d, 0.24, 0.62, 0);
      spear.rotation.z = -0.12; g.add(spear);
      g.add(cone(0.045, 0.16, 0xcfd6dd, 0.31, 1.22, 0));
      addCape();
      break;
    }
    case 'archer': {
      g.add(cyl(0.15, 0.2, 0.48, 0x3f8f4f, 0, 0.49, 0));
      g.add(sph(0.13, SKIN, 0, 0.86, 0));
      g.add(cone(0.16, 0.24, 0x2c6b38, 0, 0.98, 0));
      const bow = mesh(torusGeo(0.2, 0.022, 6, 16, Math.PI * 1.4), M(0x8a6b3d), 0.24, 0.6, 0);
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2 - 0.7); g.add(bow);
      g.add(box(0.1, 0.26, 0.12, 0x6b4f2a, -0.14, 0.62, -0.12));
      addCape(0.58, 0.26, 0.36);
      break;
    }
    case 'griffin': {
      const body = sph(0.3, 0xc9963c, 0, 0.44, 0); body.scale.set(1, 0.75, 1.35); g.add(body);
      g.add(sph(0.16, 0xf0e6d0, 0, 0.62, 0.38));           // 鹰头
      const beak = cone(0.07, 0.16, 0xe0a92e, 0, 0.58, 0.55);
      beak.rotation.x = Math.PI / 2; g.add(beak);
      g.add(sph(0.03, 0x222222, -0.07, 0.66, 0.48));       // 眼
      g.add(sph(0.03, 0x222222, 0.07, 0.66, 0.48));
      // 三层羽翼
      const mkWing = s => {
        const wing = new THREE.Group();
        wing.position.set(0.18 * s, 0.56, -0.02);
        for (let i = 0; i < 3; i++) {
          const f = box(0.42 - i * 0.09, 0.035, 0.24 - i * 0.04, i ? 0xe8dcc0 : 0xf0e6d0, (0.24 - i * 0.02) * s, i * 0.05, -i * 0.05);
          wing.add(f);
        }
        wing.rotation.z = -0.45 * s;
        g.add(wing);
        return wing;
      };
      anim.wings = [mkWing(-1), mkWing(1)];
      anim.wingBase = 0.45;
      const tail = cyl(0.03, 0.05, 0.4, 0xc9963c, 0, 0.42, -0.48); tail.rotation.x = 1.2; g.add(tail);
      break;
    }
    case 'swordsman': {
      g.add(cyl(0.19, 0.24, 0.55, 0x8d99ae, 0, 0.52, 0));
      g.add(box(0.22, 0.4, 0.06, teamC, 0, 0.5, 0.2));
      g.add(sph(0.14, SKIN, 0, 0.9, 0));
      g.add(sph(0.155, 0x6b7686, 0, 0.94, 0));
      g.add(box(0.05, 0.52, 0.1, 0xcfd6dd, 0.28, 0.62, 0.05));
      const shield = box(0.06, 0.38, 0.3, teamC, -0.28, 0.55, 0.05);
      g.add(shield);
      g.add(box(0.07, 0.12, 0.32, 0xd4af37, -0.28, 0.55, 0.05));
      addCape(0.66, 0.34, 0.46);
      break;
    }
    case 'champion': {
      const armor = side === 0 ? 0x33518f : 0x6a2a2a;
      const h = makeHorsebody(0x6b4f2a, 0x3a2c1a);
      g.add(h.group);
      anim.legs = h.legs;
      // 马甲（队色）
      const capa = box(0.5, 0.22, 0.72, armor, 0, 0.52, 0);
      g.add(capa);
      g.add(box(0.52, 0.05, 0.74, 0xd4af37, 0, 0.62, 0));
      // 骑手
      g.add(cyl(0.13, 0.16, 0.4, armor, 0, 0.95, -0.02));
      g.add(sph(0.12, SKIN, 0, 1.23, -0.02));
      g.add(cone(0.13, 0.2, 0xcfd6dd, 0, 1.37, -0.02));
      g.add(cone(0.05, 0.16, teamC, 0, 1.5, -0.02));
      const lance = cyl(0.025, 0.025, 1.25, 0x8a6b3d, 0.2, 1.05, 0.25); lance.rotation.x = 1.1; g.add(lance);
      g.add(cone(0.06, 0.14, 0xd4af37, 0.2, 1.36, 0.78));
      const cape = mesh(planeGeo(0.3, 0.44), M(teamC, { side: THREE.DoubleSide }), 0, 0.95, -0.3);
      cape.rotation.x = 0.25;
      g.add(cape);
      anim.cape = cape;
      break;
    }
    case 'wolf': {
      const body = sph(0.24, 0x5b5b66, 0, 0.34, 0); body.scale.set(1, 0.8, 1.7); g.add(body);
      g.add(box(0.18, 0.17, 0.2, 0x5b5b66, 0, 0.48, 0.38));
      g.add(box(0.09, 0.09, 0.16, 0x4a4a52, 0, 0.44, 0.54));
      g.add(cone(0.05, 0.12, 0x4a4a52, -0.07, 0.6, 0.34));
      g.add(cone(0.05, 0.12, 0x4a4a52, 0.07, 0.6, 0.34));
      g.add(sph(0.028, 0xffd76b, -0.06, 0.5, 0.5));        // 眼
      g.add(sph(0.028, 0xffd76b, 0.06, 0.5, 0.5));
      const tail = cone(0.06, 0.35, 0x5b5b66, 0, 0.42, -0.42); tail.rotation.x = -1.8; g.add(tail);
      [[-0.14, 0.2], [0.14, 0.2], [-0.14, -0.22], [0.14, -0.22]].forEach(([x, z]) =>
        g.add(cyl(0.035, 0.03, 0.26, 0x4a4a52, x, 0.13, z)));
      break;
    }
    case 'skeleton': {
      g.add(cyl(0.1, 0.13, 0.5, 0xd8d8c8, 0, 0.5, 0));
      // 肋骨
      for (let i = 0; i < 3; i++) g.add(box(0.22 - i * 0.03, 0.03, 0.14, 0xc8c8b8, 0, 0.42 + i * 0.1, 0.02));
      g.add(sph(0.13, 0xe8e8d8, 0, 0.88, 0));
      g.add(box(0.05, 0.05, 0.02, 0x222222, -0.05, 0.9, 0.12));
      g.add(box(0.05, 0.05, 0.02, 0x222222, 0.05, 0.9, 0.12));
      const arm = cyl(0.03, 0.03, 0.4, 0xd8d8c8, 0.2, 0.6, 0); arm.rotation.z = 0.6; g.add(arm);
      g.add(box(0.04, 0.44, 0.08, 0x9aa0a8, 0.34, 0.6, 0.05));
      g.add(box(0.05, 0.3, 0.22, 0x6a5a3a, -0.2, 0.55, 0.08)); // 破盾
      break;
    }
    case 'orc': {
      g.add(cyl(0.2, 0.25, 0.52, 0x5f7d3a, 0, 0.5, 0));
      g.add(sph(0.15, 0x4a6329, 0, 0.9, 0));
      g.add(box(0.2, 0.08, 0.1, 0x3a4d20, 0, 0.82, 0.08));
      g.add(cone(0.03, 0.08, 0xe8e8d8, -0.06, 0.84, 0.13)); // 獠牙
      g.add(cone(0.03, 0.08, 0xe8e8d8, 0.06, 0.84, 0.13));
      g.add(sph(0.09, 0x4a4a52, -0.2, 0.72, 0));            // 肩甲
      g.add(sph(0.09, 0x4a4a52, 0.2, 0.72, 0));
      const club = cyl(0.04, 0.07, 0.5, 0x6b4f2a, 0.3, 0.62, 0); club.rotation.z = -0.5; g.add(club);
      g.add(sph(0.09, 0x6b4f2a, 0.42, 0.85, 0));
      break;
    }
    case 'ghost': {
      const gm = { transparent: true, opacity: 0.6, emissive: 0x334455 };
      anim.ghostMats = [];
      const bodyC = cone(0.26, 0.8, 0xafc3de, 0, 0.55, 0, 10, gm);
      g.add(bodyC); anim.ghostMats.push(bodyC.material);
      const wisp1 = cone(0.16, 0.4, 0xafc3de, -0.1, 0.22, 0.05, 8, gm);
      wisp1.rotation.z = 0.5; g.add(wisp1); anim.ghostMats.push(wisp1.material);
      const wisp2 = cone(0.14, 0.35, 0xafc3de, 0.12, 0.22, -0.05, 8, gm);
      wisp2.rotation.z = -0.4; g.add(wisp2); anim.ghostMats.push(wisp2.material);
      const headG = sph(0.16, 0xc8d8ea, 0, 1.0, 0, gm);
      g.add(headG); anim.ghostMats.push(headG.material);
      // 发光眼
      g.add(sph(0.035, 0x7df0ff, -0.06, 1.02, 0.13, { emissive: 0x4ac8df, emissiveIntensity: 1 }));
      g.add(sph(0.035, 0x7df0ff, 0.06, 1.02, 0.13, { emissive: 0x4ac8df, emissiveIntensity: 1 }));
      const a1 = cone(0.06, 0.3, 0xafc3de, -0.24, 0.72, 0.08, 6, gm); a1.rotation.z = 0.9; g.add(a1);
      const a2 = cone(0.06, 0.3, 0xafc3de, 0.24, 0.72, 0.08, 6, gm); a2.rotation.z = -0.9; g.add(a2);
      break;
    }
    case 'dragon': {
      // 身躯 + 浅腹
      const body = sph(0.42, 0x7a1f1f, 0, 0.55, 0); body.scale.set(1, 0.75, 1.4); g.add(body);
      const belly = sph(0.34, 0xa8503a, 0, 0.45, 0.1); belly.scale.set(0.85, 0.6, 1.25); g.add(belly);
      // 三段颈 + 头
      g.add(sph(0.17, 0x7a1f1f, 0, 0.78, 0.5));
      g.add(sph(0.14, 0x7a1f1f, 0, 0.95, 0.62));
      const headD = box(0.26, 0.2, 0.38, 0x8a2828, 0, 1.08, 0.78);
      g.add(headD);
      g.add(box(0.2, 0.08, 0.3, 0x6a1818, 0, 0.99, 0.82)); // 下颌
      g.add(sph(0.045, 0xffd76b, -0.09, 1.14, 0.9, { emissive: 0xaa7700, emissiveIntensity: 0.8 }));
      g.add(sph(0.045, 0xffd76b, 0.09, 1.14, 0.9, { emissive: 0xaa7700, emissiveIntensity: 0.8 }));
      const horn1 = cone(0.05, 0.22, 0xe8dcc0, -0.09, 1.24, 0.64); horn1.rotation.x = -0.7; g.add(horn1);
      const horn2 = cone(0.05, 0.22, 0xe8dcc0, 0.09, 1.24, 0.64); horn2.rotation.x = -0.7; g.add(horn2);
      // 翼膜（自定义三角面）+ 翼骨
      const mkWing = s => {
        const wing = new THREE.Group();
        wing.position.set(0.28 * s, 0.72, -0.05);
        const bone = cyl(0.03, 0.03, 0.85, 0x5a1515, 0, 0.3, 0);
        bone.rotation.z = s * 1.1;
        wing.add(bone);
        const memGeo = new THREE.BufferGeometry();
        const v = new Float32Array([
          0, 0, 0, s * 0.85, 0.55, -0.15, s * 0.55, 0.05, -0.55,
          0, 0, 0, s * 0.55, 0.05, -0.55, s * 0.2, -0.02, -0.5,
        ]);
        memGeo.setAttribute('position', new THREE.BufferAttribute(v, 3));
        memGeo.computeVertexNormals();
        const mem = mesh(memGeo, M(0x4a1010, { side: THREE.DoubleSide }), 0, 0, 0);
        wing.add(mem);
        wing.rotation.z = -0.35 * s;
        g.add(wing);
        return wing;
      };
      anim.wings = [mkWing(-1), mkWing(1)];
      anim.wingBase = 0.35;
      // 尾刺
      const tail1 = cone(0.11, 0.7, 0x7a1f1f, 0, 0.5, -0.7); tail1.rotation.x = -1.9; g.add(tail1);
      const tail2 = cone(0.06, 0.4, 0x6a1818, 0, 0.42, -1.15); tail2.rotation.x = -2.1; g.add(tail2);
      const spike = cone(0.08, 0.2, 0xe8dcc0, 0, 0.5, -1.35); spike.rotation.x = -2.4; g.add(spike);
      [[-0.25, 0.25], [0.25, 0.25], [-0.25, -0.3], [0.25, -0.3]].forEach(([x, z]) =>
        g.add(cyl(0.07, 0.06, 0.35, 0x5a1515, x, 0.18, z)));
      g.scale.setScalar(1.3);
      break;
    }
    case 'angel': {
      // 6 阶圣杯传奇奇迹兵种：洁白金甲大天使 + 悬浮光环 + 舒展羽翼 + 炽金圣剑
      const goldGlow = { emissive: 0xd97706, emissiveIntensity: 0.55 };
      const haloGlow = { emissive: 0xfde047, emissiveIntensity: 1.1 };
      const wingMat = { emissive: 0xfef3c7, emissiveIntensity: 0.25, side: THREE.DoubleSide };
      // 洁白战袍下摆 + 金甲胸甲
      g.add(cone(0.32, 0.72, 0xf8fafc, 0, 0.42, 0, 10));
      g.add(cyl(0.18, 0.22, 0.46, 0xfbbf24, 0, 0.88, 0, 8, goldGlow));
      g.add(box(0.14, 0.36, 0.08, 0xdc2626, 0, 0.46, 0.24)); // 皇室绯红腰带
      g.add(sph(0.15, SKIN, 0, 1.24, 0));
      // 头顶悬浮圣光环
      const halo = mesh(torusGeo(0.17, 0.025, 8, 20), M(0xfde047, haloGlow), 0, 1.48, 0);
      halo.rotation.x = Math.PI / 2;
      g.add(halo);
      // 双肩金甲与炽金光刃大剑
      g.add(sph(0.10, 0xfde047, -0.22, 1.04, 0, goldGlow));
      g.add(sph(0.10, 0xfde047, 0.22, 1.04, 0, goldGlow));
      const sword = box(0.055, 1.08, 0.10, 0xffe484, 0.30, 1.18, 0.28, haloGlow);
      sword.rotation.x = 0.28;
      g.add(sword);
      g.add(box(0.24, 0.05, 0.06, 0xf59e0b, 0.30, 0.74, 0.14, goldGlow));
      // 舒展双层纯白圣光羽翼（战斗中自动扇动）
      const mkAngelWing = s => {
        const w = new THREE.Group();
        w.position.set(0.16 * s, 1.02, -0.14);
        const upper = box(0.76, 0.32, 0.04, 0xfffbeb, 0.36 * s, 0.22, -0.06, wingMat);
        upper.rotation.z = s * 0.42;
        const lower = box(0.58, 0.24, 0.04, 0xfef3c7, 0.26 * s, -0.04, -0.10, wingMat);
        lower.rotation.z = s * 0.15;
        w.add(upper, lower);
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
  // 精锐形态：金色肩饰 + 微放大
  if (upgraded) {
    const gold = { emissive: 0x443300 };
    g.add(sph(0.09, 0xd4af37, -0.16, baseType === 'champion' ? 1.15 : 0.95, 0, gold));
    g.add(sph(0.09, 0xd4af37, 0.16, baseType === 'champion' ? 1.15 : 0.95, 0, gold));
    g.scale.multiplyScalar(1.07);
  }
  g.userData.type = type;
  g.userData.side = side;
  g.userData.anim = anim;
  return g;
}

// ---------- 英雄（骑马骑士） ----------
export function makeHero(faction = 'player') {
  const enemy = faction === 'enemy';
  const main = enemy ? 0x8a2a2a : 0x2c5fa8;
  const g = new THREE.Group();
  const h = makeHorsebody(enemy ? 0x2a2226 : 0x4a3820, enemy ? 0x0f0c0e : 0x2a1f12);
  g.add(h.group);
  // 骑手
  g.add(cyl(0.15, 0.19, 0.45, main, 0, 1.02, -0.02));
  g.add(box(0.2, 0.12, 0.06, 0xd4af37, 0, 1.16, 0.12));   // 金胸饰
  g.add(sph(0.13, SKIN, 0, 1.34, -0.02));
  g.add(cone(0.14, 0.22, 0xcfd6dd, 0, 1.49, -0.02));
  g.add(cone(0.05, 0.18, main, 0, 1.62, -0.02));
  const cape = mesh(planeGeo(0.36, 0.52), M(main, { side: THREE.DoubleSide }), 0, 1.02, -0.32);
  cape.rotation.x = 0.25;
  g.add(cape);
  const lance = cyl(0.025, 0.025, 1.3, 0x8a6b3d, 0.24, 1.05, 0.3); lance.rotation.x = 1.05; g.add(lance);
  g.add(cone(0.06, 0.16, 0xd4af37, 0.24, 1.42, 0.82));
  // 旗帜
  g.add(cyl(0.02, 0.02, 1.1, 0x8a6b3d, -0.2, 1.3, -0.35));
  const flag = mesh(planeGeo(0.42, 0.26), M(main, { side: THREE.DoubleSide }), 0.03, 1.72, -0.35);
  g.add(flag);
  g.userData.anim = { legs: h.legs, cape, flag };
  return g;
}

// ---------- 城堡 ----------
export function makeCastle(faction = 'player') {
  const enemy = faction === 'enemy';
  const roof = enemy ? 0x8a2a2a : 0x3f6fb5;
  const wall = enemy ? 0x8a8078 : 0xb8b0a0;
  const g = new THREE.Group();
  g.add(box(2.6, 1.1, 2.6, wall, 0, 0.55, 0));
  // 城垛
  for (let i = -1; i <= 1; i++) {
    g.add(box(0.3, 0.25, 0.15, wall, i * 0.8, 1.22, 1.28));
    g.add(box(0.3, 0.25, 0.15, wall, i * 0.8, 1.22, -1.28));
    g.add(box(0.15, 0.25, 0.3, wall, 1.28, 1.22, i * 0.8));
    g.add(box(0.15, 0.25, 0.3, wall, -1.28, 1.22, i * 0.8));
  }
  g.add(box(1.3, 1.7, 1.3, wall, 0, 1.4, 0));
  g.add(cone(1.05, 0.8, roof, 0, 2.65, 0, 4));
  [[-1.15, -1.15], [1.15, -1.15], [-1.15, 1.15], [1.15, 1.15]].forEach(([x, z]) => {
    g.add(cyl(0.34, 0.38, 1.9, wall, x, 0.95, z, 10));
    g.add(cone(0.45, 0.6, roof, x, 2.2, z, 10));
  });
  g.add(box(0.6, 0.7, 0.15, 0x4a3820, 0, 0.35, 1.32));
  // 发光窗（夜间更亮）
  const win1 = box(0.18, 0.24, 0.05, 0xffd76b, -0.3, 1.5, 0.66, { emissive: 0x664400, emissiveIntensity: 0.5 });
  const win2 = box(0.18, 0.24, 0.05, 0xffd76b, 0.3, 1.5, 0.66, { emissive: 0x664400, emissiveIntensity: 0.5 });
  win1.userData.lamp = win2.userData.lamp = true;
  g.add(win1, win2);
  g.add(cyl(0.02, 0.02, 1.0, 0x8a6b3d, 0, 3.4, 0));
  const flag = mesh(planeGeo(0.5, 0.3), M(roof, { side: THREE.DoubleSide }), 0.27, 3.7, 0);
  g.add(flag);
  g.userData.flag = flag;
  return g;
}

// ---------- 矿场 ----------
export function makeMine(kind) {
  const g = new THREE.Group();
  if (kind === 'sawmill') {
    g.add(box(1.1, 0.7, 0.9, 0x8a6b3d, 0, 0.35, 0));
    const roof = box(1.3, 0.08, 1.1, 0x6b4f2a, 0, 0.78, 0); roof.rotation.z = 0.12; g.add(roof);
    g.add(cyl(0.12, 0.12, 0.9, 0x9a7b4d, -0.8, 0.12, 0.3));
    g.add(cyl(0.12, 0.12, 0.9, 0x8a6b3d, -0.8, 0.36, 0.3));
    const wheel = mesh(torusGeo(0.3, 0.06, 8, 14), M(0x7a5b30), 0.62, 0.35, 0);
    wheel.rotation.y = Math.PI / 2; g.add(wheel);
    g.userData.wheel = wheel;
  } else {
    const rockC = kind === 'gold' ? 0x8a7a4a : 0x6a6d71;
    g.add(box(1.2, 0.9, 1.0, 0x5a5d61, 0, 0.45, -0.2));
    g.add(box(0.6, 0.6, 0.2, 0x1a1a1a, 0, 0.3, 0.32));
    g.add(box(0.1, 0.7, 0.1, 0x8a6b3d, -0.35, 0.35, 0.35));
    g.add(box(0.1, 0.7, 0.1, 0x8a6b3d, 0.35, 0.35, 0.35));
    g.add(box(0.8, 0.1, 0.1, 0x8a6b3d, 0, 0.72, 0.35));
    const ore = mesh(dodecGeo(0.22), M(kind === 'gold' ? 0xd4af37 : rockC,
      kind === 'gold' ? { emissive: 0x554400 } : {}), 0.55, 0.2, 0.5);
    g.add(ore);
    g.add(mesh(dodecGeo(0.16), M(rockC), 0.85, 0.14, 0.35));
  }
  return g;
}

// ---------- 资源拾取物（商业级 PBR 收藏道具：HDR 金属反差校准零泛光，全共享几何零泄漏） ----------
export function makePickup(kind) {
  const g = new THREE.Group();
  if (kind === 'gold') {
    const goldBright = P(0xfad24d, { roughness: 0.22, metalness: 0.70, emissive: 0x7a5200, emissiveIntensity: 0.28, envMapIntensity: 0.56 });
    const goldRich = P(0xe0a928, { roughness: 0.30, metalness: 0.64, emissive: 0x593900, emissiveIntensity: 0.20, envMapIntensity: 0.50 });
    const goldGlint = P(0xfff2ad, { roughness: 0.16, metalness: 0.74, emissive: 0x996800, emissiveIntensity: 0.36, envMapIntensity: 0.56 });
    const leatherMat = P(0x633b20, { roughness: 0.80, metalness: 0.05, envMapIntensity: 0.40 });
    const leatherDark = P(0x472814, { roughness: 0.84, metalness: 0.04, envMapIntensity: 0.36 });
    const cordMat = P(0xdeb655, { roughness: 0.48, metalness: 0.34, envMapIntensity: 0.46 });
    // 鼓胀皮质金币袋（主体 + 压边底托 + 皇家金印徽章 + 束口褶 + 金色抽绳与双流苏）
    const pouch = pbrPart(sphGeo(0.24), leatherMat, -0.18, 0.21, -0.08);
    pouch.scale.set(1.0, 0.92, 0.96);
    g.add(
      pouch,
      pbrPart(cylGeo(0.20, 0.23, 0.05, 12), leatherDark, -0.18, 0.03, -0.08),
      pbrPart(cylGeo(0.11, 0.16, 0.10, 10), leatherMat, -0.18, 0.41, -0.08),
      pbrPart(coneGeo(0.14, 0.12, 10), leatherMat, -0.18, 0.49, -0.08, Math.PI, 0, 0),
      pbrPart(torusGeo(0.115, 0.022, 6, 14), cordMat, -0.18, 0.42, -0.08, Math.PI / 2, 0, 0, false),
      // 抽绳双流苏与钱袋正面皇家鎏金火漆印
      pbrPart(coneGeo(0.026, 0.085, 6), cordMat, -0.08, 0.36, -0.02, 0.22, 0, -0.28, false),
      pbrPart(coneGeo(0.024, 0.075, 6), cordMat, -0.14, 0.35, 0.04, 0.32, 0, 0.18, false),
      pbrPart(cylGeo(0.062, 0.062, 0.018, 10), goldBright, -0.18, 0.20, 0.145, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.028), goldGlint, -0.18, 0.20, 0.162, 0, 0, 0, false)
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
    }
    g.add(pbrPart(octGeo(0.032), goldGlint, 0.16, 0.27, 0.06, 0.2, 0.6, 0.1, false));
    // 环绕皮袋与金堆的璀璨散落金币环 + 交叉双梯形皇家金锭
    const scatterCoins = [
      [-0.08, 0.018, 0.31, 0.12, 0.2, -0.08, 0.092, goldBright],
      [0.34, 0.018, 0.12, -0.10, 0.4, 0.14, 0.088, goldRich],
      [-0.36, 0.018, 0.14, 0.08, -0.3, 0.16, 0.082, goldGlint],
      [-0.42, 0.016, -0.06, -0.05, 0.5, -0.12, 0.076, goldBright],
      [-0.28, 0.018, -0.32, 0.10, 0.2, 0.08, 0.084, goldRich],
      [0.06, 0.016, -0.30, -0.08, -0.2, 0.12, 0.080, goldGlint],
      [0.38, 0.016, -0.06, 0.06, 0.7, -0.15, 0.078, goldBright],
      [0.24, 0.018, 0.28, -0.14, 0.3, 0.10, 0.086, goldGlint],
      // 斜倚于钱袋边缘的竖立反光金币
      [-0.02, 0.075, 0.08, 0.55, 0.4, 0.72, 0.078, goldGlint],
    ];
    for (const [cx, cy, cz, rx, ry, rz, r, mat] of scatterCoins) {
      g.add(pbrPart(cylGeo(r, r, 0.028, 12), mat, cx, cy, cz, rx, ry, rz, false));
    }
    g.add(
      pbrPart(cylGeo(0.085, 0.135, 0.28, 4), goldBright, -0.20, 0.08, 0.19, Math.PI / 2, Math.PI / 4, 0.35),
      pbrPart(cylGeo(0.072, 0.115, 0.23, 4), goldGlint, -0.04, 0.14, 0.16, Math.PI / 2, Math.PI / 4, -0.48)
    );
  } else if (kind === 'wood') {
    const barkDark = P(0x5b3b1f, { roughness: 0.90, metalness: 0.02, envMapIntensity: 0.38 });
    const barkWarm = P(0x754e29, { roughness: 0.88, metalness: 0.02, envMapIntensity: 0.40 });
    const heartwood = P(0xd6bc8c, { roughness: 0.78, metalness: 0.02, envMapIntensity: 0.42 });
    const ringCore = P(0x9e7342, { roughness: 0.82, metalness: 0.02, envMapIntensity: 0.40 });
    const ropeMat = P(0xba995f, { roughness: 0.85, metalness: 0.04, envMapIntensity: 0.40 });
    const steelMat = P(0xa4b2c4, { roughness: 0.28, metalness: 0.82, envMapIntensity: 0.54 });
    // 3-2-1 金字塔原木垛（带浅色年轮木芯端面！）
    const logPos = [
      [0, 0.11, -0.22, 0], [0, 0.11, 0.0, 1], [0, 0.11, 0.22, 0],
      [0, 0.29, -0.11, 1], [0, 0.29, 0.11, 0],
      [0, 0.47, 0.0, 1],
    ];
    for (const [lx, ly, lz, alt] of logPos) {
      g.add(
        pbrPart(cylGeo(0.105, 0.108, 0.84, 10), alt ? barkWarm : barkDark, lx, ly, lz, 0, 0, Math.PI / 2),
        pbrPart(cylGeo(0.088, 0.088, 0.852, 10), heartwood, lx, ly, lz, 0, 0, Math.PI / 2, false),
        pbrPart(cylGeo(0.042, 0.042, 0.86, 8), ringCore, lx, ly, lz, 0, 0, Math.PI / 2, false)
      );
    }
    for (const rx of [-0.24, 0.24]) {
      const band = pbrPart(torusGeo(0.285, 0.024, 6, 16), ropeMat, rx, 0.24, 0, 0, Math.PI / 2, 0, false);
      band.scale.set(1.06, 0.92, 1);
      g.add(band);
    }
    g.add(
      pbrPart(cylGeo(0.022, 0.025, 0.42, 6), barkWarm, 0.08, 0.64, 0.02, 0.18, 0.2, -0.45),
      pbrPart(boxGeo(0.16, 0.11, 0.03), steelMat, -0.02, 0.56, 0.0, 0.18, 0.2, -0.45)
    );
  } else if (kind === 'ore') {
    const rockDark = P(0x4b525e, { roughness: 0.86, metalness: 0.12, envMapIntensity: 0.42 });
    const rockMid = P(0x636c7a, { roughness: 0.80, metalness: 0.18, envMapIntensity: 0.44 });
    const ironGlint = P(0xc4d3e4, { roughness: 0.26, metalness: 0.68, emissive: 0x1e293b, emissiveIntensity: 0.18, envMapIntensity: 0.56 });
    const sapphireVein = P(0x60b5ff, { roughness: 0.16, metalness: 0.38, emissive: 0x1d4ed8, emissiveIntensity: 0.44, envMapIntensity: 0.55 });
    const amberVein = P(0xfbbf24, { roughness: 0.16, metalness: 0.38, emissive: 0xd97706, emissiveIntensity: 0.48, envMapIntensity: 0.55 });
    const baseRock = pbrPart(dodecGeo(0.32), rockDark, 0, 0.18, 0, 0.2, 0.4, 0.1);
    baseRock.scale.set(1.18, 0.72, 1.05);
    const sideRock = pbrPart(dodecGeo(0.22), rockMid, 0.26, 0.14, 0.14, 0.5, 0.9, 0.2);
    const backRock = pbrPart(dodecGeo(0.19), rockDark, -0.24, 0.12, -0.14, 0.3, 1.4, 0.4);
    g.add(baseRock, sideRock, backRock);
    // 精铁尖晶 + 蓝宝石与琥珀双色多面结晶矿脉簇（晶簇破岩探出，全视角清晰闪耀）
    const shards = [
      [0.02, 0.44, 0.00, 0.10, 0.3, -0.08, 0.125, 0.50, ironGlint],
      [-0.17, 0.38, 0.12, 0.34, 0.6, 0.36, 0.105, 0.40, sapphireVein],
      [0.18, 0.36, -0.12, -0.26, 0.2, -0.34, 0.10, 0.38, ironGlint],
      [-0.04, 0.32, 0.25, 0.48, 0.1, 0.18, 0.088, 0.32, sapphireVein],
      [0.27, 0.37, 0.16, 0.28, -0.4, -0.42, 0.102, 0.38, amberVein],
      [0.14, 0.31, 0.27, 0.50, -0.2, -0.24, 0.086, 0.31, amberVein],
      [-0.22, 0.29, -0.06, -0.18, 0.8, 0.48, 0.082, 0.30, amberVein],
      [-0.08, 0.31, -0.22, -0.38, 0.4, 0.18, 0.078, 0.28, sapphireVein],
    ];
    for (const [x, y, z, rx, ry, rz, r, h, mat] of shards) {
      g.add(pbrPart(coneGeo(r, h, 6), mat, x, y, z, rx, ry, rz));
    }
    // 岩体表层斜切闪耀晶脉嵌条与多面宝石原晶
    g.add(
      pbrPart(octGeo(0.105), sapphireVein, -0.14, 0.26, 0.25, 0.3, 0.6, 0.2, false),
      pbrPart(octGeo(0.095), amberVein, 0.26, 0.24, 0.30, 0.4, -0.5, 0.3, false),
      pbrPart(boxGeo(0.24, 0.038, 0.055), sapphireVein, -0.16, 0.16, 0.31, 0.2, 0.35, -0.42, false),
      pbrPart(boxGeo(0.22, 0.038, 0.055), amberVein, 0.28, 0.15, 0.31, -0.15, -0.45, 0.38, false)
    );
  } else {
    // 博物馆级锻铁铰链鎏金秘宝宝箱（锻铁包角铁箍 + 后置锻铁合页 + 侧提环 + 锁扣宝石微光与溢出珠币）
    const woodMat = P(0x5e361a, { roughness: 0.72, metalness: 0.06, envMapIntensity: 0.42 });
    const woodLidMat = P(0x734422, { roughness: 0.68, metalness: 0.06, envMapIntensity: 0.44 });
    const ironMat = P(0x3a4350, { roughness: 0.32, metalness: 0.82, envMapIntensity: 0.52 });
    const goldTrim = P(0xf5c844, { roughness: 0.24, metalness: 0.70, emissive: 0x724c00, emissiveIntensity: 0.25, envMapIntensity: 0.55 });
    const claspGlow = P(0xfcd55a, { roughness: 0.20, metalness: 0.54, emissive: 0xd98a00, emissiveIntensity: 0.48, envMapIntensity: 0.54 });
    const rubyMat = P(0xf43f5e, { roughness: 0.16, metalness: 0.28, emissive: 0xe11d48, emissiveIntensity: 0.58, envMapIntensity: 0.54 });
    const sapphireMat = P(0x38bdf8, { roughness: 0.16, metalness: 0.28, emissive: 0x0284c7, emissiveIntensity: 0.56, envMapIntensity: 0.54 });
    const emeraldMat = P(0x34d399, { roughness: 0.16, metalness: 0.28, emissive: 0x059669, emissiveIntensity: 0.56, envMapIntensity: 0.54 });
    g.add(
      pbrPart(boxGeo(0.62, 0.32, 0.42), woodMat, 0, 0.17, 0),
      pbrPart(boxGeo(0.66, 0.05, 0.46), ironMat, 0, 0.03, 0),
      pbrPart(boxGeo(0.65, 0.045, 0.45), goldTrim, 0, 0.31, 0)
    );
    // 锻铁包边箍带 + 铆钉 + 四角铁护角 + 左右锻铁提环
    for (const bx of [-0.24, 0.24]) {
      g.add(
        pbrPart(boxGeo(0.065, 0.34, 0.45), ironMat, bx, 0.17, 0),
        pbrPart(boxGeo(0.03, 0.35, 0.46), goldTrim, bx, 0.17, 0),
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
        pbrPart(torusGeo(0.052, 0.013, 6, 12), ironMat, sx + Math.sign(sx) * 0.015, 0.16, 0, 0, Math.PI / 2, 0, false)
      );
    }
    for (const [cx, cz] of [[-0.31, -0.21], [0.31, -0.21], [-0.31, 0.21], [0.31, 0.21]]) {
      g.add(
        pbrPart(boxGeo(0.055, 0.33, 0.055), ironMat, cx, 0.17, cz, 0, 0, 0, false),
        pbrPart(sphGeo(0.018), goldTrim, cx, 0.08, cz + Math.sign(cz) * 0.022, 0, 0, 0, false)
      );
    }
    // 铰接半开拱顶箱盖（含锻铁拱箍 + 中央金饰脊带 + 铰链盖片）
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
      pbrPart(boxGeo(0.042, 0.16, 0.44), goldTrim, 0, 0.075, 0.20, 0, 0, 0, false),
      pbrPart(boxGeo(0.65, 0.04, 0.05), goldTrim, 0, 0.03, 0.41)
    );
    g.add(lidPivot);
    // 箱内满溢金宝辉光、红蓝绿三色切面宝石 + 锁扣镶嵌炽红宝石徽 + 门前散落金币
    g.add(
      pbrPart(boxGeo(0.50, 0.08, 0.30), claspGlow, 0, 0.32, 0.02, 0, 0, 0, false),
      pbrPart(octGeo(0.048), goldTrim, -0.14, 0.37, 0.08, 0, 0.4, 0, false),
      pbrPart(octGeo(0.044), rubyMat, 0.02, 0.38, 0.14, 0.25, 0.3, 0, false),
      pbrPart(octGeo(0.042), sapphireMat, 0.14, 0.37, 0.07, 0.3, 0.5, 0, false),
      pbrPart(octGeo(0.038), emeraldMat, -0.04, 0.37, -0.03, 0.2, 0.2, 0.4, false),
      // 华丽鎏金锁扣盾牌 + 锁眼外环 + 锁心耀眼绯红宝石微光
      pbrPart(boxGeo(0.14, 0.15, 0.05), goldTrim, 0, 0.27, 0.225),
      pbrPart(torusGeo(0.050, 0.013, 6, 12), ironMat, 0, 0.27, 0.248, 0, 0, 0, false),
      pbrPart(octGeo(0.046), rubyMat, 0, 0.27, 0.262, 0, 0, 0, false),
      pbrPart(cylGeo(0.058, 0.058, 0.022, 10), goldTrim, -0.16, 0.014, 0.29, 0.1, 0, -0.08, false),
      pbrPart(cylGeo(0.054, 0.054, 0.020, 10), claspGlow, 0.18, 0.014, 0.27, -0.08, 0.3, 0.12, false)
    );
  }
  return g;
}

// ---------- 宝物（鎏金八角符文圣座 + 发光嵌边 + 悬浮双环与清晰反差多面晶核，HDR 零泛光过曝） ----------
export function makeArtifact(color) {
  const g = new THREE.Group();
  const baseCol = color || 0xf59e0b;
  const stoneMat = P(0xc4baa8, { roughness: 0.78, metalness: 0.08, envMapIntensity: 0.44 });
  const plinthDark = P(0x4c4754, { roughness: 0.70, metalness: 0.20, envMapIntensity: 0.44 });
  const bronzeMat = P(0x75572e, { roughness: 0.42, metalness: 0.68, envMapIntensity: 0.46 });
  const goldMat = P(0xf5c844, { roughness: 0.24, metalness: 0.70, emissive: 0x6e4900, emissiveIntensity: 0.22, envMapIntensity: 0.55 });
  const gemMat = P(baseCol, { roughness: 0.18, metalness: 0.32, emissive: baseCol, emissiveIntensity: 0.42, envMapIntensity: 0.54 });
  const ringGlowMat = P(baseCol, { roughness: 0.24, metalness: 0.50, emissive: baseCol, emissiveIntensity: 0.36, envMapIntensity: 0.50 });
  const plinthGlowMat = P(baseCol, { roughness: 0.22, metalness: 0.26, emissive: baseCol, emissiveIntensity: 0.64, envMapIntensity: 0.50 });

  // 三级鎏金八角符文石台（底层石阶 + 鎏金八角压边 + 深灰符文腰带 + 柔和自发光嵌边槽 + 顶冠八角符钉）
  const rimInlay = pbrPart(cylGeo(0.352, 0.352, 0.026, 8), plinthGlowMat, 0, 0.135, 0, 0, 0, 0, false);
  rimInlay.userData.lamp = true;
  const wellInlay = pbrPart(cylGeo(0.205, 0.205, 0.022, 8), plinthGlowMat, 0, 0.236, 0, 0, 0, 0, false);
  wellInlay.userData.lamp = true;
  g.add(
    pbrPart(cylGeo(0.42, 0.46, 0.055, 8), goldMat, 0, 0.028, 0),
    pbrPart(cylGeo(0.34, 0.41, 0.09, 8), stoneMat, 0, 0.095, 0),
    rimInlay,
    pbrPart(torusGeo(0.355, 0.018, 6, 16), bronzeMat, 0, 0.152, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.26, 0.31, 0.075, 8), plinthDark, 0, 0.188, 0),
    pbrPart(cylGeo(0.275, 0.285, 0.028, 8), goldMat, 0, 0.232, 0, 0, 0, 0, false),
    wellInlay
  );
  // 八角符文台檐 8 枚鎏金棱钉 + 4 根高挑鎏金圣物托爪
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.add(pbrPart(octGeo(0.024), goldMat, Math.cos(a) * 0.36, 0.155, Math.sin(a) * 0.36, 0, -a, 0, false));
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(pbrPart(coneGeo(0.036, 0.19, 4), goldMat, Math.cos(a) * 0.24, 0.315, Math.sin(a) * 0.24, Math.sin(a) * 0.26, 0, -Math.cos(a) * 0.26));
  }

  // 中央悬浮璀璨宝钻 + 鎏金赤道戒托
  const gem = pbrPart(octGeo(0.26), gemMat, 0, 0.74, 0, 0, 0, 0, false);
  gem.scale.set(0.92, 1.24, 0.92);
  const bezel = pbrPart(torusGeo(0.25, 0.022, 6, 16), goldMat, 0, 0, 0, Math.PI / 2, 0, 0, false);
  gem.add(bezel);
  g.add(gem);

  // 双层交错圣物星环（外环鎏金带四向金珠 + 内环奥术能流环）
  const outerRing = new THREE.Group();
  outerRing.position.set(0, 0.74, 0);
  const rOut = pbrPart(torusGeo(0.45, 0.028, 8, 24), goldMat, 0, 0, 0, 0.32, 0, 0.24, false);
  outerRing.add(rOut);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    rOut.add(pbrPart(octGeo(0.042), goldMat, Math.cos(a) * 0.45, Math.sin(a) * 0.45, 0, 0, 0, 0, false));
  }
  const rIn = pbrPart(torusGeo(0.35, 0.020, 8, 20), ringGlowMat, 0, 0, 0, -0.58, 0.45, -0.30, false);
  outerRing.add(rIn);
  g.add(outerRing);

  g.userData.gem = gem;
  g.userData.spinRing = outerRing;
  return g;
}

// ---------- 战场障碍物（PBR 苔石簇 / 奇幻古树桩，全共享几何零泄漏） ----------
export function makeObstacle() {
  const g = new THREE.Group();
  if (Math.random() < 0.5) {
    const rockMain = P(0x646a72, { roughness: 0.90, metalness: 0.06, envMapIntensity: 0.45 });
    const rockSub = P(0x787f88, { roughness: 0.86, metalness: 0.08, envMapIntensity: 0.45 });
    const mossMat = P(0x4a6f3d, { roughness: 0.92, metalness: 0.02, envMapIntensity: 0.42 });
    const r1 = mesh(dodecGeo(0.42), rockMain, 0, 0.30, 0);
    r1.scale.set(1.08, 0.88, 1.0);
    const r2 = mesh(dodecGeo(0.26), rockSub, 0.34, 0.18, 0.20);
    const r3 = mesh(dodecGeo(0.18), rockMain, -0.28, 0.12, -0.18);
    const moss = mesh(sphGeo(0.22), mossMat, -0.06, 0.52, 0.04);
    moss.scale.set(1.15, 0.38, 0.95);
    g.add(r1, r2, r3, moss);
  } else {
    const trunkMat = P(0x654626, { roughness: 0.92, metalness: 0.02, envMapIntensity: 0.42 });
    const leaf1 = P(0x366430, { roughness: 0.86, metalness: 0.02, envMapIntensity: 0.45 });
    const leaf2 = P(0x4a8240, { roughness: 0.84, metalness: 0.02, envMapIntensity: 0.46 });
    g.add(
      mesh(cylGeo(0.14, 0.22, 0.54, 8), trunkMat, 0, 0.27, 0),
      mesh(sphGeo(0.32), leaf1, 0, 0.66, 0),
      mesh(sphGeo(0.24), leaf2, 0.18, 0.78, 0.10),
      mesh(sphGeo(0.22), leaf2, -0.16, 0.74, -0.08)
    );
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
  return g;
});

// ---------- 装饰树（四层手雕波浪锯齿高山针叶古松 + 粗壮树根干 + 深松至翠林阶梯渐层 + 全共享几何防泄漏） ----------
export function makeTree() {
  const g = new THREE.Group();
  const trunkMat = P(0x56381f, { roughness: 0.94, metalness: 0.02, envMapIntensity: 0.36 });
  const rootMat = P(0x432a17, { roughness: 0.95, metalness: 0.02, envMapIntensity: 0.35 });
  const pineBase = P(0x1d4d2a, { roughness: 0.91, metalness: 0.02, envMapIntensity: 0.36 });
  const pineLow  = P(0x255e33, { roughness: 0.89, metalness: 0.02, envMapIntensity: 0.38 });
  const pineMid  = P(0x31733f, { roughness: 0.86, metalness: 0.02, envMapIntensity: 0.39 });
  const pineTop  = P(0x418a4c, { roughness: 0.84, metalness: 0.02, envMapIntensity: 0.40 });

  // 粗壮锥形主干 + 三向抓地树根
  g.add(pbrPart(cylGeo(0.11, 0.20, 0.80, 7), trunkMat, 0, 0.39, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    g.add(pbrPart(coneGeo(0.09, 0.34, 5), rootMat, Math.cos(a) * 0.16, 0.10, Math.sin(a) * 0.16, Math.sin(a) * 0.50, 0, -Math.cos(a) * 0.50));
  }

  // 四层手雕波浪锯齿松冠（错角叠翠 + 垂枝松裙剪影）
  const t1 = pbrPart(scallopedPineGeo(0.76, 0.64, 12, 0.24), pineBase, 0.02, 0.82, -0.02, 0.04, 0.00, -0.03);
  const t2 = pbrPart(scallopedPineGeo(0.62, 0.58, 12, 0.23), pineLow, -0.03, 1.26, 0.03, -0.03, 0.48, 0.04);
  const t3 = pbrPart(scallopedPineGeo(0.47, 0.54, 10, 0.22), pineMid, 0.02, 1.68, -0.02, 0.03, 0.94, -0.03);
  const t4 = pbrPart(scallopedPineGeo(0.30, 0.50, 10, 0.20), pineTop, -0.01, 2.10, 0.01, -0.02, 1.40, 0.02);
  // 三簇手雕探出侧枝桠
  const b1 = pbrPart(scallopedPineGeo(0.36, 0.44, 10, 0.22), pineBase, 0.38, 0.80, 0.22, 0.18, 0.4, -0.26);
  const b2 = pbrPart(scallopedPineGeo(0.32, 0.42, 10, 0.22), pineLow, -0.34, 1.08, -0.20, -0.16, 1.1, 0.24);
  const b3 = pbrPart(scallopedPineGeo(0.26, 0.38, 8, 0.20), pineMid, 0.22, 1.46, -0.26, -0.15, 1.9, -0.18);
  g.add(t1, t2, t3, t4, b1, b2, b3);
  return g;
}
