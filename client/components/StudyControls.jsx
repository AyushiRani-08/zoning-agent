'use client';

import React, { useRef, useState, useEffect } from 'react';
import { PenTool, Layers, Compass, Play, Upload, AlertCircle, Search, MapPin } from 'lucide-react';
import { feasibilityApi } from '../lib/api';

const PRESET_PLOTS = [
  {
    name: 'Standard 40x50m Industrial Plot (2,000 m²)',
    area: '2,000 m²',
    intendedUse: 'warehouse',
    frontEdgeIndex: 0,
    coordinates: [[[76.96, 11.0], [76.9604, 11.0], [76.9604, 11.0005], [76.96, 11.0005], [76.96, 11.0]]],
  },
  {
    name: 'Deep 30x60m Logistics Plot (1,800 m²)',
    area: '1,800 m²',
    intendedUse: 'warehouse',
    frontEdgeIndex: 1,
    coordinates: [[[76.961, 11.001], [76.9613, 11.001], [76.9613, 11.0016], [76.961, 11.0016], [76.961, 11.001]]],
  },
  {
    name: 'Major 100x100m Distribution Center (10,000 m²)',
    area: '10,000 m²',
    intendedUse: 'light_industry',
    frontEdgeIndex: 0,
    coordinates: [[[76.965, 11.005], [76.966, 11.005], [76.966, 11.006], [76.965, 11.006], [76.965, 11.005]]],
  },
  {
    name: 'Constrained 10x20m Plot (200 m² — Sub-scale)',
    area: '200 m²',
    intendedUse: 'warehouse',
    frontEdgeIndex: 0,
    coordinates: [[[76.962, 11.002], [76.9621, 11.002], [76.9621, 11.0022], [76.962, 11.0022], [76.962, 11.002]]],
  },
];

const INTENDED_USES = [
  { value: 'warehouse', label: 'Warehouse / Logistics Hub', tag: 'Permitted in IND-1' },
  { value: 'light_industry', label: 'Light Industry / Assembly', tag: 'Permitted in IND-1' },
  { value: 'cold_storage', label: 'Cold Storage Facility', tag: 'Conditional in IND-1' },
  { value: 'residential', label: 'Residential Housing', tag: 'Prohibited in IND-1' },
  { value: 'hazardous_chemicals', label: 'Chemical Refining', tag: 'Prohibited in IND-1' },
];

