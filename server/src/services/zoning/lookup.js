const mongoose = require('mongoose');
const turf = require('@turf/turf');
const Zone = require('../../models/Zone');
const Rule = require('../../models/Rule');
const pilotRules = require('../../rules/pilotRules');
const {
  NATIONAL_DEFAULT_RULE,
  getRuleForRegionAndZone,
  findEstateByPoint,
  isWithinIndia,
  inferStateByPoint,
} = require('../../rules/panIndiaRules');

/**
 * Looks up the municipal zone and corresponding building rules for a plot.
 * Resolution order (4-Layer Pan-India Strategy):
 *   1. Official MongoDB Zone ($geoIntersects) -> active DB Rule
 *   2. Layer 1 Pan-India Industrial Estate corridor (IILB)
 *   3. Layer 3 User-selected State + Zone override (marked indicative: true)
 *   4. Offline pilot bounds fallback (Coimbatore / Tamil Nadu)
 *
 * @param {Object} plot - GeoJSON Polygon
 * @param {Object} options - { overrideRegion?, overrideZoneCode? }
 */
async function lookupZoneAndRules(plot, options = {}) {
  const isDbConnected = mongoose.connection.readyState === 1;
  const plotCenter = turf.centroid(turf.polygon(plot.coordinates)).geometry.coordinates;
  const [lng, lat] = plotCenter;

  // 1. Official MongoDB $geoIntersects lookup
  if (isDbConnected) {
    try {
      const zone = await Zone.findOne({
        geometry: {
          $geoIntersects: {
            $geometry: plot,
          },
        },
      }).lean();

      if (zone) {
        const rule = await Rule.findOne({ zoneCode: zone.code, status: 'active' }).lean();
        return {
          zone,
          rules: rule || getRuleForRegionAndZone(zone.region, zone.code) || pilotRules,
          outsideCoverage: false,
          indicative: false,
          coverageSource: 'official_zone_map',
        };
      }
    } catch (err) {
      console.warn('[Zoning] DB lookup error, falling back:', err.message);
    }
  }

  // 2. Layer 1: Pan-India Industrial Estate Corridors (SIPCOT, MIDC, KIADB, GIDC, TSIIC, UPSIDA, HSIIDC)
  const estate = findEstateByPoint(lng, lat);
  if (estate) {
    let dbRule = null;
    if (isDbConnected) {
      dbRule = await Rule.findOne({ zoneCode: estate.code, status: 'active' }).lean().catch(() => null);
    }
    const estateRule = dbRule || getRuleForRegionAndZone(estate.region, estate.code) || pilotRules;
    return {
      zone: { code: estate.code, name: estate.name, region: estate.region },
      rules: estateRule,
      outsideCoverage: false,
      indicative: false,
      coverageSource: 'industrial_estate_corridor',
    };
  }

  // 3. Layer 3: User-selected State + Zone override for unmapped parcels
  if (options.overrideRegion) {
    let dbRule = null;
    if (isDbConnected && options.overrideZoneCode) {
      dbRule = await Rule.findOne({ zoneCode: options.overrideZoneCode, status: 'active' }).lean().catch(() => null);
    }
    const stateRule = dbRule || getRuleForRegionAndZone(options.overrideRegion, options.overrideZoneCode);
    if (stateRule) {
      return {
        zone: {
          code: stateRule.zoneCode,
          name: `${stateRule.zoneName} (User Selected)`,
          region: options.overrideRegion,
        },
        rules: stateRule,
        outsideCoverage: false,
        indicative: true,
        coverageSource: 'user_override',
      };
    }
  }

  // 4. Pan-India Automatic Indicative Fallback (anywhere within India)
  if (isWithinIndia(lng, lat)) {
    const inferredState = inferStateByPoint(lng, lat);
    const stateRule = inferredState ? getRuleForRegionAndZone(inferredState) : null;
    const fallbackRule = stateRule || NATIONAL_DEFAULT_RULE;
    return {
      zone: {
        code: fallbackRule.zoneCode,
        name: `${fallbackRule.zoneName} (Indicative)`,
        region: inferredState || 'India',
      },
      rules: fallbackRule,
      outsideCoverage: false,
      indicative: true,
      coverageSource: inferredState ? 'pan_india_state_fallback' : 'pan_india_national_fallback',
    };
  }

  return {
    zone: null,
    rules: null,
    outsideCoverage: true,
    indicative: false,
    coverageSource: 'none',
  };
}

module.exports = { lookupZoneAndRules };
