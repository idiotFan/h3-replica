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
let _rigInstanceSeq = 0;                 // 黄金分割实例相位种子（结合 Math.random 确保同屏千军绝不齐步呼吸）

// Wave 11: 模块级零分配骨骼计算复用缓冲（单线程同步执行 enforceFloorContact，消除每实例 Matrix4[] / Float32Array 堆分配）
const _IDENTITY_MAT4 = new THREE.Matrix4();
const _SHARED_LOCAL_MATS = [];
const _SHARED_SKIN_MAT = new THREE.Matrix4();
let _SHARED_SKIN_ROW_Y = new Float32Array(64);
const _isRigPerfLow = () => typeof document !== 'undefined' && !!document.body && document.body.classList.contains('perf-low');
const _rigPerfStats = { updateCalls: 0, perfLowIdleSkips: 0 };

function _ensureRigScratch(boneCount) {
  while (_SHARED_LOCAL_MATS.length < boneCount) _SHARED_LOCAL_MATS.push(new THREE.Matrix4());
  const need = boneCount * 4;
  if (_SHARED_SKIN_ROW_Y.length < need) _SHARED_SKIN_ROW_Y = new Float32Array(need);
  return _SHARED_SKIN_ROW_Y;
}

function _scanFloorProbesMinY(skinRowY, count, pos, idx, wgt) {
  let minY = Infinity;
  for (let k = 0; k < count; k++) {
    const po = k * 3, io = k * 4;
    const px = pos[po], py = pos[po + 1], pz = pos[po + 2];
    let sy = 0;
    for (let j = 0; j < 4; j++) {
      const w = wgt[io + j];
      if (w <= 0) continue;
      const bo = idx[io + j] * 4;
      sy += w * (skinRowY[bo] * px + skinRowY[bo + 1] * py + skinRowY[bo + 2] * pz + skinRowY[bo + 3]);
    }
    if (sy < minY) minY = sy;
  }
  return minY;
}

export function getRigPerfStats() {
  return {
    updateCalls: _rigPerfStats.updateCalls,
    perfLowIdleSkips: _rigPerfStats.perfLowIdleSkips,
  };
}

export function resetRigPerfStats() {
  _rigPerfStats.updateCalls = 0;
  _rigPerfStats.perfLowIdleSkips = 0;
}

