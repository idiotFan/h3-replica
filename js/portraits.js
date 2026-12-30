// ================= 商业级中世纪奇幻鎏金纹章肖像（4 职业英雄 + 16 兵种精雕矢量纹章） =================
// 零网络/外部依赖、确定性唯一渐变 ID，兼顾 15px 队列微缩辨识度与 46px 招募/英雄栏商业级华丽质感。

const HERO_PORTRAITS = {
  // 圣殿骑士：18px 圆形名册锐利轮廓与 72px 英雄面板暖金绘画轮廓光双尺度精雕（飞翼银钢重盔 + 深暗护目槽 + 鎏金十字额冠）
  paladin: `<svg viewBox="0 0 40 40" shape-rendering="geometricPrecision" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-pal-bg" cx="50%" cy="36%" r="68%"><stop offset="0%" stop-color="#3168cf"/><stop offset="56%" stop-color="#152b63"/><stop offset="100%" stop-color="#070e1f"/></radialGradient>` +
      `<radialGradient id="hp-pal-rim" cx="50%" cy="38%" r="44%"><stop offset="0%" stop-color="#fef08a" stop-opacity="0.44"/><stop offset="55%" stop-color="#60a5fa" stop-opacity="0.22"/><stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-pal-keyrim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb" stop-opacity="0.44"/><stop offset="42%" stop-color="#fde68a" stop-opacity="0.14"/><stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="hp-pal-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="42%" stop-color="#f7ca44"/><stop offset="78%" stop-color="#c98512"/><stop offset="100%" stop-color="#7c4706"/></linearGradient>` +
      `<linearGradient id="hp-pal-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fffef0" stop-opacity="0.88"/><stop offset="50%" stop-color="#f5c542" stop-opacity="0.38"/><stop offset="100%" stop-color="#fef08a" stop-opacity="0.72"/></linearGradient>` +
      `<linearGradient id="hp-pal-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#dce6f2"/><stop offset="74%" stop-color="#8b9db5"/><stop offset="100%" stop-color="#3b495e"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-pal-bg)"/>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-pal-keyrim)"/>` +
    `<circle cx="20" cy="17.5" r="15.5" fill="url(#hp-pal-rim)"/>` +
    `<path d="M9.6 10.6a12.8 12.8 0 0120.8 0" fill="none" stroke="#fef08a" stroke-width="0.6" stroke-dasharray="2 2.2" opacity="0.54"/>` +
    `<path d="M5 38c1.5-6.5 6.5-9.5 15-9.5s13.5 3 15 9.5z" fill="#1d4ed8" stroke="url(#hp-pal-gold)" stroke-width="1.45"/>` +
    `<path d="M7 35c1.8-4 5-6 8.5-6.5l2 5.5H7zm26 0c-1.8-4-5-6-8.5-6.5l-2 5.5H33z" fill="url(#hp-pal-steel)" stroke="url(#hp-pal-gold)" stroke-width="1.0"/>` +
    `<path d="M7.6 34.4c1.6-3.2 4.3-4.9 7.2-5.4M32.4 34.4c-1.6-3.2-4.3-4.9-7.2-5.4" fill="none" stroke="#fffef0" stroke-width="0.85" opacity="0.92" stroke-linecap="round"/>` +
    `<path d="M12.0 32.0Q20 35.8 28.0 32.0L26.6 36.2Q20 38.4 13.4 36.2z" fill="url(#hp-pal-steel)" stroke="url(#hp-pal-gold)" stroke-width="0.95" stroke-linejoin="round"/>` +
    `<path d="M13.2 32.8Q20 35.7 26.8 32.8" fill="none" stroke="#fffef5" stroke-width="0.8" opacity="0.94" stroke-linecap="round"/>` +
    `<polygon points="20,32.7 21.8,34.6 20,36.4 18.2,34.6" fill="url(#hp-pal-gold)" stroke="#5c2808" stroke-width="0.55"/><circle cx="19.7" cy="34.2" r="0.45" fill="#ffffff"/>` +
    `<path d="M9.5 17.5L4.5 9.8l7.2 3.1L10 17.5zm21 0L35.5 9.8l-7.2 3.1L30 17.5zM20 5.3l9.7 4.7v8.5c0 6.6-3.8 11.4-9.7 14.2-5.9-2.8-9.7-7.6-9.7-14.2V10L20 5.3z" fill="none" stroke="#060d1f" stroke-width="2.4" stroke-linejoin="round" opacity="0.78"/>` +
    `<path d="M9.5 17.5L4.5 9.8l7.2 3.1L10 17.5zm21 0L35.5 9.8l-7.2 3.1L30 17.5z" fill="url(#hp-pal-gold)" stroke="#5c2808" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<path d="M5.7 10.9l5.0 2.2M34.3 10.9l-5.0 2.2" stroke="#fffef0" stroke-width="0.8" opacity="0.94" stroke-linecap="round"/>` +
    `<path d="M20 5.3l9.7 4.7v8.5c0 6.6-3.8 11.4-9.7 14.2-5.9-2.8-9.7-7.6-9.7-14.2V10L20 5.3z" fill="url(#hp-pal-steel)" stroke="url(#hp-pal-gold)" stroke-width="1.65" stroke-linejoin="round"/>` +
    `<path d="M20 6.2l8.6 4.2v7.8c0 5.8-3.4 10.2-8.6 12.8" fill="#0b1326" opacity="0.26"/>` +
    `<path d="M11.3 18.4v-7.7L20 6.3" fill="none" stroke="#fffef0" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.96"/>` +
    `<path d="M28.8 11.2v7.0c0 4.6-2.4 8.5-6.2 11.0" fill="none" stroke="#93c5fd" stroke-width="0.75" stroke-linecap="round" opacity="0.62"/>` +
    `<path d="M11.9 16.1h16.2v4.3H11.9z" fill="#040914" stroke="#f7ca44" stroke-width="0.65"/>` +
    `<path d="M14.7 18.2h3.9M21.4 18.2h3.9" stroke="#7dd3fc" stroke-width="2.45" stroke-linecap="round"/>` +
    `<path d="M15.4 18.2h2.6M22.0 18.2h2.6" stroke="#fffef5" stroke-width="1.15" stroke-linecap="round"/>` +
    `<path d="M20 7.2v23.0M13.8 13.0h12.4" stroke="url(#hp-pal-gold)" stroke-width="1.95" stroke-linecap="round"/>` +
    `<path d="M20 7.9v21.6" stroke="#fffef2" stroke-width="0.65" opacity="0.82"/>` +
    `<polygon points="20,9.2 22.3,12.5 20,15.3 17.7,12.5" fill="#fef08a" stroke="#78350f" stroke-width="0.7"/>` +
    `<circle cx="19.6" cy="11.7" r="0.55" fill="#ffffff"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-pal-gold)" stroke-width="1.5"/>` +
    `<rect x="2.4" y="2.4" width="35.2" height="35.2" rx="4.2" fill="none" stroke="#070d1c" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.1" y="3.1" width="33.8" height="33.8" rx="3.7" fill="none" stroke="url(#hp-pal-bevel)" stroke-width="0.72"/>` +
    `<path d="M5.4 1.6h8.8M36.4 31.2v3.2c0 1.1-.9 2.0-2.0 2.0h-3.2" fill="none" stroke="#fffef5" stroke-width="0.75" stroke-linecap="round" opacity="0.88"/>` +
    `<path d="M3.4 8.6V5.0c0-.9.7-1.6 1.6-1.6h3.6M36.6 8.6V5.0c0-.9-.7-1.6-1.6-1.6h-3.6M3.4 31.4V35c0 .9.7 1.6 1.6 1.6h3.6M36.6 31.4V35c0 .9-.7 1.6-1.6 1.6h-3.6" fill="none" stroke="url(#hp-pal-gold)" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M16.2 2.4Q20 0.8 23.8 2.4" fill="none" stroke="#fff8cc" stroke-width="0.85" stroke-linecap="round"/>` +
    `<polygon points="4.6,3.4 5.7,4.6 4.6,5.8 3.5,4.6" fill="#fff8cc"/><polygon points="35.4,3.4 36.5,4.6 35.4,5.8 34.3,4.6" fill="#fff8cc"/>` +
    `<polygon points="4.6,34.2 5.7,35.4 4.6,36.6 3.5,35.4" fill="#fde047"/><polygon points="35.4,34.2 36.5,35.4 35.4,36.6 34.3,35.4" fill="#fde047"/>` +
    `</svg>`,

  // 奥术大法师：18px 圆形名册尖顶兜帽剪影与 72px 英雄面板暖金/秘法蓝双轮廓光双尺度精雕
  archmage: `<svg viewBox="0 0 40 40" shape-rendering="geometricPrecision" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-mag-bg" cx="50%" cy="34%" r="68%"><stop offset="0%" stop-color="#7c3aed"/><stop offset="54%" stop-color="#2e1065"/><stop offset="100%" stop-color="#090416"/></radialGradient>` +
      `<radialGradient id="hp-mag-rim" cx="50%" cy="36%" r="44%"><stop offset="0%" stop-color="#f0abfc" stop-opacity="0.46"/><stop offset="55%" stop-color="#38bdf8" stop-opacity="0.22"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-mag-keyrim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef3c7" stop-opacity="0.36"/><stop offset="44%" stop-color="#e879f9" stop-opacity="0.16"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="hp-mag-cloak" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a78bfa"/><stop offset="48%" stop-color="#6d28d9"/><stop offset="100%" stop-color="#240b52"/></linearGradient>` +
      `<linearGradient id="hp-mag-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="46%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#8c4d08"/></linearGradient>` +
      `<linearGradient id="hp-mag-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5d0fe" stop-opacity="0.88"/><stop offset="50%" stop-color="#c084fc" stop-opacity="0.40"/><stop offset="100%" stop-color="#fef08a" stop-opacity="0.72"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-mag-bg)"/>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-mag-keyrim)"/>` +
    `<circle cx="20" cy="17.5" r="15.5" fill="url(#hp-mag-rim)"/>` +
    `<circle cx="20" cy="18" r="13.8" fill="none" stroke="#d8b4fe" stroke-width="0.75" stroke-dasharray="2.5 2.5" opacity="0.58"/>` +
    `<circle cx="8.5" cy="11" r="1.05" fill="#f5d0fe" opacity="0.88"/><circle cx="32" cy="12" r="1.25" fill="#7dd3fc" opacity="0.92"/><circle cx="31" cy="24" r="0.95" fill="#fde047" opacity="0.86"/>` +
    `<path d="M5.5 38L11 26h18l5.5 12z" fill="#3b0764" stroke="url(#hp-mag-gold)" stroke-width="1.45"/>` +
    `<path d="M6.8 36.2c2.2-4.2 5.2-6.8 9.2-7.6l1.4 4.2H6.8zm26.4 0c-2.2-4.2-5.2-6.8-9.2-7.6l-1.4 4.2h10.6z" fill="url(#hp-mag-cloak)" stroke="url(#hp-mag-gold)" stroke-width="0.95" stroke-linejoin="round"/>` +
    `<path d="M7.8 35.0c1.9-3.2 4.3-5.1 7.4-5.7M32.2 35.0c-1.9-3.2-4.3-5.1-7.4-5.7" fill="none" stroke="#fffbeb" stroke-width="0.82" opacity="0.90" stroke-linecap="round"/>` +
    `<path d="M20 4.2L8.2 30.8h23.6L20 4.2z" fill="none" stroke="#080214" stroke-width="2.6" stroke-linejoin="round" opacity="0.80"/>` +
    `<path d="M20 4.2L8.2 30.8h23.6L20 4.2z" fill="url(#hp-mag-cloak)" stroke="#f5d0fe" stroke-width="1.55" stroke-linejoin="round"/>` +
    `<path d="M20 5.1L9.4 29.6" fill="none" stroke="#fffbeb" stroke-width="1.2" opacity="0.92" stroke-linecap="round"/>` +
    `<path d="M20 5.4l10.2 24H20z" fill="#12062b" opacity="0.24"/>` +
    `<path d="M20.6 6.2l9.5 22.8" fill="none" stroke="#7dd3fc" stroke-width="0.8" opacity="0.72" stroke-linecap="round"/>` +
    `<path d="M20 11.4c-4.7 0-7.7 4.2-7.7 9.3 0 4.9 3.3 8.0 7.7 8.0s7.7-3.1 7.7-8.0c0-5.1-3-9.3-7.7-9.3z" fill="#050210" stroke="url(#hp-mag-gold)" stroke-width="1.35"/>` +
    `<ellipse cx="16.9" cy="20.2" rx="2.55" ry="1.45" fill="#38bdf8"/><circle cx="16.9" cy="20.2" r="1.05" fill="#ffffff"/>` +
    `<ellipse cx="23.1" cy="20.2" rx="2.55" ry="1.45" fill="#38bdf8"/><circle cx="23.1" cy="20.2" r="1.05" fill="#ffffff"/>` +
    `<polygon points="20,6.8 23.3,11.9 20,16.0 16.7,11.9" fill="#fef08a" stroke="#5c2808" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<polygon points="20,8.2 21.8,11.9 20,14.3 18.2,11.9" fill="#fffbeb" opacity="0.75"/>` +
    `<circle cx="19.5" cy="10.7" r="0.72" fill="#ffffff"/>` +
    `<path d="M12.0 32.5h16.0" stroke="url(#hp-mag-gold)" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M13.4 31.8h13.2" stroke="#fffef5" stroke-width="0.68" opacity="0.88" stroke-linecap="round"/>` +
    `<polygon points="20,29.2 22.8,32.5 20,35.8 17.2,32.5" fill="#e879f9" stroke="#fef08a" stroke-width="0.85"/><circle cx="19.6" cy="31.9" r="0.58" fill="#ffffff"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-mag-gold)" stroke-width="1.5"/>` +
    `<rect x="2.4" y="2.4" width="35.2" height="35.2" rx="4.2" fill="none" stroke="#0b0518" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.1" y="3.1" width="33.8" height="33.8" rx="3.7" fill="none" stroke="url(#hp-mag-bevel)" stroke-width="0.72"/>` +
    `<path d="M5.4 1.6h8.8M36.4 31.2v3.2c0 1.1-.9 2.0-2.0 2.0h-3.2" fill="none" stroke="#fdf4ff" stroke-width="0.75" stroke-linecap="round" opacity="0.88"/>` +
    `<path d="M3.4 8.6V5.0c0-.9.7-1.6 1.6-1.6h3.6M36.6 8.6V5.0c0-.9-.7-1.6-1.6-1.6h-3.6M3.4 31.4V35c0 .9.7 1.6 1.6 1.6h3.6M36.6 31.4V35c0 .9-.7 1.6-1.6 1.6h-3.6" fill="none" stroke="url(#hp-mag-gold)" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M16.2 2.4Q20 0.8 23.8 2.4" fill="none" stroke="#f5d0fe" stroke-width="0.85" stroke-linecap="round"/>` +
    `<polygon points="4.6,3.4 5.7,4.6 4.6,5.8 3.5,4.6" fill="#f5d0fe"/><polygon points="35.4,3.4 36.5,4.6 35.4,5.8 34.3,4.6" fill="#f5d0fe"/>` +
    `<polygon points="4.6,34.2 5.7,35.4 4.6,36.6 3.5,35.4" fill="#e9d5ff"/><polygon points="35.4,34.2 36.5,35.4 35.4,36.6 34.3,35.4" fill="#e9d5ff"/>` +
    `</svg>`,

  // 翡翠游侠：18px 圆形名册翠林兜帽与金弓锐利分离轮廓 + 72px 英雄面板晨光叶脉精雕
  ranger: `<svg viewBox="0 0 40 40" shape-rendering="geometricPrecision" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-rng-bg" cx="44%" cy="34%" r="68%"><stop offset="0%" stop-color="#227d44"/><stop offset="56%" stop-color="#0d3b21"/><stop offset="100%" stop-color="#04150b"/></radialGradient>` +
      `<radialGradient id="hp-rng-rim" cx="48%" cy="36%" r="44%"><stop offset="0%" stop-color="#fef08a" stop-opacity="0.40"/><stop offset="58%" stop-color="#4ade80" stop-opacity="0.20"/><stop offset="100%" stop-color="#4ade80" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-rng-keyrim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef9c3" stop-opacity="0.40"/><stop offset="44%" stop-color="#86efac" stop-opacity="0.14"/><stop offset="100%" stop-color="#14532d" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="hp-rng-hood" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="48%" stop-color="#15803d"/><stop offset="100%" stop-color="#08381b"/></linearGradient>` +
      `<linearGradient id="hp-rng-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="48%" stop-color="#f5c542"/><stop offset="100%" stop-color="#854408"/></linearGradient>` +
      `<linearGradient id="hp-rng-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#dcfce7" stop-opacity="0.86"/><stop offset="50%" stop-color="#f5c542" stop-opacity="0.38"/><stop offset="100%" stop-color="#86efac" stop-opacity="0.72"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-rng-bg)"/>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-rng-keyrim)"/>` +
    `<circle cx="19.5" cy="17.5" r="15.5" fill="url(#hp-rng-rim)"/>` +
    `<path d="M29.2 7.2c5.7 5.1 5.7 20.0 0 25.0" fill="none" stroke="#04150b" stroke-width="4.2" stroke-linecap="round" opacity="0.82"/>` +
    `<path d="M29.2 7.2c5.7 5.1 5.7 20.0 0 25.0" fill="none" stroke="url(#hp-rng-gold)" stroke-width="2.6" stroke-linecap="round"/>` +
    `<path d="M29.7 8.4c4.5 4.4 4.5 17.8 0 22.4" fill="none" stroke="#fffef0" stroke-width="0.85" opacity="0.88" stroke-linecap="round"/>` +
    `<line x1="29.2" y1="8" x2="29.2" y2="31.5" stroke="#f1f5f9" stroke-width="1.05" opacity="0.90"/>` +
    `<path d="M6 38c1.5-6 6-9.5 13-9.5s11.5 3.5 13 9.5z" fill="#14532d" stroke="url(#hp-rng-gold)" stroke-width="1.4"/>` +
    `<path d="M7.6 35.6c2.0-3.4 5.0-5.4 8.6-5.8l2.8 4.4 2.8-4.4c3.6 0.4 6.6 2.4 8.6 5.8" fill="none" stroke="url(#hp-rng-gold)" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M8.5 34.9c1.8-2.8 4.3-4.3 7.2-4.7M29.5 34.9c-1.8-2.8-4.3-4.3-7.2-4.7" fill="none" stroke="#fffef0" stroke-width="0.72" opacity="0.88" stroke-linecap="round"/>` +
    `<path d="M19 5.8c-7.6 2.2-11.5 9.7-10.5 23.2h21.0C30.5 15.5 26.6 8.0 19 5.8z" fill="none" stroke="#031209" stroke-width="2.6" stroke-linejoin="round" opacity="0.84"/>` +
    `<path d="M19 5.8c-7.6 2.2-11.5 9.7-10.5 23.2h21.0C30.5 15.5 26.6 8.0 19 5.8z" fill="url(#hp-rng-hood)" stroke="#dcfce7" stroke-width="1.5"/>` +
    `<path d="M19 6.5c-6.5 2.1-9.7 8.5-9.3 21.2" fill="none" stroke="#fef9c3" stroke-width="1.25" opacity="0.92" stroke-linecap="round"/>` +
    `<path d="M19 6.8c6.2 2.0 9.4 8.2 9.0 21.6H19z" fill="#052111" opacity="0.26"/>` +
    `<path d="M19 11.2c-4.3 1.2-6.4 5.0-6.2 10.6 0 3.7 2.7 6.3 6.2 6.3s6.2-2.6 6.2-6.3c.2-5.6-1.9-9.4-6.2-10.6z" fill="#03140b" stroke="#86efac" stroke-width="0.9"/>` +
    `<path d="M14.2 21.8c1.2 3.2 2.8 4.8 4.8 4.8s3.6-1.6 4.8-4.8c-1.8-1-3.4-1.4-4.8-1.4s-3 .4-4.8 1.4z" fill="#f2c4a0" stroke="#5c2d16" stroke-width="0.45"/>` +
    `<path d="M15.4 22.3c1.1 1.6 2.2 2.4 3.6 2.4" fill="none" stroke="#fff3e0" stroke-width="0.65" opacity="0.72" stroke-linecap="round"/>` +
    `<path d="M15.1 19.3l2.8.5M22.9 19.3l-2.8.5" stroke="#fef08a" stroke-width="2.25" stroke-linecap="round"/>` +
    `<circle cx="16.7" cy="19.5" r="0.88" fill="#ffffff"/><circle cx="21.3" cy="19.5" r="0.88" fill="#ffffff"/>` +
    `<path d="M10.4 33.6l19.3-13.7" stroke="#04150b" stroke-width="3.0" stroke-linecap="round" opacity="0.72"/>` +
    `<path d="M10.4 33.6l19.3-13.7" stroke="#fef08a" stroke-width="1.7" stroke-linecap="round"/>` +
    `<polygon points="32.2,18.1 27.5,19.3 29.6,22.6" fill="#ffffff" stroke="#1e293b" stroke-width="0.6" stroke-linejoin="round"/>` +
    `<ellipse cx="19" cy="31" rx="3.5" ry="2.2" fill="url(#hp-rng-gold)" stroke="#052e16" stroke-width="0.75"/>` +
    `<circle cx="18.6" cy="30.6" r="0.62" fill="#fffef0"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-rng-gold)" stroke-width="1.5"/>` +
    `<rect x="2.4" y="2.4" width="35.2" height="35.2" rx="4.2" fill="none" stroke="#04190d" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.1" y="3.1" width="33.8" height="33.8" rx="3.7" fill="none" stroke="url(#hp-rng-bevel)" stroke-width="0.72"/>` +
    `<path d="M5.4 1.6h8.8M36.4 31.2v3.2c0 1.1-.9 2.0-2.0 2.0h-3.2" fill="none" stroke="#f0fdf4" stroke-width="0.75" stroke-linecap="round" opacity="0.88"/>` +
    `<path d="M3.4 8.6V5.0c0-.9.7-1.6 1.6-1.6h3.6M36.6 8.6V5.0c0-.9-.7-1.6-1.6-1.6h-3.6M3.4 31.4V35c0 .9.7 1.6 1.6 1.6h3.6M36.6 31.4V35c0 .9-.7 1.6-1.6 1.6h-3.6" fill="none" stroke="url(#hp-rng-gold)" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M16.2 2.4Q20 0.8 23.8 2.4" fill="none" stroke="#dcfce7" stroke-width="0.85" stroke-linecap="round"/>` +
    `<polygon points="4.6,3.4 5.7,4.6 4.6,5.8 3.5,4.6" fill="#bbf7d0"/><polygon points="35.4,3.4 36.5,4.6 35.4,5.8 34.3,4.6" fill="#bbf7d0"/>` +
    `<polygon points="4.6,34.2 5.7,35.4 4.6,36.6 3.5,35.4" fill="#86efac"/><polygon points="35.4,34.2 36.5,35.4 35.4,36.6 34.3,35.4" fill="#86efac"/>` +
    `</svg>`,

  // 绯红战神：18px 圆形名册双象牙弯角重盔霸气轮廓 + 72px 英雄面板炽焰锻钢双轮廓光精雕
  warlord: `<svg viewBox="0 0 40 40" shape-rendering="geometricPrecision" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-war-bg" cx="50%" cy="36%" r="68%"><stop offset="0%" stop-color="#e12d2d"/><stop offset="52%" stop-color="#7f1d1d"/><stop offset="100%" stop-color="#1e0505"/></radialGradient>` +
      `<radialGradient id="hp-war-rim" cx="50%" cy="38%" r="45%"><stop offset="0%" stop-color="#fde047" stop-opacity="0.44"/><stop offset="55%" stop-color="#fb923c" stop-opacity="0.24"/><stop offset="100%" stop-color="#fb923c" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-war-keyrim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a" stop-opacity="0.40"/><stop offset="44%" stop-color="#fb923c" stop-opacity="0.18"/><stop offset="100%" stop-color="#7f1d1d" stop-opacity="0"/></linearGradient>` +
      `<linearGradient id="hp-war-iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="44%" stop-color="#8b9ab0"/><stop offset="78%" stop-color="#475569"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="hp-war-horn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="52%" stop-color="#f5e3be"/><stop offset="100%" stop-color="#9e7f52"/></linearGradient>` +
      `<linearGradient id="hp-war-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="46%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#8c2d0c"/></linearGradient>` +
      `<linearGradient id="hp-war-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff3b0" stop-opacity="0.88"/><stop offset="50%" stop-color="#fb923c" stop-opacity="0.42"/><stop offset="100%" stop-color="#fde047" stop-opacity="0.72"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-war-bg)"/>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-war-keyrim)"/>` +
    `<circle cx="20" cy="17.5" r="15.5" fill="url(#hp-war-rim)"/>` +
    `<circle cx="8.2" cy="24" r="0.95" fill="#fde047" opacity="0.84"/><circle cx="32.2" cy="22" r="1.05" fill="#fb923c" opacity="0.86"/><circle cx="9.6" cy="18.8" r="0.65" fill="#fffbeb" opacity="0.78"/>` +
    `<path d="M5 38c1.8-6.5 6.8-9.5 15-9.5s13.2 3 15 9.5z" fill="#991b1b" stroke="url(#hp-war-gold)" stroke-width="1.5"/>` +
    `<path d="M6.6 36.0c1.9-4.2 5.2-6.4 9.0-6.8l2.2 5.2H6.6zm26.8 0c-1.9-4.2-5.2-6.4-9.0-6.8l-2.2 5.2h11.2z" fill="url(#hp-war-iron)" stroke="url(#hp-war-gold)" stroke-width="1.05" stroke-linejoin="round"/>` +
    `<path d="M7.6 35.2c1.6-3.2 4.3-4.9 7.3-5.4M32.4 35.2c-1.6-3.2-4.3-4.9-7.3-5.4" fill="none" stroke="#fff8cc" stroke-width="0.82" opacity="0.90" stroke-linecap="round"/>` +
    `<circle cx="11.2" cy="33.4" r="0.72" fill="#fef08a"/><circle cx="28.8" cy="33.4" r="0.72" fill="#fef08a"/>` +
    `<path d="M11 16.6C4.5 14.0 3.7 7.6 8.9 4.5c1.5 3.7 3.3 5.5 6.1 6.9zm18 0c6.5-2.6 7.3-9.0 2.1-12.1-1.5 3.7-3.3 5.5-6.1 6.9zM11.1 15.8c0-6.3 17.8-6.3 17.8 0v11.8c0 4.3-3.9 6.9-8.9 6.9s-8.9-2.6-8.9-6.9V15.8z" fill="none" stroke="#180303" stroke-width="2.5" stroke-linejoin="round" opacity="0.84"/>` +
    `<path d="M11 16.6C4.5 14.0 3.7 7.6 8.9 4.5c1.5 3.7 3.3 5.5 6.1 6.9zm18 0c6.5-2.6 7.3-9.0 2.1-12.1-1.5 3.7-3.3 5.5-6.1 6.9z" fill="url(#hp-war-horn)" stroke="#451a03" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<path d="M8.5 6.0c-1.9 2.3-1.2 5.6 1.9 7.8M31.5 6.0c1.9 2.3 1.2 5.6-1.9 7.8" fill="none" stroke="#ffffff" stroke-width="0.9" opacity="0.94" stroke-linecap="round"/>` +
    `<path d="M11.1 15.8c0-6.3 17.8-6.3 17.8 0v11.8c0 4.3-3.9 6.9-8.9 6.9s-8.9-2.6-8.9-6.9V15.8z" fill="url(#hp-war-iron)" stroke="url(#hp-war-gold)" stroke-width="1.7"/>` +
    `<path d="M20 11.2c5.4 0 8.2 2.2 8.2 5.2v10.8c0 3.6-3.2 6.0-8.2 6.4z" fill="#0f172a" opacity="0.25"/>` +
    `<path d="M12.2 25.8V15.2c.6-3.2 3.8-4.8 7.6-4.8" fill="none" stroke="#fff8cc" stroke-width="1.25" opacity="0.94" stroke-linecap="round"/>` +
    `<path d="M28.1 16.0v10.2c-.3 2.5-1.8 4.4-4.4 5.5" fill="none" stroke="#fb923c" stroke-width="0.85" opacity="0.78" stroke-linecap="round"/>` +
    `<path d="M11.0 13.8l2.2 1.2M29.0 13.8l-2.2 1.2" stroke="url(#hp-war-gold)" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M20 9.4v24.4" stroke="url(#hp-war-gold)" stroke-width="1.85"/>` +
    `<path d="M12.5 18.4h15.0v4.6H12.5z" fill="#0b0202" stroke="#fbbf24" stroke-width="0.72"/>` +
    `<path d="M14.1 20.7h4.5M21.4 20.7h4.5" stroke="#ff5722" stroke-width="2.55" stroke-linecap="round"/>` +
    `<circle cx="16.7" cy="20.7" r="1.28" fill="#fef08a"/><circle cx="23.3" cy="20.7" r="1.28" fill="#fef08a"/>` +
    `<circle cx="16.7" cy="20.7" r="0.64" fill="#ffffff"/><circle cx="23.3" cy="20.7" r="0.64" fill="#ffffff"/>` +
    `<path d="M12.6 15.1h14.8" stroke="url(#hp-war-gold)" stroke-width="1.8"/>` +
    `<path d="M15.4 27.3h9.2M16.9 30.3h6.2" stroke="#0f172a" stroke-width="2.1" stroke-linecap="round" opacity="0.72"/>` +
    `<path d="M15.4 27.3h9.2M16.9 30.3h6.2" stroke="#f8fafc" stroke-width="1.3" stroke-linecap="round"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-war-gold)" stroke-width="1.5"/>` +
    `<rect x="2.4" y="2.4" width="35.2" height="35.2" rx="4.2" fill="none" stroke="#1e0505" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.1" y="3.1" width="33.8" height="33.8" rx="3.7" fill="none" stroke="url(#hp-war-bevel)" stroke-width="0.72"/>` +
    `<path d="M5.4 1.6h8.8M36.4 31.2v3.2c0 1.1-.9 2.0-2.0 2.0h-3.2" fill="none" stroke="#fffbeb" stroke-width="0.75" stroke-linecap="round" opacity="0.88"/>` +
    `<path d="M3.4 8.6V5.0c0-.9.7-1.6 1.6-1.6h3.6M36.6 8.6V5.0c0-.9-.7-1.6-1.6-1.6h-3.6M3.4 31.4V35c0 .9.7 1.6 1.6 1.6h3.6M36.6 31.4V35c0 .9-.7 1.6-1.6 1.6h-3.6" fill="none" stroke="url(#hp-war-gold)" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M16.2 2.4Q20 0.8 23.8 2.4" fill="none" stroke="#fff3b0" stroke-width="0.85" stroke-linecap="round"/>` +
    `<polygon points="4.6,3.4 5.7,4.6 4.6,5.8 3.5,4.6" fill="#fff3b0"/><polygon points="35.4,3.4 36.5,4.6 35.4,5.8 34.3,4.6" fill="#fff3b0"/>` +
    `<polygon points="4.6,34.2 5.7,35.4 4.6,36.6 3.5,35.4" fill="#fde047"/><polygon points="35.4,34.2 36.5,35.4 35.4,36.6 34.3,35.4" fill="#fde047"/>` +
    `</svg>`,
};

