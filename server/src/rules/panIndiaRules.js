// Layer 1: Unified State Zoning Rules (TN, MH, KA, GJ, TS, UP, HR)
// + Major Industrial Estate Corridors (India Industrial Land Bank)
// + Layer 2: Road-width & plot-size conditional parameters

const STATE_RULES = {
  'Tamil Nadu': {
    'IND-1': {
      zoneCode: 'IND-1',
      zoneName: 'Industrial Use Zone (TNCDBR 2019)',
      region: 'Tamil Nadu',
      permittedUses: ['warehouse', 'light_industry', 'light-industry'],
      conditionalUses: ['cold_storage', 'cold-storage'],
      far: 1.5,
      minRoadWidthM: 7.0,
      maxHeightM: 18.3,
      groundCoveragePct: 60,
      setbacks: { front: 6.0, side: 3.0, rear: 2.0 },
      conditions: [
        {
          label: 'Wide Arterial Road (>= 12m)',
          minRoadWidthM: 12,
          far: 1.75,
          setbacks: { front: 6.0, side: 3.5, rear: 3.0 },
        },
      ],
      source: 'TNCDBR 2019, Rule 36 (Planning Parameters of Industries), Page 47',
    },
    'COM-1': {
      zoneCode: 'COM-1',
      zoneName: 'Commercial Use Zone (TNCDBR 2019)',
      region: 'Tamil Nadu',
      permittedUses: ['retail', 'office', 'bank', 'warehouse'],
      conditionalUses: ['fuel_station', 'cold_storage'],
      far: 2.0,
      minRoadWidthM: 9.0,
      maxHeightM: 18.3,
      groundCoveragePct: 70,
      setbacks: { front: 4.5, side: 2.5, rear: 2.5 },
      source: 'TNCDBR 2019, Rule 35 & Annexure XVIII, Page 40',
    },
  },
  Maharashtra: {
    'MH-IND-1': {
      zoneCode: 'MH-IND-1',
      zoneName: 'Industrial & Logistics Zone (UDCPR 2020)',
      region: 'Maharashtra',
      permittedUses: ['warehouse', 'light_industry', 'logistics_park'],
      conditionalUses: ['cold_storage'],
      far: 1.0,
      minRoadWidthM: 12.0,
      maxHeightM: 18.0,
      groundCoveragePct: 50,
      setbacks: { front: 6.0, side: 4.5, rear: 4.5 },
      conditions: [
        {
          label: 'Road >= 15m (Higher FSI)',
          minRoadWidthM: 15,
          far: 1.5,
          setbacks: { front: 7.5, side: 4.5, rear: 4.5 },
        },
        {
          label: 'Road >= 24m (Logistics Corridor)',
          minRoadWidthM: 24,
          far: 2.0,
          setbacks: { front: 9.0, side: 6.0, rear: 6.0 },
        },
      ],
      source: 'UDCPR 2020 (Maharashtra), Regulation 6.4',
    },
  },
  Karnataka: {
    'KA-IND-1': {
      zoneCode: 'KA-IND-1',
      zoneName: 'Industrial Zone (KIADB / Karnataka Zonal Regs)',
      region: 'Karnataka',
      permittedUses: ['warehouse', 'light_industry'],
      conditionalUses: ['cold_storage'],
      far: 1.5,
      minRoadWidthM: 9.0,
      maxHeightM: 18.0,
      groundCoveragePct: 60,
      setbacks: { front: 6.0, side: 4.0, rear: 3.0 },
      conditions: [
        {
          label: 'Road >= 18m (Large Industrial Plot)',
          minRoadWidthM: 18,
          minPlotAreaSqM: 4000,
          far: 2.0,
          setbacks: { front: 8.0, side: 5.0, rear: 4.0 },
        },
      ],
      source: 'Karnataka Zonal Regulations (RMP / KIADB Industrial Norms)',
    },
  },
  Gujarat: {
    'GJ-IND-1': {
      zoneCode: 'GJ-IND-1',
      zoneName: 'General Industrial Zone (CGDCR 2017)',
      region: 'Gujarat',
      permittedUses: ['warehouse', 'light_industry'],
      conditionalUses: ['cold_storage'],
      far: 1.6,
      minRoadWidthM: 9.0,
      maxHeightM: 21.0,
      groundCoveragePct: 60,
      setbacks: { front: 6.0, side: 3.0, rear: 3.0 },
      conditions: [
        {
          label: 'Road >= 18m (GIDC / Logistics)',
          minRoadWidthM: 18,
          far: 2.2,
          setbacks: { front: 7.5, side: 4.5, rear: 4.5 },
        },
      ],
      source: 'Gujarat CGDCR 2017, Industrial Development Regulations',
    },
  },
  Telangana: {
    'TS-IND-1': {
      zoneCode: 'TS-IND-1',
      zoneName: 'Industrial / Warehousing Zone (TS G.O.Ms.No.168)',
      region: 'Telangana',
      permittedUses: ['warehouse', 'light_industry'],
      conditionalUses: ['cold_storage'],
      far: 1.5,
      minRoadWidthM: 12.0,
      maxHeightM: 18.0,
      groundCoveragePct: 60,
      setbacks: { front: 6.0, side: 3.5, rear: 3.0 },
      source: 'Telangana Building Rules, G.O.Ms.No.168 MA&UD',
    },
  },
  'Uttar Pradesh': {
    'UP-IND-1': {
      zoneCode: 'UP-IND-1',
      zoneName: 'Industrial & Logistics Zone (UP Model Bylaws)',
      region: 'Uttar Pradesh',
      permittedUses: ['warehouse', 'light_industry'],
      conditionalUses: ['cold_storage'],
      far: 1.5,
      minRoadWidthM: 12.0,
      maxHeightM: 18.0,
      groundCoveragePct: 55,
      setbacks: { front: 6.0, side: 4.0, rear: 4.0 },
      source: 'UP Urban Planning & UPSIDA Building Regulations',
    },
  },
  Haryana: {
    'HR-IND-1': {
      zoneCode: 'HR-IND-1',
      zoneName: 'Industrial / Warehousing Zone (Haryana Building Code 2017)',
      region: 'Haryana',
      permittedUses: ['warehouse', 'light_industry'],
      conditionalUses: ['cold_storage'],
      far: 1.5,
      minRoadWidthM: 12.0,
      maxHeightM: 21.0,
      groundCoveragePct: 60,
      setbacks: { front: 6.0, side: 4.5, rear: 4.5 },
      source: 'Haryana Building Code 2017 (HSIIDC Norms)',
    },
  },
};

