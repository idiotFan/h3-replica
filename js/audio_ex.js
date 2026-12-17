// ================= 扩展动态音频系统（音量独立控制 + 战斗鼓乐 + 城堡竖琴 + UI 微音效） =================
// 设计原则：温柔耐听的中世纪器乐质感（滤波三角波/正弦波+柔和包络），绝不做刺耳方波

let ctxRef = null;
let mutedFlag = false;
let masterVol = Number(localStorage.getItem('homm_vol_master') ?? 0.85);
let bgmVol    = Number(localStorage.getItem('homm_vol_bgm') ?? 0.7);
let sfxVol    = Number(localStorage.getItem('homm_vol_sfx') ?? 0.85);

let battleTimer = null;
let battleGain = null;
let battleStep = 0;

let castleTimer = null;
let castleGain = null;
let castleStep = 0;

let ambientSrc = null;
let ambientGain = null;
let ambientLfo = null;
let ambientWildlifeTimer = null;
let mapNightFactor = 0;

export function setMapNightFactor(v) {
  mapNightFactor = Math.max(0, Math.min(1, Number(v) || 0));
}

export function bindAudioContext(ac) { ctxRef = ac; }
export function setExMuted(m) {
  mutedFlag = !!m;
  if (mutedFlag) { stopBattleMusic(); stopCastleMusic(); stopMapAmbience(); }
}

export function getVolumes() {
  return { master: masterVol, bgm: bgmVol, sfx: sfxVol };
}
export function setVolumes({ master, bgm, sfx } = {}) {
  if (typeof master === 'number') { masterVol = Math.max(0, Math.min(1, master)); localStorage.setItem('homm_vol_master', String(masterVol)); }
  if (typeof bgm === 'number')    { bgmVol = Math.max(0, Math.min(1, bgm));       localStorage.setItem('homm_vol_bgm', String(bgmVol)); }
  if (typeof sfx === 'number')    { sfxVol = Math.max(0, Math.min(1, sfx));       localStorage.setItem('homm_vol_sfx', String(sfxVol)); }
  if (battleGain && ctxRef) {
    battleGain.gain.setTargetAtTime(0.22 * masterVol * bgmVol, ctxRef.currentTime, 0.08);
  }
  if (castleGain && ctxRef) {
    castleGain.gain.setTargetAtTime(0.11 * masterVol * bgmVol, ctxRef.currentTime, 0.08);
  }
  if (ambientGain && ctxRef) {
    ambientGain.gain.setTargetAtTime(0.032 * masterVol * bgmVol, ctxRef.currentTime, 0.12);
  }
}
export function effectiveBgmGain(base = 0.35) { return mutedFlag ? 0 : base * masterVol * bgmVol; }
export function effectiveSfxGain(base = 0.50) { return mutedFlag ? 0 : base * masterVol * sfxVol; }

function ensureAC() {
  if (!ctxRef) {
    try { ctxRef = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  }
  if (ctxRef.state === 'suspended') ctxRef.resume().catch(() => {});
  return ctxRef;
}

// 柔和单音（带低通滤波，偏竖琴/管弦质感）
function softNote(freq, dur, vol = 0.12, type = 'triangle', delay = 0, filterHz = 1600) {
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac) return;
  const v = vol * masterVol * sfxVol;
  if (v <= 0.001) return;
  const t = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(filterHz, t);
  filt.frequency.exponentialRampToValueAtTime(Math.max(220, filterHz * 0.35), t + dur);
  g.gain.setValueAtTime(0.0005, t);
  g.gain.linearRampToValueAtTime(v, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
  osc.connect(filt); filt.connect(g); g.connect(ac.destination);
  osc.start(t); osc.stop(t + dur + 0.04);
}

// 低沉战鼓打击（用于战斗背景与开战号角）
function warDrum(ac, dest, t, pitch = 92, vol = 0.24) {
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(pitch * 1.45, t);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.55, t + 0.16);
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
  osc.connect(g); g.connect(dest);
  osc.start(t); osc.stop(t + 0.26);
}

// 中世纪管弦小调拨弦（战斗紧张律动）
function battleString(ac, dest, t, freq, dur = 0.28, vol = 0.09) {
  const osc = ac.createOscillator();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, t);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(1100, t);
  filt.frequency.exponentialRampToValueAtTime(360, t + dur);
  g.gain.setValueAtTime(0.001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(filt); filt.connect(g); g.connect(dest);
  osc.start(t); osc.stop(t + dur + 0.03);
}

