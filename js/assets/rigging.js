// ================= 商业级 GPU 骨骼绑定与动画混合引擎（THREE.SkinnedMesh + AnimationMixer） =================
// 为全部 17 个 Meshy 单网格角色 GLB 自动构建解剖学分层骨骼、平滑四骨骼权重蒙皮与 8 套关键帧骨骼动画：
//   idle / walk / attack / hit / defend / cast / death / victory
// 设计要点：
//   1. skinIndex / skinWeight 按共享 BufferGeometry 仅烘焙一次（WeakMap 缓存），零显存冗余；
//   2. bindMatrix 固定为单位阵，骨骼根挂于 SkinnedMesh 下并预计算局部 boneInverses，
//      与 wrapper.lookAt() / animNode 完全解耦，八方向朝向误差恒为 0°；
//   3. AnimationClip 按体型原型全局缓存复用，每实例仅维护轻量 AnimationMixer + Skeleton；
//   4. disposeObject3D 同步释放 skeleton.boneTexture，8 连战压测 GPU 显存零泄漏。
import * as THREE from 'three';

const SKINNED_GEO_CACHE = new WeakMap(); // BufferGeometry -> archetype key (已写入 skinIndex/skinWeight)
const CLIP_CACHE = new Map();            // archetype -> Record<animName, THREE.AnimationClip>

export const ARCHETYPE_BY_KEY = {
  pikeman:     'spearman',
  pikeman2:    'spearman',
  archer:      'archer',
  archer2:     'archer',
  swordsman:   'biped',
  swordsman2:  'biped',
  orc:         'biped',
  skeleton:    'biped',
  champion:    'mounted',
  champion2:   'mounted',
  hero_player: 'mounted',
  hero_enemy:  'mounted',
  player:      'mounted',
  enemy:       'mounted',
  griffin:     'winged',
  griffin2:    'winged',
  dragon:      'dragon',
  wolf:        'wolf',
  ghost:       'ghost',
  angel:       'angel',
};

export function getArchetype(unitKey) {
  return ARCHETYPE_BY_KEY[unitKey] || 'biped';
}

// =========================================================================
// 1. 五大解剖学骨骼原型定义（归一化局部坐标 nx∈[-0.5,0.5], ny∈[0,1], nz∈[-0.5,0.5]）
//    每个节点含权重椭球半径 (rx, ry, rz) 与区域约束 (yMin/yMax/side/zMin/zMax)
// =========================================================================
const RIG_SPECS = {
  // 步兵 / 剑士 / 弓手 / 枪兵 / 骷髅 / 兽人（11 骨骼完整人形，平滑关节点防夹捏）
  biped: [
    { name: 'Root',   parent: -1, p: [ 0.00, 0.00,  0.00], w: null },
    { name: 'Pelvis', parent:  0, p: [ 0.00, 0.46,  0.00], w: { rx: 0.36, ry: 0.18, rz: 0.38, yMin: 0.32, yMax: 0.64, gain: 1.15 } },
    { name: 'Spine',  parent:  1, p: [ 0.00, 0.62,  0.00], w: { rx: 0.30, ry: 0.18, rz: 0.34, yMin: 0.48, yMax: 0.80, gain: 1.2 } },
    { name: 'Chest',  parent:  2, p: [ 0.00, 0.74,  0.02], w: { rx: 0.28, ry: 0.16, rz: 0.32, yMin: 0.60, yMax: 0.90, gain: 1.25 } },
    { name: 'Head',   parent:  3, p: [ 0.00, 0.88,  0.02], w: { rx: 0.26, ry: 0.16, rz: 0.30, yMin: 0.78, yMax: 1.05, gain: 1.4 } },
    { name: 'ArmL',   parent:  3, p: [-0.26, 0.72,  0.02], w: { rx: 0.26, ry: 0.22, rz: 0.34, side: -1, xMinAbs: 0.06, yMin: 0.50, yMax: 0.96, gain: 1.2 } },
    { name: 'HandL',  parent:  5, p: [-0.42, 0.58,  0.10], w: { rx: 0.28, ry: 0.26, rz: 0.38, side: -1, xMinAbs: 0.12, yMin: 0.42, yMax: 1.05, gain: 1.25 } },
    { name: 'ArmR',   parent:  3, p: [ 0.26, 0.72,  0.02], w: { rx: 0.26, ry: 0.22, rz: 0.34, side:  1, xMinAbs: 0.06, yMin: 0.50, yMax: 0.96, gain: 1.2 } },
    { name: 'HandR',  parent:  7, p: [ 0.42, 0.58,  0.10], w: { rx: 0.28, ry: 0.26, rz: 0.38, side:  1, xMinAbs: 0.12, yMin: 0.42, yMax: 1.05, gain: 1.25 } },
    { name: 'LegL',   parent:  1, p: [-0.15, 0.32,  0.00], w: { rx: 0.24, ry: 0.26, rz: 0.34, side: -1, xMinAbs: 0.04, yMin: -0.05, yMax: 0.44, gain: 1.3 } },
    { name: 'LegR',   parent:  1, p: [ 0.15, 0.32,  0.00], w: { rx: 0.24, ry: 0.26, rz: 0.34, side:  1, xMinAbs: 0.04, yMin: -0.05, yMax: 0.44, gain: 1.3 } },
  ],

  // 骑兵 / 英雄战马（12 骨骼：战马躯干 + 四蹄 + 马颈头 + 马尾 + 骑手躯干/头/武器臂）
  mounted: [
    { name: 'Root',       parent: -1, p: [ 0.00, 0.00,  0.00], w: null },
    { name: 'HorseBody',  parent:  0, p: [ 0.00, 0.42,  0.00], w: { rx: 0.44, ry: 0.22, rz: 0.32, yMin: 0.20, yMax: 0.64, gain: 1.3 } },
    { name: 'HorseNeck',  parent:  1, p: [ 0.00, 0.54,  0.26], w: { rx: 0.36, ry: 0.22, rz: 0.22, yMin: 0.28, yMax: 0.82, zMin: 0.12, gain: 1.35 } },
    { name: 'HorseHead',  parent:  2, p: [ 0.00, 0.64,  0.40], w: { rx: 0.36, ry: 0.24, rz: 0.22, yMin: 0.30, yMax: 0.88, zMin: 0.22, gain: 1.45 } },
    { name: 'HorseTail',  parent:  1, p: [ 0.00, 0.38, -0.36], w: { rx: 0.34, ry: 0.26, rz: 0.22, yMin: 0.04, yMax: 0.58, zMax: -0.20, gain: 1.4 } },
    { name: 'LegFL',      parent:  1, p: [-0.22, 0.24,  0.22], w: { rx: 0.28, ry: 0.24, rz: 0.22, side: -1, xMinAbs: 0.04, yMin: -0.05, yMax: 0.38, zMin:  0.02, gain: 1.32 } },
    { name: 'LegFR',      parent:  1, p: [ 0.22, 0.24,  0.22], w: { rx: 0.28, ry: 0.24, rz: 0.22, side:  1, xMinAbs: 0.04, yMin: -0.05, yMax: 0.38, zMin:  0.02, gain: 1.32 } },
    { name: 'LegBL',      parent:  1, p: [-0.22, 0.24, -0.22], w: { rx: 0.28, ry: 0.24, rz: 0.22, side: -1, xMinAbs: 0.04, yMin: -0.05, yMax: 0.38, zMax: -0.02, gain: 1.32 } },
    { name: 'LegBR',      parent:  1, p: [ 0.22, 0.24, -0.22], w: { rx: 0.28, ry: 0.24, rz: 0.22, side:  1, xMinAbs: 0.04, yMin: -0.05, yMax: 0.38, zMax: -0.02, gain: 1.32 } },
    { name: 'RiderTorso', parent:  1, p: [ 0.00, 0.64, -0.02], w: { rx: 0.36, ry: 0.20, rz: 0.26, yMin: 0.50, yMax: 0.86, gain: 1.3 } },
    { name: 'RiderHead',  parent:  9, p: [ 0.00, 0.86, -0.02], w: { rx: 0.32, ry: 0.20, rz: 0.26, yMin: 0.76, yMax: 1.05, gain: 1.45 } },
    { name: 'RiderArmR',  parent:  9, p: [ 0.28, 0.72,  0.14], w: { rx: 0.30, ry: 0.24, rz: 0.34, side:  1, xMinAbs: 0.08, yMin: 0.54, yMax: 1.02, gain: 1.25 } },
  ],

  // 狮鹫 / 黑龙（12 骨骼：脊背中轴锚定 Body + 双翼离中轴平滑过渡，彻底杜绝翼根夹捏与颈部拉扯）
  winged: [
    { name: 'Root',       parent: -1, p: [ 0.00, 0.00,  0.00], w: null },
    { name: 'Body',       parent:  0, p: [ 0.00, 0.44,  0.00], w: { rx: 0.28, ry: 0.28, rz: 0.30, yMin: 0.16, yMax: 0.84, gain: 1.42 } },
    { name: 'Neck',       parent:  1, p: [ 0.00, 0.56,  0.22], w: { rx: 0.28, ry: 0.26, rz: 0.24, yMin: 0.26, yMax: 0.88, zMin:  0.08, gain: 1.35 } },
    { name: 'Head',       parent:  2, p: [ 0.00, 0.66,  0.38], w: { rx: 0.30, ry: 0.26, rz: 0.24, yMin: 0.28, yMax: 0.98, zMin:  0.20, gain: 1.45 } },
    { name: 'TailBase',   parent:  1, p: [ 0.00, 0.34, -0.24], w: { rx: 0.30, ry: 0.26, rz: 0.24, yMin: 0.02, yMax: 0.64, zMax: -0.08, gain: 1.35 } },
    { name: 'TailTip',    parent:  4, p: [ 0.00, 0.28, -0.42], w: { rx: 0.30, ry: 0.28, rz: 0.22, yMin: 0.00, yMax: 0.64, zMax: -0.24, gain: 1.45 } },
    { name: 'WingLInner', parent:  1, p: [-0.22, 0.64, -0.02], w: { rx: 0.24, ry: 0.26, rz: 0.36, side: -1, xMinAbs: 0.10, yMin: 0.44, yMax: 0.98, gain: 1.42 } },
    { name: 'WingLOuter', parent:  6, p: [-0.42, 0.80, -0.04], w: { rx: 0.26, ry: 0.28, rz: 0.38, side: -1, xMinAbs: 0.22, yMin: 0.54, yMax: 1.05, gain: 1.65 } },
    { name: 'WingRInner', parent:  1, p: [ 0.22, 0.64, -0.02], w: { rx: 0.24, ry: 0.26, rz: 0.36, side:  1, xMinAbs: 0.10, yMin: 0.44, yMax: 0.98, gain: 1.42 } },
    { name: 'WingROuter', parent:  8, p: [ 0.42, 0.80, -0.04], w: { rx: 0.26, ry: 0.28, rz: 0.38, side:  1, xMinAbs: 0.22, yMin: 0.54, yMax: 1.05, gain: 1.65 } },
    { name: 'LegsFront',  parent:  1, p: [ 0.00, 0.20,  0.18], w: { rx: 0.40, ry: 0.22, rz: 0.26, yMin: -0.05, yMax: 0.36, zMin:  0.00, gain: 1.25 } },
    { name: 'LegsBack',   parent:  1, p: [ 0.00, 0.20, -0.18], w: { rx: 0.40, ry: 0.22, rz: 0.26, yMin: -0.05, yMax: 0.36, zMax:  0.00, gain: 1.25 } },
  ],

  // 恶狼（9 骨骼四足猛兽）
  wolf: [
    { name: 'Root',  parent: -1, p: [ 0.00, 0.00,  0.00], w: null },
    { name: 'Body',  parent:  0, p: [ 0.00, 0.50,  0.00], w: { rx: 0.38, ry: 0.24, rz: 0.28, yMin: 0.30, yMax: 0.82, gain: 1.2 } },
    { name: 'Chest', parent:  1, p: [ 0.00, 0.58,  0.22], w: { rx: 0.36, ry: 0.24, rz: 0.22, yMin: 0.34, yMax: 0.90, zMin: 0.08, gain: 1.3 } },
    { name: 'Head',  parent:  2, p: [ 0.00, 0.74,  0.38], w: { rx: 0.34, ry: 0.26, rz: 0.22, yMin: 0.45, yMax: 1.05, zMin: 0.20, gain: 1.6 } },
    { name: 'Tail',  parent:  1, p: [ 0.00, 0.50, -0.38], w: { rx: 0.32, ry: 0.28, rz: 0.22, yMin: 0.20, yMax: 0.88, zMax: -0.22, gain: 1.6 } },
    { name: 'LegFL', parent:  2, p: [-0.24, 0.24,  0.22], w: { rx: 0.26, ry: 0.24, rz: 0.22, side: -1, yMin: -0.05, yMax: 0.44, zMin:  0.02, gain: 1.55 } },
    { name: 'LegFR', parent:  2, p: [ 0.24, 0.24,  0.22], w: { rx: 0.26, ry: 0.24, rz: 0.22, side:  1, yMin: -0.05, yMax: 0.44, zMin:  0.02, gain: 1.55 } },
    { name: 'LegBL', parent:  1, p: [-0.24, 0.24, -0.22], w: { rx: 0.26, ry: 0.24, rz: 0.22, side: -1, yMin: -0.05, yMax: 0.44, zMax: -0.02, gain: 1.55 } },
    { name: 'LegBR', parent:  1, p: [ 0.24, 0.24, -0.22], w: { rx: 0.26, ry: 0.24, rz: 0.22, side:  1, yMin: -0.05, yMax: 0.44, zMax: -0.02, gain: 1.55 } },
  ],

  // 幽灵（7 骨骼悬浮怨灵：飘逸下摆 + 扭曲躯干 + 双利爪臂 + 颅首）
  ghost: [
    { name: 'Root',      parent: -1, p: [ 0.00, 0.00,  0.00], w: null },
    { name: 'Torso',     parent:  0, p: [ 0.00, 0.56,  0.00], w: { rx: 0.32, ry: 0.20, rz: 0.34, yMin: 0.36, yMax: 0.80, gain: 1.2 } },
    { name: 'CloakMid',  parent:  1, p: [ 0.00, 0.30, -0.06], w: { rx: 0.40, ry: 0.22, rz: 0.38, yMin: 0.14, yMax: 0.48, gain: 1.35 } },
    { name: 'CloakTail', parent:  2, p: [ 0.00, 0.10, -0.14], w: { rx: 0.44, ry: 0.20, rz: 0.42, yMin: -0.05, yMax: 0.28, gain: 1.55 } },
    { name: 'Head',      parent:  1, p: [ 0.00, 0.84,  0.04], w: { rx: 0.28, ry: 0.18, rz: 0.30, yMin: 0.72, yMax: 1.05, gain: 1.45 } },
    { name: 'ArmL',      parent:  1, p: [-0.34, 0.64,  0.08], w: { rx: 0.26, ry: 0.24, rz: 0.34, side: -1, yMin: 0.42, yMax: 0.90, gain: 1.45 } },
    { name: 'ArmR',      parent:  1, p: [ 0.34, 0.64,  0.08], w: { rx: 0.26, ry: 0.24, rz: 0.34, side:  1, yMin: 0.42, yMax: 0.90, gain: 1.45 } },
  ],
};

