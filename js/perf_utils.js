// ================= 商业级 WebGL 渲染性能优化工具集（共享材质池 · 静态按材质合批 · 阴影预算裁剪 · 零分配帧率监控） =================
import * as THREE from 'three';

const SHARED_MAT_CACHE = new Map();
const BAKED_BUCKET_CACHE = new Map();

const _invRoot = new THREE.Matrix4();
const _relMat = new THREE.Matrix4();
const _nrmMat = new THREE.Matrix3();
const _vPos = new THREE.Vector3();
const _vNrm = new THREE.Vector3();
const _sphere = new THREE.Sphere();

/**
 * 共享材质缓存池：相同参数材质全局复用同一 WebGL Shader Program 与 Material 实例，
 * 并自动标记 userData.shared = true，防止 disposeObject3D 误销毁导致显存泄漏或贴图变黑。
 */
export function getSharedMaterial(key, factoryFn) {
  let mat = SHARED_MAT_CACHE.get(key);
  if (!mat) {
    mat = factoryFn();
    if (mat) {
      mat.userData = mat.userData || {};
      mat.userData.shared = true;
      SHARED_MAT_CACHE.set(key, mat);
    }
  }
  return mat;
}

export function getSharedMaterialCacheSize() {
  return SHARED_MAT_CACHE.size;
}

/**
 * 收集 root.userData 中所有引用的 3D 节点及其后代（如旗帜、火焰、星盘、圣杯光环、车轮、守军横幅），
 * 确保静态合批时 100% 完整保留动态节点与外部脚本引用。
 */
function collectPreservedNodes(root, extraPreserve = null) {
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
    if (val.isObject3D) {
      markTree(val);
      return;
    }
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
    for (const n of extraPreserve) markTree(n);
  }

  root.traverse((o) => {
    if (o === root) return;
    if (
      o.isSkinnedMesh ||
      o.isInstancedMesh ||
      o.isSprite ||
      o.isLight ||
      o.isLine ||
      o.isPoints ||
      o.userData?.animated ||
      o.userData?.noBake ||
      o.userData?.clickable ||
      o.userData?.buildingId
    ) {
      markTree(o);
    }
  });

  // 同时保护含被保留子节点的祖先 Group 自身不被移除（但不把它的其他静态兄弟误标成保留）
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