/** 启动动态中世纪战斗鼓乐（D小调英雄史诗节拍） */
export function startBattleMusic(isBoss = false) {
  stopBattleMusic();
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac || ac.state === 'suspended') return;
  battleGain = ac.createGain();
  battleGain.gain.setValueAtTime(0.001, ac.currentTime);
  battleGain.gain.linearRampToValueAtTime(0.22 * masterVol * bgmVol, ac.currentTime + 0.6);
  battleGain.connect(ac.destination);
  battleStep = 0;

  // D Dorian / D Minor 史诗低音进行
  const bassSeq = isBoss
    ? [146.83, 146.83, 130.81, 146.83, 174.61, 164.81, 130.81, 110.00]
    : [146.83, 146.83, 164.81, 174.61, 146.83, 130.81, 110.00, 130.81];
  const melodySeq = isBoss
    ? [293.66, 0, 349.23, 329.63, 293.66, 0, 261.63, 220.00, 293.66, 0, 440.00, 392.00, 349.23, 329.63, 293.66, 0]
    : [293.66, 0, 329.63, 349.23, 440.00, 0, 349.23, 329.63, 293.66, 0, 261.63, 293.66, 329.63, 0, 220.00, 0];

  const stepMs = isBoss ? 255 : 290;
  battleTimer = setInterval(() => {
    if (mutedFlag || !ctxRef || !battleGain || ctxRef.state !== 'running') return;
    const t = ctxRef.currentTime + 0.02;
    const s = battleStep++;
    // 1/8 拍定音鼓节奏
    if (s % 4 === 0) warDrum(ctxRef, battleGain, t, isBoss ? 78 : 88, 0.30);
    else if (s % 4 === 2) warDrum(ctxRef, battleGain, t, 108, 0.16);
    else if (isBoss && s % 4 === 3) warDrum(ctxRef, battleGain, t, 96, 0.12);
    // 弦乐低音
    if (s % 2 === 0) {
      const bf = bassSeq[Math.floor(s / 2) % bassSeq.length];
      battleString(ctxRef, battleGain, t, bf, 0.45, 0.11);
    }
    // 主题旋律
    const mf = melodySeq[s % melodySeq.length];
    if (mf > 0) battleString(ctxRef, battleGain, t, mf, 0.38, 0.075);
  }, stepMs);
}

export function stopBattleMusic() {
  if (battleTimer) { clearInterval(battleTimer); battleTimer = null; }
  if (battleGain && ctxRef) {
    const g = battleGain;
    battleGain = null;
    try {
      const t = ctxRef.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0005, t + 0.25);
      setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 300);
    } catch (e) {}
  }
}

/** 城堡殿堂柔和竖琴琶音（致敬经典 H3 城堡城镇曲，进城柔和奏响、离城平滑淡出） */
function harpPluck(ac, dest, t, freq, dur = 1.15, vol = 0.24) {
  const osc = ac.createOscillator();
  const osc2 = ac.createOscillator();
  const filt = ac.createBiquadFilter();
  const g = ac.createGain();
  osc.type = 'triangle';
  osc2.type = 'sine';
  osc.frequency.setValueAtTime(freq, t);
  osc2.frequency.setValueAtTime(freq * 2, t);
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(1650, t);
  filt.frequency.exponentialRampToValueAtTime(480, t + dur);
  g.gain.setValueAtTime(0.0008, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.018);
  g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
  const g2 = ac.createGain();
  g2.gain.setValueAtTime(0.18, t);
  osc.connect(filt);
  osc2.connect(g2); g2.connect(filt);
  filt.connect(g); g.connect(dest);
  osc.start(t); osc2.start(t);
  osc.stop(t + dur + 0.05); osc2.stop(t + dur + 0.05);
}

export function startCastleMusic() {
  stopCastleMusic();
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac || ac.state === 'suspended') return;
  castleGain = ac.createGain();
  castleGain.gain.setValueAtTime(0.0008, ac.currentTime);
  castleGain.gain.linearRampToValueAtTime(0.11 * masterVol * bgmVol, ac.currentTime + 0.65);
  castleGain.connect(ac.destination);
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
    const t = ctxRef.currentTime + 0.02;
    const s = castleStep++;
    const f = arp[s % arp.length];
    harpPluck(ctxRef, castleGain, t, f, 1.35, s % 6 === 0 ? 0.28 : 0.18);
    if (s % 6 === 0) {
      harpPluck(ctxRef, castleGain, t, f * 0.5, 1.9, 0.22);
    }
  }, 470);
}

export function stopCastleMusic() {
  if (castleTimer) { clearInterval(castleTimer); castleTimer = null; }
  if (castleGain && ctxRef) {
    const g = castleGain;
    castleGain = null;
    try {
      const t = ctxRef.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0004, t + 0.24);
      setTimeout(() => { try { g.disconnect(); } catch (e) {} }, 280);
    } catch (e) {}
  }
}

