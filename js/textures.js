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
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}

// 战场六边形战术格手绘微浮雕表面纹理（512² 精准对齐 ExtrudeGeometry 六边形顶面 UV：手绘石/草微浮雕 + 暖阳倒角边缘高光 + 零摩尔纹高战术可读性）
export function makeHexTileTexture(biome = null) {
  const cacheKey = biome ? `hex_tile_${biome}` : 'hex_tile';
  if (_SHARED_TEX_CACHE.has(cacheKey)) return _SHARED_TEX_CACHE.get(cacheKey);
  const S = 512;
  const cx = S * 0.5, cy = S * 0.5;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');

  // 保持高明度中性暖白底（均值 ~0.91），确保草地/古林/焦土/火山/攻城五大地貌底色与移动/攻击/AoE 战术高亮100%鲜明可读
  const biomeTint = {
    grass:  ['#eeede3', 'rgba(222,238,206,0.22)', 'rgba(154,174,140,0.18)', 'rgba(255,252,234,0.58)'],
    forest: ['#e8ebe2', 'rgba(206,228,196,0.24)', 'rgba(136,158,132,0.20)', 'rgba(248,252,238,0.54)'],
    waste:  ['#f0eadc', 'rgba(246,230,196,0.24)', 'rgba(182,160,130,0.20)', 'rgba(255,248,224,0.58)'],
    dragon: ['#e5e2e6', 'rgba(216,198,200,0.18)', 'rgba(132,118,128,0.22)', 'rgba(255,232,208,0.52)'],
    siege:  ['#edeae1', 'rgba(244,238,224,0.24)', 'rgba(154,146,134,0.22)', 'rgba(255,250,232,0.62)'],
  }[biome] || ['#eeece4', 'rgba(250,247,236,0.22)', 'rgba(162,158,146,0.18)', 'rgba(255,253,240,0.60)'];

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
    // 极淡有机手绘石板微脉（提升各生态六角格工艺浮雕感而不抢戏）
    for (let i = 0; i < 14; i++) {
      const x0 = 96 + rnd() * (S - 192), y0 = 96 + rnd() * (S - 192);
      const a = rnd() * Math.PI * 2, l = 28 + rnd() * 44;
      const mx = x0 + Math.cos(a) * l * 0.5 + (rnd() - 0.5) * 14;
      const my = y0 + Math.sin(a) * l * 0.5 + (rnd() - 0.5) * 14;
      const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l;
      ctx.strokeStyle = 'rgba(138, 134, 122, 0.11)';
      ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(mx, my, x1, y1); ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 253, 244, 0.22)';
      ctx.lineWidth = 1.0;
      ctx.beginPath(); ctx.moveTo(x0 - 1.2, y0 - 1.2); ctx.quadraticCurveTo(mx - 1.2, my - 1.2, x1 - 1.2, y1 - 1.2); ctx.stroke();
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
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.5, 0.5);
  tex.offset.set(0.5, 0.5);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set(cacheKey, tex);
  return tex;
}

// 攻城方石广场无缝手绘纹理（512² 倒角石砖微浮雕 + 暖阳石沿高光 + 柔砂灰缝，共享缓存零泄漏）
export function makeSiegeCobbleTexture(repeat = 6) {
  const key = `siege_cobble_${repeat}`;
  if (_SHARED_TEX_CACHE.has(key)) return _SHARED_TEX_CACHE.get(key);
  const S = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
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

  for (let row = 0; row < rows; row++) {
    const off = (row % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const shade = (rnd() - 0.5) * 1.1;
      drawStone(col * cw + off, row * rh, cw, rh, shade);
    }
  }
  // 细微风化石砾与淡苔手绘点缀
  for (let i = 0; i < 620; i++) {
    const x = rnd() * S, y = rnd() * S, rad = 0.9 + rnd() * 1.8;
    ctx.fillStyle = rnd() < 0.52 ? 'rgba(252,248,236,0.22)' : 'rgba(98,94,84,0.20)';
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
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
        // C1 连续三次 Hermite smoothstep 径向衰减 + 柔光高核混合（0 折点零色带）
        const sm = d * d * (3 - 2 * d);
        const s = 1 - sm;
        const core = Math.pow(s, 3.2);
        const halo = s * s;
        const raw = Math.min(1, 0.42 * core + 0.58 * halo);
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
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set('soft_particle', tex);
  return tex;
}

// 水面波纹纹理（可滚动，共享缓存零泄漏）
export function makeWaterTexture() {
  if (_SHARED_TEX_CACHE.has('water_tex')) return _SHARED_TEX_CACHE.get('water_tex');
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
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set('water_tex', tex);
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

// 发光球精灵（太阳/光点/尘土，底层贴图共享缓存零泄漏）
export function makeGlowSprite(inner = 'rgba(255,240,200,1)', outer = 'rgba(255,200,80,0)', size = 128) {
  const key = `glow_${inner}_${outer}_${size}`;
  let tex = _SHARED_TEX_CACHE.get(key);
  if (!tex) {
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.55, inner.replace(/[\d.]+\)$/, '0.35)'));
    grad.addColorStop(1, outer);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    _SHARED_TEX_CACHE.set(key, tex);
  }
  return new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, fog: false,
  }));
}

// 月亮精灵（共享纹理缓存零泄漏）
export function makeMoonSprite() {
  let tex = _SHARED_TEX_CACHE.get('moon_sprite');
  if (!tex) {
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
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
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

    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    _SHARED_TEX_CACHE.set('cloud_sprite', tex);
  }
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

// 自然风化花岗岩/玄武岩微肌理无缝贴图（256² 无接缝平铺矿物晶粒 + 风化岩脉节理 + 柔光石面，全局缓存共享）
export function makeNaturalRockTexture(baseHex = '#7c827b', darkHex = '#484e48') {
  const key = `natrock_${baseHex}_${darkHex}`;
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
  // 2) 细腻斜向沉积微岩脉与风化节理（带浅色边缘反光，绝不出现人工砌砖直线）
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < 22; i++) {
    const x0 = rnd() * S, y0 = rnd() * S;
    const pts = [[0, 0]];
    let ox = 0, oy = 0;
    for (let s = 0; s < 5; s++) {
      ox += 8 + rnd() * 14;
      oy += (rnd() - 0.5) * 14;
      pts.push([ox, oy]);
    }
    drawTiled((px, py) => {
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
    }, x0, y0, 76);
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
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  _SHARED_TEX_CACHE.set(key, tex);
  return tex;
}
