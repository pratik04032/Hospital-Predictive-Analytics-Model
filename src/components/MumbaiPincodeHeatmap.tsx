import { useMemo, useState } from 'react';
import { Flame, MapPin, Search, X } from 'lucide-react';
import { MUMBAI_PINCODE_CLUSTERS, type PincodeClusterRecord } from '../data/analyticsData';
import type { HospitalBranch } from '../lib/firebase';

interface MumbaiPincodeHeatmapProps {
  selectedBranch: 'All Hospitals' | HospitalBranch;
  onSelectBranch: (branch: 'All Hospitals' | HospitalBranch) => void;
}

type HeatmapMetric = 'readmission' | 'highRisk' | 'transit';
type ViewLayout = 'corridor' | 'catchment';

const ROW_BAND_LABELS = [
  'North · Thane & Kalwa',
  'Andheri · MIDC · Mulund',
  'Santacruz · Marol · Powai',
  'Bandra · Mahim · Dharavi',
  'Dadar · Prabhadevi · Parel',
] as const;

const COL_LABELS = [
  'Arabian Coast',
  'West Suburb',
  'Central Spine',
  'East Corridor',
  'Thane / E. Exp',
] as const;

const LANDMARK_EMPTY_CELLS: Record<string, string> = {
  '0-0': 'Vasai Creek',
  '1-3': 'SGNP · Vihar Lake',
  '2-4': 'Thane Creek',
  '3-4': 'Eastern Waterfront',
  '4-4': 'Mumbai Harbour',
};

const BRANCH_ORDER: HospitalBranch[] = [
  'Bandra West',
  'Dadar Central',
  'Andheri East',
  'Thane Hub',
];

function getMetricValue(record: PincodeClusterRecord, metric: HeatmapMetric): number {
  if (metric === 'readmission') return record.readmissionRatePct;
  if (metric === 'highRisk') return record.highRiskSharePct;
  return record.avgTransitMinutes;
}

function formatMetricValue(record: PincodeClusterRecord, metric: HeatmapMetric): string {
  if (metric === 'readmission') return `${record.readmissionRatePct.toFixed(1)}%`;
  if (metric === 'highRisk') return `${record.highRiskSharePct.toFixed(1)}%`;
  return `${record.avgTransitMinutes}m`;
}

function getIntensityClasses(
  record: PincodeClusterRecord,
  metric: HeatmapMetric,
  isSelected: boolean,
): string {
  const ring = isSelected ? 'ring-2 ring-teal-800 ring-offset-1' : '';
  const val = getMetricValue(record, metric);

  const level =
    metric === 'readmission'
      ? val >= 18.5
        ? 4
        : val >= 16.0
          ? 3
          : val >= 13.8
            ? 2
            : 1
      : metric === 'highRisk'
        ? val >= 22.0
          ? 4
          : val >= 18.0
            ? 3
            : val >= 14.5
              ? 2
              : 1
        : val >= 35
          ? 4
          : val >= 25
            ? 3
            : val >= 18
              ? 2
              : 1;

  if (level === 4) {
    return `bg-red-100/95 border-red-300 text-red-950 ${ring}`;
  }
  if (level === 3) {
    return `bg-amber-100/85 border-amber-300 text-amber-950 ${ring}`;
  }
  if (level === 2) {
    return `bg-sky-50 border-sky-200 text-sky-950 ${ring}`;
  }
  return `bg-teal-50/90 border-teal-200 text-teal-950 ${ring}`;
}