/** 大地图轻柔海岸微风与远潮环境音（柔和滤波粉噪 + 慢速潮汐起伏，不喧宾夺主） */
export function startMapAmbience() {
  if (mutedFlag || ambientSrc) return;
  const ac = ensureAC();
  if (!ac || ac.state === 'suspended') return;
  try {
    const len = ac.sampleRate * 3;
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    // 软化粉噪模拟海风微澜
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.950 * b2 + w * 0.048;
      data[i] = (b0 + b1 + b2) * 0.45;
    }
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
    g.connect(ac.destination);
    src.start();
    lfo.start();
    ambientSrc = src;
    ambientGain = g;
    ambientLfo = lfo;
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
            const osc = ctxRef.createOscillator();
            const cg = ctxRef.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(3450 + Math.random() * 220, t0 + ci * 0.09);
            cg.gain.setValueAtTime(0.0002, t0 + ci * 0.09);
            cg.gain.linearRampToValueAtTime(0.011 * volScale, t0 + ci * 0.09 + 0.018);
            cg.gain.exponentialRampToValueAtTime(0.0002, t0 + ci * 0.09 + 0.065);
            osc.connect(cg); cg.connect(ctxRef.destination);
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
  if (ambientWildlifeTimer) { clearInterval(ambientWildlifeTimer); ambientWildlifeTimer = null; }
  if (!ambientSrc && !ambientGain) return;
  const src = ambientSrc, g = ambientGain, lfo = ambientLfo;
  ambientSrc = null; ambientGain = null; ambientLfo = null;
  try {
    if (g && ctxRef) {
      const t = ctxRef.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(g.gain.value, t);
      g.gain.linearRampToValueAtTime(0.0001, t + 0.3);
    }
    setTimeout(() => {
      try { src?.stop(); src?.disconnect(); } catch (e) {}
      try { lfo?.stop(); lfo?.disconnect(); } catch (e) {}
      try { g?.disconnect(); } catch (e) {}
    }, 340);
  } catch (e) {}
}

/** 丰富情境音效（建筑锤击/金币叮当/新周号角/成就解锁/宝箱开启/圣杯） */
export function playRichSfx(kind) {
  if (mutedFlag) return;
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
    case 'week': // 新一周号角 + 竖琴琶音
      [293.66, 369.99, 440.00, 587.33].forEach((f, i) => softNote(f, 0.55, 0.11, 'triangle', i * 0.09, 1400));
      break;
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
    case 'dragon_breath': // 黑龙吐息低吼
      softNote(110, 0.45, 0.22, 'sawtooth', 0, 480);
      softNote(82, 0.55, 0.20, 'sawtooth', 0.10, 360);
      break;
    case 'grail': // 掘出圣杯神圣天籁
      [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => softNote(f, 0.9, 0.11, 'sine', i * 0.1, 3000));
      break;
    case 'ui_tab': // 轻柔羊皮纸/木琴翻页微音效
      softNote(660, 0.06, 0.045, 'triangle', 0, 1900);
      break;
    case 'upgrade_all': // 全军一键精锐进阶荣耀和弦
      [293.66, 440, 587.33, 739.99, 880].forEach((f, i) => softNote(f, 0.55, 0.12, 'triangle', i * 0.065, 2200));
      break;
    case 'victory_fanfare': // 凯旋交响号角（D大调荣耀三连音 + 长音和弦）
      [293.66, 369.99, 440.00, 587.33].forEach((f, i) => softNote(f, 0.36, 0.14, 'triangle', i * 0.09, 1900));
      [587.33, 739.99, 880.00, 1174.66].forEach(f => softNote(f, 1.05, 0.10, 'sine', 0.42, 2600));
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
    case 'level_up': // 英雄晋升皇家铜管礼赞
      [329.63, 440.00, 554.37, 659.25, 880.00].forEach((f, i) => softNote(f, 0.48, 0.11, 'triangle', i * 0.068, 2400));
      break;
    case 'relic_equip': // 神器穿戴晶鸣共鸣
      softNote(987.77, 0.16, 0.09, 'sine', 0, 3400);
      softNote(1479.98, 0.28, 0.10, 'sine', 0.065, 3800);
      break;
  }
}

