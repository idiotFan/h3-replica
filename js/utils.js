// ================= 工具库 =================
import * as THREE from 'three';
import { bindAudioContext, setExMuted, effectiveBgmGain, effectiveSfxGain } from './audio_ex.js';

export const rand = (a, b) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const choice = arr => arr[Math.floor(Math.random() * arr.length)];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------- 值噪声（地形生成用） ----------
export function makeNoise(seed = 1) {
  const hash = (x, y) => {
    let h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const smooth = t => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    const u = smooth(xf), v = smooth(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; // [0,1]
  };
}
export function fbm(noise, x, y, oct = 4) {
  let v = 0, amp = 0.5, f = 1;
  for (let i = 0; i < oct; i++) { v += amp * noise(x * f, y * f); amp *= 0.5; f *= 2; }
  return v; // ~[0,1]
}

// ---------- 缓动 ----------
export const easeLinear = k => k;
export const easeInOut = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
export const easeOut = k => 1 - Math.pow(1 - k, 3);

// ---------- 补间动画管理器（零 splice/filter 分配 · 原地压缩 · 可重入安全） ----------
const tweenList = [];
const _tweenStats = { created: 0, completed: 0, cancelled: 0, peakActive: 0 };
let _tweensUpdating = false;

function _releaseTween(tw) {
  tw.onUpdate = null;
  tw.onDone = null;
  tw.ease = null;
}

export const Tweens = {
  add({ dur = 0.5, ease = easeInOut, onUpdate = null, onDone = null } = {}) {
    const safeDur = (typeof dur === 'number' && Number.isFinite(dur) && dur > 0) ? dur : 0;
    const t = { t: 0, dur: safeDur, ease, onUpdate, onDone, dead: false };
    tweenList.push(t);
    _tweenStats.created++;
    if (tweenList.length > _tweenStats.peakActive) _tweenStats.peakActive = tweenList.length;
    return t;
  },
  delay(sec, fn) {
    return this.add({ dur: sec, ease: easeLinear, onUpdate: null, onDone: fn });
  },
  cancel(tw) {
    if (!tw || tw.dead) return false;
    tw.dead = true;
    _releaseTween(tw);
    _tweenStats.cancelled++;
    return true;
  },
  clear() {
    for (let i = 0; i < tweenList.length; i++) {
      const tw = tweenList[i];
      if (tw && !tw.dead) {
        tw.dead = true;
        _releaseTween(tw);
        _tweenStats.cancelled++;
      }
      if (!_tweensUpdating) tweenList[i] = null;
    }
    if (!_tweensUpdating) tweenList.length = 0;
  },
  get count() {
    let n = 0;
    for (let i = 0; i < tweenList.length; i++) {
      if (tweenList[i] && !tweenList[i].dead) n++;
    }
    return n;
  },
  getStats() {
    return {
      active: this.count,
      arrayLen: tweenList.length,
      created: _tweenStats.created,
      completed: _tweenStats.completed,
      cancelled: _tweenStats.cancelled,
      peakActive: _tweenStats.peakActive,
    };
  },
  update(dt) {
    if (!Number.isFinite(dt) || dt <= 0) return;
    const len = tweenList.length;
    if (len === 0) return;
    _tweensUpdating = true;
    let write = 0;
    try {
      for (let i = 0; i < len; i++) {
        const tw = tweenList[i];
        if (!tw || tw.dead) {
          if (tw) _releaseTween(tw);
          continue;
        }
        tw.t += dt;
        const k = tw.dur > 0 ? (tw.t >= tw.dur ? 1 : tw.t / tw.dur) : 1;
        if (tw.onUpdate) {
          try { tw.onUpdate(tw.ease ? tw.ease(k) : k); } catch (e) { console.error('[Tweens] onUpdate err', e); }
        }
        if (tw.dead) {
          _releaseTween(tw);
          continue;
        }
        if (k >= 1) {
          tw.dead = true;
          _tweenStats.completed++;
          const doneFn = tw.onDone;
          _releaseTween(tw);
          if (doneFn) {
            try { doneFn(); } catch (e) { console.error('[Tweens] onDone err', e); }
          }
          continue;
        }
        if (write !== i) tweenList[write] = tw;
        write++;
      }
      // 保留 onUpdate/onDone 期间重入新增的补间（不在本帧提前推进，顺延至下一帧）
      const afterLen = tweenList.length;
      for (let i = len; i < afterLen; i++) {
        const tw = tweenList[i];
        if (!tw || tw.dead) {
          if (tw) _releaseTween(tw);
          continue;
        }
        if (write !== i) tweenList[write] = tw;
        write++;
      }
      for (let i = write; i < afterLen; i++) tweenList[i] = null;
      tweenList.length = write;
    } finally {
      _tweensUpdating = false;
    }
  },
};

// ---------- 六边形网格（odd-q 偏移，平顶六边形） ----------
export const HEX_S = 1;
const SQRT3 = Math.sqrt(3);
export function hexToWorld(col, row) {
  return { x: col * 1.5 * HEX_S, z: (row + 0.5 * (col & 1)) * SQRT3 * HEX_S };
}
export function hexNeighbors(col, row) {
  const odd = col & 1;
  const d = odd
    ? [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [0, -1]]
    : [[1, -1], [1, 0], [0, 1], [-1, 0], [-1, -1], [0, -1]];
  return d.map(([dc, dr]) => [col + dc, row + dr]);
}
export function hexDistance(c1, r1, c2, r2) {
  const toCube = (col, row) => { const x = col, z = row - ((col - (col & 1)) / 2); return [x, -x - z, z]; };
  const [x1, y1, z1] = toCube(c1, r1), [x2, y2, z2] = toCube(c2, r2);
  return (Math.abs(x1 - x2) + Math.abs(y1 - y2) + Math.abs(z1 - z2)) / 2;
}

// ---------- 文字精灵（精致描金奇幻名牌） ----------
export function makeTextSprite(text, { size = 40, color = '#fff4d6', bg = 'rgba(18,14,10,0.86)', border = 'rgba(218,179,90,0.82)', pad = 16, scale = 1 } = {}) {
  const lines = text.split('\n');
  const cv = document.createElement('canvas');
  let ctx = cv.getContext('2d');
  const font = `700 ${size}px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`;
  ctx.font = font;
  const w = Math.max(...lines.map(l => ctx.measureText(l).width));
  cv.width = Math.ceil(w + pad * 2.4);
  cv.height = Math.ceil(size * 1.32 * lines.length + pad * 1.6);
  ctx = cv.getContext('2d');
  // 渐变底板 + 细金边
  const r = 14;
  const bw = 3;
  const grad = ctx.createLinearGradient(0, 0, 0, cv.height);
  grad.addColorStop(0, 'rgba(36,28,16,0.92)');
  grad.addColorStop(1, bg);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(r, bw); ctx.arcTo(cv.width - bw, bw, cv.width - bw, cv.height - bw, r);
  ctx.arcTo(cv.width - bw, cv.height - bw, bw, cv.height - bw, r);
  ctx.arcTo(bw, cv.height - bw, bw, bw, r); ctx.arcTo(bw, bw, cv.width - bw, bw, r);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.88)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  ctx.fillStyle = color;
  lines.forEach((l, i) => ctx.fillText(l, cv.width / 2, pad * 0.8 + size * 0.66 + i * size * 1.32));
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  sp.scale.set(cv.width / 114 * scale, cv.height / 114 * scale, 1);
  return sp;
}

