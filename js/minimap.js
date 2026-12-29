// ================= 小地图 =================
import { MAP, MINES } from './config.js';
import { LANDMARKS, ARTIFACTS_FULL, SCENARIOS } from './content.js';
import { getRegionAt } from './regions.js';

const BIOME_PALETTES = {
  emerald:  { water: '#235c8a', shallow: '#3b88b8', grass: '#539c44', forest: '#2e6a2a', mountain: '#7c848e', snow: '#e4edf5', road: '#c2a673' },
  highland: { water: '#225580', shallow: '#3882b0', grass: '#548c4d', forest: '#2a5d34', mountain: '#7a8391', snow: '#eef4fa', road: '#b89f72' },
  ashen:    { water: '#254259', shallow: '#3b647d', grass: '#6a6343', forest: '#464731', mountain: '#4e484c', snow: '#8c6358', road: '#826b55' },
};
const SIZE = 168;

function drawDiamond(c, x, y, r) {
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + r, y);
  c.lineTo(x, y + r);
  c.lineTo(x - r, y);
  c.closePath();
}

function drawStar4(c, x, y, rOut, rIn) {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const r = (i % 2 === 0) ? rOut : rIn;
    const px = x + Math.cos(ang) * r;
    const py = y + Math.sin(ang) * r;
    if (i === 0) c.moveTo(px, py); else c.lineTo(px, py);
  }
  c.closePath();
}

