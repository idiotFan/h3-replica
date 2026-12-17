// ================= 定制中世纪奇幻纹章肖像（4 英雄 + 15 兵种矢量头像） =================
// 零网络依赖、矢量锐利，替代简单色块圆点，赋予英雄栏/行动条/招募卡/图鉴真正商业策略游戏质感

const HERO_PORTRAITS = {
  paladin: `<svg viewBox="0 0 40 40" class="portrait-svg"><defs><linearGradient id="hp1" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1e3a8a"/><stop offset="100%" stop-color="#0f172a"/></linearGradient></defs><rect width="40" height="40" rx="6" fill="url(#hp1)"/><path d="M20 6l10 5v8c0 7-4 12-10 15-6-3-10-8-10-15v-8l10-5z" fill="#cbd5e1" stroke="#fbbf24" stroke-width="1.6"/><path d="M13 17h14v3H13z" fill="#1e293b"/><path d="M16 18.5h3M21 18.5h3" stroke="#60a5fa" stroke-width="1.6" stroke-linecap="round"/><path d="M20 9v18M15 13h10" stroke="#fbbf24" stroke-width="1.5"/></svg>`,
  archmage: `<svg viewBox="0 0 40 40" class="portrait-svg"><defs><linearGradient id="hp2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#130926"/></linearGradient></defs><rect width="40" height="40" rx="6" fill="url(#hp2)"/><path d="M20 5L9 29h22L20 5z" fill="#6d28d9" stroke="#e9d5ff" stroke-width="1.4"/><circle cx="20" cy="20" r="6" fill="#1e1b4b"/><circle cx="17.8" cy="19.5" r="1.4" fill="#c084fc"/><circle cx="22.2" cy="19.5" r="1.4" fill="#c084fc"/><polygon points="20,9 22,13 20,15 18,13" fill="#fde047"/><path d="M11 33h18" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/></svg>`,
  ranger: `<svg viewBox="0 0 40 40" class="portrait-svg"><defs><linearGradient id="hp3" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#14532d"/><stop offset="100%" stop-color="#052e16"/></linearGradient></defs><rect width="40" height="40" rx="6" fill="url(#hp3)"/><path d="M20 7c-7 2-11 9-10 21h20c1-12-3-19-10-21z" fill="#15803d" stroke="#86efac" stroke-width="1.4"/><ellipse cx="20" cy="20" rx="5.5" ry="6.5" fill="#fde68a"/><path d="M17.5 19.5h2M20.5 19.5h2" stroke="#14532d" stroke-width="1.6" stroke-linecap="round"/><path d="M28 10c4 4 4 16 0 20M28 10v20" fill="none" stroke="#d97706" stroke-width="1.6"/><path d="M12 31l16-11" stroke="#fef08a" stroke-width="1.3"/></svg>`,
  warlord: `<svg viewBox="0 0 40 40" class="portrait-svg"><defs><linearGradient id="hp4" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#7c2d12"/><stop offset="100%" stop-color="#1c0a04"/></linearGradient></defs><rect width="40" height="40" rx="6" fill="url(#hp4)"/><path d="M8 14c-2-5 1-8 5-7l3 5M32 14c2-5-1-8-5-7l-3 5" fill="#e5e7eb" stroke="#9ca3af" stroke-width="1.2"/><path d="M12 16c0-5 16-5 16 0v12c0 4-3.5 6-8 6s-8-2-8-6V16z" fill="#64748b" stroke="#f59e0b" stroke-width="1.5"/><path d="M15 21h10" stroke="#fbbf24" stroke-width="2.2"/><circle cx="17.5" cy="21" r="1.1" fill="#ef4444"/><circle cx="22.5" cy="21" r="1.1" fill="#ef4444"/></svg>`,
};