// ---------- 资源释放（跳过共享缓存几何体 / 贴图） ----------
/** 所有可能持有贴图的材质槽位。
 *  这里是唯一真源：js/assets/loader.js 的 markTexturesShared 用同一份清单给
 *  克隆材质的贴图打 userData.shared，本文件的 disposeObject3D 用同一份清单
 *  决定该不该 dispose。两处必须一致——只覆盖 .map 的老写法有两个后果：
 *    1) 程序化材质（models.js / textures.js）的 normalMap / roughnessMap 等
 *       永远不会被释放，反复进出战斗会持续泄漏显存；
 *    2) 万一将来有槽位没被 loader 标记 shared，也不会被误删（有 shared 判断兜底）。
 */
export const TEXTURE_SLOTS = [
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap',
  'alphaMap', 'bumpMap', 'displacementMap', 'lightMap', 'specularMap', 'envMap',
  'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap',
  'sheenRoughnessMap', 'transmissionMap', 'thicknessMap', 'iridescenceMap',
  'specularColorMap', 'specularIntensityMap', 'anisotropyMap',
];

export function disposeObject3D(obj) {
  if (!obj) return;
  const seenRigs = new Set();
  obj.traverse(o => {
    if (o.userData?.rig && !seenRigs.has(o.userData.rig)) {
      seenRigs.add(o.userData.rig);
      try { o.userData.rig.dispose?.(); } catch (e) {}
    }
    if (o.isSkinnedMesh && o.skeleton && typeof o.skeleton.dispose === 'function') {
      o.skeleton.dispose();
    }
    if (o.shadow && o.shadow.map) { o.shadow.map.dispose(); o.shadow.map = null; }
    if (o.geometry && !(o.geometry.userData && o.geometry.userData.shared)) o.geometry.dispose();
    if (o.material) {
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (!m) continue;
        if (m.userData && m.userData.shared) continue;
        for (const slot of TEXTURE_SLOTS) {
          const t = m[slot];
          // 共享贴图（与 loader 缓存原件共用）必须跳过，否则一个实例销毁会让
          // 其余实例贴图变黑并触发反复重传。
          if (t && t.dispose && !(t.userData && t.userData.shared)) t.dispose();
        }
        m.dispose();
      }
    }
  });
}

