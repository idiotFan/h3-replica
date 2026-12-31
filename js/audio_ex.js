// ================= 扩展动态音频系统（音量独立控制 + 战斗鼓乐 + 城堡竖琴 + UI 微音效） =================
// 设计原则：温柔耐听的中世纪器乐质感（滤波三角波/正弦波+柔和包络），绝不做刺耳方波

let ctxRef = null;
let mutedFlag = false;
function readSafeVol(key, def) {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null || raw === '') return def;
    const n = Number(raw);
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : def;
  } catch (e) {
    return def;
  }
}
let masterVol = readSafeVol('homm_vol_master', 0.85);
let bgmVol    = readSafeVol('homm_vol_bgm', 0.7);
let sfxVol    = readSafeVol('homm_vol_sfx', 0.85);

let battleTimer = null;
let battleGain = null;
let battleStep = 0;

let castleTimer = null;
let castleGain = null;
let castleStep = 0;

let ambientSrc = null;
let ambientGain = null;
let ambientLfo = null;
let ambientFilt = null;
let ambientCoastFilt = null;
let ambientCoastGain = null;
let ambientVolcOsc = null;
let ambientVolcFilt = null;
let ambientVolcGain = null;
let ambientVolcLfo = null;
let ambientExtraNodes = [];
let ambientWildlifeTimer = null;
let mapMusicTimer = null;
let mapMusicGain = null;
let mapMusicStep = 0;
let mapMusicDucked = false;
let mapNightFactor = 0;
let mapVolcanicFactor = 0;
let mapCoastalFactor = 0;

export function setMapNightFactor(v) {
  mapNightFactor = Math.max(0, Math.min(1, Number(v) || 0));
}

function _applyMapBiomeAudio() {
  if (!ctxRef || ctxRef.state !== 'running') return;
  try {
    const t = ctxRef.currentTime;
    const scale = mutedFlag ? 0 : (masterVol * bgmVol);
    if (ambientFilt) {
      const hz = Math.max(220, 420 + 170 * mapCoastalFactor - 130 * mapVolcanicFactor);
      ambientFilt.frequency.setTargetAtTime(hz, t, 0.25);
    }
    if (ambientCoastGain) {
      const cg = scale > 0.001 ? Math.max(0.0001, (0.0004 + 0.022 * mapCoastalFactor) * scale) : 0.0001;
      ambientCoastGain.gain.setTargetAtTime(cg, t, 0.25);
    }
    if (ambientVolcGain) {
      const vg = scale > 0.001 ? Math.max(0.0001, (0.0003 + 0.036 * mapVolcanicFactor) * scale) : 0.0001;
      ambientVolcGain.gain.setTargetAtTime(vg, t, 0.28);
    }
  } catch (e) {}
}

/**
 * 动态大地图生态声场调节（镜头扫过东北黑龙火山焦域渐入低沉地脉轰鸣，扫过海岸渐入柔和远潮海风微光；AudioContext 挂起或不可用时静默安全）
 * @param {number} volcanicAmt 0..1 火山焦域浓度
 * @param {number} coastalAmt  0..1 海岸水域浓度
 */
export function setMapBiomeFactor(volcanicAmt = 0, coastalAmt = 0) {
  const v = Number.isFinite(Number(volcanicAmt)) ? Math.max(0, Math.min(1, Number(volcanicAmt))) : 0;
  const c = Number.isFinite(Number(coastalAmt)) ? Math.max(0, Math.min(1, Number(coastalAmt))) : 0;
  mapVolcanicFactor = v;
  mapCoastalFactor = c;
  _applyMapBiomeAudio();
  return { volcanic: mapVolcanicFactor, coastal: mapCoastalFactor };
}

const MASTER_GAIN_CEILING = 0.90;
function safeTime(ac, delay = 0) {
  const base = Number.isFinite(ac?.currentTime) ? Math.max(0, ac.currentTime) : 0;
  const d = Number.isFinite(delay) ? Math.max(0, delay) : 0;
  return base + d;
}
function safeFreq(hz, fallback = 440) {
  return Number.isFinite(hz) ? Math.max(20, Math.min(20000, hz)) : fallback;
}
function safeDur(dur, min = 0.02) {
  const m = Number.isFinite(min) ? Math.max(0.01, min) : 0.02;
  return Number.isFinite(dur) ? Math.max(m, dur) : Math.max(m, 0.1);
}
function safeGain(v, min = 0.0004, max = 1.0) {
  return Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : min;
}

export function bindAudioContext(ac) {
  ctxRef = ac;
  if (ac) {
    try { getMasterBus(ac); } catch (e) {}
  }
}
export function setExMuted(m) {
  mutedFlag = !!m;
  if (masterBusMute && ctxRef) {
    try {
      const t = safeTime(ctxRef);
      masterBusMute.gain.cancelScheduledValues(t);
      masterBusMute.gain.setValueAtTime(safeGain(masterBusMute.gain.value, 0.0001, 1.0), t);
      masterBusMute.gain.linearRampToValueAtTime(mutedFlag ? 0.0001 : 1.0, t + 0.025);
    } catch (e) {}
  }
  if (mutedFlag) { stopBattleMusic(); stopCastleMusic(); stopMapMusic(); stopMapAmbience(); }
}

export function getVolumes() {
  return { master: masterVol, bgm: bgmVol, sfx: sfxVol };
}
export function setVolumes({ master, bgm, sfx } = {}) {
  if (typeof master === 'number' && Number.isFinite(master)) {
    masterVol = Math.max(0, Math.min(1, master));
    try { localStorage.setItem('homm_vol_master', String(masterVol)); } catch (e) {}
  }
  if (typeof bgm === 'number' && Number.isFinite(bgm)) {
    bgmVol = Math.max(0, Math.min(1, bgm));
    try { localStorage.setItem('homm_vol_bgm', String(bgmVol)); } catch (e) {}
  }
  if (typeof sfx === 'number' && Number.isFinite(sfx)) {
    sfxVol = Math.max(0, Math.min(1, sfx));
    try { localStorage.setItem('homm_vol_sfx', String(sfxVol)); } catch (e) {}
  }
  if (ctxRef && ctxRef.state !== 'closed') {
    const t = safeTime(ctxRef);
    const bgmScale = mutedFlag ? 0 : (masterVol * bgmVol);
    if (battleGain) {
      try { battleGain.gain.setTargetAtTime(Math.max(0, 0.22 * bgmScale), t, 0.08); } catch (e) {}
    }
    if (castleGain) {
      try { castleGain.gain.setTargetAtTime(Math.max(0, 0.11 * bgmScale), t, 0.08); } catch (e) {}
    }
    if (ambientGain) {
      try { ambientGain.gain.setTargetAtTime(Math.max(0, 0.032 * bgmScale), t, 0.12); } catch (e) {}
    }
    _applyMapBiomeAudio();
    if (mapMusicGain) {
      const target = mapMusicDucked ? 0.0004 : Math.max(0, 0.052 * bgmScale);
      try { mapMusicGain.gain.setTargetAtTime(target, t, 0.12); } catch (e) {}
    }
  }
}
export function effectiveBgmGain(base = 0.35) { return mutedFlag ? 0 : base * masterVol * bgmVol; }
export function effectiveSfxGain(base = 0.50) { return mutedFlag ? 0 : base * masterVol * sfxVol; }

let tabSuspended = false;
let _suspendGen = 0;
let _suspendTimer = null;
let _suspendCalls = 0;
let _resumeCalls = 0;

