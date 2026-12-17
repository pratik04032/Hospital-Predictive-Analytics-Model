import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RISK_SCORE_DISTRIBUTION, type RiskHistogramBin } from '../data/analyticsData';
import type { HospitalBranch } from '../lib/firebase';

type HospitalFilter = 'All Hospitals' | HospitalBranch;
type LayoutMode = 'stacked' | 'grouped';
export type CohortTierFilter = 'All' | 'Low' | 'Moderate' | 'High';
type InternalBinTier = 'All' | 'Low' | 'Elevated' | 'High';

const HOSPITAL_SERIES: {
  key: 'bandraWest' | 'andheriEast' | 'dadarCentral' | 'thaneHub';
  label: HospitalBranch;
  color: string;
}[] = [
  { key: 'bandraWest', label: 'Bandra West', color: '#0F766E' },
  { key: 'andheriEast', label: 'Andheri East', color: '#14B8A6' },
  { key: 'dadarCentral', label: 'Dadar Central', color: '#475569' },
  { key: 'thaneHub', label: 'Thane Hub', color: '#D97706' },
];

const TIER_COLORS: Record<'Low' | 'Elevated' | 'High', string> = {
  Low: '#0F766E',
  Elevated: '#D97706',
  High: '#DC2626',
};

interface TooltipPayloadEntry {
  dataKey?: string;
  name?: string;
  value?: number;
  color?: string;
  payload?: RiskHistogramBin & { selectedCount?: number };
}