export class Minimap {
  constructor(world, container, onClickTile, getViewTile) {
    this.world = world;
    this.cv = document.createElement('canvas');
    this.cv.width = SIZE; this.cv.height = SIZE;
    container.appendChild(this.cv);
    this.hoverTip = document.createElement('div');
    this.hoverTip.className = 'mm-hover-tip hidden';
    container.appendChild(this.hoverTip);
    this.ctx = this.cv.getContext('2d');
    // 地形静态缓存
    this.terrainCache = document.createElement('canvas');
    this.terrainCache.width = SIZE; this.terrainCache.height = SIZE;
    this.renderTerrain();
    this.t = 1;
    this.getViewTile = getViewTile || null;
    this._dragging = false;
    this.cv.style.cursor = 'grab';
    this.cv.title = '点击或按住拖动快速平移大地图镜头';
    const tileFromEvent = e => {
      const r = this.cv.getBoundingClientRect();
      if (!r.width || !r.height) return null;
      return {
        tx: Math.max(0, Math.min(MAP.W - 1, Math.floor((e.clientX - r.left) / r.width * MAP.W))),
        ty: Math.max(0, Math.min(MAP.H - 1, Math.floor((e.clientY - r.top) / r.height * MAP.H))),
      };
    };
    const panToEvent = e => {
      const pos = tileFromEvent(e);
      if (pos) onClickTile(pos.tx, pos.ty);
    };
    const updateHoverTip = e => {
      const pos = tileFromEvent(e);
      if (!pos) return;
      const { tx, ty } = pos;
      const exp = this.world.explored;
      const isWater = this.world.type?.[tx]?.[ty] === 'water';
      const isExplored = !exp || !!(exp[tx] && exp[tx][ty]);
      let label = '';
      if (!isExplored && !isWater) {
        label = `未知迷雾 (${tx},${ty})`;
      } else {
        // 优先雷达侦测鼠标下（含 1 格容错）的已探明战略目标（城堡/黑龙/奇观/矿场/宝物）
        let hit = null;
        const objs = this.world.objects;
        const vis = this.world.visible;
        if (objs) {
          const cand = [
            objs.get(`${tx},${ty}`),
            objs.get(`${tx + 1},${ty}`), objs.get(`${tx - 1},${ty}`),
            objs.get(`${tx},${ty + 1}`), objs.get(`${tx},${ty - 1}`),
          ].filter(o => o && (!exp || (exp[o.x] && exp[o.x][o.y])) && !(o.kind === 'enemyHero' && vis && !(vis[o.x] && vis[o.x][o.y])));
          hit = cand[0] || null;
        }
        if (hit) {
          if (hit.kind === 'castle') label = `🏰 ${hit.data?.captured ? (hit.data.name || '光复要塞') : '王国城堡'} (${hit.x},${hit.y})`;
          else if (hit.kind === 'enemyCastle') label = `🏴 ${hit.data?.name || '敌方城堡'} (${hit.x},${hit.y})`;
          else if (hit.kind === 'enemyHero') label = `☠ ${hit.data?.name || '敌方领主'} (${hit.x},${hit.y})`;
          else if (hit.kind === 'monster') label = hit.data?.boss ? `🐉 黑龙巢穴 (${hit.x},${hit.y})` : `⚔ ${hit.data?.name || '野外守军'} (${hit.x},${hit.y})`;
          else if (hit.kind === 'mine') label = `⛏ ${MINES[hit.data?.mine]?.name || '矿场'}${hit.data?.owned ? '[已占]' : ''} (${hit.x},${hit.y})`;
          else if (hit.kind === 'landmark') label = `✦ ${LANDMARKS[hit.data?.landmark]?.name || '大陆奇观'} (${hit.x},${hit.y})`;
          else if (hit.kind === 'artifact') label = `💎 ${ARTIFACTS_FULL[hit.data?.art]?.name || '传奇宝物'} (${hit.x},${hit.y})`;
          else label = `${getRegionAt(tx, ty, this.world.scenario || 'classic', MAP.W, MAP.H)?.name || '奇幻群岛'} (${tx},${ty})`;
        } else {
          const reg = getRegionAt(tx, ty, this.world.scenario || 'classic', MAP.W, MAP.H);
          label = `${isWater ? '无尽沧海' : (reg?.name || '奇幻群岛')} (${tx},${ty})`;
        }
      }
      this.hoverTip.textContent = label;
      this.hoverTip.classList.remove('hidden');
    };
    this.cv.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      this._dragging = true;
      this.cv.style.cursor = 'grabbing';
      try { this.cv.setPointerCapture(e.pointerId); } catch {}
      panToEvent(e);
    });
    this.cv.addEventListener('pointermove', e => {
      updateHoverTip(e);
      if (!this._dragging) return;
      panToEvent(e);
    });
    this.cv.addEventListener('pointerleave', () => {
      this.hoverTip.classList.add('hidden');
    });
    const endDrag = e => {
      if (!this._dragging) return;
      this._dragging = false;
      this.cv.style.cursor = 'grab';
      try { this.cv.releasePointerCapture(e.pointerId); } catch {}
    };
    this.cv.addEventListener('pointerup', endDrag);
    this.cv.addEventListener('pointercancel', endDrag);
    this.cv.addEventListener('click', e => {
      if (!this._dragging) panToEvent(e);
    });
  }

  renderTerrain() {
    const c = this.terrainCache.getContext('2d');
    const s = SIZE / MAP.W;
    const scDef = SCENARIOS[this.world.scenario] || SCENARIOS.classic;
    const pal = BIOME_PALETTES[scDef.biome] || BIOME_PALETTES.emerald;
    const ty = this.world.type;
    const th = this.world.tileH;
    const roads = this.world.pathTiles;
    for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++) {
      const t = ty[x]?.[y];
      let fill = '#000';
      if (t === 'water') {
        const nearLand = (ty[x - 1]?.[y] && ty[x - 1][y] !== 'water') ||
          (ty[x + 1]?.[y] && ty[x + 1][y] !== 'water') ||
          (ty[x]?.[y - 1] && ty[x][y - 1] !== 'water') ||
          (ty[x]?.[y + 1] && ty[x][y + 1] !== 'water');
        fill = nearLand ? pal.shallow : pal.water;
      } else if (t === 'mountain') {
        fill = (th?.[x]?.[y] ?? 0) > 2.2 ? pal.snow : pal.mountain;
      } else if (t === 'grass' && roads?.has(`${x},${y}`)) {
        fill = pal.road;
      } else {
        fill = pal[t] || pal.grass;
      }
      c.fillStyle = fill;
      c.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s));
    }
  }

  update(dt) {
    this.t += dt;
    if (this.t < 0.25) return; // 4Hz 刷新
    this.t = 0;
    const c = this.ctx, s = SIZE / MAP.W;
    c.drawImage(this.terrainCache, 0, 0);
    // 战争迷雾：未探索区域涂黑。
    // 水格跳过，与主视图口径一致——没有船，远海永远探索不到，涂黑只会让
    // 小地图常年一片黑（水格占全图 43%），完全失去导航价值。
    const exp = this.world.explored;
    if (exp) {
      c.fillStyle = '#0a0e1a';
      const ty = this.world.type;
      for (let x = 0; x < MAP.W; x++) for (let y = 0; y < MAP.H; y++)
        if (!exp[x][y] && !(ty[x] && ty[x][y] === 'water'))
          c.fillRect(Math.floor(x * s), Math.floor(y * s), Math.ceil(s), Math.ceil(s));
    }
    const vis = this.world.visible;
    // 1) 敌方势力淡红警戒光晕（已探索可见野怪 3×3 警戒圈 / 敌堡 / 当前可见敌方英雄）
    for (const o of this.world.objects.values()) {
      const expl = exp && exp[o.x] && exp[o.x][o.y];
      if (expl === false) continue;
      if (o.kind === 'enemyHero' && vis && !(vis[o.x] && vis[o.x][o.y])) continue;
      if (o.kind !== 'monster' && o.kind !== 'enemyCastle' && o.kind !== 'enemyHero') continue;
      const ox = (o.x + 0.5) * s, oy = (o.y + 0.5) * s;
      const rad = o.data?.boss ? s * 2.15 : (o.kind === 'enemyCastle' ? s * 2.0 : (o.kind === 'enemyHero' ? s * 1.75 : s * 1.55));
      c.fillStyle = o.data?.boss ? 'rgba(239,68,68,0.34)'
        : o.kind === 'enemyHero' ? 'rgba(248,113,113,0.38)'
        : o.kind === 'enemyCastle' ? 'rgba(220,38,38,0.28)'
        : 'rgba(239,68,68,0.20)';
      c.beginPath();
      c.arc(ox, oy, rad, 0, Math.PI * 2);
      c.fill();
    }
    // 2) 战略目标图标点（圣杯/城堡金蓝菱徽、未参悟奇观星芒、已参悟暗淡圆点、野怪/矿场/宝物清晰区分）
    for (const o of this.world.objects.values()) {
      const expl = exp && exp[o.x] && exp[o.x][o.y];
      if (expl === false) continue; // 未探索不显示
      // 敌方英雄仅当前可见时显示
      if (o.kind === 'enemyHero' && vis && !(vis[o.x] && vis[o.x][o.y])) continue;
      const cx = (o.x + 0.5) * s, cy = (o.y + 0.5) * s;
      if (o.kind === 'castle') {
        drawDiamond(c, cx, cy, 3.8);
        c.fillStyle = '#4f9fff';
        c.fill();
        c.strokeStyle = '#fde047';
        c.lineWidth = 1.0;
        c.stroke();
      } else if (o.kind === 'enemyCastle') {
        drawDiamond(c, cx, cy, 3.8);
        c.fillStyle = '#dc2626';
        c.fill();
        c.strokeStyle = 'rgba(0,0,0,0.85)';
        c.lineWidth = 1.0;
        c.stroke();
      } else if (o.kind === 'monster' && o.data.boss) {
        drawDiamond(c, cx, cy, 4.0);
        c.fillStyle = '#ff2222';
        c.fill();
        c.strokeStyle = '#fde047';
        c.lineWidth = 1.0;
        c.stroke();
      } else if (o.kind === 'landmark') {
        const lk = o.data.landmark;
        const done = !!(o.data.visited || o.data.cleared || o.data.claimed);
        if (lk === 'grail_site') {
          drawDiamond(c, cx, cy, 4.0);
          c.fillStyle = '#fde047';
          c.fill();
          c.strokeStyle = 'rgba(0,0,0,0.85)';
          c.lineWidth = 0.9;
          c.stroke();
        } else if (done) {
          c.fillStyle = 'rgba(148,163,184,0.68)';
          c.beginPath();
          c.arc(cx, cy, 1.55, 0, Math.PI * 2);
          c.fill();
        } else {
          const isMajorPoi = lk === 'obelisk' || lk === 'shrine' || lk === 'dragon_utopia' ||
            lk === 'vault' || lk === 'library' || lk === 'university' || lk === 'seer_hut' || lk === 'mana_vortex';
          drawStar4(c, cx, cy, isMajorPoi ? 3.4 : 2.7, isMajorPoi ? 1.3 : 1.05);
          c.fillStyle = lk === 'dragon_utopia' ? '#fbbf24' : (isMajorPoi ? '#22d3ee' : '#34d399');
          c.fill();
          c.strokeStyle = 'rgba(10,14,26,0.75)';
          c.lineWidth = 0.7;
          c.stroke();
        }
      } else if (o.kind === 'artifact') {
        drawDiamond(c, cx, cy, 2.5);
        c.fillStyle = '#c084fc';
        c.fill();
      } else {
        if (o.kind === 'monster') c.fillStyle = '#e05545';
        else if (o.kind === 'enemyHero') c.fillStyle = '#ff5a4a';
        else if (o.kind === 'mine') c.fillStyle = o.data.owned ? '#7db3ff' : '#d4a03e';
        else c.fillStyle = '#ffe9b0';
        const sz = 3;
        c.fillRect(cx - sz / 2, cy - sz / 2, sz, sz);
      }
    }
    // 书签标记（仅已探索的显示黄色菱形）
    if (this.world.bookmarks && this.world.bookmarks.size) {
      c.fillStyle = '#ffd76b';
      for (const bk of this.world.bookmarks) {
        const [bx, by] = bk.split(',').map(Number);
        if (exp && !(exp[bx] && exp[bx][by])) continue; // 未探索不显示
        const cx = (bx + 0.5) * s, cy = (by + 0.5) * s;
        c.beginPath();
        c.moveTo(cx, cy - 3);
        c.lineTo(cx + 3, cy);
        c.lineTo(cx, cy + 3);
        c.lineTo(cx - 3, cy);
        c.closePath();
        c.fill();
      }
    }
    // 全部我方英雄（副英雄亮蓝点，当前英雄闪烁白/蓝圆点）
    for (const ph of (this.world.playerHeroes || [this.world.hero])) {
      if (!ph || ph === this.world.hero) continue;
      c.fillStyle = '#60a5fa';
      c.beginPath();
      c.arc((ph.x + 0.5) * s, (ph.y + 0.5) * s, 2.8, 0, Math.PI * 2);
      c.fill();
    }
    const h = this.world.hero;
    const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 260);
    // 若英雄存在跨日预设远征路线，于小地图绘制虚线航向与动态脉动瞄准十字准星
    if (h?.queuedGoal && (h.queuedGoal.x !== h.x || h.queuedGoal.y !== h.y)) {
      const qg = h.queuedGoal;
      const qx = ((qg.targetX ?? qg.x) + 0.5) * s;
      const qy = ((qg.targetY ?? qg.y) + 0.5) * s;
      const cr = 3.4 + pulse * 1.4;
      c.save();
      c.strokeStyle = 'rgba(253,224,71,0.82)';
      c.lineWidth = 1.25;
      c.setLineDash([3, 3]);
      c.beginPath();
      c.moveTo((h.x + 0.5) * s, (h.y + 0.5) * s);
      c.lineTo(qx, qy);
      c.stroke();
      c.setLineDash([]);
      // 脉动瞄准外环 + 四向十字准星
      c.strokeStyle = `rgba(253,224,71,${(0.65 + pulse * 0.35).toFixed(2)})`;
      c.lineWidth = 1.2;
      c.beginPath();
      c.arc(qx, qy, cr, 0, Math.PI * 2);
      c.stroke();
      c.beginPath();
      c.moveTo(qx - cr - 2.2, qy); c.lineTo(qx - cr + 1.2, qy);
      c.moveTo(qx + cr - 1.2, qy); c.lineTo(qx + cr + 2.2, qy);
      c.moveTo(qx, qy - cr - 2.2); c.lineTo(qx, qy - cr + 1.2);
      c.moveTo(qx, qy + cr - 1.2); c.lineTo(qx, qy + cr + 2.2);
      c.stroke();
      c.fillStyle = '#4ade80';
      c.beginPath();
      c.arc(qx, qy, 1.6, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    const hx = (h.x + 0.5) * s, hy = (h.y + 0.5) * s;
    c.strokeStyle = `rgba(255,215,107,${(0.45 + pulse * 0.45).toFixed(2)})`;
    c.lineWidth = 1.25;
    c.beginPath();
    c.arc(hx, hy, 4.6 + pulse * 1.2, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = Math.floor(performance.now() / 400) % 2 ? '#ffffff' : '#3b82f6';
    c.beginPath();
    c.arc(hx, hy, 3.4, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(0,0,0,0.75)';
    c.lineWidth = 1;
    c.stroke();
    // 当前视野框
    if (this.getViewTile) {
      const v = this.getViewTile();
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.lineWidth = 1;
      c.strokeRect((v.x - 4) * s, (v.y - 3) * s, 8 * s, 6 * s);
    }
  }
}
