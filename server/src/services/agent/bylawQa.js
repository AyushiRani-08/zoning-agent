const mongoose = require('mongoose');
const BylawChunk = require('../../models/BylawChunk');
const { getGeminiClient, DEFAULT_MODEL } = require('./geminiClient');
const { withTimeoutAndRetry } = require('../../utils/resilience');

const BUILTIN_BYLAW_CLAUSES = [
  {
    region: 'Tamil Nadu',
    authority: 'DTCP / CMDA',
    documentTitle: 'Tamil Nadu Combined Development and Building Rules, 2019 (G.O.(Ms) No.18)',
    clauseRef: 'TNCDBR 2019, Rule 36 (Page 47)',
    effectiveDate: '2019-02-04',
    sourceUrl: 'https://www.tn.gov.in/tncdbr-2019',
    text: 'Rule 36 Planning Parameters of Industries (Green & Orange): Maximum FSI is 1.50, maximum height 18.30m, minimum abutting road width 7.0m, front setback 6.0m, side setback 3.0m, rear setback 2.0m.',
  },
  {
    region: 'Tamil Nadu',
    authority: 'DTCP / CMDA',
    documentTitle: 'Tamil Nadu Combined Development and Building Rules, 2019 (G.O.(Ms) No.18)',
    clauseRef: 'TNCDBR 2019, Rule 33 & Annexure XVIII (Pages 185-186)',
    effectiveDate: '2019-02-04',
    sourceUrl: 'https://www.tn.gov.in/tncdbr-2019',
    text: 'Warehouses and light industries are permitted in Industrial Use Zones (IND-1). Small-scale cold storage is conditionally permitted under Annexure VI Item 35.',
  },
  {
    region: 'Tamil Nadu',
    authority: 'DTCP / CMDA',
    documentTitle: 'Tamil Nadu Combined Development and Building Rules, 2019 (G.O.(Ms) No.18)',
    clauseRef: 'TNCDBR 2019, Annexure IV Part I Item 18 (Page 110)',
    effectiveDate: '2019-02-04',
    sourceUrl: 'https://www.tn.gov.in/tncdbr-2019',
    text: 'Warehouse parking norm: 1 lorry space for every 300 sq.m of covered area; cold storage: 1 lorry space for every 500 sq.m. Standard lorry stall 3.5m x 10.0m (16.0m for articulated vehicles).',
  },
  {
    region: 'Maharashtra',
    authority: 'UDD Maharashtra / MIDC',
    documentTitle: 'Unified Development Control and Promotion Regulations (UDCPR) 2020',
    clauseRef: 'UDCPR 2020, Regulation 6.4',
    effectiveDate: '2020-12-02',
    sourceUrl: 'https://dtp.maharashtra.gov.in/udcpr-2020',
    text: 'Industrial & Logistics Zone outside congested areas: Base FSI 1.00, increasing up to 1.50 on roads >= 15m and 2.00 on >= 24m corridors. Minimum road width 12.0m, front setback 6.0m (7.5m on >= 15m road), side & rear setbacks 4.5m.',
  },
];

function scoreLexicalMatch(query, clause) {
  const tokens = (query || '')
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter((t) => t.length >= 2);
  if (tokens.length === 0) return 0;

  const haystack = `${clause.region} ${clause.clauseRef} ${clause.documentTitle} ${clause.text}`.toLowerCase();
  let score = 0;
  for (const tok of tokens) {
    if (haystack.includes(tok)) score += 1;
  }
  return score;
}

async function retrieveClauses({ question, region, limit = 3 }) {
  const isDbConnected = mongoose.connection.readyState === 1;
  const ai = getGeminiClient();

  // 1. Try MongoDB Atlas Vector Search when DB + Gemini embeddings are available
  if (isDbConnected && ai && typeof ai.models?.embedContent === 'function') {
    try {
      const embedRes = await withTimeoutAndRetry(
        () => ai.models.embedContent({ model: 'text-embedding-004', contents: question }),
        { timeoutMs: 4000, retries: 0, label: 'gemini_embed' }
      );
      const vector = embedRes?.embedding?.values;
      if (Array.isArray(vector) && vector.length > 0) {
        const vectorHits = await BylawChunk.aggregate([
          {
            $vectorSearch: {
              index: 'bylaw_vector_index',
              path: 'embedding',
              queryVector: vector,
              numCandidates: 30,
              limit,
              ...(region ? { filter: { region } } : {}),
            },
          },
          {
            $project: {
              region: 1,
              authority: 1,
              documentTitle: 1,
              clauseRef: 1,
              effectiveDate: 1,
              sourceUrl: 1,
              text: 1,
              score: { $meta: 'vectorSearchScore' },
            },
          },
        ]);
        if (vectorHits.length > 0) {
          return { clauses: vectorHits, mode: 'atlas_vector_search' };
        }
      }
    } catch {
      // Fall back cleanly to lexical search if Atlas vector index or embedding is unavailable
    }
  }

  // 2. Lexical fallback over DB BylawChunk or built-in clauses
  let pool = BUILTIN_BYLAW_CLAUSES;
  if (isDbConnected) {
    const dbChunks = await BylawChunk.find(region ? { region } : {}).limit(50).lean().catch(() => []);
    if (dbChunks.length > 0) pool = dbChunks;
  }

  const filtered = region
    ? pool.filter((c) => c.region.toLowerCase() === region.toLowerCase())
    : pool;
  const candidates = filtered.length > 0 ? filtered : pool;

  const ranked = candidates
    .map((c) => ({ clause: c, score: scoreLexicalMatch(question, c) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((item) => item.clause);

  return { clauses: ranked, mode: 'lexical_fallback' };
}

async function answerBylawQuestion({ question, region }) {
  const { clauses, mode } = await retrieveClauses({ question, region, limit: 3 });

  const citations = clauses.map((c) => ({
    region: c.region,
    authority: c.authority,
    documentTitle: c.documentTitle,
    clauseRef: c.clauseRef,
    effectiveDate: c.effectiveDate,
    sourceUrl: c.sourceUrl,
    excerpt: c.text,
  }));

  const ai = getGeminiClient();
  if (ai && clauses.length > 0) {
    try {
      const contextText = clauses
        .map((c, idx) => `[${idx + 1}] ${c.clauseRef} (${c.documentTitle}): ${c.text}`)
        .join('\n');

      const prompt = `Answer the user's zoning bylaw question strictly using the provided statutory clauses. Always cite the clause reference in brackets like [TNCDBR 2019, Rule 36].

Clauses:
${contextText}

Question: ${question}`;

      const res = await withTimeoutAndRetry(
        () => ai.models.generateContent({ model: DEFAULT_MODEL, contents: prompt }),
        { timeoutMs: 6000, retries: 1, label: 'gemini_bylaw_qa' }
      );

      if (res?.text) {
        return {
          answer: res.text.trim(),
          citations,
          mode,
          grounded: true,
        };
      }
    } catch {
      // Fall back to deterministic cited summary
    }
  }

  const summary = clauses
    .map((c) => `According to ${c.clauseRef}: ${c.text}`)
    .join(' ');

  return {
    answer: summary || 'No matching statutory bylaw clauses found for this query.',
    citations,
    mode,
    grounded: true,
  };
}

module.exports = {
  BUILTIN_BYLAW_CLAUSES,
  retrieveClauses,
  answerBylawQuestion,
};
