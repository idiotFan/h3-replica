// ================= 雕塑级 PBR 骨骼绑定【圣殿天使】模型（6 阶圣杯传奇奇迹兵种） =================
// 告别简陋锥体拼装：采用分层雕花金甲 PBR 材质 + 16 翎双节弯弧羽翼 + 镂空圣光双环 + 炽金符文大剑，
// 搭载完整分层 THREE.Bone 骨骼树与 AnimationMixer，支持 idle/walk/attack/hit/defend/cast/death/victory 全套骨骼动作。
import * as THREE from 'three';
import { createRigController, getClipsForArchetype } from './rigging.js';

const SHARED_GEO = new Map();
const SHARED_TEX = new Map();

function geoOf(k, make) {
  if (!SHARED_GEO.has(k)) {
    const g = make();
    g.userData.shared = true;
    SHARED_GEO.set(k, g);
  }
  return SHARED_GEO.get(k);
}

function getArmorTexture() {
  if (SHARED_TEX.has('angel_gold')) return SHARED_TEX.get('angel_gold');
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const gr = ctx.createLinearGradient(0, 0, 128, 128);
  gr.addColorStop(0, '#fff3b0');
  gr.addColorStop(0.45, '#f0be46');
  gr.addColorStop(1, '#b8821d');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 128, 128);
  // 雕花浮雕细纹
  ctx.strokeStyle = 'rgba(255,250,220,0.42)';
  ctx.lineWidth = 2;
  for (let y = 12; y < 128; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(110,66,12,0.28)';
  ctx.lineWidth = 1.5;
  for (let x = 16; x < 128; x += 32) {
    ctx.strokeRect(x - 8, 8, 16, 112);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.userData.shared = true;
  SHARED_TEX.set('angel_gold', tex);
  return tex;
}

function getFeatherTexture() {
  if (SHARED_TEX.has('angel_feather')) return SHARED_TEX.get('angel_feather');
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 128;
  const ctx = cv.getContext('2d');
  const gr = ctx.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.75, '#fef6dc');
  gr.addColorStop(1, '#f7d88b');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 128);
  ctx.strokeStyle = 'rgba(218,175,78,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(32, 0); ctx.lineTo(32, 128); ctx.stroke();
  ctx.lineWidth = 1;
  for (let y = 10; y < 120; y += 10) {
    ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(4, y + 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(60, y + 10); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  SHARED_TEX.set('angel_feather', tex);
  return tex;
}

function makePart(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = shadow;
  m.receiveShadow = shadow;
  return m;
}

/**
 * 构建完整分层骨骼绑定雕塑级【圣殿天使】
 * @param {0|1} side
 * @returns {THREE.Object3D} 含 animNode / rig / hasSkeleton
 */
export function createSculptedAngel(side = 0) {
  const root = new THREE.Group();
  root.name = 'SculptedArchangel';

  const goldTex = getArmorTexture();
  const featherTex = getFeatherTexture();
  const accentHex = side === 1 ? 0xb91c1c : 0x2563eb;

  const goldMat = new THREE.MeshStandardMaterial({
    map: goldTex, color: 0xffe89a, roughness: 0.32, metalness: 0.72,
    emissive: 0x7c4d08, emissiveIntensity: 0.22,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xeaf0f8, roughness: 0.28, metalness: 0.65,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    color: 0xfaf7ee, roughness: 0.72, metalness: 0.04, side: THREE.DoubleSide,
  });
  const sashMat = new THREE.MeshStandardMaterial({
    color: side === 1 ? 0x991b1b : 0xc82333, roughness: 0.62, metalness: 0.08, side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex, roughness: 0.58, metalness: 0.12, side: THREE.DoubleSide,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf2cfb0, roughness: 0.65, metalness: 0.02,
  });
  const featherMat = new THREE.MeshStandardMaterial({
    map: featherTex, color: 0xffffff, roughness: 0.45, metalness: 0.08,
    emissive: 0xfff3c4, emissiveIntensity: 0.24, side: THREE.DoubleSide,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xfff5c2, roughness: 0.18, metalness: 0.45,
    emissive: 0xffc838, emissiveIntensity: 0.95,
  });
  const haloMat = new THREE.MeshStandardMaterial({
    color: 0xfde047, roughness: 0.2, metalness: 0.5,
    emissive: 0xfbbf24, emissiveIntensity: 1.25,
  });

  // 1) 分层骨骼树（节点名与 rigging.js buildAngelClips 严格对齐）
  const bRoot = new THREE.Bone(); bRoot.name = 'Root';
  const bPelvis = new THREE.Bone(); bPelvis.name = 'Pelvis'; bPelvis.position.set(0, 0.72, 0); bRoot.add(bPelvis);
  const bChest = new THREE.Bone(); bChest.name = 'Chest'; bChest.position.set(0, 0.34, 0); bPelvis.add(bChest);
  const bHead = new THREE.Bone(); bHead.name = 'Head'; bHead.position.set(0, 0.34, 0.02); bChest.add(bHead);

  const bArmL = new THREE.Bone(); bArmL.name = 'ArmL'; bArmL.position.set(-0.24, 0.22, 0); bChest.add(bArmL);
  const bForearmL = new THREE.Bone(); bForearmL.name = 'ForearmL'; bForearmL.position.set(-0.08, -0.26, 0.04); bArmL.add(bForearmL);

  const bArmR = new THREE.Bone(); bArmR.name = 'ArmR'; bArmR.position.set(0.24, 0.22, 0); bChest.add(bArmR);
  const bForearmR = new THREE.Bone(); bForearmR.name = 'ForearmR'; bForearmR.position.set(0.08, -0.26, 0.06); bArmR.add(bForearmR);

  const bWingLIn = new THREE.Bone(); bWingLIn.name = 'WingLInner'; bWingLIn.position.set(-0.14, 0.22, -0.14); bChest.add(bWingLIn);
  const bWingLOut = new THREE.Bone(); bWingLOut.name = 'WingLOuter'; bWingLOut.position.set(-0.46, 0.22, -0.06); bWingLIn.add(bWingLOut);

  const bWingRIn = new THREE.Bone(); bWingRIn.name = 'WingRInner'; bWingRIn.position.set(0.14, 0.22, -0.14); bChest.add(bWingRIn);
  const bWingROut = new THREE.Bone(); bWingROut.name = 'WingROuter'; bWingROut.position.set(0.46, 0.22, -0.06); bWingRIn.add(bWingROut);

  const bCape = new THREE.Bone(); bCape.name = 'Cape'; bCape.position.set(0, 0.22, -0.17); bChest.add(bCape);

  const bones = [bRoot, bPelvis, bChest, bHead, bArmL, bForearmL, bArmR, bForearmR, bWingLIn, bWingLOut, bWingRIn, bWingROut, bCape];
  root.add(bRoot);

  // 2) 下身：流畅折褶圣袍 + 金甲护裙 + 银甲护胫
  const skirt = makePart(geoOf('ang_skirt', () => new THREE.CylinderGeometry(0.17, 0.34, 0.66, 12)), robeMat, 0, -0.34, 0);
  const waistBelt = makePart(geoOf('ang_belt', () => new THREE.CylinderGeometry(0.19, 0.19, 0.10, 12)), goldMat, 0, -0.02, 0);
  const tabardF = makePart(geoOf('ang_tabard', () => new THREE.BoxGeometry(0.14, 0.56, 0.04)), sashMat, 0, -0.32, 0.22, -0.16);
  const tabardTrim = makePart(geoOf('ang_ttrim', () => new THREE.BoxGeometry(0.16, 0.05, 0.05)), goldMat, 0, -0.56, 0.26, -0.16);
  const legL = makePart(geoOf('ang_leg', () => new THREE.CylinderGeometry(0.065, 0.052, 0.54, 8)), silverMat, -0.10, -0.44, 0.02);
  const legR = makePart(geoOf('ang_leg', () => new THREE.CylinderGeometry(0.065, 0.052, 0.54, 8)), silverMat, 0.10, -0.44, 0.02);
  const bootL = makePart(geoOf('ang_boot', () => new THREE.BoxGeometry(0.09, 0.08, 0.16)), goldMat, -0.10, -0.68, 0.05);
  const bootR = makePart(geoOf('ang_boot', () => new THREE.BoxGeometry(0.09, 0.08, 0.16)), goldMat, 0.10, -0.68, 0.05);
  bPelvis.add(skirt, waistBelt, tabardF, tabardTrim, legL, legR, bootL, bootR);

  // 3) 胸甲：雕塑轮廓金甲 + 银色胸徽 + 双层流线护肩
  const cuirass = makePart(geoOf('ang_chest', () => new THREE.CylinderGeometry(0.21, 0.16, 0.42, 12)), goldMat, 0, 0.10, 0);
  const chestPlate = makePart(geoOf('ang_cplate', () => new THREE.SphereGeometry(0.19, 10, 8)), goldMat, 0, 0.14, 0.06);
  chestPlate.scale.set(1.05, 1.0, 0.65);
  const emblem = makePart(geoOf('ang_emblem', () => new THREE.OctahedronGeometry(0.075, 0)), bladeMat, 0, 0.16, 0.18, 0, 0, 0, false);
  const collar = makePart(geoOf('ang_collar', () => new THREE.TorusGeometry(0.13, 0.035, 8, 16)), silverMat, 0, 0.29, 0, Math.PI / 2);
  bChest.add(cuirass, chestPlate, emblem, collar);

  // 4) 头部：神圣额冠 + 发光双层悬浮光环
  const head = makePart(geoOf('ang_head', () => new THREE.SphereGeometry(0.13, 12, 10)), skinMat, 0, 0.09, 0);
  const hair = makePart(geoOf('ang_hair', () => new THREE.SphereGeometry(0.14, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)), goldMat, 0, 0.11, -0.02);
  const crown = makePart(geoOf('ang_crown', () => new THREE.TorusGeometry(0.135, 0.02, 6, 16)), goldMat, 0, 0.17, 0.01, Math.PI / 2 - 0.15);
  const haloOuter = makePart(geoOf('ang_halo1', () => new THREE.TorusGeometry(0.22, 0.024, 8, 24)), haloMat, 0, 0.34, -0.02, Math.PI / 2 - 0.12, 0, 0, false);
  const haloInner = makePart(geoOf('ang_halo2', () => new THREE.TorusGeometry(0.15, 0.012, 6, 20)), bladeMat, 0, 0.34, -0.02, Math.PI / 2 - 0.12, 0, 0, false);
  bHead.add(head, hair, crown, haloOuter, haloInner);

  // 5) 双臂 + 护肩 + 圣盾徽光 / 炽金符文圣剑
  const pauldronGeo = geoOf('ang_pauld', () => new THREE.SphereGeometry(0.12, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65));
  const upperArmGeo = geoOf('ang_uarm', () => new THREE.CylinderGeometry(0.055, 0.048, 0.26, 8));
  const foreArmGeo = geoOf('ang_farm', () => new THREE.CylinderGeometry(0.048, 0.042, 0.26, 8));

  bArmL.add(
    makePart(pauldronGeo, goldMat, -0.02, 0.04, 0, 0, 0, 0.35),
    makePart(upperArmGeo, silverMat, -0.04, -0.12, 0.02, 0, 0, -0.20)
  );
  bForearmL.add(
    makePart(foreArmGeo, goldMat, -0.02, -0.10, 0.05, -0.35, 0, -0.10),
    makePart(geoOf('ang_hand', () => new THREE.SphereGeometry(0.046, 8, 6)), skinMat, -0.03, -0.23, 0.10)
  );

  bArmR.add(
    makePart(pauldronGeo, goldMat, 0.02, 0.04, 0, 0, 0, -0.35),
    makePart(upperArmGeo, silverMat, 0.04, -0.12, 0.02, 0, 0, 0.20)
  );
  bForearmR.add(
    makePart(foreArmGeo, goldMat, 0.02, -0.10, 0.05, -0.45, 0, 0.10),
    makePart(geoOf('ang_hand', () => new THREE.SphereGeometry(0.046, 8, 6)), skinMat, 0.03, -0.22, 0.12)
  );

  // 炽金符文圣剑（挂在右前臂，随攻击骨骼真实劈砍！）
  const sword = new THREE.Group();
  sword.position.set(0.04, -0.20, 0.16);
  sword.rotation.set(0.68, 0, -0.08);
  sword.add(
    makePart(geoOf('ang_hilt', () => new THREE.CylinderGeometry(0.024, 0.024, 0.24, 8)), goldMat, 0, -0.08, 0),
    makePart(geoOf('ang_pommel', () => new THREE.OctahedronGeometry(0.048, 0)), goldMat, 0, -0.22, 0),
    makePart(geoOf('ang_guard', () => new THREE.BoxGeometry(0.32, 0.055, 0.065)), goldMat, 0, 0.04, 0),
    makePart(geoOf('ang_guard_gem', () => new THREE.OctahedronGeometry(0.045, 0)), accentMat, 0, 0.04, 0.04, 0, 0, 0, false),
    makePart(geoOf('ang_blade', () => new THREE.BoxGeometry(0.09, 0.92, 0.028)), bladeMat, 0, 0.52, 0, 0, 0, 0, false),
    makePart(geoOf('ang_tip', () => new THREE.ConeGeometry(0.052, 0.22, 4)), bladeMat, 0, 1.08, 0, 0, Math.PI / 4, 0, false)
  );
  bForearmR.add(sword);

  // 6) 双层 16 翎雕塑弯弧圣羽翼（内翼 4 主翎 + 外翼 4 长飞羽，扇动呈现真实海浪曲线）
  const featherGeo = geoOf('ang_fth', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.quadraticCurveTo(0.07, 0.18, 0.045, 0.52);
    sh.quadraticCurveTo(0.015, 0.66, 0, 0.72);
    sh.quadraticCurveTo(-0.025, 0.58, -0.055, 0.22);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false });
    g.center();
    return g;
  });

  const buildWingSide = (inBone, outBone, dir) => {
    // 翼骨金饰梁
    const sparIn = makePart(geoOf('ang_spar', () => new THREE.CylinderGeometry(0.022, 0.032, 0.52, 6)), goldMat,
      dir * 0.24, 0.12, -0.02, 0, 0, -dir * 1.15);
    inBone.add(sparIn);
    // 内翼 4 根递进羽翎
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const f = makePart(featherGeo, featherMat,
        dir * (0.14 + t * 0.30),
        0.04 + t * 0.14 - (1 - t) * 0.14,
        -0.02 - i * 0.012,
        0.08, -dir * 0.14, -dir * (0.45 + t * 0.55)
      );
      f.scale.set(1.0 + t * 0.22, 0.78 + t * 0.42, 1);
      inBone.add(f);
    }
    // 外翼 4 根舒展长飞羽（挂在 WingOuter 骨骼上随二节滞后扇动）
    for (let i = 0; i < 4; i++) {
      const t = i / 3;
      const f = makePart(featherGeo, featherMat,
        dir * (0.12 + t * 0.32),
        0.16 - t * 0.26,
        -0.03 - i * 0.014,
        0.12, -dir * 0.18, -dir * (1.05 + t * 0.48)
      );
      f.scale.set(1.12 - t * 0.14, 1.32 - t * 0.22, 1);
      outBone.add(f);
    }
  };
  buildWingSide(bWingLIn, bWingLOut, -1);
  buildWingSide(bWingRIn, bWingROut, 1);

  // 7) 皇室披风（挂在 Cape 骨骼上随飞行迎风飘扬）
  const capeMesh = makePart(geoOf('ang_cape', () => new THREE.PlaneGeometry(0.46, 0.84, 2, 3)), accentMat, 0, -0.40, -0.04, 0.18);
  const capeBorder = makePart(geoOf('ang_cborder', () => new THREE.BoxGeometry(0.46, 0.05, 0.015)), goldMat, 0, -0.80, -0.11, 0.18);
  bCape.add(capeMesh, capeBorder);

  // 绑定 AnimationMixer 骨骼控制器
  const skeleton = new THREE.Skeleton(bones);
  const clips = getClipsForArchetype('angel');
  const rig = createRigController(bRoot, skeleton, clips, 'angel');

  root.userData.type = 'angel';
  root.userData.side = side;
  root.userData.fromGltf = true; // 启用完整商业模型待遇（含光环与骨骼动画）
  root.userData.rig = rig;
  root.userData.hasSkeleton = true;
  root.userData.boneCount = bones.length;
  root.userData.anim = {};
  return root;
}
