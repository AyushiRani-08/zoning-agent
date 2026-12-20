const mongoose = require('mongoose');
const Zone = require('../../models/Zone');
const Rule = require('../../models/Rule');
const { listStatePacks } = require('./statePackLoader');

const PLANNED_UNAVAILABLE_STATES = [
  { state: 'Karnataka', authority: 'KIADB / BDA', status: 'unavailable' },
  { state: 'Gujarat', authority: 'GIDC / CGDCR', status: 'unavailable' },
  { state: 'Telangana', authority: 'TSIIC / HMDA', status: 'unavailable' },
  { state: 'Uttar Pradesh', authority: 'UPSIDA', status: 'unavailable' },
  { state: 'Haryana', authority: 'HSIIDC', status: 'unavailable' },
];

/**
 * Returns the coverage status (verified, draft, or unavailable) across
 * onboarded State Packs and live MongoDB Zone/Rule records.
 */
async function getCoverageRegistry() {
  const packs = listStatePacks();
  const entries = new Map();

  for (const pack of packs) {
    entries.set(pack.meta.state, {
      state: pack.meta.state,
      slug: pack.meta.slug,
      authority: pack.meta.authority,
      version: pack.meta.version,
      status: pack.meta.status,
      packZones: pack.zones.length,
      packRules: pack.rules.length,
      activeDbZones: 0,
      draftDbZones: 0,
      activeDbRules: 0,
      draftDbRules: 0,
      documents: pack.meta.documents,
    });
  }

  for (const planned of PLANNED_UNAVAILABLE_STATES) {
    if (!entries.has(planned.state)) {
      entries.set(planned.state, {
        state: planned.state,
        slug: null,
        authority: planned.authority,
        version: null,
        status: 'unavailable',
        packZones: 0,
        packRules: 0,
        activeDbZones: 0,
        draftDbZones: 0,
        activeDbRules: 0,
        draftDbRules: 0,
        documents: [],
      });
    }
  }

  if (mongoose.connection.readyState === 1) {
    const [zoneAgg, ruleAgg] = await Promise.all([
      Zone.aggregate([
        { $group: { _id: { region: '$region', status: '$status' }, count: { $sum: 1 } } },
      ]),
      Rule.aggregate([
        { $group: { _id: { region: '$region', status: '$status' }, count: { $sum: 1 } } },
      ]),
    ]);

    for (const row of zoneAgg) {
      const region = row._id.region;
      if (!entries.has(region)) {
        entries.set(region, {
          state: region,
          slug: null,
          authority: 'Database',
          version: null,
          status: row._id.status === 'active' ? 'verified' : 'draft',
          packZones: 0,
          packRules: 0,
          activeDbZones: 0,
          draftDbZones: 0,
          activeDbRules: 0,
          draftDbRules: 0,
          documents: [],
        });
      }
      const item = entries.get(region);
      if (row._id.status === 'active') item.activeDbZones += row.count;
      if (row._id.status === 'draft') item.draftDbZones += row.count;
    }

    for (const row of ruleAgg) {
      const region = row._id.region;
      const item = entries.get(region);
      if (!item) continue;
      if (row._id.status === 'active') item.activeDbRules += row.count;
      if (row._id.status === 'draft') item.draftDbRules += row.count;
    }
  }

  return Array.from(entries.values());
}

module.exports = { getCoverageRegistry };
