// Color audit configuration.
// Edit this file (not audit-colors.mjs) when the palette shifts or new checkpoints are needed.

// ---------------------------------------------------------------------------
// PALETTE — the colors we expect to find in the live app.
// Names are stable; hex values are what the audit compares against.
// ---------------------------------------------------------------------------
export const PALETTE = {
  // Primary (Old Glory Blue — bolder, Pantone 282 C base; replaced earlier purplish #3C3B6E)
  primary:          '#002868',
  primaryLight:     '#1A4A8C',
  primaryLighter:   '#6080B5',
  primaryLightest:  '#B5C8DF',
  primaryDarker:    '#001E50',
  primaryDarkest:   '#00112E',
  // Accent (Old Glory Red — bolder, Pantone 193 C base; replaced earlier #B22234)
  accent:           '#CE1126',
  accentLight:      '#E03E4D',
  accentLighter:    '#E88090',
  accentLightest:   '#F5D0D6',
  accentDark:       '#8E0F1A',
  // Tertiary (light gray — replaces former antique gold; user removed gold from UI)
  // County highlight role lives here. Variable name `gold` retained in audit for back-compat.
  gold:             '#D5D8DC',
  goldLight:        '#ECEFF1',
  goldLighter:      '#F0F2F4',
  goldLightest:     '#F5F5F5',
  goldDark:         '#9DA0A8',
  // Neutral (cool slate)
  neutral:          '#6A6D75',
  neutralLight:     '#9DA0A8',
  neutralLighter:   '#D5D8DC',
  neutralLightest:  '#ECEFF1',
  neutralDark:      '#4A4D55',
  neutralDarkest:   '#2A2D33',
};

// ---------------------------------------------------------------------------
// FORBIDDEN_HEXES — old Teluric values that must NOT appear in computed styles.
// If any of these surface, the swap missed a spot.
// Normalized to lowercase for set comparison.
// ---------------------------------------------------------------------------
export const FORBIDDEN_HEXES = new Set([
  // Original Teluric brand (Navy/Red/Gray) — superseded by US-flag palette
  '#1a4a5a', '#0a3a4a', '#082a38', '#2a6a7a', '#4a8a9a', '#7bb5c5',  // Navy family
  '#d0b098', '#c0a088', '#f0d0b8', '#f8e0d0', '#fff0e8', '#a08068',  // Red family
  '#5a6b3a', '#4a5b2a', '#7a8b5a', '#9aab7a', '#bacb9a', '#5a6b4a',  // Gray family
  '#7fa77a', '#5ba4a4', '#4a8a8a', '#e8b89d', '#f0cdb8', '#a3c4a0', '#7fbfbf',
  '#4a3828', '#d4845a', '#b86b4a', '#8b5a3a', '#8a6a5a', '#6a4a3a', '#5a8a55', '#3a6a35',

  // First-pass US-flag palette (purplish navy / softer red / antique gold) — replaced by bolder Pantone-spec palette
  '#3c3b6e', '#2a2956', '#1a1840', '#5a5994', '#7b7ab8', '#b8b7dc',  // old navy family
  '#b22234', '#d14555', '#e48590', '#f5d5d9', '#8a1825', '#5a1018',  // old red family (pre-Pantone)
  '#c5a028', '#dcba52', '#e8cc78', '#f5e5b0', '#8b7020', '#5a4810',  // gold family (user removed gold)
  '#8b6914',  // "Stadia gold" — old gutter pill / Cesium selection + spinner accent

  // Pantone 193 C red family — replaced by Pantone 186 C because 193 reads pink-magenta
  '#bf0a30', '#d93a56', '#8c001e', '#5a0014',

  // Dark-mode off-brand colors removed in the 2026-06 token consolidation.
  // These were ad-hoc accents that clashed with the US-flag navy/red palette;
  // all dark surfaces/text/accents now flow through --cp-dark-* tokens.
  '#3a2d47', '#4a3d57',            // purple tag chips → navy chip
  '#4a3a5c',                        // purple text selection → navy wash
  '#e8a070', '#f0c090',            // orange external links → navy link
  '#f08080',                        // coral error text → red-soft token
  '#9fdfdf',                        // teal link hover → navy-strong
  '#8a9b6a',                        // olive appearance-active hover (paired with already-listed #5a6b4a)
]);

