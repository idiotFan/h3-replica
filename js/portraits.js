// ================= 商业级中世纪奇幻鎏金纹章肖像（4 职业英雄 + 16 兵种精雕矢量纹章） =================
// 零网络/外部依赖、确定性唯一渐变 ID，兼顾 15px 队列微缩辨识度与 46px 招募/英雄栏商业级华丽质感。

const HERO_PORTRAITS = {
  // 圣殿骑士：银钢飞翼重盔 + 鎏金十字额冠 + 圣蓝双眸 + 皇家蓝金肩甲
  paladin: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-pal-bg" cx="50%" cy="38%" r="65%"><stop offset="0%" stop-color="#2959b8"/><stop offset="60%" stop-color="#152b63"/><stop offset="100%" stop-color="#091124"/></radialGradient>` +
      `<linearGradient id="hp-pal-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff4b8"/><stop offset="45%" stop-color="#f5c542"/><stop offset="100%" stop-color="#9a630a"/></linearGradient>` +
      `<linearGradient id="hp-pal-steel" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="50%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-pal-bg)"/>` +
    `<circle cx="20" cy="18" r="14" fill="#60a5fa" opacity="0.14"/>` +
    `<path d="M5 38c1.5-6.5 6.5-9.5 15-9.5s13.5 3 15 9.5z" fill="#1d4ed8" stroke="url(#hp-pal-gold)" stroke-width="1.3"/>` +
    `<path d="M7 35c1.8-4 5-6 8.5-6.5l2 5.5H7zm26 0c-1.8-4-5-6-8.5-6.5l-2 5.5H33z" fill="url(#hp-pal-steel)" stroke="url(#hp-pal-gold)" stroke-width="0.9"/>` +
    `<path d="M9.5 17.5L5 10.5l6.5 2.8L10 17.5zm21 0L35 10.5l-6.5 2.8L30 17.5z" fill="url(#hp-pal-gold)" stroke="#78350f" stroke-width="0.6"/>` +
    `<path d="M20 5.5l9.5 4.6v8.4c0 6.4-3.8 11.2-9.5 14-5.7-2.8-9.5-7.6-9.5-14v-8.4L20 5.5z" fill="url(#hp-pal-steel)" stroke="url(#hp-pal-gold)" stroke-width="1.5"/>` +
    `<path d="M20 6.2l8.5 4.1v7.8c0 5.8-3.4 10.2-8.5 12.8" fill="#0f172a" opacity="0.18"/>` +
    `<path d="M12.2 16.5h15.6v3.4H12.2z" fill="#0f172a"/>` +
    `<path d="M15.2 18.2h3.4M21.4 18.2h3.4" stroke="#7dd3fc" stroke-width="1.8" stroke-linecap="round"/>` +
    `<path d="M20 7.5v22.5M14.2 13.2h11.6" stroke="url(#hp-pal-gold)" stroke-width="1.7" stroke-linecap="round"/>` +
    `<polygon points="20,9.5 22,12.5 20,15 18,12.5" fill="#fef08a" stroke="#92400e" stroke-width="0.6"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-pal-gold)" stroke-width="1.5"/>` +
    `<circle cx="4.5" cy="4.5" r="1.1" fill="#fef08a"/><circle cx="35.5" cy="4.5" r="1.1" fill="#fef08a"/><circle cx="4.5" cy="35.5" r="1.1" fill="#fef08a"/><circle cx="35.5" cy="35.5" r="1.1" fill="#fef08a"/>` +
    `</svg>`,

  // 奥术大法师：星界深紫兜帽 + 浮空星符冠晶 + 秘法紫青双瞳 + 鎏金法袍领饰
  archmage: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-mag-bg" cx="50%" cy="35%" r="68%"><stop offset="0%" stop-color="#6d28d9"/><stop offset="55%" stop-color="#2e1065"/><stop offset="100%" stop-color="#0b0518"/></radialGradient>` +
      `<linearGradient id="hp-mag-cloak" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#8b5cf6"/><stop offset="55%" stop-color="#5b21b6"/><stop offset="100%" stop-color="#2e1065"/></linearGradient>` +
      `<linearGradient id="hp-mag-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#92400e"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-mag-bg)"/>` +
    `<circle cx="20" cy="18" r="14" fill="none" stroke="#c084fc" stroke-width="0.7" stroke-dasharray="2.5 2.5" opacity="0.48"/>` +
    `<circle cx="8.5" cy="11" r="1" fill="#e9d5ff" opacity="0.8"/><circle cx="32" cy="12" r="1.2" fill="#7dd3fc" opacity="0.85"/><circle cx="31" cy="24" r="0.9" fill="#fde047" opacity="0.75"/>` +
    `<path d="M5.5 38L11 26h18l5.5 12z" fill="#3b0764" stroke="url(#hp-mag-gold)" stroke-width="1.3"/>` +
    `<path d="M20 4.5L8.5 30.5h23L20 4.5z" fill="url(#hp-mag-cloak)" stroke="#e9d5ff" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M20 11.5c-4.5 0-7.5 4.2-7.5 9.2 0 4.8 3.2 7.8 7.5 7.8s7.5-3 7.5-7.8c0-5-3-9.2-7.5-9.2z" fill="#120926" stroke="url(#hp-mag-gold)" stroke-width="1"/>` +
    `<ellipse cx="17.2" cy="20.2" rx="2.1" ry="1.2" fill="#38bdf8"/><circle cx="17.2" cy="20.2" r="0.8" fill="#ffffff"/>` +
    `<ellipse cx="22.8" cy="20.2" rx="2.1" ry="1.2" fill="#38bdf8"/><circle cx="22.8" cy="20.2" r="0.8" fill="#ffffff"/>` +
    `<polygon points="20,7.5 22.6,12 20,15.5 17.4,12" fill="#fef08a" stroke="#f59e0b" stroke-width="0.8"/>` +
    `<path d="M12.5 32.5h15" stroke="url(#hp-mag-gold)" stroke-width="2" stroke-linecap="round"/>` +
    `<polygon points="20,29.5 22.5,32.5 20,35.5 17.5,32.5" fill="#e879f9" stroke="#fef08a" stroke-width="0.8"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-mag-gold)" stroke-width="1.5"/>` +
    `<circle cx="4.5" cy="4.5" r="1.1" fill="#e9d5ff"/><circle cx="35.5" cy="4.5" r="1.1" fill="#e9d5ff"/><circle cx="4.5" cy="35.5" r="1.1" fill="#e9d5ff"/><circle cx="35.5" cy="35.5" r="1.1" fill="#e9d5ff"/>` +
    `</svg>`,

  // 翡翠游侠：翠林叠层猎手兜帽 + 鎏金叶纹胸扣 + 锐利琥珀鹰眼 + 紫杉反曲长弓
  ranger: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-rng-bg" cx="45%" cy="35%" r="68%"><stop offset="0%" stop-color="#1e6b3a"/><stop offset="60%" stop-color="#0d3b21"/><stop offset="100%" stop-color="#04190d"/></radialGradient>` +
      `<linearGradient id="hp-rng-hood" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#22c55e"/><stop offset="55%" stop-color="#15803d"/><stop offset="100%" stop-color="#0b4622"/></linearGradient>` +
      `<linearGradient id="hp-rng-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-rng-bg)"/>` +
    `<path d="M29 7.5c5.5 5 5.5 19.5 0 24.5" fill="none" stroke="url(#hp-rng-gold)" stroke-width="2.2" stroke-linecap="round"/>` +
    `<line x1="29" y1="8" x2="29" y2="31.5" stroke="#e2e8f0" stroke-width="0.9" opacity="0.8"/>` +
    `<path d="M6 38c1.5-6 6-9.5 13-9.5s11.5 3.5 13 9.5z" fill="#14532d" stroke="url(#hp-rng-gold)" stroke-width="1.2"/>` +
    `<path d="M19 6.2c-7.4 2.2-11.2 9.5-10.2 22.8h20.4C30.2 15.7 26.4 8.4 19 6.2z" fill="url(#hp-rng-hood)" stroke="#86efac" stroke-width="1.2"/>` +
    `<path d="M19 11.2c-4.2 1.2-6.2 5-6 10.6 0 3.6 2.6 6.2 6 6.2s6-2.6 6-6.2c.2-5.6-1.8-9.4-6-10.6z" fill="#072213"/>` +
    `<path d="M14.2 21.8c1.2 3.2 2.8 4.8 4.8 4.8s3.6-1.6 4.8-4.8c-1.8-1-3.4-1.4-4.8-1.4s-3 .4-4.8 1.4z" fill="#eab38f"/>` +
    `<path d="M15.6 19.4l2.2.4M22.4 19.4l-2.2.4" stroke="#fde047" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M10.5 33.5l19-13.5" stroke="#fef08a" stroke-width="1.4" stroke-linecap="round"/>` +
    `<polygon points="31.5,18.6 27.6,19.4 29.4,22.2" fill="#e2e8f0"/>` +
    `<ellipse cx="19" cy="31" rx="3.2" ry="2" fill="url(#hp-rng-gold)" stroke="#14532d" stroke-width="0.6"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-rng-gold)" stroke-width="1.5"/>` +
    `<circle cx="4.5" cy="4.5" r="1.1" fill="#86efac"/><circle cx="35.5" cy="4.5" r="1.1" fill="#86efac"/><circle cx="4.5" cy="35.5" r="1.1" fill="#86efac"/><circle cx="35.5" cy="35.5" r="1.1" fill="#86efac"/>` +
    `</svg>`,

  // 绯红战神：炽炎绯红战意背景 + 亮象牙骨角双弯重盔 + 精锻亮钢护面 + 炽红怒目 + 鎏金战纹
  warlord: `<svg viewBox="0 0 40 40" class="portrait-svg">` +
    `<defs>` +
      `<radialGradient id="hp-war-bg" cx="50%" cy="38%" r="68%"><stop offset="0%" stop-color="#dc2626"/><stop offset="52%" stop-color="#7f1d1d"/><stop offset="100%" stop-color="#220605"/></radialGradient>` +
      `<linearGradient id="hp-war-iron" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#cbd5e1"/><stop offset="50%" stop-color="#64748b"/><stop offset="100%" stop-color="#334155"/></linearGradient>` +
      `<linearGradient id="hp-war-horn" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="55%" stop-color="#f3e2be"/><stop offset="100%" stop-color="#b49b72"/></linearGradient>` +
      `<linearGradient id="hp-war-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff099"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#9a3412"/></linearGradient>` +
    `</defs>` +
    `<rect width="40" height="40" rx="6" fill="url(#hp-war-bg)"/>` +
    `<circle cx="20" cy="18" r="14" fill="#fb923c" opacity="0.16"/>` +
    `<path d="M5 38c1.8-6.5 6.8-9.5 15-9.5s13.2 3 15 9.5z" fill="#991b1b" stroke="url(#hp-war-gold)" stroke-width="1.4"/>` +
    `<path d="M11 16.5C4.8 14 4 7.8 9 4.8c1.4 3.6 3.2 5.4 6 6.8zm18 0c6.2-2.5 7-8.7 2-11.7-1.4 3.6-3.2 5.4-6 6.8z" fill="url(#hp-war-horn)" stroke="#78350f" stroke-width="0.9"/>` +
    `<path d="M11.2 15.8c0-6.2 17.6-6.2 17.6 0v11.8c0 4.2-3.8 6.8-8.8 6.8s-8.8-2.6-8.8-6.8V15.8z" fill="url(#hp-war-iron)" stroke="url(#hp-war-gold)" stroke-width="1.6"/>` +
    `<path d="M20 9.5v24" stroke="url(#hp-war-gold)" stroke-width="1.6"/>` +
    `<path d="M12.8 18.6h14.4v4.2H12.8z" fill="#180808"/>` +
    `<path d="M14.5 20.7h4M21.5 20.7h4" stroke="#ff4522" stroke-width="1.9" stroke-linecap="round"/>` +
    `<circle cx="16.8" cy="20.7" r="1.0" fill="#fef08a"/><circle cx="23.2" cy="20.7" r="1.0" fill="#fef08a"/>` +
    `<path d="M12.8 15.2h14.4" stroke="url(#hp-war-gold)" stroke-width="1.6"/>` +
    `<path d="M15.5 27.2h9M17 30.2h6" stroke="#e2e8f0" stroke-width="1.2" stroke-linecap="round"/>` +
    `<rect x="1.2" y="1.2" width="37.6" height="37.6" rx="5.2" fill="none" stroke="url(#hp-war-gold)" stroke-width="1.5"/>` +
    `<circle cx="4.5" cy="4.5" r="1.1" fill="#fde047"/><circle cx="35.5" cy="4.5" r="1.1" fill="#fde047"/><circle cx="4.5" cy="35.5" r="1.1" fill="#fde047"/><circle cx="35.5" cy="35.5" r="1.1" fill="#fde047"/>` +
    `</svg>`,
};

