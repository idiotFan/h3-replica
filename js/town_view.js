// ================= 经典英雄无敌交互式幻想城镇全景画（随建造实时生长 · AAA 史诗插画级矢量全景） =================
// 零外部图片依赖：全矢量多层空气透视奇幻城镇全景，支持直接点击建筑跳转对应功能页或建造。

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
    // 狮鹫之周：皇家狮鹫群振翅翱翔于王城金色晴空 + 流风气痕！
    festivalSvg = `<g class="pano-festival-fly">
      <path d="M148,46 q24,-8 52,-3" fill="none" stroke="#fef3c7" stroke-width="0.9" opacity="0.45"/>
      <path d="M565,40 q26,-8 56,-2" fill="none" stroke="#fef3c7" stroke-width="0.9" opacity="0.45"/>
      <g fill="#1e293b" opacity="0.78">
        <path d="M178,44 q9,-9 18,-2 q9,-7 18,2 q-9,-2 -18,4 q-9,-6 -18,-4 Z"/>
        <path d="M236,30 q7,-7 14,-1 q7,-6 14,1 q-7,-1 -14,3 q-7,-4 -14,-3 Z"/>
        <path d="M590,36 q10,-10 20,-2 q10,-8 20,2 q-10,-2 -20,4 q-10,-6 -20,-4 Z"/>
        <path d="M652,25 q6,-6 12,-1 q6,-5 12,1 q-6,-1 -12,2.5 q-6,-3.5 -12,-2.5 Z"/>
      </g>
    </g>`;
  } else if (wk?.id === 'harvest' || wk?.id === 'fortune') {
    // 丰收/幸运之周：漫天鎏金光点、暖金星芒与彩幡
    festivalSvg = `<g class="pano-festival-float" fill="#fde047">
      <circle cx="145" cy="46" r="2.4" opacity="0.86"/><circle cx="285" cy="34" r="2.2" opacity="0.78"/>
      <circle cx="385" cy="26" r="2.8" opacity="0.92"/><circle cx="515" cy="32" r="2.2" opacity="0.82"/>
      <circle cx="640" cy="42" r="2.6" opacity="0.86"/><circle cx="755" cy="48" r="2.1" opacity="0.74"/>
      <polygon points="212,22 214,27 219,29 214,31 212,36 210,31 205,29 210,27" opacity="0.9"/>
      <polygon points="692,20 694,25 699,27 694,29 692,34 690,29 685,27 690,25" opacity="0.9"/>
    </g>`;
  } else if (wk?.id === 'archangel') {
    // 圣光降临之周：苍穹洒下金白圣光天幕、天界圣环与双翼圣徽！
    festivalSvg = `<g class="pano-festival-pulse" opacity="0.88">
      <polygon points="210,0 248,0 296,118 182,118" fill="#fef9c3" opacity="0.16"/>
      <polygon points="615,0 652,0 704,118 582,118" fill="#fef9c3" opacity="0.16"/>
      <path d="M366,34 q25,-24 54,-6 q-17,8 -40,16 Z M514,34 q-25,-24 -54,-6 q17,8 40,16 Z" fill="#fffbeb" stroke="#f59e0b" stroke-width="0.6" opacity="0.92"/>
      <circle cx="440" cy="23" r="5.5" fill="#fde047" filter="url(#tp-glow)"/>
      <circle cx="440" cy="23" r="12" fill="none" stroke="#fef08a" stroke-width="1.3" opacity="0.78"/>
      <circle cx="440" cy="23" r="20" fill="none" stroke="#fde047" stroke-width="0.8" stroke-dasharray="4 4" opacity="0.55"/>
    </g>`;
  } else if (wk?.id === 'alchemy') {
    // 炼金丰饶之周：翠绿与鎏金点金符文及星屑升腾！
    festivalSvg = `<g class="pano-festival-float" opacity="0.88">
      <polygon points="672,20 679,30 672,40 665,30" fill="#34d399" stroke="#fef08a" stroke-width="0.9"/>
      <polygon points="780,26 786,35 780,44 774,35" fill="#fbbf24" stroke="#a7f3d0" stroke-width="0.8"/>
      <circle cx="628" cy="44" r="2.6" fill="#34d399"/><circle cx="718" cy="34" r="2.4" fill="#fde047"/>
      <circle cx="242" cy="40" r="2.5" fill="#34d399"/><circle cx="330" cy="28" r="2.2" fill="#fbbf24"/>
      <circle cx="672" cy="30" r="15" fill="none" stroke="#6ee7b7" stroke-width="1.1" stroke-dasharray="3 4" opacity="0.72"/>
    </g>`;
  } else if (wk?.id === 'arcane') {
    // 奥术涌动之周：魔法塔天穹流淌双层紫色星界符文辉光
    festivalSvg = `<g class="pano-festival-pulse" stroke="#d8b4fe" fill="none" stroke-width="1.4" opacity="0.82">
      <circle cx="574" cy="24" r="16" stroke-dasharray="4 4"/>
      <circle cx="574" cy="24" r="28" stroke-dasharray="2 6" opacity="0.60"/>
      <circle cx="440" cy="24" r="15" stroke-dasharray="3 4" opacity="0.54"/>
      <polygon points="574,6 577,12 583,15 577,18 574,24 571,18 565,15 571,12" fill="#f0abfc" stroke="none" opacity="0.85"/>
    </g>`;
  } else if (wk) {
    // 勇气/疾行/征兵之周：晴空闪耀凯旋双星与圣辉
    festivalSvg = `<g class="pano-festival-pulse" fill="#fef08a" opacity="0.86">
      <polygon points="315,22 317.5,27.5 323,30 317.5,32.5 315,38 312.5,32.5 307,30 312.5,27.5"/>
      <polygon points="555,18 557.5,23 562.5,25.5 557.5,28 555,33 552.5,28 547.5,25.5 552.5,23"/>
      <circle cx="245" cy="20" r="1.4" opacity="0.75"/><circle cx="635" cy="24" r="1.5" opacity="0.75"/>
    </g>`;
  }

  return `
  <div class="town-pano-wrap" title="点击城镇全景中的建筑可快捷切换对应功能页">
    <svg viewBox="0 0 880 176" class="town-pano-svg" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="tp-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${hasGrail ? '#142f68' : '#112242'}"/>
          <stop offset="32%" stop-color="${hasGrail ? '#2e5d9c' : '#254778'}"/>
          <stop offset="62%" stop-color="${hasGrail ? '#7ca0c9' : '#5e7da6'}"/>
          <stop offset="84%" stop-color="#d89d66"/>
          <stop offset="100%" stop-color="#f2ca8c"/>
        </linearGradient>
        <radialGradient id="tp-sun" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffce6" stop-opacity="0.98"/>
          <stop offset="28%" stop-color="#ffde7d" stop-opacity="0.54"/>
          <stop offset="66%" stop-color="#f5a64a" stop-opacity="0.20"/>
          <stop offset="100%" stop-color="#ffd97a" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="tp-haze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#ffe7b3" stop-opacity="0"/>
          <stop offset="52%" stop-color="#ffda9e" stop-opacity="0.26"/>
          <stop offset="100%" stop-color="#f5b869" stop-opacity="0.38"/>
        </linearGradient>
        <linearGradient id="tp-grail-beam" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff9c4" stop-opacity="0.06"/>
          <stop offset="45%" stop-color="#ffe57f" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#ffd54f" stop-opacity="0.82"/>
        </linearGradient>
        <linearGradient id="tp-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#7c92b6"/>
          <stop offset="55%" stop-color="#52678a"/>
          <stop offset="100%" stop-color="#354663"/>
        </linearGradient>
        <linearGradient id="tp-mtn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#596f94"/>
          <stop offset="62%" stop-color="#384a68"/>
          <stop offset="100%" stop-color="#243148"/>
        </linearGradient>
        <linearGradient id="tp-hill1" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#487c40"/>
          <stop offset="100%" stop-color="#1d381f"/>
        </linearGradient>
        <linearGradient id="tp-hill2" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5a914b"/>
          <stop offset="100%" stop-color="#213f21"/>
        </linearGradient>
        <linearGradient id="tp-river" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#4fa3d1" stop-opacity="0.72"/>
          <stop offset="50%" stop-color="#8ed8f8" stop-opacity="0.88"/>
          <stop offset="100%" stop-color="#3c82b5" stop-opacity="0.65"/>
        </linearGradient>
        <linearGradient id="tp-stone" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#f2e9d8"/>
          <stop offset="52%" stop-color="#d4c7b0"/>
          <stop offset="100%" stop-color="#968975"/>
        </linearGradient>
        <linearGradient id="tp-stone-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#cfc3ac"/>
          <stop offset="100%" stop-color="#8c7f6c"/>
        </linearGradient>
        <linearGradient id="tp-roof-blue" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#589bff"/>
          <stop offset="52%" stop-color="#2b61bd"/>
          <stop offset="100%" stop-color="#173274"/>
        </linearGradient>
        <linearGradient id="tp-roof-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#fff4ad"/>
          <stop offset="46%" stop-color="#f7c948"/>
          <stop offset="100%" stop-color="#a15009"/>
        </linearGradient>
        <linearGradient id="tp-gold-sheen" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff7c2"/>
          <stop offset="50%" stop-color="#f5c43d"/>
          <stop offset="100%" stop-color="#b45309"/>
        </linearGradient>
        <linearGradient id="tp-roof-purple" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#c88efc"/>
          <stop offset="55%" stop-color="#7e22ce"/>
          <stop offset="100%" stop-color="#3b0764"/>
        </linearGradient>
        <radialGradient id="tp-win-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.92"/>
          <stop offset="55%" stop-color="#fbbf24" stop-opacity="0.48"/>
          <stop offset="100%" stop-color="#f59e0b" stop-opacity="0"/>
        </radialGradient>
        <filter id="tp-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" result="blur"/>
          <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- 天空与黄金时刻大气辉光 + 暮空星点 + 柔和丁达尔圣光束 -->
      <rect width="880" height="176" fill="url(#tp-sky)"/>
      <g fill="#fff8dc" opacity="${hasGrail ? '0.68' : '0.42'}">
        <circle cx="72" cy="18" r="1.0"/><circle cx="194" cy="14" r="1.2"/><circle cx="304" cy="11" r="0.9"/>
        <circle cx="526" cy="13" r="1.1"/><circle cx="644" cy="16" r="1.2"/><circle cx="798" cy="14" r="1.0"/>
        <circle cx="842" cy="24" r="0.9"/><circle cx="128" cy="28" r="0.8"/>
      </g>
      <circle cx="440" cy="88" r="134" fill="url(#tp-sun)"/>
      <g opacity="${hasGrail ? '0.26' : '0.15'}" fill="#fff4c8">
        <polygon points="440,86 185,0 258,0"/>
        <polygon points="440,86 355,0 412,0"/>
        <polygon points="440,86 468,0 525,0"/>
        <polygon points="440,86 622,0 695,0"/>
      </g>

      <!-- 圣杯通天神圣光柱 + 鎏金光环 + 圣殿天使圣光羽翼徽记（建成圣杯神殿后降临） -->
      ${hasGrail ? `
        <g class="pano-grail">
          <rect x="412" y="0" width="56" height="128" fill="url(#tp-grail-beam)"/>
          <rect x="428" y="0" width="24" height="128" fill="#fffbeb" opacity="0.24"/>
          <circle cx="440" cy="34" r="27" fill="none" stroke="#fde047" stroke-width="1" stroke-dasharray="5 4" opacity="0.74"/>
          <circle cx="440" cy="34" r="17" fill="none" stroke="#fffbeb" stroke-width="1.2" opacity="0.88"/>
          <path d="M402,36 q15,-16 33,-2 q-11,6 -24,13 Z M478,36 q-15,-16 -33,-2 q11,6 24,13 Z" fill="#fffbeb" stroke="#fbbf24" stroke-width="0.6" opacity="0.94" filter="url(#tp-glow)"/>
          <polygon points="440,11 449,38 440,48 431,38" fill="#fffbeb" stroke="#f59e0b" stroke-width="1.2" filter="url(#tp-glow)"/>
          <circle cx="440" cy="34" r="22" fill="url(#tp-sun)"/>
          <g class="pano-festival-float" fill="#fef08a" opacity="0.9">
            <circle cx="406" cy="56" r="1.8"/><circle cx="474" cy="50" r="1.8"/>
            <circle cx="418" cy="22" r="1.5"/><circle cx="462" cy="18" r="1.5"/>
          </g>
        </g>` : ''}

      <!-- 双层暖金漂浮云带（顶面暖金日照 + 底面柔紫阴影） -->
      <g class="pano-clouds">
        <g fill="#fde9c2" fill-opacity="0.28">
          <ellipse cx="142" cy="35" rx="64" ry="11"/><ellipse cx="178" cy="30" rx="38" ry="8"/>
          <ellipse cx="712" cy="31" rx="68" ry="12"/><ellipse cx="754" cy="26" rx="38" ry="8"/>
          <ellipse cx="326" cy="21" rx="46" ry="7"/><ellipse cx="566" cy="25" rx="42" ry="6.5" fill-opacity="0.22"/>
        </g>
        <g fill="#7e8cb8" fill-opacity="0.16">
          <ellipse cx="146" cy="40" rx="54" ry="6"/><ellipse cx="716" cy="36" rx="58" ry="6"/>
        </g>
      </g>
      <!-- 周天象动态节庆天穹 -->
      ${festivalSvg}

      <!-- 远景双层阿尔卑斯雪峰群山（后层淡雾山脊 + 前层暖金日照雪峰） -->
      <polygon points="0,122 52,72 132,108 214,62 315,104 412,56 520,102 612,58 724,98 825,62 880,92 880,176 0,176" fill="url(#tp-mtn-far)" opacity="0.56"/>
      <polygon points="0,128 90,62 175,112 270,54 360,110 470,48 565,105 660,52 765,104 880,66 880,176 0,176" fill="url(#tp-mtn)" opacity="0.90"/>
      <!-- 雪峰日照迎光面与冷影背坡 -->
      <polygon points="90,62 112,78 96,80 86,74 72,78" fill="#faf3e6" opacity="0.76"/>
      <polygon points="270,54 294,72 276,73 262,67 250,71" fill="#faf3e6" opacity="0.78"/>
      <polygon points="470,48 494,67 476,69 462,62 448,67" fill="#fff7e3" opacity="0.82"/>
      <polygon points="660,52 684,70 666,71 652,65 639,70" fill="#faf3e6" opacity="0.76"/>
      <!-- 山谷温暖晨雾带（空气透视层次） -->
      <rect x="0" y="72" width="880" height="62" fill="url(#tp-haze)"/>

      <!-- 中景翠绿山峦与银色山谷溪流 -->
      <path d="M0,128 Q160,90 340,117 T680,109 Q790,94 880,122 L880,176 L0,176 Z" fill="url(#tp-hill1)"/>
      <!-- 远坡苍翠针叶松林剪影 -->
      <g fill="#224621" opacity="0.78">
        <polygon points="22,132 29,112 36,132"/><polygon points="33,134 39,118 45,134"/>
        <polygon points="134,125 141,106 148,125"/><polygon points="234,120 241,102 248,120"/>
        <polygon points="530,116 537,100 544,116"/><polygon points="602,122 609,104 616,122"/>
        <polygon points="720,126 727,108 734,126"/><polygon points="832,130 840,110 848,130"/>
      </g>
      <!-- 近景城堡山丘 + 护城银溪 + 石砌阶梯台基与拱桥御道 -->
      <path d="M0,148 Q220,106 440,112 T880,142 L880,176 L0,176 Z" fill="url(#tp-hill2)"/>
      <path d="M250,158 Q350,146 440,152 T635,156 Q710,162 760,176 L726,176 Q675,163 620,161 Q525,157 440,158 Q340,154 235,166 Z" fill="url(#tp-river)" opacity="0.72"/>
      <!-- 城堡阶梯石砌护坡台基（连接中央主城与兵营/魔法塔形成宏伟石城天际线） -->
      <path d="M326,151 L344,138 L536,138 L554,151 Z" fill="url(#tp-stone-shade)" stroke="#6b6254" stroke-width="1"/>
      <line x1="336" y1="144" x2="544" y2="144" stroke="#e8decb" stroke-width="1" opacity="0.5"/>
      <!-- 盘山石砌御道与石栏 -->
      <path d="M412,176 Q428,152 440,136 Q454,152 470,176 Z" fill="#c0af91" stroke="#7d6d53" stroke-width="1.1" opacity="0.90"/>
      <path d="M430,166 h20 M435,156 h10 M426,172 h28" stroke="#ece0c8" stroke-width="1.1" opacity="0.52"/>

      <!-- 1. 皇家马厩（左坡红瓦木棚与围栏） -->
      <g class="pano-node ${hasStables ? 'built' : 'ghost'}" data-pano-tab="${hasStables ? 'recruit' : 'build'}" data-pano-id="stables_town">
        <title>${hasStables ? '皇家马厩（已建成）：英雄每日移动力 +2' : '空地：可修建【皇家马厩】'}</title>
        <ellipse cx="96" cy="151" rx="46" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <rect x="64" y="122" width="64" height="28" rx="2" fill="#8b6337" stroke="#452b11" stroke-width="1.2"/>
        <rect x="112" y="122" width="16" height="28" fill="#6b4a26" opacity="0.55"/>
        <line x1="64" y1="132" x2="128" y2="132" stroke="#5c3a18" stroke-width="1"/>
        <polygon points="57,123 96,102 135,123" fill="#a43714" stroke="#451a03" stroke-width="1.2"/>
        <line x1="58" y1="123" x2="134" y2="123" stroke="#f5c542" stroke-width="1.2" opacity="0.72"/>
        <path d="M84,150 V135 A12,10 0 0,1 108,135 V150 Z" fill="#2c1908" stroke="#c89e68" stroke-width="0.9"/>
        <rect x="42" y="138" width="24" height="12" fill="none" stroke="#c89e68" stroke-width="1.6"/>
        <line x1="42" y1="144" x2="66" y2="144" stroke="#c89e68" stroke-width="1.1"/>
        ${hasStables ? '<path d="M90,114 A6,6 0 1,1 102,114" fill="none" stroke="#fde047" stroke-width="2" stroke-linecap="round" filter="url(#tp-glow)"/>' : ''}
        <text x="96" y="164" class="pano-lbl">马厩</text>
      </g>

      <!-- 2. 英雄酒馆（左前都铎木构暖窗） -->
      <g class="pano-node ${hasTavern ? 'built' : 'ghost'}" data-pano-tab="tavern" data-pano-id="tavern">
        <title>${hasTavern ? '英雄酒馆（点击招募副英雄）' : '空地：建造【英雄酒馆】可招募最多 3 名英雄'}</title>
        <ellipse cx="193" cy="151" rx="42" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <rect x="160" y="114" width="66" height="36" fill="#dfd0b2" stroke="#5c4326" stroke-width="1.4"/>
        <rect x="210" y="114" width="16" height="36" fill="#b9a585" opacity="0.5"/>
        <line x1="160" y1="130" x2="226" y2="130" stroke="#5c4326" stroke-width="2"/>
        <line x1="182" y1="114" x2="182" y2="150" stroke="#5c4326" stroke-width="1.6"/>
        <line x1="204" y1="114" x2="204" y2="150" stroke="#5c4326" stroke-width="1.6"/>
        <polygon points="151,115 193,89 235,115" fill="#991b1b" stroke="#450a0a" stroke-width="1.3"/>
        <line x1="153" y1="115" x2="233" y2="115" stroke="#f5c542" stroke-width="1" opacity="0.55"/>
        <circle cx="172.5" cy="124" r="10.5" fill="url(#tp-win-glow)" opacity="${hasTavern ? '0.88' : '0.2'}"/>
        <circle cx="213.5" cy="124" r="10.5" fill="url(#tp-win-glow)" opacity="${hasTavern ? '0.88' : '0.2'}"/>
        <rect x="168" y="120" width="9" height="8" rx="1" fill="#fde047"/>
        <rect x="209" y="120" width="9" height="8" rx="1" fill="#fde047"/>
        <rect x="188" y="135" width="10" height="15" rx="1" fill="#451a03" stroke="#a68a52" stroke-width="0.9"/>
        ${hasTavern ? '<line x1="160" y1="126" x2="150" y2="126" stroke="#fde047" stroke-width="1.3"/><rect x="148" y="127" width="7" height="7" rx="1" fill="#f59e0b" stroke="#fef08a" stroke-width="0.6"/>' : ''}
        <text x="193" y="164" class="pano-lbl">酒馆</text>
      </g>

      <!-- 3. 皇家兵营（左侧城垣下 · 配皇家纹章旗帜与光照层次） -->
      <g class="pano-node built" data-pano-tab="recruit" data-pano-id="barracks">
        <title>${hasBarracks ? '精锐禁卫军兵营（已升级 · 点击招募）' : '王国兵营（点击招募或升级精锐兵营）'}</title>
        <ellipse cx="296" cy="147" rx="46" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <rect x="258" y="106" width="76" height="40" fill="url(#tp-stone)" stroke="#6b6254" stroke-width="1.3"/>
        <line x1="258" y1="118" x2="334" y2="118" stroke="${hasBarracks ? '#f5c542' : '#9c927f'}" stroke-width="1.3"/>
        <polygon points="251,107 296,84 341,107" fill="${hasBarracks ? 'url(#tp-roof-gold)' : 'url(#tp-roof-blue)'}" stroke="#27272a" stroke-width="1.2"/>
        ${hasBarracks ? '<line x1="253" y1="106" x2="339" y2="106" stroke="#fff099" stroke-width="1.6"/>' : ''}
        <!-- 兵营左右皇家垂幡 -->
        <rect x="266" y="121" width="9" height="17" fill="${hasBarracks ? '#b91c1c' : '#1d4ed8'}" stroke="#f5c542" stroke-width="0.7"/>
        <rect x="317" y="121" width="9" height="17" fill="${hasBarracks ? '#b91c1c' : '#1d4ed8'}" stroke="#f5c542" stroke-width="0.7"/>
        <path d="M286,146 V126 A10,9 0 0,1 306,126 V146 Z" fill="#1e293b" stroke="${hasBarracks ? '#f5c542' : '#94a3b8'}" stroke-width="1.1"/>
        <line x1="296" y1="84" x2="296" y2="63" stroke="#fde047" stroke-width="1.8"/>
        <polygon points="296,63 317,68.5 296,74" fill="${hasBarracks ? '#fbbf24' : '#3b82f6'}" class="pano-flag"/>
        <text x="296" y="162" class="pano-lbl">${hasBarracks ? '精锐兵营 ★' : '王国兵营'}</text>
      </g>

      <!-- 4. 中央宏伟主城堡 + 议会大厅/皇家皇宫 + 内城/巨城进化（哥特拱门 + 皇家蓝金挂毯 + 鎏金雕饰） -->
      <g class="pano-node built" data-pano-tab="build" data-pano-id="citadel">
        <title>${hasKeep ? '皇家巨城' : hasCitadel ? '内城堡垒' : '王国主城'}${hasCapitol ? ' · 皇家皇宫' : hasHall ? ' · 议会大厅' : ''}</title>
        <ellipse cx="440" cy="145" rx="100" ry="8.5" fill="#0d1b0e" opacity="0.40"/>
        <!-- 外城墙基底与块石刻线 -->
        <rect x="356" y="96" width="168" height="48" fill="url(#tp-stone)" stroke="#6b6254" stroke-width="1.5"/>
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
        <path d="M388,104 h13 v24 l-6.5,5 l-6.5,-5 Z" fill="#1d4ed8" stroke="#f5c542" stroke-width="0.9"/>
        <path d="M479,104 h13 v24 l-6.5,5 l-6.5,-5 Z" fill="#1d4ed8" stroke="#f5c542" stroke-width="0.9"/>
        <!-- 中央主楼（议会大厅/皇宫升级） -->
        <rect x="400" y="${hasCapitol ? 56 : hasHall ? 66 : 74}" width="80" height="${hasCapitol ? 68 : hasHall ? 58 : 50}" fill="url(#tp-stone)" stroke="${hasCapitol ? '#b45309' : '#5c5346'}" stroke-width="1.4"/>
        ${hasCapitol
          ? `<path d="M400,56 Q440,18 480,56 Z" fill="url(#tp-roof-gold)" stroke="#92400e" stroke-width="1.5"/>
             <path d="M416,56 Q440,26 464,56" fill="none" stroke="#fff7c2" stroke-width="1.3" opacity="0.88"/>
             <line x1="400" y1="57" x2="480" y2="57" stroke="#fef08a" stroke-width="2.2"/>
             <line x1="440" y1="33" x2="440" y2="12" stroke="#fef08a" stroke-width="2.4" filter="url(#tp-glow)"/>
             <polygon points="440,12 458,17 440,22" fill="#2563eb" stroke="#fde047" stroke-width="0.6" class="pano-flag"/>
             <circle cx="440" cy="12" r="3.6" fill="#fffbeb" stroke="#f59e0b" stroke-width="1" filter="url(#tp-glow)"/>
             <circle cx="440" cy="70" r="6.5" fill="#fde68a" stroke="#b45309" stroke-width="1.2"/>`
          : `<polygon points="394,${hasHall ? 66 : 74} 440,${hasHall ? 35 : 46} 486,${hasHall ? 66 : 74}" fill="url(#tp-roof-blue)" stroke="#172554" stroke-width="1.4"/>
             <line x1="396" y1="${hasHall ? 66 : 74}" x2="484" y2="${hasHall ? 66 : 74}" stroke="${hasHall ? '#fde047' : '#93c5fd'}" stroke-width="1.4"/>
             <line x1="440" y1="${hasHall ? 35 : 46}" x2="440" y2="${hasHall ? 22 : 33}" stroke="#fde047" stroke-width="1.5"/>
             <polygon points="440,${hasHall ? 22 : 33} 454,${hasHall ? 26 : 37} 440,${hasHall ? 30 : 41}" fill="#2563eb" class="pano-flag"/>
             <circle cx="440" cy="${hasHall ? 35 : 46}" r="2.6" fill="#fde047"/>`}
        <!-- 城堡暖光窗晕与哥特鎏金拱门 -->
        <circle cx="419" cy="91" r="11.5" fill="url(#tp-win-glow)" opacity="0.76"/>
        <circle cx="461" cy="91" r="11.5" fill="url(#tp-win-glow)" opacity="0.76"/>
        <rect x="414" y="84" width="10" height="14" rx="5" fill="#fde68a" stroke="#b45309" stroke-width="0.7"/>
        <rect x="456" y="84" width="10" height="14" rx="5" fill="#fde68a" stroke="#b45309" stroke-width="0.7"/>
        <path d="M425,144 V116 A15,14 0 0,1 455,116 V144 Z" fill="#2c1d0f" stroke="url(#tp-gold-sheen)" stroke-width="1.9"/>
        <line x1="434" y1="114" x2="434" y2="144" stroke="#78716c" stroke-width="0.9" opacity="0.75"/>
        <line x1="440" y1="111" x2="440" y2="144" stroke="#78716c" stroke-width="0.9" opacity="0.75"/>
        <line x1="446" y1="114" x2="446" y2="144" stroke="#78716c" stroke-width="0.9" opacity="0.75"/>
        <polygon points="440,104 445,110 440,115 435,110" fill="#fde047" stroke="#92400e" stroke-width="0.6"/>
        <!-- 内城/巨城双侧高塔（鎏金屋檐 + 皇家飘旗 + 悬塔小窗） -->
        ${hasCitadel ? `
          <rect x="351" y="${hasKeep ? 44 : 58}" width="27" height="${hasKeep ? 100 : 86}" fill="url(#tp-stone)" stroke="${hasKeep ? '#a16207' : '#5c5346'}" stroke-width="1.3"/>
          <line x1="351" y1="${hasKeep ? 47 : 61}" x2="378" y2="${hasKeep ? 47 : 61}" stroke="#fde047" stroke-width="1.6"/>
          <rect x="361" y="${hasKeep ? 64 : 78}" width="7" height="12" rx="3.5" fill="#fde68a" stroke="#92400e" stroke-width="0.6"/>
          <polygon points="346,${hasKeep ? 44 : 58} 364.5,${hasKeep ? 20 : 36} 383,${hasKeep ? 44 : 58}" fill="${hasKeep ? 'url(#tp-roof-gold)' : 'url(#tp-roof-blue)'}" stroke="${hasKeep ? '#92400e' : '#172554'}" stroke-width="1.1"/>
          <circle cx="364.5" cy="${hasKeep ? 19 : 35}" r="2.4" fill="#fef08a"/>
          <rect x="502" y="${hasKeep ? 44 : 58}" width="27" height="${hasKeep ? 100 : 86}" fill="url(#tp-stone)" stroke="${hasKeep ? '#a16207' : '#5c5346'}" stroke-width="1.3"/>
          <line x1="502" y1="${hasKeep ? 47 : 61}" x2="529" y2="${hasKeep ? 47 : 61}" stroke="#fde047" stroke-width="1.6"/>
          <rect x="512" y="${hasKeep ? 64 : 78}" width="7" height="12" rx="3.5" fill="#fde68a" stroke="#92400e" stroke-width="0.6"/>
          <polygon points="497,${hasKeep ? 44 : 58} 515.5,${hasKeep ? 20 : 36} 534,${hasKeep ? 44 : 58}" fill="${hasKeep ? 'url(#tp-roof-gold)' : 'url(#tp-roof-blue)'}" stroke="${hasKeep ? '#92400e' : '#172554'}" stroke-width="1.1"/>
          <circle cx="515.5" cy="${hasKeep ? 19 : 35}" r="2.4" fill="#fef08a"/>
          <polygon points="364.5,${hasKeep ? 20 : 36} 381,${hasKeep ? 24 : 40} 364.5,${hasKeep ? 28 : 44}" fill="#fbbf24" class="pano-flag"/>
          <polygon points="515.5,${hasKeep ? 20 : 36} 532,${hasKeep ? 24 : 40} 515.5,${hasKeep ? 28 : 44}" fill="#fbbf24" class="pano-flag"/>
        ` : `
          <rect x="355" y="72" width="22" height="72" fill="url(#tp-stone)" stroke="#5c5346" stroke-width="1.2"/>
          <rect x="363" y="88" width="6" height="10" rx="3" fill="#fde68a"/>
          <polygon points="351,72 366,53 381,72" fill="url(#tp-roof-blue)"/>
          <circle cx="366" cy="52" r="2" fill="#fde047"/>
          <rect x="503" y="72" width="22" height="72" fill="url(#tp-stone)" stroke="#5c5346" stroke-width="1.2"/>
          <rect x="511" y="88" width="6" height="10" rx="3" fill="#fde68a"/>
          <polygon points="499,72 514,53 529,72" fill="url(#tp-roof-blue)"/>
          <circle cx="514" cy="52" r="2" fill="#fde047"/>
        `}
        <text x="440" y="162" class="pano-lbl">${hasCapitol ? '皇家皇宫' : hasHall ? '议会大厅' : '王国主城'}${hasGrail ? ' · 圣杯' : ''}</text>
      </g>

      <!-- 5. 魔法塔（右侧山崖高耸秘法尖塔 + 星界晶环） -->
      <g class="pano-node ${hasMage2 ? 'built' : 'ghost'}" data-pano-tab="build" data-pano-id="mage_guild_2">
        <title>${hasMage3 ? '魔法塔 III 级（已解锁 4 大 3 阶禁咒与次元之门）' : hasMage2 ? '魔法塔 II 级（已解锁 2 阶法术与回城术）' : '空地：建造【魔法塔 II/III】解锁高阶魔法'}</title>
        <ellipse cx="574" cy="147" rx="25" ry="4.5" fill="#0d1b0e" opacity="0.38"/>
        <rect x="558" y="${hasMage3 ? 46 : 64}" width="32" height="${hasMage3 ? 100 : 82}" fill="url(#tp-stone)" stroke="#4c1d95" stroke-width="1.3"/>
        <line x1="558" y1="${hasMage3 ? 50 : 68}" x2="590" y2="${hasMage3 ? 50 : 68}" stroke="#e9d5ff" stroke-width="1.5"/>
        <polygon points="549,${hasMage3 ? 46 : 64} 574,${hasMage3 ? 15 : 35} 599,${hasMage3 ? 46 : 64}" fill="url(#tp-roof-purple)" stroke="#e9d5ff" stroke-width="1.1"/>
        ${hasMage3 ? '<ellipse cx="574" cy="13" rx="14" ry="5" fill="none" stroke="#fde047" stroke-width="1.1" opacity="0.85"/>' : ''}
        ${hasMage2 ? `<circle cx="574" cy="${hasMage3 ? 13 : 32}" r="${hasMage3 ? 13 : 9}" fill="#e879f9" opacity="0.30"/>` : ''}
        <circle cx="574" cy="${hasMage3 ? 13 : 32}" r="${hasMage3 ? 6.5 : 4.5}" fill="#f0abfc" stroke="#fff" stroke-width="1" class="${hasMage2 ? 'pano-orb-glow' : ''}" filter="url(#tp-glow)"/>
        <rect x="569" y="84" width="10" height="16" rx="5" fill="#d8b4fe" stroke="#6b21a8" stroke-width="0.8"/>
        <text x="574" y="162" class="pano-lbl">${hasMage3 ? '魔法塔 III' : hasMage2 ? '魔法塔 II' : '魔法塔'}</text>
      </g>

      <!-- 6. 王国市场（右中彩帐商行 + 金币货摊） -->
      <g class="pano-node ${hasMarket ? 'built' : 'ghost'}" data-pano-tab="market" data-pano-id="marketplace">
        <title>${hasMarket ? '王国市场（点击交易资源）' : '空地：建造【王国市场】开放资源交易'}</title>
        <ellipse cx="672" cy="149" rx="46" ry="5.5" fill="#0d1b0e" opacity="0.38"/>
        <rect x="634" y="120" width="76" height="28" fill="#efe3c8" stroke="#78350f" stroke-width="1.2"/>
        <polygon points="627,121 672,96 717,121" fill="#d97706" stroke="#78350f" stroke-width="1.2"/>
        <path d="M645,120 L654,105 L663,120 M681,120 L690,105 L699,120" fill="#fef3c7" opacity="0.90"/>
        <line x1="628" y1="121" x2="716" y2="121" stroke="#fde047" stroke-width="1.3"/>
        <line x1="672" y1="96" x2="672" y2="84" stroke="#fde047" stroke-width="1.3"/>
        <polygon points="672,84 685,88 672,92" fill="#f59e0b" class="pano-flag"/>
        <circle cx="655" cy="138" r="5.5" fill="url(#tp-gold-sheen)" stroke="#92400e" stroke-width="0.7"/>
        <circle cx="688" cy="138" r="5.5" fill="url(#tp-gold-sheen)" stroke="#92400e" stroke-width="0.7"/>
        <text x="672" y="164" class="pano-lbl">市场</text>
      </g>

      <!-- 7. 皇家铁匠铺（最右熔炉红光 + 石烟囱袅袅青烟） -->
      <g class="pano-node ${hasSmith ? 'built' : 'ghost'}" data-pano-tab="market" data-pano-id="blacksmith">
        <title>${hasSmith ? '皇家铁匠铺（点击购置战争器械）' : '空地：建造【皇家铁匠铺】购置弩车与急救帐篷'}</title>
        <ellipse cx="781" cy="151" rx="42" ry="5.5" fill="#0d1b0e" opacity="0.40"/>
        <rect x="748" y="114" width="66" height="36" fill="#6b635b" stroke="#292524" stroke-width="1.4"/>
        <rect x="794" y="84" width="14" height="32" fill="#57534e" stroke="#292524" stroke-width="1.2"/>
        <polygon points="741,115 781,94 821,115" fill="#3f3f46" stroke="#18181b" stroke-width="1.3"/>
        <circle cx="779" cy="141" r="17" fill="url(#tp-win-glow)" opacity="${hasSmith ? '0.72' : '0.2'}"/>
        <path d="M766,150 V132 A13,12 0 0,1 792,132 V150 Z" fill="#ea580c" stroke="#451a03" stroke-width="1"/>
        <ellipse cx="779" cy="143" rx="8.5" ry="6" fill="#fde047" filter="url(#tp-glow)"/>
        ${hasSmith ? '<g class="pano-smoke"><circle cx="801" cy="77" r="5" fill="#e7e5e4" fill-opacity="0.50"/><circle cx="807" cy="67" r="7.5" fill="#d6d3d1" fill-opacity="0.34"/></g>' : ''}
        <text x="781" y="164" class="pano-lbl">铁匠铺</text>
      </g>
    </svg>
    ${wk ? `<div class="town-pano-week">✦ 天象：<b>${wk.name}</b>${state.capturedCastles ? ` · 🏰 要塞×${1 + state.capturedCastles}` : ''}</div>` : (state.capturedCastles ? `<div class="town-pano-week">🏰 统辖要塞：<b>${1 + state.capturedCastles} 座</b></div>` : '')}
    <div class="town-pano-badge" id="pano-live-tip" data-default="已建成设施 <b>${builtCount}</b>/12 · 悬停或点击全景建筑快捷直达">已建成设施 <b>${builtCount}</b>/12 · 悬停或点击全景建筑快捷直达</div>
  </div>`;
}