// ---------------------------------------------------------------------------
// IGNORED_SELECTORS — substrings of CSS selector paths to skip during the
// forbidden-hex hunt. Use sparingly; this is how false positives get hidden.
// ---------------------------------------------------------------------------
export const IGNORED_SELECTOR_FRAGMENTS = [
  'tc-image-flag-',   // state-flag SVGs contain reds/blues that may overlap with Teluric hexes coincidentally
  'svg.tc-image-us',  // US flag glyph
];

// ---------------------------------------------------------------------------
// DOM_CHECKPOINTS — per-element expected color assertions.
// frame: 'parent' = git/index.html, 'wiki' = the TiddlyWiki iframe.
// prop:  CSS property name (camelCase or kebab; getComputedStyle handles both).
// expectedAny: list of acceptable hex values (case-insensitive). Match passes
//              if computed color matches ANY of them. Use multiple values when
//              the same role can be rendered via different vars in different contexts.
// ---------------------------------------------------------------------------
export const DOM_CHECKPOINTS = [
  // Parent frame (git/index.html)
  { id: 'parent-body-bg', frame: 'parent', selector: 'body', prop: 'background-color',
    expectedAny: ['#ECEFF1', '#0A1628', '#000000', '#1A1A1A'] }, // black/dark or Chromium-headless default valid pre-load
  { id: 'loading-globe-circle', frame: 'parent', selector: '#loading-overlay svg circle[r="9"]', prop: 'stroke',
    expectedAny: ['#002868', '#001E50', '#1A4A8C'] }, // three glitch layers (navy base / darker / lighter)

  // Wiki iframe — high-signal checkpoints from the QA handoff
  { id: 'wiki-topbar-bg', frame: 'wiki', selector: '.tc-topbar-left', prop: 'background-color',
    expectedAny: ['#D3D3D2'] },  // flat modern background (was #ECEFF1)
  { id: 'wiki-body-bg', frame: 'wiki', selector: 'html', prop: 'background-color',
    expectedAny: ['#D3D3D2'] },  // flat modern background (was #ECEFF1)
  { id: 'wiki-link-color', frame: 'wiki', selector: '.tc-tiddlylink', prop: 'color',
    expectedAny: ['#002868', '#001E50', '#141414', '#F0F2F4'] }, // light/dark palette variants
  { id: 'wiki-publish-btn-bg', frame: 'wiki', selector: '.admin-panel .admin-publish', prop: 'background-color',
    expectedAny: ['#002868'], optional: true },  // admin panel may not be present
  { id: 'wiki-admin-btn-bg', frame: 'wiki', selector: '.admin-panel .admin-button', prop: 'background-color',
    expectedAny: ['#CE1126'], optional: true },
  // Sidebar btn color-group selectors after rename (.tc-sidebar-btn-{navy,red,gray})
  { id: 'wiki-sidebar-btn-navy', frame: 'wiki', selector: '.tc-sidebar-btn-navy', prop: 'background-color',
    expectedAny: ['#002868'], optional: true },
  { id: 'wiki-sidebar-btn-red', frame: 'wiki', selector: '.tc-sidebar-btn-red', prop: 'background-color',
    expectedAny: ['#CE1126'], optional: true },
  { id: 'wiki-sidebar-btn-gray', frame: 'wiki', selector: '.tc-sidebar-btn-gray', prop: 'background-color',
    expectedAny: ['#ECEFF1', '#D5D8DC'], optional: true },
];