const UNIT_EMBLEMS = {
  // 1. 枪兵（棱钢枪尖 + 蓝绸枪缨）
  pikeman: `<defs><linearGradient id="ue-pk-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f8fafc"/><stop offset="55%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient></defs>` +
    `<path d="M12 11.5v10.5" stroke="#a6723c" stroke-width="2.2" stroke-linecap="round"/>` +
    `<path d="M12 2.2l4 7.3-4 2.8-4-2.8 4-7.3z" fill="url(#ue-pk-st)" stroke="#1e293b" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M12 2.5v9.4" stroke="#ffffff" stroke-width="0.9" opacity="0.7"/>` +
    `<path d="M7 14.5l5 1.8 5-1.8-1.2 2.5-3.8-1-3.8 1z" fill="#3b82f6" stroke="#bfdbfe" stroke-width="0.7"/>`,

  // 2. 禁卫戟兵（鎏金月刃长戟 + 皇家蓝金流苏）
  pikeman2: `<defs><linearGradient id="ue-pk2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff7c2"/><stop offset="50%" stop-color="#f5c542"/><stop offset="100%" stop-color="#a16207"/></linearGradient></defs>` +
    `<path d="M12 11v11" stroke="#b45309" stroke-width="2.3" stroke-linecap="round"/>` +
    `<path d="M12 9.5c-4.5-.5-7 1.8-7.5 5 2.5-.8 4.8-.6 7.5 1.2z" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.8"/>` +
    `<path d="M12 11.2l5.5-2.2-1.8 4.2-3.7-.2z" fill="#e2e8f0" stroke="#475569" stroke-width="0.7"/>` +
    `<path d="M12 1.8l3.5 7.4-3.5 2.6-3.5-2.6L12 1.8z" fill="url(#ue-pk2-gd)" stroke="#78350f" stroke-width="0.9"/>` +
    `<path d="M6.5 16l5.5 2 5.5-2" fill="none" stroke="#60a5fa" stroke-width="1.8" stroke-linecap="round"/>`,

  // 3. 弓箭手（紫杉弯弓 + 翠羽精钢箭）
  archer: `<defs><linearGradient id="ue-ar-wd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#86efac"/><stop offset="100%" stop-color="#15803d"/></linearGradient></defs>` +
    `<path d="M8.5 3.5c6.2 2.4 8.5 6.4 8.5 8.5s-2.3 6.1-8.5 8.5" fill="none" stroke="url(#ue-ar-wd)" stroke-width="2.2" stroke-linecap="round"/>` +
    `<line x1="8.5" y1="3.8" x2="8.5" y2="20.2" stroke="#e2e8f0" stroke-width="1.1"/>` +
    `<line x1="4.5" y1="12" x2="19.5" y2="12" stroke="#fde68a" stroke-width="1.8" stroke-linecap="round"/>` +
    `<polygon points="21.5,12 17,9.2 18,12 17,14.8" fill="#f8fafc" stroke="#334155" stroke-width="0.6"/>` +
    `<path d="M4.2 10.2l2.5 1.8-2.5 1.8" fill="none" stroke="#4ade80" stroke-width="1.4" stroke-linecap="round"/>`,

  // 4. 神射手（鎏金复合战弓 + 双重炽金连矢）
  archer2: `<defs><linearGradient id="ue-ar2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="55%" stop-color="#22c55e"/><stop offset="100%" stop-color="#14532d"/></linearGradient></defs>` +
    `<path d="M7.5 2.8c7 2.4 9.5 6.6 9.5 9.2s-2.5 6.8-9.5 9.2" fill="none" stroke="url(#ue-ar2-gd)" stroke-width="2.4" stroke-linecap="round"/>` +
    `<line x1="7.5" y1="3.2" x2="7.5" y2="20.8" stroke="#fef9c3" stroke-width="1.1"/>` +
    `<line x1="3.5" y1="9.6" x2="19.2" y2="9.6" stroke="#fde047" stroke-width="1.7" stroke-linecap="round"/>` +
    `<line x1="3.5" y1="14.4" x2="19.2" y2="14.4" stroke="#fde047" stroke-width="1.7" stroke-linecap="round"/>` +
    `<polygon points="21.6,9.6 17.6,7.4 18.4,9.6 17.6,11.8" fill="#fffbeb" stroke="#b45309" stroke-width="0.6"/>` +
    `<polygon points="21.6,14.4 17.6,12.2 18.4,14.4 17.6,16.6" fill="#fffbeb" stroke="#b45309" stroke-width="0.6"/>`,

  // 5. 狮鹫（金羽展翼 + 锐利鹰喙）
  griffin: `<defs><linearGradient id="ue-gr-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef3c7"/><stop offset="45%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<path d="M2.5 16.5C5 9.5 9 6.8 12.8 6.8c2.4 0 4.8.8 8.7-2.6-1.2 5.4-4.2 8.4-8.2 9.4 2.8.8 5 .2 7-.8-2.2 4.4-6.4 6.8-11.8 6-2.4-.4-4.5-1.1-6-2.3z" fill="url(#ue-gr-wg)" stroke="#78350f" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M6.5 12.8c2.8-2.4 6-3.4 9.6-3.2" fill="none" stroke="#fffbeb" stroke-width="1.1" stroke-linecap="round" opacity="0.8"/>` +
    `<circle cx="11.8" cy="10.2" r="1.2" fill="#1e293b"/><circle cx="12.1" cy="9.9" r="0.45" fill="#fef08a"/>`,

  // 6. 皇家狮鹫（圣金三层羽翼 + 蓝宝皇冠徽）
  griffin2: `<defs><linearGradient id="ue-gr2-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="45%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M2 16.5C4.8 8.8 9.2 6.2 13.2 6.2c2.4 0 5 .8 9-2.8-1.2 5.8-4.5 9-8.8 10 3 .8 5.4.2 7.4-.9-2.2 4.8-6.6 7.2-12.4 6.2-2.5-.4-4.8-1.1-6.4-2.2z" fill="url(#ue-gr2-wg)" stroke="#92400e" stroke-width="1" stroke-linejoin="round"/>` +
    `<path d="M8.5 5.4l1.5-2.6 2 1.8 2-1.8 1.5 2.6z" fill="#fde047" stroke="#92400e" stroke-width="0.6"/>` +
    `<circle cx="12" cy="9.8" r="1.5" fill="#38bdf8" stroke="#fff" stroke-width="0.5"/>`,

  // 7. 剑士（精钢皇家盾 + 蓝纹十字）
  swordsman: `<defs><linearGradient id="ue-sw-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="55%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#475569"/></linearGradient></defs>` +
    `<path d="M12 2.6l7.2 2.9v5.6c0 4.8-3 8.4-7.2 10.3-4.2-1.9-7.2-5.5-7.2-10.3V5.5L12 2.6z" fill="url(#ue-sw-sh)" stroke="#e2e8f0" stroke-width="1.2"/>` +
    `<path d="M12 3.4v17c3.6-1.7 6.2-4.8 6.2-9.2V6.1L12 3.4z" fill="#0f172a" opacity="0.16"/>` +
    `<path d="M12 5.8v12.4M8.2 10.2h7.6" stroke="#2563eb" stroke-width="2.1" stroke-linecap="round"/>`,

  // 8. 十字军圣剑士（鎏金鸢盾 + 炽金圣十字星徽）
  swordsman2: `<defs><linearGradient id="ue-sw2-sh" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="50%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient><linearGradient id="ue-sw2-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff7c2"/><stop offset="50%" stop-color="#f5c542"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M12 2.2l7.8 3.1v6c0 5.1-3.3 8.9-7.8 10.7-4.5-1.8-7.8-5.6-7.8-10.7v-6L12 2.2z" fill="url(#ue-sw2-sh)" stroke="url(#ue-sw2-gd)" stroke-width="1.6"/>` +
    `<path d="M12 5.2v13.6M7.6 10.4h8.8" stroke="url(#ue-sw2-gd)" stroke-width="2.4" stroke-linecap="round"/>` +
    `<polygon points="12,8.4 14,10.4 12,12.4 10,10.4" fill="#ef4444" stroke="#fef08a" stroke-width="0.6"/>`,

  // 9. 骑士（皇家蓝钢长枪 + 鎏金护手）
  champion: `<defs><linearGradient id="ue-ch-bl" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#1d4ed8"/><stop offset="55%" stop-color="#60a5fa"/><stop offset="100%" stop-color="#f8fafc"/></linearGradient></defs>` +
    `<path d="M4.2 19.8L17.5 4.5l2 2L6.2 19.8H4.2z" fill="url(#ue-ch-bl)" stroke="#e2e8f0" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M11.5 11.2l5.8-1.6-2.5 4.2z" fill="#3b82f6" stroke="#93c5fd" stroke-width="0.7"/>` +
    `<path d="M6.2 13.8l4 4" stroke="#fbbf24" stroke-width="2.3" stroke-linecap="round"/>` +
    `<circle cx="5.2" cy="18.8" r="1.5" fill="#fbbf24"/>`,

  // 10. 精锐圣骑（炽金冲锋骑枪 + 蓝宝石星钻）
  champion2: `<defs><linearGradient id="ue-ch2-gd" x1="0" y1="1" x2="1" y2="0"><stop offset="0%" stop-color="#b45309"/><stop offset="50%" stop-color="#fde047"/><stop offset="100%" stop-color="#fffbeb"/></linearGradient></defs>` +
    `<path d="M3.5 20.5L16.5 4.2l3.3 2.5L6.8 20.5H3.5z" fill="url(#ue-ch2-gd)" stroke="#92400e" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M5.5 13.6l4.8 4.8" stroke="#fff7c2" stroke-width="2.3" stroke-linecap="round"/>` +
    `<polygon points="18.2,2.6 21.4,5.8 18.2,9 15,5.8" fill="#38bdf8" stroke="#fffbeb" stroke-width="0.9"/>`,

  // 11. 圣殿天使（双环圣光环 + 昂扬象牙鎏金圣翼 + 炽金符文圣剑）
  angel: `<defs><linearGradient id="ue-ang-wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#f5e6c4"/><stop offset="100%" stop-color="#d9a441"/></linearGradient><linearGradient id="ue-ang-sw" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fde047"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>` +
    `<ellipse cx="12" cy="3.8" rx="4.8" ry="1.5" fill="none" stroke="#fde047" stroke-width="1.5"/>` +
    `<path d="M1.6 7.5c3.4-1.2 6.8.6 9 4.5-2.6 2.8-5.4 3.6-7.6 2.2-1.4-1-1.9-3.6-1.4-6.7zm20.8 0c-3.4-1.2-6.8.6-9 4.5 2.6 2.8 5.4 3.6 7.6 2.2 1.4-1 1.9-3.6 1.4-6.7z" fill="url(#ue-ang-wg)" stroke="#b45309" stroke-width="0.9"/>` +
    `<path d="M12 6.2v15.4" stroke="url(#ue-ang-sw)" stroke-width="2.3" stroke-linecap="round"/>` +
    `<path d="M8.4 11.4h7.2" stroke="#f59e0b" stroke-width="2.1" stroke-linecap="round"/>` +
    `<polygon points="12,9.7 13.6,11.4 12,13.1 10.4,11.4" fill="#38bdf8" stroke="#fffbeb" stroke-width="0.55"/>`,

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

  // 16. 上古黑龙（赤黑龙首 + 弯角鎏金鳞边 + 熔金龙目 + 炽焰龙息）
  dragon: `<defs><linearGradient id="ue-dr-sc" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ef4444"/><stop offset="45%" stop-color="#991b1b"/><stop offset="100%" stop-color="#1f1116"/></linearGradient><linearGradient id="ue-dr-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>` +
    `<path d="M2.5 16.8c2-5.4 5.2-8.4 8.5-9.6L13.2 2.6l2.8 3.6 4.8-1.4-2.2 4.6c1.5 3.1 1.4 6.2-.8 8.6l-3.4-2.2-3 3.2-2.4-2.2-6.5 0z" fill="url(#ue-dr-sc)" stroke="url(#ue-dr-gd)" stroke-width="1.2" stroke-linejoin="round"/>` +
    `<path d="M13.2 3.2l-1.4 3.6M19.8 5.2l-2.6 2.6" stroke="#fef3c7" stroke-width="1.1" stroke-linecap="round"/>` +
    `<polygon points="12.8,9.8 15.6,9 14.4,11.2" fill="#fde047"/>` +
    `<circle cx="14.2" cy="10" r="0.55" fill="#ffffff"/>` +
    `<path d="M3.2 14.6l2.6-1.2" stroke="#fb923c" stroke-width="1.1" stroke-linecap="round" opacity="0.85"/>`,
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
