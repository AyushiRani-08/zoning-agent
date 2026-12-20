const mongoose = require('mongoose');
const turf = require('@turf/turf');
const Zone = require('../../models/Zone');
const Rule = require('../../models/Rule');
const { resolveJurisdiction } = require('./jurisdictionResolver');

/**
 * Resolves only active, sourced records. Missing map coverage is not guessed.
 *
 * @param {Object} plot - GeoJSON Polygon
 * @param {Object} options - { overrideRegion?, overrideZoneCode? }
 */
async function lookupZoneAndRules(plot, options = {}) {
  const isDbConnected = mongoose.connection.readyState === 1;

  if (isDbConnected) {
    try {
      const candidates = await Zone.find({
        status: 'active',
        sourceUrl: { $exists: true, $ne: '' },
        effectiveDate: { $lte: new Date() },
        $or: [{ effectiveUntil: null }, { effectiveUntil: { $gt: new Date() } }],
        geometry: {
          $geoIntersects: {
            $geometry: plot,
          },
        },
      }).lean();
      const containedZones = candidates.filter((candidate) => {
        if (!candidate.source || !candidate.sourceReference || !candidate.effectiveDate) return false;
        const zoneFeature = turf.feature(candidate.geometry);
        const plotFeature = turf.polygon(plot.coordinates);
        return turf.booleanContains(zoneFeature, plotFeature);
      });

      const resolution = resolveJurisdiction(containedZones);

      if (resolution.ambiguous) {
        console.error(`[Zoning] Parcel is fully contained by ${resolution.candidates.length} active zones at the same jurisdiction level; refusing ambiguous classification.`);
        return {
          zone: null,
          rules: null,
          outsideCoverage: true,
          indicative: false,
          coverageSource: 'ambiguous_zone_match',
        };
      }

      const zone = resolution.zone;
      if (zone) {
        const rule = await findActiveRule(zone.code, zone.region);
        if (rule && !hasCompleteRuleSources(rule)) {
          console.error(`[Zoning] Active rule ${rule.ruleVersion} has incomplete source metadata.`);
          return {
            zone,
            rules: null,
            outsideCoverage: true,
            indicative: false,
            coverageSource: 'incomplete_rule_sources',
          };
        }
        return {
          zone,
          rules: rule,
          outsideCoverage: !rule,
          indicative: false,
          hierarchyChain: resolution.hierarchyChain,
          coverageSource: rule ? 'sourced_database_zone' : 'no_active_rule',
        };
      }
    } catch (err) {
      console.error('[Zoning] Database lookup failed:', err.message);
      throw err;
    }
  }

  if (!isDbConnected) {
    return {
      zone: null,
      rules: null,
      outsideCoverage: true,
      indicative: false,
      coverageSource: 'database_unavailable',
    };
  }

  if (options.overrideZoneCode) {
    const rule = await findActiveRule(options.overrideZoneCode, options.overrideRegion);
    if (rule && hasCompleteRuleSources(rule)) {
      return {
        zone: {
          code: rule.zoneCode,
          name: `${rule.zoneName} (User Selected)`,
          region: rule.region,
        },
        rules: rule,
        outsideCoverage: false,
        indicative: true,
        coverageSource: 'user_selected_sourced_rule',
      };
    }
  }

  return {
    zone: null,
    rules: null,
    outsideCoverage: true,
    indicative: false,
    coverageSource: 'no_sourced_zone',
  };
}

function hasCompleteRuleSources(rule) {
  const requiredFields = [
    'permittedUses',
    'far',
    'minRoadWidthM',
    'maxHeightM',
    'groundCoveragePct',
    'setbacks.front',
    'setbacks.side',
    'setbacks.rear',
  ];
  const sourceKeys = rule.fieldSources instanceof Map
    ? Object.fromEntries(rule.fieldSources)
    : rule.fieldSources || {};
  const sourceDocuments = rule.sourceDocuments || [];
  const documentsByKey = new Map(sourceDocuments.map((source) => [source.key, source]));
  return Boolean(rule.effectiveDate)
    && requiredFields.every((field) => {
      const source = documentsByKey.get(sourceKeys[field]);
      return source && source.url && source.reference && source.effectiveDate;
    });
}

async function findActiveRule(zoneCode, region) {
  const filter = {
    zoneCode,
    status: 'active',
    effectiveDate: { $lte: new Date() },
    $or: [{ effectiveUntil: null }, { effectiveUntil: { $gt: new Date() } }],
  };
  if (region) filter.region = region;
  return Rule.findOne(filter).sort({ effectiveDate: -1 }).lean();
}

module.exports = { lookupZoneAndRules };