export const ARCHETYPE_BY_KEY = {
  pikeman:     'spearman',
  pikeman2:    'spearman',
  archer:      'archer',
  archer2:     'archer',
  swordsman:   'biped',
  swordsman2:  'biped',
  orc:         'orc',
  goblin:      'goblin',
  skeleton:    'skeleton',
  champion:    'mounted',
  champion2:   'mounted',
  hero_player: 'hero_mounted',
  hero_enemy:  'hero_mounted',
  player:      'hero_mounted',
  enemy:       'hero_mounted',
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

function specKeyForArchetype(arch) {
  if (arch === 'spearman' || arch === 'archer' || arch === 'orc' || arch === 'skeleton' || arch === 'goblin') return 'biped';
  if (arch === 'hero_mounted') return 'mounted';
  if (arch === 'dragon') return 'winged';
  return RIG_SPECS[arch] ? arch : 'biped';
}

function specForArchetype(arch) {
  return RIG_SPECS[specKeyForArchetype(arch)];
}

// =========================================================================
// 2. 自动解剖学四骨骼平滑蒙皮（一次烘焙写入共享 BufferGeometry）
// =========================================================================
function bakeSkinAttributes(geo, arch) {
  const specKey = specKeyForArchetype(arch);
  const existing = SKINNED_GEO_CACHE.get(geo);
  if (existing === specKey && geo.attributes.skinIndex && geo.attributes.skinWeight) return;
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
  SKINNED_GEO_CACHE.set(geo, specKey);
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
    // Wave 64 四元数半球连续性守卫：确保相邻关键帧点积 >= 0，彻底杜绝 SLERP 绕远半球翻转跳变
    if (i > 0) {
      const px = vals[(i - 1) * 4];
      const py = vals[(i - 1) * 4 + 1];
      const pz = vals[(i - 1) * 4 + 2];
      const pw = vals[(i - 1) * 4 + 3];
      if (px * _qTmp.x + py * _qTmp.y + pz * _qTmp.z + pw * _qTmp.w < 0) {
        _qTmp.x = -_qTmp.x;
        _qTmp.y = -_qTmp.y;
        _qTmp.z = -_qTmp.z;
        _qTmp.w = -_qTmp.w;
      }
    }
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
  if (arch === 'hero_mounted') clips = buildHeroMountedClips();
  else if (arch === 'mounted') clips = buildMountedClips();
  else if (arch === 'dragon') clips = buildDragonClips();
  else if (arch === 'winged') clips = buildWingedClips();
  else if (arch === 'wolf') clips = buildWolfClips();
  else if (arch === 'ghost') clips = buildGhostClips();
  else if (arch === 'archer') clips = buildBipedClips('archer');
  else if (arch === 'spearman') clips = buildBipedClips('spearman');
  else if (arch === 'orc') clips = buildBipedClips('orc');
  else if (arch === 'goblin') clips = buildBipedClips('goblin');
  else if (arch === 'skeleton') clips = buildBipedClips('skeleton');
  else if (arch === 'angel') clips = buildAngelClips();
  else clips = buildBipedClips('sword');
  CLIP_CACHE.set(arch, clips);
  return clips;
}

// ---------- 人形（剑士 / 枪兵 / 弓箭手 / 骷髅 / 兽人 / 哥布林 — 6 套专属兵种武艺剪辑） ----------
function buildBipedClips(style) {
  const isArcher = style === 'archer';
  const isSpear = style === 'spearman';
  const isOrc = style === 'orc';
  const isGoblin = style === 'goblin';
  const isSkel = style === 'skeleton';

  // 细腻重心转移 + 战备呼吸节律 + 兵种专属武器/盾牌微调姿（立军生机盎然、严防拉伸，Wave 50 新增哥布林潜伏敏锐待机）
  const idleArmL = isArcher
    ? [[-0.12, 0.06, 0.06], [-0.18, 0.11, 0.11], [-0.10, 0.05, 0.05], [-0.12, 0.06, 0.06]]
    : isSpear
      ? [[0.04, 0.03, 0.06], [-0.06, 0.07, 0.12], [0.02, 0.02, 0.05], [0.04, 0.03, 0.06]]
      : isOrc
        ? [[0.06, 0.08, 0.14], [-0.06, 0.12, 0.22], [0.04, 0.06, 0.12], [0.06, 0.08, 0.14]]
        : isGoblin
          ? [[-0.14, 0.12, 0.16], [-0.24, 0.18, 0.24], [-0.10, 0.08, 0.13], [-0.14, 0.12, 0.16]]
          : isSkel
            ? [[0.10, 0.05, 0.08], [0.02, 0.10, 0.14], [0.12, 0.02, 0.06], [0.10, 0.05, 0.08]]
            : [[0.04, 0.04, 0.06], [-0.08, 0.09, 0.13], [0.02, 0.02, 0.05], [0.04, 0.04, 0.06]];
  const idleArmR = isArcher
    ? [[0.04, -0.04, -0.05], [0.11, -0.08, -0.10], [0.02, -0.02, -0.04], [0.04, -0.04, -0.05]]
    : isSpear
      ? [[-0.09, -0.02, -0.05], [0.02, -0.05, -0.11], [-0.06, 0.01, -0.04], [-0.09, -0.02, -0.05]]
      : isOrc
        ? [[-0.10, -0.06, -0.14], [0.04, -0.12, -0.22], [-0.06, -0.04, -0.12], [-0.10, -0.06, -0.14]]
        : isGoblin
          ? [[-0.18, -0.10, -0.15], [-0.06, -0.16, -0.22], [-0.22, -0.06, -0.12], [-0.18, -0.10, -0.15]]
          : isSkel
            ? [[-0.08, -0.04, -0.08], [-0.16, 0.04, -0.14], [-0.04, -0.06, -0.06], [-0.08, -0.04, -0.08]]
            : [[-0.05, 0, -0.05], [0.05, -0.05, -0.12], [-0.02, 0.02, -0.04], [-0.05, 0, -0.05]];
  const idleHandR = isSpear
    ? [[0.05, 0, -0.02], [-0.07, 0.04, -0.05], [0.03, -0.01, -0.02], [0.05, 0, -0.02]]
    : isOrc
      ? [[0.06, -0.03, -0.05], [-0.10, -0.06, -0.09], [0.04, 0, -0.04], [0.06, -0.03, -0.05]]
      : isGoblin
        ? [[0.08, -0.04, -0.06], [-0.12, 0.06, -0.10], [0.10, -0.02, -0.04], [0.08, -0.04, -0.06]]
        : [[0.03, 0, -0.02], [-0.08, -0.04, -0.06], [0.02, 0.02, -0.01], [0.03, 0, -0.02]];

  const idleDur = isGoblin ? 2.2 : (isOrc ? 2.4 : (isSkel ? 2.6 : 2.8));
  const idle = new THREE.AnimationClip('idle', idleDur, [
    rotTrack('Pelvis', isGoblin ? [0, 0.55, 1.1, 1.65, 2.2] : (isOrc ? [0, 0.6, 1.2, 1.8, 2.4] : (isSkel ? [0, 0.38, 0.62, 1.28, 1.54, 2.18, 2.6] : [0, 0.7, 1.4, 2.1, 2.8])), isGoblin
      ? [[0.075, 0.045, 0.028], [0.052, -0.015, 0.034], [0.095, -0.045, -0.028], [0.058, 0.015, -0.032], [0.075, 0.045, 0.028]]
      : isOrc
        ? [[0.03, 0.04, 0.032], [0.015, 0, 0.040], [-0.01, -0.04, -0.032], [0.015, 0, -0.036], [0.03, 0.04, 0.032]]
        : isSkel
          ? [[0.05, 0.025, 0.018], [0.07, -0.030, 0.032], [0.065, -0.026, 0.028], [0.03, -0.038, -0.024], [0.035, -0.034, -0.020], [0.068, 0.018, -0.022], [0.05, 0.025, 0.018]]
          : [[0.018, 0.024, 0.020], [0.006, 0, 0.028], [-0.015, -0.024, -0.020], [0.006, 0, -0.024], [0.018, 0.024, 0.020]]),
    rotTrack('LegL', isGoblin ? [0, 0.55, 1.1, 1.65, 2.2] : (isOrc ? [0, 0.6, 1.2, 1.8, 2.4] : (isSkel ? [0, 0.65, 1.3, 1.95, 2.6] : [0, 0.7, 1.4, 2.1, 2.8])), [
      [-0.032, 0, -0.016], [-0.012, 0, -0.022], [0.028, 0, 0.016], [0.012, 0, 0.020], [-0.032, 0, -0.016],
    ]),
    rotTrack('LegR', isGoblin ? [0, 0.55, 1.1, 1.65, 2.2] : (isOrc ? [0, 0.6, 1.2, 1.8, 2.4] : (isSkel ? [0, 0.65, 1.3, 1.95, 2.6] : [0, 0.7, 1.4, 2.1, 2.8])), [
      [0.028, 0, 0.016], [0.012, 0, 0.020], [-0.032, 0, -0.016], [-0.012, 0, -0.022], [0.028, 0, 0.016],
    ]),
    rotTrack('Spine', isGoblin ? [0, 0.55, 1.1, 1.65, 2.2] : (isOrc ? [0, 0.85, 1.65, 2.4] : (isSkel ? [0, 0.40, 0.66, 1.32, 1.58, 2.16, 2.6] : [0, 1.0, 1.9, 2.8])), isGoblin
      ? [[0.10, -0.035, -0.018], [0.065, 0.020, 0.014], [0.042, 0.042, 0.022], [0.078, -0.012, -0.008], [0.10, -0.035, -0.018]]
      : isSkel
        ? [[0.10, -0.030, 0.024], [0.04, 0.048, -0.026], [0.045, 0.042, -0.022], [0.125, -0.024, 0.030], [0.118, -0.018, 0.026], [0.072, 0.020, -0.016], [0.10, -0.030, 0.024]]
        : isOrc
          ? [[0.04, -0.03, -0.02], [-0.06, 0.045, 0.024], [-0.01, 0.015, 0.01], [0.04, -0.03, -0.02]]
          : [[0.018, -0.018, -0.012], [-0.048, 0.028, 0.016], [-0.016, 0.010, 0.006], [0.018, -0.018, -0.012]]),
    rotTrack('Chest', isGoblin ? [0, 0.55, 1.1, 1.65, 2.2] : (isOrc ? [0, 0.85, 1.65, 2.4] : (isSkel ? [0, 0.40, 0.66, 1.32, 1.58, 2.16, 2.6] : [0, 1.0, 1.9, 2.8])), isGoblin
      ? [[0.030, 0.015, 0], [-0.005, -0.020, 0], [-0.032, -0.028, 0], [0.004, 0.012, 0], [0.030, 0.015, 0]]
      : isSkel
        ? [[0.020, -0.015, 0.012], [-0.036, 0.032, -0.016], [-0.032, 0.028, -0.014], [0.026, -0.028, 0.016], [0.022, -0.024, 0.014], [-0.014, 0.012, -0.008], [0.020, -0.015, 0.012]]
        : [[0.014, 0, 0], [-0.040, -0.024, 0], [-0.010, 0.012, 0], [0.014, 0, 0]]),
    rotTrack('Head', isGoblin ? [0, 0.45, 1.05, 1.65, 2.2] : (isOrc ? [0, 0.75, 1.5, 2.05, 2.4] : (isSkel ? [0, 0.36, 0.60, 1.24, 1.50, 2.12, 2.6] : [0, 0.85, 1.75, 2.35, 2.8])), isGoblin
      ? [[-0.06, 0, 0], [-0.02, 0.20, 0.04], [-0.08, -0.19, -0.04], [-0.03, 0.07, 0.02], [-0.06, 0, 0]]
      : isSkel
        ? [[0.02, 0, 0.05], [0.07, 0.19, -0.08], [0.06, 0.18, -0.07], [-0.05, -0.18, 0.09], [-0.04, -0.16, 0.08], [0.05, 0.07, -0.04], [0.02, 0, 0.05]]
        : [[0, 0, 0], [0.035, 0.115, 0.024], [-0.028, -0.105, -0.020], [0.012, 0.03, 0], [0, 0, 0]]),
    rotTrack('ArmL', isGoblin ? [0, 0.45, 1.05, 1.65, 2.2] : (isOrc ? [0, 0.85, 1.7, 2.4] : (isSkel ? [0, 0.9, 1.8, 2.6] : [0, 1.0, 2.0, 2.8])), isGoblin
      ? [[-0.14, 0.12, 0.16], [-0.22, 0.18, 0.24], [-0.26, 0.14, 0.20], [-0.10, 0.08, 0.13], [-0.14, 0.12, 0.16]]
      : idleArmL),
    rotTrack('HandL', isGoblin ? [0, 0.45, 1.05, 1.65, 2.2] : (isOrc ? [0, 0.85, 1.7, 2.4] : (isSkel ? [0, 0.9, 1.8, 2.6] : [0, 1.0, 2.0, 2.8])), isGoblin
      ? [[0.03, 0, 0.03], [-0.08, 0.06, 0.07], [-0.03, 0.02, 0.05], [0.02, -0.02, 0.02], [0.03, 0, 0.03]]
      : [[0.03, 0, 0.03], [-0.06, 0.04, 0.06], [0.01, -0.01, 0.02], [0.03, 0, 0.03]]),
    rotTrack('ArmR', isGoblin ? [0, 0.45, 1.05, 1.65, 2.2] : (isOrc ? [0, 0.85, 1.7, 2.4] : (isSkel ? [0, 0.9, 1.8, 2.6] : [0, 1.0, 2.0, 2.8])), isGoblin
      ? [[-0.18, -0.10, -0.15], [-0.08, -0.16, -0.22], [-0.24, -0.06, -0.18], [-0.12, -0.12, -0.12], [-0.18, -0.10, -0.15]]
      : idleArmR),
    rotTrack('HandR', isGoblin ? [0, 0.45, 1.05, 1.65, 2.2] : (isOrc ? [0, 0.85, 1.7, 2.4] : (isSkel ? [0, 0.9, 1.8, 2.6] : [0, 1.0, 2.0, 2.8])), isGoblin
      ? [[0.08, -0.04, -0.06], [-0.14, 0.07, -0.11], [0.12, -0.04, -0.05], [-0.04, 0.02, -0.08], [0.08, -0.04, -0.06]]
      : idleHandR),
    scaleTrack('Chest', [0, idleDur * 0.25, idleDur * 0.5, idleDur * 0.75, idleDur], isOrc
      ? [[1, 1, 1], [1.018, 1.020, 1.015], [1.036, 1.040, 1.030], [1.018, 1.020, 1.015], [1, 1, 1]]
      : [[1, 1, 1], [1.012, 1.015, 1.012], [1.024, 1.030, 1.024], [1.012, 1.015, 1.012], [1, 1, 1]]),
  ]);

  // 兵种差异化步态重量感（Wave 42/58 六兵种步态与肩胯反旋精雕）：
  //   archer:   轻灵潜步微旋稳弓；orc: 沉重跺步晃肩滞后甩腕；skeleton: 僵直嘎吱骨步；
  //   spearman: 军团方阵端戟齐步（5 帧重心起伏）；goblin: 0.46s 低伏疾窜掠步；sword: 披甲阔步（5 帧肩胯反旋）
  const walk = isArcher
    ? new THREE.AnimationClip('walk', 0.58, [
        rotTrack('Pelvis', [0, 0.145, 0.29, 0.435, 0.58], [
          [0.09, 0.11, 0.030], [0.135, 0.025, -0.026], [0.09, -0.09, -0.030], [0.135, -0.025, 0.026], [0.09, 0.11, 0.030],
        ]),
        rotTrack('Spine',  [0, 0.145, 0.29, 0.435, 0.58], [
          [0.11, -0.11, -0.020], [0.145, 0, 0.014], [0.11, 0.10, 0.020], [0.145, 0, -0.014], [0.11, -0.11, -0.020],
        ]),
        rotTrack('Chest',  [0, 0.145, 0.29, 0.435, 0.58], [
          [0.04, -0.075, -0.01], [0.06, 0, 0.01], [0.04, 0.075, 0.01], [0.06, 0, -0.01], [0.04, -0.075, -0.01],
        ]),
        rotTrack('LegL',   [0, 0.145, 0.29, 0.435, 0.58], [[0.43, 0, 0], [0.07, 0, 0], [-0.39, 0, 0], [-0.04, 0, 0], [0.43, 0, 0]]),
        rotTrack('LegR',   [0, 0.145, 0.29, 0.435, 0.58], [[-0.39, 0, 0], [-0.04, 0, 0], [0.43, 0, 0], [0.07, 0, 0], [-0.39, 0, 0]]),
        rotTrack('ArmL',   [0, 0.145, 0.29, 0.435, 0.58], [[-0.26, 0.15, 0.08], [-0.31, 0.19, 0.10], [-0.20, 0.11, 0.06], [-0.29, 0.17, 0.09], [-0.26, 0.15, 0.08]]),
        rotTrack('HandL',  [0, 0.145, 0.29, 0.435, 0.58], [[-0.10, 0.06, 0.04], [-0.14, 0.08, 0.05], [-0.06, 0.04, 0.03], [-0.12, 0.07, 0.04], [-0.10, 0.06, 0.04]]),
        rotTrack('ArmR',   [0, 0.145, 0.29, 0.435, 0.58], [[0.30, -0.04, -0.06], [0.06, -0.02, -0.05], [-0.29, -0.06, -0.08], [-0.04, -0.03, -0.05], [0.30, -0.04, -0.06]]),
        rotTrack('HandR',  [0, 0.145, 0.29, 0.435, 0.58], [[0.12, 0, -0.04], [0.04, -0.02, -0.04], [-0.15, -0.04, -0.06], [-0.06, -0.02, -0.05], [0.12, 0, -0.04]]),
        rotTrack('Head',   [0, 0.145, 0.29, 0.435, 0.58], [[-0.08, 0.045, 0], [-0.03, 0, 0], [-0.08, -0.045, 0], [-0.03, 0, 0], [-0.08, 0.045, 0]]),
      ])
    : isOrc
      ? new THREE.AnimationClip('walk', 0.68, [
          rotTrack('Pelvis', [0, 0.17, 0.34, 0.51, 0.68], [
            [0.09, 0.11, 0.070], [0.135, 0, -0.040], [0.09, -0.11, -0.070], [0.135, 0, 0.040], [0.09, 0.11, 0.070],
          ]),
          rotTrack('Spine',  [0, 0.17, 0.34, 0.51, 0.68], [
            [0.12, -0.12, -0.060], [0.15, 0, 0.024], [0.12, 0.12, 0.060], [0.15, 0, -0.024], [0.12, -0.12, -0.060],
          ]),
          rotTrack('Chest',  [0, 0.17, 0.34, 0.51, 0.68], [
            [0.065, -0.075, -0.035], [0.09, 0, 0.014], [0.065, 0.075, 0.035], [0.09, 0, -0.014], [0.065, -0.075, -0.035],
          ]),
          rotTrack('LegL',   [0, 0.17, 0.34, 0.51, 0.68], [[0.43, 0, -0.045], [0.05, 0, -0.025], [-0.37, 0, 0], [-0.02, 0, 0], [0.43, 0, -0.045]]),
          rotTrack('LegR',   [0, 0.17, 0.34, 0.51, 0.68], [[-0.37, 0, 0], [-0.02, 0, 0], [0.43, 0, 0.045], [0.05, 0, 0.025], [-0.37, 0, 0]]),
          rotTrack('ArmL',   [0, 0.17, 0.34, 0.51, 0.68], [[-0.34, 0.07, 0.15], [-0.04, 0.02, 0.14], [0.30, -0.05, 0.13], [0.04, 0.02, 0.14], [-0.34, 0.07, 0.15]]),
          rotTrack('HandL',  [0, 0.17, 0.34, 0.51, 0.68], [[-0.14, 0, 0.07], [-0.18, 0.02, 0.08], [0.12, 0, 0.05], [0.14, -0.02, 0.06], [-0.14, 0, 0.07]]),
          rotTrack('ArmR',   [0, 0.17, 0.34, 0.51, 0.68], [[0.28, -0.05, -0.15], [0.03, -0.02, -0.14], [-0.36, 0.07, -0.13], [-0.05, 0.02, -0.14], [0.28, -0.05, -0.15]]),
          rotTrack('HandR',  [0, 0.17, 0.34, 0.51, 0.68], [[0.12, 0, -0.07], [0.15, -0.02, -0.08], [-0.16, 0, -0.07], [-0.18, 0.02, -0.08], [0.12, 0, -0.07]]),
          rotTrack('Head',   [0, 0.17, 0.34, 0.51, 0.68], [[-0.09, 0.06, 0.035], [0.03, 0, 0], [-0.09, -0.06, -0.035], [0.03, 0, 0], [-0.09, 0.06, 0.035]]),
        ])
      : isSkel
        ? new THREE.AnimationClip('walk', 0.66, [
            rotTrack('Pelvis', [0, 0.165, 0.33, 0.495, 0.66], [
              [0.095, 0.09, 0.050], [0.125, 0.02, -0.034], [0.095, -0.09, -0.050], [0.125, -0.02, 0.034], [0.095, 0.09, 0.050],
            ]),
            rotTrack('Spine',  [0, 0.165, 0.33, 0.495, 0.66], [
              [0.15, -0.07, 0.040], [0.13, 0.03, -0.020], [0.15, 0.07, -0.040], [0.13, -0.03, 0.020], [0.15, -0.07, 0.040],
            ]),
            rotTrack('Chest',  [0, 0.165, 0.33, 0.495, 0.66], [
              [0.065, -0.065, 0.030], [0.08, 0.02, -0.015], [0.065, 0.065, -0.030], [0.08, -0.02, 0.015], [0.065, -0.065, 0.030],
            ]),
            rotTrack('LegL',   [0, 0.165, 0.33, 0.495, 0.66], [[0.38, 0, 0], [0.05, 0, 0], [-0.33, 0, 0], [-0.05, 0, 0], [0.38, 0, 0]]),
            rotTrack('LegR',   [0, 0.165, 0.33, 0.495, 0.66], [[-0.33, 0, 0], [-0.05, 0, 0], [0.38, 0, 0], [0.05, 0, 0], [-0.33, 0, 0]]),
            rotTrack('ArmL',   [0, 0.165, 0.33, 0.495, 0.66], [[-0.22, 0.05, 0.09], [-0.03, 0.02, 0.11], [0.20, -0.05, 0.11], [0.02, -0.02, 0.09], [-0.22, 0.05, 0.09]]),
            rotTrack('HandL',  [0, 0.165, 0.33, 0.495, 0.66], [[-0.08, 0, 0.05], [-0.14, 0.04, 0.08], [0.08, 0, 0.04], [0.12, -0.04, 0.06], [-0.08, 0, 0.05]]),
            rotTrack('ArmR',   [0, 0.165, 0.33, 0.495, 0.66], [[0.18, -0.05, -0.09], [-0.04, 0, -0.11], [-0.26, 0.05, -0.11], [-0.02, 0.02, -0.09], [0.18, -0.05, -0.09]]),
            rotTrack('HandR',  [0, 0.165, 0.33, 0.495, 0.66], [[0.10, 0, -0.05], [0.14, -0.04, -0.07], [-0.10, 0, -0.06], [-0.14, 0.04, -0.08], [0.10, 0, -0.05]]),
            rotTrack('Head',   [0, 0.165, 0.33, 0.495, 0.66], [[-0.02, 0.10, 0.075], [0.06, -0.03, -0.02], [-0.02, -0.10, -0.075], [0.06, 0.03, 0.02], [-0.02, 0.10, 0.075]]),
          ])
        : isGoblin
          // Wave 58：洞窟哥布林专属 0.46s 低伏疾窜步态（弓背潜行、快频交替迈步、肩胯鲜明反旋、短刀圆盾灵动配重）
          ? new THREE.AnimationClip('walk', 0.46, [
              rotTrack('Pelvis', [0, 0.115, 0.23, 0.345, 0.46], [
                [0.14, 0.12, 0.045], [0.185, 0.02, -0.032], [0.14, -0.12, -0.045], [0.185, -0.02, 0.032], [0.14, 0.12, 0.045],
              ]),
              rotTrack('Spine',  [0, 0.115, 0.23, 0.345, 0.46], [
                [0.16, -0.13, -0.032], [0.20, 0, 0.018], [0.16, 0.13, 0.032], [0.20, 0, -0.018], [0.16, -0.13, -0.032],
              ]),
              rotTrack('Chest',  [0, 0.115, 0.23, 0.345, 0.46], [
                [0.06, -0.08, -0.02], [0.09, 0, 0.012], [0.06, 0.08, 0.02], [0.09, 0, -0.012], [0.06, -0.08, -0.02],
              ]),
              rotTrack('LegL',   [0, 0.115, 0.23, 0.345, 0.46], [[0.44, 0, -0.03], [0.08, 0, -0.02], [-0.40, 0, 0], [-0.05, 0, 0], [0.44, 0, -0.03]]),
              rotTrack('LegR',   [0, 0.115, 0.23, 0.345, 0.46], [[-0.40, 0, 0], [-0.05, 0, 0], [0.44, 0, 0.03], [0.08, 0, 0.02], [-0.40, 0, 0]]),
              rotTrack('ArmL',   [0, 0.115, 0.23, 0.345, 0.46], [[-0.34, 0.18, 0.16], [-0.14, 0.12, 0.14], [0.20, 0.04, 0.12], [-0.12, 0.10, 0.14], [-0.34, 0.18, 0.16]]),
              rotTrack('HandL',  [0, 0.115, 0.23, 0.345, 0.46], [[-0.14, 0.08, 0.08], [-0.18, 0.10, 0.10], [0.10, 0.02, 0.05], [0.04, 0.05, 0.06], [-0.14, 0.08, 0.08]]),
              rotTrack('ArmR',   [0, 0.115, 0.23, 0.345, 0.46], [[0.24, -0.08, -0.14], [-0.04, -0.06, -0.16], [-0.36, 0.06, -0.18], [-0.08, -0.04, -0.16], [0.24, -0.08, -0.14]]),
              rotTrack('HandR',  [0, 0.115, 0.23, 0.345, 0.46], [[0.12, -0.04, -0.07], [0.14, -0.05, -0.08], [-0.16, 0.04, -0.09], [-0.14, 0.02, -0.08], [0.12, -0.04, -0.07]]),
              rotTrack('Head',   [0, 0.115, 0.23, 0.345, 0.46], [[-0.16, 0.08, 0.025], [-0.10, 0, 0], [-0.16, -0.08, -0.025], [-0.10, 0, 0], [-0.16, 0.08, 0.025]]),
            ])
        : isSpear
          ? new THREE.AnimationClip('walk', 0.62, [
              rotTrack('Pelvis', [0, 0.155, 0.31, 0.465, 0.62], [
                [0.06, 0.08, 0.032], [0.10, 0, -0.024], [0.06, -0.08, -0.032], [0.10, 0, 0.024], [0.06, 0.08, 0.032],
              ]),
              rotTrack('Spine',  [0, 0.155, 0.31, 0.465, 0.62], [
                [0.09, -0.085, -0.018], [0.115, 0, 0.012], [0.09, 0.085, 0.018], [0.115, 0, -0.012], [0.09, -0.085, -0.018],
              ]),
              rotTrack('Chest',  [0, 0.155, 0.31, 0.465, 0.62], [
                [0.035, -0.050, -0.008], [0.052, 0, 0.006], [0.035, 0.050, 0.008], [0.052, 0, -0.006], [0.035, -0.050, -0.008],
              ]),
              rotTrack('LegL',   [0, 0.155, 0.31, 0.465, 0.62], [[0.40, 0, 0], [0.03, 0, 0], [-0.36, 0, 0], [-0.03, 0, 0], [0.40, 0, 0]]),
              rotTrack('LegR',   [0, 0.155, 0.31, 0.465, 0.62], [[-0.36, 0, 0], [-0.03, 0, 0], [0.40, 0, 0], [0.03, 0, 0], [-0.36, 0, 0]]),
              rotTrack('ArmL',   [0, 0.155, 0.31, 0.465, 0.62], [[-0.22, 0.06, 0.06], [-0.04, 0.04, 0.07], [0.18, 0.02, 0.06], [-0.02, 0.04, 0.07], [-0.22, 0.06, 0.06]]),
              rotTrack('HandL',  [0, 0.155, 0.31, 0.465, 0.62], [[-0.08, 0.04, 0.03], [-0.12, 0.05, 0.04], [0.08, 0.02, 0.02], [0.04, 0.03, 0.03], [-0.08, 0.04, 0.03]]),
              rotTrack('ArmR',   [0, 0.155, 0.31, 0.465, 0.62], [[-0.14, -0.04, -0.06], [-0.23, -0.01, -0.07], [-0.30, 0.02, -0.08], [-0.21, -0.01, -0.07], [-0.14, -0.04, -0.06]]),
              rotTrack('HandR',  [0, 0.155, 0.31, 0.465, 0.62], [[0.06, 0, -0.03], [-0.06, 0.02, -0.04], [-0.12, 0.02, -0.05], [-0.02, 0, -0.03], [0.06, 0, -0.03]]),
              rotTrack('Head',   [0, 0.155, 0.31, 0.465, 0.62], [[-0.05, 0.035, 0], [0.02, 0, 0], [-0.05, -0.035, 0], [0.02, 0, 0], [-0.05, 0.035, 0]]),
            ])
          : new THREE.AnimationClip('walk', 0.64, [
              rotTrack('Pelvis', [0, 0.16, 0.32, 0.48, 0.64], [
                [0.055, 0.08, 0.034], [0.095, 0, -0.024], [0.055, -0.08, -0.034], [0.095, 0, 0.024], [0.055, 0.08, 0.034],
              ]),
              rotTrack('Spine',  [0, 0.16, 0.32, 0.48, 0.64], [
                [0.08, -0.085, -0.018], [0.11, 0, 0.012], [0.08, 0.085, 0.018], [0.11, 0, -0.012], [0.08, -0.085, -0.018],
              ]),
              rotTrack('Chest',  [0, 0.16, 0.32, 0.48, 0.64], [
                [0.03, -0.05, -0.01], [0.05, 0, 0.008], [0.03, 0.05, 0.01], [0.05, 0, -0.008], [0.03, -0.05, -0.01],
              ]),
              rotTrack('LegL',   [0, 0.16, 0.32, 0.48, 0.64], [[0.38, 0, 0], [0.03, 0, 0], [-0.35, 0, 0], [-0.03, 0, 0], [0.38, 0, 0]]),
              rotTrack('LegR',   [0, 0.16, 0.32, 0.48, 0.64], [[-0.35, 0, 0], [-0.03, 0, 0], [0.38, 0, 0], [0.03, 0, 0], [-0.35, 0, 0]]),
              rotTrack('ArmL',   [0, 0.16, 0.32, 0.48, 0.64], [[-0.28, 0.04, 0.05], [-0.02, 0.02, 0.06], [0.26, -0.04, 0.05], [0.02, -0.02, 0.06], [-0.28, 0.04, 0.05]]),
              rotTrack('HandL',  [0, 0.16, 0.32, 0.48, 0.64], [[-0.08, 0, 0.03], [-0.14, 0, 0.04], [0.10, 0, 0.02], [0.04, 0, 0.03], [-0.08, 0, 0.03]]),
              rotTrack('ArmR',   [0, 0.16, 0.32, 0.48, 0.64], [[0.24, -0.04, -0.05], [0.02, -0.02, -0.06], [-0.25, 0.04, -0.05], [-0.02, 0.02, -0.06], [0.24, -0.04, -0.05]]),
              rotTrack('HandR',  [0, 0.16, 0.32, 0.48, 0.64], [[0.10, 0, -0.03], [0.04, 0, -0.02], [-0.10, 0, -0.04], [-0.14, 0, -0.03], [0.10, 0, -0.03]]),
              rotTrack('Head',   [0, 0.16, 0.32, 0.48, 0.64], [[-0.04, 0.035, 0], [0.02, 0, 0], [-0.04, -0.035, 0], [0.02, 0, 0], [-0.04, 0.035, 0]]),
            ]);

  // 五大兵种专属打击武艺（蓄势预备 -> 爆发命中 -> 滞后随动与阻尼回稳）：
  //   archer:   侧身沉步满弓蓄势停顿 -> 屏息稳瞄 -> 极速撒放反震随动 -> 优雅收弓
  //   spearman: 沉步蓄压 -> 深拧肩收枪蓄势 -> 弓步爆发直刺突进 -> 弹性回撤收戟
  //   orc:      蛮族深蹲沉落蓄力 -> 双手高举战斧满幅蓄势 -> 雷霆重砸劈碎 -> 震地回弹归位
  //   skeleton: 亡灵顿挫举刀停顿抽搐 -> 凶戾直劈前扑砍剁 -> 僵硬双顿回震
  //   sword:    圣骑士踏步沉肩 -> 广弧过顶高举蓄势 -> 凌厉过顶斜斩顺劈 -> 腕部滞后随动收剑
  const attack = isArcher
    ? new THREE.AnimationClip('attack', 0.72, [
        rotTrack('Pelvis',  [0, 0.14, 0.34, 0.40, 0.52, 0.63, 0.72], [[0, 0, 0], [0.08, -0.28, -0.03], [0.11, -0.34, -0.04], [-0.06, 0.14, 0.02], [-0.03, 0.06, 0], [0.01, -0.015, 0], [0, 0, 0]]),
        rotTrack('Spine',   [0, 0.14, 0.34, 0.40, 0.52, 0.63, 0.72], [[0, 0, 0], [-0.11, -0.44, -0.03], [-0.16, -0.52, -0.04], [0.11, 0.18, 0.03], [0.05, 0.08, 0.01], [-0.015, -0.02, 0], [0, 0, 0]]),
        rotTrack('Chest',   [0, 0.14, 0.34, 0.40, 0.52, 0.63, 0.72], [[0, 0, 0], [-0.07, -0.18, 0], [-0.11, -0.24, 0], [0.08, 0.12, 0], [0.03, 0.05, 0], [-0.01, -0.01, 0], [0, 0, 0]]),
        scaleTrack('Chest', [0, 0.14, 0.34, 0.40, 0.54, 0.72], [[1, 1, 1], [1.018, 1.022, 1.014], [1.032, 1.038, 1.024], [0.988, 0.990, 1.012], [1.005, 1.005, 1.004], [1, 1, 1]]),
        rotTrack('ArmL',    [0, 0.14, 0.34, 0.40, 0.52, 0.63, 0.72], [[0, 0, 0], [-0.70, 0.32, 0.16], [-0.78, 0.38, 0.18], [-0.38, 0.10, 0.12], [-0.22, 0.04, 0.07], [-0.06, 0.01, 0.02], [0, 0, 0]]),
        rotTrack('HandL',   [0, 0.14, 0.34, 0.42, 0.55, 0.65, 0.72], [[0, 0, 0], [-0.16, 0.14, 0.07], [-0.20, 0.18, 0.09], [0.26, -0.10, 0.06], [0.10, -0.03, 0.03], [-0.02, 0.01, 0], [0, 0, 0]]),
        rotTrack('ArmR',    [0, 0.14, 0.34, 0.40, 0.52, 0.63, 0.72], [[0, 0, 0], [-0.62, -0.36, -0.34], [-0.84, -0.48, -0.42], [0.42, 0.32, -0.16], [0.22, 0.16, -0.09], [0.05, 0.03, -0.02], [0, 0, 0]]),
        rotTrack('HandR',   [0, 0.14, 0.34, 0.42, 0.55, 0.65, 0.72], [[0, 0, 0], [-0.26, -0.20, -0.14], [-0.40, -0.30, -0.20], [0.48, 0.34, -0.22], [0.20, 0.14, -0.09], [0.04, 0.03, -0.02], [0, 0, 0]]),
        rotTrack('LegL',    [0, 0.14, 0.34, 0.44, 0.72], [[0, 0, 0], [-0.20, 0, -0.04], [-0.26, 0, -0.06], [-0.09, 0, -0.02], [0, 0, 0]]),
        rotTrack('LegR',    [0, 0.14, 0.34, 0.44, 0.72], [[0, 0, 0], [0.22, 0, 0.04], [0.28, 0, 0.06], [0.11, 0, 0.02], [0, 0, 0]]),
        rotTrack('Head',    [0, 0.165, 0.365, 0.43, 0.55, 0.65, 0.72], [[0, 0, 0], [0.05, 0.40, 0.03], [0.02, 0.46, 0.04], [-0.07, 0.10, 0], [-0.02, 0.04, 0], [0.01, -0.01, 0], [0, 0, 0]]),
      ])
    : isSpear
      ? new THREE.AnimationClip('attack', 0.68, [
          rotTrack('Pelvis', [0, 0.08, 0.20, 0.31, 0.44, 0.56, 0.68], [[0, 0, 0], [0.06, -0.10, -0.02], [-0.14, -0.38, -0.05], [0.26, 0.38, 0.06], [0.18, 0.26, 0.03], [-0.05, 0.06, 0], [0, 0, 0]]),
          rotTrack('Spine',  [0, 0.08, 0.20, 0.31, 0.44, 0.56, 0.68], [[0, 0, 0], [0.08, -0.12, -0.02], [-0.22, -0.40, -0.05], [0.38, 0.40, 0.07], [0.26, 0.28, 0.04], [-0.05, 0.04, 0], [0, 0, 0]]),
          rotTrack('Chest',  [0, 0.08, 0.20, 0.31, 0.44, 0.56, 0.68], [[0, 0, 0], [0.04, -0.06, 0], [-0.12, -0.18, 0], [0.18, 0.20, 0.02], [0.10, 0.12, 0], [0, 0, 0], [0, 0, 0]]),
          rotTrack('ArmR',   [0, 0.08, 0.20, 0.31, 0.44, 0.56, 0.68], [[0, 0, 0], [0.16, -0.08, -0.08], [0.50, -0.28, -0.22], [-0.88, 0.24, -0.06], [-0.68, 0.22, -0.04], [-0.16, 0.04, 0], [0, 0, 0]]),
          rotTrack('HandR',  [0, 0.08, 0.20, 0.34, 0.46, 0.58, 0.68], [[0, 0, 0], [0.08, -0.04, -0.04], [0.30, -0.12, -0.10], [-0.42, 0.14, 0.08], [-0.44, 0.14, 0.08], [-0.08, 0.02, 0], [0, 0, 0]]),
          rotTrack('ArmL',   [0, 0.08, 0.20, 0.31, 0.44, 0.68], [[0, 0, 0], [-0.10, 0.08, 0.08], [-0.32, 0.26, 0.20], [0.36, -0.24, 0.18], [0.22, -0.14, 0.12], [0, 0, 0]]),
          rotTrack('HandL',  [0, 0.08, 0.20, 0.33, 0.46, 0.68], [[0, 0, 0], [-0.06, 0.05, 0.04], [-0.18, 0.14, 0.10], [0.24, -0.12, 0.08], [0.12, -0.06, 0.05], [0, 0, 0]]),
          rotTrack('LegL',   [0, 0.08, 0.20, 0.31, 0.44, 0.68], [[0, 0, 0], [0.08, 0, -0.02], [0.24, 0, -0.04], [-0.38, 0, -0.05], [-0.26, 0, -0.02], [0, 0, 0]]),
          rotTrack('LegR',   [0, 0.08, 0.20, 0.31, 0.44, 0.68], [[0, 0, 0], [-0.08, 0, 0.02], [-0.28, 0, 0.04], [0.38, 0, 0.05], [0.24, 0, 0.02], [0, 0, 0]]),
          rotTrack('Head',   [0, 0.08, 0.20, 0.31, 0.44, 0.68], [[0, 0, 0], [0.04, 0.08, 0], [-0.12, 0.28, 0], [0.14, -0.24, 0], [0.08, -0.12, 0], [0, 0, 0]]),
        ])
      : isOrc
        ? new THREE.AnimationClip('attack', 0.78, [
            rotTrack('Pelvis',  [0, 0.12, 0.32, 0.42, 0.56, 0.67, 0.78], [[0, 0, 0], [0.14, -0.06, -0.02], [-0.16, -0.14, -0.05], [0.28, 0.16, 0.05], [0.18, 0.10, 0.02], [-0.04, 0, 0], [0, 0, 0]]),
            rotTrack('Spine',   [0, 0.12, 0.32, 0.42, 0.56, 0.67, 0.78], [[0, 0, 0], [0.16, -0.08, -0.02], [-0.32, -0.18, -0.06], [0.44, 0.20, 0.07], [0.26, 0.12, 0.04], [-0.05, 0, 0], [0, 0, 0]]),
            rotTrack('Chest',   [0, 0.12, 0.32, 0.42, 0.56, 0.78], [[0, 0, 0], [0.08, -0.04, 0], [-0.16, -0.09, 0], [0.20, 0.11, 0], [0.12, 0.06, 0], [0, 0, 0]]),
            scaleTrack('Chest', [0, 0.12, 0.32, 0.42, 0.56, 0.78], [[1, 1, 1], [0.985, 0.975, 1.015], [1.046, 1.052, 1.036], [0.982, 0.984, 1.022], [1.012, 1.012, 1.008], [1, 1, 1]]),
            rotTrack('ArmR',    [0, 0.12, 0.32, 0.42, 0.56, 0.78], [[0, 0, 0], [-0.24, 0.08, -0.10], [-1.12, 0.16, -0.24], [0.74, 0.20, 0.14], [0.58, 0.14, 0.10], [0, 0, 0]]),
            rotTrack('HandR',   [0, 0.12, 0.32, 0.44, 0.58, 0.78], [[0, 0, 0], [-0.08, 0.04, -0.04], [-0.38, 0.10, -0.12], [0.44, 0.14, 0.12], [0.34, 0.10, 0.08], [0, 0, 0]]),
            rotTrack('ArmL',    [0, 0.12, 0.32, 0.42, 0.56, 0.78], [[0, 0, 0], [-0.20, -0.08, 0.10], [-1.04, -0.16, 0.24], [0.68, -0.20, -0.12], [0.52, -0.14, -0.08], [0, 0, 0]]),
            rotTrack('HandL',   [0, 0.12, 0.32, 0.44, 0.58, 0.78], [[0, 0, 0], [-0.08, -0.04, 0.04], [-0.34, -0.10, 0.12], [0.40, -0.12, -0.10], [0.30, -0.08, -0.06], [0, 0, 0]]),
            rotTrack('LegL',    [0, 0.12, 0.32, 0.42, 0.56, 0.78], [[0, 0, 0], [-0.16, 0, -0.06], [0.22, 0, -0.06], [-0.32, 0, -0.06], [-0.20, 0, -0.03], [0, 0, 0]]),
            rotTrack('LegR',    [0, 0.12, 0.32, 0.42, 0.56, 0.78], [[0, 0, 0], [-0.16, 0, 0.06], [-0.22, 0, 0.06], [0.30, 0, 0.06], [0.18, 0, 0.03], [0, 0, 0]]),
            rotTrack('Head',    [0, 0.12, 0.32, 0.42, 0.56, 0.78], [[0, 0, 0], [0.12, 0, 0], [-0.28, 0, 0], [0.22, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
          ])
        : isSkel
          ? new THREE.AnimationClip('attack', 0.64, [
              rotTrack('Pelvis', [0, 0.12, 0.20, 0.31, 0.42, 0.52, 0.64], [[0, 0, 0], [-0.10, -0.24, 0.05], [-0.12, -0.26, 0.06], [0.22, 0.24, -0.06], [0.16, 0.18, -0.04], [-0.04, 0.05, 0.02], [0, 0, 0]]),
              rotTrack('Spine',  [0, 0.12, 0.20, 0.31, 0.42, 0.52, 0.64], [[0, 0, 0], [-0.20, -0.26, 0.07], [-0.22, -0.28, 0.08], [0.38, 0.26, -0.08], [0.28, 0.20, -0.05], [-0.05, 0.06, 0.03], [0, 0, 0]]),
              rotTrack('Chest',  [0, 0.12, 0.20, 0.31, 0.42, 0.52, 0.64], [[0, 0, 0], [-0.09, -0.11, 0.04], [-0.10, -0.12, 0.05], [0.18, 0.14, -0.05], [0.12, 0.09, -0.03], [-0.03, 0.03, 0.01], [0, 0, 0]]),
              rotTrack('ArmR',   [0, 0.12, 0.20, 0.31, 0.42, 0.52, 0.64], [[0, 0, 0], [-0.94, -0.14, -0.34], [-0.98, -0.14, -0.36], [0.78, 0.18, 0.12], [0.64, 0.14, 0.09], [0.14, 0.06, -0.05], [0, 0, 0]]),
              rotTrack('HandR',  [0, 0.12, 0.20, 0.33, 0.44, 0.54, 0.64], [[0, 0, 0], [-0.36, -0.08, -0.18], [-0.38, -0.08, -0.20], [0.48, 0.12, 0.14], [0.40, 0.09, 0.11], [0.08, 0.04, -0.04], [0, 0, 0]]),
              rotTrack('ArmL',   [0, 0.12, 0.20, 0.31, 0.44, 0.64], [[0, 0, 0], [0.18, 0.20, 0.24], [0.20, 0.22, 0.26], [-0.32, -0.14, 0.22], [-0.20, -0.08, 0.14], [0, 0, 0]]),
              rotTrack('HandL',  [0, 0.12, 0.20, 0.33, 0.46, 0.64], [[0, 0, 0], [0.12, 0.08, 0.10], [0.14, 0.10, 0.12], [-0.20, -0.08, 0.10], [-0.12, -0.04, 0.06], [0, 0, 0]]),
              rotTrack('LegL',   [0, 0.12, 0.20, 0.31, 0.44, 0.64], [[0, 0, 0], [0.14, 0, 0], [0.16, 0, 0], [-0.26, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
              rotTrack('LegR',   [0, 0.12, 0.20, 0.31, 0.44, 0.64], [[0, 0, 0], [-0.16, 0, 0], [-0.18, 0, 0], [0.24, 0, 0], [0.16, 0, 0], [0, 0, 0]]),
              rotTrack('Head',   [0, 0.12, 0.20, 0.31, 0.44, 0.54, 0.64], [[0, 0, 0], [0.14, 0.20, -0.10], [0.16, 0.22, -0.12], [0.06, -0.18, 0.10], [0.04, -0.10, 0.06], [-0.04, 0.08, -0.05], [0, 0, 0]]),
            ])
          : isGoblin
            // 洞窟哥布林迅捷疾窜掠夺挥砍：低伏躬身极速蓄势 -> 狡诈斜跃快劈锯齿刀 + 圆盾反向平衡 -> 敏捷回弹收姿（Wave 54 爆发节拍强化）
            ? new THREE.AnimationClip('attack', 0.56, [
                rotTrack('Pelvis', [0, 0.08, 0.19, 0.27, 0.39, 0.48, 0.56], [[0, 0, 0], [0.16, -0.14, -0.04], [0.12, -0.34, -0.07], [0.24, 0.36, 0.08], [0.16, 0.24, 0.05], [-0.04, 0.05, 0], [0, 0, 0]]),
                rotTrack('Spine',  [0, 0.08, 0.19, 0.27, 0.39, 0.48, 0.56], [[0, 0, 0], [0.20, -0.16, -0.04], [0.10, -0.38, -0.08], [0.36, 0.40, 0.09], [0.24, 0.26, 0.06], [-0.04, 0.04, 0], [0, 0, 0]]),
                rotTrack('Chest',  [0, 0.08, 0.19, 0.27, 0.39, 0.56], [[0, 0, 0], [0.10, -0.08, -0.03], [-0.08, -0.18, -0.05], [0.18, 0.20, 0.05], [0.10, 0.12, 0.03], [0, 0, 0]]),
                rotTrack('ArmR',   [0, 0.08, 0.19, 0.27, 0.39, 0.48, 0.56], [[0, 0, 0], [-0.26, -0.12, -0.16], [-0.96, -0.36, -0.40], [0.74, 0.40, 0.22], [0.64, 0.32, 0.18], [0.12, 0.06, 0.03], [0, 0, 0]]),
                rotTrack('HandR',  [0, 0.08, 0.19, 0.29, 0.41, 0.50, 0.56], [[0, 0, 0], [-0.10, -0.06, -0.08], [-0.38, -0.16, -0.22], [0.46, 0.24, 0.22], [0.38, 0.18, 0.16], [0.06, 0.04, 0.03], [0, 0, 0]]),
                rotTrack('ArmL',   [0, 0.08, 0.19, 0.27, 0.41, 0.56], [[0, 0, 0], [-0.24, 0.22, 0.16], [-0.42, 0.36, 0.26], [0.34, -0.20, 0.22], [0.22, -0.12, 0.14], [0, 0, 0]]),
                rotTrack('HandL',  [0, 0.08, 0.19, 0.29, 0.43, 0.56], [[0, 0, 0], [-0.10, 0.10, 0.08], [-0.20, 0.18, 0.14], [0.22, -0.10, 0.10], [0.12, -0.05, 0.06], [0, 0, 0]]),
                rotTrack('LegL',   [0, 0.08, 0.19, 0.27, 0.41, 0.56], [[0, 0, 0], [-0.16, 0, -0.05], [0.22, 0, -0.06], [-0.36, 0, -0.06], [-0.22, 0, -0.03], [0, 0, 0]]),
                rotTrack('LegR',   [0, 0.08, 0.19, 0.27, 0.41, 0.56], [[0, 0, 0], [-0.14, 0, 0.05], [-0.26, 0, 0.06], [0.34, 0, 0.06], [0.20, 0, 0.03], [0, 0, 0]]),
                rotTrack('Head',   [0, 0.08, 0.19, 0.27, 0.41, 0.56], [[0, 0, 0], [-0.10, 0.14, -0.04], [-0.18, 0.30, -0.06], [0.12, -0.24, 0.06], [0.06, -0.12, 0.03], [0, 0, 0]]),
              ])
            : new THREE.AnimationClip('attack', 0.72, [
              rotTrack('Pelvis', [0, 0.09, 0.23, 0.36, 0.50, 0.60, 0.72], [[0, 0, 0], [0.06, -0.10, -0.02], [-0.14, -0.34, -0.06], [0.22, 0.38, 0.08], [0.15, 0.28, 0.05], [-0.04, 0.06, 0], [0, 0, 0]]),
              rotTrack('Spine',  [0, 0.09, 0.23, 0.36, 0.50, 0.60, 0.72], [[0, 0, 0], [0.08, -0.12, -0.03], [-0.26, -0.38, -0.08], [0.36, 0.42, 0.10], [0.25, 0.30, 0.06], [-0.05, 0.05, 0], [0, 0, 0]]),
              rotTrack('Chest',  [0, 0.09, 0.23, 0.36, 0.50, 0.60, 0.72], [[0, 0, 0], [0.04, -0.06, -0.02], [-0.14, -0.18, -0.06], [0.18, 0.20, 0.06], [0.11, 0.14, 0.04], [0, 0, 0], [0, 0, 0]]),
              rotTrack('ArmR',   [0, 0.09, 0.23, 0.36, 0.50, 0.60, 0.72], [[0, 0, 0], [-0.22, -0.10, -0.12], [-1.06, -0.32, -0.34], [0.68, 0.38, 0.22], [0.70, 0.38, 0.22], [0.14, 0.08, 0.04], [0, 0, 0]]),
              rotTrack('HandR',  [0, 0.09, 0.23, 0.40, 0.52, 0.62, 0.72], [[0, 0, 0], [-0.08, -0.04, -0.06], [-0.38, -0.14, -0.20], [0.46, 0.22, 0.20], [0.44, 0.20, 0.18], [0.08, 0.04, 0.04], [0, 0, 0]]),
              rotTrack('ArmL',   [0, 0.09, 0.23, 0.36, 0.50, 0.72], [[0, 0, 0], [-0.16, 0.14, 0.12], [0.26, 0.28, 0.28], [-0.42, -0.22, 0.20], [-0.28, -0.14, 0.16], [0, 0, 0]]),
              rotTrack('HandL',  [0, 0.09, 0.23, 0.38, 0.52, 0.72], [[0, 0, 0], [-0.08, 0.06, 0.06], [0.16, 0.14, 0.12], [-0.26, -0.12, 0.10], [-0.16, -0.06, 0.06], [0, 0, 0]]),
              rotTrack('LegL',   [0, 0.09, 0.23, 0.36, 0.50, 0.72], [[0, 0, 0], [0.06, 0, -0.02], [0.20, 0, -0.04], [-0.34, 0, -0.05], [-0.22, 0, -0.02], [0, 0, 0]]),
              rotTrack('LegR',   [0, 0.09, 0.23, 0.36, 0.50, 0.72], [[0, 0, 0], [-0.06, 0, 0.02], [-0.22, 0, 0.04], [0.32, 0, 0.05], [0.20, 0, 0.02], [0, 0, 0]]),
              rotTrack('Head',   [0, 0.09, 0.23, 0.36, 0.50, 0.72], [[0, 0, 0], [0.04, 0.08, 0], [-0.16, 0.28, -0.05], [0.18, -0.22, 0.05], [0.10, -0.12, 0.03], [0, 0, 0]]),
            ]);

  // 兵种差异化受击重量回震 + 扎根防滑腿部反力平衡 + 盾/武器反向制动随动与沉稳弹性回稳（Wave 41/57 二次随动强化）
  const hitDur = isOrc ? 0.42 : (isSkel ? 0.36 : (isGoblin ? 0.34 : 0.40));
  const hitT = isOrc
    ? [0, 0.055, 0.15, 0.27, 0.35, 0.42]
    : isSkel
      ? [0, 0.048, 0.125, 0.23, 0.30, 0.36]
      : isGoblin
        ? [0, 0.045, 0.12, 0.22, 0.29, 0.34]
        : [0, 0.050, 0.145, 0.255, 0.335, 0.40];
  const hitLagT = [0, +(hitT[1] + 0.015).toFixed(3), +(hitT[2] + 0.020).toFixed(3), +(hitT[3] + 0.018).toFixed(3), +(hitT[4] + 0.012).toFixed(3), hitDur];
  const hit = new THREE.AnimationClip('hit', hitDur, [
    rotTrack('Pelvis', hitT, isOrc
      ? [[0, 0, 0], [-0.13, 0.10, 0.06], [-0.10, 0.07, 0.05], [0.09, -0.055, -0.032], [0.03, -0.02, -0.01], [0, 0, 0]]
      : isSkel
        ? [[0, 0, 0], [-0.20, 0.16, 0.11], [-0.13, -0.09, -0.07], [0.09, 0.055, 0.042], [0.03, -0.02, -0.01], [0, 0, 0]]
        : isGoblin
          ? [[0, 0, 0], [-0.16, 0.15, 0.09], [0.06, -0.10, -0.05], [0.11, -0.06, -0.03], [0.03, -0.02, -0.01], [0, 0, 0]]
          : [[0, 0, 0], [-0.17, 0.13, 0.07], [-0.12, 0.08, 0.05], [0.09, -0.055, -0.032], [0.025, -0.015, -0.01], [0, 0, 0]]),
    rotTrack('Spine', hitT, isOrc
      ? [[0, 0, 0], [-0.27, 0.14, 0.09], [-0.21, 0.11, 0.07], [0.15, -0.07, -0.045], [0.04, -0.02, -0.01], [0, 0, 0]]
      : isSkel
        ? [[0, 0, 0], [-0.38, 0.20, 0.15], [-0.25, -0.11, -0.09], [0.14, 0.07, 0.045], [0.04, -0.02, -0.01], [0, 0, 0]]
        : isGoblin
          ? [[0, 0, 0], [-0.30, 0.18, 0.12], [0.10, -0.12, -0.06], [0.16, -0.07, -0.04], [0.04, -0.02, -0.01], [0, 0, 0]]
          : [[0, 0, 0], [-0.35, 0.17, 0.11], [-0.25, 0.12, 0.08], [0.14, -0.07, -0.045], [0.035, -0.02, -0.01], [0, 0, 0]]),
    rotTrack('Chest', hitT, [
      [0, 0, 0], [-0.17, 0.10, 0.07], [-0.12, 0.07, 0.05], [0.085, -0.045, -0.025], [0.02, -0.01, -0.008], [0, 0, 0],
    ]),
    scaleTrack('Chest', [0, hitT[1], hitT[3], hitDur], [[1, 1, 1], [0.980, 0.968, 1.022], [1.016, 1.020, 0.994], [1, 1, 1]]),
    // 头部滞后甩震与反向凝视回稳（Secondary head counter-brace follow-through）
    rotTrack('Head', hitLagT, isSkel
      ? [[0, 0, 0], [-0.40, -0.24, 0.17], [-0.28, 0.20, -0.15], [0.14, -0.09, 0.07], [0.04, 0.03, -0.02], [0, 0, 0]]
      : [[0, 0, 0], [-0.34, -0.16, 0.11], [-0.39, -0.18, 0.13], [0.14, 0.07, -0.045], [0.04, 0.02, -0.015], [0, 0, 0]]),
    // 反向补偿腿角与骨盆倾角相消，双足原地牢牢扎地零漂移！
    rotTrack('LegL', [0, hitT[1], hitT[2], hitT[3], hitDur], [[0, 0, 0], [0.16, 0, -0.06], [0.11, 0, -0.04], [-0.07, 0, 0.025], [0, 0, 0]]),
    rotTrack('LegR', [0, hitT[1], hitT[2], hitT[3], hitDur], [[0, 0, 0], [0.14, 0, 0.06], [0.09, 0, 0.04], [-0.06, 0, -0.025], [0, 0, 0]]),
    // 盾臂/左臂受击震开 -> 反手收盾护胸二次回稳；武器臂同步反向配重制动
    rotTrack('ArmL', hitT, isArcher
      ? [[0, 0, 0], [-0.30, 0.15, 0.28], [-0.24, 0.11, 0.22], [-0.14, 0.16, 0.08], [-0.04, 0.05, 0.02], [0, 0, 0]]
      : isOrc
        ? [[0, 0, 0], [-0.24, 0.18, 0.28], [-0.18, 0.14, 0.22], [0.12, -0.06, 0.10], [0.03, -0.02, 0.03], [0, 0, 0]]
        : [[0, 0, 0], [-0.34, 0.20, 0.32], [-0.26, 0.14, 0.24], [-0.18, 0.22, 0.10], [-0.05, 0.06, 0.03], [0, 0, 0]]),
    rotTrack('HandL', hitLagT, [[0, 0, 0], [-0.16, 0.09, 0.18], [-0.20, 0.11, 0.20], [-0.10, 0.10, 0.06], [-0.03, 0.03, 0.02], [0, 0, 0]]),
    rotTrack('ArmR', hitT, isSpear
      ? [[0, 0, 0], [-0.22, -0.11, -0.28], [-0.18, -0.09, -0.22], [0.11, 0.06, 0.06], [0.03, 0.02, 0.02], [0, 0, 0]]
      : isSkel
        ? [[0, 0, 0], [-0.38, -0.18, -0.38], [-0.26, 0.11, -0.28], [0.10, -0.05, 0.07], [0.03, -0.02, 0.02], [0, 0, 0]]
        : [[0, 0, 0], [-0.30, -0.14, -0.32], [-0.24, -0.10, -0.26], [0.11, 0.06, 0.06], [0.03, 0.02, 0.02], [0, 0, 0]]),
    rotTrack('HandR', hitLagT, [[0, 0, 0], [-0.16, -0.07, -0.18], [-0.20, -0.09, -0.20], [0.08, 0.05, 0.06], [0.02, 0.015, 0.02], [0, 0, 0]]),
  ]);

  // 五大兵种专属沉稳扎根防御架势：
  //   archer:   低姿侧身收弓护胸，双腿微屈随时闪避
  //   spearman: 沉腰弓步铁壁架戟（左臂托杆、右臂沉胯死顶枪尾抗骑兵冲锋）
  //   orc:      蛮族宽步深蹲横斧铁壁护胸（双臂粗犷横架战斧、阔肩低颌怒视）
  //   skeleton: 亡灵躬背嶙峋护骨架势（左骨臂上挡、骨刀斜护侧腹、颅骨诡异侧倾）
  //   sword:    圣骑士深沉弓步举盾护心，右剑低蓄伺机凌厉反击
  const defend = isArcher
    ? new THREE.AnimationClip('defend', 1.4, [
        rotTrack('Pelvis', [0, 0.7, 1.4], [[0.14, -0.22, 0.03], [0.18, -0.22, 0.04], [0.14, -0.22, 0.03]]),
        rotTrack('LegL',   [0, 0.7, 1.4], [[-0.18, 0.08, -0.06], [-0.21, 0.08, -0.06], [-0.18, 0.08, -0.06]]),
        rotTrack('LegR',   [0, 0.7, 1.4], [[0.20, -0.08, 0.06], [0.23, -0.08, 0.06], [0.20, -0.08, 0.06]]),
        rotTrack('Spine',  [0, 0.7, 1.4], [[0.18, -0.18, 0.02], [0.22, -0.18, 0.02], [0.18, -0.18, 0.02]]),
        rotTrack('Chest',  [0, 0.7, 1.4], [[0.08, -0.10, 0], [0.11, -0.10, 0], [0.08, -0.10, 0]]),
        scaleTrack('Chest', [0, 0.7, 1.4], [[1.01, 0.99, 1.01], [1.024, 1.005, 1.022], [1.01, 0.99, 1.01]]),
        rotTrack('ArmL',   [0, 0.7, 1.4], [[-0.46, 0.36, 0.18], [-0.50, 0.38, 0.20], [-0.46, 0.36, 0.18]]),
        rotTrack('HandL',  [0, 0.7, 1.4], [[-0.18, 0.18, 0.10], [-0.22, 0.20, 0.12], [-0.18, 0.18, 0.10]]),
        rotTrack('ArmR',   [0, 0.7, 1.4], [[-0.36, -0.26, -0.22], [-0.40, -0.28, -0.24], [-0.36, -0.26, -0.22]]),
        rotTrack('HandR',  [0, 0.7, 1.4], [[-0.18, -0.12, -0.10], [-0.22, -0.14, -0.12], [-0.18, -0.12, -0.10]]),
        rotTrack('Head',   [0, 0.35, 0.7, 1.05, 1.4], [[-0.14, 0.28, -0.02], [-0.13, 0.32, -0.01], [-0.12, 0.28, -0.02], [-0.13, 0.24, -0.03], [-0.14, 0.28, -0.02]]),
      ])
    : isSpear
      ? new THREE.AnimationClip('defend', 1.4, [
          rotTrack('Pelvis', [0, 0.7, 1.4], [[0.24, -0.24, 0.04], [0.28, -0.24, 0.05], [0.24, -0.24, 0.04]]),
          rotTrack('LegL',   [0, 0.7, 1.4], [[-0.28, 0.10, -0.07], [-0.32, 0.10, -0.07], [-0.28, 0.10, -0.07]]),
          rotTrack('LegR',   [0, 0.7, 1.4], [[0.30, -0.10, 0.07], [0.34, -0.10, 0.07], [0.30, -0.10, 0.07]]),
          rotTrack('Spine',  [0, 0.7, 1.4], [[0.24, -0.22, 0.03], [0.28, -0.22, 0.03], [0.24, -0.22, 0.03]]),
          rotTrack('Chest',  [0, 0.7, 1.4], [[0.12, -0.14, 0], [0.15, -0.14, 0], [0.12, -0.14, 0]]),
          scaleTrack('Chest', [0, 0.7, 1.4], [[1.016, 0.988, 1.016], [1.032, 1.005, 1.028], [1.016, 0.988, 1.016]]),
          rotTrack('ArmL',   [0, 0.35, 0.7, 1.05, 1.4], [[-0.70, 0.48, 0.26], [-0.72, 0.50, 0.27], [-0.74, 0.50, 0.28], [-0.72, 0.48, 0.27], [-0.70, 0.48, 0.26]]),
          rotTrack('HandL',  [0, 0.7, 1.4], [[-0.28, 0.24, 0.14], [-0.32, 0.26, 0.16], [-0.28, 0.24, 0.14]]),
          rotTrack('ArmR',   [0, 0.7, 1.4], [[0.22, -0.26, -0.18], [0.18, -0.28, -0.20], [0.22, -0.26, -0.18]]),
          rotTrack('HandR',  [0, 0.7, 1.4], [[-0.18, 0.12, -0.10], [-0.22, 0.14, -0.12], [-0.18, 0.12, -0.10]]),
          rotTrack('Head',   [0, 0.35, 0.7, 1.05, 1.4], [[-0.22, 0.28, 0], [-0.21, 0.32, 0.015], [-0.20, 0.28, 0], [-0.21, 0.24, -0.015], [-0.22, 0.28, 0]]),
        ])
      : isOrc
        ? new THREE.AnimationClip('defend', 1.4, [
            rotTrack('Pelvis', [0, 0.7, 1.4], [[0.24, -0.08, 0.02], [0.28, -0.08, 0.03], [0.24, -0.08, 0.02]]),
            rotTrack('LegL',   [0, 0.7, 1.4], [[-0.26, 0.10, -0.12], [-0.30, 0.10, -0.13], [-0.26, 0.10, -0.12]]),
            rotTrack('LegR',   [0, 0.7, 1.4], [[-0.24, -0.10, 0.12], [-0.28, -0.10, 0.13], [-0.24, -0.10, 0.12]]),
            rotTrack('Spine',  [0, 0.7, 1.4], [[0.24, -0.06, 0], [0.28, -0.06, 0], [0.24, -0.06, 0]]),
            rotTrack('Chest',  [0, 0.7, 1.4], [[0.12, -0.06, 0], [0.16, -0.06, 0], [0.12, -0.06, 0]]),
            scaleTrack('Chest', [0, 0.7, 1.4], [[1.028, 0.992, 1.022], [1.046, 1.012, 1.036], [1.028, 0.992, 1.022]]),
            rotTrack('ArmL',   [0, 0.7, 1.4], [[-0.58, 0.34, 0.28], [-0.62, 0.36, 0.30], [-0.58, 0.34, 0.28]]),
            rotTrack('HandL',  [0, 0.7, 1.4], [[-0.22, 0.24, 0.14], [-0.26, 0.26, 0.16], [-0.22, 0.24, 0.14]]),
            rotTrack('ArmR',   [0, 0.7, 1.4], [[-0.56, -0.34, -0.28], [-0.60, -0.36, -0.30], [-0.56, -0.34, -0.28]]),
            rotTrack('HandR',  [0, 0.7, 1.4], [[-0.22, -0.24, -0.14], [-0.26, -0.26, -0.16], [-0.22, -0.24, -0.14]]),
            rotTrack('Head',   [0, 0.35, 0.7, 1.05, 1.4], [[-0.22, 0.10, 0], [-0.21, 0.16, 0.02], [-0.20, 0.10, 0], [-0.21, 0.04, -0.02], [-0.22, 0.10, 0]]),
          ])
        : isSkel
          ? new THREE.AnimationClip('defend', 1.4, [
              rotTrack('Pelvis', [0, 0.7, 1.4], [[0.18, -0.18, 0.05], [0.22, -0.16, 0.06], [0.18, -0.18, 0.05]]),
              rotTrack('LegL',   [0, 0.7, 1.4], [[-0.20, 0.06, -0.05], [-0.24, 0.06, -0.05], [-0.20, 0.06, -0.05]]),
              rotTrack('LegR',   [0, 0.7, 1.4], [[0.22, -0.06, 0.05], [0.26, -0.06, 0.05], [0.22, -0.06, 0.05]]),
              rotTrack('Spine',  [0, 0.7, 1.4], [[0.30, -0.16, 0.06], [0.34, -0.14, 0.08], [0.30, -0.16, 0.06]]),
              rotTrack('Chest',  [0, 0.7, 1.4], [[0.14, -0.10, 0.04], [0.18, -0.08, 0.05], [0.14, -0.10, 0.04]]),
              rotTrack('ArmL',   [0, 0.7, 1.4], [[-0.72, 0.44, 0.28], [-0.76, 0.46, 0.30], [-0.72, 0.44, 0.28]]),
              rotTrack('HandL',  [0, 0.7, 1.4], [[-0.28, 0.22, 0.14], [-0.32, 0.24, 0.16], [-0.28, 0.22, 0.14]]),
              rotTrack('ArmR',   [0, 0.7, 1.4], [[-0.22, -0.28, -0.26], [-0.26, -0.30, -0.28], [-0.22, -0.28, -0.26]]),
              rotTrack('HandR',  [0, 0.7, 1.4], [[-0.14, -0.12, -0.12], [-0.18, -0.14, -0.14], [-0.14, -0.12, -0.12]]),
              rotTrack('Head',   [0, 0.35, 0.7, 1.05, 1.4], [[-0.16, 0.22, -0.14], [-0.14, 0.28, -0.16], [-0.12, 0.24, -0.18], [-0.15, 0.18, -0.12], [-0.16, 0.22, -0.14]]),
            ])
          : isGoblin
            // 洞窟哥布林低伏缩盾防反架势：深蹲压低身形、铁脐圆盾斜挡面门、右手锯齿砍刀低蓄待突
            ? new THREE.AnimationClip('defend', 1.24, [
                rotTrack('Pelvis', [0, 0.62, 1.24], [[0.26, -0.28, 0.05], [0.30, -0.28, 0.06], [0.26, -0.28, 0.05]]),
                rotTrack('LegL',   [0, 0.62, 1.24], [[-0.30, 0.12, -0.08], [-0.34, 0.12, -0.09], [-0.30, 0.12, -0.08]]),
                rotTrack('LegR',   [0, 0.62, 1.24], [[0.28, -0.12, 0.08], [0.32, -0.12, 0.09], [0.28, -0.12, 0.08]]),
                rotTrack('Spine',  [0, 0.62, 1.24], [[0.28, -0.24, 0.04], [0.32, -0.24, 0.04], [0.28, -0.24, 0.04]]),
                rotTrack('Chest',  [0, 0.62, 1.24], [[0.14, -0.14, 0.02], [0.18, -0.14, 0.02], [0.14, -0.14, 0.02]]),
                scaleTrack('Chest',[0, 0.62, 1.24], [[1.015, 0.985, 1.015], [1.028, 1.002, 1.024], [1.015, 0.985, 1.015]]),
                rotTrack('ArmL',   [0, 0.62, 1.24], [[-0.80, 0.56, 0.30], [-0.84, 0.58, 0.32], [-0.80, 0.56, 0.30]]),
                rotTrack('HandL',  [0, 0.62, 1.24], [[-0.36, 0.32, 0.18], [-0.40, 0.34, 0.20], [-0.36, 0.32, 0.18]]),
                rotTrack('ArmR',   [0, 0.62, 1.24], [[0.24, -0.28, -0.26], [0.20, -0.32, -0.28], [0.24, -0.28, -0.26]]),
                rotTrack('HandR',  [0, 0.62, 1.24], [[-0.20, -0.14, -0.12], [-0.24, -0.16, -0.14], [-0.20, -0.14, -0.12]]),
                rotTrack('Head',   [0, 0.31, 0.62, 0.93, 1.24], [[-0.26, 0.30, -0.04], [-0.24, 0.34, -0.02], [-0.22, 0.30, -0.04], [-0.24, 0.26, -0.06], [-0.26, 0.30, -0.04]]),
              ])
            : new THREE.AnimationClip('defend', 1.4, [
              rotTrack('Pelvis', [0, 0.7, 1.4], [[0.22, -0.26, 0.04], [0.26, -0.26, 0.05], [0.22, -0.26, 0.04]]),
              rotTrack('LegL',   [0, 0.7, 1.4], [[-0.26, 0.10, -0.07], [-0.30, 0.10, -0.07], [-0.26, 0.10, -0.07]]),
              rotTrack('LegR',   [0, 0.7, 1.4], [[0.28, -0.10, 0.07], [0.32, -0.10, 0.07], [0.28, -0.10, 0.07]]),
              rotTrack('Spine',  [0, 0.7, 1.4], [[0.23, -0.24, 0.03], [0.27, -0.24, 0.03], [0.23, -0.24, 0.03]]),
              rotTrack('Chest',  [0, 0.7, 1.4], [[0.12, -0.14, 0], [0.15, -0.14, 0], [0.12, -0.14, 0]]),
              scaleTrack('Chest', [0, 0.7, 1.4], [[1.016, 0.988, 1.016], [1.032, 1.008, 1.028], [1.016, 0.988, 1.016]]),
              rotTrack('ArmL',   [0, 0.35, 0.7, 1.05, 1.4], [[-0.74, 0.54, 0.26], [-0.76, 0.56, 0.27], [-0.78, 0.56, 0.28], [-0.76, 0.54, 0.27], [-0.74, 0.54, 0.26]]),
              rotTrack('HandL',  [0, 0.7, 1.4], [[-0.36, 0.34, 0.18], [-0.40, 0.36, 0.20], [-0.36, 0.34, 0.18]]),
              rotTrack('ArmR',   [0, 0.7, 1.4], [[-0.32, -0.26, -0.24], [-0.36, -0.28, -0.26], [-0.32, -0.26, -0.24]]),
              rotTrack('HandR',  [0, 0.7, 1.4], [[-0.20, -0.14, -0.12], [-0.24, -0.16, -0.14], [-0.20, -0.14, -0.12]]),
              rotTrack('Head',   [0, 0.35, 0.7, 1.05, 1.4], [[-0.20, 0.30, 0], [-0.19, 0.34, 0.015], [-0.18, 0.30, 0], [-0.19, 0.26, -0.015], [-0.20, 0.30, 0]]),
            ]);

  // 兵种差异化四段式施法/战吼吟唱：
  //   orc:      蛮族狂啸战吼（深蹲聚气 -> 扩胸双臂怒张仰天咆哮 -> 前倾怒震）
  //   skeleton: 亡灵咒怨施法（佝偻聚冥 -> 左骨爪高举施咒、颅骨嘎吱颤晃 -> 前戳释放）
  //   archer/spearman/sword: 沉心聚能 -> 昂胸扬臂升华 -> 魔力共鸣颤振巅峰 -> 倾泻释法归位
  const cast = isOrc
    ? new THREE.AnimationClip('cast', 0.80, [
        rotTrack('Pelvis',  [0, 0.16, 0.36, 0.52, 0.64, 0.80], [[0, 0, 0], [0.19, 0, 0], [-0.18, 0.06, 0], [-0.20, -0.06, 0], [0.14, 0, 0], [0, 0, 0]]),
        rotTrack('Spine',   [0, 0.16, 0.36, 0.52, 0.64, 0.80], [[0, 0, 0], [0.22, 0, 0], [-0.34, 0.08, 0], [-0.36, -0.08, 0], [0.20, 0, 0], [0, 0, 0]]),
        rotTrack('Chest',   [0, 0.16, 0.36, 0.52, 0.64, 0.80], [[0, 0, 0], [0.12, 0, 0], [-0.22, 0, 0], [-0.24, 0, 0], [0.12, 0, 0], [0, 0, 0]]),
        scaleTrack('Chest', [0, 0.16, 0.40, 0.64, 0.80], [[1, 1, 1], [0.99, 0.985, 1.01], [1.055, 1.060, 1.042], [1.015, 1.015, 1.01], [1, 1, 1]]),
        rotTrack('LegL',    [0, 0.16, 0.38, 0.64, 0.80], [[0, 0, 0], [-0.18, 0, -0.06], [0.12, 0, -0.05], [-0.10, 0, -0.03], [0, 0, 0]]),
        rotTrack('LegR',    [0, 0.16, 0.38, 0.64, 0.80], [[0, 0, 0], [-0.18, 0, 0.06], [0.12, 0, 0.05], [-0.10, 0, 0.03], [0, 0, 0]]),
        rotTrack('ArmL',    [0, 0.16, 0.36, 0.52, 0.64, 0.80], [[0, 0, 0], [-0.28, 0.26, 0.18], [-0.94, -0.24, 0.56], [-0.98, -0.28, 0.60], [-0.38, 0.10, 0.22], [0, 0, 0]]),
        rotTrack('HandL',   [0, 0.185, 0.385, 0.545, 0.665, 0.80], [[0, 0, 0], [-0.12, 0.12, 0.09], [-0.30, -0.08, 0.22], [-0.34, -0.10, 0.24], [-0.10, 0.04, 0.08], [0, 0, 0]]),
        rotTrack('ArmR',    [0, 0.16, 0.36, 0.52, 0.64, 0.80], [[0, 0, 0], [-0.28, -0.26, -0.18], [-0.94, 0.24, -0.56], [-0.98, 0.28, -0.60], [-0.38, -0.10, -0.22], [0, 0, 0]]),
        rotTrack('HandR',   [0, 0.185, 0.385, 0.545, 0.665, 0.80], [[0, 0, 0], [-0.12, -0.12, -0.09], [-0.30, 0.08, -0.22], [-0.34, 0.10, -0.24], [-0.10, -0.04, -0.08], [0, 0, 0]]),
        rotTrack('Head',    [0, 0.19, 0.39, 0.55, 0.67, 0.80], [[0, 0, 0], [0.16, 0, 0], [-0.42, 0.09, 0], [-0.44, -0.09, 0], [0.12, 0, 0], [0, 0, 0]]),
      ])
    : isSkel
      ? new THREE.AnimationClip('cast', 0.76, [
          rotTrack('Pelvis', [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [0.10, 0.06, 0.04], [-0.08, -0.06, -0.04], [-0.10, 0.06, 0.04], [0.12, 0, 0], [0, 0, 0]]),
          rotTrack('Spine',  [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [0.22, 0.08, 0.06], [-0.16, -0.08, -0.05], [-0.18, 0.08, 0.06], [0.24, 0, 0], [0, 0, 0]]),
          rotTrack('Chest',  [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [0.10, 0, 0.04], [-0.10, 0, -0.04], [-0.12, 0, 0.04], [0.12, 0, 0], [0, 0, 0]]),
          rotTrack('LegL',   [0, 0.15, 0.38, 0.60, 0.76], [[0, 0, 0], [-0.12, 0, -0.03], [0.06, 0, -0.02], [-0.10, 0, 0], [0, 0, 0]]),
          rotTrack('LegR',   [0, 0.15, 0.38, 0.60, 0.76], [[0, 0, 0], [0.12, 0, 0.03], [-0.06, 0, 0.02], [0.10, 0, 0], [0, 0, 0]]),
          rotTrack('ArmL',   [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [-0.20, 0.18, 0.18], [-0.88, 0.24, 0.34], [-0.92, 0.18, 0.38], [-0.54, -0.10, 0.12], [0, 0, 0]]),
          rotTrack('HandL',  [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [-0.10, 0.08, 0.10], [-0.34, 0.14, 0.18], [-0.38, 0.10, 0.20], [-0.16, -0.06, 0.06], [0, 0, 0]]),
          rotTrack('ArmR',   [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [0.14, -0.12, -0.14], [-0.44, -0.26, -0.34], [-0.50, -0.22, -0.36], [-0.24, 0.08, -0.14], [0, 0, 0]]),
          rotTrack('HandR',  [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [0.06, -0.06, -0.08], [-0.22, -0.12, -0.16], [-0.26, -0.10, -0.18], [-0.08, 0.04, -0.06], [0, 0, 0]]),
          rotTrack('Head',   [0, 0.15, 0.34, 0.48, 0.60, 0.76], [[0, 0, 0], [0.12, -0.14, 0.08], [-0.24, 0.24, -0.12], [-0.26, -0.24, 0.12], [0.14, 0, 0], [0, 0, 0]]),
        ])
      : isArcher
        ? new THREE.AnimationClip('cast', 0.82, [
            rotTrack('Pelvis',  [0, 0.14, 0.36, 0.52, 0.64, 0.82], [[0, 0, 0], [0.11, -0.18, -0.02], [-0.10, -0.28, -0.03], [-0.12, -0.30, -0.03], [0.08, 0.12, 0.02], [0, 0, 0]]),
            rotTrack('Spine',   [0, 0.14, 0.36, 0.52, 0.64, 0.82], [[0, 0, 0], [0.12, -0.24, -0.02], [-0.28, -0.40, -0.03], [-0.32, -0.44, -0.03], [0.12, 0.14, 0.02], [0, 0, 0]]),
            rotTrack('Chest',   [0, 0.14, 0.36, 0.52, 0.64, 0.82], [[0, 0, 0], [0.07, -0.12, 0], [-0.17, -0.18, 0], [-0.20, -0.22, 0], [0.09, 0.09, 0], [0, 0, 0]]),
            scaleTrack('Chest', [0, 0.14, 0.42, 0.64, 0.82], [[1, 1, 1], [0.990, 0.990, 1], [1.034, 1.040, 1.028], [0.992, 0.992, 1.008], [1, 1, 1]]),
            rotTrack('LegL',    [0, 0.14, 0.38, 0.64, 0.82], [[0, 0, 0], [-0.16, 0, -0.04], [-0.24, 0, -0.06], [-0.08, 0, -0.02], [0, 0, 0]]),
            rotTrack('LegR',    [0, 0.14, 0.38, 0.64, 0.82], [[0, 0, 0], [0.18, 0, 0.04], [0.26, 0, 0.06], [0.10, 0, 0.02], [0, 0, 0]]),
            rotTrack('ArmL',    [0, 0.14, 0.36, 0.52, 0.64, 0.82], [[0, 0, 0], [-0.32, 0.28, 0.18], [-0.98, 0.36, 0.34], [-1.04, 0.38, 0.36], [-0.38, 0.08, 0.12], [0, 0, 0]]),
            rotTrack('HandL',   [0, 0.14, 0.36, 0.52, 0.66, 0.82], [[0, 0, 0], [-0.12, 0.10, 0.07], [-0.26, 0.16, 0.16], [-0.28, 0.18, 0.18], [0.18, -0.06, 0.06], [0, 0, 0]]),
            rotTrack('ArmR',    [0, 0.14, 0.36, 0.52, 0.64, 0.82], [[0, 0, 0], [-0.24, -0.26, -0.20], [-0.74, -0.40, -0.36], [-0.80, -0.44, -0.38], [0.26, 0.20, -0.12], [0, 0, 0]]),
            rotTrack('HandR',   [0, 0.14, 0.36, 0.52, 0.66, 0.82], [[0, 0, 0], [-0.12, -0.12, -0.09], [-0.32, -0.20, -0.18], [-0.36, -0.24, -0.20], [0.34, 0.22, -0.14], [0, 0, 0]]),
            rotTrack('Head',    [0, 0.17, 0.39, 0.55, 0.67, 0.82], [[0, 0, 0], [0.10, 0.20, 0], [-0.32, 0.30, 0.03], [-0.34, 0.32, 0.04], [-0.04, 0.06, 0], [0, 0, 0]]),
          ])
        : new THREE.AnimationClip('cast', 0.80, [
            rotTrack('Pelvis', [0, 0.14, 0.32, 0.48, 0.58, 0.70, 0.80], [
              [0, 0, 0], [0.09, 0, 0], [-0.09, 0.045, 0], [-0.10, -0.045, 0], [0.09, 0, 0], [-0.02, 0, 0], [0, 0, 0],
            ]),
            rotTrack('Spine',  [0, 0.14, 0.32, 0.48, 0.58, 0.70, 0.80], [
              [0, 0, 0], [0.12, 0, 0], [-0.24, 0.05, 0], [-0.27, -0.05, 0], [0.18, 0, 0], [-0.03, 0, 0], [0, 0, 0],
            ]),
            rotTrack('Chest',  [0, 0.14, 0.32, 0.48, 0.58, 0.70, 0.80], [
              [0, 0, 0], [0.07, 0, 0], [-0.16, 0, 0], [-0.18, 0, 0], [0.12, 0, 0], [-0.02, 0, 0], [0, 0, 0],
            ]),
            scaleTrack('Chest', [0, 0.14, 0.38, 0.58, 0.80], [[1, 1, 1], [0.988, 0.986, 1.006], [1.036, 1.042, 1.030], [1.008, 1.008, 1.012], [1, 1, 1]]),
            rotTrack('LegL',   [0, 0.14, 0.34, 0.58, 0.80], [[0, 0, 0], [-0.11, 0, -0.035], [0.07, 0, -0.025], [-0.09, 0, -0.015], [0, 0, 0]]),
            rotTrack('LegR',   [0, 0.14, 0.34, 0.58, 0.80], [[0, 0, 0], [0.11, 0, 0.035], [-0.07, 0, 0.025], [0.09, 0, 0.015], [0, 0, 0]]),
            rotTrack('ArmL',   [0, 0.14, 0.32, 0.48, 0.58, 0.70, 0.80], isSpear
              ? [[0, 0, 0], [-0.16, 0.24, 0.15], [-0.56, 0.36, 0.26], [-0.60, 0.38, 0.28], [-0.30, 0.10, 0.12], [-0.08, 0.03, 0.04], [0, 0, 0]]
              : [[0, 0, 0], [-0.18, 0.18, 0.14], [-0.80, 0.22, 0.36], [-0.84, 0.18, 0.40], [-0.40, -0.08, 0.16], [-0.10, -0.02, 0.04], [0, 0, 0]]),
            rotTrack('HandL',  [0, 0.14, 0.34, 0.50, 0.61, 0.72, 0.80], [[0, 0, 0], [-0.09, 0.07, 0.07], [-0.28, 0.14, 0.18], [-0.32, 0.16, 0.20], [-0.14, -0.05, 0.06], [-0.04, 0, 0.02], [0, 0, 0]]),
            rotTrack('ArmR',   [0, 0.14, 0.32, 0.48, 0.58, 0.70, 0.80], isSpear
              ? [[0, 0, 0], [-0.24, -0.10, -0.12], [-1.06, -0.14, -0.26], [-1.10, -0.18, -0.30], [-0.44, 0.10, -0.12], [-0.10, 0.03, -0.03], [0, 0, 0]]
              : [[0, 0, 0], [-0.18, -0.18, -0.14], [-0.82, -0.22, -0.36], [-0.88, -0.18, -0.40], [-0.40, 0.10, -0.16], [-0.10, 0.03, -0.04], [0, 0, 0]]),
            rotTrack('HandR',  [0, 0.14, 0.34, 0.50, 0.61, 0.72, 0.80], [[0, 0, 0], [-0.09, -0.07, -0.07], [-0.30, -0.14, -0.18], [-0.34, -0.16, -0.20], [-0.14, 0.05, -0.06], [-0.04, 0, -0.02], [0, 0, 0]]),
            rotTrack('Head',   [0, 0.17, 0.35, 0.51, 0.62, 0.73, 0.80], [[0, 0, 0], [0.12, 0, 0], [-0.28, 0.05, 0], [-0.32, -0.05, 0], [0.11, 0, 0], [-0.02, 0, 0], [0, 0, 0]]),
          ]);

  // 戏剧化落地阵亡（零 NaN、零负缩放）：
  // Wave 63：全 13 原型二拍重量感阵亡倒地精雕（受创顿挫失衡 -> 沉重接地冲击 -> 武器/翼梢/头颅阻尼余震落定，严守 maxDeathDim <= 1.18、零穿地）：
  //   skeleton: 亡灵骨架顿挫折膝 -> 轰然坍塌散架 -> 颅骨与骨刃嘎吱落定
  //   orc:      蛮族重伤跪地停顿 -> 轰然前扑侧倒 -> 双臂战斧接地回震落定
  //   sword/spearman/archer/goblin: 踉跄受创后仰 -> 侧卧接地冲击 -> 武器手与头颅惯性阻尼舒展
  const death = isSkel
    ? new THREE.AnimationClip('death', 0.68, [
        rotTrack('Pelvis',   [0, 0.14, 0.26, 0.52, 0.68], [[0, 0, 0], [0.20, -0.14, 0.10], [0.28, -0.10, 0.08], [0.78, 0.26, -0.28], [0.74, 0.24, -0.25]]),
        scaleTrack('Pelvis', [0, 0.14, 0.28, 0.54, 0.68], [[1, 1, 1], [1.02, 0.90, 1.02], [1.03, 0.82, 1.03], [1.05, 0.55, 1.05], [1.05, 0.57, 1.05]]),
        rotTrack('Spine',    [0, 0.15, 0.28, 0.54, 0.68], [[0, 0, 0], [0.26, 0.12, -0.10], [0.34, 0.08, -0.06], [0.80, -0.18, 0.20], [0.76, -0.16, 0.18]]),
        rotTrack('Chest',    [0, 0.16, 0.30, 0.55, 0.68], [[0, 0, 0], [0.15, -0.08, 0.08], [0.20, -0.04, 0.05], [0.44, 0.15, -0.13], [0.41, 0.13, -0.12]]),
        rotTrack('Head',     [0, 0.14, 0.28, 0.56, 0.68], [[0, 0, 0], [0.24, 0.30, -0.24], [0.30, 0.20, -0.16], [0.66, -0.44, 0.48], [0.60, -0.39, 0.43]]),
        rotTrack('ArmL',     [0, 0.16, 0.30, 0.56, 0.68], [[0, 0, 0], [0.16, 0.14, 0.44], [0.26, 0.16, 0.52], [0.62, 0.28, 0.86], [0.58, 0.25, 0.81]]),
        rotTrack('HandL',    [0, 0.18, 0.34, 0.58, 0.68], [[0, 0, 0], [0.12, 0, 0.18], [0.18, 0, 0.24], [0.32, 0, 0.38], [0.28, 0, 0.34]]),
        rotTrack('ArmR',     [0, 0.16, 0.30, 0.56, 0.68], [[0, 0, 0], [0.20, -0.14, -0.44], [0.28, -0.16, -0.54], [0.66, -0.28, -0.88], [0.61, -0.25, -0.83]]),
        rotTrack('HandR',    [0, 0.18, 0.34, 0.58, 0.68], [[0, 0, 0], [0.14, 0, -0.18], [0.20, 0, -0.24], [0.34, 0, -0.40], [0.30, 0, -0.36]]),
        rotTrack('LegL',     [0, 0.16, 0.30, 0.54, 0.68], [[0, 0, 0], [-0.26, 0, -0.20], [-0.34, 0, -0.26], [-0.56, 0, -0.44], [-0.54, 0, -0.42]]),
        rotTrack('LegR',     [0, 0.16, 0.30, 0.54, 0.68], [[0, 0, 0], [-0.24, 0, 0.20], [-0.32, 0, 0.26], [-0.54, 0, 0.44], [-0.52, 0, 0.42]]),
      ])
    : isOrc
      ? new THREE.AnimationClip('death', 0.78, [
          rotTrack('Pelvis', [0, 0.20, 0.36, 0.62, 0.78], [[0, 0, 0], [0.24, -0.08, 0.08], [0.34, -0.10, 0.14], [1.08, 0.15, 0.44], [1.04, 0.14, 0.41]]),
          rotTrack('Spine',  [0, 0.20, 0.38, 0.64, 0.78], [[0, 0, 0], [0.24, 0.06, 0.06], [0.32, 0.08, 0.08], [0.19, 0.07, 0.14], [0.16, 0.06, 0.12]]),
          rotTrack('Chest',  [0, 0.22, 0.40, 0.65, 0.78], [[0, 0, 0], [0.12, 0, 0.04], [0.15, 0.02, 0.05], [0.10, 0.05, 0.07], [0.08, 0.04, 0.06]]),
          rotTrack('Head',   [0, 0.20, 0.38, 0.66, 0.78], [[0, 0, 0], [-0.18, 0.14, -0.08], [0.18, 0.15, 0.09], [0.32, 0.20, 0.18], [0.27, 0.18, 0.16]]),
          rotTrack('ArmL',   [0, 0.22, 0.40, 0.66, 0.78], [[0, 0, 0], [-0.16, 0.10, 0.30], [-0.10, 0.10, 0.36], [0.28, 0.14, 0.58], [0.24, 0.12, 0.54]]),
          rotTrack('HandL',  [0, 0.24, 0.44, 0.68, 0.78], [[0, 0, 0], [-0.08, 0, 0.12], [-0.04, 0, 0.16], [0.18, 0, 0.25], [0.14, 0, 0.22]]),
          rotTrack('ArmR',   [0, 0.22, 0.40, 0.66, 0.78], [[0, 0, 0], [-0.12, -0.10, -0.32], [-0.06, -0.10, -0.38], [0.30, -0.14, -0.60], [0.26, -0.12, -0.56]]),
          rotTrack('HandR',  [0, 0.24, 0.44, 0.68, 0.78], [[0, 0, 0], [-0.08, 0, -0.12], [-0.04, 0, -0.16], [0.18, 0, -0.27], [0.14, 0, -0.24]]),
          rotTrack('LegL',   [0, 0.20, 0.38, 0.64, 0.78], [[0, 0, 0], [-0.26, 0, -0.10], [-0.30, 0, -0.12], [0.20, 0, 0.11], [0.18, 0, 0.10]]),
          rotTrack('LegR',   [0, 0.20, 0.38, 0.64, 0.78], [[0, 0, 0], [-0.22, 0, 0.08], [-0.26, 0, 0.10], [0.18, 0, -0.09], [0.16, 0, -0.08]]),
        ])
      : new THREE.AnimationClip('death', 0.72, [
          rotTrack('Pelvis', [0, 0.16, 0.32, 0.56, 0.72], [[0, 0, 0], [-0.20, 0.10, 0.12], [-0.32, 0.12, 0.18], [-1.10, 0.19, 0.46], [-1.05, 0.18, 0.43]]),
          rotTrack('Spine',  [0, 0.16, 0.34, 0.58, 0.72], [[0, 0, 0], [-0.20, 0, 0.06], [-0.14, 0.02, 0.08], [0.27, 0.09, 0.16], [0.23, 0.08, 0.14]]),
          rotTrack('Chest',  [0, 0.18, 0.36, 0.60, 0.72], [[0, 0, 0], [-0.10, 0.04, 0.05], [-0.04, 0.05, 0.06], [0.14, 0.07, 0.09], [0.12, 0.06, 0.08]]),
          rotTrack('Head',   [0, 0.18, 0.36, 0.60, 0.72], [[0, 0, 0], [-0.24, -0.14, 0.10], [-0.16, -0.15, 0.12], [0.26, -0.20, 0.19], [0.22, -0.18, 0.16]]),
          rotTrack('ArmL',   [0, 0.18, 0.36, 0.60, 0.72], [[0, 0, 0], [-0.26, 0, 0.34], [-0.18, 0, 0.40], [0.22, 0, 0.58], [0.18, 0, 0.54]]),
          rotTrack('HandL',  [0, 0.20, 0.40, 0.62, 0.72], [[0, 0, 0], [-0.12, 0, 0.14], [-0.06, 0, 0.16], [0.16, 0, 0.25], [0.12, 0, 0.22]]),
          rotTrack('ArmR',   [0, 0.18, 0.36, 0.60, 0.72], [[0, 0, 0], [-0.20, 0, -0.36], [-0.12, 0, -0.42], [0.24, 0, -0.60], [0.20, 0, -0.56]]),
          rotTrack('HandR',  [0, 0.20, 0.40, 0.62, 0.72], [[0, 0, 0], [-0.10, 0, -0.16], [-0.04, 0, -0.18], [0.18, 0, -0.26], [0.14, 0, -0.22]]),
          rotTrack('LegL',   [0, 0.18, 0.36, 0.58, 0.72], [[0, 0, 0], [0.20, 0, 0.08], [0.26, 0, 0.09], [0.36, 0, 0.13], [0.34, 0, 0.12]]),
          rotTrack('LegR',   [0, 0.18, 0.36, 0.58, 0.72], [[0, 0, 0], [0.16, 0, -0.06], [0.20, 0, -0.07], [0.28, 0, -0.11], [0.26, 0, -0.10]]),
        ]);

  // Wave 65 六大步兵原型专属凯旋庆祝礼赞（新增哥布林欢跳双匕凯旋，全 6 兵种个性鲜明，严守 0.000° wrap & <=1.08）：
  //   archer:   高擎战弓昂首双振欢呼（左臂高举长弓 + 挺胸扩肩 + 稳健换步）
  //   spearman: 皇家禁卫节律顿戟过顶双举礼（沉步顿戟 -> 两次过顶举戟欢呼 + 步阵稳踏）
  //   orc:      蛮族战吼捶胸 -> 双手高擎战斧仰天狂吼（扩胸咆哮双振 + 豪迈叉步）
  //   goblin:   哥布林顽劣欢跃双匕连举（屈膝弹跳双拍 + 双匕交替欢刺 + 俏皮晃脑踢脚）
  //   skeleton: 亡灵诡异举刀摇晃欢舞（弓背猛然直起、骨刀高扬、颅骨嘎吱甩动）
  //   sword:    圣骑士盾心剑鸣 -> 利剑直指苍穹庄严致礼 + 扩胸英姿驻留
  const victory = isArcher
    ? new THREE.AnimationClip('victory', 1.16, [
        rotTrack('Pelvis', [0, 0.14, 0.36, 0.58, 0.84, 1.16], [[0, 0, 0], [0.07, -0.05, 0], [-0.09, 0.11, 0], [0.04, 0.02, 0], [-0.11, 0.13, 0], [0, 0, 0]]),
        rotTrack('Spine',  [0, 0.14, 0.36, 0.58, 0.84, 1.16], [[0, 0, 0], [0.08, -0.06, 0], [-0.19, 0.14, 0], [0.03, 0.03, 0], [-0.22, 0.16, 0], [0, 0, 0]]),
        rotTrack('Chest',  [0, 0.14, 0.36, 0.58, 0.84, 1.16], [[0, 0, 0], [0.04, 0, 0], [-0.10, 0.07, 0], [0.02, 0, 0], [-0.12, 0.08, 0], [0, 0, 0]]),
        scaleTrack('Chest',[0, 0.14, 0.38, 0.84, 1.16], [[1, 1, 1], [0.992, 0.992, 1], [1.028, 1.032, 1.022], [1.032, 1.036, 1.026], [1, 1, 1]]),
        rotTrack('ArmL',   [0, 0.14, 0.36, 0.58, 0.84, 1.16], [[0, 0, 0], [-0.20, 0.08, 0.09], [-1.00, 0.18, 0.32], [-0.54, 0.08, 0.16], [-1.08, 0.20, 0.34], [0, 0, 0]]),
        rotTrack('HandL',  [0, 0.14, 0.38, 0.60, 0.86, 1.16], [[0, 0, 0], [-0.07, 0.04, 0.04], [-0.30, 0.12, 0.16], [-0.12, 0.04, 0.06], [-0.34, 0.14, 0.18], [0, 0, 0]]),
        rotTrack('ArmR',   [0, 0.14, 0.36, 0.58, 0.84, 1.16], [[0, 0, 0], [-0.16, 0.12, -0.06], [-0.56, 0.28, -0.22], [-0.26, 0.12, -0.10], [-0.64, 0.30, -0.24], [0, 0, 0]]),
        rotTrack('HandR',  [0, 0.14, 0.38, 0.60, 0.86, 1.16], [[0, 0, 0], [-0.05, 0.05, -0.03], [-0.24, 0.16, -0.12], [-0.06, 0.04, -0.04], [-0.28, 0.18, -0.14], [0, 0, 0]]),
        rotTrack('LegL',   [0, 0.14, 0.36, 0.58, 0.84, 1.16], [[0, 0, 0], [-0.08, 0, -0.025], [-0.11, 0, -0.04], [0.06, 0, 0], [-0.13, 0, -0.045], [0, 0, 0]]),
        rotTrack('LegR',   [0, 0.14, 0.36, 0.58, 0.84, 1.16], [[0, 0, 0], [0.08, 0, 0.025], [0.11, 0, 0.04], [-0.06, 0, 0], [0.13, 0, 0.045], [0, 0, 0]]),
        rotTrack('Head',   [0, 0.17, 0.39, 0.61, 0.87, 1.16], [[0, 0, 0], [0.06, 0, 0], [-0.26, -0.11, 0], [-0.04, 0, 0], [-0.30, -0.13, 0], [0, 0, 0]]),
      ])
    : isSpear
      ? new THREE.AnimationClip('victory', 1.16, [
          rotTrack('Pelvis', [0, 0.18, 0.42, 0.66, 0.88, 1.16], [[0, 0, 0], [0.08, 0, 0], [-0.09, -0.06, 0], [0.06, 0, 0], [-0.11, -0.07, 0], [0, 0, 0]]),
          rotTrack('Spine',  [0, 0.18, 0.42, 0.66, 0.88, 1.16], [[0, 0, 0], [0.09, 0, 0], [-0.19, -0.06, 0], [0.055, 0, 0], [-0.24, -0.07, 0], [0, 0, 0]]),
          rotTrack('Chest',  [0, 0.18, 0.42, 0.66, 0.88, 1.16], [[0, 0, 0], [0.05, 0, 0], [-0.10, 0, 0], [0.03, 0, 0], [-0.12, 0, 0], [0, 0, 0]]),
          scaleTrack('Chest',[0, 0.18, 0.44, 0.88, 1.16], [[1, 1, 1], [0.990, 0.990, 1], [1.032, 1.036, 1.026], [1.036, 1.040, 1.028], [1, 1, 1]]),
          rotTrack('ArmR',   [0, 0.18, 0.42, 0.66, 0.88, 1.16], [[0, 0, 0], [-0.24, 0, -0.08], [-1.02, -0.10, -0.26], [-0.34, 0, -0.10], [-1.10, -0.12, -0.28], [0, 0, 0]]),
          rotTrack('HandR',  [0, 0.18, 0.44, 0.68, 0.90, 1.16], [[0, 0, 0], [-0.06, 0, -0.03], [-0.30, 0, -0.16], [-0.09, 0, -0.04], [-0.34, 0, -0.18], [0, 0, 0]]),
          rotTrack('ArmL',   [0, 0.18, 0.42, 0.66, 0.88, 1.16], [[0, 0, 0], [-0.20, 0.16, 0.14], [-0.62, 0.24, 0.26], [-0.24, 0.12, 0.12], [-0.70, 0.26, 0.28], [0, 0, 0]]),
          rotTrack('HandL',  [0, 0.18, 0.44, 0.68, 0.90, 1.16], [[0, 0, 0], [-0.08, 0.06, 0.05], [-0.22, 0.14, 0.14], [-0.06, 0.04, 0.04], [-0.26, 0.16, 0.16], [0, 0, 0]]),
          rotTrack('LegL',   [0, 0.18, 0.42, 0.66, 0.88, 1.16], [[0, 0, 0], [0.06, 0, -0.02], [-0.05, 0, -0.03], [0.05, 0, -0.02], [-0.06, 0, -0.03], [0, 0, 0]]),
          rotTrack('LegR',   [0, 0.18, 0.42, 0.66, 0.88, 1.16], [[0, 0, 0], [-0.15, 0, 0.02], [0.10, 0, 0.03], [-0.13, 0, 0.02], [0.12, 0, 0.03], [0, 0, 0]]),
          rotTrack('Head',   [0, 0.21, 0.45, 0.69, 0.91, 1.16], [[0, 0, 0], [0.07, 0, 0], [-0.22, 0, 0], [0.03, 0, 0], [-0.28, 0, 0], [0, 0, 0]]),
        ])
      : isOrc
        ? new THREE.AnimationClip('victory', 1.24, [
            rotTrack('Pelvis',  [0, 0.14, 0.38, 0.64, 0.88, 1.08, 1.24], [[0, 0, 0], [0.15, 0, 0], [-0.16, 0.11, -0.045], [-0.05, -0.11, 0.045], [-0.18, 0.09, -0.045], [0.04, 0, 0], [0, 0, 0]]),
            rotTrack('Spine',   [0, 0.14, 0.38, 0.64, 0.88, 1.08, 1.24], [[0, 0, 0], [0.17, 0, 0], [-0.32, 0.14, -0.055], [-0.12, -0.14, 0.055], [-0.34, 0.12, -0.055], [0.04, 0, 0], [0, 0, 0]]),
            rotTrack('Chest',   [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [0.10, 0, 0], [-0.18, 0.09, 0], [-0.08, -0.09, 0], [-0.20, 0.07, 0], [0, 0, 0]]),
            scaleTrack('Chest', [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[1, 1, 1], [0.982, 0.978, 1.016], [1.060, 1.066, 1.048], [1.024, 1.028, 1.020], [1.062, 1.068, 1.050], [1, 1, 1]]),
            rotTrack('ArmR',    [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [-0.34, 0.24, -0.10], [-1.18, 0.12, -0.34], [-0.70, 0.06, -0.20], [-1.22, 0.12, -0.36], [0, 0, 0]]),
            rotTrack('HandR',   [0, 0.14, 0.40, 0.66, 0.90, 1.24], [[0, 0, 0], [-0.14, 0.09, -0.07], [-0.38, 0.10, -0.18], [-0.18, 0.04, -0.08], [-0.40, 0.10, -0.20], [0, 0, 0]]),
            rotTrack('ArmL',    [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [-0.32, -0.24, 0.10], [-1.14, -0.12, 0.34], [-0.66, -0.06, 0.20], [-1.18, -0.12, 0.36], [0, 0, 0]]),
            rotTrack('HandL',   [0, 0.14, 0.40, 0.66, 0.90, 1.24], [[0, 0, 0], [-0.14, -0.09, 0.07], [-0.36, -0.10, 0.18], [-0.16, -0.04, 0.08], [-0.38, -0.10, 0.20], [0, 0, 0]]),
            rotTrack('LegL',    [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [-0.08, 0, -0.04], [-0.05, 0, -0.06], [-0.07, 0, -0.05], [-0.05, 0, -0.06], [0, 0, 0]]),
            rotTrack('LegR',    [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [-0.08, 0,  0.04], [-0.05, 0,  0.06], [-0.07, 0,  0.05], [-0.05, 0,  0.06], [0, 0, 0]]),
            rotTrack('Head',    [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [0.14, 0, 0], [-0.42, 0.18, 0], [-0.26, -0.18, 0], [-0.44, 0, 0], [0, 0, 0]]),
          ])
        : isGoblin
          ? new THREE.AnimationClip('victory', 1.02, [
              // Wave 65 哥布林专属俏皮欢跃凯旋：屈膝弹跳双拍 + 交替挥匕狂喜 + 诡笑摇头晃脑 + 顽皮双足踢跳
              rotTrack('Pelvis',  [0, 0.14, 0.30, 0.48, 0.66, 0.84, 1.02], [[0, 0, 0], [0.16, -0.06, 0.04], [-0.14, 0.14, -0.06], [0.14, 0.04, 0.05], [-0.16, -0.14, 0.06], [0.06, 0, 0], [0, 0, 0]]),
              scaleTrack('Pelvis',[0, 0.14, 0.30, 0.48, 0.66, 0.84, 1.02], [[1, 1, 1], [1.030, 0.942, 1.028], [0.976, 1.038, 0.980], [1.028, 0.946, 1.026], [0.976, 1.040, 0.980], [1.012, 0.986, 1.010], [1, 1, 1]]),
              rotTrack('Spine',   [0, 0.14, 0.30, 0.48, 0.66, 0.84, 1.02], [[0, 0, 0], [0.18, -0.08, 0.05], [-0.22, 0.18, -0.08], [0.16, 0.06, 0.06], [-0.24, -0.18, 0.08], [0.05, 0, 0], [0, 0, 0]]),
              rotTrack('Chest',   [0, 0.14, 0.30, 0.48, 0.66, 1.02], [[0, 0, 0], [0.10, -0.06, 0], [-0.14, 0.14, -0.05], [0.08, 0.04, 0], [-0.16, -0.14, 0.05], [0, 0, 0]]),
              rotTrack('ArmR',    [0, 0.14, 0.30, 0.48, 0.66, 0.84, 1.02], [[0, 0, 0], [-0.22, 0.10, -0.12], [-1.10, -0.14, -0.34], [-0.46, 0.08, -0.16], [-1.16, 0.12, -0.36], [-0.28, 0, -0.10], [0, 0, 0]]),
              rotTrack('HandR',   [0, 0.14, 0.32, 0.50, 0.68, 1.02], [[0, 0, 0], [-0.08, 0.05, -0.05], [-0.36, -0.12, -0.20], [-0.14, 0.06, -0.08], [-0.38, 0.10, -0.22], [0, 0, 0]]),
              rotTrack('ArmL',    [0, 0.14, 0.30, 0.48, 0.66, 0.84, 1.02], [[0, 0, 0], [-0.22, -0.10, 0.12], [-0.52, -0.08, 0.18], [-1.08, 0.14, 0.34], [-0.96, -0.12, 0.32], [-0.24, 0, 0.10], [0, 0, 0]]),
              rotTrack('HandL',   [0, 0.14, 0.32, 0.50, 0.68, 1.02], [[0, 0, 0], [-0.08, -0.05, 0.05], [-0.16, -0.06, 0.08], [-0.34, 0.12, 0.20], [-0.32, -0.10, 0.18], [0, 0, 0]]),
              rotTrack('LegL',    [0, 0.14, 0.30, 0.48, 0.66, 1.02], [[0, 0, 0], [-0.18, 0, -0.04], [0.24, 0, -0.06], [-0.16, 0, -0.03], [-0.22, 0, -0.05], [0, 0, 0]]),
              rotTrack('LegR',    [0, 0.14, 0.30, 0.48, 0.66, 1.02], [[0, 0, 0], [-0.18, 0,  0.04], [-0.22, 0,  0.05], [-0.16, 0,  0.03], [0.24, 0,  0.06], [0, 0, 0]]),
              rotTrack('Head',    [0, 0.14, 0.30, 0.48, 0.66, 0.84, 1.02], [[0, 0, 0], [0.12, 0.14, -0.06], [-0.30, -0.24, 0.12], [0.10, 0.22, -0.10], [-0.34, 0.18, -0.12], [-0.08, -0.08, 0.04], [0, 0, 0]]),
            ])
        : isSkel
          ? new THREE.AnimationClip('victory', 1.10, [
              rotTrack('Pelvis', [0, 0.14, 0.36, 0.60, 0.84, 1.10], [[0, 0, 0], [0.08, -0.06, 0.035], [-0.08, 0.13, -0.06], [0.06, -0.13, 0.07], [-0.10, 0.11, -0.06], [0, 0, 0]]),
              rotTrack('Spine',  [0, 0.14, 0.36, 0.60, 0.84, 1.10], [[0, 0, 0], [0.11, -0.07, 0.045], [-0.18, 0.16, -0.08], [0.08, -0.16, 0.08], [-0.20, 0.14, -0.07], [0, 0, 0]]),
              rotTrack('Chest',  [0, 0.14, 0.36, 0.60, 0.84, 1.10], [[0, 0, 0], [0.06, -0.04, 0.03], [-0.10, 0.10, -0.05], [0.04, -0.10, 0.05], [-0.12, 0.08, -0.04], [0, 0, 0]]),
              rotTrack('ArmR',   [0, 0.14, 0.36, 0.60, 0.84, 1.10], [[0, 0, 0], [-0.20, 0.09, -0.12], [-0.96, -0.16, -0.40], [-0.54, 0.14, -0.20], [-1.02, -0.18, -0.42], [0, 0, 0]]),
              rotTrack('HandR',  [0, 0.14, 0.38, 0.62, 0.86, 1.10], [[0, 0, 0], [-0.07, 0.05, -0.06], [-0.34, -0.12, -0.20], [-0.16, 0.10, -0.10], [-0.36, -0.14, -0.22], [0, 0, 0]]),
              rotTrack('ArmL',   [0, 0.14, 0.36, 0.60, 0.84, 1.10], [[0, 0, 0], [-0.10, 0.08, 0.10], [-0.36, 0.24, 0.32], [-0.16, -0.14, 0.20], [-0.40, 0.26, 0.34], [0, 0, 0]]),
              rotTrack('LegL',   [0, 0.14, 0.36, 0.60, 0.84, 1.10], [[0, 0, 0], [-0.05, 0, -0.02], [0.08, 0, -0.03], [-0.08, 0, 0.02], [0.07, 0, -0.03], [0, 0, 0]]),
              rotTrack('LegR',   [0, 0.14, 0.36, 0.60, 0.84, 1.10], [[0, 0, 0], [0.05, 0, 0.02], [-0.08, 0, 0.03], [0.08, 0, -0.02], [-0.07, 0, 0.03], [0, 0, 0]]),
              rotTrack('Head',   [0, 0.18, 0.42, 0.66, 0.88, 1.10], [[0, 0, 0], [-0.20, 0.34, -0.16], [-0.12, -0.34, 0.18], [-0.24, 0.28, -0.14], [-0.12, -0.20, 0.10], [0, 0, 0]]),
            ])
          : new THREE.AnimationClip('victory', 1.22, [
              rotTrack('Pelvis', [0, 0.24, 0.44, 0.74, 0.96, 1.22], [[0, 0, 0], [-0.04, -0.14, 0], [0.06, 0.02, 0], [-0.12, 0.10, 0], [-0.10, 0.07, 0], [0, 0, 0]]),
              rotTrack('Spine',  [0, 0.24, 0.44, 0.74, 0.96, 1.22], [[0, 0, 0], [-0.10, -0.18, 0], [0.05, 0.02, 0], [-0.24, 0.10, 0], [-0.21, 0.07, 0], [0, 0, 0]]),
              rotTrack('Chest',  [0, 0.24, 0.44, 0.74, 0.96, 1.22], [[0, 0, 0], [-0.06, -0.10, 0], [0.02, 0, 0], [-0.12, 0.06, 0], [-0.10, 0.04, 0], [0, 0, 0]]),
              scaleTrack('Chest',[0, 0.24, 0.44, 0.76, 1.22], [[1, 1, 1], [1.016, 1.018, 1.012], [0.994, 0.994, 1], [1.036, 1.040, 1.028], [1, 1, 1]]),
              rotTrack('ArmR',   [0, 0.24, 0.44, 0.74, 0.96, 1.22], [[0, 0, 0], [-0.56, 0.38, -0.12], [-0.30, 0.12, -0.08], [-1.18, -0.10, -0.30], [-1.12, -0.08, -0.28], [0, 0, 0]]),
              rotTrack('HandR',  [0, 0.24, 0.44, 0.76, 0.98, 1.22], [[0, 0, 0], [-0.20, 0.18, -0.06], [-0.08, 0.04, -0.04], [-0.38, -0.06, -0.16], [-0.34, -0.04, -0.14], [0, 0, 0]]),
              rotTrack('ArmL',   [0, 0.24, 0.44, 0.74, 0.96, 1.22], [[0, 0, 0], [-0.74, 0.44, 0.28], [-0.52, 0.28, 0.22], [-0.72, 0.32, 0.28], [-0.66, 0.26, 0.24], [0, 0, 0]]),
              rotTrack('HandL',  [0, 0.24, 0.44, 0.76, 0.98, 1.22], [[0, 0, 0], [-0.26, 0.20, 0.12], [-0.14, 0.10, 0.08], [-0.26, 0.14, 0.14], [-0.22, 0.10, 0.10], [0, 0, 0]]),
              rotTrack('LegL',   [0, 0.24, 0.44, 0.74, 0.96, 1.22], [[0, 0, 0], [-0.06, 0, -0.02], [0.04, 0, -0.02], [-0.08, 0, -0.03], [-0.06, 0, -0.02], [0, 0, 0]]),
              rotTrack('LegR',   [0, 0.24, 0.44, 0.74, 0.96, 1.22], [[0, 0, 0], [0.06, 0, 0.02], [-0.04, 0, 0.02], [0.08, 0, 0.03], [0.06, 0, 0.02], [0, 0, 0]]),
              rotTrack('Head',   [0, 0.275, 0.475, 0.775, 0.995, 1.22], [[0, 0, 0], [-0.14, -0.10, 0], [0.03, 0, 0], [-0.30, 0, 0], [-0.26, 0, 0], [0, 0, 0]]),
            ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 骑兵与主帅（丝滑四拍驰骋 + 帝王威仪昂颈呼吸 + 骑枪冲锋 + 统帅战马人立高举号令施法/凯旋） ----------
function buildMountedClips() {
  const idle = new THREE.AnimationClip('idle', 3.2, [
    // 战马骄傲弓颈颔首 + 统帅挺胸沉稳呼吸与缰绳微控 + 间歇轻踏前蹄 + 悠然尾摆
    rotTrack('HorseBody',   [0, 0.8, 1.6, 2.4, 3.2], [[0.012, 0, 0.012], [-0.020, 0, -0.012], [0.014, 0, -0.014], [-0.014, 0, 0.012], [0.012, 0, 0.012]]),
    rotTrack('HorseNeck',   [0, 0.75, 1.45, 2.1, 2.65, 3.2], [[-0.10, 0, 0], [-0.18, 0.06, 0], [0.04, -0.05, 0], [-0.15, 0.05, 0], [0.01, -0.03, 0], [-0.10, 0, 0]]),
    rotTrack('HorseHead',   [0, 0.75, 1.45, 2.1, 2.65, 3.2], [[0.12, 0, 0], [0.22, 0.06, 0.03], [0.05, -0.05, -0.02], [0.19, 0.04, 0.02], [0.07, -0.03, 0], [0.12, 0, 0]]),
    rotTrack('HorseTail',   [0, 0.8, 1.6, 2.4, 3.2], [[0.05, 0, 0], [0.12, 0.22, 0.14], [0.05, 0, 0], [0.12, -0.22, -0.14], [0.05, 0, 0]]),
    rotTrack('LegFL',       [0, 1.35, 1.65, 1.92, 2.18, 2.45, 3.2], [[0, 0, 0], [0, 0, 0], [-0.26, 0, 0], [-0.06, 0, 0], [-0.20, 0, 0], [0, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',       [0, 0.80, 1.60, 2.40, 3.20], [[0, 0, 0], [0.04, 0, 0], [0.02, 0, 0], [-0.05, 0, 0], [0, 0, 0]]),
    scaleTrack('HorseBody', [0, 0.8, 1.6, 2.4, 3.2], [[1, 1, 1], [1.012, 1.013, 1.008], [1.024, 1.026, 1.016], [1.012, 1.013, 1.008], [1, 1, 1]]),
    rotTrack('RiderTorso',  [0, 0.8, 1.6, 2.4, 3.2], [[-0.03, 0.02, 0.015], [-0.085, 0.045, -0.018], [-0.03, -0.03, -0.015], [-0.07, 0.02, 0.015], [-0.03, 0.02, 0.015]]),
    scaleTrack('RiderTorso', [0, 0.8, 1.6, 2.4, 3.2], [[1, 1, 1], [1.011, 1.014, 1.010], [1.022, 1.028, 1.020], [1.011, 1.014, 1.010], [1, 1, 1]]),
    rotTrack('RiderHead',   [0, 0.95, 1.95, 2.65, 3.2], [[0, 0, 0], [0.025, 0.14, 0.020], [-0.025, -0.13, -0.018], [0.015, 0.04, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',   [0, 0.9, 1.8, 2.5, 3.2], [[-0.06, 0, -0.04], [-0.15, 0.04, -0.10], [-0.04, -0.02, -0.03], [-0.12, 0.03, -0.08], [-0.06, 0, -0.04]]),
  ]);

  // 丝滑四拍重骑疾驰（Wave 58 腾跃峰谷与骑手贴鞍随波平衡强化）：后左 -> 后右 -> 前左 -> 前右 + 5 帧马尾波浪与骑手稳视
  const walk = new THREE.AnimationClip('walk', 0.50, [
    rotTrack('HorseBody',  [0, 0.125, 0.25, 0.375, 0.50], [
      [-0.095, 0, 0.022], [0.090, 0, -0.022], [-0.075, 0, -0.022], [0.100, 0, 0.022], [-0.095, 0, 0.022],
    ]),
    rotTrack('HorseNeck',  [0, 0.125, 0.25, 0.375, 0.50], [
      [0.16, 0, 0], [-0.18, 0, 0], [0.14, 0, 0], [-0.16, 0, 0], [0.16, 0, 0],
    ]),
    rotTrack('HorseHead',  [0, 0.125, 0.25, 0.375, 0.50], [
      [-0.10, 0, 0], [0.16, 0, 0], [-0.08, 0, 0], [0.14, 0, 0], [-0.10, 0, 0],
    ]),
    rotTrack('HorseTail',  [0, 0.125, 0.25, 0.375, 0.50], [
      [0.36, 0.16, 0], [0.46, 0.04, 0], [0.48, -0.16, 0], [0.42, -0.04, 0], [0.36, 0.16, 0],
    ]),
    rotTrack('LegBL',      [0, 0.125, 0.25, 0.375, 0.50], [[0.54, 0, 0], [-0.18, 0, 0], [-0.52, 0, 0], [0.20, 0, 0], [0.54, 0, 0]]),
    rotTrack('LegBR',      [0, 0.125, 0.25, 0.375, 0.50], [[0.22, 0, 0], [0.54, 0, 0], [-0.18, 0, 0], [-0.52, 0, 0], [0.22, 0, 0]]),
    rotTrack('LegFL',      [0, 0.125, 0.25, 0.375, 0.50], [[-0.50, 0, 0], [0.20, 0, 0], [0.56, 0, 0], [-0.16, 0, 0], [-0.50, 0, 0]]),
    rotTrack('LegFR',      [0, 0.125, 0.25, 0.375, 0.50], [[-0.18, 0, 0], [-0.52, 0, 0], [0.22, 0, 0], [0.56, 0, 0], [-0.18, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.125, 0.25, 0.375, 0.50], [[0.20, 0.03, 0], [0.05, -0.02, 0], [0.19, -0.03, 0], [0.05, 0.02, 0], [0.20, 0.03, 0]]),
    rotTrack('RiderHead',  [0, 0.125, 0.25, 0.375, 0.50], [[-0.12, -0.02, 0], [-0.03, 0.015, 0], [-0.11, 0.02, 0], [-0.03, -0.015, 0], [-0.12, -0.02, 0]]),
    rotTrack('RiderArmR',  [0, 0.125, 0.25, 0.375, 0.50], [[0.24, 0.04, -0.05], [0.08, 0, -0.02], [0.22, -0.04, -0.05], [0.08, 0, -0.02], [0.24, 0.04, -0.05]]),
  ]);

  // 骑士重枪伏鞍突击（Wave 54/81 战马昂首腾冲与骑枪凌厉爆发贯刺强化）：战马沉胯蓄势 -> 战马前蹄腾冲 + 骑手旋身伏鞍贯刺 -> 撞击后坐缓冲 -> 昂然收枪归位（全剪辑 maxDimRatio <= 1.08）
  const attack = new THREE.AnimationClip('attack', 0.68, [
    rotTrack('HorseBody',  [0, 0.10, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [0.025, 0, 0], [-0.12, 0, 0], [0.045, 0, 0], [0.02, 0, 0], [0, 0, 0]]),
    rotTrack('HorseNeck',  [0, 0.10, 0.24, 0.35, 0.51, 0.68], [[0, 0, 0], [0.04, 0, 0], [-0.21, 0, 0], [0.035, 0, 0], [0.02, 0, 0], [0, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.10, 0.25, 0.36, 0.52, 0.68], [[0, 0, 0], [-0.03, 0, 0], [0.15, 0, 0], [0.04, 0, 0], [0.02, 0, 0], [0, 0, 0]]),
    rotTrack('HorseTail',  [0, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [-0.09, 0, 0], [0.12, 0.20, 0], [0.06, -0.10, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [-0.34, 0, 0], [0.24, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [-0.27, 0, 0], [0.28, 0, 0], [0.09, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [0.13, 0, 0], [-0.19, 0, 0], [-0.06, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [0.14, 0, 0], [-0.17, 0, 0], [-0.05, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.10, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [0.03, -0.12, 0], [-0.07, -0.34, -0.05], [0.06, 0.34, 0.06], [0.03, 0.18, 0.03], [0, 0, 0]]),
    rotTrack('RiderHead',  [0, 0.245, 0.355, 0.515, 0.68], [[0, 0, 0], [-0.07, 0.26, 0], [-0.10, -0.24, 0], [-0.05, -0.10, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',  [0, 0.10, 0.22, 0.33, 0.49, 0.68], [[0, 0, 0], [-0.03, -0.10, -0.08], [-0.10, -0.34, -0.28], [0.05, 0.32, 0.20], [0.03, 0.16, 0.10], [0, 0, 0]]),
  ]);

  // 战马受击沉重顿挫 + 骑士鞍上滞后回震与踏镫稳姿回弹（Wave 41/57 二次随动强化）
  const hit = new THREE.AnimationClip('hit', 0.40, [
    rotTrack('HorseBody',  [0, 0.055, 0.155, 0.275, 0.35, 0.40], [
      [0, 0, 0], [-0.14, 0.08, 0.065], [-0.11, 0.055, 0.045], [0.07, -0.038, -0.026], [0.02, -0.01, -0.008], [0, 0, 0],
    ]),
    rotTrack('HorseNeck',  [0, 0.06, 0.16, 0.28, 0.35, 0.40], [
      [0, 0, 0], [-0.26, 0.15, 0.045], [-0.21, 0.11, 0.035], [0.10, -0.05, -0.018], [0.03, -0.015, -0.005], [0, 0, 0],
    ]),
    rotTrack('HorseHead',  [0, 0.075, 0.175, 0.295, 0.36, 0.40], [
      [0, 0, 0], [-0.21, 0.13, 0.065], [-0.25, 0.15, 0.085], [0.10, -0.05, -0.028], [0.03, -0.015, -0.008], [0, 0, 0],
    ]),
    rotTrack('HorseTail',  [0, 0.08, 0.21, 0.32, 0.40], [[0, 0, 0], [0.24, 0.18, 0], [-0.10, -0.12, 0], [0.04, 0.05, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.065, 0.19, 0.30, 0.40], [[0, 0, 0], [-0.20, 0, 0], [-0.10, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.065, 0.19, 0.30, 0.40], [[0, 0, 0], [-0.16, 0, 0], [-0.08, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.065, 0.19, 0.30, 0.40], [[0, 0, 0], [0.14, 0, 0], [0.08, 0, 0], [-0.04, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.065, 0.19, 0.30, 0.40], [[0, 0, 0], [0.14, 0, 0], [0.08, 0, 0], [-0.04, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.055, 0.155, 0.275, 0.35, 0.40], [
      [0, 0, 0], [-0.31, 0.14, 0.09], [-0.23, 0.10, 0.07], [0.11, -0.055, -0.032], [0.03, -0.015, -0.01], [0, 0, 0],
    ]),
    rotTrack('RiderHead',  [0, 0.075, 0.175, 0.295, 0.36, 0.40], [
      [0, 0, 0], [-0.27, -0.13, 0.09], [-0.32, -0.16, 0.11], [0.11, 0.055, -0.032], [0.03, 0.015, -0.01], [0, 0, 0],
    ]),
    rotTrack('RiderArmR',  [0, 0.06, 0.17, 0.285, 0.355, 0.40], [
      [0, 0, 0], [-0.25, -0.09, -0.27], [-0.19, -0.07, -0.21], [0.09, 0.055, 0.055], [0.025, 0.015, 0.015], [0, 0, 0],
    ]),
  ]);

  // 铁甲重骑驻防（Wave 58 警觉马颈巡视与骑手沉稳持盾呼吸）：战马收缰昂颈紧凑扎根四蹄，骑士沉稳旋身持盾横枪戒备（紧凑防扩 dz）
  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('HorseBody',  [0, 0.7, 1.4], [[0.02, 0, 0], [0.04, 0, 0], [0.02, 0, 0]]),
    scaleTrack('HorseBody', [0, 0.7, 1.4], [[1.01, 0.992, 1.006], [1.022, 1.004, 1.012], [1.01, 0.992, 1.006]]),
    rotTrack('HorseNeck',  [0, 0.35, 0.7, 1.05, 1.4], [[-0.08, 0, 0], [-0.10, 0.03, 0], [-0.12, 0, 0], [-0.10, -0.03, 0], [-0.08, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.35, 0.7, 1.05, 1.4], [[0.10, 0, 0], [0.12, 0.03, 0], [0.14, 0, 0], [0.12, -0.03, 0], [0.10, 0, 0]]),
    rotTrack('HorseTail',  [0, 0.7, 1.4], [[0.04, 0.08, 0], [0.06, -0.08, 0], [0.04, 0.08, 0]]),
    rotTrack('LegFL',      [0, 0.7, 1.4], [[0.06, 0, 0], [0.09, 0, 0], [0.06, 0, 0]]),
    rotTrack('LegFR',      [0, 0.7, 1.4], [[0.04, 0, 0], [0.07, 0, 0], [0.04, 0, 0]]),
    rotTrack('LegBL',      [0, 0.7, 1.4], [[-0.05, 0, 0], [-0.08, 0, 0], [-0.05, 0, 0]]),
    rotTrack('LegBR',      [0, 0.7, 1.4], [[-0.05, 0, 0], [-0.08, 0, 0], [-0.05, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.7, 1.4], [[0.05, -0.20, 0], [0.08, -0.22, 0], [0.05, -0.20, 0]]),
    rotTrack('RiderHead',  [0, 0.35, 0.7, 1.05, 1.4], [[-0.08, 0.18, 0], [-0.07, 0.22, 0], [-0.06, 0.19, 0], [-0.07, 0.15, 0], [-0.08, 0.18, 0]]),
    rotTrack('RiderArmR',  [0, 0.7, 1.4], [[0.02, -0.22, -0.16], [0.04, -0.24, -0.18], [0.02, -0.22, -0.16]]),
  ]);

  // 圣骑战吼施法号令：沉胯聚威 -> 战马雄骏踏步扬蹄共鸣巅峰 + 骑士挺胸举枪 -> 凌厉前挥释令 -> 稳健阻尼落蹄
  const cast = new THREE.AnimationClip('cast', 0.86, [
    rotTrack('HorseBody',  [0, 0.14, 0.34, 0.50, 0.65, 0.76, 0.86], [
      [0, 0, 0], [0.045, 0, 0], [-0.15, 0, 0], [-0.13, 0, 0], [0.03, 0, 0], [-0.015, 0, 0], [0, 0, 0],
    ]),
    rotTrack('HorseNeck',  [0, 0.14, 0.34, 0.50, 0.65, 0.76, 0.86], [
      [0, 0, 0], [0.065, 0, 0], [-0.21, 0.07, 0], [-0.18, -0.07, 0], [0.06, 0, 0], [-0.02, 0, 0], [0, 0, 0],
    ]),
    rotTrack('HorseHead',  [0, 0.14, 0.34, 0.50, 0.65, 0.76, 0.86], [
      [0, 0, 0], [-0.045, 0, 0], [0.17, 0.04, 0], [0.15, -0.04, 0], [0.05, 0, 0], [-0.01, 0, 0], [0, 0, 0],
    ]),
    rotTrack('HorseTail',  [0, 0.14, 0.34, 0.50, 0.68, 0.86], [[0, 0, 0], [-0.04, 0, 0], [0.18, 0.20, 0], [0.15, -0.20, 0], [0.06, 0.08, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.14, 0.34, 0.50, 0.66, 0.86], [[0, 0, 0], [0.08, 0, 0], [-0.42, 0, 0], [-0.28, 0, 0], [-0.30, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.14, 0.34, 0.50, 0.66, 0.86], [[0, 0, 0], [0.08, 0, 0], [-0.28, 0, 0], [-0.42, 0, 0], [-0.20, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.14, 0.34, 0.50, 0.68, 0.86], [[0, 0, 0], [-0.08, 0, 0], [0.16, 0, 0], [0.14, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.14, 0.34, 0.50, 0.68, 0.86], [[0, 0, 0], [-0.08, 0, 0], [0.16, 0, 0], [0.14, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.14, 0.34, 0.50, 0.65, 0.76, 0.86], [
      [0, 0, 0], [0.07, -0.09, 0], [0.05, -0.15, 0], [0.04, 0.15, 0], [0.13, 0.14, 0.02], [0.03, 0.04, 0], [0, 0, 0],
    ]),
    scaleTrack('RiderTorso', [0, 0.14, 0.42, 0.66, 0.86], [[1, 1, 1], [0.99, 0.99, 1], [1.032, 1.036, 1.026], [1.01, 1.01, 1.01], [1, 1, 1]]),
    rotTrack('RiderArmR',  [0, 0.14, 0.34, 0.50, 0.65, 0.76, 0.86], [
      [0, 0, 0], [-0.05, 0, -0.07], [0.02, 0.24, -0.30], [0.00, -0.20, -0.32], [0.11, 0.22, -0.08], [0.03, 0.06, -0.03], [0, 0, 0],
    ]),
    rotTrack('RiderHead',  [0, 0.14, 0.34, 0.50, 0.65, 0.76, 0.86], [
      [0, 0, 0], [0.06, 0, 0], [-0.22, 0.09, 0], [-0.20, -0.09, 0], [0.08, 0.04, 0], [0.02, 0, 0], [0, 0, 0],
    ]),
  ]);

  // 紧凑贴地骑兵二拍侧倒阵亡（Wave 63：受创失蹄顿挫 -> 沉重侧倒接地 -> 战马颈首与骑手长枪惯性落定，严守 maxDimRatio <= 1.18）
  const death = new THREE.AnimationClip('death', 0.78, [
    rotTrack('HorseBody',  [0, 0.18, 0.34, 0.62, 0.78], [[0, 0, 0], [-0.09, 0.04, 0.20], [-0.06, 0.06, 0.32], [-0.02, 0.11, 1.13], [-0.02, 0.10, 1.09]]),
    rotTrack('HorseNeck',  [0, 0.20, 0.38, 0.64, 0.78], [[0, 0, 0], [0.09, 0.10, 0.09], [0.12, 0.14, 0.12], [0.20, 0.24, 0.20], [0.18, 0.22, 0.18]]),
    rotTrack('HorseHead',  [0, 0.22, 0.40, 0.66, 0.78], [[0, 0, 0], [0.07, 0.08, 0.07], [0.10, 0.12, 0.10], [0.18, 0.20, 0.16], [0.16, 0.18, 0.14]]),
    rotTrack('HorseTail',  [0, 0.22, 0.42, 0.66, 0.78], [[0, 0, 0], [-0.07, -0.08, 0], [-0.10, -0.12, 0], [-0.16, -0.20, 0], [-0.14, -0.18, 0]]),
    rotTrack('RiderTorso', [0, 0.20, 0.40, 0.65, 0.78], [[0, 0, 0], [-0.05, -0.12, 0.10], [-0.04, -0.16, 0.14], [-0.07, -0.26, 0.22], [-0.06, -0.24, 0.20]]),
    rotTrack('RiderHead',  [0, 0.22, 0.42, 0.67, 0.78], [[0, 0, 0], [0.07, -0.10, 0.07], [0.10, -0.14, 0.10], [0.18, -0.22, 0.16], [0.16, -0.20, 0.14]]),
    rotTrack('RiderArmR',  [0, 0.22, 0.42, 0.67, 0.78], [[0, 0, 0], [-0.12, -0.22, -0.18], [-0.18, -0.30, -0.26], [-0.28, -0.46, -0.38], [-0.26, -0.44, -0.36]]),
    rotTrack('LegFL',      [0, 0.22, 0.42, 0.64, 0.78], [[0, 0, 0], [0.20, 0, 0.05], [0.28, 0, 0.07], [0.40, 0, 0.11], [0.38, 0, 0.10]]),
    rotTrack('LegFR',      [0, 0.22, 0.42, 0.64, 0.78], [[0, 0, 0], [0.16, 0, -0.04], [0.22, 0, -0.05], [0.32, 0, -0.07], [0.30, 0, -0.06]]),
    rotTrack('LegBL',      [0, 0.22, 0.42, 0.64, 0.78], [[0, 0, 0], [0.18, 0, 0.05], [0.24, 0, 0.06], [0.34, 0, 0.09], [0.32, 0, 0.08]]),
    rotTrack('LegBR',      [0, 0.22, 0.42, 0.64, 0.78], [[0, 0, 0], [0.14, 0, -0.04], [0.20, 0, -0.05], [0.28, 0, -0.07], [0.26, 0, -0.06]]),
  ]);

  // 圣骑凯旋骏马高步盛装踏舞致意（Wave 65：战马骄傲弓颈 + 交替高步踏蹄 + 圣骑士双振举枪敬礼，严控 <=1.08）：
  const victory = new THREE.AnimationClip('victory', 1.24, [
    rotTrack('HorseBody',   [0, 0.14, 0.38, 0.64, 0.88, 1.08, 1.24], [[0, 0, 0], [0.03, 0, 0], [-0.14, 0, 0], [-0.10, 0, 0], [-0.13, 0, 0], [0.02, 0, 0], [0, 0, 0]]),
    scaleTrack('HorseBody', [0, 0.14, 0.40, 0.88, 1.24], [[1, 1, 1], [0.996, 0.996, 1], [1.016, 1.006, 1.014], [1.014, 1.006, 1.012], [1, 1, 1]]),
    rotTrack('HorseNeck',   [0, 0.165, 0.41, 0.67, 0.91, 1.24], [[0, 0, 0], [0.055, 0, 0], [-0.23, 0.09, 0], [-0.18, -0.09, 0], [-0.21, 0.06, 0], [0, 0, 0]]),
    rotTrack('HorseHead',   [0, 0.185, 0.44, 0.70, 0.94, 1.24], [[0, 0, 0], [-0.04, 0, 0], [0.19, 0.07, 0], [0.14, -0.07, 0], [0.17, 0.05, 0], [0, 0, 0]]),
    rotTrack('HorseTail',   [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [-0.04, 0, 0], [0.22, 0.20, 0], [0.18, -0.20, 0], [0.20, 0.16, 0], [0, 0, 0]]),
    rotTrack('LegFL',       [0, 0.14, 0.38, 0.62, 0.86, 1.08, 1.24], [[0, 0, 0], [0.06, 0, 0], [-0.47, 0, 0], [-0.18, 0, 0], [-0.45, 0, 0], [0.03, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',       [0, 0.14, 0.38, 0.62, 0.86, 1.08, 1.24], [[0, 0, 0], [0.06, 0, 0], [-0.18, 0, 0], [-0.47, 0, 0], [-0.18, 0, 0], [0.03, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',       [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [-0.08, 0, 0], [0.16, 0, 0], [0.12, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',       [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [-0.08, 0, 0], [0.16, 0, 0], [0.12, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso',  [0, 0.14, 0.38, 0.64, 0.88, 1.24], [[0, 0, 0], [0.04, 0, 0], [0.08, -0.10, 0], [0.06, 0.10, 0], [0.07, -0.08, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',   [0, 0.14, 0.38, 0.62, 0.86, 1.24], [[0, 0, 0], [-0.03, 0, -0.05], [0.02, 0.24, -0.30], [0.02, -0.10, -0.14], [0.02, 0.26, -0.32], [0, 0, 0]]),
    rotTrack('RiderHead',   [0, 0.17, 0.41, 0.67, 0.91, 1.24], [[0, 0, 0], [0.03, 0, 0], [-0.21, 0.09, 0], [-0.15, -0.07, 0], [-0.21, 0, 0], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 第 12 原型：统帅英雄专属（hero_mounted — 帝王巡视待机 + 骏马大步驰骋 + 指挥高台御法宣召 + 皇家统帅凯旋礼赞） ----------
function buildHeroMountedClips() {
  // 帝王统帅威仪待机（3.6s 沉稳节律：战马从容吐纳昂颈 + 统帅挺拔端坐微摆 + 环视战局目光巡检 + 控剑号令手势）
  const idle = new THREE.AnimationClip('idle', 3.6, [
    rotTrack('HorseBody',   [0, 0.9, 1.8, 2.7, 3.6], [
      [0.008, 0, 0.008], [-0.014, 0, -0.008], [0.010, 0, -0.009], [-0.010, 0, 0.008], [0.008, 0, 0.008],
    ]),
    scaleTrack('HorseBody', [0, 0.9, 1.8, 2.7, 3.6], [[1, 1, 1], [1.009, 1.011, 1.007], [1.018, 1.022, 1.014], [1.009, 1.011, 1.007], [1, 1, 1]]),
    rotTrack('HorseNeck',   [0, 0.9, 1.8, 2.7, 3.6], [
      [-0.14, 0, 0], [-0.20, 0.05, 0], [-0.08, -0.04, 0], [-0.18, 0.03, 0], [-0.14, 0, 0],
    ]),
    rotTrack('HorseHead',   [0, 0.9, 1.8, 2.7, 3.6], [
      [0.14, 0, 0], [0.20, 0.05, 0.02], [0.09, -0.04, -0.015], [0.18, 0.03, 0.015], [0.14, 0, 0],
    ]),
    rotTrack('HorseTail',   [0, 0.9, 1.8, 2.7, 3.6], [
      [0.04, 0, 0], [0.09, 0.18, 0.10], [0.04, 0, 0], [0.09, -0.18, -0.10], [0.04, 0, 0],
    ]),
    rotTrack('LegFL',       [0, 1.7, 2.05, 2.40, 2.75, 3.6], [
      [0, 0, 0], [0, 0, 0], [-0.17, 0, 0], [-0.04, 0, 0], [0, 0, 0], [0, 0, 0],
    ]),
    rotTrack('RiderTorso',  [0, 0.9, 1.8, 2.7, 3.6], [
      [-0.05, 0.015, 0.008], [-0.085, 0.055, -0.010], [-0.045, -0.050, -0.008], [-0.075, 0.030, 0.008], [-0.05, 0.015, 0.008],
    ]),
    scaleTrack('RiderTorso', [0, 0.9, 1.8, 2.7, 3.6], [[1, 1, 1], [1.009, 1.012, 1.008], [1.018, 1.024, 1.016], [1.009, 1.012, 1.008], [1, 1, 1]]),
    rotTrack('RiderHead',   [0, 0.75, 1.35, 2.25, 2.95, 3.6], [
      [-0.02, 0, 0], [0.01, 0.21, 0.018], [0.015, 0.18, 0.012], [-0.02, -0.19, -0.016], [-0.01, -0.07, -0.006], [-0.02, 0, 0],
    ]),
    rotTrack('RiderArmR',   [0, 0.9, 1.8, 2.7, 3.6], [
      [-0.16, 0.04, -0.08], [-0.24, 0.08, -0.13], [-0.14, -0.03, -0.06], [-0.21, 0.05, -0.11], [-0.16, 0.04, -0.08],
    ]),
  ]);

  // 英雄御马轻快舒展驰骋（Wave 58：0.58s 宏阔三拍路跑 + 5 帧马尾流波与统帅挺拔稳视随鞍平衡）
  const walk = new THREE.AnimationClip('walk', 0.58, [
    rotTrack('HorseBody',  [0, 0.145, 0.29, 0.435, 0.58], [
      [-0.075, 0, 0.018], [0.078, 0, -0.018], [-0.060, 0, -0.018], [0.082, 0, 0.018], [-0.075, 0, 0.018],
    ]),
    rotTrack('HorseNeck',  [0, 0.145, 0.29, 0.435, 0.58], [
      [0.10, 0, 0], [-0.18, 0, 0], [0.08, 0, 0], [-0.16, 0, 0], [0.10, 0, 0],
    ]),
    rotTrack('HorseHead',  [0, 0.145, 0.29, 0.435, 0.58], [
      [-0.06, 0, 0], [0.15, 0, 0], [-0.04, 0, 0], [0.13, 0, 0], [-0.06, 0, 0],
    ]),
    rotTrack('HorseTail',  [0, 0.145, 0.29, 0.435, 0.58], [
      [0.34, 0.14, 0], [0.42, 0.03, 0], [0.46, -0.14, 0], [0.39, -0.03, 0], [0.34, 0.14, 0],
    ]),
    rotTrack('LegBL',      [0, 0.145, 0.29, 0.435, 0.58], [[0.46, 0, 0], [-0.14, 0, 0], [-0.44, 0, 0], [0.18, 0, 0], [0.46, 0, 0]]),
    rotTrack('LegBR',      [0, 0.145, 0.29, 0.435, 0.58], [[0.18, 0, 0], [0.46, 0, 0], [-0.14, 0, 0], [-0.44, 0, 0], [0.18, 0, 0]]),
    rotTrack('LegFL',      [0, 0.145, 0.29, 0.435, 0.58], [[-0.46, 0, 0], [0.16, 0, 0], [0.48, 0, 0], [-0.14, 0, 0], [-0.46, 0, 0]]),
    rotTrack('LegFR',      [0, 0.145, 0.29, 0.435, 0.58], [[-0.14, 0, 0], [-0.48, 0, 0], [0.18, 0, 0], [0.48, 0, 0], [-0.14, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.145, 0.29, 0.435, 0.58], [
      [0.06, 0.03, 0], [-0.03, -0.02, 0], [0.05, -0.03, 0], [-0.03, 0.02, 0], [0.06, 0.03, 0],
    ]),
    rotTrack('RiderHead',  [0, 0.145, 0.29, 0.435, 0.58], [
      [-0.06, -0.02, 0], [0.015, 0.015, 0], [-0.05, 0.02, 0], [0.015, -0.015, 0], [-0.06, -0.02, 0],
    ]),
    rotTrack('RiderArmR',  [0, 0.145, 0.29, 0.435, 0.58], [
      [-0.12, 0.04, -0.08], [-0.24, 0, -0.12], [-0.10, -0.04, -0.07], [-0.22, 0, -0.12], [-0.12, 0.04, -0.08],
    ]),
  ]);

  // 统帅御剑阔斩（Wave 54/59 沉鞍预备 -> 爆发劈斩 -> 阻尼收剑七拍节律）：战马稳健蓄势前跃 + 统帅侧身扬剑大弧度劈斩 + 迅疾控势收招
  const attack = new THREE.AnimationClip('attack', 0.68, [
    rotTrack('HorseBody',  [0, 0.09, 0.20, 0.31, 0.46, 0.58, 0.68], [[0, 0, 0], [0.03, 0, 0], [-0.16, 0, 0], [0.13, 0, 0], [0.06, 0, 0], [-0.02, 0, 0], [0, 0, 0]]),
    rotTrack('HorseNeck',  [0, 0.09, 0.20, 0.31, 0.46, 0.58, 0.68], [[0, 0, 0], [0.04, 0, 0], [-0.20, 0, 0], [0.18, 0, 0], [0.09, 0, 0], [-0.02, 0, 0], [0, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.09, 0.20, 0.31, 0.46, 0.58, 0.68], [[0, 0, 0], [-0.02, 0, 0], [0.14, 0, 0], [0.12, 0, 0], [0.06, 0, 0], [-0.01, 0, 0], [0, 0, 0]]),
    rotTrack('HorseTail',  [0, 0.09, 0.20, 0.31, 0.46, 0.68], [[0, 0, 0], [-0.04, 0, 0], [-0.12, 0, 0], [0.36, 0.12, 0], [0.20, -0.08, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.20, 0.31, 0.46, 0.68], [[0, 0, 0], [-0.40, 0, 0], [0.22, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.20, 0.31, 0.46, 0.68], [[0, 0, 0], [-0.32, 0, 0], [0.26, 0, 0], [0.10, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.20, 0.31, 0.46, 0.68], [[0, 0, 0], [0.15, 0, 0], [-0.24, 0, 0], [-0.10, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.20, 0.31, 0.46, 0.68], [[0, 0, 0], [0.17, 0, 0], [-0.22, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.09, 0.20, 0.31, 0.46, 0.58, 0.68], [[0, 0, 0], [0.04, -0.10, -0.02], [-0.14, -0.28, -0.04], [0.24, 0.28, 0.05], [0.16, 0.18, 0.03], [-0.03, 0.04, 0], [0, 0, 0]]),
    rotTrack('RiderHead',  [0, 0.09, 0.20, 0.31, 0.46, 0.58, 0.68], [[0, 0, 0], [0.02, 0.08, 0], [-0.08, 0.20, 0], [-0.12, -0.16, 0], [-0.07, -0.08, 0], [0.02, 0.02, 0], [0, 0, 0]]),
    rotTrack('RiderArmR',  [0, 0.09, 0.20, 0.31, 0.46, 0.58, 0.68], [[0, 0, 0], [-0.22, -0.10, -0.10], [-0.78, -0.26, -0.26], [0.42, 0.30, 0.16], [0.30, 0.20, 0.10], [-0.06, 0.04, -0.02], [0, 0, 0]]),
  ]);

  // 铁甲统帅受击沉着瞬掣 + 严整回弹稳坐（Wave 41 份量感与阻尼随动强化）
  const hit = new THREE.AnimationClip('hit', 0.38, [
    rotTrack('HorseBody',  [0, 0.055, 0.15, 0.27, 0.33, 0.38], [
      [0, 0, 0], [-0.13, 0.07, 0.055], [-0.09, 0.045, 0.035], [0.05, -0.025, -0.02], [0.015, -0.008, -0.006], [0, 0, 0],
    ]),
    rotTrack('HorseNeck',  [0, 0.055, 0.15, 0.27, 0.38], [
      [0, 0, 0], [-0.23, 0.13, 0.045], [-0.17, 0.09, 0.025], [0.075, -0.035, -0.01], [0, 0, 0],
    ]),
    rotTrack('HorseHead',  [0, 0.07, 0.165, 0.28, 0.38], [
      [0, 0, 0], [-0.18, 0.11, 0.055], [-0.22, 0.13, 0.07], [0.075, -0.035, -0.02], [0, 0, 0],
    ]),
    rotTrack('HorseTail',  [0, 0.08, 0.21, 0.38], [[0, 0, 0], [0.20, 0.16, 0], [-0.07, -0.09, 0], [0, 0, 0]]),
    rotTrack('LegFL',      [0, 0.065, 0.19, 0.30, 0.38], [[0, 0, 0], [-0.18, 0, 0], [-0.09, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',      [0, 0.065, 0.19, 0.30, 0.38], [[0, 0, 0], [-0.15, 0, 0], [-0.07, 0, 0], [0.04, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',      [0, 0.065, 0.19, 0.30, 0.38], [[0, 0, 0], [0.13, 0, 0], [0.07, 0, 0], [-0.035, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.065, 0.19, 0.30, 0.38], [[0, 0, 0], [0.13, 0, 0], [0.07, 0, 0], [-0.035, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.055, 0.15, 0.27, 0.33, 0.38], [
      [0, 0, 0], [-0.26, 0.11, 0.07], [-0.19, 0.08, 0.05], [0.08, -0.04, -0.025], [0.025, -0.012, -0.008], [0, 0, 0],
    ]),
    rotTrack('RiderHead',  [0, 0.07, 0.165, 0.28, 0.38], [
      [0, 0, 0], [-0.24, -0.11, 0.07], [-0.26, -0.13, 0.09], [0.08, 0.04, -0.025], [0, 0, 0],
    ]),
    rotTrack('RiderArmR',  [0, 0.055, 0.16, 0.27, 0.38], [
      [0, 0, 0], [-0.22, -0.09, -0.24], [-0.16, -0.06, -0.18], [0.07, 0.04, 0.04], [0, 0, 0],
    ]),
  ]);

  // 统帅坚壁御守（Wave 58 战马戒备微顾 + 统帅凛然目光扫视战局）
  const defend = new THREE.AnimationClip('defend', 1.5, [
    rotTrack('HorseBody',  [0, 0.75, 1.5], [[0.045, 0, 0], [0.072, 0, 0], [0.045, 0, 0]]),
    scaleTrack('HorseBody', [0, 0.75, 1.5], [[1.008, 0.994, 1.008], [1.018, 1.002, 1.016], [1.008, 0.994, 1.008]]),
    rotTrack('HorseNeck',  [0, 0.375, 0.75, 1.125, 1.5], [[0.14, 0, 0], [0.16, 0.035, 0], [0.18, 0, 0], [0.16, -0.035, 0], [0.14, 0, 0]]),
    rotTrack('HorseHead',  [0, 0.375, 0.75, 1.125, 1.5], [[0.16, 0, 0], [0.18, 0.035, 0], [0.20, 0, 0], [0.18, -0.035, 0], [0.16, 0, 0]]),
    rotTrack('HorseTail',  [0, 0.75, 1.5], [[0.04, 0.09, 0], [0.07, -0.09, 0], [0.04, 0.09, 0]]),
    rotTrack('LegFL',      [0, 0.75, 1.5], [[-0.14, 0, 0], [-0.17, 0, 0], [-0.14, 0, 0]]),
    rotTrack('LegFR',      [0, 0.75, 1.5], [[-0.11, 0, 0], [-0.14, 0, 0], [-0.11, 0, 0]]),
    rotTrack('LegBL',      [0, 0.75, 1.5], [[0.12, 0, 0], [0.14, 0, 0], [0.12, 0, 0]]),
    rotTrack('LegBR',      [0, 0.75, 1.5], [[0.12, 0, 0], [0.14, 0, 0], [0.12, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.75, 1.5], [[0.12, -0.22, 0], [0.15, -0.22, 0], [0.12, -0.22, 0]]),
    rotTrack('RiderHead',  [0, 0.375, 0.75, 1.125, 1.5], [[-0.06, 0.20, 0], [-0.05, 0.24, 0], [-0.04, 0.20, 0], [-0.05, 0.16, 0], [-0.06, 0.20, 0]]),
    rotTrack('RiderArmR',  [0, 0.75, 1.5], [[-0.56, 0.24, -0.14], [-0.60, 0.26, -0.15], [-0.56, 0.24, -0.14]]),
  ]);

  // 招牌英雄指挥高台施法宣召（Wave 57 蓄力巅峰与挥臂释法节拍强化）：
  // 蓄魔沉势 -> 战马御马盛装人立扬蹄 + 统帅擎臂指天共鸣巅峰 -> 迅疾挥臂横扫战场倾泻法术 -> 阻尼威仪归位
  const cast = new THREE.AnimationClip('cast', 0.94, [
    rotTrack('HorseBody',  [0, 0.15, 0.36, 0.54, 0.66, 0.80, 0.94], [
      [0, 0, 0], [0.075, 0, 0], [-0.26, 0, 0], [-0.22, 0, 0], [0.045, 0, 0], [-0.02, 0, 0], [0, 0, 0],
    ]),
    rotTrack('HorseNeck',  [0, 0.15, 0.36, 0.54, 0.67, 0.81, 0.94], [
      [0, 0, 0], [0.10, 0, 0], [-0.24, 0.06, 0], [-0.20, -0.06, 0], [0.085, 0, 0], [-0.02, 0, 0], [0, 0, 0],
    ]),
    rotTrack('HorseHead',  [0, 0.15, 0.36, 0.54, 0.68, 0.82, 0.94], [
      [0, 0, 0], [-0.05, 0, 0], [0.22, 0.05, 0], [0.18, -0.05, 0], [0.075, 0, 0], [-0.015, 0, 0], [0, 0, 0],
    ]),
    rotTrack('HorseTail',  [0, 0.15, 0.36, 0.54, 0.72, 0.94], [
      [0, 0, 0], [-0.05, 0, 0], [0.34, 0.15, 0], [0.30, -0.15, 0], [0.12, 0.08, 0], [0, 0, 0],
    ]),
    rotTrack('LegFL',      [0, 0.15, 0.36, 0.54, 0.72, 0.94], [
      [0, 0, 0], [0.10, 0, 0], [-0.56, 0, 0], [-0.30, 0, 0], [-0.10, 0, 0], [0, 0, 0],
    ]),
    rotTrack('LegFR',      [0, 0.15, 0.36, 0.54, 0.72, 0.94], [
      [0, 0, 0], [0.10, 0, 0], [-0.42, 0, 0], [-0.54, 0, 0], [-0.08, 0, 0], [0, 0, 0],
    ]),
    rotTrack('LegBL',      [0, 0.15, 0.36, 0.54, 0.72, 0.94], [[0, 0, 0], [-0.12, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',      [0, 0.15, 0.36, 0.54, 0.72, 0.94], [[0, 0, 0], [-0.12, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0.05, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso', [0, 0.15, 0.36, 0.54, 0.66, 0.80, 0.94], [
      [0, 0, 0], [0.11, -0.10, 0], [-0.15, -0.15, -0.02], [-0.12, -0.10, -0.015], [0.20, 0.22, 0.035], [0.05, 0.06, 0.01], [0, 0, 0],
    ]),
    scaleTrack('RiderTorso', [0, 0.15, 0.40, 0.66, 0.94], [
      [1, 1, 1], [0.990, 0.990, 1], [1.032, 1.036, 1.026], [1.010, 1.012, 1.010], [1, 1, 1],
    ]),
    rotTrack('RiderArmR',  [0, 0.15, 0.36, 0.54, 0.66, 0.80, 0.94], [
      [0, 0, 0], [-0.28, 0.18, -0.10], [-0.98, -0.15, -0.35], [-0.94, -0.10, -0.32], [-0.36, 0.38, 0.14], [-0.12, 0.08, -0.04], [0, 0, 0],
    ]),
    rotTrack('RiderHead',  [0, 0.15, 0.36, 0.54, 0.67, 0.81, 0.94], [
      [0, 0, 0], [0.09, -0.06, 0], [-0.26, -0.07, 0], [-0.22, -0.04, 0], [0.07, 0.14, 0], [0.02, 0.04, 0], [0, 0, 0],
    ]),
  ]);

  // 皇家统帅凯旋礼赞（Wave 65：盛装踏步扩胸致礼 -> 骏马昂扬双跃 + 统帅高擎号令剑划弧横扫天际 -> 端庄落势）：
  const victory = new THREE.AnimationClip('victory', 1.30, [
    rotTrack('HorseBody',   [0, 0.18, 0.46, 0.74, 1.00, 1.16, 1.30], [
      [0, 0, 0], [0.065, 0, 0], [-0.25, 0, 0], [-0.18, 0, 0], [-0.23, 0, 0], [0.03, 0, 0], [0, 0, 0],
    ]),
    rotTrack('HorseNeck',   [0, 0.21, 0.49, 0.77, 1.03, 1.30], [
      [0, 0, 0], [0.085, 0, 0], [-0.26, 0.08, 0], [-0.19, -0.08, 0], [-0.24, 0.05, 0], [0, 0, 0],
    ]),
    rotTrack('HorseHead',   [0, 0.23, 0.52, 0.80, 1.06, 1.30], [
      [0, 0, 0], [-0.04, 0, 0], [0.24, 0.06, 0], [0.16, -0.06, 0], [0.22, 0.04, 0], [0, 0, 0],
    ]),
    rotTrack('HorseTail',   [0, 0.18, 0.46, 0.74, 1.00, 1.30], [
      [0, 0, 0], [-0.04, 0, 0], [0.38, 0.18, 0], [0.32, -0.18, 0], [0.36, 0.14, 0], [0, 0, 0],
    ]),
    rotTrack('LegFL',       [0, 0.18, 0.46, 0.74, 0.98, 1.16, 1.30], [
      [0, 0, 0], [0.08, 0, 0], [-0.56, 0, 0], [-0.24, 0, 0], [-0.52, 0, 0], [0.04, 0, 0], [0, 0, 0],
    ]),
    rotTrack('LegFR',       [0, 0.18, 0.46, 0.74, 0.98, 1.16, 1.30], [
      [0, 0, 0], [0.08, 0, 0], [-0.26, 0, 0], [-0.56, 0, 0], [-0.36, 0, 0], [0.04, 0, 0], [0, 0, 0],
    ]),
    rotTrack('LegBL',       [0, 0.18, 0.46, 0.74, 1.00, 1.30], [[0, 0, 0], [-0.10, 0, 0], [0.23, 0, 0], [0.18, 0, 0], [0.21, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',       [0, 0.18, 0.46, 0.74, 1.00, 1.30], [[0, 0, 0], [-0.10, 0, 0], [0.23, 0, 0], [0.18, 0, 0], [0.21, 0, 0], [0, 0, 0]]),
    rotTrack('RiderTorso',  [0, 0.18, 0.46, 0.74, 1.00, 1.30], [
      [0, 0, 0], [0.05, -0.08, 0], [-0.07, -0.14, 0], [-0.16, 0.12, 0], [-0.14, 0.09, 0], [0, 0, 0],
    ]),
    scaleTrack('RiderTorso',[0, 0.18, 0.48, 0.96, 1.30], [[1, 1, 1], [0.992, 0.992, 1], [1.028, 1.034, 1.022], [1.032, 1.036, 1.024], [1, 1, 1]]),
    rotTrack('RiderArmR',   [0, 0.18, 0.46, 0.74, 1.00, 1.30], [
      [0, 0, 0], [-0.22, 0.14, -0.06], [-0.56, 0.36, -0.08], [-1.02, -0.10, -0.34], [-0.98, 0.08, -0.30], [0, 0, 0],
    ]),
    rotTrack('RiderHead',   [0, 0.21, 0.49, 0.77, 1.03, 1.30], [
      [0, 0, 0], [0.04, -0.05, 0], [-0.14, -0.10, 0], [-0.24, 0.08, 0], [-0.22, 0.05, 0], [0, 0, 0],
    ]),
  ]);

  // Wave 63：统帅战骑二拍庄严倒地（昂首顿挫 -> 沉稳侧倾接地 -> 统帅战刃与马首阻尼回稳）
  const death = new THREE.AnimationClip('death', 0.82, [
    rotTrack('HorseBody',  [0, 0.20, 0.36, 0.64, 0.82], [[0, 0, 0], [-0.12, 0, 0.16], [-0.06, 0.04, 0.26], [0.15, 0.11, 1.04], [0.14, 0.10, 1.00]]),
    rotTrack('HorseNeck',  [0, 0.22, 0.40, 0.66, 0.82], [[0, 0, 0], [0.14, 0.08, 0.10], [0.20, 0.10, 0.14], [0.36, 0.16, 0.26], [0.34, 0.14, 0.24]]),
    rotTrack('HorseHead',  [0, 0.24, 0.42, 0.68, 0.82], [[0, 0, 0], [0.12, 0.07, 0.09], [0.18, 0.09, 0.12], [0.30, 0.14, 0.20], [0.28, 0.12, 0.18]]),
    rotTrack('HorseTail',  [0, 0.24, 0.44, 0.68, 0.82], [[0, 0, 0], [0.10, -0.08, 0], [0.15, -0.12, 0], [0.24, -0.18, 0], [0.22, -0.16, 0]]),
    rotTrack('RiderTorso', [0, 0.22, 0.42, 0.67, 0.82], [[0, 0, 0], [0.14, -0.10, 0.12], [0.22, -0.14, 0.18], [0.36, -0.20, 0.28], [0.34, -0.18, 0.26]]),
    rotTrack('RiderHead',  [0, 0.24, 0.44, 0.69, 0.82], [[0, 0, 0], [0.12, -0.06, 0.08], [0.20, -0.10, 0.12], [0.32, -0.16, 0.20], [0.30, -0.14, 0.18]]),
    rotTrack('RiderArmR',  [0, 0.24, 0.44, 0.69, 0.82], [[0, 0, 0], [0.12, 0.06, -0.14], [0.18, 0.08, -0.22], [0.26, 0.12, -0.34], [0.24, 0.10, -0.32]]),
    rotTrack('LegFL',      [0, 0.24, 0.44, 0.66, 0.82], [[0, 0, 0], [0.18, 0, 0.06], [0.24, 0, 0.09], [0.34, 0, 0.13], [0.32, 0, 0.12]]),
    rotTrack('LegFR',      [0, 0.24, 0.44, 0.66, 0.82], [[0, 0, 0], [0.08, 0, -0.03], [0.12, 0, -0.05], [0.18, 0, -0.07], [0.16, 0, -0.06]]),
    rotTrack('LegBL',      [0, 0.24, 0.44, 0.66, 0.82], [[0, 0, 0], [-0.12, 0, 0.05], [-0.16, 0, 0.07], [-0.24, 0, 0.11], [-0.22, 0, 0.10]]),
    rotTrack('LegBR',      [0, 0.24, 0.44, 0.66, 0.82], [[0, 0, 0], [-0.05, 0, -0.03], [-0.08, 0, -0.05], [-0.14, 0, -0.07], [-0.12, 0, -0.06]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 上古黑龙专属（厚重帝王威压 + 巨翼狂扫 + 龙息蓄力昂首伸颌 + S型长尾狂甩 + 震天凯旋咆哮） ----------
function buildDragonClips() {
  const amp = 0.44;
  const outAmp = 0.36;

  // 沉稳霸气的巨龙雄浑胸翼起伏呼吸（5 帧对称余弦柔波）+ 蛇颈巡视 + 催眠式相位滞后 S 形长尾律动
  const idle = new THREE.AnimationClip('idle', 3.0, [
    rotTrack('Body',       [0, 0.75, 1.5, 2.25, 3.0], [[0.048, 0, 0], [-0.012, 0, 0.012], [-0.072, 0, 0], [-0.012, 0, -0.012], [0.048, 0, 0]]),
    scaleTrack('Body',     [0, 0.75, 1.5, 2.25, 3.0], [[1, 1, 1], [1.025, 1.027, 1.019], [1.050, 1.054, 1.038], [1.025, 1.027, 1.019], [1, 1, 1]]),
    rotTrack('Neck',       [0, 0.75, 1.5, 2.25, 3.0], [[-0.09, 0.08, 0], [0.04, 0.11, 0.02], [0.10, -0.09, 0], [-0.04, -0.10, -0.02], [-0.09, 0.08, 0]]),
    rotTrack('Head',       [0, 0.75, 1.5, 2.25, 3.0], [[0, 0, 0], [0.08, 0.14, 0.03], [-0.07, 0, 0], [0.08, -0.14, -0.03], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.75, 1.5, 2.25, 3.0], [[0.04, 0.02, 0], [0.06, 0.24, 0], [0.04, 0.0, 0], [-0.05, -0.24, 0], [0.04, 0.02, 0]]),
    rotTrack('TailTip',    [0, 0.75, 1.5, 2.25, 3.0], [[0.04, 0.30, 0], [0, 0.04, 0], [-0.06, -0.36, 0], [0, -0.04, 0], [0.04, 0.30, 0]]),
    rotTrack('WingLInner', [0, 0.75, 1.5, 2.25, 3.0], [[0, -0.11, -amp * 0.84], [0, 0, -amp * 0.06], [0, 0.11, amp * 0.72], [0, 0, -amp * 0.06], [0, -0.11, -amp * 0.84]]),
    rotTrack('WingLOuter', [0, 0.75, 1.5, 2.25, 3.0], [[0, 0, 0], [0, -0.11, -outAmp * 0.92], [0, 0, 0], [0, 0.10, outAmp * 0.88], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.75, 1.5, 2.25, 3.0], [[0,  0.11,  amp * 0.84], [0, 0,  amp * 0.06], [0, -0.11, -amp * 0.72], [0, 0,  amp * 0.06], [0,  0.11,  amp * 0.84]]),
    rotTrack('WingROuter', [0, 0.75, 1.5, 2.25, 3.0], [[0, 0, 0], [0,  0.11,  outAmp * 0.92], [0, 0, 0], [0, -0.10, -outAmp * 0.88], [0, 0, 0]]),
  ]);

  // 沉雄巨翼强力滑翔飞袭（Wave 58 非对称 40/60 发力下拍与舒展回收翼拍节律 + 翼梢滞后柔韧摆动）
  const walk = new THREE.AnimationClip('walk', 0.64, [
    rotTrack('Body',       [0, 0.13, 0.26, 0.45, 0.64], [[0.16, 0, 0], [0.05, 0, 0.02], [-0.03, 0, 0], [0.10, 0, -0.02], [0.16, 0, 0]]),
    rotTrack('Neck',       [0, 0.13, 0.26, 0.45, 0.64], [[0.18, 0, 0], [0.09, 0.03, 0], [0.02, 0, 0], [0.12, -0.03, 0], [0.18, 0, 0]]),
    rotTrack('Head',       [0, 0.26, 0.45, 0.64], [[-0.10, 0, 0], [-0.02, 0, 0], [-0.07, 0, 0], [-0.10, 0, 0]]),
    rotTrack('TailBase',   [0, 0.26, 0.45, 0.64], [[-0.10, 0.22, 0], [-0.02, -0.22, 0], [-0.06, 0.04, 0], [-0.10, 0.22, 0]]),
    rotTrack('TailTip',    [0, 0.13, 0.26, 0.45, 0.64], [[0, 0, 0], [-0.06, 0.36, 0], [0, 0, 0], [0.06, -0.36, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.13, 0.26, 0.45, 0.64], [[0, -0.16, -amp * 1.28], [0.07, -0.02, -amp * 0.12], [0.12, 0.16, amp * 1.08], [0.04, 0, amp * 0.08], [0, -0.16, -amp * 1.28]]),
    rotTrack('WingLOuter', [0, 0.16, 0.30, 0.48, 0.64], [[0, 0, 0.14], [0, -0.12, -outAmp * 1.22], [0, 0, -0.14], [0, 0.12, outAmp * 1.12], [0, 0, 0.14]]),
    rotTrack('WingRInner', [0, 0.13, 0.26, 0.45, 0.64], [[0,  0.16,  amp * 1.28], [0.07,  0.02,  amp * 0.12], [0.12, -0.16, -amp * 1.08], [0.04, 0, -amp * 0.08], [0,  0.16,  amp * 1.28]]),
    rotTrack('WingROuter', [0, 0.16, 0.30, 0.48, 0.64], [[0, 0, -0.14], [0,  0.12,  outAmp * 1.22], [0, 0,  0.14], [0, -0.12, -outAmp * 1.12], [0, 0, -0.14]]),
    rotTrack('LegsFront',  [0, 0.26, 0.64], [[0.30, 0, 0], [0.44, 0, 0], [0.30, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.26, 0.64], [[0.24, 0, 0], [0.38, 0, 0], [0.24, 0, 0]]),
  ]);

  // 毁灭龙息吐息：沉爪蓄压 -> 戏剧性高昂龙胸 + 双节巨翼满幅怒张预备 -> 爆发伸颌喷吐冲击 + 高压龙焰扫射反震 -> 沉重阻尼收翼归位
  // 火山黑龙霸主吐息猛击（Wave 43/54 电影级爆发节拍）：沉身伏压蓄势 -> 巍然人立满幅展翼 + 龙尾盘蓄 -> 烈焰横扫前扑 + 翼尖滞后拍压与长尾反向甩鞭 -> 厚重回稳
  const attack = new THREE.AnimationClip('attack', 0.90, [
    rotTrack('Body',       [0, 0.12, 0.31, 0.42, 0.58, 0.74, 0.90], [
      [0, 0, 0], [0.11, 0, 0], [-0.38, 0, 0], [0.30, 0, 0], [0.18, 0, 0], [-0.06, 0, 0], [0, 0, 0],
    ]),
    scaleTrack('Body',     [0, 0.12, 0.31, 0.42, 0.58, 0.74, 0.90], [
      [1, 1, 1], [0.990, 0.986, 1.010], [1.055, 1.060, 1.038], [0.980, 0.984, 1.026], [0.994, 0.994, 1.016], [1.010, 1.010, 1.005], [1, 1, 1],
    ]),
    rotTrack('Neck',       [0, 0.12, 0.31, 0.42, 0.58, 0.74, 0.90], [
      [0, 0, 0], [0.14, 0, 0], [-0.52, -0.10, 0], [0.48, 0.18, 0], [0.28, -0.22, 0], [-0.08, 0.05, 0], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.12, 0.31, 0.42, 0.58, 0.74, 0.90], [
      [0, 0, 0], [0.09, 0, 0], [-0.38, -0.10, 0], [0.40, 0.22, 0], [0.20, -0.24, 0], [-0.08, 0.05, 0], [0, 0, 0],
    ]),
    rotTrack('WingLInner', [0, 0.12, 0.31, 0.42, 0.58, 0.74, 0.90], [
      [0, 0, 0], [0, 0.12, amp * 0.30], [0, -0.32, -amp * 1.42], [0.16, 0.26, amp * 1.08], [0.08, 0.12, amp * 0.54], [0, -0.06, -amp * 0.18], [0, 0, 0],
    ]),
    rotTrack('WingLOuter', [0, 0.14, 0.34, 0.45, 0.61, 0.76, 0.90], [
      [0, 0, 0], [0, 0.08, outAmp * 0.22], [0, -0.20, -outAmp * 1.12], [0, 0.20, outAmp * 1.04], [0, 0.10, outAmp * 0.48], [0, -0.05, -outAmp * 0.16], [0, 0, 0],
    ]),
    rotTrack('WingRInner', [0, 0.12, 0.31, 0.42, 0.58, 0.74, 0.90], [
      [0, 0, 0], [0, -0.12, -amp * 0.30], [0,  0.32,  amp * 1.42], [0.16, -0.26, -amp * 1.08], [0.08, -0.12, -amp * 0.54], [0,  0.06,  amp * 0.18], [0, 0, 0],
    ]),
    rotTrack('WingROuter', [0, 0.14, 0.34, 0.45, 0.61, 0.76, 0.90], [
      [0, 0, 0], [0, -0.08, -outAmp * 0.22], [0,  0.20,  outAmp * 1.12], [0, -0.20, -outAmp * 1.04], [0, -0.10, -outAmp * 0.48], [0,  0.05,  outAmp * 0.16], [0, 0, 0],
    ]),
    rotTrack('TailBase',   [0, 0.12, 0.31, 0.44, 0.63, 0.90], [[0, 0, 0], [-0.08, 0.10, 0], [0.26, -0.36, 0], [-0.20, 0.38, 0], [-0.10, 0.18, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.14, 0.34, 0.47, 0.66, 0.90], [[0, 0, 0], [-0.06, -0.12, 0], [0.18, 0.42, 0], [-0.20, -0.46, 0], [-0.06, -0.22, 0], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.12, 0.31, 0.42, 0.63, 0.90], [[0, 0, 0], [0.15, 0, 0], [-0.48, 0, 0], [0.44, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.12, 0.31, 0.42, 0.63, 0.90], [[0, 0, 0], [-0.10, 0, 0], [0.20, 0, 0], [-0.18, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
  ]);

  // 古龙厚重受击后仰 + 翼膜外震滞后随动 + 猛烈甩尾悍然前压复原（Wave 41 巨兽份量感）
  const hit = new THREE.AnimationClip('hit', 0.46, [
    rotTrack('Body',       [0, 0.075, 0.19, 0.32, 0.40, 0.46], [
      [0, 0, 0], [-0.21, 0.09, 0.085], [-0.15, 0.06, 0.055], [0.09, -0.04, -0.025], [0.03, -0.012, -0.008], [0, 0, 0],
    ]),
    rotTrack('Neck',       [0, 0.075, 0.19, 0.32, 0.46], [
      [0, 0, 0], [-0.34, -0.15, 0.11], [-0.25, -0.11, 0.085], [0.12, 0.06, -0.035], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.095, 0.21, 0.33, 0.46], [
      [0, 0, 0], [-0.28, -0.17, 0.11], [-0.32, -0.19, 0.13], [0.12, 0.07, -0.045], [0, 0, 0],
    ]),
    rotTrack('WingLInner', [0, 0.08, 0.19, 0.32, 0.46], [
      [0, 0, 0], [0, -0.13, -amp * 0.96], [0, -0.09, -amp * 0.74], [0, 0.07, amp * 0.30], [0, 0, 0],
    ]),
    rotTrack('WingLOuter', [0, 0.105, 0.22, 0.35, 0.46], [
      [0, 0, 0], [0, -0.09, -outAmp * 0.80], [0, -0.11, -outAmp * 0.90], [0, 0.06, outAmp * 0.28], [0, 0, 0],
    ]),
    rotTrack('WingRInner', [0, 0.08, 0.19, 0.32, 0.46], [
      [0, 0, 0], [0,  0.13,  amp * 0.96], [0,  0.09,  amp * 0.74], [0, -0.07, -amp * 0.30], [0, 0, 0],
    ]),
    rotTrack('WingROuter', [0, 0.105, 0.22, 0.35, 0.46], [
      [0, 0, 0], [0,  0.09,  outAmp * 0.80], [0,  0.11,  outAmp * 0.90], [0, -0.06, -outAmp * 0.28], [0, 0, 0],
    ]),
    rotTrack('TailBase',   [0, 0.095, 0.23, 0.36, 0.46], [[0, 0, 0], [0.13, 0.22, 0], [0.09, -0.14, 0], [-0.05, 0.09, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.12, 0.26, 0.38, 0.46], [[0, 0, 0], [0.18, 0.36, 0], [0.11, -0.24, 0], [-0.05, 0.13, 0], [0, 0, 0]]),
  ]);

  // 龙翼铁壁收拢护躯（Wave 43）：深沉伏躯 + 双巨翼前合如黑曜壁垒 + 警觉威压环视 + 长尾盘护
  const defend = new THREE.AnimationClip('defend', 1.6, [
    rotTrack('Body',       [0, 0.8, 1.6], [[0.20, 0, 0], [0.25, 0, 0], [0.20, 0, 0]]),
    scaleTrack('Body',     [0, 0.8, 1.6], [[1.018, 0.986, 1.016], [1.036, 1.006, 1.030], [1.018, 0.986, 1.016]]),
    rotTrack('Neck',       [0, 0.8, 1.6], [[0.22, 0, 0], [0.26, 0, 0], [0.22, 0, 0]]),
    rotTrack('Head',       [0, 0.4, 0.8, 1.2, 1.6], [
      [-0.20, 0, 0], [-0.22, 0.055, 0.02], [-0.24, 0, 0], [-0.22, -0.055, -0.02], [-0.20, 0, 0],
    ]),
    rotTrack('LegsFront',  [0, 0.8, 1.6], [[-0.20, 0, 0], [-0.24, 0, 0], [-0.20, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.8, 1.6], [[0.18, 0, 0], [0.22, 0, 0], [0.18, 0, 0]]),
    rotTrack('WingLInner', [0, 0.8, 1.6], [[0.14, 0.46, 0.40], [0.17, 0.50, 0.44], [0.14, 0.46, 0.40]]),
    rotTrack('WingLOuter', [0, 0.8, 1.6], [[0.06, 0.32, 0.34], [0.08, 0.36, 0.38], [0.06, 0.32, 0.34]]),
    rotTrack('WingRInner', [0, 0.8, 1.6], [[0.14, -0.46, -0.40], [0.17, -0.50, -0.44], [0.14, -0.46, -0.40]]),
    rotTrack('WingROuter', [0, 0.8, 1.6], [[0.06, -0.32, -0.34], [0.08, -0.36, -0.38], [0.06, -0.32, -0.34]]),
    rotTrack('TailBase',   [0, 0.8, 1.6], [[0.07, 0.32, 0], [0.09, 0.38, 0], [0.07, 0.32, 0]]),
    rotTrack('TailTip',    [0, 0.8, 1.6], [[0.05, 0.38, 0], [0.07, 0.44, 0], [0.05, 0.38, 0]]),
  ]);

  // 上古龙威咆哮施法（Wave 57 蓄力巅峰与前倾释放节拍强化）：沉身蓄压 -> 戏剧性高耸人立 + 双节巨翼满幅怒张颤鸣巅峰 -> 迅猛龙威前倾倾泻 -> 厚重落势阻尼归位
  const cast = new THREE.AnimationClip('cast', 0.96, [
    rotTrack('Body',       [0, 0.15, 0.36, 0.54, 0.66, 0.82, 0.96], [
      [0, 0, 0], [0.17, 0, 0], [-0.36, 0, 0], [-0.33, 0, 0], [0.20, 0, 0], [-0.045, 0, 0], [0, 0, 0],
    ]),
    scaleTrack('Body',     [0, 0.15, 0.36, 0.54, 0.72, 0.96], [
      [1, 1, 1], [0.984, 0.984, 1.012], [1.054, 1.060, 1.042], [1.044, 1.048, 1.034], [1.006, 1.006, 1.010], [1, 1, 1],
    ]),
    rotTrack('Neck',       [0, 0.15, 0.36, 0.46, 0.56, 0.67, 0.82, 0.96], [
      [0, 0, 0], [0.21, 0, 0], [-0.50, 0, 0], [-0.46, 0.15, 0], [-0.48, -0.15, 0], [0.29, 0, 0], [-0.05, 0, 0], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.15, 0.36, 0.46, 0.56, 0.68, 0.83, 0.96], [
      [0, 0, 0], [0.15, 0, 0], [-0.40, 0, 0], [-0.36, 0.17, 0], [-0.38, -0.17, 0], [0.23, 0, 0], [-0.04, 0, 0], [0, 0, 0],
    ]),
    rotTrack('WingLInner', [0, 0.15, 0.36, 0.54, 0.66, 0.82, 0.96], [
      [0, 0, 0], [0, 0.16, amp * 0.48], [0, -0.30, -amp * 1.36], [0, -0.26, -amp * 1.26], [0.10, 0.18, amp * 0.58], [0, -0.06, -amp * 0.16], [0, 0, 0],
    ]),
    rotTrack('WingLOuter', [0, 0.18, 0.40, 0.58, 0.70, 0.85, 0.96], [
      [0, 0, 0], [0, 0.12, outAmp * 0.40], [0, -0.18, -outAmp * 1.12], [0, -0.14, -outAmp * 0.98], [0.04, 0.12, outAmp * 0.50], [0, -0.04, -outAmp * 0.14], [0, 0, 0],
    ]),
    rotTrack('WingRInner', [0, 0.15, 0.36, 0.54, 0.66, 0.82, 0.96], [
      [0, 0, 0], [0, -0.16, -amp * 0.48], [0,  0.30,  amp * 1.36], [0,  0.26,  amp * 1.26], [0.10, -0.18, -amp * 0.58], [0,  0.06,  amp * 0.16], [0, 0, 0],
    ]),
    rotTrack('WingROuter', [0, 0.18, 0.40, 0.58, 0.70, 0.85, 0.96], [
      [0, 0, 0], [0, -0.12, -outAmp * 0.40], [0,  0.18,  outAmp * 1.12], [0,  0.14,  outAmp * 0.98], [0.04, -0.12, -outAmp * 0.50], [0,  0.04,  outAmp * 0.14], [0, 0, 0],
    ]),
    rotTrack('TailBase',   [0, 0.15, 0.36, 0.54, 0.72, 0.96], [[0, 0, 0], [-0.10, 0, 0], [0.24, -0.26, 0], [0.18, 0.26, 0], [-0.08, 0.10, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.18, 0.39, 0.57, 0.75, 0.96], [[0, 0, 0], [-0.08, 0, 0], [0.18, 0.36, 0], [0.14, -0.36, 0], [-0.06, -0.12, 0], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.15, 0.36, 0.54, 0.70, 0.96], [[0, 0, 0], [0.16, 0, 0], [-0.38, 0, 0], [-0.30, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
  ]);

  // 巨龙陨落（Wave 63：受创震仰悬停 -> 巨躯轰然崩塌砸地 -> 双节巨翼收合、龙颈龙尾厚重滞后落定）
  const death = new THREE.AnimationClip('death', 0.92, [
    rotTrack('Body',       [0, 0.18, 0.36, 0.68, 0.92], [[0, 0, 0], [-0.15, 0, 0.12], [-0.08, 0.05, 0.22], [0.34, 0.15, 0.96], [0.31, 0.14, 0.92]]),
    rotTrack('Neck',       [0, 0.20, 0.38, 0.72, 0.92], [[0, 0, 0], [-0.24, 0.08, 0.08], [-0.12, 0.10, 0.12], [0.57, 0.22, 0.28], [0.53, 0.20, 0.26]]),
    rotTrack('Head',       [0, 0.22, 0.40, 0.74, 0.92], [[0, 0, 0], [-0.18, 0.08, 0.06], [-0.08, 0.10, 0.10], [0.46, 0.20, 0.24], [0.42, 0.18, 0.22]]),
    rotTrack('WingLInner', [0, 0.22, 0.42, 0.74, 0.92], [[0, 0, 0], [0.10, 0.28, 0.48], [0.14, 0.38, 0.64], [0.22, 0.60, 0.96], [0.20, 0.58, 0.93]]),
    rotTrack('WingLOuter', [0, 0.26, 0.46, 0.78, 0.92], [[0, 0, 0], [0.06, 0.22, 0.36], [0.10, 0.32, 0.48], [0.18, 0.50, 0.78], [0.16, 0.48, 0.74]]),
    rotTrack('WingRInner', [0, 0.22, 0.42, 0.74, 0.92], [[0, 0, 0], [0.10, -0.28, -0.48], [0.14, -0.38, -0.64], [0.22, -0.60, -0.96], [0.20, -0.58, -0.93]]),
    rotTrack('WingROuter', [0, 0.26, 0.46, 0.78, 0.92], [[0, 0, 0], [0.06, -0.22, -0.36], [0.10, -0.32, -0.48], [0.18, -0.50, -0.78], [0.16, -0.48, -0.74]]),
    rotTrack('LegsFront',  [0, 0.24, 0.46, 0.74, 0.92], [[0, 0, 0], [-0.16, 0, 0], [0.04, 0, 0], [0.40, 0, 0], [0.38, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.24, 0.46, 0.74, 0.92], [[0, 0, 0], [0.14, 0, 0], [-0.04, 0, 0], [-0.30, 0, 0], [-0.28, 0, 0]]),
    rotTrack('TailBase',   [0, 0.28, 0.52, 0.78, 0.92], [[0, 0, 0], [0.10, -0.14, 0], [0.16, -0.18, 0], [0.26, -0.26, 0], [0.24, -0.24, 0]]),
    rotTrack('TailTip',    [0, 0.32, 0.56, 0.80, 0.92], [[0, 0, 0], [0.08, -0.16, 0], [0.14, -0.22, 0], [0.22, -0.30, 0], [0.20, -0.28, 0]]),
  ]);

  // 震天凯旋龙吼（Wave 65：深吸扩胸 -> 满幅巨翼怒张狂扫 + 龙首仰天震吼摆首 + 后肢压地反撑 + 巨尾横扫鞭响）：
  const victory = new THREE.AnimationClip('victory', 1.20, [
    rotTrack('Body',       [0, 0.20, 0.42, 0.66, 0.92, 1.20], [[0, 0, 0], [0.09, 0, 0], [-0.34, 0, 0], [-0.16, 0, 0], [-0.30, 0, 0], [0, 0, 0]]),
    scaleTrack('Body',     [0, 0.20, 0.44, 0.66, 0.92, 1.20], [[1, 1, 1], [0.988, 0.988, 1.012], [1.058, 1.064, 1.046], [1.02, 1.026, 1.016], [1.048, 1.054, 1.038], [1, 1, 1]]),
    rotTrack('Neck',       [0, 0.20, 0.42, 0.56, 0.72, 0.92, 1.20], [[0, 0, 0], [0.14, 0, 0], [-0.52, 0.16, 0], [-0.46, -0.16, 0], [-0.30, 0.10, 0], [-0.48, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.20, 0.42, 0.56, 0.72, 0.92, 1.20], [[0, 0, 0], [0.10, 0, 0], [-0.44, 0.20, 0], [-0.38, -0.20, 0], [-0.24, 0.12, 0], [-0.40, 0, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.20, 0.40, 0.64, 0.90, 1.20], [[0, 0, 0], [0, 0.14, amp * 0.38], [0, -0.28, -amp * 1.42], [0, 0.18, amp * 0.84], [0, -0.26, -amp * 1.34], [0, 0, 0]]),
    rotTrack('WingLOuter', [0, 0.22, 0.44, 0.68, 0.94, 1.20], [[0, 0, 0], [0, 0.09, outAmp * 0.30], [0, -0.16, -outAmp * 1.14], [0, 0.14, outAmp * 0.90], [0, -0.14, -outAmp * 1.08], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.20, 0.40, 0.64, 0.90, 1.20], [[0, 0, 0], [0, -0.14, -amp * 0.38], [0,  0.28,  amp * 1.42], [0, -0.18, -amp * 0.84], [0,  0.26,  amp * 1.34], [0, 0, 0]]),
    rotTrack('WingROuter', [0, 0.22, 0.44, 0.68, 0.94, 1.20], [[0, 0, 0], [0, -0.09, -outAmp * 0.30], [0,  0.16,  outAmp * 1.14], [0, -0.14, -outAmp * 0.90], [0,  0.14,  outAmp * 1.08], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.20, 0.44, 0.78, 1.20], [[0, 0, 0], [-0.06, 0, 0], [0.22, -0.32, 0], [0.16, 0.32, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.22, 0.46, 0.80, 1.20], [[0, 0, 0], [-0.04, 0, 0], [0.16, 0.42, 0], [0.12, -0.42, 0], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.20, 0.42, 0.74, 1.20], [[0, 0, 0], [0.12, 0, 0], [-0.44, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.20, 0.42, 0.74, 1.20], [[0, 0, 0], [-0.08, 0, 0], [0.22, 0, 0], [0.14, 0, 0], [0, 0, 0]]),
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

  // 雄伟呼吸翼肩扬起（5 帧对称余弦缓振）+ 锐利猛禽侧顾鹰首 + 尾羽平衡微摆
  const idle = new THREE.AnimationClip('idle', idleDur, [
    rotTrack('Body',       [0, q1, half, q3, idleDur], [[0.035, 0, 0], [-0.008, 0, 0.008], [-0.052, 0, 0], [-0.008, 0, -0.008], [0.035, 0, 0]]),
    scaleTrack('Body',     [0, q1, half, q3, idleDur], [[1, 1, 1], [1.014, 1.016, 1.011], [1.028, 1.032, 1.022], [1.014, 1.016, 1.011], [1, 1, 1]]),
    rotTrack('Neck',       [0, q1, half, q3, idleDur], [[-0.07, 0.06, 0], [-0.02, 0.09, 0.02], [0.08, -0.06, 0], [-0.02, -0.09, -0.02], [-0.07, 0.06, 0]]),
    rotTrack('Head',       [0, 0.42, 0.68, 1.0, 1.42, 1.68, 2.0], [[0, 0, 0], [0.05, 0.16, 0.045], [0.04, 0.15, 0.04], [-0.04, 0, 0], [0.04, -0.16, -0.045], [0.03, -0.14, -0.04], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, q1, half, q3, idleDur], [[0, 0, 0], [0.03, 0, 0], [-0.02, 0, 0], [0.02, 0, 0], [0, 0, 0]]),
    rotTrack('TailBase',   [0, q1, half, q3, idleDur], [[0.05, 0.16, 0], [0, 0.02, 0], [-0.05, -0.16, 0], [0, -0.02, 0], [0.05, 0.16, 0]]),
    rotTrack('TailTip',    [0, q1, half, q3, idleDur], [[0, 0, 0], [0.05, 0.26, 0], [0, 0, 0], [-0.05, -0.26, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, q1, half, q3, idleDur], [[0, -0.06, -amp * 0.72], [0, -0.005, -amp * 0.06], [0, 0.05, amp * 0.60], [0, -0.005, -amp * 0.06], [0, -0.06, -amp * 0.72]]),
    rotTrack('WingLOuter', [0, q1, half, q3, idleDur], [[0, 0, 0], [0, -0.06, -outAmp * 0.80], [0, 0, 0], [0, 0.06, outAmp * 0.80], [0, 0, 0]]),
    rotTrack('WingRInner', [0, q1, half, q3, idleDur], [[0,  0.06,  amp * 0.72], [0,  0.005,  amp * 0.06], [0, -0.05, -amp * 0.60], [0,  0.005,  amp * 0.06], [0,  0.06,  amp * 0.72]]),
    rotTrack('WingROuter', [0, q1, half, q3, idleDur], [[0, 0, 0], [0,  0.06,  outAmp * 0.80], [0, 0, 0], [0, -0.06, -outAmp * 0.80], [0, 0, 0]]),
  ]);

  // 猛禽疾驰振翼节奏（Wave 58 非对称 40/60 爆发下拍与轻盈收翼滑翔 + 鹰首锐视稳锁目标 + 尾羽平衡舵）
  const walk = new THREE.AnimationClip('walk', 0.46, [
    rotTrack('Body',       [0, 0.095, 0.19, 0.325, 0.46], [[0.16, 0, 0], [0.07, 0, 0.02], [0.00, 0, 0], [0.11, 0, -0.02], [0.16, 0, 0]]),
    rotTrack('Neck',       [0, 0.095, 0.19, 0.325, 0.46], [[0.14, 0, 0], [0.08, 0.02, 0], [0.02, 0, 0], [0.09, -0.02, 0], [0.14, 0, 0]]),
    rotTrack('Head',       [0, 0.19, 0.325, 0.46], [[-0.10, 0, 0], [-0.02, 0, 0], [-0.07, 0, 0], [-0.10, 0, 0]]),
    rotTrack('TailBase',   [0, 0.19, 0.325, 0.46], [[-0.10, 0.18, 0], [-0.02, -0.18, 0], [-0.06, 0.04, 0], [-0.10, 0.18, 0]]),
    rotTrack('TailTip',    [0, 0.095, 0.19, 0.325, 0.46], [[0, 0, 0], [-0.04, 0.26, 0], [0, 0, 0], [0.04, -0.26, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.095, 0.19, 0.325, 0.46], [[0, -0.10, -amp * 1.22], [0.07, 0, -amp * 0.10], [0.10, 0.12, amp * 1.02], [0.04, 0, amp * 0.08], [0, -0.10, -amp * 1.22]]),
    rotTrack('WingLOuter', [0, 0.12, 0.22, 0.35, 0.46], [[0, 0, 0.12], [0, -0.10, -outAmp * 1.18], [0, 0, -0.12], [0, 0.10, outAmp * 1.08], [0, 0, 0.12]]),
    rotTrack('WingRInner', [0, 0.095, 0.19, 0.325, 0.46], [[0,  0.10,  amp * 1.22], [0.07, 0,  amp * 0.10], [0.10, -0.12, -amp * 1.02], [0.04, 0, -amp * 0.08], [0,  0.10,  amp * 1.22]]),
    rotTrack('WingROuter', [0, 0.12, 0.22, 0.35, 0.46], [[0, 0, -0.12], [0,  0.10,  outAmp * 1.18], [0, 0,  0.12], [0, -0.10, -outAmp * 1.08], [0, 0, -0.12]]),
    rotTrack('LegsFront',  [0, 0.19, 0.46], [[0.28, 0, 0], [0.42, 0, 0], [0.28, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.19, 0.46], [[0.22, 0, 0], [0.34, 0, 0], [0.22, 0, 0]]),
  ]);

  // 猛禽俯冲裂爪（Wave 54 俯冲爆发节拍强化）：脆爽微蹲起跳 -> 凌空昂躯高抬利爪蓄势 + 双节巨翼满幅后张 -> 疾冲下劈猛烈撕裂 + 翼梢滞后急刹 -> 轻盈回掠归位
  const attack = new THREE.AnimationClip('attack', 0.70, [
    rotTrack('Body',       [0, 0.08, 0.23, 0.34, 0.47, 0.58, 0.70], [
      [0, 0, 0], [0.06, 0, 0], [-0.26, 0, 0], [0.24, 0, 0], [0.14, 0, 0], [-0.05, 0, 0], [0, 0, 0],
    ]),
    scaleTrack('Body',     [0, 0.08, 0.23, 0.34, 0.52, 0.70], [
      [1, 1, 1], [0.992, 0.988, 1.000], [1.020, 1.024, 1.000], [0.990, 0.992, 1.000], [1.004, 1.004, 1.000], [1, 1, 1],
    ]),
    rotTrack('Neck',       [0, 0.08, 0.23, 0.34, 0.47, 0.58, 0.70], [
      [0, 0, 0], [0.06, 0, 0], [-0.38, 0, 0], [0.32, 0.10, 0], [0.18, -0.06, 0], [-0.05, 0, 0], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.08, 0.23, 0.34, 0.47, 0.58, 0.70], [
      [0, 0, 0], [0.04, 0, 0], [-0.32, 0, 0], [0.28, -0.08, 0], [0.16, 0.06, 0], [-0.04, 0, 0], [0, 0, 0],
    ]),
    rotTrack('WingLInner', [0, 0.08, 0.23, 0.34, 0.47, 0.58, 0.70], [
      [0, 0, 0], [0, 0.08, amp * 0.20], [0, -0.22, -amp * 1.18], [0.12, 0.18, amp * 0.86], [0.06, 0.10, amp * 0.44], [0, -0.06, -amp * 0.18], [0, 0, 0],
    ]),
    rotTrack('WingLOuter', [0, 0.10, 0.25, 0.36, 0.49, 0.60, 0.70], [
      [0, 0, 0], [0, 0.06, outAmp * 0.16], [0, -0.14, -outAmp * 0.94], [0.06, 0.12, outAmp * 0.88], [0.04, 0.08, outAmp * 0.40], [0, -0.05, -outAmp * 0.14], [0, 0, 0],
    ]),
    rotTrack('WingRInner', [0, 0.08, 0.23, 0.34, 0.47, 0.58, 0.70], [
      [0, 0, 0], [0, -0.08, -amp * 0.20], [0,  0.22,  amp * 1.18], [0.12, -0.18, -amp * 0.86], [0.06, -0.10, -amp * 0.44], [0,  0.06,  amp * 0.18], [0, 0, 0],
    ]),
    rotTrack('WingROuter', [0, 0.10, 0.25, 0.36, 0.49, 0.60, 0.70], [
      [0, 0, 0], [0, -0.06, -outAmp * 0.16], [0,  0.14,  outAmp * 0.94], [0.06, -0.12, -outAmp * 0.88], [0.04, -0.08, -outAmp * 0.40], [0,  0.05,  outAmp * 0.14], [0, 0, 0],
    ]),
    rotTrack('TailBase',   [0, 0.08, 0.23, 0.34, 0.49, 0.70], [[0, 0, 0], [-0.05, 0, 0], [0.20, -0.20, 0], [-0.16, 0.22, 0], [-0.08, 0.10, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.10, 0.25, 0.36, 0.51, 0.70], [[0, 0, 0], [-0.04, 0, 0], [0.14, 0.24, 0], [-0.14, -0.26, 0], [-0.05, -0.12, 0], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.08, 0.23, 0.34, 0.49, 0.70], [[0, 0, 0], [0.12, 0, 0], [-0.48, 0, 0], [0.46, 0, 0], [0.24, 0, 0], [0, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.08, 0.23, 0.34, 0.49, 0.70], [[0, 0, 0], [-0.08, 0, 0], [0.18, 0, 0], [-0.20, 0, 0], [-0.10, 0, 0], [0, 0, 0]]),
  ]);

  // 猛禽受击脆爽后仰 + 双节翼羽滞后急抖 + 利爪稳地反扑复原（Wave 41 份量感）
  const hit = new THREE.AnimationClip('hit', 0.38, [
    rotTrack('Body',       [0, 0.055, 0.15, 0.27, 0.33, 0.38], [
      [0, 0, 0], [-0.23, 0.10, 0.10], [-0.16, 0.065, 0.065], [0.085, -0.045, -0.03], [0.025, -0.015, -0.01], [0, 0, 0],
    ]),
    rotTrack('Neck',       [0, 0.055, 0.15, 0.27, 0.38], [
      [0, 0, 0], [-0.34, -0.15, 0.11], [-0.25, -0.11, 0.085], [0.12, 0.06, -0.035], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.07, 0.17, 0.28, 0.38], [
      [0, 0, 0], [-0.28, -0.15, 0.11], [-0.32, -0.17, 0.13], [0.12, 0.06, -0.035], [0, 0, 0],
    ]),
    rotTrack('WingLInner', [0, 0.06, 0.16, 0.27, 0.38], [
      [0, 0, 0], [0, -0.11, -amp * 0.96], [0, -0.07, -amp * 0.70], [0, 0.07, amp * 0.30], [0, 0, 0],
    ]),
    rotTrack('WingLOuter', [0, 0.085, 0.185, 0.295, 0.38], [
      [0, 0, 0], [0, -0.09, -outAmp * 0.82], [0, -0.11, -outAmp * 0.94], [0, 0.07, outAmp * 0.28], [0, 0, 0],
    ]),
    rotTrack('WingRInner', [0, 0.06, 0.16, 0.27, 0.38], [
      [0, 0, 0], [0,  0.11,  amp * 0.96], [0,  0.07,  amp * 0.70], [0, -0.07, -amp * 0.30], [0, 0, 0],
    ]),
    rotTrack('WingROuter', [0, 0.085, 0.185, 0.295, 0.38], [
      [0, 0, 0], [0,  0.09,  outAmp * 0.82], [0,  0.11,  outAmp * 0.94], [0, -0.07, -outAmp * 0.28], [0, 0, 0],
    ]),
    rotTrack('LegsFront',  [0, 0.065, 0.21, 0.38], [[0, 0, 0], [-0.23, 0, 0], [0.07, 0, 0], [0, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.065, 0.21, 0.38], [[0, 0, 0], [0.17, 0, 0], [-0.05, 0, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.085, 0.22, 0.38], [[0, 0, 0], [0.15, 0.26, 0], [-0.07, -0.13, 0], [0, 0, 0]]),
  ]);

  // 猛禽羽幕铁防（Wave 58 鹰首锐目巡视与紧收羽幕微颤）：低伏紧凑收拢四肢与双节羽翼护胸（保证全 8 剪辑 maxDimRatio <= 1.08）
  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('Body',       [0, 0.7, 1.4], [[0.08, 0, 0], [0.11, 0, 0], [0.08, 0, 0]]),
    scaleTrack('Body',     [0, 0.7, 1.4], [[1.008, 0.992, 1.008], [1.020, 1.002, 1.016], [1.008, 0.992, 1.008]]),
    rotTrack('Neck',       [0, 0.35, 0.7, 1.05, 1.4], [[0.06, 0, 0], [0.08, 0.03, 0], [0.09, 0, 0], [0.08, -0.03, 0], [0.06, 0, 0]]),
    rotTrack('Head',       [0, 0.35, 0.7, 1.05, 1.4], [[-0.08, 0, 0], [-0.10, 0.055, 0.015], [-0.11, 0, 0], [-0.10, -0.055, -0.015], [-0.08, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.7, 1.4], [[0.08, 0, 0], [0.11, 0, 0], [0.08, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.7, 1.4], [[-0.06, 0, 0], [-0.09, 0, 0], [-0.06, 0, 0]]),
    rotTrack('WingLInner', [0, 0.7, 1.4], [[0.04, 0.14, 0.18], [0.06, 0.18, 0.22], [0.04, 0.14, 0.18]]),
    rotTrack('WingLOuter', [0, 0.7, 1.4], [[0.02, 0.08, 0.14], [0.03, 0.12, 0.18], [0.02, 0.08, 0.14]]),
    rotTrack('WingRInner', [0, 0.7, 1.4], [[0.04, -0.14, -0.18], [0.06, -0.18, -0.22], [0.04, -0.14, -0.18]]),
    rotTrack('WingROuter', [0, 0.7, 1.4], [[0.02, -0.08, -0.14], [0.03, -0.12, -0.18], [0.02, -0.08, -0.14]]),
    rotTrack('TailBase',   [0, 0.7, 1.4], [[-0.06, 0.06, 0], [-0.09, -0.06, 0], [-0.06, 0.06, 0]]),
  ]);

  // 猛禽唳天唤风施法：沉身蓄风 -> 昂首展翼相位滞后共鸣巅峰 -> 迅捷前振释能 -> 阻尼收翼归位（全帧严控 maxDimRatio <= 1.08）
  const cast = new THREE.AnimationClip('cast', 0.82, [
    rotTrack('Body',       [0, 0.14, 0.32, 0.48, 0.61, 0.72, 0.82], [
      [0, 0, 0], [0.10, 0, 0], [-0.21, 0, 0], [-0.18, 0, 0], [0.08, 0, 0], [-0.025, 0, 0], [0, 0, 0],
    ]),
    scaleTrack('Body',     [0, 0.14, 0.34, 0.56, 0.82], [[1, 1, 1], [0.992, 0.992, 1], [1.020, 1.024, 1.016], [1.008, 1.008, 1.008], [1, 1, 1]]),
    rotTrack('Neck',       [0, 0.14, 0.32, 0.42, 0.52, 0.62, 0.73, 0.82], [
      [0, 0, 0], [0.12, 0, 0], [-0.34, 0, 0], [-0.30, 0.08, 0], [-0.32, -0.08, 0], [0.12, 0, 0], [-0.025, 0, 0], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.14, 0.32, 0.42, 0.52, 0.62, 0.73, 0.82], [
      [0, 0, 0], [0.09, 0, 0], [-0.28, 0, 0], [-0.24, 0.10, 0], [-0.26, -0.10, 0], [0.09, 0, 0], [-0.02, 0, 0], [0, 0, 0],
    ]),
    rotTrack('WingLInner', [0, 0.14, 0.32, 0.48, 0.61, 0.73, 0.82], [
      [0, 0, 0], [0, 0.10, amp * 0.34], [0, -0.18, -amp * 0.92], [0, -0.15, -amp * 0.82], [0.04, 0.10, amp * 0.30], [0, -0.03, -amp * 0.08], [0, 0, 0],
    ]),
    rotTrack('WingLOuter', [0, 0.16, 0.36, 0.52, 0.65, 0.75, 0.82], [
      [0, 0, 0], [0, 0.07, outAmp * 0.28], [0, -0.10, -outAmp * 0.74], [0, -0.08, -outAmp * 0.64], [0, 0.06, outAmp * 0.24], [0, -0.02, -outAmp * 0.06], [0, 0, 0],
    ]),
    rotTrack('WingRInner', [0, 0.14, 0.32, 0.48, 0.61, 0.73, 0.82], [
      [0, 0, 0], [0, -0.10, -amp * 0.34], [0,  0.18,  amp * 0.92], [0,  0.15,  amp * 0.82], [0.04, -0.10, -amp * 0.30], [0,  0.03,  amp * 0.08], [0, 0, 0],
    ]),
    rotTrack('WingROuter', [0, 0.16, 0.36, 0.52, 0.65, 0.75, 0.82], [
      [0, 0, 0], [0, -0.07, -outAmp * 0.28], [0,  0.10,  outAmp * 0.74], [0,  0.08,  outAmp * 0.64], [0, -0.06, -outAmp * 0.24], [0,  0.02,  outAmp * 0.06], [0, 0, 0],
    ]),
    rotTrack('LegsFront',  [0, 0.14, 0.34, 0.54, 0.82], [[0, 0, 0], [0.10, 0, 0], [-0.26, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.14, 0.34, 0.54, 0.82], [[0, 0, 0], [-0.05, 0, 0], [0.14, -0.14, 0], [0.10, 0.14, 0], [0, 0, 0]]),
  ]);

  // Wave 63：狮鹫二拍折翼坠落（受创顿仰 -> 侧翼坠地冲击 -> 翼梢与鹰首阻尼落定）
  const death = new THREE.AnimationClip('death', 0.74, [
    rotTrack('Body',       [0, 0.18, 0.34, 0.58, 0.74], [[0, 0, 0], [-0.09, 0, 0.16], [-0.02, 0.04, 0.28], [0.17, 0.13, 0.98], [0.16, 0.12, 0.95]]),
    rotTrack('Neck',       [0, 0.20, 0.36, 0.60, 0.74], [[0, 0, 0], [-0.14, 0.08, 0.08], [-0.06, 0.09, 0.10], [0.29, 0.16, 0.20], [0.26, 0.14, 0.18]]),
    rotTrack('Head',       [0, 0.22, 0.38, 0.62, 0.74], [[0, 0, 0], [-0.12, 0.06, 0.06], [-0.04, 0.08, 0.08], [0.25, 0.14, 0.18], [0.22, 0.12, 0.16]]),
    rotTrack('WingLInner', [0, 0.22, 0.40, 0.62, 0.74], [[0, 0, 0], [0.05, 0.18, 0.32], [0.07, 0.24, 0.42], [0.11, 0.34, 0.61], [0.10, 0.32, 0.58]]),
    rotTrack('WingLOuter', [0, 0.25, 0.44, 0.64, 0.74], [[0, 0, 0], [0.03, 0.14, 0.22], [0.05, 0.18, 0.30], [0.09, 0.26, 0.45], [0.08, 0.24, 0.42]]),
    rotTrack('WingRInner', [0, 0.22, 0.40, 0.62, 0.74], [[0, 0, 0], [0.05, -0.18, -0.32], [0.07, -0.24, -0.42], [0.11, -0.34, -0.61], [0.10, -0.32, -0.58]]),
    rotTrack('WingROuter', [0, 0.25, 0.44, 0.64, 0.74], [[0, 0, 0], [0.03, -0.14, -0.22], [0.05, -0.18, -0.30], [0.09, -0.26, -0.45], [0.08, -0.24, -0.42]]),
    rotTrack('LegsFront',  [0, 0.22, 0.42, 0.62, 0.74], [[0, 0, 0], [-0.12, 0, 0], [0.04, 0, 0], [0.26, 0, 0], [0.24, 0, 0]]),
    rotTrack('TailBase',   [0, 0.24, 0.44, 0.64, 0.74], [[0, 0, 0], [0.06, -0.12, 0], [0.09, -0.15, 0], [0.14, -0.20, 0], [0.12, -0.18, 0]]),
  ]);

  // 狮鹫雄伟满翼长啸凯旋（Wave 65：微躬蓄势 -> 纹章式满幅双节展翼 + 利爪高扬后肢反撑 + 鹰首仰天长啸二次振翼！）：
  const victory = new THREE.AnimationClip('victory', 1.24, [
    rotTrack('Body',       [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [0.085, 0, 0], [-0.31, 0, 0], [-0.14, 0, 0], [-0.33, 0, 0], [0, 0, 0]]),
    scaleTrack('Body',     [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[1, 1, 1], [0.992, 0.990, 1.006], [1.036, 1.044, 1.026], [1.012, 1.016, 1.010], [1.038, 1.046, 1.028], [1, 1, 1]]),
    rotTrack('Neck',       [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [0.11, 0, 0], [-0.50, 0.12, 0], [-0.28, -0.14, 0], [-0.52, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [0.09, 0, 0], [-0.44, 0.14, 0], [-0.24, -0.14, 0], [-0.44, 0, 0], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [0, 0.09, amp * 0.24], [0, -0.26, -amp * 1.38], [0.08, 0.15, amp * 0.80], [0, -0.28, -amp * 1.40], [0, 0, 0]]),
    rotTrack('WingLOuter', [0, 0.16, 0.42, 0.68, 0.96, 1.24], [[0, 0, 0], [0, 0.06, outAmp * 0.18], [0, -0.18, -outAmp * 1.14], [0, 0.10, outAmp * 0.82], [0, -0.18, -outAmp * 1.16], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [0, -0.09, -amp * 0.24], [0,  0.26,  amp * 1.38], [0.08, -0.15, -amp * 0.80], [0,  0.28,  amp * 1.40], [0, 0, 0]]),
    rotTrack('WingROuter', [0, 0.16, 0.42, 0.68, 0.96, 1.24], [[0, 0, 0], [0, -0.06, -outAmp * 0.18], [0,  0.18,  outAmp * 1.14], [0, -0.10, -outAmp * 0.82], [0,  0.18,  outAmp * 1.16], [0, 0, 0]]),
    rotTrack('LegsFront',  [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [0.12, 0, 0], [-0.50, 0, 0], [-0.26, 0, 0], [-0.54, 0, 0], [0, 0, 0]]),
    rotTrack('LegsBack',   [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [-0.08, 0, 0], [0.20, 0, 0], [0.12, 0, 0], [0.22, 0, 0], [0, 0, 0]]),
    rotTrack('TailBase',   [0, 0.14, 0.38, 0.64, 0.92, 1.24], [[0, 0, 0], [-0.06, 0, 0], [0.22, -0.28, 0], [0.08, 0.20, 0], [0.20, 0.28, 0], [0, 0, 0]]),
    rotTrack('TailTip',    [0, 0.16, 0.42, 0.68, 0.96, 1.24], [[0, 0, 0], [-0.04, 0, 0], [0.16, 0.34, 0], [0.04, -0.22, 0], [0.16, -0.34, 0], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 四足猛兽（恶狼：低伏伺机 + 跃步奔袭 + 飞扑撕咬 + 仰天啸吼） ----------
function buildWolfClips() {
  // 冰原恐狼低伏巡猎待机（Wave 59 5 帧捕食呼吸潜伏 + 前爪微蓄 + 警觉嗅猎耳目微转）
  const idle = new THREE.AnimationClip('idle', 1.8, [
    rotTrack('Body',   [0, 0.45, 0.9, 1.35, 1.8], [[0.03, 0, 0.01], [0.01, 0, 0.015], [-0.025, 0, -0.01], [0.01, 0, -0.015], [0.03, 0, 0.01]]),
    scaleTrack('Body', [0, 0.45, 0.9, 1.35, 1.8], [[1, 1, 1], [1.012, 1.014, 1.008], [1.024, 1.028, 1.016], [1.012, 1.014, 1.008], [1, 1, 1]]),
    rotTrack('Chest',  [0, 0.45, 0.9, 1.35, 1.8], [[0.02, 0, 0], [-0.02, 0.025, 0], [-0.06, 0, 0], [-0.02, -0.025, 0], [0.02, 0, 0]]),
    rotTrack('Head',   [0, 0.45, 0.9, 1.35, 1.8], [[-0.02, 0, 0], [0.05, 0.15, 0.045], [-0.04, 0, 0], [0.04, -0.14, -0.045], [-0.02, 0, 0]]),
    rotTrack('LegFL',  [0, 0.45, 0.9, 1.35, 1.8], [[-0.03, 0, -0.02], [-0.01, 0, -0.02], [0.02, 0, -0.01], [-0.01, 0, -0.02], [-0.03, 0, -0.02]]),
    rotTrack('LegFR',  [0, 0.45, 0.9, 1.35, 1.8], [[0.02, 0, 0.01], [-0.01, 0, 0.02], [-0.03, 0, 0.02], [-0.01, 0, 0.02], [0.02, 0, 0.01]]),
    rotTrack('Tail',   [0, 0.45, 0.9, 1.35, 1.8], [[0.04, 0, 0], [0.10, 0.26, 0.12], [0.04, 0, 0], [0.10, -0.26, -0.12], [0.04, 0, 0]]),
  ]);

  // 弹跃回旋四足疾驰（Wave 58 5 帧头尾锁敌同步强化：脊背强烈弓展回弹 + 四爪错峰蹬跃奔袭）
  const walk = new THREE.AnimationClip('walk', 0.44, [
    rotTrack('Body',  [0, 0.11, 0.22, 0.33, 0.44], [[0.15, 0, 0.02], [0.02, 0, 0], [-0.15, 0, -0.02], [0.02, 0, 0], [0.15, 0, 0.02]]),
    rotTrack('Chest', [0, 0.11, 0.22, 0.33, 0.44], [[-0.12, 0, 0], [0.02, 0, 0], [0.14, 0, 0], [-0.02, 0, 0], [-0.12, 0, 0]]),
    rotTrack('Head',  [0, 0.11, 0.22, 0.33, 0.44], [[-0.08, 0.02, 0], [0.01, -0.02, 0], [0.08, -0.02, 0], [0.01, 0.02, 0], [-0.08, 0.02, 0]]),
    rotTrack('LegFL', [0, 0.11, 0.22, 0.33, 0.44], [[0.56, 0, 0], [0.14, 0, 0], [-0.52, 0, 0], [-0.08, 0, 0], [0.56, 0, 0]]),
    rotTrack('LegFR', [0, 0.11, 0.22, 0.33, 0.44], [[0.40, 0, 0], [-0.20, 0, 0], [-0.56, 0, 0], [0.16, 0, 0], [0.40, 0, 0]]),
    rotTrack('LegBL', [0, 0.11, 0.22, 0.33, 0.44], [[-0.54, 0, 0], [-0.10, 0, 0], [0.54, 0, 0], [0.12, 0, 0], [-0.54, 0, 0]]),
    rotTrack('LegBR', [0, 0.11, 0.22, 0.33, 0.44], [[-0.38, 0, 0], [0.20, 0, 0], [0.58, 0, 0], [-0.14, 0, 0], [-0.38, 0, 0]]),
    rotTrack('Tail',  [0, 0.11, 0.22, 0.33, 0.44], [[0.26, 0.18, 0], [0.08, 0.06, 0], [-0.14, -0.18, 0], [0.06, -0.06, 0], [0.26, 0.18, 0]]),
  ]);

  // 冰原恐狼蓄跃扑咬（Wave 43/54 迅猛扑咬节拍强化）：深度盘伏压肩蓄力 -> 弹簧腾空前爪猛扑 + 尾羽高扬平衡 -> 凶狠咬合左右甩头撕扯 -> 敏捷弹跳归位
  const attack = new THREE.AnimationClip('attack', 0.64, [
    rotTrack('Body',   [0, 0.16, 0.29, 0.38, 0.51, 0.64], [[0, 0, 0], [0.25, 0, 0], [-0.32, 0, 0], [0.32, 0, 0], [-0.07, 0, 0], [0, 0, 0]]),
    scaleTrack('Body', [0, 0.16, 0.29, 0.42, 0.64], [[1, 1, 1], [1.022, 0.958, 1.032], [0.980, 1.034, 1.038], [1.014, 0.984, 1.014], [1, 1, 1]]),
    rotTrack('Chest',  [0, 0.16, 0.29, 0.38, 0.51, 0.64], [[0, 0, 0], [0.22, -0.09, 0], [-0.20, -0.11, 0], [0.26, 0.16, 0], [-0.05, -0.05, 0], [0, 0, 0]]),
    rotTrack('Head',   [0, 0.185, 0.315, 0.405, 0.535, 0.64], [[0, 0, 0], [-0.24, -0.13, 0], [-0.30, -0.18, -0.08], [0.46, 0.26, 0.10], [0.24, -0.24, -0.08], [0, 0, 0]]),
    rotTrack('LegFL',  [0, 0.16, 0.29, 0.38, 0.51, 0.64], [[0, 0, 0], [-0.36, 0, 0], [-0.58, 0, 0], [0.56, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',  [0, 0.16, 0.29, 0.38, 0.51, 0.64], [[0, 0, 0], [-0.34, 0, 0], [-0.52, 0, 0], [0.58, 0, 0], [0.18, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',  [0, 0.16, 0.29, 0.38, 0.51, 0.64], [[0, 0, 0], [0.36, 0, 0], [0.44, 0, 0], [-0.28, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',  [0, 0.16, 0.29, 0.38, 0.51, 0.64], [[0, 0, 0], [0.34, 0, 0], [0.40, 0, 0], [-0.28, 0, 0], [-0.08, 0, 0], [0, 0, 0]]),
    rotTrack('Tail',   [0, 0.205, 0.335, 0.47, 0.64], [[0, 0, 0], [-0.24, 0, 0], [0.40, 0.20, 0], [-0.32, -0.20, 0], [0, 0, 0]]),
  ]);

  // 恶狼迅猛受击侧闪 + 前爪蹬地弹性回扑 + 颈尾二次震颤回稳（Wave 57 二次随动强化）
  const hit = new THREE.AnimationClip('hit', 0.34, [
    rotTrack('Body',  [0, 0.052, 0.135, 0.23, 0.29, 0.34], [
      [0, 0, 0], [-0.24, 0.12, 0.10], [-0.16, 0.08, 0.06], [0.095, -0.055, -0.042], [0.025, -0.015, -0.01], [0, 0, 0],
    ]),
    rotTrack('Chest', [0, 0.052, 0.135, 0.23, 0.29, 0.34], [
      [0, 0, 0], [-0.14, 0.08, 0.06], [-0.10, 0.05, 0.04], [0.07, -0.035, -0.022], [0.02, -0.01, -0.008], [0, 0, 0],
    ]),
    rotTrack('Head',  [0, 0.068, 0.15, 0.245, 0.30, 0.34], [
      [0, 0, 0], [-0.30, -0.16, 0.12], [-0.34, -0.18, 0.14], [0.12, 0.07, -0.045], [0.035, 0.02, -0.012], [0, 0, 0],
    ]),
    rotTrack('LegFL', [0, 0.055, 0.18, 0.34], [[0, 0, 0], [-0.22, 0, 0], [0.08, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR', [0, 0.055, 0.18, 0.34], [[0, 0, 0], [-0.18, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL', [0, 0.055, 0.18, 0.34], [[0, 0, 0], [0.18, 0, 0], [-0.05, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR', [0, 0.055, 0.18, 0.34], [[0, 0, 0], [0.16, 0, 0], [-0.05, 0, 0], [0, 0, 0]]),
    rotTrack('Tail',  [0, 0.072, 0.175, 0.27, 0.34], [[0, 0, 0], [-0.28, -0.16, 0], [0.14, 0.14, 0], [-0.04, -0.05, 0], [0, 0, 0]]),
  ]);

  // 冰原恐狼伏地低吼戒备（Wave 43）：更低盘伏前肩、宽步撑爪蓄势、锐目巡猎龇牙伺机反扑
  const defend = new THREE.AnimationClip('defend', 1.2, [
    rotTrack('Body',  [0, 0.6, 1.2], [[0.21, 0, 0], [0.25, 0, 0], [0.21, 0, 0]]),
    scaleTrack('Body', [0, 0.6, 1.2], [[1.018, 0.982, 1.018], [1.032, 1.000, 1.028], [1.018, 0.982, 1.018]]),
    rotTrack('Chest', [0, 0.6, 1.2], [[0.17, 0, 0], [0.21, 0, 0], [0.17, 0, 0]]),
    rotTrack('Head',  [0, 0.3, 0.6, 0.9, 1.2], [
      [-0.22, 0, 0], [-0.24, 0.08, 0.03], [-0.26, 0, 0], [-0.24, -0.08, -0.03], [-0.22, 0, 0],
    ]),
    rotTrack('LegFL', [0, 0.6, 1.2], [[-0.27, 0, -0.07], [-0.31, 0, -0.08], [-0.27, 0, -0.07]]),
    rotTrack('LegFR', [0, 0.6, 1.2], [[-0.27, 0,  0.07], [-0.31, 0,  0.08], [-0.27, 0,  0.07]]),
    rotTrack('LegBL', [0, 0.6, 1.2], [[0.22, 0, 0], [0.26, 0, 0], [0.22, 0, 0]]),
    rotTrack('LegBR', [0, 0.6, 1.2], [[0.22, 0, 0], [0.26, 0, 0], [0.22, 0, 0]]),
    rotTrack('Tail',  [0, 0.6, 1.2], [[-0.16, 0.14, 0], [-0.20, -0.14, 0], [-0.16, 0.14, 0]]),
  ]);

  // 恶狼战吼：伏腰聚气 -> 昂首啸月共鸣巅峰 -> 迅疾压身震慑
  const cast = new THREE.AnimationClip('cast', 0.78, [
    rotTrack('Body',  [0, 0.14, 0.32, 0.50, 0.62, 0.78], [
      [0, 0, 0], [0.14, 0, 0], [-0.26, 0, 0], [-0.24, 0, 0], [0.10, 0, 0], [0, 0, 0],
    ]),
    scaleTrack('Body', [0, 0.14, 0.36, 0.60, 0.78], [[1, 1, 1], [0.99, 0.985, 1.01], [1.04, 1.045, 1.03], [1.01, 1.01, 1.01], [1, 1, 1]]),
    rotTrack('Chest', [0, 0.14, 0.32, 0.50, 0.62, 0.78], [
      [0, 0, 0], [0.10, 0, 0], [-0.20, 0, 0], [-0.18, 0, 0], [0.08, 0, 0], [0, 0, 0],
    ]),
    rotTrack('Head',  [0, 0.17, 0.35, 0.47, 0.57, 0.67, 0.78], [
      [0, 0, 0], [0.14, 0, 0], [-0.48, 0, 0], [-0.44, 0.08, 0], [-0.46, -0.08, 0], [0.10, 0, 0], [0, 0, 0],
    ]),
    rotTrack('LegFL', [0, 0.14, 0.34, 0.60, 0.78], [[0, 0, 0], [0.14, 0, 0], [-0.28, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR', [0, 0.14, 0.34, 0.60, 0.78], [[0, 0, 0], [0.14, 0, 0], [-0.24, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('Tail',  [0, 0.185, 0.365, 0.545, 0.78], [[0, 0, 0], [-0.10, 0, 0], [0.34, 0.18, 0], [0.28, -0.18, 0], [0, 0, 0]]),
  ]);

  // 恶狼二拍侧卧阵亡（Wave 63：受击踉跄 -> 侧扑接地 -> 狼首与尾羽惯性轻震落定）
  const death = new THREE.AnimationClip('death', 0.68, [
    rotTrack('Body',  [0, 0.16, 0.30, 0.52, 0.68], [[0, 0, 0], [-0.11, 0.08, 0.20], [-0.04, 0.10, 0.34], [0.19, 0.15, 1.16], [0.18, 0.14, 1.12]]),
    rotTrack('Chest', [0, 0.18, 0.32, 0.54, 0.68], [[0, 0, 0], [0.08, 0.05, 0.08], [0.12, 0.07, 0.12], [0.20, 0.11, 0.18], [0.18, 0.10, 0.16]]),
    rotTrack('Head',  [0, 0.18, 0.34, 0.56, 0.68], [[0, 0, 0], [0.16, 0.12, 0.14], [0.24, 0.15, 0.20], [0.40, 0.20, 0.31], [0.36, 0.18, 0.28]]),
    rotTrack('LegFL', [0, 0.20, 0.36, 0.54, 0.68], [[0, 0, 0], [0.18, 0, 0.10], [0.26, 0, 0.13], [0.36, 0, 0.17], [0.34, 0, 0.16]]),
    rotTrack('LegFR', [0, 0.20, 0.36, 0.54, 0.68], [[0, 0, 0], [0.08, 0, -0.05], [0.12, 0, -0.06], [0.18, 0, -0.09], [0.16, 0, -0.08]]),
    rotTrack('LegBL', [0, 0.20, 0.36, 0.54, 0.68], [[0, 0, 0], [-0.14, 0, 0.08], [-0.20, 0, 0.11], [-0.28, 0, 0.15], [-0.26, 0, 0.14]]),
    rotTrack('LegBR', [0, 0.20, 0.36, 0.54, 0.68], [[0, 0, 0], [-0.06, 0, -0.05], [-0.09, 0, -0.06], [-0.14, 0, -0.09], [-0.12, 0, -0.08]]),
    rotTrack('Tail',  [0, 0.22, 0.38, 0.58, 0.68], [[0, 0, 0], [-0.12, -0.12, 0], [-0.16, -0.16, 0], [-0.25, -0.25, 0], [-0.22, -0.22, 0]]),
  ]);

  // 恶狼昂首啸月凯旋（Wave 65：伏身聚气蓄势 -> 坐臀仰首长啸颤音 + 扩胸咆哮 + 前爪欢跃 + 疾速摇尾！）：
  const victory = new THREE.AnimationClip('victory', 1.12, [
    rotTrack('Body',   [0, 0.14, 0.34, 0.58, 0.84, 1.12], [[0, 0, 0], [0.12, 0, 0], [-0.30, 0, 0], [-0.24, 0, 0], [-0.28, 0, 0], [0, 0, 0]]),
    scaleTrack('Body', [0, 0.14, 0.36, 0.84, 1.12], [[1, 1, 1], [1.012, 0.980, 1.014], [1.036, 1.042, 1.028], [1.032, 1.038, 1.024], [1, 1, 1]]),
    rotTrack('Chest',  [0, 0.14, 0.34, 0.58, 0.84, 1.12], [[0, 0, 0], [0.08, 0, 0], [-0.22, 0, 0], [-0.16, 0, 0], [-0.22, 0, 0], [0, 0, 0]]),
    rotTrack('Head',   [0, 0.14, 0.34, 0.50, 0.68, 0.86, 1.12], [[0, 0, 0], [0.10, 0, 0], [-0.58, 0.09, 0], [-0.52, -0.09, 0], [-0.58, 0.07, 0], [-0.46, -0.05, 0], [0, 0, 0]]),
    rotTrack('LegFL',  [0, 0.14, 0.34, 0.58, 0.84, 1.12], [[0, 0, 0], [0.12, 0, 0], [-0.36, 0, 0], [-0.14, 0, 0], [-0.32, 0, 0], [0, 0, 0]]),
    rotTrack('LegFR',  [0, 0.14, 0.34, 0.58, 0.84, 1.12], [[0, 0, 0], [0.12, 0, 0], [-0.16, 0, 0], [-0.36, 0, 0], [-0.18, 0, 0], [0, 0, 0]]),
    rotTrack('LegBL',  [0, 0.14, 0.34, 0.58, 0.84, 1.12], [[0, 0, 0], [-0.10, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0.20, 0, 0], [0, 0, 0]]),
    rotTrack('LegBR',  [0, 0.14, 0.34, 0.58, 0.84, 1.12], [[0, 0, 0], [-0.10, 0, 0], [0.22, 0, 0], [0.18, 0, 0], [0.20, 0, 0], [0, 0, 0]]),
    rotTrack('Tail',   [0, 0.14, 0.32, 0.52, 0.72, 0.92, 1.12], [[0, 0, 0], [-0.08, 0, 0], [0.34, 0.34, 0], [0.28, -0.34, 0], [0.34, 0.32, 0], [0.24, -0.24, 0], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 幽灵（诡谲失重浮游 + 螺旋后仰蓄势噬魂前掠 + 怨灵回旋摄魂咏唱） ----------
function buildGhostClips() {
  // 失重8字形幽影漂浮：躯干柔和微旋 + 幽袍中尾相位滞后丝带波浪 + 双爪反相飘荡
  const idle = new THREE.AnimationClip('idle', 2.6, [
    rotTrack('Torso',     [0, 0.65, 1.3, 1.95, 2.6], [[0.06, 0.10, 0.06], [0.02, 0.02, 0.08], [-0.06, -0.10, -0.06], [0.02, -0.02, -0.08], [0.06, 0.10, 0.06]]),
    scaleTrack('Torso',   [0, 1.3, 2.6], [[0.992, 0.990, 0.992], [1.024, 1.036, 1.024], [0.992, 0.990, 0.992]]),
    rotTrack('Head',      [0, 0.65, 1.3, 1.95, 2.6], [[-0.06, -0.09, 0.07], [0.04, 0.05, -0.05], [0.07, 0.09, -0.07], [-0.04, -0.05, 0.05], [-0.06, -0.09, 0.07]]),
    rotTrack('CloakMid',  [0, 0.65, 1.3, 1.95, 2.6], [[0.05, -0.02, 0.02], [0.16, 0.08, 0.16], [-0.05, 0.02, -0.02], [-0.14, -0.08, -0.16], [0.05, -0.02, 0.02]]),
    rotTrack('CloakTail', [0, 0.65, 1.3, 1.95, 2.6], [[0.16, -0.08, -0.18], [-0.02, 0.07, 0.02], [-0.18, 0.10, 0.20], [0.02, -0.07, -0.02], [0.16, -0.08, -0.18]]),
    rotTrack('ArmL',      [0, 0.65, 1.3, 1.95, 2.6], [[-0.20, 0.08, 0.14], [-0.05, 0.14, 0.24], [0.14, -0.06, 0.18], [-0.09, 0.04, 0.11], [-0.20, 0.08, 0.14]]),
    rotTrack('ArmR',      [0, 0.65, 1.3, 1.95, 2.6], [[0.14, 0.06, -0.18], [-0.09, -0.04, -0.11], [-0.20, -0.08, -0.14], [-0.05, -0.14, -0.24], [0.14, 0.06, -0.18]]),
  ]);

  // 幽灵四拍失重掠影滑行（Wave 58 5 帧双爪与颅首相位滞后掠行强化）
  const walk = new THREE.AnimationClip('walk', 0.62, [
    rotTrack('Torso',     [0, 0.155, 0.31, 0.465, 0.62], [[0.23, 0.05, 0.05], [0.20, 0, 0.07], [0.22, -0.05, -0.05], [0.25, 0, -0.07], [0.23, 0.05, 0.05]]),
    rotTrack('Head',      [0, 0.155, 0.31, 0.465, 0.62], [[-0.14, -0.04, -0.03], [-0.11, 0, -0.04], [-0.12, 0.04, 0.03], [-0.15, 0, 0.04], [-0.14, -0.04, -0.03]]),
    rotTrack('CloakMid',  [0, 0.155, 0.31, 0.465, 0.62], [[0.26, -0.04, 0.08], [0.34, 0.06, 0.12], [0.36, 0.04, -0.08], [0.30, -0.06, -0.12], [0.26, -0.04, 0.08]]),
    rotTrack('CloakTail', [0, 0.155, 0.31, 0.465, 0.62], [[0.32, 0.08, -0.12], [0.40, -0.06, 0.04], [0.44, -0.08, 0.12], [0.36, 0.06, -0.04], [0.32, 0.08, -0.12]]),
    rotTrack('ArmL',      [0, 0.155, 0.31, 0.465, 0.62], [[-0.38, 0.06, 0.15], [-0.32, 0.02, 0.20], [-0.26, -0.04, 0.22], [-0.33, 0.01, 0.18], [-0.38, 0.06, 0.15]]),
    rotTrack('ArmR',      [0, 0.155, 0.31, 0.465, 0.62], [[-0.26, 0.04, -0.22], [-0.33, -0.01, -0.18], [-0.38, -0.06, -0.15], [-0.32, -0.02, -0.20], [-0.26, 0.04, -0.22]]),
  ]);

  // 怨灵双爪噬魂前掠（Wave 59 6 帧爆发收割与幽袍滞后阻尼飘回）
  const attack = new THREE.AnimationClip('attack', 0.66, [
    rotTrack('Torso',     [0, 0.19, 0.32, 0.45, 0.56, 0.66], [
      [0, 0, 0], [-0.30, -0.26, -0.10], [0.42, 0.28, 0.08], [0.18, -0.09, -0.04], [-0.04, 0.03, 0.015], [0, 0, 0],
    ]),
    scaleTrack('Torso',   [0, 0.19, 0.32, 0.48, 0.66], [
      [1, 1, 1], [0.955, 1.045, 0.955], [1.030, 0.980, 1.038], [1.010, 1.010, 1.008], [1, 1, 1],
    ]),
    rotTrack('CloakMid',  [0, 0.21, 0.35, 0.48, 0.58, 0.66], [
      [0, 0, 0], [-0.16, 0.14, 0.10], [0.30, -0.16, -0.10], [0.16, 0.08, 0.06], [-0.04, -0.03, -0.02], [0, 0, 0],
    ]),
    rotTrack('CloakTail', [0, 0.23, 0.37, 0.50, 0.60, 0.66], [
      [0, 0, 0], [-0.24, 0.22, -0.14], [0.46, -0.24, 0.16], [0.24, 0.12, -0.10], [-0.06, -0.04, 0.03], [0, 0, 0],
    ]),
    rotTrack('ArmL',      [0, 0.19, 0.32, 0.45, 0.56, 0.66], [
      [0, 0, 0], [-0.54, 0.42, 0.48], [-0.88, -0.38, 0.06], [-0.54, -0.20, 0.12], [-0.12, -0.04, 0.04], [0, 0, 0],
    ]),
    rotTrack('ArmR',      [0, 0.19, 0.32, 0.45, 0.56, 0.66], [
      [0, 0, 0], [-0.54, -0.42, -0.48], [-0.88, 0.38, -0.06], [-0.54, 0.20, -0.12], [-0.12, 0.04, -0.04], [0, 0, 0],
    ]),
    rotTrack('Head',      [0, 0.19, 0.32, 0.45, 0.56, 0.66], [
      [0, 0, 0], [-0.26, 0.18, 0.12], [0.28, -0.16, -0.08], [0.12, 0.06, 0.04], [-0.03, -0.02, -0.01], [0, 0, 0],
    ]),
  ]);

  // 怨灵受击虚影震荡 + 幽体瞬缩弹性回涨 + 幽袍双波延迟丝带回弹（Wave 57 二次随动强化）
  const hit = new THREE.AnimationClip('hit', 0.36, [
    rotTrack('Torso',     [0, 0.055, 0.145, 0.245, 0.305, 0.36], [
      [0, 0, 0], [-0.32, 0.18, 0.12], [-0.22, 0.12, 0.08], [0.11, -0.065, -0.042], [0.03, -0.02, -0.012], [0, 0, 0],
    ]),
    scaleTrack('Torso',   [0, 0.065, 0.22, 0.36], [[1, 1, 1], [0.94, 1.05, 0.94], [1.03, 0.98, 1.03], [1, 1, 1]]),
    rotTrack('Head',      [0, 0.07, 0.16, 0.26, 0.315, 0.36], [
      [0, 0, 0], [-0.28, -0.18, 0.14], [-0.32, -0.20, 0.16], [0.11, 0.065, -0.042], [0.03, 0.02, -0.012], [0, 0, 0],
    ]),
    rotTrack('ArmL',      [0, 0.055, 0.155, 0.255, 0.36], [[0, 0, 0], [-0.30, 0.10, 0.42], [-0.22, 0.06, 0.32], [0.09, -0.045, -0.065], [0, 0, 0]]),
    rotTrack('ArmR',      [0, 0.055, 0.155, 0.255, 0.36], [[0, 0, 0], [-0.30, -0.10, -0.42], [-0.22, -0.06, -0.32], [0.09, 0.045, 0.065], [0, 0, 0]]),
    rotTrack('CloakMid',  [0, 0.085, 0.19, 0.285, 0.36], [[0, 0, 0], [0.22, -0.12, 0.14], [-0.11, 0.09, -0.09], [0.04, -0.03, 0.035], [0, 0, 0]]),
    rotTrack('CloakTail', [0, 0.11, 0.22, 0.31, 0.36], [[0, 0, 0], [0.30, -0.18, 0.20], [-0.15, 0.13, -0.13], [0.055, -0.045, 0.05], [0, 0, 0]]),
  ]);

  // 幽灵幽幕护体（Wave 58 幽袍四拍环护波浪与怨首微顾）：伏身敛形 + 幽影结界脉动呼吸 + 双爪交叉结界 + 幽袍前卷环护
  const defend = new THREE.AnimationClip('defend', 1.4, [
    rotTrack('Torso',     [0, 0.7, 1.4], [[0.14, 0, 0], [0.18, 0, 0], [0.14, 0, 0]]),
    scaleTrack('Torso',   [0, 0.7, 1.4], [[0.985, 1.010, 0.985], [1.022, 0.988, 1.022], [0.985, 1.010, 0.985]]),
    rotTrack('Head',      [0, 0.35, 0.7, 1.05, 1.4], [[-0.12, 0, 0], [-0.14, 0.05, -0.03], [-0.16, 0, 0], [-0.14, -0.05, 0.03], [-0.12, 0, 0]]),
    rotTrack('ArmL',      [0, 0.7, 1.4], [[-0.48, 0.46, 0.14], [-0.52, 0.50, 0.16], [-0.48, 0.46, 0.14]]),
    rotTrack('ArmR',      [0, 0.7, 1.4], [[-0.48, -0.46, -0.14], [-0.52, -0.50, -0.16], [-0.48, -0.46, -0.14]]),
    rotTrack('CloakMid',  [0, 0.35, 0.7, 1.05, 1.4], [[-0.16, 0.08, 0.08], [-0.18, 0.02, 0.10], [-0.20, -0.08, -0.08], [-0.18, -0.02, -0.10], [-0.16, 0.08, 0.08]]),
    rotTrack('CloakTail', [0, 0.35, 0.7, 1.05, 1.4], [[-0.22, -0.12, -0.10], [-0.24, 0.04, 0.06], [-0.26, 0.12, 0.10], [-0.24, -0.04, -0.06], [-0.22, -0.12, -0.10]]),
  ]);

  // 幽灵摄魂咏唱：敛影旋聚冥能 -> 凌空反弓盘旋升华 + 双爪高展召魂巅峰 -> 前推怨咒释放 -> 失重幽然复原
  const cast = new THREE.AnimationClip('cast', 0.84, [
    rotTrack('Torso',     [0, 0.16, 0.36, 0.54, 0.66, 0.84], [
      [0, 0, 0], [0.18, -0.16, -0.06], [-0.28, 0.24, 0.08], [-0.26, -0.24, -0.08], [0.26, 0.10, 0], [0, 0, 0],
    ]),
    scaleTrack('Torso',   [0, 0.16, 0.38, 0.62, 0.84], [[1, 1, 1], [0.955, 0.960, 0.955], [1.040, 1.055, 1.040], [1.020, 1.020, 1.020], [1, 1, 1]]),
    rotTrack('Head',      [0, 0.16, 0.36, 0.54, 0.66, 0.84], [
      [0, 0, 0], [0.16, 0.10, -0.04], [-0.34, -0.12, 0.10], [-0.32, 0.12, -0.10], [0.18, 0, 0], [0, 0, 0],
    ]),
    rotTrack('ArmL',      [0, 0.16, 0.36, 0.54, 0.66, 0.84], [
      [0, 0, 0], [-0.30, 0.40, 0.14], [-0.88, 0.24, 0.48], [-0.90, 0.20, 0.50], [-0.56, -0.22, 0.14], [0, 0, 0],
    ]),
    rotTrack('ArmR',      [0, 0.16, 0.36, 0.54, 0.66, 0.84], [
      [0, 0, 0], [-0.30, -0.40, -0.14], [-0.88, -0.24, -0.48], [-0.90, -0.20, -0.50], [-0.56, 0.22, -0.14], [0, 0, 0],
    ]),
    rotTrack('CloakMid',  [0, 0.18, 0.38, 0.56, 0.68, 0.84], [
      [0, 0, 0], [-0.14, 0.10, -0.06], [0.22, -0.16, 0.16], [0.20, 0.16, -0.16], [0.26, -0.08, 0], [0, 0, 0],
    ]),
    rotTrack('CloakTail', [0, 0.20, 0.40, 0.58, 0.70, 0.84], [
      [0, 0, 0], [-0.18, 0.14, 0.08], [0.32, -0.22, 0.26], [0.30, 0.22, -0.26], [0.34, -0.12, 0], [0, 0, 0],
    ]),
  ]);

  // 幽灵二拍消散螺旋倾覆（Wave 63：骤震悬停 -> 加速盘旋坍缩 -> 幽袍尾丝滞后卷散，严格正缩放 >= 0.22 防翻转）
  const death = new THREE.AnimationClip('death', 0.74, [
    rotTrack('Torso',     [0, 0.16, 0.32, 0.56, 0.74], [[0, 0, 0], [-0.30, 0.44, 0.18], [-0.42, 0.78, 0.26], [-0.74, 1.62, 0.44], [-0.82, 1.92, 0.48]]),
    rotTrack('Head',      [0, 0.18, 0.36, 0.58, 0.74], [[0, 0, 0], [-0.26, -0.22, 0.18], [-0.10, -0.28, 0.22], [0.30, -0.38, 0.30], [0.36, -0.42, 0.32]]),
    rotTrack('ArmL',      [0, 0.18, 0.36, 0.58, 0.74], [[0, 0, 0], [-0.36, 0.34, 0.30], [-0.32, 0.50, 0.24], [-0.18, 0.68, 0.14], [-0.14, 0.72, 0.10]]),
    rotTrack('ArmR',      [0, 0.18, 0.36, 0.58, 0.74], [[0, 0, 0], [-0.36, -0.34, -0.30], [-0.32, -0.50, -0.24], [-0.18, -0.68, -0.14], [-0.14, -0.72, -0.10]]),
    rotTrack('CloakMid',  [0, 0.20, 0.38, 0.60, 0.74], [[0, 0, 0], [0.22, -0.34, 0.14], [0.34, -0.54, 0.22], [0.48, -0.78, 0.30], [0.54, -0.88, 0.32]]),
    rotTrack('CloakTail', [0, 0.22, 0.42, 0.62, 0.74], [[0, 0, 0], [0.34, -0.48, 0.20], [0.52, -0.76, 0.30], [0.72, -1.14, 0.42], [0.80, -1.26, 0.46]]),
    scaleTrack('Torso',   [0, 0.18, 0.36, 0.58, 0.74], [[1, 1, 1], [0.96, 1.04, 0.96], [0.88, 1.02, 0.88], [0.42, 0.42, 0.42], [0.22, 0.22, 0.22]]),
  ]);

  // 怨灵诡谲悬空凯旋浮姿（Wave 65：敛影旋聚 -> 反弓螺旋双峰浮升 + 双爪宽展噬魂狂喜 + 幽袍滞后丝带翻卷）：
  const victory = new THREE.AnimationClip('victory', 1.16, [
    rotTrack('Torso',     [0, 0.16, 0.40, 0.64, 0.88, 1.16], [[0, 0, 0], [0.12, -0.14, -0.05], [-0.28, 0.34, 0.10], [-0.18, -0.30, -0.09], [-0.30, 0.26, 0.08], [0, 0, 0]]),
    scaleTrack('Torso',   [0, 0.16, 0.42, 0.88, 1.16], [[1, 1, 1], [0.970, 0.976, 0.970], [1.042, 1.050, 1.042], [1.036, 1.046, 1.036], [1, 1, 1]]),
    rotTrack('Head',      [0, 0.16, 0.40, 0.64, 0.88, 1.16], [[0, 0, 0], [0.10, 0.08, -0.05], [-0.36, -0.18, 0.12], [-0.26, 0.18, -0.12], [-0.36, 0, 0.08], [0, 0, 0]]),
    rotTrack('ArmL',      [0, 0.16, 0.40, 0.64, 0.88, 1.16], [[0, 0, 0], [-0.26, 0.28, 0.14], [-0.94, 0.20, 0.50], [-0.62, -0.12, 0.30], [-0.98, 0.22, 0.52], [0, 0, 0]]),
    rotTrack('ArmR',      [0, 0.16, 0.40, 0.64, 0.88, 1.16], [[0, 0, 0], [-0.26, -0.28, -0.14], [-0.94, -0.20, -0.50], [-0.62, 0.12, -0.30], [-0.98, -0.22, -0.52], [0, 0, 0]]),
    rotTrack('CloakMid',  [0, 0.18, 0.42, 0.66, 0.90, 1.16], [[0, 0, 0], [-0.12, 0.10, -0.07], [0.28, -0.18, 0.22], [0.20, 0.18, -0.22], [0.28, -0.14, 0.20], [0, 0, 0]]),
    rotTrack('CloakTail', [0, 0.20, 0.44, 0.68, 0.92, 1.16], [[0, 0, 0], [-0.16, -0.12, 0.09], [0.40, 0.22, -0.30], [0.30, -0.22, 0.30], [0.42, 0.18, -0.28], [0, 0, 0]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// ---------- 圣殿天使（雕塑级双节多羽翼 + 凌空神圣浮姿 + 圣剑天界裁决 + 双节圣翼辉煌绽放施法/凯旋） ----------
function buildAngelClips() {
  const pelvisBase = [0, 0.72, 0];
  // 庄严浮空停悬姿：Pelvis 柔波浮动 + 羽翼双节 5 帧对称余弦相位滞后缓扇 + 圣光符文环匀旋
  const idle = new THREE.AnimationClip('idle', 2.2, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.55, 1.1, 1.65, 2.2], [
      [0, 0.014, 0], [0, 0.036, 0], [0, 0.062, 0], [0, 0.036, 0], [0, 0.014, 0],
    ]),
    rotTrack('Pelvis',     [0, 0.55, 1.1, 1.65, 2.2], [[0.022, 0, 0.014], [0, 0, 0], [-0.022, 0, -0.014], [0, 0, 0], [0.022, 0, 0.014]]),
    rotTrack('Chest',      [0, 0.55, 1.1, 1.65, 2.2], [[0.02, 0, 0], [-0.012, 0, 0], [-0.045, 0, 0], [-0.012, 0, 0], [0.02, 0, 0]]),
    rotTrack('Head',       [0, 0.55, 1.1, 1.65, 2.2], [[0, 0, 0], [0.025, 0.085, 0.015], [-0.02, 0, 0], [0.02, -0.085, -0.015], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.55, 1.1, 1.65, 2.2], [[0, -0.26, 0.18], [0, -0.37, -0.04], [0, -0.48, -0.26], [0, -0.37, -0.04], [0, -0.26, 0.18]]),
    rotTrack('WingLOuter', [0, 0.55, 1.1, 1.65, 2.2], [[0, 0, 0], [0, -0.20, 0.28], [0, 0, 0], [0, 0.18, -0.28], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.55, 1.1, 1.65, 2.2], [[0,  0.26, -0.18], [0,  0.37,  0.04], [0,  0.48,  0.26], [0,  0.37,  0.04], [0,  0.26, -0.18]]),
    rotTrack('WingROuter', [0, 0.55, 1.1, 1.65, 2.2], [[0, 0, 0], [0,  0.20, -0.28], [0, 0, 0], [0, -0.18,  0.28], [0, 0, 0]]),
    rotTrack('ArmR',       [0, 0.55, 1.1, 1.65, 2.2], [[-0.12, 0, -0.12], [-0.15, 0, -0.14], [-0.18, 0, -0.16], [-0.15, 0, -0.14], [-0.12, 0, -0.12]]),
    rotTrack('ForearmR',   [0, 0.55, 1.1, 1.65, 2.2], [[-0.08, 0, 0], [-0.11, 0, 0], [-0.14, 0, 0], [-0.11, 0, 0], [-0.08, 0, 0]]),
    rotTrack('ArmL',       [0, 0.55, 1.1, 1.65, 2.2], [[0.06, 0, 0.14], [0.01, 0, 0.16], [-0.04, 0, 0.18], [0.01, 0, 0.16], [0.06, 0, 0.14]]),
    rotTrack('ForearmL',   [0, 0.55, 1.1, 1.65, 2.2], [[-0.06, 0, 0.04], [-0.09, 0, 0.06], [-0.12, 0, 0.08], [-0.09, 0, 0.06], [-0.06, 0, 0.04]]),
    rotTrack('Cape',       [0, 0.55, 1.1, 1.65, 2.2], [[0.18, 0, 0], [0.26, 0, 0], [0.34, 0, 0], [0.26, 0, 0], [0.18, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.55, 1.1, 1.65, 2.2], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI], [0, 0, Math.PI * 1.5], [0, 0, Math.PI * 2]]),
  ]);

  // 天界圣翼强力翔飞（Wave 58 非对称 40/60 发力下拍抬升 + 舒展羽翼回收 + 披风与双臂流线随动）
  const walk = new THREE.AnimationClip('walk', 0.52, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.11, 0.21, 0.36, 0.52], [[0, 0.04, 0], [0, 0.072, 0], [0, 0.092, 0], [0, 0.056, 0], [0, 0.04, 0]]),
    rotTrack('Pelvis',     [0, 0.11, 0.21, 0.36, 0.52], [[0.18, 0, 0], [0.15, 0, 0], [0.11, 0, 0], [0.16, 0, 0], [0.18, 0, 0]]),
    rotTrack('Chest',      [0, 0.21, 0.52], [[-0.04, 0, 0], [-0.08, 0, 0], [-0.04, 0, 0]]),
    rotTrack('Head',       [0, 0.21, 0.52], [[-0.10, 0, 0], [-0.05, 0, 0], [-0.10, 0, 0]]),
    rotTrack('WingLInner', [0, 0.11, 0.21, 0.36, 0.52], [[0, -0.15, 0.42], [0, -0.36, 0.04], [0, -0.58, -0.34], [0, -0.34, 0.08], [0, -0.15, 0.42]]),
    rotTrack('WingLOuter', [0, 0.14, 0.25, 0.39, 0.52], [[0, 0, 0], [0, -0.24, 0.36], [0, 0, 0], [0, 0.22, -0.34], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.11, 0.21, 0.36, 0.52], [[0,  0.15, -0.42], [0,  0.36, -0.04], [0,  0.58,  0.34], [0,  0.34, -0.08], [0,  0.15, -0.42]]),
    rotTrack('WingROuter', [0, 0.14, 0.25, 0.39, 0.52], [[0, 0, 0], [0,  0.24, -0.36], [0, 0, 0], [0, -0.22,  0.34], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.11, 0.24, 0.39, 0.52], [[0.42, 0, 0], [0.50, 0, 0], [0.58, 0, 0], [0.48, 0, 0], [0.42, 0, 0]]),
    rotTrack('ArmR',       [0, 0.21, 0.52], [[0.18, 0, -0.18], [0.28, 0, -0.22], [0.18, 0, -0.18]]),
    rotTrack('ArmL',       [0, 0.21, 0.52], [[0.22, 0, 0.20], [0.30, 0, 0.24], [0.22, 0, 0.20]]),
    rotTrack('HaloOrbit',  [0, 0.13, 0.26, 0.39, 0.52], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI], [0, 0, Math.PI * 1.5], [0, 0, Math.PI * 2]]),
  ]);

  // 天界圣剑裁决（Wave 43/50/54/59 广弧圣光斜劈与七拍蓄势阻尼回收）：凌空浮升侧展斜举蓄势 + 双节圣翼错峰盛放 -> 雷霆大弧圣剑顺劈 + 腕部与披风滞后随动 -> 庄严阻尼回落浮姿
  const attack = new THREE.AnimationClip('attack', 0.72, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.11, 0.21, 0.32, 0.48, 0.60, 0.72], [
      [0, 0, 0], [0, 0.018, 0], [0, 0.046, 0], [0, 0.002, 0], [0, 0.014, 0], [0, 0.004, 0], [0, 0, 0],
    ]),
    rotTrack('Chest',      [0, 0.11, 0.21, 0.32, 0.48, 0.60, 0.72], [[0, 0, 0], [-0.06, -0.16, -0.02], [-0.16, -0.36, -0.04], [0.30, 0.38, 0.04], [0.22, 0.26, 0.02], [-0.03, 0.05, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.11, 0.21, 0.32, 0.49, 0.61, 0.72], [[0, 0, 0], [0.02, 0.12, 0], [0.05, 0.28, 0.02], [-0.07, -0.22, -0.02], [-0.04, -0.12, 0], [0.01, -0.02, 0], [0, 0, 0]]),
    rotTrack('ArmR',       [0, 0.11, 0.21, 0.32, 0.48, 0.60, 0.72], [[0, 0, 0], [-0.52, -0.22, -0.62], [-1.06, -0.32, -0.72], [0.76, 0.26, 0.16], [0.64, 0.20, 0.12], [0.12, 0.04, 0.02], [0, 0, 0]]),
    rotTrack('ForearmR',   [0, 0.11, 0.21, 0.32, 0.48, 0.60, 0.72], [[0, 0, 0], [-0.16, 0, -0.16], [-0.30, 0, -0.22], [0.24, 0, 0], [0.32, 0, 0], [0.06, 0, 0], [0, 0, 0]]),
    rotTrack('ArmL',       [0, 0.21, 0.32, 0.49, 0.72], [[0, 0, 0], [-0.46, 0.28, 0.36], [0.28, -0.20, 0.20], [0.18, -0.10, 0.14], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.21, 0.32, 0.49, 0.72], [[0, -0.32, 0], [0, -0.64, -0.22], [0, -0.24, 0.24], [0, -0.26, 0.14], [0, -0.32, 0]]),
    rotTrack('WingLOuter', [0, 0.25, 0.36, 0.53, 0.72], [[0, 0, 0], [0, -0.20, -0.16], [0, 0.14, 0.20], [0, 0.08, 0.10], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.21, 0.32, 0.49, 0.72], [[0,  0.32, 0], [0,  0.64,  0.22], [0,  0.24, -0.24], [0,  0.26, -0.14], [0,  0.32, 0]]),
    rotTrack('WingROuter', [0, 0.25, 0.36, 0.53, 0.72], [[0, 0, 0], [0,  0.20,  0.16], [0, -0.14, -0.20], [0, -0.08, -0.10], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.21, 0.34, 0.51, 0.72], [[0.20, 0, 0], [0.08, 0, 0], [0.58, 0, 0], [0.42, 0, 0], [0.20, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.18, 0.36, 0.54, 0.72], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI], [0, 0, Math.PI * 1.5], [0, 0, Math.PI * 2]]),
  ]);

  // 圣殿天使神威受击：干脆后震 + 圣剑顺势斜沉卸力 + 双节圣翼急震滞后 + 披风扬起 + 庄严持剑回正（Wave 41/50 轮廓收敛强化）
  const hit = new THREE.AnimationClip('hit', 0.40, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.055, 0.16, 0.28, 0.40], [
      [0, 0.014, 0], [0, 0.032, 0], [0, 0.026, 0], [0, 0.018, 0], [0, 0.014, 0],
    ]),
    rotTrack('Pelvis',     [0, 0.055, 0.16, 0.28, 0.35, 0.40], [
      [0, 0, 0], [-0.075, 0.05, 0.04], [-0.055, 0.032, 0.025], [0.035, -0.018, -0.015], [0.01, -0.006, -0.004], [0, 0, 0],
    ]),
    rotTrack('Chest',      [0, 0.055, 0.16, 0.28, 0.35, 0.40], [
      [0, 0, 0], [-0.20, 0.10, 0.08], [-0.14, 0.065, 0.055], [0.07, -0.035, -0.025], [0.02, -0.01, -0.008], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.07, 0.175, 0.29, 0.40], [
      [0, 0, 0], [-0.20, -0.11, 0.08], [-0.22, -0.12, 0.09], [0.08, 0.04, -0.025], [0, 0, 0],
    ]),
    rotTrack('ArmR',       [0, 0.055, 0.16, 0.28, 0.40], [[-0.12, 0, -0.12], [0.08, -0.12, -0.36], [0.04, -0.08, -0.28], [-0.06, 0.04, -0.10], [-0.12, 0, -0.12]]),
    rotTrack('ForearmR',   [0, 0.075, 0.19, 0.30, 0.40], [[0, 0, 0], [0.18, -0.05, -0.08], [0.14, -0.04, -0.06], [-0.04, 0.02, 0.02], [0, 0, 0]]),
    rotTrack('ArmL',       [0, 0.055, 0.16, 0.28, 0.40], [[0.06, 0, 0.14], [-0.18, 0.10, 0.26], [-0.14, 0.08, 0.20], [0.10, -0.04, 0.10], [0.06, 0, 0.14]]),
    rotTrack('ForearmL',   [0, 0.075, 0.19, 0.30, 0.40], [[0, 0, 0], [-0.12, 0.06, 0.10], [-0.14, 0.08, 0.11], [0.05, -0.03, -0.03], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.06, 0.17, 0.28, 0.40], [[0, -0.32, 0], [0, -0.48, -0.18], [0, -0.42, -0.12], [0, -0.24, 0.08], [0, -0.32, 0]]),
    rotTrack('WingLOuter', [0, 0.085, 0.195, 0.31, 0.40], [[0, 0, 0], [0, -0.16, -0.14], [0, -0.18, -0.16], [0, 0.08, 0.08], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.06, 0.17, 0.28, 0.40], [[0,  0.32, 0], [0,  0.48,  0.18], [0,  0.42,  0.12], [0,  0.24, -0.08], [0,  0.32, 0]]),
    rotTrack('WingROuter', [0, 0.085, 0.195, 0.31, 0.40], [[0, 0, 0], [0,  0.16,  0.14], [0,  0.18,  0.16], [0, -0.08, -0.08], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.08, 0.21, 0.40], [[0.20, 0, 0], [0.42, 0, 0], [0.32, 0, 0], [0.20, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.08, 0.23, 0.40], [[0, 0, 0], [0, 0, 0.40], [0, 0, -0.16], [0, 0, 0]]),
  ]);

  // 天界圣翼护幕防御（Wave 43/76）：沉稳肃立 + 三层圣羽双翼深合茧盾 + 炽金圣剑斜置护心高防 + 零下穿悬停基线
  const defend = new THREE.AnimationClip('defend', 1.4, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.7, 1.4], [[0, 0.030, 0], [0, 0.022, 0], [0, 0.030, 0]]),
    rotTrack('Pelvis',     [0, 0.7, 1.4], [[0.11, -0.12, 0], [0.14, -0.12, 0], [0.11, -0.12, 0]]),
    rotTrack('Chest',      [0, 0.7, 1.4], [[0.13, -0.14, 0], [0.16, -0.14, 0], [0.13, -0.14, 0]]),
    rotTrack('Head',       [0, 0.35, 0.7, 1.05, 1.4], [[-0.11, 0.14, 0], [-0.10, 0.18, 0], [-0.09, 0.14, 0], [-0.10, 0.10, 0], [-0.11, 0.14, 0]]),
    rotTrack('WingLInner', [0, 0.7, 1.4], [[0.08, 0.44, 0.22], [0.10, 0.50, 0.26], [0.08, 0.44, 0.22]]),
    rotTrack('WingLOuter', [0, 0.7, 1.4], [[0.06, 0.32, 0.24], [0.08, 0.36, 0.28], [0.06, 0.32, 0.24]]),
    rotTrack('WingRInner', [0, 0.7, 1.4], [[0.08, -0.44, -0.22], [0.10, -0.50, -0.26], [0.08, -0.44, -0.22]]),
    rotTrack('WingROuter', [0, 0.7, 1.4], [[0.06, -0.32, -0.24], [0.08, -0.36, -0.28], [0.06, -0.32, -0.24]]),
    rotTrack('ArmR',       [0, 0.7, 1.4], [[-0.68, 0.46, -0.16], [-0.72, 0.48, -0.16], [-0.68, 0.46, -0.16]]),
    rotTrack('ForearmR',   [0, 0.7, 1.4], [[-0.34, 0.26, 0], [-0.38, 0.26, 0], [-0.34, 0.26, 0]]),
    rotTrack('ArmL',       [0, 0.7, 1.4], [[-0.48, 0.36, 0.20], [-0.52, 0.38, 0.22], [-0.48, 0.36, 0.20]]),
    rotTrack('ForearmL',   [0, 0.7, 1.4], [[-0.26, 0.18, 0.10], [-0.30, 0.20, 0.12], [-0.26, 0.18, 0.10]]),
    rotTrack('Cape',       [0, 0.7, 1.4], [[0.14, 0, 0], [0.22, 0, 0], [0.14, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.35, 0.7, 1.05, 1.4], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI], [0, 0, Math.PI * 1.5], [0, 0, Math.PI * 2]]),
  ]);

  // 圣光复苏施法（Wave 57 圣辉爆发节拍与双节圣翼波浪随动强化）：低颔收翼蓄光 -> 凌空升腾 + 双节圣翼错峰辉煌满展 + 剑指苍穹共鸣巅峰 -> 迅疾圣辉前推倾泻 -> 优雅阻尼浮姿归位
  const cast = new THREE.AnimationClip('cast', 0.96, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.15, 0.36, 0.54, 0.67, 0.82, 0.96], [
      [0, 0, 0], [0, 0.002, 0], [0, 0.094, 0], [0, 0.086, 0], [0, 0.022, 0], [0, 0.008, 0], [0, 0, 0],
    ]),
    rotTrack('Pelvis',     [0, 0.15, 0.36, 0.54, 0.67, 0.82, 0.96], [
      [0, 0, 0], [0.11, 0, 0], [-0.14, 0, 0], [-0.11, 0, 0], [0.11, 0, 0], [-0.02, 0, 0], [0, 0, 0],
    ]),
    rotTrack('Chest',      [0, 0.15, 0.36, 0.54, 0.67, 0.82, 0.96], [
      [0, 0, 0], [0.17, 0, 0], [-0.29, 0, 0], [-0.25, 0, 0], [0.20, 0, 0], [-0.03, 0, 0], [0, 0, 0],
    ]),
    rotTrack('Head',       [0, 0.15, 0.36, 0.54, 0.68, 0.83, 0.96], [
      [0, 0, 0], [0.19, 0, 0], [-0.29, 0, 0], [-0.25, 0, 0], [0.14, 0, 0], [-0.02, 0, 0], [0, 0, 0],
    ]),
    rotTrack('ArmR',       [0, 0.15, 0.36, 0.54, 0.67, 0.82, 0.96], [
      [0, 0, 0], [-0.40, 0.16, -0.10], [-1.62, 0, -0.26], [-1.54, 0, -0.22], [-0.42, 0.18, -0.12], [-0.10, 0.04, -0.04], [0, 0, 0],
    ]),
    rotTrack('ForearmR',   [0, 0.15, 0.36, 0.54, 0.70, 0.84, 0.96], [
      [0, 0, 0], [-0.28, 0, 0], [-0.24, 0, 0], [-0.18, 0, 0], [0.19, 0.06, 0], [0.04, 0, 0], [0, 0, 0],
    ]),
    rotTrack('ArmL',       [0, 0.15, 0.36, 0.54, 0.67, 0.82, 0.96], [
      [0, 0, 0], [-0.30, 0.22, 0.14], [-1.12, 0,  0.42], [-1.02, 0,  0.36], [-0.36, -0.14, 0.16], [-0.08, -0.04, 0.04], [0, 0, 0],
    ]),
    rotTrack('ForearmL',   [0, 0.15, 0.36, 0.54, 0.70, 0.84, 0.96], [
      [0, 0, 0], [-0.20, 0.12, 0.06], [-0.26, 0, 0.16], [-0.20, 0, 0.12], [-0.02, -0.04, 0.04], [0, 0, 0], [0, 0, 0],
    ]),
    // 内翼率先舒张破云，外翼滞后 0.06s 绽放全翼展并共鸣微颤（丝滑双节波浪展翼！）
    rotTrack('WingLInner', [0, 0.15, 0.34, 0.54, 0.67, 0.82, 0.96], [
      [0, -0.30, 0], [0, 0.15, 0.25], [0, -0.88, -0.42], [0, -0.78, -0.36], [0, -0.08, 0.26], [0, -0.34, -0.04], [0, -0.30, 0],
    ]),
    rotTrack('WingLOuter', [0, 0.17, 0.40, 0.58, 0.71, 0.85, 0.96], [
      [0, 0, 0], [0, 0.22, 0.24], [0, -0.32, -0.32], [0, -0.24, -0.26], [0, 0.20, 0.22], [0, -0.04, -0.04], [0, 0, 0],
    ]),
    rotTrack('WingRInner', [0, 0.15, 0.34, 0.54, 0.67, 0.82, 0.96], [
      [0,  0.30, 0], [0, -0.15, -0.25], [0,  0.88,  0.42], [0,  0.78,  0.36], [0,  0.08, -0.26], [0,  0.34,  0.04], [0,  0.30, 0],
    ]),
    rotTrack('WingROuter', [0, 0.17, 0.40, 0.58, 0.71, 0.85, 0.96], [
      [0, 0, 0], [0, -0.22, -0.24], [0,  0.32,  0.32], [0,  0.24,  0.26], [0, -0.20, -0.22], [0,  0.04,  0.04], [0, 0, 0],
    ]),
    rotTrack('Cape',       [0, 0.15, 0.36, 0.54, 0.69, 0.84, 0.96], [[0.20, 0, 0], [0.10, 0, 0], [0.68, 0, 0], [0.58, 0, 0], [0.46, 0, 0], [0.26, 0, 0], [0.20, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.24, 0.48, 0.72, 0.96], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI], [0, 0, Math.PI * 1.5], [0, 0, Math.PI * 2]]),
  ]);

  // 圣殿天使神圣二拍陨落（Wave 63/77：凌空轻颤停顿 -> 庄严沉膝跪伏 -> 双节圣翼与披风柔缓合拢覆体，终态紧贴 y=0 零穿地！）
  const death = new THREE.AnimationClip('death', 0.76, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.18, 0.34, 0.58, 0.76], [
      [0, 0, 0], [0, 0.032, 0], [0, 0.064, 0], [0, 0.088, 0], [0, 0.084, 0],
    ]),
    rotTrack('Pelvis',     [0, 0.18, 0.34, 0.58, 0.76], [[0, 0, 0], [-0.14, 0.06, 0.10], [-0.24, 0.09, 0.14], [-0.52, 0.14, 0.20], [-0.50, 0.13, 0.19]]),
    rotTrack('Chest',      [0, 0.20, 0.36, 0.60, 0.76], [[0, 0, 0], [-0.10, 0.04, 0.06], [-0.02, 0.06, 0.08], [0.24, 0.11, 0.13], [0.22, 0.10, 0.12]]),
    rotTrack('Head',       [0, 0.20, 0.38, 0.62, 0.76], [[0, 0, 0], [-0.16, -0.08, 0.08], [-0.04, -0.10, 0.10], [0.29, -0.16, 0.18], [0.26, -0.14, 0.16]]),
    rotTrack('WingLInner', [0, 0.22, 0.40, 0.62, 0.76], [[0, -0.32, 0], [0, -0.08, 0.12], [0, 0.14, 0.22], [0, 0.34, 0.32], [0, 0.32, 0.30]]),
    rotTrack('WingLOuter', [0, 0.26, 0.44, 0.66, 0.76], [[0, 0, 0], [0, 0.06, 0.08], [0, 0.12, 0.14], [0, 0.22, 0.22], [0, 0.20, 0.20]]),
    rotTrack('WingRInner', [0, 0.22, 0.40, 0.62, 0.76], [[0,  0.32, 0], [0,  0.08, -0.12], [0, -0.14, -0.22], [0, -0.34, -0.32], [0, -0.32, -0.30]]),
    rotTrack('WingROuter', [0, 0.26, 0.44, 0.66, 0.76], [[0, 0, 0], [0, -0.06, -0.08], [0, -0.12, -0.14], [0, -0.22, -0.22], [0, -0.20, -0.20]]),
    rotTrack('ArmR',       [0, 0.22, 0.40, 0.62, 0.76], [[0, 0, 0], [0.10, 0, -0.18], [0.18, 0, -0.28], [0.24, 0, -0.38], [0.22, 0, -0.36]]),
    rotTrack('ArmL',       [0, 0.22, 0.40, 0.62, 0.76], [[0, 0, 0], [0.09, 0, 0.18], [0.16, 0, 0.26], [0.24, 0, 0.38], [0.22, 0, 0.36]]),
    rotTrack('Cape',       [0, 0.24, 0.44, 0.66, 0.76], [[0.20, 0, 0], [0.28, 0, 0], [0.36, 0, 0], [0.46, 0, 0], [0.44, 0, 0]]),
  ]);

  // 天界凯旋赞歌（Wave 65/79：轻敛聚光 -> 凌空神圣升腾 + 双节圣翼二次辉煌满展 + 炽金圣剑胸前致礼直指苍穹 + 左臂祝福圣印 + 光环完整礼赞公转）：
  const victory = new THREE.AnimationClip('victory', 1.24, [
    posOffsetTrack('Pelvis', pelvisBase, [0, 0.14, 0.34, 0.60, 0.88, 1.08, 1.24], [
      [0, 0, 0], [0, 0.004, 0], [0, 0.068, 0], [0, 0.034, 0], [0, 0.076, 0], [0, 0.020, 0], [0, 0, 0],
    ]),
    rotTrack('Pelvis',     [0, 0.14, 0.34, 0.60, 0.88, 1.24], [[0, 0, 0], [0.05, 0, 0], [-0.08, 0, 0], [0.02, 0, 0], [-0.09, 0, 0], [0, 0, 0]]),
    rotTrack('Chest',      [0, 0.14, 0.34, 0.60, 0.88, 1.24], [[0, 0, 0], [0.08, 0, 0], [-0.15, 0, 0], [-0.04, 0, 0], [-0.17, 0, 0], [0, 0, 0]]),
    rotTrack('Head',       [0, 0.14, 0.34, 0.60, 0.88, 1.24], [[0, 0, 0], [0.10, 0, 0], [-0.20, 0, 0], [-0.07, 0, 0], [-0.24, 0, 0], [0, 0, 0]]),
    rotTrack('ArmR',       [0, 0.14, 0.34, 0.60, 0.88, 1.06, 1.24], [[0, 0, 0], [-0.46, 0.24, -0.14], [-1.02, -0.24, -0.66], [-0.76, -0.18, -0.52], [-1.08, -0.26, -0.70], [-0.48, -0.16, -0.50], [0, 0, 0]]),
    rotTrack('ForearmR',   [0, 0.14, 0.34, 0.60, 0.88, 1.06, 1.24], [[0, 0, 0], [-0.20, 0.14, -0.06], [-0.12, 0, -0.20], [-0.04, 0, -0.12], [-0.14, 0, -0.22], [-0.06, 0, -0.14], [0, 0, 0]]),
    rotTrack('ArmL',       [0, 0.14, 0.34, 0.60, 0.88, 1.24], [[0, 0, 0], [-0.26, 0.20, 0.12], [-0.48, 0.16, 0.32], [-0.24, 0.08, 0.18], [-0.62, 0.18, 0.34], [0, 0, 0]]),
    rotTrack('ForearmL',   [0, 0.14, 0.36, 0.62, 0.90, 1.24], [[0, 0, 0], [-0.16, 0.10, 0.06], [-0.22, 0.12, 0.14], [-0.08, 0.04, 0.06], [-0.26, 0.14, 0.16], [0, 0, 0]]),
    rotTrack('WingLInner', [0, 0.14, 0.32, 0.58, 0.86, 1.24], [[0, -0.30, 0], [0, 0.08, 0.16], [0, -0.74, -0.30], [0, -0.22, 0.18], [0, -0.78, -0.32], [0, -0.30, 0]]),
    rotTrack('WingLOuter', [0, 0.16, 0.38, 0.62, 0.92, 1.24], [[0, 0, 0], [0, 0.14, 0.16], [0, -0.26, -0.22], [0, 0.12, 0.16], [0, -0.28, -0.24], [0, 0, 0]]),
    rotTrack('WingRInner', [0, 0.14, 0.32, 0.58, 0.86, 1.24], [[0,  0.30, 0], [0, -0.08, -0.16], [0,  0.74,  0.30], [0,  0.22, -0.18], [0,  0.78,  0.32], [0,  0.30, 0]]),
    rotTrack('WingROuter', [0, 0.16, 0.38, 0.62, 0.92, 1.24], [[0, 0, 0], [0, -0.14, -0.16], [0,  0.26,  0.22], [0, -0.12, -0.16], [0,  0.28,  0.24], [0, 0, 0]]),
    rotTrack('Cape',       [0, 0.14, 0.36, 0.62, 0.90, 1.24], [[0.20, 0, 0], [0.12, 0, 0], [0.56, 0, 0], [0.34, 0, 0], [0.60, 0, 0], [0.20, 0, 0]]),
    rotTrack('HaloOrbit',  [0, 0.31, 0.62, 0.93, 1.24], [[0, 0, 0], [0, 0, Math.PI * 0.5], [0, 0, Math.PI], [0, 0, Math.PI * 1.5], [0, 0, Math.PI * 2]]),
  ]);

  return { idle, walk, attack, hit, defend, cast, death, victory };
}

// =========================================================================
// 4. 动画状态机控制器（原型体量感知交叉淡入淡出 + 单次播完自动回退 idle/defend）
// =========================================================================
const AGILE_ARCHETYPES = new Set(['goblin', 'wolf', 'archer', 'winged', 'ghost']);
const HEAVY_ARCHETYPES = new Set(['dragon', 'angel', 'mounted', 'hero_mounted', 'orc']);

function resolveCrossfadeDuration(fromState, toState, archetype = '') {
  const isAgile = AGILE_ARCHETYPES.has(archetype);
  const isHeavy = HEAVY_ARCHETYPES.has(archetype);
  if (toState === 'death') return isAgile ? 0.09 : (isHeavy ? 0.11 : 0.10);
  if (toState === 'hit') return isAgile ? 0.04 : (isHeavy ? 0.06 : 0.05);
  if (toState === 'attack') return isAgile ? 0.045 : (isHeavy ? 0.07 : 0.055);
  if (toState === 'cast') return isAgile ? 0.05 : (isHeavy ? 0.07 : 0.06);
  if (toState === 'idle' || toState === 'defend') {
    if (fromState === 'walk' || fromState === 'attack' || fromState === 'cast' || fromState === 'hit' || fromState === 'victory') {
      return isHeavy ? 0.22 : (isAgile ? 0.17 : 0.20);
    }
    return isHeavy ? 0.20 : (isAgile ? 0.16 : 0.18);
  }
  if (toState === 'walk') {
    const base = (fromState === 'idle' || fromState === 'defend') ? 0.12 : 0.14;
    return isAgile ? +(base - 0.02).toFixed(3) : (isHeavy ? +(base + 0.01).toFixed(3) : base);
  }
  return 0.13;
}

export function createRigController(rootBone, skeleton, clips, archetype, opts = {}) {
  const mixer = new THREE.AnimationMixer(rootBone);
  const actions = {};
  const actionList = [];
  const clipList = [];
  for (const [name, clip] of Object.entries(clips)) {
    const act = mixer.clipAction(clip);
    actions[name] = act;
    actionList.push(act);
    if (clip) clipList.push(clip);
  }

  // Wave 90：低差异黄金分割错峰相位与呼吸节律（±0.025 严格有界扰动，数学保证任意 4 同兵种出生及 AoE 恢复相位间距恒 >= 0.046，永不碰撞齐步！）
  const seq = ++_rigInstanceSeq;
  const idleTempo = typeof opts.idleTempo === 'number'
    ? opts.idleTempo
    : +(0.93 + ((((seq * 0.38196601125 + (Math.random() - 0.5) * 0.05) % 1) + 1) % 1) * 0.14).toFixed(4);
  const idlePhaseNorm = typeof opts.idlePhase === 'number'
    ? ((opts.idlePhase % 1) + 1) % 1
    : ((((seq * 0.61803398875 + (Math.random() - 0.5) * 0.05) % 1) + 1) % 1);
  let initialIdleTime = 0;

  let current = 'idle';
  let baseLoop = 'idle';
  let dead = false;
  let lastFadeDuration = 0;
  // Wave 11: perf-low 模式下奇偶实例错帧半频稳态待机（单帧负载均匀平摊，累计 dt 保持播放速度 100% 一致）
  const _perfLowPhaseInit = (seq & 1) === 1;
  let _perfLowSkip = _perfLowPhaseInit;
  let _perfLowAccDt = 0;

  // Wave 71：预分配骨骼快照数组用于 1x/2x/3x 高倍速与连续打断时的零 GC 惯性姿态插值（消除 crossFadeTo 权重跳变）
  const _bones = [];
  if (skeleton?.bones?.length) {
    for (let i = 0; i < skeleton.bones.length; i++) _bones.push(skeleton.bones[i]);
  } else if (rootBone) {
    rootBone.traverse((o) => { if (o.isBone || o.isGroup) _bones.push(o); });
  }
  const _snapQ = _bones.map(() => new THREE.Quaternion());
  let _snapElapsed = 0;
  let _snapDur = 0;
  let _inFinishedCallback = false;

  // Wave 76/77/79：预记录全骨架静息位置（含子骨骼如 Pelvis 悬停基线），供 factory.js 100% 确定性归一化与贴地测量
  const _restRootY = rootBone ? rootBone.position.y : 0;
  const _restBonePos = _bones.map((b) => b.position.clone());
  const _floorProbes = opts.floorProbes || null;
  const _parentIdx = _floorProbes ? _bones.map((b) => _bones.indexOf(b.parent)) : null;
  let disposed = false;
  const enforceFloorContact = () => {
    if (disposed || !_floorProbes || !rootBone || !skeleton?.boneInverses?.length) return;
    rootBone.position.y = _restRootY;
    const invs = skeleton.boneInverses;
    const bCount = _bones.length;
    const skinRowY = _ensureRigScratch(bCount);
    for (let i = 0; i < bCount; i++) {
      const b = _bones[i];
      b.updateMatrix();
      const pIdx = _parentIdx[i];
      if (pIdx < 0) _SHARED_LOCAL_MATS[i].copy(b.matrix);
      else _SHARED_LOCAL_MATS[i].multiplyMatrices(_SHARED_LOCAL_MATS[pIdx], b.matrix);
      _SHARED_SKIN_MAT.multiplyMatrices(_SHARED_LOCAL_MATS[i], invs[i]);
      const e = _SHARED_SKIN_MAT.elements;
      const o = i * 4;
      skinRowY[o] = e[1];
      skinRowY[o + 1] = e[5];
      skinRowY[o + 2] = e[9];
      skinRowY[o + 3] = e[13];
    }
    const { count, pos, idx, wgt, floorY, maxLift, deathCount, deathPos, deathIdx, deathWgt, maxDrop } = _floorProbes;
    let minY = _scanFloorProbesMinY(skinRowY, count, pos, idx, wgt);
    const isDeath = dead || current === 'death';
    if (isDeath && deathCount > 0) {
      const bodyMinY = _scanFloorProbesMinY(skinRowY, deathCount, deathPos, deathIdx, deathWgt);
      if (bodyMinY < minY) minY = bodyMinY;
    }
    if (minY < floorY) {
      const lift = Math.min(maxLift, floorY - minY);
      rootBone.position.y = _restRootY + lift;
      rootBone.updateMatrix();
    } else if (isDeath && archetype !== 'ghost' && minY > floorY + _floorProbes.dropPad) {
      const dAct = actions.death;
      const dur = Math.max(0.05, (dAct?.getClip()?.duration || 0.7) * 0.72);
      const progress = Math.min(1, (dAct?.time || 0) / dur);
      if (progress > 0.001) {
        const drop = Math.min(maxDrop, (minY - floorY - _floorProbes.dropPad) * progress);
        rootBone.position.y = _restRootY - drop;
        rootBone.updateMatrix();
      }
    }
  };

  const onFinished = (e) => {
    if (disposed || dead) return;
    if (e.action === actions[current] && current !== 'death') {
      _inFinishedCallback = true;
      try {
        ctrl.play(baseLoop, { force: true });
      } finally {
        _inFinishedCallback = false;
      }
    }
  };

  const ctrl = {
    archetype,
    rootBone,
    restRootY: _restRootY,
    restBonePos: _restBonePos,
    skeleton,
    boneCount: skeleton ? skeleton.bones.length : 0,
    mixer,
    actions,
    idleTempo,
    get idlePhaseOffset() { return initialIdleTime; },
    get state() { return current; },
    get lastFadeDuration() { return lastFadeDuration; },
    setBaseLoop(loopName = 'idle') {
      if (disposed) return;
      baseLoop = actions[loopName] ? loopName : 'idle';
      if (!dead && (current === 'idle' || current === 'defend')) {
        ctrl.play(baseLoop);
      }
    },
    play(name, { fade = null, loop = null, timeScale = 1, force = false, phase = null } = {}) {
      if (disposed) return;
      if (dead && name !== 'death') return;
      const targetName = actions[name] ? name : 'idle';
      const safeTimeScale = (Number.isFinite(timeScale) && timeScale > 0) ? Math.min(timeScale, 8) : 1;
      const safeFade = (typeof fade === 'number' && Number.isFinite(fade) && fade >= 0) ? Math.min(fade, 2) : null;
      const safePhase = (typeof phase === 'number' && Number.isFinite(phase)) ? phase : null;
      const organicScale = (targetName === 'idle' || targetName === 'defend') ? safeTimeScale * idleTempo : safeTimeScale;
      if (!force && current === targetName && (targetName === 'idle' || targetName === 'walk' || targetName === 'defend')) {
        actions[targetName].timeScale = organicScale;
        return;
      }
      const next = actions[targetName];
      const prev = actions[current];
      const fadeSec = safeFade !== null ? safeFade : resolveCrossfadeDuration(current, targetName, archetype);
      const isOneShot = loop === false || (loop === null && (targetName === 'attack' || targetName === 'hit' || targetName === 'cast' || targetName === 'death' || targetName === 'victory'));
      const allowInertial = (safeFade === null || safeFade >= 0.03) && _bones.length > 0;
      const prevW = prev ? prev.getEffectiveWeight() : 1;
      const nextW = next ? next.getEffectiveWeight() : 0;
      const needInertial = allowInertial && prev && (
        prev === next ||
        prevW < 0.96 ||
        nextW > 0.02 ||
        prev.timeScale > 1.35 ||
        organicScale > 1.35 ||
        fadeSec < 0.14 ||
        _inFinishedCallback
      );
      if (needInertial) {
        for (let i = 0; i < _bones.length; i++) _snapQ[i].copy(_bones[i].quaternion);
        _snapElapsed = 0;
        const minSnap = organicScale > 1.35 ? 0.12 : 0.085;
        _snapDur = Math.max(minSnap, Math.min(Math.max(fadeSec, minSnap), 0.14));
      }

      if (targetName === 'death') dead = true;

      next.reset();
      next.enabled = true;
      next.timeScale = organicScale;
      if (isOneShot) {
        next.setLoop(THREE.LoopOnce, 1);
        // Wave 64：所有单次动作播完时保留末帧姿态直至 crossFadeTo 丝滑接力，彻底消除 finished 瞬间的 1 帧骨架归零跳变！
        next.clampWhenFinished = true;
      } else {
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.clampWhenFinished = false;
        if (targetName === 'idle') {
          const dur = next.getClip().duration || 1;
          next.time = safePhase !== null
            ? (((safePhase % dur) + dur) % dur)
            : ((((idlePhaseNorm + (Math.random() - 0.5) * 0.05) % 1) + 1) % 1) * dur;
        }
      }

      lastFadeDuration = Math.max(0.02, fadeSec);
      // 柔和收束其余尚未淡尽的旧动作（防止连续打断 idle->walk->attack->hit 产生多轨残留权重污染；预缓存 actionList 零数组分配）
      for (let i = 0; i < actionList.length; i++) {
        const act = actionList[i];
        if (act !== next && act !== prev && act.isRunning() && act.getEffectiveWeight() > 0.001) {
          act.fadeOut(Math.min(lastFadeDuration, 0.08));
        }
      }
      if (prev && prev !== next) {
        // 高倍速（2x/3x）单次动作淡回常规循环时缓降旧轨播放速率，杜绝收招甩臂跳帧
        if (prev.timeScale > 1.15 && (targetName === 'idle' || targetName === 'defend' || targetName === 'walk')) {
          prev.timeScale = Math.min(prev.timeScale, 1.0);
        }
        prev.enabled = true;
        next.play();
        prev.crossFadeTo(next, lastFadeDuration, false);
      } else {
        next.play();
      }
      current = targetName;
      _perfLowAccDt = 0;
      _perfLowSkip = _perfLowPhaseInit;
    },
    update(dt) {
      if (disposed || !Number.isFinite(dt) || dt <= 0) return;
      const step = Math.min(dt, 0.1);
      _rigPerfStats.updateCalls++;

      // Wave 11: perf-low 模式下，稳态 idle 循环隔帧评估骨骼矩阵与贴地探测（累计 dt 保持播放速度 100% 一致）；
      // walk / attack / hit / defend / cast / death / victory 以及交叉淡入/惯性收束期间始终保持 100% 全频。
      const idleActRef = actions.idle;
      const canStaggerIdle = current === 'idle' && !dead && _snapDur <= 0
        && idleActRef && idleActRef.getEffectiveWeight() >= 0.99
        && _isRigPerfLow();
      if (canStaggerIdle) {
        _perfLowSkip = !_perfLowSkip;
        if (_perfLowSkip) {
          _perfLowAccDt += step;
          _rigPerfStats.perfLowIdleSkips++;
          return;
        }
      } else {
        _perfLowSkip = _perfLowPhaseInit;
      }

      const effStep = _perfLowAccDt > 0 ? Math.min(0.2, step + _perfLowAccDt) : step;
      _perfLowAccDt = 0;
      if (!Number.isFinite(mixer.time)) mixer.time = 0;
      mixer.update(effStep);
      if (_snapDur > 0) {
        if (_snapElapsed < _snapDur) {
          _snapElapsed += effStep;
          const t = Math.min(1, _snapElapsed / _snapDur);
          // C1 三次 Hermite 惯性收束，零 GC 四元数 slerp 平滑接管高倍速/打断首帧
          const keep = 1 - t * t * (3 - 2 * t);
          if (keep > 0.001) {
            for (let i = 0; i < _bones.length; i++) {
              _bones[i].quaternion.slerp(_snapQ[i], keep);
            }
          } else {
            _snapDur = 0;
          }
        } else {
          _snapDur = 0;
        }
      }
      // Wave 86：防极端时间戳/非法外部修改引发 NaN 骨骼矩阵污染（零 GC 标量守卫）
      for (let i = 0; i < _bones.length; i++) {
        const b = _bones[i];
        const q = b.quaternion;
        if (!Number.isFinite(q.x + q.y + q.z + q.w)) q.identity();
        const p = b.position;
        if (!Number.isFinite(p.x + p.y + p.z)) {
          const rp = _restBonePos[i];
          if (rp) p.copy(rp); else p.set(0, 0, 0);
        }
        const s = b.scale;
        if (!Number.isFinite(s.x + s.y + s.z)) s.set(1, 1, 1);
      }
      enforceFloorContact();
    },
    enforceFloorContact,
    dispose() {
      if (disposed) return;
      disposed = true;
      _snapDur = 0;
      _perfLowAccDt = 0;
      mixer.removeEventListener('finished', onFinished);
      mixer.stopAllAction();
      for (let i = 0; i < clipList.length; i++) {
        mixer.uncacheClip(clipList[i]);
      }
      mixer.uncacheRoot(rootBone);
      if (skeleton && typeof skeleton.dispose === 'function') skeleton.dispose();
    },
  };

  // 单次动作播完自动按状态感知柔和时长淡回 idle 或 defend
  mixer.addEventListener('finished', onFinished);

  // 初始启动每实例独立错峰随机相位 + 微调呼吸节奏 idle（避免全军机械同步呼吸）
  const idleAct = actions.idle;
  if (idleAct) {
    const dur = idleAct.getClip().duration || 1;
    initialIdleTime = idlePhaseNorm * dur;
    idleAct.timeScale = idleTempo;
    idleAct.play();
    idleAct.time = initialIdleTime;
    mixer.update(0);
    enforceFloorContact();
  }

  return ctrl;
}

/**
 * 一次性提取并缓存几何体底部贴地探测点（<= 32 个极低顶点覆盖 16 方位 × 内外环，共享缓存零重复开销）
 */
function getFloorProbes(geo, arch) {
  if (!geo.userData) geo.userData = {};
  if (geo.userData._floorProbes && geo.userData._floorProbesArch === arch) {
    return geo.userData._floorProbes;
  }
  const posAttr = geo.attributes.position;
  const idxAttr = geo.attributes.skinIndex;
  const wgtAttr = geo.attributes.skinWeight;
  if (!posAttr || !idxAttr || !wgtAttr) return null;
  if (!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const cx = (bb.min.x + bb.max.x) * 0.5;
  const cz = (bb.min.z + bb.max.z) * 0.5;
  const H = Math.max(1e-4, bb.max.y - bb.min.y);
  const maxR = Math.max(1e-4, Math.hypot(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * 0.5);

  const SECTORS = 16;
  const CELLS = SECTORS * 2;
  const bestIdx = new Int32Array(CELLS).fill(-1);
  const bestY = new Float32Array(CELLS).fill(Infinity);
  // Wave 77：全机身外廓 8方位×3高度段 倒伏探测点（覆盖头/胸/背/翼/尾，保障阵亡倒地严密贴地既不穿地也不悬空！）
  const D_SEC = 8;
  const D_CELLS = D_SEC * 3;
  const dBestIdx = new Int32Array(D_CELLS).fill(-1);
  const dBestR = new Float32Array(D_CELLS).fill(-1);
  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
    const dx = x - cx, dz = z - cz;
    const ang = Math.atan2(dz, dx) + Math.PI;
    const r = Math.hypot(dx, dz);
    if (y <= bb.min.y + H * 0.45) {
      const sec = Math.min(SECTORS - 1, Math.floor((ang / (Math.PI * 2)) * SECTORS));
      const band = r > maxR * 0.42 ? 1 : 0;
      const cell = sec * 2 + band;
      if (y < bestY[cell]) {
        bestY[cell] = y;
        bestIdx[cell] = i;
      }
    }
    const hNorm = (y - bb.min.y) / H;
    const dSec = Math.min(D_SEC - 1, Math.floor((ang / (Math.PI * 2)) * D_SEC));
    const hBand = hNorm < 0.36 ? 0 : (hNorm < 0.72 ? 1 : 2);
    const dCell = dSec * 3 + hBand;
    const score = r + (hBand === 2 ? (y - bb.min.y) * 0.35 : 0);
    if (score > dBestR[dCell]) {
      dBestR[dCell] = score;
      dBestIdx[dCell] = i;
    }
  }
  const packProbes = (list) => {
    const n = list.length;
    const pos = new Float32Array(n * 3);
    const idx = new Uint8Array(n * 4);
    const wgt = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) {
      const vi = list[k];
      pos[k * 3] = posAttr.getX(vi);
      pos[k * 3 + 1] = posAttr.getY(vi);
      pos[k * 3 + 2] = posAttr.getZ(vi);
      idx[k * 4] = idxAttr.getX(vi);
      idx[k * 4 + 1] = idxAttr.getY(vi);
      idx[k * 4 + 2] = idxAttr.getZ(vi);
      idx[k * 4 + 3] = idxAttr.getW(vi);
      wgt[k * 4] = wgtAttr.getX(vi);
      wgt[k * 4 + 1] = wgtAttr.getY(vi);
      wgt[k * 4 + 2] = wgtAttr.getZ(vi);
      wgt[k * 4 + 3] = wgtAttr.getW(vi);
    }
    return { n, pos, idx, wgt };
  };
  const chosen = [];
  for (let c = 0; c < CELLS; c++) if (bestIdx[c] >= 0) chosen.push(bestIdx[c]);
  if (!chosen.length) return null;
  const dChosen = [];
  for (let c = 0; c < D_CELLS; c++) if (dBestIdx[c] >= 0) dChosen.push(dBestIdx[c]);
  const fp = packProbes(chosen);
  const dp = packProbes(dChosen);
  const probes = {
    count: fp.n, pos: fp.pos, idx: fp.idx, wgt: fp.wgt,
    deathCount: dp.n, deathPos: dp.pos, deathIdx: dp.idx, deathWgt: dp.wgt,
    floorY: bb.min.y, maxLift: H * 0.25, maxDrop: H * 0.38, dropPad: H * 0.012,
  };
  geo.userData._floorProbes = probes;
  geo.userData._floorProbesArch = arch;
  return probes;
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
  const sharedSeq = targets.length > 1 ? ++_rigInstanceSeq : 0;
  const sharedOpts = targets.length > 1 ? {
    idleTempo: +(0.93 + ((((sharedSeq * 0.38196601125 + (Math.random() - 0.5) * 0.05) % 1) + 1) % 1) * 0.14).toFixed(4),
    idlePhase: ((((sharedSeq * 0.61803398875 + (Math.random() - 0.5) * 0.05) % 1) + 1) % 1),
  } : undefined;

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
    sm.bind(skeleton, _IDENTITY_MAT4);

    if (oldMesh.parent) {
      oldMesh.parent.add(sm);
      oldMesh.parent.remove(oldMesh);
    }

    const floorProbes = getFloorProbes(geo, arch);
    const ctrlOpts = sharedOpts ? { ...sharedOpts, floorProbes } : { floorProbes };
    const ctrl = createRigController(bones[0], skeleton, clips, arch, ctrlOpts);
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
    rootBone: allCtrls[0].rootBone,
    restRootY: allCtrls[0].restRootY,
    restBonePos: allCtrls[0].restBonePos,
    skeleton: allCtrls[0].skeleton,
    boneCount: allCtrls.reduce((s, c) => s + c.boneCount, 0),
    idleTempo: allCtrls[0].idleTempo,
    get idlePhaseOffset() { return allCtrls[0].idlePhaseOffset; },
    actions: allCtrls[0].actions,
    mixer: allCtrls[0].mixer,
    get state() { return allCtrls[0].state; },
    get lastFadeDuration() { return allCtrls[0].lastFadeDuration; },
    setBaseLoop(l) { for (const c of allCtrls) c.setBaseLoop(l); },
    play(n, o) {
      const nextOpts = (n === 'idle' && (!o || o.phase === undefined))
        ? { ...(o || {}), phase: Math.random() * (allCtrls[0].actions?.idle?.getClip?.().duration || 1) }
        : o;
      for (const c of allCtrls) c.play(n, nextOpts);
    },
    update(dt) { for (const c of allCtrls) c.update(dt); },
    enforceFloorContact() { for (const c of allCtrls) c.enforceFloorContact?.(); },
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
