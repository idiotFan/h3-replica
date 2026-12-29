// ================= 商业级中世纪奇幻鎏金纹章肖像（4 职业英雄 + 16 兵种精雕矢量纹章） =================
// 零网络/外部依赖、确定性唯一渐变 ID，兼顾 15px 队列微缩辨识度与 46px 招募/英雄栏商业级华丽质感。

const HERO_PORTRAITS = {
  // 圣殿骑士：鎏金双层内倒角相框 + 暖金背光轮晕 + 银钢飞翼重盔 + 鎏金十字额冠 + 圣蓝辉眸
  paladin: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-pal-bg" cx="50%" cy="36%" r="68%"><stop offset="0%" stop-color="#3168cf"/><stop offset="56%" stop-color="#152b63"/><stop offset="100%" stop-color="#070e1f"/></radialGradient>` +
      `<radialGradient id="hp-pal-rim" cx="50%" cy="38%" r="44%"><stop offset="0%" stop-color="#fef08a" stop-opacity="0.40"/><stop offset="55%" stop-color="#60a5fa" stop-opacity="0.22"/><stop offset="100%" stop-color="#60a5fa" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-pal-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="42%" stop-color="#f7ca44"/><stop offset="78%" stop-color="#c98512"/><stop offset="100%" stop-color="#7c4706"/></linearGradient>` +
      `<linearGradient id="hp-pal-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fffef0" stop-opacity="0.88"/><stop offset="50%" stop-color="#f5c542" stop-opacity="0.38"/><stop offset="100%" stop-color="#fef08a" stop-opacity="0.72"/></linearGradient>` +
      `<linearGradient id="hp-pal-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#dce6f2"/><stop offset="74%" stop-color="#8b9db5"/><stop offset="100%" stop-color="#3b495e"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-pal-bg)"/>` +
    `<circle cx="20" cy="17.5" r="15.5" fill="url(#hp-pal-rim)"/>` +
    `<path d="M5 38c1.5-6.5 6.5-9.5 15-9.5s13.5 3 15 9.5z" fill="#1d4ed8" stroke="url(#hp-pal-gold)" stroke-width="1.35"/>` +
    `<path d="M7 35c1.8-4 5-6 8.5-6.5l2 5.5H7zm26 0c-1.8-4-5-6-8.5-6.5l-2 5.5H33z" fill="url(#hp-pal-steel)" stroke="url(#hp-pal-gold)" stroke-width="0.95"/>` +
    `<path d="M7.6 34.4c1.6-3.2 4.3-4.9 7.2-5.4M32.4 34.4c-1.6-3.2-4.3-4.9-7.2-5.4" fill="none" stroke="#fffef0" stroke-width="0.65" opacity="0.75"/>` +
    `<path d="M9.5 17.5L4.8 10.2l6.7 2.9L10 17.5zm21 0L35.2 10.2l-6.7 2.9L30 17.5z" fill="url(#hp-pal-gold)" stroke="#78350f" stroke-width="0.65" stroke-linejoin="round"/>` +
    `<path d="M5.9 11.2l4.8 2.1M34.1 11.2l-4.8 2.1" stroke="#fffef0" stroke-width="0.6" opacity="0.85"/>` +
    `<path d="M20 5.4l9.6 4.7v8.4c0 6.5-3.8 11.3-9.6 14.1-5.8-2.8-9.6-7.6-9.6-14.1v-8.4L20 5.4z" fill="url(#hp-pal-steel)" stroke="url(#hp-pal-gold)" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="M20 6.2l8.6 4.2v7.8c0 5.8-3.4 10.2-8.6 12.8" fill="#0b1326" opacity="0.24"/>` +
    `<path d="M11.6 10.7L20 6.6" fill="none" stroke="#ffffff" stroke-width="0.9" stroke-linecap="round" opacity="0.88"/>` +
    `<path d="M12.2 16.5h15.6v3.5H12.2z" fill="#091120" stroke="#78350f" stroke-width="0.4"/>` +
    `<path d="M15.1 18.2h3.5M21.4 18.2h3.5" stroke="#7dd3fc" stroke-width="1.9" stroke-linecap="round"/>` +
    `<circle cx="16.8" cy="18.2" r="0.65" fill="#ffffff"/><circle cx="23.2" cy="18.2" r="0.65" fill="#ffffff"/>` +
    `<path d="M20 7.4v22.7M14.1 13.2h11.8" stroke="url(#hp-pal-gold)" stroke-width="1.75" stroke-linecap="round"/>` +
    `<path d="M20 8.0v21.5" stroke="#fffef2" stroke-width="0.55" opacity="0.72"/>` +
    `<polygon points="20,9.4 22.1,12.5 20,15.1 17.9,12.5" fill="#fef08a" stroke="#92400e" stroke-width="0.6"/>` +
    `<rect x="1.0" y="1.0" width="38" height="38" rx="5.4" fill="none" stroke="url(#hp-pal-gold)" stroke-width="1.6"/>` +
    `<rect x="2.3" y="2.3" width="35.4" height="35.4" rx="4.3" fill="none" stroke="#070d1c" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.0" y="3.0" width="34" height="34" rx="3.8" fill="none" stroke="url(#hp-pal-bevel)" stroke-width="0.7"/>` +
    `<polygon points="4.5,3.2 5.7,4.5 4.5,5.8 3.3,4.5" fill="#fff8cc"/><polygon points="35.5,3.2 36.7,4.5 35.5,5.8 34.3,4.5" fill="#fff8cc"/>` +
    `<polygon points="4.5,34.2 5.7,35.5 4.5,36.8 3.3,35.5" fill="#fde047"/><polygon points="35.5,34.2 36.7,35.5 35.5,36.8 34.3,35.5" fill="#fde047"/>` +
    `</svg>`,

  // 奥术大法师：鎏金内倒角相框 + 暖紫星界逆光晕 + 深紫兜帽高光脊 + 浮空星符冠晶 + 秘法蓝白双瞳
  archmage: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-mag-bg" cx="50%" cy="34%" r="68%"><stop offset="0%" stop-color="#7c3aed"/><stop offset="54%" stop-color="#2e1065"/><stop offset="100%" stop-color="#090416"/></radialGradient>` +
      `<radialGradient id="hp-mag-rim" cx="50%" cy="36%" r="44%"><stop offset="0%" stop-color="#f0abfc" stop-opacity="0.42"/><stop offset="55%" stop-color="#38bdf8" stop-opacity="0.20"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-mag-cloak" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a78bfa"/><stop offset="48%" stop-color="#6d28d9"/><stop offset="100%" stop-color="#240b52"/></linearGradient>` +
      `<linearGradient id="hp-mag-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="46%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#8c4d08"/></linearGradient>` +
      `<linearGradient id="hp-mag-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#f5d0fe" stop-opacity="0.88"/><stop offset="50%" stop-color="#c084fc" stop-opacity="0.40"/><stop offset="100%" stop-color="#fef08a" stop-opacity="0.72"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-mag-bg)"/>` +
    `<circle cx="20" cy="17.5" r="15.5" fill="url(#hp-mag-rim)"/>` +
    `<circle cx="20" cy="18" r="13.8" fill="none" stroke="#d8b4fe" stroke-width="0.75" stroke-dasharray="2.5 2.5" opacity="0.55"/>` +
    `<circle cx="8.5" cy="11" r="1.05" fill="#f5d0fe" opacity="0.86"/><circle cx="32" cy="12" r="1.25" fill="#7dd3fc" opacity="0.9"/><circle cx="31" cy="24" r="0.95" fill="#fde047" opacity="0.82"/>` +
    `<path d="M5.5 38L11 26h18l5.5 12z" fill="#3b0764" stroke="url(#hp-mag-gold)" stroke-width="1.35"/>` +
    `<path d="M20 4.4L8.4 30.6h23.2L20 4.4z" fill="url(#hp-mag-cloak)" stroke="#f5d0fe" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M20 5.4L9.8 29.4" fill="none" stroke="#ffffff" stroke-width="0.75" opacity="0.72" stroke-linecap="round"/>` +
    `<path d="M20 5.4l10.2 24H20z" fill="#12062b" opacity="0.22"/>` +
    `<path d="M20 11.4c-4.6 0-7.6 4.2-7.6 9.3 0 4.8 3.2 7.9 7.6 7.9s7.6-3.1 7.6-7.9c0-5.1-3-9.3-7.6-9.3z" fill="#0d0620" stroke="url(#hp-mag-gold)" stroke-width="1.1"/>` +
    `<ellipse cx="17.1" cy="20.2" rx="2.2" ry="1.25" fill="#38bdf8"/><circle cx="17.1" cy="20.2" r="0.85" fill="#ffffff"/>` +
    `<ellipse cx="22.9" cy="20.2" rx="2.2" ry="1.25" fill="#38bdf8"/><circle cx="22.9" cy="20.2" r="0.85" fill="#ffffff"/>` +
    `<polygon points="20,7.2 22.8,11.9 20,15.6 17.2,11.9" fill="#fef08a" stroke="#f59e0b" stroke-width="0.8"/>` +
    `<circle cx="19.6" cy="10.8" r="0.65" fill="#ffffff"/>` +
    `<path d="M12.2 32.5h15.6" stroke="url(#hp-mag-gold)" stroke-width="2.1" stroke-linecap="round"/>` +
    `<polygon points="20,29.4 22.6,32.5 20,35.6 17.4,32.5" fill="#e879f9" stroke="#fef08a" stroke-width="0.8"/>` +
    `<rect x="1.0" y="1.0" width="38" height="38" rx="5.4" fill="none" stroke="url(#hp-mag-gold)" stroke-width="1.6"/>` +
    `<rect x="2.3" y="2.3" width="35.4" height="35.4" rx="4.3" fill="none" stroke="#0b0518" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.0" y="3.0" width="34" height="34" rx="3.8" fill="none" stroke="url(#hp-mag-bevel)" stroke-width="0.7"/>` +
    `<polygon points="4.5,3.2 5.7,4.5 4.5,5.8 3.3,4.5" fill="#f5d0fe"/><polygon points="35.5,3.2 36.7,4.5 35.5,5.8 34.3,4.5" fill="#f5d0fe"/>` +
    `<polygon points="4.5,34.2 5.7,35.5 4.5,36.8 3.3,35.5" fill="#e9d5ff"/><polygon points="35.5,34.2 36.7,35.5 35.5,36.8 34.3,35.5" fill="#e9d5ff"/>` +
    `</svg>`,

  // 翡翠游侠：鎏金内倒角相框 + 晨林暖金逆光 + 翠林叠层猎手兜帽 + 鎏金叶纹胸扣 + 锐利琥珀鹰眼 + 反曲长弓
  ranger: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-rng-bg" cx="44%" cy="34%" r="68%"><stop offset="0%" stop-color="#227d44"/><stop offset="56%" stop-color="#0d3b21"/><stop offset="100%" stop-color="#04150b"/></radialGradient>` +
      `<radialGradient id="hp-rng-rim" cx="48%" cy="36%" r="44%"><stop offset="0%" stop-color="#fef08a" stop-opacity="0.34"/><stop offset="58%" stop-color="#4ade80" stop-opacity="0.18"/><stop offset="100%" stop-color="#4ade80" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-rng-hood" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4ade80"/><stop offset="48%" stop-color="#15803d"/><stop offset="100%" stop-color="#08381b"/></linearGradient>` +
      `<linearGradient id="hp-rng-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="48%" stop-color="#f5c542"/><stop offset="100%" stop-color="#854408"/></linearGradient>` +
      `<linearGradient id="hp-rng-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#dcfce7" stop-opacity="0.86"/><stop offset="50%" stop-color="#f5c542" stop-opacity="0.38"/><stop offset="100%" stop-color="#86efac" stop-opacity="0.72"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-rng-bg)"/>` +
    `<circle cx="19.5" cy="17.5" r="15.5" fill="url(#hp-rng-rim)"/>` +
    `<path d="M29.2 7.4c5.5 5 5.5 19.6 0 24.6" fill="none" stroke="url(#hp-rng-gold)" stroke-width="2.3" stroke-linecap="round"/>` +
    `<path d="M29.7 8.4c4.5 4.4 4.5 17.8 0 22.4" fill="none" stroke="#fffef0" stroke-width="0.65" opacity="0.7" stroke-linecap="round"/>` +
    `<line x1="29.2" y1="8" x2="29.2" y2="31.5" stroke="#e2e8f0" stroke-width="0.95" opacity="0.86"/>` +
    `<path d="M6 38c1.5-6 6-9.5 13-9.5s11.5 3.5 13 9.5z" fill="#14532d" stroke="url(#hp-rng-gold)" stroke-width="1.3"/>` +
    `<path d="M19 6.0c-7.5 2.2-11.3 9.6-10.3 23h20.6C30.3 15.6 26.5 8.2 19 6.0z" fill="url(#hp-rng-hood)" stroke="#bbf7d0" stroke-width="1.2"/>` +
    `<path d="M19 6.8c-6.2 2.0-9.4 8.2-9.0 20.6" fill="none" stroke="#ffffff" stroke-width="0.7" opacity="0.68" stroke-linecap="round"/>` +
    `<path d="M19 6.8c6.2 2.0 9.4 8.2 9.0 21.6H19z" fill="#052111" opacity="0.24"/>` +
    `<path d="M19 11.2c-4.2 1.2-6.2 5-6 10.6 0 3.6 2.6 6.2 6 6.2s6-2.6 6-6.2c.2-5.6-1.8-9.4-6-10.6z" fill="#061f11" stroke="#4ade80" stroke-width="0.45" opacity="0.95"/>` +
    `<path d="M14.2 21.8c1.2 3.2 2.8 4.8 4.8 4.8s3.6-1.6 4.8-4.8c-1.8-1-3.4-1.4-4.8-1.4s-3 .4-4.8 1.4z" fill="#eab38f"/>` +
    `<path d="M15.4 19.4l2.4.45M22.6 19.4l-2.4.45" stroke="#fef08a" stroke-width="1.75" stroke-linecap="round"/>` +
    `<circle cx="16.8" cy="19.6" r="0.55" fill="#ffffff"/><circle cx="21.2" cy="19.6" r="0.55" fill="#ffffff"/>` +
    `<path d="M10.5 33.5l19-13.5" stroke="#fef08a" stroke-width="1.5" stroke-linecap="round"/>` +
    `<polygon points="31.8,18.4 27.6,19.4 29.5,22.4" fill="#f8fafc" stroke="#475569" stroke-width="0.4"/>` +
    `<ellipse cx="19" cy="31" rx="3.4" ry="2.1" fill="url(#hp-rng-gold)" stroke="#14532d" stroke-width="0.65"/>` +
    `<circle cx="18.6" cy="30.6" r="0.55" fill="#fffef0"/>` +
    `<rect x="1.0" y="1.0" width="38" height="38" rx="5.4" fill="none" stroke="url(#hp-rng-gold)" stroke-width="1.6"/>` +
    `<rect x="2.3" y="2.3" width="35.4" height="35.4" rx="4.3" fill="none" stroke="#04190d" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.0" y="3.0" width="34" height="34" rx="3.8" fill="none" stroke="url(#hp-rng-bevel)" stroke-width="0.7"/>` +
    `<polygon points="4.5,3.2 5.7,4.5 4.5,5.8 3.3,4.5" fill="#bbf7d0"/><polygon points="35.5,3.2 36.7,4.5 35.5,5.8 34.3,4.5" fill="#bbf7d0"/>` +
    `<polygon points="4.5,34.2 5.7,35.5 4.5,36.8 3.3,35.5" fill="#86efac"/><polygon points="35.5,34.2 36.7,35.5 35.5,36.8 34.3,35.5" fill="#86efac"/>` +
    `</svg>`,

  // 绯红战神：鎏金内倒角相框 + 炽焰暖橙背光 + 象牙双弯骨角重盔 + 精锻钢面高光脊 + 炽红怒目
  warlord: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-war-bg" cx="50%" cy="36%" r="68%"><stop offset="0%" stop-color="#e12d2d"/><stop offset="52%" stop-color="#7f1d1d"/><stop offset="100%" stop-color="#1e0505"/></radialGradient>` +
      `<radialGradient id="hp-war-rim" cx="50%" cy="38%" r="45%"><stop offset="0%" stop-color="#fde047" stop-opacity="0.38"/><stop offset="55%" stop-color="#fb923c" stop-opacity="0.24"/><stop offset="100%" stop-color="#fb923c" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="hp-war-iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="44%" stop-color="#8b9ab0"/><stop offset="78%" stop-color="#475569"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="hp-war-horn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="52%" stop-color="#f5e3be"/><stop offset="100%" stop-color="#9e7f52"/></linearGradient>` +
      `<linearGradient id="hp-war-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff8cc"/><stop offset="46%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#8c2d0c"/></linearGradient>` +
      `<linearGradient id="hp-war-bevel" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fff3b0" stop-opacity="0.88"/><stop offset="50%" stop-color="#fb923c" stop-opacity="0.42"/><stop offset="100%" stop-color="#fde047" stop-opacity="0.72"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-war-bg)"/>` +
    `<circle cx="20" cy="17.5" r="15.5" fill="url(#hp-war-rim)"/>` +
    `<circle cx="8.2" cy="24" r="0.9" fill="#fde047" opacity="0.78"/><circle cx="32.2" cy="22" r="1.0" fill="#fb923c" opacity="0.82"/>` +
    `<path d="M5 38c1.8-6.5 6.8-9.5 15-9.5s13.2 3 15 9.5z" fill="#991b1b" stroke="url(#hp-war-gold)" stroke-width="1.45"/>` +
    `<path d="M11 16.5C4.8 14 4 7.8 9 4.8c1.4 3.6 3.2 5.4 6 6.8zm18 0c6.2-2.5 7-8.7 2-11.7-1.4 3.6-3.2 5.4-6 6.8z" fill="url(#hp-war-horn)" stroke="#78350f" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M8.6 6.2c-1.8 2.2-1.2 5.4 1.8 7.5M31.4 6.2c1.8 2.2 1.2 5.4-1.8 7.5" fill="none" stroke="#ffffff" stroke-width="0.65" opacity="0.82" stroke-linecap="round"/>` +
    `<path d="M11.2 15.8c0-6.2 17.6-6.2 17.6 0v11.8c0 4.2-3.8 6.8-8.8 6.8s-8.8-2.6-8.8-6.8V15.8z" fill="url(#hp-war-iron)" stroke="url(#hp-war-gold)" stroke-width="1.6"/>` +
    `<path d="M20 11.2c5.4 0 8.2 2.2 8.2 5.2v10.8c0 3.6-3.2 6.0-8.2 6.4z" fill="#0f172a" opacity="0.22"/>` +
    `<path d="M12.4 14.2c1.2-2.6 4.0-3.8 7.2-3.8" fill="none" stroke="#ffffff" stroke-width="0.85" opacity="0.82" stroke-linecap="round"/>` +
    `<path d="M20 9.5v24" stroke="url(#hp-war-gold)" stroke-width="1.65"/>` +
    `<path d="M12.8 18.6h14.4v4.2H12.8z" fill="#160606"/>` +
    `<path d="M14.4 20.7h4.2M21.4 20.7h4.2" stroke="#ff4522" stroke-width="2.0" stroke-linecap="round"/>` +
    `<circle cx="16.8" cy="20.7" r="1.05" fill="#fef08a"/><circle cx="23.2" cy="20.7" r="1.05" fill="#fef08a"/>` +
    `<path d="M12.8 15.2h14.4" stroke="url(#hp-war-gold)" stroke-width="1.65"/>` +
    `<path d="M15.5 27.2h9M17 30.2h6" stroke="#f1f5f9" stroke-width="1.25" stroke-linecap="round"/>` +
    `<rect x="1.0" y="1.0" width="38" height="38" rx="5.4" fill="none" stroke="url(#hp-war-gold)" stroke-width="1.6"/>` +
    `<rect x="2.3" y="2.3" width="35.4" height="35.4" rx="4.3" fill="none" stroke="#1e0505" stroke-width="0.7" opacity="0.65"/>` +
    `<rect x="3.0" y="3.0" width="34" height="34" rx="3.8" fill="none" stroke="url(#hp-war-bevel)" stroke-width="0.7"/>` +
    `<polygon points="4.5,3.2 5.7,4.5 4.5,5.8 3.3,4.5" fill="#fff3b0"/><polygon points="35.5,3.2 36.7,4.5 35.5,5.8 34.3,4.5" fill="#fff3b0"/>` +
    `<polygon points="4.5,34.2 5.7,35.5 4.5,36.8 3.3,35.5" fill="#fde047"/><polygon points="35.5,34.2 36.7,35.5 35.5,36.8 34.3,35.5" fill="#fde047"/>` +
    `</svg>`,
};

