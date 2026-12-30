// ================= 商业级中世纪奇幻鎏金宝石 SVG 图标库（35 枚全套精雕矢量图标） =================
// 零外链依赖、确定性唯一局部渐变 ID（免疫 Chromium 隐藏面板 display:none 渐变冲突），
// 兼顾 14px 队列微缩清晰度与 24px 面板金属/宝石光泽，完整保留 currentColor 主题自适应控件图标。

const RAW = {
  gold:
    `<defs><radialGradient id="ic-gold-f" cx="35%" cy="30%" r="72%"><stop offset="0%" stop-color="#fffce0"/><stop offset="46%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#9c5e08"/></radialGradient></defs>` +
    `<circle cx="12" cy="12" r="9.2" fill="url(#ic-gold-f)" stroke="#7c520d" stroke-width="1.4"/>` +
    `<circle cx="12" cy="12" r="6.2" fill="none" stroke="#fff9d6" stroke-opacity=".76" stroke-width="1.05"/>` +
    `<path d="M12 6.8v10.4M9.4 9.8c0-1.1 1.1-1.8 2.6-1.8s2.6.7 2.6 1.8c0 2-5.2 1.7-5.2 3.8 0 1.1 1.1 1.9 2.6 1.9s2.6-.8 2.6-1.9" fill="none" stroke="#5a3605" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M7.3 6.8a6.8 6.8 0 015.8-2.1" fill="none" stroke="#ffffff" stroke-opacity=".72" stroke-width="1.2" stroke-linecap="round"/>` +
    `<circle cx="8.2" cy="7.4" r="0.7" fill="#ffffff" fill-opacity=".85"/>`,

  wood:
    `<defs><linearGradient id="ic-wood-b" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#c98e52"/><stop offset="55%" stop-color="#96612e"/><stop offset="100%" stop-color="#5e3a17"/></linearGradient><radialGradient id="ic-wood-e" cx="45%" cy="40%" r="60%"><stop offset="0%" stop-color="#f5dfb6"/><stop offset="65%" stop-color="#d8ae74"/><stop offset="100%" stop-color="#9e6d36"/></radialGradient></defs>` +
    `<rect x="2.8" y="13" width="14.2" height="5.4" rx="2.7" fill="url(#ic-wood-b)" stroke="#472a0e" stroke-width="1.3"/>` +
    `<rect x="6.8" y="6.6" width="14.4" height="5.4" rx="2.7" fill="url(#ic-wood-b)" stroke="#472a0e" stroke-width="1.3"/>` +
    `<path d="M8.8 8.3h7.5M5 14.7h7.2" stroke="#e8ba82" stroke-opacity=".48" stroke-width="1" stroke-linecap="round"/>` +
    `<circle cx="18.6" cy="9.3" r="2.3" fill="url(#ic-wood-e)" stroke="#472a0e" stroke-width="1.1"/><circle cx="18.6" cy="9.3" r="0.8" fill="#8b5a2b"/>` +
    `<circle cx="14.4" cy="15.7" r="2.3" fill="url(#ic-wood-e)" stroke="#472a0e" stroke-width="1.1"/><circle cx="14.4" cy="15.7" r="0.8" fill="#8b5a2b"/>`,

  ore:
    `<defs><linearGradient id="ic-ore-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dce6f2"/><stop offset="50%" stop-color="#7c8796"/><stop offset="100%" stop-color="#3a424f"/></linearGradient><linearGradient id="ic-ore-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="100%" stop-color="#38bdf8"/></linearGradient><linearGradient id="ic-ore-a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fef08a"/><stop offset="100%" stop-color="#d97706"/></linearGradient></defs>` +
    `<polygon points="3.5,18 5.8,8.8 12,4.5 19.2,7.8 21,17.2 13.8,20.2" fill="url(#ic-ore-m)" stroke="#262c36" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<polygon points="12,4.5 19.2,7.8 15,13 9,10.8" fill="#e2e8f0" fill-opacity=".68"/>` +
    `<polygon points="5.8,8.8 9,10.8 10,18.2 3.5,18" fill="#334155" fill-opacity=".50"/>` +
    `<polygon points="13.0,9.0 16.4,10.5 14.5,14.8 11.6,12.8" fill="url(#ic-ore-g)" stroke="#e0f2fe" stroke-width="0.65"/>` +
    `<circle cx="14.2" cy="10.8" r="0.55" fill="#ffffff" fill-opacity=".9"/>` +
    `<polygon points="7.4,11.6 10.2,12.8 9.2,16.2 6.8,14.8" fill="url(#ic-ore-a)" stroke="#fef9c3" stroke-width="0.55"/>`,

  crystal:
    `<defs><linearGradient id="ic-cry-m" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fae8ff"/><stop offset="45%" stop-color="#c084fc"/><stop offset="100%" stop-color="#581c87"/></linearGradient></defs>` +
    `<polygon points="12,2 19.2,8.8 15.2,22 8.8,22 4.8,8.8" fill="url(#ic-cry-m)" stroke="#4c1d95" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<polygon points="12,2 19.2,8.8 12,12.8 4.8,8.8" fill="#fae8ff" fill-opacity=".70"/>` +
    `<path d="M12 2v20M4.8 8.8L12 12.8l7.2-4" fill="none" stroke="#ffffff" stroke-opacity=".64" stroke-width="0.95"/>` +
    `<path d="M6.4 8.6L11.8 3.4" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.8" stroke-linecap="round"/>` +
    `<circle cx="10.2" cy="7.2" r="0.9" fill="#ffffff" fill-opacity=".94"/>`,

  sword:
    `<defs><linearGradient id="ic-sw-bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="44%" stop-color="#dce4ee"/><stop offset="100%" stop-color="#475569"/></linearGradient><linearGradient id="ic-sw-gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="48%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#8c440a"/></linearGradient></defs>` +
    `<path d="M19.5 2.4l2.1 2.1-10.1 10.1-2.1-2.1 10.1-10.1z" fill="url(#ic-sw-bl)" stroke="#334155" stroke-width="1.25" stroke-linejoin="round"/>` +
    `<path d="M19.8 4.2L11.4 12.6" stroke="#ffffff" stroke-opacity=".94" stroke-width="1.15" stroke-linecap="round"/>` +
    `<circle cx="19.8" cy="4.2" r="0.68" fill="#ffffff"/>` +
    `<path d="M7.2 12.2l4.6 4.6M5.8 18.2l3.4-3.4" stroke="url(#ic-sw-gd)" stroke-width="2.25" stroke-linecap="round"/>` +
    `<path d="M7.6 12.6l3.8 3.8" stroke="#fffef2" stroke-opacity=".76" stroke-width="0.65" stroke-linecap="round"/>` +
    `<circle cx="4.8" cy="19.2" r="1.68" fill="url(#ic-sw-gd)" stroke="#78350f" stroke-width="0.9"/><circle cx="4.3" cy="18.7" r="0.58" fill="#ffffff"/>`,

  shield:
    `<defs><linearGradient id="ic-sh-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="48%" stop-color="#2563eb"/><stop offset="100%" stop-color="#172554"/></linearGradient><linearGradient id="ic-sh-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="42%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#78350f"/></linearGradient></defs>` +
    `<path d="M12 2.4l8.2 3.1v6.2c0 5.1-3.5 8.8-8.2 10.4-4.7-1.6-8.2-5.3-8.2-10.4V5.5L12 2.4z" fill="url(#ic-sh-bg)" stroke="url(#ic-sh-rim)" stroke-width="1.85" stroke-linejoin="round"/>` +
    `<path d="M12 3.5v17.2c3.8-1.4 6.6-4.5 6.6-8.9V6.5L12 3.5z" fill="#0f172a" fill-opacity=".26"/>` +
    `<path d="M5.2 6.5L11.7 3.8" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M12 4.1l6.4 2.4v5.1c0 4.1-2.6 7.1-6.4 8.5-3.8-1.4-6.4-4.4-6.4-8.5V6.5L12 4.1z" fill="none" stroke="#fef08a" stroke-opacity=".46" stroke-width="0.55"/>` +
    `<path d="M12 5.2v13.8M7.8 9.8h8.4" stroke="url(#ic-sh-rim)" stroke-width="1.45" stroke-linecap="round"/>` +
    `<circle cx="12" cy="9.8" r="1.05" fill="#fffef2" stroke="#92400e" stroke-width="0.35"/>`,

  mp:
    `<defs><radialGradient id="ic-mp-g" cx="36%" cy="38%" r="70%"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="42%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#1e40af"/></radialGradient></defs>` +
    `<path d="M12 2.2C7.8 7.8 5.6 11.4 5.6 15a6.4 6.4 0 0012.8 0c0-3.6-2.2-7.2-6.4-12.8z" fill="url(#ic-mp-g)" stroke="#1e3a8a" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<path d="M9.0 14.0a3.0 3.0 0 003.0 3.0" fill="none" stroke="#ffffff" stroke-opacity=".90" stroke-width="1.55" stroke-linecap="round"/>` +
    `<circle cx="10.0" cy="10.2" r="1.15" fill="#ffffff" fill-opacity=".86"/>`,

  move:
    `<defs><linearGradient id="ic-mv-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dcfce7"/><stop offset="46%" stop-color="#4ade80"/><stop offset="100%" stop-color="#15803d"/></linearGradient></defs>` +
    `<path d="M3.8 16.2l4.2-2.1 2-6 4.1 2 2-4.2 4.1 3-3.1 7.2-7.2 4.1-6.1-4z" fill="url(#ic-mv-g)" stroke="#14532d" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<path d="M10.8 10.6l3.4 1.6 1.5-3.2" fill="none" stroke="#fef08a" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path d="M5.6 15.8l3.2-1.6" stroke="#ffffff" stroke-opacity=".68" stroke-width="0.9" stroke-linecap="round"/>`,

  castle:
    `<defs><linearGradient id="ic-cs-st" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#faf6ec"/><stop offset="56%" stop-color="#cbd5e1"/><stop offset="100%" stop-color="#7c8ba1"/></linearGradient><linearGradient id="ic-cs-fl" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#93c5fd"/><stop offset="50%" stop-color="#2563eb"/><stop offset="100%" stop-color="#1e3a8a"/></linearGradient></defs>` +
    `<path d="M3 21V9h3v2.2h2V9h3v2.2h2V9h3v2.2h2V9h3v12H3z" fill="url(#ic-cs-st)" stroke="#334155" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<path d="M4.2 10.2v9.6" stroke="#ffffff" stroke-opacity=".68" stroke-width="0.9" stroke-linecap="round"/>` +
    `<path d="M9.8 21v-5a2.2 2.2 0 014.4 0v5z" fill="#1e293b" stroke="#f5c542" stroke-width="0.95"/>` +
    `<circle cx="12" cy="17.2" r="0.9" fill="#fde047"/>` +
    `<line x1="12" y1="2.8" x2="12" y2="9" stroke="#f5c542" stroke-width="1.45" stroke-linecap="round"/>` +
    `<polygon points="12,3 17.4,5.1 12,7.2" fill="url(#ic-cs-fl)" stroke="#fde047" stroke-width="0.85" stroke-linejoin="round"/>`,

  hero:
    `<defs><radialGradient id="ic-hr-h" cx="38%" cy="32%" r="68%"><stop offset="0%" stop-color="#ffffff"/><stop offset="52%" stop-color="#f7ca44"/><stop offset="100%" stop-color="#9a5508"/></radialGradient><linearGradient id="ic-hr-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#60a5fa"/><stop offset="52%" stop-color="#2563eb"/><stop offset="100%" stop-color="#172554"/></linearGradient></defs>` +
    `<circle cx="12" cy="7.5" r="3.9" fill="url(#ic-hr-h)" stroke="#78350f" stroke-width="1.3"/>` +
    `<path d="M9.6 5.6a3.0 3.0 0 013.4-.9" fill="none" stroke="#ffffff" stroke-opacity=".78" stroke-width="0.9" stroke-linecap="round"/>` +
    `<path d="M4.8 20.6c.9-4.7 3.7-6.8 7.2-6.8s6.3 2.1 7.2 6.8z" fill="url(#ic-hr-c)" stroke="#f5c542" stroke-width="1.45" stroke-linejoin="round"/>` +
    `<path d="M7.6 15.8c1.2-1.0 2.6-1.5 4.4-1.5" fill="none" stroke="#93c5fd" stroke-opacity=".72" stroke-width="0.9" stroke-linecap="round"/>` +
    `<path d="M12 13.8v6.2" stroke="#fef08a" stroke-opacity=".75" stroke-width="1.15"/>`,

  book:
    `<defs><linearGradient id="ic-bk-c" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#c084fc"/><stop offset="52%" stop-color="#7c3aed"/><stop offset="100%" stop-color="#3b0764"/></linearGradient><linearGradient id="ic-bk-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff9cc"/><stop offset="55%" stop-color="#f5c542"/><stop offset="100%" stop-color="#92400e"/></linearGradient></defs>` +
    `<path d="M3.8 5.4A2.4 2.4 0 016.2 3H12v17H6.2a2.4 2.4 0 00-2.4 2V5.4zM20.2 5.4A2.4 2.4 0 0017.8 3H12v17h5.8a2.4 2.4 0 012.4 2V5.4z" fill="url(#ic-bk-c)" stroke="url(#ic-bk-g)" stroke-width="1.45" stroke-linejoin="round"/>` +
    `<path d="M6.8 7.4h3M6.8 10.6h2.6M14.2 7.4h3M14.2 10.6h2.6" stroke="#fff7c2" stroke-opacity=".88" stroke-width="1.15" stroke-linecap="round"/>` +
    `<circle cx="12" cy="11.5" r="1.25" fill="#fde047" stroke="#581c87" stroke-width="0.5"/><circle cx="11.7" cy="11.2" r="0.4" fill="#ffffff"/>`,

  skull:
    `<defs><radialGradient id="ic-sk-b" cx="38%" cy="30%" r="72%"><stop offset="0%" stop-color="#ffffff"/><stop offset="56%" stop-color="#e2e8f0"/><stop offset="100%" stop-color="#7c8796"/></radialGradient></defs>` +
    `<circle cx="12" cy="10.2" r="6.6" fill="url(#ic-sk-b)" stroke="#334155" stroke-width="1.35"/>` +
    `<path d="M8.0 6.8a5.0 5.0 0 014.2-2.2" fill="none" stroke="#ffffff" stroke-opacity=".82" stroke-width="1.0" stroke-linecap="round"/>` +
    `<rect x="8.4" y="15.8" width="7.2" height="4.2" rx="1.1" fill="url(#ic-sk-b)" stroke="#334155" stroke-width="1.25"/>` +
    `<circle cx="9.4" cy="10" r="1.6" fill="#0f172a"/><circle cx="14.6" cy="10" r="1.6" fill="#0f172a"/>` +
    `<circle cx="9.4" cy="10" r="0.6" fill="#38bdf8"/><circle cx="14.6" cy="10" r="0.6" fill="#38bdf8"/>` +
    `<path d="M10.4 16.5v3M12 16.5v3M13.6 16.5v3" stroke="#475569" stroke-width="0.95"/>`,

  crown:
    `<defs><linearGradient id="ic-cr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="42%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#8c3b06"/></linearGradient></defs>` +
    `<path d="M3 16.8L5 6.8l4.4 4L12 4.8l2.6 6 4.4-4 2 10H3z" fill="url(#ic-cr-g)" stroke="#78350f" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<path d="M5.2 7.8l4.0 3.6L12 5.6" fill="none" stroke="#ffffff" stroke-opacity=".86" stroke-width="0.9" stroke-linecap="round"/>` +
    `<circle cx="12" cy="4.4" r="0.85" fill="#fffef2" stroke="#92400e" stroke-width="0.35"/>` +
    `<rect x="3" y="16.8" width="18" height="3.2" rx="1" fill="url(#ic-cr-g)" stroke="#78350f" stroke-width="1.2"/>` +
    `<line x1="4.4" y1="17.8" x2="19.6" y2="17.8" stroke="#fffef2" stroke-opacity=".62" stroke-width="0.6" stroke-linecap="round"/>` +
    `<circle cx="12" cy="13.2" r="1.45" fill="#ef4444" stroke="#fffef2" stroke-width="0.65"/><circle cx="11.5" cy="12.7" r="0.5" fill="#ffffff"/>` +
    `<circle cx="7.4" cy="14" r="1.08" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.4"/><circle cx="16.6" cy="14" r="1.08" fill="#38bdf8" stroke="#e0f2fe" stroke-width="0.4"/>`,

  trophy:
    `<defs><linearGradient id="ic-tr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef2"/><stop offset="44%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#8c3b06"/></linearGradient></defs>` +
    `<path d="M6.8 3.8h10.4v5.2a5.2 5.2 0 01-10.4 0V3.8z" fill="url(#ic-tr-g)" stroke="#78350f" stroke-width="1.35"/>` +
    `<path d="M6.8 5.8H3.8v2.2a3 3 0 003 3M17.2 5.8h3v2.2a3 3 0 01-3 3M12 14.2v4.3M8.2 20.2h7.6" fill="none" stroke="url(#ic-tr-g)" stroke-width="1.85" stroke-linecap="round"/>` +
    `<path d="M9.0 5.2v4.2" stroke="#ffffff" stroke-opacity=".90" stroke-width="1.2" stroke-linecap="round"/>` +
    `<circle cx="12" cy="8.4" r="1.3" fill="#ef4444" stroke="#fffef2" stroke-width="0.6"/><circle cx="11.5" cy="7.9" r="0.48" fill="#ffffff"/>`,

  gear:
    `<circle cx="12" cy="12" r="3.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.2" fill="currentColor" fill-opacity=".45"/>` +
    `<path d="M12 2.2v2.8M12 19v2.8M5 5l2 2M17 17l2 2M2.2 12H5M19 12h2.8M5 19l2-2M17 7l2-2" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,

  star:
    `<defs><linearGradient id="ic-st-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef0"/><stop offset="46%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#a14807"/></linearGradient></defs>` +
    `<polygon points="12,2.2 15,8.3 21.7,9.3 16.8,14 18,20.7 12,17.5 6,20.7 7.2,14 2.3,9.3 9,8.3" fill="url(#ic-st-g)" stroke="#85400b" stroke-width="1.25" stroke-linejoin="round"/>` +
    `<polygon points="12,4.1 13.9,8.7 12,12.2 10.1,8.7" fill="#ffffff" fill-opacity=".56"/>` +
    `<circle cx="12" cy="10.6" r="1.0" fill="#fffbeb" fill-opacity=".85"/>`,

  fire:
    `<defs><linearGradient id="ic-fr-g" x1="0" y1="1" x2="0" y2="0"><stop offset="0%" stop-color="#b91c1c"/><stop offset="48%" stop-color="#f97316"/><stop offset="86%" stop-color="#fde047"/><stop offset="100%" stop-color="#fffbeb"/></linearGradient><radialGradient id="ic-fr-c" cx="50%" cy="60%" r="55%"><stop offset="0%" stop-color="#ffffff"/><stop offset="65%" stop-color="#fef08a"/><stop offset="100%" stop-color="#fb923c"/></radialGradient></defs>` +
    `<path d="M12.5 2.2c1.5 3.6-1 5.6 1.5 8.1 1.3-1.2 2-2.8 2-4 2.6 2.2 3.6 5.1 3.6 7.7A7.6 7.6 0 014.4 14c0-4 2.8-6.8 5.1-8.6-.2 2 .8 3.2 2 3.8-.5-2.5-.3-4.6 1-7z" fill="url(#ic-fr-g)" stroke="#7c2d12" stroke-width="1.25" stroke-linejoin="round"/>` +
    `<path d="M12 11.8c1.6 1.7 2.6 3.2 2.6 4.8a2.6 2.6 0 01-5.2 0c0-1.6 1.0-3.1 2.6-4.8z" fill="url(#ic-fr-c)"/>` +
    `<circle cx="11.9" cy="16.2" r="0.95" fill="#ffffff" fill-opacity=".88"/>`,

  water:
    `<defs><radialGradient id="ic-wt-g" cx="36%" cy="38%" r="70%"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="44%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#0369a1"/></radialGradient></defs>` +
    `<path d="M12 2.6c4.2 5.3 6.7 8.4 6.7 11.8a6.7 6.7 0 11-13.4 0c0-3.4 2.5-6.5 6.7-11.8z" fill="url(#ic-wt-g)" stroke="#0c4a6e" stroke-width="1.35"/>` +
    `<path d="M9.0 13.7a3.1 3.1 0 003.1 3.1" fill="none" stroke="#ffffff" stroke-opacity=".88" stroke-width="1.55" stroke-linecap="round"/>` +
    `<circle cx="10.0" cy="10.2" r="1.05" fill="#ffffff" fill-opacity=".82"/>`,

  air:
    `<defs><linearGradient id="ic-ar-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#ffffff"/><stop offset="50%" stop-color="#bae6fd"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs>` +
    `<path d="M2.8 9.8h11.2a3 3 0 10-2.8-4M2.8 14h15.2a2.5 2.5 0 11-2.3 3.5M2.8 18.2h8.4" fill="none" stroke="#0c4a6e" stroke-width="3.0" stroke-linecap="round" opacity=".32"/>` +
    `<path d="M2.8 9.8h11.2a3 3 0 10-2.8-4M2.8 14h15.2a2.5 2.5 0 11-2.3 3.5M2.8 18.2h8.4" fill="none" stroke="url(#ic-ar-g)" stroke-width="2.1" stroke-linecap="round"/>`,

  earth:
    `<defs><linearGradient id="ic-er-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#d9f99d"/><stop offset="50%" stop-color="#65a30d"/><stop offset="100%" stop-color="#1a3d0e"/></linearGradient></defs>` +
    `<polygon points="2.8,19.4 10,5.6 15,14 17.6,9.8 21.2,19.4" fill="url(#ic-er-g)" stroke="#24400e" stroke-width="1.35" stroke-linejoin="round"/>` +
    `<polygon points="10,5.6 12.2,9.8 10,10.9 8.2,9.4" fill="#f7fee7" fill-opacity=".86"/>` +
    `<polygon points="17.6,9.8 19.0,13.0 17.4,13.4 16.4,12.2" fill="#ecfccb" fill-opacity=".68"/>`,

  auto:
    `<defs><linearGradient id="ic-au-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef0"/><stop offset="44%" stop-color="#fde047"/><stop offset="100%" stop-color="#c2410c"/></linearGradient></defs>` +
    `<path d="M13.2 2L4 13.8h7l-1.1 8.2L19.8 10h-7l.4-8z" fill="url(#ic-au-g)" stroke="#78350f" stroke-width="1.25" stroke-linejoin="round"/>` +
    `<path d="M12.3 4.8L6.8 12.2h4.2" fill="none" stroke="#ffffff" stroke-opacity=".76" stroke-width="0.9" stroke-linecap="round" stroke-linejoin="round"/>`,

  speed:
    `<polygon points="3.8,5.8 12.2,12 3.8,18.2" fill="currentColor"/><polygon points="11.8,5.8 20.2,12 11.8,18.2" fill="currentColor" fill-opacity=".86"/>`,

  wait:
    `<path d="M6 3h12M6 21h12M7.2 3v4l4.8 5-4.8 5v4M16.8 3v4L12 12l4.8 5v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<polygon points="9.2,18.8 14.8,18.8 12,15.6" fill="#fbbf24" fill-opacity=".78"/>`,

  retreat:
    `<path d="M9 14l-5-4 5-4M4 10h10a5 5 0 010 10h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,

  map:
    `<polygon points="3,6 9,4 15,6 21,4 21,18 15,20 9,18 3,20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>` +
    `<path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="1.4"/>` +
    `<circle cx="12" cy="11.5" r="1.4" fill="#fbbf24"/>`,

  compass:
    `<defs><linearGradient id="ic-cp-n" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fca5a5"/><stop offset="50%" stop-color="#ef4444"/><stop offset="100%" stop-color="#991b1b"/></linearGradient><linearGradient id="ic-cp-s" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="55%" stop-color="#fde68a"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.75"/>` +
    `<polygon points="16.2,7.8 13.5,13.5 10.5,10.5" fill="url(#ic-cp-n)" stroke="#7f1d1d" stroke-width="0.7" stroke-linejoin="round"/>` +
    `<polygon points="7.8,16.2 10.5,10.5 13.5,13.5" fill="url(#ic-cp-s)" stroke="#78350f" stroke-width="0.7" stroke-linejoin="round"/>` +
    `<circle cx="12" cy="12" r="1.25" fill="#fffbeb" stroke="#78350f" stroke-width="0.65"/>`,

  calendar:
    `<rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/>` +
    `<path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>` +
    `<rect x="7.2" y="13" width="3" height="2.6" rx="0.5" fill="#fbbf24" fill-opacity=".85"/>`,

  grail:
    `<defs><linearGradient id="ic-gr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="42%" stop-color="#fde047"/><stop offset="78%" stop-color="#d97706"/><stop offset="100%" stop-color="#8c3b06"/></linearGradient></defs>` +
    `<path d="M6.8 3h10.4l-1.5 7.5a3.7 3.7 0 01-7.4 0L6.8 3zM12 14.2v5M7.8 21h8.4" fill="url(#ic-gr-g)" stroke="#854d0e" stroke-width="1.38" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<path d="M8.3 4.2l.8 4.8" stroke="#ffffff" stroke-opacity=".90" stroke-width="1.05" stroke-linecap="round"/>` +
    `<line x1="7.8" y1="3.4" x2="16.2" y2="3.4" stroke="#fffef2" stroke-opacity=".72" stroke-width="0.65" stroke-linecap="round"/>` +
    `<circle cx="12" cy="7.6" r="1.55" fill="#ef4444" stroke="#fffef2" stroke-width="0.65"/><circle cx="11.5" cy="7.0" r="0.52" fill="#ffffff"/>`,

  fly:
    `<defs><linearGradient id="ic-fl-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#ffffff"/><stop offset="48%" stop-color="#fde68a"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M2.8 15.2c3-6 7-8.2 10.2-8.2 2 0 4 1 8.2-2.2-1 5.2-4 8.2-8.2 9.2 3 1 5 0 7.2-1-2 4.2-6 6.2-11.2 5.2-2-.4-4.2-1.2-6.2-3z" fill="url(#ic-fl-g)" stroke="#92400e" stroke-width="1.25" stroke-linejoin="round"/>` +
    `<path d="M7.2 14.5c2.8-2.9 6.2-4.6 9.8-5.2" fill="none" stroke="#ffffff" stroke-opacity=".82" stroke-width="1.1" stroke-linecap="round"/>`,

  bow:
    `<defs><linearGradient id="ic-bw-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dcfce7"/><stop offset="50%" stop-color="#4ade80"/><stop offset="100%" stop-color="#15803d"/></linearGradient><linearGradient id="ic-bw-a" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#fef08a"/><stop offset="70%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#ffffff"/></linearGradient></defs>` +
    `<path d="M6.8 3.8c6.2 2 8.2 6.2 8.2 8.2s-2 6.2-8.2 8.2" fill="none" stroke="url(#ic-bw-g)" stroke-width="2.1" stroke-linecap="round"/>` +
    `<path d="M8.0 4.8c4.8 1.6 6.4 4.8 6.4 7.2" fill="none" stroke="#ffffff" stroke-opacity=".62" stroke-width="0.65" stroke-linecap="round"/>` +
    `<line x1="6.8" y1="4.2" x2="6.8" y2="19.8" stroke="#f1f5f9" stroke-width="1.2"/>` +
    `<path d="M4 12h16.2m-3.2-3l3.2 3-3.2 3" fill="none" stroke="url(#ic-bw-a)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<circle cx="6.8" cy="4.0" r="0.9" fill="#fde047"/><circle cx="6.8" cy="20.0" r="0.9" fill="#fde047"/>`,

  undo:
    `<path d="M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,

  quest:
    `<defs><linearGradient id="ic-qs-p" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffbeb" stop-opacity=".56"/><stop offset="60%" stop-color="#fde68a" stop-opacity=".30"/><stop offset="100%" stop-color="#b45309" stop-opacity=".22"/></linearGradient></defs>` +
    `<path d="M5.8 2.8h10.2l3.2 3.2v15.2H5.8V2.8z" fill="url(#ic-qs-p)" stroke="#f5c542" stroke-width="1.45" stroke-linejoin="round"/>` +
    `<path d="M16 2.8v3.2h3.2" fill="none" stroke="#fef08a" stroke-width="1.15" stroke-linejoin="round"/>` +
    `<path d="M9 9h6M9 12.8h6M9 16.6h3.8" stroke="#fff7c2" stroke-width="1.45" stroke-linecap="round"/>` +
    `<circle cx="15.8" cy="17.2" r="1.7" fill="#ef4444" stroke="#fef08a" stroke-width="0.65"/><circle cx="15.3" cy="16.7" r="0.5" fill="#ffffff"/>`,

  dragon:
    `<defs><linearGradient id="ic-dr-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fca5a5"/><stop offset="42%" stop-color="#dc2626"/><stop offset="100%" stop-color="#450a0a"/></linearGradient><linearGradient id="ic-dr-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fffef0"/><stop offset="48%" stop-color="#fbbf24"/><stop offset="100%" stop-color="#b45309"/></linearGradient></defs>` +
    `<path d="M3.6 18.2c2-5.2 5.2-8.2 8.4-9.2l2-5 3 3 3.2-1.1-2.1 4.1c1 3 1 6-1 8.1l-3.1-2-3 3-2-2-5.4 1.1z" fill="url(#ic-dr-g)" stroke="url(#ic-dr-rim)" stroke-width="1.3" stroke-linejoin="round"/>` +
    `<path d="M6.0 15.8c1.6-2.8 3.6-4.7 5.9-5.7" fill="none" stroke="#fff5f5" stroke-opacity=".82" stroke-width="0.95" stroke-linecap="round"/>` +
    `<path d="M13.6 5.2l1.6 2.1M18.6 6.4l-1.5 2.3" stroke="#fffef2" stroke-opacity=".88" stroke-width="0.78" stroke-linecap="round"/>` +
    `<circle cx="13.8" cy="10.4" r="1.3" fill="#fde047" stroke="#7c2d12" stroke-width="0.35"/><circle cx="13.5" cy="10.1" r="0.52" fill="#ffffff"/>`,

  magic:
    `<defs><radialGradient id="ic-mg-g" cx="50%" cy="50%" r="58%"><stop offset="0%" stop-color="#ffffff"/><stop offset="42%" stop-color="#e9d5ff"/><stop offset="78%" stop-color="#a855f7"/><stop offset="100%" stop-color="#581c87"/></radialGradient></defs>` +
    `<polygon points="12,1.8 14.5,8.6 21.2,11 14.5,13.4 12,20.2 9.5,13.4 2.8,11 9.5,8.6" fill="url(#ic-mg-g)" stroke="#fef08a" stroke-width="1.25" stroke-linejoin="round"/>` +
    `<circle cx="12" cy="11" r="1.45" fill="#ffffff" fill-opacity=".92"/>` +
    `<circle cx="18.6" cy="5.4" r="1.65" fill="#fde047" stroke="#78350f" stroke-width="0.4"/><circle cx="5.4" cy="17.6" r="1.45" fill="#38bdf8" stroke="#0c4a6e" stroke-width="0.4"/>`,

  eye:
    `<defs><radialGradient id="ic-ey-i" cx="40%" cy="36%" r="64%"><stop offset="0%" stop-color="#f0f9ff"/><stop offset="46%" stop-color="#38bdf8"/><stop offset="100%" stop-color="#1e40af"/></radialGradient></defs>` +
    `<path d="M2 12s3.8-6.6 10-6.6S22 12 22 12s-3.8 6.6-10 6.6S2 12 2 12z" fill="#fef3c7" fill-opacity=".26" stroke="#f5c542" stroke-width="1.55" stroke-linejoin="round"/>` +
    `<path d="M5.6 9.8A10.2 10.2 0 0112 7.2" fill="none" stroke="#ffffff" stroke-opacity=".62" stroke-width="0.8" stroke-linecap="round"/>` +
    `<circle cx="12" cy="12" r="3.6" fill="url(#ic-ey-i)" stroke="#fef08a" stroke-width="1.15"/>` +
    `<circle cx="12" cy="12" r="1.4" fill="#0f172a"/><circle cx="10.8" cy="10.8" r="0.72" fill="#ffffff"/>`,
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
  const body = scopeIconDefs(RAW[name] || RAW.star);
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
