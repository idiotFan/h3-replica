// ================= 经典英雄无敌交互式幻想城镇全景画（随建造实时生长 · 9 大周天象动态天穹与城庭庆典 · 中英双语） =================
// 零外部图片依赖：全矢量多层空气透视奇幻城镇全景，支持直接点击建筑跳转对应功能页或建造。
import { getLang } from './i18n.js';

let _panoScopeSeq = 0;

const WEEK_EN_NAMES = {
  harvest:   'Week of Harvest',
  griffin:   'Week of the Griffin',
  arcane:    'Week of Arcane Surge',
  valor:     'Week of Valor',
  fortune:   'Week of Fortune',
  march:     'Week of Swift March',
  conscript: 'Week of Conscription',
  archangel: 'Week of the Archangel',
  alchemy:   'Week of Alchemy',
};

const WEEK_SKY_THEMES = {
  archangel: {
    sky: ['#163578', '#2f65b3', '#82b5e0', '#f1c76e', '#fff2be'],
    sun: ['#ffffff', '#ffe888', '#f5b841', '#ffe082'],
    haze: ['#fff3c4', '#ffe29a', '#f5c26b'],
    mtnFar: ['#8ba2c7', '#5f769d', '#3e5070'],
    mtnNear: ['#677fa5', '#44587a', '#2b3a54'],
    snowLit: '#fff9e6',
    river: ['#5aaed8', '#a8e4ff', '#4b90c4'],
    birdStroke: '#1e293b',
    hoverGlow: 'rgba(253,224,71,.94)',
    rayColor: '#fff8c9', rayOp: 0.34, starOp: 0.84, starColor: '#fffbe0',
    cloudLit: '#fff4d4', cloudLitOp: 0.34, cloudSh: '#8ca4d4',
    bunting: ['#fde047', '#fffbeb', '#3b82f6'],
  },
  harvest: {
    sky: ['#1f294d', '#494e78', '#9e7c58', '#e6a64c', '#fce094'],
    sun: ['#fffde6', '#ffdb70', '#f5a136', '#ffd266'],
    haze: ['#ffebba', '#ffd584', '#f2b154'],
    mtnFar: ['#9b857e', '#6d5e6b', '#443c4e'],
    mtnNear: ['#756468', '#4f4656', '#312c3c'],
    snowLit: '#fff1d6',
    river: ['#689eb5', '#b5d9e2', '#4c7b96'],
    birdStroke: '#29201c',
    hoverGlow: 'rgba(251,191,36,.92)',
    rayColor: '#ffe999', rayOp: 0.28, starOp: 0.62, starColor: '#fef08a',
    cloudLit: '#ffebc2', cloudLitOp: 0.32, cloudSh: '#947e8c',
    bunting: ['#f59e0b', '#fde047', '#dc2626'],
  },
  fortune: {
    sky: ['#101b47', '#253c7c', '#5b72a8', '#d9a45a', '#f7dc92'],
    sun: ['#fffef0', '#ffe484', '#f0aa48', '#ffe07d'],
    haze: ['#fff0c2', '#ffd894', '#ebb466'],
    mtnFar: ['#6c7ea8', '#475982', '#2c3a5c'],
    mtnNear: ['#4f608a', '#314063', '#1e2842'],
    snowLit: '#fef3d4',
    river: ['#4c8ec2', '#95cdf2', '#396fa3'],
    birdStroke: '#fef08a',
    hoverGlow: 'rgba(254,240,138,.94)',
    rayColor: '#fef08a', rayOp: 0.25, starOp: 0.92, starColor: '#fef08a',
    cloudLit: '#fae9c8', cloudLitOp: 0.28, cloudSh: '#6b7aa8',
    bunting: ['#fde047', '#38bdf8', '#f59e0b'],
  },
  arcane: {
    sky: ['#140a33', '#2e1a66', '#5a3a96', '#9b5ba8', '#d49ad6'],
    sun: ['#f5e8ff', '#d8b4fe', '#a855f7', '#c084fc'],
    haze: ['#e9d5ff', '#c084fc', '#9333ea'],
    mtnFar: ['#7d62a6', '#533d7d', '#342454'],
    mtnNear: ['#5c4484', '#3b295e', '#24183d'],
    snowLit: '#f3e8ff',
    river: ['#6c7fd6', '#b8b2f8', '#4f5ca8'],
    birdStroke: '#f5d0fe',
    hoverGlow: 'rgba(233,213,255,.94)',
    rayColor: '#e9d5ff', rayOp: 0.22, starOp: 0.95, starColor: '#f5d0fe',
    cloudLit: '#e9d5ff', cloudLitOp: 0.26, cloudSh: '#4c1d95',
    bunting: null,
  },
  griffin: {
    sky: ['#0f2d5e', '#2462a6', '#66a7d8', '#e0a66c', '#f7d89c'],
    sun: ['#fffce8', '#ffe082', '#f5a94c', '#ffd97a'],
    haze: ['#ffefc7', '#ffdca4', '#f2bd74'],
    mtnFar: ['#7e99be', '#526d94', '#344968'],
    mtnNear: ['#5a749b', '#3a4f70', '#23334c'],
    snowLit: '#faf6ec',
    river: ['#4fa8d6', '#94defc', '#3b86ba'],
    birdStroke: '#1e293b',
    hoverGlow: 'rgba(253,224,71,.90)',
    rayColor: '#fff4cc', rayOp: 0.22, starOp: 0.45, starColor: '#fff8dc',
    cloudLit: '#fff4dc', cloudLitOp: 0.34, cloudSh: '#7c94bd',
    bunting: ['#2563eb', '#fde047', '#f8fafc'],
  },
  valor: {
    sky: ['#26132d', '#5a2544', '#a64d56', '#df8852', '#f6c57a'],
    sun: ['#fff8e0', '#ffc966', '#ea6a30', '#ffb84d'],
    haze: ['#ffe0b2', '#f9b372', '#e07b42'],
    mtnFar: ['#986674', '#6b4557', '#442b3c'],
    mtnNear: ['#744c5c', '#4f3242', '#321f2c'],
    snowLit: '#ffe9d2',
    river: ['#7c86a8', '#c8b4b8', '#5c5f80'],
    birdStroke: '#fed7aa',
    hoverGlow: 'rgba(253,186,116,.94)',
    rayColor: '#fed7aa', rayOp: 0.25, starOp: 0.58, starColor: '#fef08a',
    cloudLit: '#ffd8b0', cloudLitOp: 0.30, cloudSh: '#7d445c',
    bunting: ['#dc2626', '#fde047', '#1d4ed8'],
  },
  conscript: {
    sky: ['#122552', '#264f92', '#6283b2', '#da9758', '#f5cc82'],
    sun: ['#fffce6', '#ffde7d', '#f5a64a', '#ffd97a'],
    haze: ['#ffe8b8', '#ffda98', '#efb768'],
    mtnFar: ['#7b90b4', '#52678b', '#354563'],
    mtnNear: ['#5a6f93', '#394b69', '#243148'],
    snowLit: '#fbf3e4',
    river: ['#529fc9', '#92d2f2', '#3d7ead'],
    birdStroke: '#1e293b',
    hoverGlow: 'rgba(253,224,71,.90)',
    rayColor: '#fef08a', rayOp: 0.22, starOp: 0.54, starColor: '#fff8dc',
    cloudLit: '#fdebc4', cloudLitOp: 0.30, cloudSh: '#7185b0',
    bunting: ['#1d4ed8', '#fde047', '#dc2626'],
  },
  march: {
    sky: ['#11304d', '#245d7c', '#5e9ab0', '#de9e62', '#f7d594'],
    sun: ['#fffce8', '#ffe388', '#f0a94c', '#ffdb7a'],
    haze: ['#ffefc6', '#f7d89e', '#ebb66c'],
    mtnFar: ['#6e96a8', '#486c7d', '#2e4958'],
    mtnNear: ['#4e7588', '#335060', '#203642'],
    snowLit: '#f9f7ea',
    river: ['#44a4bd', '#88dce8', '#327f99'],
    birdStroke: '#1e293b',
    hoverGlow: 'rgba(253,224,71,.90)',
    rayColor: '#fef3c7', rayOp: 0.22, starOp: 0.50, starColor: '#fef9c3',
    cloudLit: '#fff1d0', cloudLitOp: 0.32, cloudSh: '#678da6',
    bunting: ['#10b981', '#fde047', '#2563eb'],
  },
  alchemy: {
    sky: ['#0d2b36', '#1b535e', '#458784', '#c99b52', '#f0cf84'],
    sun: ['#f0fdf4', '#a7f3d0', '#fbbf24', '#6ee7b7'],
    haze: ['#d1fae5', '#a7f3d0', '#eab308'],
    mtnFar: ['#5d8f8b', '#3b6768', '#25454a'],
    mtnNear: ['#426f6e', '#2a4d50', '#1a3338'],
    snowLit: '#ecfdf5',
    river: ['#3ea89c', '#82e6d0', '#2b7f7c'],
    birdStroke: '#d1fae5',
    hoverGlow: 'rgba(167,243,208,.94)',
    rayColor: '#d1fae5', rayOp: 0.24, starOp: 0.78, starColor: '#a7f3d0',
    cloudLit: '#d8f8e6', cloudLitOp: 0.28, cloudSh: '#2e646e',
    bunting: ['#10b981', '#fde047', '#f59e0b'],
  },
};

const TIME_OF_DAY_THEMES = {
  dusk: {
    sky: ['#1b163b', '#4d2b61', '#9c4c63', '#e08552', '#f7c57c'],
    sun: ['#fff6dc', '#ffbe66', '#ea6a30', '#ffb84d'],
    haze: ['#ffdfb0', '#f5ae72', '#d97648'],
    mtnFar: ['#8a6378', '#5f435a', '#3b293c'],
    mtnNear: ['#69485d', '#473044', '#2b1d2e'],
    snowLit: '#ffe6cb',
    river: ['#6c7fa6', '#c2b0be', '#4f587c'],
    birdStroke: '#fed7aa',
    hoverGlow: 'rgba(253,186,116,.94)',
    rayColor: '#fed7aa', rayOp: 0.28, starOp: 0.76, starColor: '#fef08a',
    cloudLit: '#ffd4ac', cloudLitOp: 0.34, cloudSh: '#6b3a58',
    bunting: null,
  },
  night: {
    sky: ['#070d24', '#101f4d', '#1e3975', '#345899', '#5a7db5'],
    sun: ['#f0f9ff', '#bae6fd', '#60a5fa', '#38bdf8'],
    haze: ['#bae6fd', '#7dd3fc', '#3b82f6'],
    mtnFar: ['#465e8c', '#2c3f66', '#192642'],
    mtnNear: ['#344973', '#1f3052', '#121d36'],
    snowLit: '#e0f2fe',
    river: ['#2a5d94', '#7dd3fc', '#1d3f6e'],
    birdStroke: '#e0f2fe',
    hoverGlow: 'rgba(125,211,252,.94)',
    rayColor: '#bae6fd', rayOp: 0.20, starOp: 0.98, starColor: '#f0f9ff',
    cloudLit: '#bae6fd', cloudLitOp: 0.24, cloudSh: '#1e3a6e',
    bunting: null,
  },
  dread: {
    sky: ['#16060f', '#38101c', '#74221d', '#b84222', '#e86f34'],
    sun: ['#fff1c8', '#ff9b42', '#e04818', '#b82414'],
    haze: ['#ff9c66', '#d94d26', '#7c1d18'],
    mtnFar: ['#4c242e', '#321620', '#1c0c14'],
    mtnNear: ['#3c1d26', '#251118', '#14090e'],
    snowLit: '#ff8a4c',
    river: ['#c83010', '#ffb844', '#8c1c08'],
    birdStroke: '#fda4af',
    hoverGlow: 'rgba(251,146,60,.94)',
    rayColor: '#ff9c66', rayOp: 0.24, starOp: 0.62, starColor: '#fed7aa',
    cloudLit: '#c25a44', cloudLitOp: 0.30, cloudSh: '#3a141c',
    bunting: ['#dc2626', '#f59e0b', '#fbbf24'],
  },
};

function buildBuntingGarland(colors) {
  if (!colors || !colors.length) return '';
  const strands = [
    { x0: 318, y0: 108, cx: 342, cy: 121, x1: 364, y1: 102, n: 6 },
    { x0: 516, y0: 102, cx: 542, cy: 120, x1: 564, y1: 104, n: 6 },
    { x0: 376, y0: 104, cx: 440, cy: 118, x1: 504, y1: 104, n: 9 },
  ];
  let out = '<g class="pano-bunting" pointer-events="none">';
  for (const s of strands) {
    out += `<path d="M${s.x0},${s.y0} Q${s.cx},${s.cy} ${s.x1},${s.y1}" fill="none" stroke="#fef08a" stroke-width="1.0" opacity="0.86"/>`;
    for (let i = 0; i < s.n; i++) {
      const t0 = (i + 0.14) / s.n;
      const t1 = (i + 0.86) / s.n;
      const tm = (t0 + t1) * 0.5;
      const bx = (t) => (1 - t) * (1 - t) * s.x0 + 2 * (1 - t) * t * s.cx + t * t * s.x1;
      const by = (t) => (1 - t) * (1 - t) * s.y0 + 2 * (1 - t) * t * s.cy + t * t * s.y1;
      const p0x = bx(t0).toFixed(1), p0y = by(t0).toFixed(1);
      const p1x = bx(t1).toFixed(1), p1y = by(t1).toFixed(1);
      const pmx = bx(tm).toFixed(1), pmy = (by(tm) + 7.2).toFixed(1);
      const col = colors[i % colors.length];
      out += `<polygon class="pano-bf-${i % 3}" points="${p0x},${p0y} ${p1x},${p1y} ${pmx},${pmy}" fill="${col}" stroke="#451a03" stroke-width="0.35" opacity="0.94"/>`;
    }
  }
  out += '</g>';
  return out;
}

const PANO_NODE_ALIAS = {
  city_hall: 'citadel', capitol: 'citadel', castle_keep: 'citadel', citadel: 'citadel', grail_shrine: 'citadel', grail: 'citadel',
  barracks: 'barracks', elite_barracks: 'barracks', barracksUpgraded: 'barracks',
  tavern: 'tavern', stables_town: 'stables_town', stables: 'stables_town',
  mage_guild: 'mage_guild_2', mage_guild_1: 'mage_guild_2', mage_guild_2: 'mage_guild_2', mage_guild_3: 'mage_guild_2', mage: 'mage_guild_2', arcane: 'mage_guild_2',
  marketplace: 'marketplace', market: 'marketplace', blacksmith: 'blacksmith',
};

export function syncTownPanoramaFocus(rootEl, buildingId = null) {
  if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return null;
  const activeId = buildingId ? (PANO_NODE_ALIAS[buildingId] || buildingId) : '';
  const nodes = rootEl.querySelectorAll('.pano-node[data-pano-id]');
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const match = !!activeId && n.getAttribute('data-pano-id') === activeId;
    n.classList.toggle('is-active', match);
    n.setAttribute('aria-pressed', match ? 'true' : 'false');
  }
  return activeId || null;
}