const UNIT_EMBLEMS = {
  // 1. 枪兵（Wave 66 锐利轮廓光：深暗底晕分离 + 棱脊精钢枪尖 + 抛光木杆 + 皇家蓝缎枪缨与鎏金箍，18px/40px 高辨识度）
  pikeman: `<defs>` +
      `<radialGradient id="ue-pk-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#2c4f8e"/><stop offset="66%" stop-color="#112346"/><stop offset="100%" stop-color="#070f21"/></radialGradient>` +
      `<linearGradient id="ue-pk-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#e2e8f0"/><stop offset="72%" stop-color="#7c8ea6"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ue-pk-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="44%" stop-color="#dbeafe"/><stop offset="100%" stop-color="#334155"/></linearGradient>` +
      `<linearGradient id="ue-pk-sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#e6ba74"/><stop offset="52%" stop-color="#965c24"/><stop offset="100%" stop-color="#4e290c"/></linearGradient>` +
      `<linearGradient id="ue-pk-bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#bae6fd"/><stop offset="52%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-pk-bg)" stroke="url(#ue-pk-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#dbeafe" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#e2e8f0" stroke-opacity=".54" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M12 2.4l4.2 7.3-4.2 2.9-4.2-2.9 4.2-7.3z" fill="none" stroke="#050b18" stroke-width="1.95" stroke-linejoin="round" opacity="0.82"/>` +
    `<rect x="11.0" y="11.2" width="2.0" height="9.8" rx="0.9" fill="url(#ue-pk-sh)" stroke="#3e1e08" stroke-width="0.48"/>` +
    `<line x1="11.6" y1="11.6" x2="11.6" y2="20.6" stroke="#fde68a" stroke-width="0.50" opacity="0.70"/>` +
    `<path d="M12 2.6l4.0 7.1-4.0 2.8-4.0-2.8 4.0-7.1z" fill="url(#ue-pk-st)" stroke="#1e293b" stroke-width="0.88" stroke-linejoin="round"/>` +
    `<path d="M12 3.0l3.4 6.5-3.4 2.4z" fill="#0f172a" opacity="0.22"/>` +
    `<path d="M12 3.1v8.7M9.0 9.3l2.7-4.9" stroke="#ffffff" stroke-width="0.92" stroke-linecap="round" opacity="0.96"/>` +
    `<rect x="10.0" y="12.55" width="4.0" height="1.5" rx="0.52" fill="#f7ca44" stroke="#78350f" stroke-width="0.48"/>` +
    `<path d="M6.8 14.35l5.2 1.95 5.2-1.95-1.1 2.6-4.1-1.05-4.1 1.05z" fill="url(#ue-pk-bl)" stroke="#eff6ff" stroke-width="0.68" stroke-linejoin="round"/>` +
    `<circle cx="12" cy="13.30" r="0.52" fill="#ffffff"/>`,

  // 2. 禁卫戟兵（珐琅收藏级鎏金斜框 + 精锻棱脊鎏金月刃长戟 + 精钢反手破甲钩 + 皇家蓝金流苏）
  pikeman2: `<defs>` +
      `<radialGradient id="ue-pk2-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#1e3a6e"/><stop offset="68%" stop-color="#0d1b38"/><stop offset="100%" stop-color="#060d1f"/></radialGradient>` +
      `<linearGradient id="ue-pk2-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="34%" stop-color="#fde047"/><stop offset="72%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-pk2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="38%" stop-color="#f7ca44"/><stop offset="76%" stop-color="#c98512"/><stop offset="100%" stop-color="#784208"/></linearGradient>` +
      `<linearGradient id="ue-pk2-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#475569"/></linearGradient>` +
      `<linearGradient id="ue-pk2-sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#d99a4a"/><stop offset="50%" stop-color="#8b4513"/><stop offset="100%" stop-color="#4e2308"/></linearGradient>` +
      `<linearGradient id="ue-pk2-bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="55%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-pk2-bg)" stroke="url(#ue-pk2-rim)" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="9.6" fill="none" stroke="#fef08a" stroke-opacity=".30" stroke-width="0.45"/>` +
    `<path d="M5.2 5.4A9.5 9.5 0 0117.4 4.2" fill="none" stroke="#ffffff" stroke-opacity=".80" stroke-width="0.74" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fef08a" stroke-opacity=".50" stroke-width="0.60" stroke-linecap="round"/>` +
    `<rect x="10.9" y="10.5" width="2.2" height="10.6" rx="1" fill="url(#ue-pk2-sh)" stroke="#451a03" stroke-width="0.5"/>` +
    `<path d="M11.6 10.8v10" stroke="#fde68a" stroke-width="0.45" opacity="0.6"/>` +
    `<path d="M11.4 9.2C6.8 8.7 4.6 11.1 4.2 14.6c2.4-1.0 4.8-0.6 7.2 1.2z" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.82" stroke-linejoin="round"/>` +
    `<path d="M4.9 14.0C5.5 11.4 7.4 9.8 10.6 9.8" fill="none" stroke="#ffffff" stroke-width="1.0" stroke-linecap="round" opacity="0.94"/>` +
    `<path d="M7.8 12.1l2.6-0.5v2.2l-2.6-0.5z" fill="#78350f" opacity="0.35"/>` +
    `<path d="M12.6 11.0l5.4-2.3-1.7 4.4-3.7-0.2z" fill="url(#ue-pk2-st)" stroke="#334155" stroke-width="0.72" stroke-linejoin="round"/>` +
    `<path d="M13.2 11.2l4.1-1.7" stroke="#ffffff" stroke-width="0.78" stroke-linecap="round" opacity="0.92"/>` +
    `<path d="M12 2.2l3.5 7.0-3.5 2.6-3.5-2.6L12 2.2z" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<path d="M12 2.6l2.9 6.5-2.9 2.2z" fill="#78350f" opacity="0.24"/>` +
    `<path d="M12 2.8v8.4" stroke="#fffef2" stroke-width="0.92" opacity="0.96"/>` +
    `<circle cx="12" cy="3.1" r="0.55" fill="#ffffff"/>` +
    `<rect x="9.6" y="13.6" width="4.8" height="1.7" rx="0.6" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.55"/>` +
    `<circle cx="11.1" cy="14.45" r="0.48" fill="#fffbeb"/><circle cx="12.9" cy="14.45" r="0.48" fill="#fffbeb"/>` +
    `<path d="M6.6 15.8l5.4 2.1 5.4-2.1-1.0 2.5-4.4-1.0-4.4 1.0z" fill="url(#ue-pk2-bl)" stroke="#fde68a" stroke-width="0.6" stroke-linejoin="round"/>`,

  // 3. 弓箭手（Wave 66 锐利轮廓光：林翠银钢斜框 + 亮翠紫杉弯弓 + 鎏金弓把 + 高对比棱面精钢箭）
  archer: `<defs>` +
      `<radialGradient id="ue-ar-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#1f5e3d"/><stop offset="66%" stop-color="#0c2d1b"/><stop offset="100%" stop-color="#04140b"/></radialGradient>` +
      `<linearGradient id="ue-ar-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#e2e8f0"/><stop offset="72%" stop-color="#7c8ea6"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ue-ar-wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dcfce7"/><stop offset="46%" stop-color="#22c55e"/><stop offset="100%" stop-color="#14532d"/></linearGradient>` +
      `<linearGradient id="ue-ar-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="50%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#475569"/></linearGradient>` +
      `<linearGradient id="ue-ar-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="52%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#92400e"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-ar-bg)" stroke="url(#ue-ar-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#bbf7d0" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#e2e8f0" stroke-opacity=".54" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M8.4 4.0c5.8 2.0 8.0 5.8 8.0 8.0s-2.2 6.0-8.0 8.0" fill="none" stroke="#031a0c" stroke-width="3.4" stroke-linecap="round"/>` +
    `<path d="M8.4 4.0c5.8 2.0 8.0 5.8 8.0 8.0s-2.2 6.0-8.0 8.0" fill="none" stroke="url(#ue-ar-wd)" stroke-width="2.1" stroke-linecap="round"/>` +
    `<path d="M9.1 4.8c4.9 1.8 6.7 5.0 6.7 7.2s-1.8 5.4-6.7 7.2" fill="none" stroke="#f0fdf4" stroke-width="0.72" stroke-linecap="round" opacity="0.94"/>` +
    `<rect x="15.1" y="10.1" width="2.2" height="3.8" rx="0.82" fill="url(#ue-ar-gd)" stroke="#78350f" stroke-width="0.50"/>` +
    `<circle cx="8.3" cy="4.1" r="1.0" fill="url(#ue-ar-gd)"/><circle cx="8.3" cy="19.9" r="1.0" fill="url(#ue-ar-gd)"/>` +
    `<line x1="8.3" y1="4.7" x2="8.3" y2="19.3" stroke="#ffffff" stroke-width="1.08" opacity="0.95"/>` +
    `<rect x="4.4" y="11.15" width="14.0" height="1.7" rx="0.78" fill="url(#ue-ar-gd)" stroke="#451a03" stroke-width="0.42"/>` +
    `<line x1="5.1" y1="11.68" x2="17.6" y2="11.68" stroke="#ffffff" stroke-width="0.54" opacity="0.94"/>` +
    `<polygon points="21.0,12 16.4,9.2 17.5,12 16.4,14.8" fill="url(#ue-ar-st)" stroke="#0f172a" stroke-width="0.68" stroke-linejoin="round"/>` +
    `<line x1="17.2" y1="12" x2="20.2" y2="12" stroke="#ffffff" stroke-width="0.72"/>` +
    `<path d="M4.0 10.0l2.4 2.0-2.4 2.0M5.8 10.2l2.0 1.8-2.0 1.8" fill="none" stroke="#86efac" stroke-width="1.22" stroke-linecap="round" stroke-linejoin="round"/>`,

  // 4. 神射手（珐琅翠绒鎏金斜框 + 翡翠鎏金复合反曲战弓 + 棱面精钢双重炽金连矢）
  archer2: `<defs>` +
      `<radialGradient id="ue-ar2-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#14452c"/><stop offset="68%" stop-color="#082416"/><stop offset="100%" stop-color="#03120a"/></radialGradient>` +
      `<linearGradient id="ue-ar2-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="34%" stop-color="#fde047"/><stop offset="72%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-ar2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff9c4"/><stop offset="45%" stop-color="#f5c542"/><stop offset="100%" stop-color="#92400e"/></linearGradient>` +
      `<linearGradient id="ue-ar2-lm" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#86efac"/><stop offset="50%" stop-color="#16a34a"/><stop offset="100%" stop-color="#0b4622"/></linearGradient>` +
      `<linearGradient id="ue-ar2-tip" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="52%" stop-color="#fde68a"/><stop offset="100%" stop-color="#b45309"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-ar2-bg)" stroke="url(#ue-ar2-rim)" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="9.6" fill="none" stroke="#86efac" stroke-opacity=".28" stroke-width="0.45"/>` +
    `<path d="M5.2 5.4A9.5 9.5 0 0117.4 4.2" fill="none" stroke="#ffffff" stroke-opacity=".80" stroke-width="0.74" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fef08a" stroke-opacity=".50" stroke-width="0.60" stroke-linecap="round"/>` +
    `<path d="M8.0 3.3c6.2 1.8 8.8 5.8 8.8 8.7s-2.6 6.9-8.8 8.7" fill="none" stroke="#064e3b" stroke-width="3.0" stroke-linecap="round"/>` +
    `<path d="M8.0 3.3c6.2 1.8 8.8 5.8 8.8 8.7s-2.6 6.9-8.8 8.7" fill="none" stroke="url(#ue-ar2-lm)" stroke-width="2.0" stroke-linecap="round"/>` +
    `<path d="M8.9 4.1c5.3 1.7 7.4 5.2 7.4 7.9s-2.1 6.2-7.4 7.9" fill="none" stroke="#fef08a" stroke-width="0.68" stroke-linecap="round" opacity="0.94"/>` +
    `<circle cx="7.8" cy="3.4" r="1.2" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.48"/>` +
    `<circle cx="7.8" cy="20.6" r="1.2" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.48"/>` +
    `<rect x="15.5" y="9.9" width="2.3" height="4.2" rx="0.85" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.52"/>` +
    `<line x1="7.8" y1="4.0" x2="7.8" y2="20.0" stroke="#f8fafc" stroke-width="1.05" opacity="0.92"/>` +
    `<rect x="3.8" y="8.8" width="14.8" height="1.45" rx="0.7" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.25"/>` +
    `<rect x="3.8" y="13.75" width="14.8" height="1.45" rx="0.7" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.25"/>` +
    `<line x1="4.5" y1="9.22" x2="17.8" y2="9.22" stroke="#fffef2" stroke-width="0.48" opacity="0.92"/>` +
    `<line x1="4.5" y1="14.17" x2="17.8" y2="14.17" stroke="#fffef2" stroke-width="0.48" opacity="0.92"/>` +
    `<path d="M3.4 8.0l2.4 1.5-2.4 1.5M5.3 8.0l2.1 1.5-2.1 1.5M3.4 13.0l2.4 1.5-2.4 1.5M5.3 13.0l2.1 1.5-2.1 1.5" fill="none" stroke="#4ade80" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<polygon points="21.4,9.5 17.2,7.3 18.2,9.5 17.2,11.7" fill="url(#ue-ar2-tip)" stroke="#78350f" stroke-width="0.58" stroke-linejoin="round"/>` +
    `<polygon points="21.4,14.5 17.2,12.3 18.2,14.5 17.2,16.7" fill="url(#ue-ar2-tip)" stroke="#78350f" stroke-width="0.58" stroke-linejoin="round"/>` +
    `<line x1="18.0" y1="9.5" x2="20.6" y2="9.5" stroke="#ffffff" stroke-width="0.62"/><line x1="18.0" y1="14.5" x2="20.6" y2="14.5" stroke="#ffffff" stroke-width="0.62"/>`,

  // 5. 狮鹫（Wave 66 锐利轮廓光：靛金银钢斜框 + 深暗描边浮雕金羽双层展翼 + 锐利琥珀鹰目）
  griffin: `<defs>` +
      `<radialGradient id="ue-gr-bg" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#344578"/><stop offset="66%" stop-color="#152040"/><stop offset="100%" stop-color="#080c1c"/></radialGradient>` +
      `<linearGradient id="ue-gr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#e2e8f0"/><stop offset="72%" stop-color="#7c8ea6"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ue-gr-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef5"/><stop offset="38%" stop-color="#fbc53c"/><stop offset="80%" stop-color="#c25e0a"/><stop offset="100%" stop-color="#6c2d06"/></linearGradient>` +
      `<linearGradient id="ue-gr-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#d97706"/><stop offset="100%" stop-color="#6c2d06"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-gr-bg)" stroke="url(#ue-gr-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#fef08a" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#e2e8f0" stroke-opacity=".54" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M3.4 16.4C5.7 9.8 9.4 7.3 12.9 7.3c2.2 0 4.4 0.7 7.8-2.4-1.1 5.0-3.8 7.9-7.6 8.8 2.5 0.7 4.6 0.2 6.4-0.7-2.0 4.1-5.8 6.3-10.8 5.6-2.2-0.4-4.1-1.0-5.3-2.2z" fill="none" stroke="#060a16" stroke-width="1.9" stroke-linejoin="round" opacity="0.80"/>` +
    `<path d="M3.4 16.4C5.7 9.8 9.4 7.3 12.9 7.3c2.2 0 4.4 0.7 7.8-2.4-1.1 5.0-3.8 7.9-7.6 8.8 2.5 0.7 4.6 0.2 6.4-0.7-2.0 4.1-5.8 6.3-10.8 5.6-2.2-0.4-4.1-1.0-5.3-2.2z" fill="url(#ue-gr-wg)" stroke="#78350f" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<path d="M6.1 15.5c3.1-0.4 6.3-1.5 9.5-4.0-1.3 2.6-3.8 4.5-7.3 4.9-0.9 0.1-1.6-0.3-2.2-0.9z" fill="url(#ue-gr-sh)" opacity="0.46"/>` +
    `<path d="M6.3 12.8c2.8-2.3 5.9-3.3 9.7-3.1M7.5 15.0c2.6-1.3 5.2-2.0 8.3-2.0" fill="none" stroke="#ffffff" stroke-width="0.95" stroke-linecap="round" opacity="0.96"/>` +
    `<circle cx="11.9" cy="10.6" r="1.42" fill="#0f172a" stroke="#fef08a" stroke-width="0.52"/><circle cx="12.0" cy="10.4" r="0.68" fill="#fde047"/><circle cx="11.7" cy="10.1" r="0.34" fill="#ffffff"/>`,

  // 6. 皇家狮鹫（珐琅宝蓝鎏金斜框 + 圣金三层浮雕羽翼 + 蓝宝石切面皇冠徽）
  griffin2: `<defs>` +
      `<radialGradient id="ue-gr2-bg" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#1e3c78"/><stop offset="68%" stop-color="#0d1c3c"/><stop offset="100%" stop-color="#060e22"/></radialGradient>` +
      `<linearGradient id="ue-gr2-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="34%" stop-color="#fde047"/><stop offset="72%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-gr2-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef5"/><stop offset="35%" stop-color="#fde047"/><stop offset="72%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-gr2-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<radialGradient id="ue-gr2-gem" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="45%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0369a1"/></radialGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-gr2-bg)" stroke="url(#ue-gr2-rim)" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="9.6" fill="none" stroke="#fef08a" stroke-opacity=".32" stroke-width="0.45"/>` +
    `<path d="M5.2 5.4A9.5 9.5 0 0117.4 4.2" fill="none" stroke="#ffffff" stroke-opacity=".82" stroke-width="0.74" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fef08a" stroke-opacity=".50" stroke-width="0.60" stroke-linecap="round"/>` +
    `<path d="M3.2 16.4C5.6 9.4 9.3 6.9 13.0 6.9c2.3 0 4.6 0.7 8.2-2.5-1.1 5.4-4.1 8.4-8.1 9.4 2.7 0.7 4.9 0.2 6.8-0.8-2.0 4.4-6.0 6.6-11.3 5.8-2.2-0.4-4.1-1.1-5.4-2.4z" fill="url(#ue-gr2-wg)" stroke="#78350f" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M5.8 15.6c3.3-0.4 6.8-1.6 10.4-4.3-1.4 2.9-4.1 4.9-8.0 5.3-0.9 0.1-1.7-0.3-2.4-1.0z" fill="url(#ue-gr2-sh)" opacity="0.48"/>` +
    `<path d="M6.2 13.1c2.9-2.5 6.2-3.6 10.3-3.3M7.2 15.3c2.7-1.4 5.6-2.2 8.9-2.2" fill="none" stroke="#fffef2" stroke-width="0.92" stroke-linecap="round" opacity="0.94"/>` +
    `<path d="M8.4 6.2l1.3-2.8 2.3 1.8 2.3-1.8 1.3 2.8z" fill="url(#ue-gr2-wg)" stroke="#78350f" stroke-width="0.62" stroke-linejoin="round"/>` +
    `<circle cx="9.7" cy="3.2" r="0.58" fill="#ffffff"/><circle cx="14.3" cy="3.2" r="0.58" fill="#ffffff"/>` +
    `<polygon points="12,8.5 13.8,10.3 12,12.1 10.2,10.3" fill="url(#ue-gr2-gem)" stroke="#fffbeb" stroke-width="0.62"/>` +
    `<circle cx="11.5" cy="9.7" r="0.56" fill="#ffffff"/>`,

  // 7. 剑士（Wave 66 锐利轮廓光：深蓝银钢斜框 + 深暗描边精钢斜光鸢盾 + 高对比皇家蓝十字纹与亮铆钉）
  swordsman: `<defs>` +
      `<radialGradient id="ue-sw-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#274b8c"/><stop offset="66%" stop-color="#0f2144"/><stop offset="100%" stop-color="#060d20"/></radialGradient>` +
      `<linearGradient id="ue-sw-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#e2e8f0"/><stop offset="72%" stop-color="#7c8ea6"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ue-sw-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="44%" stop-color="#dbe4f0"/><stop offset="82%" stop-color="#6c7d94"/><stop offset="100%" stop-color="#334155"/></linearGradient>` +
      `<linearGradient id="ue-sw-bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7dd3fc"/><stop offset="52%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-sw-bg)" stroke="url(#ue-sw-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#dbeafe" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#e2e8f0" stroke-opacity=".54" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M12 3.8l6.4 2.5v4.9c0 4.2-2.7 7.3-6.4 8.9-3.7-1.6-6.4-4.7-6.4-8.9V6.3L12 3.8z" fill="none" stroke="#050b18" stroke-width="2.1" stroke-linejoin="round" opacity="0.82"/>` +
    `<path d="M12 3.8l6.4 2.5v4.9c0 4.2-2.7 7.3-6.4 8.9-3.7-1.6-6.4-4.7-6.4-8.9V6.3L12 3.8z" fill="url(#ue-sw-sh)" stroke="#ffffff" stroke-width="1.20" stroke-linejoin="round"/>` +
    `<path d="M12 4.6v14.8c3.2-1.4 5.5-4.2 5.5-8.0V6.8L12 4.6z" fill="#0f172a" opacity="0.22"/>` +
    `<path d="M12 5.1l5.1 2.0v4.2c0 3.3-2.1 5.9-5.1 7.1-3.0-1.2-5.1-3.8-5.1-7.1V7.1L12 5.1z" fill="none" stroke="#ffffff" stroke-width="0.55" opacity="0.84"/>` +
    `<path d="M12 6.3v11.0M8.4 10.4h7.2" stroke="url(#ue-sw-bl)" stroke-width="2.35" stroke-linecap="round"/>` +
    `<path d="M12 6.7v10.2M8.8 10.4h6.4" stroke="#eff6ff" stroke-width="0.68" stroke-linecap="round" opacity="0.94"/>` +
    `<circle cx="7.8" cy="7.6" r="0.52" fill="#ffffff"/><circle cx="16.2" cy="7.6" r="0.52" fill="#e2e8f0"/>`,

  // 8. 十字军圣剑士（珐琅收藏级双层鎏金斜框 + 精钢斜光鸢盾 + 棱脊圣十字 + 切面红宝星徽，零裁边安全留白）
  swordsman2: `<defs>` +
      `<radialGradient id="ue-sw2-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#223b74"/><stop offset="68%" stop-color="#0e1b3c"/><stop offset="100%" stop-color="#060c20"/></radialGradient>` +
      `<linearGradient id="ue-sw2-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="34%" stop-color="#fde047"/><stop offset="72%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-sw2-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="40%" stop-color="#e2e8f0"/><stop offset="76%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient>` +
      `<linearGradient id="ue-sw2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="36%" stop-color="#fde047"/><stop offset="74%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<radialGradient id="ue-sw2-rb" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#fecaca"/><stop offset="42%" stop-color="#ef4444"/><stop offset="100%" stop-color="#7f1d1d"/></radialGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-sw2-bg)" stroke="url(#ue-sw2-rim)" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="9.6" fill="none" stroke="#fef08a" stroke-opacity=".30" stroke-width="0.45"/>` +
    `<path d="M5.2 5.4A9.5 9.5 0 0117.4 4.2" fill="none" stroke="#ffffff" stroke-opacity=".82" stroke-width="0.74" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fef08a" stroke-opacity=".50" stroke-width="0.60" stroke-linecap="round"/>` +
    `<path d="M12 3.3l7.0 2.8v5.2c0 4.5-3.0 7.9-7.0 9.4-4.0-1.5-7.0-4.9-7.0-9.4V6.1L12 3.3z" fill="url(#ue-sw2-sh)" stroke="url(#ue-sw2-gd)" stroke-width="1.45" stroke-linejoin="round"/>` +
    `<path d="M12 4.1v15.8c3.5-1.4 6.1-4.5 6.1-8.5V6.6L12 4.1z" fill="#0f172a" opacity="0.18"/>` +
    `<path d="M5.8 6.8L11.7 4.4" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.88" stroke-linecap="round"/>` +
    `<path d="M12 4.6l5.6 2.2v4.5c0 3.7-2.4 6.5-5.6 7.8-3.2-1.3-5.6-4.1-5.6-7.8V6.8L12 4.6z" fill="none" stroke="#fef08a" stroke-width="0.58" opacity="0.88"/>` +
    `<path d="M10.9 5.9h2.2l-0.35 3.6 3.35-0.35v2.2l-3.35-0.35 0.35 6.7h-2.2l0.35-6.7-3.35 0.35v-2.2l3.35 0.35z" fill="url(#ue-sw2-gd)" stroke="#78350f" stroke-width="0.50" stroke-linejoin="round"/>` +
    `<path d="M12 6.3v11.0M8.4 10.3h7.2" stroke="#fffef2" stroke-width="0.68" opacity="0.94"/>` +
    `<polygon points="12,8.3 14.0,10.3 12,12.3 10.0,10.3" fill="url(#ue-sw2-rb)" stroke="#fffef2" stroke-width="0.65"/>` +
    `<circle cx="11.5" cy="9.7" r="0.55" fill="#ffffff"/>` +
    `<circle cx="7.4" cy="7.4" r="0.52" fill="#fffef2"/><circle cx="16.6" cy="7.4" r="0.52" fill="#fef08a"/>`,

  // 9. 骑士（Wave 66 锐利轮廓光：深蓝银钢斜框 + 深暗描边皇蓝精钢骑枪 + 皇家蓝旌旗 + 鎏金护手盘）
  champion: `<defs>` +
      `<radialGradient id="ue-ch-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#264b90"/><stop offset="66%" stop-color="#0f1f42"/><stop offset="100%" stop-color="#060c1f"/></radialGradient>` +
      `<linearGradient id="ue-ch-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#e2e8f0"/><stop offset="72%" stop-color="#7c8ea6"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ue-ch-bl" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#1e3a8a"/><stop offset="44%" stop-color="#3b82f6"/><stop offset="80%" stop-color="#dbeafe"/><stop offset="100%" stop-color="#ffffff"/></linearGradient>` +
      `<linearGradient id="ue-ch-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="50%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#92400e"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-ch-bg)" stroke="url(#ue-ch-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#dbeafe" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#e2e8f0" stroke-opacity=".54" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M4.6 19.4L17.1 4.6l2.3 2.0L6.9 19.4H4.6z" fill="none" stroke="#050b18" stroke-width="2.0" stroke-linejoin="round" opacity="0.82"/>` +
    `<path d="M10.9 11.4l6.8-1.9-2.4 4.1-4.4 0.3z" fill="#2563eb" stroke="#e0f2fe" stroke-width="0.72" stroke-linejoin="round"/>` +
    `<path d="M4.6 19.4L17.1 4.6l2.3 2.0L6.9 19.4H4.6z" fill="url(#ue-ch-bl)" stroke="#f8fafc" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<path d="M5.7 18.4L17.4 5.4" stroke="#ffffff" stroke-width="0.96" stroke-linecap="round" opacity="0.96"/>` +
    `<path d="M6.1 13.1l4.8 4.8-1.6 0.68-3.8-3.8z" fill="url(#ue-ch-gd)" stroke="#78350f" stroke-width="0.58" stroke-linejoin="round"/>` +
    `<path d="M6.5 13.5l4.0 4.0" stroke="#fffef2" stroke-width="0.62" opacity="0.90"/>` +
    `<circle cx="5.6" cy="18.4" r="1.35" fill="url(#ue-ch-gd)" stroke="#78350f" stroke-width="0.52"/>` +
    `<circle cx="18.0" cy="5.4" r="0.82" fill="#ffffff"/>`,

  // 10. 精锐圣骑（珐琅皇蓝鎏金斜框 + 螺旋鎏金冲锋骑枪 + 皇家蓝金燕尾旗 + 蓝宝石星钻）
  champion2: `<defs>` +
      `<radialGradient id="ue-ch2-bg" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#1e3a78"/><stop offset="68%" stop-color="#0c1936"/><stop offset="100%" stop-color="#050b1c"/></radialGradient>` +
      `<linearGradient id="ue-ch2-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="34%" stop-color="#fde047"/><stop offset="72%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-ch2-gd" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#92400e"/><stop offset="35%" stop-color="#f5c542"/><stop offset="72%" stop-color="#fef08a"/><stop offset="100%" stop-color="#ffffff"/></linearGradient>` +
      `<linearGradient id="ue-ch2-bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#60a5fa"/><stop offset="55%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
      `<radialGradient id="ue-ch2-gem" cx="38%" cy="35%" r="65%"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="45%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0284c7"/></radialGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-ch2-bg)" stroke="url(#ue-ch2-rim)" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="9.6" fill="none" stroke="#fef08a" stroke-opacity=".30" stroke-width="0.45"/>` +
    `<path d="M5.2 5.4A9.5 9.5 0 0117.4 4.2" fill="none" stroke="#ffffff" stroke-opacity=".82" stroke-width="0.74" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fef08a" stroke-opacity=".50" stroke-width="0.60" stroke-linecap="round"/>` +
    `<path d="M10.5 11.4l7.4-1.8-2.2 2.2 2.0 1.7-5.8 0.8z" fill="url(#ue-ch2-bl)" stroke="#fde047" stroke-width="0.65" stroke-linejoin="round"/>` +
    `<path d="M4.2 19.8L16.2 4.6l3.3 2.5L7.5 19.8H4.2z" fill="url(#ue-ch2-gd)" stroke="#78350f" stroke-width="0.88" stroke-linejoin="round"/>` +
    `<path d="M5.4 18.8L16.7 5.3" stroke="#ffffff" stroke-width="0.96" stroke-linecap="round" opacity="0.95"/>` +
    `<path d="M9.0 13.8l2.1 1.7M11.6 10.6l2.1 1.7M14.2 7.4l2.1 1.7" stroke="#92400e" stroke-width="0.68" opacity="0.72"/>` +
    `<path d="M5.5 12.9l5.7 5.7-2.0 0.7-4.4-4.4z" fill="url(#ue-ch2-gd)" stroke="#78350f" stroke-width="0.62" stroke-linejoin="round"/>` +
    `<path d="M6.0 13.3l4.8 4.8" stroke="#fffef2" stroke-width="0.8"/>` +
    `<circle cx="5.2" cy="18.7" r="1.25" fill="url(#ue-ch2-gd)" stroke="#78350f" stroke-width="0.52"/>` +
    `<polygon points="18.0,2.4 19.4,4.9 21.8,6.1 19.4,7.3 18.0,9.8 16.6,7.3 14.2,6.1 16.6,4.9" fill="url(#ue-ch2-gem)" stroke="#fffef2" stroke-width="0.72" stroke-linejoin="round"/>` +
    `<circle cx="17.6" cy="5.5" r="0.72" fill="#ffffff"/>`,

  // 11. 圣殿天使（神话珐琅圣辉鎏金斜框 + 辉光双环圣光环 + 三层浮雕象牙鎏金圣翼 + 棱脊炽金符文圣剑）
  angel: `<defs>` +
      `<radialGradient id="ue-ang-bg" cx="50%" cy="38%" r="70%"><stop offset="0%" stop-color="#2c4a8c"/><stop offset="56%" stop-color="#14234a"/><stop offset="100%" stop-color="#080e24"/></radialGradient>` +
      `<linearGradient id="ue-ang-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="30%" stop-color="#fef08a"/><stop offset="70%" stop-color="#e8a422"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-ang-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#faf0d7"/><stop offset="82%" stop-color="#e5b855"/><stop offset="100%" stop-color="#a16207"/></linearGradient>` +
      `<linearGradient id="ue-ang-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="42%" stop-color="#f7ca44"/><stop offset="80%" stop-color="#c98512"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-ang-sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient>` +
      `<radialGradient id="ue-ang-gem" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="45%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0369a1"/></radialGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-ang-bg)" stroke="url(#ue-ang-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.5" fill="none" stroke="#fff9c4" stroke-opacity=".44" stroke-width="0.5"/>` +
    `<path d="M5.0 5.4A9.5 9.5 0 0117.8 4.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.80" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fef08a" stroke-opacity=".56" stroke-width="0.62" stroke-linecap="round"/>` +
    `<ellipse cx="12" cy="4.4" rx="5.2" ry="1.65" fill="none" stroke="#fef08a" stroke-width="2.0" opacity="0.38"/>` +
    `<ellipse cx="12" cy="4.4" rx="4.6" ry="1.35" fill="none" stroke="url(#ue-ang-gd)" stroke-width="1.3"/>` +
    `<path d="M8.8 3.8c1.9-0.6 4.5-0.6 6.4 0" fill="none" stroke="#ffffff" stroke-width="0.72" opacity="0.96"/>` +
    `<circle cx="6.2" cy="4.4" r="0.6" fill="#fffbeb"/><circle cx="17.8" cy="4.4" r="0.6" fill="#fffbeb"/>` +
    `<path d="M2.2 7.8c3.4-1.3 6.5 0.5 8.6 4.2-2.4 2.9-5.2 3.7-7.3 2.3-1.4-1.0-1.9-3.5-1.3-6.5zm19.6 0c-3.4-1.3-6.5 0.5-8.6 4.2 2.4 2.9 5.2 3.7 7.3 2.3 1.4-1.0 1.9-3.5 1.3-6.5z" fill="url(#ue-ang-wg)" stroke="#92400e" stroke-width="0.82" stroke-linejoin="round"/>` +
    `<path d="M3.3 9.6c2.2-0.5 4.5 0.4 6.5 2.4M3.7 11.8c1.9-0.1 3.8 0.5 5.6 1.7M20.7 9.6c-2.2-0.5-4.5 0.4-6.5 2.4M20.3 11.8c-1.9-0.1-3.8 0.5-5.6 1.7" fill="none" stroke="#b45309" stroke-width="0.52" stroke-linecap="round" opacity="0.72"/>` +
    `<path d="M2.9 8.4c2.6-0.8 5.2 0.5 7.1 3.0M21.1 8.4c-2.6-0.8-5.2 0.5-7.1 3.0" fill="none" stroke="#ffffff" stroke-width="0.78" stroke-linecap="round" opacity="0.96"/>` +
    `<path d="M12 5.9l1.5 2.6-0.3 10.6-1.2 2.4-1.2-2.4-0.3-10.6z" fill="url(#ue-ang-sw)" stroke="#78350f" stroke-width="0.68" stroke-linejoin="round"/>` +
    `<path d="M12 6.4v14.2" stroke="#ffffff" stroke-width="0.85" opacity="0.96"/>` +
    `<path d="M7.8 11.5c1.5-0.8 2.8-0.5 4.2 0.1 1.4-0.6 2.7-0.9 4.2-0.1l-0.6 1.5c-1.3-0.4-2.4-0.2-3.6 0.4-1.2-0.6-2.3-0.8-3.6-0.4z" fill="url(#ue-ang-gd)" stroke="#78350f" stroke-width="0.58" stroke-linejoin="round"/>` +
    `<polygon points="12,10.0 13.6,11.8 12,13.6 10.4,11.8" fill="url(#ue-ang-gem)" stroke="#ffffff" stroke-width="0.65"/>` +
    `<circle cx="11.5" cy="11.2" r="0.55" fill="#ffffff"/>` +
    `<circle cx="12" cy="20.8" r="0.95" fill="url(#ue-ang-gd)" stroke="#78350f" stroke-width="0.45"/>`,

  // 12. 恶狼（Wave 66 锐利轮廓光：月霜寒铁斜框 + 深暗描边银霜棱面狼首 + 炽亮琥珀金眸 + 亮白獠牙）
  wolf: `<defs>` +
      `<radialGradient id="ue-wf-bg" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#2c476a"/><stop offset="66%" stop-color="#111d30"/><stop offset="100%" stop-color="#060b14"/></radialGradient>` +
      `<linearGradient id="ue-wf-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#cbd5e1"/><stop offset="72%" stop-color="#64748b"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ue-wf-fur" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="46%" stop-color="#7c8ea6"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ue-wf-sn" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#cbd5e1"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-wf-bg)" stroke="url(#ue-wf-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#e2e8f0" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#e2e8f0" stroke-opacity=".52" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M4.6 15.6L7.0 5.8l3.8 3.2h2.4l3.8-3.2L19.4 15.6l-3.2 4.1-4.2-1.9-4.2 1.9L4.6 15.6z" fill="none" stroke="#050912" stroke-width="1.95" stroke-linejoin="round" opacity="0.82"/>` +
    `<path d="M4.6 15.6L7.0 5.8l3.8 3.2h2.4l3.8-3.2L19.4 15.6l-3.2 4.1-4.2-1.9-4.2 1.9L4.6 15.6z" fill="url(#ue-wf-fur)" stroke="#e2e8f0" stroke-width="0.90" stroke-linejoin="round"/>` +
    `<path d="M12 9.0h1.2l3.5-2.8L18.8 15.4l-2.8 3.6-4.0-1.9z" fill="#0f172a" opacity="0.24"/>` +
    `<path d="M7.3 7.0l2.5 2.2M16.7 7.0l-2.5 2.2" stroke="#ffffff" stroke-width="0.82" stroke-linecap="round" opacity="0.92"/>` +
    `<polygon points="12,13.3 14.6,15.2 12,17.5 9.4,15.2" fill="url(#ue-wf-sn)" opacity="0.92"/>` +
    `<polygon points="12,14.8 13.1,15.9 12,16.6 10.9,15.9" fill="#0f172a"/>` +
    `<polygon points="8.0,11.5 11.0,12.5 9.2,13.8" fill="#fef08a" stroke="#78350f" stroke-width="0.38"/><circle cx="9.5" cy="12.5" r="0.44" fill="#ffffff"/>` +
    `<polygon points="16.0,11.5 13.0,12.5 14.8,13.8" fill="#fef08a" stroke="#78350f" stroke-width="0.38"/><circle cx="14.5" cy="12.5" r="0.44" fill="#ffffff"/>` +
    `<path d="M10.1 17.0l0.65 2.1M13.9 17.0l-0.65 2.1" stroke="#ffffff" stroke-width="1.32" stroke-linecap="round"/>`,

  // 13. 骷髅（Wave 66 锐利轮廓光：墓靛寒铁斜框 + 深暗描边象牙立体颅骨 + 炽亮幽青魂火双瞳 + 咬合齿列）
  skeleton: `<defs>` +
      `<radialGradient id="ue-sk-bg" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#323b5e"/><stop offset="66%" stop-color="#15192e"/><stop offset="100%" stop-color="#070914"/></radialGradient>` +
      `<linearGradient id="ue-sk-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#d6d3d1"/><stop offset="72%" stop-color="#78716c"/><stop offset="100%" stop-color="#1c1917"/></linearGradient>` +
      `<linearGradient id="ue-sk-bn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="50%" stop-color="#f5f5f4"/><stop offset="100%" stop-color="#87817b"/></linearGradient>` +
      `<radialGradient id="ue-sk-ey" cx="50%" cy="50%" r="55%"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#0284c7"/></radialGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-sk-bg)" stroke="url(#ue-sk-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#bae6fd" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#e7e5e4" stroke-opacity=".52" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M12 4.0c-3.9 0-6.2 2.7-6.2 6.2 0 2.2 1.1 4.0 2.5 4.9v3.1c0 .85.6 1.45 1.45 1.45h4.5c.85 0 1.45-.6 1.45-1.45v-3.1c1.4-.9 2.5-2.7 2.5-4.9 0-3.5-2.3-6.2-6.2-6.2z" fill="none" stroke="#060812" stroke-width="2.0" stroke-linejoin="round" opacity="0.84"/>` +
    `<path d="M12 4.0c-3.9 0-6.2 2.7-6.2 6.2 0 2.2 1.1 4.0 2.5 4.9v3.1c0 .85.6 1.45 1.45 1.45h4.5c.85 0 1.45-.6 1.45-1.45v-3.1c1.4-.9 2.5-2.7 2.5-4.9 0-3.5-2.3-6.2-6.2-6.2z" fill="url(#ue-sk-bn)" stroke="#292524" stroke-width="0.92" stroke-linejoin="round"/>` +
    `<path d="M12 4.6c3.3 0 5.4 2.3 5.4 5.6 0 1.9-.95 3.4-2.2 4.3v3.4c0 .45-.35.8-.8.8H12z" fill="#292524" opacity="0.16"/>` +
    `<path d="M7.9 7.4a4.7 4.7 0 014.1-2.4" fill="none" stroke="#ffffff" stroke-width="1.0" stroke-linecap="round" opacity="0.95"/>` +
    `<ellipse cx="9.6" cy="10.6" rx="1.82" ry="1.60" fill="#090d18"/><ellipse cx="14.4" cy="10.6" rx="1.82" ry="1.60" fill="#090d18"/>` +
    `<circle cx="9.6" cy="10.6" r="1.12" fill="url(#ue-sk-ey)"/><circle cx="14.4" cy="10.6" r="1.12" fill="url(#ue-sk-ey)"/>` +
    `<circle cx="9.6" cy="10.5" r="0.45" fill="#ffffff"/><circle cx="14.4" cy="10.5" r="0.45" fill="#ffffff"/>` +
    `<polygon points="12,12.3 11.0,14.4 13.0,14.4" fill="#1c1917"/>` +
    `<path d="M10.1 16.3v2.4M12 16.3v2.4M13.9 16.3v2.4M9.2 17.4h5.6" stroke="#44403c" stroke-width="0.90" stroke-linecap="round"/>`,

  // 14. 兽人（收藏珐琅战褐古铜斜框 + 战纹翠绿重眉兽首 + 亮白粗弯獠牙 + 炽红怒瞳）
  orc: `<defs>` +
      `<radialGradient id="ue-or-bg" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#4d3418"/><stop offset="68%" stop-color="#24170a"/><stop offset="100%" stop-color="#110a04"/></radialGradient>` +
      `<linearGradient id="ue-or-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="34%" stop-color="#d4964e"/><stop offset="72%" stop-color="#854d1e"/><stop offset="100%" stop-color="#3a1e0a"/></linearGradient>` +
      `<linearGradient id="ue-or-sk" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#d9f99d"/><stop offset="46%" stop-color="#76b818"/><stop offset="100%" stop-color="#234507"/></linearGradient>` +
      `<linearGradient id="ue-or-tk" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="100%" stop-color="#f0d9a8"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-or-bg)" stroke="url(#ue-or-rim)" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="9.6" fill="none" stroke="#fde68a" stroke-opacity=".34" stroke-width="0.45"/>` +
    `<path d="M5.2 5.4A9.5 9.5 0 0117.4 4.2" fill="none" stroke="#ffffff" stroke-opacity=".82" stroke-width="0.74" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fde68a" stroke-opacity=".54" stroke-width="0.60" stroke-linecap="round"/>` +
    `<path d="M6.2 17.2c-2.0-4.9-1.0-10.8 5.8-11.7 6.8 0.9 7.8 6.8 5.8 11.7L12 19.9l-5.8-2.7z" fill="url(#ue-or-sk)" stroke="#142604" stroke-width="0.95" stroke-linejoin="round"/>` +
    `<path d="M12 6.0c5.7 0.9 6.7 6.2 5.0 10.7L12 19.2z" fill="#0f1f04" opacity="0.20"/>` +
    `<path d="M8.0 8.1a4.8 4.8 0 014.0-1.7" fill="none" stroke="#f7fee7" stroke-width="0.9" stroke-linecap="round" opacity="0.88"/>` +
    `<path d="M7.4 9.9l4.6 1.6 4.6-1.6" fill="none" stroke="#142604" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="9.4" cy="11.7" r="1.38" fill="#ef4444" stroke="#450a0a" stroke-width="0.38"/><circle cx="14.6" cy="11.7" r="1.38" fill="#ef4444" stroke="#450a0a" stroke-width="0.38"/>` +
    `<circle cx="9.2" cy="11.4" r="0.56" fill="#fffbeb"/><circle cx="14.4" cy="11.4" r="0.56" fill="#fffbeb"/>` +
    `<path d="M7.8 17.9l1.5-4.2 1.7 2.8zm8.4 0l-1.5-4.2-1.7 2.8z" fill="url(#ue-or-tk)" stroke="#78350f" stroke-width="0.56" stroke-linejoin="round"/>`,

  // 15. 幽灵 / 怨灵（Wave 66 锐利轮廓光：渊青冰银斜框 + 冰青发光幽魂斗篷 + 深邃幽影兜帽 + 炽亮双星魂眸）
  ghost: `<defs>` +
      `<radialGradient id="ue-gh-bg" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#144c74"/><stop offset="66%" stop-color="#08243b"/><stop offset="100%" stop-color="#030d18"/></radialGradient>` +
      `<linearGradient id="ue-gh-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="34%" stop-color="#bae6fd"/><stop offset="72%" stop-color="#0284c7"/><stop offset="100%" stop-color="#0c4a6e"/></linearGradient>` +
      `<linearGradient id="ue-gh-sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="46%" stop-color="#93e2ff" stop-opacity="0.96"/><stop offset="100%" stop-color="#0284c7" stop-opacity="0.66"/></linearGradient>` +
      `<radialGradient id="ue-gh-hd" cx="50%" cy="45%" r="55%"><stop offset="0%" stop-color="#0c4a6e"/><stop offset="100%" stop-color="#041c2c"/></radialGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-gh-bg)" stroke="url(#ue-gh-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#e0f2fe" stroke-opacity=".42" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".90" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#bae6fd" stroke-opacity=".58" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M12 3.5c-4.3 0-6.6 3.2-6.6 7.5v8.3l2.3-1.9 2.1 1.9 2.2-1.9 2.2 1.9 2.1-1.9 2.3 1.9V11.0c0-4.3-2.3-7.5-6.6-7.5z" fill="none" stroke="#020c18" stroke-width="2.0" stroke-linejoin="round" opacity="0.80"/>` +
    `<path d="M12 3.5c-4.3 0-6.6 3.2-6.6 7.5v8.3l2.3-1.9 2.1 1.9 2.2-1.9 2.2 1.9 2.1-1.9 2.3 1.9V11.0c0-4.3-2.3-7.5-6.6-7.5z" fill="url(#ue-gh-sp)" stroke="#e0f2fe" stroke-width="1.05" stroke-linejoin="round"/>` +
    `<path d="M7.9 7.2a4.7 4.7 0 014.1-2.7" fill="none" stroke="#ffffff" stroke-width="0.96" stroke-linecap="round" opacity="0.95"/>` +
    `<ellipse cx="12" cy="10.6" rx="3.85" ry="3.55" fill="url(#ue-gh-hd)" stroke="#7dd3fc" stroke-width="0.62"/>` +
    `<circle cx="10.2" cy="10.4" r="1.38" fill="#7dd3fc"/><circle cx="13.8" cy="10.4" r="1.38" fill="#7dd3fc"/>` +
    `<circle cx="10.2" cy="10.4" r="0.68" fill="#ffffff"/><circle cx="13.8" cy="10.4" r="0.68" fill="#ffffff"/>` +
    `<circle cx="7.0" cy="15.3" r="0.68" fill="#ffffff" opacity="0.90"/><circle cx="17.0" cy="14.5" r="0.62" fill="#e0f2fe" opacity="0.86"/>`,

  // 16. 哥布林（Wave 66 专属精雕纹章：深林古铜斜框 + 尖耳狡黠绿肤哥布林 + 琥珀贼目 + 锯齿青铜弯匕）
  goblin: `<defs>` +
      `<radialGradient id="ue-gb-bg" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#354f22"/><stop offset="66%" stop-color="#17260e"/><stop offset="100%" stop-color="#091105"/></radialGradient>` +
      `<linearGradient id="ue-gb-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="34%" stop-color="#d4a64a"/><stop offset="72%" stop-color="#855a20"/><stop offset="100%" stop-color="#3a230a"/></linearGradient>` +
      `<linearGradient id="ue-gb-sk" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ecfccb"/><stop offset="46%" stop-color="#84cc16"/><stop offset="100%" stop-color="#2c5408"/></linearGradient>` +
      `<linearGradient id="ue-gb-dg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="52%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#475569"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-gb-bg)" stroke="url(#ue-gb-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.55" fill="none" stroke="#d9f99d" stroke-opacity=".36" stroke-width="0.48"/>` +
    `<path d="M5.1 5.3A9.5 9.5 0 0117.6 4.2" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fde68a" stroke-opacity=".54" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M3.2 8.8l4.4 1.6C8.6 7.5 10.2 6.6 12 6.6s3.4 0.9 4.4 3.8l4.4-1.6-2.5 4.8c-0.7 2.8-2.9 5.0-6.3 5.5-3.4-0.5-5.6-2.7-6.3-5.5L3.2 8.8z" fill="none" stroke="#081004" stroke-width="1.95" stroke-linejoin="round" opacity="0.84"/>` +
    `<path d="M3.2 8.8l4.4 1.6C8.6 7.5 10.2 6.6 12 6.6s3.4 0.9 4.4 3.8l4.4-1.6-2.5 4.8c-0.7 2.8-2.9 5.0-6.3 5.5-3.4-0.5-5.6-2.7-6.3-5.5L3.2 8.8z" fill="url(#ue-gb-sk)" stroke="#1a2e05" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<path d="M4.8 9.9l2.4 0.9M19.2 9.9l-2.4 0.9" stroke="#ecfccb" stroke-width="0.76" stroke-linecap="round" opacity="0.92"/>` +
    `<path d="M8.8 11.4l2.2 0.9-2.0 0.8zM15.2 11.4l-2.2 0.9 2.0 0.8z" fill="#fef08a" stroke="#78350f" stroke-width="0.38" stroke-linejoin="round"/>` +
    `<circle cx="9.6" cy="12.2" r="0.44" fill="#ffffff"/><circle cx="14.4" cy="12.2" r="0.44" fill="#ffffff"/>` +
    `<path d="M9.0 15.6Q12 17.5 15.0 15.6" fill="none" stroke="#1a2e05" stroke-width="1.05" stroke-linecap="round"/>` +
    `<path d="M10.1 15.9l0.6 1.2 0.6-1.0M12.7 16.1l0.6 1.0 0.6-1.2" fill="#ffffff"/>` +
    `<path d="M15.4 18.8l3.8-4.2 1.1 1.1-3.4 4.1z" fill="url(#ue-gb-dg)" stroke="#1e293b" stroke-width="0.52" stroke-linejoin="round"/>` +
    `<path d="M15.9 18.6l3.2-3.4" stroke="#ffffff" stroke-width="0.55" opacity="0.92"/>`,

  // 16. 上古黑龙（神话珐琅熔黑赤金斜框 + 玄黑赤鳞重甲龙首 + 螺旋骨角鎏金棱边 + 熔金竖瞳 + 炽焰龙息）
  dragon: `<defs>` +
      `<radialGradient id="ue-dr-bg" cx="46%" cy="38%" r="70%"><stop offset="0%" stop-color="#4c1018"/><stop offset="60%" stop-color="#22070c"/><stop offset="100%" stop-color="#0d0306"/></radialGradient>` +
      `<linearGradient id="ue-dr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef0"/><stop offset="34%" stop-color="#fbbf24"/><stop offset="72%" stop-color="#ea580c"/><stop offset="100%" stop-color="#7c2d12"/></linearGradient>` +
      `<linearGradient id="ue-dr-sc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ef4444"/><stop offset="42%" stop-color="#991b1b"/><stop offset="78%" stop-color="#3a1620"/><stop offset="100%" stop-color="#18080e"/></linearGradient>` +
      `<linearGradient id="ue-dr-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff9d2"/><stop offset="48%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#9a3412"/></linearGradient>` +
      `<linearGradient id="ue-dr-hn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef5"/><stop offset="55%" stop-color="#e7cfa3"/><stop offset="100%" stop-color="#78542e"/></linearGradient>` +
      `<linearGradient id="ue-dr-fr" x1="1" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="52%" stop-color="#fb923c"/><stop offset="100%" stop-color="#dc2626"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="10.75" fill="url(#ue-dr-bg)" stroke="url(#ue-dr-rim)" stroke-width="1.22"/>` +
    `<circle cx="12" cy="12" r="9.5" fill="none" stroke="#fbbf24" stroke-opacity=".40" stroke-width="0.5"/>` +
    `<path d="M5.0 5.4A9.5 9.5 0 0117.8 4.2" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.78" stroke-linecap="round"/>` +
    `<path d="M18.7 18.5A9.5 9.5 0 0110.2 21.3" fill="none" stroke="#fbbf24" stroke-opacity=".54" stroke-width="0.62" stroke-linecap="round"/>` +
    `<path d="M10.5 7.9L13.1 3.0l2.5 3.6L20.2 5.0l-2.2 4.7c1.4 2.9 1.3 5.9-0.9 8.2l-3.1-1.9-2.8 3.1-2.3-2.1H4.2c1.6-4.8 4.0-7.5 6.3-9.1z" fill="url(#ue-dr-sc)" stroke="url(#ue-dr-gd)" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<path d="M2.1 15.3c1.0-1.4 2.2-2.0 3.8-1.8-0.8 0.9-1.0 1.4-0.2 2.0-1.4 0.5-2.6 0.4-3.6-0.2z" fill="url(#ue-dr-fr)" stroke="#fef08a" stroke-width="0.38" stroke-linejoin="round"/>` +
    `<path d="M13.1 3.4l-1.6 4.0 2.5-0.6zM19.7 5.5l-3.5 2.5 1.3 1.5z" fill="url(#ue-dr-hn)" stroke="#78350f" stroke-width="0.48" stroke-linejoin="round"/>` +
    `<path d="M8.9 11.4c1.6-1.3 3.8-2.0 6.2-1.8M10.4 14.3c2.0-0.4 4.0-1.1 5.6-2.5" fill="none" stroke="url(#ue-dr-gd)" stroke-width="0.72" stroke-linecap="round" opacity="0.92"/>` +
    `<path d="M6.0 16.6l1.0-1.6 0.8 1.6M8.4 16.6l0.8-1.4 0.8 1.4" fill="#fffbeb" stroke="#78350f" stroke-width="0.4" stroke-linejoin="round"/>` +
    `<polygon points="12.2,9.9 15.7,8.9 14.4,11.4 12.6,11.0" fill="#fef08a" stroke="#7c2d12" stroke-width="0.45"/>` +
    `<line x1="14.0" y1="9.3" x2="13.7" y2="11.0" stroke="#450a0a" stroke-width="0.65"/>` +
    `<circle cx="13.3" cy="10.0" r="0.62" fill="#ffffff"/>` +
    `<circle cx="5.8" cy="13.7" r="0.74" fill="#fb923c"/>`,
};