const UNIT_EMBLEMS = {
  // 1. 枪兵（棱钢枪尖 + 蓝绸枪缨）
  pikeman: `<defs><linearGradient id="ue-pk-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="55%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient></defs>` +
    `<path d="M12 11.5v10.5" stroke="#a6723c" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M12 2.2l4 7.3-4 2.8-4-2.8 4-7.3z" fill="url(#ue-pk-st)" stroke="#1e293b" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M12 2.5v9.4" stroke="#ffffff" stroke-width="0.9" opacity="0.7"/>` +
    `<path d="M7 14.5l5 1.8 5-1.8-1.2 2.5-3.8-1-3.8 1z" fill="#3b82f6" stroke="#bfdbfe" stroke-width="0.7"/>`,

  // 2. 禁卫戟兵（精锻棱脊鎏金月刃长戟 + 精钢反手破甲钩 + 皇家蓝金流苏）
  pikeman2: `<defs>` +
      `<linearGradient id="ue-pk2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="38%" stop-color="#f7ca44"/><stop offset="76%" stop-color="#c98512"/><stop offset="100%" stop-color="#784208"/></linearGradient>` +
      `<linearGradient id="ue-pk2-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#475569"/></linearGradient>` +
      `<linearGradient id="ue-pk2-sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#d99a4a"/><stop offset="50%" stop-color="#8b4513"/><stop offset="100%" stop-color="#4e2308"/></linearGradient>` +
      `<linearGradient id="ue-pk2-bl" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="55%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
    `</defs>` +
    `<rect x="10.9" y="10.5" width="2.2" height="11.6" rx="1" fill="url(#ue-pk2-sh)" stroke="#451a03" stroke-width="0.5"/>` +
    `<path d="M11.6 10.8v11" stroke="#fde68a" stroke-width="0.45" opacity="0.55"/>` +
    `<path d="M11.4 9.2C6.8 8.7 4.4 11.2 4 14.9c2.5-1.0 5.0-0.6 7.4 1.3z" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<path d="M4.8 14.2C5.4 11.5 7.4 9.8 10.6 9.8" fill="none" stroke="#ffffff" stroke-width="0.95" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M7.8 12.2l2.6-0.5v2.3l-2.6-0.5z" fill="#78350f" opacity="0.35"/>` +
    `<path d="M12.6 11.0l5.6-2.4-1.8 4.6-3.8-0.2z" fill="url(#ue-pk2-st)" stroke="#334155" stroke-width="0.75" stroke-linejoin="round"/>` +
    `<path d="M13.2 11.3l4.2-1.8" stroke="#ffffff" stroke-width="0.65" opacity="0.85"/>` +
    `<path d="M12 1.5l3.7 7.6-3.7 2.8-3.7-2.8L12 1.5z" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M12 1.9l3.1 7.0-3.1 2.4z" fill="#78350f" opacity="0.24"/>` +
    `<path d="M12 2.2v9.1" stroke="#fffef0" stroke-width="0.85" opacity="0.9"/>` +
    `<rect x="9.6" y="13.8" width="4.8" height="1.7" rx="0.6" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.55"/>` +
    `<circle cx="11.1" cy="14.65" r="0.4" fill="#fffbeb"/><circle cx="12.9" cy="14.65" r="0.4" fill="#fffbeb"/>` +
    `<path d="M6.4 16.0l5.6 2.2 5.6-2.2-1.1 2.6-4.5-1.1-4.5 1.1z" fill="url(#ue-pk2-bl)" stroke="#fde68a" stroke-width="0.6" stroke-linejoin="round"/>`,

  // 3. 弓箭手（紫杉弯弓 + 翠羽精钢箭）
  archer: `<defs><linearGradient id="ue-ar-wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#86efac"/><stop offset="100%" stop-color="#15803d"/></linearGradient></defs>` +
    `<path d="M8.5 3.5c6.2 2.4 8.5 6.4 8.5 8.5s-2.3 6.1-8.5 8.5" fill="none" stroke="url(#ue-ar-wd)" stroke-width="2.2" stroke-linecap="round"/>` +
    `<line x1="8.5" y1="3.8" x2="8.5" y2="20.2" stroke="#e2e8f0" stroke-width="1.1"/>` +
    `<line x1="4.5" y1="12" x2="19.5" y2="12" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>` +
    `<polygon points="21.5,12 17,9.2 18,12 17,14.8" fill="#f8fafc" stroke="#334155" stroke-width="0.6"/>` +
    `<path d="M4.2 10.2l2.5 1.8-2.5 1.8" fill="none" stroke="#4ade80" stroke-width="1.4" stroke-linecap="round"/>`,

  // 4. 神射手（翡翠鎏金复合反曲战弓 + 棱面精钢双重炽金连矢）
  archer2: `<defs>` +
      `<linearGradient id="ue-ar2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff9c4"/><stop offset="45%" stop-color="#f5c542"/><stop offset="100%" stop-color="#92400e"/></linearGradient>` +
      `<linearGradient id="ue-ar2-lm" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#86efac"/><stop offset="50%" stop-color="#16a34a"/><stop offset="100%" stop-color="#0b4622"/></linearGradient>` +
      `<linearGradient id="ue-ar2-tip" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="52%" stop-color="#fde68a"/><stop offset="100%" stop-color="#b45309"/></linearGradient>` +
    `</defs>` +
    `<path d="M7.6 2.6c6.8 2.0 9.6 6.2 9.6 9.4s-2.8 7.4-9.6 9.4" fill="none" stroke="#064e3b" stroke-width="3.2" stroke-linecap="round"/>` +
    `<path d="M7.6 2.6c6.8 2.0 9.6 6.2 9.6 9.4s-2.8 7.4-9.6 9.4" fill="none" stroke="url(#ue-ar2-lm)" stroke-width="2.1" stroke-linecap="round"/>` +
    `<path d="M8.6 3.5c5.8 1.9 8.1 5.6 8.1 8.5s-2.3 6.6-8.1 8.5" fill="none" stroke="#fef08a" stroke-width="0.65" stroke-linecap="round" opacity="0.88"/>` +
    `<circle cx="7.4" cy="2.7" r="1.25" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.5"/>` +
    `<circle cx="7.4" cy="21.3" r="1.25" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.5"/>` +
    `<rect x="15.8" y="9.8" width="2.4" height="4.4" rx="0.9" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.55"/>` +
    `<line x1="7.4" y1="3.4" x2="7.4" y2="20.6" stroke="#f8fafc" stroke-width="1.05" opacity="0.9"/>` +
    `<rect x="3.2" y="8.65" width="15.8" height="1.5" rx="0.7" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.25"/>` +
    `<rect x="3.2" y="13.85" width="15.8" height="1.5" rx="0.7" fill="url(#ue-ar2-gd)" stroke="#78350f" stroke-width="0.25"/>` +
    `<line x1="4.0" y1="9.1" x2="18.2" y2="9.1" stroke="#fffef2" stroke-width="0.45" opacity="0.85"/>` +
    `<line x1="4.0" y1="14.3" x2="18.2" y2="14.3" stroke="#fffef2" stroke-width="0.45" opacity="0.85"/>` +
    `<path d="M3.0 7.9l2.6 1.5-2.6 1.5M5.0 7.9l2.2 1.5-2.2 1.5M3.0 13.1l2.6 1.5-2.6 1.5M5.0 13.1l2.2 1.5-2.2 1.5" fill="none" stroke="#4ade80" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<polygon points="22.0,9.4 17.5,7.1 18.5,9.4 17.5,11.7" fill="url(#ue-ar2-tip)" stroke="#78350f" stroke-width="0.6" stroke-linejoin="round"/>` +
    `<polygon points="22.0,14.6 17.5,12.3 18.5,14.6 17.5,16.9" fill="url(#ue-ar2-tip)" stroke="#78350f" stroke-width="0.6" stroke-linejoin="round"/>` +
    `<line x1="18.3" y1="9.4" x2="21.2" y2="9.4" stroke="#ffffff" stroke-width="0.55"/><line x1="18.3" y1="14.6" x2="21.2" y2="14.6" stroke="#ffffff" stroke-width="0.55"/>`,

  // 5. 狮鹫（金羽展翼 + 锐利鹰喙）
  griffin: `<defs><linearGradient id="ue-gr-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef3c7"/><stop offset="45%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<path d="M2.5 16.5C5 9.5 9 6.8 12.8 6.8c2.4 0 4.8.8 8.7-2.6-1.2 5.4-4.2 8.4-8.2 9.4 2.8.8 5 .2 7-.8-2.2 4.4-6.4 6.8-11.8 6-2.4-.4-4.5-1.1-6-2.3z" fill="url(#ue-gr-wg)" stroke="#78350f" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M6.5 12.8c2.8-2.4 6-3.4 9.6-3.2" fill="none" stroke="#fffbeb" stroke-width="1.1" stroke-linecap="round" opacity="0.8"/>` +
    `<circle cx="11.8" cy="10.2" r="1.2" fill="#1e293b"/><circle cx="12.1" cy="9.9" r="0.45" fill="#fef08a"/>`,

  // 6. 皇家狮鹫（圣金三层浮雕羽翼 + 蓝宝石切面皇冠徽）
  griffin2: `<defs>` +
      `<linearGradient id="ue-gr2-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef5"/><stop offset="35%" stop-color="#fde047"/><stop offset="72%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-gr2-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<radialGradient id="ue-gr2-gem" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="45%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0369a1"/></radialGradient>` +
    `</defs>` +
    `<path d="M2.2 16.8C4.8 9.0 9.0 6.3 13.0 6.3c2.5 0 5.1 0.8 9.2-2.9-1.2 5.9-4.5 9.2-8.9 10.2 3.0 0.8 5.4 0.2 7.5-0.9-2.2 4.9-6.6 7.4-12.5 6.4-2.5-0.4-4.7-1.2-6.1-2.3z" fill="url(#ue-gr2-wg)" stroke="#78350f" stroke-width="0.95" stroke-linejoin="round"/>` +
    `<path d="M5.2 15.8c3.6-0.4 7.4-1.8 11.4-4.8-1.6 3.2-4.6 5.4-8.8 5.8-1.0 0.1-1.9-0.3-2.6-1.0z" fill="url(#ue-gr2-sh)" opacity="0.48"/>` +
    `<path d="M5.6 13.0c3.2-2.8 6.8-4.0 11.4-3.7M6.6 15.4c3.0-1.6 6.2-2.4 9.8-2.4" fill="none" stroke="#fffef2" stroke-width="0.85" stroke-linecap="round" opacity="0.85"/>` +
    `<path d="M8.0 5.6l1.5-3.1 2.5 2.0 2.5-2.0 1.5 3.1z" fill="url(#ue-gr2-wg)" stroke="#78350f" stroke-width="0.65" stroke-linejoin="round"/>` +
    `<circle cx="9.5" cy="2.3" r="0.55" fill="#fffbeb"/><circle cx="14.5" cy="2.3" r="0.55" fill="#fffbeb"/>` +
    `<polygon points="12,8.1 13.9,10.0 12,11.9 10.1,10.0" fill="url(#ue-gr2-gem)" stroke="#fffbeb" stroke-width="0.6"/>` +
    `<circle cx="11.5" cy="9.4" r="0.48" fill="#ffffff"/>`,

  // 7. 剑士（精钢皇家盾 + 蓝纹十字）
  swordsman: `<defs><linearGradient id="ue-sw-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="55%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient></defs>` +
    `<path d="M12 2.6l7.2 2.9v5.6c0 4.8-3 8.4-7.2 10.3-4.2-1.9-7.2-5.5-7.2-10.3V5.5L12 2.6z" fill="url(#ue-sw-sh)" stroke="#e2e8f0" stroke-width="1.2"/>` +
    `<path d="M12 3.4v17c3.6-1.7 6.2-4.8 6.2-9.2V6.1L12 3.4z" fill="#0f172a" opacity="0.16"/>` +
    `<path d="M12 5.8v12.4M8.2 10.2h7.6" stroke="#2563eb" stroke-width="2.1" stroke-linecap="round"/>`,

  // 8. 十字军圣剑士（精钢斜光鎏金鸢盾 + 棱脊圣十字 + 切面红宝星徽）
  swordsman2: `<defs>` +
      `<linearGradient id="ue-sw2-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="42%" stop-color="#dce4ee"/><stop offset="78%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient>` +
      `<linearGradient id="ue-sw2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="40%" stop-color="#f7ca44"/><stop offset="78%" stop-color="#c98512"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<radialGradient id="ue-sw2-rb" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#fecaca"/><stop offset="42%" stop-color="#ef4444"/><stop offset="100%" stop-color="#7f1d1d"/></radialGradient>` +
    `</defs>` +
    `<path d="M12 2.0l8.0 3.2v6.1c0 5.2-3.4 9.1-8.0 10.9-4.6-1.8-8.0-5.7-8.0-10.9V5.2L12 2.0z" fill="url(#ue-sw2-sh)" stroke="url(#ue-sw2-gd)" stroke-width="1.75" stroke-linejoin="round"/>` +
    `<path d="M12 2.9v18.4c4.1-1.7 7.0-5.2 7.0-9.9V5.8L12 2.9z" fill="#0f172a" opacity="0.16"/>` +
    `<path d="M12 3.5l6.5 2.6v5.2c0 4.3-2.7 7.5-6.5 9.1-3.8-1.6-6.5-4.8-6.5-9.1V6.1L12 3.5z" fill="none" stroke="#fef08a" stroke-width="0.55" opacity="0.72"/>` +
    `<path d="M10.7 5.0h2.6l-0.4 4.2 3.9-0.4v2.6l-3.9-0.4 0.4 7.8h-2.6l0.4-7.8-3.9 0.4V8.8l3.9 0.4z" fill="url(#ue-sw2-gd)" stroke="#78350f" stroke-width="0.55" stroke-linejoin="round"/>` +
    `<path d="M12 5.4v12.8M7.8 10.1h8.4" stroke="#fffef2" stroke-width="0.6" opacity="0.82"/>` +
    `<polygon points="12,7.8 14.3,10.1 12,12.4 9.7,10.1" fill="url(#ue-sw2-rb)" stroke="#fef08a" stroke-width="0.65"/>` +
    `<circle cx="11.4" cy="9.4" r="0.55" fill="#ffffff"/>` +
    `<circle cx="6.8" cy="6.8" r="0.5" fill="#fef08a"/><circle cx="17.2" cy="6.8" r="0.5" fill="#fef08a"/>`,

  // 9. 骑士（皇家蓝钢长枪 + 鎏金护手）
  champion: `<defs><linearGradient id="ue-ch-bl" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="55%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#f8fafc"/></linearGradient></defs>` +
    `<path d="M4.2 19.8L17.5 4.5l2 2L6.2 19.8H4.2z" fill="url(#ue-ch-bl)" stroke="#e2e8f0" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M11.5 11.2l5.8-1.6-2.5 4.2z" fill="#3b82f6" stroke="#93c5fd" stroke-width="0.7"/>` +
    `<path d="M6.2 13.8l4 4" stroke="#fbbf24" stroke-width="2.3" stroke-linecap="round"/>` +
    `<circle cx="5.2" cy="18.8" r="1.5" fill="#fbbf24"/>`,

  // 10. 精锐圣骑（螺旋鎏金冲锋骑枪 + 皇家蓝金燕尾旗 + 蓝宝石星钻）
  champion2: `<defs>` +
      `<linearGradient id="ue-ch2-gd" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#92400e"/><stop offset="35%" stop-color="#f5c542"/><stop offset="72%" stop-color="#fef08a"/><stop offset="100%" stop-color="#ffffff"/></linearGradient>` +
      `<linearGradient id="ue-ch2-bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#60a5fa"/><stop offset="55%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
      `<radialGradient id="ue-ch2-gem" cx="38%" cy="35%" r="65%"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="45%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0284c7"/></radialGradient>` +
    `</defs>` +
    `<path d="M10.4 11.4l8.0-2.0-2.4 2.4 2.2 1.8-6.4 0.8z" fill="url(#ue-ch2-bl)" stroke="#fde047" stroke-width="0.65" stroke-linejoin="round"/>` +
    `<path d="M3.2 20.8L16.4 4.0l3.6 2.7L6.8 20.8H3.2z" fill="url(#ue-ch2-gd)" stroke="#78350f" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M4.6 19.6L16.9 4.8" stroke="#ffffff" stroke-width="0.85" opacity="0.85"/>` +
    `<path d="M8.8 14.0l2.2 1.8M11.6 10.6l2.2 1.8M14.4 7.2l2.2 1.8" stroke="#92400e" stroke-width="0.7" opacity="0.72"/>` +
    `<path d="M4.8 13.0l6.2 6.2-2.2 0.8-4.8-4.8z" fill="url(#ue-ch2-gd)" stroke="#78350f" stroke-width="0.65" stroke-linejoin="round"/>` +
    `<path d="M5.4 13.4l5.2 5.2" stroke="#fffef2" stroke-width="0.75"/>` +
    `<circle cx="4.5" cy="19.5" r="1.35" fill="url(#ue-ch2-gd)" stroke="#78350f" stroke-width="0.55"/>` +
    `<polygon points="18.5,1.8 20.0,4.5 22.6,5.8 20.0,7.1 18.5,9.8 17.0,7.1 14.4,5.8 17.0,4.5" fill="url(#ue-ch2-gem)" stroke="#fffef2" stroke-width="0.7" stroke-linejoin="round"/>` +
    `<circle cx="18.1" cy="5.2" r="0.65" fill="#ffffff"/>`,

  // 11. 圣殿天使（辉光双环圣光环 + 三层浮雕象牙鎏金圣翼 + 棱脊炽金符文圣剑）
  angel: `<defs>` +
      `<linearGradient id="ue-ang-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#faf0d7"/><stop offset="82%" stop-color="#e5b855"/><stop offset="100%" stop-color="#a16207"/></linearGradient>` +
      `<linearGradient id="ue-ang-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffce0"/><stop offset="42%" stop-color="#f7ca44"/><stop offset="80%" stop-color="#c98512"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ue-ang-sw" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient>` +
      `<radialGradient id="ue-ang-gem" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="45%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0369a1"/></radialGradient>` +
    `</defs>` +
    `<ellipse cx="12" cy="3.6" rx="5.5" ry="1.8" fill="none" stroke="#fef08a" stroke-width="2.1" opacity="0.28"/>` +
    `<ellipse cx="12" cy="3.6" rx="4.9" ry="1.45" fill="none" stroke="url(#ue-ang-gd)" stroke-width="1.35"/>` +
    `<path d="M8.6 3.0c2.0-0.7 4.8-0.7 6.8 0" fill="none" stroke="#ffffff" stroke-width="0.6" opacity="0.9"/>` +
    `<circle cx="5.9" cy="3.6" r="0.55" fill="#fef08a"/><circle cx="18.1" cy="3.6" r="0.55" fill="#fef08a"/>` +
    `<path d="M1.4 7.4c3.6-1.4 7.0 0.5 9.3 4.5-2.6 3.1-5.6 4.0-7.9 2.5-1.5-1.1-2.0-3.8-1.4-7.0zm21.2 0c-3.6-1.4-7.0 0.5-9.3 4.5 2.6 3.1 5.6 4.0 7.9 2.5 1.5-1.1 2.0-3.8 1.4-7.0z" fill="url(#ue-ang-wg)" stroke="#92400e" stroke-width="0.85" stroke-linejoin="round"/>` +
    `<path d="M2.6 9.3c2.4-0.5 4.9 0.4 7.0 2.6M3.0 11.7c2.0-0.1 4.1 0.5 6.0 1.8M21.4 9.3c-2.4-0.5-4.9 0.4-7.0 2.6M21.0 11.7c-2.0-0.1-4.1 0.5-6.0 1.8" fill="none" stroke="#b45309" stroke-width="0.55" stroke-linecap="round" opacity="0.72"/>` +
    `<path d="M2.2 8.0c2.8-0.8 5.6 0.5 7.6 3.2M21.8 8.0c-2.8-0.8-5.6 0.5-7.6 3.2" fill="none" stroke="#ffffff" stroke-width="0.65" stroke-linecap="round" opacity="0.88"/>` +
    `<path d="M12 5.4l1.6 2.8-0.3 11.6-1.3 2.6-1.3-2.6-0.3-11.6z" fill="url(#ue-ang-sw)" stroke="#78350f" stroke-width="0.7" stroke-linejoin="round"/>` +
    `<path d="M12 6.0v15.4" stroke="#ffffff" stroke-width="0.75" opacity="0.9"/>` +
    `<path d="M7.6 11.3c1.6-0.9 3.0-0.5 4.4 0.1 1.4-0.6 2.8-1.0 4.4-0.1l-0.6 1.6c-1.4-0.4-2.6-0.2-3.8 0.4-1.2-0.6-2.4-0.8-3.8-0.4z" fill="url(#ue-ang-gd)" stroke="#78350f" stroke-width="0.6" stroke-linejoin="round"/>` +
    `<polygon points="12,9.8 13.7,11.6 12,13.4 10.3,11.6" fill="url(#ue-ang-gem)" stroke="#fffef2" stroke-width="0.6"/>` +
    `<circle cx="11.5" cy="11.0" r="0.48" fill="#ffffff"/>` +
    `<circle cx="12" cy="21.4" r="1.0" fill="url(#ue-ang-gd)" stroke="#78350f" stroke-width="0.45"/>`,

  // 12. 恶狼（银灰鬃毛狼首 + 锐利金眸 + 獠牙）
  wolf: `<defs><linearGradient id="ue-wf-fur" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="55%" stop-color="#64748b"/><stop offset="100%" stop-color="#1e293b"/></linearGradient></defs>` +
    `<path d="M4.2 16L6.6 5.8l4.2 3.4h2.4l4.2-3.4L19.8 16l-3.4 4.4-4.4-2.2-4.4 2.2L4.2 16z" fill="url(#ue-wf-fur)" stroke="#0f172a" stroke-width="1" stroke-linejoin="round"/>` +
    `<path d="M8.5 14.2L12 18l3.5-3.8" fill="none" stroke="#e2e8f0" stroke-width="0.9" opacity="0.65"/>` +
    `<polygon points="8.2,12 10.8,12.8 9.2,13.9" fill="#fde047"/><polygon points="15.8,12 13.2,12.8 14.8,13.9" fill="#fde047"/>` +
    `<path d="M10.4 17.5l.6 1.8M13.6 17.5l-.6 1.8" stroke="#ffffff" stroke-width="1.2" stroke-linecap="round"/>`,

  // 13. 骷髅（立体阴影颅骨 + 幽蓝眼火 + 咬合齿颌）
  skeleton: `<defs><linearGradient id="ue-sk-bn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="60%" stop-color="#d6d3d1"/><stop offset="100%" stop-color="#78716c"/></linearGradient></defs>` +
    `<path d="M12 3.5c-4.2 0-6.8 3-6.8 6.8 0 2.5 1.2 4.4 2.8 5.4v3.4c0 .9.7 1.5 1.6 1.5h4.8c.9 0 1.6-.6 1.6-1.5v-3.4c1.6-1 2.8-2.9 2.8-5.4 0-3.8-2.6-6.8-6.8-6.8z" fill="url(#ue-sk-bn)" stroke="#292524" stroke-width="1.1"/>` +
    `<circle cx="9.4" cy="10.4" r="1.8" fill="#0f172a"/><circle cx="14.6" cy="10.4" r="1.8" fill="#0f172a"/>` +
    `<circle cx="9.4" cy="10.4" r="0.65" fill="#7dd3fc"/><circle cx="14.6" cy="10.4" r="0.65" fill="#7dd3fc"/>` +
    `<polygon points="12,12.5 11.1,14.5 12.9,14.5" fill="#1c1917"/>` +
    `<path d="M10.2 17.2v2.4M12 17.2v2.4M13.8 17.2v2.4" stroke="#44403c" stroke-width="1"/>`,

  // 14. 兽人（明亮翠绿兽面 + 粗壮亮白弯獠牙 + 赤红怒瞳）
  orc: `<defs><linearGradient id="ue-or-sk" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#a3e635"/><stop offset="55%" stop-color="#65a30d"/><stop offset="100%" stop-color="#274607"/></linearGradient></defs>` +
    `<path d="M5.8 17.8c-2-5.4-1-11.8 6.2-12.8 7.2 1 8.2 7.4 6.2 12.8L12 20.6l-6.2-2.8z" fill="url(#ue-or-sk)" stroke="#1a2e05" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<path d="M7.2 9.8l4.8 1.6 4.8-1.6" fill="none" stroke="#1a2e05" stroke-width="1.4" stroke-linecap="round"/>` +
    `<circle cx="9.2" cy="11.6" r="1.4" fill="#ff3b30"/><circle cx="14.8" cy="11.6" r="1.4" fill="#ff3b30"/>` +
    `<path d="M7.8 18.4l1.4-4.2 1.6 2.8zm8.4 0l-1.4-4.2-1.6 2.8z" fill="#fffbeb" stroke="#78350f" stroke-width="0.65"/>`,

  // 15. 幽灵（冰青幽魂斗篷 + 发光魂眸 + 飘散灵火）
  ghost: `<defs><linearGradient id="ue-gh-sp" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="55%" stop-color="#7dd3fc" stop-opacity="0.88"/><stop offset="100%" stop-color="#0284c7" stop-opacity="0.45"/></linearGradient></defs>` +
    `<path d="M12 2.6c-4.8 0-7.4 3.6-7.4 8.4v9.4l2.6-2.2 2.3 2.2 2.5-2.2 2.5 2.2 2.3-2.2 2.6 2.2V11c0-4.8-2.6-8.4-7.4-8.4z" fill="url(#ue-gh-sp)" stroke="#38bdf8" stroke-width="1.1" stroke-linejoin="round"/>` +
    `<ellipse cx="12" cy="10.4" rx="4.2" ry="3.8" fill="#082f49" opacity="0.72"/>` +
    `<circle cx="10.1" cy="10.2" r="1.25" fill="#7dd3fc"/><circle cx="13.9" cy="10.2" r="1.25" fill="#7dd3fc"/>` +
    `<circle cx="10.1" cy="10.2" r="0.5" fill="#ffffff"/><circle cx="13.9" cy="10.2" r="0.5" fill="#ffffff"/>`,

  // 16. 上古黑龙（玄黑赤鳞重甲龙首 + 螺旋骨角鎏金棱边 + 熔金竖瞳 + 炽焰龙息）
  dragon: `<defs>` +
      `<linearGradient id="ue-dr-sc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dc2626"/><stop offset="42%" stop-color="#7f1d1d"/><stop offset="78%" stop-color="#2b131a"/><stop offset="100%" stop-color="#12080c"/></linearGradient>` +
      `<linearGradient id="ue-dr-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff7c2"/><stop offset="48%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#9a3412"/></linearGradient>` +
      `<linearGradient id="ue-dr-hn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="55%" stop-color="#e7cfa3"/><stop offset="100%" stop-color="#78542e"/></linearGradient>` +
      `<linearGradient id="ue-dr-fr" x1="1" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="52%" stop-color="#fb923c"/><stop offset="100%" stop-color="#dc2626"/></linearGradient>` +
    `</defs>` +
    `<path d="M10.4 7.6L13.2 2.2l2.8 4.0L21.0 4.4l-2.4 5.2c1.6 3.2 1.4 6.5-1.0 9.0l-3.4-2.1-3.1 3.4-2.5-2.3H3.4c1.8-5.3 4.4-8.3 7.0-10.0z" fill="url(#ue-dr-sc)" stroke="url(#ue-dr-gd)" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<path d="M1.2 15.6c1.1-1.5 2.4-2.2 4.1-2.0-0.9 1.0-1.1 1.6-0.2 2.2-1.5 0.5-2.8 0.4-3.9-0.2z" fill="url(#ue-dr-fr)" stroke="#fef08a" stroke-width="0.35" stroke-linejoin="round"/>` +
    `<path d="M13.2 2.6l-1.8 4.4 2.8-0.6zM20.4 4.9l-3.8 2.8 1.4 1.6z" fill="url(#ue-dr-hn)" stroke="#78350f" stroke-width="0.5" stroke-linejoin="round"/>` +
    `<path d="M8.6 11.4c1.8-1.4 4.2-2.2 6.8-2.0M10.2 14.6c2.2-0.4 4.4-1.2 6.2-2.8" fill="none" stroke="url(#ue-dr-gd)" stroke-width="0.65" stroke-linecap="round" opacity="0.8"/>` +
    `<path d="M5.4 17.1l1.1-1.8 0.9 1.8M8.0 17.1l0.9-1.5 0.9 1.5" fill="#fffbeb" stroke="#78350f" stroke-width="0.4" stroke-linejoin="round"/>` +
    `<polygon points="12.2,9.8 16.0,8.7 14.6,11.4 12.6,11.0" fill="#fde047" stroke="#7c2d12" stroke-width="0.45"/>` +
    `<line x1="14.2" y1="9.2" x2="13.9" y2="11.0" stroke="#450a0a" stroke-width="0.65"/>` +
    `<circle cx="13.5" cy="9.9" r="0.45" fill="#ffffff"/>` +
    `<circle cx="5.2" cy="13.8" r="0.65" fill="#fb923c"/>`,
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
  const svg = scopeSvgDefs(HERO_PORTRAITS[classId] || HERO_PORTRAITS.paladin);
  return `<span class="hero-portrait-wrap" style="width:${size}px;height:${size}px">${svg}</span>`;
}

/** 渲染兵种矢量纹章图标 */
export function unitBadge(type, size = 16) {
  const body = scopeSvgDefs(UNIT_EMBLEMS[type] || UNIT_EMBLEMS.pikeman);
  return `<svg class="unit-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
