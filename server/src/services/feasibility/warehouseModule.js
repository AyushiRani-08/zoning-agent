/**
 * Warehouse Engineering Module
 *
 * Evaluates operational feasibility for warehouses, logistics parks, and cold storage:
 *   - Truck & articulated vehicle access based on abutting road width
 *   - Clear height & racking tier capacity against statutory maxHeightM
 *   - Statutory lorry parking / loading bay requirements
 */

const WAREHOUSE_USES = new Set(['warehouse', 'logistics_park', 'cold_storage', 'cold-storage']);

function isWarehouseUse(intendedUse) {
  return WAREHOUSE_USES.has((intendedUse || '').toLowerCase());
}

function classifyTruckAccess(roadWidthM, minRoadWidthM) {
  if (roadWidthM == null) {
    return {
      class: 'unverified',
      label: 'Road width not provided — verify >= 12m for 40ft trailers',
      supportsArticulated40ft: null,
      meetsStatutoryMinRoad: null,
    };
  }
  const meetsStatutoryMinRoad = minRoadWidthM != null ? roadWidthM >= minRoadWidthM : true;
  if (roadWidthM >= 12) {
    return {
      class: 'articulated_40ft',
      label: 'Suitable for 40ft articulated trailers (road >= 12m)',
      supportsArticulated40ft: true,
      meetsStatutoryMinRoad,
    };
  }
  if (roadWidthM >= 9) {
    return {
      class: 'rigid_truck',
      label: 'Suitable for rigid trucks / 20ft containers; 40ft turning constrained (9m–12m road)',
      supportsArticulated40ft: false,
      meetsStatutoryMinRoad,
    };
  }
  return {
    class: 'lcv_only',
    label: 'Restricted to Light Commercial Vehicles (< 9m road)',
    supportsArticulated40ft: false,
    meetsStatutoryMinRoad,
  };
}

function evaluateWarehouseOps({ intendedUse, rules, maxFloorAreaSqM, roadWidthM, requestedClearHeightM }) {
  if (!isWarehouseUse(intendedUse)) return null;

  const maxHeightM = rules.maxHeightM || 18.3;
  // Reserve ~1.5m for roof truss, sprinklers, and lighting below statutory height cap
  const maxClearHeightM = Math.round((maxHeightM - 1.5) * 10) / 10;
  const targetClearHeightM = typeof requestedClearHeightM === 'number' ? requestedClearHeightM : null;
  const clearHeightCompliant = targetClearHeightM != null ? targetClearHeightM <= maxClearHeightM : true;

  // Estimate pallet rack tiers (~1.8m per beam level)
  const effectiveClearForRacks = targetClearHeightM != null ? Math.min(targetClearHeightM, maxClearHeightM) : Math.min(12, maxClearHeightM);
  const estimatedRackLevels = Math.max(1, Math.floor(effectiveClearForRacks / 1.8));

  // Loading / lorry bay calculation (TNCDBR Annexure IV: 1 per 300 sq.m warehouse, 1 per 500 sq.m cold storage)
  const isCold = intendedUse.toLowerCase().includes('cold');
  const sqMPerBay = isCold ? 500 : 300;
  const requiredLorryBays = maxFloorAreaSqM > 0 ? Math.max(1, Math.ceil(maxFloorAreaSqM / sqMPerBay)) : 0;

  const truckAccess = classifyTruckAccess(roadWidthM, rules.minRoadWidthM);

  const advisories = [];
  if (!clearHeightCompliant) {
    advisories.push(
      `Requested clear height (${targetClearHeightM}m) exceeds estimated achievable clear height (${maxClearHeightM}m within ${maxHeightM}m statutory cap).`
    );
  }
  if (truckAccess.supportsArticulated40ft === false) {
    advisories.push(truckAccess.label);
  }

  return {
    truckAccess,
    maxHeightM,
    maxClearHeightM,
    requestedClearHeightM: targetClearHeightM,
    clearHeightCompliant,
    estimatedRackLevels,
    requiredLorryBays,
    bayStandard: rules.parking?.stallDimensionsM || { breadth: 3.5, length: 10.0, articulatedLength: 16.0 },
    parkingSource: rules.parking?.source || 'Statutory Annexure IV / Model Logistics Norms',
    advisories,
  };
}

module.exports = {
  isWarehouseUse,
  classifyTruckAccess,
  evaluateWarehouseOps,
};
