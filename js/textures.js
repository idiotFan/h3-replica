// ================= 程序化纹理（商业级手绘质感 · Canvas 共享缓存） =================
import * as THREE from 'three';

const _SHARED_TEX_CACHE = new Map();

// 地面细节噪点纹理（512² 手绘笔触有机草叶/砂石微纹，共享缓存零显存增长）
export function makeDetailTexture(repeat = 48) {
  const key = `detail_${repeat}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ebe9e1';
  ctx.fillRect(0, 0, S, S);
  // 1) 多尺度手绘水彩斑块（可无缝平铺包裹，营造真实奇幻手绘地表起伏与明暗肌理）
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const drawTiled = (fn, x, y, pad) => {
    fn(x, y);
    if (x < pad) fn(x + S, y);
    if (x > S - pad) fn(x - S, y);
    if (y < pad) fn(x, y + S);
    if (y > S - pad) fn(x, y - S);
  };
  for (let i = 0; i < 280; i++) {
    const x = rnd() * S, y = rnd() * S, r = 16 + rnd() * 44;
    const bright = rnd() < 0.48;
    const rC = bright ? 252 : 196, gC = bright ? 250 : 204, bC = bright ? 240 : 194;
    const a = bright ? 0.34 : 0.30;
    drawTiled((px, py) => {
      const grad = ctx.createRadialGradient(px, py, 2, px, py, r);
      grad.addColorStop(0, `rgba(${rC},${gC},${bC},${a})`);
      grad.addColorStop(1, `rgba(${rC},${gC},${bC},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }, x, y, r);
  }
  // 2) 斜向手绘草丝/砂砾细笔触（高低光双层，拉升俯视视角下的地表精致度）
  for (let i = 0; i < 4800; i++) {
    const x = rnd() * S, y = rnd() * S;
    const dark = rnd() < 0.46;
    const v = dark ? (176 + Math.floor(rnd() * 34)) : (232 + Math.floor(rnd() * 23));
    ctx.fillStyle = `rgba(${v},${Math.min(255, v + 3)},${Math.max(0, v - 3)},${dark ? 0.48 : 0.44})`;
    const w = rnd() < 0.35 ? 5 : 2;
    const h = rnd() < 0.45 ? 3 : 2;
    ctx.fillRect(x, y, w, h);
  }
  // 3) 细腻弧形手绘草簇纹（增强魔兽/英雄无敌绘本感）
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 520; i++) {
    const x = rnd() * S, y = rnd() * S;
    const bright = rnd() < 0.5;
    ctx.strokeStyle = bright ? 'rgba(255,254,244,0.34)' : 'rgba(155,165,148,0.32)';
    const len = 5 + rnd() * 7;
    const bend = (rnd() - 0.5) * 4;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + bend, y - len * 0.6, x + bend * 1.5, y - len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}