export default function StudyControls({
  plot,
  onPlotChange,
  intendedUse,
  onIntendedUseChange,
  frontEdgeIndex,
  onFrontEdgeChange,
  roadWidthM,
  onRoadWidthChange,
  overrideRegion,
  onOverrideRegionChange,
  overrideZoneCode,
  onOverrideZoneCodeChange,
  onRunStudy,
  loading,
  isDrawing,
  setIsDrawing,
}) {
  const edgeCount = plot?.coordinates?.[0]?.length ? plot.coordinates[0].length - 1 : 0;
  const fileInputRef = useRef(null);
  const [uploadError, setUploadError] = useState(null);

  // Layer 1/3 Regions list
  const [regions, setRegions] = useState([]);
  // Layer 4 Address / Survey search
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [surveyState, setSurveyState] = useState('Tamil Nadu');
  const [surveyNo, setSurveyNo] = useState('');
  const [showSurvey, setShowSurvey] = useState(false);

  useEffect(() => {
    feasibilityApi.regions()
      .then((data) => setRegions(data.regions || []))
      .catch(() => {});
  }, []);

  const handleGeocodeSearch = async (e) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearching(true);
    setUploadError(null);
    try {
      const data = await feasibilityApi.geocode(searchQuery);
      setSearchResults(data.results || []);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleSelectGeocodeResult = (item) => {
    const dLng = 0.0002;
    const dLat = 0.00025;
    onPlotChange({
      type: 'Polygon',
      coordinates: [[
        [item.lng - dLng, item.lat - dLat],
        [item.lng + dLng, item.lat - dLat],
        [item.lng + dLng, item.lat + dLat],
        [item.lng - dLng, item.lat + dLat],
        [item.lng - dLng, item.lat - dLat],
      ]],
    });
    onFrontEdgeChange(0);
    setSearchResults([]);
  };

  const handleSurveySearch = async (e) => {
    e.preventDefault();
    if (!surveyNo.trim()) return;
    setUploadError(null);
    try {
      const res = await feasibilityApi.surveyLookup({ state: surveyState, surveyNo });
      if (res?.plot) {
        onPlotChange(res.plot);
        onFrontEdgeChange(0);
      }
    } catch (err) {
      setUploadError(err.message || 'Survey lookup failed');
    }
  };

  const handlePresetSelect = (e) => {
    const idx = parseInt(e.target.value);
    if (isNaN(idx) || idx < 0) return;
    const p = PRESET_PLOTS[idx];
    onPlotChange({
      type: 'Polygon',
      coordinates: p.coordinates,
    });
    onIntendedUseChange(p.intendedUse);
    onFrontEdgeChange(p.frontEdgeIndex);
  };

  /**
   * Extract the first Polygon ring from any GeoJSON shape:
   *   - Polygon → use directly
   *   - Feature<Polygon> → unwrap geometry
   *   - FeatureCollection → take the first Polygon feature
   *   - GeometryCollection → take the first Polygon geometry
   */
  function extractPolygon(geojson) {
    if (!geojson || typeof geojson !== 'object') return null;
    const { type } = geojson;
    if (type === 'Polygon') return geojson;
    if (type === 'Feature') {
      if (geojson.geometry?.type === 'Polygon') return geojson.geometry;
      if (geojson.geometry?.type === 'MultiPolygon') {
        // Use the first polygon of the MultiPolygon
        return { type: 'Polygon', coordinates: geojson.geometry.coordinates[0] };
      }
    }
    if (type === 'FeatureCollection') {
      for (const feat of geojson.features || []) {
        const poly = extractPolygon(feat);
        if (poly) return poly;
      }
    }
    if (type === 'GeometryCollection') {
      for (const geom of geojson.geometries || []) {
        const poly = extractPolygon({ type: geom.type, coordinates: geom.coordinates });
        if (poly) return poly;
      }
    }
    if (type === 'MultiPolygon') {
      return { type: 'Polygon', coordinates: geojson.coordinates[0] };
    }
    return null;
  }

  const handleGeoJsonFile = (e) => {
    const file = e.target.files?.[0];
    if (!fileInputRef.current) return;
    fileInputRef.current.value = ''; // reset so the same file can be re-uploaded
    if (!file) return;
    setUploadError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const json = JSON.parse(evt.target.result);
        const polygon = extractPolygon(json);
        if (!polygon) {
          setUploadError('No Polygon geometry found in this GeoJSON file.');
          return;
        }
        // Ensure ring is closed
        const ring = polygon.coordinates[0];
        if (!ring || ring.length < 4) {
          setUploadError('Polygon ring must have at least 3 distinct vertices.');
          return;
        }
        const first = ring[0];
        const last = ring[ring.length - 1];
        const closedRing =
          first[0] === last[0] && first[1] === last[1]
            ? ring
            : [...ring, first];
        onPlotChange({ type: 'Polygon', coordinates: [closedRing] });
        onFrontEdgeChange(0); // reset front edge to first edge
      } catch {
        setUploadError('Invalid JSON — could not parse GeoJSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm p-5 flex flex-col gap-5 transition-colors">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            Study Configuration
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Follow the 3 standardized steps below to evaluate any land parcel.
          </p>
        </div>
      </div>

      {/* Step 1 Header */}
      <div className="flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">1</span>
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          Locate or Draw Parcel
        </span>
      </div>

      {/* Layer 4: Address / Survey Number Discovery */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
            <Search className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>Find Parcel (India)</span>
          </label>
          <button
            type="button"
            onClick={() => setShowSurvey((v) => !v)}
            className="text-[10px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            {showSurvey ? 'Use Address Search' : 'Use Survey No.'}
          </button>
        </div>

        {!showSurvey ? (
          <form onSubmit={handleGeocodeSearch} className="flex gap-1.5">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="City, industrial park, or PIN (e.g. Pune MIDC, Peenya)..."
              className="flex-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              disabled={searching}
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 dark:bg-slate-700 text-white hover:bg-slate-700 disabled:opacity-50"
            >
              {searching ? '...' : 'Go'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSurveySearch} className="flex gap-1.5">
            <select
              value={surveyState}
              onChange={(e) => setSurveyState(e.target.value)}
              className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-2 text-slate-700 dark:text-slate-200"
            >
              {(regions.length > 0 ? regions : [{ region: 'Tamil Nadu' }, { region: 'Maharashtra' }, { region: 'Karnataka' }, { region: 'Gujarat' }]).map((r) => (
                <option key={r.region} value={r.region}>{r.region}</option>
              ))}
            </select>
            <input
              type="text"
              value={surveyNo}
              onChange={(e) => setSurveyNo(e.target.value)}
              placeholder="Survey / Khasra No. (e.g. 142/2A)"
              className="flex-1 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-700 dark:text-slate-200"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 dark:bg-slate-700 text-white hover:bg-slate-700"
            >
              Load
            </button>
          </form>
        )}

        {searchResults.length > 0 && (
          <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg divide-y divide-slate-100 dark:divide-slate-700 max-h-36 overflow-y-auto">
            {searchResults.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectGeocodeResult(item)}
                className="w-full text-left px-3 py-2 text-[11px] text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-slate-700 flex items-start gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-blue-500 flex-shrink-0 mt-0.5" />
                <span className="line-clamp-2">{item.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Preset Plot Quick Selector */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
          <span>Preset Plots</span>
          <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">Quick Load</span>
        </label>
        <select
          onChange={handlePresetSelect}
          defaultValue=""
          className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-700 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
        >
          <option value="" disabled className="dark:bg-slate-900">Select a verified test parcel...</option>
          {PRESET_PLOTS.map((p, i) => (
            <option key={i} value={i} className="dark:bg-slate-900">
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Draw or Custom Boundary */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => setIsDrawing(prev => !prev)}
          className={`flex-1 flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-lg border transition-all ${isDrawing
              ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
              : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 hover:text-slate-900 dark:hover:text-white'
            }`}
        >
          <PenTool className="w-3.5 h-3.5" />
          {isDrawing ? 'Click map to draw...' : 'Draw Custom Plot on Map'}
        </button>

        {/* GeoJSON file upload */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".geojson,.json,application/geo+json,application/json"
          className="hidden"
          onChange={handleGeoJsonFile}
        />
        <button
          type="button"
          onClick={() => { setUploadError(null); fileInputRef.current?.click(); }}
          title="Upload a .geojson file"
          className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-blue-950/40 hover:text-blue-700 dark:hover:text-blue-400 hover:border-blue-300 dark:hover:border-blue-800 transition-all"
        >
          <Upload className="w-3.5 h-3.5" />
          GeoJSON
        </button>
      </div>

      {/* GeoJSON upload error */}
      {uploadError && (
        <div className="flex items-start gap-2 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs px-3 py-2.5 rounded-lg animate-fade-in">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
          <span>{uploadError}</span>
        </div>
      )}

      <div className="flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="w-5 h-5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">2</span>
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          Land Use &amp; Road Parameters
        </span>
      </div>

      {/* Intended Land Use */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">Intended Land Use</label>
        <select
          value={intendedUse}
          onChange={(e) => onIntendedUseChange(e.target.value)}
          className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
        >
          {INTENDED_USES.map((u) => (
            <option key={u.value} value={u.value} className="dark:bg-slate-900">
              {u.label} — {u.tag}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2 border-t border-slate-100 dark:border-slate-800 pt-3">
        <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center flex-shrink-0">3</span>
        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          Frontage &amp; Jurisdiction
        </span>
      </div>

      {/* Frontage Edge Selection */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" />
            Front Road Access Edge
          </span>
          <span className="text-[10px] text-slate-400 dark:text-slate-500">TNCDBR Rule 36</span>
        </label>
        <select
          value={frontEdgeIndex !== null ? frontEdgeIndex : ''}
          onChange={(e) => onFrontEdgeChange(e.target.value === '' ? null : parseInt(e.target.value))}
          className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-slate-200 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition-all"
        >
          {edgeCount > 0 ? (
            Array.from({ length: edgeCount }).map((_, idx) => (
              <option key={idx} value={idx} className="dark:bg-slate-900">
                Edge #{idx} {idx === frontEdgeIndex ? '(Current Frontage)' : ''}
              </option>
            ))
          ) : (
            <option value="" className="dark:bg-slate-900">Draw or select a plot first</option>
          )}
          <option value="" className="dark:bg-slate-900">Uniform Inward Buffer (Fallback)</option>
        </select>
        <p className="text-[11px] text-slate-400 dark:text-slate-500">
          Tip: You can also click directly on any edge on the map to set the road frontage.
        </p>
      </div>

      {/* Layer 2: Abutting Road Width */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
          <span>Abutting Road Width (m)</span>
          <span className="text-[10px] text-slate-400">Conditional FSI / Min Road Check</span>
        </label>
        <input
          type="number"
          step="0.5"
          min="1"
          max="100"
          value={roadWidthM}
          onChange={(e) => onRoadWidthChange(e.target.value)}
          placeholder="Optional (e.g. 12, 15, 18)"
          className="w-full text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>

      {/* Layer 3: Unmapped Parcel Fallback Override */}
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center justify-between">
          <span>State / Zone Fallback</span>
          <span className="text-[10px] text-slate-400">For Unmapped Parcels</span>
        </label>
        <div className="grid grid-cols-2 gap-2">
          <select
            value={overrideRegion}
            onChange={(e) => {
              const reg = e.target.value;
              onOverrideRegionChange(reg);
              const found = regions.find((r) => r.region === reg);
              onOverrideZoneCodeChange(found?.zones?.[0]?.zoneCode || '');
            }}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-700 dark:text-slate-200"
          >
            <option value="">Auto-detect (GIS)</option>
            {regions.map((r) => (
              <option key={r.region} value={r.region}>{r.region}</option>
            ))}
          </select>

          <select
            disabled={!overrideRegion}
            value={overrideZoneCode}
            onChange={(e) => onOverrideZoneCodeChange(e.target.value)}
            className="text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-slate-700 dark:text-slate-200 disabled:opacity-50"
          >
            <option value="">Default Zone</option>
            {(regions.find((r) => r.region === overrideRegion)?.zones || []).map((z) => (
              <option key={z.zoneCode} value={z.zoneCode}>{z.zoneCode}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Submit Run Study Button */}
      <button
        onClick={onRunStudy}
        disabled={loading || !plot}
        className="w-full mt-2 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 dark:disabled:bg-slate-800 dark:disabled:text-slate-600 text-white font-semibold text-xs py-3 px-4 rounded-xl shadow-md transition-all active:scale-[0.99]"
      >
        {loading ? (
          <>
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            <span>Evaluating Zoning Bylaws...</span>
          </>
        ) : (
          <>
            <Play className="w-4 h-4 fill-white" />
            <span>Run Feasibility Assessment</span>
          </>
        )}
      </button>
    </div>
  );
}

