// ================= 程序化纹理（商业级手绘质感 · Canvas 共享缓存） =================
import * as THREE from 'three';

const _SHARED_TEX_CACHE = new Map();
const _IS_MOBILE_TEX = typeof navigator !== 'undefined' && (
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (typeof window !== 'undefined' && ('ontouchstart' in window) && Math.min(window.innerWidth, window.innerHeight) < 820)
);
const MAX_TEX_ANISOTROPY = _IS_MOBILE_TEX ? 1 : 4;
const _HI_TEX_RES = _IS_MOBILE_TEX ? 256 : 512;
const _BUMP_TEX_RES = _IS_MOBILE_TEX ? 128 : 256;

function _createScaledCanvas(logicalSize, physicalSize = logicalSize) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = physicalSize;
  const ctx = cv.getContext('2d');
  if (physicalSize !== logicalSize) {
    const k = physicalSize / logicalSize;
    ctx.scale(k, k);
  }
  return { cv, ctx };
}

function _configureCanvasTex(tex, {
  tiled = false,
  srgb = true,
  repeatX = 1,
  repeatY = 1,
  anisotropy = MAX_TEX_ANISOTROPY,
} = {}) {
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = tiled ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  if (tiled) tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, Math.min(anisotropy, MAX_TEX_ANISOTROPY));
  tex.userData.shared = true;
  return tex;
}

