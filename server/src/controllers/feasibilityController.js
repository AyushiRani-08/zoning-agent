const { runStudy, validatePlot } = require('../services/feasibility/calculator');
const { lookupZoneAndRules } = require('../services/zoning/lookup');
const { checkEnvironmentalConstraints } = require('../services/zoning/environmental');
const { geocodeAddress, lookupSurveyNumber } = require('../services/zoning/parcelLookup');
const { generateFeasibilityPdf } = require('../services/pdf/reportPdf');
const { explainFeasibilityStudy } = require('../services/agent/explainer');
const { answerBylawQuestion } = require('../services/agent/bylawQa');
const { enqueueJob } = require('../services/jobs/jobQueue');
const { PassThrough } = require('stream');
const Report = require('../models/Report');
const Rule = require('../models/Rule');
const mongoose = require('mongoose');

exports.listRegions = async (req, res, next) => {
  try {
    const rules = await Rule.find({
      status: 'active',
      effectiveDate: { $lte: new Date() },
      $or: [{ effectiveUntil: null }, { effectiveUntil: { $gt: new Date() } }],
    }).select('region zoneCode zoneName far source').lean();
    const regions = new Map();
    for (const rule of rules) {
      if (!regions.has(rule.region)) regions.set(rule.region, []);
      regions.get(rule.region).push({
        zoneCode: rule.zoneCode,
        zoneName: rule.zoneName,
        far: rule.far,
        source: rule.source,
      });
    }
    res.json({
      regions: Array.from(regions, ([region, zones]) => ({ region, zones })),
    });
  } catch (err) {
    next(err);
  }
};

exports.geocode = async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (q.length < 2) {
      return res.json({ results: [] });
    }
    const results = await geocodeAddress(q);
    res.json({ results });
  } catch (err) {
    next(err);
  }
};

exports.surveyLookup = (req, res, next) => {
  try {
    const { state, district, surveyNo } = req.query;
    const parcel = lookupSurveyNumber({ state, district, surveyNo });
    res.json(parcel);
  } catch (err) {
    next(err);
  }
};

exports.askBylawQa = async (req, res, next) => {
  try {
    const { question, region } = req.body;
    const result = await answerBylawQuestion({ question, region });
    res.json(result);
  } catch (err) {
    next(err);
  }
};