// Representative India Industrial Land Bank (IILB) estate bounding boxes
const INDUSTRIAL_ESTATES = [
  {
    code: 'IND-1',
    name: 'SIPCOT / SIDCO Coimbatore Industrial Corridor',
    region: 'Tamil Nadu',
    bounds: [76.90, 10.95, 77.05, 11.08], // [minLng, minLat, maxLng, maxLat]
  },
  {
    code: 'MH-IND-1',
    name: 'MIDC Chakan / Pune Logistics Belt',
    region: 'Maharashtra',
    bounds: [73.75, 18.68, 73.92, 18.82],
  },
  {
    code: 'KA-IND-1',
    name: 'KIADB Peenya / Bengaluru Industrial Area',
    region: 'Karnataka',
    bounds: [77.48, 13.00, 77.56, 13.06],
  },
  {
    code: 'GJ-IND-1',
    name: 'GIDC Sanand / Ahmedabad Industrial Estate',
    region: 'Gujarat',
    bounds: [72.32, 22.94, 72.46, 23.04],
  },
  {
    code: 'TS-IND-1',
    name: 'TSIIC Patancheru / Hyderabad Industrial Park',
    region: 'Telangana',
    bounds: [78.20, 17.48, 78.32, 17.58],
  },
  {
    code: 'UP-IND-1',
    name: 'UPSIDA Noida / Greater Noida Industrial Sector',
    region: 'Uttar Pradesh',
    bounds: [77.38, 28.45, 77.56, 28.60],
  },
  {
    code: 'HR-IND-1',
    name: 'HSIIDC IMT Manesar Industrial Estate',
    region: 'Haryana',
    bounds: [76.88, 28.32, 76.98, 28.40],
  },
];