let _DETAIL_BASE_CANVAS = null;
function _getDetailBaseCanvas() {
  if (_DETAIL_BASE_CANVAS) return _DETAIL_BASE_CANVAS;
  const S = 512;
  const { cv, ctx } = _createScaledCanvas(S, _HI_TEX_RES);
  ctx.fillStyle = '#f6f5f0';
  ctx.fillRect(0, 0, S, S);
  // 1) 多尺度手绘水彩斑块（完整 3×3 环面包裹含四角接缝，彻底消除近景平铺接痕）
  let seed = 1337;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const drawTiled = (fn, x, y, pad) => {
    const xs = [x];
    if (x < pad) xs.push(x + S);
    if (x > S - pad) xs.push(x - S);
    const ys = [y];
    if (y < pad) ys.push(y + S);
    if (y > S - pad) ys.push(y - S);
    for (let ix = 0; ix < xs.length; ix++) {
      for (let iy = 0; iy < ys.length; iy++) fn(xs[ix], ys[iy]);
    }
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
  // 2) 斜向手绘草丝/砂砾细笔触（全边包裹防边缘截断，拉升近景与俯视地表精致度）
  for (let i = 0; i < 4800; i++) {
    const x = rnd() * S, y = rnd() * S;
    const dark = rnd() < 0.46;
    const v = dark ? (176 + Math.floor(rnd() * 34)) : (232 + Math.floor(rnd() * 23));
    ctx.fillStyle = `rgba(${v},${Math.min(255, v + 3)},${Math.max(0, v - 3)},${dark ? 0.48 : 0.44})`;
    const w = rnd() < 0.35 ? 5 : 2;
    const h = rnd() < 0.45 ? 3 : 2;
    if (x > S - w || y > S - h) {
      drawTiled((px, py) => ctx.fillRect(px, py, w, h), x, y, Math.max(w, h) + 1);
    } else {
      ctx.fillRect(x, y, w, h);
    }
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
  _DETAIL_BASE_CANVAS = cv;
  return cv;
}

// 地面细节噪点纹理（512² 手绘笔触有机草叶/砂石微纹，底图 Canvas 单次绘制 + 共享缓存零显存增长）
export function makeDetailTexture(repeat = 48) {
  const key = `detail_${repeat}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const tex = new THREE.CanvasTexture(_getDetailBaseCanvas());
  _configureCanvasTex(tex, { tiled: true, srgb: true, repeatX: repeat, repeatY: repeat });
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}

// 战场六边形战术格手绘微浮雕表面纹理（512² 精准对齐 ExtrudeGeometry 六边形顶面 UV：手绘石/草微浮雕 + 暖阳倒角边缘高光 + 零摩尔纹高战术可读性）
export function makeHexTileTexture(biome = null) {
  const cacheKey = biome ? `hex_tile_${biome}` : 'hex_tile';
  if (_SHARED_TEX_CACHE.has(cacheKey)) return _SHARED_TEX_CACHE.get(cacheKey);
  const S = 512;
  const cx = S * 0.5, cy = S * 0.5;
  const { cv, ctx } = _createScaledCanvas(S, _HI_TEX_RES);

  // 保持高明度中性暖白底（sRGB 校准等效线性 ~0.91），确保草地/古林/焦土/火山/攻城五大地貌底色与移动/攻击/AoE 战术高亮100%鲜明可读
  const biomeTint = {
    grass:  ['#f7f6f1', 'rgba(222,238,206,0.24)', 'rgba(164,182,150,0.18)', 'rgba(255,252,234,0.60)'],
    forest: ['#f3f5ef', 'rgba(208,230,198,0.26)', 'rgba(148,170,144,0.20)', 'rgba(248,252,238,0.56)'],
    waste:  ['#f8f5ec', 'rgba(248,234,202,0.26)', 'rgba(190,170,140,0.20)', 'rgba(255,248,224,0.60)'],
    dragon: ['#f2f0f3', 'rgba(222,206,208,0.20)', 'rgba(146,132,142,0.22)', 'rgba(255,234,212,0.54)'],
    siege:  ['#f6f4ee', 'rgba(246,240,228,0.26)', 'rgba(166,158,146,0.22)', 'rgba(255,250,232,0.64)'],
  }[biome] || ['#f7f5f0', 'rgba(250,247,236,0.24)', 'rgba(172,168,156,0.18)', 'rgba(255,253,240,0.62)'];

  ctx.fillStyle = biomeTint[0];
  ctx.fillRect(0, 0, S, S);

  let seed = biome ? (4242 + biome.charCodeAt(0) * 97) : 4242;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // 1) 柔和多尺度手绘水彩晕染（柔化光影起伏，杜绝生硬噪点与远距摩尔纹）
  for (let i = 0; i < 210; i++) {
    const x = rnd() * S, y = rnd() * S, r = 20 + rnd() * 68;
    const bright = rnd() < 0.54;
    const g = bright ? (238 + Math.floor(rnd() * 17)) : (204 + Math.floor(rnd() * 20));
    const gr = ctx.createRadialGradient(x, y, 4, x, y, r);
    gr.addColorStop(0, `rgba(${g},${g},${Math.max(0, g - 5)},0.26)`);
    gr.addColorStop(1, `rgba(${g},${g},${Math.max(0, g - 5)},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 2) 地貌专属微浮雕手绘肌理（柔和石砖节理 / 草丝弧笔 / 风化石脉，对比度克制确保兵种底座与战术高亮晶莹剔透）
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (biome === 'siege') {
    // 攻城方石微浮雕缝隙 + 顶部暖金微高光边缘
    const rows = [110, 178, 256, 334, 402];
    for (let ri = 0; ri < rows.length; ri++) {
      const y = rows[ri];
      ctx.strokeStyle = 'rgba(132, 124, 112, 0.17)';
      ctx.lineWidth = 2.0;
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(S - 40, y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 252, 240, 0.30)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(40, y + 2.0); ctx.lineTo(S - 40, y + 2.0); ctx.stroke();
      const off = (ri % 2) * 46;
      for (let x = 96 + off; x < S - 80; x += 92) {
        const yNext = ri + 1 < rows.length ? rows[ri + 1] : y + 66;
        ctx.strokeStyle = 'rgba(132, 124, 112, 0.15)';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, yNext); ctx.stroke();
        ctx.strokeStyle = 'rgba(255, 252, 240, 0.24)';
        ctx.lineWidth = 1.0;
        ctx.beginPath(); ctx.moveTo(x + 1.8, y + 2); ctx.lineTo(x + 1.8, yNext - 2); ctx.stroke();
      }
    }
  } else {
    // 柔和手绘草丝/砂石斜向干笔与细腻风化石纹
    ctx.lineWidth = 1.65;
    for (let i = 0; i < 460; i++) {
      const x = rnd() * S, y = rnd() * S, len = 10 + rnd() * 20;
      const ang = -0.36 + (rnd() - 0.5) * 0.55;
      const bend = (rnd() - 0.5) * 5;
      ctx.strokeStyle = rnd() < 0.52 ? biomeTint[1] : biomeTint[2];
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + bend, y + Math.sin(ang) * len * 0.5 - bend * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    // 极淡有机手绘石板微脉（Wave 60 地貌专属微浮雕点睛：龙窟余烬暖裂 / 焦土风沙波纹 / 古林苔斑 / 草原晨露微点）
    for (let i = 0; i < 14; i++) {
      const x0 = 96 + rnd() * (S - 192), y0 = 96 + rnd() * (S - 192);
      const a = rnd() * Math.PI * 2, l = 28 + rnd() * 44;
      const mx = x0 + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * 14;
      const my = y0 + Math.sin(a) * l * 0.5 + (rnd() - 0.5) * 14;
      const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l;
      ctx.strokeStyle = biome === 'dragon' ? 'rgba(116, 74, 82, 0.16)' : 'rgba(138, 134, 122, 0.12)';
      ctx.lineWidth = 1.65;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
      ctx.strokeStyle = biome === 'dragon' ? 'rgba(251, 146, 60, 0.18)' : 'rgba(255, 253, 244, 0.24)';
      ctx.lineWidth = 1.05;
      ctx.beginPath(); ctx.moveTo(x0 - 1.2, y0 - 1.2); ctx.quadraticCurveTo(mx - 1.2, my - 1.2, x1 - 1.2, y1 - 1.2); ctx.stroke();
    }
    if (biome === 'waste') {
      // 荒漠轻柔风沙微纹
      for (let i = 0; i < 9; i++) {
        const yw = 96 + i * 38;
        ctx.strokeStyle = 'rgba(217, 178, 114, 0.14)';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(76, yw);
        ctx.bezierCurveTo(186, yw - 10, 326, yw + 10, 436, yw - 4);
        ctx.stroke();
      }
    } else if (biome === 'forest') {
      // 森林柔光苔藓晕点
      for (let i = 0; i < 16; i++) {
        const fx = 92 + rnd() * (S - 184), fy = 92 + rnd() * (S - 184), fr = 12 + rnd() * 20;
        const mg = ctx.createRadialGradient(fx, fy, 1, fx, fy, fr);
        mg.addColorStop(0, 'rgba(154, 196, 144, 0.14)');
        mg.addColorStop(1, 'rgba(154, 196, 144, 0)');
        ctx.fillStyle = mg;
        ctx.fillRect(fx - fr, fy - fr, fr * 2, fr * 2);
      }
    }
  }
  // 细碎柔光矿物/花粉微粒（低频柔化防闪烁）
  for (let i = 0; i < 950; i++) {
    const v = rnd() < 0.46 ? (196 + Math.floor(rnd() * 22)) : (238 + Math.floor(rnd() * 17));
    ctx.fillStyle = `rgba(${v},${v},${Math.max(0, v - 4)},0.26)`;
    const r = 1.4 + rnd() * 1.8;
    ctx.beginPath(); ctx.arc(rnd() * S, rnd() * S, r, 0, Math.PI * 2); ctx.fill();
  }

  // 3) 精致手绘六边形内缘微浮雕倒角（严格对齐 battle.js HEX_R=0.94 平顶六角 UV：repeat=0.5, offset=0.5 -> 顶面半径 R=240.6px）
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
  traceHex(238);
  ctx.strokeStyle = 'rgba(92, 88, 78, 0.23)';
  ctx.lineWidth = 14.5;
  ctx.lineJoin = 'round';
  ctx.stroke();

  // 顶部受光内斜角暖阳边缘高光 + 底部背光内斜角柔阴影（方向性立体浮雕 catchlight）
  const bevelGrad = ctx.createLinearGradient(cx - 218, cy - 218, cx + 218, cy + 218);
  bevelGrad.addColorStop(0.0, biomeTint[3]);
  bevelGrad.addColorStop(0.42, 'rgba(255, 253, 240, 0.20)');
  bevelGrad.addColorStop(0.58, 'rgba(116, 112, 100, 0.14)');
  bevelGrad.addColorStop(1.0, 'rgba(94, 90, 82, 0.30)');
  traceHex(223);
  ctx.strokeStyle = bevelGrad;
  ctx.lineWidth = 6.2;
  ctx.stroke();

  // 暖阳斜角内棱微亮细线（受光三边轻泛暖玉光晕）
  const rimCatch = ctx.createLinearGradient(cx - 210, cy - 210, cx + 190, cy + 190);
  rimCatch.addColorStop(0.0, 'rgba(255, 254, 242, 0.44)');
  rimCatch.addColorStop(0.52, 'rgba(255, 252, 236, 0.08)');
  rimCatch.addColorStop(1.0, 'rgba(255, 252, 236, 0)');
  traceHex(216);
  ctx.strokeStyle = rimCatch;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // 内嵌纤细刻槽线 + 6 角微雕定位刻痕（战棋微雕工艺，不喧宾夺主）
  traceHex(206);
  ctx.strokeStyle = 'rgba(114, 108, 96, 0.14)';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i;
    const isLit = Math.cos(a) + Math.sin(a) < 0.25;
    ctx.strokeStyle = isLit ? 'rgba(255, 253, 242, 0.36)' : 'rgba(116, 110, 98, 0.20)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 206, cy + Math.sin(a) * 206);
    ctx.lineTo(cx + Math.cos(a) * 224, cy + Math.sin(a) * 224);
    ctx.stroke();
  }
  ctx.restore();

  // 4) 中心极淡暖光呼吸高光（平滑抬升格心可读性，烘托兵种阵营环与战术高亮）
  const centerGlow = ctx.createRadialGradient(cx, cy, 8, cx, cy, 198);
  centerGlow.addColorStop(0, 'rgba(255, 254, 248, 0.16)');
  centerGlow.addColorStop(0.68, 'rgba(255, 253, 244, 0.05)');
  centerGlow.addColorStop(1, 'rgba(255, 254, 248, 0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, S, S);

  const tex = new THREE.CanvasTexture(cv);
  _configureCanvasTex(tex, { tiled: false, srgb: true });
  tex.repeat.set(0.5, 0.5);
  tex.offset.set(0.5, 0.5);
  _SHARED_TEX_CACHE.set(cacheKey, tex);
  return tex;
}

let _SIEGE_COBBLE_BASE_CANVAS = null;
function _getSiegeCobbleBaseCanvas() {
  if (_SIEGE_COBBLE_BASE_CANVAS) return _SIEGE_COBBLE_BASE_CANVAS;
  const S = 512;
  const { cv, ctx } = _createScaledCanvas(S, _HI_TEX_RES);
  ctx.fillStyle = '#aba396';
  ctx.fillRect(0, 0, S, S);

  let seed = 6701;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  // 错缝方石块（8 行 × 4 列无缝循环，带温润手绘明暗起伏与左上受光暖边）
  const rows = 8, cols = 4;
  const rh = S / rows, cw = S / cols;
  const drawStone = (x, y, w, h, shade) => {
    const pad = 3.2;
    const rx = x + pad, ry = y + pad, rw = w - pad * 2, rh2 = h - pad * 2;
    const r = Math.round(186 + shade * 24);
    const g = Math.round(180 + shade * 22);
    const b = Math.round(168 + shade * 20);
    const gr = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh2);
    gr.addColorStop(0, `rgb(${Math.min(242, r + 14)},${Math.min(238, g + 13)},${Math.min(226, b + 11)})`);
    gr.addColorStop(0.55, `rgb(${r},${g},${b})`);
    gr.addColorStop(1, `rgb(${Math.max(120, r - 18)},${Math.max(116, g - 18)},${Math.max(108, b - 16)})`);
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh2, 6);
    ctx.fill();
    // 暖阳顶部与左侧微倒角反光
    ctx.strokeStyle = 'rgba(255, 250, 232, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(rx + 4, ry + rh2 - 6);
    ctx.lineTo(rx + 4, ry + 4);
    ctx.lineTo(rx + rw - 6, ry + 4);
    ctx.stroke();
    // 右下侧柔阴影线
    ctx.strokeStyle = 'rgba(84, 78, 68, 0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(rx + rw - 3, ry + 6);
    ctx.lineTo(rx + rw - 3, ry + rh2 - 3);
    ctx.lineTo(rx + 6, ry + rh2 - 3);
    ctx.stroke();
  };

  // Wave 60：100% 严格水平与垂直循环无缝方石（奇数行首尾半块共享同一随机明暗，杜绝 0/512 接缝色阶！）
  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (cw * 0.5);
    const rowShades = [];
    for (let c = 0; c < cols; c++) rowShades.push((rnd() - 0.5) * 1.1);
    for (let col = -1; col <= cols; col++) {
      const wrappedCol = ((col % cols) + cols) % cols;
      drawStone(col * cw + off, row * rh, cw, rh, rowShades[wrappedCol]);
    }
  }
  // 细微风化石砾与淡苔手绘点缀（3×3 环面边界包裹，彻底消除所有平铺接缝）
  for (let i = 0; i < 620; i++) {
    const x = rnd() * S, y = rnd() * S, rad = 0.9 + rnd() * 1.8;
    ctx.fillStyle = rnd() < 0.52 ? 'rgba(252,248,236,0.22)' : 'rgba(98,94,84,0.20)';
    const pad = rad + 1.5;
    const xs = [x];
    if (x < pad) xs.push(x + S);
    if (x > S - pad) xs.push(x - S);
    const ys = [y];
    if (y < pad) ys.push(y + S);
    if (y > S - pad) ys.push(y - S);
    for (let ix = 0; ix < xs.length; ix++) {
      for (let iy = 0; iy < ys.length; iy++) {
        ctx.beginPath(); ctx.arc(xs[ix], ys[iy], rad, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  _SIEGE_COBBLE_BASE_CANVAS = cv;
  return cv;
}

// 攻城方石广场无缝手绘纹理（512² 倒角石砖微浮雕 + 暖阳石沿高光 + 柔砂灰缝，底图单次绘制 + 共享缓存零泄漏）
export function makeSiegeCobbleTexture(repeat = 6) {
  const key = `siege_cobble_${repeat}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const tex = new THREE.CanvasTexture(_getSiegeCobbleBaseCanvas());
  _configureCanvasTex(tex, { tiled: true, srgb: true, repeatX: repeat, repeatY: repeat });
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}

// 商业级零色带柔光圆点粒子贴图（128² 像素级 Cubic-Hermite Smoothstep + 微量抖动，彻底消除光晕色带与方块边界，共享缓存零泄漏）
export function makeSoftParticleTexture() {
  if (_SHARED_TEX_CACHE.has('soft_particle')) return _SHARED_TEX_CACHE.get('soft_particle');
  const S = 128;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(S, S);
  const data = img.data;
  const cx = S * 0.5, cy = S * 0.5;
  const invR = 1 / (S * 0.5 - 1.5);
  for (let y = 0; y < S; y++) {
    const dy = (y + 0.5 - cy) * invR;
    for (let x = 0; x < S; x++) {
      const dx = (x + 0.5 - cx) * invR;
      const d = Math.hypot(dx, dy);
      let a = 0;
      if (d < 1.0) {
        // Wave 91：C1 连续三次 Hermite smoothstep 径向衰减 + 紧致星核/柔润外晕（3× 叠加不泛白过曝，四边严格 alpha === 0）
        const sm = d * d * (3 - 2 * d);
        const s = 1 - sm;
        const core = Math.pow(s, 4.2);
        const halo = Math.pow(s, 2.45);
        const raw = Math.min(0.94, 0.44 * core + 0.50 * halo);
        // 微量蓝噪式三角分布抖动，消除暗夜微光中的 8-bit 量化环
        const h1 = (((x * 73 + y * 151) ^ (x * 29)) & 31) / 31;
        const h2 = (((x * 113 + y * 47) ^ (y * 37)) & 31) / 31;
        const dither = (h1 - h2) * 0.45;
        a = Math.max(0, Math.min(255, Math.round(raw * 255 + dither)));
      }
      const o = (y * S + x) * 4;
      data[o] = 255;
      data[o + 1] = 255;
      data[o + 2] = 255;
      data[o + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  _configureCanvasTex(tex, { tiled: false, srgb: true, anisotropy: 1 });
  _SHARED_TEX_CACHE.set('soft_particle', tex);
  return tex;
}

// 水面波纹纹理（Wave 61：精确整数谐波周期 3/6 周无缝循环，横纵 seamX/seamY 严格收敛，共享缓存零泄漏）
export function makeWaterTexture() {
  if (_SHARED_TEX_CACHE.has('water_tex')) return _SHARED_TEX_CACHE.get('water_tex');
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#2e6f9e';
  ctx.fillRect(0, 0, S, S);
  ctx.lineWidth = 2;
  for (let row = 0; row < 8; row++) {
    const y0 = row * 32 + 16;
    ctx.strokeStyle = row % 2 === 0 ? 'rgba(204,234,255,0.30)' : 'rgba(182,224,252,0.24)';
    ctx.beginPath();
    for (let x = -8; x <= S + 8; x += 4) {
      const t = (x / S) * Math.PI * 2;
      const y = y0 + Math.sin(t * 3 + row * 0.92) * 4.4 + Math.sin(t * 6 - row * 1.35) * 1.25;
      x === -8 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  _configureCanvasTex(tex, { tiled: true, srgb: true, repeatX: 10, repeatY: 10 });
  _SHARED_TEX_CACHE.set('water_tex', tex);
  return tex;
}

// 渐变天空穹顶材质（Wave 63：零水平接缝 + 零天顶极点挤压 + 柔光地平线薄雾与天顶深度渐变，地图/战场共用）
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
        vec3 d = normalize(vPos);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 zenith = topColor * mix(1.0, 0.90, smoothstep(0.45, 0.98, h));
        vec3 col = mix(horizonColor, zenith, sqrt(h) * (0.93 + 0.07 * h));
        float horGlow = exp(-abs(d.y) * 9.5) * 0.12;
        col = mix(col, horizonColor * 1.10, horGlow);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
}

// 发光球精灵（Wave 71：像素级 C1 Cubic-Hermite Smoothstep + 三角分布蓝噪微抖动，彻底消除暗夜径向色带，100% 四边 alpha === 0，共享缓存零泄漏）
export function makeGlowSprite(inner = 'rgba(255,240,200,1)', outer = 'rgba(255,200,80,0)', size = 128) {
  const S = (size >= 16 && (size & (size - 1)) === 0) ? size : 128;
  const normIn = String(inner).replace(/\s+/g, '').toLowerCase();
  const normOut = String(outer).replace(/\s+/g, '').toLowerCase();
  const key = `glow_${normIn}_${normOut}_${S}`;
  let tex = _SHARED_TEX_CACHE.get(key);
  if (!tex) {
    const parseRgba = (str, fallback) => {
      const m = String(str).match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      return m ? [+m[1], +m[2], +m[3], m[4] !== undefined ? +m[4] : 1] : fallback;
    };
    const cIn = parseRgba(inner, [255, 240, 200, 1]);
    const cOut = parseRgba(outer, [255, 200, 80, 0]);
    const cv = document.createElement('canvas');
    cv.width = cv.height = S;
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const data = img.data;
    const c = S * 0.5;
    const invR = 1 / Math.max(1, c - 1.5);
    for (let y = 0; y < S; y++) {
      const dy = (y + 0.5 - c) * invR;
      for (let x = 0; x < S; x++) {
        const dx = (x + 0.5 - c) * invR;
        const d = Math.hypot(dx, dy);
        const o = (y * S + x) * 4;
        if (d >= 1.0) {
          data[o] = cOut[0]; data[o + 1] = cOut[1]; data[o + 2] = cOut[2]; data[o + 3] = 0;
          continue;
        }
        const sm = d * d * (3 - 2 * d);
        const s = 1 - sm;
        const core = Math.pow(s, 4.0);
        const halo = Math.pow(s, 2.35);
        const rawA = Math.min(0.92, (0.44 * core + 0.48 * halo)) * cIn[3];
        const tCol = Math.min(1, Math.pow(d, 0.65));
        const h1 = (((x * 73 + y * 151) ^ (x * 29)) & 31) / 31;
        const h2 = (((x * 113 + y * 47) ^ (y * 37)) & 31) / 31;
        const dither = (h1 - h2) * 0.45;
        data[o]     = Math.max(0, Math.min(255, Math.round(cIn[0] + (cOut[0] - cIn[0]) * tCol)));
        data[o + 1] = Math.max(0, Math.min(255, Math.round(cIn[1] + (cOut[1] - cIn[1]) * tCol)));
        data[o + 2] = Math.max(0, Math.min(255, Math.round(cIn[2] + (cOut[2] - cIn[2]) * tCol)));
        data[o + 3] = Math.max(0, Math.min(255, Math.round(rawA * 255 + dither)));
      }
    }
    ctx.putImageData(img, 0, 0);
    tex = new THREE.CanvasTexture(cv);
    _configureCanvasTex(tex, { tiled: false, srgb: true, anisotropy: 1 });
    _SHARED_TEX_CACHE.set(key, tex);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, fog: false,
  }));
}

// 月亮精灵（Wave 58：安全外晕半径 60px + 四边零残留 alpha === 0 + 银辉月缘与柔光月海，共享纹理缓存零泄漏）
export function makeMoonSprite() {
  let tex = _SHARED_TEX_CACHE.get('moon_sprite');
  if (!tex) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const ctx = cv.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 14, 64, 64, 60);
    grad.addColorStop(0.00, 'rgba(236,242,255,0.92)');
    grad.addColorStop(0.32, 'rgba(210,224,255,0.44)');
    grad.addColorStop(0.68, 'rgba(186,206,255,0.12)');
    grad.addColorStop(0.94, 'rgba(186,206,255,0)');
    grad.addColorStop(1.00, 'rgba(186,206,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    // 月盘与左上银辉高光
    const disc = ctx.createRadialGradient(58, 57, 3, 64, 64, 21);
    disc.addColorStop(0, '#ffffff');
    disc.addColorStop(0.62, '#e8eefc');
    disc.addColorStop(1, '#cbd6ee');
    ctx.fillStyle = disc;
    ctx.beginPath(); ctx.arc(64, 64, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(176,188,218,0.68)';
    ctx.beginPath(); ctx.arc(58, 60, 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(70, 70, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(69, 57, 2.5, 0, Math.PI * 2); ctx.fill();
    tex = new THREE.CanvasTexture(cv);
    _configureCanvasTex(tex, { tiled: false, srgb: true, anisotropy: 1 });
    _SHARED_TEX_CACHE.set('moon_sprite', tex);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, fog: false,
  }));
}

// 绘本级多层体积积云精灵（256×128 柔蓝云底暗影 + 蓬松乳白主体 + 暖阳银金顶冠高光，共享缓存零显存增长）
export function makeCloudSprite() {
  let tex = _SHARED_TEX_CACHE.get('cloud_sprite');
  if (!tex) {
    const W = 256, H = 128;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');

    const drawPuff = (x, y, rx, ry, stops) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(1, ry / rx);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
      for (const [stop, col] of stops) grad.addColorStop(stop, col);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    // 1) 云底大气柔影层（冷紫灰-淡天蓝阴影，塑造平底蓬松积云重量感）
    const underPuffs = [
      [ 72, 86, 40, 22], [110, 90, 48, 24], [148, 89, 46, 23],
      [186, 86, 38, 20], [ 46, 86, 28, 16], [210, 86, 26, 15],
    ];
    for (const [x, y, rx, ry] of underPuffs) {
      drawPuff(x, y, rx, ry, [
        [0.0, 'rgba(196,214,236,0.72)'],
        [0.52, 'rgba(206,222,242,0.44)'],
        [0.82, 'rgba(216,230,246,0.14)'],
        [1.0, 'rgba(216,230,246,0)'],
      ]);
    }

    // 2) 多蓬松云团体积主体（左肩、高耸主峰、右肩与飘逸余尾，柔和无硬边）
    const bodyPuffs = [
      [ 54, 76, 34, 24], [ 84, 64, 42, 32], [122, 52, 50, 40],
      [158, 60, 44, 34], [192, 72, 36, 26], [104, 76, 44, 26],
      [142, 76, 46, 26], [174, 78, 36, 22], [214, 80, 24, 16],
    ];
    for (const [x, y, rx, ry] of bodyPuffs) {
      drawPuff(x, y, rx, ry, [
        [0.0, 'rgba(250,252,255,0.92)'],
        [0.48, 'rgba(242,247,255,0.70)'],
        [0.78, 'rgba(228,238,250,0.26)'],
        [1.0, 'rgba(228,238,250,0)'],
      ]);
    }

    // 3) 顶冠暖阳受光银金边缘高光（左上主光偏移，凸显手绘积云立体鼓包）
    const crownPuffs = [
      [ 80, 56, 28, 20], [116, 42, 36, 28], [134, 48, 30, 22],
      [154, 53, 28, 20], [186, 66, 22, 16], [ 52, 70, 20, 14],
    ];
    for (const [x, y, rx, ry] of crownPuffs) {
      drawPuff(x, y, rx, ry, [
        [0.0, 'rgba(255,254,248,0.95)'],
        [0.45, 'rgba(255,252,244,0.58)'],
        [0.80, 'rgba(255,250,240,0.16)'],
        [1.0, 'rgba(255,250,240,0)'],
      ]);
    }

    // 4) 柔滑椭圆径向边缘羽化遮罩：100% 保证四条贴图边缘像素 alpha === 0（绝无矩形切边或色带！）
    ctx.save();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(1, (H * 0.482) / (W * 0.486));
    const edgeMask = ctx.createRadialGradient(0, 0, W * 0.34, 0, 0, W * 0.486);
    edgeMask.addColorStop(0.00, 'rgba(255,255,255,1)');
    edgeMask.addColorStop(0.76, 'rgba(255,255,255,1)');
    edgeMask.addColorStop(0.96, 'rgba(255,255,255,0)');
    edgeMask.addColorStop(1.00, 'rgba(255,255,255,0)');
    ctx.fillStyle = edgeMask;
    ctx.fillRect(-W * 0.6, -W * 0.6, W * 1.2, W * 1.2);
    ctx.restore();

    tex = new THREE.CanvasTexture(cv);
    _configureCanvasTex(tex, { tiled: false, srgb: true, anisotropy: 1 });
    _SHARED_TEX_CACHE.set('cloud_sprite', tex);
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, opacity: 0.9, depthWrite: false, fog: false,
  }));
  return sp;
}

// 收藏级战场地面法术印记纹理（512² 手绘焦土余烬星裂 / 六芒冰晶蕨曼陀罗 / 八芒炽金圣殿符印，丝滑径向羽化零方边，全局缓存共享零显存增长）
export function makeBattleDecalTexture(kind = 'scorch') {
  const key = `battle_decal_${kind}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 512;
  const { cv, ctx } = _createScaledCanvas(S, _HI_TEX_RES);
  const cx = S * 0.5, cy = S * 0.5;
  let seed = kind === 'scorch' ? 9101 : (kind === 'frost' ? 9203 : 9307);
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'scorch') {
    // 1) 多层焦炭冲击坑水彩晕染底盘 + 炭灰外圈飞溅烟尘
    const g = ctx.createRadialGradient(cx, cy, 14, cx, cy, 232);
    g.addColorStop(0.00, 'rgba(14, 7, 5, 0.90)');
    g.addColorStop(0.32, 'rgba(26, 12, 8, 0.78)');
    g.addColorStop(0.58, 'rgba(54, 22, 10, 0.52)');
    g.addColorStop(0.80, 'rgba(84, 34, 12, 0.20)');
    g.addColorStop(1.00, 'rgba(20, 10, 8, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    for (let i = 0; i < 64; i++) {
      const a = rnd() * Math.PI * 2;
      const dist = 48 + rnd() * 148;
      const r = 8 + rnd() * 24;
      const px = cx + Math.cos(a) * dist, py = cy + Math.sin(a) * dist;
      const sg = ctx.createRadialGradient(px, py, 2, px, py, r);
      sg.addColorStop(0, 'rgba(18, 10, 7, 0.44)');
      sg.addColorStop(1, 'rgba(18, 10, 7, 0)');
      ctx.fillStyle = sg;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }

    // 2) 炽热冲击波余烬环（不规则熔橙光晕 + 焦黑爆裂冲击脊）
    const emberRing = ctx.createRadialGradient(cx, cy, 126, cx, cy, 186);
    emberRing.addColorStop(0.00, 'rgba(255, 118, 28, 0)');
    emberRing.addColorStop(0.42, 'rgba(255, 124, 32, 0.34)');
    emberRing.addColorStop(0.62, 'rgba(251, 168, 56, 0.22)');
    emberRing.addColorStop(1.00, 'rgba(180, 56, 14, 0)');
    ctx.fillStyle = emberRing;
    ctx.fillRect(0, 0, S, S);

    for (let i = 0; i < 16; i++) {
      const a0 = (i / 16) * Math.PI * 2 + (rnd() - 0.5) * 0.08;
      const a1 = a0 + 0.14 + rnd() * 0.14;
      const rad = 148 + (rnd() - 0.5) * 16;
      ctx.strokeStyle = 'rgba(16, 8, 5, 0.68)';
      ctx.lineWidth = 4.6;
      ctx.beginPath(); ctx.arc(cx, cy, rad, a0, a1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 138, 42, 0.56)';
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.arc(cx, cy, rad - 1.5, a0 + 0.02, a1 - 0.02); ctx.stroke();
    }

    // 3) 13 道星芒焦裂石缝（深玄武焦槽 + 炙橙裂缘 + 黄金热芯 + 支裂纹理）
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2 + 0.18 + (rnd() - 0.5) * 0.12;
      const r1 = 16 + rnd() * 14;
      const r2 = 82 + rnd() * 34;
      const r3 = 142 + rnd() * 34;
      const r4 = 186 + rnd() * 32;
      const a2 = a + (rnd() - 0.5) * 0.22;
      const a3 = a2 + (rnd() - 0.5) * 0.20;
      const a4 = a3 + (rnd() - 0.5) * 0.18;
      const p0x = cx + Math.cos(a) * r1,  p0y = cy + Math.sin(a) * r1;
      const p1x = cx + Math.cos(a2) * r2, p1y = cy + Math.sin(a2) * r2;
      const p2x = cx + Math.cos(a3) * r3, p2y = cy + Math.sin(a3) * r3;
      const p3x = cx + Math.cos(a4) * r4, p3y = cy + Math.sin(a4) * r4;

      // 焦黑裂沟外廓
      ctx.strokeStyle = 'rgba(10, 5, 4, 0.90)';
      ctx.lineWidth = 7.6;
      ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.lineTo(p3x, p3y); ctx.stroke();
      // 熔橙裂肩
      ctx.strokeStyle = 'rgba(245, 112, 28, 0.66)';
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.lineTo(p2x, p2y); ctx.stroke();
      // 中心暖金炽缝 + Wave 58 锐利白金熔芯细丝（提升焦炭对比度）
      ctx.strokeStyle = 'rgba(255, 206, 96, 0.78)';
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo(p1x, p1y); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 242, 184, 0.84)';
      ctx.lineWidth = 0.95;
      ctx.beginPath(); ctx.moveTo(p0x, p0y); ctx.lineTo((p0x + p1x) * 0.5, (p0y + p1y) * 0.5); ctx.stroke();

      // 侧向二级龟裂枝杈
      const ba = a2 + (i % 2 === 0 ? 0.46 : -0.46);
      const bl = 38 + rnd() * 28;
      const bx = p1x + Math.cos(ba) * bl, by = p1y + Math.sin(ba) * bl;
      ctx.strokeStyle = 'rgba(14, 7, 5, 0.78)';
      ctx.lineWidth = 4.0;
      ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(bx, by); ctx.stroke();
      ctx.strokeStyle = 'rgba(248, 122, 36, 0.48)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(p1x, p1y); ctx.lineTo(bx, by); ctx.stroke();
    }

    // 4) 震中炽热余烬核与飞溅火星碎砾
    const coreGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 56);
    coreGlow.addColorStop(0, 'rgba(255, 198, 92, 0.56)');
    coreGlow.addColorStop(0.55, 'rgba(234, 88, 12, 0.28)');
    coreGlow.addColorStop(1, 'rgba(234, 88, 12, 0)');
    ctx.fillStyle = coreGlow;
    ctx.fillRect(cx - 60, cy - 60, 120, 120);

    for (let i = 0; i < 42; i++) {
      const a = rnd() * Math.PI * 2, d = 14 + rnd() * 168;
      const ex = cx + Math.cos(a) * d, ey = cy + Math.sin(a) * d;
      ctx.fillStyle = d < 92
        ? (rnd() < 0.55 ? 'rgba(255, 212, 108, 0.84)' : 'rgba(249, 115, 22, 0.72)')
        : 'rgba(245, 118, 36, 0.56)';
      ctx.beginPath(); ctx.arc(ex, ey, 1.8 + rnd() * 2.8, 0, Math.PI * 2); ctx.fill();
    }
  } else if (kind === 'frost') {
    // 1) 澄澈冰川寒霜底晕 + 冰雾微光环
    const g = ctx.createRadialGradient(cx, cy, 16, cx, cy, 232);
    g.addColorStop(0.00, 'rgba(226, 248, 255, 0.68)');
    g.addColorStop(0.36, 'rgba(125, 211, 252, 0.44)');
    g.addColorStop(0.68, 'rgba(14, 165, 233, 0.24)');
    g.addColorStop(0.88, 'rgba(2, 132, 199, 0.08)');
    g.addColorStop(1.00, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    // 柔和寒霜冰雾斑点
    for (let i = 0; i < 48; i++) {
      const a = rnd() * Math.PI * 2, d = 40 + rnd() * 150, r = 10 + rnd() * 22;
      const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
      const fg = ctx.createRadialGradient(px, py, 1, px, py, r);
      fg.addColorStop(0, 'rgba(224, 244, 255, 0.22)');
      fg.addColorStop(1, 'rgba(224, 244, 255, 0)');
      ctx.fillStyle = fg;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }

    // 2) 双重错角六边形冰晶曼陀罗内环 + 外圈晶格细环
    const drawHex = (rad, rot, stroke, lw) => {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rot;
        const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath(); ctx.stroke();
    };
    drawHex(146, Math.PI / 6, 'rgba(186, 230, 253, 0.44)', 2.4);
    drawHex(112, 0, 'rgba(224, 242, 254, 0.62)', 3.0);
    drawHex(64, Math.PI / 6, 'rgba(240, 249, 255, 0.72)', 2.2);
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.36)';
    ctx.lineWidth = 2.0;
    ctx.beginPath(); ctx.arc(cx, cy, 174, 0, Math.PI * 2); ctx.stroke();

    // 3) 6 向手雕结晶冰蕨主脊（Wave 58 寒渊背衬阴影细丝 + 3 级对称羽状冰针 + 尖端菱形冰棱）+ 6 向次级斜向冰针
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tipX = cx + Math.cos(a) * 214, tipY = cy + Math.sin(a) * 214;
      // 深冰海微影衬底（确保明媚草地/石砖地表上白霜晶脊依然锋利清晰）
      ctx.strokeStyle = 'rgba(12, 74, 110, 0.34)';
      ctx.lineWidth = 11.0;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tipX, tipY); ctx.stroke();
      // 柔和冰蓝光鞘
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.52)';
      ctx.lineWidth = 8.4;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tipX, tipY); ctx.stroke();
      // 锐利白霜主脉
      ctx.strokeStyle = 'rgba(248, 253, 255, 0.94)';
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(tipX, tipY); ctx.stroke();

      // 3 级对称结晶蕨翼（宽 -> 中 -> 精巧尖簇）
      const tiers = [[66, 48, 3.2], [116, 42, 2.8], [162, 30, 2.2]];
      for (const [d, len, lw] of tiers) {
        const bx = cx + Math.cos(a) * d, by = cy + Math.sin(a) * d;
        for (const sgn of [-1, 1]) {
          const fa = a + sgn * 0.56;
          const fx = bx + Math.cos(fa) * len, fy = by + Math.sin(fa) * len;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)';
          ctx.lineWidth = lw + 2.8;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(fx, fy); ctx.stroke();
          ctx.strokeStyle = 'rgba(236, 248, 255, 0.86)';
          ctx.lineWidth = lw;
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(fx, fy); ctx.stroke();
          // 蕨翼小倒刺细晶
          const mx = bx + Math.cos(fa) * (len * 0.55), my = by + Math.sin(fa) * (len * 0.55);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx + Math.cos(a) * (len * 0.34), my + Math.sin(a) * (len * 0.34));
          ctx.stroke();
        }
      }
      // 主脊顶端微雕冰钻菱尖
      const nx = -Math.sin(a), ny = Math.cos(a);
      ctx.fillStyle = 'rgba(244, 252, 255, 0.92)';
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 226, cy + Math.sin(a) * 226);
      ctx.lineTo(cx + Math.cos(a) * 204 + nx * 8, cy + Math.sin(a) * 204 + ny * 8);
      ctx.lineTo(cx + Math.cos(a) * 192, cy + Math.sin(a) * 192);
      ctx.lineTo(cx + Math.cos(a) * 204 - nx * 8, cy + Math.sin(a) * 204 - ny * 8);
      ctx.closePath(); ctx.fill();

      // 次级间位 6 向精细冰晶短矛
      const sa = a + Math.PI / 6;
      ctx.strokeStyle = 'rgba(218, 242, 255, 0.68)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(sa) * 32, cy + Math.sin(sa) * 32);
      ctx.lineTo(cx + Math.cos(sa) * 156, cy + Math.sin(sa) * 156);
      ctx.stroke();
      const sbx = cx + Math.cos(sa) * 108, sby = cy + Math.sin(sa) * 108;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sbx, sby); ctx.lineTo(sbx + Math.cos(sa + 0.54) * 22, sby + Math.sin(sa + 0.54) * 22);
      ctx.moveTo(sbx, sby); ctx.lineTo(sbx + Math.cos(sa - 0.54) * 22, sby + Math.sin(sa - 0.54) * 22);
      ctx.stroke();
    }

    // 中心冰核星芒与散落冰晶闪点
    ctx.fillStyle = 'rgba(248, 253, 255, 0.94)';
    ctx.beginPath(); ctx.arc(cx, cy, 11, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 28; i++) {
      const a = rnd() * Math.PI * 2, d = 32 + rnd() * 165;
      ctx.fillStyle = 'rgba(240, 250, 255, 0.80)';
      ctx.beginPath(); ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.8 + rnd() * 2.4, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    // holy: 8 芒天界炽金圣殿符印（同心鎏金圣环 + 16 刻符文轨 + 8 主/8 次纤细日芒剑脊 + 中心八瓣星花）
    const g = ctx.createRadialGradient(cx, cy, 16, cx, cy, 232);
    g.addColorStop(0.00, 'rgba(255, 251, 206, 0.64)');
    g.addColorStop(0.38, 'rgba(253, 224, 71, 0.34)');
    g.addColorStop(0.72, 'rgba(245, 158, 11, 0.14)');
    g.addColorStop(1.00, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);

    // 同心天界金环与柔光衬晕（Wave 58 琥珀暗金轮廓衬托，确保亮色草地/方石地砖上圣殿金环锐利夺目）
    const drawHaloRing = (rad, lw, col, glowLw) => {
      if (glowLw) {
        ctx.strokeStyle = 'rgba(146, 64, 14, 0.30)';
        ctx.lineWidth = glowLw + 2.4;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.38)';
        ctx.lineWidth = glowLw;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.strokeStyle = col;
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
    };
    drawHaloRing(186, 5.2, 'rgba(254, 240, 138, 0.90)', 12.0);
    drawHaloRing(168, 2.0, 'rgba(255, 249, 204, 0.72)', 0);
    drawHaloRing(126, 3.6, 'rgba(253, 224, 71, 0.84)', 8.0);
    drawHaloRing(72,  2.4, 'rgba(255, 251, 214, 0.82)', 0);

    // 环间 16 段圣殿刻符虚线轨
    ctx.save();
    ctx.strokeStyle = 'rgba(254, 243, 199, 0.72)';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([12, 10]);
    ctx.beginPath(); ctx.arc(cx, cy, 148, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();

    // 8 道主天界日芒矛脊 + 8 道间位鎏金细芒 + 菱形圣晶卡扣
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const nx = -Math.sin(a), ny = Math.cos(a);
      // 锥形鎏金日芒主剑脊（带纤细古铜暗金描边，增强亮地表符印锐度）
      ctx.fillStyle = 'rgba(254, 240, 138, 0.90)';
      ctx.strokeStyle = 'rgba(146, 64, 14, 0.32)';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 40, cy + Math.sin(a) * 40);
      ctx.lineTo(cx + Math.cos(a) * 124 + nx * 10, cy + Math.sin(a) * 124 + ny * 10);
      ctx.lineTo(cx + Math.cos(a) * 222, cy + Math.sin(a) * 222);
      ctx.lineTo(cx + Math.cos(a) * 124 - nx * 10, cy + Math.sin(a) * 124 - ny * 10);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // 脊心乳白圣光高光脉
      ctx.strokeStyle = 'rgba(255, 253, 232, 0.94)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 46, cy + Math.sin(a) * 46);
      ctx.lineTo(cx + Math.cos(a) * 214, cy + Math.sin(a) * 214);
      ctx.stroke();

      // 间位 8 道纤细次级圣芒与环间菱晶
      const ma = a + Math.PI / 8;
      const mnx = -Math.sin(ma), mny = Math.cos(ma);
      ctx.strokeStyle = 'rgba(254, 243, 199, 0.78)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ma) * 66, cy + Math.sin(ma) * 66);
      ctx.lineTo(cx + Math.cos(ma) * 176, cy + Math.sin(ma) * 176);
      ctx.stroke();
      // 外环间位菱形鎏金圣晶
      const dx = cx + Math.cos(ma) * 148, dy = cy + Math.sin(ma) * 148;
      ctx.fillStyle = 'rgba(255, 252, 220, 0.94)';
      ctx.beginPath();
      ctx.moveTo(dx + Math.cos(ma) * 12, dy + Math.sin(ma) * 12);
      ctx.lineTo(dx + mnx * 6.5, dy + mny * 6.5);
      ctx.lineTo(dx - Math.cos(ma) * 12, dy - Math.sin(ma) * 12);
      ctx.lineTo(dx - mnx * 6.5, dy - mny * 6.5);
      ctx.closePath(); ctx.fill();
      // 内环星点
      ctx.fillStyle = 'rgba(255, 250, 210, 0.88)';
      ctx.beginPath(); ctx.arc(cx + Math.cos(ma) * 98, cy + Math.sin(ma) * 98, 4.2, 0, Math.PI * 2); ctx.fill();
    }

    // 中心八瓣天界圣徽星核
    ctx.fillStyle = 'rgba(255, 253, 232, 0.92)';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const rad = i % 2 === 0 ? 44 : 18;
      const px = cx + Math.cos(a) * rad, py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath(); ctx.fill();
  }

  // 丝滑径向渐隐遮罩：100% 保证四条贴图边缘像素 alpha === 0（彻底杜绝任何方块裁剪边界！）
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  const fadeMask = ctx.createRadialGradient(cx, cy, 0, cx, cy, S * 0.488);
  fadeMask.addColorStop(0.00, 'rgba(255,255,255,1)');
  fadeMask.addColorStop(0.76, 'rgba(255,255,255,1)');
  fadeMask.addColorStop(0.91, 'rgba(255,255,255,0.48)');
  fadeMask.addColorStop(0.985, 'rgba(255,255,255,0)');
  fadeMask.addColorStop(1.00, 'rgba(255,255,255,0)');
  ctx.fillStyle = fadeMask;
  ctx.fillRect(0, 0, S, S);
  ctx.restore();

  const tex = new THREE.CanvasTexture(cv);
  _configureCanvasTex(tex, { tiled: false, srgb: true });
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}

