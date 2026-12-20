/**
 * Jurisdiction Resolver
 *
 * Resolves overlapping active zoning boundaries using a deterministic
 * hierarchy override order:
 *   special_area (4, e.g. SIPCOT/MIDC/SEZ) > zone (3) > authority (2, e.g. CMDA/BDA) > state (1)
 */

const JURISDICTION_PRECEDENCE = {
  special_area: 4,
  zone: 3,
  authority: 2,
  state: 1,
};

function getPrecedenceRank(zone) {
  return JURISDICTION_PRECEDENCE[zone?.jurisdictionLevel || 'zone'] || 3;
}

/**
 * Given all active zones that contain the parcel, returns:
 *   - { zone, ambiguous: false, hierarchyChain } on clear resolution
 *   - { zone: null, ambiguous: true, candidates } if >= 2 zones tie at the highest level
 *   - { zone: null, ambiguous: false } if candidates is empty
 */
function resolveJurisdiction(candidates) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { zone: null, ambiguous: false, hierarchyChain: [] };
  }

  const sorted = [...candidates].sort((a, b) => getPrecedenceRank(b) - getPrecedenceRank(a));
  const topRank = getPrecedenceRank(sorted[0]);
  const topMatches = sorted.filter((c) => getPrecedenceRank(c) === topRank);

  if (topMatches.length > 1) {
    return {
      zone: null,
      ambiguous: true,
      candidates: topMatches,
      hierarchyChain: sorted.map((z) => ({
        code: z.code,
        level: z.jurisdictionLevel || 'zone',
        authority: z.authority || null,
        region: z.region,
      })),
    };
  }

  return {
    zone: topMatches[0],
    ambiguous: false,
    hierarchyChain: sorted.map((z) => ({
      code: z.code,
      level: z.jurisdictionLevel || 'zone',
      authority: z.authority || null,
      region: z.region,
    })),
  };
}

module.exports = {
  JURISDICTION_PRECEDENCE,
  getPrecedenceRank,
  resolveJurisdiction,
};