const UNIT_EMBLEMS = {
  pikeman:   `<path d="M12 3l3 6-3 2-3-2 3-6z" fill="#e2e8f0"/><path d="M12 11v11" stroke="#b47e45" stroke-width="2"/><path d="M7 15h10" stroke="#60a5fa" stroke-width="1.8" stroke-linecap="round"/>`,
  pikeman2:  `<path d="M12 2l4 7-4 2.5L8 9l4-7z" fill="#fde047" stroke="#b45309" stroke-width=".8"/><path d="M12 11v11" stroke="#d97706" stroke-width="2.2"/><path d="M6 14l6 3 6-3" fill="none" stroke="#93c5fd" stroke-width="1.8"/>`,
  archer:    `<path d="M8 4c6 2.5 8 6.5 8 8s-2 5.5-8 8M8 4v16" fill="none" stroke="#86efac" stroke-width="1.8"/><path d="M5 12h15m-3-2.5l3 2.5-3 2.5" fill="none" stroke="#fde68a" stroke-width="1.6" stroke-linecap="round"/>`,
  archer2:   `<path d="M7 3c7 2.5 9 6.5 9 9s-2 6.5-9 9M7 3v18" fill="none" stroke="#4ade80" stroke-width="2"/><path d="M4 10h16M4 14h16" stroke="#fde047" stroke-width="1.6" stroke-linecap="round"/>`,
  griffin:   `<path d="M3 15c3-6 7-8 10-8 2 0 4 1 8-2-1 5-4 8-8 9 3 1 5 0 7-1-2 4-6 6-11 5-2-.4-4-1.2-6-3z" fill="#f59e0b" stroke="#fef3c7" stroke-width="1"/>`,
  griffin2:  `<path d="M2 15c3-7 7.5-9 11-9 2 0 4.5 1 9-2.5-1 5.5-4.5 9-8.5 10 3 1 5.5 0 7.5-1-2 4.5-6.5 6.5-12 5.5-2.5-.5-4.8-1.5-7-3z" fill="#fde047" stroke="#b45309" stroke-width="1.1"/><circle cx="12" cy="9" r="1.5" fill="#fff"/>`,
  swordsman: `<path d="M12 3l7 2.8v5.5c0 4.6-3 8-7 9.7-4-1.7-7-5.1-7-9.7V5.8L12 3z" fill="#94a3b8" stroke="#e2e8f0" stroke-width="1.3"/><path d="M12 6v12M8.5 10h7" stroke="#3b82f6" stroke-width="1.8"/>`,
  swordsman2:`<path d="M12 2.5l7.5 3v6c0 5-3.2 8.5-7.5 10.2-4.3-1.7-7.5-5.2-7.5-10.2v-6l7.5-3z" fill="#cbd5e1" stroke="#fbbf24" stroke-width="1.6"/><path d="M12 5.5v13M8 10.5h8" stroke="#f59e0b" stroke-width="2.2"/>`,
  champion:  `<path d="M5 19l12-12 2 2-12 12H5v-2z" fill="#60a5fa" stroke="#e2e8f0" stroke-width="1.1"/><path d="M14 5l5 5M6 14l4 4" stroke="#fbbf24" stroke-width="2" stroke-linecap="round"/>`,
  champion2: `<path d="M4 19L16 5l4 2-12 14H4v-2z" fill="#fbbf24" stroke="#fff8dc" stroke-width="1.2"/><polygon points="18,3 21,6 18,9 15,6" fill="#60a5fa"/>`,
  angel:     `<ellipse cx="12" cy="4.2" rx="4.2" ry="1.4" fill="none" stroke="#fde047" stroke-width="1.4"/><path d="M2 10c3-2 6-1 8 2-3 2-5 3-7 2-1-.6-1.5-2.2-1-4zm20 0c-3-2-6-1-8 2 3 2 5 3 7 2 1-.6 1.5-2.2 1-4z" fill="#fffbeb" stroke="#fbbf24" stroke-width="1"/><path d="M12 7v14M9 11h6" stroke="#fde047" stroke-width="2" stroke-linecap="round"/>`,
  wolf:      `<path d="M5 16l2-9 4 3 2-1 4-3 2 9-3 4-4-2-4 2-3-3z" fill="#94a3b8" stroke="#334155" stroke-width="1.2"/><circle cx="9.5" cy="13" r="1.2" fill="#fde047"/><circle cx="14.5" cy="13" r="1.2" fill="#fde047"/>`,
  skeleton:  `<circle cx="12" cy="10" r="6" fill="#e5e7eb" stroke="#374151" stroke-width="1.3"/><rect x="8.5" y="15.5" width="7" height="4" rx="1" fill="#e5e7eb"/><circle cx="9.8" cy="9.8" r="1.3" fill="#111827"/><circle cx="14.2" cy="9.8" r="1.3" fill="#111827"/>`,
  orc:       `<path d="M7 18c-2-5-1-11 5-12s7 7 5 12l-5 2-5-2z" fill="#65a30d" stroke="#365314" stroke-width="1.3"/><path d="M9 15l1 3M15 15l-1 3" stroke="#fef9c3" stroke-width="1.8" stroke-linecap="round"/><circle cx="9.5" cy="11" r="1.2" fill="#dc2626"/><circle cx="14.5" cy="11" r="1.2" fill="#dc2626"/>`,
  ghost:     `<path d="M12 3c-4.5 0-7 3.5-7 8v9l2.5-2 2.2 2 2.3-2 2.3 2 2.2-2 2.5 2v-9c0-4.5-2.5-8-7-8z" fill="#bae6fd" fill-opacity=".85" stroke="#38bdf8" stroke-width="1.3"/><circle cx="9.5" cy="10.5" r="1.4" fill="#0c4a6e"/><circle cx="14.5" cy="10.5" r="1.4" fill="#0c4a6e"/>`,
  dragon:    `<path d="M3 16c2-5 5-8 8-9l2-4 3 3 4-1-2 4c1 3 1 6-1 8l-3-2-3 3-2-2-6 0z" fill="#dc2626" stroke="#fbbf24" stroke-width="1.3" stroke-linejoin="round"/><circle cx="14" cy="9.5" r="1.3" fill="#fde047"/>`,
};

/** 渲染英雄职业肖像 */
export function heroPortrait(classId = 'paladin', size = 34) {
  const svg = HERO_PORTRAITS[classId] || HERO_PORTRAITS.paladin;
  return `<span class="hero-portrait-wrap" style="width:${size}px;height:${size}px">${svg}</span>`;
}

/** 渲染兵种矢量纹章图标 */
export function unitBadge(type, size = 16) {
  const body = UNIT_EMBLEMS[type] || UNIT_EMBLEMS.pikeman;
  return `<svg class="unit-ico" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
}