export function MumbaiPincodeHeatmap({
  selectedBranch,
  onSelectBranch,
}: MumbaiPincodeHeatmapProps) {
  const [metric, setMetric] = useState<HeatmapMetric>('readmission');
  const [layout, setLayout] = useState<ViewLayout>('corridor');
  const [hotspotsOnly, setHotspotsOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPincode, setSelectedPincode] = useState<string>('400017');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingPincodes = useMemo(() => {
    const matched = new Set<string>();
    for (const item of MUMBAI_PINCODE_CLUSTERS) {
      const matchesBranch =
        selectedBranch === 'All Hospitals' || item.hospitalBranch === selectedBranch;
      const matchesHotspot =
        !hotspotsOnly || item.readmissionRatePct >= 16.0 || item.clusterTier === 'Hotspot Cluster';
      const matchesText =
        !normalizedQuery ||
        item.pincode.includes(normalizedQuery) ||
        item.locality.toLowerCase().includes(normalizedQuery) ||
        item.dominantCondition.toLowerCase().includes(normalizedQuery);
      if (matchesBranch && matchesHotspot && matchesText) {
        matched.add(item.pincode);
      }
    }
    return matched;
  }, [selectedBranch, hotspotsOnly, normalizedQuery]);

  const cellLookup = useMemo(() => {
    const map = new Map<string, PincodeClusterRecord>();
    for (const rec of MUMBAI_PINCODE_CLUSTERS) {
      map.set(`${rec.gridRow}-${rec.gridCol}`, rec);
    }
    return map;
  }, []);

  const rankedClusters = useMemo(() => {
    return [...MUMBAI_PINCODE_CLUSTERS].sort(
      (a, b) => getMetricValue(b, metric) - getMetricValue(a, metric),
    );
  }, [metric]);

  const activeRecord = useMemo(() => {
    const explicit = MUMBAI_PINCODE_CLUSTERS.find((p) => p.pincode === selectedPincode);
    if (explicit && matchingPincodes.has(explicit.pincode)) {
      return explicit;
    }
    const firstMatched = rankedClusters.find((p) => matchingPincodes.has(p.pincode));
    return firstMatched ?? explicit ?? MUMBAI_PINCODE_CLUSTERS[0];
  }, [selectedPincode, matchingPincodes, rankedClusters]);

  const networkStats = useMemo(() => {
    const scoped = MUMBAI_PINCODE_CLUSTERS.filter((p) => matchingPincodes.has(p.pincode));
    const pool = scoped.length > 0 ? scoped : MUMBAI_PINCODE_CLUSTERS;
    const weightedEncounters = pool.reduce((sum, p) => sum + p.encounters24m, 0);
    const avgReadmit =
      pool.reduce((sum, p) => sum + p.readmissionRatePct * p.encounters24m, 0) /
      Math.max(1, weightedEncounters);
    const hotspotCount = pool.filter((p) => p.clusterTier === 'Hotspot Cluster').length;
    const topPin = [...pool].sort((a, b) => b.readmissionRatePct - a.readmissionRatePct)[0];
    return {
      visibleCount: scoped.length,
      avgReadmitPct: avgReadmit,
      hotspotCount,
      topPin,
    };
  }, [matchingPincodes]);

  const legendItems =
    metric === 'readmission'
      ? [
          { cls: 'bg-teal-50 border-teal-200', label: '< 13.8% Low' },
          { cls: 'bg-sky-50 border-sky-200', label: '13.8–15.9% Moderate' },
          { cls: 'bg-amber-100 border-amber-300', label: '16.0–18.4% Elevated' },
          { cls: 'bg-red-100 border-red-300', label: '>= 18.5% Hotspot' },
        ]
      : metric === 'highRisk'
        ? [
            { cls: 'bg-teal-50 border-teal-200', label: '< 14.5% Low' },
            { cls: 'bg-sky-50 border-sky-200', label: '14.5–17.9% Moderate' },
            { cls: 'bg-amber-100 border-amber-300', label: '18.0–21.9% Elevated' },
            { cls: 'bg-red-100 border-red-300', label: '>= 22.0% Hotspot' },
          ]
        : [
            { cls: 'bg-teal-50 border-teal-200', label: '< 18m Fast Access' },
            { cls: 'bg-sky-50 border-sky-200', label: '18–24m Moderate' },
            { cls: 'bg-amber-100 border-amber-300', label: '25–34m Delayed' },
            { cls: 'bg-red-100 border-red-300', label: '>= 35m High Friction' },
          ];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <MapPin className="w-3.5 h-3.5" />
            <span>Mumbai Postal Code Spatial Clustering Heat Map</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Regional 30-Day Readmission Clustering Across 20 Mumbai PIN Codes
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Identify geographic hotspot corridors linking transit friction and condition burden to unplanned bounce-backs; syncs with the hospital filter above.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex gap-1 bg-slate-100 p-1 rounded-lg"
            role="group"
            aria-label="Select heat map metric"
          >
            {(
              [
                ['readmission', 'Readmit Rate'],
                ['highRisk', 'High-Risk %'],
                ['transit', 'Transit Delay'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  metric === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className="flex gap-1 bg-slate-100 p-1 rounded-lg"
            role="group"
            aria-label="Toggle map layout"
          >
            <button
              type="button"
              onClick={() => setLayout('corridor')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                layout === 'corridor'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Corridor Grid
            </button>
            <button
              type="button"
              onClick={() => setLayout('catchment')}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                layout === 'catchment'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              By Hospital Hub
            </button>
          </div>
        </div>
      </div>

      {/* Filter & Legend Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 py-3 border-b border-slate-100 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
          <span className="font-medium text-slate-700">Intensity:</span>
          {legendItems.map((item) => (
            <span key={item.label} className="inline-flex items-center gap-1.5">
              <span className={`w-3 h-3 rounded-xs border ${item.cls}`} aria-hidden="true" />
              <span>{item.label}</span>
            </span>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter PIN (e.g. 400017) or area..."
              aria-label="Search Mumbai postal codes"
              className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear PIN search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setHotspotsOnly((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
              hotspotsOnly
                ? 'bg-red-50 border-red-300 text-red-800'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            {hotspotsOnly ? 'Showing Elevated & Hotspots' : 'Hotspots Only'}
          </button>
        </div>
      </div>

      {/* Main Split: Heat Map Grid (Left) + Postal Cluster Drilldown (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-start">
        <div className="lg:col-span-7 overflow-x-auto">
          {layout === 'corridor' ? (
            <div className="min-w-[600px]">
              <div className="grid grid-cols-[128px_repeat(5,minmax(0,1fr))] gap-2 mb-2 text-[11px] font-medium text-slate-500">
                <div className="px-1">North &rarr; South Belt</div>
                {COL_LABELS.map((colLabel) => (
                  <div key={colLabel} className="text-center truncate px-1">
                    {colLabel}
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {ROW_BAND_LABELS.map((bandLabel, rowIdx) => (
                  <div
                    key={bandLabel}
                    className="grid grid-cols-[128px_repeat(5,minmax(0,1fr))] gap-2 items-stretch"
                  >
                    <div className="flex items-center pr-2 text-[11px] font-medium text-slate-700">
                      {bandLabel}
                    </div>

                    {COL_LABELS.map((_, colIdx) => {
                      const key = `${rowIdx}-${colIdx}`;
                      const record = cellLookup.get(key);

                      if (!record) {
                        return (
                          <div
                            key={key}
                            className="border border-dashed border-slate-200 rounded-lg p-2 bg-slate-50/70 flex items-center justify-center text-center text-[10px] text-slate-400"
                          >
                            {LANDMARK_EMPTY_CELLS[key] ?? 'Waterfront'}
                          </div>
                        );
                      }

                      const isActiveMatch = matchingPincodes.has(record.pincode);
                      const isSelected = activeRecord.pincode === record.pincode;
                      const cellStyle = getIntensityClasses(record, metric, isSelected);

                      return (
                        <button
                          key={record.pincode}
                          type="button"
                          onClick={() => setSelectedPincode(record.pincode)}
                          className={`text-left border rounded-lg p-2 transition-all ${cellStyle} ${
                            isActiveMatch ? 'opacity-100' : 'opacity-30 hover:opacity-75'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-1">
                            <span className="font-mono tabular-nums text-[11px] font-bold">
                              {record.pincode}
                            </span>
                            <span className="font-mono tabular-nums text-xs font-bold">
                              {formatMetricValue(record, metric)}
                            </span>
                          </div>
                          <div className="mt-1 text-[11px] font-medium truncate">
                            {record.locality}
                          </div>
                          <div className="mt-0.5 text-[10px] opacity-80 truncate">
                            {record.hospitalBranch}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3 min-w-[560px]">
              {BRANCH_ORDER.map((branch) => {
                const branchPins = MUMBAI_PINCODE_CLUSTERS.filter(
                  (p) => p.hospitalBranch === branch,
                ).sort((a, b) => getMetricValue(b, metric) - getMetricValue(a, metric));
                const isBranchSelected =
                  selectedBranch === 'All Hospitals' || selectedBranch === branch;

                return (
                  <div
                    key={branch}
                    className={`border border-slate-200 rounded-lg p-3 transition-opacity ${
                      isBranchSelected ? 'opacity-100' : 'opacity-45'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-100">
                      <button
                        type="button"
                        onClick={() =>
                          onSelectBranch(selectedBranch === branch ? 'All Hospitals' : branch)
                        }
                        className="text-xs font-semibold text-slate-900 hover:text-teal-800 transition-colors"
                      >
                        {branch} Catchment ({branchPins.length} PINs)
                      </button>
                      <span className="text-[11px] font-mono tabular-nums text-slate-500">
                        Peak:{' '}
                        {formatMetricValue(branchPins[0], metric)} ({branchPins[0].pincode})
                      </span>
                    </div>

                    <div className="grid grid-cols-5 gap-2">
                      {branchPins.map((record) => {
                        const isActiveMatch = matchingPincodes.has(record.pincode);
                        const isSelected = activeRecord.pincode === record.pincode;
                        const cellStyle = getIntensityClasses(record, metric, isSelected);
                        return (
                          <button
                            key={record.pincode}
                            type="button"
                            onClick={() => setSelectedPincode(record.pincode)}
                            className={`text-left border rounded-md p-2 transition-all ${cellStyle} ${
                              isActiveMatch ? 'opacity-100' : 'opacity-30 hover:opacity-75'
                            }`}
                          >
                            <div className="font-mono tabular-nums text-[11px] font-bold">
                              {record.pincode}
                            </div>
                            <div className="mt-0.5 font-mono tabular-nums text-xs font-bold">
                              {formatMetricValue(record, metric)}
                            </div>
                            <div className="mt-0.5 text-[10px] truncate">{record.locality}</div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Drilldown Inspector */}
        <div className="lg:col-span-5 bg-slate-50/70 border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
            <div>
              <div className="text-xs font-mono tabular-nums font-semibold text-teal-800">
                PIN {activeRecord.pincode} · {activeRecord.zoneBand}
              </div>
              <h3 className="text-base font-semibold text-slate-900 mt-0.5">
                {activeRecord.locality}
              </h3>
              <div className="text-xs text-slate-600 mt-0.5">
                {activeRecord.hospitalBranch} ·{' '}
                <span
                  className={
                    activeRecord.clusterTier === 'Hotspot Cluster'
                      ? 'font-semibold text-red-700'
                      : activeRecord.clusterTier === 'Elevated Cluster'
                        ? 'font-semibold text-amber-700'
                        : 'font-medium text-teal-800'
                  }
                >
                  {activeRecord.clusterTier}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onSelectBranch(activeRecord.hospitalBranch)}
              className="px-2.5 py-1.5 text-xs font-medium bg-white border border-slate-200 rounded-md text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
            >
              Scope {activeRecord.hospitalBranch}
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500 text-[11px]">30-Day Readmission Rate</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                {activeRecord.readmissionRatePct.toFixed(1)}%
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                vs 14.6% network baseline
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500 text-[11px]">High-Risk Share (p &ge; 55%)</div>
              <div className="mt-1 text-lg font-semibold font-mono tabular-nums text-slate-900">
                {activeRecord.highRiskSharePct.toFixed(1)}%
              </div>
              <div className="text-[11px] font-mono tabular-nums text-slate-500">
                {activeRecord.encounters24m.toLocaleString('en-IN')} encounters (24m)
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500 text-[11px]">Median Transit Friction</div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                {activeRecord.avgTransitMinutes} min
              </div>
              <div className="text-[11px] text-slate-500">To catchment OPD / ED</div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3">
              <div className="text-slate-500 text-[11px]">OOF Pincode Risk Delta</div>
              <div
                className={`mt-1 text-base font-semibold font-mono tabular-nums ${
                  activeRecord.oofPincodeDeltaPct >= 2
                    ? 'text-red-700'
                    : activeRecord.oofPincodeDeltaPct <= 0
                      ? 'text-teal-800'
                      : 'text-amber-700'
                }`}
              >
                {activeRecord.oofPincodeDeltaPct >= 0 ? '+' : ''}
                {activeRecord.oofPincodeDeltaPct.toFixed(1)}% pts
              </div>
              <div className="text-[11px] text-slate-500">ward_pincode_oof_te signal</div>
            </div>
          </div>

          <div className="text-xs space-y-1.5 pt-1">
            <div>
              <span className="font-semibold text-slate-800">Dominant Syndrome: </span>
              <span className="text-slate-700">{activeRecord.dominantCondition}</span>
            </div>
            <div>
              <span className="font-semibold text-slate-800">Targeted Outreach Dispatch: </span>
              <span className="text-teal-900">{activeRecord.recommendedAction}</span>
            </div>
          </div>

          {/* Top Cluster Quick-Jump List */}
          <div className="pt-3 border-t border-slate-200">
            <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
              <span className="font-semibold text-slate-700">
                Highest-Clustering PINs ({networkStats.visibleCount} matching)
              </span>
              <span className="font-mono tabular-nums">
                Mean {networkStats.avgReadmitPct.toFixed(1)}% · {networkStats.hotspotCount} hotspots
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {rankedClusters.slice(0, 4).map((pin) => (
                <button
                  key={pin.pincode}
                  type="button"
                  onClick={() => setSelectedPincode(pin.pincode)}
                  className={`flex items-center justify-between px-2.5 py-1.5 rounded-md border text-xs transition-colors ${
                    activeRecord.pincode === pin.pincode
                      ? 'border-teal-700 bg-white text-slate-900 font-semibold'
                      : 'border-slate-200 bg-white/70 text-slate-700 hover:bg-white'
                  }`}
                >
                  <span className="truncate pr-2">
                    <span className="font-mono tabular-nums">{pin.pincode}</span> {pin.locality}
                  </span>
                  <span className="font-mono tabular-nums text-red-700 font-semibold shrink-0">
                    {formatMetricValue(pin, metric)}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
