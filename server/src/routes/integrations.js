const { Router } = require('express');
const { z } = require('zod');
const validate = require('../middleware/validate');
const { runStudy, rectPlot, validatePlot } = require('../services/feasibility/calculator');
const { lookupZoneAndRules } = require('../services/zoning/lookup');
const { checkEnvironmentalConstraints } = require('../services/zoning/environmental');

const router = Router();

const bmwSchema = z.object({
  listingId: z.string().min(1),
  warehouseName: z.string().optional(),
  intendedUse: z.string().optional().default('warehouse'),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  areaSqM: z.number().positive().optional().default(2000),
  roadWidthM: z.number().positive().optional(),
  clearHeightM: z.number().positive().optional(),
  overrideRegion: z.string().optional(),
  overrideZoneCode: z.string().optional(),
  plot: z.object({
    type: z.literal('Polygon'),
    coordinates: z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).length(1),
  }).optional(),
});

router.post('/bookmywarehouse/evaluate', validate(bmwSchema), async (req, res, next) => {
  try {
    const {
      listingId,
      warehouseName,
      intendedUse,
      lat,
      lng,
      areaSqM,
      roadWidthM,
      clearHeightM,
      overrideRegion,
      overrideZoneCode,
    } = req.body;

    let plot = req.body.plot;
    if (!plot) {
      if (typeof lat !== 'number' || typeof lng !== 'number') {
        return res.status(400).json({
          error: { code: 'INVALID_REQUEST', message: 'Provide either plot GeoJSON or lat/lng coordinates' },
        });
      }
      const sideM = Math.round(Math.sqrt(areaSqM));
      plot = rectPlot(lng, lat, sideM, sideM);
    }

    validatePlot(plot);

    const { zone, rules, outsideCoverage, indicative, coverageSource } = await lookupZoneAndRules(plot, {
      overrideRegion,
      overrideZoneCode,
    });

    if (outsideCoverage || !rules) {
      return res.json({
        listingId,
        warehouseName,
        badge: 'unverified',
        verdict: 'cannot_assess',
        feasible: false,
        indicative: false,
        coverageSource,
      });
    }

    const [study, env] = await Promise.all([
      Promise.resolve(runStudy(plot, intendedUse, rules, { roadWidthM, clearHeightM })),
      checkEnvironmentalConstraints(plot),
    ]);

    if (env.hasProhibited) study.verdict = 'not_feasible';
    else if (env.hasConditional && study.verdict === 'feasible') study.verdict = 'conditionally_feasible';

    const badge =
      study.verdict === 'feasible'
        ? 'zoning_verified'
        : study.verdict === 'conditionally_feasible'
          ? 'conditional_clearance'
          : 'not_compliant';

    res.json({
      listingId,
      warehouseName,
      badge,
      verdict: study.verdict,
      feasible: study.verdict === 'feasible',
      indicative: Boolean(indicative),
      zoneCode: study.zoneCode,
      zoneName: zone?.name,
      maxFloorAreaSqM: study.maxFloorAreaSqM,
      truckAccess: study.warehouseAssessment?.truckAccess || null,
      clearHeightCompliant: study.warehouseAssessment?.clearHeightCompliant ?? null,
      requiredLorryBays: study.warehouseAssessment?.requiredLorryBays ?? null,
      rulesSource: study.rulesSource,
      environmentalAlerts: env.alerts,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