function ensureAC() {
  if (tabSuspended) return null;
  if (!ctxRef) {
    try { ctxRef = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  }
  if (ctxRef.state === 'suspended') ctxRef.resume().catch(() => {});
  return ctxRef;
}

/**
 * 标签页隐藏/后台切出时平滑淡出并真正挂起 AudioContext（将 WebAudio DSP 线程降至 0.0% CPU，零爆音）。
 * 若在 22ms 防爆音淡出期间标签页立刻切回，resumeAudioEngine() 会原子取消挂起。
 */
export function suspendAudioEngine() {
  tabSuspended = true;
  _suspendCalls++;
  const gen = ++_suspendGen;
  if (_suspendTimer !== null) { clearTimeout(_suspendTimer); _suspendTimer = null; }
  if (!ctxRef || ctxRef.state === 'closed') return Promise.resolve(ctxRef?.state || 'none');
  if (ctxRef.state === 'suspended') return Promise.resolve('suspended');
  const ac = ctxRef;
  if (masterBusMute) {
    try {
      const t = safeTime(ac);
      masterBusMute.gain.cancelScheduledValues(t);
      masterBusMute.gain.setValueAtTime(safeGain(masterBusMute.gain.value, 0.0001, 1.0), t);
      masterBusMute.gain.linearRampToValueAtTime(0.0001, t + 0.018);
    } catch (e) {}
  }
  return new Promise((resolve) => {
    _suspendTimer = setTimeout(() => {
      _suspendTimer = null;
      if (gen !== _suspendGen || !tabSuspended || !ctxRef || ctxRef !== ac || ac.state !== 'running') {
        resolve(ctxRef?.state || 'none');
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

/**
 * 标签页恢复前景时平滑唤醒 AudioContext 并以 30ms 防爆音包络恢复主母线增益。
 */
export function resumeAudioEngine() {
  ++_suspendGen;
  if (_suspendTimer !== null) { clearTimeout(_suspendTimer); _suspendTimer = null; }
  tabSuspended = false;
  _resumeCalls++;
  if (!ctxRef || ctxRef.state === 'closed') return Promise.resolve(ctxRef?.state || 'none');
  const ac = ctxRef;
  const restoreGain = () => {
    if (tabSuspended || ctxRef !== ac || ac.state === 'closed') return ac.state;
    if (masterBusMute) {
      try {
        const t = safeTime(ac);
        const target = mutedFlag ? 0.0001 : 1.0;
        masterBusMute.gain.cancelScheduledValues(t);
        masterBusMute.gain.setValueAtTime(safeGain(masterBusMute.gain.value, 0.0001, 1.0), t);
        masterBusMute.gain.linearRampToValueAtTime(target, t + 0.030);
      } catch (e) {}
    }
    return ac.state;
  };
  if (ac.state === 'suspended') {
    try {
      return Promise.resolve(ac.resume()).then(restoreGain).catch(() => ac.state);
    } catch (e) {
      return Promise.resolve(ac.state);
    }
  }
  return Promise.resolve(restoreGain());
}

// 缓存公共白/粉噪波缓冲（1.2s 瞬态爆发缓冲 + 3.0s 海岸微风粉噪缓冲），每个 AudioContext 仅生成一次（零重复 Float32Array 分配）
let noiseBufRef = null;
let noiseBufAc = null;
let pinkAmbientBufRef = null;
let pinkAmbientBufAc = null;
let noiseBufAllocations = 0;
let noiseBufReuses = 0;

function getNoiseBuffer(ac) {
  if (noiseBufRef && noiseBufAc === ac) {
    noiseBufReuses++;
    return noiseBufRef;
  }
  const len = Math.max(1, Math.floor(ac.sampleRate * 1.2));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    last = 0.55 * last + 0.45 * w;
    d[i] = w * 0.65 + last * 0.55;
  }
  noiseBufRef = buf;
  noiseBufAc = ac;
  noiseBufAllocations++;
  return buf;
}

function getPinkAmbientBuffer(ac) {
  if (pinkAmbientBufRef && pinkAmbientBufAc === ac) {
    noiseBufReuses++;
    return pinkAmbientBufRef;
  }
  const len = Math.max(1, Math.floor(ac.sampleRate * 3));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.997 * b0 + w * 0.029;
    b1 = 0.985 * b1 + w * 0.032;
    b2 = 0.950 * b2 + w * 0.048;
    data[i] = (b0 + b1 + b2) * 0.45;
  }
  pinkAmbientBufRef = buf;
  pinkAmbientBufAc = ac;
  noiseBufAllocations++;
  return buf;
}

// 安全获取共享主限幅母线（软限幅 DynamicsCompressor -> 静音门控 -> 0.90 增益天花板，防止高频连点叠加削波；不支持压缩器时安全回退）
let masterBusAc = null;
let masterBusIn = null;
let masterBusComp = null;
let masterBusMute = null;
let masterBusOut = null;
let activeVoices = 0;
let peakActiveVoices = 0;
let totalVoicesCreated = 0;
let totalVoicesCleaned = 0;
let onendedCleanups = 0;
let timeoutCleanups = 0;
let voiceCapDrops = 0;
let cooldownDrops = 0;
let pendingFadeTimers = 0;
const MAX_CONCURRENT_VOICES = 36;
const _sfxCooldownAt = Object.create(null);

function _allowSfxKey(key, minIntervalMs) {
  if (!key || !(minIntervalMs > 0)) return true;
  const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
  const prev = _sfxCooldownAt[key] || 0;
  if (nowMs - prev < minIntervalMs) {
    cooldownDrops++;
    return false;
  }
  _sfxCooldownAt[key] = nowMs;
  return true;
}

function getMasterBus(ac) {
  if (!ac) return null;
  if (masterBusAc === ac && masterBusIn) return masterBusIn;
  masterBusAc = ac;
  const t = safeTime(ac);
  const outGain = ac.createGain();
  outGain.gain.value = MASTER_GAIN_CEILING;
  outGain.gain.setValueAtTime(MASTER_GAIN_CEILING, t);
  outGain.connect(ac.destination);
  masterBusOut = outGain;

  const muteGain = ac.createGain();
  const initMute = mutedFlag ? 0.0001 : 1.0;
  muteGain.gain.value = initMute;
  muteGain.gain.setValueAtTime(initMute, t);
  muteGain.connect(outGain);
  masterBusMute = muteGain;

  if (typeof ac.createDynamicsCompressor === 'function') {
    const comp = ac.createDynamicsCompressor();
    comp.threshold.setValueAtTime(-10, t);
    comp.knee.setValueAtTime(12, t);
    comp.ratio.setValueAtTime(8, t);
    comp.attack.setValueAtTime(0.003, t);
    comp.release.setValueAtTime(0.14, t);
    comp.connect(muteGain);
    masterBusComp = comp;
    masterBusIn = comp;
  } else {
    masterBusComp = null;
    masterBusIn = muteGain;
  }
  return masterBusIn;
}

function canSpawnVoice() {
  if (activeVoices >= MAX_CONCURRENT_VOICES) {
    voiceCapDrops++;
    return false;
  }
  return true;
}

function registerVoice(srcNode, extraNodes = [], maxMs = 2400) {
  activeVoices++;
  if (activeVoices > peakActiveVoices) peakActiveVoices = activeVoices;
  totalVoicesCreated++;
  let done = false;
  const safeMs = Number.isFinite(maxMs) ? Math.max(120, Math.min(8000, Math.round(maxMs))) : 2400;
  let tid = null;
  const cleanup = (fromEnded = false) => {
    if (done) return;
    done = true;
    if (tid !== null) { clearTimeout(tid); tid = null; }
    activeVoices = Math.max(0, activeVoices - 1);
    totalVoicesCleaned++;
    if (fromEnded === true) onendedCleanups++;
    else timeoutCleanups++;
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

export function getAudioSafetyStats() {
  return {
    hasLimiter: !!masterBusComp,
    hasMasterBus: !!masterBusIn,
    masterGainCeiling: masterBusOut ? Number(masterBusOut.gain.value.toFixed(2)) : 0.90,
    maxConcurrentVoices: MAX_CONCURRENT_VOICES,
    activeVoices,
    peakActiveVoices,
    totalVoicesCreated,
    totalVoicesCleaned,
    onendedCleanups,
    timeoutCleanups,
    voiceCapDrops,
    cooldownDrops,
    pendingFadeTimers,
    noiseBufAllocations,
    noiseBufReuses,
    hasBurstNoiseBuf: !!noiseBufRef,
    hasPinkAmbientBuf: !!pinkAmbientBufRef,
    tabSuspended,
    suspendCalls: _suspendCalls,
    resumeCalls: _resumeCalls,
    acState: ctxRef?.state || 'none',
    volumes: { master: masterVol, bgm: bgmVol, sfx: sfxVol },
    muted: !!mutedFlag,
    bgmTracks: {
      battle: !!battleTimer,
      castle: !!castleTimer,
      mapMusic: !!mapMusicTimer,
      mapAmbience: !!ambientSrc,
      mapMusicDucked: !!mapMusicDucked,
      concurrentActive: (battleTimer ? 1 : 0) + (castleTimer ? 1 : 0) + ((mapMusicTimer && !mapMusicDucked) ? 1 : 0),
    },
  };
}

// 安全连接立体声声像（统一路由至主软限幅母线；不支持 StereoPannerNode 的极简环境自动直连）
function connectWithPan(ac, src, dest, pan = 0) {
  const target = (dest === ac.destination) ? getMasterBus(ac) : dest;
  if (pan && typeof ac.createStereoPanner === 'function') {
    const p = ac.createStereoPanner();
    p.pan.setValueAtTime(Math.max(-0.85, Math.min(0.85, pan)), ac.currentTime);
    src.connect(p);
    p.connect(target);
    return p;
  }
  src.connect(target);
  return null;
}

// 滤波噪波突发（用于弓弦破空、火焰爆裂、振翅风压、骨裂、战鼓皮击）
function noiseBurst(ac, dest, t, {
  dur = 0.14, vol = 0.08, filterType = 'bandpass',
  freqStart = 1200, freqEnd = 420, q = 1.4, attack = 0.008, pan = 0,
} = {}) {
  if (!ac || !dest || !Number.isFinite(vol) || vol <= 0.0005 || !canSpawnVoice()) return;
  const st = Math.max(safeTime(ac), Number.isFinite(t) ? t : safeTime(ac));
  const sd = safeDur(dur, 0.02);
  const sv = safeGain(vol, 0.0005, 1.0);
  const sq = Number.isFinite(q) ? Math.max(0.1, Math.min(20, q)) : 1.4;
  const sa = Number.isFinite(attack) ? Math.max(0.002, Math.min(attack, sd * 0.45)) : Math.min(0.008, sd * 0.45);
  const src = ac.createBufferSource();
  src.buffer = getNoiseBuffer(ac);
  const filt = ac.createBiquadFilter();
  filt.type = filterType;
  filt.Q.setValueAtTime(sq, st);
  filt.frequency.setValueAtTime(Math.max(40, safeFreq(freqStart, 1200)), st);
  filt.frequency.exponentialRampToValueAtTime(Math.max(40, safeFreq(freqEnd, 420)), st + sd);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0004, st);
  g.gain.linearRampToValueAtTime(sv, st + sa);
  g.gain.exponentialRampToValueAtTime(0.0004, st + sd);
  src.connect(filt);
  filt.connect(g);
  const p = connectWithPan(ac, g, dest, Number.isFinite(pan) ? pan : 0);
  const futureOff = Math.max(0, st - safeTime(ac));
  const cleanup = registerVoice(src, [filt, g, p], Math.max(300, Math.round((futureOff + sd + 0.42) * 1000)));
  try {
    src.start(st, Math.random() * 0.4, sd + 0.04);
    src.stop(st + sd + 0.05);
  } catch (e) {
    cleanup();
  }
}

// 柔和单音（带低通滤波，偏竖琴/管弦质感）
function softNote(freq, dur, vol = 0.12, type = 'triangle', delay = 0, filterHz = 1600, pan = 0) {
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac || ac.state !== 'running' || !canSpawnVoice()) return;
  const rawVol = Number.isFinite(vol) ? vol : 0;
  const v = rawVol * masterVol * sfxVol;
  if (!Number.isFinite(v) || v <= 0.001) return;
  let cleanup = null;
  try {
    const safeDelay = Number.isFinite(delay) ? Math.max(0, delay) : 0;
    const sd = safeDur(dur, 0.025);
    const sf = safeFreq(freq, 440);
    const sfh = Math.max(200, safeFreq(filterHz, 1600));
    const sv = safeGain(v, 0.001, 1.0);
    const sp = Number.isFinite(pan) ? pan : 0;
    const t = safeTime(ac, safeDelay);
    const osc = ac.createOscillator();
    const filt = ac.createBiquadFilter();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(sf, t);
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(sfh, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(200, sfh * 0.35), t + sd);
    g.gain.setValueAtTime(0.0005, t);
    g.gain.linearRampToValueAtTime(sv, t + Math.min(0.015, sd * 0.4));
    g.gain.exponentialRampToValueAtTime(0.0005, t + sd);
    osc.connect(filt); filt.connect(g);
    const p = connectWithPan(ac, g, ac.destination, sp);
    cleanup = registerVoice(osc, [filt, g, p], Math.max(350, Math.round((safeDelay + sd + 0.35) * 1000)));
    osc.start(t); osc.stop(t + sd + 0.04);
  } catch (e) {
    cleanup?.();
  }
}

// 交响定音鼓打击（皮面瞬态 + 深沉腔体下潜 + 泛音共鸣）
function warDrum(ac, dest, t, pitch = 92, vol = 0.24, pan = 0) {
  if (!ac || !dest || !Number.isFinite(vol) || vol <= 0.0005 || !canSpawnVoice()) return;
  const st = Math.max(safeTime(ac), Number.isFinite(t) ? t : safeTime(ac));
  const sp = safeFreq(pitch, 92);
  const sv = safeGain(vol, 0.0008, 1.0);
  const osc = ac.createOscillator();
  const body = ac.createOscillator();
  const bodyGain = ac.createGain();
  const g = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(sp * 1.52, st);
  osc.frequency.exponentialRampToValueAtTime(Math.max(24, sp * 0.52), st + 0.18);
  body.type = 'triangle';
  body.frequency.setValueAtTime(sp * 1.98, st);
  body.frequency.exponentialRampToValueAtTime(Math.max(24, sp * 0.96), st + 0.11);
  bodyGain.gain.setValueAtTime(0.22, st);
  g.gain.setValueAtTime(0.001, st);
  g.gain.linearRampToValueAtTime(sv, st + 0.009);
  g.gain.exponentialRampToValueAtTime(0.0008, st + 0.28);
  osc.connect(g);
  body.connect(bodyGain); bodyGain.connect(g);
  const p = connectWithPan(ac, g, dest, Number.isFinite(pan) ? pan : 0);
  const futureOff = Math.max(0, st - safeTime(ac));
  const cleanup = registerVoice(osc, [body, bodyGain, g, p], Math.max(650, Math.round((futureOff + 0.65) * 1000)));
  try {
    osc.start(st); body.start(st);
    osc.stop(st + 0.30); body.stop(st + 0.14);
  } catch (e) {
    cleanup();
    return;
  }
  noiseBurst(ac, dest, st, { dur: 0.036, vol: sv * 0.28, filterType: 'bandpass', freqStart: 360, freqEnd: 140, q: 1.2, attack: 0.003, pan });
}

// 行军军鼓轻刷（增添战场节拍张力，无刺耳高频）
function snareBrush(ac, dest, t, vol = 0.06, pan = 0.18) {
  noiseBurst(ac, dest, t, { dur: 0.075, vol, filterType: 'bandpass', freqStart: 1650, freqEnd: 780, q: 1.1, attack: 0.004, pan });
}

// 暖音双振子微失谐管弦弦乐（立体声合奏质感，柔和低通包络杜绝方波疲劳）
function battleString(ac, dest, t, freq, dur = 0.34, vol = 0.09, { pan = 0, bright = 1050, attack = 0.032 } = {}) {
  if (!ac || !dest || !Number.isFinite(vol) || vol <= 0.0008 || !canSpawnVoice()) return;
  const st = Math.max(safeTime(ac), Number.isFinite(t) ? t : safeTime(ac));
  const sf = safeFreq(freq, 220);
  const sd = safeDur(dur, 0.05);
  const sv = safeGain(vol, 0.0008, 1.0);
  const sb = Math.max(260, safeFreq(bright, 1050));
  const sa = Number.isFinite(attack) ? Math.max(0.005, attack) : 0.032;
  const oscA = ac.createOscillator();
  const oscB = ac.createOscillator();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  oscA.type = 'sawtooth';
  oscB.type = 'triangle';
  oscA.frequency.setValueAtTime(sf, st);
  oscB.frequency.setValueAtTime(sf, st);
  oscA.detune.setValueAtTime(-5.5, st);
  oscB.detune.setValueAtTime(6.0, st);
  filt.type = 'lowpass';
  filt.Q.setValueAtTime(0.85, st);
  filt.frequency.setValueAtTime(Math.max(260, sb * 0.52), st);
  filt.frequency.linearRampToValueAtTime(sb, st + Math.min(sa * 1.4, sd * 0.35));
  filt.frequency.exponentialRampToValueAtTime(Math.max(240, sb * 0.34), st + sd);
  g.gain.setValueAtTime(0.0008, st);
  g.gain.linearRampToValueAtTime(sv, st + Math.min(sa, sd * 0.35));
  g.gain.exponentialRampToValueAtTime(0.0008, st + sd);
  const gB = ac.createGain();
  gB.gain.setValueAtTime(0.72, st);
  oscA.connect(filt);
  oscB.connect(gB); gB.connect(filt);
  filt.connect(g);
  const p = connectWithPan(ac, g, dest, Number.isFinite(pan) ? pan : 0);
  const futureOff = Math.max(0, st - safeTime(ac));
  const cleanup = registerVoice(oscA, [oscB, gB, filt, g, p], Math.max(400, Math.round((futureOff + sd + 0.45) * 1000)));
  try {
    oscA.start(st); oscB.start(st);
    oscA.stop(st + sd + 0.04); oscB.stop(st + sd + 0.04);
  } catch (e) {
    cleanup();
  }
}

// 史诗中世纪圆号铜管长音（小节重拍宏大托底）
function battleBrass(ac, dest, t, freq, dur = 0.95, vol = 0.085, pan = 0.14) {
  if (!ac || !dest || !Number.isFinite(vol) || vol <= 0.0006 || !canSpawnVoice()) return;
  const st = Math.max(safeTime(ac), Number.isFinite(t) ? t : safeTime(ac));
  const sf = safeFreq(freq, 220);
  const sd = safeDur(dur, 0.14);
  const sv = safeGain(vol, 0.0006, 1.0);
  const oscA = ac.createOscillator();
  const oscB = ac.createOscillator();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  oscA.type = 'sawtooth';
  oscB.type = 'sawtooth';
  oscA.frequency.setValueAtTime(sf, st);
  oscB.frequency.setValueAtTime(sf, st);
  oscA.detune.setValueAtTime(-7, st);
  oscB.detune.setValueAtTime(7, st);
  filt.type = 'lowpass';
  filt.Q.setValueAtTime(1.1, st);
  filt.frequency.setValueAtTime(320, st);
  filt.frequency.linearRampToValueAtTime(880, st + Math.min(0.12, sd * 0.35));
  filt.frequency.exponentialRampToValueAtTime(410, st + sd);
  g.gain.setValueAtTime(0.0006, st);
  g.gain.linearRampToValueAtTime(sv, st + Math.min(0.095, sd * 0.35));
  g.gain.setValueAtTime(sv * 0.88, st + sd * 0.68);
  g.gain.exponentialRampToValueAtTime(0.0006, st + sd);
  oscA.connect(filt); oscB.connect(filt);
  filt.connect(g);
  const p = connectWithPan(ac, g, dest, Number.isFinite(pan) ? pan : 0);
  const futureOff = Math.max(0, st - safeTime(ac));
  const cleanup = registerVoice(oscA, [oscB, filt, g, p], Math.max(450, Math.round((futureOff + sd + 0.45) * 1000)));
  try {
    oscA.start(st); oscB.start(st);
    oscA.stop(st + sd + 0.05); oscB.stop(st + sd + 0.05);
  } catch (e) {
    cleanup();
  }
}

/** 启动动态中世纪战斗鼓乐（D小调交响定音鼓 + 失谐弦乐合奏 + 英雄圆号；首领/攻城自动开启史诗低音铜管与双定音鼓强化） */
export function startBattleMusic(isBossOrSiege = false) {
  stopBattleMusic();
  stopCastleMusic();
  stopMapAmbience();
  if (mutedFlag) return;
  let ac = null;
  try { ac = ensureAC(); } catch (e) { return; }
  if (!ac || ac.state !== 'running') return;
  const intense = !!isBossOrSiege;
  try {
    battleGain = ac.createGain();
    battleGain.gain.setValueAtTime(0.001, ac.currentTime);
    battleGain.gain.linearRampToValueAtTime((intense ? 0.25 : 0.22) * masterVol * bgmVol, ac.currentTime + 0.6);
    battleGain.connect(getMasterBus(ac));
    battleStep = 0;

    // D Dorian / D Minor 史诗低音进行
    const bassSeq = intense
      ? [146.83, 146.83, 130.81, 146.83, 174.61, 164.81, 130.81, 110.00]
      : [146.83, 146.83, 164.81, 174.61, 146.83, 130.81, 110.00, 130.81];
    const melodySeq = intense
      ? [293.66, 0, 349.23, 329.63, 293.66, 0, 261.63, 220.00, 293.66, 0, 440.00, 392.00, 349.23, 329.63, 293.66, 0]
      : [293.66, 0, 329.63, 349.23, 440.00, 0, 349.23, 329.63, 293.66, 0, 261.63, 293.66, 329.63, 0, 220.00, 0];

    const stepMs = intense ? 245 : 290;
    battleTimer = setInterval(() => {
      if (mutedFlag || !ctxRef || !battleGain || ctxRef.state !== 'running') return;
      try {
        const t = ctxRef.currentTime + 0.02;
        const s = battleStep++;
        // 1/8 拍交响定音鼓与军鼓刷奏（Boss/攻城战叠加深沉双定音鼓滚奏与战鼓重压）
        if (s % 4 === 0) {
          warDrum(ctxRef, battleGain, t, intense ? 68 : 86, intense ? 0.32 : 0.28, -0.10);
          if (intense && s % 8 === 0) {
            warDrum(ctxRef, battleGain, t + 0.015, 55, 0.20, 0.14);
          }
        } else if (s % 4 === 2) {
          warDrum(ctxRef, battleGain, t, intense ? 102 : 108, intense ? 0.19 : 0.16, 0.12);
        } else if (intense && s % 4 === 3) {
          warDrum(ctxRef, battleGain, t, 88, 0.15, -0.08);
          if (s % 8 === 7) warDrum(ctxRef, battleGain, t + 0.115, 78, 0.16, 0.08);
        }
        if (s % 4 === 1 || (intense && s % 4 === 3)) snareBrush(ctxRef, battleGain, t, intense ? 0.072 : 0.042, 0.22);
        // 大提琴/低音弦乐合奏托底
        if (s % 2 === 0) {
          const bf = bassSeq[Math.floor(s / 2) % bassSeq.length];
          battleString(ctxRef, battleGain, t, bf, 0.50, intense ? 0.115 : 0.10, { pan: -0.22, bright: intense ? 760 : 680, attack: 0.03 });
          // 小节首拍叠奏暖厚中世纪圆号五度/八度长音（Boss/攻城战额外注入超低八度低音铜管压迫感）
          if (s % 8 === 0) {
            battleBrass(ctxRef, battleGain, t, bf * (intense ? 1.5 : 1.0), 1.08, intense ? 0.095 : 0.065, 0.20);
            if (intense) {
              battleBrass(ctxRef, battleGain, t, bf * 0.5, 1.35, 0.105, -0.22);
            }
          } else if (intense && s % 8 === 6) {
            // 小节尾声低音铜管紧张推进张力音
            battleBrass(ctxRef, battleGain, t, bf * 0.75, 0.48, 0.082, -0.14);
          }
        }
        // 主题小提琴弦乐旋律
        const mf = melodySeq[s % melodySeq.length];
        if (mf > 0) {
          battleString(ctxRef, battleGain, t, mf, 0.44, intense ? 0.082 : 0.072, { pan: 0.18, bright: intense ? 1320 : 1120, attack: 0.038 });
        }
      } catch (e) {}
    }, stepMs);
  } catch (e) {}
}

export function stopBattleMusic() {
  if (battleTimer) { clearInterval(battleTimer); battleTimer = null; }
  if (battleGain && ctxRef) {
    const g = battleGain;
    battleGain = null;
    try {
      const t = safeTime(ctxRef);
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(safeGain(g.gain.value, 0.0001, 1.0), t);
      g.gain.linearRampToValueAtTime(0.0005, t + 0.25);
      pendingFadeTimers++;
      setTimeout(() => { pendingFadeTimers = Math.max(0, pendingFadeTimers - 1); try { g.disconnect(); } catch (e) {} }, 300);
    } catch (e) {}
  }
}

/** 城堡殿堂柔和竖琴琶音（致敬经典 H3 城堡城镇曲，立体声微展 + 温暖圣殿弦乐铺底） */
function harpPluck(ac, dest, t, freq, dur = 1.15, vol = 0.24, pan = 0) {
  if (!ac || !dest || !Number.isFinite(vol) || vol <= 0.0006 || !canSpawnVoice()) return;
  const st = Math.max(safeTime(ac), Number.isFinite(t) ? t : safeTime(ac));
  const sf = safeFreq(freq, 330);
  const sd = safeDur(dur, 0.05);
  const sv = safeGain(vol, 0.0006, 1.0);
  const osc = ac.createOscillator();
  const osc2 = ac.createOscillator();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  osc.type = 'triangle';
  osc2.type = 'sine';
  osc.frequency.setValueAtTime(sf, st);
  osc2.frequency.setValueAtTime(Math.min(18000, sf * 2), st);
  osc2.detune.setValueAtTime(3.5, st);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(1780, st);
  filt.frequency.exponentialRampToValueAtTime(460, st + sd);
  g.gain.setValueAtTime(0.0008, st);
  g.gain.linearRampToValueAtTime(sv, st + Math.min(0.018, sd * 0.4));
  g.gain.exponentialRampToValueAtTime(0.0006, st + sd);
  const g2 = ac.createGain();
  g2.gain.setValueAtTime(0.20, st);
  osc.connect(filt);
  osc2.connect(g2); g2.connect(filt);
  filt.connect(g);
  const p = connectWithPan(ac, g, dest, Number.isFinite(pan) ? pan : 0);
  const futureOff = Math.max(0, st - safeTime(ac));
  const cleanup = registerVoice(osc, [osc2, g2, filt, g, p], Math.max(450, Math.round((futureOff + sd + 0.45) * 1000)));
  try {
    osc.start(st); osc2.start(st);
    osc.stop(st + sd + 0.05); osc2.stop(st + sd + 0.05);
  } catch (e) {
    cleanup();
  }
}

function castlePad(ac, dest, t, freq, dur = 2.6, vol = 0.09) {
  if (!ac || !dest || !Number.isFinite(vol) || vol <= 0.0005 || !canSpawnVoice()) return;
  const st = Math.max(safeTime(ac), Number.isFinite(t) ? t : safeTime(ac));
  const sf = safeFreq(freq, 196);
  const sd = safeDur(dur, 0.2);
  const sv = safeGain(vol, 0.0005, 1.0);
  const oscA = ac.createOscillator();
  const oscB = ac.createOscillator();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  oscA.type = 'triangle';
  oscB.type = 'sine';
  oscA.frequency.setValueAtTime(sf, st);
  oscB.frequency.setValueAtTime(Math.min(18000, sf * 1.5), st);
  oscA.detune.setValueAtTime(-4, st);
  oscB.detune.setValueAtTime(4, st);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(680, st);
  g.gain.setValueAtTime(0.0005, st);
  g.gain.linearRampToValueAtTime(sv, st + Math.min(0.55, sd * 0.4));
  g.gain.exponentialRampToValueAtTime(0.0005, st + sd);
  const gB = ac.createGain();
  gB.gain.setValueAtTime(0.55, st);
  oscA.connect(filt);
  oscB.connect(gB); gB.connect(filt);
  filt.connect(g);
  const target = (dest === ac.destination) ? getMasterBus(ac) : dest;
  g.connect(target);
  const futureOff = Math.max(0, st - safeTime(ac));
  const cleanup = registerVoice(oscA, [oscB, gB, filt, g], Math.max(800, Math.round((futureOff + sd + 0.45) * 1000)));
  try {
    oscA.start(st); oscB.start(st);
    oscA.stop(st + sd + 0.06); oscB.stop(st + sd + 0.06);
  } catch (e) {
    cleanup();
  }
}

export function startCastleMusic() {
  stopBattleMusic();
  stopCastleMusic();
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac || ac.state !== 'running') return;
  if (mapMusicGain && ctxRef) {
    mapMusicDucked = true;
    try { mapMusicGain.gain.setTargetAtTime(0.0004, ctxRef.currentTime, 0.15); } catch (e) {}
  }
  castleGain = ac.createGain();
  castleGain.gain.setValueAtTime(0.0008, ac.currentTime);
  castleGain.gain.linearRampToValueAtTime(0.11 * masterVol * bgmVol, ac.currentTime + 0.65);
  castleGain.connect(getMasterBus(ac));
  castleStep = 0;

  // 古典圣殿 C Major -> Am -> F Lydian -> G9 温柔竖琴分解和弦
  const arp = [
    261.63, 329.63, 392.00, 523.25, 392.00, 329.63,
    220.00, 261.63, 329.63, 440.00, 329.63, 261.63,
    174.61, 220.00, 261.63, 349.23, 392.00, 329.63,
    196.00, 246.94, 293.66, 392.00, 440.00, 392.00,
  ];
  castleTimer = setInterval(() => {
    if (mutedFlag || !ctxRef || !castleGain || ctxRef.state !== 'running') return;
    try {
      const t = ctxRef.currentTime + 0.02;
      const s = castleStep++;
      const f = arp[s % arp.length];
      const pan = ((s % 6) - 2.5) * 0.11;
      harpPluck(ctxRef, castleGain, t, f, 1.38, s % 6 === 0 ? 0.28 : 0.18, pan);
      if (s % 6 === 0) {
        harpPluck(ctxRef, castleGain, t, f * 0.5, 1.95, 0.22, -0.12);
        castlePad(ctxRef, castleGain, t, f * 0.5, 2.75, 0.095);
      }
    } catch (e) {}
  }, 470);
}

export function stopCastleMusic() {
  if (castleTimer) { clearInterval(castleTimer); castleTimer = null; }
  if (mapMusicDucked && mapMusicGain && ctxRef && !mutedFlag) {
    mapMusicDucked = false;
    try { mapMusicGain.gain.setTargetAtTime(Math.max(0, 0.052 * masterVol * bgmVol), safeTime(ctxRef), 0.22); } catch (e) {}
  } else {
    mapMusicDucked = false;
  }
  if (castleGain && ctxRef) {
    const g = castleGain;
    castleGain = null;
    try {
      const t = safeTime(ctxRef);
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(safeGain(g.gain.value, 0.0001, 1.0), t);
      g.gain.linearRampToValueAtTime(0.0004, t + 0.24);
      pendingFadeTimers++;
      setTimeout(() => { pendingFadeTimers = Math.max(0, pendingFadeTimers - 1); try { g.disconnect(); } catch (e) {} }, 280);
    } catch (e) {}
  }
}

/** 大地图田园奇幻长笛音色（柔和气声 + 温暖正弦微颤，与城堡竖琴/战场管弦统一调式） */
function pastoralFlute(ac, dest, t, freq, dur = 0.85, vol = 0.16, pan = -0.18) {
  if (!ac || !dest || !Number.isFinite(vol) || vol <= 0.0005 || !canSpawnVoice()) return;
  const st = Math.max(safeTime(ac), Number.isFinite(t) ? t : safeTime(ac));
  const sf = safeFreq(freq, 440);
  const sd = safeDur(dur, 0.12);
  const sv = safeGain(vol, 0.0005, 1.0);
  const osc = ac.createOscillator();
  const lfo = ac.createOscillator();
  const lfoG = ac.createGain();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(sf, st);
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(4.8, st);
  lfoG.gain.setValueAtTime(sf * 0.006, st);
  lfo.connect(lfoG); lfoG.connect(osc.frequency);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(1450, st);
  filt.frequency.exponentialRampToValueAtTime(860, st + sd);
  g.gain.setValueAtTime(0.0005, st);
  g.gain.linearRampToValueAtTime(sv, st + Math.min(0.09, sd * 0.35));
  g.gain.setValueAtTime(sv * 0.84, st + sd * 0.65);
  g.gain.exponentialRampToValueAtTime(0.0005, st + sd);
  osc.connect(filt); filt.connect(g);
  const p = connectWithPan(ac, g, dest, Number.isFinite(pan) ? pan : 0);
  const futureOff = Math.max(0, st - safeTime(ac));
  const cleanup = registerVoice(osc, [lfo, lfoG, filt, g, p], Math.max(500, Math.round((futureOff + sd + 0.45) * 1000)));
  try {
    osc.start(st); lfo.start(st);
    osc.stop(st + sd + 0.06); lfo.stop(st + sd + 0.06);
  } catch (e) {
    cleanup();
    return;
  }
  // 极轻微木笛起吹气声
  noiseBurst(ac, dest, st, { dur: 0.07, vol: sv * 0.12, filterType: 'bandpass', freqStart: sf * 1.9, freqEnd: sf * 1.4, q: 3.5, attack: 0.02, pan });
}

/** 启动大地图奇幻探索伴奏（D Dorian / G Major 长笛 + 立体声竖琴 + 柔和弦乐垫音，随昼夜自然变化） */
export function startMapMusic() {
  stopBattleMusic();
  stopMapMusic();
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac || ac.state !== 'running') return;
  try {
    mapMusicDucked = !!castleTimer;
    mapMusicGain = ac.createGain();
    mapMusicGain.gain.setValueAtTime(0.0005, ac.currentTime);
    const target = mapMusicDucked ? 0.0004 : (0.052 * masterVol * bgmVol);
    mapMusicGain.gain.linearRampToValueAtTime(target, ac.currentTime + 1.1);
    mapMusicGain.connect(getMasterBus(ac));
    mapMusicStep = 0;

    // 统一中世纪史诗调式：D Dorian 悠远行旅旋律与分解竖琴（衔接城堡 C/Am 与战斗 D Minor）
    const harpSeq = [
      293.66, 349.23, 440.00, 523.25, 440.00, 349.23,
      261.63, 329.63, 392.00, 493.88, 392.00, 329.63,
      220.00, 293.66, 349.23, 440.00, 392.00, 329.63,
      196.00, 246.94, 293.66, 392.00, 349.23, 293.66,
    ];
    const flutePhrase = [
      587.33, 0, 0, 659.25, 587.33, 0,
      523.25, 0, 440.00, 0, 0, 0,
      440.00, 0, 523.25, 587.33, 0, 523.25,
      493.88, 0, 440.00, 0, 392.00, 0,
    ];
    mapMusicTimer = setInterval(() => {
      if (mutedFlag || !ctxRef || !mapMusicGain || ctxRef.state !== 'running' || mapMusicDucked) return;
      try {
        const t = ctxRef.currentTime + 0.025;
        const s = mapMusicStep++;
        const hf = harpSeq[s % harpSeq.length];
        const isNight = mapNightFactor >= 0.55;
        // 夜晚放缓竖琴密度，突出静谧星夜氛围
        if (!isNight || s % 2 === 0) {
          const pan = ((s % 6) - 2.5) * 0.14;
          harpPluck(ctxRef, mapMusicGain, t, hf, isNight ? 1.85 : 1.35, (s % 6 === 0 ? 0.24 : 0.14), pan);
        }
        // 每 6 拍铺入温暖低音弦乐垫音
        if (s % 6 === 0) {
          castlePad(ctxRef, mapMusicGain, t, hf * 0.5, 3.1, isNight ? 0.11 : 0.085);
        }
        // 白昼轻吹田园长笛主题（夜幕时更低柔空灵）
        const fl = flutePhrase[s % flutePhrase.length];
        if (fl > 0 && (!isNight || s % 12 === 0)) {
          pastoralFlute(ctxRef, mapMusicGain, t, isNight ? fl * 0.5 : fl, isNight ? 1.3 : 0.92, isNight ? 0.11 : 0.15, -0.22);
        }
      } catch (e) {}
    }, 540);
  } catch (e) {}
}

export function stopMapMusic() {
  if (mapMusicTimer) { clearInterval(mapMusicTimer); mapMusicTimer = null; }
  mapMusicDucked = false;
  if (mapMusicGain && ctxRef) {
    const g = mapMusicGain;
    mapMusicGain = null;
    try {
      const t = safeTime(ctxRef);
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(safeGain(g.gain.value, 0.0001, 1.0), t);
      g.gain.linearRampToValueAtTime(0.0002, t + 0.30);
      pendingFadeTimers++;
      setTimeout(() => { pendingFadeTimers = Math.max(0, pendingFadeTimers - 1); try { g.disconnect(); } catch (e) {} }, 340);
    } catch (e) {}
  }
}

/** 大地图轻柔海岸微风与远潮环境音（柔和滤波粉噪 + 慢速潮汐起伏 + 统一探索乐章，不喧宾夺主） */
export function startMapAmbience() {
  startMapMusic();
  if (mutedFlag || ambientSrc) return;
  const ac = ensureAC();
  if (!ac || ac.state !== 'running') return;
  try {
    const buf = getPinkAmbientBuffer(ac);
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filt = ac.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(420, ac.currentTime);

    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.setValueAtTime(0.13, ac.currentTime);
    lfoGain.gain.setValueAtTime(160, ac.currentTime);
    lfo.connect(lfoGain);
    lfoGain.connect(filt.frequency);

    const g = ac.createGain();
    g.gain.setValueAtTime(0.0005, ac.currentTime);
    g.gain.linearRampToValueAtTime(0.032 * masterVol * bgmVol, ac.currentTime + 1.2);

    src.connect(filt);
    filt.connect(g);
    g.connect(getMasterBus(ac));

    // 海岸远潮海风微光支路（柔和带通空气波涛声，由 mapCoastalFactor 平滑调制）
    const coastFilt = ac.createBiquadFilter();
    coastFilt.type = 'bandpass';
    coastFilt.frequency.setValueAtTime(1180, ac.currentTime);
    coastFilt.Q.setValueAtTime(1.4, ac.currentTime);
    const coastLfoGain = ac.createGain();
    coastLfoGain.gain.setValueAtTime(280, ac.currentTime);
    lfo.connect(coastLfoGain);
    coastLfoGain.connect(coastFilt.frequency);
    const coastGain = ac.createGain();
    coastGain.gain.setValueAtTime(0.0001, ac.currentTime);
    src.connect(coastFilt);
    coastFilt.connect(coastGain);
    coastGain.connect(getMasterBus(ac));

    // 东北黑龙焦域地脉低频轰鸣支路（46Hz 超低正弦 + 110Hz 深层熔岩低通滤波，由 mapVolcanicFactor 平滑调制）
    const volcOsc = ac.createOscillator();
    volcOsc.type = 'sine';
    volcOsc.frequency.setValueAtTime(46, ac.currentTime);
    const volcLfo = ac.createOscillator();
    volcLfo.type = 'sine';
    volcLfo.frequency.setValueAtTime(0.09, ac.currentTime);
    const volcLfoG = ac.createGain();
    volcLfoG.gain.setValueAtTime(5.5, ac.currentTime);
    volcLfo.connect(volcLfoG);
    volcLfoG.connect(volcOsc.frequency);
    const volcFilt = ac.createBiquadFilter();
    volcFilt.type = 'lowpass';
    volcFilt.frequency.setValueAtTime(112, ac.currentTime);
    const volcOscMix = ac.createGain();
    volcOscMix.gain.setValueAtTime(0.42, ac.currentTime);
    const volcGain = ac.createGain();
    volcGain.gain.setValueAtTime(0.0001, ac.currentTime);
    src.connect(volcFilt);
    volcOsc.connect(volcOscMix);
    volcOscMix.connect(volcFilt);
    volcFilt.connect(volcGain);
    volcGain.connect(getMasterBus(ac));

    src.start();
    lfo.start();
    volcOsc.start();
    volcLfo.start();
    ambientSrc = src;
    ambientGain = g;
    ambientLfo = lfo;
    ambientFilt = filt;
    ambientCoastFilt = coastFilt;
    ambientCoastGain = coastGain;
    ambientVolcOsc = volcOsc;
    ambientVolcFilt = volcFilt;
    ambientVolcGain = volcGain;
    ambientVolcLfo = volcLfo;
    ambientExtraNodes = [lfoGain, coastLfoGain, volcLfoG, volcOscMix];
    _applyMapBiomeAudio();
    // 动态昼夜生态微音效（白昼偶闻林间鸟鸣，夜幕降临切换为夏夜轻柔虫鸣与远林枭啼）
    if (ambientWildlifeTimer) clearInterval(ambientWildlifeTimer);
    ambientWildlifeTimer = setInterval(() => {
      if (mutedFlag || !ambientSrc || !ctxRef || ctxRef.state !== 'running') return;
      const volScale = masterVol * bgmVol;
      if (volScale <= 0.02) return;
      if (mapNightFactor < 0.45) {
        if (Math.random() > 0.44) return;
        const base = 1750 + Math.random() * 550;
        softNote(base, 0.09, 0.024 * volScale / Math.max(0.05, sfxVol || 1), 'sine', 0, 2600);
        softNote(base * 1.18, 0.11, 0.020 * volScale / Math.max(0.05, sfxVol || 1), 'sine', 0.11, 2800);
        if (Math.random() < 0.5) softNote(base * 1.06, 0.08, 0.016 * volScale / Math.max(0.05, sfxVol || 1), 'sine', 0.24, 2400);
      } else {
        if (Math.random() > 0.55) return;
        const t0 = ctxRef.currentTime + 0.02;
        if (Math.random() < 0.72) {
          // 温柔夏夜蟋蟀三连轻吟
          for (let ci = 0; ci < 3; ci++) {
            if (!canSpawnVoice()) break;
            const osc = ctxRef.createOscillator();
            const cg = ctxRef.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(3450 + Math.random() * 220, t0 + ci * 0.09);
            cg.gain.setValueAtTime(0.0002, t0 + ci * 0.09);
            cg.gain.linearRampToValueAtTime(0.011 * volScale, t0 + ci * 0.09 + 0.018);
            cg.gain.exponentialRampToValueAtTime(0.0002, t0 + ci * 0.09 + 0.065);
            osc.connect(cg); cg.connect(getMasterBus(ctxRef));
            registerVoice(osc, [cg], 550);
            osc.start(t0 + ci * 0.09); osc.stop(t0 + ci * 0.09 + 0.075);
          }
        } else {
          // 远方森林低沉枭鸣
          softNote(420, 0.26, 0.022 * volScale / Math.max(0.05, sfxVol || 1), 'sine', 0, 900);
          softNote(350, 0.42, 0.020 * volScale / Math.max(0.05, sfxVol || 1), 'sine', 0.30, 800);
        }
      }
    }, 3400);
  } catch (e) {}
}

export function stopMapAmbience() {
  stopMapMusic();
  if (ambientWildlifeTimer) { clearInterval(ambientWildlifeTimer); ambientWildlifeTimer = null; }
  if (!ambientSrc && !ambientGain) return;
  const src = ambientSrc, g = ambientGain, lfo = ambientLfo, filt = ambientFilt;
  const cFilt = ambientCoastFilt, cGain = ambientCoastGain;
  const vOsc = ambientVolcOsc, vFilt = ambientVolcFilt, vGain = ambientVolcGain, vLfo = ambientVolcLfo;
  const extras = ambientExtraNodes;
  ambientSrc = null; ambientGain = null; ambientLfo = null; ambientFilt = null;
  ambientCoastFilt = null; ambientCoastGain = null;
  ambientVolcOsc = null; ambientVolcFilt = null; ambientVolcGain = null; ambientVolcLfo = null;
  ambientExtraNodes = [];
  try {
    if (ctxRef) {
      const t = ctxRef.currentTime;
      for (const node of [g, cGain, vGain]) {
        if (!node) continue;
        node.gain.cancelScheduledValues(t);
        node.gain.setValueAtTime(Math.max(0.0001, node.gain.value), t);
        node.gain.linearRampToValueAtTime(0.0001, t + 0.3);
      }
    }
    pendingFadeTimers++;
    setTimeout(() => {
      pendingFadeTimers = Math.max(0, pendingFadeTimers - 1);
      try { src?.stop(); src?.disconnect(); } catch (e) {}
      try { lfo?.stop(); lfo?.disconnect(); } catch (e) {}
      try { vOsc?.stop(); vOsc?.disconnect(); } catch (e) {}
      try { vLfo?.stop(); vLfo?.disconnect(); } catch (e) {}
      try { filt?.disconnect(); } catch (e) {}
      try { cFilt?.disconnect(); } catch (e) {}
      try { vFilt?.disconnect(); } catch (e) {}
      try { g?.disconnect(); } catch (e) {}
      try { cGain?.disconnect(); } catch (e) {}
      try { vGain?.disconnect(); } catch (e) {}
      for (let i = 0; i < extras.length; i++) {
        try { extras[i]?.disconnect(); } catch (e) {}
      }
    }, 340);
  } catch (e) {}
}

/** 丰富情境音效（建筑锤击/金币叮当/新周号角/成就解锁/宝箱开启/圣杯；带每音效防连发冷却门控，杜绝 3x 爆音削波） */
export function playRichSfx(kind) {
  if (mutedFlag || tabSuspended || !kind) return;
  if (!_allowSfxKey('rich:' + kind, 55)) return;
  switch (kind) {
    case 'build': // 建筑落成：石木锤音 + 荣耀和弦
      softNote(220, 0.14, 0.18, 'triangle', 0, 900);
      softNote(330, 0.18, 0.15, 'triangle', 0.08, 1200);
      softNote(440, 0.32, 0.15, 'triangle', 0.16, 1600);
      softNote(554.37, 0.40, 0.13, 'sine', 0.22, 2000);
      break;
    case 'coin': // 金币清脆声
      softNote(1318.5, 0.10, 0.11, 'sine', 0, 3200);
      softNote(1760.0, 0.18, 0.12, 'sine', 0.06, 3600);
      break;
    case 'week':
    case 'dawn_harp': { // 新一周破晓竖琴琶音 + 温暖铜管微光（AudioContext 挂起时自动静默安全）
      const ac = ensureAC();
      const v = masterVol * sfxVol;
      if (ac && ac.state === 'running' && v > 0.005) {
        try {
          const t = ac.currentTime;
          battleString(ac, ac.destination, t, 293.66, 1.10, 0.044 * v, { pan: -0.16, bright: 960, attack: 0.14 });
          battleString(ac, ac.destination, t + 0.05, 440.00, 1.05, 0.036 * v, { pan: 0.16, bright: 1220, attack: 0.14 });
          const dawnHarp = [293.66, 369.99, 440.00, 554.37, 587.33, 739.99, 880.00];
          dawnHarp.forEach((f, idx) => {
            const pan = ((idx % 2) ? 1 : -1) * Math.min(0.24, 0.06 + idx * 0.028);
            harpPluck(ac, ac.destination, t + idx * 0.068, f, 0.88, (0.062 - idx * 0.003) * v, pan);
          });
          softNote(1174.66, 0.72, 0.026, 'sine', 0.44, 3400, 0.10);
          break;
        } catch (e) {}
      }
      [293.66, 369.99, 440.00, 587.33].forEach((f, i) => softNote(f, 0.55, 0.10, 'triangle', i * 0.09, 1400));
      break;
    }
    case 'achievement': // Steam 成就解锁华丽金铃和弦
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => softNote(f, 0.65, 0.11, 'sine', i * 0.075, 2800));
      break;
    case 'castle_enter': // 进入城堡竖琴琶音
      [261.63, 329.63, 392.00, 523.25].forEach((f, i) => softNote(f, 0.45, 0.09, 'triangle', i * 0.065, 1800));
      break;
    case 'horn': // 开战/攻城号角
      softNote(196.0, 0.5, 0.16, 'sawtooth', 0, 720);
      softNote(293.66, 0.7, 0.14, 'sawtooth', 0.18, 920);
      break;
    case 'royal_horn': // 皇家仪式号角礼赞（经由主软限幅母线温暖共鸣）
      playUiSfx('royal_horn');
      break;
    case 'camp_chime': // 营地休整/唤醒暖灯清鸣
      playUiSfx('camp_chime');
      break;
    case 'dragon_breath': { // 黑龙吐息：超低频震地轰鸣 + 炙热烈焰爆裂噪波
      const ac = ensureAC();
      const v = masterVol * sfxVol;
      if (ac && ac.state === 'running' && v > 0.005) {
        try {
          const t = ac.currentTime;
          if (canSpawnVoice()) {
            const sub = ac.createOscillator(), sg = ac.createGain();
            sub.type = 'sine';
            sub.frequency.setValueAtTime(68, t);
            sub.frequency.exponentialRampToValueAtTime(34, t + 0.55);
            sg.gain.setValueAtTime(0.001, t);
            sg.gain.linearRampToValueAtTime(0.26 * v, t + 0.04);
            sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.60);
            sub.connect(sg); sg.connect(getMasterBus(ac));
            registerVoice(sub, [sg], 950);
            sub.start(t); sub.stop(t + 0.64);
          }
          noiseBurst(ac, ac.destination, t, { dur: 0.48, vol: 0.18 * v, filterType: 'bandpass', freqStart: 1350, freqEnd: 280, q: 1.1, attack: 0.03 });
          noiseBurst(ac, ac.destination, t + 0.08, { dur: 0.34, vol: 0.11 * v, filterType: 'highpass', freqStart: 2200, freqEnd: 950, q: 0.9, attack: 0.02 });
          playFireEmberTail(ac, t + 0.06, v, 0.92);
        } catch (e) {}
      }
      softNote(108, 0.48, 0.18, 'sawtooth', 0, 460);
      softNote(78, 0.58, 0.16, 'sawtooth', 0.08, 340);
      break;
    }
    case 'grail': // 掘出圣杯神圣天籁（暖金低八度铺底 + 晶莹立体声高八度圣光微辉）
      softNote(196.00, 1.10, 0.085, 'triangle', 0, 920, -0.14);
      softNote(293.66, 1.05, 0.072, 'triangle', 0.06, 1180, 0.14);
      [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
        const pan = ((i % 2) ? 1 : -1) * 0.14;
        softNote(f, 0.92, 0.108, 'sine', i * 0.095, 3100, pan);
        if (i >= 3) softNote(f * 2, 0.72, 0.036, 'sine', i * 0.095 + 0.025, 4400, -pan);
      });
      break;
    case 'ui_tab': // 轻柔羊皮纸/木琴翻页微音效
      softNote(660, 0.06, 0.045, 'triangle', 0, 1900);
      break;
    case 'upgrade_all': // 全军一键精锐进阶荣耀和弦
      [293.66, 440, 587.33, 739.99, 880].forEach((f, i) => softNote(f, 0.55, 0.12, 'triangle', i * 0.065, 2200));
      break;
    case 'victory_fanfare': // 凯旋交响号角（D大调低八度托底 + 荣耀三连音 + 高八度温暖辉光）
      softNote(146.83, 1.25, 0.11, 'triangle', 0.36, 760, 0);
      [293.66, 369.99, 440.00, 587.33].forEach((f, i) => softNote(f, 0.38, 0.135, 'triangle', i * 0.09, 1950, (i - 1.5) * 0.09));
      [587.33, 739.99, 880.00, 1174.66].forEach((f, i) => {
        const pan = (i - 1.5) * 0.12;
        softNote(f, 1.08, 0.10, 'sine', 0.42, 2700, pan);
        softNote(f * 2, 0.78, 0.030, 'sine', 0.46 + i * 0.025, 4200, -pan);
      });
      break;
    case 'defeat_elegy': // 战败哀歌（D小调下行竖琴）
      [392.00, 349.23, 329.63, 293.66, 220.00].forEach((f, i) => softNote(f, 0.65, 0.10, 'triangle', i * 0.14, 1100));
      break;
    case 'dimension_door': // 次元之门星界空灵跃迁琶音
      [329.63, 493.88, 659.25, 987.77, 1318.51].forEach((f, i) => softNote(f, 0.55, 0.095, 'sine', i * 0.055, 3400));
      break;
    case 'region_discover': // 新大陆疆域发现史诗铜管竖琴
      softNote(261.63, 0.42, 0.11, 'triangle', 0, 1400);
      softNote(392.00, 0.48, 0.12, 'triangle', 0.11, 1700);
      softNote(523.25, 0.72, 0.12, 'sine', 0.22, 2400);
      break;
    case 'utopia_roar': // 上古龙之圣殿深渊回响
      softNote(98.0, 0.75, 0.18, 'sawtooth', 0, 420);
      softNote(146.83, 0.65, 0.14, 'triangle', 0.12, 760);
      softNote(220.0, 0.70, 0.10, 'sine', 0.24, 1400);
      break;
    case 'catapult_breach': // 攻城投石车轰塌城墙震天崩裂
      softNote(68.0, 0.55, 0.22, 'sawtooth', 0, 260);
      softNote(92.0, 0.48, 0.18, 'triangle', 0.05, 420);
      softNote(240.0, 0.22, 0.12, 'sawtooth', 0.10, 980);
      softNote(165.0, 0.32, 0.11, 'triangle', 0.18, 620);
      break;
    case 'morale_proc': // 经典 H3 士气高涨再动昂扬号角
      softNote(392.00, 0.12, 0.13, 'triangle', 0, 1800);
      softNote(523.25, 0.13, 0.14, 'triangle', 0.08, 2200);
      softNote(659.25, 0.14, 0.15, 'triangle', 0.16, 2500);
      softNote(783.99, 0.38, 0.15, 'sine', 0.24, 2800);
      break;
    case 'luck_proc': // 经典 H3 幸运一击彩虹风铃华彩
      [659.25, 880.00, 1046.50, 1318.51, 1567.98].forEach((f, i) => softNote(f, 0.32, 0.095, 'sine', i * 0.042, 3800));
      break;
    case 'level_up': // 英雄晋升皇家铜管礼赞（含温暖低八度共鸣与柔和上八度星辉）
    case 'levelup':
      softNote(220.00, 0.72, 0.095, 'triangle', 0, 1100, -0.10);
      [329.63, 440.00, 554.37, 659.25, 880.00].forEach((f, i) => {
        const pan = (i - 2) * 0.09;
        softNote(f, 0.52, 0.108, 'triangle', i * 0.065, 2450, pan);
        if (i >= 2) softNote(f * 2, 0.46, 0.032, 'sine', i * 0.065 + 0.02, 4200, -pan);
      });
      break;
    case 'relic_equip': // 神器穿戴晶鸣共鸣
      softNote(987.77, 0.16, 0.09, 'sine', 0, 3400);
      softNote(1479.98, 0.28, 0.10, 'sine', 0.065, 3800);
      break;
    case 'formation': { // 战前智能布阵 / 军团一键整编：甲胄错位金铁清响 + 队列归位五度共鸣
      softNote(293.66, 0.14, 0.11, 'triangle', 0, 1450, -0.10);
      softNote(440.00, 0.22, 0.105, 'triangle', 0.055, 1900, 0.10);
      softNote(1318.51, 0.18, 0.055, 'sine', 0.04, 3600, 0.06);
      try {
        const ac = ensureAC();
        if (ac && ac.state === 'running') {
          const v = masterVol * sfxVol;
          if (v > 0.005) {
            noiseBurst(ac, ac.destination, ac.currentTime, {
              dur: 0.075, vol: 0.055 * v, filterType: 'bandpass',
              freqStart: 2200, freqEnd: 1100, q: 2.2, attack: 0.006, pan: 0,
            });
          }
        }
      } catch (e) {}
      break;
    }
    case 'parchment': { // 典籍/法术书/城堡页签柔和羊皮纸翻页沙沙声
      softNote(340, 0.055, 0.032, 'triangle', 0, 900, -0.05);
      try {
        const ac = ensureAC();
        if (ac && ac.state === 'running') {
          const v = masterVol * sfxVol;
          if (v > 0.005) {
            noiseBurst(ac, ac.destination, ac.currentTime, {
              dur: 0.088, vol: 0.042 * v, filterType: 'bandpass',
              freqStart: 1750, freqEnd: 3300, q: 1.4, attack: 0.012, pan: 0.08,
            });
          }
        }
      } catch (e) {}
      break;
    }
    case 'atlas_lens': { // 战略世界沙盘黄铜放大镜启幕清鸣
      softNote(880.00, 0.15, 0.075, 'sine', 0, 3200, -0.10);
      softNote(1318.51, 0.22, 0.072, 'sine', 0.055, 3600, 0.10);
      softNote(1760.00, 0.28, 0.048, 'sine', 0.11, 4100, 0);
      try {
        const ac = ensureAC();
        if (ac && ac.state === 'running') {
          const v = masterVol * sfxVol;
          if (v > 0.005) {
            noiseBurst(ac, ac.destination, ac.currentTime, {
              dur: 0.042, vol: 0.036 * v, filterType: 'highpass',
              freqStart: 2800, freqEnd: 3600, q: 1.1, attack: 0.005, pan: 0,
            });
          }
        }
      } catch (e) {}
      break;
    }
  }
}