/** 四大学派专属施法声效（火系爆裂烈焰 / 水系冰晶圣泉 / 气系雷霆电弧 / 土系巨岩共鸣） */
export function playSpellSchoolSfx(school = 'air', spellKey = '') {
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac || ac.state === 'suspended') return;
  const v = masterVol * sfxVol;
  if (v <= 0.005) return;
  if (school === 'fire') {
    softNote(110, 0.34, 0.16, 'sawtooth', 0, 520);
    softNote(196, 0.28, 0.13, 'sawtooth', 0.05, 920);
    softNote(349.23, 0.22, 0.09, 'triangle', 0.10, 1600);
  } else if (school === 'water') {
    const notes = (spellKey === 'heal' || spellKey === 'bless' || spellKey === 'prayer')
      ? [523.25, 659.25, 783.99, 1046.5]
      : [880.0, 1174.66, 1567.98, 1318.51];
    notes.forEach((f, i) => softNote(f, 0.36, 0.085, 'sine', i * 0.045, 3200));
  } else if (school === 'earth') {
    softNote(82.41, 0.42, 0.18, 'triangle', 0, 380);
    softNote(123.47, 0.38, 0.14, 'triangle', 0.06, 620);
    softNote(246.94, 0.34, 0.10, 'sine', 0.12, 1200);
  } else {
    // 气系：高频电弧爆鸣与清亮风弦
    softNote(1396.91, 0.14, 0.09, 'sawtooth', 0, 3400);
    softNote(1046.5, 0.18, 0.085, 'triangle', 0.04, 2800);
    softNote(1760.0, 0.22, 0.07, 'sine', 0.08, 3800);
  }
}

/** 差异化兵种战斗声效（弓弦震响 / 钢剑铿锵 / 狮鹫长鸣 / 铁骑冲锋 / 恶狼低吼 / 幽魂铃音 / 巨龙咆哮） */
export function playUnitAttackSfx(unitType, shoot = false) {
  if (mutedFlag) return;
  const ac = ensureAC();
  if (!ac || ac.state === 'suspended') return;
  const v = masterVol * sfxVol;
  if (v <= 0.005) return;

  if (shoot || unitType === 'archer' || unitType === 'archer2') {
    // 弓弦拨弹 + 破空高频哨音
    softNote(195, 0.11, 0.10, 'triangle', 0, 950);
    softNote(920, 0.08, 0.055, 'sine', 0.03, 2800);
    return;
  }
  switch (unitType) {
    case 'griffin':
    case 'griffin2': {
      // 狮鹫鹰唳高鸣（频率滑音）
      const t = ac.currentTime;
      const osc = ac.createOscillator(), filt = ac.createBiquadFilter(), g = ac.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1280, t);
      osc.frequency.exponentialRampToValueAtTime(2150, t + 0.08);
      osc.frequency.exponentialRampToValueAtTime(980, t + 0.24);
      filt.type = 'bandpass'; filt.frequency.setValueAtTime(1600, t); filt.Q.setValueAtTime(2.2, t);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.09 * v, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.25);
      osc.connect(filt); filt.connect(g); g.connect(ac.destination);
      osc.start(t); osc.stop(t + 0.27);
      break;
    }
    case 'champion':
    case 'champion2':
      // 铁骑冲锋号角短音 + 沉重枪击
      softNote(146.8, 0.16, 0.13, 'triangle', 0, 680);
      softNote(293.7, 0.22, 0.09, 'sawtooth', 0.04, 1100);
      softNote(1180, 0.10, 0.06, 'sine', 0.07, 2600);
      break;
    case 'swordsman':
    case 'swordsman2':
    case 'pikeman':
    case 'pikeman2':
      // 钢刃交锋泛音清鸣
      softNote(1320, 0.12, 0.065, 'sine', 0, 3200);
      softNote(1975, 0.15, 0.048, 'triangle', 0.02, 3400);
      break;
    case 'wolf':
      // 荒原恶狼低吼扑咬
      softNote(135, 0.18, 0.12, 'sawtooth', 0, 440);
      softNote(95, 0.16, 0.10, 'sawtooth', 0.05, 340);
      break;
    case 'ghost':
      // 幽魂空灵摄魂铃音
      softNote(784, 0.34, 0.075, 'sine', 0, 2200);
      softNote(830.6, 0.36, 0.06, 'sine', 0.04, 2100);
      break;
    case 'skeleton':
      // 骸骨清脆撞击
      softNote(520, 0.07, 0.08, 'triangle', 0, 1500);
      softNote(390, 0.08, 0.07, 'triangle', 0.04, 1200);
      break;
    case 'orc':
      // 兽人重斧劈斩
      softNote(120, 0.16, 0.13, 'triangle', 0, 520);
      softNote(185, 0.12, 0.09, 'sawtooth', 0.03, 680);
      break;
    case 'dragon':
      // 暗黑巨龙沉雷咆哮
      playRichSfx('dragon_breath');
      break;
    case 'angel':
      // 圣殿天使光剑神圣钟鸣
      softNote(523.25, 0.26, 0.10, 'sine', 0, 2800);
      softNote(783.99, 0.30, 0.09, 'triangle', 0.04, 3000);
      softNote(1046.5, 0.36, 0.08, 'sine', 0.08, 3400);
      break;
  }
}
