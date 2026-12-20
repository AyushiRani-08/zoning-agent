// Core calculator: plot polygon + rules -> area, buildable footprint, max floor area, verdict.
// Pure functions: no LLM, no database, no HTTP. Rules are passed in.

const turf = require('@turf/turf');
const { computePerEdgeFootprint } = require('../geometry/setback');
const { evaluateWarehouseOps } = require('./warehouseModule');

const MIN_USEFUL_FOOTPRINT_SQM = 200; // tune with your mentor

function validatePlot(plot) {
  if (!plot || plot.type !== 'Polygon') throw new Error('INVALID_GEOMETRY: expected a GeoJSON Polygon');
  const ring = plot.coordinates[0];
  if (!ring || ring.length < 4) throw new Error('INVALID_GEOMETRY: need at least 3 distinct points');
  const [first, last] = [ring[0], ring[ring.length - 1]];
  if (first[0] !== last[0] || first[1] !== last[1]) throw new Error('INVALID_GEOMETRY: ring is not closed');
  for (const [lng, lat] of ring) {
    if (Math.abs(lng) > 180 || Math.abs(lat) > 90) {
      throw new Error('INVALID_GEOMETRY: coordinates out of range (is it [lng, lat]?)');
    }
  }
  if (turf.kinks(turf.polygon(plot.coordinates)).features.length > 0) {
    throw new Error('INVALID_GEOMETRY: polygon crosses itself');
  }
}

function resolveEffectiveRules(rules, plotAreaSqM, roadWidthM, intendedUse = null) {
  let effective = {
    ...rules,
    setbacks: { ...rules.setbacks },
  };
  let appliedCondition = null;
  const conditionMissing = Array.isArray(rules.conditions)
    && rules.conditions.some((condition) => condition.minRoadWidthM != null || condition.maxRoadWidthM != null)
    && roadWidthM == null;

  if (Array.isArray(rules.conditions) && rules.conditions.length > 0) {
    // Pick the most specific matching condition (road width, plot size, intended use)
    const matches = rules.conditions.filter((cond) => {
      if (Array.isArray(cond.intendedUses) && cond.intendedUses.length > 0) {
        if (!intendedUse || !cond.intendedUses.includes(intendedUse)) return false;
      }
      if (cond.minRoadWidthM != null && (roadWidthM == null || roadWidthM < cond.minRoadWidthM)) return false;
      if (cond.maxRoadWidthM != null && (roadWidthM == null || roadWidthM > cond.maxRoadWidthM)) return false;
      if (cond.minPlotAreaSqM != null && plotAreaSqM < cond.minPlotAreaSqM) return false;
      if (cond.maxPlotAreaSqM != null && plotAreaSqM > cond.maxPlotAreaSqM) return false;
      return true;
    });

    if (matches.length > 0) {
      const best = matches[matches.length - 1];
      appliedCondition = best.label || `Matched road/plot condition`;
      if (best.far != null) effective.far = best.far;
      if (best.groundCoveragePct != null) effective.groundCoveragePct = best.groundCoveragePct;
      if (best.maxHeightM != null) effective.maxHeightM = best.maxHeightM;
      if (best.setbacks) {
        effective.setbacks = {
          front: best.setbacks.front ?? effective.setbacks.front,
          side: best.setbacks.side ?? effective.setbacks.side,
          rear: best.setbacks.rear ?? effective.setbacks.rear,
        };
      }
    }
  }

  return { effectiveRules: effective, appliedCondition, conditionMissing };
}

