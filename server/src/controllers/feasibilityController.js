const { runStudy, validatePlot } = require('../services/feasibility/calculator');
const { lookupZoneAndRules } = require('../services/zoning/lookup');
const { checkEnvironmentalConstraints } = require('../services/zoning/environmental');
const { geocodeAddress, lookupSurveyNumber } = require('../services/zoning/parcelLookup');
const { getSupportedRegions } = require('../rules/panIndiaRules');
const { generateFeasibilityPdf } = require('../services/pdf/reportPdf');
const { explainFeasibilityStudy } = require('../services/agent/explainer');
const Report = require('../models/Report');
const mongoose = require('mongoose');

exports.listRegions = (req, res) => {
  res.json({ regions: getSupportedRegions() });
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

exports.runFeasibility = async (req, res, next) => {
  try {
    const { plot, intendedUse, frontEdgeIndex, roadWidthM, overrideRegion, overrideZoneCode } = req.body;

    validatePlot(plot);

    const { zone, rules, outsideCoverage, indicative, coverageSource } = await lookupZoneAndRules(plot, {
      overrideRegion,
      overrideZoneCode,
    });

    if (outsideCoverage || !rules) {
      return res.json({
        verdict: 'cannot_assess',
        reasons: ['Plot location is outside mapped coverage. Select a State + Zone override for an indicative check.'],
        zoneCode: null,
        plotAreaSqM: null,
        buildableFootprintSqM: 0,
        maxFootprintSqM: 0,
        maxFloorAreaSqM: 0,
        estimatedFloors: 0,
        method: 'spatial zone lookup ($geoIntersects)',
        rulesSource: null,
        outsideCoverage: true,
      });
    }

    const [studyResult, envResult] = await Promise.all([
      Promise.resolve(runStudy(plot, intendedUse, rules, { frontEdgeIndex, roadWidthM })),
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
      indicative: Boolean(indicative),
      coverageSource,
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

    // Save report to DB if the user is authenticated (token is optional on this route)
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
          plotAreaSqM: studyResult.plotAreaSqM,
          buildableFootprintSqM: studyResult.buildableFootprintSqM,
          maxFootprintSqM: studyResult.maxFootprintSqM,
          maxFloorAreaSqM: studyResult.maxFloorAreaSqM,
          estimatedFloors: studyResult.estimatedFloors,
          method: studyResult.method,
          edgeBreakdown: studyResult.edgeBreakdown,
          buildableFootprint: studyResult.buildableFootprint,
          rulesSource: studyResult.rulesSource,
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
    const { plot, intendedUse, frontEdgeIndex } = req.body;
    validatePlot(plot);

    const { zone, rules, outsideCoverage } = await lookupZoneAndRules(plot);

    if (outsideCoverage || !rules) {
      return res.status(400).json({
        error: {
          code: 'OUTSIDE_COVERAGE',
          message: 'Plot location is outside mapped pilot coverage area or zoning data is unavailable.',
        },
      });
    }

    const studyResult = runStudy(plot, intendedUse, rules, { frontEdgeIndex });
    const reportData = {
      ...studyResult,
      plot,
      intendedUse,
      frontEdgeIndex: frontEdgeIndex ?? null,
      zoneName: zone ? zone.name : undefined,
      createdAt: new Date(),
    };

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
    const { plot, intendedUse, frontEdgeIndex } = req.body;
    validatePlot(plot);

    const { zone, rules, outsideCoverage } = await lookupZoneAndRules(plot);

    if (outsideCoverage || !rules) {
      return res.status(400).json({
        error: {
          code: 'OUTSIDE_COVERAGE',
          message: 'Plot location is outside mapped pilot coverage area.',
        },
      });
    }

    const studyResult = runStudy(plot, intendedUse, rules, { frontEdgeIndex });
    const fullResult = {
      ...studyResult,
      plot,
      intendedUse,
      frontEdgeIndex: frontEdgeIndex ?? null,
      zoneName: zone ? zone.name : undefined,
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

