// ================= 经典英雄无敌交互式幻想城镇全景画（随建造实时生长） =================
// 零外部图片依赖：全矢量多层渐进奇幻城镇全景，支持直接点击建筑跳转对应功能页或建造。

export function renderTownPanorama(state) {
  const b = state.buildings || {};
  const hasBarracks = !!state.barracksUpgraded;
  const hasHall = !!b.city_hall;
  const hasCapitol = !!b.capitol;
  const hasCitadel = !!b.citadel;
  const hasKeep = !!b.castle_keep;
  const hasMage2 = !!b.mage_guild_2;
  const hasMage3 = !!b.mage_guild_3;
  const hasTavern = !!b.tavern;
  const hasMarket = !!b.marketplace;
  const hasSmith = !!b.blacksmith;
  const hasStables = !!b.stables_town;
  const hasGrail = !!b.grail_shrine;

  const builtCount = Object.values(b).filter(Boolean).length + (hasBarracks ? 1 : 0);
  const wk = state.weekEvent || null;
  let festivalSvg = '';
  if (wk?.id === 'griffin') {
    // 狮鹫之周：3 只皇家狮鹫剪影振翅翱翔于王城晴空！
    festivalSvg = `<g class="pano-festival-fly" fill="#1e293b" opacity="0.72">
      <path d="M180,44 q9,-9 18,-2 q9,-7 18,2 q-9,-2 -18,4 q-9,-6 -18,-4 Z"/>
      <path d="M235,31 q7,-7 14,-1 q7,-6 14,1 q-7,-1 -14,3 q-7,-4 -14,-3 Z"/>
      <path d="M590,38 q10,-10 20,-2 q10,-8 20,2 q-10,-2 -20,4 q-10,-6 -20,-4 Z"/>
    </g>`;
  } else if (wk?.id === 'harvest' || wk?.id === 'fortune') {
    // 丰收/幸运之周：漫天鎏金光点与丰收星辉在城头飘扬
    festivalSvg = `<g class="pano-festival-float" fill="#fde047">
      <circle cx="150" cy="48" r="2.4" opacity="0.85"/><circle cx="285" cy="36" r="2" opacity="0.75"/>
      <circle cx="385" cy="28" r="2.8" opacity="0.9"/><circle cx="515" cy="34" r="2.2" opacity="0.8"/>
      <circle cx="640" cy="44" r="2.5" opacity="0.85"/><circle cx="750" cy="52" r="2" opacity="0.7"/>
    </g>`;
  } else if (wk?.id === 'archangel') {
    // 圣光降临之周：苍穹洒下金白圣光天幕与双翼圣徽，鼓舞全城圣殿军团！
    festivalSvg = `<g class="pano-festival-pulse" opacity="0.86">
      <polygon points="220,0 250,0 290,110 190,110" fill="#fef9c3" opacity="0.16"/>
      <polygon points="620,0 650,0 695,110 585,110" fill="#fef9c3" opacity="0.16"/>
      <path d="M368,34 q24,-22 52,-6 q-16,8 -38,16 Z M512,34 q-24,-22 -52,-6 q16,8 38,16 Z" fill="#fffbeb" opacity="0.88"/>
      <circle cx="440" cy="24" r="5" fill="#fde047"/>
      <circle cx="440" cy="24" r="11" fill="none" stroke="#fef08a" stroke-width="1.2" opacity="0.7"/>
    </g>`;
  } else if (wk?.id === 'alchemy') {
    // 炼金丰饶之周：翠绿与鎏金点金符文及星屑在城邦市场与铁匠铺上空升腾！
    festivalSvg = `<g class="pano-festival-float" opacity="0.88">
      <polygon points="672,22 678,31 672,40 666,31" fill="#34d399" stroke="#fef08a" stroke-width="0.9"/>
      <polygon points="780,28 785,36 780,44 775,36" fill="#fbbf24" stroke="#a7f3d0" stroke-width="0.8"/>
      <circle cx="628" cy="46" r="2.6" fill="#34d399"/><circle cx="718" cy="36" r="2.3" fill="#fde047"/>
      <circle cx="242" cy="42" r="2.4" fill="#34d399"/><circle cx="330" cy="30" r="2.1" fill="#fbbf24"/>
      <circle cx="672" cy="31" r="14" fill="none" stroke="#6ee7b7" stroke-width="1" stroke-dasharray="3 4" opacity="0.65"/>
    </g>`;
  } else if (wk?.id === 'arcane') {
    // 奥术涌动之周：魔法塔天穹流淌紫色星界符文辉光
    festivalSvg = `<g class="pano-festival-pulse" stroke="#d8b4fe" fill="none" stroke-width="1.4" opacity="0.78">
      <circle cx="574" cy="24" r="16" stroke-dasharray="4 4"/>
      <circle cx="574" cy="24" r="26" stroke-dasharray="2 6" opacity="0.55"/>
      <circle cx="440" cy="24" r="14" stroke-dasharray="3 4" opacity="0.5"/>
    </g>`;
  } else if (wk) {
    // 勇气/疾行/征兵之周：晴空闪耀凯旋星辰
    festivalSvg = `<g class="pano-festival-pulse" fill="#fef08a" opacity="0.82">
      <polygon points="315,24 317,29 322,31 317,33 315,38 313,33 308,31 313,29"/>
      <polygon points="555,20 557,24 561,26 557,28 555,32 553,28 549,26 553,24"/>
    </g>`;
  }

  return `
  <div class="town-pano-wrap" title="点击城镇全景中的建筑可快捷切换对应功能页">
    <svg viewBox="0 0 880 176" class="town-pano-svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="tp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${hasGrail ? '#1e3a6e' : '#182b4d'}"/>
          <stop offset="52%" stop-color="${hasGrail ? '#4e79a8' : '#3a5d8a'}"/>
          <stop offset="86%" stop-color="#c9996b"/>
          <stop offset="100%" stop-color="#e5be84"/>
        </linearGradient>
        <radialGradient id="tp-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fff8d6" stop-opacity="0.95"/>
          <stop offset="35%" stop-color="#ffd97a" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#ffd97a" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="tp-grail-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff9c4" stop-opacity="0.05"/>
          <stop offset="50%" stop-color="#ffe57f" stop-opacity="0.42"/>
          <stop offset="100%" stop-color="#ffd54f" stop-opacity="0.72"/>
        </linearGradient>
        <linearGradient id="tp-mtn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5d7294"/>
          <stop offset="100%" stop-color="#2c3a52"/>
        </linearGradient>
        <linearGradient id="tp-hill1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3f6e3b"/>
          <stop offset="100%" stop-color="#1f3b21"/>
        </linearGradient>
        <linearGradient id="tp-hill2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#4e8042"/>
          <stop offset="100%" stop-color="#244222"/>
        </linearGradient>
        <linearGradient id="tp-stone" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#e2d9c8"/>
          <stop offset="65%" stop-color="#c6bca9"/>
          <stop offset="100%" stop-color="#9e9482"/>
        </linearGradient>
        <linearGradient id="tp-roof-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="100%" stop-color="#1e3a8a"/>
        </linearGradient>
        <linearGradient id="tp-roof-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fde047"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="tp-roof-purple" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#a855f7"/>
          <stop offset="100%" stop-color="#4c1d95"/>
        </linearGradient>
      </defs>

      <!-- 天空与太阳辉光 -->
      <rect width="880" height="176" fill="url(#tp-sky)"/>
      <circle cx="440" cy="88" r="105" fill="url(#tp-sun)"/>

      <!-- 圣杯通天神圣光柱 + 圣殿天使圣光羽翼徽记（建成圣杯神殿后降临） -->
      ${hasGrail ? `
        <g class="pano-grail">
          <rect x="416" y="0" width="48" height="125" fill="url(#tp-grail-beam)"/>
          <path d="M405,36 q14,-14 30,-2 q-10,6 -22,12 Z M475,36 q-14,-14 -30,-2 q10,6 22,12 Z" fill="#fffbeb" opacity="0.82"/>
          <polygon points="440,14 449,38 440,46 431,38" fill="#fffbeb" stroke="#fbbf24" stroke-width="1.2"/>
          <circle cx="440" cy="34" r="18" fill="url(#tp-sun)"/>
        </g>` : ''}

      <!-- 柔和云带 -->
      <g fill="#fff6e0" fill-opacity="0.22" class="pano-clouds">
        <ellipse cx="140" cy="36" rx="58" ry="11"/>
        <ellipse cx="176" cy="32" rx="34" ry="8"/>
        <ellipse cx="715" cy="32" rx="64" ry="12"/>
        <ellipse cx="755" cy="28" rx="36" ry="8"/>
        <ellipse cx="325" cy="22" rx="44" ry="7"/>
      </g>
      <!-- 周天象动态节庆天穹 -->
      ${festivalSvg}

      <!-- 远景雪峰群山 -->
      <polygon points="0,126 90,62 175,112 270,54 360,110 470,48 565,105 660,52 765,104 880,66 880,176 0,176" fill="url(#tp-mtn)" opacity="0.82"/>
      <polygon points="90,62 110,77 95,79 86,74 72,77" fill="#e6eefc" opacity="0.65"/>
      <polygon points="270,54 292,71 275,72 262,67 251,70" fill="#e6eefc" opacity="0.65"/>
      <polygon points="470,48 492,66 476,68 463,62 450,66" fill="#e6eefc" opacity="0.65"/>
      <polygon points="660,52 682,69 666,70 652,65 641,69" fill="#e6eefc" opacity="0.65"/>

      <!-- 中景翠绿山峦 -->
      <path d="M0,128 Q160,92 340,118 T680,110 Q790,96 880,122 L880,176 L0,176 Z" fill="url(#tp-hill1)"/>
      <!-- 近景城堡山丘与盘山石道 -->
      <path d="M0,148 Q220,108 440,114 T880,142 L880,176 L0,176 Z" fill="url(#tp-hill2)"/>
      <path d="M418,176 Q430,152 440,136 Q452,152 465,176 Z" fill="#a8987c" opacity="0.72"/>

      <!-- 1. 皇家马厩（左坡） -->
      <g class="pano-node ${hasStables ? 'built' : 'ghost'}" data-pano-tab="${hasStables ? 'recruit' : 'build'}" data-pano-id="stables_town">
        <title>${hasStables ? '皇家马厩（已建成）：英雄每日移动力 +2' : '空地：可修建【皇家马厩】'}</title>
        <rect x="64" y="122" width="64" height="28" rx="2" fill="#8b6337" stroke="#452b11" stroke-width="1.2"/>
        <polygon points="58,123 96,105 134,123" fill="#9a3412" stroke="#451a03" stroke-width="1.2"/>
        <path d="M84,150 V135 A12,10 0 0,1 108,135 V150 Z" fill="#2c1908"/>
        <rect x="44" y="138" width="22" height="12" fill="none" stroke="#c89e68" stroke-width="1.5"/>
        ${hasStables ? '<path d="M90,115 A6,6 0 1,1 102,115" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>' : ''}
        <text x="96" y="164" class="pano-lbl">马厩</text>
      </g>

      <!-- 2. 英雄酒馆（左前暖窗） -->
      <g class="pano-node ${hasTavern ? 'built' : 'ghost'}" data-pano-tab="tavern" data-pano-id="tavern">
        <title>${hasTavern ? '英雄酒馆（点击招募副英雄）' : '空地：建造【英雄酒馆】可招募最多 3 名英雄'}</title>
        <rect x="160" y="114" width="66" height="36" fill="#d6c5a3" stroke="#5c4326" stroke-width="1.4"/>
        <line x1="160" y1="130" x2="226" y2="130" stroke="#5c4326" stroke-width="2"/>
        <line x1="182" y1="114" x2="182" y2="150" stroke="#5c4326" stroke-width="1.6"/>
        <line x1="204" y1="114" x2="204" y2="150" stroke="#5c4326" stroke-width="1.6"/>
        <polygon points="152,115 193,91 234,115" fill="#991b1b" stroke="#450a0a" stroke-width="1.3"/>
        <rect x="168" y="120" width="9" height="8" rx="1" fill="#fde047"/>
        <rect x="209" y="120" width="9" height="8" rx="1" fill="#fde047"/>
        <rect x="188" y="135" width="10" height="15" rx="1" fill="#451a03"/>
        <text x="193" y="164" class="pano-lbl">酒馆</text>
      </g>

      <!-- 3. 皇家兵营（左侧城垣下） -->
      <g class="pano-node built" data-pano-tab="recruit" data-pano-id="barracks">
        <title>${hasBarracks ? '精锐禁卫军兵营（已升级 · 点击招募）' : '王国兵营（点击招募或升级精锐兵营）'}</title>
        <rect x="258" y="106" width="76" height="40" fill="url(#tp-stone)" stroke="#6b6254" stroke-width="1.3"/>
        <polygon points="252,107 296,86 340,107" fill="${hasBarracks ? 'url(#tp-roof-gold)' : 'url(#tp-roof-blue)'}" stroke="#27272a" stroke-width="1.2"/>
        <path d="M286,146 V126 A10,9 0 0,1 306,126 V146 Z" fill="#1e293b"/>
        <line x1="296" y1="86" x2="296" y2="68" stroke="#fde047" stroke-width="1.8"/>
        <polygon points="296,68 313,73 296,78" fill="${hasBarracks ? '#fbbf24' : '#3b82f6'}" class="pano-flag"/>
        <text x="296" y="162" class="pano-lbl">${hasBarracks ? '精锐兵营 ★' : '王国兵营'}</text>
      </g>

      <!-- 4. 中央主城堡 + 议会大厅/皇家皇宫 + 内城/巨城进化 -->
      <g class="pano-node built" data-pano-tab="build" data-pano-id="citadel">
        <title>${hasKeep ? '皇家巨城' : hasCitadel ? '内城堡垒' : '王国主城'}${hasCapitol ? ' · 皇家皇宫' : hasHall ? ' · 议会大厅' : ''}</title>
        <!-- 外城墙基底 -->
        <rect x="356" y="96" width="168" height="48" fill="url(#tp-stone)" stroke="#6b6254" stroke-width="1.5"/>
        <!-- 城墙垛口 -->
        <g fill="#dfd6c5" stroke="#6b6254" stroke-width="0.9">
          <rect x="358" y="88" width="14" height="8"/><rect x="380" y="88" width="14" height="8"/>
          <rect x="402" y="88" width="14" height="8"/><rect x="464" y="88" width="14" height="8"/>
          <rect x="486" y="88" width="14" height="8"/><rect x="508" y="88" width="14" height="8"/>
        </g>
        <!-- 中央主楼（议会大厅/皇宫升级） -->
        <rect x="400" y="${hasCapitol ? 56 : hasHall ? 66 : 74}" width="80" height="${hasCapitol ? 68 : hasHall ? 58 : 50}" fill="url(#tp-stone)" stroke="#5c5346" stroke-width="1.4"/>
        ${hasCapitol
          ? `<path d="M402,56 Q440,22 478,56 Z" fill="url(#tp-roof-gold)" stroke="#92400e" stroke-width="1.5"/>
             <line x1="440" y1="36" x2="440" y2="18" stroke="#fef08a" stroke-width="2.2"/>
             <circle cx="440" cy="18" r="3.5" fill="#fef08a"/>`
          : `<polygon points="394,${hasHall ? 66 : 74} 440,${hasHall ? 38 : 48} 486,${hasHall ? 66 : 74}" fill="url(#tp-roof-blue)" stroke="#172554" stroke-width="1.4"/>`}
        <!-- 城堡暖光窗与大门 -->
        <rect x="414" y="84" width="10" height="14" rx="5" fill="#fde68a"/>
        <rect x="456" y="84" width="10" height="14" rx="5" fill="#fde68a"/>
        <path d="M425,144 V116 A15,14 0 0,1 455,116 V144 Z" fill="#291b0e" stroke="#a68a52" stroke-width="1.5"/>
        <!-- 内城/巨城双侧高塔 -->
        ${hasCitadel ? `
          <rect x="352" y="${hasKeep ? 44 : 58}" width="26" height="${hasKeep ? 100 : 86}" fill="url(#tp-stone)" stroke="#5c5346" stroke-width="1.3"/>
          <polygon points="347,${hasKeep ? 44 : 58} 365,${hasKeep ? 22 : 38} 383,${hasKeep ? 44 : 58}" fill="${hasKeep ? 'url(#tp-roof-gold)' : 'url(#tp-roof-blue)'}"/>
          <rect x="502" y="${hasKeep ? 44 : 58}" width="26" height="${hasKeep ? 100 : 86}" fill="url(#tp-stone)" stroke="#5c5346" stroke-width="1.3"/>
          <polygon points="497,${hasKeep ? 44 : 58} 515,${hasKeep ? 22 : 38} 533,${hasKeep ? 44 : 58}" fill="${hasKeep ? 'url(#tp-roof-gold)' : 'url(#tp-roof-blue)'}"/>
          <polygon points="365,22 380,26 365,30" fill="#fbbf24" class="pano-flag"/>
          <polygon points="515,22 530,26 515,30" fill="#fbbf24" class="pano-flag"/>
        ` : `
          <rect x="355" y="72" width="22" height="72" fill="url(#tp-stone)" stroke="#5c5346" stroke-width="1.2"/>
          <polygon points="351,72 366,54 381,72" fill="url(#tp-roof-blue)"/>
          <rect x="503" y="72" width="22" height="72" fill="url(#tp-stone)" stroke="#5c5346" stroke-width="1.2"/>
          <polygon points="499,72 514,54 529,72" fill="url(#tp-roof-blue)"/>
        `}
        <text x="440" y="162" class="pano-lbl">${hasCapitol ? '皇家皇宫' : hasHall ? '议会大厅' : '王国主城'}${hasGrail ? ' · 圣杯' : ''}</text>
      </g>

      <!-- 5. 魔法塔（右侧山崖高耸秘法尖塔） -->
      <g class="pano-node ${hasMage2 ? 'built' : 'ghost'}" data-pano-tab="build" data-pano-id="mage_guild_2">
        <title>${hasMage3 ? '魔法塔 III 级（已解锁 4 大 3 阶禁咒与次元之门）' : hasMage2 ? '魔法塔 II 级（已解锁 2 阶法术与回城术）' : '空地：建造【魔法塔 II/III】解锁高阶魔法'}</title>
        <rect x="558" y="${hasMage3 ? 46 : 64}" width="32" height="${hasMage3 ? 100 : 82}" fill="url(#tp-stone)" stroke="#4c1d95" stroke-width="1.3"/>
        <polygon points="550,${hasMage3 ? 46 : 64} 574,${hasMage3 ? 16 : 36} 598,${hasMage3 ? 46 : 64}" fill="url(#tp-roof-purple)" stroke="#e9d5ff" stroke-width="1.1"/>
        <circle cx="574" cy="${hasMage3 ? 13 : 32}" r="${hasMage3 ? 6.5 : 4.5}" fill="#e879f9" stroke="#fff" stroke-width="1" class="${hasMage2 ? 'pano-orb-glow' : ''}"/>
        <rect x="569" y="84" width="10" height="16" rx="5" fill="#c084fc"/>
        <text x="574" y="162" class="pano-lbl">${hasMage3 ? '魔法塔 III' : hasMage2 ? '魔法塔 II' : '魔法塔'}</text>
      </g>

      <!-- 6. 王国市场（右中彩帐） -->
      <g class="pano-node ${hasMarket ? 'built' : 'ghost'}" data-pano-tab="market" data-pano-id="marketplace">
        <title>${hasMarket ? '王国市场（点击交易资源）' : '空地：建造【王国市场】开放资源交易'}</title>
        <rect x="634" y="120" width="76" height="28" fill="#efe3c8" stroke="#78350f" stroke-width="1.2"/>
        <polygon points="628,121 672,98 716,121" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
        <path d="M645,120 L654,107 L663,120 M681,120 L690,107 L699,120" fill="#fef3c7" opacity="0.85"/>
        <circle cx="655" cy="138" r="5" fill="#fbbf24"/>
        <circle cx="688" cy="138" r="5" fill="#fbbf24"/>
        <text x="672" y="164" class="pano-lbl">市场</text>
      </g>

      <!-- 7. 皇家铁匠铺（最右熔炉红光） -->
      <g class="pano-node ${hasSmith ? 'built' : 'ghost'}" data-pano-tab="market" data-pano-id="blacksmith">
        <title>${hasSmith ? '皇家铁匠铺（点击购置战争器械）' : '空地：建造【皇家铁匠铺】购置弩车与急救帐篷'}</title>
        <rect x="748" y="114" width="66" height="36" fill="#6b635b" stroke="#292524" stroke-width="1.4"/>
        <rect x="794" y="86" width="14" height="30" fill="#57534e" stroke="#292524" stroke-width="1.2"/>
        <polygon points="742,115 781,96 820,115" fill="#3f3f46" stroke="#18181b" stroke-width="1.3"/>
        <path d="M766,150 V132 A13,12 0 0,1 792,132 V150 Z" fill="#ea580c"/>
        <ellipse cx="779" cy="143" rx="8" ry="6" fill="#fde047"/>
        ${hasSmith ? '<g class="pano-smoke"><circle cx="801" cy="79" r="5" fill="#d6d3d1" fill-opacity="0.45"/><circle cx="807" cy="70" r="7" fill="#d6d3d1" fill-opacity="0.3"/></g>' : ''}
        <text x="781" y="164" class="pano-lbl">铁匠铺</text>
      </g>
    </svg>
    ${wk ? `<div class="town-pano-week">✦ 天象：<b>${wk.name}</b>${state.capturedCastles ? ` · 🏰 要塞×${1 + state.capturedCastles}` : ''}</div>` : (state.capturedCastles ? `<div class="town-pano-week">🏰 统辖要塞：<b>${1 + state.capturedCastles} 座</b></div>` : '')}
    <div class="town-pano-badge" id="pano-live-tip" data-default="已建成设施 <b>${builtCount}</b>/12 · 悬停或点击全景建筑快捷直达">已建成设施 <b>${builtCount}</b>/12 · 悬停或点击全景建筑快捷直达</div>
  </div>`;
}
