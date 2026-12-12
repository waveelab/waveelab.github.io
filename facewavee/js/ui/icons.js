// Facewavee Pro — original monochrome line icons (24x24, stroke = currentColor).
const P = {
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  compare: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 2v20"/><path d="M12 4h6.5A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5H12z" fill="currentColor" stroke="none" opacity=".9"/>',
  share: '<path d="M12 15V3"/><path d="m7.5 7.5 4.5-4.5 4.5 4.5"/><path d="M5 11v8a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-8"/>',
  check: '<path d="m4.5 12.5 5 5L19.5 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.1-2.4 3.8"/><circle cx="12" cy="17.3" r=".6" fill="currentColor"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-10 9"/>',
  camera: '<path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.6-2.2h5.8L16.5 7h2A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.4"/>',
  reload: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".7" fill="currentColor"/>',
  download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
  // tools
  whiten: '<path d="M7 4.5c-2.2 0-3.5 1.7-3.5 4 0 3 1.4 5 2 8.2.3 1.6.8 2.8 1.8 2.8 1.6 0 1.5-4.5 4.7-4.5s3.1 4.5 4.7 4.5c1 0 1.5-1.2 1.8-2.8.6-3.2 2-5.2 2-8.2 0-2.3-1.3-4-3.5-4-2 0-3 1.2-5 1.2s-3-1.2-5-1.2z"/>',
  smooth: '<path d="M12 3.2c3.9 4.6 6.2 8 6.2 10.9a6.2 6.2 0 1 1-12.4 0c0-2.9 2.3-6.3 6.2-10.9z"/><path d="M9.2 14.4a3 3 0 0 0 2.6 2.6" />',
  smoother: '<path d="M10 4.5c3.1 3.6 4.9 6.3 4.9 8.6a4.9 4.9 0 1 1-9.8 0c0-2.3 1.8-5 4.9-8.6z"/><path d="M16.5 9.2c1.9 2.2 3 3.9 3 5.3a3 3 0 1 1-6 0"/>',
  details: '<path d="M12 3 20.5 12 12 21 3.5 12z"/><path d="M12 7.5 16.2 12 12 16.5 7.8 12z"/>',
  reshape: '<path d="M4 18c2-8 5-12 8-12s6 4 8 12"/><path d="M8.5 12.5c1.2.8 2.3 1.2 3.5 1.2s2.3-.4 3.5-1.2" stroke-dasharray="1.5 2"/>',
  refine: '<path d="M4 18c2-8 5-12 8-12s6 4 8 12"/><circle cx="12" cy="12.5" r="1.6"/>',
  expand: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3"/><path d="m10.5 4 1.5 1.5L13.5 4M10.5 20l1.5-1.5 1.5 1.5M4 10.5 5.5 12 4 13.5M20 10.5 18.5 12l1.5 1.5"/>',
  shrink: '<circle cx="12" cy="12" r="2.6"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5"/><path d="m10.5 6.5 1.5 1.5 1.5-1.5M10.5 17.5 12 16l1.5 1.5M6.5 10.5 8 12l-1.5 1.5M17.5 10.5 16 12l1.5 1.5"/>',
  restore: '<path d="M4 12a8 8 0 1 0 2.3-5.7"/><path d="M4 4v5h5"/>',
  patch: '<rect x="3.5" y="8.2" width="17" height="7.6" rx="3.8" transform="rotate(-45 12 12)"/><path d="M10.6 10.6h.01M13.4 13.4h.01M13.4 10.6h.01M10.6 13.4h.01" stroke-width="2.4"/>',
  tones: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.1-.9-1.4-.9-2.4 0-.9.7-1.6 1.6-1.6h2.1a3.9 3.9 0 0 0 3.9-3.9C20.5 6.6 16.7 3.5 12 3.5z"/><circle cx="7.8" cy="11" r="1.1"/><circle cx="10.5" cy="7.4" r="1.1"/><circle cx="15" cy="7.6" r="1.1"/>',
  redeye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  whiteeye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2" fill="currentColor"/><circle cx="13.2" cy="10.8" r="1" fill="#000" stroke="none"/>',
  defocus: '<circle cx="12" cy="12" r="2.4"/><circle cx="12" cy="12" r="6" stroke-dasharray="2 2.3"/><circle cx="12" cy="12" r="9.3" stroke-dasharray="1.2 3" opacity=".7"/>',
  blur: '<path d="M4 9h16M4 12h16M4 15h16" opacity=".5"/><path d="M6 6h12M6 18h12" opacity=".25"/><circle cx="12" cy="12" r="3"/>',
  filters: '<circle cx="9" cy="9" r="5.5"/><circle cx="15" cy="9" r="5.5"/><circle cx="12" cy="14.5" r="5.5"/>',
  frames: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><rect x="7" y="7" width="10" height="10" rx=".8"/>',
  crop: '<path d="M6 2.5V16a2 2 0 0 0 2 2h13.5"/><path d="M2.5 6H16a2 2 0 0 1 2 2v13.5"/>',
  collage: '<rect x="3" y="4" width="8" height="16" rx="1.5"/><rect x="13" y="4" width="8" height="16" rx="1.5"/><path d="m5 16 2.5-3 2 2" opacity=".7"/><path d="m15 16 2.5-3 2 2"/>',
  // modes / misc
  erase: '<path d="m4.5 15.5 9-9a2 2 0 0 1 2.8 0l2.2 2.2a2 2 0 0 1 0 2.8L12 18H8z"/><path d="M8 18h12"/><path d="m9 11 4.5 4.5"/>',
  brush: '<path d="M14.5 4.5 19.5 9.5 11 18a3 3 0 0 1-4.2 0 3 3 0 0 1 0-4.2z"/><path d="M5.6 15.2C4 16.5 4.4 19 3 20.5c2.6.3 4.6-.3 5.4-1.7"/>',
  picker: '<path d="m14 5.5 4.5 4.5"/><path d="M17 3.5a2.1 2.1 0 0 1 3 3l-2.5 2.5-3-3z"/><path d="M14.5 6.5 5 16v3h3l9.5-9.5"/>',
  swipe: '<path d="M4 12h16"/><path d="m7.5 8.5-3.5 3.5 3.5 3.5M16.5 8.5 20 12l-3.5 3.5"/>',
  rotate: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4 3.8v4.6h4.6"/>',
  flip: '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 6 3.5 18H9zM15 6l5.5 12H15z"/>',
  flipv: '<path d="M3 12h18" stroke-dasharray="2 2"/><path d="M6 9 18 3.5V9zM6 15l12 5.5V15z"/>',
  shuffle: '<path d="M3 7h3.5c4.5 0 6.5 10 11 10H21"/><path d="M3 17h3.5c2 0 3.4-2 4.6-4.4M13.3 9.2C14.4 8 15.7 7 17.5 7H21"/><path d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5l2.5 2.5-2.5 2.5"/>',
  fill: '<path d="m5 11 7-7 7 7-7 7z"/><path d="M19.5 15.5s1.5 1.8 1.5 3a1.5 1.5 0 0 1-3 0c0-1.2 1.5-3 1.5-3z"/>',
  clear: '<circle cx="12" cy="12" r="8.5"/><path d="m6 18 12-12"/>',
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.1-.9-1.4-.9-2.4 0-.9.7-1.6 1.6-1.6h2.1a3.9 3.9 0 0 0 3.9-3.9C20.5 6.6 16.7 3.5 12 3.5z"/>',
  paper: '<path d="M6 3h8.5L19 7.5V21H6z"/><path d="M14 3v5h5"/>',
  zoom: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5M10.5 7.5v6M7.5 10.5h6"/>',
  ratio: '<rect x="3.5" y="6" width="17" height="12" rx="1.5"/><path d="M7 9.5h3M7 9.5v3M17 14.5h-3M17 14.5v-3"/>',
  // gestures for help cards
  tap: '<circle cx="12" cy="8" r="3.2" stroke-dasharray="2 2"/><path d="M12 8v8.5c0 1.5 1.2 2.5 2.6 2.5h1.6c1.5 0 2.6-1.2 2.6-2.6v-3.3c0-.8-.6-1.4-1.4-1.4s-1.4.6-1.4 1.4"/><path d="M9.5 13.5 8.2 12.2a1.4 1.4 0 0 0-2 2l3.8 4.8"/>',
  tap2: '<circle cx="12" cy="8" r="3.2"/><circle cx="12" cy="8" r="5.6" stroke-dasharray="2 2"/><path d="M12 8v8.5c0 1.5 1.2 2.5 2.6 2.5h1.6c1.5 0 2.6-1.2 2.6-2.6v-3.3c0-.8-.6-1.4-1.4-1.4s-1.4.6-1.4 1.4"/>',
  hold: '<circle cx="12" cy="8" r="3.2" fill="currentColor" opacity=".35"/><path d="M12 8v8.5c0 1.5 1.2 2.5 2.6 2.5h1.6c1.5 0 2.6-1.2 2.6-2.6v-3.3c0-.8-.6-1.4-1.4-1.4s-1.4.6-1.4 1.4"/><path d="M5 4.5 3.5 3M19 4.5 20.5 3"/>',
  drag: '<path d="M12 6v8.5c0 1.5 1.2 2.5 2.6 2.5h1.6c1.5 0 2.6-1.2 2.6-2.6v-3.3c0-.8-.6-1.4-1.4-1.4s-1.4.6-1.4 1.4"/><path d="M3 6h6M6.5 3.5 9 6 6.5 8.5"/>',
  pinch: '<path d="m4 4 5 5M20 4l-5 5M4 20l5-5M20 20l-5-5"/><path d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4"/>',
  slow: '<circle cx="12" cy="13" r="7.5"/><path d="M12 9v4l2.5 2"/><path d="M10 3h4"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
};
P.brushIcon = P.brush;

export function icon(name, cls = '') {
  const body = P[name] || P.info;
  return `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
export const ICON_NAMES = Object.keys(P);
