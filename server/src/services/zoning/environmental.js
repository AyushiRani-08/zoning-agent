const mongoose = require('mongoose');
const turf = require('@turf/turf');
const EnvironmentalFeature = require('../../models/EnvironmentalFeature');
const { withTimeoutAndRetry } = require('../../utils/resilience');

// Known pilot waterbodies (offline/fallback safety net when DB/Overpass are unavailable)
const KNOWN_WATERBODIES = [
  {
    name: 'Kumaraswamy Lake (Coimbatore)',
    type: 'water_body',
    severity: 'prohibited',
    bufferM: 30,
    source: 'TNGIS / OpenStreetMap Waterbody Registry',
    // Covers Kumaraswamy Lake west of Thadagam Rd
    bounds: [76.937, 10.996, 76.952, 11.006],
  },
  {
    name: 'Valankulam Lake (Coimbatore)',
    type: 'water_body',
    severity: 'prohibited',
    bufferM: 30,
    source: 'TNGIS / OpenStreetMap Waterbody Registry',
    bounds: [76.958, 10.985, 76.973, 10.994],
  },
];

/**
 * Query OpenStreetMap Overpass API around the plot for waterbodies, wetlands, or forests.
 */
async function queryOsmEnvironmentalFeatures(bbox) {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  // Expand search box by ~50m (~0.0005 deg) to catch adjacent waterbody buffers
  const pad = 0.0005;
  const s = minLat - pad;
  const w = minLng - pad;
  const n = maxLat + pad;
  const e = maxLng + pad;

  const query = `[out:json][timeout:3];(
    way["natural"~"water|wetland"](${s},${w},${n},${e});
    relation["natural"~"water|wetland"](${s},${w},${n},${e});
    way["waterway"~"river|canal|drain|stream"](${s},${w},${n},${e});
    way["landuse"~"reservoir|forest"](${s},${w},${n},${e});
  );out tags center 10;`;

  try {
    const data = await withTimeoutAndRetry(
      async (signal) => {
        const res = await fetch(process.env.OVERPASS_URL || 'https://overpass-api.de/api/interpreter', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: `data=${encodeURIComponent(query)}`,
          signal,
        });
        if (!res.ok) throw new Error(`Overpass status ${res.status}`);
        return res.json();
      },
      { timeoutMs: 3500, retries: 1, label: 'overpass_env' }
    );
    const elements = Array.isArray(data?.elements) ? data.elements : [];

    return elements.map((el) => {
      const tags = el.tags || {};
      const isWater = Boolean(tags.natural === 'water' || tags.natural === 'wetland' || tags.waterway || tags.landuse === 'reservoir');
      const name = tags.name || tags['name:en'] || (isWater ? 'Unnamed Water Body / Channel' : 'Forest / Green Reserve');
      return {
        type: isWater ? 'water_body' : 'forest',
        name,
        severity: isWater ? 'prohibited' : 'conditional',
        bufferM: isWater ? 30 : 0,
        source: 'OpenStreetMap Overpass (Live GIS)',
        message: isWater
          ? `Plot overlaps or lies within 30m buffer of water body (${name}) — construction restricted.`
          : `Plot overlaps or borders forest/green zone (${name}) — environmental clearance required.`,
      };
    });
  } catch {
    return [];
  }
}

/**
 * Checks whether a plot intersects any mapped environmental or hazard features
 * (flood plains, CRZ, water bodies, forests, heritage buffers).
 *
 * @param {Object} plot - GeoJSON Polygon
 * @returns {Promise<{ alerts: Array, hasProhibited: boolean, hasConditional: boolean }>}
 */
async function checkEnvironmentalConstraints(plot) {
  const alerts = [];
  const plotPoly = turf.polygon(plot.coordinates);
  const plotCentroid = turf.centroid(plotPoly).geometry.coordinates;
  const [lng, lat] = plotCentroid;
  const bbox = turf.bbox(plotPoly);

  // 1. Query MongoDB EnvironmentalFeature collection when connected
  if (mongoose.connection.readyState === 1) {
    try {
      const hits = await EnvironmentalFeature.find({
        geometry: {
          $geoIntersects: {
            $geometry: plot,
          },
        },
      }).lean();

      for (const hit of hits) {
        alerts.push({
          type: hit.type,
          name: hit.name,
          severity: hit.severity,
          bufferM: hit.bufferM || 0,
          source: hit.source,
          message:
            hit.severity === 'prohibited'
              ? `Plot intersects restricted ${hit.type.replace('_', ' ')} zone: ${hit.name}`
              : `Plot falls within ${hit.type.replace('_', ' ')} zone (${hit.name}) — clearance / ${hit.bufferM || 0}m buffer check required`,
        });
      }
    } catch (err) {
      console.warn('[Environmental] DB check failed:', err.message);
    }
  }

  // 2. Live OpenStreetMap Overpass check for waterbodies / wetlands / forests
  const osmHits = await queryOsmEnvironmentalFeatures(bbox);
  for (const hit of osmHits) {
    if (!alerts.some((a) => a.name === hit.name && a.type === hit.type)) {
      alerts.push(hit);
    }
  }

  // 3. Known pilot waterbody bounds fallback (if Overpass is offline/throttled)
  if (!alerts.some((a) => a.type === 'water_body')) {
    for (const wb of KNOWN_WATERBODIES) {
      const [minLng, minLat, maxLng, maxLat] = wb.bounds;
      if (bbox[2] >= minLng && bbox[0] <= maxLng && bbox[3] >= minLat && bbox[1] <= maxLat) {
        alerts.push({
          type: wb.type,
          name: wb.name,
          severity: wb.severity,
          bufferM: wb.bufferM,
          source: wb.source,
          message: `Plot overlaps or lies within ${wb.bufferM}m buffer of ${wb.name} — construction prohibited on water bodies.`,
        });
      }
    }
  }

  // 4. Coastal Regulation Zone (CRZ) heuristic proximity advisory for Indian coastline
  const nearChennaiCoast = lng >= 80.24 && lng <= 80.32 && lat >= 12.80 && lat <= 13.20;
  const nearMumbaiCoast = lng >= 72.77 && lng <= 72.92 && lat >= 18.89 && lat <= 19.25;
  if ((nearChennaiCoast || nearMumbaiCoast) && !alerts.some((a) => a.type === 'crz')) {
    alerts.push({
      type: 'crz',
      name: 'Coastal Regulation Zone (CRZ) Proximity Advisory',
      severity: 'conditional',
      bufferM: 500,
      source: 'NCSCM / CRZ Notification 2019 (Indicative)',
      message: 'Plot lies near a coastal belt; verify CRZ-I/II/III clearance before construction.',
    });
  }

  return {
    alerts,
    hasProhibited: alerts.some((a) => a.severity === 'prohibited'),
    hasConditional: alerts.some((a) => a.severity === 'conditional'),
  };
}

module.exports = { checkEnvironmentalConstraints };
