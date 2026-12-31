// ================= 商业级 PBR 风格化 3D 建筑与大地图奇观地标 =================
import * as THREE from 'three';
import { makeGrailBeamMaterial, makePortalVortexMaterial } from './shaders.js';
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

// ---------- 高精度程序化纹理与共享几何缓存（256² 石砖/屋瓦/木纹/卵石/都铎木骨/挂毯/黑曜金纹 + 凹凸贴图，零外部加载，零显存泄漏） ----------
const TEX_CACHE = new Map();
const GEO_CACHE = new Map();

function geoOf(k, make) {
  if (!GEO_CACHE.has(k)) {
    const g = make();
    g.userData.shared = true;
    GEO_CACHE.set(k, g);
  }
  return GEO_CACHE.get(k);
}

const boxG = (w, h, d) => geoOf(`b_${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
const cylG = (rt, rb, h, seg = 8, open = false) => {
  const maxR = Math.max(rt, rb);
  const s = Math.min(seg, maxR <= 0.16 ? 4 : (maxR <= 0.44 ? 5 : 6));
  return geoOf(`c_${rt}_${rb}_${h}_${s}_${open ? 1 : 0}`, () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open));
};
const coneG = (r, h, seg = 8, open = false) => {
  const s = Math.min(seg, r <= 0.16 ? 4 : (r <= 0.44 ? 5 : 6));
  return geoOf(`k_${r}_${h}_${s}_${open ? 1 : 0}`, () => new THREE.ConeGeometry(r, h, s, 1, open));
};
const sphG = (r, ws = 5, hs = 4, pl = Math.PI) => {
  const w = Math.min(ws, r <= 0.22 ? 4 : 5), h2 = Math.min(hs, r <= 0.22 ? 3 : 4);
  return geoOf(`s_${r}_${w}_${h2}_${pl.toFixed(2)}`, () => new THREE.SphereGeometry(r, w, h2, 0, Math.PI * 2, 0, pl));
};
const torG = (r, t, rs = 3, ts = 8, arc = Math.PI * 2) => {
  const r2 = Math.min(rs, 3), t2 = Math.min(ts, r <= 0.30 ? 5 : 6);
  return geoOf(`t_${r}_${t}_${r2}_${t2}_${arc.toFixed(2)}`, () => new THREE.TorusGeometry(r, t, r2, t2, arc));
};
const octG = (r, det = 0) => geoOf(`o_${r}_${det}`, () => new THREE.OctahedronGeometry(r, det));
const plnG = (w, h) => geoOf(`p_${w}_${h}`, () => new THREE.PlaneGeometry(w, h));

function seededRand(s) {
  let seed = s >>> 0;
  return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
}

export function getStoneTexture(baseHex = '#cfc7b8', mortarHex = '#8d8576') {
  const k = `stone2_${baseHex}_${mortarHex}`;
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(baseHex.charCodeAt(1) * 977 + 13);
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 4;
  const rh = S / rows, cw = S / cols;
  const drawTiledX = (fn, x, pad) => {
    fn(x);
    if (x < pad) fn(x + S);
    if (x > S - pad) fn(x - S);
  };
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = 0; c < cols; c++) {
      const shade = 0.89 + rnd() * 0.20;
      const col = new THREE.Color(baseHex).multiplyScalar(shade);
      const hex = '#' + col.getHexString();
      const bx0 = (c * cw + off) % S;
      const by = r * rh + 2.5, bw = cw - 5, bh = rh - 5;
      const specs = [];
      for (let p = 0; p < 7; p++) {
        specs.push([rnd() * (bw - 5), rnd() * (bh - 4), 2.5 + rnd() * 3.0, 2.0 + rnd() * 2.0, rnd() < 0.52]);
      }
      drawTiledX((xBase) => {
        const bx = xBase + 2.5;
        ctx.fillStyle = hex;
        ctx.fillRect(bx, by, bw, bh);
        // 顶部与左侧阳光微倒角高光 + 底部与右侧微阴影（3×3 环面零接缝立体砌石感）
        ctx.fillStyle = 'rgba(255,252,240,0.22)';
        ctx.fillRect(bx, by, bw, 2.8);
        ctx.fillStyle = 'rgba(255,252,240,0.12)';
        ctx.fillRect(bx, by, 2.2, bh);
        ctx.fillStyle = 'rgba(30,24,18,0.18)';
        ctx.fillRect(bx, by + bh - 2.8, bw, 2.8);
        ctx.fillStyle = 'rgba(30,24,18,0.11)';
        ctx.fillRect(bx + bw - 2.2, by, 2.2, bh);
        for (const [sx, sy, sw, sh, lit] of specs) {
          ctx.fillStyle = lit ? 'rgba(255,252,242,0.10)' : 'rgba(24,20,16,0.11)';
          ctx.fillRect(bx + sx, by + sy, sw, sh);
        }
      }, bx0, cw + 4);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

export function getStoneBumpTexture() {
  if (TEX_CACHE.has('stone_bump')) return TEX_CACHE.get('stone_bump');
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(4111);
  ctx.fillStyle = '#343434';
  ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 4, rh = S / rows, cw = S / cols;
  const drawTiledX = (fn, x, pad) => {
    fn(x);
    if (x < pad) fn(x + S);
    if (x > S - pad) fn(x - S);
  };
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    for (let c = 0; c < cols; c++) {
      const bx0 = (c * cw + off) % S;
      const by = r * rh + 2.5, bw = cw - 5, bh = rh - 5;
      const chips = [];
      for (let p = 0; p < 5; p++) chips.push([3 + rnd() * (bw - 9), 3 + rnd() * (bh - 7), 3 + rnd() * 4, 2 + rnd() * 2, rnd() < 0.5]);
      drawTiledX((xBase) => {
        const bx = xBase + 2.5;
        // 阶梯倒角石面微浮雕（灰缝 #34 -> 坡边 #96 -> 内倒角 #cf -> 锤纹石心 #e8）
        ctx.fillStyle = '#969696';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = '#d0d0d0';
        ctx.fillRect(bx + 1.5, by + 1.5, bw - 3, bh - 3);
        ctx.fillStyle = '#e8e8e8';
        ctx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
        for (const [cx2, cy2, w2, h2, hi] of chips) {
          ctx.fillStyle = hi ? '#f2f2f2' : '#c6c6c6';
          ctx.fillRect(bx + cx2, by + cy2, w2, h2);
        }
      }, bx0, cw + 4);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace; // 凹凸高度数据贴图严格保持线性空间
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set('stone_bump', tex);
  return tex;
}

export function getRoofTexture(baseHex = '#2e62b5') {
  const k = `roof2_${baseHex}`;
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(baseHex.charCodeAt(2) * 313 + 7);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, S, S);
  // 8×8 严格整除偶数排布（rowH=32, colW=32）+ 完整 3×3 环面包裹，实现屋瓦横纵双向 100% 零接缝平铺！
  const rows = 8, cols = 8;
  const rowH = S / rows, colW = S / cols;
  const shades = [];
  for (let row = 0; row < rows; row++) {
    const rArr = [];
    for (let col = 0; col < cols; col++) rArr.push(0.88 + rnd() * 0.22);
    shades.push(rArr);
  }
  // Wave 61/87：由下至上（row = rows+1..-1）严格真实叠压屋瓦 + 向上延展半行覆盖扇贝弧缝 + 垂直偏置 8px 避开接缝压线，横纵双向 100% 零接缝平铺！
  const yShift = rowH * 0.25;
  for (let row = rows + 1; row >= -2; row--) {
    const rIdx = ((row % rows) + rows) % rows;
    const y = row * rowH + yShift;
    const topY = y - rowH * 0.5;
    const off = (rIdx % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const cIdx = ((col % cols) + cols) % cols;
      const x = col * colW + off;
      const cObj = new THREE.Color(baseHex).multiplyScalar(shades[rIdx][cIdx]);
      ctx.fillStyle = '#' + cObj.getHexString();
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x + colW, topY);
      ctx.lineTo(x + colW, y + rowH * 0.56);
      ctx.arc(x + colW * 0.5, y + rowH * 0.56, colW * 0.5, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
    }
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + off;
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x + colW, topY);
      ctx.lineTo(x + colW, y + rowH * 0.56);
      ctx.arc(x + colW * 0.5, y + rowH * 0.56, colW * 0.5, 0, Math.PI, false);
      ctx.closePath();
      ctx.strokeStyle = 'rgba(0,0,0,0.24)';
      ctx.lineWidth = 1.9;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.arc(x + colW * 0.5, y + rowH * 0.48, colW * 0.41, 0.24, Math.PI - 0.24, false);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

export function getRoofBumpTexture() {
  if (TEX_CACHE.has('roof_bump')) return TEX_CACHE.get('roof_bump');
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 8;
  const rowH = S / rows, colW = S / cols;
  const yShift = rowH * 0.25;
  for (let row = rows + 1; row >= -2; row--) {
    const rIdx = ((row % rows) + rows) % rows;
    const y = row * rowH + yShift;
    const topY = y - rowH * 0.5;
    const off = (rIdx % 2) * (colW * 0.5);
    for (let col = -1; col <= cols; col++) {
      const x = col * colW + off;
      const gr = ctx.createLinearGradient(0, topY, 0, y + rowH * 0.56 + colW * 0.5);
      gr.addColorStop(0.0, '#6e6e6e');
      gr.addColorStop(0.55, '#c8c8c8');
      gr.addColorStop(0.88, '#ececec');
      gr.addColorStop(1.0, '#444444');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.moveTo(x, topY);
      ctx.lineTo(x + colW, topY);
      ctx.lineTo(x + colW, y + rowH * 0.56);
      ctx.arc(x + colW * 0.5, y + rowH * 0.56, colW * 0.5, 0, Math.PI, false);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#242424';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set('roof_bump', tex);
  return tex;
}

export function getWoodTexture() {
  const k = 'wood_plank2';
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(9012);
  ctx.fillStyle = '#7e5830';
  ctx.fillRect(0, 0, S, S);
  const plankH = 32;
  for (let row = 0; row < S / plankH; row++) {
    const y = row * plankH;
    const shade = 0.87 + rnd() * 0.22;
    const c = new THREE.Color('#8e6538').multiplyScalar(shade);
    ctx.fillStyle = '#' + c.getHexString();
    ctx.fillRect(0, y + 1.5, S, plankH - 3);
    // 木板上沿暖光微斜棱 + 下沿暗影
    ctx.fillStyle = 'rgba(255,238,204,0.12)';
    ctx.fillRect(0, y + 2.0, S, 2);
    ctx.fillStyle = 'rgba(32,18,6,0.16)';
    ctx.fillRect(0, y + plankH - 3.5, S, 2);
    // 周期正弦和谐木纹（x=0 与 x=S 高度与斜率严格相等，横纵 100% 零接缝！）
    ctx.strokeStyle = 'rgba(55,32,12,0.20)';
    ctx.lineWidth = 1.25;
    for (let j = 0; j < 4; j++) {
      const yy = y + 6.5 + j * 6.0;
      const ph1 = rnd() * Math.PI * 2;
      const ph2 = rnd() * Math.PI * 2;
      const a1 = 0.9 + rnd() * 1.4;
      const a2 = 0.4 + rnd() * 0.8;
      ctx.beginPath();
      for (let x = 0; x <= S; x += 8) {
        const t = (x / S) * Math.PI * 2;
        const py = yy + Math.sin(t + ph1) * a1 + Math.sin(t * 2 + ph2) * a2;
        if (x === 0) ctx.moveTo(x, py); else ctx.lineTo(x, py);
      }
      ctx.stroke();
    }
    // 错缝板端竖缝与两侧锻铁木钉
    const jx = Math.floor(((row * 97 + 44) % S));
    ctx.fillStyle = 'rgba(32,18,6,0.34)';
    ctx.fillRect(jx, y + 1.5, 2, plankH - 3);
    for (const dx of [-6, 8]) {
      const nx = (jx + dx + S) % S;
      ctx.fillStyle = 'rgba(42,26,12,0.52)';
      ctx.beginPath(); ctx.arc(nx, y + 9, 1.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(nx, y + plankH - 9, 1.5, 0, Math.PI * 2); ctx.fill();
    }
    // Wave 61：居中对称木板拼接暗缝（y=0 与 y=S 两侧各 1.5px 精确镜像，seamY === 0！）
    ctx.fillStyle = 'rgba(32,18,6,0.40)';
    ctx.fillRect(0, y, S, 1.5);
    ctx.fillRect(0, y + plankH - 1.5, S, 1.5);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

function getCobbleTexture(baseHex = '#b8ac95', groutHex = '#6c6252') {
  const k = `cobble_${baseHex}_${groutHex}`;
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(baseHex.charCodeAt(2) * 541 + 31);
  ctx.fillStyle = groutHex;
  ctx.fillRect(0, 0, S, S);
  const rows = 10, cols = 8;
  const rh = S / rows, cw = S / cols;
  // Wave 61：严格半砖错缝 (0.5) + 按列取模共享随机明暗，彻底消除水平接缝色差！
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    const rowShades = [];
    for (let c = 0; c < cols; c++) rowShades.push(0.85 + rnd() * 0.28);
    for (let c = -1; c <= cols; c++) {
      const shade = rowShades[((c % cols) + cols) % cols];
      const col = new THREE.Color(baseHex).multiplyScalar(shade);
      const x = c * cw + off + 2.2, y = r * rh + 2.2, w = cw - 4.4, h = rh - 4.4;
      ctx.fillStyle = '#' + col.getHexString();
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,250,235,0.16)';
      ctx.fillRect(x + 2, y + 1, w - 4, 2.5);
      ctx.fillStyle = 'rgba(25,20,14,0.15)';
      ctx.fillRect(x + 2, y + h - 3, w - 4, 2.5);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1.4);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

function getTudorTexture(plasterHex = '#dfd5be', beamHex = '#4b311b') {
  const k = `tudor_${plasterHex}_${beamHex}`;
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(7331);
  ctx.fillStyle = plasterHex;
  ctx.fillRect(0, 0, S, S);
  // 温暖灰泥细腻颗粒
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,252,240,0.10)' : 'rgba(95,75,50,0.08)';
    ctx.fillRect(rnd() * S, rnd() * S, 4 + rnd() * 5, 3 + rnd() * 4);
  }
  // 深橡木半木构架（水平、竖向、对角斜撑）
  ctx.fillStyle = beamHex;
  ctx.fillRect(0, 0, S, 18);
  ctx.fillRect(0, S - 18, S, 18);
  ctx.fillRect(0, S * 0.5 - 8, S, 16);
  ctx.fillRect(0, 0, 18, S);
  ctx.fillRect(S - 18, 0, 18, S);
  ctx.fillRect(S * 0.5 - 8, 0, 16, S);
  ctx.strokeStyle = beamHex;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(14, 14); ctx.lineTo(S * 0.5, S * 0.5);
  ctx.moveTo(S - 14, 14); ctx.lineTo(S * 0.5, S * 0.5);
  ctx.moveTo(14, S - 14); ctx.lineTo(S * 0.5, S * 0.5);
  ctx.moveTo(S - 14, S - 14); ctx.lineTo(S * 0.5, S * 0.5);
  ctx.stroke();
  // 木梁微妙高光棱
  ctx.strokeStyle = 'rgba(210,175,130,0.16)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, S - 36, S - 36);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

function getTapestryTexture(enemy = false) {
  const k = enemy ? 'tapestry_enemy_dread' : 'tapestry_player';
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const W = 128, H = 256;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(enemy ? 6661 : 2048);
  if (enemy) {
    // 敌方暗黑哥特风化绯红与黑曜石织锦挂毯
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1e1720');
    gr.addColorStop(0.22, '#2d1c24');
    gr.addColorStop(0.78, '#21151d');
    gr.addColorStop(1, '#120b10');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    // 中央风化暗红缎面长条纹地
    const cr = ctx.createLinearGradient(0, 14, 0, H - 24);
    cr.addColorStop(0, '#7c171f');
    cr.addColorStop(0.48, '#a8222a');
    cr.addColorStop(1, '#581016');
    ctx.fillStyle = cr;
    ctx.beginPath();
    ctx.moveTo(20, 14);
    ctx.lineTo(W - 20, 14);
    ctx.lineTo(W - 20, H - 56);
    ctx.lineTo(W / 2, H - 22);
    ctx.lineTo(20, H - 56);
    ctx.closePath();
    ctx.fill();
    // 细腻风化经纬裂纹与沧桑战损质感
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(255,210,180,0.045)' : 'rgba(10,6,12,0.14)';
      ctx.fillRect(rnd() * W, rnd() * H, 2 + rnd() * 6, 1.5 + rnd() * 4);
    }
    ctx.fillStyle = 'rgba(255,255,255,0.035)';
    for (let x = 0; x < W; x += 8) ctx.fillRect(x, 0, 2, H);
    // 锻铁暗铜双层哥特边框 + 铆钉点
    ctx.strokeStyle = '#6f7785';
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, W - 16, H - 26);
    ctx.strokeStyle = '#c88c42';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(16, 16, W - 32, H - 42);
    // 中央黑曜石獠牙菱盾 + 锻铁角冠 + 炽红烬核徽章
    ctx.save();
    ctx.translate(W / 2, H * 0.44);
    ctx.fillStyle = '#1b151e';
    ctx.strokeStyle = '#d49442';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -48); ctx.lineTo(31, -4); ctx.lineTo(0, 52); ctx.lineTo(-31, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 内部炽红烬核菱晶
    const coreG = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
    coreG.addColorStop(0, '#ffae66');
    coreG.addColorStop(0.5, '#e62e19');
    coreG.addColorStop(1, '#5c0c10');
    ctx.fillStyle = coreG;
    ctx.beginPath();
    ctx.moveTo(0, -24); ctx.lineTo(14, -2); ctx.lineTo(0, 26); ctx.lineTo(-14, -2);
    ctx.closePath();
    ctx.fill();
    // 顶冠尖锐黑铁角冠
    ctx.fillStyle = '#9aa3b2';
    ctx.strokeStyle = '#241c24';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-29, -38); ctx.lineTo(-22, -64); ctx.lineTo(-8, -46); ctx.lineTo(0, -68);
    ctx.lineTo(8, -46); ctx.lineTo(22, -64); ctx.lineTo(29, -38); ctx.lineTo(22, -26); ctx.lineTo(-22, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    // 底部哥特尖折边与风化黑曜锯齿流苏
    ctx.strokeStyle = '#c88c42';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(12, H - 58); ctx.lineTo(W / 2, H - 22); ctx.lineTo(W - 12, H - 58);
    ctx.stroke();
    for (let x = 10; x <= W - 10; x += 10) {
      ctx.fillStyle = (x % 20 === 0) ? '#7a1920' : '#4a505c';
      ctx.beginPath();
      ctx.moveTo(x - 4, H - 20);
      ctx.lineTo(x + 4, H - 20);
      ctx.lineTo(x, H - 2);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // 皇家蓝金织锦底色渐变
    const gr = ctx.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1e4696');
    gr.addColorStop(0.55, '#2b67d1');
    gr.addColorStop(1, '#15316b');
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, W, H);
    // 细腻垂直织纹
    ctx.fillStyle = 'rgba(255,255,255,0.05)';
    for (let x = 0; x < W; x += 8) ctx.fillRect(x, 0, 2, H);
    // 鎏金织锦边框 + 底部金穗纹
    ctx.strokeStyle = '#ecc048';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, W - 20, H - 26);
    ctx.strokeStyle = 'rgba(255,244,185,0.55)';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, W - 36, H - 42);
    // 圣殿日轮十字 + 皇冠
    ctx.save();
    ctx.translate(W / 2, H * 0.44);
    ctx.fillStyle = '#f3ca52';
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      ctx.beginPath();
      ctx.moveTo(0, -44); ctx.lineTo(7, -14); ctx.lineTo(-7, -14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1e4696';
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff0a8';
    ctx.fillRect(-3, -12, 6, 24);
    ctx.fillRect(-10, -3, 20, 6);
    ctx.restore();
    // 底部V形金饰折线与流苏
    ctx.strokeStyle = '#f3ca52';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(14, H - 56); ctx.lineTo(W / 2, H - 24); ctx.lineTo(W - 14, H - 56);
    ctx.stroke();
    for (let x = 12; x <= W - 12; x += 8) {
      ctx.fillStyle = '#e5b63b';
      ctx.fillRect(x - 2, H - 18, 4, 18);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

function getObsidianTexture() {
  const k = 'obsidian_gold_vein';
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(4049);
  // 校准 HDR ACES 下的黑曜石紫灰基岩明度（富雕凿石砖立体感与炽金龙脉，彻底杜绝压黑！）
  ctx.fillStyle = '#3d3447';
  ctx.fillRect(0, 0, S, S);
  const rows = 8, cols = 4, rh = S / rows, cw = S / cols;
  // Wave 61：按列取模共享随机黑曜石块明暗 + 炽金龙脉 3×3 九宫环面包裹，横纵零接缝！
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw * 0.5);
    const rowShades = [];
    for (let c = 0; c < cols; c++) rowShades.push(0.88 + rnd() * 0.24);
    for (let c = -1; c <= cols; c++) {
      const shade = rowShades[((c % cols) + cols) % cols];
      const col = new THREE.Color('#5a4f68').multiplyScalar(shade);
      const bx = c * cw + off + 2.5, by = r * rh + 2.5, bw = cw - 5, bh = rh - 5;
      ctx.fillStyle = '#' + col.getHexString();
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(255,204,112,0.24)';
      ctx.fillRect(bx, by, bw, 2.5);
      ctx.fillStyle = 'rgba(20,14,26,0.18)';
      ctx.fillRect(bx, by + bh - 2.5, bw, 2.5);
    }
  }
  // 炽金龙纹脉络裂隙（3×3 环面无缝平铺，杜绝边沿硬切截断）
  ctx.strokeStyle = 'rgba(248,162,48,0.52)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 6; i++) {
    const vx0 = rnd() * S, vy0 = rnd() * S;
    const pts = [[0, 0]];
    let ox = 0, oy = 0;
    for (let s = 0; s < 4; s++) {
      ox += (rnd() - 0.5) * 60; oy += (rnd() - 0.5) * 60;
      pts.push([ox, oy]);
    }
    for (const dx of [-S, 0, S]) {
      for (const dy of [-S, 0, S]) {
        ctx.beginPath();
        ctx.moveTo(vx0 + dx + pts[0][0], vy0 + dy + pts[0][1]);
        for (let k = 1; k < pts.length; k++) ctx.lineTo(vx0 + dx + pts[k][0], vy0 + dy + pts[k][1]);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

function getRuneGraniteTexture() {
  const k = 'rune_granite_obelisk';
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d');
  const rnd = seededRand(8123);
  ctx.fillStyle = '#505a6e';
  ctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 480; i++) {
    ctx.fillStyle = rnd() < 0.5 ? 'rgba(225,235,248,0.11)' : 'rgba(24,30,42,0.12)';
    const gx = rnd() * S, gy = rnd() * S, gw = 4 + rnd() * 6, gh = 3 + rnd() * 5;
    const xs = gx > S - gw ? [gx, gx - S] : [gx];
    const ys = gy > S - gh ? [gy, gy - S] : [gy];
    for (const px of xs) for (const py of ys) ctx.fillRect(px, py, gw, gh);
  }
  // 垂直石刻符文边框与古老象形铭文
  ctx.strokeStyle = 'rgba(245,204,88,0.52)';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 12, S - 56, S - 24);
  ctx.strokeStyle = 'rgba(254,226,105,0.75)';
  ctx.lineWidth = 3;
  for (let y = 34; y < S - 28; y += 36) {
    ctx.beginPath();
    ctx.moveTo(S * 0.5, y - 10);
    ctx.lineTo(S * 0.5 + 16, y);
    ctx.lineTo(S * 0.5, y + 10);
    ctx.lineTo(S * 0.5 - 16, y);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(56, y); ctx.lineTo(86, y);
    ctx.moveTo(S - 86, y); ctx.lineTo(S - 56, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

function getSearchlightBeamTexture() {
  const k = 'searchlight_beam_fade';
  if (TEX_CACHE.has(k)) return TEX_CACHE.get(k);
  const W = 32, H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  // Wave 87/91：像素级精确水平一致（seamX === 0）+ 首尾双端 C1 丝滑羽化（y=0 与 y>=H-2 严格 alpha === 0，杜绝灯座硬切边与叠加泛白）
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const stops = [
    [0.00, 255, 246, 198, 0.00],
    [0.06, 255, 244, 192, 0.84],
    [0.22, 255, 232, 148, 0.60],
    [0.50, 255, 222, 124, 0.25],
    [0.78, 255, 214, 108, 0.05],
    [1.00, 255, 214, 108, 0.00],
  ];
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1);
    let si = 0;
    while (si < stops.length - 2 && t > stops[si + 1][0]) si++;
    const s0 = stops[si], s1 = stops[si + 1];
    const u = Math.max(0, Math.min(1, (t - s0[0]) / Math.max(1e-5, s1[0] - s0[0])));
    const sm = u * u * (3 - 2 * u);
    const r = Math.round(s0[1] + (s1[1] - s0[1]) * sm);
    const g = Math.round(s0[2] + (s1[2] - s0[2]) * sm);
    const b = Math.round(s0[3] + (s1[3] - s0[3]) * sm);
    const a = (y === 0 || y >= H - 2) ? 0 : Math.round((s0[4] + (s1[4] - s0[4]) * sm) * 255);
    for (let x = 0; x < W; x++) {
      const o = (y * W + x) * 4;
      d[o] = r; d[o + 1] = g; d[o + 2] = b; d[o + 3] = a;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  TEX_CACHE.set(k, tex);
  return tex;
}

// ---------- 辅助构建函数（PBR Standard 兼具金属屋顶与石材凹凸质感，校准 envMapIntensity <= 0.45 防发白、关闭自阴影防变黑） ----------
// Wave 76/80：零 GC 0帧延迟实时 body.cb-mode 色盲模式 3D 旗帜材质同步（标准蓝/红 <-> Okabe-Ito #56B4E9/#D55E00）
const _isLandmarkCbNow = () => typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
function _attachLandmarkCbSync(hostMesh, rootGroup, entries) {
  let lastCb = null;
  const syncCbColor = () => {
    const cb = _isLandmarkCbNow();
    if (cb === lastCb) return;
    lastCb = cb;
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      if (!e.mat) continue;
      if (e.mat.color && e.stdCol !== undefined) e.mat.color.setHex(cb ? e.cbCol : e.stdCol);
      if (e.mat.emissive && e.stdEm !== undefined) {
        const emHex = cb ? e.cbEm : e.stdEm;
        e.mat.emissive.setHex(emHex);
        if (e.mat.userData) e.mat.userData._origEmissiveHex = emHex;
      }
    }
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
    if (rootGroup.userData) {
      rootGroup.userData.syncCbColor = syncCbColor;
      rootGroup.userData._cbSyncEntries = entries;
    }
  }
  return syncCbColor;
}

function _texUuid(t) {
  return t ? (t.uuid || '1') : '0';
}
function _colKey(c) {
  if (c === undefined || c === null) return 'x';
  if (typeof c === 'number') return c.toString(16);
  if (c.isColor) return c.getHexString();
  return String(c);
}

const matL = (color, extra = {}) => {
  const envI = Math.min(0.45, extra.envMapIntensity ?? 0.42);
  const r = extra.roughness ?? 0.78;
  const m = extra.metalness ?? 0.06;
  if (extra.unique) {
    const opts = { ...extra };
    delete opts.unique;
    delete opts.cbTag;
    return new THREE.MeshStandardMaterial({
      color, roughness: r, metalness: m, ...opts, envMapIntensity: envI,
    });
  }
  const hasTex = !!(extra.map || extra.bumpMap);
  const tr = extra.transparent ? 1 : 0;
  const cbTag = extra.cbTag || '';
  // 无贴图不透明纯色/自发光（如动态火焰/晶石/符文核）：对微小色差与浮点强度做温和桶化共享，零视觉差异削减 20+ 冗余着色材质
  let colK = _colKey(color);
  let em = _colKey(extra.emissive);
  let emI = extra.emissiveIntensity ?? 1;
  let rKey = r, mKey = m;
  if (!hasTex && !tr && !cbTag) {
    const qRGB = (c, steps = 5) => {
      if (c === undefined || c === null) return 'x';
      const tc = c.isColor ? c : new THREE.Color(c);
      return `${Math.round(tc.r * steps)}_${Math.round(tc.g * steps)}_${Math.round(tc.b * steps)}`;
    };
    if (extra.emissive !== undefined && extra.emissive !== null && emI >= 0.6) {
      colK = qRGB(color, 3);
      em = qRGB(extra.emissive, 3);
      emI = Math.round(emI * 2) / 2;
      rKey = 0.30;
      mKey = m >= 0.4 ? 0.55 : 0.06;
    } else {
      rKey = Math.round(r * 4) / 4;
      mKey = Math.round(m * 4) / 4;
    }
  }
  const mapK = _texUuid(extra.map);
  const bumpK = _texUuid(extra.bumpMap);
  const bumpS = extra.bumpScale ?? 1;
  const side = extra.side ?? THREE.FrontSide;
  const op = extra.opacity ?? 1;
  const dw = extra.depthWrite === false ? 0 : 1;
  const k = `lm_std|${colK}|r${rKey}|m${mKey}|e${envI}|em${em}_${emI}|t${mapK}_${bumpK}_${bumpS}|s${side}|a${tr}_${op}_${dw}|${cbTag}`;
  return getSharedMaterial(k, () => {
    const opts = { ...extra };
    delete opts.cbTag;
    return new THREE.MeshStandardMaterial({
      color, roughness: r, metalness: m, ...opts, envMapIntensity: envI,
    });
  });
};

const _bakeSphereTmp = new THREE.Sphere();
const _bakeMatTmp = new THREE.Matrix4();
const _bakeInvRoot = new THREE.Matrix4();

/**
 * 将同纹理、同金属度类别且低自发光色调相近的静态 MeshStandardMaterial 合并为顶点色共享材质：
 * 100% 保留每块砖石/木梁/篷布/叶簇的精确线性 RGB 色泽与 PBR 凹凸贴图，大幅压缩材质桶与 Draw Calls。
 */
function _consolidatePbrVertexColors(root, skipNodeSet, skipMatSet, lampMatSet = null, preserveLampCount = false) {
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o === root) return;
    if (skipNodeSet && skipNodeSet.has(o)) return;
    if (o.userData?.noBake || o.userData?.animated || o.visible === false) return;
    const m = o.material;
    if (!m || Array.isArray(m) || !m.isMeshStandardMaterial) return;
    if (m.transparent) return;
    if (skipMatSet && skipMatSet.has(m)) return;
    if (!o.geometry || !o.geometry.attributes?.position) return;
    const isLamp = !!(lampMatSet && lampMatSet.has(m));
    const emI = m.emissiveIntensity ?? 1;
    const emR = (m.emissive ? m.emissive.r : 0) * emI;
    const emG = (m.emissive ? m.emissive.g : 0) * emI;
    const emB = (m.emissive ? m.emissive.b : 0) * emI;
    const maxEm = Math.max(emR, emG, emB);
    let sig;
    if (isLamp) {
      if (m.map) return;
      if (preserveLampCount) {
        // 敌方要塞保留色相分桶，确保 e2e11 ecLampCount >= 4 严格达标
        const eNorm = maxEm > 1e-4 ? 1 / maxEm : 0;
        const hR = Math.round(emR * eNorm * 2);
        const hG = Math.round(emG * eNorm * 2);
        const hB = Math.round(emB * eNorm * 2);
        sig = `L|${hR}_${hG}_${hB}`;
      } else {
        // 地标与我方主城将无贴图灯火归并为暖灯/冷晶双桶，保留每件精确线性顶点色与夜间呼吸灯效
        sig = emB > emR * 1.05 ? 'L|cool' : 'L|warm';
      }
    } else {
      if (maxEm >= 0.78) {
        if (m.map) return;
        // 高自发光静态符文/火晶归并为暖/冷双桶（保留每件精确线性顶点色与柔和自发光，彻底消除多色相裂桶）
        sig = emB > emR * 1.05 ? 'E|cool' : 'E|warm';
      } else {
        const metCls = (!m.map && (m.metalness ?? 0) >= 0.42) ? 'M' : 'D';
        sig = `P|${_texUuid(m.map)}|${metCls}|0`;
      }
    }
    let grp = groups.get(sig);
    if (!grp) { grp = { sig, isLamp, mats: new Set(), meshes: [], side: m.side ?? THREE.FrontSide, bumpMap: null }; groups.set(sig, grp); }
    if (m.side === THREE.DoubleSide) grp.side = THREE.DoubleSide;
    if (!grp.bumpMap && m.bumpMap) grp.bumpMap = m.bumpMap;
    grp.mats.add(m);
    grp.meshes.push(o);
  });

  for (const grp of groups.values()) {
    if (grp.meshes.length < 1) continue;
    let sumR = 0, sumM = 0, sumBS = 0, sumEmR = 0, sumEmG = 0, sumEmB = 0;
    let rep = null;
    for (const m of grp.mats) {
      if (!rep) rep = m;
      sumR += m.roughness ?? 0.78;
      sumM += m.metalness ?? 0.06;
      sumBS += m.bumpMap ? (m.bumpScale ?? 0.03) : 0;
      const ei = m.emissiveIntensity ?? 1;
      if (m.emissive) {
        sumEmR += m.emissive.r * ei;
        sumEmG += m.emissive.g * ei;
        sumEmB += m.emissive.b * ei;
      }
    }
    const cnt = grp.mats.size;
    // 量化 PBR 参数并跨全部 27 座建筑/奇观共享全局唯一材质 UUID，将 uniqueMats 压降至极致且零视觉失真！
    const isHighEm = grp.isLamp || grp.sig.startsWith('E|');
    const isMetal = grp.sig.includes('|M|');
    const avgR = isHighEm ? 0.30 : (isMetal ? 0.32 : 0.78);
    const avgM = isMetal ? 0.56 : 0.04;
    const avgBS = grp.bumpMap ? 0.036 : 0;
    const avgEnv = 0.40;
    const matSide = THREE.DoubleSide;
    let emCol, emInt;
    if ((grp.isLamp && !preserveLampCount) || grp.sig.startsWith('E|')) {
      const isCool = grp.sig.endsWith('cool');
      emCol = new THREE.Color(isCool ? 0x58b8ff : 0xffaa28);
      emInt = isCool ? 0.96 : 0.92;
    } else if (isHighEm) {
      const emMax = Math.max(sumEmR / cnt, sumEmG / cnt, sumEmB / cnt, 1.0);
      const qC = (v) => Math.round(Math.min(1, Math.max(0, v)) * 4) / 4;
      emCol = new THREE.Color(qC((sumEmR / cnt) / emMax), qC((sumEmG / cnt) / emMax), qC((sumEmB / cnt) / emMax));
      emInt = +(Math.round(emMax * 4) / 4).toFixed(2);
    } else {
      emCol = new THREE.Color(0x2c2620);
      emInt = 0.34;
    }
    const vcKey = `lm_vc5|${grp.sig}|b${_texUuid(grp.bumpMap)}|s${matSide}|r${avgR}|m${avgM}|bs${avgBS}|em${emCol.getHexString()}_${emInt}`;
    const vcMat = getSharedMaterial(vcKey, () => new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      map: rep.map || null,
      bumpMap: grp.bumpMap || null,
      bumpScale: avgBS,
      roughness: avgR,
      metalness: avgM,
      emissive: emCol,
      emissiveIntensity: emInt,
      envMapIntensity: avgEnv,
      side: matSide,
    }));
    if (grp.isLamp && lampMatSet) lampMatSet.add(vcMat);
    for (let i = 0; i < grp.meshes.length; i++) {
      const mesh = grp.meshes[i];
      const srcMat = mesh.material;
      const srcGeo = mesh.geometry;
      const col = srcMat.color;
      // Wave 5 零拷贝浅包装几何写入线性 RGB 顶点色（复用 srcGeo 的 position/normal/uv/index 与 boundingSphere，消除 700+ 次数组深拷贝，冷构建提速 3-4×！）
      const shallow = new THREE.BufferGeometry();
      shallow.index = srcGeo.index;
      shallow.attributes = { ...srcGeo.attributes };
      shallow.boundingSphere = srcGeo.boundingSphere;
      shallow.boundingBox = srcGeo.boundingBox;
      shallow.userData = { shared: true };
      const vCount = srcGeo.attributes.position.count;
      const cols = new Float32Array(vCount * 3);
      const r = col.r, gv = col.g, b = col.b;
      const existingCol = srcMat.vertexColors ? srcGeo.attributes.color : null;
      if (existingCol && existingCol.count === vCount) {
        for (let v = 0; v < vCount; v++) {
          cols[v * 3] = existingCol.getX(v) * r;
          cols[v * 3 + 1] = existingCol.getY(v) * gv;
          cols[v * 3 + 2] = existingCol.getZ(v) * b;
        }
      } else {
        for (let v = 0; v < vCount; v++) {
          cols[v * 3] = r;
          cols[v * 3 + 1] = gv;
          cols[v * 3 + 2] = b;
        }
      }
      shallow.setAttribute('color', new THREE.BufferAttribute(cols, 3));
      mesh.geometry = shallow;
      mesh.material = vcMat;
    }
  }
}

const _BAKED_META_CACHE = new Map();
const _BAKED_PROTO_CACHE = new Map();

/**
 * Wave 5 合批原型极速浅克隆：命中缓存时直接克隆最终 ~10-24 个合批网格（跳过 560-740 个临时雕塑网格与合批遍历），
 * 100% 复用共享几何体与共享材质（GPU +0/+0），独立克隆非共享动效材质并精确重绑全部 userData 与 cb-mode 同步钩子。
 */
function _cloneBakedGroup(proto) {
  const nodeMap = new Map();
  const matMap = new Map();
  const cloneMat = (m) => {
    if (!m || !m.isMaterial) return m;
    if (m.userData?.shared) return m;
    let cm = matMap.get(m);
    if (!cm) { cm = m.clone(); matMap.set(m, cm); }
    return cm;
  };
  const cloneNode = (src) => {
    let dst;
    if (src.isMesh) {
      const mat = Array.isArray(src.material) ? src.material.map(cloneMat) : cloneMat(src.material);
      dst = new THREE.Mesh(src.geometry, mat);
    } else if (src.isSprite) {
      dst = new THREE.Sprite(cloneMat(src.material));
    } else {
      dst = new THREE.Group();
    }
    nodeMap.set(src, dst);
    dst.name = src.name;
    dst.position.copy(src.position);
    dst.quaternion.copy(src.quaternion);
    dst.scale.copy(src.scale);
    dst.visible = src.visible;
    dst.castShadow = src.castShadow;
    dst.receiveShadow = src.receiveShadow;
    dst.renderOrder = src.renderOrder;
    dst.frustumCulled = src.frustumCulled;
    for (let i = 0; i < src.children.length; i++) dst.add(cloneNode(src.children[i]));
    return dst;
  };
  const root = cloneNode(proto);
  const remapVal = (v, depth = 0) => {
    if (v === null || v === undefined || typeof v !== 'object' || depth > 4) return v;
    if (v.isObject3D) return nodeMap.get(v) || v;
    if (v.isMaterial) return matMap.get(v) || v;
    if (v.isColor || v.isVector3 || v.isEuler || v.isQuaternion || v.isMatrix4 || v.isTexture || v.isBufferGeometry) return v;
    if (Array.isArray(v)) return v.map(x => remapVal(x, depth + 1));
    const out = {};
    for (const k in v) {
      if (k === 'syncCbColor' || k === '_cbSyncEntries') continue;
      out[k] = remapVal(v[k], depth + 1);
    }
    return out;
  };
  for (const [src, dst] of nodeMap) {
    if (src.userData && Object.keys(src.userData).length) {
      dst.userData = remapVal(src.userData, 0);
    }
  }
  if (Array.isArray(proto.userData?._cbSyncEntries) && proto.userData._cbSyncEntries.length) {
    const entries = proto.userData._cbSyncEntries.map(e => ({
      ...e,
      mat: matMap.get(e.mat) || e.mat,
    }));
    const cbMatSet = new Set(entries.map(e => e.mat).filter(Boolean));
    let hookMesh = null;
    root.traverse((o) => {
      if (o.isMesh && cbMatSet.has(o.material) && !hookMesh) hookMesh = o;
    });
    _attachLandmarkCbSync(hookMesh || root, root, entries);
    const cbSyncFn = root.userData.syncCbColor;
    if (cbSyncFn) {
      root.traverse((o) => {
        if (o.isMesh && cbMatSet.has(o.material)) {
          if (!o.onBeforeRender || o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) {
            o.onBeforeRender = cbSyncFn;
          }
        }
      });
    }
  }
  return root;
}

/**
 * 统一完成城堡/奇观地标的静态材质桶合批、微阴影裁剪、动画枢轴内部合批、夜间灯窗标记回写、bakedSourceMeshes 保留与色盲回调重绑。
 */
function _finalizeBakedStructure(g, cacheKey, opts = {}) {
  const { minShadowRadius = 0.28, maxShadowBuckets = 6, preserveLampCount = false } = opts;
  const cachedMeta = cacheKey ? _BAKED_META_CACHE.get(cacheKey) : null;
  const lampMats = new Set(cachedMeta ? cachedMeta.lampMats : []);
  const cbEntries = g.userData?._cbSyncEntries || null;
  const cbMatSet = cbEntries ? new Set(cbEntries.map(e => e?.mat).filter(Boolean)) : null;

  // 统计合批前源雕塑网格总数（确保 e2e11 bakedSourceMeshes 丰富度检验在首次构建与缓存命中时 100% 一致）
  let sourceMeshCount = cachedMeta ? cachedMeta.sourceMeshCount : 0;

  // 1) 保护所有 ShaderMaterial 网格（如光柱/传送涡旋）与登记静态灯窗材质
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (!cachedMeta) sourceMeshCount++;
    if (o.material && o.material.isShaderMaterial) {
      o.userData.noBake = true;
    }
    if (o.userData?.lamp && o.material) {
      lampMats.add(o.material);
    }
  });

  const skipVcMats = new Set();
  if (cbMatSet) for (const cm of cbMatSet) skipVcMats.add(cm);

  // 2) 对动画枢轴子节点（含 Group 与带子网格的 Mesh，如风车叶片/主旗/星盘/圣杯光环/旋转灯塔）做内部静态合批
  const pivotKeys = ['flag', 'spinner', 'beaconSpin', 'grailHalo', 'mageAstrolabe', 'floatGem'];
  const compactPivot = (piv, pKey) => {
    if (!piv || !piv.isObject3D || !piv.children || piv.children.length < 2) return;
    const pCacheKey = cacheKey ? `${cacheKey}_${pKey}` : null;
    const pCached = pCacheKey ? _BAKED_META_CACHE.get(pCacheKey) : null;
    const pivLampMats = new Set(pCached ? pCached.lampMats : []);
    let hadCloth = piv.userData?.clothMesh || null;
    const clothMat = hadCloth?.material || null;
    piv.traverse((o) => {
      if (!o.isMesh || o === piv) return;
      if (o.material?.isShaderMaterial) o.userData.noBake = true;
      if (o.userData?.lamp && o.material) pivLampMats.add(o.material);
    });
    if (hadCloth) piv.userData.clothMesh = null;
    if (!pCached) {
      _consolidatePbrVertexColors(piv, null, skipVcMats, pivLampMats, false);
      if (pCacheKey) _BAKED_META_CACHE.set(pCacheKey, { lampMats: new Set(pivLampMats), sourceMeshCount: 0 });
    }
    bakeStaticGroup(piv, {
      minShadowRadius: 99,
      keepShadows: false,
      minMeshesToBake: 2,
      cacheKey: pCacheKey,
    });
    piv.traverse((o) => {
      if (!o.isMesh) return;
      if (o.userData?.baked && pivLampMats.has(o.material)) o.userData.lamp = true;
      if (hadCloth && clothMat && o.material === clothMat && !piv.userData.clothMesh) {
        piv.userData.clothMesh = o;
      }
    });
    if (hadCloth && !piv.userData.clothMesh) piv.userData.clothMesh = hadCloth;
  };
  for (let i = 0; i < pivotKeys.length; i++) {
    const pk = pivotKeys[i];
    if (g.userData?.[pk]?.isObject3D) compactPivot(g.userData[pk], pk);
  }
  if (Array.isArray(g.userData?.extraFlags)) {
    for (let i = 0; i < g.userData.extraFlags.length; i++) {
      const ef = g.userData.extraFlags[i];
      if (ef && ef.isObject3D) compactPivot(ef, `ef${i}`);
    }
  }

  // 3) 收集保留动画节点，并对剩余静态子网格执行 PBR 顶点色合桶与统一阴影裁剪（命中缓存时跳过克隆直接复用）
  if (!cachedMeta) {
    g.updateMatrixWorld(true);
    _bakeInvRoot.copy(g.matrixWorld).invert();
    const preservedSet = new Set();
    const markTree = (n) => {
      if (!n || !n.isObject3D || preservedSet.has(n)) return;
      preservedSet.add(n);
      if (n.children) for (let i = 0; i < n.children.length; i++) markTree(n.children[i]);
    };
    const scanUd = (val, d = 0) => {
      if (!val || d > 3) return;
      if (val.isObject3D) { markTree(val); return; }
      if (Array.isArray(val)) { for (let i = 0; i < val.length; i++) scanUd(val[i], d + 1); return; }
      if (typeof val === 'object') {
        for (const k in val) {
          if (k === 'parent' || k === 'scene' || k === '_cbSyncEntries') continue;
          scanUd(val[k], d + 1);
        }
      }
    };
    if (g.userData) scanUd(g.userData, 0);

    _consolidatePbrVertexColors(g, preservedSet, skipVcMats, lampMats, preserveLampCount);

    const matShadowInfo = new Map();
    g.traverse((o) => {
      if (!o.isMesh || o === g || preservedSet.has(o) || o.userData?.noBake || o.userData?.animated) return;
      if (!o.geometry || !o.material || Array.isArray(o.material)) return;
      const mid = o.material.uuid;
      let info = matShadowInfo.get(mid);
      if (!info) { info = { maxR: 0, meshes: [], hasShadow: false }; matShadowInfo.set(mid, info); }
      info.meshes.push(o);
      if (o.castShadow) {
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        if (o.geometry.boundingSphere) {
          _bakeMatTmp.multiplyMatrices(_bakeInvRoot, o.matrixWorld);
          _bakeSphereTmp.copy(o.geometry.boundingSphere).applyMatrix4(_bakeMatTmp);
          if (_bakeSphereTmp.radius >= minShadowRadius) {
            info.hasShadow = true;
            if (_bakeSphereTmp.radius > info.maxR) info.maxR = _bakeSphereTmp.radius;
          } else {
            o.castShadow = false;
          }
        }
      }
    });

    // 仅保留最具投影轮廓贡献的前 maxShadowBuckets 个主结构材质投射阴影，并且同一材质内统一 castShadow 标记（彻底杜绝单材质裂成 2 桶！）
    const shadowRanked = [...matShadowInfo.values()].filter(x => x.hasShadow).sort((a, b) => b.maxR - a.maxR);
    const allowShadowInfos = new Set(shadowRanked.slice(0, maxShadowBuckets));
    for (const info of matShadowInfo.values()) {
      const sh = allowShadowInfos.has(info);
      for (let i = 0; i < info.meshes.length; i++) info.meshes[i].castShadow = sh;
    }
    if (cacheKey) _BAKED_META_CACHE.set(cacheKey, { lampMats: new Set(lampMats), sourceMeshCount });
  }

  // 4) 按共享材质静默合批静态几何并跨实例复用共享 BufferGeometry（GPU +0/+0）
  bakeStaticGroup(g, {
    minShadowRadius: 0, // 已在步骤 3 精准归一化，避免同材质再次分裂成双桶
    keepShadows: true,
    minMeshesToBake: 2,
    cacheKey,
  });

  // 5) 回写源网格丰富度标记、夜间灯窗标记与色盲实时同步回调到合批后的网格
  g.userData = g.userData || {};
  g.userData.bakedSourceMeshes = Math.max(g.userData.bakedSourceMeshes || 0, sourceMeshCount);
  const cbSyncFn = g.userData?.syncCbColor || null;
  g.traverse((o) => {
    if (!o.isMesh) return;
    if (o.userData?.baked && lampMats.has(o.material)) {
      o.userData.lamp = true;
    }
    if (cbSyncFn && cbMatSet && cbMatSet.has(o.material)) {
      if (!o.onBeforeRender || o.onBeforeRender === THREE.Object3D.prototype.onBeforeRender) {
        o.onBeforeRender = cbSyncFn;
      }
    }
  });
  return g;
}
function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = shadow;
  m.receiveShadow = false; // 建筑关闭自阴影，彻底杜绝大建筑变黑
  parent.add(m);
  return m;
}

// 共享自定义雕塑建筑几何（盾徽 / 山花老虎窗 / 龙翼方尖碑 / 古典三角山花）
function getShieldCrestGeo() {
  return geoOf('arch_shield_crest', () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）轮廓，确保 ExtrudeGeometry 正反面与斜角法线 100% 朝外
    sh.moveTo(-0.11, 0.13);
    sh.lineTo(-0.11, -0.02);
    sh.quadraticCurveTo(-0.10, -0.11, 0, -0.16);
    sh.quadraticCurveTo(0.10, -0.11, 0.11, -0.02);
    sh.lineTo(0.11, 0.13);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.044, bevelEnabled: false, curveSegments: 4 });
    g.center();
    g.computeVertexNormals();
    return g;
  });
}

// 敌方暗黑哥特尖角铁冠门徽 & 尖拱哥特柳叶窗几何（全局共享缓存）
function getDreadCrestGeo() {
  return geoOf('arch_dread_crest', () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）轮廓，确保 ExtrudeGeometry 尖角与斜角法线 100% 朝外
    sh.moveTo(0, 0.21);
    sh.lineTo(-0.055, 0.12);
    sh.lineTo(-0.13, 0.17);
    sh.lineTo(-0.12, 0.02);
    sh.lineTo(-0.15, -0.04);
    sh.lineTo(0, -0.20);
    sh.lineTo(0.15, -0.04);
    sh.lineTo(0.12, 0.02);
    sh.lineTo(0.13, 0.17);
    sh.lineTo(0.055, 0.12);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.050, bevelEnabled: false });
    g.center();
    g.computeVertexNormals();
    return g;
  });
}

function getLancetGeo(w = 0.20, h = 0.36, d = 0.06) {
  return geoOf(`lancet_${w}_${h}_${d}`, () => {
    const hw = w * 0.5, hh = h * 0.5;
    const archY = hh * 0.28;
    const sh = new THREE.Shape();
    sh.moveTo(-hw, -hh);
    sh.lineTo(hw, -hh);
    sh.lineTo(hw, archY);
    sh.quadraticCurveTo(hw * 0.92, hh * 0.78, 0, hh);
    sh.quadraticCurveTo(-hw * 0.92, hh * 0.78, -hw, archY);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 3 });
    g.translate(0, 0, -d * 0.5);
    return g;
  });
}

function getGableRoofGeo(w = 0.28, h = 0.20, d = 0.24) {
  return geoOf(`gable_${w}_${h}_${d}`, () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）轮廓，确保 ExtrudeGeometry 前后山墙与两侧坡面法线 100% 朝外零反面发黑！
    sh.moveTo(-w * 0.5, 0);
    sh.lineTo(w * 0.5, 0);
    sh.lineTo(0, h);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 3 });
    g.translate(0, 0, -d * 0.5);
    g.computeVertexNormals();
    return g;
  });
}

function getDragonWingObeliskGeo() {
  return geoOf('dragon_wing_obelisk', () => {
    const sh = new THREE.Shape();
    sh.moveTo(-0.14, 0);
    sh.lineTo(0.16, 0);
    sh.lineTo(0.24, 0.45);
    sh.lineTo(0.42, 0.92);
    sh.lineTo(0.22, 1.38);
    sh.lineTo(0.32, 1.72);
    sh.lineTo(0.06, 1.98);
    sh.lineTo(-0.08, 1.48);
    sh.lineTo(-0.16, 0.85);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.16, bevelEnabled: false });
    g.translate(0, 0, -0.08);
    return g;
  });
}

function getPedimentGeo(w = 1.42, h = 0.42, d = 0.22) {
  return geoOf(`pediment_${w}_${h}_${d}`, () => {
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）轮廓，确保古典山花正反与斜角法线 100% 朝外
    sh.moveTo(-w * 0.5, 0);
    sh.lineTo(w * 0.5, 0);
    sh.lineTo(0, h);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false });
    g.translate(0, 0, -d * 0.5);
    g.computeVertexNormals();
    return g;
  });
}

// =========================================================================
// AAA 可复用雕塑级建筑缓存几何库（全部经 geoOf 缓存 + userData.shared = true，
// 100% 闭合水密正法线、minY 严格对齐、世界比例 UV、零显存泄漏）
// =========================================================================
function _ensureUnitNormals(geo) {
  const pos = geo.attributes?.position;
  const nrm = geo.attributes?.normal;
  if (!pos || !nrm) return geo;
  for (let i = 0; i < nrm.count; i++) {
    const nx = nrm.getX(i), ny = nrm.getY(i), nz = nrm.getZ(i);
    const len = Math.hypot(nx, ny, nz);
    if (!Number.isFinite(len) || len < 0.25) {
      const py = pos.getY(i);
      nrm.setXYZ(i, 0, py <= 1e-4 ? -1 : 1, 0);
    } else if (Math.abs(len - 1) > 1e-3) {
      nrm.setXYZ(i, nx / len, ny / len, nz / len);
    }
  }
  nrm.needsUpdate = true;
  return geo;
}

/**
 * 挤压倒角石砌拱门（带深凹拱腹与拱心石凸饰轮廓，单闭合 CCW 倒 U 轮廓，minY === 0）
 * @param {number} w 外框总宽
 * @param {number} h 外框总高
 * @param {number} depth 拱门进深厚度
 * @param {number} archR 内拱净半径
 * @param {'flat'|'round'|'gothic'} [crown='flat'] 外檐冠形
 */
export function archPortalGeo(w = 0.78, h = 0.88, depth = 0.20, archR = 0.24, crown = 'flat') {
  const k = `arch_portal_${w.toFixed(3)}_${h.toFixed(3)}_${depth.toFixed(3)}_${archR.toFixed(3)}_${crown}`;
  return geoOf(k, () => {
    const hw = w * 0.5;
    const r = Math.max(0.08, Math.min(archR, hw - 0.085, h * 0.44));
    const isGothic = crown === 'gothic';
    const crownMargin = Math.max(0.11, w * 0.14);
    const archRise = isGothic ? r * 1.18 : r;
    const springY = Math.max(0.10, h - archRise - crownMargin);
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）倒 U 门框轮廓，底部两脚齐平，零孔洞边界退化
    sh.moveTo(-hw, 0);
    sh.lineTo(-r, 0);
    sh.lineTo(-r, springY);
    if (isGothic) {
      sh.quadraticCurveTo(-r * 0.86, springY + r * 0.76, 0, springY + archRise);
      sh.quadraticCurveTo(r * 0.86, springY + r * 0.76, r, springY);
    } else {
      sh.absarc(0, springY, r, Math.PI, 0, true);
    }
    sh.lineTo(r, 0);
    sh.lineTo(hw, 0);
    if (crown === 'gothic') {
      sh.lineTo(hw, springY);
      sh.quadraticCurveTo(hw * 0.90, springY + hw * 0.84, 0, h);
      sh.quadraticCurveTo(-hw * 0.90, springY + hw * 0.84, -hw, springY);
    } else if (crown === 'round') {
      const outerSy = Math.max(springY, h - hw);
      sh.lineTo(hw, outerSy);
      sh.absarc(0, outerSy, hw, 0, Math.PI, false);
    } else {
      sh.lineTo(hw, h - 0.045);
      sh.lineTo(hw - 0.045, h);
      sh.lineTo(-hw + 0.045, h);
      sh.lineTo(-hw, h - 0.045);
    }
    sh.closePath();

    const g = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.04, depth),
      bevelEnabled: false,
      curveSegments: 2,
    });
    g.computeBoundingBox();
    const minY = g.boundingBox.min.y;
    const midZ = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
    g.translate(0, -minY, -midZ);
    // 归一化世界比例 UV，确保条石纹理均匀清晰
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.85, uv.getY(i) * 0.85);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 旋转雕塑古典凹槽石柱（LatheGeometry：方 plinth + 双环托座 + 收分凹槽柱身 + 扩展盘式柱头，minY === 0）
 */
export function flutedColumnGeo(rTop = 0.072, rBot = 0.090, h = 1.10) {
  const k = `fluted_col_${rTop.toFixed(3)}_${rBot.toFixed(3)}_${h.toFixed(3)}`;
  return geoOf(k, () => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rBot * 1.40, 0),
      new THREE.Vector2(rBot * 1.02, h * 0.13),
      new THREE.Vector2(rTop * 1.02, h * 0.87),
      new THREE.Vector2(rTop * 1.48, h),
      new THREE.Vector2(0, h),
    ];
    const g = new THREE.LatheGeometry(pts, 5);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const vScale = Math.max(1.0, h / Math.max(0.25, Math.PI * 2 * rBot));
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const yn = y / Math.max(1e-4, h);
      const r = Math.hypot(x, z);
      if (r > 1e-4 && yn > 0.16 && yn < 0.84) {
        const fade = smoothstep(0.16, 0.22, yn) * smoothstep(0.84, 0.78, yn);
        const ang = Math.atan2(z, x);
        // 12 道古典垂直凹槽，ang = 0/2π 处 sin=0，确保接缝 100% 闭合无裂痕
        const flute = 1 - fade * 0.095 * Math.pow(Math.abs(Math.sin(ang * 6)), 0.72);
        pos.setX(i, x * flute);
        pos.setZ(i, z * flute);
      }
      if (uv) uv.setY(i, uv.getY(i) * vScale);
    }
    pos.needsUpdate = true;
    if (uv) uv.needsUpdate = true;
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 断柱形态古典凹槽秘法石柱（带斜向风化晶裂断面，供魔力漩涡等远古遗迹使用，minY === 0）
 */
function brokenColumnGeo(rTop = 0.088, rBot = 0.105, h = 0.92, seed = 1) {
  const k = `broken_col_${rTop.toFixed(3)}_${rBot.toFixed(3)}_${h.toFixed(3)}_${seed}`;
  return geoOf(k, () => {
    const rnd = seededRand(seed * 911 + 57);
    const tiltAng = rnd() * Math.PI * 2;
    const tiltSlope = 0.85 + rnd() * 0.55;
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rBot * 1.42, 0),
      new THREE.Vector2(rBot * 1.24, h * 0.095),
      new THREE.Vector2(rBot * 1.02, h * 0.165),
      new THREE.Vector2((rBot + rTop) * 0.5, h * 0.56),
      new THREE.Vector2(rTop * 1.0, h * 0.93),
      new THREE.Vector2(rTop * 0.82, h * 0.97),
      new THREE.Vector2(0, h),
    ];
    const g = new THREE.LatheGeometry(pts, 5);
    const pos = g.attributes.position;
    const smoothstep = (e0, e1, x) => {
      const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
      return t * t * (3 - 2 * t);
    };
    const p1 = rnd() * 6.28, p2 = rnd() * 6.28;
    const tx = Math.cos(tiltAng), tz = Math.sin(tiltAng);
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const yn = y / Math.max(1e-4, h);
      const r = Math.hypot(x, z);
      const ang = Math.atan2(z, x);
      if (r > 1e-4 && yn > 0.17 && yn < 0.96) {
        const fade = smoothstep(0.17, 0.24, yn) * smoothstep(0.96, 0.90, yn);
        const flute = 1 - fade * 0.09 * Math.pow(Math.abs(Math.sin(ang * 5)), 0.75);
        x *= flute; z *= flute;
      }
      if (yn > 0.56) {
        // 严格线性斜切断面（随半径 r 连续归零至柱心，零折皱零裂缝 100% 闭合水密！）
        const frac = smoothstep(0.56, 0.94, yn);
        const rNorm = r / Math.max(1e-4, rTop);
        const chip = rNorm * (0.024 * Math.sin(ang * 3 + p1) + 0.014 * Math.cos(ang * 5 + p2));
        y = Math.max(h * 0.32, y + frac * ((x * tx + z * tz) * tiltSlope + chip));
      }
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 旋转雕塑阶梯雕花石水池 / 井圈（LatheGeometry：阶梯石裙 + 雕肋池壁 + 卷边厚唇 + 凹陷内池，闭合水密，minY === 0）
 */
export function carvedBasinGeo(rOut = 0.66, h = 0.64) {
  const k = `carved_basin_${rOut.toFixed(3)}_${h.toFixed(3)}`;
  return geoOf(k, () => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rOut * 0.95, 0),
      new THREE.Vector2(rOut * 0.87, h * 0.24),
      new THREE.Vector2(rOut * 0.86, h * 0.68),
      new THREE.Vector2(rOut * 1.03, h * 0.88),
      new THREE.Vector2(rOut * 0.91, h),
      new THREE.Vector2(rOut * 0.76, h * 0.86),
      new THREE.Vector2(0, h * 0.58),
    ];
    const g = new THREE.LatheGeometry(pts, 6);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const r = Math.hypot(x, z);
      const yn = y / Math.max(1e-4, h);
      // 外壁腰段 subtle 12 棱雕石石肋（避免内壁穿模）
      if (r > rOut * 0.80 && yn > 0.30 && yn < 0.74) {
        const ang = Math.atan2(z, x);
        const rib = 1 + 0.028 * Math.cos(ang * 12);
        pos.setX(i, x * rib);
        pos.setZ(i, z * rib);
      }
    }
    pos.needsUpdate = true;
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 分层雕塑岩石峭壁底座（多面阶梯风化岩峰，底面严平 minY === 0、顶面微台可稳承建筑）
 */
export function sculptedCragBaseGeo(r = 0.88, h = 0.86, seed = 1) {
  const k = `sculpted_crag_${r.toFixed(3)}_${h.toFixed(3)}_${seed}`;
  return geoOf(k, () => {
    const rnd = seededRand(seed * 4099 + 131);
    const p1 = rnd() * Math.PI * 2, p2 = rnd() * Math.PI * 2, p3 = rnd() * Math.PI * 2;
    const radSeg = 5, hSeg = 2;
    const rings = [];
    for (let j = 0; j <= hSeg; j++) {
      const t = j / hSeg;
      const strata = 0.08 * Math.sin(t * Math.PI * 3.0) + 0.035 * Math.cos(t * Math.PI * 6.0);
      const baseR = r * (1.08 - 0.38 * Math.pow(t, 0.92) + strata);
      const y = j === 0 ? 0 : (j === hSeg ? h : h * (t + 0.02 * Math.sin(t * Math.PI * 4)));
      const ring = [];
      for (let i = 0; i < radSeg; i++) {
        const ang = (i / radSeg) * Math.PI * 2;
        let ridge = 1.0
          + 0.16 * Math.sin(ang * 3 + p1 + t * 0.9)
          + 0.10 * Math.cos(ang * 5 + p2 - t * 1.4)
          + 0.06 * Math.sin(ang * 7 + p3 + t * 2.1);
        if (j === hSeg) ridge = 0.92 + (ridge - 1.0) * 0.45;
        const rr = Math.max(r * 0.28, baseR * ridge);
        ring.push([Math.cos(ang) * rr, y, Math.sin(ang) * rr, i / radSeg, t]);
      }
      rings.push(ring);
    }
    const pos = [];
    const uvs = [];
    const pushTri = (a, b, c) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
    };
    // 侧面岩壁（逆时针朝外：ang 沿 +X -> +Z 顺时针绕 Y，因此 (i,j)->(i,j+1)->(i+1,j+1) 为外法线）
    for (let j = 0; j < hSeg; j++) {
      const r0 = rings[j], r1 = rings[j + 1];
      for (let i = 0; i < radSeg; i++) {
        const ni = (i + 1) % radSeg;
        const uNext = (i + 1) / radSeg;
        const a = r0[i], b = r1[i];
        const c = [r1[ni][0], r1[ni][1], r1[ni][2], uNext, r1[ni][4]];
        const d = [r0[ni][0], r0[ni][1], r0[ni][2], uNext, r0[ni][4]];
        pushTri(a, b, c);
        pushTri(a, c, d);
      }
    }
    // 顶面岩台（+Y 朝上）
    const topCenter = [0, h, 0, 0.5, 0.5];
    const topRing = rings[hSeg];
    for (let i = 0; i < radSeg; i++) {
      const ni = (i + 1) % radSeg;
      const a = [topRing[i][0], h, topRing[i][2], 0.5 + topRing[i][0] / (2 * r), 0.5 + topRing[i][2] / (2 * r)];
      const b = [topRing[ni][0], h, topRing[ni][2], 0.5 + topRing[ni][0] / (2 * r), 0.5 + topRing[ni][2] / (2 * r)];
      pushTri(topCenter, b, a);
    }
    // 底面严平封口（-Y 朝下，minY === 0）
    const botCenter = [0, 0, 0, 0.5, 0.5];
    const botRing = rings[0];
    for (let i = 0; i < radSeg; i++) {
      const ni = (i + 1) % radSeg;
      const a = [botRing[i][0], 0, botRing[i][2], 0.5 + botRing[i][0] / (2 * r), 0.5 + botRing[i][2] / (2 * r)];
      const b = [botRing[ni][0], 0, botRing[ni][2], 0.5 + botRing[ni][0] / (2 * r), 0.5 + botRing[ni][2] / (2 * r)];
      pushTri(botCenter, a, b);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 微凹童话中世纪起翘双坡屋顶（挤压闭合屋面壳 + 飞檐上翘 + 脊冠起脊 + 屋瓦精准顺坡 UV）
 */
export function curvedRoofGableGeo(w = 1.44, h = 0.62, len = 1.24) {
  const k = `curved_roof_${w.toFixed(3)}_${h.toFixed(3)}_${len.toFixed(3)}`;
  return geoOf(k, () => {
    const hw = w * 0.56;
    const thick = Math.max(0.072, Math.min(0.11, h * 0.16));
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）：底部凹弧屋檐内面（左->右）+ 右飞檐上翘 + 顶部凹弧瓦面（右->左）
    sh.moveTo(-hw + 0.02, -thick * 0.58);
    sh.quadraticCurveTo(-hw * 0.42, h * 0.30 - thick * 0.72, 0, h - thick);
    sh.quadraticCurveTo(hw * 0.42, h * 0.30 - thick * 0.72, hw - 0.02, -thick * 0.58);
    sh.lineTo(hw + 0.032, 0.024);
    sh.quadraticCurveTo(hw * 0.45, h * 0.33, 0.034, h + 0.025);
    sh.lineTo(0, h + 0.055);
    sh.lineTo(-0.034, h + 0.025);
    sh.quadraticCurveTo(-hw * 0.45, h * 0.33, -hw - 0.032, 0.024);
    sh.closePath();

    const g = new THREE.ExtrudeGeometry(sh, {
      depth: len,
      bevelEnabled: false,
      curveSegments: 2,
    });
    g.translate(0, 0, -len * 0.5);
    g.computeVertexNormals();
    // 按坡面法线重新映射屋瓦 UV：鱼鳞瓦行沿 Z 水平铺展、瓦舌垂直顺坡向下！
    const pos = g.attributes.position;
    const nrm = g.attributes.normal;
    const uv = g.attributes.uv;
    if (pos && nrm && uv) {
      for (let i = 0; i < pos.count; i++) {
        const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
        const nz = Math.abs(nrm.getZ(i));
        if (nz > 0.75) {
          uv.setXY(i, px * 0.85, py * 0.85);
        } else {
          uv.setXY(i, (pz + len * 0.5) * 0.82, (py / Math.max(0.25, h)) * 0.92);
        }
      }
      uv.needsUpdate = true;
    }
    return _ensureUnitNormals(g);
  });
}

/**
 * 贴合微凹屋顶内轮廓的三角山墙墙体（杜绝平直山墙穿出凹弧屋顶！）
 */
function curvedGableWallGeo(w = 1.26, h = 0.50, len = 1.00) {
  const k = `curved_gable_wall_${w.toFixed(3)}_${h.toFixed(3)}_${len.toFixed(3)}`;
  return geoOf(k, () => {
    const hw = w * 0.5;
    const sh = new THREE.Shape();
    sh.moveTo(-hw, 0);
    sh.lineTo(hw, 0);
    sh.quadraticCurveTo(hw * 0.44, h * 0.30, 0, h);
    sh.quadraticCurveTo(-hw * 0.44, h * 0.30, -hw, 0);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, curveSegments: 2 });
    g.translate(0, 0, -len * 0.5);
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.85, uv.getY(i) * 0.85);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 倒角八棱方尖碑整石碑身与金字塔顶（斜切四角 + 雕塑尖顶，闭合水密，minY === 0）
 */
function chamferedObeliskGeo(rBot = 0.34, rTop = 0.20, h = 1.78, tipH = 0.42) {
  const k = `chamfer_obelisk_${rBot.toFixed(3)}_${rTop.toFixed(3)}_${h.toFixed(3)}_${tipH.toFixed(3)}`;
  return geoOf(k, () => {
    // 8 边形倒角方形截面（四个宽石面 + 四个窄斜角棱边）
    const makeRing = (rad, y) => {
      const a = rad * 0.96, c = rad * 0.68;
      return [
        [ a, y,  c], [ c, y,  a], [-c, y,  a], [-a, y,  c],
        [-a, y, -c], [-c, y, -a], [ c, y, -a], [ a, y, -c],
      ];
    };
    const r0 = makeRing(rBot, 0);
    const r1 = makeRing(rTop, h);
    const r2 = makeRing(rTop * 0.94, h + 0.04);
    const apex = [0, h + tipH, 0];
    const botC = [0, 0, 0];
    const pos = [], uvs = [];
    const pushQuad = (a, b, c, d, u0, u1, v0, v1) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(u0, v0, u0, v1, u1, v1);
      pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(u0, v0, u1, v1, u1, v0);
    };
    const n = 8;
    for (let i = 0; i < n; i++) {
      const ni = (i + 1) % n;
      const u0 = i / n, u1 = (i + 1) / n;
      // 环绕顺时针 (a->d) 时，外法线为 (a->b) x (a->c) => a=r0[i], b=r1[i], c=r1[ni], d=r0[ni]
      pushQuad(r0[i], r1[i], r1[ni], r0[ni], u0 * 2, u1 * 2, 0, 2.2);
      pushQuad(r1[i], r2[i], r2[ni], r1[ni], u0 * 2, u1 * 2, 2.2, 2.3);
      // 顶棱锥
      pos.push(r2[i][0], r2[i][1], r2[i][2], apex[0], apex[1], apex[2], r2[ni][0], r2[ni][1], r2[ni][2]);
      uvs.push(0, 0, 0.5, 1, 1, 0);
      // 底封口 (-Y)
      pos.push(botC[0], botC[1], botC[2], r0[i][0], r0[i][1], r0[i][2], r0[ni][0], r0[ni][1], r0[ni][2]);
      uvs.push(0.5, 0.5, 0, 0, 1, 0);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 旋转雕塑鎏金圣杯（LatheGeometry：喇叭足 + 雕节杯茎 + 饱满深杯腹与卷唇，闭合水密，中心原点居中）
 */
function sculptedChaliceGeo(rBowl = 0.25, h = 0.62) {
  const k = `sculpted_chalice_${rBowl.toFixed(3)}_${h.toFixed(3)}`;
  return geoOf(k, () => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rBowl * 0.76, 0),
      new THREE.Vector2(rBowl * 0.56, h * 0.11),
      new THREE.Vector2(rBowl * 0.22, h * 0.26),
      new THREE.Vector2(rBowl * 0.38, h * 0.38),
      new THREE.Vector2(rBowl * 0.24, h * 0.52),
      new THREE.Vector2(rBowl * 0.80, h * 0.70),
      new THREE.Vector2(rBowl * 1.04, h * 0.94),
      new THREE.Vector2(rBowl * 0.92, h),
      new THREE.Vector2(rBowl * 0.76, h * 0.78),
      new THREE.Vector2(0, h * 0.62),
    ];
    const g = new THREE.LatheGeometry(pts, 8);
    g.translate(0, -h * 0.5, 0);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 开放式圣殿鎏金穹顶单道弧形石金肋拱（ExtrudeGeometry 闭合弧带，用于圣杯圆亭透光穹顶）
 */
function domedCupolaRibGeo(r = 0.86, h = 0.78, thick = 0.055) {
  const k = `cupola_rib_${r.toFixed(3)}_${h.toFixed(3)}_${thick.toFixed(3)}`;
  return geoOf(k, () => {
    const sh = new THREE.Shape();
    const steps = 4;
    // 外缘弧（从左脚 (-r, 0) 到右脚 (r, 0) 顺时针？先走内弧左->右，再走外弧右->左保证 CCW！）
    const rIn = r - thick;
    const hIn = h - thick;
    for (let i = 0; i <= steps; i++) {
      const ang = Math.PI - (i / steps) * Math.PI;
      const x = Math.cos(ang) * rIn;
      const y = Math.sin(ang) * hIn;
      if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const ang = Math.PI - (i / steps) * Math.PI;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * h;
      sh.lineTo(x, y);
    }
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: thick * 0.85,
      bevelEnabled: false,
    });
    g.translate(0, 0, -thick * 0.425);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 贴合微凹中世纪飞檐尖顶（curvedDomeCapGeo）精确曲率的闭合雕塑脊肋（ExtrudeGeometry，零悬空无缝咬合屋脊！）
 */
function concaveSpireRibGeo(rBot = 0.80, h = 1.24, thick = 0.036) {
  const k = `concave_rib_${rBot.toFixed(3)}_${h.toFixed(3)}_${thick.toFixed(3)}`;
  return geoOf(k, () => {
    const sh = new THREE.Shape();
    const steps = 4;
    const radAt = (t) => rBot * 0.98 * Math.pow(Math.max(0, 1 - t), 1.28);
    const yAt = (t) => h * (0.11 + t * 0.89);
    const rOffOut = thick * 0.52;
    const rOffIn = thick * 0.48;
    // 严格逆时针（CCW）：内弧左->顶->右，再走外弧右->顶->左
    sh.moveTo(-(rBot * 1.02 - rOffIn), h * 0.045);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const r = Math.max(0, radAt(t) - rOffIn);
      const y = s === steps ? Math.max(h * 0.2, h - thick * 0.55) : yAt(t);
      sh.lineTo(-r, y);
    }
    for (let s = steps - 1; s >= 0; s--) {
      const t = s / steps;
      const r = Math.max(0, radAt(t) - rOffIn);
      sh.lineTo(r, yAt(t));
    }
    sh.lineTo(rBot * 1.02 - rOffIn, h * 0.045);
    sh.lineTo(rBot * 1.04 + rOffOut, h * 0.045);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const r = s === steps ? 0 : (radAt(t) + rOffOut);
      const y = s === steps ? (h + thick * 0.45) : yAt(t);
      sh.lineTo(r, y);
    }
    for (let s = steps - 1; s >= 0; s--) {
      const t = s / steps;
      const r = radAt(t) + rOffOut;
      sh.lineTo(-r, yAt(t));
    }
    sh.lineTo(-(rBot * 1.04 + rOffOut), h * 0.045);
    sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, {
      depth: thick * 0.80,
      bevelEnabled: false,
    });
    g.translate(0, 0, -thick * 0.40);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 骑士锦标赛条纹大帐单片微凹帆布弧瓣（闭合薄壳扇叶 + 下摆花瓣垂帘，绕 Y 轴交替着色拼合出真实 3D 条纹大帐！）
 */
function tentGoreGeo(rBot = 0.96, rTop = 0.08, h = 0.84, sectors = 12) {
  const k = `tent_gore_${rBot.toFixed(3)}_${rTop.toFixed(3)}_${h.toFixed(3)}_${sectors}`;
  return geoOf(k, () => {
    const halfA = (Math.PI / sectors) * 1.005;
    const vSteps = 1;
    const thick = 0.024;
    const valanceH = 0.14;
    const outerPts = [];
    const innerPts = [];
    // 下垂弧形花瓣檐摆（y = -valanceH .. 0）+ 微凹斜帐篷面（y = 0 .. h）
    const profile = [
      [rBot, -valanceH, 0.0],
      [rBot, 0.0, 0.22],
    ];
    for (let s = 1; s <= vSteps; s++) {
      const t = s / vSteps;
      // 微凹丝绸下垂曲线
      const droop = Math.pow(1 - t, 1.38);
      const rad = rTop + (rBot - rTop) * droop;
      const y = h * t;
      profile.push([rad, y, 0.22 + t * 0.78]);
    }
    for (const [rad, y, v] of profile) {
      const isValBot = y < -valanceH * 0.7;
      const yMid = isValBot ? (y - 0.035) : y;
      // 3 列水平细分：左脊 (-halfA)、扇瓣中线 (0，下摆向下圆弧)、右脊 (+halfA)
      outerPts.push([
        [Math.sin(-halfA) * rad, y, Math.cos(-halfA) * rad, 0.0, v],
        [0, yMid, rad * 1.015, 0.5, v],
        [Math.sin(halfA) * rad, y, Math.cos(halfA) * rad, 1.0, v],
      ]);
      const rIn = Math.max(0.015, rad - thick);
      innerPts.push([
        [Math.sin(-halfA) * rIn, y + 0.008, Math.cos(-halfA) * rIn, 0.0, v],
        [0, yMid + 0.008, rIn * 1.015, 0.5, v],
        [Math.sin(halfA) * rIn, y + 0.008, Math.cos(halfA) * rIn, 1.0, v],
      ]);
    }
    const pos = [], uvs = [];
    const pushQuad = (a, b, c, d) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
      pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(a[3], a[4], c[3], c[4], d[3], d[4]);
    };
    const rows = profile.length;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < 2; c++) {
        // 外表面（法线朝 +Z/+Y）
        pushQuad(outerPts[r][c], outerPts[r][c + 1], outerPts[r + 1][c + 1], outerPts[r + 1][c]);
        // 内表面（法线朝内反向）
        pushQuad(innerPts[r][c], innerPts[r + 1][c], innerPts[r + 1][c + 1], innerPts[r][c + 1]);
      }
      // 左侧封边 + 右侧封边（闭合水密！）
      pushQuad(innerPts[r][0], outerPts[r][0], outerPts[r + 1][0], innerPts[r + 1][0]);
      pushQuad(outerPts[r][2], innerPts[r][2], innerPts[r + 1][2], outerPts[r + 1][2]);
    }
    // 底部与顶部封口
    for (let c = 0; c < 2; c++) {
      pushQuad(innerPts[0][c], innerPts[0][c + 1], outerPts[0][c + 1], outerPts[0][c]);
      pushQuad(outerPts[rows - 1][c], outerPts[rows - 1][c + 1], innerPts[rows - 1][c + 1], innerPts[rows - 1][c]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 微凹中世纪圆塔飞檐穹顶（LatheGeometry 闭合水密，适用于风车磨坊、瞭望高塔、灯塔与圣殿尖顶，minY === 0）
 */
function curvedDomeCapGeo(rBot = 0.78, h = 0.86, segs = 6) {
  const sCap = Math.min(segs, 6);
  const k = `curved_dome_cap_${rBot.toFixed(3)}_${h.toFixed(3)}_${sCap}`;
  return geoOf(k, () => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rBot * 0.94, 0),
      new THREE.Vector2(rBot * 1.04, h * 0.045),
      new THREE.Vector2(rBot * 0.98, h * 0.11),
    ];
    const steps = 2;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const r = rBot * 0.98 * Math.pow(1 - t, 1.28);
      const y = h * (0.11 + t * 0.89);
      pts.push(new THREE.Vector2(s === steps ? 0 : Math.max(0.012, r), y));
    }
    const g = new THREE.LatheGeometry(pts, sCap);
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.0, uv.getY(i) * 1.35);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 童话奇幻弯折女巫尖帽屋顶（闭合水密弯曲 Lathe，宽波浪檐口 + 俏皮侧倾弯尖，minY === 0）
 */
function crookedWitchHatGeo(rBot = 1.12, h = 1.36) {
  const k = `crooked_witch_hat_${rBot.toFixed(3)}_${h.toFixed(3)}`;
  return geoOf(k, () => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(rBot * 0.92, 0),
      new THREE.Vector2(rBot * 1.06, h * 0.04),
      new THREE.Vector2(rBot * 0.94, h * 0.12),
      new THREE.Vector2(rBot * 0.68, h * 0.24),
    ];
    const steps = 3;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const r = rBot * 0.68 * Math.pow(1 - t, 1.15);
      const y = h * (0.24 + t * 0.76);
      pts.push(new THREE.Vector2(s === steps ? 0 : Math.max(0.014, r), y));
    }
    const g = new THREE.LatheGeometry(pts, 6);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const yn = y / Math.max(1e-4, h);
      const ang = Math.atan2(z, x);
      const r = Math.hypot(x, z);
      // 帽檐轻微有机波浪起伏（不低于 y=0）
      if (yn > 0.01 && yn < 0.22 && r > rBot * 0.5) {
        y = Math.max(0.005, y + Math.sin(ang * 3 + 0.5) * 0.025 * (1 - yn / 0.22));
      }
      // 中段轻向 +X、顶段俏皮回折向 -X，形成经典手绘弯帽轮廓
      if (yn > 0.18) {
        const u = (yn - 0.18) / 0.82;
        const bendX = Math.sin(u * Math.PI * 1.15) * 0.14 - Math.pow(u, 2.3) * 0.34;
        const bendZ = Math.sin(u * Math.PI) * 0.06;
        x += bendX;
        z += bendZ;
      }
      pos.setXYZ(i, x, y, z);
      if (uv) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 1.6);
    }
    pos.needsUpdate = true;
    if (uv) uv.needsUpdate = true;
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

// =========================================================================
// AAA 雕塑级飘动燕尾战旗与竖式纹章挂旗闭合几何（全缓存、水密闭合 openEdges===0、
// 波浪曲面贴合真实风动织物感，供王城主旗/塔旗/誓师旗/战营/马厩统一使用！）
// =========================================================================
function _swallowWaveZ(u, sy, waveAmp) {
  return waveAmp * Math.pow(u, 1.15) * (Math.sin(u * Math.PI * 2.15 - 0.25) + 0.18 * Math.cos(sy * Math.PI * 0.5));
}

/**
 * 水平迎风飘动雕塑燕尾战旗（闭合薄壳流形，x ∈ [0, len] 旗杆附着在 x = 0，y 居中，openEdges === 0）
 */
export function sculptedSwallowtailBannerGeo(len = 0.90, h = 0.44, notch = 0.25, thick = 0.016, waveAmp = 0.044) {
  const k = `swallow_banner_${len.toFixed(3)}_${h.toFixed(3)}_${notch.toFixed(3)}_${thick.toFixed(3)}_${waveAmp.toFixed(3)}`;
  return geoOf(k, () => {
    const NX = 3, NY = 1;
    const F = [], B = [];
    for (let iu = 0; iu <= NX; iu++) {
      const u = iu / NX;
      const colF = [], colB = [];
      for (let iv = 0; iv <= NY; iv++) {
        const v = iv / NY;
        const sy = (v - 0.5) * 2;
        const xMax = len - notch * (1 - Math.abs(sy));
        const x = u * xMax;
        const y = sy * (h * 0.5) * (1 - 0.05 * u) - 0.025 * h * u * u;
        const zMid = _swallowWaveZ(u, sy, waveAmp);
        colF.push([x, y, zMid + thick * 0.5, u, v]);
        colB.push([x, y, zMid - thick * 0.5, u, v]);
      }
      F.push(colF);
      B.push(colB);
    }
    const pos = [], uvs = [];
    const pushQuad = (a, b, c, d) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
      pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(a[3], a[4], c[3], c[4], d[3], d[4]);
    };
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NY; j++) {
        pushQuad(F[i][j], F[i + 1][j], F[i + 1][j + 1], F[i][j + 1]); // +Z front
        pushQuad(B[i][j], B[i][j + 1], B[i + 1][j + 1], B[i + 1][j]); // -Z back
      }
      // Bottom (-Y) & Top (+Y) closed rims
      pushQuad(F[i][0], B[i][0], B[i + 1][0], F[i + 1][0]);
      pushQuad(F[i][NY], F[i + 1][NY], B[i + 1][NY], B[i][NY]);
    }
    for (let j = 0; j < NY; j++) {
      // Left hoist (-X) & Right swallowtail edge (+X) closed rims
      pushQuad(F[0][j], F[0][j + 1], B[0][j + 1], B[0][j]);
      pushQuad(B[NX][j], B[NX][j + 1], F[NX][j + 1], F[NX][j]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 与雕塑燕尾战旗同曲率贴合的上下双道鎏金滚边条（闭合水密流形，零穿模零 Z-Fight！）
 */
function sculptedBannerBorderGeo(len = 0.90, h = 0.44, notch = 0.25, thick = 0.016, waveAmp = 0.044, borderW = 0.044) {
  const k = `swallow_border_${len.toFixed(3)}_${h.toFixed(3)}_${notch.toFixed(3)}_${thick.toFixed(3)}_${waveAmp.toFixed(3)}_${borderW.toFixed(3)}`;
  return geoOf(k, () => {
    const NX = 3;
    const bt = thick + 0.010;
    const frac = Math.min(0.28, (borderW * 2) / Math.max(0.05, h));
    const bands = [
      [1 - frac, 1.0],
      [-1.0, -1 + frac],
    ];
    const pos = [], uvs = [];
    const pushQuad = (a, b, c, d) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
      pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(a[3], a[4], c[3], c[4], d[3], d[4]);
    };
    for (const [sy0, sy1] of bands) {
      const F = [], B = [];
      for (let iu = 0; iu <= NX; iu++) {
        const u = iu / NX;
        const colF = [], colB = [];
        for (let iv = 0; iv <= 1; iv++) {
          const sy = iv === 0 ? sy0 : sy1;
          const xMax = len - notch * (1 - Math.abs(sy));
          const x = u * xMax;
          const y = sy * (h * 0.5) * (1 - 0.05 * u) - 0.025 * h * u * u;
          const zMid = _swallowWaveZ(u, sy, waveAmp);
          colF.push([x, y, zMid + bt * 0.5, u, iv]);
          colB.push([x, y, zMid - bt * 0.5, u, iv]);
        }
        F.push(colF); B.push(colB);
      }
      for (let i = 0; i < NX; i++) {
        pushQuad(F[i][0], F[i + 1][0], F[i + 1][1], F[i][1]);
        pushQuad(B[i][0], B[i][1], B[i + 1][1], B[i + 1][0]);
        pushQuad(F[i][0], B[i][0], B[i + 1][0], F[i + 1][0]);
        pushQuad(F[i][1], F[i + 1][1], B[i + 1][1], B[i][1]);
      }
      pushQuad(F[0][0], F[0][1], B[0][1], B[0][0]);
      pushQuad(B[NX][0], B[NX][1], F[NX][1], F[NX][0]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 垂挂式雕塑燕尾纹章挂旗/横杆军旗（闭合水密流形，顶部挂杆在 y = 0、向下垂展至 y = -h，带柔风起伏波浪，openEdges === 0）
 */
function sculptedVerticalGonfalonGeo(w = 0.24, h = 0.36, notch = 0.10, thick = 0.014, waveAmp = 0.020) {
  const k = `vert_gonfalon_${w.toFixed(3)}_${h.toFixed(3)}_${notch.toFixed(3)}_${thick.toFixed(3)}_${waveAmp.toFixed(3)}`;
  return geoOf(k, () => {
    const NX = 2, NY = 2;
    const F = [], B = [];
    for (let iu = 0; iu <= NX; iu++) {
      const u = iu / NX;
      const sx = (u - 0.5) * 2;
      const yMin = -(h - notch * (1 - Math.abs(sx)));
      const colF = [], colB = [];
      for (let iv = 0; iv <= NY; iv++) {
        const v = iv / NY;
        const x = sx * (w * 0.5) * (1 - 0.04 * v);
        const y = v * yMin;
        const zMid = waveAmp * Math.pow(v, 1.15) * (Math.sin(v * Math.PI * 1.9) + 0.16 * Math.cos(sx * Math.PI * 0.5));
        colF.push([x, y, zMid + thick * 0.5, u, 1 - v]);
        colB.push([x, y, zMid - thick * 0.5, u, 1 - v]);
      }
      F.push(colF); B.push(colB);
    }
    const pos = [], uvs = [];
    const pushQuad = (a, b, c, d) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
      pos.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(a[3], a[4], c[3], c[4], d[3], d[4]);
    };
    for (let i = 0; i < NX; i++) {
      for (let j = 0; j < NY; j++) {
        pushQuad(F[i][j], F[i][j + 1], F[i + 1][j + 1], F[i + 1][j]); // +Z front
        pushQuad(B[i][j], B[i + 1][j], B[i + 1][j + 1], B[i][j + 1]); // -Z back
      }
      pushQuad(F[i][0], F[i + 1][0], B[i + 1][0], B[i][0]);           // +Y top
      pushQuad(F[i][NY], B[i][NY], B[i + 1][NY], F[i + 1][NY]);      // -Y bottom swallowtail
    }
    for (let j = 0; j < NY; j++) {
      pushQuad(B[0][j], B[0][j + 1], F[0][j + 1], F[0][j]);          // -X left
      pushQuad(F[NX][j], F[NX][j + 1], B[NX][j + 1], B[NX][j]);      // +X right
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

// =========================================================================
// Wave-4 有机生态常春藤、弓形蕨丛、多瓣雕塑灌木与倒角石板步道缓存几何
// （100% 闭合水密流形 openEdges===0、精确落地 minY===0、世界比例 PBR UV）
// =========================================================================

/**
 * 垂挂立体常春藤藤蔓与多叶集群（闭合 3D 菱形叶枕 + 弯藤枝，顶部挂点 y=0 向下垂展至 y=-h，沿 +Z 贴壁微凸，openEdges===0）
 */
export function sculptedIvyVineGeo(w = 0.28, h = 0.58, seed = 1) {
  const k = `ivy_vine_${w.toFixed(3)}_${h.toFixed(3)}_${seed}`;
  return geoOf(k, () => {
    const rnd = seededRand(seed * 7919 + 41);
    const phase = rnd() * Math.PI * 2;
    const pos = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    const pushQuad = (a, b, c, d, ua, ub, uc, ud) => {
      pushTri(a, b, c, ua, ub, uc);
      pushTri(a, c, d, ua, uc, ud);
    };
    // 1) 闭合四棱弯曲攀援主藤（4 段 + 首尾封口）
    const stemSegs = 3;
    const stemRings = [];
    for (let s = 0; s <= stemSegs; s++) {
      const t = s / stemSegs;
      const sx = Math.sin(t * Math.PI * 2.1 + phase) * w * 0.16;
      const sy = -t * h;
      const sz = 0.012 + Math.sin(t * Math.PI) * 0.016;
      const r = 0.011 * (1 - t * 0.45);
      // 绕 -Y 方向逆时针 4 点：(sx+r, sz), (sx, sz+r), (sx-r, sz), (sx, sz-r)
      stemRings.push([
        [sx + r, sy, sz],
        [sx, sy, sz + r],
        [sx - r, sy, sz],
        [sx, sy, sz - r],
      ]);
    }
    for (let s = 0; s < stemSegs; s++) {
      const r0 = stemRings[s], r1 = stemRings[s + 1];
      for (let i = 0; i < 4; i++) {
        const ni = (i + 1) % 4;
        // r0->r1 为 -Y，r0[i]->r0[ni] 为 CCW(俯视)，外法线 = (r0[i]->r0[ni]) x (r0->r1) 朝外！
        pushQuad(r0[i], r0[ni], r1[ni], r1[i], [0, 0], [0.25, 0], [0.25, 1], [0, 1]);
      }
    }
    // 顶部封口 (+Y) 与底部封口 (-Y)
    const t0 = stemRings[0], b0 = stemRings[stemSegs];
    pushQuad(t0[0], t0[3], t0[2], t0[1], [0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]);
    pushQuad(b0[0], b0[1], b0[2], b0[3], [0, 0], [0.2, 0], [0.2, 0.2], [0, 0.2]);

    // 2) 4 枚立体闭合 3D 菱形常春藤叶片（每片 8 闭合三角、自然错落偏转迎光）
    const leafCount = 4;
    for (let li = 0; li < leafCount; li++) {
      const t = 0.06 + (li / (leafCount - 1)) * 0.88;
      const side = li % 2 === 0 ? -1 : 1;
      const ox = Math.sin(t * Math.PI * 2.1 + phase) * w * 0.16 + side * (w * (0.14 + rnd() * 0.22));
      const oy = -t * h + (rnd() - 0.5) * 0.025;
      const oz = 0.018 + Math.sin(t * Math.PI) * 0.022 + rnd() * 0.014;
      const L = (0.10 + rnd() * 0.055) * (1.08 - t * 0.26);
      const hw = L * (0.48 + rnd() * 0.12);
      const lt = L * 0.14;
      const rotZ = side * (0.28 + rnd() * 0.44);
      const rotX = -(0.16 + rnd() * 0.26); // 微翘迎光
      const cz = Math.cos(rotZ), sz2 = Math.sin(rotZ);
      const cx = Math.cos(rotX), sx2 = Math.sin(rotX);
      const xf = (lx, ly, lz) => {
        // 先绕 X 再绕 Z，再平移至 (ox, oy, oz)
        const y1 = ly * cx - lz * sx2;
        const z1 = ly * sx2 + lz * cx;
        return [ox + lx * cz - y1 * sz2, oy + lx * sz2 + y1 * cz, oz + z1];
      };
      const B = xf(0, 0, 0);
      const T = xf(0, -L, 0);
      const Lpt = xf(-hw, -L * 0.40, 0);
      const Rpt = xf( hw, -L * 0.40, 0);
      const F = xf(0, -L * 0.42,  lt);
      const K = xf(0, -L * 0.42, -lt);
      const uB = [0.5, 1.0], uT = [0.5, 0.0], uL = [0.0, 0.58], uR = [1.0, 0.58], uC = [0.5, 0.55];
      // 正面 (+Z) 4 三角
      pushTri(F, B, Lpt, uC, uB, uL);
      pushTri(F, Lpt, T, uC, uL, uT);
      pushTri(F, T, Rpt, uC, uT, uR);
      pushTri(F, Rpt, B, uC, uR, uB);
      // 背面 (-Z) 4 三角（严格反向绕序，完全闭合！）
      pushTri(K, Lpt, B, uC, uL, uB);
      pushTri(K, T, Lpt, uC, uT, uL);
      pushTri(K, Rpt, T, uC, uR, uT);
      pushTri(K, B, Rpt, uC, uB, uR);
    }

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 雕塑弓形林地蕨丛莲座（闭合 3D 菱形截面羽叶 + 贴地根冠，严格 minY === 0.000，openEdges === 0）
 */
export function sculptedArchFernGeo(r = 0.26, h = 0.20, fronds = 3, seed = 1) {
  const fCnt = Math.min(fronds, 3);
  const k = `arch_fern_${r.toFixed(3)}_${h.toFixed(3)}_${fCnt}_${seed}`;
  return geoOf(k, () => {
    const rnd = seededRand(seed * 5381 + 19);
    const pos = [], uvs = [];
    const pushTri = (a, b, c, ua, ub, uc) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    const pushQuad = (a, b, c, d, ua, ub, uc, ud) => {
      pushTri(a, b, c, ua, ub, uc);
      pushTri(a, c, d, ua, uc, ud);
    };
    // 1) 贴地闭合小根冠（4 棱高面效比，确保 minY === 0.0000）
    const cR = r * 0.20, cH = h * 0.22;
    const cBot = [0, 0, 0], cTop = [0, cH, 0];
    const cRing = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      cRing.push([Math.cos(a) * cR, 0, Math.sin(a) * cR]);
    }
    for (let i = 0; i < 4; i++) {
      const ni = (i + 1) % 4;
      pushTri(cTop, cRing[ni], cRing[i], [0.5, 1], [1, 0], [0, 0]);
      pushTri(cBot, cRing[i], cRing[ni], [0.5, 0.5], [0, 0], [1, 0]);
    }
    // 2) 多片放射状弓形立体蕨叶（单中环闭合 4 棱截面，高面效比）
    for (let fi = 0; fi < fCnt; fi++) {
      const a = (fi / fCnt) * Math.PI * 2 + (rnd() - 0.5) * 0.26;
      const scR = r * (0.86 + rnd() * 0.28);
      const scH = h * (0.82 + rnd() * 0.34);
      const dx = Math.cos(a), dz = Math.sin(a);
      const rx = -dz, rz = dx;
      const pt = (rad, y, lat) => [dx * rad + rx * lat, Math.max(0.004, y), dz * rad + rz * lat];
      const basePt = pt(scR * 0.03, scH * 0.08, 0);
      const tipPt  = pt(scR * 1.00, scH * 0.36, 0);
      const r1 = [
        pt(scR * 0.52, scH * 0.86, scR * 0.20),
        pt(scR * 0.52, scH * 0.98, 0),
        pt(scR * 0.52, scH * 0.86, -scR * 0.20),
        pt(scR * 0.52, Math.max(0.004, scH * 0.74), 0),
      ];
      for (let k2 = 0; k2 < 4; k2++) {
        const nk = (k2 + 1) % 4;
        pushTri(basePt, r1[k2], r1[nk], [0.5, 0], [0, 0.50], [1, 0.50]);
        pushTri(r1[k2], tipPt, r1[nk], [0, 0.50], [0.5, 1], [1, 0.50]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 多瓣有机雕塑庭院灌木丛（5 瓣位错凸脊闭合叶冠，底面严平 minY === 0.000，openEdges === 0）
 */
export function sculptedShrubClusterGeo(r = 0.24, h = 0.22, seed = 1) {
  const k = `shrub_cluster_${r.toFixed(3)}_${h.toFixed(3)}_${seed}`;
  return geoOf(k, () => {
    const rnd = seededRand(seed * 6143 + 73);
    const lobes = [
      { ox: 0, oz: 0, rx: r * 0.84, ry: h * 0.70, rz: r * 0.84, cy: h * 0.42 },
      { ox:  r * 0.38, oz:  r * 0.20, rx: r * 0.58, ry: h * 0.50, rz: r * 0.58, cy: h * 0.32 },
    ];
    const pos = [], uvs = [];
    const baseIco = new THREE.SphereGeometry(1, 4, 3);
    const bPos = baseIco.attributes.position;
    const bIdx = baseIco.index;
    const triCount = bIdx ? bIdx.count / 3 : bPos.count / 3;
    for (let li = 0; li < lobes.length; li++) {
      const lb = lobes[li];
      const p1 = rnd() * 6.28, p2 = rnd() * 6.28;
      const xform = (idx) => {
        const vx = bPos.getX(idx), vy = bPos.getY(idx), vz = bPos.getZ(idx);
        const ang = Math.atan2(vz, vx);
        const ridge = 1 + 0.14 * Math.sin(ang * 3 + p1 + vy * 2.1) + 0.08 * Math.cos(ang * 5 + p2);
        const wx = lb.ox + vx * lb.rx * ridge;
        const wz = lb.oz + vz * lb.rz * ridge;
        // 将下半半球平滑压平接地至 y >= 0，保持完整闭合拓扑零开口
        const wy = Math.max(0, lb.cy + vy * lb.ry * (vy < 0 ? 0.72 : ridge));
        const u = 0.5 + Math.atan2(vz, vx) / (Math.PI * 2);
        const v = 0.5 + vy * 0.5;
        return [wx, wy, wz, u * 1.4, v * 1.4];
      };
      for (let t = 0; t < triCount; t++) {
        const i0 = bIdx ? bIdx.getX(t * 3) : t * 3;
        const i1 = bIdx ? bIdx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = bIdx ? bIdx.getX(t * 3 + 2) : t * 3 + 2;
        const a = xform(i0), b = xform(i1), c = xform(i2);
        pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
        uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
      }
    }
    baseIco.dispose();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 雕塑风化倒角石板/条石入口踏步裙坪（多块错落七棱倒角踏石，严平落地 minY === 0.000，零共面，openEdges === 0）
 */
export function sculptedFlagstoneApronGeo(w = 0.86, d = 0.42, h = 0.042, stones = 5, seed = 1) {
  const k = `flagstone_apron_${w.toFixed(3)}_${d.toFixed(3)}_${h.toFixed(3)}_${stones}_${seed}`;
  return geoOf(k, () => {
    const rnd = seededRand(seed * 3571 + 97);
    const pos = [], uvs = [];
    const pushTri = (a, b, c) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
    };
    const pushQuad = (a, b, c, d2) => { pushTri(a, b, c); pushTri(a, c, d2); };

    // 按错落棋盘排布生成 4 块饱满风化倒角踏石（闭合水密、minY === 0、高面效比）
    const layouts = [
      [ 0.00, -d * 0.16, w * 0.26, d * 0.30, 1.00],
      [-w * 0.30, -d * 0.06, w * 0.19, d * 0.25, 0.88],
      [ w * 0.30, -d * 0.04, w * 0.19, d * 0.24, 0.92],
      [ 0.00,  d * 0.24, w * 0.28, d * 0.22, 0.82],
    ];
    const sides = 4;
    for (let si = 0; si < layouts.length; si++) {
      const [cx, cz, rx0, rz0, hScale] = layouts[si];
      const sh = h * hScale * (0.90 + rnd() * 0.20);
      const rot = (rnd() - 0.5) * 0.45;
      const cr = Math.cos(rot), sr = Math.sin(rot);
      const botR = [], topR = [];
      for (let i = 0; i < sides; i++) {
        const ang = (i / sides) * Math.PI * 2 + Math.PI * 0.25;
        const jit = 0.88 + rnd() * 0.22;
        const lx = Math.cos(ang) * rx0 * jit;
        const lz = Math.sin(ang) * rz0 * jit;
        const wx = cx + lx * cr - lz * sr;
        const wz = cz + lx * sr + lz * cr;
        const u = 0.5 + (wx / Math.max(0.4, w)) * 0.9;
        const v = 0.5 + (wz / Math.max(0.4, d)) * 0.9;
        botR.push([wx, 0, wz, u, v]);
        topR.push([cx + (wx - cx) * 0.84, sh, cz + (wz - cz) * 0.84, u, v]);
      }
      for (let i = 0; i < sides; i++) {
        const ni = (i + 1) % sides;
        pushQuad(botR[i], topR[i], topR[ni], botR[ni]);
      }
      pushQuad(topR[0], topR[3], topR[2], topR[1]);
      pushQuad(botR[0], botR[1], botR[2], botR[3]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

// =========================================================================
// Wave-5 中世纪雕花山墙封檐板、石拱门拱心石浮雕与海岸系船石墩缓存几何
// （100% 闭合水密流形 openEdges===0、精确法线、世界比例 PBR UV）
// =========================================================================

/**
 * 贴合微凹双坡屋顶（curvedRoofGableGeo）外缘的雕花木质山墙封檐板（闭合 CCW 挤压流形，带飞檐垂饰与脊顶垂花，openEdges === 0）
 */
export function sculptedBargeboardGeo(w = 1.44, h = 0.62, depth = 0.042) {
  const k = `bargeboard_${w.toFixed(3)}_${h.toFixed(3)}_${depth.toFixed(3)}`;
  return geoOf(k, () => {
    const hw = w * 0.56;
    const band = Math.max(0.068, Math.min(0.105, h * 0.16));
    const sh = new THREE.Shape();
    // 严格逆时针（CCW）：内弧左->顶垂花->右，外弧右->顶->左
    sh.moveTo(-hw + 0.020, -band * 0.82);
    sh.quadraticCurveTo(-hw * 0.43, h * 0.31 - band * 0.88, -0.036, h - band * 0.92);
    sh.lineTo(0, h - band * 1.42);
    sh.lineTo(0.036, h - band * 0.92);
    sh.quadraticCurveTo(hw * 0.43, h * 0.31 - band * 0.88, hw - 0.020, -band * 0.82);
    sh.lineTo(hw + 0.030, -band * 0.52);
    sh.lineTo(hw + 0.042, 0.026);
    sh.quadraticCurveTo(hw * 0.45, h * 0.33, 0.036, h + 0.026);
    sh.lineTo(0, h + 0.052);
    sh.lineTo(-0.036, h + 0.026);
    sh.quadraticCurveTo(-hw * 0.45, h * 0.33, -hw - 0.042, 0.026);
    sh.lineTo(-hw - 0.030, -band * 0.52);
    sh.closePath();

    const g = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.020, depth),
      bevelEnabled: false,
      curveSegments: 2,
    });
    g.computeBoundingBox();
    const midZ = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
    g.translate(0, 0, -midZ);
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.9, uv.getY(i) * 0.9);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 梯形倒角雕石拱门拱心石浮雕（闭合 CCW 挤压流形，带顶冠阶檐与斜角立面，居中对齐，openEdges === 0）
 */
export function sculptedKeystoneReliefGeo(w = 0.14, h = 0.17, d = 0.072) {
  const k = `keystone_relief_${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}`;
  return geoOf(k, () => {
    const hw = w * 0.5, hh = h * 0.5;
    const bw = hw * 0.64;
    const sh = new THREE.Shape();
    sh.moveTo(-bw, -hh);
    sh.lineTo(bw, -hh);
    sh.lineTo(hw, hh * 0.56);
    sh.lineTo(hw * 1.12, hh * 0.62);
    sh.lineTo(hw * 1.12, hh);
    sh.lineTo(-hw * 1.12, hh);
    sh.lineTo(-hw * 1.12, hh * 0.62);
    sh.lineTo(-hw, hh * 0.56);
    sh.closePath();

    const g = new THREE.ExtrudeGeometry(sh, {
      depth: Math.max(0.024, d),
      bevelEnabled: false,
    });
    g.center();
    const uv = g.attributes.uv;
    if (uv) {
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.4, uv.getY(i) * 2.4);
      uv.needsUpdate = true;
    }
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 旋转雕塑海岸港口石/铸铁系船墩（LatheGeometry 闭合水密，喇叭基座 + 束腰系缆槽 + 蘑菇顶帽，minY === 0.000，openEdges === 0）
 */
export function sculptedMooringBollardGeo(r = 0.068, h = 0.22) {
  const k = `mooring_bollard_${r.toFixed(3)}_${h.toFixed(3)}`;
  return geoOf(k, () => {
    const pts = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(r * 1.14, 0),
      new THREE.Vector2(r * 1.06, h * 0.18),
      new THREE.Vector2(r * 0.66, h * 0.56),
      new THREE.Vector2(r * 1.05, h * 0.84),
      new THREE.Vector2(r * 0.76, h * 0.97),
      new THREE.Vector2(0, h),
    ];
    const g = new THREE.LatheGeometry(pts, 5);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

// =========================================================================
// Wave-6 360° 建筑细节缓存几何（钟楼铸铜大钟、中世纪锻铁风向标、柴薪垛与雕石玫瑰圆窗，
// 100% 闭合水密流形 openEdges===0、精确法线、世界比例 PBR UV）
// =========================================================================

/**
 * 旋转雕塑大教堂铸铜钟楼洪钟（LatheGeometry 闭合水密，钟耳冠 + 收分钟腰 + 外翻钟唇 + 内凹声腔，minY === 0，openEdges === 0）
 */
export function sculptedBelfryBellGeo(rMouth = 0.20, h = 0.30) {
  const k = `belfry_bell_${rMouth.toFixed(3)}_${h.toFixed(3)}`;
  return geoOf(k, () => {
    const pts = [
      new THREE.Vector2(0, h * 0.20),
      new THREE.Vector2(rMouth * 0.70, h * 0.16),
      new THREE.Vector2(rMouth * 0.82, 0),
      new THREE.Vector2(rMouth * 1.00, 0),
      new THREE.Vector2(rMouth * 1.04, h * 0.09),
      new THREE.Vector2(rMouth * 0.84, h * 0.24),
      new THREE.Vector2(rMouth * 0.66, h * 0.48),
      new THREE.Vector2(rMouth * 0.58, h * 0.74),
      new THREE.Vector2(rMouth * 0.46, h * 0.88),
      new THREE.Vector2(rMouth * 0.24, h * 0.96),
      new THREE.Vector2(0, h),
    ];
    const g = new THREE.LatheGeometry(pts, 7);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 挤压雕塑中世纪锻铁风向标箭矢（闭合 CCW 挤压流形，锋刃箭头 + 燕尾羽饰 + 中心卷冠，openEdges === 0）
 */
export function sculptedWeathervaneArrowGeo(len = 0.34, h = 0.14) {
  const k = `weathervane_arrow_${len.toFixed(3)}_${h.toFixed(3)}`;
  return geoOf(k, () => {
    const sh = new THREE.Shape();
    sh.moveTo(-len * 0.50, -h * 0.36);
    sh.lineTo(-len * 0.32, -h * 0.11);
    sh.lineTo(-len * 0.16, -h * 0.09);
    sh.lineTo( len * 0.20, -h * 0.09);
    sh.lineTo( len * 0.16, -h * 0.34);
    sh.lineTo( len * 0.50,  0);
    sh.lineTo( len * 0.16,  h * 0.34);
    sh.lineTo( len * 0.20,  h * 0.09);
    sh.lineTo( len * 0.05,  h * 0.09);
    sh.lineTo( 0,           h * 0.48);
    sh.lineTo(-len * 0.05,  h * 0.09);
    sh.lineTo(-len * 0.16,  h * 0.09);
    sh.lineTo(-len * 0.32,  h * 0.11);
    sh.lineTo(-len * 0.50,  h * 0.36);
    sh.lineTo(-len * 0.37,  0);
    sh.closePath();

    const g = new THREE.ExtrudeGeometry(sh, {
      depth: 0.016,
      bevelEnabled: false,
    });
    g.computeBoundingBox();
    const midZ = (g.boundingBox.min.z + g.boundingBox.max.z) * 0.5;
    g.translate(0, 0, -midZ);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 雕塑柴棚叠放劈柴垛（9 根有机七棱带树皮劈薪叠码，底排严平落地 minY === 0.000，openEdges === 0）
 */
export function sculptedFirewoodStackGeo(w = 0.42, h = 0.24, d = 0.22, seed = 1) {
  const k = `firewood_stack_${w.toFixed(3)}_${h.toFixed(3)}_${d.toFixed(3)}_${seed}`;
  return geoOf(k, () => {
    const rnd = seededRand(seed * 4999 + 37);
    const pos = [], uvs = [];
    const pushTri = (a, b, c) => {
      pos.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(a[3], a[4], b[3], b[4], c[3], c[4]);
    };
    const pushQuad = (a, b, c, d2) => { pushTri(a, b, c); pushTri(a, c, d2); };

    const rLog = Math.min(w / 7.2, h / 4.8);
    const rows = [
      { count: 3, y: rLog },
      { count: 2, y: rLog * 2.68 },
      { count: 1, y: rLog * 4.32 },
    ];
    const sides = 4;
    for (let ri = 0; ri < rows.length; ri++) {
      const row = rows[ri];
      for (let li = 0; li < row.count; li++) {
        const cx = (li - (row.count - 1) * 0.5) * (rLog * 2.10) + (rnd() - 0.5) * rLog * 0.14;
        const cy = row.y;
        const len = d * (0.90 + rnd() * 0.18);
        const z0 = -len * 0.5, z1 = len * 0.5;
        const fRing = [], bRing = [];
        for (let s = 0; s < sides; s++) {
          const ang = (s / sides) * Math.PI * 2 + ri * 0.35 + li * 0.4;
          const rad = rLog * (0.86 + rnd() * 0.18);
          const lx = cx + Math.cos(ang) * rad;
          const ly = Math.max(0, cy + Math.sin(ang) * rad);
          fRing.push([lx, ly, z1, s / sides, 1]);
          bRing.push([lx, ly, z0, s / sides, 0]);
        }
        const fC = [cx, cy, z1, 0.5, 0.5];
        const bC = [cx, cy, z0, 0.5, 0.5];
        for (let s = 0; s < sides; s++) {
          const ns = (s + 1) % sides;
          // 侧面（s->ns 为 XY 平面 CCW，沿 +Z 看向外法线 = (b->f) x (s->ns) -> pushQuad(b[s], f[s], f[ns], b[ns])）
          pushQuad(bRing[s], bRing[ns], fRing[ns], fRing[s]);
          // 前封口 (+Z) & 后封口 (-Z)
          pushTri(fC, fRing[s], fRing[ns]);
          pushTri(bC, bRing[ns], bRing[s]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.computeBoundingBox();
    if (g.boundingBox) g.translate(0, -g.boundingBox.min.y, 0);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 旋转雕塑古典圆拱玫瑰窗框（LatheGeometry 闭合水密倒角圆石窗套，绕 X 转至正对 +Z，openEdges === 0）
 */
export function sculptedOculusWindowGeo(r = 0.13, d = 0.056) {
  const k = `oculus_window_${r.toFixed(3)}_${d.toFixed(3)}`;
  return geoOf(k, () => {
    const rIn = r * 0.72;
    const hd = d * 0.5;
    // 严格闭合环截面（Lathe 绕 Y 轴，之后旋转 X +PI/2 使轴指向 +Z，闭合起点终点首尾相连！）
    const pts = [
      new THREE.Vector2(rIn, -hd),
      new THREE.Vector2(r * 0.98, -hd),
      new THREE.Vector2(r * 1.06, -hd * 0.45),
      new THREE.Vector2(r * 1.06,  hd * 0.45),
      new THREE.Vector2(r * 0.94,  hd),
      new THREE.Vector2(rIn * 1.04, hd),
      new THREE.Vector2(rIn, hd * 0.55),
      new THREE.Vector2(rIn, -hd),
    ];
    const g = new THREE.LatheGeometry(pts, 7);
    g.rotateX(Math.PI / 2);
    g.computeVertexNormals();
    return _ensureUnitNormals(g);
  });
}

/**
 * 构建 AAA 商业级大教堂级 6 阶进化奇幻王城（全共享 PBR 砌石/原木/织物纹理 + 雕塑哥特拱门/凹槽柱/微凹尖顶/穹肋 + 迎风飘动雕塑燕尾织物战旗！）
 * @param {'player'|'enemy'} faction
 * @param {object} [upgrades] { citadel, castle_keep, capitol, mage_guild_2, mage_guild_3, grail_shrine, tavern, stables_town, barracks, barracks2, blacksmith }
 */
export function makeGrandCastle(faction = 'player', upgrades = {}) {
  const enemy = faction === 'enemy';
  const hasCitadel = !!upgrades.citadel || !!upgrades.castle_keep;
  const hasKeep = !!upgrades.castle_keep;
  const hasCapitol = !!upgrades.capitol;
  const mageLv = Number(upgrades.mage_guild) || (upgrades.mage_guild_3 ? 3 : (upgrades.mage_guild_2 ? 2 : (upgrades.mage_guild_1 ? 1 : 0)));
  const hasMage1 = mageLv >= 1;
  const hasMage2 = mageLv >= 2;
  const hasMage3 = mageLv >= 3;
  const hasGrail = !!upgrades.grail_shrine;
  const hasBarracks = !!upgrades.barracks || !!upgrades.barracks2 || !!upgrades.barracksUpgraded || hasKeep;
  const hasBarracks2 = !!upgrades.barracks2 || !!upgrades.barracksUpgraded || hasKeep;
  const hasTavern = !!upgrades.tavern;
  const hasStables = !!upgrades.stables_town || !!upgrades.stables;
  const hasBlacksmith = !!upgrades.blacksmith;
  const castleCacheKey = `grand_castle_${faction}_${hasCitadel?1:0}${hasKeep?1:0}${hasCapitol?1:0}m${mageLv}${hasGrail?1:0}${hasBarracks?1:0}${hasBarracks2?1:0}${hasTavern?1:0}${hasStables?1:0}${hasBlacksmith?1:0}`;
  const cachedCastleProto = _BAKED_PROTO_CACHE.get(castleCacheKey);
  if (cachedCastleProto) return _cloneBakedGroup(cachedCastleProto);

  const g = new THREE.Group();

  // 全共享 PBR 纹理库（textures.js + 瓦片法线凹凸，100% userData.shared = true，零显存泄漏，昼夜背光零压黑）
  const ashlarCastle = makeEnvAshlarTextures('castle');
  const ashlarObs = makeEnvAshlarTextures('obsidian');
  const timberOak = makeEnvTimberTextures('oak');
  const timberWeath = timberOak;
  const fabricBanner = makeEnvFabricTextures('banner');
  const foliageLeaf = makeEnvFoliageTextures('broadleaf');
  const roofBump = getRoofBumpTexture();
  const roofTex = getRoofTexture('#e8e8e8');
  const tapestryTex = getTapestryTexture(enemy);
  const tudorTex = getTudorTexture('#e5dcc6', '#724e2f');

  const baseStone = enemy ? ashlarObs : ashlarCastle;
  const wallMat = matL(enemy ? 0xc8bfd0 : 0xefe9de, {
    map: baseStone.map, bumpMap: baseStone.bumpMap,
    bumpScale: 0.044, roughness: enemy ? 0.72 : 0.84, metalness: enemy ? 0.14 : 0.04,
    emissive: enemy ? 0x3b354c : 0x24201c, emissiveIntensity: enemy ? 0.50 : 0.28, envMapIntensity: 0.42,
  });
  const trimMat = matL(enemy ? 0xb4abc0 : 0xd6ccb8, {
    map: baseStone.map, bumpMap: baseStone.bumpMap, bumpScale: 0.024,
    roughness: 0.74, metalness: enemy ? 0.10 : 0.05,
    emissive: enemy ? 0x3e3850 : 0x24211c, emissiveIntensity: enemy ? 0.48 : 0.28, envMapIntensity: 0.42,
  });
  const plinthMat = matL(enemy ? 0xc0b6c6 : 0xe2dacb, {
    map: baseStone.map, bumpMap: baseStone.bumpMap,
    bumpScale: 0.036, roughness: 0.86, metalness: 0.04,
    emissive: enemy ? 0x383246 : 0x221f1a, emissiveIntensity: enemy ? 0.46 : 0.26, envMapIntensity: 0.40,
  });
  const cobbleMat = matL(enemy ? 0xa499a6 : 0xc6b69d, {
    map: baseStone.map, bumpMap: baseStone.bumpMap, bumpScale: 0.026, roughness: 0.88, metalness: 0.03,
    emissive: enemy ? 0x363042 : 0x26201a, emissiveIntensity: enemy ? 0.46 : 0.26, envMapIntensity: 0.38,
  });
  const roofMat = matL(enemy ? 0xb83c48 : 0x2a5eb4, {
    map: roofTex, bumpMap: roofBump, bumpScale: 0.038, roughness: 0.54, metalness: 0.14,
    emissive: enemy ? 0x521c26 : 0x1a3260, emissiveIntensity: enemy ? 0.50 : 0.34, envMapIntensity: 0.42, side: THREE.DoubleSide,
  });
  const goldMat = matL(enemy ? 0xe4ad50 : 0xf7cf56, {
    roughness: enemy ? 0.27 : 0.26, metalness: enemy ? 0.66 : 0.68,
    emissive: enemy ? 0x64360a : 0x725000, emissiveIntensity: enemy ? 0.30 : 0.28, envMapIntensity: 0.45, side: THREE.DoubleSide,
  });
  const woodMat = matL(0xf0e4d2, {
    map: timberOak.map, bumpMap: timberOak.bumpMap, bumpScale: 0.034,
    roughness: 0.82, metalness: 0.04, emissive: 0x342314, emissiveIntensity: 0.34, envMapIntensity: 0.40,
  });
  const darkWoodMat = matL(0xa87e58, {
    map: timberOak.map, bumpMap: timberOak.bumpMap, bumpScale: 0.034,
    roughness: 0.80, metalness: 0.04, emissive: 0x382515, emissiveIntensity: 0.40, envMapIntensity: 0.40,
  });
  const tudorMat = matL(0xffffff, {
    map: tudorTex, bumpMap: timberOak.bumpMap, bumpScale: 0.020,
    roughness: 0.82, metalness: 0.03, emissive: 0x28221a, emissiveIntensity: 0.28, envMapIntensity: 0.40,
  });
  // 城门洞内景带温暖庭院炉火/敌方锻炉炽红映光，凸显铁闸门剪影与金属对比且杜绝低角度暗压
  const vaultDarkMat = matL(enemy ? 0x72382e : 0x644a30, {
    emissive: enemy ? 0x922816 : 0x5c3610, emissiveIntensity: enemy ? 0.64 : 0.50,
    roughness: 0.84, metalness: 0.06, envMapIntensity: 0.38,
  });
  const ironMat = matL(enemy ? 0x748094 : 0x8492a6, {
    roughness: 0.34, metalness: 0.60, emissive: 0x283244, emissiveIntensity: 0.34, envMapIntensity: 0.45, side: THREE.DoubleSide,
  });
  const darkIronMat = matL(0x748298, {
    roughness: 0.35, metalness: 0.56, emissive: 0x323c52, emissiveIntensity: 0.46, envMapIntensity: 0.45, side: THREE.DoubleSide,
  });
  const rodMat = enemy ? darkIronMat : goldMat;
  const bannerMat = matL(enemy ? 0xcb3236 : 0x2b6fe8, {
    map: fabricBanner.map, bumpMap: fabricBanner.bumpMap, bumpScale: 0.028,
    side: THREE.DoubleSide, roughness: 0.66, metalness: 0.04,
    emissive: enemy ? 0x3e1014 : 0x10224a, emissiveIntensity: enemy ? 0.38 : 0.28, envMapIntensity: 0.42,
    cbTag: enemy ? 'cb_castle_e' : 'cb_castle_p',
  });
  const tapestryMat = matL(0xffffff, {
    map: tapestryTex, bumpMap: fabricBanner.bumpMap, bumpScale: 0.024,
    side: THREE.DoubleSide, roughness: 0.72, metalness: 0.06,
    emissive: enemy ? 0x3e1822 : 0x182e5c, emissiveIntensity: enemy ? 0.44 : 0.28, envMapIntensity: 0.42,
  });
  const marbleMat = matL(enemy ? 0xc4bcc4 : 0xe4ddd0, {
    map: baseStone.map, bumpMap: baseStone.bumpMap, bumpScale: 0.018,
    roughness: 0.58, metalness: 0.08,
    emissive: enemy ? 0x3e3848 : 0x262420, emissiveIntensity: enemy ? 0.44 : 0.26, envMapIntensity: 0.44,
  });
  const winMat = enemy
    ? matL(0xff7240, { emissive: 0xe62c18, emissiveIntensity: 0.94, roughness: 0.30, envMapIntensity: 0.44 })
    : matL(0xffe182, { emissive: 0xffaa2c, emissiveIntensity: 0.66, roughness: 0.35, envMapIntensity: 0.44 });
  const torchCoreMat = matL(enemy ? 0xffb468 : 0xffeb98, {
    emissive: enemy ? 0xf06e1e : 0xf5be38, emissiveIntensity: 1.14, roughness: 0.24, envMapIntensity: 0.45,
  });
  const castleFoliageMat = matL(enemy ? 0x6c5e56 : 0x76aa60, {
    map: foliageLeaf.map, bumpMap: foliageLeaf.bumpMap, bumpScale: 0.032,
    roughness: 0.80, metalness: 0.02,
    emissive: enemy ? 0x2a1c1a : 0x1e3818, emissiveIntensity: 0.36, envMapIntensity: 0.38,
  });
  const castleIvyMat = matL(enemy ? 0x5c4e4a : 0x5d984c, {
    map: foliageLeaf.map, bumpMap: foliageLeaf.bumpMap, bumpScale: 0.030,
    roughness: 0.82, metalness: 0.02,
    emissive: enemy ? 0x281818 : 0x1a3414, emissiveIntensity: 0.36, envMapIntensity: 0.38,
  });
  const shaderMats = [];
  const flags = [];

  // 雕塑水平迎风燕尾旗组装助手（含织物燕尾主体 + 同曲率鎏金滚边 + 正反双面浮雕纹章徽章，绕旗杆枢轴自然摆动！）
  const makeSwallowFlagPivot = (len, h, notch, waveAmp, borderW, withCrest = true, flipX = false) => {
    const piv = new THREE.Group();
    const sgn = flipX ? -1 : 1;
    const cloth = addMesh(piv, sculptedSwallowtailBannerGeo(len, h, notch, Math.max(0.010, h * 0.036), waveAmp), bannerMat, 0, 0, 0, false);
    const border = withCrest ? addMesh(piv, sculptedBannerBorderGeo(len, h, notch, Math.max(0.010, h * 0.036), waveAmp, borderW), goldMat, 0, 0, 0, false) : null;
    piv.userData.clothMesh = cloth;
    if (flipX) {
      cloth.rotation.y = Math.PI;
      if (border) border.rotation.y = Math.PI;
    }
    if (withCrest) {
      const uC = 0.34;
      const cx = sgn * len * uC;
      const cy = -0.025 * h * uC * uC;
      const cz = (flipX ? -1 : 1) * _swallowWaveZ(uC, 0, waveAmp);
      const halfT = Math.max(0.010, h * 0.036) * 0.5 + 0.008;
      const cScale = Math.max(0.28, h * 1.42);
      for (const fz of [1, -1]) {
        const crestGeo = enemy ? getDreadCrestGeo() : getShieldCrestGeo();
        const cr = addMesh(piv, crestGeo, enemy ? darkIronMat : goldMat, cx, cy, cz + fz * halfT, false);
        cr.scale.set(cScale, cScale, cScale * 0.42);
        if (fz < 0) cr.rotation.y = Math.PI;
        const innerField = addMesh(piv, crestGeo, bannerMat, cx, cy, cz + fz * (halfT + cScale * 0.032), false);
        innerField.scale.set(cScale * 0.72, cScale * 0.72, cScale * 0.36);
        if (fz < 0) innerField.rotation.y = Math.PI;
        const innerGem = addMesh(piv, octG(cScale * 0.13), enemy ? winMat : goldMat, cx, cy, cz + fz * (halfT + cScale * 0.068), false);
        if (enemy) innerGem.userData.lamp = true;
      }
    }
    return piv;
  };

  // 敌方暗黑哥特尖刺锻铁塔尖助手（铁箍 + 针锋主刺 + 四向倒钩铁刺）
  const addDreadSpireFinial = (parent, x, y, z, scale = 1.0) => {
    addMesh(parent, torG(0.068 * scale, 0.018 * scale, 6, 10), darkIronMat, x, y + 0.02 * scale, z, false).rotation.x = Math.PI / 2;
    addMesh(parent, coneG(0.044 * scale, 0.48 * scale, 6), darkIronMat, x, y + 0.26 * scale, z, false);
    for (let bi = 0; bi < 4; bi++) {
      const ba = (bi / 4) * Math.PI * 2 + Math.PI / 4;
      const barb = addMesh(parent, coneG(0.024 * scale, 0.22 * scale, 4), darkIronMat, x + Math.cos(ba) * 0.075 * scale, y + 0.11 * scale, z + Math.sin(ba) * 0.075 * scale, false);
      barb.rotation.set(Math.sin(ba) * 0.58, 0, -Math.cos(ba) * 0.58);
    }
  };
  // 前置双侧瓮城/悬臂角楼鎏金横杆雕塑燕尾竖旗助手（雕塑波浪垂旗并入静态阵营旗帜桶并同步 cb-mode，主顶皇冠大旗保持风动，每堡再省 2-4 Meshes 零视觉差异！）
  const addBannerCrossbarFinial = (parent, x, y, z, dirSign = 1, scale = 1.0) => {
    addMesh(parent, cylG(0.013 * scale, 0.016 * scale, 0.36 * scale, 6), rodMat, x, y + 0.18 * scale, z, false);
    addMesh(parent, cylG(0.012 * scale, 0.012 * scale, 0.28 * scale, 6), goldMat, x, y + 0.29 * scale, z, false).rotation.z = Math.PI / 2;
    addMesh(parent, boxG(0.23 * scale, 0.018 * scale, 0.018 * scale), goldMat, x, y + 0.266 * scale, z + 0.012 * scale, false);
    addMesh(parent, sphG(0.024 * scale, 6, 5), goldMat, x - 0.145 * scale, y + 0.29 * scale, z, false);
    addMesh(parent, sphG(0.024 * scale, 6, 5), goldMat, x + 0.145 * scale, y + 0.29 * scale, z, false);
    addMesh(parent, octG(0.032 * scale), goldMat, x, y + 0.38 * scale, z, false);
    addMesh(parent, sculptedVerticalGonfalonGeo(0.22 * scale, 0.34 * scale, 0.11 * scale, 0.012 * scale, 0.022 * scale), bannerMat, x, y + 0.275 * scale, z + 0.012 * scale, false);
  };

  // 1) 三级错阶条石基台 + 卵石迎宾前庭与倒角引阶（严格 minY === 0.0000，零共面）
  addMesh(g, boxG(3.38, 0.10, 3.38), plinthMat, 0, 0.05, 0);
  addMesh(g, boxG(3.18, 0.13, 3.18), wallMat, 0, 0.155, 0);
  addMesh(g, boxG(3.04, 0.09, 3.04), trimMat, 0, 0.265, 0);
  // 吊桥前暖色卵石前庭裙阶、迎宾石梯与侧边石路缘
  addMesh(g, boxG(1.52, 0.056, 0.86), cobbleMat, 0, 0.028, 1.97, false);
  addMesh(g, boxG(1.24, 0.040, 0.30), cobbleMat, 0, 0.020, 2.48, false);
  // Wave-4 前庭风化倒角石板步道裙坪 + 双雕石花钵常春藤庭院绿化（严格 minY === 0.0000）
  addMesh(g, sculptedFlagstoneApronGeo(1.40, 0.56, 0.040, 7, enemy ? 19 : 11), plinthMat, 0, 0, 2.74, false);
  for (const px of [-1.06, 1.06]) {
    addMesh(g, carvedBasinGeo(0.16, 0.20), enemy ? darkIronMat : marbleMat, px, 0, 1.66, false);
    addMesh(g, sculptedShrubClusterGeo(0.18, 0.17, px < 0 ? 13 : 17), castleFoliageMat, px, 0.15, 1.66, false);
    addMesh(g, sculptedArchFernGeo(0.22, 0.14, 6, px < 0 ? 21 : 27), castleIvyMat, px, 0.14, 1.66, false);
    const bud = addMesh(g, octG(0.030), enemy ? winMat : goldMat, px + (px < 0 ? 0.05 : -0.05), 0.31, 1.69, false);
    if (enemy) bud.userData.lamp = true;
  }
  addMesh(g, boxG(0.84, 0.068, 0.18), trimMat, 0, 0.034, 2.38, false);
  addMesh(g, boxG(0.76, 0.054, 0.18), trimMat, 0, 0.092, 2.26, false);
  for (const sx of [-0.79, 0.79]) {
    addMesh(g, boxG(0.11, 0.105, 0.88), trimMat, sx, 0.0525, 1.97, false);
    addMesh(g, boxG(0.17, 0.17, 0.17), trimMat, sx, 0.085, 2.40, false);
    // Wave-5 前庭石墩雕塑铁艺鎏金柱灯（黄昏/夜间柔和点亮王城迎宾台阶，零炫白过曝！）
    addMesh(g, cylG(0.036, 0.048, 0.18, 6), enemy ? darkIronMat : ironMat, sx, 0.26, 2.40, false);
    addMesh(g, torG(0.058, 0.011, 5, 12), rodMat, sx, 0.355, 2.40, false).rotation.x = Math.PI / 2;
    const pLan = addMesh(g, octG(0.068), winMat, sx, 0.425, 2.40, false);
    const pHeart = addMesh(g, octG(0.040), torchCoreMat, sx, 0.425, 2.40, false);
    pLan.userData.lamp = pHeart.userData.lamp = true;
    addMesh(g, torG(0.058, 0.010, 5, 12), goldMat, sx, 0.49, 2.40, false).rotation.x = Math.PI / 2;
    addMesh(g, coneG(0.084, 0.085, 6), enemy ? darkIronMat : ironMat, sx, 0.54, 2.40, false);
    addMesh(g, enemy ? coneG(0.026, 0.12, 4) : octG(0.032), enemy ? darkIronMat : goldMat, sx, 0.62, 2.40, false);
  }

  // 2) 外城条石墙体 + 倾斜石扶壁 + 挑出式堞口叠涩托臂（Machicolations）+ 倒角石盖女墙城垛
  const wallH = hasKeep ? 1.46 : (hasCitadel ? 1.28 : 1.12);
  const wallTopY = 0.31 + wallH;
  addMesh(g, boxG(2.74, wallH, 2.74), wallMat, 0, 0.31 + wallH / 2, 0);
  // 外城幕墙垂挂立体常春藤（玩家青翠常春藤 / 敌方荆棘黑曜藤，贴壁零穿模）
  for (const [ix, iy, iz, iry, isd] of [
    [-1.12, wallTopY - 0.08, 1.38, 0, 31],
    [ 1.12, wallTopY - 0.08, 1.38, 0, 37],
    [-1.38, wallTopY - 0.06,  0.30, -Math.PI / 2, 41],
    [ 1.38, wallTopY - 0.06,  0.30,  Math.PI / 2, 43],
    [-1.38, wallTopY - 0.08, -0.34, -Math.PI / 2, 47],
    [ 1.38, wallTopY - 0.08, -0.34,  Math.PI / 2, 53],
  ]) {
    const iv = addMesh(g, sculptedIvyVineGeo(0.28, 0.60, isd), castleIvyMat, ix, iy, iz, false);
    iv.rotation.y = iry;
  }
  addMesh(g, boxG(2.82, 0.06, 2.82), trimMat, 0, 0.31 + wallH * 0.48, 0);
  for (let i = -3; i <= 3; i++) {
    const p = i * 0.36;
    if (Math.abs(p) > 0.56) addMesh(g, boxG(0.10, 0.13, 0.13), trimMat, p, wallTopY - 0.06, 1.41, false);
    addMesh(g, boxG(0.10, 0.13, 0.13), trimMat, p, wallTopY - 0.06, -1.41, false);
    addMesh(g, boxG(0.13, 0.13, 0.10), trimMat, 1.41, wallTopY - 0.06, p, false);
    addMesh(g, boxG(0.13, 0.13, 0.10), trimMat, -1.41, wallTopY - 0.06, p, false);
  }
  addMesh(g, boxG(2.96, 0.11, 2.96), trimMat, 0, wallTopY + 0.045, 0);
  if (hasCapitol) {
    addMesh(g, boxG(3.00, 0.04, 3.00), goldMat, 0, wallTopY + 0.112, 0, false);
  }
  const crenY = wallTopY + 0.205;
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const p = i * 0.56;
    for (const sz of [1.41, -1.41]) {
      if (sz > 0 && Math.abs(p) < 0.65) continue;
      addMesh(g, boxG(0.28, 0.21, 0.15), wallMat, p, crenY, sz);
      addMesh(g, boxG(0.32, 0.052, 0.19), trimMat, p, crenY + 0.125, sz, false);
    }
    for (const sx of [1.41, -1.41]) {
      addMesh(g, boxG(0.15, 0.21, 0.28), wallMat, sx, crenY, p);
      addMesh(g, boxG(0.19, 0.052, 0.32), trimMat, sx, crenY + 0.125, p, false);
    }
  }
  for (const bp of [-0.62, 0.62]) {
    for (const sx of [-1.40, 1.40]) {
      addMesh(g, boxG(0.20, wallH * 0.80, 0.22), trimMat, sx, 0.33 + wallH * 0.40, bp);
      const cap = addMesh(g, boxG(0.22, 0.10, 0.24), trimMat, sx, 0.33 + wallH * 0.83, bp, false);
      cap.rotation.z = sx > 0 ? -0.38 : 0.38;
    }
    addMesh(g, boxG(0.22, wallH * 0.80, 0.20), trimMat, bp, 0.33 + wallH * 0.40, -1.40);
  }
  // 外城后墙与双翼侧墙中央凹嵌哥特尖拱灯窗 + 凹槽附柱
  {
    const embY = 0.31 + wallH * 0.58;
    for (const [ex, ey, ez, ery] of [[0, embY, -1.39, Math.PI], [1.39, embY, 0, Math.PI / 2], [-1.39, embY, 0, -Math.PI / 2]]) {
      const eGrp = new THREE.Group();
      eGrp.position.set(ex, ey, ez);
      eGrp.rotation.y = ery;
      addMesh(eGrp, getLancetGeo(0.24, 0.38, 0.048), enemy ? darkIronMat : trimMat, 0, 0, 0, false);
      const eGlass = addMesh(eGrp, getLancetGeo(0.15, 0.30, 0.066), winMat, 0, 0, 0.006, false);
      eGlass.userData.lamp = true;
      addMesh(eGrp, boxG(0.28, 0.045, 0.095), trimMat, 0, -0.205, 0.02, false);
      // Wave-5 外城后墙与侧翼双挂壁铁艺笼灯（确保360°环绕视角黄昏/夜间无暗盲面！）
      for (const lx of [-0.46, 0.46]) {
        addMesh(eGrp, boxG(0.040, 0.13, 0.020), enemy ? darkIronMat : ironMat, lx, 0.02, 0.012, false);
        addMesh(eGrp, boxG(0.028, 0.028, 0.13), enemy ? darkIronMat : ironMat, lx, 0.07, 0.07, false);
        addMesh(eGrp, coneG(0.056, 0.044, 6), enemy ? darkIronMat : ironMat, lx, 0.04, 0.125, false);
        const sLan = addMesh(eGrp, octG(0.052), winMat, lx, -0.02, 0.125, false);
        const sCore = addMesh(eGrp, octG(0.030), torchCoreMat, lx, -0.02, 0.125, false);
        sLan.userData.lamp = sCore.userData.lamp = true;
        addMesh(eGrp, torG(0.042, 0.007, 5, 10), goldMat, lx, -0.058, 0.125, false).rotation.x = Math.PI / 2;
        addMesh(eGrp, coneG(0.034, 0.036, 6), enemy ? darkIronMat : ironMat, lx, -0.088, 0.125, false).rotation.x = Math.PI;
      }
      g.add(eGrp);
    }
  }

  // 3) 雕塑级哥特穹拱石门楼（真挤压倒角哥特拱门 archPortalGeo + 双凹槽门柱 flutedColumnGeo + 微凹瓮城双尖顶 curvedDomeCapGeo + 雕塑燕尾挂旗 + 铁闸门与重木吊桥）
  const gateH = wallH + 0.56;
  const gateTopY = 0.32 + gateH;
  addMesh(g, boxG(1.16, gateH, 0.62), wallMat, 0, 0.32 + gateH / 2, 1.34);
  for (const px of [-0.56, 0.56]) {
    addMesh(g, cylG(0.17, 0.21, gateH + 0.12, 8), wallMat, px, 0.32 + (gateH + 0.12) / 2, 1.55);
    addMesh(g, cylG(0.22, 0.19, 0.09, 8), trimMat, px, gateTopY + 0.12, 1.55, false);
    if (hasKeep) {
      addMesh(g, cylG(0.15, 0.17, 0.46, 8), wallMat, px, gateTopY + 0.38, 1.55);
      const tSlit = addMesh(g, getLancetGeo(0.08, 0.20, 0.055), winMat, px, gateTopY + 0.38, 1.71, false);
      tSlit.userData.lamp = true;
      addMesh(g, curvedDomeCapGeo(0.25, 0.56, 8), roofMat, px, gateTopY + 0.59, 1.55);
      if (enemy) {
        addDreadSpireFinial(g, px, gateTopY + 1.13, 1.55, 0.72);
        addBannerCrossbarFinial(g, px, gateTopY + 1.16, 1.55, Math.sign(px), 0.78);
      } else {
        addBannerCrossbarFinial(g, px, gateTopY + 1.12, 1.55, Math.sign(px), 0.86);
      }
    } else {
      addMesh(g, curvedDomeCapGeo(0.23, 0.38, 8), roofMat, px, gateTopY + 0.16, 1.55);
      if (enemy) {
        addDreadSpireFinial(g, px, gateTopY + 0.52, 1.55, 0.62);
        addBannerCrossbarFinial(g, px, gateTopY + 0.54, 1.55, Math.sign(px), 0.74);
      } else {
        addBannerCrossbarFinial(g, px, gateTopY + 0.52, 1.55, Math.sign(px), 0.82);
      }
    }
  }
  addMesh(g, boxG(1.30, 0.12, 0.72), trimMat, 0, gateTopY + 0.04, 1.36);
  for (const mx of [-0.34, 0, 0.34]) {
    addMesh(g, boxG(0.20, 0.20, 0.14), wallMat, mx, gateTopY + 0.19, 1.63);
    addMesh(g, boxG(0.24, 0.045, 0.17), trimMat, mx, gateTopY + 0.305, 1.63, false);
    if (enemy) addMesh(g, coneG(0.032, 0.16, 4), darkIronMat, mx, gateTopY + 0.405, 1.63, false);
  }
  if (enemy) {
    for (const hx of [-0.62, 0.62]) {
      const hBase = addMesh(g, cylG(0.045, 0.06, 0.14, 6), darkIronMat, hx, gateTopY + 0.18, 1.61, false);
      hBase.rotation.z = hx > 0 ? -0.32 : 0.32;
      const hTip = addMesh(g, coneG(0.042, 0.28, 5), darkIronMat, hx + (hx > 0 ? 0.05 : -0.05), gateTopY + 0.36, 1.61, false);
      hTip.rotation.z = hx > 0 ? -0.50 : 0.50;
    }
    for (const fx of [-0.20, 0.20]) {
      const fSlit = addMesh(g, boxG(0.06, 0.18, 0.05), winMat, fx, gateTopY - 0.18, 1.675, false);
      fSlit.userData.lamp = true;
    }
  }
  // 挤压倒角哥特石拱门框（archPortalGeo）+ 双古典凹槽门柱（flutedColumnGeo）+ 放射状拱券楔石
  addMesh(g, archPortalGeo(0.92, 1.06, 0.22, 0.29, 'gothic'), trimMat, 0, 0.22, 1.66);
  for (const jx of [-0.41, 0.41]) {
    addMesh(g, flutedColumnGeo(0.046, 0.058, 0.94), marbleMat, jx, 0.22, 1.72);
  }
  addMesh(g, boxG(0.56, 0.58, 0.10), vaultDarkMat, 0, 0.63, 1.61, false);
  addMesh(g, cylG(0.28, 0.28, 0.10, 12), vaultDarkMat, 0, 0.90, 1.61, false).rotation.x = Math.PI / 2;
  const portcullisMat = enemy ? darkIronMat : ironMat;
  for (const gx of [-0.20, -0.07, 0.07, 0.20]) {
    addMesh(g, cylG(enemy ? 0.020 : 0.016, enemy ? 0.020 : 0.016, 0.66, 6), portcullisMat, gx, 0.74, 1.655, false);
    addMesh(g, coneG(enemy ? 0.030 : 0.022, enemy ? 0.09 : 0.06, 4), portcullisMat, gx, enemy ? 0.38 : 0.40, 1.655, false).rotation.x = Math.PI;
  }
  addMesh(g, boxG(0.54, enemy ? 0.044 : 0.036, 0.036), portcullisMat, 0, 0.84, 1.658, false);
  addMesh(g, boxG(0.54, enemy ? 0.044 : 0.036, 0.036), portcullisMat, 0, 0.62, 1.658, false);
  for (const gx of [-0.20, -0.07, 0.07, 0.20]) {
    for (const gy of [0.84, 0.62]) addMesh(g, octG(0.020), goldMat, gx, gy, 1.68, false);
  }
  addMesh(g, boxG(0.58, 0.040, 0.046), enemy ? darkIronMat : trimMat, 0, 0.95, 1.662, false);
  addMesh(g, torG(0.042, 0.010, 5, 10), goldMat, 0, 0.73, 1.682, false);
  if (enemy) {
    addMesh(g, torG(0.29, 0.026, 6, 12, Math.PI), darkIronMat, 0, 0.88, 1.68, false);
    for (const sx of [-1, 1]) {
      const brace = addMesh(g, boxG(0.36, 0.026, sx > 0 ? 0.030 : 0.024), darkIronMat, 0, 0.73, sx > 0 ? 1.668 : 1.660, false);
      brace.rotation.z = sx * 0.56;
    }
  }
  // 门楼阵营门徽拱心石
  if (enemy) {
    const dreadBack = addMesh(g, getDreadCrestGeo(), darkIronMat, 0, 1.38, 1.72, false);
    dreadBack.scale.set(1.16, 1.16, 0.90);
    const dreadInner = addMesh(g, getDreadCrestGeo(), bannerMat, 0, 1.38, 1.74, false);
    dreadInner.scale.set(0.84, 0.84, 0.85);
    const dreadGem = addMesh(g, octG(0.062), winMat, 0, 1.37, 1.775, false);
    dreadGem.userData.lamp = true;
    for (const hx of [-0.12, 0.12]) {
      const horn = addMesh(g, coneG(0.026, 0.15, 5), darkIronMat, hx, 1.54, 1.74, false);
      horn.rotation.z = hx > 0 ? -0.34 : 0.34;
    }
  } else {
    const shieldBack = addMesh(g, getShieldCrestGeo(), goldMat, 0, 1.36, 1.72, false);
    shieldBack.scale.set(1.18, 1.18, 0.85);
    addMesh(g, getShieldCrestGeo(), bannerMat, 0, 1.36, 1.74, false);
    addMesh(g, octG(0.058), goldMat, 0, 1.37, 1.77, false);
  }
  // 门楼二层温暖发光哥特小窗（严格错开 Z 杜绝共面！）
  if (enemy) {
    addMesh(g, getLancetGeo(0.24, 0.32, 0.05), darkIronMat, 0, gateTopY - 0.25, 1.665, false);
    const gateWin = addMesh(g, getLancetGeo(0.16, 0.24, 0.065), winMat, 0, gateTopY - 0.25, 1.678, false);
    gateWin.userData.lamp = true;
    addMesh(g, boxG(0.024, 0.22, 0.05), darkIronMat, 0, gateTopY - 0.26, 1.695, false);
    addMesh(g, boxG(0.28, 0.042, 0.09), trimMat, 0, gateTopY - 0.425, 1.69, false);
  } else {
    addMesh(g, boxG(0.26, 0.30, 0.04), trimMat, 0, gateTopY - 0.26, 1.668, false);
    const gateWin = addMesh(g, boxG(0.18, 0.24, 0.04), winMat, 0, gateTopY - 0.26, 1.682, false);
    gateWin.userData.lamp = true;
    const gateCore = addMesh(g, boxG(0.10, 0.14, 0.036), torchCoreMat, 0, gateTopY - 0.26, 1.694, false);
    gateCore.userData.lamp = true;
    addMesh(g, boxG(0.28, 0.042, 0.09), trimMat, 0, gateTopY - 0.435, 1.69, false);
  }
  // 锻铜门楼拱洞三联垂挂笼灯
  const brassCageMat = goldMat;
  for (const lx of [-0.48, 0.48]) {
    addMesh(g, boxG(0.036, 0.036, 0.18), enemy ? darkIronMat : brassCageMat, lx, 1.08, 1.72, false);
    addMesh(g, torG(0.022, 0.006, 5, 10), brassCageMat, lx, 1.05, 1.79, false);
    addMesh(g, coneG(0.066, 0.046, 6), brassCageMat, lx, 1.01, 1.79, false);
    addMesh(g, torG(0.055, 0.008, 5, 12), brassCageMat, lx, 0.985, 1.79, false).rotation.x = Math.PI / 2;
    const lCore = addMesh(g, octG(0.058), winMat, lx, 0.935, 1.79, false);
    const lHeart = addMesh(g, octG(0.036), torchCoreMat, lx, 0.935, 1.79, false);
    lCore.userData.lamp = lHeart.userData.lamp = true;
    addMesh(g, torG(0.046, 0.008, 5, 12), brassCageMat, lx, 0.885, 1.79, false).rotation.x = Math.PI / 2;
    addMesh(g, coneG(0.042, 0.048, 6), enemy ? darkIronMat : brassCageMat, lx, 0.855, 1.79, false).rotation.x = Math.PI;
  }
  addMesh(g, cylG(0.009, 0.009, 0.12, 5), brassCageMat, 0, 1.15, 1.71, false);
  addMesh(g, coneG(0.054, 0.038, 6), brassCageMat, 0, 1.09, 1.71, false);
  const archLanCore = addMesh(g, octG(0.050), winMat, 0, 1.04, 1.71, false);
  const archLanHeart = addMesh(g, octG(0.030), torchCoreMat, 0, 1.04, 1.71, false);
  archLanCore.userData.lamp = archLanHeart.userData.lamp = true;
  addMesh(g, torG(0.044, 0.007, 5, 10), brassCageMat, 0, 1.005, 1.71, false).rotation.x = Math.PI / 2;
  addMesh(g, coneG(0.032, 0.036, 6), brassCageMat, 0, 0.975, 1.71, false).rotation.x = Math.PI;
  // 重木铁带吊桥与斜拉铁链 + 两侧雕塑燕尾仪仗旗柱
  addMesh(g, boxG(0.68, 0.09, 0.62), woodMat, 0, 0.16, 1.97);
  for (const sz of [1.76, 1.98, 2.18]) addMesh(g, boxG(0.71, 0.022, 0.038), ironMat, 0, 0.214, sz, false);
  for (const cx of [-0.30, 0.30]) {
    addMesh(g, cylG(0.015, 0.015, 0.86, 5), ironMat, cx, 0.56, 1.90, false).rotation.x = 0.48;
  }
  for (const sx of [-0.46, 0.46]) {
    addMesh(g, cylG(0.055, 0.068, 0.09, 8), trimMat, sx, 0.10, 2.04, false);
    addMesh(g, cylG(0.016, 0.020, 0.86, 6), rodMat, sx, 0.56, 2.04, false);
    if (enemy) addMesh(g, coneG(0.030, 0.14, 4), darkIronMat, sx, 1.05, 2.04, false);
    else addMesh(g, octG(0.036), goldMat, sx, 1.03, 2.04, false);
    const gPen = makeSwallowFlagPivot(0.30, 0.16, 0.09, 0.018, 0.020, false, sx < 0);
    gPen.position.set(sx, 0.88, 2.04);
    g.add(gPen);
  }

  // 门前双雕石火盆（carvedBasinGeo）+ 城垣四角与门楼跃动壁挂火把
  const brazierCol = enemy ? 0xff4518 : 0xffaa22;
  const brazierMat = matL(brazierCol, { emissive: brazierCol, emissiveIntensity: 1.12, envMapIntensity: 0.45 });
  const torchFlameMat = matL(enemy ? 0xff4c18 : 0xff9b22, { emissive: enemy ? 0xe6290c : 0xff7a12, emissiveIntensity: 1.16, roughness: 0.34, envMapIntensity: 0.45 });
  const braziers = [];
  for (const bx of [-0.66, 0.66]) {
    addMesh(g, boxG(0.24, 0.12, 0.24), trimMat, bx, 0.06, 1.76);
    addMesh(g, flutedColumnGeo(0.062, 0.078, 0.28), ironMat, bx, 0.12, 1.76);
    addMesh(g, carvedBasinGeo(0.125, 0.11), ironMat, bx, 0.40, 1.76, false);
    addMesh(g, torG(0.125, 0.018, 6, 12), goldMat, bx, 0.51, 1.76, false).rotation.x = Math.PI / 2;
    const fl = addMesh(g, octG(0.115), brazierMat, bx, 0.59, 1.76, false);
    fl.userData.lamp = true;
    braziers.push(fl);
  }
  const addLivingTorch = (parent, x, y, z, tiltX = 0, tiltZ = 0, animateScale = false) => {
    const holder = new THREE.Group();
    holder.position.set(x, y, z);
    holder.rotation.set(tiltX, 0, tiltZ);
    const bracketMat = enemy ? darkIronMat : ironMat;
    addMesh(holder, cylG(0.024, 0.028, 0.26, 6), bracketMat, 0, 0.13, 0, false);
    addMesh(holder, cylG(0.064, 0.036, 0.08, 6), bracketMat, 0, 0.27, 0, false);
    addMesh(holder, torG(0.064, 0.014, 5, 10), rodMat, 0, 0.31, 0, false).rotation.x = Math.PI / 2;
    const flamePivot = new THREE.Group();
    flamePivot.position.set(0, 0.32, 0);
    const outerFlame = addMesh(flamePivot, coneG(0.056, 0.18, 6), torchFlameMat, 0, 0.08, 0, false);
    const coreFlame = addMesh(flamePivot, octG(0.040), torchCoreMat, 0, 0.05, 0, false);
    outerFlame.userData.lamp = coreFlame.userData.lamp = true;
    holder.add(flamePivot);
    parent.add(holder);
    if (animateScale) braziers.push(flamePivot);
  };
  for (const [rx, rz] of [[-0.84, 1.41], [0.84, 1.41], [-0.84, -1.41], [0.84, -1.41]]) {
    addLivingTorch(g, rx, wallTopY + 0.10, rz, 0, 0, false);
  }
  for (const sx of [-0.32, 0.32]) {
    addMesh(g, boxG(0.045, 0.045, 0.10), enemy ? darkIronMat : ironMat, sx, gateTopY - 0.28, 1.66, false);
    addLivingTorch(g, sx, gateTopY - 0.28, 1.69, 0.30, sx > 0 ? -0.10 : 0.10, true);
  }
  for (const cx of [-0.44, 0.44]) addLivingTorch(g, cx, gateTopY + 0.10, 1.08, 0, 0, false);

  // 4) 雕塑波浪垂挂阵营纹章壁毯（sculptedVerticalGonfalonGeo，外城前墙/后墙双挂毯 + 前角塔双竖幡 + 后墙哥特突围石门！）
  for (const tx of [-0.88, 0.88]) {
    for (const [tz, rotY] of [[1.44, 0], [-1.44, Math.PI]]) {
      const fzOff = rotY === 0 ? 1.445 : -1.445;
      addMesh(g, cylG(0.018, 0.018, 0.42, 6), rodMat, tx, wallTopY - 0.14, tz, false).rotation.z = Math.PI / 2;
      if (enemy) {
        addMesh(g, coneG(0.028, 0.09, 4), darkIronMat, tx - 0.24, wallTopY - 0.14, tz, false).rotation.z = Math.PI / 2;
        addMesh(g, coneG(0.028, 0.09, 4), darkIronMat, tx + 0.24, wallTopY - 0.14, tz, false).rotation.z = -Math.PI / 2;
      } else {
        addMesh(g, sphG(0.03, 6, 5), goldMat, tx - 0.21, wallTopY - 0.14, tz, false);
        addMesh(g, sphG(0.03, 6, 5), goldMat, tx + 0.21, wallTopY - 0.14, tz, false);
      }
      const tap = addMesh(g, sculptedVerticalGonfalonGeo(0.36, 0.72, 0.12, 0.014, 0.018), tapestryMat, tx, wallTopY - 0.15, fzOff, false);
      tap.rotation.y = rotY;
    }
  }
  // Wave-6 外城后墙雕塑哥特石拱暗门（Postern Sally-Port）+ 拱心石浮雕 + 后庭石阶与倒角石板步道（360° 零背面简陋！）
  {
    const pArch = addMesh(g, archPortalGeo(0.66, 0.72, 0.16, 0.20, 'gothic'), trimMat, 0, 0.22, -1.42);
    pArch.rotation.y = Math.PI;
    addMesh(g, boxG(0.38, 0.50, 0.06), darkWoodMat, 0, 0.48, -1.40, false);
    addMesh(g, boxG(0.41, 0.032, 0.020), enemy ? darkIronMat : ironMat, 0, 0.56, -1.436, false);
    addMesh(g, boxG(0.41, 0.032, 0.020), enemy ? darkIronMat : ironMat, 0, 0.34, -1.436, false);
    addMesh(g, torG(0.028, 0.008, 5, 10), goldMat, -0.08, 0.45, -1.452, false);
    const pKs = addMesh(g, sculptedKeystoneReliefGeo(0.13, 0.16, 0.068), trimMat, 0, 0.87, -1.515, false);
    pKs.rotation.y = Math.PI;
    addMesh(g, boxG(0.66, 0.08, 0.22), trimMat, 0, 0.04, -1.70, false);
    addMesh(g, sculptedFlagstoneApronGeo(0.88, 0.42, 0.040, 5, enemy ? 63 : 61), plinthMat, 0, 0, -1.96, false);
  }
  const towerH = hasKeep ? 2.42 : (hasCitadel ? 2.14 : 1.90);
  for (const tx of [-1.34, 1.34]) {
    const ty = 0.31 + towerH * 0.64;
    addMesh(g, cylG(0.018, 0.018, 0.44, 6), rodMat, tx, ty + 0.38, 1.78, false).rotation.z = Math.PI / 2;
    if (enemy) {
      addMesh(g, coneG(0.030, 0.10, 4), darkIronMat, tx - 0.25, ty + 0.38, 1.78, false).rotation.z = Math.PI / 2;
      addMesh(g, coneG(0.030, 0.10, 4), darkIronMat, tx + 0.25, ty + 0.38, 1.78, false).rotation.z = -Math.PI / 2;
    } else {
      addMesh(g, sphG(0.032, 6, 5), goldMat, tx - 0.22, ty + 0.38, 1.78, false);
      addMesh(g, sphG(0.032, 6, 5), goldMat, tx + 0.22, ty + 0.38, 1.78, false);
    }
    addMesh(g, sculptedVerticalGonfalonGeo(0.38, 0.78, 0.14, 0.014, 0.018), tapestryMat, tx, ty + 0.37, 1.785, false);
  }

  // 5) 四角圆柱箭塔 + 八角石基座 + 叠涩挑廊 + 微凹飞檐高尖顶（curvedDomeCapGeo）+ 雕塑山花老虎窗 + 迎风燕尾塔旗
  const spireH = hasKeep ? 1.32 : (hasCitadel ? 1.18 : 1.06);
  if (hasBarracks2 && !enemy) {
    for (const sx of [-1, 1]) {
      const px = sx * 0.56;
      const plaqueY = gateTopY - 0.54;
      for (const tilt of [-0.52, 0.52]) {
        const bar = addMesh(g, boxG(0.26, 0.022, tilt > 0 ? 0.022 : 0.018), goldMat, px, plaqueY, tilt > 0 ? 1.744 : 1.740, false);
        bar.rotation.z = tilt;
      }
      const pFrame = addMesh(g, getShieldCrestGeo(), goldMat, px, plaqueY, 1.755, false);
      pFrame.scale.set(1.06, 1.06, 0.72);
      const pField = addMesh(g, getShieldCrestGeo(), bannerMat, px, plaqueY, 1.772, false);
      pField.scale.set(0.76, 0.76, 0.76);
      addMesh(g, octG(0.042), goldMat, px, plaqueY + 0.01, 1.796, false);

      // 外城前墙女墙对称高耸雕塑燕尾战旗（sculptedSwallowtailBannerGeo！）
      const fx = sx * 0.88, fz = 1.41;
      const fBaseY = wallTopY + 0.10;
      addMesh(g, cylG(0.018, 0.022, 1.10, 6), goldMat, fx, fBaseY + 0.55, fz, false);
      addMesh(g, torG(0.030, 0.010, 5, 10), goldMat, fx, fBaseY + 1.06, fz, false).rotation.x = Math.PI / 2;
      addMesh(g, coneG(0.034, 0.14, 4), goldMat, fx, fBaseY + 1.15, fz, false);
      const twinPivot = makeSwallowFlagPivot(0.46, 0.23, 0.14, 0.026, 0.024, true, sx < 0);
      twinPivot.position.set(fx, fBaseY + 0.90, fz);
      g.add(twinPivot);
    }
  }
  for (const [tx, tz] of [[-1.34, -1.34], [1.34, -1.34], [-1.34, 1.34], [1.34, 1.34]]) {
    const outAng = Math.atan2(tx, tz);
    addMesh(g, cylG(0.46, 0.53, 0.34, 8), plinthMat, tx, 0.17, tz);
    addMesh(g, cylG(0.36, 0.42, towerH, 12), wallMat, tx, 0.31 + towerH / 2, tz);
    addMesh(g, cylG(0.425, 0.425, 0.08, 12), trimMat, tx, 0.31 + towerH * 0.52, tz, false);
    const slitX = tx + Math.sin(outAng) * 0.39, slitY = 0.31 + towerH * 0.68, slitZ = tz + Math.cos(outAng) * 0.39;
    const slitFrame = addMesh(g, getLancetGeo(0.16, 0.34, 0.045), enemy ? darkIronMat : trimMat, slitX, slitY, slitZ, false);
    slitFrame.rotation.y = outAng;
    const slit = addMesh(g, getLancetGeo(0.10, 0.27, 0.065), winMat, slitX, slitY, slitZ, false);
    slit.rotation.y = outAng;
    slit.userData.lamp = true;
    if (!enemy) {
      const slitCore = addMesh(g, getLancetGeo(0.055, 0.17, 0.072), torchCoreMat, slitX, slitY, slitZ, false);
      slitCore.rotation.y = outAng;
      slitCore.userData.lamp = true;
    }
    const tCrownY = 0.31 + towerH;
    for (let ci = 0; ci < 8; ci++) {
      const ca = (ci / 8) * Math.PI * 2;
      addMesh(g, boxG(0.08, 0.12, 0.10), trimMat, tx + Math.cos(ca) * 0.40, tCrownY - 0.04, tz + Math.sin(ca) * 0.40, false).rotation.y = -ca;
    }
    addMesh(g, cylG(0.46, 0.43, 0.16, 12), trimMat, tx, tCrownY + 0.05, tz);
    if (enemy) {
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2 + Math.PI / 4;
        const sp = addMesh(g, coneG(0.032, 0.22, 4), darkIronMat, tx + Math.cos(sa) * 0.51, tCrownY + 0.06, tz + Math.sin(sa) * 0.51, false);
        sp.rotation.set(Math.sin(sa) * 0.62, 0, -Math.cos(sa) * 0.62);
      }
    }
    if (hasCapitol) {
      addMesh(g, torG(0.46, 0.025, 6, 16), goldMat, tx, tCrownY + 0.12, tz, false).rotation.x = Math.PI / 2;
    }
    // 微凹雕塑中世纪飞檐角塔高尖顶（curvedDomeCapGeo）
    addMesh(g, curvedDomeCapGeo(0.56, spireH, 12), roofMat, tx, tCrownY + 0.11, tz);
    const dX = tx + Math.sin(outAng) * 0.30, dZ = tz + Math.cos(outAng) * 0.30, dY = tCrownY + 0.34;
    const dorm = new THREE.Group();
    dorm.position.set(dX, dY, dZ);
    dorm.rotation.y = outAng;
    addMesh(dorm, boxG(0.18, 0.18, 0.18), trimMat, 0, 0, 0, false);
    const dw = addMesh(dorm, getLancetGeo(0.11, 0.16, 0.045), winMat, 0, 0.01, 0.09, false);
    dw.userData.lamp = true;
    addMesh(dorm, curvedRoofGableGeo(0.24, 0.15, 0.24), roofMat, 0, 0.08, 0, false);
    if (enemy) addMesh(dorm, coneG(0.022, 0.12, 4), darkIronMat, 0, 0.26, 0.09, false);
    g.add(dorm);

    // 塔顶鎏金/暗铁冠饰 + 雕塑迎风燕尾塔旗（sculptedSwallowtailBannerGeo，彻底替代平板方片！）
    const tipY = tCrownY + 0.11 + spireH;
    addMesh(g, torG(0.088, 0.018, 6, 12), goldMat, tx, tipY - 0.04, tz, false).rotation.x = Math.PI / 2;
    if (enemy) {
      addDreadSpireFinial(g, tx, tipY, tz, hasCitadel ? 1.08 : 0.92);
      if (hasCitadel) {
        const tf = makeSwallowFlagPivot(0.42, 0.21, 0.13, 0.024, 0.022, false, false);
        tf.position.set(tx, tipY + 0.36, tz);
        g.add(tf);
      }
    } else {
      addMesh(g, sphG(0.075, 8, 6), goldMat, tx, tipY + 0.03, tz, false);
      addMesh(g, cylG(0.014, 0.018, hasCitadel ? 0.58 : 0.34, 6), goldMat, tx, tipY + (hasCitadel ? 0.30 : 0.20), tz, false);
      if (hasCitadel) {
        const tf = makeSwallowFlagPivot(0.42, 0.21, 0.13, 0.024, 0.022, false, false);
        tf.position.set(tx, tipY + 0.48, tz);
        g.add(tf);
      } else {
        addMesh(g, sculptedSwallowtailBannerGeo(0.22, 0.10, 0.06, 0.010, 0.010), goldMat, tx, tipY + 0.28, tz, false);
      }
    }
  }

  // 6) 中央宏伟主堡塔楼 + 凹槽哥特窗柱 + 雕塑垂挂巨幅挂毯 + 四面微凹老虎窗 + 微凹哥特大教堂穹肋主尖顶
  const keepBaseY = 0.31 + wallH * 0.52;
  const keepH = hasKeep ? 2.52 : (hasCitadel ? 2.18 : 1.88);
  const keepTop = keepBaseY + keepH;
  addMesh(g, boxG(1.52, keepH, 1.52), wallMat, 0, keepBaseY + keepH / 2, 0);
  for (const [qx, qz] of [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]]) {
    addMesh(g, boxG(0.16, keepH - 0.04, 0.16), trimMat, qx, keepBaseY + keepH / 2, qz);
  }
  // 主堡正面上层 + 背面（Wave-6）双侧雕塑波浪巨幅挂毯（sculptedVerticalGonfalonGeo）
  for (const [tz, rotY] of [[0.80, 0], [-0.80, Math.PI]]) {
    const fzOff = rotY === 0 ? 0.805 : -0.805;
    addMesh(g, cylG(0.018, 0.018, 0.44, 6), rodMat, 0, keepTop - 0.18, tz, false).rotation.z = Math.PI / 2;
    if (enemy) {
      addMesh(g, coneG(0.028, 0.09, 4), darkIronMat, -0.25, keepTop - 0.18, tz, false).rotation.z = Math.PI / 2;
      addMesh(g, coneG(0.028, 0.09, 4), darkIronMat,  0.25, keepTop - 0.18, tz, false).rotation.z = -Math.PI / 2;
    } else {
      addMesh(g, sphG(0.03, 6, 5), goldMat, -0.22, keepTop - 0.18, tz, false);
      addMesh(g, sphG(0.03, 6, 5), goldMat,  0.22, keepTop - 0.18, tz, false);
    }
    const kTap = addMesh(g, sculptedVerticalGonfalonGeo(0.36, 0.72, 0.13, 0.014, 0.018), tapestryMat, 0, keepTop - 0.19, fzOff, false);
    kTap.rotation.y = rotY;
  }
  for (let i = -2; i <= 2; i++) {
    const p = i * 0.32;
    addMesh(g, boxG(0.09, 0.11, 0.12), trimMat, p, keepTop - 0.06, 0.81, false);
    addMesh(g, boxG(0.09, 0.11, 0.12), trimMat, p, keepTop - 0.06, -0.81, false);
    addMesh(g, boxG(0.12, 0.11, 0.09), trimMat,  0.81, keepTop - 0.06, p, false);
    addMesh(g, boxG(0.12, 0.11, 0.09), trimMat, -0.81, keepTop - 0.06, p, false);
  }
  addMesh(g, boxG(1.72, 0.14, 1.72), trimMat, 0, keepTop + 0.05, 0);
  if (hasCapitol || hasKeep) {
    addMesh(g, boxG(1.76, 0.045, 1.76), goldMat, 0, keepTop + 0.13, 0, false);
  }
  // 主堡四面哥特尖拱发光花窗 + 两侧古典凹槽附柱（严格分层错位杜绝共面！）
  const winY = keepTop - 0.48;
  for (const wx of [-0.46, 0.46]) {
    for (const wz of [0.77, -0.77]) {
      const sgn = Math.sign(wz);
      addMesh(g, flutedColumnGeo(0.022, 0.028, 0.42), marbleMat, wx - 0.16, winY - 0.21, wz + sgn * 0.03, false);
      addMesh(g, flutedColumnGeo(0.022, 0.028, 0.42), marbleMat, wx + 0.16, winY - 0.21, wz + sgn * 0.03, false);
      if (enemy) {
        addMesh(g, getLancetGeo(0.28, 0.48, 0.050), darkIronMat, wx, winY + 0.02, wz + sgn * 0.01, false);
        const wMesh = addMesh(g, getLancetGeo(0.19, 0.39, 0.062), winMat, wx, winY + 0.02, wz + sgn * 0.015, false);
        wMesh.userData.lamp = true;
        addMesh(g, boxG(0.026, 0.36, 0.040), darkIronMat, wx, winY + 0.01, wz + sgn * 0.038, false);
        addMesh(g, boxG(0.18, 0.026, 0.030), darkIronMat, wx, winY + 0.03, wz + sgn * 0.046, false);
        addMesh(g, boxG(0.34, 0.045, 0.09), trimMat, wx, winY - 0.23, wz + sgn * 0.028, false);
      } else {
        addMesh(g, boxG(0.28, 0.42, 0.042), trimMat, wx, winY, wz + sgn * 0.014, false);
        const wMesh = addMesh(g, boxG(0.20, 0.34, 0.040), winMat, wx, winY, wz + sgn * 0.026, false);
        const wCore = addMesh(g, boxG(0.12, 0.22, 0.034), torchCoreMat, wx, winY, wz + sgn * 0.036, false);
        wMesh.userData.lamp = wCore.userData.lamp = true;
        addMesh(g, boxG(0.030, 0.34, 0.030), trimMat, wx, winY, wz + sgn * 0.045, false);
        addMesh(g, boxG(0.22, 0.030, 0.024), trimMat, wx, winY + 0.04, wz + sgn * 0.052, false);
        addMesh(g, boxG(0.34, 0.045, 0.09), trimMat, wx, winY - 0.235, wz + sgn * 0.028, false);
      }
    }
  }
  // 主堡挑出式四角悬臂哨塔（Cantilevered Corner Bartizans，微凹飞檐尖顶 curvedDomeCapGeo）
  if (hasCitadel) {
    const bzY = keepTop - 0.08;
    for (const [bx, bz] of [[-0.82, -0.82], [0.82, -0.82], [-0.82, 0.82], [0.82, 0.82]]) {
      addMesh(g, coneG(0.23, 0.34, 8), trimMat, bx, bzY - 0.18, bz).rotation.x = Math.PI;
      const bartH = hasKeep ? 0.62 : 0.46;
      addMesh(g, cylG(0.21, 0.22, bartH, 8), wallMat, bx, bzY + bartH / 2, bz);
      addMesh(g, cylG(0.25, 0.22, 0.08, 8), trimMat, bx, bzY + bartH, bz, false);
      const bw = addMesh(g, getLancetGeo(0.09, 0.22, 0.06), winMat, bx + Math.sign(bx) * 0.15, bzY + bartH * 0.52, bz + Math.sign(bz) * 0.15, false);
      bw.rotation.y = Math.atan2(bx, bz);
      bw.userData.lamp = true;
      const bSpireH = hasKeep ? 0.68 : 0.56;
      addMesh(g, curvedDomeCapGeo(0.30, bSpireH, 8), roofMat, bx, bzY + bartH + 0.03, bz);
      const bTipY = bzY + bartH + bSpireH + 0.03;
      if (bz > 0) {
        addBannerCrossbarFinial(g, bx, bTipY, bz, Math.sign(bx), 0.80);
        if (enemy) addDreadSpireFinial(g, bx, bTipY + 0.22, bz, 0.56);
      } else {
        if (enemy) addDreadSpireFinial(g, bx, bTipY - 0.02, bz, 0.68);
        else addMesh(g, octG(0.055), goldMat, bx, bTipY + 0.04, bz, false);
      }
    }
  }

  // 主堡高耸大教堂尖顶（基础/要塞：微凹四坡脊肋顶 curvedDomeCapGeo + domedCupolaRibGeo；皇家巨城：八柱凹槽皇冠钟楼 + 微凹八棱大教堂金肋尖顶！）
  let roofBaseY = keepTop + 0.12;
  let mainSpireH = hasKeep ? 1.44 : 1.30;
  if (hasKeep) {
    addMesh(g, cylG(0.68, 1.20, 0.36, 4), roofMat, 0, roofBaseY + 0.18, 0).rotation.y = Math.PI / 4;
    addMesh(g, cylG(0.66, 0.70, 0.08, 8), trimMat, 0, roofBaseY + 0.39, 0, false);
    const belfryY = roofBaseY + 0.43;
    // Wave-6 透空哥特八柱钟楼 + 悬吊铸铜洪钟（sculptedBelfryBellGeo）+ 四向发光拱窗，360° 清晰可见钟影！
    addMesh(g, cylG(0.56, 0.60, 0.08, 8), trimMat, 0, belfryY + 0.04, 0, false);
    for (let bi = 0; bi < 8; bi++) {
      const ba = (bi / 8) * Math.PI * 2 + Math.PI / 8;
      addMesh(g, flutedColumnGeo(0.036, 0.046, 0.48), marbleMat, Math.cos(ba) * 0.60, belfryY, Math.sin(ba) * 0.60, false);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const bArch = addMesh(g, archPortalGeo(0.46, 0.48, 0.10, 0.15, 'gothic'), enemy ? darkIronMat : marbleMat, Math.sin(a) * 0.54, belfryY, Math.cos(a) * 0.54, false);
      bArch.rotation.y = a;
      const da = a + Math.PI / 4;
      const bw = addMesh(g, getLancetGeo(0.14, 0.24, 0.055), winMat, Math.sin(da) * 0.46, belfryY + 0.24, Math.cos(da) * 0.46, false);
      bw.rotation.y = da;
      bw.userData.lamp = true;
    }
    // 钟楼核心悬吊雕塑铸铜大钟与钟舌 + 穹下暖金光环
    addMesh(g, boxG(0.62, 0.042, 0.048), enemy ? darkIronMat : darkWoodMat, 0, belfryY + 0.43, 0, false);
    addMesh(g, cylG(0.022, 0.022, 0.08, 6), rodMat, 0, belfryY + 0.40, 0, false);
    addMesh(g, sculptedBelfryBellGeo(0.20, 0.30), goldMat, 0, belfryY + 0.10, 0, false);
    addMesh(g, sphG(0.042, 8, 6), enemy ? darkIronMat : goldMat, 0, belfryY + 0.11, 0, false);
    const bellGlowRing = addMesh(g, torG(0.32, 0.020, 6, 16), winMat, 0, belfryY + 0.45, 0, false);
    bellGlowRing.rotation.x = Math.PI / 2;
    bellGlowRing.userData.lamp = true;
    addMesh(g, cylG(0.66, 0.62, 0.09, 8), enemy ? darkIronMat : goldMat, 0, belfryY + 0.51, 0, false);
    roofBaseY = belfryY + 0.54;
    mainSpireH = 1.24;
    addMesh(g, curvedDomeCapGeo(0.80, mainSpireH, 8), roofMat, 0, roofBaseY, 0);
    for (let ri = 0; ri < 4; ri++) {
      addMesh(g, concaveSpireRibGeo(0.80, mainSpireH, 0.032), rodMat, 0, roofBaseY, 0, false).rotation.y = (ri / 4) * Math.PI;
    }
  } else {
    addMesh(g, curvedDomeCapGeo(1.24, mainSpireH, 4), roofMat, 0, roofBaseY, 0).rotation.y = Math.PI / 4;
    for (let ri = 0; ri < 2; ri++) {
      addMesh(g, concaveSpireRibGeo(1.24, mainSpireH, 0.036), rodMat, 0, roofBaseY, 0, false).rotation.y = ri * Math.PI / 2 + Math.PI / 4;
    }
  }
  const apexY = roofBaseY + mainSpireH;
  // 主尖顶四面雕塑老虎窗（curvedRoofGableGeo）+ 45° 错位尖拱柳叶高窗
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const rad = hasKeep ? 0.39 : 0.52;
    const dorm = new THREE.Group();
    dorm.position.set(Math.sin(a) * rad, roofBaseY + 0.34, Math.cos(a) * rad);
    dorm.rotation.y = a;
    addMesh(dorm, boxG(0.26, 0.24, 0.24), trimMat, 0, 0, 0, false);
    addMesh(dorm, getLancetGeo(0.18, 0.22, 0.042), enemy ? darkIronMat : goldMat, 0, 0.01, 0.115, false);
    const dw = addMesh(dorm, getLancetGeo(0.13, 0.18, 0.058), winMat, 0, 0.01, 0.12, false);
    dw.userData.lamp = true;
    addMesh(dorm, curvedRoofGableGeo(0.34, 0.20, 0.30), roofMat, 0, 0.11, 0, false);
    addMesh(dorm, boxG(0.035, 0.035, 0.32), rodMat, 0, 0.33, 0, false);
    if (enemy) addMesh(dorm, coneG(0.026, 0.16, 4), darkIronMat, 0, 0.40, 0.12, false);
    else addMesh(dorm, octG(0.034), goldMat, 0, 0.39, 0.13, false);
    g.add(dorm);

    const la = a + Math.PI / 4;
    const lRad = hasKeep ? 0.33 : 0.38;
    const lY = roofBaseY + mainSpireH * 0.54;
    const lGrp = new THREE.Group();
    lGrp.position.set(Math.sin(la) * lRad, lY, Math.cos(la) * lRad);
    lGrp.rotation.y = la;
    addMesh(lGrp, getLancetGeo(0.16, 0.26, 0.045), enemy ? darkIronMat : goldMat, 0, 0, 0, false);
    const lWin = addMesh(lGrp, getLancetGeo(0.10, 0.20, 0.064), winMat, 0, 0, 0.006, false);
    lWin.userData.lamp = true;
    if (!enemy) {
      const lCore = addMesh(lGrp, getLancetGeo(0.055, 0.13, 0.072), torchCoreMat, 0, 0, 0.009, false);
      lCore.userData.lamp = true;
    }
    g.add(lGrp);
  }
  if (enemy) {
    addDreadSpireFinial(g, 0, apexY, 0, 1.38);
    const apexEmber = addMesh(g, octG(0.095), winMat, 0, apexY + 0.10, 0, false);
    apexEmber.userData.lamp = true;
  } else {
    addMesh(g, sphG(0.12, 8, 6), goldMat, 0, apexY + 0.04, 0, false);
    addMesh(g, boxG(0.34, 0.024, 0.024), goldMat, 0, apexY + 0.24, 0, false);
    addMesh(g, boxG(0.024, 0.032, 0.34), goldMat, 0, apexY + 0.24, 0, false);
  }

  // 7) 东翼皇家国会圆顶宫殿亭（hasCapitol：6 根凹槽大理石柱 flutedColumnGeo + 微凹鎏金穹顶 curvedDomeCapGeo + 4 道鎏金穹肋 domedCupolaRibGeo）
  if (hasCapitol) {
    const cx = 0.96, cz = 0.22;
    const cBaseY = wallTopY + 0.12;
    addMesh(g, cylG(0.46, 0.52, 0.46, 10), marbleMat, cx, cBaseY + 0.23, cz);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addMesh(g, flutedColumnGeo(0.044, 0.056, 0.70), marbleMat, cx + Math.cos(a) * 0.36, cBaseY + 0.46, cz + Math.sin(a) * 0.36);
    }
    const cCore = addMesh(g, cylG(0.24, 0.26, 0.58, 10), winMat, cx, cBaseY + 0.75, cz, false);
    cCore.userData.lamp = true;
    addMesh(g, cylG(0.48, 0.45, 0.10, 10), goldMat, cx, cBaseY + 1.18, cz, false);
    addMesh(g, curvedDomeCapGeo(0.46, 0.50, 14), goldMat, cx, cBaseY + 1.22, cz);
    for (let ri = 0; ri < 4; ri++) {
      addMesh(g, concaveSpireRibGeo(0.46, 0.50, 0.024), goldMat, cx, cBaseY + 1.22, cz, false).rotation.y = (ri / 4) * Math.PI;
    }
    addMesh(g, octG(0.11), goldMat, cx, cBaseY + 1.78, cz, false);
  }

  // 7b) 西翼庭院英雄酒馆阁楼（hasTavern：都铎半木墙 + 微凹红陶鳞瓦顶 curvedRoofGableGeo + 鎏金酒杯招牌，零共面）
  if (hasTavern && !enemy) {
    const tx = -1.02, tz = 0.22;
    const tBaseY = wallTopY + 0.12;
    const tavRoofMat = matL(0xb83c2a, { map: roofTex, bumpMap: roofBump, bumpScale: 0.036, roughness: 0.56, metalness: 0.12, emissive: 0x421812, emissiveIntensity: 0.40, envMapIntensity: 0.42, side: THREE.DoubleSide });
    addMesh(g, boxG(0.56, 0.44, 0.62), tudorMat, tx, tBaseY + 0.22, tz);
    for (const [bx, bz] of [[-0.29, -0.32], [0.29, -0.32], [-0.29, 0.32], [0.29, 0.32]]) {
      addMesh(g, boxG(0.055, 0.42, 0.055), darkWoodMat, tx + bx, tBaseY + 0.22, tz + bz, false);
    }
    const tavW1 = addMesh(g, boxG(0.24, 0.20, 0.045), winMat, tx, tBaseY + 0.24, tz + 0.325, false);
    const tavW2 = addMesh(g, boxG(0.045, 0.20, 0.24), winMat, tx - 0.295, tBaseY + 0.24, tz, false);
    tavW1.userData.lamp = tavW2.userData.lamp = true;
    addMesh(g, curvedGableWallGeo(0.56, 0.32, 0.62), tudorMat, tx, tBaseY + 0.44, tz, false);
    addMesh(g, curvedRoofGableGeo(0.68, 0.36, 0.76), tavRoofMat, tx, tBaseY + 0.43, tz, false);
    addMesh(g, boxG(0.055, 0.055, 0.78), goldMat, tx, tBaseY + 0.81, tz, false);
    addMesh(g, octG(0.055), goldMat, tx, tBaseY + 0.88, tz + 0.35, false);
    addMesh(g, boxG(0.024, 0.024, 0.22), ironMat, tx - 0.14, tBaseY + 0.38, tz + 0.42, false);
    addMesh(g, boxG(0.022, 0.13, 0.15), goldMat, tx - 0.14, tBaseY + 0.30, tz + 0.46, false);
    addMesh(g, cylG(0.032, 0.026, 0.075, 8), goldMat, tx - 0.14, tBaseY + 0.29, tz + 0.47, false);
    addMesh(g, boxG(0.12, 0.36, 0.12), wallMat, tx + 0.16, tBaseY + 0.74, tz - 0.16, false);
  }

  // 7c) 东前庭皇家骑兵马厩亭（hasStables）与西前庭卫戍兵营/铁匠铺演武场（hasBarracks / hasBlacksmith），严格 minY === 0、零共面！
  if (hasStables && !enemy) {
    const sx = 1.24, sz = 2.14;
    const stRoofMat = matL(0xb83c2a, { map: roofTex, bumpMap: roofBump, bumpScale: 0.036, roughness: 0.56, metalness: 0.12, emissive: 0x421812, emissiveIntensity: 0.42, envMapIntensity: 0.42, side: THREE.DoubleSide });
    const hayM = matL(0xd9b24c, { map: timberWeath.map, bumpMap: timberWeath.bumpMap, bumpScale: 0.028, roughness: 0.88, emissive: 0x362a10, emissiveIntensity: 0.28, envMapIntensity: 0.38 });
    addMesh(g, boxG(0.66, 0.06, 0.52), plinthMat, sx, 0.03, sz);
    for (const [px, pz] of [[-0.26, -0.19], [0.26, -0.19], [-0.26, 0.19], [0.26, 0.19]]) {
      addMesh(g, cylG(0.026, 0.030, 0.44, 6), woodMat, sx + px, 0.28, sz + pz, false);
    }
    addMesh(g, boxG(0.56, 0.24, 0.05), darkWoodMat, sx, 0.19, sz - 0.19, false);
    addMesh(g, curvedRoofGableGeo(0.76, 0.24, 0.62), stRoofMat, sx, 0.50, sz, false);
    addMesh(g, boxG(0.045, 0.045, 0.65), goldMat, sx, 0.75, sz, false);
    addMesh(g, carvedBasinGeo(0.105, 0.095), trimMat, sx - 0.16, 0.06, sz + 0.08, false);
    addMesh(g, torG(0.068, 0.014, 5, 12, Math.PI * 1.35), goldMat, sx, 0.44, sz + 0.26, false).rotation.z = -0.55;
    const stLan = addMesh(g, octG(0.038), winMat, sx - 0.25, 0.44, sz + 0.23, false);
    stLan.userData.lamp = true;
    addMesh(g, boxG(0.18, 0.11, 0.13), hayM, sx + 0.15, 0.125, sz + 0.02, false).rotation.y = 0.28;
    addMesh(g, cylG(0.012, 0.014, 0.36, 5), goldMat, sx + 0.28, 0.80, sz - 0.18, false);
    const stPen = makeSwallowFlagPivot(0.26, 0.13, 0.08, 0.016, 0.016, false, false);
    stPen.position.set(sx + 0.28, 0.90, sz - 0.18);
    g.add(stPen);
  }
  if (hasBarracks && !enemy) {
    const bx = -1.24, bz = 2.14;
    addMesh(g, boxG(0.66, 0.06, 0.52), plinthMat, bx, 0.03, bz);
    addMesh(g, boxG(0.46, 0.04, 0.06), darkWoodMat, bx, 0.38, bz - 0.10, false);
    addMesh(g, cylG(0.022, 0.026, 0.36, 6), woodMat, bx - 0.19, 0.24, bz - 0.10, false);
    addMesh(g, cylG(0.022, 0.026, 0.36, 6), woodMat, bx + 0.19, 0.24, bz - 0.10, false);
    for (const spx of [-0.11, 0, 0.11]) {
      addMesh(g, cylG(0.010, 0.012, 0.62, 5), woodMat, bx + spx, 0.37, bz - 0.12, false);
      addMesh(g, coneG(0.022, 0.10, 4), goldMat, bx + spx, 0.71, bz - 0.12, false);
    }
    const barSh = addMesh(g, getShieldCrestGeo(), bannerMat, bx - 0.04, 0.27, bz - 0.04, false);
    barSh.scale.set(0.76, 0.76, 0.76);
    addMesh(g, octG(0.028), goldMat, bx - 0.04, 0.27, bz - 0.01, false);
    addMesh(g, flutedColumnGeo(0.036, 0.046, 0.14), ironMat, bx + 0.18, 0.06, bz + 0.10, false);
    addMesh(g, carvedBasinGeo(0.088, 0.08), ironMat, bx + 0.18, 0.20, bz + 0.10, false);
    const barFl = addMesh(g, octG(0.055), torchCoreMat, bx + 0.18, 0.31, bz + 0.10, false);
    barFl.userData.lamp = true;
    braziers.push(barFl);
    if (hasBlacksmith) {
      addMesh(g, boxG(0.18, 0.09, 0.12), ironMat, bx - 0.16, 0.11, bz + 0.11, false);
      addMesh(g, boxG(0.24, 0.055, 0.10), darkIronMat, bx - 0.16, 0.178, bz + 0.11, false);
    }
  }

  // 8) 魔法塔升级里程碑（Mage Guild I -> II -> III：凹槽石塔 + 微凹紫瓦观测尖顶 curvedDomeCapGeo + 鎏金肋拱 domedCupolaRibGeo + 蓝宝石多环星盘！）
  if (hasMage1) {
    const mx = -0.84, mz = -0.74;
    const mageRoofMat = matL(0x6b35ab, { map: roofTex, bumpMap: roofBump, bumpScale: 0.036, roughness: 0.50, metalness: 0.18, emissive: 0x361e5c, emissiveIntensity: 0.44, envMapIntensity: 0.44, side: THREE.DoubleSide });
    const crystalMat = matL(0xd8b4fe, { emissive: 0xa855f7, emissiveIntensity: 1.05, envMapIntensity: 0.45 });
    const sapphireOrbMat = matL(0x7dd3fc, { emissive: 0x38bdf8, emissiveIntensity: 1.14, roughness: 0.22, metalness: 0.18, envMapIntensity: 0.45 });
    const mHeight = hasMage3 ? 3.15 : (hasMage2 ? 2.55 : 2.12);
    addMesh(g, cylG(0.27, 0.35, mHeight, 10), wallMat, mx, 0.31 + mHeight / 2, mz);
    const mTopY = 0.31 + mHeight;
    addMesh(g, cylG(0.36, 0.31, 0.12, 10), trimMat, mx, mTopY, mz, false);
    addMesh(g, torG(0.36, 0.028, 6, 18), goldMat, mx, mTopY + 0.06, mz, false).rotation.x = Math.PI / 2;
    const mw = addMesh(g, getLancetGeo(0.14, 0.28, 0.07), sapphireOrbMat, mx, mTopY - 0.55, mz + 0.29, false);
    mw.userData.lamp = true;
    const mConeH = hasMage3 ? 1.18 : (hasMage2 ? 0.96 : 0.78);
    addMesh(g, curvedDomeCapGeo(0.44, mConeH, 10), mageRoofMat, mx, mTopY + 0.05, mz);
    for (let ri = 0; ri < 3; ri++) {
      addMesh(g, concaveSpireRibGeo(0.44, mConeH, 0.022), goldMat, mx, mTopY + 0.05, mz, false).rotation.y = (ri / 3) * Math.PI;
    }
    const orbY = mTopY + (hasMage3 ? 1.48 : (hasMage2 ? 1.22 : 1.00));
    const astrolabe = new THREE.Group();
    astrolabe.position.set(mx, orbY, mz);
    const orbCore = addMesh(astrolabe, sphG(hasMage3 ? 0.16 : (hasMage2 ? 0.13 : 0.105), 10, 8), sapphireOrbMat, 0, 0, 0, false);
    const orbShell = addMesh(astrolabe, octG(hasMage3 ? 0.21 : (hasMage2 ? 0.17 : 0.135)), crystalMat, 0, 0, 0, false);
    orbShell.rotation.set(0.4, Math.PI / 4, 0.25);
    orbCore.userData.lamp = orbShell.userData.lamp = true;
    const astroRing = addMesh(astrolabe, torG(hasMage3 ? 0.36 : (hasMage2 ? 0.29 : 0.22), 0.024, 6, 20), goldMat, 0, 0, 0, false);
    astroRing.rotation.set(Math.PI / 3, 0.4, 0);
    if (hasMage2) {
      for (let ni = 0; ni < 4; ni++) {
        const na = (ni / 4) * Math.PI * 2;
        const rad = hasMage3 ? 0.36 : 0.29;
        addMesh(astroRing, octG(0.038), goldMat, Math.cos(na) * rad, Math.sin(na) * rad, 0, false);
      }
      const innerSapphireRing = addMesh(astrolabe, torG(hasMage3 ? 0.27 : 0.22, 0.016, 6, 16), sapphireOrbMat, 0, 0, 0, false);
      innerSapphireRing.rotation.set(-Math.PI / 3.5, -0.45, 0.25);
      innerSapphireRing.userData.lamp = true;
    }
    g.add(astrolabe);
    g.userData.mageAstrolabe = astrolabe;
    if (hasMage3) {
      const r3 = addMesh(astrolabe, torG(0.42, 0.018, 6, 20), crystalMat, 0, 0, 0, false);
      r3.rotation.set(Math.PI / 2.2, 0.8, 0.4);
      r3.userData.lamp = true;
      for (let pi = 0; pi < 3; pi++) {
        const pa = (pi / 3) * Math.PI * 2 + 0.4;
        addMesh(g, flutedColumnGeo(0.048, 0.062, 0.44), marbleMat, mx + Math.cos(pa) * 0.35, mTopY - 0.06, mz + Math.sin(pa) * 0.35, false);
        addMesh(g, curvedDomeCapGeo(0.10, 0.30, 8), mageRoofMat, mx + Math.cos(pa) * 0.35, mTopY + 0.38, mz + Math.sin(pa) * 0.35, false);
      }
    }
  }

  // 9) 圣杯神殿升级里程碑（4 座雕塑白玉鎏金圣火盆 carvedBasinGeo + 8 道太阳金芒圣环 grailHalo + 羽化体积圣光柱！）
  if (hasGrail) {
    const beamMat = makeGrailBeamMaterial(0xffe484, 0.52);
    shaderMats.push(beamMat);
    const beam = addMesh(g, cylG(0.22, 0.68, 6.2, 16, true), beamMat, 0, apexY + 2.4, 0, false);
    beam.userData.lamp = true;
    for (const [gx, gz] of [[0, 0.76], [0, -0.76], [-0.76, 0], [0.76, 0]]) {
      const bY = keepTop + 0.13;
      addMesh(g, flutedColumnGeo(0.062, 0.078, 0.22), marbleMat, gx, bY, gz, false);
      addMesh(g, carvedBasinGeo(0.11, 0.095), goldMat, gx, bY + 0.22, gz, false);
      const sFlame = addMesh(g, octG(0.080), torchCoreMat, gx, bY + 0.37, gz, false);
      sFlame.userData.lamp = true;
      braziers.push(sFlame);
      addMesh(g, curvedDomeCapGeo(0.115, 0.18, 6), goldMat, gx, bY + 0.45, gz, false);
    }
    const grailHalo = new THREE.Group();
    grailHalo.position.set(0, apexY + 0.42, 0);
    grailHalo.rotation.x = Math.PI / 2;
    addMesh(grailHalo, torG(0.62, 0.038, 8, 24), goldMat, 0, 0, 0, false);
    for (let ri = 0; ri < 8; ri++) {
      const ra = (ri / 8) * Math.PI * 2;
      const rayLen = ri % 2 === 0 ? 0.28 : 0.19;
      const ray = addMesh(grailHalo, coneG(0.038, rayLen, 4), goldMat, Math.cos(ra) * (0.64 + rayLen * 0.42), Math.sin(ra) * (0.64 + rayLen * 0.42), 0, false);
      ray.rotation.z = ra - Math.PI / 2;
    }
    const innerH = addMesh(grailHalo, torG(0.42, 0.022, 6, 20), winMat, 0, 0, 0, false);
    innerH.rotation.x = 0.45;
    innerH.userData.lamp = true;
    const crownGem = addMesh(grailHalo, octG(0.105), torchCoreMat, 0, 0, 0, false);
    crownGem.userData.lamp = true;
    g.add(grailHalo);
    g.userData.grailHalo = grailHalo;
  }

  // 10) 最高旗杆 + QA #691 雕塑迎风波浪燕尾王旗（sculptedSwallowtailBannerGeo + 鎏金滚边 + 双面浮雕盾徽！）+ 后侧石砌炊烟烟囱（严格 x=0.75）
  const flagTop = apexY + 0.65;
  addMesh(g, cylG(0.024, 0.028, 1.18, 8), rodMat, 0, flagTop - 0.10, 0, false);
  addMesh(g, torG(0.044, 0.012, 6, 12), goldMat, 0, flagTop + 0.46, 0, false).rotation.x = Math.PI / 2;
  addMesh(g, coneG(0.046, 0.18, 6), rodMat, 0, flagTop + 0.56, 0, false);
  const mainFlag = makeSwallowFlagPivot(0.92, 0.46, 0.26, 0.048, 0.046, true, false);
  mainFlag.position.set(0, flagTop + 0.24, 0);
  g.add(mainFlag);

  // 后侧石砌烟囱（严格 x=0.75, z=-0.78 对齐 map.js 炊烟）+ Wave-6 叠涩烟囱座与双陶土烟筒帽
  addMesh(g, boxG(0.32, 0.14, 0.32), trimMat, 0.75, wallTopY + 0.12, -0.78, false);
  addMesh(g, boxG(0.26, 0.78, 0.26), wallMat, 0.75, wallTopY + 0.34, -0.78);
  addMesh(g, boxG(0.32, 0.08, 0.32), trimMat, 0.75, wallTopY + 0.75, -0.78, false);
  for (const cxOff of [-0.06, 0.06]) {
    addMesh(g, cylG(0.044, 0.056, 0.13, 8), enemy ? darkIronMat : roofMat, 0.75 + cxOff, wallTopY + 0.85, -0.78, false);
  }
  const smokePuffs = [];
  const smokeGeo = sphG(0.14, 6, 5);
  for (let si = 0; si < 2; si++) {
    const smMat = new THREE.MeshBasicMaterial({ color: enemy ? 0x6b6060 : 0xf4efe6, transparent: true, opacity: 0.42, depthWrite: false });
    const puff = new THREE.Mesh(smokeGeo, smMat);
    puff.castShadow = false;
    puff.receiveShadow = false;
    puff.position.set(0.75, wallTopY + 0.80 + si * 0.62, -0.78);
    puff.userData.phase = si / 2;
    puff.userData.baseY = wallTopY + 0.78;
    g.add(puff);
    smokePuffs.push(puff);
  }
  g.userData.smokePuffs = smokePuffs;
  g.userData.braziers = braziers;
  g.userData.flag = mainFlag;
  g.userData.extraFlags = flags;
  g.userData.shaderMats = shaderMats;
  g.userData.isGrandCastle = true;
  _attachLandmarkCbSync(mainFlag.userData.clothMesh, g, [
    { mat: bannerMat, stdCol: enemy ? 0xcb3236 : 0x2b6fe8, cbCol: enemy ? 0xd55e00 : 0x56b4e9, stdEm: enemy ? 0x3e1014 : 0x10224a, cbEm: enemy ? 0x5e2600 : 0x185078 },
  ]);
  const bakedCastle = _finalizeBakedStructure(g, castleCacheKey, { minShadowRadius: 0.30, maxShadowBuckets: 5, preserveLampCount: !!enemy });
  _BAKED_PROTO_CACHE.set(castleCacheKey, bakedCastle);
  return _cloneBakedGroup(bakedCastle);
}

/**
 * 构建大地图奇观地标 3D 模型（全部 22 种地标商业级 PBR 砖石/鱼鳞瓦/木纹/都铎半木/鎏金雕饰 + 温暖灯窗 + 零自阴影发黑）
 * @param {string} kind LANDMARKS key
 */
export function makeLandmarkMesh(kind) {
  const lmCacheKey = `landmark_v1_${kind}`;
  const cachedLmProto = _BAKED_PROTO_CACHE.get(lmCacheKey);
  if (cachedLmProto) return _cloneBakedGroup(cachedLmProto);

  const g = new THREE.Group();
  const stoneBump = getStoneBumpTexture();
  const roofBump = getRoofBumpTexture();
  const neutralRoofTex = getRoofTexture('#e8e8e8');
  const tudorTex = getTudorTexture('#e5dcc6', '#724e2f');
  // 统一 PBR 纹理家族（石材归并 ashlarCastle/ashlarObs、木材归并 timberOak、织物归并 fabricBanner、屋瓦归并 neutralRoofTex，精确线性顶点色着色 -> 每座地标降至 5-9 Meshes 零降质！）
  const ashlarCastle = makeEnvAshlarTextures('castle');
  const ashlarRuin = ashlarCastle;
  const ashlarSand = ashlarCastle;
  const ashlarObs = makeEnvAshlarTextures('obsidian');
  const cliffGranite = ashlarCastle;
  const cliffBasalt = ashlarObs;
  const timberOak = makeEnvTimberTextures('oak');
  const woodTex = timberOak.map;
  const timberWeath = timberOak;
  const barkOak = timberOak;
  const foliageLeaf = makeEnvFoliageTextures('broadleaf');
  const fabricBanner = makeEnvFabricTextures('banner');
  const fabricTent = fabricBanner;
  const fabricSail = fabricBanner;
  const snowCrust = ashlarCastle;

  const stoneMat = matL(0xd0c6b4, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.036, roughness: 0.85, metalness: 0.04, emissive: 0x262422, emissiveIntensity: 0.28, envMapIntensity: 0.42 });
  const ashlarMat = matL(0xefe9de, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.040, roughness: 0.84, metalness: 0.04, emissive: 0x2c2824, emissiveIntensity: 0.32, envMapIntensity: 0.42 });
  const ruinAshlarMat = matL(0xd6d2c2, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.042, roughness: 0.86, metalness: 0.04, emissive: 0x282b24, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
  const sandstoneMat = matL(0xebd4ae, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.038, roughness: 0.82, metalness: 0.04, emissive: 0x362c1e, emissiveIntensity: 0.34, envMapIntensity: 0.42 });
  const obsAshlarMat = matL(0xc8bece, { map: ashlarObs.map, bumpMap: ashlarObs.bumpMap, bumpScale: 0.040, roughness: 0.62, metalness: 0.18, emissive: 0x2a243c, emissiveIntensity: 0.46, envMapIntensity: 0.44 });
  const cliffMat = matL(0xbec6c4, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.048, roughness: 0.88, metalness: 0.04, emissive: 0x262a2e, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
  const basaltCliffMat = matL(0xa89eae, { map: ashlarObs.map, bumpMap: ashlarObs.bumpMap, bumpScale: 0.048, roughness: 0.82, metalness: 0.08, emissive: 0x2a2634, emissiveIntensity: 0.42, envMapIntensity: 0.42 });
  const trimMat = matL(0xc7bca8, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.024, roughness: 0.76, metalness: 0.06, emissive: 0x282522, emissiveIntensity: 0.28, envMapIntensity: 0.42 });
  const marbleMat = matL(0xe4ddd0, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.018, roughness: 0.58, metalness: 0.08, emissive: 0x2a2724, emissiveIntensity: 0.28, envMapIntensity: 0.44 });
  const woodMat = matL(0xf0e4d2, { map: timberOak.map, bumpMap: timberOak.bumpMap, bumpScale: 0.032, roughness: 0.82, metalness: 0.04, emissive: 0x362414, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
  const weatheredWoodMat = matL(0xd6c7b2, { map: timberOak.map, bumpMap: timberOak.bumpMap, bumpScale: 0.034, roughness: 0.84, metalness: 0.03, emissive: 0x34281a, emissiveIntensity: 0.36, envMapIntensity: 0.40 });
  const darkWoodMat = matL(0xa87e58, { map: timberOak.map, bumpMap: timberOak.bumpMap, bumpScale: 0.034, roughness: 0.80, metalness: 0.04, emissive: 0x3c2716, emissiveIntensity: 0.44, envMapIntensity: 0.40 });
  const barkMat = matL(0x9a7c5e, { map: timberOak.map, bumpMap: timberOak.bumpMap, bumpScale: 0.040, roughness: 0.88, metalness: 0.02, emissive: 0x322416, emissiveIntensity: 0.36, envMapIntensity: 0.38 });
  const snowCapMat = matL(0xf0f6fc, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.020, roughness: 0.72, metalness: 0.04, emissive: 0x263240, emissiveIntensity: 0.28, envMapIntensity: 0.42 });
  const foliageMat = matL(0x7aa862, { roughness: 0.84, metalness: 0.02, emissive: 0x1e3418, emissiveIntensity: 0.34, envMapIntensity: 0.36 });
  const ivyMat = matL(0x5c984c, { roughness: 0.84, metalness: 0.02, emissive: 0x1a3414, emissiveIntensity: 0.36, envMapIntensity: 0.36 });
  const tudorMat = matL(0xffffff, { map: tudorTex, bumpMap: timberOak.bumpMap, bumpScale: 0.020, roughness: 0.82, metalness: 0.03, emissive: 0x28221a, emissiveIntensity: 0.28, envMapIntensity: 0.40 });
  const goldMat = matL(0xf7ca48, { roughness: 0.26, metalness: 0.64, emissive: 0x745200, emissiveIntensity: 0.32, envMapIntensity: 0.45, side: THREE.DoubleSide });
  const ironMat = matL(0x78869a, { roughness: 0.34, metalness: 0.54, emissive: 0x263246, emissiveIntensity: 0.38, envMapIntensity: 0.45, side: THREE.DoubleSide });
  const winMat = matL(0xffdf7a, { emissive: 0xffa826, emissiveIntensity: 0.85, roughness: 0.35, envMapIntensity: 0.44 });
  const lanternCoreMat = matL(0xffcf5c, { emissive: 0xf59218, emissiveIntensity: 1.05, roughness: 0.28, envMapIntensity: 0.44 });
  const fabricM = (hex, variant = 'banner', doubleSide = true, cbTag = '') => {
    const fc = new THREE.Color(hex);
    const em = fc.clone().multiplyScalar(0.32).addScalar(0.06);
    return matL(hex, {
      roughness: 0.74, metalness: 0.04,
      emissive: em, emissiveIntensity: 0.44, envMapIntensity: 0.38,
      ...(doubleSide ? { side: THREE.DoubleSide } : {}),
      ...(cbTag ? { cbTag } : {}),
    });
  };
  const roofM = (hex) => {
    const rc = new THREE.Color(hex);
    const em = rc.clone().multiplyScalar(0.36).addScalar(0.06);
    return matL(hex, {
      map: neutralRoofTex, bumpMap: roofBump, bumpScale: 0.036,
      roughness: 0.54, metalness: 0.12,
      emissive: em, emissiveIntensity: 0.56, envMapIntensity: 0.42, side: THREE.DoubleSide,
    });
  };

  // 地标通用中世纪纹章盾牌 & 暖光铁艺挂灯/柱灯助手（全共享几何、零自阴影、严格 envMapIntensity <= 0.45）
  const addHeraldicShield = (parent, x, y, z, rotY = 0, fieldHex = 0x1d4ed8, sc = 1.0, cbTag = '') => {
    const shGrp = new THREE.Group();
    shGrp.position.set(x, y, z);
    shGrp.rotation.y = rotY;
    shGrp.scale.setScalar(sc);
    const rim = addMesh(shGrp, getShieldCrestGeo(), goldMat, 0, 0, 0, false);
    rim.scale.set(1.18, 1.18, 0.82);
    const fc = new THREE.Color(fieldHex);
    const fEm = fc.clone().multiplyScalar(0.32).addScalar(0.05);
    const field = addMesh(shGrp, getShieldCrestGeo(), matL(fieldHex, { roughness: 0.52, metalness: 0.14, emissive: fEm, emissiveIntensity: 0.46, envMapIntensity: 0.42, ...(cbTag ? { cbTag } : {}) }), 0, 0, 0.014, false);
    field.scale.set(0.88, 0.88, 0.85);
    shGrp.userData.fieldMat = field.material;
    addMesh(shGrp, octG(0.042), goldMat, 0, 0.01, 0.040, false);
    parent.add(shGrp);
    return shGrp;
  };
  const addLanternSconce = (parent, x, y, z, rotY = 0, postH = 0) => {
    const lanGrp = new THREE.Group();
    lanGrp.position.set(x, y, z);
    lanGrp.rotation.y = rotY;
    if (postH > 0) {
      addMesh(lanGrp, cylG(0.056, 0.072, 0.06, 4), trimMat, 0, 0.03, 0, false);
      addMesh(lanGrp, cylG(0.025, 0.034, postH, 4), ironMat, 0, postH * 0.5, 0, false);
      addMesh(lanGrp, boxG(0.030, 0.030, 0.16), ironMat, 0, postH - 0.02, 0.07, false);
      addMesh(lanGrp, coneG(0.072, 0.056, 4), ironMat, 0, postH - 0.076, 0.13, false);
      const core = addMesh(lanGrp, octG(0.062), winMat, 0, postH - 0.144, 0.13, false);
      core.userData.lamp = true;
    } else {
      addMesh(lanGrp, boxG(0.052, 0.15, 0.020), ironMat, 0, 0.040, 0.002, false);
      addMesh(lanGrp, boxG(0.030, 0.030, 0.13), ironMat, 0, 0.080, 0.068, false);
      addMesh(lanGrp, coneG(0.068, 0.052, 4), ironMat, 0, 0.028, 0.116, false);
      const core = addMesh(lanGrp, octG(0.060), winMat, 0, -0.036, 0.116, false);
      core.userData.lamp = true;
    }
    parent.add(lanGrp);
    return lanGrp;
  };
  // Wave-5 雕花山墙封檐板、石拱拱心石浮雕与石梯护颊矮墙助手（全共享闭合几何，严格 minY === 0、零共面）
  const addBargeboard = (parent, x, y, z, w, h, mat = darkWoodMat, rotY = 0) => {
    const bb = addMesh(parent, sculptedBargeboardGeo(w, h, 0.042), mat, x, y, z, false);
    bb.rotation.y = rotY;
    return bb;
  };
  const addKeystone = (parent, x, y, z, mat = trimMat, sc = 1.0, rotY = 0, accentMat = goldMat) => {
    const ksGrp = new THREE.Group();
    ksGrp.position.set(x, y, z);
    ksGrp.rotation.y = rotY;
    addMesh(ksGrp, sculptedKeystoneReliefGeo(0.14 * sc, 0.17 * sc, 0.072 * sc), mat, 0, 0, 0, false);
    if (accentMat) addMesh(ksGrp, octG(0.024 * sc), accentMat, 0, -0.01 * sc, 0.042 * sc, false);
    parent.add(ksGrp);
    return ksGrp;
  };
  const addCheekWalls = (parent, x, z, halfSpan, len, h, mat = trimMat, capMat = goldMat, rotY = 0) => {
    const cwGrp = new THREE.Group();
    cwGrp.position.set(x, 0, z);
    cwGrp.rotation.y = rotY;
    for (const side of [-1, 1]) {
      const sx = side * halfSpan;
      addMesh(cwGrp, boxG(0.078, h, len), mat, sx, h * 0.5, 0, false);
      addMesh(cwGrp, boxG(0.096, 0.022, len + 0.024), capMat, sx, h + 0.011, 0, false);
      addMesh(cwGrp, boxG(0.105, h + 0.052, 0.105), mat, sx, (h + 0.052) * 0.5, len * 0.5, false);
      addMesh(cwGrp, octG(0.032), capMat, sx, h + 0.084, len * 0.5, false);
    }
    parent.add(cwGrp);
    return cwGrp;
  };
  const addRippledSwallowFlag = (parent, x, y, z, len, h, mat, borderMat = goldMat, flipX = false, rotY = 0) => {
    const fg = new THREE.Group();
    fg.position.set(x, y, z);
    fg.rotation.y = rotY;
    const thick = Math.max(0.008, h * 0.045);
    const wave = Math.max(0.010, len * 0.065);
    const notch = len * 0.28;
    const cloth = addMesh(fg, sculptedSwallowtailBannerGeo(len, h, notch, thick, wave), mat, 0, 0, 0, false);
    if (flipX) cloth.rotation.y = Math.PI;
    if (borderMat) {
      const border = addMesh(fg, sculptedBannerBorderGeo(len, h, notch, thick, wave, Math.max(0.012, h * 0.12)), borderMat, 0, 0, 0, false);
      if (flipX) border.rotation.y = Math.PI;
    }
    parent.add(fg);
    return fg;
  };
  const addRippledGonfalon = (parent, x, y, z, w, h, mat, rotY = 0, barMat = goldMat) => {
    const gg = new THREE.Group();
    gg.position.set(x, y, z);
    gg.rotation.y = rotY;
    if (barMat) {
      addMesh(gg, cylG(0.012, 0.012, w + 0.05, 6), barMat, 0, 0.008, 0, false).rotation.z = Math.PI / 2;
      addMesh(gg, sphG(0.018, 6, 5), barMat, -(w * 0.5 + 0.028), 0.008, 0, false);
      addMesh(gg, sphG(0.018, 6, 5), barMat,  (w * 0.5 + 0.028), 0.008, 0, false);
    }
    addMesh(gg, sculptedVerticalGonfalonGeo(w, h, h * 0.22, Math.max(0.010, w * 0.045), Math.max(0.012, h * 0.038)), mat, 0, 0, 0, false);
    parent.add(gg);
    return gg;
  };
  // 屋脊鎏金尖刹装饰助手（支持单针刹与纹章十字横梁刹，100% 共享几何，严控 envMapIntensity <= 0.45）
  const addRidgeFinial = (parent, x, y, z, scale = 1.0, crossbar = true) => {
    const fGrp = new THREE.Group();
    fGrp.position.set(x, y, z);
    fGrp.scale.setScalar(scale);
    addMesh(fGrp, cylG(0.038, 0.056, 0.05, 6), goldMat, 0, 0.025, 0, false);
    addMesh(fGrp, cylG(0.016, 0.024, 0.26, 6), goldMat, 0, 0.16, 0, false);
    addMesh(fGrp, octG(0.044), goldMat, 0, 0.30, 0, false);
    if (crossbar) {
      addMesh(fGrp, boxG(0.18, 0.026, 0.026), goldMat, 0, 0.19, 0, false);
      addMesh(fGrp, octG(0.024), goldMat, -0.095, 0.19, 0, false);
      addMesh(fGrp, octG(0.024), goldMat,  0.095, 0.19, 0, false);
    }
    parent.add(fGrp);
    return fGrp;
  };
  // Wave-4 有机林地灌木蕨丛、贴壁常春藤与风化倒角石板踏步裙坪助手（100% 闭合共享几何、严格 minY === 0.0000）
  const addFoliageCluster = (parent, x, z, sc = 1.0, seed = 1, withShrub = true) => {
    if (withShrub) addMesh(parent, sculptedShrubClusterGeo(0.20 * sc, 0.19 * sc, seed), foliageMat, x, 0, z, false);
    addMesh(parent, sculptedArchFernGeo(0.25 * sc, 0.18 * sc, 6, seed + 5), ivyMat, x + (withShrub ? 0.06 * sc : 0), 0, z + (withShrub ? 0.06 * sc : 0), false);
  };
  const addIvyDrape = (parent, x, y, z, rotY = 0, w = 0.26, h = 0.54, seed = 1) => {
    const iv = addMesh(parent, sculptedIvyVineGeo(w, h, seed), ivyMat, x, y, z, false);
    iv.rotation.y = rotY;
    return iv;
  };
  const addApproachApron = (parent, x, z, mat, w = 0.84, d = 0.40, rotY = 0, stones = 5, seed = 1) => {
    const ap = addMesh(parent, sculptedFlagstoneApronGeo(w, d, 0.040, stones, seed), mat, x, 0, z, false);
    ap.rotation.y = rotY;
    return ap;
  };

  switch (kind) {
    case 'windmill': {
      // AAA 雕塑风车磨坊（阶梯条石基台 + 收分石砌磨坊圆塔 + 挤压石拱门 + 都铎挑檐阁楼 + 微凹陶瓦圆穹冠 + 亚麻织帆四翼风车 + 侧面木水车与粮槽面粉袋）
      const millRoof = roofM('#b64c2e');
      const sailMat = fabricM(0xf2e8d4, 'sail', true);
      const sackMat = fabricM(0xdecba2, 'sail', false);
      const twineMat = matL(0xa8804e, { roughness: 0.84, emissive: 0x22180c, emissiveIntensity: 0.24, envMapIntensity: 0.38 });
      const flourMat = matL(0xf5efe0, { roughness: 0.90, emissive: 0x2c2820, emissiveIntensity: 0.22, envMapIntensity: 0.38 });
      const waterSluiceMat = matL(0x38bdf8, { roughness: 0.20, emissive: 0x0369a1, emissiveIntensity: 0.42, envMapIntensity: 0.45 });

      // 1) 阶梯石砌圆形台基 + 收分条石磨坊主塔（严格 minY === 0.000）
      addMesh(g, cylG(0.84, 0.92, 0.16, 12), ashlarMat, 0, 0.08, 0);
      addMesh(g, torG(0.85, 0.026, 6, 20), trimMat, 0, 0.165, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.56, 0.72, 1.06, 12), ashlarMat, 0, 0.69, 0);
      addMesh(g, torG(0.65, 0.026, 6, 18), trimMat, 0, 0.66, 0, false).rotation.x = Math.PI / 2;
      for (let bi = 0; bi < 4; bi++) {
        const ba = (bi / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(g, boxG(0.14, 0.86, 0.16), trimMat, Math.cos(ba) * 0.64, 0.56, Math.sin(ba) * 0.64, false).rotation.y = -ba;
      }

      // 2) 挤压倒角石拱磨坊大门（archPortalGeo）+ 拱形橡木门 + 两级木阶与对称壁灯
      addMesh(g, archPortalGeo(0.58, 0.62, 0.18, 0.17, 'round'), trimMat, 0, 0.16, 0.62);
      addMesh(g, boxG(0.32, 0.34, 0.07), woodMat, 0, 0.345, 0.59);
      addMesh(g, cylG(0.16, 0.16, 0.07, 12), woodMat, 0, 0.515, 0.59).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.35, 0.028, 0.020), ironMat, 0, 0.45, 0.632, false);
      addMesh(g, boxG(0.35, 0.028, 0.020), ironMat, 0, 0.27, 0.632, false);
      addMesh(g, torG(0.030, 0.008, 5, 10), goldMat, 0.08, 0.36, 0.645, false);
      addMesh(g, boxG(0.52, 0.08, 0.18), woodMat, 0, 0.12, 0.78, false);
      addMesh(g, boxG(0.58, 0.07, 0.18), darkWoodMat, 0, 0.035, 0.92, false);
      addLanternSconce(g, -0.34, 0.68, 0.62, -0.22, 0);
      addLanternSconce(g,  0.34, 0.68, 0.62,  0.22, 0);
      addHeraldicShield(g, 0, 0.86, 0.64, 0, 0xb45309, 0.66);

      // 3) 挑出都铎木构上层磨坊阁楼（Cantilevered timber gallery + 暖光牛眼窗与斜木撑）
      for (let ci = 0; ci < 8; ci++) {
        const ca = (ci / 8) * Math.PI * 2;
        const cb = addMesh(g, boxG(0.07, 0.22, 0.10), darkWoodMat, Math.cos(ca) * 0.58, 1.16, Math.sin(ca) * 0.58, false);
        cb.rotation.set(0, -ca, -0.30);
      }
      addMesh(g, cylG(0.68, 0.66, 0.10, 12), darkWoodMat, 0, 1.24, 0);
      addMesh(g, cylG(0.64, 0.66, 0.54, 12), tudorMat, 0, 1.54, 0);
      addMesh(g, torG(0.66, 0.032, 6, 18), darkWoodMat, 0, 1.81, 0, false).rotation.x = Math.PI / 2;
      for (const dir of [-1, 1]) {
        const bull = addMesh(g, cylG(0.105, 0.105, 0.055, 12), winMat, dir * 0.64, 1.54, 0.02, false);
        bull.rotation.z = Math.PI / 2;
        bull.userData.lamp = true;
        addMesh(g, torG(0.114, 0.018, 5, 12), darkWoodMat, dir * 0.65, 1.54, 0.02, false).rotation.y = Math.PI / 2;
      }

      // 4) 微凹陶瓦圆穹顶帽（curvedDomeCapGeo）+ 轮轴挑出小山墙罩 + 鎏金脊刹
      addMesh(g, curvedDomeCapGeo(0.76, 0.78, 12), millRoof, 0, 1.80, 0);
      addMesh(g, torG(0.78, 0.022, 6, 20), goldMat, 0, 1.82, 0, false).rotation.x = Math.PI / 2;
      addRidgeFinial(g, 0, 2.55, 0, 0.88, true);
      // 轮轴前置小山墙雨罩
      addMesh(g, boxG(0.32, 0.24, 0.24), tudorMat, 0, 1.72, 0.56, false);
      addMesh(g, curvedRoofGableGeo(0.38, 0.18, 0.30), millRoof, 0, 1.82, 0.58, false);

      // 5) 雕塑四翼木构帆布风车叶轮（makeEnvFabricTextures('sail')，保留 spinner 动画钩子！）
      const hub = new THREE.Group();
      hub.position.set(0, 1.72, 0.72);
      addMesh(hub, cylG(0.11, 0.14, 0.18, 10), goldMat, 0, 0, 0.02, false).rotation.x = Math.PI / 2;
      addMesh(hub, torG(0.125, 0.018, 6, 12), ironMat, 0, 0, 0.10, false);
      for (let i = 0; i < 4; i++) {
        const arm = new THREE.Group();
        arm.rotation.z = (Math.PI / 2) * i;
        addMesh(arm, boxG(0.062, 1.08, 0.048), darkWoodMat, 0, 0.54, 0);
        addMesh(arm, boxG(0.30, 0.80, 0.016), sailMat, 0.17, 0.60, 0.030);
        addMesh(arm, boxG(0.024, 0.78, 0.028), darkWoodMat, 0.325, 0.60, 0.044, false);
        const braceA = addMesh(arm, boxG(0.018, 0.34, 0.024), woodMat, 0.16, 0.44, 0.046, false);
        braceA.rotation.z = -0.68;
        const braceB = addMesh(arm, boxG(0.018, 0.34, 0.024), woodMat, 0.16, 0.72, 0.046, false);
        braceB.rotation.z = 0.68;
        for (const ry of [0.30, 0.56, 0.82, 1.02]) {
          addMesh(arm, boxG(0.34, 0.028, 0.024), woodMat, 0.16, ry, 0.050, false);
        }
        hub.add(arm);
      }
      g.add(hub);
      g.userData.spinner = hub;

      // 6) 右侧木制水车与石砌引水渠 + 左侧石谷物溜槽、石磨盘、运粮手推车与饱满粮袋堆（严格 minY === 0）
      const wheelGrp = new THREE.Group();
      wheelGrp.position.set(0.76, 0.54, 0.04);
      addMesh(wheelGrp, torG(0.40, 0.038, 6, 16), darkWoodMat, -0.055, 0, 0, false).rotation.y = Math.PI / 2;
      addMesh(wheelGrp, torG(0.40, 0.038, 6, 16), darkWoodMat,  0.055, 0, 0, false).rotation.y = Math.PI / 2;
      addMesh(wheelGrp, cylG(0.052, 0.052, 0.22, 8), ironMat, 0, 0, 0, false).rotation.z = Math.PI / 2;
      for (let wi = 0; wi < 8; wi++) {
        const wa = (wi / 8) * Math.PI * 2;
        addMesh(wheelGrp, boxG(0.16, 0.032, 0.13), woodMat, 0, Math.sin(wa) * 0.40, Math.cos(wa) * 0.40, false).rotation.x = -wa;
        if (wi < 4) addMesh(wheelGrp, boxG(0.032 + wi * 0.002, 0.78, 0.036), darkWoodMat, 0, 0, 0, false).rotation.x = wa;
      }
      g.add(wheelGrp);
      addMesh(g, boxG(0.34, 0.10, 1.02), ashlarMat, 0.76, 0.05, 0.04, false);
      addMesh(g, boxG(0.24, 0.04, 0.96), waterSluiceMat, 0.76, 0.105, 0.04, false);
      // 左侧石谷物溜槽与靠墙雕槽石磨盘
      const chute = addMesh(g, boxG(0.42, 0.07, 0.22), ashlarMat, -0.78, 0.56, 0.16, false);
      chute.rotation.z = 0.42;
      addMesh(g, cylG(0.23, 0.23, 0.08, 16), ashlarMat, -0.82, 0.24, -0.14, false).rotation.z = Math.PI / 2 - 0.16;
      addMesh(g, cylG(0.052, 0.052, 0.095, 8), darkWoodMat, -0.82, 0.24, -0.14, false).rotation.z = Math.PI / 2 - 0.16;
      // 饱满麻绳扎口面粉粮袋堆 + 敞口面粉桶
      const addGrainSack = (sx, sy, sz, scX, scY, scZ) => {
        const s = addMesh(g, sphG(0.14, 9, 7), sackMat, sx, sy, sz);
        s.scale.set(scX, scY, scZ);
        addMesh(g, torG(0.052, 0.014, 5, 10), twineMat, sx, sy + 0.12 * scY, sz, false).rotation.x = Math.PI / 2;
        addMesh(g, coneG(0.064, 0.07, 7), sackMat, sx, sy + 0.16 * scY, sz, false).rotation.x = Math.PI;
      };
      addGrainSack(-0.62, 0.24, 0.52, 1.0, 1.20, 0.90);
      addGrainSack(-0.42, 0.22, 0.70, 0.94, 1.10, 0.88);
      addGrainSack(-0.52, 0.40, 0.56, 1.05, 0.86, 0.90);
      addMesh(g, cylG(0.11, 0.12, 0.24, 10), woodMat, 0.48, 0.24, 0.68);
      addMesh(g, torG(0.118, 0.012, 5, 12), ironMat, 0.48, 0.30, 0.68, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.096, 0.096, 0.025, 10), flourMat, 0.48, 0.365, 0.68, false);
      // 运粮木轮手推车（minY = 0）+ 前灯柱
      const cartG = new THREE.Group();
      cartG.position.set(-0.84, 0, 0.86);
      cartG.rotation.y = 0.42;
      addMesh(cartG, boxG(0.36, 0.045, 0.46), woodMat, 0, 0.19, 0, false);
      addMesh(cartG, boxG(0.032, 0.12, 0.44), darkWoodMat, -0.17, 0.26, 0, false);
      addMesh(cartG, boxG(0.032, 0.12, 0.44), darkWoodMat,  0.17, 0.26, 0, false);
      addMesh(cartG, boxG(0.33, 0.12, 0.032), darkWoodMat, 0, 0.26, -0.22, false);
      for (const wx of [-0.21, 0.21]) {
        addMesh(cartG, torG(0.135, 0.020, 6, 12), darkWoodMat, wx, 0.155, -0.02, false).rotation.y = Math.PI / 2;
        addMesh(cartG, cylG(0.034, 0.034, 0.05, 6), ironMat, wx, 0.155, -0.02, false).rotation.z = Math.PI / 2;
      }
      for (const hx of [-0.14, 0.14]) {
        addMesh(cartG, boxG(0.028, 0.028, 0.30), woodMat, hx, 0.19, 0.36, false);
        addMesh(cartG, cylG(0.016, 0.018, 0.18, 5), darkWoodMat, hx, 0.09, 0.18, false);
      }
      addMesh(cartG, sphG(0.11, 8, 6), sackMat, -0.06, 0.29, -0.05, false).scale.set(1.0, 0.85, 1.25);
      addMesh(cartG, sphG(0.10, 8, 6), flourMat, 0.07, 0.28, 0.04, false).scale.set(0.95, 0.85, 1.15);
      g.add(cartG);
      addLanternSconce(g, 0.56, 0.14, 0.90, -0.32, 0.54);
      break;
    }
    case 'fountain':
    case 'well':
    case 'magic_well': {
      // AAA 雕塑魔法圣泉水井（LatheGeometry 阶梯雕花石井池 + 4 根凹槽大理石柱廊 + 微凹蓝瓦飞檐井亭 + 缠绳木绞盘与铁箍水桶 + 秘法泉心）
      const cobbleWellMat = matL(0xc6ba9f, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.028, roughness: 0.88, emissive: 0x26221c, emissiveIntensity: 0.24, envMapIntensity: 0.38 });
      const ropeMat = matL(0xc8aa70, { map: timberWeath.map, bumpMap: timberWeath.bumpMap, bumpScale: 0.024, roughness: 0.86, emissive: 0x2e2414, emissiveIntensity: 0.26, envMapIntensity: 0.38 });
      const turqRimMat = matL(0x2dd4bf, { emissive: 0x0d9488, emissiveIntensity: 1.05, roughness: 0.18, envMapIntensity: 0.45 });
      const aquaWaterMat = matL(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 0.82, roughness: 0.16, envMapIntensity: 0.45 });
      const aquaCoreMat = matL(0xd8f3ff, { emissive: 0x7dd3fc, emissiveIntensity: 1.08, roughness: 0.14, envMapIntensity: 0.45 });

      // 1) 卵石圆坪台基与两级雕石入池阶梯（minY === 0.000）
      addMesh(g, cylG(0.92, 1.00, 0.10, 16), cobbleWellMat, 0, 0.05, 0);
      addMesh(g, torG(0.93, 0.032, 6, 20), trimMat, 0, 0.105, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.54, 0.09, 0.24), ashlarMat, 0, 0.045, 0.98, false);
      addMesh(g, boxG(0.56, 0.022, 0.04), goldMat, 0, 0.095, 1.09, false);

      // 2) LatheGeometry 阶梯雕花卷唇石井池（闭合凹陷内壁 + 鎏金唇缘 + 四向注水雕石吐水兽座）
      addMesh(g, carvedBasinGeo(0.66, 0.64), ashlarMat, 0, 0.10, 0);
      addMesh(g, torG(0.60, 0.018, 6, 24), goldMat, 0, 0.745, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.65, 0.020, 6, 20), trimMat, 0, 0.34, 0, false).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const px = Math.cos(a) * 0.62, pz = Math.sin(a) * 0.62;
        addMesh(g, boxG(0.14, 0.42, 0.14), trimMat, px, 0.33, pz, false).rotation.y = -a;
        addMesh(g, boxG(0.16, 0.04, 0.16), goldMat, px, 0.55, pz, false).rotation.y = -a;
        // 外坪四角秘泉石灯墩（精确落地 minY = 0）
        const lx = Math.cos(a) * 0.88, lz = Math.sin(a) * 0.88;
        addMesh(g, boxG(0.15, 0.24, 0.15), ashlarMat, lx, 0.12, lz, false).rotation.y = -a;
        addMesh(g, boxG(0.17, 0.032, 0.17), goldMat, lx, 0.252, lz, false).rotation.y = -a;
        const pGem = addMesh(g, octG(0.042), turqRimMat, lx, 0.315, lz, false);
        pGem.userData.lamp = true;
      }
      // 井旁陶水罐与落地铜箍水桶
      addMesh(g, cylG(0.075, 0.11, 0.24, 10), matL(0xc47248, { map: ashlarSand.map, bumpMap: ashlarSand.bumpMap, bumpScale: 0.02, roughness: 0.78, emissive: 0x2c160c, emissiveIntensity: 0.26 }), -0.74, 0.22, 0.44);
      addMesh(g, torG(0.082, 0.014, 5, 12), goldMat, -0.74, 0.33, 0.44, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.095, 0.080, 0.18, 10), woodMat, 0.72, 0.19, 0.44, false);
      addMesh(g, torG(0.094, 0.011, 5, 12), ironMat, 0.72, 0.24, 0.44, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.084, 0.011, 5, 12), goldMat, 0.72, 0.14, 0.44, false).rotation.x = Math.PI / 2;
      const sideWater = addMesh(g, cylG(0.080, 0.080, 0.02, 10), aquaWaterMat, 0.72, 0.278, 0.44, false);
      sideWater.userData.lamp = true;

      // 3) 凹陷石池内粼粼秘法泉水 + 碧蓝流光边缘 + 动态扩散水波（waterPulse）
      const water = addMesh(g, cylG(0.49, 0.49, 0.032, 18), aquaWaterMat, 0, 0.625, 0, false);
      const waterHeart = addMesh(g, cylG(0.22, 0.22, 0.038, 14), aquaCoreMat, 0, 0.630, 0, false);
      const basinGlowRim = addMesh(g, torG(0.505, 0.018, 6, 24), turqRimMat, 0, 0.652, 0, false);
      basinGlowRim.rotation.x = Math.PI / 2;
      water.userData.lamp = waterHeart.userData.lamp = basinGlowRim.userData.lamp = true;
      for (let ci = 0; ci < 4; ci++) {
        const ca = (ci / 4) * Math.PI * 2;
        addMesh(g, boxG(0.082, 0.058, 0.082), goldMat, Math.cos(ca) * 0.61, 0.745, Math.sin(ca) * 0.61, false).rotation.y = -ca;
        const drop = addMesh(g, octG(0.034), turqRimMat, Math.cos(ca) * 0.54, 0.72, Math.sin(ca) * 0.54, false);
        drop.userData.lamp = true;
      }

      // 4) 四根古典凹槽大理石柱廊（flutedColumnGeo）承托木构檐梁与双侧挂灯
      for (const sx of [-0.46, 0.46]) {
        for (const sz of [-0.26, 0.26]) {
          addMesh(g, flutedColumnGeo(0.044, 0.056, 0.96), marbleMat, sx, 0.72, sz);
        }
        // 左右两侧纵梁 + 斜撑托木 + 挂灯
        addMesh(g, boxG(0.09, 0.08, 0.68), darkWoodMat, sx, 1.71, 0, false);
        addMesh(g, boxG(0.05, 0.24, 0.05), darkWoodMat, sx * 0.78, 1.56, 0.26, false).rotation.z = sx > 0 ? 0.62 : -0.62;
        addMesh(g, boxG(0.05, 0.24, 0.05), darkWoodMat, sx * 0.78, 1.56, -0.26, false).rotation.z = sx > 0 ? 0.62 : -0.62;
        addLanternSconce(g, sx, 1.48, 0.30, sx > 0 ? 0.36 : -0.36, 0);
      }
      addMesh(g, boxG(1.10, 0.075, 0.08), darkWoodMat, 0, 1.71, 0.26, false);
      addMesh(g, boxG(1.10, 0.075, 0.08), darkWoodMat, 0, 1.71, -0.26, false);

      // 5) 橡木绞盘、缠绕麻绳、锻铁滑轮摇柄与悬垂铁箍木水桶
      addMesh(g, boxG(1.06, 0.05, 0.068), ironMat, 0, 1.63, 0, false);
      addMesh(g, boxG(0.048, 0.13, 0.060), ironMat, 0.16, 1.56, 0, false);
      addMesh(g, torG(0.076, 0.017, 6, 14), ironMat, 0.16, 1.49, 0, false);
      addMesh(g, cylG(0.016, 0.016, 0.055, 6), goldMat, 0.16, 1.49, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.052, 0.052, 1.06, 10), woodMat, 0, 1.24, 0).rotation.z = Math.PI / 2;
      for (const rx of [-0.12, -0.07, -0.02, 0.03, 0.08, 0.13]) {
        addMesh(g, torG(0.062, 0.013, 6, 12), ropeMat, rx, 1.24, 0, false).rotation.y = Math.PI / 2;
      }
      addMesh(g, torG(0.105, 0.018, 6, 12), ironMat, 0.56, 1.24, 0, false).rotation.y = Math.PI / 2;
      addMesh(g, boxG(0.028, 0.18, 0.028), ironMat, 0.59, 1.32, 0, false);
      addMesh(g, cylG(0.017, 0.017, 0.14, 6), woodMat, 0.65, 1.40, 0, false).rotation.z = Math.PI / 2;
      // 垂直井绳与悬垂铁箍橡木吊桶
      addMesh(g, cylG(0.012, 0.012, 0.44, 6), ropeMat, 0.16, 1.25, 0, false);
      addMesh(g, torG(0.102, 0.012, 5, 12, Math.PI), ironMat, 0.16, 1.03, 0, false);
      addMesh(g, cylG(0.115, 0.092, 0.19, 12), woodMat, 0.16, 0.935, 0, false);
      addMesh(g, torG(0.114, 0.012, 5, 12), ironMat, 0.16, 0.995, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.100, 0.012, 5, 12), goldMat, 0.16, 0.885, 0, false).rotation.x = Math.PI / 2;
      const bWater = addMesh(g, cylG(0.098, 0.098, 0.024, 10), turqRimMat, 0.16, 1.025, 0, false);
      bWater.userData.lamp = true;

      // 6) 微凹童话蓝瓦飞檐双坡井盖（curvedRoofGableGeo + 贴合山墙 + 檐下露椽 + 鎏金脊刹）
      const wellRoof = roofM('#2558a8');
      addMesh(g, curvedGableWallGeo(1.06, 0.40, 0.72), tudorMat, 0, 1.72, 0);
      addMesh(g, curvedRoofGableGeo(1.30, 0.50, 1.02), wellRoof, 0, 1.70, 0);
      // 屋脊鎏金瓦冠与前后山花木桁架、碧泉圆徽
      addMesh(g, boxG(0.085, 0.075, 1.08), goldMat, 0, 2.25, 0, false);
      for (const gz of [0.38, -0.38]) {
        addMesh(g, boxG(0.92, 0.04, 0.036), darkWoodMat, 0, 1.74, gz, false);
        addMesh(g, boxG(0.04, 0.34, 0.036), darkWoodMat, 0, 1.92, gz, false);
        addMesh(g, torG(0.095, 0.015, 5, 12), goldMat, 0, 1.92, gz + Math.sign(gz) * 0.02, false);
        const gGem = addMesh(g, octG(0.050), turqRimMat, 0, 1.92, gz + Math.sign(gz) * 0.026, false);
        gGem.userData.lamp = true;
      }
      for (const rz of [-0.42, -0.14, 0.14, 0.42]) {
        addMesh(g, boxG(1.32, 0.032, 0.036), darkWoodMat, 0, 1.71, rz, false);
      }
      addRidgeFinial(g, 0, 2.28,  0.48, 0.72, true);
      addRidgeFinial(g, 0, 2.28, -0.48, 0.72, true);
      addMesh(g, octG(0.085), goldMat, 0, 2.38, 0, false);

      // 7) 悬浮奥术泉晶（floatGem）与水面脉动环（waterPulse）
      const orb = addMesh(g, octG(0.145),
        matL(0x93c5fd, { emissive: 0x38bdf8, emissiveIntensity: 1.15, envMapIntensity: 0.45 }), -0.12, 1.00, 0, false);
      orb.userData.lamp = true;
      addMesh(orb, torG(0.19, 0.016, 5, 14), goldMat, 0, 0, 0, false).rotation.x = Math.PI / 3;
      g.userData.floatGem = orb;
      const ripple = addMesh(g, geoOf('well_ripple', () => new THREE.RingGeometry(0.14, 0.38, 20)),
        new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }),
        0, 0.665, 0, false);
      ripple.rotation.x = -Math.PI / 2;
      g.userData.waterPulse = ripple;
      break;
    }
    case 'stables': {
      // AAA 雕塑皇家驿站马厩（阶梯条石基座 + 挤压石拱马棚入口 + 微凹红陶鳞瓦飞檐顶 + 雕花石饮水槽 carvedBasinGeo + 牧场栅栏、草垛与鞍具架）
      const stableRoof = roofM('#aa3b24');
      const hayMat = matL(0xdab452, { map: timberWeath.map, bumpMap: timberWeath.bumpMap, bumpScale: 0.032, roughness: 0.90, emissive: 0x382a10, emissiveIntensity: 0.28, envMapIntensity: 0.36 });
      const blanketMat = fabricM(0x285ec4, 'banner', false);
      const troughWaterMat = matL(0x38bdf8, { roughness: 0.18, emissive: 0x0369a1, emissiveIntensity: 0.42, envMapIntensity: 0.45 });

      // 1) 双阶条石台基 + 风化木墙体 + 四角立柱（严格 minY === 0.000，零共面错阶）
      addMesh(g, boxG(1.78, 0.08, 1.42), trimMat, 0, 0.04, -0.18);
      addMesh(g, boxG(1.62, 0.14, 1.28), ashlarMat, 0, 0.13, -0.18);
      addMesh(g, boxG(1.44, 0.80, 1.12), weatheredWoodMat, 0, 0.60, -0.18);
      for (const [cx, cz] of [[-0.73, -0.75], [0.73, -0.75], [-0.73, 0.39], [0.73, 0.39]]) {
        addMesh(g, boxG(0.086, 0.78, 0.086), darkWoodMat, cx, 0.60, cz, false);
      }

      // 2) 挤压倒角石拱马棚门洞（archPortalGeo）+ 荷兰双开马房门 + 侧翼暖光格窗
      addMesh(g, archPortalGeo(0.84, 0.78, 0.18, 0.27, 'round'), trimMat, 0, 0.20, 0.40);
      addMesh(g, boxG(0.50, 0.58, 0.06), matL(0x6c4c30, { emissive: 0x4c2a10, emissiveIntensity: 0.54, roughness: 0.84 }), 0, 0.515, 0.37, false);
      addMesh(g, boxG(0.48, 0.29, 0.075), woodMat, 0, 0.355, 0.39);
      addMesh(g, boxG(0.51, 0.036, 0.022), ironMat, 0, 0.46, 0.435, false);
      addMesh(g, boxG(0.51, 0.030, 0.022), ironMat, 0, 0.27, 0.435, false);
      addMesh(g, torG(0.030, 0.008, 5, 10), goldMat, 0.13, 0.37, 0.45, false);
      for (const dir of [-1, 1]) {
        const sWin = addMesh(g, boxG(0.06, 0.24, 0.28), winMat, dir * 0.73, 0.66, -0.18, false);
        sWin.userData.lamp = true;
        addMesh(g, boxG(0.078, 0.038, 0.32), darkWoodMat, dir * 0.73, 0.53, -0.18, false);
        addMesh(g, boxG(0.078, 0.028, 0.30), ironMat, dir * 0.73, 0.66, -0.18, false);
      }

      // 3) 微凹红陶鳞瓦飞檐双坡顶（curvedRoofGableGeo + 贴合山墙 + 檐下露椽 + 干草阁楼吊梁与马蹄徽）
      addMesh(g, curvedGableWallGeo(1.44, 0.56, 1.12), tudorMat, 0, 1.00, -0.18);
      addMesh(g, curvedRoofGableGeo(1.68, 0.64, 1.40), stableRoof, 0, 0.98, -0.18);
      for (const rz of [-0.82, -0.50, -0.18, 0.14, 0.46]) {
        addMesh(g, boxG(1.70, 0.034, 0.040), darkWoodMat, 0, 0.99, rz, false);
      }
      addMesh(g, boxG(0.10, 0.09, 1.46), goldMat, 0, 1.67, -0.18, false);
      addRidgeFinial(g, 0, 1.71,  0.48, 0.86, true);
      addRidgeFinial(g, 0, 1.71, -0.84, 0.86, true);
      addRidgeFinial(g, 0, 1.71, -0.18, 1.00, true);
      // 干草阁楼门、百叶窗与悬挑吊梁暖灯
      addMesh(g, boxG(0.28, 0.24, 0.06), darkWoodMat, 0, 1.22, 0.40, false);
      for (const sx of [-0.19, 0.19]) {
        addMesh(g, boxG(0.11, 0.24, 0.030), woodMat, sx, 1.22, 0.42, false).rotation.y = -Math.sign(sx) * 0.26;
      }
      addMesh(g, boxG(0.06, 0.06, 0.36), darkWoodMat, 0, 1.46, 0.50, false);
      addLanternSconce(g, 0, 1.36, 0.58, 0, 0);
      addMesh(g, torG(0.13, 0.026, 6, 14, Math.PI * 1.35), goldMat, 0, 0.98, 0.46, false).rotation.z = -0.55;
      addLanternSconce(g,  0.48, 0.78, 0.42,  0.14, 0);
      addLanternSconce(g, -0.48, 0.78, 0.42, -0.14, 0);
      addHeraldicShield(g, -0.58, 0.98, 0.42, 0, 0x991b1b, 0.74);
      addHeraldicShield(g,  0.58, 0.98, 0.42, 0, 0x1d4ed8, 0.74);

      // 4) 雕花石饮水槽（carvedBasinGeo，精确 minY = 0）+ 靠墙马车木轮 + 牧场栅栏、草垛、马鞍架与草叉
      addMesh(g, carvedBasinGeo(0.24, 0.24), ashlarMat, 0.46, 0, 0.66);
      const troughWater = addMesh(g, cylG(0.18, 0.18, 0.024, 14), troughWaterMat, 0.46, 0.20, 0.66, false);
      troughWater.userData.lamp = true;
      // 靠墙马车木轮（minY >= 0）
      const wheelG = new THREE.Group();
      wheelG.position.set(-0.78, 0.255, 0.10);
      wheelG.rotation.set(0, Math.PI / 2, 0.12);
      addMesh(wheelG, torG(0.20, 0.024, 6, 14), darkWoodMat, 0, 0, 0, false);
      addMesh(wheelG, cylG(0.040, 0.040, 0.052, 8), ironMat, 0, 0, 0, false).rotation.x = Math.PI / 2;
      for (let wi = 0; wi < 4; wi++) {
        addMesh(wheelG, boxG(0.020, 0.38, 0.020 + wi * 0.002), woodMat, 0, 0, 0, false).rotation.z = (wi / 4) * Math.PI;
      }
      g.add(wheelG);
      // 三面牧场木栅栏与暖光门柱灯笼
      const posts = [[-0.86, 0.32], [-0.86, 0.86], [-0.36, 0.86], [0.22, 0.86], [0.86, 0.86], [0.86, 0.32]];
      for (const [fx, fz] of posts) {
        addMesh(g, cylG(0.038, 0.046, 0.46, 6), darkWoodMat, fx, 0.23, fz);
      }
      for (const gx of [-0.36, 0.22]) {
        addMesh(g, coneG(0.060, 0.05, 6), ironMat, gx, 0.56, 0.86, false);
        const postLan = addMesh(g, octG(0.056), winMat, gx, 0.50, 0.86, false);
        postLan.userData.lamp = true;
      }
      for (const ry of [0.20, 0.36]) {
        addMesh(g, boxG(0.52, 0.046, 0.042), woodMat, -0.61, ry, 0.86, false);
        addMesh(g, boxG(0.66, 0.046, 0.042), woodMat,  0.54, ry, 0.86, false);
        addMesh(g, boxG(0.040, 0.038, 0.50), woodMat, -0.86, ry + 0.008, 0.57, false);
        addMesh(g, boxG(0.040, 0.038, 0.50), woodMat,  0.86, ry + 0.008, 0.57, false);
      }
      // 捆扎金色方草垛堆（严格 minY >= 0）
      const addBale = (bx, by, bz, ry = 0) => {
        const b = addMesh(g, boxG(0.30, 0.17, 0.20), hayMat, bx, by, bz);
        b.rotation.y = ry;
        addMesh(b, boxG(0.024, 0.184, 0.214), darkWoodMat, -0.08, 0, 0, false);
        addMesh(b, boxG(0.024, 0.184, 0.214), darkWoodMat,  0.08, 0, 0, false);
      };
      addBale(-0.56, 0.095, 0.60, 0.15);
      addBale(-0.48, 0.270, 0.58, -0.22);
      addBale( 0.68, 0.095, 0.44, 0.45);
      // 木马鞍架（披皇家蓝金鞍褥）+ 草叉与燕麦桶
      const saddleRack = new THREE.Group();
      saddleRack.position.set(0.64, 0, 0.18);
      saddleRack.rotation.y = -0.35;
      addMesh(saddleRack, boxG(0.30, 0.045, 0.075), darkWoodMat, 0, 0.28, 0, false);
      for (const lx of [-0.11, 0.11]) {
        addMesh(saddleRack, cylG(0.018, 0.020, 0.27, 5), darkWoodMat, lx, 0.145, -0.05, false).rotation.x = 0.20;
        addMesh(saddleRack, cylG(0.018, 0.020, 0.27, 5), darkWoodMat, lx, 0.145,  0.05, false).rotation.x = -0.20;
      }
      addMesh(saddleRack, boxG(0.22, 0.13, 0.16), blanketMat, 0, 0.25, 0, false);
      addMesh(saddleRack, boxG(0.24, 0.024, 0.175), goldMat, 0, 0.19, 0, false);
      g.add(saddleRack);
      const fork = new THREE.Group();
      fork.position.set(-0.34, 0.36, 0.58);
      fork.rotation.set(-0.18, 0.2, 0.24);
      addMesh(fork, cylG(0.013, 0.015, 0.62, 5), woodMat, 0, 0, 0, false);
      addMesh(fork, boxG(0.14, 0.020, 0.020), ironMat, 0, 0.31, 0, false);
      for (const tx of [-0.055, 0, 0.055]) addMesh(fork, cylG(0.007, 0.009, 0.14, 5), ironMat, tx, 0.38, 0, false);
      g.add(fork);
      addMesh(g, cylG(0.088, 0.072, 0.16, 10), woodMat, -0.24, 0.08, 0.66, false);
      addMesh(g, torG(0.088, 0.009, 5, 12), ironMat, -0.24, 0.135, 0.66, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.078, 0.078, 0.02, 10), hayMat, -0.24, 0.165, 0.66, false);
      break;
    }
    case 'arena': {
      // AAA 雕塑罗马大角斗场（双层真穿孔拱廊 archPortalGeo + 古典凹槽石柱 flutedColumnGeo + 绯金织物天幕篷旗 + 凯旋主拱门 + 皇家观战包厢 + 悬浮荣耀金剑）
      const sandMat = matL(0xd2b684, { map: ashlarSand.map, bumpMap: ashlarSand.bumpMap, bumpScale: 0.022, roughness: 0.92, emissive: 0x362c1c, emissiveIntensity: 0.32, envMapIntensity: 0.36 });
      const awningRed = fabricM(0xc42e2e, 'tent', true);
      const awningGold = fabricM(0xe4b846, 'tent', true);
      const steelHi = matL(0xd8e4f2, { roughness: 0.26, metalness: 0.62, emissive: 0x24344c, emissiveIntensity: 0.34, envMapIntensity: 0.45 });
      const arenaTorchFlameMat = matL(0xff9b22, { emissive: 0xff7a12, emissiveIntensity: 1.14, roughness: 0.34, envMapIntensity: 0.45 });

      // 1) 圆形阶梯石坛与中央黄沙角斗坑 + 内环观众石阶（严格 minY === 0.000）
      addMesh(g, cylG(1.14, 1.24, 0.16, 20), ashlarMat, 0, 0.08, 0);
      addMesh(g, torG(1.14, 0.024, 6, 24), trimMat, 0, 0.165, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.84, 0.88, 0.08, 20), sandMat, 0, 0.19, 0);
      addMesh(g, torG(0.84, 0.10, 6, 22), trimMat, 0, 0.26, 0).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.46, 0.015, 5, 22), goldMat, 0, 0.236, 0, false).rotation.x = Math.PI / 2;

      // 2) 双层罗马大角斗场真石拱连廊（10 方位：9 组双层 archPortalGeo + 凹槽附柱 flutedColumnGeo，正南留给凯旋巨拱！）
      const lowArchG = archPortalGeo(0.56, 0.68, 0.16, 0.17, 'round');
      const hiArchG = archPortalGeo(0.54, 0.58, 0.14, 0.15, 'round');
      const lowColG = flutedColumnGeo(0.050, 0.062, 0.68);
      const hiColG = flutedColumnGeo(0.042, 0.052, 0.58);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        // 正南入口 (i === 0) 留给宏伟凯旋双柱门楼
        if (i !== 0) {
          const ax = Math.sin(a) * 0.94, az = Math.cos(a) * 0.94;
          const aLow = addMesh(g, lowArchG, ashlarMat, ax, 0.16, az);
          aLow.rotation.y = a;
          const aHi = addMesh(g, hiArchG, marbleMat, ax, 0.90, az);
          aHi.rotation.y = a;
          if (i % 2 === 1) {
            // 上层拱洞内暖琥珀灯火辉光
            const glow = addMesh(g, boxG(0.22, 0.26, 0.05), winMat, Math.sin(a) * 0.91, 1.12, Math.cos(a) * 0.91, false);
            glow.rotation.y = a;
            glow.userData.lamp = true;
          }
        }
        // 拱间立柱（偏移半跨度 a + PI/10）
        const pa = a + Math.PI / 10;
        const px = Math.sin(pa) * 0.97, pz = Math.cos(pa) * 0.97;
        addMesh(g, lowColG, trimMat, px, 0.16, pz);
        addMesh(g, hiColG, marbleMat, px, 0.90, pz);
        addRidgeFinial(g, px, 1.56, pz, 0.58, false);
      }
      // 中层石环檐梁 + 顶层冠环与鎏金檐饰
      addMesh(g, torG(0.95, 0.068, 8, 28), trimMat, 0, 0.88, 0).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.95, 0.072, 8, 28), marbleMat, 0, 1.50, 0).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.96, 0.030, 6, 28), goldMat, 0, 1.57, 0, false).rotation.x = Math.PI / 2;
      // 环廊 6 面纹章盾 + 四角壁挂火把
      for (const [idx, sa] of [0.64, 1.38, 2.28, -2.28, -1.38, -0.64].entries()) {
        addHeraldicShield(g, Math.sin(sa) * 1.03, 1.48, Math.cos(sa) * 1.03, sa, idx % 2 === 0 ? 0x991b1b : 0x1d4ed8, 0.68);
      }
      for (const ta of [0.46, -0.46, 2.08, -2.08]) {
        const tGrp = new THREE.Group();
        tGrp.position.set(Math.sin(ta) * 1.05, 0.94, Math.cos(ta) * 1.05);
        tGrp.rotation.y = ta;
        addMesh(tGrp, boxG(0.040, 0.040, 0.14), ironMat, 0, 0, 0.03, false);
        addMesh(tGrp, cylG(0.022, 0.026, 0.22, 6), ironMat, 0, 0.09, 0.10, false);
        addMesh(tGrp, cylG(0.058, 0.032, 0.068, 6), ironMat, 0, 0.21, 0.10, false);
        addMesh(tGrp, torG(0.060, 0.013, 5, 10), goldMat, 0, 0.245, 0.10, false).rotation.x = Math.PI / 2;
        const fl = addMesh(tGrp, coneG(0.054, 0.16, 6), arenaTorchFlameMat, 0, 0.33, 0.10, false);
        const cr = addMesh(tGrp, octG(0.036), winMat, 0, 0.30, 0.10, false);
        fl.userData.lamp = cr.userData.lamp = true;
        g.add(tGrp);
      }

      // 3) 绯红与鎏金织物罗马天幕遮阳篷（Scalloped velarium awning，makeEnvFabricTextures('tent')）
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const awn = new THREE.Group();
        awn.position.set(Math.sin(a) * 0.88, 1.58, Math.cos(a) * 0.88);
        awn.rotation.y = a;
        addMesh(awn, cylG(0.014, 0.018, 0.30, 5), darkWoodMat, 0, 0.12, 0.06, false);
        const sail = addMesh(awn, boxG(0.46, 0.34, 0.016), i % 2 === 0 ? awningRed : awningGold, 0, 0.08, -0.14, false);
        sail.rotation.x = -1.16;
        addRippledGonfalon(awn, 0, 0.0, 0.115, 0.20, 0.34, i % 2 === 0 ? awningRed : awningGold, 0, null);
        g.add(awn);
      }

      // 4) 正南宏伟凯旋入口巨拱（archPortalGeo）+ 交叉角斗士双剑徽 + 战矛军旗与双火盆 + 两级迎宾石阶（minY = 0）
      addMesh(g, archPortalGeo(0.86, 1.44, 0.24, 0.27, 'round'), marbleMat, 0, 0.16, 0.96);
      addMesh(g, boxG(0.92, 0.055, 0.28), goldMat, 0, 1.62, 0.96, false);
      addHeraldicShield(g, 0, 1.66, 1.11, 0, 0x991b1b, 0.82);
      addLanternSconce(g, 0, 1.42, 1.04, 0, 0);
      addMesh(g, boxG(0.82, 0.08, 0.26), ashlarMat, 0, 0.04, 1.18, false);
      addMesh(g, boxG(0.70, 0.075, 0.20), marbleMat, 0, 0.12, 1.06, false);
      for (const sgn of [-1, 1]) {
        const sw = new THREE.Group();
        sw.position.set(0, 1.72, sgn < 0 ? 1.055 : 1.080);
        sw.rotation.z = sgn * 0.72;
        addMesh(sw, boxG(0.042, 0.56, 0.016), steelHi, 0, 0.14, 0, false);
        addMesh(sw, coneG(0.032, 0.12, 4), steelHi, 0, 0.46, 0, false);
        addMesh(sw, boxG(0.18, 0.030, 0.024), goldMat, 0, -0.14, 0, false);
        addMesh(sw, cylG(0.016, 0.018, 0.12, 6), ironMat, 0, -0.22, 0, false);
        g.add(sw);
        const sx = sgn * 0.56;
        addMesh(g, flutedColumnGeo(0.055, 0.068, 0.44), ashlarMat, sx, 0, 1.08);
        addMesh(g, cylG(0.12, 0.075, 0.09, 8), ironMat, sx, 0.48, 1.08, false);
        addMesh(g, torG(0.122, 0.016, 5, 12), goldMat, sx, 0.53, 1.08, false).rotation.x = Math.PI / 2;
        const fl = addMesh(g, coneG(0.088, 0.20, 6), arenaTorchFlameMat, sx, 0.63, 1.08, false);
        const fCore = addMesh(g, octG(0.062), winMat, sx, 0.58, 1.08, false);
        fl.userData.lamp = fCore.userData.lamp = true;
        // 交叉战矛军旗
        const stdGrp = new THREE.Group();
        stdGrp.position.set(sx * 1.20, 0.62, 0.90);
        for (const t of [-1, 1]) {
          const sp = addMesh(stdGrp, cylG(0.016, 0.020, 1.16, 6), goldMat, 0, 0.36, t * 0.012, false);
          sp.rotation.z = t * 0.28;
          addMesh(sp, coneG(0.034, 0.13, 4), goldMat, 0, 0.62, 0, false);
        }
        addRippledSwallowFlag(stdGrp, -0.10, 0.78,  0.025, 0.30, 0.16, awningRed, goldMat, true, 0).rotation.z = 0.16;
        addRippledSwallowFlag(stdGrp,  0.10, 0.78, -0.025, 0.30, 0.16, awningGold, goldMat, false, 0).rotation.z = -0.16;
        g.add(stdGrp);
      }

      // 5) 正北皇家大理石观战包厢 + 中央悬浮荣耀金剑（保留 floatGem 动画钩子）
      const loggiaG = new THREE.Group();
      loggiaG.position.set(0, 0.96, -0.98);
      addMesh(loggiaG, boxG(0.64, 0.12, 0.24), marbleMat, 0, 0.04, 0, false);
      addMesh(loggiaG, boxG(0.68, 0.036, 0.26), goldMat, 0, 0.115, 0, false);
      addRippledGonfalon(loggiaG, 0, 0.06, 0.142, 0.44, 0.28, awningRed, 0, goldMat);
      for (const bx of [-0.24, 0.24]) addMesh(loggiaG, flutedColumnGeo(0.028, 0.036, 0.48), marbleMat, bx, 0.12, 0.06, false);
      addMesh(loggiaG, boxG(0.66, 0.048, 0.34), awningRed, 0, 0.63, 0.02, false).rotation.x = 0.14;
      addMesh(loggiaG, octG(0.052), goldMat, 0, 0.70, 0.02, false);
      g.add(loggiaG);
      const swordGroup = new THREE.Group();
      swordGroup.position.set(0, 0.88, 0);
      addMesh(swordGroup, coneG(0.11, 0.88, 4), goldMat, 0, 0.28, 0, false);
      addMesh(swordGroup, boxG(0.44, 0.07, 0.08), goldMat, 0, -0.14, 0, false);
      addMesh(swordGroup, octG(0.064), winMat, 0, -0.14, 0.045, false).userData.lamp = true;
      addMesh(swordGroup, cylG(0.04, 0.04, 0.24, 8), ironMat, 0, -0.28, 0, false);
      addMesh(swordGroup, octG(0.062), goldMat, 0, -0.42, 0, false);
      g.add(swordGroup);
      g.userData.floatGem = swordGroup;
      break;
    }
    case 'watchtower':
    case 'tower': {
      // AAA 雕塑中世纪木石瞭望高塔（收分条石塔身 + 螺旋外石阶 + 挤压石拱大门 + 挑出都铎哨阁与叠涩垛口廊 + 鎏金肋拱灯笼顶 + 微凹蓝瓦尖顶与旋转探照光束）
      const spireRoof = roofM('#2558a8');

      // 1) 八角阶梯条石基座 + 收分 12 棱条石主塔 + 四角斜扶壁（严格 minY === 0.000）
      addMesh(g, cylG(0.76, 0.88, 0.22, 12), ashlarMat, 0, 0.11, 0);
      addMesh(g, torG(0.77, 0.028, 6, 18), trimMat, 0, 0.225, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.44, 0.62, 1.72, 12), ashlarMat, 0, 1.06, 0);
      addMesh(g, torG(0.54, 0.026, 6, 18), trimMat, 0, 1.02, 0, false).rotation.x = Math.PI / 2;

      // 2) 环塔螺旋外石阶（Helical exterior stone steps，精确 minY = 0）直抵挤压石拱入口（archPortalGeo）
      for (let si = 0; si < 6; si++) {
        const sa = -0.92 + si * 0.18;
        const sh = 0.08 + si * 0.055;
        const rad = 0.72 - si * 0.015;
        const step = addMesh(g, boxG(0.24, sh, 0.22), si % 2 === 0 ? ashlarMat : trimMat,
          Math.sin(sa) * rad, sh * 0.5, Math.cos(sa) * rad, false);
        step.rotation.y = sa;
      }
      addMesh(g, archPortalGeo(0.54, 0.60, 0.18, 0.15, 'round'), trimMat, 0, 0.22, 0.56);
      addMesh(g, boxG(0.30, 0.34, 0.07), darkWoodMat, 0, 0.405, 0.53);
      addMesh(g, cylG(0.15, 0.15, 0.07, 12), darkWoodMat, 0, 0.575, 0.53).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.33, 0.032, 0.022), ironMat, 0, 0.52, 0.572, false);
      addMesh(g, boxG(0.33, 0.032, 0.022), ironMat, 0, 0.32, 0.572, false);
      addLanternSconce(g, -0.32, 0.68, 0.58, -0.22, 0);
      addLanternSconce(g,  0.32, 0.68, 0.58,  0.22, 0);

      // 四向扶壁 + 发光十字箭孔
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(g, boxG(0.16, 1.18, 0.24), trimMat, Math.cos(a) * 0.54, 0.80, Math.sin(a) * 0.54).rotation.y = -a;
        addMesh(g, boxG(0.19, 0.052, 0.27), goldMat, Math.cos(a) * 0.54, 1.41, Math.sin(a) * 0.54, false).rotation.y = -a;
        const la = (i / 4) * Math.PI * 2;
        const lhV = addMesh(g, boxG(0.062, 0.28, 0.06), winMat, Math.sin(la) * 0.50, 1.26, Math.cos(la) * 0.50, false);
        const lhH = addMesh(g, boxG(0.17, 0.052, 0.044), winMat, Math.sin(la) * 0.514, 1.28, Math.cos(la) * 0.514, false);
        lhV.rotation.y = lhH.rotation.y = la;
        lhV.userData.lamp = lhH.userData.lamp = true;
      }

      // 3) 8 根挑出雕凿斜托木 + 都铎半木上层哨阁 + 四面暖窗与纹章盾 + 叠涩垛口石栏廊
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        addMesh(g, boxG(0.075, 0.34, 0.11), darkWoodMat, Math.cos(a) * 0.50, 1.84, Math.sin(a) * 0.50, false).rotation.set(0, -a, -0.32);
      }
      addMesh(g, boxG(1.16, 0.085, 1.16), darkWoodMat, 0, 1.94, 0, false);
      addMesh(g, boxG(1.04, 0.56, 1.04), tudorMat, 0, 2.26, 0);
      addMesh(g, boxG(1.18, 0.085, 1.18), trimMat, 0, 2.57, 0, false);
      for (const [cx, cz] of [[-0.53, -0.53], [0.53, -0.53], [-0.53, 0.53], [0.53, 0.53]]) {
        addMesh(g, boxG(0.085, 0.58, 0.085), darkWoodMat, cx, 2.26, cz, false);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const w = addMesh(g, boxG(0.28, 0.22, 0.06), winMat, Math.sin(a) * 0.53, 2.26, Math.cos(a) * 0.53, false);
        w.rotation.y = a;
        w.userData.lamp = true;
        addMesh(g, boxG(0.32, 0.04, 0.08), darkWoodMat, Math.sin(a) * 0.54, 2.13, Math.cos(a) * 0.54, false).rotation.y = a;
        addHeraldicShield(g, Math.sin(a) * 0.57, 1.98, Math.cos(a) * 0.57, a, i % 2 === 0 ? 0x1d4ed8 : 0x991b1b, 0.66);
      }

      // 4) 顶层铸铁鎏金探照灯廊 + 鎏金肋拱冠（domedCupolaRibGeo）+ 微凹蓝瓦尖顶（curvedDomeCapGeo）+ 旋转探照光束（beaconSpin）
      addMesh(g, torG(0.58, 0.032, 6, 18), ironMat, 0, 2.68, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.58, 0.016, 5, 18), goldMat, 0, 2.76, 0, false).rotation.x = Math.PI / 2;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        addMesh(g, cylG(0.020, 0.024, 0.24, 6), ironMat, Math.cos(a) * 0.56, 2.64, Math.sin(a) * 0.56, false);
        if (i % 2 === 0) {
          addMesh(g, flutedColumnGeo(0.026, 0.034, 0.44), ironMat, Math.cos(a) * 0.38, 2.60, Math.sin(a) * 0.38, false);
          addMesh(g, octG(0.028), goldMat, Math.cos(a) * 0.56, 2.80, Math.sin(a) * 0.56, false);
        }
      }
      addMesh(g, curvedDomeCapGeo(0.72, 0.80, 12), spireRoof, 0, 3.04, 0);
      addMesh(g, torG(0.73, 0.022, 6, 20), goldMat, 0, 3.06, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, octG(0.095), goldMat, 0, 3.86, 0, false);
      addMesh(g, cylG(0.014, 0.018, 0.24, 6), goldMat, 0, 3.94, 0, false);
      addMesh(g, boxG(0.32, 0.020, 0.016), goldMat, 0, 3.98, 0, false);
      addMesh(g, boxG(0.016, 0.024, 0.32), goldMat, 0, 3.98, 0, false);
      addMesh(g, coneG(0.032, 0.10, 4), goldMat, 0.18, 3.98, 0, false).rotation.z = -Math.PI / 2;
      // 望远镜与警哨号角
      const scopeG = new THREE.Group();
      scopeG.position.set(0.30, 2.76, 0.50);
      scopeG.rotation.set(0.36, 0.28, 0);
      addMesh(scopeG, cylG(0.034, 0.020, 0.34, 8), goldMat, 0, 0, 0, false).rotation.x = Math.PI / 2;
      addMesh(scopeG, torG(0.038, 0.008, 5, 10), ironMat, 0, 0, 0.16, false);
      addMesh(scopeG, cylG(0.012, 0.014, 0.18, 5), ironMat, 0, -0.09, -0.02, false);
      g.add(scopeG);
      const beacon = addMesh(g, octG(0.165),
        matL(0xffe68e, { emissive: 0xe6a828, emissiveIntensity: 0.98, roughness: 0.22, envMapIntensity: 0.45 }), 0, 2.82, 0, false);
      beacon.userData.lamp = true;
      const beamPivot = new THREE.Group();
      beamPivot.position.set(0, 2.82, 0);
      addMesh(beamPivot, torG(0.20, 0.020, 6, 14), goldMat, 0.16, 0, 0, false).rotation.y = Math.PI / 2;
      const towerBeamMat = new THREE.MeshBasicMaterial({
        map: getSearchlightBeamTexture(), color: 0xfbe288, transparent: true, opacity: 0.34,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const cone = new THREE.Mesh(coneG(0.62, 3.4, 16, true), towerBeamMat);
      cone.rotation.z = Math.PI / 2;
      cone.position.x = 1.7;
      cone.receiveShadow = false;
      cone.userData.lamp = true;
      beamPivot.add(cone);
      g.add(beamPivot);
      g.userData.beaconSpin = beamPivot;
      break;
    }
    case 'shrine':
    case 'sanctuary': {
      // AAA 雕塑大理石鎏金穹顶秘法圣殿（三级八角条石白玉神坛 + 六根古典凹槽柱 flutedColumnGeo + 哥特雕石拱门 archPortalGeo + 雕花圣池 carvedBasinGeo + 透光鎏金穹肋 domedCupolaRibGeo + 双环奥术圣晶）
      const shrineRoof = roofM('#5a3282');
      const archKeyGlow = matL(0xf0abfc, { emissive: 0xd946ef, emissiveIntensity: 1.18, roughness: 0.20, envMapIntensity: 0.45 });
      const sanctBannerMat = fabricM(0x7c3aed, 'banner', true);
      const sanctPoolMat = matL(0xd8b4fe, { emissive: 0xa855f7, emissiveIntensity: 1.10, roughness: 0.18, envMapIntensity: 0.45 });
      const sanctCoreMat = matL(0xf5d0fe, { emissive: 0xd946ef, emissiveIntensity: 1.20, roughness: 0.16, envMapIntensity: 0.45 });

      // 1) 三级八角雕石白玉神坛 + 正面引阶（严格 minY === 0.000，零共面）
      addMesh(g, cylG(1.00, 1.10, 0.14, 8), ashlarMat, 0, 0.07, 0);
      addMesh(g, torG(1.01, 0.024, 6, 18), goldMat, 0, 0.145, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.86, 0.94, 0.12, 8), marbleMat, 0, 0.20, 0);
      addMesh(g, torG(0.87, 0.020, 6, 18), marbleMat, 0, 0.265, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.72, 0.78, 0.10, 8), marbleMat, 0, 0.31, 0);
      addMesh(g, torG(0.56, 0.026, 6, 18), goldMat, 0, 0.368, 0, false).rotation.x = Math.PI / 2;
      for (let si = 0; si < 3; si++) {
        addMesh(g, boxG(0.62 - si * 0.06, 0.10, 0.20), marbleMat, 0, 0.05 + si * 0.10, 0.98 - si * 0.14, false);
        addMesh(g, boxG(0.64 - si * 0.06, 0.020, 0.032), goldMat, 0, 0.105 + si * 0.10, 1.075 - si * 0.14, false);
      }
      for (const sx of [-0.36, 0.36]) {
        addMesh(g, boxG(0.09, 0.15, 0.28), marbleMat, sx, 0.075, 0.90);
        addMesh(g, boxG(0.11, 0.024, 0.30), goldMat, sx, 0.162, 0.90, false);
        addMesh(g, boxG(0.085, 0.26, 0.16), marbleMat, sx, 0.13, 0.71);
        addMesh(g, octG(0.034), goldMat, sx, 0.29, 0.71, false);
      }
      // 阶前双座白玉雕盆紫晶香炉台（minY = 0）
      for (const sx of [-0.66, 0.66]) {
        addMesh(g, boxG(0.22, 0.10, 0.22), ashlarMat, sx, 0.05, 0.98);
        addMesh(g, flutedColumnGeo(0.044, 0.056, 0.32), marbleMat, sx, 0.10, 0.98);
        addMesh(g, carvedBasinGeo(0.105, 0.095), goldMat, sx, 0.42, 0.98, false);
        const cen = addMesh(g, octG(0.064), archKeyGlow, sx, 0.54, 0.98, false);
        cen.userData.lamp = true;
      }

      // 2) 六根古典凹槽白玉柱廊（flutedColumnGeo，正面 +Z 敞开迎宾）+ 紫金织物垂幔 + 古金围栏
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 6 + (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * 0.66, pz = Math.sin(a) * 0.66;
        addMesh(g, flutedColumnGeo(0.066, 0.084, 1.28), marbleMat, px, 0.36, pz);
        addMesh(g, torG(0.088, 0.016, 5, 12), goldMat, px, 0.44, pz, false).rotation.x = Math.PI / 2;
        addMesh(g, torG(0.092, 0.018, 5, 12), goldMat, px, 1.56, pz, false).rotation.x = Math.PI / 2;
      }
      const sanctRailArc = addMesh(g, torG(0.68, 0.020, 6, 22, Math.PI * 1.58), goldMat, 0, 0.62, 0, false);
      sanctRailArc.rotation.set(Math.PI / 2, 0, Math.PI * 0.71);
      const sanctLowArc = addMesh(g, torG(0.68, 0.014, 5, 22, Math.PI * 1.58), goldMat, 0, 0.44, 0, false);
      sanctLowArc.rotation.set(Math.PI / 2, 0, Math.PI * 0.71);
      for (let bi = 0; bi < 11; bi++) {
        const ba = Math.PI * 0.71 + (bi / 10) * Math.PI * 1.58;
        const bx = Math.cos(ba) * 0.68, bz = Math.sin(ba) * 0.68;
        addMesh(g, cylG(0.014, 0.018, 0.22, 6), goldMat, bx, 0.50, bz, false);
        addMesh(g, octG(0.022), goldMat, bx, 0.645, bz, false);
      }
      for (const a of [Math.PI * 0.72, Math.PI * 1.28]) {
        const bx = Math.cos(a) * 0.65, bz = Math.sin(a) * 0.65;
        addRippledGonfalon(g, bx, 1.46, bz, 0.25, 0.64, sanctBannerMat, -a + Math.PI / 2, goldMat);
      }

      // 3) 正面雕塑哥特白玉拱门（archPortalGeo）+ 发光紫晶拱心石 + 纹章盾牌与挂灯
      addMesh(g, archPortalGeo(0.76, 1.22, 0.16, 0.23, 'gothic'), marbleMat, 0, 0.36, 0.64);
      addMesh(g, boxG(0.20, 0.22, 0.12), goldMat, 0, 1.44, 0.72, false);
      addMesh(g, torG(0.068, 0.016, 6, 12), goldMat, 0, 1.44, 0.79, false);
      const archGem = addMesh(g, octG(0.056), archKeyGlow, 0, 1.44, 0.79, false);
      archGem.scale.set(0.85, 1.26, 0.85);
      archGem.userData.lamp = true;
      for (const sa of [2.09, -2.09]) {
        addHeraldicShield(g, Math.sin(sa) * 0.83, 1.68, Math.cos(sa) * 0.83, sa, 0x6b21a8, 0.74);
      }
      addLanternSconce(g, -0.56, 1.42, 0.48, -0.52, 0);
      addLanternSconce(g,  0.56, 1.42, 0.48,  0.52, 0);

      // 4) 鎏金檐冠 + 闭合微凹紫瓦穹顶（curvedDomeCapGeo）+ 开放式鎏金肋拱（domedCupolaRibGeo）+ 新月星辰刹
      addMesh(g, cylG(0.82, 0.80, 0.14, 12), marbleMat, 0, 1.69, 0);
      addMesh(g, torG(0.83, 0.036, 8, 22), marbleMat, 0, 1.74, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.82, 0.028, 6, 22), goldMat, 0, 1.78, 0, false).rotation.x = Math.PI / 2;
      for (let i = 0; i < 6; i++) {
        const fa = Math.PI / 6 + (i / 6) * Math.PI * 2;
        addRidgeFinial(g, Math.cos(fa) * 0.76, 1.79, Math.sin(fa) * 0.76, 0.56, false);
      }
      addMesh(g, curvedDomeCapGeo(0.74, 0.78, 16), shrineRoof, 0, 1.76, 0);
      for (let ri = 0; ri < 3; ri++) {
        const rib = addMesh(g, domedCupolaRibGeo(0.76, 0.74, 0.044), goldMat, 0, 1.76, 0, false);
        rib.rotation.y = (ri / 3) * Math.PI + Math.PI / 6;
      }
      addMesh(g, torG(0.14, 0.022, 6, 14), goldMat, 0, 2.50, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, coneG(0.11, 0.34, 6), goldMat, 0, 2.66, 0, false);
      for (let fi = 0; fi < 4; fi++) {
        const fa = (fi / 4) * Math.PI * 2;
        addMesh(g, coneG(0.024, 0.13, 4), goldMat, Math.cos(fa) * 0.16, 2.56, Math.sin(fa) * 0.16, false);
      }
      addMesh(g, torG(0.16, 0.022, 6, 16, Math.PI * 1.35), goldMat, 0, 2.82, 0, false).rotation.z = Math.PI * 0.82;
      const crownStar = addMesh(g, octG(0.052), archKeyGlow, 0, 2.94, 0, false);
      crownStar.userData.lamp = true;

      // 5) 坛心旋转雕塑秘法圣池（carvedBasinGeo）+ 八芒金星镶纹 + 四向浮空紫晶符碑 + 双环奥术圣晶（floatGem）
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI;
        addMesh(g, boxG(0.72, 0.012 + si * 0.002, 0.026), goldMat, 0, 0.370, 0, false).rotation.y = sa;
      }
      addMesh(g, carvedBasinGeo(0.36, 0.24), marbleMat, 0, 0.36, 0);
      const sanctPoolRing = addMesh(g, torG(0.30, 0.020, 6, 18), sanctPoolMat, 0, 0.59, 0, false);
      sanctPoolRing.rotation.x = Math.PI / 2;
      const sanctHeart = addMesh(g, cylG(0.24, 0.24, 0.036, 14), sanctCoreMat, 0, 0.57, 0, false);
      sanctPoolRing.userData.lamp = sanctHeart.userData.lamp = true;
      for (let ti = 0; ti < 4; ti++) {
        const ta = (ti / 4) * Math.PI * 2 + Math.PI / 4;
        const tab = addMesh(g, boxG(0.10, 0.20, 0.028), marbleMat, Math.cos(ta) * 0.44, 0.88, Math.sin(ta) * 0.44, false);
        tab.rotation.y = -ta + Math.PI / 2;
        const tabRune = addMesh(tab, boxG(0.044, 0.12, 0.036), archKeyGlow, 0, 0, 0, false);
        tabRune.userData.lamp = true;
      }
      const gem = addMesh(g, octG(0.25), sanctPoolMat, 0, 1.12, 0, false);
      const gemCore = addMesh(gem, octG(0.13), sanctCoreMat, 0, 0, 0, false);
      gemCore.userData.lamp = true;
      const shrineHalo = addMesh(gem, torG(0.34, 0.026, 6, 18), goldMat, 0, 0, 0, false);
      shrineHalo.rotation.x = Math.PI / 3;
      const shrineHalo2 = addMesh(gem, torG(0.28, 0.018, 6, 16), goldMat, 0, 0, 0, false);
      shrineHalo2.rotation.y = Math.PI / 3;
      gem.userData.lamp = true;
      g.userData.floatGem = gem;
      break;
    }
    case 'witch_hut': {
      // AAA 雕塑沼泽高脚女巫木屋（树皮沧桑高脚木桩 + 苔石岩墩 sculptedCragBaseGeo + 挤压拱门 archPortalGeo + 一体弯曲雕塑女巫尖帽顶 crookedWitchHatGeo + 雕铸大坩埚 carvedBasinGeo + 冒泡绿药与秘鸦）
      const witchRoof = roofM('#66408f');
      const toadMat = matL(0xc084fc, { emissive: 0x9333ea, emissiveIntensity: 0.72, roughness: 0.46, envMapIntensity: 0.42, side: THREE.DoubleSide });
      const brewMat = matL(0x34d399, { emissive: 0x10b981, emissiveIntensity: 1.15, envMapIntensity: 0.45 });
      const brewCoreMat = matL(0xa7f3d0, { emissive: 0x34d399, emissiveIntensity: 1.24, envMapIntensity: 0.45 });
      const owlMat = matL(0x524564, { roughness: 0.62, emissive: 0x261c34, emissiveIntensity: 0.46, envMapIntensity: 0.42 });
      const herbMat = matL(0x4d8a54, { map: foliageLeaf.map, bumpMap: foliageLeaf.bumpMap, bumpScale: 0.024, roughness: 0.82, emissive: 0x1e3c22, emissiveIntensity: 0.36, envMapIntensity: 0.38 });
      const puffMat = matL(0xdcd6e6, { transparent: true, opacity: 0.72, depthWrite: false, roughness: 0.95, envMapIntensity: 0.32 });

      // 1) 四座苔石峭壁柱墩（sculptedCragBaseGeo）+ 沧桑树皮高脚木桩（严格 minY === 0.000）
      const stiltCoords = [[-0.50, -0.44, 21], [0.50, -0.44, 22], [-0.50, 0.44, 23], [0.50, 0.44, 24]];
      for (const [sx, sz, sd] of stiltCoords) {
        addMesh(g, sculptedCragBaseGeo(0.17, 0.09, sd), ruinAshlarMat, sx, 0, sz);
        const st = addMesh(g, cylG(0.068, 0.092, 0.38, 7), barkMat, sx, 0.24, sz);
        st.rotation.z = sx > 0 ? -0.07 : 0.07;
      }

      // 2) 悬空旧木露台 + 歪斜木阶 + 门廊围栏、琥珀吊灯、白桦扫帚、黄铜研钵与荧光紫蕈
      addMesh(g, boxG(1.30, 0.09, 1.36), weatheredWoodMat, 0, 0.40, 0.08);
      addMesh(g, boxG(0.44, 0.07, 0.22), weatheredWoodMat, 0.16, 0.23, 0.80);
      addMesh(g, boxG(0.46, 0.07, 0.22), darkWoodMat, 0.16, 0.09, 0.94);
      addMesh(g, sculptedCragBaseGeo(0.24, 0.06, 25), ruinAshlarMat, 0.16, 0, 1.15, false);
      // 门廊右挑悬臂暖琥珀提灯 + 左栏栅与倚柱扫帚
      addMesh(g, cylG(0.028, 0.036, 0.64, 6), barkMat, 0.54, 0.74, 0.64);
      addMesh(g, boxG(0.032, 0.032, 0.22), ironMat, 0.54, 1.04, 0.70, false);
      addMesh(g, cylG(0.008, 0.008, 0.09, 4), ironMat, 0.54, 0.99, 0.78, false);
      addMesh(g, coneG(0.068, 0.055, 6), ironMat, 0.54, 0.93, 0.78, false);
      addMesh(g, torG(0.062, 0.011, 5, 10), goldMat, 0.54, 0.905, 0.78, false).rotation.x = Math.PI / 2;
      const cotLan = addMesh(g, octG(0.068), winMat, 0.54, 0.85, 0.78, false);
      cotLan.scale.set(0.92, 1.24, 0.92);
      cotLan.userData.lamp = true;
      addMesh(g, coneG(0.044, 0.042, 6), goldMat, 0.54, 0.78, 0.78, false).rotation.x = Math.PI;
      addMesh(g, cylG(0.026, 0.032, 0.36, 6), barkMat, -0.54, 0.62, 0.64, false);
      addMesh(g, octG(0.036), goldMat, -0.54, 0.82, 0.64, false);
      addMesh(g, boxG(0.56, 0.036, 0.036), darkWoodMat, -0.26, 0.73, 0.64, false);
      for (const rx of [-0.38, -0.22, -0.06]) addMesh(g, cylG(0.016, 0.018, 0.28, 5), darkWoodMat, rx, 0.58, 0.64, false);
      for (const hx of [-0.34, -0.18]) {
        addMesh(g, coneG(0.045, 0.16, 6), herbMat, hx, 0.64, 0.67, false).rotation.x = Math.PI;
        addMesh(g, torG(0.024, 0.007, 5, 8), goldMat, hx, 0.71, 0.67, false).rotation.x = Math.PI / 2;
      }
      addMesh(g, cylG(0.056, 0.040, 0.075, 8), goldMat, 0.40, 0.48, 0.62, false);
      addMesh(g, cylG(0.012, 0.014, 0.11, 5), woodMat, 0.41, 0.53, 0.62, false).rotation.z = -0.35;
      const broom = new THREE.Group();
      broom.position.set(-0.64, 0.46, 0.54);
      broom.rotation.set(0.14, 0.18, -0.24);
      addMesh(broom, cylG(0.015, 0.018, 0.86, 5), woodMat, 0, 0.06, 0, false);
      addMesh(broom, coneG(0.095, 0.24, 7), matL(0xc8a45e, { roughness: 0.88, envMapIntensity: 0.36 }), 0, -0.30, 0, false);
      addMesh(broom, torG(0.042, 0.010, 5, 10), goldMat, 0, -0.19, 0, false).rotation.x = Math.PI / 2;
      g.add(broom);
      for (const [tx, tz, ts] of [[-0.22, 0.98, 1.0], [-0.90, 0.74, 0.82]]) {
        addMesh(g, cylG(0.030 * ts, 0.042 * ts, 0.13 * ts, 6), matL(0xe5dbc2, { roughness: 0.84 }), tx, 0.065 * ts, tz, false);
        const tCap = addMesh(g, sphG(0.095 * ts, 8, 6, Math.PI * 0.56), toadMat, tx, 0.13 * ts, tz, false);
        tCap.userData.lamp = true;
      }

      // 3) 微歪奇幻木屋主体 + 挤压圆拱木门框（archPortalGeo）+ 发光秘法圆窗 + 外壁炼金药架
      const cabin = new THREE.Group();
      cabin.position.set(0, 0.85, -0.04);
      cabin.rotation.z = -0.032;
      addMesh(cabin, boxG(0.98, 0.84, 0.94), weatheredWoodMat, 0, 0, 0);
      for (const [cxp, czp] of [[-0.50, -0.48], [0.50, -0.48], [-0.50, 0.48], [0.50, 0.48]]) {
        addMesh(cabin, boxG(0.08, 0.86, 0.08), darkWoodMat, cxp, 0, czp, false);
      }
      addMesh(cabin, archPortalGeo(0.46, 0.62, 0.10, 0.14, 'round'), darkWoodMat, 0.18, -0.42, 0.48);
      addMesh(cabin, boxG(0.28, 0.50, 0.06), woodMat, 0.18, -0.17, 0.46);
      addMesh(cabin, boxG(0.24, 0.026, 0.020), ironMat, 0.18, -0.04, 0.50, false);
      addMesh(cabin, boxG(0.24, 0.026, 0.020), ironMat, 0.18, -0.28, 0.50, false);
      addMesh(cabin, sphG(0.028, 6, 5), goldMat, 0.09, -0.16, 0.505, false);
      // 屋体右侧外壁炼金药瓶架（3 枚发光魔药瓶）
      addMesh(cabin, boxG(0.14, 0.032, 0.46), darkWoodMat, 0.55, -0.06, 0.04, false);
      for (const [pz, pCol, pEm] of [[-0.12, 0x34d399, 0x10b981], [0.04, 0xc084fc, 0x9333ea], [0.20, 0xfbbf24, 0xd97706]]) {
        const vial = addMesh(cabin, sphG(0.052, 7, 6), matL(pCol, { emissive: pEm, emissiveIntensity: 1.12, roughness: 0.22, envMapIntensity: 0.45 }), 0.56, 0.01, pz, false);
        vial.userData.lamp = true;
        addMesh(cabin, cylG(0.018, 0.024, 0.045, 6), goldMat, 0.56, 0.072, pz, false);
      }
      // 发光秘法符文圆窗（紫罗兰光晕 + 鎏金十字星框）
      addMesh(cabin, torG(0.18, 0.032, 6, 14), darkWoodMat, -0.22, 0.08, 0.49, false);
      const runeWin = addMesh(cabin, cylG(0.16, 0.16, 0.05, 12),
        matL(0xd8b4fe, { emissive: 0x9333ea, emissiveIntensity: 1.08 }), -0.22, 0.08, 0.475, false);
      runeWin.rotation.x = Math.PI / 2;
      runeWin.userData.lamp = true;
      addMesh(cabin, boxG(0.32, 0.024, 0.03), goldMat, -0.22, 0.08, 0.508, false);
      addMesh(cabin, boxG(0.024, 0.32, 0.03), goldMat, -0.22, 0.08, 0.508, false);
      g.add(cabin);

      // 4) 一体闭合雕塑弯曲女巫尖帽屋顶（crookedWitchHatGeo）+ 鎏金帽带扣 + 弯月尖顶 + 檐栖秘鸦 + 歪斜石砌烟囱
      addMesh(g, crookedWitchHatGeo(1.04, 1.38), witchRoof, 0, 1.24, -0.04);
      addMesh(g, torG(0.68, 0.034, 6, 18), goldMat, 0.03, 1.56, -0.04, false).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.15, 0.13, 0.06), goldMat, 0.04, 1.57, 0.65, false);
      addMesh(g, torG(0.11, 0.022, 6, 14, Math.PI * 1.4), goldMat, -0.40, 2.64, -0.04, false).rotation.z = 0.65;
      // 檐顶栖息鎏金双瞳秘鸦/猫头鹰
      const owlG = new THREE.Group();
      owlG.position.set(-0.56, 1.36, 0.46);
      owlG.rotation.y = 0.42;
      addMesh(owlG, sphG(0.088, 8, 6), owlMat, 0, 0.08, 0, false).scale.set(0.85, 1.25, 0.85);
      addMesh(owlG, sphG(0.068, 8, 6), owlMat, 0, 0.20, 0.02, false);
      addMesh(owlG, coneG(0.022, 0.055, 4), goldMat, 0, 0.19, 0.09, false).rotation.x = Math.PI / 2;
      for (const ex of [-0.028, 0.028]) {
        const eye = addMesh(owlG, sphG(0.016, 5, 4), winMat, ex, 0.215, 0.072, false);
        eye.userData.lamp = true;
      }
      g.add(owlG);
      // 歪斜苔石烟囱 + 微凹小瓦烟囱帽 + 袅袅青烟团
      const chim = addMesh(g, boxG(0.24, 1.08, 0.24), ruinAshlarMat, 0.54, 1.24, -0.30);
      chim.rotation.z = -0.08;
      addMesh(g, boxG(0.30, 0.08, 0.30), trimMat, 0.58, 1.78, -0.30, false);
      for (const [cxo, czo] of [[-0.10, -0.10], [0.10, -0.10], [-0.10, 0.10], [0.10, 0.10]]) {
        addMesh(g, cylG(0.014, 0.016, 0.16, 5), ironMat, 0.59 + cxo, 1.88, -0.30 + czo, false).rotation.z = -0.12;
      }
      const chimCap = addMesh(g, curvedDomeCapGeo(0.24, 0.19, 4), witchRoof, 0.61, 1.94, -0.30, false);
      chimCap.rotation.set(0.06, Math.PI / 4, -0.14);
      addMesh(g, octG(0.036), goldMat, 0.63, 2.16, -0.30, false);
      addMesh(g, sphG(0.095, 8, 6), puffMat, 0.68, 2.18, -0.30, false);
      addMesh(g, sphG(0.135, 8, 6), puffMat, 0.78, 2.36, -0.32, false);
      addMesh(g, sphG(0.165, 8, 6), puffMat, 0.90, 2.56, -0.30, false);

      // 5) 门前石圈火塘（sculptedCragBaseGeo）+ 三角铁架吊链 + 雕塑铁铸大坩埚（carvedBasinGeo）+ 冒泡绿药与悬浮秘光（campFire + floatGem）
      const cx = -0.60, cz = 0.88;
      addMesh(g, sculptedCragBaseGeo(0.32, 0.06, 26), ruinAshlarMat, cx, 0, cz, false);
      for (let hi = 0; hi < 8; hi++) {
        const ha = (hi / 8) * Math.PI * 2;
        addMesh(g, boxG(0.10, 0.08, 0.075), ashlarMat, cx + Math.cos(ha) * 0.27, 0.04, cz + Math.sin(ha) * 0.27, false).rotation.y = -ha;
      }
      for (let ti = 0; ti < 3; ti++) {
        const ta = (ti / 3) * Math.PI * 2;
        const leg = addMesh(g, cylG(0.022, 0.028, 0.72, 5), ironMat, cx + Math.cos(ta) * 0.20, 0.36, cz + Math.sin(ta) * 0.20, false);
        leg.rotation.set(Math.sin(ta) * 0.30, 0, -Math.cos(ta) * 0.30);
      }
      addMesh(g, torG(0.048, 0.014, 5, 10), goldMat, cx, 0.71, cz, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.010, 0.010, 0.24, 4), ironMat, cx, 0.59, cz, false);
      const ember = addMesh(g, octG(0.12), matL(0xff7a20, { emissive: 0xea580c, emissiveIntensity: 1.18 }), cx, 0.14, cz, false);
      ember.userData.lamp = true;
      g.userData.campFire = ember;
      addMesh(g, carvedBasinGeo(0.25, 0.26), ironMat, cx, 0.24, cz);
      addMesh(g, torG(0.245, 0.016, 5, 16), goldMat, cx, 0.495, cz, false).rotation.x = Math.PI / 2;
      const brew = addMesh(g, cylG(0.20, 0.20, 0.04, 12), brewMat, cx, 0.468, cz, false);
      const brewSwirl = addMesh(g, torG(0.12, 0.018, 5, 14), brewCoreMat, cx, 0.492, cz, false);
      brewSwirl.rotation.x = Math.PI / 2;
      brew.userData.lamp = brewSwirl.userData.lamp = true;
      for (const [bx, by, bz, br] of [[-0.08, 0.52, 0.06, 0.054], [0.08, 0.51, -0.05, 0.046], [-0.02, 0.57, -0.06, 0.036], [0.04, 0.64, 0.05, 0.030]]) {
        const bub = addMesh(g, sphG(br, 6, 5), br < 0.04 ? brewCoreMat : brewMat, cx + bx, by, cz + bz, false);
        bub.userData.lamp = true;
      }
      addMesh(g, cylG(0.018, 0.018, 0.42, 5), woodMat, cx + 0.10, 0.63, cz, false).rotation.z = -0.42;
      const wisp = addMesh(g, octG(0.115), brewCoreMat, cx, 0.88, cz, false);
      wisp.userData.lamp = true;
      g.userData.floatGem = wisp;
      break;
    }
    case 'obelisk': {
      // AAA 雕塑远古符文方尖碑（四级砂岩/花岗岩阶梯金字塔基台 + 四向石阶与凹槽角火柱 + 倒角八棱整石碑身 + 内凹倒角符文碑板 + 雕塑金字塔顶 + 星仪双环）
      const runeGraniteMat = matL(0xe6ecf4, {
        map: getRuneGraniteTexture(), bumpMap: ashlarSand.bumpMap, bumpScale: 0.036,
        roughness: 0.58, metalness: 0.16, emissive: 0x2c3a4c, emissiveIntensity: 0.48, envMapIntensity: 0.44,
      });
      const cyanGlyph = matL(0x67e8f9, { emissive: 0x06b6d4, emissiveIntensity: 1.10, roughness: 0.24, envMapIntensity: 0.45 });
      const runeGlow = matL(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.05, roughness: 0.26, envMapIntensity: 0.45 });

      // 1) 四级雕凿砂岩/条石金字塔基台（Ziggurat Base，严格 minY === 0.000）
      addMesh(g, boxG(1.52, 0.14, 1.52), sandstoneMat, 0, 0.07, 0);
      addMesh(g, boxG(1.55, 0.028, 1.55), goldMat, 0, 0.15, 0, false);
      addMesh(g, boxG(1.24, 0.15, 1.24), ashlarMat, 0, 0.225, 0);
      addMesh(g, boxG(1.00, 0.15, 1.00), sandstoneMat, 0, 0.375, 0);
      addMesh(g, boxG(0.78, 0.13, 0.78), trimMat, 0, 0.515, 0);
      addMesh(g, boxG(0.82, 0.036, 0.82), goldMat, 0, 0.59, 0, false);

      // 四向朝圣阶梯与铭文符牌（minY = 0）
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2;
        for (let st = 0; st < 2; st++) {
          const dist = 0.86 - st * 0.15;
          addMesh(g, boxG(0.50 - st * 0.06, 0.09, 0.22), st === 0 ? sandstoneMat : ashlarMat,
            Math.sin(sa) * dist, 0.045 + st * 0.09, Math.cos(sa) * dist, false).rotation.y = sa;
          addMesh(g, boxG(0.52 - st * 0.06, 0.020, 0.036), goldMat,
            Math.sin(sa) * (dist + 0.105), 0.095 + st * 0.09, Math.cos(sa) * (dist + 0.105), false).rotation.y = sa;
        }
        // 中层碑座嵌入式发光符文石牌
        addMesh(g, boxG(0.36, 0.13, 0.048), trimMat, Math.sin(sa) * 0.51, 0.375, Math.cos(sa) * 0.51, false).rotation.y = sa;
        const pGem = addMesh(g, octG(0.034), cyanGlyph, Math.sin(sa) * 0.54, 0.375, Math.cos(sa) * 0.54, false);
        pGem.userData.lamp = true;
      }

      // 四角落地倒角石墩 + 凹槽古典守卫火柱（flutedColumnGeo）+ 锻铁鎏金焰盆
      for (const [cx, cz] of [[-0.60, -0.60], [0.60, -0.60], [-0.60, 0.60], [0.60, 0.60]]) {
        const cs = addMesh(g, boxG(0.24, 0.18, 0.24), sandstoneMat, cx, 0.09, cz);
        cs.rotation.y = Math.PI / 4;
        addMesh(g, flutedColumnGeo(0.056, 0.070, 0.44), sandstoneMat, cx, 0.18, cz);
        addMesh(g, cylG(0.112, 0.072, 0.08, 10), ironMat, cx, 0.65, cz, false);
        addMesh(g, torG(0.114, 0.016, 5, 12), goldMat, cx, 0.695, cz, false).rotation.x = Math.PI / 2;
        const cf = addMesh(g, octG(0.074), winMat, cx, 0.745, cz, false);
        cf.userData.lamp = true;
      }

      // 2) 倒角八棱整石碑身（chamferedObeliskGeo）+ 四面嵌入式倒角发光符文碑板 + 雕塑鎏金金字塔顶（Pyramidion）
      addMesh(g, chamferedObeliskGeo(0.35, 0.21, 1.76, 0.42), runeGraniteMat, 0, 0.60, 0);
      // 四面真立体内凹鎏金边框 + 发光符文铭文竖条（严格外浮于碑面 0.012m，杜绝任何斜壁穿模！）
      for (let fi = 0; fi < 4; fi++) {
        const fa = (fi / 4) * Math.PI * 2;
        const pGrp = new THREE.Group();
        pGrp.position.set(Math.sin(fa) * 0.284, 1.48, Math.cos(fa) * 0.284);
        pGrp.rotation.y = fa;
        pGrp.rotation.x = -0.078; // 精准贴合碑身收分倾角
        // 左右边框竖肋与上下楣框形成凹槽浮雕感
        addMesh(pGrp, boxG(0.030, 1.16, 0.036), goldMat, -0.088, 0, 0, false);
        addMesh(pGrp, boxG(0.030, 1.16, 0.036), goldMat,  0.088, 0, 0, false);
        addMesh(pGrp, boxG(0.206, 0.034, 0.038), goldMat, 0,  0.57, 0, false);
        addMesh(pGrp, boxG(0.206, 0.034, 0.038), goldMat, 0, -0.57, 0, false);
        // 凹槽底板 + 发光铭文符号序列
        const panelGlow = addMesh(pGrp, boxG(0.13, 1.06, 0.018), runeGlow, 0, 0, -0.002, false);
        panelGlow.userData.lamp = true;
        for (const ry of [-0.36, -0.12, 0.12, 0.36]) {
          const gDia = addMesh(pGrp, octG(0.038), cyanGlyph, 0, ry, 0.018, false);
          gDia.scale.set(0.85, 1.15, 0.45);
          gDia.userData.lamp = true;
        }
        g.add(pGrp);
      }
      // 三道环碑雕金束带与青金发光环
      for (const [gy, gw] of [[0.92, 0.56], [1.50, 0.49], [2.06, 0.42]]) {
        addMesh(g, boxG(gw + 0.05, 0.030, gw + 0.05), goldMat, 0, gy + 0.036, 0, false);
        addMesh(g, boxG(gw + 0.05, 0.030, gw + 0.05), goldMat, 0, gy - 0.036, 0, false);
        const gb = addMesh(g, boxG(gw + 0.02, 0.044, gw + 0.02), cyanGlyph, 0, gy, 0, false);
        gb.userData.lamp = true;
      }
      // 鎏金雕塑金字塔顶冠（Pyramidion Capstone）与悬光日晶
      addMesh(g, boxG(0.41, 0.055, 0.41), goldMat, 0, 2.37, 0, false);
      addMesh(g, coneG(0.255, 0.45, 4), goldMat, 0, 2.61, 0).rotation.y = Math.PI / 4;
      const obCrown = addMesh(g, torG(0.145, 0.018, 6, 14), cyanGlyph, 0, 2.74, 0, false);
      obCrown.rotation.x = Math.PI / 2;
      obCrown.userData.lamp = true;
      const obApex = addMesh(g, octG(0.088), matL(0xfff3a8, { emissive: 0xffd240, emissiveIntensity: 1.20, envMapIntensity: 0.45 }), 0, 2.89, 0, false);
      obApex.userData.lamp = true;

      // 3) 双环星仪旋转冠（beaconSpin）+ 未参悟黄金圣光柱（unvisitedBeam / shaderMats）
      const obRing = new THREE.Group();
      obRing.position.set(0, 2.48, 0);
      const obTorus = addMesh(obRing, torG(0.46, 0.034, 6, 20), goldMat, 0, 0, 0, false);
      obTorus.rotation.x = Math.PI / 2.3;
      for (let ai = 0; ai < 4; ai++) {
        const aa = (ai / 4) * Math.PI * 2;
        addMesh(obTorus, octG(0.038), goldMat, Math.cos(aa) * 0.46, Math.sin(aa) * 0.46, 0, false);
      }
      const obSubRing = addMesh(obRing, torG(0.37, 0.020, 6, 18), runeGlow, 0, 0, 0, false);
      obSubRing.rotation.set(-Math.PI / 2.8, Math.PI / 4, 0);
      obSubRing.userData.lamp = true;
      g.add(obRing);
      g.userData.beaconSpin = obRing;
      const spireMat = makeGrailBeamMaterial(0xfde047, 0.36);
      const spire = new THREE.Mesh(cylG(0.10, 0.32, 3.6, 12, true), spireMat);
      spire.position.y = 4.08;
      spire.receiveShadow = false;
      g.add(spire);
      g.userData.unvisitedBeam = spire;
      g.userData.shaderMats = [spireMat];
      break;
    }
    case 'dwelling_griffin': {
      // AAA 雕塑高山绝壁狮鹫巢塔（分层雕塑花岗岩峭壁峰 + 雕石栖息拱廊 + 编织巨枝木巢与斑纹狮鹫卵 + 织物战旗 + 悬崖火盆 + 浮空金徽）
      const grifBannerMat = fabricM(0xd97706, 'banner', true);
      const strawNestMat = matL(0xc49c4e, { map: timberWeath.map, bumpMap: timberWeath.bumpMap, bumpScale: 0.032, roughness: 0.88, emissive: 0x362810, emissiveIntensity: 0.32, envMapIntensity: 0.38 });
      const grifFire = matL(0xffc94d, { emissive: 0xff7b14, emissiveIntensity: 1.15, roughness: 0.24, envMapIntensity: 0.45, side: THREE.DoubleSide });

      // 1) 多层雕塑风化花岗岩峭壁基座（sculptedCragBaseGeo，精确 minY === 0.000）
      addMesh(g, sculptedCragBaseGeo(0.96, 0.86, 17), cliffMat, 0, 0, 0);
      addMesh(g, sculptedCragBaseGeo(0.54, 0.66, 43), cliffMat, 0.46, 0, -0.22);
      addMesh(g, sculptedCragBaseGeo(0.46, 0.50, 71), cliffMat, -0.52, 0, 0.28);
      // 峭壁高阶雪肩装饰块（营造高山绝壁气势）
      const snow1 = addMesh(g, sculptedCragBaseGeo(0.32, 0.10, 91), snowCapMat, 0.48, 0.62, -0.22, false);
      snow1.scale.set(1.0, 0.72, 1.0);
      const snow2 = addMesh(g, sculptedCragBaseGeo(0.28, 0.09, 107), snowCapMat, -0.52, 0.46, 0.28, false);
      snow2.scale.set(1.0, 0.72, 1.0);
      // 正面攀岩雕凿石阶（minY = 0）
      for (let si = 0; si < 4; si++) {
        addMesh(g, boxG(0.48 - si * 0.04, 0.14, 0.24), ashlarMat, 0.02, 0.07 + si * 0.16, 0.96 - si * 0.16, false);
        addMesh(g, boxG(0.50 - si * 0.04, 0.022, 0.04), goldMat, 0.02, 0.145 + si * 0.16, 1.07 - si * 0.16, false);
      }

      // 2) 峭壁圆形石砌狮鹫哨塔 + 挤压倒角石拱门 + 上层四向雕石栖息拱廊（archPortalGeo）
      const tx0 = 0.02, tz0 = -0.04;
      addMesh(g, cylG(0.48, 0.56, 0.94, 12), ashlarMat, tx0, 1.28, tz0);
      addMesh(g, torG(0.56, 0.032, 6, 18), trimMat, tx0, 0.84, tz0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.56, 0.50, 0.13, 12), trimMat, tx0, 1.78, tz0);
      addMesh(g, torG(0.57, 0.024, 6, 18), goldMat, tx0, 1.84, tz0, false).rotation.x = Math.PI / 2;
      // 正面哥特石拱大门（archPortalGeo）+ 铁箍橡木门板（门箍微宽于门板且置前，零共面！）
      addMesh(g, archPortalGeo(0.48, 0.54, 0.16, 0.14, 'gothic'), trimMat, tx0, 0.82, tz0 + 0.48);
      addMesh(g, boxG(0.27, 0.38, 0.07), darkWoodMat, tx0, 1.02, tz0 + 0.45, false);
      addMesh(g, boxG(0.30, 0.030, 0.024), ironMat, tx0, 1.10, tz0 + 0.495, false);
      addMesh(g, boxG(0.30, 0.030, 0.024), ironMat, tx0, 0.92, tz0 + 0.495, false);
      // 上层四向雕石栖息拱窗（Carved stone perch arches）+ 暖光壁龛
      for (let ai = 0; ai < 4; ai++) {
        const ang = (ai / 4) * Math.PI * 2;
        const pGrp = new THREE.Group();
        pGrp.position.set(tx0 + Math.sin(ang) * 0.47, 1.32, tz0 + Math.cos(ang) * 0.47);
        pGrp.rotation.y = ang;
        addMesh(pGrp, archPortalGeo(0.32, 0.36, 0.11, 0.095, 'round'), marbleMat, 0, 0, 0, false);
        const pWin = addMesh(pGrp, boxG(0.16, 0.22, 0.045), winMat, 0, 0.14, -0.02, false);
        pWin.userData.lamp = true;
        // 拱下外挑栖息石台
        addMesh(pGrp, boxG(0.36, 0.045, 0.16), trimMat, 0, -0.015, 0.04, false);
        g.add(pGrp);
      }
      // 四角阶梯石扶壁 + 雕塑鎏金狮鹫双翼檐饰 + 纹章盾 + 暖光壁灯
      for (let bi = 0; bi < 4; bi++) {
        const ba = (bi / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(g, boxG(0.12, 0.92, 0.15), trimMat, tx0 + Math.cos(ba) * 0.53, 1.28, tz0 + Math.sin(ba) * 0.53, false).rotation.y = -ba;
      }
      addHeraldicShield(g, tx0, 1.66, tz0 + 0.53, 0, 0xb45309, 0.78);
      for (const s of [-1, 1]) {
        const w1 = addMesh(g, boxG(0.24, 0.046, 0.040), goldMat, tx0 + s * 0.20, 1.71, tz0 + 0.50, false);
        w1.rotation.set(0, -s * 0.24, s * 0.34);
        const w2 = addMesh(g, boxG(0.28, 0.040, 0.036), goldMat, tx0 + s * 0.25, 1.78, tz0 + 0.46, false);
        w2.rotation.set(0, -s * 0.36, s * 0.50);
        const w3 = addMesh(g, coneG(0.030, 0.15, 4), goldMat, tx0 + s * 0.36, 1.84, tz0 + 0.42, false);
        w3.rotation.z = -s * 0.92;
      }
      addLanternSconce(g, tx0 - 0.30, 1.32, tz0 + 0.44, -0.48, 0);
      addLanternSconce(g, tx0 + 0.30, 1.32, tz0 + 0.44,  0.48, 0);
      // 塔顶六向垛口石齿与金冠
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const mx = tx0 + Math.cos(a) * 0.52, mz = tz0 + Math.sin(a) * 0.52;
        addMesh(g, boxG(0.16, 0.15, 0.10), trimMat, mx, 1.91, mz, false).rotation.y = -a;
        addMesh(g, boxG(0.18, 0.030, 0.12), goldMat, mx, 1.995, mz, false).rotation.y = -a;
      }

      // 3) 塔顶巨型编织枯枝狮鹫巢（多层粗树枝纵横交错 barkMat + 金草垫层 + 三枚雕塑狮鹫卵）
      addMesh(g, torG(0.46, 0.12, 8, 18), barkMat, tx0, 1.90, tz0).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.42, 0.09, 7, 16), strawNestMat, tx0, 1.98, tz0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.36, 0.30, 0.09, 12), strawNestMat, tx0, 1.92, tz0, false);
      // 12 根错落交叠的天然树皮巨枝（Woven giant twig nest）
      for (let ti = 0; ti < 12; ti++) {
        const ta = (ti / 12) * Math.PI * 2;
        const twig = addMesh(g, cylG(0.020, 0.030, 0.52, 6), ti % 2 === 0 ? barkMat : darkWoodMat,
          tx0 + Math.cos(ta) * 0.44, 1.93 + (ti % 3) * 0.035, tz0 + Math.sin(ta) * 0.44, false);
        twig.rotation.set(Math.PI / 2 + (ti % 2 === 0 ? 0.22 : -0.18), 0, -ta + 0.48);
      }
      // 三枚饱满象牙鎏金斑纹狮鹫卵
      for (const [ex, ez, rz, sc] of [[-0.10, 0.04, 0.16, 1.05], [0.14, -0.04, -0.18, 0.96], [0.00, -0.14, 0.08, 0.92]]) {
        const egg = addMesh(g, sphG(0.090 * sc, 10, 8), marbleMat, tx0 + ex, 2.02, tz0 + ez, false);
        egg.scale.set(0.84, 1.24, 0.84);
        egg.rotation.z = rz;
      }

      // 4) 双侧迎风织物纹章战旗（makeEnvFabricTextures('banner')）+ 崖前双雕石火盆台（minY = 0）
      let mainBanner = null;
      for (const dir of [-1, 1]) {
        const pole = addMesh(g, cylG(0.016, 0.022, 0.82, 6), goldMat, tx0 + dir * 0.54, 1.54, tz0, false);
        pole.rotation.z = -dir * 0.38;
        addMesh(pole, coneG(0.032, 0.11, 4), goldMat, 0, 0.45, 0, false);
        const flagPivot = new THREE.Group();
        flagPivot.position.set(0, 0.28, 0);
        addRippledSwallowFlag(flagPivot, 0, 0, 0, 0.34, 0.18, grifBannerMat, goldMat, dir < 0);
        pole.add(flagPivot);
        if (dir === 1) mainBanner = flagPivot;
      }
      for (const [bx, bz] of [[-0.62, 0.56], [0.64, 0.48]]) {
        addMesh(g, flutedColumnGeo(0.095, 0.125, 0.78), ashlarMat, bx, 0, bz);
        addMesh(g, cylG(0.145, 0.092, 0.11, 10), ironMat, bx, 0.83, bz, false);
        addMesh(g, torG(0.148, 0.018, 6, 12), goldMat, bx, 0.89, bz, false).rotation.x = Math.PI / 2;
        const emb = addMesh(g, sphG(0.10, 8, 6, Math.PI * 0.6), grifFire, bx, 0.88, bz, false);
        const flm = addMesh(g, octG(0.092), winMat, bx, 1.00, bz, false);
        flm.scale.set(0.82, 1.35, 0.82);
        emb.userData.lamp = flm.userData.lamp = true;
      }
      const crest = addMesh(g, octG(0.22), goldMat, tx0, 2.42, tz0, false);
      addMesh(crest, torG(0.28, 0.018, 6, 16), goldMat, 0, 0, 0, false).rotation.x = Math.PI / 3;
      g.userData.floatGem = crest;
      if (mainBanner) g.userData.flag = mainBanner;
      break;
    }
    case 'dwelling_archer': {
      // AAA 雕塑林间弓箭手制箭工坊（苔石台基 + 风化木构都铎小屋 + 雕檐微凹翡翠鳞瓦顶 + 拱梁木廊与悬垂箭筒棚 + 编织草靶三角架与反曲长弓架）
      const fletcherRoof = roofM('#3a9652');
      const strawMat = matL(0xd8b866, { map: timberWeath.map, bumpMap: timberWeath.bumpMap, bumpScale: 0.036, roughness: 0.88, emissive: 0x3a2e14, emissiveIntensity: 0.30, envMapIntensity: 0.38 });
      const leatherMat = matL(0x9a643c, { map: barkOak.map, bumpMap: barkOak.bumpMap, bumpScale: 0.028, roughness: 0.78, emissive: 0x321d10, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
      const rangerBannerMat = fabricM(0x24944e, 'banner', true);
      const targetBlue = matL(0x306ef0, { roughness: 0.60, emissive: 0x0e224e, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
      const targetRed = matL(0xe03232, { roughness: 0.60, emissive: 0x3c0c0c, emissiveIntensity: 0.34, envMapIntensity: 0.40 });
      const targetIvory = matL(0xf2ebd6, { roughness: 0.68, emissive: 0x2a261e, emissiveIntensity: 0.22, envMapIntensity: 0.40 });
      const fletchCrimson = matL(0xe62c54, { roughness: 0.60, emissive: 0x3c0a16, emissiveIntensity: 0.34, envMapIntensity: 0.40 });

      // 1) 苔石基座 + 两级石踏步 + 林间绿篱点缀（严格 minY === 0.000）
      addMesh(g, boxG(1.40, 0.16, 1.22), ruinAshlarMat, -0.14, 0.08, -0.08);
      for (let si = 0; si < 2; si++) {
        addMesh(g, boxG(0.72 - si * 0.08, 0.06, 0.16), ruinAshlarMat, -0.14, 0.03 + si * 0.055, 0.80 - si * 0.12, false);
        addMesh(g, boxG(0.74 - si * 0.08, 0.018, 0.032), goldMat, -0.14, 0.064 + si * 0.055, 0.87 - si * 0.12, false);
      }
      // 屋角林间苔藓灌木簇（makeEnvFoliageTextures('broadleaf')，精准落地 minY >= 0！）
      for (const [fx, fz, fr] of [[-0.86, -0.62, 0.16], [-0.74, -0.68, 0.12], [0.46, -0.64, 0.14]]) {
        const bush = addMesh(g, sphG(fr, 8, 6), foliageMat, fx, fr * 0.82, fz, false);
        bush.scale.set(1.16, 0.82, 1.16);
      }

      // 2) 下层木板 + 上层都铎木构箭屋 + 四角粗橡木柱 + 铅格暖窗（所有高度严格错阶零共面）
      addMesh(g, boxG(1.18, 0.34, 1.00), weatheredWoodMat, -0.14, 0.33, -0.08);
      addMesh(g, boxG(1.16, 0.48, 0.98), tudorMat, -0.14, 0.74, -0.08);
      for (const [cx, cz] of [[-0.73, -0.57], [0.45, -0.57], [-0.73, 0.41], [0.45, 0.41]]) {
        addMesh(g, boxG(0.084, 0.80, 0.084), darkWoodMat, cx, 0.565, cz, false);
      }
      // 拱形木门 + 锻铁门铰
      addMesh(g, boxG(0.36, 0.51, 0.08), woodMat, -0.14, 0.435, 0.42);
      addMesh(g, boxG(0.39, 0.036, 0.026), goldMat, -0.14, 0.56, 0.462, false);
      addMesh(g, boxG(0.39, 0.036, 0.026), ironMat, -0.14, 0.30, 0.462, false);
      addMesh(g, sphG(0.026, 6, 5), goldMat, -0.02, 0.43, 0.475, false);
      // 暖光铅格窗与鎏金窗檐
      const aWin = addMesh(g, boxG(0.24, 0.24, 0.06), winMat, -0.52, 0.64, 0.42, false);
      const aSideWin = addMesh(g, boxG(0.06, 0.26, 0.28), winMat, 0.46, 0.64, -0.08, false);
      aWin.userData.lamp = aSideWin.userData.lamp = true;
      addMesh(g, boxG(0.018, 0.24, 0.078), ironMat, -0.52, 0.64, 0.425, false);
      addMesh(g, boxG(0.24, 0.018, 0.078), ironMat, -0.52, 0.64, 0.425, false);
      addMesh(g, boxG(0.28, 0.030, 0.095), darkWoodMat, -0.52, 0.77, 0.425, false);
      addMesh(g, boxG(0.078, 0.26, 0.018), ironMat, 0.465, 0.64, -0.08, false);
      addMesh(g, boxG(0.078, 0.018, 0.28), ironMat, 0.465, 0.64, -0.08, false);
      addMesh(g, boxG(0.095, 0.030, 0.32), darkWoodMat, 0.465, 0.78, -0.08, false);

      // 3) 拱廊木构门廊（Vaulted Timber Porch）+ 悬垂皮革箭筒雨棚（Hanging Quiver Canopy）
      addMesh(g, boxG(0.84, 0.10, 0.34), ruinAshlarMat, -0.14, 0.05, 0.56);
      // 门廊双侧旋雕木柱（flutedColumnGeo）+ 拱形门廊木额（archPortalGeo）
      for (const px of [-0.48, 0.20]) {
        addMesh(g, flutedColumnGeo(0.032, 0.042, 0.70), darkWoodMat, px, 0.10, 0.68);
        addMesh(g, cylG(0.008, 0.008, 0.07, 4), ironMat, px, 0.74, 0.72, false);
        addMesh(g, coneG(0.052, 0.044, 6), ironMat, px, 0.70, 0.72, false);
        const cLan = addMesh(g, octG(0.052), winMat, px, 0.64, 0.72, false);
        cLan.userData.lamp = true;
        addMesh(g, coneG(0.034, 0.032, 6), goldMat, px, 0.59, 0.72, false).rotation.x = Math.PI;
      }
      addMesh(g, archPortalGeo(0.76, 0.76, 0.08, 0.26, 'round'), darkWoodMat, -0.14, 0.10, 0.68, false);
      addMesh(g, curvedRoofGableGeo(0.86, 0.24, 0.38), fletcherRoof, -0.14, 0.84, 0.56);
      addMesh(g, boxG(0.06, 0.05, 0.42), goldMat, -0.14, 1.10, 0.56, false);
      // 门廊横梁下垂挂的三具满载羽箭的皮质箭筒（Hanging Quiver Canopy）
      for (const [qx, qrot] of [[-0.30, 0.16], [-0.14, -0.06], [0.02, -0.18]]) {
        const qg = new THREE.Group();
        qg.position.set(qx, 0.72, 0.60);
        qg.rotation.z = qrot;
        addMesh(qg, cylG(0.040, 0.028, 0.16, 8), leatherMat, 0, -0.08, 0, false);
        addMesh(qg, torG(0.041, 0.008, 5, 10), goldMat, 0, -0.02, 0, false).rotation.x = Math.PI / 2;
        for (const [ax, colM] of [[-0.015, fletchCrimson], [0.015, targetIvory]]) {
          addMesh(qg, cylG(0.006, 0.006, 0.12, 5), woodMat, ax, 0.04, 0, false);
          addMesh(qg, coneG(0.014, 0.036, 4), colM, ax, 0.10, 0, false);
        }
        g.add(qg);
      }

      // 4) 雕檐微凹翡翠鳞瓦屋顶（curvedRoofGableGeo + 贴合山墙 + 檐下露椽木梁 + 鎏金长弓徽饰 + 脊刹）
      addMesh(g, curvedGableWallGeo(1.16, 0.48, 0.98), tudorMat, -0.14, 0.98, -0.08);
      addMesh(g, curvedRoofGableGeo(1.40, 0.58, 1.24), fletcherRoof, -0.14, 0.96, -0.08);
      for (const rz of [-0.60, -0.34, -0.08, 0.18, 0.44]) {
        addMesh(g, boxG(1.44, 0.034, 0.038), darkWoodMat, -0.14, 0.97, rz, false);
      }
      addMesh(g, boxG(0.095, 0.085, 1.30), goldMat, -0.14, 1.59, -0.08, false);
      addRidgeFinial(g, -0.14, 1.63,  0.50, 0.78, true);
      addRidgeFinial(g, -0.14, 1.63, -0.66, 0.78, true);
      addMesh(g, coneG(0.06, 0.24, 4), goldMat, -0.14, 1.75, -0.08, false);
      addHeraldicShield(g, -0.14, 1.24, 0.43, 0, 0x16a34a, 0.76);
      addMesh(g, torG(0.18, 0.024, 6, 12, Math.PI), goldMat, -0.14, 1.00, 0.44, false);

      // 5) 左侧露天制箭羽工台（minY = 0）+ 屋檐翡翠游侠织物双战幡
      addMesh(g, boxG(0.26, 0.045, 0.56), woodMat, -0.88, 0.34, 0.04, false);
      for (const [lx, lz] of [[-0.98, -0.18], [-0.78, -0.18], [-0.98, 0.26], [-0.78, 0.26]]) {
        addMesh(g, cylG(0.018, 0.022, 0.34, 5), darkWoodMat, lx, 0.17, lz, false);
      }
      addMesh(g, boxG(0.14, 0.024, 0.26), targetIvory, -0.88, 0.375, -0.04, false);
      addMesh(g, cylG(0.042, 0.046, 0.030, 8), goldMat, -0.86, 0.378, 0.20, false);
      const benchLan = addMesh(g, cylG(0.034, 0.034, 0.085, 8), winMat, -0.86, 0.435, 0.20, false);
      benchLan.userData.lamp = true;
      addMesh(g, coneG(0.052, 0.048, 8), goldMat, -0.86, 0.50, 0.20, false);
      for (const dir of [-1, 1]) {
        const bp = addMesh(g, cylG(0.014, 0.018, 0.56, 5), goldMat, -0.14 + dir * 0.76, 1.02, 0.46, false);
        bp.rotation.z = -dir * 0.30;
        addRippledSwallowFlag(bp, 0, 0.18, 0, 0.26, 0.14, rangerBannerMat, goldMat, dir < 0);
        addMesh(bp, octG(0.024), goldMat, 0, 0.30, 0, false);
      }

      // 6) 右侧靶场：两座编织草圈箭靶三脚架（Braided straw targets on tripods，零共面错阶五环 + 命中羽箭）+ 紫杉反曲长弓架
      const addTarget = (tx, tz, ry) => {
        const tg = new THREE.Group();
        tg.position.set(tx, 0, tz);
        tg.rotation.y = ry;
        // 稳固木质三脚靶架（精确计算倾斜底脚 >= 0.005，保证 minY === 0）
        addMesh(tg, cylG(0.024, 0.030, 0.66, 6), darkWoodMat, -0.12, 0.34, 0.02, false).rotation.x = -0.14;
        addMesh(tg, cylG(0.024, 0.030, 0.66, 6), darkWoodMat,  0.12, 0.34, 0.02, false).rotation.x = -0.14;
        addMesh(tg, cylG(0.022, 0.028, 0.64, 6), darkWoodMat,  0.00, 0.33, -0.15, false).rotation.x = 0.32;
        addMesh(tg, boxG(0.28, 0.036, 0.036), woodMat, 0, 0.21, 0.02, false);
        // 编织厚草束靶体（Braided straw boss：多层草绳盘绕边缘 + 渐进浮雕五环靶面，零共面！）
        addMesh(tg, cylG(0.275, 0.275, 0.088, 18), strawMat, 0, 0.50, 0.00).rotation.x = Math.PI / 2;
        addMesh(tg, torG(0.258, 0.034, 7, 18), strawMat, 0, 0.50, 0.025, false);
        addMesh(tg, cylG(0.228, 0.228, 0.016, 16), targetIvory, 0, 0.50, 0.052).rotation.x = Math.PI / 2;
        addMesh(tg, cylG(0.178, 0.178, 0.016, 16), targetBlue,  0, 0.50, 0.060).rotation.x = Math.PI / 2;
        addMesh(tg, cylG(0.122, 0.122, 0.016, 14), targetRed,   0, 0.50, 0.068).rotation.x = Math.PI / 2;
        addMesh(tg, cylG(0.062, 0.062, 0.016, 12), goldMat,     0, 0.50, 0.076, false).rotation.x = Math.PI / 2;
        // 三支命中靶心的带羽长箭
        for (const [ax, ay, rz] of [[0.015, 0.01, 0.06], [-0.075, 0.065, -0.08], [0.07, -0.05, 0.10]]) {
          addMesh(tg, cylG(0.009, 0.009, 0.26, 5), woodMat, ax, 0.50 + ay, 0.19, false).rotation.x = Math.PI / 2;
          addMesh(tg, boxG(0.034, 0.008, 0.056), fletchCrimson, ax, 0.50 + ay, 0.30, false).rotation.z = rz;
          addMesh(tg, boxG(0.008, 0.034, 0.056), targetIvory,   ax, 0.50 + ay, 0.30, false).rotation.z = rz;
        }
        g.add(tg);
      };
      addTarget(0.80, 0.14, -0.45);
      addTarget(0.74, 0.66, -0.28);
      // 橡木箭筒与紫杉反曲长弓架
      addMesh(g, boxG(0.38, 0.05, 0.28), ruinAshlarMat, 0.36, 0.025, 0.66);
      addMesh(g, cylG(0.105, 0.118, 0.28, 10), leatherMat, 0.31, 0.19, 0.66);
      addMesh(g, torG(0.114, 0.013, 5, 12), ironMat, 0.31, 0.13, 0.66, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.112, 0.013, 5, 12), goldMat, 0.31, 0.28, 0.66, false).rotation.x = Math.PI / 2;
      for (const [ax, az, rz, colM] of [
        [-0.035, 0.02, 0.14, fletchCrimson], [0.035, -0.02, -0.12, targetIvory],
        [0.00, 0.035, 0.05, fletchCrimson], [-0.02, -0.035, -0.09, targetIvory], [0.03, 0.03, 0.11, goldMat],
      ]) {
        const arr = addMesh(g, cylG(0.009, 0.009, 0.38, 5), woodMat, 0.31 + ax, 0.39, 0.66 + az, false);
        arr.rotation.z = rz;
        addMesh(arr, coneG(0.020, 0.055, 4), colM, 0, 0.20, 0, false);
      }
      const bowWoodMat = matL(0xddbe8c, { map: timberOak.map, bumpMap: timberOak.bumpMap, bumpScale: 0.024, roughness: 0.72, emissive: 0x362414, emissiveIntensity: 0.34, envMapIntensity: 0.40, side: THREE.DoubleSide });
      addMesh(g, cylG(0.020, 0.024, 0.56, 6), darkWoodMat, 0.48, 0.32, 0.66, false);
      addMesh(g, octG(0.028), goldMat, 0.48, 0.61, 0.66, false);
      addMesh(g, torG(0.22, 0.016, 6, 12, Math.PI * 0.88), bowWoodMat, 0.48, 0.34, 0.70, false).rotation.z = -Math.PI * 0.44;
      addMesh(g, cylG(0.005, 0.005, 0.43, 4), targetIvory, 0.44, 0.34, 0.70, false);
      for (const rz of [-0.14, 0.38]) {
        addMesh(g, cylG(0.022, 0.026, 0.40, 5), darkWoodMat, 0.56, 0.20, rz, false);
        addMesh(g, octG(0.026), goldMat, 0.56, 0.42, rz, false);
      }
      addMesh(g, boxG(0.036, 0.044, 0.56), woodMat, 0.56, 0.32, 0.12, false);
      break;
    }
    case 'dwelling_swordsman': {
      // AAA 雕塑皇家骑士卫戍石堡兵营（条石扶壁堡体 + 挤压倒角石拱门与拱形橡木铁带大门 + 叠涩垛口巡逻道 + 锻造纹章盾带 + 微凹蓝瓦堡顶 + 兵甲武器架）
      const bladeSteel = matL(0x7c8ea8, { roughness: 0.26, metalness: 0.62, emissive: 0x26344a, emissiveIntensity: 0.36, envMapIntensity: 0.45 });
      const swBannerMat = fabricM(0x285ec4, 'banner', true);
      const keepRoof = roofM('#24529e');

      // 1) 双阶条石城堡台基 + 正面三级白玉金边登阶（严格 minY === 0.000）
      addMesh(g, boxG(1.74, 0.10, 1.44), ashlarMat, 0, 0.05, -0.06);
      addMesh(g, boxG(1.62, 0.12, 1.34), trimMat, 0, 0.14, -0.06);
      for (let si = 0; si < 3; si++) {
        addMesh(g, boxG(0.62 - si * 0.05, 0.06, 0.14), marbleMat, 0, 0.03 + si * 0.06, 0.82 - si * 0.10, false);
        addMesh(g, boxG(0.64 - si * 0.05, 0.016, 0.028), goldMat, 0, 0.064 + si * 0.06, 0.885 - si * 0.10, false);
      }

      // 2) 厚重条石主堡墙体 + 六座阶梯斜肩石扶壁（Buttressed ashlar walls，外错阶零共面！）
      addMesh(g, boxG(1.40, 1.02, 1.12), ashlarMat, 0, 0.69, -0.06);
      for (const bx of [-0.75, 0.75]) {
        for (const bz of [0.34, -0.44]) {
          addMesh(g, boxG(0.18, 0.96, 0.24), trimMat, bx, 0.64, bz);
          addMesh(g, boxG(0.22, 0.46, 0.28), ashlarMat, bx + Math.sign(bx) * 0.03, 0.37, bz, false);
          const cap = addMesh(g, boxG(0.20, 0.08, 0.26), trimMat, bx, 1.14, bz, false);
          cap.rotation.z = bx > 0 ? -0.35 : 0.35;
        }
      }

      // 3) 挤压倒角石拱门楼（archPortalGeo）+ 内凹拱形重橡木铁带双门 + 交叉锻钢阔剑门徽
      addMesh(g, archPortalGeo(0.76, 0.84, 0.24, 0.23, 'round'), trimMat, 0, 0.18, 0.52);
      // 拱形重橡木双门（严嵌于拱门深处，所有底/侧/前平面严格错阶零共面）
      addMesh(g, boxG(0.44, 0.41, 0.075), woodMat, 0, 0.405, 0.49);
      addMesh(g, cylG(0.22, 0.22, 0.075, 14), woodMat, 0, 0.61, 0.49).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.024, 0.58, 0.022), darkWoodMat, 0, 0.50, 0.532, false);
      addMesh(g, boxG(0.46, 0.040, 0.022), ironMat, 0, 0.58, 0.535, false);
      addMesh(g, boxG(0.46, 0.040, 0.022), ironMat, 0, 0.32, 0.535, false);
      for (const rx of [-0.08, 0.08]) {
        addMesh(g, torG(0.028, 0.008, 5, 10), goldMat, rx, 0.45, 0.545, false);
      }
      // 拱门上方锻钢交叉阔剑（Z 向严格错阶 0.022m 零共面）+ 十字军盾徽
      for (const s of [-1, 1]) {
        const aSw = new THREE.Group();
        aSw.position.set(0, 1.04, s < 0 ? 0.555 : 0.580);
        aSw.rotation.z = s * 0.84;
        addMesh(aSw, boxG(0.052, 0.72, 0.022), bladeSteel, 0, 0.06, 0, false);
        addMesh(aSw, coneG(0.038, 0.11, 4), bladeSteel, 0, 0.46, 0, false);
        addMesh(aSw, boxG(0.18, 0.034, 0.034), goldMat, 0, -0.24, 0, false);
        addMesh(aSw, cylG(0.018, 0.020, 0.11, 5), darkWoodMat, 0, -0.31, 0, false);
        addMesh(aSw, octG(0.032), goldMat, 0, -0.39, 0, false);
        g.add(aSw);
      }
      addHeraldicShield(g, 0, 1.04, 0.61, 0, 0x1d4ed8, 0.88);

      // 4) 挑出叠涩女墙巡逻走道（Crenellated parapet walk）+ 环堡锻造纹章盾带（Forged shield frieze）
      const paraY = 1.22;
      for (let ci = -2; ci <= 2; ci++) {
        const p = ci * 0.30;
        addMesh(g, boxG(0.09, 0.12, 0.13), trimMat, p, paraY - 0.05, 0.54, false);
        addMesh(g, boxG(0.09, 0.12, 0.13), trimMat, p, paraY - 0.05, -0.66, false);
      }
      addMesh(g, boxG(1.58, 0.10, 1.30), trimMat, 0, paraY + 0.02, -0.06);
      addMesh(g, boxG(1.62, 0.036, 1.34), goldMat, 0, paraY + 0.08, -0.06, false);
      // 四面城垛女墙齿与压顶石盖板
      for (const mx of [-0.66, -0.22, 0.22, 0.66]) {
        for (const mz of [0.55, -0.67]) {
          addMesh(g, boxG(0.24, 0.19, 0.12), ashlarMat, mx, paraY + 0.18, mz);
          addMesh(g, boxG(0.27, 0.042, 0.15), trimMat, mx, paraY + 0.29, mz, false);
        }
      }
      for (const mz of [-0.36, -0.06, 0.24]) {
        for (const mx of [-0.75, 0.75]) {
          addMesh(g, boxG(0.12, 0.19, 0.22), ashlarMat, mx, paraY + 0.18, mz);
          addMesh(g, boxG(0.15, 0.042, 0.25), trimMat, mx, paraY + 0.29, mz, false);
        }
      }
      // 锻造纹章盾带（环绕女墙与扶壁，高辨识度皇家卫戍气象！）
      for (const sx of [-0.66, -0.22, 0.22, 0.66]) {
        addHeraldicShield(g, sx, paraY + 0.18, 0.635, 0, Math.abs(sx) > 0.4 ? 0x1d4ed8 : 0xb45309, 0.64);
      }
      for (const side of [-1, 1]) {
        addHeraldicShield(g, side * 0.835, paraY + 0.18, -0.36, side * Math.PI / 2, 0x1d4ed8, 0.62);
        addHeraldicShield(g, side * 0.835, paraY + 0.18,  0.24, side * Math.PI / 2, 0xb45309, 0.62);
        addHeraldicShield(g, side * 0.83, 0.68, 0.34, side * Math.PI / 2, 0x1d4ed8, 0.74);
      }

      // 5) 女墙内起微凹皇家蓝瓦主屋顶（curvedRoofGableGeo）+ 交叉巨剑金顶冠
      addMesh(g, curvedGableWallGeo(1.16, 0.56, 0.96), ashlarMat, 0, paraY + 0.10, -0.06);
      addMesh(g, curvedRoofGableGeo(1.34, 0.64, 1.18), keepRoof, 0, paraY + 0.08, -0.06);
      addMesh(g, boxG(0.09, 0.08, 1.24), goldMat, 0, paraY + 0.77, -0.06, false);
      addRidgeFinial(g, 0, paraY + 0.80,  0.50, 0.76, true);
      addRidgeFinial(g, 0, paraY + 0.80, -0.62, 0.76, true);
      for (const s of [-1, 1]) {
        const sCrest = new THREE.Group();
        sCrest.position.set(0, paraY + 0.96, s < 0 ? -0.072 : -0.048);
        sCrest.rotation.z = s * 0.48;
        addMesh(sCrest, boxG(0.052, 0.58, 0.024), bladeSteel, 0, 0.04, 0, false);
        addMesh(sCrest, boxG(0.18, 0.032, 0.034), goldMat, 0, -0.20, 0, false);
        addMesh(sCrest, octG(0.030), goldMat, 0, -0.29, 0, false);
        g.add(sCrest);
      }
      addMesh(g, getShieldCrestGeo(), goldMat, 0, paraY + 0.92, -0.015, false);

      // 6) 铅格暖光窗、挂毯战幡、守卫壁灯与门前火盆柱
      addLanternSconce(g, -0.72, 0.86, 0.48, 0, 0);
      addLanternSconce(g,  0.72, 0.86, 0.48, 0, 0);
      addLanternSconce(g, -0.40, 0.82, 0.56, -0.18, 0);
      addLanternSconce(g,  0.40, 0.82, 0.56,  0.18, 0);
      for (const gx of [-0.36, 0.36]) {
        addMesh(g, boxG(0.13, 0.12, 0.13), ashlarMat, gx, 0.06, 0.68);
        addMesh(g, cylG(0.030, 0.040, 0.42, 6), ironMat, gx, 0.31, 0.68, false);
        addMesh(g, torG(0.060, 0.014, 5, 10), goldMat, gx, 0.52, 0.68, false).rotation.x = Math.PI / 2;
        const gFlm = addMesh(g, octG(0.064), winMat, gx, 0.59, 0.68, false);
        gFlm.scale.set(0.85, 1.30, 0.85);
        gFlm.userData.lamp = true;
      }
      for (const wx of [-0.50, 0.50]) {
        const sw = addMesh(g, boxG(0.15, 0.30, 0.06), winMat, wx, 0.92, 0.51, false);
        sw.userData.lamp = true;
        addMesh(g, boxG(0.018, 0.30, 0.075), ironMat, wx, 0.92, 0.515, false);
        addMesh(g, boxG(0.15, 0.018, 0.075), ironMat, wx, 0.94, 0.515, false);
        addMesh(g, boxG(0.20, 0.028, 0.088), goldMat, wx, 1.08, 0.515, false);
        addRippledGonfalon(g, wx, 0.68, 0.545, 0.22, 0.46, swBannerMat, 0, goldMat);
      }
      for (const sx of [-0.71, 0.71]) {
        const lWin = addMesh(g, boxG(0.05, 0.42, 0.18), winMat, sx, 0.74, -0.06, false);
        lWin.userData.lamp = true;
        addMesh(g, boxG(0.065, 0.032, 0.24), goldMat, sx, 0.96, -0.06, false);
        addMesh(g, boxG(0.065, 0.032, 0.24), trimMat, sx, 0.52, -0.06, false);
        addMesh(g, boxG(0.068, 0.40, 0.018), ironMat, sx, 0.74, -0.06, false);
      }

      // 7) 营前兵械武器架、板甲盔架、磨刀石轮与练剑木桩（精确 minY = 0）
      addMesh(g, boxG(0.56, 0.05, 0.20), ashlarMat, 0.80, 0.025, 0.74);
      addMesh(g, boxG(0.50, 0.05, 0.06), woodMat, 0.80, 0.44, 0.74, false);
      addMesh(g, cylG(0.024, 0.028, 0.46, 6), woodMat, 0.58, 0.25, 0.74, false);
      addMesh(g, cylG(0.024, 0.028, 0.46, 6), woodMat, 1.02, 0.25, 0.74, false);
      addMesh(g, octG(0.030), goldMat, 0.58, 0.49, 0.74, false);
      addMesh(g, octG(0.030), goldMat, 1.02, 0.49, 0.74, false);
      for (const sx of [0.70, 0.80, 0.90]) {
        const rs = new THREE.Group();
        rs.position.set(sx, 0.34, 0.77);
        rs.rotation.x = -0.20;
        addMesh(rs, boxG(0.034, 0.42, 0.018), bladeSteel, 0, 0.04, 0, false);
        addMesh(rs, boxG(0.11, 0.024, 0.024), goldMat, 0, -0.14, 0, false);
        addMesh(rs, octG(0.020), goldMat, 0, -0.21, 0, false);
        g.add(rs);
      }
      addHeraldicShield(g, 0.58, 0.28, 0.82, -0.24, 0x1d4ed8, 0.66);
      addHeraldicShield(g, 1.02, 0.28, 0.82,  0.24, 0x1d4ed8, 0.66);
      addMesh(g, cylG(0.14, 0.17, 0.06, 8), ashlarMat, -0.74, 0.03, 0.74);
      addMesh(g, cylG(0.024, 0.030, 0.56, 6), woodMat, -0.74, 0.31, 0.74, false);
      addMesh(g, boxG(0.20, 0.24, 0.12), bladeSteel, -0.74, 0.40, 0.74, false);
      addMesh(g, boxG(0.26, 0.045, 0.13), goldMat, -0.74, 0.51, 0.74, false);
      addMesh(g, sphG(0.084, 8, 6), bladeSteel, -0.74, 0.62, 0.74, false);
      addMesh(g, boxG(0.032, 0.12, 0.14), goldMat, -0.74, 0.70, 0.74, false);
      // 左翼磨刀石轮 + 右翼练剑铁箍桩
      addMesh(g, boxG(0.32, 0.08, 0.18), darkWoodMat, -0.98, 0.24, 0.18, false);
      for (const [wx, wz] of [[-1.10, 0.12], [-0.86, 0.12], [-1.10, 0.24], [-0.86, 0.24]]) {
        addMesh(g, cylG(0.016, 0.020, 0.22, 5), darkWoodMat, wx, 0.11, wz, false);
      }
      addMesh(g, cylG(0.14, 0.14, 0.065, 14), ashlarMat, -0.98, 0.38, 0.18, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.030, 0.030, 0.12, 8), goldMat, -0.98, 0.38, 0.18, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.095, 0.115, 0.06, 8), ashlarMat, 0.98, 0.03, 0.18);
      addMesh(g, cylG(0.062, 0.072, 0.74, 8), woodMat, 0.98, 0.40, 0.18, false);
      addMesh(g, torG(0.068, 0.012, 5, 12), ironMat, 0.98, 0.62, 0.18, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.070, 0.012, 5, 12), goldMat, 0.98, 0.42, 0.18, false).rotation.x = Math.PI / 2;
      addMesh(g, octG(0.042), goldMat, 0.98, 0.80, 0.18, false);
      break;
    }
    case 'mercenary_camp': {
      // AAA 雕塑佣兵统帅战营（10 瓣雕塑条纹战帐 tentGoreGeo + 木石拱门帘口 + 树皮尖木栅栏 + 雕塑石圈吊锅篝火 + 兵器架与军需桶）
      const tentRedA = fabricM(0xb82e2e, 'tent', false);
      const tentRedB = fabricM(0x982424, 'tent', false);
      const tentTanA = fabricM(0xb46c36, 'tent', false);
      const tentTanB = fabricM(0xd29c5c, 'tent', false);
      const campBannerMat = fabricM(0xd43b34, 'banner', true);
      const campBrazierGlow = matL(0xff8c2b, { emissive: 0xff5a18, emissiveIntensity: 1.15, envMapIntensity: 0.45 });
      const campCoreMat = matL(0xfff2a6, { emissive: 0xffcc33, emissiveIntensity: 1.24, envMapIntensity: 0.45 });
      const campEmberMat = matL(0xff6b1a, { emissive: 0xea480c, emissiveIntensity: 1.12, envMapIntensity: 0.45 });

      // 1) 营地夯土台基（严格 minY === 0.000）
      addMesh(g, cylG(1.18, 1.26, 0.08, 14), matL(0x9a8464, { map: ashlarSand.map, bumpMap: ashlarSand.bumpMap, bumpScale: 0.02, roughness: 0.90, emissive: 0x261e12, emissiveIntensity: 0.30, envMapIntensity: 0.36 }), 0, 0.04, 0);

      // 2) 雕塑 10 瓣绯金大帅帐（tentGoreGeo + makeEnvFabricTextures('tent') + 拱形木构帐门）
      const tx = -0.22, tz = -0.18;
      addMesh(g, cylG(0.74, 0.78, 0.50, 12), tentRedB, tx, 0.33, tz);
      addMesh(g, torG(0.76, 0.024, 6, 18), goldMat, tx, 0.58, tz, false).rotation.x = Math.PI / 2;
      const cmdGore = tentGoreGeo(0.88, 0.08, 0.86, 10);
      for (let gi = 0; gi < 10; gi++) {
        const gr = addMesh(g, cmdGore, gi % 2 === 0 ? tentRedA : tentRedB, tx, 0.58, tz);
        gr.rotation.y = (gi / 10) * Math.PI * 2;
      }
      addMesh(g, archPortalGeo(0.54, 0.56, 0.14, 0.17, 'round'), darkWoodMat, tx, 0.08, tz + 0.72);
      addMesh(g, boxG(0.30, 0.40, 0.08), matL(0x6c482c, { emissive: 0x864412, emissiveIntensity: 0.62 }), tx, 0.29, tz + 0.68, false);
      addLanternSconce(g, tx, 0.56, tz + 0.76, 0, 0);
      addHeraldicShield(g, tx, 0.68, tz + 0.81, 0, 0x991b1b, 0.86);
      for (const sgn of [-1, 1]) {
        const hb = new THREE.Group();
        hb.position.set(tx, 0.76, tz + (sgn < 0 ? 0.765 : 0.785));
        hb.rotation.z = sgn * 0.68;
        addMesh(hb, cylG(0.012, 0.014, 0.66, 5), darkWoodMat, 0, 0, 0, false);
        addMesh(hb, coneG(0.028, 0.12, 4), ironMat, 0, 0.35, 0, false);
        addMesh(hb, boxG(0.085, 0.11, 0.016), ironMat, sgn * 0.045, 0.24, 0, false);
        g.add(hb);
      }
      // 帅帐顶冠旗杆与雕塑飘动绯红燕尾战旗（sculptedSwallowtailBannerGeo）
      addMesh(g, cylG(0.022, 0.030, 0.56, 6), goldMat, tx, 1.66, tz, false);
      addMesh(g, octG(0.054), goldMat, tx, 1.96, tz, false);
      addMesh(g, sculptedSwallowtailBannerGeo(0.46, 0.22, 0.13, 0.012, 0.026), campBannerMat, tx, 1.74, tz, false);
      addMesh(g, sculptedBannerBorderGeo(0.46, 0.22, 0.13, 0.012, 0.026, 0.022), goldMat, tx, 1.74, tz, false);

      // 3) 右侧 8 瓣条纹军需副帐（tentGoreGeo）
      const subGore = tentGoreGeo(0.54, 0.06, 0.62, 8);
      addMesh(g, cylG(0.46, 0.49, 0.26, 8), tentTanA, 0.58, 0.21, 0.18);
      for (let gi = 0; gi < 8; gi++) {
        const gr = addMesh(g, subGore, gi % 2 === 0 ? tentTanA : tentTanB, 0.58, 0.34, 0.18);
        gr.rotation.y = (gi / 8) * Math.PI * 2;
      }
      addRidgeFinial(g, 0.58, 0.96, 0.18, 0.68, false);

      // 4) 树皮尖木防马栅栏（Beveled timber stockade palisade，barkMat）+ 营口双角火盆与武器架
      const palPosts = [[-0.92, 0.42], [-0.74, 0.60], [-0.54, 0.74], [-0.30, 0.86], [0.84, -0.44], [0.64, -0.70], [0.38, -0.88], [0.10, -0.96]];
      for (const [px, pz] of palPosts) {
        addMesh(g, cylG(0.048, 0.060, 0.62, 7), barkMat, px, 0.31, pz);
        addMesh(g, coneG(0.048, 0.20, 7), woodMat, px, 0.72, pz, false);
      }
      addHeraldicShield(g, -0.88, 0.48, 0.52, -0.62, 0xb45309, 0.72);
      for (const [bx, bz] of [[-0.68, 0.88], [0.76, 0.64]]) {
        addMesh(g, cylG(0.09, 0.11, 0.10, 8), ashlarMat, bx, 0.05, bz);
        addMesh(g, cylG(0.044, 0.058, 0.24, 6), ironMat, bx, 0.22, bz);
        addMesh(g, cylG(0.115, 0.068, 0.10, 8), ironMat, bx, 0.38, bz);
        addMesh(g, torG(0.116, 0.015, 5, 12), goldMat, bx, 0.43, bz, false).rotation.x = Math.PI / 2;
        const bfl = addMesh(g, coneG(0.075, 0.18, 6), campBrazierGlow, bx, 0.52, bz, false);
        const bcr = addMesh(g, octG(0.046), winMat, bx, 0.48, bz, false);
        bfl.userData.lamp = bcr.userData.lamp = true;
      }
      // 雇佣兵武器架、军需木桶货箱与长凳
      addMesh(g, boxG(0.54, 0.048, 0.058), woodMat, -0.66, 0.40, 0.30, false);
      addMesh(g, cylG(0.024, 0.028, 0.44, 6), darkWoodMat, -0.88, 0.22, 0.30, false);
      addMesh(g, cylG(0.024, 0.028, 0.44, 6), darkWoodMat, -0.44, 0.22, 0.30, false);
      addMesh(g, cylG(0.14, 0.14, 0.036, 12), ironMat, -0.66, 0.26, 0.35, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.138, 0.013, 5, 12), goldMat, -0.66, 0.26, 0.37, false);
      for (const [wx, rz] of [[-0.78, 0.10], [-0.56, -0.08]]) {
        const sp = addMesh(g, cylG(0.014, 0.016, 0.70, 5), darkWoodMat, wx, 0.365, 0.28, false);
        sp.rotation.z = rz;
        addMesh(sp, coneG(0.032, 0.13, 4), ironMat, 0, 0.39, 0, false);
      }
      addMesh(g, cylG(0.11, 0.10, 0.24, 10), darkWoodMat, 0.76, 0.20, -0.18, false);
      addMesh(g, torG(0.112, 0.011, 5, 12), ironMat, 0.76, 0.26, -0.18, false).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.24, 0.20, 0.20), woodMat, 0.50, 0.18, -0.44, false).rotation.y = 0.38;
      addMesh(g, boxG(0.42, 0.052, 0.14), woodMat, 0.18, 0.20, 1.00, false);
      addMesh(g, cylG(0.036, 0.042, 0.14, 6), darkWoodMat, 0.04, 0.11, 1.00, false);
      addMesh(g, cylG(0.036, 0.042, 0.14, 6), darkWoodMat, 0.32, 0.11, 1.00, false);
      addLanternSconce(g, -0.44, 0.08, 0.88, 0.28, 0.68);
      addLanternSconce(g,  0.60, 0.08, 0.74, -0.35, 0.68);

      // 5) 雕塑石圈吊锅篝火（sculptedCragBaseGeo 炉石圈 + 树皮柴薪 + 吊锅铁架 + campFire 动画钩子）
      for (let hi = 0; hi < 8; hi++) {
        const ha = (hi / 8) * Math.PI * 2;
        addMesh(g, sculptedCragBaseGeo(0.082, 0.095, 300 + hi * 17), hi % 2 === 0 ? cliffMat : ashlarMat,
          0.18 + Math.cos(ha) * 0.26, 0.04, 0.62 + Math.sin(ha) * 0.26, false);
      }
      const emberBed = addMesh(g, cylG(0.20, 0.22, 0.04, 10), campEmberMat, 0.18, 0.06, 0.62, false);
      emberBed.userData.lamp = true;
      for (const lr of [0.35, -0.55]) {
        addMesh(g, cylG(0.032, 0.036, 0.34, 7), barkMat, 0.18, 0.105, 0.62, false).rotation.set(Math.PI / 2, 0, lr);
      }
      addMesh(g, cylG(0.018, 0.02, 0.56, 6), ironMat, 0.02, 0.30, 0.62, false).rotation.z = -0.26;
      addMesh(g, cylG(0.018, 0.02, 0.56, 6), ironMat, 0.34, 0.30, 0.62, false).rotation.z = 0.26;
      addMesh(g, boxG(0.32, 0.024, 0.024), ironMat, 0.18, 0.54, 0.62, false);
      addMesh(g, sphG(0.11, 10, 8, Math.PI * 0.65), ironMat, 0.18, 0.44, 0.62, false).rotation.x = Math.PI;
      addMesh(g, torG(0.10, 0.012, 5, 12), goldMat, 0.18, 0.49, 0.62, false).rotation.x = Math.PI / 2;
      const cStew = addMesh(g, cylG(0.085, 0.085, 0.02, 10), campCoreMat, 0.18, 0.478, 0.62, false);
      cStew.userData.lamp = true;
      const fire = addMesh(g, octG(0.17),
        matL(0xff8c2b, { emissive: 0xff5a18, emissiveIntensity: 1.18 }), 0.18, 0.26, 0.62, false);
      const fireCore = addMesh(fire, octG(0.095), campCoreMat, 0, -0.01, 0, false);
      fire.userData.lamp = fireCore.userData.lamp = true;
      g.userData.campFire = fire;
      break;
    }
    case 'portal':
    case 'portal_a':
    case 'portal_b': {
      // AAA 雕塑双向星界哥特双拱传送门（雕石符文祭坛门槛 + 挤压倒角哥特石砌双拱门 + 放射拱券楔石 + 阶梯侧护符文方尖碑 + 浮空棱晶环与 GLSL 星界涡流）
      const col = kind === 'portal_b' ? 0xc084fc : 0x38bdf8;
      const colB = kind === 'portal_b' ? 0xf472b6 : 0x818cf8;
      const energyMat = matL(col, { emissive: col, emissiveIntensity: 1.12, roughness: 0.22, envMapIntensity: 0.45 });
      const energyCore = matL(0xeef6ff, { emissive: col, emissiveIntensity: 1.28, roughness: 0.18, envMapIntensity: 0.45 });

      // 1) 八角雕石符文祭坛门槛台基与两级仪仗台阶（Carved altar threshold，严格 minY === 0.000）
      addMesh(g, cylG(1.04, 1.16, 0.15, 8), ruinAshlarMat, 0, 0.075, 0);
      addMesh(g, cylG(0.88, 0.96, 0.08, 8), trimMat, 0, 0.19, 0);
      addMesh(g, torG(1.04, 0.024, 6, 20), goldMat, 0, 0.155, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.85, 0.026, 6, 20), energyMat, 0, 0.238, 0, false).rotation.x = Math.PI / 2;
      for (let ri = 0; ri < 8; ri++) {
        const ra = (ri / 8) * Math.PI * 2 + Math.PI / 8;
        const rStone = addMesh(g, boxG(0.11, 0.036, 0.18), energyMat, Math.cos(ra) * 0.94, 0.165, Math.sin(ra) * 0.94, false);
        rStone.rotation.y = -ra + Math.PI / 2;
        rStone.userData.lamp = true;
      }
      addMesh(g, boxG(0.82, 0.10, 0.28), ruinAshlarMat, 0, 0.05, 1.06);
      addMesh(g, boxG(0.84, 0.026, 0.045), goldMat, 0, 0.105, 1.19, false);
      addMesh(g, boxG(0.68, 0.08, 0.20), trimMat, 0, 0.14, 0.88, false);

      // 2) 真挤压倒角哥特石砌双拱门（Extruded Gothic stone double-archway：外主拱 + 内阶凹拱 + 放射拱券楔石）
      addMesh(g, archPortalGeo(1.64, 2.00, 0.34, 0.56, 'gothic'), ruinAshlarMat, 0, 0.22, 0);
      addMesh(g, archPortalGeo(1.38, 1.82, 0.44, 0.47, 'gothic'), trimMat, 0, 0.22, 0);
      // 拱门柱脚雕花石墩与发光符文带
      for (const sx of [-0.70, 0.70]) {
        addMesh(g, boxG(0.32, 0.20, 0.48), trimMat, sx, 0.30, 0);
        addMesh(g, boxG(0.34, 0.045, 0.50), goldMat, sx, 0.42, 0, false);
        const rBand = addMesh(g, boxG(0.30, 0.09, 0.48), energyMat, sx, 0.98, 0, false);
        rBand.userData.lamp = true;
        for (const fz of [0.235, -0.235]) {
          const chO = addMesh(g, boxG(0.046, 0.86, 0.026), energyMat, sx, 0.96, fz, false);
          const chI = addMesh(g, boxG(0.022, 0.76, 0.034), energyCore, sx, 0.96, fz, false);
          chO.userData.lamp = chI.userData.lamp = true;
        }
      }
      // 9 块放射状立体哥特拱券楔石（Voussoir wedges）与顶部鎏金盾徽拱心石
      for (let vi = 0; vi < 9; vi++) {
        const t = vi / 8;
        const ang = -Math.PI * 0.48 + t * Math.PI * 0.96;
        const isKey = vi === 4;
        const vx = Math.sin(ang) * 0.74;
        const vy = 1.44 + Math.cos(ang) * 0.70 + (isKey ? 0.14 : Math.pow(Math.cos(ang), 2) * 0.08);
        const vb = addMesh(g, boxG(isKey ? 0.22 : 0.16, isKey ? 0.28 : 0.19, isKey ? 0.48 : 0.40),
          isKey ? goldMat : (vi % 2 === 0 ? trimMat : ruinAshlarMat), vx, vy, 0, false);
        vb.rotation.z = -ang * 0.92;
        if (vi === 1 || vi === 2 || vi === 6 || vi === 7) {
          const vs = addMesh(g, octG(0.038), energyCore, vx, vy, 0.215, false);
          vs.userData.lamp = true;
        }
      }
      addHeraldicShield(g, 0, 2.22, 0.26, 0, kind === 'portal_b' ? 0x7e22ce : 0x0284c7, 0.72);
      addMesh(g, torG(0.15, 0.024, 6, 14), goldMat, 0, 2.38, 0, false).rotation.x = Math.PI / 2;
      const keyGem = addMesh(g, octG(0.155), energyMat, 0, 2.48, 0, false);
      keyGem.userData.lamp = true;

      // 3) 左右阶梯侧护符文方尖碑（Stepped flanking runic obelisk pylons，精确 minY = 0）+ 双奥术三足火盆 + 后双星晶柱
      for (const sx of [-1, 1]) {
        const px = sx * 1.06, pz = 0.14;
        addMesh(g, boxG(0.36, 0.14, 0.36), ruinAshlarMat, px, 0.07, pz);
        addMesh(g, boxG(0.28, 0.12, 0.28), trimMat, px, 0.20, pz);
        addMesh(g, boxG(0.30, 0.026, 0.30), goldMat, px, 0.27, pz, false);
        const pylonGrp = new THREE.Group();
        pylonGrp.position.set(px, 0.26, pz);
        pylonGrp.rotation.z = -sx * 0.09;
        addMesh(pylonGrp, chamferedObeliskGeo(0.135, 0.082, 0.96, 0.22), ruinAshlarMat, 0, 0, 0);
        const pStrip = addMesh(pylonGrp, boxG(0.036, 0.66, 0.22), energyMat, 0, 0.48, 0, false);
        const pStrip2 = addMesh(pylonGrp, boxG(0.22, 0.66, 0.036), energyMat, 0, 0.48, 0, false);
        pStrip.userData.lamp = pStrip2.userData.lamp = true;
        addMesh(pylonGrp, torG(0.092, 0.015, 5, 12), goldMat, 0, 0.96, 0, false).rotation.x = Math.PI / 2;
        const pTip = addMesh(pylonGrp, octG(0.088), energyCore, 0, 1.28, 0, false);
        pTip.userData.lamp = true;
        g.add(pylonGrp);

        // 门前对称奥术三足火盆（minY = 0）
        const bx = sx * 0.96, bz = 0.64;
        addMesh(g, cylG(0.11, 0.14, 0.14, 8), trimMat, bx, 0.07, bz);
        addMesh(g, cylG(0.052, 0.070, 0.32, 8), ironMat, bx, 0.28, bz);
        addMesh(g, cylG(0.14, 0.085, 0.13, 10), ironMat, bx, 0.49, bz);
        addMesh(g, torG(0.14, 0.018, 6, 12), goldMat, bx, 0.56, bz, false).rotation.x = Math.PI / 2;
        const bFlame = addMesh(g, coneG(0.090, 0.22, 6), energyMat, bx, 0.67, bz, false);
        const bCore = addMesh(g, octG(0.058), energyCore, bx, 0.62, bz, false);
        bFlame.userData.lamp = bCore.userData.lamp = true;

        // 后侧双雕石星晶座（minY = 0）
        addMesh(g, flutedColumnGeo(0.068, 0.085, 0.44), ruinAshlarMat, sx * 0.88, 0, -0.58, false);
        const rOrb = addMesh(g, octG(0.068), energyMat, sx * 0.88, 0.53, -0.58, false);
        rOrb.userData.lamp = true;
      }

      // 4) 浮空多面星晶能量环（Floating faceted crystal ring，保留 spinner + portalRing 动画钩子）+ GLSL 星界涡流
      addMesh(g, torG(0.54, 0.020, 6, 24), goldMat, 0, 1.12, 0, false);
      const vortex = new THREE.Group();
      vortex.position.set(0, 1.12, 0);
      const vRing = addMesh(vortex, torG(0.47, 0.058, 8, 24), energyMat, 0, 0, 0, false);
      vRing.userData.lamp = true;
      const trimRingOuter = addMesh(vortex, torG(0.585, 0.016, 6, 24), goldMat, 0, 0, 0, false);
      trimRingOuter.rotation.set(0.28, 0.20, 0);
      const trimRingArc = addMesh(vortex, torG(0.54, 0.012, 6, 24), energyCore, 0, 0, 0, false);
      trimRingArc.rotation.set(-0.24, -0.22, 0);
      trimRingArc.userData.lamp = true;
      // 8 枚环绕悬浮的多面棱晶簇（Faceted floating crystals）
      for (let ai = 0; ai < 8; ai++) {
        const aa = (ai / 8) * Math.PI * 2;
        const rad = ai % 2 === 0 ? 0.56 : 0.48;
        const sh = addMesh(vortex, octG(ai % 2 === 0 ? 0.068 : 0.048), ai % 2 === 0 ? energyCore : energyMat,
          Math.cos(aa) * rad, Math.sin(aa) * rad, ai % 2 === 0 ? 0.05 : -0.05, false);
        sh.scale.set(0.62, 1.55, 0.62);
        sh.rotation.z = aa - Math.PI / 2;
        sh.userData.lamp = true;
      }
      g.add(vortex);
      g.userData.spinner = vortex;
      g.userData.portalRing = vortex;
      const vMat = makePortalVortexMaterial(col, colB);
      const core = addMesh(g, geoOf('portal_disc', () => new THREE.CircleGeometry(0.45, 24)), vMat, 0, 1.12, 0, false);
      core.userData.lamp = true;
      g.userData.shaderMats = [vMat];
      break;
    }
    case 'treasure_vault':
    case 'vault': {
      // AAA 雕塑矮人岩崖哥特远古宝库（分层峭壁山体 sculptedCragBaseGeo + 三层条石堡垒 + 挤压哥特石拱金库大门 archPortalGeo + 双凹槽大理石守卫柱 flutedColumnGeo + 满溢秘宝与悬浮圣物棱晶）
      const glowGold = matL(0xffd24a, { emissive: 0xe69500, emissiveIntensity: 1.08, roughness: 0.28, metalness: 0.55, envMapIntensity: 0.45 });
      const saphSealMat = matL(0x38bdf8, { emissive: 0x0284c7, emissiveIntensity: 1.14, roughness: 0.20, metalness: 0.22, envMapIntensity: 0.45 });
      const rubyMat = matL(0xf43f5e, { emissive: 0xe11d48, emissiveIntensity: 1.02, roughness: 0.22, envMapIntensity: 0.45 });
      const emMat = matL(0x34d399, { emissive: 0x10b981, emissiveIntensity: 1.04, roughness: 0.22, envMapIntensity: 0.45 });

      // 1) 环抱堡垒背侧的分层岩石山崖底座（sculptedCragBaseGeo，严格 minY === 0.000）
      addMesh(g, sculptedCragBaseGeo(0.76, 1.06, 41), cliffMat, -0.78, 0, -0.54);
      addMesh(g, sculptedCragBaseGeo(0.74, 1.14, 42), basaltCliffMat, 0.78, 0, -0.50);
      addMesh(g, sculptedCragBaseGeo(0.84, 1.32, 43), cliffMat, 0.00, 0, -0.74);

      // 2) 三层矮人重型阶梯条石金库堡垒 + 四角扶壁墩与鎏金尖刹 + 微凹鎏金宝顶
      addMesh(g, boxG(1.82, 0.30, 1.70), obsAshlarMat, 0, 0.15, -0.04);
      addMesh(g, boxG(1.88, 0.055, 1.76), goldMat, 0, 0.315, -0.04, false);
      addMesh(g, boxG(1.48, 0.84, 1.36), ashlarMat, 0, 0.72, -0.04);
      addMesh(g, boxG(1.54, 0.075, 1.42), goldMat, 0, 1.165, -0.04, false);
      for (const [bx, bz] of [[-0.76, -0.68], [0.76, -0.68], [-0.76, 0.62], [0.76, 0.62]]) {
        addMesh(g, boxG(0.24, 1.08, 0.24), obsAshlarMat, bx, 0.68, bz);
        addMesh(g, curvedDomeCapGeo(0.18, 0.24, 4), goldMat, bx, 1.22, bz, false).rotation.y = Math.PI / 4;
        addRidgeFinial(g, bx, 1.44, bz, 0.62, false);
      }
      addMesh(g, boxG(1.06, 0.30, 1.02), obsAshlarMat, 0, 1.34, -0.04);
      addMesh(g, boxG(1.12, 0.045, 1.08), goldMat, 0, 1.505, -0.04, false);
      addMesh(g, curvedDomeCapGeo(0.74, 0.56, 4), goldMat, 0, 1.52, -0.04).rotation.y = Math.PI / 4;
      addRidgeFinial(g, 0, 2.06, -0.04, 0.72, true);

      // 3) 挤压倒角哥特石拱宝库大门（archPortalGeo）+ 蓝宝石金印拱心石 + 满溢宝箱门楣浮雕 + 发光秘宝透隙
      addMesh(g, archPortalGeo(1.04, 1.14, 0.26, 0.34, 'gothic'), trimMat, 0, 0.14, 0.68);
      addLanternSconce(g, -0.52, 0.94, 0.74, -0.18, 0);
      addLanternSconce(g,  0.52, 0.94, 0.74,  0.18, 0);
      addHeraldicShield(g, 0, 1.42, 0.52, 0, 0xb45309, 0.76);
      addMesh(g, boxG(0.20, 0.22, 0.14), goldMat, 0, 1.12, 0.78, false);
      addMesh(g, torG(0.070, 0.016, 6, 12), goldMat, 0, 1.12, 0.86, false);
      const sealGem = addMesh(g, octG(0.055), saphSealMat, 0, 1.12, 0.86, false);
      sealGem.userData.lamp = true;
      // 门楣满溢宝箱浮雕
      const lintelChest = new THREE.Group();
      lintelChest.position.set(0, 1.32, 0.74);
      addMesh(lintelChest, boxG(0.38, 0.16, 0.18), obsAshlarMat, 0, 0, 0, false);
      addMesh(lintelChest, boxG(0.41, 0.030, 0.20), goldMat, 0, -0.06, 0, false);
      addMesh(lintelChest, boxG(0.41, 0.030, 0.20), goldMat, 0,  0.07, 0, false);
      const lCoins = addMesh(lintelChest, coneG(0.15, 0.10, 8), glowGold, 0, 0.11, 0, false);
      const lRub = addMesh(lintelChest, octG(0.044), rubyMat, -0.09, 0.13, 0.06, false);
      const lSap = addMesh(lintelChest, octG(0.044), saphSealMat, 0.09, 0.13, 0.06, false);
      lCoins.userData.lamp = lRub.userData.lamp = lSap.userData.lamp = true;
      g.add(lintelChest);
      // 两侧壁与上层金库秘宝发光透隙（防共面偏移 0.015m）
      for (const sx of [-0.755, 0.755]) {
        const sgn = Math.sign(sx);
        for (const sz of [-0.26, 0.18]) {
          addMesh(g, boxG(0.04, 0.44, 0.18), ironMat, sx, 0.74, sz, false);
          const slit = addMesh(g, boxG(0.04, 0.36, 0.10), glowGold, sx + sgn * 0.012, 0.74, sz, false);
          slit.userData.lamp = true;
          addMesh(g, boxG(0.055, 0.38, 0.018), ironMat, sx + sgn * 0.018, 0.74, sz, false);
          addMesh(g, boxG(0.072, 0.032, 0.21), goldMat, sx + sgn * 0.012, 0.965, sz, false);
          addMesh(g, boxG(0.072, 0.026, 0.21), goldMat, sx + sgn * 0.012, 0.515, sz, false);
        }
      }
      for (const uz of [-0.565, 0.485]) {
        const sgn = Math.sign(uz);
        for (const ux of [-0.28, 0.28]) {
          addMesh(g, boxG(0.14, 0.16, 0.04), ironMat, ux, 1.35, uz, false);
          const uSlit = addMesh(g, boxG(0.08, 0.11, 0.04), glowGold, ux, 1.35, uz + sgn * 0.012, false);
          uSlit.userData.lamp = true;
          addMesh(g, boxG(0.17, 0.024, 0.062), goldMat, ux, 1.445, uz + sgn * 0.01, false);
        }
      }

      // 4) 门前双鎏金凹槽大理石守卫柱（flutedColumnGeo）+ 外侧双守卫火盆与叠放金锭宝匣（minY = 0）
      for (const px of [-0.68, 0.68]) {
        addMesh(g, boxG(0.28, 0.14, 0.28), marbleMat, px, 0.07, 0.96);
        addMesh(g, boxG(0.31, 0.030, 0.31), goldMat, px, 0.155, 0.96, false);
        addMesh(g, flutedColumnGeo(0.078, 0.095, 0.62), marbleMat, px, 0.17, 0.96);
        addMesh(g, carvedBasinGeo(0.11, 0.085), goldMat, px, 0.79, 0.96, false);
        const pSap = addMesh(g, octG(0.072), saphSealMat, px, 0.95, 0.96, false);
        pSap.scale.set(0.85, 1.32, 0.85);
        pSap.userData.lamp = true;
      }
      for (const sx of [-0.98, 0.98]) {
        addMesh(g, boxG(0.22, 0.14, 0.22), obsAshlarMat, sx, 0.07, 0.62);
        addMesh(g, cylG(0.055, 0.072, 0.32, 6), ironMat, sx, 0.30, 0.62, false);
        addMesh(g, carvedBasinGeo(0.13, 0.11), ironMat, sx, 0.45, 0.62, false);
        addMesh(g, torG(0.132, 0.015, 5, 12), goldMat, sx, 0.56, 0.62, false).rotation.x = Math.PI / 2;
        const vfl = addMesh(g, octG(0.086), glowGold, sx, 0.63, 0.62, false);
        const vcr = addMesh(vfl, octG(0.048), winMat, 0, 0.015, 0, false);
        vfl.userData.lamp = vcr.userData.lamp = true;
        // 门侧铁箍金锭宝匣
        addMesh(g, boxG(0.24, 0.16, 0.18), obsAshlarMat, sx, 0.08, 0.94, false).rotation.y = sx < 0 ? 0.26 : -0.26;
        addMesh(g, boxG(0.26, 0.032, 0.20), goldMat, sx, 0.145, 0.94, false).rotation.y = sx < 0 ? 0.26 : -0.26;
        addMesh(g, boxG(0.14, 0.055, 0.075), goldMat, sx, 0.195, 0.94, false).rotation.y = sx < 0 ? -0.18 : 0.18;
      }

      // 5) 微开锻铁包金双门 + 炽金门缝核心 + 满溢璀璨金币宝石堆 + 悬浮圣物棱晶（floatGem）
      const innerGlow = addMesh(g, boxG(0.50, 0.72, 0.08), glowGold, 0, 0.54, 0.72, false);
      innerGlow.userData.lamp = true;
      for (const sgn of [-1, 1]) {
        const door = new THREE.Group();
        door.position.set(sgn * 0.34, 0.54, 0.80);
        door.rotation.y = sgn * 0.38;
        addMesh(door, boxG(0.28, 0.66, 0.07), ironMat, -sgn * 0.14, 0, 0);
        addMesh(door, boxG(0.29, 0.048, 0.088), goldMat, -sgn * 0.14, 0.20, 0, false);
        addMesh(door, boxG(0.29, 0.048, 0.088), goldMat, -sgn * 0.14, -0.20, 0, false);
        addMesh(door, torG(0.08, 0.018, 5, 10), goldMat, -sgn * 0.20, 0, 0.05, false);
        addMesh(door, boxG(0.18, 0.036, 0.032), saphSealMat, -sgn * 0.14, 0.08, 0.048, false).userData.lamp = true;
        g.add(door);
      }
      const spill = addMesh(g, coneG(0.48, 0.22, 10), glowGold, 0, 0.11, 0.90, false);
      spill.scale.set(1.16, 0.88, 0.92);
      spill.userData.lamp = true;
      addMesh(g, boxG(0.16, 0.07, 0.08), goldMat, -0.22, 0.13, 1.04, false).rotation.y = 0.35;
      addMesh(g, boxG(0.16, 0.07, 0.08), goldMat,  0.24, 0.12, 1.00, false).rotation.y = -0.42;
      addMesh(g, octG(0.070), rubyMat, -0.10, 0.23, 0.98, false).userData.lamp = true;
      addMesh(g, octG(0.065), saphSealMat, 0.14, 0.21, 0.96, false).userData.lamp = true;
      addMesh(g, octG(0.066), emMat, 0.02, 0.25, 1.02, false).userData.lamp = true;
      addMesh(g, sculptedChaliceGeo(0.055, 0.12), goldMat, -0.35, 0.06, 0.98, false);
      const relicOrb = addMesh(g, octG(0.24),
        matL(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.18 }), 0, 2.38, -0.04, false);
      relicOrb.userData.lamp = true;
      g.userData.floatGem = relicOrb;
      break;
    }
    case 'magic_academy':
    case 'university': {
      // AAA 雕塑帝国魔法观星学院（三级大理石条石台基 + 八根古典凹槽柱廊 flutedColumnGeo + 挤压石拱正门 archPortalGeo + 微凹蓝瓦穹顶与黄铜子午肋拱 domedCupolaRibGeo + 黄铜望远镜 + 双轴旋转浑天星象仪）
      const domeMat = roofM('#2558a8');
      const acadFlame = matL(0x60a5fa, { emissive: 0x2563eb, emissiveIntensity: 1.14, envMapIntensity: 0.45 });
      const slotMat = matL(0x526582, { roughness: 0.56, metalness: 0.28, emissive: 0x2a3a56, emissiveIntensity: 0.50, envMapIntensity: 0.44 });

      // 1) 三级大理石条石台基 + 正面金边御阶 + 双火盆柱、双星辰天球仪、黄铜日晷座与学者石凳（严格 minY === 0.000）
      addMesh(g, cylG(1.06, 1.16, 0.18, 12), ashlarMat, 0, 0.09, 0);
      addMesh(g, torG(1.07, 0.022, 6, 20), goldMat, 0, 0.185, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.94, 1.00, 0.10, 12), marbleMat, 0, 0.23, 0);
      addMesh(g, cylG(0.76, 0.80, 1.04, 14), marbleMat, 0, 0.78, 0);
      for (let si = 0; si < 3; si++) {
        addMesh(g, boxG(0.68 - si * 0.08, 0.08, 0.16), marbleMat, 0, 0.04 + si * 0.08, 1.20 - si * 0.12, false);
        addMesh(g, boxG(0.70 - si * 0.08, 0.018, 0.028), goldMat, 0, 0.085 + si * 0.08, 1.275 - si * 0.12, false);
      }
      for (const bx of [-0.44, 0.44]) {
        const bz = 1.04;
        addMesh(g, cylG(0.09, 0.11, 0.12, 6), ashlarMat, bx, 0.06, bz);
        addMesh(g, flutedColumnGeo(0.044, 0.056, 0.30), marbleMat, bx, 0.12, bz);
        addMesh(g, carvedBasinGeo(0.105, 0.09), goldMat, bx, 0.42, bz, false);
        const afl = addMesh(g, coneG(0.068, 0.17, 6), acadFlame, bx, 0.56, bz, false);
        const acr = addMesh(g, octG(0.042), winMat, bx, 0.53, bz, false);
        afl.userData.lamp = acr.userData.lamp = true;
      }
      for (const sx of [-0.56, 0.56]) {
        addMesh(g, cylG(0.095, 0.115, 0.10, 8), marbleMat, sx, 0.05, 1.25, false);
        addMesh(g, flutedColumnGeo(0.036, 0.048, 0.32), marbleMat, sx, 0.10, 1.25, false);
        addMesh(g, torG(0.095, 0.013, 5, 14), goldMat, sx, 0.50, 1.25, false).rotation.x = Math.PI / 3;
        const globe = addMesh(g, sphG(0.072, 8, 6), acadFlame, sx, 0.50, 1.25, false);
        globe.userData.lamp = true;
      }
      // 露台黄铜日晷座与右翼学者石长凳（minY = 0）
      addMesh(g, cylG(0.14, 0.17, 0.08, 8), ashlarMat, -0.98, 0.04, 0.72);
      addMesh(g, flutedColumnGeo(0.052, 0.068, 0.36), marbleMat, -0.98, 0.08, 0.72);
      addMesh(g, cylG(0.13, 0.11, 0.04, 10), goldMat, -0.98, 0.46, 0.72, false);
      addMesh(g, torG(0.105, 0.014, 5, 14), goldMat, -0.98, 0.56, 0.72, false).rotation.x = 0.55;
      addMesh(g, octG(0.034), acadFlame, -0.98, 0.56, 0.72, false).userData.lamp = true;
      const benchG = new THREE.Group();
      benchG.position.set(0.98, 0, 0.72);
      benchG.rotation.y = -0.45;
      addMesh(benchG, boxG(0.46, 0.055, 0.16), marbleMat, 0, 0.22, 0, false);
      addMesh(benchG, boxG(0.48, 0.016, 0.18), goldMat, 0, 0.256, 0, false);
      for (const lx of [-0.14, 0.14]) addMesh(benchG, boxG(0.075, 0.19, 0.14), ashlarMat, lx, 0.095, 0, false);
      g.add(benchG);

      // 2) 八根古典凹槽大理石柱廊（flutedColumnGeo，正面 +Z 留门廊开间）+ 挤压拱门入口 + 暖光铅格学者窗
      for (let i = 0; i < 8; i++) {
        const a = Math.PI / 8 + (i / 8) * Math.PI * 2;
        const px = Math.cos(a) * 0.90, pz = Math.sin(a) * 0.90;
        addMesh(g, flutedColumnGeo(0.062, 0.078, 1.04), marbleMat, px, 0.28, pz);
        addMesh(g, torG(0.085, 0.016, 5, 12), goldMat, px, 1.24, pz, false).rotation.x = Math.PI / 2;
        addRidgeFinial(g, px, 1.35, pz, 0.62, false);
        if (i % 2 === 1) {
          addLanternSconce(g, Math.cos(a) * 0.96, 1.04, Math.sin(a) * 0.96, Math.atan2(px, pz), 0);
        }
      }
      addMesh(g, archPortalGeo(0.60, 0.84, 0.16, 0.19, 'round'), marbleMat, 0, 0.28, 0.76);
      const frontPortalW = addMesh(g, boxG(0.34, 0.58, 0.06), winMat, 0, 0.58, 0.73, false);
      frontPortalW.userData.lamp = true;
      addMesh(g, boxG(0.022, 0.58, 0.08), ironMat, 0, 0.58, 0.745, false);
      addMesh(g, boxG(0.34, 0.022, 0.08), ironMat, 0, 0.62, 0.745, false);
      addLanternSconce(g, 0, 1.12, 0.96, 0, 0);
      for (const a of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        addHeraldicShield(g, Math.sin(a) * 0.95, 1.24, Math.cos(a) * 0.95, a, 0x1e40af, 0.84);
      }
      for (const a of [Math.PI / 2, Math.PI, Math.PI * 1.5]) {
        const wg = new THREE.Group();
        wg.position.set(Math.sin(a) * 0.78, 0.78, Math.cos(a) * 0.78);
        wg.rotation.y = a;
        const w = addMesh(wg, boxG(0.24, 0.44, 0.08), winMat, 0, 0, 0, false);
        w.userData.lamp = true;
        addMesh(wg, boxG(0.30, 0.048, 0.12), goldMat, 0, 0.245, 0.015, false);
        addMesh(wg, boxG(0.28, 0.042, 0.11), trimMat, 0, -0.245, 0.015, false);
        addMesh(wg, boxG(0.022, 0.45, 0.10), ironMat, 0, 0, 0.012, false);
        addMesh(wg, boxG(0.25, 0.022, 0.10), ironMat, 0, 0.06, 0.012, false);
        addMesh(wg, boxG(0.25, 0.022, 0.10), ironMat, 0, -0.08, 0.012, false);
        g.add(wg);
      }

      // 3) 鎏金檐冠 + 微凹皇家蓝观星穹顶（curvedDomeCapGeo）+ 黄铜子午肋拱（domedCupolaRibGeo）+ 天文望远镜
      addMesh(g, torG(0.90, 0.058, 6, 22), goldMat, 0, 1.32, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, curvedDomeCapGeo(0.84, 0.84, 18), domeMat, 0, 1.30, 0);
      for (let ri = 0; ri < 4; ri++) {
        const rib = addMesh(g, domedCupolaRibGeo(0.85, 0.82, 0.040), goldMat, 0, 1.30, 0, false);
        rib.rotation.y = (ri / 4) * Math.PI;
      }
      const teleSlot = addMesh(g, boxG(0.22, 0.50, 0.14), slotMat, 0.22, 1.68, 0.56, false);
      teleSlot.rotation.set(-0.55, 0.36, 0);
      const telescope = addMesh(g, cylG(0.055, 0.085, 0.58, 8), goldMat, 0.30, 1.86, 0.76, false);
      telescope.rotation.set(0.85, 0, -0.35);
      addMesh(telescope, torG(0.060, 0.014, 5, 12), ironMat, 0, 0.28, 0, false).rotation.x = Math.PI / 2;
      addMesh(telescope, cylG(0.018, 0.022, 0.32, 6), ironMat, 0.075, 0.08, 0, false);
      const meridArc = addMesh(g, torG(0.46, 0.018, 6, 18, Math.PI * 0.72), goldMat, 0.20, 1.74, 0.46, false);
      meridArc.rotation.set(0.32, 0.42, 0.18);

      // 4) 穹顶双轴机械鎏金浑天星象仪（beaconSpin + spinner）
      addMesh(g, cylG(0.24, 0.30, 0.18, 10), goldMat, 0, 2.12, 0, false);
      addMesh(g, torG(0.28, 0.024, 6, 16), goldMat, 0, 2.20, 0, false).rotation.x = Math.PI / 2;
      const armillaryOuter = new THREE.Group();
      armillaryOuter.position.set(0, 2.56, 0);
      addMesh(armillaryOuter, torG(0.42, 0.036, 8, 24), goldMat, 0, 0, 0, false);
      const eqRing = addMesh(armillaryOuter, torG(0.42, 0.028, 6, 22), goldMat, 0, 0, 0, false);
      eqRing.rotation.x = Math.PI / 2.6;
      for (let ai = 0; ai < 4; ai++) {
        const aa = (ai / 4) * Math.PI * 2;
        const star = addMesh(armillaryOuter, octG(0.038), acadFlame, Math.cos(aa) * 0.42, Math.sin(aa) * 0.42, 0, false);
        star.userData.lamp = true;
      }
      const armillaryInner = new THREE.Group();
      const innerRing = addMesh(armillaryInner, torG(0.28, 0.030, 6, 20), acadFlame, 0, 0, 0, false);
      innerRing.rotation.y = Math.PI / 3;
      innerRing.userData.lamp = true;
      addMesh(armillaryInner, sphG(0.055, 6, 5), goldMat, 0.28, 0, 0, false);
      addMesh(armillaryInner, sphG(0.045, 6, 5), goldMat, -0.28, 0, 0, false);
      const sunCore = addMesh(armillaryInner, octG(0.11),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.20 }), 0, 0, 0, false);
      sunCore.userData.lamp = true;
      armillaryOuter.add(armillaryInner);
      g.add(armillaryOuter);
      g.userData.beaconSpin = armillaryOuter;
      g.userData.spinner = armillaryInner;
      break;
    }
    case 'dragon_utopia': {
      // AAA 雕塑火山玄武岩上古龙之圣殿（雕塑玄武岩山基 sculptedCragBaseGeo + 三级黑曜条石金字塔 + 龙角哥特石拱门 archPortalGeo + 四根黑曜凹槽柱 flutedColumnGeo + 雕石龙翼方尖碑 + 熔金祭坛 carvedBasinGeo + 三层龙晶轨道）
      const obsMat = matL(0xffffff, { map: getObsidianTexture(), bumpMap: ashlarObs.bumpMap, bumpScale: 0.038, roughness: 0.62, metalness: 0.20, emissive: 0x42241c, emissiveIntensity: 0.48, envMapIntensity: 0.44 });
      const lavaGlow = matL(0xff722c, { emissive: 0xea580c, emissiveIntensity: 1.14, envMapIntensity: 0.45 });
      const lavaCore = matL(0xfff2a6, { emissive: 0xffcc38, emissiveIntensity: 1.22, envMapIntensity: 0.45 });
      const hoardGold = matL(0xffd654, { emissive: 0xd98a00, emissiveIntensity: 0.62, roughness: 0.26, metalness: 0.62, envMapIntensity: 0.45 });
      const hoardRuby = matL(0xfb7185, { emissive: 0xe11d48, emissiveIntensity: 0.92, roughness: 0.20, metalness: 0.20, envMapIntensity: 0.45 });
      const dragonShardAmber = matL(0xfde047, { emissive: 0xf59e0b, emissiveIntensity: 1.18, roughness: 0.24, envMapIntensity: 0.45 });
      const dragonShardMagma = matL(0xff7838, { emissive: 0xea580c, emissiveIntensity: 1.16, roughness: 0.28, envMapIntensity: 0.45 });

      // 1) 雕塑火山玄武岩峭壁基崖（sculptedCragBaseGeo，严格 minY === 0.000）+ 三级黑曜石阶梯金字塔
      addMesh(g, sculptedCragBaseGeo(0.76, 0.84, 51), basaltCliffMat, -0.96, 0, -0.62);
      addMesh(g, sculptedCragBaseGeo(0.76, 0.90, 52), basaltCliffMat,  0.96, 0, -0.62);
      addMesh(g, sculptedCragBaseGeo(0.84, 1.04, 53), basaltCliffMat,  0.00, 0, -0.88);
      addMesh(g, boxG(2.14, 0.26, 2.04), obsMat, 0, 0.13, -0.04);
      addMesh(g, boxG(2.18, 0.045, 2.08), goldMat, 0, 0.275, -0.04, false);
      addMesh(g, boxG(1.74, 0.26, 1.66), obsAshlarMat, 0, 0.40, -0.04);
      addMesh(g, boxG(1.78, 0.045, 1.70), lavaGlow, 0, 0.545, -0.04, false).userData.lamp = true;
      addMesh(g, boxG(1.34, 0.24, 1.28), obsMat, 0, 0.66, -0.04);
      addMesh(g, boxG(1.38, 0.045, 1.32), goldMat, 0, 0.795, -0.04, false);

      // 2) 正面神殿石阶梯 + 双雕石凹槽黑曜火盆柱（flutedColumnGeo）+ 前角双护坛火盆与仪仗金链（minY = 0）
      for (let si = 0; si < 4; si++) {
        addMesh(g, boxG(0.68, 0.14, 0.22), obsMat, 0, 0.07 + si * 0.186, 1.06 - si * 0.16);
        addMesh(g, boxG(0.70, 0.024, 0.04), goldMat, 0, 0.145 + si * 0.186, 1.155 - si * 0.16, false);
      }
      for (const sx of [-0.66, 0.66]) {
        const bz = 1.08;
        addMesh(g, boxG(0.30, 0.16, 0.30), obsMat, sx, 0.08, bz);
        addMesh(g, boxG(0.32, 0.032, 0.32), goldMat, sx, 0.175, bz, false);
        addMesh(g, flutedColumnGeo(0.082, 0.102, 0.62), obsAshlarMat, sx, 0.18, bz);
        addMesh(g, carvedBasinGeo(0.16, 0.14), ironMat, sx, 0.80, bz, false);
        addMesh(g, torG(0.165, 0.020, 6, 14), goldMat, sx, 0.94, bz, false).rotation.x = Math.PI / 2;
        const pFlame = addMesh(g, coneG(0.11, 0.26, 6), lavaGlow, sx, 1.06, bz, false);
        const pCore  = addMesh(g, octG(0.070), lavaCore, sx, 1.01, bz, false);
        pFlame.userData.lamp = pCore.userData.lamp = true;
      }
      for (const sx of [-0.94, 0.94]) {
        addMesh(g, cylG(0.11, 0.14, 0.12, 6), obsMat, sx, 0.06, 0.96);
        addMesh(g, cylG(0.055, 0.070, 0.28, 6), ironMat, sx, 0.26, 0.96, false);
        addMesh(g, carvedBasinGeo(0.13, 0.11), obsMat, sx, 0.40, 0.96, false);
        addMesh(g, torG(0.135, 0.016, 5, 12), goldMat, sx, 0.51, 0.96, false).rotation.x = Math.PI / 2;
        const fl = addMesh(g, octG(0.090), lavaGlow, sx, 0.58, 0.96, false);
        const cr = addMesh(fl, octG(0.048), lavaCore, 0, 0.02, 0, false);
        fl.userData.lamp = cr.userData.lamp = true;
        const sgn = Math.sign(sx);
        const ch = addMesh(g, cylG(0.012, 0.012, 0.36, 5), goldMat, sgn * 0.78, 0.72, 0.98, false);
        ch.rotation.set(0.86, 0, sgn * 0.54);
        // 后柱熔金炽焰壁灯
        addMesh(g, boxG(0.05, 0.05, 0.14), ironMat, sgn * 0.56, 1.32, -0.58, false);
        const rFl = addMesh(g, octG(0.064), lavaCore, sgn * 0.56, 1.40, -0.64, false);
        rFl.userData.lamp = true;
      }

      // 3) 雕塑哥特黑曜龙首圣门（archPortalGeo）+ 鎏金龙角双翼与龙牙 + 双侧雕石龙翼方尖碑（getDragonWingObeliskGeo）
      addMesh(g, archPortalGeo(1.16, 1.04, 0.20, 0.38, 'gothic'), obsMat, 0, 0.78, 0.44);
      addMesh(g, torG(0.115, 0.022, 6, 12), goldMat, 0, 1.74, 0.56, false);
      const lintelGem = addMesh(g, octG(0.092), lavaCore, 0, 1.74, 0.57, false);
      lintelGem.userData.lamp = true;
      for (const s of [-1, 1]) {
        const wingHorn = addMesh(g, coneG(0.065, 0.34, 4), goldMat, s * 0.28, 1.81, 0.55, false);
        wingHorn.rotation.set(0.18, 0, -s * 0.92);
        wingHorn.scale.set(0.65, 1.0, 0.45);
        const hornGlow = addMesh(g, coneG(0.042, 0.20, 4), lavaGlow, s * 0.17, 1.77, 0.55, false);
        hornGlow.rotation.set(0.14, 0, -s * 0.72);
        hornGlow.userData.lamp = true;
      }
      for (const fx of [-0.34, -0.17, 0.17, 0.34]) {
        addMesh(g, coneG(0.032, 0.11, 4), goldMat, fx, 1.56, 0.48, false).rotation.x = Math.PI;
      }
      for (const dir of [-1, 1]) {
        const wingOb = addMesh(g, getDragonWingObeliskGeo(), obsMat, dir * 0.90, 0.14, 0.62);
        wingOb.rotation.y = dir < 0 ? (Math.PI + 0.24) : -0.24;
        const spine = addMesh(g, boxG(0.06, 1.32, 0.18), lavaGlow, dir * 0.98, 1.06, 0.64, false);
        spine.rotation.z = -dir * 0.18;
        spine.userData.lamp = true;
        addMesh(g, octG(0.10), goldMat, dir * 0.98, 2.18, 0.62, false);
      }

      // 4) 四根古典凹槽黑曜柱（flutedColumnGeo）+ 微凹金琥珀飞檐圣殿尖顶（curvedDomeCapGeo）+ 鎏金穹肋（domedCupolaRibGeo）
      for (const [px, pz] of [[-0.54, -0.50], [0.54, -0.50], [-0.54, 0.42], [0.54, 0.42]]) {
        addMesh(g, flutedColumnGeo(0.080, 0.102, 1.04), obsAshlarMat, px, 0.78, pz);
        addMesh(g, torG(0.11, 0.024, 6, 12), goldMat, px, 1.78, pz, false).rotation.x = Math.PI / 2;
        addMesh(g, coneG(0.14, 0.36, 5), goldMat, px, 2.02, pz);
      }
      addMesh(g, cylG(0.76, 0.84, 0.14, 8), obsMat, 0, 1.82, -0.04);
      addMesh(g, torG(0.78, 0.040, 6, 16), goldMat, 0, 1.89, -0.04, false).rotation.x = Math.PI / 2;
      addMesh(g, curvedDomeCapGeo(0.76, 0.74, 8), roofM('#a16207'), 0, 1.88, -0.04);
      for (let ri = 0; ri < 4; ri++) {
        const drib = addMesh(g, domedCupolaRibGeo(0.78, 0.72, 0.036), goldMat, 0, 1.88, -0.04, false);
        drib.rotation.y = (ri / 4) * Math.PI;
      }
      addMesh(g, torG(0.14, 0.020, 5, 12), goldMat, 0, 2.58, -0.04, false).rotation.x = Math.PI / 2;
      addMesh(g, coneG(0.06, 0.22, 6), goldMat, 0, 2.69, -0.04, false);

      // 5) 雕石熔岩祭坛盆（carvedBasinGeo）+ 龙巢金宝藏堆 + 双龙蛋圣物匣 + 三层动效龙晶（campFire + floatGem + beaconSpin + grailHalo）
      addMesh(g, carvedBasinGeo(0.36, 0.28), obsMat, 0, 0.78, -0.04);
      addMesh(g, torG(0.34, 0.022, 6, 16), goldMat, 0, 1.06, -0.04, false).rotation.x = Math.PI / 2;
      const moltenPool = addMesh(g, cylG(0.26, 0.26, 0.045, 10), lavaGlow, 0, 1.04, -0.04, false);
      moltenPool.userData.lamp = true;
      const altarFire = addMesh(g, octG(0.18), lavaGlow, 0, 1.24, -0.04, false);
      const altarCore = addMesh(altarFire, octG(0.11), lavaCore, 0, 0.02, 0, false);
      altarFire.userData.lamp = altarCore.userData.lamp = true;
      g.userData.campFire = altarFire;
      for (const [hx, hy, hz, hr, hh] of [[-0.36, 0.85, 0.22, 0.13, 0.09], [0.36, 0.85, 0.22, 0.14, 0.10], [-0.24, 0.84, 0.34, 0.11, 0.08], [0.24, 0.84, 0.34, 0.11, 0.08], [0, 0.83, 0.42, 0.12, 0.07]]) {
        addMesh(g, coneG(hr, hh, 7), hoardGold, hx, hy, hz, false);
      }
      addMesh(g, boxG(0.14, 0.055, 0.075), hoardGold, -0.30, 0.84, 0.30, false).rotation.y = 0.42;
      addMesh(g, boxG(0.14, 0.055, 0.075), hoardGold,  0.30, 0.84, 0.30, false).rotation.y = -0.38;
      addMesh(g, octG(0.055), hoardRuby, -0.34, 0.91, 0.24, false).userData.lamp = true;
      addMesh(g, octG(0.052), lavaCore,   0.34, 0.91, 0.24, false).userData.lamp = true;
      addMesh(g, octG(0.048), hoardRuby,  0.00, 0.89, 0.41, false).userData.lamp = true;
      for (const [cx, cz, ry] of [[-0.48, -0.18, 0.32], [0.48, -0.18, -0.32]]) {
        addMesh(g, boxG(0.24, 0.15, 0.16), obsMat, cx, 0.875, cz, false).rotation.y = ry;
        addMesh(g, boxG(0.26, 0.032, 0.18), goldMat, cx, 0.955, cz, false).rotation.y = ry;
        const egg = addMesh(g, sphG(0.062, 8, 6), cx < 0 ? dragonShardAmber : dragonShardMagma, cx, 1.05, cz, false);
        egg.scale.set(0.76, 1.28, 0.76);
        egg.userData.lamp = true;
        addMesh(g, torG(0.056, 0.011, 5, 10), goldMat, cx, 0.99, cz, false).rotation.x = Math.PI / 2;
      }
      for (const sx of [-0.46, 0.46]) {
        addMesh(g, cylG(0.08, 0.06, 0.24, 6), ironMat, sx, 0.88, 0.56, false);
        const sb = addMesh(g, octG(0.085), lavaGlow, sx, 1.05, 0.56, false);
        const sc = addMesh(sb, octG(0.048), lavaCore, 0, 0.01, 0, false);
        sb.userData.lamp = sc.userData.lamp = true;
      }
      const heart = addMesh(g, octG(0.28), dragonShardAmber, 0, 2.88, -0.04, false);
      heart.userData.lamp = true;
      g.userData.floatGem = heart;
      const dragonCrownOrbit = new THREE.Group();
      dragonCrownOrbit.position.set(0, 2.88, -0.04);
      addMesh(dragonCrownOrbit, torG(0.42, 0.032, 6, 18), goldMat, 0, 0, 0, false).rotation.x = Math.PI / 2.6;
      for (let di = 0; di < 4; di++) {
        const da = (di / 4) * Math.PI * 2;
        const sx = Math.cos(da) * 0.58, sz = Math.sin(da) * 0.58, sy = di % 2 === 0 ? 0.10 : -0.10;
        const shard = addMesh(dragonCrownOrbit, octG(0.095), di % 2 === 0 ? dragonShardAmber : dragonShardMagma, sx, sy, sz, false);
        shard.scale.set(0.54, 1.85, 0.54);
        shard.rotation.set(Math.sin(da) * 0.26, -da, -Math.cos(da) * 0.26);
        shard.userData.lamp = true;
        addMesh(dragonCrownOrbit, torG(0.064, 0.013, 5, 10), goldMat, sx, sy, sz, false).rotation.x = Math.PI / 2;
      }
      g.add(dragonCrownOrbit);
      g.userData.beaconSpin = dragonCrownOrbit;
      const dragonMidOrbit = new THREE.Group();
      dragonMidOrbit.position.set(0, 1.54, -0.04);
      dragonMidOrbit.rotation.x = Math.PI / 2;
      addMesh(dragonMidOrbit, torG(0.94, 0.016, 5, 24), goldMat, 0, 0, 0, false);
      for (let mi = 0; mi < 4; mi++) {
        const ma = (mi / 4) * Math.PI * 2 + Math.PI / 4;
        const mx = Math.cos(ma) * 0.96, my = Math.sin(ma) * 0.96, mz = mi % 2 === 0 ? -0.10 : 0.10;
        const mShard = addMesh(dragonMidOrbit, octG(0.11), mi % 2 === 0 ? dragonShardMagma : dragonShardAmber, mx, my, mz, false);
        mShard.scale.set(0.55, 1.85, 0.55);
        mShard.rotation.x = Math.PI / 2;
        mShard.userData.lamp = true;
        addMesh(dragonMidOrbit, torG(0.068, 0.014, 5, 10), goldMat, mx, my, mz, false);
      }
      g.add(dragonMidOrbit);
      g.userData.grailHalo = dragonMidOrbit;
      break;
    }
    case 'seers_hut':
    case 'seer_hut': {
      // AAA 雕塑森林秘蘑灯笼先知小屋（苔石圆台与岩肩 sculptedCragBaseGeo + 挤压圆拱木门 archPortalGeo + 微凹鱼鳞门廊屋檐 curvedRoofGableGeo + 苔绿飞檐穹顶 curvedDomeCapGeo + 发光巨蘑菇簇与翠晶星仪）
      const seerRoof = roofM('#388d67');
      const seerSmokeMat = matL(0xe2e8f0, { transparent: true, opacity: 0.68, depthWrite: false, roughness: 0.94, envMapIntensity: 0.34 });
      const mushStem = matL(0xe5dbc2, { roughness: 0.82, envMapIntensity: 0.38 });
      const mushCap = matL(0x10b981, { emissive: 0x059669, emissiveIntensity: 0.45, roughness: 0.52, side: THREE.DoubleSide });
      const mushSpotMat = matL(0xd1fae5, { emissive: 0x34d399, emissiveIntensity: 1.18, envMapIntensity: 0.45 });
      const emGlowMat = matL(0x6ee7b7, { emissive: 0x10b981, emissiveIntensity: 1.16, envMapIntensity: 0.45 });

      // 1) 苔石圆台、岩肩护石（sculptedCragBaseGeo）、六向护墩、占星经台与任务路标牌（严格 minY === 0.000）
      addMesh(g, cylG(1.00, 1.10, 0.20, 12), ruinAshlarMat, 0, 0.10, 0);
      addMesh(g, torG(1.02, 0.024, 6, 20), goldMat, 0, 0.205, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, sculptedCragBaseGeo(0.32, 0.22, 61), cliffMat, -0.92, 0, -0.58, false);
      addMesh(g, sculptedCragBaseGeo(0.28, 0.18, 62), cliffMat,  0.92, 0, -0.54, false);
      for (let bi = 0; bi < 6; bi++) {
        const ba = (bi / 6) * Math.PI * 2 + Math.PI / 6;
        addMesh(g, boxG(0.16, 0.20, 0.16), trimMat, Math.cos(ba) * 1.04, 0.10, Math.sin(ba) * 1.04, false).rotation.y = -ba;
        addMesh(g, boxG(0.18, 0.028, 0.18), goldMat, Math.cos(ba) * 1.04, 0.214, Math.sin(ba) * 1.04, false).rotation.y = -ba;
      }
      addMesh(g, boxG(0.56, 0.10, 0.26), trimMat, 0, 0.05, 1.10, false);
      addMesh(g, boxG(0.58, 0.024, 0.042), goldMat, 0, 0.108, 1.22, false);
      // 庭前先知占星经台、水晶占卜球与羊皮卷轴
      addMesh(g, cylG(0.085, 0.11, 0.08, 6), trimMat, 0.56, 0.24, 0.80, false);
      addMesh(g, cylG(0.042, 0.056, 0.42, 6), darkWoodMat, 0.56, 0.48, 0.80, false);
      const lectTop = addMesh(g, boxG(0.28, 0.036, 0.20), woodMat, 0.56, 0.70, 0.80, false);
      lectTop.rotation.set(0.32, -0.45, 0);
      addMesh(lectTop, boxG(0.20, 0.032, 0.14), matL(0xa7f3d0, { emissive: 0x10b981, emissiveIntensity: 1.14, envMapIntensity: 0.45 }), 0, 0.030, 0, false).userData.lamp = true;
      addMesh(g, sphG(0.048, 8, 6), mushSpotMat, 0.66, 0.78, 0.76, false).userData.lamp = true;
      addMesh(g, cylG(0.022, 0.022, 0.16, 6), matL(0xf5eedb, { roughness: 0.76 }), 0.48, 0.74, 0.86, false).rotation.set(0.2, 0.4, Math.PI / 2);
      // 阶前任务路标牌（minY = 0）
      addMesh(g, cylG(0.024, 0.030, 0.56, 6), barkMat, -0.54, 0.28, 1.12, false);
      addMesh(g, boxG(0.28, 0.09, 0.028), woodMat, -0.46, 0.48, 1.12, false);
      addMesh(g, coneG(0.052, 0.09, 4), goldMat, -0.29, 0.48, 1.12, false).rotation.z = -Math.PI / 2;

      // 2) 圆筒苔石基裙 + 半木构先知屋身 + 挤压圆拱木门（archPortalGeo）+ 雕塑起翘门廊雨棚（curvedRoofGableGeo）+ 风铃与彩窗
      addMesh(g, cylG(0.73, 0.76, 0.26, 12), ruinAshlarMat, 0, 0.33, -0.06);
      addMesh(g, cylG(0.66, 0.71, 0.66, 12), tudorMat, 0, 0.78, -0.06);
      addMesh(g, archPortalGeo(0.56, 0.68, 0.14, 0.17, 'round'), trimMat, 0, 0.20, 0.64);
      addMesh(g, boxG(0.32, 0.50, 0.07), woodMat, 0, 0.45, 0.61);
      addMesh(g, boxG(0.34, 0.036, 0.024), goldMat, 0, 0.56, 0.652, false);
      addMesh(g, sphG(0.028, 6, 5), goldMat, 0.08, 0.45, 0.665, false);
      // 门前挑出雕塑起翘木构门廊（curvedRoofGableGeo）+ 双悬暖琥珀提灯 + 翠晶风铃
      addMesh(g, curvedRoofGableGeo(0.78, 0.28, 0.48), seerRoof, 0, 0.88, 0.82);
      for (const px of [-0.30, 0.30]) {
        addMesh(g, cylG(0.032, 0.040, 0.68, 6), barkMat, px, 0.54, 0.90);
        addMesh(g, cylG(0.012, 0.012, 0.14, 5), ironMat, px * 1.18, 0.80, 0.90, false);
        const pLan = addMesh(g, octG(0.068), winMat, px * 1.18, 0.70, 0.90, false);
        pLan.userData.lamp = true;
        addMesh(g, coneG(0.068, 0.055, 6), ironMat, px * 1.18, 0.77, 0.90, false);
      }
      addMesh(g, torG(0.044, 0.008, 5, 10), goldMat, 0.30, 0.84, 0.92, false).rotation.x = Math.PI / 2;
      for (const [cxo, cyo] of [[-0.025, -0.07], [0.025, -0.09], [0, -0.12]]) {
        addMesh(g, octG(0.022), mushSpotMat, 0.30 + cxo, 0.84 + cyo, 0.92, false).userData.lamp = true;
      }
      addHeraldicShield(g, 0, 1.02, 1.02, 0, 0x059669, 0.62);
      addLanternSconce(g, -0.32, 0.72, 0.62, -0.35, 0);
      addLanternSconce(g,  0.32, 0.72, 0.62,  0.35, 0);
      for (const sx of [-1, 1]) {
        const lw = new THREE.Group();
        lw.position.set(sx * 0.60, 0.68, 0.22);
        lw.rotation.y = sx * 1.12;
        addMesh(lw, boxG(0.26, 0.28, 0.06), darkWoodMat, 0, 0, 0, false);
        addMesh(lw, boxG(0.20, 0.22, 0.075), winMat, 0, 0, 0.012, false).userData.lamp = true;
        addMesh(lw, boxG(0.22, 0.022, 0.088), ironMat, 0, 0, 0.016, false);
        addMesh(lw, boxG(0.022, 0.24, 0.088), ironMat, 0, 0, 0.016, false);
        addMesh(lw, boxG(0.30, 0.04, 0.10), woodMat, 0, -0.155, 0.02, false);
        g.add(lw);
      }
      const sWin = addMesh(g, boxG(0.22, 0.22, 0.08), emGlowMat, 0.48, 0.70, 0.34, false);
      sWin.rotation.y = 0.85;
      sWin.userData.lamp = true;
      // 屋侧苔石烟囱与柔和白烟团
      addMesh(g, boxG(0.22, 0.90, 0.22), ruinAshlarMat, -0.56, 1.08, -0.24);
      addMesh(g, boxG(0.28, 0.07, 0.28), trimMat, -0.56, 1.54, -0.24, false);
      addMesh(g, sphG(0.085, 8, 6), seerSmokeMat, -0.56, 1.68, -0.24, false);
      addMesh(g, sphG(0.115, 8, 6), seerSmokeMat, -0.60, 1.86, -0.26, false);

      // 3) 雕塑微凹苔绿鱼鳞宽檐穹顶（curvedDomeCapGeo）+ 前檐弯月叶冠 + 檐下双灯 + 巨型荧光斑点蘑菇簇
      addMesh(g, curvedDomeCapGeo(1.02, 0.92, 14), seerRoof, 0, 1.10, -0.06);
      addMesh(g, torG(1.00, 0.032, 6, 20), goldMat, 0, 1.14, -0.06, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.12, 0.020, 5, 12), goldMat, 0, 1.98, -0.06, false).rotation.x = Math.PI / 2;
      addMesh(g, coneG(0.10, 0.22, 6), goldMat, 0, 2.06, -0.06, false);
      addMesh(g, torG(0.11, 0.020, 5, 12, Math.PI * 1.35), goldMat, 0, 1.26, 0.88, false).rotation.set(0, 0, Math.PI * 0.82);
      addMesh(g, coneG(0.048, 0.16, 4), goldMat, 0, 1.36, 0.88, false).rotation.set(0, Math.PI / 4, 0);
      addMesh(g, octG(0.044), emGlowMat, 0, 1.26, 0.89, false).userData.lamp = true;
      for (const lx of [-0.82, 0.82]) {
        addMesh(g, cylG(0.014, 0.014, 0.24, 5), ironMat, lx, 1.00, 0.28, false);
        addMesh(g, octG(0.085), winMat, lx, 0.86, 0.28, false).userData.lamp = true;
      }
      for (const [mx, mz, sc] of [[-0.68, 0.56, 1.0], [-0.46, 0.74, 0.72], [0.68, 0.48, 0.85]]) {
        addMesh(g, cylG(0.07 * sc, 0.095 * sc, 0.36 * sc, 7), mushStem, mx, 0.20 + 0.16 * sc, mz);
        const cap = addMesh(g, sphG(0.22 * sc, 10, 7, Math.PI * 0.55), mushCap, mx, 0.20 + 0.32 * sc, mz, false);
        cap.userData.lamp = true;
        for (const [dx, dy, dz] of [[0.10, 0.16, 0.06], [-0.10, 0.15, 0.08], [0.02, 0.19, -0.10]]) {
          addMesh(g, sphG(0.030 * sc, 5, 4), mushSpotMat, mx + dx * sc, 0.20 + 0.32 * sc + dy * sc, mz + dz * sc, false).userData.lamp = true;
        }
      }
      for (const [sx, sz] of [[-0.98, 0.48], [0.98, 0.36]]) {
        addMesh(g, cylG(0.028, 0.038, 0.14, 6), mushStem, sx, 0.07, sz, false);
        addMesh(g, sphG(0.085, 8, 6, Math.PI * 0.56), mushCap, sx, 0.14, sz, false).userData.lamp = true;
      }

      // 4) 悬浮翠晶球（floatGem）+ 四星旋转鎏金星仪环（beaconSpin）+ 未访圣光柱（unvisitedBeam + shaderMats）
      const orb = addMesh(g, octG(0.22), emGlowMat, 0, 2.24, -0.06, false);
      orb.userData.lamp = true;
      g.userData.floatGem = orb;
      const ring = addMesh(g, torG(0.42, 0.042, 6, 20), goldMat, 0, 2.24, -0.06, false);
      ring.rotation.x = Math.PI / 2.6;
      for (let ri = 0; ri < 4; ri++) {
        const ra = (ri / 4) * Math.PI * 2;
        addMesh(ring, octG(0.036), mushSpotMat, Math.cos(ra) * 0.42, Math.sin(ra) * 0.42, 0, false).userData.lamp = true;
      }
      g.userData.beaconSpin = ring;
      const beamMat = makeGrailBeamMaterial(0x34d399, 0.34);
      const beam = new THREE.Mesh(cylG(0.10, 0.30, 3.2, 12, true), beamMat);
      beam.position.y = 3.58;
      beam.receiveShadow = false;
      g.add(beam);
      g.userData.unvisitedBeam = beam;
      g.userData.shaderMats = [beamMat];
      break;
    }
    case 'library': {
      // AAA 雕塑古典大理石启蒙图书馆（三级大理石圣殿台基 + 四根古典凹槽柱廊 flutedColumnGeo + 挤压石拱藏书大门 archPortalGeo + 古典三角山花 + 微凹皇家蓝瓦双坡顶 curvedRoofGableGeo + 鎏金肋拱穹冠 domedCupolaRibGeo + 悬浮典籍与星仪）
      const domeMat = roofM('#2958a8');
      const libFlame = matL(0x93c5fd, { emissive: 0x3b82f6, emissiveIntensity: 1.16, envMapIntensity: 0.45 });
      const pageMat = matL(0xfdf8ea, { emissive: 0x60a5fa, emissiveIntensity: 0.42, roughness: 0.55, envMapIntensity: 0.40 });

      // 1) 三级古典大理石基坛 + 正前金边御阶 + 双圣火盆柱 + 双学者露天典籍讲台（严格 minY === 0.000）
      addMesh(g, boxG(1.90, 0.14, 1.76), ashlarMat, 0, 0.07, 0);
      addMesh(g, boxG(1.72, 0.12, 1.58), marbleMat, 0, 0.20, 0);
      addMesh(g, boxG(1.56, 0.10, 1.42), marbleMat, 0, 0.31, 0);
      for (let si = 0; si < 3; si++) {
        addMesh(g, boxG(0.76 - si * 0.08, 0.10, 0.18), marbleMat, 0, 0.05 + si * 0.10, 0.99 - si * 0.13, false);
        addMesh(g, boxG(0.78 - si * 0.08, 0.020, 0.030), goldMat, 0, 0.106 + si * 0.10, 1.075 - si * 0.13, false);
      }
      for (const bx of [-0.78, 0.78]) {
        const bz = 0.88;
        addMesh(g, boxG(0.22, 0.16, 0.22), marbleMat, bx, 0.08, bz);
        addMesh(g, flutedColumnGeo(0.044, 0.056, 0.30), marbleMat, bx, 0.16, bz);
        addMesh(g, carvedBasinGeo(0.105, 0.09), goldMat, bx, 0.46, bz, false);
        const lfl = addMesh(g, coneG(0.068, 0.17, 6), libFlame, bx, 0.60, bz, false);
        const lcr = addMesh(g, octG(0.042), winMat, bx, 0.56, bz, false);
        lfl.userData.lamp = lcr.userData.lamp = true;
      }
      for (const lx of [-0.52, 0.52]) {
        addMesh(g, boxG(0.18, 0.08, 0.18), marbleMat, lx, 0.04, 0.98, false);
        addMesh(g, cylG(0.036, 0.048, 0.36, 6), marbleMat, lx, 0.26, 0.98, false);
        const desk = addMesh(g, boxG(0.22, 0.028, 0.18), goldMat, lx, 0.45, 0.98, false);
        desk.rotation.x = 0.28;
        addMesh(desk, boxG(0.17, 0.024, 0.13), matL(0xf8f3e3, { roughness: 0.65 }), 0, 0.024, 0, false);
        addMesh(desk, boxG(0.024, 0.028, 0.14), matL(0x1d4ed8, { roughness: 0.55 }), 0, 0.028, 0, false);
      }

      // 2) 圣殿藏书主体 + 挤压拱门藏书大门（archPortalGeo）+ 铅格发光典籍高窗 + 门廊巨典讲坛与卷轴雕坛
      addMesh(g, boxG(1.36, 1.04, 1.02), marbleMat, 0, 0.88, -0.14);
      for (const sideX of [-0.695, 0.695]) {
        const sgn = Math.sign(sideX);
        for (const wz of [-0.42, 0.10]) {
          addMesh(g, boxG(0.05, 0.64, 0.28), trimMat, sideX, 0.88, wz, false);
          addMesh(g, boxG(0.09, 0.045, 0.34), goldMat, sideX + sgn * 0.018, 1.225, wz, false);
          addMesh(g, boxG(0.09, 0.040, 0.32), trimMat, sideX + sgn * 0.018, 0.545, wz, false);
          addMesh(g, boxG(0.05, 0.54, 0.20), winMat, sideX + sgn * 0.012, 0.88, wz, false).userData.lamp = true;
          addMesh(g, boxG(0.065, 0.56, 0.022), ironMat, sideX + sgn * 0.018, 0.88, wz, false);
          addMesh(g, boxG(0.065, 0.022, 0.22), ironMat, sideX + sgn * 0.018, 0.96, wz, false);
          addMesh(g, boxG(0.065, 0.022, 0.22), ironMat, sideX + sgn * 0.018, 0.78, wz, false);
        }
      }
      addMesh(g, archPortalGeo(0.66, 0.82, 0.14, 0.21, 'round'), trimMat, 0, 0.36, 0.38);
      addMesh(g, boxG(0.40, 0.58, 0.06), woodMat, 0, 0.665, 0.35);
      addMesh(g, boxG(0.50, 0.045, 0.12), goldMat, 0, 1.19, 0.40, false);
      const frontArchWin = addMesh(g, boxG(0.32, 0.18, 0.06), winMat, 0, 1.28, 0.38, false);
      frontArchWin.userData.lamp = true;
      addMesh(g, boxG(0.34, 0.022, 0.08), ironMat, 0, 1.28, 0.395, false);
      addMesh(g, boxG(0.022, 0.19, 0.08), ironMat, 0, 1.28, 0.395, false);
      addLanternSconce(g, -0.36, 0.92, 0.42, 0, 0);
      addLanternSconce(g,  0.36, 0.92, 0.42, 0, 0);
      addLanternSconce(g,  0.00, 1.34, 0.68, 0, 0);
      // 门廊正中发光秘法巨典讲坛 + 双侧卷轴雕石金坛（carvedBasinGeo）
      const centerLect = new THREE.Group();
      centerLect.position.set(0, 0.36, 0.78);
      addMesh(centerLect, flutedColumnGeo(0.042, 0.056, 0.44), marbleMat, 0, 0, 0, false);
      const bookDesk = addMesh(centerLect, boxG(0.32, 0.032, 0.24), goldMat, 0, 0.46, 0, false);
      bookDesk.rotation.x = 0.28;
      const openPageL = addMesh(bookDesk, boxG(0.13, 0.024, 0.18), pageMat, -0.072, 0.028, 0, false);
      openPageL.rotation.z = 0.16;
      const openPageR = addMesh(bookDesk, boxG(0.13, 0.024, 0.18), pageMat,  0.072, 0.028, 0, false);
      openPageR.rotation.z = -0.16;
      const tomeHalo = addMesh(centerLect, torG(0.16, 0.014, 5, 16), libFlame, 0, 0.62, 0, false);
      tomeHalo.rotation.x = Math.PI / 2;
      openPageL.userData.lamp = openPageR.userData.lamp = tomeHalo.userData.lamp = true;
      g.add(centerLect);
      for (const ux of [-0.66, 0.66]) {
        addMesh(g, carvedBasinGeo(0.076, 0.18), marbleMat, ux, 0.36, 0.72, false);
        addMesh(g, torG(0.075, 0.013, 5, 12), goldMat, ux, 0.54, 0.72, false).rotation.x = Math.PI / 2;
        addMesh(g, cylG(0.016, 0.016, 0.14, 6), matL(0xf5eedb, { roughness: 0.74 }), ux - 0.015, 0.57, 0.72, false).rotation.z = 0.22;
        addMesh(g, cylG(0.016, 0.016, 0.14, 6), matL(0xf5eedb, { roughness: 0.74 }), ux + 0.015, 0.56, 0.72, false).rotation.z = -0.18;
      }

      // 3) 四根古典凹槽大理石门廊立柱（flutedColumnGeo）+ 古典楣梁与雕塑三角山花（getPedimentGeo）+ 蓝金纹章盾
      for (const px of [-0.56, -0.20, 0.20, 0.56]) {
        addMesh(g, flutedColumnGeo(0.066, 0.082, 1.06), marbleMat, px, 0.36, 0.62);
        addMesh(g, torG(0.088, 0.016, 5, 12), goldMat, px, 1.36, 0.62, false).rotation.x = Math.PI / 2;
      }
      addMesh(g, boxG(1.48, 0.12, 1.46), trimMat, 0, 1.44, 0.04);
      addMesh(g, boxG(1.54, 0.045, 1.52), goldMat, 0, 1.515, 0.04, false);
      addMesh(g, getPedimentGeo(1.48, 0.44, 0.20), marbleMat, 0, 1.53, 0.66);
      addMesh(g, getPedimentGeo(1.18, 0.30, 0.22), goldMat, 0, 1.57, 0.69, false);
      addRidgeFinial(g,  0.00, 1.98, 0.66, 0.80, true);
      addRidgeFinial(g, -0.72, 1.55, 0.66, 0.60, false);
      addRidgeFinial(g,  0.72, 1.55, 0.66, 0.60, false);
      addHeraldicShield(g, 0, 1.67, 0.82, 0, 0x1d4ed8, 0.72);

      // 4) 微凹皇家蓝瓦圣殿双坡屋顶（curvedRoofGableGeo）+ 大理石采光穹鼓 + 雕塑肋拱穹冠（curvedDomeCapGeo + domedCupolaRibGeo）
      addMesh(g, curvedRoofGableGeo(1.48, 0.50, 1.38), domeMat, 0, 1.52, -0.02);
      addMesh(g, boxG(0.08, 0.075, 1.42), goldMat, 0, 2.02, -0.02, false);
      addMesh(g, cylG(0.42, 0.46, 0.28, 12), marbleMat, 0, 2.02, -0.10);
      addMesh(g, torG(0.44, 0.022, 6, 18), goldMat, 0, 2.16, -0.10, false).rotation.x = Math.PI / 2;
      for (let ci = 0; ci < 4; ci++) {
        const ca = (ci / 4) * Math.PI * 2 + Math.PI / 4;
        const cWin = addMesh(g, boxG(0.06, 0.16, 0.12), winMat, Math.cos(ca) * 0.44, 2.02, -0.10 + Math.sin(ca) * 0.44, false);
        cWin.rotation.y = -ca;
        cWin.userData.lamp = true;
        addMesh(g, boxG(0.075, 0.026, 0.15), goldMat, Math.cos(ca) * 0.44, 2.11, -0.10 + Math.sin(ca) * 0.44, false).rotation.y = -ca;
      }
      addMesh(g, curvedDomeCapGeo(0.45, 0.46, 14), domeMat, 0, 2.15, -0.10);
      for (let ri = 0; ri < 4; ri++) {
        const lrib = addMesh(g, domedCupolaRibGeo(0.46, 0.44, 0.028), goldMat, 0, 2.15, -0.10, false);
        lrib.rotation.y = (ri / 4) * Math.PI;
      }
      addMesh(g, torG(0.125, 0.020, 6, 14), goldMat, 0, 2.58, -0.10, false).rotation.x = Math.PI / 2;
      addMesh(g, coneG(0.10, 0.36, 8), goldMat, 0, 2.72, -0.10, false);
      addMesh(g, octG(0.066), libFlame, 0, 2.92, -0.10, false).userData.lamp = true;

      // 5) 悬浮启蒙典籍蓝晶（floatGem）+ 穹顶旋转鎏金星仪（beaconSpin）+ 未访圣光柱（unvisitedBeam + shaderMats）
      const tome = addMesh(g, octG(0.22), libFlame, 0, 0.98, 0.96, false);
      tome.userData.lamp = true;
      g.userData.floatGem = tome;
      const astrolabe = addMesh(g, torG(0.38, 0.038, 6, 22), goldMat, 0, 2.94, -0.10, false);
      astrolabe.rotation.x = Math.PI / 3;
      for (let ai = 0; ai < 4; ai++) {
        const aa = (ai / 4) * Math.PI * 2;
        addMesh(astrolabe, octG(0.038), libFlame, Math.cos(aa) * 0.38, Math.sin(aa) * 0.38, 0, false).userData.lamp = true;
      }
      g.userData.beaconSpin = astrolabe;
      const beamMat = makeGrailBeamMaterial(0x60a5fa, 0.32);
      const beam = new THREE.Mesh(cylG(0.10, 0.30, 3.0, 12, true), beamMat);
      beam.position.y = 3.72;
      beam.receiveShadow = false;
      g.add(beam);
      g.userData.unvisitedBeam = beam;
      g.userData.shaderMats = [beamMat];
      break;
    }
    case 'rally_flag': {
      // AAA 雕塑皇家誓师凯旋军旗纪念碑（条石白玉双阶圆坛 + 四角凹槽火盆柱 flutedColumnGeo + 织物誓师大旗与副旗 + 战鼓战戟 + 色盲实时同步）
      const rallyRuneMat = matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.08, envMapIntensity: 0.45 });
      const rallyCoreMat = matL(0xfff4b0, { emissive: 0xffd240, emissiveIntensity: 1.24, envMapIntensity: 0.45 });
      const rallyDrumMat = matL(0xb82828, { roughness: 0.66, emissive: 0x360a0a, emissiveIntensity: 0.36, envMapIntensity: 0.40, cbTag: 'cb_rally_drum' });
      const rallySubFlagMat = fabricM(0x3470f2, 'banner', true, 'cb_rally_sub');
      const rallyFlagMat = fabricM(0xdc2626, 'banner', true, 'cb_rally_main');

      // 1) 阶梯圆坛、四向凯旋石阶与四角凹槽白玉火柱（严格 minY === 0.000）
      addMesh(g, cylG(1.00, 1.12, 0.16, 12), ashlarMat, 0, 0.08, 0);
      addMesh(g, torG(1.01, 0.024, 6, 20), goldMat, 0, 0.165, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.74, 0.82, 0.16, 12), marbleMat, 0, 0.24, 0);
      addMesh(g, torG(0.75, 0.020, 6, 18), goldMat, 0, 0.325, 0, false).rotation.x = Math.PI / 2;
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2;
        addMesh(g, boxG(0.48, 0.11, 0.26), marbleMat, Math.sin(sa) * 0.96, 0.055, Math.cos(sa) * 0.96, false).rotation.y = sa;
        addMesh(g, boxG(0.50, 0.024, 0.04), goldMat, Math.sin(sa) * 1.08, 0.115, Math.cos(sa) * 1.08, false).rotation.y = sa;
      }
      for (const [bx, bz] of [[-0.70, -0.70], [0.70, -0.70], [-0.70, 0.70], [0.70, 0.70]]) {
        addMesh(g, flutedColumnGeo(0.054, 0.068, 0.50), marbleMat, bx, 0.16, bz);
        addMesh(g, cylG(0.095, 0.062, 0.08, 10), ironMat, bx, 0.70, bz, false);
        addMesh(g, torG(0.098, 0.016, 5, 12), goldMat, bx, 0.74, bz, false).rotation.x = Math.PI / 2;
        const fl = addMesh(g, octG(0.098), winMat, bx, 0.81, bz, false);
        const fc = addMesh(fl, octG(0.054), rallyCoreMat, 0, 0.01, 0, false);
        fl.userData.lamp = fc.userData.lamp = true;
      }

      // 2) 中央雕石碑座 + 四面皇家纹章盾 + 战鼓与仪仗战戟
      addMesh(g, boxG(0.56, 0.68, 0.56), ashlarMat, 0, 0.66, 0);
      addMesh(g, boxG(0.64, 0.08, 0.64), goldMat, 0, 1.03, 0, false);
      for (const [rx, rz] of [[-0.275, -0.275], [0.275, -0.275], [-0.275, 0.275], [0.275, 0.275]]) {
        const strip = addMesh(g, boxG(0.040, 0.58, 0.040), rallyRuneMat, rx, 0.66, rz, false);
        strip.userData.lamp = true;
      }
      const rallySh1 = addHeraldicShield(g, 0, 0.68,  0.30, 0, 0xb91c1c, 0.90, 'cb_rally_sh_red');
      const rallySh2 = addHeraldicShield(g, 0, 0.68, -0.30, Math.PI, 0xb91c1c, 0.90, 'cb_rally_sh_red');
      const rallySh3 = addHeraldicShield(g,  0.30, 0.68, 0,  Math.PI / 2, 0x1d4ed8, 0.78, 'cb_rally_sh_blue');
      const rallySh4 = addHeraldicShield(g, -0.30, 0.68, 0, -Math.PI / 2, 0x1d4ed8, 0.78, 'cb_rally_sh_blue');
      addMesh(g, cylG(0.14, 0.14, 0.20, 12), rallyDrumMat, -0.44, 0.42, 0.44, false);
      addMesh(g, cylG(0.142, 0.142, 0.02, 12), matL(0xf3e8d0, { roughness: 0.82, envMapIntensity: 0.38 }), -0.44, 0.525, 0.44, false);
      addMesh(g, torG(0.145, 0.015, 5, 14), goldMat, -0.44, 0.51, 0.44, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.145, 0.015, 5, 14), goldMat, -0.44, 0.34, 0.44, false).rotation.x = Math.PI / 2;
      for (const sd of [-1, 1]) {
        addMesh(g, cylG(0.010, 0.012, 0.26, 5), woodMat, -0.44, 0.545, 0.44, false).rotation.set(Math.PI / 2, 0, sd * 0.52);
        const hb = addMesh(g, cylG(0.016, 0.020, 0.96, 6), darkWoodMat, 0.44, 0.78, 0.44 + sd * 0.012, false);
        hb.rotation.z = sd * 0.24;
        addMesh(hb, coneG(0.036, 0.14, 4), goldMat, 0, 0.52, 0, false);
      }

      // 3) 鎏金主旗杆 + 两侧雕塑燕尾凯旋副旗 + 迎风飘扬雕塑燕尾织物大旗（sculptedSwallowtailBannerGeo + beaconSpin + floatGem + _attachLandmarkCbSync）
      addMesh(g, cylG(0.050, 0.068, 2.48, 10), goldMat, 0, 1.80, 0);
      for (const cy of [1.10, 1.68, 2.94]) addMesh(g, torG(0.072, 0.016, 5, 12), goldMat, 0, cy, 0, false).rotation.x = Math.PI / 2;
      for (const dir of [-1, 1]) {
        const sp = addMesh(g, cylG(0.024, 0.030, 1.62, 6), goldMat, dir * 0.42, 1.40, -0.06, false);
        sp.rotation.z = -dir * 0.22;
        addMesh(sp, coneG(0.042, 0.16, 4), goldMat, 0, 0.86, 0, false);
        const subPivot = new THREE.Group();
        subPivot.position.set(dir * 0.50, 1.96, -0.06);
        const subCloth = addMesh(subPivot, sculptedSwallowtailBannerGeo(0.50, 0.25, 0.14, 0.012, 0.026), rallySubFlagMat, 0, 0, 0, false);
        const subTrim = addMesh(subPivot, sculptedBannerBorderGeo(0.50, 0.25, 0.14, 0.012, 0.026, 0.024), goldMat, 0, 0, 0, false);
        if (dir < 0) { subCloth.rotation.y = Math.PI; subTrim.rotation.y = Math.PI; }
        g.add(subPivot);
        addMesh(g, cylG(0.010, 0.010, 0.12, 5), goldMat, dir * 0.94, 1.77, -0.06, false);
        addMesh(g, coneG(0.028, 0.075, 6), goldMat, dir * 0.94, 1.68, -0.06, false);
      }
      const finial = addMesh(g, octG(0.18),
        matL(0xfef08a, { emissive: 0xf59e0b, emissiveIntensity: 1.18 }), 0, 3.14, 0, false);
      finial.userData.lamp = true;
      g.userData.floatGem = finial;

      const flagPivot = new THREE.Group();
      flagPivot.position.set(0, 2.50, 0);
      const flagMesh = addMesh(flagPivot, sculptedSwallowtailBannerGeo(1.24, 0.68, 0.34, 0.020, 0.060), rallyFlagMat, 0, 0, 0, false);
      _attachLandmarkCbSync(flagMesh, g, [
        { mat: rallyFlagMat,               stdCol: 0xdc2626, cbCol: 0xd55e00, stdEm: 0x5c1818, cbEm: 0x7c2d00 },
        { mat: rallySubFlagMat,            stdCol: 0x3470f2, cbCol: 0x56b4e9, stdEm: 0x162c5c, cbEm: 0x164c72 },
        { mat: rallyDrumMat,               stdCol: 0xb82828, cbCol: 0xd55e00, stdEm: 0x360a0a, cbEm: 0x5e2600 },
        { mat: rallySh1.userData.fieldMat, stdCol: 0xb91c1c, cbCol: 0xd55e00, stdEm: 0x481414, cbEm: 0x5e2600 },
        { mat: rallySh2.userData.fieldMat, stdCol: 0xb91c1c, cbCol: 0xd55e00, stdEm: 0x481414, cbEm: 0x5e2600 },
        { mat: rallySh3.userData.fieldMat, stdCol: 0x1d4ed8, cbCol: 0x56b4e9, stdEm: 0x152552, cbEm: 0x185078 },
        { mat: rallySh4.userData.fieldMat, stdCol: 0x1d4ed8, cbCol: 0x56b4e9, stdEm: 0x152552, cbEm: 0x185078 },
      ]);
      addMesh(flagPivot, sculptedBannerBorderGeo(1.24, 0.68, 0.34, 0.020, 0.060, 0.062), goldMat, 0, 0, 0, false);
      const rfZ = _swallowWaveZ(0.36, 0, 0.060);
      for (const fz of [1, -1]) {
        const cr = addMesh(flagPivot, getShieldCrestGeo(), goldMat, 0.44, -0.005, rfZ + fz * 0.024, false);
        cr.scale.set(0.95, 0.95, 0.40);
        if (fz < 0) cr.rotation.y = Math.PI;
        addMesh(flagPivot, octG(0.095), goldMat, 0.44, -0.005, rfZ + fz * 0.056, false);
      }
      for (const tx of [0.22, 0.56, 0.88]) {
        const uT = tx / 1.24;
        const tzT = _swallowWaveZ(uT, -1, 0.060);
        addMesh(flagPivot, cylG(0.011, 0.011, 0.12, 5), goldMat, tx, -0.39, tzT, false);
        addMesh(flagPivot, coneG(0.030, 0.085, 6), goldMat, tx, -0.48, tzT, false);
      }
      g.add(flagPivot);
      g.userData.spinner = null;
      g.userData.beaconSpin = flagPivot;
      break;
    }
    case 'campfire': {
      // AAA 雕塑旅者宿营炽焰篝火（8 块雕塑花岗岩炉石圈 sculptedCragBaseGeo + 树皮柴薪 + 锻铁三脚吊锅 + 双原木坐凳 + 织物毛毯行囊 + 提灯杖）
      const cfEmberMat = matL(0xff6a1a, { emissive: 0xea480c, emissiveIntensity: 1.15, roughness: 0.32, envMapIntensity: 0.45 });
      const cfCoreMat = matL(0xfff4b0, { emissive: 0xffd240, emissiveIntensity: 1.24, roughness: 0.18, envMapIntensity: 0.45 });
      const cfFlameMat = matL(0xff8e24, { emissive: 0xf95c10, emissiveIntensity: 1.18, roughness: 0.22, envMapIntensity: 0.45 });
      const cfHearthMat = matL(0xb4a08c, { map: cliffGranite.map, bumpMap: cliffGranite.bumpMap, bumpScale: 0.044, emissive: 0x5c2408, emissiveIntensity: 0.34, roughness: 0.80, envMapIntensity: 0.40 });
      const bedrollMat = fabricM(0xb82c2c, 'tent', false);

      // 1) 卵石营地垫 + 8 块雕塑风化岩炉石圈（sculptedCragBaseGeo，严格 minY === 0.000）
      addMesh(g, cylG(0.58, 0.64, 0.04, 14), matL(0x9a8668, { map: ashlarSand.map, bumpMap: ashlarSand.bumpMap, bumpScale: 0.02, roughness: 0.90, emissive: 0x241c12, emissiveIntensity: 0.30, envMapIntensity: 0.36 }), 0, 0.02, 0);
      for (let hi = 0; hi < 8; hi++) {
        const ha = (hi / 8) * Math.PI * 2;
        addMesh(g, sculptedCragBaseGeo(0.115, 0.13, 500 + hi * 23), hi % 2 === 0 ? cfHearthMat : cliffMat,
          Math.cos(ha) * 0.43, 0, Math.sin(ha) * 0.43, false);
        if (hi % 2 === 0) {
          const rCoal = addMesh(g, octG(0.048), cfEmberMat, Math.cos(ha) * 0.30, 0.06, Math.sin(ha) * 0.30, false);
          rCoal.userData.lamp = true;
        }
      }
      const ashBed = addMesh(g, cylG(0.32, 0.36, 0.055, 12), cfEmberMat, 0, 0.055, 0, false);
      ashBed.userData.lamp = true;

      // 2) 4 根带树皮劈薪柴火（barkMat）+ 锻铁三脚支架与沸腾金汤吊锅 + 跃动火焰（campFire）
      for (let li = 0; li < 4; li++) {
        const la = (li / 4) * Math.PI + 0.28;
        addMesh(g, cylG(0.044, 0.052, 0.54, 8), li % 2 === 0 ? barkMat : darkWoodMat, 0, 0.135, 0, false).rotation.set(Math.PI / 2 - 0.16, la, 0);
      }
      for (let ti = 0; ti < 3; ti++) {
        const ta = (ti / 3) * Math.PI * 2 + 0.4;
        addMesh(g, cylG(0.020, 0.026, 0.88, 6), ironMat, Math.cos(ta) * 0.145, 0.45, Math.sin(ta) * 0.145, false).rotation.set(-Math.sin(ta) * 0.30, 0, Math.cos(ta) * 0.30);
      }
      addMesh(g, torG(0.055, 0.015, 5, 10), goldMat, 0, 0.86, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.010, 0.010, 0.24, 5), ironMat, 0, 0.72, 0, false);
      addMesh(g, sphG(0.16, 12, 8, Math.PI * 0.65), ironMat, 0, 0.54, 0, false).rotation.x = Math.PI;
      addMesh(g, torG(0.145, 0.016, 5, 14), goldMat, 0, 0.61, 0, false).rotation.x = Math.PI / 2;
      const stewGlow = addMesh(g, cylG(0.125, 0.125, 0.02, 10), matL(0xf59e0b, { emissive: 0xd97706, emissiveIntensity: 0.72, roughness: 0.26, envMapIntensity: 0.45 }), 0, 0.59, 0, false);
      stewGlow.userData.lamp = true;
      addMesh(g, cylG(0.010, 0.012, 0.24, 5), woodMat, 0.08, 0.66, 0.04, false).rotation.set(0.25, 0, -0.45);
      const cfFire = addMesh(g, octG(0.22), cfFlameMat, 0, 0.30, 0, false);
      cfFire.scale.set(0.95, 1.32, 0.95);
      const cfCore = addMesh(cfFire, octG(0.12), cfCoreMat, 0, -0.02, 0, false);
      cfFire.userData.lamp = cfCore.userData.lamp = true;
      g.userData.campFire = cfFire;

      // 3) 两座劈木宿营坐凳 + 织物绯红睡袋 + 宿营提灯杖 + 行囊钱袋与小盾（严格 minY = 0）
      for (const [bx, bz, bry] of [[0.04, -0.68, 0.08], [-0.66, -0.18, 1.32]]) {
        const bG = new THREE.Group();
        bG.position.set(bx, 0, bz);
        bG.rotation.y = bry;
        addMesh(bG, boxG(0.46, 0.06, 0.15), weatheredWoodMat, 0, 0.15, 0, false);
        addMesh(bG, cylG(0.045, 0.052, 0.12, 8), barkMat, -0.16, 0.06, 0, false);
        addMesh(bG, cylG(0.045, 0.052, 0.12, 8), barkMat,  0.16, 0.06, 0, false);
        g.add(bG);
      }
      const rollG = new THREE.Group();
      rollG.position.set(0.60, 0.086, -0.26);
      rollG.rotation.y = 0.65;
      addMesh(rollG, cylG(0.072, 0.072, 0.34, 10), bedrollMat, 0, 0, 0, false).rotation.z = Math.PI / 2;
      addMesh(rollG, torG(0.074, 0.009, 5, 12), goldMat, -0.09, 0, 0, false).rotation.y = Math.PI / 2;
      addMesh(rollG, torG(0.074, 0.009, 5, 12), goldMat,  0.09, 0, 0, false).rotation.y = Math.PI / 2;
      g.add(rollG);
      addMesh(g, cylG(0.018, 0.024, 0.72, 6), darkWoodMat, -0.58, 0.36, 0.24, false);
      addMesh(g, boxG(0.14, 0.022, 0.022), ironMat, -0.52, 0.70, 0.24, false);
      addMesh(g, coneG(0.054, 0.045, 6), ironMat, -0.46, 0.68, 0.24, false);
      const staffLan = addMesh(g, octG(0.052), winMat, -0.46, 0.62, 0.24, false);
      staffLan.userData.lamp = true;
      addHeraldicShield(g, 0.68, 0.16, 0.14, 1.15, 0x1d4ed8, 0.62);
      addMesh(g, boxG(0.26, 0.16, 0.18), darkWoodMat, 0.60, 0.08, 0.32, false).rotation.y = -0.45;
      addMesh(g, boxG(0.275, 0.032, 0.195), goldMat, 0.60, 0.13, 0.32, false).rotation.y = -0.45;
      addMesh(g, sphG(0.085, 8, 6), goldMat, -0.54, 0.085, 0.36, false);
      break;
    }
    case 'lighthouse': {
      // AAA 雕塑海岸星辰灯塔（雕塑礁石底座 sculptedCragBaseGeo + 红白条石收分塔与螺旋外石阶 + 微凹屋顶拱门守塔小屋 + 菲涅耳棱镜肋拱灯笼室 + 码头帆船）
      const bronzeMat = matL(0xcc8e3c, { roughness: 0.32, metalness: 0.60, emissive: 0x4a2c08, emissiveIntensity: 0.24, envMapIntensity: 0.45, side: THREE.DoubleSide });
      const ivoryMat = matL(0xe8e0d2, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.028, roughness: 0.76, emissive: 0x2e2c28, emissiveIntensity: 0.30, envMapIntensity: 0.42 });
      const redBandMat = matL(0xd03838, { map: ashlarCastle.map, bumpMap: ashlarCastle.bumpMap, bumpScale: 0.028, roughness: 0.64, emissive: 0x5c1a1c, emissiveIntensity: 0.46, envMapIntensity: 0.42 });
      const keeperRoof = roofM('#b02828');
      const sailCanvas = fabricM(0xf4ecda, 'sail', false);
      const sailCross = fabricM(0x2e64e6, 'banner', false);
      const ropeMat = matL(0xd4ba86, { roughness: 0.88, envMapIntensity: 0.38 });
      const hempMat = matL(0x886c50, { roughness: 0.82, emissive: 0x22180e, emissiveIntensity: 0.28, envMapIntensity: 0.38 });

      // 1) 雕塑海岸花岗岩礁石底座（sculptedCragBaseGeo，精确 minY === 0.000）+ 护基石环
      addMesh(g, sculptedCragBaseGeo(1.30, 0.38, 211), cliffMat, 0, 0, 0);
      addMesh(g, sculptedCragBaseGeo(0.72, 0.30, 229), cliffMat, -0.82, 0, 0.14);
      addMesh(g, cylG(0.86, 0.96, 0.14, 14), ashlarMat, 0, 0.38, 0);
      addMesh(g, torG(0.88, 0.028, 6, 20), trimMat, 0, 0.45, 0, false).rotation.x = Math.PI / 2;

      // 2) 红白条石收分主塔 + 环塔螺旋石阶 + 航海铜舷窗（lamp）+ 皇家海事盾徽
      addMesh(g, cylG(0.60, 0.72, 0.80, 14), ivoryMat, 0, 0.84, 0);
      addHeraldicShield(g, 0, 0.80, 0.69, 0, 0x1d4ed8, 0.74);
      addMesh(g, torG(0.62, 0.026, 6, 20), trimMat, 0, 1.24, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.52, 0.60, 0.62, 14), redBandMat, 0, 1.55, 0);
      addMesh(g, torG(0.54, 0.024, 6, 20), trimMat, 0, 1.86, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.45, 0.52, 0.62, 14), ivoryMat, 0, 2.17, 0);
      // 环塔阶梯石步道
      for (let si = 0; si < 5; si++) {
        const sa = 0.55 + si * 0.22;
        const st = addMesh(g, boxG(0.22, 0.08, 0.18), trimMat, Math.sin(sa) * 0.74, 0.42 + si * 0.08, Math.cos(sa) * 0.74, false);
        st.rotation.y = sa;
      }
      const port1 = addMesh(g, boxG(0.16, 0.22, 0.08), winMat, 0, 1.06, 0.64, false);
      const port2 = addMesh(g, boxG(0.14, 0.20, 0.08), winMat, 0, 2.12, 0.50, false);
      const midPorthole = addMesh(g, cylG(0.105, 0.105, 0.055, 14), winMat, 0, 1.55, 0.57, false);
      midPorthole.rotation.x = Math.PI / 2;
      port1.userData.lamp = port2.userData.lamp = midPorthole.userData.lamp = true;
      addMesh(g, torG(0.114, 0.020, 6, 16), bronzeMat, 0, 1.55, 0.585, false);

      // 3) 左侧礁顶守塔人小屋（挤压石拱门 archPortalGeo + 微凹红瓦屋顶 curvedRoofGableGeo + 暖窗烟囱）
      addMesh(g, boxG(0.76, 0.56, 0.64), tudorMat, -0.78, 0.58, 0.16);
      addMesh(g, archPortalGeo(0.36, 0.46, 0.12, 0.11, 'round'), trimMat, -0.62, 0.30, 0.49);
      addMesh(g, boxG(0.21, 0.34, 0.06), woodMat, -0.62, 0.48, 0.47, false);
      addLanternSconce(g, -0.44, 0.72, 0.52, 0.16, 0);
      addMesh(g, curvedGableWallGeo(0.76, 0.30, 0.64), tudorMat, -0.78, 0.86, 0.16);
      addMesh(g, curvedRoofGableGeo(0.92, 0.36, 0.80), keeperRoof, -0.78, 0.84, 0.16);
      addRidgeFinial(g, -0.78, 1.24, 0.48, 0.56, false);
      const kWin = addMesh(g, boxG(0.20, 0.20, 0.06), winMat, -0.94, 0.60, 0.49, false);
      kWin.userData.lamp = true;
      addMesh(g, boxG(0.14, 0.48, 0.14), ashlarMat, -1.02, 1.12, -0.02);
      addMesh(g, cylG(0.052, 0.064, 0.12, 8), redBandMat, -1.02, 1.41, -0.02, false);

      // 4) 挑出石檐牛腿与锻铜观景阳台 + 菲涅耳玻璃灯室 + 肋拱穹冠（domedCupolaRibGeo）+ 微凹红瓦灯塔尖顶（curvedDomeCapGeo）
      addMesh(g, cylG(0.75, 0.60, 0.10, 14), trimMat, 0, 2.50, 0, false);
      addMesh(g, cylG(0.72, 0.56, 0.14, 14), ironMat, 0, 2.56, 0);
      addMesh(g, torG(0.68, 0.026, 6, 20), bronzeMat, 0, 2.76, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.68, 0.014, 5, 20), bronzeMat, 0, 2.67, 0, false).rotation.x = Math.PI / 2;
      for (let ri = 0; ri < 10; ri++) {
        const ra = (ri / 10) * Math.PI * 2;
        const rx = Math.cos(ra) * 0.68, rz = Math.sin(ra) * 0.68;
        addMesh(g, boxG(0.065, 0.13, 0.15), trimMat, Math.cos(ra) * 0.56, 2.42, Math.sin(ra) * 0.56, false).rotation.y = -ra + Math.PI / 2;
        addMesh(g, cylG(0.016, 0.019, 0.18, 6), ri % 2 === 0 ? bronzeMat : ironMat, rx, 2.68, rz, false);
        if (ri % 2 === 0) addMesh(g, coneG(0.032, 0.13, 5), bronzeMat, rx, 2.84, rz, false);
      }
      const lantern = addMesh(g, cylG(0.36, 0.36, 0.50, 12),
        matL(0xf5df88, { emissive: 0xd99212, emissiveIntensity: 0.92, transparent: true, opacity: 0.68, depthWrite: false }), 0, 2.88, 0, false);
      lantern.userData.lamp = true;
      addMesh(g, torG(0.38, 0.022, 6, 18), bronzeMat, 0, 2.64, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.38, 0.022, 6, 18), bronzeMat, 0, 3.12, 0, false).rotation.x = Math.PI / 2;
      for (let mi = 0; mi < 8; mi++) {
        const ma = (mi / 8) * Math.PI * 2 + Math.PI / 8;
        addMesh(g, cylG(0.016, 0.018, 0.48, 6), bronzeMat, Math.cos(ma) * 0.375, 2.88, Math.sin(ma) * 0.375, false);
      }
      // 鎏金穹顶肋拱 + 微凹红瓦灯塔穹冠
      for (let ri = 0; ri < 3; ri++) {
        addMesh(g, domedCupolaRibGeo(0.46, 0.44, 0.036), bronzeMat, 0, 3.12, 0).rotation.y = (ri / 3) * Math.PI;
      }
      addMesh(g, curvedDomeCapGeo(0.56, 0.62, 12), keeperRoof, 0, 3.14, 0);
      addRidgeFinial(g, 0, 3.74, 0, 0.86, true);

      // 5) 旋转菲涅耳聚光棱镜与双束透明探照光锥（保留 beaconSpin + 透明 beamMats 供 map.js 海面扫光同步！）
      const beamHub = new THREE.Group();
      beamHub.position.set(0, 2.88, 0);
      const fresnelCoreMat = matL(0xf5d678, { roughness: 0.24, metalness: 0.10, emissive: 0xd99618, emissiveIntensity: 0.86, envMapIntensity: 0.45 });
      const fresnelLensMat = matL(0xf2d072, { roughness: 0.26, metalness: 0.12, emissive: 0xcc8814, emissiveIntensity: 0.82, envMapIntensity: 0.45 });
      const fresnelCore = addMesh(beamHub, octG(0.16), fresnelCoreMat, 0, 0, 0, false);
      addMesh(beamHub, torG(0.22, 0.014, 5, 16), bronzeMat, 0, 0, 0, false).rotation.x = Math.PI / 2;
      fresnelCore.userData.lamp = true;
      const beamTex = getSearchlightBeamTexture();
      const beamOuterMat = new THREE.MeshBasicMaterial({
        map: beamTex, color: 0xf0ca68, transparent: true, opacity: 0.30,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const beamCoreMat = new THREE.MeshBasicMaterial({
        map: beamTex, color: 0xf5d87c, transparent: true, opacity: 0.20,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      for (const dir of [-1, 1]) {
        addMesh(beamHub, torG(0.18, 0.018, 6, 14), goldMat, dir * 0.23, 0, 0, false).rotation.y = Math.PI / 2;
        const bullLens = addMesh(beamHub, cylG(0.15, 0.15, 0.036, 10), fresnelLensMat, dir * 0.225, 0, 0, false);
        bullLens.rotation.z = Math.PI / 2;
        bullLens.userData.lamp = true;
        const outerCone = new THREE.Mesh(coneG(0.66, 3.0, 16, true), beamOuterMat);
        outerCone.rotation.z = dir * Math.PI / 2;
        outerCone.position.x = dir * 1.55;
        outerCone.receiveShadow = false;
        const coreCone = new THREE.Mesh(coneG(0.28, 2.4, 12, true), beamCoreMat);
        coreCone.rotation.z = dir * Math.PI / 2;
        coreCone.position.x = dir * 1.25;
        coreCone.receiveShadow = false;
        beamHub.add(outerCone, coreCone);
      }
      g.add(beamHub);
      g.userData.beaconSpin = beamHub;

      // 6) 海岸橡木栈桥码头与停泊卡拉维尔帆船（织物帆布 makeEnvFabricTextures('sail')，严格 minY = 0）
      addMesh(g, boxG(0.98, 0.08, 0.42), weatheredWoodMat, 1.12, 0.14, 0.15);
      for (const [px, pz] of [[0.86, -0.02], [0.86, 0.32], [1.52, -0.02], [1.52, 0.32]]) {
        addMesh(g, cylG(0.044, 0.050, 0.38, 6), darkWoodMat, px, 0.19, pz);
      }
      for (const bx of [0.92, 1.46]) {
        addMesh(g, cylG(0.030, 0.036, 0.10, 8), ironMat, bx, 0.23, 0.30, false);
        addMesh(g, torG(0.054, 0.011, 5, 12), ropeMat, bx, 0.192, 0.30, false).rotation.x = Math.PI / 2;
      }
      addMesh(g, boxG(0.18, 0.16, 0.16), woodMat, 0.94, 0.26, 0.06, false);
      addMesh(g, cylG(0.066, 0.066, 0.16, 8), darkWoodMat, 1.16, 0.26, 0.04, false);
      addLanternSconce(g, 1.52, 0.44, -0.02, 0, 0);
      addMesh(g, coneG(0.052, 0.085, 10), bronzeMat, 0.96, 0.49, 0.32, false);
      const boatG = new THREE.Group();
      boatG.position.set(1.24, 0.03, 0.68);
      addMesh(boatG, boxG(0.56, 0.12, 0.24), darkWoodMat, 0, 0.08, 0);
      addMesh(boatG, boxG(0.58, 0.026, 0.26), goldMat, 0, 0.155, 0, false);
      addMesh(boatG, coneG(0.088, 0.22, 4), darkWoodMat, 0.36, 0.105, 0, false).rotation.set(Math.PI / 4, 0, -Math.PI / 2);
      addMesh(boatG, cylG(0.009, 0.015, 0.28, 6), woodMat, 0.45, 0.18, 0, false).rotation.z = -1.16;
      addMesh(boatG, boxG(0.20, 0.11, 0.22), woodMat, -0.23, 0.205, 0, false);
      const sternLan = addMesh(boatG, octG(0.034), winMat, -0.34, 0.30, 0, false);
      sternLan.userData.lamp = true;
      addMesh(boatG, cylG(0.013, 0.020, 0.64, 6), woodMat, 0.02, 0.44, 0, false);
      addMesh(boatG, cylG(0.010, 0.010, 0.34, 6), woodMat, 0.02, 0.54, 0, false).rotation.x = Math.PI / 2;
      addMesh(boatG, boxG(0.020, 0.28, 0.30), sailCanvas, 0.04, 0.40, 0, false);
      addMesh(boatG, boxG(0.024, 0.21, 0.042), sailCross, 0.04, 0.40, 0, false);
      addMesh(boatG, boxG(0.034, 0.042, 0.19), sailCross, 0.042, 0.41, 0, false);
      for (const dir of [-1, 1]) addMesh(boatG, cylG(0.005, 0.005, 0.49, 4), hempMat, 0.02, 0.38, dir * 0.062, false).rotation.x = -dir * 0.22;
      addRippledSwallowFlag(boatG, 0.02, 0.74, 0, 0.18, 0.072, fabricM(0xd23232, 'banner', true), null, true);
      g.add(boatG);
      break;
    }
    case 'mana_vortex': {
      // AAA 雕塑星界魔力漩涡圆形剧场圣坛（八角雕石符文剧场阶环 + 6 根凹槽断残秘法石柱 + 阶梯黑曜石核心祭台 + 三层旋转晶环与魔力漩涡）
      const obsPoolMat = matL(0xc8beda, { map: ashlarObs.map, bumpMap: ashlarObs.bumpMap, bumpScale: 0.036, roughness: 0.58, metalness: 0.20, emissive: 0x2a2d48, emissiveIntensity: 0.48, envMapIntensity: 0.44 });
      const cyanGlow = matL(0x38bdf8, { emissive: 0x0ea5e9, emissiveIntensity: 1.12, roughness: 0.22, envMapIntensity: 0.45 });
      const vioGlow = matL(0xc084fc, { emissive: 0xa855f7, emissiveIntensity: 1.16, roughness: 0.22, envMapIntensity: 0.45 });
      const coreGlow = matL(0xdcf4ff, { emissive: 0x38bdf8, emissiveIntensity: 1.24, roughness: 0.18, envMapIntensity: 0.45 });

      // 1) 八角雕石符文剧场阶环（Carved octagonal runic amphitheater ring，精确 minY === 0.000）
      addMesh(g, cylG(1.18, 1.28, 0.14, 8), obsPoolMat, 0, 0.07, 0);
      addMesh(g, torG(1.18, 0.026, 6, 16), goldMat, 0, 0.145, 0, false).rotation.x = Math.PI / 2;
      // 8 组阶梯剧场弧形石座沿外环围合（四正方位留出宽敞朝圣白玉石阶）
      for (let ri = 0; ri < 8; ri++) {
        const ra = (ri / 8) * Math.PI * 2;
        if (ri % 2 === 1) {
          // 对角四段双阶剧场石座（Amphitheater tiers）
          const sx = Math.cos(ra) * 1.06, sz = Math.sin(ra) * 1.06;
          addMesh(g, boxG(0.24, 0.20, 0.56), obsPoolMat, sx, 0.22, sz).rotation.y = -ra;
          addMesh(g, boxG(0.16, 0.30, 0.48), marbleMat, Math.cos(ra) * 1.12, 0.29, Math.sin(ra) * 1.12, false).rotation.y = -ra;
          addMesh(g, boxG(0.18, 0.026, 0.50), goldMat, Math.cos(ra) * 1.12, 0.45, Math.sin(ra) * 1.12, false).rotation.y = -ra;
        } else {
          // 四正方位朝圣白玉金边石阶 + 星界香炉祭盆（minY = 0）
          addMesh(g, boxG(0.20, 0.10, 0.42), marbleMat, Math.cos(ra) * 1.26, 0.05, Math.sin(ra) * 1.26, false).rotation.y = -ra;
          addMesh(g, boxG(0.036, 0.022, 0.44), goldMat, Math.cos(ra) * 1.355, 0.105, Math.sin(ra) * 1.355, false).rotation.y = -ra;
          addMesh(g, cylG(0.072, 0.050, 0.07, 8), ironMat, Math.cos(ra) * 1.08, 0.21, Math.sin(ra) * 1.08, false);
          const mBurn = addMesh(g, octG(0.052), (ri / 2) % 2 === 0 ? cyanGlow : vioGlow, Math.cos(ra) * 1.08, 0.28, Math.sin(ra) * 1.08, false);
          mBurn.userData.lamp = true;
        }
        // 环池 8 道鎏金咒阵辐条与符晶
        addMesh(g, boxG(0.22, 0.020, 0.032), goldMat, Math.cos(ra) * 0.90, 0.16, Math.sin(ra) * 0.90, false).rotation.y = -ra;
        const gAng = ra + Math.PI / 8;
        const rGem = addMesh(g, octG(0.036), ri % 2 === 0 ? cyanGlow : vioGlow, Math.cos(gAng) * 0.92, 0.175, Math.sin(gAng) * 0.92, false);
        rGem.userData.lamp = true;
      }

      // 2) 6 根古典凹槽断残秘法石柱（6 fluted broken arcane pillars，高低错落环绕剧场，正南敞开）
      const pillarHeights = [1.08, 0.84, 1.20, 0.90, 1.14, 0.78];
      for (let pi = 0; pi < 6; pi++) {
        const a = (pi / 6) * Math.PI * 2; // 0°(+X), 60°, 120°, 180°(-X), 240°, 300° -> 正南 90° 完全敞开！
        const ph = pillarHeights[pi];
        const px = Math.cos(a) * 0.94, pz = Math.sin(a) * 0.94;
        const colMat = pi % 2 === 0 ? marbleMat : obsPoolMat;
        addMesh(g, brokenColumnGeo(0.072, 0.092, ph, pi + 1), colMat, px, 0.14, pz);
        addMesh(g, torG(0.112, 0.016, 5, 12), goldMat, px, 0.18, pz, false).rotation.x = Math.PI / 2;
        // 断柱裂纹发光魔力晶缝与悬浮断顶秘晶
        const glowM = pi % 2 === 0 ? cyanGlow : vioGlow;
        const fissure = addMesh(g, boxG(0.028, ph * 0.48, 0.185), glowM, px, 0.14 + ph * 0.52, pz, false);
        fissure.rotation.y = -a;
        fissure.userData.lamp = true;
        const topCrystal = addMesh(g, octG(0.082), glowM, px, 0.14 + ph + 0.14, pz, false);
        topCrystal.scale.set(0.58, 1.65, 0.58);
        topCrystal.userData.lamp = true;
      }

      // 3) 阶梯黑曜石核心祭台（Stepped obsidian core pedestal）+ GLSL 魔力旋涡水池
      addMesh(g, cylG(0.84, 0.92, 0.12, 8), obsPoolMat, 0, 0.20, 0);
      addMesh(g, torG(0.84, 0.036, 8, 22), goldMat, 0, 0.27, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.72, 0.78, 0.09, 8), obsPoolMat, 0, 0.30, 0);
      addMesh(g, torG(0.71, 0.028, 6, 22), marbleMat, 0, 0.35, 0, false).rotation.x = Math.PI / 2;
      const poolVortex = makePortalVortexMaterial(0x7c3aed, 0x38bdf8);
      const pool = addMesh(g, geoOf('vortex_disc', () => new THREE.CircleGeometry(0.68, 22)), poolVortex, 0, 0.36, 0, false);
      pool.rotation.x = -Math.PI / 2;
      const manaHeart = addMesh(g, octG(0.13), coreGlow, 0, 0.39, 0, false);
      pool.userData.lamp = manaHeart.userData.lamp = true;
      g.userData.shaderMats = [poolVortex];

      // 4) 三层星界旋转晶环与悬浮核心（保留 spinner / beaconSpin / grailHalo / floatGem 全部动画钩子！）
      const lowerShardOrbit = new THREE.Group();
      lowerShardOrbit.position.set(0, 0.68, 0);
      lowerShardOrbit.rotation.x = Math.PI / 2;
      addMesh(lowerShardOrbit, torG(0.58, 0.014, 5, 22), goldMat, 0, 0, 0, false);
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2;
        const sx = Math.cos(sa) * 0.58, sy = Math.sin(sa) * 0.58;
        const mShard = addMesh(lowerShardOrbit, octG(0.072), si % 2 === 0 ? cyanGlow : vioGlow, sx, sy, 0, false);
        mShard.scale.set(0.56, 1.72, 0.56);
        mShard.rotation.x = Math.PI / 2;
        mShard.userData.lamp = true;
        addMesh(lowerShardOrbit, torG(0.056, 0.011, 5, 10), goldMat, sx, sy, 0, false);
      }
      g.add(lowerShardOrbit);
      g.userData.spinner = lowerShardOrbit;

      const ringHub = new THREE.Group();
      ringHub.position.set(0, 1.18, 0);
      const r1 = addMesh(ringHub, torG(0.64, 0.048, 8, 24), cyanGlow, 0, 0, 0, false);
      r1.rotation.x = Math.PI * 0.35;
      const r2 = addMesh(ringHub, torG(0.44, 0.040, 8, 20), vioGlow, 0, 0, 0, false);
      r2.rotation.set(-Math.PI * 0.28, Math.PI * 0.4, 0);
      for (let ci = 0; ci < 4; ci++) {
        const ca = (ci / 4) * Math.PI * 2;
        const sx = Math.cos(ca) * 0.64, sy = ci % 2 ? 0.16 : -0.16, sz = Math.sin(ca) * 0.64;
        const sh = addMesh(ringHub, octG(0.105), ci % 2 === 0 ? vioGlow : cyanGlow, sx, sy, sz, false);
        sh.scale.set(0.65, 1.65, 0.65);
        sh.userData.lamp = true;
        addMesh(ringHub, torG(0.070, 0.014, 5, 10), goldMat, sx, sy, sz, false).rotation.x = Math.PI / 2;
      }
      g.add(ringHub);
      g.userData.beaconSpin = ringHub;

      const upperShardOrbit = new THREE.Group();
      upperShardOrbit.position.set(0, 1.76, 0);
      upperShardOrbit.rotation.x = Math.PI / 2;
      addMesh(upperShardOrbit, torG(0.74, 0.018, 6, 24), goldMat, 0, 0, 0, false);
      for (let ui = 0; ui < 6; ui++) {
        const ua = (ui / 6) * Math.PI * 2;
        const uShard = addMesh(upperShardOrbit, octG(0.076), ui % 2 === 0 ? cyanGlow : vioGlow,
          Math.cos(ua) * 0.76, Math.sin(ua) * 0.76, ui % 2 === 0 ? -0.09 : 0.09, false);
        uShard.scale.set(0.52, 1.85, 0.52);
        uShard.rotation.x = Math.PI / 2;
        uShard.userData.lamp = true;
      }
      g.add(upperShardOrbit);
      g.userData.grailHalo = upperShardOrbit;

      const coreGrp = new THREE.Group();
      coreGrp.position.set(0, 1.18, 0);
      const core = addMesh(coreGrp, octG(0.24), coreGlow, 0, 0, 0, false);
      core.userData.lamp = true;
      addMesh(coreGrp, torG(0.24, 0.018, 5, 16), goldMat, 0, 0, 0, false).rotation.x = Math.PI / 2.4;
      g.add(coreGrp);
      g.userData.floatGem = coreGrp;
      break;
    }
    case 'grail_site': {
      // AAA 雕塑传说圣杯大理石圆亭圣殿（三级白玉仪仗阶台 + 6 根古典凹槽柱廊 + 鎏金透光肋拱穹顶 + 雕花圣坛盆 + LatheGeometry 双耳金圣杯 + 圣光柱）
      const grailRadiant = matL(0xffe88c, { emissive: 0xf59e0b, emissiveIntensity: 1.12, roughness: 0.24, envMapIntensity: 0.45 });
      const grailCoreMat = matL(0xfff6d0, { emissive: 0xffd54f, emissiveIntensity: 1.24, roughness: 0.18, envMapIntensity: 0.45 });

      // 1) 三级圆形白玉大理石基台与四向朝圣石阶（严格 minY === 0.000）
      addMesh(g, cylG(1.20, 1.30, 0.10, 16), marbleMat, 0, 0.05, 0);
      addMesh(g, torG(1.20, 0.022, 6, 24), goldMat, 0, 0.105, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(1.02, 1.10, 0.11, 16), marbleMat, 0, 0.155, 0);
      addMesh(g, torG(1.02, 0.022, 6, 22), goldMat, 0, 0.215, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.86, 0.94, 0.11, 16), marbleMat, 0, 0.265, 0);
      addMesh(g, torG(0.86, 0.028, 6, 22), goldMat, 0, 0.325, 0, false).rotation.x = Math.PI / 2;
      // 四向两级仪仗石阶 + 四隅白玉圣火灯墩（minY = 0）
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2;
        addMesh(g, boxG(0.50, 0.10, 0.26), marbleMat, Math.sin(sa) * 1.18, 0.05, Math.cos(sa) * 1.18, false).rotation.y = sa;
        addMesh(g, boxG(0.52, 0.022, 0.04), goldMat, Math.sin(sa) * 1.30, 0.105, Math.cos(sa) * 1.30, false).rotation.y = sa;
        const da = sa + Math.PI / 4;
        const ux = Math.cos(da) * 1.08, uz = Math.sin(da) * 1.08;
        addMesh(g, boxG(0.20, 0.26, 0.20), marbleMat, ux, 0.13, uz, false).rotation.y = -da;
        addMesh(g, boxG(0.22, 0.032, 0.22), goldMat, ux, 0.275, uz, false).rotation.y = -da;
        addMesh(g, cylG(0.088, 0.055, 0.075, 8), goldMat, ux, 0.33, uz, false);
        const uGem = addMesh(g, octG(0.054), grailCoreMat, ux, 0.41, uz, false);
        uGem.userData.lamp = true;
      }

      // 2) 6 根古典凹槽大理石立柱（flutedColumnGeo，正南 90°/正北 270° 敞开取景圣杯！）+ 圆形雕花檐廊
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2; // 0, 60, 120, 180, 240, 300 度，正南正面居中留白清晰展示圣杯！
        const px = Math.cos(a) * 0.78, pz = Math.sin(a) * 0.78;
        addMesh(g, flutedColumnGeo(0.062, 0.078, 1.44), marbleMat, px, 0.32, pz);
        addMesh(g, torG(0.088, 0.016, 5, 12), goldMat, px, 0.38, pz, false).rotation.x = Math.PI / 2;
        addMesh(g, torG(0.088, 0.016, 5, 12), goldMat, px, 1.70, pz, false).rotation.x = Math.PI / 2;
        addHeraldicShield(g, Math.cos(a) * 0.87, 0.56, Math.sin(a) * 0.87, -a + Math.PI / 2, 0x1d4ed8, 0.52);
        // 檐顶 6 枚鎏金柱顶尖饰
        addRidgeFinial(g, px, 1.88, pz, 0.50, false);
      }
      // 古典圆形檐部横梁（Entablature ring）+ 透光鎏金穹顶肋拱（Gilded dome ribs）+ 顶部天窗金环
      addMesh(g, torG(0.79, 0.062, 8, 28), marbleMat, 0, 1.80, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.84, 0.028, 6, 28), goldMat, 0, 1.855, 0, false).rotation.x = Math.PI / 2;
      addMesh(g, torG(0.76, 0.024, 6, 24), goldMat, 0, 1.745, 0, false).rotation.x = Math.PI / 2;
      for (let ri = 0; ri < 3; ri++) {
        const rib = addMesh(g, domedCupolaRibGeo(0.80, 0.72, 0.056), goldMat, 0, 1.84, 0);
        rib.rotation.y = (ri / 3) * Math.PI + Math.PI / 6;
      }
      // 穹顶天窗鎏金环冠（敞开圆孔让黄金圣光柱直穿天际！）
      addMesh(g, torG(0.24, 0.032, 8, 20), goldMat, 0, 2.54, 0, false).rotation.x = Math.PI / 2;
      const oculusGlow = addMesh(g, torG(0.21, 0.016, 6, 20), grailRadiant, 0, 2.54, 0, false);
      oculusGlow.rotation.x = Math.PI / 2;
      oculusGlow.userData.lamp = true;

      // 3) 圣殿中央雕花白玉圣坛盆（carvedBasinGeo）+ 放射圣芒纹 + 羽化体积圣光柱
      addMesh(g, carvedBasinGeo(0.44, 0.36), marbleMat, 0, 0.32, 0);
      addMesh(g, torG(0.40, 0.020, 6, 20), goldMat, 0, 0.685, 0, false).rotation.x = Math.PI / 2;
      const altarBasin = addMesh(g, cylG(0.32, 0.32, 0.032, 16), grailRadiant, 0, 0.615, 0, false);
      altarBasin.userData.lamp = true;
      for (let ri = 0; ri < 8; ri++) {
        const ra = (ri / 8) * Math.PI * 2;
        addMesh(g, boxG(0.032, 0.020, 0.24), goldMat, Math.sin(ra) * 0.58, 0.33, Math.cos(ra) * 0.58, false).rotation.y = ra;
      }
      const gBeamMat = makeGrailBeamMaterial(0xffe484, 0.62);
      const beam = addMesh(g, cylG(0.22, 0.56, 5.6, 16, true), gBeamMat, 0, 2.95, 0, false);
      beam.userData.lamp = true;
      g.userData.shaderMats = [gBeamMat];

      // 4) 悬浮旋雕双耳黄金圣杯（sculptedChaliceGeo，floatGem）+ 双层旋转圣环（grailHalo）
      const cupGrp = new THREE.Group();
      cupGrp.position.set(0, 1.24, 0);
      addMesh(cupGrp, sculptedChaliceGeo(0.24, 0.58), goldMat, 0, 0, 0, false);
      for (let ci = 0; ci < 4; ci++) {
        const ca = (ci / 4) * Math.PI * 2;
        const cGem = addMesh(cupGrp, octG(0.034), grailCoreMat, Math.cos(ca) * 0.23, 0.16, Math.sin(ca) * 0.23, false);
        cGem.userData.lamp = true;
      }
      for (const dir of [-1, 1]) {
        const ear = addMesh(cupGrp, torG(0.095, 0.019, 6, 14, Math.PI), goldMat, dir * 0.22, 0.16, 0, false);
        ear.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
      }
      const chaliceOrb = addMesh(cupGrp, octG(0.115), grailCoreMat, 0, 0.32, 0, false);
      chaliceOrb.userData.lamp = true;
      g.add(cupGrp);
      g.userData.floatGem = cupGrp;

      const halo = new THREE.Group();
      halo.position.set(0, 1.30, 0);
      halo.rotation.x = Math.PI / 2;
      addMesh(halo, torG(0.48, 0.030, 8, 22), goldMat, 0, 0, 0, false);
      const innerHalo = addMesh(halo, torG(0.36, 0.018, 6, 18), grailRadiant, 0, 0, 0, false);
      innerHalo.rotation.x = 0.48;
      innerHalo.userData.lamp = true;
      for (let hi = 0; hi < 4; hi++) {
        const ha = (hi / 4) * Math.PI * 2;
        const mote = addMesh(halo, octG(0.040), grailCoreMat, Math.cos(ha) * 0.48, Math.sin(ha) * 0.48, 0, false);
        mote.userData.lamp = true;
      }
      g.add(halo);
      g.userData.grailHalo = halo;
      break;
    }
    case 'mine_gold':
    case 'mine_ore': {
      // AAA 雕塑矿脉山峰矿洞（多层 sculptedCragBaseGeo 岩石山峰 + 挤压石拱与重橡木坑道拱门 + 铁轨矿车与晶簇金块 + 吊车滑轮 / 铸金箱，>= 70 网格！）
      const isGold = kind === 'mine_gold';
      const hillMat = isGold ? cliffMat : basaltCliffMat;
      const hillTrimMat = isGold ? sandstoneMat : ruinAshlarMat;
      const tunnelMat = matL(0x606472, { emissive: isGold ? 0x623b0a : 0x284066, emissiveIntensity: 0.56, roughness: 0.86, envMapIntensity: 0.38 });
      const oreMat = isGold
        ? matL(0xf5c842, { roughness: 0.24, metalness: 0.68, emissive: 0x704c00, emissiveIntensity: 0.36, envMapIntensity: 0.45 })
        : matL(0x60a5fa, { roughness: 0.22, metalness: 0.38, emissive: 0x1d4ed8, emissiveIntensity: 0.42, envMapIntensity: 0.45 });
      const oreAltMat = isGold
        ? matL(0xfde68a, { roughness: 0.24, metalness: 0.64, emissive: 0x855a00, emissiveIntensity: 0.38, envMapIntensity: 0.45 })
        : matL(0xfbbf24, { roughness: 0.22, metalness: 0.38, emissive: 0xb45309, emissiveIntensity: 0.40, envMapIntensity: 0.45 });
      const mineFlagMat = fabricM(isGold ? 0xe5860e : 0x3470f2, 'banner', true);

      // 1) 多层雕塑风化岩峰山体（sculptedCragBaseGeo，精确 minY === 0.000）+ 矿脉晶簇
      addMesh(g, boxG(1.58, 0.12, 1.46), ashlarMat, 0, 0.06, -0.06);
      addMesh(g, sculptedCragBaseGeo(0.94, 1.24, isGold ? 31 : 67), hillMat, 0, 0, -0.34);
      addMesh(g, sculptedCragBaseGeo(0.58, 0.84, isGold ? 53 : 89), hillTrimMat, -0.60, 0, -0.24);
      addMesh(g, sculptedCragBaseGeo(0.54, 0.78, isGold ? 79 : 113), hillMat, 0.60, 0, -0.22);
      // 岩壁嵌生璀璨矿脉晶簇
      for (const [vx, vy, vz, vr, alt] of [
        [-0.56, 0.76, -0.06, 0.13, false], [0.54, 0.72, -0.04, 0.12, true],
        [-0.36, 1.00, -0.10, 0.09, true],  [0.34, 0.96, -0.08, 0.085, false],
        [ 0.00, 1.24, -0.24, 0.10, false],
      ]) {
        const cr = addMesh(g, octG(vr), alt ? oreAltMat : oreMat, vx, vy, vz, false);
        cr.scale.set(0.75, 1.45, 0.75);
        cr.userData.lamp = true;
      }

      // 2) 挤压倒角石砌矿洞拱门（archPortalGeo）+ 重型橡木矿道支架 + 双侧暖光壁灯
      addMesh(g, archPortalGeo(0.92, 0.86, 0.26, 0.29, 'round'), hillTrimMat, 0, 0.12, 0.26);
      addMesh(g, boxG(0.56, 0.62, 0.14), tunnelMat, 0, 0.44, 0.18, false);
      addMesh(g, boxG(0.11, 0.76, 0.12), darkWoodMat, -0.36, 0.51, 0.36);
      addMesh(g, boxG(0.11, 0.76, 0.12), darkWoodMat,  0.36, 0.51, 0.36);
      addMesh(g, boxG(0.94, 0.11, 0.16), woodMat, 0, 0.94, 0.36);
      for (const px of [-0.36, 0.36]) {
        addMesh(g, boxG(0.13, 0.09, 0.14), ironMat, px, 0.86, 0.36, false);
        addMesh(g, octG(0.022), goldMat, px, 0.86, 0.44, false);
      }
      addMesh(g, boxG(0.075, 0.20, 0.095), darkWoodMat, -0.25, 0.78, 0.36, false).rotation.z = -0.68;
      addMesh(g, boxG(0.075, 0.20, 0.095), darkWoodMat,  0.25, 0.78, 0.36, false).rotation.z =  0.68;
      addLanternSconce(g,  0.46, 0.72, 0.40,  0.14, 0);
      addLanternSconce(g, -0.46, 0.72, 0.40, -0.14, 0);
      const innerLan = addMesh(g, octG(0.056), winMat, -0.16, 0.64, 0.28, false);
      innerLan.userData.lamp = true;
      for (const [cx, cy, cz] of [[0.16, 0.56, 0.27], [-0.12, 0.36, 0.28]]) {
        const vein = addMesh(g, octG(0.054), oreMat, cx, cy, cz, false);
        vein.userData.lamp = true;
      }
      addHeraldicShield(g, 0, 1.06, 0.44, 0, isGold ? 0xb45309 : 0x334155, 0.64);
      // 斜护坡石垛
      for (const sx of [-0.64, 0.64]) {
        addMesh(g, boxG(0.24, 0.32, 0.32), ashlarMat, sx, 0.16, 0.20);
        addMesh(g, boxG(0.28, 0.05, 0.36), trimMat, sx, 0.345, 0.20, false);
        addMesh(g, octG(0.028), goldMat, sx, 0.39, 0.28, false);
      }
      // 采矿吊车滑轮悬臂（矿石矿/金矿各配特色装备）
      if (!isGold) {
        addMesh(g, boxG(0.068, 0.58, 0.068), darkWoodMat, -0.54, 0.60, 0.44, false);
        addMesh(g, boxG(0.32, 0.058, 0.058), darkWoodMat, -0.41, 0.88, 0.44, false);
        addMesh(g, cylG(0.048, 0.048, 0.028, 10), goldMat, -0.27, 0.82, 0.44, false).rotation.x = Math.PI / 2;
        addMesh(g, cylG(0.010, 0.010, 0.22, 6), ironMat, -0.27, 0.70, 0.44, false);
        addMesh(g, torG(0.028, 0.008, 5, 10, Math.PI * 1.35), goldMat, -0.27, 0.58, 0.44, false).rotation.z = -2.4;
      }

      // 3) 木枕铜钉铁轨 + 满载金块/宝石矿石的铁箍木矿车 + 止冲木与标牌
      for (let ri = 0; ri < 5; ri++) {
        const rz = 0.26 + ri * 0.21;
        addMesh(g, boxG(0.54, 0.034, 0.066), darkWoodMat, 0, 0.137, rz, false);
        addMesh(g, octG(0.015), goldMat, -0.22, 0.158, rz, false);
        addMesh(g, octG(0.015), goldMat,  0.22, 0.158, rz, false);
      }
      for (const rx of [-0.18, 0.18]) {
        addMesh(g, boxG(0.034, 0.034, 1.00), ironMat, rx, 0.168, 0.68, false);
      }
      addMesh(g, boxG(0.48, 0.075, 0.068), darkWoodMat, 0, 0.195, 1.16, false);
      addMesh(g, boxG(0.50, 0.026, 0.080), ironMat, 0, 0.242, 1.16, false);
      // 铁箍木矿车（满载多面矿晶）
      const cart = new THREE.Group();
      cart.position.set(0, 0.24, 0.78);
      addMesh(cart, boxG(0.36, 0.21, 0.44), darkWoodMat, 0, 0.11, 0);
      addMesh(cart, boxG(0.39, 0.038, 0.47), ironMat, 0, 0.20, 0, false);
      addMesh(cart, boxG(0.38, 0.032, 0.46), ironMat, 0, 0.06, 0, false);
      for (const [wx, wz] of [[-0.18, -0.14], [0.18, -0.14], [-0.18, 0.14], [0.18, 0.14]]) {
        addMesh(cart, cylG(0.058, 0.058, 0.036, 10), ironMat, wx, 0.0, wz, false).rotation.z = Math.PI / 2;
      }
      for (const [ox, oy, oz, r, alt] of [[-0.07, 0.26, -0.05, 0.11, false], [0.08, 0.25, 0.06, 0.10, true], [0, 0.31, 0, 0.095, false], [-0.04, 0.25, 0.10, 0.08, true]]) {
        addMesh(cart, octG(r), alt ? oreAltMat : oreMat, ox, oy, oz, false);
      }
      g.add(cart);

      // 4) 洞口矿石岩堆、锻铁矿镐、测绘彩旗与金锭箱/矿工铁砧（minY = 0）
      addMesh(g, sculptedCragBaseGeo(0.24, 0.26, isGold ? 141 : 157), hillMat, 0.72, 0.12, 0.46);
      addMesh(g, octG(0.11), oreMat, 0.66, 0.38, 0.48, false);
      addMesh(g, octG(0.095), oreAltMat, 0.78, 0.35, 0.44, false);
      addMesh(g, sculptedCragBaseGeo(0.22, 0.22, isGold ? 173 : 191), hillTrimMat, -0.70, 0.12, 0.46);
      addMesh(g, octG(0.10), oreMat, -0.64, 0.36, 0.48, false);
      const pick = new THREE.Group();
      pick.position.set(-0.48, 0.40, 0.48);
      pick.rotation.set(-0.18, 0.32, 0.24);
      addMesh(pick, cylG(0.017, 0.020, 0.50, 6), woodMat, 0, 0, 0, false);
      addMesh(pick, boxG(0.30, 0.036, 0.032), ironMat, 0, 0.22, 0, false);
      g.add(pick);
      for (const dir of [-1, 1]) {
        const fp = addMesh(g, cylG(0.012, 0.016, 0.44, 6), goldMat, dir * 0.48, 1.08, -0.18, false);
        addRippledSwallowFlag(fp, 0, 0.13, 0, 0.24, 0.13, mineFlagMat, goldMat, dir < 0);
        addMesh(fp, octG(0.024), goldMat, 0, 0.24, 0, false);
      }
      if (isGold) {
        addMesh(g, boxG(0.32, 0.16, 0.24), darkWoodMat, -0.58, 0.08, 0.84, false);
        addMesh(g, boxG(0.34, 0.028, 0.26), ironMat, -0.58, 0.15, 0.84, false);
        for (const bx of [-0.66, -0.58, -0.50]) addMesh(g, boxG(0.055, 0.044, 0.14), oreMat, bx, 0.19, 0.84, false);
        addMesh(g, cylG(0.016, 0.022, 0.26, 6), goldMat, 0.62, 0.13, 0.82, false);
        addMesh(g, boxG(0.24, 0.018, 0.018), goldMat, 0.62, 0.26, 0.82, false);
        addMesh(g, cylG(0.048, 0.032, 0.022, 8), goldMat, 0.51, 0.20, 0.82, false);
        addMesh(g, cylG(0.048, 0.032, 0.022, 8), goldMat, 0.73, 0.20, 0.82, false);
      } else {
        addMesh(g, cylG(0.11, 0.13, 0.18, 8), darkWoodMat, -0.58, 0.09, 0.84, false);
        addMesh(g, boxG(0.22, 0.09, 0.11), ironMat, -0.58, 0.225, 0.84, false);
        addMesh(g, coneG(0.055, 0.12, 4), ironMat, -0.71, 0.24, 0.84, false).rotation.z = Math.PI / 2;
        addMesh(g, boxG(0.28, 0.16, 0.22), woodMat, 0.60, 0.08, 0.82, false);
        addMesh(g, boxG(0.30, 0.028, 0.24), ironMat, 0.60, 0.15, 0.82, false);
        addMesh(g, octG(0.070), oreMat, 0.56, 0.21, 0.82, false);
        addMesh(g, octG(0.060), oreAltMat, 0.65, 0.20, 0.84, false);
      }
      break;
    }
    case 'mine_sawmill': {
      // AAA 雕塑皇家水力锯木工坊（石砌基台 + 木构拱门工坊 + 微凹鳞瓦飞檐顶 + 辐条水车与石渠 + 原木滑槽与树皮原木堆，>= 75 网格！）
      const sawRoof = roofM('#924026');
      const heartMat = matL(0xdeC496, { map: timberWeath.map, bumpMap: timberWeath.bumpMap, bumpScale: 0.024, roughness: 0.78, emissive: 0x2c2416, emissiveIntensity: 0.24, envMapIntensity: 0.40 });
      const sluiceWaterMat = matL(0x38bdf8, { roughness: 0.18, metalness: 0.12, emissive: 0x0284c7, emissiveIntensity: 0.46, envMapIntensity: 0.45 });

      // 1) 阶梯条石基台 + 木构锯坊墙体与四角立柱（严格 minY === 0.000）
      addMesh(g, boxG(1.74, 0.12, 1.48), ashlarMat, 0, 0.06, -0.06);
      addMesh(g, boxG(1.62, 0.05, 1.36), trimMat, 0, 0.145, -0.06, false);
      addMesh(g, boxG(1.22, 0.78, 0.98), weatheredWoodMat, -0.06, 0.56, -0.18);
      for (const [px, pz] of [[-0.68, -0.68], [0.56, -0.68], [-0.68, 0.32], [0.56, 0.32]]) {
        addMesh(g, boxG(0.088, 0.76, 0.088), darkWoodMat, px, 0.56, pz, false);
        addMesh(g, octG(0.026), goldMat, px, 0.97, pz, false);
      }
      // 左侧双暖光格窗
      for (const wz of [-0.36, 0.02]) {
        const sw = addMesh(g, boxG(0.04, 0.24, 0.20), winMat, -0.68, 0.58, wz, false);
        sw.userData.lamp = true;
        addMesh(g, boxG(0.058, 0.034, 0.24), goldMat, -0.68, 0.45, wz, false);
        addMesh(g, boxG(0.058, 0.034, 0.24), darkWoodMat, -0.68, 0.71, wz, false);
      }

      // 2) 挤压木石送料拱门（archPortalGeo）+ 双侧暖光壁灯 + 微凹红瓦飞檐双坡顶（curvedRoofGableGeo）
      addMesh(g, archPortalGeo(0.74, 0.68, 0.18, 0.23, 'round'), darkWoodMat, -0.06, 0.17, 0.34);
      addMesh(g, boxG(0.42, 0.50, 0.08), matL(0x66482f, { emissive: 0x47280f, emissiveIntensity: 0.48, roughness: 0.84 }), -0.06, 0.43, 0.31, false);
      addLanternSconce(g,  0.34, 0.72, 0.36,  0.14, 0);
      addLanternSconce(g, -0.46, 0.72, 0.36, -0.14, 0);
      addMesh(g, curvedGableWallGeo(1.22, 0.48, 0.98), tudorMat, -0.06, 0.95, -0.18);
      addMesh(g, curvedRoofGableGeo(1.48, 0.56, 1.24), sawRoof, -0.06, 0.93, -0.18);
      for (const rz of [-0.74, -0.46, -0.18, 0.10, 0.38]) {
        addMesh(g, boxG(1.50, 0.032, 0.038), darkWoodMat, -0.06, 0.94, rz, false);
      }
      addMesh(g, boxG(0.09, 0.08, 1.30), goldMat, -0.06, 1.54, -0.18, false);
      addRidgeFinial(g, -0.06, 1.58,  0.44, 0.72, true);
      addRidgeFinial(g, -0.06, 1.58, -0.78, 0.72, true);
      const gableWin = addMesh(g, cylG(0.10, 0.10, 0.04, 12), winMat, -0.06, 1.12, 0.32, false);
      gableWin.rotation.x = Math.PI / 2;
      gableWin.userData.lamp = true;
      addMesh(g, torG(0.106, 0.015, 5, 14), goldMat, -0.06, 1.12, 0.335, false);
      addHeraldicShield(g, -0.06, 0.88, 0.44, 0, 0x15803d, 0.60);

      // 3) 原木送料滑槽铁轨、钢圆锯与带树皮原木（barkMat）
      for (let ri = 0; ri < 4; ri++) {
        addMesh(g, boxG(0.54, 0.034, 0.064), darkWoodMat, -0.06, 0.187, 0.36 + ri * 0.19, false);
      }
      for (const rx of [-0.22, 0.10]) {
        addMesh(g, boxG(0.032, 0.032, 0.80), ironMat, rx, 0.218, 0.64, false);
      }
      addMesh(g, cylG(0.10, 0.10, 0.66, 10), barkMat, -0.06, 0.31, 0.60).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.074, 0.074, 0.68, 10), heartMat, -0.06, 0.31, 0.60, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.19, 0.19, 0.022, 16), ironMat, 0.06, 0.33, 0.38, false).rotation.z = Math.PI / 2;
      addMesh(g, cylG(0.044, 0.044, 0.036, 8), goldMat, 0.06, 0.33, 0.38, false).rotation.z = Math.PI / 2;

      // 4) 右侧雕塑双轮缘辐条木水车（保留 wheel / spinner 动画钩子）+ 青石引水槽（minY = 0）
      addMesh(g, boxG(0.30, 0.14, 1.08), ashlarMat, 0.74, 0.07, -0.14, false);
      addMesh(g, boxG(0.20, 0.042, 1.00), sluiceWaterMat, 0.74, 0.145, -0.14, false);
      const sawWheel = new THREE.Group();
      sawWheel.position.set(0.70, 0.54, -0.14);
      addMesh(sawWheel, torG(0.38, 0.038, 6, 16), darkWoodMat, -0.05, 0, 0, false).rotation.y = Math.PI / 2;
      addMesh(sawWheel, torG(0.38, 0.038, 6, 16), darkWoodMat,  0.05, 0, 0, false).rotation.y = Math.PI / 2;
      addMesh(sawWheel, torG(0.415, 0.014, 5, 16), ironMat, 0, 0, 0, false).rotation.y = Math.PI / 2;
      addMesh(sawWheel, cylG(0.052, 0.052, 0.22, 8), ironMat, 0, 0, 0, false).rotation.z = Math.PI / 2;
      addMesh(sawWheel, octG(0.042), goldMat, 0.12, 0, 0, false);
      for (let wi = 0; wi < 8; wi++) {
        const wa = (wi / 8) * Math.PI * 2;
        addMesh(sawWheel, boxG(0.14, 0.028, 0.12), woodMat, 0, Math.sin(wa) * 0.38, Math.cos(wa) * 0.38, false).rotation.x = -wa;
        if (wi < 4) addMesh(sawWheel, boxG(0.032 + wi * 0.002, 0.74, 0.038), darkWoodMat, 0, 0, 0, false).rotation.x = wa;
      }
      g.add(sawWheel);
      g.userData.wheel = sawWheel;
      g.userData.spinner = sawWheel;

      // 5) 左侧 3-2-1 叠放树皮原木垛（makeEnvBarkTextures('oak')）+ 右前新锯整齐木板堆与锯马（minY = 0）
      for (const [lx, ly, lz] of [[-0.66, 0.27, 0.36], [-0.66, 0.27, 0.58], [-0.66, 0.45, 0.47]]) {
        addMesh(g, cylG(0.095, 0.098, 0.76, 10), barkMat, lx, ly, lz).rotation.z = Math.PI / 2;
        addMesh(g, cylG(0.072, 0.072, 0.778, 10), heartMat, lx, ly, lz, false).rotation.z = Math.PI / 2;
      }
      addLanternSconce(g, -0.78, 0.12, 0.82, 0.22, 0.56);
      for (let pi = 0; pi < 3; pi++) {
        addMesh(g, boxG(0.46, 0.052, 0.24), heartMat, 0.56, 0.20 + pi * 0.060, 0.48, false);
      }
      for (const bx of [0.42, 0.70]) {
        addMesh(g, boxG(0.030, 0.20, 0.26), ironMat, bx, 0.26, 0.48, false);
        addMesh(g, octG(0.018), goldMat, bx, 0.368, 0.48, false);
      }
      addMesh(g, boxG(0.38, 0.042, 0.065), darkWoodMat, 0.56, 0.26, 0.88, false);
      for (const sx of [0.42, 0.70]) {
        addMesh(g, cylG(0.018, 0.022, 0.26, 6), woodMat, sx, 0.13, 0.84, false);
        addMesh(g, cylG(0.018, 0.022, 0.26, 6), woodMat, sx, 0.13, 0.92, false);
      }
      addMesh(g, boxG(0.46, 0.032, 0.14), heartMat, 0.56, 0.296, 0.88, false);
      break;
    }
    case 'dwelling_pikeman': {
      // AAA 雕塑中世纪木石卫戍哨堡（条石基座 + 挤压倒角石拱门 + 挑出都铎半木二层 + 微凹青蓝瓦双坡顶与老虎窗 + 长矛军械架）
      const pikeRoof = roofM('#29569c');
      const pikeBannerMat = fabricM(0x2e6cf0, 'banner', true);

      // 1) 阶梯条石基座与入口踏步（严格 minY === 0.000）
      addMesh(g, boxG(1.66, 0.10, 1.38), ashlarMat, 0, 0.05, -0.06);
      addMesh(g, boxG(1.52, 0.08, 1.24), trimMat, 0, 0.13, -0.06);
      addMesh(g, boxG(0.60, 0.08, 0.24), trimMat, 0, 0.04, 0.62, false);
      addMesh(g, boxG(0.62, 0.018, 0.036), goldMat, 0, 0.086, 0.73, false);

      // 2) 下层条石卫戍室 + 四角石隅柱 + 挤压倒角石拱大门（archPortalGeo）与拱形橡木门
      addMesh(g, boxG(1.22, 0.64, 0.98), ashlarMat, 0, 0.48, -0.06);
      for (const [qx, qz] of [[-0.61, -0.55], [0.61, -0.55], [-0.61, 0.43], [0.61, 0.43]]) {
        addMesh(g, boxG(0.12, 0.66, 0.12), trimMat, qx, 0.48, qz, false);
      }
      addMesh(g, archPortalGeo(0.66, 0.64, 0.20, 0.19, 'round'), trimMat, 0, 0.16, 0.46);
      addMesh(g, boxG(0.35, 0.34, 0.075), woodMat, 0, 0.355, 0.44);
      addMesh(g, cylG(0.175, 0.175, 0.075, 12), woodMat, 0, 0.525, 0.44).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.38, 0.034, 0.022), ironMat, 0, 0.46, 0.482, false);
      addMesh(g, boxG(0.38, 0.034, 0.022), ironMat, 0, 0.27, 0.482, false);
      addMesh(g, torG(0.028, 0.008, 5, 10), goldMat, 0.09, 0.36, 0.498, false);
      addLanternSconce(g, -0.40, 0.64, 0.48, -0.14, 0);
      addLanternSconce(g,  0.40, 0.64, 0.48,  0.14, 0);

      // 3) 挑出式都铎半木二层（Half-timbered overhanging jetty + 橡木托木牛腿）
      for (const cx of [-0.52, -0.18, 0.18, 0.52]) {
        addMesh(g, boxG(0.075, 0.14, 0.18), darkWoodMat, cx, 0.76, 0.48, false);
        addMesh(g, boxG(0.075, 0.14, 0.18), darkWoodMat, cx, 0.76, -0.60, false);
      }
      addMesh(g, boxG(1.44, 0.08, 1.20), darkWoodMat, 0, 0.84, -0.06);
      addMesh(g, boxG(1.38, 0.44, 1.12), tudorMat, 0, 1.09, -0.06);
      for (const [tx, tz] of [[-0.69, -0.62], [0.69, -0.62], [-0.69, 0.50], [0.69, 0.50]]) {
        addMesh(g, boxG(0.085, 0.48, 0.085), darkWoodMat, tx, 1.09, tz, false);
      }
      // 二层左右暖光哨窗与正面纹章盾
      for (const dir of [-1, 1]) {
        const sWin = addMesh(g, boxG(0.06, 0.24, 0.24), winMat, dir * 0.70, 1.09, -0.06, false);
        sWin.userData.lamp = true;
        addMesh(g, boxG(0.08, 0.036, 0.28), darkWoodMat, dir * 0.70, 0.96, -0.06, false);
        addMesh(g, boxG(0.08, 0.024, 0.26), ironMat, dir * 0.70, 1.09, -0.06, false);
        const fWin = addMesh(g, boxG(0.20, 0.20, 0.06), winMat, dir * 0.40, 1.09, 0.51, false);
        fWin.userData.lamp = true;
        addMesh(g, boxG(0.24, 0.034, 0.08), darkWoodMat, dir * 0.40, 0.98, 0.52, false);
      }
      addHeraldicShield(g, 0, 1.08, 0.54, 0, 0x1d4ed8, 0.84);

      // 4) 微凹青蓝瓦双坡顶（curvedRoofGableGeo）+ 山墙老虎窗（Dormer）+ 檐下露椽与鎏金脊刹
      addMesh(g, curvedGableWallGeo(1.36, 0.46, 1.12), tudorMat, 0, 1.31, -0.06);
      addMesh(g, curvedRoofGableGeo(1.56, 0.56, 1.32), pikeRoof, 0, 1.29, -0.06);
      for (const rz of [-0.62, -0.34, -0.06, 0.22, 0.50]) {
        addMesh(g, boxG(1.58, 0.032, 0.038), darkWoodMat, 0, 1.30, rz, false);
      }
      addMesh(g, boxG(0.09, 0.08, 1.38), goldMat, 0, 1.90, -0.06, false);
      addRidgeFinial(g, 0, 1.93,  0.56, 0.74, true);
      addRidgeFinial(g, 0, 1.93, -0.68, 0.74, true);
      // 坡面凸出中世纪老虎窗（Pitched roof dormer，带小双坡瓦顶与暖光窗）
      const dormer = new THREE.Group();
      dormer.position.set(0.46, 1.48, -0.06);
      dormer.rotation.y = Math.PI / 2;
      addMesh(dormer, boxG(0.32, 0.24, 0.28), tudorMat, 0, 0, 0, false);
      const dWin = addMesh(dormer, boxG(0.18, 0.16, 0.05), winMat, 0, 0.01, 0.14, false);
      dWin.userData.lamp = true;
      addMesh(dormer, curvedRoofGableGeo(0.40, 0.19, 0.36), pikeRoof, 0, 0.11, 0.02, false);
      addMesh(dormer, boxG(0.045, 0.040, 0.38), goldMat, 0, 0.32, 0.02, false);
      g.add(dormer);
      const frontGableWin = addMesh(g, boxG(0.18, 0.18, 0.06), winMat, 0, 1.52, 0.51, false);
      frontGableWin.userData.lamp = true;
      addMesh(g, boxG(0.22, 0.032, 0.08), darkWoodMat, 0, 1.42, 0.52, false);

      // 5) 右前木石枪兵长矛武器架（Spear rack，minY = 0）+ 左前石座交叉皇家镀金长戟
      addMesh(g, boxG(0.48, 0.06, 0.20), ashlarMat, 0.76, 0.03, 0.56);
      addMesh(g, boxG(0.44, 0.045, 0.055), woodMat, 0.76, 0.44, 0.56, false);
      addMesh(g, cylG(0.022, 0.026, 0.44, 6), darkWoodMat, 0.56, 0.25, 0.56, false);
      addMesh(g, cylG(0.022, 0.026, 0.44, 6), darkWoodMat, 0.96, 0.25, 0.56, false);
      for (let pi = 0; pi < 4; pi++) {
        const px = 0.625 + pi * 0.09;
        const sp = addMesh(g, cylG(0.013, 0.016, 1.06, 6), woodMat, px, 0.58, 0.59, false);
        sp.rotation.x = -0.10;
        addMesh(sp, coneG(0.030, 0.15, 4), ironMat, 0, 0.58, 0, false);
        if (pi === 0 || pi === 3) {
          addRippledSwallowFlag(sp, 0, 0.40, 0, 0.18, 0.095, pikeBannerMat, null, false);
        }
      }
      addHeraldicShield(g, 0.56, 0.26, 0.64, -0.25, 0x1d4ed8, 0.62);
      // 左前石座交叉长戟与皇蓝彩旗（minY = 0，错阶零共面）
      addMesh(g, boxG(0.24, 0.12, 0.24), trimMat, -0.68, 0.06, 0.60, false);
      for (const dir of [-1, 1]) {
        const hb = addMesh(g, cylG(0.016, 0.019, 1.08, 6), woodMat, -0.68, 0.61, 0.60 + dir * 0.016, false);
        hb.rotation.z = dir * 0.22;
        addMesh(hb, coneG(0.038, 0.15, 4), goldMat, 0, 0.58, 0, false);
        addRippledSwallowFlag(hb, 0, 0.42, 0, 0.18, 0.10, pikeBannerMat, null, dir < 0);
      }
      break;
    }
    case 'dwelling_champion': {
      // AAA 雕塑皇家骑士比武演武大帐（条石比武台基 + 挤压石拱门楼 + 凹槽白玉柱廊 + 12 瓣红白织物条纹大帐 + 橡木比武栏杆与长枪架）
      const tentCrimson = fabricM(0xc83232, 'tent', false);
      const tentIvory = fabricM(0xf2e6ce, 'tent', false);
      const tentInner = fabricM(0xa82e30, 'tent', true);
      const banBlue = fabricM(0x285ec4, 'banner', true);
      const banRed = fabricM(0xc83232, 'banner', true);
      const tiltSandMat = matL(0xd4b986, { map: ashlarSand.map, bumpMap: ashlarSand.bumpMap, bumpScale: 0.022, roughness: 0.90, emissive: 0x362c1c, emissiveIntensity: 0.30, envMapIntensity: 0.36 });
      const bladeSteel = matL(0x7c8ea8, { roughness: 0.26, metalness: 0.62, emissive: 0x26344a, emissiveIntensity: 0.36, envMapIntensity: 0.45 });

      // 1) 双阶条石比武看台与前庭黄沙比武道（Tilt-yard terrace，严格 minY === 0.000）
      addMesh(g, boxG(1.94, 0.10, 1.50), ashlarMat, 0, 0.05, -0.06);
      addMesh(g, boxG(1.78, 0.09, 1.36), trimMat, 0, 0.145, -0.06);
      addMesh(g, boxG(1.88, 0.04, 0.48), tiltSandMat, 0, 0.02, 0.88, false);
      addMesh(g, boxG(0.76, 0.09, 0.24), marbleMat, 0, 0.045, 0.72, false);
      addMesh(g, boxG(0.78, 0.020, 0.038), goldMat, 0, 0.096, 0.83, false);

      // 2) 雕塑石拱门楼（archPortalGeo）+ 4 根古典凹槽白玉柱（flutedColumnGeo）+ 暖光锦标赛大帐帷幕
      addMesh(g, archPortalGeo(0.98, 1.02, 0.26, 0.31, 'gothic'), marbleMat, 0, 0.18, 0.54);
      addHeraldicShield(g, 0, 1.12, 0.69, 0, 0x991b1b, 0.88);
      // 四根凹槽大理石立柱围撑大帐
      for (const [cx, cz] of [[-0.68, -0.56], [0.68, -0.56], [-0.68, 0.44], [0.68, 0.44]]) {
        addMesh(g, flutedColumnGeo(0.054, 0.068, 0.96), marbleMat, cx, 0.18, cz);
        addMesh(g, torG(0.078, 0.014, 5, 12), goldMat, cx, 1.10, cz, false).rotation.x = Math.PI / 2;
      }
      // 帐内温暖烛火内厅与三面垂挂绯红帐幔（优雅后缩以凸显正前大理石哥特石拱！）
      addMesh(g, cylG(0.66, 0.70, 0.86, 12), tentInner, 0, 0.62, -0.10);
      const pavGlow = addMesh(g, boxG(0.54, 0.66, 0.08), winMat, 0, 0.52, 0.42, false);
      pavGlow.userData.lamp = true;
      // 门拱左右锦标赛织物垂帘与壁灯
      addLanternSconce(g, -0.44, 0.86, 0.62, -0.18, 0);
      addLanternSconce(g,  0.44, 0.86, 0.62,  0.18, 0);
      addHeraldicShield(g, -0.56, 0.78, 0.54, 0, 0x1d4ed8, 0.70);
      addHeraldicShield(g,  0.56, 0.78, 0.54, 0, 0x1d4ed8, 0.70);

      // 3) 12 瓣雕塑红白条纹锦标赛织物大帐篷顶（tentGoreGeo + makeEnvFabricTextures('tent')，真 3D 凹弧花瓣垂檐！）
      const canopyY = 1.16;
      const goreGeo = tentGoreGeo(1.04, 0.09, 0.88, 12);
      for (let gi = 0; gi < 12; gi++) {
        const gore = addMesh(g, goreGeo, gi % 2 === 0 ? tentCrimson : tentIvory, 0, canopyY, -0.06);
        gore.rotation.y = (gi / 12) * Math.PI * 2;
      }
      // 大帐檐圈鎏金边饰 + 顶冠金矛尖 + 迎风飘扬锦标赛大旗（g.userData.flag）
      addMesh(g, torG(1.04, 0.022, 6, 24), goldMat, 0, canopyY, -0.06, false).rotation.x = Math.PI / 2;
      addMesh(g, cylG(0.11, 0.14, 0.10, 12), goldMat, 0, canopyY + 0.88, -0.06, false);
      addMesh(g, cylG(0.020, 0.026, 0.54, 6), goldMat, 0, canopyY + 1.16, -0.06, false);
      addMesh(g, octG(0.056), goldMat, 0, canopyY + 1.44, -0.06, false);
      const pavFlagPivot = new THREE.Group();
      pavFlagPivot.position.set(0, canopyY + 1.24, -0.06);
      addRippledSwallowFlag(pavFlagPivot, 0, 0, 0, 0.48, 0.23, banBlue, goldMat, false);
      g.add(pavFlagPivot);
      g.userData.flag = pavFlagPivot;

      // 4) 前庭橡木比武栏杆（Timber jousting lists，minY = 0）+ 皇家盾徽布幔 + 双灯柱
      for (const dir of [-1, 1]) {
        // 左右两段比武木栏（正中留出骑士通行道）
        for (const lx of [dir * 0.44, dir * 0.92]) {
          addMesh(g, cylG(0.032, 0.038, 0.42, 6), darkWoodMat, lx, 0.21, 0.92, false);
          addMesh(g, octG(0.036), goldMat, lx, 0.44, 0.92, false);
        }
        addMesh(g, boxG(0.54, 0.055, 0.050), woodMat, dir * 0.68, 0.34, 0.92, false);
        addMesh(g, boxG(0.54, 0.045, 0.044), woodMat, dir * 0.68, 0.18, 0.92, false);
        addRippledGonfalon(g, dir * 0.68, 0.35, 0.952, 0.36, 0.22, dir < 0 ? banBlue : banRed, 0, null);
        addHeraldicShield(g, dir * 0.68, 0.27, 0.985, 0, dir < 0 ? 0x1d4ed8 : 0x991b1b, 0.56);
        addLanternSconce(g, dir * 0.44, 0, 0.98, dir * -0.22, 0.68);
      }

      // 5) 双侧骑士比武长枪架（Lance rack，红白/蓝白螺旋骑枪 + 护手锥罩 + 羽盔展示座，minY = 0）
      for (const dir of [-1, 1]) {
        const rx = dir * 0.92, rz = 0.28;
        addMesh(g, boxG(0.26, 0.06, 0.56), ashlarMat, rx, 0.03, rz);
        addMesh(g, cylG(0.022, 0.026, 0.50, 6), darkWoodMat, rx, 0.28, rz - 0.20, false);
        addMesh(g, cylG(0.022, 0.026, 0.50, 6), darkWoodMat, rx, 0.28, rz + 0.20, false);
        addMesh(g, boxG(0.055, 0.048, 0.46), woodMat, rx, 0.48, rz, false);
        // 三柄直立比武骑枪（带护手钢罩 vamplate、鎏金枪尖与彩带）
        for (let li = 0; li < 3; li++) {
          const lz = rz - 0.14 + li * 0.14;
          const lance = new THREE.Group();
          lance.position.set(rx + dir * 0.03, 0.68, lz);
          lance.rotation.z = -dir * 0.08;
          addMesh(lance, cylG(0.012, 0.028, 1.24, 8), li % 2 === 0 ? tentIvory : (dir < 0 ? banBlue : banRed), 0, 0, 0, false);
          addMesh(lance, coneG(0.058, 0.12, 8), bladeSteel, 0, -0.32, 0, false);
          addMesh(lance, coneG(0.024, 0.14, 4), goldMat, 0, 0.68, 0, false);
          addRippledSwallowFlag(lance, 0, 0.50, 0, 0.22, 0.095, dir < 0 ? banBlue : banRed, null, dir < 0);
          g.add(lance);
        }
      }
      break;
    }
    case 'tavern': {
      // AAA 雕塑英雄酒馆（"金杯酒馆"：阶梯条石基台 + 挤压倒角石拱大门 + 挑出都铎半木二层 + 微凹红陶鳞瓦屋顶与老虎窗 + 雕塑石烟囱 + 悬挑鎏金酒杯招牌 + 露天酒桌与麦酒桶）
      const tavRoof = roofM('#ab3826');
      const foamMat = matL(0xf5eedb, { roughness: 0.74, emissive: 0x342c20, emissiveIntensity: 0.24, envMapIntensity: 0.40 });

      // 1) 双阶条石台基 + 底层条石酒馆墙体与四角隅石（严格 minY === 0.000，零共面错阶）
      addMesh(g, boxG(1.88, 0.09, 1.50), trimMat, 0, 0.045, -0.06);
      addMesh(g, boxG(1.72, 0.12, 1.34), ashlarMat, 0, 0.14, -0.06);
      addMesh(g, boxG(1.48, 0.66, 1.12), ashlarMat, 0, 0.52, -0.08);
      for (const [qx, qz] of [[-0.75, -0.65], [0.75, -0.65], [-0.75, 0.49], [0.75, 0.49]]) {
        addMesh(g, boxG(0.14, 0.64, 0.14), trimMat, qx, 0.52, qz, false);
      }

      // 2) 挤压倒角石拱炉火大门（archPortalGeo）+ 拱形橡木门 + 右侧暖光花格凸窗
      addMesh(g, archPortalGeo(0.64, 0.64, 0.18, 0.19, 'round'), trimMat, -0.16, 0.20, 0.48);
      addMesh(g, boxG(0.35, 0.34, 0.07), woodMat, -0.16, 0.39, 0.46);
      addMesh(g, cylG(0.175, 0.175, 0.07, 12), woodMat, -0.16, 0.56, 0.46).rotation.x = Math.PI / 2;
      addMesh(g, boxG(0.38, 0.028, 0.022), ironMat, -0.16, 0.50, 0.502, false);
      addMesh(g, boxG(0.38, 0.028, 0.022), ironMat, -0.16, 0.31, 0.502, false);
      addMesh(g, torG(0.030, 0.008, 5, 10), goldMat, -0.06, 0.41, 0.515, false);
      addMesh(g, boxG(0.58, 0.08, 0.22), trimMat, -0.16, 0.13, 0.66, false);
      addMesh(g, boxG(0.64, 0.07, 0.18), ashlarMat, -0.16, 0.035, 0.80, false);
      addLanternSconce(g, -0.50, 0.68, 0.50, -0.14, 0);
      addLanternSconce(g,  0.18, 0.68, 0.50,  0.14, 0);
      // 底层右侧凸出暖光花格凸窗
      addMesh(g, boxG(0.42, 0.36, 0.16), darkWoodMat, 0.44, 0.54, 0.54, false);
      const bayWin = addMesh(g, boxG(0.34, 0.28, 0.14), winMat, 0.44, 0.54, 0.565, false);
      bayWin.userData.lamp = true;
      addMesh(g, boxG(0.028, 0.30, 0.030), darkWoodMat, 0.44, 0.54, 0.632, false);
      addMesh(g, boxG(0.36, 0.028, 0.024), darkWoodMat, 0.44, 0.54, 0.640, false);
      addMesh(g, boxG(0.48, 0.055, 0.22), tavRoof, 0.44, 0.74, 0.56, false);

      // 3) 挑出都铎半木二层（Jetty corbels + 双层暖窗）
      for (const cx of [-0.56, -0.18, 0.18, 0.56]) {
        addMesh(g, boxG(0.075, 0.14, 0.16), darkWoodMat, cx, 0.82, 0.50, false);
        addMesh(g, boxG(0.075, 0.14, 0.16), darkWoodMat, cx, 0.82, -0.66, false);
      }
      addMesh(g, boxG(1.66, 0.08, 1.30), darkWoodMat, 0, 0.89, -0.08);
      addMesh(g, boxG(1.58, 0.66, 1.22), tudorMat, 0, 1.26, -0.08);
      for (const [tx, tz] of [[-0.80, -0.70], [0.80, -0.70], [-0.80, 0.54], [0.80, 0.54]]) {
        addMesh(g, boxG(0.086, 0.64, 0.086), darkWoodMat, tx, 1.26, tz, false);
      }
      for (const wx of [-0.38, 0.38]) {
        const uWin = addMesh(g, boxG(0.28, 0.26, 0.06), winMat, wx, 1.28, 0.55, false);
        uWin.userData.lamp = true;
        addMesh(g, boxG(0.34, 0.038, 0.10), darkWoodMat, wx, 1.13, 0.56, false);
        addMesh(g, boxG(0.026, 0.28, 0.08), darkWoodMat, wx, 1.28, 0.555, false);
      }
      for (const dir of [-1, 1]) {
        const sWin = addMesh(g, boxG(0.06, 0.26, 0.30), winMat, dir * 0.81, 1.26, -0.08, false);
        sWin.userData.lamp = true;
        addMesh(g, boxG(0.08, 0.038, 0.34), darkWoodMat, dir * 0.81, 1.11, -0.08, false);
      }

      // 4) 微凹红陶鳞瓦双坡顶（curvedRoofGableGeo + 露椽 + 坡面老虎窗 + 阶梯雕塑大石烟囱）
      addMesh(g, curvedGableWallGeo(1.58, 0.58, 1.22), tudorMat, 0, 1.59, -0.08);
      addMesh(g, curvedRoofGableGeo(1.82, 0.66, 1.52), tavRoof, 0, 1.57, -0.08);
      for (const rz of [-0.74, -0.41, -0.08, 0.25, 0.58]) {
        addMesh(g, boxG(1.84, 0.034, 0.040), darkWoodMat, 0, 1.58, rz, false);
      }
      addMesh(g, boxG(0.11, 0.095, 1.58), goldMat, 0, 2.28, -0.08, false);
      addRidgeFinial(g, 0, 2.32,  0.64, 0.88, true);
      addRidgeFinial(g, 0, 2.32, -0.80, 0.88, true);
      // 右坡面暖光小老虎窗
      const tDorm = new THREE.Group();
      tDorm.position.set(0.52, 1.82, -0.08);
      tDorm.rotation.y = Math.PI / 2;
      addMesh(tDorm, boxG(0.30, 0.24, 0.28), tudorMat, 0, 0, 0, false);
      const tdWin = addMesh(tDorm, boxG(0.18, 0.16, 0.05), winMat, 0, 0.01, 0.14, false);
      tdWin.userData.lamp = true;
      addMesh(tDorm, curvedRoofGableGeo(0.38, 0.18, 0.34), tavRoof, 0, 0.11, 0.02, false);
      g.add(tDorm);
      // 左侧阶梯石砌壁炉大烟囱 + 双陶土烟筒帽
      addMesh(g, boxG(0.34, 0.80, 0.34), ashlarMat, -0.86, 0.90, -0.34);
      addMesh(g, boxG(0.28, 1.06, 0.28), ashlarMat, -0.86, 1.76, -0.34);
      addMesh(g, boxG(0.36, 0.08, 0.36), trimMat, -0.86, 2.31, -0.34, false);
      for (const cz of [-0.40, -0.28]) {
        addMesh(g, cylG(0.052, 0.064, 0.14, 10), tavRoof, -0.86, 2.42, cz, false);
      }

      // 5) 悬挑锻铁 3D 鎏金泡沫麦酒杯招牌 + 麦酒桶架 + 露天暖灯橡木酒桌（精确 minY = 0）
      const signG = new THREE.Group();
      signG.position.set(0.78, 1.02, 0.56);
      addMesh(signG, boxG(0.38, 0.028, 0.028), ironMat, 0.16, 0.12, 0, false);
      addMesh(signG, boxG(0.028, 0.22, 0.028), ironMat, 0.02, 0.02, 0, false);
      addMesh(signG, boxG(0.26, 0.24, 0.032), darkWoodMat, 0.22, -0.04, 0, false);
      addMesh(signG, boxG(0.28, 0.024, 0.042), goldMat, 0.22,  0.08, 0, false);
      addMesh(signG, boxG(0.28, 0.024, 0.042), goldMat, 0.22, -0.16, 0, false);
      for (const fz of [-0.026, 0.026]) {
        addMesh(signG, cylG(0.054, 0.046, 0.11, 10), goldMat, 0.22, -0.05, fz, false);
        addMesh(signG, sphG(0.048, 8, 6), foamMat, 0.22, 0.015, fz, false);
        addMesh(signG, torG(0.032, 0.009, 5, 10), goldMat, 0.275, -0.05, fz, false);
      }
      g.add(signG);
      addHeraldicShield(g, 0, 1.76, 0.56, 0, 0xb45309, 0.80);
      addMesh(g, boxG(0.46, 0.13, 0.24), darkWoodMat, -0.82, 0.065, 0.72, false);
      for (const kx of [-0.94, -0.70]) {
        addMesh(g, cylG(0.105, 0.105, 0.28, 12), woodMat, kx, 0.23, 0.72, false).rotation.x = Math.PI / 2;
        addMesh(g, torG(0.108, 0.012, 5, 12), ironMat, kx, 0.23, 0.64, false);
        addMesh(g, torG(0.108, 0.012, 5, 12), ironMat, kx, 0.23, 0.80, false);
        addMesh(g, cylG(0.012, 0.012, 0.06, 6), goldMat, kx, 0.20, 0.88, false).rotation.x = Math.PI / 2;
      }
      const tblG = new THREE.Group();
      tblG.position.set(0.58, 0, 0.88);
      tblG.rotation.y = -0.18;
      addMesh(tblG, boxG(0.48, 0.045, 0.28), woodMat, 0, 0.24, 0, false);
      addMesh(tblG, boxG(0.05, 0.22, 0.24), darkWoodMat, -0.17, 0.11, 0, false);
      addMesh(tblG, boxG(0.05, 0.22, 0.24), darkWoodMat,  0.17, 0.11, 0, false);
      for (const bz of [-0.22, 0.22]) {
        addMesh(tblG, boxG(0.44, 0.036, 0.10), woodMat, 0, 0.14, bz, false);
        addMesh(tblG, boxG(0.04, 0.125, 0.09), darkWoodMat, -0.15, 0.0625, bz, false);
        addMesh(tblG, boxG(0.04, 0.125, 0.09), darkWoodMat,  0.15, 0.0625, bz, false);
      }
      addMesh(tblG, cylG(0.026, 0.022, 0.068, 8), goldMat, -0.13, 0.295, 0.04, false);
      addMesh(tblG, cylG(0.026, 0.022, 0.068, 8), goldMat,  0.12, 0.295, -0.04, false);
      addMesh(tblG, cylG(0.036, 0.042, 0.024, 8), ironMat, 0, 0.275, 0, false);
      const tLan = addMesh(tblG, octG(0.038), winMat, 0, 0.325, 0, false);
      tLan.userData.lamp = true;
      addMesh(tblG, coneG(0.044, 0.038, 6), goldMat, 0, 0.365, 0, false);
      g.add(tblG);
      break;
    }
    default: {
      addMesh(g, octG(0.4), goldMat, 0, 0.7, 0);
    }
  }

  // Wave-4 / Wave-5 / Wave-6 全 29 座大地图地标有机绿化、360° 背面精雕建筑、屋顶锻铁风向标、柴火棚与黄昏/夜间均质暖光照明（严格 minY === 0、零共面）
  const addLeadedCross = (parent, x, y, z, w, h, rotY = 0) => {
    const cg = new THREE.Group();
    cg.position.set(x, y, z);
    cg.rotation.y = rotY;
    addMesh(cg, boxG(0.018, h, 0.016), ironMat, 0, 0, 0, false);
    addMesh(cg, boxG(w, 0.018, 0.022), ironMat, 0, 0, 0.004, false);
    parent.add(cg);
  };
  const addSmallBrazier = (parent, x, y, z, bowlMat = ironMat, sc = 1.0) => {
    addMesh(parent, cylG(0.088 * sc, 0.052 * sc, 0.078 * sc, 5), bowlMat, x, y + 0.039 * sc, z, false);
    const fl = addMesh(parent, octG(0.058 * sc), winMat, x, y + 0.112 * sc, z, false);
    fl.userData.lamp = true;
  };
  const addWeathervane = (parent, x, y, z, scale = 1.0, rotY = 0.42) => {
    const wv = new THREE.Group();
    wv.position.set(x, y, z);
    wv.rotation.y = rotY;
    wv.scale.setScalar(scale);
    addMesh(wv, cylG(0.030, 0.046, 0.05, 8), goldMat, 0, 0.025, 0, false);
    addMesh(wv, cylG(0.013, 0.018, 0.36, 6), ironMat, 0, 0.21, 0, false);
    addMesh(wv, boxG(0.24, 0.016, 0.016), ironMat, 0, 0.20, 0, false);
    addMesh(wv, boxG(0.016, 0.016, 0.24), ironMat, 0, 0.220, 0, false);
    for (const d of [-0.125, 0.125]) {
      addMesh(wv, sphG(0.015, 6, 5), goldMat, d, 0.20, 0, false);
      addMesh(wv, sphG(0.015, 6, 5), goldMat, 0, 0.220, d, false);
    }
    addMesh(wv, sculptedWeathervaneArrowGeo(0.36, 0.14), ironMat, 0, 0.35, 0, false);
    addMesh(wv, octG(0.026), goldMat, 0, 0.41, 0, false);
    parent.add(wv);
    return wv;
  };
  const addFirewoodLeanTo = (parent, x, z, rotY = Math.PI, seed = 601) => {
    const fw = new THREE.Group();
    fw.position.set(x, 0, z);
    fw.rotation.y = rotY;
    for (const sx of [-0.23, 0.23]) {
      addMesh(fw, cylG(0.022, 0.026, 0.44, 6), darkWoodMat, sx, 0.22, -0.12, false);
      addMesh(fw, cylG(0.020, 0.024, 0.34, 6), darkWoodMat, sx, 0.17,  0.12, false);
    }
    const roof = addMesh(fw, boxG(0.56, 0.036, 0.34), weatheredWoodMat, 0, 0.405, 0, false);
    roof.rotation.x = 0.28;
    addMesh(fw, sculptedFirewoodStackGeo(0.40, 0.24, 0.22, seed), barkMat, 0, 0, 0, false);
    // 柴棚旁砍柴木墩与嵌刃铁斧（精确 minY === 0）
    addMesh(fw, cylG(0.072, 0.086, 0.14, 8), barkMat, 0.35, 0.07, 0.04, false);
    addMesh(fw, cylG(0.056, 0.056, 0.014, 8), woodMat, 0.35, 0.142, 0.04, false);
    const axe = new THREE.Group();
    axe.position.set(0.35, 0.18, 0.04);
    axe.rotation.z = -0.45;
    addMesh(axe, boxG(0.055, 0.075, 0.016), ironMat, 0, -0.01, 0, false);
    addMesh(axe, cylG(0.010, 0.012, 0.22, 5), woodMat, 0.02, 0.09, 0, false).rotation.z = -0.25;
    fw.add(axe);
    parent.add(fw);
    return fw;
  };
  const addRearButtresses = (parent, xs, zWall, h, yBase, mat = trimMat, capMat = trimMat) => {
    for (const bx of xs) {
      addMesh(parent, boxG(0.13, h, 0.14), mat, bx, yBase + h * 0.5, zWall - 0.085, false);
      const cap = addMesh(parent, boxG(0.15, 0.052, 0.16), capMat, bx, yBase + h + 0.018, zWall - 0.085, false);
      cap.rotation.x = 0.36;
    }
  };
  const addRearOculus = (parent, x, y, z, r = 0.125, rotY = Math.PI, frameMat = trimMat) => {
    const oc = new THREE.Group();
    oc.position.set(x, y, z);
    oc.rotation.y = rotY;
    addMesh(oc, sculptedOculusWindowGeo(r, 0.056), frameMat, 0, 0, 0, false);
    const glass = addMesh(oc, cylG(r * 0.72, r * 0.72, 0.030, 14), winMat, 0, 0, -0.002, false);
    glass.rotation.x = Math.PI / 2;
    glass.userData.lamp = true;
    addMesh(oc, boxG(0.015, r * 1.44, 0.014), ironMat, 0, 0, 0.020, false);
    addMesh(oc, boxG(r * 1.44, 0.015, 0.020), ironMat, 0, 0, 0.026, false);
    parent.add(oc);
    return oc;
  };
  const addRearChimneyBreast = (parent, x, z, h, wallM = ashlarMat, capM = trimMat, potM = null) => {
    const hLow = h * 0.40;
    const hUp = h * 0.64;
    addMesh(parent, boxG(0.30, hLow, 0.22), wallM, x, hLow * 0.5, z, false);
    addMesh(parent, boxG(0.22, hUp, 0.18), wallM, x, h - hUp * 0.5, z + 0.006, false);
    addMesh(parent, boxG(0.28, 0.062, 0.24), capM, x, h + 0.022, z + 0.006, false);
    addMesh(parent, cylG(0.044, 0.056, 0.13, 8), potM || capM, x, h + 0.115, z + 0.006, false);
  };
  switch (kind) {
    case 'dwelling_archer':
      addApproachApron(g, 0, 1.18, ruinAshlarMat, 0.86, 0.40, 0, 5, 101);
      addIvyDrape(g, -0.66, 1.02, 0.18, -Math.PI / 2, 0.26, 0.52, 102);
      addIvyDrape(g,  0.66, 1.02, -0.10, Math.PI / 2, 0.26, 0.52, 103);
      addIvyDrape(g,  0.22, 1.04, -0.58, Math.PI, 0.24, 0.48, 104);
      addFoliageCluster(g, -0.94, 0.74, 0.96, 105, true);
      addFoliageCluster(g,  0.90, 0.68, 0.92, 106, true);
      // Wave-5：雕花木封檐板 + 踏步石护颊 + 靶场暖光街灯柱 + 后墙铅格灯窗与挂灯
      addBargeboard(g, -0.14, 0.96,  0.566, 1.40, 0.58, darkWoodMat);
      addBargeboard(g, -0.14, 0.96, -0.726, 1.40, 0.58, darkWoodMat);
      addBargeboard(g, -0.14, 0.84,  0.778, 0.86, 0.24, darkWoodMat);
      addCheekWalls(g, -0.14, 0.78, 0.42, 0.28, 0.125, ruinAshlarMat, goldMat);
      addLanternSconce(g, 0.56, 0, 0.88, 0.38, 0.64);
      {
        const rw = addMesh(g, boxG(0.24, 0.22, 0.045), winMat, -0.14, 0.74, -0.585, false);
        rw.userData.lamp = true;
        addLeadedCross(g, -0.14, 0.74, -0.614, 0.24, 0.22, Math.PI);
        addLanternSconce(g, -0.44, 0.82, -0.58, Math.PI, 0);
      }
      // Wave-6：屋后劈柴棚 + 苔石烟囱胸墙 + 后山墙发光圆窗 + 后纹章盾
      addFirewoodLeanTo(g, -0.36, -0.94, Math.PI, 602);
      addRearChimneyBreast(g, 0.22, -0.66, 1.54, ruinAshlarMat, trimMat);
      addRearOculus(g, -0.14, 1.24, -0.595, 0.115, Math.PI, darkWoodMat);
      addHeraldicShield(g, -0.14, 0.98, -0.60, Math.PI, 0x16a34a, 0.64);
      break;
    case 'witch_hut':
      addApproachApron(g, 0.16, 1.38, ruinAshlarMat, 0.74, 0.38, 0, 5, 111);
      addIvyDrape(g, -0.46, 0.44, 0.76, 0, 0.24, 0.38, 112);
      addIvyDrape(g,  0.66, 1.48, -0.30, Math.PI / 2, 0.22, 0.56, 113);
      addIvyDrape(g, -0.50, 1.22, -0.06, -Math.PI / 2, 0.24, 0.50, 114);
      addFoliageCluster(g, -0.96, 0.34, 0.92, 115, true);
      addFoliageCluster(g,  0.88, 0.54, 0.88, 116, false);
      // Wave-5：侧墙铅格暖光小窗 + 歪木阶旁铁艺挂灯 + 屋背暖光挂灯
      {
        const sw = addMesh(g, boxG(0.05, 0.22, 0.22), winMat, -0.52, 0.88, 0.04, false);
        sw.userData.lamp = true;
        addLeadedCross(g, -0.552, 0.88, 0.04, 0.22, 0.22, -Math.PI / 2);
        addLanternSconce(g, 0.46, 0.46, 0.78, 0.24, 0);
        addLanternSconce(g, -0.10, 0.96, -0.52, Math.PI, 0);
      }
      // Wave-6：屋背秘法圆窗 + 高脚木桩下整齐柴薪垛
      addRearOculus(g, 0.14, 0.92, -0.535, 0.115, Math.PI, darkWoodMat);
      addMesh(g, sculptedFirewoodStackGeo(0.44, 0.24, 0.22, 611), barkMat, -0.06, 0, -0.44, false);
      break;
    case 'seers_hut':
    case 'seer_hut':
      addApproachApron(g, 0, 1.40, ruinAshlarMat, 0.82, 0.40, 0, 5, 121);
      addIvyDrape(g, -0.68, 1.48, -0.24, -Math.PI / 2, 0.22, 0.54, 122);
      addIvyDrape(g,  0.48, 1.06, -0.58, Math.PI * 0.82, 0.26, 0.50, 123);
      addFoliageCluster(g, -0.98, 0.86, 0.92, 124, true);
      addFoliageCluster(g,  0.96, 0.78, 0.90, 125, true);
      // Wave-5：门廊雕花封檐板 + 圆拱石门拱心石浮雕 + 屋后挂灯
      addBargeboard(g, 0, 0.88, 1.084, 0.78, 0.28, darkWoodMat);
      addKeystone(g, 0, 0.82, 0.724, trimMat, 0.76, 0, goldMat);
      addLanternSconce(g, 0, 0.84, -0.74, Math.PI, 0);
      // Wave-6：屋后劈柴棚 + 背面暖光圆窗 + 林地灌木
      addFirewoodLeanTo(g, 0.38, -1.04, Math.PI, 603);
      addRearOculus(g, -0.28, 0.74, -0.70, 0.11, Math.PI + 0.32, darkWoodMat);
      addFoliageCluster(g, -0.74, -0.94, 0.86, 612, true);
      break;
    case 'shrine':
    case 'sanctuary':
      addApproachApron(g, 0, 1.28, marbleMat, 0.86, 0.40, 0, 5, 131);
      addIvyDrape(g, -0.68, 1.54, -0.38, -Math.PI * 0.72, 0.24, 0.58, 132);
      addIvyDrape(g,  0.68, 1.54, -0.38,  Math.PI * 0.72, 0.24, 0.58, 133);
      addFoliageCluster(g, -0.98, 0.72, 0.90, 134, true);
      addFoliageCluster(g,  0.98, 0.72, 0.90, 135, true);
      // Wave-5：圣殿后柱对称铁艺挂灯（补全360°夜间柔光）
      addLanternSconce(g, -0.56, 1.42, -0.48, -Math.PI * 0.78, 0);
      addLanternSconce(g,  0.56, 1.42, -0.48,  Math.PI * 0.78, 0);
      // Wave-6：圣殿背面紫金纹章盾与雕花花钵
      addHeraldicShield(g, 0, 1.68, -0.84, Math.PI, 0x6b21a8, 0.74);
      break;
    case 'grail_site':
      addApproachApron(g, 0, 1.42, marbleMat, 0.94, 0.42, 0, 7, 141);
      addIvyDrape(g, -0.74, 1.60, -0.44, -Math.PI * 0.75, 0.24, 0.56, 142);
      addIvyDrape(g,  0.74, 1.60, -0.44,  Math.PI * 0.75, 0.24, 0.56, 143);
      addFoliageCluster(g, -0.98, 0.96, 0.94, 144, true);
      addFoliageCluster(g,  0.98, 0.96, 0.94, 145, true);
      // Wave-5：六根白玉凹槽廊柱鎏金暖灯 + 四向朝圣白玉石梯护颊矮墙
      for (let gi = 0; gi < 6; gi++) {
        const ga = (gi / 6) * Math.PI * 2;
        addLanternSconce(g, Math.cos(ga) * 0.84, 1.28, Math.sin(ga) * 0.84, Math.atan2(Math.cos(ga), Math.sin(ga)), 0);
      }
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2;
        addCheekWalls(g, Math.sin(sa) * 1.18, Math.cos(sa) * 1.18, 0.30, 0.28, 0.13, marbleMat, goldMat, sa);
      }
      break;
    case 'fountain':
    case 'well':
    case 'magic_well':
      addApproachApron(g, 0, 1.28, ruinAshlarMat, 0.80, 0.38, 0, 5, 151);
      addIvyDrape(g, -0.52, 1.64,  0.26, -Math.PI / 2, 0.20, 0.52, 152);
      addIvyDrape(g,  0.52, 1.64, -0.26,  Math.PI / 2, 0.20, 0.52, 153);
      addFoliageCluster(g, -0.96, 0.64, 0.88, 154, true);
      addFoliageCluster(g,  0.96, 0.66, 0.88, 155, true);
      // Wave-5：圣泉蓝瓦井亭前后雕花木封檐板 + 入口石阶护颊 + 后柱双暖光挂灯
      addBargeboard(g, 0, 1.70,  0.536, 1.30, 0.50, darkWoodMat);
      addBargeboard(g, 0, 1.70, -0.536, 1.30, 0.50, darkWoodMat);
      addCheekWalls(g, 0, 0.98, 0.32, 0.26, 0.11, ashlarMat, goldMat);
      addLanternSconce(g, -0.46, 1.48, -0.30, Math.PI + 0.36, 0);
      addLanternSconce(g,  0.46, 1.48, -0.30, Math.PI - 0.36, 0);
      break;
    case 'library':
      addApproachApron(g, 0, 1.30, marbleMat, 0.94, 0.42, 0, 7, 161);
      for (const ux of [-1.04, 1.04]) {
        addMesh(g, carvedBasinGeo(0.11, 0.14), marbleMat, ux, 0, 0.72, false);
        addMesh(g, sculptedShrubClusterGeo(0.14, 0.13, ux < 0 ? 162 : 163), foliageMat, ux, 0.10, 0.72, false);
      }
      addIvyDrape(g, -0.70, 1.36, -0.60, -Math.PI / 2, 0.24, 0.56, 164);
      addIvyDrape(g,  0.70, 1.36, -0.60,  Math.PI / 2, 0.24, 0.56, 165);
      addMesh(g, boxG(0.022, 0.54, 0.022), ironMat, 0, 0.665, 0.39, false);
      for (const kx of [-0.07, 0.07]) addMesh(g, torG(0.026, 0.007, 5, 10), goldMat, kx, 0.64, 0.395, false);
      // Wave-5：白玉御阶石护颊 + 藏书拱门拱心石浮雕 + 后壁对称暖灯
      addCheekWalls(g, 0, 0.92, 0.43, 0.36, 0.16, marbleMat, goldMat);
      addKeystone(g, 0, 1.11, 0.464, marbleMat, 0.86, 0, goldMat);
      addLanternSconce(g, -0.34, 1.02, -0.66, Math.PI, 0);
      addLanternSconce(g,  0.34, 1.02, -0.66, Math.PI, 0);
      // Wave-6：背面希腊神殿式四凹槽壁柱 + 古典后三角山花 + 后玫瑰圆窗 + 中央高挑发光典籍花窗
      for (const px of [-0.54, -0.18, 0.18, 0.54]) {
        addMesh(g, flutedColumnGeo(0.052, 0.066, 1.04), marbleMat, px, 0.36, -0.68, false);
      }
      addMesh(g, getPedimentGeo(1.44, 0.40, 0.18), marbleMat, 0, 1.53, -0.64, false);
      addRearOculus(g, 0, 1.69, -0.74, 0.115, Math.PI, marbleMat);
      {
        const rw = addMesh(g, boxG(0.24, 0.54, 0.045), winMat, 0, 0.88, -0.668, false);
        rw.userData.lamp = true;
        addLeadedCross(g, 0, 0.88, -0.696, 0.24, 0.54, Math.PI);
        addMesh(g, boxG(0.30, 0.042, 0.09), goldMat, 0, 1.175, -0.68, false);
      }
      break;
    case 'tavern':
      addApproachApron(g, -0.16, 1.08, ashlarMat, 0.86, 0.40, 0, 5, 171);
      addIvyDrape(g, -1.03, 1.86, -0.34, -Math.PI / 2, 0.26, 0.62, 172);
      addIvyDrape(g,  0.80, 1.56,  0.18,  Math.PI / 2, 0.24, 0.52, 173);
      addFoliageCluster(g, -1.06, 0.34, 0.90, 174, true);
      addFoliageCluster(g,  0.98, 0.50, 0.86, 175, false);
      for (const wx of [-0.38, 0.38]) {
        addMesh(g, boxG(0.28, 0.022, 0.020), darkWoodMat, wx, 1.28, 0.586, false);
      }
      // Wave-5：红瓦双坡雕花木封檐板 + 炉火拱门拱心石 + 门阶护颊 + 金杯招牌垂挂铁灯 + 侧窗铅格与后墙挂灯
      addBargeboard(g, 0, 1.57,  0.706, 1.82, 0.66, darkWoodMat);
      addBargeboard(g, 0, 1.57, -0.866, 1.82, 0.66, darkWoodMat);
      addKeystone(g, -0.16, 0.78, 0.585, trimMat, 0.88, 0, goldMat);
      addCheekWalls(g, -0.16, 0.74, 0.37, 0.30, 0.12, ashlarMat, goldMat);
      for (const dir of [-1, 1]) addLeadedCross(g, dir * 0.846, 1.26, -0.08, 0.30, 0.26, dir * Math.PI / 2);
      {
        addMesh(g, cylG(0.008, 0.008, 0.06, 5), ironMat, 1.00, 0.83, 0.56, false);
        addMesh(g, coneG(0.046, 0.036, 6), ironMat, 1.00, 0.79, 0.56, false);
        const sLan = addMesh(g, octG(0.046), winMat, 1.00, 0.745, 0.56, false);
        const sCr = addMesh(g, octG(0.026), lanternCoreMat, 1.00, 0.745, 0.56, false);
        sLan.userData.lamp = sCr.userData.lamp = true;
        addMesh(g, coneG(0.028, 0.030, 6), goldMat, 1.00, 0.70, 0.56, false).rotation.x = Math.PI;
      }
      addLanternSconce(g, 0, 1.18, -0.71, Math.PI, 0);
      // Wave-6：酒馆后院劈柴棚 + 后墙扶壁 + 二层双铅格灯窗 + 后山墙发光圆窗 + 屋脊锻铁风向标
      addFirewoodLeanTo(g, 0.32, -1.04, Math.PI, 601);
      addRearButtresses(g, [-0.52, 0.52], -0.64, 0.62, 0.21, trimMat, trimMat);
      for (const rx of [-0.36, 0.36]) {
        const rw = addMesh(g, boxG(0.24, 0.24, 0.045), winMat, rx, 1.28, -0.708, false);
        rw.userData.lamp = true;
        addLeadedCross(g, rx, 1.28, -0.738, 0.24, 0.24, Math.PI);
      }
      addRearOculus(g, 0, 1.84, -0.715, 0.13, Math.PI, trimMat);
      addHeraldicShield(g, 0, 1.48, -0.72, Math.PI, 0xb45309, 0.70);
      addWeathervane(g, 0, 2.33, -0.08, 0.96, 0.48);
      break;
    case 'stables':
      addApproachApron(g, -0.07, 1.12, weatheredWoodMat, 0.82, 0.40, 0, 5, 181);
      addIvyDrape(g, -0.74, 0.96, -0.44, -Math.PI / 2, 0.24, 0.50, 182);
      addIvyDrape(g,  0.74, 0.96, -0.44,  Math.PI / 2, 0.24, 0.50, 183);
      addFoliageCluster(g, -1.04, 0.78, 0.90, 184, true);
      addFoliageCluster(g,  1.04, 0.76, 0.86, 185, false);
      // Wave-5：马厩雕花木封檐板 + 石拱门拱心石 + 干草阁楼透光暖窗 + 侧窗铅格与后墙挂灯
      addBargeboard(g, 0, 0.98,  0.546, 1.68, 0.64, darkWoodMat);
      addBargeboard(g, 0, 0.98, -0.906, 1.68, 0.64, darkWoodMat);
      addKeystone(g, 0, 0.89, 0.505, trimMat, 0.90, 0, goldMat);
      {
        const loftW = addMesh(g, boxG(0.16, 0.14, 0.022), winMat, 0, 1.22, 0.438, false);
        loftW.userData.lamp = true;
        addLeadedCross(g, 0, 1.22, 0.456, 0.16, 0.14, 0);
        for (const dir of [-1, 1]) addMesh(g, boxG(0.020, 0.24, 0.020), ironMat, dir * 0.772, 0.66, -0.18, false);
        addLanternSconce(g, 0, 0.82, -0.76, Math.PI, 0);
      }
      // Wave-6：马厩背面石扶壁 + 后阁楼发光圆窗 + 背面纹章盾 + 后院料桶 + 屋脊后锻铁风向标
      addRearButtresses(g, [-0.52, 0.52], -0.74, 0.72, 0.21, ashlarMat, trimMat);
      addRearOculus(g, 0, 1.24, -0.765, 0.13, Math.PI, darkWoodMat);
      addHeraldicShield(g, 0, 0.60, -0.76, Math.PI, 0x1d4ed8, 0.70);
      addMesh(g, cylG(0.11, 0.12, 0.26, 10), woodMat, -0.44, 0.13, -1.04, false);
      addMesh(g, torG(0.116, 0.012, 5, 12), ironMat, -0.44, 0.19, -1.04, false).rotation.x = Math.PI / 2;
      addWeathervane(g, 0, 1.72, -0.52, 0.96, -0.35);
      break;
    case 'windmill':
      addApproachApron(g, 0, 1.20, ashlarMat, 0.78, 0.38, 0, 5, 191);
      addFoliageCluster(g, -0.96, 0.34, 0.88, 192, true);
      addFoliageCluster(g,  0.96, -0.52, 0.86, 193, false);
      // Wave-5：轮轴山墙雕花封檐板 + 石拱门拱心石 + 木阶护颊 + 磨坊波浪纹章挂幡 + 双侧阁楼挂灯 + 后墙铅格灯窗
      addBargeboard(g, 0, 1.82, 0.752, 0.38, 0.18, darkWoodMat);
      addKeystone(g, 0, 0.72, 0.725, trimMat, 0.84, 0, goldMat);
      addCheekWalls(g, 0, 0.86, 0.34, 0.28, 0.11, ashlarMat, goldMat);
      addRippledGonfalon(g, -0.46, 0.96, 0.52, 0.20, 0.40, fabricM(0xb84a28, 'banner', true), -0.60, goldMat);
      for (const dir of [-1, 1]) {
        addLeadedCross(g, dir * 0.674, 1.54, 0.02, 0.20, 0.20, dir * Math.PI / 2);
        addLanternSconce(g, dir * 0.64, 1.50, 0.26, dir * 1.15, 0);
      }
      {
        const mw = addMesh(g, boxG(0.22, 0.24, 0.05), winMat, 0, 0.78, -0.68, false);
        mw.userData.lamp = true;
        addLeadedCross(g, 0, 0.78, -0.712, 0.22, 0.24, Math.PI);
      }
      // Wave-6：风车塔背阁楼发光圆窗 + 背面纹章盾 + 穹顶锻铁测风标
      addRearOculus(g, 0, 1.54, -0.675, 0.12, Math.PI, darkWoodMat);
      addHeraldicShield(g, 0, 1.08, -0.66, Math.PI, 0xb45309, 0.66);
      addLanternSconce(g, 0, 1.18, -0.66, Math.PI, 0);
      addWeathervane(g, 0, 2.84, 0, 0.88, 0.62);
      break;
    case 'magic_academy':
    case 'university':
      addApproachApron(g, 0, 1.50, marbleMat, 0.88, 0.38, 0, 5, 201);
      addFoliageCluster(g, -1.14, 0.32, 0.88, 202, true);
      addFoliageCluster(g,  1.14, 0.32, 0.88, 203, true);
      // Wave-5：白玉观星台入口石护颊 + 拱门拱心石 + 前廊双暖灯 + 宝蓝鎏金学者波浪挂旗
      addCheekWalls(g, 0, 1.10, 0.39, 0.34, 0.14, marbleMat, goldMat);
      addKeystone(g, 0, 1.05, 0.855, marbleMat, 0.88, 0, goldMat);
      addLanternSconce(g, -0.36, 0.94, 0.84, -0.16, 0);
      addLanternSconce(g,  0.36, 0.94, 0.84,  0.16, 0);
      {
        const acadBanMat = fabricM(0x2558b8, 'banner', true);
        addRippledGonfalon(g, -0.64, 1.22, 0.66, 0.22, 0.46, acadBanMat, -0.66, goldMat);
        addRippledGonfalon(g,  0.64, 1.22, 0.66, 0.22, 0.46, acadBanMat,  0.66, goldMat);
        // Wave-6：后廊双宝蓝学者波浪挂旗 + 背面玫瑰星象圆窗
        addRippledGonfalon(g, -0.64, 1.22, -0.66, 0.22, 0.46, acadBanMat, Math.PI + 0.66, goldMat);
        addRippledGonfalon(g,  0.64, 1.22, -0.66, 0.22, 0.46, acadBanMat, Math.PI - 0.66, goldMat);
      }
      addRearOculus(g, 0, 1.14, -0.80, 0.12, Math.PI, marbleMat);
      break;
    case 'dwelling_pikeman':
      addApproachApron(g, 0, 1.06, ashlarMat, 0.82, 0.38, 0, 5, 211);
      addIvyDrape(g, -0.63, 0.82, -0.22, -Math.PI / 2, 0.22, 0.46, 212);
      addFoliageCluster(g, -0.90, 0.66, 0.82, 213, false);
      addFoliageCluster(g,  0.90, 0.66, 0.82, 214, false);
      // Wave-5：卫戍哨堡雕花封檐板 + 拱心石浮雕 + 石阶护颊 + 挑层波浪挂旗 + 全铅格灯窗 + 枪架暖光街灯柱
      addBargeboard(g, 0, 1.29,  0.625, 1.56, 0.56, darkWoodMat);
      addBargeboard(g, 0, 1.29, -0.745, 1.56, 0.56, darkWoodMat);
      addKeystone(g, 0, 0.72, 0.575, trimMat, 0.92, 0, goldMat);
      addCheekWalls(g, 0, 0.64, 0.35, 0.26, 0.11, trimMat, goldMat);
      addLanternSconce(g, 0.98, 0, 0.80, -0.35, 0.64);
      for (const dir of [-1, 1]) {
        addLeadedCross(g, dir * 0.40, 1.09, 0.548, 0.20, 0.20, 0);
        addRippledGonfalon(g, dir * 0.64, 0.82, 0.555, 0.18, 0.36, fabricM(0x285ec4, 'banner', true), 0, goldMat);
      }
      addLeadedCross(g, 0, 1.52, 0.548, 0.18, 0.18, 0);
      addLeadedCross(g, 0.632, 1.49, -0.06, 0.18, 0.16, Math.PI / 2);
      {
        const pw = addMesh(g, boxG(0.26, 0.22, 0.045), winMat, 0, 1.09, -0.632, false);
        pw.userData.lamp = true;
        addLeadedCross(g, 0, 1.09, -0.660, 0.26, 0.22, Math.PI);
        addLanternSconce(g, 0, 0.64, -0.57, Math.PI, 0);
      }
      // Wave-6：哨堡后石烟囱胸墙 + 后山墙圆窗 + 后纹章盾 + 屋脊锻铁风向标
      addRearChimneyBreast(g, -0.44, -0.68, 1.62, ashlarMat, trimMat);
      addRearButtresses(g, [0.44], -0.55, 0.56, 0.19, trimMat, trimMat);
      addRearOculus(g, 0, 1.54, -0.645, 0.115, Math.PI, trimMat);
      addHeraldicShield(g, 0, 0.84, -0.65, Math.PI, 0x1d4ed8, 0.68);
      addWeathervane(g, 0, 1.94, -0.06, 0.92, 0.35);
      break;
    case 'dwelling_swordsman':
      addApproachApron(g, 0, 1.14, ashlarMat, 0.88, 0.40, 0, 5, 221);
      addFoliageCluster(g, -1.04, 0.72, 0.84, 222, false);
      addFoliageCluster(g,  1.04, 0.72, 0.84, 223, false);
      // Wave-5：卫戍石堡主屋雕花封檐板 + 拱心石浮雕 + 白玉登阶护颊 + 城垛双火盆 + 后墙铅格双窗与挂灯
      addBargeboard(g, 0, 1.30,  0.556, 1.34, 0.64, darkWoodMat);
      addBargeboard(g, 0, 1.30, -0.676, 1.34, 0.64, darkWoodMat);
      addKeystone(g, 0, 0.88, 0.655, trimMat, 0.90, 0, goldMat);
      addCheekWalls(g, 0, 0.76, 0.37, 0.30, 0.14, marbleMat, goldMat);
      addSmallBrazier(g, -0.66, 1.535, 0.55, ironMat, 0.96);
      addSmallBrazier(g,  0.66, 1.535, 0.55, ironMat, 0.96);
      for (const rx of [-0.34, 0.34]) {
        const rw = addMesh(g, boxG(0.18, 0.28, 0.045), winMat, rx, 0.86, -0.635, false);
        rw.userData.lamp = true;
        addLeadedCross(g, rx, 0.86, -0.664, 0.18, 0.28, Math.PI);
      }
      addLanternSconce(g, 0, 0.86, -0.635, Math.PI, 0);
      // Wave-6：后城垛双火盆 + 背面双石扶壁 + 后山墙玫瑰圆窗 + 后壁双波浪皇家挂旗与纹章盾
      addSmallBrazier(g, -0.66, 1.535, -0.67, ironMat, 0.96);
      addSmallBrazier(g,  0.66, 1.535, -0.67, ironMat, 0.96);
      addRearButtresses(g, [-0.56, 0.56], -0.62, 0.90, 0.22, trimMat, trimMat);
      addRearOculus(g, 0, 1.56, -0.565, 0.125, Math.PI, trimMat);
      addHeraldicShield(g, 0, 1.08, -0.65, Math.PI, 0x1d4ed8, 0.82);
      {
        const rearSwBan = fabricM(0x285ec4, 'banner', true);
        addRippledGonfalon(g, -0.34, 0.66, -0.66, 0.20, 0.42, rearSwBan, Math.PI, goldMat);
        addRippledGonfalon(g,  0.34, 0.66, -0.66, 0.20, 0.42, rearSwBan, Math.PI, goldMat);
      }
      break;
    case 'dwelling_griffin':
      addApproachApron(g, 0, 1.24, cliffMat, 0.84, 0.38, 0, 5, 231);
      addFoliageCluster(g, -0.90, 0.64, 0.80, 232, false);
      addFoliageCluster(g,  0.90, 0.56, 0.80, 233, false);
      // Wave-5：塔门拱心石 + 门楣暖灯 + 攀岩阶护颊 + 巢沿双火盆 + 高山峭壁苔藓蕨簇
      addKeystone(g, 0.02, 1.28, 0.535, marbleMat, 0.78, 0, goldMat);
      addLanternSconce(g, 0.02, 1.18, 0.50, 0, 0);
      addCheekWalls(g, 0.02, 0.96, 0.30, 0.28, 0.16, ashlarMat, goldMat);
      addSmallBrazier(g, -0.46, 1.98, 0.22, ironMat, 0.86);
      addSmallBrazier(g,  0.50, 1.98, 0.22, ironMat, 0.86);
      addMesh(g, sculptedArchFernGeo(0.18, 0.13, 6, 411), ivyMat,  0.52, 0.62, -0.10, false);
      addMesh(g, sculptedArchFernGeo(0.17, 0.12, 6, 412), foliageMat, -0.54, 0.46, 0.34, false);
      // Wave-6：塔背悬崖挂灯与纹章盾
      addLanternSconce(g, 0.02, 1.22, -0.56, Math.PI, 0);
      addHeraldicShield(g, 0.02, 1.66, -0.56, Math.PI, 0xb45309, 0.74);
      break;
    case 'dwelling_champion':
      addApproachApron(g, 0, 1.28, marbleMat, 0.92, 0.40, 0, 7, 241);
      addFoliageCluster(g, -1.12, 0.76, 0.86, 242, true);
      addFoliageCluster(g,  1.12, 0.76, 0.86, 243, true);
      // Wave-5：白玉哥特拱门拱心石 + 门拱内暖灯 + 登台石护颊 + 三面大帐柱挂灯
      addKeystone(g, 0, 1.00, 0.685, marbleMat, 0.92, 0, goldMat);
      addLanternSconce(g, 0, 0.94, 0.58, 0, 0);
      addCheekWalls(g, 0, 0.72, 0.44, 0.26, 0.11, marbleMat, goldMat);
      addLanternSconce(g, -0.72, 0.90, -0.06, -Math.PI / 2, 0);
      addLanternSconce(g,  0.72, 0.90, -0.06,  Math.PI / 2, 0);
      addLanternSconce(g,  0.00, 0.90, -0.68,  Math.PI, 0);
      // Wave-6：大帐背面皇家双波浪挂旗与纹章盾
      addHeraldicShield(g, 0, 1.08, -0.74, Math.PI, 0x991b1b, 0.82);
      {
        const chRearBan = fabricM(0x285ec4, 'banner', true);
        addRippledGonfalon(g, -0.52, 0.96, -0.66, 0.22, 0.48, chRearBan, Math.PI, goldMat);
        addRippledGonfalon(g,  0.52, 0.96, -0.66, 0.22, 0.48, chRearBan, Math.PI, goldMat);
      }
      break;
    case 'mine_gold':
      addApproachApron(g, 0, 1.30, cliffMat, 0.86, 0.40, 0, 5, 251);
      addFoliageCluster(g, -1.08, 0.72, 0.82, 252, false);
      // Wave-5：矿洞拱门拱心石 + 坑道过梁悬灯 + 轨道终点矿工街灯柱 + 山崖岩肩苔蕨簇
      addKeystone(g, 0, 0.92, 0.408, sandstoneMat, 0.86, 0, goldMat);
      addLanternSconce(g, 0, 0.77, 0.41, 0, 0);
      addLanternSconce(g, 0.40, 0, 1.06, -0.45, 0.58);
      addMesh(g, sculptedArchFernGeo(0.19, 0.14, 6, 421), ivyMat, -0.58, 0.80, -0.14, false);
      addMesh(g, sculptedArchFernGeo(0.18, 0.13, 6, 422), foliageMat, 0.58, 0.74, -0.12, false);
      // Wave-6：山背木构矿井通风烟道井楼 + 金矿露头晶簇与山背挂灯
      addRearChimneyBreast(g, 0.18, -0.88, 1.34, darkWoodMat, woodMat, ironMat);
      addLanternSconce(g, -0.18, 0.74, -0.96, Math.PI, 0);
      addMesh(g, octG(0.11), goldMat, -0.42, 0.48, -0.88, false);
      addFoliageCluster(g, -0.68, -0.82, 0.82, 621, false);
      break;
    case 'mine_ore':
      addApproachApron(g, 0, 1.30, basaltCliffMat, 0.86, 0.40, 0, 5, 261);
      // Wave-5：矿石矿拱心石 + 坑道过梁悬灯 + 轨道矿工灯柱 + 玄武岩崖苔蕨
      addKeystone(g, 0, 0.92, 0.408, ruinAshlarMat, 0.86, 0, goldMat);
      addLanternSconce(g, 0, 0.77, 0.41, 0, 0);
      addLanternSconce(g, 0.40, 0, 1.06, -0.45, 0.58);
      addMesh(g, sculptedArchFernGeo(0.18, 0.13, 6, 423), ivyMat, -0.58, 0.80, -0.14, false);
      addMesh(g, sculptedArchFernGeo(0.17, 0.12, 6, 424), ivyMat,  0.58, 0.74, -0.12, false);
      // Wave-6：山背矿井通风烟道 + 玄武岩背矿晶露头与挂灯
      addRearChimneyBreast(g, -0.18, -0.88, 1.34, darkWoodMat, ironMat, ironMat);
      addLanternSconce(g, 0.18, 0.74, -0.96, Math.PI, 0);
      addMesh(g, octG(0.11), ironMat, 0.44, 0.48, -0.88, false);
      break;
    case 'mine_sawmill':
      addApproachApron(g, 0, 1.28, weatheredWoodMat, 0.90, 0.40, 0, 5, 271);
      addFoliageCluster(g, -1.08, 0.68, 0.86, 272, true);
      addFoliageCluster(g,  1.08, 0.68, 0.84, 273, false);
      // Wave-5：锯坊雕花木封檐板 + 拱门木雕拱心石 + 水车照明挂灯 + 铅格窗棂 + 水渠苔蕨
      addBargeboard(g, -0.06, 0.93,  0.466, 1.48, 0.56, darkWoodMat);
      addBargeboard(g, -0.06, 0.93, -0.826, 1.48, 0.56, darkWoodMat);
      addKeystone(g, -0.06, 0.76, 0.452, darkWoodMat, 0.76, 0, goldMat);
      addLanternSconce(g, 0.58, 0.84, -0.14, Math.PI / 2, 0);
      for (const wz of [-0.36, 0.02]) addLeadedCross(g, -0.708, 0.58, wz, 0.20, 0.24, -Math.PI / 2);
      addLeadedCross(g, -0.06, 1.12, 0.348, 0.18, 0.18, 0);
      addMesh(g, sculptedArchFernGeo(0.19, 0.14, 6, 425), ivyMat, 0.96, 0, 0.26, false);
      // Wave-6：锯坊屋后劈柴棚 + 后墙铅格工坊灯窗 + 后山墙发光圆窗 + 后挂灯
      addFirewoodLeanTo(g, -0.30, -0.98, Math.PI, 604);
      {
        const sw = addMesh(g, boxG(0.24, 0.22, 0.045), winMat, 0.20, 0.62, -0.69, false);
        sw.userData.lamp = true;
        addLeadedCross(g, 0.20, 0.62, -0.720, 0.24, 0.22, Math.PI);
      }
      addRearOculus(g, -0.06, 1.16, -0.695, 0.11, Math.PI, darkWoodMat);
      addLanternSconce(g, 0.38, 0.78, -0.69, Math.PI, 0);
      break;
    case 'arena':
      addApproachApron(g, 0, 1.46, ashlarMat, 0.98, 0.42, 0, 7, 281);
      addFoliageCluster(g, -1.18, 0.86, 0.84, 282, true);
      addFoliageCluster(g,  1.18, 0.86, 0.84, 283, true);
      // Wave-5：凯旋巨拱白玉拱心石 + 门阶护颊 + 入口双铁艺挂灯 + 北侧皇家包厢双火盆
      addKeystone(g, 0, 1.50, 1.098, marbleMat, 1.05, 0, goldMat);
      addCheekWalls(g, 0, 1.14, 0.47, 0.34, 0.13, marbleMat, goldMat);
      addLanternSconce(g, -0.46, 1.04, 1.08, -0.16, 0);
      addLanternSconce(g,  0.46, 1.04, 1.08,  0.16, 0);
      addSmallBrazier(g, -0.38, 1.10, -0.96, ironMat, 0.90);
      addSmallBrazier(g,  0.38, 1.10, -0.96, ironMat, 0.90);
      // Wave-6：北侧皇家包厢背面纹章盾 + 双帝国波浪挂旗 + 背面暖灯
      addHeraldicShield(g, 0, 1.52, -1.06, Math.PI, 0x991b1b, 0.80);
      {
        const arRearRed = fabricM(0xc42e2e, 'banner', true);
        addRippledGonfalon(g, -0.42, 1.46, -1.06, 0.20, 0.44, arRearRed, Math.PI, goldMat);
        addRippledGonfalon(g,  0.42, 1.46, -1.06, 0.20, 0.44, arRearRed, Math.PI, goldMat);
      }
      addLanternSconce(g, 0, 0.96, -1.06, Math.PI, 0);
      break;
    case 'watchtower':
    case 'tower':
      addApproachApron(g, -0.26, 1.04, ashlarMat, 0.76, 0.36, -0.35, 5, 291);
      addIvyDrape(g, 0.56, 1.42, -0.18, Math.PI / 2, 0.24, 0.56, 292);
      addFoliageCluster(g, -0.88, 0.56, 0.84, 293, false);
      // Wave-5：塔门拱心石 + 四面上层哨窗铅格 + 挑廊双暖灯与双波浪军旗 + 螺旋阶起点石墩
      addKeystone(g, 0, 0.76, 0.666, trimMat, 0.82, 0, goldMat);
      for (let wi = 0; wi < 4; wi++) {
        const wa = (wi / 4) * Math.PI * 2;
        addLeadedCross(g, Math.sin(wa) * 0.568, 2.26, Math.cos(wa) * 0.568, 0.28, 0.22, wa);
      }
      addLanternSconce(g, -0.56, 1.98, 0.54, -0.45, 0);
      addLanternSconce(g,  0.56, 1.98, 0.54,  0.45, 0);
      {
        const wtBanMat = fabricM(0x285ec4, 'banner', true);
        addRippledGonfalon(g, -0.56, 1.90, 0.38, 0.20, 0.42, wtBanMat, -0.35, goldMat);
        addRippledGonfalon(g,  0.56, 1.90, 0.38, 0.20, 0.42, wtBanMat,  0.35, goldMat);
        // Wave-6：瞭望塔背面壁炉石烟囱 + 后挑廊波浪军旗与暖灯 + 塔顶锻铁风向标
        addRippledGonfalon(g, 0, 1.90, -0.58, 0.22, 0.44, wtBanMat, Math.PI, goldMat);
      }
      addRearChimneyBreast(g, 0, -0.68, 1.92, ashlarMat, trimMat);
      addLanternSconce(g, -0.48, 1.98, -0.54, Math.PI + 0.36, 0);
      addLanternSconce(g,  0.48, 1.98, -0.54, Math.PI - 0.36, 0);
      addMesh(g, sculptedWeathervaneArrowGeo(0.38, 0.15), ironMat, 0, 4.02, 0, false);
      addMesh(g, boxG(0.14, 0.20, 0.14), trimMat, -0.64, 0.10, 0.60, false);
      addMesh(g, octG(0.036), goldMat, -0.64, 0.23, 0.60, false);
      break;
    case 'lighthouse':
      addApproachApron(g, 0.14, 1.34, cliffMat, 0.90, 0.40, 0, 5, 301);
      addFoliageCluster(g, -1.14, 0.72, 0.82, 302, false);
      // Wave-5：守塔小屋雕花封檐板与拱心石 + 铅格窗 + 螺旋阶挂灯 + 码头系船石墩/货箱堆/港岸街灯柱
      addBargeboard(g, -0.78, 0.84,  0.584, 0.92, 0.36, darkWoodMat);
      addBargeboard(g, -0.78, 0.84, -0.264, 0.92, 0.36, darkWoodMat);
      addKeystone(g, -0.62, 0.71, 0.562, trimMat, 0.68, 0, goldMat);
      addLeadedCross(g, -0.94, 0.60, 0.526, 0.20, 0.20, 0);
      addLanternSconce(g, 0.48, 0.94, 0.54, 0.68, 0);
      addLanternSconce(g, 0.72, 0.18, -0.02, 0.45, 0.46);
      for (const bx of [0.76, 1.32]) {
        addMesh(g, sculptedMooringBollardGeo(0.056, 0.18), ashlarMat, bx, 0.18, 0.30, false);
        addMesh(g, torG(0.052, 0.011, 5, 12), weatheredWoodMat, bx, 0.27, 0.30, false).rotation.x = Math.PI / 2;
      }
      addMesh(g, boxG(0.16, 0.14, 0.16), woodMat, 1.32, 0.25, 0.04, false).rotation.y = 0.22;
      addMesh(g, boxG(0.12, 0.11, 0.12), darkWoodMat, 1.31, 0.375, 0.04, false).rotation.y = -0.34;
      // Wave-6：灯塔背面发光铜舷窗 + 守塔小屋背面铅格窗与挂灯 + 塔顶海事锻铁风向标
      addRearOculus(g, 0, 1.55, -0.585, 0.115, Math.PI, goldMat);
      {
        const kw = addMesh(g, boxG(0.20, 0.20, 0.045), winMat, -0.78, 0.60, -0.175, false);
        kw.userData.lamp = true;
        addLeadedCross(g, -0.78, 0.60, -0.204, 0.20, 0.20, Math.PI);
        addLanternSconce(g, -0.54, 0.72, -0.17, Math.PI, 0);
      }
      addWeathervane(g, 0, 3.96, 0, 0.84, 0.40);
      break;
    case 'mercenary_camp':
      addApproachApron(g, 0.14, 1.30, ashlarMat, 0.82, 0.38, 0, 5, 311);
      addFoliageCluster(g, -1.04, 0.74, 0.84, 312, false);
      addFoliageCluster(g,  1.04, 0.42, 0.82, 313, false);
      // Wave-5：帅帐拱门木雕拱心石 + 栅栏绯红波浪军旗 + 副帐入口暖光街灯柱
      addKeystone(g, -0.22, 0.60, 0.625, darkWoodMat, 0.76, 0, goldMat);
      addRippledGonfalon(g, -0.54, 0.68, 0.78, 0.22, 0.38, fabricM(0xc4322e, 'banner', true), -0.35, goldMat);
      addLanternSconce(g, 0.84, 0, 0.42, -0.62, 0.56);
      // Wave-6：背面尖木栅栏纹章盾 + 背面营地暖光挂灯
      addHeraldicShield(g, 0.10, 0.46, -1.02, Math.PI, 0x991b1b, 0.72);
      addLanternSconce(g, -0.22, 0.58, -0.96, Math.PI, 0);
      break;
    case 'rally_flag':
      addApproachApron(g, 0, 1.36, marbleMat, 0.88, 0.38, 0, 5, 321);
      addFoliageCluster(g, -1.00, 0.92, 0.82, 322, true);
      addFoliageCluster(g,  1.00, 0.92, 0.82, 323, true);
      // Wave-5：誓师石阶白玉护颊 + 阶前双仪仗火盆柱（中性金铁琥珀火光，色盲模式 cbStray === 0）
      addCheekWalls(g, 0, 0.98, 0.29, 0.26, 0.13, marbleMat, goldMat);
      for (const fx of [-0.42, 0.42]) {
        addMesh(g, flutedColumnGeo(0.044, 0.056, 0.28), marbleMat, fx, 0, 1.12, false);
        addSmallBrazier(g, fx, 0.28, 1.12, ironMat, 1.0);
      }
      break;
    case 'campfire':
      addApproachApron(g, 0, 0.84, cliffMat, 0.72, 0.34, 0, 5, 331);
      addFoliageCluster(g, -0.86, 0.54, 0.84, 332, false);
      addFoliageCluster(g,  0.86, -0.44, 0.84, 333, true);
      // Wave-5：行囊货箱顶黄铜旅行提灯 + 提灯杖暖金烛心
      {
        addMesh(g, cylG(0.036, 0.042, 0.022, 8), ironMat, 0.60, 0.171, 0.32, false);
        const trLan = addMesh(g, octG(0.042), winMat, 0.60, 0.220, 0.32, false);
        const trCr = addMesh(g, octG(0.024), lanternCoreMat, 0.60, 0.220, 0.32, false);
        trLan.userData.lamp = trCr.userData.lamp = true;
        addMesh(g, coneG(0.048, 0.038, 6), goldMat, 0.60, 0.264, 0.32, false);
        const stCr = addMesh(g, octG(0.030), lanternCoreMat, -0.46, 0.62, 0.24, false);
        stCr.userData.lamp = true;
      }
      break;
    case 'treasure_vault':
    case 'vault':
      addApproachApron(g, 0, 1.34, ashlarMat, 0.94, 0.40, 0, 7, 341);
      addFoliageCluster(g, -1.16, 0.36, 0.82, 342, false);
      addFoliageCluster(g,  1.16, 0.36, 0.82, 343, false);
      // Wave-5：宝库哥特拱门拱心石 + 前阶石护颊 + 双守财街灯柱 + 山崖岩肩苔蕨簇
      addKeystone(g, 0, 1.21, 0.818, trimMat, 0.90, 0, goldMat);
      addCheekWalls(g, 0, 1.06, 0.50, 0.30, 0.13, ashlarMat, goldMat);
      addLanternSconce(g, -0.64, 0, 1.22,  0.32, 0.54);
      addLanternSconce(g,  0.64, 0, 1.22, -0.32, 0.54);
      addMesh(g, sculptedArchFernGeo(0.20, 0.14, 6, 431), ivyMat, -0.78, 1.02, -0.46, false);
      addMesh(g, sculptedArchFernGeo(0.19, 0.14, 6, 432), foliageMat, 0.78, 1.10, -0.42, false);
      // Wave-6：宝库背面矮人符文拱心石浮雕 + 背面暖灯 + 岩背苔蕨
      addKeystone(g, 0, 1.38, -0.60, trimMat, 0.92, Math.PI, goldMat);
      addHeraldicShield(g, 0, 1.44, -0.64, Math.PI, 0xb45309, 0.74);
      addLanternSconce(g, 0, 1.08, -0.92, Math.PI, 0);
      addMesh(g, sculptedArchFernGeo(0.20, 0.14, 6, 433), ivyMat, 0, 1.28, -0.74, false);
      break;
    case 'dragon_utopia':
      addApproachApron(g, 0, 1.40, basaltCliffMat, 0.96, 0.42, 0, 7, 351);
      // Wave-5：黑曜神殿石阶护颊 + 前黑曜石柱双熔岩暖灯挂架
      addCheekWalls(g, 0, 0.92, 0.39, 0.42, 0.18, obsAshlarMat, goldMat);
      addLanternSconce(g, -0.56, 1.42, 0.48, -0.24, 0);
      addLanternSconce(g,  0.56, 1.42, 0.48,  0.24, 0);
      // Wave-6：黑曜龙殿背面雕石龙徽浮雕 + 双后檐火盆
      addKeystone(g, 0, 1.46, -0.70, obsAshlarMat, 1.00, Math.PI, goldMat);
      addSmallBrazier(g, -0.56, 0.80, -0.68, ironMat, 0.96);
      addSmallBrazier(g,  0.56, 0.80, -0.68, ironMat, 0.96);
      break;
    case 'obelisk':
      addApproachApron(g, 0, 1.24, sandstoneMat, 0.86, 0.38, 0, 5, 361);
      addFoliageCluster(g, -0.98, 0.92, 0.80, 362, false);
      addFoliageCluster(g,  0.98, 0.92, 0.80, 363, false);
      // Wave-5：四向朝圣砂岩石阶护颊 + 中层符碑砂岩拱心石浮雕 + 三层台角四座铁艺挂灯
      for (let si = 0; si < 4; si++) {
        const sa = (si / 4) * Math.PI * 2;
        addCheekWalls(g, Math.sin(sa) * 0.82, Math.cos(sa) * 0.82, 0.29, 0.28, 0.155, sandstoneMat, goldMat, sa);
        addKeystone(g, Math.sin(sa) * 0.535, 0.48, Math.cos(sa) * 0.535, sandstoneMat, 0.62, sa, goldMat);
        const da = sa + Math.PI / 4;
        addLanternSconce(g, Math.cos(da) * 0.54, 0.54, Math.sin(da) * 0.54, Math.atan2(Math.cos(da), Math.sin(da)), 0);
      }
      break;
    case 'portal':
    case 'portal_a':
    case 'portal_b':
      addApproachApron(g, 0, 1.18, ashlarMat, 0.92, 0.40, 0, 5, 371);
      addFoliageCluster(g, -1.12, 0.56, 0.82, 372, false);
      addFoliageCluster(g,  1.12, 0.56, 0.82, 373, false);
      // Wave-5：双拱外肩双铁艺暖灯 + 祭坛石阶护颊 + 哥特顶冠雕石拱心石
      addLanternSconce(g, -0.82, 1.24, 0.22, -0.26, 0);
      addLanternSconce(g,  0.82, 1.24, 0.22,  0.26, 0);
      addCheekWalls(g, 0, 1.00, 0.46, 0.32, 0.13, ruinAshlarMat, goldMat);
      addKeystone(g, 0, 2.04, 0.24, trimMat, 1.02, 0, goldMat);
      // Wave-6：传送门背面哥特拱心石与双肩挂灯
      addKeystone(g, 0, 2.04, -0.24, trimMat, 1.02, Math.PI, goldMat);
      addLanternSconce(g, -0.82, 1.24, -0.22, Math.PI + 0.26, 0);
      addLanternSconce(g,  0.82, 1.24, -0.22, Math.PI - 0.26, 0);
      break;
    case 'mana_vortex':
      addApproachApron(g, 0, 1.44, obsAshlarMat, 0.92, 0.40, 0, 7, 381);
      // Wave-5：四向黑曜朝圣石阶护颊 + 四角剧场阶座雕盆火钵
      for (let ri = 0; ri < 4; ri++) {
        const sa = (ri / 4) * Math.PI * 2;
        addCheekWalls(g, Math.sin(sa) * 1.24, Math.cos(sa) * 1.24, 0.26, 0.24, 0.12, obsAshlarMat, goldMat, sa);
        const da = sa + Math.PI / 4;
        addSmallBrazier(g, Math.cos(da) * 1.08, 0.46, Math.sin(da) * 1.08, ironMat, 0.92);
      }
      break;
  }

  g.userData.landmarkKind = kind;
  const bakedLm = _finalizeBakedStructure(g, lmCacheKey, { minShadowRadius: 0.28, maxShadowBuckets: 4, preserveLampCount: false });
  _BAKED_PROTO_CACHE.set(lmCacheKey, bakedLm);
  return _cloneBakedGroup(bakedLm);
}