// ---------- 3D → 屏幕坐标 ----------
const _pv = new THREE.Vector3();
/** 取「倾斜动画节点」——颠簸/摇晃的 rotation.x / rotation.z 必须写到这里。
 *
 *  ⚠ 绝对不要把倾斜直接写到被 lookAt() 控制的那个对象上。
 *  three.js 对含 -Z 分量（朝北）的朝向，欧拉 XYZ 分解结果是
 *  (±180°, 180°−θ, ±180°) 而非 (0, θ, 0)——数学等价但表示是退化的。
 *  单独给 .x / .z 赋值会静默丢掉那对 ±180°，只剩 180°−θ，
 *  等于把朝向绕世界 X 轴镜像了。实测朝向误差：
 *      东/西/南/东南/西南  0°      正常
 *      正北               180°    倒着走
 *      东北/西北           90°     横着走
 *  写到子节点则是「相对朝向的俯仰/翻滚」，与 lookAt 完全解耦，语义也更对。
 *
 *  glb 资产由 factory.js finalize() 保证有 animNode；原语模型没有该节点，
 *  但它们走的是 anim.legs 摆腿分支，不会用到倾斜，回退到自身是安全的。
 */
export function tiltNode(obj) {
  return (obj && obj.userData && obj.userData.animNode) || obj;
}

export function projectToScreen(v3, camera, out = {}) {
  _pv.copy(v3).project(camera);
  out.x = (_pv.x * 0.5 + 0.5) * window.innerWidth;
  out.y = (-_pv.y * 0.5 + 0.5) * window.innerHeight;
  out.behind = _pv.z > 1;
  return out;
}

// ---------- 简易合成音效（零节点泄漏 · 共享噪波缓冲 · 频率限流 · 标签页真挂起） ----------
let AC = null;
let MUTED = false;
let utilsAudioSuspended = false;
let _utilsNoiseBuf = null;
let _utilsNoiseBufAc = null;
let _utilsNoiseAllocs = 0;
let _utilsNoiseReuses = 0;
let _utilsActiveVoices = 0;
let _utilsPeakVoices = 0;
let _utilsVoicesCreated = 0;
let _utilsVoicesCleaned = 0;
let _utilsOnendedCleanups = 0;
let _utilsTimeoutCleanups = 0;
let _utilsCooldownDrops = 0;
let _utilsVoiceCapDrops = 0;
let _utilsSuspendCalls = 0;
let _utilsResumeCalls = 0;
let _utilsSuspendGen = 0;
let _utilsSuspendTimer = null;
const MAX_UTILS_VOICES = 24;
const _utilsSfxLastAt = Object.create(null);

function _getUtilsNoiseBuffer(ac) {
  if (_utilsNoiseBuf && _utilsNoiseBufAc === ac) {
    _utilsNoiseReuses++;
    return _utilsNoiseBuf;
  }
  const len = Math.max(1, Math.floor(ac.sampleRate * 1.0));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  _utilsNoiseBuf = buf;
  _utilsNoiseBufAc = ac;
  _utilsNoiseAllocs++;
  return buf;
}

function _canSpawnUtilsVoice() {
  if (_utilsActiveVoices >= MAX_UTILS_VOICES) {
    _utilsVoiceCapDrops++;
    return false;
  }
  return true;
}