function HistogramTooltip({
  active,
  payload,
  label,
  hospitalFilter,
  totalForScope,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
  label?: string;
  hospitalFilter: HospitalFilter;
  totalForScope: number;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const binRow = payload[0]?.payload;
  if (!binRow) return null;

  const binTotal =
    hospitalFilter === 'All Hospitals' ? binRow.total : (binRow.selectedCount ?? 0);
  const sharePct = totalForScope > 0 ? (binTotal / totalForScope) * 100 : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 shadow-sm text-xs min-w-[210px]">
      <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100">
        <span className="font-semibold text-slate-900 font-mono">{label} Risk Score</span>
        <span
          className={`font-medium ${
            binRow.riskTier === 'High'
              ? 'text-red-700'
              : binRow.riskTier === 'Elevated'
                ? 'text-amber-700'
                : 'text-teal-800'
          }`}
        >
          {binRow.riskTier === 'Elevated' ? 'Moderate' : binRow.riskTier} Tier
        </span>
      </div>
      <div className="space-y-1">
        {payload.map((entry) => (
          <div key={String(entry.dataKey)} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="inline-block w-2 h-2 rounded-xs shrink-0"
                style={{ backgroundColor: entry.color || '#0F766E' }}
              />
              {entry.name}
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-900">
              {Number(entry.value ?? 0).toLocaleString('en-IN')}
            </span>
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-4 pt-1.5 mt-1.5 border-t border-slate-100 text-slate-500">
        <span>Bin Share</span>
        <span className="font-mono tabular-nums font-semibold text-slate-900">
          {binTotal.toLocaleString('en-IN')} ({sharePct.toFixed(1)}%)
        </span>
      </div>
    </div>
  );
}

interface RiskDistributionHistogramProps {
  tierFilter?: CohortTierFilter;
  onTierFilterChange?: (tier: CohortTierFilter) => void;
  hospitalFilter?: HospitalFilter;
  onHospitalFilterChange?: (branch: HospitalFilter) => void;
}

export function RiskDistributionHistogram({
  tierFilter: controlledTier,
  onTierFilterChange,
  hospitalFilter: controlledHospital,
  onHospitalFilterChange,
}: RiskDistributionHistogramProps = {}) {
  const [localHospital, setLocalHospital] = useState<HospitalFilter>('All Hospitals');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('stacked');
  const [localTier, setLocalTier] = useState<CohortTierFilter>('All');

  const hospitalFilter = controlledHospital ?? localHospital;
  const setHospitalFilter = (next: HospitalFilter) => {
    if (onHospitalFilterChange) onHospitalFilterChange(next);
    else setLocalHospital(next);
  };

  const activeTier = controlledTier ?? localTier;
  const setActiveTier = (next: CohortTierFilter) => {
    if (onTierFilterChange) onTierFilterChange(next);
    else setLocalTier(next);
  };

  const mappedBinTier: InternalBinTier = activeTier === 'Moderate' ? 'Elevated' : activeTier;

  const selectedKey = useMemo(() => {
    const match = HOSPITAL_SERIES.find((h) => h.label === hospitalFilter);
    return match?.key ?? null;
  }, [hospitalFilter]);

  const chartData = useMemo(() => {
    return RISK_SCORE_DISTRIBUTION.filter(
      (row) => mappedBinTier === 'All' || row.riskTier === mappedBinTier,
    ).map((row) => ({
      ...row,
      selectedCount: selectedKey ? row[selectedKey] : row.total,
    }));
  }, [selectedKey, mappedBinTier]);

  const tierSummary = useMemo(() => {
    const totals = { low: 0, elevated: 0, high: 0, all: 0 };
    for (const row of RISK_SCORE_DISTRIBUTION) {
      const val = selectedKey ? row[selectedKey] : row.total;
      totals.all += val;
      if (row.riskTier === 'Low') totals.low += val;
      else if (row.riskTier === 'Elevated') totals.elevated += val;
      else totals.high += val;
    }
    return totals;
  }, [selectedKey]);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Predicted Readmission Risk Score Distribution Across Mumbai Hospitals
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Calibrated T-24h score histogram across {tierSummary.all.toLocaleString('en-IN')} canonical encounters · Risk tiers segmented at 30% and 50% decile gates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
            {(['All Hospitals', 'Bandra West', 'Andheri East', 'Dadar Central', 'Thane Hub'] as const).map(
              (branch) => (
                <button
                  key={branch}
                  type="button"
                  onClick={() => setHospitalFilter(branch)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    hospitalFilter === branch
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {branch === 'All Hospitals' ? 'All 4 Hospitals' : branch}
                </button>
              ),
            )}
          </div>

          {hospitalFilter === 'All Hospitals' && (
            <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
              {(
                [
                  ['stacked', 'Stacked'],
                  ['grouped', 'Grouped'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setLayoutMode(mode)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    layoutMode === mode
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Interactive Tier Summary & Filter Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-4 border-b border-slate-100">
        <button
          type="button"
          onClick={() => setActiveTier('All')}
          className={`text-left px-3 py-2 rounded-lg border transition-colors ${
            activeTier === 'All'
              ? 'border-slate-900 bg-slate-50'
              : 'border-slate-200 hover:bg-slate-50/70'
          }`}
        >
          <div className="text-[11px] text-slate-500">All Risk Bins</div>
          <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {tierSummary.all.toLocaleString('en-IN')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTier(activeTier === 'Low' ? 'All' : 'Low')}
          className={`text-left px-3 py-2 rounded-lg border transition-colors ${
            activeTier === 'Low'
              ? 'border-teal-700 bg-teal-50/40'
              : 'border-slate-200 hover:bg-slate-50/70'
          }`}
        >
          <div className="text-[11px] text-teal-800 font-medium">Low Tier (0–30%)</div>
          <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {tierSummary.low.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({((tierSummary.low / Math.max(1, tierSummary.all)) * 100).toFixed(1)}%)
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTier(activeTier === 'Moderate' ? 'All' : 'Moderate')}
          className={`text-left px-3 py-2 rounded-lg border transition-colors ${
            activeTier === 'Moderate'
              ? 'border-amber-600 bg-amber-50/40'
              : 'border-slate-200 hover:bg-slate-50/70'
          }`}
        >
          <div className="text-[11px] text-amber-700 font-medium">Moderate Tier (30–50%)</div>
          <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {tierSummary.elevated.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({((tierSummary.elevated / Math.max(1, tierSummary.all)) * 100).toFixed(1)}%)
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTier(activeTier === 'High' ? 'All' : 'High')}
          className={`text-left px-3 py-2 rounded-lg border transition-colors ${
            activeTier === 'High'
              ? 'border-red-600 bg-red-50/40'
              : 'border-slate-200 hover:bg-slate-50/70'
          }`}
        >
          <div className="text-[11px] text-red-700 font-medium">High Tier (50–100%)</div>
          <div className="text-sm font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {tierSummary.high.toLocaleString('en-IN')}{' '}
            <span className="text-xs font-normal text-slate-500">
              ({((tierSummary.high / Math.max(1, tierSummary.all)) * 100).toFixed(1)}%)
            </span>
          </div>
        </button>
      </div>

      {/* Recharts Histogram */}
      <div className="pt-5">
        <div className="w-full h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={{ top: 18, right: 16, left: 4, bottom: 8 }}
              barCategoryGap={layoutMode === 'grouped' && hospitalFilter === 'All Hospitals' ? '16%' : '10%'}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
              <XAxis
                dataKey="bin"
                tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={{ stroke: '#CBD5E1' }}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(val: number) =>
                  val >= 1000 ? `${(val / 1000).toFixed(0)}k` : String(val)
                }
                tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                width={44}
              />
              <Tooltip
                cursor={{ fill: 'rgba(15, 118, 110, 0.06)' }}
                content={
                  <HistogramTooltip
                    hospitalFilter={hospitalFilter}
                    totalForScope={tierSummary.all}
                  />
                }
              />
              {activeTier === 'All' && (
                <ReferenceLine
                  x="30–40%"
                  stroke="#D97706"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Follow-Up Gate (p>=0.34)',
                    position: 'top',
                    fill: '#B45309',
                    fontSize: 10,
                  }}
                />
              )}
              {activeTier === 'All' && (
                <ReferenceLine
                  x="50–60%"
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Bed Reserve (p>=0.55)',
                    position: 'top',
                    fill: '#B91C1C',
                    fontSize: 10,
                  }}
                />
              )}

              {hospitalFilter === 'All Hospitals' ? (
                HOSPITAL_SERIES.map((series) => (
                  <Bar
                    key={series.key}
                    dataKey={series.key}
                    name={series.label}
                    stackId={layoutMode === 'stacked' ? 'hospitals' : undefined}
                    fill={series.color}
                    radius={layoutMode === 'grouped' ? [3, 3, 0, 0] : [0, 0, 0, 0]}
                  />
                ))
              ) : (
                <Bar
                  dataKey="selectedCount"
                  name={hospitalFilter}
                  radius={[4, 4, 0, 0]}
                >
                  {chartData.map((entry) => (
                    <Cell key={entry.bin} fill={TIER_COLORS[entry.riskTier]} />
                  ))}
                </Bar>
              )}
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-2 border-t border-slate-100 text-xs text-slate-600">
          {hospitalFilter === 'All Hospitals' ? (
            <div className="flex flex-wrap items-center gap-4">
              {HOSPITAL_SERIES.map((s) => (
                <span key={s.key} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-xs"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                </span>
              ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-xs bg-teal-700" />
                Low Tier (0–30%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-xs bg-amber-600" />
                Moderate Tier (30–50%)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-xs bg-red-600" />
                High Tier (50–100%)
              </span>
            </div>
          )}
          <span className="text-[11px] text-slate-500">
            Click a tier card above to isolate Low, Moderate, or High risk tail bins
          </span>
        </div>
      </div>
    </section>
  );
}