/** 圣光与复苏法术尾音：立体声微失谐天使圣钟泛音 + 轻柔竖琴天籁余韵（全路径异常与挂起安全） */
function playHolyBellTail(ac, t, v, intensity = 1) {
  if (!ac || ac.state !== 'running' || v <= 0.004) return;
  try {
    const sc = Math.max(0.4, Math.min(1.3, intensity));
    const overtones = [
      [1046.50, 0.04, 0.68, 0.044 * sc, -0.18],
      [1567.98, 0.08, 0.62, 0.034 * sc,  0.18],
      [2093.00, 0.12, 0.56, 0.026 * sc, -0.12],
      [3135.96, 0.17, 0.44, 0.018 * sc,  0.14],
    ];
    for (const [freq, delay, dur, vol, pan] of overtones) {
      softNote(freq, dur, vol, 'sine', delay, 4600, pan);
      softNote(freq * 1.0032, dur * 0.90, vol * 0.58, 'sine', delay + 0.014, 4200, -pan);
    }
    harpPluck(ac, ac.destination, t + 0.14, 1567.98, 0.64, 0.048 * v * sc, -0.15);
    harpPluck(ac, ac.destination, t + 0.21, 2093.00, 0.58, 0.040 * v * sc, 0.15);
  } catch (e) {}
}

