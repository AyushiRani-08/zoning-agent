const { z } = require('zod');
const { getGeminiClient, DEFAULT_MODEL } = require('./geminiClient');
const { withTimeoutAndRetry } = require('../../utils/resilience');

const extractedRuleSchema = z.object({
  zoneCode: z.string().min(1),
  zoneName: z.string().min(1),
  far: z.number().positive(),
  groundCoveragePct: z.union([z.number().min(1).max(100), z.null()]).optional(),
  maxHeightM: z.number().positive(),
  minRoadWidthM: z.number().positive(),
  setbacks: z.object({
    front: z.number().nonnegative(),
    side: z.number().nonnegative(),
    rear: z.number().nonnegative(),
  }),
  permittedUses: z.array(z.string()).min(1),
  conditionalUses: z.array(z.string()).default([]),
  source: z.string().min(1),
  effectiveDate: z.string().optional(),
});

/**
 * Extracts structured municipal zoning parameters from raw legal text using Gemini.
 *
 * @param {string} bylawText - Raw excerpt or scanned text from municipal bylaw gazette
 * @returns {Promise<{ rule: Object, status: 'draft', rawTextSnippet: string }>}
 */
async function extractRuleFromBylawText(bylawText) {
  if (!bylawText || bylawText.trim().length < 20) {
    throw new Error('INVALID_INPUT: Bylaw text is too short to extract parameters.');
  }

  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('CONFIGURATION_ERROR: GEMINI_API_KEY is not configured in server/.env.');
  }

  const prompt = `You are a Legal & Urban Planning AI Assistant specializing in Indian municipal building bylaws (such as TNCDBR 2019, BBMP, KMBR).
Read the following gazette text and extract the statutory zoning and planning parameters into a structured JSON object.

Bylaw Text Excerpt:
"""
${bylawText}
"""

Instructions:
1. Extract numerical values for:
   - far (normally permissible Floor Space Index)
   - groundCoveragePct (a percentage, or null only when the text explicitly says there is no restriction)
   - maxHeightM (Maximum permissible structure height in metres)
   - minRoadWidthM (Minimum access road width requirement in metres)
   - setbacks in metres: front, side, and rear
2. Extract lists of:
   - permittedUses (all uses explicitly allowed as of right)
   - conditionalUses (uses permitted subject to special municipal sanction or conditional approval)
3. Identify:
   - zoneCode (e.g. IND-1, COM-1, RES-2)
   - zoneName (descriptive name of the zone)
   - source (document title, rule number, and page citation)
4. Standardize use names as lower_snake_case (e.g. "warehouse", "light_industry", "cold_storage").

Output MUST be a strict, valid JSON object conforming exactly to this schema:
{
  "zoneCode": "string",
  "zoneName": "string",
  "far": 2.0,
  "groundCoveragePct": null,
  "maxHeightM": 19.5,
  "minRoadWidthM": 7.0,
  "setbacks": {
    "front": 6.0,
    "side": 3.0,
    "rear": 2.0
  },
  "permittedUses": ["warehouse", "light_industry"],
  "conditionalUses": ["cold_storage"],
  "source": "TNCDBR 2019, Rule 36, Page 47"
}`;

  try {
    const res = await withTimeoutAndRetry(
      () =>
        ai.models.generateContent({
          model: DEFAULT_MODEL,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
          },
        }),
      { timeoutMs: 8000, retries: 1, label: 'gemini_rule_extractor' }
    );

    const parsed = JSON.parse(res.text);
    const validated = extractedRuleSchema.parse(parsed);
    assertExtractedNumbersAppearInSource(validated, bylawText);

    return {
      ...validated,
      status: 'draft', // By Assumption A29: all extracted rules stay draft until verified
      extractedAt: new Date(),
      sourceMode: 'gemini-3.8-flash',
    };
  } catch (err) {
    console.warn('[LLM RuleExtractor] Gemini inference failed, using fallback:', err.message);
    return extractFallbackRules(bylawText);
  }
}

/**
 * Fallback deterministic rule extractor when LLM service is temporarily unavailable (e.g. 503 high demand spike).
 */
