const { listStatePacks, runStatePackTests } = require('../zoning/statePackLoader');
const { extractRuleFromBylawText, extractFallbackRules } = require('../agent/ruleExtractor');
const { explainFeasibilityStudy } = require('../agent/explainer');
const { checkExplanationNumbers } = require('../agent/numberGuard');

const EXTRACTION_BENCHMARKS = [
  {
    name: 'TNCDBR 2019 Rule 36 (IND-1)',
    bylawText: [
      'Zone Code: IND-1',
      'Zone Name: Industrial Use Zone',
      'FSI: 1.50',
      'Ground Coverage: 60%',
      'Height: 18.30 m',
      'Road Width: 7.0 m',
      'Front: 6.0 m',
      'Side: 3.0 m',
      'Rear: 2.0 m',
      'Permitted Uses: warehouse, light_industry',
      'Conditional Uses: cold_storage',
      'Source: TNCDBR 2019, Rule 36, Page 47',
    ].join('\n'),
    expected: {
      far: 1.5,
      minRoadWidthM: 7.0,
      maxHeightM: 18.3,
      setbacks: { front: 6.0, side: 3.0, rear: 2.0 },
      permittedUses: ['warehouse', 'light_industry'],
    },
  },
  {
    name: 'UDCPR 2020 Regulation 6.4 (MH-IND-1)',
    bylawText: [
      'Zone Code: MH-IND-1',
      'Zone Name: Industrial and Logistics Zone',
      'FSI: 1.00',
      'Ground Coverage: 50%',
      'Height: 18.0 m',
      'Road Width: 12.0 m',
      'Front: 6.0 m',
      'Side: 4.5 m',
      'Rear: 4.5 m',
      'Permitted Uses: warehouse, light_industry, logistics_park',
      'Conditional Uses: cold_storage',
      'Source: UDCPR 2020, Regulation 6.4, Page 118',
    ].join('\n'),
    expected: {
      far: 1.0,
      minRoadWidthM: 12.0,
      maxHeightM: 18.0,
      setbacks: { front: 6.0, side: 4.5, rear: 4.5 },
      permittedUses: ['warehouse', 'light_industry', 'logistics_park'],
    },
  },
];

const EXPLANATION_BENCHMARKS = [
  {
    verdict: 'feasible',
    intendedUse: 'warehouse',
    zoneCode: 'IND-1',
    plotAreaSqM: 2000,
    buildableFootprintSqM: 1200,
    maxFootprintSqM: 1200,
    maxFloorAreaSqM: 3000,
    estimatedFloors: 2.5,
    appliedFar: 1.5,
    edgeBreakdown: [{ edgeIndex: 0, type: 'front', setbackM: 6, lengthM: 40 }],
    ruleSources: [{ title: 'TNCDBR 2019', reference: 'Rule 36 (IND-1) Page 47', effectiveDate: '2019-02-04' }],
  },
  {
    verdict: 'not_feasible',
    intendedUse: 'residential',
    zoneCode: 'IND-1',
    plotAreaSqM: 2000,
    buildableFootprintSqM: 1200,
    maxFootprintSqM: 1200,
    maxFloorAreaSqM: 3000,
    estimatedFloors: 2.5,
    appliedFar: 1.5,
    edgeBreakdown: [],
    ruleSources: [{ title: 'TNCDBR 2019', reference: 'Rule 36 (IND-1) Page 47', effectiveDate: '2019-02-04' }],
  },
];

function evaluateHandCheckedPlots() {
  const packs = listStatePacks();
  let total = 0;
  let passed = 0;
  const packResults = [];

  for (const pack of packs) {
    const res = runStatePackTests(pack);
    total += res.total;
    passed += res.passed;
    packResults.push({ state: pack.meta.state, ...res });
  }

  const accuracyPct = total > 0 ? Math.round((passed / total) * 100) : 0;
  return { total, passed, accuracyPct, packResults };
}

async function evaluateRuleExtraction() {
  let totalFields = 0;
  let matchedFields = 0;
  const cases = [];

  for (const bench of EXTRACTION_BENCHMARKS) {
    let extracted;
    try {
      extracted = await extractRuleFromBylawText(bench.bylawText);
    } catch {
      extracted = extractFallbackRules(bench.bylawText);
    }
    const checks = [
      extracted.far === bench.expected.far,
      extracted.minRoadWidthM === bench.expected.minRoadWidthM,
      Math.abs((extracted.maxHeightM || 0) - bench.expected.maxHeightM) < 0.05,
      extracted.setbacks?.front === bench.expected.setbacks.front,
      extracted.setbacks?.side === bench.expected.setbacks.side,
      extracted.setbacks?.rear === bench.expected.setbacks.rear,
      bench.expected.permittedUses.every((u) => (extracted.permittedUses || []).includes(u)),
    ];
    const caseMatched = checks.filter(Boolean).length;
    totalFields += checks.length;
    matchedFields += caseMatched;
    cases.push({
      name: bench.name,
      matchedFields: caseMatched,
      totalFields: checks.length,
      sourceMode: extracted.sourceMode,
    });
  }

  const accuracyPct = totalFields > 0 ? Math.round((matchedFields / totalFields) * 100) : 0;
  return { totalFields, matchedFields, accuracyPct, cases };
}

async function evaluateExplanations() {
  let passed = 0;
  const cases = [];

  for (const study of EXPLANATION_BENCHMARKS) {
    const exp = await explainFeasibilityStudy(study);
    const hasStructure = Boolean(
      exp.executiveSummary &&
      exp.spatialAnalysis &&
      exp.primaryBottleneck &&
      Array.isArray(exp.actionableAdvice) &&
      exp.actionableAdvice.length > 0
    );
    const numCheck = checkExplanationNumbers(exp, study);
    const ok = hasStructure && numCheck.passed;
    if (ok) passed += 1;
    cases.push({
      verdict: study.verdict,
      hasStructure,
      numbersGrounded: numCheck.passed,
      unsupportedNumbers: numCheck.unsupported,
      source: exp.source,
    });
  }

  const qualityPct = EXPLANATION_BENCHMARKS.length > 0
    ? Math.round((passed / EXPLANATION_BENCHMARKS.length) * 100)
    : 0;

  return { total: EXPLANATION_BENCHMARKS.length, passed, qualityPct, cases };
}

async function runEvaluationSuite() {
  const plots = evaluateHandCheckedPlots();
  const extraction = await evaluateRuleExtraction();
  const explanations = await evaluateExplanations();

  const overallPassed =
    plots.accuracyPct === 100 &&
    extraction.accuracyPct >= 80 &&
    explanations.qualityPct === 100;

  return {
    releaseTimestamp: new Date().toISOString(),
    plotAccuracyPct: plots.accuracyPct,
    extractionAccuracyPct: extraction.accuracyPct,
    explanationQualityPct: explanations.qualityPct,
    overallPassed,
    details: { plots, extraction, explanations },
  };
}

module.exports = {
  evaluateHandCheckedPlots,
  evaluateRuleExtraction,
  evaluateExplanations,
  runEvaluationSuite,
};
