// Cohesive heraldic / medieval inline SVG icon set (replaces raw OS emojis in HUD & cards)
const S = (inner, viewBox = '0 0 24 24', cls = 'ui-svg') =>
  `<svg class="${cls}" viewBox="${viewBox}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const ICONS = {
  wood: S(`<path d="M5 17L17 5a3 3 0 114 4L9 21a3 3 0 11-4-4z" fill="#855834" stroke="#422814"/><ellipse cx="7" cy="19" rx="2.8" ry="2.2" fill="#c79b66" stroke="#422814"/><path d="M12 10l3 3" stroke="#422814"/>`),
  food: S(`<path d="M12 21V5" stroke="#d9a12b" stroke-width="2"/><path d="M12 15c-4 0-6-2-6-5 4 0 6 2 6 5zm0 0c4 0 6-2 6-5-4 0-6 2-6 5zM12 10c-3.5 0-5-1.8-5-4.5 3.5 0 5 1.8 5 4.5zm0 0c3.5 0 5-1.8 5-4.5-3.5 0-5 1.8-5 4.5z" fill="#e8b84b" stroke="#7c5412"/>`),
  gold: S(`<circle cx="12" cy="12" r="8.5" fill="#d9a024" stroke="#784f08"/><circle cx="12" cy="12" r="5.5" stroke="#fde68a" stroke-width="1.2"/><path d="M12 8.5v7M9.5 11.5h5" stroke="#fff3c4"/>`),
  stone: S(`<path d="M5 17l3-9 6-3 5 5-2 8-7 2z" fill="#94a3b8" stroke="#334155"/><path d="M8 8l6 4 5-2M14 12l-2 7" stroke="#e2e8f0" stroke-width="1.2"/>`),
  pop: S(`<path d="M12 3a3.5 3.5 0 110 7 3.5 3.5 0 010-7zM5 20a7 7 0 0114 0" fill="#b8c4d4" stroke="#475569"/>`),
  idle: S(`<path d="M12 3c-2.5 0-4.5 2-4.5 4.5V11L5 15h14l-2.5-4V7.5C16.5 5 14.5 3 12 3z" fill="#f59e0b" stroke="#78350f"/><path d="M10 18a2 2 0 004 0" stroke="#fde68a"/>`),
  hp: S(`<path d="M12 20s-7-4.5-7-9.5A4.2 4.2 0 0112 7a4.2 4.2 0 017 3.5c0 5-7 9.5-7 9.5z" fill="#22c55e" stroke="#14532d"/>`),
  attack: S(`<path d="M19 5L9 15M15 5h4v4M6 14l4 4M5 19l3-3" stroke="#f8fafc" stroke-width="2"/>`),
  armor: S(`<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" fill="#64748b" stroke="#e2e8f0"/>`),
  pierce: S(`<circle cx="12" cy="12" r="8" stroke="#93c5fd"/><circle cx="12" cy="12" r="3" fill="#38bdf8"/>`),
  range: S(`<path d="M4 12h16M15 7l5 5-5 5" stroke="#fcd34d" stroke-width="2"/>`),
  speed: S(`<path d="M4 16c4-1 7-6 9-10l3 5-5 5-7 0zM13 16l7-2" stroke="#a3e635" stroke-width="1.9"/>`),
  pause: S(`<rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/>`),
  compass: S(`<circle cx="12" cy="12" r="9"/><path d="M12 5l2.5 7L12 19l-2.5-7L12 5z" fill="#d9aa4b" stroke="none"/>`),
  save: S(`<path d="M5 4h11l3 3v13H5z" fill="none"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>`),
  sound: S(`<path d="M5 9v6h4l5 4V5L9 9H5z" fill="currentColor"/><path d="M17 9a4 4 0 010 6"/>`),
  muted: S(`<path d="M5 9v6h4l5 4V5L9 9H5z" fill="currentColor"/><path d="M17 9l4 6M21 9l-4 6" stroke="#f87171"/>`),
  menu: S(`<path d="M4 6h16M4 12h16M4 18h16" stroke-width="2.2"/>`),
  crown: S(`<path d="M4 18l2-10 4 4 2-6 2 6 4-4 2 10H4z" fill="#eab308" stroke="#713f12"/>`),
  // Building icons
  town_center: S(`<path d="M3 20h18M5 20v-9l4-3 4 3v9M13 20v-7h6v7M7 8V5l2-1 2 1v3" fill="rgba(217,170,75,0.2)"/>`),
  house: S(`<path d="M4 11l8-6 8 6v9H4v-9z" fill="rgba(217,170,75,0.18)"/><rect x="10" y="14" width="4" height="6"/>`),
  lumber_camp: S(`<path d="M6 19L18 7M13 5l6 6-3 3-6-6z" fill="rgba(163,230,53,0.22)"/>`),
  mill: S(`<path d="M9 20l1.5-10h3L15 20H9zM12 10L6 4M12 10l6-6M12 10l-6 6M12 10l6 6"/>`),
  mining_camp: S(`<path d="M5 17l4-9 6-3 4 5-2 7H5zM11 6l5 9" fill="rgba(250,204,21,0.2)"/>`),
  farm: S(`<path d="M4 19h16M4 14h16M4 9h16M8 6v13M16 6v13" stroke="#eab308"/>`),
  barracks: S(`<path d="M4 20h16V9l-8-5-8 5v11z" fill="rgba(248,113,113,0.16)"/><path d="M9 17l6-6M15 17l-6-6"/>`),
  archery_range: S(`<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 4v16" stroke-width="1.2"/>`),
  stables: S(`<path d="M6 19v-7l3-5 4 2 5-1-2 4v7H6z" fill="rgba(217,170,75,0.18)"/>`),
  siege_workshop: S(`<circle cx="12" cy="12" r="4"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.2 2.2M16.2 16.2l2.2 2.2M18.4 5.6l-2.2 2.2M7.8 16.2l-2.2 2.2"/>`),
  market: S(`<path d="M4 9l2-4h12l2 4H4zM6 9v11h12V9M9 20v-6h6v6" fill="rgba(250,204,21,0.16)"/>`),
  blacksmith: S(`<path d="M5 17h14v3H5zM7 17l1-5h8l1 5M14 5l4 4-3 3-4-4z" fill="rgba(251,146,60,0.2)"/>`),
  tower: S(`<path d="M8 20V8l-1-3h10l-1 3v12H8zM7 5h2v2M11 5h2v2M15 5h2v2M11 12h2v3h-2z" fill="rgba(148,163,184,0.2)"/>`),
  wall: S(`<path d="M3 7h18v13H3zM3 12h18M9 7v5M15 7v5M6 12v8M12 12v8M18 12v8" fill="rgba(148,163,184,0.18)"/>`),
  gate: S(`<path d="M4 20V6h4v14M16 20V6h4v14M8 8h8M8 12h8M8 16h8M12 8v12"/>`),
  castle: S(`<path d="M4 20V8h4v4h8V8h4v12H4zM10 20v-5h4v5M3 6h6v2H3zM15 6h6v2h-6z" fill="rgba(217,170,75,0.22)"/>`),
  wonder: S(`<path d="M12 2l4 7v11H8V9l4-7zM4 20h16M7 13l-2 7M17 13l2 7" fill="rgba(250,204,21,0.24)"/>`),
  // Unit icons
  villager: S(`<path d="M5 9l7-4 7 4-2 2H7L5 9zM8 13h8v7H8z" fill="rgba(217,170,75,0.2)"/>`),
  militia: S(`<path d="M6 18L18 6M14 6h4v4M8 13l3 3"/>`),
  spearman: S(`<path d="M4 20L19 5M15 4l5 1-1 5-4-6z"/>`),
  man_at_arms: S(`<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" fill="rgba(148,163,184,0.28)"/><path d="M12 7v10M8 11h8"/>`),
  archer: S(`<path d="M7 4c6 2 8 14 0 16M7 4v16M9 12h11M17 9l3 3-3 3"/>`),
  crossbowman: S(`<path d="M4 12h16M14 5c4 3 4 11 0 14M14 5l-5 7 5 7"/>`),
  light_cav: S(`<path d="M6 19v-7l4-6 5 1 2 4-3 3v5H6z"/>`),
  heavy_cav: S(`<path d="M5 19v-7l4-7 6 1 3 5-4 3v5H5z" fill="rgba(217,170,75,0.24)"/>`),
  ram: S(`<path d="M3 11h14l4 2-4 2H3zM6 15a2 2 0 104 0M14 15a2 2 0 104 0" fill="rgba(120,76,40,0.28)"/>`),
  catapult: S(`<path d="M4 18h16M6 18l5-8M14 10L6 6M6 6a2 2 0 100 4 2 2 0 000-4z"/>`),
  trebuchet: S(`<path d="M4 20h16M8 20l4-13 4 13M5 9l14-4M17 5v5"/>`),
  valoria_paladin: S(`<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" fill="rgba(59,130,246,0.38)"/><path d="M12 7v8M9 10h6"/>`),
  nordheim_berserker: S(`<path d="M6 19L18 7M5 6c3 0 5 2 5 5l-5 0V6zM19 18c-3 0-5-2-5-5l5 0v5z" fill="rgba(239,68,68,0.28)"/>`),
  solaria_guard: S(`<circle cx="12" cy="12" r="5" fill="rgba(20,184,166,0.3)"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2"/>`),
  ferroforte_arbalester: S(`<rect x="6" y="4" width="12" height="16" rx="2" fill="rgba(245,158,11,0.26)"/><path d="M6 12h12M12 4v16"/>`),
  // Orders
  attack_move: S(`<path d="M5 19L19 5M14 5h5v5M5 5l14 14" stroke="#f87171" stroke-width="2"/>`),
  patrol: S(`<path d="M4 12a8 8 0 0114-5M20 12a8 8 0 01-14 5M16 4l2 3-3 1M8 20l-2-3 3-1" stroke="#38bdf8"/>`),
  stop: S(`<rect x="6" y="6" width="12" height="12" rx="2" fill="rgba(248,113,113,0.25)" stroke="#f87171"/>`),
  retreat: S(`<path d="M19 12H5M10 7l-5 5 5 5" stroke="#fde68a" stroke-width="2"/>`),
  form_line: S(`<path d="M4 9h16M4 15h16" stroke-width="2.2"/>`),
  form_box: S(`<rect x="5" y="5" width="14" height="14" stroke-width="2"/><path d="M12 5v14M5 12h14"/>`),
  form_spread: S(`<circle cx="6" cy="7" r="2" fill="currentColor"/><circle cx="18" cy="7" r="2" fill="currentColor"/><circle cx="12" cy="12" r="2" fill="currentColor"/><circle cx="6" cy="17" r="2" fill="currentColor"/><circle cx="18" cy="17" r="2" fill="currentColor"/>`)
};

export function iconHtml(key, fallback = '') {
  return ICONS[key] || fallback || ICONS.crown;
}