function extractFallbackRules(bylawText) {
  const farMatch = bylawText.match(/(?:FSI|FAR|Floor Space Index|Floor Area Ratio)[\s:]+(\d+(?:\.\d+)?)/i);
  const coverageMatch = bylawText.match(/(?:Ground Coverage)[\s:]+(\d+(?:\.\d+)?)\s*%/i);
  const heightMatch = bylawText.match(/(?:Height)[\s:]+(\d+(?:\.\d+)?)\s*m/i);
  const roadMatch = bylawText.match(/(?:Road Width)[\s:]+(\d+(?:\.\d+)?)\s*m/i);
  const frontMatch = bylawText.match(/Front[\s:]+(\d+(?:\.\d+)?)\s*m/i);
  const sideMatch = bylawText.match(/Side[\s:]+(\d+(?:\.\d+)?)\s*m/i);
  const rearMatch = bylawText.match(/Rear[\s:]+(\d+(?:\.\d+)?)\s*m/i);
  const zoneCodeMatch = bylawText.match(/Zone(?:\s*Code)?[\s:]+([A-Z0-9_-]+)/i);
  const zoneNameMatch = bylawText.match(/Zone\s*Name[\s:]+([^\n.]+)/i);
  const permittedMatch = bylawText.match(/Permitted Uses[\s:]+([^\n]+)/i);
  const conditionalMatch = bylawText.match(/Conditional Uses[\s:]+([^\n]+)/i);
  const sourceMatch = bylawText.match(/Source[\s:]+([^\n]+)/i);
  const coverageIsUnrestricted = /no restriction on (?:plot )?coverage/i.test(bylawText);
  const missing = [];
  if (!farMatch) missing.push('normally permissible FSI');
  if (!coverageMatch && !coverageIsUnrestricted) missing.push('plot coverage restriction');
  if (!heightMatch) missing.push('maximum height');
  if (!roadMatch) missing.push('minimum road width');
  if (!frontMatch || !sideMatch || !rearMatch) missing.push('all three setbacks');
  if (!zoneCodeMatch) missing.push('zone code');
  if (!permittedMatch) missing.push('permitted uses');
  if (!sourceMatch) missing.push('source citation');
  if (missing.length) {
    throw new Error(`EXTRACTION_INCOMPLETE: source text is missing ${missing.join(', ')}.`);
  }

  const extracted = {
    zoneCode: zoneCodeMatch[1],
    zoneName: zoneNameMatch ? zoneNameMatch[1].trim() : `Zone ${zoneCodeMatch[1]}`,
    far: parseFloat(farMatch[1]),
    groundCoveragePct: coverageMatch ? parseFloat(coverageMatch[1]) : null,
    maxHeightM: parseFloat(heightMatch[1]),
    minRoadWidthM: parseFloat(roadMatch[1]),
    setbacks: {
      front: frontMatch ? parseFloat(frontMatch[1]) : 6.0,
      side: sideMatch ? parseFloat(sideMatch[1]) : 3.0,
      rear: rearMatch ? parseFloat(rearMatch[1]) : 2.0,
    },
    permittedUses: splitUses(permittedMatch[1]),
    conditionalUses: conditionalMatch ? splitUses(conditionalMatch[1]) : [],
    source: sourceMatch[1].trim().replace(/[.]+$/, ''),
    status: 'draft',
    extractedAt: new Date(),
    sourceMode: 'deterministic-fallback',
  };
  assertExtractedNumbersAppearInSource(extracted, bylawText);
  return extracted;
}

function splitUses(text) {
  if (/^(none|nil|not applicable)$/i.test(text.trim().replace(/[.]+$/, ''))) return [];
  return text.replace(/[.]+$/, '').split(/[,;]|\band\b/i).map((use) => use.trim()).filter(Boolean);
}

function assertExtractedNumbersAppearInSource(rule, sourceText) {
  const sourceNumbers = new Set((sourceText.match(/\d+(?:\.\d+)?/g) || []).map((value) => Number(value).toString()));
  const fields = [
    rule.far,
    rule.groundCoveragePct,
    rule.maxHeightM,
    rule.minRoadWidthM,
    rule.setbacks.front,
    rule.setbacks.side,
    rule.setbacks.rear,
  ];
  const unmatched = fields
    .filter((value) => value !== null && value !== undefined)
    .filter((value) => !sourceNumbers.has(Number(value).toString()));
  if (unmatched.length) {
    throw new Error(`EXTRACTION_NUMERIC_MISMATCH: extracted values are not present in the supplied text: ${unmatched.join(', ')}.`);
  }
}

module.exports = {
  extractRuleFromBylawText,
  extractFallbackRules,
  extractedRuleSchema,
};

