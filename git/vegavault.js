// ===================================
// AUTHENTICATION & CONFIGURATION 
// ===================================
// Cesium Ion access token — VegaVault-owned (token name "vegavault", scopes assets:limited-list/assets:read/geocode).
Cesium.Ion.defaultAccessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJqdGkiOiI3OTQ5NGE2NC1lZTU3LTQ5M2UtODRiYi1jYjUyNGUzZTA2ODciLCJpZCI6MzczNTQyLCJzdWIiOiJ0cm95X3RlbHVyaWMiLCJpc3MiOiJodHRwczovL2FwaS5jZXNpdW0uY29tIiwiYXVkIjoidmVnYXZhdWx0IiwiaWF0IjoxNzgzOTc0MzIxfQ.iZLlJUCzae9u1ieYP1DWlOO64oiCKwVs5uoB92F5zKE';
// Cesium Ion Asset ID - Updated to new GeoJSON asset
const CESIUM_ION_ASSET_ID = 4326280;
// Stadia Maps: authenticated via domain allowlist (Referer), not an API key.
// Allowed domains are configured in the Stadia dashboard (add vegavault.netlify.app + vegavault.io);
// localhost works automatically. No key is shipped to the browser.
// Global variable to store the main data source
let mainDataSource = null;
// Global variable for courts data source - tracks courts per state
let courtsDataSource = null;
// Cache of loaded court data sources by state FIPS
const courtsDataSourceCache = {};
// Global variable for CASA programs data source (preloaded at startup)
let casaDataSource = null;
// Global variables for additional domain data sources
let dcsRegionsDataSource = null;
let stateAgenciesDataSource = null;
let judicialDataSource = null;
let crpDataSource = null;
// Global variable for Child Advocacy (CAC) - deprecated, use cacDataSourceCache
let cacDataSource = null;
// Global variable for Child Advocacy assets (loaded from domain-assets.json 'childAdvocacy' key)
let cacAssets = {};
// Cache of loaded Child Advocacy data sources by state FIPS
const cacDataSourceCache = {};
// Global variable for Private Agencies data source (legacy layer, unused)
let privateAgenciesDataSource = null;
// Cache of loaded private agencies data sources by state FIPS
const privateAgenciesDataSourceCache = {};
// Global variable for private agencies assets (loaded from domain-assets.json)
let privateAgencyAssets = {};
// Global variable for Material Assistance data source (legacy layer, unused)
let closetsDataSource = null;
// Global variable for Wraparound Services data source (church ministries, respite, mentoring)
let wraparoundsDataSource = null;
// Global variable for Applied Research data source (research centers, data archives)
let appliedResearchDataSource = null;
// Global variable for Appellate Courts data source (supreme + intermediate appellate)
let appellateCourtsDataSource = null;
// Global variable for Court Improvement data source (CIP + Councils of Juvenile/Family Court Judges)
let courtImprovementDataSource = null;
// Global variable for marker style configuration (loaded from marker-styles.json)
let markerStyles = null;
// Global variable for Judicial (juvenile court) assets (loaded from domain-assets.json 'judicial' key)
let juvenileCourtAssets = {};
// Cache of loaded wraparound data sources by state FIPS
const wraparoundsDataSourceCache = {};
// Global variable for wraparound assets (loaded from domain-assets.json)
let wraparoundAssets = {};
// Track currently hovered entity for label display
let hoveredEntity = null;

// ===================================
// CONUS (Continental US) View Constants
// DISABLED - letting native zoomTo() handle camera positioning
// ===================================
// const CONUS_VIEW = {
//     destination: Cesium.Cartesian3.fromDegrees(-98.98, 39.40, 8145407),
//     orientation: {
//         heading: Cesium.Math.toRadians(0),
//         pitch: Cesium.Math.toRadians(-35),
//         roll: 0
//     }
// };

// Continental US bounding rectangle (excludes Alaska, Hawaii, territories)
const CONUS_BOUNDS = Cesium.Rectangle.fromDegrees(-124.7, 24.5, -66.9, 49.4);

// Full US bounds including Alaska, Hawaii, Puerto Rico (for camera restriction only)
// Note: Imagery providers load tiles globally (paid Stadia tier) - bounds only constrain camera
const US_BOUNDS = Cesium.Rectangle.fromDegrees(-180, 17, -65, 72);

// ===================================
// FLAG COLOR PALETTE
// US flag-inspired: Old Glory Blue (bolder), Old Glory Red (bolder), light gray
// ===================================
const FLAG_COLORS = {
    primary: '#002868',         // Old Glory Blue (Pantone 282 C)
    primaryLight: '#1A4A8C',
    primaryLighter: '#6080B5',
    primaryDarker: '#001E50',
    primaryDarkest: '#00112E',
    neutral: '#D5D8DC',         // Light gray (replaces former gold accent)
    neutralLight: '#ECEFF1',
    neutralDark: '#9DA0A8',
    accent: '#CE1126',          // Old Glory Red (Pantone 193 C)
    accentLight: '#E03E4D',
    accentLighter: '#E88090'
};

// ===================================
// HIGHLIGHT CONFIGURATION
// Globe at normal brightness, polygons highlighted with colored outlines (no fill)
// Different colors per geographic level: national (navy), state (red), county (gray)
// ===================================
const HIGHLIGHT_CONFIG = {
    globeBrightness: 1.15,     // Normal brightness (restored)
    globeSaturation: 0.9,      // Normal saturation (restored)
    polygonFillAlpha: 0.18,    // 18% opacity (82% transparent) for light fills
    polygonStrokeWidth: 3.2,   // Default outline width for state/county (reduced 20%)
    nationalStrokeWidth: 1.6,  // Thinner outline for CONUS level (reduced 20%)
    // Level-specific outline colors (focus-inversion model):
    //   nationalColor: CONUS/Non-CONUS borders; ALSO the parent state border in COUNTY view
    //   stateColor:    STATE view  -> state border + county grid
    //                  COUNTY view -> selected county (the FOCUS)
    //   countyColor:   COUNTY view -> sibling county outlines + state fill (CONTEXT, receded)
    nationalColor: '#71757C', // slate-400 — parent/context borders (VV-ICD-001)
    stateColor:    '#FFB000', // amber phosphor — the SELECTED region ("amber is signal")
    countyColor:   '#4D5158', // slate-500 — sibling regions, receded
    // Level-specific light fill colors (82% transparent):
    //   stateFillColor:  STATE view fill / selected-county fill in COUNTY view
    //   countyFillColor: state polygon fill in COUNTY view (context gray)
    // Fills use the same saturated hue as the outlines so the wash is clearly
    // identifiable (pale variants washed out to invisible pastels at the same alpha)
    nationalFillColor: '#002868', // Saturated navy - CONUS / Non-CONUS
    stateFillColor:    '#CE1126', // Saturated red - state fill / selected county fill
    countyFillColor:   '#D5D8DC', // Saturated gray - state fill when a county is selected (context)
    // Zoom-based opacity settings
    conusPolylineMinOpacity: 0.6,  // CONUS polylines never below 60%
    conusFillBoost: 0.20,          // +20% fill opacity at CONUS level
    stateFillBoost: 0.20           // +20% fill opacity for state view
};

// ===================================
// STATE CAMERA OVERRIDES
// Predefined camera positions for states with geographic quirks
// Alaska crosses the antimeridian (180°), Hawaii is far from CONUS
// ===================================
const STATE_CAMERA_OVERRIDES = {
    '02': { lon: -153.5, lat: 64.3, altitude: 3000000, name: 'Alaska' },
    '15': { lon: -157.8, lat: 20.5, altitude: 1200000, name: 'Hawaii' }  // 1200km to show all islands (Big Island to Kauai)
};