/** 烈焰/陨石/龙息分层尾音：深潜次低音余震 + 立体声错落余烬噼啪火花（全路径异常与挂起安全） */
function playFireEmberTail(ac, t, v, intensity = 1) {
  if (!ac || ac.state !== 'running' || v <= 0.004) return;
  try {
    const sc = Math.max(0.4, Math.min(1.3, intensity));
    // 深沉炙热次低音尾震
    if (canSpawnVoice()) {
      const sub = ac.createOscillator();
      const lp = ac.createBiquadFilter();
      const sg = ac.createGain();
      sub.type = 'triangle';
      sub.frequency.setValueAtTime(76, t + 0.02);
      sub.frequency.exponentialRampToValueAtTime(28, t + 0.44);
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(175, t + 0.02);
      sg.gain.setValueAtTime(0.0006, t + 0.02);
      sg.gain.linearRampToValueAtTime(0.16 * v * sc, t + 0.055);
      sg.gain.exponentialRampToValueAtTime(0.0004, t + 0.46);
      sub.connect(lp); lp.connect(sg); sg.connect(getMasterBus(ac));
      registerVoice(sub, [lp, sg], 850);
      sub.start(t + 0.02); sub.stop(t + 0.50);
    }
    // 5 粒错落立体声余烬爆裂微粒（模拟炙热火星噼啪尾声）
    const sparks = [
      [0.065, 0.036, 3600, 1750, -0.22, 0.052],
      [0.125, 0.028, 4800, 2300,  0.24, 0.044],
      [0.195, 0.032, 3100, 1450, -0.14, 0.038],
      [0.270, 0.024, 5200, 2600,  0.18, 0.032],
      [0.345, 0.030, 2700, 1200, -0.08, 0.026],
    ];
    for (const [d, dur, f0, f1, pan, vol] of sparks) {
      noiseBurst(ac, ac.destination, t + d, {
        dur, vol: vol * v * sc, filterType: 'bandpass',
        freqStart: f0, freqEnd: f1, q: 2.6, attack: 0.002, pan,
      });
    }
  } catch (e) {}
}

