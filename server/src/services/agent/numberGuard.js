function normalizeNumber(value) {
  return Number(value).toString();
}

function collectAllowedNumbers(studyResult) {
  const allowed = new Set();
  const addNumber = (value) => {
    if (Number.isFinite(value)) {
      allowed.add(normalizeNumber(value));
      allowed.add(normalizeNumber(Math.round(value)));
    }
  };

  [
    'plotAreaSqM',
    'buildableFootprintSqM',
    'maxFootprintSqM',
    'maxFloorAreaSqM',
    'estimatedFloors',
    'appliedFar',
    'minRoadWidthM',
    'maxHeightM',
    'roadWidthM',
  ].forEach((key) => addNumber(studyResult[key]));

  for (const edge of studyResult.edgeBreakdown || []) {
    addNumber(edge.edgeIndex);
    addNumber(edge.setbackM);
    addNumber(edge.lengthM);
  }
  for (const step of studyResult.derivation || []) addNumber(step.value);

  if (studyResult.plotAreaSqM && studyResult.buildableFootprintSqM) {
    addNumber(Math.round((studyResult.buildableFootprintSqM / studyResult.plotAreaSqM) * 100));
  }

  for (const source of studyResult.ruleSources || []) {
    const referenceNumbers = source.reference?.match(/\d+(?:\.\d+)?/g) || [];
    for (const value of referenceNumbers) addNumber(Number(value));
  }
  return allowed;
}

function checkExplanationNumbers(explanation, studyResult) {
  const allowed = collectAllowedNumbers(studyResult);
  const unsupported = [];
  for (const text of [
    explanation.executiveSummary,
    explanation.spatialAnalysis,
    explanation.primaryBottleneck,
    ...(explanation.actionableAdvice || []),
  ]) {
    const numbers = text.match(/\d+(?:\.\d+)?/g) || [];
    for (const literal of numbers) {
      const normalized = normalizeNumber(Number(literal));
      if (!allowed.has(normalized) && !unsupported.includes(literal)) unsupported.push(literal);
    }
  }
  return { passed: unsupported.length === 0, unsupported };
}

module.exports = { checkExplanationNumbers, collectAllowedNumbers };