// 为每个渲染出的 SVG 实例附加确定性局部 ID 后缀，彻底规避 Chromium 在隐藏面板（display:none 如标题页/弹窗）
// 存在同名 <defs> 渐变 ID 时导致后续可见 SVG 渐变失灵变黑的经典陷阱。
let _svgScopeSeq = 0;
function scopeSvgDefs(svgStr) {
  const s = ++_svgScopeSeq;
  return svgStr
    .replace(/\bid="((?:hp|ue)-[a-z0-9-]+)"/g, `id="$1-${s}"`)
    .replace(/url\(#((?:hp|ue)-[a-z0-9-]+)\)/g, `url(#$1-${s})`);
}

/** 渲染英雄职业肖像 */
export function heroPortrait(classId = 'paladin', size = 34) {
  const safeId = HERO_PORTRAITS[classId] ? classId : 'paladin';
  const svg = scopeSvgDefs(HERO_PORTRAITS[safeId]);
  return `<span class="hero-portrait-wrap" data-portrait="${safeId}" style="width:${size}px;height:${size}px">${svg}</span>`;
}

/** 渲染兵种矢量纹章图标 */
export function unitBadge(type, size = 16) {
  const key = type === 'wraith' ? 'ghost' : type;
  const safeKey = UNIT_EMBLEMS[key] ? key : 'pikeman';
  const body = scopeSvgDefs(UNIT_EMBLEMS[safeKey]);
  return `<svg class="unit-ico" data-unit="${safeKey}" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="geometricPrecision" aria-hidden="true">${body}</svg>`;
}