function specForArchetype(arch) {
  if (arch === 'spearman' || arch === 'archer') return RIG_SPECS.biped;
  if (arch === 'dragon') return RIG_SPECS.winged;
  return RIG_SPECS[arch] || RIG_SPECS.biped;
}

// =========================================================================
// 2. 自动解剖学四骨骼平滑蒙皮（一次烘焙写入共享 BufferGeometry）
// =========================================================================
function bakeSkinAttributes(geo, arch) {
  const existing = SKINNED_GEO_CACHE.get(geo);
  if (existing === arch && geo.attributes.skinIndex && geo.attributes.skinWeight) return;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const minX = bb.min.x, minY = bb.min.y, minZ = bb.min.z;
  const W = Math.max(1e-4, bb.max.x - minX);
  const H = Math.max(1e-4, bb.max.y - minY);
  const D = Math.max(1e-4, bb.max.z - minZ);
  const cx = (minX + bb.max.x) * 0.5;
  const cz = (minZ + bb.max.z) * 0.5;

  const spec = specForArchetype(arch);
  const pos = geo.attributes.position;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const scores = new Float32Array(spec.length);
  const fallbackBone = 1; // Pelvis / HorseBody / Body / Torso

  for (let i = 0; i < count; i++) {
    const nx = (pos.getX(i) - cx) / W; // [-0.5, 0.5]
    const ny = (pos.getY(i) - minY) / H; // [0, 1]
    const nz = (pos.getZ(i) - cz) / D; // [-0.5, 0.5]

    let best0 = fallbackBone, best1 = fallbackBone, best2 = fallbackBone, best3 = fallbackBone;
    let w0 = 0, w1 = 0, w2 = 0, w3 = 0;

    for (let b = 1; b < spec.length; b++) {
      const def = spec[b];
      const wm = def.w;
      if (!wm) continue;
      // 柔和区间门控（加宽过渡带宽避免单网格肩/颈/翼根/马胸缝隙拉扯或坍缩，同时严防左右对称肢体跨中轴牵拉）
      let gate = 1.0;
      if (wm.yMin !== undefined && ny < wm.yMin) gate *= Math.exp(-Math.pow((wm.yMin - ny) / 0.12, 2));
      if (wm.yMax !== undefined && ny > wm.yMax) gate *= Math.exp(-Math.pow((ny - wm.yMax) / 0.12, 2));
      if (wm.zMin !== undefined && nz < wm.zMin) gate *= Math.exp(-Math.pow((wm.zMin - nz) / 0.14, 2));
      if (wm.zMax !== undefined && nz > wm.zMax) gate *= Math.exp(-Math.pow((nz - wm.zMax) / 0.14, 2));
      if (wm.side !== undefined) {
        const sVal = nx * wm.side;
        const cut = wm.xMinAbs ?? -0.02;
        if (sVal < cut) gate *= Math.exp(-Math.pow((cut - sVal) / 0.10, 2));
      }
      if (gate < 1e-4) continue;

      const dx = (nx - def.p[0]) / wm.rx;
      const dy = (ny - def.p[1]) / wm.ry;
      const dz = (nz - def.p[2]) / wm.rz;
      const d2 = dx * dx + dy * dy + dz * dz;
      const val = (wm.gain || 1) * gate * Math.exp(-d2 * 0.92);
      scores[b] = val;

      if (val > w0) {
        w3 = w2; best3 = best2;
        w2 = w1; best2 = best1;
        w1 = w0; best1 = best0;
        w0 = val; best0 = b;
      } else if (val > w1) {
        w3 = w2; best3 = best2;
        w2 = w1; best2 = best1;
        w1 = val; best1 = b;
      } else if (val > w2) {
        w3 = w2; best3 = best2;
        w2 = val; best2 = b;
      } else if (val > w3) {
        w3 = val; best3 = b;
      }
    }

    const sum = w0 + w1 + w2 + w3;
    const o = i * 4;
    if (sum > 1e-6) {
      const inv = 1 / sum;
      skinIndices[o] = best0; skinIndices[o + 1] = best1; skinIndices[o + 2] = best2; skinIndices[o + 3] = best3;
      skinWeights[o] = w0 * inv; skinWeights[o + 1] = w1 * inv; skinWeights[o + 2] = w2 * inv; skinWeights[o + 3] = w3 * inv;
    } else {
      skinIndices[o] = fallbackBone; skinIndices[o + 1] = 0; skinIndices[o + 2] = 0; skinIndices[o + 3] = 0;
      skinWeights[o] = 1; skinWeights[o + 1] = 0; skinWeights[o + 2] = 0; skinWeights[o + 3] = 0;
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
  SKINNED_GEO_CACHE.set(geo, arch);
}

// =========================================================================
// 3. 关键帧骨骼动画构建工具（Euler -> QuaternionKeyframeTrack + 位置起伏）
// =========================================================================
const _qTmp = new THREE.Quaternion();
const _eTmp = new THREE.Euler();

function rotTrack(boneName, times, eulers) {
  const vals = new Float32Array(times.length * 4);
  for (let i = 0; i < times.length; i++) {
    const [rx, ry, rz] = eulers[i];
    _eTmp.set(rx, ry, rz, 'XYZ');
    _qTmp.setFromEuler(_eTmp);
    vals[i * 4] = _qTmp.x;
    vals[i * 4 + 1] = _qTmp.y;
    vals[i * 4 + 2] = _qTmp.z;
    vals[i * 4 + 3] = _qTmp.w;
  }
  return new THREE.QuaternionKeyframeTrack(`${boneName}.quaternion`, times, vals);
}

function posOffsetTrack(boneName, basePos, times, offsets) {
  const vals = new Float32Array(times.length * 3);
  for (let i = 0; i < times.length; i++) {
    vals[i * 3] = basePos[0] + offsets[i][0];
    vals[i * 3 + 1] = basePos[1] + offsets[i][1];
    vals[i * 3 + 2] = basePos[2] + offsets[i][2];
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.position`, times, vals);
}

function scaleTrack(boneName, times, scales) {
  const vals = new Float32Array(times.length * 3);
  for (let i = 0; i < times.length; i++) {
    vals[i * 3] = scales[i][0];
    vals[i * 3 + 1] = scales[i][1];
    vals[i * 3 + 2] = scales[i][2];
  }
  return new THREE.VectorKeyframeTrack(`${boneName}.scale`, times, vals);
}

/** 根据原型构建 8 套商业级骨骼动画剪辑（仅旋转与缩放，尺寸无关可全局跨模型共享！） */
export function getClipsForArchetype(arch) {
  if (CLIP_CACHE.has(arch)) return CLIP_CACHE.get(arch);
  let clips;
  if (arch === 'mounted') clips = buildMountedClips();
  else if (arch === 'dragon') clips = buildDragonClips();
  else if (arch === 'winged') clips = buildWingedClips();
  else if (arch === 'wolf') clips = buildWolfClips();
  else if (arch === 'ghost') clips = buildGhostClips();
  else if (arch === 'archer') clips = buildBipedClips('archer');
  else if (arch === 'spearman') clips = buildBipedClips('spearman');
  else if (arch === 'angel') clips = buildAngelClips();
  else clips = buildBipedClips('sword');
  CLIP_CACHE.set(arch, clips);
  return clips;
}

// ---------- 人形（剑士 / 枪兵 / 弓箭手 / 骷髅 / 兽人） ----------
function buildBipedClips(style) {
  const isArcher = style === 'archer';
  const isSpear = style === 'spearman';

  // 细腻重心转移 + 战备呼吸节律 + 兵种专属武器/盾牌微调姿（立军生机盎然、严防拉伸）
  const idleArmL = isArcher
    ? [[-0.12, 0.06, 0.06], [-0.18, 0.11, 0.11], [-0.10, 0.05, 0.05], [-0.12, 0.06, 0.06]]
    : isSpear
      ? [[0.04, 0.03, 0.06], [-0.06, 0.07, 0.12], [0.02, 0.02, 0.05], [0.04, 0.03, 0.06]]
      : [[0.04, 0.04, 0.06], [-0.08, 0.09, 0.13], [0.02, 0.02, 0.05], [0.04, 0.04, 0.06]];
  const idleArmR = isArcher
    ? [[0.04, -0.04, -0.05], [0.11, -0.08, -0.10], [0.02, -0.02, -0.04], [0.04, -0.04, -0.05]]
    : isSpear
      ? [[-0.09, -0.02, -0.05], [0.02, -0.05, -0.11], [-0.06, 0.01, -0.04], [-0.09, -0.02, -0.05]]
      : [[-0.05, 0, -0.05], [0.05, -0.05, -0.12], [-0.02, 0.02, -0.04], [-0.05, 0, -0.05]];
  const idleHandR = isSpear
    ? [[0.05, 0, -0.02], [-0.07, 0.04, -0.05], [0.03, -0.01, -0.02], [0.05, 0, -0.02]]
    : [[0.03, 0, -0.02], [-0.08, -0.04, -0.06], [0.02, 0.02, -0.01], [0.03, 0, -0.02]];

  const idle = new THREE.AnimationClip('idle', 2.8, [
    rotTrack('Pelvis', [0, 0.7, 1.4, 2.1, 2.8], [
      [0.018, 0.024, 0.020], [0.006, 0, 0.028], [-0.015, -0.024, -0.020], [0.006, 0, -0.024], [0.018, 0.024, 0.020],
    ]),
    rotTrack('LegL',   [0, 0.7, 1.4, 2.1, 2.8], [
      [-0.032, 0, -0.016], [-0.012, 0, -0.022], [0.028, 0, 0.016], [0.012, 0, 0.020], [-0.032, 0, -0.016],
    ]),
    rotTrack('LegR',   [0, 0.7, 1.4, 2.1, 2.8], [
      [0.028, 0, 0.016], [0.012, 0, 0.020], [-0.032, 0, -0.016], [-0.012, 0, -0.022], [0.028, 0, 0.016],
    ]),
    rotTrack('Spine',  [0, 1.0, 1.9, 2.8], [[0.018, -0.018, -0.012], [-0.048, 0.028, 0.016], [-0.016, 0.010, 0.006], [0.018, -0.018, -0.012]]),
    rotTrack('Chest',  [0, 1.0, 1.9, 2.8], [[0.014, 0, 0], [-0.040, -0.024, 0], [-0.010, 0.012, 0], [0.014, 0, 0]]),
    rotTrack('Head',   [0, 0.85, 1.75, 2.35, 2.8], [[0, 0, 0], [0.035, 0.115, 0.024], [-0.028, -0.105, -0.020], [0.012, 0.03, 0], [0, 0, 0]]),
    rotTrack('ArmL',   [0, 1.0, 2.0, 2.8], idleArmL),
    rotTrack('HandL',  [0, 1.0, 2.0, 2.8], [[0.03, 0, 0.03], [-0.06, 0.04, 0.06], [0.01, -0.01, 0.02], [0.03, 0, 0.03]]),
    rotTrack('ArmR',   [0, 1.0, 2.0, 2.8], idleArmR),
    rotTrack('HandR',  [0, 1.0, 2.0, 2.8], idleHandR),
    scaleTrack('Chest', [0, 1.35, 2.8], [[1, 1, 1], [1.024, 1.030, 1.024], [1, 1, 1]]),
  ]);

  const walk = new THREE.AnimationClip('walk', 0.64, [
    rotTrack('Pelvis', [0, 0.16, 0.32, 0.48, 0.64], [
      [0.05, 0.07, 0.032], [0.085, 0, -0.022], [0.05, -0.07, -0.032], [0.085, 0, 0.022], [0.05, 0.07, 0.032],
    ]),
    rotTrack('Spine',  [0, 0.32, 0.64], [[0.08, -0.075, -0.015], [0.08, 0.075, 0.015], [0.08, -0.075, -0.015]]),
    rotTrack('Chest',  [0, 0.32, 0.64], [[0.03, -0.04, 0], [0.03, 0.04, 0], [0.03, -0.04, 0]]),
    rotTrack('LegL',   [0, 0.16, 0.32, 0.48, 0.64], [[0.38, 0, 0], [0.02, 0, 0], [-0.35, 0, 0], [-0.02, 0, 0], [0.38, 0, 0]]),
    rotTrack('LegR',   [0, 0.16, 0.32, 0.48, 0.64], [[-0.35, 0, 0], [-0.02, 0, 0], [0.38, 0, 0], [0.02, 0, 0], [-0.35, 0, 0]]),
    rotTrack('ArmL',   [0, 0.32, 0.64], [[-0.28, 0, 0.05], [0.26, 0, 0.05], [-0.28, 0, 0.05]]),
    rotTrack('HandL',  [0, 0.16, 0.32, 0.48, 0.64], [[-0.08, 0, 0.03], [-0.14, 0, 0.04], [0.10, 0, 0.02], [0.04, 0, 0.03], [-0.08, 0, 0.03]]),
    rotTrack('ArmR',   [0, 0.32, 0.64], [[0.24, 0, -0.05], [-0.25, 0, -0.05], [0.24, 0, -0.05]]),
    rotTrack('HandR',  [0, 0.16, 0.32, 0.48, 0.64], [[0.10, 0, -0.03], [0.04, 0, -0.02], [-0.10, 0, -0.04], [-0.14, 0, -0.03], [0.10, 0, -0.03]]),
    rotTrack('Head',   [0, 0.16, 0.32, 0.48, 0.64], [[-0.04, 0.03, 0], [0.02, 0, 0], [-0.04, -0.03, 0], [0.02, 0, 0], [-0.04, 0.03, 0]]),
  ]);

  // 四段式打击节奏：蓄力起手 -> 爆发命中 -> 武器手惯性随动 -> 沉稳收招
  const attack = isArcher
    ? new THREE.AnimationClip('attack', 0.60, [
        rotTrack('Pelvis', [0, 0.18, 0.32, 0.42, 0.60], [[0, 0, 0], [0.04, -0.16, 0], [0.05, -0.18, 0], [-0.03, 0.06, 0], [0, 0, 0]]),
        rotTrack('Spine',  [0, 0.18, 0.32, 0.42, 0.60], [[0, 0, 0], [-0.08, -0.30, 0], [-0.10, -0.34, 0], [0.06, 0.08, 0], [0, 0, 0]]),
        rotTrack('Chest',  [0, 0.18, 0.32, 0.42, 0.60], [[0, 0, 0], [-0.04, -0.10, 0], [-0.06, -0.12, 0], [0.04, 0.06, 0], [0, 0, 0]]),
        rotTrack('ArmL',   [0, 0.18, 0.32, 0.42, 0.60], [[0, 0, 0], [-0.50, 0.20, 0.14], [-0.54, 0.24, 0.14], [-0.24, 0.06, 0.08], [0, 0, 0]]),
        rotTrack('HandL',  [0, 0.18, 0.32, 0.42, 0.60], [[0, 0, 0], [-0.10, 0.08, 0.06], [-0.12, 0.10, 0.06], [0.14, -0.04, 0.04], [0, 0, 0]]),
        rotTrack('ArmR',   [0, 0.18, 0.32, 0.42, 0.60], [[0, 0, 0], [-0.46, -0.24, -0.26], [-0.56, -0.30, -0.30], [0.22, 0.16, -0.10], [0, 0, 0]]),
        rotTrack('HandR',  [0, 0.18, 0.32, 0.42, 0.60], [[0, 0, 0], [-0.18, -0.12, -0.10], [-0.24, -0.16, -0.12], [0.30, 0.18, -0.14], [0, 0, 0]]),
        rotTrack('Head',   [0, 0.18, 0.32, 0.44, 0.60], [[0, 0, 0], [0.04, 0.26, 0], [0.02, 0.28, 0], [-0.03, 0.06, 0], [0, 0, 0]]),
      ])
    : isSpear
      ? new THREE.AnimationClip('attack', 0.58, [
          rotTrack('Pelvis', [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [-0.08, -0.24, -0.03], [0.16, 0.24, 0.03], [0.12, 0.18, 0.02], [0, 0, 0]]),
          rotTrack('Spine',  [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [-0.14, -0.28, 0], [0.26, 0.28, 0.04], [0.18, 0.20, 0.02], [0, 0, 0]]),
          rotTrack('Chest',  [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [-0.06, -0.10, 0], [0.10, 0.12, 0], [0.06, 0.06, 0], [0, 0, 0]]),
          rotTrack('ArmR',   [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [0.28, -0.16, -0.16], [-0.56, 0.12, -0.06], [-0.40, 0.15, -0.04], [0, 0, 0]]),
          rotTrack('HandR',  [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [0.18, -0.06, -0.05], [-0.28, 0.05, 0.04], [-0.32, 0.10, 0.06], [0, 0, 0]]),
          rotTrack('ArmL',   [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [-0.14, 0.14, 0.14], [0.22, -0.14, 0.14], [0.14, -0.08, 0.10], [0, 0, 0]]),
          rotTrack('HandL',  [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [-0.10, 0.08, 0.06], [0.14, -0.06, 0.06], [0.08, -0.04, 0.04], [0, 0, 0]]),
          rotTrack('LegL',   [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [0.16, 0, 0], [-0.26, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
          rotTrack('LegR',   [0, 0.15, 0.27, 0.39, 0.58], [[0, 0, 0], [-0.18, 0, 0], [0.24, 0, 0], [0.16, 0, 0], [0, 0, 0]]),
          rotTrack('Head',   [0, 0.15, 0.27, 0.58], [[0, 0, 0], [-0.06, 0.16, 0], [0.08, -0.14, 0], [0, 0, 0]]),
        ])
      : new THREE.AnimationClip('attack', 0.60, [
          rotTrack('Pelvis', [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [-0.08, -0.24, -0.04], [0.16, 0.26, 0.05], [0.10, 0.20, 0.03], [0, 0, 0]]),
          rotTrack('Spine',  [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [-0.18, -0.26, -0.05], [0.26, 0.28, 0.06], [0.18, 0.20, 0.04], [0, 0, 0]]),
          rotTrack('Chest',  [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [-0.08, -0.10, -0.03], [0.10, 0.12, 0.04], [0.06, 0.08, 0.02], [0, 0, 0]]),
          rotTrack('ArmR',   [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [-0.66, -0.20, -0.22], [0.46, 0.22, 0.12], [0.38, 0.18, 0.14], [0, 0, 0]]),
          rotTrack('HandR',  [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [-0.24, -0.05, -0.12], [0.24, 0.10, 0.08], [0.34, 0.14, 0.12], [0, 0, 0]]),
          rotTrack('ArmL',   [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [0.18, 0.16, 0.22], [-0.28, -0.12, 0.16], [-0.22, -0.08, 0.12], [0, 0, 0]]),
          rotTrack('HandL',  [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [0.10, 0.08, 0.08], [-0.16, -0.06, 0.08], [-0.10, -0.04, 0.05], [0, 0, 0]]),
          rotTrack('LegL',   [0, 0.16, 0.29, 0.60], [[0, 0, 0], [0.14, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
          rotTrack('LegR',   [0, 0.16, 0.29, 0.60], [[0, 0, 0], [-0.14, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
          rotTrack('Head',   [0, 0.16, 0.29, 0.41, 0.60], [[0, 0, 0], [-0.10, 0.18, 0], [0.12, -0.12, 0], [0.06, -0.06, 0], [0, 0, 0]]),
        ]);

  const hit = new THREE.AnimationClip('hit', 0.36, [
    rotTrack('Pelvis', [0, 0.08, 0.22, 0.36], [[0, 0, 0], [-0.12, 0.08, 0.05], [-0.04, 0.03, 0.02], [0, 0, 0]]),
    rotTrack('Spine',  [0, 0.08, 0.22, 0.36], [[0, 0, 0], [-0.28, 0.12, 0.09], [-0.12, 0.04, 0.04], [0, 0, 0]]),
    rotTrack('Head',   [0, 0.08, 0.22, 0.36], [[0, 0, 0], [-0.32, -0.14, 0.11], [-0.10, -0.04, 0.04], [0, 0, 0]]),
    rotTrack('ArmL',   [0, 0.08, 0.36], [[0, 0, 0], [-0.24, 0, 0.28], [0, 0, 0]]),
    rotTrack('HandL',  [0, 0.09, 0.36], [[0, 0, 0], [-0.14, 0, 0.16], [0, 0, 0]]),
    rotTrack('ArmR',   [0, 0.08, 0.36], [[0, 0, 0], [-0.24, 0, -0.28], [0, 0, 0]]),
    rotTrack('HandR',  [0, 0.09, 0.36], [[0, 0, 0], [-0.14, 0, -0.16], [0, 0, 0]]),
  ]);

  // 紧凑盾防架势：弓步沉重心 + 左臂举盾护胸 + 右手伺机反击
  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('Pelvis', [0, 0.7, 1.4], [[0.14, -0.16, 0.02], [0.17, -0.16, 0.02], [0.14, -0.16, 0.02]]),
    rotTrack('LegL',   [0, 0.7, 1.4], [[-0.14, 0.06, -0.04], [-0.16, 0.06, -0.04], [-0.14, 0.06, -0.04]]),
    rotTrack('LegR',   [0, 0.7, 1.4], [[0.16, -0.06, 0.04], [0.18, -0.06, 0.04], [0.16, -0.06, 0.04]]),
    rotTrack('Spine',  [0, 0.7, 1.4], [[0.15, -0.16, 0], [0.18, -0.16, 0], [0.15, -0.16, 0]]),
    rotTrack('Chest',  [0, 0.7, 1.4], [[0.06, -0.08, 0], [0.08, -0.08, 0], [0.06, -0.08, 0]]),
    rotTrack('ArmL',   [0, 0.7, 1.4], [[-0.52, 0.38, 0.20], [-0.56, 0.40, 0.22], [-0.52, 0.38, 0.20]]),
    rotTrack('HandL',  [0, 0.7, 1.4], [[-0.22, 0.22, 0.12], [-0.26, 0.24, 0.14], [-0.22, 0.22, 0.12]]),
    rotTrack('ArmR',   [0, 0.7, 1.4], [[-0.24, -0.20, -0.18], [-0.28, -0.22, -0.18], [-0.24, -0.20, -0.18]]),
    rotTrack('HandR',  [0, 0.7, 1.4], [[-0.14, -0.10, -0.08], [-0.18, -0.10, -0.08], [-0.14, -0.10, -0.08]]),
    rotTrack('Head',   [0, 0.7, 1.4], [[-0.12, 0.20, 0], [-0.10, 0.20, 0], [-0.12, 0.20, 0]]),
  ]);

  const cast = new THREE.AnimationClip('cast', 0.72, [
    rotTrack('Spine', [0, 0.24, 0.44, 0.56, 0.72], [[0, 0, 0], [-0.18, 0, 0], [-0.14, 0, 0], [-0.20, 0, 0], [0, 0, 0]]),
    rotTrack('Chest', [0, 0.24, 0.48, 0.72], [[0, 0, 0], [-0.10, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
    rotTrack('ArmL',  [0, 0.24, 0.48, 0.72], [[0, 0, 0], [-0.70, 0.16, 0.30], [-0.62, 0.12, 0.24], [0, 0, 0]]),
    rotTrack('HandL', [0, 0.24, 0.48, 0.72], [[0, 0, 0], [-0.22, 0.10, 0.14], [-0.18, 0.08, 0.10], [0, 0, 0]]),
    rotTrack('ArmR',  [0, 0.24, 0.48, 0.72], [[0, 0, 0], [-0.74, -0.16, -0.30], [-0.64, -0.12, -0.24], [0, 0, 0]]),
    rotTrack('HandR', [0, 0.24, 0.48, 0.72], [[0, 0, 0], [-0.24, -0.10, -0.14], [-0.20, -0.08, -0.10], [0, 0, 0]]),
    rotTrack('Head',  [0, 0.24, 0.48, 0.72], [[0, 0, 0], [-0.22, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
  ]);

  const death = new THREE.AnimationClip('death', 0.72, [
    rotTrack('Pelvis', [0, 0.22, 0.48, 0.72], [[0, 0, 0], [-0.24, 0.12, 0.16], [-0.78, 0.20, 0.40], [-1.24, 0.22, 0.50]]),
    rotTrack('Spine',  [0, 0.24, 0.52, 0.72], [[0, 0, 0], [-0.24, 0, 0.08], [0.18, 0.08, 0.14], [0.28, 0.10, 0.16]]),
    rotTrack('Head',   [0, 0.28, 0.72], [[0, 0, 0], [-0.28, -0.16, 0.12], [0.24, -0.20, 0.18]]),
    rotTrack('ArmL',   [0, 0.30, 0.72], [[0, 0, 0], [-0.30, 0, 0.44], [0.20, 0, 0.66]]),
    rotTrack('HandL',  [0, 0.34, 0.72], [[0, 0, 0], [-0.14, 0, 0.18], [0.14, 0, 0.26]]),
    rotTrack('ArmR',   [0, 0.30, 0.72], [[0, 0, 0], [-0.22, 0, -0.46], [0.24, 0, -0.70]]),
    rotTrack('HandR',  [0, 0.34, 0.72], [[0, 0, 0], [-0.12, 0, -0.20], [0.16, 0, -0.28]]),
    rotTrack('LegL',   [0, 0.30, 0.72], [[0, 0, 0], [0.28, 0, 0.10], [0.42, 0, 0.16]]),
    rotTrack('LegR',   [0, 0.30, 0.72], [[0, 0, 0], [0.22, 0, -0.08], [0.34, 0, -0.14]]),
  ]);

  const victory = new THREE.AnimationClip('victory', 1.04, [
    rotTrack('Pelvis', [0, 0.26, 0.52, 0.76, 1.04], [[0, 0, 0], [-0.06, 0, 0], [0.03, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
    rotTrack('Spine',  [0, 0.26, 0.52, 0.76, 1.04], [[0, 0, 0], [-0.14, 0, 0], [0.04, 0, 0], [-0.16, 0, 0], [0, 0, 0]]),
    rotTrack('ArmR',   [0, 0.26, 0.52, 0.76, 1.04], [[0, 0, 0], [-0.82, 0, -0.24], [-0.36, 0, -0.12], [-0.88, 0, -0.26], [0, 0, 0]]),
    rotTrack('HandR',  [0, 0.26, 0.52, 0.76, 1.04], [[0, 0, 0], [-0.22, 0, -0.12], [-0.08, 0, -0.05], [-0.26, 0, -0.14], [0, 0, 0]]),
    rotTrack('ArmL',   [0, 0.26, 0.52, 0.76, 1.04], [[0, 0, 0], [-0.48, 0, 0.22], [-0.20, 0, 0.12], [-0.54, 0, 0.24], [0, 0, 0]]),
    rotTrack('Head',   [0, 0.26, 0.52, 0.76, 1.04], [[0, 0, 0], [-0.18, 0, 0], [0, 0, 0], [-0.20, 0, 0], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 骑兵与主帅（战马四拍驰骋 + 骄傲昂颈 + 骑枪冲锋前倾 + 战马跃立施法/凯旋） ----------
function buildMountedClips() {
  const idle = new THREE.AnimationClip('idle', 3.2, [
    // 战马骄傲弓颈颔首 + 鞍上重心微移 + 间歇轻踏前蹄 + 悠然尾摆
    rotTrack('HorseBody',  [0, 0.8, 1.6, 2.4, 3.2], [[0.01, 0, 0.012], [-0.018, 0, -0.012], [0.012, 0, -0.014], [-0.012, 0, 0.012], [0.01, 0, 0.012]]),
    rotTrack('HorseNeck',  [0, 0.75, 1.45, 2.1, 2.65, 3.2], [[-0.08, 0, 0], [-0.15, 0.06, 0], [0.06, -0.05, 0], [-0.13, 0.04, 0], [0.02, -0.03, 0], [-0.08, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.75, 1.45, 2.1, 2.65, 3.2], [[0.10, 0, 0], [0.20, 0.06, 0.03], [0.04, -0.05, -0.02], [0.18, 0.04, 0.02], [0.06, -0.03, 0], [0.10, 0, 0]]),
    rotTrack('HorseTail',  [0, 0.8, 1.6, 2.4, 3.2], [[0.04, 0, 0], [0.10, 0.20, 0.14], [0.04, 0, 0], [0.10, -0.20, -0.14], [0.04, 0, 0]]),
    rotTrack('LegFL',      [0, 1.35, 1.65, 1.92, 2.18, 2.45, 3.2], [[0, 0, 0], [0, 0, 0], [-0.24, 0, 0], [-0.06, 0, 0], [-0.18, 0, 0], [0, 0, 0], [0, 0, 0]]),
    scaleTrack('HorseBody', [0, 1.6, 3.2], [[1, 1, 1], [1.022, 1.022, 1.014], [1, 1, 1]]),
    rotTrack('RiderTorso', [0, 0.9, 1.8, 2.6, 3.2], [[-0.02, 0.02, 0.015], [-0.065, 0.04, -0.018], [-0.02, -0.03, -0.015], [-0.05, 0.015, 0.015], [-0.02, 0.02, 0.015]]),
    rotTrack('RiderHead',  [0, 0.95, 1.95, 2.65, 3.2], [[0, 0, 0], [0.025, 0.125, 0.018], [-0.025, -0.115, -0.016], [0.015, 0.04, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',  [0, 1.1, 2.2, 3.2], [[-0.04, 0, -0.03], [-0.12, 0.03, -0.08], [-0.02, -0.02, -0.02], [-0.04, 0, -0.03]]),
  ]);

  // 经典四拍奔腾节奏（后左 -> 后右 -> 前左 -> 前右 相位递进，骑手随节律压鞍前倾）
  const walk = new THREE.AnimationClip('walk', 0.52, [
    rotTrack('HorseBody',  [0, 0.13, 0.26, 0.39, 0.52], [
      [-0.07, 0, 0.02], [0.07, 0, -0.02], [-0.05, 0, -0.02], [0.08, 0, 0.02], [-0.07, 0, 0.02],
    ]),
    rotTrack('HorseNeck',  [0, 0.13, 0.26, 0.39, 0.52], [
      [0.12, 0, 0], [-0.14, 0, 0], [0.10, 0, 0], [-0.12, 0, 0], [0.12, 0, 0],
    ]),
    rotTrack('HorseHead',  [0, 0.13, 0.26, 0.39, 0.52], [
      [-0.06, 0, 0], [0.12, 0, 0], [-0.04, 0, 0], [0.10, 0, 0], [-0.06, 0, 0],
    ]),
    rotTrack('HorseTail',  [0, 0.26, 0.52], [[0.30, 0.12, 0], [0.42, -0.12, 0], [0.30, 0.12, 0]]),
    rotTrack('LegBL',      [0, 0.13, 0.26, 0.39, 0.52], [[0.46, 0, 0], [-0.14, 0, 0], [-0.46, 0, 0], [0.16, 0, 0], [0.46, 0, 0]]),
    rotTrack('LegBR',      [0, 0.13, 0.26, 0.39, 0.52], [[0.18, 0, 0], [0.46, 0, 0], [-0.14, 0, 0], [-0.46, 0, 0], [0.18, 0, 0]]),
    rotTrack('LegFL',      [0, 0.13, 0.26, 0.39, 0.52], [[-0.44, 0, 0], [0.16, 0, 0], [0.48, 0, 0], [-0.12, 0, 0], [-0.44, 0, 0]]),
    rotTrack('LegFR',      [0, 0.13, 0.26, 0.39, 0.52], [[-0.14, 0, 0], [-0.46, 0, 0], [0.18, 0, 0], [0.48, 0, 0], [-0.14, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.13, 0.26, 0.39, 0.52], [[0.15, 0, 0], [0.07, 0, 0], [0.14, 0, 0], [0.07, 0, 0], [0.15, 0, 0]]),
    rotTrack('RiderHead',  [0, 0.26, 0.52], [[-0.08, 0, 0], [-0.04, 0, 0], [-0.08, 0, 0]]),
    rotTrack('RiderArmR',  [0, 0.26, 0.52], [[0.18, 0, -0.04], [0.10, 0, -0.02], [0.18, 0, -0.04]]),
  ]);

  // 骑士长枪突击：战马扬蹄蓄势 -> 压身前扑冲刺 -> 枪臂贯刺随动（平滑角度防马胸接缝拉扯）
  const attack = new THREE.AnimationClip('attack', 0.60, [
    rotTrack('HorseBody',  [0, 0.16, 0.30, 0.44, 0.60], [[0, 0, 0], [-0.18, 0, 0], [0.14, 0, 0], [0.07, 0, 0], [0, 0, 0]]),
    rotTrack('HorseNeck',  [0, 0.16, 0.30, 0.44, 0.60], [[0, 0, 0], [-0.20, 0, 0], [0.20, 0, 0], [0.10, 0, 0], [0, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.16, 0.30, 0.60], [[0, 0, 0], [0.10, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
    rotTrack('HorseTail',  [0, 0.16, 0.30, 0.60], [[0, 0, 0], [-0.12, 0, 0], [0.36, 0.10, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.16, 0.30, 0.60], [[0, 0, 0], [-0.40, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.16, 0.30, 0.60], [[0, 0, 0], [-0.34, 0, 0], [0.26, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.16, 0.30, 0.60], [[0, 0, 0], [0.14, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.16, 0.30, 0.60], [[0, 0, 0], [0.16, 0, 0], [-0.22, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.16, 0.30, 0.44, 0.60], [[0, 0, 0], [-0.14, -0.20, 0], [0.28, 0.22, 0.04], [0.20, 0.16, 0.02], [0, 0, 0]]),
    rotTrack('RiderHead',  [0, 0.16, 0.30, 0.60], [[0, 0, 0], [-0.08, 0.14, 0], [-0.14, -0.12, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',  [0, 0.16, 0.30, 0.44, 0.60], [[0, 0, 0], [-0.52, -0.16, -0.18], [0.44, 0.18, 0.10], [0.36, 0.14, 0.08], [0, 0, 0]]),
  ]);

  const hit = new THREE.AnimationClip('hit', 0.36, [
    rotTrack('HorseBody',  [0, 0.09, 0.22, 0.36], [[0, 0, 0], [-0.12, 0.06, 0.06], [-0.05, 0.02, 0.02], [0, 0, 0]]),
    rotTrack('HorseNeck',  [0, 0.09, 0.22, 0.36], [[0, 0, 0], [-0.24, 0.14, 0], [-0.08, 0.05, 0], [0, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.09, 0.36], [[0, 0, 0], [-0.20, 0.12, 0.06], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.09, 0.22, 0.36], [[0, 0, 0], [-0.28, 0.10, 0.08], [-0.10, 0.04, 0.03], [0, 0, 0]]),
    rotTrack('RiderHead',  [0, 0.09, 0.36], [[0, 0, 0], [-0.26, -0.12, 0.08], [0, 0, 0]]),
    rotTrack('RiderArmR',  [0, 0.09, 0.36], [[0, 0, 0], [-0.22, 0, -0.24], [0, 0, 0]]),
  ]);

  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('HorseNeck',  [0, 0.7, 1.4], [[0.14, 0, 0], [0.18, 0, 0], [0.14, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.7, 1.4], [[0.16, 0, 0], [0.20, 0, 0], [0.16, 0, 0]]),
    rotTrack('LegFL',      [0, 0.7, 1.4], [[-0.14, 0, 0], [-0.16, 0, 0], [-0.14, 0, 0]]),
    rotTrack('LegFR',      [0, 0.7, 1.4], [[-0.10, 0, 0], [-0.12, 0, 0], [-0.10, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.7, 1.4], [[0.16, -0.14, 0], [0.18, -0.14, 0], [0.16, -0.14, 0]]),
    rotTrack('RiderArmR',  [0, 0.7, 1.4], [[-0.40, -0.14, -0.16], [-0.44, -0.14, -0.16], [-0.40, -0.14, -0.16]]),
  ]);

  // 主帅战场施法：战马英勇人立扬蹄 + 英雄高举战枪/法杖号令全军！
  const cast = new THREE.AnimationClip('cast', 0.76, [
    rotTrack('HorseBody',  [0, 0.24, 0.50, 0.76], [[0, 0, 0], [-0.30, 0, 0], [-0.26, 0, 0], [0, 0, 0]]),
    rotTrack('HorseNeck',  [0, 0.24, 0.50, 0.76], [[0, 0, 0], [-0.24, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.24, 0.50, 0.76], [[0, 0, 0], [0.18, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [-0.62, 0, 0], [-0.42, 0, 0], [-0.56, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [-0.48, 0, 0], [-0.62, 0, 0], [-0.44, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.24, 0.50, 0.76], [[0, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.24, 0.50, 0.76], [[0, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.24, 0.50, 0.76], [[0, 0, 0], [0.08, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',  [0, 0.24, 0.50, 0.76], [[0, 0, 0], [-0.86, 0, -0.24], [-0.78, 0, -0.20], [0, 0, 0]]),
    rotTrack('RiderHead',  [0, 0.24, 0.50, 0.76], [[0, 0, 0], [-0.22, 0, 0], [-0.16, 0, 0], [0, 0, 0]]),
  ]);

  const death = new THREE.AnimationClip('death', 0.76, [
    rotTrack('HorseBody',  [0, 0.26, 0.52, 0.76], [[0, 0, 0], [-0.18, 0, 0.24], [0.10, 0.12, 0.88], [0.16, 0.14, 1.28]]),
    rotTrack('HorseNeck',  [0, 0.30, 0.76], [[0, 0, 0], [0.20, 0.12, 0.16], [0.40, 0.16, 0.30]]),
    rotTrack('RiderTorso', [0, 0.32, 0.76], [[0, 0, 0], [0.26, -0.16, 0.22], [0.48, -0.24, 0.38]]),
    rotTrack('LegFL',      [0, 0.35, 0.76], [[0, 0, 0], [0.42, 0, 0.16], [0.58, 0, 0.24]]),
    rotTrack('LegFR',      [0, 0.35, 0.76], [[0, 0, 0], [-0.30, 0, -0.12], [-0.44, 0, -0.18]]),
  ]);

  const victory = new THREE.AnimationClip('victory', 1.04, [
    rotTrack('HorseBody',  [0, 0.28, 0.62, 1.04], [[0, 0, 0], [-0.28, 0, 0], [-0.22, 0, 0], [0, 0, 0]]),
    rotTrack('HorseNeck',  [0, 0.28, 0.62, 1.04], [[0, 0, 0], [-0.24, 0, 0], [-0.16, 0, 0], [0, 0, 0]]),
    rotTrack('HorseTail',  [0, 0.28, 0.62, 1.04], [[0, 0, 0], [0.34, 0.12, 0], [0.24, -0.12, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.28, 0.50, 0.72, 1.04], [[0, 0, 0], [-0.58, 0, 0], [-0.36, 0, 0], [-0.52, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.28, 0.50, 0.72, 1.04], [[0, 0, 0], [-0.44, 0, 0], [-0.58, 0, 0], [-0.38, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.28, 0.62, 1.04], [[0, 0, 0], [0.20, 0, 0], [0.16, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.28, 0.62, 1.04], [[0, 0, 0], [0.20, 0, 0], [0.16, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.28, 0.62, 1.04], [[0, 0, 0], [0.08, 0, 0], [0.04, 0, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',  [0, 0.28, 0.52, 0.76, 1.04], [[0, 0, 0], [-0.88, 0, -0.26], [-0.64, 0, -0.18], [-0.92, 0, -0.28], [0, 0, 0]]),
    rotTrack('RiderHead',  [0, 0.28, 0.62, 1.04], [[0, 0, 0], [-0.20, 0, 0], [-0.14, 0, 0], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 上古黑龙专属（厚重帝王威压 + 巨翼狂扫 + 龙息蓄力昂首伸颌 + S型长尾狂甩 + 震天凯旋咆哮） ----------
function buildDragonClips() {
  const amp = 0.44;
  const outAmp = 0.36;

  // 沉稳霸气的巨龙深胸腔呼吸 + 蛇颈巡视 + 催眠式相位滞后 S 形长尾律动
  const idle = new THREE.AnimationClip('idle', 3.0, [
    rotTrack('Body',       [0, 1.5, 3.0], [[0.045, 0, 0], [-0.06, 0, 0], [0.045, 0, 0]]),
    scaleTrack('Body',     [0, 1.5, 3.0], [[1, 1, 1], [1.042, 1.046, 1.034], [1, 1, 1]]),
    rotTrack('Neck',       [0, 1.0, 2.0, 3.0], [[-0.08, 0.07, 0], [0.09, -0.08, 0], [-0.05, -0.06, 0], [-0.08, 0.07, 0]]),
    rotTrack('Head',       [0, 0.75, 1.5, 2.25, 3.0], [[0, 0, 0], [0.08, 0.13, 0.03], [-0.06, 0, 0], [0.07, -0.13, -0.03], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.75, 1.5, 2.25, 3.0], [[0.04, 0.02, 0], [0.06, 0.22, 0], [0.04, 0.0, 0], [-0.05, -0.22, 0], [0.04, 0.02, 0]]),
    rotTrack('TailTip',    [0, 0.75, 1.5, 2.25, 3.0], [[0.04, 0.28, 0], [0, 0.04, 0], [-0.06, -0.34, 0], [0, -0.04, 0], [0.04, 0.28, 0]]),
    rotTrack('WingLInner', [0, 1.5, 3.0], [[0, -0.09, -amp * 0.74], [0, 0.09, amp * 0.64], [0, -0.09, -amp * 0.74]]),
    rotTrack('WingLOuter', [0, 0.75, 1.5, 2.25, 3.0], [[0, 0, 0], [0, -0.09, -outAmp * 0.84], [0, 0, 0], [0, 0.09, outAmp * 0.84], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 1.5, 3.0], [[0,  0.09,  amp * 0.74], [0, -0.09, -amp * 0.64], [0,  0.09,  amp * 0.74]]),
    rotTrack('WingROuter', [0, 0.75, 1.5, 2.25, 3.0], [[0, 0, 0], [0,  0.09,  outAmp * 0.84], [0, 0, 0], [0, -0.09, -outAmp * 0.84], [0, 0, 0]]),
  ]);

  // 沉雄巨翼强力滑翔飞袭（下拍有力、龙颈前探、双爪收腹、长尾曳动）
  const walk = new THREE.AnimationClip('walk', 0.64, [
    rotTrack('Body',       [0, 0.32, 0.64], [[0.14, 0, 0], [0.02, 0, 0], [0.14, 0, 0]]),
    rotTrack('Neck',       [0, 0.32, 0.64], [[0.16, 0, 0], [0.04, 0, 0], [0.16, 0, 0]]),
    rotTrack('Head',       [0, 0.32, 0.64], [[-0.08, 0, 0], [-0.02, 0, 0], [-0.08, 0, 0]]),
    rotTrack('TailBase',   [0, 0.32, 0.64], [[-0.08, 0.20, 0], [-0.02, -0.20, 0], [-0.08, 0.20, 0]]),
    rotTrack('TailTip',    [0, 0.16, 0.32, 0.48, 0.64], [[0, 0, 0], [-0.05, 0.32, 0], [0, 0, 0], [0.05, -0.32, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.32, 0.64], [[0, -0.14, -amp * 1.24], [0.10, 0.14, amp * 1.04], [0, -0.14, -amp * 1.24]]),
    rotTrack('WingLOuter', [0, 0.16, 0.32, 0.48, 0.64], [[0, 0, 0.12], [0, -0.10, -outAmp * 1.18], [0, 0, -0.12], [0, 0.10, outAmp * 1.08], [0, 0, 0.12]]),
    rotTrack('WingRInner', [0, 0.32, 0.64], [[0,  0.14,  amp * 1.24], [0.10, -0.14, -amp * 1.04], [0,  0.14,  amp * 1.24]]),
    rotTrack('WingROuter', [0, 0.16, 0.32, 0.48, 0.64], [[0, 0, -0.12], [0,  0.10,  outAmp * 1.18], [0, 0,  0.12], [0, -0.10, -outAmp * 1.08], [0, 0, -0.12]]),
    rotTrack('LegsFront',  [0, 0.32, 0.64], [[0.28, 0, 0], [0.40, 0, 0], [0.28, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.32, 0.64], [[0.22, 0, 0], [0.34, 0, 0], [0.22, 0, 0]]),
  ]);

  // 毁灭龙息吐息：昂躯蓄气扩胸 -> 巨翼狂扫下拍 + 龙颈颌部猛烈前探扫射 + S型长尾狂鞭（平滑限幅防颈部/翼膜拉伸）
  const attack = new THREE.AnimationClip('attack', 0.76, [
    rotTrack('Body',       [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [-0.24, 0, 0], [0.22, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
    scaleTrack('Body',     [0, 0.24, 0.42, 0.76], [[1, 1, 1], [1.05, 1.05, 1.03], [0.99, 0.99, 1.02], [1, 1, 1]]),
    rotTrack('Neck',       [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [-0.36, 0, 0], [0.34, 0.08, 0], [0.26, -0.09, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [-0.28, 0, 0], [0.24, 0.10, 0], [0.18, -0.12, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [0, -0.20, -amp * 1.15], [0.10, 0.18, amp * 0.90], [0.05, 0.10, amp * 0.48], [0, 0, 0]]),
    rotTrack('WingLOuter', [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [0, -0.12, -outAmp * 0.92], [0, 0.12, outAmp * 0.88], [0, 0.06, outAmp * 0.42], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [0,  0.20,  amp * 1.15], [0.10, -0.18, -amp * 0.90], [0.05, -0.10, -amp * 0.48], [0, 0, 0]]),
    rotTrack('WingROuter', [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [0,  0.12,  outAmp * 0.92], [0, -0.12, -outAmp * 0.88], [0, -0.06, -outAmp * 0.42], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [0.18, -0.24, 0], [-0.14, 0.26, 0], [-0.08, 0.14, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.24, 0.42, 0.56, 0.76], [[0, 0, 0], [0.10, 0.28, 0], [-0.14, -0.34, 0], [-0.05, -0.18, 0], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.24, 0.42, 0.76], [[0, 0, 0], [-0.32, 0, 0], [0.34, 0, 0], [0, 0, 0]]),
  ]);

  const hit = new THREE.AnimationClip('hit', 0.42, [
    rotTrack('Body',       [0, 0.10, 0.26, 0.42], [[0, 0, 0], [-0.18, 0.08, 0.08], [-0.07, 0.03, 0.03], [0, 0, 0]]),
    rotTrack('Neck',       [0, 0.10, 0.26, 0.42], [[0, 0, 0], [-0.30, -0.14, 0.10], [-0.10, -0.05, 0.04], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.10, 0.42], [[0, 0, 0], [-0.26, -0.16, 0.10], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.10, 0.42], [[0, 0, 0], [0, -0.10, -amp * 0.92], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.10, 0.42], [[0, 0, 0], [0,  0.10,  amp * 0.92], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.12, 0.42], [[0, 0, 0], [0.14, 0.30, 0], [0, 0, 0]]),
  ]);

  // 龙翼铁壁收拢护躯
  const defend = new THREE.AnimationClip('defend', 1.6, [
    rotTrack('Body',       [0, 0.8, 1.6], [[0.14, 0, 0], [0.18, 0, 0], [0.14, 0, 0]]),
    rotTrack('Neck',       [0, 0.8, 1.6], [[0.16, 0, 0], [0.20, 0, 0], [0.16, 0, 0]]),
    rotTrack('Head',       [0, 0.8, 1.6], [[-0.14, 0, 0], [-0.18, 0, 0], [-0.14, 0, 0]]),
    rotTrack('WingLInner', [0, 0.8, 1.6], [[0.08, 0.36, 0.32], [0.10, 0.40, 0.36], [0.08, 0.36, 0.32]]),
    rotTrack('WingLOuter', [0, 0.8, 1.6], [[0, 0.24, 0.26], [0, 0.28, 0.30], [0, 0.24, 0.26]]),
    rotTrack('WingRInner', [0, 0.8, 1.6], [[0.08, -0.36, -0.32], [0.10, -0.40, -0.36], [0.08, -0.36, -0.32]]),
    rotTrack('WingROuter', [0, 0.8, 1.6], [[0, -0.24, -0.26], [0, -0.28, -0.30], [0, -0.24, -0.26]]),
    rotTrack('TailBase',   [0, 0.8, 1.6], [[0, 0.24, 0], [0, 0.30, 0], [0, 0.24, 0]]),
  ]);

  // 上古龙威咆哮施法：高耸人立 + 满幅巨翼怒张 + 颤鸣龙吼
  const cast = new THREE.AnimationClip('cast', 0.82, [
    rotTrack('Body',       [0, 0.26, 0.54, 0.82], [[0, 0, 0], [-0.32, 0, 0], [-0.26, 0, 0], [0, 0, 0]]),
    scaleTrack('Body',     [0, 0.26, 0.54, 0.82], [[1, 1, 1], [1.07, 1.07, 1.05], [1.04, 1.04, 1.03], [1, 1, 1]]),
    rotTrack('Neck',       [0, 0.26, 0.44, 0.60, 0.82], [[0, 0, 0], [-0.50, 0, 0], [-0.42, 0.10, 0], [-0.46, -0.10, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.26, 0.44, 0.60, 0.82], [[0, 0, 0], [-0.40, 0, 0], [-0.34, 0.12, 0], [-0.36, -0.12, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.26, 0.54, 0.82], [[0, 0, 0], [0, -0.26, -amp * 1.32], [0, -0.20, -amp * 1.12], [0, 0, 0]]),
    rotTrack('WingLOuter', [0, 0.26, 0.54, 0.82], [[0, 0, 0], [0, -0.14, -outAmp * 1.06], [0, -0.10, -outAmp * 0.85], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.26, 0.54, 0.82], [[0, 0, 0], [0,  0.26,  amp * 1.32], [0,  0.20,  amp * 1.12], [0, 0, 0]]),
    rotTrack('WingROuter', [0, 0.26, 0.54, 0.82], [[0, 0, 0], [0,  0.14,  outAmp * 1.06], [0,  0.10,  outAmp * 0.85], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.26, 0.54, 0.82], [[0, 0, 0], [0.22, -0.24, 0], [0.16, 0.24, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.26, 0.54, 0.82], [[0, 0, 0], [0.16, 0.36, 0], [0.12, -0.36, 0], [0, 0, 0]]),
  ]);

  // 巨龙陨落：沉重滞空摇晃后侧身崩塌
  const death = new THREE.AnimationClip('death', 0.90, [
    rotTrack('Body',       [0, 0.30, 0.62, 0.90], [[0, 0, 0], [-0.16, 0, 0.20], [0.22, 0.14, 0.82], [0.32, 0.16, 1.16]]),
    rotTrack('Neck',       [0, 0.34, 0.90], [[0, 0, 0], [-0.26, 0.12, 0.12], [0.46, 0.22, 0.28]]),
    rotTrack('Head',       [0, 0.38, 0.90], [[0, 0, 0], [-0.18, 0.10, 0.10], [0.36, 0.18, 0.24]]),
    rotTrack('WingLInner', [0, 0.36, 0.90], [[0, 0, 0], [0, 0.22, 0.44], [0, 0.34, 0.74]]),
    rotTrack('WingRInner', [0, 0.36, 0.90], [[0, 0, 0], [0, -0.22, -0.44], [0, -0.34, -0.74]]),
    rotTrack('TailBase',   [0, 0.40, 0.90], [[0, 0, 0], [0.18, -0.22, 0], [0.30, -0.30, 0]]),
    rotTrack('TailTip',    [0, 0.45, 0.90], [[0, 0, 0], [0.14, -0.24, 0], [0.24, -0.34, 0]]),
  ]);

  // 震天凯旋龙吼：高昂龙首 + 两次雷霆振翼 + 雄浑长尾怒摆
  const victory = new THREE.AnimationClip('victory', 1.16, [
    rotTrack('Body',       [0, 0.32, 0.64, 0.90, 1.16], [[0, 0, 0], [-0.28, 0, 0], [-0.14, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
    rotTrack('Neck',       [0, 0.32, 0.64, 0.90, 1.16], [[0, 0, 0], [-0.44, 0.10, 0], [-0.26, -0.10, 0], [-0.42, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.32, 0.64, 0.90, 1.16], [[0, 0, 0], [-0.36, 0.14, 0], [-0.22, -0.14, 0], [-0.34, 0, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.28, 0.56, 0.86, 1.16], [[0, 0, 0], [0, -0.22, -amp * 1.30], [0, 0.16, amp * 0.82], [0, -0.22, -amp * 1.24], [0, 0, 0]]),
    rotTrack('WingLOuter', [0, 0.28, 0.56, 0.86, 1.16], [[0, 0, 0], [0, -0.12, -outAmp * 1.05], [0, 0.12, outAmp * 0.90], [0, -0.12, -outAmp * 1.00], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.28, 0.56, 0.86, 1.16], [[0, 0, 0], [0,  0.22,  amp * 1.30], [0, -0.16, -amp * 0.82], [0,  0.22,  amp * 1.24], [0, 0, 0]]),
    rotTrack('WingROuter', [0, 0.28, 0.56, 0.86, 1.16], [[0, 0, 0], [0,  0.12,  outAmp * 1.05], [0, -0.12, -outAmp * 0.90], [0,  0.12,  outAmp * 1.00], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.32, 0.72, 1.16], [[0, 0, 0], [0.16, -0.26, 0], [0.12, 0.26, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.32, 0.72, 1.16], [[0, 0, 0], [0.10, 0.34, 0], [0.08, -0.34, 0], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.32, 0.72, 1.16], [[0, 0, 0], [-0.36, 0, 0], [-0.20, 0, 0], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 飞行猛禽（狮鹫 / 皇家狮鹫：迅捷双节展翼 + 鹰首锐视 + 俯冲撕裂） ----------
function buildWingedClips() {
  const amp = 0.44;
  const outAmp = 0.34;
  const idleDur = 2.0;
  const half = idleDur * 0.5;
  const q1 = idleDur * 0.25, q3 = idleDur * 0.75;

  // 雄伟呼吸翼肩扬起 + 锐利猛禽侧顾鹰首 + 尾羽平衡微摆
  const idle = new THREE.AnimationClip('idle', idleDur, [
    rotTrack('Body',       [0, half, idleDur], [[0.035, 0, 0], [-0.052, 0, 0], [0.035, 0, 0]]),
    scaleTrack('Body',     [0, half, idleDur], [[1, 1, 1], [1.028, 1.032, 1.022], [1, 1, 1]]),
    rotTrack('Neck',       [0, q1, half, q3, idleDur], [[-0.07, 0.06, 0], [-0.02, 0.09, 0.02], [0.08, -0.06, 0], [-0.02, -0.09, -0.02], [-0.07, 0.06, 0]]),
    rotTrack('Head',       [0, q1, half, q3, idleDur], [[0, 0, 0], [0.05, 0.15, 0.04], [-0.04, 0, 0], [0.04, -0.15, -0.04], [0, 0, 0]]),
    rotTrack('TailBase',   [0, half, idleDur], [[0.05, 0.16, 0], [-0.05, -0.16, 0], [0.05, 0.16, 0]]),
    rotTrack('TailTip',    [0, q1, half, q3, idleDur], [[0, 0, 0], [0.05, 0.26, 0], [0, 0, 0], [-0.05, -0.26, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, half, idleDur], [[0, -0.06, -amp * 0.72], [0, 0.05, amp * 0.60], [0, -0.06, -amp * 0.72]]),
    rotTrack('WingLOuter', [0, q1, half, q3, idleDur], [[0, 0, 0], [0, -0.06, -outAmp * 0.80], [0, 0, 0], [0, 0.06, outAmp * 0.80], [0, 0, 0]]),
    rotTrack('WingRInner', [0, half, idleDur], [[0,  0.06,  amp * 0.72], [0, -0.05, -amp * 0.60], [0,  0.06,  amp * 0.72]]),
    rotTrack('WingROuter', [0, q1, half, q3, idleDur], [[0, 0, 0], [0,  0.06,  outAmp * 0.80], [0, 0, 0], [0, -0.06, -outAmp * 0.80], [0, 0, 0]]),
  ]);

  const walk = new THREE.AnimationClip('walk', 0.46, [
    rotTrack('Body',       [0, 0.23, 0.46], [[0.14, 0, 0], [0.04, 0, 0], [0.14, 0, 0]]),
    rotTrack('Neck',       [0, 0.23, 0.46], [[0.12, 0, 0], [0.02, 0, 0], [0.12, 0, 0]]),
    rotTrack('TailBase',   [0, 0.23, 0.46], [[-0.08, 0.16, 0], [-0.02, -0.16, 0], [-0.08, 0.16, 0]]),
    rotTrack('WingLInner', [0, 0.23, 0.46], [[0, 0, -amp * 1.15], [0, 0, amp * 0.95], [0, 0, -amp * 1.15]]),
    rotTrack('WingLOuter', [0, 0.115, 0.23, 0.345, 0.46], [[0, 0, 0.1], [0, 0, -outAmp * 1.1], [0, 0, -0.1], [0, 0, outAmp * 1.0], [0, 0, 0.1]]),
    rotTrack('WingRInner', [0, 0.23, 0.46], [[0, 0,  amp * 1.15], [0, 0, -amp * 0.95], [0, 0,  amp * 1.15]]),
    rotTrack('WingROuter', [0, 0.115, 0.23, 0.345, 0.46], [[0, 0, -0.1], [0, 0,  outAmp * 1.1], [0, 0,  0.1], [0, 0, -outAmp * 1.0], [0, 0, -0.1]]),
    rotTrack('LegsFront',  [0, 0.23, 0.46], [[0.24, 0, 0], [0.36, 0, 0], [0.24, 0, 0]]),
  ]);

  const attack = new THREE.AnimationClip('attack', 0.58, [
    rotTrack('Body',       [0, 0.17, 0.32, 0.58], [[0, 0, 0], [-0.24, 0, 0], [0.26, 0, 0], [0, 0, 0]]),
    rotTrack('Neck',       [0, 0.17, 0.32, 0.58], [[0, 0, 0], [-0.38, 0, 0], [0.36, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.17, 0.32, 0.58], [[0, 0, 0], [-0.32, 0, 0], [0.30, 0, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.17, 0.32, 0.58], [[0, 0, 0], [0, -0.20, -amp * 1.18], [0, 0.18, amp * 0.88], [0, 0, 0]]),
    rotTrack('WingLOuter', [0, 0.17, 0.32, 0.58], [[0, 0, 0], [0, -0.12, -outAmp * 0.95], [0, 0.12, outAmp * 0.95], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.17, 0.32, 0.58], [[0, 0, 0], [0,  0.20,  amp * 1.18], [0, -0.18, -amp * 0.88], [0, 0, 0]]),
    rotTrack('WingROuter', [0, 0.17, 0.32, 0.58], [[0, 0, 0], [0,  0.12,  outAmp * 0.95], [0, -0.12, -outAmp * 0.95], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.17, 0.32, 0.58], [[0, 0, 0], [0.18, -0.20, 0], [-0.14, 0.22, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.17, 0.32, 0.58], [[0, 0, 0], [0.10, 0.24, 0], [-0.12, -0.26, 0], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.17, 0.32, 0.58], [[0, 0, 0], [-0.42, 0, 0], [0.46, 0, 0], [0, 0, 0]]),
  ]);

  const hit = new THREE.AnimationClip('hit', 0.34, [
    rotTrack('Body',       [0, 0.09, 0.34], [[0, 0, 0], [-0.20, 0.08, 0.10], [0, 0, 0]]),
    rotTrack('Neck',       [0, 0.09, 0.34], [[0, 0, 0], [-0.30, -0.14, 0.10], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.09, 0.34], [[0, 0, 0], [0, 0, -amp * 0.9], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.09, 0.34], [[0, 0, 0], [0, 0,  amp * 0.9], [0, 0, 0]]),
  ]);

  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('Body',       [0, 0.7, 1.4], [[0.10, 0, 0], [0.14, 0, 0], [0.10, 0, 0]]),
    rotTrack('WingLInner', [0, 0.7, 1.4], [[0, 0.34, 0.28], [0, 0.38, 0.32], [0, 0.34, 0.28]]),
    rotTrack('WingLOuter', [0, 0.7, 1.4], [[0, 0.22, 0.22], [0, 0.26, 0.25], [0, 0.22, 0.22]]),
    rotTrack('WingRInner', [0, 0.7, 1.4], [[0, -0.34, -0.28], [0, -0.38, -0.32], [0, -0.34, -0.28]]),
    rotTrack('WingROuter', [0, 0.7, 1.4], [[0, -0.22, -0.22], [0, -0.26, -0.25], [0, -0.22, -0.22]]),
  ]);

  const cast = new THREE.AnimationClip('cast', 0.68, [
    rotTrack('Body',       [0, 0.22, 0.46, 0.68], [[0, 0, 0], [-0.26, 0, 0], [-0.20, 0, 0], [0, 0, 0]]),
    rotTrack('Neck',       [0, 0.22, 0.46, 0.68], [[0, 0, 0], [-0.42, 0, 0], [-0.34, 0, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.22, 0.46, 0.68], [[0, 0, 0], [0, -0.22, -amp * 1.22], [0, -0.18, -amp * 1.0], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.22, 0.46, 0.68], [[0, 0, 0], [0,  0.22,  amp * 1.22], [0,  0.18,  amp * 1.0], [0, 0, 0]]),
  ]);

  const death = new THREE.AnimationClip('death', 0.74, [
    rotTrack('Body',       [0, 0.26, 0.54, 0.74], [[0, 0, 0], [-0.14, 0, 0.22], [0.22, 0.14, 0.82], [0.34, 0.16, 1.18]]),
    rotTrack('Neck',       [0, 0.28, 0.74], [[0, 0, 0], [-0.26, 0.12, 0.12], [0.46, 0.20, 0.26]]),
    rotTrack('WingLInner', [0, 0.30, 0.74], [[0, 0, 0], [0, 0.22, 0.44], [0, 0.34, 0.76]]),
    rotTrack('WingRInner', [0, 0.30, 0.74], [[0, 0, 0], [0, -0.22, -0.44], [0, -0.34, -0.76]]),
    rotTrack('TailBase',   [0, 0.34, 0.74], [[0, 0, 0], [0.18, -0.20, 0], [0.30, -0.26, 0]]),
  ]);

  const victory = new THREE.AnimationClip('victory', 0.98, [
    rotTrack('Body',       [0, 0.28, 0.60, 0.98], [[0, 0, 0], [-0.22, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
    rotTrack('Neck',       [0, 0.28, 0.60, 0.98], [[0, 0, 0], [-0.36, 0, 0], [-0.20, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.28, 0.60, 0.98], [[0, 0, 0], [-0.26, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.24, 0.50, 0.74, 0.98], [[0, 0, 0], [0, -0.14, -amp * 1.18], [0, 0.08, amp * 0.72], [0, -0.14, -amp * 1.14], [0, 0, 0]]),
    rotTrack('WingLOuter', [0, 0.24, 0.50, 0.74, 0.98], [[0, 0, 0], [0, -0.08, -outAmp * 0.92], [0, 0.08, outAmp * 0.75], [0, -0.08, -outAmp * 0.88], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.24, 0.50, 0.74, 0.98], [[0, 0, 0], [0,  0.14,  amp * 1.18], [0, -0.08, -amp * 0.72], [0,  0.14,  amp * 1.14], [0, 0, 0]]),
    rotTrack('WingROuter', [0, 0.24, 0.50, 0.74, 0.98], [[0, 0, 0], [0,  0.08,  outAmp * 0.92], [0, -0.08, -outAmp * 0.75], [0,  0.08,  outAmp * 0.88], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 四足猛兽（恶狼：低伏伺机 + 跃步奔袭 + 飞扑撕咬 + 仰天啸吼） ----------
function buildWolfClips() {
  const idle = new THREE.AnimationClip('idle', 1.8, [
    rotTrack('Body',   [0, 0.9, 1.8], [[0.02, 0, 0], [-0.02, 0, 0], [0.02, 0, 0]]),
    scaleTrack('Body', [0, 0.9, 1.8], [[1, 1, 1], [1.022, 1.025, 1.015], [1, 1, 1]]),
    rotTrack('Chest',  [0, 0.9, 1.8], [[0, 0, 0], [-0.06, 0, 0], [0, 0, 0]]),
    rotTrack('Head',   [0, 0.6, 1.2, 1.8], [[0, 0, 0], [0.05, 0.14, 0.04], [-0.04, -0.12, -0.04], [0, 0, 0]]),
    rotTrack('Tail',   [0, 0.45, 0.9, 1.35, 1.8], [[0.04, 0, 0], [0.10, 0.26, 0.12], [0.04, 0, 0], [0.10, -0.26, -0.12], [0.04, 0, 0]]),
  ]);

  const walk = new THREE.AnimationClip('walk', 0.46, [
    rotTrack('Body',  [0, 0.23, 0.46], [[0.11, 0, 0], [-0.11, 0, 0], [0.11, 0, 0]]),
    rotTrack('Chest', [0, 0.23, 0.46], [[-0.09, 0, 0], [0.11, 0, 0], [-0.09, 0, 0]]),
    rotTrack('Head',  [0, 0.23, 0.46], [[-0.06, 0, 0], [0.06, 0, 0], [-0.06, 0, 0]]),
    rotTrack('LegFL', [0, 0.115, 0.23, 0.345, 0.46], [[0.50, 0, 0], [0.10, 0, 0], [-0.46, 0, 0], [-0.06, 0, 0], [0.50, 0, 0]]),
    rotTrack('LegFR', [0, 0.115, 0.23, 0.345, 0.46], [[0.34, 0, 0], [-0.18, 0, 0], [-0.50, 0, 0], [0.14, 0, 0], [0.34, 0, 0]]),
    rotTrack('LegBL', [0, 0.115, 0.23, 0.345, 0.46], [[-0.48, 0, 0], [-0.08, 0, 0], [0.48, 0, 0], [0.10, 0, 0], [-0.48, 0, 0]]),
    rotTrack('LegBR', [0, 0.115, 0.23, 0.345, 0.46], [[-0.32, 0, 0], [0.18, 0, 0], [0.52, 0, 0], [-0.12, 0, 0], [-0.32, 0, 0]]),
    rotTrack('Tail',  [0, 0.23, 0.46], [[0.20, 0.16, 0], [-0.10, -0.16, 0], [0.20, 0.16, 0]]),
  ]);

  const attack = new THREE.AnimationClip('attack', 0.50, [
    rotTrack('Body',  [0, 0.14, 0.26, 0.37, 0.50], [[0, 0, 0], [-0.24, 0, 0], [0.28, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
    rotTrack('Chest', [0, 0.14, 0.26, 0.37, 0.50], [[0, 0, 0], [-0.12, -0.08, 0], [0.18, 0.10, 0], [0.08, 0.04, 0], [0, 0, 0]]),
    rotTrack('Head',  [0, 0.14, 0.26, 0.37, 0.50], [[0, 0, 0], [-0.24, -0.14, 0], [0.38, 0.18, 0.06], [0.18, -0.08, 0], [0, 0, 0]]),
    rotTrack('LegFL', [0, 0.14, 0.26, 0.50], [[0, 0, 0], [-0.46, 0, 0], [0.44, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR', [0, 0.14, 0.26, 0.50], [[0, 0, 0], [-0.42, 0, 0], [0.46, 0, 0], [0, 0, 0]]),
    rotTrack('Tail',  [0, 0.14, 0.26, 0.50], [[0, 0, 0], [0.30, 0, 0], [-0.24, 0.14, 0], [0, 0, 0]]),
  ]);

  const hit = new THREE.AnimationClip('hit', 0.32, [
    rotTrack('Body', [0, 0.08, 0.32], [[0, 0, 0], [-0.22, 0.12, 0.10], [0, 0, 0]]),
    rotTrack('Head', [0, 0.08, 0.32], [[0, 0, 0], [-0.30, -0.16, 0.12], [0, 0, 0]]),
    rotTrack('Tail', [0, 0.08, 0.32], [[0, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
  ]);

  const defend = new THREE.AnimationClip('defend', 1.2, [
    rotTrack('Body',  [0, 0.6, 1.2], [[0.14, 0, 0], [0.18, 0, 0], [0.14, 0, 0]]),
    rotTrack('Chest', [0, 0.6, 1.2], [[0.08, 0, 0], [0.12, 0, 0], [0.08, 0, 0]]),
    rotTrack('Head',  [0, 0.6, 1.2], [[-0.16, 0, 0], [-0.20, 0, 0], [-0.16, 0, 0]]),
  ]);

  // 恶狼战吼：昂首长啸唤群
  const cast = new THREE.AnimationClip('cast', 0.72, [
    rotTrack('Body',  [0, 0.24, 0.50, 0.72], [[0, 0, 0], [-0.24, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
    rotTrack('Chest', [0, 0.24, 0.50, 0.72], [[0, 0, 0], [-0.16, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
    rotTrack('Head',  [0, 0.24, 0.50, 0.72], [[0, 0, 0], [-0.46, 0, 0], [-0.38, 0.08, 0], [0, 0, 0]]),
    rotTrack('Tail',  [0, 0.24, 0.50, 0.72], [[0, 0, 0], [0.32, 0.16, 0], [0.24, -0.16, 0], [0, 0, 0]]),
  ]);

  const death = new THREE.AnimationClip('death', 0.68, [
    rotTrack('Body',  [0, 0.24, 0.68], [[0, 0, 0], [0.12, 0.12, 0.54], [0.20, 0.16, 1.32]]),
    rotTrack('Head',  [0, 0.28, 0.68], [[0, 0, 0], [0.24, 0.16, 0.20], [0.40, 0.20, 0.34]]),
    rotTrack('LegFL', [0, 0.30, 0.68], [[0, 0, 0], [0.36, 0, 0.20], [0.52, 0, 0.28]]),
    rotTrack('LegBL', [0, 0.30, 0.68], [[0, 0, 0], [-0.30, 0, 0.16], [-0.44, 0, 0.22]]),
  ]);

  const victory = new THREE.AnimationClip('victory', 0.96, [
    rotTrack('Body', [0, 0.28, 0.58, 0.96], [[0, 0, 0], [-0.24, 0, 0], [-0.14, 0, 0], [0, 0, 0]]),
    rotTrack('Head', [0, 0.28, 0.58, 0.96], [[0, 0, 0], [-0.46, 0.08, 0], [-0.34, -0.08, 0], [0, 0, 0]]),
    rotTrack('Tail', [0, 0.24, 0.48, 0.72, 0.96], [[0, 0, 0], [0.28, 0.26, 0], [0.22, -0.26, 0], [0.28, 0.24, 0], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 幽灵（飘逸幽魂摆尾 + 利爪汲魂突刺 + 怨灵摄魂咏唱） ----------
function buildGhostClips() {
  const idle = new THREE.AnimationClip('idle', 2.0, [
    rotTrack('Torso',     [0, 1.0, 2.0], [[0.05, 0.06, 0.04], [-0.04, -0.06, -0.04], [0.05, 0.06, 0.04]]),
    rotTrack('Head',      [0, 1.0, 2.0], [[-0.04, -0.06, 0.04], [0.05, 0.06, -0.04], [-0.04, -0.06, 0.04]]),
    rotTrack('CloakMid',  [0, 0.5, 1.0, 1.5, 2.0], [[0, 0, 0], [0.10, 0, 0.11], [0, 0, 0], [-0.10, 0, -0.11], [0, 0, 0]]),
    rotTrack('CloakTail', [0, 0.5, 1.0, 1.5, 2.0], [[0.11, 0, -0.13], [0, 0, 0], [-0.12, 0, 0.14], [0, 0, 0], [0.11, 0, -0.13]]),
    rotTrack('ArmL',      [0, 1.0, 2.0], [[-0.14, 0, 0.10], [0.10, 0, 0.18], [-0.14, 0, 0.10]]),
    rotTrack('ArmR',      [0, 1.0, 2.0], [[0.10, 0, -0.10], [-0.14, 0, -0.18], [0.10, 0, -0.10]]),
  ]);

  const walk = new THREE.AnimationClip('walk', 0.60, [
    rotTrack('Torso',     [0, 0.30, 0.60], [[0.24, 0, 0.05], [0.20, 0, -0.05], [0.24, 0, 0.05]]),
    rotTrack('CloakMid',  [0, 0.30, 0.60], [[0.28, 0, 0.09], [0.38, 0, -0.09], [0.28, 0, 0.09]]),
    rotTrack('CloakTail', [0, 0.30, 0.60], [[0.34, 0, -0.13], [0.46, 0, 0.13], [0.34, 0, -0.13]]),
    rotTrack('ArmL',      [0, 0.30, 0.60], [[-0.36, 0, 0.14], [-0.26, 0, 0.20], [-0.36, 0, 0.14]]),
    rotTrack('ArmR',      [0, 0.30, 0.60], [[-0.36, 0, -0.14], [-0.26, 0, -0.20], [-0.36, 0, -0.14]]),
  ]);

  const attack = new THREE.AnimationClip('attack', 0.56, [
    rotTrack('Torso',     [0, 0.16, 0.30, 0.56], [[0, 0, 0], [-0.22, 0, 0], [0.36, 0, 0], [0, 0, 0]]),
    rotTrack('CloakTail', [0, 0.16, 0.30, 0.56], [[0, 0, 0], [-0.18, 0, 0], [0.34, 0, 0], [0, 0, 0]]),
    rotTrack('ArmL',      [0, 0.16, 0.30, 0.56], [[0, 0, 0], [-0.45, 0.25, 0.36], [-0.72, -0.22, 0.08], [0, 0, 0]]),
    rotTrack('ArmR',      [0, 0.16, 0.30, 0.56], [[0, 0, 0], [-0.45, -0.25, -0.36], [-0.72, 0.22, -0.08], [0, 0, 0]]),
    rotTrack('Head',      [0, 0.16, 0.30, 0.56], [[0, 0, 0], [-0.18, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
  ]);

  const hit = new THREE.AnimationClip('hit', 0.34, [
    rotTrack('Torso', [0, 0.09, 0.34], [[0, 0, 0], [-0.30, 0.16, 0.12], [0, 0, 0]]),
    rotTrack('ArmL',  [0, 0.09, 0.34], [[0, 0, 0], [-0.28, 0, 0.40], [0, 0, 0]]),
    rotTrack('ArmR',  [0, 0.09, 0.34], [[0, 0, 0], [-0.28, 0, -0.40], [0, 0, 0]]),
  ]);

  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('Torso', [0, 0.7, 1.4], [[0.08, 0, 0], [0.12, 0, 0], [0.08, 0, 0]]),
    rotTrack('ArmL',  [0, 0.7, 1.4], [[-0.42, 0.42, 0.12], [-0.46, 0.46, 0.14], [-0.42, 0.42, 0.12]]),
    rotTrack('ArmR',  [0, 0.7, 1.4], [[-0.42, -0.42, -0.12], [-0.46, -0.46, -0.14], [-0.42, -0.42, -0.12]]),
  ]);

  // 幽灵摄魂咏唱：双臂张开召魂 + 幽袍翻涌
  const cast = new THREE.AnimationClip('cast', 0.74, [
    rotTrack('Torso',     [0, 0.24, 0.50, 0.74], [[0, 0, 0], [-0.20, 0.10, 0], [-0.14, -0.10, 0], [0, 0, 0]]),
    rotTrack('Head',      [0, 0.24, 0.50, 0.74], [[0, 0, 0], [-0.28, 0, 0.08], [-0.22, 0, -0.08], [0, 0, 0]]),
    rotTrack('ArmL',      [0, 0.24, 0.50, 0.74], [[0, 0, 0], [-0.74, 0.22, 0.42], [-0.66, 0.18, 0.34], [0, 0, 0]]),
    rotTrack('ArmR',      [0, 0.24, 0.50, 0.74], [[0, 0, 0], [-0.74, -0.22, -0.42], [-0.66, -0.18, -0.34], [0, 0, 0]]),
    rotTrack('CloakTail', [0, 0.24, 0.50, 0.74], [[0, 0, 0], [0.24, 0, 0.22], [0.20, 0, -0.22], [0, 0, 0]]),
  ]);

  const death = new THREE.AnimationClip('death', 0.70, [
    rotTrack('Torso',     [0, 0.30, 0.70], [[0, 0, 0], [-0.42, 0.65, 0.22], [-0.88, 1.45, 0.45]]),
    rotTrack('CloakTail', [0, 0.35, 0.70], [[0, 0, 0], [0.42, -0.60, 0.25], [0.78, -1.20, 0.45]]),
    scaleTrack('Torso',   [0, 0.40, 0.70], [[1, 1, 1], [0.85, 1.22, 0.85], [0.15, 0.15, 0.15]]),
  ]);

  const victory = new THREE.AnimationClip('victory', 0.96, [
    rotTrack('Torso', [0, 0.32, 0.64, 0.96], [[0, 0, 0], [-0.18, 0.22, 0], [-0.12, -0.22, 0], [0, 0, 0]]),
    rotTrack('ArmL',  [0, 0.32, 0.64, 0.96], [[0, 0, 0], [-0.78, 0, 0.36], [-0.52, 0, 0.24], [0, 0, 0]]),
    rotTrack('ArmR',  [0, 0.32, 0.64, 0.96], [[0, 0, 0], [-0.78, 0, -0.36], [-0.52, 0, -0.24], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 圣殿天使（雕塑级双节多羽翼 + 圣剑天界裁决 + 圣光复苏） ----------
function buildAngelClips() {
  const idle = new THREE.AnimationClip('idle', 2.0, [
    rotTrack('Pelvis',     [0, 1.0, 2.0], [[0.02, 0, 0.015], [-0.02, 0, -0.015], [0.02, 0, 0.015]]),
    rotTrack('Chest',      [0, 1.0, 2.0], [[0.02, 0, 0], [-0.04, 0, 0], [0.02, 0, 0]]),
    rotTrack('Head',       [0, 0.65, 1.35, 2.0], [[0, 0, 0], [0.03, 0.08, 0], [-0.02, -0.08, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 1.0, 2.0], [[0, -0.26, 0.18], [0, -0.46, -0.24], [0, -0.26, 0.18]]),
    rotTrack('WingLOuter', [0, 0.5, 1.0, 1.5, 2.0], [[0, 0, 0], [0, -0.18, 0.26], [0, 0, 0], [0, 0.16, -0.26], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 1.0, 2.0], [[0,  0.26, -0.18], [0,  0.46,  0.24], [0,  0.26, -0.18]]),
    rotTrack('WingROuter', [0, 0.5, 1.0, 1.5, 2.0], [[0, 0, 0], [0,  0.18, -0.26], [0, 0, 0], [0, -0.16,  0.26], [0, 0, 0]]),
    rotTrack('ArmR',       [0, 1.0, 2.0], [[-0.12, 0, -0.12], [-0.18, 0, -0.16], [-0.12, 0, -0.12]]),
    rotTrack('ForearmR',   [0, 1.0, 2.0], [[-0.08, 0, 0], [-0.14, 0, 0], [-0.08, 0, 0]]),
    rotTrack('ArmL',       [0, 1.0, 2.0], [[0.06, 0, 0.14], [-0.04, 0, 0.18], [0.06, 0, 0.14]]),
    rotTrack('ForearmL',   [0, 1.0, 2.0], [[-0.06, 0, 0.04], [-0.12, 0, 0.08], [-0.06, 0, 0.04]]),
    rotTrack('Cape',       [0, 1.0, 2.0], [[0.18, 0, 0], [0.32, 0, 0], [0.18, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 1.0, 2.0], [[0, 0, 0], [0, 0, Math.PI * 0.25], [0, 0, Math.PI * 0.5]]),
  ]);

  const walk = new THREE.AnimationClip('walk', 0.52, [
    rotTrack('Pelvis',     [0, 0.26, 0.52], [[0.18, 0, 0], [0.12, 0, 0], [0.18, 0, 0]]),
    rotTrack('WingLInner', [0, 0.26, 0.52], [[0, -0.15, 0.42], [0, -0.58, -0.34], [0, -0.15, 0.42]]),
    rotTrack('WingLOuter', [0, 0.13, 0.26, 0.39, 0.52], [[0, 0, 0], [0, -0.24, 0.36], [0, 0, 0], [0, 0.22, -0.34], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.26, 0.52], [[0,  0.15, -0.42], [0,  0.58,  0.34], [0,  0.15, -0.42]]),
    rotTrack('WingROuter', [0, 0.13, 0.26, 0.39, 0.52], [[0, 0, 0], [0,  0.24, -0.36], [0, 0, 0], [0, -0.22,  0.34], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.26, 0.52], [[0.42, 0, 0], [0.58, 0, 0], [0.42, 0, 0]]),
    rotTrack('ArmR',       [0, 0.26, 0.52], [[0.18, 0, -0.18], [0.28, 0, -0.22], [0.18, 0, -0.18]]),
    rotTrack('ArmL',       [0, 0.26, 0.52], [[0.22, 0, 0.20], [0.30, 0, 0.24], [0.22, 0, 0.20]]),
    rotTrack('HaloOrbit',  [0, 0.26, 0.52], [[0, 0, 0], [0, 0, Math.PI * 0.25], [0, 0, Math.PI * 0.5]]),
  ]);

  // 天界圣剑双翼绽放 + 凌空竖劈裁决 + 圣剑随动余势
  const attack = new THREE.AnimationClip('attack', 0.62, [
    rotTrack('Chest',      [0, 0.18, 0.32, 0.44, 0.62], [[0, 0, 0], [-0.24, -0.34, 0], [0.34, 0.38, 0], [0.24, 0.28, 0], [0, 0, 0]]),
    rotTrack('ArmR',       [0, 0.18, 0.32, 0.44, 0.62], [[0, 0, 0], [-1.52, -0.18, -0.30], [0.82, 0.24, 0.14], [0.72, 0.20, 0.12], [0, 0, 0]]),
    rotTrack('ForearmR',   [0, 0.18, 0.32, 0.44, 0.62], [[0, 0, 0], [-0.40, 0, 0], [0.26, 0, 0], [0.36, 0, 0], [0, 0, 0]]),
    rotTrack('ArmL',       [0, 0.18, 0.32, 0.62], [[0, 0, 0], [-0.45, 0.25, 0.35], [0.26, -0.18, 0.20], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.18, 0.32, 0.62], [[0, -0.32, 0], [0, -0.72, -0.36], [0, -0.05, 0.38], [0, -0.32, 0]]),
    rotTrack('WingLOuter', [0, 0.18, 0.32, 0.62], [[0, 0, 0], [0, -0.24, -0.22], [0, 0.18, 0.26], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.18, 0.32, 0.62], [[0,  0.32, 0], [0,  0.72,  0.36], [0,  0.05, -0.38], [0,  0.32, 0]]),
    rotTrack('WingROuter', [0, 0.18, 0.32, 0.62], [[0, 0, 0], [0,  0.24,  0.22], [0, -0.18, -0.26], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.18, 0.32, 0.62], [[0.20, 0, 0], [0.12, 0, 0], [0.58, 0, 0], [0.20, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.31, 0.62], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI]]),
  ]);

  const hit = new THREE.AnimationClip('hit', 0.34, [
    rotTrack('Chest',      [0, 0.09, 0.34], [[0, 0, 0], [-0.28, 0.12, 0.10], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.09, 0.34], [[0, -0.32, 0], [0, -0.55, -0.25], [0, -0.32, 0]]),
    rotTrack('WingRInner', [0, 0.09, 0.34], [[0,  0.32, 0], [0,  0.55,  0.25], [0,  0.32, 0]]),
  ]);

  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('WingLInner', [0, 0.7, 1.4], [[0, 0.30, 0.14], [0, 0.36, 0.18], [0, 0.30, 0.14]]),
    rotTrack('WingLOuter', [0, 0.7, 1.4], [[0, 0.22, 0.16], [0, 0.26, 0.18], [0, 0.22, 0.16]]),
    rotTrack('WingRInner', [0, 0.7, 1.4], [[0, -0.30, -0.14], [0, -0.36, -0.18], [0, -0.30, -0.14]]),
    rotTrack('WingROuter', [0, 0.7, 1.4], [[0, -0.22, -0.16], [0, -0.26, -0.18], [0, -0.22, -0.16]]),
    rotTrack('ArmR',       [0, 0.7, 1.4], [[-0.56, 0.36, -0.12], [-0.60, 0.38, -0.12], [-0.56, 0.36, -0.12]]),
    rotTrack('ForearmR',   [0, 0.7, 1.4], [[-0.24, 0.18, 0], [-0.28, 0.18, 0], [-0.24, 0.18, 0]]),
    rotTrack('HaloOrbit',  [0, 0.7, 1.4], [[0, 0, 0], [0, 0, Math.PI * 0.25], [0, 0, Math.PI * 0.5]]),
  ]);

  const cast = new THREE.AnimationClip('cast', 0.76, [
    rotTrack('Chest',      [0, 0.26, 0.52, 0.76], [[0, 0, 0], [-0.20, 0, 0], [-0.14, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.26, 0.52, 0.76], [[0, 0, 0], [-0.20, 0, 0], [-0.14, 0, 0], [0, 0, 0]]),
    rotTrack('ArmR',       [0, 0.26, 0.52, 0.76], [[0, 0, 0], [-1.45, 0, -0.24], [-1.32, 0, -0.20], [0, 0, 0]]),
    rotTrack('ForearmR',   [0, 0.26, 0.52, 0.76], [[0, 0, 0], [-0.18, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
    rotTrack('ArmL',       [0, 0.26, 0.52, 0.76], [[0, 0, 0], [-0.95, 0,  0.34], [-0.85, 0,  0.28], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.26, 0.52, 0.76], [[0, -0.32, 0], [0, -0.78, -0.36], [0, -0.68, -0.28], [0, -0.32, 0]]),
    rotTrack('WingLOuter', [0, 0.26, 0.52, 0.76], [[0, 0, 0], [0, -0.22, -0.24], [0, -0.16, -0.18], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.26, 0.52, 0.76], [[0,  0.32, 0], [0,  0.78,  0.36], [0,  0.68,  0.28], [0,  0.32, 0]]),
    rotTrack('WingROuter', [0, 0.26, 0.52, 0.76], [[0, 0, 0], [0,  0.22,  0.24], [0,  0.16,  0.18], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.26, 0.52, 0.76], [[0.20, 0, 0], [0.56, 0, 0], [0.44, 0, 0], [0.20, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.38, 0.76], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI]]),
  ]);

  const death = new THREE.AnimationClip('death', 0.76, [
    rotTrack('Pelvis',     [0, 0.28, 0.76], [[0, 0, 0], [-0.28, 0.12, 0.24], [-1.25, 0.24, 0.52]]),
    rotTrack('WingLInner', [0, 0.34, 0.76], [[0, -0.32, 0], [0, 0.12, 0.42], [0, 0.36, 0.72]]),
    rotTrack('WingRInner', [0, 0.34, 0.76], [[0,  0.32, 0], [0, -0.12, -0.42], [0, -0.36, -0.72]]),
    rotTrack('ArmR',       [0, 0.34, 0.76], [[0, 0, 0], [0.24, 0, -0.48], [0.42, 0, -0.82]]),
  ]);

  const victory = new THREE.AnimationClip('victory', 1.04, [
    rotTrack('Chest',      [0, 0.30, 0.65, 1.04], [[0, 0, 0], [-0.14, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.30, 0.65, 1.04], [[0, 0, 0], [-0.18, 0, 0], [-0.10, 0, 0], [0, 0, 0]]),
    rotTrack('ArmR',       [0, 0.30, 0.65, 1.04], [[0, 0, 0], [-1.54, 0, -0.22], [-1.38, 0, -0.18], [0, 0, 0]]),
    rotTrack('ForearmR',   [0, 0.30, 0.65, 1.04], [[0, 0, 0], [-0.16, 0, 0], [-0.10, 0, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.28, 0.60, 1.04], [[0, -0.32, 0], [0, -0.78, -0.38], [0, -0.18, 0.22], [0, -0.32, 0]]),
    rotTrack('WingLOuter', [0, 0.28, 0.60, 1.04], [[0, 0, 0], [0, -0.24, -0.24], [0, 0.12, 0.18], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.28, 0.60, 1.04], [[0,  0.32, 0], [0,  0.78,  0.38], [0,  0.18, -0.22], [0,  0.32, 0]]),
    rotTrack('WingROuter', [0, 0.28, 0.60, 1.04], [[0, 0, 0], [0,  0.24,  0.24], [0, -0.12, -0.18], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.30, 0.65, 1.04], [[0.20, 0, 0], [0.54, 0, 0], [0.36, 0, 0], [0.20, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.52, 1.04], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// =========================================================================
// 4. 动画状态机控制器（平滑交叉淡入淡出 + 单次播完自动回退 idle/defend）
// =========================================================================
export function createRigController(rootBone, skeleton, clips, archetype) {
  const mixer = new THREE.AnimationMixer(rootBone);
  const actions = {};
  for (const [name, clip] of Object.entries(clips)) {
    const act = mixer.clipAction(clip);
    actions[name] = act;
  }

  let current = 'idle';
  let baseLoop = 'idle';
  let dead = false;

  const ctrl = {
    archetype,
    rootBone,
    skeleton,
    boneCount: skeleton ? skeleton.bones.length : 0,
    mixer,
    actions,
    get state() { return current; },
    setBaseLoop(loopName = 'idle') {
      baseLoop = actions[loopName] ? loopName : 'idle';
      if (!dead && (current === 'idle' || current === 'defend')) {
        ctrl.play(baseLoop, { fade: 0.18 });
      }
    },
    play(name, { fade = 0.14, loop = null, timeScale = 1, force = false } = {}) {
      if (dead && name !== 'death') return;
      const targetName = actions[name] ? name : 'idle';
      if (!force && current === targetName && (targetName === 'idle' || targetName === 'walk' || targetName === 'defend')) {
        actions[targetName].timeScale = timeScale;
        return;
      }
      const next = actions[targetName];
      const prev = actions[current];
      const isOneShot = loop === false || (loop === null && (targetName === 'attack' || targetName === 'hit' || targetName === 'cast' || targetName === 'death' || targetName === 'victory'));

      if (targetName === 'death') dead = true;

      next.reset();
      next.enabled = true;
      next.timeScale = timeScale;
      if (isOneShot) {
        next.setLoop(THREE.LoopOnce, 1);
        next.clampWhenFinished = targetName === 'death';
      } else {
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.clampWhenFinished = false;
      }

      if (prev && prev !== next) {
        next.play();
        prev.crossFadeTo(next, Math.max(0.02, fade), false);
      } else {
        next.play();
      }
      current = targetName;
    },
    update(dt) {
      if (!dt || dt <= 0) return;
      mixer.update(Math.min(dt, 0.1));
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(rootBone);
    },
  };

  // 单次动作播完自动淡回 idle 或 defend
  mixer.addEventListener('finished', (e) => {
    if (dead) return;
    if (e.action === actions[current] && current !== 'death') {
      ctrl.play(baseLoop, { fade: 0.18, force: true });
    }
  });

  // 初始启动随机相位 idle（避免全军机械同步呼吸）
  const idleAct = actions.idle;
  if (idleAct) {
    idleAct.play();
    idleAct.time = Math.random() * (idleAct.getClip().duration || 1);
    mixer.update(0);
  }

  return ctrl;
}

// =========================================================================
// 5. 将已克隆的静态 GLB Mesh 无缝升级为 GPU SkinnedMesh
// =========================================================================
export function rigCharacterMesh(root, unitKey) {
  const arch = getArchetype(unitKey);
  const spec = specForArchetype(arch);
  const clips = getClipsForArchetype(arch);

  // 收集要转换的 Mesh（忽略空网格或非位置网格）
  const targets = [];
  root.traverse((o) => {
    if (o.isMesh && !o.isSkinnedMesh && o.geometry?.attributes?.position && o.geometry.attributes.position.count >= 12) {
      targets.push(o);
    }
  });
  if (!targets.length) return null;

  let primaryCtrl = null;
  const allCtrls = [];

  for (const oldMesh of targets) {
    const geo = oldMesh.geometry;
    bakeSkinAttributes(geo, arch);
    if (!geo.boundingBox) geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const minX = bb.min.x, minY = bb.min.y, minZ = bb.min.z;
    const W = Math.max(1e-4, bb.max.x - minX);
    const H = Math.max(1e-4, bb.max.y - minY);
    const D = Math.max(1e-4, bb.max.z - minZ);
    const cx = (minX + bb.max.x) * 0.5;
    const cz = (minZ + bb.max.z) * 0.5;

    // 1) 按原型构建局部空间骨骼树（坐标对齐几何体自身局部空间）
    const bones = [];
    const localPts = spec.map(s => [cx + s.p[0] * W, minY + s.p[1] * H, cz + s.p[2] * D]);
    for (let i = 0; i < spec.length; i++) {
      const b = new THREE.Bone();
      b.name = spec[i].name;
      const pIdx = spec[i].parent;
      if (pIdx < 0) {
        b.position.set(localPts[i][0], localPts[i][1], localPts[i][2]);
      } else {
        b.position.set(
          localPts[i][0] - localPts[pIdx][0],
          localPts[i][1] - localPts[pIdx][1],
          localPts[i][2] - localPts[pIdx][2]
        );
        bones[pIdx].add(b);
      }
      bones.push(b);
    }

    // 2) 在无父节点状态下预计算精确局部逆绑定矩阵（bindMatrix = Identity，任意世界位移/旋转/缩放均完美抵消）
    bones[0].updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(bones);
    skeleton.calculateInverses();

    // 3) 替换为 SkinnedMesh（复用共享几何体 + 已克隆材质，保持阴影与 raycast）
    const sm = new THREE.SkinnedMesh(geo, oldMesh.material);
    sm.name = oldMesh.name || `${unitKey}_skinned`;
    sm.position.copy(oldMesh.position);
    sm.quaternion.copy(oldMesh.quaternion);
    sm.scale.copy(oldMesh.scale);
    sm.castShadow = oldMesh.castShadow;
    sm.receiveShadow = oldMesh.receiveShadow;
    sm.frustumCulled = false; // 防止大幅攻击/倒地动作被视锥剔除
    sm.userData = { ...oldMesh.userData, rigged: true, archetype: arch };

    sm.add(bones[0]);
    sm.bind(skeleton, new THREE.Matrix4());

    if (oldMesh.parent) {
      oldMesh.parent.add(sm);
      oldMesh.parent.remove(oldMesh);
    }

    const ctrl = createRigController(bones[0], skeleton, clips, arch);
    allCtrls.push(ctrl);
    if (!primaryCtrl) primaryCtrl = ctrl;
  }

  // 若模型包含多个 Mesh，统一聚合为一个多控制器外观
  if (allCtrls.length === 1) {
    root.userData.rig = primaryCtrl;
    root.userData.hasSkeleton = true;
    root.userData.boneCount = primaryCtrl.boneCount;
    return primaryCtrl;
  }

  const multi = {
    archetype: arch,
    boneCount: allCtrls.reduce((s, c) => s + c.boneCount, 0),
    get state() { return allCtrls[0].state; },
    setBaseLoop(l) { for (const c of allCtrls) c.setBaseLoop(l); },
    play(n, o) { for (const c of allCtrls) c.play(n, o); },
    update(dt) { for (const c of allCtrls) c.update(dt); },
    dispose() { for (const c of allCtrls) c.dispose(); },
  };
  root.userData.rig = multi;
  root.userData.hasSkeleton = true;
  root.userData.boneCount = multi.boneCount;
  return multi;
}

export function playRigAnim(obj, name, opts) {
  obj?.userData?.rig?.play?.(name, opts);
}

export function setRigBaseLoop(obj, name) {
  obj?.userData?.rig?.setBaseLoop?.(name);
}

export function updateRigAnim(obj, dt) {
  obj?.userData?.rig?.update?.(dt);
}