function _registerUtilsVoice(srcNode, extraNodes = [], maxMs = 1800) {
  _utilsActiveVoices++;
  if (_utilsActiveVoices > _utilsPeakVoices) _utilsPeakVoices = _utilsActiveVoices;
  _utilsVoicesCreated++;
  let done = false;
  const safeMs = Number.isFinite(maxMs) ? Math.max(120, Math.min(6000, Math.round(maxMs))) : 1800;
  let tid = null;
  const cleanup = (fromEnded = false) => {
    if (done) return;
    done = true;
    if (tid !== null) { clearTimeout(tid); tid = null; }
    _utilsActiveVoices = Math.max(0, _utilsActiveVoices - 1);
    _utilsVoicesCleaned++;
    if (fromEnded === true) _utilsOnendedCleanups++;
    else _utilsTimeoutCleanups++;
    if (srcNode && 'onended' in srcNode) srcNode.onended = null;
    try { srcNode?.disconnect?.(); } catch (e) {}
    for (let i = 0; i < extraNodes.length; i++) {
      const n = extraNodes[i];
      if (n) { try { n.disconnect(); } catch (e) {} }
    }
  };
  if (srcNode && 'onended' in srcNode) {
    srcNode.onended = () => cleanup(true);
  }
  tid = setTimeout(() => cleanup(false), safeMs);
  return () => cleanup(false);
}

export function setMuted(m) { MUTED = m; setExMuted(m); }
export function isMuted() { return MUTED; }
export function initAudio() {
  if (utilsAudioSuspended) return;
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); bindAudioContext(AC); } catch (e) { /* 无音频环境 */ } }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
}

export function suspendUtilsAudio() {
  utilsAudioSuspended = true;
  _utilsSuspendCalls++;
  const gen = ++_utilsSuspendGen;
  if (_utilsSuspendTimer !== null) { clearTimeout(_utilsSuspendTimer); _utilsSuspendTimer = null; }
  stopBgm(0.018);
  if (!AC || AC.state === 'closed') return Promise.resolve(AC?.state || 'none');
  if (AC.state === 'suspended') return Promise.resolve('suspended');
  const ac = AC;
  return new Promise((resolve) => {
    _utilsSuspendTimer = setTimeout(() => {
      _utilsSuspendTimer = null;
      if (gen !== _utilsSuspendGen || !utilsAudioSuspended || AC !== ac || ac.state !== 'running') {
        resolve(AC?.state || 'none');
        return;
      }
      try {
        Promise.resolve(ac.suspend()).then(() => resolve(ac.state)).catch(() => resolve(ac.state));
      } catch (e) {
        resolve(ac.state);
      }
    }, 22);
  });
}

export function resumeUtilsAudio() {
  ++_utilsSuspendGen;
  if (_utilsSuspendTimer !== null) { clearTimeout(_utilsSuspendTimer); _utilsSuspendTimer = null; }
  utilsAudioSuspended = false;
  _utilsResumeCalls++;
  if (!AC || AC.state === 'closed') return Promise.resolve(AC?.state || 'none');
  if (AC.state === 'suspended') {
    try {
      return Promise.resolve(AC.resume()).then(() => AC.state).catch(() => AC.state);
    } catch (e) {
      return Promise.resolve(AC.state);
    }
  }
  return Promise.resolve(AC.state);
}

export function getUtilsPerfStats() {
  return {
    tweens: Tweens.getStats(),
    audio: {
      acState: AC?.state || 'none',
      tabSuspended: utilsAudioSuspended,
      activeVoices: _utilsActiveVoices,
      peakActiveVoices: _utilsPeakVoices,
      totalVoicesCreated: _utilsVoicesCreated,
      totalVoicesCleaned: _utilsVoicesCleaned,
      onendedCleanups: _utilsOnendedCleanups,
      timeoutCleanups: _utilsTimeoutCleanups,
      cooldownDrops: _utilsCooldownDrops,
      voiceCapDrops: _utilsVoiceCapDrops,
      noiseBufAllocations: _utilsNoiseAllocs,
      noiseBufReuses: _utilsNoiseReuses,
      suspendCalls: _utilsSuspendCalls,
      resumeCalls: _utilsResumeCalls,
      bgmPlaying: !!bgmPlaying,
    },
  };
}