function runStudy(plot, intendedUse, rules, options = {}) {
  validatePlot(plot);
  const plotFeature = turf.polygon(plot.coordinates);
  const plotAreaSqM = turf.area(plotFeature);

  const roadWidthM = typeof options.roadWidthM === 'number' ? options.roadWidthM : null;
  const { effectiveRules, appliedCondition, conditionMissing } =
    resolveEffectiveRules(rules, plotAreaSqM, roadWidthM, intendedUse);

  // 1. Use check
  let useStatus = 'prohibited';
  if (effectiveRules.permittedUses.includes(intendedUse)) useStatus = 'permitted';
  else if (effectiveRules.conditionalUses.includes(intendedUse)) useStatus = 'conditional';

  // 2. Buildable footprint calculation
  let footprintAreaSqM = 0;
  let footprintPolygon = null;
  let method = 'uniform inward buffer (largest setback)';
  let edgeBreakdown = null;

  if (typeof options.frontEdgeIndex === 'number') {
    const res = computePerEdgeFootprint(plot, options.frontEdgeIndex, effectiveRules.setbacks);
    if (res) {
      footprintAreaSqM = res.area;
      footprintPolygon = res.polygon;
      edgeBreakdown = res.edges;
    }
    method = `per-edge setbacks (front: ${effectiveRules.setbacks.front}m, rear: ${effectiveRules.setbacks.rear}m, side: ${effectiveRules.setbacks.side}m)`;
  } else {
    // Option B fallback: uniform inward buffer using largest setback
    const maxSetback = Math.max(effectiveRules.setbacks.front, effectiveRules.setbacks.side, effectiveRules.setbacks.rear);
    const shrunk = turf.buffer(plotFeature, -maxSetback, { units: 'meters' });
    footprintAreaSqM = shrunk ? turf.area(shrunk) : 0;
    footprintPolygon = shrunk;
    method = 'uniform inward buffer (largest setback)';
  }

  // 3. Limits
  const maxFloorAreaSqM = effectiveRules.far * plotAreaSqM;
  const coverageCapSqM = Number.isFinite(effectiveRules.groundCoveragePct)
    ? (effectiveRules.groundCoveragePct / 100) * plotAreaSqM
    : null;
  const maxFootprintSqM = coverageCapSqM === null
    ? footprintAreaSqM
    : Math.min(footprintAreaSqM, coverageCapSqM);
  const estFloors = maxFootprintSqM > 0 ? maxFloorAreaSqM / maxFootprintSqM : 0;

  // 4. Verdict
  const reasons = [];
  const roadTooNarrow = roadWidthM !== null
    && effectiveRules.minRoadWidthM
    && roadWidthM < effectiveRules.minRoadWidthM;

  let verdict;
  if (useStatus === 'prohibited') {
    verdict = 'not_feasible';
    reasons.push(`${intendedUse} is not permitted in zone ${effectiveRules.zoneCode}`);
  } else if (maxFootprintSqM < MIN_USEFUL_FOOTPRINT_SQM) {
    verdict = 'not_feasible';
    reasons.push('Buildable footprint is too small after setbacks');
  } else if (roadTooNarrow) {
    verdict = 'conditionally_feasible';
    reasons.push(`Abutting road width (${roadWidthM}m) is below the statutory minimum (${effectiveRules.minRoadWidthM}m)`);
  } else if (conditionMissing) {
    verdict = 'conditionally_feasible';
    reasons.push('Road width was not provided; the most restrictive front setback is applied and road-width compliance cannot be verified');
  } else if (useStatus === 'conditional') {
    verdict = 'conditionally_feasible';
    reasons.push(`${intendedUse} is only conditionally permitted in zone ${effectiveRules.zoneCode}`);
  } else {
    verdict = 'feasible';
    reasons.push(`${intendedUse} is permitted in zone ${effectiveRules.zoneCode}`);
  }

  if (appliedCondition) {
    reasons.push(`Conditional rule applied: ${appliedCondition} (FSI ${effectiveRules.far})`);
  }

  const round = (n) => Math.round(n * 100) / 100;
  const rulesSource = getRuleSource(effectiveRules, 'far');
  const derivation = [
    {
      output: 'plotAreaSqM',
      value: round(plotAreaSqM),
      unit: 'm²',
      formula: 'Turf.area(input GeoJSON Polygon)',
      source: 'User-provided plot geometry',
    },
    {
      output: 'appliedFar',
      value: effectiveRules.far,
      formula: 'Normally permissible FSI from the active rule record',
      source: getRuleSource(effectiveRules, 'far'),
    },
    {
      output: 'roadWidthM',
      value: roadWidthM,
      unit: 'm',
      formula: 'User-provided abutting road width',
      source: 'User-provided input',
    },
    {
      output: 'minRoadWidthM',
      value: effectiveRules.minRoadWidthM,
      unit: 'm',
      formula: 'Minimum road width from the active rule record',
      source: getRuleSource(effectiveRules, 'minRoadWidthM'),
    },
    {
      output: 'maxHeightM',
      value: effectiveRules.maxHeightM,
      unit: 'm',
      formula: 'Height limit from the active rule record',
      source: getRuleSource(effectiveRules, 'maxHeightM'),
    },
    {
      output: 'buildableFootprintSqM',
      value: round(footprintAreaSqM),
      unit: 'm²',
      formula: method,
      source: [
        getRuleSource(effectiveRules, 'setbacks.front'),
        getRuleSource(effectiveRules, 'setbacks.side'),
        getRuleSource(effectiveRules, 'setbacks.rear'),
      ],
    },
    {
      output: 'maxFootprintSqM',
      value: round(maxFootprintSqM),
      unit: 'm²',
      formula: coverageCapSqM === null
        ? 'Setback footprint; Rule record has no statutory plot-coverage cap'
        : 'min(setback footprint, plot area × statutory ground coverage %)',
      source: coverageCapSqM === null
        ? getRuleSource(effectiveRules, 'groundCoveragePct')
        : [getRuleSource(effectiveRules, 'groundCoveragePct')],
    },
    {
      output: 'maxFloorAreaSqM',
      value: round(maxFloorAreaSqM),
      unit: 'm²',
      formula: 'plot area × normally permissible FSI',
      inputs: ['plotAreaSqM', 'appliedFar'],
      source: rulesSource,
    },
    {
      output: 'estimatedFloors',
      value: round(estFloors),
      formula: 'maxFloorAreaSqM ÷ maxFootprintSqM',
      inputs: ['maxFloorAreaSqM', 'maxFootprintSqM'],
      source: 'Derived estimate; actual storey count depends on design and other applicable controls',
    },
  ];

  const warehouseAssessment = evaluateWarehouseOps({
    intendedUse,
    rules: effectiveRules,
    maxFloorAreaSqM: round(maxFloorAreaSqM),
    roadWidthM,
    requestedClearHeightM: typeof options.clearHeightM === 'number' ? options.clearHeightM : null,
  });

  if (warehouseAssessment && !warehouseAssessment.clearHeightCompliant && verdict === 'feasible') {
    verdict = 'conditionally_feasible';
  }
  if (warehouseAssessment) {
    for (const adv of warehouseAssessment.advisories) {
      reasons.push(adv);
    }
  }

  return {
    verdict,
    reasons,
    zoneCode: effectiveRules.zoneCode,
    plotAreaSqM: round(plotAreaSqM),
    buildableFootprintSqM: round(footprintAreaSqM),
    maxFootprintSqM: round(maxFootprintSqM),
    maxFloorAreaSqM: round(maxFloorAreaSqM),
    estimatedFloors: round(estFloors),
    appliedFar: effectiveRules.far,
    farBasis: effectiveRules.farBasis,
    maxHeightM: effectiveRules.maxHeightM,
    minRoadWidthM: effectiveRules.minRoadWidthM,
    roadWidthM,
    groundCoveragePct: effectiveRules.groundCoveragePct,
    appliedCondition: appliedCondition || undefined,
    conditionMissing,
    method,
    edgeBreakdown: edgeBreakdown || undefined,
    buildableFootprint: footprintPolygon ? footprintPolygon.geometry : null,
    warehouseAssessment: warehouseAssessment || undefined,
    rulesSource: effectiveRules.source,
    rulesSourceUrl: rulesSource?.url,
    rulesEffectiveDate: effectiveRules.effectiveDate,
    ruleVersion: effectiveRules.ruleVersion,
    ruleSources: effectiveRules.sourceDocuments,
    derivation,
  };
}

function getRuleSource(rules, field) {
  const fieldSources = rules.fieldSources instanceof Map
    ? Object.fromEntries(rules.fieldSources)
    : rules.fieldSources || {};
  const key = fieldSources[field];
  const source = (rules.sourceDocuments || []).find((document) => document.key === key);
  if (!source) return null;
  return {
    title: source.title,
    url: source.url,
    reference: source.reference,
    effectiveDate: source.effectiveDate,
  };
}

// Helper to build a rectangular test plot of known size (in metres).
function rectPlot(originLng, originLat, widthM, depthM) {
  const o = turf.point([originLng, originLat]);
  const east = turf.destination(o, widthM, 90, { units: 'meters' });
  const ne = turf.destination(east, depthM, 0, { units: 'meters' });
  const north = turf.destination(o, depthM, 0, { units: 'meters' });
  return {
    type: 'Polygon',
    coordinates: [[
      o.geometry.coordinates,
      east.geometry.coordinates,
      ne.geometry.coordinates,
      north.geometry.coordinates,
      o.geometry.coordinates,
    ]],
  };
}

module.exports = { runStudy, validatePlot, rectPlot, resolveEffectiveRules };
