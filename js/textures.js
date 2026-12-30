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
  // 3) 细腻弧形手绘草簇纹 + 柔光微砾点缀（增强魔兽/英雄无敌绘本感，保持零平铺接缝）
  ctx.lineWidth = 1.35;
  for (let i = 0; i < 560; i++) {
    const x = rnd() * S, y = rnd() * S;
    const bright = rnd() < 0.5;
    ctx.strokeStyle = bright ? 'rgba(255,254,244,0.34)' : 'rgba(155,165,148,0.32)';
    const len = 5 + rnd() * 7;
    const bend = (rnd() - 0.5) * 4;
    drawTiled((px, py) => {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + bend, py - len * 0.6, px + bend * 1.5, py - len);
      ctx.stroke();
    }, x, y, len + 4);
  }
  // 4) 极细腻油画亚麻斜向干笔肌理 + 阳光微石砾点
  ctx.lineWidth = 0.9;
  for (let i = 0; i < 340; i++) {
    const x = rnd() * S, y = rnd() * S, l = 8 + rnd() * 14;
    const warm = rnd() < 0.52;
    ctx.strokeStyle = warm ? 'rgba(255,250,234,0.18)' : 'rgba(148,154,142,0.16)';
    drawTiled((px, py) => {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + l, py - l * 0.35);
      ctx.stroke();
    }, x, y, l + 2);
  }
  for (let i = 0; i < 180; i++) {
    const x = rnd() * S, y = rnd() * S, r = 1.1 + rnd() * 1.8;
    ctx.fillStyle = rnd() < 0.55 ? 'rgba(255,252,240,0.32)' : 'rgba(136,140,130,0.26)';
    drawTiled((px, py) => {
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    }, x, y, r + 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}

// 战场六边形战术格手绘微浮雕表面纹理（精准对齐 ExtrudeGeometry 六边形顶面 UV：手绘倒角内环 + 有机石苔笔触 + 高战术高亮清晰度）
export function makeHexTileTexture(biome = null) {
  const cacheKey = biome ? `hex_tile_${biome}` : 'hex_tile';
  if (_SHARED_TEX_CACHE.has(cacheKey)) return _SHARED_TEX_CACHE.get(cacheKey);
  const S = 256;
  const cx = S * 0.5, cy = S * 0.5;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');

  // 保持高明度中性暖白底（均值 ~0.91），确保草地/古林/焦土/火山/攻城五大地貌底色与移动/攻击/AoE 战术高亮100%鲜明可读
  const biomeTint = {
    grass:  ['#ecece2', 'rgba(220,235,204,0.20)', 'rgba(154,174,142,0.20)'],
    forest: ['#e7eae1', 'rgba(206,226,196,0.22)', 'rgba(136,158,132,0.22)'],
    waste:  ['#efe9dc', 'rgba(244,228,194,0.22)', 'rgba(182,162,132,0.22)'],
    dragon: ['#e3e1e4', 'rgba(208,194,198,0.18)', 'rgba(132,120,130,0.24)'],
    siege:  ['#ebe8e0', 'rgba(240,234,220,0.20)', 'rgba(158,152,142,0.22)'],
  }[biome] || ['#eceae2', 'rgba(248,246,236,0.22)', 'rgba(164,162,150,0.20)'];

  ctx.fillStyle = biomeTint[0];
  ctx.fillRect(0, 0, S, S);

  let seed = biome ? (4242 + biome.charCodeAt(0) * 97) : 4242;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // 1) 柔和手绘水彩明暗晕染（赋予每格自然有机起伏）
  for (let i = 0; i < 160; i++) {
    const x = rnd() * S, y = rnd() * S, r = 10 + rnd() * 34;
    const bright = rnd() < 0.52;
    const g = bright ? (236 + Math.floor(rnd() * 19)) : (198 + Math.floor(rnd() * 24));
    const gr = ctx.createRadialGradient(x, y, 2, x, y, r);
    gr.addColorStop(0, `rgba(${g},${g},${Math.max(0, g - 4)},0.30)`);
    gr.addColorStop(1, `rgba(${g},${g},${Math.max(0, g - 4)},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 2) 手绘斜向干笔刷与细碎自然微纹（石砾/草丝/沙粒柔化肌理）
  ctx.lineWidth = 1.1;
  for (let i = 0; i < 420; i++) {
    const x = rnd() * S, y = rnd() * S, len = 5 + rnd() * 11;
    const ang = -0.35 + (rnd() - 0.5) * 0.55;
    ctx.strokeStyle = rnd() < 0.5 ? biomeTint[1] : biomeTint[2];
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  for (let i = 0; i < 1400; i++) {
    const v = rnd() < 0.48 ? (184 + Math.floor(rnd() * 26)) : (234 + Math.floor(rnd() * 21));
    ctx.fillStyle = `rgba(${v},${v},${Math.max(0, v - 3)},0.34)`;
    ctx.fillRect(rnd() * S, rnd() * S, 2, 2);
  }

  // 3) 精致手绘六边形内缘微浮雕倒角（严格对齐 battle.js HEX_R=0.94 平顶六角 UV：repeat=0.5, offset=0.5 -> 顶面半径 R=120.3px）
  const traceHex = (rad) => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // 外缘微妙环境光遮蔽渐暗带（贴近倒角边，增强六角砖块立体厚度）
  ctx.save();
  traceHex(119);
  ctx.strokeStyle = 'rgba(92, 90, 82, 0.24)';
  ctx.lineWidth = 7.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 顶部受光内斜角微高光 + 底部背光内斜角微阴影（方向性立体浮雕感）
  const bevelGrad = ctx.createLinearGradient(cx - 108, cy - 108, cx + 108, cy + 108);
  bevelGrad.addColorStop(0.0, 'rgba(255, 254, 245, 0.50)');
  bevelGrad.addColorStop(0.45, 'rgba(255, 254, 245, 0.14)');
  bevelGrad.addColorStop(0.58, 'rgba(116, 114, 104, 0.14)');
  bevelGrad.addColorStop(1.0, 'rgba(96, 94, 86, 0.30)');
  traceHex(111.5);
  ctx.strokeStyle = bevelGrad;
  ctx.lineWidth = 3.2;
  ctx.stroke();

  // 内嵌纤细刻槽线 + 6 角微雕定位刻痕（商业战棋质感，不喧宾夺主）
  traceHex(103);
  ctx.strokeStyle = 'rgba(112, 108, 98, 0.15)';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 253, 244, 0.28)';
  ctx.lineWidth = 1.0;
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 103, cy + Math.sin(a) * 103);
    ctx.lineTo(cx + Math.cos(a) * 112, cy + Math.sin(a) * 112);
    ctx.stroke();
  }
  ctx.restore();

  // 4) 中心极淡暖光呼吸高光（平滑抬升格心可读性）
  const centerGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 98);
  centerGlow.addColorStop(0, 'rgba(255, 254, 248, 0.14)');
  centerGlow.addColorStop(1, 'rgba(255, 254, 248, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.5, 0.5);
  tex.offset.set(0.5, 0.5);
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set(cacheKey, tex);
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

// 战场地面法术印记纹理（256² 手绘焦土石裂 / 冰晶霜裂 / 圣光符印，全局缓存共享零显存增长）
const _battleDecalCache = new Map();
export function makeBattleDecalTexture(kind = 'scorch') {
  if (_battleDecalCache.has(kind)) return _battleDecalCache.get(kind);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const cx = S * 0.5, cy = S * 0.5;
  let seed = kind === 'scorch' ? 9101 : (kind === 'frost' ? 9203 : 9307);
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  if (kind === 'scorch') {
    const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 118);
    g.addColorStop(0, 'rgba(18, 10, 8, 0.86)');
    g.addColorStop(0.42, 'rgba(34, 16, 10, 0.68)');
    g.addColorStop(0.74, 'rgba(66, 28, 12, 0.28)');
    g.addColorStop(1, 'rgba(20, 10, 8, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // 手绘烟灰飞溅与冲击石屑边缘
    for (let i = 0; i < 42; i++) {
      const a = rnd() * Math.PI * 2;
      const dist = 28 + rnd() * 76;
      const r = 3 + rnd() * 11;
      const sg = ctx.createRadialGradient(cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, 1, cx + Math.cos(a) * dist, cy + Math.sin(a) * dist, r);
      sg.addColorStop(0, 'rgba(22, 13, 10, 0.42)');
      sg.addColorStop(1, 'rgba(22, 13, 10, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(cx + Math.cos(a) * dist - r, cy + Math.sin(a) * dist - r, r * 2, r * 2);
    }
    // 清晰碎裂石缝（深炭裂沟 + 内部暖橙余烬描边，防泛光过曝）
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.24 + (rnd() - 0.5) * 0.14;
      const r1 = 12 + rnd() * 8;
      const r2 = 48 + rnd() * 16;
      const r3 = 82 + rnd() * 24;
      const a2 = a + (rnd() - 0.5) * 0.28;
      const a3 = a2 + (rnd() - 0.5) * 0.24;
      const p0x = cx + Math.cos(a) * r1, p0y = cy + Math.sin(a) * r1;
      const p1x = cx + Math.cos(a2) * r2, p1y = cy + Math.sin(a2) * r2;
      const p2x = cx + Math.cos(a3) * r3, p2y = cy + Math.sin(a3) * r3;
      // 深色焦裂槽
      ctx.strokeStyle = 'rgba(12, 6, 4, 0.85)';
      ctx.lineWidth = 4.6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.stroke();
      // 余烬橙金裂芯
      ctx.strokeStyle = 'rgba(255, 132, 42, 0.62)';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.stroke();
      // 细分支石裂
      if (i % 2 === 0) {
        const ba = a2 + (i % 4 === 0 ? 0.45 : -0.45);
        const bx = p1x + Math.cos(ba) * 26, by = p1y + Math.sin(ba) * 26;
        ctx.strokeStyle = 'rgba(16, 8, 6, 0.72)';
        ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = 'rgba(245, 110, 32, 0.42)';
        ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(bx, by); ctx.stroke();
      }
    }
    // 中心冷却余烬微粒
    for (let i = 0; i < 18; i++) {
      const a = rnd() * Math.PI * 2, d = 8 + rnd() * 52;
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(255, 186, 82, 0.68)' : 'rgba(235, 92, 28, 0.55)';
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.4 + rnd() * 1.6, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'frost') {
    const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 118);
    g.addColorStop(0, 'rgba(204, 238, 255, 0.58)');
    g.addColorStop(0.52, 'rgba(56, 189, 248, 0.36)');
    g.addColorStop(0.84, 'rgba(14, 165, 233, 0.16)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    // 冰晶内环与六向冰棱碎裂脉络
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.45)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const px = cx + Math.cos(a) * 62, py = cy + Math.sin(a) * 62;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = 'rgba(232, 248, 255, 0.78)';
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(a) * 102, cy + Math.sin(a) * 102); ctx.stroke();
      ctx.lineWidth = 2.0;
      for (const d of [44, 72]) {
        const bx = cx + Math.cos(a) * d, by = cy + Math.sin(a) * d;
        const len = d < 55 ? 24 : 18;
        ctx.beginPath();
        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a + 0.52) * len, by + Math.sin(a + 0.52) * len);
        ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a - 0.52) * len, by + Math.sin(a - 0.52) * len);
        ctx.stroke();
      }
    }
  } else {
    // holy: 精致双环日芒圣殿符印
    const g = ctx.createRadialGradient(cx, cy, 12, cx, cy, 118);
    g.addColorStop(0, 'rgba(255, 246, 178, 0.52)');
    g.addColorStop(0.58, 'rgba(250, 204, 21, 0.24)');
    g.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = 'rgba(254, 240, 138, 0.86)';
    ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.arc(cx, cy, 86, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(cx, cy, 60, 0, Math.PI * 2); ctx.stroke();
    // 8 道日轮放射细芒与符环刻点
    ctx.lineWidth = 2.0;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 34, cy + Math.sin(a) * 34);
      ctx.lineTo(cx + Math.cos(a) * 98, cy + Math.sin(a) * 98);
      ctx.stroke();
      const ma = a + Math.PI / 8;
      ctx.fillStyle = 'rgba(255, 249, 205, 0.82)';
      ctx.beginPath(); ctx.arc(cx + Math.cos(ma) * 73, cy + Math.sin(ma) * 73, 2.8, 0, Math.PI * 2); ctx.fill();
    }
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