/** 四大学派专属施法声效（火系爆裂烈焰 / 水系冰晶圣泉 / 气系雷霆电弧 / 土系巨岩共鸣 / 圣光天钟；含深潜次低音、余烬噼啪与圣钟泛音尾音，AudioContext 挂起时静默安全） */
export function playSpellSchoolSfx(school = 'air', spellKey = '') {
  if (mutedFlag || tabSuspended) return false;
  let ac = null;
  try { ac = ensureAC(); } catch (e) { return false; }
  if (!ac || ac.state !== 'running') return false;
  const v = masterVol * sfxVol;
  if (v <= 0.005) return false;
  if (!_allowSfxKey('spell:' + school + ':' + (spellKey || ''), 65)) return false;
  try {
    const t = safeTime(ac);
    const subGlide = (f0, f1, dur, vol, delay = 0) => {
      if (!canSpawnVoice()) return;
      const sd = safeDur(dur, 0.03);
      const sv = safeGain(vol * v, 0.0005, 1.0);
      const st = safeTime(ac, delay);
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(safeFreq(f0, 90), st);
      osc.frequency.exponentialRampToValueAtTime(Math.max(24, safeFreq(f1, 40)), st + sd);
      g.gain.setValueAtTime(0.0005, st);
      g.gain.linearRampToValueAtTime(sv, st + Math.min(0.024, sd * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0004, st + sd);
      osc.connect(g); g.connect(getMasterBus(ac));
      const cleanup = registerVoice(osc, [g], Math.max(400, Math.round((Math.max(0, delay) + sd + 0.35) * 1000)));
      try { osc.start(st); osc.stop(st + sd + 0.04); } catch (e) { cleanup(); }
    };

    if (school === 'fire') {
      // 火系：炙热次低音爆燃 + 火焰气浪 + 烈焰铜管和声微光 + 深潜余烬噼啪尾音
      subGlide(98, 40, 0.42, 0.20, 0);
      noiseBurst(ac, ac.destination, t, {
        dur: 0.30, vol: 0.105 * v, filterType: 'bandpass',
        freqStart: 1450, freqEnd: 340, q: 1.2, attack: 0.016, pan: -0.10,
      });
      softNote(110, 0.38, 0.15, 'sawtooth', 0, 560, -0.12);
      softNote(196, 0.32, 0.125, 'sawtooth', 0.045, 980, 0.12);
      softNote(349.23, 0.28, 0.09, 'triangle', 0.095, 1750, -0.08);
      softNote(698.46, 0.26, 0.045, 'sine', 0.12, 2900, 0.16);
      softNote(880.0, 0.24, 0.036, 'sine', 0.15, 3400, -0.16);
      playFireEmberTail(ac, t, v, spellKey === 'inferno' ? 1.15 : 0.95);
    } else if (school === 'water' || school === 'holy') {
      // 水系/圣光：柔和深水共鸣垫音 + 圣泉竖琴 / 寒冰晶铃 + 圣光天使钟声泛音尾音
      const isHoly = (school === 'holy' || spellKey === 'heal' || spellKey === 'bless' || spellKey === 'prayer' || spellKey === 'resurrect');
      subGlide(isHoly ? 130.81 : 146.83, isHoly ? 98.0 : 82.41, 0.46, 0.11, 0);
      noiseBurst(ac, ac.destination, t, {
        dur: 0.22, vol: (isHoly ? 0.042 : 0.072) * v, filterType: 'bandpass',
        freqStart: isHoly ? 2400 : 3800, freqEnd: isHoly ? 1300 : 1650, q: 2.2, attack: 0.025, pan: 0.08,
      });
      const notes = isHoly
        ? [523.25, 659.25, 783.99, 1046.5, 1318.51]
        : [880.0, 1174.66, 1567.98, 1975.53, 1318.51];
      notes.forEach((f, i) => {
        const pan = (i % 2 === 0 ? -1 : 1) * (0.12 + i * 0.03);
        softNote(f, 0.44, 0.082, 'sine', i * 0.042, 3400, pan);
        softNote(f * 2, 0.30, 0.028, 'sine', i * 0.042 + 0.015, 4400, -pan);
      });
      if (isHoly) playHolyBellTail(ac, t, v, spellKey === 'prayer' || spellKey === 'resurrect' ? 1.15 : 0.9);
    } else if (school === 'earth') {
      // 土系：大地沉震次低音 + 巨岩定音鼓轰鸣 + 古老五度泛音共鸣（陨石叠余烬尾音，复活叠圣钟泛音尾音）
      subGlide(66, 30, 0.50, 0.22, 0);
      warDrum(ac, ac.destination, t, 74, 0.14 * v, 0);
      noiseBurst(ac, ac.destination, t + 0.01, {
        dur: 0.32, vol: 0.095 * v, filterType: 'lowpass',
        freqStart: 420, freqEnd: 130, q: 1.0, attack: 0.02,
      });
      softNote(82.41, 0.46, 0.17, 'triangle', 0, 420, -0.10);
      softNote(123.47, 0.42, 0.135, 'triangle', 0.055, 680, 0.10);
      softNote(246.94, 0.38, 0.095, 'sine', 0.11, 1350, -0.06);
      softNote(369.99, 0.36, 0.055, 'sine', 0.15, 2200, 0.14);
      if (spellKey === 'meteor') playFireEmberTail(ac, t + 0.04, v, 1.1);
      if (spellKey === 'resurrect') playHolyBellTail(ac, t + 0.03, v, 1.15);
    } else {
      // 气系：次低雷鸣托底 + 疾风破空噪波 + 高频电弧闪耀泛音
      subGlide(118, 48, 0.28, 0.14, 0.01);
      noiseBurst(ac, ac.destination, t, {
        dur: 0.18, vol: 0.088 * v, filterType: 'bandpass',
        freqStart: 3600, freqEnd: 1150, q: 1.9, attack: 0.006, pan: -0.14,
      });
      softNote(1396.91, 0.16, 0.088, 'sawtooth', 0, 3500, -0.16);
      softNote(1046.5, 0.20, 0.084, 'triangle', 0.036, 2900, 0.14);
      softNote(1760.0, 0.24, 0.072, 'sine', 0.072, 4000, -0.10);
      softNote(2349.32, 0.26, 0.044, 'sine', 0.105, 4600, 0.18);
    }
    return true;
  } catch (e) {
    return false;
  }
}

/** 商业级全 16 兵种分层战斗拟音（圣光合唱剑鸣 / 巨龙深渊火吼 / 铁骑雷鸣马蹄 / 十字军重钢双斩 / 弓弦破空 / 狮鹫鹰唳振翅 / 幽魂回响） */
export function playUnitAttackSfx(unitType, shoot = false) {
  if (mutedFlag || tabSuspended) return;
  const ac = ensureAC();
  if (!ac || ac.state !== 'running') return;
  const v = masterVol * sfxVol;
  if (v <= 0.005) return;
  if (!_allowSfxKey('unit:' + (unitType || 'default') + ':' + (shoot ? 1 : 0), 50)) return;

  try {
    const t = safeTime(ac);
    const sweepTone = (f0, f1, dur, vol, type = 'triangle', delay = 0, filterType = 'lowpass', filtHz = 1800, pan = 0) => {
      if (!canSpawnVoice()) return;
      const sd = safeDur(dur, 0.025);
      const sv = safeGain(vol * v, 0.0005, 1.0);
      const st = safeTime(ac, delay);
      const osc = ac.createOscillator();
      const filt = ac.createBiquadFilter();
      const g = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeFreq(f0, 220), st);
      osc.frequency.exponentialRampToValueAtTime(Math.max(28, safeFreq(f1, 110)), st + sd);
      filt.type = filterType;
      filt.frequency.setValueAtTime(safeFreq(filtHz, 1800), st);
      if (filterType === 'bandpass') filt.Q.setValueAtTime(2.0, st);
      g.gain.setValueAtTime(0.0005, st);
      g.gain.linearRampToValueAtTime(sv, st + Math.min(0.015, sd * 0.3));
      g.gain.exponentialRampToValueAtTime(0.0005, st + sd);
      osc.connect(filt); filt.connect(g);
      const p = connectWithPan(ac, g, ac.destination, Number.isFinite(pan) ? pan : 0);
      const cleanup = registerVoice(osc, [filt, g, p], Math.max(400, Math.round((Math.max(0, delay) + sd + 0.35) * 1000)));
      try { osc.start(st); osc.stop(st + sd + 0.04); } catch (e) { cleanup(); }
    };

    if (shoot || unitType === 'archer' || unitType === 'archer2') {
      const elite = unitType === 'archer2';
      // 紧绷弓弦拨弹 + 羽箭破空气流啸音（神射手叠加清亮高频穿甲尾音）
      sweepTone(elite ? 285 : 235, elite ? 145 : 128, 0.095, elite ? 0.13 : 0.11, 'triangle', 0, 'lowpass', 1100);
      noiseBurst(ac, ac.destination, t + 0.012, {
        dur: elite ? 0.13 : 0.10, vol: (elite ? 0.10 : 0.08) * v,
        filterType: 'bandpass', freqStart: elite ? 3400 : 2600, freqEnd: elite ? 1350 : 980, q: 1.8, attack: 0.006,
      });
      if (elite) {
        softNote(1568, 0.09, 0.048, 'sine', 0.025, 3600, 0.12);
      } else {
        softNote(980, 0.07, 0.042, 'sine', 0.028, 2600, -0.08);
      }
      return;
    }

    switch (unitType) {
      case 'pikeman': {
        // 枪兵：木杆破风突刺 + 铁矛尖脆鸣
        noiseBurst(ac, ac.destination, t, { dur: 0.09, vol: 0.075 * v, filterType: 'bandpass', freqStart: 780, freqEnd: 320, q: 1.3 });
        softNote(1160, 0.11, 0.068, 'sine', 0.018, 3000);
        softNote(1740, 0.12, 0.045, 'triangle', 0.026, 3200);
        break;
      }
      case 'pikeman2': {
        // 精锐枪兵（戟兵）：重型长戟横扫风压 + 厚重合金劈斩共鸣
        noiseBurst(ac, ac.destination, t, { dur: 0.12, vol: 0.095 * v, filterType: 'bandpass', freqStart: 620, freqEnd: 240, q: 1.2 });
        sweepTone(180, 88, 0.11, 0.10, 'triangle', 0.01, 'lowpass', 520);
        softNote(880, 0.15, 0.075, 'triangle', 0.02, 2600);
        softNote(1480, 0.18, 0.058, 'sine', 0.03, 3400);
        softNote(2220, 0.14, 0.038, 'sine', 0.036, 3800);
        break;
      }
      case 'swordsman': {
        // 剑士：长剑疾挥气刃 + 精钢清脆交锋
        noiseBurst(ac, ac.destination, t, { dur: 0.085, vol: 0.08 * v, filterType: 'bandpass', freqStart: 1900, freqEnd: 740, q: 1.5 });
        softNote(1320, 0.13, 0.072, 'sine', 0.015, 3200);
        softNote(2010, 0.16, 0.052, 'triangle', 0.022, 3500);
        break;
      }
      case 'swordsman2': {
        // 十字军：厚重阔剑双连斩（双重重钢铿锵 + 钝击低频）
        noiseBurst(ac, ac.destination, t, { dur: 0.09, vol: 0.095 * v, filterType: 'bandpass', freqStart: 1750, freqEnd: 620, q: 1.4 });
        sweepTone(165, 76, 0.10, 0.11, 'triangle', 0, 'lowpass', 480);
        softNote(980, 0.14, 0.082, 'triangle', 0.012, 2900, -0.14);
        softNote(1620, 0.17, 0.064, 'sine', 0.018, 3600, -0.14);
        // 第二记十字重钢回斩
        noiseBurst(ac, ac.destination, t + 0.105, { dur: 0.095, vol: 0.09 * v, filterType: 'bandpass', freqStart: 2050, freqEnd: 760, q: 1.5 });
        softNote(1140, 0.15, 0.080, 'triangle', 0.11, 3100, 0.16);
        softNote(1860, 0.19, 0.062, 'sine', 0.116, 3800, 0.16);
        break;
      }
      case 'griffin':
      case 'griffin2': {
        // 狮鹫 / 皇家狮鹫：高亢鹰唳滑音 + 宽大双翼振风呼啸
        const royal = unitType === 'griffin2';
        noiseBurst(ac, ac.destination, t, { dur: 0.22, vol: (royal ? 0.12 : 0.095) * v, filterType: 'bandpass', freqStart: 540, freqEnd: 170, q: 1.1, attack: 0.025 });
        if (canSpawnVoice()) {
          const osc = ac.createOscillator(), filt = ac.createBiquadFilter(), g = ac.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(royal ? 1420 : 1280, t + 0.02);
          osc.frequency.exponentialRampToValueAtTime(royal ? 2420 : 2150, t + 0.095);
          osc.frequency.exponentialRampToValueAtTime(royal ? 1060 : 960, t + 0.26);
          filt.type = 'bandpass'; filt.frequency.setValueAtTime(royal ? 1820 : 1600, t); filt.Q.setValueAtTime(2.3, t);
          g.gain.setValueAtTime(0.0006, t + 0.02);
          g.gain.linearRampToValueAtTime((royal ? 0.105 : 0.088) * v, t + 0.045);
          g.gain.exponentialRampToValueAtTime(0.0005, t + 0.27);
          osc.connect(filt); filt.connect(g); const p = connectWithPan(ac, g, ac.destination, 0.10);
          registerVoice(osc, [filt, g, p], 650);
          osc.start(t + 0.02); osc.stop(t + 0.29);
        }
        if (royal) {
          noiseBurst(ac, ac.destination, t + 0.12, { dur: 0.16, vol: 0.085 * v, filterType: 'bandpass', freqStart: 640, freqEnd: 210, q: 1.2 });
          softNote(2120, 0.14, 0.042, 'sine', 0.06, 3600, -0.12);
        }
        break;
      }
      case 'champion':
      case 'champion2': {
        // 骑士 / 精英骑士：雷鸣三连战马铁蹄 + 重型骑枪破甲撞击（圣骑叠加荣耀铜鸣）
        const elite = unitType === 'champion2';
        [0, 0.058, 0.112].forEach((dt, idx) => {
          sweepTone(108 - idx * 6, 48, 0.07, 0.12 + idx * 0.02, 'sine', dt, 'lowpass', 320, (idx - 1) * 0.14);
          noiseBurst(ac, ac.destination, t + dt, { dur: 0.045, vol: 0.07 * v, filterType: 'lowpass', freqStart: 420, freqEnd: 140, q: 0.9 });
        });
        // 骑枪冲锋破甲撞击
        softNote(146.83, 0.20, 0.13, 'triangle', 0.12, 680);
        softNote(293.66, 0.24, 0.095, 'sawtooth', 0.135, 1080);
        softNote(1280, 0.14, 0.075, 'sine', 0.14, 3000);
        if (elite) {
          softNote(587.33, 0.28, 0.065, 'triangle', 0.15, 2400, 0.15);
          softNote(880.00, 0.30, 0.055, 'sine', 0.17, 2900, -0.15);
        }
        break;
      }
      case 'angel': {
        // 圣殿天使：天界和声圣咏微光 + 炽焰圣剑晶鸣斩击
        noiseBurst(ac, ac.destination, t, { dur: 0.24, vol: 0.075 * v, filterType: 'bandpass', freqStart: 2400, freqEnd: 1100, q: 1.4, attack: 0.03 });
        // 立体声微失谐圣咏和弦（C5-E5-G5-C6）
        [
          [523.25, -0.22, 0],
          [659.25, 0.22, 0.025],
          [783.99, -0.14, 0.05],
          [1046.50, 0.14, 0.075],
        ].forEach(([f, pan, d]) => {
          softNote(f, 0.44, 0.078, 'sine', d, 2900, pan);
          softNote(f * 1.003, 0.42, 0.050, 'triangle', d + 0.008, 2500, -pan);
        });
        // 圣剑炽光金属铃鸣
        softNote(1567.98, 0.28, 0.068, 'sine', 0.03, 3800);
        softNote(2349.32, 0.24, 0.045, 'sine', 0.045, 4200);
        break;
      }
      case 'wolf': {
        // 恶狼：低沉喉音咆哮 + 迅捷利齿咬合双击
        sweepTone(158, 86, 0.19, 0.13, 'sawtooth', 0, 'lowpass', 460);
        sweepTone(112, 68, 0.17, 0.10, 'sawtooth', 0.04, 'lowpass', 360);
        noiseBurst(ac, ac.destination, t + 0.03, { dur: 0.06, vol: 0.10 * v, filterType: 'bandpass', freqStart: 1500, freqEnd: 560, q: 1.6 });
        noiseBurst(ac, ac.destination, t + 0.115, { dur: 0.055, vol: 0.08 * v, filterType: 'bandpass', freqStart: 1700, freqEnd: 680, q: 1.7 });
        break;
      }
      case 'skeleton': {
        // 骷髅兵：空心干脆骸骨连击喀嗒声 + 锈刃刮擦
        [
          [660, 0, -0.10],
          [490, 0.038, 0.10],
          [820, 0.074, -0.06],
        ].forEach(([f, d, pan]) => {
          softNote(f, 0.06, 0.085, 'triangle', d, 1650, pan);
          noiseBurst(ac, ac.destination, t + d, { dur: 0.032, vol: 0.075 * v, filterType: 'bandpass', freqStart: f * 2.1, freqEnd: f, q: 2.8, attack: 0.002, pan });
        });
        break;
      }
      case 'orc': {
        // 兽人：沉闷战吼 + 重型铁斧劈砍钝响
        sweepTone(134, 58, 0.17, 0.15, 'triangle', 0, 'lowpass', 460);
        sweepTone(195, 118, 0.15, 0.10, 'sawtooth', 0.02, 'lowpass', 580);
        noiseBurst(ac, ac.destination, t + 0.025, { dur: 0.12, vol: 0.11 * v, filterType: 'bandpass', freqStart: 480, freqEnd: 165, q: 1.1 });
        break;
      }
      case 'ghost': {
        // 幽灵：阴森空灵共振扫频 + 诡谲摄魂双音拍频
        noiseBurst(ac, ac.destination, t, { dur: 0.34, vol: 0.085 * v, filterType: 'bandpass', freqStart: 980, freqEnd: 310, q: 4.2, attack: 0.04 });
        sweepTone(690, 320, 0.38, 0.088, 'sine', 0.01, 'bandpass', 720, -0.18);
        softNote(740.0, 0.38, 0.062, 'sine', 0.02, 2200, 0.18);
        softNote(783.99, 0.40, 0.055, 'sine', 0.05, 2100, -0.14);
        break;
      }
      case 'dragon': {
        // 黑龙：深渊超低频震地轰鸣 + 爆裂龙息烈焰
        playRichSfx('dragon_breath');
        break;
      }
      default: {
        // 兜底近战钢鸣
        softNote(1180, 0.12, 0.065, 'sine', 0, 2900);
        softNote(1760, 0.14, 0.045, 'triangle', 0.02, 3200);
        break;
      }
    }
  } catch (e) {}
}