// 自然风化花岗岩/玄武岩微肌理无缝贴图（256² 无接缝平铺矿物晶粒 + 风化岩脉节理 + 柔光石面，全局缓存共享）
export function makeNaturalRockTexture(baseHex = '#7c827b', darkHex = '#484e48') {
  const key = `natrock_${String(baseHex).toLowerCase()}_${String(darkHex).toLowerCase()}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  let seed = 8821;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  // 完整 3×3 环面无缝平铺（含四角对角包裹，杜绝任何近景峭壁/巨石接缝）
  const drawTiled = (fn, x, y, pad) => {
    const xs = [x];
    if (x < pad) xs.push(x + S);
    if (x > S - pad) xs.push(x - S);
    const ys = [y];
    if (y < pad) ys.push(y + S);
    if (y > S - pad) ys.push(y - S);
    for (let ix = 0; ix < xs.length; ix++) {
      for (let iy = 0; iy < ys.length; iy++) fn(xs[ix], ys[iy]);
    }
  };
  // 1) 无接缝水彩风化色斑与受光岩面
  for (let i = 0; i < 160; i++) {
    const x = rnd() * S, y = rnd() * S, r = 12 + rnd() * 36;
    const isDark = rnd() < 0.52;
    drawTiled((px, py) => {
      const gr = ctx.createRadialGradient(px, py, 2, px, py, r);
      gr.addColorStop(0, isDark ? darkHex : 'rgba(234,236,228,0.30)');
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = isDark ? 0.30 : 0.28;
      ctx.fillStyle = gr;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);
    }, x, y, r);
  }
  // 2) 细腻斜向沉积微岩脉与风化节理（Wave 61：完整 3×3 九宫环面无缝包裹，彻底杜绝任何长岩脉边界截断）
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 22; i++) {
    const x0 = rnd() * S, y0 = (rnd() * S + 64) % S;
    const pts = [[0, 0]];
    let ox = 0, oy = 0;
    for (let s = 0; s < 5; s++) {
      ox += 8 + rnd() * 14;
      oy += (rnd() - 0.5) * 14;
      pts.push([ox, oy]);
    }
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        const px = x0 + dx, py = y0 + dy;
        ctx.globalAlpha = 0.24;
        ctx.strokeStyle = darkHex;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(px + pts[0][0], py + pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(px + pts[k][0], py + pts[k][1]);
        ctx.stroke();
        ctx.globalAlpha = 0.20;
        ctx.strokeStyle = 'rgba(255,250,234,0.92)';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        ctx.moveTo(px + pts[0][0], py + pts[0][1] - 1.5);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(px + pts[k][0], py + pts[k][1] - 1.5);
        ctx.stroke();
      }
    }
  }
  // 3) 花岗岩微晶矿物颗粒（冷暖细砾全边无缝包裹点缀）
  for (let i = 0; i < 640; i++) {
    const x = rnd() * S, y = rnd() * S, r = 0.8 + rnd() * 1.6;
    ctx.globalAlpha = rnd() < 0.5 ? 0.24 : 0.20;
    ctx.fillStyle = rnd() < 0.54 ? 'rgba(242,240,232,0.9)' : darkHex;
    const rw = r * 1.4;
    if (x > S - rw || y > S - r) {
      drawTiled((px, py) => ctx.fillRect(px, py, rw, r), x, y, rw + 1);
    } else {
      ctx.fillRect(x, y, rw, r);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  _configureCanvasTex(tex, { tiled: true, srgb: true, repeatX: 1, repeatY: 1 });
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}

// =========================================================================
// AAA 环境物件程序化无缝 PBR 材质贴图 + 凹凸法线高度图库（全部 256² POT、3×3 环面零接缝、
// 高明度乘法友好色彩校准杜绝压黑、全局缓存 + userData.shared = true 保证 GPU +0/+0）
// =========================================================================
function _makeSeededRng(seedInit) {
  let s = (seedInit >>> 0) || 1337;
  return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
}

function _drawTorus3x3(S, x, y, pad, fn) {
  const xs = [x];
  if (x < pad) xs.push(x + S);
  if (x > S - pad) xs.push(x - S);
  const ys = [y];
  if (y < pad) ys.push(y + S);
  if (y > S - pad) ys.push(y - S);
  for (let i = 0; i < xs.length; i++) {
    for (let j = 0; j < ys.length; j++) fn(xs[i], ys[j]);
  }
}

function _finalizePbrPair(key, albedoCv, bumpCv, repeatX = 1, repeatY = 1) {
  const map = new THREE.CanvasTexture(albedoCv);
  _configureCanvasTex(map, { tiled: true, srgb: true, repeatX, repeatY });

  // 移动端对非城堡石砖的环境凹凸图降采样至 128²（节省 75% 凹凸显存，同时完整保留英雄与城堡石墙 256² 锐利度）
  let finalBumpCv = bumpCv;
  if (_IS_MOBILE_TEX && !String(key).startsWith('env_ashlar_') && bumpCv && bumpCv.width > _BUMP_TEX_RES) {
    const lean = document.createElement('canvas');
    lean.width = lean.height = _BUMP_TEX_RES;
    const lctx = lean.getContext('2d');
    if (lctx) {
      lctx.drawImage(bumpCv, 0, 0, _BUMP_TEX_RES, _BUMP_TEX_RES);
      bumpCv.width = bumpCv.height = 0;
      finalBumpCv = lean;
    }
  }
  const bumpMap = new THREE.CanvasTexture(finalBumpCv);
  _configureCanvasTex(bumpMap, { tiled: true, srgb: false, repeatX, repeatY });

  const pair = { map, bumpMap };
  _SHARED_TEX_CACHE.set(key, pair);
  return pair;
}

export function getTextureCacheStats() {
  const seenTex = new Set();
  const seenCanvas = new Set();
  let totalBytes = 0;
  let albedoCount = 0;
  let bumpCount = 0;
  let fxAndUiCount = 0;
  const visit = (tex, cat) => {
    if (!tex || !tex.isTexture || seenTex.has(tex)) return;
    seenTex.add(tex);
    if (cat === 'bump') bumpCount++;
    else if (cat === 'albedo') albedoCount++;
    else fxAndUiCount++;
    const img = tex.image;
    if (img) seenCanvas.add(img);
    const w = img?.width || 0;
    const h = img?.height || 0;
    const mipFactor = tex.generateMipmaps !== false ? 1.3333 : 1.0;
    totalBytes += w * h * 4 * mipFactor;
  };
  for (const [k, v] of _SHARED_TEX_CACHE.entries()) {
    if (!v) continue;
    if (v.isTexture) {
      const isFx = k.startsWith('glow_') || k.startsWith('soft_') || k.startsWith('moon_') || k.startsWith('cloud_') || k.startsWith('battle_decal');
      visit(v, isFx ? 'fx' : 'albedo');
    } else {
      if (v.map) visit(v.map, 'albedo');
      if (v.bumpMap) visit(v.bumpMap, 'bump');
    }
  }
  return {
    count: seenTex.size,
    approxVramMB: +(totalBytes / (1024 * 1024)).toFixed(2),
    desktopBudgetMB: 48,
    mobileBudgetMB: 18,
    byCategory: { albedoCount, bumpCount, fxAndUiCount },
    cachedEntries: _SHARED_TEX_CACHE.size,
    uniqueCanvases: seenCanvas.size,
    maxAnisotropy: MAX_TEX_ANISOTROPY,
    hiTexRes: _HI_TEX_RES,
    bumpTexRes: _BUMP_TEX_RES,
    isMobile: _IS_MOBILE_TEX,
  };
}

/** 树皮 PBR 贴图 + 纵沟凹凸图（oak / pine / charred / acacia / neutral） */
export function makeEnvBarkTextures(variant = 'oak') {
  const key = `env_bark_${variant}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const palettes = {
    oak:     { base: '#b89470', ridge: '#d2b08a', groove: '#705036', moss: '#6c8d56', seed: 1103 },
    pine:    { base: '#b6845e', ridge: '#d4a27c', groove: '#6e472d', moss: '#5d7c4a', seed: 2207 },
    charred: { base: '#9e8e86', ridge: '#bab0a8', groove: '#584a46', moss: '#b86842', seed: 3313 },
    acacia:  { base: '#c8a67e', ridge: '#e0c098', groove: '#846444', moss: '#9ea86a', seed: 4421 },
    neutral: { base: '#d6d2cc', ridge: '#ece8e2', groove: '#8e8a84', moss: '#bab8b0', seed: 5501 },
  };
  const pal = palettes[variant] || palettes.oak;
  const rnd = _makeSeededRng(pal.seed);

  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const bv = document.createElement('canvas'); bv.width = bv.height = S;
  const bctx = bv.getContext('2d');

  ctx.fillStyle = pal.base; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, S, S);

  // 纵向树皮脊与沟壑（环面无缝拼接）
  for (let i = 0; i < 42; i++) {
    const x0 = rnd() * S;
    const w = 4 + rnd() * 9;
    const pts = [];
    let cx = 0;
    const segs = 8;
    for (let s = 0; s <= segs; s++) {
      const y = (s / segs) * S;
      const sway = Math.sin((s / segs) * Math.PI * 2 + i * 0.9) * (2.5 + rnd() * 2.5);
      pts.push([cx + sway, y]);
    }
    const isRidge = i % 2 === 0;
    for (const dx of [-S, 0, S]) {
      ctx.beginPath(); bctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const px = x0 + dx + pts[k][0], py = pts[k][1];
        if (k === 0) { ctx.moveTo(px, py); bctx.moveTo(px, py); }
        else { ctx.lineTo(px, py); bctx.lineTo(px, py); }
      }
      ctx.strokeStyle = isRidge ? pal.ridge : pal.groove;
      ctx.globalAlpha = isRidge ? 0.42 : 0.48;
      ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.stroke();

      bctx.strokeStyle = isRidge ? '#d6d6d6' : '#323232';
      bctx.globalAlpha = 0.56;
      bctx.lineWidth = w * 0.92; bctx.lineCap = 'round'; bctx.stroke();
    }
  }
  // 横向树皮裂纹与零星节疤/地衣斑
  for (let i = 0; i < 95; i++) {
    const x = rnd() * S, y = rnd() * S, rw = 6 + rnd() * 14, rh = 1.5 + rnd() * 3;
    _drawTorus3x3(S, x, y, rw + 4, (px, py) => {
      ctx.globalAlpha = 0.24; ctx.fillStyle = pal.groove;
      ctx.fillRect(px, py, rw, rh);
      bctx.globalAlpha = 0.34; bctx.fillStyle = '#262626';
      bctx.fillRect(px, py, rw, rh);
    });
  }
  for (let i = 0; i < 14; i++) {
    const x = rnd() * S, y = rnd() * S, r = 5 + rnd() * 10;
    _drawTorus3x3(S, x, y, r + 2, (px, py) => {
      const gr = ctx.createRadialGradient(px, py, 1, px, py, r);
      gr.addColorStop(0, pal.moss); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.24; ctx.fillStyle = gr;
      ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
    });
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  return _finalizePbrPair(key, cv, bv, 1, 1);
}