export function refreshBgmVolume() {
  if (AC && bgmGainNode && AC.state !== 'closed') {
    bgmGainNode.gain.setTargetAtTime(effectiveBgmGain(BGM_VOL), AC.currentTime, 0.08);
  }
}
function tone(f0, f1, dur, type = 'square', vol = 0.15, delay = 0) {
  if (!AC || utilsAudioSuspended || AC.state !== 'running' || !_canSpawnUtilsVoice()) return;
  const scaledVol = effectiveSfxGain(vol);
  if (!(scaledVol > 0.001)) return;
  const safeDur = Math.max(0.02, Number.isFinite(dur) ? dur : 0.1);
  const safeDelay = Math.max(0, Number.isFinite(delay) ? delay : 0);
  const t = AC.currentTime + safeDelay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(20, f0), t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + safeDur);
  g.gain.setValueAtTime(Math.max(0.001, scaledVol), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + safeDur);
  o.connect(g); g.connect(AC.destination);
  const cleanup = _registerUtilsVoice(o, [g], Math.round((safeDelay + safeDur + 0.35) * 1000));
  try {
    o.start(t); o.stop(t + safeDur + 0.04);
  } catch (e) {
    cleanup();
  }
}
function noiseBurst(dur, vol = 0.15, delay = 0, { type = 'lowpass', freq = 0, freq2 = 0, q = 1 } = {}) {
  if (!AC || utilsAudioSuspended || AC.state !== 'running' || !_canSpawnUtilsVoice()) return;
  const scaledVol = effectiveSfxGain(vol);
  if (!(scaledVol > 0.001)) return;
  const safeDur = Math.max(0.02, Math.min(0.95, Number.isFinite(dur) ? dur : 0.1));
  const safeDelay = Math.max(0, Number.isFinite(delay) ? delay : 0);
  const t = AC.currentTime + safeDelay;
  const src = AC.createBufferSource();
  src.buffer = _getUtilsNoiseBuffer(AC);
  const g = AC.createGain();
  g.gain.setValueAtTime(Math.max(0.001, scaledVol), t);
  g.gain.exponentialRampToValueAtTime(0.001, t + safeDur);
  let last = src;
  let filt = null;
  if (freq > 0) {
    filt = AC.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(Math.max(20, freq), t);
    if (freq2 > 0) filt.frequency.exponentialRampToValueAtTime(Math.max(20, freq2), t + safeDur);
    src.connect(filt); last = filt;
  }
  last.connect(g); g.connect(AC.destination);
  const cleanup = _registerUtilsVoice(src, filt ? [filt, g] : [g], Math.round((safeDelay + safeDur + 0.35) * 1000));
  try {
    const maxOff = Math.max(0, src.buffer.duration - safeDur - 0.04);
    src.start(t, maxOff > 0 ? Math.random() * maxOff : 0, safeDur + 0.03);
    src.stop(t + safeDur + 0.04);
  } catch (e) {
    cleanup();
  }
}
// ---------- 音效文件（AudioGen 生成）----------
// 优先播放真实音效文件；文件缺失/解码失败时自动回退到下面的程序化合成音，
// 保证任何情况下都有反馈（离线、art/audio/sfx 被裁掉、旧缓存等场景）。
const SFX_DIR = 'art/audio/sfx/';
const sfxBuffers = new Map();      // kind -> AudioBuffer | null(已确认不可用)
const sfxLoading = new Map();      // kind -> Promise
const SFX_VOL = 0.5;

function loadSfx(kind) {
  if (sfxBuffers.has(kind)) return Promise.resolve(sfxBuffers.get(kind));
  if (sfxLoading.has(kind)) return sfxLoading.get(kind);
  const p = fetch(SFX_DIR + kind + '.mp3')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    .then(ab => new Promise((res, rej) => {
      const ret = AC.decodeAudioData(ab, res, rej);
      if (ret && typeof ret.then === 'function') ret.then(res, rej);
    }))
    .then(buf => { sfxBuffers.set(kind, buf); sfxLoading.delete(kind); return buf; })
    .catch(() => { sfxBuffers.set(kind, null); sfxLoading.delete(kind); return null; });  // 标记不可用，不再重试
  sfxLoading.set(kind, p);
  return p;
}

/** 预加载全部音效（进入游戏时调用，避免首次触发才现拉导致延迟） */
export function preloadSfx() {
  if (!AC) return Promise.resolve();
  return Promise.all(SFX_FILES.map(loadSfx));
}

function playSfxBuffer(buf) {
  if (!AC || utilsAudioSuspended || AC.state !== 'running' || !_canSpawnUtilsVoice()) return;
  const src = AC.createBufferSource();
  src.buffer = buf;
  const g = AC.createGain();
  g.gain.value = effectiveSfxGain(SFX_VOL);
  src.connect(g); g.connect(AC.destination);
  const durMs = Math.round(((buf?.duration || 1.2) + 0.4) * 1000);
  const cleanup = _registerUtilsVoice(src, [g], durMs);
  try {
    src.start();
  } catch (e) {
    cleanup();
  }
}