export function playUiSfx(kind) {
  if (mutedFlag || tabSuspended || !kind) return false;
  let ac = null;
  try { ac = ensureAC(); } catch (e) { return false; }
  if (!ac || ac.state !== 'running') return false;
  const v = masterVol * sfxVol;
  if (v <= 0.002) return false;
  if (!_allowSfxKey('ui:' + kind, 65)) return false;

  try {
    const t = ac.currentTime;
    switch (kind) {
      case 'build': {
        // 城堡落成：铁砧金属敲击瞬态 + 厚实木石落位 + 暖色中世纪铜管大三和弦
        warDrum(ac, ac.destination, t, 118, 0.13 * v, -0.06);
        noiseBurst(ac, ac.destination, t, {
          dur: 0.055, vol: 0.065 * v, filterType: 'bandpass',
          freqStart: 2600, freqEnd: 1150, q: 2.4, attack: 0.003, pan: -0.08,
        });
        // 铁砧清脆泛音敲鸣
        softNote(1046.5, 0.16, 0.068, 'sine', 0, 3400, -0.10);
        softNote(2093.0, 0.13, 0.042, 'sine', 0.006, 4000, 0.10);
        softNote(1567.98, 0.18, 0.036, 'triangle', 0.014, 3000, 0);
        // 温暖铜管荣耀和弦（D4 - A4 - F#5）
        battleBrass(ac, ac.destination, t + 0.045, 293.66, 0.44, 0.062 * v, -0.16);
        battleBrass(ac, ac.destination, t + 0.085, 440.00, 0.46, 0.056 * v, 0.16);
        softNote(587.33, 0.48, 0.064, 'triangle', 0.125, 2000, 0.06);
        softNote(739.99, 0.52, 0.048, 'sine', 0.155, 2400, -0.06);
        return true;
      }
      case 'equip': {
        // 宝物穿戴：金属搭扣微闪 + 晶莹竖琴琶音铃鸣
        noiseBurst(ac, ac.destination, t, {
          dur: 0.048, vol: 0.050 * v, filterType: 'bandpass',
          freqStart: 3800, freqEnd: 2200, q: 3.2, attack: 0.004, pan: -0.10,
        });
        softNote(1975.53, 0.14, 0.048, 'sine', 0.005, 4200, 0.12);
        const chime = [
          [587.33, -0.18, 0.020],
          [880.00, 0.16, 0.062],
          [1174.66, -0.10, 0.104],
          [1479.98, 0.12, 0.148],
        ];
        for (const [freq, pan, delay] of chime) {
          harpPluck(ac, ac.destination, t + delay, freq, 0.52, 0.082 * v, pan);
        }
        return true;
      }
      case 'recruit': {
        // 招募部队：干脆两拍行军鼓点 + 昂扬号角三连音
        warDrum(ac, ac.destination, t, 106, 0.13 * v, -0.12);
        snareBrush(ac, ac.destination, t + 0.012, 0.046 * v, 0.14);
        warDrum(ac, ac.destination, t + 0.092, 118, 0.11 * v, 0.10);
        snareBrush(ac, ac.destination, t + 0.098, 0.052 * v, -0.12);
        // 清亮集结号角（G4 -> C5 -> D5）
        battleBrass(ac, ac.destination, t + 0.055, 392.00, 0.19, 0.058 * v, -0.08);
        battleBrass(ac, ac.destination, t + 0.145, 523.25, 0.22, 0.062 * v, 0.08);
        softNote(587.33, 0.34, 0.072, 'triangle', 0.225, 2200, 0);
        return true;
      }
      case 'page':
      case 'parchment': {
        // 翻开魔法书 / 百科图鉴 / 取消法术瞄准：轻柔羊皮纸翻页摩挲 + 极轻古籍书脊共鸣
        const isSoft = kind === 'parchment';
        noiseBurst(ac, ac.destination, t, {
          dur: isSoft ? 0.088 : 0.115, vol: (isSoft ? 0.046 : 0.058) * v, filterType: 'bandpass',
          freqStart: isSoft ? 1950 : 2350, freqEnd: isSoft ? 820 : 920, q: 1.55, attack: 0.018, pan: -0.10,
        });
        noiseBurst(ac, ac.destination, t + 0.048, {
          dur: isSoft ? 0.064 : 0.082, vol: (isSoft ? 0.030 : 0.038) * v, filterType: 'bandpass',
          freqStart: 1520, freqEnd: 660, q: 1.35, attack: 0.014, pan: 0.12,
        });
        softNote(isSoft ? 290 : 310, 0.060, 0.020, 'sine', 0.010, 700, 0);
        return true;
      }
      case 'formation':
      case 'tactics_lock': {
        // 战前智能布阵 / 锁定开战：利落甲胄归位金属轻响 + 暖金五度共鸣
        noiseBurst(ac, ac.destination, t, {
          dur: 0.052, vol: 0.042 * v, filterType: 'bandpass',
          freqStart: 2600, freqEnd: 1200, q: 2.1, attack: 0.008, pan: -0.08,
        });
        harpPluck(ac, ac.destination, t + 0.012, 392.00, 0.22, 0.052 * v, -0.06);
        harpPluck(ac, ac.destination, t + 0.072, 587.33, 0.28, 0.058 * v, 0.08);
        return true;
      }
      case 'choice_pick': {
        // 抉择速选确认：柔和羊皮纸微光 + 晶莹双音拨弦（8ms 平滑起音，零爆音）
        harpPluck(ac, ac.destination, t, 523.25, 0.20, 0.056 * v, -0.08);
        harpPluck(ac, ac.destination, t + 0.052, 783.99, 0.26, 0.064 * v, 0.08);
        return true;
      }
      case 'tavern_hire': {
        // 酒馆招将：温暖鲁特竖琴大三和弦 + 昂扬铜管五度集结
        [293.66, 369.99, 440.00].forEach((f, idx) => {
          harpPluck(ac, ac.destination, t + idx * 0.048, f, 0.42, 0.064 * v, (idx - 1) * 0.12);
        });
        battleBrass(ac, ac.destination, t + 0.07, 293.66, 0.36, 0.054 * v, -0.10);
        battleBrass(ac, ac.destination, t + 0.16, 440.00, 0.44, 0.058 * v, 0.10);
        return true;
      }
      case 'seer_claim': {
        // 先知神龛悬赏领奖：空灵圣铃上行琶音 + 柔和高八度星辉余韵
        [440.00, 554.37, 659.25, 880.00, 1108.73].forEach((f, idx) => {
          const pan = ((idx % 2) ? 1 : -1) * 0.12;
          harpPluck(ac, ac.destination, t + idx * 0.058, f, 0.62, 0.062 * v, pan);
          if (idx >= 2) softNote(f * 2, 0.46, 0.022, 'sine', idx * 0.058 + 0.02, 4200, -pan);
        });
        return true;
      }
      case 'turn_ding': {
        // 战场我方回合提示清鸣：柔和古铜五度微铃（低扰动、零尖锐高频）
        softNote(783.99, 0.16, 0.040, 'sine', 0, 2200, -0.06);
        softNote(1174.66, 0.24, 0.044, 'sine', 0.055, 2600, 0.06);
        return true;
      }
      case 'victory': {
        // 交响凯旋号角（D大调定音鼓滚奏 + 荣耀铜管三连音 + 宽阔弦乐竖琴长和弦）
        warDrum(ac, ac.destination, t, 73.42, 0.16 * v, -0.14);
        warDrum(ac, ac.destination, t + 0.11, 110.0, 0.13 * v, 0.12);
        warDrum(ac, ac.destination, t + 0.34, 73.42, 0.20 * v, 0);
        const fanfare = [
          [293.66, 0.00, 0.22, -0.14],
          [369.99, 0.11, 0.22, 0.12],
          [440.00, 0.22, 0.24, -0.08],
          [587.33, 0.34, 0.92, 0.06],
        ];
        for (const [f, d, dur, pan] of fanfare) {
          battleBrass(ac, ac.destination, t + d, f, dur, 0.068 * v, pan);
        }
        // 丰满弦乐 + 竖琴凯旋终结和弦（D4 - F#4 - A4 - D5 - F#5）
        battleString(ac, ac.destination, t + 0.34, 146.83, 1.05, 0.085 * v, { pan: -0.22, bright: 920, attack: 0.06 });
        battleString(ac, ac.destination, t + 0.36, 293.66, 1.02, 0.072 * v, { pan: 0.20, bright: 1250, attack: 0.06 });
        battleString(ac, ac.destination, t + 0.38, 369.99, 0.98, 0.064 * v, { pan: -0.10, bright: 1450, attack: 0.07 });
        [587.33, 739.99, 880.00, 1174.66].forEach((f, idx) => {
          const pan = (idx - 1.5) * 0.14;
          harpPluck(ac, ac.destination, t + 0.36 + idx * 0.048, f, 0.95, 0.072 * v, pan);
          // 柔和上八度星辉泛音（温暖包络，无刺耳高频）
          softNote(f * 2, 0.72, 0.026, 'sine', 0.40 + idx * 0.048, 4100, -pan);
        });
        return true;
      }
      case 'defeat': {
        // 悲壮战败挽歌和弦（低沉闷鼓 + D小调下行铜管 + 忧郁厚重弦乐长音）
        warDrum(ac, ac.destination, t, 65.41, 0.15 * v, 0);
        battleBrass(ac, ac.destination, t + 0.02, 349.23, 0.34, 0.056 * v, -0.14);
        battleBrass(ac, ac.destination, t + 0.24, 329.63, 0.34, 0.052 * v, 0.10);
        battleBrass(ac, ac.destination, t + 0.46, 293.66, 1.05, 0.062 * v, -0.06);
        battleBrass(ac, ac.destination, t + 0.46, 146.83, 1.15, 0.072 * v, 0.14);
        battleString(ac, ac.destination, t + 0.44, 146.83, 1.20, 0.082 * v, { pan: -0.20, bright: 520, attack: 0.09 });
        battleString(ac, ac.destination, t + 0.48, 174.61, 1.16, 0.068 * v, { pan: 0.18, bright: 620, attack: 0.09 });
        battleString(ac, ac.destination, t + 0.50, 220.00, 1.12, 0.060 * v, { pan: 0, bright: 720, attack: 0.09 });
        [349.23, 329.63, 293.66, 220.00].forEach((f, idx) => {
          harpPluck(ac, ac.destination, t + 0.14 + idx * 0.16, f, 0.85, 0.052 * v, (idx - 1.5) * 0.12);
        });
        return true;
      }
      case 'swap': {
        // 战前布阵换位：干脆甲片/石砖滑移 + 轻巧铠甲落定脆鸣
        noiseBurst(ac, ac.destination, t, {
          dur: 0.095, vol: 0.064 * v, filterType: 'bandpass',
          freqStart: 760, freqEnd: 310, q: 1.45, attack: 0.010, pan: -0.10,
        });
        warDrum(ac, ac.destination, t + 0.032, 134, 0.075 * v, 0.06);
        softNote(840.0, 0.085, 0.048, 'triangle', 0.022, 2400, -0.12);
        softNote(1260.0, 0.11, 0.040, 'sine', 0.050, 3400, 0.12);
        return true;
      }
      case 'flank': {
        // 侧翼夹击破敌：利落锋刃破空 + 立体声精钢晶鸣微闪
        noiseBurst(ac, ac.destination, t, {
          dur: 0.082, vol: 0.068 * v, filterType: 'bandpass',
          freqStart: 3250, freqEnd: 1420, q: 2.1, attack: 0.004, pan: -0.14,
        });
        softNote(1480.0, 0.13, 0.058, 'sine', 0.008, 4200, -0.18);
        softNote(2217.46, 0.16, 0.048, 'sine', 0.032, 4600, 0.18);
        softNote(2960.0, 0.14, 0.032, 'triangle', 0.056, 4800, 0);
        return true;
      }
      case 'discover': {
        // 探索发现新疆域：温暖中世纪圆号五度长音 + 晶莹竖琴上升琶音和弦
        battleBrass(ac, ac.destination, t, 261.63, 0.56, 0.058 * v, -0.16);
        battleBrass(ac, ac.destination, t + 0.10, 392.00, 0.74, 0.064 * v, 0.14);
        const notes = [392.00, 523.25, 659.25, 783.99, 1046.50];
        notes.forEach((f, idx) => {
          harpPluck(ac, ac.destination, t + 0.04 + idx * 0.062, f, 0.78, 0.072 * v, (idx - 2) * 0.12);
        });
        return true;
      }
      case 'fire_hit': {
        // 烈焰命中爆燃：次低音冲击波 + 炽焰轰鸣 + 火星噼啪高音爆裂
        if (canSpawnVoice()) {
          const sub = ac.createOscillator(), sg = ac.createGain();
          sub.type = 'sine';
          sub.frequency.setValueAtTime(118, t);
          sub.frequency.exponentialRampToValueAtTime(34, t + 0.28);
          sg.gain.setValueAtTime(0.001, t);
          sg.gain.linearRampToValueAtTime(0.24 * v, t + 0.014);
          sg.gain.exponentialRampToValueAtTime(0.0005, t + 0.30);
          sub.connect(sg); sg.connect(getMasterBus(ac));
          registerVoice(sub, [sg], 700);
          sub.start(t); sub.stop(t + 0.33);
        }
        noiseBurst(ac, ac.destination, t, {
          dur: 0.28, vol: 0.145 * v, filterType: 'bandpass',
          freqStart: 1650, freqEnd: 290, q: 1.15, attack: 0.010, pan: -0.08,
        });
        noiseBurst(ac, ac.destination, t + 0.045, {
          dur: 0.16, vol: 0.082 * v, filterType: 'highpass',
          freqStart: 3200, freqEnd: 1350, q: 1.0, attack: 0.006, pan: 0.16,
        });
        softNote(146.83, 0.26, 0.11, 'sawtooth', 0, 560, 0.06);
        softNote(220.00, 0.22, 0.075, 'triangle', 0.03, 980, -0.10);
        playFireEmberTail(ac, t + 0.03, v, 0.85);
        return true;
      }
      case 'ice_shatter': {
        // 寒冰碎裂：冰层脆断 + 立体声冰晶玻璃碎片高频叮当回响
        if (canSpawnVoice()) {
          const snap = ac.createOscillator(), spg = ac.createGain();
          snap.type = 'sine';
          snap.frequency.setValueAtTime(240, t);
          snap.frequency.exponentialRampToValueAtTime(72, t + 0.13);
          spg.gain.setValueAtTime(0.0008, t);
          spg.gain.linearRampToValueAtTime(0.14 * v, t + 0.006);
          spg.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
          snap.connect(spg); spg.connect(getMasterBus(ac));
          registerVoice(snap, [spg], 500);
          snap.start(t); snap.stop(t + 0.16);
        }
        noiseBurst(ac, ac.destination, t, {
          dur: 0.12, vol: 0.105 * v, filterType: 'highpass',
          freqStart: 4200, freqEnd: 1850, q: 1.6, attack: 0.003, pan: -0.10,
        });
        const shards = [
          [2637.02, 0.000, 0.24, -0.22],
          [3135.96, 0.022, 0.22, 0.24],
          [3520.00, 0.048, 0.26, -0.14],
          [4186.01, 0.074, 0.20, 0.18],
          [2093.00, 0.036, 0.28, 0.04],
        ];
        for (const [f, d, dur, pan] of shards) {
          softNote(f, dur, 0.048, 'sine', d, 4800, pan);
        }
        return true;
      }
      case 'bolt_crack': {
        // 雷霆霹雳：瞬态高压电弧脆响 + 扫频电鞭 + 低频闷雷尾音
        noiseBurst(ac, ac.destination, t, {
          dur: 0.095, vol: 0.135 * v, filterType: 'bandpass',
          freqStart: 5200, freqEnd: 920, q: 2.4, attack: 0.002, pan: -0.12,
        });
        if (canSpawnVoice()) {
          const arc = ac.createOscillator(), af = ac.createBiquadFilter(), ag = ac.createGain();
          arc.type = 'sawtooth';
          arc.frequency.setValueAtTime(2400, t);
          arc.frequency.exponentialRampToValueAtTime(270, t + 0.13);
          af.type = 'bandpass';
          af.frequency.setValueAtTime(1950, t);
          af.Q.setValueAtTime(1.8, t);
          ag.gain.setValueAtTime(0.0008, t);
          ag.gain.linearRampToValueAtTime(0.115 * v, t + 0.005);
          ag.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
          arc.connect(af); af.connect(ag);
          const p = connectWithPan(ac, ag, ac.destination, 0.12);
          registerVoice(arc, [af, ag, p], 500);
          arc.start(t); arc.stop(t + 0.16);
        }
        noiseBurst(ac, ac.destination, t + 0.046, {
          dur: 0.085, vol: 0.085 * v, filterType: 'bandpass',
          freqStart: 3600, freqEnd: 1100, q: 2.0, attack: 0.003, pan: 0.18,
        });
        warDrum(ac, ac.destination, t + 0.024, 68, 0.16 * v, 0);
        return true;
      }
      case 'holy_bell': {
        // 圣殿天钟：圣洁铜钟主音与泛音微失谐共鸣 + 清辉竖琴三连音
        const partials = [
          [523.25, 0.85, 0.082, -0.14],
          [783.99, 0.72, 0.062, 0.14],
          [1046.50, 0.68, 0.068, -0.08],
          [1567.98, 0.56, 0.044, 0.12],
          [2093.00, 0.44, 0.030, 0],
        ];
        for (const [f, dur, vol, pan] of partials) {
          softNote(f, dur, vol, 'sine', 0, 3800, pan);
          softNote(f * 1.0028, dur * 0.92, vol * 0.55, 'sine', 0.008, 3400, -pan);
        }
        [523.25, 783.99, 1046.50].forEach((f, idx) => {
          harpPluck(ac, ac.destination, t + 0.035 + idx * 0.055, f, 0.72, 0.068 * v, (idx - 1) * 0.14);
        });
        playHolyBellTail(ac, t + 0.04, v, 0.95);
        return true;
      }
      case 'siege_horn': {
        // 攻城与竞技场史诗战号渐强：双声部低音中世纪铜管五度齐鸣 + 战鼓滚奏托底
        warDrum(ac, ac.destination, t, 73.42, 0.17 * v, -0.12);
        warDrum(ac, ac.destination, t + 0.21, 82.41, 0.14 * v, 0.12);
        noiseBurst(ac, ac.destination, t, {
          dur: 0.17, vol: 0.052 * v, filterType: 'bandpass',
          freqStart: 640, freqEnd: 340, q: 1.5, attack: 0.04,
        });
        battleBrass(ac, ac.destination, t, 146.83, 1.18, 0.082 * v, -0.20);
        battleBrass(ac, ac.destination, t + 0.04, 220.00, 1.12, 0.072 * v, 0.20);
        battleBrass(ac, ac.destination, t + 0.15, 293.66, 0.98, 0.064 * v, 0);
        battleString(ac, ac.destination, t + 0.18, 146.83, 1.05, 0.068 * v, { pan: 0.12, bright: 780, attack: 0.12 });
        return true;
      }
      case 'anvil_forge': {
        // 铁匠铺锻造：重锤砧响 + 暖铜八度余韵 + 精钢高亮泛音与淬火微辉
        warDrum(ac, ac.destination, t, 112, 0.15 * v, -0.06);
        softNote(622.25, 0.36, 0.056, 'triangle', 0.006, 2200, -0.10);
        softNote(1244.51, 0.28, 0.082, 'triangle', 0, 3800, -0.12);
        softNote(1864.66, 0.30, 0.036, 'sine', 0.022, 4200, 0.14);
        softNote(2489.02, 0.26, 0.054, 'sine', 0.004, 4600, 0.12);
        softNote(3520.00, 0.18, 0.030, 'sine', 0.010, 4800, 0);
        softNote(1661.22, 0.22, 0.042, 'triangle', 0.055, 3400, 0.08);
        noiseBurst(ac, ac.destination, t + 0.085, {
          dur: 0.22, vol: 0.072 * v, filterType: 'highpass',
          freqStart: 2900, freqEnd: 920, q: 1.1, attack: 0.018, pan: 0.10,
        });
        return true;
      }
      case 'levelup': {
        // 英雄升级：皇家铜管温暖上行 + 立体声柔和高八度星辉竖琴
        battleBrass(ac, ac.destination, t, 220.00, 0.42, 0.058 * v, -0.14);
        battleBrass(ac, ac.destination, t + 0.07, 329.63, 0.46, 0.062 * v, 0.14);
        battleString(ac, ac.destination, t + 0.14, 440.00, 0.68, 0.064 * v, { pan: 0, bright: 1350, attack: 0.04 });
        [440.00, 554.37, 659.25, 880.00].forEach((f, idx) => {
          const pan = (idx - 1.5) * 0.14;
          harpPluck(ac, ac.destination, t + 0.08 + idx * 0.058, f, 0.62, 0.074 * v, pan);
          softNote(f * 2, 0.48, 0.026, 'sine', 0.12 + idx * 0.058, 4200, -pan);
        });
        return true;
      }
      case 'grail': {
        // 圣杯神殿/天界祈福：宽阔低八度温暖弦乐 + 圣光竖琴与双八度微辉
        battleString(ac, ac.destination, t, 196.00, 1.12, 0.076 * v, { pan: -0.18, bright: 980, attack: 0.07 });
        battleString(ac, ac.destination, t + 0.04, 293.66, 1.08, 0.068 * v, { pan: 0.18, bright: 1220, attack: 0.07 });
        [392.00, 493.88, 587.33, 783.99, 1174.66].forEach((f, idx) => {
          const pan = ((idx % 2) ? 1 : -1) * 0.15;
          harpPluck(ac, ac.destination, t + 0.04 + idx * 0.085, f, 0.92, 0.072 * v, pan);
          softNote(f * 2, 0.66, 0.025, 'sine', 0.08 + idx * 0.085, 4300, -pan);
        });
        return true;
      }
      case 'coin_trade': {
        // 皇家市场金币成交：皮袋轻摩 + 清脆四连金铃叠落
        noiseBurst(ac, ac.destination, t, {
          dur: 0.045, vol: 0.042 * v, filterType: 'bandpass',
          freqStart: 2100, freqEnd: 1150, q: 1.6, attack: 0.005, pan: -0.08,
        });
        const clinks = [
          [1760.00, 0.000, 0.13, -0.14],
          [2349.32, 0.032, 0.15, 0.14],
          [2637.02, 0.066, 0.16, -0.08],
          [3135.96, 0.100, 0.18, 0.12],
        ];
        for (const [f, d, dur, pan] of clinks) {
          softNote(f, dur, 0.058, 'sine', d, 4400, pan);
        }
        return true;
      }
      case 'scroll_open': {
        // 典籍/卷轴展开：两段羊皮纸舒展摩挲 + 木轴低鸣 + 轻灵微辉
        noiseBurst(ac, ac.destination, t, {
          dur: 0.13, vol: 0.062 * v, filterType: 'bandpass',
          freqStart: 1850, freqEnd: 720, q: 1.45, attack: 0.022, pan: -0.14,
        });
        noiseBurst(ac, ac.destination, t + 0.062, {
          dur: 0.09, vol: 0.042 * v, filterType: 'bandpass',
          freqStart: 2600, freqEnd: 1180, q: 1.6, attack: 0.015, pan: 0.14,
        });
        softNote(349.23, 0.09, 0.028, 'triangle', 0.015, 880, 0);
        softNote(1046.50, 0.16, 0.030, 'sine', 0.048, 3200, 0.08);
        return true;
      }
      case 'compass_chime': {
        // 罗盘定位跃迁：黄铜指针轻扣 + 晶莹五度导航竖琴双音
        noiseBurst(ac, ac.destination, t, {
          dur: 0.026, vol: 0.048 * v, filterType: 'bandpass',
          freqStart: 4200, freqEnd: 2400, q: 2.8, attack: 0.002, pan: -0.06,
        });
        harpPluck(ac, ac.destination, t + 0.012, 783.99, 0.42, 0.078 * v, -0.14);
        harpPluck(ac, ac.destination, t + 0.076, 1174.66, 0.54, 0.086 * v, 0.14);
        return true;
      }
      case 'camp_chime': {
        // Wave 27: 营地休整/唤醒暖灯清鸣（柔和木质轻叩 + 温暖五度摇篮竖琴泛音）
        noiseBurst(ac, ac.destination, t, {
          dur: 0.022, vol: 0.032 * v, filterType: 'bandpass',
          freqStart: 1650, freqEnd: 920, q: 2.2, attack: 0.003, pan: 0,
        });
        harpPluck(ac, ac.destination, t + 0.010, 392.00, 0.52, 0.064 * v, -0.12);
        harpPluck(ac, ac.destination, t + 0.095, 587.33, 0.62, 0.068 * v, 0.12);
        softNote(783.99, 0.48, 0.020, 'sine', 0.11, 2400, 0.04);
        return true;
      }
      case 'dawn_harp':
      case 'dawn_week': {
        // 新周天象破晓竖琴琶音：温暖弦乐晨曦铺底 + D 大九和弦立体声竖琴琶音
        battleString(ac, ac.destination, t, 293.66, 1.05, 0.044 * v, { pan: -0.16, bright: 960, attack: 0.14 });
        battleString(ac, ac.destination, t + 0.05, 440.00, 1.00, 0.036 * v, { pan: 0.16, bright: 1200, attack: 0.14 });
        const dawnNotes = [293.66, 369.99, 440.00, 554.37, 587.33, 739.99, 880.00];
        dawnNotes.forEach((f, idx) => {
          const pan = ((idx % 2) ? 1 : -1) * Math.min(0.24, 0.06 + idx * 0.028);
          harpPluck(ac, ac.destination, t + idx * 0.068, f, 0.86, (0.060 - idx * 0.003) * v, pan);
        });
        softNote(1174.66, 0.68, 0.026, 'sine', 0.44, 3200, 0.08);
        return true;
      }
      case 'royal_horn':
      case 'royal_victory': {
        // 战役/演武凯旋皇家铜管礼赞：定音鼓托底 + 双声部中世纪圆号五度齐鸣 + 宽阔弦乐与金色竖琴收束
        warDrum(ac, ac.destination, t, 73.42, 0.17 * v, -0.14);
        warDrum(ac, ac.destination, t + 0.16, 110.0, 0.13 * v, 0.12);
        warDrum(ac, ac.destination, t + 0.42, 73.42, 0.20 * v, 0);
        battleBrass(ac, ac.destination, t + 0.00, 146.83, 0.46, 0.060 * v, -0.22);
        battleBrass(ac, ac.destination, t + 0.02, 220.00, 0.44, 0.054 * v, 0.22);
        battleBrass(ac, ac.destination, t + 0.18, 293.66, 0.42, 0.064 * v, -0.14);
        battleBrass(ac, ac.destination, t + 0.22, 440.00, 0.40, 0.056 * v, 0.14);
        battleBrass(ac, ac.destination, t + 0.42, 369.99, 1.08, 0.062 * v, -0.16);
        battleBrass(ac, ac.destination, t + 0.42, 587.33, 1.12, 0.068 * v, 0.16);
        battleString(ac, ac.destination, t + 0.40, 146.83, 1.16, 0.076 * v, { pan: -0.20, bright: 940, attack: 0.08 });
        battleString(ac, ac.destination, t + 0.42, 293.66, 1.12, 0.066 * v, { pan: 0.20, bright: 1280, attack: 0.08 });
        [587.33, 739.99, 880.00, 1174.66].forEach((f, idx) => {
          const pan = (idx - 1.5) * 0.15;
          harpPluck(ac, ac.destination, t + 0.44 + idx * 0.052, f, 0.96, 0.068 * v, pan);
          softNote(f * 2, 0.72, 0.024, 'sine', 0.48 + idx * 0.052, 3800, -pan);
        });
        return true;
      }
      default:
        return false;
    }
  } catch (e) {
    return false;
  }
}