/** 树冠叶簇/针叶 PBR 贴图 + 叶丛凹凸图（broadleaf / pine / autumn / frost / neutral，高明度适配 instanceColor） */
export function makeEnvFoliageTextures(variant = 'neutral') {
  const key = `env_foliage_${variant}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const palettes = {
    neutral:   { base: '#d8dcd4', hi: '#f4f7f0', mid: '#c6ccc2', lo: '#9aa498', needle: false, seed: 6101 },
    broadleaf: { base: '#cadcc2', hi: '#e8f4dc', mid: '#b0caaa', lo: '#7e9c7a', needle: false, seed: 6203 },
    pine:      { base: '#c4d8cc', hi: '#e4f2e8', mid: '#a8c2b2', lo: '#789886', needle: true,  seed: 6307 },
    autumn:    { base: '#e2d0b4', hi: '#f8ead0', mid: '#cca87c', lo: '#9e7c52', needle: false, seed: 6421 },
    frost:     { base: '#dae6ee', hi: '#f4f9fc', mid: '#bed0dc', lo: '#92aab8', needle: true,  seed: 6529 },
  };
  const pal = palettes[variant] || palettes.neutral;
  const rnd = _makeSeededRng(pal.seed);

  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const bv = document.createElement('canvas'); bv.width = bv.height = S;
  const bctx = bv.getContext('2d');

  ctx.fillStyle = pal.base; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#707070'; bctx.fillRect(0, 0, S, S);

  const count = pal.needle ? 340 : 240;
  for (let i = 0; i < count; i++) {
    const x = rnd() * S, y = rnd() * S;
    const ang = rnd() * Math.PI * 2;
    const rx = pal.needle ? (9 + rnd() * 11) : (7 + rnd() * 11);
    const ry = pal.needle ? (2.2 + rnd() * 2.4) : (4.5 + rnd() * 7.5);
    const layer = i / count;
    const col = layer < 0.34 ? pal.lo : (layer < 0.72 ? pal.mid : pal.hi);
    const bCol = layer < 0.34 ? '#383838' : (layer < 0.72 ? '#9a9a9a' : '#ebebeb');
    _drawTorus3x3(S, x, y, rx + 4, (px, py) => {
      ctx.save(); ctx.translate(px, py); ctx.rotate(ang);
      ctx.fillStyle = col; ctx.globalAlpha = 0.56;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      // 叶脉中心微亮筋
      ctx.strokeStyle = pal.hi; ctx.globalAlpha = 0.24; ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(-rx * 0.75, 0); ctx.lineTo(rx * 0.75, 0); ctx.stroke();
      ctx.restore();

      bctx.save(); bctx.translate(px, py); bctx.rotate(ang);
      bctx.fillStyle = bCol; bctx.globalAlpha = 0.55;
      bctx.beginPath(); bctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); bctx.fill();
      bctx.restore();
    });
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  return _finalizePbrPair(key, cv, bv, 1, 1);
}

/** 分层山岩/玄武岩/砂岩/苔石 PBR 贴图 + 岩层节理凹凸图（granite / basalt / sandstone / mossy / neutral） */
export function makeEnvCliffTextures(variant = 'granite') {
  const key = `env_cliff_${variant}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const palettes = {
    granite:   { base: '#c4c8ca', hi: '#e4e8ea', lo: '#7e848a', accent: '#98a496', seed: 7103 },
    basalt:    { base: '#a89ca2', hi: '#cabec4', lo: '#645860', accent: '#c27b56', seed: 7211 },
    sandstone: { base: '#dcc49e', hi: '#f2dec0', lo: '#a48660', accent: '#c49d68', seed: 7321 },
    mossy:     { base: '#b8c0b4', hi: '#dce2d6', lo: '#747e72', accent: '#7aa466', seed: 7433 },
    neutral:   { base: '#d2d4d6', hi: '#eef0f2', lo: '#8c9094', accent: '#b8bcc0', seed: 7541 },
  };
  const pal = palettes[variant] || palettes.granite;
  const rnd = _makeSeededRng(pal.seed);

  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const bv = document.createElement('canvas'); bv.width = bv.height = S;
  const bctx = bv.getContext('2d');

  ctx.fillStyle = pal.base; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, S, S);

  // 水平沉积岩层色带与明暗阶梯
  for (let i = 0; i < 24; i++) {
    const y0 = rnd() * S;
    const h = 4 + rnd() * 14;
    const isHi = i % 2 === 0;
    for (const dy of [-S, 0, S]) {
      ctx.globalAlpha = 0.24; ctx.fillStyle = isHi ? pal.hi : pal.lo;
      ctx.fillRect(0, y0 + dy, S, h);
      bctx.globalAlpha = 0.32; bctx.fillStyle = isHi ? '#c8c8c8' : '#404040';
      bctx.fillRect(0, y0 + dy, S, h);
    }
  }
  // 块状风化岩面斑块与苔藓/矿脉
  for (let i = 0; i < 120; i++) {
    const x = rnd() * S, y = rnd() * S, r = 10 + rnd() * 28;
    const roll = rnd();
    const col = roll < 0.42 ? pal.lo : (roll < 0.80 ? pal.hi : pal.accent);
    const bCol = roll < 0.42 ? '#444444' : '#cccccc';
    _drawTorus3x3(S, x, y, r + 2, (px, py) => {
      const gr = ctx.createRadialGradient(px, py, 2, px, py, r);
      gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.28; ctx.fillStyle = gr;
      ctx.fillRect(px - r, py - r, r * 2, r * 2);

      const bgr = bctx.createRadialGradient(px, py, 2, px, py, r);
      bgr.addColorStop(0, bCol); bgr.addColorStop(1, 'rgba(128,128,128,0)');
      bctx.globalAlpha = 0.30; bctx.fillStyle = bgr;
      bctx.fillRect(px - r, py - r, r * 2, r * 2);
    });
  }
  // 清晰折线岩石裂缝与上沿高光脊（严格 3×3 无缝）
  ctx.lineCap = 'round'; bctx.lineCap = 'round';
  for (let i = 0; i < 24; i++) {
    const x0 = rnd() * S, y0 = rnd() * S;
    const pts = [[0, 0]];
    let ox = 0, oy = 0;
    for (let s = 0; s < 5; s++) { ox += 9 + rnd() * 14; oy += (rnd() - 0.5) * 16; pts.push([ox, oy]); }
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
      ctx.beginPath(); bctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const px = x0 + dx + pts[k][0], py = y0 + dy + pts[k][1];
        if (k === 0) { ctx.moveTo(px, py); bctx.moveTo(px, py); }
        else { ctx.lineTo(px, py); bctx.lineTo(px, py); }
      }
      ctx.strokeStyle = pal.lo; ctx.globalAlpha = 0.38; ctx.lineWidth = 2.0; ctx.stroke();
      bctx.strokeStyle = '#1c1c1c'; bctx.globalAlpha = 0.65; bctx.lineWidth = 2.4; bctx.stroke();

      ctx.beginPath();
      for (let k = 0; k < pts.length; k++) {
        const px = x0 + dx + pts[k][0], py = y0 + dy + pts[k][1] - 1.8;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = pal.hi; ctx.globalAlpha = 0.28; ctx.lineWidth = 1.2; ctx.stroke();
    }
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  return _finalizePbrPair(key, cv, bv, 1, 1);
}

