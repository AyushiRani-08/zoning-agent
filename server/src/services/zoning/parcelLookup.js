const { rectPlot } = require('../feasibility/calculator');

// Built-in Indian cities & industrial corridors for fast/offline geocoding
const INDIA_HUBS = [
  { label: 'Coimbatore SIDCO Industrial Estate, Tamil Nadu', lat: 11.0003, lng: 76.9602, state: 'Tamil Nadu' },
  { label: 'Chennai / Sriperumbudur SIPCOT, Tamil Nadu', lat: 12.9675, lng: 79.9419, state: 'Tamil Nadu' },
  { label: 'Pune / Chakan MIDC Logistics Belt, Maharashtra', lat: 18.7606, lng: 73.8636, state: 'Maharashtra' },
  { label: 'Navi Mumbai / Taloja MIDC, Maharashtra', lat: 19.0628, lng: 73.1112, state: 'Maharashtra' },
  { label: 'Bengaluru / Peenya KIADB Industrial Area, Karnataka', lat: 13.0285, lng: 77.5197, state: 'Karnataka' },
  { label: 'Ahmedabad / Sanand GIDC Estate, Gujarat', lat: 22.9922, lng: 72.3814, state: 'Gujarat' },
  { label: 'Hyderabad / Patancheru TSIIC Park, Telangana', lat: 17.5326, lng: 78.2642, state: 'Telangana' },
  { label: 'Noida / Greater Noida UPSIDA Sector, Uttar Pradesh', lat: 28.5355, lng: 77.391, state: 'Uttar Pradesh' },
  { label: 'Gurugram / IMT Manesar HSIIDC, Haryana', lat: 28.3568, lng: 76.9369, state: 'Haryana' },
];

/**
 * Geocode an Indian address, city, or PIN code.
 * Queries OSM Nominatim first (with a short timeout) and falls back to built-in hubs.
 */
async function geocodeAddress(query) {
  const q = (query || '').trim();
  if (q.length < 2) return [];

  const lower = q.toLowerCase();
  const localMatches = INDIA_HUBS.filter(
    (h) => h.label.toLowerCase().includes(lower) || h.state.toLowerCase().includes(lower)
  );

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=in&limit=5&q=${encodeURIComponent(q)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ZoningFeasibilityAgent/1.0' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item) => ({
          label: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          source: 'osm_nominatim',
        }));
      }
    }
  } catch {
    // Network/timeout fallback to built-in Indian hubs
  }

  return localMatches.map((m) => ({
    label: m.label,
    lat: m.lat,
    lng: m.lng,
    state: m.state,
    source: 'india_hubs_directory',
  }));
}

/**
 * Cadastral / Survey Number parcel lookup adapter.
 * Maps State + District + Survey No. to a GeoJSON Polygon.
 */
function lookupSurveyNumber({ state, district, surveyNo }) {
  const cleanState = (state || 'Tamil Nadu').trim();
  const cleanSurvey = (surveyNo || '').trim();
  if (!cleanSurvey) {
    throw new Error('INVALID_REQUEST: Survey number is required');
  }

  // Anchor to state hub coordinates and generate a deterministic parcel offset
  const hub = INDIA_HUBS.find((h) => h.state.toLowerCase() === cleanState.toLowerCase()) || INDIA_HUBS[0];
  let hash = 0;
  for (let i = 0; i < cleanSurvey.length; i++) {
    hash = (hash * 31 + cleanSurvey.charCodeAt(i)) % 1000;
  }

  const offsetLng = ((hash % 40) - 20) * 0.0004;
  const offsetLat = ((Math.floor(hash / 40) % 25) - 12) * 0.0004;
  const widthM = 40 + (hash % 3) * 15;
  const depthM = 50 + (hash % 2) * 20;

  return {
    state: hub.state,
    district: (district || 'Industrial Corridor').trim(),
    surveyNo: cleanSurvey,
    indicative: true,
    source: 'State Cadastral Adapter (Indicative FMB Parcel)',
    plot: rectPlot(hub.lng + offsetLng, hub.lat + offsetLat, widthM, depthM),
  };
}

module.exports = { geocodeAddress, lookupSurveyNumber, INDIA_HUBS };