/** 有音效文件的种类。不在此列的（如无）直接走合成音。 */
const SFX_FILES = ['hit', 'attack', 'hurt', 'block', 'death', 'arrow', 'shoot',
                   'magic', 'spell', 'fireball', 'move', 'pickup', 'select',
                   'click', 'turn', 'level', 'win', 'lose'];

export function sfx(kind) {
  if (!AC || MUTED || utilsAudioSuspended || !kind) return;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  if (nowMs - (_utilsSfxLastAt[kind] || 0) < 45) {
    _utilsCooldownDrops++;
    return;
  }
  _utilsSfxLastAt[kind] = nowMs;
  // 已加载好的文件：直接播
  const buf = sfxBuffers.get(kind);
  if (buf) { playSfxBuffer(buf); return; }
  // 尚未加载且该 kind 有文件：异步拉取，本次先用合成音顶上（不留空白）
  if (buf === undefined && SFX_FILES.includes(kind)) {
    loadSfx(kind);
  }
  sfxSynth(kind);
}

/** 程序化合成音效（音效文件的回退方案） */
function sfxSynth(kind) {
  switch (kind) {
    case 'hit':    tone(220, 60, 0.15, 'square', 0.2); break;
    case 'shoot':  tone(900, 300, 0.12, 'sawtooth', 0.12); break;
    case 'magic':  tone(300, 1200, 0.35, 'sine', 0.2); tone(600, 1800, 0.3, 'sine', 0.1, 0.05); break;
    case 'pickup': tone(660, 660, 0.08, 'sine', 0.15); tone(990, 990, 0.12, 'sine', 0.15, 0.09); break;
    case 'move':     noiseBurst(0.08, 0.1, 0, { type: 'lowpass', freq: 500 }); noiseBurst(0.08, 0.1, 0.1, { type: 'lowpass', freq: 500 }); break;
    case 'attack':   tone(800, 400, 0.12, 'square', 0.15); noiseBurst(0.1, 0.08, 0, { type: 'bandpass', freq: 2000, q: 2 }); break;
    case 'hurt':     tone(200, 80, 0.18, 'triangle', 0.18); noiseBurst(0.18, 0.1, 0, { type: 'lowpass', freq: 800 }); break;
    case 'spell':    tone(400, 1200, 0.4, 'sine', 0.15); tone(800, 2400, 0.35, 'sine', 0.07, 0.05); tone(1200, 3600, 0.3, 'sine', 0.04, 0.1); break;
    case 'death':    tone(300, 50, 0.5, 'triangle', 0.2); break;
    case 'block':    tone(1500, 1200, 0.06, 'square', 0.12); noiseBurst(0.06, 0.05, 0, { type: 'highpass', freq: 2000 }); break;
    case 'turn':     tone(660, 660, 0.15, 'sine', 0.12); break;
    case 'select':   tone(880, 880, 0.05, 'sine', 0.1); break;
    case 'arrow':    noiseBurst(0.2, 0.1, 0, { type: 'bandpass', freq: 3000, freq2: 800, q: 1 }); tone(1500, 800, 0.08, 'square', 0.06, 0.02); break;
    case 'fireball': noiseBurst(0.35, 0.12, 0, { type: 'lowpass', freq: 600 }); tone(300, 100, 0.35, 'sawtooth', 0.12); break;
    case 'level':  [523, 659, 784].forEach((f, i) => tone(f, f, 0.12, 'sine', 0.15, i * 0.1)); break;
    case 'win':    [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.18, i * 0.12)); break;
    case 'lose':   [400, 300, 200, 120].forEach((f, i) => tone(f, f, 0.25, 'sawtooth', 0.12, i * 0.18)); break;
    case 'click':  tone(500, 400, 0.05, 'square', 0.06); break;
  }
}

