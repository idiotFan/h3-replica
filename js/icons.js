// ================= 中世纪奇幻 SVG 图标库 =================
// 零外链依赖，矢量高清，适配 4K / Retina / 移动端

const RAW = {
  gold: `<circle cx="12" cy="12" r="9" fill="url(#g-gold)" stroke="#8a6214" stroke-width="1.5"/><circle cx="12" cy="12" r="5.5" fill="none" stroke="#fff3c4" stroke-opacity=".55" stroke-width="1"/><path d="M12 7v10M9.5 10c0-1.1 1.1-1.8 2.5-1.8s2.5.7 2.5 1.8c0 2-5 1.7-5 3.8 0 1.1 1.1 1.9 2.5 1.9s2.5-.8 2.5-1.9" fill="none" stroke="#5a3a06" stroke-width="1.5" stroke-linecap="round"/>`,
  wood: `<rect x="3" y="13" width="14" height="5" rx="2.5" fill="#9a6b3a" stroke="#4a2e12" stroke-width="1.3"/><rect x="7" y="7" width="14" height="5" rx="2.5" fill="#b47e45" stroke="#4a2e12" stroke-width="1.3"/><circle cx="18.5" cy="9.5" r="2.2" fill="#e5c290" stroke="#4a2e12" stroke-width="1.1"/><circle cx="14.5" cy="15.5" r="2.2" fill="#d9b27c" stroke="#4a2e12" stroke-width="1.1"/>`,
  ore: `<polygon points="4,18 6,9 12,5 19,8 21,17 14,20" fill="#8d97a5" stroke="#363d47" stroke-width="1.4" stroke-linejoin="round"/><polygon points="12,5 19,8 15,13 9,11" fill="#c3ccd8"/><polygon points="6,9 9,11 10,18 4,18" fill="#636d7a"/>`,
  crystal: `<polygon points="12,2 19,9 15,22 9,22 5,9" fill="#c084fc" stroke="#581c87" stroke-width="1.4" stroke-linejoin="round"/><polygon points="12,2 19,9 12,13 5,9" fill="#e9d5ff" fill-opacity=".6"/>`,
  sword: `<path d="M19 3l2 2-9.5 9.5-2-2L19 3z" fill="#e2e8f0" stroke="#334155" stroke-width="1.3"/><path d="M7.5 12.5l4 4M6 18l3-3M4 20l2-2" stroke="#d4af37" stroke-width="2" stroke-linecap="round"/>`,
  shield: `<path d="M12 2.5l8 3v6.2c0 5-3.4 8.7-8 10.3-4.6-1.6-8-5.3-8-10.3V5.5l8-3z" fill="#3b82f6" stroke="#e2c275" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 5v14.5" stroke="#93c5fd" stroke-width="1.2" stroke-opacity=".7"/>`,
  mp: `<path d="M12 2.5C8 8 6 11.5 6 15a6 6 0 0012 0c0-3.5-2-7-6-12.5z" fill="#60a5fa" stroke="#1e3a8a" stroke-width="1.4"/><path d="M9.5 14.5a2.5 2.5 0 002.5 2.5" fill="none" stroke="#dbeafe" stroke-width="1.5" stroke-linecap="round"/>`,
  move: `<path d="M4 16l4-2 2-6 4 2 2-4 4 3-3 7-7 4-6-4z" fill="#4ade80" stroke="#14532d" stroke-width="1.4" stroke-linejoin="round"/>`,
  castle: `<path d="M3 21V9h3v2h2V9h3v2h2V9h3v2h2V9h3v12H3z" fill="#cbd5e1" stroke="#334155" stroke-width="1.4" stroke-linejoin="round"/><path d="M10 21v-5a2 2 0 014 0v5" fill="#475569"/><path d="M12 3v6m0-6l4 2-4 2" fill="#3b82f6" stroke="#d4af37" stroke-width="1.3"/>`,
  hero: `<circle cx="12" cy="7.5" r="3.8" fill="#fde68a" stroke="#78350f" stroke-width="1.4"/><path d="M5 20.5c.8-4.5 3.6-6.5 7-6.5s6.2 2 7 6.5" fill="#2563eb" stroke="#e2c275" stroke-width="1.5" stroke-linecap="round"/>`,
  book: `<path d="M4 5.5A2.5 2.5 0 016.5 3H12v17H6.5A2.5 2.5 0 004 22V5.5zM20 5.5A2.5 2.5 0 0017.5 3H12v17h5.5a2.5 2.5 0 012.5 2V5.5z" fill="#7c3aed" stroke="#e2c275" stroke-width="1.4" stroke-linejoin="round"/>`,
  skull: `<circle cx="12" cy="10.5" r="6.5" fill="#e5e7eb" stroke="#374151" stroke-width="1.4"/><rect x="8.5" y="16" width="7" height="4" rx="1" fill="#e5e7eb" stroke="#374151" stroke-width="1.3"/><circle cx="9.5" cy="10" r="1.4" fill="#1f2937"/><circle cx="14.5" cy="10" r="1.4" fill="#1f2937"/>`,
  crown: `<path d="M3 17L5 7l4.5 4L12 5l2.5 6L19 7l2 10H3z" fill="#fbbf24" stroke="#78350f" stroke-width="1.4" stroke-linejoin="round"/><rect x="3" y="17" width="18" height="3" rx="1" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/>`,
  trophy: `<path d="M7 4h10v5a5 5 0 01-10 0V4z" fill="#fbbf24" stroke="#78350f" stroke-width="1.4"/><path d="M7 6H4v2a3 3 0 003 3M17 6h3v2a3 3 0 01-3 3M12 14v4M8.5 20h7" fill="none" stroke="#fbbf24" stroke-width="1.6" stroke-linecap="round"/>`,
  gear: `<circle cx="12" cy="12" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>`,
  star: `<polygon points="12,2.5 14.9,8.5 21.5,9.4 16.7,14 17.9,20.5 12,17.4 6.1,20.5 7.3,14 2.5,9.4 9.1,8.5" fill="#fbbf24" stroke="#92400e" stroke-width="1.3" stroke-linejoin="round"/>`,
  fire: `<path d="M12.5 2.5c1.5 3.5-1 5.5 1.5 8 1.3-1.2 2-2.8 2-4 2.5 2.2 3.5 5 3.5 7.5A7.5 7.5 0 014.5 14c0-4 2.8-6.8 5-8.5-.2 2 .8 3.2 2 3.8-.5-2.5-.3-4.6 1-6.8z" fill="#f97316" stroke="#7c2d12" stroke-width="1.3" stroke-linejoin="round"/>`,
  water: `<path d="M12 3c4 5.2 6.5 8.2 6.5 11.5a6.5 6.5 0 11-13 0C5.5 11.2 8 8.2 12 3z" fill="#38bdf8" stroke="#0c4a6e" stroke-width="1.4"/>`,
  air: `<path d="M3 10h11a3 3 0 10-2.8-4M3 14h15a2.5 2.5 0 11-2.3 3.5M3 18h8" fill="none" stroke="#93c5fd" stroke-width="2" stroke-linecap="round"/>`,
  earth: `<polygon points="3,19 10,6 15,14 17.5,10 21,19" fill="#84cc16" stroke="#365314" stroke-width="1.4" stroke-linejoin="round"/>`,
  auto: `<path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" fill="#fbbf24" stroke="#78350f" stroke-width="1.3" stroke-linejoin="round"/>`,
  speed: `<polygon points="4,6 12,12 4,18" fill="currentColor"/><polygon points="12,6 20,12 12,18" fill="currentColor"/>`,
  wait: `<path d="M6 3h12M6 21h12M7 3v4l5 5-5 5v4M17 3v4l-5 5 5 5v4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`,
  retreat: `<path d="M9 14l-5-4 5-4M4 10h10a5 5 0 010 10h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  map: `<polygon points="3,6 9,4 15,6 21,4 21,18 15,20 9,18 3,20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="1.4"/>`,
  compass: `<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.7"/><polygon points="15.5,8.5 13.5,13.5 8.5,15.5 10.5,10.5" fill="#fbbf24" stroke="#78350f" stroke-width="1"/>`,
  calendar: `<rect x="3" y="5" width="18" height="16" rx="2" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M3 10h18M8 3v4M16 3v4" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>`,
  grail: `<path d="M7 3h10l-1.5 7.5a3.5 3.5 0 01-7 0L7 3zM12 14v5M8 21h8" fill="#fde047" stroke="#854d0e" stroke-width="1.4" stroke-linejoin="round"/>`,
  fly: `<path d="M3 15c3-6 7-8 10-8 2 0 4 1 8-2-1 5-4 8-8 9 3 1 5 0 7-1-2 4-6 6-11 5-2-.4-4-1.2-6-3z" fill="#fde68a" stroke="#92400e" stroke-width="1.3" stroke-linejoin="round"/>`,
  bow: `<path d="M7 4c6 2 8 6 8 8s-2 6-8 8M7 4v16M4 12h16m-3-3l3 3-3 3" fill="none" stroke="#86efac" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`,
  undo: `<path d="M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`,
  quest: `<path d="M6 3h10l3 3v15H6V3z" fill="#fef3c7" fill-opacity=".18" stroke="#fbbf24" stroke-width="1.5" stroke-linejoin="round"/><path d="M9 9h6M9 13h6M9 17h4" stroke="#fbbf24" stroke-width="1.5" stroke-linecap="round"/>`,
  dragon: `<path d="M4 18c2-5 5-8 8-9l2-5 3 3 3-1-2 4c1 3 1 6-1 8l-3-2-3 3-2-2-5 1z" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.3" stroke-linejoin="round"/>`,
  magic: `<polygon points="12,2 14.4,8.6 21,11 14.4,13.4 12,20 9.6,13.4 3,11 9.6,8.6" fill="#c084fc" stroke="#fef08a" stroke-width="1.3" stroke-linejoin="round"/><circle cx="18.5" cy="5.5" r="1.6" fill="#fde047"/><circle cx="5.5" cy="17.5" r="1.3" fill="#38bdf8"/>`,
  eye: `<path d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" fill="#fef3c7" fill-opacity=".22" stroke="#fbbf24" stroke-width="1.6" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.4" fill="#38bdf8" stroke="#fef08a" stroke-width="1.2"/><circle cx="12" cy="12" r="1.3" fill="#0f172a"/>`,
};

const DEFS = `<defs><linearGradient id="g-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#fff0a6"/><stop offset="55%" stop-color="#f5c542"/><stop offset="100%" stop-color="#b47b16"/></linearGradient></defs>`;

/**
 * 渲染行内 SVG 图标 HTML
 * @param {string} name 图标名
 * @param {number} [size=16] 像素尺寸
 * @param {string} [cls=''] 附加类名
 */
export function icon(name, size = 16, cls = '') {
  const body = RAW[name] || RAW.star;
  const needDefs = name === 'gold' ? DEFS : '';
  return `<svg class="ico ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${needDefs}${body}</svg>`;
}