exports.runFeasibility = async (req, res, next) => {
  try {
    const { plot, intendedUse, frontEdgeIndex, roadWidthM, clearHeightM, overrideRegion, overrideZoneCode } = req.body;

    validatePlot(plot);

    const { zone, rules, outsideCoverage, indicative, coverageSource } = await lookupZoneAndRules(plot, {
      overrideRegion,
      overrideZoneCode,
    });

    if (outsideCoverage || !rules) {
      return res.json({
        verdict: 'cannot_assess',
        reasons: ['No sourced active zoning polygon and rule were found. Verify the zone with the competent authority before selecting an indicative rule.'],
        zoneCode: null,
        plotAreaSqM: null,
        buildableFootprintSqM: 0,
        maxFootprintSqM: 0,
        maxFloorAreaSqM: 0,
        estimatedFloors: 0,
        method: 'spatial zone lookup ($geoIntersects)',
        rulesSource: null,
        outsideCoverage: true,
        indicative: false,
        coverageSource,
      });
    }

    const [studyResult, envResult] = await Promise.all([
      Promise.resolve(runStudy(plot, intendedUse, rules, { frontEdgeIndex, roadWidthM, clearHeightM })),
      checkEnvironmentalConstraints(plot),
    ]);

    // Apply environmental hazard overrides to verdict if applicable
    if (envResult.hasProhibited) {
      studyResult.verdict = 'not_feasible';
    } else if (envResult.hasConditional && studyResult.verdict === 'feasible') {
      studyResult.verdict = 'conditionally_feasible';
    }
    for (const alert of envResult.alerts) {
      studyResult.reasons.push(alert.message);
    }

    const result = {
      ...studyResult,
      zoneName: zone ? zone.name : undefined,
      region: zone ? zone.region : undefined,
      zoneSource: zone ? zone.source : undefined,
      zoneSourceUrl: zone ? zone.sourceUrl : undefined,
      zoneEffectiveDate: zone ? zone.effectiveDate : undefined,
      indicative: Boolean(indicative),
      coverageSource,
      rulesSource: studyResult.rulesSource,
      rulesSourceUrl: studyResult.rulesSourceUrl,
      rulesEffectiveDate: studyResult.rulesEffectiveDate,
      ruleVersion: studyResult.ruleVersion,
      ruleSources: studyResult.ruleSources,
      derivation: studyResult.derivation,
      environmentalAlerts: envResult.alerts,
    };

    // If explanation requested via query or body flag
    let aiExplanation = null;
    if (req.query.explain === 'true' || req.body.includeExplanation === true) {
      aiExplanation = await explainFeasibilityStudy({
        ...result,
        plot,
        intendedUse,
        frontEdgeIndex: frontEdgeIndex ?? null,
      });
      result.explanation = aiExplanation;
    }

    // Save report to DB if the user is authenticated by the HttpOnly cookie.
    if (req.user && mongoose.connection.readyState === 1) {
      try {
        const saved = await Report.create({
          userId: req.user.id,
          plot,
          intendedUse,
          frontEdgeIndex: frontEdgeIndex ?? null,
          verdict: studyResult.verdict,
          reasons: studyResult.reasons,
          zoneCode: studyResult.zoneCode,
          zoneName: zone ? zone.name : undefined,
          zoneSource: zone ? zone.source : undefined,
          zoneSourceUrl: zone ? zone.sourceUrl : undefined,
          zoneEffectiveDate: zone ? zone.effectiveDate : undefined,
          plotAreaSqM: studyResult.plotAreaSqM,
          buildableFootprintSqM: studyResult.buildableFootprintSqM,
          maxFootprintSqM: studyResult.maxFootprintSqM,
          maxFloorAreaSqM: studyResult.maxFloorAreaSqM,
          estimatedFloors: studyResult.estimatedFloors,
          appliedFar: studyResult.appliedFar,
          farBasis: studyResult.farBasis,
          groundCoveragePct: studyResult.groundCoveragePct,
          maxHeightM: studyResult.maxHeightM,
          minRoadWidthM: studyResult.minRoadWidthM,
          roadWidthM: studyResult.roadWidthM,
          appliedCondition: studyResult.appliedCondition,
          conditionMissing: studyResult.conditionMissing,
          method: studyResult.method,
          edgeBreakdown: studyResult.edgeBreakdown,
          buildableFootprint: studyResult.buildableFootprint,
          rulesSource: studyResult.rulesSource,
          rulesSourceUrl: studyResult.rulesSourceUrl,
          rulesEffectiveDate: studyResult.rulesEffectiveDate,
          ruleVersion: studyResult.ruleVersion,
          ruleSources: studyResult.ruleSources,
          derivation: studyResult.derivation,
          indicative: Boolean(indicative),
          coverageSource,
          aiExplanation: aiExplanation || undefined,
        });
        result.reportId = saved._id;
      } catch (saveErr) {
        // Don't fail the response if save fails — just log it
        console.error('[Report] Save failed:', saveErr.message);
      }
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
};

// POST /api/feasibility/pdf — run feasibility study and stream PDF immediately
exports.exportFeasibilityPdf = async (req, res, next) => {
  try {
    const { plot, intendedUse, frontEdgeIndex, roadWidthM, clearHeightM, overrideRegion, overrideZoneCode } = req.body;
    validatePlot(plot);

    const { zone, rules, outsideCoverage, indicative, coverageSource } = await lookupZoneAndRules(plot, {
      overrideRegion,
      overrideZoneCode,
    });

    if (outsideCoverage || !rules) {
      return res.status(400).json({
        error: {
          code: 'OUTSIDE_COVERAGE',
          message: 'Plot location is outside mapped pilot coverage area or zoning data is unavailable.',
        },
      });
    }

    const studyResult = runStudy(plot, intendedUse, rules, { frontEdgeIndex, roadWidthM, clearHeightM });
    const reportData = {
      ...studyResult,
      plot,
      intendedUse,
      frontEdgeIndex: frontEdgeIndex ?? null,
      zoneName: zone ? zone.name : undefined,
      zoneSource: zone ? zone.source : undefined,
      zoneSourceUrl: zone ? zone.sourceUrl : undefined,
      zoneEffectiveDate: zone ? zone.effectiveDate : undefined,
      indicative: Boolean(indicative),
      coverageSource,
      ruleSources: studyResult.ruleSources,
      rulesEffectiveDate: studyResult.rulesEffectiveDate,
      ruleVersion: studyResult.ruleVersion,
      derivation: studyResult.derivation,
      createdAt: new Date(),
    };

    if (req.query.async === 'true') {
      const job = enqueueJob(
        'pdf_export',
        async () => {
          const chunks = [];
          const stream = new PassThrough();
          stream.on('data', (c) => chunks.push(c));
          await generateFeasibilityPdf(reportData, req.user, stream);
          return {
            filename: 'feasibility-report.pdf',
            pdfBuffer: Buffer.concat(chunks),
          };
        },
        req.user?.id || null
      );
      return res.status(202).json({ job });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline; filename="feasibility-report.pdf"');

    await generateFeasibilityPdf(reportData, req.user, res);
  } catch (err) {
    if (!res.headersSent) {
      next(err);
    } else {
      res.end();
    }
  }
};

// POST /api/feasibility/explain — generate AI planning analysis for a feasibility study
exports.explainFeasibility = async (req, res, next) => {
  try {
    const { plot, intendedUse, frontEdgeIndex, roadWidthM, clearHeightM, overrideRegion, overrideZoneCode } = req.body;
    validatePlot(plot);

    const { zone, rules, outsideCoverage, indicative, coverageSource } = await lookupZoneAndRules(plot, {
      overrideRegion,
      overrideZoneCode,
    });

    if (outsideCoverage || !rules) {
      return res.status(400).json({
        error: {
          code: 'OUTSIDE_COVERAGE',
          message: 'Plot location is outside mapped pilot coverage area.',
        },
      });
    }

    const studyResult = runStudy(plot, intendedUse, rules, { frontEdgeIndex, roadWidthM, clearHeightM });
    const fullResult = {
      ...studyResult,
      plot,
      intendedUse,
      frontEdgeIndex: frontEdgeIndex ?? null,
      zoneName: zone ? zone.name : undefined,
      zoneSource: zone ? zone.source : undefined,
      zoneSourceUrl: zone ? zone.sourceUrl : undefined,
      zoneEffectiveDate: zone ? zone.effectiveDate : undefined,
      indicative: Boolean(indicative),
      coverageSource,
      ruleSources: studyResult.ruleSources,
      rulesEffectiveDate: studyResult.rulesEffectiveDate,
      ruleVersion: studyResult.ruleVersion,
      derivation: studyResult.derivation,
    };

    const explanation = await explainFeasibilityStudy(fullResult);
    res.json({
      ...fullResult,
      explanation,
    });
  } catch (err) {
    next(err);
  }
};