// ---------- 背景音乐（Web Audio 无缝循环） ----------
//
// ⚠ 为什么不用 `<audio loop>`：mp3 是分帧格式，编码器会在末尾补白到整帧。
// 即使文件带 Xing/Info 头声明了精确采样数，也有播放器忽略它，于是每循环一圈
// 多插约 36ms 静音——表现就是「每 45 秒咔一下」，而原因在播放侧不在音源。
// Web Audio 的 decodeAudioData 会遵守 Xing 头解出精确 PCM，
// AudioBufferSourceNode.loop 则是采样级精确循环，从根上消除接缝。
// 好处是与容器格式无关：仍可继续用 mp3（兼容性最好），不必换 ogg。
let bgmBuffer = null;                 // 解码后的 AudioBuffer（只解一次）
let bgmSrcNode = null, bgmGainNode = null;
let bgmPlaying = false, bgmLoading = null;
// bgmGen：每次 startBgm/stopBgm 递增的世代号。异步解码与淡入淡出回调里比对世代号，
// 不一致说明期间已被后续的 start/stop 取代，直接放弃——否则 400ms 内快速切两次静音，
// 上一次的淡出回调会把刚启动的 BGM 直接停掉。
let bgmGen = 0;
let bgmGestureHooked = false;         // 是否已挂上"下次用户手势重试播放"的一次性监听
const BGM_SRC = 'art/audio/bgm_map.mp3';
const BGM_VOL = 0.35;                 // 背景音乐音量（较低，不抢游戏音效）
const BGM_FADE_IN = 1.5;              // 淡入秒数
const BGM_FADE_OUT = 0.4;             // 淡出秒数

// 自动播放被浏览器拦截时：解锁 bgmPlaying，并在下一次用户手势时重试一次
function hookBgmGestureRetry() {
  if (bgmGestureHooked) return;
  bgmGestureHooked = true;
  const opts = { capture: true, once: true };
  const retry = () => {
    window.removeEventListener('pointerdown', retry, true);
    window.removeEventListener('keydown', retry, true);
    window.removeEventListener('touchend', retry, true);
    bgmGestureHooked = false;
    if (!MUTED && !bgmPlaying) { initAudio(); startBgm(); }
  };
  window.addEventListener('pointerdown', retry, opts);
  window.addEventListener('keydown', retry, opts);
  window.addEventListener('touchend', retry, opts);
}

/** 取回并解码 BGM（只做一次，之后复用同一个 AudioBuffer） */
function loadBgmBuffer() {
  if (bgmBuffer) return Promise.resolve(bgmBuffer);
  if (bgmLoading) return bgmLoading;
  bgmLoading = fetch(BGM_SRC)
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    // decodeAudioData 的 Promise 形式在旧 Safari 上不可用，回调形式两边都吃
    .then(ab => new Promise((res, rej) => {
      const ret = AC.decodeAudioData(ab, res, rej);
      if (ret && typeof ret.then === 'function') ret.then(res, rej);
    }))
    .then(buf => { bgmBuffer = buf; bgmLoading = null; return buf; })
    .catch(err => { bgmLoading = null; console.warn('[bgm] 加载/解码失败:', err && err.message); return null; });
  return bgmLoading;
}

/** 抹平循环接缝的波形跳变。
 *
 *  Web Audio 的 loop 已经是采样级精确（mp3 帧补白问题由 decodeAudioData 解决），
 *  但音频**内容本身**的首尾未必连续：末采样与首采样之间若有台阶，每圈会听到
 *  一声轻微的「哒」。实测本曲接缝跳变 0.0455，是曲内普通相邻采样中位数的 16 倍。
 *
 *  做法：把开头 N 毫秒等功率交叉淡入到结尾，使 buffer 首尾真正衔接。
 *  只在需要时执行（跳变明显大于曲内正常水平才做），避免无谓地改动音频。
 *  代价是循环点附近约 30ms 的内容被混合，听感上完全无法察觉。
 */
const SEAM_FADE_MS = 30;
function smoothLoopSeam(buf) {
  if (!buf || buf.__seamFixed) return buf;
  const n = buf.length, chs = buf.numberOfChannels;
  if (n < 4096) return buf;
  // 先判断值不值得处理：接缝跳变 vs 曲内相邻采样中位数
  // ⚠ 口径必须一致：接缝是「相邻两个采样」之间的跳变，基准也要取相邻采样差。
  // 若基准误用「间隔 N 采样」的差值，量纲完全不同（低频信号下大得多），
  // 会把本来平滑的接缝误判成有台阶。
  const c0 = buf.getChannelData(0);
  const stride = Math.max(1, Math.floor(n / 20000));
  const diffs = [];
  for (let i = stride; i < n; i += stride) diffs.push(Math.abs(c0[i] - c0[i - 1]));
  diffs.sort((a, b) => a - b);
  const median = diffs[Math.floor(diffs.length / 2)] || 1e-6;
  const seam = Math.abs(c0[0] - c0[n - 1]);
  if (seam < median * 4) { buf.__seamFixed = true; return buf; }   // 本来就够平滑

  const fade = Math.min(Math.floor(buf.sampleRate * SEAM_FADE_MS / 1000), Math.floor(n / 8));
  let out;
  try {
    out = AC.createBuffer(chs, n - fade, buf.sampleRate);
  } catch (e) { return buf; }
  for (let c = 0; c < chs; c++) {
    const src = buf.getChannelData(c);
    const dst = out.getChannelData(c);
    dst.set(src.subarray(0, n - fade));
    // 尾部 fade 段与开头 fade 段做等功率交叉淡化，写回尾部
    for (let i = 0; i < fade; i++) {
      const k = i / fade;                        // 0→1
      const a = Math.cos(k * Math.PI / 2);       // 尾部权重 1→0
      const b = Math.sin(k * Math.PI / 2);       // 头部权重 0→1
      dst[n - fade - fade + i] = src[n - fade - fade + i] * a + src[i] * b;
    }
  }
  out.__seamFixed = true;
  return out;
}

