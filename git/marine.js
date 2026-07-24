// VegaVault — sea-record water-body shading (NORMALIZED_DASHBOARD_SPEC.md §4d/§8).
//
// A sea record's honest location is a NAMED BODY OF WATER, not a point: "the
// Mediterranean", not 35.000N/20.000E — the source gives a basin, and the build
// pins its centroid so the record is clickable. So when a sea record is selected
// we shade the actual water body it happened in, which shows the real (coarse)
// extent of what the source told us instead of implying a precise position.
//
// Gazetteer: git/data/marine.geojson (Natural Earth ne_10m_geography_marine_polys,
// 296 named features). Loaded lazily on the first sea record — it is ~1 MB and
// most sessions never touch a sea record.
(function () {
  'use strict';

  const SEA = '#99CCFF';          // VV-ICD-001 ice — the sea domain colour
  const ENTITY_ID = 'vv-marine-body';
  const LABEL_ID = 'vv-marine-label';

  let features = null;            // [{ properties, geometry, _bbox }]
  let loading = null;
  let active = false;

  function bboxOf(geom) {
    let minX = 180, minY = 90, maxX = -180, maxY = -90;
    const scan = (ring) => ring.forEach(([x, y]) => {
      if (x < minX) minX = x; if (x > maxX) maxX = x;
      if (y < minY) minY = y; if (y > maxY) maxY = y;
    });
    if (geom.type === 'Polygon') geom.coordinates.forEach(scan);
    else if (geom.type === 'MultiPolygon') geom.coordinates.forEach(p => p.forEach(scan));
    return [minX, minY, maxX, maxY];
  }

  function load() {
    if (features) return Promise.resolve(features);
    if (loading) return loading;
    loading = fetch('data/marine.geojson')
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(fc => {
        features = (fc.features || []).map(f => ({
          properties: f.properties || {},
          geometry: f.geometry,
          _bbox: bboxOf(f.geometry),
        }));
        console.log(`[VVMarine] gazetteer loaded (${features.length} named bodies)`);
        return features;
      })
      .catch(e => { console.warn('[VVMarine] gazetteer unavailable:', e.message); features = []; return features; });
    return loading;
  }

  // ---- point in polygon (ray-cast, even-odd, holes respected) ----
  function inRing(lat, lng, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      if (((yi > lat) !== (yj > lat)) &&
          (lng < ((xj - xi) * (lat - yi)) / (yj - yi + Number.EPSILON) + xi)) inside = !inside;
    }
    return inside;
  }

  function inPolygon(lat, lng, rings) {
    if (!rings.length || !inRing(lat, lng, rings[0])) return false;
    for (let h = 1; h < rings.length; h++) if (inRing(lat, lng, rings[h])) return false;
    return true;
  }

  function findBody(lat, lng) {
    if (!features || lat == null || lng == null) return null;
    for (const f of features) {
      const b = f._bbox;
      if (lng < b[0] || lng > b[2] || lat < b[1] || lat > b[3]) continue;
      const g = f.geometry;
      if (g.type === 'Polygon') {
        if (inPolygon(lat, lng, g.coordinates)) return f;
      } else if (g.type === 'MultiPolygon') {
        for (const poly of g.coordinates) if (inPolygon(lat, lng, poly)) return f;
      }
    }
    return null;
  }

  // Natural Earth shouts ocean names; smaller bodies are title case.
  function prettyName(n) {
    if (!n || n !== n.toUpperCase()) return n;
    return n.toLowerCase().replace(/\b([a-z])/g, (m, c) => c.toUpperCase());
  }

  // ---- shading ----
  function ringToDegreesArray(ring) {
    const out = [];
    for (const [x, y] of ring) { out.push(x, y); }
    return out;
  }

  function clear() {
    if (!window.viewer) return;
    [ENTITY_ID, LABEL_ID].forEach(id => {
      const e = viewer.entities.getById(id);
      if (e) viewer.entities.remove(e);
    });
    active = false;
  }

  function shade(feature) {
    if (!window.viewer || !feature) return null;
    clear();

    const g = feature.geometry;
    const name = prettyName(feature.properties.name);
    // Pick the largest ring (a MultiPolygon basin may have many islands/parts);
    // shading every part of, say, the Pacific would be a lot of geometry for no
    // extra meaning, so we shade the part the record actually sits in.
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;

    const hierarchies = polys.map(rings => new Cesium.PolygonHierarchy(
      Cesium.Cartesian3.fromDegreesArray(ringToDegreesArray(rings[0])),
      (rings.slice(1) || []).map(h => new Cesium.PolygonHierarchy(
        Cesium.Cartesian3.fromDegreesArray(ringToDegreesArray(h))
      ))
    ));

    // One entity per part would clutter the entity list; Cesium has no native
    // multi-polygon entity, so shade the part containing the record (already
    // chosen by findBody) plus any others as a single merged set of positions is
    // not possible — use the biggest part, which is the basin proper.
    const biggest = hierarchies.reduce((a, b) =>
      (b.positions.length > a.positions.length ? b : a), hierarchies[0]);

    const ent = viewer.entities.add({
      id: ENTITY_ID,
      name: name || 'Water body',
      polygon: {
        hierarchy: biggest,
        material: Cesium.Color.fromCssColorString(SEA).withAlpha(0.16),
        outline: false,                       // outlines are unsupported on terrain-clamped geometry
        classificationType: Cesium.ClassificationType.TERRAIN,
        height: undefined,
      },
    });
    active = true;
    console.log(`[VVMarine] shaded ${name}`);
    return ent;
  }

  /**
   * Shade the water body containing (lat,lng). Returns the body name, or null if
   * the point falls outside every named body (open ocean gaps, or a coastal case
   * the source mislabeled as sea) — in which case nothing is drawn and the pin
   * alone stands, which is the honest outcome.
   */
  async function showSeaRecord(lat, lng) {
    if (lat == null || lng == null) return null;
    await load();
    const f = findBody(lat, lng);
    if (!f) { clear(); return null; }
    shade(f);
    return prettyName(f.properties.name);
  }

  window.VVMarine = {
    showSeaRecord,
    findBody,
    prettyName,
    clear,
    isActive: () => active,
    load,
  };
})();
