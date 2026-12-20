const fs = require('fs');
const path = require('path');
const { z } = require('zod');
const Zone = require('../../models/Zone');
const Rule = require('../../models/Rule');
const { runStudy } = require('../feasibility/calculator');

const STATE_PACKS_DIR = path.join(__dirname, '../../../data/state-packs');

const statePackSchema = z.object({
  meta: z.object({
    slug: z.string().min(1),
    state: z.string().min(1),
    authority: z.string().min(1),
    version: z.string().min(1),
    status: z.enum(['verified', 'draft', 'unavailable']),
    documents: z.array(
      z.object({
        title: z.string().min(1),
        url: z.string().url(),
        reference: z.string().min(1),
        effectiveDate: z.string().min(1),
      })
    ).min(1),
  }),
  rules: z.array(
    z.object({
      ruleVersion: z.string().min(1),
      zoneCode: z.string().min(1),
      zoneName: z.string().min(1),
      region: z.string().min(1),
      applicability: z.string().min(1),
      industryCategory: z.string().optional().default('General'),
      permittedUses: z.array(z.string()).min(1),
      conditionalUses: z.array(z.string()).optional().default([]),
      far: z.number().positive(),
      farBasis: z.string().min(1),
      minRoadWidthM: z.number().nonnegative(),
      maxHeightM: z.number().positive(),
      groundCoveragePct: z.number().min(1).max(100).nullable().optional(),
      setbacks: z.object({
        front: z.number().nonnegative(),
        side: z.number().nonnegative(),
        rear: z.number().nonnegative(),
      }),
      conditions: z.array(z.any()).optional().default([]),
      source: z.string().min(1),
      sourceDocuments: z.array(z.any()).min(1),
      fieldSources: z.record(z.string(), z.string()),
      effectiveDate: z.string().min(1),
    })
  ),
  zones: z.array(
    z.object({
      code: z.string().min(1),
      name: z.string().min(1),
      region: z.string().min(1),
      authority: z.string().min(1),
      jurisdictionLevel: z.enum(['state', 'authority', 'special_area', 'zone']).default('zone'),
      source: z.string().min(1),
      sourceUrl: z.string().url(),
      sourceReference: z.string().min(1),
      effectiveDate: z.string().min(1),
      geometry: z.object({
        type: z.literal('Polygon'),
        coordinates: z.array(z.array(z.array(z.number()).length(2)).min(4)).min(1),
      }),
    })
  ),
  testPack: z.array(
    z.object({
      name: z.string().min(1),
      zoneCode: z.string().min(1),
      intendedUse: z.string().min(1),
      roadWidthM: z.number().positive().optional(),
      frontEdgeIndex: z.number().int().nonnegative().optional(),
      expectedVerdict: z.enum(['feasible', 'conditionally_feasible', 'not_feasible', 'cannot_assess']),
      plot: z.object({
        type: z.literal('Polygon'),
        coordinates: z.array(z.array(z.array(z.number()).length(2)).min(4)).min(1),
      }),
    })
  ).optional().default([]),
});

function loadStatePack(slug) {
  const packPath = path.join(STATE_PACKS_DIR, slug, 'pack.json');
  if (!fs.existsSync(packPath)) {
    throw new Error(`NOT_FOUND: State pack "${slug}" not found at ${packPath}`);
  }
  const raw = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  return statePackSchema.parse(raw);
}

function listStatePacks() {
  if (!fs.existsSync(STATE_PACKS_DIR)) return [];
  const entries = fs.readdirSync(STATE_PACKS_DIR, { withFileTypes: true });
  const packs = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      packs.push(loadStatePack(entry.name));
    } catch (err) {
      console.warn(`[StatePack] Failed to load "${entry.name}":`, err.message);
    }
  }
  return packs;
}

function runStatePackTests(pack) {
  const results = [];
  for (const tc of pack.testPack || []) {
    const rule = pack.rules.find((r) => r.zoneCode === tc.zoneCode);
    if (!rule) {
      results.push({ name: tc.name, passed: false, error: `Missing rule ${tc.zoneCode}` });
      continue;
    }
    const study = runStudy(tc.plot, tc.intendedUse, rule, {
      roadWidthM: tc.roadWidthM,
      frontEdgeIndex: tc.frontEdgeIndex,
    });
    const passed = study.verdict === tc.expectedVerdict;
    results.push({
      name: tc.name,
      passed,
      expectedVerdict: tc.expectedVerdict,
      actualVerdict: study.verdict,
    });
  }
  return {
    total: results.length,
    passed: results.filter((r) => r.passed).length,
    failed: results.filter((r) => !r.passed).length,
    results,
  };
}

async function importStatePackToDb(pack, { approveVerified = false } = {}) {
  const targetStatus = approveVerified && pack.meta.status === 'verified' ? 'active' : 'draft';

  let zonesUpserted = 0;
  for (const zData of pack.zones) {
    await Zone.findOneAndUpdate(
      { code: zData.code, region: zData.region, sourceReference: zData.sourceReference },
      {
        ...zData,
        effectiveDate: new Date(zData.effectiveDate),
        status: targetStatus,
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
    zonesUpserted += 1;
  }

  let rulesUpserted = 0;
  for (const rData of pack.rules) {
    await Rule.findOneAndUpdate(
      { ruleVersion: rData.ruleVersion },
      {
        ...rData,
        effectiveDate: new Date(rData.effectiveDate),
        status: targetStatus,
      },
      { upsert: true, returnDocument: 'after', runValidators: true }
    );
    rulesUpserted += 1;
  }

  return { status: targetStatus, zonesUpserted, rulesUpserted };
}

module.exports = {
  STATE_PACKS_DIR,
  statePackSchema,
  loadStatePack,
  listStatePacks,
  runStatePackTests,
  importStatePackToDb,
};