/** 停掉当前播放节点（不改 bgmPlaying / bgmGen，由调用方负责） */
function teardownBgmNodes() {
  if (bgmSrcNode) { try { bgmSrcNode.stop(); } catch (e) { /* 已停 */ } bgmSrcNode.disconnect(); bgmSrcNode = null; }
  if (bgmGainNode) { bgmGainNode.disconnect(); bgmGainNode = null; }
}

export function startBgm() {
  if (MUTED || utilsAudioSuspended || bgmPlaying) return;
  initAudio();                         // 确保 AudioContext 存在且已 resume
  if (!AC || utilsAudioSuspended) return; // 无音频环境或标签页挂起
  const gen = ++bgmGen;
  bgmPlaying = true;
  loadBgmBuffer().then(buf => {
    if (gen !== bgmGen || !bgmPlaying || utilsAudioSuspended) return;   // 期间已被 stop/挂起/再 start 取代
    if (!buf) { bgmPlaying = false; return; }
    // AudioContext 仍被自动播放策略挂起：解锁状态并等下次用户手势重试
    if (AC.state === 'suspended') {
      bgmPlaying = false;
      hookBgmGestureRetry();
      return;
    }
    teardownBgmNodes();
    const src = AC.createBufferSource();
    src.buffer = smoothLoopSeam(buf);  // 抹平尾→头的波形跳变
    src.loop = true;                   // ★ 采样级精确循环，无帧补白
    const g = AC.createGain();
    const t = AC.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(effectiveBgmGain(BGM_VOL), t + BGM_FADE_IN);
    src.connect(g); g.connect(AC.destination);
    src.start(t);
    bgmSrcNode = src; bgmGainNode = g;
  });
}

export function stopBgm(fadeSec = BGM_FADE_OUT) {
  bgmPlaying = false;
  const gen = ++bgmGen;
  if (!AC || !bgmSrcNode || !bgmGainNode) { teardownBgmNodes(); return; }
  const src = bgmSrcNode, g = bgmGainNode;
  const fade = Number.isFinite(fadeSec) ? Math.max(0.01, fadeSec) : BGM_FADE_OUT;
  const t = AC.currentTime;
  // 快速淡出后停止，避免咔哒声
  g.gain.cancelScheduledValues(t);
  g.gain.setValueAtTime(Math.max(0, g.gain.value), t);
  g.gain.linearRampToValueAtTime(0, t + fade);
  try { src.stop(t + fade); } catch (e) { /* 已停 */ }
  let cleaned = false;
  const finishStop = () => {
    if (cleaned) return;
    cleaned = true;
    src.onended = null;
    if (gen === bgmGen) {
      if (bgmSrcNode === src) bgmSrcNode = null;
      if (bgmGainNode === g) bgmGainNode = null;
    }
    try { src.disconnect(); } catch (e) {}
    try { g.disconnect(); } catch (e) {}
  };
  src.onended = finishStop;
  setTimeout(finishStop, Math.round((fade + 0.12) * 1000));
}

// ---------- 二叉堆（A* 用） ----------
export class MinHeap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  push(item, pri) {
    const a = this.a; a.push({ item, pri });
    let i = a.length - 1;
    while (i > 0) { const p = (i - 1) >> 1; if (a[p].pri <= a[i].pri) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
  }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1; let m = i;
        if (l < a.length && a[l].pri < a[m].pri) m = l;
        if (r < a.length && a[r].pri < a[m].pri) m = r;
        if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m;
      }
    }
    return top.item;
  }
}