// Wait for DOM to be ready before creating viewer
document.addEventListener('DOMContentLoaded', function() {
    // ===================================
    // IMAGERY PROVIDERS
    // Base layer configuration
    // ===================================

    // ===================================
    // IMAGERY LAYER STYLE SETTINGS
    // Adjust brightness, contrast, saturation for seamless look
    // ===================================
    const IMAGERY_SETTINGS = {
        smooth: {
            brightness: HIGHLIGHT_CONFIG.globeBrightness,  // Normal brightness (1.15)
            contrast: 1.05,
            saturation: HIGHLIGHT_CONFIG.globeSaturation,  // Normal saturation (0.9)
            gamma: 1.0,
            hue: 0.0
        },
        dark: {
            brightness: 1.45,     // Lifted hard — Alidade Dark was near-black at globe scale
            contrast: 1.0,
            saturation: 0.85,     // Slightly muted colors
            gamma: 0.85,          // Opens the shadows without washing highlights
            hue: 0.0
        }
    };

    // Track current theme state. VegaVault is dark-first (VV-ICD-001): the map is
    // Stadia Alidade Smooth Dark by default; light remains in the layer picker.
    let currentMapTheme = 'dark';

    // Create Stadia Alidade Smooth as primary base layer (light mode)
    // Loads tiles worldwide (no geographic restriction)
    const stadiaAlidadeSmoothViewModel = new Cesium.ProviderViewModel({
        name: 'Stadia Alidade Smooth',
        iconUrl: Cesium.buildModuleUrl('Widgets/Images/ImageryProviders/openStreetMap.png'),
        tooltip: 'Stadia Alidade Smooth - clean detailed style',
        creationFunction: function() {
            return new Cesium.UrlTemplateImageryProvider({
                url: `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png`,
                credit: new Cesium.Credit('Map tiles by Stadia Maps. Data by OpenStreetMap, under ODbL.'),
                maximumLevel: 20
            });
        }
    });

    // Create Stadia Alidade Smooth Dark for dark mode
    // Loads tiles globally (camera restrictions prevent viewing outside US)
    const stadiaAlidadeDarkViewModel = new Cesium.ProviderViewModel({
        name: 'Stadia Alidade Dark',
        iconUrl: Cesium.buildModuleUrl('Widgets/Images/ImageryProviders/openStreetMap.png'),
        tooltip: 'Stadia Alidade Smooth Dark - dark theme style',
        creationFunction: function() {
            return new Cesium.UrlTemplateImageryProvider({
                url: `https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}.png`,
                credit: new Cesium.Credit('Map tiles by Stadia Maps. Data by OpenStreetMap, under ODbL.'),
                maximumLevel: 20
            });
        }
    });

    // Get other default providers and add Stadia providers at the start.
    // DARK FIRST — Alidade Smooth Dark is the VegaVault base map (VV-ICD-001).
    const defaultImageryViewModels = Cesium.createDefaultImageryProviderViewModels();
    const imageryViewModels = [stadiaAlidadeDarkViewModel, stadiaAlidadeSmoothViewModel, ...defaultImageryViewModels];

    // TERRAIN DISABLED - Using ellipsoid-only rendering
    // const allTerrainViewModels = Cesium.createDefaultTerrainProviderViewModels();
// ===================================
// VIEWER INITIALIZATION
// ===================================
window.viewer = new Cesium.Viewer('cesiumContainer', {
    // Widget controls
    animation: false,
    baseLayerPicker: true,
    // Cesium's built-in fullscreen button is disabled — fullscreen is now
    // driven by the wiki topbar's fullscreen button (postMessage ->
    // toggle-fullscreen, handled below on document.documentElement).
    fullscreenButton: false,
    fullscreenElement: document.documentElement,
    vrButton: false,
    geocoder: false,
    homeButton: false,
    infoBox: false,
    sceneModePicker: false,
    selectionIndicator: false,
    timeline: false,
    navigationHelpButton: false,
    navigationInstructionsInitiallyVisible: true,

    // Suppress Cesium's "Rendering has stopped" modal. A throw inside the
    // Clock.tick -> DataSourceDisplay.update path (e.g. dh.updateShows hitting a
    // stale polyline slot) propagates outside Scene.render's try/catch, so
    // scene.rethrowRenderErrors below cannot intercept it. Without this flag the
    // crash pops a blocking red modal that requires a full page reload.
    showRenderLoopErrors: false,

    // Scene configuration
    scene3DOnly: false,
    shouldAnimate: false,

    // Performance settings (optimized for premium feel)
    requestRenderMode: false,
    maximumRenderTimeChange: 0.0,

    // Visual settings
    shadows: false,
    terrainShadows: Cesium.ShadowMode.RECEIVE_ONLY,
    orderIndependentTranslucency: true,

    // Data management
    automaticallyTrackDataSourceClocks: true,

    // Base layer configuration - Stadia Alidade Smooth DARK selected by default
    imageryProviderViewModels: imageryViewModels,
    selectedImageryProviderViewModel: imageryViewModels[0],  // Alidade Smooth Dark is first

    // TERRAIN DISABLED - Using ellipsoid-only rendering
    // terrainProviderViewModels: allTerrainViewModels,

    // WebGL context options
    contextOptions: {
        webgl: {
            antialias: true,
            powerPreference: "default"
        }
    }
});

// Render at NATIVE device resolution. Cesium's default
// (useBrowserRecommendedResolution: true) renders at CSS pixels — on a DPR-3
// phone that is one ninth of the panel's physical pixels, and the globe read
// as soft/smeared next to the pin-sharp DOM around it (measured on-device:
// canvas backing 360×217 for a 1080×651 strip). Capped at 2× above DPR 2:
// 2×→3× costs 2.25× the fragment work for detail this imagery cannot return,
// and the base map tiles top out well below 3× anyway.
viewer.useBrowserRecommendedResolution = false;
if (window.devicePixelRatio > 2) {
    viewer.resolutionScale = 2 / window.devicePixelRatio;
}

// Don't let a single bad render tick halt the globe permanently. Without this,
// a Cesium-internal error inside DataSourceDisplay.update (e.g. dh.updateShows
// hitting a stale entity slot) raises a modal and stops the requestAnimationFrame
// loop until full page reload. Defense-in-depth alongside the entity-lifecycle
// fixes in handleCONUSNavigation / switchCesiumStateAsset.
viewer.scene.rethrowRenderErrors = false;
viewer.scene.renderError.addEventListener(function (_scene, error) {
    console.error('[Cesium render error]', error && error.stack ? error.stack : error);
});

// ===================================
// TERRACORPUS GLOBE STACK
// Real terrain over the matte Stadia base map.
//   Cesium World Terrain  (ion asset 1) -> real 3D relief
// Best-effort: on failure we log and keep the token-free base layer configured
// above, so the globe still renders on low-end/offline clients.
//
// 3D BUILDINGS ARE OFF (decision 2026-07-17). Cesium OSM Buildings (ion asset
// 96188) grows its tile TREE unboundedly on fly-overs — content-cache eviction
// never frees the Cesium3DTile metadata, ~200-320 MB of JS heap retained per
// continental nav (forced-GC nav storms via CDP; see docs/CHANGELOG.md
// 2026-07-16 "THE RETENTION FIX"). A prior height-gated lifecycle bounded it;
// the buildings are now removed entirely. DO NOT re-add a bare
// createOsmBuildingsAsync() — it reintroduces the leak.
// ===================================
(function initUapAtlasGlobe() {
    Cesium.createWorldTerrainAsync()
        .then(function (terrain) {
            viewer.terrainProvider = terrain;
            console.log('[VegaVault] World Terrain enabled');
        })
        .catch(function (e) {
            console.warn('[VegaVault] World Terrain unavailable, staying on ellipsoid:', e);
        });

    // VV-ICD-001: NO satellite overlay. The base map IS Stadia Alidade Smooth Dark —
    // the flat, matte cartography the interface language is built around. The old
    // Sentinel-2/Bing aerial stack was removed with the dark-theme adoption; the
    // layer picker still offers alternatives for anyone who wants imagery.
})();

// ===================================
// UAP ATLAS — MULTI-SOURCE RECORDS ENGINE
//
// One layer per record source, keyed by gislink prefix:
//   WGV  war.gov/PURSUE (222)     — eager, labelled, coloured by uap-domain
//   BB   Blue Book unknowns (553) — lazy, clustered, CRT green
//   GEI  GEIPAN/CNES (1,120)      — lazy, clustered, African-Violet mauve
// (Hatch *U* REMOVED 2026-07-14. GEIPAN was hidden 2026-07-14 and RESTORED
//  2026-07-15 — the hide was withdrawn; facts-only card discipline unchanged.
//  2026-07-15: GEIPAN scoped to classes C+D only — record-scope standing
//  policy, see dataSets/SOURCES.md.)
//
// Lazy layers load on first use (pill click or gislink navigation). Clustering
// is Cesium's EntityCluster. showUapScene(gislink) is async: it ensures the
// layer, then flies to and highlights the pin; offworld/unlocated records
// return false (their wiki card still opens).
// ===================================
// NO LONGER TINTS RECORD MARKERS (2026-07-21). war.gov was the only layer keyed
// on domain, and marker colour now means REPORTING NATION (vvReporterColor).
// Kept as the canonical domain palette: space.js still draws offworld records in
// the space/lunar hues below, and the card/legend copy refers to these.
const UAP_DOMAIN_COLORS = {
    air:   '#FFB000',  // amber phosphor — the hero hue (war.gov is the live layer)
    sea:   '#99CCFF',  // Anakiwa ice (VV-ICD-001 info hue)
    space: '#9C9CFF',  // Blue-Bell periwinkle (orbital)
    lunar: '#C7BFA9',  // putty (lunar — physical/hardware note)
};

// ---- Lucide marker icons (2026-07-16) -------------------------------------
// Markers are BILLBOARDS built from inline Lucide SVG bodies (paths verbatim
// from lucide.dev), not fetched files - nothing to add to the deploy manifest.
// stroke="white" (not currentColor): Cesium tints billboards multiplicatively
// via billboard.color, so white strokes take the per-source/per-domain hue.
// Icon semantics:
//   locate-fixed  EVERY on-Earth record, at any precision (2026-07-21)
//   locate-off    RETIRED as a record glyph — see vvIconFor. Kept in the table
//                 because the art is referenced by the legend and may return.
//   crosshair     offworld lunar records (space.js)
//   capsule       offworld orbital records - the point tracking the orbit line
//                 (every orbital record today is a capsule-era crewed mission:
//                 Mercury/Gemini/Skylab; custom glyph in the Lucide idiom)
//   satellite     UNUSED on the globe since D-053 — every orbit track wears the
//                 capsule. Kept because the art is referenced by the legend.
//   moon          the lunar destination marker off to the side of Earth; the
//                 globe's clickable route to the lunar views (space.js)
//   landmark      institutions: government programs (instType gov|governance)
//   satellite-dish institutions: SETI/radio arrays (instType seti)
//   telescope     institutions: observatories (custom dome base, not the lucide
//                 A-frame legs, so it reads as an observatory building)
//   university    institutions: academic/research/civilian
const VV_LUCIDE = {
    'locate-fixed': '<line x1="2" x2="5" y1="12" y2="12"/><line x1="19" x2="22" y1="12" y2="12"/><line x1="12" x2="12" y1="2" y2="5"/><line x1="12" x2="12" y1="19" y2="22"/><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/>',
    'locate-off': '<path d="M12 19v3"/><path d="M12 2v3"/><path d="M18.89 13.24a7 7 0 0 0-8.13-8.13"/><path d="M19 12h3"/><path d="M2 12h3"/><path d="m2 2 20 20"/><path d="M7.05 7.05a7 7 0 0 0 9.9 9.9"/>',
    'crosshair': '<circle cx="12" cy="12" r="10"/><line x1="22" x2="18" y1="12" y2="12"/><line x1="6" x2="2" y1="12" y2="12"/><line x1="12" x2="12" y1="6" y2="2"/><line x1="12" x2="12" y1="22" y2="18"/>',
    'satellite': '<path d="m13.5 6.5-3.148-3.148a1.205 1.205 0 0 0-1.704 0L6.352 5.648a1.205 1.205 0 0 0 0 1.704L9.5 10.5"/><path d="M16.5 7.5 19 5"/><path d="m17.5 10.5 3.148 3.148a1.205 1.205 0 0 1 0 1.704l-2.296 2.296a1.205 1.205 0 0 1-1.704 0L13.5 14.5"/><path d="M9 21a6 6 0 0 0-6-6"/><path d="M9.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l4.296-4.296a1.205 1.205 0 0 0 0-1.704l-2.296-2.296a1.205 1.205 0 0 0-1.704 0z"/>',
    // reentry capsule: blunt cone + hatch window + base line + heat-shield arc
    'capsule': '<path d="M8 15 9.3 6a3.9 3.9 0 0 1 5.4 0L16 15"/><path d="M7 15h10"/><path d="M8.6 18a5.5 5.5 0 0 0 6.8 0"/><circle cx="12" cy="10.5" r="1.7"/>',
    // lucide moon — the globe's route to the lunar views. Larger than the record
    // glyphs on purpose: it is a destination, not a datum.
    'moon': '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    'satellite-dish': '<path d="M4 10a7.31 7.31 0 0 0 10 10Z"/><path d="m9 15 3-3"/><path d="M17 13a6 6 0 0 0-6-6"/><path d="M21 13A10 10 0 0 0 11 3"/>',
    'landmark': '<path d="M10 18v-7"/><path d="M11.119 2.205a2 2 0 0 1 1.762 0l7.84 3.846A.5.5 0 0 1 20.5 7h-17a.5.5 0 0 1-.22-.949z"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="M3 22h18"/><path d="M6 18v-7"/>',
    'university': '<path d="M14 21v-3a2 2 0 0 0-4 0v3"/><path d="M18 12h.01"/><path d="M18 16h.01"/><path d="M22 7a1 1 0 0 0-1-1h-2a2 2 0 0 1-1.143-.359L13.143 2.36a2 2 0 0 0-2.286-.001L6.143 5.64A2 2 0 0 1 5 6H3a1 1 0 0 0-1 1v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2z"/><path d="M6 12h.01"/><path d="M6 16h.01"/><circle cx="12" cy="10" r="2"/>',
    // lucide folder — the cluster blob (2026-07-21). Clusters used to be coloured
    // circles; a folder says "these are FILES, grouped" and matches the source
    // folders already on the globe. The count rides as a label on top of it.
    'folder': '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
    // lucide telescope with the A-frame legs replaced by a dome + ground line
    'telescope':'<path d="m10.065 12.493-6.18 1.318a.934.934 0 0 1-1.108-.702l-.537-2.15a1.07 1.07 0 0 1 .691-1.265l13.504-4.44"/><path d="m13.56 11.747 4.332-.924"/><path d="M16.485 5.94a2 2 0 0 1 1.455-2.425l1.09-.272a1 1 0 0 1 1.212.727l1.515 6.06a1 1 0 0 1-.727 1.213l-1.09.272a2 2 0 0 1-2.425-1.455z"/><path d="m6.158 8.633 1.114 4.456"/><path d="M5.5 21a6.5 6.5 0 0 1 13 0"/><path d="M3 21h18"/><circle cx="12" cy="13" r="2"/>',
};
const vvIconCache = {};
function vvIconDataUrl(name, glow) {
    const key = name + (glow ? '+glow' : '');
    if (!vvIconCache[key]) {
        const body = VV_LUCIDE[name] || VV_LUCIDE['locate-fixed'];
        // Padded viewBox so the baked glow never clips; 56px texture stays
        // crisp at the selected scale (1.8 × 22px ≈ 40px on screen).
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="56" height="56" viewBox="-5 -5 34 34"' +
            ' fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
            (glow
                ? '<defs><filter id="g" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.4"/></filter></defs>' +
                  '<g filter="url(#g)" opacity="0.9" stroke-width="3.6">' + body + '</g>'
                : '') +
            body + '</svg>';
        vvIconCache[key] = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    return vvIconCache[key];
}
window.vvIconDataUrl = vvIconDataUrl;   // space.js reuses it for orbit/moon markers

/** Marker icon for one geojson feature's properties, per the semantics above. */
function vvIconFor(prefix, props) {
    if (prefix === 'INST') {
        const t = props.instType;
        if (t === 'gov' || t === 'governance') return { name: 'landmark', glow: false };
        if (t === 'seti') return { name: 'satellite-dish', glow: false };
        if (t === 'observatory') return { name: 'telescope', glow: false };
        return { name: 'university', glow: false };
    }
    // ONE record glyph, whatever the location precision (Troy, 2026-07-21:
    // "markers should be the same regardless if the location is known or not,
    // with the exceptions for offworld"). This retires the locate-off/glow
    // variant that marked centroid-pinned records.
    //
    // THE HONESTY IS NOT LOST, IT MOVED — read this before restoring the glyph.
    // D-001 needs a region/country-precision pin to not read as a point fact. It
    // now says so with MOTION and GEOMETRY instead of a second icon: the pin
    // visibly wanders its whole polygon (vvMarkerMotion.startWander) while that
    // polygon is drawn as an OUTLINE WITH NO FILL and the camera frames the whole
    // of it (vvShowRecordRegion). A roaming pin inside a drawn boundary states
    // "somewhere in here" more plainly than a different glyph did, and the card's
    // Location row still says it in words (D-023). Two glyphs plus the wander was
    // saying it twice, and the second glyph made an unlocated record look like a
    // different KIND of record rather than the same record known less precisely.
    // Offworld keeps its own glyphs (crosshair / capsule) over in space.js.
    return { name: 'locate-fixed', glow: false };
}

// ---- Reporting nation → marker hue (Troy, 2026-07-21) ---------------------
// Marker colour now answers "WHO REPORTED THIS", not "what domain was it".
// That is the globe half of the axis split in D-047: position is where the
// incident happened, colour is who filed it. Selecting a nation's agency shows
// every marker in that hue, wherever on Earth the incidents actually were.
//
// war-gov and blue-book share the amber because they are ONE source — the US
// Department of War (D-022) — and this consequently RETIRES war.gov's
// per-domain tinting (air/sea/space/lunar). That was the only layer coloured by
// a record field rather than by provenance, so it was the only layer whose
// colour meant something different from every other layer's. The domain is
// still on the card; it is no longer a hue on the map.
// Two-colour scheme (Troy, 2026-07-25 — simplifies away the per-nation
// VV_REPORTER_COLORS of D-047): every national RECORD MARKER reads amber, every
// FOLDER/CLUSTER reads cyan. Institutions keep their own hue. Position still says
// where it happened; the who-filed-it colour axis is retired.
const MARKER_AMBER = '#FFB000';
const FOLDER_CYAN = '#99CCFF';
// Which sources are national record layers (vs institutions, which keep cfg.color).
const VV_SOURCE_REPORTER = {
    'war-gov': 'US', 'blue-book': 'US', 'geipan': 'FR', 'canada-lac': 'CA',
    'italy-am': 'IT', 'uk-tna': 'GB', 'chile-sefaa': 'CL',
};
/** Marker hue: amber for any national record layer; institutions keep their own. */
function vvReporterColor(cfg) {
    return VV_SOURCE_REPORTER[cfg && cfg.source] ? MARKER_AMBER : ((cfg && cfg.color) || '#C7BFA9');
}
// Layer colors per VV-ICD-001 §08 legend: war.gov=amber (the live/hero layer),
// archive/resolved=CRT green, GEIPAN=African-Violet mauve, big civilian set=
// Blue-Bell (secondary layers), institutions=putty (physical hardware).
// Boot origin + attract-mode grace window. The window only has to outlast the
// wiki's boot Catalog card announcing GEO-WORLD (observed within ~1-3s of load);
// 8s is generous without letting a permanent exemption back in.
const VV_BOOT_T0 = performance.now();
const VV_ATTRACT_GRACE_MS = 8000;

const UAP_LAYERS = {
    // `color` is now a FALLBACK only — the live hue comes from vvReporterColor(),
    // keyed on `source` → reporting nation (2026-07-21). WGV lost `colorBy:
    // 'domain'` with that change; it and BB are both US and now share amber.
    // Every record layer clusters now: clustering is how a reporting nation's
    // markers stay readable when its agency card reveals all of them at once.
    WGV:  { source: 'war-gov', geojson: 'data/uap-wargov.geojson',   name: 'uap-wargov',   eager: true,  cluster: true,  labels: true,  color: '#FFB000' },
    BB:   { source: 'blue-book', geojson: 'data/uap-bluebook.geojson',  name: 'uap-bluebook',  eager: false, cluster: true,  labels: false, color: '#78C39A' },
    GEI:  { source: 'geipan', geojson: 'data/uap-geipan.geojson',    name: 'uap-geipan',    eager: false, cluster: true,  labels: false, color: '#CC99CC' },
    CAN:  { source: 'canada-lac', geojson: 'data/uap-canada.geojson',    name: 'uap-canada',    eager: false, cluster: true,  labels: false, color: '#99CCFF' },
    ITA:  { source: 'italy-am', geojson: 'data/uap-italy.geojson',     name: 'uap-italy',     eager: false, cluster: true,  labels: false, color: '#9C9CFF' },
    UK:   { source: 'uk-tna', geojson: 'data/uap-uk.geojson',        name: 'uap-uk',        eager: false, cluster: true,  labels: true,  color: '#E86A5C' },
    CL:   { source: 'chile-sefaa', geojson: 'data/uap-chile.geojson',     name: 'uap-chile',     eager: false, cluster: true,  labels: false, color: '#F2C14E' },
    // D1 (2026-07-18): institutions are NO LONGER the boot marker layer. All 132
    // drew at once and 54 of them (gov + governance) had far=0, i.e. no distance
    // gate at all, so they rendered at every altitude — the single densest thing
    // in the opening frame. They now follow the one-pin model like every other
    // layer; the count reaches the boot view as a HUD chip instead, and the five
    // source folders already carry the institutions that ARE record sources.
    // (Supersedes D-026.2's "institutions are the boot marker layer".)
    INST: { geojson: 'data/institutions.geojson',  name: 'institutions',  eager: true,  cluster: false, labels: true,  color: '#C7BFA9' },
};
const UAP_PIN_SIZE = 9;
const UAP_PIN_SIZE_SELECTED = 16;

// THE CAMERA LOOKS STRAIGHT DOWN (Troy, 2026-07-21: "camera should stay at 90
// degrees above globe or moon for all scenes and flytos"). One constant instead
// of a dozen scattered pitch literals (-45 in four near-identical marker blocks,
// -60 on the record scene, -55, -35, -15 …), which is the simplification he
// expected: there is now exactly one place to change the framing.
//
// SCOPE: Earth and the lunar SURFACE. The Earth-ORBIT view in space.js is
// deliberately oblique inside an inertial (ICRF) frame lock so the reader watches
// the ellipse turn — straight down flattens it into a meaningless loop — and is
// left alone pending Troy's call. See D-047's open note before "fixing" it.
const VV_NADIR = Cesium.Math.toRadians(-90);
const uapLayerPromises = {};   // prefix -> Promise<DataSource|null>
const uapLayerDs = {};         // prefix -> resolved DataSource (synchronous reveal sweeps)
let uapSelectedEntity = null;

function uapPrefixOf(gislink) {
    const m = /^([A-Z]+)-\d+$/.exec(gislink || '');
    return m && UAP_LAYERS[m[1]] ? m[1] : null;
}

// A CLUSTER IS A FOLDER WITH A COUNT (Troy, 2026-07-21) — it was a coloured
// circle with a count. The circle read as a data-viz bubble; a folder says
// "these are FILES, grouped", which is what the app is, and it matches the
// source folders already standing on the globe. The blob keeps its layer's
// REPORTING-NATION hue (vvReporterColor), so a cluster tells you who filed the
// records in it while its position tells you where they happened.
function styleUapCluster(cfg, ds) {
    ds.clustering.enabled = true;
    ds.clustering.pixelRange = 42;
    ds.clustering.minimumClusterSize = 6;
    const color = Cesium.Color.fromCssColorString(FOLDER_CYAN);   // all clusters cyan (2026-07-25)
    const folder = vvIconDataUrl('folder', false);
    ds.clustering.clusterEvent.addEventListener(function (entities, cluster) {
        // Size steps with the count so a big pile reads bigger, but is capped —
        // an uncapped sqrt made continental clusters swallow their neighbours.
        const px = Math.min(46, 26 + Math.round(Math.sqrt(entities.length) * 2));
        cluster.point.show = false;          // the circle is retired
        cluster.billboard.show = true;
        cluster.billboard.image = folder;
        cluster.billboard.color = color;
        cluster.billboard.width = px;
        cluster.billboard.height = px;
        cluster.billboard.verticalOrigin = Cesium.VerticalOrigin.CENTER;
        cluster.billboard.horizontalOrigin = Cesium.HorizontalOrigin.CENTER;
        cluster.billboard.disableDepthTestDistance = 0;
        cluster.label.show = true;
        cluster.label.text = String(entities.length);
        cluster.label.font = '700 11px "IBM Plex Mono", monospace';
        cluster.label.fillColor = Cesium.Color.WHITE;
        cluster.label.outlineColor = Cesium.Color.fromCssColorString('#201C14');
        cluster.label.outlineWidth = 3;
        cluster.label.style = Cesium.LabelStyle.FILL_AND_OUTLINE;
        cluster.label.verticalOrigin = Cesium.VerticalOrigin.CENTER;
        cluster.label.horizontalOrigin = Cesium.HorizontalOrigin.CENTER;
        // Nudged onto the folder's body, below the tab.
        cluster.label.pixelOffset = new Cesium.Cartesian2(0, Math.round(px * 0.09));
        cluster.label.disableDepthTestDistance = 0;   // depth-test: never draw through the globe
    });
}

/** Load a source layer once; returns its DataSource (or null on failure). */
function ensureUapLayer(prefix) {
    const cfg = UAP_LAYERS[prefix];
    if (!cfg) return Promise.resolve(null);
    if (!uapLayerPromises[prefix]) {
        uapLayerPromises[prefix] = (async () => {
            try {
                const ds = await Cesium.GeoJsonDataSource.load(cfg.geojson, { clampToGround: true });
                ds.name = cfg.name;
                const time = viewer.clock.currentTime;
                const instCellCounts = new Map();   // stacked-HQ ring spread (INST only)
                // ONE hue per layer: its REPORTING NATION's (2026-07-21). This used
                // to be a per-entity lookup so war.gov could tint by record domain —
                // the only layer whose colour meant something other than provenance.
                const css = vvReporterColor(cfg);
                for (const entity of ds.entities.values) {
                    const props = entity.properties ? entity.properties.getValue(time) : {};
                    // Lucide billboard markers (2026-07-16): icon by record
                    // precision / institution type, tinted with the layer hue.
                    const icon = vvIconFor(prefix, props);
                    entity._vvIcon = icon.name;
                    entity.point = undefined;
                    entity.billboard = new Cesium.BillboardGraphics({
                        image: vvIconDataUrl(icon.name, icon.glow),
                        width: 22, height: 22, scale: 1.0,
                        color: Cesium.Color.fromCssColorString(css),
                        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                        verticalOrigin: Cesium.VerticalOrigin.CENTER,
                        disableDepthTestDistance: 0,   // depth-test: far-side pins hide behind the globe
                    });
                    // Institutions declutter (2026-07-16): categories reveal by
                    // zoom tier - government programs carry the global view,
                    // arrays/observatories join at continental range, the
                    // academic/research/civilian long tail at regional range.
                    // Stacked HQs (the DC cluster) spread on a golden-angle
                    // screen-space ring so markers never sit on each other.
                    if (prefix === 'INST') {
                        const t = props.instType;
                        const far = (t === 'gov' || t === 'governance') ? 0
                            : (t === 'observatory' || t === 'seti') ? 1.4e7 : 6.0e6;
                        if (far) entity.billboard.distanceDisplayCondition = new Cesium.DistanceDisplayCondition(0.0, far);
                        const carto = Cesium.Cartographic.fromCartesian(entity.position.getValue(time));
                        const cellKey = Math.round(Cesium.Math.toDegrees(carto.latitude) / 0.4) + ':' + Math.round(Cesium.Math.toDegrees(carto.longitude) / 0.4);
                        const n = instCellCounts.get(cellKey) || 0;
                        instCellCounts.set(cellKey, n + 1);
                        if (n > 0) {
                            const ang = n * 2.39996;   // golden angle, radians
                            const rad = 20 + 7 * Math.floor(n / 6);
                            entity.billboard.pixelOffset = new Cesium.Cartesian2(Math.cos(ang) * rad, Math.sin(ang) * rad);
                            if (entity.label) entity.label.pixelOffset = new Cesium.Cartesian2(Math.cos(ang) * rad, Math.sin(ang) * rad - 12);
                        }
                    }
                    if (cfg.labels && props.name) {
                        entity.label = new Cesium.LabelGraphics({
                            text: String(props.name).slice(0, 48),
                            font: '500 11px "IBM Plex Mono", monospace',
                            fillColor: Cesium.Color.fromCssColorString('#E9EBEE'),
                            outlineColor: Cesium.Color.fromCssColorString('#1B1D21'),
                            outlineWidth: 3,
                            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
                            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                            pixelOffset: new Cesium.Cartesian2(0, -12),
                            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                            disableDepthTestDistance: 0,
                            // RECORD labels are selection-only (Troy, 2026-07-25:
                            // the case label was showing on the map before the
                            // target was clicked). They used to fade in at
                            // regional zoom, which put long archival file titles
                            // on the globe unbidden. The zero-width condition
                            // never matches at rest; showUapScene clears it for
                            // the one open record, which is the only time a case
                            // name belongs on the map. INSTITUTIONS keep the
                            // zoom-in behaviour — naming a facility you have
                            // flown to is the point of that layer.
                            distanceDisplayCondition: prefix === 'INST'
                                ? new Cesium.DistanceDisplayCondition(0.0, 2.0e6)
                                : new Cesium.DistanceDisplayCondition(0.0, 1.0),
                            translucencyByDistance: prefix === 'INST'
                                ? new Cesium.NearFarScalar(1.5e6, 1.0, 2.0e6, 0.0)
                                : undefined,
                        });
                    }
                    // fcATLAS model: every marker is born hidden. Exactly one pin —
                    // the record whose card is selected — is ever shown (showUapScene);
                    // navigating away hides it again (hideActiveUapMarker). Layers
                    // flagged alwaysVisible (institutions) opt out of the model.
                    entity._vvAlwaysVisible = !!cfg.alwaysVisible;
                    entity.show = !!cfg.alwaysVisible;
                }
                if (cfg.cluster) styleUapCluster(cfg, ds);
                await viewer.dataSources.add(ds);
                uapLayerDs[prefix] = ds;
                console.log(`[VegaVault] layer ${cfg.name}: ${ds.entities.values.length} pins`);
                return ds;
            } catch (e) {
                console.warn(`[VegaVault] layer ${cfg.name} failed:`, e);
                uapLayerPromises[prefix] = null;   // allow retry
                return null;
            }
        })();
    }
    return uapLayerPromises[prefix];
}

/**
 * Fly to and highlight one record's pin (loading its layer if needed).
 * @param {string} gislink e.g. WGV-0042 / BB-00012 / GEI-1893 / HAT-00317
 * @returns {Promise<boolean>} true if the record has a pin
 */
// LATEST NAVIGATION WINS — the fcATLAS serializeNavigation lesson, applied to
// record scenes (regions already had serializeRegion). showUapScene awaits a
// layer fetch mid-flight; without an epoch, two rapid record clicks resumed
// in the WRONG order (the slower layer hid the newer pin and flew to the old
// record), and a region nav could be trampled by a record scene resuming
// after its teardown. Every navigation engine bumps the shared epoch; every
// await inside a scene re-checks it before touching the camera or selection.
let vvSceneEpoch = 0;
function vvBumpSceneEpoch() { return ++vvSceneEpoch; }

async function showUapScene(gislink) {
    const prefix = uapPrefixOf(gislink);
    if (!prefix) return false;
    const myEpoch = vvBumpSceneEpoch();
    const epochStale = () => myEpoch !== vvSceneEpoch;
    const ds = await ensureUapLayer(prefix);
    if (!ds || epochStale()) return false;

    const time = viewer.clock.currentTime;
    let target = null;
    for (const entity of ds.entities.values) {
        const props = entity.properties.getValue(time);
        if (props.gislink === gislink) { target = entity; break; }
    }
    if (!target) {
        // Leaving a ground pin for an offworld/unlocated record: the old pin
        // must not linger on the globe, nor its solo region paint.
        hideActiveUapMarker();
        vvRestoreAmbientAfterSolo().catch(() => {});
        // Offworld records (orbital/lunar) have no ground pin by design. VVSpace
        // (space.js) gives them an HONEST destination instead: a real orbit line
        // or a fly-to toward the ephemeris Moon. Records with no offworld data
        // keep the card-only fallback — never fake coordinates.
        if (window.VVSpace && !epochStale()) {
            const handled = await window.VVSpace.showOffworldRecord(gislink);
            if (handled) {
                if (window.VVMarine && window.VVMarine.isActive()) window.VVMarine.clear();
                // An off-world record holds the floor like any other (Troy,
                // 2026-07-25: "all other records and folders on the globe do not
                // hide when an orbital record is open and it should"). This branch
                // had just called vvRestoreAmbientAfterSolo(), which puts every
                // marker and nation folder BACK — so the orbit drew over a full
                // globe. Solo with no target: nothing is exempt, and
                // hideActiveUapMarker's vvExitSoloMarker restores on the way out.
                vvEnterSoloMarker(null);
                return true;
            }
        }
        console.log(`[VegaVault] ${gislink} has no pin (offworld or unlocated) — card only`);
        return false;
    }
    if (epochStale()) return false;   // a newer navigation started during the layer await

    // Returning from an orbit/Moon view to a ground pin: restore the normal globe.
    if (window.VVSpace && window.VVSpace.isActive()) window.VVSpace.exitSpaceMode();

    // Sea records: the source gives a BASIN, not a position. Shade the named water
    // body so the coarse truth is visible instead of the centroid implying precision.
    // Any other record clears a previous shade.
    const seaProps = target.properties.getValue(viewer.clock.currentTime);
    if (window.VVMarine) {
        if (seaProps && seaProps.domain === 'sea') {
            window.VVMarine.showSeaRecord(
                Cesium.Math.toDegrees(Cesium.Cartographic.fromCartesian(target.position.getValue(viewer.clock.currentTime)).latitude),
                Cesium.Math.toDegrees(Cesium.Cartographic.fromCartesian(target.position.getValue(viewer.clock.currentTime)).longitude)
            );
        } else if (window.VVMarine.isActive()) {
            window.VVMarine.clear();
        }
    }

    hideActiveUapMarker();
    target.show = true;
    if (target.billboard) {
        target.billboard.scale = 1.8;
        // Zoom-tiered institutions must be visible while selected.
        target._vvBillDDC = target.billboard.distanceDisplayCondition;
        target.billboard.distanceDisplayCondition = undefined;
        // The opened target reads amber for EVERY nation (Troy, 2026-07-25): the
        // selected glyph highlights amber regardless of its per-nation layer hue,
        // so a Canada (cyan) target no longer reads cyan-on-cyan against the LED.
        // Unselected markers keep their reporting-nation hue; restored on deselect.
        target._vvBillColor = target.billboard.color;
        target.billboard.color = Cesium.Color.fromCssColorString('#FFB000');
    }
    else if (target.point) { target.point.pixelSize = UAP_PIN_SIZE_SELECTED; target.point.outlineWidth = 3; }
    // Selected markers always show their label, whatever the zoom gate says.
    if (target.label) {
        target._vvLabelDDC = target.label.distanceDisplayCondition;
        target._vvLabelTBD = target.label.translucencyByDistance;
        target.label.distanceDisplayCondition = undefined;
        target.label.translucencyByDistance = undefined;
    }
    uapSelectedEntity = target;
    // Everything else stands down while this record holds the floor
    // (solo-target mode — see vvEnterSoloMarker).
    vvEnterSoloMarker(target);

    // THE TARGET LED (Troy, 2026-07-23): a slow-pulsing point in the centre of
    // the open record's target glyph, breathing between the theme cyan and
    // purple. Position is a CallbackProperty over the TARGET's own position, so
    // it rides the wander/drift motion for free; colour and size run on
    // performance.now(), immune to viewer.clock (the D-050 lesson). Added here
    // and removed at the top of hideActiveUapMarker — the one add/remove pair
    // every selection path already funnels through. The id must NOT match
    // /^vv-(moon|orbit-)/: space.js's lunar sweep spares those, and a record
    // LED glowing over the Moon would be wrong.
    try {
        // Cyan⇄GREEN, 1.3s, 6→11px, with a translucent same-hue outline that
        // breathes alongside — the fuzz that a hard point can't give (Troy,
        // 2026-07-24: "bigger, brighter, fuzzy edges; flash faster and swap
        // the purple for a green"). The lunar target LED is this same entity,
        // so the coloration matches there by construction.
        const LED_CYAN = Cesium.Color.fromCssColorString('#99CCFF');
        const LED_GREEN = Cesium.Color.fromCssColorString('#7CE8A4');
        const LED_MS = 1300;
        viewer.entities.add({
            id: 'vv-target-led',
            position: new Cesium.CallbackProperty(function (t) {
                return target.position ? target.position.getValue(t) : undefined;
            }, false),
            point: {
                pixelSize: new Cesium.CallbackProperty(function () {
                    const ph = (performance.now() % LED_MS) / LED_MS;
                    return 6 + 5 * (0.5 - 0.5 * Math.cos(ph * 2 * Math.PI));
                }, false),
                color: new Cesium.CallbackProperty(function () {
                    const ph = (performance.now() % LED_MS) / LED_MS;
                    const k = 0.5 - 0.5 * Math.cos(ph * 2 * Math.PI);
                    return Cesium.Color.lerp(LED_CYAN, LED_GREEN, k, new Cesium.Color()).withAlpha(1.0);
                }, false),
                outlineColor: new Cesium.CallbackProperty(function () {
                    const ph = (performance.now() % LED_MS) / LED_MS;
                    const k = 0.5 - 0.5 * Math.cos(ph * 2 * Math.PI);
                    return Cesium.Color.lerp(LED_CYAN, LED_GREEN, k, new Cesium.Color()).withAlpha(0.28);
                }, false),
                outlineWidth: new Cesium.CallbackProperty(function () {
                    const ph = (performance.now() % LED_MS) / LED_MS;
                    return 5 + 3 * (0.5 - 0.5 * Math.cos(ph * 2 * Math.PI));
                }, false),
                // The LED sits ON the selected glyph — never behind the globe
                // while its record is the one thing being looked at.
                disableDepthTestDistance: Number.POSITIVE_INFINITY,
            },
        });
    } catch (e) { /* an LED is decoration; selection must not fail on it */ }

    // Centroid-pinned records (region/country precision) light up the polygon
    // they actually refer to; point-precision records restore the ambient world.
    const prec = seaProps && seaProps.geoPrecision;
    const nonSpecific = (prec === 'region' || prec === 'country');
    vvMarkerMotion.start(target, seaProps);

    const flyToPin = function () {
        // Both guards: a newer navigation epoch OR a newer selection means
        // this flight belongs to a scene the user has already left.
        if (epochStale() || uapSelectedEntity !== target) return;
        viewer.flyTo(target, {
            duration: 1.8,
            offset: new Cesium.HeadingPitchRange(0.0, VV_NADIR, 250000),
        });
    };

    if (nonSpecific) {
        // FRAME THE WHOLE POLYGON, NOT THE PIN (Troy, 2026-07-21: "the camera
        // follows the moving marker, zooming out to show the whole poly it is in").
        // A region-precision pin WANDERS its entire region (vvMarkerMotion
        // .startWander), so a 250km pin's-eye framing parked the camera somewhere
        // the marker was about to leave — the pin would drift out of shot. Framing
        // the region keeps it in view for its whole circuit and simultaneously
        // shows the area the record is actually attributable to, which IS the
        // claim. flyToRegionBounds uses a Rectangle destination, i.e. top-down.
        vvShowRecordRegion(seaProps, target).then(async function (solo) {
            const stale = function () { return epochStale() || uapSelectedEntity !== target; };
            if (stale()) return;
            const framed = solo && solo.code ? await flyToRegionBounds(solo.code, 2.0, stale) : false;
            if (framed || stale()) return;
            // No paintable region — the 82 combatant-command AOR records carry
            // neither regionCode nor isoCountry, so there is no outline to solo
            // and the old fallback was the 250km pin shot: the wandering marker
            // left frame before the flight even landed (Troy, 2026-07-23). Fly
            // a VIEW rectangle for the named command instead. These are camera
            // FRAMING boxes, not boundaries: nothing is painted, the record
            // stays icon-only, and no coordinate is asserted (invariant 1) —
            // the camera simply pulls back far enough that the region named on
            // the card, and the marker roaming it, are both in shot.
            // Post-await re-check (the same class of race the 'stale' comment
            // in flyToRegionBounds documents): a nav landing in the microtask
            // between the last check and this flight must still win.
            if (stale()) return;
            const aor = vvAorViewRect(seaProps && seaProps.locationName);
            if (aor) {
                viewer.camera.flyTo({ destination: aor, duration: 2.0 });
            } else {
                flyToPin();
            }
        }).catch(function (e) { console.warn('[VegaVault] region framing failed:', e); flyToPin(); });
    } else {
        vvRestoreAmbientAfterSolo().catch(() => {});
        flyToPin();
    }
    console.log(`[VegaVault] scene ${gislink}: pin shown + highlighted (${prefix})`);
    return true;
}

/** Hide + de-highlight the single active marker (fcATLAS hideActiveMarker). */
// ===================================
// PIN REVEAL (2026-07-18)
//
// The one-pin model shows exactly one record at a time — correct for a card
// view, but it means the corpus is invisible until you already know what you
// are looking for. Zooming into a country, or selecting it, now reveals ITS
// records; pulling back hides them again.
//
// Which layers to load comes from regions.json's own counts.bySource — the same
// file the D3 predicate reads — so nothing here is a hand-kept country→source
// table. Revealing is a billboard `show` flip, which is cheap and is already how
// the one-pin model works; it is NOT the ground geometry the retention fix
// governs, so this does not touch that constraint.
//
// GRAIN IS COUNTRY, deliberately: isoCountry is populated on every source, but
// regionCode is 100% null for canada-lac / italy-am / uk-tna / chile-sefaa
// (only geipan and blue-book carry it). A subregion selection therefore reveals
// its parent country rather than silently showing nothing for four sources.
// ===================================
// A SET since 2026-07-24 (Troy: "targets do not reliably appear across
// countries when zoomed in — like only one country's will appear at a
// time"): the free-zoom trigger now reveals every record-bearing country
// intersecting the VIEW, not just the one under the camera's centre point,
// so a border view (FR/DE, US/CA) shows both sides' records.
let vvRevealedSet = new Set();
let vvRevealSeq = 0;
// Whether the current reveal was requested by a REGION SELECTION rather than by
// free zooming. A selection owns its pins for as long as it is focused: fitting
// a large country (Canada, Russia) parks the camera ABOVE the zoom threshold, so
// a height-only rule would tear down the reveal the selection just made.
let vvRevealBySelection = false;

function vvClearRevealedPins() {
    if (!vvRevealedSet.size) return;
    // The folders come back when their countries' pins fold away (Troy,
    // 2026-07-24: "the big nation folder goes away when the nation is
    // opened" — and only while it is).
    for (const iso of vvRevealedSet) {
        try {
            const blob = viewer.entities.getById('vv-nation-' + iso);
            if (blob) blob.show = true;
        } catch (e) {}
    }
    vvRevealedSet = new Set();
    vvRevealBySelection = false;
    for (const prefix of Object.keys(UAP_LAYERS)) {
        const ds = uapLayerDs[prefix];
        if (!ds) continue;
        for (const e of ds.entities.values) {
            if (!e._vvRevealed) continue;
            e._vvRevealed = false;
            // Never yank the pin whose card is open.
            if (e !== uapSelectedEntity) e.show = !!e._vvAlwaysVisible;
        }
    }
    // The institutions index lifts INST zoom tiers while it holds the floor —
    // restore them whenever the reveal folds (same lifecycle as the pins).
    try { vvRestoreInstDDC(); } catch (e) {}
}

// isoOrList: one ISO2 string (selection path) or an array (viewport path).
async function vvRevealPinsFor(isoOrList, opts) {
    const isoSet = new Set((Array.isArray(isoOrList) ? isoOrList : [isoOrList]).filter(Boolean));
    if (isoSet.size === vvRevealedSet.size && [...isoSet].every(i => vvRevealedSet.has(i))) return;
    const myGen = ++vvRevealSeq;
    vvClearRevealedPins();
    // AFTER the clear, never before: vvClearRevealedPins() resets this flag, so
    // setting it first left the window between clear and load unprotected — a
    // moveEnd landing there saw bySelection=false and tore the reveal down.
    if (opts && opts.bySelection) vvRevealBySelection = true;
    if (!isoSet.size) return;
    let idx;
    try { idx = await getRegionsIndex(); } catch (e) { return; }
    if (myGen !== vvRevealSeq) return;
    const wantedSources = {};
    for (const iso of isoSet) {
        const bySource = idx[iso] && idx[iso].counts && idx[iso].counts.bySource;
        if (bySource) for (const s of Object.keys(bySource)) wantedSources[s] = true;
    }
    const prefixes = Object.keys(UAP_LAYERS)
        .filter(p => UAP_LAYERS[p].source && wantedSources[UAP_LAYERS[p].source]);
    if (!prefixes.length) return;
    const sources = await Promise.all(prefixes.map(ensureUapLayer));
    // A newer reveal (or a zoom-out) overtook us while the layers loaded.
    if (myGen !== vvRevealSeq) return;
    let shown = 0;
    for (const ds of sources) {
        if (!ds) continue;
        const time = viewer.clock.currentTime;
        for (const e of ds.entities.values) {
            const props = e.properties && e.properties.getValue(time);
            if (!props || !isoSet.has(props.isoCountry)) continue;
            e._vvRevealed = true;
            // While a record holds the floor (solo-target mode) the reveal
            // updates FLAGS only — the moveEnd sweep fires right after the
            // record's own flight lands and used to re-show 250 pins over
            // the solo. vvExitSoloMarker recomputes show from the flags.
            e.show = vvSoloMarkerOn ? (e === uapSelectedEntity) : true;
            shown++;
        }
    }
    vvRevealedSet = isoSet;
    // Every revealed nation's folder STANDS DOWN while its records are out
    // (Troy, 2026-07-24): fitting a large country parks the camera above the
    // folder's DistanceDisplayCondition near-bound, so without this the
    // 60px chip sat on top of the very pins it had just handed over to.
    for (const iso of isoSet) {
        try {
            const blob = viewer.entities.getById('vv-nation-' + iso);
            if (blob) blob.show = false;
        } catch (e) {}
    }
    console.log(`[VegaVault] revealed ${shown} pins for ${[...isoSet].join('+')} (${prefixes.join(',')})`);
}
window.vvRevealPinsFor = vvRevealPinsFor;
window.vvRevealProbe = { iso: () => (vvRevealedSet.size ? [...vvRevealedSet].sort().join('+') : null) };

// Which record-bearing countries intersect the current view? Bounds come from
// regions.json (the same index the nation folders draw from). Rectangle
// intersection is cheap for ~39 candidates; capped so a whole-hemisphere view
// cannot flip thousands of pins (the folders own that zoom range anyway).
async function vvIsosInView() {
    const rect = viewer.camera.computeViewRectangle(viewer.scene.globe.ellipsoid);
    if (!rect) return null;   // horizon/space in frame — caller falls back to the point resolve
    const idx = await getRegionsIndex();
    const hits = [];
    for (const code of Object.keys(idx)) {
        if (!/^[A-Z]{2}$/.test(code)) continue;
        const r = idx[code];
        if (!r || !r.bounds || !(r.counts && r.counts.total)) continue;
        const b = Cesium.Rectangle.fromDegrees(r.bounds[0], r.bounds[1], r.bounds[2], r.bounds[3]);
        if (Cesium.Rectangle.intersection(rect, b, new Cesium.Rectangle())) hits.push(code);
    }
    return hits.length <= 8 ? hits : null;   // too wide a view — not a reveal zoom
}
window.vvIsosInView = vvIsosInView;   // harness probe

// THE INSTITUTIONS SCENE (Troy, 2026-07-24: "when the card is opened all of
// the institution markers on the globe should appear, hiding other assets").
// Reveals every INST pin via the _vvRevealed flag — so the NEXT navigation
// folds them through the existing vvClearRevealedPins/solo machinery with no
// new teardown path — and stands down the nation folders + any record reveal
// while the index card holds the floor.
async function vvShowInstitutionsScene() {
    if (window.VVSpace && window.VVSpace.isActive()) window.VVSpace.exitSpaceMode();
    if (window.VVMarine && window.VVMarine.isActive()) window.VVMarine.clear();
    hideActiveUapMarker();
    vvClearRevealedPins();
    const ds = await ensureUapLayer('INST');
    if (!ds) return false;
    let shown = 0;
    for (const e of ds.entities.values) {
        e._vvRevealed = true;
        // Lift the per-type zoom tiers while the index is open — "all of the
        // institution markers" means all of them, at any camera height.
        if (e.billboard && e.billboard.distanceDisplayCondition) {
            e._vvInstDDC = e.billboard.distanceDisplayCondition;
            e.billboard.distanceDisplayCondition = undefined;
        }
        e.show = true;
        shown++;
    }
    viewer.entities.values.forEach(function (e) {
        if (String(e.id).indexOf('vv-nation-') === 0) e.show = false;
    });
    // Sentinel membership: vvClearRevealedPins() early-returns on an empty
    // set, and without this the 132 revealed pins were IMMORTAL — GEO-WORLD
    // could never fold them (measured). '__INST' matches no nation folder,
    // so the clear's blob-restore loop skips it harmlessly.
    vvRevealedSet = new Set(['__INST']);
    // ...and the scene OWNS its pins like a region selection does: its own
    // flyHome ends above the reveal altitude, and without this the zoom-out
    // sweep tore all 132 pins down two seconds after they appeared (measured
    // — masked in an earlier run by a dead render loop).
    vvRevealBySelection = true;
    await vvShowAmbientWorld();
    viewer.camera.flyHome(1.6);
    console.log('[VegaVault] institutions scene: ' + shown + ' pins out');
    return true;
}
// Fold the DDC lift when the reveal clears (vvClearRevealedPins resets show;
// the tier restore rides the same sweep via this hook).
function vvRestoreInstDDC() {
    const ds = uapLayerDs['INST'];
    if (!ds) return;
    for (const e of ds.entities.values) {
        if (e._vvInstDDC && e.billboard) {
            e.billboard.distanceDisplayCondition = e._vvInstDDC;
            delete e._vvInstDDC;
        }
    }
}

// Zoom trigger. moveEnd (not camera.changed, and not the dead postRender LOD
// listener at setupDomainZoomListener) because it fires ONCE when the user stops
// moving — a wheel-tick-rate trigger would thrash 2,338 show flips and could
// kick off a multi-megabyte source fetch on every notch.
const VV_REVEAL_HEIGHT = 2.6e6;   // ~ regional zoom; source folders vanish at 6.5e6
function vvInstallRevealOnZoom() {
    let timer = null;
    viewer.camera.moveEnd.addEventListener(function () {
        clearTimeout(timer);
        timer = setTimeout(function () {
            const h = viewer.camera.positionCartographic.height;
            // A selection's pins survive zooming out — only GEO-WORLD / an
            // off-world nav drops them. Without this, selecting a large country
            // revealed its records and then immediately hid them again.
            if (h > VV_REVEAL_HEIGHT && !vvRevealBySelection) { vvClearRevealedPins(); return; }
            if (vvFocusedCountry) { vvRevealPinsFor(vvFocusedCountry, { bySelection: true }).catch(() => {}); return; }
            if (h > VV_REVEAL_HEIGHT) return;
            // Free zoom: reveal EVERY record-bearing country in view, so a
            // border view shows both sides. Falls back to the single
            // point-resolve when the horizon is in frame.
            vvIsosInView().then(isos => {
                if (isos && isos.length) return vvRevealPinsFor(isos);
                const c = viewer.camera.positionCartographic;
                return vvResolveRegion(Cesium.Math.toDegrees(c.latitude), Cesium.Math.toDegrees(c.longitude))
                    .then(r => { if (r && r.iso) return vvRevealPinsFor(r.iso); });
            }).catch(e => console.warn('[VegaVault] reveal sweep failed:', e));
        }, 320);
    });
}

// SOLO-TARGET MODE (Troy, 2026-07-24: "hide everything but the one target
// when a record is selected"). While a record's card is open, every OTHER
// marker on the globe stands down — revealed country pins, always-visible
// institution pins, the nation folders — leaving the one target (plus its
// solo region outline, when the record wanders a region). Restoration is
// a RECOMPUTE, not a saved list: a pin's resting state is fully derived
// from _vvRevealed / _vvAlwaysVisible, so nothing needs remembering.
let vvSoloMarkerOn = false;
function vvEnterSoloMarker(target) {
    vvSoloMarkerOn = true;
    for (const prefix of Object.keys(UAP_LAYERS)) {
        const ds = uapLayerDs[prefix];
        if (!ds) continue;
        for (const e of ds.entities.values) {
            if (e !== target && e.show) e.show = false;
        }
    }
    viewer.entities.values.forEach(function (e) {
        const id = String(e.id);
        // Nation blobs AND the ocean folders stand down — both are aggregate
        // chips on the globe, and an open record holds the floor alone
        // (ocean folders added 2026-07-25).
        if (id.indexOf('vv-nation-') === 0 || id.indexOf('vv-ocean-') === 0) e.show = false;
    });
}
function vvExitSoloMarker() {
    if (!vvSoloMarkerOn) return;
    vvSoloMarkerOn = false;
    for (const prefix of Object.keys(UAP_LAYERS)) {
        const ds = uapLayerDs[prefix];
        if (!ds) continue;
        for (const e of ds.entities.values) {
            if (e === uapSelectedEntity) continue;
            e.show = !!(e._vvRevealed || e._vvAlwaysVisible);
        }
    }
    viewer.entities.values.forEach(function (e) {
        const id = String(e.id);
        if (id.indexOf('vv-ocean-') === 0) { e.show = true; return; }   // no reveal state to honour
        if (id.indexOf('vv-nation-') !== 0) return;
        // Revealed countries' own folders stay down (their pins are out).
        e.show = !vvRevealedSet.has(id.slice('vv-nation-'.length));
    });
}

function hideActiveUapMarker() {
    // The LED dies with the selection, unconditionally and FIRST — before the
    // early return can strand it (same reasoning as setEarthVisible in
    // exitSpaceMode: decoration must never outlive the state that justifies it).
    try { const led = viewer.entities.getById('vv-target-led'); if (led) viewer.entities.remove(led); } catch (e) {}
    // Solo mode ends with the selection — also unconditionally, same logic.
    try { vvExitSoloMarker(); } catch (e) {}
    if (!uapSelectedEntity) return;
    vvMarkerMotion.stop();
    if (uapSelectedEntity.billboard) {
        uapSelectedEntity.billboard.scale = 1.0;
        if ('_vvBillDDC' in uapSelectedEntity) uapSelectedEntity.billboard.distanceDisplayCondition = uapSelectedEntity._vvBillDDC;
        // Restore the per-nation layer hue the amber selection highlight overrode.
        if ('_vvBillColor' in uapSelectedEntity) { uapSelectedEntity.billboard.color = uapSelectedEntity._vvBillColor; delete uapSelectedEntity._vvBillColor; }
    }
    else if (uapSelectedEntity.point) {
        uapSelectedEntity.point.pixelSize = UAP_PIN_SIZE;
        uapSelectedEntity.point.outlineWidth = 1.5;
    }
    if (uapSelectedEntity.label && '_vvLabelDDC' in uapSelectedEntity) {
        uapSelectedEntity.label.distanceDisplayCondition = uapSelectedEntity._vvLabelDDC;
        uapSelectedEntity.label.translucencyByDistance = uapSelectedEntity._vvLabelTBD;
    }
    // Always-visible layers (institutions) stay on the globe when deselected;
    // record pins go back to hidden (one-pin model) — UNLESS a reveal is
    // currently holding this pin open, in which case deselecting must drop it
    // back to revealed, not to hidden.
    uapSelectedEntity.show = !!(uapSelectedEntity._vvAlwaysVisible || uapSelectedEntity._vvRevealed);
    uapSelectedEntity = null;
}

window.vvSoloProbe = { on: () => vvSoloMarkerOn };   // harnesses assert on this
window.showUapScene = showUapScene;
window.hideActiveUapMarker = hideActiveUapMarker;
window.clearUapScene = hideActiveUapMarker;   // legacy alias
window.ensureUapLayer = ensureUapLayer;

// ===================================
// VEGAVAULT — REGION ENGINE (GEO-*)
//
// Three boundary layers (world countries / US states / FR départements) drive
// ATLAS-style region navigation. Draped fills + fine polyline ring traces
// (polygon outlines are unsupported on terrain-clamped geometry — the ring
// trace is the same workaround the legacy FIPS engine uses). Focus-inversion:
// selected region THEME GREEN, siblings gray. Countries with a subregion
// layer (US/FR) show it while focused, so a click drills state/département —
// fcATLAS depth-follows-focus (vvFocusedCountry).
// Camera flies to precomputed display bounds from data/regions.json (never
// centroid-zoom; bounds are antimeridian-safe at build time).
// ===================================
const REGION_LAYERS = {
    WORLD: { geojson: 'data/boundaries/world-countries.geojson', codeProp: 'iso', codePrefix: 'GEO-' },
    US:    { geojson: 'data/boundaries/us-states.geojson',       codeProp: 'code', codePrefix: 'GEO-' },
    FR:    { geojson: 'data/boundaries/fr-departements.geojson', codeProp: 'code', codePrefix: 'GEO-' },
};
// Electric cyan, not the old CRT green (#78C39A, D4 2026-07-18). Green was
// doing three jobs at once — Blue Book pins (:403), the wiki card chrome
// (D-028.4) and the focused region — so "green" carried no single meaning.
// Cyan collides with nothing in the palette and reads cold against the amber
// air pins. Blue Book and the card chrome KEEP green; only map state moved.
const REGION_SELECTED = Cesium.Color.fromCssColorString('#5AC8E0');   // focused region
// TRUE NEUTRAL greys (2026-07-18). These were #D5D8DC / #94989F — both carried a
// cool cast (blue +7 and +11 over red) which, layered at low alpha over the dark
// basemap, made the region lighten/darken read as a navy tint rather than as
// plain dimming. Luminance is held (216 and 153) so the contrast bump D-026.1
// verified by screenshot still stands. Do not "harmonise" these back toward the
// basemap hue — neutral is the point.
const REGION_SIBLING = Cesium.Color.fromCssColorString('#D8D8D8');
const REGION_OUTLINE_SELECTED = Cesium.Color.fromCssColorString('#5AC8E0').withAlpha(0.9);
// 0.35/1.0px read as "nothing" over the dark basemap at country zoom (verified
// by screenshot 2026-07-16) - sibling outlines and fills got a contrast bump.
const REGION_OUTLINE_SIBLING = Cesium.Color.fromCssColorString('#999999').withAlpha(0.55);
// D3 (2026-07-18): a region with no records is not a destination. It keeps its
// geography — the outline stays legible so the world still reads as a map — but
// its fill recedes and it is NOT pickable. The map itself shows where the corpus
// ends, and there are no dead clicks. Before this, 136 of 175 countries painted
// full selection green, opened a card, and the camera silently never moved.
const REGION_EMPTY_FILL_ALPHA = 0.04;      // vs 0.16 for a record-bearing sibling
const REGION_EMPTY_OUTLINE_ALPHA = 0.38;   // vs 0.55 — recessive, still a map
const regionLayerPromises = {};
const regionLayerDs = {};      // resolved datasources, for synchronous name lookups
let regionsIndexPromise = null;

// Membership AND count: 39 of 175 countries have a regions.json key at all, and
// three SUBREGIONS (US-CT, US-PR, US-RI) carry a key plus full bounds while
// holding zero records. Keying on presence alone would leave those three flying
// to an empty card — the exact dead end D3 removes.
let vvRecordBearing = null;   // Set of geo codes that actually hold records
async function loadRecordBearing() {
    if (vvRecordBearing) return vvRecordBearing;
    try {
        const idx = await getRegionsIndex();
        const s = new Set();
        for (const k of Object.keys(idx)) {
            const c = idx[k] && idx[k].counts;
            if (k === 'WORLD' || (c && c.total > 0)) s.add(k);
        }
        vvRecordBearing = s;
    } catch (e) { console.warn('[VegaVault] record-bearing index unavailable:', e); }
    return vvRecordBearing;
}
// Fail OPEN: if the index never loaded, treat everything as a destination
// rather than making the entire globe unclickable.
function vvHasRecords(code) {
    return !vvRecordBearing || vvRecordBearing.has(code);
}
window.vvHasRecords = vvHasRecords;

// The boundary layers already carry each region's name; reuse it rather than
// shipping a second lookup table that could drift from the geometry.
function vvRegionDisplayName(code) {
    for (const key of Object.keys(REGION_LAYERS)) {
        const ds = regionLayerDs[key];
        if (!ds) continue;
        const cfg = REGION_LAYERS[key];
        const time = viewer.clock.currentTime;
        for (const e of ds.entities.values) {
            if (!e.polygon || !e.properties) continue;
            const props = e.properties.getValue(time);
            if (props && props[cfg.codeProp] === code && props.name) return props.name;
        }
    }
    return null;
}

// A click that deliberately does nothing still owes the user an explanation.
// Silence reads as "the app is broken"; this says the CORPUS is the limit, not
// the click — the same honesty D-023 applies to the Location row. Transient and
// non-modal: this is information, not an error.
let vvNoticeTimer = null;
function vvNoticeNoRecords(code) {
    const name = vvRegionDisplayName(code) || code;
    let el = document.getElementById('vv-notice');
    if (!el) {
        el = document.createElement('div');
        el.id = 'vv-notice';
        el.style.cssText = 'position:absolute;left:50%;bottom:34px;transform:translateX(-50%);' +
            'z-index:60;pointer-events:none;padding:7px 14px;border:1px solid #3B3E43;border-radius:3px;' +
            'background:rgba(10,22,40,0.92);color:#C3C7CD;white-space:nowrap;' +
            'font:500 11.5px "IBM Plex Mono",monospace;letter-spacing:.05em;' +
            'opacity:0;transition:opacity .18s ease;';
        (document.getElementById('cesiumContainer') || document.body).appendChild(el);
    }
    el.textContent = 'No records from ' + name + ' yet';
    el.style.opacity = '1';
    clearTimeout(vvNoticeTimer);
    vvNoticeTimer = setTimeout(function () { el.style.opacity = '0'; }, 2400);
}
let vvFocusedCountry = null;   // ISO of the focused country/subregion's country — drives click drill-down

function getRegionsIndex() {
    if (!regionsIndexPromise) {
        regionsIndexPromise = fetch('data/regions.json')
            .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
            .catch(e => { regionsIndexPromise = null; throw e; });
    }
    return regionsIndexPromise;
}
window.getRegionsIndex = getRegionsIndex;

function ensureRegionLayer(key) {
    const cfg = REGION_LAYERS[key];
    if (!cfg) return Promise.resolve(null);
    if (!regionLayerPromises[key]) {
        regionLayerPromises[key] = (async () => {
            try {
                const ds = await Cesium.GeoJsonDataSource.load(cfg.geojson, { clampToGround: true });
                ds.name = 'region-' + key.toLowerCase();
                const time = viewer.clock.currentTime;
                const polys = ds.entities.values.filter(e => e.polygon);
                for (const entity of polys) {
                    const props = entity.properties.getValue(time);
                    const code = props[cfg.codeProp];
                    // Born transparent: visibility IS the color alpha, and all
                    // later repaints run through the bound paint channel (see
                    // vvBindPaintChannel/vvSetRegionLayerVisible).
                    vvBindPaintChannel(entity.polygon, REGION_SIBLING.withAlpha(0.0));
                    entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;
                    entity.polygon.outline = false;   // never renders on terrain-draped geometry
                    // GeoJsonDataSource defaults polygons to arcType RHUMB, which
                    // routes tessellation through computeRhumbLineSubdivision. On the
                    // boot attract pan that throws "RangeError: Too many properties to
                    // enumerate" from the render loop; the error is swallowed (:234,
                    // :273), installRenderLoopWatchdog burns its 8 recoveries, and the
                    // globe freezes for good at ~2-3 min. Measured 2026-07-18: removing
                    // these fills is the ONLY thing that stopped it, and it is not one
                    // bad ring (143 fills freeze as readily as 286). GEODESIC is
                    // Cesium's own default for non-GeoJSON polygons; at country vertex
                    // density the edge difference is not visible.
                    // MUST be set here, before the batch builds — mutating arcType
                    // after load does not rebuild the geometry.
                    entity.polygon.arcType = Cesium.ArcType.GEODESIC;
                    // make boundary polygons clickable -> region cards
                    try { entity.properties.addProperty('gislink', cfg.codePrefix + code); }
                    catch (e) { /* property may already exist on reload */ }
                }
                // Fine outline: trace each polygon's outer ring as a clamped
                // polyline (built once; paintRegionFocus recolors them).
                // Same-gislink property keeps the hairline itself clickable.
                // Skips are COUNTED, not just warned about: the success log used
                // to say "(+ ring outlines)" as a literal string, so a fill with
                // no hairline was structurally invisible. Two skip paths exist —
                // the degenerate-hierarchy one below was entirely silent.
                let outlinesBuilt = 0, skipDegenerate = 0, skipThrew = 0;
                const skippedCodes = [];
                for (const entity of polys) {
                    // One malformed hierarchy must not trip the layer-level catch
                    // below and null the WHOLE layer (fills included).
                    try {
                        const h = entity.polygon.hierarchy && entity.polygon.hierarchy.getValue(time);
                        if (!h || !h.positions || h.positions.length < 3) {
                            skipDegenerate++;
                            try { skippedCodes.push(entity.properties.getValue(time)[cfg.codeProp]); } catch (e) { /* unnamed */ }
                            continue;
                        }
                        const props = entity.properties.getValue(time);
                        const code = props[cfg.codeProp];
                        const positions = h.positions.slice();
                        positions.push(positions[0]);
                        const outlineEntity = ds.entities.add({
                            polyline: { positions: positions, clampToGround: true, width: 1.4, zIndex: 2 },
                            properties: { vvOutlineFor: code, gislink: cfg.codePrefix + code },
                        });
                        vvBindPaintChannel(outlineEntity.polyline, REGION_OUTLINE_SIBLING.withAlpha(0.0));
                        outlinesBuilt++;
                    } catch (e) {
                        skipThrew++;
                        try { skippedCodes.push(entity.properties.getValue(time)[cfg.codeProp]); } catch (e2) { /* unnamed */ }
                        console.warn(`[VegaVault] region outline skipped for one ${key} feature:`, e);
                    }
                }
                // ds stays SHOWN forever and every entity's show stays true
                // forever: geometry is built exactly once, here, while all of
                // it is transparent. Visibility is carried ENTIRELY by color
                // alpha (see vvSetRegionLayerVisible - the retention fix).
                ds._vvVisible = false;
                ds.show = true;
                await viewer.dataSources.add(ds);
                regionLayerDs[key] = ds;   // resolved handle for synchronous name lookups
                const skipped = skipDegenerate + skipThrew;
                console.log(`[VegaVault] region layer ${key}: ${polys.length} fills, ${outlinesBuilt} ring outlines` +
                    (skipped ? ` — ${skipped} SKIPPED (${skipDegenerate} degenerate, ${skipThrew} threw): ${[...new Set(skippedCodes)].join(',')}` : ''));
                return ds;
            } catch (e) {
                console.warn(`[VegaVault] region layer ${key} failed:`, e);
                regionLayerPromises[key] = null;
                return null;
            }
        })();
    }
    return regionLayerPromises[key];
}

// The paint channel (2026-07-16, THE freeze/retention fix, final form).
// Recoloring entity ground geometry through ANY property assignment - a new
// material, setValue on a ConstantProperty color, or a show flip - fires
// definitionChanged, and Cesium's ground batches respond by MOVING the entity
// between batches (they are keyed by value), re-tessellating its geometry.
// The churned GroundPrimitives/GeometryInstances stay reachable: a forced-GC
// nav storm measured ~200-320 MB retained PER navigation (GroundPrimitive
// 6->35, GeometryInstance 1,432->8,428 over four navs), climbing to renderer
// OOM ("freezes then goes blank"). The only rebuild-free channel is a color
// VALUE Cesium never sees a definitionChanged for: a CallbackProperty reading
// a state object we mutate. Batches treat it as time-dynamic and refresh the
// per-instance color attribute each frame - zero geometry churn. Widths stay
// constant for the same reason (a width write rebuilds the polyline batch).
function vvBindPaintChannel(graphics, initialColor) {
    const st = { c: Cesium.Color.clone(initialColor) };
    graphics._vvColorState = st;
    graphics.material = new Cesium.ColorMaterialProperty(
        new Cesium.CallbackProperty(function () { return st.c; }, false));
}
function vvSetMatColor(graphics, color) {
    const st = graphics._vvColorState;
    if (st) {
        if (!Cesium.Color.equals(st.c, color)) Cesium.Color.clone(color, st.c);
        return;
    }
    // Non-region graphics (no bound channel): legacy in-place mutation.
    const mat = graphics.material;
    if (mat instanceof Cesium.ColorMaterialProperty && mat.color instanceof Cesium.ConstantProperty) {
        const cur = mat.color.getValue();
        if (cur && Cesium.Color.equals(cur, color)) return;
        mat.color.setValue(color);
    } else {
        graphics.material = new Cesium.ColorMaterialProperty(color);
    }
}

// Layer visibility, same discipline (2026-07-16, the RETENTION fix, take 2).
// Neither ds.show NOR per-entity show may ever flip: in Cesium's geometry
// updaters show=false doesn't set an attribute, it DISABLES the fill/outline,
// which removes the instance from its batch — and re-showing re-tessellates
// everything. A forced-GC nav storm with Runtime.queryObjects showed the
// churned batches stay reachable (GroundPrimitive 6→26, GeometryInstance
// 1,432→6,238 over four GEO navs, ~200-320 MB retained per nav, unbounded).
// Color-alpha writes are the ONLY rebuild-free channel, so a hidden layer is
// simply painted fully transparent. Re-showing needs no paint here: every
// show-caller (vvShowAmbientWorld / vvShowRecordRegion / showRegionScene)
// paints its real scheme in the same breath, which IS what makes it visible.
function vvSetRegionLayerVisible(ds, visible) {
    if (!ds || ds._vvVisible === visible) return;
    ds._vvVisible = visible;
    if (visible) return;
    for (const e of ds.entities.values) {
        if (e.polygon) vvSetMatColor(e.polygon, REGION_SIBLING.withAlpha(0.0));
        else if (e.polyline) vvSetMatColor(e.polyline, REGION_OUTLINE_SIBLING.withAlpha(0.0));
    }
}

function paintRegionFocus(ds, cfg, selectedCode) {
    const time = viewer.clock.currentTime;
    for (const entity of ds.entities.values) {
        const props = entity.properties && entity.properties.getValue(time);
        if (entity.polygon) {
            const code = props && props[cfg.codeProp];
            const mine = code === selectedCode;
            vvSetMatColor(entity.polygon, mine
                ? REGION_SELECTED.withAlpha(0.30)
                : REGION_SIBLING.withAlpha(vvHasRecords(code) ? 0.16 : REGION_EMPTY_FILL_ALPHA));
        } else if (entity.polyline && props && props.vvOutlineFor !== undefined) {
            const mine = props.vvOutlineFor === selectedCode;
            vvSetMatColor(entity.polyline, mine
                ? REGION_OUTLINE_SELECTED
                : REGION_OUTLINE_SIBLING.withAlpha(vvHasRecords(props.vvOutlineFor) ? 0.55 : REGION_EMPTY_OUTLINE_ALPHA));
        }
    }
}

// Drill presentation: a focused country's subregion layer — near-invisible
// fills (still pickable) under fine sibling outlines, so the states/départe-
// ments read as boundaries inside the green country, not as a checkerboard.
function paintRegionDrill(ds) {
    const time = viewer.clock.currentTime;
    for (const entity of ds.entities.values) {
        const props = entity.properties && entity.properties.getValue(time);
        if (entity.polygon) {
            // Drill fills are already near-invisible; the record-less signal
            // therefore has to live in the OUTLINE (below), not here.
            vvSetMatColor(entity.polygon, REGION_SIBLING.withAlpha(0.04));
        } else if (entity.polyline) {
            // D3 applies inside a drilled country too: US-CT / US-PR / US-RI
            // hold zero records and must not read as destinations.
            const code = props && props.vvOutlineFor;
            vvSetMatColor(entity.polyline, REGION_OUTLINE_SIBLING.withAlpha(
                code === undefined || vvHasRecords(code) ? 0.55 : REGION_EMPTY_OUTLINE_ALPHA));
        }
    }
}

// The world/boot view keeps every country outline visible (all-sibling paint,
// nothing focused). Before 2026-07-16 GEO-WORLD hid all region layers, which
// read as "no polygons load" - the ambient world IS the baseline now.
async function vvShowAmbientWorld() {
    // The record-bearing set must be resolved BEFORE the first paint, or the
    // boot globe paints all 175 countries as destinations and only corrects
    // itself on the next navigation.
    const [ds] = await Promise.all([ensureRegionLayer('WORLD'), loadRecordBearing()]);
    if (!ds) return null;
    paintRegionFocus(ds, REGION_LAYERS.WORLD, null);   // no code matches → all-sibling
    vvSetRegionLayerVisible(ds, true);
    return ds;
}
window.vvShowAmbientWorld = vvShowAmbientWorld;

// ---- record-region solo paint (2026-07-16) --------------------------------
// A record pinned to a REGION/COUNTRY CENTROID shows the area it actually
// means while its card is open: the region polygon lights up solo (green,
// siblings invisible), alongside the locate-off marker. Cleared back to the
// ambient world when a point-precision/offworld record or a GEO nav follows.
// showRegionScene repaints every entity it touches, so a stale solo cannot
// survive it. (It IS coordinated now — serializeRegion, 2026-07-18 — but for
// the camera/paint race between two rapid navs, not for solo state.)
let vvSoloRegion = null;   // { layerKey, code } while a coarse record is selected

function paintRegionSolo(ds, cfg, code) {
    const time = viewer.clock.currentTime;
    for (const entity of ds.entities.values) {
        const props = entity.properties && entity.properties.getValue(time);
        if (entity.polygon) {
            const mine = props && props[cfg.codeProp] === code;
            // OUTLINE, NO FILL (Troy, 2026-07-21). This paint is only ever used for
            // a centroid-pinned record's containing region (vvShowRecordRegion is
            // its sole caller, and only for region/country precision). A filled
            // wash there read as "the record covers this area"; an outline reads as
            // "the record is somewhere inside this boundary", which is the actual
            // claim, and it leaves the wandering pin legible against the terrain.
            // Alpha, never `show` — flipping show on ground geometry is what the
            // retention fix forbids (see the note above vvBindPaintChannel).
            vvSetMatColor(entity.polygon, mine ? REGION_SELECTED.withAlpha(0.0) : REGION_SIBLING.withAlpha(0.0));
        } else if (entity.polyline && props && props.vvOutlineFor !== undefined) {
            const mine = props.vvOutlineFor === code;
            vvSetMatColor(entity.polyline, mine ? REGION_OUTLINE_SELECTED : REGION_OUTLINE_SIBLING.withAlpha(0.0));
        }
    }
}

/** Show the polygon a centroid-pinned record refers to. Returns {layerKey, code} or null. */
// Camera VIEW rectangles for the combatant-command AORs — the region-precision
// records that have no regionCode/isoCountry and therefore no outline to solo.
// FRAMING boxes only (west, south, east, north): matched loosely against the
// record's locationName, never painted, never a boundary claim.
const VV_AOR_VIEWS = [
    [/central command|centcom|middle east/i,  [24, 3, 78, 42]],
    [/northern command|northcom|north america/i, [-170, 12, -50, 75]],
    [/european command|eucom/i,               [-26, 30, 62, 72]],
    [/africa command|africom/i,               [-20, -36, 52, 38]],
    [/indo.?pacom|pacific command/i,          [60, -45, 180, 50]],
];
function vvAorViewRect(locationName) {
    const name = String(locationName || '');
    for (const [re, b] of VV_AOR_VIEWS) {
        if (re.test(name)) return Cesium.Rectangle.fromDegrees(b[0], b[1], b[2], b[3]);
    }
    return null;
}

async function vvShowRecordRegion(props, forEntity) {
    const rc = props && props.regionCode, iso = props && props.isoCountry;
    let layerKey = null, code = null;
    if (rc && REGION_LAYERS[String(rc).split('-')[0]]) { layerKey = String(rc).split('-')[0]; code = rc; }
    else if (iso) { layerKey = 'WORLD'; code = iso; }
    if (!code) { await vvRestoreAmbientAfterSolo(); return null; }   // e.g. CENTCOM: icon-only
    const ds = await ensureRegionLayer(layerKey);
    if (!ds) return null;
    // A later selection may have superseded this record while the layer loaded.
    if (forEntity && uapSelectedEntity !== forEntity) return null;
    for (const key of Object.keys(REGION_LAYERS)) {
        if (key === layerKey) continue;
        const p = regionLayerPromises[key];
        if (p) { const other = await p; vvSetRegionLayerVisible(other, false); }
    }
    paintRegionSolo(ds, REGION_LAYERS[layerKey], code);
    vvSetRegionLayerVisible(ds, true);
    vvSoloRegion = { layerKey, code };
    return vvSoloRegion;
}

/** If a solo region paint is up, drop it and restore the ambient world baseline. */
async function vvRestoreAmbientAfterSolo() {
    if (!vvSoloRegion) return;
    const sub = vvSoloRegion.layerKey !== 'WORLD' ? vvSoloRegion.layerKey : null;
    vvSoloRegion = null;
    if (sub) { const p = regionLayerPromises[sub]; if (p) { const d = await p; vvSetRegionLayerVisible(d, false); } }
    await vvShowAmbientWorld();
}

// isStale is threaded in because THE CAMERA RACE LIVES HERE, not in the caller:
// run A can be parked on the getRegionsIndex() await below while run B overtakes
// it, and A's flyTo then lands after B's — the superseded destination wins.
// Measured 2026-07-18: GEO-US then GEO-JP 60ms apart settled on the US.
async function flyToRegionBounds(geoCode, fallbackDuration, isStale) {
    try {
        const idx = await getRegionsIndex();
        if (isStale && isStale()) return false;
        const r = idx[geoCode];
        if (r && r.bounds) {
            // FLOOR THE DESTINATION (Troy, 2026-07-24: "clicking a country
            // sometimes flies to below the ground"). Rectangle destinations
            // resolve against the ELLIPSOID — terrain-blind — and a small
            // rectangle can put the arrival under real relief. Pad tiny
            // rectangles so the fitted camera height never lands below
            // ~30 km: a Rectangle spanning s° settles at roughly 0.87·s·111km.
            const MIN_SPAN = 0.35;   // degrees ≈ 34 km camera height
            let [w, s, e2, n] = r.bounds;
            if (e2 - w < MIN_SPAN) { const c = (e2 + w) / 2; w = c - MIN_SPAN / 2; e2 = c + MIN_SPAN / 2; }
            if (n - s < MIN_SPAN) { const c = (n + s) / 2; s = Math.max(-89, c - MIN_SPAN / 2); n = Math.min(89, c + MIN_SPAN / 2); }
            viewer.camera.flyTo({
                destination: Cesium.Rectangle.fromDegrees(w, s, e2, n),
                duration: fallbackDuration || 1.6,
            });
            return true;
        }
    } catch (e) { console.warn('[VegaVault] regions index unavailable:', e); }
    return false;
}

// Region navigation gets its OWN promise chain. serializeNavigation (:4123+)
// serves the legacy FIPS engine; sharing one chain would make a county switch
// block a country flight for no reason. Coalescing is the point — showRegionScene
// has five await points and flyToGislink calls it fire-and-forget, so two rapid
// navs interleave and the superseded one can win both the paint and the camera.
let __regionChain = Promise.resolve();
let __regionGen = 0;
function serializeRegion(fn) {
    return function (gislink) {
        const myGen = ++__regionGen;
        const isStale = () => myGen !== __regionGen;
        const run = __regionChain.then(() => {
            // Superseded while queued — never touch the scene at all.
            if (isStale()) { console.log('[nav] skipping superseded region navigation ' + gislink); return false; }
            return fn(gislink, isStale);
        });
        __regionChain = run.then(() => {}, (err) => { console.error('[nav] region navigation failed:', err); });
        return run;
    };
}

/**
 * Paint + fly one region scene. gislink e.g. GEO-WORLD / GEO-US / GEO-US-TN / GEO-FR-31.
 * @returns {Promise<boolean>}
 */
async function showRegionSceneRaw(gislink, isStale) {
    const stale = () => !!(isStale && isStale());
    const sceneCode = String(gislink).replace(/^GEO-/, '');
    // A region navigation supersedes any record scene still awaiting its
    // layer — without this a slow record fetch resumed AFTER this teardown,
    // re-showed its pin and flew the camera off the region just framed.
    vvBumpSceneEpoch();
    // ALREADY THERE: navigating to the lunar view while standing in it must be
    // a scene NO-OP (Troy, 2026-07-23: clicking the Moon marker "just moves the
    // earth which is far away so it makes the moon jump and disappear"). The
    // old path tore the whole thing down first — exitSpaceMode removed vv-moon
    // (it lives in orbitEntities), un-hid Earth, reset the deep-space look —
    // and then rebuilt it mid-flight. The card still opens via the wiki leg.
    if (window.VVSpace && window.VVSpace.activeMode &&
        window.VVSpace.activeMode() === 'lunar' &&
        (sceneCode === 'OW-LO' || sceneCode === 'OW-LS')) {
        return true;
    }
    // Region navigation always leaves any orbit/Moon view (space.js), drops a
    // sea record's water-body shading (marine.js), and hides the selected
    // record pin (markers only show while their card is the selection).
    if (window.VVSpace && window.VVSpace.isActive()) window.VVSpace.exitSpaceMode();
    if (window.VVMarine && window.VVMarine.isActive()) window.VVMarine.clear();
    hideActiveUapMarker();
    // Any region nav re-seats the nation folders (the institutions index
    // hides ALL of them without marking a reveal — this is their way back).
    viewer.entities.values.forEach(function (e) {
        if (String(e.id).indexOf('vv-nation-') === 0) {
            e.show = !vvRevealedSet.has(String(e.id).slice('vv-nation-'.length));
        }
    });
    // A GEO nav absorbs any record-solo paint: the branches below repaint every
    // region entity they show, so only the state flag needs clearing.
    vvSoloRegion = null;
    const code = String(gislink).replace(/^GEO-/, '');
    // WORLD and off-world (GEO-OW-*, no boundaries) both keep the ambient
    // world baseline: subregion layers hidden, all country outlines visible.
    // OC ("Oceanic") joins this branch too (2026-07-25): international water has
    // no boundary polygon to load, so it keeps the ambient world — but unlike
    // off-world it HAS a position, so it flies to its bounds instead of home.
    if (code === 'WORLD' || /^O[WC]-/.test(code)) {
        vvFocusedCountry = null;
        vvClearRevealedPins();   // back to the world view: no country's pins are on
        for (const key of Object.keys(REGION_LAYERS)) {
            if (key === 'WORLD') continue;
            const p = regionLayerPromises[key];
            if (p) { const ds = await p; if (stale()) return false; vvSetRegionLayerVisible(ds, false); }
        }
        await vvShowAmbientWorld();
        if (stale()) return false;
        // Each off-world card LOADS ITS REGIME'S ASSETS on open (Troy
        // 2026-07-16): Earth Orbit arms every orbit track with its animated
        // capsules; the lunar cards fly to the ephemeris Moon; Other Space
        // pulls back to the deep-space look. Records in the card still drive
        // their own individual fly-tos.
        if (/^OW-/.test(code) && window.VVSpace) {
            if (code === 'OW-EO') {
                // Illustrative-only (Troy, 2026-07-25): the fixed screen-left
                // Earth-orbit folder + its illustrative ring are the persistent HUD
                // (armed at boot), so the card just pulls back to frame them. The
                // REAL SGP4 orbits load per record (showOrbitalRecord), not here —
                // so no showAmbientOrbits attract-layer anymore.
                viewer.camera.flyHome(1.6);
            } else if (code === 'OW-LO' || code === 'OW-LS') {
                // Both lunar buckets share the one Moon visit — the cards
                // differ (orbit docs vs surface imagery), the destination
                // does not (2026-07-24 re-split).
                window.VVSpace.showLunarRecord(gislink, null);
            } else {   // any future bucket: deep space, Earth in frame
                window.VVSpace.setDeepSpaceLook(true);
                viewer.camera.flyHome(1.6);
            }
            return true;
        }
        // Oceanic: frame the ocean band its records fall in, so the sea pins
        // reveal rather than dropping the camera at the world default.
        if (/^OC-/.test(code)) {
            try {
                const idx = await getRegionsIndex();
                const b = idx && idx[code] && idx[code].bounds;
                if (b) {
                    viewer.camera.flyTo({
                        destination: Cesium.Rectangle.fromDegrees(b[0], b[1], b[2], b[3]),
                        duration: 1.6,
                    });
                    return true;
                }
            } catch (e) { /* fall through to home */ }
        }
        viewer.camera.flyHome(1.6);
        return true;
    }
    const parts = code.split('-');
    const isCountry = parts.length === 1;
    // NOTE: vvFocusedCountry is NOT written here any more. It used to be set
    // before the two early returns below, so a failed layer load left the drill
    // state pointing at a country the camera never reached. It is now written
    // next to paintRegionFocus — the paint and the drill state cannot disagree.
    const layerKey = isCountry ? 'WORLD' : parts[0];
    const cfg = REGION_LAYERS[layerKey];
    if (!cfg) return false;
    const ds = await ensureRegionLayer(layerKey);
    if (!ds || stale()) return false;

    // A focused country with a subregion layer (US/FR) keeps that layer
    // visible + pickable: the country card shows its states/départements and
    // the NEXT click drills into one (fcATLAS depth-follows-focus).
    const subKey = isCountry && REGION_LAYERS[code] ? code : null;

    // hide the other region layers, show + focus this one
    for (const key of Object.keys(REGION_LAYERS)) {
        if (key === layerKey || key === subKey) continue;
        const p = regionLayerPromises[key];
        if (p) { const other = await p; if (stale()) return false; vvSetRegionLayerVisible(other, false); }
    }
    paintRegionFocus(ds, cfg, code);
    vvSetRegionLayerVisible(ds, true);
    // Written with the paint, not before it (see the note above): whatever is
    // painted focused IS what the next bare-globe click drills into.
    vvFocusedCountry = isCountry ? code : parts[0];
    // Selecting a region reveals its records. Fire-and-forget: the pins are an
    // enrichment of the scene, and a slow source layer must never delay the
    // camera or the paint.
    vvRevealPinsFor(vvFocusedCountry, { bySelection: true }).catch(() => {});
    if (subKey) {
        const subDs = await ensureRegionLayer(subKey);
        if (stale()) return false;
        if (subDs) { paintRegionDrill(subDs); vvSetRegionLayerVisible(subDs, true); }
    }
    await flyToRegionBounds(code, undefined, isStale);
    console.log(`[VegaVault] region scene ${gislink}` + (subKey ? ' (+ ' + subKey + ' drill boundaries)' : ''));
    return true;
}
// The SERIALIZED form is the only one anything may call. Wrapping here — before
// the export — is deliberate: wrapping down beside the legacy nav handlers
// (:4123+) would leave window.showRegionScene and the flyToGislink call site
// bound to the raw function, i.e. exactly the paths the race shows up on.
const showRegionScene = serializeRegion(showRegionSceneRaw);
window.showRegionScene = showRegionScene;

// Read-only probes into the region engine (same exposure pattern as
// window.showRegionScene). The headless verification harness drives these;
// they mutate nothing.
window.vvRegionProbe = {
    focusedCountry: () => vvFocusedCountry,
    layerShown: async (key) => {
        const p = regionLayerPromises[key];
        if (!p) return 'not-loaded';
        const ds = await p;
        // visibility = color alpha (retention fix); ds.show and every entity
        // show stay true forever, _vvVisible tracks the painted state.
        return ds ? !!ds._vvVisible : null;
    },
    resolve: (lat, lng) => vvResolveRegion(lat, lng),
    layerStats: async (key, codes) => {
        const p = regionLayerPromises[key];
        if (!p) return null;
        const ds = await p;
        if (!ds) return null;
        const time = viewer.clock.currentTime;
        const want = new Set(codes || []);
        let outlines = 0; const fills = {};
        for (const e of ds.entities.values) {
            if (e.polyline) { outlines++; continue; }
            if (!e.polygon) continue;
            const pr = e.properties.getValue(time);
            const code = pr.iso || pr.code;
            if (!want.size || want.has(code)) {
                const m = e.polygon.material;
                const c = m && m.color ? m.color.getValue(time) : null;
                if (c) fills[code] = c.toCssHexString();
            }
        }
        return { outlines, fills };
    },
};

// ===================================
// VEGAVAULT — LOCATION ZOOM ON LOAD
//
// ATLAS feel, no external geocoder: browser geolocation -> client-side
// point-in-polygon against the committed boundary geojsons -> open the
// country card (then the US-state / FR-département card) via the normal
// flyToGislink loop. Three guards keep deep links and returning users safe:
// a hash snapshot taken at script eval, a navigated-this-session flag, and a
// localStorage cache (24 h) so repeat visits skip the permission dance.
// ===================================
const VV_DEEPLINK_AT_LOAD = /^#(flyto-record:|card:)/.test(window.location.hash || '');
let vvUserNavigated = false;   // set by handleFlyToHash on any navigation

const vvBoundaryJson = {};
function fetchBoundary(key) {
    const cfg = REGION_LAYERS[key];
    if (!vvBoundaryJson[key]) {
        vvBoundaryJson[key] = fetch(cfg.geojson).then(r => {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            return r.json();
        }).catch(e => { delete vvBoundaryJson[key]; throw e; });
    }
    return vvBoundaryJson[key];
}

function vvInRing(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
        if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
}

function vvPointInFeature(lng, lat, geometry) {
    const polys = geometry.type === 'Polygon' ? [geometry.coordinates]
        : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
    for (const poly of polys) {
        if (vvInRing(lng, lat, poly[0])) {
            let hole = false;
            for (let h = 1; h < poly.length; h++) if (vvInRing(lng, lat, poly[h])) { hole = true; break; }
            if (!hole) return true;
        }
    }
    return false;
}

async function vvResolveRegion(lat, lng) {
    const world = await fetchBoundary('WORLD');
    let iso = null;
    for (const f of world.features) {
        if (vvPointInFeature(lng, lat, f.geometry)) { iso = f.properties.iso; break; }
    }
    let sub = null;
    if (iso === 'US' || iso === 'FR') {
        try {
            const layer = await fetchBoundary(iso);
            for (const f of layer.features) {
                if (vvPointInFeature(lng, lat, f.geometry)) { sub = f.properties.code; break; }
            }
        } catch (e) { /* country-level is fine */ }
    }
    return { iso, sub };
}

function vvNavigateToRegion(iso, sub) {
    if (!iso) return;
    flyToGislink('GEO-' + iso);
    if (sub) {
        // The second hop must YIELD to any navigation made inside its 1.4 s
        // window — an uncancelled timer used to override a fresh click,
        // stealing both the camera and the card. vvNavSeq counts flyToGislink
        // ENTRIES (synchronous), so the snapshot taken here — after our own
        // country hop — only trips on someone else's navigation.
        const seqAtSchedule = window.vvNavSeq || 0;
        setTimeout(() => {
            if ((window.vvNavSeq || 0) !== seqAtSchedule) return;
            flyToGislink('GEO-' + sub);
        }, 1400);
    }
}

function vvReadGeoCache() {
    try {
        const raw = localStorage.getItem('vvGeo');
        if (!raw) return null;
        const g = JSON.parse(raw);
        if (g.decision === 'denied') return g;
        if (g.ts && Date.now() - g.ts < 24 * 3600 * 1000) return g;
    } catch (e) {}
    return null;
}

function vvWriteGeoCache(obj) {
    try { localStorage.setItem('vvGeo', JSON.stringify(Object.assign({ ts: Date.now() }, obj))); } catch (e) {}
}

function vvRequestPosition(fresh) {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(async pos => {
        try {
            const { iso, sub } = await vvResolveRegion(pos.coords.latitude, pos.coords.longitude);
            if (!iso) return;
            vvWriteGeoCache({ decision: 'granted', iso, sub });
            vvNavigateToRegion(iso, sub);
        } catch (e) { console.warn('[VegaVault] region resolution failed:', e); }
    }, err => {
        if (err && err.code === 1) vvWriteGeoCache({ decision: 'denied' });
        console.log('[VegaVault] geolocation unavailable:', err && err.message);
    }, { enableHighAccuracy: !!fresh, timeout: 15000, maximumAge: fresh ? 0 : 600000 });
}

// ===================================
// VEGAVAULT - ANIMATED RECORD MARKERS (2026-07-16)
//
// The one selected record pin is alive: point-precision records (exact|city)
// drift a few hundred meters around their anchor; centroid-precision records
// (region|country) wander INSIDE the polygon they refer to.
//
// SINCE 2026-07-21 THIS MOTION *IS* THE PRECISION SIGNAL, not a mirror of it.
// Both precisions now draw the same glyph (vvIconFor), so the wander is what
// says "somewhere in this region" — together with the region drawn as an
// outline with no fill and the camera framing the whole of it (showUapScene).
// Do not quieten the wander without restoring some other honest signal.
// Offworld records already move (space.js orbit propagation) - not handled
// here. Exactly one entity ever animates; CallbackProperty(_, false) is
// evaluated per rendered frame (the app renders continuously). The wall clock
// freezes while the tab is hidden so markers don't teleport on return.
// ===================================
const vvMarkerMotion = (function () {
    let entity = null;
    let hiddenAt = null, hiddenTotal = 0;
    document.addEventListener('visibilitychange', function () {
        if (document.hidden) hiddenAt = performance.now();
        else if (hiddenAt != null) { hiddenTotal += performance.now() - hiddenAt; hiddenAt = null; }
    });
    const clock = () => (hiddenAt != null ? hiddenAt : performance.now()) - hiddenTotal;

    function stop() {
        if (!entity) return;
        if (entity._vvOrigPos) { entity.position = entity._vvOrigPos; entity._vvOrigPos = null; }
        entity = null;
    }

    function baseCarto(target) {
        return Cesium.Cartographic.fromCartesian(target.position.getValue(viewer.clock.currentTime));
    }

    // Bounded drift around the anchor (~±280 m). Incommensurate sine products
    // never visibly repeat and average back over the anchor - the pin stays
    // "on" its point.
    function startDrift(target) {
        stop();
        entity = target;
        const c = baseCarto(target);
        const lat0 = Cesium.Math.toDegrees(c.latitude), lng0 = Cesium.Math.toDegrees(c.longitude);
        const dLat = 280 / 111320;
        const dLng = dLat / Math.max(0.2, Math.abs(Math.cos(c.latitude)));
        const t0 = clock();
        target._vvOrigPos = target.position;
        target.position = new Cesium.CallbackProperty(function () {
            const t = (clock() - t0) / 1000;
            return Cesium.Cartesian3.fromDegrees(
                lng0 + dLng * Math.sin(t * 0.31) * Math.sin(t * 0.083),
                lat0 + dLat * Math.sin(t * 0.27 + 1.3) * Math.sin(t * 0.071 + 0.5),
                0);
        }, false);
    }

    // Waypoint wander INSIDE the region polygon: ease toward a random interior
    // point (8 s half-life), repick near arrival. Rejection-samples the bbox
    // against the same PIP the location-zoom uses.
    async function startWander(target, layerKey, code) {
        stop();
        entity = target;
        let feat = null;
        try {
            const cfg = REGION_LAYERS[layerKey];
            const gj = await fetchBoundary(layerKey);
            feat = gj.features.find(f => f.properties[cfg.codeProp] === code) || null;
        } catch (e) { /* boundary unavailable → drift below */ }
        if (entity !== target) return;             // superseded while loading
        if (!feat) { startDrift(target); return; }
        let w = 180, e2 = -180, s = 90, n = -90;
        const polys = feat.geometry.type === 'Polygon' ? [feat.geometry.coordinates] : feat.geometry.coordinates;
        for (const poly of polys) for (const pt of poly[0]) {
            if (pt[0] < w) w = pt[0]; if (pt[0] > e2) e2 = pt[0];
            if (pt[1] < s) s = pt[1]; if (pt[1] > n) n = pt[1];
        }
        const pickInside = function (fallback) {
            for (let i = 0; i < 30; i++) {
                const x = w + Math.random() * (e2 - w), y = s + Math.random() * (n - s);
                if (vvPointInFeature(x, y, feat.geometry)) return [x, y];
            }
            return fallback.slice();
        };
        const c0 = baseCarto(target);
        let cur = [Cesium.Math.toDegrees(c0.longitude), Cesium.Math.toDegrees(c0.latitude)];
        let tgt = pickInside(cur);
        let lastT = clock();
        target._vvOrigPos = target.position;
        target.position = new Cesium.CallbackProperty(function () {
            const now = clock();
            const dt = Math.min((now - lastT) / 1000, 0.1);
            lastT = now;
            const k = 1 - Math.pow(0.5, dt / 8);
            cur[0] += (tgt[0] - cur[0]) * k;
            cur[1] += (tgt[1] - cur[1]) * k;
            if (Math.hypot(tgt[0] - cur[0], tgt[1] - cur[1]) < Math.max(0.02, (e2 - w) * 0.01)) tgt = pickInside(cur);
            return Cesium.Cartesian3.fromDegrees(cur[0], cur[1], 0);
        }, false);
    }

    /** Route by record precision - same buckets as the marker icons. */
    function start(target, props) {
        const prec = props && props.geoPrecision;
        if (prec === 'region' || prec === 'country') {
            const rc = props.regionCode, iso = props.isoCountry;
            if (rc && REGION_LAYERS[String(rc).split('-')[0]]) return void startWander(target, String(rc).split('-')[0], rc);
            if (iso) return void startWander(target, 'WORLD', iso);
        }
        startDrift(target);
    }
    return { start, stop };
})();
window.vvMarkerMotion = vvMarkerMotion;

// Boot auto-location REMOVED (2026-07-14): the app never requests the user's
// position on load — boot always lands on the Catalog card. Geolocation runs
// only on demand, from the topbar "Use my location" pin below.

// Topbar "Use my location" pin (in the wiki iframe) posts this to re-run fresh.
window.addEventListener('message', function (ev) {
    if (ev && ev.data && ev.data.type === 'vv-geolocate-fresh') {
        console.log('[VegaVault] fresh geolocation requested from topbar');
        vvRequestPosition(true);
    }
});

// Render-loop recovery watchdog.
// Under heavy cross-state navigation churn a state source's polyline
// GeometryVisualizer batch can be left holding a stale show-update (a slot whose
// entity no longer exists), which crashes dh.updateShows from the Clock.tick ->
// DataSourceDisplay.update path and halts the requestAnimationFrame loop
// (viewer.useDefaultRenderLoop becomes false). That throw is outside
// Scene.render's try/catch so rethrowRenderErrors can't catch it, and re-arming
// the loop alone does NOT help — the corrupt batch lives on the dataSource's
// visualizers and re-crashes on the next tick. Removing the offending source
// (keeping its entities) and re-adding it forces DataSourceDisplay to rebuild
// fresh visualizers, clearing the bad batch. Bounded so a persistent fault can't
// spin the loop forever.
(function installRenderLoopWatchdog() {
    let recoveries = 0;
    const MAX_RECOVERIES = 8;
    let recovering = false;
    setInterval(function () {
        if (!viewer || viewer.isDestroyed()) return;
        if (viewer.useDefaultRenderLoop !== false || recovering) return;
        if (recoveries >= MAX_RECOVERIES) return;  // give up; avoid an infinite crash/restart spin
        recovering = true;
        recoveries++;
        try {
            const sources = viewer.dataSources;
            const time = viewer.clock.currentTime;
            // Isolate which source's visualizer is throwing by updating each one.
            const bad = [];
            for (let i = 0; i < sources.length; i++) {
                const s = sources.get(i);
                const visualizers = s._visualizers || [];
                for (let v = 0; v < visualizers.length; v++) {
                    try { visualizers[v].update(time); }
                    catch (e) { bad.push(s); break; }
                }
            }
            console.warn('[render watchdog] render loop halted; rebuilding ' + bad.length +
                ' corrupted data source(s) — recovery ' + recoveries + '/' + MAX_RECOVERIES);
            if (bad.length === 0) {
                // Couldn't isolate a source; re-arm once and hope the bad tick was transient.
                viewer.useDefaultRenderLoop = true;
                recovering = false;
                return;
            }
            // remove(source, destroy=false) keeps the dataSource object + its entities
            // (cache references stay valid); only the display's visualizers are torn down.
            bad.forEach(function (s) { viewer.dataSources.remove(s, false); });
            Promise.all(bad.map(function (s) { return viewer.dataSources.add(s); }))
                .catch(function (e) { console.error('[render watchdog] source re-add failed:', e); })
                .then(function () {
                    viewer.useDefaultRenderLoop = true;
                    recovering = false;
                });
        } catch (e) {
            console.error('[render watchdog] recovery error:', e);
            viewer.useDefaultRenderLoop = true;
            recovering = false;
        }
    }, 500);
})();

// =====================================================================
// WEBGL CONTEXT-LOSS RECOVERY (mobile GPU reclaim after backgrounding)
// ---------------------------------------------------------------------
// On phones the OS frees GPU memory while a tab is backgrounded for a
// while. That destroys Cesium's WebGL context: the canvas renders the
// browser's broken-content placeholder (the small "frowny" tile the user
// sees on return) and never recovers — Cesium 1.117 cannot rebuild its
// render pipeline in place. Rather than leave a broken map, we cover the
// dead canvas with an on-brand overlay and reload the app. The reload
// keeps the current URL hash, so the existing deep-link / geolocation
// restore drops the user back on the same view (the map "persists").
// Reloads are DEFERRED until the tab is visible (never thrash the GPU in
// the background) and RATE-LIMITED (a persistent GPU fault can't spin a
// reload loop — after that the manual "Reload map" button takes over).
// =====================================================================
(function installContextLossRecovery() {
    const canvas = viewer && viewer.scene && viewer.scene.canvas;
    if (!canvas) return;

    let lost = false;

    function ensureOverlay() {
        let el = document.getElementById('fc-map-recover');
        if (el) return el;

        const style = document.createElement('style');
        style.textContent =
            '#fc-map-recover{position:absolute;inset:0;z-index:60;display:flex;' +
            'flex-direction:column;align-items:center;justify-content:center;gap:14px;' +
            'background:#F3F4F6;color:#001E50;text-align:center;padding:24px;' +
            "font-family:'Quicksand','Noto Sans',-apple-system,sans-serif;" +
            'opacity:0;transition:opacity .25s ease;}' +
            '#fc-map-recover.show{opacity:1;}' +
            '#fc-map-recover .fc-mr-spin{width:34px;height:34px;border-radius:50%;' +
            'border:3px solid rgba(0,40,104,0.2);border-top-color:#002868;' +
            'animation:fcMrSpin .9s linear infinite;}' +
            '#fc-map-recover .fc-mr-msg{font-size:14px;font-weight:600;max-width:260px;line-height:1.4;}' +
            '#fc-map-recover .fc-mr-btn{-webkit-appearance:none;appearance:none;' +
            'border:1px solid rgba(0,40,104,0.3);background:rgba(0,40,104,0.15);color:#001E50;' +
            'font:600 13px/1 inherit;padding:9px 16px;border-radius:18px;cursor:pointer;}' +
            '#fc-map-recover .fc-mr-btn:hover{background:rgba(0,40,104,0.3);}' +
            'html.app-dark #fc-map-recover{background:#0E1626;color:#B5C8DF;}' +
            'html.app-dark #fc-map-recover .fc-mr-spin{border-color:rgba(96,128,181,0.25);border-top-color:#6080B5;}' +
            'html.app-dark #fc-map-recover .fc-mr-btn{border-color:rgba(96,128,181,0.4);background:rgba(96,128,181,0.18);color:#B5C8DF;}' +
            '@keyframes fcMrSpin{to{transform:rotate(360deg);}}';
        document.head.appendChild(style);

        el = document.createElement('div');
        el.id = 'fc-map-recover';
        el.innerHTML =
            '<div class="fc-mr-spin"></div>' +
            '<div class="fc-mr-msg">Reloading the map…</div>' +
            '<button type="button" class="fc-mr-btn">Reload map</button>';
        el.querySelector('.fc-mr-btn').addEventListener('click', function () {
            window.location.reload();
        });

        // Mount over the Cesium pane (#split-cesium is position:relative) so it
        // only covers the broken map — never the wiki/chat below it.
        const pane = document.getElementById('split-cesium') ||
                     document.getElementById('cesiumContainer') ||
                     canvas.parentNode || document.body;
        pane.appendChild(el);
        return el;
    }

    function showOverlay(manual) {
        const el = ensureOverlay();
        const msg = el.querySelector('.fc-mr-msg');
        if (msg) msg.textContent = manual
            ? 'The map paused to free up memory.'
            : 'Reloading the map…';
        void el.offsetWidth;  // force reflow so the opacity transition runs
        el.classList.add('show');
    }

    function reloadGuarded() {
        const now = Date.now();
        let last = 0;
        try { last = parseInt(sessionStorage.getItem('fcGlReloadAt') || '0', 10) || 0; } catch (e) {}
        // Already auto-reloaded very recently? The GPU is probably still failing —
        // don't reload-loop; leave the manual overlay up so the user decides.
        if (now - last < 20000) { showOverlay(true); return; }
        try { sessionStorage.setItem('fcGlReloadAt', String(now)); } catch (e) {}
        window.location.reload();
    }

    function scheduleRecover() {
        if (!lost) return;
        showOverlay(false);
        if (document.hidden) return;            // wait until the user returns
        setTimeout(reloadGuarded, 60);          // let the overlay paint first
    }

    canvas.addEventListener('webglcontextlost', function (e) {
        // preventDefault() suppresses the browser's broken-canvas placeholder
        // (the "frowny" tile) and marks the context as restorable.
        e.preventDefault();
        if (lost) return;
        lost = true;
        console.warn('[Cesium] WebGL context lost — GPU reclaimed; recovering');
        scheduleRecover();
    }, false);

    canvas.addEventListener('webglcontextrestored', function () {
        // Cesium 1.117 can't rebuild its pipeline on restore — reload to reinit.
        console.warn('[Cesium] WebGL context restored — reinitializing via reload');
        scheduleRecover();
    }, false);

    document.addEventListener('visibilitychange', function () {
        if (!document.hidden && lost) scheduleRecover();
    });
})();

// Alternative: Set maximum zoom distance (add after viewer creation, line ~73)
viewer.scene.screenSpaceCameraController.maximumZoomDistance = Number.POSITIVE_INFINITY;  // meters (default)

// Explicitly enable camera controls (fixes trackpad pinch-to-zoom on desktop)
viewer.scene.screenSpaceCameraController.enableZoom = true;
viewer.scene.screenSpaceCameraController.enableRotate = true;
viewer.scene.screenSpaceCameraController.enableTilt = true;
viewer.scene.screenSpaceCameraController.enableTranslate = true;
viewer.scene.screenSpaceCameraController.enableInputs = true;
// North-up. Without a constrained axis Cesium runs a free trackball: pan3D
// rotates about cross(p0,p1), which is non-commutative, so roll accumulates a
// little with every drag, never self-corrects, and the horizon ends up tipping
// toward upside-down. Automatically inert while camera.transform is not
// Matrix4.IDENTITY, so it cannot fight the ICRF lock the Earth-orbit view
// installs (D-047 keeps that view oblique on purpose).
viewer.scene.camera.constrainedAxis = Cesium.Cartesian3.UNIT_Z;
// Free-look is the other roll source, and nothing in the app wants it.
viewer.scene.screenSpaceCameraController.enableLook = false;
// Ensure all zoom methods work (right drag, wheel, pinch, ctrl+wheel for trackpad)
viewer.scene.screenSpaceCameraController.zoomEventTypes = [
    Cesium.CameraEventType.RIGHT_DRAG,
    Cesium.CameraEventType.WHEEL,
    Cesium.CameraEventType.PINCH,
    // Trackpad pinch-to-zoom on desktop sends wheel events with ctrlKey=true
    { eventType: Cesium.CameraEventType.WHEEL, modifier: Cesium.KeyboardEventModifier.CTRL }
];
// Ensure tilt works with middle mouse and ctrl+right drag.
// PINCH is deliberately absent: it is already in zoomEventTypes above, and
// listing it in both made every pinch zoom AND tilt at once, which is a large
// part of how the view got tipped on touch.
viewer.scene.screenSpaceCameraController.tiltEventTypes = [
    Cesium.CameraEventType.MIDDLE_DRAG,
    { eventType: Cesium.CameraEventType.RIGHT_DRAG, modifier: Cesium.KeyboardEventModifier.CTRL }
];
// Increase zoom sensitivity (trackpad pinch sends smaller deltas than mouse wheel)
viewer.scene.screenSpaceCameraController._zoomFactor = 10.0;  // default is 5.0

    // ===================================
    // CAMERA BOUNDS RESTRICTION
    // Keep camera within US_BOUNDS to prevent viewing untiled areas
    // ===================================

    // Maximum zoom distance - limits how far user can zoom out
    // 10,000km allows full US view without showing too much outside bounds
    viewer.scene.screenSpaceCameraController.maximumZoomDistance = Number.POSITIVE_INFINITY;  // Vessel: worldwide (no US zoom cap)

    // Minimum zoom distance - prevents zooming into ground
    viewer.scene.screenSpaceCameraController.minimumZoomDistance = 100;  // 100 meters

    // Vessel: US_BOUNDS camera constraint DISABLED — worldwide navigation.
    viewer.scene.postRender.addEventListener(function() {
        return; // Vessel: no bounds constraint (worldwide globe)
        const camera = viewer.camera;
        const cameraPosition = camera.positionCartographic;

        if (cameraPosition) {
            let changed = false;
            let newLon = cameraPosition.longitude;
            let newLat = cameraPosition.latitude;

            // US_BOUNDS wraps around antimeridian (165°E to 65°W)
            // Convert to degrees for comparison
            const lonDeg = Cesium.Math.toDegrees(newLon);
            const latDeg = Cesium.Math.toDegrees(newLat);

            // Longitude constraint: must be in range 165°E to 180° OR -180° to -65°
            // (i.e., NOT in the gap from -65° to 165°)
            const inGap = lonDeg > -65 && lonDeg < 165;
            if (inGap) {
                // Push to nearest edge
                if (lonDeg < 50) {  // Closer to -65° (east edge)
                    newLon = Cesium.Math.toRadians(-65);
                } else {  // Closer to 165° (west edge)
                    newLon = Cesium.Math.toRadians(165);
                }
                changed = true;
            }

            // Latitude constraint: 17° to 72°
            if (latDeg < 17) {
                newLat = Cesium.Math.toRadians(17);
                changed = true;
            } else if (latDeg > 72) {
                newLat = Cesium.Math.toRadians(72);
                changed = true;
            }

            // Apply the constraints
            if (changed) {
                camera.setView({
                    destination: Cesium.Cartesian3.fromRadians(newLon, newLat, cameraPosition.height),
                    orientation: {
                        heading: camera.heading,
                        pitch: camera.pitch,
                        roll: camera.roll
                    }
                });
            }
        }
    });

    // ===================================
    // TERRAIN CONFIGURATION - DISABLED
    // Using ellipsoid-only rendering (no terrain elevation)
    // ===================================

    // ===================================
    // SMOOTHER TILE LOADING
    // Reduce seams and flickering during zoom
    // ===================================
    // Increase tile cache for smoother transitions
    viewer.scene.globe.tileCacheSize = 2000;

    // Preload tiles for smoother zooming
    viewer.scene.globe.preloadAncestors = true;
    viewer.scene.globe.preloadSiblings = true;

    // Reduce screen space error for higher quality at the cost of performance
    viewer.scene.globe.maximumScreenSpaceError = 1.5; // Default is 2, lower = smoother

    // Disable depth test against terrain to prevent 3D tiles from being submerged
    viewer.scene.globe.depthTestAgainstTerrain = false;

    // Set globe base color to match background (eliminates black sphere effect during load)
    viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0A1628');

    // Set scene background to same dark blue (seamless with globe)
    viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#0A1628');

    // Apply imagery layer styling function
    function applyImagerySettings(mode) {
        const settings = IMAGERY_SETTINGS[mode];
        if (!settings) return;

        const layer = viewer.imageryLayers.get(0);
        if (layer) {
            layer.brightness = settings.brightness;
            layer.contrast = settings.contrast;
            layer.saturation = settings.saturation;
            layer.gamma = settings.gamma;
            layer.hue = settings.hue;
        }
    }

    // Apply initial smooth settings after a short delay
    setTimeout(() => applyImagerySettings('smooth'), 2000);

    // ===================================
    // LOADING OVERLAY DISMISSAL
    // Hide loading screen once globe is ready
    // ===================================
    function hideLoadingOverlay() {
        const overlay = document.getElementById('loading-overlay');
        if (overlay) {
            overlay.classList.add('hidden');
        }
    }

    // Loading overlay is hidden after asset loads and camera positions
    // See loadCesiumIonAsset() for dismissal logic

    // ===================================
    // ATMOSPHERE CONFIGURATION
    // Amber "phosphor" backlight (VV-ICD-001): the rim atmosphere is on and
    // hue-shifted from Cesium's daylight blue to the theme amber, dimmed so it
    // reads as a backlit glow behind the dark globe, not daylight.
    // ===================================
    viewer.scene.globe.showGroundAtmosphere = false;   // no surface haze (hoop effect)
    viewer.scene.skyAtmosphere.show = true;
    viewer.scene.skyAtmosphere.hueShift = -0.52;        // blue -> amber
    viewer.scene.skyAtmosphere.saturationShift = -0.30; // dusty phosphor, not neon
    viewer.scene.skyAtmosphere.brightnessShift = -0.38; // faint rim, not a halo
    // Lift the dark basemap so terrain reads (Stadia Alidade Smooth Dark is
    // nearly black at globe scale on some panels).
    if (viewer.imageryLayers.length) {
        const base = viewer.imageryLayers.get(0);
        base.brightness = 1.45;
        base.gamma = 0.85;
    }
    
    // ===================================
    // LIGHTING CONFIGURATION
    // Premium command center aesthetic
    // ===================================
    // Globe lighting (day/night visualization)
    viewer.scene.globe.enableLighting = false;
    viewer.scene.globe.lightingFadeOutDistance = 10000000; // Smooth day/night transition (default: 10000000)
    // Sun/moon visual effects
    viewer.scene.sun.glowFactor = 1.0; // Reduced lens flare for sophistication (default: 1.0)
    // HDR OFF: its tone-mapping crushed the already-dark Alidade tiles into
    // near-black — the "something turned the lights down" effect.
    viewer.scene.highDynamicRange = false;
    // Directional light (enhanced brightness)
    viewer.scene.light = new Cesium.SunLight({
        color: new Cesium.Color(1.0, 1.0, 1.0, 1.0),      // Pure white
        intensity: 2.0                                     // Enhanced for premium feel (default: 2.0)
    });
    
    // ===================================
    // POST-PROCESSING EFFECTS
    // ===================================
    // Bloom effect - DISABLED (global effect washes out entire map, cannot be selective)
    viewer.scene.postProcessStages.bloom.enabled = false;
    viewer.scene.postProcessStages.bloom.uniforms.glowOnly = false;
    viewer.scene.postProcessStages.bloom.uniforms.contrast = 128;
    viewer.scene.postProcessStages.bloom.uniforms.brightness = 0.1;
    viewer.scene.postProcessStages.bloom.uniforms.delta = 1.0;
    viewer.scene.postProcessStages.bloom.uniforms.sigma = 3.0;
    viewer.scene.postProcessStages.bloom.uniforms.stepSize = 1.0;
    // FXAA (Fast Approximate Anti-Aliasing) - enabled for smoother lines
    viewer.scene.postProcessStages.fxaa.enabled = true;
    // Ambient Occlusion (shadows in crevices) - disabled by default
    viewer.scene.postProcessStages.ambientOcclusion.enabled = false;
    viewer.scene.postProcessStages.ambientOcclusion.intensity = 3.0;
    viewer.scene.postProcessStages.ambientOcclusion.bias = 0.1;
    viewer.scene.postProcessStages.ambientOcclusion.lengthCap = 0.03;
    viewer.scene.postProcessStages.ambientOcclusion.stepSize = 1.0;
    viewer.scene.postProcessStages.ambientOcclusion.blurStepSize = 0.86;
    
    // ===================================
    // FOG CONFIGURATION - DISABLED
    // ===================================
    viewer.scene.fog.enabled = false;
    
    // ===================================
    // TIME AND ANIMATION SETTINGS
    // ===================================
    // Animation speed multiplier (1 = real-time)
    viewer.clock.multiplier = 1.0;
    // Custom time configuration (uncomment to set specific time):
    /*
    var customTime = Cesium.JulianDate.fromIso8601('2024-01-01T12:00:00Z');
    viewer.clock.currentTime = customTime;
    viewer.clock.shouldAnimate = false; // Set to true for time to advance
    */
    
    // ===================================
    // DATA LOADING UTILITIES
    // ===================================
    /**
     * Waits for a specified duration
     * @param {number} ms - Milliseconds to wait
     * @returns {Promise} Resolves after delay
     */
    function delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    /**
     * Waits for globe tiles to finish loading
     * @param {number} timeout - Maximum wait time in milliseconds (default: 5000)
     * @returns {Promise} Resolves when tiles are loaded or timeout occurs
     */
    function waitForGlobeToLoad(timeout = 5000) {
        return new Promise((resolve) => {
            const checkInterval = setInterval(() => {
                if (viewer.scene.globe.tilesLoaded) {
                    clearInterval(checkInterval);
                    resolve();
                }
            }, 100);

            // Safety timeout
            setTimeout(() => {
                clearInterval(checkInterval);
                resolve();
            }, timeout);
        });
    }

    /**
     * Calculate CONUS opacity based on camera altitude
     * Used for zoom-based fading of CONUS polylines and fills
     * @param {number} altitude - Camera altitude in meters
     * @returns {number} Opacity value between minOpacity and 1.0
     */
    function getConusZoomOpacity(altitude) {
        const CONUS_ALTITUDE = 6000000;  // Full opacity at 6000km
        const STATE_ALTITUDE = 500000;   // Min opacity at 500km
        const minOpacity = HIGHLIGHT_CONFIG.conusPolylineMinOpacity;

        if (altitude >= CONUS_ALTITUDE) return 1.0;
        if (altitude <= STATE_ALTITUDE) return minOpacity;

        // Linear interpolation
        const t = (altitude - STATE_ALTITUDE) / (CONUS_ALTITUDE - STATE_ALTITUDE);
        return minOpacity + (1.0 - minOpacity) * t;
    }

    /**
     * Applies zoom-dependent labels to point entities
     * Labels appear when camera is below the specified altitude threshold
     * @param {Cesium.Entity} entity - The entity to add a label to
     * @param {Object} options - Label configuration options
     * @param {number} options.maxDistance - Maximum distance (meters) at which label is visible (default: 20000)
     * @param {string} options.font - CSS font specification (default: '12px sans-serif')
     * @param {Cesium.Color} options.fillColor - Label text color (default: WHITE)
     * @param {Cesium.Color} options.outlineColor - Label outline color (default: BLACK)
     */
    function applyZoomDependentLabel(entity, options = {}) {
        const props = entity.properties;
        if (!props) return;

        // Get label text from properties (prefer labelText, fall back to name)
        const labelText = props.labelText?.getValue?.() || props.name?.getValue?.() || null;
        if (!labelText) return;

        const maxDistance = options.maxDistance || 20000; // 20km default
        const font = options.font || '12px sans-serif';
        const fillColor = options.fillColor || Cesium.Color.WHITE;
        const outlineColor = options.outlineColor || Cesium.Color.BLACK;

        entity.label = new Cesium.LabelGraphics({
            text: labelText,
            font: font,
            fillColor: fillColor,
            outlineColor: outlineColor,
            outlineWidth: 2,
            style: Cesium.LabelStyle.FILL_AND_OUTLINE,
            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
            pixelOffset: new Cesium.Cartesian2(0, -20),
            heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
            disableDepthTestDistance: 0,
            // Only show label when camera is within maxDistance meters
            distanceDisplayCondition: new Cesium.DistanceDisplayCondition(0, maxDistance)
        });
    }

    /**
     * Configures entity rendering for proper terrain display
     * Applies height references, depth testing, and optional zoom labels
     * @param {Cesium.DataSource} dataSource - The data source containing entities
     * @param {Object} options - Configuration options
     * @param {boolean} options.addLabels - Whether to add zoom-dependent labels (default: false)
     * @param {number} options.labelMaxDistance - Max label visibility distance in meters (default: 20000)
     */
    function configureEntityRendering(dataSource, options = {}) {
        const addLabels = options.addLabels || false;
        const labelMaxDistance = options.labelMaxDistance || 20000;

        dataSource.entities.values.forEach(entity => {
            // Clamp to ground surface (ignores Z=0 in GeoJSON)
            if (entity.billboard) {
                entity.billboard.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                entity.billboard.disableDepthTestDistance = 0;
            }
            if (entity.point) {
                entity.point.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                entity.point.disableDepthTestDistance = 0;
            }
            if (entity.label) {
                entity.label.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                entity.label.disableDepthTestDistance = 0;
            }
            // For polygons, ensure they render above terrain
            if (entity.polygon) {
                entity.polygon.classificationType = Cesium.ClassificationType.BOTH;
                entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
            }

            // Add zoom-dependent labels if requested (for point features)
            if (addLabels && (entity.billboard || entity.point)) {
                applyZoomDependentLabel(entity, { maxDistance: labelMaxDistance });
            }
        });
    }

    // ===================================
    // ASSET LOADING - GEOJSON
    // ===================================
    /**
     * Loads Cesium Ion GeoJSON asset and displays it on the globe
     * Optimized for premium user experience with smooth camera transitions
     * @returns {Promise<Object>} Loaded data source
     */
    async function loadCesiumIonAsset() {
        try {
            
            // Fetch asset from Cesium Ion
            const resource = await Cesium.IonResource.fromAssetId(CESIUM_ION_ASSET_ID);
            
            // Load as GeoJSON with custom styling
            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                stroke: Cesium.Color.YELLOW,
                fill: Cesium.Color.YELLOW.withAlpha(0.3),
                strokeWidth: 3,
                markerSymbol: '■',
                markerColor: Cesium.Color.YELLOW,
                markerSize: 48,
                clampToGround: true
            });
            
            // Add data source to viewer
            await viewer.dataSources.add(dataSource);
            mainDataSource = dataSource;


            // Make markers render on top of terrain and 3D tiles
            // Fix: GeoJSON has Z=0 (sea level) but Nashville is ~180m elevation
            dataSource.entities.values.forEach(entity => {
                // Clamp to ground surface (ignores Z=0 in GeoJSON)
                if (entity.billboard) {
                    entity.billboard.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.billboard.disableDepthTestDistance = 0;
                }
                if (entity.point) {
                    entity.point.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.point.disableDepthTestDistance = 0;
                }
                if (entity.label) {
                    entity.label.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.label.disableDepthTestDistance = 0;
                }
                // For polygons, ensure they render above terrain
                if (entity.polygon) {
                    entity.polygon.classificationType = Cesium.ClassificationType.BOTH;
                    entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                }
            });
            
            // Wait for globe to fully render before flying to data
            await delay(1000);              // Initial render delay
            await waitForGlobeToLoad();     // Wait for tiles to load
            
            // Smooth camera flight to data
// Calculate parcel center first
const entity = dataSource.entities.values[0];
let parcelCenter;

if (entity && entity.polygon) {
    // Polygon geometry - calculate center from vertices
    const positions = entity.polygon.hierarchy.getValue().positions;
    const boundingSphere = Cesium.BoundingSphere.fromPoints(positions);
    parcelCenter = boundingSphere.center;

    // Zoom to a position 300m away
    viewer.camera.lookAt(
        parcelCenter,
        new Cesium.HeadingPitchRange(0, VV_NADIR, 300)
    );
    viewer.camera.lookAtTransform(Cesium.Matrix4.IDENTITY);
} else {
    // Fallback for points, lines, or other geometry types
    await viewer.zoomTo(dataSource);
}
            
            // ===================================
            // CAMERA MOVEMENT RESTRICTIONS (DISABLED)
            // ===================================
            // Set to true to enable camera restrictions
            const ENABLE_CAMERA_RESTRICTIONS = false;
            
            if (ENABLE_CAMERA_RESTRICTIONS) {
                // Compute the bounding rectangle of all entities
                let west = Infinity, south = Infinity, east = -Infinity, north = -Infinity;
                
                dataSource.entities.values.forEach(entity => {
                    if (entity.polygon) {
                        const positions = entity.polygon.hierarchy.getValue().positions;
                        positions.forEach(position => {
                            const carto = Cesium.Cartographic.fromCartesian(position);
                            const lon = Cesium.Math.toDegrees(carto.longitude);
                            const lat = Cesium.Math.toDegrees(carto.latitude);
                            
                            west = Math.min(west, lon);
                            east = Math.max(east, lon);
                            south = Math.min(south, lat);
                            north = Math.max(north, lat);
                        });
                    } else if (entity.polyline) {
                        const positions = entity.polyline.positions.getValue();
                        positions.forEach(position => {
                            const carto = Cesium.Cartographic.fromCartesian(position);
                            const lon = Cesium.Math.toDegrees(carto.longitude);
                            const lat = Cesium.Math.toDegrees(carto.latitude);
                            
                            west = Math.min(west, lon);
                            east = Math.max(east, lon);
                            south = Math.min(south, lat);
                            north = Math.max(north, lat);
                        });
                    } else if (entity.position) {
                        const position = entity.position.getValue();
                        const carto = Cesium.Cartographic.fromCartesian(position);
                        const lon = Cesium.Math.toDegrees(carto.longitude);
                        const lat = Cesium.Math.toDegrees(carto.latitude);
                        
                        west = Math.min(west, lon);
                        east = Math.max(east, lon);
                        south = Math.min(south, lat);
                        north = Math.max(north, lat);
                    }
                });
                
                // Adjustable padding (10% of the extent)
                const PADDING_PERCENTAGE = 0.1; // Change this value to adjust padding
                const lonPadding = (east - west) * PADDING_PERCENTAGE;
                const latPadding = (north - south) * PADDING_PERCENTAGE;
                
                west -= lonPadding;
                east += lonPadding;
                south -= latPadding;
                north += latPadding;
                
                // Create the bounding rectangle
                const extent = Cesium.Rectangle.fromDegrees(west, south, east, north);
                
                // Camera control settings (these can be adjusted)
                viewer.scene.screenSpaceCameraController.enableRotate = true;
                viewer.scene.screenSpaceCameraController.enableZoom = true;
                viewer.scene.screenSpaceCameraController.enableLook = false;
                viewer.scene.screenSpaceCameraController.enableTilt = true;
                
                // Calculate max camera distance based on extent size
                const diagonalDistance = Cesium.Cartesian3.distance(
                    Cesium.Cartesian3.fromDegrees(west, south),
                    Cesium.Cartesian3.fromDegrees(east, north)
                );
                const MAX_HEIGHT_MULTIPLIER = 2.5; // Change this to adjust max zoom-out
                const maxCameraHeight = diagonalDistance * MAX_HEIGHT_MULTIPLIER;
                
                // Apply movement constraints
                viewer.scene.postRender.addEventListener(function() {
                    const camera = viewer.camera;
                    const cameraPosition = camera.positionCartographic;
                    
                    if (cameraPosition) {
                        let changed = false;
                        let newLon = cameraPosition.longitude;
                        let newLat = cameraPosition.latitude;
                        let newHeight = cameraPosition.height;
                        
                        // Check longitude bounds
                        if (newLon < extent.west) {
                            newLon = extent.west;
                            changed = true;
                        } else if (newLon > extent.east) {
                            newLon = extent.east;
                            changed = true;
                        }
                        
                        // Check latitude bounds
                        if (newLat < extent.south) {
                            newLat = extent.south;
                            changed = true;
                        } else if (newLat > extent.north) {
                            newLat = extent.north;
                            changed = true;
                        }
                        
                        // Check height (prevent zooming out too far)
                        if (newHeight > maxCameraHeight) {
                            newHeight = maxCameraHeight;
                            changed = true;
                        }
                        
                        // Apply the constraints
                        if (changed) {
                            camera.setView({
                                destination: Cesium.Cartesian3.fromRadians(newLon, newLat, newHeight),
                                orientation: {
                                    heading: camera.heading,
                                    pitch: camera.pitch,
                                    roll: camera.roll
                                }
                            });
                        }
                    }
                });
                
                // Minimum zoom distance (adjustable)
                const MIN_ZOOM_DISTANCE = 50; // meters
                viewer.scene.screenSpaceCameraController.minimumZoomDistance = MIN_ZOOM_DISTANCE;
                
            }
            

            // Hide loading overlay now that asset is loaded and camera positioned
            hideLoadingOverlay();

            return dataSource;
            
        } catch (error) {
            console.error('Error loading Cesium Ion asset:', error);
            console.error('Asset ID:', CESIUM_ION_ASSET_ID);
            console.error('Error details:', error.message);
            console.error('Make sure the asset exists and is accessible with your token');
            
            // Show user-friendly error
            alert('Failed to load GeoJSON data. Please check:\n' +
                  '1. Asset ID is correct\n' +
                  '2. Your Cesium Ion token has access to this asset\n' +
                  '3. Browser console for detailed error messages');
        }
    }
    // ===================================
    // GOOGLE PHOTOREALISTIC 3D TILES - DISABLED
    // Commented out to use ellipsoid-only rendering (no terrain/3D buildings)
    // ===================================
    /*
    async function loadGooglePhotorealistic3DTiles() {

    try {
        const googleTileset = await Cesium.Cesium3DTileset.fromUrl(
            `https://tile.googleapis.com/v1/3dtiles/root.json?key=${GOOGLE_API_KEY}`,
            {
                showCreditsOnScreen: true,
                skipLevelOfDetail: true,
                maximumScreenSpaceError: 8,
                maximumMemoryUsage: 256
            }
        );

        viewer.scene.primitives.add(googleTileset);

        // Style: 100% opacity (full visibility)
        googleTileset.style = new Cesium.Cesium3DTileStyle({
            color: "color('white', 1.0)"
        });

        // Apply color blend for brightness boost
        googleTileset.colorBlendMode = Cesium.Cesium3DTileColorBlendMode.MIX;
        googleTileset.colorBlendAmount = 0.25; // 25% blend with white = brighter

        // Improve tile loading smoothness
        googleTileset.maximumScreenSpaceError = 4; // Lower = sharper but more tiles
        googleTileset.preloadWhenHidden = true;
        googleTileset.preferLeaves = true; // Prefer loading leaf tiles for detail

        // Store reference for visibility toggling
        window.googleTileset = googleTileset;

        // Only show 3D buildings when zoomed in close (after marker zoom level)
        // Threshold is height above GROUND, not ellipsoid - accounts for terrain elevation
        const TILES_VISIBILITY_THRESHOLD = 315; // Show tiles below this height above ground

        // Start with tiles hidden
        googleTileset.show = false;

        viewer.scene.postRender.addEventListener(() => {
            const cameraCartographic = viewer.camera.positionCartographic;
            const cameraEllipsoidHeight = cameraCartographic.height;

            // Get terrain height at camera position (returns undefined if terrain not loaded)
            const terrainHeight = viewer.scene.globe.getHeight(cameraCartographic);

            // Calculate height above ground (fall back to ellipsoid height if terrain unavailable)
            const cameraHeightAboveGround = terrainHeight !== undefined
                ? cameraEllipsoidHeight - terrainHeight
                : cameraEllipsoidHeight;

            // Check if camera is within US bounds (don't load 3D tiles outside project area)
            const withinUSBounds = Cesium.Rectangle.contains(US_BOUNDS, cameraCartographic);

            // Toggle 3D tiles based on height AND geographic bounds
            googleTileset.show = cameraHeightAboveGround < TILES_VISIBILITY_THRESHOLD && withinUSBounds;
        });

        // Ensure globe stays visible for base imagery to show through
        viewer.scene.globe.show = true;

        return googleTileset;

    } catch (error) {
        // Fallback to OSM buildings (these work WITH Cesium terrain)
        try {
            const buildingTileset = await Cesium.createOsmBuildingsAsync();
            viewer.scene.primitives.add(buildingTileset);
            return buildingTileset;
        } catch (fallbackError) {
            // Both Google 3D tiles and OSM buildings failed
        }
    }
}
    */


    // ===================================
    // MARKER STYLE CONFIGURATION
    // Loads custom marker styles from marker-styles.json
    // ===================================

    /**
     * Load marker style configuration from JSON file
     */
    async function loadMarkerStyles() {
        try {
            const response = await fetch('marker-styles.json');
            markerStyles = await response.json();
            console.log('Marker styles loaded:', Object.keys(markerStyles.domains).length, 'domains');
        } catch (err) {
            console.warn('Could not load marker styles, using defaults:', err.message);
            markerStyles = null;
        }
    }

    /**
     * Load juvenile court asset IDs from domain-assets.json
     * Replaces hardcoded JUVENILE_COURT_ASSETS with dynamic loading
     */
    async function loadJuvenileCourtAssets() {
        try {
            const response = await fetch('domain-assets.json');
            const data = await response.json();

            if (data.judicial) {
                // Convert to simple FIPS -> assetId map (unified key: 'judicial')
                for (const [fips, info] of Object.entries(data.judicial)) {
                    if (fips !== '_metadata' && info.assetId) {
                        juvenileCourtAssets[fips] = info.assetId;
                    }
                }
                // Tennessee uses local file (null means use local)
                juvenileCourtAssets['47'] = null;

                console.log('Judicial assets loaded:', Object.keys(juvenileCourtAssets).length, 'states');
            }
        } catch (err) {
            console.warn('Could not load juvenile court assets:', err.message);
        }
    }

    /**
     * Load Child Advocacy (CAC) asset IDs from domain-assets.json
     * Uses unified key 'childAdvocacy' (replaces hardcoded CAC_ION_ASSET_ID with per-state assets)
     */
    async function loadCACAssets() {
        try {
            const response = await fetch('domain-assets.json');
            const data = await response.json();

            if (data.childAdvocacy) {
                // Convert to simple FIPS -> assetId map (unified key: 'childAdvocacy')
                for (const [fips, info] of Object.entries(data.childAdvocacy)) {
                    if (fips !== '_metadata' && info.assetId) {
                        cacAssets[fips] = info.assetId;
                    }
                }
                console.log('Child Advocacy assets loaded:', Object.keys(cacAssets).length, 'states');
            }
        } catch (err) {
            console.warn('Could not load Child Advocacy assets:', err.message);
        }
    }

    /**
     * Load wraparound service asset IDs from domain-assets.json
     * Replaces national WRAPAROUNDS_ION_ASSET_ID with per-state assets
     */
    async function loadWraparoundAssets() {
        try {
            const response = await fetch('domain-assets.json');
            const data = await response.json();

            if (data.wraparounds) {
                // Convert to simple FIPS -> assetId map
                for (const [fips, info] of Object.entries(data.wraparounds)) {
                    if (fips !== '_metadata' && info.assetId) {
                        wraparoundAssets[fips] = info.assetId;
                    }
                }
                console.log('Wraparound assets loaded:', Object.keys(wraparoundAssets).length, 'states');
            }
        } catch (err) {
            console.warn('Could not load wraparound assets:', err.message);
        }
    }

    /**
     * Load private agency asset IDs from domain-assets.json
     * Per-state assets (legacy, unused)
     */
    async function loadPrivateAgencyAssets() {
        try {
            const response = await fetch('domain-assets.json');
            const data = await response.json();

            if (data.privateAgencies) {
                // Convert to simple FIPS -> assetId map
                for (const [fips, info] of Object.entries(data.privateAgencies)) {
                    if (fips !== '_metadata' && info.assetId) {
                        privateAgencyAssets[fips] = info.assetId;
                    }
                }
                console.log('Private Agency assets loaded:', Object.keys(privateAgencyAssets).length, 'states');
            }
        } catch (err) {
            console.warn('Could not load private agency assets:', err.message);
        }
    }

    // Cache for loaded SVG data URLs (avoid re-fetching)
    const svgDataUrlCache = {};

    /**
     * Load SVG file and convert to data URL for Cesium billboard
     * @param {string} svgPath - Path to SVG file
     * @returns {Promise<string|null>} Data URL or null on error
     */
    async function loadSvgAsDataUrl(svgPath) {
        if (svgDataUrlCache[svgPath]) {
            return svgDataUrlCache[svgPath];
        }

        try {
            const response = await fetch(svgPath);
            if (!response.ok) {
                console.warn(`Failed to load SVG: ${svgPath} (${response.status})`);
                return null;
            }
            const svgText = await response.text();
            const dataUrl = 'data:image/svg+xml;base64,' + btoa(svgText);
            svgDataUrlCache[svgPath] = dataUrl;
            console.log(`Loaded SVG as data URL: ${svgPath}`);
            return dataUrl;
        } catch (err) {
            console.warn(`Error loading SVG ${svgPath}:`, err.message);
            return null;
        }
    }

    /**
     * Apply custom marker style to a data source based on domain configuration
     * Replaces default billboard with custom icon and adds hover labels
     * @param {Cesium.GeoJsonDataSource} dataSource - The loaded data source
     * @param {string} domainKey - Key in marker-styles.json domains (e.g., 'courts', 'casa')
     */
    async function applyMarkerStyle(dataSource, domainKey) {
        const style = markerStyles?.domains[domainKey];
        if (!style) {
            console.log(`No marker style found for domain: ${domainKey}`);
            return;
        }

        // Load SVG and convert to data URL for Cesium
        const iconDataUrl = await loadSvgAsDataUrl(style.icon);
        if (!iconDataUrl) {
            console.warn(`Could not load icon for ${domainKey}, using default markers`);
            return;
        }

        const color = Cesium.Color.fromCssColorString(style.color);

        // Helper to get property value (handles Cesium Property objects)
        function getProp(props, key) {
            const val = props[key];
            if (val === undefined || val === null) return null;
            return val.getValue ? val.getValue() : val;
        }

        let styledCount = 0;
        dataSource.entities.values.forEach(entity => {
            // Check if entity has a position (is a point feature)
            if (entity.position) {
                // Create or update billboard with custom icon
                if (!entity.billboard) {
                    entity.billboard = new Cesium.BillboardGraphics();
                }
                entity.billboard.image = iconDataUrl;
                entity.billboard.width = style.size;
                entity.billboard.height = style.size;
                entity.billboard.color = color;
                entity.billboard.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                entity.billboard.disableDepthTestDistance = 0;

                // Hide default point if it exists
                if (entity.point) {
                    entity.point.show = false;
                }

                // Markers stay hidden until their entity is selected from the wiki.
                // Hiding here (after the custom billboard is in place) also means the
                // default blue GeoJSON pin is never visible during load.
                entity.show = false;
                styledCount++;
            }

            // Prepare labels for name and address
            // Labels are hidden by default, shown on hover
            const props = entity.properties;
            if (props) {
                // Get name (try 'name' then 'labelText')
                const name = getProp(props, 'name') || getProp(props, 'labelText');

                // Get address components (try 'address' then 'street')
                const streetAddr = getProp(props, 'address') || getProp(props, 'street');
                const city = getProp(props, 'city');
                const state = getProp(props, 'state');

                // Build full address if we have components
                let fullAddress = streetAddr || '';
                if (city) {
                    fullAddress += (fullAddress ? ', ' : '') + city;
                }
                if (state) {
                    fullAddress += (fullAddress ? ', ' : '') + state;
                }

                if (name) {
                    // Store name/address on entity for dynamic label updates
                    entity._markerName = name;
                    entity._markerAddress = fullAddress || null;

                    // Create label as separate entity (same pattern as chevron)
                    // This ensures Cesium properly tracks property changes for pixelOffset updates
                    const labelEntity = dataSource.entities.add({
                        position: entity.position,
                        label: {
                            text: name.toUpperCase(),
                            font: '10px Nunito, sans-serif',
                            fillColor: Cesium.Color.fromCssColorString('#002868'),
                            outlineColor: Cesium.Color.fromCssColorString('#002868'),
                            outlineWidth: 0,
                            style: Cesium.LabelStyle.FILL,
                            verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                            pixelOffset: new Cesium.Cartesian2(0, -(style.size / 2 + 4)),
                            backgroundColor: Cesium.Color.WHITE.withAlpha(0.8),
                            backgroundPadding: new Cesium.Cartesian2(4, 2),
                            showBackground: true,
                            show: false,  // Hidden by default - shown on hover
                            disableDepthTestDistance: 0
                        }
                    });
                    entity._labelEntity = labelEntity;
                    labelEntity._isLabel = true;  // Mark to skip in picking

                    // Create companion entity for downward chevron under the marker icon
                    const chevronEntity = dataSource.entities.add({
                        position: entity.position,
                        label: {
                            text: '▼',
                            font: '8px sans-serif',
                            fillColor: color.withAlpha(0.9),
                            outlineWidth: 0,
                            style: Cesium.LabelStyle.FILL,
                            verticalOrigin: Cesium.VerticalOrigin.TOP,
                            horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
                            pixelOffset: new Cesium.Cartesian2(0, style.size / 2 + 1),
                            show: false,
                            disableDepthTestDistance: 0
                        }
                    });
                    // Link chevron to main entity for hover toggling
                    entity._chevronEntity = chevronEntity;
                    chevronEntity._isChevron = true;  // Mark so we can skip it in picking
                }
            }
        });

        console.log(`Applied marker style '${domainKey}': ${styledCount} markers styled, icon=${style.icon}, color=${style.color}`);

        // Debug: Log first entity properties if any exist
        if (dataSource.entities.values.length > 0) {
            const firstEntity = dataSource.entities.values[0];
            console.log(`  First entity has: position=${!!firstEntity.position}, billboard=${!!firstEntity.billboard}, point=${!!firstEntity.point}, label=${!!firstEntity.label}`);
            if (firstEntity._markerName) {
                console.log(`  First entity name: "${firstEntity._markerName}"`);
            } else {
                // Debug: List available properties
                const props = firstEntity.properties;
                if (props) {
                    const propNames = props.propertyNames || Object.keys(props);
                    console.log(`  First entity property names:`, propNames);
                } else {
                    console.log(`  First entity has NO properties object`);
                }
            }
        }
    }

    // ===================================
    // INITIATE ASSET LOADING
    // ===================================
    // Async initialization with background state preloading
    // Simplified for ellipsoid-only rendering (no terrain/3D buildings)
    async function initializeApplication() {
        // Vessel: the US/FIPS asset-id loaders (juvenile courts, CAC, wraparound,
        // private agencies) and the all-state background preloader are removed.
        // The worldwide globe renders from the base Cesium Viewer (Stadia imagery);
        // content-ID domain layers load from domain-assets.json (empty until Phase 1+).
        // Boot baseline: country outlines on (ambient world) - fire-and-forget
        // so a boundary fetch hiccup can't stall the loading overlay.
        vvShowAmbientWorld().catch(() => {});
        try {
            await Promise.all([ensureUapLayer('WGV'), ensureUapLayer('INST')]);
        } catch (e) { console.warn('[VegaVault] boot layer skipped:', e); }
        hideLoadingOverlay();
        vvInstallRevealOnZoom();
        // Attract mode half 2: ambient orbit tracks (space.js loads deferred -
        // retry once if it hasn't evaluated yet).
        // D1: ONE Earth-orbit representative at boot, not five. The GEO-OW-EO card
        // still arms the full set — that card's subject IS the orbital regime.
        // PERSISTENT since D-067 (was showAmbientOrbits({limit:1}), an attract
        // layer cleared on first navigation): the boot track now carries the
        // EARTH ORBIT folder chip + count, and returns whenever the camera
        // pulls back out — the same lifecycle as the nation folders.
        const armOrbits = () => window.VVSpace && window.VVSpace.initEarthOrbitWorld && window.VVSpace.initEarthOrbitWorld();
        if (!armOrbits()) setTimeout(armOrbits, 1000);
        // The Moon beside Earth: mini-moon sphere + folder chip + orbit ring +
        // the 13 Apollo-site pins, all persistent (D-066). Same deferred retry.
        const armLunar = () => window.VVSpace && window.VVSpace.initLunarWorld && window.VVSpace.initLunarWorld();
        if (!armLunar()) setTimeout(armLunar, 1000);
    }

    // Start initialization after a brief delay for viewer setup
    setTimeout(() => {
        initializeApplication();
    }, 500);

    // ===================================
    // BOOT SOURCE FOLDERS (2026-07-16)
    // One folder marker per reporting government, sitting at its agency's
    // seat and carrying that source's LIVE record count (vw_region_dashboard;
    // totals are never hardcoded). Far-zoom only - they are catalog-level
    // navigation, not record pins - and clicking one opens the same target
    // as the dashboard's Governments rows (agency card; Canada falls back to
    // its country card until an LAC institution row exists).
    // ===================================
    const VV_DASH_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNkcnVlb2hlZHh2bWFndHJmbWZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MTU1NzYsImV4cCI6MjA5OTQ5MTU3Nn0.9p-uF8NSf7RVDE28dtb8zzNaF97sbRpR0drSYlW3U5A';
    const VV_SOURCE_FOLDERS = [
        { iso: 'US', gislink: 'GOV:US:INST-0013', lng: -77.02, lat: 38.90, color: '#99CCFF', keys: ['war-gov', 'blue-book'] },
        { iso: 'FR', gislink: 'GOV:FR:INST-0028', lng: 1.44,  lat: 43.60, color: '#99CCFF', keys: ['geipan'] },
        { iso: 'CA', gislink: 'GEO-CA',    lng: -75.70, lat: 45.42, color: '#99CCFF', keys: ['canada-lac'] },
        { iso: 'IT', gislink: 'GOV:IT:INST-0033', lng: 12.49, lat: 41.93, color: '#99CCFF', keys: ['italy-am'] },
        // INST-0030, not INST-0053: 0053 is JAPAN's "Ministry of Defense UAP
        // protocol" (Tokyo, 139.73/35.69). The uk-tna archive holder is the MoD
        // "UFO desk" (London, defunct 2009) — a folder sitting in London must
        // not open a Tokyo card (invariant 2).
        { iso: 'GB', gislink: 'GOV:GB:INST-0030', lng: -0.13, lat: 51.50, color: '#99CCFF', keys: ['uk-tna'] },
        // Chile was missing entirely though chile-sefaa is a live source with
        // 249 mapped records. Coordinates are INST-0043's own (SEFAA/DGAC,
        // Santiago) — read from institutions.geojson, not invented.
        { iso: 'CL', gislink: 'GOV:CL:INST-0043', lng: -70.79, lat: -33.39, color: '#99CCFF', keys: ['chile-sefaa'] },
    ];
    function vvFolderCountDataUrl(count) {
        const label = Number(count).toLocaleString('en-US');
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="96" viewBox="0 0 30 24">' +
            '<path d="M25 22a2.5 2.5 0 0 0 2.5-2.5V7.5A2.5 2.5 0 0 0 25 5h-9.6a2.5 2.5 0 0 1-2.1-1.1l-.9-1.3A2.5 2.5 0 0 0 10.3 1.5H5A2.5 2.5 0 0 0 2.5 4v15.5A2.5 2.5 0 0 0 5 22Z" fill="rgba(20,22,26,0.88)" stroke="white" stroke-width="1.4" stroke-linejoin="round"/>' +
            '<text x="15" y="16.6" text-anchor="middle" font-family="Consolas,Menlo,monospace" font-weight="700" font-size="6.4" fill="white">' + label + '</text></svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
    async function vvShowSourceFolders() {
        try {
            const res = await fetch('https://sdrueohedxvmagtrfmfd.supabase.co/rest/v1/vw_region_dashboard?geo_code=eq.WORLD&limit=1', {
                headers: { apikey: VV_DASH_ANON, Authorization: 'Bearer ' + VV_DASH_ANON },
            });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const rows = await res.json();
            const bySource = (rows[0] && rows[0].by_source) || {};
            for (const def of VV_SOURCE_FOLDERS) {
                const count = def.keys.reduce((n, k) => n + (bySource[k] || 0), 0);
                if (!count || viewer.entities.getById('vv-srcfolder-' + def.iso)) continue;
                viewer.entities.add({
                    id: 'vv-srcfolder-' + def.iso,
                    position: Cesium.Cartesian3.fromDegrees(def.lng, def.lat),
                    properties: { gislink: def.gislink },
                    billboard: {
                        image: vvFolderCountDataUrl(count),
                        width: 60, height: 48,
                        color: Cesium.Color.fromCssColorString(def.color),
                        verticalOrigin: Cesium.VerticalOrigin.BOTTOM,
                        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                        disableDepthTestDistance: 0,
                        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(6.5e6, 1e12),
                    },
                });
            }
            console.log('[VegaVault] source folders armed');
        } catch (e) { console.warn('[VegaVault] source folders unavailable:', e); }
    }
    // NOT called at boot any more (Troy, 2026-07-23: "the old color folders are
    // still visible on the globe; it should only have the new ones"). The
    // per-source colored chips duplicated the neutral nation folders' story —
    // two folder vocabularies on one globe read as clutter. The function stays
    // for the GEO-OW-EO card path should a source view ever want it back.

    // NATION BLOBS (Troy, 2026-07-21) — one folder per country of INCIDENT,
    // carrying the number of records that happened there. This is the boot answer
    // to "where did these happen", the same axis as the catalog card's nation
    // panel (D-047). Deliberately NOT the reporting axis: the six source folders
    // above already carry that, which is why these are PUTTY and not a reporting
    // hue — a blob must never be misread as "this country reported these".
    //
    // ON INVARIANT 1 (read before calling this an invented coordinate): the
    // position is the centre of the country's OWN bounds from regions.json — a
    // label anchor for an aggregate, the way a country name is set on a paper
    // map. It asserts nothing about any individual sighting, it is not a record
    // pin, and clicking it opens the COUNTRY card, never a record. The records
    // inside it keep their own coordinates and their own honesty treatment.
    // Folder art with the country's FLAG inlined above the count (Troy,
    // 2026-07-23). The flag SVG must be embedded as a data URI: an SVG used as
    // a billboard image loads via <img> semantics, which refuse EXTERNAL
    // references inside the document — a plain href="flags/flag-CA.svg" would
    // silently render an empty box. Fetch is same-origin and cached per ISO.
    const vvFlagB64Cache = {};
    async function vvNationFolderDataUrl(count, iso) {
        let flag = '';
        // iso null = a folder with no nation (the ocean folders): a wave glyph
        // stands in for the flag, and no flag fetch happens (2026-07-25).
        if (!iso) {
            flag = '<path d="M5 8.8c1.6-1.4 3.2-1.4 4.8 0s3.2 1.4 4.8 0 3.2-1.4 4.8 0 3.2 1.4 4.8 0" fill="none" ' +
                'stroke="#99CCFF" stroke-width="1.6" stroke-linecap="round"/>' +
                '<path d="M5 13.2c1.6-1.4 3.2-1.4 4.8 0s3.2 1.4 4.8 0 3.2-1.4 4.8 0 3.2 1.4 4.8 0" fill="none" ' +
                'stroke="#99CCFF" stroke-width="1.6" stroke-linecap="round"/>';
        }
        try {
            if (iso && !(iso in vvFlagB64Cache)) {
                const res = await fetch('flags/flag-' + iso + '.svg');
                vvFlagB64Cache[iso] = res.ok
                    ? btoa(unescape(encodeURIComponent(await res.text())))
                    : null;   // no flag file — folder renders without one
            }
            if (vvFlagB64Cache[iso]) {
                flag = '<image x="4" y="6" width="22" height="9" preserveAspectRatio="xMidYMid slice" ' +
                    'href="data:image/svg+xml;base64,' + vvFlagB64Cache[iso] + '"/>';
            }
        } catch (e) { /* folder without flag */ }
        const label = Number(count).toLocaleString('en-US');
        // Putty is BAKED into the art (stroke + count) rather than applied as a
        // billboard `color` tint: the tint MULTIPLIES the whole image, and a
        // putty-multiplied flag turns red fields brown. The flag must render in
        // its own colors — it is the one part of the chip that identifies.
        const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="96" viewBox="0 0 30 24">' +
            '<path d="M25 22a2.5 2.5 0 0 0 2.5-2.5V7.5A2.5 2.5 0 0 0 25 5h-9.6a2.5 2.5 0 0 1-2.1-1.1l-.9-1.3A2.5 2.5 0 0 0 10.3 1.5H5A2.5 2.5 0 0 0 2.5 4v15.5A2.5 2.5 0 0 0 5 22Z" fill="rgba(20,22,26,0.88)" stroke="#99CCFF" stroke-width="1.4" stroke-linejoin="round"/>' +
            flag +
            '<text x="15" y="20.6" text-anchor="middle" font-family="Consolas,Menlo,monospace" font-weight="700" font-size="7.6" fill="#99CCFF">' + label + '</text></svg>';
        return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }

    async function vvShowNationBlobs() {
        try {
            const idx = await getRegionsIndex();
            let n = 0;
            for (const code of Object.keys(idx)) {
                if (!/^[A-Z]{2}$/.test(code)) continue;   // countries only, not WORLD or subregions
                const r = idx[code];
                const total = r && r.counts && Number(r.counts.total);
                if (!total || !r.bounds) continue;
                if (viewer.entities.getById('vv-nation-' + code)) continue;
                // Scale the chip to the COUNTRY'S FOOTPRINT (Troy, 2026-07-23:
                // "constrained to the size of their country") — uniform 52px
                // folders drew Luxembourg as large as Russia and the boot view
                // read as a wall of identical chips. Geometric mean of the
                // bounds extent, sqrt-mapped so area differences compress into
                // a legible 26–60px range instead of a 100x one.
                const spanDeg = Math.sqrt(Math.max(0.2, (r.bounds[2] - r.bounds[0]) *
                                                        (r.bounds[3] - r.bounds[1])));
                const w = Math.round(Math.max(26, Math.min(60, 10 * Math.sqrt(spanDeg))));
                viewer.entities.add({
                    id: 'vv-nation-' + code,
                    position: Cesium.Cartesian3.fromDegrees((r.bounds[0] + r.bounds[2]) / 2,
                                                            (r.bounds[1] + r.bounds[3]) / 2),
                    // A GEO- gislink, so the existing pick routing sends a click to
                    // the country card with no special case.
                    properties: { gislink: 'GEO-' + code },
                    billboard: {
                        image: await vvNationFolderDataUrl(total, code),
                        width: w, height: Math.round(w * 42 / 52),
                        // No `color` tint — putty is baked into the art so the
                        // inlined flag keeps its own colors.
                        verticalOrigin: Cesium.VerticalOrigin.CENTER,
                        heightReference: Cesium.HeightReference.CLAMP_TO_GROUND,
                        disableDepthTestDistance: 0,
                        // Hands over to the individual pins at the SAME altitude the
                        // reveal sweep uses (VV_REVEAL_HEIGHT, 2.6e6), so a country
                        // never shows its blob and its own pins at the same time.
                        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(2.6e6, 1e12),
                    },
                });
                n++;
            }
            console.log('[VegaVault] nation blobs armed: ' + n);
        } catch (e) { console.warn('[VegaVault] nation blobs unavailable:', e); }
    }
    vvShowNationBlobs();

    // ---- OCEAN FOLDERS (Troy, 2026-07-25) ---------------------------------
    // The 41 open-water records happen where no country reaches, so they carried
    // no region and fell out of every card — findable only as pins on empty sea.
    // They now share ONE region (OC "Oceanic"); TWO folders anchor it, over the
    // Pacific and the Atlantic, so whichever hemisphere faces the camera one is
    // on screen. Both chips carry the same gislink, so either opens the one card.
    // The positions are label anchors for the aggregate (same justification as the
    // nation blobs) — every record keeps its own source coordinates (invariant 1).
    async function vvShowOceanFolders() {
        try {
            const idx = await getRegionsIndex();
            const oc = idx['OC-IW'];
            const total = oc && oc.counts && Number(oc.counts.total);
            if (!total) return;
            const DEFS = [
                { key: 'PO', lng: -150, lat: 5 },    // Pacific
                { key: 'AO', lng: -35, lat: 25 },    // Atlantic
            ];
            const image = await vvNationFolderDataUrl(total, null);
            for (const def of DEFS) {
                if (viewer.entities.getById('vv-ocean-' + def.key)) continue;
                viewer.entities.add({
                    id: 'vv-ocean-' + def.key,
                    position: Cesium.Cartesian3.fromDegrees(def.lng, def.lat),
                    properties: { gislink: 'GEO-OC-IW' },
                    billboard: {
                        image: image,
                        width: 44, height: Math.round(44 * 42 / 52),
                        verticalOrigin: Cesium.VerticalOrigin.CENTER,
                        disableDepthTestDistance: 0,
                        // Same far-zoom→pins handoff as the nation blobs.
                        distanceDisplayCondition: new Cesium.DistanceDisplayCondition(2.6e6, 1e12),
                    },
                });
            }
            console.log('[VegaVault] ocean folders armed: ' + total + ' records');
        } catch (e) { console.warn('[VegaVault] ocean folders unavailable:', e); }
    }
    vvShowOceanFolders();


    // ===================================
    // BOOT ATTRACT MODE - slow auto-pan (2026-07-16)
    //
    // The globe drifts gently until the user touches it or navigates anywhere
    // real (flyToGislink cancels via window.vvAutoPanCancel; the boot Catalog
    // card's GEO-WORLD pass-through is exempt there). Cancellation is permanent
    // for the session.
    // ===================================
    (function installBootAutoPan() {
        const RATE = Cesium.Math.toRadians(2.0);   // deg/sec of globe rotation
        // Attract mode is BOUNDED (2026-07-18). It used to have exactly three
        // exits — canvas pointerdown/wheel/touchstart, or a nav to anything but
        // GEO-WORLD/CONUS — and none of them was time. Since the boot Catalog
        // card always routes through GEO-WORLD (the exempt value), a visitor who
        // read the card without touching the canvas got a 2°/s pan and a 60×
        // clock for the life of the tab. requestRenderMode is off and the camera
        // moved every frame, so the scene could never go idle even in principle.
        // Measured before this: autoPan still alive at 7 min, three full
        // rotations. Now it self-terminates on a visible-time budget.
        const BUDGET_MS = 45000;
        let last = null, visibleMs = 0;
        function tick() {
            const now = performance.now();
            const dt = last == null ? 0 : Math.min((now - last) / 1000, 0.1);
            last = now;
            // A backgrounded tab neither pans nor spends its budget: rAF is
            // throttled there, so counting it would let a tab restored after a
            // few minutes come back to attract mode already expired — or, worse,
            // still running with a stale `last`.
            if (document.hidden) return;
            if (!dt) return;
            visibleMs += dt * 1000;
            if (visibleMs >= BUDGET_MS) { cancel(); return; }
            viewer.camera.rotate(Cesium.Cartesian3.UNIT_Z, RATE * dt);
        }
        function onVisibility() { last = null; }   // don't bank the hidden gap as one huge dt
        function cancel() {
            viewer.scene.preUpdate.removeEventListener(tick);
            ['pointerdown', 'wheel', 'touchstart'].forEach(t => viewer.scene.canvas.removeEventListener(t, cancel));
            document.removeEventListener('visibilitychange', onVisibility);
            window.vvAutoPanCancel = null;
        }
        window.vvAutoPanCancel = cancel;
        viewer.scene.preUpdate.addEventListener(tick);
        document.addEventListener('visibilitychange', onVisibility);
        ['pointerdown', 'wheel', 'touchstart'].forEach(t => viewer.scene.canvas.addEventListener(t, cancel, { passive: true }));
    })();

    /**
     * Load juvenile courts for a specific state
     * Courts are loaded from Cesium Ion or local file depending on state
     * @param {string} stateFips - 2-digit state FIPS code
     * @param {boolean} show - Whether to show courts immediately
     */
    async function loadCourtsForState(stateFips, show = false) {
        // Check if already cached
        if (courtsDataSourceCache[stateFips]) {
            const cached = courtsDataSourceCache[stateFips];
            cached.show = show;
            courtsDataSource = cached;
            console.log(`Courts for state ${stateFips} loaded from cache (${cached.entities.values.length} entities)`);
            return cached;
        }

        try {
            let dataSource;
            const assetId = juvenileCourtAssets[stateFips];

            if (assetId) {
                // Load from Cesium Ion
                const resource = await Cesium.IonResource.fromAssetId(assetId);
                dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                    clampToGround: true
                });
                console.log(`Loading courts for state ${stateFips} from Cesium Ion asset ${assetId}`);
            } else if (stateFips === '47') {
                // Tennessee - load from local file
                const courtsUrl = 'data/TN-JuvenileCourts.geojson';
                dataSource = await Cesium.GeoJsonDataSource.load(courtsUrl, {
                    clampToGround: true
                });
                console.log('Loading TN courts from local file');
            } else {
                // No courts data for this state yet
                console.log(`No juvenile court data available for state ${stateFips}`);
                return null;
            }

            dataSource.name = `judicial-${stateFips}`;
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration (unified key: 'judicial')
            await applyMarkerStyle(dataSource, 'judicial');

            // Set initial visibility
            dataSource.show = show;

            // Cache the data source
            courtsDataSourceCache[stateFips] = dataSource;
            courtsDataSource = dataSource;

            console.log(`Courts loaded for state ${stateFips}:`, dataSource.entities.values.length, 'entities');
            return dataSource;
        } catch (err) {
            console.warn(`Could not load courts data for state ${stateFips}:`, err.message);
            return null;
        }
    }

    /**
     * Load juvenile courts GeoJSON (legacy function for TN)
     * Courts persist across county switches and are always searchable
     * Courts are hidden until zoomed to county level
     */
    async function loadCourtsData() {
        // Default to Tennessee for backward compatibility
        return loadCourtsForState('47', false);
    }

    /**
     * Load CASA programs GeoJSON from Cesium Ion at startup
     * CASA programs persist across county switches and are always searchable
     * CASA markers are hidden until zoomed to county level
     * Updated 2026-06-14: National CASA refresh (917 programs from the National
     * CASA/GAL directory, geocoded, 371 IRS-BMF+ProPublica-validated EINs).
     * Supersedes 4377274 (v2, 699) and 4927940. Matches domain-assets.json casaGal.
     */
    const CASA_ION_ASSET_ID = 4940904;

    async function loadCasaData() {
        try {
            const resource = await Cesium.IonResource.fromAssetId(CASA_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'casa-programs';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration (unified key: 'casaGal')
            await applyMarkerStyle(dataSource, 'casaGal');

            // Start with CASA hidden - show only when zoomed to county level
            dataSource.show = false;

            casaDataSource = dataSource;
            console.log('CASA data loaded:', dataSource.entities.values.length, 'entities (hidden until county zoom)');

            return dataSource;
        } catch (err) {
            console.warn('Could not load CASA data:', err.message);
            return null;
        }
    }

    /**
     * Load DCS Regional Offices GeoJSON from Cesium Ion
     */
    const DCS_REGIONS_ION_ASSET_ID = 4357876;

    async function loadDcsRegionsData() {
        try {
            const resource = await Cesium.IonResource.fromAssetId(DCS_REGIONS_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'dcs-regions';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration (unified key: 'dcsRegions')
            await applyMarkerStyle(dataSource, 'dcsRegions');

            dataSource.show = false;
            dcsRegionsDataSource = dataSource;
            console.log('DCS Regions loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load DCS Regions data:', err.message);
            return null;
        }
    }

    /**
     * Load State Agencies GeoJSON from Cesium Ion
     */
    const STATE_AGENCIES_ION_ASSET_ID = 4983516;

    async function loadStateAgenciesData() {
        try {
            const resource = await Cesium.IonResource.fromAssetId(STATE_AGENCIES_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'state-agencies';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration (unified key: 'stateAgencies')
            await applyMarkerStyle(dataSource, 'stateAgencies');

            dataSource.show = false;
            stateAgenciesDataSource = dataSource;
            console.log('State Agencies loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load State Agencies data:', err.message);
            return null;
        }
    }

    /**
     * Load Judicial Organizations GeoJSON from Cesium Ion
     */
    const JUDICIAL_ION_ASSET_ID = 4357878;

    async function loadJudicialData() {
        try {
            const resource = await Cesium.IonResource.fromAssetId(JUDICIAL_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'judicial';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration
            await applyMarkerStyle(dataSource, 'judicial');

            dataSource.show = false;
            judicialDataSource = dataSource;
            console.log('Judicial Organizations loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load Judicial data:', err.message);
            return null;
        }
    }

    /**
     * Load Citizen Review Panels GeoJSON from Cesium Ion
     */
    const CRP_ION_ASSET_ID = 4357880;

    async function loadCrpData() {
        try {
            const resource = await Cesium.IonResource.fromAssetId(CRP_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'caseReview';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration (unified key: 'caseReview')
            await applyMarkerStyle(dataSource, 'caseReview');

            dataSource.show = false;
            crpDataSource = dataSource;
            console.log('CRP/JTF loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load CRP data:', err.message);
            return null;
        }
    }

    /**
     * Load Children's Advocacy Centers (CAC) GeoJSON from Cesium Ion
     * Per-state loading from domain-assets.json (replaces hardcoded CAC_ION_ASSET_ID)
     */
    async function loadCACForState(stateFips, forceShow = false) {
        // Return cached data source if already loaded
        if (cacDataSourceCache[stateFips]) {
            if (forceShow) cacDataSourceCache[stateFips].show = true;
            return cacDataSourceCache[stateFips];
        }

        // Check if asset ID exists for this state
        const assetId = cacAssets[stateFips];
        if (!assetId) {
            // No CAC data for this state
            return null;
        }

        try {
            const resource = await Cesium.IonResource.fromAssetId(assetId);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'childAdvocacy-' + stateFips;
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration (unified key: 'childAdvocacy')
            await applyMarkerStyle(dataSource, 'childAdvocacy');

            dataSource.show = forceShow;
            cacDataSourceCache[stateFips] = dataSource;

            // Also set legacy cacDataSource for backward compatibility
            cacDataSource = dataSource;

            console.log('Child Advocacy loaded for state', stateFips + ':', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load CAC for state', stateFips + ':', err.message);
            return null;
        }
    }

    /**
     * Load private agencies for a specific state from Cesium Ion
     * Per-state assets (legacy, unused)
     * @param {string} stateFips - 2-digit state FIPS code
     * @param {boolean} show - Whether to show private agencies immediately
     */
    async function loadPrivateAgenciesForState(stateFips, show = false) {
        // Check if already cached
        if (privateAgenciesDataSourceCache[stateFips]) {
            const cached = privateAgenciesDataSourceCache[stateFips];
            cached.show = show;
            privateAgenciesDataSource = cached;
            console.log(`Private Agencies for state ${stateFips} loaded from cache (${cached.entities.values.length} entities)`);
            return cached;
        }

        try {
            const assetId = privateAgencyAssets[stateFips];

            if (!assetId) {
                // No private agency data for this state yet
                console.log(`No private agency data available for state ${stateFips}`);
                return null;
            }

            const resource = await Cesium.IonResource.fromAssetId(assetId);
            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });
            console.log(`Loading private agencies for state ${stateFips} from Cesium Ion asset ${assetId}`);

            dataSource.name = `privateAgencies-${stateFips}`;
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration
            await applyMarkerStyle(dataSource, 'privateAgencies');

            // Set initial visibility
            dataSource.show = show;

            // Cache the data source
            privateAgenciesDataSourceCache[stateFips] = dataSource;
            privateAgenciesDataSource = dataSource;

            console.log(`Private Agencies loaded for state ${stateFips}:`, dataSource.entities.values.length, 'entities');
            return dataSource;
        } catch (err) {
            console.warn(`Could not load private agency data for state ${stateFips}:`, err.message);
            return null;
        }
    }

    /**
     * Legacy wrapper - loads private agencies for current state
     * Kept for backward compatibility with existing code
     */
    async function loadPlacementAgenciesData() {
        // Load for current state if available
        if (currentStateFips && privateAgencyAssets[currentStateFips]) {
            return loadPrivateAgenciesForState(currentStateFips, false);
        }
        return null;
    }

    /**
     * Load National Material Assistance markers (legacy layer, unused)
     * Asset ID 4385797 = National v9 with 241 verified addresses across 32 states - updated 2026-01-26
     * States: TN(23), TX(16), KY(14), OK(14), AZ(13), NY(11), CA(10), CT(10), WA(10), IN(9), PA(9), AL(8), GA(8), DC(8), OR(8), DE(7), MD(7), NM(7), FL(6), OH(6), SD(6), VA(5), LA(4), NJ(4), SC(4), NC(3), WY(3), MS(2), MT(2), WV(2), AR(1), ID(1)
     * Territories: GU(wiki-only), VI(wiki-only) - Census geocoder doesn't cover territories
     */
    const CLOSETS_ION_ASSET_ID = 4385797;

    async function loadClosetsData() {
        if (CLOSETS_ION_ASSET_ID === 0) {
            console.log('Material Assistance: Asset ID not configured');
            return null;
        }
        try {
            const resource = await Cesium.IonResource.fromAssetId(CLOSETS_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'closets';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration
            await applyMarkerStyle(dataSource, 'closets');

            dataSource.show = false;
            closetsDataSource = dataSource;
            console.log('Material Assistance loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load Material Assistance data:', err.message);
            return null;
        }
    }

    /**
     * Load National Applied Research Centers markers
     * Asset ID 4983518 = 64 features: 8 child welfare research centers (NDACAN NY,
     * Chapin Hall IL, Casey Family Programs WA, CFRC IL, Annie E. Casey MD, CCRC NH,
     * Child Welfare Information Gateway DC, UT SWORPS TN) + all 53 state Kids Count
     * organizations (-KC gislinks) + 3 legacy tech orgs (Urban TXT CA, Code the
     * Dream NC, and one OH org; -FCT gislinks). Supersedes 4386013 (8 only),
     * 4404476 (35), 4939675 (61), and 4941641 (re-uploaded 2026-06-24 relabeling
     * UT SWORPS 47093-AR State Agency -> Research Center).
     */
    const APPLIED_RESEARCH_ION_ASSET_ID = 4983518;

    async function loadAppliedResearchData() {
        if (APPLIED_RESEARCH_ION_ASSET_ID === 0) {
            console.log('Applied Research: Asset ID not configured');
            return null;
        }
        try {
            const resource = await Cesium.IonResource.fromAssetId(APPLIED_RESEARCH_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'appliedResearch';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration
            await applyMarkerStyle(dataSource, 'appliedResearch');

            dataSource.show = false;
            appliedResearchDataSource = dataSource;
            console.log('Applied Research loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load Applied Research data:', err.message);
            return null;
        }
    }

    /**
     * Load the national Appellate Courts layer (supreme + intermediate appellate
     * courthouses, gislink {countyFips}-AppCourt-{N}). Single national asset, like
     * applied research. 168 features across 56 jurisdictions.
     */
    const APPELLATE_COURTS_ION_ASSET_ID = 4939931;

    async function loadAppellateCourtsData() {
        if (APPELLATE_COURTS_ION_ASSET_ID === 0) {
            console.log('Appellate Courts: Asset ID not configured');
            return null;
        }
        try {
            const resource = await Cesium.IonResource.fromAssetId(APPELLATE_COURTS_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'appellateCourts';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            await applyMarkerStyle(dataSource, 'appellateCourts');

            dataSource.show = false;
            appellateCourtsDataSource = dataSource;
            console.log('Appellate Courts loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load Appellate Courts data:', err.message);
            return null;
        }
    }

    /**
     * Load the national Court Improvement layer: each jurisdiction's Court
     * Improvement Program (CIP, gislink {fips}-CIP) + its Council of Juvenile/
     * Family Court Judges ({fips}-CJC). Single national asset. 64 features.
     */
    const COURT_IMPROVEMENT_ION_ASSET_ID = 4940753;

    async function loadCourtImprovementData() {
        if (COURT_IMPROVEMENT_ION_ASSET_ID === 0) {
            console.log('Court Improvement: Asset ID not configured');
            return null;
        }
        try {
            const resource = await Cesium.IonResource.fromAssetId(COURT_IMPROVEMENT_ION_ASSET_ID);

            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });

            dataSource.name = 'courtImprovement';
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            await applyMarkerStyle(dataSource, 'courtImprovement');

            dataSource.show = false;
            courtImprovementDataSource = dataSource;
            console.log('Court Improvement loaded:', dataSource.entities.values.length, 'entities');

            return dataSource;
        } catch (err) {
            console.warn('Could not load Court Improvement data:', err.message);
            return null;
        }
    }

    /**
     * Load wraparound services for a specific state from Cesium Ion
     * Similar to loadCourtsForState() - loads per-state assets from domain-assets.json
     * @param {string} stateFips - 2-digit state FIPS code
     * @param {boolean} show - Whether to show wraparounds immediately
     */
    async function loadWraparoundsForState(stateFips, show = false) {
        // Check if already cached
        if (wraparoundsDataSourceCache[stateFips]) {
            const cached = wraparoundsDataSourceCache[stateFips];
            cached.show = show;
            wraparoundsDataSource = cached;
            console.log(`Wraparounds for state ${stateFips} loaded from cache (${cached.entities.values.length} entities)`);
            return cached;
        }

        try {
            const assetId = wraparoundAssets[stateFips];

            if (!assetId) {
                // No wraparound data for this state yet
                console.log(`No wraparound data available for state ${stateFips}`);
                return null;
            }

            // Load from Cesium Ion
            const resource = await Cesium.IonResource.fromAssetId(assetId);
            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                clampToGround: true
            });
            console.log(`Loading wraparounds for state ${stateFips} from Cesium Ion asset ${assetId}`);

            dataSource.name = `wraparounds-${stateFips}`;
            dataSource.show = false;   // hide until custom styling + per-entity hide completes (prevents default blue-pin flash)
            await viewer.dataSources.add(dataSource);

            // Apply custom marker style from configuration
            await applyMarkerStyle(dataSource, 'wraparounds');

            // Set initial visibility
            dataSource.show = show;

            // Cache the data source
            wraparoundsDataSourceCache[stateFips] = dataSource;
            wraparoundsDataSource = dataSource;

            console.log(`Wraparounds loaded for state ${stateFips}:`, dataSource.entities.values.length, 'entities');
            return dataSource;
        } catch (err) {
            console.warn(`Could not load wraparound data for state ${stateFips}:`, err.message);
            return null;
        }
    }

    /**
     * Legacy wrapper - loads wraparounds for current state
     * Kept for backward compatibility with existing code
     */
    async function loadWraparoundsData() {
        // Load for current state if available
        if (currentStateFips && wraparoundAssets[currentStateFips]) {
            return loadWraparoundsForState(currentStateFips, false);
        }
        return null;
    }

    // Zoom threshold for showing/loading domain markers (courts, CASA)
    // County-level zoom for markers to appear (reduced 20% from original 180km)
    const DOMAIN_VISIBILITY_THRESHOLD = 144000;  // 144km altitude

    // Track if domain layers have been loaded (lazy loading)
    let domainLayersLoaded = false;

    // ===================================
    // SINGLE-ACTIVE-MARKER CONTROLLER
    // All domain markers load hidden (entity.show = false). Exactly one marker is
    // shown at a time, and only in response to a wiki card selection. This keeps the
    // globe clean and means the default blue GeoJSON pins are never visible.
    // ===================================
    let activeMarkerEntity = null;

    function hideActiveMarker() {
        if (activeMarkerEntity) {
            activeMarkerEntity.show = false;
            if (activeMarkerEntity._labelEntity && activeMarkerEntity._labelEntity.label) {
                activeMarkerEntity._labelEntity.label.show = false;
            }
            if (activeMarkerEntity._chevronEntity && activeMarkerEntity._chevronEntity.label) {
                activeMarkerEntity._chevronEntity.label.show = false;
            }
            activeMarkerEntity = null;
        }
    }
    window.hideActiveMarker = hideActiveMarker;

    function showOnlyMarker(entity) {
        if (!entity) return;
        hideActiveMarker();
        entity.show = true;
        activeMarkerEntity = entity;
    }

    // ===================================
    // MARKER SCALING & SPREADING
    // Dynamic marker sizing and collision avoidance
    // ===================================
    const MARKER_BASE_SIZE = 26;           // Base size for all markers (20% smaller than original 32)
    const MARKER_FULL_SCALE_ALT = 20000;   // 20km - markers at full size
    const MARKER_MIN_SCALE = 0.4;          // Minimum scale factor at max altitude
    const MARKER_SPREAD_THROTTLE = 200;    // ms between spread calculations (higher = less jitter)
    const MARKER_MIN_DIST_MULT = 0.55;     // Multiplier for min distance (lower = closer together)
    const MARKER_SPREAD_DAMPING = 0.5;     // Damping factor for smooth transitions (0-1)
    let lastSpreadTime = 0;
    let lastMarkerOffsets = new Map();     // Store previous offsets for damping

    // Calculate marker scale based on camera altitude
    function getMarkerScale(altitude) {
        if (altitude <= MARKER_FULL_SCALE_ALT) return 1.0;
        if (altitude >= DOMAIN_VISIBILITY_THRESHOLD) return MARKER_MIN_SCALE;
        // Linear interpolation
        const t = (altitude - MARKER_FULL_SCALE_ALT) / (DOMAIN_VISIBILITY_THRESHOLD - MARKER_FULL_SCALE_ALT);
        return 1.0 - (t * (1.0 - MARKER_MIN_SCALE));
    }

    // Get all visible markers with their screen positions
    function getMarkerScreenPositions() {
        // Include all cached court data sources
        const courtSources = Object.values(courtsDataSourceCache);
        const dataSources = [
            ...courtSources, casaDataSource, dcsRegionsDataSource,
            stateAgenciesDataSource, judicialDataSource, crpDataSource, cacDataSource
        ];
        const markers = [];
        const currentTime = viewer.clock.currentTime;

        dataSources.forEach(ds => {
            if (!ds || !ds.show) return;
            ds.entities.values.forEach(entity => {
                if (!entity.position || !entity.billboard) return;
                // Only consider markers that are actually shown. With the single-active
                // -marker model every other marker is hidden (entity.show = false) and
                // must not influence spread/scaling of the one visible marker.
                if (entity.show === false) return;
                const pos = entity.position.getValue(currentTime);
                if (!pos) return;
                const screenPos = Cesium.SceneTransforms.wgs84ToWindowCoordinates(viewer.scene, pos);
                if (screenPos) {
                    markers.push({
                        entity,
                        screenPos,
                        offsetX: 0,
                        offsetY: 0
                    });
                }
            });
        });
        return markers;
    }

    // Force-based spreading to avoid marker overlap
    function spreadMarkers(markers, scale) {
        if (markers.length < 2) return;

        const scaledSize = MARKER_BASE_SIZE * scale;
        // Minimum distance - use configurable multiplier
        const minDistance = scaledSize * MARKER_MIN_DIST_MULT;

        // Initialize offsets from previous values (for damping) or zero
        markers.forEach(m => {
            const entityId = m.entity.id;
            const prev = lastMarkerOffsets.get(entityId);
            if (prev) {
                m.offsetX = prev.x;
                m.offsetY = prev.y;
            } else {
                m.offsetX = 0;
                m.offsetY = 0;
            }
        });

        // Fewer iterations - damping handles convergence over time
        for (let iter = 0; iter < 3; iter++) {
            for (let i = 0; i < markers.length; i++) {
                for (let j = i + 1; j < markers.length; j++) {
                    const ax = markers[i].screenPos.x + markers[i].offsetX;
                    const ay = markers[i].screenPos.y + markers[i].offsetY;
                    const bx = markers[j].screenPos.x + markers[j].offsetX;
                    const by = markers[j].screenPos.y + markers[j].offsetY;

                    const dx = bx - ax;
                    const dy = by - ay;
                    const dist = Math.sqrt(dx * dx + dy * dy);

                    if (dist < minDistance && dist > 0.1) {
                        const overlap = (minDistance - dist) / 2 * MARKER_SPREAD_DAMPING;
                        const nx = dx / dist;
                        const ny = dy / dist;
                        markers[i].offsetX -= nx * overlap;
                        markers[i].offsetY -= ny * overlap;
                        markers[j].offsetX += nx * overlap;
                        markers[j].offsetY += ny * overlap;
                    } else if (dist <= 0.1) {
                        // Markers at exact same position - push apart in a circle pattern
                        const angle = (i * 2.4) + (j * 0.5);  // Golden angle spread
                        const pushDist = minDistance * MARKER_SPREAD_DAMPING;
                        markers[i].offsetX -= Math.cos(angle) * pushDist;
                        markers[i].offsetY -= Math.sin(angle) * pushDist;
                        markers[j].offsetX += Math.cos(angle) * pushDist;
                        markers[j].offsetY += Math.sin(angle) * pushDist;
                    }
                }
            }
        }

        // Store offsets for next frame (damping continuity)
        markers.forEach(m => {
            lastMarkerOffsets.set(m.entity.id, { x: m.offsetX, y: m.offsetY });
        });
    }

    // Apply scale and offset to marker billboards
    function applyMarkerScaleAndOffset(markers, scale) {
        markers.forEach(m => {
            const billboard = m.entity.billboard;
            if (!billboard) return;

            // Use consistent base size (ignore cached _originalSize for fresh sizing)
            const newSize = MARKER_BASE_SIZE * scale;
            billboard.width = newSize;
            billboard.height = newSize;

            // Apply pixel offset for spreading
            billboard.pixelOffset = new Cesium.Cartesian2(m.offsetX, m.offsetY);

            // Update label offset to match new billboard size (4px above icon top edge)
            if (m.entity._labelEntity && m.entity._labelEntity.label) {
                m.entity._labelEntity.label.pixelOffset = new Cesium.Cartesian2(
                    m.offsetX, m.offsetY - (newSize / 2 + 4)
                );
            }

            // Update chevron offset (1px below icon bottom edge)
            if (m.entity._chevronEntity && m.entity._chevronEntity.label) {
                m.entity._chevronEntity.label.pixelOffset = new Cesium.Cartesian2(
                    m.offsetX,
                    m.offsetY + (newSize / 2 + 1)
                );
            }
        });
    }

    // Main function to update marker scaling and spreading
    function updateMarkerClustering(cameraHeight) {
        const now = Date.now();

        // Throttle calculations
        if (now - lastSpreadTime < MARKER_SPREAD_THROTTLE) return;
        lastSpreadTime = now;

        const scale = getMarkerScale(cameraHeight);
        const markers = getMarkerScreenPositions();

        if (markers.length === 0) return;

        // Always spread markers to avoid overlap
        spreadMarkers(markers, scale);
        applyMarkerScaleAndOffset(markers, scale);
    }

    // Add zoom listener to show/hide AND lazy-load domain layers based on altitude
    function setupDomainZoomListener() {
        viewer.scene.postRender.addEventListener(() => {
            const cameraHeight = viewer.camera.positionCartographic.height;
            const shouldShow = cameraHeight < DOMAIN_VISIBILITY_THRESHOLD;

            // Lazy load domain layers on first zoom to county level.
            // Layers load HIDDEN (every marker entity.show = false via applyMarkerStyle);
            // individual markers are revealed one at a time by wiki selection through
            // showOnlyMarker(). There is intentionally no altitude-based show/hide of
            // whole layers anymore.
            if (shouldShow && !domainLayersLoaded) {
                domainLayersLoaded = true;
                console.log('Loading domain layers (first zoom to county level)');
                loadCourtsData();
                loadCasaData();
                loadDcsRegionsData();
                loadStateAgenciesData();
                loadJudicialData();
                loadCrpData();
                loadPlacementAgenciesData();
                loadClosetsData();
                loadAppliedResearchData();
                loadAppellateCourtsData();
                loadCourtImprovementData();
                loadWraparoundsData();
            }

            // Update marker scaling and spreading based on altitude.
            // No-op unless 2+ markers are visible; with the single-active-marker model
            // it simply keeps the one shown marker correctly sized.
            if (shouldShow) {
                updateMarkerClustering(cameraHeight);
            }
        });
    }

    // Initialize domain zoom listener after viewer is ready
    // Vessel/VegaVault: the legacy zoom-gated loaders are retired
    // (setupDomainZoomListener no longer scheduled — its 12 Ion assets are gone).
    
    // ===================================
    // EVENT HANDLERS
    // User interaction management
    // ===================================
    // A tag-pill menu (finder dropdown or "Pick State" / "Select County" selector)
    // lives in the wiki iframe. When one is open, a tap on the map should ONLY
    // dismiss it — not also navigate. The wiki posts 'wiki-dropdown-state' whenever
    // a menu opens or closes; we mirror that here, latch it at pointerdown, and
    // swallow the matching LEFT_CLICK so the next tap is what moves the user.
    let wikiDropdownOpen = false;
    let swallowNextMapClick = false;
    window.addEventListener('message', function (event) {
        if (event.data && event.data.type === 'wiki-dropdown-state') {
            wikiDropdownOpen = !!event.data.open;
        }
    });

    const handler = new Cesium.ScreenSpaceEventHandler(viewer.scene.canvas);

    // Click handler for entities - bidirectional navigation
    // Bare-globe tap: resolve the country (or US state / FR département) under
    // the cursor via client-side point-in-polygon and open its region card —
    // the globe is clickable everywhere, not only where a region polygon
    // happens to be painted. Off-globe (stars) resolves nothing.
    // PICK PRIORITY (Troy, 2026-07-21 — "clicking a marker should open that
    // marker, not the region first"). There were TWO independent causes of that,
    // and neither was in the routing code, which is why it looked like a flyto bug:
    //  1. scene.pick() returns only the topmost primitive under ONE pixel, and a
    //     record marker is a 22px billboard. A near-miss returned nothing at all
    //     and fell into the empty-space branch — which resolves a REGION and flies
    //     to it. The wandering pins (vvMarkerMotion) made the miss more likely.
    //  2. A cluster primitive's id is an ARRAY of entities, not an entity with a
    //     gislink, so every cluster click ALSO failed the id test and fell to the
    //     region path. Clicking a cluster could never reach anything inside it.
    // drillPick over a widened box returns everything under the tap; we then choose
    // deliberately instead of taking whatever happened to be on top.
    const PICK_BOX = 14;   // px — forgiving for touch, tight enough not to steal clicks
    function pickAt(position) {
        let list = [];
        try {
            list = viewer.scene.drillPick(position, 12, PICK_BOX, PICK_BOX) || [];
        } catch (e) {
            const one = viewer.scene.pick(position);
            list = Cesium.defined(one) ? [one] : [];
        }
        let marker = null, cluster = null, region = null;
        for (const p of list) {
            if (!Cesium.defined(p) || !p.id) continue;
            if (Array.isArray(p.id)) { if (!cluster) cluster = p.id; continue; }
            const e = p.id;
            const g = getEntityGislink(e);
            if (!g) continue;
            if (/^GEO-/.test(g)) { if (!region) region = e; continue; }
            if (!marker) marker = e;
        }
        return { marker: marker, cluster: cluster, region: region };
    }

    // A folder blob zooms to what it holds. Previously a cluster click did
    // nothing useful (it opened whatever region was underneath).
    function flyToCluster(entities) {
        try {
            const time = viewer.clock.currentTime;
            const pts = entities
                .map(function (e) { return e.position && e.position.getValue(time); })
                .filter(Boolean);
            if (!pts.length) return;
            const sphere = Cesium.BoundingSphere.fromPoints(pts);
            viewer.camera.flyToBoundingSphere(sphere, {
                duration: 1.2,
                offset: new Cesium.HeadingPitchRange(0, VV_NADIR, Math.max(sphere.radius * 3.0, 40000)),
            });
        } catch (e) { console.warn('[VegaVault] cluster fly failed:', e); }
    }

    function resolveBareGlobeClick(position) {
        const cart = viewer.camera.pickEllipsoid(position, viewer.scene.globe.ellipsoid);
        if (!cart) return;
        const c = Cesium.Cartographic.fromCartesian(cart);
        const lat = Cesium.Math.toDegrees(c.latitude);
        const lng = Cesium.Math.toDegrees(c.longitude);
        vvResolveRegion(lat, lng).then(r => {
            if (!r || !r.iso) return;
            // NO MORE TWO-STEP DRILL (Troy, 2026-07-21 — "clicking a state or
            // France subregion should open that subregion"). This used to require
            // the country to be focused FIRST — `r.sub && vvFocusedCountry ===
            // r.iso` — so the first click on a US state opened the whole country
            // and you had to click the same spot again. Now a resolvable
            // subregion IS the target, and flyToGislink brings the country card in
            // collapsed beneath it so the context is not lost.
            // Note this is naturally progressive: r.sub is only non-null once that
            // country's subregion layer has loaded, so a first click at world
            // level still lands on the country.
            const target = r.sub || r.iso;
            // D3: a region with no records is not a destination. Gate the CLICK,
            // not the geometry — transparent ground geometry stays pickable, and
            // the retention fix (:757+) forbids flipping show to hide it.
            if (!vvHasRecords(target)) { vvNoticeNoRecords(target); return; }
            flyToGislink('GEO-' + target);
        }).catch(e => console.warn('[VegaVault] click region resolve failed:', e));
    }

    handler.setInputAction(function onMouseClick(movement) {
        // If this tap dismissed an open wiki menu (latched at pointerdown), consume
        // it here — close the menu only, and leave navigation for the next tap.
        if (swallowNextMapClick) { swallowNextMapClick = false; return; }
        const hit = pickAt(movement.position);

        // IN THE LUNAR VIEW, A TAP ON EARTH COMES HOME (Troy, 2026-07-24:
        // "tapping earth when in moon mode does not return... the globe tap
        // should bring it back"). Before this, an Earth tap from the Moon
        // only returned if it happened to land on a country WITH records —
        // open ocean resolved to nothing and a records-less country raised
        // the D3 toast, both leaving the user stranded at the Moon. Now: any
        // tap that reaches Earth — polygon, bare ellipsoid, records or not —
        // returns to the world view. Lunar entities keep their own routes,
        // and a country with records still navigates straight to its card
        // (which exits the lunar view anyway).
        if (window.VVSpace && window.VVSpace.activeMode &&
            window.VVSpace.activeMode() === 'lunar' && !hit.marker && !hit.cluster) {
            const regionGis = hit.region ? String(getEntityGislink(hit.region) || '') : '';
            const regionCode = regionGis.replace(/^GEO-/, '');
            if (!regionGis) {
                if (viewer.camera.pickEllipsoid(movement.position, viewer.scene.globe.ellipsoid)) {
                    flyToGislink('GEO-WORLD');
                    return;
                }
            } else if (!/^OW-/.test(regionCode) && !vvHasRecords(regionCode)) {
                flyToGislink('GEO-WORLD');
                return;
            }
        }

        // 1. A MARKER BEATS EVERYTHING UNDER IT. This is the whole fix: a record
        //    pin sits on top of its own country polygon, so under the old
        //    topmost-only pick the polygon won any time the tap was a few pixels
        //    off the 22px billboard.
        if (hit.marker) {
            const gislink = getEntityGislink(hit.marker);
            if (gislink && /^GOV:/.test(gislink)) { flyToGislink(gislink); return; }
            if (gislink) {
                // Route a record through flyToGislink, not navigateWikiByGislink:
                // the latter only opened the card and left the globe where it was,
                // so a marker click and a deep link to the same record behaved
                // differently. One path now.
                if (uapPrefixOf(gislink)) flyToGislink(gislink);
                else navigateWikiByGislink(gislink);
            }
            if ((hit.marker.billboard || hit.marker.point) && hit.marker.properties) {
                viewer.selectedEntity = hit.marker;
            }
            return;
        }

        // 2. A CLUSTER EXPANDS. It holds records, so it must not fall through to
        //    the region beneath it — that was the old behaviour and it made the
        //    folder blobs feel inert.
        if (hit.cluster && hit.cluster.length) { flyToCluster(hit.cluster); return; }

        // 3. A REGION POLYGON: full GIS navigation — paint the focus
        //    (showRegionScene), fly the camera, AND open the wiki card, exactly
        //    like arriving via a flyto-record deep link.
        if (hit.region) {
            const gislink = getEntityGislink(hit.region);
            // Hidden region layers are alpha-0 paint, not show=false (the
            // retention fix), so their geometry may still be picked: an invisible
            // boundary must not steal the click. Resolve as a bare-globe tap.
            const owner = hit.region.entityCollection && hit.region.entityCollection.owner;
            if (owner && owner._vvVisible === false) {
                resolveBareGlobeClick(movement.position);
                return;
            }
            // D3: a record-less region is painted recessive and is not a
            // destination — clicking its polygon says so rather than flying nowhere.
            const geoCode = String(gislink).replace(/^GEO-/, '');
            // Off-world buckets (OW-EO/LO/LS/OS) are wiki-side display groupings,
            // not rows in regions.json — that file holds WORLD plus Earth ISO
            // codes and nothing else. So vvHasRecords() rejected EVERY off-world
            // click and fired the toast instead of the flight, which silently
            // broke the Moon marker and the ambient orbit tracks even though both
            // set a gislink specifically to be clickable. They are always
            // destinations; the record-less-region rule is about Earth polygons.
            if (!/^OW-/.test(geoCode) && !vvHasRecords(geoCode)) { vvNoticeNoRecords(geoCode); return; }
            flyToGislink(gislink);
            return;
        }

        // 4. Bare globe — deselect any active county, then resolve by position.
        if (currentCountyFips) {
            console.log('Empty click - deselecting county:', currentCountyFips);
            clearCountyHighlight();
            currentCountyFips = null;
        }
        resolveBareGlobeClick(movement.position);
    }, Cesium.ScreenSpaceEventType.LEFT_CLICK);

    // Tapping anywhere on the map dismisses any open wiki tag-pill menu — the
    // state/county selector ("Pick State" / "Select County") and the finder
    // dropdowns. Those menus live in the wiki iframe, so a tap on the Cesium
    // canvas never reaches their own outside-click handlers; post a message so
    // the wiki closes them. pointerdown (not click) closes the menu the instant
    // the map is touched — including the start of a pan/rotate — matching the
    // wiki's own pointerdown dismissal.
    viewer.scene.canvas.addEventListener('pointerdown', function () {
        // Latch whether a wiki menu was open at the instant of this tap, so the
        // LEFT_CLICK it generates dismisses the menu without also navigating.
        // Overwrite (not OR) each time, so a pan/rotate that produces no click
        // never leaves a stale latch for the next genuine tap.
        swallowNextMapClick = wikiDropdownOpen;
        const wikiIframe = document.getElementById('wikiFrame');
        if (wikiIframe && wikiIframe.contentWindow) {
            wikiIframe.contentWindow.postMessage({ type: 'close-dropdowns' }, '*');
        }
    });

    // Hover handler for cursor feedback and label display
    // Shows name on hover; includes address at street level (<500m)
    const STREET_LEVEL_THRESHOLD = 500;  // meters

    handler.setInputAction(function onMouseMove(movement) {
        const pickedFeature = viewer.scene.pick(movement.endPosition);

        // Hide previous hover label and chevron
        if (hoveredEntity && hoveredEntity._labelEntity && hoveredEntity._labelEntity.label) {
            hoveredEntity._labelEntity.label.show = false;
            if (hoveredEntity._chevronEntity && hoveredEntity._chevronEntity.label) {
                hoveredEntity._chevronEntity.label.show = false;
            }
        }

        if (Cesium.defined(pickedFeature) && pickedFeature.id) {
            const entity = pickedFeature.id;

            // Skip companion entities - they're not main markers
            if (entity._isChevron || entity._isLabel) {
                document.body.style.cursor = 'default';
                return;
            }

            document.body.style.cursor = 'pointer';

            // Show label on hover for markers with labels
            if (entity._labelEntity && entity._labelEntity.label && (entity.billboard || entity.point)) {
                // Check camera altitude to decide whether to show address
                // (Using ellipsoid height directly - no terrain)
                const altitudeAboveGround = viewer.camera.positionCartographic.height;

                // Update label text: name only at distance, name+address at street level
                if (entity._markerName) {
                    if (altitudeAboveGround < STREET_LEVEL_THRESHOLD && entity._markerAddress) {
                        // Wrap address to 2 lines: street on one line, city/state on second
                        const addr = entity._markerAddress.toUpperCase();
                        const commaIdx = addr.indexOf(',');
                        const wrappedAddr = commaIdx > 0
                            ? addr.substring(0, commaIdx) + '\n' + addr.substring(commaIdx + 1).trim()
                            : addr;
                        entity._labelEntity.label.text = entity._markerName.toUpperCase() + '\n' + wrappedAddr;
                    } else {
                        entity._labelEntity.label.text = entity._markerName.toUpperCase();
                    }
                }

                // Get current billboard size and offset for positioning
                const currentSize = entity.billboard.width && entity.billboard.width.getValue
                    ? entity.billboard.width.getValue()
                    : (entity.billboard.width || MARKER_BASE_SIZE);
                // Read pixelOffset with Property handling (same pattern as width)
                const billboardOffsetRaw = entity.billboard.pixelOffset;
                const billboardOffset = billboardOffsetRaw && billboardOffsetRaw.getValue
                    ? billboardOffsetRaw.getValue(viewer.clock.currentTime)
                    : (billboardOffsetRaw || new Cesium.Cartesian2(0, 0));
                const offsetX = billboardOffset.x || 0;
                const offsetY = billboardOffset.y || 0;

                // Position label above marker (4px above icon top edge)
                entity._labelEntity.label.pixelOffset = new Cesium.Cartesian2(
                    offsetX, offsetY - (currentSize / 2 + 4)
                );
                entity._labelEntity.label.show = true;

                // Position and show chevron directly under the marker icon (1px gap)
                if (entity._chevronEntity && entity._chevronEntity.label) {
                    entity._chevronEntity.label.pixelOffset = new Cesium.Cartesian2(
                        offsetX,
                        offsetY + (currentSize / 2 + 1)
                    );
                    entity._chevronEntity.label.show = true;
                }
                hoveredEntity = entity;
            }
        } else {
            document.body.style.cursor = 'default';
            hoveredEntity = null;
        }
    }, Cesium.ScreenSpaceEventType.MOUSE_MOVE);

    // Track feature selection and zoom to marker (but NOT polygons)
    viewer.selectedEntityChanged.addEventListener(function(selectedEntity) {
        // Only zoom to markers (billboards/points), NOT polygons
        // Polygons are boundaries - clicking them should navigate wiki but not zoom
        if (selectedEntity) {
            const isMarker = selectedEntity.billboard || selectedEntity.point;
            if (isMarker) {
                // A gislink marker already has its DESIGNED flight (showUapScene's
                // 250 km record framing / the region path). This legacy 200 m hop
                // raced it — and WON whenever the record's layer fetch failed,
                // leaving the camera on a street-level shot no path chose.
                if (getEntityGislink(selectedEntity)) return;
                viewer.flyTo(selectedEntity, {
                    offset: new Cesium.HeadingPitchRange(
                        0, // heading
                        VV_NADIR, // pitch — straight down (see VV_NADIR)
                        200 // range in meters - close enough for 3D buildings to appear
                    ),
                    duration: 0.8  // Fast since assets are preloaded
                });
            }
        }
    });

    // ===================================
    // HASH-BASED NAVIGATION (flyto-record)
    // Handles URL hash from TiddlyWiki iframe
    // Supports two GISLINK formats:
    // - 5-digit FIPS: "47037" -> Load county asset + zoom to county
    // - FIPS-JuvCourt: "47037-JuvCourt" -> Find court in preloaded data + fly to it
    // ===================================

    /**
     * Handle hash-based navigation from TiddlyWiki
     */
    function handleFlyToHash() {
        const hash = window.location.hash;
        if (!hash.startsWith('#flyto-record:')) return;

        // Extract and decode the gislink (everything after "flyto-record:")
        const gislink = decodeURIComponent(hash.substring(14));
        if (!gislink) return;

        vvUserNavigated = true;   // any navigation cancels the auto-location zoom

        // Fly the map to the gislink.
        flyToGislink(gislink);

        // Clear the hash so the SAME gislink can be re-triggered later (re-assigning an
        // identical hash value would not fire hashchange). We use replaceState instead of
        // assigning window.location.hash='' so this does NOT add a history entry, and we
        // stamp the gislink into history.state so the browser Back/Forward buttons can
        // re-fly + re-expand this card (see the popstate listener below).
        setTimeout(() => {
            history.replaceState({ fcFlyto: gislink }, '', location.pathname + location.search);
        }, 100);
    }

    /**
     * Fly the Cesium map to a gislink. Pure map navigation — never touches the URL hash
     * or browser history, so it is safe to call from both handleFlyToHash() (forward nav)
     * and the popstate listener (Back/Forward).
     */
    function flyToGislink(gislink) {
        if (!gislink) return;
        // Synchronous entry counter — timers that want to yield to "any newer
        // navigation" (geolocation's second hop) snapshot and compare this.
        window.vvNavSeq = (window.vvNavSeq || 0) + 1;
        // Stamp the CURRENT navigation target on the history entry for every
        // path, not just hash navigations — marker clicks and in-app calls
        // come here directly, and consumers of the stamp (Back/Forward, the
        // arcade's exit re-sync) must see the truth, not the last hash nav.
        // replaceState: no new history entry.
        try {
            history.replaceState(Object.assign({}, history.state, { fcFlyto: gislink }), '', location.href);
        } catch (e) {}

        // Any REAL navigation permanently ends the boot attract mode (slow
        // auto-pan + ambient orbit tracks). GEO-WORLD/CONUS are exempt ONLY
        // inside a boot grace window (2026-07-18): the wiki's boot Catalog card
        // routes through GEO-WORLD moments after load and must not kill the
        // attract mode it just started. Making that exemption permanent — the
        // previous behaviour — meant the ONE navigation that always happens was
        // the one that could never end attract mode. After the window, returning
        // to the world view is a real navigation and ends it like any other.
        const inBootGrace = (performance.now() - VV_BOOT_T0) < VV_ATTRACT_GRACE_MS;
        const exempt = inBootGrace && (gislink === 'GEO-WORLD' || gislink === 'CONUS');
        if (!exempt) {
            if (window.vvAutoPanCancel) window.vvAutoPanCancel();
            if (window.VVSpace && window.VVSpace.clearAmbientOrbits) window.VVSpace.clearAmbientOrbits();
        }

        // VegaVault content ids — short-circuit the legacy FIPS routing below.
        //
        // The PARENT orchestrates both halves (the platform model): it paints the globe
        // AND tells the wiki which card to open. Passing fromHistory=true makes the wiki
        // re-expand the card WITHOUT re-emitting the flyto hash — the parent has already
        // flown — which is what stops the two frames ping-ponging.
        //
        // Deliberate divergence from the species template: the wiki card opens EVEN IF
        // showUapScene() has no pin to fly to — offworld (orbital/lunar) and unlocated
        // records must still open from the finder. showUapScene is async (it may load
        // the source layer on first use); we fire it and navigate the wiki in parallel.
        // D2 (2026-07-18): a reporting government — a source folder or a
        // dashboard Governments row — opens its AGENCY card on top while the MAP
        // shows the country. Before this, 4 of 5 announced a bare INST id, hit
        // the record branch below, and returned before any region was painted:
        // the card opened and the globe never moved.
        // Encoded INSIDE flyto-record: on purpose. A new hash verb would bypass
        // the popstate guard that keys on that literal, and every government
        // click would be hijacked to GEO-WORLD.
        const gov = /^GOV:([A-Z]{2}):([A-Z]+-\d+)$/.exec(gislink);
        if (gov) {
            if (window.vvAutoPanCancel) window.vvAutoPanCancel();
            showRegionScene('GEO-' + gov[1]).catch(function (e) { console.warn('[VegaVault] gov region failed:', e); });
            navigateWikiByGislink(gov[2], true);   // agency card on top
            return;
        }

        // THE INSTITUTIONS INDEX CARD (Troy, 2026-07-24): its own scene — all
        // 132 mapped institution pins out, record clutter down, world framing.
        // INST-INDEX misses uapPrefixOf (no digits) and GEO- routing on
        // purpose; this is the one explicit branch, mirroring GOV: above.
        if (gislink === 'INST-INDEX') {
            vvShowInstitutionsScene().catch(function (e) { console.warn('[VegaVault] institutions scene failed:', e); });
            navigateWikiByGislink('INST-INDEX', true);
            return;
        }

        // DERIVED from UAP_LAYERS, never a hand-kept list. The hardcoded regex
        // this replaces omitted CL, so all 249 Chile records fell through to
        // legacy handling and could never show a pin — while the wiki's own
        // regex did include CL. It also still carried the deleted HAT source.
        // Adding a source to UAP_LAYERS now wires this path automatically.
        if (uapPrefixOf(gislink)) {
            showUapScene(gislink).catch(function (e) { console.warn('[VegaVault] scene failed:', e); });
            navigateWikiByGislink(gislink, true);
            return;
        }

        // Region navigation: GEO-WORLD / GEO-<ISO> / GEO-<ISO>-<SUB>.
        // 'CONUS' is a permanent alias for GEO-WORLD (old bookmarks + the
        // history-restore/auto-home paths inherited from the base platform).
        if (gislink === 'CONUS') gislink = 'GEO-WORLD';
        if (/^GEO-/.test(gislink)) {
            showRegionScene(gislink).catch(function (e) { console.warn('[VegaVault] region scene failed:', e); });
            navigateWikiByGislink(gislink, true);
            // A SUBREGION leads with its own card and brings its country in
            // COLLAPSED beneath it (Troy, 2026-07-21). Previously the country card
            // opened first and the subregion needed a second click; now the
            // subregion is the destination and the country is context, folded.
            // (?!OW-) — off-world regions are subregions of WORLD, not of a
            // country. Without the guard this reads 'OW' as an ISO code and asks
            // the wiki to open a 'GEO-OW' card that does not and cannot exist.
            const sub = /^GEO-(?!O[WC]-)([A-Z]{2})-/.exec(gislink);
            if (sub) openRegionCollapsedInWiki('GEO-' + sub[1]);
            return;
        }

        // Unknown prefix: last-chance scan of every loaded data source.
        handleLegacyGislinkNavigation(gislink);
    }
    window.flyToGislink = flyToGislink;

    /**
     * Navigate to a juvenile court by FIPS-JuvCourt identifier
     * @param {string} gislink - Format: "FIPS-JuvCourt" (e.g., "47037-JuvCourt")
     */
    async function handleJuvenileCourtNavigation(gislink) {
        // Extract state FIPS from gislink (first 2 digits of 5-digit FIPS)
        const match = gislink.match(/^(\d{2})(\d{3})-JuvCourt$/);
        if (!match) {
            console.warn('Invalid juvenile court gislink format:', gislink);
            notifyWiki('navigation-error', { gislink, error: 'Invalid gislink format' });
            return;
        }

        const stateFips = match[1];

        // Load courts for this state if not cached
        if (!courtsDataSourceCache[stateFips] && juvenileCourtAssets[stateFips] !== undefined) {
            console.log(`Loading courts for state ${stateFips} for navigation`);
            await loadCourtsForState(stateFips, true);
        }

        // Search all loaded court data sources
        const dataSourcesToSearch = Object.values(courtsDataSourceCache);

        if (dataSourcesToSearch.length === 0) {
            console.warn('No courts data loaded for navigation:', gislink);
            notifyWiki('navigation-error', { gislink, error: 'Courts data not loaded' });
            return;
        }

        // Find court entity by matching gislink property
        for (const dataSource of dataSourcesToSearch) {
            const entities = dataSource.entities.values;
            for (let i = 0; i < entities.length; i++) {
                const entity = entities[i];
                if (entity.properties) {
                    const props = entity.properties.getValue(viewer.clock.currentTime);
                    const entityGislink = props.gislink || props.GISLINK;
                    if (entityGislink === gislink) {
                        console.log('Found juvenile court:', entity.name || props.name);

                        // Make sure this data source is visible
                        dataSource.show = true;

                        // Show ONLY this marker (hides any previously-shown marker)
                        showOnlyMarker(entity);

                        viewer.selectedEntity = entity;
                        // Fly to the marker with close zoom for 3D buildings
                        viewer.flyTo(entity, {
                            offset: new Cesium.HeadingPitchRange(
                                0, // heading (north)
                                VV_NADIR, // pitch — straight down (see VV_NADIR)
                                200 // range in meters
                            ),
                            duration: 0.8  // Fast since assets are preloaded
                        });
                        return;
                    }
                }
            }
        }

        console.warn('No juvenile court found for gislink:', gislink);
        notifyWiki('navigation-error', { gislink, error: 'Court not found' });
    }

    /**
     * Navigate to a CASA program by FIPS-CASA identifier
     * @param {string} gislink - Format: "FIPS-CASA" (e.g., "47037-CASA") or "47000-CASA-STATE"
     */
    async function handleCasaNavigation(gislink) {
        // Trigger CASA data load if not loaded yet
        if (!casaDataSource) {
            console.log('CASA data not loaded yet, triggering load...');
            // Trigger the load (won't duplicate if already loading)
            if (!domainLayersLoaded) {
                domainLayersLoaded = true;
                console.log('Loading domain layers (triggered by navigation)');
                loadCourtsData();
                loadCasaData();
                loadDcsRegionsData();
                loadStateAgenciesData();
                loadJudicialData();
                loadCrpData();
                loadPlacementAgenciesData();
                loadClosetsData();
                loadAppliedResearchData();
                loadAppellateCourtsData();
                loadCourtImprovementData();
                loadWraparoundsData();
            } else {
                // Domain layers flagged as loaded but CASA not ready - load it directly
                loadCasaData();
            }

            // Wait for CASA data to load
            await new Promise(resolve => {
                const checkInterval = setInterval(() => {
                    if (casaDataSource) {
                        clearInterval(checkInterval);
                        resolve();
                    }
                }, 200);
                // Timeout after 10 seconds
                setTimeout(() => {
                    clearInterval(checkInterval);
                    resolve();
                }, 10000);
            });
        }

        if (!casaDataSource) {
            console.warn('CASA data not available for navigation:', gislink);
            notifyWiki('navigation-error', { gislink, error: 'CASA data not loaded' });
            return;
        }

        // Find CASA entity by matching gislink property
        const entities = casaDataSource.entities.values;
        for (let i = 0; i < entities.length; i++) {
            const entity = entities[i];
            if (entity.properties) {
                const props = entity.properties.getValue(viewer.clock.currentTime);
                const entityGislink = props.gislink || props.GISLINK;
                if (entityGislink === gislink) {
                    console.log('Found CASA program:', entity.name || props.name);

                    // Make sure CASA layer is visible
                    casaDataSource.show = true;

                    // Show ONLY this marker (hides any previously-shown marker)
                    showOnlyMarker(entity);

                    viewer.selectedEntity = entity;
                    // Fly to the marker with close zoom for 3D buildings
                    viewer.flyTo(entity, {
                        offset: new Cesium.HeadingPitchRange(
                            0, // heading (north)
                            VV_NADIR, // pitch — straight down (see VV_NADIR)
                            200 // range in meters
                        ),
                        duration: 0.8  // Fast since assets are preloaded
                    });
                    return;
                }
            }
        }

        console.warn('No CASA program found for gislink:', gislink);
        notifyWiki('navigation-error', { gislink, error: 'CASA program not found' });
    }

    /**
     * Generic handler for domain marker navigation (DCS, CAC, CRP, Judicial, State Agencies)
     * @param {string} gislink - The gislink to navigate to
     * @param {Cesium.GeoJsonDataSource} dataSource - The data source containing the markers
     * @param {string} domainName - Name of the domain for logging
     */
    async function handleDomainNavigation(gislink, dataSource, domainName) {
        console.log(`handleDomainNavigation called: gislink=${gislink}, domainName=${domainName}, dataSource=${dataSource ? 'exists' : 'NULL'}`);

        // Trigger domain layers load if not loaded yet
        if (!dataSource) {
            console.log(`${domainName} data not loaded yet, triggering load...`);
            if (!domainLayersLoaded) {
                domainLayersLoaded = true;
                console.log('Loading domain layers (triggered by navigation)');
                loadCourtsData();
                loadCasaData();
                loadDcsRegionsData();
                loadStateAgenciesData();
                loadJudicialData();
                loadCrpData();
                loadPlacementAgenciesData();
                loadClosetsData();
                loadAppliedResearchData();
                loadAppellateCourtsData();
                loadCourtImprovementData();
                loadWraparoundsData();
            }

            // Wait for data source to load
            await new Promise(resolve => {
                const checkInterval = setInterval(() => {
                    // Re-check the appropriate data source variable
                    let currentSource = null;
                    if (domainName === 'DCS Region') currentSource = dcsRegionsDataSource;
                    else if (domainName === 'State Agency') currentSource = stateAgenciesDataSource;
                    else if (domainName === 'Judicial') currentSource = judicialDataSource;
                    else if (domainName === 'CRP/JTF') currentSource = crpDataSource;
                    else if (domainName === 'CAC') currentSource = cacDataSource;
                    else if (domainName === 'Material Assistance') currentSource = closetsDataSource;
                    else if (domainName === 'Wraparound Services') currentSource = wraparoundsDataSource;
                    else if (domainName === 'Applied Research' || domainName === 'Kids Count') currentSource = appliedResearchDataSource;
                    else if (domainName === 'Appellate Court') currentSource = appellateCourtsDataSource;
                    else if (domainName === 'Court Improvement') currentSource = courtImprovementDataSource;

                    if (currentSource) {
                        dataSource = currentSource;
                        clearInterval(checkInterval);
                        resolve();
                    }
                }, 200);
                setTimeout(() => {
                    clearInterval(checkInterval);
                    resolve();
                }, 10000);
            });
        }

        if (!dataSource) {
            console.warn(`${domainName} data not available for navigation:`, gislink);
            notifyWiki('navigation-error', { gislink, error: `${domainName} data not loaded` });
            return;
        }

        // Find entity by matching gislink property
        const entities = dataSource.entities.values;
        console.log(`Searching ${entities.length} entities in ${domainName} for gislink: ${gislink}`);

        // Log first few entity gislinks for debugging
        const sampleGislinks = [];
        for (let i = 0; i < Math.min(5, entities.length); i++) {
            if (entities[i].properties) {
                const p = entities[i].properties.getValue(viewer.clock.currentTime);
                sampleGislinks.push(p.gislink || p.GISLINK || '(none)');
            }
        }
        console.log('Sample entity gislinks:', sampleGislinks);

        for (let i = 0; i < entities.length; i++) {
            const entity = entities[i];
            if (entity.properties) {
                const props = entity.properties.getValue(viewer.clock.currentTime);
                const entityGislink = props.gislink || props.GISLINK;
                if (entityGislink === gislink) {
                    console.log(`Found ${domainName}:`, entity.name || props.name);

                    // Make sure layer is visible
                    dataSource.show = true;

                    // Show ONLY this marker (hides any previously-shown marker)
                    showOnlyMarker(entity);

                    viewer.selectedEntity = entity;
                    viewer.flyTo(entity, {
                        offset: new Cesium.HeadingPitchRange(
                            0,
                            VV_NADIR,
                            200
                        ),
                        duration: 0.8
                    });
                    return;
                }
            }
        }

        console.warn(`No ${domainName} found for gislink:`, gislink);
        notifyWiki('navigation-error', { gislink, error: `${domainName} not found` });
    }

    /**
     * Navigate to a state by 2-digit state FIPS code
     * @param {string} stateFips - 2-digit state FIPS code (e.g., "47" for TN)
     */
    async function handleStateNavigation(stateFips) {
        console.log('Navigating to state:', stateFips);

        // Leaving the marker context - hide any previously-shown marker
        hideActiveMarker();

        // Try to load state outline asset
        const success = await switchCesiumStateAsset(stateFips);

        // Load juvenile courts for this state (if available)
        if (juvenileCourtAssets[stateFips] !== undefined) {
            loadCourtsForState(stateFips, false);  // Load but keep hidden until county zoom
        }

        // Load wraparounds for this state (if available)
        if (wraparoundAssets[stateFips] !== undefined) {
            loadWraparoundsForState(stateFips, false);  // Load but keep hidden until county zoom
        }

        // Load CAC (Children's Advocacy Centers) for this state (if available)
        if (cacAssets[stateFips] !== undefined) {
            loadCACForState(stateFips, false);  // Load but keep hidden until county zoom
        }

        // Load Private Agencies for this state (if available)
        if (privateAgencyAssets[stateFips] !== undefined) {
            loadPrivateAgenciesForState(stateFips, false);  // Load but keep hidden until county zoom
        }

        if (!success) {
            // Fallback: fly to state center coordinates if no asset available
            const stateViews = {
                '47': { lon: -86.3, lat: 35.8, altitude: 500000, name: 'Tennessee' },
                '21': { lon: -85.3, lat: 37.8, altitude: 400000, name: 'Kentucky' },
                '01': { lon: -86.9, lat: 32.8, altitude: 500000, name: 'Alabama' },
                '02': { lon: -153.5, lat: 64.3, altitude: 3000000, name: 'Alaska' },
                '04': { lon: -111.7, lat: 34.3, altitude: 800000, name: 'Arizona' },
                '05': { lon: -92.4, lat: 34.9, altitude: 500000, name: 'Arkansas' },
                '06': { lon: -119.4, lat: 37.2, altitude: 1200000, name: 'California' },
                '08': { lon: -105.5, lat: 39.0, altitude: 700000, name: 'Colorado' },
                '09': { lon: -72.7, lat: 41.6, altitude: 200000, name: 'Connecticut' },
                '10': { lon: -75.5, lat: 39.0, altitude: 150000, name: 'Delaware' },
                '12': { lon: -82.5, lat: 28.5, altitude: 800000, name: 'Florida' },
                '13': { lon: -83.4, lat: 32.6, altitude: 600000, name: 'Georgia' },
                '15': { lon: -157.5, lat: 20.8, altitude: 600000, name: 'Hawaii' },
                '16': { lon: -114.5, lat: 44.4, altitude: 700000, name: 'Idaho' },
                '17': { lon: -89.2, lat: 40.0, altitude: 600000, name: 'Illinois' },
                '18': { lon: -86.3, lat: 39.9, altitude: 500000, name: 'Indiana' },
                '19': { lon: -93.5, lat: 42.0, altitude: 500000, name: 'Iowa' },
                '20': { lon: -98.4, lat: 38.5, altitude: 600000, name: 'Kansas' },
                '22': { lon: -91.9, lat: 31.0, altitude: 600000, name: 'Louisiana' },
                '23': { lon: -69.2, lat: 45.4, altitude: 500000, name: 'Maine' },
                '24': { lon: -76.8, lat: 39.0, altitude: 300000, name: 'Maryland' },
                '25': { lon: -71.8, lat: 42.2, altitude: 250000, name: 'Massachusetts' },
                '26': { lon: -85.4, lat: 44.3, altitude: 600000, name: 'Michigan' },
                '27': { lon: -94.3, lat: 46.3, altitude: 700000, name: 'Minnesota' },
                '28': { lon: -89.7, lat: 32.7, altitude: 500000, name: 'Mississippi' },
                '29': { lon: -92.5, lat: 38.3, altitude: 600000, name: 'Missouri' },
                '30': { lon: -109.6, lat: 47.0, altitude: 900000, name: 'Montana' },
                '31': { lon: -99.8, lat: 41.5, altitude: 600000, name: 'Nebraska' },
                '32': { lon: -117.0, lat: 39.5, altitude: 700000, name: 'Nevada' },
                '33': { lon: -71.6, lat: 43.7, altitude: 250000, name: 'New Hampshire' },
                '34': { lon: -74.7, lat: 40.1, altitude: 250000, name: 'New Jersey' },
                '35': { lon: -106.0, lat: 34.4, altitude: 700000, name: 'New Mexico' },
                '36': { lon: -75.5, lat: 42.9, altitude: 600000, name: 'New York' },
                '37': { lon: -79.4, lat: 35.5, altitude: 600000, name: 'North Carolina' },
                '38': { lon: -100.5, lat: 47.4, altitude: 600000, name: 'North Dakota' },
                '39': { lon: -82.8, lat: 40.3, altitude: 500000, name: 'Ohio' },
                '40': { lon: -97.5, lat: 35.5, altitude: 600000, name: 'Oklahoma' },
                '41': { lon: -120.5, lat: 44.0, altitude: 700000, name: 'Oregon' },
                '42': { lon: -77.6, lat: 40.9, altitude: 500000, name: 'Pennsylvania' },
                '44': { lon: -71.5, lat: 41.7, altitude: 150000, name: 'Rhode Island' },
                '45': { lon: -80.9, lat: 33.9, altitude: 500000, name: 'South Carolina' },
                '46': { lon: -100.2, lat: 44.4, altitude: 600000, name: 'South Dakota' },
                '48': { lon: -99.3, lat: 31.5, altitude: 1200000, name: 'Texas' },
                '49': { lon: -111.7, lat: 39.3, altitude: 600000, name: 'Utah' },
                '50': { lon: -72.7, lat: 44.0, altitude: 250000, name: 'Vermont' },
                '51': { lon: -78.8, lat: 37.5, altitude: 600000, name: 'Virginia' },
                '53': { lon: -120.5, lat: 47.4, altitude: 600000, name: 'Washington' },
                '54': { lon: -80.6, lat: 38.9, altitude: 400000, name: 'West Virginia' },
                '55': { lon: -89.8, lat: 44.6, altitude: 600000, name: 'Wisconsin' },
                '56': { lon: -107.5, lat: 43.0, altitude: 700000, name: 'Wyoming' }
            };

            const stateView = stateViews[stateFips];
            if (stateView) {
                console.log(`Flying to ${stateView.name} (fallback - no asset)`);
                viewer.camera.flyTo({
                    destination: Cesium.Cartesian3.fromDegrees(stateView.lon, stateView.lat, stateView.altitude),
                    orientation: {
                        heading: 0,
                        pitch: Cesium.Math.toRadians(-90),
                        roll: 0
                    },
                    duration: 1.0  // Fallback - state not cached
                });
            } else {
                console.warn('Unknown state FIPS:', stateFips);
            }
        }
    }

    /**
     * Navigate to a county by 5-digit FIPS code
     * @param {string} fips - 5-digit FIPS code (e.g., "47037")
     */
    async function handleCountyNavigation(fips) {
        console.log('Navigating to county:', fips);

        // Leaving the marker context - hide any previously-shown marker
        hideActiveMarker();

        const success = await switchCesiumCountyAsset(fips);

        if (!success) {
            console.warn('Failed to navigate to county:', fips);
            // Notification already sent by switchCesiumCountyAsset
        }
    }

    /**
     * Content-ID navigation (VegaVault): find the entity whose `gislink` matches
     * ANYWHERE in the loaded data sources, and fly the camera to it.
     *
     * The original searched only the legacy `mainDataSource` — which Vessel
     * never populates, because the county/boundary loaders that assigned it were
     * stripped — and, even on a match, it only set `selectedEntity` without ever
     * flying. So card -> globe navigation silently no-opped for content ids.
     *
     * This scans every data source and actually flies. Range is deliberately NOT
     * pinned: Cesium fits the entity's bounding sphere, so a single institution pin
     * and a continent-sized native-range polygon both frame correctly.
     *
     * @param {string} gislink - content id, e.g. PLT-0001 / ANM-0007 / INST-0003 / GEO-US
     * @returns {boolean} true if a matching entity was found and flown to
     */
    function handleLegacyGislinkNavigation(gislink) {
        for (let d = 0; d < viewer.dataSources.length; d++) {
            const dataSource = viewer.dataSources.get(d);
            if (!dataSource) continue;

            const entities = dataSource.entities.values;
            for (let i = 0; i < entities.length; i++) {
                const entity = entities[i];
                if (!entity.properties) continue;

                const props = entity.properties.getValue(viewer.clock.currentTime);
                if (!props) continue;

                const entityGislink = props.gislink || props.GISLINK || props.GISLink || props.gis_link;
                if (entityGislink === gislink) {
                    dataSource.show = true;
                    viewer.selectedEntity = entity;
                    viewer.flyTo(entity, {
                        duration: 1.5,
                        offset: new Cesium.HeadingPitchRange(0.0, VV_NADIR)
                    });
                    console.log('[VegaVault] flyTo', gislink);
                    return true;
                }
            }
        }

        console.warn('[VegaVault] No entity found with gislink:', gislink);
        return false;
    }

    /**
     * Navigate to CONUS (continental US) view
     * Shows the CONUS layer and zooms to fit all states
     */
    async function handleConusNavigation() {
        console.log('Navigating to CONUS view');

        // Leaving the marker context - hide any previously-shown marker
        hideActiveMarker();

        // Clean up state and county assets before showing CONUS
        if (stateDataSource) {
            if (currentStateFips && stateAssetCache.dataSources[currentStateFips]) {
                // Cached: source stays alive. Reset colors/widths and hide the source.
                // dataSource.show propagates to all entities — per-entity show=false
                // would queue updates in Cesium's polyline visualizer that crash next
                // tick if the source were then removed.
                const stateOutlineColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);
                const defaultWidth = HIGHLIGHT_CONFIG.polygonStrokeWidth * 0.6;
                stateDataSource.entities.values.forEach(entity => {
                    if (entity.polyline) {
                        entity.polyline.material = stateOutlineColor;
                        entity.polyline.width = defaultWidth;
                    }
                });
                stateDataSource.show = false;
            } else {
                // Non-cached: remove cleanly. Do NOT mutate entity.show first — that
                // queues entries in the polyline visualizer's _showsToUpdate queue,
                // and once viewer.dataSources.remove() detaches the source those
                // entries become dangling and crash dh.updateShows next tick.
                viewer.dataSources.remove(stateDataSource);
            }
            stateDataSource = null;
            currentStateFips = null;
        }
        // Clear legacy mainDataSource if it exists
        if (mainDataSource) {
            viewer.dataSources.remove(mainDataSource);
            mainDataSource = null;
        }
        // Clear fallback highlight data source if it exists
        if (countyHighlightDataSource) {
            viewer.dataSources.remove(countyHighlightDataSource);
            countyHighlightDataSource = null;
        }
        currentCountyFips = null;
        selectedCountyFips = null;
        countyOutlineMap = {};
        // Clear county outlines from state view (also clears highlight colors)
        clearStateViewCountyOutlines();

        // Show the CONUS layer (state borders are visible from this layer)
        showConusLayer();

        // Fly to CONUS with top-down view (same position as initial load)
        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(-95.8, 37.0, 6000000),
            orientation: {
                heading: Cesium.Math.toRadians(0),
                pitch: Cesium.Math.toRadians(-90),  // Straight down
                roll: 0
            },
            duration: 1.2  // Return to home view
        });

        console.log('CONUS navigation complete');
    }

    // ===================================
    // NAVIGATION SERIALIZATION
    // ===================================
    // Geographic navigations mutate shared Cesium dataSources (showing/hiding
    // state sources, adding county-outline polylines, recoloring entities). If a
    // county switch starts mutating while a state switch is still in flight — e.g.
    // a county highlight running ~100ms into a state load, before that state's
    // dataSource.show queue has drained — the polyline visualizer's _showsToUpdate
    // queue is left referencing a stale slot and crashes dh.updateShows on the next
    // clock tick (TypeError: Cannot read properties of undefined (reading 'id')).
    // That throw fires from the Clock.tick -> DataSourceDisplay.update path, outside
    // Scene.render's try/catch, so it halts the render loop.
    //
    // Fix: funnel all three nav entry points through a single promise chain so only
    // one runs at a time. Coalescing (generation token) means rapid input collapses
    // to "latest wins" instead of stacking a long backlog of fly-throughs.
    let __navChain = Promise.resolve();
    let __navLatest = 0;
    function serializeNavigation(fn, label) {
        return function (...args) {
            const myGen = ++__navLatest;
            const run = __navChain.then(() => {
                // A newer nav was requested while we waited — skip this stale one.
                if (myGen !== __navLatest) {
                    console.log('[nav] skipping superseded ' + label + ' navigation');
                    return undefined;
                }
                return fn.apply(this, args);
            });
            // Keep the chain alive regardless of any single nav's success/failure.
            __navChain = run.then(() => {}, (err) => {
                console.error('[nav] ' + label + ' navigation failed:', err);
            });
            return run;
        };
    }
    handleStateNavigation  = serializeNavigation(handleStateNavigation,  'state');
    handleCountyNavigation = serializeNavigation(handleCountyNavigation, 'county');
    handleConusNavigation  = serializeNavigation(handleConusNavigation,  'conus');

    // Listen for hash changes
    window.addEventListener('hashchange', handleFlyToHash);

    // ===================================
    // BROWSER BACK/FORWARD (card history)
    // ===================================
    // Each forward card-open stamps history.state with {fcFlyto:<gislink>} (or
    // {fcCard:<title>} for the rare non-gislink card) via the replaceState in
    // handleFlyToHash(). Walking Back/Forward re-flies the map directly (no hash,
    // no new entry) and tells the wiki to re-expand the card with fromHistory:true
    // so the wiki SKIPS re-emitting the flyto hash (which would otherwise add a new
    // history entry and loop). When the app's history is exhausted (untagged/null
    // state) we snap to the US home view; one more Back then leaves the site.
    //
    // CRITICAL: assigning window.top.location.hash from the wiki iframe (every
    // FORWARD nav: clicking a card, Home, the flyto-gislink watcher) fires a
    // spurious popstate with state=null *while the just-set #flyto-record hash is
    // still present* (confirmed: no history.back/forward/go is ever called). Without
    // the guard below, that spurious popstate hit the "exhausted history" branch and
    // hijacked every forward navigation to CONUS/United States. Genuine Back/Forward
    // always lands on a clean-hash entry (handleFlyToHash replaceState-strips the
    // hash), so ignoring dirty-hash popstates kills the hijack while preserving real
    // history traversal AND the snap-home-at-end behavior.
    window.addEventListener('popstate', function(e) {
        if (window.location.hash.indexOf('#flyto-record:') === 0) return; // spurious forward-nav popstate
        const st = e.state;
        if (st && st.fcFlyto) {
            flyToGislink(st.fcFlyto);
            navigateWikiByGislink(st.fcFlyto, true);
        } else if (st && st.fcCard) {
            notifyWiki('navigate-to-tiddler', { title: st.fcCard, fromHistory: true });
        } else {
            // Exhausted app history → snap to US home (no new entry).
            flyToGislink('GEO-WORLD');
            navigateWikiByGislink('GEO-WORLD', true);
        }
    });

    // ===================================
    // DEEP-LINK BOOTSTRAP (share links)
    // ===================================
    // A fresh load with #flyto-record:<gislink> (or #card:<title>) is a share
    // link. We do NOT run the map-side hash handler directly; instead we ask
    // the wiki to navigate, and the wiki then sets the #flyto-record: hash
    // itself via its normal runtime path (parent-message-handler), which
    // flies the map exactly like a user click. The hash must be cleared
    // FIRST via replaceState: assigning an identical hash value later would
    // not fire hashchange, and the map would never move.
    let pendingDeepLink = null;
    let deepLinkDelivered = false;

    (function captureDeepLink() {
        const h = window.location.hash;
        if (h.startsWith('#flyto-record:')) {
            pendingDeepLink = { kind: 'gislink', value: decodeURIComponent(h.substring(14)) };
        } else if (h.startsWith('#card:')) {
            pendingDeepLink = { kind: 'title', value: decodeURIComponent(h.substring(6)) };
        }
        if (pendingDeepLink && pendingDeepLink.value) {
            history.replaceState(null, '', window.location.pathname + window.location.search);
            console.log('[deep-link] captured', pendingDeepLink.kind + ':', pendingDeepLink.value);
        } else {
            pendingDeepLink = null;
        }
    })();

    function flushDeepLink() {
        if (!pendingDeepLink || deepLinkDelivered) return;
        if (pendingDeepLink.kind === 'gislink') {
            // Wiki opens the card, then sets #flyto-record: itself -> map flies
            navigateWikiByGislink(pendingDeepLink.value);
        } else {
            notifyWiki('navigate-to-tiddler', { title: pendingDeepLink.value });
        }
    }

    if (pendingDeepLink) {
        // Primary signal: the wiki posts wiki-ready once its message handler is up.
        window.addEventListener('message', function(event) {
            if (event.data && event.data.type === 'wiki-ready') {
                flushDeepLink();
                deepLinkDelivered = true;
            }
        });

        // Evidence the wiki processed a gislink deep link: it set the flyto hash back.
        window.addEventListener('hashchange', function() {
            if (window.location.hash.startsWith('#flyto-record:')) {
                deepLinkDelivered = true;
            }
        });

        // Fallback for a cached wiki without the wiki-ready handshake:
        // first attempt at 3s, then every 2s up to 9 retries.
        // navigate-by-gislink is safe to repeat; the latch bounds it.
        setTimeout(function() { flushDeepLink(); }, 3000);
        let deepLinkAttempts = 0;
        const deepLinkRetryTimer = setInterval(function() {
            if (deepLinkDelivered || ++deepLinkAttempts > 9) {
                clearInterval(deepLinkRetryTimer);
                return;
            }
            flushDeepLink();
        }, 2000);
    }

    // App-context handshake (always on, independent of deep links): when the wiki
    // announces it is ready, tell it whether this load arrived via a share/deep link.
    // The wiki's auto-geolocation uses this to avoid hijacking a share target — it
    // cannot read the hash itself because captureDeepLink() above already wiped it.
    window.addEventListener('message', function(event) {
        if (event.data && event.data.type === 'wiki-ready') {
            notifyWiki('app-context', { hasDeepLink: !!pendingDeepLink });
        }
    });

    // ===================================
    // UI CONTROLS
    // ===================================
    // Home button handler - only if home button is enabled
    if (viewer.homeButton) {
        viewer.homeButton.viewModel.command.beforeExecute.addEventListener(function(e) {
            e.cancel = true;
            if (mainDataSource) {
                viewer.zoomTo(mainDataSource);
            }
        });
    }

    // Window resize handler
    window.addEventListener('resize', () => {
        if (viewer) {
            viewer.resize();
        }
    });
    
    // ===================================
    // SAFETY MECHANISMS
    // ===================================
    // Note: Removed automatic fallback loading of default county asset.
    // The globe now starts with CONUS view and only loads county assets
    // when user navigates to a county tiddler via GISLINK.
    
    // ===================================
    // DEBUG UTILITIES
    // ===================================
    // Export viewer and data source to window for console debugging
    window.cesiumViewer = viewer;
    window.mainDataSource = mainDataSource;
    
    // Console helper functions
    window.printDataSourceInfo = function() {
        if (mainDataSource) {
            console.log('=== DATASOURCE INFORMATION ===');
            console.log('Asset ID:', CESIUM_ION_ASSET_ID);
            console.log('Name:', mainDataSource.name);
            console.log('Total Entities:', mainDataSource.entities.values.length);
            console.log('Clock:', mainDataSource.clock);
            console.log('============================');
            
            // List first 10 entities
            console.log('First 10 entities:');
            mainDataSource.entities.values.slice(0, 10).forEach((entity, index) => {
                console.log(`  ${index + 1}. ${entity.name || entity.id}`);
            });
        } else {
            console.log('No data source loaded yet');
        }
    };
    
    window.listAllProperties = function() {
        if (mainDataSource) {
            const allProperties = new Set();
            mainDataSource.entities.values.forEach(entity => {
                if (entity.properties) {
                    const props = entity.properties.getValue(viewer.clock.currentTime);
                    Object.keys(props).forEach(key => allProperties.add(key));
                }
            });
            console.log('All unique properties found:', Array.from(allProperties));
            return Array.from(allProperties);
        }
    };
    
    window.changeDataStyle = function(strokeColor, fillColor, strokeWidth = 3) {
        if (mainDataSource) {
            const stroke = Cesium.Color.fromCssColorString(strokeColor);
            const fill = Cesium.Color.fromCssColorString(fillColor).withAlpha(0.3);
            
            mainDataSource.entities.values.forEach(entity => {
                if (entity.polyline) {
                    entity.polyline.material = stroke;
                    entity.polyline.width = strokeWidth;
                }
                if (entity.polygon) {
                    entity.polygon.material = fill;
                    entity.polygon.outline = true;
                    entity.polygon.outlineColor = stroke;
                    entity.polygon.outlineWidth = strokeWidth;
                }
                if (entity.billboard) {
                    entity.billboard.color = stroke;
                }
            });
        }
    };
    
    // Debug function to manually test Google 3D tiles - DISABLED
    // (Google 3D tiles removed for ellipsoid-only rendering)
    /*
    window.testGoogle3DTiles = async function() {
        console.log('=== MANUAL GOOGLE 3D TILES TEST ===');

        // Test the API key directly
        try {
            const testResponse = await fetch(`https://tile.googleapis.com/v1/3dtiles/root.json?key=${GOOGLE_API_KEY}`);
            console.log('Direct API test response:', testResponse.status, testResponse.statusText);

            if (testResponse.ok) {
                const data = await testResponse.json();
                console.log('Root tileset data:', data);
            } else {
                const errorText = await testResponse.text();
                console.error('API error response:', errorText);
            }
        } catch (err) {
            console.error('Network error testing API:', err);
        }
    };
    */
    
    // Debug to verify current base layer
    window.checkBaseLayer = function() {
        const currentImagery = viewer.imageryLayers.get(0);
        if (currentImagery && currentImagery.imageryProvider) {
            const provider = currentImagery.imageryProvider;
            console.log('=== CURRENT BASE LAYER ===');
            console.log('URL Template:', provider._url);
            console.log('Credit:', provider._credit);
            console.log('Tile Width:', provider._tileWidth);
            console.log('Tile Height:', provider._tileHeight);

            // Check if it's Stadia Maps
            if (provider._url && provider._url.includes('stadiamaps.com')) {
                console.log('✅ Using Stadia Alidade Smooth');
            }
        }
    };

    // ===================================
    // DARK MODE SUPPORT
    // Switches between light/dark Stadia base layers
    // ===================================

    /**
     * Switch map to dark or light mode
     * @param {boolean} isDark - true for dark mode, false for light mode
     */
    window.setMapDarkMode = function(isDark) {
        // VV-ICD-001: the interface is single-theme dark — the basemap stays
        // Stadia Alidade Smooth Dark regardless of the wiki's legacy theme toggle
        // (which used to flip this to the light style on load).
        isDark = true;

        // Remove current base layer
        if (viewer.imageryLayers.length > 0) {
            viewer.imageryLayers.remove(viewer.imageryLayers.get(0));
        }

        // Create the appropriate Stadia provider (loads globally, camera restricts view)
        const provider = new Cesium.UrlTemplateImageryProvider({
            url: isDark
                ? `https://tiles.stadiamaps.com/tiles/alidade_smooth_dark/{z}/{x}/{y}.png`
                : `https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}.png`,
            credit: new Cesium.Credit('Map tiles by Stadia Maps. Data by OpenStreetMap, under ODbL.'),
            maximumLevel: 20
        });

        // Add as base layer (index 0)
        const layer = viewer.imageryLayers.addImageryProvider(provider, 0);

        // Apply appropriate imagery settings
        const settings = isDark ? IMAGERY_SETTINGS.dark : IMAGERY_SETTINGS.smooth;
        if (settings) {
            layer.brightness = settings.brightness;
            layer.contrast = settings.contrast;
            layer.saturation = settings.saturation;
            layer.gamma = settings.gamma;
            layer.hue = settings.hue;
        }

        // Update globe colors for dark/light mode (globe matches background for seamless loading)
        if (isDark) {
            viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#1A1A1A');
            viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#1A1A1A');
        } else {
            viewer.scene.globe.baseColor = Cesium.Color.fromCssColorString('#0A1628');
            viewer.scene.backgroundColor = Cesium.Color.fromCssColorString('#0A1628');
        }

        // Update theme state
        currentMapTheme = isDark ? 'dark' : 'light';
    };

    /**
     * Get current map theme
     * @returns {string} 'light' or 'dark'
     */
    window.getMapTheme = function() {
        return currentMapTheme;
    };

    // Note: dark-mode-change messages are handled by index.html's message listener
    // which forwards to window.setMapDarkMode()

    // ===================================
    // COUNTY ASSET SWITCHING
    // Allows switching between county-specific Cesium Ion assets
    // ===================================

    // County asset mapping - loaded from county-assets.json or inline
    // FIPS code -> Cesium Ion Asset ID
    let countyAssetMap = null;
    let currentCountyFips = null;

    // State asset mapping - loaded from state-assets.json
    // State FIPS code -> Cesium Ion Asset ID
    let stateAssetMap = null;
    let currentStateFips = null;
    let stateDataSource = null;  // Separate data source for state outline
    let stateViewCountyOutlines = [];  // County outline data sources for state view

    // Layered navigation - highlight system for state and county outlines
    let countyHighlightDataSource = null;  // Separate county-selected highlight layer (fallback)
    let selectedCountyFips = null;         // Currently highlighted county FIPS
    let countyOutlineMap = {};             // FIPS -> polyline entity lookup for quick access

    // State asset preloading cache
    // Stores preloaded GeoJsonDataSources for instant state switching
    const stateAssetCache = {
        dataSources: {},      // FIPS -> GeoJsonDataSource (loaded but hidden)
        status: {},           // FIPS -> 'pending' | 'loading' | 'loaded' | 'error'
        polylinesAdded: {},   // FIPS -> boolean (true if polylines already created for this state)
        loadProgress: { total: 0, loaded: 0, failed: 0 },
        isPreloading: false,
        preloadComplete: false
    };
    window.stateAssetCache = stateAssetCache;  // Expose for debugging

    /**
     * Load county asset mapping from JSON file
     * Also stores county info in window.countyInfoMap for FIPS lookups
     */
    async function loadCountyAssetMap() {
        try {
            const response = await fetch('county-assets.json');
            if (response.ok) {
                const data = await response.json();
                countyAssetMap = {};
                window.countyInfoMap = {};  // Store full county info for lookups

                // Convert county entries to FIPS -> assetId map
                for (const [fips, county] of Object.entries(data.counties)) {
                    if (county.assetId) {
                        countyAssetMap[fips] = county.assetId;
                    }
                    // Store county info for FIPS lookups (even if no assetId)
                    window.countyInfoMap[fips] = {
                        name: county.name,
                        state: county.state,
                        seat: county.seat
                    };
                }
                console.log('County asset map loaded:', Object.keys(countyAssetMap).length, 'assets,', Object.keys(window.countyInfoMap).length, 'counties');
                return data;
            }
        } catch (err) {
            // county-assets.json not available
            console.warn('Could not load county-assets.json:', err.message);
        }
        return null;
    }

    /**
     * Load state asset mapping from JSON file
     * Also stores state info in window.stateInfoMap for FIPS lookups
     */
    async function loadStateAssetMap() {
        try {
            const response = await fetch('state-assets.json');
            if (response.ok) {
                const data = await response.json();
                stateAssetMap = {};
                window.stateInfoMap = {};  // Store full state info for lookups

                // Build maps from the states object
                for (const [fips, state] of Object.entries(data.states)) {
                    if (state.assetId) {
                        stateAssetMap[fips] = state.assetId;
                    }
                    // Store state info for FIPS lookups (even if no assetId)
                    window.stateInfoMap[fips] = {
                        name: state.name,
                        abbr: state.abbr,
                        assetId: state.assetId
                    };
                }
                console.log('State asset map loaded:', Object.keys(stateAssetMap).length, 'assets,', Object.keys(window.stateInfoMap).length, 'states');
                return data;
            }
        } catch (err) {
            // state-assets.json not available
            console.warn('Could not load state-assets.json:', err.message);
        }
        return null;
    }

    /**
     * Preload a single state asset (hidden) for instant switching
     * @param {string} stateFips - 2-digit state FIPS code
     * @param {number} retryCount - Current retry attempt (for exponential backoff)
     */
    async function preloadSingleState(stateFips, retryCount = 0) {
        const MAX_RETRIES = 2;
        const assetId = stateAssetMap[stateFips];
        if (!assetId) return;

        stateAssetCache.status[stateFips] = 'loading';

        try {
            const resource = await Cesium.IonResource.fromAssetId(assetId);
            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                stroke: Cesium.Color.TRANSPARENT,
                fill: Cesium.Color.TRANSPARENT,
                strokeWidth: 0,
                clampToGround: true
            });

            // Add to viewer but keep hidden
            dataSource.show = false;
            await viewer.dataSources.add(dataSource);

            // Mark polygons for terrain clamping with light state-fill (no outline styling yet - lazy)
            dataSource.entities.values.forEach(entity => {
                if (entity.polygon) {
                    entity.polygon.show = true;
                    entity.polygon.material = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateFillColor).withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.stateFillBoost);
                    entity.polygon.outline = false;
                    entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;
                }
            });

            // Cache the data source
            stateAssetCache.dataSources[stateFips] = dataSource;
            stateAssetCache.status[stateFips] = 'loaded';
            stateAssetCache.loadProgress.loaded++;

            const stateName = window.stateInfoMap?.[stateFips]?.name || stateFips;
            console.log(`Preloaded state: ${stateFips} (${stateName})`);

        } catch (err) {
            if (retryCount < MAX_RETRIES) {
                console.warn(`Retrying state ${stateFips} (attempt ${retryCount + 2})`);
                await new Promise(r => setTimeout(r, 1000 * (retryCount + 1)));  // Backoff
                return preloadSingleState(stateFips, retryCount + 1);
            }
            // Mark as error after all retries exhausted
            stateAssetCache.status[stateFips] = 'error';
            stateAssetCache.loadProgress.failed++;
            console.warn(`Failed to preload state ${stateFips}:`, err.message);
        }
    }

    /**
     * Preload all state GeoJSON assets from Cesium Ion
     * Called after CONUS loads, runs in background while user can interact
     * @param {function} onProgress - Callback with (loaded, total)
     * @returns {Promise<void>}
     */
    async function preloadAllStateAssets(onProgress) {
        // Ensure asset map is loaded first
        if (!stateAssetMap) {
            await loadStateAssetMap();
        }

        if (!stateAssetMap || stateAssetCache.isPreloading) {
            console.warn('Cannot preload: asset map not ready or already preloading');
            return;
        }

        stateAssetCache.isPreloading = true;
        const stateFipsList = Object.keys(stateAssetMap);
        stateAssetCache.loadProgress.total = stateFipsList.length;
        stateAssetCache.loadProgress.loaded = 0;
        stateAssetCache.loadProgress.failed = 0;

        console.log(`Starting background preload of ${stateFipsList.length} state assets`);

        // Initialize all states as pending
        stateFipsList.forEach(fips => {
            stateAssetCache.status[fips] = 'pending';
        });

        const BATCH_SIZE = 8;  // Concurrent loads per batch

        for (let i = 0; i < stateFipsList.length; i += BATCH_SIZE) {
            const batch = stateFipsList.slice(i, i + BATCH_SIZE);

            await Promise.allSettled(
                batch.map(fips => preloadSingleState(fips))
            );

            // Report progress after each batch
            if (onProgress) {
                const progress = stateAssetCache.loadProgress;
                onProgress(progress.loaded, progress.total);
            }

            // Abort if too many failures
            if (stateAssetCache.loadProgress.failed > 10) {
                console.error('Too many preload failures, aborting preload');
                break;
            }
        }

        stateAssetCache.isPreloading = false;
        stateAssetCache.preloadComplete = true;

        console.log(`Background preload complete: ${stateAssetCache.loadProgress.loaded} loaded, ${stateAssetCache.loadProgress.failed} failed`);
    }

    /**
     * Rebuild countyOutlineMap from a cached data source when switching states
     * Creates polyline outlines for each county polygon (lazy initialization)
     * @param {Cesium.GeoJsonDataSource} dataSource - The state data source
     */
    function rebuildCountyOutlineMap(dataSource, stateFips) {
        // Clear previous state's county outlines lookup
        countyOutlineMap = {};

        // Check if polylines already exist for this cached state
        const polylinesExist = stateFips && stateAssetCache.polylinesAdded[stateFips];

        if (polylinesExist) {
            // Polylines already created - just rebuild the lookup map from existing entities
            console.log('Polylines already exist for state', stateFips, '- rebuilding lookup only');
            dataSource.entities.values.forEach(entity => {
                // Find polyline entities (they have polyline but no polygon)
                if (entity.polyline && !entity.polygon && entity.properties) {
                    const props = entity.properties.getValue(viewer.clock.currentTime);
                    const gislink = props.gislink;
                    if (gislink && gislink.length === 5) {
                        countyOutlineMap[gislink] = entity;
                    }
                }
            });
            console.log('Rebuilt countyOutlineMap from existing polylines:', Object.keys(countyOutlineMap).length, 'counties');
            return;
        }

        // Create new polylines for this state
        const stateOutlineColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);
        const outlineWidth = HIGHLIGHT_CONFIG.polygonStrokeWidth * 0.6;

        dataSource.entities.values.forEach(entity => {
            if (entity.polygon) {
                // Extract gislink from entity properties
                let gislink = null;
                if (entity.properties) {
                    const props = entity.properties.getValue(viewer.clock.currentTime);
                    gislink = props.gislink || props.GISLINK || props.GISLink ||
                              props.GEOID || (props.COUNTYFP && props.STATEFP ? props.STATEFP + props.COUNTYFP : null) ||
                              props.STATEFP || props.STATEFIPS;
                }

                // Determine if this is the state outline (2-digit) or a county (5-digit)
                const isStateOutline = gislink && gislink.length === 2;
                const zIndex = isStateOutline ? 50 : 100;

                // Create polyline outline for this polygon
                let polylineEntity = null;
                if (entity.polygon.hierarchy) {
                    polylineEntity = addPolygonOutline(dataSource, entity, stateOutlineColor, outlineWidth, true, zIndex);
                }

                // Tag the polyline with its gislink so we can find it later.
                // Counties (5-digit) also go into countyOutlineMap for fast highlighting.
                // State border (2-digit) is tagged so highlightCounty/clearCountyHighlight can recolor it.
                if (gislink && polylineEntity) {
                    if (!polylineEntity.properties) {
                        polylineEntity.properties = new Cesium.PropertyBag();
                    }
                    if (!polylineEntity.properties.hasProperty('gislink')) {
                        polylineEntity.properties.addProperty('gislink', gislink);
                    }
                    if (gislink.length === 5) {
                        countyOutlineMap[gislink] = polylineEntity;
                    }
                }
            }
        });

        // Mark polylines as added for this cached state
        if (stateFips) {
            stateAssetCache.polylinesAdded[stateFips] = true;
        }

        console.log('Created polylines and countyOutlineMap:', Object.keys(countyOutlineMap).length, 'counties');
    }

    /**
     * Add a polyline outline to trace a polygon boundary
     * Uses ground-clamped polylines for zIndex support (clamps to ellipsoid without terrain)
     * @param {Cesium.DataSource} dataSource - The data source to add the polyline to
     * @param {Cesium.Entity} polygonEntity - The polygon entity to trace
     * @param {Cesium.Color} color - The outline color
     * @param {number} width - The outline width
     * @param {boolean} clampToGround - Whether to clamp to ground (default true for zIndex support)
     * @param {number} zIndex - Z-index for polyline rendering order (default 1, requires clampToGround)
     */
    function addPolygonOutline(dataSource, polygonEntity, color, width, clampToGround = true, zIndex = 1) {
        if (!polygonEntity.polygon || !polygonEntity.polygon.hierarchy) {
            return null;
        }

        try {
            const hierarchy = polygonEntity.polygon.hierarchy.getValue(Cesium.JulianDate.now());
            if (!hierarchy || !hierarchy.positions || hierarchy.positions.length < 3) {
                return null;
            }

            // Close the polygon by adding the first point at the end
            const positions = hierarchy.positions.slice();
            positions.push(positions[0]);

            // Create polyline entity to trace the polygon boundary
            const polylineOptions = {
                positions: positions,
                material: color,
                width: width,
                zIndex: zIndex
            };

            if (clampToGround) {
                // Ground-clamped for zIndex support (clamps to ellipsoid without terrain)
                polylineOptions.clampToGround = true;
            } else {
                // Geodesic polyline (no zIndex support)
                polylineOptions.arcType = Cesium.ArcType.GEODESIC;
            }

            const outlineEntity = dataSource.entities.add({
                polyline: polylineOptions
            });

            return outlineEntity;
        } catch (err) {
            console.warn('addPolygonOutline: Error creating outline:', err);
            return null;
        }
    }

    /**
     * Fly camera to view centered on a dataSource
     * Calculates appropriate altitude based on entity bounds
     * @param {Cesium.DataSource} dataSource - The data source to center on
     * @param {number} altitudeMultiplier - Multiplier for altitude (default 2.5 for margin)
     * @param {number} pitchDegrees - Camera pitch in degrees. Defaults to -90 (straight down) since 2026-07-21; every caller now passes or inherits nadir, so the oblique branches below are retained only for the parameter's contract.
     * @param {string} stateFips - Optional state FIPS for camera override (Alaska/Hawaii cross antimeridian)
     */
    async function flyToAngled(dataSource, altitudeMultiplier = 2.5, pitchDegrees = -90, stateFips = null) {
        // Check for state-specific camera override (Alaska crosses antimeridian, Hawaii far from CONUS)
        if (stateFips && STATE_CAMERA_OVERRIDES[stateFips]) {
            const override = STATE_CAMERA_OVERRIDES[stateFips];
            console.log(`Using camera override for ${override.name}`);
            viewer.camera.flyTo({
                destination: Cesium.Cartesian3.fromDegrees(override.lon, override.lat, override.altitude * altitudeMultiplier / 2.5),
                orientation: {
                    heading: Cesium.Math.toRadians(0),
                    pitch: Cesium.Math.toRadians(pitchDegrees),
                    roll: 0
                },
                duration: 0.8
            });
            return;
        }

        // Get bounding sphere of all entities
        const entities = dataSource.entities.values;
        if (entities.length === 0) {
            console.warn('flyToAngled: No entities in data source');
            return;
        }

        // Calculate bounds from polygon positions
        let minLon = 180, maxLon = -180, minLat = 90, maxLat = -90;
        let foundPositions = false;

        entities.forEach(entity => {
            if (entity.polygon && entity.polygon.hierarchy) {
                try {
                    const hierarchy = entity.polygon.hierarchy.getValue(Cesium.JulianDate.now());
                    if (hierarchy && hierarchy.positions && hierarchy.positions.length > 0) {
                        foundPositions = true;
                        hierarchy.positions.forEach(pos => {
                            const carto = Cesium.Cartographic.fromCartesian(pos);
                            const lon = Cesium.Math.toDegrees(carto.longitude);
                            const lat = Cesium.Math.toDegrees(carto.latitude);
                            minLon = Math.min(minLon, lon);
                            maxLon = Math.max(maxLon, lon);
                            minLat = Math.min(minLat, lat);
                            maxLat = Math.max(maxLat, lat);
                        });
                    }
                } catch (err) {
                    console.warn('flyToAngled: Error extracting positions:', err);
                }
            }
        });

        // Fallback to viewer.zoomTo if we couldn't extract positions
        if (!foundPositions || minLon > maxLon) {
            console.log('flyToAngled: Using viewer.zoomTo fallback');
            await viewer.zoomTo(dataSource);
            return;
        }

        // Calculate center
        const centerLon = (minLon + maxLon) / 2;
        const centerLat = (minLat + maxLat) / 2;

        // Calculate altitude based on extent (larger extent = higher altitude)
        const lonSpan = maxLon - minLon;
        const latSpan = maxLat - minLat;
        const maxSpan = Math.max(lonSpan, latSpan);

        // Rough conversion: 1 degree ~= 111km at equator
        // Altitude should be roughly proportional to span for good framing
        const spanKm = maxSpan * 111;
        // Minimum altitude of 50km to ensure county fills view properly
        const altitude = Math.max(spanKm * 1000 * altitudeMultiplier, 50000);

        // For angled views, position camera SOUTH of target so it looks NORTH at the county
        // At 45° pitch, horizontal distance ≈ altitude (tan 45° = 1)
        // Convert altitude to degrees: altitude_m / 111000 (1° ≈ 111km)
        const isTopDown = pitchDegrees <= -80;
        // Calculate how far south camera needs to be based on pitch angle
        // tan(pitch) = horizontal_distance / altitude, so horizontal = altitude * tan(90° - |pitch|)
        const horizontalDistance = isTopDown ? 0 : altitude * Math.tan((90 + pitchDegrees) * Math.PI / 180);
        const latOffset = horizontalDistance / 111000;  // Convert meters to degrees

        console.log(`Camera view: center (${centerLon.toFixed(2)}, ${centerLat.toFixed(2)}), span ${spanKm.toFixed(0)}km, altitude ${Math.round(altitude/1000)}km, pitch ${pitchDegrees}°, offset ${latOffset.toFixed(2)}°`);

        viewer.camera.flyTo({
            destination: Cesium.Cartesian3.fromDegrees(centerLon, centerLat - latOffset, altitude),
            orientation: {
                heading: Cesium.Math.toRadians(0),
                pitch: Cesium.Math.toRadians(pitchDegrees),
                roll: 0
            },
            duration: 0.8  // Fast since assets are preloaded
        });
    }

    /**
     * Switch to a different county's Cesium Ion asset
     * @param {string} fipsCode - 5-digit FIPS code (e.g., "47037" for Davidson County, TN)
     * @returns {Promise<boolean>} Success status
     */
    /**
     * Switch to viewing a county - highlights county in state grid with county-selected outline
     * State grid remains visible (layered navigation)
     * @param {string} fipsCode - 5-digit FIPS code (e.g., "47037" for Davidson County, TN)
     * @returns {Promise<boolean>} Success status
     */
    async function switchCesiumCountyAsset(fipsCode) {
        if (!fipsCode) {
            return false;
        }

        // CONUS layer persists behind state/county views (layered navigation)

        // Extract state FIPS from county FIPS (first 2 digits)
        const stateFips = fipsCode.substring(0, 2);

        // If we're not already viewing this state, load it first
        // This ensures the state grid is visible before we highlight a county
        if (currentStateFips !== stateFips) {
            console.log('County in different state, loading state first:', stateFips);
            await switchCesiumStateAsset(stateFips);

            // Wait for county outlines to populate (they load in background)
            // Poll until the requested county appears in the map
            let attempts = 0;
            while (!countyOutlineMap[fipsCode] && attempts < 50) {
                await new Promise(resolve => setTimeout(resolve, 100));
                attempts++;
            }
            if (!countyOutlineMap[fipsCode]) {
                console.warn('County not found in state grid after waiting:', fipsCode);
            }
        }

        // Try to highlight the county in the existing state grid (preferred)
        if (highlightCounty(fipsCode)) {
            currentCountyFips = fipsCode;

            // Fly to the highlighted county polyline with angled view
            const polylineEntity = countyOutlineMap[fipsCode];
            if (polylineEntity) {
                await viewer.flyTo(polylineEntity, {
                    duration: 0.8,  // Fast since state grid is preloaded
                    offset: new Cesium.HeadingPitchRange(0, VV_NADIR, 0)
                });
            }

            // Notify wiki of successful navigation
            notifyWiki('county-load-complete', { fips: fipsCode, highlighted: true });
            return true;
        }

        // Fallback: Load dedicated county asset if not in state grid
        // (This handles cases where state doesn't have all counties loaded)
        console.log('County not in state grid, loading dedicated asset:', fipsCode);

        // Load asset map if not already loaded
        if (!countyAssetMap) {
            await loadCountyAssetMap();
        }

        const assetId = countyAssetMap ? countyAssetMap[fipsCode] : null;

        if (!assetId) {
            notifyWiki('county-load-error', { fips: fipsCode, error: 'No asset available' });
            return false;
        }

        try {
            // Clear any existing highlight data source (but keep state grid!)
            if (countyHighlightDataSource) {
                viewer.dataSources.remove(countyHighlightDataSource);
                countyHighlightDataSource = null;
            }

            // Load county asset as a separate highlight layer (county-selected outline)
            console.log('Loading county highlight asset:', assetId, 'for FIPS:', fipsCode);
            const resource = await Cesium.IonResource.fromAssetId(assetId);
            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                stroke: Cesium.Color.TRANSPARENT,
                fill: Cesium.Color.TRANSPARENT,
                strokeWidth: 0,
                clampToGround: true
            });

            await viewer.dataSources.add(dataSource);
            countyHighlightDataSource = dataSource;
            currentCountyFips = fipsCode;
            selectedCountyFips = fipsCode;

            // Style as the FOCUS county (bold red outline + pale red fill).
            // Under the focus-inversion model, a selected county is drawn in stateColor (red).
            const countySelectedColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);
            dataSource.entities.values.forEach(entity => {
                if (entity.billboard) {
                    entity.billboard.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.billboard.disableDepthTestDistance = 0;
                }
                if (entity.point) {
                    entity.point.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.point.disableDepthTestDistance = 0;
                }
                if (entity.polygon) {
                    entity.polygon.show = true;
                    entity.polygon.material = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateFillColor).withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha);
                    entity.polygon.outline = false;
                    entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;
                    // Focused-county outline (bold red)
                    addPolygonOutline(dataSource, entity, countySelectedColor, HIGHLIGHT_CONFIG.polygonStrokeWidth);
                }
            });

            // Fly to county (angled view at -45 degrees)
            await flyToAngled(dataSource, 1.6, -90);

            notifyWiki('county-load-complete', { fips: fipsCode, assetId: assetId });
            return true;
        } catch (err) {
            notifyWiki('county-load-error', { fips: fipsCode, error: err.message });
            return false;
        }
    }

    /**
     * Switch to a state's Cesium Ion asset (outline only)
     * @param {string} stateFips - 2-digit state FIPS code (e.g., "47" for TN)
     * @returns {Promise<boolean>} Success status
     */
    async function switchCesiumStateAsset(stateFips) {
        if (!stateFips) {
            return false;
        }

        // Enable ground clamping on CONUS polylines now that we're zooming in
        // This happens once - polylines start non-clamped for instant initial rendering
        enableConusGroundClamping();

        // CONUS layer persists behind state view (layered navigation)

        // Load asset map if not already loaded
        if (!stateAssetMap) {
            await loadStateAssetMap();
        }

        const assetId = stateAssetMap ? stateAssetMap[stateFips] : null;

        if (!assetId) {
            // Notify wiki that state doesn't have an asset yet
            console.warn('No state asset available for FIPS:', stateFips);
            notifyWiki('state-load-error', { fips: stateFips, error: 'No asset available' });
            return false;
        }

        try {
            // Check cache first - use preloaded data source if available
            if (stateAssetCache.dataSources[stateFips]) {
                console.log('Using cached state asset:', stateFips);
                const cachedDataSource = stateAssetCache.dataSources[stateFips];

                // IMPORTANT: Clear county highlight state BEFORE hiding old data source
                // This prevents accessing entities from a data source being hidden,
                // which can cause Cesium render errors ("Cannot read properties of undefined")
                selectedCountyFips = null;
                countyOutlineMap = {};
                currentCountyFips = null;

                // Clean up fallback highlight data source if it exists
                if (countyHighlightDataSource) {
                    viewer.dataSources.remove(countyHighlightDataSource);
                    countyHighlightDataSource = null;
                }

                // Hide previous state (don't remove if it's also cached).
                // Important: do NOT mutate entity.show on the entities of a source
                // that's about to be removed. Cesium's polyline visualizer queues
                // those changes in _showsToUpdate, and once dataSources.remove()
                // detaches the source the queued entries crash dh.updateShows next
                // tick. dataSource.show = false propagates correctly to all entities.
                if (stateDataSource && stateDataSource !== cachedDataSource) {
                    if (stateAssetCache.dataSources[currentStateFips]) {
                        // Previous state is cached, just hide it
                        stateDataSource.show = false;
                    } else {
                        // Previous state not cached, remove it cleanly
                        viewer.dataSources.remove(stateDataSource);
                    }
                }

                // Clear legacy mainDataSource if it exists
                if (mainDataSource) {
                    viewer.dataSources.remove(mainDataSource);
                    mainDataSource = null;
                }

                // Show cached state
                cachedDataSource.show = true;
                stateDataSource = cachedDataSource;
                currentStateFips = stateFips;

                // Reset CONUS polygons (in case a different state was selected before) and
                // hide this state's CONUS polygon so its red fill reads pure without navy bleed-through.
                showAllStatePolygonsInConus();
                hideStatePolygonInConus(stateFips);

                // Re-enable visibility and reset colors on all entities in the cached state.
                // Polylines may have been recolored (county highlight) and polygon fills may have
                // been switched to context-gray; restore both to state-view defaults.
                const stateOutlineColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);
                const stateFill = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateFillColor)
                                    .withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.stateFillBoost);
                const defaultWidth = HIGHLIGHT_CONFIG.polygonStrokeWidth * 0.6;
                // NOTE: never toggle entity-level .show on these polyline entities.
                // Visibility is governed by cachedDataSource.show (set true above).
                // Setting entity.show queues a show-update in the polyline visualizer's
                // _showsToUpdate; rebuildCountyOutlineMap() below adds new polyline
                // entities to this same source in the same frame, invalidating the
                // queued slot and crashing dh.updateShows on the next clock tick.
                cachedDataSource.entities.values.forEach(entity => {
                    if (entity.polyline) {
                        entity.polyline.material = stateOutlineColor;
                        entity.polyline.width    = defaultWidth;
                        entity.polyline.zIndex   = 0;
                    }
                    if (entity.polygon) {
                        entity.polygon.material = stateFill;
                    }
                });
                // Clear county selection state
                selectedCountyFips = null;

                // Rebuild countyOutlineMap (creates polylines if needed, reuses existing if already created)
                rebuildCountyOutlineMap(cachedDataSource, stateFips);

                // Fly to state with top-down view (faster since asset already loaded)
                await flyToAngled(cachedDataSource, 1.6, -90, stateFips);

                // Notify wiki of successful load
                notifyWiki('state-load-complete', { fips: stateFips, assetId: assetId, cached: true });
                return true;
            }

            // FALLBACK: On-demand load (if not in cache)
            console.log('Cache miss - loading state asset on-demand:', stateFips);

            // Clean up all previous geographic assets before loading state
            if (stateDataSource) {
                viewer.dataSources.remove(stateDataSource);
                stateDataSource = null;
            }
            // Clear legacy mainDataSource if it exists (backwards compatibility)
            if (mainDataSource) {
                viewer.dataSources.remove(mainDataSource);
                mainDataSource = null;
            }
            // Clear any existing county outlines and highlights from previous state view
            // Note: clearStateViewCountyOutlines() calls clearCountyHighlight() internally
            clearStateViewCountyOutlines();
            currentCountyFips = null;

            // Load new state asset - transparent polygon (mask overlay provides shading effect)
            console.log('Loading state asset:', assetId, 'for FIPS:', stateFips);
            const resource = await Cesium.IonResource.fromAssetId(assetId);
            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                stroke: Cesium.Color.TRANSPARENT,
                fill: Cesium.Color.TRANSPARENT,
                strokeWidth: 0,
                clampToGround: true
            });

            await viewer.dataSources.add(dataSource);
            stateDataSource = dataSource;
            currentStateFips = stateFips;

            // Reset CONUS polygons (in case a different state was selected before) and
            // hide this state's CONUS polygon so its red fill reads pure without navy bleed-through.
            showAllStatePolygonsInConus();
            hideStatePolygonInConus(stateFips);

            console.log('State data source loaded:', dataSource.entities.values.length, 'entities');

            // Process combined state asset (state outline + all county outlines)
            // Style polygons with state-outline color and register for highlighting
            const stateOutlineColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);
            const outlineWidth = HIGHLIGHT_CONFIG.polygonStrokeWidth * 0.6; // Same thin width for both state and counties

            dataSource.entities.values.forEach(entity => {
                if (entity.polygon) {
                    // Light state-fill (94% transparent), no outline (outlines don't work with terrain)
                    entity.polygon.show = true;
                    entity.polygon.material = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateFillColor).withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.stateFillBoost);
                    entity.polygon.outline = false;
                    entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;

                    // Extract gislink from entity properties
                    let gislink = null;
                    if (entity.properties) {
                        const props = entity.properties.getValue(viewer.clock.currentTime);
                        // Check county identifiers first (5-digit), then state (2-digit)
                        gislink = props.gislink || props.GISLINK || props.GISLink ||
                                  props.GEOID || (props.COUNTYFP && props.STATEFP ? props.STATEFP + props.COUNTYFP : null) ||
                                  props.STATEFP || props.STATEFIPS;
                    }

                    // Determine if this is the state outline (2-digit) or a county (5-digit)
                    const isStateOutline = gislink && gislink.length === 2;
                    // zIndex: CONUS=1, state outline=50, counties=100 (each layer above previous)
                    const zIndex = isStateOutline ? 50 : 100;

                    if (isStateOutline) {
                        console.log('Found state outline polygon, gislink:', gislink, 'width:', outlineWidth);
                    }

                    // Add polyline outline (state-outline color, thin width, clamped - required for zIndex to work)
                    const polylineEntity = addPolygonOutline(dataSource, entity, stateOutlineColor, outlineWidth, true, zIndex);

                    // Tag the polyline with its gislink so we can find it later.
                    // Counties (5-digit) go into countyOutlineMap; state border (2-digit) is tagged only
                    // (no map entry) so highlightCounty/clearCountyHighlight can recolor it.
                    if (gislink && polylineEntity) {
                        // Ensure gislink property is set on the polygon entity for click navigation
                        if (!entity.properties) {
                            entity.properties = new Cesium.PropertyBag();
                        }
                        if (!entity.properties.hasProperty('gislink')) {
                            entity.properties.addProperty('gislink', gislink);
                        }
                        // Tag the polyline too so we can identify it (esp. the 2-digit state border)
                        if (!polylineEntity.properties) {
                            polylineEntity.properties = new Cesium.PropertyBag();
                        }
                        if (!polylineEntity.properties.hasProperty('gislink')) {
                            polylineEntity.properties.addProperty('gislink', gislink);
                        }
                        if (gislink.length === 5) {
                            countyOutlineMap[gislink] = polylineEntity;
                        }
                    }
                }
            });

            console.log('Registered', Object.keys(countyOutlineMap).length, 'counties for highlighting');

            // Fly to state with top-down view (1.6 = 20% closer than default)
            await flyToAngled(dataSource, 1.6, -90, stateFips);

            // Notify wiki of successful load
            notifyWiki('state-load-complete', { fips: stateFips, assetId: assetId });

            return true;
        } catch (err) {
            console.error('Failed to load state asset:', err);
            notifyWiki('state-load-error', { fips: stateFips, error: err.message });
            return false;
        }
    }

    /**
     * Clear county outlines loaded for state view
     */
    function clearStateViewCountyOutlines() {
        // Clear any county highlight first
        clearCountyHighlight();

        stateViewCountyOutlines.forEach(ds => {
            viewer.dataSources.remove(ds);
        });
        stateViewCountyOutlines = [];
        countyOutlineMap = {};  // Clear the lookup map
        console.log('Cleared state view county outlines');
    }

    /**
     * Clear the selected county highlight and restore state-view colors.
     * Selected county polyline -> thin RED, siblings -> thin RED,
     * state border -> RED, state polygon fills -> pale RED.
     */
    function clearCountyHighlight() {
        // Remove any fallback highlight data source
        if (countyHighlightDataSource) {
            viewer.dataSources.remove(countyHighlightDataSource);
            countyHighlightDataSource = null;
        }

        // Plain state view keeps the RED perimeter; lower any raised navy state border.
        clearRaisedConusStateBorder();

        if (!selectedCountyFips) return;

        const stateOutlineColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);
        const stateFill = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateFillColor)
                            .withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.stateFillBoost);
        const thin = HIGHLIGHT_CONFIG.polygonStrokeWidth * 0.6;

        // Reset the previously-selected county polyline z-order (color & width are reset
        // by the dataSource walk below alongside everything else).
        const polylineEntity = countyOutlineMap[selectedCountyFips];
        if (polylineEntity && polylineEntity.polyline) {
            polylineEntity.polyline.zIndex = 0;
        }

        // Walk the entire state data source: every polyline back to thin red, every
        // polygon fill back to pale red. Iterating the dataSource (rather than only
        // countyOutlineMap) catches multipart-polygon extras and any unindexed polyline.
        if (stateDataSource) {
            stateDataSource.entities.values.forEach(entity => {
                if (entity.polyline) {
                    entity.polyline.material = stateOutlineColor;
                    entity.polyline.width    = thin;
                }
                if (entity.polygon) {
                    entity.polygon.material = stateFill;
                }
            });
        }

        console.log('Reset county highlight:', selectedCountyFips);
        selectedCountyFips = null;
    }

    /**
     * Highlight a county and apply focus-inversion to the rest of the state.
     * Selected county -> bold RED (the focus).
     * Sibling county outlines -> thin GRAY (context).
     * Parent state border -> GRAY (context).
     * State polygon fills -> pale GRAY (context).
     * @param {string} fips - 5-digit county FIPS code
     * @returns {boolean} True if highlight was applied
     */
    function highlightCounty(fips) {
        // Clear any previous highlight
        clearCountyHighlight();

        const polylineEntity = countyOutlineMap[fips];
        if (!polylineEntity || !polylineEntity.polyline) {
            console.warn('County polyline not found for highlighting:', fips);
            return false;
        }

        const focusColor   = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);   // red
        const contextColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.countyColor);  // gray
        const stateBorderColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalColor); // navy
        const focusFill    = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateFillColor)
                              .withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.stateFillBoost);
        const contextFill  = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.countyFillColor)
                              .withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.stateFillBoost);
        const thin = HIGHLIGHT_CONFIG.polygonStrokeWidth * 0.6;

        // (a) Selected county -> bold RED, render on top of EVERYTHING.
        // zIndex 200 beats sibling county loops (100) and the navy state border (150)
        // so the shared edges of the focus county show red, not a z-fighting mix.
        polylineEntity.polyline.material = focusColor;
        polylineEntity.polyline.width    = HIGHLIGHT_CONFIG.polygonStrokeWidth;
        polylineEntity.polyline.zIndex   = 200;

        // (b/c) Walk the entire state data source and gray every polyline that
        // isn't the selected county. This catches state-border polylines (2-digit
        // gislink), sibling counties (5-digit not matching), AND multipart-polygon
        // extras (e.g., Mississippi River produces multiple polylines for a single
        // county - countyOutlineMap only stores one per FIPS, so the others would
        // otherwise stay red.)
        // State polygon fills: SELECTED county stays RED (visible focus at any zoom);
        // everything else turns gray.
        if (stateDataSource) {
            stateDataSource.entities.values.forEach(entity => {
                if (entity.polyline) {
                    let gl = null;
                    if (entity.properties && entity.properties.hasProperty('gislink')) {
                        gl = String(entity.properties.gislink.getValue(viewer.clock.currentTime));
                    }
                    // Skip the selected county's polyline (set in step (a)).
                    if (gl !== fips) {
                        if (gl && gl.length === 2) {
                            // Parent state BORDER stays navy (context) so the state
                            // outline reads clearly while a county is the focus.
                            // zIndex 150 keeps it above the sibling county loops (100)
                            // that coincide with the perimeter, so the navy border wins
                            // there instead of z-fighting with a gray county edge.
                            entity.polyline.material = stateBorderColor;
                            entity.polyline.width    = HIGHLIGHT_CONFIG.polygonStrokeWidth;
                            entity.polyline.zIndex   = 150;
                        } else {
                            // Sibling county outlines (and multipart extras) -> gray, below
                            // both the state border (150) and the selected county (200).
                            entity.polyline.material = contextColor;
                            entity.polyline.width    = thin;
                            entity.polyline.zIndex   = 100;
                        }
                    }
                }
                if (entity.polygon) {
                    let isSelected = false;
                    if (entity.properties && entity.properties.hasProperty('gislink')) {
                        const gl = String(entity.properties.gislink.getValue(viewer.clock.currentTime));
                        isSelected = (gl === fips);
                    }
                    entity.polygon.material = isSelected ? focusFill : contextFill;
                }
            });
        }

        // Raise the parent state's navy border ON TOP of the (now gray) county
        // perimeter so the state outline reads cleanly while the county is the focus.
        // (Plain state view keeps its red perimeter; this only applies once a county
        // is selected.) Works even though the combined asset has no 2-digit feature.
        raiseConusStateBorder(fips.substring(0, 2));

        selectedCountyFips = fips;
        console.log('County highlighted:', fips);
        return true;
    }

    /**
     * Load a single county outline for state view display
     * @param {string} fips - 5-digit county FIPS code
     * @param {number} assetId - Cesium Ion Asset ID
     */
    async function loadCountyOutlineForStateView(fips, assetId) {
        try {
            const resource = await Cesium.IonResource.fromAssetId(assetId);
            const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                stroke: Cesium.Color.TRANSPARENT,
                fill: Cesium.Color.TRANSPARENT,
                strokeWidth: 0,
                clampToGround: true
            });

            // Style with light state-fill and state-outline (same as state color but thinner)
            const stateOutlineColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateColor);
            dataSource.entities.values.forEach(entity => {
                if (entity.polygon) {
                    entity.polygon.material = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.stateFillColor).withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.stateFillBoost);
                    entity.polygon.outline = false;
                    entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                    entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;
                    // Add gislink property for click navigation
                    if (!entity.properties) {
                        entity.properties = new Cesium.PropertyBag();
                    }
                    entity.properties.addProperty('gislink', fips);
                    // Add polyline outline (thinner than state outline)
                    addPolygonOutline(dataSource, entity, stateOutlineColor, HIGHLIGHT_CONFIG.polygonStrokeWidth * 0.6);
                }
            });

            await viewer.dataSources.add(dataSource);
            stateViewCountyOutlines.push(dataSource);
            countyOutlineMap[fips] = dataSource;  // Add to lookup map for highlighting
        } catch (error) {
            console.warn('Failed to load county outline for state view:', fips, error);
        }
    }

    /**
     * Load all county outlines for a state
     * @param {string} stateFips - 2-digit state FIPS code
     */
    async function loadCountyOutlinesForState(stateFips) {
        // Ensure county asset map is loaded
        if (!countyAssetMap) {
            await loadCountyAssetMap();
        }
        if (!countyAssetMap) {
            console.warn('County asset map not available');
            return;
        }

        // Find all counties for this state (FIPS starts with state code)
        const stateCounties = Object.entries(countyAssetMap)
            .filter(([fips, assetId]) => fips.startsWith(stateFips));

        console.log('Loading', stateCounties.length, 'county outlines for state', stateFips);

        // Load county outlines in parallel (batched to avoid overwhelming the server)
        const batchSize = 10;
        for (let i = 0; i < stateCounties.length; i += batchSize) {
            const batch = stateCounties.slice(i, i + batchSize);
            await Promise.all(batch.map(([fips, assetId]) =>
                loadCountyOutlineForStateView(fips, assetId)
            ));
        }

        console.log('Loaded', stateViewCountyOutlines.length, 'county outlines for state view');
    }

    /**
     * Get current state FIPS code
     */
    function getCurrentState() {
        return currentStateFips;
    }

    /**
     * Send message to TiddlyWiki iframe
     */
    function notifyWiki(type, data) {
        const iframe = document.getElementById('wikiFrame');
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({ type, ...data }, '*');
        }
    }

    /**
     * Navigate wiki to tiddler matching gislink
     * @param {string} gislink - GISlink value to match
     * @param {boolean} [fromHistory] - true when driven by browser Back/Forward; the
     *   wiki then re-expands the card but SKIPS re-emitting the flyto hash (the parent
     *   has already flown the map), so no new history entry is created.
     */
    function navigateWikiByGislink(gislink, fromHistory) {
        const iframe = document.getElementById('wikiFrame');
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({
                type: 'navigate-by-gislink',
                gislink: gislink,
                fromHistory: !!fromHistory
            }, '*');
            console.log('Cesium→Wiki: Navigate to gislink:', gislink, fromHistory ? '(fromHistory)' : '');
        }
    }
    window.navigateWikiByGislink = navigateWikiByGislink;

    /**
     * Ask the wiki to add a region card to the river COLLAPSED, under whatever is
     * on top. Used when a subregion opens so its country comes along for context
     * without stealing the view (Troy, 2026-07-21).
     */
    function openRegionCollapsedInWiki(gislink) {
        const iframe = document.getElementById('wikiFrame');
        if (iframe && iframe.contentWindow) {
            iframe.contentWindow.postMessage({ type: 'open-region-collapsed', gislink: gislink }, '*');
        }
    }
    window.openRegionCollapsedInWiki = openRegionCollapsedInWiki;

    /**
     * Extract gislink from entity properties
     * Handles various property naming conventions from different GeoJSON sources
     */
    function getEntityGislink(entity) {
        if (!entity || !entity.properties) return null;

        const props = entity.properties.getValue(viewer.clock.currentTime);
        if (!props) return null;

        // Direct gislink property (our custom format)
        if (props.gislink) return props.gislink;
        if (props.GISLINK) return props.GISLINK;
        if (props.GISLink) return props.GISLink;

        // Census FIPS properties (standard GeoJSON from Census Bureau)
        // County FIPS (5-digit = state + county) - check FIRST since counties also have STATEFP
        if (props.GEOID) return props.GEOID;  // Full FIPS (preferred)
        if (props.COUNTYFP && props.STATEFP) return props.STATEFP + props.COUNTYFP;
        if (props.FIPS) return props.FIPS;

        // State FIPS (2-digit) - check AFTER county identifiers
        if (props.STATEFP) return props.STATEFP;
        if (props.STATEFIPS) return props.STATEFIPS;
        if (props.STATE) return props.STATE;

        return null;
    }

    /**
     * Get current county FIPS code
     */
    function getCurrentCounty() {
        return currentCountyFips;
    }

    // NOTE: County selection is now handled via hash-based navigation
    // The 'county-selected' message listener has been removed.
    // Navigation flow: TiddlyWiki -> tiddler navigation -> autofly -> hash -> handleFlyToHash

    // Expose county functions globally
    window.switchCounty = switchCesiumCountyAsset;
    window.getCurrentCounty = getCurrentCounty;
    window.loadCountyAssetMap = loadCountyAssetMap;

    // Expose state functions globally
    window.switchState = switchCesiumStateAsset;
    window.getCurrentState = getCurrentState;
    window.loadStateAssetMap = loadStateAssetMap;

    // Expose highlight functions globally (for debugging)
    window.highlightCounty = highlightCounty;
    window.clearCountyHighlight = clearCountyHighlight;
    window.getCountyOutlineMap = () => countyOutlineMap;
    window.getSelectedCounty = () => selectedCountyFips;

    // Expose navigation functions globally.
    // goToConus kept as a compatibility alias — routes to the world view now.
    window.goToConus = function () { flyToGislink('GEO-WORLD'); };

    // ===================================
    // DOMAIN LAYER LOADING
    // Loads all domain layers (schools, courts, etc.) at startup
    // These persist across county switches
    // ===================================

    // Global reference to CONUS layer (for hiding when county selected)
    // Can be either an imagery layer or a GeoJSON data source
    let conusLayer = null;
    let conusLayerType = null;  // 'imagery' or 'geojson'
    let nonConusLayer = null;   // Alaska, Hawaii, territories (loaded alongside CONUS)
    let conusPolylineEntities = [];  // Store CONUS/non-CONUS polyline entities for clamping toggle
    let conusPolylinesGroundClamped = false;  // Track whether polylines have been switched to ground-clamped

    /**
     * Enable ground clamping on CONUS/non-CONUS polylines
     * Called when zooming to state level for proper terrain interaction
     * Only runs once - polylines stay ground-clamped after first state click
     */
    function enableConusGroundClamping() {
        if (conusPolylinesGroundClamped || conusPolylineEntities.length === 0) {
            return;  // Already clamped or no polylines to clamp
        }

        console.log('Enabling ground clamping on CONUS polylines...');

        conusPolylineEntities.forEach(entity => {
            if (entity && entity.polyline) {
                // Switch from geodesic to ground-clamped
                entity.polyline.clampToGround = true;
                entity.polyline.arcType = undefined;  // Remove geodesic arc type
                entity.polyline.depthFailMaterial = undefined;  // Remove depth fail (not needed when clamped)
            }
        });

        conusPolylinesGroundClamped = true;
        console.log(`Ground clamping enabled on ${conusPolylineEntities.length} CONUS polylines`);
    }

    /**
     * Load all domain layers from domain-assets.json
     * Domain layers are global (not county-specific) and always visible
     */
    async function loadAllDomainLayers() {
        try {
            const response = await fetch('domain-assets.json');
            if (!response.ok) return;

            const data = await response.json();
            const domains = data.domains || {};

            for (const [domainName, domain] of Object.entries(domains)) {
                if (!domain.assetId) continue;  // Skip if no asset configured

                try {
                    // Handle imagery type assets differently
                    if (domain.type === 'imagery') {
                        console.log(`Loading imagery asset: ${domainName} (ID: ${domain.assetId})`);
                        const imageryProvider = await Cesium.IonImageryProvider.fromAssetId(domain.assetId);
                        console.log(`ImageryProvider created for ${domainName}`);
                        const layer = viewer.imageryLayers.addImageryProvider(imageryProvider);
                        // Make layer semi-transparent so base map shows through
                        layer.alpha = domain.alpha || 0.7;
                        console.log(`Imagery layer added to viewer: ${domainName}`);

                        // Store reference for CONUS layer so we can hide it later
                        if (domainName === 'conus') {
                            conusLayer = layer;
                            conusLayerType = 'imagery';
                            console.log('CONUS imagery layer reference stored');
                        }

                        console.log(`Imagery layer loaded: ${domainName}`);
                        continue;
                    }

                    // Load as GeoJSON (default or explicit geojson type)
                    const resource = await Cesium.IonResource.fromAssetId(domain.assetId);
                    const isConus = domainName === 'conus';
                    const isNonConus = domainName === 'nonconus';

                    // CONUS/Non-CONUS layers: navy outline with transparent fill (national level)
                    // Other domain layers: use their defined colors
                    let strokeColor, fillColor, strokeWidth;
                    if (isConus || isNonConus) {
                        // National outline (navy), transparent fill
                        strokeColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalColor);
                        fillColor = Cesium.Color.TRANSPARENT;
                        strokeWidth = HIGHLIGHT_CONFIG.polygonStrokeWidth;
                    } else {
                        const color = Cesium.Color.fromCssColorString(domain.color || '#FFFF00');
                        const alpha = domain.alpha || 0.3;
                        strokeColor = color;
                        fillColor = color.withAlpha(alpha);
                        strokeWidth = 2;
                    }

                    const dataSource = await Cesium.GeoJsonDataSource.load(resource, {
                        stroke: strokeColor,
                        fill: fillColor,
                        strokeWidth: strokeWidth,
                        markerColor: strokeColor,
                        markerSize: 36,
                        clampToGround: true
                    });

                    dataSource.name = domainName;
                    await viewer.dataSources.add(dataSource);

                    // Store reference for CONUS/Non-CONUS layers and configure styling
                    if (isConus) {
                        conusLayer = dataSource;
                        conusLayerType = 'geojson';
                        console.log('CONUS GeoJSON layer reference stored');

                        // Style CONUS polygons with navy polyline outline (national level)
                        // Note: Polygon outlines don't work with terrain clamping, so we use polylines
                        const nationalColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalColor);
                        dataSource.entities.values.forEach(entity => {
                            // Extract state FIPS from existing properties and ensure gislink is set
                            // This enables click navigation to wiki cards
                            let stateGislink = null;
                            if (entity.properties) {
                                const props = entity.properties.getValue(viewer.clock.currentTime);
                                // Check for existing FIPS properties from GeoJSON source
                                const stateFips = props.STATEFP || props.STATEFIPS || props.STATE || props.gislink || props.GEOID;
                                if (props.gislink) {
                                    stateGislink = String(props.gislink).padStart(2, '0').substring(0, 2);
                                } else if (stateFips) {
                                    // Ensure 2-digit format for state FIPS
                                    stateGislink = String(stateFips).padStart(2, '0').substring(0, 2);
                                    entity.properties.addProperty('gislink', stateGislink);
                                    console.log('CONUS entity gislink set:', entity.name, '→', stateGislink);
                                }
                            }
                            if (entity.polygon) {
                                // Light navy fill (94% transparent), no outline (outlines don't work with terrain)
                                entity.polygon.show = true;
                                entity.polygon.material = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalFillColor).withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.conusFillBoost);
                                entity.polygon.outline = false;
                                entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                                entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;
                                // Add polyline to trace the boundary (navy color, thinner width for national)
                                // NOT ground-clamped initially for immediate visibility; clamping enabled on first state click
                                const polylineEntity = addPolygonOutline(dataSource, entity, nationalColor, HIGHLIGHT_CONFIG.nationalStrokeWidth, false, 1);
                                if (polylineEntity) {
                                    // Tag with state FIPS so the selected state's CONUS border can be
                                    // hidden in state/county view — otherwise it stays coincident with
                                    // the state-asset outline and the two clamped lines z-fight ("broken" look).
                                    if (stateGislink) {
                                        if (!polylineEntity.properties) {
                                            polylineEntity.properties = new Cesium.PropertyBag();
                                        }
                                        if (!polylineEntity.properties.hasProperty('gislink')) {
                                            polylineEntity.properties.addProperty('gislink', stateGislink);
                                        }
                                    }
                                    conusPolylineEntities.push(polylineEntity);
                                }
                            }
                        });

                        // Position camera directly above CONUS center, looking straight down
                        // CONUS center: ~(-95.8, 37.0), altitude 6000km for full view
                        viewer.camera.setView({
                            destination: Cesium.Cartesian3.fromDegrees(-95.8, 37.0, 6000000),
                            orientation: {
                                heading: Cesium.Math.toRadians(0),
                                pitch: Cesium.Math.toRadians(-90),  // Straight down
                                roll: 0
                            }
                        });
                        console.log('CONUS layer loaded - camera positioned directly above center');
                    } else if (isNonConus) {
                        nonConusLayer = dataSource;
                        console.log('Non-CONUS GeoJSON layer reference stored');

                        // Style Non-CONUS polygons with navy polyline outline (national level)
                        // Note: Polygon outlines don't work with terrain clamping, so we use polylines
                        const nonConusColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalColor);
                        dataSource.entities.values.forEach(entity => {
                            // Extract state FIPS from existing properties and ensure gislink is set
                            let stateGislink = null;
                            if (entity.properties) {
                                const props = entity.properties.getValue(viewer.clock.currentTime);
                                const stateFips = props.STATEFP || props.STATEFIPS || props.STATE || props.gislink || props.GEOID;
                                if (props.gislink) {
                                    stateGislink = String(props.gislink).padStart(2, '0').substring(0, 2);
                                } else if (stateFips) {
                                    stateGislink = String(stateFips).padStart(2, '0').substring(0, 2);
                                    entity.properties.addProperty('gislink', stateGislink);
                                }
                            }
                            if (entity.polygon) {
                                // Light navy fill (94% transparent), no outline (outlines don't work with terrain)
                                entity.polygon.show = true;
                                entity.polygon.material = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalFillColor).withAlpha(HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.conusFillBoost);
                                entity.polygon.outline = false;
                                entity.polygon.heightReference = Cesium.HeightReference.CLAMP_TO_GROUND;
                                entity.polygon.classificationType = Cesium.ClassificationType.TERRAIN;
                                // Add polyline to trace the boundary (navy color, thinner width for national)
                                // NOT ground-clamped initially for immediate visibility; clamping enabled on first state click
                                const polylineEntity = addPolygonOutline(dataSource, entity, nonConusColor, HIGHLIGHT_CONFIG.nationalStrokeWidth, false, 1);
                                if (polylineEntity) {
                                    // Tag with state FIPS so AK/HI/territory CONUS borders can also be
                                    // hidden in state view (same coincident-line z-fight fix as CONUS).
                                    if (stateGislink) {
                                        if (!polylineEntity.properties) {
                                            polylineEntity.properties = new Cesium.PropertyBag();
                                        }
                                        if (!polylineEntity.properties.hasProperty('gislink')) {
                                            polylineEntity.properties.addProperty('gislink', stateGislink);
                                        }
                                    }
                                    conusPolylineEntities.push(polylineEntity);
                                }
                            }
                        });
                        // NOTE: No zoomTo() for non-CONUS - camera is positioned by CONUS layer
                        console.log('Non-CONUS layer loaded (AK, HI, territories)');
                    } else {
                        // Configure entity rendering with zoom-dependent labels (not for CONUS/non-CONUS)
                        configureEntityRendering(dataSource, {
                            addLabels: true,
                            labelMaxDistance: 20000  // Labels visible below 20km altitude
                        });
                    }

                    console.log(`Domain layer loaded: ${domainName} (${dataSource.entities.values.length} entities)`);
                } catch (err) {
                    console.error(`Failed to load domain ${domainName}:`, err);
                }
            }

        } catch (err) {
            console.warn('Could not load domain-assets.json:', err.message);
        }
    }

    /**
     * Hide CONUS layer (called when navigating to a state or county)
     * Handles both imagery layers and GeoJSON data sources
     * Also hides non-CONUS layer (AK, HI, territories)
     */
    function hideConusLayer() {
        if (conusLayer) {
            conusLayer.show = false;
        }
        if (nonConusLayer) {
            nonConusLayer.show = false;
        }
        console.log('CONUS + Non-CONUS layers hidden');
    }

    /**
     * Hide the selected state's polygon in the CONUS layer so its red state-view
     * fill shows pure (without the navy CONUS polygon bleeding through). The CONUS
     * polyline for that state is on a separate entity without gislink, so it stays
     * visible and continues to render the state border as navy.
     * @param {string} stateFips - 2-digit state FIPS code
     */
    function hideStatePolygonInConus(stateFips) {
        if (!conusLayer || !stateFips) return;
        const fips = String(stateFips).padStart(2, '0');
        conusLayer.entities.values.forEach(entity => {
            if (!entity.polygon || !entity.properties || !entity.properties.hasProperty('gislink')) return;
            const gl = String(entity.properties.gislink.getValue(viewer.clock.currentTime));
            if (gl === fips) entity.polygon.show = false;
        });
    }

    // Tracks which state's CONUS border is currently raised on-top (geodesic) so it
    // can be returned to the clamped national style when navigation leaves it.
    let raisedConusBorderFips = null;

    function raiseConusStateBorder(stateFips) {
        // Return any previously-raised border to the clamped national style first
        clearRaisedConusStateBorder();
        if (!stateFips) return;
        const fips = String(stateFips).padStart(2, '0');
        const navy = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalColor);
        conusPolylineEntities.forEach(p => {
            if (!p || !p.polyline || !p.properties || !p.properties.hasProperty('gislink')) return;
            if (String(p.properties.gislink.getValue(viewer.clock.currentTime)) !== fips) return;
            p.show = true;
            p.polyline.clampToGround = false;            // float free of the clamped county batch
            p.polyline.arcType = Cesium.ArcType.GEODESIC;
            p.polyline.material = navy;
            p.polyline.depthFailMaterial = navy;         // stay visible even where occluded
            p.polyline.width = HIGHLIGHT_CONFIG.polygonStrokeWidth;  // bolder than national so it reads as the state outline
        });
        raisedConusBorderFips = fips;
    }

    function clearRaisedConusStateBorder() {
        if (!raisedConusBorderFips) return;
        const fips = raisedConusBorderFips;
        conusPolylineEntities.forEach(p => {
            if (!p || !p.polyline || !p.properties || !p.properties.hasProperty('gislink')) return;
            if (String(p.properties.gislink.getValue(viewer.clock.currentTime)) !== fips) return;
            // Restore the clamped national style (matches enableConusGroundClamping).
            // Only re-clamp if the rest of the CONUS borders are clamped; otherwise the
            // borders are all still geodesic (no state has been opened yet).
            if (conusPolylinesGroundClamped) {
                p.polyline.clampToGround = true;
                p.polyline.arcType = undefined;
                p.polyline.depthFailMaterial = undefined;
            }
            p.polyline.width = HIGHLIGHT_CONFIG.nationalStrokeWidth;
            // material/alpha is restored by updateConusZoomOpacity on the next camera change
        });
        raisedConusBorderFips = null;
    }

    /**
     * Re-show all polygons in the CONUS layer (called when returning to home view).
     */
    function showAllStatePolygonsInConus() {
        if (!conusLayer) return;
        conusLayer.entities.values.forEach(entity => {
            if (entity.polygon) entity.polygon.show = true;
        });
        // Return the raised state border to the normal clamped national style
        clearRaisedConusStateBorder();
    }

    /**
     * Show CONUS layer (called when returning to home view)
     * Also shows non-CONUS layer (AK, HI, territories)
     */
    function showConusLayer() {
        if (conusLayer) {
            conusLayer.show = true;
        }
        if (nonConusLayer) {
            nonConusLayer.show = true;
        }
        // Restore any state polygon hidden by hideStatePolygonInConus()
        showAllStatePolygonsInConus();
        console.log('CONUS + Non-CONUS layers shown');
    }

    // ===================================
    // ZOOM-BASED CONUS OPACITY
    // Fade CONUS polylines and fills as camera zooms to state level
    // ===================================
    let lastConusOpacityUpdate = 0;
    const CONUS_OPACITY_THROTTLE = 100; // ms

    /**
     * Update CONUS polyline and fill opacity based on camera altitude
     * Called on camera change (throttled)
     */
    function updateConusZoomOpacity() {
        const altitude = viewer.camera.positionCartographic.height;
        const zoomOpacity = getConusZoomOpacity(altitude);
        const nationalColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalColor);
        const nationalFillColor = Cesium.Color.fromCssColorString(HIGHLIGHT_CONFIG.nationalFillColor);

        // Update CONUS polylines (fade to 60% min)
        conusPolylineEntities.forEach(entity => {
            if (entity.polyline) {
                entity.polyline.material = nationalColor.withAlpha(zoomOpacity);
            }
        });

        // CONUS/Non-CONUS polygon fills: pinned at boosted alpha regardless of zoom.
        // The previous altitude fade dropped fills to 0.30 at state level, which made
        // the navy wash invisible. Keep saturated navy bold so layered nav reads at
        // every zoom (US always identifiably navy behind selected states).
        const fillOpacity = HIGHLIGHT_CONFIG.polygonFillAlpha + HIGHLIGHT_CONFIG.conusFillBoost;

        [conusLayer, nonConusLayer].forEach(layer => {
            if (layer && layer.entities) {
                layer.entities.values.forEach(entity => {
                    if (entity.polygon) {
                        entity.polygon.material = nationalFillColor.withAlpha(fillOpacity);
                    }
                });
            }
        });
    }

    // Set up camera change listener for CONUS opacity
    viewer.camera.changed.addEventListener(() => {
        const now = Date.now();
        if (now - lastConusOpacityUpdate < CONUS_OPACITY_THROTTLE) return;
        lastConusOpacityUpdate = now;
        updateConusZoomOpacity();
    });

    // Expose CONUS layer functions globally
    window.hideConusLayer = hideConusLayer;
    window.showConusLayer = showConusLayer;
    window.hideStatePolygonInConus = hideStatePolygonInConus;
    window.showAllStatePolygonsInConus = showAllStatePolygonsInConus;
    window.updateConusZoomOpacity = updateConusZoomOpacity;

    // NOTE: loadAllDomainLayers() is already called in the initial setTimeout at line 753
    // Do not call it again here to prevent duplicate loading

}); // End of DOMContentLoaded