// ---------------------------------------------------------------------------
// CESIUM_CHECKPOINTS — globe-side polygon/outline color assertions.
// Each step drives navigation via window.* hooks, then samples entity colors.
// ---------------------------------------------------------------------------
export const CESIUM_CHECKPOINTS = [
  {
    id: 'cesium-conus-outline',
    description: 'CONUS state-border outline color (initial load)',
    setup: null, // no navigation needed
    expected: '#002868', // HIGHLIGHT_CONFIG.nationalColor (Old Glory Blue, bolder)
    sample: 'conusOutline',
  },
  {
    id: 'cesium-state-outline-tn',
    description: 'State view county outlines (Tennessee) — red',
    setup: { action: 'switchState', arg: '47' },
    expected: '#CE1126', // HIGHLIGHT_CONFIG.stateColor (Old Glory Red, bolder)
    sample: 'countyOutline',
    sampleArg: '47001', // Anderson County, TN — first county in TN
  },
  {
    id: 'cesium-county-outline-davidson',
    description: 'Selected county outline (Davidson, TN) turns light gray',
    setup: { action: 'switchCounty', arg: '47037' },
    expected: '#D5D8DC', // HIGHLIGHT_CONFIG.countyColor (light gray, replaced gold)
    sample: 'countyOutline',
    sampleArg: '47037',
  },
];

// ---------------------------------------------------------------------------
// DARK_MODE_SUBSET — checkpoint IDs to re-run after toggling dark mode.
// ---------------------------------------------------------------------------
export const DARK_MODE_SUBSET_IDS = [
  'wiki-topbar-bg',   // expected color may differ in dark mode — that's fine, we just check forbidden hexes don't leak
  'wiki-link-color',
];

// ---------------------------------------------------------------------------
// SOURCE_GUESS_RULES — given a selector + frame, guess the source file.
// First matching rule wins.
// ---------------------------------------------------------------------------
export const SOURCE_GUESS_RULES = [
  { match: /^cesium-/, file: 'git/fcATLAS.js (HIGHLIGHT_CONFIG, ~line 105)' },
  { match: (sel, frame) => frame === 'parent' && /loading|overlay/.test(sel), file: 'git/index.html (loading splash CSS or inline SVG)' },
  { match: (sel, frame) => frame === 'parent', file: 'git/index.html' },
  { match: /\.admin-/, file: 'wiki-folder/tiddlers/$__admin_panel.tid' },
  { match: /\.tc-sidebar-btn-/, file: 'wiki-folder/tiddlers/$__custom_stylesheet_teluric.tid (~line 7997, sidebar buttons)' },
  { match: /\.tc-topbar-|\.tc-tab-|\.tc-sidebar-|\.tc-tiddler-|\.tc-tiddlylink|\.tc-saved-button|\.tc-body|html|body/, file: 'wiki-folder/tiddlers/$__custom_stylesheet_teluric.tid' },
  { match: /\.tc-domain-tag-/, file: 'wiki-folder/tiddlers/$__custom_domain-tag-handler.tid' },
];

// Helper used by the runner — resolved here so the rules table stays declarative.
export function guessSourceFile(idOrSelector, frame) {
  for (const rule of SOURCE_GUESS_RULES) {
    if (typeof rule.match === 'function' && rule.match(idOrSelector, frame)) return rule.file;
    if (rule.match instanceof RegExp && rule.match.test(idOrSelector)) return rule.file;
  }
  return frame === 'parent' ? 'git/index.html' : 'wiki-folder/tiddlers/ (search by selector)';
}

// ---------------------------------------------------------------------------
// RUNTIME — environment settings the runner honors.
// ---------------------------------------------------------------------------
export const RUNTIME = {
  appUrl: 'file:///c:/Users/rtnal/Nextcloud/teluric/fcATLAS/git/index.html',
  wikiHealthUrl: 'http://127.0.0.1:8080/',
  viewerReadyTimeoutMs: 30_000,
  preloadTimeoutMs: 60_000,        // state preload of 50 assets needs more headroom in headless
  navigationSettleMs: 2_000,        // wait for camera flyTo + entity rebuild
  outputDir: 'scripts/output',
};