export function renderTownPanorama(state = {}) {
  const st = state && typeof state === 'object' ? state : {};
  const b = st.buildings || {};
  const hasBarracks = !!st.barracksUpgraded;
  const capturedCount = Number.isFinite(st.capturedCastles) && st.capturedCastles > 0 ? Math.floor(st.capturedCastles) : 0;
  const hasHall = !!b.city_hall;
  const hasCapitol = !!b.capitol;
  const hasCitadel = !!b.citadel;
  const hasKeep = !!b.castle_keep;
  const mageLv = Number(b.mage_guild) || (b.mage_guild_3 ? 3 : (b.mage_guild_2 ? 2 : (b.mage_guild_1 ? 1 : 0)));
  const hasMage1 = mageLv >= 1;
  const hasMage2 = mageLv >= 2;
  const hasMage3 = mageLv >= 3;
  const hasTavern = !!b.tavern;
  const hasMarket = !!b.marketplace;
  const hasSmith = !!b.blacksmith;
  const hasStables = !!b.stables_town;
  const hasGrail = !!(b.grail_shrine || st.grail);
  const rawFocus = st._focusedBuildingId || st.focusedId || st.hoveredId || '';
  const activeNodeId = rawFocus ? (PANO_NODE_ALIAS[rawFocus] || rawFocus) : '';
  const activeCls = (id) => (activeNodeId === id ? ' is-active' : '');

  const builtCount = [
    hasHall, hasCapitol, hasCitadel, hasKeep,
    hasMage1 || hasMage2, hasMage3, hasTavern, hasMarket,
    hasSmith, hasStables, hasBarracks, hasGrail,
  ].filter(Boolean).length;
  const totalFacilities = 12;
  const isEn = getLang() === 'en';
  const isDreadTheme = st._townTheme === 'dread';
  const rawSc = st.scenario === 'twin_crowns' ? 'highland' : (st.scenario || 'classic');
  const bpScenario = (rawSc === 'highland' || rawSc === 'skirmish' || rawSc === 'ashen') ? rawSc : 'classic';
  const hillPal = isDreadTheme
    ? { h1: ['#4b2429', '#210e14'], h2: ['#5f2d2e', '#2a1216'], pine: '#3f151b' }
    : bpScenario === 'highland'
      ? { h1: ['#3d677a', '#18303e'], h2: ['#4e7d90', '#1d3948'], pine: '#254a56' }
      : bpScenario === 'skirmish'
        ? { h1: ['#7c6830', '#332914'], h2: ['#967836', '#3e3017'], pine: '#523c1b' }
        : bpScenario === 'ashen'
          ? { h1: ['#545848', '#252622'], h2: ['#646752', '#2d2d27'], pine: '#2e362c' }
          : { h1: ['#487c40', '#1d381f'], h2: ['#5a914b', '#213f21'], pine: '#224621' };
  const wk = st.weekEvent || null;
  const wkId = wk?.id || '';
  const tod = (st.timeOfDay === 'day' || st.timeOfDay === 'dusk' || st.timeOfDay === 'night') ? st.timeOfDay : '';
  const wkLabel = wk ? (isEn ? (WEEK_EN_NAMES[wkId] || 'Astrological Week') : String(wk.name || '')) : '';
  const escHtml = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const wkLabelSafe = escHtml(wkLabel);
  const pid = `tp-${isDreadTheme ? 'dread' : (wkId || tod || 'std')}-${++_panoScopeSeq}`;
  const isDarkSky = isDreadTheme || tod === 'night' || wkId === 'arcane' || wkId === 'fortune' || wkId === 'alchemy';

  const txt = {
    wrapTitle: isEn
      ? 'Click any building in the town panorama to jump to its panel'
      : '点击城镇全景中的建筑可快捷切换对应功能页',
    stablesTitle: hasStables
      ? (isEn ? 'Royal Stables (+2 daily hero movement)' : '皇家马厩（每日移动力 +2）')
      : (isEn ? 'Empty Plot: Build Royal Stables' : '空地：可修建【皇家马厩】'),
    stablesLbl: isEn ? 'Stables' : '马厩',
    tavernTitle: hasTavern
      ? (isEn ? 'Hero Tavern (Click to recruit secondary heroes)' : '英雄酒馆（点击招募副英雄）')
      : (isEn ? 'Empty Plot: Build Hero Tavern' : '空地：建造【英雄酒馆】'),
    tavernLbl: isEn ? 'Tavern' : '酒馆',
    barracksTitle: hasBarracks
      ? (isEn ? 'Elite Royal Barracks (Click to recruit elite troops)' : '精锐禁卫军兵营（点击招募）')
      : (isEn ? 'Kingdom Barracks (Recruit or upgrade to Elite Barracks)' : '王国兵营（招募或升级精锐兵营）'),
    barracksLbl: hasBarracks
      ? (isEn ? 'Elite Barracks ★' : '精锐兵营 ★')
      : (isEn ? 'Barracks' : '王国兵营'),
    citadelTitle: isEn
      ? `${hasKeep ? 'Grand Castle Keep' : hasCitadel ? 'Citadel' : 'Town Keep'}${hasCapitol ? ' / Grand Palace' : hasHall ? ' / City Hall' : ''}${hasGrail ? ' · Grail Shrine' : ''}`
      : `${hasKeep ? '皇家巨城' : hasCitadel ? '内城堡垒' : '王国主城'}${hasCapitol ? ' / 皇家皇宫' : hasHall ? ' / 议会大厅' : ''}${hasGrail ? ' · 圣杯神殿' : ''}`,
    citadelLbl: isEn
      ? `${hasCapitol ? 'Grand Palace' : hasHall ? 'City Hall' : 'Town Keep'}${hasGrail ? ' · Grail' : ''}`
      : `${hasCapitol ? '皇家皇宫' : hasHall ? '议会大厅' : '王国主城'}${hasGrail ? ' · 圣杯' : ''}`,
    mageTitle: hasMage3
      ? (isEn ? 'Mage Guild III (Tier-3 spells & Dimension Door)' : '魔法塔 III 级（3 阶禁咒与次元之门）')
      : hasMage2
        ? (isEn ? 'Mage Guild II (Tier-2 spells & Town Portal)' : '魔法塔 II 级（2 阶法术与回城术）')
        : hasMage1
          ? (isEn ? 'Mage Guild I (Tier-1 spells & Arcane Study)' : '魔法塔 I 级（1 阶法术与秘法研习）')
          : (isEn ? 'Empty Plot: Build Mage Guild I / II / III' : '空地：建造【魔法塔 I/II/III】'),
    mageLbl: hasMage3
      ? (isEn ? 'Mage Guild III' : '魔法塔 III')
      : hasMage2
        ? (isEn ? 'Mage Guild II' : '魔法塔 II')
        : hasMage1
          ? (isEn ? 'Mage Guild I' : '魔法塔 I')
          : (isEn ? 'Mage Guild' : '魔法塔'),
    marketTitle: hasMarket
      ? (isEn ? 'Kingdom Marketplace (Click to trade resources)' : '王国市场（点击交易资源）')
      : (isEn ? 'Empty Plot: Build Kingdom Marketplace' : '空地：建造【王国市场】'),
    marketLbl: isEn ? 'Marketplace' : '市场',
    smithTitle: hasSmith
      ? (isEn ? 'Royal Blacksmith (War machines & relic forging)' : '皇家铁匠铺（战争器械与圣物锻造）')
      : (isEn ? 'Empty Plot: Build Royal Blacksmith' : '空地：建造【皇家铁匠铺】'),
    smithLbl: isEn ? 'Blacksmith' : '铁匠铺',
    weekHtml: wk
      ? (isEn
          ? `<div class="town-pano-week">✦ <b>${wkLabelSafe}</b>${capturedCount ? ` · 🏰 Forts ×${1 + capturedCount}` : ''}</div>`
          : `<div class="town-pano-week">✦ 天象：<b>${wkLabelSafe}</b>${capturedCount ? ` · 🏰 要塞×${1 + capturedCount}` : ''}</div>`)
      : (capturedCount
          ? (isEn
              ? `<div class="town-pano-week">🏰 Strongholds: <b>${1 + capturedCount}</b></div>`
              : `<div class="town-pano-week">🏰 统辖要塞：<b>${1 + capturedCount} 座</b></div>`)
          : ''),
    badgeDefault: isEn
      ? `Built <b>${builtCount}</b>/${totalFacilities}${hasGrail ? ' · ✦ Grail' : ''} · Hover or click buildings to jump`
      : `已建成设施 <b>${builtCount}</b>/${totalFacilities}${hasGrail ? ' · ✦ 圣杯' : ''} · 悬停或点击全景建筑快捷直达`,
  };
  const theme = isDreadTheme ? TIME_OF_DAY_THEMES.dread : (WEEK_SKY_THEMES[wkId] || TIME_OF_DAY_THEMES[tod] || {
    sky: [hasGrail ? '#142f68' : '#112242', hasGrail ? '#2e5d9c' : '#254778', hasGrail ? '#7ca0c9' : '#5e7da6', '#d89d66', '#f2ca8c'],
    sun: ['#fffce6', '#ffde7d', '#f5a64a', '#ffd97a'],
    haze: ['#ffe7b3', '#ffda9e', '#f5b869'],
    mtnFar: ['#7c92b6', '#52678a', '#354663'],
    mtnNear: ['#596f94', '#384a68', '#243148'],
    snowLit: '#faf3e6',
    river: ['#4fa3d1', '#8ed8f8', '#3c82b5'],
    birdStroke: '#1e293b',
    hoverGlow: 'rgba(251,191,36,.84)',
    rayColor: '#fff4c8', rayOp: hasGrail ? 0.26 : 0.15, starOp: hasGrail ? 0.68 : 0.42, starColor: '#fff8dc',
    cloudLit: '#fde9c2', cloudLitOp: 0.28, cloudSh: '#7e8cb8',
    bunting: null,
  });

  let festivalSvg = '';
  if (wkId === 'griffin') {
    // 狮鹫之周：皇家狮鹫群振翅翱翔于王城金色晴空 + 流风气痕！
    festivalSvg = `<g class="pano-festival-fly" pointer-events="none">
      <path d="M126,48 q28,-10 64,-3" fill="none" stroke="#fef3c7" stroke-width="1.0" opacity="0.52"/>
      <path d="M545,42 q30,-10 68,-2" fill="none" stroke="#fef3c7" stroke-width="1.0" opacity="0.52"/>
      <path d="M350,26 q22,-6 48,-1" fill="none" stroke="#fffbeb" stroke-width="0.8" opacity="0.42"/>
      <g fill="#1e293b" opacity="0.82">
        <path d="M170,45 q9,-9 18,-2 q9,-7 18,2 q-9,-2 -18,4 q-9,-6 -18,-4 Z"/>
        <path d="M232,30 q7,-7 14,-1 q7,-6 14,1 q-7,-1 -14,3 q-7,-4 -14,-3 Z"/>
        <path d="M388,22 q6,-6 12,-1 q6,-5 12,1 q-6,-1 -12,2.5 q-6,-3.5 -12,-2.5 Z"/>
        <path d="M584,36 q10,-10 20,-2 q10,-8 20,2 q-10,-2 -20,4 q-10,-6 -20,-4 Z"/>
        <path d="M648,24 q6,-6 12,-1 q6,-5 12,1 q-6,-1 -12,2.5 q-6,-3.5 -12,-2.5 Z"/>
        <path d="M724,38 q7,-7 14,-1 q7,-6 14,1 q-7,-1 -14,3 q-7,-4 -14,-3 Z"/>
      </g>
    </g>`;
  } else if (wkId === 'harvest') {
    // 丰收之周：漫天鎏金麦穗光屑、暖金星芒射线与丰登辉光
    festivalSvg = `<g class="pano-festival-float" pointer-events="none">
      <g opacity="0.26" fill="#fde047">
        <polygon points="150,0 184,0 232,116 118,116"/>
        <polygon points="682,0 718,0 762,116 648,116"/>
      </g>
      <g fill="#fde047">
        <circle cx="145" cy="46" r="2.5" opacity="0.88"/><circle cx="285" cy="34" r="2.3" opacity="0.82"/>
        <circle cx="385" cy="24" r="2.9" opacity="0.94"/><circle cx="515" cy="30" r="2.4" opacity="0.86"/>
        <circle cx="640" cy="42" r="2.6" opacity="0.88"/><circle cx="755" cy="46" r="2.2" opacity="0.78"/>
        <polygon points="212,20 214.5,26 220.5,28.5 214.5,31 212,37 209.5,31 203.5,28.5 209.5,26" opacity="0.94"/>
        <polygon points="440,12 442.5,18 448.5,20.5 442.5,23 440,29 437.5,23 431.5,20.5 437.5,18" opacity="0.95"/>
        <polygon points="692,18 694.5,24 700.5,26.5 694.5,29 692,35 689.5,29 683.5,26.5 689.5,24" opacity="0.94"/>
      </g>
    </g>`;
  } else if (wkId === 'fortune') {
    // 幸运星之周：璀璨金色吉星连星座 + 划空流星弧光 + 四芒金星闪烁
    festivalSvg = `<g class="pano-festival-float" pointer-events="none">
      <g stroke="#fde047" stroke-width="0.7" stroke-dasharray="2 3" opacity="0.52" fill="none">
        <polyline points="172,26 246,16 322,28 386,18"/>
        <polyline points="522,20 604,14 684,26 756,18"/>
      </g>
      <g class="pano-comet">
        <line x1="256" y1="14" x2="318" y2="34" stroke="url(#${pid}-comet)" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="318" cy="34" r="2.6" fill="#fffbeb" filter="url(#${pid}-glow)"/>
      </g>
      <g fill="#fef08a">
        <polygon points="246,8 248.5,14 254.5,16 248.5,18 246,24 243.5,18 237.5,16 243.5,14" opacity="0.95"/>
        <polygon points="604,6 607,12 613,14 607,16 604,22 601,16 595,14 601,12" opacity="0.96"/>
        <polygon points="440,14 442,19 447,21 442,23 440,28 438,23 433,21 438,19" opacity="0.92"/>
        <circle cx="172" cy="26" r="2.0" opacity="0.9"/><circle cx="386" cy="18" r="2.1" opacity="0.9"/>
        <circle cx="522" cy="20" r="2.0" opacity="0.9"/><circle cx="684" cy="26" r="2.2" opacity="0.9"/>
      </g>
    </g>`;
  } else if (wkId === 'archangel') {
    // 圣光降临之周：苍穹洒下辉煌金白圣光天幕、天界圣环与双翼圣徽 + 星辉圣光雨！
    festivalSvg = `<g class="pano-festival-pulse" opacity="0.92" pointer-events="none">
      <polygon points="186,0 238,0 296,120 156,120" fill="#fef9c3" opacity="0.22"/>
      <polygon points="396,0 484,0 526,122 354,122" fill="#fffbeb" opacity="0.20"/>
      <polygon points="642,0 694,0 724,120 584,120" fill="#fef9c3" opacity="0.22"/>
      <path d="M362,34 q27,-26 58,-6 q-18,9 -42,17 Z M518,34 q-27,-26 -58,-6 q18,9 42,17 Z" fill="#fffbeb" stroke="#f59e0b" stroke-width="0.7" opacity="0.94" filter="url(#${pid}-glow)"/>
      <circle cx="440" cy="23" r="6" fill="#fde047" filter="url(#${pid}-glow)"/>
      <circle cx="440" cy="23" r="13" fill="none" stroke="#fef08a" stroke-width="1.4" opacity="0.82"/>
      <circle cx="440" cy="23" r="22" fill="none" stroke="#fde047" stroke-width="0.9" stroke-dasharray="4 4" opacity="0.62"/>
      <g class="pano-festival-float" fill="#fffbeb">
        <polygon points="266,18 268,23 273,25 268,27 266,32 264,27 259,25 264,23" opacity="0.92"/>
        <polygon points="614,18 616,23 621,25 616,27 614,32 612,27 607,25 612,23" opacity="0.92"/>
        <circle cx="330" cy="40" r="1.9" opacity="0.86"/><circle cx="550" cy="38" r="1.9" opacity="0.86"/>
      </g>
    </g>`;
  } else if (wkId === 'alchemy') {
    // 炼金丰饶之周：翡翠金辉极光丝带 + 点金符文晶钻与翠金星屑升腾！
    festivalSvg = `<g class="pano-festival-float" opacity="0.90" pointer-events="none">
      <path class="pano-aurora" d="M60,34 Q240,6 420,28 T820,22 L820,44 Q620,56 420,46 T60,52 Z" fill="url(#${pid}-aurora-jade)" opacity="0.48"/>
      <polygon points="672,18 680,29 672,40 664,29" fill="#34d399" stroke="#fef08a" stroke-width="1.0" filter="url(#${pid}-glow)"/>
      <polygon points="780,24 786,33 780,42 774,33" fill="#fbbf24" stroke="#a7f3d0" stroke-width="0.9"/>
      <polygon points="212,22 218,30 212,38 206,30" fill="#34d399" stroke="#fef08a" stroke-width="0.8"/>
      <circle cx="628" cy="44" r="2.6" fill="#34d399"/><circle cx="718" cy="34" r="2.4" fill="#fde047"/>
      <circle cx="256" cy="40" r="2.5" fill="#34d399"/><circle cx="338" cy="26" r="2.2" fill="#fbbf24"/>
      <circle cx="672" cy="29" r="16" fill="none" stroke="#6ee7b7" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.78"/>
    </g>`;
  } else if (wkId === 'arcane') {
    // 奥术涌动之周：星界紫青极光丝带 + 双层奥术星环 + 魔法塔 III 秘法雷电弧（顶部留足呼吸余量，绝不贴边！）
    const orbY = hasMage3 ? 23 : (hasMage2 ? 34 : 43);
    festivalSvg = `<g pointer-events="none">
      <g class="pano-aurora">
        <path d="M-20,42 Q180,10 380,36 T760,22 L900,34 L900,62 Q700,44 480,62 T-20,66 Z" fill="url(#${pid}-aurora-purple)" opacity="0.62"/>
        <path d="M40,26 Q250,52 470,22 T860,38 L860,52 Q640,36 450,50 T40,40 Z" fill="url(#${pid}-aurora-cyan)" opacity="0.44"/>
      </g>
      <g class="pano-festival-pulse" stroke="#d8b4fe" fill="none" stroke-width="1.4" opacity="0.88">
        <circle cx="574" cy="${orbY}" r="14" stroke-dasharray="4 4"/>
        <circle cx="574" cy="${orbY}" r="22" stroke-dasharray="2 6" opacity="0.62"/>
        <circle cx="440" cy="30" r="15" stroke-dasharray="3 4" opacity="0.58"/>
        <polygon points="574,${orbY - 10} 577,${orbY - 3} 584,${orbY} 577,${orbY + 3} 574,${orbY + 10} 571,${orbY + 3} 564,${orbY} 571,${orbY - 3}" fill="#f0abfc" stroke="none" opacity="0.88"/>
      </g>
      <g class="pano-arcane-arc" fill="none" stroke-linecap="round" stroke-linejoin="round" filter="url(#${pid}-glow)">
        <polyline points="544,${orbY + 22} 555,${orbY + 10} 560,${orbY + 16} 574,${orbY}" stroke="#f0abfc" stroke-width="1.7"/>
        <polyline points="606,${orbY + 20} 594,${orbY + 8} 588,${orbY + 14} 574,${orbY}" stroke="#38bdf8" stroke-width="1.6"/>
        ${hasMage3 ? `<polyline points="560,53 548,64 556,74 544,88" stroke="#f0abfc" stroke-width="1.55" opacity="0.96"/>
          <polyline points="588,53 600,64 592,74 604,87" stroke="#7dd3fc" stroke-width="1.55" opacity="0.92"/>
          <polyline points="574,29 564,54 571,66 558,82" stroke="#e879f9" stroke-width="1.35" opacity="0.92"/>
          <polyline points="574,29 588,50 581,64 594,80" stroke="#7dd3fc" stroke-width="1.35" opacity="0.88"/>` : ''}
      </g>
    </g>`;
  } else if (wkId === 'valor') {
    // 勇气之周：赤金战意黎明星芒 + 升腾炽金火星
    festivalSvg = `<g class="pano-festival-pulse" pointer-events="none">
      <g fill="#fef08a" opacity="0.90">
        <polygon points="310,20 313,26 319,29 313,32 310,38 307,32 301,29 307,26" filter="url(#${pid}-glow)"/>
        <polygon points="570,18 573,24 579,27 573,30 570,36 567,30 561,27 567,24" filter="url(#${pid}-glow)"/>
      </g>
      <g class="pano-festival-float" fill="#fb923c" opacity="0.86">
        <circle cx="268" cy="48" r="2.1"/><circle cx="352" cy="40" r="1.8"/><circle cx="526" cy="42" r="2.0"/>
        <circle cx="618" cy="46" r="2.2"/><circle cx="440" cy="30" r="2.0" fill="#fde047"/>
      </g>
    </g>`;
  } else if (wkId === 'march') {
    // 疾行之周：苍穹流风疾云丝带 + 金色破风箭纹
    festivalSvg = `<g class="pano-festival-fly" pointer-events="none" fill="none">
      <path d="M90,34 Q220,18 350,30 T610,24" stroke="#fef3c7" stroke-width="1.3" stroke-linecap="round" opacity="0.56"/>
      <path d="M210,48 Q370,32 530,44 T810,34" stroke="#bae6fd" stroke-width="1.1" stroke-linecap="round" opacity="0.48"/>
      <polyline points="342,24 352,29 342,34" stroke="#fde047" stroke-width="1.5" opacity="0.82"/>
      <polyline points="602,19 612,24 602,29" stroke="#fde047" stroke-width="1.5" opacity="0.82"/>
      <polyline points="196,30 205,34 196,38" stroke="#fef08a" stroke-width="1.2" opacity="0.72"/>
    </g>`;
  } else if (wkId === 'conscript' || wk) {
    // 征兵之周：王室号角凯旋双星与军旗光辉
    festivalSvg = `<g class="pano-festival-pulse" fill="#fef08a" opacity="0.90" pointer-events="none">
      <polygon points="315,20 318,26 324,29 318,32 315,38 312,32 306,29 312,26" filter="url(#${pid}-glow)"/>
      <polygon points="555,16 558,22 564,25 558,28 555,34 552,28 546,25 552,22" filter="url(#${pid}-glow)"/>
      <polygon points="440,12 442,17 447,19 442,21 440,26 438,21 433,19 438,17" opacity="0.86"/>
      <circle cx="245" cy="20" r="1.6" opacity="0.8"/><circle cx="635" cy="24" r="1.6" opacity="0.8"/>
    </g>`;
  }

  const escAttr = (s) => String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const showTipJs = "var w=this.closest('.town-pano-wrap'),t=w&&w.querySelector('#pano-live-tip');if(t){var b=document.createElement('b');b.textContent=this.dataset.panoTip||'';t.replaceChildren('\u2726 ',b);}";
  const hideTipJs = "var w=this.closest('.town-pano-wrap'),t=w&&w.querySelector('#pano-live-tip');if(t&&t.dataset.default!==undefined){t.innerHTML=t.dataset.default;}";
  const nodeA11y = (label) => `tabindex="0" role="button" aria-label="${escAttr(label)}" data-pano-tip="${escAttr(label)}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.dispatchEvent(new MouseEvent('click',{bubbles:true}));}" onpointerenter="${showTipJs}" onmouseenter="${showTipJs}" onfocus="${showTipJs}" onpointerleave="${hideTipJs}" onmouseleave="${hideTipJs}" onblur="${hideTipJs}"`;
  const isCb = typeof document !== 'undefined' && !!document.body?.classList?.contains('cb-mode');
  const buntingColors = (isCb && theme.bunting) ? ['#F0E442', '#56B4E9', '#E69F00'] : theme.bunting;
  const buntingSvg = buildBuntingGarland(buntingColors);

  return `
  <div class="town-pano-wrap${isDreadTheme ? ' theme-dread' : ''}" data-pano-scope="${pid}" data-town-theme="${isDreadTheme ? 'dread' : 'royal'}" data-scenario="${bpScenario}" data-week-event="${wkId || 'none'}" data-tod="${tod || 'default'}" aria-label="${escAttr(txt.wrapTitle)}">
    <svg viewBox="0 0 880 176" shape-rendering="geometricPrecision" class="town-pano-svg" data-week-event="${wkId || 'none'}" preserveAspectRatio="xMidYMid slice">
      <defs>
        <style>
          .pano-clouds-back { animation: tpCloudSlow 34s ease-in-out infinite alternate; }
          .pano-cloud-wisps { animation: tpWispDrift 42s ease-in-out infinite alternate; }
          .pano-aurora { animation: tpAuroraWave 7.5s ease-in-out infinite alternate; }
          .pano-arcane-arc { animation: tpArcFlash 1.9s ease-in-out infinite; }
          .pano-bunting { transform-box: fill-box; transform-origin: center top; animation: tpBuntingSway 3.6s ease-in-out infinite alternate; }
          .pano-rays { animation: tpRayShimmer 5.2s ease-in-out infinite alternate; }
          .pano-stars { animation: tpStarTwinkle 3.8s ease-in-out infinite alternate; }
          .pano-stars-alt { animation: tpStarTwinkleAlt 4.4s ease-in-out infinite alternate; }
          .pano-star-twinkle { transform-box: fill-box; transform-origin: center; animation: tpCelestialSparkle 3.2s ease-in-out infinite alternate; }
          .pano-lantern-breath { transform-box: fill-box; transform-origin: center; animation: tpLanternBreath 3.4s ease-in-out infinite alternate; }
          .pano-comet { animation: tpCometGlide 5.5s ease-in-out infinite; }
          .pano-furnace-glow { transform-box: fill-box; transform-origin: center; animation: tpFurnacePulse 1.75s ease-in-out infinite alternate; }
          .pano-furnace-core { transform-box: fill-box; transform-origin: center; animation: tpFurnaceCore 1.35s ease-in-out infinite alternate; }
          .pano-forge-spark { animation: tpEmberRise 2.4s ease-in-out infinite; }
          .pano-chimney-spark { animation: tpChimneySpark 2.8s ease-out infinite; }
          .pano-grail-rays { transform-box: fill-box; transform-origin: center; animation: tpGrailRays 6.5s ease-in-out infinite alternate; }
          .pano-water-shimmer { animation: tpWaterShimmer 4.2s ease-in-out infinite alternate; }
          .pano-water-shimmer-b { animation: tpWaterShimmerB 5.1s ease-in-out infinite alternate; }
          .pano-promenade-refl { transform-box: fill-box; transform-origin: center; animation: tpReflRipple 4.6s ease-in-out infinite alternate; }
          .pano-flag-wave { transform-box: fill-box; transform-origin: 0% 50%; animation: tpFlagWave 2.55s ease-in-out infinite alternate; }
          .pano-spire-birds-a { animation: tpBirdsGlideA 18s ease-in-out infinite alternate; }
          .pano-spire-birds-b { animation: tpBirdsGlideB 23s ease-in-out infinite alternate; }
          .pano-bird-wing { transform-box: fill-box; transform-origin: center; animation: tpBirdFlap 1.15s ease-in-out infinite alternate; }
          .pano-torch-halo { transform-box: fill-box; transform-origin: center; animation: tpTorchHalo 1.45s ease-in-out infinite alternate; }
          .pano-torch-flame { transform-box: fill-box; transform-origin: center bottom; animation: tpTorchFlame 0.95s ease-in-out infinite alternate; }
          .pano-firefly-a { animation: tpFireflyA 6.4s ease-in-out infinite alternate; }
          .pano-firefly-b { animation: tpFireflyB 7.8s ease-in-out infinite alternate; }
          .pano-roof-sheen { animation: tpRoofSheen 4.8s ease-in-out infinite alternate; }
          .pano-node { cursor: pointer; outline: none; transform-box: fill-box; transform-origin: center bottom; transition: transform .22s cubic-bezier(.22,1,.36,1), filter .22s ease, opacity .22s ease; }
          .pano-lbl { paint-order: stroke fill; stroke-linejoin: round; }
          .pano-node.ghost { opacity: .62; filter: grayscale(.46) saturate(.66); }
          .pano-node.ghost .pano-lbl { fill: #f8fafc; stroke: rgba(12,10,6,.96); stroke-width: 3.2px; }
          .town-pano-week { background: rgba(12,10,6,.92); color: #fef3c7; text-shadow: 0 1px 2px rgba(0,0,0,.90); }
          .town-pano-week b { color: #fde68a; }
          .town-pano-badge { background: rgba(10,9,7,.92); color: #f8fafc; text-shadow: 0 1px 2px rgba(0,0,0,.90); }
          .town-pano-badge b { color: #fde68a; }
          .pano-grail .pano-grail-crest { paint-order: stroke; }
          .pano-node .pano-hover-ring { opacity: 0; transition: opacity .22s ease, stroke-width .22s ease; pointer-events: none; }
          [data-pano-scope="${pid}"] .pano-node.built:hover, [data-pano-scope="${pid}"] .pano-node.built:focus-visible, [data-pano-scope="${pid}"] .pano-node.built.is-active { transform: translateY(-2.2px); filter: brightness(1.16) drop-shadow(0 0 3.5px rgba(255,248,205,.88)) drop-shadow(0 0 9.5px ${theme.hoverGlow}); }
          [data-pano-scope="${pid}"] .pano-node.ghost:hover, [data-pano-scope="${pid}"] .pano-node.ghost:focus-visible, [data-pano-scope="${pid}"] .pano-node.ghost.is-active { transform: translateY(-1.8px); opacity: .92; filter: grayscale(.06) drop-shadow(0 0 3.5px rgba(255,244,186,.80)) drop-shadow(0 0 8.5px ${theme.hoverGlow}); }
          .pano-node:focus-visible { outline: 2px solid #fde047; outline-offset: 2px; }
          [data-pano-scope="${pid}"] .pano-node:hover .pano-hover-ring { opacity: .96; stroke-width: 1.9; filter: drop-shadow(0 0 3.8px ${theme.hoverGlow}); animation: tpHoverRingPulse 1.5s ease-in-out infinite alternate; }
          [data-pano-scope="${pid}"] .pano-node:focus-visible .pano-hover-ring, [data-pano-scope="${pid}"] .pano-node.is-active .pano-hover-ring { opacity: 1; stroke: #fffbeb; stroke-dasharray: none; stroke-width: 2.2; filter: drop-shadow(0 0 5.2px ${theme.hoverGlow}); animation: tpHoverRingPulse 1.4s ease-in-out infinite alternate; }
          .pano-node:hover .pano-lbl, .pano-node:focus-visible .pano-lbl, .pano-node.is-active .pano-lbl { fill: #fff8c9; filter: drop-shadow(0 0 3px rgba(251,191,36,.82)); }
          .pano-grail-pulse { transform-box: fill-box; transform-origin: center; animation: tpGrailPulse 3.6s ease-in-out infinite alternate; }
          body.perf-low .pano-grail-pulse, body.perf-low .pano-node.is-active .pano-hover-ring { animation: none !important; }
          body.cb-mode .town-pano-wrap { border-color: #56B4E9; }
          body.cb-mode .town-pano-week { background: rgba(7,14,28,.94); border-color: #F0E442; color: #fffef0; text-shadow: 0 1px 2px rgba(0,0,0,.92); }
          body.cb-mode .town-pano-week b { color: #F0E442; }
          body.cb-mode .town-pano-badge { background: rgba(7,14,28,.94); border-color: #56B4E9; color: #f8fafc; text-shadow: 0 1px 2px rgba(0,0,0,.92); }
          body.cb-mode .town-pano-badge b { color: #F0E442; }
          body.cb-mode .pano-node.ghost { opacity: .72; filter: grayscale(.86) contrast(1.10); }
          body.cb-mode .pano-node.built .pano-lbl { fill: #fffef0; stroke: rgba(2,6,23,.98); stroke-width: 3.3px; }
          body.cb-mode .pano-node.ghost .pano-lbl { fill: #e0f2fe; stroke: rgba(2,6,23,.98); stroke-width: 3.4px; }
          body.cb-mode .pano-grail .pano-grail-ring { stroke: #F0E442; }
          body.cb-mode .pano-grail .pano-grail-crest { stroke: #0b1220; stroke-width: 1.9px; paint-order: stroke; }
          body.cb-mode .pano-node.built .pano-hover-ring { stroke: #F0E442; stroke-dasharray: none; }
          body.cb-mode .pano-node.ghost .pano-hover-ring { stroke: #56B4E9; stroke-dasharray: 5 3; }
          body.cb-mode [data-pano-scope="${pid}"] .pano-node.built:hover, body.cb-mode [data-pano-scope="${pid}"] .pano-node.built:focus-visible { filter: brightness(1.16) drop-shadow(0 0 3.5px rgba(240,228,66,.92)) drop-shadow(0 0 9px rgba(240,228,66,.68)); }
          body.cb-mode [data-pano-scope="${pid}"] .pano-node.ghost:hover, body.cb-mode [data-pano-scope="${pid}"] .pano-node.ghost:focus-visible { opacity: .90; filter: grayscale(.22) drop-shadow(0 0 3.5px rgba(86,180,233,.92)) drop-shadow(0 0 9px rgba(86,180,233,.70)); }
          body.cb-mode .pano-node:focus-visible { outline: 2px solid #F0E442; outline-offset: 2px; }
          body.cb-mode .pano-bunting .pano-bf-0 { fill: #F0E442; }
          body.cb-mode .pano-bunting .pano-bf-1 { fill: #56B4E9; }
          body.cb-mode .pano-bunting .pano-bf-2 { fill: #E69F00; }
          body.cb-mode .pano-royal-banner { fill: #56B4E9; stroke: #F0E442; }
          body.cb-mode .pano-royal-banner-elite { fill: #D55E00; stroke: #F0E442; }
          body.cb-mode .pano-royal-banner-gold { fill: #F0E442; stroke: #0f172a; }
          @keyframes tpCloudSlow { from { transform: translateX(14px); } to { transform: translateX(-16px); } }
          @keyframes tpWispDrift { from { transform: translateX(-18px); opacity: .20; } to { transform: translateX(22px); opacity: .36; } }
          @keyframes tpAuroraWave { from { transform: translate(-10px, 1px); opacity: .72; } to { transform: translate(12px, -3px); opacity: 1; } }
          @keyframes tpArcFlash { 0%, 100% { opacity: .48; } 35% { opacity: 1; } 52% { opacity: .58; } 68% { opacity: .96; } }
          @keyframes tpBuntingSway { from { transform: skewX(-1.4deg) translateY(0px); } to { transform: skewX(1.4deg) translateY(1px); } }
          @keyframes tpRayShimmer { from { opacity: .76; } to { opacity: 1; } }
          @keyframes tpStarTwinkle { from { opacity: .58; } to { opacity: 1; } }
          @keyframes tpStarTwinkleAlt { from { opacity: 1; } to { opacity: .42; } }
          @keyframes tpCelestialSparkle { 0% { opacity: .38; transform: scale(.80); } 50% { opacity: 1; transform: scale(1.16); } 100% { opacity: .52; transform: scale(.88); } }
          @keyframes tpLanternBreath { from { opacity: .64; transform: scale(.94); } to { opacity: 1; transform: scale(1.07); } }
          @keyframes tpCometGlide { 0% { opacity: 0; transform: translate(-14px, -5px); } 25% { opacity: .95; } 70% { opacity: .8; transform: translate(10px, 3px); } 100% { opacity: 0; transform: translate(18px, 6px); } }
          @keyframes tpFurnacePulse { from { opacity: .54; transform: scale(.94); } to { opacity: .94; transform: scale(1.08); } }
          @keyframes tpFurnaceCore { from { opacity: .82; transform: scale(.95, .92); } to { opacity: 1; transform: scale(1.06, 1.10); } }
          @keyframes tpEmberRise { 0% { transform: translateY(3px); opacity: 0; } 35% { opacity: .95; } 100% { transform: translateY(-9px); opacity: 0; } }
          @keyframes tpChimneySpark { 0% { transform: translate(0px, 4px) scale(1); opacity: 0; } 22% { opacity: .95; } 72% { opacity: .65; } 100% { transform: translate(7px, -22px) scale(.45); opacity: 0; } }
          @keyframes tpGrailRays { from { transform: rotate(-6deg) scale(.96); opacity: .68; } to { transform: rotate(6deg) scale(1.05); opacity: .96; } }
          @keyframes tpGrailPulse { from { transform: scale(.92); opacity: .34; } to { transform: scale(1.14); opacity: .68; } }
          @keyframes tpWaterShimmer { from { transform: translateX(-5px); opacity: .48; } to { transform: translateX(6px); opacity: .88; } }
          @keyframes tpWaterShimmerB { from { transform: translateX(5px); opacity: .34; } to { transform: translateX(-6px); opacity: .76; } }
          @keyframes tpReflRipple { from { transform: translateX(-2.5px) scaleY(.92); opacity: .34; } to { transform: translateX(2.8px) scaleY(1.06); opacity: .60; } }
          @keyframes tpFlagWave { 0% { transform: scaleX(1.00) skewY(-2.4deg); } 50% { transform: scaleX(0.89) skewY(2.8deg); } 100% { transform: scaleX(1.03) skewY(-1.8deg); } }
          @keyframes tpBirdsGlideA { from { transform: translate(-26px, 2px); } to { transform: translate(34px, -4px); } }
          @keyframes tpBirdsGlideB { from { transform: translate(24px, -2px); } to { transform: translate(-30px, 3px); } }
          @keyframes tpBirdFlap { from { transform: scaleY(.82); } to { transform: scaleY(1.16); } }
          @keyframes tpTorchHalo { from { opacity: .52; transform: scale(.90); } to { opacity: .92; transform: scale(1.12); } }
          @keyframes tpTorchFlame { from { transform: scale(.92, .90) skewX(-3deg); opacity: .86; } to { transform: scale(1.08, 1.14) skewX(3deg); opacity: 1; } }
          @keyframes tpFireflyA { 0% { transform: translate(-6px, 2px); opacity: .44; } 50% { transform: translate(4px, -4px); opacity: .96; } 100% { transform: translate(9px, 1px); opacity: .58; } }
          @keyframes tpFireflyB { 0% { transform: translate(7px, -2px); opacity: .88; } 50% { transform: translate(-5px, 3px); opacity: .42; } 100% { transform: translate(-8px, -4px); opacity: .94; } }
          @keyframes tpRoofSheen { from { opacity: .34; } to { opacity: .78; } }
          @keyframes tpHoverRingPulse { from { opacity: .84; } to { opacity: 1; } }
          @media (prefers-reduced-motion: reduce) { .town-pano-svg * { animation: none !important; transition: none !important; } }
        </style>
        <linearGradient id="${pid}-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${theme.sky[0]}"/>
          <stop offset="32%" stop-color="${theme.sky[1]}"/>
          <stop offset="62%" stop-color="${theme.sky[2]}"/>
          <stop offset="84%" stop-color="${theme.sky[3]}"/>
          <stop offset="100%" stop-color="${theme.sky[4]}"/>
        </linearGradient>
        <radialGradient id="${pid}-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="${theme.sun[0]}" stop-opacity="0.98"/>
          <stop offset="28%" stop-color="${theme.sun[1]}" stop-opacity="0.56"/>
          <stop offset="66%" stop-color="${theme.sun[2]}" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="${theme.sun[3]}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${pid}-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${theme.haze[0]}" stop-opacity="0"/>
          <stop offset="52%" stop-color="${theme.haze[1]}" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="${theme.haze[2]}" stop-opacity="0.38"/>
        </linearGradient>
        <linearGradient id="${pid}-aurora-purple" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#c084fc" stop-opacity="0"/>
          <stop offset="28%" stop-color="#a855f7" stop-opacity="0.76"/>
          <stop offset="55%" stop-color="#e879f9" stop-opacity="0.88"/>
          <stop offset="80%" stop-color="#38bdf8" stop-opacity="0.62"/>
          <stop offset="100%" stop-color="#c084fc" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="${pid}-aurora-cyan" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0"/>
          <stop offset="40%" stop-color="#38bdf8" stop-opacity="0.68"/>
          <stop offset="72%" stop-color="#e879f9" stop-opacity="0.78"/>
          <stop offset="100%" stop-color="#a855f7" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="${pid}-aurora-jade" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#34d399" stop-opacity="0"/>
          <stop offset="35%" stop-color="#34d399" stop-opacity="0.74"/>
          <stop offset="68%" stop-color="#fde047" stop-opacity="0.70"/>
          <stop offset="100%" stop-color="#34d399" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="${pid}-comet" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fde047" stop-opacity="0"/>
          <stop offset="60%" stop-color="#fef08a" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0.98"/>
        </linearGradient>
        <linearGradient id="${pid}-grail-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff9c4" stop-opacity="0.06"/>
          <stop offset="45%" stop-color="#ffe57f" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#ffd54f" stop-opacity="0.82"/>
        </linearGradient>
        <radialGradient id="${pid}-grail-halo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.82"/>
          <stop offset="46%" stop-color="#fde047" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${pid}-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${theme.mtnFar[0]}"/>
          <stop offset="55%" stop-color="${theme.mtnFar[1]}"/>
          <stop offset="100%" stop-color="${theme.mtnFar[2]}"/>
        </linearGradient>
        <linearGradient id="${pid}-mtn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${theme.mtnNear[0]}"/>
          <stop offset="62%" stop-color="${theme.mtnNear[1]}"/>
          <stop offset="100%" stop-color="${theme.mtnNear[2]}"/>
        </linearGradient>
        <linearGradient id="${pid}-hill1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${hillPal.h1[0]}"/>
          <stop offset="100%" stop-color="${hillPal.h1[1]}"/>
        </linearGradient>
        <linearGradient id="${pid}-hill2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${hillPal.h2[0]}"/>
          <stop offset="100%" stop-color="${hillPal.h2[1]}"/>
        </linearGradient>
        <linearGradient id="${pid}-river" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${theme.river[0]}" stop-opacity="0.74"/>
          <stop offset="50%" stop-color="${theme.river[1]}" stop-opacity="0.88"/>
          <stop offset="100%" stop-color="${theme.river[2]}" stop-opacity="0.68"/>
        </linearGradient>
        <linearGradient id="${pid}-stone" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${isDreadTheme ? '#6b5e73' : '#f2e9d8'}"/>
          <stop offset="52%" stop-color="${isDreadTheme ? '#493e52' : '#d4c7b0'}"/>
          <stop offset="100%" stop-color="${isDreadTheme ? '#282030' : '#968975'}"/>
        </linearGradient>
        <linearGradient id="${pid}-stone-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isDreadTheme ? '#473c4f' : '#cfc3ac'}"/>
          <stop offset="100%" stop-color="${isDreadTheme ? '#221a28' : '#8c7f6c'}"/>
        </linearGradient>
        <linearGradient id="${pid}-roof-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${isDreadTheme ? '#ef4444' : '#589bff'}"/>
          <stop offset="52%" stop-color="${isDreadTheme ? '#a31c24' : '#2b61bd'}"/>
          <stop offset="100%" stop-color="${isDreadTheme ? '#450a0a' : '#173274'}"/>
        </linearGradient>
        <linearGradient id="${pid}-roof-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff4ad"/>
          <stop offset="46%" stop-color="#f7c948"/>
          <stop offset="100%" stop-color="#a15009"/>
        </linearGradient>
        <linearGradient id="${pid}-gold-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff7c2"/>
          <stop offset="50%" stop-color="#f5c43d"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="${pid}-roof-purple" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#c88efc"/>
          <stop offset="55%" stop-color="#7e22ce"/>
          <stop offset="100%" stop-color="#3b0764"/>
        </linearGradient>
        <linearGradient id="${pid}-roof-sapphire" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#7dd3fc"/>
          <stop offset="48%" stop-color="#2563eb"/>
          <stop offset="100%" stop-color="#312e81"/>
        </linearGradient>
        <radialGradient id="${pid}-sapphire-orb" cx="38%" cy="34%" r="64%">
          <stop offset="0%" stop-color="#ffffff"/>
          <stop offset="36%" stop-color="#bae6fd"/>
          <stop offset="72%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#1d4ed8"/>
        </radialGradient>
        <radialGradient id="${pid}-win-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.92"/>
          <stop offset="55%" stop-color="#fbbf24" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="${pid}-forge-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.96"/>
          <stop offset="38%" stop-color="#fb923c" stop-opacity="0.72"/>
          <stop offset="72%" stop-color="#ea580c" stop-opacity="0.34"/>
          <stop offset="100%" stop-color="#c2410c" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="${pid}-torch-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.95"/>
          <stop offset="40%" stop-color="#fbbf24" stop-opacity="0.62"/>
          <stop offset="76%" stop-color="#f97316" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#ea580c" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="${pid}-mote-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffef0" stop-opacity="0.98"/>
          <stop offset="42%" stop-color="#fde047" stop-opacity="0.66"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${pid}-slate-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.72"/>
          <stop offset="55%" stop-color="#fef3c7" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
        </linearGradient>
        <filter id="${pid}-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- 天空与周天象动态大气辉光 + 闪烁暮空星点 + 丁达尔圣光束 -->
      <rect width="880" height="176" fill="url(#${pid}-sky)"/>
      ${wkId && tod === 'dusk' ? '<rect class="pano-tod-glaze" width="880" height="118" fill="#c2410c" opacity="0.16" pointer-events="none"/>' : ''}
      ${wkId && tod === 'night' ? '<rect class="pano-tod-glaze" width="880" height="122" fill="#091538" opacity="0.34" pointer-events="none"/>' : ''}
      <g class="pano-stars" fill="${theme.starColor}" opacity="${theme.starOp}" pointer-events="none">
        <circle cx="72" cy="18" r="1.05"/><circle cx="194" cy="14" r="1.25"/><circle cx="304" cy="11" r="0.95"/>
        <circle cx="526" cy="13" r="1.15"/><circle cx="644" cy="16" r="1.25"/><circle cx="798" cy="14" r="1.05"/>
        <circle cx="842" cy="24" r="0.95"/><circle cx="128" cy="28" r="0.9"/>
        <circle cx="408" cy="16" r="1.0"/><circle cx="476" cy="12" r="1.05"/><circle cx="728" cy="22" r="0.9"/>
      </g>
      <g class="pano-stars-alt" fill="${theme.starColor}" opacity="${isDarkSky ? '0.94' : (theme.starOp * 0.82).toFixed(2)}" pointer-events="none">
        <polygon points="104,11 105.2,14 108.2,15.2 105.2,16.4 104,19.4 102.8,16.4 99.8,15.2 102.8,14"/>
        <polygon points="248,18 249.1,20.6 251.7,21.7 249.1,22.8 248,25.4 246.9,22.8 244.3,21.7 246.9,20.6"/>
        <polygon points="694,11 695.2,14 698.2,15.2 695.2,16.4 694,19.4 692.8,16.4 689.8,15.2 692.8,14"/>
        <polygon points="824,11 825,13.4 827.4,14.4 825,15.4 824,17.8 823,15.4 820.6,14.4 823,13.4"/>
        ${isDarkSky ? '<circle cx="158" cy="20" r="1.15"/><circle cx="352" cy="15" r="1.1"/><circle cx="614" cy="20" r="1.05"/><circle cx="766" cy="28" r="1.1"/>' : ''}
      </g>
      <g class="pano-stars-celestial" fill="${theme.starColor}" opacity="${isDarkSky ? '0.96' : Math.min(0.92, theme.starOp + 0.16).toFixed(2)}" pointer-events="none">
        <polygon class="pano-star-twinkle" points="58,28 59.1,30.8 61.9,31.9 59.1,33.0 58,35.8 56.9,33.0 54.1,31.9 56.9,30.8"/>
        <polygon class="pano-star-twinkle" style="animation-delay:.75s" points="164,12 165.3,15.2 168.5,16.5 165.3,17.8 164,21.0 162.7,17.8 159.5,16.5 162.7,15.2"/>
        <polygon class="pano-star-twinkle" style="animation-delay:1.55s" points="342,10 343.1,12.8 345.9,13.9 343.1,15.0 342,17.8 340.9,15.0 338.1,13.9 340.9,12.8"/>
        <polygon class="pano-star-twinkle" style="animation-delay:2.25s" points="588,12 589.2,15.0 592.2,16.2 589.2,17.4 588,20.4 586.8,17.4 583.8,16.2 586.8,15.0"/>
        <polygon class="pano-star-twinkle" style="animation-delay:2.95s" points="752,18 753.1,20.6 755.7,21.7 753.1,22.8 752,25.4 750.9,22.8 748.3,21.7 750.9,20.6"/>
      </g>
      <circle cx="440" cy="88" r="138" fill="url(#${pid}-sun)"/>
      <g class="pano-rays" opacity="${theme.rayOp}" fill="${theme.rayColor}">
        <polygon points="440,86 185,0 258,0"/>
        <polygon points="440,86 355,0 412,0"/>
        <polygon points="440,86 468,0 525,0"/>
        <polygon points="440,86 622,0 695,0"/>
      </g>

      <!-- 圣杯通天神圣光柱 + 柔和天界太阳圣芒 + 鎏金光环 + 圣殿天使圣光羽翼徽记（建成圣杯神殿后降临，顶部保留充足画幅留白） -->
      ${hasGrail ? `
        <g class="pano-grail" pointer-events="none">
          <rect x="412" y="0" width="56" height="128" fill="url(#${pid}-grail-beam)"/>
          <rect x="428" y="0" width="24" height="128" fill="#fffbeb" opacity="0.24"/>
          <circle class="pano-grail-pulse" cx="440" cy="40" r="56" fill="url(#${pid}-grail-halo)" opacity="0.52"/>
          <circle cx="440" cy="40" r="36" fill="url(#${pid}-grail-halo)"/>
          <g class="pano-grail-rays" fill="#fef08a" opacity="0.42">
            <polygon points="440,40 434,15 446,15"/>
            <polygon points="440,40 460,18 468,26"/>
            <polygon points="440,40 474,36 474,44"/>
            <polygon points="440,40 466,56 458,64"/>
            <polygon points="440,40 446,66 434,66"/>
            <polygon points="440,40 422,64 414,56"/>
            <polygon points="440,40 406,44 406,36"/>
            <polygon points="440,40 412,26 420,18"/>
          </g>
          <circle class="pano-grail-ring" cx="440" cy="40" r="25" fill="none" stroke="#fde047" stroke-width="1" stroke-dasharray="5 4" opacity="0.78"/>
          <circle class="pano-grail-ring" cx="440" cy="40" r="16" fill="none" stroke="#fffbeb" stroke-width="1.2" opacity="0.90"/>
          <path class="pano-grail-crest" d="M402,42 q15,-16 33,-2 q-11,6 -24,13 Z M478,42 q-15,-16 -33,-2 q11,6 24,13 Z" fill="#fffbeb" stroke="#92400e" stroke-width="1.35" opacity="0.96" filter="url(#${pid}-glow)"/>
          <polygon class="pano-grail-crest" points="440,21 449,45 440,55 431,45" fill="#fffbeb" stroke="#b45309" stroke-width="1.5" filter="url(#${pid}-glow)"/>
          <circle cx="440" cy="40" r="21" fill="url(#${pid}-sun)"/>
          <g class="pano-festival-float" fill="#fef08a" opacity="0.9">
            <circle cx="406" cy="61" r="1.8"/><circle cx="474" cy="55" r="1.8"/>
            <circle cx="418" cy="27" r="1.5"/><circle cx="462" cy="24" r="1.5"/>
          </g>
        </g>` : ''}

      <!-- 三视差漂浮云带（高空丝云缕 + 远景缓行轻雾云 + 前景暖光浮云） -->
      <g class="pano-cloud-wisps" fill="none" stroke="${theme.cloudLit}" stroke-linecap="round" pointer-events="none">
        <path d="M46,24 Q112,15 186,23 T320,19" stroke-width="2.1" opacity="0.52"/>
        <path d="M622,19 Q692,13 764,21 T858,17" stroke-width="1.9" opacity="0.48"/>
        <path d="M214,34 Q278,29 342,35" stroke-width="1.5" opacity="0.38"/>
      </g>
      <g class="pano-clouds-back" fill="${theme.cloudLit}" fill-opacity="0.18" pointer-events="none">
        <ellipse cx="252" cy="44" rx="54" ry="8"/>
        <ellipse cx="486" cy="19" rx="52" ry="6.5"/>
        <ellipse cx="628" cy="40" rx="58" ry="8.5"/>
      </g>
      <g class="pano-clouds" pointer-events="none">
        <g fill="${theme.cloudLit}" fill-opacity="${theme.cloudLitOp}">
          <ellipse cx="142" cy="35" rx="64" ry="11"/><ellipse cx="178" cy="30" rx="38" ry="8"/>
          <ellipse cx="712" cy="31" rx="68" ry="12"/><ellipse cx="754" cy="26" rx="38" ry="8"/>
          <ellipse cx="326" cy="21" rx="46" ry="7"/><ellipse cx="566" cy="25" rx="42" ry="6.5" fill-opacity="0.22"/>
        </g>
        <g fill="${theme.cloudSh}" fill-opacity="0.16">
          <ellipse cx="146" cy="40" rx="54" ry="6"/><ellipse cx="716" cy="36" rx="58" ry="6"/>
        </g>
      </g>
      <!-- 周天象动态节庆天穹 -->
      ${festivalSvg}

      <!-- 盘旋王城尖塔天际线的动态飞鸟剪影（pointer-events=none，随 10 大周天象自动协调高对比剪影色） -->
      <g class="pano-spire-birds" pointer-events="none" fill="none" stroke="${theme.birdStroke}" stroke-linecap="round" stroke-linejoin="round">
        <g class="pano-spire-birds-a" opacity="${isDarkSky || wkId === 'valor' ? '0.70' : '0.62'}">
          <path class="pano-bird-wing" d="M294,42 q4,-4 8,0 q4,-4 8,0" stroke-width="1.25"/>
          <path class="pano-bird-wing" d="M318,34 q3,-3.2 6,0 q3,-3.2 6,0" stroke-width="1.05" style="animation-delay:.35s"/>
          <path class="pano-bird-wing" d="M338,44 q2.8,-2.8 5.6,0 q2.8,-2.8 5.6,0" stroke-width="0.95" style="animation-delay:.68s"/>
        </g>
        <g class="pano-spire-birds-b" opacity="${isDarkSky || wkId === 'valor' ? '0.66' : '0.56'}">
          <path class="pano-bird-wing" d="M518,30 q3.8,-3.8 7.6,0 q3.8,-3.8 7.6,0" stroke-width="1.2" style="animation-delay:.22s"/>
          <path class="pano-bird-wing" d="M542,39 q3,-3 6,0 q3,-3 6,0" stroke-width="1.0" style="animation-delay:.58s"/>
          <path class="pano-bird-wing" d="M622,26 q2.6,-2.6 5.2,0 q2.6,-2.6 5.2,0" stroke-width="0.9" style="animation-delay:.84s"/>
        </g>
      </g>

      <!-- 远景双层阿尔卑斯雪峰群山（后层淡雾山脊 + 前层暖金日照雪峰） -->
      <polygon points="0,122 52,72 132,108 214,62 315,104 412,56 520,102 612,58 724,98 825,62 880,92 880,176 0,176" fill="url(#${pid}-mtn-far)" opacity="0.56"/>
      <polygon points="0,128 90,62 175,112 270,54 360,110 470,48 565,105 660,52 765,104 880,66 880,176 0,176" fill="url(#${pid}-mtn)" opacity="0.90"/>
      <!-- 雪峰日照迎光面（Wave 55 随 10 大周天象动态呼应雪顶天光色温） -->
      <polygon points="90,62 112,78 96,80 86,74 72,78" fill="${theme.snowLit}" opacity="0.76"/>
      <polygon points="270,54 294,72 276,73 262,67 250,71" fill="${theme.snowLit}" opacity="0.78"/>
      <polygon points="470,48 494,67 476,69 462,62 448,67" fill="${theme.snowLit}" opacity="0.84"/>
      <polygon points="660,52 684,70 666,71 652,65 639,70" fill="${theme.snowLit}" opacity="0.76"/>
      <!-- 山谷温暖晨雾带（空气透视层次） -->
      <rect x="0" y="72" width="880" height="62" fill="url(#${pid}-haze)"/>

      <!-- 中景翠绿山峦与银色山谷溪流 -->
      <path d="M0,128 Q160,90 340,117 T680,109 Q790,94 880,122 L880,176 L0,176 Z" fill="url(#${pid}-hill1)"/>
      <!-- 远坡苍翠针叶松林剪影 -->
      <g fill="${hillPal.pine}" opacity="0.78">
        <polygon points="22,132 29,112 36,132"/><polygon points="33,134 39,118 45,134"/>
        <polygon points="134,125 141,106 148,125"/><polygon points="234,120 241,102 248,120"/>
        <polygon points="530,116 537,100 544,116"/><polygon points="602,122 609,104 616,122"/>
        <polygon points="720,126 727,108 734,126"/><polygon points="832,130 840,110 848,130"/>
      </g>
      <!-- 近景城堡山丘 + 护城银溪 + 水面日光碎影 + 石砌阶梯长廊与拱桥御道 -->
      <path d="M0,148 Q220,106 440,112 T880,142 L880,176 L0,176 Z" fill="url(#${pid}-hill2)"/>
      <path d="M250,158 Q350,146 440,152 T635,156 Q710,162 760,176 L726,176 Q675,163 620,161 Q525,157 440,158 Q340,154 235,166 Z" fill="url(#${pid}-river)" opacity="0.78"/>
      <!-- 护城河与中央喷泉水镜柔和日光波纹反射线（双相位交错波光，pointer-events=none） -->
      <g class="pano-water-shimmer" fill="none" stroke-linecap="round" pointer-events="none">
        <path d="M274,158 q22,-2.2 44,0 M348,153 q18,-1.8 36,0 M496,155 q22,-2 44,0 M578,158 q24,-2 48,0 M668,166 q20,2 38,6" stroke="#fffbeb" stroke-width="1.2" opacity="0.74"/>
        <path d="M292,162 q16,-1.6 32,0 M518,160 q18,-1.4 36,0 M612,163 q16,1.2 32,3.4" stroke="#bae6fd" stroke-width="0.95" opacity="0.64"/>
      </g>
      <g class="pano-water-shimmer-b" fill="none" stroke-linecap="round" pointer-events="none">
        <path d="M256,161 q14,-1.4 28,0 M374,156 q16,-1.2 32,0 M468,154 q16,-1.4 32,0 M644,162 q18,1.5 34,4.2" stroke="#fef9c3" stroke-width="0.9" opacity="0.60"/>
        <circle cx="312" cy="157" r="0.95" fill="#fffbeb" stroke="none" opacity="0.82"/>
        <circle cx="546" cy="156" r="0.95" fill="#fffbeb" stroke="none" opacity="0.82"/>
        <circle cx="678" cy="167" r="0.9" fill="#e0f2fe" stroke="none" opacity="0.78"/>
      </g>
      <!-- 护城河中倒映的石砌长廊拱券与主城金尖微光波影（pointer-events=none） -->
      <g class="pano-promenade-refl" pointer-events="none">
        <g fill="#5b5040" opacity="0.34">
          <path d="M332,154 A5.2,4.4 0 0,0 342.4,154 Z"/><path d="M350,154 A5.2,4.4 0 0,0 360.4,154 Z"/>
          <path d="M368,154 A5.2,4.4 0 0,0 378.4,154 Z"/><path d="M386,154 A5.2,4.4 0 0,0 396.4,154 Z"/>
          <path d="M483.6,154 A5.2,4.4 0 0,0 494,154 Z"/><path d="M501.6,154 A5.2,4.4 0 0,0 512,154 Z"/>
          <path d="M519.6,154 A5.2,4.4 0 0,0 530,154 Z"/><path d="M537.6,154 A5.2,4.4 0 0,0 548,154 Z"/>
        </g>
        <g fill="none" stroke="#fef3c7" stroke-width="0.75" stroke-linecap="round" opacity="0.54">
          <path d="M333.5,155.2 Q337.2,157.8 340.9,155.2 M351.5,155.2 Q355.2,157.8 358.9,155.2 M369.5,155.2 Q373.2,157.8 376.9,155.2 M387.5,155.2 Q391.2,157.8 394.9,155.2"/>
          <path d="M485.1,155.2 Q488.8,157.8 492.5,155.2 M503.1,155.2 Q506.8,157.8 510.5,155.2 M521.1,155.2 Q524.8,157.8 528.5,155.2 M539.1,155.2 Q542.8,157.8 546.5,155.2"/>
        </g>
        <line x1="364.5" y1="156.5" x2="364.5" y2="161" stroke="${hasKeep ? '#fde047' : '#bae6fd'}" stroke-width="1.35" stroke-linecap="round" opacity="0.46"/>
        <line x1="515.5" y1="156.5" x2="515.5" y2="161" stroke="${hasKeep ? '#fde047' : '#bae6fd'}" stroke-width="1.35" stroke-linecap="round" opacity="0.46"/>
        ${hasCapitol ? '<line x1="440" y1="154.5" x2="440" y2="162" stroke="#fde047" stroke-width="1.6" stroke-linecap="round" opacity="0.52"/>' : ''}
      </g>
      <!-- 城堡日光石砌庭院步廊台基（铺石网格 + 鎏金栏杆压顶线 + 下沿石砌长廊拱券，连接主城与两侧翼殿） -->
      <path d="M312,152 L338,138 L542,138 L568,152 Z" fill="url(#${pid}-stone-shade)" stroke="#6b6254" stroke-width="1"/>
      <path d="M324,148 L342,140 L538,140 L556,148 Z" fill="#e6dcc7" opacity="0.46"/>
      <line x1="322" y1="145" x2="558" y2="145" stroke="#fff7df" stroke-width="1.05" opacity="0.58"/>
      <line x1="338" y1="138" x2="542" y2="138" stroke="#fde047" stroke-width="1.0" opacity="0.55"/>
      <g stroke="#8c7f6c" stroke-width="0.7" opacity="0.48">
        <line x1="366" y1="138" x2="358" y2="152"/><line x1="402" y1="138" x2="398" y2="152"/>
        <line x1="478" y1="138" x2="482" y2="152"/><line x1="514" y1="138" x2="522" y2="152"/>
      </g>
      <!-- 石砌长廊精致拱券墩柱（与护城河水影一一呼应） -->
      <g class="pano-promenade-arches" pointer-events="none">
        <g fill="#3a3025" stroke="#dfd3bc" stroke-width="0.65" opacity="0.82">
          <path d="M332,152 V149.2 A5.2,3.8 0 0,1 342.4,149.2 V152 Z"/><path d="M350,152 V149.2 A5.2,3.8 0 0,1 360.4,149.2 V152 Z"/>
          <path d="M368,152 V149.2 A5.2,3.8 0 0,1 378.4,149.2 V152 Z"/><path d="M386,152 V149.2 A5.2,3.8 0 0,1 396.4,149.2 V152 Z"/>
          <path d="M483.6,152 V149.2 A5.2,3.8 0 0,1 494,149.2 V152 Z"/><path d="M501.6,152 V149.2 A5.2,3.8 0 0,1 512,149.2 V152 Z"/>
          <path d="M519.6,152 V149.2 A5.2,3.8 0 0,1 530,149.2 V152 Z"/><path d="M537.6,152 V149.2 A5.2,3.8 0 0,1 548,149.2 V152 Z"/>
        </g>
      </g>
      <!-- 盘山石砌御道、双侧石柱栏杆与护城微喷泉水镜 -->
      <path d="M410,176 Q426,152 440,136 Q454,152 470,176 Z" fill="#cbb999" stroke="#7d6d53" stroke-width="1.15" opacity="0.92"/>
      <path d="M419,176 Q431,155 440,141 Q449,155 461,176 Z" fill="#efe4cc" opacity="0.35"/>
      <path d="M430,166 h20 M435,156 h10 M424,172 h32" stroke="#fff8e3" stroke-width="1.1" opacity="0.58"/>
      <ellipse cx="440" cy="153" rx="14" ry="2.2" fill="#93c5fd" opacity="0.38" pointer-events="none"/>
      <line x1="432" y1="153" x2="448" y2="153" stroke="#fffbeb" stroke-width="0.9" opacity="0.68" class="pano-water-shimmer" pointer-events="none"/>

      <!-- 1. 皇家马厩（左坡红瓦木棚、围栏干草堆、暖光马厩灯与飘扬骑兵三角旗） -->
      <g class="pano-node ${hasStables ? 'built' : 'ghost'}${activeCls('stables_town')}" data-pano-tab="${hasStables ? 'recruit' : 'build'}" data-pano-id="stables_town" ${nodeA11y(txt.stablesTitle)}>
        <ellipse cx="96" cy="151" rx="46" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <ellipse class="pano-hover-ring" cx="96" cy="151" rx="49" ry="7" fill="none" stroke="#fde047" stroke-width="1.4" stroke-dasharray="4 3"/>
        <rect x="64" y="122" width="64" height="28" rx="2" fill="#8b6337" stroke="#452b11" stroke-width="1.2"/>
        <rect x="112" y="122" width="16" height="28" fill="#6b4a26" opacity="0.55"/>
        <line x1="64" y1="132" x2="128" y2="132" stroke="#5c3a18" stroke-width="1"/>
        <polygon points="57,123 96,102 135,123" fill="#a43714" stroke="#451a03" stroke-width="1.2"/>
        <line x1="58" y1="123" x2="134" y2="123" stroke="#f5c542" stroke-width="1.2" opacity="0.72"/>
        <path d="M84,150 V135 A12,10 0 0,1 108,135 V150 Z" fill="#2c1908" stroke="#c89e68" stroke-width="0.9"/>
        ${hasStables ? `<ellipse cx="53" cy="148.5" rx="7.5" ry="4.2" fill="#eab308" stroke="#854d0e" stroke-width="0.65"/>
        <path d="M48,147.2 q5,-2.6 10,0 M49,149.2 q4,-1.5 8,0" fill="none" stroke="#fef08a" stroke-width="0.6" opacity="0.85"/>` : ''}
        <rect x="42" y="138" width="24" height="12" fill="none" stroke="#c89e68" stroke-width="1.6"/>
        <line x1="42" y1="144" x2="66" y2="144" stroke="#c89e68" stroke-width="1.1"/>
        ${hasStables ? `<circle class="pano-lantern-breath" style="animation-delay:.4s" cx="96" cy="128.5" r="7.2" fill="url(#${pid}-win-glow)" opacity="0.84" pointer-events="none"/>
        <circle cx="96" cy="128.5" r="1.8" fill="#fef08a" stroke="#92400e" stroke-width="0.45"/>
        <line x1="96" y1="102" x2="96" y2="87" stroke="#fde047" stroke-width="1.35"/>
        <g class="pano-flag pano-flag-wave" style="animation-delay:.25s">
          <polygon class="pano-royal-banner" points="96,87 112,91 96,95" fill="#2563eb" stroke="#fde047" stroke-width="0.55"/>
          <line x1="97" y1="88.5" x2="108.5" y2="91" stroke="#fffbeb" stroke-width="0.55" opacity="0.80"/>
        </g>
        <path d="M90,114 A6,6 0 1,1 102,114" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round" filter="url(#${pid}-glow)"/>` : ''}
        <text x="96" y="164" class="pano-lbl">${txt.stablesLbl}</text>
      </g>

      <!-- 2. 英雄酒馆（左前都铎木构暖窗、石砌壁炉烟囱、坡顶阁楼窗、鎏金酒杯挂牌与橡木酒桶） -->
      <g class="pano-node ${hasTavern ? 'built' : 'ghost'}${activeCls('tavern')}" data-pano-tab="tavern" data-pano-id="tavern" ${nodeA11y(txt.tavernTitle)}>
        <ellipse cx="193" cy="151" rx="42" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <ellipse class="pano-hover-ring" cx="193" cy="151" rx="45" ry="7" fill="none" stroke="#fde047" stroke-width="1.4" stroke-dasharray="4 3"/>
        ${hasTavern ? `<rect x="213" y="85" width="9" height="20" rx="0.8" fill="#8b7d6b" stroke="#44403c" stroke-width="1"/>
        <rect x="211.5" y="83.5" width="12" height="2.6" rx="0.6" fill="#57534e" stroke="#292524" stroke-width="0.7"/>
        <g class="pano-smoke" pointer-events="none">
          <circle cx="218" cy="78" r="3.4" fill="#f5f5f4" fill-opacity="0.46"/>
          <circle cx="222" cy="71" r="4.8" fill="#e7e5e4" fill-opacity="0.30"/>
        </g>` : ''}
        <rect x="160" y="114" width="66" height="36" fill="#dfd0b2" stroke="#5c4326" stroke-width="1.4"/>
        <rect x="210" y="114" width="16" height="36" fill="#b9a585" opacity="0.5"/>
        <line x1="160" y1="130" x2="226" y2="130" stroke="#5c4326" stroke-width="2"/>
        <line x1="182" y1="114" x2="182" y2="150" stroke="#5c4326" stroke-width="1.6"/>
        <line x1="204" y1="114" x2="204" y2="150" stroke="#5c4326" stroke-width="1.6"/>
        <g stroke="#5c4326" stroke-width="1.05" opacity="0.72" pointer-events="none">
          <line x1="161" y1="131" x2="181" y2="149"/><line x1="181" y1="131" x2="161" y2="149"/>
          <line x1="205" y1="131" x2="225" y2="149"/><line x1="225" y1="131" x2="205" y2="149"/>
        </g>
        <polygon points="151,115 193,89 235,115" fill="#991b1b" stroke="#450a0a" stroke-width="1.3"/>
        <line x1="153" y1="115" x2="233" y2="115" stroke="#f5c542" stroke-width="1" opacity="0.55"/>
        ${hasTavern ? `<polygon points="184,108 193,97.5 202,108" fill="#7f1d1d" stroke="#450a0a" stroke-width="0.9"/>
        <rect x="188.5" y="103" width="9" height="6.5" rx="0.8" fill="#fde68a" stroke="#78350f" stroke-width="0.6"/>
        <path d="M193,103.3 V109.2 M188.8,106.2 H197.2" stroke="#78350f" stroke-width="0.5" pointer-events="none"/>
        <circle class="pano-lantern-breath" cx="172.5" cy="124" r="10.5" fill="url(#${pid}-win-glow)" opacity="0.88" pointer-events="none"/>
        <circle class="pano-lantern-breath" style="animation-delay:.9s" cx="213.5" cy="124" r="10.5" fill="url(#${pid}-win-glow)" opacity="0.88" pointer-events="none"/>` : ''}
        <rect x="168" y="120" width="9" height="8" rx="1" fill="#fde047" stroke="#78350f" stroke-width="0.55"/>
        <rect x="209" y="120" width="9" height="8" rx="1" fill="#fde047" stroke="#78350f" stroke-width="0.55"/>
        <g class="pano-mullions" stroke="#78350f" stroke-width="0.6" opacity="0.76" pointer-events="none">
          <path d="M172.5,120.3 V127.7 M168.3,124 H176.7 M213.5,120.3 V127.7 M209.3,124 H217.7"/>
        </g>
        <rect x="188" y="135" width="10" height="15" rx="1" fill="#451a03" stroke="#a68a52" stroke-width="0.9"/>
        ${hasTavern ? `<ellipse cx="209.5" cy="146.2" rx="4.2" ry="4.4" fill="#92400e" stroke="#451a03" stroke-width="0.75"/>
        <line x1="205.6" y1="144.6" x2="213.4" y2="144.6" stroke="#d6d3d1" stroke-width="0.65"/>
        <line x1="205.6" y1="147.8" x2="213.4" y2="147.8" stroke="#d6d3d1" stroke-width="0.65"/>
        <circle class="pano-lantern-breath" style="animation-delay:1.4s" cx="150.5" cy="130.5" r="8.0" fill="url(#${pid}-win-glow)" pointer-events="none"/>
        <line x1="160" y1="125" x2="146" y2="125" stroke="#fde047" stroke-width="1.35"/>
        <rect x="147.5" y="126.5" width="7.2" height="7.6" rx="1.1" fill="#f59e0b" stroke="#fef08a" stroke-width="0.65"/>
        <path d="M148.6,127.4 h5.0 v1.4 h-5.0 Z" fill="#fffbeb"/>
        <path d="M154.7,128.4 h1.6 a1.4,1.8 0 0,1 0,3.6 h-1.6" fill="none" stroke="#fef08a" stroke-width="0.75"/>` : ''}
        <text x="193" y="164" class="pano-lbl">${txt.tavernLbl}</text>
      </g>

      <!-- 3. 皇家兵营（左侧城垣下 · 配皇家纹章旗帜、兵器架与光照层次） -->
      <g class="pano-node built${activeCls('barracks')}" data-pano-tab="recruit" data-pano-id="barracks" ${nodeA11y(txt.barracksTitle)}>
        <ellipse cx="296" cy="147" rx="46" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <ellipse class="pano-hover-ring" cx="296" cy="147" rx="49" ry="7" fill="none" stroke="#fde047" stroke-width="1.4" stroke-dasharray="4 3"/>
        <g stroke="#cbd5e1" stroke-width="0.95" stroke-linecap="round" pointer-events="none">
          <line x1="246" y1="146" x2="255" y2="128"/><line x1="255" y1="146" x2="246" y2="128"/>
          <polygon points="255,125 256.8,129 253.4,128.4" fill="#f8fafc" stroke="none"/>
          <polygon points="246,125 247.6,128.4 244.2,129" fill="#f8fafc" stroke="none"/>
          <line x1="244" y1="139" x2="257" y2="139" stroke="#78350f" stroke-width="1.4"/>
        </g>
        <rect x="258" y="106" width="76" height="40" fill="url(#${pid}-stone)" stroke="#6b6254" stroke-width="1.3"/>
        <line x1="258" y1="118" x2="334" y2="118" stroke="${hasBarracks ? '#f5c542' : '#9c927f'}" stroke-width="1.3"/>
        <polygon points="251,107 296,84 341,107" fill="${hasBarracks ? `url(#${pid}-roof-gold)` : `url(#${pid}-roof-blue)`}" stroke="#27272a" stroke-width="1.2"/>
        <polygon class="pano-roof-sheen" points="254,106 296,85.5 289,106" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>
        ${hasBarracks ? '<line x1="253" y1="106" x2="339" y2="106" stroke="#fff099" stroke-width="1.6"/>' : ''}
        <!-- 兵营左右皇家垂幡 -->
        <rect class="${hasBarracks ? 'pano-royal-banner-elite' : 'pano-royal-banner'}" x="266" y="121" width="9" height="17" fill="${hasBarracks ? '#b91c1c' : '#1d4ed8'}" stroke="#f5c542" stroke-width="0.7"/>
        <rect class="${hasBarracks ? 'pano-royal-banner-elite' : 'pano-royal-banner'}" x="317" y="121" width="9" height="17" fill="${hasBarracks ? '#b91c1c' : '#1d4ed8'}" stroke="#f5c542" stroke-width="0.7"/>
        <path d="M286,146 V126 A10,9 0 0,1 306,126 V146 Z" fill="#1e293b" stroke="${hasBarracks ? '#f5c542' : '#94a3b8'}" stroke-width="1.1"/>
        ${hasBarracks ? '<path d="M292,110 h8 v5 l-4,3 l-4,-3 Z" fill="#fde047" stroke="#92400e" stroke-width="0.65"/>' : ''}
        <line x1="296" y1="84" x2="296" y2="63" stroke="#fde047" stroke-width="1.8"/>
        <g class="pano-flag pano-flag-wave">
          <polygon class="${hasBarracks ? 'pano-royal-banner-gold' : 'pano-royal-banner'}" points="296,63 317,68.5 296,74" fill="${hasBarracks ? '#fbbf24' : '#3b82f6'}" stroke="${hasBarracks ? '#92400e' : '#1e3a8a'}" stroke-width="0.45"/>
          <line x1="297" y1="64.6" x2="313.5" y2="68.5" stroke="#fffbeb" stroke-width="0.65" opacity="0.78"/>
        </g>
        <text x="296" y="162" class="pano-lbl">${txt.barracksLbl}</text>
      </g>

      <!-- 4. 中央宏伟主城堡 + 议会大厅/皇家皇宫 + 内城/巨城进化（哥特拱门 + 皇家蓝金挂毯 + 鎏金穹顶棱肋） -->
      <g class="pano-node built${activeCls('citadel')}" data-pano-tab="build" data-pano-id="citadel" ${nodeA11y(txt.citadelTitle)}>
        <ellipse cx="440" cy="145" rx="100" ry="8.5" fill="#0d1b0e" opacity="0.40"/>
        <ellipse class="pano-hover-ring" cx="440" cy="145" rx="104" ry="10.5" fill="none" stroke="#fde047" stroke-width="1.6" stroke-dasharray="5 3.5"/>
        <!-- 外城墙基底与块石刻线 -->
        <rect x="356" y="96" width="168" height="48" fill="url(#${pid}-stone)" stroke="#6b6254" stroke-width="1.5"/>
        <line x1="356" y1="112" x2="524" y2="112" stroke="#7d7262" stroke-width="0.6" opacity="0.55"/>
        <line x1="356" y1="128" x2="524" y2="128" stroke="#7d7262" stroke-width="0.6" opacity="0.55"/>
        <!-- 鎏金腰线 -->
        <line x1="356" y1="100" x2="524" y2="100" stroke="${hasKeep || hasCapitol ? '#fde047' : hasCitadel ? '#e5c158' : '#b8ad98'}" stroke-width="${hasKeep || hasCapitol ? '2.1' : '1.2'}"/>
        <!-- 城墙垛口 -->
        <g fill="#e4dccb" stroke="${hasKeep ? '#d9a430' : '#6b6254'}" stroke-width="0.9">
          <rect x="358" y="88" width="14" height="8"/><rect x="380" y="88" width="14" height="8"/>
          <rect x="402" y="88" width="14" height="8"/><rect x="464" y="88" width="14" height="8"/>
          <rect x="486" y="88" width="14" height="8"/><rect x="508" y="88" width="14" height="8"/>
        </g>
        <!-- 外城双侧皇家蓝金垂挂挂毯 -->
        <path class="pano-royal-banner" d="M388,104 h13 v24 l-6.5,5 l-6.5,-5 Z" fill="${isDreadTheme ? '#991b1b' : '#1d4ed8'}" stroke="#f5c542" stroke-width="0.9"/>
        <path class="pano-royal-banner" d="M479,104 h13 v24 l-6.5,5 l-6.5,-5 Z" fill="${isDreadTheme ? '#991b1b' : '#1d4ed8'}" stroke="#f5c542" stroke-width="0.9"/>
        <!-- 中央主楼（议会大厅/皇宫升级） -->
        <rect x="400" y="${hasCapitol ? 56 : hasHall ? 66 : 74}" width="80" height="${hasCapitol ? 68 : hasHall ? 58 : 50}" fill="url(#${pid}-stone)" stroke="${hasCapitol ? '#b45309' : '#5c5346'}" stroke-width="1.4"/>
        ${hasCapitol
          ? `<path d="M400,56 Q440,23 480,56 Z" fill="url(#${pid}-roof-gold)" stroke="#92400e" stroke-width="1.5"/>
             <path d="M412,56 Q427,32 440,36 M440,56 V36 M468,56 Q453,32 440,36" fill="none" stroke="#fff7c2" stroke-width="1.15" opacity="0.86"/>
             <rect x="434.5" y="32.5" width="11" height="5.5" rx="1.4" fill="url(#${pid}-gold-sheen)" stroke="#92400e" stroke-width="0.85"/>
             <line x1="400" y1="57" x2="480" y2="57" stroke="#fef08a" stroke-width="2.2"/>
             <line x1="440" y1="33" x2="440" y2="20" stroke="#fef08a" stroke-width="2.4" filter="url(#${pid}-glow)"/>
             <g class="pano-flag pano-flag-wave" style="animation-delay:.35s">
               <polygon class="pano-royal-banner" points="440,20 459,25 440,30" fill="${isDreadTheme ? '#dc2626' : '#2563eb'}" stroke="#fde047" stroke-width="0.65"/>
               <line x1="441" y1="21.8" x2="455.5" y2="25" stroke="#fffbeb" stroke-width="0.65" opacity="0.82"/>
             </g>
             <circle cx="440" cy="20" r="3.4" fill="#fffbeb" stroke="#f59e0b" stroke-width="1" filter="url(#${pid}-glow)"/>
             <circle class="pano-lantern-breath" style="animation-delay:.7s" cx="440" cy="70" r="10.5" fill="url(#${pid}-win-glow)" opacity="0.72" pointer-events="none"/>
             <circle cx="440" cy="70" r="6.5" fill="#fde68a" stroke="#b45309" stroke-width="1.2"/>
             <g class="pano-mullions" fill="none" stroke="#92400e" stroke-width="0.6" opacity="0.82" pointer-events="none">
               <path d="M440,63.9 V76.1 M433.9,70 H446.1 M435.7,65.7 L444.3,74.3 M444.3,65.7 L435.7,74.3"/>
               <circle cx="440" cy="70" r="2.9" stroke="#b45309" stroke-width="0.55"/>
               <circle cx="440" cy="70" r="1.2" fill="#fffbeb" stroke="none"/>
             </g>`
          : `<polygon points="394,${hasHall ? 66 : 74} 440,${hasHall ? 35 : 46} 486,${hasHall ? 66 : 74}" fill="url(#${pid}-roof-blue)" stroke="#172554" stroke-width="1.4"/>
             <polygon class="pano-roof-sheen" points="398,${hasHall ? 65 : 73} 440,${hasHall ? 37 : 48} 431,${hasHall ? 65 : 73}" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>
             <line x1="396" y1="${hasHall ? 66 : 74}" x2="484" y2="${hasHall ? 66 : 74}" stroke="${hasHall ? '#fde047' : '#93c5fd'}" stroke-width="1.4"/>
             <line x1="440" y1="${hasHall ? 35 : 46}" x2="440" y2="${hasHall ? 22 : 33}" stroke="#fde047" stroke-width="1.5"/>
             <g class="pano-flag pano-flag-wave" style="animation-delay:.35s">
               <polygon class="pano-royal-banner" points="440,${hasHall ? 22 : 33} 455,${hasHall ? 26 : 37} 440,${hasHall ? 30 : 41}" fill="#2563eb" stroke="#93c5fd" stroke-width="0.45"/>
               <line x1="441" y1="${hasHall ? 23.4 : 34.4}" x2="452" y2="${hasHall ? 26 : 37}" stroke="#e0f2fe" stroke-width="0.6" opacity="0.78"/>
             </g>
             <circle cx="440" cy="${hasHall ? 35 : 46}" r="2.6" fill="#fde047"/>`}
        <!-- 城堡暖光呼吸窗晕、哥特拱窗精雕窗棂与鎏金拱门 -->
        <circle class="pano-lantern-breath" style="animation-delay:.35s" cx="419" cy="91" r="11.5" fill="url(#${pid}-win-glow)" opacity="0.78" pointer-events="none"/>
        <circle class="pano-lantern-breath" style="animation-delay:1.25s" cx="461" cy="91" r="11.5" fill="url(#${pid}-win-glow)" opacity="0.78" pointer-events="none"/>
        <rect x="414" y="84" width="10" height="14" rx="5" fill="#fde68a" stroke="#b45309" stroke-width="0.75"/>
        <rect x="456" y="84" width="10" height="14" rx="5" fill="#fde68a" stroke="#b45309" stroke-width="0.75"/>
        <g class="pano-mullions" fill="none" stroke="#92400e" stroke-width="0.62" opacity="0.80" pointer-events="none">
          <path d="M419,84.4 V97.6 M414.4,91.2 H423.6 M415.7,89.2 Q419,85.2 422.3,89.2"/>
          <path d="M461,84.4 V97.6 M456.4,91.2 H465.6 M457.7,89.2 Q461,85.2 464.3,89.2"/>
          <line x1="413" y1="98.3" x2="425" y2="98.3" stroke="#78716c" stroke-width="0.85"/>
          <line x1="455" y1="98.3" x2="467" y2="98.3" stroke="#78716c" stroke-width="0.85"/>
        </g>
        <path d="M425,144 V116 A15,14 0 0,1 455,116 V144 Z" fill="#2c1d0f" stroke="url(#${pid}-gold-sheen)" stroke-width="1.9"/>
        <line x1="434" y1="114" x2="434" y2="144" stroke="#78716c" stroke-width="0.9" opacity="0.75"/>
        <line x1="440" y1="111" x2="440" y2="144" stroke="#78716c" stroke-width="0.9" opacity="0.75"/>
        <line x1="446" y1="114" x2="446" y2="144" stroke="#78716c" stroke-width="0.9" opacity="0.75"/>
        <line x1="426.5" y1="124" x2="453.5" y2="124" stroke="#78716c" stroke-width="0.75" opacity="0.68"/>
        <line x1="426.5" y1="134" x2="453.5" y2="134" stroke="#78716c" stroke-width="0.75" opacity="0.68"/>
        <polygon points="440,104 445,110 440,115 435,110" fill="#fde047" stroke="#92400e" stroke-width="0.6"/>
        <!-- 门楼双侧跃动火把暖晕 + 城垣垛口守卫火炬光环 -->
        <g class="pano-gatehouse-torches" pointer-events="none">
          <circle class="pano-torch-halo" cx="417" cy="123" r="10.5" fill="url(#${pid}-torch-glow)"/>
          <circle class="pano-torch-halo" cx="463" cy="123" r="10.5" fill="url(#${pid}-torch-glow)" style="animation-delay:.45s"/>
          <circle class="pano-torch-halo" cx="373" cy="91" r="8.5" fill="url(#${pid}-torch-glow)" style="animation-delay:.25s"/>
          <circle class="pano-torch-halo" cx="507" cy="91" r="8.5" fill="url(#${pid}-torch-glow)" style="animation-delay:.72s"/>
          <rect x="415.8" y="124" width="2.4" height="6.5" rx="0.8" fill="#57534e"/>
          <rect x="461.8" y="124" width="2.4" height="6.5" rx="0.8" fill="#57534e"/>
          <rect x="372" y="92" width="2.0" height="5.0" rx="0.6" fill="#57534e"/>
          <rect x="506" y="92" width="2.0" height="5.0" rx="0.6" fill="#57534e"/>
          <path class="pano-torch-flame" d="M417,118 q2.6,3.2 0,6.2 q-2.6,-3 0,-6.2 Z" fill="#fb923c"/>
          <circle class="pano-torch-flame" cx="417" cy="122.4" r="1.4" fill="#fef08a"/>
          <path class="pano-torch-flame" d="M463,118 q2.6,3.2 0,6.2 q-2.6,-3 0,-6.2 Z" fill="#fb923c" style="animation-delay:.38s"/>
          <circle class="pano-torch-flame" cx="463" cy="122.4" r="1.4" fill="#fef08a" style="animation-delay:.38s"/>
          <path class="pano-torch-flame" d="M373,87 q2.2,2.8 0,5.2 q-2.2,-2.4 0,-5.2 Z" fill="#fb923c" style="animation-delay:.2s"/>
          <circle class="pano-torch-flame" cx="373" cy="90.8" r="1.15" fill="#fef08a" style="animation-delay:.2s"/>
          <path class="pano-torch-flame" d="M507,87 q2.2,2.8 0,5.2 q-2.2,-2.4 0,-5.2 Z" fill="#fb923c" style="animation-delay:.62s"/>
          <circle class="pano-torch-flame" cx="507" cy="90.8" r="1.15" fill="#fef08a" style="animation-delay:.62s"/>
        </g>
        <!-- 内城/巨城双侧高塔（鎏金屋檐 + 皇家飘旗 + 悬塔小窗） -->
        ${hasCitadel ? `
          <rect x="351" y="${hasKeep ? 44 : 58}" width="27" height="${hasKeep ? 100 : 86}" fill="url(#${pid}-stone)" stroke="${hasKeep ? '#a16207' : '#5c5346'}" stroke-width="1.3"/>
          <line x1="351" y1="${hasKeep ? 47 : 61}" x2="378" y2="${hasKeep ? 47 : 61}" stroke="#fde047" stroke-width="1.6"/>
          <rect x="361" y="${hasKeep ? 64 : 78}" width="7" height="12" rx="3.5" fill="#fde68a" stroke="#92400e" stroke-width="0.65"/>
          <g class="pano-mullions" fill="none" stroke="#92400e" stroke-width="0.55" opacity="0.78" pointer-events="none">
            <path d="M364.5,${hasKeep ? 64.4 : 78.4} v11.2 M361.4,${hasKeep ? 70 : 84} h6.2"/>
            <line x1="360" y1="${hasKeep ? 76.4 : 90.4}" x2="369" y2="${hasKeep ? 76.4 : 90.4}" stroke="#78716c" stroke-width="0.75"/>
          </g>
          <polygon points="346,${hasKeep ? 44 : 58} 364.5,${hasKeep ? 20 : 36} 383,${hasKeep ? 44 : 58}" fill="${hasKeep ? `url(#${pid}-roof-gold)` : `url(#${pid}-roof-blue)`}" stroke="${hasKeep ? '#92400e' : '#172554'}" stroke-width="1.1"/>
          <polygon class="pano-roof-sheen" points="349,${hasKeep ? 43 : 57} 364.5,${hasKeep ? 22 : 38} 362,${hasKeep ? 43 : 57}" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>
          <line x1="364.5" y1="${hasKeep ? 29 : 45}" x2="364.5" y2="${hasKeep ? 18.5 : 34.5}" stroke="#fef08a" stroke-width="1.3"/>
          <circle cx="364.5" cy="${hasKeep ? 19 : 35}" r="2.4" fill="#fef08a"/>
          <rect x="502" y="${hasKeep ? 44 : 58}" width="27" height="${hasKeep ? 100 : 86}" fill="url(#${pid}-stone)" stroke="${hasKeep ? '#a16207' : '#5c5346'}" stroke-width="1.3"/>
          <line x1="502" y1="${hasKeep ? 47 : 61}" x2="529" y2="${hasKeep ? 47 : 61}" stroke="#fde047" stroke-width="1.6"/>
          <rect x="512" y="${hasKeep ? 64 : 78}" width="7" height="12" rx="3.5" fill="#fde68a" stroke="#92400e" stroke-width="0.65"/>
          <g class="pano-mullions" fill="none" stroke="#92400e" stroke-width="0.55" opacity="0.78" pointer-events="none">
            <path d="M515.5,${hasKeep ? 64.4 : 78.4} v11.2 M512.4,${hasKeep ? 70 : 84} h6.2"/>
            <line x1="511" y1="${hasKeep ? 76.4 : 90.4}" x2="520" y2="${hasKeep ? 76.4 : 90.4}" stroke="#78716c" stroke-width="0.75"/>
          </g>
          <polygon points="497,${hasKeep ? 44 : 58} 515.5,${hasKeep ? 20 : 36} 534,${hasKeep ? 44 : 58}" fill="${hasKeep ? `url(#${pid}-roof-gold)` : `url(#${pid}-roof-blue)`}" stroke="${hasKeep ? '#92400e' : '#172554'}" stroke-width="1.1"/>
          <polygon class="pano-roof-sheen" points="500,${hasKeep ? 43 : 57} 515.5,${hasKeep ? 22 : 38} 513,${hasKeep ? 43 : 57}" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>
          <line x1="515.5" y1="${hasKeep ? 29 : 45}" x2="515.5" y2="${hasKeep ? 18.5 : 34.5}" stroke="#fef08a" stroke-width="1.3"/>
          <circle cx="515.5" cy="${hasKeep ? 19 : 35}" r="2.4" fill="#fef08a"/>
          <g class="pano-flag pano-flag-wave" style="animation-delay:.7s">
            <polygon points="364.5,${hasKeep ? 20 : 36} 381.5,${hasKeep ? 24 : 40} 364.5,${hasKeep ? 28 : 44}" fill="#fbbf24" stroke="#92400e" stroke-width="0.45"/>
            <line x1="365.5" y1="${hasKeep ? 21.4 : 37.4}" x2="378" y2="${hasKeep ? 24 : 40}" stroke="#fffbeb" stroke-width="0.6" opacity="0.82"/>
          </g>
          <g class="pano-flag pano-flag-wave" style="animation-delay:1.15s">
            <polygon points="515.5,${hasKeep ? 20 : 36} 532.5,${hasKeep ? 24 : 40} 515.5,${hasKeep ? 28 : 44}" fill="#fbbf24" stroke="#92400e" stroke-width="0.45"/>
            <line x1="516.5" y1="${hasKeep ? 21.4 : 37.4}" x2="529" y2="${hasKeep ? 24 : 40}" stroke="#fffbeb" stroke-width="0.6" opacity="0.82"/>
          </g>
        ` : `
          <rect x="355" y="72" width="22" height="72" fill="url(#${pid}-stone)" stroke="#5c5346" stroke-width="1.2"/>
          <rect x="363" y="88" width="6" height="10" rx="3" fill="#fde68a" stroke="#92400e" stroke-width="0.55"/>
          <g class="pano-mullions" fill="none" stroke="#92400e" stroke-width="0.5" opacity="0.74" pointer-events="none">
            <path d="M366,88.4 v9.2 M363.4,93 h5.2"/>
          </g>
          <polygon points="351,72 366,53 381,72" fill="url(#${pid}-roof-blue)"/>
          <polygon class="pano-roof-sheen" points="353,71 366,54.5 363.5,71" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>
          <circle cx="366" cy="52" r="2" fill="#fde047"/>
          <rect x="503" y="72" width="22" height="72" fill="url(#${pid}-stone)" stroke="#5c5346" stroke-width="1.2"/>
          <rect x="511" y="88" width="6" height="10" rx="3" fill="#fde68a" stroke="#92400e" stroke-width="0.55"/>
          <g class="pano-mullions" fill="none" stroke="#92400e" stroke-width="0.5" opacity="0.74" pointer-events="none">
            <path d="M514,88.4 v9.2 M511.4,93 h5.2"/>
          </g>
          <polygon points="499,72 514,53 529,72" fill="url(#${pid}-roof-blue)"/>
          <polygon class="pano-roof-sheen" points="501,71 514,54.5 511.5,71" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>
          <circle cx="514" cy="52" r="2" fill="#fde047"/>
        `}
        <text x="440" y="162" class="pano-lbl">${txt.citadelLbl}</text>
      </g>

      <!-- 5. 魔法塔（右侧山崖蓝宝石水晶尖塔 · I / II / III 三阶星界观测台进化） -->
      <g class="pano-node ${hasMage1 ? 'built' : 'ghost'}${activeCls('mage_guild_2')}" data-pano-tab="build" data-pano-id="mage_guild_2" ${nodeA11y(txt.mageTitle)}>
        <ellipse cx="574" cy="147" rx="${hasMage3 ? 31 : 25}" ry="4.6" fill="#0d1b0e" opacity="0.38"/>
        <ellipse class="pano-hover-ring" cx="574" cy="147" rx="${hasMage3 ? 34 : 29}" ry="6.2" fill="none" stroke="#7dd3fc" stroke-width="1.4" stroke-dasharray="4 3"/>
        ${hasMage3 ? `
        <rect x="548" y="88" width="11" height="58" fill="url(#${pid}-stone)" stroke="#312e81" stroke-width="1.05"/>
        <polygon points="545.5,88 553.5,69 561.5,88" fill="url(#${pid}-roof-sapphire)" stroke="#bae6fd" stroke-width="0.85"/>
        <circle cx="553.5" cy="67" r="2.6" fill="url(#${pid}-sapphire-orb)" stroke="#fff" stroke-width="0.65" filter="url(#${pid}-glow)"/>
        <rect x="589" y="88" width="11" height="58" fill="url(#${pid}-stone)" stroke="#312e81" stroke-width="1.05"/>
        <polygon points="586.5,88 594.5,69 602.5,88" fill="url(#${pid}-roof-sapphire)" stroke="#bae6fd" stroke-width="0.85"/>
        <circle cx="594.5" cy="67" r="2.6" fill="url(#${pid}-sapphire-orb)" stroke="#fff" stroke-width="0.65" filter="url(#${pid}-glow)"/>` : ''}
        <rect x="558" y="${hasMage3 ? 54 : hasMage2 ? 64 : 72}" width="32" height="${hasMage3 ? 92 : hasMage2 ? 82 : 74}" fill="url(#${pid}-stone)" stroke="#4c1d95" stroke-width="1.3"/>
        <line x1="558" y1="${hasMage3 ? 58 : hasMage2 ? 68 : 76}" x2="590" y2="${hasMage3 ? 58 : hasMage2 ? 68 : 76}" stroke="${hasMage3 ? '#fde047' : '#bae6fd'}" stroke-width="1.5"/>
        <polygon points="549,${hasMage3 ? 54 : hasMage2 ? 64 : 72} 574,${hasMage3 ? 25 : hasMage2 ? 36 : 46} 599,${hasMage3 ? 54 : hasMage2 ? 64 : 72}" fill="${hasMage3 ? `url(#${pid}-roof-purple)` : `url(#${pid}-roof-sapphire)`}" stroke="${hasMage3 ? '#fde047' : '#bae6fd'}" stroke-width="1.1"/>
        ${hasMage1 ? `<polygon class="pano-roof-sheen" points="552,${hasMage3 ? 53 : hasMage2 ? 63 : 71} 574,${hasMage3 ? 27.5 : hasMage2 ? 38.5 : 48} 570,${hasMage3 ? 53 : hasMage2 ? 63 : 71}" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>` : ''}
        ${hasMage3 ? '<ellipse cx="574" cy="23" rx="16.5" ry="5.6" fill="none" stroke="#38bdf8" stroke-width="1.05" opacity="0.82"/><ellipse cx="574" cy="23" rx="12.5" ry="4.2" fill="none" stroke="#fde047" stroke-width="1.2" opacity="0.92"/><ellipse cx="574" cy="23" rx="8.2" ry="2.8" fill="none" stroke="#f0abfc" stroke-width="0.9" opacity="0.86"/>'
          : hasMage2 ? '<ellipse cx="574" cy="34" rx="12.2" ry="4.0" fill="none" stroke="#38bdf8" stroke-width="1.0" opacity="0.82"/><ellipse cx="574" cy="34" rx="8.8" ry="2.9" fill="none" stroke="#fde047" stroke-width="1.1" opacity="0.88"/>'
          : hasMage1 ? '<ellipse cx="574" cy="43" rx="9.2" ry="3.0" fill="none" stroke="#fde047" stroke-width="1.0" opacity="0.84"/>' : ''}
        ${hasMage1 ? `<circle cx="574" cy="${hasMage3 ? 23 : hasMage2 ? 34 : 43}" r="${hasMage3 ? 11.5 : hasMage2 ? 9.0 : 7.0}" fill="${hasMage3 ? '#38bdf8' : '#7dd3fc'}" opacity="0.34"/>` : ''}
        <circle cx="574" cy="${hasMage3 ? 23 : hasMage2 ? 34 : 43}" r="${hasMage3 ? 5.9 : hasMage2 ? 4.8 : 3.9}" fill="url(#${pid}-sapphire-orb)" stroke="#ffffff" stroke-width="1" class="${hasMage1 ? 'pano-orb-glow' : ''}" filter="url(#${pid}-glow)"/>
        ${hasMage1 ? `<circle class="pano-lantern-breath" style="animation-delay:.6s" cx="574" cy="94" r="10.5" fill="url(#${pid}-win-glow)" opacity="0.62" pointer-events="none"/>` : ''}
        <rect x="569" y="86" width="10" height="16" rx="5" fill="${hasMage3 ? '#bae6fd' : '#d8b4fe'}" stroke="#312e81" stroke-width="0.85"/>
        <g class="pano-mullions" fill="none" stroke="#312e81" stroke-width="0.6" opacity="0.82" pointer-events="none">
          <path d="M574,86.5 V101.5 M569.5,94.2 H578.5 M570.8,91.6 Q574,87.6 577.2,91.6"/>
          <line x1="568" y1="102.4" x2="580" y2="102.4" stroke="#4c1d95" stroke-width="0.8"/>
        </g>
        <text x="574" y="162" class="pano-lbl">${txt.mageLbl}</text>
      </g>

      <!-- 6. 王国市场（右中彩帐商行 + 金币货摊） -->
      <g class="pano-node ${hasMarket ? 'built' : 'ghost'}${activeCls('marketplace')}" data-pano-tab="market" data-pano-id="marketplace" ${nodeA11y(txt.marketTitle)}>
        <ellipse cx="672" cy="149" rx="46" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <ellipse class="pano-hover-ring" cx="672" cy="149" rx="49" ry="7" fill="none" stroke="#fde047" stroke-width="1.4" stroke-dasharray="4 3"/>
        <rect x="634" y="120" width="76" height="28" fill="#efe3c8" stroke="#78350f" stroke-width="1.2"/>
        <polygon points="627,121 672,96 717,121" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
        <path d="M645,120 L654,105 L663,120 M681,120 L690,105 L699,120" fill="#fef3c7" opacity="0.90"/>
        <line x1="628" y1="121" x2="716" y2="121" stroke="#fde047" stroke-width="1.3"/>
        <line x1="672" y1="96" x2="672" y2="84" stroke="#fde047" stroke-width="1.3"/>
        <g class="pano-flag${hasMarket ? ' pano-flag-wave' : ''}" style="animation-delay:1.55s">
          <polygon points="672,84 686,88 672,92" fill="#f59e0b" stroke="#92400e" stroke-width="0.45"/>
          <line x1="673" y1="85.4" x2="683" y2="88" stroke="#fef3c7" stroke-width="0.55" opacity="0.80"/>
        </g>
        ${hasMarket ? `<circle class="pano-lantern-breath" style="animation-delay:.5s" cx="640" cy="124" r="7.2" fill="url(#${pid}-win-glow)" pointer-events="none"/><circle class="pano-lantern-breath" style="animation-delay:1.6s" cx="704" cy="124" r="7.2" fill="url(#${pid}-win-glow)" pointer-events="none"/><circle cx="640" cy="124" r="1.7" fill="#fef08a" stroke="#b45309" stroke-width="0.45" pointer-events="none"/><circle cx="704" cy="124" r="1.7" fill="#fef08a" stroke="#b45309" stroke-width="0.45" pointer-events="none"/>` : ''}
        <circle cx="655" cy="138" r="5.5" fill="url(#${pid}-gold-sheen)" stroke="#92400e" stroke-width="0.7"/>
        <circle cx="688" cy="138" r="5.5" fill="url(#${pid}-gold-sheen)" stroke="#92400e" stroke-width="0.7"/>
        <text x="672" y="164" class="pano-lbl">${txt.marketLbl}</text>
      </g>

      <!-- 7. 皇家铁匠铺（最右熔炉动态搏动暖光 + 锻砧炙剑 + 跃动锻火星屑 + 石烟囱袅袅青烟与跃升金火星） -->
      <g class="pano-node ${hasSmith ? 'built' : 'ghost'}${activeCls('blacksmith')}" data-pano-tab="market" data-pano-id="blacksmith" ${nodeA11y(txt.smithTitle)}>
        <ellipse cx="781" cy="151" rx="42" ry="5.5" fill="#0d1b0e" opacity="0.40"/>
        <ellipse class="pano-hover-ring" cx="781" cy="151" rx="45" ry="7" fill="none" stroke="#fbbf24" stroke-width="1.4" stroke-dasharray="4 3"/>
        <rect x="748" y="114" width="66" height="36" fill="#6b635b" stroke="#292524" stroke-width="1.4"/>
        <rect x="794" y="84" width="14" height="32" fill="#57534e" stroke="#292524" stroke-width="1.2"/>
        <polygon points="741,115 781,94 821,115" fill="#3f3f46" stroke="#18181b" stroke-width="1.3"/>
        ${hasSmith ? `<polygon class="pano-roof-sheen" points="745,114 781,95.5 774,114" fill="url(#${pid}-slate-sheen)" pointer-events="none"/>` : ''}
        ${hasSmith ? `<circle cx="779" cy="141" r="20" fill="url(#${pid}-forge-glow)" class="pano-furnace-glow" opacity="0.84"/>` : ''}
        <path d="M766,150 V132 A13,12 0 0,1 792,132 V150 Z" fill="${hasSmith ? '#c2410c' : '#44403c'}" stroke="#451a03" stroke-width="1"/>
        ${hasSmith ? '<path d="M735,145.5 h11 l-2,2.2 v2.3 h-7 v-2.3 Z" fill="#334155" stroke="#94a3b8" stroke-width="0.65"/><line x1="736.5" y1="144.7" x2="745.5" y2="144.7" stroke="#fb923c" stroke-width="1.3" stroke-linecap="round"/><ellipse cx="779" cy="143" rx="9" ry="6.2" fill="#fb923c" class="pano-furnace-core" filter="url(#' + pid + '-glow)"/><ellipse cx="779" cy="144" rx="5.5" ry="3.8" fill="#fef08a" class="pano-furnace-core"/>' : '<ellipse cx="779" cy="143" rx="8" ry="5.2" fill="#57534e" opacity="0.72"/>'}
        ${hasSmith ? '<g class="pano-forge-spark" fill="#fde047" pointer-events="none"><circle cx="775" cy="136" r="1.2"/><circle cx="783" cy="134" r="1.0"/><circle cx="779" cy="131" r="1.1"/></g>' : ''}
        ${hasSmith ? `<g class="pano-smoke" pointer-events="none"><circle cx="801" cy="77" r="5" fill="#e7e5e4" fill-opacity="0.50"/><circle cx="807" cy="67" r="7.5" fill="#d6d3d1" fill-opacity="0.34"/></g>
        <g class="pano-chimney-sparks" pointer-events="none">
          <ellipse cx="801" cy="84" rx="6.5" ry="2.2" fill="#fb923c" opacity="0.55" class="pano-furnace-core"/>
          <circle class="pano-chimney-spark" cx="799" cy="81" r="1.35" fill="#fef08a"/>
          <circle class="pano-chimney-spark" cx="803" cy="79" r="1.15" fill="#fbbf24" style="animation-delay:.7s"/>
          <circle class="pano-chimney-spark" cx="797" cy="77" r="1.05" fill="#fb923c" style="animation-delay:1.4s"/>
          <circle class="pano-chimney-spark" cx="805" cy="75" r="1.2" fill="#fde047" style="animation-delay:2.05s"/>
        </g>` : ''}
        <text x="781" y="164" class="pano-lbl">${txt.smithLbl}</text>
      </g>

      <!-- 军庆/节庆周王城庭院彩旗花环（pointer-events=none，绝不阻挡 7 座建筑点击！） -->
      ${buntingSvg}
      <!-- 城堡步廊与护城河上方漫游的暖金流萤 / 庆典灯火浮尘（pointer-events=none，高阶天象夜景更璀璨！） -->
      <g class="pano-fireflies" pointer-events="none" opacity="${isDarkSky ? '0.96' : (wk || hasGrail ? '0.86' : '0.62')}">
        <g class="pano-firefly-a">
          <circle cx="138" cy="128" r="5.6" fill="url(#${pid}-mote-glow)"/><circle cx="138" cy="128" r="1.45" fill="#fffef0"/>
          <circle cx="286" cy="151" r="5.8" fill="url(#${pid}-mote-glow)"/><circle cx="286" cy="151" r="1.45" fill="#fffef0"/>
          <circle cx="348" cy="122" r="6.2" fill="url(#${pid}-mote-glow)"/><circle cx="348" cy="122" r="1.55" fill="#fde047"/>
          <circle cx="394" cy="141" r="6.0" fill="url(#${pid}-mote-glow)"/><circle cx="394" cy="141" r="1.5" fill="#fde047"/>
          <circle cx="492" cy="138" r="5.8" fill="url(#${pid}-mote-glow)"/><circle cx="492" cy="138" r="1.45" fill="#fffef0"/>
          <circle cx="534" cy="120" r="6.0" fill="url(#${pid}-mote-glow)"/><circle cx="534" cy="120" r="1.5" fill="${wkId === 'arcane' ? '#f0abfc' : '#fde047'}"/>
          <circle cx="604" cy="152" r="5.6" fill="url(#${pid}-mote-glow)"/><circle cx="604" cy="152" r="1.4" fill="${wkId === 'arcane' ? '#f0abfc' : '#fde047'}"/>
          <circle cx="722" cy="130" r="5.4" fill="url(#${pid}-mote-glow)"/><circle cx="722" cy="130" r="1.35" fill="#fffef0"/>
        </g>
        <g class="pano-firefly-b">
          <circle cx="236" cy="134" r="5.6" fill="url(#${pid}-mote-glow)"/><circle cx="236" cy="134" r="1.4" fill="#fde047"/>
          <circle cx="336" cy="147" r="5.8" fill="url(#${pid}-mote-glow)"/><circle cx="336" cy="147" r="1.45" fill="${wkId === 'arcane' ? '#7dd3fc' : '#fde047'}"/>
          <circle cx="440" cy="148" r="6.4" fill="url(#${pid}-mote-glow)"/><circle cx="440" cy="148" r="1.6" fill="#fffef0"/>
          <circle cx="472" cy="116" r="5.8" fill="url(#${pid}-mote-glow)"/><circle cx="472" cy="116" r="1.45" fill="#fffef0"/>
          <circle cx="546" cy="145" r="5.8" fill="url(#${pid}-mote-glow)"/><circle cx="546" cy="145" r="1.45" fill="#fde047"/>
          <circle cx="634" cy="126" r="5.6" fill="url(#${pid}-mote-glow)"/><circle cx="634" cy="126" r="1.4" fill="${wkId === 'arcane' ? '#e879f9' : '#fde047'}"/>
          <circle cx="668" cy="156" r="5.4" fill="url(#${pid}-mote-glow)"/><circle cx="668" cy="156" r="1.35" fill="#fffef0"/>
          <circle cx="242" cy="157" r="5.0" fill="url(#${pid}-mote-glow)"/><circle cx="242" cy="157" r="1.25" fill="#fde047"/>
        </g>
      </g>
    </svg>
    ${txt.weekHtml}
    <div class="town-pano-badge" id="pano-live-tip" data-default="${txt.badgeDefault.replace(/"/g, '&quot;')}">${txt.badgeDefault}</div>
  </div>`;
}