/** 建筑条石/城堡石砖/神庙砂岩/黑曜砌石 PBR 贴图 + 砖缝浮雕凹凸图 */
export function makeEnvAshlarTextures(variant = 'castle') {
  const key = `env_ashlar_${variant}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const palettes = {
    castle:    { base: '#d2ccc2', hi: '#eae4da', lo: '#9c9488', mortar: '#726a5e', seed: 8101 },
    ruin:      { base: '#c4c2b8', hi: '#dedcd0', lo: '#8c8c80', mortar: '#666a5c', seed: 8209 },
    sandstone: { base: '#e2cba4', hi: '#f4e2c2', lo: '#b69870', mortar: '#886e4c', seed: 8317 },
    obsidian:  { base: '#a0949c', hi: '#c2b6be', lo: '#6a5e66', mortar: '#443a42', seed: 8423 },
    neutral:   { base: '#dad8d4', hi: '#f0eee8', lo: '#a6a4a0', mortar: '#787672', seed: 8527 },
  };
  const pal = palettes[variant] || palettes.castle;
  const rnd = _makeSeededRng(pal.seed);

  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const bv = document.createElement('canvas'); bv.width = bv.height = S;
  const bctx = bv.getContext('2d');

  ctx.fillStyle = pal.mortar; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#242424'; bctx.fillRect(0, 0, S, S);

  const rows = 8, cols = 4;
  const rh = S / rows, cw = S / cols;
  for (let r = 0; r < rows; r++) {
    const offX = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * cw + offX;
      const by = r * rh;
      const pad = 2.2;
      const shade = rnd();
      ctx.fillStyle = shade < 0.33 ? pal.lo : (shade < 0.68 ? pal.base : pal.hi);
      ctx.fillRect(bx + pad, by + pad, cw - pad * 2, rh - pad * 2);
      // 砖块上/左微倒角受光边
      ctx.fillStyle = pal.hi; ctx.globalAlpha = 0.42;
      ctx.fillRect(bx + pad, by + pad, cw - pad * 2, 2.2);
      ctx.fillRect(bx + pad, by + pad, 2.0, rh - pad * 2);
      ctx.fillStyle = pal.lo; ctx.globalAlpha = 0.34;
      ctx.fillRect(bx + pad, by + rh - pad - 2.2, cw - pad * 2, 2.2);
      ctx.globalAlpha = 1;

      const bVal = 175 + Math.floor(shade * 55);
      bctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bctx.fillRect(bx + pad, by + pad, cw - pad * 2, rh - pad * 2);
      bctx.strokeStyle = '#ffffff'; bctx.lineWidth = 1.2; bctx.globalAlpha = 0.35;
      bctx.strokeRect(bx + pad + 1, by + pad + 1, cw - pad * 2 - 2, rh - pad * 2 - 2);
      bctx.globalAlpha = 1;
    }
  }
  // 细石砾与风化蚀痕
  for (let i = 0; i < 480; i++) {
    const x = rnd() * S, y = rnd() * S, sz = 1 + rnd() * 2;
    ctx.globalAlpha = 0.16; ctx.fillStyle = rnd() < 0.5 ? pal.lo : pal.hi;
    ctx.fillRect(x, y, sz, sz);
    bctx.globalAlpha = 0.20; bctx.fillStyle = rnd() < 0.5 ? '#555555' : '#e0e0e0';
    bctx.fillRect(x, y, sz, sz);
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  return _finalizePbrPair(key, cv, bv, 1, 1);
}

/** 风化木板/船壳/码头橡木 PBR 贴图 + 板缝木纹铆钉凹凸图 */
export function makeEnvTimberTextures(variant = 'weathered') {
  const key = `env_timber_${variant}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const palettes = {
    weathered: { base: '#c4a47e', hi: '#ddc09c', lo: '#8c6e4e', seam: '#5e462e', seed: 9103 },
    oak:       { base: '#b8885a', hi: '#d4a678', lo: '#7e5834', seam: '#50341c', seed: 9209 },
    hull:      { base: '#a8784e', hi: '#c6986c', lo: '#724c2c', seam: '#462a16', seed: 9311 },
    neutral:   { base: '#d6d0c8', hi: '#ece6de', lo: '#9e9890', seam: '#6e6860', seed: 9419 },
  };
  const pal = palettes[variant] || palettes.weathered;
  const rnd = _makeSeededRng(pal.seed);

  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const bv = document.createElement('canvas'); bv.width = bv.height = S;
  const bctx = bv.getContext('2d');

  const planks = 6;
  const ph = S / planks;
  for (let p = 0; p < planks; p++) {
    const py = p * ph;
    const tone = rnd();
    ctx.fillStyle = tone < 0.35 ? pal.lo : (tone < 0.72 ? pal.base : pal.hi);
    ctx.fillRect(0, py, S, ph);
    const bvShade = 168 + Math.floor(tone * 48);
    bctx.fillStyle = `rgb(${bvShade},${bvShade},${bvShade})`;
    bctx.fillRect(0, py, S, ph);

    // 纵向木纹纤维
    for (let g = 0; g < 18; g++) {
      const gy = py + 2 + rnd() * (ph - 4);
      ctx.strokeStyle = g % 2 ? pal.hi : pal.lo; ctx.globalAlpha = 0.22; ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const wy = gy + Math.sin((x / S) * Math.PI * 2 + g) * 1.4;
        if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
      }
      ctx.stroke();

      bctx.strokeStyle = g % 2 ? '#e0e0e0' : '#707070'; bctx.globalAlpha = 0.26; bctx.lineWidth = 1.2;
      bctx.beginPath();
      for (let x = 0; x <= S; x += 16) {
        const wy = gy + Math.sin((x / S) * Math.PI * 2 + g) * 1.4;
        if (x === 0) bctx.moveTo(x, wy); else bctx.lineTo(x, wy);
      }
      bctx.stroke();
    }
    // 水平板缝与铁钉头
    ctx.globalAlpha = 0.85; ctx.fillStyle = pal.seam; ctx.fillRect(0, py, S, 2.5);
    bctx.globalAlpha = 0.90; bctx.fillStyle = '#1e1e1e'; bctx.fillRect(0, py, S, 2.8);
    const jointX = ((p * 97 + 40) % (S - 32)) + 16;
    ctx.fillRect(jointX, py, 2.2, ph);
    bctx.fillRect(jointX, py, 2.4, ph);
    for (const nx of [jointX - 7, jointX + 9]) {
      for (const ny of [py + 8, py + ph - 8]) {
        ctx.fillStyle = pal.seam; ctx.beginPath(); ctx.arc(nx, ny, 2.2, 0, Math.PI * 2); ctx.fill();
        bctx.fillStyle = '#f2f2f2'; bctx.beginPath(); bctx.arc(nx, ny, 2.4, 0, Math.PI * 2); bctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  return _finalizePbrPair(key, cv, bv, 1, 1);
}

/** 帆布/军旗/锦标赛大帐织物 PBR 贴图 + 经纬织纹与缝线凹凸图 */
export function makeEnvFabricTextures(variant = 'sail') {
  const key = `env_fabric_${variant}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const palettes = {
    sail:   { base: '#ece4d2', hi: '#f8f2e4', lo: '#cfc2a8', seam: '#b0a084', seed: 10103 },
    banner: { base: '#e2e2e2', hi: '#f6f6f6', lo: '#bebebe', seam: '#9e9e9e', seed: 10211 },
    tent:   { base: '#e8e2d6', hi: '#f8f4ec', lo: '#c8bfb0', seam: '#a89c8a', seed: 10313 },
  };
  const pal = palettes[variant] || palettes.sail;
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const bv = document.createElement('canvas'); bv.width = bv.height = S;
  const bctx = bv.getContext('2d');

  ctx.fillStyle = pal.base; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#808080'; bctx.fillRect(0, 0, S, S);

  // 细腻经纬亚麻织纹
  for (let i = 0; i < S; i += 4) {
    ctx.globalAlpha = 0.14; ctx.fillStyle = (i % 8 === 0) ? pal.hi : pal.lo;
    ctx.fillRect(i, 0, 2, S); ctx.fillRect(0, i, S, 2);
    bctx.globalAlpha = 0.22; bctx.fillStyle = (i % 8 === 0) ? '#b8b8b8' : '#585858';
    bctx.fillRect(i, 0, 2, S); bctx.fillRect(0, i, S, 2);
  }
  // 缝制拼幅线与褶皱微影
  for (let p = 0; p < 4; p++) {
    const sy = p * (S / 4);
    ctx.globalAlpha = 0.35; ctx.fillStyle = pal.seam; ctx.fillRect(0, sy, S, 2);
    bctx.globalAlpha = 0.55; bctx.fillStyle = '#363636'; bctx.fillRect(0, sy, S, 2.5);
    ctx.globalAlpha = 0.20; ctx.fillStyle = pal.hi; ctx.fillRect(0, sy + 2.5, S, 3);
    bctx.globalAlpha = 0.45; bctx.fillStyle = '#dcdcdc'; bctx.fillRect(0, sy + 2.5, S, 3);
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  return _finalizePbrPair(key, cv, bv, 1, 1);
}

/** 高山积雪风蚀波纹 PBR 贴图 + 霜雪起伏凹凸图 */
export function makeEnvSnowTextures() {
  const key = 'env_snow_crust';
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 256;
  const rnd = _makeSeededRng(11213);
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const bv = document.createElement('canvas'); bv.width = bv.height = S;
  const bctx = bv.getContext('2d');

  ctx.fillStyle = '#e8f1f8'; ctx.fillRect(0, 0, S, S);
  bctx.fillStyle = '#888888'; bctx.fillRect(0, 0, S, S);

  for (let i = 0; i < 65; i++) {
    const x = rnd() * S, y = rnd() * S, rx = 18 + rnd() * 34, ry = 5 + rnd() * 10;
    const isHi = i % 2 === 0;
    _drawTorus3x3(S, x, y, rx + 4, (px, py) => {
      ctx.fillStyle = isHi ? '#ffffff' : '#c8dceb';
      ctx.globalAlpha = 0.28;
      ctx.beginPath(); ctx.ellipse(px, py, rx, ry, -0.18, 0, Math.PI * 2); ctx.fill();
      bctx.fillStyle = isHi ? '#d4d4d4' : '#585858';
      bctx.globalAlpha = 0.34;
      bctx.beginPath(); bctx.ellipse(px, py, rx, ry, -0.18, 0, Math.PI * 2); bctx.fill();
    });
  }
  for (let i = 0; i < 240; i++) {
    const x = rnd() * S, y = rnd() * S;
    ctx.globalAlpha = 0.45; ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, 1.5, 1.5);
    bctx.globalAlpha = 0.45; bctx.fillStyle = '#f8f8f8'; bctx.fillRect(x, y, 1.5, 1.5);
  }
  ctx.globalAlpha = 1; bctx.globalAlpha = 1;
  return _finalizePbrPair(key, cv, bv, 1, 1);
}