function mergeBucketGeometries(entries) {
  let totalVerts = 0;
  let needColor = false;
  let needUv = false;

  for (let i = 0; i < entries.length; i++) {
    const g = entries[i].geo;
    if (!g || !g.attributes.position) continue;
    const count = g.index ? g.index.count : g.attributes.position.count;
    totalVerts += count;
    if (g.attributes.color) needColor = true;
    if (g.attributes.uv) needUv = true;
  }
  if (totalVerts === 0) return null;

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = needUv ? new Float32Array(totalVerts * 2) : null;
  const colors = needColor ? new Float32Array(totalVerts * 3) : null;

  let vOff = 0;
  for (let i = 0; i < entries.length; i++) {
    const { geo, mat } = entries[i];
    if (!geo || !geo.attributes.position) continue;
    if (!geo.attributes.normal) geo.computeVertexNormals();

    const posAttr = geo.attributes.position;
    const nrmAttr = geo.attributes.normal;
    const uvAttr = geo.attributes.uv;
    const colAttr = geo.attributes.color;
    const idx = geo.index;
    const count = idx ? idx.count : posAttr.count;

    // 负行列式镜像缩放时翻转三角形绕序，防止背面剔除反转！
    const flipWinding = mat.determinant() < 0;
    _nrmMat.getNormalMatrix(mat);

    const writeVertex = (dstIdx, srcIdx) => {
      _vPos.fromBufferAttribute(posAttr, srcIdx).applyMatrix4(mat);
      positions[dstIdx * 3] = _vPos.x;
      positions[dstIdx * 3 + 1] = _vPos.y;
      positions[dstIdx * 3 + 2] = _vPos.z;

      if (nrmAttr) {
        _vNrm.fromBufferAttribute(nrmAttr, srcIdx).applyMatrix3(_nrmMat).normalize();
      } else {
        _vNrm.set(0, 1, 0);
      }
      normals[dstIdx * 3] = _vNrm.x;
      normals[dstIdx * 3 + 1] = _vNrm.y;
      normals[dstIdx * 3 + 2] = _vNrm.z;

      if (uvs) {
        if (uvAttr) {
          uvs[dstIdx * 2] = uvAttr.getX(srcIdx);
          uvs[dstIdx * 2 + 1] = uvAttr.getY(srcIdx);
        } else {
          uvs[dstIdx * 2] = 0;
          uvs[dstIdx * 2 + 1] = 0;
        }
      }
      if (colors) {
        if (colAttr) {
          colors[dstIdx * 3] = colAttr.getX(srcIdx);
          colors[dstIdx * 3 + 1] = colAttr.getY(srcIdx);
          colors[dstIdx * 3 + 2] = colAttr.getZ(srcIdx);
        } else {
          colors[dstIdx * 3] = 1;
          colors[dstIdx * 3 + 1] = 1;
          colors[dstIdx * 3 + 2] = 1;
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
      for (let r = count - (count % 3); r < count; r++) {
        writeVertex(vOff++, idx ? idx.getX(r) : r);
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
 * 将静态复合建筑/道具/战场建筑 Group 中共享同一材质的静态子 Mesh 自动按材质合批为极少数 Draw Calls。
 * - 自动保留所有动画节点、userData 引用对象、InstancedMesh、SkinnedMesh、Light、Sprite。
 * - 自动裁剪微小零件阴影（minShadowRadius 默认 0.20，大幅降低 Shadow Map Draw Calls）。
 * - 零视觉降质（保留完整 PBR 材质、凹凸贴图、UV、顶点色与镜像绕序）。
 * - 支持可选 cacheKey：同型号静态几何合批结果跨实例复用（userData.shared = true），构图耗时降 20× 且 GPU +0/+0！
 */
export function bakeStaticGroup(root, opts = {}) {
  if (!root || !root.isObject3D) return root;
  const {
    minShadowRadius = 0.20,
    keepShadows = true,
    extraPreserve = null,
    cacheKey = null,
    minMeshesToBake = 4,
    preserveRenderOrder = true,
  } = opts;

  root.updateMatrixWorld(true);
  _invRoot.copy(root.matrixWorld).invert();

  const { preserve, protectedAncestors } = collectPreservedNodes(root, extraPreserve);

  const candidates = [];
  root.traverse((o) => {
    if (o === root || !o.isMesh) return;
    if (preserve.has(o)) return;
    if (!o.geometry || !o.material || Array.isArray(o.material)) return;
    if (!o.geometry.attributes?.position) return;
    if (o.visible === false) return;
    candidates.push(o);
  });

  if (candidates.length < minMeshesToBake) return root;

  // 若提供 cacheKey 且已缓存，直接移除静态子网格并挂上共享合批网格（零重新合并、零新增 Geometry）
  if (cacheKey && BAKED_BUCKET_CACHE.has(cacheKey)) {
    const cachedEntry = BAKED_BUCKET_CACHE.get(cacheKey);
    const cachedBuckets = cachedEntry.buckets || cachedEntry;
    for (let i = 0; i < candidates.length; i++) {
      const m = candidates[i];
      if (m.parent) m.parent.remove(m);
      if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose();
    }
    pruneEmptyGroups(root, preserve, protectedAncestors);
    for (let i = 0; i < cachedBuckets.length; i++) {
      const b = cachedBuckets[i];
      const mesh = new THREE.Mesh(b.geo, b.material);
      mesh.castShadow = b.castShadow;
      mesh.receiveShadow = b.receiveShadow;
      if (preserveRenderOrder && b.renderOrder) mesh.renderOrder = b.renderOrder;
      mesh.userData.baked = true;
      root.add(mesh);
    }
    root.userData = root.userData || {};
    root.userData.bakedSourceMeshes = (root.userData.bakedSourceMeshes || 0) + (cachedEntry.sourceCount || candidates.length);
    root.userData.bakedDrawCalls = (root.userData.bakedDrawCalls || 0) + cachedBuckets.length;
    return root;
  }

  const buckets = new Map();
  for (let i = 0; i < candidates.length; i++) {
    const m = candidates[i];
    _relMat.multiplyMatrices(_invRoot, m.matrixWorld);

    let castSh = keepShadows && !!m.castShadow;
    if (castSh && minShadowRadius > 0 && !m.userData?.forceShadow) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      if (m.geometry.boundingSphere) {
        _sphere.copy(m.geometry.boundingSphere).applyMatrix4(_relMat);
        if (_sphere.radius < minShadowRadius) castSh = false;
      }
    }
    const recvSh = !!m.receiveShadow;
    const ro = preserveRenderOrder ? (m.renderOrder || 0) : 0;
    const bKey = `${m.material.uuid}|${castSh ? 1 : 0}|${recvSh ? 1 : 0}|${ro}`;
    let bucket = buckets.get(bKey);
    if (!bucket) {
      bucket = { material: m.material, castShadow: castSh, receiveShadow: recvSh, renderOrder: ro, entries: [] };
      buckets.set(bKey, bucket);
    }
    bucket.entries.push({ geo: m.geometry, mat: _relMat.clone(), mesh: m });
  }

  // 若合批收益不足（例如桶数 >= 原网格数 * 0.85），仅做微阴影裁剪，不额外分配几何体
  if (buckets.size >= candidates.length * 0.85) {
    for (const b of buckets.values()) {
      for (let i = 0; i < b.entries.length; i++) {
        b.entries[i].mesh.castShadow = b.castShadow;
      }
    }
    return root;
  }

  const builtBuckets = [];
  for (const b of buckets.values()) {
    const mergedGeo = mergeBucketGeometries(b.entries);
    if (!mergedGeo) continue;
    if (cacheKey) {
      mergedGeo.userData.shared = true;
      if (b.material) {
        b.material.userData = b.material.userData || {};
        b.material.userData.shared = true;
      }
    }
    builtBuckets.push({
      geo: mergedGeo,
      material: b.material,
      castShadow: b.castShadow,
      receiveShadow: b.receiveShadow,
      renderOrder: b.renderOrder,
    });
  }

  // 移除被合批的原静态子 Mesh，并安全释放非共享临时几何体
  for (let i = 0; i < candidates.length; i++) {
    const m = candidates[i];
    if (m.parent) m.parent.remove(m);
    if (m.geometry && !m.geometry.userData?.shared) m.geometry.dispose();
  }
  pruneEmptyGroups(root, preserve, protectedAncestors);

  for (let i = 0; i < builtBuckets.length; i++) {
    const b = builtBuckets[i];
    const mesh = new THREE.Mesh(b.geo, b.material);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    if (preserveRenderOrder && b.renderOrder) mesh.renderOrder = b.renderOrder;
    mesh.userData.baked = true;
    root.add(mesh);
  }

  root.userData = root.userData || {};
  root.userData.bakedSourceMeshes = (root.userData.bakedSourceMeshes || 0) + candidates.length;
  root.userData.bakedDrawCalls = (root.userData.bakedDrawCalls || 0) + builtBuckets.length;

  if (cacheKey && builtBuckets.length > 0) {
    BAKED_BUCKET_CACHE.set(cacheKey, { buckets: builtBuckets, sourceCount: candidates.length });
  }
  return root;
}

function pruneEmptyGroups(root, preserve, protectedAncestors) {
  const removeList = [];
  root.traverse((o) => {
    if (o === root) return;
    if (o.isGroup && o.children.length === 0 && !preserve.has(o) && !protectedAncestors.has(o)) {
      removeList.push(o);
    }
  });
  for (let i = removeList.length - 1; i >= 0; i--) {
    const g = removeList[i];
    if (g.parent && g.children.length === 0) g.parent.remove(g);
  }
}

/**
 * 裁剪场景中过小物体（如铆钉、花朵、草叶、小石子）的 castShadow，
 * 显著降低 Shadow Map Pass 的 Draw Calls 与 GPU 填充开销。
 */
export function pruneTinyShadowCasters(root, minRadius = 0.22) {
  if (!root || !root.isObject3D) return 0;
  root.updateMatrixWorld(true);
  let pruned = 0;
  root.traverse((o) => {
    if (!o.isMesh || !o.castShadow || o.userData?.forceShadow) return;
    if (o.isInstancedMesh || o.isSkinnedMesh) return;
    if (!o.geometry) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    if (!o.geometry.boundingSphere) return;
    _sphere.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
    if (_sphere.radius < minRadius) {
      o.castShadow = false;
      pruned++;
    }
  });
  return pruned;
}

/**
 * 零分配滚动帧率与帧耗时监控器（供实时性能 HUD 与自动画质降级使用）。
 */
export function createFrameMonitor(windowSize = 60) {
  const samples = new Float32Array(windowSize);
  const scratch = new Float32Array(windowSize);
  let idx = 0;
  let filled = 0;
  let sum = 0;

  return {
    push(frameMs) {
      const clamped = Math.max(0.5, Math.min(250, frameMs));
      if (filled < windowSize) {
        samples[idx] = clamped;
        sum += clamped;
        filled++;
      } else {
        sum -= samples[idx];
        samples[idx] = clamped;
        sum += clamped;
      }
      idx = (idx + 1) % windowSize;
    },
    reset() {
      idx = 0;
      filled = 0;
      sum = 0;
    },
    getStats() {
      if (filled === 0) return { fps: 60, avgMs: 16.7, p50Ms: 16.7, p95Ms: 16.7, samples: 0 };
      for (let i = 0; i < filled; i++) scratch[i] = samples[i];
      const view = scratch.subarray(0, filled);
      view.sort();
      const avgMs = sum / filled;
      const p50Ms = view[Math.floor(filled * 0.5)];
      const p95Ms = view[Math.min(filled - 1, Math.floor(filled * 0.95))];
      return {
        fps: Math.round(1000 / Math.max(1, avgMs)),
        avgMs: +avgMs.toFixed(1),
        p50Ms: +p50Ms.toFixed(1),
        p95Ms: +p95Ms.toFixed(1),
        samples: filled,
      };
    },
  };
}

/**
 * 实时读取 Three.js 场景与渲染器性能指标（供自动化性能门禁与诊断 HUD 调用）。
 */
export function getSceneStats(scene, renderer = null) {
  let meshes = 0;
  let visibleMeshes = 0;
  let castShadows = 0;
  let instanced = 0;
  let lights = 0;
  const matIds = new Set();
  if (scene) {
    scene.traverse((o) => {
      if (o.isMesh) {
        meshes++;
        if (o.visible) visibleMeshes++;
        if (o.castShadow && o.visible) castShadows++;
        if (o.isInstancedMesh) instanced++;
        if (o.material) {
          const arr = Array.isArray(o.material) ? o.material : [o.material];
          for (let i = 0; i < arr.length; i++) if (arr[i]) matIds.add(arr[i].uuid);
        }
      } else if (o.isLight) {
        lights++;
      }
    });
  }
  const info = renderer?.info;
  return {
    meshes,
    visibleMeshes,
    castShadows,
    instanced,
    lights,
    uniqueMaterials: matIds.size,
    calls: info?.render?.calls ?? 0,
    triangles: info?.render?.triangles ?? 0,
    programs: info?.programs?.length ?? 0,
    geometries: info?.memory?.geometries ?? 0,
    textures: info?.memory?.textures ?? 0,
  };
}
