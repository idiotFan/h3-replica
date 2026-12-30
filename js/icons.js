// ================= 商业级中世纪奇幻鎏金宝石 SVG 图标库（35 枚全套收藏珐琅级精雕矢量图标） =================
// 零外链依赖、确定性唯一局部渐变 ID（免疫 Chromium 隐藏面板 display:none 渐变冲突），
// 全 35 枚与 16 枚兵种珐琅徽章统一倒角鎏金/精钢边框与左上方向性高光（51/51 收藏徽章视觉一致），
// 兼顾 14px 队列微缩清晰度与 48px 面板金属/宝石光泽，完整保留 currentColor 主题自适应控件图标。

const RAW = {
  gold:
    `<defs>` +
      `<radialGradient id="ic-gold-f" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#fffef2"/><stop offset="44%" stop-color="#f7ca44"/><stop offset="80%" stop-color="#c98512"/><stop offset="100%" stop-color="#7c4706"/></radialGradient>` +
      `<linearGradient id="ic-gold-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#fde047"/><stop offset="76%" stop-color="#b45309"/><stop offset="100%" stop-color="#5c2d06"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="9.4" fill="url(#ic-gold-f)" stroke="url(#ic-gold-rim)" stroke-width="1.5"/>` +
    `<circle cx="12" cy="12" r="7.4" fill="none" stroke="#5a3605" stroke-opacity=".35" stroke-width="0.6"/>` +
    `<circle cx="12" cy="12" r="6.3" fill="none" stroke="#fff9d6" stroke-opacity=".82" stroke-width="0.95"/>` +
    `<path d="M12 6.8v10.4M9.4 9.8c0-1.1 1.1-1.8 2.6-1.8s2.6.7 2.6 1.8c0 2-5.2 1.7-5.2 3.8 0 1.1 1.1 1.9 2.6 1.9s2.6-.8 2.6-1.9" fill="none" stroke="#5a3605" stroke-width="1.55" stroke-linecap="round"/>` +
    `<path d="M6.4 6.6a7.8 7.8 0 017.8-2.2" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="1.15" stroke-linecap="round"/>` +
    `<circle cx="8.1" cy="7.2" r="0.72" fill="#ffffff"/>`,

  wood:
    `<defs>` +
      `<linearGradient id="ic-wood-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#e2a868"/><stop offset="48%" stop-color="#9e6530"/><stop offset="100%" stop-color="#523012"/></linearGradient>` +
      `<radialGradient id="ic-wood-e" cx="40%" cy="35%" r="64%"><stop offset="0%" stop-color="#fff4d8"/><stop offset="56%" stop-color="#d8ae74"/><stop offset="100%" stop-color="#8b5a2b"/></radialGradient>` +
      `<linearGradient id="ic-wood-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef3c7"/><stop offset="52%" stop-color="#b47536"/><stop offset="100%" stop-color="#6b3e16"/></linearGradient>` +
    `</defs>` +
    `<rect x="2.6" y="13.0" width="14.6" height="5.6" rx="2.8" fill="url(#ic-wood-b)" stroke="url(#ic-wood-rim)" stroke-width="1.4"/>` +
    `<rect x="6.6" y="6.4" width="14.6" height="5.6" rx="2.8" fill="url(#ic-wood-b)" stroke="url(#ic-wood-rim)" stroke-width="1.4"/>` +
    `<path d="M8.6 7.9h7.8M4.6 14.5h7.4" stroke="#fffef5" stroke-opacity=".80" stroke-width="1.05" stroke-linecap="round"/>` +
    `<path d="M7.8 10.6h6.4M4.0 17.2h6.2" stroke="#3b1e08" stroke-opacity=".42" stroke-width="0.7" stroke-linecap="round"/>` +
    `<circle cx="18.6" cy="9.2" r="2.35" fill="url(#ic-wood-e)" stroke="#6b3e16" stroke-width="1.15"/><circle cx="18.6" cy="9.2" r="0.85" fill="#7c471a"/><circle cx="17.8" cy="8.4" r="0.50" fill="#ffffff"/>` +
    `<circle cx="14.4" cy="15.8" r="2.35" fill="url(#ic-wood-e)" stroke="#6b3e16" stroke-width="1.15"/><circle cx="14.4" cy="15.8" r="0.85" fill="#7c471a"/><circle cx="13.6" cy="15.0" r="0.50" fill="#ffffff"/>`,

  ore:
    `<defs>` +
      `<linearGradient id="ic-ore-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f1f5f9"/><stop offset="48%" stop-color="#8b97a8"/><stop offset="100%" stop-color="#333c4a"/></linearGradient>` +
      `<linearGradient id="ic-ore-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
      `<linearGradient id="ic-ore-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#7dd3fc"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>` +
      `<linearGradient id="ic-ore-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb"/><stop offset="50%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/></linearGradient>` +
    `</defs>` +
    `<polygon points="3.5,18 5.8,8.8 12,4.4 19.2,7.8 21,17.2 13.8,20.2" fill="url(#ic-ore-m)" stroke="url(#ic-ore-rim)" stroke-width="1.45" stroke-linejoin="round"/>` +
    `<polygon points="12,4.4 19.2,7.8 15,13 9,10.8" fill="#ffffff" fill-opacity=".55"/>` +
    `<polygon points="5.8,8.8 9,10.8 10,18.2 3.5,18" fill="#1e293b" fill-opacity=".46"/>` +
    `<path d="M6.4 9.0L11.8 5.1" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.95" stroke-linecap="round"/>` +
    `<polygon points="13.0,9.0 16.5,10.5 14.5,14.9 11.6,12.8" fill="url(#ic-ore-g)" stroke="#ffffff" stroke-width="0.65"/>` +
    `<circle cx="14.0" cy="10.7" r="0.6" fill="#ffffff"/>` +
    `<polygon points="7.4,11.6 10.3,12.8 9.2,16.2 6.8,14.8" fill="url(#ic-ore-a)" stroke="#fffef2" stroke-width="0.58"/>`,

  crystal:
    `<defs>` +
      `<linearGradient id="ic-cry-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fdf4ff"/><stop offset="42%" stop-color="#c084fc"/><stop offset="78%" stop-color="#7e22ce"/><stop offset="100%" stop-color="#3b0764"/></linearGradient>` +
      `<linearGradient id="ic-cry-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="45%" stop-color="#e9d5ff"/><stop offset="100%" stop-color="#4c1d95"/></linearGradient>` +
    `</defs>` +
    `<polygon points="12,2.0 19.2,8.8 15.2,22 8.8,22 4.8,8.8" fill="url(#ic-cry-m)" stroke="url(#ic-cry-rim)" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<polygon points="12,2.0 19.2,8.8 12,12.8 4.8,8.8" fill="#fae8ff" fill-opacity=".72"/>` +
    `<polygon points="12,12.8 19.2,8.8 15.2,22 12,22" fill="#2e1065" fill-opacity=".28"/>` +
    `<path d="M12 2.2v19.6M4.8 8.8L12 12.8l7.2-4" fill="none" stroke="#ffffff" stroke-opacity=".68" stroke-width="0.95"/>` +
    `<path d="M6.2 8.6L11.8 3.2" stroke="#ffffff" stroke-opacity=".92" stroke-width="0.95" stroke-linecap="round"/>` +
    `<circle cx="10.2" cy="7.2" r="0.95" fill="#ffffff"/>`,

  sword:
    `<defs><linearGradient id="ic-sw-bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="44%" stop-color="#dce4ee"/><stop offset="100%" stop-color="#64748b"/></linearGradient><linearGradient id="ic-sw-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#475569"/></linearGradient><linearGradient id="ic-sw-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="48%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<path d="M19.5 2.4l2.1 2.1-10.1 10.1-2.1-2.1 10.1-10.1z" fill="url(#ic-sw-bl)" stroke="url(#ic-sw-rim)" stroke-width="1.32" stroke-linejoin="round"/>` +
    `<path d="M19.8 4.2L11.4 12.6" stroke="#ffffff" stroke-opacity=".96" stroke-width="1.2" stroke-linecap="round"/>` +
    `<circle cx="19.8" cy="4.2" r="0.72" fill="#ffffff"/>` +
    `<path d="M7.2 12.2l4.6 4.6M5.8 18.2l3.4-3.4" stroke="url(#ic-sw-gd)" stroke-width="2.3" stroke-linecap="round"/>` +
    `<path d="M7.6 12.6l3.8 3.8" stroke="#fffef2" stroke-opacity=".86" stroke-width="0.72" stroke-linecap="round"/>` +
    `<circle cx="4.8" cy="19.2" r="1.72" fill="url(#ic-sw-gd)" stroke="#fde047" stroke-width="0.78"/><circle cx="4.3" cy="18.7" r="0.62" fill="#ffffff"/>`,

  shield:
    `<defs><linearGradient id="ic-sh-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="48%" stop-color="#2563eb"/><stop offset="100%" stop-color="#172554"/></linearGradient><linearGradient id="ic-sh-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="42%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient></defs>` +
    `<path d="M12 2.4l8.2 3.1v6.2c0 5.1-3.5 8.8-8.2 10.4-4.7-1.6-8.2-5.3-8.2-10.4V5.5L12 2.4z" fill="url(#ic-sh-bg)" stroke="url(#ic-sh-rim)" stroke-width="1.85" stroke-linejoin="round"/>` +
    `<path d="M12 3.5v17.2c3.8-1.4 6.6-4.5 6.6-8.9V6.5L12 3.5z" fill="#0f172a" fill-opacity=".26"/>` +
    `<path d="M5.2 6.5L11.7 3.8" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M12 4.1l6.4 2.4v5.1c0 4.1-2.6 7.1-6.4 8.5-3.8-1.4-6.4-4.4-6.4-8.5V6.5L12 4.1z" fill="none" stroke="#fef08a" stroke-opacity=".46" stroke-width="0.55"/>` +
    `<path d="M12 5.2v13.8M7.8 9.8h8.4" stroke="url(#ic-sh-rim)" stroke-width="1.45" stroke-linecap="round"/>` +
    `<circle cx="12" cy="9.8" r="1.05" fill="#fffef2" stroke="#92400e" stroke-width="0.35"/>`,

  mp:
    `<defs>` +
      `<radialGradient id="ic-mp-g" cx="35%" cy="36%" r="70%"><stop offset="0%" stop-color="#ffffff"/><stop offset="38%" stop-color="#38bdf8"/><stop offset="78%" stop-color="#1d4ed8"/><stop offset="100%" stop-color="#172554"/></radialGradient>` +
      `<linearGradient id="ic-mp-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="50%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
    `</defs>` +
    `<path d="M12 2.2C7.8 7.8 5.6 11.4 5.6 15a6.4 6.4 0 0012.8 0c0-3.6-2.2-7.2-6.4-12.8z" fill="url(#ic-mp-g)" stroke="url(#ic-mp-rim)" stroke-width="1.45" stroke-linejoin="round"/>` +
    `<path d="M8.8 14.2a3.2 3.2 0 003.2 3.2" fill="none" stroke="#ffffff" stroke-opacity=".92" stroke-width="1.45" stroke-linecap="round"/>` +
    `<path d="M11.6 4.4C9.5 7.4 7.7 10.2 7.3 12.8" fill="none" stroke="#ffffff" stroke-opacity=".68" stroke-width="0.85" stroke-linecap="round"/>` +
    `<circle cx="10.0" cy="10.2" r="1.18" fill="#ffffff"/>`,

  move:
    `<defs>` +
      `<linearGradient id="ic-mv-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ecfccb"/><stop offset="44%" stop-color="#4ade80"/><stop offset="82%" stop-color="#15803d"/><stop offset="100%" stop-color="#052e16"/></linearGradient>` +
      `<linearGradient id="ic-mv-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef0"/><stop offset="46%" stop-color="#fde047"/><stop offset="100%" stop-color="#14532d"/></linearGradient>` +
    `</defs>` +
    `<path d="M3.8 16.2l4.2-2.1 2-6 4.1 2 2-4.2 4.1 3-3.1 7.2-7.2 4.1-6.1-4z" fill="url(#ic-mv-g)" stroke="url(#ic-mv-rim)" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M10.8 10.6l3.4 1.6 1.5-3.2" fill="none" stroke="#fef08a" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M5.4 15.8l3.2-1.6 1.6-4.6" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="15.8" cy="7.5" r="0.65" fill="#ffffff"/>`,

  castle:
    `<defs>` +
      `<linearGradient id="ic-cs-st" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="52%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#64748b"/></linearGradient>` +
      `<linearGradient id="ic-cs-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="45%" stop-color="#f5c542"/><stop offset="100%" stop-color="#334155"/></linearGradient>` +
      `<linearGradient id="ic-cs-fl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="50%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient>` +
    `</defs>` +
    `<path d="M3 21V9h3v2.2h2V9h3v2.2h2V9h3v2.2h2V9h3v12H3z" fill="url(#ic-cs-st)" stroke="url(#ic-cs-rim)" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M12 10.6h8.2V20H12z" fill="#1e293b" fill-opacity=".16"/>` +
    `<path d="M4.2 10.0v9.8" stroke="#ffffff" stroke-opacity=".84" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M9.8 21v-5a2.2 2.2 0 014.4 0v5z" fill="#1e293b" stroke="#fde047" stroke-width="1.05"/>` +
    `<circle cx="12" cy="17.2" r="0.92" fill="#fde047"/><circle cx="11.7" cy="16.9" r="0.35" fill="#ffffff"/>` +
    `<line x1="12" y1="2.8" x2="12" y2="9" stroke="#fde047" stroke-width="1.5" stroke-linecap="round"/>` +
    `<polygon points="12,3 17.6,5.1 12,7.2" fill="url(#ic-cs-fl)" stroke="#fffef2" stroke-width="0.78" stroke-linejoin="round"/>`,

  hero:
    `<defs>` +
      `<radialGradient id="ic-hr-h" cx="36%" cy="30%" r="68%"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#8c4a06"/></radialGradient>` +
      `<linearGradient id="ic-hr-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="50%" stop-color="#2563eb"/><stop offset="100%" stop-color="#172554"/></linearGradient>` +
      `<linearGradient id="ic-hr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="44%" stop-color="#fde047"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="7.5" r="3.95" fill="url(#ic-hr-h)" stroke="url(#ic-hr-rim)" stroke-width="1.35"/>` +
    `<path d="M9.5 5.6a3.1 3.1 0 013.6-.9" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M4.8 20.6c.9-4.7 3.7-6.8 7.2-6.8s6.3 2.1 7.2 6.8z" fill="url(#ic-hr-c)" stroke="url(#ic-hr-rim)" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="M6.8 16.4c1.3-1.2 2.9-1.8 5.2-1.8" fill="none" stroke="#ffffff" stroke-opacity=".76" stroke-width="0.9" stroke-linecap="round"/>` +
    `<path d="M12 13.8v6.2" stroke="#fef08a" stroke-opacity=".86" stroke-width="1.2"/>` +
    `<circle cx="12" cy="15.8" r="0.9" fill="#fffef2" stroke="#92400e" stroke-width="0.35"/>`,

  book:
    `<defs>` +
      `<linearGradient id="ic-bk-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#d8b4fe"/><stop offset="48%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#2e0752"/></linearGradient>` +
      `<linearGradient id="ic-bk-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="44%" stop-color="#fde047"/><stop offset="80%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<path d="M3.8 5.4A2.4 2.4 0 016.2 3H12v17H6.2a2.4 2.4 0 00-2.4 2V5.4zM20.2 5.4A2.4 2.4 0 0017.8 3H12v17h5.8a2.4 2.4 0 012.4 2V5.4z" fill="url(#ic-bk-c)" stroke="url(#ic-bk-g)" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="M5.1 5.0A1.6 1.6 0 016.5 4h4.4" fill="none" stroke="#ffffff" stroke-opacity=".82" stroke-width="0.8" stroke-linecap="round"/>` +
    `<path d="M6.8 7.5h3M6.8 10.7h2.6M14.2 7.5h3M14.2 10.7h2.6" stroke="#fff7c2" stroke-opacity=".90" stroke-width="1.15" stroke-linecap="round"/>` +
    `<polygon points="12,9.8 13.5,11.6 12,13.4 10.5,11.6" fill="#fde047" stroke="#fffef2" stroke-width="0.55"/><circle cx="11.7" cy="11.2" r="0.45" fill="#ffffff"/>`,

  skull:
    `<defs>` +
      `<radialGradient id="ic-sk-b" cx="36%" cy="28%" r="72%"><stop offset="0%" stop-color="#ffffff"/><stop offset="54%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#64748b"/></radialGradient>` +
      `<linearGradient id="ic-sk-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="46%" stop-color="#94a3b8"/><stop offset="100%" stop-color="#1e293b"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="10.2" r="6.6" fill="url(#ic-sk-b)" stroke="url(#ic-sk-rim)" stroke-width="1.4"/>` +
    `<path d="M7.6 6.8a5.2 5.2 0 015.0-2.4" fill="none" stroke="#ffffff" stroke-opacity=".92" stroke-width="1.05" stroke-linecap="round"/>` +
    `<rect x="8.4" y="15.8" width="7.2" height="4.2" rx="1.1" fill="url(#ic-sk-b)" stroke="url(#ic-sk-rim)" stroke-width="1.25"/>` +
    `<circle cx="9.4" cy="10" r="1.65" fill="#0f172a"/><circle cx="14.6" cy="10" r="1.65" fill="#0f172a"/>` +
    `<circle cx="9.4" cy="10" r="0.78" fill="#38bdf8"/><circle cx="14.6" cy="10" r="0.78" fill="#38bdf8"/>` +
    `<circle cx="9.1" cy="9.7" r="0.32" fill="#ffffff"/><circle cx="14.3" cy="9.7" r="0.32" fill="#ffffff"/>` +
    `<path d="M10.4 16.5v3M12 16.5v3M13.6 16.5v3" stroke="#475569" stroke-width="0.95"/>`,

  crown:
    `<defs><linearGradient id="ic-cr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="42%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#8c3b06"/></linearGradient><linearGradient id="ic-cr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fef08a"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<path d="M3 16.8L5 6.8l4.4 4L12 4.8l2.6 6 4.4-4 2 10H3z" fill="url(#ic-cr-g)" stroke="url(#ic-cr-rim)" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M5.2 7.8l4.0 3.6L12 5.6" fill="none" stroke="#ffffff" stroke-opacity=".92" stroke-width="0.95" stroke-linecap="round"/>` +
    `<circle cx="12" cy="4.4" r="0.88" fill="#fffef2" stroke="#92400e" stroke-width="0.35"/>` +
    `<rect x="3" y="16.8" width="18" height="3.2" rx="1" fill="url(#ic-cr-g)" stroke="url(#ic-cr-rim)" stroke-width="1.25"/>` +
    `<line x1="4.4" y1="17.8" x2="19.6" y2="17.8" stroke="#fffef2" stroke-opacity=".76" stroke-width="0.65" stroke-linecap="round"/>` +
    `<circle cx="12" cy="13.2" r="1.48" fill="#ef4444" stroke="#fffef2" stroke-width="0.65"/><circle cx="11.5" cy="12.7" r="0.52" fill="#ffffff"/>` +
    `<circle cx="7.4" cy="14" r="1.12" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.45"/><circle cx="16.6" cy="14" r="1.12" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.45"/>`,

  trophy:
    `<defs><linearGradient id="ic-tr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="44%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#8c3b06"/></linearGradient><linearGradient id="ic-tr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fef08a"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<path d="M6.8 3.8h10.4v5.2a5.2 5.2 0 01-10.4 0V3.8z" fill="url(#ic-tr-g)" stroke="url(#ic-tr-rim)" stroke-width="1.4"/>` +
    `<path d="M6.8 5.8H3.8v2.2a3 3 0 003 3M17.2 5.8h3v2.2a3 3 0 01-3 3M12 14.2v4.3M8.2 20.2h7.6" fill="none" stroke="url(#ic-tr-g)" stroke-width="1.95" stroke-linecap="round"/>` +
    `<path d="M9.0 5.2v4.2" stroke="#ffffff" stroke-opacity=".94" stroke-width="1.25" stroke-linecap="round"/>` +
    `<circle cx="12" cy="8.4" r="1.35" fill="#ef4444" stroke="#fffef2" stroke-width="0.62"/><circle cx="11.5" cy="7.9" r="0.50" fill="#ffffff"/>`,

  gear:
    `<defs><linearGradient id="ic-gr-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="48%" stop-color="#fde047"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="2.1"/>` +
    `<circle cx="12" cy="12" r="2.7" fill="url(#ic-gr-m)" stroke="#78350f" stroke-width="0.7"/>` +
    `<circle cx="11.4" cy="11.4" r="0.85" fill="#ffffff" fill-opacity=".90"/>` +
    `<path d="M12 2.2v3.0M12 18.8v3.0M5 5l2.2 2.2M16.8 16.8L19 19M2.2 12h3.0M18.8 12h3.0M5 19l2.2-2.2M16.8 7.2L19 5" stroke="currentColor" stroke-width="2.05" stroke-linecap="round"/>` +
    `<path d="M8.3 8.3a5.2 5.2 0 014.6-1.4" fill="none" stroke="#ffffff" stroke-opacity=".78" stroke-width="0.85" stroke-linecap="round"/>`,

  star:
    `<defs>` +
      `<linearGradient id="ic-st-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="42%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#7c2d12"/></linearGradient>` +
      `<linearGradient id="ic-st-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<polygon points="12,2.2 15,8.3 21.7,9.3 16.8,14 18,20.7 12,17.5 6,20.7 7.2,14 2.3,9.3 9,8.3" fill="url(#ic-st-g)" stroke="url(#ic-st-rim)" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<polygon points="12,3.8 14.0,8.7 12,12.2 10.0,8.7" fill="#ffffff" fill-opacity=".68"/>` +
    `<path d="M9.6 8.8L11.8 4.2" stroke="#ffffff" stroke-opacity=".90" stroke-width="0.85" stroke-linecap="round"/>` +
    `<circle cx="12" cy="10.6" r="1.05" fill="#ffffff" fill-opacity=".92"/>`,

  fire:
    `<defs>` +
      `<linearGradient id="ic-fr-g" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#991b1b"/><stop offset="46%" stop-color="#f97316"/><stop offset="84%" stop-color="#fde047"/><stop offset="100%" stop-color="#fffef2"/></linearGradient>` +
      `<linearGradient id="ic-fr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef0"/><stop offset="48%" stop-color="#fb923c"/><stop offset="100%" stop-color="#7c2d12"/></linearGradient>` +
      `<radialGradient id="ic-fr-c" cx="50%" cy="60%" r="55%"><stop offset="0%" stop-color="#ffffff"/><stop offset="62%" stop-color="#fef08a"/><stop offset="100%" stop-color="#fb923c"/></radialGradient>` +
    `</defs>` +
    `<path d="M12.5 2.2c1.5 3.6-1 5.6 1.5 8.1 1.3-1.2 2-2.8 2-4 2.6 2.2 3.6 5.1 3.6 7.7A7.6 7.6 0 014.4 14c0-4 2.8-6.8 5.1-8.6-.2 2 .8 3.2 2 3.8-.5-2.5-.3-4.6 1-7z" fill="url(#ic-fr-g)" stroke="url(#ic-fr-rim)" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<path d="M6.4 13.6c.2-2.5 1.4-4.7 3.0-6.2" fill="none" stroke="#ffffff" stroke-opacity=".72" stroke-width="0.85" stroke-linecap="round"/>` +
    `<path d="M12 11.8c1.6 1.7 2.6 3.2 2.6 4.8a2.6 2.6 0 01-5.2 0c0-1.6 1.0-3.1 2.6-4.8z" fill="url(#ic-fr-c)"/>` +
    `<circle cx="11.9" cy="16.2" r="1.0" fill="#ffffff"/>`,

  water:
    `<defs>` +
      `<radialGradient id="ic-wt-g" cx="35%" cy="36%" r="70%"><stop offset="0%" stop-color="#ffffff"/><stop offset="40%" stop-color="#38bdf8"/><stop offset="80%" stop-color="#0284c7"/><stop offset="100%" stop-color="#0c4a6e"/></radialGradient>` +
      `<linearGradient id="ic-wt-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe"/><stop offset="50%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#082f49"/></linearGradient>` +
    `</defs>` +
    `<path d="M12 2.6c4.2 5.3 6.7 8.4 6.7 11.8a6.7 6.7 0 11-13.4 0c0-3.4 2.5-6.5 6.7-11.8z" fill="url(#ic-wt-g)" stroke="url(#ic-wt-rim)" stroke-width="1.4"/>` +
    `<path d="M8.8 13.7a3.2 3.2 0 003.2 3.2" fill="none" stroke="#ffffff" stroke-opacity=".92" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M11.6 4.8c-2.0 2.7-3.6 5.2-4.2 7.4" fill="none" stroke="#ffffff" stroke-opacity=".70" stroke-width="0.85" stroke-linecap="round"/>` +
    `<circle cx="10.0" cy="10.2" r="1.12" fill="#ffffff"/>`,

  air:
    `<defs>` +
      `<linearGradient id="ic-ar-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#0284c7"/></linearGradient>` +
    `</defs>` +
    `<path d="M2.8 9.8h11.2a3 3 0 10-2.8-4M2.8 14h15.2a2.5 2.5 0 11-2.3 3.5M2.8 18.2h8.4" fill="none" stroke="#0c4a6e" stroke-width="3.2" stroke-linecap="round" opacity=".38"/>` +
    `<path d="M2.8 9.8h11.2a3 3 0 10-2.8-4M2.8 14h15.2a2.5 2.5 0 11-2.3 3.5M2.8 18.2h8.4" fill="none" stroke="url(#ic-ar-g)" stroke-width="2.28" stroke-linecap="round"/>` +
    `<path d="M3.6 9.3h7.8M3.6 13.5h10.2" fill="none" stroke="#ffffff" stroke-opacity=".94" stroke-width="0.82" stroke-linecap="round"/>` +
    `<circle cx="18.2" cy="8.2" r="0.95" fill="#e0f2fe"/><circle cx="14.2" cy="18.4" r="0.72" fill="#ffffff"/>`,

  earth:
    `<defs>` +
      `<linearGradient id="ic-er-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d9f99d"/><stop offset="48%" stop-color="#65a30d"/><stop offset="100%" stop-color="#1a3d0e"/></linearGradient>` +
      `<linearGradient id="ic-er-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f7fee7"/><stop offset="48%" stop-color="#84cc16"/><stop offset="100%" stop-color="#14532d"/></linearGradient>` +
    `</defs>` +
    `<polygon points="2.8,19.4 10,5.4 15,14 17.6,9.6 21.2,19.4" fill="url(#ic-er-g)" stroke="url(#ic-er-rim)" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<polygon points="10,5.4 12.2,9.8 10,11.0 8.1,9.4" fill="#ffffff" fill-opacity=".88"/>` +
    `<path d="M4.2 18.0L9.8 6.8" stroke="#ffffff" stroke-opacity=".76" stroke-width="0.85" stroke-linecap="round"/>` +
    `<polygon points="17.6,9.6 19.0,13.0 17.4,13.4 16.4,12.2" fill="#ecfccb" fill-opacity=".78"/>`,

  auto:
    `<defs>` +
      `<linearGradient id="ic-au-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="42%" stop-color="#fde047"/><stop offset="80%" stop-color="#ea580c"/><stop offset="100%" stop-color="#7c2d12"/></linearGradient>` +
      `<linearGradient id="ic-au-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<path d="M13.2 2L4 13.8h7l-1.1 8.2L19.8 10h-7l.4-8z" fill="url(#ic-au-g)" stroke="url(#ic-au-rim)" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<path d="M12.3 4.6L6.6 12.2h4.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.95" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="12.6" cy="4.2" r="0.65" fill="#ffffff"/>`,

  speed:
    `<defs><linearGradient id="ic-sp-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="50%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<polygon points="3.6,5.6 12.4,12 3.6,18.4" fill="currentColor" stroke="currentColor" stroke-width="0.8" stroke-linejoin="round"/>` +
    `<polygon points="11.6,5.6 20.4,12 11.6,18.4" fill="url(#ic-sp-g)" stroke="currentColor" stroke-width="0.9" stroke-linejoin="round"/>` +
    `<path d="M4.8 7.6l5.4 3.9M12.8 7.6l5.4 3.9" stroke="#ffffff" stroke-opacity=".72" stroke-width="0.85" stroke-linecap="round"/>`,

  wait:
    `<defs><linearGradient id="ic-wa-s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="50%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M6 3h12M6 21h12M7.2 3v4l4.8 5-4.8 5v4M16.8 3v4L12 12l4.8 5v4" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<polygon points="9.2,18.8 14.8,18.8 12,15.2" fill="url(#ic-wa-s)"/>` +
    `<polygon points="9.8,5.6 14.2,5.6 12,8.4" fill="url(#ic-wa-s)" fill-opacity=".68"/>` +
    `<line x1="7.2" y1="3.0" x2="12.6" y2="3.0" stroke="#ffffff" stroke-opacity=".76" stroke-width="0.8" stroke-linecap="round"/>`,

  retreat:
    `<defs><linearGradient id="ic-rt-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="52%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M9 14l-5-4 5-4M4 10h10a5 5 0 010 10h-3" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M8.4 6.8L5.2 9.4" stroke="#ffffff" stroke-opacity=".74" stroke-width="0.85" stroke-linecap="round"/>` +
    `<circle cx="11.2" cy="20" r="1.15" fill="url(#ic-rt-g)"/>`,

  map:
    `<defs><linearGradient id="ic-mp-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2" stop-opacity=".30"/><stop offset="100%" stop-color="#f59e0b" stop-opacity=".14"/></linearGradient><radialGradient id="ic-mp-pin" cx="38%" cy="35%" r="65%"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></radialGradient></defs>` +
    `<polygon points="3,6 9,4 15,6 21,4 21,18 15,20 9,18 3,20" fill="url(#ic-mp-p)" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"/>` +
    `<path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="1.35"/>` +
    `<path d="M4.2 6.8L8.4 5.3" stroke="#ffffff" stroke-opacity=".72" stroke-width="0.8" stroke-linecap="round"/>` +
    `<circle cx="12" cy="11.5" r="1.7" fill="url(#ic-mp-pin)" stroke="#78350f" stroke-width="0.5"/><circle cx="11.5" cy="11.0" r="0.52" fill="#ffffff"/>`,

  compass:
    `<defs>` +
      `<linearGradient id="ic-cp-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="44%" stop-color="#fde047"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ic-cp-n" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fecaca"/><stop offset="50%" stop-color="#ef4444"/><stop offset="100%" stop-color="#991b1b"/></linearGradient>` +
      `<linearGradient id="ic-cp-s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#fde68a"/><stop offset="100%" stop-color="#b45309"/></linearGradient>` +
    `</defs>` +
    `<circle cx="12" cy="12" r="9.2" fill="#0f172a" fill-opacity=".42" stroke="url(#ic-cp-rim)" stroke-width="1.65"/>` +
    `<path d="M6.2 6.4a8.2 8.2 0 017.8-2.0" fill="none" stroke="#ffffff" stroke-opacity=".78" stroke-width="0.85" stroke-linecap="round"/>` +
    `<polygon points="16.4,7.6 13.5,13.5 10.5,10.5" fill="url(#ic-cp-n)" stroke="#7f1d1d" stroke-width="0.65" stroke-linejoin="round"/>` +
    `<polygon points="7.6,16.4 10.5,10.5 13.5,13.5" fill="url(#ic-cp-s)" stroke="#78350f" stroke-width="0.65" stroke-linejoin="round"/>` +
    `<circle cx="12" cy="12" r="1.3" fill="#fffbeb" stroke="#78350f" stroke-width="0.6"/><circle cx="11.6" cy="11.6" r="0.45" fill="#ffffff"/>`,

  calendar:
    `<defs><linearGradient id="ic-cl-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="50%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<rect x="3" y="5" width="18" height="16" rx="2.2" fill="#fef3c7" fill-opacity=".12" stroke="currentColor" stroke-width="1.75"/>` +
    `<path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"/>` +
    `<line x1="5.0" y1="6.4" x2="12.0" y2="6.4" stroke="#ffffff" stroke-opacity=".68" stroke-width="0.8" stroke-linecap="round"/>` +
    `<rect x="7.0" y="13.0" width="3.4" height="3.0" rx="0.6" fill="url(#ic-cl-g)" stroke="#78350f" stroke-width="0.4"/><circle cx="8.0" cy="13.9" r="0.45" fill="#ffffff"/>`,

  grail:
    `<defs><linearGradient id="ic-gr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="42%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#8c3b06"/></linearGradient><linearGradient id="ic-gr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fef08a"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<path d="M6.8 3h10.4l-1.5 7.5a3.7 3.7 0 01-7.4 0L6.8 3zM12 14.2v5M7.8 21h8.4" fill="url(#ic-gr-g)" stroke="url(#ic-gr-rim)" stroke-width="1.42" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<path d="M8.3 4.2l.8 4.8" stroke="#ffffff" stroke-opacity=".94" stroke-width="1.12" stroke-linecap="round"/>` +
    `<line x1="7.8" y1="3.4" x2="16.2" y2="3.4" stroke="#fffef2" stroke-opacity=".82" stroke-width="0.72" stroke-linecap="round"/>` +
    `<circle cx="12" cy="7.6" r="1.58" fill="#ef4444" stroke="#fffef2" stroke-width="0.65"/><circle cx="11.5" cy="7.0" r="0.54" fill="#ffffff"/>`,

  fly:
    `<defs>` +
      `<linearGradient id="ic-fl-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="46%" stop-color="#fde68a"/><stop offset="82%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
      `<linearGradient id="ic-fl-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<path d="M2.8 15.2c3-6 7-8.2 10.2-8.2 2 0 4 1 8.2-2.2-1 5.2-4 8.2-8.2 9.2 3 1 5 0 7.2-1-2 4.2-6 6.2-11.2 5.2-2-.4-4.2-1.2-6.2-3z" fill="url(#ic-fl-g)" stroke="url(#ic-fl-rim)" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M7.0 14.4c2.9-2.9 6.3-4.6 10.0-5.2M5.2 13.0c2.0-3.2 4.5-4.8 7.6-5.0" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="1.0" stroke-linecap="round"/>` +
    `<circle cx="18.6" cy="6.6" r="0.62" fill="#ffffff"/>`,

  bow:
    `<defs>` +
      `<linearGradient id="ic-bw-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ecfccb"/><stop offset="48%" stop-color="#22c55e"/><stop offset="100%" stop-color="#14532d"/></linearGradient>` +
      `<linearGradient id="ic-bw-a" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#fef08a"/><stop offset="68%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#ffffff"/></linearGradient>` +
    `</defs>` +
    `<path d="M6.8 3.8c6.2 2 8.2 6.2 8.2 8.2s-2 6.2-8.2 8.2" fill="none" stroke="#86efac" stroke-opacity=".46" stroke-width="3.0" stroke-linecap="round"/>` +
    `<path d="M6.8 3.8c6.2 2 8.2 6.2 8.2 8.2s-2 6.2-8.2 8.2" fill="none" stroke="url(#ic-bw-g)" stroke-width="2.15" stroke-linecap="round"/>` +
    `<path d="M8.0 4.8c4.8 1.6 6.4 4.8 6.4 7.2" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="0.80" stroke-linecap="round"/>` +
    `<line x1="6.8" y1="4.2" x2="6.8" y2="19.8" stroke="#f8fafc" stroke-width="1.35"/>` +
    `<path d="M4 12h16.2m-3.2-3l3.2 3-3.2 3" fill="none" stroke="url(#ic-bw-a)" stroke-width="1.92" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="6.8" cy="4.0" r="1.0" fill="#fde047" stroke="#78350f" stroke-width="0.4"/><circle cx="6.8" cy="20.0" r="1.0" fill="#fde047" stroke="#78350f" stroke-width="0.4"/>` +
    `<circle cx="19.6" cy="12" r="0.58" fill="#ffffff"/>`,

  undo:
    `<defs><linearGradient id="ic-un-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="52%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M9 6.2L4 11.2l5 5M4 11.2h11a5 5 0 010 10h-2" fill="none" stroke="currentColor" stroke-width="2.05" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M8.2 7.0L5.2 10.0" stroke="#ffffff" stroke-opacity=".76" stroke-width="0.85" stroke-linecap="round"/>` +
    `<circle cx="13.2" cy="21.2" r="1.05" fill="url(#ic-un-g)"/>`,

  quest:
    `<defs>` +
      `<linearGradient id="ic-qs-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb" stop-opacity=".76"/><stop offset="58%" stop-color="#fde68a" stop-opacity=".46"/><stop offset="100%" stop-color="#b45309" stop-opacity=".32"/></linearGradient>` +
      `<linearGradient id="ic-qs-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="46%" stop-color="#f5c542"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<path d="M5.8 2.8h10.2l3.2 3.2v15.2H5.8V2.8z" fill="url(#ic-qs-p)" stroke="url(#ic-qs-rim)" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="M6.8 3.9h8.2" stroke="#ffffff" stroke-opacity=".80" stroke-width="0.85" stroke-linecap="round"/>` +
    `<path d="M16 2.8v3.2h3.2" fill="none" stroke="#fef08a" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<path d="M9 9h6M9 12.8h6M9 16.6h3.8" stroke="#fff7c2" stroke-width="1.45" stroke-linecap="round"/>` +
    `<circle cx="15.8" cy="17.2" r="1.75" fill="#ef4444" stroke="#fffef2" stroke-width="0.65"/><circle cx="15.3" cy="16.7" r="0.55" fill="#ffffff"/>`,

  dragon:
    `<defs><linearGradient id="ic-dr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fecaca"/><stop offset="40%" stop-color="#ef4444"/><stop offset="100%" stop-color="#6b1010"/></linearGradient><linearGradient id="ic-dr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef0"/><stop offset="46%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M3.6 18.2c2-5.2 5.2-8.2 8.4-9.2l2-5 3 3 3.2-1.1-2.1 4.1c1 3 1 6-1 8.1l-3.1-2-3 3-2-2-5.4 1.1z" fill="url(#ic-dr-g)" stroke="url(#ic-dr-rim)" stroke-width="1.4" stroke-linejoin="round"/>` +
    `<path d="M6.0 15.8c1.6-2.8 3.6-4.7 5.9-5.7" fill="none" stroke="#fff5f5" stroke-opacity=".88" stroke-width="1.0" stroke-linecap="round"/>` +
    `<path d="M13.6 5.2l1.6 2.1M18.6 6.4l-1.5 2.3" stroke="#fffef2" stroke-opacity=".94" stroke-width="0.84" stroke-linecap="round"/>` +
    `<circle cx="13.8" cy="10.4" r="1.38" fill="#fef08a" stroke="#7c2d12" stroke-width="0.35"/><circle cx="13.5" cy="10.1" r="0.58" fill="#ffffff"/>`,

  magic:
    `<defs>` +
      `<radialGradient id="ic-mg-g" cx="46%" cy="44%" r="60%"><stop offset="0%" stop-color="#ffffff"/><stop offset="40%" stop-color="#e9d5ff"/><stop offset="76%" stop-color="#a855f7"/><stop offset="100%" stop-color="#4c1d95"/></radialGradient>` +
      `<linearGradient id="ic-mg-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="48%" stop-color="#fde047"/><stop offset="100%" stop-color="#b45309"/></linearGradient>` +
    `</defs>` +
    `<polygon points="12,1.8 14.5,8.6 21.2,11 14.5,13.4 12,20.2 9.5,13.4 2.8,11 9.5,8.6" fill="url(#ic-mg-g)" stroke="url(#ic-mg-rim)" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M10.2 8.8L12 3.8" stroke="#ffffff" stroke-opacity=".90" stroke-width="0.85" stroke-linecap="round"/>` +
    `<circle cx="12" cy="11" r="1.5" fill="#ffffff"/>` +
    `<circle cx="18.6" cy="5.4" r="1.7" fill="#fde047" stroke="#78350f" stroke-width="0.45"/><circle cx="18.2" cy="5.0" r="0.48" fill="#ffffff"/>` +
    `<circle cx="5.4" cy="17.6" r="1.5" fill="#38bdf8" stroke="#0c4a6e" stroke-width="0.45"/><circle cx="5.0" cy="17.2" r="0.42" fill="#ffffff"/>`,

  eye:
    `<defs>` +
      `<radialGradient id="ic-ey-i" cx="38%" cy="34%" r="66%"><stop offset="0%" stop-color="#ffffff"/><stop offset="42%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#1e40af"/></radialGradient>` +
      `<linearGradient id="ic-ey-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="46%" stop-color="#f5c542"/><stop offset="100%" stop-color="#78350f"/></linearGradient>` +
    `</defs>` +
    `<path d="M2.4 12s3.6-6.4 9.6-6.4S21.6 12 21.6 12s-3.6 6.4-9.6 6.4S2.4 12 2.4 12z" fill="#fef3c7" fill-opacity=".28" stroke="url(#ic-ey-rim)" stroke-width="1.55" stroke-linejoin="round"/>` +
    `<path d="M5.6 9.8A10.0 10.0 0 0112.4 7.1" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.85" stroke-linecap="round"/>` +
    `<circle cx="12" cy="12" r="3.65" fill="url(#ic-ey-i)" stroke="url(#ic-ey-rim)" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="1.4" fill="#0f172a"/><circle cx="10.8" cy="10.8" r="0.78" fill="#ffffff"/>`,
};

// 确定性局部渐变 ID 作用域隔离：避免隐藏容器（display:none）同名 <defs> 导致 Chromium 后续可见 SVG 变黑
let _icoScopeSeq = 0;
function scopeIconDefs(svgStr) {
  if (!svgStr.includes('id="ic-')) return svgStr;
  const s = ++_icoScopeSeq;
  return svgStr
    .replace(/\bid="(ic-[a-z0-9-]+)"/g, `id="$1-${s}"`)
    .replace(/url\(#(ic-[a-z0-9-]+)\)/g, `url(#$1-${s})`);
}

/**
 * 渲染行内 SVG 图标 HTML
 * @param {string} name 图标名
 * @param {number} [size=16] 像素尺寸
 * @param {string} [cls=''] 附加类名
 */
export function icon(name, size = 16, cls = '') {
  const safeName = RAW[name] ? name : 'star';
  const body = scopeIconDefs(RAW[safeName]);
  return `<svg class="ico ${cls}" data-icon="${safeName}" width="${size}" height="${size}" viewBox="0 0 24 24" shape-rendering="geometricPrecision" aria-hidden="true">${body}</svg>`;
}