// 战场六边形战术格微浮雕表面纹理（赋予棋盘石纹/草纹高级质感，共享缓存）
export function makeHexTileTexture() {
  if (_SHARED_TEX_CACHE.has('hex_tile')) return _SHARED_TEX_CACHE.get('hex_tile');
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#ecebe4';
  ctx.fillRect(0, 0, S, S);
  let seed = 4242;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 110; i++) {
    const x = rnd() * S, y = rnd() * S, r = 6 + rnd() * 20;
    const g = rnd() < 0.5 ? (234 + Math.floor(rnd() * 20)) : (192 + Math.floor(rnd() * 24));
    const gr = ctx.createRadialGradient(x, y, 1, x, y, r);
    gr.addColorStop(0, `rgba(${g},${g},${g - 3},0.38)`);
    gr.addColorStop(1, `rgba(${g},${g},${g - 3},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 900; i++) {
    const v = rnd() < 0.5 ? (184 + Math.floor(rnd() * 28)) : (230 + Math.floor(rnd() * 24));
    ctx.fillStyle = `rgba(${v},${v},${v - 2},0.46)`;
    ctx.fillRect(rnd() * S, rnd() * S, 2, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.5, 0.5);
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set('hex_tile', tex);
  return tex;
}

// 商业级柔光圆点粒子贴图（彻底告别方块像素粒子，共享缓存零泄漏）
export function makeSoftParticleTexture() {
  if (_SHARED_TEX_CACHE.has('soft_particle')) return _SHARED_TEX_CACHE.get('soft_particle');
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const g = ctx.createRadialGradient(S / 2, S / 2, 1, S / 2, S / 2, S / 2);
  g.addColorStop(0.0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.92)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.34)');
  g.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set('soft_particle', tex);
  return tex;
}

// 水面波纹纹理（可滚动）
export function makeWaterTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2e6f9e';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(200,230,255,0.28)';
  ctx.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    ctx.beginPath();
    const y0 = row * 32 + 10;
    for (let x = 0; x <= 256; x += 8) {
      const y = y0 + Math.sin((x + row * 40) * 0.06) * 5;
      x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

// 渐变天空穹顶材质（地图/战场共用）
export function makeSkyMaterial(top = 0x4a8fd8, horizon = 0x9fc8e8) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(top) },
      horizonColor: { value: new THREE.Color(horizon) },
    },
    vertexShader: `varying vec3 vPos;
      void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 topColor; uniform vec3 horizonColor; varying vec3 vPos;
      void main(){
        float h = clamp(normalize(vPos).y, 0.0, 1.0);
        gl_FragColor = vec4(mix(horizonColor, topColor, pow(h, 0.55)), 1.0);
      }`,
  });
}

// 发光球精灵（太阳/光点/尘土）
export function makeGlowSprite(inner = 'rgba(255,240,200,1)', outer = 'rgba(255,200,80,0)', size = 128) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(1, outer);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, fog: false,
  }));
}

// 月亮精灵
export function makeMoonSprite() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 10, 64, 64, 64);
  grad.addColorStop(0, 'rgba(230,236,255,0.9)');
  grad.addColorStop(0.45, 'rgba(200,214,255,0.35)');
  grad.addColorStop(1, 'rgba(200,214,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  // 月盘
  ctx.fillStyle = '#e8ecfa';
  ctx.beginPath(); ctx.arc(64, 64, 20, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c8cfe4';
  ctx.beginPath(); ctx.arc(58, 60, 5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(70, 70, 3.5, 0, Math.PI * 2); ctx.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, fog: false,
  }));
}

// 云朵精灵（柔和团块）
export function makeCloudSprite() {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 64;
  const ctx = cv.getContext('2d');
  const blobs = [[40, 40, 22], [64, 34, 26], [90, 42, 20], [58, 44, 24], [78, 44, 18]];
  for (const [x, y, r] of blobs) {
    const grad = ctx.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, opacity: 0.9, depthWrite: false, fog: false,
  }));
  return sp;
}

// 战场地面法术印记纹理（焦土灼痕 / 寒冰霜环 / 圣光符印，全局缓存共享零显存增长）
const _battleDecalCache = new Map();
export function makeBattleDecalTexture(kind = 'scorch') {
  if (_battleDecalCache.has(kind)) return _battleDecalCache.get(kind);
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const ctx = cv.getContext('2d');
  const cx = 64, cy = 64;
  if (kind === 'scorch') {
    const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 60);
    g.addColorStop(0, 'rgba(18, 10, 8, 0.82)');
    g.addColorStop(0.45, 'rgba(34, 16, 10, 0.65)');
    g.addColorStop(0.75, 'rgba(68, 28, 12, 0.28)');
    g.addColorStop(1, 'rgba(20, 10, 8, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // 焦裂辐射纹与余烬微光
    ctx.strokeStyle = 'rgba(255, 118, 36, 0.45)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 6, cy + Math.sin(a) * 6);
      ctx.lineTo(cx + Math.cos(a + 0.14) * 26, cy + Math.sin(a + 0.14) * 26);
      ctx.lineTo(cx + Math.cos(a - 0.08) * 44, cy + Math.sin(a - 0.08) * 44);
      ctx.stroke();
    }
  } else if (kind === 'frost') {
    const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, 60);
    g.addColorStop(0, 'rgba(186, 230, 253, 0.55)');
    g.addColorStop(0.55, 'rgba(56, 189, 248, 0.38)');
    g.addColorStop(0.85, 'rgba(14, 165, 233, 0.18)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 50, cy + Math.sin(a) * 50);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
      ctx.lineTo(cx + Math.cos(a + 0.3) * 42, cy + Math.sin(a + 0.3) * 42);
      ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
      ctx.lineTo(cx + Math.cos(a - 0.3) * 42, cy + Math.sin(a - 0.3) * 42);
      ctx.stroke();
    }
  } else {
    // holy: 神圣祝福/复活金色符环
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 60);
    g.addColorStop(0, 'rgba(254, 240, 138, 0.48)');
    g.addColorStop(0.6, 'rgba(250, 204, 21, 0.24)');
    g.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy, 42, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(cx, cy, 28, 0, Math.PI * 2); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  _battleDecalCache.set(kind, tex);
  return tex;
}

// 自然风化花岗岩/玄武岩肌理贴图（用于战场自然岩块障碍，绝不出现人工砌砖直线，全局缓存共享）
export function makeNaturalRockTexture(baseHex = '#7c827b', darkHex = '#484e48') {
  const key = `natrock_${baseHex}_${darkHex}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  let seed = 8821;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // 不规则有机斑块与自然风化节理
  for (let i = 0; i < 85; i++) {
    const x = rnd() * S, y = rnd() * S, r = 8 + rnd() * 24;
    const isDark = rnd() < 0.55;
    const gr = ctx.createRadialGradient(x, y, 1, x, y, r);
    gr.addColorStop(0, isDark ? darkHex : 'rgba(225,228,220,0.28)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = isDark ? 0.34 : 0.28;
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 0.26;
  ctx.strokeStyle = darkHex;
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 14; i++) {
    let x = rnd() * S, y = rnd() * S;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rnd() - 0.5) * 24;
      y += (rnd() - 0.5) * 24;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}