// National Model Building Bye-Laws (MBBL 2016 / TCPO) default for states without a custom rulebook yet
const NATIONAL_DEFAULT_RULE = {
  zoneCode: 'IN-IND-1',
  zoneName: 'General Industrial / Logistics Zone (MBBL 2016 Indicative)',
  region: 'India (National Fallback)',
  permittedUses: ['warehouse', 'light_industry', 'light-industry', 'logistics_park'],
  conditionalUses: ['cold_storage', 'cold-storage'],
  far: 1.5,
  minRoadWidthM: 9.0,
  maxHeightM: 18.0,
  groundCoveragePct: 60,
  setbacks: { front: 6.0, side: 3.0, rear: 3.0 },
  source: 'TCPO Model Building Bye-Laws (MBBL) 2016 — Indicative National Baseline',
};

// Coarse state bounding boxes for instant offline State detection across India
const STATE_BOUNDS = [
  { region: 'Tamil Nadu', bounds: [76.2, 8.0, 80.35, 13.55] },
  { region: 'Maharashtra', bounds: [72.6, 15.6, 80.9, 22.0] },
  { region: 'Karnataka', bounds: [74.0, 11.5, 78.6, 18.45] },
  { region: 'Gujarat', bounds: [68.1, 20.1, 74.5, 24.7] },
  { region: 'Telangana', bounds: [77.2, 15.8, 81.3, 19.9] },
  { region: 'Uttar Pradesh', bounds: [77.0, 23.8, 84.6, 30.4] },
  { region: 'Haryana', bounds: [74.4, 27.6, 77.6, 30.9] },
];

function isWithinIndia(lng, lat) {
  return lng >= 68.0 && lng <= 97.5 && lat >= 6.5 && lat <= 37.5;
}

function inferStateByPoint(lng, lat) {
  for (const s of STATE_BOUNDS) {
    const [minLng, minLat, maxLng, maxLat] = s.bounds;
    if (lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat) {
      return s.region;
    }
  }
  return null;
}

function getSupportedRegions() {
  return Object.entries(STATE_RULES).map(([region, zones]) => ({
    region,
    zones: Object.values(zones).map((z) => ({
      zoneCode: z.zoneCode,
      zoneName: z.zoneName,
      far: z.far,
      minRoadWidthM: z.minRoadWidthM,
      source: z.source,
    })),
  }));
}

function getRuleForRegionAndZone(region, zoneCode) {
  const regionMap = STATE_RULES[region];
  if (!regionMap) return null;
  if (zoneCode && regionMap[zoneCode]) return regionMap[zoneCode];
  const firstKey = Object.keys(regionMap)[0];
  return firstKey ? regionMap[firstKey] : null;
}

function findEstateByPoint(lng, lat) {
  for (const estate of INDUSTRIAL_ESTATES) {
    const [minLng, minLat, maxLng, maxLat] = estate.bounds;
    if (lng >= minLng && lng <= maxLng && lat >= minLat && lat <= maxLat) {
      return estate;
    }
  }
  return null;
}

module.exports = {
  STATE_RULES,
  INDUSTRIAL_ESTATES,
  NATIONAL_DEFAULT_RULE,
  getSupportedRegions,
  getRuleForRegionAndZone,
  findEstateByPoint,
  isWithinIndia,
  inferStateByPoint,
};
