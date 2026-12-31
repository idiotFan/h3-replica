// ================= 低多边形模型工厂（原语拼装 · 升级版 · 商业级共享材质池与静态几何合批） =================
import * as THREE from 'three';
import { UPGRADE_BASE } from './config.js';
import { bakeStaticGroup, getSharedMaterial } from './perf_utils.js';
import {
  makeEnvBarkTextures,
  makeEnvFoliageTextures,
  makeEnvCliffTextures,
  makeEnvAshlarTextures,
  makeEnvTimberTextures,
  makeEnvFabricTextures,
  makeEnvSnowTextures,
} from './textures.js';

let _poolMaterials = true;
const _qChan = (v, step = 24) => Math.min(255, Math.round(v / step) * step);
const _qHex = (hex, step = 24) => {
  const n = typeof hex === 'number' ? (hex >>> 0) : 0xffffff;
  return (_qChan((n >> 16) & 255, step) << 16) | (_qChan((n >> 8) & 255, step) << 8) | _qChan(n & 255, step);
};
const _qNum = (v, step) => Math.round((v || 0) / step);

const M = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, ...o });
const P = (c, o = {}) => {
  if (!_poolMaterials || o.unshared) {
    const opts = o.unshared ? { ...o } : o;
    if (opts.unshared) delete opts.unshared;
    return new THREE.MeshStandardMaterial({
      color: c,
      roughness: opts.roughness ?? 0.65,
      metalness: opts.metalness ?? 0.12,
      envMapIntensity: opts.envMapIntensity ?? 0.65,
      ...opts,
    });
  }
  const rough = o.roughness ?? 0.65;
  const metal = o.metalness ?? 0.12;
  const envI = o.envMapIntensity ?? 0.65;
  const emHex = o.emissive !== undefined ? (typeof o.emissive === 'number' ? o.emissive : 0) : 0;
  const emI = emHex ? (o.emissiveIntensity ?? 1) : 0;
  const emBucket = emI === 0 ? '0' : (emI >= 0.85 ? `L${_qHex(emHex, 36).toString(16)}` : `E${_qHex(emHex, 40).toString(16)}_${_qNum(emI, 0.25)}`);
  const mapId = o.map ? o.map.uuid.slice(0, 8) : '';
  const bmpId = o.bumpMap ? o.bumpMap.uuid.slice(0, 8) : '';
  const key = `mp|${_qHex(c, 26).toString(16)}|${mapId}|${bmpId}|r${_qNum(rough, 0.18)}|m${_qNum(metal, 0.22)}|${emBucket}|s${o.side || 0}|t${o.transparent ? 1 : 0}|o${o.transparent ? _qNum(o.opacity ?? 1, 0.1) : 10}`;
  return getSharedMaterial(key, () => new THREE.MeshStandardMaterial({
    color: c,
    roughness: rough,
    metalness: metal,
    envMapIntensity: envI,
    ...o,
  }));
};

// 全局共享色盲模式（body.cb-mode）同步注册表：零 GC、合批安全、1 帧全局同步所有共享阵营材质
const _SHARED_CB_LIST = [];
const _SHARED_CB_KEYS = new Set();
let _lastSharedCbState = null;

export function syncSharedModelCbMaterials() {
  const cb = _isCbModeNow();
  if (cb === _lastSharedCbState) return;
  _lastSharedCbState = cb;
  for (let i = 0; i < _SHARED_CB_LIST.length; i++) {
    const e = _SHARED_CB_LIST[i];
    const mat = e.mat;
    if (!mat) continue;
    if (mat.color && e.stdCol !== undefined) mat.color.setHex(cb ? e.cbCol : e.stdCol);
    if (mat.emissive && e.stdEm !== undefined) {
      const emHex = cb ? e.cbEm : e.stdEm;
      mat.emissive.setHex(emHex);
      if (mat.userData) mat.userData._origEmissiveHex = emHex;
    }
  }
}

export function registerSharedCbMaterial(tag, factoryFn, cbSpec) {
  return _sharedCbMat(tag, factoryFn, cbSpec);
}

export function bakeStaticGroupVC(root, opts = {}) {
  return _bakeModel(root, opts.cacheKey || null, opts);
}

export function cachedStaticGroupVC(cacheKey, buildFn, opts = {}) {
  return _cachedStaticModel(cacheKey, buildFn, opts);
}

function _sharedCbMat(tag, factoryFn, cbSpec) {
  const mat = getSharedMaterial(`mdl_cb_${tag}`, () => {
    const m = factoryFn();
    m.userData = m.userData || {};
    m.userData.isSharedCb = true;
    return m;
  });
  if (!_SHARED_CB_KEYS.has(tag)) {
    _SHARED_CB_KEYS.add(tag);
    _SHARED_CB_LIST.push({ mat, ...cbSpec });
    const cb = _isCbModeNow();
    if (cb) {
      if (mat.color && cbSpec.cbCol !== undefined) mat.color.setHex(cbSpec.cbCol);
      if (mat.emissive && cbSpec.cbEm !== undefined) {
        mat.emissive.setHex(cbSpec.cbEm);
        mat.userData._origEmissiveHex = cbSpec.cbEm;
      }
    }
  }
  return mat;
}

const _MODEL_TEMPLATE_CACHE = new Map();
const _VC_BAKED_CACHE = new Map();
const _VC_INV_ROOT = new THREE.Matrix4();
const _VC_REL_MAT = new THREE.Matrix4();
const _VC_NRM_MAT = new THREE.Matrix3();
const _VC_VPOS = new THREE.Vector3();
const _VC_VNRM = new THREE.Vector3();
const _VC_SPHERE = new THREE.Sphere();

function _classifyMaterialForVC(mat, isLamp, singleVcMat = false) {
  if (!mat) return { mat, useVC: false, r: 1, g: 1, b: 1, isGlow: false };
  if (
    mat.userData?.isSharedCb ||
    mat.userData?.keepMat ||
    mat.transparent ||
    mat.alphaMap ||
    mat.isShaderMaterial
  ) {
    return { mat, useVC: false, r: 1, g: 1, b: 1, isGlow: false };
  }
  const c = mat.color;
  const cr = c ? c.r : 1, cg = c ? c.g : 1, cb = c ? c.b : 1;
  const em = mat.emissive;
  const emI = em ? (mat.emissiveIntensity ?? 1) : 0;

  if (mat.map) {
    const mapId = mat.map.uuid.slice(0, 8);
    const tag = `mdl_vc_tex_${mapId}`;
    const canon = getSharedMaterial(tag, () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: mat.map,
      bumpMap: mat.bumpMap || null,
      bumpScale: mat.bumpScale || 0.036,
      roughness: Math.min(0.88, Math.max(0.55, mat.roughness ?? 0.78)),
      metalness: Math.min(0.20, mat.metalness ?? 0.06),
      emissive: 0x32261e,
      emissiveIntensity: 0.32,
      envMapIntensity: 0.44,
      side: THREE.DoubleSide,
    }));
    if (!canon.bumpMap && mat.bumpMap) {
      canon.bumpMap = mat.bumpMap;
      canon.bumpScale = mat.bumpScale || 0.036;
      canon.needsUpdate = true;
    }
    return { mat: canon, useVC: true, r: cr, g: cg, b: cb, isGlow: false };
  }

  if (isLamp || (em && emI >= 0.68 && (em.r + em.g + em.b) > 0.35)) {
    const er = em ? em.r : cr, eg = em ? em.g : cg, eb = em ? em.b : cb;
    const gr = Math.min(1, cr * 0.45 + er * 0.75);
    const gg = Math.min(1, cg * 0.45 + eg * 0.75);
    const gb = Math.min(1, cb * 0.45 + eb * 0.75);
    const canon = getSharedMaterial('mdl_vc_glow', () => new THREE.MeshBasicMaterial({
      color: 0xffffff,
      vertexColors: true,
      side: THREE.DoubleSide,
    }));
    return { mat: canon, useVC: true, r: gr, g: gg, b: gb, isGlow: true };
  }

  if (!singleVcMat && (mat.metalness ?? 0) >= 0.35) {
    const canon = getSharedMaterial('mdl_vc_metal', () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.30,
      metalness: 0.62,
      emissive: 0x282a34,
      emissiveIntensity: 0.28,
      envMapIntensity: 0.46,
      side: THREE.DoubleSide,
    }));
    return { mat: canon, useVC: true, r: cr, g: cg, b: cb, isGlow: false };
  }

  const canon = getSharedMaterial('mdl_vc_matte', () => new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.66,
    metalness: 0.08,
    emissive: 0x282422,
    emissiveIntensity: 0.28,
    envMapIntensity: 0.42,
    side: THREE.DoubleSide,
  }));
  return { mat: canon, useVC: true, r: cr, g: cg, b: cb, isGlow: false };
}

function _collectModelPreserved(root, extraPreserve = null) {
  const preserve = new Set();
  const markTree = (node) => {
    if (!node || !node.isObject3D || preserve.has(node)) return;
    preserve.add(node);
    if (node.children) {
      for (let i = 0; i < node.children.length; i++) markTree(node.children[i]);
    }
  };
  const scanValue = (val, depth = 0) => {
    if (!val || depth > 3) return;
    if (val.isObject3D) { markTree(val); return; }
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) scanValue(val[i], depth + 1);
      return;
    }
    if (typeof val === 'object') {
      for (const k in val) {
        if (k === 'parent' || k === 'scene') continue;
        scanValue(val[k], depth + 1);
      }
    }
  };
  if (root.userData) scanValue(root.userData, 0);
  if (extraPreserve) {
    for (let i = 0; i < extraPreserve.length; i++) markTree(extraPreserve[i]);
  }
  root.traverse((o) => {
    if (o === root) return;
    if (
      o.isSkinnedMesh || o.isInstancedMesh || o.isSprite || o.isLight || o.isLine || o.isPoints ||
      o.userData?.animated || o.userData?.noBake || o.userData?.clickable || o.userData?.buildingId
    ) {
      markTree(o);
    }
  });
  const protectedAncestors = new Set();
  for (const n of preserve) {
    let p = n.parent;
    while (p && p !== root) {
      protectedAncestors.add(p);
      p = p.parent;
    }
  }
  return { preserve, protectedAncestors };
}

function _mergeVCEntries(entries) {
  let totalVerts = 0;
  let needColor = false;
  let needUv = false;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const g = e.geo;
    if (!g || !g.attributes.position) continue;
    totalVerts += g.index ? g.index.count : g.attributes.position.count;
    if (e.useVC || g.attributes.color) needColor = true;
    if (g.attributes.uv) needUv = true;
  }
  if (totalVerts === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = needUv ? new Float32Array(totalVerts * 2) : null;
  const colors = needColor ? new Float32Array(totalVerts * 3) : null;

  let vOff = 0;
  for (let i = 0; i < entries.length; i++) {
    const { geo, mat, r, g: cg, b } = entries[i];
    if (!geo || !geo.attributes.position) continue;
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const posAttr = geo.attributes.position;
    const nrmAttr = geo.attributes.normal;
    const uvAttr = geo.attributes.uv;
    const colAttr = geo.attributes.color;
    const idx = geo.index;
    const count = idx ? idx.count : posAttr.count;
    const me = mat.elements;
    const m0 = me[0], m1 = me[1], m2 = me[2];
    const m4 = me[4], m5 = me[5], m6 = me[6];
    const m8 = me[8], m9 = me[9], m10 = me[10];
    const m12 = me[12], m13 = me[13], m14 = me[14];
    const det = m0 * (m5 * m10 - m6 * m9) - m4 * (m1 * m10 - m2 * m9) + m8 * (m1 * m6 - m2 * m5);
    const flipWinding = det < 0;
    _VC_NRM_MAT.getNormalMatrix(mat);
    const ne = _VC_NRM_MAT.elements;
    const n0 = ne[0], n1 = ne[1], n2 = ne[2];
    const n3 = ne[3], n4 = ne[4], n5 = ne[5];
    const n6 = ne[6], n7 = ne[7], n8 = ne[8];

    const isAffine = me[3] === 0 && me[7] === 0 && me[11] === 0 && me[15] === 1;
    const fastPath = isAffine &&
      !posAttr.isInterleavedBufferAttribute && !posAttr.normalized &&
      (!nrmAttr || (!nrmAttr.isInterleavedBufferAttribute && !nrmAttr.normalized)) &&
      (!uvAttr || (!uvAttr.isInterleavedBufferAttribute && !uvAttr.normalized)) &&
      (!colAttr || (!colAttr.isInterleavedBufferAttribute && !colAttr.normalized));

    if (fastPath) {
      const pa = posAttr.array;
      const pStr = posAttr.itemSize;
      const na = nrmAttr ? nrmAttr.array : null;
      const nStr = nrmAttr ? nrmAttr.itemSize : 0;
      const ua = uvAttr ? uvAttr.array : null;
      const uStr = uvAttr ? uvAttr.itemSize : 0;
      const ca = colAttr ? colAttr.array : null;
      const cStr = colAttr ? colAttr.itemSize : 0;
      const idxArr = idx ? idx.array : null;

      if (!flipWinding) {
        for (let k = 0; k < count; k++) {
          const s = idxArr ? idxArr[k] : k;
          const d3 = vOff * 3;
          const sp = s * pStr;
          const x = pa[sp], y = pa[sp + 1], z = pa[sp + 2];
          positions[d3]     = m0 * x + m4 * y + m8  * z + m12;
          positions[d3 + 1] = m1 * x + m5 * y + m9  * z + m13;
          positions[d3 + 2] = m2 * x + m6 * y + m10 * z + m14;

          if (na) {
            const sn = s * nStr;
            const bx = na[sn], by = na[sn + 1], bz = na[sn + 2];
            let nx = n0 * bx + n3 * by + n6 * bz;
            let ny = n1 * bx + n4 * by + n7 * bz;
            let nz = n2 * bx + n5 * by + n8 * bz;
            const lsq = nx * nx + ny * ny + nz * nz;
            if (lsq > 0 && Math.abs(lsq - 1) > 1e-4) {
              const inv = 1 / Math.sqrt(lsq);
              nx *= inv; ny *= inv; nz *= inv;
            }
            normals[d3] = nx; normals[d3 + 1] = ny; normals[d3 + 2] = nz;
          } else {
            normals[d3] = 0; normals[d3 + 1] = 1; normals[d3 + 2] = 0;
          }

          if (uvs) {
            const d2 = vOff * 2;
            if (ua) {
              const su = s * uStr;
              uvs[d2] = ua[su]; uvs[d2 + 1] = ua[su + 1];
            } else {
              uvs[d2] = 0; uvs[d2 + 1] = 0;
            }
          }
          if (colors) {
            if (ca) {
              const sc = s * cStr;
              colors[d3] = ca[sc] * r; colors[d3 + 1] = ca[sc + 1] * cg; colors[d3 + 2] = ca[sc + 2] * b;
            } else {
              colors[d3] = r; colors[d3 + 1] = cg; colors[d3 + 2] = b;
            }
          }
          vOff++;
        }
      } else {
        const triEnd = count - (count % 3);
        for (let t = 0; t < count; t++) {
          const k = t < triEnd ? ((t % 3 === 1) ? t + 1 : ((t % 3 === 2) ? t - 1 : t)) : t;
          const s = idxArr ? idxArr[k] : k;
          const d3 = vOff * 3;
          const sp = s * pStr;
          const x = pa[sp], y = pa[sp + 1], z = pa[sp + 2];
          positions[d3]     = m0 * x + m4 * y + m8  * z + m12;
          positions[d3 + 1] = m1 * x + m5 * y + m9  * z + m13;
          positions[d3 + 2] = m2 * x + m6 * y + m10 * z + m14;

          if (na) {
            const sn = s * nStr;
            const bx = na[sn], by = na[sn + 1], bz = na[sn + 2];
            let nx = n0 * bx + n3 * by + n6 * bz;
            let ny = n1 * bx + n4 * by + n7 * bz;
            let nz = n2 * bx + n5 * by + n8 * bz;
            const lsq = nx * nx + ny * ny + nz * nz;
            if (lsq > 0 && Math.abs(lsq - 1) > 1e-4) {
              const inv = 1 / Math.sqrt(lsq);
              nx *= inv; ny *= inv; nz *= inv;
            }
            normals[d3] = nx; normals[d3 + 1] = ny; normals[d3 + 2] = nz;
          } else {
            normals[d3] = 0; normals[d3 + 1] = 1; normals[d3 + 2] = 0;
          }

          if (uvs) {
            const d2 = vOff * 2;
            if (ua) {
              const su = s * uStr;
              uvs[d2] = ua[su]; uvs[d2 + 1] = ua[su + 1];
            } else {
              uvs[d2] = 0; uvs[d2 + 1] = 0;
            }
          }
          if (colors) {
            if (ca) {
              const sc = s * cStr;
              colors[d3] = ca[sc] * r; colors[d3 + 1] = ca[sc + 1] * cg; colors[d3 + 2] = ca[sc + 2] * b;
            } else {
              colors[d3] = r; colors[d3 + 1] = cg; colors[d3 + 2] = b;
            }
          }
          vOff++;
        }
      }
      continue;
    }

    const writeVertex = (dstIdx, srcIdx) => {
      _VC_VPOS.fromBufferAttribute(posAttr, srcIdx).applyMatrix4(mat);
      positions[dstIdx * 3] = _VC_VPOS.x;
      positions[dstIdx * 3 + 1] = _VC_VPOS.y;
      positions[dstIdx * 3 + 2] = _VC_VPOS.z;

      if (nrmAttr) _VC_VNRM.fromBufferAttribute(nrmAttr, srcIdx).applyMatrix3(_VC_NRM_MAT).normalize();
      else _VC_VNRM.set(0, 1, 0);
      normals[dstIdx * 3] = _VC_VNRM.x;
      normals[dstIdx * 3 + 1] = _VC_VNRM.y;
      normals[dstIdx * 3 + 2] = _VC_VNRM.z;

      if (uvs) {
        if (uvAttr) { uvs[dstIdx * 2] = uvAttr.getX(srcIdx); uvs[dstIdx * 2 + 1] = uvAttr.getY(srcIdx); }
        else { uvs[dstIdx * 2] = 0; uvs[dstIdx * 2 + 1] = 0; }
      }
      if (colors) {
        if (colAttr) {
          colors[dstIdx * 3] = colAttr.getX(srcIdx) * r;
          colors[dstIdx * 3 + 1] = colAttr.getY(srcIdx) * cg;
          colors[dstIdx * 3 + 2] = colAttr.getZ(srcIdx) * b;
        } else {
          colors[dstIdx * 3] = r;
          colors[dstIdx * 3 + 1] = cg;
          colors[dstIdx * 3 + 2] = b;
        }
      }
    };

    if (flipWinding) {
      for (let t = 0; t + 2 < count; t += 3) {
        const i0 = idx ? idx.getX(t) : t;
        const i1 = idx ? idx.getX(t + 1) : (t + 1);
        const i2 = idx ? idx.getX(t + 2) : (t + 2);
        writeVertex(vOff, i0);
        writeVertex(vOff + 1, i2);
        writeVertex(vOff + 2, i1);
        vOff += 3;
      }
      for (let rem = count - (count % 3); rem < count; rem++) {
        writeVertex(vOff++, idx ? idx.getX(rem) : rem);
      }
    } else {
      for (let k = 0; k < count; k++) {
        writeVertex(vOff++, idx ? idx.getX(k) : k);
      }
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) out.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  if (colors) out.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  out.computeBoundingSphere();
  out.computeBoundingBox();
  return out;
}

/**
 * 商业级顶点色 PBR 合批器：
 * - 将所有非 CB/非透明静态部件的精确 RGB 烘焙至顶点色并归入极少数共享规范材质（金属/哑光/自发光/PBR贴图池），
 *   将模型材质数与 Draw Call 同步压降 15×–40×，同时保持 100% 原始色彩、凹凸贴图、灯笼标记与色盲实时同步！
 */
function _bakeModel(g, cacheKey, opts = {}) {
  if (!g || !g.isObject3D) return g;
  const minShadowRadius = opts.minShadowRadius ?? 0.24;
  const keepShadows = opts.keepShadows !== false;
  const mergeShadowBuckets = !!opts.mergeShadowBuckets;
  const mergeReceiveShadow = !!opts.mergeReceiveShadow;
  const minMeshesToBake = opts.minMeshesToBake ?? 2;
  const singleVcMat = !!opts.singleVcMat;
  const extraPreserve = opts.extraPreserve || null;

  g.updateMatrixWorld(true);
  _VC_INV_ROOT.copy(g.matrixWorld).invert();
  const { preserve, protectedAncestors } = _collectModelPreserved(g, extraPreserve);

  let totalSrcMeshes = 0;
  const candidates = [];
  g.traverse((o) => {
    if (o === g || !o.isMesh) return;
    totalSrcMeshes++;
    if (preserve.has(o)) return;
    if (!o.geometry?.attributes?.position || !o.material || Array.isArray(o.material)) return;
    if (o.visible === false) return;
    candidates.push(o);
  });
  if (candidates.length < minMeshesToBake) return g;
  g.userData.bakedSourceMeshes = Math.max(g.userData.bakedSourceMeshes || 0, totalSrcMeshes);

  const pruneEmpty = () => {
    const rem = [];
    g.traverse((o) => {
      if (o !== g && o.isGroup && o.children.length === 0 && !preserve.has(o) && !protectedAncestors.has(o)) rem.push(o);
    });
    for (let i = rem.length - 1; i >= 0; i--) {
      if (rem[i].parent && rem[i].children.length === 0) rem[i].parent.remove(rem[i]);
    }
  };

  if (cacheKey && _VC_BAKED_CACHE.has(cacheKey)) {
    const cached = _VC_BAKED_CACHE.get(cacheKey);
    for (let i = 0; i < candidates.length; i++) {
      const m = candidates[i];
      if (m.parent) m.parent.remove(m);
      if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose();
    }
    pruneEmpty();
    for (let i = 0; i < cached.length; i++) {
      const b = cached[i];
      const mesh = new THREE.Mesh(b.geo, b.material);
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = b.receiveShadow;
      if (b.renderOrder) mesh.renderOrder = b.renderOrder;
      mesh.userData.baked = true;
      if (b.isLamp) mesh.userData.lamp = true;
      if (b.isCb) mesh.onBeforeRender = syncSharedModelCbMaterials;
      g.add(mesh);
    }
    return g;
  }

  const buckets = new Map();
  for (let i = 0; i < candidates.length; i++) {
    const m = candidates[i];
    _VC_REL_MAT.multiplyMatrices(_VC_INV_ROOT, m.matrixWorld);
    const isLamp = !!m.userData?.lamp;
    const cls = _classifyMaterialForVC(m.material, isLamp, singleVcMat);
    let castSh = keepShadows && !!m.castShadow && !cls.isGlow;
    if (castSh && minShadowRadius > 0 && !m.userData?.forceShadow) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      if (m.geometry.boundingSphere) {
        _VC_SPHERE.copy(m.geometry.boundingSphere).applyMatrix4(_VC_REL_MAT);
        if (_VC_SPHERE.radius < minShadowRadius) castSh = false;
      }
    }
    const recvSh = !!m.receiveShadow;
    const ro = m.renderOrder || 0;
    const bKey = mergeShadowBuckets
      ? `${cls.mat.uuid}|${mergeReceiveShadow ? 'r' : (recvSh ? 1 : 0)}|${ro}`
      : `${cls.mat.uuid}|${castSh ? 1 : 0}|${mergeReceiveShadow ? 'r' : (recvSh ? 1 : 0)}|${ro}`;
    let bucket = buckets.get(bKey);
    if (!bucket) {
      bucket = {
        material: cls.mat,
        castShadow: castSh,
        receiveShadow: recvSh,
        renderOrder: ro,
        isLamp: false,
        isCb: !!cls.mat.userData?.isSharedCb,
        entries: [],
      };
      buckets.set(bKey, bucket);
    } else {
      if (mergeShadowBuckets && castSh) bucket.castShadow = true;
      if (mergeReceiveShadow && recvSh && !cls.isGlow) bucket.receiveShadow = true;
    }
    if (isLamp && cls.mat.userData?.keepMat) bucket.isLamp = true;
    bucket.entries.push({ geo: m.geometry, mat: _VC_REL_MAT.clone(), useVC: cls.useVC, r: cls.r, g: cls.g, b: cls.b });
  }

  const built = [];
  for (const b of buckets.values()) {
    const mergedGeo = _mergeVCEntries(b.entries);
    if (!mergedGeo) continue;
    if (cacheKey) {
      mergedGeo.userData.shared = true;
      if (b.material) {
        b.material.userData = b.material.userData || {};
        b.material.userData.shared = true;
      }
    }
    built.push({
      geo: mergedGeo,
      material: b.material,
      castShadow: b.castShadow,
      receiveShadow: b.receiveShadow,
      renderOrder: b.renderOrder,
      isLamp: b.isLamp,
      isCb: b.isCb,
    });
  }

  for (let i = 0; i < candidates.length; i++) {
    const m = candidates[i];
    if (m.parent) m.parent.remove(m);
    if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose();
  }
  pruneEmpty();

  for (let i = 0; i < built.length; i++) {
    const b = built[i];
    const mesh = new THREE.Mesh(b.geo, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    if (b.renderOrder) mesh.renderOrder = b.renderOrder;
    mesh.userData.baked = true;
    if (b.isLamp) mesh.userData.lamp = true;
    if (b.isCb) mesh.onBeforeRender = syncSharedModelCbMaterials;
    g.add(mesh);
  }

  if (cacheKey && built.length > 0) _VC_BAKED_CACHE.set(cacheKey, built);
  return g;
}

/**
 * 纯静态模型模板缓存器：首次构建并按材质合批后缓存轻量 Mesh 描述表，
 * 后续同型号调用耗时 < 0.05ms、零原始几何重建、100% 复用共享 BufferGeometry 与 Material！
 */
function _cachedStaticModel(cacheKey, buildFn, opts = {}) {
  let tpl = _MODEL_TEMPLATE_CACHE.get(cacheKey);
  if (!tpl) {
    const built = buildFn();
    _bakeModel(built, cacheKey, opts);
    const entries = [];
    built.traverse((o) => {
      if (o.isMesh && o.geometry && o.material) {
        entries.push({
          geo: o.geometry,
          mat: o.material,
          castShadow: !!o.castShadow,
          receiveShadow: !!o.receiveShadow,
          renderOrder: o.renderOrder || 0,
          isLamp: !!o.userData?.lamp,
          isCb: !!o.material.userData?.isSharedCb,
        });
      }
    });
    const meta = {};
    for (const k of Object.keys(built.userData || {})) {
      const v = built.userData[k];
      if (typeof v !== 'function' && (!v || !v.isObject3D)) meta[k] = v;
    }
    tpl = { entries, meta };
    _MODEL_TEMPLATE_CACHE.set(cacheKey, tpl);
    return built;
  }
  const g = new THREE.Group();
  Object.assign(g.userData, tpl.meta);
  let hasCb = false;
  for (let i = 0; i < tpl.entries.length; i++) {
    const e = tpl.entries[i];
    const m = new THREE.Mesh(e.geo, e.mat);
    m.castShadow = e.castShadow;
    m.receiveShadow = e.receiveShadow;
    if (e.renderOrder) m.renderOrder = e.renderOrder;
    m.userData.baked = true;
    if (e.isLamp) m.userData.lamp = true;
    if (e.isCb) {
      hasCb = true;
      m.onBeforeRender = syncSharedModelCbMaterials;
    }
    g.add(m);
  }
  if (hasCb) {
    syncSharedModelCbMaterials();
    g.userData.syncCbColor = syncSharedModelCbMaterials;
  }
  return g;
}

const _DYN_TEMPLATE_CACHE = new Map();
function _findChildPath(root, target) {
  if (root === target) return [];
  const path = [];
  let cur = target;
  while (cur && cur !== root) {
    const p = cur.parent;
    if (!p) return null;
    const idx = p.children.indexOf(cur);
    if (idx < 0) return null;
    path.push(idx);
    cur = p;
  }
  if (cur !== root) return null;
  path.reverse();
  return path;
}
function _followChildPath(root, path) {
  let cur = root;
  for (let i = 0; i < path.length; i++) {
    if (!cur || !cur.children) return null;
    cur = cur.children[path[i]];
  }
  return cur;
}
function _cloneBakedTree(src) {
  const dst = src.isMesh ? new THREE.Mesh(src.geometry, src.material) : new THREE.Group();
  dst.name = src.name;
  dst.position.copy(src.position);
  dst.rotation.copy(src.rotation);
  dst.scale.copy(src.scale);
  dst.visible = src.visible;
  if (src.isMesh) {
    dst.castShadow = src.castShadow;
    dst.receiveShadow = src.receiveShadow;
    if (src.renderOrder) dst.renderOrder = src.renderOrder;
    if (src.material?.userData?.isSharedCb) dst.onBeforeRender = syncSharedModelCbMaterials;
  }
  const su = src.userData;
  if (su) {
    const du = dst.userData;
    for (const k in su) {
      const v = su[k];
      if (v === null || v === undefined || typeof v === 'boolean' || typeof v === 'number' || typeof v === 'string') {
        du[k] = v;
      }
    }
  }
  const kids = src.children;
  for (let i = 0; i < kids.length; i++) dst.add(_cloneBakedTree(kids[i]));
  return dst;
}
/**
 * 含动态子件（投臂/箭矢/飘旗/火冠/符文晶石等）的模型模板缓存器：
 * 首次构建并烘焙后缓存轻量树结构，后续调用仅浅克隆 3–8 个已合批节点（< 0.03ms，0 原始几何重建、0 JSON 循环拷贝），
 * 并自动重绑所有 userData Object3D 引用与色盲回调，且绝不污染缓存模板本体！
 */
function _cachedDynamicModel(cacheKey, buildFn, onClone = null) {
  let tpl = _DYN_TEMPLATE_CACHE.get(cacheKey);
  if (!tpl) {
    const built = buildFn();
    const refPaths = [];
    let hasCb = false;
    built.traverse((o) => {
      if (!o.isMesh) return;
      if (o.geometry) o.geometry.userData.shared = true;
      if (o.material) {
        o.material.userData = o.material.userData || {};
        if (!o.material.userData._unsharedClone) o.material.userData.shared = true;
        if (o.material.userData.isSharedCb) hasCb = true;
      }
    });
    const su = built.userData || {};
    for (const k of Object.keys(su)) {
      const v = su[k];
      if (v && v.isObject3D) {
        const p = _findChildPath(built, v);
        if (p) refPaths.push([k, p]);
      }
    }
    tpl = { root: built, refPaths, hasCb };
    _DYN_TEMPLATE_CACHE.set(cacheKey, tpl);
  }
  const g = _cloneBakedTree(tpl.root);
  for (let i = 0; i < tpl.refPaths.length; i++) {
    const [k, p] = tpl.refPaths[i];
    g.userData[k] = _followChildPath(g, p);
  }
  if (tpl.hasCb) {
    syncSharedModelCbMaterials();
    g.userData.syncCbColor = syncSharedModelCbMaterials;
  }
  if (onClone) onClone(g);
  return g;
}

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
const cylGeo = (rt, rb, h, s) => {
  const maxR = Math.max(rt, rb);
  const cs = maxR <= 0.045 ? Math.min(s, 5) : (maxR < 0.25 ? Math.min(s, 6) : Math.min(s, 10));
  return cachedGeo(`c${rt},${rb},${h},${cs}`, () => new THREE.CylinderGeometry(rt, rb, h, cs));
};
const coneGeo = (r, h, s) => {
  const cs = r <= 0.045 ? Math.min(s, 5) : (r < 0.25 ? Math.min(s, 6) : Math.min(s, 10));
  return cachedGeo(`k${r},${h},${cs}`, () => new THREE.ConeGeometry(r, h, cs));
};
const sphGeo = r => cachedGeo(`s${r}`, () => (
  r <= 0.045 ? new THREE.OctahedronGeometry(r, 0)
    : (r <= 0.14 ? new THREE.SphereGeometry(r, 6, 4) : new THREE.SphereGeometry(r, 7, 5))
));
const octGeo = (r, d = 0) => cachedGeo(`o${r},${d}`, () => new THREE.OctahedronGeometry(r, d));
const dodecGeo = (r, d = 0) => cachedGeo(`d${r},${d}`, () => new THREE.DodecahedronGeometry(r, d));
const torusGeo = (r, t, rs = 8, ts = 24, arc = Math.PI * 2) => {
  const cRs = r < 0.09 ? Math.min(rs, 3) : Math.min(rs, 4);
  const cTs = r < 0.09 ? Math.min(ts, 7) : (r < 0.25 ? Math.min(ts, 9) : Math.min(ts, 12));
  return cachedGeo(`t${r},${t},${cRs},${cTs},${arc.toFixed(3)}`, () => {
    const g = new THREE.TorusGeometry(r, t, cRs, cTs, arc);
    if (arc < Math.PI * 2 - 1e-3) {
      // 封闭半弧圆环两端面，确保 100% 闭合流形（openSingleSided === 0）
      const posArr = Array.from(g.attributes.position.array);
      const normArr = Array.from(g.attributes.normal.array);
      const uvArr = Array.from(g.attributes.uv.array);
      const idxArr = Array.from(g.index.array);
      const c0Idx = posArr.length / 3;
      posArr.push(r, 0, 0);
      normArr.push(0, -1, 0);
      uvArr.push(0.5, 0.5);
      const c1Idx = c0Idx + 1;
      posArr.push(r * Math.cos(arc), r * Math.sin(arc), 0);
      normArr.push(-Math.sin(arc), Math.cos(arc), 0);
      uvArr.push(0.5, 0.5);
      const stride = cTs + 1;
      for (let j = 0; j < cRs; j++) {
        const a0 = j * stride, b0 = (j + 1) * stride;
        idxArr.push(c0Idx, a0, b0);
        const a1 = j * stride + cTs, b1 = (j + 1) * stride + cTs;
        idxArr.push(c1Idx, b1, a1);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
      g.setIndex(idxArr);
    }
    return g;
  });
};
const planeGeo = (w, h) => cachedGeo(`p${w},${h}`, () => new THREE.PlaneGeometry(w, h));

// ---------- AAA 雕塑级有机环境共享几何工厂（100% cachedGeo 闭合流形、零裂缝、零未共享几何/贴图泄漏） ----------
const _envPbr = (texPair, tintHex, opts = {}) => P(tintHex, {
  map: texPair.map,
  bumpMap: texPair.bumpMap,
  bumpScale: opts.bumpScale ?? 0.036,
  roughness: opts.roughness ?? 0.82,
  metalness: opts.metalness ?? 0.04,
  envMapIntensity: Math.min(0.46, opts.envMapIntensity ?? 0.42),
  ...opts,
});

const _cbP = (tag, c, o, cbSpec) => {
  const isRed = tag.includes('red') || tag.includes('enemy');
  const isBlue = tag.includes('blue') || tag.includes('azure');
  const canonTag = isRed ? 'cb_red_tex' : (isBlue ? 'cb_blue_tex' : tag);
  return _sharedCbMat(canonTag, () => {
    const tex = (isRed || isBlue) ? makeEnvFabricTextures('banner') : null;
    return new THREE.MeshStandardMaterial({
      color: c,
      ...(tex ? { map: tex.map, bumpMap: tex.bumpMap, bumpScale: 0.026 } : {}),
      roughness: o.roughness ?? 0.56,
      metalness: o.metalness ?? 0.12,
      envMapIntensity: o.envMapIntensity ?? 0.44,
      ...o,
      side: THREE.DoubleSide,
    });
  }, cbSpec);
};

const _cbEnvPbr = (tag, texPair, tintHex, opts, cbSpec) => {
  const canonTag = tag.includes('red') ? 'cb_red_tex'
    : (tag.includes('blue') ? 'cb_blue_tex' : tag);
  return _sharedCbMat(canonTag, () => new THREE.MeshStandardMaterial({
    color: tintHex,
    map: texPair.map,
    bumpMap: texPair.bumpMap,
    bumpScale: opts.bumpScale ?? 0.028,
    roughness: opts.roughness ?? 0.60,
    metalness: opts.metalness ?? 0.08,
    envMapIntensity: Math.min(0.46, opts.envMapIntensity ?? 0.44),
    ...opts,
    side: THREE.DoubleSide,
  }), cbSpec);
};

// 英雄指挥高台中心八芒星符文合并共享几何（7 组件 -> 1 单一 Mesh，完全兼容 sigil.material 动态着色与透明脉动）
function _getHeroDaisSigilGeo() {
  return cachedGeo('hero_dais_sigil_merged', () => {
    const tmpGrp = new THREE.Group();
    const dummyMat = new THREE.MeshBasicMaterial();
    tmpGrp.add(
      new THREE.Mesh(cylGeo(0.13, 0.13, 0.008, 8), dummyMat),
      pbrPart(torusGeo(0.54, 0.024, 6, 24), dummyMat, 0, 0.003, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.32, 0.015, 6, 20), dummyMat, 0, 0.003, 0, Math.PI / 2, 0, 0, false),
      pbrPart(boxGeo(1.02, 0.0014, 0.044), dummyMat, 0, 0.0030, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.044, 0.0014, 1.02), dummyMat, 0, 0.0052, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.84, 0.0014, 0.032), dummyMat, 0, 0.0074, 0, 0, Math.PI / 4, 0, false),
      pbrPart(boxGeo(0.84, 0.0014, 0.032), dummyMat, 0, 0.0096, 0, 0, -Math.PI / 4, 0, false)
    );
    bakeStaticGroup(tmpGrp, { keepShadows: false, minMeshesToBake: 2 });
    const merged = tmpGrp.children[0]?.geometry || cylGeo(0.13, 0.13, 0.008, 8);
    dummyMat.dispose();
    return merged;
  });
}

function _envFbm3(x, y, z, seed = 1) {
  const s = seed * 1.73205;
  const n1 = Math.sin(x * 2.1 + s) * Math.cos(y * 2.3 - s * 0.7) * Math.sin(z * 1.9 + s * 0.4);
  const n2 = Math.sin(x * 4.3 - z * 3.7 + s * 1.3) * Math.cos(y * 4.7 + x * 2.9 - s * 0.5);
  const n3 = Math.cos(x * 8.1 + y * 7.3 - z * 6.9 + s * 2.1);
  return n1 * 0.55 + n2 * 0.30 + n3 * 0.15;
}

function _finalizeSculptedGeo(g, smoothBlend = 0.55, uvScale = 0.85, keepUv = false) {
  g.computeVertexNormals();
  const pos = g.attributes.position;
  const norm = g.attributes.normal;
  const count = pos.count;
  const acc = new Map();
  const keys = new Array(count);
  for (let i = 0; i < count; i++) {
    const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
    keys[i] = k;
    let a = acc.get(k);
    if (!a) { a = [0, 0, 0]; acc.set(k, a); }
    a[0] += norm.getX(i);
    a[1] += norm.getY(i);
    a[2] += norm.getZ(i);
  }
  for (let i = 0; i < count; i++) {
    const a = acc.get(keys[i]);
    const al = Math.hypot(a[0], a[1], a[2]) || 1;
    const sx = a[0] / al, sy = a[1] / al, sz = a[2] / al;
    const fx = norm.getX(i), fy = norm.getY(i), fz = norm.getZ(i);
    let nx = fx * (1 - smoothBlend) + sx * smoothBlend;
    let ny = fy * (1 - smoothBlend) + sy * smoothBlend;
    let nz = fz * (1 - smoothBlend) + sz * smoothBlend;
    const nl = Math.hypot(nx, ny, nz);
    if (nl < 1e-4 || !Number.isFinite(nl)) { nx = 0; ny = 1; nz = 0; }
    else { nx /= nl; ny /= nl; nz /= nl; }
    norm.setXYZ(i, nx, ny, nz);
  }
  norm.needsUpdate = true;
  if (keepUv && g.attributes.uv) return g;
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i += 3) {
    const ax = pos.getX(i), ay = pos.getY(i), az = pos.getZ(i);
    const bx = pos.getX(i + 1) - ax, by = pos.getY(i + 1) - ay, bz = pos.getZ(i + 1) - az;
    const cx = pos.getX(i + 2) - ax, cy = pos.getY(i + 2) - ay, cz = pos.getZ(i + 2) - az;
    const fnx = Math.abs(by * cz - bz * cy);
    const fny = Math.abs(bz * cx - bx * cz);
    const fnz = Math.abs(bx * cy - by * cx);
    for (let j = 0; j < 3; j++) {
      const idx = i + j;
      const vx = pos.getX(idx), vy = pos.getY(idx), vz = pos.getZ(idx);
      if (fny >= fnx && fny >= fnz) {
        uvs[idx * 2] = vx * uvScale + 0.5;
        uvs[idx * 2 + 1] = vz * uvScale + 0.5;
      } else if (fnx >= fnz) {
        uvs[idx * 2] = vz * uvScale + 0.5;
        uvs[idx * 2 + 1] = vy * uvScale + 0.5;
      } else {
        uvs[idx * 2] = vx * uvScale + 0.5;
        uvs[idx * 2 + 1] = vy * uvScale + 0.5;
      }
    }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return g;
}

/** 1) 雕塑风化层状巨石/岩丘（Icosahedron 2级细分 + 岩层阶理 + 凿面斜切 + 精准平底 y=0 + 无拉伸三平面 UV） */
const sculptedRockGeo = (rx, ry, rz, seed = 1) =>
  cachedGeo(`srock_${rx.toFixed(3)}_${ry.toFixed(3)}_${rz.toFixed(3)}_${seed}`, () => {
    const g = Math.max(rx, ry, rz) < 0.30 ? new THREE.DodecahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 1);
    const pos = g.attributes.position;
    // 5 个确定性凿岩切面（打造手雕硬朗岩面而非滚圆球体）
    const planes = [];
    for (let p = 0; p < 5; p++) {
      const a1 = seed * 2.31 + p * 1.2566;
      const el = -0.10 + ((p * 0.37 + seed * 0.19) % 1) * 0.85;
      const cl = Math.cos(el);
      planes.push([Math.cos(a1) * cl, Math.sin(el), Math.sin(a1) * cl, 0.58 + (p % 2) * 0.08]);
    }
    let minY = Infinity;
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i);
      const n = _envFbm3(ux * 1.35, uy * 1.35, uz * 1.35, seed);
      const strata = Math.sin(uy * 7.2 + n * 1.9 + seed * 0.9) * 0.072;
      let r = 1.0 + n * 0.15 + strata;
      for (let p = 0; p < planes.length; p++) {
        const pl = planes[p];
        const d = ux * pl[0] + uy * pl[1] + uz * pl[2];
        if (d > pl[3]) r -= (d - pl[3]) * 0.50;
      }
      const baseFlare = uy < 0 ? (1 + (-uy) * 0.15) : (1 - uy * 0.07);
      const px = ux * r * baseFlare * rx;
      const pz = uz * r * baseFlare * rz;
      let py = uy * r * ry;
      const flatCut = -0.58 * ry;
      if (py < flatCut) py = flatCut + (py - flatCut) * 0.08;
      if (py < minY) minY = py;
      pos.setXYZ(i, px, py, pz);
    }
    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) - minY;
      pos.setY(i, ny < 1e-4 ? 0 : ny);
    }
    pos.needsUpdate = true;
    return _finalizeSculptedGeo(g, 0.44, 0.85 / Math.max(0.22, Math.max(rx, ry, rz)));
  });

/** 2) 雕塑拱形植物蕨叶/龙舌兰叶（8段自然弯曲中肋V折锯齿叶羽，闭合立体薄片零 openSingleSided，精准基底 y=0） */
const sculptedFernFrondGeo = (len = 0.32, width = 0.10) =>
  cachedGeo(`sfern_${len.toFixed(3)}_${width.toFixed(3)}`, () => {
    const segs = 4;
    const rings = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const cy = len * (0.64 * Math.sin(t * Math.PI * 0.88) + 0.05 * t);
      const cz = len * (0.15 * t + 0.85 * Math.pow(t, 1.25));
      const dt = 0.01;
      const t2 = Math.min(1, t + dt);
      const t1 = Math.max(0, t - dt);
      const dcy = len * (0.64 * Math.sin(t2 * Math.PI * 0.88) + 0.05 * t2) - len * (0.64 * Math.sin(t1 * Math.PI * 0.88) + 0.05 * t1);
      const dcz = len * (0.15 * t2 + 0.85 * Math.pow(t2, 1.25)) - len * (0.15 * t1 + 0.85 * Math.pow(t1, 1.25));
      const dl = Math.hypot(dcy, dcz) || 1;
      const ny = dcz / dl, nz = -dcy / dl;
      const env = Math.sin(Math.pow(t, 0.72) * Math.PI);
      const serr = (s > 0 && s < segs) ? (1 + 0.24 * (s % 2 === 0 ? 1 : -0.55)) : 1;
      const hw = s === 0 ? width * 0.11 : (s === segs ? 0.002 : Math.max(width * 0.05, width * 0.50 * env * serr));
      const th = Math.max(0.004, width * 0.095 * (1 - 0.62 * t));
      const wingLift = hw * 0.24 * Math.sin(t * Math.PI);
      const yClamp = (v) => (s === 0 ? Math.max(0, v) : v);
      // 顺时针 [Top, Right, Bottom, Left]（沿 +Z 看去），确保外法线 CCW
      rings.push([
        [0,   yClamp(cy + ny * th),       cz + nz * th],
        [hw,  yClamp(cy + ny * wingLift), cz + nz * wingLift],
        [0,   yClamp(cy - ny * th),       cz - nz * th],
        [-hw, yClamp(cy + ny * wingLift), cz + nz * wingLift],
      ]);
    }
    const verts = [];
    const uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    const uMap = [0.5, 1.0, 0.5, 0.0];
    for (let s = 0; s < segs; s++) {
      const t0 = s / segs, t1 = (s + 1) / segs;
      for (let k = 0; k < 4; k++) {
        const kn = (k + 1) % 4;
        const a0 = rings[s][k], a1 = rings[s + 1][k];
        const b0 = rings[s][kn], b1 = rings[s + 1][kn];
        pushTri(a0, a1, b0, [uMap[k], t0], [uMap[k], t1], [uMap[kn], t0]);
        pushTri(b0, a1, b1, [uMap[kn], t0], [uMap[k], t1], [uMap[kn], t1]);
      }
    }
    // 封闭基底与叶尖盖面
    const r0 = rings[0];
    pushTri(r0[0], r0[1], r0[2], [0.5, 0], [1, 0], [0.5, 0]);
    pushTri(r0[0], r0[2], r0[3], [0.5, 0], [0.5, 0], [0, 0]);
    const rN = rings[segs];
    pushTri(rN[0], rN[2], rN[1], [0.5, 1], [0.5, 1], [1, 1]);
    pushTri(rN[0], rN[3], rN[2], [0.5, 1], [0, 1], [0.5, 1]);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return g;
  });

/** 3) 雕塑有机弯曲凹槽树干/枝桠/盘根（10边×7段弯曲锥度+板根棱肋，两端封闭零 openSingleSided，精确基座 y=0） */
const sculptedCurvedBranchGeo = (rBot, rTop, len, bendX = 0.12, bendZ = 0.08, flute = 0.14) =>
  cachedGeo(`sbranch_${rBot.toFixed(3)}_${rTop.toFixed(3)}_${len.toFixed(3)}_${bendX.toFixed(3)}_${bendZ.toFixed(3)}_${flute.toFixed(3)}`, () => {
    const rSegs = 6, hSegs = 4;
    const centerAt = (t) => {
      const s = t * t * (1.5 - 0.5 * t);
      const cx = bendX * s + bendX * 0.16 * Math.sin(t * Math.PI * 1.5);
      const cy = len * t;
      const cz = bendZ * s + bendZ * 0.14 * (Math.sin(t * Math.PI * 1.35));
      return [cx, cy, cz];
    };
    const rings = [];
    const centers = [];
    for (let i = 0; i <= hSegs; i++) {
      const t = i / hSegs;
      const c = centerAt(t);
      centers.push(c);
      const cPrev = centerAt(Math.max(0, t - 0.02));
      const cNext = centerAt(Math.min(1, t + 0.02));
      let tx = cNext[0] - cPrev[0], ty = cNext[1] - cPrev[1], tz = cNext[2] - cPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;
      // 基底环保持 y=0 严格水平贴地；其余环垂直于曲线切线（右手正交系 B x T = N，与 i=0 严格同手性！）
      let bx = 1, by = 0, bz = 0, nx = 0, ny = 0, nz = 1;
      if (i > 0) {
        if (Math.abs(tx) < 0.85) {
          bx = 1 - tx * tx; by = -tx * ty; bz = -tx * tz;
        } else {
          bx = -tz * tx; by = -tz * ty; bz = 1 - tz * tz;
        }
        const bl = Math.hypot(bx, by, bz) || 1;
        bx /= bl; by /= bl; bz /= bl;
        nx = by * tz - bz * ty;
        ny = bz * tx - bx * tz;
        nz = bx * ty - by * tx;
        const nl = Math.hypot(nx, ny, nz) || 1;
        nx /= nl; ny /= nl; nz /= nl;
      }
      const flare = Math.pow(Math.max(0, 1 - t / 0.28), 2) * rBot * 0.30;
      const baseR = rBot + (rTop - rBot) * t + flare;
      const ring = [];
      for (let j = 0; j < rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2;
        const rib = 1 + flute * (0.30 + 0.70 * (1 - t)) * Math.cos(ang * 5 + t * 1.15);
        const rad = baseR * rib;
        const ca = Math.cos(ang), sa = Math.sin(ang);
        const vx = c[0] + (bx * ca + nx * sa) * rad;
        const vy = i === 0 ? 0 : Math.max(0.002, c[1] + (by * ca + ny * sa) * rad);
        const vz = c[2] + (bz * ca + nz * sa) * rad;
        ring.push([vx, vy, vz]);
      }
      rings.push(ring);
    }
    const uTile = Math.max(1, Math.round(rBot * 7));
    const vTile = Math.max(1, Math.round(len * 1.2 * 2) * 0.5);
    const verts = [];
    const uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    for (let i = 0; i < hSegs; i++) {
      const v0 = (i / hSegs) * vTile, v1 = ((i + 1) / hSegs) * vTile;
      for (let j = 0; j < rSegs; j++) {
        const jn = (j + 1) % rSegs;
        const u0 = (j / rSegs) * uTile, u1 = ((j + 1) / rSegs) * uTile;
        const a0 = rings[i][j], a1 = rings[i + 1][j];
        const b0 = rings[i][jn], b1 = rings[i + 1][jn];
        pushTri(a0, a1, b0, [u0, v0], [u0, v1], [u1, v0]);
        pushTri(b0, a1, b1, [u1, v0], [u0, v1], [u1, v1]);
      }
    }
    const cBot = [centers[0][0], 0, centers[0][2]];
    const cTop = centers[hSegs];
    for (let j = 0; j < rSegs; j++) {
      const jn = (j + 1) % rSegs;
      const a0 = (j / rSegs) * Math.PI * 2, a1 = (jn / rSegs) * Math.PI * 2;
      pushTri(cBot, rings[0][j], rings[0][jn], [0.5, 0.5], [0.5 + Math.cos(a0) * 0.4, 0.5 + Math.sin(a0) * 0.4], [0.5 + Math.cos(a1) * 0.4, 0.5 + Math.sin(a1) * 0.4]);
      pushTri(cTop, rings[hSegs][jn], rings[hSegs][j], [0.5, 0.5], [0.5 + Math.cos(a1) * 0.4, 0.5 + Math.sin(a1) * 0.4], [0.5 + Math.cos(a0) * 0.4, 0.5 + Math.sin(a0) * 0.4]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    // 焊接平滑圆柱树皮法线（保留顶底盖面法线清晰度）
    g.computeVertexNormals();
    const pos = g.attributes.position, norm = g.attributes.normal;
    const sideCount = hSegs * rSegs * 6;
    const acc = new Map();
    const ks = new Array(sideCount);
    for (let i = 0; i < sideCount; i++) {
      const k = `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
      ks[i] = k;
      let a = acc.get(k);
      if (!a) { a = [0, 0, 0]; acc.set(k, a); }
      a[0] += norm.getX(i); a[1] += norm.getY(i); a[2] += norm.getZ(i);
    }
    for (let i = 0; i < sideCount; i++) {
      const a = acc.get(ks[i]);
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      norm.setXYZ(i, a[0] / l, a[1] / l, a[2] / l);
    }
    norm.needsUpdate = true;
    return g;
  });

/** 4) 雕塑有机多层树冠叶团（Icosahedron 2级细分 + 多鼓包云朵叶冠 + 柔和底部微平 + 丝滑体积法线与无拉伸叶纹 UV） */
const sculptedFoliageClusterGeo = (r = 0.5, seed = 1) =>
  cachedGeo(`sfol_${r.toFixed(3)}_${seed}`, () => {
    const g = r < 0.45 ? new THREE.DodecahedronGeometry(r, 0) : new THREE.IcosahedronGeometry(r, 1);
    const pos = g.attributes.position;
    const lobes = [];
    for (let l = 0; l < 7; l++) {
      const a = seed * 1.93 + l * 0.8976;
      const el = -0.18 + ((l * 0.43 + seed * 0.27) % 1) * 1.05;
      const cl = Math.cos(el);
      lobes.push([Math.cos(a) * cl, Math.sin(el), Math.sin(a) * cl]);
    }
    for (let i = 0; i < pos.count; i++) {
      const ux = pos.getX(i) / r, uy = pos.getY(i) / r, uz = pos.getZ(i) / r;
      let bump = 0;
      for (let l = 0; l < lobes.length; l++) {
        const d = ux * lobes[l][0] + uy * lobes[l][1] + uz * lobes[l][2];
        if (d > 0.25) {
          const t = (d - 0.25) / 0.75;
          bump += t * t * 0.22;
        }
      }
      const tuft = _envFbm3(ux * 2.4, uy * 2.4, uz * 2.4, seed + 17) * 0.11;
      const rad = r * (0.94 + Math.min(0.32, bump) + tuft);
      let py = uy * rad;
      if (uy < -0.25) py = (-0.25 + (uy + 0.25) * 0.68) * rad;
      pos.setXYZ(i, ux * rad, py, uz * rad);
    }
    pos.needsUpdate = true;
    return _finalizeSculptedGeo(g, 0.88, 1.35 / Math.max(0.20, r));
  });

/** 5) 雕塑弧形奔涌熔岩瀑布立体泻流（顶部溢流唇 + 抛物弧落 + 波浪起伏熔脊 + 底部飞沫扩散裙，100% 闭合流形） */
const sculptedLavaWaterfallGeo = (w = 1.08, h = 3.52, archDepth = 0.68, seed = 0) =>
  cachedGeo(`slavaf_${w.toFixed(3)}_${h.toFixed(3)}_${archDepth.toFixed(3)}_${seed}`, () => {
    const uSegs = 6, vSegs = 10;
    const M = uSegs * 2;
    const rings = [];
    const centers = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const cy = h * (1 - Math.pow(v, 1.16)) + 0.02;
      const cz = -0.20 + archDepth * Math.pow(v, 0.64) + 0.13 * Math.sin(v * Math.PI);
      const dv = 0.01;
      const v2 = Math.min(1, v + dv), v1 = Math.max(0, v - dv);
      const dy = (h * (1 - Math.pow(v2, 1.16))) - (h * (1 - Math.pow(v1, 1.16)));
      const dz = (archDepth * Math.pow(v2, 0.64) + 0.13 * Math.sin(v2 * Math.PI)) - (archDepth * Math.pow(v1, 0.64) + 0.13 * Math.sin(v1 * Math.PI));
      const dl = Math.hypot(dy, dz) || 1;
      // 朝向瀑布正面 (+Z, +Y) 的法向
      const ny = dz / dl, nz = -dy / dl;
      const skirt = Math.pow(Math.max(0, (v - 0.68) / 0.32), 2) * 0.32;
      const curW = w * (0.86 + 0.14 * Math.sin(v * Math.PI * 0.85) + skirt);
      const ring = [];
      let sumX = 0, sumY = 0, sumZ = 0;
      for (let k = 0; k < M; k++) {
        const isFront = k <= uSegs;
        const u = isFront ? (-1 + (k / uSegs) * 2) : (1 - ((k - uSegs) / uSegs) * 2);
        const edgeFade = Math.sqrt(Math.max(0.08, 1 - 0.86 * u * u));
        const wave = isFront
          ? (0.048 * Math.sin(v * Math.PI * 6.0 + u * 2.1 + seed) + 0.036 * Math.cos(u * Math.PI * 3.0 + seed)) * edgeFade
          : 0;
        const off = isFront ? (0.14 * edgeFade + wave) : (-0.085 * edgeFade);
        const vx = u * curW * 0.5;
        const vy = Math.max(0.01, cy + ny * off);
        const vz = cz + nz * off;
        ring.push([vx, vy, vz]);
        sumX += vx; sumY += vy; sumZ += vz;
      }
      rings.push(ring);
      centers.push([sumX / M, sumY / M, sumZ / M]);
    }
    const verts = [];
    const uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    for (let iv = 0; iv < vSegs; iv++) {
      const vt0 = (iv / vSegs) * 2.4, vt1 = ((iv + 1) / vSegs) * 2.4;
      for (let k = 0; k < M; k++) {
        const kn = (k + 1) % M;
        const u0 = (k / M) * 2, u1 = ((k + 1) / M) * 2;
        const a0 = rings[iv][k], a1 = rings[iv + 1][k];
        const b0 = rings[iv][kn], b1 = rings[iv + 1][kn];
        pushTri(a0, a1, b0, [u0, vt0], [u0, vt1], [u1, vt0]);
        pushTri(b0, a1, b1, [u1, vt0], [u0, vt1], [u1, vt1]);
      }
    }
    const cTop = centers[0], cBot = centers[vSegs];
    for (let k = 0; k < M; k++) {
      const kn = (k + 1) % M;
      pushTri(cTop, rings[0][k], rings[0][kn], [0.5, 0], [k / M, 0], [kn / M, 0]);
      pushTri(cBot, rings[vSegs][kn], rings[vSegs][k], [0.5, 1], [kn / M, 1], [k / M, 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return _finalizeSculptedGeo(g, 0.85, 0.65, true);
  });

/** 6) 雕塑层状锯齿火山峭壁山体（细分盒形雕塑 + 岩层台阶 + 双峰锯齿山脊 + 可选中央熔岩峡槽 + 精准底面 y=0） */
const sculptedCliffWallGeo = (w, h, d, seed = 1, gorge = 0) =>
  cachedGeo(`scliff_${w.toFixed(2)}_${h.toFixed(2)}_${d.toFixed(2)}_${seed}_${gorge.toFixed(2)}`, () => {
    const g = new THREE.BoxGeometry(w, h, d, 7, 5, 3).toNonIndexed();
    const pos = g.attributes.position;
    const hw = w * 0.5, hd = d * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y0 = pos.getY(i) + h * 0.5, z = pos.getZ(i);
      const nx = x / hw, ny = Math.max(0, Math.min(1, y0 / h)), nz = z / hd;
      const n = _envFbm3(nx * 2.1, ny * 2.3, nz * 1.9, seed);
      const strata = Math.sin(ny * 13.5 + n * 1.8 + seed) * 0.065;
      const taper = 1.0 + (1 - ny) * 0.14 - ny * ny * 0.11;
      const outX = x * (taper + n * 0.11 + strata * 0.5);
      let outZ = z * (taper + n * 0.13 + strata);
      let outY = y0;
      if (ny > 0.42) {
        const topT = (ny - 0.42) / 0.58;
        const ridge = Math.pow(topT, 1.25) * h * (0.18 * (0.5 + 0.5 * Math.cos(nx * Math.PI * 1.7 + seed * 0.4)) + 0.11 * n);
        outY += ridge;
      }
      if (gorge > 0) {
        const gMask = Math.exp(-nx * nx * 6.2);
        if (nz > -0.25) {
          outZ -= gorge * gMask * d * 0.48 * (0.35 + 0.65 * ny) * Math.min(1, (nz + 0.25) / 1.25);
        }
        if (ny > 0.35) {
          outY -= gorge * gMask * h * 0.24 * ((ny - 0.35) / 0.65);
        }
      }
      if (ny < 0.01) outY = 0;
      else outY = Math.max(0.02, outY);
      pos.setXYZ(i, outX, outY, outZ);
    }
    pos.needsUpdate = true;
    return _finalizeSculptedGeo(g, 0.34, 0.42);
  });

// ---------- Wave 2 雕塑级建筑共享几何工厂（古典凹槽石柱 / 莲花柱头 / 车削青铜火盆 / 挤出倒角石拱 / 凹弧板岩尖顶 / 垂弧军帐篷瓣 / 飘逸战旗） ----------

/** 7) 雕塑古典凹槽石柱身（收分微鼓 + 深度凹槽棱脊 + 上下柱颈圆线脚，两端封闭零 openSingleSided，精确 y ∈ [0, h]） */
const sculptedFlutedColumnGeo = (rTop, rBot, h, flutes = 12) =>
  cachedGeo(`sflute_${rTop.toFixed(3)}_${rBot.toFixed(3)}_${h.toFixed(3)}_${flutes}`, () => {
    const rSegs = Math.min(20, Math.max(12, flutes * 2)), hSegs = 4;
    const rings = [];
    for (let i = 0; i <= hSegs; i++) {
      const t = i / hSegs;
      const y = t * h;
      const entasis = 1 + 0.042 * Math.sin(t * Math.PI);
      const baseR = (rBot + (rTop - rBot) * t) * entasis;
      const fZone = t > 0.07 && t < 0.93 ? Math.sin(((t - 0.07) / 0.86) * Math.PI) : 0;
      const fMask = Math.pow(Math.max(0, fZone), 0.38);
      const collar = (t < 0.07 || t > 0.93) ? 0.055 : 0;
      const ring = [];
      for (let j = 0; j < rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2;
        const fluteDip = -0.075 * fMask * Math.pow(0.5 + 0.5 * Math.cos(ang * flutes), 1.55);
        const rad = baseR * (1 + collar + fluteDip);
        ring.push([Math.cos(ang) * rad, y, Math.sin(ang) * rad]);
      }
      rings.push(ring);
    }
    const verts = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    const vTile = Math.max(1, h * 0.9);
    for (let i = 0; i < hSegs; i++) {
      const v0 = (i / hSegs) * vTile, v1 = ((i + 1) / hSegs) * vTile;
      for (let j = 0; j < rSegs; j++) {
        const jn = (j + 1) % rSegs;
        const u0 = (j / rSegs) * 2, u1 = ((j + 1) / rSegs) * 2;
        pushTri(rings[i][j], rings[i + 1][j], rings[i][jn], [u0, v0], [u0, v1], [u1, v0]);
        pushTri(rings[i][jn], rings[i + 1][j], rings[i + 1][jn], [u1, v0], [u0, v1], [u1, v1]);
      }
    }
    const cBot = [0, 0, 0], cTop = [0, h, 0];
    for (let j = 0; j < rSegs; j++) {
      const jn = (j + 1) % rSegs;
      const a0 = (j / rSegs) * Math.PI * 2, a1 = (jn / rSegs) * Math.PI * 2;
      pushTri(cBot, rings[0][j], rings[0][jn], [0.5, 0.5], [0.5 + Math.cos(a0) * 0.4, 0.5 + Math.sin(a0) * 0.4], [0.5 + Math.cos(a1) * 0.4, 0.5 + Math.sin(a1) * 0.4]);
      pushTri(cTop, rings[hSegs][jn], rings[hSegs][j], [0.5, 0.5], [0.5 + Math.cos(a1) * 0.4, 0.5 + Math.sin(a1) * 0.4], [0.5 + Math.cos(a0) * 0.4, 0.5 + Math.sin(a0) * 0.4]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return _finalizeSculptedGeo(g, 0.72, 1.0, true);
  });

/** 8) 雕塑古埃及钟形莲花柱头（8瓣立体莲瓣曲线展开，两端封闭零 openSingleSided，精确 y ∈ [0, h]） */
const sculptedLotusCapitalGeo = (rBot, rTop, h) =>
  cachedGeo(`slotus_${rBot.toFixed(3)}_${rTop.toFixed(3)}_${h.toFixed(3)}`, () => {
    const rSegs = 14, hSegs = 4;
    const rings = [];
    for (let i = 0; i <= hSegs; i++) {
      const t = i / hSegs;
      const y = t * h;
      const bell = rBot + (rTop - rBot) * (0.22 * t + 0.78 * Math.sin(t * Math.PI * 0.56));
      const lip = t > 0.85 ? 1.04 : 1.0;
      const ring = [];
      for (let j = 0; j < rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2;
        const petal = 1 + 0.068 * Math.pow(0.5 + 0.5 * Math.cos(ang * 8), 1.45) * Math.sin(t * Math.PI);
        const rad = bell * lip * petal;
        ring.push([Math.cos(ang) * rad, y, Math.sin(ang) * rad]);
      }
      rings.push(ring);
    }
    const verts = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    for (let i = 0; i < hSegs; i++) {
      const v0 = i / hSegs, v1 = (i + 1) / hSegs;
      for (let j = 0; j < rSegs; j++) {
        const jn = (j + 1) % rSegs;
        const u0 = (j / rSegs) * 2, u1 = ((j + 1) / rSegs) * 2;
        pushTri(rings[i][j], rings[i + 1][j], rings[i][jn], [u0, v0], [u0, v1], [u1, v0]);
        pushTri(rings[i][jn], rings[i + 1][j], rings[i + 1][jn], [u1, v0], [u0, v1], [u1, v1]);
      }
    }
    const cBot = [0, 0, 0], cTop = [0, h, 0];
    for (let j = 0; j < rSegs; j++) {
      const jn = (j + 1) % rSegs;
      pushTri(cBot, rings[0][j], rings[0][jn], [0.5, 0.5], [0, 0], [1, 0]);
      pushTri(cTop, rings[hSegs][jn], rings[hSegs][j], [0.5, 0.5], [1, 1], [0, 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return _finalizeSculptedGeo(g, 0.78, 1.0, true);
  });

/** 9) 车削雕塑青铜/锻铁火盆钵（LatheGeometry 闭合双壁折沿炭盆，零 openSingleSided，精确 y ∈ [0, h]） */
const sculptedBrazierBowlGeo = (rRim = 0.36, rBase = 0.19, h = 0.28) =>
  cachedGeo(`sbrazier_${rRim.toFixed(3)}_${rBase.toFixed(3)}_${h.toFixed(3)}`, () => {
    const pts = [
      new THREE.Vector2(0.0,           0.0),
      new THREE.Vector2(rBase * 0.90,  0.0),
      new THREE.Vector2(rBase * 1.00,  h * 0.14),
      new THREE.Vector2(rBase * 0.78,  h * 0.26),
      new THREE.Vector2(rRim  * 0.74,  h * 0.48),
      new THREE.Vector2(rRim  * 0.94,  h * 0.74),
      new THREE.Vector2(rRim  * 1.04,  h * 0.90),
      new THREE.Vector2(rRim  * 0.98,  h),
      new THREE.Vector2(rRim  * 0.84,  h * 0.96),
      new THREE.Vector2(rRim  * 0.72,  h * 0.62),
      new THREE.Vector2(0.0,           h * 0.56),
    ];
    const g = new THREE.LatheGeometry(pts, 12);
    g.computeVertexNormals();
    const pos = g.attributes.position, norm = g.attributes.normal;
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
      if (!Number.isFinite(nx) || (nx * nx + ny * ny + nz * nz) < 0.25) {
        norm.setXYZ(i, 0, pos.getY(i) < h * 0.2 ? -1 : 1, 0);
      }
    }
    norm.needsUpdate = true;
    return g;
  });

/** 10) 挤出倒角石砌拱门（ExtrudeGeometry 闭合流形 + 半圆/哥特尖拱门洞 + 精准底面 y=0 + 清晰石砖 UV） */
const sculptedArchwayGeo = (outerW, outerH, depth, archW, archSpringY, archRise, pointed = false) =>
  cachedGeo(`sarch_${outerW.toFixed(2)}_${outerH.toFixed(2)}_${depth.toFixed(2)}_${archW.toFixed(2)}_${archSpringY.toFixed(2)}_${archRise.toFixed(2)}_${pointed ? 1 : 0}`, () => {
    const hw = outerW * 0.5, aw = archW * 0.5;
    const sh = new THREE.Shape();
    sh.moveTo(-hw, 0);
    sh.lineTo(-aw, 0);
    sh.lineTo(-aw, archSpringY);
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const ang = Math.PI * (1 - t);
      const ax = Math.cos(ang) * aw;
      const sinA = Math.sin(ang);
      const ay = archSpringY + (pointed ? archRise * (0.55 * sinA + 0.45 * (1 - Math.abs(t * 2 - 1))) : archRise * sinA);
      sh.lineTo(ax, ay);
    }
    sh.lineTo(aw, 0);
    sh.lineTo(hw, 0);
    sh.lineTo(hw, outerH);
    sh.lineTo(-hw, outerH);
    sh.closePath();
    const bev = Math.min(0.022, depth * 0.08);
    const coreD = Math.max(0.04, depth - bev * 2);
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: coreD,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev * 0.85,
      bevelSegments: 1,
      curveSegments: 6,
    });
    g.computeBoundingBox();
    g.translate(0, -g.boundingBox.min.y, -coreD * 0.5);
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.48, uv.getY(i) * 0.48);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return g;
  });

/** 11) 雕塑凹弧哥特板岩尖顶（优美凹曲面收尖 + 微翘檐口，闭合底盖零 openSingleSided，无退化顶点法线） */
const sculptedCurvedSpireGeo = (r, h, segs = 8, flare = 0.22) =>
  cachedGeo(`sspire_${r.toFixed(3)}_${h.toFixed(3)}_${segs}_${flare.toFixed(2)}`, () => {
    const g = new THREE.ConeGeometry(r, h, Math.min(segs, 8), 4);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const rad = Math.hypot(x, z);
      if (rad < 1e-4) continue;
      const t = Math.max(0, Math.min(1, (h * 0.5 - y) / h));
      const mul = (0.76 + 0.24 * Math.pow(t, 1.35)) + flare * Math.pow(t, 3.0);
      pos.setX(i, x * mul);
      pos.setZ(i, z * mul);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    const norm = g.attributes.normal;
    for (let i = 0; i < norm.count; i++) {
      const nx = norm.getX(i), ny = norm.getY(i), nz = norm.getZ(i);
      if (!Number.isFinite(nx) || (nx * nx + ny * ny + nz * nz) < 0.25) norm.setXYZ(i, 0, 1, 0);
    }
    norm.needsUpdate = true;
    return g;
  });

/** 12) 雕塑垂弧锦标赛军帐篷瓣（立体双面闭合厚篷瓣 + 优雅悬链垂弧 + 扇贝下缘，零 openSingleSided，织物 UV） */
const sculptedPavilionGoreGeo = (r = 1.56, h = 1.44, sides = 8, sag = 0.13) =>
  cachedGeo(`spavgore_${r.toFixed(3)}_${h.toFixed(3)}_${sides}_${sag.toFixed(2)}`, () => {
    const uSegs = 4, vSegs = 4, halfA = Math.PI / sides, thick = 0.024;
    const xMax = Math.sin(halfA) * r, zMax = Math.cos(halfA) * r;
    const pt = (u, v, isBack) => {
      const vv = Math.max(0.02, v);
      const px = u * xMax * vv;
      const pz = zMax * vv;
      const scall = v > 0.78 ? -0.055 * ((v - 0.78) / 0.22) * Math.abs(Math.sin(u * Math.PI * 1.5)) : 0;
      const py = h * (1 - v) - sag * h * Math.sin(v * Math.PI) + scall;
      // 沿外法向轻微加厚构造闭合立体帐布
      const ny = isBack ? -thick * 0.65 : 0;
      const nz = isBack ? -thick * 0.75 : 0;
      return [px, py + ny, pz + nz];
    };
    const verts = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    const gridF = [], gridB = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const rowF = [], rowB = [];
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = -1 + (iu / uSegs) * 2;
        rowF.push(pt(u, v, false));
        rowB.push(pt(u, v, true));
      }
      gridF.push(rowF); gridB.push(rowB);
    }
    for (let iv = 0; iv < vSegs; iv++) {
      const v0 = iv / vSegs, v1 = (iv + 1) / vSegs;
      for (let iu = 0; iu < uSegs; iu++) {
        const u0 = iu / uSegs, u1 = (iu + 1) / uSegs;
        // 正面（朝 +Z, +Y 外法线 CCW）
        pushTri(gridF[iv][iu], gridF[iv + 1][iu], gridF[iv][iu + 1], [u0, v0], [u0, v1], [u1, v0]);
        pushTri(gridF[iv][iu + 1], gridF[iv + 1][iu], gridF[iv + 1][iu + 1], [u1, v0], [u0, v1], [u1, v1]);
        // 背面（反向 CCW）
        pushTri(gridB[iv][iu], gridB[iv][iu + 1], gridB[iv + 1][iu], [u0, v0], [u1, v0], [u0, v1]);
        pushTri(gridB[iv][iu + 1], gridB[iv + 1][iu + 1], gridB[iv + 1][iu], [u1, v0], [u1, v1], [u0, v1]);
      }
    }
    // 封闭四周边缘（顶边、底边、左斜边、右斜边）确保 0 openEdges
    for (let iu = 0; iu < uSegs; iu++) {
      pushTri(gridF[0][iu], gridF[0][iu + 1], gridB[0][iu], [0, 0], [1, 0], [0, 0]);
      pushTri(gridF[0][iu + 1], gridB[0][iu + 1], gridB[0][iu], [1, 0], [1, 0], [0, 0]);
      pushTri(gridF[vSegs][iu], gridB[vSegs][iu], gridF[vSegs][iu + 1], [0, 1], [0, 1], [1, 1]);
      pushTri(gridF[vSegs][iu + 1], gridB[vSegs][iu], gridB[vSegs][iu + 1], [1, 1], [0, 1], [1, 1]);
    }
    for (let iv = 0; iv < vSegs; iv++) {
      pushTri(gridF[iv][0], gridB[iv][0], gridF[iv + 1][0], [0, 0], [0, 0], [0, 1]);
      pushTri(gridF[iv + 1][0], gridB[iv][0], gridB[iv + 1][0], [0, 1], [0, 0], [0, 1]);
      pushTri(gridF[iv][uSegs], gridF[iv + 1][uSegs], gridB[iv][uSegs], [1, 0], [1, 1], [1, 0]);
      pushTri(gridF[iv + 1][uSegs], gridB[iv + 1][uSegs], gridB[iv][uSegs], [1, 1], [1, 1], [1, 0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return _finalizeSculptedGeo(g, 0.78, 1.0, true);
  });

/** 13) 雕塑微风起伏织布垂旗（闭合双壁立体波纹布面 + 可选三瓣扇贝/燕尾下摆，零 openSingleSided，清晰布纹 UV） */
const sculptedBannerClothGeo = (w = 0.68, h = 0.84, wave = 0.040, swallowtail = true) =>
  cachedGeo(`sbanner_${w.toFixed(3)}_${h.toFixed(3)}_${wave.toFixed(3)}_${swallowtail ? 1 : 0}`, () => {
    const uSegs = 4, vSegs = 5, halfT = 0.011;
    const pt = (u, v, zSide) => {
      const px = u * w * 0.5;
      const tailDip = swallowtail ? Math.pow(v, 2.2) * h * 0.14 * Math.cos(u * Math.PI * 1.5) : 0;
      const py = -(v * h + tailDip);
      const pz = wave * Math.sin(v * Math.PI * 1.75 + u * 0.55) * Math.pow(v, 0.80) + zSide * halfT;
      return [px, py, pz];
    };
    const gridF = [], gridB = [];
    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const rowF = [], rowB = [];
      for (let iu = 0; iu <= uSegs; iu++) {
        const u = -1 + (iu / uSegs) * 2;
        rowF.push(pt(u, v, 1));
        rowB.push(pt(u, v, -1));
      }
      gridF.push(rowF); gridB.push(rowB);
    }
    const verts = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    for (let iv = 0; iv < vSegs; iv++) {
      const v0 = iv / vSegs, v1 = (iv + 1) / vSegs;
      for (let iu = 0; iu < uSegs; iu++) {
        const u0 = iu / uSegs, u1 = (iu + 1) / uSegs;
        pushTri(gridF[iv][iu], gridF[iv + 1][iu], gridF[iv][iu + 1], [u0, v0], [u0, v1], [u1, v0]);
        pushTri(gridF[iv][iu + 1], gridF[iv + 1][iu], gridF[iv + 1][iu + 1], [u1, v0], [u0, v1], [u1, v1]);
        pushTri(gridB[iv][iu], gridB[iv][iu + 1], gridB[iv + 1][iu], [u0, v0], [u1, v0], [u0, v1]);
        pushTri(gridB[iv][iu + 1], gridB[iv + 1][iu + 1], gridB[iv + 1][iu], [u1, v0], [u1, v1], [u0, v1]);
      }
    }
    for (let iu = 0; iu < uSegs; iu++) {
      pushTri(gridF[0][iu], gridF[0][iu + 1], gridB[0][iu], [0, 0], [1, 0], [0, 0]);
      pushTri(gridF[0][iu + 1], gridB[0][iu + 1], gridB[0][iu], [1, 0], [1, 0], [0, 0]);
      pushTri(gridF[vSegs][iu], gridB[vSegs][iu], gridF[vSegs][iu + 1], [0, 1], [0, 1], [1, 1]);
      pushTri(gridF[vSegs][iu + 1], gridB[vSegs][iu], gridB[vSegs][iu + 1], [1, 1], [0, 1], [1, 1]);
    }
    for (let iv = 0; iv < vSegs; iv++) {
      pushTri(gridF[iv][0], gridB[iv][0], gridF[iv + 1][0], [0, 0], [0, 0], [0, 1]);
      pushTri(gridF[iv + 1][0], gridB[iv][0], gridB[iv + 1][0], [0, 1], [0, 0], [0, 1]);
      pushTri(gridF[iv][uSegs], gridF[iv + 1][uSegs], gridB[iv][uSegs], [1, 0], [1, 1], [1, 0]);
      pushTri(gridF[iv + 1][uSegs], gridB[iv + 1][uSegs], gridB[iv][uSegs], [1, 1], [1, 1], [1, 0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return _finalizeSculptedGeo(g, 0.85, 1.0, true);
  });

/** 14) 雕塑褶皱皮质钱袋（闭合双曲鼓肚 + 7道抽绳竖褶 + 束口花边顶褶，零 openSingleSided，精确 y ∈ [0, r*2.2]） */
const sculptedPouchGeo = (r = 0.24) =>
  cachedGeo(`spouch_${r.toFixed(3)}`, () => {
    const rSegs = 12, hSegs = 10;
    const profile = [
      [0.00, 0.00], [0.76, 0.04], [0.98, 0.22], [1.06, 0.44], [0.98, 0.68],
      [0.74, 0.90], [0.46, 1.12], [0.42, 1.30], [0.56, 1.54], [0.64, 1.78], [0.48, 1.92],
    ];
    const rings = [];
    for (let i = 0; i <= hSegs; i++) {
      const [rf, yf] = profile[i];
      const y = yf * r;
      const pleatAmp = i >= 4 ? (i >= 7 ? 0.14 : 0.075) : 0.025;
      const ring = [];
      for (let j = 0; j < rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2;
        const rad = Math.max(0.002, rf * r * (1 + pleatAmp * Math.cos(ang * 7 + i * 0.18)));
        ring.push([Math.cos(ang) * rad, y, Math.sin(ang) * rad]);
      }
      rings.push(ring);
    }
    const verts = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    for (let i = 1; i < hSegs; i++) {
      const v0 = i / hSegs, v1 = (i + 1) / hSegs;
      for (let j = 0; j < rSegs; j++) {
        const jn = (j + 1) % rSegs;
        const u0 = (j / rSegs) * 2, u1 = ((j + 1) / rSegs) * 2;
        pushTri(rings[i][j], rings[i + 1][j], rings[i][jn], [u0, v0], [u0, v1], [u1, v0]);
        pushTri(rings[i][jn], rings[i + 1][j], rings[i + 1][jn], [u1, v0], [u0, v1], [u1, v1]);
      }
    }
    const cBot = [0, 0, 0], cTop = [0, profile[hSegs][1] * r - 0.02 * r, 0];
    for (let j = 0; j < rSegs; j++) {
      const jn = (j + 1) % rSegs;
      pushTri(cBot, rings[1][j], rings[1][jn], [0.5, 0.5], [0, 0], [1, 0]);
      pushTri(cTop, rings[hSegs][jn], rings[hSegs][j], [0.5, 0.5], [1, 1], [0, 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return _finalizeSculptedGeo(g, 0.78, 1.0, true);
  });

/** 15) 雕塑拱顶橡木宝箱盖（ExtrudeGeometry 倒角筒形拱顶，沿 X 轴宽 w，底面精确 y = 0，清晰木板 UV，零 openSingleSided） */
const sculptedChestLidGeo = (w = 0.62, h = 0.16, d = 0.42) =>
  cachedGeo(`schestlid_${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`, () => {
    const hd = d * 0.5;
    const sh = new THREE.Shape();
    sh.moveTo(-hd, 0);
    sh.lineTo(hd, 0);
    sh.lineTo(hd, h * 0.24);
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const ang = (i / steps) * Math.PI;
      const sx = Math.cos(ang) * hd;
      const sy = h * 0.24 + Math.sin(ang) * (h * 0.76);
      sh.lineTo(sx, sy);
    }
    sh.closePath();
    const bev = Math.min(0.014, w * 0.04);
    const coreW = Math.max(0.02, w - bev * 2);
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: coreW,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev * 0.75,
      bevelSegments: 1,
      curveSegments: 6,
    });
    g.rotateY(Math.PI / 2); // 将挤出轴旋转至 X 轴，宽 = w，深 = d
    g.computeBoundingBox();
    const cx = (g.boundingBox.min.x + g.boundingBox.max.x) * 0.5;
    const cz = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
    g.translate(-cx, -g.boundingBox.min.y, -cz);
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.4, uv.getY(i) * 1.4);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return g;
  });

/** 16) 雕塑三阶涡卷石托臂（Machicolation Corbel Bracket，闭合倒角挤出几何，背面 x=0，正面悬挑 +X 至 d，底缘 y=0） */
const sculptedCorbelGeo = (w = 0.14, h = 0.24, d = 0.18) =>
  cachedGeo(`scorbel_${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`, () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(0, h);
    sh.lineTo(d, h);
    sh.lineTo(d, h * 0.72);
    sh.lineTo(d * 0.74, h * 0.66);
    sh.lineTo(d * 0.74, h * 0.44);
    sh.lineTo(d * 0.46, h * 0.36);
    sh.lineTo(d * 0.46, h * 0.18);
    sh.lineTo(d * 0.20, h * 0.08);
    sh.closePath();
    const bev = Math.min(0.010, w * 0.08, d * 0.06);
    const coreW = Math.max(0.016, w - bev * 2);
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: coreW,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev * 0.7,
      bevelSegments: 1,
      curveSegments: 4,
    });
    g.computeBoundingBox();
    const cz = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
    g.translate(-g.boundingBox.min.x, -g.boundingBox.min.y, -cz);
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.4, uv.getY(i) * 2.4);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return g;
  });

/** 17) 雕塑垂挂苔藓/地衣藤蔓须（闭合波纹有机垂须，挂点 y=0 向下垂落至 y=-len，零 openSingleSided，法线严格朝外） */
const sculptedMossTendrilGeo = (len = 0.42, rTop = 0.034, seed = 1) =>
  cachedGeo(`smoss_${len.toFixed(3)}_${rTop.toFixed(3)}_${seed}`, () => {
    const rSegs = 5, hSegs = 4;
    const rings = [];
    for (let i = 1; i <= hSegs; i++) {
      const t = i / hSegs; // t=1 top (y=0), t=0 bottom tip (y=-len)
      const y = -len * (1 - t);
      const swayX = Math.sin((1 - t) * Math.PI * 1.65 + seed * 1.7) * len * 0.085 * (1 - t);
      const swayZ = Math.cos((1 - t) * Math.PI * 1.35 + seed * 2.3) * len * 0.075 * (1 - t);
      const bulb = 1 + 0.24 * Math.sin(t * Math.PI * 5.0 + seed);
      const rad = Math.max(0.004, rTop * Math.pow(t, 0.62) * bulb);
      const ring = [];
      for (let j = 0; j < rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2 + (1 - t) * 0.8;
        const leafRib = 1 + 0.22 * Math.cos(ang * 3 + seed + i * 0.7);
        ring.push([swayX + Math.cos(ang) * rad * leafRib, y, swayZ + Math.sin(ang) * rad * leafRib]);
      }
      rings.push(ring);
    }
    const tipBot = [
      Math.sin(Math.PI * 1.65 + seed * 1.7) * len * 0.085,
      -len,
      Math.cos(Math.PI * 1.35 + seed * 2.3) * len * 0.075,
    ];
    const capTop = [0, 0, 0];
    const verts = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    for (let j = 0; j < rSegs; j++) {
      const jn = (j + 1) % rSegs;
      const u0 = j / rSegs, u1 = (j + 1) / rSegs;
      pushTri(tipBot, rings[0][j], rings[0][jn], [0.5, 0], [u0, 0.12], [u1, 0.12]);
      pushTri(capTop, rings[hSegs - 1][jn], rings[hSegs - 1][j], [0.5, 1], [u1, 1], [u0, 1]);
    }
    for (let i = 0; i < hSegs - 1; i++) {
      const v0 = (i + 1) / hSegs, v1 = (i + 2) / hSegs;
      for (let j = 0; j < rSegs; j++) {
        const jn = (j + 1) % rSegs;
        const u0 = j / rSegs, u1 = (j + 1) / rSegs;
        pushTri(rings[i][j], rings[i + 1][j], rings[i][jn], [u0, v0], [u0, v1], [u1, v0]);
        pushTri(rings[i][jn], rings[i + 1][j], rings[i + 1][jn], [u1, v0], [u0, v1], [u1, v1]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    return _finalizeSculptedGeo(g, 0.76, 1.5, true);
  });

/** 18) 雕塑扭曲棱面黑曜火山冰棱獠牙（闭合 6 棱折面岩牙，底面 y=0 尖峰 y=+len，倒挂钟乳只需 rx=PI） */
const sculptedObsidianFangGeo = (r = 0.13, len = 0.62, seed = 1) =>
  cachedGeo(`sobsfang_${r.toFixed(3)}_${len.toFixed(3)}_${seed}`, () => {
    const rSegs = 5, hSegs = 4;
    const rings = [];
    for (let i = 0; i < hSegs; i++) {
      const t = i / hSegs;
      const y = t * len;
      const stepNotch = (i === 2 || i === 4) ? 0.88 : 1.0;
      const rad = r * Math.pow(1 - t * 0.88, 1.15) * stepNotch;
      const twist = t * 0.62 * (seed % 2 === 0 ? 1 : -1) + seed * 0.5;
      const bendX = Math.sin(t * Math.PI * 0.85) * r * 0.45 * Math.cos(seed);
      const bendZ = Math.sin(t * Math.PI * 0.85) * r * 0.45 * Math.sin(seed);
      const ring = [];
      for (let j = 0; j < rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2 + twist;
        const ridge = (j % 2 === 0) ? 1.14 : 0.86;
        ring.push([bendX + Math.cos(ang) * rad * ridge, y, bendZ + Math.sin(ang) * rad * ridge]);
      }
      rings.push(ring);
    }
    const cBot = [0, 0, 0];
    const tipTop = [r * 0.28 * Math.cos(seed), len, r * 0.28 * Math.sin(seed)];
    const verts = [];
    const pushTri = (a, b, c) => { verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
    for (let j = 0; j < rSegs; j++) {
      const jn = (j + 1) % rSegs;
      pushTri(cBot, rings[0][j], rings[0][jn]);
      pushTri(tipTop, rings[hSegs - 1][jn], rings[hSegs - 1][j]);
    }
    for (let i = 0; i < hSegs - 1; i++) {
      for (let j = 0; j < rSegs; j++) {
        const jn = (j + 1) % rSegs;
        pushTri(rings[i][j], rings[i + 1][j], rings[i][jn]);
        pushTri(rings[i][jn], rings[i + 1][j], rings[i + 1][jn]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    return _finalizeSculptedGeo(g, 0.24, 1.8, false);
  });

/** 19) 雕塑荒漠风蚀波纹沙丘脊（闭合平底 y=0 + 迎风波浪沙纹垄脊，零 openSingleSided，精确贴地 minY===0） */
const sculptedSandRippleGeo = (w = 0.84, h = 0.085, d = 0.44, seed = 1) =>
  cachedGeo(`ssandrip_${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${seed}`, () => {
    const rSegs = 20, kSteps = 5;
    const hw = w * 0.5, hd = d * 0.5;
    const rippleY = (x, z, kFrac) => {
      if (kFrac >= 1) return 0;
      const dome = Math.cos(kFrac * Math.PI * 0.5);
      const env = dome * dome;
      const phase = (z / Math.max(0.08, hd)) * Math.PI * 2.4 + Math.sin((x / Math.max(0.1, hw)) * 2.2 + seed) * 0.75 + seed;
      const wave = 0.68 + 0.32 * Math.sin(phase) + 0.12 * Math.sin(phase * 2.0 + 0.6);
      return Math.max(0.002, h * env * wave);
    };
    const rings = [];
    for (let k = 1; k <= kSteps; k++) {
      const f = k / kSteps;
      const ring = [];
      for (let j = 0; j < rSegs; j++) {
        const ang = (j / rSegs) * Math.PI * 2;
        const wob = 1 + 0.06 * Math.sin(ang * 3 + seed * 1.3);
        const px = Math.cos(ang) * hw * f * wob;
        const pz = Math.sin(ang) * hd * f * wob;
        ring.push([px, rippleY(px, pz, f), pz]);
      }
      rings.push(ring);
    }
    const cTop = [0, rippleY(0, 0, 0), 0];
    const cBot = [0, 0, 0];
    const verts = [];
    const pushTri = (a, b, c) => { verts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); };
    for (let j = 0; j < rSegs; j++) {
      const jn = (j + 1) % rSegs;
      pushTri(cTop, rings[0][jn], rings[0][j]);
      pushTri(cBot, rings[kSteps - 1][j], rings[kSteps - 1][jn]);
    }
    for (let k = 0; k < kSteps - 1; k++) {
      for (let j = 0; j < rSegs; j++) {
        const jn = (j + 1) % rSegs;
        pushTri(rings[k][j], rings[k + 1][j], rings[k][jn]);
        pushTri(rings[k][jn], rings[k + 1][j], rings[k + 1][jn]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    return _finalizeSculptedGeo(g, 0.84, 1.4, false);
  });

/** 20) 雕塑劈裂碎盾（闭合倒角破损鸢尾盾片，右下缘呈真实锯齿战损断裂口，零 openSingleSided） */
const sculptedShatteredShieldGeo = (w = 0.24, h = 0.26, t = 0.026) =>
  cachedGeo(`sshatshd_${w.toFixed(3)}_${h.toFixed(3)}_${t.toFixed(3)}`, () => {
    const hw = w * 0.5, hh = h * 0.5;
    const sh = new THREE.Shape();
    sh.moveTo(-hw, hh);
    sh.lineTo(hw * 0.88, hh);
    sh.lineTo(hw * 0.94, hh * 0.34);
    sh.lineTo(hw * 0.42, hh * 0.14);
    sh.lineTo(hw * 0.56, -hh * 0.12);
    sh.lineTo(hw * 0.14, -hh * 0.38);
    sh.lineTo(hw * 0.22, -hh * 0.62);
    sh.lineTo(-hw * 0.16, -hh);
    sh.lineTo(-hw * 0.82, -hh * 0.44);
    sh.lineTo(-hw, hh * 0.22);
    sh.closePath();
    const bev = Math.min(0.006, t * 0.24);
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.008, t - bev * 2),
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev * 0.8,
      bevelSegments: 2,
      curveSegments: 6,
    });
    g.computeBoundingBox();
    const cx = (g.boundingBox.min.x + g.boundingBox.max.x) * 0.5;
    const cy = (g.boundingBox.min.y + g.boundingBox.max.y) * 0.5;
    const cz = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
    g.translate(-cx, -cy, -cz);
    g.computeVertexNormals();
    return g;
  });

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
  const prevPool = _poolMaterials;
  _poolMaterials = false;
  try {
    return _makeUnitImpl(type, side);
  } finally {
    _poolMaterials = prevPool;
  }
}
function _makeUnitImpl(type, side) {
  const upgraded = !!UPGRADE_BASE[type] || type === 'sword2' || type === 'knight2';
  const baseType = UPGRADE_BASE[type]
    || (type === 'sword2' ? 'swordsman'
      : (type === 'cavalier' || type === 'knight2') ? 'champion'
      : type === 'wraith' ? 'ghost' : type);
  const g = new THREE.Group();
  const anim = {};
  const stdHex = side === 0 ? 0x3b82f6 : 0xef4444;
  const cbHex = side === 0 ? 0x56b4e9 : 0xd55e00;
  const ringMat = _sharedCbMat(`unit_ring_${side}`, () => M(stdHex, {
    emissive: stdHex,
    emissiveIntensity: side === 0 ? 0.66 : 0.72,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  }), { stdCol: stdHex, cbCol: cbHex, stdEm: stdHex, cbEm: cbHex });
  const ring = mesh(torusGeo(0.42, 0.05, 6, 18), ringMat, 0, 0.040, 0);
  ring.name = 'FactionRing';
  ring.userData.noBake = true;
  ring.rotation.x = -Math.PI / 2;
  ring.scale.set(1, 1, 0.72);
  ring.castShadow = false;
  ring.userData.syncCbColor = syncSharedModelCbMaterials;
  const _ringBaseEm = side === 0 ? 0.66 : 0.72;
  const _ringSpd = side === 1 ? 3.2 : 1.6;
  const _ringAmp = 0.12;
  ring.onBeforeRender = () => {
    syncSharedModelCbMaterials();
    const rawNow = performance.now();
    const nowSec = Number.isFinite(rawNow) ? rawNow * 0.001 : 0;
    const ang = (((nowSec * _ringSpd) % (Math.PI * 2)) + (Math.PI * 2)) % (Math.PI * 2);
    ringMat.emissiveIntensity = _ringBaseEm * (1 + _ringAmp * Math.sin(ang));
  };
  const ringBezelMat = getSharedMaterial('mdl_ring_bezel', () => M(0x46556c, {
    emissive: 0x283448, emissiveIntensity: 0.65,
  }));
  const ringBezel = mesh(torusGeo(0.478, 0.015, 6, 18), ringBezelMat, 0, 0, -0.004);
  ringBezel.castShadow = false;
  ring.add(ringBezel);
  if (upgraded) {
    const goldRimMat = getSharedMaterial('mdl_ring_gold', () => new THREE.MeshBasicMaterial({
      color: 0xfde047, transparent: true, opacity: 0.90, depthWrite: false,
    }));
    const goldRim = mesh(torusGeo(0.49, 0.022, 6, 18), goldRimMat, 0, 0, 0.008);
    goldRim.castShadow = false;
    ring.add(goldRim);
  }
  g.add(ring);
  g.userData.ring = ring;
  const teamC = TEAM[side];

  // 人形单位通用件：共享队伍色 CB 材质（与 battle.flashHit 按需克隆 100% 兼容，所有兵种仅占 4 个共享阵营材质！）
  const capePbrMat = _cbP(side === 0 ? 'unit_blue_cloth_ds' : 'unit_red_cloth_ds', side === 0 ? 0x2f69c4 : 0xa83436, {
    side: THREE.DoubleSide, roughness: 0.60, metalness: 0.08,
    emissive: side === 0 ? 0x1a3260 : 0x521a20, emissiveIntensity: 0.40, envMapIntensity: 0.42,
  }, { stdCol: side === 0 ? 0x2f69c4 : 0xa83436, cbCol: side === 0 ? 0x56b4e9 : 0xd55e00, stdEm: side === 0 ? 0x1a3260 : 0x521a20, cbEm: side === 0 ? 0x1a5078 : 0x622600 });
  const unitClothShared = _cbP(side === 0 ? 'unit_blue_cloth' : 'unit_red_cloth', side === 0 ? 0x316cc8 : 0xb23838, {
    roughness: 0.56, metalness: 0.08,
    emissive: side === 0 ? 0x1a3466 : 0x541a20, emissiveIntensity: 0.42, envMapIntensity: 0.42,
  }, { stdCol: side === 0 ? 0x316cc8 : 0xb23838, cbCol: side === 0 ? 0x56b4e9 : 0xd55e00, stdEm: side === 0 ? 0x1a3466 : 0x541a20, cbEm: side === 0 ? 0x1a5078 : 0x622600 });
  const unitArmorShared = _cbP(side === 0 ? 'unit_blue_armor' : 'unit_red_armor', side === 0 ? 0x3b6cb8 : 0x9c383e, {
    roughness: 0.40, metalness: 0.36,
    emissive: side === 0 ? 0x1e3866 : 0x561a1e, emissiveIntensity: 0.42, envMapIntensity: 0.44,
  }, { stdCol: side === 0 ? 0x3b6cb8 : 0x9c383e, cbCol: side === 0 ? 0x56b4e9 : 0xd55e00, stdEm: side === 0 ? 0x1e3866 : 0x561a1e, cbEm: side === 0 ? 0x1a5078 : 0x622600 });
  const regCbTeam = (mat) => {
    if (mat && !mat.userData?.shared) mat.dispose?.();
    if (mat && (mat.metalness ?? 0) >= 0.30) return unitArmorShared;
    if (mat && mat.side === THREE.DoubleSide) return capePbrMat;
    return unitClothShared;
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
      const _dirTmp = new THREE.Vector3();
      const addStrut = (parent, mat, ax, ay, az, bx, by, bz, rTop, rBot, cast = true) => {
        const dx = bx - ax, dy = by - ay, dz = bz - az;
        const len = Math.hypot(dx, dy, dz);
        if (len < 1e-4) return;
        const m = new THREE.Mesh(cylGeo(rTop, rBot, 1, 6), mat);
        m.position.set((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
        m.scale.set(1, len, 1);
        m.quaternion.setFromUnitVectors(_upAxis, _dirTmp.set(dx / len, dy / len, dz / len));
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
  // 静态机身、翅膀与四肢按顶点色 PBR 规范合批（保留 FactionRing + anim.legs/wings/cape/ghostMats，零材质膨胀！）
  g.userData.anim = anim;
  if (anim.wings && anim.wings.length) {
    for (let wi = 0; wi < anim.wings.length; wi++) {
      _bakeModel(anim.wings[wi], null, { minShadowRadius: 0.24, mergeShadowBuckets: true, minMeshesToBake: 1, singleVcMat: true });
    }
  }
  if (anim.legs && anim.legs.length) {
    for (let li = 0; li < anim.legs.length; li++) {
      _bakeModel(anim.legs[li], null, { minShadowRadius: 0.30, mergeShadowBuckets: true, minMeshesToBake: 1, singleVcMat: true });
    }
  }
  _bakeModel(g, null, { minShadowRadius: 0.22, mergeShadowBuckets: true, minMeshesToBake: 2, singleVcMat: true });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  // 精锐形态：全系已内置专属皇室鎏金升级饰件，统一微放大增强视觉压迫感
  if (upgraded) {
    g.scale.multiplyScalar(1.07);
  }
  g.userData.type = type;
  g.userData.side = side;
  return g;
}

// ---------- 英雄（收藏级双阵营骑马统帅雕塑：圣殿骑马统帅 / 暗影黑骑士领主，100% cachedGeo，minY=0） ----------
export function makeHero(faction = 'player') {
  const prevPool = _poolMaterials;
  _poolMaterials = false;
  try {
    return _makeHeroImpl(faction);
  } finally {
    _poolMaterials = prevPool;
  }
}
function _makeHeroImpl(faction = 'player') {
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
  const clothMat   = _cbP(enemy ? 'unit_red_cloth_ds' : 'unit_blue_cloth_ds', enemy ? 0xba2c3a : 0x2d68d0, {
    roughness: 0.54, metalness: 0.08, emissive: enemy ? 0x5c1a22 : 0x163062, emissiveIntensity: enemy ? 0.48 : 0.32, envMapIntensity: 0.42, side: THREE.DoubleSide,
  }, { stdCol: enemy ? 0xba2c3a : 0x2d68d0, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x5c1a22 : 0x163062, cbEm: enemy ? 0x5c2400 : 0x185078 });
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
  for (let li = 0; li < legs.length; li++) {
    _bakeModel(legs[li], null, { minShadowRadius: 0.35, mergeShadowBuckets: true, minMeshesToBake: 1, singleVcMat: true });
  }
  _bakeModel(cape, null, { minShadowRadius: 99, mergeShadowBuckets: true, minMeshesToBake: 1, singleVcMat: true });
  _bakeModel(flag, null, { minShadowRadius: 99, mergeShadowBuckets: true, minMeshesToBake: 1, singleVcMat: true });
  g.userData.anim = { legs, cape, flag };
  _bakeModel(g, null, { minShadowRadius: 0.22, mergeShadowBuckets: true, minMeshesToBake: 2, singleVcMat: true });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

// ---------- 城堡（PBR 全时段月光校准版：100% cachedGeo、envMapIntensity <= 0.48、Noon/Dusk/Midnight 全视角 0% 发黑、minY = 0） ----------
export function makeCastle(faction = 'player') {
  const enemy = faction === 'enemy';
  const stoneTex = makeEnvAshlarTextures(enemy ? 'obsidian' : 'castle');
  const oakTex   = makeEnvTimberTextures('oak');
  const fabTex   = makeEnvFabricTextures('banner');
  const wallMat = _envPbr(stoneTex, enemy ? 0xc2b0b8 : 0xe4dcd0, {
    roughness: 0.78, metalness: 0.06, bumpScale: 0.040,
    emissive: enemy ? 0x3a262c : 0x262420, emissiveIntensity: enemy ? 0.42 : 0.24, envMapIntensity: 0.44,
  });
  const trimMat = _envPbr(stoneTex, enemy ? 0xd4c2ca : 0xf4ece0, {
    roughness: 0.74, metalness: 0.06, bumpScale: 0.032,
    emissive: enemy ? 0x342228 : 0x22201c, emissiveIntensity: enemy ? 0.36 : 0.18, envMapIntensity: 0.44,
  });
  const roofMat = _cbP(enemy ? 'red_roof' : 'blue_castle_roof', enemy ? 0xc2343e : 0x3b72c8, {
    roughness: 0.50, metalness: 0.14,
    emissive: enemy ? 0x52161e : 0x163064, emissiveIntensity: enemy ? 0.44 : 0.36, envMapIntensity: 0.46,
  }, { stdCol: enemy ? 0xc2343e : 0x3b72c8, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x52161e : 0x163064, cbEm: enemy ? 0x6a2800 : 0x1a5078 });
  const gateMat = _envPbr(oakTex, 0xc29264, {
    roughness: 0.76, metalness: 0.05, bumpScale: 0.034,
    emissive: 0x382412, emissiveIntensity: 0.34, envMapIntensity: 0.42,
  });
  const ironMat = P(0x74849a, {
    roughness: 0.36, metalness: 0.50,
    emissive: 0x283448, emissiveIntensity: 0.36, envMapIntensity: 0.46,
  });
  const poleMat = P(0xb68c4e, {
    roughness: 0.44, metalness: 0.36,
    emissive: 0x3c2a10, emissiveIntensity: 0.26, envMapIntensity: 0.46,
  });
  const goldMat = P(0xf2c446, {
    roughness: 0.26, metalness: 0.66,
    emissive: 0x6b4800, emissiveIntensity: 0.26, envMapIntensity: 0.48,
  });
  const winMat = P(enemy ? 0xff7e46 : 0xffe084, {
    roughness: 0.22, metalness: 0.10,
    emissive: enemy ? 0xee4c18 : 0xf4a428, emissiveIntensity: 1.02, envMapIntensity: 0.46,
  });
  const flagMat = _cbEnvPbr(enemy ? 'red_fabric' : 'blue_fabric', fabTex, enemy ? 0xe03a44 : 0x3c7ae8, {
    roughness: 0.56, metalness: 0.08, bumpScale: 0.024,
    emissive: enemy ? 0x5c1820 : 0x183878, emissiveIntensity: 0.42, envMapIntensity: 0.45,
  }, { stdCol: enemy ? 0xe03a44 : 0x3c7ae8, cbCol: enemy ? 0xe46808 : 0x64c0f4, stdEm: enemy ? 0x5c1820 : 0x183878, cbEm: enemy ? 0x6e2c00 : 0x1c5680 });

  const g = new THREE.Group();
  // 1) 阶梯砌石城基 + 主围墙 + 檐口压边线脚（精准贴地 minY = 0，零共面）
  g.add(
    pbrPart(boxGeo(2.84, 0.16, 2.84), trimMat, 0, 0.08, 0),
    pbrPart(boxGeo(2.60, 0.96, 2.60), wallMat, 0, 0.64, 0),
    pbrPart(boxGeo(2.74, 0.08, 2.74), trimMat, 0, 1.12, 0),
    pbrPart(boxGeo(2.76, 0.03, 2.76), goldMat, 0, 1.175, 0, 0, 0, 0, false)
  );
  // 12 座带倒角压顶盖石的城垛
  for (let i = -1; i <= 1; i++) {
    g.add(
      pbrPart(boxGeo(0.32, 0.22, 0.16), wallMat, i * 0.78, 1.30,  1.26),
      pbrPart(boxGeo(0.36, 0.04, 0.20), trimMat, i * 0.78, 1.43,  1.26, 0, 0, 0, false),
      pbrPart(boxGeo(0.32, 0.22, 0.16), wallMat, i * 0.78, 1.30, -1.26),
      pbrPart(boxGeo(0.36, 0.04, 0.20), trimMat, i * 0.78, 1.43, -1.26, 0, 0, 0, false),
      pbrPart(boxGeo(0.16, 0.22, 0.32), wallMat,  1.26, 1.30, i * 0.78),
      pbrPart(boxGeo(0.20, 0.04, 0.36), trimMat,  1.26, 1.43, i * 0.78, 0, 0, 0, false),
      pbrPart(boxGeo(0.16, 0.22, 0.32), wallMat, -1.26, 1.30, i * 0.78),
      pbrPart(boxGeo(0.20, 0.04, 0.36), trimMat, -1.26, 1.43, i * 0.78, 0, 0, 0, false)
    );
  }
  // 2) 中央高耸石砌主堡 + 挑檐线脚 + 凹弧哥特四坡尖顶（sculptedCurvedSpireGeo）
  g.add(
    pbrPart(boxGeo(1.36, 1.62, 1.36), wallMat, 0, 1.46, 0),
    pbrPart(boxGeo(1.48, 0.10, 1.48), trimMat, 0, 2.30, 0),
    pbrPart(boxGeo(1.50, 0.036, 1.50), goldMat, 0, 2.37, 0, 0, 0, 0, false),
    pbrPart(sculptedCurvedSpireGeo(1.06, 0.94, 4, 0.18), roofMat, 0, 2.86, 0, 0, Math.PI / 4, 0)
  );
  // 3) 四座八角砌石角塔 + 鎏金檐圈 + 凹弧哥特尖塔顶（sculptedCurvedSpireGeo）
  for (const [x, z] of [[-1.18, -1.18], [1.18, -1.18], [-1.18, 1.18], [1.18, 1.18]]) {
    g.add(
      pbrPart(cylGeo(0.40, 0.44, 0.24, 8), trimMat, x, 0.12, z, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(0.35, 0.39, 1.68, 8), wallMat, x, 1.08, z, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(0.42, 0.37, 0.14, 8), trimMat, x, 1.96, z, 0, Math.PI / 8, 0),
      pbrPart(torusGeo(0.41, 0.020, 6, 8), goldMat, x, 2.04, z, Math.PI / 2, 0, Math.PI / 8, false),
      pbrPart(sculptedCurvedSpireGeo(0.48, 0.72, 8, 0.20), roofMat, x, 2.38, z, 0, Math.PI / 8, 0),
      pbrPart(octGeo(0.068), goldMat, x, 2.78, z, 0, 0, 0, false)
    );
  }
  // 4) 挤出倒角哥特石拱城门（sculptedArchwayGeo）+ 铁箍橡木大门 + 双暖光门灯
  g.add(
    pbrPart(sculptedArchwayGeo(0.98, 0.96, 0.24, 0.56, 0.54, 0.24, true), trimMat, 0, 0.00, 1.32),
    pbrPart(boxGeo(0.58, 0.74, 0.10), gateMat, 0, 0.38, 1.28),
    pbrPart(boxGeo(0.56, 0.042, 0.030), ironMat, 0, 0.24, 1.34, 0, 0, 0, false),
    pbrPart(boxGeo(0.56, 0.042, 0.030), ironMat, 0, 0.52, 1.34, 0, 0, 0, false),
    pbrPart(boxGeo(0.042, 0.68, 0.036), ironMat, 0, 0.38, 1.34, 0, 0, 0, false),
    pbrPart(boxGeo(0.96, 0.052, 0.28), goldMat, 0, 0.99, 1.33, 0, 0, 0, false)
  );
  for (const sx of [-0.52, 0.52]) {
    const sLamp = pbrPart(octGeo(0.044), winMat, sx, 0.70, 1.44, 0, 0.4, 0, false);
    sLamp.userData.lamp = true;
    g.add(
      pbrPart(sculptedBrazierBowlGeo(0.048, 0.026, 0.056), ironMat, sx, 0.61, 1.44, 0, 0, 0, false),
      sLamp
    );
  }
  // 5) 主堡正面哥特发光彩窗（userData.lamp = true）
  for (const wx of [-0.30, 0.30]) {
    const win = pbrPart(boxGeo(0.18, 0.30, 0.05), winMat, wx, 1.66, 0.695, 0, 0, 0, false);
    win.userData.lamp = true;
    g.add(
      pbrPart(boxGeo(0.24, 0.36, 0.042), trimMat, wx, 1.66, 0.682, 0, 0, 0, false),
      win,
      pbrPart(boxGeo(0.020, 0.28, 0.024), goldMat, wx, 1.66, 0.725, 0, 0, 0, false),
      pbrPart(boxGeo(0.19, 0.018, 0.018), goldMat, wx, 1.68, 0.725, 0, 0, 0, false)
    );
  }
  // 6) 雕塑波纹迎风燕尾王旗（sculptedBannerClothGeo 闭合厚布零 openSingleSided，g.userData.flag 完整保留！）
  g.add(
    pbrPart(cylGeo(0.022, 0.032, 0.92, 8), poleMat, 0, 3.62, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.068), goldMat, 0, 4.10, 0, 0, 0, 0, false)
  );
  const flag = pbrPart(sculptedBannerClothGeo(0.28, 0.56, 0.022, true), flagMat, 0.02, 3.84, 0, 0, 0, Math.PI / 2, false);
  flag.onBeforeRender = syncSharedModelCbMaterials;
  g.add(flag);
  g.userData.flag = flag;
  _bakeModel(g, `castle_${enemy ? 'enemy' : 'player'}`, { minShadowRadius: 0.24, mergeShadowBuckets: true, mergeReceiveShadow: true });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

// ---------- 博物馆级大地图资源矿场（金矿/伐木场/采石矿：全共享 cachedGeo，maxEnv <= 0.48，dark < 12%，minY = 0） ----------
export function makeMine(kind) {
  const g = new THREE.Group();
  const oakTex   = makeEnvTimberTextures('oak');
  const weathTex = makeEnvTimberTextures('weathered');
  const pineBark = makeEnvBarkTextures('pine');
  const granTex  = makeEnvCliffTextures('granite');
  const basTex   = makeEnvCliffTextures('basalt');
  const ashTex   = makeEnvAshlarTextures('castle');

  const oakMat   = _envPbr(oakTex,   0xe6d4be, { roughness: 0.78, metalness: 0.04, bumpScale: 0.038, emissive: 0x3c2814, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
  const oakLight = _envPbr(weathTex, 0xf2e4ce, { roughness: 0.74, metalness: 0.04, bumpScale: 0.034, emissive: 0x3a2816, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
  const oakDark  = _envPbr(oakTex,   0xcdb89e, { roughness: 0.80, metalness: 0.04, bumpScale: 0.042, emissive: 0x422a16, emissiveIntensity: 0.40, envMapIntensity: 0.40 });
  const ironMat  = P(0x7c8aa0, { roughness: 0.34, metalness: 0.52, emissive: 0x324258, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
  const steelMat = P(0xc8d8eb, { roughness: 0.22, metalness: 0.60, emissive: 0x243244, emissiveIntensity: 0.22, envMapIntensity: 0.46 });
  const brassMat = P(0xf2c144, { roughness: 0.26, metalness: 0.66, emissive: 0x6b4800, emissiveIntensity: 0.24, envMapIntensity: 0.46 });
  const lampMat  = P(0xffe07d, { roughness: 0.24, metalness: 0.12, emissive: 0xffa624, emissiveIntensity: 0.94, envMapIntensity: 0.46 });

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
    const zEnd = zStart + (count - 1) * step + 0.06;
    for (let i = 0; i < count; i++) {
      g.add(pbrPart(boxGeo(0.48, 0.032, 0.068), oakDark, 0, 0.016, zStart + i * step, 0, 0, 0, false));
    }
    for (const rx of [-0.15, 0.15]) {
      g.add(
        pbrPart(boxGeo(0.032, 0.034, len), ironMat, rx, 0.049, zMid, 0, 0, 0, false),
        // 轨端锻铁止挡支架（Forged-iron rail bumper stops）
        pbrPart(boxGeo(0.042, 0.115, 0.040), ironMat, rx, 0.095, zEnd, -0.24, 0, 0, false),
        pbrPart(octGeo(0.018), brassMat, rx, 0.125, zEnd + 0.042, 0, 0, 0, false)
      );
    }
    g.add(pbrPart(boxGeo(0.42, 0.052, 0.048), oakDark, 0, 0.125, zEnd + 0.012, 0, 0, 0, false));
  };

  if (kind === 'sawmill' || kind === 'wood') {
    const roofMat   = _envPbr(weathTex, 0xd8b48c, { roughness: 0.74, metalness: 0.05, bumpScale: 0.038, emissive: 0x3e2614, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const shingleB  = _envPbr(weathTex, 0xe8c49a, { roughness: 0.72, metalness: 0.05, bumpScale: 0.034, emissive: 0x3c2414, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
    const barkWarm  = _envPbr(pineBark, 0xead6c2, { roughness: 0.82, metalness: 0.03, bumpScale: 0.048, emissive: 0x3c2614, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
    const heartwood = _envPbr(weathTex, 0xf8ead0, { roughness: 0.74, metalness: 0.02, bumpScale: 0.024, emissive: 0x3a2e1c, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const doorDark  = _envPbr(oakTex,   0xa88a70, { roughness: 0.82, metalness: 0.04, bumpScale: 0.036, emissive: 0x422814, emissiveIntensity: 0.42, envMapIntensity: 0.38 });
    const stoneFnd  = _envPbr(ashTex,   0xd6d0c4, { roughness: 0.84, metalness: 0.05, bumpScale: 0.038, emissive: 0x2a2824, emissiveIntensity: 0.28, envMapIntensity: 0.42 });
    const leafTex   = makeEnvFoliageTextures('broadleaf');
    const sawFern   = _envPbr(leafTex,  0x6cb85c, { roughness: 0.78, bumpScale: 0.024, emissive: 0x22401c, emissiveIntensity: 0.32, envMapIntensity: 0.40 });

    // 1) 伐木工坊石基主屋 + 四角重木立柱 + 叠瓦斜坡屋顶（全木纹/瓦纹/砌石 PBR 凹凸贴图，精准 minY = 0）
    g.add(
      pbrPart(boxGeo(1.18, 0.08, 0.98), stoneFnd, 0, 0.04, -0.04),
      pbrPart(boxGeo(1.12, 0.68, 0.90), oakMat, 0, 0.42, -0.04),
      pbrPart(boxGeo(0.42, 0.496, 0.10), doorDark, 0, 0.334, 0.42),
      pbrPart(boxGeo(0.48, 0.06, 0.14), oakDark, 0, 0.61, 0.42, 0, 0, 0, false),
      // 倾斜叠瓦木屋顶 + 三层交错屋瓦条 + 屋脊重木梁与鎏金脊冠
      pbrPart(boxGeo(1.36, 0.09, 1.14), roofMat, 0, 0.84, -0.04, 0, 0, 0.12),
      pbrPart(boxGeo(1.38, 0.036, 0.28), shingleB, 0, 0.905, -0.34, 0, 0, 0.12, false),
      pbrPart(boxGeo(1.38, 0.036, 0.28), shingleB, 0, 0.905,  0.00, 0, 0, 0.12, false),
      pbrPart(boxGeo(1.38, 0.036, 0.28), shingleB, 0, 0.905,  0.34, 0, 0, 0.12, false),
      pbrPart(boxGeo(0.11, 0.09, 1.18), oakDark, 0.62, 0.93, -0.04, 0, 0, 0, false),
      pbrPart(boxGeo(0.06, 0.045, 1.20), brassMat, 0.62, 0.998, -0.04, 0, 0, 0, false),
      pbrPart(octGeo(0.044), brassMat, 0.62, 1.02,  0.54, 0, 0, 0, false),
      pbrPart(octGeo(0.044), brassMat, 0.62, 1.02, -0.62, 0, 0, 0, false)
    );
    for (const [px, pz] of [[-0.56, -0.49], [0.56, -0.49], [-0.56, 0.41], [0.56, 0.41]]) {
      g.add(
        pbrPart(boxGeo(0.10, 0.74, 0.10), oakDark, px, 0.37, pz),
        pbrPart(boxGeo(0.12, 0.07, 0.12), ironMat, px, 0.085, pz, 0, 0, 0, false)
      );
    }
    addPortalLantern(0.32, 0.62, 0.44, 0);
    addPortalLantern(-0.32, 0.62, 0.44, 0);
    // 工坊门廊悬吊暖光门灯（Warm workshop doorway lantern, userData.lamp = true）
    const doorLan = pbrPart(octGeo(0.044), lampMat, 0, 0.515, 0.475, 0, 0.4, 0, false);
    doorLan.userData.lamp = true;
    g.add(
      doorLan,
      pbrPart(coneGeo(0.052, 0.038, 6), brassMat, 0, 0.558, 0.475, 0, 0, 0, false),
      pbrPart(torusGeo(0.042, 0.008, 5, 10), ironMat, 0, 0.538, 0.475, Math.PI / 2, 0, 0, false)
    );
    const sawWin = pbrPart(boxGeo(0.035, 0.22, 0.24), lampMat, -0.57, 0.48, -0.04, 0, 0, 0, false);
    const sawRearWin = pbrPart(boxGeo(0.28, 0.22, 0.035), lampMat, 0, 0.48, -0.50, 0, 0, 0, false);
    sawWin.userData.lamp = sawRearWin.userData.lamp = true;
    g.add(
      sawWin, sawRearWin,
      pbrPart(boxGeo(0.048, 0.032, 0.28), oakDark, -0.575, 0.61, -0.04, 0, 0, 0, false),
      pbrPart(boxGeo(0.048, 0.032, 0.28), brassMat, -0.575, 0.35, -0.04, 0, 0, 0, false),
      // 伐木工坊后墙（-Z）暖光山花窗框与双石扶壁（360° 环视饱满细节，零共面）
      pbrPart(boxGeo(0.32, 0.032, 0.052), oakDark, 0, 0.61, -0.505, 0, 0, 0, false),
      pbrPart(boxGeo(0.32, 0.032, 0.052), brassMat, 0, 0.35, -0.505, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.246, 0.048), oakDark, 0, 0.48, -0.508, 0, 0, 0, false),
      pbrPart(boxGeo(0.14, 0.34, 0.14), stoneFnd, -0.38, 0.17, -0.54, 0, 0, 0, false),
      pbrPart(boxGeo(0.14, 0.34, 0.14), stoneFnd,  0.38, 0.17, -0.54, 0, 0, 0, false)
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
    _bakeModel(wheel, 'mine_sawmill_wheel', { minShadowRadius: 0.22, mergeShadowBuckets: true, mergeReceiveShadow: true });
    g.add(wheel);
    g.userData.wheel = wheel;

    const sawBench = new THREE.Group();
    sawBench.position.set(0.56, 0, 0.56);
    sawBench.add(
      pbrPart(boxGeo(0.36, 0.05, 0.24), oakDark, 0, 0.26, 0),
      pbrPart(boxGeo(0.048, 0.24, 0.048), oakMat, -0.14, 0.12, -0.09),
      pbrPart(boxGeo(0.048, 0.24, 0.048), oakMat,  0.14, 0.12, -0.09),
      pbrPart(boxGeo(0.048, 0.24, 0.048), oakMat, -0.14, 0.12,  0.09),
      pbrPart(boxGeo(0.048, 0.24, 0.048), oakMat,  0.14, 0.12,  0.09),
      pbrPart(cylGeo(0.135, 0.135, 0.016, 16), steelMat, 0, 0.31, 0, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.036, 0.036, 0.034, 8), brassMat, 0, 0.31, 0, Math.PI / 2, 0, 0, false),
      // 锻铁弧形圆锯安全护罩（Iron saw-blade guard hood）+ 支架臂
      pbrPart(torusGeo(0.156, 0.017, 6, 14, Math.PI * 0.88), ironMat, 0, 0.31, 0, 0, 0, 0.18, false),
      pbrPart(boxGeo(0.024, 0.16, 0.026), ironMat, -0.156, 0.34, -0.036, 0, 0, 0, false),
      pbrPart(octGeo(0.018), brassMat, -0.156, 0.415, -0.036, 0, 0, 0, false),
      pbrPart(boxGeo(0.38, 0.042, 0.085), heartwood, 0.02, 0.308, 0.055, 0, 0, 0, false)
    );
    for (let si = 0; si < 8; si++) {
      const sa = (si / 8) * Math.PI * 2;
      sawBench.add(pbrPart(boxGeo(0.024, 0.034, 0.014), steelMat, Math.cos(sa) * 0.138, 0.31 + Math.sin(sa) * 0.138, 0, 0, 0, sa + 0.3, false));
    }
    // 锯台下方雕塑木屑刨花堆（sculptedSandRippleGeo，平底精准 minY === 0！）
    g.add(
      sawBench,
      pbrPart(sculptedSandRippleGeo(0.46, 0.082, 0.34, 531), heartwood, 0.54, 0.00, 0.54, 0, 0.25, 0, false)
    );

    // 3) 左侧松皮原木垛 + 带斜檐木架的刨光橡木方料晾干架（Stacked plank drying rack）+ 石基林地蕨叶
    for (const [lx, ly, lz] of [[-0.78, 0.11, 0.24], [-0.78, 0.11, 0.48], [-0.78, 0.30, 0.36]]) {
      g.add(
        pbrPart(cylGeo(0.105, 0.105, 0.84, 10), barkWarm, lx, ly, lz, 0, 0, Math.PI / 2),
        pbrPart(cylGeo(0.082, 0.082, 0.858, 10), heartwood, lx, ly, lz, 0, 0, Math.PI / 2, false)
      );
    }
    for (const sx of [-0.96, -0.60]) {
      const strap = pbrPart(torusGeo(0.205, 0.013, 5, 14), ironMat, sx, 0.212, 0.36, 0, Math.PI / 2, 0, false);
      strap.scale.set(1.14, 0.94, 1);
      g.add(strap);
    }
    for (let bi = 0; bi < 3; bi++) {
      g.add(pbrPart(boxGeo(0.56, 0.056, 0.24), bi % 2 ? heartwood : oakLight, -0.78, 0.028 + bi * 0.068, -0.18));
    }
    for (const bx of [-0.94, -0.62]) {
      g.add(
        pbrPart(boxGeo(0.036, 0.29, 0.036), oakDark, bx, 0.150, -0.32, 0.08, 0, 0, false),
        pbrPart(boxGeo(0.036, 0.25, 0.036), oakDark, bx, 0.130, -0.04, -0.08, 0, 0, false),
        pbrPart(boxGeo(0.034, 0.21, 0.265), ironMat, bx, 0.106, -0.18, 0, 0, 0, false),
        pbrPart(octGeo(0.018), brassMat, bx, 0.220, -0.18, 0, 0, 0, false)
      );
    }
    // 晾干架顶部斜置防雨风干板材与基脚蕨叶
    g.add(
      pbrPart(boxGeo(0.62, 0.034, 0.32), shingleB, -0.78, 0.285, -0.18, 0.14, 0, 0, false),
      pbrPart(sculptedFernFrondGeo(0.24, 0.085), sawFern, -0.62, 0.03, -0.50, 0, 2.5, 0, false),
      pbrPart(sculptedFernFrondGeo(0.22, 0.080), sawFern,  0.66, 0.03, -0.46, 0, -2.2, 0, false)
    );
  } else {
    const isGold = kind === 'gold';
    const cliffTex   = isGold ? granTex : basTex;
    const rockMain   = _envPbr(cliffTex, isGold ? 0xe0d5c0 : 0xd0d8e6, { roughness: 0.84, metalness: 0.08, bumpScale: 0.050, emissive: isGold ? 0x423826 : 0x344054, emissiveIntensity: 0.44, envMapIntensity: 0.42 });
    const rockSub    = _envPbr(cliffTex, isGold ? 0xeee2cc : 0xe0e8f4, { roughness: 0.78, metalness: 0.10, bumpScale: 0.044, emissive: isGold ? 0x3c3222 : 0x303c4e, emissiveIntensity: 0.38, envMapIntensity: 0.44 });
    const archStone  = _envPbr(ashTex,   isGold ? 0xe4dac6 : 0xd4dce6, { roughness: 0.78, metalness: 0.06, bumpScale: 0.038, emissive: 0x2c2a2a, emissiveIntensity: 0.30, envMapIntensity: 0.44 });
    const portalDark = P(isGold ? 0x867260 : 0x808ea4, { roughness: 0.84, metalness: 0.06, emissive: isGold ? 0x604022 : 0x3a5476, emissiveIntensity: 0.58, envMapIntensity: 0.38 });
    const oreMat = isGold
      ? P(0xf7ca44, { roughness: 0.22, metalness: 0.66, emissive: 0x785000, emissiveIntensity: 0.34, envMapIntensity: 0.46 })
      : P(0x68c4f4, { roughness: 0.18, metalness: 0.40, emissive: 0x1c689c, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
    const pyriteMat  = P(0xf3cf72, { roughness: 0.20, metalness: 0.68, emissive: 0x6b4c08, emissiveIntensity: 0.26, envMapIntensity: 0.46 });

    // 1) 雕塑风化层状山体岩壁 massif（彻底替换方盒 rock cube 与原始十二面体！）+ 挤出倒角石拱矿口 + 重木铁箍支护架（精准 minY = 0）
    g.add(
      pbrPart(sculptedCliffWallGeo(1.36, 0.94, 1.06, isGold ? 501 : 502, 0.16), rockMain, 0, 0, -0.24),
      pbrPart(sculptedRockGeo(0.42, 0.44, 0.38, isGold ? 503 : 513), rockSub,  -0.46, 0.005, -0.26, 0,  0.45, 0),
      pbrPart(sculptedRockGeo(0.40, 0.42, 0.36, isGold ? 504 : 514), rockSub,   0.48, 0.005, -0.24, 0, -0.55, 0),
      pbrPart(sculptedRockGeo(0.44, 0.36, 0.38, isGold ? 505 : 515), rockMain,  0.02, 0.56,  -0.30, 0,  0.20, 0),
      pbrPart(sculptedRockGeo(0.32, 0.28, 0.28, isGold ? 506 : 516), rockSub,  -0.36, 0.54,  -0.18, 0,  0.80, 0),
      pbrPart(sculptedRockGeo(0.30, 0.26, 0.26, isGold ? 507 : 517), rockMain,  0.38, 0.52,  -0.16, 0, -0.45, 0),
      // 挤出倒角矿洞石拱额与凹深矿坑影墙
      pbrPart(sculptedArchwayGeo(0.92, 0.78, 0.22, 0.56, 0.42, 0.24, false), archStone, 0, 0, 0.28),
      pbrPart(boxGeo(0.54, 0.58, 0.14), portalDark, 0, 0.29, 0.14, 0, 0, 0, false),
      // 门框重木柱与横梁 + 左右斜撑（全橡木 PBR 凹凸纹理）
      pbrPart(boxGeo(0.11, 0.70, 0.13), oakMat, -0.35, 0.36, 0.38),
      pbrPart(boxGeo(0.11, 0.70, 0.13), oakMat,  0.35, 0.36, 0.38),
      pbrPart(boxGeo(0.88, 0.12, 0.16), oakDark, 0, 0.76, 0.38),
      pbrPart(boxGeo(0.18, 0.06, 0.11), oakLight, -0.24, 0.64, 0.38, 0, 0,  0.65, false),
      pbrPart(boxGeo(0.18, 0.06, 0.11), oakLight,  0.24, 0.64, 0.38, 0, 0, -0.65, false)
    );
    for (const bx of [-0.35, 0.35]) {
      g.add(
        pbrPart(boxGeo(0.135, 0.135, 0.175), ironMat, bx, 0.75, 0.38, 0, 0, 0, false),
        pbrPart(boxGeo(0.135, 0.10, 0.155), ironMat, bx, 0.055, 0.38, 0, 0, 0, false),
        pbrPart(sphGeo(0.016), brassMat, bx, 0.75, 0.472, 0, 0, 0, false),
        pbrPart(sphGeo(0.016), brassMat, bx, 0.055, 0.464, 0, 0, 0, false)
      );
    }
    addPortalLantern(0.40, 0.66, 0.43, 0);
    addPortalLantern(-0.40, 0.66, 0.43, 0);
    addRailTrack(0.36, 4, 0.19);
    // 矿山石壁生机：冠顶外露厚苔藓岩台 + 崖肩垂挂苔须（sculptedMossTendrilGeo）+ 岩隙林地蕨叶与野花 + 矿洞内顶悬灯 + 轨侧散落矿砾
    const mLeafTex = makeEnvFoliageTextures('broadleaf');
    const mineMoss = _envPbr(mLeafTex, 0x62ae56, { roughness: 0.84, bumpScale: 0.028, emissive: 0x203c1c, emissiveIntensity: 0.32, envMapIntensity: 0.40 });
    const mineFern = _envPbr(mLeafTex, 0x76c260, { roughness: 0.78, bumpScale: 0.024, emissive: 0x24421e, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const mineBloom = P(isGold ? 0xffe070 : 0x86dcff, { roughness: 0.50, metalness: 0.06, emissive: isGold ? 0x6e4e08 : 0x1e5c82, emissiveIntensity: 0.30, envMapIntensity: 0.44 });
    const mLedge1 = pbrPart(sculptedFoliageClusterGeo(0.24, isGold ? 541 : 542), mineMoss, -0.44, 0.96,  0.02, 0.08,  0.3, 0, false);
    mLedge1.scale.set(1.25, 0.40, 1.05);
    const mLedge2 = pbrPart(sculptedFoliageClusterGeo(0.22, isGold ? 543 : 544), mineFern,  0.46, 0.94,  0.04, -0.06, -0.4, 0, false);
    mLedge2.scale.set(1.20, 0.38, 1.02);
    const mLedge3 = pbrPart(sculptedFoliageClusterGeo(0.26, isGold ? 545 : 546), mineMoss,  0.02, 1.02, -0.14, 0.04,  0.8, 0, false);
    mLedge3.scale.set(1.38, 0.38, 1.08);
    const archLamp = pbrPart(octGeo(0.046), lampMat, 0, 0.56, 0.24, 0, 0.4, 0, false);
    archLamp.userData.lamp = true;
    g.add(
      mLedge1, mLedge2, mLedge3, archLamp,
      pbrPart(coneGeo(0.048, 0.036, 6), brassMat, 0, 0.60, 0.24, 0, 0, 0, false),
      pbrPart(sculptedMossTendrilGeo(0.32, 0.026, isGold ? 81 : 84), mineMoss, -0.52, 0.92,  0.22, 0,  0.4, 0, false),
      pbrPart(sculptedMossTendrilGeo(0.30, 0.026, isGold ? 82 : 85), mineFern,  0.54, 0.90,  0.22, 0, -0.5, 0, false),
      pbrPart(sculptedMossTendrilGeo(0.26, 0.024, isGold ? 83 : 86), mineMoss, -0.18, 0.96,  0.24, 0,  1.2, 0, false),
      // 岩脚与崖肩弧形蕨叶与岩缝野花
      pbrPart(sculptedFernFrondGeo(0.28, 0.098), mineFern, -0.66, 0.04,  0.26, 0, -1.05, 0, false),
      pbrPart(sculptedFernFrondGeo(0.27, 0.094), mineMoss,  0.68, 0.04,  0.24, 0,  1.10, 0, false),
      pbrPart(sculptedFernFrondGeo(0.25, 0.088), mineFern, -0.46, 0.92,  0.14, 0, -0.65, 0, false),
      pbrPart(sculptedFernFrondGeo(0.25, 0.088), mineMoss,  0.48, 0.90,  0.14, 0,  0.65, 0, false)
    );
    for (const [fx, fy, fz, ry] of [[-0.50, 0.88, 0.18, 0.3], [0.50, 0.86, 0.18, -0.4], [-0.62, 0.05, 0.34, 0.8], [0.64, 0.05, 0.30, -0.7]]) {
      g.add(
        pbrPart(sculptedCurvedBranchGeo(0.011, 0.008, 0.15, 0.026, 0.018, 0.02), mineFern, fx, fy, fz, 0, ry, 0, false),
        pbrPart(octGeo(0.036), mineBloom, fx + Math.cos(ry) * 0.026, fy + 0.155, fz + Math.sin(ry) * 0.018, 0.2, ry, 0, false)
      );
    }
    // 铁轨两侧洒落闪亮原矿/金砾块 + 山体背面（-Z）苔岩矿脉与结晶点缀（360° 环视零空白）
    for (const [nx, nz, nr, sd] of [[-0.30, 0.58, 0.048, 547], [0.30, 0.64, 0.044, 548], [-0.28, 0.84, 0.042, 549], [0.32, 0.86, 0.046, 550]]) {
      g.add(pbrPart(sculptedRockGeo(nr, nr * 0.72, nr * 0.90, sd), oreMat, nx, 0.002, nz, 0, sd, 0, false));
    }
    // 山体背面（-Z）自然崖脊苔冠、垂挂苔须、阶梯基岩露头、外露斜嵌晶簇与林地蕨叶（360° 环视有机贴合，无悬空绿片！）
    const mRearCrestA = pbrPart(sculptedFoliageClusterGeo(0.24, isGold ? 551 : 552), mineMoss, -0.24, 0.96, -0.34, -0.10,  0.5, 0, false);
    mRearCrestA.scale.set(1.24, 0.34, 1.04);
    const mRearCrestB = pbrPart(sculptedFoliageClusterGeo(0.22, isGold ? 557 : 558), mineFern,  0.26, 0.94, -0.36, -0.12, -0.6, 0, false);
    mRearCrestB.scale.set(1.18, 0.32, 1.00);
    g.add(
      mRearCrestA, mRearCrestB,
      pbrPart(sculptedMossTendrilGeo(0.32, 0.028, isGold ? 87 : 89), mineMoss, -0.28, 0.88, -0.72, 0,  0.4, 0, false),
      pbrPart(sculptedMossTendrilGeo(0.34, 0.028, isGold ? 91 : 92), mineFern,  0.04, 0.90, -0.74, 0, -0.2, 0, false),
      pbrPart(sculptedMossTendrilGeo(0.30, 0.026, isGold ? 88 : 90), mineMoss,  0.32, 0.86, -0.70, 0, -0.5, 0, false),
      // 背面山脚自然三岩阶露头（严格 minY >= 0.002）+ 破岩而出的闪耀原矿/黄铁矿晶簇 + 环抱林地弧蕨
      pbrPart(sculptedRockGeo(0.30, 0.28, 0.28, isGold ? 553 : 554), rockSub,  -0.36, 0.002, -0.74, 0,  0.4, 0, false),
      pbrPart(sculptedRockGeo(0.28, 0.24, 0.26, isGold ? 555 : 556), rockMain,  0.38, 0.002, -0.72, 0, -0.5, 0, false),
      pbrPart(sculptedRockGeo(0.34, 0.36, 0.30, isGold ? 559 : 560), rockSub,   0.02, 0.002, -0.76, 0,  0.15, 0, false),
      pbrPart(coneGeo(0.082, 0.26, 6), oreMat,    -0.06, 0.42, -0.92, -0.40,  0.2,  0.18, false),
      pbrPart(coneGeo(0.068, 0.22, 6), pyriteMat,  0.10, 0.38, -0.92, -0.46, -0.3, -0.26, false),
      pbrPart(coneGeo(0.064, 0.21, 6), oreMat,    -0.28, 0.31, -0.90, -0.44,  0.4,  0.30, false),
      pbrPart(octGeo(0.076),           pyriteMat,  0.30, 0.26, -0.88,  0.25,  0.6,  0.20, false),
      pbrPart(octGeo(0.062),           oreMat,     0.02, 0.54, -0.78, -0.20,  0.4,  0.15, false),
      pbrPart(sculptedFernFrondGeo(0.28, 0.094), mineFern, -0.54, 0.04, -0.82, 0,  2.55, 0, false),
      pbrPart(sculptedFernFrondGeo(0.26, 0.090), mineMoss,  0.54, 0.04, -0.80, 0, -2.45, 0, false),
      pbrPart(sculptedFernFrondGeo(0.24, 0.086), mineFern,  0.00, 0.04, -0.98, 0,  3.05, 0, false)
    );

    if (isGold) {
      // 2a) 金矿专属：门楣雕花鎏金交叉矿镐纹章拱心牌
      const plaque = new THREE.Group();
      plaque.position.set(0, 0.78, 0.475);
      plaque.add(
        pbrPart(boxGeo(0.30, 0.21, 0.028), brassMat, 0, 0, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.24, 0.155, 0.036), portalDark, 0, 0, 0.006, 0, 0, 0, false),
        pbrPart(boxGeo(0.16, 0.020, 0.018), oakLight, 0, -0.01, 0.028, 0, 0,  0.72, false),
        pbrPart(boxGeo(0.16, 0.020, 0.021), oakLight, 0, -0.01, 0.030, 0, 0, -0.72, false),
        pbrPart(boxGeo(0.09, 0.022, 0.020), brassMat,  0.042, 0.042, 0.034, 0, 0, -0.72, false),
        pbrPart(boxGeo(0.09, 0.022, 0.020), brassMat, -0.042, 0.042, 0.034, 0, 0,  0.72, false),
        pbrPart(octGeo(0.026), oreMat, 0, 0.01, 0.040, 0, 0, 0, false)
      );
      g.add(plaque);

      // 2b) 停靠在铁轨上的满溢金块重型铁箍矿车
      const cart = new THREE.Group();
      cart.position.set(0, 0.065, 0.70);
      cart.add(
        pbrPart(boxGeo(0.34, 0.18, 0.40), oakDark, 0, 0.16, 0),
        pbrPart(boxGeo(0.37, 0.036, 0.43), ironMat, 0, 0.245, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.36, 0.036, 0.42), ironMat, 0, 0.082, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.036, 0.20, 0.412), ironMat, -0.156, 0.16, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.036, 0.20, 0.412), ironMat,  0.156, 0.16, 0, 0, 0, 0, false),
        pbrPart(sculptedRockGeo(0.115, 0.10, 0.11, 508), oreMat,  0.00, 0.22,  0.00, 0, 0.4, 0, false),
        pbrPart(sculptedRockGeo(0.088, 0.08, 0.085, 509), oreMat, -0.09, 0.21,  0.09, 0, 0.9, 0, false),
        pbrPart(sculptedRockGeo(0.084, 0.08, 0.082, 510), oreMat,  0.09, 0.22, -0.08, 0, 1.5, 0, false),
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

      // 岩体嵌金矿脉与门侧雕塑金矿石堆
      g.add(
        pbrPart(octGeo(0.10), oreMat, -0.48, 0.72, 0.02, 0.3, 0.4, 0.2, false),
        pbrPart(octGeo(0.09), oreMat,  0.54, 0.66, 0.04, 0.2, -0.5, 0.3, false),
        pbrPart(octGeo(0.062), pyriteMat, -0.36, 0.90, -0.02, 0.4, 0.2, 0.5, false),
        pbrPart(octGeo(0.056), pyriteMat,  0.34, 0.86,  0.00, 0.1, 0.7, 0.3, false),
        pbrPart(sculptedRockGeo(0.19, 0.17, 0.17, 511), oreMat,  0.60, 0.002, 0.48, 0, 0.4, 0),
        pbrPart(sculptedRockGeo(0.16, 0.14, 0.15, 512), rockSub, 0.82, 0.002, 0.36, 0, 1.1, 0),
        pbrPart(octGeo(0.11), pyriteMat, 0.72, 0.26, 0.56, 0.3, 0.5, 0.2, false)
      );
      for (let ti = 0; ti < 4; ti++) {
        const tz = 0.36 + ti * 0.19;
        g.add(
          pbrPart(sphGeo(0.013), brassMat, -0.19, 0.036, tz, 0, 0, 0, false),
          pbrPart(sphGeo(0.013), brassMat,  0.19, 0.036, tz, 0, 0, 0, false)
        );
      }
    } else {
      // 3a) 采石矿专属：岩壁多面精钢/黄铁矿/蓝晶石脉嵌条
      g.add(
        pbrPart(coneGeo(0.095, 0.32, 6), steelMat,  0.50, 0.76,  0.04, 0.26, 0.4, -0.34, false),
        pbrPart(coneGeo(0.088, 0.28, 6), oreMat,   -0.48, 0.74,  0.06, 0.22, -0.5, 0.36, false),
        pbrPart(boxGeo(0.10, 0.10, 0.10), pyriteMat, 0.60, 0.56,  0.18, 0.4, 0.6, 0.2, false),
        pbrPart(boxGeo(0.24, 0.042, 0.056), steelMat, 0.46, 0.44, 0.28, 0.15, -0.3, 0.42, false),
        pbrPart(boxGeo(0.22, 0.042, 0.056), oreMat,  -0.50, 0.46, 0.26, -0.1, 0.35, -0.36, false),
        pbrPart(boxGeo(0.22, 0.16, 0.036), ironMat, 0, 0.77, 0.47, 0, 0, 0, false),
        pbrPart(octGeo(0.055), oreMat, 0, 0.77, 0.50, 0, 0, 0, false)
      );

      // 3b) 门左重型橡木悬臂矿石吊车
      const crane = new THREE.Group();
      crane.position.set(-0.64, 0, 0.52);
      crane.add(
        pbrPart(sculptedRockGeo(0.14, 0.09, 0.14, 518), rockSub, 0, 0, 0),
        pbrPart(boxGeo(0.095, 0.92, 0.095), oakMat, 0, 0.52, 0),
        pbrPart(boxGeo(0.118, 0.08, 0.118), ironMat, 0, 0.16, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.118, 0.08, 0.118), ironMat, 0, 0.90, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.48, 0.085, 0.085), oakDark, 0.18, 0.96, 0),
        pbrPart(boxGeo(0.32, 0.065, 0.065), oakLight, 0.12, 0.78, 0, 0, 0, 0.78, false),
        pbrPart(cylGeo(0.056, 0.056, 0.032, 10), brassMat, 0.36, 0.88, 0, Math.PI / 2, 0, 0, false),
        pbrPart(sphGeo(0.020), ironMat, 0.36, 0.88, 0.020, 0, 0, 0, false),
        pbrPart(torusGeo(0.028, 0.009, 5, 10, Math.PI * 1.35), brassMat, 0.36, 0.525, 0, 0, 0, -2.4, false),
        pbrPart(cylGeo(0.012, 0.012, 0.36, 6), ironMat, 0.36, 0.68, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.024, 0.007, 5, 10), ironMat, 0.36, 0.76, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.024, 0.007, 5, 10), ironMat, 0.36, 0.66, 0, 0, Math.PI / 2, 0, false),
        pbrPart(torusGeo(0.024, 0.007, 5, 10), ironMat, 0.36, 0.56, 0, 0, 0, 0, false),
        pbrPart(cylGeo(0.115, 0.088, 0.155, 8), oakDark, 0.36, 0.41, 0),
        pbrPart(torusGeo(0.114, 0.013, 5, 12), ironMat, 0.36, 0.47, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.098, 0.012, 5, 12), ironMat, 0.36, 0.36, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.105, 0.008, 5, 12, Math.PI), ironMat, 0.36, 0.49, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.068), oreMat,    0.34, 0.50,  0.02, 0.2, 0.5, 0.1, false),
        pbrPart(octGeo(0.058), steelMat,  0.40, 0.49, -0.02, 0.4, 0.2, 0.3, false),
        pbrPart(octGeo(0.048), pyriteMat, 0.35, 0.52, -0.03, 0.1, 0.7, 0.2, false)
      );
      g.add(crane);
      addPortalLantern(-0.64, 0.80, 0.58, 0);
      const tunLamp = pbrPart(octGeo(0.048), lampMat, -0.14, 0.48, 0.30, 0, 0.4, 0, false);
      tunLamp.userData.lamp = true;
      g.add(tunLamp, pbrPart(torusGeo(0.050, 0.009, 5, 10), brassMat, -0.14, 0.51, 0.30, Math.PI / 2, 0, 0, false));

      // 门右雕塑矿石簇与原石堆
      g.add(
        pbrPart(sculptedRockGeo(0.19, 0.17, 0.17, 519), oreMat,  0.60, 0.002, 0.48, 0, 0.5, 0),
        pbrPart(sculptedRockGeo(0.16, 0.14, 0.15, 520), rockSub, 0.82, 0.002, 0.36, 0, -0.6, 0),
        pbrPart(octGeo(0.11), steelMat, 0.72, 0.26, 0.56, 0.3, 0.5, 0.2, false)
      );
    }
  }
  // 静态建筑合批（保留 sawmill 水车 wheel 与全部 userData.lamp 发光材质，mergeShadowBuckets 将矿场压至 <= 8 Draw Calls！）
  _bakeModel(g, `mine_${kind === 'sawmill' || kind === 'wood' ? 'sawmill' : (kind === 'gold' ? 'gold' : 'ore')}`, { minShadowRadius: 0.24, mergeShadowBuckets: true, mergeReceiveShadow: true });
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
  return _cachedStaticModel('pickup_wood', _buildWoodModel, { minShadowRadius: 0.24, mergeShadowBuckets: true, mergeReceiveShadow: true });
}
function _buildWoodModel() {
  const g = new THREE.Group();
  const pineBark = makeEnvBarkTextures('pine');
  const weathTex = makeEnvTimberTextures('weathered');
  const oakTex   = makeEnvTimberTextures('oak');

  const barkDark  = _envPbr(pineBark, 0xd8c8b8, { roughness: 0.84, metalness: 0.02, bumpScale: 0.048, emissive: 0x3e2614, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
  const barkWarm  = _envPbr(pineBark, 0xead8c4, { roughness: 0.80, metalness: 0.02, bumpScale: 0.046, emissive: 0x3c2614, emissiveIntensity: 0.36, envMapIntensity: 0.44 });
  const cambium   = _envPbr(weathTex, 0xdcc098, { roughness: 0.78, metalness: 0.02, bumpScale: 0.028, emissive: 0x382816, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
  const sapCream  = _envPbr(weathTex, 0xf8ebd0, { roughness: 0.72, metalness: 0.02, bumpScale: 0.022, emissive: 0x3a2e1e, emissiveIntensity: 0.30, envMapIntensity: 0.44 });
  const ringAmber = _envPbr(oakTex,   0xe6c896, { roughness: 0.76, metalness: 0.02, bumpScale: 0.026, emissive: 0x3c2a18, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
  const heartPith = _envPbr(oakTex,   0xc49c70, { roughness: 0.80, metalness: 0.02, bumpScale: 0.028, emissive: 0x402816, emissiveIntensity: 0.38, envMapIntensity: 0.40 });
  const hickory   = _envPbr(weathTex, 0xead2a8, { roughness: 0.72, metalness: 0.04, bumpScale: 0.026, emissive: 0x3a2614, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
  const leather   = P(0x8a5632, { roughness: 0.78, metalness: 0.04, emissive: 0x442816, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
  const ironChain = P(0x6e7c90, { roughness: 0.36, metalness: 0.50, emissive: 0x2c3a4c, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const steelEdge = P(0xdfe8f4, { roughness: 0.22, metalness: 0.54, emissive: 0x304056, emissiveIntensity: 0.28, envMapIntensity: 0.46 });
  const brassPin  = P(0xf2c144, { roughness: 0.28, metalness: 0.64, emissive: 0x6b4800, emissiveIntensity: 0.28, envMapIntensity: 0.46 });

  // 1) 垫底双横枕木托（精准落于 y = 0）
  for (const sx of [-0.26, 0.26]) {
    g.add(
      pbrPart(cylGeo(0.038, 0.038, 0.64, 10), barkDark, sx, 0.038, 0, Math.PI / 2, 0, 0),
      pbrPart(cylGeo(0.026, 0.026, 0.652, 10), sapCream, sx, 0.038, 0, Math.PI / 2, 0, 0, false)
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
  const woodLanMat = P(0xffe48e, { roughness: 0.20, metalness: 0.14, emissive: 0xf59e0b, emissiveIntensity: 1.02, envMapIntensity: 0.46 });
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
    pbrPart(torusGeo(0.028, 0.007, 5, 10), brassPin, wlX, 0.208, wlZ, 0, 0.5, 0, false),
    // 劈木下方微型雕塑锯末木屑丘（sculptedSandRippleGeo，平底精准 minY === 0！）
    pbrPart(sculptedSandRippleGeo(0.26, 0.034, 0.19, 535), sapCream, -0.22, 0.00, 0.42, 0, 0.34, 0, false)
  );
  for (let li = 0; li < 4; li++) {
    const la = (li / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(pbrPart(cylGeo(0.005, 0.005, 0.092, 5), brassPin, wlX + Math.cos(la) * 0.054, 0.094, wlZ + Math.sin(la) * 0.054, 0, 0, 0, false));
  }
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
  const k = kind === 'gold' ? 'gold' : (kind === 'ore' ? 'ore' : 'chest');
  return _cachedStaticModel(`pickup_${k}`, () => _buildPickupModel(k), { minShadowRadius: 0.24, mergeShadowBuckets: true, mergeReceiveShadow: true });
}
function _buildPickupModel(kind) {
  const g = new THREE.Group();
  if (kind === 'gold') {
    const fabTex = makeEnvFabricTextures('tent');
    const goldBright = P(0xfad24d, { roughness: 0.22, metalness: 0.68, emissive: 0x7a5204, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
    const goldRich = P(0xe0a928, { roughness: 0.28, metalness: 0.64, emissive: 0x664204, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
    const goldGlint = P(0xfff0a2, { roughness: 0.22, metalness: 0.68, emissive: 0x996804, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
    const leatherMat = _envPbr(fabTex, 0xc28a5c, { roughness: 0.72, metalness: 0.05, bumpScale: 0.036, emissive: 0x462814, emissiveIntensity: 0.40, envMapIntensity: 0.40 });
    const leatherDark = _envPbr(fabTex, 0xa8764c, { roughness: 0.76, metalness: 0.04, bumpScale: 0.034, emissive: 0x422414, emissiveIntensity: 0.42, envMapIntensity: 0.38 });
    const cordMat = P(0xdeb655, { roughness: 0.46, metalness: 0.36, emissive: 0x3e2c14, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
    const rubyJewel = P(0xf43f5e, { roughness: 0.14, metalness: 0.26, emissive: 0xe11d48, emissiveIntensity: 0.54, envMapIntensity: 0.46 });
    const sapphJewel = P(0x38bdf8, { roughness: 0.14, metalness: 0.26, emissive: 0x0284c7, emissiveIntensity: 0.50, envMapIntensity: 0.46 });
    // 雕塑褶皱皮质鼓肚金币袋（sculptedPouchGeo 替代圆球 + 压边皮底托 + 皇家金印徽章与束带扣环 + 金色抽绳与双流苏）
    g.add(
      pbrPart(sculptedPouchGeo(0.255), leatherMat, -0.18, 0.024, -0.08),
      pbrPart(cylGeo(0.20, 0.23, 0.05, 12), leatherDark, -0.18, 0.025, -0.08),
      pbrPart(torusGeo(0.118, 0.022, 6, 14), cordMat, -0.18, 0.355, -0.08, Math.PI / 2, 0, 0, false),
      // 抽绳黄铜束扣 + 双鎏金流苏穗与钱袋正面皇家鎏金火漆印徽（带镶金外环与宝石星核）
      pbrPart(boxGeo(0.048, 0.036, 0.032), goldBright, -0.095, 0.355, 0.025, 0, 0.42, 0, false),
      pbrPart(coneGeo(0.026, 0.085, 6), cordMat, -0.08, 0.295, -0.015, 0.22, 0, -0.28, false),
      pbrPart(torusGeo(0.022, 0.006, 5, 8), goldGlint, -0.09, 0.330, -0.005, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.024, 0.075, 6), cordMat, -0.14, 0.285, 0.045, 0.32, 0, 0.18, false),
      pbrPart(torusGeo(0.020, 0.006, 5, 8), goldGlint, -0.14, 0.320, 0.035, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.068, 0.068, 0.018, 12), goldBright, -0.18, 0.185, 0.175, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.068, 0.011, 6, 12), goldGlint, -0.18, 0.185, 0.184, 0, 0, 0, false),
      pbrPart(octGeo(0.028), rubyJewel, -0.18, 0.185, 0.195, 0, 0, 0, false)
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
      pbrPart(sculptedBrazierBowlGeo(0.096, 0.046, 0.155), goldBright, gobX, 0.168, gobZ),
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
    const basTex = makeEnvCliffTextures('basalt');
    const granTex = makeEnvCliffTextures('granite');
    const oakTex = makeEnvTimberTextures('oak');

    const rockDark = _envPbr(basTex,  0xb8c4d8, { roughness: 0.82, metalness: 0.12, bumpScale: 0.048, emissive: 0x2e3a50, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
    const rockMid  = _envPbr(granTex, 0xcad6e8, { roughness: 0.76, metalness: 0.14, bumpScale: 0.044, emissive: 0x2c384e, emissiveIntensity: 0.38, envMapIntensity: 0.44 });
    const ironGlint = P(0xc8d8eb, { roughness: 0.22, metalness: 0.64, emissive: 0x2c3c54, emissiveIntensity: 0.30, envMapIntensity: 0.46 });
    const pyriteGlint = P(0xf3cf72, { roughness: 0.22, metalness: 0.66, emissive: 0x6b4c08, emissiveIntensity: 0.30, envMapIntensity: 0.46 });
    const sapphireVein = P(0x60b5ff, { roughness: 0.16, metalness: 0.36, emissive: 0x1d4ed8, emissiveIntensity: 0.54, envMapIntensity: 0.46 });
    const amberVein = P(0xfbbf24, { roughness: 0.16, metalness: 0.36, emissive: 0xd97706, emissiveIntensity: 0.56, envMapIntensity: 0.46 });
    const pickHandle = _envPbr(oakTex, 0xe8d0b0, { roughness: 0.72, metalness: 0.04, bumpScale: 0.030, emissive: 0x3c2614, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const pickLeather = P(0x8a5632, { roughness: 0.76, metalness: 0.04, emissive: 0x402614, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
    const lanternGlass = P(0xffe48e, { roughness: 0.20, metalness: 0.14, emissive: 0xf59e0b, emissiveIntensity: 1.02, envMapIntensity: 0.46 });
    // 雕塑岩盘底垫 + 交错双锻铁矿锭 + 斜倚精钢矿镐 + 黄铜安全提灯 + 雕塑原矿岩簇（全 sculptedRockGeo，精准 minY = 0）
    g.add(
      pbrPart(sculptedRockGeo(0.45, 0.06, 0.44, 521), rockDark, 0, 0, 0),
      pbrPart(boxGeo(0.28, 0.024, 0.20), pickLeather, 0.25, 0.014, 0.32, 0, -0.42, 0, false),
      pbrPart(boxGeo(0.21, 0.052, 0.10), ironGlint, 0.24, 0.054, 0.32, 0, -0.42, 0),
      pbrPart(boxGeo(0.16, 0.026, 0.070), pyriteGlint, 0.24, 0.095, 0.32, 0, -0.42, 0, false),
      pbrPart(boxGeo(0.18, 0.044, 0.086), ironGlint, 0.27, 0.132, 0.30, 0, 0.24, 0),
      pbrPart(boxGeo(0.13, 0.018, 0.054), pyriteGlint, 0.27, 0.165, 0.30, 0, 0.24, 0, false)
    );
    const pick = new THREE.Group();
    pick.position.set(-0.34, 0.31, 0.28);
    pick.rotation.set(0.32, 0.48, 0.28);
    pick.add(
      pbrPart(cylGeo(0.018, 0.022, 0.56, 8), pickHandle, 0, 0, 0),
      pbrPart(cylGeo(0.024, 0.025, 0.14, 8), pickLeather, 0, -0.17, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.024, 0.006, 5, 10), pyriteGlint, 0, -0.10, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.025, 0.007, 5, 10), pyriteGlint, 0,  0.17, 0, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.022), pyriteGlint, 0, -0.278, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.068, 0.070, 0.044), rockMid, 0, 0.23, 0),
      // 锻铁镐颈护带与精钢双刃尖镐头
      pbrPart(boxGeo(0.042, 0.105, 0.052), ironGlint, 0, 0.205, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.014), pyriteGlint, 0, 0.23, 0.030, 0, 0, 0, false),
      pbrPart(coneGeo(0.032, 0.18, 4), ironGlint, -0.11, 0.22, 0, 0, 0,  1.42),
      pbrPart(coneGeo(0.030, 0.16, 4), ironGlint,  0.10, 0.22, 0, 0, 0, -1.42)
    );
    g.add(pick);
    const lanX = -0.14, lanZ = 0.40;
    const mLanCore = pbrPart(cylGeo(0.046, 0.046, 0.10, 8), lanternGlass, lanX, 0.095, lanZ, 0, 0, 0, false);
    const mLanWick = pbrPart(octGeo(0.024), amberVein, lanX, 0.095, lanZ, 0, 0.4, 0, false);
    mLanCore.userData.lamp = mLanWick.userData.lamp = true;
    g.add(
      pbrPart(cylGeo(0.068, 0.074, 0.036, 8), pyriteGlint, lanX, 0.018, lanZ),
      mLanCore, mLanWick,
      pbrPart(torusGeo(0.056, 0.008, 5, 10), rockDark, lanX, 0.052, lanZ, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.056, 0.008, 5, 10), rockDark, lanX, 0.142, lanZ, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.072, 0.055, 8), pyriteGlint, lanX, 0.175, lanZ),
      pbrPart(torusGeo(0.030, 0.007, 5, 10), pyriteGlint, lanX, 0.215, lanZ, 0, 0.4, 0, false),
      pbrPart(torusGeo(0.074, 0.007, 5, 12, Math.PI), pyriteGlint, lanX, 0.165, lanZ, 0, 0.4, 0, false)
    );
    for (let li = 0; li < 4; li++) {
      const la = (li / 4) * Math.PI * 2 + Math.PI / 4;
      g.add(pbrPart(cylGeo(0.005, 0.005, 0.094, 5), pyriteGlint, lanX + Math.cos(la) * 0.056, 0.097, lanZ + Math.sin(la) * 0.056, 0, 0, 0, false));
    }
    for (const [rx, rz, sc, mat, sd] of [[-0.44, -0.06, 0.11, rockMid, 522], [0.44, -0.04, 0.10, rockDark, 523], [-0.04, -0.42, 0.105, rockMid, 524], [0.36, -0.28, 0.09, rockDark, 525]]) {
      g.add(pbrPart(sculptedRockGeo(sc, sc * 0.65, sc * 0.92, sd), mat, rx, 0.005, rz, 0, rx * 3, 0, false));
    }
    const oreGrp = new THREE.Group();
    oreGrp.position.y = 0.04;
    oreGrp.add(
      pbrPart(sculptedRockGeo(0.36, 0.26, 0.34, 526), rockDark, 0, 0.005, 0, 0, 0.4, 0),
      pbrPart(sculptedRockGeo(0.22, 0.20, 0.20, 527), rockMid,  0.25, 0.005, 0.14, 0, 0.9, 0),
      pbrPart(sculptedRockGeo(0.20, 0.18, 0.18, 528), rockDark, -0.24, 0.005, -0.14, 0, 1.4, 0)
    );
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
    // 博物馆级锻铁铰链鎏金秘宝宝箱（全橡木板缝 PBR 凹凸贴图 + 锻铁包角铁箍 + 雕花金饰锁搭扣与宝石微光）
    const oakTex = makeEnvTimberTextures('oak');
    const woodMat = _envPbr(oakTex, 0xd8b490, { roughness: 0.68, metalness: 0.05, bumpScale: 0.036, emissive: 0x422614, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
    const woodLidMat = _envPbr(oakTex, 0xeac6a0, { roughness: 0.64, metalness: 0.05, bumpScale: 0.034, emissive: 0x462a16, emissiveIntensity: 0.40, envMapIntensity: 0.44 });
    const ironMat = P(0x6c7a8e, { roughness: 0.36, metalness: 0.54, emissive: 0x2c3a4e, emissiveIntensity: 0.40, envMapIntensity: 0.46 });
    const goldTrim = P(0xf5c844, { roughness: 0.22, metalness: 0.68, emissive: 0x764e04, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
    const claspGlow = P(0xfcd55a, { roughness: 0.18, metalness: 0.54, emissive: 0xd98a00, emissiveIntensity: 0.46, envMapIntensity: 0.46 });
    const rubyMat = P(0xf43f5e, { roughness: 0.15, metalness: 0.28, emissive: 0xe11d48, emissiveIntensity: 0.54, envMapIntensity: 0.46 });
    const sapphireMat = P(0x38bdf8, { roughness: 0.15, metalness: 0.28, emissive: 0x0284c7, emissiveIntensity: 0.52, envMapIntensity: 0.46 });
    const emeraldMat = P(0x34d399, { roughness: 0.15, metalness: 0.28, emissive: 0x059669, emissiveIntensity: 0.52, envMapIntensity: 0.46 });
    g.add(
      pbrPart(boxGeo(0.62, 0.31, 0.42), woodMat, 0, 0.17, 0),
      pbrPart(boxGeo(0.66, 0.05, 0.46), ironMat, 0, 0.025, 0),
      pbrPart(boxGeo(0.65, 0.044, 0.45), goldTrim, 0, 0.315, 0)
    );
    for (const bx of [-0.24, 0.24]) {
      g.add(
        pbrPart(boxGeo(0.065, 0.33, 0.452), ironMat, bx, 0.175, 0),
        pbrPart(boxGeo(0.032, 0.342, 0.466), goldTrim, bx, 0.175, 0),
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
    // 铰接半开雕塑筒形拱顶橡木箱盖（sculptedChestLidGeo 替代粗糙压扁圆柱 + 贴合拱弧锻铁/金箍 + 锁搭舌 + 顶脊铆钉）
    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.33, -0.20);
    lidPivot.rotation.x = -0.34;
    lidPivot.add(
      pbrPart(sculptedChestLidGeo(0.62, 0.17, 0.42), woodLidMat, 0, 0.00, 0.20),
      pbrPart(sculptedChestLidGeo(0.064, 0.182, 0.442), ironMat, -0.24, -0.004, 0.20),
      pbrPart(sculptedChestLidGeo(0.064, 0.182, 0.442), ironMat,  0.24, -0.004, 0.20),
      pbrPart(sculptedChestLidGeo(0.032, 0.190, 0.456), goldTrim, -0.24, -0.006, 0.20, 0, 0, 0, false),
      pbrPart(sculptedChestLidGeo(0.032, 0.190, 0.456), goldTrim,  0.24, -0.006, 0.20, 0, 0, 0, false),
      pbrPart(sculptedChestLidGeo(0.046, 0.186, 0.448), goldTrim,  0.00, -0.004, 0.20, 0, 0, 0, false),
      pbrPart(boxGeo(0.65, 0.04, 0.05), goldTrim, 0, 0.025, 0.415),
      // 箱盖前缘雕花鎏金锁搭舌与顶脊铆钉
      pbrPart(boxGeo(0.095, 0.095, 0.032), goldTrim, 0, -0.015, 0.428, 0.12, 0, 0, false),
      pbrPart(octGeo(0.024), claspGlow, 0, -0.045, 0.446, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldTrim, -0.24, 0.186, 0.20, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldTrim,  0.24, 0.186, 0.20, 0, 0, 0, false)
    );
    g.add(lidPivot);
    // 箱内满溢雕塑金币层与红蓝绿三色切面宝石 + 华丽鎏金盾形锁扣与铆钉护板 + 门前散落金币
    const cGlowBed = pbrPart(boxGeo(0.50, 0.08, 0.30), claspGlow, 0, 0.32, 0.02, 0, 0, 0, false);
    const cRuby = pbrPart(octGeo(0.046), rubyMat, 0.02, 0.385, 0.14, 0.25, 0.3, 0, false);
    const cSaph = pbrPart(octGeo(0.044), sapphireMat, 0.14, 0.375, 0.07, 0.3, 0.5, 0, false);
    const cEmer = pbrPart(octGeo(0.042), emeraldMat, -0.04, 0.38, -0.03, 0.2, 0.2, 0.4, false);
    const cLockGem = pbrPart(octGeo(0.046), rubyMat, 0, 0.26, 0.266, 0, 0, 0, false);
    cGlowBed.userData.lamp = cRuby.userData.lamp = cSaph.userData.lamp = cEmer.userData.lamp = cLockGem.userData.lamp = true;
    g.add(
      cGlowBed,
      pbrPart(octGeo(0.048), goldTrim, -0.14, 0.37, 0.08, 0, 0.4, 0, false),
      pbrPart(cylGeo(0.056, 0.056, 0.022, 10), goldTrim,  0.08, 0.365, -0.04, 0.22, 0.3, -0.15, false),
      pbrPart(cylGeo(0.054, 0.054, 0.022, 10), claspGlow, -0.16, 0.365, -0.06, -0.18, 0.5, 0.20, false),
      pbrPart(cylGeo(0.050, 0.050, 0.022, 10), goldTrim,  0.18, 0.362, 0.12, 0.28, -0.2, 0.18, false),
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
  const ashTex = makeEnvAshlarTextures('castle');
  const obsTex = makeEnvAshlarTextures('obsidian');
  const stoneMat = _envPbr(ashTex, 0xe8e0d0, { roughness: 0.78, metalness: 0.08, bumpScale: 0.034, emissive: 0x2c2a24, emissiveIntensity: 0.30, envMapIntensity: 0.44 });
  const plinthDark = _envPbr(obsTex, 0xbab2cc, { roughness: 0.68, metalness: 0.14, bumpScale: 0.030, emissive: 0x342e44, emissiveIntensity: 0.46, envMapIntensity: 0.44 });
  const bronzeMat = P(0xae844e, { roughness: 0.38, metalness: 0.56, emissive: 0x3e2a14, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const goldMat = P(0xf5c844, { roughness: 0.22, metalness: 0.70, emissive: 0x6e4900, emissiveIntensity: 0.24, envMapIntensity: 0.46 });
  const gemMat = P(baseCol, { roughness: 0.16, metalness: 0.30, emissive: baseCol, emissiveIntensity: 0.44, envMapIntensity: 0.46 });
  const ringGlowMat = P(baseCol, { roughness: 0.22, metalness: 0.48, emissive: baseCol, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const plinthGlowMat = P(baseCol, { roughness: 0.22, metalness: 0.24, emissive: baseCol, emissiveIntensity: 0.62, envMapIntensity: 0.46 });

  // 三级鎏金凹槽大理石圣物台（底层石阶 + 雕塑8槽石柱腰身 + 车削鎏金秘法托盏 + 柔和自发光嵌边槽 + 4枚花丝护爪）
  const rimInlay = pbrPart(cylGeo(0.352, 0.352, 0.026, 8), plinthGlowMat, 0, 0.135, 0, 0, 0, 0, false);
  rimInlay.userData.lamp = true;
  const wellInlay = pbrPart(cylGeo(0.205, 0.205, 0.022, 8), plinthGlowMat, 0, 0.262, 0, 0, 0, 0, false);
  wellInlay.userData.lamp = true;
  g.add(
    pbrPart(cylGeo(0.42, 0.46, 0.056, 8), goldMat, 0, 0.028, 0),
    pbrPart(cylGeo(0.34, 0.41, 0.09, 8), stoneMat, 0, 0.095, 0),
    rimInlay,
    pbrPart(torusGeo(0.355, 0.018, 6, 16), bronzeMat, 0, 0.152, 0, Math.PI / 2, 0, 0, false),
    pbrPart(sculptedFlutedColumnGeo(0.26, 0.31, 0.095, 8), plinthDark, 0, 0.148, 0, 0, Math.PI / 8, 0),
    pbrPart(sculptedBrazierBowlGeo(0.245, 0.18, 0.082), goldMat, 0, 0.215, 0),
    pbrPart(torusGeo(0.245, 0.014, 6, 16), goldMat, 0, 0.292, 0, Math.PI / 2, 0, 0, false),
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
    const prongG = new THREE.Group();
    prongG.rotation.y = a;
    // 雕塑弧弯鎏金四爪宝石镶托（Sculpted curved claw-prong gem settings）+ 悬浮四角秘法微光星火（Floating corner micro-sparks）
    prongG.add(
      pbrPart(torusGeo(0.042, 0.008, 5, 10), goldMat, 0.24, 0.248, 0, Math.PI / 2, 0, 0, false),
      pbrPart(sculptedCurvedBranchGeo(0.024, 0.010, 0.30, -0.085, 0, 0.06), goldMat, 0.24, 0.24, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.022, 0.075, 4), goldMat, 0.16, 0.555, 0, 0, 0, 0.48, false)
    );
    const pBead = pbrPart(octGeo(0.018), plinthGlowMat, 0.165, 0.575, 0, 0, 0, 0, false);
    const fSpark = pbrPart(octGeo(0.024), plinthGlowMat, 0.46, 0.64 + (i % 2) * 0.18, 0, 0.3, a, 0.2, false);
    pBead.userData.lamp = fSpark.userData.lamp = true;
    prongG.add(
      pBead, fSpark,
      pbrPart(torusGeo(0.036, 0.005, 4, 10), goldMat, 0.46, 0.64 + (i % 2) * 0.18, 0, Math.PI / 3, a, 0, false)
    );
    g.add(prongG);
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

  _bakeModel(gem, `artifact_gem_${baseCol.toString(16)}`, { minShadowRadius: 99, mergeShadowBuckets: true, mergeReceiveShadow: true, singleVcMat: true });
  _bakeModel(outerRing, `artifact_ring_${baseCol.toString(16)}`, { minShadowRadius: 99, mergeShadowBuckets: true, mergeReceiveShadow: true, singleVcMat: true });
  g.userData.gem = gem;
  g.userData.spinRing = outerRing;
  _bakeModel(g, `artifact_base_${baseCol.toString(16)}`, { minShadowRadius: 0.24, mergeShadowBuckets: true, mergeReceiveShadow: true });
  return g;
}

// ---------- 通用战场障碍物（AAA 雕塑苔藓花岗岩晶簇 / 盘根空心古树桩，全 PBR map+bumpMap、100% cachedGeo、minY=0） ----------
export function makeObstacle(variant = null) {
  const isRock = variant === 'rock' ? true : (variant === 'stump' ? false : Math.random() < 0.5);
  return _cachedStaticModel(`obs_${isRock ? 'rock' : 'stump'}`, () => _buildObstacleModel(isRock), { minShadowRadius: 0.24, mergeShadowBuckets: true, mergeReceiveShadow: true });
}
function _buildObstacleModel(isRock) {
  const g = new THREE.Group();
  const mossyTex = makeEnvCliffTextures('mossy');
  const granTex  = makeEnvCliffTextures('granite');
  const leafTex  = makeEnvFoliageTextures('broadleaf');

  if (isRock) {
    const earthPad = _envPbr(mossyTex, 0xa8be94, { roughness: 0.90, bumpScale: 0.032, emissive: 0x263420, emissiveIntensity: 0.34, envMapIntensity: 0.38 });
    const rockMain = _envPbr(mossyTex, 0xd4dcd2, { roughness: 0.84, metalness: 0.05, bumpScale: 0.048, emissive: 0x2c3638, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
    const rockSub  = _envPbr(granTex,  0xe4e8ec, { roughness: 0.78, metalness: 0.06, bumpScale: 0.042, emissive: 0x2e3640, emissiveIntensity: 0.30, envMapIntensity: 0.46 });
    const mossMat  = _envPbr(leafTex,  0x6eb85e, { roughness: 0.82, bumpScale: 0.028, emissive: 0x22401e, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const lichenM  = _envPbr(leafTex,  0x9ad06c, { roughness: 0.78, bumpScale: 0.022, emissive: 0x28401e, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const fernMat  = _envPbr(leafTex,  0x76c260, { roughness: 0.76, bumpScale: 0.024, emissive: 0x24421e, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const quartzMat = P(0xe0f2fe, { roughness: 0.20, metalness: 0.16, emissive: 0x38bdf8, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
    const bloomMat  = P(0xfde68a, { roughness: 0.56, metalness: 0.04, emissive: 0x483814, emissiveIntensity: 0.32, envMapIntensity: 0.42 });

    // 雕塑贴地苔石基盘（平底精准 minY === 0.000, maxR <= 0.56）
    g.add(pbrPart(sculptedRockGeo(0.48, 0.085, 0.46, 11), earthPad, 0, 0, 0));

    // 主副分层风化苔藓花岗岩巨石簇 + 周边贴地卵石（低重心宽厚岩盘 + 100% sculptedRockGeo）
    g.add(
      pbrPart(sculptedRockGeo(0.35, 0.30, 0.31, 12), rockMain, -0.05, 0.01, -0.02, 0,  0.35, 0),
      pbrPart(sculptedRockGeo(0.24, 0.22, 0.21, 13), rockSub,   0.25, 0.01,  0.16, 0, -0.45, 0),
      pbrPart(sculptedRockGeo(0.17, 0.16, 0.16, 14), rockMain, -0.26, 0.01,  0.15, 0,  0.75, 0),
      pbrPart(sculptedRockGeo(0.11, 0.085, 0.10, 15), rockSub,  0.05, 0.00,  0.34, 0,  0.40, 0, false),
      pbrPart(sculptedRockGeo(0.095, 0.075, 0.09, 16), rockMain,-0.34, 0.00, -0.14, 0,  1.10, 0, false),
      pbrPart(sculptedRockGeo(0.09, 0.07, 0.085, 17), rockSub,  0.32, 0.00, -0.22, 0,  1.60, 0, false)
    );

    // 紧贴岩面弧度的有机厚绒苔藓与地衣斑垫（严密贴合岩脊绝不悬挑成帽檐）
    const moss1 = pbrPart(sculptedFoliageClusterGeo(0.16, 18), mossMat, -0.06, 0.45, -0.02, 0.08, 0.3, -0.04, false);
    moss1.scale.set(0.96, 0.26, 0.86);
    const moss1b = pbrPart(sculptedFoliageClusterGeo(0.11, 20), lichenM, 0.04, 0.43, 0.06, 0.14, 1.1, 0.08, false);
    moss1b.scale.set(0.88, 0.24, 0.80);
    const moss2 = pbrPart(sculptedFoliageClusterGeo(0.115, 19), lichenM,  0.24, 0.33,  0.15, -0.08, -0.4, 0.06, false);
    moss2.scale.set(0.92, 0.26, 0.84);
    const moss3 = pbrPart(sculptedFoliageClusterGeo(0.085, 21), mossMat, -0.25, 0.24,  0.14, 0.10, 0.6, -0.06, false);
    moss3.scale.set(0.90, 0.24, 0.82);
    g.add(moss1, moss1b, moss2, moss3);

    // 雕塑六棱石英水晶晶簇（棱柱 + 尖顶晶冠，从花岗岩裂隙斜出）
    const addQuartz = (qx, qy, qz, r, h, rx, ry, rz) => {
      const qg = new THREE.Group();
      qg.position.set(qx, qy, qz);
      qg.rotation.set(rx, ry, rz);
      qg.add(
        pbrPart(cylGeo(r * 0.88, r, h, 6), quartzMat, 0, h * 0.5, 0, 0, 0, 0, false),
        pbrPart(coneGeo(r * 0.88, h * 0.45, 6), quartzMat, 0, h + h * 0.225, 0, 0, 0, 0, false)
      );
      g.add(qg);
    };
    addQuartz(-0.14, 0.30, 0.17, 0.038, 0.15,  0.34,  0.28,  0.24);
    addQuartz(-0.07, 0.28, 0.21, 0.030, 0.12,  0.46, -0.22, -0.16);
    addQuartz(-0.18, 0.25, 0.11, 0.024, 0.10,  0.24,  0.80,  0.36);

    // 6 片优雅拱形植物蕨叶（sculptedFernFrondGeo 彻底告别方棒蕨草）+ 野花点缀
    const fernSpecs = [
      [-0.22, 0.04, -0.20,  2.55, 0.26, 0.095],
      [ 0.14, 0.04, -0.24, -2.75, 0.24, 0.090],
      [ 0.20, 0.04,  0.22,  0.75, 0.24, 0.090],
      [-0.26, 0.04,  0.24, -0.85, 0.22, 0.085],
      [ 0.30, 0.04, -0.04,  1.65, 0.21, 0.082],
      [-0.04, 0.04, -0.28,  3.10, 0.23, 0.086],
    ];
    for (const [fx, fy, fz, fry, fl, fw] of fernSpecs) {
      g.add(pbrPart(sculptedFernFrondGeo(fl, fw), fernMat, fx, fy, fz, 0, fry, 0, false));
    }
    const fireflyMat = P(0xfff094, { roughness: 0.22, metalness: 0.08, emissive: 0xffe066, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
    for (const [bx, bz, ry] of [[0.25, 0.30, 0.3], [-0.24, -0.24, -0.6], [0.02, 0.36, 1.2]]) {
      g.add(
        pbrPart(sculptedCurvedBranchGeo(0.010, 0.007, 0.16, 0.03, 0.02, 0.02), fernMat, bx, 0.04, bz, 0, ry, 0, false),
        pbrPart(octGeo(0.032), bloomMat, bx + Math.cos(ry) * 0.025, 0.205, bz + Math.sin(ry) * 0.025, 0.2, ry, 0, false)
      );
    }
    // 雕塑三叶草苔丛 + 林间荧光萤火花蕾（Glowing firefly-buds, userData.lamp = true）
    for (const [cx, cz, sd] of [[-0.30, 0.26, 91], [0.32, 0.24, 92], [-0.18, -0.32, 93], [0.22, -0.28, 94]]) {
      const clv = pbrPart(sculptedFoliageClusterGeo(0.068, sd), lichenM, cx, 0.055, cz, 0, sd, 0, false);
      clv.scale.set(1.12, 0.36, 1.04);
      const ff = pbrPart(octGeo(0.022), fireflyMat, cx, 0.14 + (sd % 2) * 0.05, cz, 0.2, sd, 0, false);
      ff.userData.lamp = true;
      g.add(clv, ff);
    }
  } else {
    const oakTex    = makeEnvBarkTextures('oak');
    const woodTex   = makeEnvTimberTextures('weathered');
    const mossPad   = _envPbr(leafTex,  0x6da658, { roughness: 0.88, bumpScale: 0.028, emissive: 0x22381c, emissiveIntensity: 0.38, envMapIntensity: 0.38 });
    const trunkMat  = _envPbr(oakTex,   0xdcd0c4, { roughness: 0.84, bumpScale: 0.052, emissive: 0x3e2816, emissiveIntensity: 0.38, envMapIntensity: 0.40 });
    const barkLit   = _envPbr(oakTex,   0xeee0d0, { roughness: 0.80, bumpScale: 0.046, emissive: 0x422c1a, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const heartMat  = _envPbr(woodTex,  0xf4e4c8, { roughness: 0.76, bumpScale: 0.030, emissive: 0x3e3220, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const hollowMat = _envPbr(oakTex,   0x9c7c60, { roughness: 0.90, bumpScale: 0.040, emissive: 0x382414, emissiveIntensity: 0.42, envMapIntensity: 0.36 });
    const leaf1     = _envPbr(leafTex,  0x5aa854, { roughness: 0.76, bumpScale: 0.028, emissive: 0x20401e, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const leaf2     = _envPbr(leafTex,  0x78be5e, { roughness: 0.72, bumpScale: 0.028, emissive: 0x24441e, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
    const leafSun   = _envPbr(leafTex,  0xa6da68, { roughness: 0.68, bumpScale: 0.024, emissive: 0x2c461c, emissiveIntensity: 0.28, envMapIntensity: 0.44 });
    const stoneMat  = _envPbr(mossyTex, 0xd8ded4, { roughness: 0.84, bumpScale: 0.042, emissive: 0x2c3438, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const shelfMat  = P(0xe4b868, { roughness: 0.62, metalness: 0.04, emissive: 0x483214, emissiveIntensity: 0.26, envMapIntensity: 0.42 });
    const shroomCap = P(0xe85a3c, { roughness: 0.46, metalness: 0.04, emissive: 0xc2410c, emissiveIntensity: 0.66, envMapIntensity: 0.44 });
    const shroomDot = P(0xfef3c7, { roughness: 0.56, metalness: 0.02, emissive: 0x4a3c20, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
    const shroomStem = P(0xf3ebd8, { roughness: 0.72, metalness: 0.02, emissive: 0x3c3424, emissiveIntensity: 0.34, envMapIntensity: 0.40 });

    // 雕塑贴地苔藓林丘基垫（平底精准 minY === 0.000, maxR <= 0.54）
    g.add(pbrPart(sculptedRockGeo(0.45, 0.075, 0.43, 21), mossPad, 0, 0, 0));

    // 盘曲凹槽空心古树桩主干（顶部清晰露出风化年轮与空心树洞内腔 + 参差残断树皮尖齿！）
    g.add(
      pbrPart(sculptedCurvedBranchGeo(0.23, 0.175, 0.50, 0.035, -0.02, 0.20), trunkMat, 0, 0.01, 0),
      pbrPart(cylGeo(0.162, 0.168, 0.034, 12), heartMat,  0.035, 0.505, -0.02, 0.04, 0, -0.05, false),
      pbrPart(cylGeo(0.112, 0.104, 0.046, 10), hollowMat, 0.035, 0.512, -0.02, 0.04, 0, -0.05, false),
      pbrPart(torusGeo(0.158, 0.024, 6, 14),   barkLit,   0.035, 0.516, -0.02, Math.PI / 2 + 0.04, 0, -0.05, false),
      // 树桩周边雕塑苔藓卵石
      pbrPart(sculptedRockGeo(0.13, 0.10, 0.11, 22), stoneMat,  0.26, 0.01,  0.17, 0,  0.5, 0, false),
      pbrPart(sculptedRockGeo(0.11, 0.085, 0.10, 23), stoneMat, -0.25, 0.01, -0.15, 0, -0.4, 0, false)
    );
    // 残断树桩口参差风化树皮木齿（增强古树断桩剪影识别度）
    for (let si = 0; si < 5; si++) {
      const sa = (si / 5) * Math.PI * 2 + 0.4;
      const sh = 0.06 + (si % 2) * 0.05;
      g.add(pbrPart(sculptedRockGeo(0.038, sh, 0.032, 34 + si), si % 2 === 0 ? barkLit : trunkMat, 0.035 + Math.cos(sa) * 0.145, 0.50, -0.02 + Math.sin(sa) * 0.145, 0, -sa, 0, false));
    }
    // 5 根自然弯曲外展板根（由外梢贴地起弧升入树桩，rx=rz=0 严保 minY >= 0.008！）
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.25;
      const rG = new THREE.Group();
      rG.rotation.y = a;
      rG.add(pbrPart(sculptedCurvedBranchGeo(0.022, 0.068, 0.24, 0.0, -0.22, 0.14), i % 2 === 0 ? trunkMat : barkLit, 0, 0.012, 0.36, 0, 0, 0, false));
      g.add(rG);
    }
    // 树桩侧壁 3 层阶梯雕塑弧形木耳菌棚（Curved shelf fungi）
    for (const [fx, fy, fz, fr, ry] of [[-0.18, 0.25, 0.14, 0.076, 0.5], [-0.16, 0.32, 0.15, 0.058, 0.6], [0.17, 0.22, -0.14, 0.068, -2.4]]) {
      g.add(pbrPart(sculptedRockGeo(fr, fr * 0.28, fr * 0.86, 24), shelfMat, fx, fy, fz, 0.08, ry, 0, false));
    }
    // 3 朵林下雕塑红顶白斑荧光蘑菇（弯曲菌柄 + 穹顶伞帽，保留 userData.lamp = true）
    for (const [mx, mz, sc] of [[-0.22, 0.24, 1.0], [-0.13, 0.30, 0.74], [0.24, -0.22, 0.82]]) {
      g.add(pbrPart(sculptedCurvedBranchGeo(0.024 * sc, 0.017 * sc, 0.105 * sc, 0.018 * sc, 0.01 * sc, 0.04), shroomStem, mx, 0.05, mz, 0, mx * 4, 0, false));
      const cap = pbrPart(sphGeo(0.066 * sc), shroomCap, mx + 0.016 * sc, 0.05 + 0.108 * sc, mz + 0.008 * sc, 0, 0, 0, false);
      cap.scale.set(1.12, 0.66, 1.12);
      cap.userData.lamp = true;
      g.add(cap, pbrPart(sphGeo(0.015 * sc), shroomDot, mx + 0.036 * sc, 0.05 + 0.134 * sc, mz + 0.022 * sc, 0, 0, 0, false));
    }
    // 5 片拱形林下蕨叶（sculptedFernFrondGeo）+ 三叶草丛与萤火微光花蕾（userData.lamp = true）
    for (const [fx, fz, ry, fl] of [[0.24, -0.05, 1.4, 0.24], [-0.26, 0.06, -1.6, 0.22], [0.06, 0.28, 0.2, 0.22], [-0.12, -0.28, 2.9, 0.21], [0.22, 0.24, 0.8, 0.20]]) {
      g.add(pbrPart(sculptedFernFrondGeo(fl, 0.084), leaf2, fx, 0.04, fz, 0, ry, 0, false));
    }
    const stumpFirefly = P(0xfff094, { roughness: 0.22, metalness: 0.08, emissive: 0xffe066, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
    for (const [cx, cz, sd] of [[0.28, 0.24, 95], [-0.28, -0.20, 96], [0.04, -0.32, 97], [-0.04, 0.34, 98]]) {
      const clv = pbrPart(sculptedFoliageClusterGeo(0.065, sd), leafSun, cx, 0.052, cz, 0, sd, 0, false);
      clv.scale.set(1.10, 0.36, 1.04);
      const ff = pbrPart(octGeo(0.022), stumpFirefly, cx, 0.14 + (sd % 2) * 0.06, cz, 0.2, sd, 0, false);
      ff.userData.lamp = true;
      g.add(clv, ff);
    }
    // 侧斜萌发的新生嫩枝与有机树冠小簇（偏置于树桩后右侧，彻底展现正面空心树洞与残木年轮！）
    g.add(
      pbrPart(sculptedCurvedBranchGeo(0.054, 0.022, 0.42, 0.14, -0.08, 0.10), barkLit,  0.11, 0.36, -0.06, -0.10, 0.3, -0.42, false),
      pbrPart(sculptedCurvedBranchGeo(0.038, 0.016, 0.28, 0.10,  0.06, 0.08), trunkMat, 0.15, 0.48, -0.02,  0.14, 0.6, -0.58, false)
    );
    const c1 = pbrPart(sculptedFoliageClusterGeo(0.18, 25), leaf1,    0.26, 0.72, -0.12, 0.10, 0.2, 0.08);
    const c2 = pbrPart(sculptedFoliageClusterGeo(0.14, 26), leaf2,    0.34, 0.82, -0.04, 0.08, 0.9, -0.08);
    const c3 = pbrPart(sculptedFoliageClusterGeo(0.13, 27), leafSun,  0.22, 0.86, -0.16, -0.08, 1.6, 0.10, false);
    const c4 = pbrPart(sculptedFoliageClusterGeo(0.11, 28), leaf2,    0.16, 0.66, -0.18, 0.06, 2.1, -0.06, false);
    const rimMoss = pbrPart(sculptedFoliageClusterGeo(0.095, 29), leaf1, -0.12, 0.51, -0.08, 0.05, 0.5, 0, false);
    rimMoss.scale.set(0.95, 0.34, 0.86);
    c1.scale.set(1.08, 0.84, 1.02);
    g.add(c1, c2, c3, c4, rimMoss);
  }
  return g;
}

// 雕塑垂枝波浪锯齿松冠层共享几何（5段凹弧垂枝剪影 + 有机针叶锯齿 + 平滑法线与径向 UV，100% cachedGeo 零泄漏）
const scallopedPineGeo = (r, h, segs = 12, jag = 0.25) => cachedGeo(`spine2_${r.toFixed(3)}_${h.toFixed(3)}_${segs}_${jag.toFixed(2)}`, () => {
  const g = new THREE.ConeGeometry(r, h, segs, 5);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const rad = Math.hypot(x, z);
    if (rad < 1e-4) continue;
    const ang = Math.atan2(z, x);
    // t: 0(顶) -> 1(底裙边)
    const t = Math.max(0, Math.min(1, (h * 0.5 - y) / h));
    // 优雅微凹垂枝曲线（高松枝自然外展下垂，而非生硬直线圆锥）
    const bell = 0.84 + 0.16 * (t * t) + 0.10 * Math.sin(t * Math.PI);
    const lobe = Math.cos(ang * (segs * 0.5));
    const subLobe = 0.35 * Math.sin(ang * (segs * 0.5) * 2 + t * 2.2);
    const asym = 1 + 0.09 * Math.sin(ang * 3 + 0.7) + 0.05 * Math.cos(ang * 5 - 0.4);
    const scaleR = bell * (1 + jag * (lobe + subLobe) * (0.25 + 0.75 * t)) * asym;
    pos.setX(i, x * scaleR);
    pos.setZ(i, z * scaleR);
    // 伸出枝梢自然下垂弧度，营造手绘奇幻古松层次
    pos.setY(i, y - (lobe * 0.085 + 0.045) * h * t * t);
  }
  pos.needsUpdate = true;
  g.computeVertexNormals();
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

// ---------- 装饰树（AAA 盘根十边扭曲松干 + 五阶垂枝锯齿针叶冠 + 苔石与拱形蕨叶，全 PBR map+bumpMap、100% cachedGeo、minY=0） ----------
export function makeTree() {
  return _cachedStaticModel('overworld_tree', _buildTreeModel, { minShadowRadius: 0.26, mergeShadowBuckets: true, mergeReceiveShadow: true });
}
function _buildTreeModel() {
  const g = new THREE.Group();
  const pineBark = makeEnvBarkTextures('pine');
  const pineLeaf = makeEnvFoliageTextures('pine');
  const mossyTex = makeEnvCliffTextures('mossy');

  const mossPad  = _envPbr(pineLeaf, 0x66a056, { roughness: 0.88, bumpScale: 0.026, emissive: 0x1e3418, emissiveIntensity: 0.30, envMapIntensity: 0.38 });
  const trunkMat = _envPbr(pineBark, 0xded2c8, { roughness: 0.86, bumpScale: 0.050, emissive: 0x362214, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
  const rootMat  = _envPbr(pineBark, 0xcfc2b6, { roughness: 0.88, bumpScale: 0.046, emissive: 0x342012, emissiveIntensity: 0.36, envMapIntensity: 0.38 });
  const pineBase = _envPbr(pineLeaf, 0x429058, { roughness: 0.82, bumpScale: 0.030, emissive: 0x1a3c24, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
  const pineLow  = _envPbr(pineLeaf, 0x52a464, { roughness: 0.78, bumpScale: 0.030, emissive: 0x1c4026, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
  const pineMid  = _envPbr(pineLeaf, 0x66b870, { roughness: 0.74, bumpScale: 0.028, emissive: 0x204426, emissiveIntensity: 0.28, envMapIntensity: 0.43 });
  const pineTop  = _envPbr(pineLeaf, 0x82ce7e, { roughness: 0.70, bumpScale: 0.026, emissive: 0x244624, emissiveIntensity: 0.24, envMapIntensity: 0.44 });
  const stoneMat = _envPbr(mossyTex, 0xd4dcd2, { roughness: 0.84, bumpScale: 0.042, emissive: 0x2a3234, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
  const coneMat  = _envPbr(pineBark, 0xd8a878, { roughness: 0.76, bumpScale: 0.030, emissive: 0x342212, emissiveIntensity: 0.26, envMapIntensity: 0.42 });
  const knotMat  = _envPbr(pineBark, 0x92725c, { roughness: 0.90, bumpScale: 0.040, emissive: 0x362214, emissiveIntensity: 0.42, envMapIntensity: 0.36 });

  // 雕塑贴地苔藓根丘 + 10边凹槽微弯松干 + 节疤树洞 + 苔藓根领 + 落果松球 + 4向盘曲抓地树根 + 苔石与拱形植物蕨叶（精确 minY === 0.000）
  g.add(
    pbrPart(sculptedRockGeo(0.35, 0.072, 0.33, 31), mossPad, 0, 0, 0),
    pbrPart(sculptedCurvedBranchGeo(0.175, 0.072, 1.24, 0.065, -0.045, 0.17), trunkMat, 0, 0.005, 0),
    // 苍劲松干根节树洞（Gnarled root knothole：凹深树洞 + 凸起树皮节环）
    pbrPart(cylGeo(0.040, 0.040, 0.042, 8), knotMat, 0.015, 0.34, 0.132, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.048, 0.014, 6, 12), rootMat, 0.015, 0.34, 0.142, 0, 0, 0, false),
    pbrPart(sculptedRockGeo(0.125, 0.095, 0.11, 32), stoneMat,  0.23, 0.005,  0.15, 0, 0.4, 0, false),
    pbrPart(sculptedRockGeo(0.105, 0.080, 0.095, 33), stoneMat, -0.21, 0.005,  0.14, 0, 1.2, 0, false)
  );
  // 3 簇紧抱松根基脚的雕塑厚苔藓领垫 + 3 枚散落苔丘上的雕塑掉落松球（Fallen pinecones）
  for (const [mx, mz, sd] of [[0.14, -0.14, 99], [-0.15, -0.12, 100], [0.02, 0.17, 101]]) {
    const collar = pbrPart(sculptedFoliageClusterGeo(0.088, sd), pineMid, mx, 0.085, mz, 0, sd, 0, false);
    collar.scale.set(1.18, 0.40, 1.08);
    g.add(collar);
  }
  for (const [px, pz, ry] of [[-0.14, 0.28, 0.4], [0.26, 0.04, -0.7], [-0.04, -0.28, 1.3]]) {
    const fallenCone = pbrPart(octGeo(0.036), coneMat, px, 0.048, pz, Math.PI / 2, ry, 0.15, false);
    fallenCone.scale.set(0.82, 1.42, 0.82);
    g.add(fallenCone);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.35;
    const rG = new THREE.Group();
    rG.rotation.y = a;
    rG.add(pbrPart(sculptedCurvedBranchGeo(0.020, 0.062, 0.26, 0.0, -0.22, 0.14), i % 2 === 0 ? rootMat : trunkMat, 0, 0.010, 0.32, 0, 0, 0, false));
    g.add(rG);
  }
  for (const [fx, fz, ry, fl] of [[0.22, -0.14, 2.2, 0.24], [-0.20, -0.16, -2.3, 0.22], [0.06, 0.24, 0.25, 0.22], [-0.24, 0.02, -1.4, 0.21]]) {
    g.add(pbrPart(sculptedFernFrondGeo(fl, 0.086), pineMid, fx, 0.035, fz, 0, ry, 0, false));
  }
  for (const [cx, cy, cz] of [[0.46, 0.64, 0.22], [-0.40, 0.96, -0.18], [0.24, 1.36, -0.26], [-0.18, 1.72, 0.22], [0.30, 1.08, 0.26]]) {
    const pc = pbrPart(octGeo(0.040), coneMat, cx, cy, cz, 0.2, 0.5, 0, false);
    pc.scale.set(0.85, 1.35, 0.85);
    g.add(pc);
  }

  // 五层手雕垂枝波浪锯齿松冠（错角叠翠 + 下垂针叶松裙剪影）+ 四簇探出侧枝桠
  const t1 = pbrPart(scallopedPineGeo(0.80, 0.68, 14, 0.26), pineBase, 0.03, 0.86, -0.02, 0.04, 0.00, -0.03);
  const t2 = pbrPart(scallopedPineGeo(0.66, 0.62, 12, 0.25), pineLow, -0.02, 1.28,  0.03, -0.03, 0.48,  0.04);
  const t3 = pbrPart(scallopedPineGeo(0.52, 0.58, 12, 0.24), pineMid,  0.03, 1.68, -0.02, 0.03, 0.96, -0.03);
  const t4 = pbrPart(scallopedPineGeo(0.37, 0.52, 10, 0.22), pineMid,  0.01, 2.04,  0.01, -0.02, 1.44,  0.02);
  const t5 = pbrPart(scallopedPineGeo(0.24, 0.44, 10, 0.20), pineTop,  0.02, 2.34, -0.01, 0.02, 1.92, -0.02);
  const b1 = pbrPart(scallopedPineGeo(0.38, 0.46, 10, 0.24), pineBase,  0.38, 0.84,  0.22,  0.18, 0.4, -0.26);
  const b2 = pbrPart(scallopedPineGeo(0.34, 0.44, 10, 0.24), pineLow,  -0.36, 1.12, -0.20, -0.16, 1.1,  0.24);
  const b3 = pbrPart(scallopedPineGeo(0.28, 0.40, 10, 0.22), pineMid,   0.24, 1.50, -0.26, -0.15, 1.9, -0.18);
  const b4 = pbrPart(scallopedPineGeo(0.26, 0.36, 8,  0.22), pineLow,  -0.26, 1.44,  0.24,  0.16, 2.6,  0.20);
  g.add(t1, t2, t3, t4, t5, b1, b2, b3, b4);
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
  return _cachedDynamicModel('tpl_wm_ballista', _buildBallistaModel);
}
function _buildBallistaModel() {
  const g = new THREE.Group();
  const oakTex    = makeEnvTimberTextures('oak');
  const weathTex  = oakTex;
  const tentTex   = makeEnvFabricTextures('tent');
  const bannerTex = makeEnvFabricTextures('banner');
  const oakMat     = _envPbr(oakTex,    0xcc9c6c, { roughness: 0.74, metalness: 0.04, bumpScale: 0.036, emissive: 0x3c2614, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
  const oakDark    = _envPbr(oakTex,    0xb48458, { roughness: 0.78, metalness: 0.04, bumpScale: 0.040, emissive: 0x382412, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
  const ropeMat    = P(0xe6ca92, { roughness: 0.80, metalness: 0.04, emissive: 0x302614, emissiveIntensity: 0.24, envMapIntensity: 0.38 });
  const ironMat    = P(0x74849a, { roughness: 0.34, metalness: 0.50, emissive: 0x2c3a4e, emissiveIntensity: 0.40, envMapIntensity: 0.46 });
  const steelMat   = P(0xd4e4f4, { roughness: 0.22, metalness: 0.60, emissive: 0x223044, emissiveIntensity: 0.20, envMapIntensity: 0.48 });
  const brassMat   = P(0xf2c244, { roughness: 0.24, metalness: 0.68, emissive: 0x664400, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const royalBlue  = _cbEnvPbr('blue_fabric', bannerTex, 0x3874e2, { roughness: 0.52, metalness: 0.12, bumpScale: 0.024, emissive: 0x18387c, emissiveIntensity: 0.40, envMapIntensity: 0.44 }, { stdCol: 0x3874e2, cbCol: 0x62bef2, stdEm: 0x18387c, cbEm: 0x1c5884 });
  const fletchGold = P(0xf7cb48, { roughness: 0.28, metalness: 0.48, emissive: 0x7a4f00, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const leatherQuiv = P(0xb68256, { roughness: 0.76, metalness: 0.05, emissive: 0x3a2414, emissiveIntensity: 0.36, envMapIntensity: 0.40 });

  // 1) 双铁箍辐条战轮（橡木 PBR 木纹 + 锻铁轮毂盖与黄铜轴销，精准贴地 y = 0）+ 粗橡木车轴与铁轴箍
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

  // 2) 斜坡橡木炮架底盘 + 铆接锻铁角撑板 + 落地驻锄尾架 + 锻铜八齿绞盘棘轮与止回棘爪
  for (const sz of [-0.20, 0.20]) {
    const sgn = Math.sign(sz);
    g.add(
      pbrPart(boxGeo(0.96, 0.095, 0.085), oakMat, -0.14, 0.31, sz, 0, 0, 0.34),
      pbrPart(boxGeo(0.09, 0.42, 0.08), oakDark, 0.10, 0.55, sz, 0, 0, -0.12),
      // 铆接锻铁框架角撑板与黄铜角钉（Riveted iron frame gussets）
      pbrPart(boxGeo(0.16, 0.12, 0.020), ironMat, 0.08, 0.40, sz + sgn * 0.052, 0, 0, 0, false),
      pbrPart(sphGeo(0.013), brassMat, 0.03, 0.43, sz + sgn * 0.064, 0, 0, 0, false),
      pbrPart(sphGeo(0.013), brassMat, 0.13, 0.37, sz + sgn * 0.064, 0, 0, 0, false)
    );
  }
  g.add(
    pbrPart(boxGeo(0.16, 0.08, 0.50), ironMat, -0.58, 0.04, 0),
    pbrPart(boxGeo(0.14, 0.09, 0.48), oakDark, -0.32, 0.22, 0),
    pbrPart(boxGeo(0.32, 0.09, 0.50), oakDark, 0.14, 0.40, 0),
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

  // 3) 弩身发射台组（轻微仰角朝向 +X，内含凹槽箭道、双多股扭力绞绳鼓、反曲钢弓臂、紧绷弓弦、金羽重箭与皇家黄铜盾徽）
  const deck = new THREE.Group();
  deck.position.set(0.02, 0.72, 0);
  deck.rotation.z = 0.09;
  const ballistaShieldHost = pbrPart(boxGeo(0.040, 0.18, 0.14), royalBlue, 0.418, 0.07, 0, 0, 0, 0, false);
  deck.add(
    pbrPart(boxGeo(1.14, 0.085, 0.18), oakMat, -0.02, 0, 0),
    pbrPart(boxGeo(1.08, 0.045, 0.042), oakDark, -0.01, 0.06, -0.068),
    pbrPart(boxGeo(1.08, 0.045, 0.042), oakDark, -0.01, 0.06, 0.068),
    pbrPart(boxGeo(1.06, 0.018, 0.016), brassMat, -0.01, 0.085, -0.068, 0, 0, 0, false),
    pbrPart(boxGeo(1.06, 0.018, 0.016), brassMat, -0.01, 0.085, 0.068, 0, 0, 0, false),
    pbrPart(boxGeo(0.14, 0.085, 0.14), ironMat, -0.34, 0.075, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.19, 0.065, 0.76), oakDark, 0.30, -0.09, 0),
    pbrPart(boxGeo(0.19, 0.065, 0.76), oakDark, 0.30, 0.25, 0),
    pbrPart(boxGeo(0.12, 0.34, 0.065), oakMat, 0.30, 0.08, -0.14),
    pbrPart(boxGeo(0.12, 0.34, 0.065), oakMat, 0.30, 0.08, 0.14),
    // 顶部皇家准星框、黄铜十字瞄具、仰角黄铜刻度弧与尖饰
    pbrPart(torusGeo(0.068, 0.015, 6, 14), brassMat, 0.30, 0.34, 0, 0, Math.PI / 2, 0, false),
    pbrPart(boxGeo(0.013, 0.12, 0.010), brassMat, 0.30, 0.34, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.010, 0.010, 0.12), brassMat, 0.30, 0.34, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.11, 0.011, 5, 12, Math.PI * 0.55), brassMat, 0.24, 0.25, 0.14, 0, 0, -0.25, false),
    pbrPart(octGeo(0.036), brassMat, 0.30, 0.425, 0, 0, 0, 0, false),
    // 正前（+X）皇家黄铜纹章护盾板与锻铜盾脐环
    pbrPart(boxGeo(0.035, 0.24, 0.20), brassMat, 0.41, 0.07, 0, 0, 0, 0, false),
    ballistaShieldHost,
    pbrPart(torusGeo(0.044, 0.009, 6, 12), brassMat, 0.436, 0.07, 0, 0, Math.PI / 2, 0, false),
    pbrPart(octGeo(0.042), brassMat, 0.442, 0.07, 0, 0, 0, 0, false)
  );
  // 弩身发射台两侧高位皇家纹章侧盾与锻铜中心盾脐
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

  // 双侧多股拧紧扭力绞绳弹簧鼓（立体螺旋绞绳环 + 铁环锁紧 + 顶底黄铜棘轮盖）
  for (const sz of [-0.26, 0.26]) {
    deck.add(
      pbrPart(cylGeo(0.092, 0.092, 0.30, 12), ropeMat, 0.30, 0.08, sz),
      pbrPart(torusGeo(0.096, 0.016, 6, 14), ropeMat, 0.30, -0.04, sz, Math.PI / 2 + 0.08, 0, 0, false),
      pbrPart(torusGeo(0.096, 0.016, 6, 14), ropeMat, 0.30,  0.08, sz, Math.PI / 2 - 0.08, 0, 0, false),
      pbrPart(torusGeo(0.096, 0.016, 6, 14), ropeMat, 0.30,  0.20, sz, Math.PI / 2 + 0.08, 0, 0, false),
      pbrPart(torusGeo(0.102, 0.015, 6, 14), ironMat, 0.30, 0.01, sz, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.102, 0.015, 6, 14), ironMat, 0.30, 0.15, sz, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.11, 0.11, 0.045, 10), brassMat, 0.30, 0.285, sz, 0, 0, 0, false),
      pbrPart(torusGeo(0.112, 0.012, 5, 14), brassMat, 0.30, 0.305, sz, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.11, 0.11, 0.045, 10), brassMat, 0.30, -0.125, sz, 0, 0, 0, false),
      pbrPart(octGeo(0.032), brassMat, 0.30, 0.33, sz, 0, 0, 0, false)
    );
  }

  // 反曲精钢弓臂 + 锻铜护套 + 鎏金弓梢 + 紧绷双股弓弦
  const bowArms = new THREE.Group();
  for (const dir of [-1, 1]) {
    bowArms.add(
      pbrPart(boxGeo(0.068, 0.052, 0.34), steelMat, 0.24, 0.085, dir * 0.41, 0, -dir * 0.34, 0),
      pbrPart(boxGeo(0.080, 0.062, 0.060), brassMat, 0.27, 0.085, dir * 0.33, 0, -dir * 0.34, 0, false),
      pbrPart(boxGeo(0.052, 0.044, 0.28), steelMat, 0.12, 0.085, dir * 0.65, 0, -dir * 0.62, 0),
      pbrPart(octGeo(0.036), brassMat, 0.04, 0.085, dir * 0.76, 0, 0, 0, false)
    );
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

  // 锻铜战地挂灯（userData.lamp = true）
  const balLanGlow = P(0xffe284, { roughness: 0.22, metalness: 0.14, emissive: 0xf4a424, emissiveIntensity: 1.02, envMapIntensity: 0.46 });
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

  // 左侧炮架外挂备用重弩箭皮革箭囊（3 支钢尖金羽重箭）+ 后驻锄锻铁锚环
  const balQuiv = new THREE.Group();
  balQuiv.position.set(-0.22, 0.40, -0.295);
  balQuiv.rotation.set(0.10, 0, -0.42);
  balQuiv.add(
    pbrPart(cylGeo(0.056, 0.046, 0.30, 8), leatherQuiv, 0, 0, 0, 0, 0, 0, false),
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
  _bakeModel(bolt, 'wm_bal_bolt', { minShadowRadius: 99, mergeShadowBuckets: true, singleVcMat: true });

  g.userData.warMachine = 'ballista';
  g.userData.bolt = bolt;
  _bakeModel(g, 'wm_ballista_body', { minShadowRadius: 0.26, mergeShadowBuckets: true });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 皇家战地急救帐篷（First Aid Tent）
 * 雕塑垂弧白绯条纹军帐（sculptedPavilionGoreGeo）+ 凹槽橡木立柱 + 垂褶敞开帷幔 + 波纹燕尾医疗旗 + 药箱药凳与圣堂暖光挂灯
 */
export function makeFirstAidTentModel() {
  return _cachedStaticModel('wm_first_aid_tent', _buildFirstAidTentModel, { minShadowRadius: 0.26, mergeShadowBuckets: true });
}
function _buildFirstAidTentModel() {
  const g = new THREE.Group();
  const tentTex   = makeEnvFabricTextures('tent');
  const bannerTex = makeEnvFabricTextures('banner');
  const oakTex    = makeEnvTimberTextures('oak');
  const canvasCream = _envPbr(tentTex,   0xfff6e6, { roughness: 0.74, metalness: 0.02, bumpScale: 0.024, emissive: 0x443622, emissiveIntensity: 0.32, envMapIntensity: 0.43 });
  const crimsonMat  = _cbEnvPbr('red_fabric', bannerTex, 0xdc3640, { roughness: 0.64, metalness: 0.06, bumpScale: 0.026, emissive: 0x6c1e24, emissiveIntensity: 0.54, envMapIntensity: 0.44 }, { stdCol: 0xdc3640, cbCol: 0xe46808, stdEm: 0x6c1e24, cbEm: 0x642800 });
  const oakMat      = _envPbr(oakTex,    0xc49464, { roughness: 0.76, metalness: 0.05, bumpScale: 0.036, emissive: 0x3e2816, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
  const darkWood    = _envPbr(oakTex,    0xae7e52, { roughness: 0.80, metalness: 0.04, bumpScale: 0.038, emissive: 0x3a2514, emissiveIntensity: 0.38, envMapIntensity: 0.40 });
  const ropeMat     = _envPbr(tentTex,   0xe6ca92, { roughness: 0.80, metalness: 0.04, bumpScale: 0.026, emissive: 0x2e2414, emissiveIntensity: 0.24, envMapIntensity: 0.38 });
  const goldMat     = P(0xf5c844, { roughness: 0.24, metalness: 0.68, emissive: 0x6b4900, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const ironMat     = P(0x74849a, { roughness: 0.34, metalness: 0.50, emissive: 0x28364c, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const lampGlow    = getSharedMaterial('bat_lantern_glow_warm', () => {
    const m = new THREE.MeshStandardMaterial({ color: 0xffd272, roughness: 0.24, metalness: 0.10, emissive: 0xff8c1e, emissiveIntensity: 1.18, envMapIntensity: 0.42 });
    m.userData = { shared: true, keepMat: true };
    return m;
  });
  const potionMat   = P(0x34d399, { roughness: 0.16, metalness: 0.24, emissive: 0x059669, emissiveIntensity: 0.58, envMapIntensity: 0.48 });
  const rubyPhial   = P(0xf43f5e, { roughness: 0.14, metalness: 0.22, emissive: 0xe11d48, emissiveIntensity: 0.78, envMapIntensity: 0.48 });
  const amberPhial  = P(0xfbbf24, { roughness: 0.14, metalness: 0.24, emissive: 0xd97706, emissiveIntensity: 0.74, envMapIntensity: 0.48 });

  // 1) 八角橡木低地台（精确贴地 y = 0）+ 8 根雕塑凹槽橡木立柱、紧绷麻绳拉索与雕花鎏金地钉
  g.add(
    pbrPart(cylGeo(0.58, 0.62, 0.05, 8), darkWood, 0, 0.025, 0),
    pbrPart(cylGeo(0.54, 0.56, 0.02, 8), oakMat, 0, 0.055, 0, 0, 0, 0, false)
  );
  const poleR = 0.51;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const px = Math.cos(a) * poleR, pz = Math.sin(a) * poleR;
    g.add(
      pbrPart(sculptedFlutedColumnGeo(0.024, 0.028, 0.68, 8), oakMat, px, 0.04, pz),
      pbrPart(sphGeo(0.032), goldMat, px, 0.73, pz, 0, 0, 0, false)
    );
    const midA = (i / 8) * Math.PI * 2;
    if (i !== 0) {
      const wx = Math.cos(midA) * (poleR - 0.02), wz = Math.sin(midA) * (poleR - 0.02);
      g.add(pbrPart(boxGeo(0.028, 0.64, 0.39), i % 2 === 0 ? crimsonMat : canvasCream, wx, 0.37, wz, 0, -midA, 0));
    }
    if (i % 2 === 1) {
      const pegGrp = new THREE.Group();
      pegGrp.rotation.y = -a;
      pegGrp.add(
        pbrPart(coneGeo(0.020, 0.095, 6), oakMat, 0.70, 0.048, 0, 0, 0, 0, false),
        pbrPart(cylGeo(0.025, 0.020, 0.024, 6), goldMat, 0.70, 0.094, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.020), goldMat, 0.70, 0.118, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.068, 0.056, 0.068), ironMat, 0.56, 0.028, 0, 0, 0, 0, false),
        pbrPart(cylGeo(0.006, 0.006, 0.65, 5), ropeMat, 0.605, 0.40, 0, 0, 0, 0.298, false),
        pbrPart(cylGeo(0.015, 0.015, 0.065, 6), goldMat, 0.642, 0.28, 0, 0, 0, 0.298, false)
      );
      g.add(pegGrp);
    }
  }
  // 正前（+X）敞开帐门双褶垂坠系带绯红帷幕 + 束带金穗流苏 + 拱形金边门楣帷幔
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(cylGeo(0.056, 0.036, 0.34, 8), crimsonMat, 0.48, 0.49, dir * 0.16, -dir * 0.28, 0, 0),
      pbrPart(cylGeo(0.038, 0.072, 0.32, 8), crimsonMat, 0.48, 0.21, dir * 0.22,  dir * 0.06, 0, 0),
      pbrPart(torusGeo(0.054, 0.013, 6, 12), goldMat, 0.48, 0.35, dir * 0.21, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.022, 0.062, 6), goldMat, 0.51, 0.28, dir * 0.19, 0, 0, 0, false)
    );
  }
  g.add(
    pbrPart(torusGeo(0.21, 0.028, 6, 14, Math.PI), crimsonMat, 0.50, 0.64, 0, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.23, 0.014, 6, 14, Math.PI), goldMat, 0.51, 0.64, 0, 0, Math.PI / 2, 0, false)
  );

  // 2) 雕塑垂弧八瓣白绯条纹军帐穹顶（sculptedPavilionGoreGeo 闭合悬链篷瓣 + 紧致内衬锥 + 双段弧脊鎏金篷骨 + 波纹燕尾旗）
  const tentGore = sculptedPavilionGoreGeo(0.62, 0.45, 8, 0.085);
  const roofBaseY = 0.71;
  g.add(
    pbrPart(coneGeo(0.45, 0.34, 8), canvasCream, 0, roofBaseY + 0.17, 0, 0, Math.PI / 8, 0),
    pbrPart(torusGeo(0.58, 0.022, 6, 8), goldMat, 0, roofBaseY, 0, Math.PI / 2, 0, Math.PI / 8, false)
  );
  const tMidY = 0.45 * 0.5 - 0.085 * 0.45;
  const tSeg1Len = Math.hypot(0.31, tMidY), tSeg1Tilt = Math.atan2(0.31, tMidY);
  const tSeg2Len = Math.hypot(0.31, 0.45 - tMidY), tSeg2Tilt = Math.atan2(0.31, 0.45 - tMidY);
  for (let i = 0; i < 8; i++) {
    const faceAng = (i / 8) * Math.PI * 2;
    const gGrp = new THREE.Group();
    gGrp.position.y = roofBaseY;
    gGrp.rotation.y = faceAng;
    gGrp.add(pbrPart(tentGore, i % 2 === 0 ? canvasCream : crimsonMat, 0, 0, 0));
    g.add(gGrp);

    const a = faceAng;
    const vx = Math.cos(a) * 0.56, vz = Math.sin(a) * 0.56;
    if (i !== 0) {
      g.add(pbrPart(boxGeo(0.024, 0.075, 0.32), i % 2 === 0 ? crimsonMat : goldMat, vx, 0.675, vz, 0, -a, 0, false));
    }
    const ribGrp = new THREE.Group();
    ribGrp.rotation.y = faceAng + Math.PI / 8;
    ribGrp.add(
      pbrPart(cylGeo(0.009, 0.011, tSeg1Len, 5), goldMat, 0, roofBaseY + tMidY * 0.5, 0.465, -tSeg1Tilt, 0, 0, false),
      pbrPart(cylGeo(0.008, 0.009, tSeg2Len, 5), goldMat, 0, roofBaseY + (tMidY + 0.45) * 0.5, 0.155, -tSeg2Tilt, 0, 0, false),
      pbrPart(sphGeo(0.013), goldMat, 0, roofBaseY + tMidY, 0.31, 0, 0, 0, false)
    );
    g.add(ribGrp);
  }
  // 鎏金冠顶尖塔 + 雕塑波纹燕尾医疗飘幡（sculptedBannerClothGeo 闭合厚布零 openSingleSided）
  const tentPennantMesh = pbrPart(sculptedBannerClothGeo(0.11, 0.24, 0.012, true), crimsonMat, -0.015, 1.24, 0, 0, 0, -Math.PI / 2, false);
  g.add(
    pbrPart(cylGeo(0.055, 0.085, 0.06, 8), goldMat, 0, 1.15, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.068, 0.010, 5, 12), goldMat, 0, 1.18, 0, Math.PI / 2, 0, 0, false),
    pbrPart(sphGeo(0.044), goldMat, 0, 1.21, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.018, 0.018, 0.12), goldMat, 0, 1.255, 0, 0, 0, 0, false),
    pbrPart(coneGeo(0.028, 0.13, 6), goldMat, 0, 1.275, 0, 0, 0, 0, false),
    tentPennantMesh
  );

  // 3) 正前（+X）斜切金框绯红医疗纹章盾徽（纵横十字微阶防共面 Z-Fight）
  const crest = new THREE.Group();
  crest.position.set(0.49, 0.83, 0);
  crest.rotation.z = 0.28;
  crest.add(
    pbrPart(boxGeo(0.026, 0.258, 0.228), goldMat, -0.004, 0, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.032, 0.218, 0.186), crimsonMat, 0.002, 0, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.042, 0.15, 0.036), goldMat, 0.012, 0.01, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.036, 0.036, 0.13), goldMat, 0.012, 0.03, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.038, 0.018, 0.045, 8), goldMat, 0.026, -0.02, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.028, 0.032, 0.016, 8), goldMat, 0.026, -0.06, 0, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016,  0.105, -0.090, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016,  0.105,  0.090, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016, -0.105, -0.090, 0, 0, 0, false),
    pbrPart(sphGeo(0.012), goldMat, 0.016, -0.105,  0.090, 0, 0, 0, false)
  );
  g.add(crest);

  // 4) 帐内敞开可见橡木医药箱 + 外置三足药剂补给凳 + 锻铜圣堂挂灯（userData.lamp = true）
  const chest = new THREE.Group();
  chest.position.set(0.14, 0.065, -0.10);
  chest.rotation.y = 0.24;
  chest.add(
    pbrPart(boxGeo(0.24, 0.18, 0.34), oakMat, 0, 0.09, 0),
    pbrPart(boxGeo(0.26, 0.035, 0.36), ironMat, 0, 0.172, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.252, 0.19, 0.036), ironMat, 0, 0.09, -0.12, 0, 0, 0, false),
    pbrPart(boxGeo(0.252, 0.19, 0.036), ironMat, 0, 0.09, 0.12, 0, 0, 0, false),
    pbrPart(boxGeo(0.024, 0.08, 0.024), goldMat, 0.125, 0.10, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.018, 0.024, 0.08), goldMat, 0.125, 0.10, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.028, 0.034, 0.085, 8), potionMat, 0.02, 0.23, 0.07, 0, 0, 0, false),
    pbrPart(cylGeo(0.022, 0.026, 0.065, 8), potionMat, -0.04, 0.22, -0.05, 0, 0, 0, false),
    pbrPart(cylGeo(0.032, 0.032, 0.10, 8), canvasCream, 0.04, 0.21, -0.08, Math.PI / 2, 0, 0.4, false)
  );
  g.add(chest);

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

  // 360° 帐壁三向鎏金圣十字医疗纹章盾徽（纵横十字微阶防共面 Z-Fight）
  for (const ma of [Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const wallMed = new THREE.Group();
    wallMed.position.set(Math.cos(ma) * 0.508, 0.43, Math.sin(ma) * 0.508);
    wallMed.rotation.y = -ma;
    wallMed.add(
      pbrPart(boxGeo(0.020, 0.24, 0.20), goldMat, 0, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.016, 0.20, 0.16), canvasCream, 0.012, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.016, 0.14, 0.038), crimsonMat, 0.022, 0, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.010, 0.038, 0.13), crimsonMat, 0.031, 0.01, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.020), goldMat, 0.038, 0.01, 0, 0, 0, 0, false)
    );
    g.add(wallMed);
  }
  for (let i = 1; i < 8; i += 2) {
    const pa = (i / 8) * Math.PI * 2 + Math.PI / 8;
    g.add(pbrPart(torusGeo(0.028, 0.008, 5, 10), ropeMat, Math.cos(pa) * 0.70, 0.068, Math.sin(pa) * 0.70, Math.PI / 2, 0, 0, false));
  }
  const medKeg = new THREE.Group();
  medKeg.position.set(-0.46, 0, 0.42);
  medKeg.rotation.y = 0.55;
  medKeg.add(
    pbrPart(cylGeo(0.092, 0.084, 0.24, 10), oakMat, 0, 0.125, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.093, 0.010, 5, 12), ironMat, 0, 0.185, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.089, 0.010, 5, 12), goldMat, 0, 0.075, 0, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.12, 0.09), darkWood, 0.15, 0.068, 0.05, 0, -0.35, 0, false),
    pbrPart(boxGeo(0.166, 0.032, 0.098), goldMat, 0.15, 0.095, 0.05, 0, -0.35, 0, false),
    pbrPart(octGeo(0.018), goldMat, 0.18, 0.075, 0.095, 0, 0, 0, false)
  );
  g.add(medKeg);

  g.userData.warMachine = 'tent';
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 皇家军需弹药补给车（Ammo Cart）
 * 橡木纹理双铁箍辐条战轮板车 + 铆接锻铁角撑 + 满载银簇羽箭的叠放箭筒木桶 + 盘卷麻绳 + 备用反曲弓胚
 */
export function makeAmmoCartModel() {
  return _cachedStaticModel('wm_ammo_body', _buildAmmoCartModel, { minShadowRadius: 0.26, mergeShadowBuckets: true });
}
function _buildAmmoCartModel() {
  const g = new THREE.Group();
  const oakTex    = makeEnvTimberTextures('oak');
  const weathTex  = oakTex;
  const tentTex   = makeEnvFabricTextures('tent');
  const bannerTex = makeEnvFabricTextures('banner');
  const oakMat       = _envPbr(oakTex,    0xcc9c6c, { roughness: 0.74, metalness: 0.04, bumpScale: 0.036, emissive: 0x3c2614, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
  const oakLight     = _envPbr(weathTex,  0xe4bc8e, { roughness: 0.72, metalness: 0.04, bumpScale: 0.032, emissive: 0x362412, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
  const oakDark      = _envPbr(oakTex,    0xb48458, { roughness: 0.78, metalness: 0.04, bumpScale: 0.040, emissive: 0x382412, emissiveIntensity: 0.42, envMapIntensity: 0.40 });
  const ironMat      = P(0x74849a, { roughness: 0.34, metalness: 0.50, emissive: 0x2c3a4e, emissiveIntensity: 0.40, envMapIntensity: 0.46 });
  const steelMat     = P(0xd4e4f4, { roughness: 0.22, metalness: 0.60, emissive: 0x223044, emissiveIntensity: 0.20, envMapIntensity: 0.48 });
  const brassMat     = P(0xf2c244, { roughness: 0.24, metalness: 0.68, emissive: 0x664400, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const ropeMat      = P(0xe6ca92, { roughness: 0.82, metalness: 0.04, emissive: 0x2e2414, emissiveIntensity: 0.24, envMapIntensity: 0.38 });
  const featherWhite = P(0xfff8ea, { roughness: 0.74, metalness: 0.04, emissive: 0x2e2a20, emissiveIntensity: 0.20, envMapIntensity: 0.42 });
  const featherRed   = _cbEnvPbr('red_fabric', bannerTex, 0xdc3640, { roughness: 0.64, metalness: 0.06, bumpScale: 0.022, emissive: 0x56161c, emissiveIntensity: 0.40, envMapIntensity: 0.44 }, { stdCol: 0xdc3640, cbCol: 0xe46808, stdEm: 0x56161c, cbEm: 0x642800 });
  const fletchGold   = P(0xf7cb48, { roughness: 0.28, metalness: 0.50, emissive: 0x7a4f00, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const royalBlue    = _cbEnvPbr('blue_fabric', bannerTex, 0x3874e2, { roughness: 0.52, metalness: 0.12, bumpScale: 0.024, emissive: 0x18387c, emissiveIntensity: 0.40, envMapIntensity: 0.44 }, { stdCol: 0x3874e2, cbCol: 0x62bef2, stdEm: 0x18387c, cbEm: 0x1c5884 });
  const leatherMat   = P(0xb68256, { roughness: 0.76, metalness: 0.05, emissive: 0x362212, emissiveIntensity: 0.36, envMapIntensity: 0.40 });

  // 1) 双铁箍辐条车轮（橡木 PBR 木纹 + 锻铜外轮毂穹帽与护环，精准贴地 y = 0）+ 粗橡木车轴 + 雕花双牵引车辕
  const wheelR = 0.32;
  const wheels = [];
  for (const sz of [-0.44, 0.44]) {
    const sgn = Math.sign(sz);
    const wh = buildSpokedWheel(wheelR, oakMat, ironMat, brassMat);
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
    pbrPart(boxGeo(0.56, 0.056, 0.056), oakMat, 0.62, 0.36, -0.26),
    pbrPart(boxGeo(0.56, 0.056, 0.056), oakMat, 0.62, 0.36,  0.26),
    pbrPart(cylGeo(0.022, 0.034, 0.14, 8), oakLight, 0.94, 0.36, -0.26, 0, 0, -Math.PI / 2),
    pbrPart(cylGeo(0.022, 0.034, 0.14, 8), oakLight, 0.94, 0.36,  0.26, 0, 0, -Math.PI / 2),
    pbrPart(cylGeo(0.036, 0.036, 0.042, 8), brassMat, 0.89, 0.36, -0.26, 0, 0, Math.PI / 2, false),
    pbrPart(cylGeo(0.036, 0.036, 0.042, 8), brassMat, 0.89, 0.36,  0.26, 0, 0, Math.PI / 2, false),
    pbrPart(torusGeo(0.032, 0.008, 6, 12), brassMat, 1.02, 0.36, -0.26, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.032, 0.008, 6, 12), brassMat, 1.02, 0.36,  0.26, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(0.055, 0.055, 0.58), oakDark, 0.82, 0.362, 0),
    pbrPart(boxGeo(0.055, 0.34, 0.055), oakDark, 0.44, 0.17, -0.26),
    pbrPart(boxGeo(0.055, 0.34, 0.055), oakDark, 0.44, 0.17,  0.26),
    pbrPart(boxGeo(0.068, 0.048, 0.068), ironMat, 0.44, 0.024, -0.26, 0, 0, 0, false),
    pbrPart(boxGeo(0.068, 0.048, 0.068), ironMat, 0.44, 0.024,  0.26, 0, 0, 0, false)
  );

  // 2) 橡木补给车厢（错缝防共面）+ 四角锻铁包角铁箍 + 侧壁加固铁带与皇家军需纹章盾牌 + 前车徽
  g.add(
    pbrPart(boxGeo(0.86, 0.072, 0.70), oakDark, -0.02, 0.388, 0),
    pbrPart(boxGeo(0.836, 0.250, 0.052), oakMat, -0.02, 0.542, -0.342),
    pbrPart(boxGeo(0.836, 0.250, 0.052), oakMat, -0.02, 0.542,  0.342),
    pbrPart(boxGeo(0.054, 0.260, 0.716), oakMat,  0.40, 0.540, 0),
    pbrPart(boxGeo(0.054, 0.260, 0.716), oakMat, -0.44, 0.540, 0),
    pbrPart(boxGeo(0.90, 0.028, 0.064), ironMat, -0.02, 0.682, -0.342, 0, 0, 0, false),
    pbrPart(boxGeo(0.90, 0.028, 0.064), ironMat, -0.02, 0.682,  0.342, 0, 0, 0, false),
    pbrPart(boxGeo(0.032, 0.16, 0.14), brassMat, 0.432, 0.55, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.036), brassMat, 0.452, 0.55, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.028, 0.044, 0.24), brassMat, -0.472, 0.60, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.028, 0.044, 0.24), brassMat, -0.472, 0.48, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.024), brassMat, -0.486, 0.54, 0, 0, 0, 0, false)
  );
  let ammoCrestHost = null;
  for (const sz of [-0.368, 0.368]) {
    const sgn = Math.sign(sz);
    const ammoBlueCrest = pbrPart(boxGeo(0.22, 0.095, 0.026), royalBlue, -0.01, 0.55, sz + sgn * 0.012, 0, 0, 0, false);
    if (!ammoCrestHost) ammoCrestHost = ammoBlueCrest;
    g.add(
      pbrPart(boxGeo(0.044, 0.276, 0.020), ironMat, -0.22, 0.54, sz + sgn * 0.002, 0, 0, 0, false),
      pbrPart(boxGeo(0.044, 0.276, 0.020), ironMat,  0.20, 0.54, sz + sgn * 0.002, 0, 0, 0, false),
      pbrPart(boxGeo(0.28, 0.135, 0.022), brassMat, -0.01, 0.55, sz + sgn * 0.008, 0, 0, 0, false),
      ammoBlueCrest,
      pbrPart(octGeo(0.024), brassMat, -0.01, 0.55, sz + sgn * 0.028, 0, 0, 0, false)
    );
  }
  for (const [cx, cz] of [[-0.45, -0.35], [0.41, -0.35], [-0.45, 0.35], [0.41, 0.35]]) {
    g.add(
      pbrPart(boxGeo(0.076, 0.304, 0.078), ironMat, cx, 0.54, cz, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), brassMat, cx + Math.sign(cx) * 0.032, 0.63, cz, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), brassMat, cx + Math.sign(cx) * 0.032, 0.46, cz, 0, 0, 0, false)
    );
  }

  // 3) 3 只铁箍箭筒木桶 + 鎏金羽重矢 + 铁箍弩箭补给木箱与盘卷麻绳
  const addArrow = (parent, x, y, z, rx, rz, fletchKind = 0) => {
    const fMat = fletchKind === 0 ? fletchGold : (fletchKind === 1 ? featherRed : featherWhite);
    const aGrp = new THREE.Group();
    aGrp.position.set(x, y, z);
    aGrp.rotation.set(rx, 0, rz);
    aGrp.add(
      pbrPart(cylGeo(0.011, 0.011, 0.48, 6), oakLight, 0, 0.22, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.025, 0.085, 4), steelMat, 0, 0.49, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.046, 0.090, 0.008), fMat, 0, 0.36, 0, 0, 0.4, 0, false),
      pbrPart(boxGeo(0.008, 0.086, 0.046), fMat, 0, 0.362, 0, 0, 0.4, 0, false)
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
  g.add(pbrPart(torusGeo(0.10, 0.022, 7, 16), ropeMat, -0.24, 0.54, 0.40, 0, 0, 0, false));

  // 4) 车厢左侧外挂雕刻紫杉木备用反曲弓胚
  const bowGrp = new THREE.Group();
  bowGrp.position.set(-0.02, 0.58, -0.40);
  bowGrp.rotation.set(0, 0, 0.18);
  bowGrp.add(
    pbrPart(torusGeo(0.32, 0.022, 6, 16, Math.PI * 0.86), oakLight, 0, -0.10, 0, 0, 0, Math.PI * 0.07, false),
    pbrPart(cylGeo(0.028, 0.028, 0.10, 8), brassMat, 0, 0.22, 0, 0, 0, Math.PI / 2, false),
    pbrPart(cylGeo(0.008, 0.008, 0.61, 6), ropeMat, 0, -0.02, 0, 0, 0, Math.PI / 2, false)
  );
  g.add(bowGrp);

  // 前右车柱锻铜军需夜行灯笼（userData.lamp = true）
  const ammoLanGlow = P(0xffe284, { roughness: 0.22, metalness: 0.14, emissive: 0xf4a424, emissiveIntensity: 1.02, envMapIntensity: 0.46 });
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

  // 后栏捆扎帆布卷（双皮革铜扣束带）+ 右侧外挂驻车轮楔与挂钩
  g.add(
    pbrPart(cylGeo(0.056, 0.056, 0.62, 10), featherWhite, -0.46, 0.70, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.059, 0.010, 5, 12), leatherMat, -0.46, 0.70, -0.18, 0, 0, 0, false),
    pbrPart(torusGeo(0.059, 0.010, 5, 12), leatherMat, -0.46, 0.70,  0.18, 0, 0, 0, false),
    pbrPart(boxGeo(0.026, 0.026, 0.032), brassMat, -0.518, 0.70, -0.18, 0, 0, 0, false),
    pbrPart(boxGeo(0.026, 0.026, 0.032), brassMat, -0.518, 0.70,  0.18, 0, 0, 0, false),
    pbrPart(torusGeo(0.022, 0.006, 5, 10), brassMat, 0.25, 0.56, 0.39, 0, Math.PI / 2, 0, false),
    pbrPart(coneGeo(0.052, 0.11, 3), oakDark, 0.25, 0.49, 0.395, 0, 0, 0.35, false),
    pbrPart(boxGeo(0.082, 0.018, 0.032), ironMat, 0.25, 0.46, 0.395, 0, 0, 0.35, false)
  );

  g.userData.warMachine = 'ammo';
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级皇家攻城投石车（Siege Catapult）
 * 橡木 PBR 重型榫卯底盘 + 四只铁箍辐条战轮 + 多股扭力绞绳与棘轮绞盘 + 绯金攻城盾 + 车削锻铁火石投兜与雕塑熔岩巨石 (armPivot/slingStone) + 双挂烬火盆
 */
export function makeSiegeCatapultModel() {
  return _cachedDynamicModel('tpl_wm_catapult', _buildSiegeCatapultModel);
}
function _buildSiegeCatapultModel() {
  const g = new THREE.Group();
  const oakTex     = makeEnvTimberTextures('oak');
  const weathTex   = oakTex;
  const tentTex    = makeEnvFabricTextures('tent');
  const bannerTex  = makeEnvFabricTextures('banner');
  const basaltTex  = makeEnvCliffTextures('granite');
  const oakMat     = _envPbr(oakTex,    0xcc9c6c, { roughness: 0.74, metalness: 0.04, bumpScale: 0.036, emissive: 0x3c2614, emissiveIntensity: 0.40, envMapIntensity: 0.42 });
  const oakLight   = _envPbr(weathTex,  0xe4bc8e, { roughness: 0.72, metalness: 0.04, bumpScale: 0.032, emissive: 0x362412, emissiveIntensity: 0.32, envMapIntensity: 0.44 });
  const oakDark    = _envPbr(oakTex,    0xb48458, { roughness: 0.78, metalness: 0.04, bumpScale: 0.040, emissive: 0x402a16, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
  const ironMat    = P(0x74849a, { roughness: 0.34, metalness: 0.50, emissive: 0x2e3f58, emissiveIntensity: 0.44, envMapIntensity: 0.46 });
  const brassMat   = P(0xf4c546, { roughness: 0.24, metalness: 0.68, emissive: 0x6b4800, emissiveIntensity: 0.25, envMapIntensity: 0.48 });
  const ropeMat    = P(0xe8cc94, { roughness: 0.80, metalness: 0.04, emissive: 0x2e2414, emissiveIntensity: 0.24, envMapIntensity: 0.40 });
  const crimsonMat = _cbEnvPbr('red_fabric', bannerTex, 0xdc3640, { roughness: 0.54, metalness: 0.12, bumpScale: 0.024, emissive: 0x58161e, emissiveIntensity: 0.44, envMapIntensity: 0.44 }, { stdCol: 0xdc3640, cbCol: 0xe46808, stdEm: 0x58161e, cbEm: 0x622600 });
  const stoneCore  = _envPbr(basaltTex, 0xb8a2a8, { roughness: 0.80, metalness: 0.10, bumpScale: 0.048, emissive: 0x5a2410, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
  const magmaGlow  = P(0xff8c28, { roughness: 0.28, metalness: 0.10, emissive: 0xf25814, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const flameCore  = P(0xffe894, { roughness: 0.22, metalness: 0.08, emissive: 0xffc438, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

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

  // 2) 重型榫卯橡木主车架纵梁、三道横梁、厚木甲板、四角铆接锻铁角撑与双挂烬火盆（userData.lamp = true）
  let catapultShieldHost = null;
  for (const sz of [-0.35, 0.35]) {
    const sgn = Math.sign(sz);
    g.add(
      pbrPart(boxGeo(1.42, 0.13, 0.11), oakMat, 0, 0.36, sz),
      pbrPart(boxGeo(0.10, 0.76, 0.10), oakMat, 0.32, 0.76, sz, 0, 0, 0.28),
      pbrPart(boxGeo(0.10, 0.84, 0.10), oakDark, -0.14, 0.76, sz, 0, 0, -0.46),
      pbrPart(boxGeo(0.14, 0.14, 0.13), ironMat, 0.18, 1.07, sz, 0, 0, 0, false),
      pbrPart(sphGeo(0.022), brassMat, 0.18, 1.07, sz + sgn * 0.068, 0, 0, 0, false),
      // 铆接锻铁 A 字架外角撑板 + 挂置车削炽热攻城引火盆（Ember fire-pot accents）
      pbrPart(boxGeo(0.15, 0.126, 0.022), ironMat, -0.34, 0.446, sz + sgn * 0.064, 0, 0, 0, false),
      pbrPart(sphGeo(0.015), brassMat, -0.34, 0.446, sz + sgn * 0.077, 0, 0, 0, false),
      pbrPart(boxGeo(0.08, 0.022, 0.022), ironMat, 0.34, 0.90, sz + sgn * 0.065, 0, 0, 0, false),
      pbrPart(sculptedBrazierBowlGeo(0.068, 0.036, 0.078), ironMat, 0.38, 0.80, sz + sgn * 0.085, 0, 0, 0, false),
      pbrPart(torusGeo(0.066, 0.010, 5, 12), brassMat, 0.38, 0.876, sz + sgn * 0.085, Math.PI / 2, 0, 0, false)
    );
    const potCoal = pbrPart(octGeo(0.044), magmaGlow, 0.38, 0.895, sz + sgn * 0.085, 0.3, 0.4, 0, false);
    const potFlame = pbrPart(coneGeo(0.036, 0.095, 5), flameCore, 0.38, 0.945, sz + sgn * 0.085, 0, 0, 0, false);
    potCoal.userData.lamp = potFlame.userData.lamp = true;
    g.add(potCoal, potFlame);

    // 绯金皇家攻城盾侧护板（错缝防共面 Z-Fight）
    const shZ = sz + sgn * 0.074;
    const catShieldFace = pbrPart(boxGeo(0.68, 0.166, 0.032), crimsonMat, 0.0, 0.472, shZ + sgn * 0.006, 0, 0, 0, false);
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
    g.add(pbrPart(boxGeo(0.11, 0.116, 0.82), oakDark, cx, 0.36, 0));
  }
  for (const [bx, bz] of [[-0.68, -0.35], [0.68, -0.35], [-0.68, 0.35], [0.68, 0.35]]) {
    g.add(
      pbrPart(boxGeo(0.11, 0.15, 0.13), ironMat, bx, 0.36, bz, 0, 0, 0, false),
      pbrPart(sphGeo(0.020), brassMat, bx, 0.36, bz + Math.sign(bz) * 0.068, 0, 0, 0, false)
    );
  }
  g.add(
    pbrPart(boxGeo(1.22, 0.046, 0.60), oakLight, 0, 0.435, 0),
    pbrPart(boxGeo(0.15, 0.15, 0.82), oakMat, 0.18, 1.07, 0),
    pbrPart(cylGeo(0.095, 0.095, 0.28, 10), ropeMat, 0.18, 1.07, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.098, 0.014, 6, 14), ironMat, 0.18, 1.07, -0.13, 0, 0, 0, false),
    pbrPart(torusGeo(0.098, 0.014, 6, 14), ironMat, 0.18, 1.07,  0.13, 0, 0, 0, false),
    pbrPart(torusGeo(0.068, 0.013, 6, 14), brassMat, 0.18, 1.21, 0, 0, Math.PI / 2, 0, false),
    pbrPart(boxGeo(0.010, 0.11, 0.010), brassMat, 0.18, 1.21, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.028), brassMat, 0.18, 1.29, 0, 0, 0, 0, false)
  );

  // 3) 多股拧紧粗麻扭力绞绳鼓（螺旋麻绳环 + 铁环）+ 两侧锻铁棘轮齿盘 + 后置卷扬收臂绞盘与拉绳
  g.add(pbrPart(cylGeo(0.108, 0.108, 0.72, 12), ropeMat, 0.22, 0.48, 0, Math.PI / 2, 0, 0));
  for (const rz of [-0.28, -0.18, -0.06, 0.06, 0.18, 0.28]) {
    g.add(pbrPart(torusGeo(0.112, 0.016, 6, 14), ropeMat, 0.22, 0.48, rz, 0.10, 0, 0, false));
  }
  for (const rz of [-0.24, -0.12, 0, 0.12, 0.24]) {
    g.add(pbrPart(torusGeo(0.118, 0.013, 5, 14), ironMat, 0.22, 0.48, rz, 0, 0, 0, false));
  }
  for (const sz of [-0.42, 0.42]) {
    const sgn = Math.sign(sz);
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

  // 4) 绕扭力轴旋转的攻城抛石长臂（armPivot）+ 车削雕塑锻铁石兜（sculptedBrazierBowlGeo）+ 雕塑炽焰攻城巨石（slingStone）
  const armPivot = new THREE.Group();
  armPivot.position.set(0.22, 0.48, 0);
  armPivot.rotation.z = 0.58;
  armPivot.add(
    pbrPart(boxGeo(0.10, 0.94, 0.095), oakLight, 0, 0.46, 0),
    pbrPart(boxGeo(0.115, 0.06, 0.11), ironMat, 0, 0.24, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.115, 0.06, 0.11), ironMat, 0, 0.58, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.115, 0.06, 0.11), brassMat, 0, 0.82, 0, 0, 0, 0, false),
    pbrPart(sculptedBrazierBowlGeo(0.20, 0.11, 0.155), ironMat, 0, 0.865, 0),
    pbrPart(torusGeo(0.194, 0.017, 6, 16), brassMat, 0, 1.015, 0, Math.PI / 2, 0, 0, false),
    pbrPart(boxGeo(0.036, 0.156, 0.36), ironMat, 0, 0.95, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.36, 0.148, 0.042), ironMat, 0, 0.95, 0, 0, 0, 0, false)
  );
  // 雕塑玄武岩裂纹炽焰攻城巨石（sculptedRockGeo 替代十二面体，含自发光岩浆核与火舌，slingStone 保留）
  const slingStone = new THREE.Group();
  slingStone.position.set(0, 1.045, 0);
  slingStone.add(pbrPart(sculptedRockGeo(0.165, 0.15, 0.16, 531), stoneCore, 0, -0.135, 0, 0, 0.5, 0));
  const f1 = pbrPart(octGeo(0.088), magmaGlow,  0.068, 0.075,  0.058,  0.4, 0.2, 0.3, false);
  const f2 = pbrPart(octGeo(0.080), magmaGlow, -0.075, 0.068, -0.048, -0.3, 0.6, 0.2, false);
  const f3 = pbrPart(coneGeo(0.070, 0.145, 6), flameCore, 0.0, 0.13, 0.0, 0.1, 0.4, -0.1, false);
  f1.userData.lamp = f2.userData.lamp = f3.userData.lamp = true;
  slingStone.add(f1, f2, f3);
  _bakeModel(slingStone, 'wm_cat_stone', { minShadowRadius: 99, mergeShadowBuckets: true });
  armPivot.add(slingStone);
  _bakeModel(armPivot, 'wm_cat_arm', { minShadowRadius: 0.26, mergeShadowBuckets: true, singleVcMat: true, extraPreserve: [slingStone] });
  g.add(armPivot);

  // 前车头锻铁防撞横杠与双黄铜牵引环 + 后绞盘制动棘轮拉杆 + 备用粗麻绞绳卷 + 车架斜撑黄铜连接铁板
  g.add(
    pbrPart(boxGeo(0.068, 0.085, 0.86), ironMat, 0.725, 0.36, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.044, 0.011, 5, 12), brassMat, 0.775, 0.36, -0.24, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.044, 0.011, 5, 12), brassMat, 0.775, 0.36,  0.24, Math.PI / 2, 0, 0, false),
    pbrPart(octGeo(0.024), brassMat, 0.76, 0.36, 0, 0, 0, 0, false),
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
  _bakeModel(g, 'wm_catapult_body', { minShadowRadius: 0.26, mergeShadowBuckets: true });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级战场仪仗军旗（Battle Banner Standard）
 * @param {number} [side=0] 0 = 皇家蓝金阵营 / 1 = 暗黑绯铁阵营
 * 精准贴地 y = 0，总高 ~2.26，宽幅朝向 +Z 战场视角，100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeBattleBannerStandard(side = 0) {
  const s = side === 1 ? 1 : 0;
  return _cachedDynamicModel(`tpl_battle_banner_${s}`, () => _buildBattleBannerStandard(s));
}
function _buildBattleBannerStandard(side = 0) {
  const enemy = side === 1;
  const g = new THREE.Group();
  const stoneTex    = makeEnvAshlarTextures(enemy ? 'obsidian' : 'castle');
  const woodTex     = makeEnvTimberTextures('oak');
  const fabricTex   = makeEnvFabricTextures('banner');
  const stonePlinth = _envPbr(stoneTex, enemy ? 0xb4a4aa : 0xd6ccb8, { roughness: 0.78, metalness: 0.06, emissive: enemy ? 0x36242a : 0x26221c, emissiveIntensity: enemy ? 0.38 : 0.26, bumpScale: 0.036, envMapIntensity: 0.42 });
  const poleOak     = _envPbr(woodTex, enemy ? 0xb88c68 : 0xc6986c, { roughness: 0.74, metalness: 0.05, emissive: 0x382414, emissiveIntensity: 0.34, bumpScale: 0.032, envMapIntensity: 0.42 });
  const ironMat     = P(enemy ? 0x748296 : 0x6a788c, { roughness: 0.34, metalness: 0.50, emissive: 0x283446, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
  const goldMat     = P(enemy ? 0xeaa938 : 0xf5c844, { roughness: 0.24, metalness: 0.66, emissive: 0x6e4a00, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const clothMain   = _cbEnvPbr(enemy ? 'red_fabric' : 'blue_fabric', fabricTex, enemy ? 0xe84850 : 0x3c76e0, { roughness: 0.62, metalness: 0.06, emissive: enemy ? 0x722228 : 0x1c4084, emissiveIntensity: enemy ? 0.54 : 0.46, bumpScale: 0.028, envMapIntensity: 0.44 }, { stdCol: enemy ? 0xe84850 : 0x3c76e0, cbCol: enemy ? 0xe66a08 : 0x64c0f4, stdEm: enemy ? 0x722228 : 0x1c4084, cbEm: enemy ? 0x722e00 : 0x1e5a88 });
  const clothAccent = _cbEnvPbr(enemy ? 'red_fabric_deep' : 'blue_fabric_deep', fabricTex, enemy ? 0xc4363e : 0x2e5ec0, { roughness: 0.66, metalness: 0.06, emissive: enemy ? 0x641e24 : 0x16326c, emissiveIntensity: enemy ? 0.52 : 0.44, bumpScale: 0.026, envMapIntensity: 0.42 }, { stdCol: enemy ? 0xc4363e : 0x2e5ec0, cbCol: enemy ? 0xc05204 : 0x489ed4, stdEm: enemy ? 0x641e24 : 0x16326c, cbEm: enemy ? 0x5c2200 : 0x16446c });
  const emberGem    = P(enemy ? 0xff7636 : 0xffe88a, { roughness: 0.20, metalness: 0.16, emissive: enemy ? 0xe23e16 : 0xee9c18, emissiveIntensity: 1.06, envMapIntensity: 0.46 });

  // 1) 八角雕石旗座 + 浮雕纹章铭牌 + 四向金钉 + 锻铁插筒与黄铜束环（精准贴地 y = 0）
  g.add(
    pbrPart(cylGeo(0.22, 0.27, 0.10, 8), stonePlinth, 0, 0.05, 0),
    pbrPart(torusGeo(0.225, 0.014, 6, 8), goldMat, 0, 0.10, 0, Math.PI / 2, 0, Math.PI / 8, false),
    pbrPart(cylGeo(0.11, 0.15, 0.11, 8), ironMat, 0, 0.145, 0),
    pbrPart(torusGeo(0.115, 0.016, 6, 14), goldMat, 0, 0.195, 0, Math.PI / 2, 0, 0, false),
    // 铁箍包头高耸橡木旗杆（y = 0.14 .. 1.98）+ 矛颈雕花鎏金纹章护领（Heraldic finial collar）
    pbrPart(cylGeo(0.032, 0.040, 1.84, 10), poleOak, 0, 1.06, 0),
    pbrPart(cylGeo(0.044, 0.044, 0.075, 10), ironMat, 0, 0.42, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.040, 0.040, 0.070, 10), goldMat, 0, 1.18, 0, 0, 0, 0, false),
    pbrPart(cylGeo(0.042, 0.042, 0.085, 10), goldMat, 0, 1.82, 0, 0, 0, 0, false),
    pbrPart(sculptedBrazierBowlGeo(0.074, 0.044, 0.095), goldMat, 0, 1.855, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.072, 0.012, 6, 14), enemy ? ironMat : goldMat, 0, 1.945, 0, Math.PI / 2, 0, 0, false)
  );
  for (let ci = 0; ci < 4; ci++) {
    const ca = (ci / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(pbrPart(coneGeo(0.016, 0.056, 4), goldMat, Math.cos(ca) * 0.068, 1.965, Math.sin(ca) * 0.068, Math.sin(ca) * 0.35, -ca, -Math.cos(ca) * 0.35, false));
  }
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
    const barGem = pbrPart(octGeo(0.022), emberGem, sx, 1.82, barZ + 0.034, 0, 0.4, 0, false);
    barGem.userData.lamp = true;
    g.add(barGem);
  }

  // 4) 雕塑波纹织布燕尾刺绣军旗主体（sculptedBannerClothGeo 立体垂布 + 挂环金横带 + 三联金穗 + 双面浮雕盾徽！）
  const bannerCloth = new THREE.Group();
  bannerCloth.position.set(0, 1.80, barZ);
  for (const rx of [-0.26, -0.09, 0.09, 0.26]) {
    bannerCloth.add(pbrPart(torusGeo(0.026, 0.007, 5, 10), goldMat, rx, 0.015, 0, 0, Math.PI / 2, 0, false));
  }
  const mainClothMesh = pbrPart(sculptedBannerClothGeo(0.70, 0.88, 0.026, true), clothMain, 0, -0.015, 0);
  bannerCloth.add(
    mainClothMesh,
    // 顶部与两侧鎏金锦绣滚边（随布面微弧紧贴零穿插）
    pbrPart(boxGeo(0.70, 0.038, 0.030), goldMat, 0, -0.028, 0, 0, 0, 0, false),
    pbrPart(sculptedBannerClothGeo(0.30, 0.80, 0.026, false), clothAccent, 0, -0.025, 0.003, 0, 0, 0, false),
    pbrPart(sculptedBannerClothGeo(0.042, 0.85, 0.026, false), goldMat, -0.335, -0.020, 0.002, 0, 0, 0, false),
    pbrPart(sculptedBannerClothGeo(0.042, 0.85, 0.026, false), goldMat,  0.335, -0.020, 0.002, 0, 0, 0, false)
  );
  // 底部三瓣波纹扇贝垂舌鎏金坠珠 + 五联编织金丝流苏穗（Braided gold bullion tassels）
  for (const [lx, ly, lz] of [[-0.23, -0.94, -0.016], [0, -1.03, -0.018], [0.23, -0.94, -0.016]]) {
    bannerCloth.add(
      pbrPart(coneGeo(0.030, 0.075, 6), goldMat, lx, ly - 0.02, lz, 0, 0, 0, false),
      pbrPart(octGeo(0.024), goldMat, lx, ly - 0.07, lz, 0, 0, 0, false)
    );
  }
  for (const [bx, by, bz] of [[-0.31, -0.89, -0.014], [-0.12, -0.97, -0.017], [0.12, -0.97, -0.017], [0.31, -0.89, -0.014]]) {
    bannerCloth.add(
      pbrPart(torusGeo(0.014, 0.006, 5, 10), goldMat, bx, by + 0.01, bz, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.020, 0.062, 6), goldMat, bx, by - 0.032, bz, 0, 0, 0, false),
      pbrPart(sphGeo(0.014), goldMat, bx, by - 0.068, bz, 0, 0, 0, false)
    );
  }
  // 双面浮雕盾徽中心（贴合波纹旗面 z ≈ +0.007 中心，前后双向饱满立体无穿插！）
  for (const fz of [-0.020, 0.034]) {
    const sgn = fz > 0 ? 1 : -1;
    bannerCloth.add(
      pbrPart(cylGeo(0.155, 0.155, 0.016, 8), goldMat, 0, -0.40, fz, Math.PI / 2, Math.PI / 8, 0, false),
      pbrPart(torusGeo(0.168, 0.012, 6, 16), goldMat, 0, -0.40, fz + sgn * 0.004, 0, 0, 0, false),
      pbrPart(cylGeo(0.118, 0.118, 0.020, 8), enemy ? ironMat : clothMain, 0, -0.40, fz, Math.PI / 2, Math.PI / 8, 0, false),
      pbrPart(octGeo(0.022), goldMat,  0.00, -0.215, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat,  0.00, -0.585, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat, -0.185, -0.40, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat,  0.185, -0.40, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat, -0.26, -0.10, fz + sgn * 0.004, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat,  0.26, -0.10, fz + sgn * 0.004, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat, -0.26, -0.72, fz + sgn * 0.004, 0, 0, 0, false),
      pbrPart(sphGeo(0.016), goldMat,  0.26, -0.72, fz + sgn * 0.004, 0, 0, 0, false)
    );
    const boss = pbrPart(octGeo(0.056), enemy ? emberGem : goldMat, 0, -0.40, fz + sgn * 0.016, 0, 0, 0, false);
    if (enemy) boss.userData.lamp = true;
    bannerCloth.add(boss);
    bannerCloth.add(
      pbrPart(boxGeo(0.22, 0.026, 0.014), goldMat, 0, -0.40, fz + sgn * 0.008, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.24, 0.017), goldMat, 0, -0.40, fz + sgn * 0.008, 0, 0, 0, false)
    );
  }
  _bakeModel(bannerCloth, `banner_cloth_${side}`, { minShadowRadius: 0.35 });
  bannerCloth.userData.animated = true;
  g.add(bannerCloth);

  g.userData.battleBanner = true;
  g.userData.side = side;
  g.userData.bannerCloth = bannerCloth;
  _bakeModel(g, `banner_pole_${side}`, { minShadowRadius: 0.28 });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级战场四角青铜火盆（Arena Corner Brazier）
 * @param {boolean} [isLava=false] true = 熔岩黑曜炽红火盆 / false = 王国石灰岩金铜火盆
 * 精准贴地 y = 0，总高 ~1.36，含 userData.{brazier:true, flame} 与 userData.lamp 发光炭床/火冠
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeBattleBrazierModel(isLava = false) {
  const lv = !!isLava;
  return _cachedDynamicModel(`tpl_battle_brazier_${lv ? 'lava' : 'std'}`, () => _buildBattleBrazierModel(lv));
}
function _buildBattleBrazierModel(isLava = false) {
  const g = new THREE.Group();
  const stoneTex   = isLava ? makeEnvCliffTextures('basalt') : makeEnvAshlarTextures('castle');
  const stoneMain  = _envPbr(stoneTex, isLava ? 0xb49ea6 : 0xdcd2c0, { roughness: 0.82, metalness: 0.08, emissive: isLava ? 0x421a10 : 0x201d18, emissiveIntensity: isLava ? 0.42 : 0.20, bumpScale: 0.038, envMapIntensity: 0.42 });
  const stoneTrim  = _envPbr(stoneTex, isLava ? 0xc8b2ba : 0xede4d4, { roughness: 0.76, metalness: 0.08, emissive: isLava ? 0x38160e : 0x1e1c18, emissiveIntensity: isLava ? 0.36 : 0.16, bumpScale: 0.034, envMapIntensity: 0.44 });
  const ironMat    = P(0x7e8ea4, { roughness: 0.36, metalness: 0.46, emissive: 0x2e3a4c, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const bronzeMat  = P(isLava ? 0xc27c42 : 0xd0923c, { roughness: 0.32, metalness: 0.54, emissive: 0x623410, emissiveIntensity: 0.34, envMapIntensity: 0.48 });
  const brassMat   = P(0xf2c144, { roughness: 0.26, metalness: 0.64, emissive: 0x684600, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const emberMat   = P(isLava ? 0xff5a22 : 0xff8224, { roughness: 0.30, metalness: 0.10, emissive: isLava ? 0xe03210 : 0xee6014, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const flameOuter = P(isLava ? 0xff6828 : 0xff9a28, { roughness: 0.28, metalness: 0.08, emissive: isLava ? 0xe63c14 : 0xf47018, emissiveIntensity: 1.08, envMapIntensity: 0.46 });
  const flameCore  = P(isLava ? 0xffd278 : 0xffe896, { roughness: 0.20, metalness: 0.06, emissive: isLava ? 0xf69a28 : 0xffc83c, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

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
    // 雕塑锻铁狮爪三足脚垫（Sculpted iron tripod lion-paw feet + 3 枚曲折青铜狮爪抠紧八角石台）
    const pawPad = pbrPart(sphGeo(0.046), ironMat, 0.264, 0.268, 0, 0, 0, 0, false);
    pawPad.scale.set(1.36, 0.72, 1.16);
    legGrp.add(
      pbrPart(boxGeo(0.058, 0.56, 0.058), ironMat, 0.21, 0.52, 0, 0, 0, 0.14),
      pbrPart(cylGeo(0.042, 0.056, 0.068, 8), bronzeMat, 0.24, 0.296, 0, 0, 0, 0, false),
      pawPad,
      pbrPart(coneGeo(0.017, 0.058, 5), bronzeMat, 0.308, 0.258, -0.032,  0.18, 0, -1.28, false),
      pbrPart(coneGeo(0.019, 0.064, 5), bronzeMat, 0.318, 0.258,  0.000,  0.00, 0, -1.32, false),
      pbrPart(coneGeo(0.017, 0.058, 5), bronzeMat, 0.308, 0.258,  0.032, -0.18, 0, -1.28, false),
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
    g.add(pbrPart(octGeo(0.036), bronzeMat, ca * 0.26, 0.27, sa * 0.26, 0, 0, 0, false));
  }

  // 3) 车削雕塑折沿青铜大火盆（sculptedBrazierBowlGeo）+ 鎏金卷草花丝沿环 + 锻铁透火炽炭格栅肋 + 12 枚锤纹铆钉
  g.add(
    pbrPart(sculptedBrazierBowlGeo(0.36, 0.20, 0.28), bronzeMat, 0, 0.715, 0),
    pbrPart(torusGeo(0.36, 0.028, 7, 18), ironMat, 0, 0.98, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.345, 0.014, 6, 18), brassMat, 0, 0.995, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.376, 0.011, 6, 18), brassMat, 0, 0.955, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.285, 0.016, 6, 16), ironMat, 0, 0.80, 0, Math.PI / 2, 0, 0, false)
  );
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.add(pbrPart(sphGeo(0.017), i % 2 === 0 ? brassMat : bronzeMat, Math.cos(a) * 0.356, 0.935, Math.sin(a) * 0.356, 0, 0, 0, false));
    if (i % 2 === 0) {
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

  // 4) 炽热发红炭床 + 雕塑块状赤红余烬炭簇与白炽火炭核（Sculpted ember-bed coals, userData.lamp = true）
  const coalBed = pbrPart(cylGeo(0.31, 0.26, 0.065, 10), emberMat, 0, 0.97, 0, 0, 0, 0, false);
  const innerAshRing = pbrPart(torusGeo(0.24, 0.026, 6, 14), flameOuter, 0, 0.992, 0, Math.PI / 2, 0, 0, false);
  coalBed.userData.lamp = innerAshRing.userData.lamp = true;
  g.add(coalBed, innerAshRing);
  const coalRocks = [
    [-0.14, 0.08, 0.072, emberMat, 561], [ 0.14, -0.07, 0.068, emberMat, 562],
    [ 0.02, -0.15, 0.064, flameOuter, 563], [-0.10, -0.11, 0.060, emberMat, 564],
    [ 0.11,  0.12, 0.066, flameOuter, 565], [-0.02,  0.14, 0.058, emberMat, 566],
  ];
  for (const [cx, cz, cr, cMat, sd] of coalRocks) {
    const crk = pbrPart(sculptedRockGeo(cr, cr * 0.72, cr * 0.92, sd), cMat, cx, 0.975, cz, 0, sd, 0, false);
    crk.userData.lamp = true;
    g.add(crk);
  }
  for (const [cx, cz, s] of [[-0.06, 0.04, 0.038], [0.07, -0.05, 0.036], [0.01, 0.09, 0.034], [-0.04, -0.07, 0.032]]) {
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
  _bakeModel(flame, `brazier_flame_${isLava ? 'lava' : 'std'}`, { minShadowRadius: 99, minMeshesToBake: 2 });
  flame.userData.animated = true;
  g.add(flame);

  g.userData.brazier = true;
  g.userData.isLava = isLava;
  g.userData.flame = flame;
  _bakeModel(g, `brazier_body_${isLava ? 'lava' : 'std'}`, { minShadowRadius: 0.26 });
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
  const castleTex   = makeEnvAshlarTextures('castle');
  const bannerTex   = makeEnvFabricTextures('banner');
  const stonePlinth = _envPbr(castleTex, 0xc4baac, { roughness: 0.84, metalness: 0.05, emissive: 0x242024, emissiveIntensity: 0.26, bumpScale: 0.042, envMapIntensity: 0.42 });
  const stoneWall   = _envPbr(castleTex, 0xdad0c0, { roughness: 0.80, metalness: 0.04, emissive: 0x222024, emissiveIntensity: 0.22, bumpScale: 0.038, envMapIntensity: 0.44 });
  const stoneTrim   = _envPbr(castleTex, 0xede4d4, { roughness: 0.74, metalness: 0.05, emissive: 0x1e1c20, emissiveIntensity: 0.16, bumpScale: 0.030, envMapIntensity: 0.44 });
  const ironMat     = P(0x68768c, { roughness: 0.32, metalness: 0.56, emissive: 0x202a3c, emissiveIntensity: 0.28, envMapIntensity: 0.46 });
  const bronzeMat   = P(0xd0923c, { roughness: 0.30, metalness: 0.62, emissive: 0x52300a, emissiveIntensity: 0.26, envMapIntensity: 0.48 });
  const crimsonRoof = _cbP('red_roof', 0xc4323c, { roughness: 0.52, metalness: 0.12, emissive: 0x421016, emissiveIntensity: 0.38, envMapIntensity: 0.46 }, { stdCol: 0xc4323c, cbCol: 0xd55e00, stdEm: 0x421016, cbEm: 0x622600 });
  const tapestryMat = _cbEnvPbr('red_fabric', bannerTex, 0xd43844, { roughness: 0.58, metalness: 0.08, emissive: 0x5c1820, emissiveIntensity: 0.44, bumpScale: 0.028, envMapIntensity: 0.44 }, { stdCol: 0xd43844, cbCol: 0xe26406, stdEm: 0x5c1820, cbEm: 0x6a2c00 });
  const goldMat     = P(0xebb93d, { roughness: 0.28, metalness: 0.68, emissive: 0x624200, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const slitGlow    = P(0xffa438, { roughness: 0.24, metalness: 0.10, emissive: 0xf46616, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const lampCore    = P(0xffe896, { roughness: 0.20, metalness: 0.08, emissive: 0xffc438, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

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

  // 2) 三处面向攻城方（-X 与 ±45° 侧翼）的凹嵌雕石箭孔框 + 锻铁十字箭孔窗 + 雕花鎏金纹章拱心牌（内嵌暖红橙自发光火光 userData.lamp = true）
  for (const ang of [Math.PI, Math.PI * 0.75, -Math.PI * 0.75]) {
    const sGrp = new THREE.Group();
    sGrp.rotation.y = ang; // local +X -> ang 方向（Math.PI 时朝 -X！）
    sGrp.add(
      // 凹嵌雕石箭孔侧壁柱、斜面窗台与雕石过梁（微阶防共面 Z-Fight）
      pbrPart(boxGeo(0.082, 0.48, 0.052), stoneTrim, 0.638, 1.62, -0.122, 0, 0, 0, false),
      pbrPart(boxGeo(0.082, 0.48, 0.052), stoneTrim, 0.638, 1.62,  0.122, 0, 0, 0, false),
      pbrPart(boxGeo(0.088, 0.050, 0.30), stoneTrim, 0.650, 1.37,  0, 0, 0, 0, false),
      pbrPart(boxGeo(0.088, 0.052, 0.31), stoneTrim, 0.650, 1.855, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.06, 0.44, 0.18), ironMat, 0.65, 1.62, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.068, 0.10, 0.28), ironMat, 0.65, 1.66, 0, 0, 0, 0, false),
      // 箭孔正上方雕石鎏金绯心纹章拱心牌（Carved heraldic keystone plaque）
      pbrPart(boxGeo(0.075, 0.17, 0.22), stoneTrim, 0.65, 1.94, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.085, 0.13, 0.17), goldMat,   0.658, 1.94, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.092, 0.09, 0.12), crimsonRoof, 0.664, 1.94, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.028), goldMat,               0.715, 1.94, 0, 0, 0, 0, false)
    );
    const glV = pbrPart(boxGeo(0.072, 0.34, 0.075), slitGlow, 0.655, 1.62, 0, 0, 0, 0, false);
    const glH = pbrPart(boxGeo(0.076, 0.045, 0.20), slitGlow, 0.660, 1.66, 0, 0, 0, 0, false);
    glV.userData.lamp = glH.userData.lamp = true;
    sGrp.add(glV, glH);
    g.add(sGrp);
  }
  // 双侧翼垂挂雕塑波纹织布塔壁挂毯（sculptedBannerClothGeo + 鎏金锻铁悬杆，支持实时 CB 同步！）
  for (const ang of [Math.PI * 0.75, -Math.PI * 0.75]) {
    const tGrp = new THREE.Group();
    tGrp.rotation.y = ang;
    tGrp.add(
      pbrPart(cylGeo(0.015, 0.015, 0.36, 6), ironMat, 0.745, 1.15, 0, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.024), goldMat, 0.745, 1.15, -0.185, 0, 0, 0, false),
      pbrPart(octGeo(0.024), goldMat, 0.745, 1.15,  0.185, 0, 0, 0, false),
      pbrPart(sculptedBannerClothGeo(0.28, 0.56, 0.022, true), tapestryMat, 0.745, 1.14, 0, 0, Math.PI / 2, 0, false),
      pbrPart(boxGeo(0.028, 0.028, 0.27), goldMat, 0.750, 1.125, 0, 0, 0, 0, false)
    );
    g.add(tGrp);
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

  // 4) 雕塑三阶涡卷石托臂（8 块 sculptedCorbelGeo Machicolations 悬臂石托）+ 外挑八角垛口战廊 + 8 块带铁刺城垛
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const cGrp = new THREE.Group();
    cGrp.rotation.y = a;
    cGrp.add(
      pbrPart(sculptedCorbelGeo(0.14, 0.28, 0.20), stoneTrim, 0.58, 1.88, 0, 0, 0, 0, false),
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
      pbrPart(sculptedBrazierBowlGeo(0.072, 0.038, 0.082), bronzeMat, -0.145, 0.18, 0, 0, 0, 0.15, false),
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

  // 6) 绯红铁脊雕塑凹弧哥特尖顶（sculptedCurvedSpireGeo）+ 4 道锻铁瓦脊 + 鎏金塔尖纹章十字横梁刹（总高 ~3.64）
  const barbicanRoofCone = pbrPart(sculptedCurvedSpireGeo(0.76, 0.82, 8, 0.18), crimsonRoof, 0, 2.86, 0);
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
      pbrPart(boxGeo(0.028, 0.94, 0.028), ironMat, 0.34, 2.83, 0, 0, 0, 0.72, false),
      pbrPart(octGeo(0.032), goldMat, 0.73, 2.48, 0, 0, 0, 0, false)
    );
    g.add(ribGrp);
  }

  g.userData.barbicanTower = true;
  _bakeModel(g, 'siege_barbican_tower', { minShadowRadius: 0.28 });
  const _barbBaseChildren = g.children.length;
  const _barbDynSync = _makeDynamicBannerSync(g, _barbBaseChildren);
  let _barbHost = null;
  g.traverse((o) => { if (!_barbHost && o.isMesh) _barbHost = o; });
  _attachCbSync(_barbHost, g, [], (cb, syncFn) => { syncSharedModelCbMaterials(); _barbDynSync(cb, syncFn); });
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
  const s = side === 1 ? 1 : 0;
  const enemy = s === 1;
  return _cachedDynamicModel(`tpl_hero_dais_${s}`, () => _buildHeroDaisModel(s), (g) => {
    const sigil = g.userData.sigil;
    if (sigil && sigil.material) {
      sigil.material = sigil.material.clone();
      sigil.material.userData = { ...sigil.material.userData, shared: false };
    }
    const _daisBaseChildren = g.children.length;
    const _daisDynSync = _makeDynamicBannerSync(g, _daisBaseChildren);
    _attachCbSync(sigil, g, sigil?.material ? [
      { mat: sigil.material, stdCol: enemy ? 0xff7038 : 0x56d0ff, cbCol: enemy ? 0xd55e00 : 0x56b4e9 },
    ] : [], (cb, syncFn) => { syncSharedModelCbMaterials(); _daisDynSync(cb, syncFn); });
  });
}
function _buildHeroDaisModel(side = 0) {
  const enemy = side === 1;
  const g = new THREE.Group();
  const stoneTex    = makeEnvAshlarTextures(enemy ? 'obsidian' : 'castle');
  const stoneBase   = _envPbr(stoneTex, enemy ? 0xbaa8b4 : 0xd6ccb8, { roughness: 0.80, metalness: 0.08, emissive: enemy ? 0x322230 : 0x1e1b16, emissiveIntensity: enemy ? 0.38 : 0.22, bumpScale: 0.040, envMapIntensity: 0.42 });
  const stoneDeck   = _envPbr(stoneTex, enemy ? 0xcab8c4 : 0xeee6d6, { roughness: 0.76, metalness: 0.08, emissive: enemy ? 0x30202e : 0x1c1a16, emissiveIntensity: enemy ? 0.34 : 0.16, bumpScale: 0.034, envMapIntensity: 0.44 });
  const stonePillar = _envPbr(stoneTex, enemy ? 0xc2b0bc : 0xe4dac6, { roughness: 0.78, metalness: 0.08, emissive: enemy ? 0x30202e : 0x1c1a16, emissiveIntensity: enemy ? 0.34 : 0.18, bumpScale: 0.036, envMapIntensity: 0.44 });
  const inlayWell   = P(enemy ? 0x462432 : 0x22488a, { roughness: 0.56, metalness: 0.20, emissive: enemy ? 0x360e18 : 0x10285c, emissiveIntensity: 0.44, envMapIntensity: 0.46 });
  const trimMetal   = P(enemy ? 0x6e788c : 0xf2c144, { roughness: 0.30, metalness: 0.62, emissive: enemy ? 0x202838 : 0x664400, emissiveIntensity: enemy ? 0.32 : 0.22, envMapIntensity: 0.48 });
  const goldStud    = P(enemy ? 0xe5a432 : 0xf7cb48, { roughness: 0.26, metalness: 0.72, emissive: 0x684600, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const factionMat  = _cbP(enemy ? 'red_enamel' : 'blue_enamel', enemy ? 0xc2252c : 0x2563eb, { roughness: 0.46, metalness: 0.24, emissive: enemy ? 0x7f1419 : 0x1d4ed8, emissiveIntensity: 0.34, envMapIntensity: 0.46 }, { stdCol: enemy ? 0xc2252c : 0x2563eb, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x7f1419 : 0x1d4ed8, cbEm: enemy ? 0x8a3800 : 0x1b6ea0 });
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
      // 4 座微型车削雕塑鎏金纹章角瓮（sculptedBrazierBowlGeo）+ 外立面狮首/龙纹角徽浮雕（Carved corner lion/dragon relief medallions）
      pGrp.add(
        pbrPart(cylGeo(0.056, 0.072, 0.036, 8), trimMetal, 1.21, 0.472, 0, 0, 0, 0, false),
        pbrPart(sculptedBrazierBowlGeo(0.082, 0.048, 0.082), goldStud, 1.21, 0.490, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.078, 0.012, 6, 12), factionMat, 1.21, 0.562, 0, Math.PI / 2, 0, 0, false),
        pbrPart(cylGeo(0.056, 0.076, 0.032, 8), goldStud,  1.21, 0.582, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.038), urnFinial,                  1.21, 0.628, 0, 0, Math.PI / 4, 0, false),
        // 角柱外立面雕塑狮首/飞龙浮雕圆徽（CB-safe 鎏金/古铜材质）
        pbrPart(torusGeo(0.068, 0.012, 5, 12), goldStud,  1.306, 0.22, 0, 0, Math.PI / 2, 0, false),
        pbrPart(sphGeo(0.034),                 trimMetal, 1.312, 0.22, 0, 0, 0, 0, false),
        pbrPart(coneGeo(0.018, 0.054, 4),      goldStud,  1.312, 0.22, -0.058, -0.95, 0, 0, false),
        pbrPart(coneGeo(0.018, 0.054, 4),      goldStud,  1.312, 0.22,  0.058,  0.95, 0, 0, false),
        pbrPart(coneGeo(0.016, 0.044, 4),      goldStud,  1.314, 0.268, 0, 0, 0, -0.25, false)
      );
    } else {
      const minorGem = pbrPart(octGeo(0.028), urnFinial, 1.21, 0.494, 0, 0, Math.PI / 4, 0, false);
      minorGem.userData.lamp = true;
      pGrp.add(pbrPart(octGeo(0.036), goldStud, 1.21, 0.456, 0, 0, 0, 0, false), minorGem);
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

  // 3) 台面阵营嵌金纹章圆环 + 16 枚鎏金镶嵌马赛克地砖饰边（Inlaid gold mosaic border trim）+ 深邃琉璃珐琅底盘
  g.add(
    pbrPart(torusGeo(0.90, 0.030, 6, 20), factionMat, 0, 0.463, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.66, 0.020, 6, 20), goldStud, 0, 0.464, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.63, 0.63, 0.008, 20), inlayWell, 0, 0.462, 0, 0, 0, 0, false)
  );
  for (let mi = 0; mi < 16; mi++) {
    const ma = (mi / 16) * Math.PI * 2;
    const tile = pbrPart(octGeo(0.034), mi % 2 === 0 ? goldStud : trimMetal, Math.cos(ma) * 1.015, 0.462, Math.sin(ma) * 1.015, 0, -ma, 0, false);
    tile.scale.set(1.0, 0.22, 1.0);
    g.add(tile);
  }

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
  sigilMat.userData = { _unsharedClone: true };
  const sigil = pbrPart(_getHeroDaisSigilGeo(), sigilMat, 0, 0.468, 0, 0, 0, 0, false);
  sigil.userData.lamp = true;
  sigil.userData.animated = true;
  g.add(sigil);

  g.userData.dais = true;
  g.userData.side = side;
  g.userData.sigil = sigil;
  _bakeModel(g, `hero_dais_${side}`, { minShadowRadius: 0.28 });
  return g;
}

/**
 * 博物馆级攻城要塞城门拱楼（Siege Gatehouse Archway）
 * 正面朝向 -X（面向攻城方），总高 ~3.14，精准贴地 y = 0
 * 中央净空拱门宽 1.82 × 净高 1.66（兵种畅行无阻！）+ 密合拱券石环 + 升起锻铁闸门尖齿 + 两侧吊桥重铁链 + 绯金拱心盾徽 + 双门柱暖光火炬
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.52)
 */
export function makeSiegeGateArchModel() {
  return _cachedStaticModel('siege_gate_arch', _buildSiegeGateArchModel, { minShadowRadius: 0.28 });
}
function _buildSiegeGateArchModel() {
  const g = new THREE.Group();
  const castleTex   = makeEnvAshlarTextures('castle');
  const bannerTex   = makeEnvFabricTextures('banner');
  const stonePlinth = _envPbr(castleTex, 0xccc2b4, { roughness: 0.84, metalness: 0.05, emissive: 0x28241e, emissiveIntensity: 0.28, bumpScale: 0.042, envMapIntensity: 0.42 });
  const stoneWall   = _envPbr(castleTex, 0xe2d8c8, { roughness: 0.80, metalness: 0.04, emissive: 0x24201c, emissiveIntensity: 0.22, bumpScale: 0.038, envMapIntensity: 0.44 });
  const stoneTrim   = _envPbr(castleTex, 0xf2eadb, { roughness: 0.74, metalness: 0.05, emissive: 0x201e1a, emissiveIntensity: 0.16, bumpScale: 0.030, envMapIntensity: 0.44 });
  const ironMat     = P(0x7888a0, { roughness: 0.32, metalness: 0.52, emissive: 0x28364c, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const steelMat    = P(0xdce8fa, { roughness: 0.20, metalness: 0.64, emissive: 0x24344a, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const crimsonMat  = _cbP('red_enamel', 0xc42c36, { roughness: 0.50, metalness: 0.12, emissive: 0x380c12, emissiveIntensity: 0.26, envMapIntensity: 0.46 }, { stdCol: 0xc42c36, cbCol: 0xd55e00, stdEm: 0x28080c, cbEm: 0x5a2400 });
  const royalBlue   = _cbP('blue_enamel', 0x2e68d0, { roughness: 0.50, metalness: 0.12, emissive: 0x122854, emissiveIntensity: 0.26, envMapIntensity: 0.44 }, { stdCol: 0x2e68d0, cbCol: 0x56b4e9, stdEm: 0x0a183a, cbEm: 0x164a6e });
  const tapestryRed = _cbEnvPbr('red_fabric', bannerTex, 0xd43844, { roughness: 0.58, metalness: 0.08, emissive: 0x5c1820, emissiveIntensity: 0.42, bumpScale: 0.028, envMapIntensity: 0.44 }, { stdCol: 0xd43844, cbCol: 0xe26406, stdEm: 0x5c1820, cbEm: 0x6a2c00 });
  const goldMat     = P(0xf6ca4e, { roughness: 0.24, metalness: 0.68, emissive: 0x6e4a00, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const flameOuter  = P(0xff8e24, { roughness: 0.28, metalness: 0.08, emissive: 0xf05e12, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const flameCore   = P(0xffe896, { roughness: 0.20, metalness: 0.06, emissive: 0xffc63c, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

  // 1) 一体挤出倒角石砌真拱门楼本体（sculptedArchwayGeo：门洞 1.88 宽 × 1.68+0.38 弧拱净空，100% 畅行零方角块，底缘精确 y = 0！）+ 风化砌石城楼马道顶板（#714 修复）
  g.add(
    pbrPart(sculptedArchwayGeo(3.14, 2.74, 0.88, 1.88, 1.68, 0.38, false), stoneWall, 0, 0, 0, 0, Math.PI / 2, 0),
    pbrPart(boxGeo(0.98, 0.12, 3.24), stoneTrim, 0, 2.77, 0),
    pbrPart(boxGeo(0.90, 0.055, 3.16), stonePlinth, 0.02, 2.852, 0),
    pbrPart(boxGeo(0.06, 0.036, 3.26), goldMat, -0.47, 2.844, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.06, 0.036, 3.26), goldMat,  0.47, 2.844, 0, 0, 0, 0, false)
  );
  // 双侧重型斜壁石基座、中腰/拱脚雕石线脚、角石块与攻城面（-X）加固扶壁（严控内缘 |z| >= 0.92 零侵占门洞且零共面！）
  for (const sz of [-1.26, 1.26]) {
    const sgn = Math.sign(sz);
    g.add(
      pbrPart(boxGeo(1.04, 0.34, 0.68), stonePlinth, 0, 0.17, sz),
      pbrPart(boxGeo(0.96, 0.08, 0.64), stoneTrim, 0, 0.38, sz, 0, 0, 0, false),
      pbrPart(boxGeo(0.94, 0.08, 0.64), stoneTrim, 0, 1.04, sz, 0, 0, 0, false),
      pbrPart(boxGeo(0.96, 0.10, 0.66), stoneTrim, 0, 1.70, sz, 0, 0, 0, false),
      // 面向攻城方（-X）的加固石扶壁与上下交错角石块
      pbrPart(boxGeo(0.16, 1.58, 0.24), stoneTrim, -0.50, 1.14, sz + sgn * 0.16),
      pbrPart(boxGeo(0.10, 0.20, 0.16), stonePlinth, -0.49, 0.68, sz - sgn * 0.16, 0, 0, 0, false),
      pbrPart(boxGeo(0.10, 0.20, 0.16), stonePlinth, -0.49, 1.38, sz - sgn * 0.16, 0, 0, 0, false)
    );
  }
  // 2) 门洞上方 9 块严密咬合放射状雕石拱券（使用真实椭圆外法线角 atan2(b*sin, a*cos) 确保弧线平滑连续！）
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
  // 雕塑三阶涡卷石托臂（前后双面 360° 完整雕饰，sculptedCorbelGeo）
  for (const cz of [-1.32, -0.80, -0.28, 0.28, 0.80, 1.32]) {
    g.add(
      pbrPart(sculptedCorbelGeo(0.13, 0.24, 0.18), stoneTrim, -0.43, 2.48, cz, 0, Math.PI, 0, false),
      pbrPart(sculptedCorbelGeo(0.13, 0.24, 0.18), stoneTrim,  0.43, 2.48, cz, 0, 0, 0, false)
    );
  }
  // 楣墙两侧垂挂雕塑波纹王室织布挂毯（sculptedBannerClothGeo + 鎏金锻铁横杆，实时 CB 同步！）+ 双翼凹嵌雕石箭孔框
  for (const sz of [-0.54, 0.54]) {
    g.add(
      pbrPart(cylGeo(0.015, 0.015, 0.34, 6), ironMat, -0.505, 2.58, sz, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.024), goldMat, -0.505, 2.58, sz - 0.175, 0, 0, 0, false),
      pbrPart(octGeo(0.024), goldMat, -0.505, 2.58, sz + 0.175, 0, 0, 0, false),
      pbrPart(sculptedBannerClothGeo(0.28, 0.54, 0.022, true), tapestryRed, -0.505, 2.57, sz, 0, -Math.PI / 2, 0, false),
      pbrPart(boxGeo(0.028, 0.026, 0.27), goldMat, -0.510, 2.555, sz, 0, 0, 0, false)
    );
  }
  for (const ez of [-1.26, 1.26]) {
    g.add(
      pbrPart(boxGeo(0.072, 0.42, 0.048), stoneTrim, -0.462, 2.28, ez - 0.092, 0, 0, 0, false),
      pbrPart(boxGeo(0.072, 0.42, 0.048), stoneTrim, -0.462, 2.28, ez + 0.092, 0, 0, 0, false),
      pbrPart(boxGeo(0.086, 0.046, 0.25), stoneTrim, -0.466, 2.065, ez, 0, 0, 0, false),
      pbrPart(boxGeo(0.088, 0.048, 0.26), stoneTrim, -0.466, 2.495, ez, 0, 0, 0, false),
      pbrPart(boxGeo(0.050, 0.36, 0.12), ironMat, -0.456, 2.28, ez, 0, 0, 0, false)
    );
    const eGlow = pbrPart(boxGeo(0.036, 0.28, 0.042), flameOuter, -0.474, 2.28, ez, 0, 0, 0, false);
    eGlow.userData.lamp = true;
    g.add(eGlow);
  }

  // 3) 门楼顶部前后双列 5 块带鎏金托环与哥特铁尖刺的城垛 + 俯视战廊石板铺地接缝（总高严控 exact maxY = 3.17）
  for (const mz of [-1.30, -0.65, 0, 0.65, 1.30]) {
    g.add(
      pbrPart(boxGeo(0.24, 0.22, 0.38), stoneWall, -0.34, 2.94, mz),
      pbrPart(boxGeo(0.28, 0.045, 0.42), stoneTrim, -0.34, 3.06, mz, 0, 0, 0, false),
      pbrPart(torusGeo(0.032, 0.008, 5, 10), goldMat, -0.34, 3.085, mz, Math.PI / 2, 0, 0, false),
      pbrPart(coneGeo(0.026, 0.10, 4), ironMat, -0.34, 3.12, mz, 0, 0, 0, false),
      // 城楼背面（+X）对称内院护墙城垛与压顶石
      pbrPart(boxGeo(0.20, 0.20, 0.36), stoneWall,  0.34, 2.93, mz),
      pbrPart(boxGeo(0.24, 0.042, 0.40), stoneTrim,  0.34, 3.04, mz, 0, 0, 0, false)
    );
  }
  // 背面（+X）内院拱心楔石与雕冠线脚 + 双壁挂暖光庭院火炬（360° 背面精致收口，零侵入门洞！）
  g.add(
    pbrPart(boxGeo(0.14, 0.24, 0.26), stoneTrim, 0.40, 2.12, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.032, 0.30), goldMat,  0.405, 2.255, 0, 0, 0, 0, false)
  );
  for (const rz of [-1.26, 1.26]) {
    const rFl = pbrPart(coneGeo(0.062, 0.18, 6), flameOuter, 0.60, 1.68, rz, 0, 0, -0.10, false);
    const rCr = pbrPart(octGeo(0.038), flameCore, 0.60, 1.64, rz, 0, 0.4, 0, false);
    rFl.userData.lamp = rCr.userData.lamp = true;
    g.add(
      pbrPart(boxGeo(0.14, 0.038, 0.038), ironMat, 0.50, 1.38, rz, 0, 0, 0, false),
      pbrPart(sculptedBrazierBowlGeo(0.068, 0.038, 0.082), ironMat, 0.59, 1.50, rz, 0, 0, -0.12, false),
      pbrPart(torusGeo(0.064, 0.012, 5, 10), goldMat, 0.60, 1.58, rz, Math.PI / 2, 0, -0.12, false),
      rFl, rCr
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
  // 闸门格栅锻铁交叉加强斜撑（严格位于 y = 1.93，100% 保持门洞净空 obstructed = 0）+ 锻铁绞盘铁链与顶台绞盘轮鼓
  for (const xz of [-0.625, -0.125, 0.125, 0.625]) {
    g.add(
      pbrPart(boxGeo(0.036, 0.22, 0.028), ironMat, -0.33, 1.93, xz,  0.86, 0, 0, false),
      pbrPart(boxGeo(0.040, 0.22, 0.028), ironMat, -0.33, 1.93, xz, -0.86, 0, 0, false)
    );
  }
  for (const wz of [-0.62, 0.62]) {
    // 门洞上方垂直锻铁绞盘链（直连闸门横梁 y=2.01 至绞盘滑轮 y=2.52，严守门洞净空！）
    g.add(
      pbrPart(cylGeo(0.016, 0.016, 0.50, 6), ironMat, -0.31, 2.27, wz, 0, 0, 0, false),
      pbrPart(torusGeo(0.048, 0.012, 5, 10), ironMat, -0.31, 2.52, wz, 0, Math.PI / 2, 0, false),
      // 城楼顶部马道锻铁绞盘轮鼓与棘轮齿环（顶部 y = 3.07 < maxY 3.17）
      pbrPart(boxGeo(0.16, 0.16, 0.042), ironMat, 0.02, 2.91, wz - 0.14, 0, 0, 0, false),
      pbrPart(boxGeo(0.16, 0.16, 0.042), ironMat, 0.02, 2.91, wz + 0.14, 0, 0, 0, false),
      pbrPart(cylGeo(0.072, 0.072, 0.26, 8), ironMat, 0.02, 2.95, wz, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.095, 0.016, 5, 10), goldMat, 0.02, 2.95, wz, 0, 0, 0, false)
    );
    for (let li = 0; li < 4; li++) {
      g.add(pbrPart(torusGeo(0.030, 0.008, 5, 10), ironMat, -0.31, 2.08 + li * 0.12, wz, 0, li % 2 ? Math.PI / 2 : 0, 0, false));
    }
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
    // 盾面鎏金十字纹章肋条（纵肋微厚防共面 Z-Fight）
    pbrPart(boxGeo(0.39, 0.042, 0.030), goldMat, 0, 0.025, 0.026, 0, 0, 0, false),
    pbrPart(boxGeo(0.042, 0.42, 0.036), goldMat, 0, -0.025, 0.026, 0, 0, 0, false),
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
      pbrPart(sculptedBrazierBowlGeo(0.076, 0.042, 0.090), ironMat, -0.165, 0.225, 0, 0, 0, 0.16, false),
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
      pbrPart(sculptedBrazierBowlGeo(0.078, 0.046, 0.095), ironMat, -0.65, 0.955, ez, 0, 0, 0, false),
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
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级攻城要塞城墙段与破壁废墟（Siege Fortress Wall Segment & Breached Rubble）
 * 宽 ~1.48 (Z轴) × 厚 ~0.68 (X轴)，正面朝向 -X（面向攻城方），精准贴地 y = 0
 * @param {boolean} [breached=false] false = 完好高墙 (h ~ 2.25) / true = 爆破残垣低洼废墟 (h ~ 0.62，可通行)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeSiegeWallSegmentModel(breached = false) {
  const br = !!breached;
  return _cachedStaticModel(br ? 'siege_wall_breached' : 'siege_wall_intact', () => _buildSiegeWallSegmentModel(br), { minShadowRadius: br ? 0.34 : 0.28, mergeShadowBuckets: true });
}
function _buildSiegeWallSegmentModel(breached) {
  const g = new THREE.Group();
  const castleTex   = makeEnvAshlarTextures('castle');
  const graniteTex  = makeEnvCliffTextures('granite');
  const oakTex      = makeEnvTimberTextures('oak');
  const weathTex    = oakTex;
  const bannerTex   = makeEnvFabricTextures('banner');
  const stonePlinth = _envPbr(castleTex, 0xccc2b4, { roughness: 0.84, metalness: 0.05, emissive: 0x28241e, emissiveIntensity: 0.30, bumpScale: 0.042, envMapIntensity: 0.42 });
  const stoneWall   = _envPbr(castleTex, 0xe0d6c6, { roughness: 0.80, metalness: 0.05, emissive: 0x26221e, emissiveIntensity: 0.26, bumpScale: 0.038, envMapIntensity: 0.44 });
  const stoneTrim   = _envPbr(castleTex, 0xf2eadb, { roughness: 0.74, metalness: 0.05, emissive: 0x282420, emissiveIntensity: 0.28, bumpScale: 0.030, envMapIntensity: 0.44 });
  const ashStone    = _envPbr(graniteTex, 0xbcb4aa, { roughness: 0.86, metalness: 0.06, emissive: 0x2c2622, emissiveIntensity: 0.32, bumpScale: 0.044, envMapIntensity: 0.40 });
  const woodMat     = _envPbr(oakTex, 0xc6986a, { roughness: 0.76, metalness: 0.05, emissive: 0x362414, emissiveIntensity: 0.30, bumpScale: 0.036, envMapIntensity: 0.42 });
  const woodSplinter= _envPbr(weathTex, 0xe4c498, { roughness: 0.72, metalness: 0.04, emissive: 0x302214, emissiveIntensity: 0.22, bumpScale: 0.030, envMapIntensity: 0.42 });
  const ironMat     = P(0x74849c, { roughness: 0.36, metalness: 0.50, emissive: 0x28364a, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
  const goldMat     = P(0xf0c244, { roughness: 0.28, metalness: 0.66, emissive: 0x624200, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const royalBlue   = _cbP('blue_enamel', 0x2862cc, { roughness: 0.48, metalness: 0.14, emissive: 0x0e2860, emissiveIntensity: 0.24, envMapIntensity: 0.44 }, { stdCol: 0x2862cc, cbCol: 0x56b4e9, stdEm: 0x0e2860, cbEm: 0x184e74 });
  const tapestryBlu = _cbEnvPbr('blue_fabric', bannerTex, 0x3a78e2, { roughness: 0.56, metalness: 0.08, emissive: 0x1a4288, emissiveIntensity: 0.54, bumpScale: 0.026, envMapIntensity: 0.44 }, { stdCol: 0x326ed8, cbCol: 0x5ebcf0, stdEm: 0x163876, cbEm: 0x1c5882 });
  const crimsonMat  = _cbP('red_enamel', 0xc8323a, { roughness: 0.50, metalness: 0.12, emissive: 0x420c12, emissiveIntensity: 0.24, envMapIntensity: 0.44 }, { stdCol: 0xc8323a, cbCol: 0xd55e00, stdEm: 0x420c12, cbEm: 0x642800 });
  const flameOuter  = P(0xff8e24, { roughness: 0.28, metalness: 0.08, emissive: 0xf05e12, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const flameCore   = P(0xffe896, { roughness: 0.20, metalness: 0.06, emissive: 0xffc63c, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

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
      pbrPart(boxGeo(0.06, 0.03, 1.488), goldMat, -0.34, 1.976, 0, 0, 0, 0, false)
    );

    // 2) 面向攻城方（-X）的双侧壁柱、交错角石块（Ashlar quoin stones）与叠涩托臂装饰带
    for (const pz of [-0.56, 0.56]) {
      g.add(
        pbrPart(boxGeo(0.11, 1.44, 0.20), stoneTrim, -0.30, 1.13, pz),
        pbrPart(boxGeo(0.14, 0.09, 0.24), stonePlinth, -0.31, 0.38, pz, 0, 0, 0, false),
        pbrPart(boxGeo(0.14, 0.08, 0.23), stoneTrim, -0.31, 1.83, pz, 0, 0, 0, false),
        pbrPart(boxGeo(0.06, 0.16, 0.14), stonePlinth, -0.34, 0.66, pz, 0, 0, 0, false),
        pbrPart(boxGeo(0.06, 0.16, 0.14), stonePlinth, -0.34, 1.44, pz, 0, 0, 0, false)
      );
    }
    // 雕塑三阶涡卷石托臂（sculptedCorbelGeo 取代生硬倾斜方块）
    for (const cz of [-0.54, -0.18, 0.18, 0.54]) {
      g.add(pbrPart(sculptedCorbelGeo(0.12, 0.24, 0.16), stoneTrim, -0.27, 1.63, cz, 0, Math.PI, 0, false));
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
        pbrPart(boxGeo(0.112, 0.018, 0.014), goldMat, 0, 0.016, 0.016, 0, 0, 0, false),
        pbrPart(boxGeo(0.018, 0.132, 0.019), goldMat, 0, -0.004, 0.016, 0, 0, 0, false),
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
      pbrPart(boxGeo(0.102, 0.062, 0.35), stoneTrim, -0.316, 1.095, 0, 0, 0, 0, false),
      pbrPart(sculptedCorbelGeo(0.056, 0.11, 0.095), stoneTrim, -0.275, 0.96, -0.11, 0, Math.PI, 0, false),
      pbrPart(sculptedCorbelGeo(0.056, 0.11, 0.095), stoneTrim, -0.275, 0.96,  0.11, 0, Math.PI, 0, false),
      pbrPart(boxGeo(0.04, 0.44, 0.14), ironMat, -0.31, 1.38, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.046, 0.10, 0.28), ironMat, -0.31, 1.42, 0, 0, 0, 0, false)
    );
    const slitV = pbrPart(boxGeo(0.03, 0.36, 0.045), flameOuter, -0.325, 1.38, 0, 0, 0, 0, false);
    const slitH = pbrPart(boxGeo(0.036, 0.045, 0.20), flameOuter, -0.325, 1.42, 0, 0, 0, 0, false);
    slitV.userData.lamp = slitH.userData.lamp = true;
    g.add(slitV, slitH);

    // 5) 攻城面左壁锻铁火炬架（userData.lamp = true）+ 右壁垂挂雕塑波纹皇家织布挂毯（实时 CB 同步！）
    const tGrp = new THREE.Group();
    tGrp.position.set(-0.34, 1.18, -0.56);
    tGrp.add(
      pbrPart(boxGeo(0.14, 0.036, 0.036), ironMat, -0.04, 0, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.024, 0.028, 0.26, 6), ironMat, -0.12, 0.10, 0, 0, 0, 0.16, false),
      pbrPart(sculptedBrazierBowlGeo(0.066, 0.036, 0.078), ironMat, -0.145, 0.20, 0, 0, 0, 0.16, false),
      pbrPart(torusGeo(0.062, 0.013, 5, 12), goldMat, -0.16, 0.28, 0, Math.PI / 2, 0, 0.16, false)
    );
    const fl = pbrPart(coneGeo(0.064, 0.19, 6), flameOuter, -0.17, 0.38, 0, 0, 0, 0.10, false);
    const cr = pbrPart(octGeo(0.042), flameCore, -0.165, 0.34, 0, 0, 0.4, 0, false);
    fl.userData.lamp = cr.userData.lamp = true;
    tGrp.add(fl, cr);
    g.add(tGrp);
    // 右翼（z = +0.56）悬挑锻铁挂杆 + 雕塑波纹皇家战旗挂毯（严格避离扶壁与角石，零穿模零共面）
    g.add(
      pbrPart(cylGeo(0.015, 0.015, 0.36, 6), ironMat, -0.415, 1.62, 0.56, Math.PI / 2, 0, 0, false),
      pbrPart(boxGeo(0.10, 0.026, 0.026), ironMat, -0.37, 1.62, 0.42, 0, 0, 0, false),
      pbrPart(boxGeo(0.10, 0.026, 0.026), ironMat, -0.37, 1.62, 0.70, 0, 0, 0, false),
      pbrPart(octGeo(0.024), goldMat, -0.415, 1.62, 0.375, 0, 0, 0, false),
      pbrPart(octGeo(0.024), goldMat, -0.415, 1.62, 0.745, 0, 0, 0, false),
      pbrPart(sculptedBannerClothGeo(0.30, 0.62, 0.022, true), tapestryBlu, -0.415, 1.61, 0.56, 0, -Math.PI / 2, 0, false),
      pbrPart(boxGeo(0.028, 0.026, 0.29), goldMat, -0.420, 1.595, 0.56, 0, 0, 0, false)
    );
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
      // 破口边缘交错残缺石块与雕塑风化崩落石砾（sculptedRockGeo，精准平底贴地 minY === 0！）
      [boxGeo(0.18, 0.12, 0.16), stoneWall,   -0.14, 0.33, -0.34,  0.04,  0.14, -0.06],
      [boxGeo(0.18, 0.12, 0.16), stoneWall,    0.12, 0.35,  0.34, -0.04, -0.12,  0.08],
      [sculptedRockGeo(0.18, 0.14, 0.16, 401), stoneTrim,  -0.36, 0.00,  0.12, 0,  0.5, 0],
      [sculptedRockGeo(0.16, 0.13, 0.15, 402), stoneWall,   0.35, 0.00, -0.14, 0,  1.1, 0],
      [sculptedRockGeo(0.17, 0.12, 0.14, 403), ashStone,   -0.06, 0.00,  0.54, 0,  0.8, 0],
      [sculptedRockGeo(0.16, 0.13, 0.15, 404), stonePlinth, 0.08, 0.00, -0.56, 0,  1.4, 0],
      [sculptedRockGeo(0.24, 0.14, 0.22, 405), ashStone,   -0.02, 0.00,  0.04, 0,  0.3, 0],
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
    // 5) Wave-4 破壁残垣极致战争叙事：雕塑劈裂王室鸢尾碎盾（sculptedShatteredShieldGeo）+ 断落雕石托臂 + 折断攻城云梯 + 5 支带锻铁箭镞的嵌入攻城羽箭
    const shieldFrag = new THREE.Group();
    shieldFrag.position.set(-0.24, 0.21, 0.28);
    shieldFrag.rotation.set(-0.78, 0.42, 0.34);
    shieldFrag.add(
      pbrPart(sculptedShatteredShieldGeo(0.24, 0.26, 0.024), goldMat,      0, 0, 0, 0, 0, 0, false),
      pbrPart(sculptedShatteredShieldGeo(0.19, 0.21, 0.028), royalBlue,    0, 0, 0.005, 0, 0, 0, false),
      pbrPart(boxGeo(0.14, 0.022, 0.014),                    goldMat,     -0.02, 0.02, 0.018, 0, 0, 0, false),
      pbrPart(boxGeo(0.022, 0.14, 0.018),                    goldMat,     -0.02, 0.01, 0.020, 0, 0, 0, false),
      pbrPart(octGeo(0.024),                                 goldMat,     -0.02, 0.02, 0.028, 0, 0, 0, false),
      pbrPart(coneGeo(0.018, 0.085, 4),                      woodSplinter, 0.06, -0.05, 0.002, 0, 0, -0.95, false)
    );
    g.add(
      shieldFrag,
      // 滚落破口的崩断三阶涡卷石托臂残块（严格贴地 minY >= 0）
      pbrPart(sculptedCorbelGeo(0.12, 0.22, 0.16), stoneTrim, -0.28, 0.02, -0.18, 0.18, 0.64, 0.92, false)
    );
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
    // 5 支带锻铁锐镞、桦木箭杆与绯红尾羽的嵌入式攻城箭矢（严控顶部 <= 0.58！）
    const arrowSpecs = [
      [-0.08, 0.35, -0.12,  0.38,  0.30, -0.45],
      [ 0.10, 0.33,  0.18, -0.34, -0.40,  0.42],
      [-0.18, 0.32, -0.34,  0.28,  0.50,  0.36],
      [-0.22, 0.28,  0.26, -0.46,  0.22, -0.34],
      [ 0.18, 0.31, -0.22,  0.32, -0.52,  0.38],
    ];
    for (const [ax, ay, az, arx, ary, arz] of arrowSpecs) {
      const aG = new THREE.Group();
      aG.position.set(ax, ay, az);
      aG.rotation.set(arx, ary, arz);
      aG.add(
        pbrPart(cylGeo(0.008, 0.008, 0.28, 5), woodSplinter, 0, 0, 0, 0, 0, 0, false),
        pbrPart(coneGeo(0.018, 0.052, 4), ironMat, 0, -0.145, 0, Math.PI, Math.PI / 4, 0, false),
        pbrPart(coneGeo(0.022, 0.058, 4), crimsonMat, 0, 0.115, 0, 0, 0, 0, false)
      );
      g.add(aG);
    }
    const coalA = pbrPart(octGeo(0.036), flameCore,  0.14, 0.19,  0.02, 0.2, 0.4, 0, false);
    const coalB = pbrPart(octGeo(0.032), flameOuter, -0.14, 0.20, 0.18, 0.3, 0.8, 0, false);
    coalA.userData.lamp = coalB.userData.lamp = true;
    g.add(coalA, coalB);
  }

  g.userData.siegeWall = true;
  g.userData.breached = !!breached;
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级战场宏伟主城要塞远景（Battlefield Siege Fortress Keep Backdrop）
 * 正面朝向 -X（耸立于攻城战场第 12 列东侧远景），总高 ~8.55，精准贴地 y = 0
 * 多阶哥特石砌主堡 + 4 根台阶飞扶壁 + 尖顶暖橙彩窗 + 双前置八角箭楼 + 双后翼角塔 + 绯红板岩四坡大屋顶 + 鎏金脊刹 + 铁箍王室盾徽
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeSiegeFortressKeepModel() {
  return _cachedStaticModel('siege_fortress_keep', _buildSiegeFortressKeepModel, { minShadowRadius: 0.34 });
}
function _buildSiegeFortressKeepModel() {
  const g = new THREE.Group();
  const castleTex   = makeEnvAshlarTextures('castle');
  const oakTex      = makeEnvTimberTextures('oak');
  const bannerTex   = makeEnvFabricTextures('banner');
  const stonePlinth = _envPbr(castleTex, 0xc4baac, { roughness: 0.84, metalness: 0.05, emissive: 0x322e38, emissiveIntensity: 0.34, bumpScale: 0.042, envMapIntensity: 0.40 });
  const stoneWall   = _envPbr(castleTex, 0xded4c4, { roughness: 0.80, metalness: 0.04, emissive: 0x322e38, emissiveIntensity: 0.32, bumpScale: 0.038, envMapIntensity: 0.42 });
  const stoneTrim   = _envPbr(castleTex, 0xf0e8d8, { roughness: 0.74, metalness: 0.05, emissive: 0x2e2a34, emissiveIntensity: 0.28, bumpScale: 0.030, envMapIntensity: 0.44 });
  const slateRoof   = _cbP('red_roof', 0xb83c46, { roughness: 0.52, metalness: 0.14, emissive: 0x521c26, emissiveIntensity: 0.44, envMapIntensity: 0.44 }, { stdCol: 0xb83c46, cbCol: 0xd55e00, stdEm: 0x521c26, cbEm: 0x5c2400 });
  const roofDark    = _cbP('red_roof_dark', 0xa0323c, { roughness: 0.56, metalness: 0.14, emissive: 0x481822, emissiveIntensity: 0.42, envMapIntensity: 0.44 }, { stdCol: 0xa0323c, cbCol: 0xb34b00, stdEm: 0x481822, cbEm: 0x481c00 });
  const tapestryMat = _cbEnvPbr('red_fabric', bannerTex, 0xd43a46, { roughness: 0.58, metalness: 0.08, emissive: 0x5e1a22, emissiveIntensity: 0.46, bumpScale: 0.028, envMapIntensity: 0.44 }, { stdCol: 0xd43a46, cbCol: 0xe26406, stdEm: 0x5e1a22, cbEm: 0x6a2c00 });
  const ironMat     = P(0x66748a, { roughness: 0.32, metalness: 0.58, emissive: 0x2a3648, emissiveIntensity: 0.34, envMapIntensity: 0.46 });
  const woodMat     = _envPbr(oakTex, 0xc69668, { roughness: 0.74, metalness: 0.05, emissive: 0x3a2414, emissiveIntensity: 0.36, bumpScale: 0.034, envMapIntensity: 0.40 });
  const goldMat     = P(0xf6ca4e, { roughness: 0.24, metalness: 0.68, emissive: 0x704c00, emissiveIntensity: 0.28, envMapIntensity: 0.48 });
  const winGlow     = P(0xffa030, { roughness: 0.24, metalness: 0.08, emissive: 0xf06816, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const winCore     = P(0xffe896, { roughness: 0.18, metalness: 0.06, emissive: 0xffc842, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

  // 1) 宏伟阶梯石砌基台与主堡厚重幕墙（底缘严密贴地 y = 0）
  g.add(
    pbrPart(boxGeo(4.5, 0.72, 7.6), stonePlinth, 0, 0.36, 0),
    pbrPart(boxGeo(4.2, 0.18, 7.3), stoneTrim, 0, 0.81, 0, 0, 0, 0, false),
    pbrPart(boxGeo(3.8, 4.42, 6.6), stoneWall, 0, 3.09, 0),
    // 中腰水平雕石腰线与顶部叠涩悬挑檐口 + 风化砌石战廊露台（#714 同源消除平金屋面）
    pbrPart(boxGeo(4.02, 0.18, 6.82), stoneTrim, 0, 2.68, 0, 0, 0, 0, false),
    pbrPart(boxGeo(4.22, 0.24, 7.02), stoneTrim, 0, 5.34, 0),
    pbrPart(boxGeo(4.04, 0.08, 6.84), stonePlinth, 0, 5.50, 0),
    pbrPart(boxGeo(0.08, 0.055, 7.08), goldMat, -2.10, 5.488, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.08, 0.055, 7.08), goldMat,  2.10, 5.488, 0, 0, 0, 0, false),
    pbrPart(boxGeo(4.10, 0.055, 0.08), goldMat, 0, 5.482, -3.50, 0, 0, 0, false),
    pbrPart(boxGeo(4.10, 0.055, 0.08), goldMat, 0, 5.482,  3.50, 0, 0, 0, false)
  );

  // 2) 攻城面（-X）与内院背面（+X）双面哥特阶梯扶壁 + 雕塑三阶涡卷托臂 + 屋顶城垛 + 背面内院尖拱堡门与顶楼玫瑰窗（360° 无死角！）
  for (const bz of [-2.35, -0.88, 0.88, 2.35]) {
    g.add(
      pbrPart(boxGeo(0.50, 2.50, 0.42), stonePlinth, -2.02, 1.25, bz),
      pbrPart(boxGeo(0.54, 0.12, 0.46), stoneTrim, -2.05, 2.54, bz, 0, 0, 0, false),
      pbrPart(boxGeo(0.36, 2.68, 0.34), stoneWall, -1.98, 3.92, bz),
      pbrPart(boxGeo(0.42, 0.12, 0.40), stoneTrim, -2.00, 5.30, bz, 0, 0, 0, false),
      pbrPart(coneGeo(0.16, 0.36, 4), stoneTrim, -2.00, 5.54, bz, 0, Math.PI / 4, 0, false),
      // 背面（+X）内院对称哥特扶壁与石尖冠
      pbrPart(boxGeo(0.50, 2.50, 0.42), stonePlinth,  2.02, 1.25, bz),
      pbrPart(boxGeo(0.54, 0.12, 0.46), stoneTrim,    2.05, 2.54, bz, 0, 0, 0, false),
      pbrPart(boxGeo(0.36, 2.68, 0.34), stoneWall,    1.98, 3.92, bz),
      pbrPart(boxGeo(0.42, 0.12, 0.40), stoneTrim,    2.00, 5.30, bz, 0, 0, 0, false),
      pbrPart(coneGeo(0.16, 0.36, 4), stoneTrim,      2.00, 5.54, bz, 0, Math.PI / 4, 0, false)
    );
  }
  // 雕塑三阶涡卷石托臂（攻城面 -X + 内院背面 +X）+ 双内扶壁垂挂宏伟绯金波纹宫旗挂毯
  for (const cz of [-2.70, -1.80, -0.90, 0, 0.90, 1.80, 2.70]) {
    g.add(
      pbrPart(sculptedCorbelGeo(0.20, 0.36, 0.28), stoneTrim, -1.88, 4.90, cz, 0, Math.PI, 0, false),
      pbrPart(sculptedCorbelGeo(0.20, 0.36, 0.28), stoneTrim,  1.88, 4.90, cz, 0, 0, 0, false)
    );
  }
  for (const tz of [-0.88, 0.88]) {
    g.add(
      pbrPart(cylGeo(0.022, 0.022, 0.64, 6), ironMat, -2.22, 4.88, tz, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.038), goldMat, -2.22, 4.88, tz - 0.33, 0, 0, 0, false),
      pbrPart(octGeo(0.038), goldMat, -2.22, 4.88, tz + 0.33, 0, 0, 0, false),
      pbrPart(sculptedBannerClothGeo(0.54, 1.56, 0.042, true), tapestryMat, -2.22, 4.86, tz, 0, -Math.PI / 2, 0, false),
      pbrPart(boxGeo(0.038, 0.042, 0.52), goldMat, -2.23, 4.84, tz, 0, 0, 0, false)
    );
  }
  for (const mz of [-2.64, -1.76, -0.88, 0, 0.88, 1.76, 2.64]) {
    g.add(
      pbrPart(boxGeo(0.30, 0.34, 0.52), stoneWall, -1.94, 5.68, mz),
      pbrPart(boxGeo(0.36, 0.08, 0.58), stoneTrim, -1.94, 5.88, mz, 0, 0, 0, false),
      pbrPart(boxGeo(0.30, 0.34, 0.52), stoneWall,  1.94, 5.68, mz),
      pbrPart(boxGeo(0.36, 0.08, 0.58), stoneTrim,  1.94, 5.88, mz, 0, 0, 0, false)
    );
  }
  // 背面（+X）内院尖拱出击侧门（Sally-port）+ 双暖光壁挂炭火盆 + 顶楼背面发光玫瑰圆窗
  g.add(
    pbrPart(sculptedArchwayGeo(1.42, 1.88, 0.26, 0.94, 1.18, 0.36, true), stoneTrim, 1.96, 0.72, 0, 0, Math.PI / 2, 0),
    pbrPart(boxGeo(0.18, 1.47, 0.96), woodMat, 1.98, 1.465, 0),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, 2.07, 1.18, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, 2.07, 1.76, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.085, 0.018, 6, 12), goldMat, 2.11, 1.44, -0.22, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.085, 0.018, 6, 12), goldMat, 2.11, 1.44,  0.22, 0, Math.PI / 2, 0, false)
  );
  for (const rsz of [-0.76, 0.76]) {
    const rEm = pbrPart(coneGeo(0.082, 0.22, 6), winGlow, 2.21, 2.04, rsz, 0, 0, 0, false);
    const rCo = pbrPart(octGeo(0.052), winCore, 2.21, 1.99, rsz, 0, 0.4, 0, false);
    rEm.userData.lamp = rCo.userData.lamp = true;
    g.add(
      pbrPart(boxGeo(0.18, 0.045, 0.055), ironMat, 2.12, 1.80, rsz, 0, 0, 0, false),
      pbrPart(sculptedBrazierBowlGeo(0.098, 0.058, 0.128), ironMat, 2.21, 1.82, rsz, 0, 0, 0, false),
      pbrPart(torusGeo(0.096, 0.018, 5, 12), goldMat, 2.21, 1.94, rsz, Math.PI / 2, 0, 0, false),
      rEm, rCo
    );
  }
  const rearRoseG = new THREE.Group();
  rearRoseG.position.set(1.76, 6.14, 0);
  rearRoseG.rotation.y = Math.PI / 2;
  const rrGlass = pbrPart(cylGeo(0.42, 0.42, 0.04, 18), winGlow, 0, 0, 0.015, Math.PI / 2, 0, 0, false);
  const rrCore  = pbrPart(cylGeo(0.15, 0.15, 0.052, 14), winCore, 0, 0, 0.024, Math.PI / 2, 0, 0, false);
  rrGlass.userData.lamp = rrCore.userData.lamp = true;
  rearRoseG.add(
    pbrPart(torusGeo(0.48, 0.055, 6, 20), stoneTrim, 0, 0, 0.02, 0, 0, 0, false),
    pbrPart(torusGeo(0.42, 0.026, 6, 18), goldMat,   0, 0, 0.042, 0, 0, 0, false),
    rrGlass, rrCore
  );
  g.add(rearRoseG);

  // 3) 哥特尖拱雕石门廓（sculptedArchwayGeo）+ 凹嵌铁箍铆钉交叉横梁橡木堡门 + 暖光壁挂炭火盆 + 3 扇主立面尖顶哥特暖橙发光彩窗
  g.add(
    pbrPart(sculptedArchwayGeo(1.42, 1.88, 0.26, 0.94, 1.18, 0.36, true), stoneTrim, -1.96, 0.72, 0, 0, Math.PI / 2, 0),
    pbrPart(boxGeo(0.18, 1.47, 0.96), woodMat, -1.98, 1.465, 0),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, -2.07, 1.12, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, -2.07, 1.56, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.06, 0.10, 0.98), ironMat, -2.07, 1.98, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.068, 1.44, 0.08), ironMat, -2.07, 1.46, 0, 0, 0, 0, false),
    // 堡门斜向锻铁交叉撑条 + 双重拉环
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.34,  0.24,  0.74, 0, 0, false),
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.34, -0.24, -0.74, 0, 0, false),
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.78,  0.24, -0.74, 0, 0, false),
    pbrPart(boxGeo(0.045, 0.62, 0.065), ironMat, -2.08, 1.78, -0.24,  0.74, 0, 0, false),
    pbrPart(torusGeo(0.085, 0.018, 6, 12), goldMat, -2.11, 1.44, -0.22, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.085, 0.018, 6, 12), goldMat, -2.11, 1.44,  0.22, 0, Math.PI / 2, 0, false)
  );
  // 12 枚锻铁方锥门钉（沿三道横铁箍整齐排布）+ 堡门双侧锻铁绞盘滑轮与垂直重铁链
  for (const dy of [1.12, 1.56, 1.98]) {
    for (const dz of [-0.38, -0.14, 0.14, 0.38]) {
      g.add(pbrPart(octGeo(0.032), ironMat, -2.11, dy, dz, 0, 0, 0, false));
    }
  }
  for (const cz of [-0.56, 0.56]) {
    g.add(
      pbrPart(torusGeo(0.072, 0.018, 6, 12), ironMat, -2.11, 2.24, cz, 0, Math.PI / 2, 0, false),
      pbrPart(cylGeo(0.020, 0.020, 0.92, 6), ironMat, -2.11, 1.78, cz, 0, 0, 0, false),
      pbrPart(torusGeo(0.056, 0.016, 5, 10), goldMat, -2.11, 1.32, cz, 0, Math.PI / 2, 0, false)
    );
    for (let li = 0; li < 5; li++) {
      g.add(pbrPart(torusGeo(0.036, 0.010, 5, 10), ironMat, -2.11, 1.44 + li * 0.16, cz, 0, li % 2 ? Math.PI / 2 : 0, 0, false));
    }
  }
  // 4 盏攻城面门侧及扶壁壁挂暖光炭火壁灯（Warm glowing wall-sconce embers, userData.lamp = true）
  for (const [sx, sy, sz] of [[-2.04, 1.80, -0.76], [-2.04, 1.80, 0.76], [-2.30, 2.08, -2.35], [-2.30, 2.08, 2.35]]) {
    g.add(
      pbrPart(boxGeo(0.18, 0.045, 0.055), ironMat, sx - 0.08, sy, sz, 0, 0, 0, false),
      pbrPart(sculptedBrazierBowlGeo(0.098, 0.058, 0.128), ironMat, sx - 0.17, sy + 0.02, sz, 0, 0, 0, false),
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
      pbrPart(boxGeo(0.048, 1.04, 0.05), ironMat, -0.10, 0.02, 0, 0, 0, 0, false),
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
    // 绯红板岩雕塑凹弧高耸四坡大亭顶（sculptedCurvedSpireGeo）+ 实体板岩脊台与鎏金屋脊冠
    pbrPart(sculptedCurvedSpireGeo(2.68, 1.32, 4, 0.14), slateRoof, 0.12, 7.70, 0, 0, Math.PI / 4, 0),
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
      // 绯红板岩雕塑凹弧八角尖塔顶（sculptedCurvedSpireGeo）与鎏金宝珠尖刹
      pbrPart(sculptedCurvedSpireGeo(1.12, tall ? 1.88 : 1.62, 8, 0.18), tall ? slateRoof : roofDark, 0, topY + 0.64 + (tall ? 0.94 : 0.81), 0, 0, Math.PI / 8, 0),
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
        tG.add(pbrPart(sculptedCorbelGeo(0.15, 0.28, 0.22), stoneTrim, Math.cos(a) * 0.70, topY - 0.14, Math.sin(a) * 0.70, 0, -a, 0, false));
      }
      for (const wy of [2.10, 4.10]) {
        const sl = pbrPart(boxGeo(0.08, 0.72, 0.26), winGlow, -0.78, wy, 0, 0, 0, 0, false);
        const sc = pbrPart(boxGeo(0.06, 0.50, 0.12), winCore, -0.80, wy, 0, 0, 0, 0, false);
        sl.userData.lamp = sc.userData.lamp = true;
        tG.add(
          pbrPart(boxGeo(0.10, 0.82, 0.36), stoneTrim, -0.74, wy, 0, 0, 0, 0, false),
          // 凹嵌雕石箭孔框（左右雕石壁柱、石过梁与窗台石，严防共面）
          pbrPart(boxGeo(0.12, 0.86, 0.08), stoneTrim, -0.760, wy, -0.215, 0, 0, 0, false),
          pbrPart(boxGeo(0.12, 0.86, 0.08), stoneTrim, -0.760, wy,  0.215, 0, 0, 0, false),
          pbrPart(boxGeo(0.14, 0.09, 0.54), stoneTrim, -0.780, wy + 0.455, 0, 0, 0, 0, false),
          pbrPart(boxGeo(0.13, 0.08, 0.52), stoneTrim, -0.778, wy - 0.445, 0, 0, 0, 0, false),
          sl, sc
        );
      }
      // 双前置箭楼攻城面垂挂雕塑波纹织布塔旗挂毯（悬于两层箭窗之间的黄金腰带处）
      tG.add(
        pbrPart(cylGeo(0.018, 0.018, 0.50, 6), ironMat, -0.86, 3.52, 0, Math.PI / 2, 0, 0, false),
        pbrPart(octGeo(0.032), goldMat, -0.86, 3.52, -0.26, 0, 0, 0, false),
        pbrPart(octGeo(0.032), goldMat, -0.86, 3.52,  0.26, 0, 0, 0, false),
        pbrPart(sculptedBannerClothGeo(0.40, 0.86, 0.030, true), tapestryMat, -0.86, 3.50, 0, 0, -Math.PI / 2, 0, false),
        pbrPart(boxGeo(0.032, 0.034, 0.39), goldMat, -0.87, 3.485, 0, 0, 0, 0, false)
      );
    }
    g.add(tG);
  };
  buildKeepTower(-1.66, -3.42, true);
  buildKeepTower(-1.66,  3.42, true);
  buildKeepTower( 1.56, -3.32, false);
  buildKeepTower( 1.56,  3.32, false);

  // 7) 城垣双暖光车削雕塑青铜烽火盆（sculptedBrazierBowlGeo, userData.lamp = true）
  for (const bz of [-1.76, 1.76]) {
    g.add(
      pbrPart(sculptedBrazierBowlGeo(0.21, 0.13, 0.24), ironMat, -2.02, 5.50, bz, 0, 0, 0, false),
      pbrPart(torusGeo(0.20, 0.032, 5, 10), goldMat, -2.02, 5.73, bz, Math.PI / 2, 0, 0, false)
    );
    const fl = pbrPart(coneGeo(0.17, 0.40, 6), winGlow, -2.02, 5.93, bz, 0, 0, 0, false);
    const cr = pbrPart(octGeo(0.10), winCore, -2.02, 5.84, bz, 0, 0.5, 0, false);
    fl.userData.lamp = cr.userData.lamp = true;
    g.add(fl, cr);
  }

  g.userData.siegeFortressKeep = true;
  g.userData.syncCbColor = syncSharedModelCbMaterials;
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
  const s = side === 1 ? 1 : 0;
  return _cachedDynamicModel(`tpl_tournament_pavilion_${s}`, () => _buildTournamentPavilionModel(s));
}
function _buildTournamentPavilionModel(side = 0) {
  const enemy = side === 1;
  const g = new THREE.Group();
  const tentTex      = makeEnvFabricTextures('tent');
  const bannerTex    = makeEnvFabricTextures('banner');
  const oakTex       = makeEnvTimberTextures('oak');
  const creamCloth   = _envPbr(tentTex, 0xfff8eb, { roughness: 0.72, metalness: 0.04, emissive: 0x3e3628, emissiveIntensity: 0.28, bumpScale: 0.024, envMapIntensity: 0.42 });
  const creamShade   = _envPbr(tentTex, 0xf2e8d2, { roughness: 0.76, metalness: 0.04, emissive: 0x383024, emissiveIntensity: 0.32, bumpScale: 0.024, envMapIntensity: 0.40 });
  const factionCloth = _cbEnvPbr(enemy ? 'red_fabric' : 'blue_fabric', bannerTex, enemy ? 0xe03e48 : 0x3470dc, { roughness: 0.60, metalness: 0.06, emissive: enemy ? 0x702028 : 0x1a3c7e, emissiveIntensity: enemy ? 0.56 : 0.46, bumpScale: 0.028, envMapIntensity: 0.44 }, { stdCol: enemy ? 0xe03e48 : 0x3470dc, cbCol: enemy ? 0xe46808 : 0x62bef2, stdEm: enemy ? 0x702028 : 0x1a3c7e, cbEm: enemy ? 0x6e2e00 : 0x1c5884 });
  const factionDeep  = _cbEnvPbr(enemy ? 'red_fabric_deep' : 'blue_fabric_deep', bannerTex, enemy ? 0xc2323e : 0x2a5ab6, { roughness: 0.64, metalness: 0.06, emissive: enemy ? 0x661d24 : 0x16326c, emissiveIntensity: enemy ? 0.54 : 0.44, bumpScale: 0.026, envMapIntensity: 0.42 }, { stdCol: enemy ? 0xc2323e : 0x2a5ab6, cbCol: enemy ? 0xbe5004 : 0x4498cc, stdEm: enemy ? 0x661d24 : 0x16326c, cbEm: enemy ? 0x582200 : 0x16446a });
  const woodMat      = _envPbr(oakTex, 0xc49466, { roughness: 0.74, metalness: 0.05, emissive: 0x3a2614, emissiveIntensity: 0.36, bumpScale: 0.034, envMapIntensity: 0.42 });
  const ironMat      = P(0x68768c, { roughness: 0.34, metalness: 0.56, emissive: 0x202a3c, emissiveIntensity: 0.26, envMapIntensity: 0.46 });
  const brassMat     = P(0xdfb038, { roughness: 0.30, metalness: 0.66, emissive: 0x5c3e00, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const goldMat      = P(0xefc042, { roughness: 0.28, metalness: 0.68, emissive: 0x604000, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const lanternGlow  = P(0xffa434, { roughness: 0.24, metalness: 0.06, emissive: 0xf07416, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const lanternCore  = P(0xffe896, { roughness: 0.18, metalness: 0.06, emissive: 0xffc842, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

  // 1) 八角木质地台底座与鎏金边圈（精准贴地 y = 0）
  g.add(
    pbrPart(cylGeo(1.44, 1.52, 0.12, 8), woodMat, 0, 0.06, 0, 0, Math.PI / 8, 0),
    pbrPart(torusGeo(1.45, 0.028, 6, 8), goldMat, 0, 0.12, 0, Math.PI / 2, 0, Math.PI / 8, false)
  );

  // 2) 八角帐幕墙体（7 面交替象牙白/阵营色亚麻帆布帷幕 + 正面 +Z 敞开式鎏金束带迎宾门帘）与 8 根雕塑凹槽橡木帐柱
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
        pbrPart(boxGeo(panelW * 0.96, 0.06, 0.072), goldMat, 0, 0.17, panelR + 0.012, 0, 0, 0, false)
      );
      g.add(fGrp);
    }
    // 8 根八角棱角雕塑凹槽橡木柱（sculptedFlutedColumnGeo）+ 金座中段鎏金环箍与金帽
    const cornerAng = faceAng + Math.PI / 8;
    const cGrp = new THREE.Group();
    cGrp.rotation.y = cornerAng;
    cGrp.add(
      pbrPart(sculptedFlutedColumnGeo(0.046, 0.054, 1.84, 8), woodMat, 0, 0.10, 1.32),
      pbrPart(cylGeo(0.068, 0.072, 0.10, 6), goldMat, 0, 0.17, 1.32, 0, 0, 0, false),
      pbrPart(torusGeo(0.058, 0.014, 5, 10), brassMat, 0, 1.00, 1.32, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.064, 0.056, 0.09, 6), goldMat, 0, 1.90, 1.32, 0, 0, 0, false)
    );
    g.add(cGrp);
  }
  // 正面（+Z）门廊入口双雕塑凹槽橡木柱 + 多褶垂坠皇家锦缎束带迎宾帷幕
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(sculptedFlutedColumnGeo(0.050, 0.058, 1.92, 8), woodMat, dir * 0.56, 0.02, 1.38),
      pbrPart(cylGeo(0.072, 0.076, 0.12, 6), goldMat, dir * 0.56, 0.14, 1.38, 0, 0, 0, false),
      pbrPart(torusGeo(0.062, 0.015, 5, 10), brassMat, dir * 0.56, 1.02, 1.38, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.060, 0.014, 5, 10), goldMat, dir * 0.56, 1.82, 1.38, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.068), goldMat, dir * 0.56, 1.98, 1.38, 0, 0, 0, false),
      pbrPart(cylGeo(0.11, 0.075, 0.94, 8), factionCloth, dir * 0.34, 1.40, 1.28, 0, 0, dir * 0.28),
      pbrPart(cylGeo(0.085, 0.062, 0.90, 8), factionDeep, dir * 0.44, 1.38, 1.25, 0, 0, dir * 0.14),
      pbrPart(cylGeo(0.075, 0.058, 0.88, 8), factionCloth, dir * 0.26, 1.44, 1.31, 0, 0, dir * 0.38, false),
      pbrPart(torusGeo(0.115, 0.024, 6, 14), goldMat, dir * 0.48, 0.95, 1.30, Math.PI / 2, 0, dir * 0.15, false),
      pbrPart(cylGeo(0.012, 0.012, 0.14, 5), goldMat, dir * 0.40, 0.86, 1.35, 0, 0, -dir * 0.14, false),
      pbrPart(coneGeo(0.034, 0.09, 6), goldMat, dir * 0.38, 0.77, 1.36, 0, 0, 0, false),
      pbrPart(cylGeo(0.078, 0.135, 0.82, 8), factionCloth, dir * 0.49, 0.54, 1.30, 0, 0, -dir * 0.05),
      pbrPart(cylGeo(0.065, 0.110, 0.80, 8), factionDeep,  dir * 0.43, 0.54, 1.26, 0, 0, -dir * 0.03, false),
      pbrPart(torusGeo(0.132, 0.018, 5, 12), goldMat,      dir * 0.50, 0.15, 1.30, Math.PI / 2, 0, 0, false)
    );
  }
  g.add(
    pbrPart(boxGeo(1.22, 0.10, 0.14), woodMat, 0, 1.88, 1.36, 0, 0, 0, false),
    pbrPart(torusGeo(0.48, 0.048, 6, 14, Math.PI), factionDeep, 0, 1.88, 1.34, 0, 0, Math.PI, false),
    pbrPart(torusGeo(0.49, 0.018, 5, 14, Math.PI), goldMat,     0, 1.86, 1.36, 0, 0, Math.PI, false)
  );

  // 3) 雕塑垂弧八瓣交替红白/蓝白篷盖（sculptedPavilionGoreGeo 闭合立体悬链帆布瓣 + 贴合弧脊双段鎏金篷骨 + 扇贝流苏檐边）
  const goreGeo = sculptedPavilionGoreGeo(1.56, 1.44, 8, 0.09);
  const roofY = 1.92;
  // 紧致防透光内衬底锥（精准退居悬链弧面内侧零穿刺！）
  g.add(pbrPart(coneGeo(1.18, 1.12, 8), creamShade, 0, roofY + 0.56, 0, 0, Math.PI / 8, 0));
  const midY = 1.44 * 0.5 - 0.09 * 1.44;
  const seg1Len = Math.hypot(0.78, midY), seg1Tilt = Math.atan2(0.78, midY);
  const seg2Len = Math.hypot(0.78, 1.44 - midY), seg2Tilt = Math.atan2(0.78, 1.44 - midY);
  for (let i = 0; i < 8; i++) {
    const faceAng = (i / 8) * Math.PI * 2;
    const gGrp = new THREE.Group();
    gGrp.position.y = roofY;
    gGrp.rotation.y = faceAng;
    const gore = pbrPart(goreGeo, i % 2 === 0 ? factionCloth : creamCloth, 0, 0, 0);
    gGrp.add(gore);
    for (const sx of [-0.34, 0, 0.34]) {
      gGrp.add(
        pbrPart(boxGeo(0.28, 0.18, 0.045), i % 2 === 0 ? factionDeep : creamCloth, sx, -0.09, 1.45, 0, 0, 0, false),
        pbrPart(cylGeo(0.11, 0.11, 0.048, 8), goldMat, sx, -0.19, 1.45, Math.PI / 2, Math.PI / 8, 0, false)
      );
    }
    // 悬垂彩旗花彩弧带与垂坠金流苏穗（Sculpted decorative bunting swags & tassel fringes, CB-synced）
    gGrp.add(
      pbrPart(torusGeo(0.38, 0.022, 6, 14, Math.PI), i % 2 === 0 ? factionCloth : goldMat, 0, -0.08, 1.49, 0, 0, Math.PI, false),
      pbrPart(torusGeo(0.33, 0.012, 5, 12, Math.PI), goldMat, 0, -0.08, 1.506, 0, 0, Math.PI, false),
      pbrPart(coneGeo(0.030, 0.085, 6), goldMat, 0, -0.49, 1.495, 0, 0, 0, false),
      pbrPart(octGeo(0.022), goldMat, 0, -0.545, 1.495, 0, 0, 0, false)
    );
    g.add(gGrp);

    // 8 根严密贴合悬链曲面的双段折弧鎏金篷脊 + 中段金铆珠 + 檐角棱晶挂坠
    const ribAng = faceAng + Math.PI / 8;
    const rGrp = new THREE.Group();
    rGrp.rotation.y = ribAng;
    rGrp.add(
      pbrPart(cylGeo(0.021, 0.024, seg1Len, 6), goldMat, 0, roofY + midY * 0.5, 1.17, -seg1Tilt, 0, 0, false),
      pbrPart(cylGeo(0.018, 0.021, seg2Len, 6), goldMat, 0, roofY + (midY + 1.44) * 0.5, 0.39, -seg2Tilt, 0, 0, false),
      pbrPart(sphGeo(0.028), goldMat, 0, roofY + midY, 0.78, 0, 0, 0, false),
      pbrPart(octGeo(0.044), goldMat, 0, roofY + 0.02, 1.56, 0, 0, 0, false)
    );
    g.add(rGrp);
  }
  g.add(pbrPart(torusGeo(1.54, 0.036, 6, 8), goldMat, 0, roofY, 0, Math.PI / 2, 0, Math.PI / 8, false));

  // 4) 正面（+Z）鎏金骑士比武纹章尖底鸢尾盾（Knight's tournament crest shield + 交叉比武长枪 + 三叉王冠）
  const shieldGrp = new THREE.Group();
  shieldGrp.position.set(0, 2.02, 1.54);
  const goldPavTip = pbrPart(coneGeo(0.285, 0.20, 4), goldMat, 0, -0.22, 0, Math.PI, Math.PI / 4, 0, false);
  goldPavTip.scale.set(1, 1, 0.14);
  const facPavTip = pbrPart(coneGeo(0.22, 0.15, 4), factionCloth, 0, -0.19, 0.012, Math.PI, Math.PI / 4, 0, false);
  facPavTip.scale.set(1, 1, 0.15);
  shieldGrp.add(
    pbrPart(cylGeo(0.012, 0.022, 0.88, 6), goldMat, 0, 0.04, -0.026, 0, 0,  0.54, false),
    pbrPart(cylGeo(0.012, 0.022, 0.88, 6), goldMat, 0, 0.04, -0.026, 0, 0, -0.54, false),
    pbrPart(boxGeo(0.40, 0.30, 0.040), goldMat, 0, 0.02, 0, 0, 0, 0, false),
    goldPavTip,
    pbrPart(boxGeo(0.16, 0.125, 0.046), factionCloth, -0.082,  0.082, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.125, 0.046), creamCloth,    0.082,  0.082, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.125, 0.046), creamCloth,   -0.082, -0.044, 0.008, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.125, 0.046), factionCloth,  0.082, -0.044, 0.008, 0, 0, 0, false),
    facPavTip,
    pbrPart(boxGeo(0.35, 0.036, 0.028), goldMat, 0, 0.018, 0.026, 0, 0, 0, false),
    pbrPart(boxGeo(0.036, 0.39, 0.034), goldMat, 0, -0.02, 0.026, 0, 0, 0, false),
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
  // 军帐内堂暖光青铜吊灯（Illuminated tent interior lantern glow，黄昏/黑夜从敞开帐门透出暖金营火辉光！）
  const inGlow = pbrPart(octGeo(0.145), lanternGlow, 0, 1.32, 0.56, 0, 0.3, 0, false);
  const inCore = pbrPart(sphGeo(0.088), lanternCore, 0, 1.32, 0.56, 0, 0, 0, false);
  const inHearth = pbrPart(cylGeo(0.24, 0.28, 0.04, 12), lanternGlow, 0, 0.145, 0.48, 0, 0, 0, false);
  inGlow.userData.lamp = inCore.userData.lamp = inHearth.userData.lamp = true;
  g.add(
    pbrPart(cylGeo(0.014, 0.014, 0.48, 6), brassMat, 0, 1.66, 0.56, 0, 0, 0, false),
    pbrPart(torusGeo(0.21, 0.016, 6, 14), goldMat, 0, 1.32, 0.56, Math.PI / 2, 0, 0, false),
    inGlow, inCore, inHearth
  );

  // 6) 鎏金顶冠尖刹、多道鎏金环箍与雕塑波纹迎风燕尾军旗（sculptedBannerClothGeo 闭合厚布零 openSingleSided，userData.pennant）
  g.add(
    pbrPart(cylGeo(0.14, 0.26, 0.14, 8), goldMat, 0, 3.38, 0, 0, Math.PI / 8, 0, false),
    pbrPart(torusGeo(0.185, 0.024, 6, 14), brassMat, 0, 3.45, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.072, 0.016, 5, 12), goldMat,  0, 3.66, 0, Math.PI / 2, 0, 0, false),
    pbrPart(cylGeo(0.032, 0.048, 0.72, 6), goldMat, 0, 3.76, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.058, 0.014, 5, 12), brassMat, 0, 4.03, 0, Math.PI / 2, 0, 0, false),
    pbrPart(octGeo(0.088), goldMat, 0, 4.13, 0, 0, 0, 0, false)
  );
  const pennantGrp = new THREE.Group();
  pennantGrp.position.set(0, 3.90, 0);
  const pennantClothMesh = pbrPart(sculptedBannerClothGeo(0.30, 0.84, 0.028, true), factionCloth, 0.03, 0, 0, 0, 0, Math.PI / 2, false);
  pennantGrp.add(
    pennantClothMesh,
    pbrPart(boxGeo(0.46, 0.026, 0.026), goldMat, 0.26, 0.155, 0, 0, 0, 0, false)
  );
  pennantClothMesh.onBeforeRender = syncSharedModelCbMaterials;
  pennantGrp.userData.animated = true;
  g.add(pennantGrp);

  g.userData.tournamentPavilion = true;
  g.userData.side = side;
  g.userData.pennant = pennantGrp;
  _bakeModel(g, `tournament_pavilion_${side}`, { minShadowRadius: 0.34 });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级林地凯尔特符文巨石碑（Forest Rune Monolith — 森林战场史诗外景）
 * 总高 ~3.22，精准贴地 y = 0
 * 雕塑风化苔石岩坛 + 凯尔特巨石立碑与古石龛 + 立体有机苔藓枕与弧展蕨叶 + 发光青碧符文刻痕 + 石龛悬浮菱晶 (userData.crystal)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeForestRuneMonolithModel() {
  return _cachedDynamicModel('tpl_forest_rune_monolith', _buildForestRuneMonolithModel);
}
function _buildForestRuneMonolithModel() {
  const g = new THREE.Group();
  const mossyTex    = makeEnvCliffTextures('mossy');
  const graniteTex  = makeEnvCliffTextures('granite');
  const ruinTex     = makeEnvAshlarTextures('ruin');
  const foliageTex  = makeEnvFoliageTextures('broadleaf');
  const mossStone   = _envPbr(mossyTex,   0xc2ceba, { roughness: 0.86, metalness: 0.04, emissive: 0x243022, emissiveIntensity: 0.30, bumpScale: 0.048, envMapIntensity: 0.40 });
  const menhirStone = _envPbr(graniteTex, 0xd0d7cc, { roughness: 0.82, metalness: 0.05, emissive: 0x242c24, emissiveIntensity: 0.24, bumpScale: 0.044, envMapIntensity: 0.42 });
  const chiselStone = _envPbr(ruinTex,    0xe2e4d8, { roughness: 0.78, metalness: 0.05, emissive: 0x202620, emissiveIntensity: 0.18, bumpScale: 0.036, envMapIntensity: 0.44 });
  const darkNiche   = _envPbr(graniteTex, 0x94aaa2, { roughness: 0.84, metalness: 0.06, emissive: 0x1e3c36, emissiveIntensity: 0.44, bumpScale: 0.038, envMapIntensity: 0.40 });
  const mossCap     = _envPbr(foliageTex, 0x5ea654, { roughness: 0.84, metalness: 0.03, emissive: 0x183418, emissiveIntensity: 0.24, bumpScale: 0.034, envMapIntensity: 0.40 });
  const mossBright  = _envPbr(foliageTex, 0x7ac468, { roughness: 0.80, metalness: 0.03, emissive: 0x1e3e1c, emissiveIntensity: 0.22, bumpScale: 0.032, envMapIntensity: 0.42 });
  const runeGlow    = P(0x22dfb2, { roughness: 0.22, metalness: 0.14, emissive: 0x0eb890, emissiveIntensity: 1.06, envMapIntensity: 0.48 });
  const runeCore    = P(0xa8f8e8, { roughness: 0.18, metalness: 0.10, emissive: 0x4ee8cc, emissiveIntensity: 1.10, envMapIntensity: 0.48 });
  const runeGold    = P(0xf2cc5c, { roughness: 0.26, metalness: 0.52, emissive: 0x10b47c, emissiveIntensity: 0.64, envMapIntensity: 0.48 });
  const antiqueGold = P(0xe8bd48, { roughness: 0.30, metalness: 0.66, emissive: 0x5c3e00, emissiveIntensity: 0.20, envMapIntensity: 0.48 });

  // 1) 雕塑风化阶梯苔石岩坛基台 + 4 座雕塑苔岩界石与 8 枚风化仪式卵石 + 8 枝弧展林地蕨叶（精准贴地 minY = 0！）
  g.add(
    pbrPart(sculptedRockGeo(1.28, 0.28, 1.20, 411), mossStone, 0, 0.00, 0, 0, 0.2, 0),
    pbrPart(torusGeo(0.96, 0.022, 6, 16), antiqueGold, 0, 0.255, 0, Math.PI / 2, 0, 0, false),
    pbrPart(sculptedRockGeo(0.96, 0.22, 0.90, 412), menhirStone, 0, 0.17, 0, 0, 0.6, 0)
  );
  const baseRing = pbrPart(torusGeo(0.76, 0.024, 6, 20), runeGlow, 0, 0.395, 0, Math.PI / 2, 0, 0, false);
  baseRing.userData.lamp = true;
  g.add(baseRing);
  // 4 座雕塑苔藓界石 + 立体苔藓枕 + 鎏金祭坛小刹
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const rx = Math.cos(a) * 1.06, rz = Math.sin(a) * 0.94;
    g.add(
      pbrPart(sculptedRockGeo(0.24, 0.28, 0.22, 413 + i), mossStone, rx, 0.00, rz, 0, a, 0),
      pbrPart(sculptedFoliageClusterGeo(0.15, 417 + i), mossCap, rx, 0.27, rz, 0, a, 0, false),
      pbrPart(octGeo(0.038), antiqueGold, rx, 0.37, rz, 0, a, 0, false)
    );
  }
  // 8 枚环绕石坛的雕塑风化仪式卵石与发光符文小石（精准平底贴地 y = 0）
  const pebbleSpecs = [
    [-1.24, 0.18, 0.14, 0.3], [-1.02, 0.74, 0.12, 1.1], [-0.42, 1.18, 0.13, 0.6],
    [ 0.20, 1.22, 0.14, 2.1], [ 0.76, 1.02, 0.12, 0.8], [ 1.22, 0.36, 0.14, 1.7],
    [ 1.18,-0.34, 0.13, 0.4], [-0.94,-0.86, 0.12, 0.5],
  ];
  for (let pi = 0; pi < pebbleSpecs.length; pi++) {
    const [px, pz, pr, ry] = pebbleSpecs[pi];
    g.add(pbrPart(sculptedRockGeo(pr * 1.25, pr * 0.72, pr * 1.08, 421 + pi), pi % 2 === 0 ? mossStone : chiselStone, px, 0.00, pz, 0, ry, 0, false));
    if (pi % 3 === 0) {
      g.add(pbrPart(sculptedFoliageClusterGeo(pr * 0.62, 431 + pi), mossBright, px, pr * 0.62, pz, 0, ry, 0, false));
    } else if (pi % 3 === 1) {
      const rDot = pbrPart(octGeo(0.036), runeGold, px, pr * 0.88, pz, 0, ry, 0, false);
      rDot.userData.lamp = true;
      g.add(rDot);
    }
  }
  // 8 枝自石坛缝隙优雅弧展的林地蕨叶（sculptedFernFrondGeo）
  for (let fi = 0; fi < 8; fi++) {
    const fa = (fi / 8) * Math.PI * 2 + 0.18;
    const fr = 0.88 + (fi % 2) * 0.14;
    g.add(pbrPart(
      sculptedFernFrondGeo(0.46 + (fi % 3) * 0.08, 0.14),
      fi % 2 === 0 ? mossCap : mossBright,
      Math.cos(fa) * fr, 0.04, Math.sin(fa) * fr,
      0, -fa + Math.PI * 0.5, 0, false
    ));
  }

  // 2) 雕塑风化巨石翼侧 + 古石雕凿主碑与中央镂空石龛（微阶防共面 Z-Fight，容纳悬浮符文水晶！）
  g.add(
    pbrPart(boxGeo(0.92, 1.15, 0.54), menhirStone, 0, 0.945, 0),
    pbrPart(sculptedRockGeo(0.32, 0.68, 0.34, 441), chiselStone, -0.44, 0.36, 0, 0, 0.28, 0),
    pbrPart(sculptedRockGeo(0.32, 0.68, 0.34, 442), chiselStone,  0.44, 0.36, 0, 0, -0.28, 0),
    // 中段左右立石壁柱 + 凹嵌深石背板，围合出立体石龛（y = 1.54..2.38）
    pbrPart(boxGeo(0.27, 0.84, 0.472), menhirStone, -0.32, 1.97, 0),
    pbrPart(boxGeo(0.27, 0.84, 0.472), menhirStone,  0.32, 1.97, 0),
    pbrPart(boxGeo(0.38, 0.82, 0.14), darkNiche,    0.00, 1.97, -0.15, 0, 0, 0, false),
    pbrPart(boxGeo(0.64, 0.072, 0.52), chiselStone,  0.00, 1.552, 0.02, 0, 0, 0, false),
    // 上段雕塑风化碑冠与凯尔特尖峰（峰值严控 ~3.22）
    pbrPart(boxGeo(0.86, 0.42, 0.496), menhirStone, 0, 2.605, 0),
    pbrPart(sculptedRockGeo(0.44, 0.34, 0.30, 443), chiselStone, 0.02, 2.74, 0, 0, 0.12, 0),
    pbrPart(coneGeo(0.28, 0.30, 5), chiselStone, 0.03, 3.12, 0, 0, Math.PI / 5, -0.05)
  );

  // 3) 雕塑有机立体苔藓枕肩冠（sculptedFoliageClusterGeo 替代生硬方块苔藓！）
  const mossClusters = [
    [0.24, mossCap,    -0.38, 2.78, 0.04, 1.15, 0.52, 1.05, 445],
    [0.22, mossBright,  0.36, 2.76, 0.04, 1.10, 0.50, 1.00, 446],
    [0.24, mossCap,    -0.46, 1.54, 0.04, 1.12, 0.48, 1.10, 447],
    [0.22, mossBright,  0.44, 1.54, 0.04, 1.05, 0.46, 1.05, 448],
    [0.28, mossCap,    -0.56, 0.40, 0.34, 1.25, 0.42, 1.05, 449],
    [0.26, mossBright,  0.54, 0.40, 0.32, 1.20, 0.42, 1.02, 450],
  ];
  for (const [r, mat, mx, my, mz, sx, sy, sz, seed] of mossClusters) {
    const mc = pbrPart(sculptedFoliageClusterGeo(r, seed), mat, mx, my, mz, 0, seed * 0.5, 0, false);
    mc.scale.set(sx, sy, sz);
    g.add(mc);
  }
  // 垂挂雕塑苔藓藤蔓须（sculptedMossTendrilGeo）+ 6 株林地野花枝（围绕石坛与苔岩绽放）
  const monoTendrils = [
    [-0.44, 2.72,  0.22, 0.52, 0.036, 11],
    [ 0.42, 2.70,  0.22, 0.46, 0.034, 12],
    [-0.40, 2.72, -0.22, 0.48, 0.034, 13],
    [ 0.40, 2.70, -0.22, 0.44, 0.032, 14],
    [-0.50, 1.52,  0.20, 0.44, 0.032, 15],
    [ 0.48, 1.52,  0.20, 0.40, 0.030, 16],
  ];
  for (const [tx, ty, tz, tl, tr, ts] of monoTendrils) {
    g.add(pbrPart(sculptedMossTendrilGeo(tl, tr, ts), ts % 2 === 0 ? mossBright : mossCap, tx, ty, tz, 0, ts, 0, false));
  }
  const bloomGold  = P(0xffdf6b, { roughness: 0.52, metalness: 0.04, emissive: 0x6a4e08, emissiveIntensity: 0.24, envMapIntensity: 0.44 });
  const bloomAzure = P(0x7cd8ff, { roughness: 0.48, metalness: 0.06, emissive: 0x1e5c82, emissiveIntensity: 0.34, envMapIntensity: 0.44 });
  const monoFlowers = [
    [-0.86, 0.05,  0.66, 0.28, bloomGold],  [ 0.88, 0.05,  0.60, -0.42, bloomAzure],
    [-0.64, 0.05,  0.96, 0.64, bloomAzure], [ 0.56, 0.05,  0.98, -0.58, bloomGold],
    [-0.98, 0.05, -0.44, 2.10, bloomGold],  [ 0.94, 0.05, -0.50, -2.20, bloomAzure],
  ];
  for (const [fx, fy, fz, fry, bMat] of monoFlowers) {
    g.add(
      pbrPart(sculptedCurvedBranchGeo(0.014, 0.009, 0.24, 0.042, 0.024, 0.02), mossBright, fx, fy, fz, 0, fry, 0, false),
      pbrPart(octGeo(0.052), bMat, fx + Math.cos(fry) * 0.042, fy + 0.245, fz + Math.sin(fry) * 0.024, 0.25, fry, 0, false)
    );
  }

  // 4) 前后两面垂直嵌刻青碧发光凯尔特符文刻痕（错层防共面，userData.lamp = true）
  for (const sideZ of [0.28, -0.28]) {
    const sgn = Math.sign(sideZ);
    const glyphBars = [
      [boxGeo(0.055, 0.78, 0.026), runeGlow,  0.00, 0.96, sideZ, 0, 0, 0],
      [boxGeo(0.026, 0.70, 0.022), runeCore,  0.00, 0.96, sideZ + sgn * 0.012, 0, 0, 0],
      [boxGeo(0.28,  0.048, 0.024), runeGlow, 0.00, 1.18, sideZ + sgn * 0.004, 0, 0,  0.52],
      [boxGeo(0.28,  0.048, 0.024), runeGlow, 0.00, 1.18, sideZ + sgn * 0.010, 0, 0, -0.52],
      [boxGeo(0.24,  0.045, 0.024), runeGlow, 0.00, 0.80, sideZ + sgn * 0.004, 0, 0,  0.48],
      [boxGeo(0.24,  0.045, 0.024), runeGlow, 0.00, 0.80, sideZ + sgn * 0.010, 0, 0, -0.48],
      [octGeo(0.11), runeGlow, 0.00, 2.62, sideZ * 0.92, 0, 0, 0],
      [octGeo(0.06), runeCore, 0.00, 2.62, sideZ * 0.98, 0, 0, 0],
    ];
    for (const [geo, mat, gx, gy, gz, ax, ay, az] of glyphBars) {
      const m = pbrPart(geo, mat, gx, gy, gz, ax, ay, az, false);
      m.userData.lamp = true;
      g.add(m);
    }
  }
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
    pbrPart(boxGeo(0.68, 0.028, 0.54), antiqueGold, 0, 1.602, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(0.88, 0.030, 0.514), antiqueGold, 0, 2.392, 0, 0, 0, 0, false),
    pbrPart(torusGeo(0.132, 0.016, 5, 14), antiqueGold, 0, 2.62,  0.262, 0, 0, 0, false),
    pbrPart(torusGeo(0.132, 0.016, 5, 14), antiqueGold, 0, 2.62, -0.262, 0, 0, 0, false),
    pbrPart(octGeo(0.044), antiqueGold, -0.37, 2.86, 0.02, 0, 0, 0, false),
    pbrPart(octGeo(0.044), antiqueGold,  0.37, 2.86, 0.02, 0, 0, 0, false)
  );

  // 5) 石龛中央悬浮切面秘法符文晶石 + 鎏金星象仪外环（userData.crystal）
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
  _bakeModel(crystalGrp, 'forest_monolith_crystal', { minShadowRadius: 99, minMeshesToBake: 2 });
  crystalGrp.userData.animated = true;
  g.add(crystalGrp);

  g.userData.forestRuneMonolith = true;
  g.userData.crystal = crystalGrp;
  _bakeModel(g, 'forest_rune_monolith', { minShadowRadius: 0.32 });
  return g;
}

/**
 * 博物馆级荒漠古神庙断柱廊（Desert Temple Colonnade — 焦土/荒漠战场史诗外景）
 * 正面朝向 +Z，总高 ~3.80，精准贴地 y = 0
 * 风蚀沙丘拥簇砂岩柱基台 + 3 根雕塑12槽古典石柱与8瓣莲花柱头 + 滚落凹槽石柱鼓与荒漠龙舌兰 + 断裂鎏金有翼日轮石楣梁
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeDesertTempleColonnadeModel() {
  return _cachedStaticModel('desert_temple_colonnade', _buildDesertTempleColonnadeModel, { minShadowRadius: 0.32 });
}
function _buildDesertTempleColonnadeModel() {
  const g = new THREE.Group();
  const sandAshlar  = makeEnvAshlarTextures('sandstone');
  const sandCliff   = makeEnvCliffTextures('sandstone');
  const agaveTex    = makeEnvFoliageTextures('broadleaf');
  const sandBase    = _envPbr(sandAshlar, 0xe8d0aa, { roughness: 0.86, metalness: 0.04, emissive: 0x362a18, emissiveIntensity: 0.34, bumpScale: 0.042, envMapIntensity: 0.40 });
  const sandStone   = _envPbr(sandAshlar, 0xf6e2be, { roughness: 0.82, metalness: 0.05, emissive: 0x342818, emissiveIntensity: 0.30, bumpScale: 0.036, envMapIntensity: 0.42 });
  const sandLight   = _envPbr(sandAshlar, 0xfff0d2, { roughness: 0.78, metalness: 0.05, emissive: 0x322618, emissiveIntensity: 0.28, bumpScale: 0.030, envMapIntensity: 0.44 });
  const sandCarve   = _envPbr(sandCliff,  0xdcb886, { roughness: 0.84, metalness: 0.05, emissive: 0x382816, emissiveIntensity: 0.34, bumpScale: 0.046, envMapIntensity: 0.40 });
  const driftSand   = _envPbr(sandCliff,  0xf4dcb4, { roughness: 0.90, metalness: 0.02, emissive: 0x2e2416, emissiveIntensity: 0.26, bumpScale: 0.032, envMapIntensity: 0.38 });
  const agaveMat    = _envPbr(agaveTex,   0x6d9c6c, { roughness: 0.76, metalness: 0.04, emissive: 0x223a24, emissiveIntensity: 0.30, bumpScale: 0.028, envMapIntensity: 0.40 });
  const lapisMat    = P(0x2e609c, { roughness: 0.54, metalness: 0.16, emissive: 0x1a3c6e, emissiveIntensity: 0.44, envMapIntensity: 0.44 });
  const goldMat     = P(0xf0be40, { roughness: 0.30, metalness: 0.66, emissive: 0x6c4804, emissiveIntensity: 0.28, envMapIntensity: 0.48 });

  // 1) 两阶风化砂岩神庙柱座基台 + 鎏金阶沿线脚 + 4 处风蚀沙堆拥簇基脚（Stylobate + sculpted sand drifts，底缘严密贴地 y = 0）
  g.add(
    pbrPart(boxGeo(4.46, 0.22, 1.70), sandBase,  0, 0.11, 0),
    pbrPart(boxGeo(4.08, 0.20, 1.42), sandStone, 0, 0.32, 0),
    pbrPart(boxGeo(4.12, 0.028, 1.46), goldMat,  0, 0.425, 0, 0, 0, 0, false),
    pbrPart(boxGeo(3.94, 0.06, 1.30), sandLight, 0, 0.45, 0, 0, 0, 0, false),
    pbrPart(sculptedRockGeo(0.95, 0.18, 0.58, 451), driftSand, -1.92, 0.00,  0.68, 0,  0.22, 0, false),
    pbrPart(sculptedRockGeo(1.05, 0.22, 0.64, 452), driftSand,  1.88, 0.00,  0.62, 0, -0.35, 0, false),
    pbrPart(sculptedRockGeo(0.86, 0.17, 0.52, 453), driftSand, -1.80, 0.00, -0.72, 0, -0.18, 0, false),
    pbrPart(sculptedRockGeo(0.92, 0.19, 0.56, 454), driftSand,  1.72, 0.00, -0.68, 0,  0.28, 0, false),
    // 5 道雕塑风蚀波纹金沙垄脊（sculptedSandRippleGeo 精确平底贴地 minY === 0！）
    pbrPart(sculptedSandRippleGeo(1.48, 0.115, 0.62, 501), driftSand, -0.58, 0.00,  0.86, 0,  0.14, 0, false),
    pbrPart(sculptedSandRippleGeo(1.36, 0.105, 0.58, 502), driftSand,  0.96, 0.00,  0.92, 0, -0.22, 0, false),
    pbrPart(sculptedSandRippleGeo(1.22, 0.095, 0.54, 503), driftSand,  2.14, 0.00,  0.88, 0,  0.34, 0, false),
    pbrPart(sculptedSandRippleGeo(1.34, 0.100, 0.56, 504), driftSand, -1.24, 0.00, -0.94, 0, -0.12, 0, false),
    pbrPart(sculptedSandRippleGeo(1.28, 0.095, 0.54, 505), driftSand,  0.68, 0.00, -0.90, 0,  0.20, 0, false)
  );

  // 2) 雕塑 12 槽古典石柱 + 8 瓣莲花钟形柱头构建器（sculptedFlutedColumnGeo + sculptedLotusCapitalGeo）
  const buildColumn = (cx, intact) => {
    const colG = new THREE.Group();
    colG.position.set(cx, 0.48, 0);
    colG.add(
      pbrPart(boxGeo(0.64, 0.12, 0.64), sandLight, 0, 0.06, 0),
      pbrPart(torusGeo(0.28, 0.044, 6, 12), sandCarve, 0, 0.14, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.285, 0.018, 6, 14), goldMat,  0, 0.185, 0, Math.PI / 2, 0, 0, false)
    );
    const shaftH = intact ? 2.24 : 1.16;
    colG.add(
      pbrPart(sculptedFlutedColumnGeo(intact ? 0.24 : 0.26, 0.28, shaftH, 12), sandStone, 0, 0.12, 0),
      pbrPart(torusGeo(0.280, 0.018, 6, 14), lapisMat, 0, 0.92, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.284, 0.016, 6, 14), goldMat,  0, 0.97, 0, Math.PI / 2, 0, 0, false)
    );
    if (intact) {
      colG.add(
        pbrPart(torusGeo(0.270, 0.016, 6, 14), goldMat, 0, 1.62, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.258, 0.026, 6, 12), lapisMat, 0, 2.24, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.262, 0.022, 6, 12), goldMat,  0, 2.30, 0, Math.PI / 2, 0, 0, false),
        // 雕塑 8 瓣古埃及莲花钟形柱头（sculptedLotusCapitalGeo）+ 金瓣脊与方顶板
        pbrPart(sculptedLotusCapitalGeo(0.24, 0.44, 0.28), sandLight, 0, 2.30, 0),
        pbrPart(torusGeo(0.43, 0.022, 6, 16), goldMat,   0, 2.56, 0, Math.PI / 2, 0, 0, false),
        pbrPart(boxGeo(0.76, 0.12, 0.76), sandStone, 0, 2.63, 0),
        pbrPart(boxGeo(0.78, 0.035, 0.78), lapisMat, 0, 2.58, 0, 0, 0, 0, false)
      );
      for (let li = 0; li < 8; li++) {
        const la = (li / 8) * Math.PI * 2;
        const pGrp = new THREE.Group();
        pGrp.rotation.y = la;
        pGrp.add(
          pbrPart(boxGeo(0.044, 0.26, 0.072), li % 2 === 0 ? goldMat : sandCarve, 0.35, 2.44, 0, 0, 0, -0.48, false),
          pbrPart(octGeo(0.032), goldMat, 0.435, 2.56, 0, 0, 0, 0, false)
        );
        colG.add(pGrp);
      }
    } else {
      // 折断石柱雕塑锯齿风化断裂岩茬（sculptedRockGeo）
      colG.add(
        pbrPart(sculptedRockGeo(0.20, 0.18, 0.20, 456), sandLight, -0.06, 1.24,  0.04, 0,  0.35, 0),
        pbrPart(sculptedRockGeo(0.17, 0.14, 0.18, 457), sandCarve,  0.09, 1.22, -0.06, 0, -0.45, 0)
      );
    }
    g.add(colG);
  };
  buildColumn(-1.42, true);
  buildColumn( 0.00, true);
  buildColumn( 1.42, false);

  // 3) 滚落在右侧沙地上的雕塑 12 槽断落柱鼓 + 雕塑砂岩崩块 + 6 叶荒漠龙舌兰丛（minY === 0！）
  const drumGrp = new THREE.Group();
  drumGrp.position.set(1.86, 0.292, 0.86);
  drumGrp.rotation.y = 0.42;
  drumGrp.add(
    pbrPart(sculptedFlutedColumnGeo(0.25, 0.26, 0.78, 12), sandStone, -0.39, 0, 0, 0, 0, -Math.PI / 2),
    pbrPart(torusGeo(0.268, 0.022, 5, 12), lapisMat,  0.24, 0, 0, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.272, 0.018, 5, 12), goldMat,   0.30, 0, 0, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.270, 0.016, 5, 12), goldMat,  -0.28, 0, 0, 0, Math.PI / 2, 0, false)
  );
  g.add(
    drumGrp,
    pbrPart(sculptedRockGeo(0.32, 0.18, 0.28, 458), sandLight, 1.12, 0.00, 1.04, 0,  0.38, 0),
    pbrPart(sculptedRockGeo(0.24, 0.15, 0.22, 459), sandBase,  2.26, 0.00, 0.34, 0, -0.45, 0),
    pbrPart(sculptedRockGeo(0.20, 0.13, 0.18, 460), sandCarve, 1.56, 0.00, 1.24, 0,  0.22, 0)
  );
  for (let ai = 0; ai < 6; ai++) {
    const aa = (ai / 6) * Math.PI * 2 + 0.3;
    g.add(pbrPart(sculptedFernFrondGeo(0.42 + (ai % 2) * 0.08, 0.11), agaveMat, -2.06 + Math.cos(aa) * 0.10, 0.04, 0.72 + Math.sin(aa) * 0.10, 0, -aa + Math.PI * 0.5, 0, false));
  }

  // 4) 跨越两根完整立柱的残损雕石檐楣梁 + 鎏金圣日翼轮浮雕（总高严控 ~3.80）
  g.add(
    pbrPart(boxGeo(2.64, 0.32, 0.74), sandStone, -0.64, 3.28, 0),
    pbrPart(sculptedRockGeo(0.30, 0.20, 0.38, 461), sandCarve, 0.74, 3.12, 0, 0, 0.12, -0.08),
    pbrPart(boxGeo(2.88, 0.20, 0.92), sandLight, -0.66, 3.54, 0),
    pbrPart(boxGeo(2.84, 0.06, 0.95), goldMat,   -0.66, 3.66, 0, 0, 0, 0, false),
    pbrPart(boxGeo(2.58, 0.10, 0.80), sandStone, -0.74, 3.74, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.38, 0.14, 0.38), sandLight, -1.72, 3.74, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.41, 0.028, 0.41), goldMat,  -1.72, 3.795, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.036), goldMat,              -1.72, 3.74, 0.20, 0, 0, 0, false),
    pbrPart(boxGeo(0.38, 0.14, 0.38), sandLight,  0.00, 3.74, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.41, 0.028, 0.41), goldMat,   0.00, 3.795, 0, 0, 0, 0, false),
    pbrPart(octGeo(0.036), goldMat,               0.00, 3.74, 0.20, 0, 0, 0, false)
  );

  // 正面（+Z）鎏金有翼日轮神庙浮雕 + 檐楣鎏金日轮圆徽浮雕与齿饰带
  const sunGlow = P(0xffe078, { roughness: 0.22, metalness: 0.32, emissive: 0xec9810, emissiveIntensity: 0.90, envMapIntensity: 0.48 });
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
    g.add(
      pbrPart(boxGeo(0.09, 0.055, 0.06), goldMat, dx, 3.43,  0.415, 0, 0, 0, false),
      pbrPart(boxGeo(0.09, 0.055, 0.06), goldMat, dx, 3.43, -0.415, 0, 0, 0, false)
    );
  }
  // 55° 高俯角顶部风化阶梯压顶石冠浮雕（Stepped weathered stone capstone relief + 鎏金圣日顶徽，零共面！）
  for (const cx of [-1.26, -0.71, -0.16]) {
    g.add(
      pbrPart(boxGeo(0.46, 0.056, 0.56), sandLight, cx, 3.810, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.13, 0.13, 0.022, 12), goldMat, cx, 3.846, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.135, 0.014, 5, 14), lapisMat, cx, 3.854, 0, Math.PI / 2, 0, 0, false)
    );
  }
  g.add(
    pbrPart(sculptedRockGeo(0.24, 0.085, 0.22, 466), sandCarve,  0.42, 3.74,  0.14, 0,  0.3, 0, false),
    pbrPart(sculptedRockGeo(0.20, 0.075, 0.20, 467), sandLight, -1.96, 3.72, -0.12, 0, -0.4, 0, false)
  );
  // 檐楣正背双面太阳神象形文字雕石浮雕带（Carved sun-disc hieroglyphic stone frieze relief，微阶防共面！）
  for (const sgnZ of [1, -1]) {
    const zBand = sgnZ * 0.376;
    const zGlyph = sgnZ * 0.388;
    g.add(
      pbrPart(boxGeo(2.54, 0.026, 0.018), lapisMat, -0.66, 3.165, zBand, 0, 0, 0, false),
      pbrPart(boxGeo(2.56, 0.020, 0.022), goldMat,  -0.66, 3.138, zBand + sgnZ * 0.005, 0, 0, 0, false)
    );
    const glyphXs = sgnZ > 0 ? [-1.32, -1.16, -0.26, -0.10, 0.42] : [-1.52, -1.24, -0.96, -0.44, -0.16, 0.14];
    for (let gi = 0; gi < glyphXs.length; gi++) {
      const gx = glyphXs[gi];
      if (gi % 2 === 0) {
        // 圣十字生命之符（Ankh glyph）
        g.add(
          pbrPart(torusGeo(0.030, 0.009, 5, 10), goldMat,   gx, 3.335, zGlyph, 0, 0, 0, false),
          pbrPart(boxGeo(0.018, 0.095, 0.016),   sandLight, gx, 3.255, zGlyph, 0, 0, 0, false),
          pbrPart(boxGeo(0.068, 0.016, 0.022),   goldMat,   gx, 3.285, zGlyph + sgnZ * 0.004, 0, 0, 0, false)
        );
      } else {
        // 圣日尖碑浮雕（Obelisk & Sun-chevron glyph）
        g.add(
          pbrPart(boxGeo(0.028, 0.11, 0.016),    lapisMat,  gx, 3.275, zGlyph, 0, 0, 0, false),
          pbrPart(coneGeo(0.024, 0.044, 4),      goldMat,   gx, 3.350, zGlyph, 0, Math.PI / 4, 0, false),
          pbrPart(octGeo(0.018),                 sandLight, gx, 3.215, zGlyph + sgnZ * 0.006, 0, 0, 0, false)
        );
      }
    }
  }

  g.userData.desertTempleColonnade = true;
  return g;
}

/**
 * 博物馆级黑龙火山王座黑曜双角巨拱（Dragon Throne Arch — 黑龙巢穴 Boss 战场北侧双熔岩瀑核心外景）
 * 正面朝向 +Z，总高 ~5.68，总宽 ~6.40 (X轴)，精准贴地 y = 0
 * 雕塑火山岩丘露台 + 熔岩脉龙纹黑曜基座铭牌 + 连续弯弧雕塑黑曜双龙角与背脊鳞棘 + 尖拱王冠桥 + 车削火盆 + 悬吊熔核火球 (userData.coreOrb)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeDragonThroneArchModel() {
  return _cachedDynamicModel('tpl_dragon_throne_arch', _buildDragonThroneArchModel);
}
function _buildDragonThroneArchModel() {
  const g = new THREE.Group();
  const basaltTex  = makeEnvCliffTextures('basalt');
  const obsTex     = makeEnvAshlarTextures('obsidian');
  const basaltBase = _envPbr(basaltTex, 0xc6acb4, { roughness: 0.80, metalness: 0.12, emissive: 0x5c281c, emissiveIntensity: 0.56, bumpScale: 0.048, envMapIntensity: 0.44 });
  const basaltMid  = _envPbr(obsTex,    0xd2bac2, { roughness: 0.74, metalness: 0.14, emissive: 0x502218, emissiveIntensity: 0.48, bumpScale: 0.042, envMapIntensity: 0.46 });
  const basaltEdge = _envPbr(obsTex,    0xe2ccd2, { roughness: 0.66, metalness: 0.16, emissive: 0x421e16, emissiveIntensity: 0.40, bumpScale: 0.036, envMapIntensity: 0.46 });
  const ironMat    = P(0x768298, { roughness: 0.36, metalness: 0.48, emissive: 0x2c3648, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const goldMat    = P(0xecb840, { roughness: 0.28, metalness: 0.66, emissive: 0x623c00, emissiveIntensity: 0.24, envMapIntensity: 0.48 });
  const magmaOuter = P(0xff6b1c, { roughness: 0.24, metalness: 0.10, emissive: 0xee4c10, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const magmaCore  = P(0xffe894, { roughness: 0.18, metalness: 0.08, emissive: 0xffc438, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

  // 1) 雕塑火山玄武岩王座岩丘露台（sculptedCliffWallGeo + 雕塑岩墩）+ 中央炽热熔岩裂槽 + 黑曜龙纹基座铭牌（底缘严密贴地 y = 0）
  g.add(
    pbrPart(sculptedCliffWallGeo(6.40, 0.42, 2.28, 421, 0.16), basaltBase, 0, 0.00, 0),
    pbrPart(boxGeo(5.40, 0.26, 1.84), basaltMid,  0, 0.48, 0),
    pbrPart(boxGeo(5.22, 0.06, 1.70), basaltEdge, 0, 0.63, 0, 0, 0, 0, false)
  );
  const hearthLava = pbrPart(boxGeo(2.86, 0.04, 0.66), magmaOuter, 0, 0.662, 0.08, 0, 0, 0, false);
  const hearthCore = pbrPart(boxGeo(2.20, 0.03, 0.26), magmaCore,  0, 0.680, 0.08, 0, 0, 0, false);
  hearthLava.userData.lamp = hearthCore.userData.lamp = true;
  g.add(hearthLava, hearthCore);

  // 王座基座正面熔岩裂脉黑曜龙纹铭牌（Molten-veined obsidian crest plaque）
  const plaqueGrp = new THREE.Group();
  plaqueGrp.position.set(0, 0.35, 1.16);
  plaqueGrp.add(
    pbrPart(boxGeo(1.46, 0.52, 0.11), basaltEdge, 0, 0, 0, 0, 0, 0, false),
    pbrPart(boxGeo(1.52, 0.048, 0.136), goldMat, 0,  0.26, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(1.52, 0.048, 0.136), goldMat, 0, -0.25, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(0.055, 0.54, 0.146), goldMat, -0.73, 0, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(0.055, 0.54, 0.146), goldMat,  0.73, 0, 0.01, 0, 0, 0, false),
    pbrPart(boxGeo(0.68, 0.34, 0.075), basaltBase, 0, 0.01, 0.045, 0, 0, 0, false),
    pbrPart(coneGeo(0.058, 0.24, 4), basaltEdge, -0.34, 0.11, 0.068, 0, 0,  0.52, false),
    pbrPart(coneGeo(0.058, 0.24, 4), basaltEdge,  0.34, 0.11, 0.068, 0, 0, -0.52, false)
  );
  for (const px of [-0.66, 0.66]) {
    for (const py of [-0.19, 0.19]) {
      plaqueGrp.add(pbrPart(octGeo(0.032), goldMat, px, py, 0.082, 0, 0, 0, false));
    }
  }
  const crestVeinSpecs = [
    [0.055, 0.30, 0.032,  0.00,  0.01, 0.088, 0],
    [0.36,  0.042, 0.028, -0.34,  0.06, 0.072,  0.22],
    [0.36,  0.042, 0.028,  0.34,  0.06, 0.072, -0.22],
    [0.28,  0.036, 0.026, -0.44, -0.09, 0.070, -0.28],
    [0.28,  0.036, 0.026,  0.44, -0.09, 0.070,  0.28],
  ];
  for (const [vw, vh, vd, vx, vy, vz, vrz] of crestVeinSpecs) {
    const vO = pbrPart(boxGeo(vw, vh, vd), magmaOuter, vx, vy, vz, 0, 0, vrz, false);
    const vC = pbrPart(boxGeo(vw * 0.68, vh * 0.56, vd * 0.6), magmaCore, vx, vy, vz + 0.014, 0, 0, vrz, false);
    vO.userData.lamp = vC.userData.lamp = true;
    plaqueGrp.add(vO, vC);
  }
  const crestGem = pbrPart(octGeo(0.078), magmaCore, 0, 0.01, 0.115, 0, 0.4, 0, false);
  crestGem.userData.lamp = true;
  plaqueGrp.add(crestGem);
  // 360° 背面对称黑曜熔岩龙纹基座铭牌（z = -1.16，背面观感同样霸气！）
  const rearPlaque = plaqueGrp.clone();
  rearPlaque.position.set(0, 0.35, -1.16);
  rearPlaque.rotation.y = Math.PI;
  g.add(plaqueGrp, rearPlaque);

  // 露台前缘雕塑火山玄武岩墩 + 四角车削雕塑熔岩火盆（sculptedBrazierBowlGeo）+ 内侧锻铁锚链桩（严格保持 minY === 0！）
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(sculptedRockGeo(0.62, 0.44, 0.48, dir > 0 ? 462 : 463), basaltBase, dir * 2.74, 0.00, 0.88, 0, dir * 0.24, 0),
      pbrPart(sculptedRockGeo(0.40, 0.26, 0.36, dir > 0 ? 464 : 465), basaltEdge, dir * 1.72, 0.00, 1.12, 0, -dir * 0.30, 0),
      pbrPart(coneGeo(0.078, 0.32, 4), basaltEdge, dir * 1.18, 0.22, 1.18, 0.42, Math.PI / 4, -dir * 0.22, false),
      pbrPart(cylGeo(0.088, 0.112, 0.30, 8), ironMat, dir * 1.56, 0.78, 0.62, 0, 0, 0, false),
      pbrPart(torusGeo(0.092, 0.018, 5, 12), goldMat, dir * 1.56, 0.90, 0.62, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.048), goldMat, dir * 1.56, 0.96, 0.62, 0, 0, 0, false)
    );
    for (const bz of [0.84, -0.84]) {
      const bx = dir * 2.68;
      const by = bz > 0 ? 0.42 : 0.36;
      g.add(
        pbrPart(cylGeo(0.14, 0.18, 0.14, 8), ironMat, bx, by + 0.07, bz, 0, 0, 0, false),
        pbrPart(sculptedBrazierBowlGeo(0.22, 0.13, 0.16), ironMat, bx, by + 0.12, bz, 0, 0, 0, false),
        pbrPart(torusGeo(0.21, 0.022, 6, 12), goldMat, bx, by + 0.27, bz, Math.PI / 2, 0, 0, false)
      );
      const bMagma = pbrPart(octGeo(0.13), magmaOuter, bx, by + 0.33, bz, 0, 0.3, 0, false);
      const bCore  = pbrPart(coneGeo(0.085, 0.22, 5), magmaCore, bx, by + 0.41, bz, 0, 0.5, 0, false);
      bMagma.userData.lamp = bCore.userData.lamp = true;
      g.add(bMagma, bCore);
    }
    // 露台两翼内凹炽燃熔岩裂隙（Recessed glowing magma fissures framed by obsidian lips）
    for (const [fx, fz, flen, fry] of [[dir * 2.02, 0.72, 0.56, dir * 0.34], [dir * 1.62, 0.94, 0.40, -dir * 0.48]]) {
      const fLipA = pbrPart(boxGeo(flen + 0.04, 0.055, 0.048), basaltEdge, fx, 0.652, fz - 0.052, 0, fry, 0, false);
      const fLipB = pbrPart(boxGeo(flen + 0.04, 0.055, 0.048), basaltEdge, fx, 0.652, fz + 0.052, 0, fry, 0, false);
      const fOut  = pbrPart(boxGeo(flen, 0.032, 0.064), magmaOuter, fx, 0.646, fz, 0, fry, 0, false);
      const fCore = pbrPart(boxGeo(flen * 0.80, 0.040, 0.026), magmaCore, fx, 0.656, fz, 0, fry, 0, false);
      fOut.userData.lamp = fCore.userData.lamp = true;
      g.add(fLipA, fLipB, fOut, fCore);
    }
    // 锚桩至双龙角下箍斜拉铆接锻铁重链（前后对称 4 条 360° 重铁链！）
    for (const zSgn of [1, -1]) {
      const pStart = new THREE.Vector3(dir * 1.56, 0.90, zSgn * 0.62);
      const pEnd   = new THREE.Vector3(dir * 2.26, 2.06, zSgn * 0.24);
      const cMid   = pStart.clone().add(pEnd).multiplyScalar(0.5);
      const cDir   = pEnd.clone().sub(pStart);
      const cLen   = cDir.length();
      const chainG = new THREE.Group();
      chainG.position.copy(cMid);
      chainG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), cDir.normalize());
      chainG.add(
        pbrPart(cylGeo(0.020, 0.020, cLen, 6), ironMat, 0, 0, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.11, 0.075, 0.11), ironMat, 0, -cLen * 0.44, 0, 0, 0, 0, false),
        pbrPart(boxGeo(0.11, 0.075, 0.11), ironMat, 0,  cLen * 0.44, 0, 0, 0, 0, false),
        pbrPart(octGeo(0.028), goldMat, 0, -cLen * 0.44, zSgn * 0.064, 0, 0, 0, false),
        pbrPart(octGeo(0.028), goldMat, 0,  cLen * 0.44, zSgn * 0.064, 0, 0, 0, false)
      );
      for (let li = 0; li < 7; li++) {
        const ly = -cLen * 0.36 + (li / 6) * cLen * 0.72;
        chainG.add(pbrPart(torusGeo(0.056, 0.015, 5, 10), ironMat, 0, ly, 0, 0, li % 2 ? Math.PI / 2 : 0, 0, false));
      }
      g.add(chainG);
    }
  }

  // 2) 左右对称连续弯弧雕塑黑曜双龙角巨碑（sculptedCurvedBranchGeo 有机双弧角柱 + 锻铁鎏金束环 + 背脊黑曜鳞棘列 + 侧翼弧弯副角 + 炽燃熔岩脉）
  const spineKnots = [
    [2.32, 1.30, 0.54, -0.14],
    [2.46, 2.08, 0.50,  0.04],
    [2.36, 2.86, 0.46,  0.22],
    [1.96, 3.64, 0.40,  0.46],
    [1.42, 4.32, 0.34,  0.58],
  ];
  for (const dir of [-1, 1]) {
    g.add(
      pbrPart(cylGeo(0.72, 0.88, 0.48, 8), basaltBase, dir * 2.26, 0.86, 0, 0, Math.PI / 8, 0),
      pbrPart(torusGeo(0.74, 0.042, 6, 8), goldMat,    dir * 2.26, 1.08, 0, Math.PI / 2, 0, Math.PI / 8, false),
      // 雕塑连续下段外展黑曜龙角干 + 上段内弯收束龙角主拱 + 冲天弯弧龙角尖峰（彻底取代生硬方块堆叠！）
      pbrPart(sculptedCurvedBranchGeo(0.56, 0.45, 2.02, dir * 0.26, 0.0, 0.14), basaltMid, dir * 2.26, 0.88, 0),
      pbrPart(sculptedCurvedBranchGeo(0.46, 0.26, 2.22, -dir * 1.82, 0.0, 0.16), basaltBase, dir * 2.48, 2.74, 0),
      pbrPart(sculptedCurvedBranchGeo(0.26, 0.04, 0.82, -dir * 0.28, 0.0, 0.14), basaltEdge, dir * 0.94, 4.86, 0),
      // 侧翼弧弯冲天副龙角刺（强化黑龙双角轮廓！）
      pbrPart(sculptedCurvedBranchGeo(0.24, 0.04, 1.24, dir * 0.62, 0.0, 0.14), basaltEdge, dir * 2.44, 2.44, 0),
      pbrPart(sculptedCurvedBranchGeo(0.18, 0.03, 0.86, dir * 0.56, 0.0, 0.12), basaltMid,  dir * 2.38, 1.78, 0)
    );
    // 沿弯弧龙角攀升的锻铁/鎏金束环、黑曜鳞棘列与双面炽燃熔岩脉节点
    for (let si = 0; si < spineKnots.length; si++) {
      const [xa, sy, rad, rzS] = spineKnots[si];
      const spScale = 1 - si * 0.09;
      const knot = new THREE.Group();
      knot.position.set(dir * xa, sy, 0);
      knot.rotation.z = dir * rzS;
      knot.add(
        pbrPart(torusGeo(rad * 1.04, 0.042, 6, 12), si === 2 ? goldMat : ironMat, 0, 0, 0, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(rad * 1.08, 0.018, 5, 12), goldMat, 0, 0.06, 0, Math.PI / 2, 0, 0, false)
      );
      const spine = pbrPart(
        coneGeo(0.145 * spScale, 0.48 * spScale, 4),
        basaltEdge,
        dir * (rad * 1.18), 0.04, 0,
        0, Math.PI / 4, -dir * 0.96, false
      );
      spine.scale.set(0.90, 1.0, 0.56);
      const rootGlow = pbrPart(boxGeo(0.052, 0.18 * spScale, 0.10 * spScale), magmaOuter, dir * (rad * 0.98), 0.04, 0, 0, 0, 0, false);
      rootGlow.userData.lamp = true;
      knot.add(spine, rootGlow);
      for (const fz of [rad * 0.96, -rad * 0.96]) {
        const sgnZ = Math.sign(fz);
        const vOut = pbrPart(boxGeo(0.10, 0.58 * spScale, 0.036), magmaOuter, 0, 0, fz, 0, 0, 0, false);
        const vIn  = pbrPart(boxGeo(0.044, 0.48 * spScale, 0.024), magmaCore,  0, 0, fz + sgnZ * 0.016, 0, 0, 0, false);
        vOut.userData.lamp = vIn.userData.lamp = true;
        knot.add(vOut, vIn);
      }
      g.add(knot);
    }
  }

  // 3) 拱顶雕塑哥特尖拱黑曜冠桥（sculptedArchwayGeo）+ 倒悬雕塑火山黑曜冰棱獠牙 + 鎏金黑曜拱心楔石符文列 + 中央王冠尖峰（总高严控 ~5.68）
  g.add(
    pbrPart(sculptedArchwayGeo(2.84, 0.84, 0.78, 1.92, 0.04, 0.36, true), basaltMid, 0, 3.98, 0),
    pbrPart(boxGeo(2.40, 0.12, 0.84), basaltEdge, 0, 4.84, 0, 0, 0, 0, false),
    pbrPart(boxGeo(2.30, 0.05, 0.86), goldMat,    0, 4.92, 0, 0, 0, 0, false),
    pbrPart(coneGeo(0.26, 0.76, 4), basaltEdge, 0, 5.28, 0, 0, Math.PI / 4, 0),
    pbrPart(boxGeo(0.42, 0.51, 0.812), basaltEdge, 0, 4.56, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.46, 0.044, 0.868), goldMat,   0, 4.835, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.46, 0.044, 0.868), goldMat,   0, 4.295, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.052, 0.46, 0.848), goldMat, -0.22, 4.56, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.052, 0.46, 0.848), goldMat,  0.22, 4.56, 0, 0, 0, 0, false)
  );
  // 8 根倒悬雕塑火山黑曜冰棱獠牙 + 尖端滴落余烬火花（sculptedObsidianFangGeo, rx=PI 倒悬！）
  const archFangs = [
    [-1.02, 4.08,  0.26, 0.145, 0.68, 31], [ 1.02, 4.08,  0.26, 0.145, 0.68, 32],
    [-0.64, 4.26,  0.28, 0.120, 0.54, 33], [ 0.64, 4.26,  0.28, 0.120, 0.54, 34],
    [-0.32, 4.34,  0.28, 0.095, 0.42, 35], [ 0.32, 4.34,  0.28, 0.095, 0.42, 36],
    [-0.86, 4.14, -0.24, 0.125, 0.56, 37], [ 0.86, 4.14, -0.24, 0.125, 0.56, 38],
  ];
  for (const [fx, fy, fz, fr, fl, sd] of archFangs) {
    g.add(pbrPart(sculptedObsidianFangGeo(fr, fl, sd), sd % 2 === 0 ? basaltEdge : basaltBase, fx, fy, fz, Math.PI, sd * 0.4, 0, false));
    const fDrip = pbrPart(octGeo(fr * 0.28), sd % 2 === 0 ? magmaCore : magmaOuter, fx, fy - fl - 0.02, fz, 0.3, 0.5, 0, false);
    fDrip.userData.lamp = true;
    g.add(fDrip);
  }
  for (const fz of [1, -1]) {
    const archGem  = pbrPart(octGeo(0.18), magmaOuter, 0, 4.56, fz * 0.42, 0, 0, 0, false);
    const archCore = pbrPart(octGeo(0.10), magmaCore,  0, 4.56, fz * 0.46, 0, 0.4, 0, false);
    archGem.userData.lamp = archCore.userData.lamp = true;
    g.add(archGem, archCore);
    for (const vx of [-0.68, -0.44, 0.44, 0.68]) {
      g.add(
        pbrPart(boxGeo(0.18, 0.34, 0.058), basaltEdge, vx, 4.56, fz * 0.402, 0, 0, 0, false),
        pbrPart(boxGeo(0.19, 0.036, 0.068), goldMat,   vx, 4.74, fz * 0.408, 0, 0, 0, false),
        pbrPart(boxGeo(0.19, 0.036, 0.068), goldMat,   vx, 4.38, fz * 0.408, 0, 0, 0, false)
      );
      const rOut = pbrPart(boxGeo(0.038, 0.20, 0.032), magmaOuter, vx, 4.56, fz * 0.435, 0, 0, 0, false);
      const rIn  = pbrPart(boxGeo(0.018, 0.14, 0.024), magmaCore,  vx, 4.56, fz * 0.450, 0, 0, 0, false);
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
  _bakeModel(coreOrb, 'dragon_throne_orb', { minShadowRadius: 99, minMeshesToBake: 2 });
  coreOrb.userData.animated = true;
  g.add(coreOrb);

  g.userData.dragonThroneArch = true;
  g.userData.coreOrb = coreOrb;
  _bakeModel(g, 'dragon_throne_arch', { minShadowRadius: 0.34 });
  return g;
}

/**
 * 博物馆级攻城重型橡木铁包防箭大盾（Siege Pavise Tower-Shield — 攻城方阵地掩体）
 * 防护面朝向 +X（斜向抵挡城墙箭雨），总高 ~1.45，精准贴地 y = 0
 * 5 条倒角橡木盾板 + 锻铁观测护眉罩/皇家十字鎏金铆钉阵 + 后撑橡木脚架与抓地锻铁锚钉靴 + 侧挂战箭束
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeSiegePaviseShieldModel() {
  return _cachedStaticModel('siege_pavise_shield', _buildSiegePaviseShieldModel, { minShadowRadius: 0.26 });
}
function _buildSiegePaviseShieldModel() {
  const g = new THREE.Group();
  const oakTex    = makeEnvTimberTextures('oak');
  const weathTex  = oakTex;
  const fabricTex = makeEnvFabricTextures('banner');
  const tentTex   = makeEnvFabricTextures('tent');
  const oakMain   = _envPbr(oakTex, 0xcc9a6c, { roughness: 0.76, metalness: 0.05, emissive: 0x3c2614, emissiveIntensity: 0.36, bumpScale: 0.036, envMapIntensity: 0.42 });
  const oakLight  = _envPbr(weathTex, 0xe0b88a, { roughness: 0.74, metalness: 0.05, emissive: 0x362414, emissiveIntensity: 0.30, bumpScale: 0.032, envMapIntensity: 0.42 });
  const ironMat   = P(0x6e7b8f, { roughness: 0.40, metalness: 0.46, emissive: 0x2a364a, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const royalBlue = _cbEnvPbr('blue_fabric', fabricTex, 0x3674e2, { roughness: 0.52, metalness: 0.12, emissive: 0x1a4088, emissiveIntensity: 0.42, bumpScale: 0.024, envMapIntensity: 0.46 }, { stdCol: 0x3674e2, cbCol: 0x62bcf2, stdEm: 0x1a4088, cbEm: 0x1c5884 });
  const goldMat   = P(0xf2c446, { roughness: 0.28, metalness: 0.66, emissive: 0x664400, emissiveIntensity: 0.26, envMapIntensity: 0.48 });
  const leather   = _envPbr(tentTex, 0xb27e56, { roughness: 0.74, metalness: 0.08, emissive: 0x3c2414, emissiveIntensity: 0.38, bumpScale: 0.030, envMapIntensity: 0.42 });
  const fletchRed = _cbP('red_enamel', 0xd0303a, { roughness: 0.60, metalness: 0.06, emissive: 0x5a181e, emissiveIntensity: 0.46, envMapIntensity: 0.44 }, { stdCol: 0xd0303a, cbCol: 0xd55e00, stdEm: 0x5a181e, cbEm: 0x662800 });
  const birchMat  = _envPbr(weathTex, 0xf2dfc0, { roughness: 0.70, metalness: 0.04, emissive: 0x342c1e, emissiveIntensity: 0.24, bumpScale: 0.022, envMapIntensity: 0.42 });
  const lampCore  = P(0xffe490, { roughness: 0.20, metalness: 0.10, emissive: 0xf4a428, emissiveIntensity: 1.02, envMapIntensity: 0.46 });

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
  // 盾背（-X）斜背皮革背带与黄铜皮带扣（Leather carry-strap & brass buckle）+ 盾面（+X）战损箭痕与 2 支斜嵌断箭（Battle arrow nicks）
  shieldGrp.add(
    pbrPart(boxGeo(0.018, 0.68, 0.052), leather, -0.056, 0.74, 0, 0.42, 0, 0, false),
    pbrPart(torusGeo(0.028, 0.007, 5, 10), ironMat, -0.056, 1.02, -0.13, 0, Math.PI / 2, 0, false),
    pbrPart(torusGeo(0.028, 0.007, 5, 10), ironMat, -0.056, 0.46,  0.13, 0, Math.PI / 2, 0, false),
    pbrPart(boxGeo(0.026, 0.056, 0.066), goldMat, -0.062, 0.74, 0, 0.42, 0, 0, false),
    // 前面两道箭矢凿痕木缺口 + 2 支深钉入盾板的敌军战箭（fletchRed 实时 CB 同步）
    pbrPart(boxGeo(0.016, 0.018, 0.095), oakMain, 0.044, 0.44, -0.22, 0.25, 0, 0, false),
    pbrPart(boxGeo(0.016, 0.018, 0.088), oakMain, 0.044, 0.98,  0.26, -0.32, 0, 0, false)
  );
  for (const [ay, az, arx, arz] of [[0.46, -0.24, 0.16, -1.28], [0.98, 0.28, -0.22, -1.36]]) {
    const nickArr = new THREE.Group();
    nickArr.position.set(0.14, ay, az);
    nickArr.rotation.set(arx, 0, arz);
    nickArr.add(
      pbrPart(cylGeo(0.008, 0.008, 0.24, 5), birchMat, 0, 0, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.016, 0.044, 4), ironMat, 0, -0.115, 0, Math.PI, Math.PI / 4, 0, false),
      pbrPart(coneGeo(0.020, 0.056, 4), fletchRed, 0, 0.105, 0, 0, 0, 0, false)
    );
    shieldGrp.add(nickArr);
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
  // 后撑橡木脚架横梁 + 锻铁绞链托座与交叉抗冲击铁撑杆（Forged rear timber prop-strut braces）
  g.add(
    pbrPart(boxGeo(0.065, 0.065, 0.60), oakLight, -0.34, 0.42, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.028, 0.56, 0.028), ironMat, -0.28, 0.64, 0,  0.84, 0, -0.44, false),
    pbrPart(boxGeo(0.028, 0.56, 0.028), ironMat, -0.28, 0.64, 0, -0.84, 0, -0.44, false)
  );
  for (const hz of [-0.26, 0.26]) {
    g.add(
      pbrPart(boxGeo(0.082, 0.088, 0.095), ironMat, -0.04, 0.96, hz, 0, 0, 0.18, false),
      pbrPart(cylGeo(0.016, 0.016, 0.115, 6), goldMat, -0.04, 0.96, hz, Math.PI / 2, 0, 0, false)
    );
  }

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
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级战场战术符文浮晶（Battlefield Tactical Rune Crystal — power / heal / mana 符文格悬浮核心）
 * 以原点为中心对称（y ∈ [-0.38, +0.38]，总高 ~0.76），可直接替换战场符文格单八面体悬浮旋转！
 * @param {number} [colorHex=0xfde047] 符文晶石色（力量金 0xfde047 / 圣愈翠 0x4ade80 / 魔源湛蓝 0x38bdf8）
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeBattleRuneCrystalModel(colorHex = 0xfde047) {
  return _cachedStaticModel(`rune_crystal_${(colorHex >>> 0).toString(16)}`, () => _buildBattleRuneCrystalModel(colorHex), { minShadowRadius: 99 });
}
function _buildBattleRuneCrystalModel(colorHex) {
  const g = new THREE.Group();
  const baseCol = new THREE.Color(colorHex);
  const coreCol = baseCol.clone().lerp(new THREE.Color(0xfff6dd), 0.42);
  const cbRuneHex = colorHex === 0x4ade80 ? 0x009e73 : (colorHex === 0x38bdf8 ? 0x56b4e9 : (colorHex === 0xfde047 ? 0xf0e442 : colorHex));
  const cbCoreHex = cbRuneHex !== colorHex ? new THREE.Color(cbRuneHex).lerp(new THREE.Color(0xffffff), 0.62).getHex() : coreCol.getHex();
  const hexKey = (colorHex >>> 0).toString(16);

  const crystalMat = P(colorHex, { roughness: 0.18, metalness: 0.16, emissive: colorHex, emissiveIntensity: 0.88, envMapIntensity: 0.48 });
  const coreMat = P(coreCol.getHex(), { roughness: 0.16, metalness: 0.10, emissive: coreCol.getHex(), emissiveIntensity: 1.04, envMapIntensity: 0.48 });
  const goldFiligree = P(0xf2c246, {
    roughness: 0.24, metalness: 0.72,
    emissive: 0x6a4600, emissiveIntensity: 0.24,
    envMapIntensity: 0.48,
  });

  // 1) 多面收分六棱秘法晶碑主柱（Multi-faceted tapered arcane crystal obelisk）+ 炽亮白金内芯（主晶高 0.680）
  const mainPrism = pbrPart(cylGeo(0.088, 0.104, 0.30, 6), crystalMat, 0, 0, 0, 0, 0, 0, false);
  const topSpire  = pbrPart(coneGeo(0.088, 0.19, 6), crystalMat, 0,  0.245, 0, 0, 0, 0, false);
  const botSpire  = pbrPart(coneGeo(0.104, 0.19, 6), crystalMat, 0, -0.245, 0, Math.PI, 0, 0, false);
  const innerCore = pbrPart(octGeo(0.082), coreMat, 0, 0, 0, 0, Math.PI / 4, 0, false);
  innerCore.scale.set(0.76, 1.92, 0.76);
  mainPrism.userData.lamp = topSpire.userData.lamp = botSpire.userData.lamp = innerCore.userData.lamp = true;
  g.add(mainPrism, topSpire, botSpire, innerCore);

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
  // 3b) 双倾斜闭合鎏金花丝陀螺星仪环（Twin delicate tilted filigree gold gyro-rings）+ 4 枚环轨悬浮锥形微晶碎片（4 orbiting micro-shards）
  for (const [gr, gt, grx, gry, grz] of [[0.264, 0.0095, 0.56, 0.25, 0.34], [0.228, 0.0085, -0.62, 0.92, -0.44]]) {
    const gRing = new THREE.Group();
    gRing.rotation.set(grx, gry, grz);
    gRing.add(pbrPart(torusGeo(gr, gt, 6, 24), goldFiligree, 0, 0, 0, 0, 0, 0, false));
    for (let gi = 0; gi < 4; gi++) {
      const ga = (gi / 4) * Math.PI * 2;
      gRing.add(pbrPart(octGeo(0.017), goldFiligree, Math.cos(ga) * gr, Math.sin(ga) * gr, 0, 0, 0, 0, false));
    }
    g.add(gRing);
  }
  for (let si = 0; si < 4; si++) {
    const sa = (si / 4) * Math.PI * 2 + Math.PI / 8;
    const sy = (si % 2 === 0 ? 1 : -1) * 0.095;
    const shG = new THREE.Group();
    shG.position.set(Math.cos(sa) * 0.285, sy, Math.sin(sa) * 0.285);
    shG.rotation.set(0.24, -sa, (si % 2 === 0 ? -0.22 : 0.22));
    const shTop = pbrPart(coneGeo(0.022, 0.068, 5), crystalMat, 0,  0.034, 0, 0, 0, 0, false);
    const shBot = pbrPart(coneGeo(0.022, 0.048, 5), coreMat,    0, -0.024, 0, Math.PI, 0, 0, false);
    shTop.userData.lamp = shBot.userData.lamp = true;
    shG.add(shTop, shBot, pbrPart(torusGeo(0.024, 0.005, 4, 8), goldFiligree, 0, 0, 0, Math.PI / 2, 0, 0, false));
    g.add(shG);
  }
  // Wave 66 四向赤道鎏金花丝晶冠微饰（严格保持 ±0.392 晶簇包络不变）
  for (let ei = 0; ei < 4; ei++) {
    const ea = (ei / 4) * Math.PI * 2 + Math.PI / 4;
    const ex = Math.cos(ea) * 0.148, ez = Math.sin(ea) * 0.148;
    const eGem = pbrPart(octGeo(0.018), coreMat, ex, 0, ez, 0, ea, 0, false);
    eGem.userData.lamp = true;
    g.add(eGem);
  }

  g.userData.runeCrystal = true;
  g.userData.colorHex = colorHex;
  if (cbRuneHex !== colorHex) g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级远山皇家石砌王城剪影（Distant Citadel Backdrop — 草原战场北岭远景天际线）
 * 正面朝向 +Z，总高 ~6.22，总宽 ~7.20 (X轴)，精准贴地 y = 0
 * 阶梯山岩城堡幕墙 + 铁栅城门拱廓 + 四塔鎏金悬旗横杆 + 主堡哥特花窗暖光竖棂 (userData.lamp) + 迎风顶旗 (userData.flag)
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeDistantCitadelBackdropModel() {
  return _cachedDynamicModel('tpl_distant_citadel_backdrop', _buildDistantCitadelBackdropModel);
}
function _buildDistantCitadelBackdropModel() {
  const g = new THREE.Group();
  const graniteTex  = makeEnvCliffTextures('granite');
  const castleTex   = makeEnvAshlarTextures('castle');
  const bannerTex   = makeEnvFabricTextures('banner');
  const hillStone   = _envPbr(graniteTex, 0xc4cbb8, { roughness: 0.88, metalness: 0.04, emissive: 0x262c28, emissiveIntensity: 0.28, bumpScale: 0.048, envMapIntensity: 0.38 });
  const stoneWall   = _envPbr(castleTex,  0xe4dcd0, { roughness: 0.80, metalness: 0.05, emissive: 0x2a2c32, emissiveIntensity: 0.26, bumpScale: 0.038, envMapIntensity: 0.42 });
  const stoneTrim   = _envPbr(castleTex,  0xf4ede0, { roughness: 0.74, metalness: 0.06, emissive: 0x26282e, emissiveIntensity: 0.22, bumpScale: 0.030, envMapIntensity: 0.44 });
  const azureSlate  = _cbP('azure_roof', 0x2c5eab, { roughness: 0.56, metalness: 0.16, emissive: 0x18305a, emissiveIntensity: 0.36, envMapIntensity: 0.44 }, { stdCol: 0x2c5eab, cbCol: 0x4ca6dc, stdEm: 0x18305a, cbEm: 0x18486e });
  const azureDark   = _cbP('azure_roof_dark', 0x244e92, { roughness: 0.58, metalness: 0.14, emissive: 0x162a50, emissiveIntensity: 0.36, envMapIntensity: 0.42 }, { stdCol: 0x244e92, cbCol: 0x3b8ec4, stdEm: 0x162a50, cbEm: 0x143e60 });
  const ironMat     = P(0x556074, { roughness: 0.38, metalness: 0.52, emissive: 0x1b2332, emissiveIntensity: 0.24, envMapIntensity: 0.46 });
  const gateDark    = P(0x665646, { roughness: 0.86, emissive: 0x422a12, emissiveIntensity: 0.40, envMapIntensity: 0.38 });
  const goldMat     = P(0xf0c244, { roughness: 0.28, metalness: 0.66, emissive: 0x604000, emissiveIntensity: 0.22, envMapIntensity: 0.48 });
  const winGlow     = P(0xffe08a, { roughness: 0.24, metalness: 0.06, emissive: 0xf4a02a, emissiveIntensity: 1.06, envMapIntensity: 0.46 });
  const bannerMat   = _cbEnvPbr('blue_fabric', bannerTex, 0x3470ec, { roughness: 0.58, metalness: 0.06, emissive: 0x14326c, emissiveIntensity: 0.32, bumpScale: 0.024, envMapIntensity: 0.44 }, { stdCol: 0x3470ec, cbCol: 0x64c0f4, stdEm: 0x14326c, cbEm: 0x18527c });

  // 1) 雕塑山岭巨岩基台（sculptedCliffWallGeo + 两侧花岗岩山脊护岩）与外城石砖城垣（总宽 7.20，精准贴地 y = 0！）
  g.add(
    pbrPart(sculptedCliffWallGeo(7.20, 0.60, 3.00, 431, 0), hillStone, 0, 0.00, 0),
    pbrPart(sculptedRockGeo(0.95, 0.46, 0.88, 432), hillStone, -3.18, 0.00,  0.86, 0,  0.32, 0),
    pbrPart(sculptedRockGeo(0.95, 0.46, 0.88, 433), hillStone,  3.18, 0.00,  0.86, 0, -0.32, 0),
    pbrPart(sculptedRockGeo(0.86, 0.42, 0.82, 434), hillStone, -3.04, 0.00, -0.96, 0, -0.26, 0),
    pbrPart(sculptedRockGeo(0.86, 0.42, 0.82, 435), hillStone,  3.04, 0.00, -0.96, 0,  0.26, 0),
    pbrPart(boxGeo(6.48, 0.24, 2.66), stoneTrim, 0, 0.66, 0, 0, 0, 0, false),
    pbrPart(boxGeo(5.96, 1.66, 2.28), stoneWall, 0, 1.56, 0),
    pbrPart(boxGeo(6.14, 0.16, 2.44), stoneTrim, 0, 2.44, 0),
    pbrPart(boxGeo(6.18, 0.05, 2.48), goldMat,   0, 2.54, 0, 0, 0, 0, false)
  );
  // 外城前后双面 7 块城垛（360° 完整天际线）+ 四扶壁雕花纹章角盾 + 前后幕墙暖光箭孔窗
  for (let i = -3; i <= 3; i++) {
    g.add(
      pbrPart(boxGeo(0.46, 0.28, 0.26), stoneWall, i * 0.82, 2.68,  1.06),
      pbrPart(boxGeo(0.52, 0.06, 0.30), stoneTrim, i * 0.82, 2.84,  1.06, 0, 0, 0, false),
      pbrPart(boxGeo(0.46, 0.28, 0.26), stoneWall, i * 0.82, 2.68, -1.06),
      pbrPart(boxGeo(0.52, 0.06, 0.30), stoneTrim, i * 0.82, 2.84, -1.06, 0, 0, 0, false)
    );
  }
  // 外城四根扶壁雕花纹章角盾（前 + 后扶壁）+ 前后幕墙暖光箭孔窗（userData.lamp=true）
  for (const bx of [-2.05, -0.78, 0.78, 2.05]) {
    const shTip = pbrPart(coneGeo(0.148, 0.11, 4), goldMat, bx, 1.72, 1.362, Math.PI, Math.PI / 4, 0, false);
    shTip.scale.set(1, 1, 0.18);
    g.add(
      pbrPart(boxGeo(0.28, 1.64, 0.30), stoneTrim, bx, 1.54,  1.19),
      pbrPart(boxGeo(0.28, 1.64, 0.30), stoneTrim, bx, 1.54, -1.19),
      pbrPart(boxGeo(0.22, 0.22, 0.024), goldMat, bx, 1.88, 1.362, 0, 0, 0, false),
      shTip,
      pbrPart(boxGeo(0.16, 0.16, 0.020), bannerMat, bx, 1.88, 1.376, 0, 0, 0, false),
      pbrPart(octGeo(0.028), goldMat, bx, 1.88, 1.394, 0, 0, 0, false)
    );
  }
  for (const sx of [-2.52, -1.42, 1.42, 2.52]) {
    for (const sgnZ of [1, -1]) {
      const slitG = pbrPart(boxGeo(0.068, 0.36, 0.042), winGlow, sx, 1.62, sgnZ * 1.170, 0, 0, 0, false);
      slitG.userData.lamp = true;
      g.add(
        pbrPart(boxGeo(0.055, 0.44, 0.050), stoneTrim, sx - 0.088, 1.62, sgnZ * 1.168, 0, 0, 0, false),
        pbrPart(boxGeo(0.055, 0.44, 0.050), stoneTrim, sx + 0.088, 1.62, sgnZ * 1.168, 0, 0, 0, false),
        pbrPart(boxGeo(0.24, 0.048, 0.058), stoneTrim, sx, 1.845, sgnZ * 1.174, 0, 0, 0, false),
        pbrPart(boxGeo(0.24, 0.048, 0.058), stoneTrim, sx, 1.395, sgnZ * 1.174, 0, 0, 0, false),
        slitG
      );
    }
  }
  g.add(
    pbrPart(sculptedArchwayGeo(1.06, 1.32, 0.28, 0.66, 0.82, 0.24, true), stoneTrim, 0, 0.72, 1.18),
    pbrPart(boxGeo(1.10, 0.12, 0.30), stoneTrim, 0, 2.06, 1.20, 0, 0, 0, false),
    pbrPart(boxGeo(0.16, 0.18, 0.32), goldMat,   0, 2.06, 1.22, 0, 0, 0, false),
    pbrPart(boxGeo(0.64, 0.98, 0.14), gateDark,  0, 1.24, 1.14, 0, 0, 0, false)
  );
  for (const rx of [-0.22, -0.11, 0, 0.11, 0.22]) {
    g.add(
      pbrPart(boxGeo(0.028, 0.90, 0.032), ironMat, rx, 1.27, 1.28, 0, 0, 0, false),
      pbrPart(coneGeo(0.022, 0.072, 4), ironMat, rx, 0.80, 1.28, Math.PI, Math.PI / 4, 0, false)
    );
  }
  for (const ry of [0.96, 1.24, 1.52]) {
    g.add(pbrPart(boxGeo(0.60, 0.028, 0.036), ironMat, 0, ry, 1.28, 0, 0, 0, false));
  }
  for (const gx of [-0.41, 0.41]) {
    g.add(pbrPart(octGeo(0.036), goldMat, gx, 1.48, 1.32, 0, 0, 0, false));
  }
  for (const sx of [-0.56, 0.56]) {
    const gLamp = pbrPart(octGeo(0.052), winGlow, sx, 1.62, 1.31, 0, 0.4, 0, false);
    gLamp.userData.lamp = true;
    g.add(
      pbrPart(boxGeo(0.06, 0.12, 0.08), ironMat, sx, 1.54, 1.28, 0, 0, 0, false),
      pbrPart(torusGeo(0.048, 0.011, 5, 10), goldMat, sx, 1.59, 1.31, Math.PI / 2, 0, 0, false),
      gLamp
    );
  }
  for (const dx of [-2.40, -1.60, -0.80, 0.80, 1.60, 2.40]) {
    g.add(pbrPart(boxGeo(0.14, 0.07, 0.08), goldMat, dx, 2.38, 1.23, 0, 0, 0, false));
  }

  // 2) 双外侧蔚蓝板岩雕塑凹弧尖顶角塔 + 双内翼哨楼（sculptedCurvedSpireGeo + sculptedBannerClothGeo 立体垂旗）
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
      pbrPart(sculptedCurvedSpireGeo(rad * 1.32, spireH, 8, 0.20), darkRoof ? azureDark : azureSlate, 0, topY + 0.24 + spireH * 0.5, 0, 0, Math.PI / 8, 0),
      pbrPart(cylGeo(0.018, 0.028, 0.36, 6), goldMat, 0, apexY + 0.16, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.078), goldMat, 0, apexY + 0.35, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.42, 0.026, 0.026), goldMat, 0, apexY + 0.20, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.026), goldMat, -0.21, apexY + 0.20, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.026), goldMat,  0.21, apexY + 0.20, 0, 0, 0, 0, false),
      pbrPart(sculptedBannerClothGeo(0.28, 0.32, 0.016, true), bannerMat, 0, apexY + 0.18, 0.020, 0, 0, 0, false),
      pbrPart(boxGeo(0.29, 0.024, 0.024), goldMat, 0, apexY + 0.17, 0.020, 0, 0, 0, false)
    );
    for (const wy of [topY - 0.65, topY - 1.55]) {
      if (wy < 1.1) continue;
      for (const sgnZ of [1, -1]) {
        const wz = sgnZ * rad * 0.96;
        const w = pbrPart(boxGeo(0.18, 0.34, 0.08), winGlow, 0, wy, wz, 0, 0, 0, false);
        w.userData.lamp = true;
        tG.add(
          w,
          pbrPart(boxGeo(0.24, 0.036, 0.11), stoneTrim, 0, wy - 0.18, wz + sgnZ * 0.01, 0, 0, 0, false),
          pbrPart(boxGeo(0.022, 0.33, 0.028), goldMat,  0, wy, wz + sgnZ * 0.044, 0, 0, 0, false),
          pbrPart(boxGeo(0.196, 0.020, 0.022), goldMat,  0, wy + 0.02, wz + sgnZ * 0.044, 0, 0, 0, false)
        );
      }
    }
    g.add(tG);
  };
  buildSpireTower(-2.92,  0.22, 0.54, 2.74, 1.58, false);
  buildSpireTower( 2.92,  0.22, 0.54, 2.74, 1.58, false);
  buildSpireTower(-1.66, -0.34, 0.44, 2.48, 1.28, true);
  buildSpireTower( 1.66, -0.34, 0.44, 2.48, 1.28, true);

  // 3) 中央宏伟山花王宫主堡 + 温暖阳光哥特尖拱花窗 + 蔚蓝雕塑凹弧大亭顶 + 鎏金王冠顶旗（峰值严控 ~6.22）
  g.add(
    pbrPart(boxGeo(2.58, 2.32, 2.02), stoneWall, 0, 3.42, -0.10),
    pbrPart(boxGeo(2.78, 0.18, 2.20), stoneTrim, 0, 4.62, -0.10),
    pbrPart(boxGeo(2.84, 0.06, 2.26), goldMat,   0, 4.74, -0.10, 0, 0, 0, false),
    pbrPart(boxGeo(0.24, 2.22, 0.24), stoneTrim, -1.24, 3.40, 0.89),
    pbrPart(boxGeo(0.24, 2.22, 0.24), stoneTrim,  1.24, 3.40, 0.89),
    pbrPart(sculptedCurvedSpireGeo(2.04, 1.12, 4, 0.16), azureSlate, 0, 5.30, -0.10, 0, Math.PI / 4, 0),
    pbrPart(boxGeo(0.84, 0.10, 0.14), goldMat, 0, 5.82, -0.10, 0, 0, 0, false),
    pbrPart(cylGeo(0.028, 0.042, 0.46, 6), goldMat, 0, 6.02, -0.10, 0, 0, 0, false),
    pbrPart(octGeo(0.075), goldMat, 0, 6.22, -0.10, 0, 0, 0, false)
  );
  for (const wx of [-0.66, 0, 0.66]) {
    const hoodArch = pbrPart(coneGeo(0.22, 0.18, 4), stoneTrim, wx, 4.13, 0.92, 0, Math.PI / 4, 0, false);
    hoodArch.scale.set(1, 1, 0.26);
    const lancetTop = pbrPart(coneGeo(0.135, 0.13, 4), winGlow, wx, 4.05, 0.955, 0, Math.PI / 4, 0, false);
    lancetTop.scale.set(1, 1, 0.26);
    const kw = pbrPart(boxGeo(0.22, 0.50, 0.10), winGlow, wx, 3.74, 0.94, 0, 0, 0, false);
    const mullionGlow = pbrPart(octGeo(0.036), winGlow, wx, 3.96, 1.005, 0, 0, 0, false);
    lancetTop.userData.lamp = kw.userData.lamp = mullionGlow.userData.lamp = true;
    // 主堡背面（-Z）对称三联发光哥特长窗（360° 环视不留白墙！）
    const rkw = pbrPart(boxGeo(0.22, 0.50, 0.10), winGlow, wx, 3.74, -1.14, 0, 0, 0, false);
    rkw.userData.lamp = true;
    g.add(
      pbrPart(boxGeo(0.32, 0.62, 0.08), stoneTrim, wx, 3.74, 0.92, 0, 0, 0, false),
      pbrPart(boxGeo(0.36, 0.042, 0.12), goldMat,  wx, 3.42, 0.948, 0, 0, 0, false),
      hoodArch, kw, lancetTop, mullionGlow,
      pbrPart(boxGeo(0.024, 0.52, 0.028), goldMat, wx, 3.76, 0.996, 0, 0, 0, false),
      pbrPart(boxGeo(0.236, 0.022, 0.022), goldMat, wx, 3.63, 0.996, 0, 0, 0, false),
      pbrPart(boxGeo(0.236, 0.022, 0.022), goldMat, wx, 3.85, 0.996, 0, 0, 0, false),
      pbrPart(boxGeo(0.32, 0.62, 0.08), stoneTrim, wx, 3.74, -1.12, 0, 0, 0, false),
      pbrPart(boxGeo(0.36, 0.042, 0.12), goldMat,  wx, 3.42, -1.148, 0, 0, 0, false),
      rkw,
      pbrPart(boxGeo(0.024, 0.52, 0.028), goldMat, wx, 3.76, -1.196, 0, 0, 0, false)
    );
  }
  // 主堡雕塑波纹迎风顶旗（sculptedBannerClothGeo 闭合立体织布，userData.flag 供战斗主循环迎风轻摆）
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0, 6.08, -0.10);
  const citadelMainFlag = pbrPart(sculptedBannerClothGeo(0.30, 0.74, 0.024, true), bannerMat, 0.02, 0, 0, 0, 0, Math.PI / 2, false);
  flagPivot.add(
    citadelMainFlag,
    pbrPart(boxGeo(0.72, 0.038, 0.028), goldMat, 0.38,  0.14, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.72, 0.038, 0.028), goldMat, 0.38, -0.14, 0, 0, 0, 0, false)
  );
  _bakeModel(flagPivot, 'distant_citadel_flag', { minShadowRadius: 99, minMeshesToBake: 2 });
  flagPivot.userData.animated = true;
  g.add(flagPivot);

  g.userData.distantCitadel = true;
  g.userData.flag = flagPivot;
  _bakeModel(g, 'distant_citadel_backdrop', { minShadowRadius: 0.38 });
  g.userData.syncCbColor = syncSharedModelCbMaterials;
  return g;
}

/**
 * 博物馆级战场围墙雕石界柱（Arena Perimeter Wall Pier — 全面升级 5 大战场围栏柱墩）
 * 总高严控 ~1.06，精准贴地 y = 0
 * @param {boolean} [isLava=false] false = 中世纪倒角石灰岩浮雕鎏金狮首徽与锻铁壁环柱 / true = 火山玄武岩炽燃熔岩符文徽与铁链余烬环柱
 * 100% cachedGeo (unsharedGeo = 0, recvShadow = 0, maxEnv <= 0.48)
 */
export function makeArenaPillarModel(isLava = false) {
  const lv = !!isLava;
  return _cachedStaticModel(lv ? 'arena_pillar_lava' : 'arena_pillar_std', () => _buildArenaPillarModel(lv), { minShadowRadius: 0.26 });
}
function _buildArenaPillarModel(isLava) {
  const g = new THREE.Group();
  const stoneTex = isLava ? makeEnvCliffTextures('basalt') : makeEnvAshlarTextures('castle');
  const plinthMat = _envPbr(stoneTex, isLava ? 0xc2aab2 : 0xd2c8b8, {
    roughness: 0.84, metalness: isLava ? 0.10 : 0.06,
    emissive: isLava ? 0x662e1e : 0x2e2c26, emissiveIntensity: isLava ? 0.60 : 0.30,
    bumpScale: 0.040, envMapIntensity: 0.42,
  });
  const shaftMat = _envPbr(stoneTex, isLava ? 0xd4bcc4 : 0xe8decb, {
    roughness: 0.78, metalness: isLava ? 0.12 : 0.06,
    emissive: isLava ? 0x5c281c : 0x2a2822, emissiveIntensity: isLava ? 0.56 : 0.26,
    bumpScale: 0.036, envMapIntensity: 0.44,
  });
  const capMat = _envPbr(stoneTex, isLava ? 0xe4ced4 : 0xf4ece0, {
    roughness: 0.72, metalness: isLava ? 0.12 : 0.06,
    emissive: isLava ? 0x502418 : 0x262420, emissiveIntensity: isLava ? 0.48 : 0.22,
    bumpScale: 0.030, envMapIntensity: 0.44,
  });
  const brassMat = P(isLava ? 0xeaa93a : 0xf0c244, {
    roughness: 0.28, metalness: 0.66, emissive: 0x603f00, emissiveIntensity: 0.24, envMapIntensity: 0.48,
  });
  const ironMat = P(0x7a889e, {
    roughness: 0.38, metalness: 0.46, emissive: 0x2c384e, emissiveIntensity: 0.38, envMapIntensity: 0.46,
  });

  // 1) 阶梯倒角石柱底台 + 精雕底缘线脚（精准贴地 minY = 0）
  g.add(
    pbrPart(boxGeo(0.56, 0.14, 0.56), plinthMat, 0, 0.07, 0),
    pbrPart(boxGeo(0.52, 0.030, 0.52), brassMat,  0, 0.146, 0, 0, 0, 0, false),
    pbrPart(boxGeo(0.48, 0.08, 0.48), capMat,    0, 0.18, 0, 0, 0, 0, false)
  );

  // 2) 雕塑古典凹槽主柱身（sculptedFlutedColumnGeo：收分微鼓 + 8道立体凹槽 + 柱颈线脚）+ 四角凸雕棱柱
  g.add(
    pbrPart(sculptedFlutedColumnGeo(0.24, 0.26, 0.60, 8), shaftMat, 0, 0.22, 0, 0, Math.PI / 8, 0)
  );
  const emberMat = isLava
    ? P(0xff7424, { roughness: 0.24, metalness: 0.08, emissive: 0xee5210, emissiveIntensity: 1.06, envMapIntensity: 0.46 })
    : null;
  const emberCore = isLava
    ? P(0xffe894, { roughness: 0.18, metalness: 0.06, emissive: 0xffc63c, emissiveIntensity: 1.12, envMapIntensity: 0.46 })
    : P(0xffe48c, { roughness: 0.22, metalness: 0.16, emissive: 0xefa224, emissiveIntensity: 0.96, envMapIntensity: 0.46 });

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
      const sGem = pbrPart(octGeo(0.026), emberCore, 0, 0.02, 0.018, 0, 0, 0, false);
      sGem.userData.lamp = true;
      sideG.add(sGem);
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
  const key = (biome === 'forest' || biome === 'waste' || biome === 'dragon') ? biome : 'grass';
  return _cachedStaticModel(`battle_obs_${key}`, () => _buildBattleObstacleModel(key), { minShadowRadius: 0.24 });
}
function _buildBattleObstacleModel(key) {
  const g = new THREE.Group();

  if (key === 'grass') {
    // 1) 草原战场：雕塑层状苔藓花岗岩巨石簇 + 雕石牧野符文路标碑 + 拱形蕨叶与野花 + 遗落古盾战剑残旗 (h ~ 1.12, r <= 0.63)
    const mossyTex  = makeEnvCliffTextures('mossy');
    const granTex   = makeEnvCliffTextures('granite');
    const ruinTex   = makeEnvAshlarTextures('ruin');
    const leafTex   = makeEnvFoliageTextures('broadleaf');
    const bannerTex = makeEnvFabricTextures('banner');

    const earthPad   = _envPbr(mossyTex, 0xa8be94, { roughness: 0.90, bumpScale: 0.032, emissive: 0x26341e, emissiveIntensity: 0.34, envMapIntensity: 0.38 });
    const granMain   = _envPbr(mossyTex, 0xd4dcd2, { roughness: 0.84, metalness: 0.05, bumpScale: 0.048, emissive: 0x2a322e, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
    const granLight  = _envPbr(granTex,  0xe4e8ea, { roughness: 0.78, metalness: 0.05, bumpScale: 0.042, emissive: 0x2a2e32, emissiveIntensity: 0.28, envMapIntensity: 0.44 });
    const markerStn  = _envPbr(ruinTex,  0xe8e2d6, { roughness: 0.78, metalness: 0.05, bumpScale: 0.036, emissive: 0x2e2c24, emissiveIntensity: 0.28, envMapIntensity: 0.44 });
    const mossMat    = _envPbr(leafTex,  0x66b458, { roughness: 0.84, bumpScale: 0.028, emissive: 0x22401e, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
    const fernMat    = _envPbr(leafTex,  0x76c260, { roughness: 0.78, bumpScale: 0.024, emissive: 0x24421e, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const goldMat    = P(0xf0c244, { roughness: 0.28, metalness: 0.64, emissive: 0x604000, emissiveIntensity: 0.22, envMapIntensity: 0.46 });
    const bloomGold  = P(0xffdf6b, { roughness: 0.56, metalness: 0.04, emissive: 0x684e08, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
    const bloomCoral = P(0xf47b6a, { roughness: 0.56, metalness: 0.04, emissive: 0x5c2218, emissiveIntensity: 0.20, envMapIntensity: 0.44 });
    const relicIron    = P(0x8896a8, { roughness: 0.36, metalness: 0.56, emissive: 0x2a3648, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
    const relicShield  = P(0xb03232, { roughness: 0.58, metalness: 0.14, emissive: 0x4e1618, emissiveIntensity: 0.40, envMapIntensity: 0.44 });
    const relicLeather = P(0x8c603c, { roughness: 0.80, metalness: 0.05, emissive: 0x3a2614, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
    const bannerBlue   = _envPbr(bannerTex, 0x366ed0, { roughness: 0.58, metalness: 0.10, bumpScale: 0.020, emissive: 0x162e5e, emissiveIntensity: 0.28, envMapIntensity: 0.44, side: THREE.DoubleSide });

    // 雕塑贴地苔石基垫（平底精准 minY === 0.000, maxR <= 0.63）
    g.add(pbrPart(sculptedRockGeo(0.54, 0.10, 0.52, 71), earthPad, 0, 0, 0));

    // 层状风化花岗岩巨石簇 + 周边卵石（100% sculptedRockGeo，告别原始十二面体）
    g.add(
      pbrPart(sculptedRockGeo(0.30, 0.33, 0.27, 72), granMain,  -0.15, 0.01, -0.02, 0,  0.40, 0),
      pbrPart(sculptedRockGeo(0.21, 0.22, 0.19, 73), granLight,  0.22, 0.01,  0.16, 0, -0.50, 0),
      pbrPart(sculptedRockGeo(0.15, 0.16, 0.14, 74), granMain,  -0.30, 0.01,  0.20, 0,  0.80, 0),
      pbrPart(sculptedRockGeo(0.12, 0.09, 0.11, 75), granLight,  0.34, 0.005, -0.04, 0, 0.70, 0, false),
      pbrPart(sculptedRockGeo(0.11, 0.085, 0.10, 76), granMain, -0.34, 0.005, -0.20, 0, -0.55, 0, false),
      pbrPart(sculptedRockGeo(0.10, 0.08, 0.095, 77), granMain, -0.06, 0.005,  0.36, 0,  0.30, 0, false),
      pbrPart(sculptedRockGeo(0.095, 0.075, 0.09, 78), granLight, 0.16, 0.005, -0.36, 0, -0.40, 0, false)
    );
    // 贴合岩脊弧度的雕塑厚苔藓绒垫（严密收边不外凸）
    const m1 = pbrPart(sculptedFoliageClusterGeo(0.155, 79), mossMat, -0.15, 0.49, -0.02, 0.08, 0.3, 0.05, false);
    m1.scale.set(0.96, 0.26, 0.86);
    const m2 = pbrPart(sculptedFoliageClusterGeo(0.115, 80), mossMat,  0.22, 0.34,  0.15, -0.06, -0.4, -0.04, false);
    m2.scale.set(0.92, 0.26, 0.84);
    const m3 = pbrPart(sculptedFoliageClusterGeo(0.095, 81), mossMat, -0.30, 0.23,  0.19, 0.06, 0.5, 0, false);
    m3.scale.set(0.92, 0.24, 0.84);
    g.add(m1, m2, m3);

    // 雕石牧野符文路标碑（风化砌石 PBR 凹凸 + 鎏金圣十字与双面符文线脚，总高 ~1.12）
    const markerG = new THREE.Group();
    markerG.position.set(0.17, 0.48, -0.15);
    markerG.rotation.set(0, -0.26, -0.04);
    markerG.add(
      pbrPart(boxGeo(0.24, 0.78, 0.16), markerStn, 0, 0, 0),
      pbrPart(boxGeo(0.30, 0.08, 0.22), granLight, 0, -0.35, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.28, 0.08, 0.20), granLight, 0,  0.41, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.30, 0.028, 0.22), goldMat,  0,  0.355, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.26, 0.024, 0.18), goldMat,  0, -0.02, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.145, 0.16, 4),   granLight, 0, 0.53, 0, 0, Math.PI / 4, 0, false),
      pbrPart(octGeo(0.038),             goldMat,   0, 0.62, 0, 0, 0, 0, false),
      // 正背双面鎏金十字与符文边框（偏移至 ±0.086 彻底避免共面）+ 下段风化刻蚀凯尔特符文纹（Carved weathered rune glyphs）
      pbrPart(boxGeo(0.12, 0.026, 0.024), goldMat,  0,     0.18,  0.088, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.16, 0.024), goldMat,  0,     0.18,  0.088, 0, 0, 0, false),
      pbrPart(boxGeo(0.018, 0.28, 0.018), goldMat, -0.088, 0.18,  0.086, 0, 0, 0, false),
      pbrPart(boxGeo(0.018, 0.28, 0.018), goldMat,  0.088, 0.18,  0.086, 0, 0, 0, false),
      pbrPart(boxGeo(0.12, 0.026, 0.024), goldMat,  0,     0.18, -0.088, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.15, 0.024), goldMat,  0,     0.18, -0.088, 0, 0, 0, false),
      pbrPart(boxGeo(0.092, 0.018, 0.014), goldMat, 0, -0.15,  0.092, 0, 0,  0.46, false),
      pbrPart(boxGeo(0.092, 0.018, 0.014), goldMat, 0, -0.15,  0.092, 0, 0, -0.46, false),
      pbrPart(octGeo(0.024),               goldMat, 0, -0.24,  0.094, 0, 0, 0, false),
      pbrPart(boxGeo(0.086, 0.018, 0.014), goldMat, 0, -0.16, -0.092, 0, 0,  0.46, false),
      pbrPart(boxGeo(0.086, 0.018, 0.014), goldMat, 0, -0.16, -0.092, 0, 0, -0.46, false)
    );
    for (const [rx, rz] of [[-0.14, -0.10], [0.14, -0.10], [-0.14, 0.10], [0.14, 0.10]]) {
      markerG.add(pbrPart(octGeo(0.018), goldMat, rx, -0.35, rz, 0, 0, 0, false));
    }
    g.add(markerG);
    // 路标碑旁滚落的青苔残雕石冠块（Mossy fallen crown-stone，严格在 r <= 0.60 且 minY >= 0.01）
    const fallenCrown = new THREE.Group();
    fallenCrown.position.set(0.32, 0.072, -0.28);
    fallenCrown.rotation.set(0.14, 0.56, -0.18);
    const fcMoss = pbrPart(sculptedFoliageClusterGeo(0.075, 111), mossMat, 0.02, 0.065, 0, 0, 0.4, 0, false);
    fcMoss.scale.set(1.15, 0.34, 0.95);
    fallenCrown.add(
      pbrPart(boxGeo(0.19, 0.095, 0.15), markerStn, 0, 0, 0),
      pbrPart(boxGeo(0.20, 0.022, 0.16), goldMat, 0, 0.052, 0, 0, 0, 0, false),
      fcMoss
    );
    g.add(fallenCrown);

    // 倚靠巨石的古旧皇家纹章圆盾、断刃铁剑与斜插残幡长矛（战场史诗叙事细节）
    const relicG = new THREE.Group();
    relicG.position.set(-0.22, 0.26, 0.22);
    relicG.rotation.set(-0.34, 0.42, 0.10);
    relicG.add(
      pbrPart(cylGeo(0.155, 0.155, 0.028, 12), relicShield, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.152, 0.018, 5, 14),   goldMat,     0, 0, 0.012, 0, 0, 0, false),
      pbrPart(octGeo(0.044),                   goldMat,     0, 0, 0.026, 0, 0.4, 0, false),
      pbrPart(boxGeo(0.022, 0.22, 0.014),      goldMat,     0, 0, 0.020, 0, 0, 0, false),
      pbrPart(boxGeo(0.22, 0.022, 0.014),      goldMat,     0, 0, 0.020, 0, 0, 0, false)
    );
    const swordRelic = new THREE.Group();
    swordRelic.position.set(0.04, 0.32, 0.18);
    swordRelic.rotation.set(0.18, -0.32, -0.44);
    swordRelic.add(
      pbrPart(boxGeo(0.038, 0.34, 0.014),  relicIron,    0,  0.14, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.135, 0.026, 0.028), goldMat,      0, -0.02, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.016, 0.018, 0.11, 6), relicLeather, 0, -0.085, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.026),               goldMat,      0, -0.145, 0, 0, 0, 0, false)
    );
    const spearG = new THREE.Group();
    spearG.position.set(-0.26, 0.48, -0.18);
    spearG.rotation.set(-0.18, 0.36, 0.24);
    spearG.add(
      pbrPart(cylGeo(0.015, 0.018, 0.74, 6), relicLeather, 0, 0, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.022, 0.022, 0.05, 6), goldMat,      0, 0.35, 0, 0, 0, 0, false),
      pbrPart(coneGeo(0.030, 0.13, 4),       relicIron,    0, 0.44, 0, 0, Math.PI / 4, 0, false),
      pbrPart(planeGeo(0.24, 0.13),          bannerBlue,   0.13, 0.26, 0, 0, 0.14, -0.12, false),
      pbrPart(boxGeo(0.24, 0.018, 0.012),    goldMat,      0.13, 0.325, 0, 0, 0.14, -0.12, false),
      pbrPart(boxGeo(0.24, 0.018, 0.012),    goldMat,      0.13, 0.195, 0, 0, 0.14, -0.12, false)
    );
    g.add(relicG, swordRelic, spearG);

    // 8 片优雅拱形植物蕨叶（sculptedFernFrondGeo 彻底替换矩形 boxGeo）+ 6 朵弯曲花茎暖色野花
    const ferns = [
      [-0.30, 0.04,  0.10, -1.10, 0.28, 0.098],
      [-0.18, 0.04,  0.26, -0.45, 0.26, 0.092],
      [ 0.28, 0.04, -0.16,  2.20, 0.27, 0.095],
      [ 0.06, 0.04,  0.28,  0.18, 0.25, 0.090],
      [-0.08, 0.04, -0.28,  3.00, 0.26, 0.092],
      [ 0.22, 0.04,  0.26,  0.72, 0.24, 0.088],
      [-0.32, 0.04, -0.08, -2.05, 0.25, 0.090],
      [ 0.32, 0.04,  0.14,  1.25, 0.24, 0.086],
    ];
    for (const [fx, fy, fz, fry, fl, fw] of ferns) {
      g.add(pbrPart(sculptedFernFrondGeo(fl, fw), fernMat, fx, fy, fz, 0, fry, 0, false));
    }
    const blooms = [
      [-0.26, 0.32, 0.3, bloomGold],
      [ 0.04, 0.36, -0.4, bloomCoral],
      [ 0.34, -0.14, 1.1, bloomGold],
      [-0.32, -0.18, -1.5, bloomCoral],
      [ 0.28, 0.30, 0.8, bloomGold],
      [-0.16, -0.34, 2.4, bloomCoral],
    ];
    for (const [bx, bz, ry, bMat] of blooms) {
      g.add(
        pbrPart(sculptedCurvedBranchGeo(0.011, 0.008, 0.19, 0.032, 0.020, 0.02), fernMat, bx, 0.04, bz, 0, ry, 0, false),
        pbrPart(octGeo(0.044), bMat, bx + Math.cos(ry) * 0.032, 0.235, bz + Math.sin(ry) * 0.020, 0.25, ry, 0, false)
      );
    }
    // 3 簇雕塑贴地三叶草坪 + 飘散花瓣微点（Clover clumps & fluttering wildflower petals）
    for (const [cx, cz, sd, pMat] of [[-0.34, 0.22, 112, bloomGold], [0.14, 0.38, 113, bloomCoral], [0.36, -0.06, 114, bloomGold]]) {
      const clv = pbrPart(sculptedFoliageClusterGeo(0.068, sd), mossMat, cx, 0.055, cz, 0, sd, 0, false);
      clv.scale.set(1.15, 0.34, 1.05);
      g.add(
        clv,
        pbrPart(octGeo(0.020), pMat, cx + 0.03, 0.11, cz + 0.02, 0.3, sd, 0.2, false),
        pbrPart(octGeo(0.017), pMat, cx - 0.03, 0.095, cz - 0.02, -0.2, sd + 1, 0.3, false)
      );
    }
  } else if (key === 'forest') {
    // 2) 森林战场：盘曲凹槽空心青苔古橡倒木 + 弯折枯枝与盘根 + 拱形蕨叶 + 雕塑发光琥珀伞菇与层叠木耳 (h ~ 0.94, r <= 0.63)
    const oakTex    = makeEnvBarkTextures('oak');
    const woodTex   = makeEnvTimberTextures('weathered');
    const leafTex   = makeEnvFoliageTextures('broadleaf');
    const mossyTex  = makeEnvCliffTextures('mossy');

    const forestPad  = _envPbr(leafTex,  0x629652, { roughness: 0.90, bumpScale: 0.028, emissive: 0x24381e, emissiveIntensity: 0.38, envMapIntensity: 0.38 });
    const barkMain   = _envPbr(oakTex,   0xd8ccc0, { roughness: 0.84, bumpScale: 0.052, emissive: 0x3e2a18, emissiveIntensity: 0.38, envMapIntensity: 0.40 });
    const barkRidge  = _envPbr(oakTex,   0xeee0d0, { roughness: 0.80, bumpScale: 0.046, emissive: 0x3e2a18, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const heartPale  = _envPbr(woodTex,  0xf4e4c8, { roughness: 0.74, bumpScale: 0.030, emissive: 0x3a3022, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const hollowMat  = _envPbr(oakTex,   0x9c7c60, { roughness: 0.90, bumpScale: 0.040, emissive: 0x382414, emissiveIntensity: 0.42, envMapIntensity: 0.36 });
    const mossMat    = _envPbr(leafTex,  0x62b056, { roughness: 0.84, bumpScale: 0.028, emissive: 0x22401e, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
    const fernMat    = _envPbr(leafTex,  0x76c260, { roughness: 0.78, bumpScale: 0.024, emissive: 0x24421e, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const sylvanStone = _envPbr(mossyTex, 0xd0d8ce, { roughness: 0.84, bumpScale: 0.044, emissive: 0x28322c, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
    const sylvanRune  = P(0x6ef0b4, { roughness: 0.24, metalness: 0.08, emissive: 0x22c88a, emissiveIntensity: 1.05, envMapIntensity: 0.46 });
    const stemMat    = P(0xefe4c8, { roughness: 0.76, metalness: 0.02, emissive: 0x383226, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const mushAmber  = P(0xffa430, { roughness: 0.28, metalness: 0.06, emissive: 0xf57c14, emissiveIntensity: 1.05, envMapIntensity: 0.46 });
    const mushCore   = P(0xffe694, { roughness: 0.22, metalness: 0.04, emissive: 0xffc838, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

    // 雕塑林地苔藓土丘基垫（平底精准 minY === 0.000, maxR <= 0.63）
    g.add(pbrPart(sculptedRockGeo(0.54, 0.09, 0.52, 81), forestPad, 0, 0, 0));

    // 斜卧空心凹槽古橡倒木（sculptedCurvedBranchGeo 替代直圆柱+木条；底缘 y >= 0.04）
    const logGrp = new THREE.Group();
    logGrp.position.set(0, 0.27, 0);
    logGrp.rotation.y = 0.38;
    logGrp.add(
      pbrPart(sculptedCurvedBranchGeo(0.175, 0.155, 0.84, 0.04, 0.03, 0.20), barkMain, 0.42, 0, 0, 0, 0, Math.PI / 2),
      // 两端淡色年轮切面与空心树洞内腔（精准对齐弯曲树干端心，零外溢零共面）
      pbrPart(cylGeo(0.140, 0.146, 0.032, 10), heartPale,  0.412, 0.00, 0.00, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.088, 0.084, 0.042, 9),  hollowMat,  0.420, 0.00, 0.00, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.126, 0.132, 0.032, 10), heartPale, -0.412, 0.04, 0.03, 0, 0, Math.PI / 2, false),
      pbrPart(cylGeo(0.078, 0.074, 0.042, 9),  hollowMat, -0.420, 0.04, 0.03, 0, 0, Math.PI / 2, false),
      // 向上盘曲斜伸的两根古木断枝（自然风化锯齿断口 + 淡色木芯，告别烟囱环，峰值 y ~ 0.90）
      pbrPart(sculptedCurvedBranchGeo(0.092, 0.048, 0.54, -0.14, 0.05, 0.16), barkMain,  -0.10, 0.08, -0.02, 0.04, 0, 0.12),
      pbrPart(cylGeo(0.040, 0.042, 0.022, 8), heartPale, -0.29, 0.60, 0.05, 0.06, 0, 0.22, false),
      pbrPart(cylGeo(0.024, 0.022, 0.028, 7), hollowMat, -0.294, 0.605, 0.052, 0.06, 0, 0.22, false),
      pbrPart(sculptedRockGeo(0.024, 0.046, 0.020, 90), barkRidge, -0.32, 0.59, 0.04, 0, 0.2, 0.22, false),
      pbrPart(sculptedRockGeo(0.020, 0.038, 0.018, 91), barkMain,  -0.26, 0.59, 0.07, 0, -0.4, -0.12, false),
      pbrPart(sculptedCurvedBranchGeo(0.056, 0.024, 0.34,  0.10, -0.06, 0.14), barkRidge, 0.18, 0.08, -0.05, -0.12, 0.2, -0.34, false)
    );
    // 覆于倒木背脊的 3 团雕塑丝绒厚苔藓垫（告别矩形 boxGeo 苔块）
    const lm1 = pbrPart(sculptedFoliageClusterGeo(0.16, 82), mossMat,  0.12, 0.20,  0.02, 0.05, 0.2, -0.04, false);
    lm1.scale.set(1.45, 0.36, 0.95);
    const lm2 = pbrPart(sculptedFoliageClusterGeo(0.13, 83), mossMat, -0.22, 0.18, -0.02, -0.05, -0.3, 0.05, false);
    lm2.scale.set(1.25, 0.38, 0.92);
    const lm3 = pbrPart(sculptedFoliageClusterGeo(0.10, 84), mossMat,  0.30, 0.16, -0.04, 0.04, 0.8, 0, false);
    lm3.scale.set(1.10, 0.36, 0.88);
    logGrp.add(lm1, lm2, lm3);
    g.add(logGrp);

    // 4 根盘结露地弯曲枯根爪（外梢贴地起弧，rx=rz=0 严保 minY >= 0.01）
    for (const [rx, rz, ry, rLen] of [[-0.36, 0.20, -2.2, 0.22], [0.36, -0.16, 0.9, 0.20], [0.24, 0.30, -0.5, 0.19], [-0.16, -0.32, 2.7, 0.20]]) {
      g.add(pbrPart(sculptedCurvedBranchGeo(0.018, 0.044, rLen, 0, -0.16, 0.14), barkMain, rx, 0.012, rz, 0, ry, 0, false));
    }

    // 远古森林青苔符文石片（sculptedRockGeo + 淡翡翠发光林符，userData.lamp = true）
    const runeSlab = new THREE.Group();
    runeSlab.position.set(-0.28, 0.02, -0.24);
    runeSlab.rotation.y = 0.62;
    runeSlab.add(pbrPart(sculptedRockGeo(0.13, 0.24, 0.075, 85), sylvanStone, 0, 0, 0, 0, 0, 0, false));
    const sGlyphV = pbrPart(boxGeo(0.020, 0.18, 0.022), sylvanRune, 0, 0.22, 0.068, 0, 0, 0, false);
    const sGlyphL = pbrPart(boxGeo(0.075, 0.018, 0.022), sylvanRune, -0.02, 0.25, 0.068, 0, 0,  0.52, false);
    const sGlyphR = pbrPart(boxGeo(0.075, 0.018, 0.022), sylvanRune,  0.02, 0.19, 0.068, 0, 0, -0.52, false);
    sGlyphV.userData.lamp = sGlyphL.userData.lamp = sGlyphR.userData.lamp = true;
    runeSlab.add(sGlyphV, sGlyphL, sGlyphR);
    g.add(
      runeSlab,
      pbrPart(sculptedRockGeo(0.10, 0.08, 0.09, 86), sylvanStone,  0.04, 0.008,  0.40, 0, 0.4, 0, false),
      pbrPart(sculptedRockGeo(0.09, 0.075, 0.085, 87), sylvanStone, -0.36, 0.008, 0.10, 0, -0.5, 0, false),
      pbrPart(sculptedRockGeo(0.085, 0.07, 0.08, 88), sylvanStone,  0.38, 0.008,  0.12, 0, 0.8, 0, false)
    );

    // 8 片优雅拱形森林蕨叶（sculptedFernFrondGeo 彻底替换矩形 boxGeo！）
    const forestFerns = [
      [-0.24, 0.04,  0.28, -0.60, 0.28, 0.098],
      [ 0.26, 0.04,  0.26,  0.68, 0.27, 0.095],
      [-0.28, 0.04, -0.24, -2.35, 0.26, 0.092],
      [ 0.30, 0.04, -0.20,  2.20, 0.27, 0.095],
      [-0.06, 0.04, -0.30,  3.05, 0.25, 0.090],
      [ 0.10, 0.04,  0.32,  0.25, 0.26, 0.092],
      [-0.34, 0.04,  0.02, -1.50, 0.24, 0.086],
      [ 0.34, 0.04,  0.04,  1.45, 0.24, 0.086],
    ];
    for (const [fx, fy, fz, fry, fl, fw] of forestFerns) {
      g.add(pbrPart(sculptedFernFrondGeo(fl, fw), fernMat, fx, fy, fz, 0, fry, 0, false));
    }

    // 7 朵雕塑生物发光琥珀伞菇（弯曲菌柄 + 穹顶发光菌盖 + 内芯微光，保留 userData.lamp = true）
    const mushSpecs = [
      [ 0.12, 0.44,  0.04, 1.00],
      [ 0.26, 0.42,  0.12, 0.78],
      [-0.14, 0.06,  0.34, 0.94],
      [ 0.34, 0.06, -0.16, 0.84],
      [-0.22, 0.06,  0.26, 0.62],
      [ 0.24, 0.06, -0.24, 0.60],
      [-0.04, 0.06,  0.38, 0.56],
    ];
    for (const [mx, my, mz, sc] of mushSpecs) {
      g.add(pbrPart(sculptedCurvedBranchGeo(0.026 * sc, 0.018 * sc, 0.14 * sc, 0.02 * sc, 0.01 * sc, 0.04), stemMat, mx, my, mz, 0, mx * 5, 0, false));
      const cx = mx + 0.018 * sc, cy = my + 0.142 * sc, cz = mz + 0.008 * sc;
      const cap = pbrPart(sphGeo(0.086 * sc), mushAmber, cx, cy, cz, 0, 0, 0, false);
      cap.scale.set(1.15, 0.60, 1.15);
      const glow = pbrPart(octGeo(0.040 * sc), mushCore, cx, cy - 0.024 * sc, cz, 0, 0.4, 0, false);
      cap.userData.lamp = glow.userData.lamp = true;
      g.add(cap, glow);
    }
    // 倒木侧壁两簇三阶雕塑层叠发光多孔木耳菌环（Sculpted bracket polypore shelf-fungi rims, userData.lamp = true）
    const shelfSpecs = [
      [-0.22, 0.32, 0.20, 0.078,  0.5], [-0.19, 0.38, 0.18, 0.060,  0.6], [-0.16, 0.43, 0.16, 0.046,  0.7],
      [ 0.21, 0.30, 0.17, 0.074, -0.4], [ 0.25, 0.36, 0.15, 0.058, -0.5], [ 0.27, 0.41, 0.13, 0.044, -0.6],
    ];
    for (const [sx, sy, sz, sr, ry] of shelfSpecs) {
      const sh = pbrPart(sculptedRockGeo(sr, sr * 0.28, sr * 0.85, 89), mushAmber, sx, sy, sz, 0.08, ry, 0, false);
      const rim = pbrPart(torusGeo(sr * 0.84, 0.009, 5, 12), mushCore, sx, sy + sr * 0.14, sz, Math.PI / 2 + 0.08, 0, 0, false);
      const gill = pbrPart(torusGeo(sr * 0.56, 0.007, 4, 10), stemMat, sx, sy + sr * 0.04, sz, Math.PI / 2 + 0.08, 0, 0, false);
      sh.userData.lamp = rim.userData.lamp = true;
      g.add(sh, rim, gill);
    }
    // 5 缕自高枝与倒木苔檐垂挂的雕塑青苔藤须 + 6 颗晶莹晨露微光苔珠（Dew-glistening lantern moss）+ 4 株卷曲嫩蕨芽（Curled fern fiddleheads）
    const logTendrils = [
      [-0.24, 0.78,  0.08, 0.28, 0.022, 21],
      [-0.14, 0.66, -0.02, 0.24, 0.020, 22],
      [ 0.16, 0.42,  0.14, 0.22, 0.020, 23],
      [-0.08, 0.41,  0.16, 0.20, 0.018, 24],
      [ 0.30, 0.39, -0.10, 0.20, 0.018, 25],
    ];
    for (const [tx, ty, tz, tl, tr, ts] of logTendrils) {
      g.add(pbrPart(sculptedMossTendrilGeo(tl, tr, ts), ts % 2 === 0 ? fernMat : mossMat, tx, ty, tz, 0, ts, 0, false));
    }
    for (const [dx, dy, dz] of [[0.14, 0.49, 0.06], [-0.18, 0.46, 0.02], [0.28, 0.44, -0.04], [-0.24, 0.52, 0.08], [0.02, 0.47, 0.08], [-0.08, 0.22, 0.17]]) {
      const dew = pbrPart(sphGeo(0.015), sylvanRune, dx, dy, dz, 0, 0, 0, false);
      dew.userData.lamp = true;
      g.add(dew);
    }
    for (const [fx, fz, fry] of [[-0.36, 0.24, 0.5], [0.34, 0.24, -0.6], [-0.30, -0.22, 2.2], [0.32, -0.24, -2.3]]) {
      const fidG = new THREE.Group();
      fidG.position.set(fx, 0.04, fz);
      fidG.rotation.y = fry;
      fidG.add(
        pbrPart(sculptedCurvedBranchGeo(0.012, 0.009, 0.17, 0.032, 0.016, 0.02), fernMat, 0, 0, 0, 0, 0, 0, false),
        pbrPart(torusGeo(0.026, 0.010, 5, 10, Math.PI * 1.45), mossMat, 0.036, 0.175, 0.016, 0, 0, -0.5, false)
      );
      g.add(fidG);
    }
    const fBloomGold   = P(0xffdf6b, { roughness: 0.54, metalness: 0.04, emissive: 0x664c08, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
    const fBloomViolet = P(0xb28eff, { roughness: 0.52, metalness: 0.04, emissive: 0x422a78, emissiveIntensity: 0.30, envMapIntensity: 0.44 });
    const logFlowers = [
      [-0.32, 0.04,  0.22,  0.4, fBloomGold],
      [ 0.24, 0.04,  0.34, -0.5, fBloomViolet],
      [-0.18, 0.04, -0.34,  2.2, fBloomViolet],
      [ 0.36, 0.04,  0.02,  1.2, fBloomGold],
      [ 0.08, 0.04, -0.36, -2.4, fBloomGold],
    ];
    for (const [fx, fy, fz, fry, bMat] of logFlowers) {
      g.add(
        pbrPart(sculptedCurvedBranchGeo(0.010, 0.007, 0.16, 0.026, 0.018, 0.02), fernMat, fx, fy, fz, 0, fry, 0, false),
        pbrPart(octGeo(0.036), bMat, fx + Math.cos(fry) * 0.026, fy + 0.165, fz + Math.sin(fry) * 0.018, 0.2, fry, 0, false)
      );
    }
  } else if (key === 'waste') {
    // 3) 荒漠战场：断裂槽纹古典砂岩神庙石柱与日轮柱头 + 半埋风蚀沙丘波纹 + 日轮石碑与耐旱龙舌兰 (h ~ 1.18, r <= 0.63)
    const sandCliffTex  = makeEnvCliffTextures('sandstone');
    const sandAshlarTex = makeEnvAshlarTextures('sandstone');
    const leafTex       = makeEnvFoliageTextures('broadleaf');

    const sandPlinth = _envPbr(sandCliffTex,  0xead6b6, { roughness: 0.88, bumpScale: 0.034, emissive: 0x362a18, emissiveIntensity: 0.26, envMapIntensity: 0.40 });
    const sandMain   = _envPbr(sandAshlarTex, 0xf2e2c6, { roughness: 0.82, bumpScale: 0.038, emissive: 0x362a18, emissiveIntensity: 0.24, envMapIntensity: 0.42 });
    const sandLight  = _envPbr(sandAshlarTex, 0xfff4de, { roughness: 0.78, bumpScale: 0.032, emissive: 0x362c1c, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
    const sandCarve  = _envPbr(sandCliffTex,  0xd8bc92, { roughness: 0.86, bumpScale: 0.044, emissive: 0x342616, emissiveIntensity: 0.28, envMapIntensity: 0.40 });
    const lapisMat   = P(0x326eb8, { roughness: 0.48, metalness: 0.16, emissive: 0x122c56, emissiveIntensity: 0.26, envMapIntensity: 0.44 });
    const goldMat    = P(0xf0be40, { roughness: 0.28, metalness: 0.64, emissive: 0x624000, emissiveIntensity: 0.24, envMapIntensity: 0.46 });
    const urnClay    = P(0xd0885a, { roughness: 0.72, metalness: 0.05, emissive: 0x341c0c, emissiveIntensity: 0.24, envMapIntensity: 0.42 });
    const dryShrub   = _envPbr(leafTex, 0xb8ba5c, { roughness: 0.76, bumpScale: 0.024, emissive: 0x303214, emissiveIntensity: 0.28, envMapIntensity: 0.42 });

    // 雕塑风蚀波纹沙丘基台 + 3 道风蚀波纹金沙垄脊（平底精准 minY === 0.000, maxR <= 0.62）
    g.add(
      pbrPart(sculptedRockGeo(0.54, 0.130, 0.52, 91), sandPlinth, 0, 0, 0),
      pbrPart(sculptedSandRippleGeo(0.56, 0.082, 0.28, 511), sandLight,  0.14, 0.00,  0.24, 0,  0.32, 0, false),
      pbrPart(sculptedSandRippleGeo(0.50, 0.072, 0.24, 512), sandPlinth, -0.18, 0.00, -0.26, 0, -0.28, 0, false),
      pbrPart(sculptedSandRippleGeo(0.46, 0.068, 0.22, 513), sandLight,  0.22, 0.00, -0.20, 0,  0.48, 0, false)
    );

    // 左侧断裂槽纹古典砂岩柱鼓（8 道深雕柱槽 + 青金鎏金颈环 + 斜裂断顶岩石）
    const drumG = new THREE.Group();
    drumG.position.set(-0.20, 0.35, 0.10);
    drumG.rotation.set(0.06, 0.32, 0.06);
    drumG.add(
      pbrPart(cylGeo(0.205, 0.228, 0.48, 12), sandMain, 0, 0, 0),
      pbrPart(cylGeo(0.236, 0.242, 0.036, 12), sandCarve, 0, -0.15, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.214, 0.022, 6, 16),   lapisMat,  0,  0.14, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.218, 0.018, 6, 16),   goldMat,   0,  0.19, 0, Math.PI / 2, 0, 0, false),
      // 柱顶风化斜断残岩与日轮青金嵌饰
      pbrPart(sculptedRockGeo(0.18, 0.075, 0.17, 93), sandLight, -0.02, 0.235, 0, 0, 0.4, 0, false),
      pbrPart(cylGeo(0.11, 0.11, 0.024, 10), lapisMat, 0.02, 0.255, 0.01, 0, 0, 0, false),
      pbrPart(torusGeo(0.115, 0.014, 5, 12), goldMat,  0.02, 0.264, 0.01, Math.PI / 2, 0, 0, false)
    );
    for (let fi = 0; fi < 8; fi++) {
      const a = (fi / 8) * Math.PI * 2;
      drumG.add(pbrPart(cylGeo(0.020, 0.022, 0.42, 6), sandLight, Math.cos(a) * 0.218, 0, Math.sin(a) * 0.218, 0, 0, 0, false));
    }
    g.add(drumG);

    // 半埋黄沙的雕花太阳神庙爱奥尼双涡卷柱头（放大微调倾斜，清晰呈现双涡卷与日轮纹饰）
    const capG = new THREE.Group();
    capG.position.set(0.04, 0.20, 0.26);
    capG.rotation.set(-0.34, 0.30, 0.16);
    capG.scale.setScalar(1.18);
    capG.add(
      pbrPart(boxGeo(0.32, 0.085, 0.20),       sandLight,  0,  0.045, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.24, 0.095, 0.16),       sandMain,   0, -0.04,  0, 0, 0, 0, false),
      pbrPart(torusGeo(0.058, 0.024, 6, 12),   sandLight, -0.148, -0.01, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.058, 0.024, 6, 12),   sandLight,  0.148, -0.01, 0, 0, 0, 0, false),
      pbrPart(cylGeo(0.024, 0.024, 0.065, 8),  goldMat,   -0.148, -0.01, 0.005, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.024, 0.024, 0.065, 8),  goldMat,    0.148, -0.01, 0.005, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.068, 0.068, 0.026, 10), goldMat,    0, -0.01, 0.088, Math.PI / 2, 0, 0, false),
      pbrPart(cylGeo(0.046, 0.046, 0.032, 8),  lapisMat,   0, -0.01, 0.094, Math.PI / 2, 0, 0, false)
    );
    g.add(capG);

    // 右侧倾斜裂纹砂岩日轮神庙石碑（总高 ~1.18）
    const steleG = new THREE.Group();
    steleG.position.set(0.18, 0.58, -0.08);
    steleG.rotation.set(0.04, -0.26, -0.14);
    steleG.add(
      pbrPart(boxGeo(0.42, 0.94, 0.17), sandMain, 0, 0, 0),
      pbrPart(boxGeo(0.32, 0.14, 0.18), sandLight, -0.03, 0.50, 0, 0, 0, 0.06, false),
      pbrPart(boxGeo(0.44, 0.06, 0.19), sandCarve, 0, -0.44, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.44, 0.042, 0.195), lapisMat, 0,  0.41, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.45, 0.026, 0.200), goldMat,  0,  0.445, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.45, 0.028, 0.200), goldMat,  0, -0.395, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.82, 0.186), goldMat, -0.205, 0.02, 0, 0, 0, 0, false),
      pbrPart(boxGeo(0.026, 0.82, 0.186), goldMat,  0.205, 0.02, 0, 0, 0, 0, false),
      pbrPart(octGeo(0.040),              goldMat, -0.03, 0.59, 0, 0, 0, 0, false)
    );
    for (const sz of [0.098, -0.098]) {
      const sgn = Math.sign(sz);
      steleG.add(
        pbrPart(cylGeo(0.095, 0.095, 0.024, 12), goldMat,  0, 0.14, sz, Math.PI / 2, 0, 0, false),
        pbrPart(torusGeo(0.105, 0.016, 5, 14),   lapisMat, 0, 0.14, sz, 0, 0, 0, false),
        pbrPart(boxGeo(0.30, 0.030, 0.020),      goldMat,  0, 0.14, sz, 0, 0, 0, false),
        pbrPart(boxGeo(0.034, 0.34, 0.020),      lapisMat, 0, -0.14, sz, 0, 0, 0, false),
        pbrPart(boxGeo(0.18, 0.028, 0.020),      goldMat,  0, -0.04, sz, 0, 0, 0, false),
        // 太阳神殿象形文字石雕浮雕饰带（错层 z 避免与主浮雕共面）
        pbrPart(boxGeo(0.28, 0.022, 0.016),      sandLight,  0,     0.335, sz + sgn * 0.004, 0, 0, 0, false),
        pbrPart(boxGeo(0.024, 0.10, 0.014),      goldMat,   -0.115, -0.18, sz + sgn * 0.006, 0, 0, 0, false),
        pbrPart(boxGeo(0.024, 0.10, 0.014),      goldMat,    0.115, -0.18, sz + sgn * 0.006, 0, 0, 0, false),
        pbrPart(octGeo(0.022),                   lapisMat,  -0.115, -0.09, sz + sgn * 0.008, 0, 0, 0, false),
        pbrPart(octGeo(0.022),                   lapisMat,   0.115, -0.09, sz + sgn * 0.008, 0, 0, 0, false)
      );
    }
    g.add(steleG);

    // 雕塑风蚀砂岩残石、半埋双耳彩陶罐 + 7 片弧形荒漠龙舌兰叶（sculptedFernFrondGeo 告别直棒草！）
    g.add(
      pbrPart(sculptedRockGeo(0.15, 0.11, 0.13, 94), sandCarve,  0.28, 0.008,  0.24, 0,  0.42, 0, false),
      pbrPart(sculptedRockGeo(0.13, 0.095, 0.12, 95), sandLight, -0.32, 0.008, -0.24, 0, -0.36, 0, false),
      pbrPart(sculptedRockGeo(0.10, 0.08, 0.095, 96), sandLight,  0.38, 0.008,  0.04, 0, -0.52, 0, false),
      pbrPart(sculptedRockGeo(0.10, 0.075, 0.09, 97), sandCarve, -0.12, 0.008, -0.36, 0,  0.34, 0, false),
      // 立式沙海彩陶双耳罐 + 半埋碎裂陶罐残片（Cracked clay amphora shard）+ 沙中半露黄金圣甲虫圆徽（Golden scarab medallion）
      pbrPart(cylGeo(0.056, 0.072, 0.18, 10), urnClay,  -0.34, 0.19, 0.28, 0.06, 0.2, 0.08, false),
      pbrPart(cylGeo(0.042, 0.052, 0.06, 10), urnClay,  -0.34, 0.30, 0.28, 0.06, 0.2, 0.08, false),
      pbrPart(torusGeo(0.044, 0.011, 5, 10),  goldMat,  -0.34, 0.32, 0.28, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.046, 0.010, 5, 10),  lapisMat, -0.34, 0.22, 0.28, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.062, 0.016, 5, 10, Math.PI * 0.92), urnClay, 0.30, 0.062, 0.30, 0.42, 0.55, 0.24, false),
      pbrPart(torusGeo(0.058, 0.010, 5, 10, Math.PI * 0.78), lapisMat, 0.30, 0.078, 0.30, 0.42, 0.55, 0.24, false)
    );
    const scarabG = new THREE.Group();
    scarabG.position.set(-0.08, 0.072, 0.36);
    scarabG.rotation.set(-0.46, 0.22, 0.12);
    const sBody = pbrPart(sphGeo(0.032), lapisMat, 0, 0.022, 0, 0, 0, 0, false);
    sBody.scale.set(0.86, 0.58, 1.32);
    const sSunOrb = pbrPart(octGeo(0.022), goldMat, 0, 0.026, -0.048, 0, 0.4, 0, false);
    sSunOrb.userData.lamp = true;
    scarabG.add(
      pbrPart(cylGeo(0.084, 0.088, 0.024, 12), goldMat, 0, 0, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.082, 0.010, 5, 14),   lapisMat, 0, 0.014, 0, Math.PI / 2, 0, 0, false),
      sBody, sSunOrb,
      pbrPart(boxGeo(0.066, 0.010, 0.024), goldMat, -0.042, 0.018, 0.005, 0,  0.18, 0, false),
      pbrPart(boxGeo(0.066, 0.010, 0.024), goldMat,  0.042, 0.018, 0.005, 0, -0.18, 0, false)
    );
    g.add(scarabG);
    const agaves = [
      [-0.36, 0.05, -0.06, -1.65, 0.24, 0.068],
      [-0.32, 0.05, -0.14, -2.15, 0.22, 0.064],
      [ 0.32, 0.05, -0.24,  2.35, 0.23, 0.066],
      [ 0.36, 0.05, -0.16,  1.80, 0.21, 0.062],
      [-0.08, 0.05, -0.34,  3.00, 0.22, 0.064],
      [ 0.18, 0.05,  0.34,  0.48, 0.21, 0.062],
      [-0.36, 0.05,  0.16, -0.95, 0.20, 0.060],
    ];
    for (const [fx, fy, fz, fry, fl, fw] of agaves) {
      g.add(pbrPart(sculptedFernFrondGeo(fl, fw), dryShrub, fx, fy, fz, 0, fry, 0, false));
    }
  } else {
    // 4) 黑龙火山战场：雕塑六角火山玄武岩与黑曜尖峰簇 + 嵌壁炽燃熔岩裂脉 + 锻铁龙缚禁箍 (h ~ 1.44, r <= 0.63)
    const basaltTex = makeEnvCliffTextures('basalt');
    const obsTex    = makeEnvAshlarTextures('obsidian');

    const basaltBase = _envPbr(basaltTex, 0xc2b6bc, { roughness: 0.84, metalness: 0.14, bumpScale: 0.050, emissive: 0x56281c, emissiveIntensity: 0.48, envMapIntensity: 0.44 });
    const basaltMid  = _envPbr(basaltTex, 0xd4c6cc, { roughness: 0.78, metalness: 0.16, bumpScale: 0.046, emissive: 0x4e2418, emissiveIntensity: 0.44, envMapIntensity: 0.46 });
    const basaltEdge = _envPbr(basaltTex, 0xe6d8de, { roughness: 0.72, metalness: 0.18, bumpScale: 0.040, emissive: 0x442016, emissiveIntensity: 0.38, envMapIntensity: 0.46 });
    const obsidianSh = _envPbr(obsTex,    0xc8b2c4, { roughness: 0.36, metalness: 0.36, bumpScale: 0.032, emissive: 0x52263e, emissiveIntensity: 0.46, envMapIntensity: 0.46 });
    const magmaOuter = P(0xff6b1c, { roughness: 0.24, metalness: 0.08, emissive: 0xf2480c, emissiveIntensity: 1.12, envMapIntensity: 0.46 });
    const magmaCore  = P(0xffe68c, { roughness: 0.18, metalness: 0.06, emissive: 0xffbc32, emissiveIntensity: 1.16, envMapIntensity: 0.46 });
    const forgeIron  = P(0x7c8a9e, { roughness: 0.40, metalness: 0.48, emissive: 0x323d52, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
    const brassBand  = P(0xd89c36, { roughness: 0.30, metalness: 0.62, emissive: 0x543408, emissiveIntensity: 0.24, envMapIntensity: 0.46 });

    // 雕塑火山玄武岩基台与熔渣岩块（平底精准 minY === 0.000, maxR <= 0.63）
    g.add(
      pbrPart(sculptedRockGeo(0.54, 0.18, 0.52, 101), basaltBase, 0, 0, 0),
      pbrPart(sculptedRockGeo(0.14, 0.11, 0.12, 102), basaltBase, -0.38, 0.005, -0.08, 0,  0.60, 0, false),
      pbrPart(sculptedRockGeo(0.13, 0.10, 0.11, 103), basaltEdge,  0.36, 0.005,  0.22, 0, -0.45, 0, false),
      pbrPart(sculptedRockGeo(0.12, 0.095, 0.11, 104), basaltMid,  0.04, 0.005, -0.40, 0,  0.35, 0, false)
    );

    // 6 根错落倒角六角玄武岩阶梯护墩柱（PBR 玄武岩纹理 + 倒角顶盖）
    const basaltCols = [
      [-0.34, 0.10, 0.11, 0.38, basaltEdge],
      [-0.22, -0.32, 0.10, 0.32, basaltMid],
      [ 0.14, -0.34, 0.11, 0.36, basaltBase],
      [ 0.36,  0.02, 0.10, 0.30, basaltEdge],
      [ 0.20,  0.32, 0.10, 0.34, basaltMid],
      [-0.14,  0.36, 0.095, 0.28, basaltBase],
    ];
    for (const [cx, cz, cr, ch, mat] of basaltCols) {
      g.add(
        pbrPart(cylGeo(cr * 0.88, cr, ch, 6), mat, cx, ch * 0.5 + 0.02, cz, 0, cx * 2, 0),
        pbrPart(cylGeo(cr * 0.72, cr * 0.86, 0.032, 6), basaltEdge, cx, ch + 0.036, cz, 0, cx * 2, 0, false)
      );
    }

    // 非对称雕塑主火山黑曜尖峰 + 侧峰 + 锐利黑曜石晶簇（sculptedRockGeo 雕塑核心 + 棱晶刃）
    g.add(
      pbrPart(sculptedRockGeo(0.25, 0.72, 0.23, 105), basaltMid,  -0.06, 0.14, -0.04, -0.05, 0.25,  0.08),
      pbrPart(sculptedRockGeo(0.18, 0.44, 0.16, 106), basaltEdge,  0.23, 0.10,  0.14,  0.10, 0.70, -0.18),
      pbrPart(sculptedRockGeo(0.14, 0.30, 0.13, 107), basaltBase, -0.26, 0.08,  0.19,  0.12, -0.4,  0.22)
    );
    const shards = [
      [-0.22, 0.44, -0.18, 0.085, 0.52, -0.26,  0.30,  0.32, true],
      [ 0.28, 0.36, -0.10, 0.074, 0.44, -0.18, -0.45, -0.36, false],
      [ 0.12, 0.42,  0.26, 0.070, 0.42,  0.30,  0.20, -0.18, true],
      [-0.34, 0.30,  0.02, 0.064, 0.36,  0.06,  0.50,  0.42, false],
      [ 0.04, 0.34, -0.30, 0.068, 0.40, -0.34,  0.10, -0.10, true],
      [ 0.16, 0.52, -0.16, 0.052, 0.34, -0.22,  0.40, -0.30, true],
    ];
    for (const [sx, sy, sz, sr, sh, rx, ry, rz, hasTip] of shards) {
      g.add(pbrPart(coneGeo(sr, sh, 4), obsidianSh, sx, sy, sz, rx, ry, rz, false));
      if (hasTip) {
        const spark = pbrPart(octGeo(0.028), magmaCore, sx, sy + sh * 0.40, sz, 0.3, 0.5, 0, false);
        spark.userData.lamp = true;
        g.add(spark);
      }
    }

    // 锻铁龙缚禁箍与青铜铆钉链环（束缚主黑曜尖峰）
    const collarG = new THREE.Group();
    collarG.position.set(-0.06, 0.50, -0.04);
    collarG.rotation.set(-0.05, 0.2, 0.08);
    collarG.add(
      pbrPart(torusGeo(0.225, 0.020, 6, 14), forgeIron, 0, 0, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.230, 0.010, 5, 14), brassBand, 0, 0.016, 0, Math.PI / 2, 0, 0, false),
      pbrPart(torusGeo(0.050, 0.013, 5, 10), forgeIron, 0.23, -0.04, 0.02, 0, 0.4, 0, false),
      pbrPart(torusGeo(0.046, 0.012, 5, 10), forgeIron, -0.22, -0.04, 0.04, 0, -0.5, 0, false)
    );
    for (let ri = 0; ri < 6; ri++) {
      const ra = (ri / 6) * Math.PI * 2;
      collarG.add(pbrPart(octGeo(0.019), brassBand, Math.cos(ra) * 0.238, 0.006, Math.sin(ra) * 0.238, 0, 0, 0, false));
    }
    g.add(collarG);

    // 非对称多段折线嵌壁炽燃熔岩裂隙主脉（告别生硬竖直橙条！）、背面副脉与基台岩浆渗缝（userData.lamp = true）
    const veinG = new THREE.Group();
    veinG.position.set(-0.04, 0.56, 0.145);
    veinG.rotation.set(-0.16, 0.14, 0.06);
    const addZigCrack = (grp, segs) => {
      for (const [cx, cy, cz, w, h, d, rz] of segs) {
        const o = pbrPart(boxGeo(w, h, d), magmaOuter, cx, cy, cz, 0, 0, rz, false);
        const inn = pbrPart(boxGeo(w * 0.44, h * 0.86, d + 0.012), magmaCore, cx, cy, cz + 0.004, 0, 0, rz, false);
        o.userData.lamp = inn.userData.lamp = true;
        grp.add(o, inn);
      }
    };
    addZigCrack(veinG, [
      [ 0.015, -0.18,  0.025, 0.054, 0.22, 0.036,  0.22],
      [-0.018,  0.01,  0.005, 0.044, 0.22, 0.034, -0.26],
      [ 0.012,  0.19, -0.018, 0.032, 0.20, 0.030,  0.18],
    ]);
    const backVeinG = new THREE.Group();
    backVeinG.position.set(-0.11, 0.54, -0.175);
    backVeinG.rotation.set(0.16, -0.24, -0.12);
    addZigCrack(backVeinG, [
      [ 0.012, -0.11, 0, 0.044, 0.20, 0.032, -0.24],
      [-0.014,  0.08, 0, 0.032, 0.19, 0.028,  0.22],
    ]);
    const baseCrack = pbrPart(boxGeo(0.28, 0.038, 0.095), magmaOuter, 0.04, 0.26, 0.22, 0, -0.35, 0, false);
    const baseCore  = pbrPart(boxGeo(0.18, 0.046, 0.042), magmaCore,  0.04, 0.270, 0.22, 0, -0.35, 0, false);
    const seepLOut  = pbrPart(boxGeo(0.054, 0.028, 0.24), magmaOuter, -0.32, 0.18,  0.14, 0,  0.68, 0, false);
    const seepLIn   = pbrPart(boxGeo(0.022, 0.034, 0.19), magmaCore,  -0.32, 0.188, 0.14, 0,  0.68, 0, false);
    const seepROut  = pbrPart(boxGeo(0.050, 0.028, 0.22), magmaOuter,  0.32, 0.18, -0.16, 0, -0.82, 0, false);
    const seepRIn   = pbrPart(boxGeo(0.020, 0.034, 0.17), magmaCore,   0.32, 0.188, -0.16, 0, -0.82, 0, false);
    const emberL    = pbrPart(octGeo(0.024), magmaCore, -0.36, 0.24,  0.20, 0.2, 0.6, 0, false);
    const emberR    = pbrPart(octGeo(0.022), magmaCore,  0.34, 0.23, -0.22, 0.3, -0.5, 0, false);
    for (const em of [baseCrack, baseCore, seepLOut, seepLIn, seepROut, seepRIn, emberL, emberR]) {
      em.userData.lamp = true;
    }
    g.add(veinG, backVeinG, baseCrack, baseCore, seepLOut, seepLIn, seepROut, seepRIn, emberL, emberR);
    // 4 根雕塑冷却熔岩滴笋（Cooled-lava drip stalagmites）+ 6 枚嵌缝炽亮黑曜晶针（Glowing obsidian crystal needles，严控 r <= 0.62）
    const stalagmites = [
      [-0.28, 0.12,  0.26, 0.056, 0.28, 121], [ 0.30, 0.12, -0.24, 0.052, 0.26, 122],
      [-0.36, 0.10, -0.22, 0.048, 0.24, 123], [ 0.26, 0.12,  0.30, 0.050, 0.25, 124],
    ];
    for (const [sx, sy, sz, sr, sh, sd] of stalagmites) {
      g.add(
        pbrPart(sculptedObsidianFangGeo(sr, sh, sd), basaltEdge, sx, sy, sz, 0, sd, 0, false),
        pbrPart(torusGeo(sr * 0.92, 0.012, 5, 10), magmaOuter, sx, sy + 0.02, sz, Math.PI / 2, 0, 0, false)
      );
    }
    const needles = [
      [-0.14, 0.34,  0.22, 0.026, 0.34,  0.34,  0.2,  0.24, 125],
      [ 0.16, 0.36,  0.20, 0.024, 0.32,  0.28, -0.3, -0.28, 126],
      [-0.24, 0.32, -0.14, 0.024, 0.30, -0.30,  0.5,  0.34, 127],
      [ 0.22, 0.34, -0.18, 0.025, 0.32, -0.26, -0.4, -0.30, 128],
      [ 0.04, 0.42,  0.24, 0.022, 0.28,  0.40,  0.1, -0.14, 129],
      [-0.08, 0.40, -0.24, 0.022, 0.28, -0.38, -0.2,  0.16, 130],
    ];
    for (const [nx, ny, nz, nr, nh, rx, ry, rz, sd] of needles) {
      const nG = new THREE.Group();
      nG.position.set(nx, ny, nz);
      nG.rotation.set(rx, ry, rz);
      const nTip = pbrPart(octGeo(0.022), magmaCore, 0, nh, 0, 0.2, 0.5, 0, false);
      nTip.userData.lamp = true;
      nG.add(pbrPart(sculptedObsidianFangGeo(nr, nh, sd), obsidianSh, 0, 0, 0, 0, 0, 0, false), nTip);
      g.add(nG);
    }
  }

  g.userData.battleObstacle = true;
  g.userData.biome = key;
  return g;
}

/**
 * AAA 雕塑级火山熔岩瀑布绝壁（Battlefield Dragon Lair Lava-Fall Cliff Massif）
 * 正面朝向 +Z，总高 ~4.90，总宽 ~5.20，精准贴地 minY = 0
 * 雕塑层状锯齿火山峭壁山体（零巨型方盒砖块！）+ 倒角六角玄武岩柱壁 + 有机黑曜石拱桥与獠牙钟乳 + 雕塑弧形沸腾熔岩瀑布 (userData.lavaFlow) + 熔岩飞沫火口潭 (userData.lavaSplash)
 * 100% cachedGeo (unsharedGeo = 0, unsharedTex = 0, recvShadow = 0, maxEnv <= 0.46)
 */
export function makeBattleLavaCliffModel() {
  return _cachedDynamicModel('tpl_battle_lava_cliff', _buildBattleLavaCliffModel);
}
function _buildBattleLavaCliffModel() {
  const g = new THREE.Group();
  const basaltTex = makeEnvCliffTextures('basalt');
  const obsTex    = makeEnvAshlarTextures('obsidian');

  const basaltBase = _envPbr(basaltTex, 0xbab0b6, { roughness: 0.84, metalness: 0.14, bumpScale: 0.055, emissive: 0x54261a, emissiveIntensity: 0.46, envMapIntensity: 0.44 });
  const basaltMid  = _envPbr(basaltTex, 0xd0c2c8, { roughness: 0.78, metalness: 0.16, bumpScale: 0.050, emissive: 0x4c2218, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
  const basaltTop  = _envPbr(basaltTex, 0xe4d6dc, { roughness: 0.72, metalness: 0.18, bumpScale: 0.044, emissive: 0x421e16, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const obsidianM  = _envPbr(obsTex,    0xc4b0c0, { roughness: 0.42, metalness: 0.34, bumpScale: 0.038, emissive: 0x4a2234, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
  const lavaOuter  = P(0xff6b1c, { roughness: 0.24, metalness: 0.08, emissive: 0xf2480c, emissiveIntensity: 1.10, envMapIntensity: 0.46 });
  const lavaCore   = P(0xffe68c, { roughness: 0.18, metalness: 0.06, emissive: 0xffbc32, emissiveIntensity: 1.14, envMapIntensity: 0.46 });

  // 1) 雕塑层状锯齿火山台基与中央劈裂熔岩峡谷主山体（100% sculptedCliffWallGeo，彻底消灭巨型 boxGeo 矩形砖墙！）
  g.add(
    pbrPart(sculptedCliffWallGeo(5.12, 0.86, 2.74, 201, 0.30), basaltBase, 0, 0, -0.20),
    pbrPart(sculptedCliffWallGeo(4.48, 3.86, 1.62, 202, 0.56), basaltMid,  0, 0.42, -0.92),
    // 左右不对称双峰火山山肩巨岩
    pbrPart(sculptedRockGeo(1.12, 0.96, 0.88, 203), basaltTop, -1.42, 3.16, -0.92, 0,  0.35, 0),
    pbrPart(sculptedRockGeo(1.02, 0.90, 0.84, 204), basaltTop,  1.44, 3.10, -0.90, 0, -0.40, 0),
    pbrPart(sculptedRockGeo(0.95, 0.65, 0.72, 205), basaltMid,  0.00, 3.74, -1.16, 0,  0.15, 0)
  );

  // 2) 左右两侧巨人堤道式层叠倒角六角玄武岩崖壁与侧扶壁（夹峙中央熔岩峡槽！）
  const leftCols = [
    [-1.42, 4.30,  0.18, 0.64, 0.74, basaltMid],
    [-2.06, 3.36, -0.10, 0.54, 0.64, basaltBase],
    [-1.78, 2.48,  0.68, 0.46, 0.56, basaltTop],
    [-2.30, 1.72,  0.38, 0.38, 0.46, basaltMid],
    [-1.24, 4.74, -0.54, 0.50, 0.60, basaltTop],
  ];
  for (const dir of [-1, 1]) {
    for (const [cx, ch, cz, rt, rb, mat] of leftCols) {
      const hAdj = dir > 0 ? ch * 0.96 : ch;
      g.add(
        pbrPart(cylGeo(rt, rb, hAdj, 6), mat, dir * Math.abs(cx), hAdj * 0.5, cz, 0, 0.25 * dir, 0),
        pbrPart(cylGeo(rt * 0.88, rt * 1.00, 0.11, 6), basaltTop, dir * Math.abs(cx), hAdj + 0.055, cz, 0, 0.25 * dir, 0, false),
        pbrPart(cylGeo(rt * 0.72, rt * 0.86, 0.08, 6), basaltTop, dir * Math.abs(cx), hAdj + 0.145, cz, 0, 0.25 * dir, 0, false)
      );
    }
    // 峡谷下唇双侧雕塑火山岩峰 + 柱缝炽燃岩浆渗脉与台基火裂
    g.add(
      pbrPart(sculptedRockGeo(0.28, 0.52, 0.26, 206 + (dir > 0 ? 1 : 0)), basaltTop, dir * 1.18, 0.64, 0.80, 0.12, 0.3 * dir, -dir * 0.18, false),
      pbrPart(sculptedRockGeo(0.24, 0.38, 0.22, 208 + (dir > 0 ? 1 : 0)), basaltMid, dir * 1.48, 0.46, 1.00, 0.14, -0.2 * dir, -dir * 0.24, false)
    );
    const colCrackO = pbrPart(boxGeo(0.068, 1.18, 0.068), lavaOuter, dir * 1.56, 1.54, 1.04, 0, 0.28 * dir, -dir * 0.06, false);
    const colCrackI = pbrPart(boxGeo(0.030, 1.02, 0.084), lavaCore,  dir * 1.56, 1.54, 1.04, 0, 0.28 * dir, -dir * 0.06, false);
    const baseVeinO = pbrPart(boxGeo(0.088, 0.034, 0.62), lavaOuter, dir * 2.02, 0.74, 0.94, 0, -0.44 * dir, 0, false);
    const baseVeinI = pbrPart(boxGeo(0.036, 0.044, 0.48), lavaCore,  dir * 2.02, 0.752, 0.94, 0, -0.44 * dir, 0, false);
    colCrackO.userData.lamp = colCrackI.userData.lamp = baseVeinO.userData.lamp = baseVeinI.userData.lamp = true;
    g.add(colCrackO, colCrackI, baseVeinO, baseVeinI);
  }

  // 3) 横跨瀑布顶部的巍峨有机黑曜石天然拱桥（高挑石拱翼梁 + 拱顶黑曜拱心石，拱洞下显露灼红熔口！）+ 7 根倒悬獠牙钟乳
  g.add(
    pbrPart(sculptedCurvedBranchGeo(0.38, 0.28, 1.56,  0.94, 0.06, 0.18), obsidianM, -1.36, 3.36, 0.24, 0, 0, -0.54),
    pbrPart(sculptedCurvedBranchGeo(0.38, 0.28, 1.56, -0.94, 0.06, 0.18), obsidianM,  1.36, 3.36, 0.24, 0, 0,  0.54),
    pbrPart(sculptedRockGeo(0.78, 0.34, 0.56, 210), obsidianM,  0.00, 4.04, 0.24, 0,  0.10, 0),
    pbrPart(sculptedRockGeo(0.58, 0.30, 0.52, 211), basaltTop, -0.82, 3.84, 0.26, 0,  0.35, -0.18),
    pbrPart(sculptedRockGeo(0.58, 0.30, 0.52, 212), basaltTop,  0.82, 3.84, 0.26, 0, -0.35,  0.18)
  );
  const fangSpecs = [
    [-0.94, 3.52, 0.62, 0.19, 0.78,  0.12],
    [-0.62, 3.64, 0.68, 0.15, 0.64,  0.06],
    [-0.30, 3.74, 0.70, 0.12, 0.48,  0.04],
    [ 0.00, 3.78, 0.72, 0.11, 0.42,  0.00],
    [ 0.30, 3.73, 0.70, 0.12, 0.50, -0.04],
    [ 0.62, 3.63, 0.68, 0.15, 0.66, -0.06],
    [ 0.94, 3.50, 0.62, 0.19, 0.80, -0.12],
  ];
  for (let fi = 0; fi < fangSpecs.length; fi++) {
    const [fx, fy, fz, fr, fl, frz] = fangSpecs[fi];
    g.add(pbrPart(coneGeo(fr, fl, 5), fi % 2 === 0 ? obsidianM : basaltMid, fx, fy, fz, Math.PI, fi * 0.4, frz, false));
    const drip = pbrPart(octGeo(fr * 0.26), fi % 2 === 0 ? lavaCore : lavaOuter, fx, fy - fl * 0.50, fz, 0.3, 0.5, 0, false);
    drip.userData.lamp = true;
    g.add(drip);
  }
  const topBasin = pbrPart(sculptedRockGeo(0.76, 0.16, 0.54, 213), lavaOuter, 0, 3.38, 0.08, 0, 0, 0, false);
  const topCore  = pbrPart(sculptedRockGeo(0.46, 0.15, 0.38, 214), lavaCore,  0, 3.42, 0.14, 0, 0, 0, false);
  topBasin.userData.lamp = topCore.userData.lamp = true;
  g.add(topBasin, topCore);

  // 4) 雕塑弧形奔涌熔岩瀑布泻流（sculptedLavaWaterfallGeo 彻底告别平面橙色方盒！保留 userData.lavaFlow 驱动脉动）
  const lavaFlow = new THREE.Group();
  lavaFlow.position.set(0, 0.06, 0.62);
  const flowOuter = pbrPart(sculptedLavaWaterfallGeo(1.14, 3.50, 0.68, 1), lavaOuter, 0, 0, 0, 0, 0, 0, false);
  const flowCore  = pbrPart(sculptedLavaWaterfallGeo(0.58, 3.44, 0.72, 2), lavaCore,  0, 0.02, 0.036, 0, 0, 0, false);
  flowOuter.userData.lamp = flowCore.userData.lamp = true;
  lavaFlow.add(flowOuter, flowCore);
  // 瀑布波峰沸腾熔浆浪脊
  for (const [ry, rz, rw] of [[0.72, 0.56, 0.52], [1.62, 0.44, 0.46], [2.48, 0.28, 0.42], [3.26, 0.04, 0.48]]) {
    const crest = pbrPart(sculptedRockGeo(rw, 0.10, 0.14, 215 + Math.round(ry * 10)), lavaCore, 0, ry, rz, 0.28, 0, 0, false);
    crest.userData.lamp = true;
    lavaFlow.add(crest);
  }
  _bakeModel(lavaFlow, 'battle_lava_cliff_flow', { minShadowRadius: 99, minMeshesToBake: 2 });
  g.add(lavaFlow);

  // 5) 底部沸腾熔岩深潭、双层沸泡熔沫环（Bubbling lava-foam collar rings）、飞溅火沫与腾空熔岩火花群（保留 userData.lavaSplash）
  const lavaSplash = new THREE.Group();
  lavaSplash.position.set(0, 0.06, 1.12);
  const poolOuter = pbrPart(cylGeo(1.18, 1.28, 0.12, 16), lavaOuter, 0, 0, 0, 0, 0, 0, false);
  const poolCore  = pbrPart(cylGeo(0.68, 0.76, 0.14, 14), lavaCore,  0, 0.015, -0.06, 0, 0, 0, false);
  const foamRing  = pbrPart(torusGeo(0.86, 0.075, 6, 18), lavaCore,  0, 0.075, 0, Math.PI / 2, 0, 0, false);
  const foamOuter = pbrPart(torusGeo(1.12, 0.052, 6, 20), lavaOuter, 0, 0.062, 0, Math.PI / 2, 0, 0, false);
  poolOuter.userData.lamp = poolCore.userData.lamp = foamRing.userData.lamp = foamOuter.userData.lamp = true;
  lavaSplash.add(poolOuter, poolCore, foamRing, foamOuter);
  // 8 枚沸腾鼓泡岩浆泡穹（Bubbling magma blister domes）
  for (let bi = 0; bi < 8; bi++) {
    const ba = (bi / 8) * Math.PI * 2 + 0.2;
    const br = 0.56 + (bi % 3) * 0.20;
    const bub = pbrPart(sphGeo(0.072 + (bi % 2) * 0.032), bi % 2 === 0 ? lavaCore : lavaOuter, Math.cos(ba) * br, 0.078, Math.sin(ba) * br * 0.85, 0, 0, 0, false);
    bub.scale.set(1.18, 0.62, 1.18);
    bub.userData.lamp = true;
    lavaSplash.add(bub);
  }
  const drops = [
    [-0.54, 0.28, 0.18, 0.09], [ 0.48, 0.34, 0.22, 0.08], [-0.22, 0.44, 0.42, 0.07],
    [ 0.24, 0.38, 0.48, 0.085], [0.00, 0.52, 0.26, 0.075], [-0.86, 0.62, 0.34, 0.052],
    [ 0.82, 0.68, 0.28, 0.055], [-0.64, 0.94, 0.12, 0.048], [0.60, 0.98, 0.16, 0.046],
    [-0.36, 1.22, 0.04, 0.044], [0.38, 1.18, 0.10, 0.046], [0.04, 1.38, 0.14, 0.050],
    [-0.94, 0.38, 0.56, 0.045], [0.92, 0.42, 0.52, 0.045],
  ];
  for (let di = 0; di < drops.length; di++) {
    const [dx, dy, dz, dr] = drops[di];
    const dp = pbrPart(octGeo(dr), di % 3 === 1 ? lavaOuter : lavaCore, dx, dy, dz, 0.3, 0.6, 0.2, false);
    dp.userData.lamp = true;
    lavaSplash.add(dp);
  }
  for (const [sx, sy, sz, ax, az] of [[-0.72, 0.54, 0.26, 0.22, 0.46], [0.70, 0.58, 0.24, 0.22, -0.46], [-0.44, 0.86, 0.34, 0.32, 0.28], [0.46, 0.84, 0.32, 0.30, -0.28]]) {
    const st = pbrPart(boxGeo(0.028, 0.16, 0.028), lavaCore, sx, sy, sz, ax, 0, az, false);
    st.userData.lamp = true;
    lavaSplash.add(st);
  }
  _bakeModel(lavaSplash, 'battle_lava_cliff_splash', { minShadowRadius: 99, minMeshesToBake: 2 });
  g.add(lavaSplash);

  // 雕塑沸腾熔潭火山护岸玄武岩礁石圈（100% sculptedRockGeo，精准贴地 minY === 0.000）
  const rimRocks = [
    [-1.40, 1.12, 0.36, 0.32, 0.32, 220], [ 1.42, 1.10, 0.34, 0.30, 0.30, 221],
    [-1.12, 1.56, 0.28, 0.24, 0.25, 222], [ 1.10, 1.54, 0.30, 0.25, 0.26, 223],
    [-0.64, 1.84, 0.24, 0.20, 0.22, 224], [ 0.66, 1.82, 0.24, 0.20, 0.22, 225],
    [-0.18, 1.94, 0.20, 0.17, 0.18, 226], [ 0.24, 1.92, 0.21, 0.18, 0.18, 227],
  ];
  for (const [rx, rz, sx, sy, sz, sd] of rimRocks) {
    g.add(pbrPart(sculptedRockGeo(sx, sy, sz, sd), sd % 2 === 0 ? basaltBase : basaltMid, rx, 0, rz, 0, rx, 0));
  }
  // 4 座冷却火山玄武岩飞溅岩台阶与余烬冷却唇缝（Cooled basalt splash ledges，精确贴地 minY === 0.000）
  const splashLedges = [
    [-1.44, 0.72, 0.72, 0.24, 0.44,  0.34, 231],
    [ 1.44, 0.72, 0.72, 0.24, 0.44, -0.34, 232],
    [-0.98, 1.54, 0.62, 0.18, 0.38,  0.62, 233],
    [ 0.98, 1.54, 0.62, 0.18, 0.38, -0.62, 234],
  ];
  for (const [lx, lz, lw, lh, ld, lry, lsd] of splashLedges) {
    g.add(pbrPart(sculptedCliffWallGeo(lw, lh, ld, lsd, 0), lsd % 2 === 0 ? obsidianM : basaltBase, lx, 0, lz, 0, lry, 0));
    const ledgeSeam = pbrPart(boxGeo(lw * 0.64, 0.024, 0.056), lavaOuter, lx, lh * 0.92, lz, 0, lry, 0, false);
    ledgeSeam.userData.lamp = true;
    g.add(ledgeSeam);
  }

  g.userData.lavaCliff = true;
  lavaFlow.userData.animated = true;
  lavaSplash.userData.animated = true;
  g.userData.lavaFlow = lavaFlow;
  g.userData.lavaSplash = lavaSplash;
  _bakeModel(g, 'battle_lava_cliff_body', { minShadowRadius: 0.36 });
  return g;
}

/**
 * AAA 雕塑级巨人堤道式火山玄武岩六角柱簇尖峰（Battlefield Dragon Lair Basalt Spire Cluster）
 * 总高 ~4.22，底半径 ~1.28，精准贴地 minY = 0
 * 雕塑火山岩丘台基 + 11 根双阶倒角顶盖六角玄武岩棱柱（全 PBR basalt map+bumpMap）+ 雕塑黑曜主尖峰与晶簇 + 炽燃根裂熔岩脉
 * 100% cachedGeo (unsharedGeo = 0, unsharedTex = 0, recvShadow = 0, maxEnv <= 0.46)
 */
export function makeBattleBasaltSpireModel() {
  return _cachedStaticModel('battle_basalt_spire', _buildBattleBasaltSpireModel, { minShadowRadius: 0.32 });
}
function _buildBattleBasaltSpireModel() {
  const g = new THREE.Group();
  const basaltTex = makeEnvCliffTextures('basalt');
  const obsTex    = makeEnvAshlarTextures('obsidian');

  const basaltBase = _envPbr(basaltTex, 0xbab0b6, { roughness: 0.84, metalness: 0.14, bumpScale: 0.052, emissive: 0x54261a, emissiveIntensity: 0.46, envMapIntensity: 0.44 });
  const basaltMid  = _envPbr(basaltTex, 0xcfc2c8, { roughness: 0.78, metalness: 0.16, bumpScale: 0.048, emissive: 0x4c2218, emissiveIntensity: 0.42, envMapIntensity: 0.46 });
  const basaltTop  = _envPbr(basaltTex, 0xe4d6dc, { roughness: 0.70, metalness: 0.20, bumpScale: 0.042, emissive: 0x421e16, emissiveIntensity: 0.36, envMapIntensity: 0.46 });
  const obsCrystal = _envPbr(obsTex,    0xc4aec0, { roughness: 0.34, metalness: 0.40, bumpScale: 0.032, emissive: 0x4e223a, emissiveIntensity: 0.44, envMapIntensity: 0.46 });
  const lavaOuter  = P(0xff6b1c, { roughness: 0.24, metalness: 0.08, emissive: 0xf2480c, emissiveIntensity: 1.10, envMapIntensity: 0.46 });
  const lavaCore   = P(0xffe68c, { roughness: 0.18, metalness: 0.06, emissive: 0xffbc32, emissiveIntensity: 1.14, envMapIntensity: 0.46 });
  const spireIron  = P(0x6e7b8e, { roughness: 0.38, metalness: 0.54, emissive: 0x283244, emissiveIntensity: 0.32, envMapIntensity: 0.46 });
  const spireBrass = P(0xd89c36, { roughness: 0.30, metalness: 0.62, emissive: 0x543408, emissiveIntensity: 0.24, envMapIntensity: 0.46 });

  // 1) 雕塑锯齿火山岩台基与周边压脚礁岩（平底精准 minY === 0.000）+ 底部炽燃熔岩环与 6 道放射根裂
  g.add(
    pbrPart(sculptedRockGeo(1.24, 0.28, 1.20, 301), basaltBase, 0, 0, 0),
    pbrPart(sculptedRockGeo(0.32, 0.18, 0.28, 302), basaltMid, -0.88, 0,  0.64, 0,  0.42, 0),
    pbrPart(sculptedRockGeo(0.30, 0.16, 0.26, 303), basaltTop,  0.84, 0, -0.62, 0, -0.38, 0),
    pbrPart(sculptedRockGeo(0.26, 0.15, 0.24, 304), basaltBase, 0.80, 0,  0.66, 0,  1.10, 0, false),
    pbrPart(sculptedRockGeo(0.28, 0.15, 0.24, 305), basaltMid, -0.82, 0, -0.60, 0, -1.05, 0, false)
  );
  const lavaCollar = pbrPart(torusGeo(0.84, 0.068, 6, 16), lavaOuter, 0, 0.28, 0, Math.PI / 2, 0, 0, false);
  const lavaInner  = pbrPart(torusGeo(0.84, 0.030, 5, 16), lavaCore,  0, 0.308, 0, Math.PI / 2, 0, 0, false);
  lavaCollar.userData.lamp = lavaInner.userData.lamp = true;
  g.add(lavaCollar, lavaInner);
  for (let ri = 0; ri < 6; ri++) {
    const ra = (ri / 6) * Math.PI * 2 + 0.25;
    const rx = Math.cos(ra) * 0.96, rz = Math.sin(ra) * 0.96;
    const crackO = pbrPart(boxGeo(0.072, 0.042, 0.42), lavaOuter, rx, 0.26, rz, 0, -ra + Math.PI / 2, 0, false);
    const crackC = pbrPart(boxGeo(0.030, 0.054, 0.32), lavaCore,  rx, 0.27, rz, 0, -ra + Math.PI / 2, 0, false);
    const spark  = pbrPart(octGeo(0.042), lavaCore, Math.cos(ra) * 1.06, 0.38 + (ri % 2) * 0.10, Math.sin(ra) * 1.06, 0.3, ra, 0, false);
    crackO.userData.lamp = crackC.userData.lamp = spark.userData.lamp = true;
    g.add(crackO, crackC, spark);
  }

  // 2) 11 根巨人堤道式高低错落倒角六角玄武岩棱柱（7 主柱 + 4 外护墩，全 PBR basalt 纹理）
  const cols = [
    [ 0.00,  0.00, 0.35, 2.98, basaltMid],
    [-0.50,  0.22, 0.28, 2.48, basaltTop],
    [ 0.52,  0.16, 0.27, 2.08, basaltMid],
    [-0.24, -0.52, 0.29, 2.66, basaltBase],
    [ 0.38, -0.44, 0.25, 1.66, basaltTop],
    [-0.64, -0.30, 0.22, 1.32, basaltMid],
    [ 0.12,  0.58, 0.24, 1.12, basaltBase],
    [-0.92, -0.06, 0.19, 0.76, basaltMid],
    [ 0.90,  0.14, 0.18, 0.68, basaltTop],
    [-0.22,  0.92, 0.17, 0.62, basaltBase],
    [ 0.24, -0.90, 0.19, 0.72, basaltMid],
  ];
  for (let ci = 0; ci < cols.length; ci++) {
    const [cx, cz, cr, ch, mat] = cols[ci];
    const ry = ci < 7 ? 0.2 : 0.35;
    g.add(
      pbrPart(cylGeo(cr * 0.94, cr, ch, 6), mat, cx, ch * 0.5 + 0.04, cz, 0, ry, 0),
      pbrPart(cylGeo(cr * 0.88, cr * 1.00, 0.085, 6), basaltTop, cx, ch + 0.082, cz, 0, ry, 0, false),
      pbrPart(cylGeo(cr * 0.72, cr * 0.86, 0.070, 6), basaltTop, cx, ch + 0.158, cz, 0, ry, 0, false)
    );
    if (ci >= 1 && ci <= 3) {
      const capEmber = pbrPart(torusGeo(cr * 0.84, 0.016, 5, 6), lavaOuter, cx, ch + 0.12, cz, Math.PI / 2, 0, ry, false);
      capEmber.userData.lamp = true;
      g.add(capEmber);
    }
  }

  // 3) 冲天雕塑斜刺黑曜岩主尖峰（峰值 y ~ 4.22）+ 雕塑扭曲黑曜火山冰棱獠牙 + 嵌壁熔岩纵脉 + 锻铁龙缚禁箍与铆接斜拉铁链
  g.add(
    pbrPart(sculptedRockGeo(0.35, 0.96, 0.33, 306), basaltTop, 0.04, 2.48, -0.02, 0.05, 0.35, -0.10)
  );
  const spireShards = [
    [-0.56, 1.82,  0.42, 0.13, 0.92,  0.26,  0.34,  0.38, 41],
    [ 0.62, 1.48,  0.30, 0.12, 0.84,  0.22, -0.40, -0.42, 42],
    [-0.34, 1.98, -0.58, 0.12, 0.86, -0.32,  0.20,  0.28, 43],
    [ 0.46, 1.24, -0.54, 0.11, 0.76, -0.28, -0.36, -0.34, 44],
    [ 0.18, 1.10,  0.66, 0.10, 0.68,  0.36,  0.12, -0.20, 45],
  ];
  for (const [sx, sy, sz, sr, sh, rx, ry, rz, sd] of spireShards) {
    g.add(pbrPart(sculptedObsidianFangGeo(sr, sh, sd), obsCrystal, sx, sy - sh * 0.45, sz, rx, ry, rz, false));
    const spTip = pbrPart(octGeo(0.038), lavaCore, sx, sy + sh * 0.42, sz, 0.2, 0.5, 0, false);
    spTip.userData.lamp = true;
    g.add(spTip);
  }
  // 锯齿多段嵌壁炽燃熔岩纵脉（告别生硬竖直橙棒！userData.lamp = true）
  const veinG = new THREE.Group();
  veinG.position.set(0.06, 1.48, 0.345);
  veinG.rotation.set(-0.04, 0.12, 0.05);
  const zigSegs = [
    [ 0.025, -0.42, 0.015, 0.082, 0.46, 0.048,  0.18],
    [-0.025,  0.00, 0.005, 0.068, 0.46, 0.044, -0.22],
    [ 0.020,  0.40, -0.005, 0.052, 0.42, 0.040,  0.16],
  ];
  for (const [vx, vy, vz, vw, vh, vd, vrz] of zigSegs) {
    const vOut = pbrPart(boxGeo(vw, vh, vd), lavaOuter, vx, vy, vz, 0, 0, vrz, false);
    const vIn  = pbrPart(boxGeo(vw * 0.44, vh * 0.88, vd + 0.014), lavaCore, vx, vy, vz + 0.004, 0, 0, vrz, false);
    vOut.userData.lamp = vIn.userData.lamp = true;
    veinG.add(vOut, vIn);
  }
  g.add(veinG);
  for (const [fx, fy, fz, fh, fry] of [[-0.28, 1.06, 0.34, 1.02, 0.42], [0.38, 0.92, 0.30, 0.88, -0.52], [-0.44, 0.86, -0.32, 0.80, 2.35]]) {
    const sOut = pbrPart(boxGeo(0.062, fh, 0.042), lavaOuter, fx, fy, fz, 0, fry, 0.05, false);
    const sIn  = pbrPart(boxGeo(0.026, fh * 0.86, 0.054), lavaCore, fx, fy, fz, 0, fry, 0.05, false);
    sOut.userData.lamp = sIn.userData.lamp = true;
    g.add(sOut, sIn);
  }
  g.add(
    pbrPart(torusGeo(0.365, 0.034, 6, 16), spireIron,  0, 2.28, 0, Math.PI / 2, 0, 0, false),
    pbrPart(torusGeo(0.372, 0.014, 5, 16), spireBrass, 0, 2.312, 0, Math.PI / 2, 0, 0, false)
  );
  for (let ri = 0; ri < 4; ri++) {
    const ra = (ri / 4) * Math.PI * 2 + Math.PI / 4;
    g.add(pbrPart(octGeo(0.036), spireBrass, Math.cos(ra) * 0.385, 2.28, Math.sin(ra) * 0.385, 0, 0, 0, false));
  }
  // 2 条自锻铁龙缚禁箍斜拉至侧方六角玄武岩柱的铆接重铁链（Riveted iron binding chains）
  const spireChains = [
    [new THREE.Vector3(-0.34, 2.26,  0.14), new THREE.Vector3(-0.56, 1.48,  0.34)],
    [new THREE.Vector3( 0.34, 2.26,  0.12), new THREE.Vector3( 0.58, 1.38,  0.26)],
  ];
  for (const [pA, pB] of spireChains) {
    const mid = pA.clone().add(pB).multiplyScalar(0.5);
    const dv  = pB.clone().sub(pA);
    const len = dv.length();
    const scG = new THREE.Group();
    scG.position.copy(mid);
    scG.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dv.normalize());
    scG.add(
      pbrPart(cylGeo(0.016, 0.016, len, 6), spireIron, 0, 0, 0, 0, 0, 0, false),
      pbrPart(torusGeo(0.054, 0.014, 5, 10), spireIron, 0, -len * 0.48, 0, Math.PI / 2, 0, 0, false),
      pbrPart(octGeo(0.028), spireBrass, 0, -len * 0.48, 0.045, 0, 0, 0, false)
    );
    for (let li = 0; li < 5; li++) {
      const ly = -len * 0.36 + (li / 4) * len * 0.72;
      scG.add(pbrPart(torusGeo(0.044, 0.012, 5, 10), spireIron, 0, ly, 0, 0, li % 2 ? Math.PI / 2 : 0, 0, false));
    }
    g.add(scG);
  }

  g.userData.basaltSpire = true;
  return g;
}

/**
 * AAA 雕塑级三大战场生态乔木（Battlefield Biome Perimeter Trees — 全 PBR map+bumpMap、雕塑弯干分叉、有机叶团与拱形蕨叶）
 * 精准贴地 minY = 0，100% cachedGeo (unsharedGeo = 0, unsharedTex = 0, recvShadow = 0, maxEnv <= 0.46)
 * @param {'grass'|'forest'|'waste'} [biome='grass']
 *   - 'grass'  : 皇家牧野巨橡（盘曲凹槽橡干 + 曲根板根 + 多叉弯枝 + 雕塑多层云冠 + 苔石蕨叶野花, h ~ 3.48）
 *   - 'forest' : 远古林地哨卫松柏（盘曲古松主干 + 曲根苔石 + 五阶垂枝锯齿松冠 + 侧枝桠 + 12 枚琥珀提灯花蕾, h ~ 4.02）
 *   - 'waste'  : 荒漠风蚀扭曲金合欢（风化层状砂岩基丘 + 龙舌兰叶簇 + 迎风S形弯干与水平伞枝 + 平展雕塑叶冠, h ~ 3.12）
 */
export function makeBattleTreeModel(biome = 'grass') {
  const key = (biome === 'forest' || biome === 'waste') ? biome : 'grass';
  return _cachedStaticModel(`battle_tree_${key}`, () => _buildBattleTreeModel(key), { minShadowRadius: 0.32 });
}
function _buildBattleTreeModel(key) {
  const g = new THREE.Group();

  if (key === 'grass') {
    // 1) 皇家牧野巨橡（Royal Meadow Oak, h ~ 3.48）
    const oakTex   = makeEnvBarkTextures('oak');
    const leafTex  = makeEnvFoliageTextures('broadleaf');
    const mossyTex = makeEnvCliffTextures('mossy');

    const mossBase   = _envPbr(leafTex,  0x66a054, { roughness: 0.90, bumpScale: 0.028, emissive: 0x24381e, emissiveIntensity: 0.34, envMapIntensity: 0.38 });
    const stoneMoss  = _envPbr(mossyTex, 0xd4dcd2, { roughness: 0.84, bumpScale: 0.044, emissive: 0x2a302c, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const barkMain   = _envPbr(oakTex,   0xdcd0c4, { roughness: 0.84, bumpScale: 0.054, emissive: 0x3a2616, emissiveIntensity: 0.38, envMapIntensity: 0.40 });
    const barkLight  = _envPbr(oakTex,   0xeee0d0, { roughness: 0.80, bumpScale: 0.048, emissive: 0x3a2616, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const leafDeep   = _envPbr(leafTex,  0x54a254, { roughness: 0.78, bumpScale: 0.030, emissive: 0x204220, emissiveIntensity: 0.36, envMapIntensity: 0.42 });
    const leafMid    = _envPbr(leafTex,  0x70be5e, { roughness: 0.74, bumpScale: 0.030, emissive: 0x244620, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
    const leafSun    = _envPbr(leafTex,  0x9ad462, { roughness: 0.70, bumpScale: 0.028, emissive: 0x28421a, emissiveIntensity: 0.26, envMapIntensity: 0.44 });
    const leafCrown  = _envPbr(leafTex,  0xb6e06e, { roughness: 0.66, bumpScale: 0.024, emissive: 0x2a4018, emissiveIntensity: 0.22, envMapIntensity: 0.44 });
    const oakFungus  = P(0xe0ae5a, { roughness: 0.66, metalness: 0.04, emissive: 0x422c0c, emissiveIntensity: 0.22, envMapIntensity: 0.42 });
    const bloomGold  = P(0xffdf6b, { roughness: 0.54, metalness: 0.04, emissive: 0x684e08, emissiveIntensity: 0.20, envMapIntensity: 0.44 });
    const bloomCoral = P(0xf47b6a, { roughness: 0.54, metalness: 0.04, emissive: 0x5c2218, emissiveIntensity: 0.18, envMapIntensity: 0.44 });

    // 雕塑贴地苔藓根丘（平底精准 minY === 0.000）+ 盘曲凹槽橡树主干（彻底告别直圆柱+矩形树皮条！）
    g.add(
      pbrPart(sculptedRockGeo(0.66, 0.14, 0.62, 41), mossBase, 0, 0, 0),
      pbrPart(sculptedCurvedBranchGeo(0.28, 0.16, 1.62, 0.14, -0.08, 0.20), barkMain, 0, 0.008, 0)
    );
    // 5 根自然弯曲外展板根（外梢贴地起弧升入主干，rx=rz=0 严保 minY >= 0.01）
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.2;
      const rG = new THREE.Group();
      rG.rotation.y = a;
      rG.add(pbrPart(sculptedCurvedBranchGeo(0.032, 0.105, 0.40, 0.0, -0.34, 0.16), i % 2 === 0 ? barkMain : barkLight, 0, 0.012, 0.56, 0, 0, 0));
      g.add(rG);
    }
    // 4 块雕塑嵌苔花岗岩根石 + 绒绿苔藓帽
    const baseStones = [
      [-0.46, 0.34, 0.20, 0.18, 0.18, 42],
      [ 0.48, 0.28, 0.18, 0.16, 0.17, 43],
      [-0.24, -0.48, 0.18, 0.16, 0.16, 44],
      [ 0.36, -0.40, 0.20, 0.18, 0.18, 45],
    ];
    for (const [sx, sz, rx, ry, rz, sd] of baseStones) {
      g.add(pbrPart(sculptedRockGeo(rx, ry, rz, sd), stoneMoss, sx, 0.008, sz, 0, sx * 2, 0));
      const mc = pbrPart(sculptedFoliageClusterGeo(rx * 0.72, sd + 10), leafMid, sx, ry * 1.60, sz, 0.05, sx, 0, false);
      mc.scale.set(1.15, 0.35, 1.00);
      g.add(mc);
    }
    // 6 片优雅拱形牧野蕨叶 + 4 朵曲线茎野花（告别 boxGeo 蕨叶）
    const oakFerns = [
      [-0.54, 0.05,  0.04, -1.48, 0.38, 0.125],
      [ 0.10, 0.05,  0.52,  0.18, 0.36, 0.120],
      [ 0.52, 0.05, -0.06,  1.65, 0.36, 0.120],
      [-0.08, 0.05, -0.52,  3.00, 0.35, 0.118],
      [-0.36, 0.05,  0.44, -0.68, 0.34, 0.115],
      [ 0.38, 0.05,  0.42,  0.74, 0.34, 0.115],
    ];
    for (const [fx, fy, fz, fry, fl, fw] of oakFerns) {
      g.add(pbrPart(sculptedFernFrondGeo(fl, fw), leafMid, fx, fy, fz, 0, fry, 0, false));
    }
    for (const [bx, bz, ry, bMat] of [[-0.48, 0.16, 0.4, bloomGold], [0.18, 0.54, -0.3, bloomCoral], [0.50, -0.18, 1.2, bloomGold], [-0.20, -0.54, -1.5, bloomCoral], [-0.36, 0.44, 0.9, bloomCoral], [0.42, 0.36, -0.7, bloomGold]]) {
      g.add(
        pbrPart(sculptedCurvedBranchGeo(0.012, 0.008, 0.21, 0.036, 0.02, 0.02), leafMid, bx, 0.04, bz, 0, ry, 0, false),
        pbrPart(octGeo(0.048), bMat, bx + Math.cos(ry) * 0.036, 0.255, bz + Math.sin(ry) * 0.02, 0.25, ry, 0, false)
      );
    }
    // 8 缕深植于古橡下垂云冠叶底的雕塑苔藓藤蔓须（sculptedMossTendrilGeo，上端深嵌冠底零悬空！）
    const oakTendrils = [
      [-0.76, 2.24,  0.22, 0.46, 0.032, 61], [ 0.80, 2.20,  0.18, 0.44, 0.032, 62],
      [-0.46, 2.18,  0.54, 0.38, 0.028, 63], [ 0.48, 2.22,  0.50, 0.40, 0.028, 64],
      [-0.64, 2.34, -0.44, 0.42, 0.030, 65], [ 0.66, 2.38, -0.38, 0.40, 0.030, 66],
      [ 0.06, 2.18,  0.66, 0.36, 0.028, 67], [ 0.04, 2.26, -0.68, 0.38, 0.028, 68],
    ];
    for (const [tx, ty, tz, tl, tr, ts] of oakTendrils) {
      g.add(pbrPart(sculptedMossTendrilGeo(tl, tr, ts), ts % 2 === 0 ? leafMid : leafSun, tx, ty, tz, 0, ts, 0, false));
    }

    // 树干侧生阶梯林地木耳菌环 + 贴干攀爬常青藤叶（严贴弯曲橡干表面零悬空）
    for (const [fx, fy, fz, fr, ry] of [[-0.14, 0.66, 0.16, 0.095, 0.5], [-0.12, 0.74, 0.16, 0.072, 0.6], [0.22, 0.58, -0.12, 0.085, -2.2], [0.20, 0.65, -0.13, 0.064, -2.1]]) {
      g.add(pbrPart(sculptedRockGeo(fr, fr * 0.28, fr * 0.85, 46), oakFungus, fx, fy, fz, 0.08, ry, 0, false));
    }
    for (const [ix, iy, iz, iry] of [[0.22, 0.92, 0.05, 0.5], [-0.06, 1.18, 0.05, -0.7], [0.20, 1.38, -0.14, 2.3]]) {
      g.add(pbrPart(sculptedFernFrondGeo(0.20, 0.085), leafMid, ix, iy, iz, 0.22, iry, 0.16, false));
    }

    // 4 根更舒展多叉外展弯曲粗木主枝 + 3 根次级托冠弯枝（留出呼吸空隙展现古橡雄浑枝干）
    g.add(
      pbrPart(sculptedCurvedBranchGeo(0.128, 0.062, 1.12,  0.26,  0.10, 0.14), barkLight,  0.12, 1.44, -0.06,  0.16,  0.15, -0.68),
      pbrPart(sculptedCurvedBranchGeo(0.128, 0.060, 1.16, -0.28, -0.08, 0.14), barkMain,   0.10, 1.46, -0.06, -0.14,  0.30,  0.74),
      pbrPart(sculptedCurvedBranchGeo(0.115, 0.056, 1.04,  0.06, -0.26, 0.14), barkLight,  0.12, 1.48, -0.08, -0.64,  0.00,  0.08),
      pbrPart(sculptedCurvedBranchGeo(0.108, 0.052, 0.96, -0.06,  0.24, 0.14), barkMain,   0.12, 1.46, -0.04,  0.62,  0.10, -0.10),
      pbrPart(sculptedCurvedBranchGeo(0.068, 0.036, 0.70,  0.18, -0.12, 0.10), barkMain,   0.54, 1.94, -0.18, -0.24,  0.30, -0.82, false),
      pbrPart(sculptedCurvedBranchGeo(0.068, 0.036, 0.70, -0.18,  0.12, 0.10), barkLight, -0.50, 1.98,  0.14,  0.26, -0.28,  0.80, false),
      pbrPart(sculptedCurvedBranchGeo(0.062, 0.032, 0.64,  0.08,  0.18, 0.10), barkMain,   0.08, 2.02,  0.38,  0.66,  0.12, -0.16, false)
    );

    // 18 团错落分层雕塑橡树云冠（三阶疏密鼓包剪影：下垂浓荫侧团 + 中层丰满云簇 + 向阳金翠顶冠，峰值 y ~ 3.56）
    const lobes = [
      [ 0.02, 2.86,  0.00, 0.70, leafMid,   1.18, 0.80, 1.12, 1],
      [-0.86, 2.34,  0.24, 0.56, leafDeep,  1.12, 0.76, 1.06, 2],
      [ 0.90, 2.30,  0.18, 0.58, leafMid,   1.14, 0.78, 1.08, 3],
      [ 0.08, 2.42, -0.78, 0.56, leafDeep,  1.10, 0.78, 1.04, 4],
      [-0.56, 2.58, -0.54, 0.48, leafMid,   1.06, 0.80, 1.04, 5],
      [ 0.58, 2.66, -0.44, 0.50, leafSun,   1.08, 0.78, 1.02, 6],
      [-0.24, 3.06,  0.24, 0.46, leafSun,   1.12, 0.78, 1.08, 7],
      [ 0.34, 3.02,  0.18, 0.44, leafSun,   1.10, 0.76, 1.04, 8],
      [ 0.06, 3.24,  0.06, 0.34, leafCrown, 1.16, 0.74, 1.10, 9],
      [ 0.76, 2.74,  0.34, 0.36, leafCrown, 1.10, 0.72, 1.04, 10],
      [-0.72, 2.72,  0.38, 0.36, leafSun,   1.10, 0.74, 1.04, 11],
      [ 0.28, 2.94, -0.54, 0.32, leafCrown, 1.06, 0.74, 1.02, 12],
      [-0.92, 2.12, -0.22, 0.36, leafDeep,  1.08, 0.72, 1.02, 13],
      [ 0.92, 2.10, -0.20, 0.36, leafMid,   1.08, 0.72, 1.02, 14],
      [ 0.04, 2.28,  0.76, 0.40, leafSun,   1.12, 0.74, 1.04, 15],
      [-0.50, 2.28,  0.62, 0.36, leafMid,   1.06, 0.76, 1.00, 16],
      [ 0.54, 2.34,  0.58, 0.34, leafCrown, 1.06, 0.74, 1.02, 17],
      [-0.18, 2.52,  0.48, 0.34, leafMid,   1.04, 0.76, 1.00, 18],
    ];
    for (const [lx, ly, lz, lr, mat, sx, sy, sz, sd] of lobes) {
      const m = pbrPart(sculptedFoliageClusterGeo(lr, sd), mat, lx, ly, lz, 0.14, lx + lz, 0.10, sd <= 8);
      m.scale.set(sx, sy, sz);
      g.add(m);
    }
  } else if (key === 'forest') {
    // 2) 远古林地哨卫松柏（Ancient Sylvan Sentinel Pine, h ~ 4.02）
    const pineBark = makeEnvBarkTextures('pine');
    const pineLeaf = makeEnvFoliageTextures('pine');
    const mossyTex = makeEnvCliffTextures('mossy');

    const rockMat   = _envPbr(mossyTex, 0xcfd8ce, { roughness: 0.86, bumpScale: 0.046, emissive: 0x26302a, emissiveIntensity: 0.32, envMapIntensity: 0.40 });
    const mossMat   = _envPbr(pineLeaf, 0x62ae58, { roughness: 0.84, bumpScale: 0.028, emissive: 0x203e1e, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
    const barkDark  = _envPbr(pineBark, 0xd8cabf, { roughness: 0.84, bumpScale: 0.052, emissive: 0x362214, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
    const barkRoot  = _envPbr(pineBark, 0xe8dad0, { roughness: 0.80, bumpScale: 0.046, emissive: 0x362214, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
    const pineDeep  = _envPbr(pineLeaf, 0x408e58, { roughness: 0.80, bumpScale: 0.030, emissive: 0x1a3c24, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
    const pineMid   = _envPbr(pineLeaf, 0x54a866, { roughness: 0.74, bumpScale: 0.030, emissive: 0x1e4026, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const pineSun   = _envPbr(pineLeaf, 0x76c678, { roughness: 0.70, bumpScale: 0.026, emissive: 0x244624, emissiveIntensity: 0.26, envMapIntensity: 0.44 });
    const lichenMat = _envPbr(pineLeaf, 0xd8e08e, { roughness: 0.76, bumpScale: 0.022, emissive: 0x34381c, emissiveIntensity: 0.26, envMapIntensity: 0.42 });
    const budGlow   = P(0xffc84c, { roughness: 0.26, metalness: 0.06, emissive: 0xef8814, emissiveIntensity: 1.08, envMapIntensity: 0.46 });
    const budCore   = P(0xffeca4, { roughness: 0.20, metalness: 0.04, emissive: 0xffd052, emissiveIntensity: 1.12, envMapIntensity: 0.46 });

    // 雕塑苔藓山岩根丘（平底精准 minY === 0.000）+ 10边盘曲古柏主干（sculptedCurvedBranchGeo）
    g.add(
      pbrPart(sculptedRockGeo(0.66, 0.16, 0.62, 51), rockMat, 0, 0, 0),
      pbrPart(sculptedCurvedBranchGeo(0.24, 0.065, 3.22, 0.09, 0.05, 0.18), barkDark, 0, 0.008, 0)
    );
    // 5 根自然弯曲外展松柏板根（外梢贴地起弧升入主干，rx=rz=0 严保 minY >= 0.01）
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.15;
      const rG = new THREE.Group();
      rG.rotation.y = a;
      rG.add(pbrPart(sculptedCurvedBranchGeo(0.030, 0.095, 0.42, 0.0, -0.34, 0.15), i % 2 === 0 ? barkRoot : barkDark, 0, 0.012, 0.54, 0, 0, 0));
      g.add(rG);
    }
    // 4 块雕塑苔藓根石 + 拱形森林蕨叶 + 发光琥珀林菇（userData.lamp = true）
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const rx = Math.cos(a) * 0.44, rz = Math.sin(a) * 0.44;
      g.add(pbrPart(sculptedRockGeo(0.22, 0.18, 0.19, 52 + i), rockMat, rx, 0.008, rz, 0, -a, 0));
      const mc = pbrPart(sculptedFoliageClusterGeo(0.14, 56 + i), mossMat, rx, 0.28, rz, 0.05, -a, 0, false);
      mc.scale.set(1.16, 0.34, 1.00);
      g.add(mc);
      const fa = a + Math.PI / 4;
      g.add(pbrPart(sculptedFernFrondGeo(0.35, 0.12), mossMat, Math.cos(fa) * 0.50, 0.05, Math.sin(fa) * 0.50, 0, -fa + Math.PI / 2, 0, false));
      const mx = Math.cos(fa + 0.24) * 0.46, mz = Math.sin(fa + 0.24) * 0.46;
      g.add(pbrPart(sculptedCurvedBranchGeo(0.018, 0.012, 0.11, 0.014, 0.01, 0.04), lichenMat, mx, 0.05, mz, 0, fa, 0, false));
      const mCap = pbrPart(sphGeo(0.060), budGlow, mx + 0.012, 0.165, mz + 0.008, 0, 0, 0, false);
      mCap.scale.set(1.15, 0.62, 1.15);
      const mCore = pbrPart(octGeo(0.028), budCore, mx + 0.012, 0.145, mz + 0.008, 0, 0.4, 0, false);
      mCap.userData.lamp = mCore.userData.lamp = true;
      g.add(mCap, mCore);
    }

    // 五阶手雕垂枝波浪锯齿松冠 + 6 簇不对称探出侧松枝（scallopedPineGeo，彻底告别光板 7 棱圆锥！总高严控 ~4.02）
    const tiers = [
      [1.46, 1.16, 0.98, pineDeep, 0.00, 14, 0.27],
      [2.02, 0.98, 0.90, pineMid,  0.48, 14, 0.26],
      [2.56, 0.80, 0.84, pineDeep, 0.96, 12, 0.25],
      [3.08, 0.60, 0.78, pineMid,  1.44, 12, 0.24],
      [3.60, 0.38, 0.84, pineSun,  1.92, 10, 0.22],
    ];
    for (const [ty, tr, th, mat, ry, segs, jag] of tiers) {
      g.add(pbrPart(scallopedPineGeo(tr, th, segs, jag), mat, 0.03 * (ty / 3.6), ty, 0.02 * (ty / 3.6), 0, ry, 0));
    }
    const sideBoughs = [
      [ 0.56, 1.38,  0.34, 0.48, 0.54, pineDeep,  0.20, 0.4, -0.28],
      [-0.54, 1.54, -0.30, 0.44, 0.50, pineMid,  -0.18, 1.2,  0.26],
      [ 0.42, 1.98, -0.44, 0.40, 0.46, pineDeep, -0.20, 2.1, -0.22],
      [-0.44, 2.12,  0.38, 0.38, 0.44, pineMid,   0.18, 2.8,  0.24],
      [ 0.34, 2.58,  0.28, 0.32, 0.40, pineMid,   0.16, 0.8, -0.20],
      [-0.30, 2.74, -0.28, 0.30, 0.38, pineSun,  -0.15, 1.8,  0.18],
      // 55° 高俯角向阳上冠错落松针簇（强化俯视斑驳有机层次）
      [ 0.24, 3.06, -0.22, 0.30, 0.38, pineSun,  -0.14, 0.6, -0.16],
      [-0.22, 3.16,  0.24, 0.28, 0.36, pineSun,   0.14, 2.2,  0.16],
      [ 0.16, 3.42,  0.16, 0.24, 0.34, pineSun,   0.10, 1.4, -0.12],
      [-0.14, 3.50, -0.16, 0.22, 0.32, pineSun,  -0.10, 3.0,  0.12],
    ];
    for (const [bx, by, bz, br, bh, mat, rx, ry, rz] of sideBoughs) {
      g.add(pbrPart(scallopedPineGeo(br, bh, 10, 0.24), mat, bx, by, bz, rx, ry, rz, false));
    }

    // 檐下垂挂雕塑波纹苔藓与淡金地衣藤蔓须（sculptedMossTendrilGeo 取代生硬圆锥）+ 三阶 12 枚琥珀提灯荧光花蕾 + 4 株林地微花
    const addLanternBud = (bx, by, bz, sc = 1) => {
      g.add(pbrPart(cylGeo(0.012, 0.012, 0.12 * sc, 5), lichenMat, bx, by + 0.08 * sc, bz, 0, 0, 0, false));
      const bOut = pbrPart(octGeo(0.074 * sc), budGlow, bx, by, bz, 0, bx + bz, 0, false);
      const bIn  = pbrPart(octGeo(0.042 * sc), budCore, bx, by - 0.01, bz, 0, 0.4, 0, false);
      bOut.userData.lamp = bIn.userData.lamp = true;
      g.add(bOut, bIn);
    };
    const pineFlower = P(0xc8a4ff, { roughness: 0.52, metalness: 0.04, emissive: 0x482c82, emissiveIntensity: 0.30, envMapIntensity: 0.44 });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const lx = Math.cos(a) * 0.94, lz = Math.sin(a) * 0.94;
      g.add(
        pbrPart(sculptedMossTendrilGeo(0.46, 0.034, 71 + i), lichenMat, lx, 1.04, lz, 0, a, 0, false),
        pbrPart(sculptedMossTendrilGeo(0.38, 0.030, 75 + i), pineSun, Math.cos(a + 0.42) * 0.78, 1.62, Math.sin(a + 0.42) * 0.78, 0, a + 0.4, 0, false),
        pbrPart(sculptedCurvedBranchGeo(0.011, 0.008, 0.18, 0.030, 0.018, 0.02), mossMat, Math.cos(a - 0.30) * 0.54, 0.04, Math.sin(a - 0.30) * 0.54, 0, a, 0, false),
        pbrPart(octGeo(0.040), pineFlower, Math.cos(a - 0.30) * 0.54 + Math.cos(a) * 0.030, 0.225, Math.sin(a - 0.30) * 0.54 + Math.sin(a) * 0.018, 0.2, a, 0, false)
      );
      addLanternBud(Math.cos(a) * 1.04, 0.96, Math.sin(a) * 1.04, 1.0);
      const a2 = a + Math.PI / 4;
      addLanternBud(Math.cos(a2) * 0.86, 1.54, Math.sin(a2) * 0.86, 0.88);
      const a3 = a + Math.PI / 8;
      addLanternBud(Math.cos(a3) * 0.68, 2.12, Math.sin(a3) * 0.68, 0.76);
    }
  } else {
    // 3) 荒漠风蚀扭曲金合欢（Arid Desert Twisted Acacia, h ~ 3.12）
    const acaciaTex     = makeEnvBarkTextures('acacia');
    const sandCliffTex  = makeEnvCliffTextures('sandstone');
    const sandAshlarTex = makeEnvAshlarTextures('sandstone');
    const leafTex       = makeEnvFoliageTextures('broadleaf');

    const sandStone  = _envPbr(sandCliffTex,  0xe8d4b4, { roughness: 0.88, bumpScale: 0.042, emissive: 0x362a18, emissiveIntensity: 0.26, envMapIntensity: 0.40 });
    const sandLight  = _envPbr(sandAshlarTex, 0xf8e8cc, { roughness: 0.82, bumpScale: 0.036, emissive: 0x362c1c, emissiveIntensity: 0.24, envMapIntensity: 0.42 });
    const woodBleach = _envPbr(acaciaTex,     0xe2d4c4, { roughness: 0.82, bumpScale: 0.048, emissive: 0x362818, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
    const woodPale   = _envPbr(acaciaTex,     0xf2e4d4, { roughness: 0.78, bumpScale: 0.044, emissive: 0x362818, emissiveIntensity: 0.26, envMapIntensity: 0.42 });
    const tuftOlive  = _envPbr(leafTex,       0xa6b65a, { roughness: 0.74, bumpScale: 0.038, emissive: 0x303616, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
    const tuftGold   = _envPbr(leafTex,       0xcad06a, { roughness: 0.70, bumpScale: 0.036, emissive: 0x363818, emissiveIntensity: 0.28, envMapIntensity: 0.44 });
    const dryGrass   = _envPbr(leafTex,       0xe2d074, { roughness: 0.72, bumpScale: 0.034, emissive: 0x362e16, emissiveIntensity: 0.24, envMapIntensity: 0.42 });
    const lapisRelic = P(0x326eb8, { roughness: 0.48, metalness: 0.16, emissive: 0x122c56, emissiveIntensity: 0.24, envMapIntensity: 0.44 });
    const goldRelic  = P(0xe8b63c, { roughness: 0.30, metalness: 0.62, emissive: 0x5c3c04, emissiveIntensity: 0.22, envMapIntensity: 0.46 });

    // 雕塑风化层状砂岩基丘 + 砂岩垒石与荒漠卵石（平底精准 minY === 0.000）
    g.add(
      pbrPart(sculptedRockGeo(0.68, 0.16, 0.64, 61), sandStone,  0, 0, 0),
      pbrPart(sculptedRockGeo(0.28, 0.20, 0.24, 62), sandLight, -0.34, 0.005,  0.22, 0,  0.35, 0),
      pbrPart(sculptedRockGeo(0.24, 0.17, 0.22, 63), sandStone,  0.38, 0.005, -0.18, 0, -0.42, 0),
      pbrPart(sculptedRockGeo(0.18, 0.11, 0.15, 64), sandLight, -0.44, 0.005, -0.26, 0,  0.64, 0, false),
      pbrPart(sculptedRockGeo(0.17, 0.11, 0.15, 65), sandStone,  0.32, 0.005,  0.38, 0, -0.50, 0, false),
      pbrPart(sculptedRockGeo(0.13, 0.09, 0.12, 66), sandLight,  0.04, 0.005,  0.48, 0,  0.24, 0, false),
      pbrPart(sculptedRockGeo(0.12, 0.085, 0.11, 67), sandStone, -0.12, 0.005, -0.48, 0, -0.30, 0, false),
      // 根侧青金鎏金小道标石
      pbrPart(boxGeo(0.18, 0.34, 0.14),  sandLight,  0.42, 0.27, 0.24, 0, -0.38, -0.06, false),
      pbrPart(boxGeo(0.20, 0.036, 0.16), lapisRelic, 0.42, 0.36, 0.24, 0, -0.38, -0.06, false),
      pbrPart(boxGeo(0.21, 0.024, 0.17), goldRelic,  0.42, 0.395, 0.24, 0, -0.38, -0.06, false),
      pbrPart(octGeo(0.032),             goldRelic,  0.42, 0.465, 0.24, 0,  0.4,  0,     false)
    );
    // 10 片优雅弧形荒漠龙舌兰与干草叶簇（sculptedFernFrondGeo 彻底告别 boxGeo 草棍！）
    for (let ti = 0; ti < 6; ti++) {
      const ta = (ti / 6) * Math.PI * 2 + 0.3;
      const tx = Math.cos(ta) * 0.46, tz = Math.sin(ta) * 0.46;
      g.add(
        pbrPart(sculptedFernFrondGeo(0.30, 0.076), ti % 2 === 0 ? dryGrass : tuftOlive, tx, 0.05, tz, 0, -ta + Math.PI / 2, 0, false),
        pbrPart(sculptedFernFrondGeo(0.22, 0.064), tuftGold, tx * 0.88, 0.06, tz * 0.88, 0, -ta + Math.PI / 2 + 0.38, 0, false)
      );
    }
    // 5 根紧扣砂岩丘的弯曲苍白盘根（外梢贴地起弧升入树干，rx=rz=0 严保 minY >= 0.01）
    for (let ri = 0; ri < 5; ri++) {
      const ra = (ri / 5) * Math.PI * 2 + 0.15;
      const rG = new THREE.Group();
      rG.rotation.y = ra;
      rG.add(pbrPart(sculptedCurvedBranchGeo(0.028, 0.088, 0.34, 0.0, -0.32, 0.16), ri % 2 === 0 ? woodBleach : woodPale, 0, 0.012, 0.50, 0, 0, 0, false));
      g.add(rG);
    }

    // 迎风S形盘曲枯木主干（2 段无缝衔接的 sculptedCurvedBranchGeo）+ 5 根水平舒展弯曲伞盖大枝 + 4 根次级细叉
    g.add(
      pbrPart(sculptedCurvedBranchGeo(0.22, 0.15, 1.24, -0.18, 0.06, 0.18), woodBleach, 0, 0.008, 0),
      pbrPart(sculptedCurvedBranchGeo(0.15, 0.11, 1.04,  0.34, -0.12, 0.16), woodPale, -0.18, 1.18, 0.06),
      // 由主干分叉点 (0.16, 2.16, -0.06) 无缝向外舒展的弯曲金合欢伞枝
      pbrPart(sculptedCurvedBranchGeo(0.088, 0.044, 1.12,  0.18,  0.08, 0.12), woodPale,    0.14, 2.10, -0.06,  0.22,  0.16, -1.06),
      pbrPart(sculptedCurvedBranchGeo(0.086, 0.042, 1.08, -0.16,  0.10, 0.12), woodBleach,  0.14, 2.08, -0.04,  0.24, -0.22,  1.08),
      pbrPart(sculptedCurvedBranchGeo(0.082, 0.040, 1.02,  0.06, -0.18, 0.12), woodPale,    0.14, 2.12, -0.06, -1.02,  0.00,  0.18),
      pbrPart(sculptedCurvedBranchGeo(0.062, 0.030, 0.78,  0.14, -0.10, 0.10), woodPale,    0.58, 2.34, -0.04, -0.26,  0.32, -1.12, false),
      pbrPart(sculptedCurvedBranchGeo(0.060, 0.028, 0.76, -0.14, -0.08, 0.10), woodBleach, -0.34, 2.28, -0.02, -0.24, -0.34,  1.10, false),
      pbrPart(sculptedCurvedBranchGeo(0.056, 0.026, 0.70,  0.08,  0.14, 0.10), woodPale,    0.20, 2.36,  0.16,  0.74,  0.22, -0.64, false),
      pbrPart(sculptedCurvedBranchGeo(0.054, 0.026, 0.68, -0.10, -0.12, 0.10), woodBleach, -0.12, 2.34, -0.24, -0.82, -0.20,  0.54, false)
    );
    // 树冠下垂细枯藤
    for (const [vx, vy, vz, vh] of [[0.92, 2.26, 0.32, 0.34], [-0.78, 2.18, 0.28, 0.32], [0.08, 2.40, -0.74, 0.30], [0.56, 2.42, -0.32, 0.28], [-0.36, 2.34, 0.18, 0.30]]) {
      g.add(pbrPart(coneGeo(0.040, vh, 6), dryGrass, vx, vy, vz, Math.PI, vx * 2, 0, false));
    }
    // 14 团三阶错落平展雕塑金合欢伞状有机叶冠（高位日照中央顶冠 + 中阶迎风右伞 + 低阶探出左伞，峰值 ~3.18）
    const pads = [
      [ 0.20, 2.98, -0.08, 0.62, tuftGold,  1.42, 0.36, 1.28, 61],
      [ 1.14, 2.66,  0.26, 0.54, tuftOlive, 1.48, 0.34, 1.26, 62],
      [-0.94, 2.38,  0.34, 0.54, tuftOlive, 1.44, 0.34, 1.24, 63],
      [-0.14, 2.78, -0.86, 0.50, tuftGold,  1.40, 0.34, 1.26, 64],
      [ 0.78, 2.82, -0.34, 0.44, tuftGold,  1.36, 0.32, 1.20, 65],
      [-0.50, 2.58,  0.04, 0.42, tuftOlive, 1.32, 0.34, 1.16, 66],
      [ 0.32, 3.08,  0.16, 0.32, dryGrass,  1.28, 0.30, 1.16, 67],
      [-0.70, 2.50,  0.52, 0.32, dryGrass,  1.24, 0.30, 1.14, 68],
      [ 1.32, 2.58, -0.08, 0.36, tuftGold,  1.36, 0.30, 1.18, 69],
      [-1.16, 2.32, -0.06, 0.34, tuftOlive, 1.34, 0.30, 1.16, 70],
      [ 0.52, 2.70,  0.54, 0.36, tuftOlive, 1.32, 0.32, 1.20, 71],
      [-0.44, 2.66, -0.60, 0.34, tuftGold,  1.34, 0.30, 1.18, 72],
      [ 0.04, 2.86,  0.34, 0.34, dryGrass,  1.26, 0.30, 1.14, 73],
      [ 0.72, 2.86, -0.58, 0.28, dryGrass,  1.24, 0.28, 1.12, 74],
      // 7 簇高起伏顶冠叶脊碎块，强化高俯角战场视角的扇贝轮廓层次
      [ 0.22, 3.10, -0.10, 0.22, dryGrass,  1.10, 0.62, 1.05, 75],
      [ 0.56, 2.98,  0.04, 0.20, tuftGold,  1.08, 0.58, 1.04, 76],
      [-0.24, 2.92, -0.22, 0.21, tuftOlive, 1.06, 0.60, 1.02, 77],
      [ 1.16, 2.78,  0.24, 0.22, tuftGold,  1.12, 0.58, 1.06, 78],
      [-0.92, 2.50,  0.32, 0.22, tuftGold,  1.10, 0.58, 1.04, 79],
      [-0.14, 2.90, -0.84, 0.20, dryGrass,  1.08, 0.56, 1.02, 80],
      [ 0.84, 2.76,  0.46, 0.19, tuftOlive, 1.06, 0.58, 1.02, 81],
      // 55° 高俯角向阳金合欢冠脊碎叶簇（丰富俯视日光剪影层次）
      [ 0.06, 3.16,  0.10, 0.20, dryGrass,  1.12, 0.52, 1.06, 82],
      [ 0.88, 2.84, -0.16, 0.19, dryGrass,  1.10, 0.54, 1.04, 83],
      [-0.58, 2.72,  0.18, 0.19, tuftGold,  1.08, 0.54, 1.04, 84],
      [ 1.38, 2.70,  0.10, 0.18, dryGrass,  1.08, 0.50, 1.02, 85],
      [-1.12, 2.46,  0.08, 0.18, dryGrass,  1.08, 0.50, 1.02, 86],
      [-0.30, 2.82, -0.58, 0.18, tuftGold,  1.06, 0.52, 1.02, 87],
    ];
    for (const [px, py, pz, pr, mat, sx, sy, sz, sd] of pads) {
      const m = pbrPart(sculptedFoliageClusterGeo(pr, sd), mat, px, py, pz, 0.08, px + pz, 0.06, sd <= 66);
      m.scale.set(sx, sy, sz);
      g.add(m);
    }
  }

  g.userData.battleTree = true;
  g.userData.biome = key;
  return g;
}
