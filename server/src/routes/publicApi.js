const { Router } = require('express');
const { z } = require('zod');
const { PassThrough } = require('stream');
const validate = require('../middleware/validate');
const { authenticateApiKey } = require('../middleware/apiKeyAuth');
const { runStudy, validatePlot } = require('../services/feasibility/calculator');
const { lookupZoneAndRules } = require('../services/zoning/lookup');
const { checkEnvironmentalConstraints } = require('../services/zoning/environmental');
const { getCoverageRegistry } = require('../services/zoning/coverageRegistry');
const { generateFeasibilityPdf } = require('../services/pdf/reportPdf');
const { signPdfBuffer, verifyPdfSignature } = require('../services/pdf/pdfSigner');
const { dispatchWebhookEvent } = require('../services/product/webhookDispatcher');
const { studyCache } = require('../utils/cache');

const router = Router();

const position = z.tuple([z.number(), z.number()]);
const ring = z.array(position).min(4).max(500);

const studyBodySchema = z.object({
  intendedUse: z.string().min(1).max(50),
  plot: z.object({
    type: z.literal('Polygon'),
    coordinates: z.array(ring).length(1),
  }),
  frontEdgeIndex: z.number().int().nonnegative().optional(),
  roadWidthM: z.number().positive().max(100).optional(),
  clearHeightM: z.number().positive().max(50).optional(),
  overrideRegion: z.string().min(1).max(80).optional(),
  overrideZoneCode: z.string().min(1).max(40).optional(),
});

const verifyPdfSchema = z.object({
  sha256: z.string().min(64).max(64),
  issuedAt: z.string().min(1),
  signature: z.string().min(1),
});

// Public PDF signature verification endpoint (no API key required)
router.post('/pdf/verify', validate(verifyPdfSchema), (req, res) => {
  const valid = verifyPdfSignature(req.body);
  res.json({ valid, algorithm: 'HMAC-SHA256' });
});

// All /api/v1/* endpoints require a valid x-api-key and enforce monthly quota
router.use(authenticateApiKey);

router.get('/coverage', async (req, res, next) => {
  try {
    const coverage = await getCoverageRegistry();
    res.json({ coverage });
  } catch (err) {
    next(err);
  }
});

router.post('/feasibility', validate(studyBodySchema), async (req, res, next) => {
  try {
    const { plot, intendedUse, frontEdgeIndex, roadWidthM, clearHeightM, overrideRegion, overrideZoneCode } = req.body;
    validatePlot(plot);

    const cacheKey = JSON.stringify({
      plot,
      intendedUse,
      frontEdgeIndex,
      roadWidthM,
      clearHeightM,
      overrideRegion,
      overrideZoneCode,
    });
    const cached = studyCache.get(cacheKey);
    if (cached) {
      res.setHeader('X-Cache', 'HIT');
      return res.json(cached);
    }

    const { zone, rules, outsideCoverage, indicative, coverageSource } = await lookupZoneAndRules(plot, {
      overrideRegion,
      overrideZoneCode,
    });

    if (outsideCoverage || !rules) {
      return res.json({
        verdict: 'cannot_assess',
        outsideCoverage: true,
        reasons: ['Plot location is outside mapped coverage.'],
      });
    }

    const [studyResult, envResult] = await Promise.all([
      Promise.resolve(runStudy(plot, intendedUse, rules, { frontEdgeIndex, roadWidthM, clearHeightM })),
      checkEnvironmentalConstraints(plot),
    ]);

    if (envResult.hasProhibited) studyResult.verdict = 'not_feasible';
    else if (envResult.hasConditional && studyResult.verdict === 'feasible') studyResult.verdict = 'conditionally_feasible';
    for (const alert of envResult.alerts) studyResult.reasons.push(alert.message);

    const response = {
      ...studyResult,
      zoneName: zone ? zone.name : undefined,
      region: zone ? zone.region : undefined,
      indicative: Boolean(indicative),
      coverageSource,
      environmentalAlerts: envResult.alerts,
    };

    studyCache.set(cacheKey, response);
    res.setHeader('X-Cache', 'MISS');

    // Fire-and-forget webhook notification
    dispatchWebhookEvent(req.apiClient.ownerId, 'feasibility.completed', {
      verdict: response.verdict,
      zoneCode: response.zoneCode,
      plotAreaSqM: response.plotAreaSqM,
    }).catch(() => {});

    res.json(response);
  } catch (err) {
    next(err);
  }
});

router.post('/feasibility/pdf', validate(studyBodySchema), async (req, res, next) => {
  try {
    const { plot, intendedUse, frontEdgeIndex, roadWidthM, clearHeightM, overrideRegion, overrideZoneCode } = req.body;
    validatePlot(plot);

    const { zone, rules, outsideCoverage, indicative, coverageSource } = await lookupZoneAndRules(plot, {
      overrideRegion,
      overrideZoneCode,
    });

    if (outsideCoverage || !rules) {
      return res.status(400).json({ error: { code: 'OUTSIDE_COVERAGE', message: 'Outside coverage' } });
    }

    const studyResult = runStudy(plot, intendedUse, rules, { frontEdgeIndex, roadWidthM, clearHeightM });
    const reportData = {
      ...studyResult,
      plot,
      intendedUse,
      frontEdgeIndex: frontEdgeIndex ?? null,
      zoneName: zone ? zone.name : undefined,
      indicative: Boolean(indicative),
      coverageSource,
      createdAt: new Date(),
    };

    const chunks = [];
    const stream = new PassThrough();
    stream.on('data', (c) => chunks.push(c));
    await generateFeasibilityPdf(reportData, null, stream);
    const pdfBuffer = Buffer.concat(chunks);
    const sig = signPdfBuffer(pdfBuffer);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="feasibility-report.pdf"');
    res.setHeader('X-Document-Sha256', sig.sha256);
    res.setHeader('X-Document-Issued-At', sig.issuedAt);
    res.setHeader('X-Document-Signature', sig.signature);
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
