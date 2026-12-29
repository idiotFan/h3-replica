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
  gr.addColorStop(0, '#ebe3d0');
  gr.addColorStop(0.68, '#dfd4ba');
  gr.addColorStop(1, '#c9a966');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 128);
  // 清晰羽毛中轴与羽枝纹理（高对比防泛光糊成一片）
  ctx.strokeStyle = 'rgba(138,104,42,0.58)';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(32, 0); ctx.lineTo(32, 128); ctx.stroke();
  ctx.lineWidth = 1.2;
  for (let y = 8; y < 120; y += 9) {
    ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(4, y + 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(32, y); ctx.lineTo(60, y + 10); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  SHARED_TEX.set('angel_feather', tex);
  return tex;
}

function getRuneBladeTexture() {
  if (SHARED_TEX.has('angel_rune_blade')) return SHARED_TEX.get('angel_rune_blade');
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 256;
  const ctx = cv.getContext('2d');
  const gr = ctx.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, 'rgba(255,250,210,0.95)');
  gr.addColorStop(0.4, 'rgba(255,212,78,0.75)');
  gr.addColorStop(0.85, 'rgba(255,168,36,0.45)');
  gr.addColorStop(1, 'rgba(255,168,36,0.0)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, 64, 256);
  // 圣剑中央光脉与神圣符文刻痕
  ctx.strokeStyle = 'rgba(255,255,245,0.95)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(32, 12); ctx.lineTo(32, 240); ctx.stroke();
  ctx.lineWidth = 2;
  for (let y = 26; y < 224; y += 26) {
    ctx.beginPath();
    ctx.moveTo(32, y - 8);
    ctx.lineTo(44, y);
    ctx.lineTo(32, y + 8);
    ctx.lineTo(20, y);
    ctx.closePath();
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  SHARED_TEX.set('angel_rune_blade', tex);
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
  const runeTex = getRuneBladeTexture();
  const accentHex = side === 1 ? 0xb91c1c : 0x2563eb;

  const goldMat = new THREE.MeshStandardMaterial({
    map: goldTex, color: 0xf4cf6e, roughness: 0.30, metalness: 0.78,
    emissive: 0x5c3806, emissiveIntensity: 0.14, envMapIntensity: 0.72,
  });
  const ivoryMat = new THREE.MeshStandardMaterial({
    color: 0xd9cfbc, roughness: 0.44, metalness: 0.18, envMapIntensity: 0.52,
  });
  const silverMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1, roughness: 0.28, metalness: 0.72, envMapIntensity: 0.68,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x1e2430, roughness: 0.35, metalness: 0.75, envMapIntensity: 0.45,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    color: 0xd4cab6, roughness: 0.78, metalness: 0.04, envMapIntensity: 0.50, side: THREE.DoubleSide,
  });
  const sashMat = new THREE.MeshStandardMaterial({
    color: side === 1 ? 0x8f1a1a : 0xb81d2c, roughness: 0.60, metalness: 0.08, envMapIntensity: 0.55, side: THREE.DoubleSide,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex, roughness: 0.54, metalness: 0.14, envMapIntensity: 0.58, side: THREE.DoubleSide,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe2b896, roughness: 0.68, metalness: 0.02, envMapIntensity: 0.45,
  });
  // 校准羽翼亮度与自发光，在 HDR PMREM + UnrealBloom 下清晰呈现每根雕琢羽翎，彻底杜绝过曝白雾
  const featherMat = new THREE.MeshStandardMaterial({
    map: featherTex, color: 0xe2d9c5, roughness: 0.58, metalness: 0.06,
    emissive: 0xfff0c2, emissiveIntensity: 0.04, envMapIntensity: 0.55, side: THREE.DoubleSide,
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xffeba8, roughness: 0.20, metalness: 0.52,
    emissive: 0xf59e0b, emissiveIntensity: 0.74, envMapIntensity: 0.75,
  });
  // 炽金符文剑光鞘（半透明叠加外层能量刃，零深度写入防遮挡）
  const bladeAuraMat = new THREE.MeshBasicMaterial({
    map: runeTex, color: 0xffd25a, transparent: true, opacity: 0.34,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const haloMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24, roughness: 0.22, metalness: 0.55,
    emissive: 0xf59e0b, emissiveIntensity: 0.92, envMapIntensity: 0.65,
  });

  // 1) 分层骨骼树（节点名与 rigging.js buildAngelClips 严格对齐）
  const bRoot = new THREE.Bone(); bRoot.name = 'Root';
  const bPelvis = new THREE.Bone(); bPelvis.name = 'Pelvis'; bPelvis.position.set(0, 0.72, 0); bRoot.add(bPelvis);
  const bChest = new THREE.Bone(); bChest.name = 'Chest'; bChest.position.set(0, 0.34, 0); bPelvis.add(bChest);
  const bHead = new THREE.Bone(); bHead.name = 'Head'; bHead.position.set(0, 0.34, 0.02); bChest.add(bHead);

  const bArmL = new THREE.Bone(); bArmL.name = 'ArmL'; bArmL.position.set(-0.24, 0.22, 0); bChest.add(bArmL);
  const bForearmL = new THREE.Bone(); bForearmL.name = 'ForearmL'; bForearmL.position.set(-0.055, -0.24, 0.02); bArmL.add(bForearmL);

  const bArmR = new THREE.Bone(); bArmR.name = 'ArmR'; bArmR.position.set(0.24, 0.22, 0); bChest.add(bArmR);
  const bForearmR = new THREE.Bone(); bForearmR.name = 'ForearmR'; bForearmR.position.set(0.055, -0.24, 0.02); bArmR.add(bForearmR);

  const bWingLIn = new THREE.Bone(); bWingLIn.name = 'WingLInner'; bWingLIn.position.set(-0.14, 0.22, -0.14); bChest.add(bWingLIn);
  const bWingLOut = new THREE.Bone(); bWingLOut.name = 'WingLOuter'; bWingLOut.position.set(-0.46, 0.22, -0.06); bWingLIn.add(bWingLOut);

  const bWingRIn = new THREE.Bone(); bWingRIn.name = 'WingRInner'; bWingRIn.position.set(0.14, 0.22, -0.14); bChest.add(bWingRIn);
  const bWingROut = new THREE.Bone(); bWingROut.name = 'WingROuter'; bWingROut.position.set(0.46, 0.22, -0.06); bWingRIn.add(bWingROut);

  const bCape = new THREE.Bone(); bCape.name = 'Cape'; bCape.position.set(0, 0.22, -0.17); bChest.add(bCape);

  const bones = [bRoot, bPelvis, bChest, bHead, bArmL, bForearmL, bArmR, bForearmR, bWingLIn, bWingLOut, bWingRIn, bWingROut, bCape];
  root.add(bRoot);

  // 2) 下身：流畅折褶圣袍（带鎏金裙边）+ 实心叠层腹甲腰柱（无缝贯通髋部与胸甲，任何视角/动作零镂空！）+ 外倾绯红战裙 + 多层裙甲
  const skirt = makePart(geoOf('ang_skirt', () => new THREE.CylinderGeometry(0.18, 0.33, 0.64, 14)), robeMat, 0, -0.34, 0);
  const skirtHem = makePart(geoOf('ang_shem', () => new THREE.TorusGeometry(0.328, 0.022, 6, 18)), goldMat, 0, -0.65, 0, Math.PI / 2);
  // 实心雕塑腰腹核心柱（从骨盆 y=-0.04 一直向上贯入胸甲内部 y=+0.34，配球形腰关节 + 双道鎏金腹甲叠环）
  const abdomenCore = makePart(geoOf('ang_abd_core', () => new THREE.CylinderGeometry(0.172, 0.192, 0.38, 12)), ivoryMat, 0, 0.15, 0);
  const waistJointBall = makePart(geoOf('ang_wjoint', () => new THREE.SphereGeometry(0.172, 12, 10)), ivoryMat, 0, 0.30, 0);
  const fauldRib1 = makePart(geoOf('ang_fauld1', () => new THREE.TorusGeometry(0.184, 0.028, 8, 16)), goldMat, 0, 0.09, 0, Math.PI / 2);
  const fauldRib2 = makePart(geoOf('ang_fauld2', () => new THREE.TorusGeometry(0.176, 0.026, 8, 16)), goldMat, 0, 0.18, 0, Math.PI / 2);
  const waistBelt = makePart(geoOf('ang_belt', () => new THREE.CylinderGeometry(0.205, 0.205, 0.125, 14)), goldMat, 0, 0.00, 0);
  const beltBuckle = makePart(geoOf('ang_buckle', () => new THREE.OctahedronGeometry(0.062, 0)), bladeMat, 0, 0.00, 0.215, 0, 0, 0, false);
  // ★ 锥形圣袍（y=-0.02 处 r=0.18 -> y=-0.66 处 r=0.33，斜率 +0.25），前绶带需 rx=-0.255 使底端向前(+Z)外展贴合，彻底零穿模！
  const tabardF = makePart(geoOf('ang_tabard', () => new THREE.BoxGeometry(0.15, 0.56, 0.036)), sashMat, 0, -0.32, 0.275, -0.255);
  const tabardTrim = makePart(geoOf('ang_ttrim', () => new THREE.BoxGeometry(0.175, 0.055, 0.044)), goldMat, 0, -0.57, 0.340, -0.255);
  const tabardStripe = makePart(geoOf('ang_tstripe', () => new THREE.BoxGeometry(0.032, 0.48, 0.042)), goldMat, 0, -0.32, 0.283, -0.255);
  // 多层象牙白与鎏金髋部裙甲（左右主护裙 + 前侧双层叠甲，均向外展包覆长袍零穿模）
  const tassetUpperGeo = geoOf('ang_tasset_u', () => new THREE.BoxGeometry(0.046, 0.22, 0.22));
  const tassetLowerGeo = geoOf('ang_tasset_l', () => new THREE.BoxGeometry(0.040, 0.18, 0.18));
  const tassetTrimGeo = geoOf('ang_tasset_tr', () => new THREE.BoxGeometry(0.054, 0.032, 0.23));
  const tassetFrontGeo = geoOf('ang_tasset_f', () => new THREE.BoxGeometry(0.125, 0.24, 0.036));
  const tassetFrontTrimGeo = geoOf('ang_tasset_ft', () => new THREE.BoxGeometry(0.135, 0.032, 0.042));
  for (const dir of [-1, 1]) {
    bPelvis.add(
      makePart(tassetUpperGeo, ivoryMat, dir * 0.24, -0.15, 0.0, 0, 0, dir * 0.26),
      makePart(tassetTrimGeo, goldMat, dir * 0.26, -0.24, 0.0, 0, 0, dir * 0.26),
      makePart(tassetLowerGeo, goldMat, dir * 0.285, -0.32, 0.0, 0, 0, dir * 0.28),
      makePart(tassetFrontGeo, ivoryMat, dir * 0.155, -0.16, 0.235, -0.25, dir * 0.30, dir * 0.12),
      makePart(tassetFrontTrimGeo, goldMat, dir * 0.168, -0.26, 0.262, -0.25, dir * 0.30, dir * 0.12)
    );
  }
  const legL = makePart(geoOf('ang_leg', () => new THREE.CylinderGeometry(0.065, 0.052, 0.54, 8)), silverMat, -0.10, -0.44, 0.02);
  const legR = makePart(geoOf('ang_leg', () => new THREE.CylinderGeometry(0.065, 0.052, 0.54, 8)), silverMat, 0.10, -0.44, 0.02);
  const kneeGeo = geoOf('ang_knee', () => new THREE.OctahedronGeometry(0.055, 0));
  const kneeL = makePart(kneeGeo, goldMat, -0.10, -0.38, 0.085);
  const kneeR = makePart(kneeGeo, goldMat, 0.10, -0.38, 0.085);
  const bootL = makePart(geoOf('ang_boot', () => new THREE.BoxGeometry(0.095, 0.085, 0.17)), goldMat, -0.10, -0.68, 0.06);
  const bootR = makePart(geoOf('ang_boot', () => new THREE.BoxGeometry(0.095, 0.085, 0.17)), goldMat, 0.10, -0.68, 0.06);
  bPelvis.add(skirt, skirtHem, abdomenCore, waistJointBall, fauldRib1, fauldRib2, waistBelt, beltBuckle, tabardF, tabardTrim, tabardStripe, legL, legR, kneeL, kneeR, bootL, bootR);

  // 3) 胸甲：饱满象牙白精锻胸腹甲（向下延伸与腰腹核心深叠合）+ 鎏金雕花胸甲片 + 下腹盾片 + 颈柱
  const cuirass = makePart(geoOf('ang_chest', () => new THREE.CylinderGeometry(0.228, 0.172, 0.50, 14)), ivoryMat, 0, 0.06, 0);
  const chestPlate = makePart(geoOf('ang_cplate', () => new THREE.SphereGeometry(0.205, 12, 10)), goldMat, 0, 0.14, 0.065);
  chestPlate.scale.set(1.08, 1.04, 0.68);
  const plackart = makePart(geoOf('ang_plackart', () => new THREE.CylinderGeometry(0.185, 0.155, 0.22, 12)), goldMat, 0, -0.09, 0.025);
  const chestRibGeo = geoOf('ang_crib', () => new THREE.BoxGeometry(0.19, 0.030, 0.032));
  const ribL = makePart(chestRibGeo, goldMat, -0.09, 0.19, 0.175, 0, -0.22, -0.32);
  const ribR = makePart(chestRibGeo, goldMat, 0.09, 0.19, 0.175, 0, 0.22, 0.32);
  const emblem = makePart(geoOf('ang_emblem', () => new THREE.OctahedronGeometry(0.075, 0)), bladeMat, 0, 0.16, 0.205, 0, 0, 0, false);
  const neckCore = makePart(geoOf('ang_neck', () => new THREE.CylinderGeometry(0.078, 0.095, 0.15, 10)), silverMat, 0, 0.32, 0.01);
  const collar = makePart(geoOf('ang_collar', () => new THREE.TorusGeometry(0.14, 0.038, 8, 16)), goldMat, 0, 0.29, 0, Math.PI / 2);
  const gorget = makePart(geoOf('ang_gorget', () => new THREE.TorusGeometry(0.162, 0.022, 6, 16)), ivoryMat, 0, 0.26, 0.02, Math.PI / 2);
  bChest.add(cuirass, chestPlate, plackart, ribL, ribR, emblem, neckCore, collar, gorget);

  // 4) 头部：圣翼战盔 + T形深钢面甲缝 + 鎏金冠冕脊饰 + 太阳翼盔羽 + 双层圣光环（配四向星芒）
  const head = makePart(geoOf('ang_head', () => new THREE.SphereGeometry(0.128, 12, 10)), skinMat, 0, 0.09, 0);
  const helmDome = makePart(geoOf('ang_hair', () => new THREE.SphereGeometry(0.144, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.64)), goldMat, 0, 0.115, -0.01);
  const helmCheekL = makePart(geoOf('ang_cheek', () => new THREE.BoxGeometry(0.048, 0.12, 0.13)), ivoryMat, -0.108, 0.06, 0.035, 0, 0.25, 0.12);
  const helmCheekR = makePart(geoOf('ang_cheek', () => new THREE.BoxGeometry(0.048, 0.12, 0.13)), ivoryMat, 0.108, 0.06, 0.035, 0, -0.25, -0.12);
  const visorBar = makePart(geoOf('ang_visor_h', () => new THREE.BoxGeometry(0.15, 0.032, 0.04)), visorMat, 0, 0.105, 0.118, 0, 0, 0, false);
  const nasalGuard = makePart(geoOf('ang_nasal', () => new THREE.BoxGeometry(0.026, 0.11, 0.038)), goldMat, 0, 0.085, 0.128);
  const crown = makePart(geoOf('ang_crown', () => new THREE.TorusGeometry(0.138, 0.022, 6, 16)), goldMat, 0, 0.17, 0.01, Math.PI / 2 - 0.15);
  const helmComb = makePart(geoOf('ang_hcomb', () => new THREE.BoxGeometry(0.030, 0.095, 0.22)), goldMat, 0, 0.245, -0.02, -0.12);
  const diademCrest = makePart(geoOf('ang_diadem', () => new THREE.ConeGeometry(0.048, 0.145, 4)), goldMat, 0, 0.245, 0.125, 0.22, Math.PI / 4, 0);
  const diademGem = makePart(geoOf('ang_dgem', () => new THREE.OctahedronGeometry(0.034, 0)), bladeMat, 0, 0.195, 0.148, 0, 0, 0, false);
  // 太阳翼盔饰（太阳穴两侧向后扬起的双对精雕金翼）
  const helmWingGeo = geoOf('ang_hwing', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.quadraticCurveTo(0.055, 0.095, 0.155, 0.165);
    sh.quadraticCurveTo(0.105, 0.065, 0.125, 0.012);
    sh.quadraticCurveTo(0.06, -0.01, 0, -0.03);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: false });
    return g;
  });
  const helmWingL = makePart(helmWingGeo, goldMat, -0.128, 0.155, 0.02, 0.08, 2.55, 0.18);
  const helmWingR = makePart(helmWingGeo, goldMat, 0.128, 0.155, 0.02, 0.08, 0.59, -0.18);
  const haloOuter = makePart(geoOf('ang_halo1', () => new THREE.TorusGeometry(0.23, 0.022, 8, 24)), haloMat, 0, 0.36, -0.02, Math.PI / 2 - 0.12, 0, 0, false);
  const haloInner = makePart(geoOf('ang_halo2', () => new THREE.TorusGeometry(0.155, 0.012, 6, 20)), bladeMat, 0, 0.36, -0.02, Math.PI / 2 - 0.12, 0, 0, false);
  const haloRayGeo = geoOf('ang_hray', () => new THREE.OctahedronGeometry(0.028, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ray = makePart(haloRayGeo, bladeMat, Math.cos(a) * 0.25, Math.sin(a) * 0.25, 0, 0, 0, 0, false);
    haloOuter.add(ray);
  }
  bHead.add(head, helmDome, helmCheekL, helmCheekR, visorBar, nasalGuard, crown, helmComb, diademCrest, diademGem, helmWingL, helmWingR, haloOuter, haloInner);

  // 5) 双臂：厚实球形肩/肘无缝装甲关节 + 多层鎏金/象牙白叠层护肩 + 宽厚臂甲护手 + 炽金符文能量鞘圣剑
  const pauldronGeo = geoOf('ang_pauld', () => new THREE.SphereGeometry(0.132, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.66));
  const pauldronSubGeo = geoOf('ang_pauld_sub', () => new THREE.CylinderGeometry(0.118, 0.140, 0.08, 10, 1, true));
  const pauldronFinGeo = geoOf('ang_pauld_fin', () => new THREE.BoxGeometry(0.028, 0.068, 0.18));
  const shoulderJointGeo = geoOf('ang_sh_joint', () => new THREE.SphereGeometry(0.082, 10, 8));
  const upperArmGeo = geoOf('ang_uarm', () => new THREE.CylinderGeometry(0.074, 0.066, 0.28, 10));
  const elbowCopGeo = geoOf('ang_elbow', () => new THREE.SphereGeometry(0.070, 10, 8));
  const elbowWingGeo = geoOf('ang_ewing', () => new THREE.ConeGeometry(0.045, 0.11, 4));
  const foreArmGeo = geoOf('ang_farm', () => new THREE.CylinderGeometry(0.066, 0.058, 0.26, 10));
  const vambraceRimGeo = geoOf('ang_vrim', () => new THREE.TorusGeometry(0.066, 0.015, 6, 14));
  const gauntletGeo = geoOf('ang_hand', () => new THREE.SphereGeometry(0.062, 10, 8));

  bArmL.add(
    makePart(shoulderJointGeo, silverMat, 0.0, 0.0, 0.0),
    makePart(pauldronGeo, goldMat, -0.02, 0.05, 0, 0, 0, 0.35),
    makePart(pauldronSubGeo, ivoryMat, -0.05, -0.02, 0, 0, 0, 0.38),
    makePart(pauldronFinGeo, goldMat, -0.02, 0.125, 0, 0, 0, 0.32),
    makePart(upperArmGeo, silverMat, -0.028, -0.12, 0.01, -0.08, 0, -0.22)
  );
  bForearmL.add(
    makePart(elbowCopGeo, goldMat, 0, 0, 0),
    makePart(elbowWingGeo, goldMat, -0.055, 0.01, -0.02, 0, 0, 1.25),
    makePart(foreArmGeo, goldMat, -0.01, -0.11, 0.045, -0.38, 0, -0.08),
    makePart(vambraceRimGeo, ivoryMat, -0.006, -0.06, 0.026, Math.PI / 2 - 0.38, 0, -0.08),
    makePart(vambraceRimGeo, ivoryMat, -0.014, -0.18, 0.075, Math.PI / 2 - 0.38, 0, -0.08),
    makePart(gauntletGeo, goldMat, -0.02, -0.22, 0.095)
  );

  bArmR.add(
    makePart(shoulderJointGeo, silverMat, 0.0, 0.0, 0.0),
    makePart(pauldronGeo, goldMat, 0.02, 0.05, 0, 0, 0, -0.35),
    makePart(pauldronSubGeo, ivoryMat, 0.05, -0.02, 0, 0, 0, -0.38),
    makePart(pauldronFinGeo, goldMat, 0.02, 0.125, 0, 0, 0, -0.32),
    makePart(upperArmGeo, silverMat, 0.028, -0.12, 0.01, -0.08, 0, 0.22)
  );
  bForearmR.add(
    makePart(elbowCopGeo, goldMat, 0, 0, 0),
    makePart(elbowWingGeo, goldMat, 0.055, 0.01, -0.02, 0, 0, -1.25),
    makePart(foreArmGeo, goldMat, 0.01, -0.11, 0.052, -0.44, 0, 0.08),
    makePart(vambraceRimGeo, ivoryMat, 0.006, -0.06, 0.030, Math.PI / 2 - 0.44, 0, 0.08),
    makePart(vambraceRimGeo, ivoryMat, 0.014, -0.18, 0.084, Math.PI / 2 - 0.44, 0, 0.08),
    makePart(gauntletGeo, goldMat, 0.02, -0.22, 0.108)
  );

  // 炽金符文圣剑（翼形护手 + 实心发光剑身 + 半透明叠加符文能量光鞘，紧密握持于右铠手！）
  const sword = new THREE.Group();
  sword.position.set(0.025, -0.21, 0.125);
  sword.rotation.set(0.68, 0, -0.08);
  const guardWingGeo = geoOf('ang_gwing', () => new THREE.ConeGeometry(0.045, 0.16, 4));
  sword.add(
    makePart(geoOf('ang_hilt', () => new THREE.CylinderGeometry(0.024, 0.024, 0.24, 8)), goldMat, 0, -0.08, 0),
    makePart(geoOf('ang_pommel', () => new THREE.OctahedronGeometry(0.050, 0)), goldMat, 0, -0.22, 0),
    makePart(geoOf('ang_guard', () => new THREE.BoxGeometry(0.32, 0.055, 0.068)), goldMat, 0, 0.04, 0),
    makePart(guardWingGeo, goldMat, -0.17, 0.09, 0, 0, 0, 0.42),
    makePart(guardWingGeo, goldMat, 0.17, 0.09, 0, 0, 0, -0.42),
    makePart(geoOf('ang_guard_gem', () => new THREE.OctahedronGeometry(0.046, 0)), accentMat, 0, 0.04, 0.042, 0, 0, 0, false),
    makePart(geoOf('ang_blade', () => new THREE.BoxGeometry(0.09, 0.94, 0.028)), bladeMat, 0, 0.53, 0, 0, 0, 0, false),
    makePart(geoOf('ang_fuller', () => new THREE.BoxGeometry(0.026, 0.78, 0.036)), goldMat, 0, 0.46, 0, 0, 0, 0, false),
    makePart(geoOf('ang_tip', () => new THREE.ConeGeometry(0.052, 0.22, 4)), bladeMat, 0, 1.10, 0, 0, Math.PI / 4, 0, false),
    // 半透明叠加外层符文光刃能量鞘（正反交错双层营造炽热光晕体积感）
    makePart(geoOf('ang_aura_blade', () => new THREE.BoxGeometry(0.165, 1.04, 0.062)), bladeAuraMat, 0, 0.58, 0, 0, 0, 0, false),
    makePart(geoOf('ang_aura_tip', () => new THREE.ConeGeometry(0.095, 0.30, 4)), bladeAuraMat, 0, 1.18, 0, 0, Math.PI / 4, 0, false)
  );
  bForearmR.add(sword);

  // 6) 双层 16 翎雕塑弯弧圣羽翼 + 鎏金翼肩护甲与羽骨雕饰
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
  const wingGuardGeo = geoOf('ang_wguard', () => new THREE.BoxGeometry(0.24, 0.13, 0.075));
  const wingGuardTrimGeo = geoOf('ang_wgtrim', () => new THREE.BoxGeometry(0.26, 0.036, 0.088));
  const wingJointCapGeo = geoOf('ang_wjcap', () => new THREE.OctahedronGeometry(0.062, 0));

  const buildWingSide = (inBone, outBone, dir) => {
    // 翼根鎏金护肩甲（包裹羽翼关节，配象牙白嵌板与金冠棱）
    const wGuard = makePart(wingGuardGeo, goldMat, dir * 0.11, 0.09, -0.01, 0.10, -dir * 0.22, dir * 0.42);
    const wGuardInlay = makePart(wingGuardTrimGeo, ivoryMat, dir * 0.11, 0.06, 0.0, 0.10, -dir * 0.22, dir * 0.42);
    const wJointCap = makePart(wingJointCapGeo, goldMat, dir * 0.42, 0.21, -0.03, 0, 0, 0);
    inBone.add(wGuard, wGuardInlay, wJointCap);
    // 翼骨金饰梁
    const sparIn = makePart(geoOf('ang_spar', () => new THREE.CylinderGeometry(0.022, 0.034, 0.54, 6)), goldMat,
      dir * 0.24, 0.12, -0.02, 0, 0, -dir * 1.15);
    inBone.add(sparIn);
    // 外翼金饰梁与翼尖扣
    const sparOut = makePart(geoOf('ang_spar_out', () => new THREE.CylinderGeometry(0.015, 0.022, 0.42, 6)), goldMat,
      dir * 0.20, 0.05, -0.02, 0, 0, -dir * 1.45);
    outBone.add(sparOut);
    // 内翼 5 根递进主羽翎 + 3 根前排覆羽（丰满无空隙、立体雕琢感！）
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const f = makePart(featherGeo, featherMat,
        dir * (0.12 + t * 0.34),
        0.04 + t * 0.16 - (1 - t) * 0.12,
        -0.02 - i * 0.010,
        0.08, -dir * 0.14, -dir * (0.38 + t * 0.62)
      );
      f.scale.set(1.22 + t * 0.22, 0.82 + t * 0.44, 1);
      inBone.add(f);
    }
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      const cov = makePart(featherGeo, goldMat,
        dir * (0.14 + t * 0.24),
        0.10 + t * 0.09,
        0.01 - i * 0.008,
        0.06, -dir * 0.12, -dir * (0.58 + t * 0.46)
      );
      cov.scale.set(0.95, 0.46 + t * 0.14, 1);
      inBone.add(cov);
    }
    // 外翼 5 根舒展长飞羽（挂在 WingOuter 骨骼上随二节滞后扇动）
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const f = makePart(featherGeo, featherMat,
        dir * (0.10 + t * 0.36),
        0.18 - t * 0.30,
        -0.03 - i * 0.012,
        0.12, -dir * 0.18, -dir * (0.98 + t * 0.54)
      );
      f.scale.set(1.28 - t * 0.16, 1.36 - t * 0.24, 1);
      outBone.add(f);
    }
  };
  buildWingSide(bWingLIn, bWingLOut, -1);
  buildWingSide(bWingRIn, bWingROut, 1);

  // 7) 皇室披风（挂在 Cape 骨骼上随飞行迎风飘扬，配象牙金边装饰）
  const capeMesh = makePart(geoOf('ang_cape', () => new THREE.PlaneGeometry(0.46, 0.84, 2, 3)), accentMat, 0, -0.40, -0.04, 0.18);
  const capeBorder = makePart(geoOf('ang_cborder', () => new THREE.BoxGeometry(0.47, 0.055, 0.016)), goldMat, 0, -0.80, -0.11, 0.18);
  const capeClasp = makePart(geoOf('ang_cclasp', () => new THREE.BoxGeometry(0.32, 0.045, 0.025)), goldMat, 0, -0.02, 0.01, 0.12);
  bCape.add(capeMesh, capeBorder, capeClasp);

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
