import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import {
  LOS_READMISSION_SCATTER,
  type LosReadmissionPoint,
} from '../data/analyticsData';
import type { AlertPreference, HospitalBranch } from '../lib/firebase';
import type { CohortTierFilter } from './RiskDistributionHistogram';

type HospitalFilter = 'All Hospitals' | HospitalBranch;
type LosBracket = 'All' | 'Short' | 'Standard' | 'Extended';

const HOSPITAL_SERIES: { label: HospitalBranch; color: string }[] = [
  { label: 'Bandra West', color: '#0F766E' },
  { label: 'Andheri East', color: '#14B8A6' },
  { label: 'Dadar Central', color: '#475569' },
  { label: 'Thane Hub', color: '#D97706' },
];

const BRACKETS: { id: LosBracket; label: string; rangeLabel: string }[] = [
  { id: 'All', label: 'All Stays', rangeLabel: '0–15d' },
  { id: 'Short', label: 'Short Stay', rangeLabel: '< 3.0d' },
  { id: 'Standard', label: 'Standard', rangeLabel: '3.0–5.9d' },
  { id: 'Extended', label: 'Extended', rangeLabel: '6.0+d' },
];

function getBracket(losDays: number): Exclude<LosBracket, 'All'> {
  if (losDays < 3) return 'Short';
  if (losDays < 6) return 'Standard';
  return 'Extended';
}

function computeWeightedCorrelation(points: LosReadmissionPoint[]): number {
  if (points.length < 2) return 0;
  let sumW = 0;
  let sumWX = 0;
  let sumWY = 0;
  for (const p of points) {
    sumW += p.encounterCount;
    sumWX += p.encounterCount * p.losDays;
    sumWY += p.encounterCount * p.readmissionProbPct;
  }
  if (sumW === 0) return 0;
  const meanX = sumWX / sumW;
  const meanY = sumWY / sumW;

  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (const p of points) {
    const dx = p.losDays - meanX;
    const dy = p.readmissionProbPct - meanY;
    cov += p.encounterCount * dx * dy;
    varX += p.encounterCount * dx * dx;
    varY += p.encounterCount * dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  return denom > 0 ? cov / denom : 0;
}

interface ScatterTooltipProps {
  active?: boolean;
  payload?: { payload?: LosReadmissionPoint }[];
}

function ScatterTooltip({ active, payload }: ScatterTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0]?.payload;
  if (!point) return null;

  const tierClass =
    point.riskTier === 'High'
      ? 'text-red-700'
      : point.riskTier === 'Moderate'
        ? 'text-amber-700'
        : 'text-teal-800';

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3.5 py-2.5 shadow-sm text-xs max-w-[260px]">
      <div className="flex items-center justify-between gap-3 pb-1.5 mb-1.5 border-b border-slate-100">
        <span className="font-semibold text-slate-900">{point.hospitalBranch}</span>
        <span className={`font-medium ${tierClass}`}>{point.riskTier} Risk</span>
      </div>
      <div className="text-slate-700 font-medium mb-2 leading-snug">
        {point.clinicalProfile}
      </div>
      <div className="space-y-1 text-slate-600">
        <div className="flex justify-between gap-4">
          <span>Length of Stay</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {point.losDays.toFixed(1)} days
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>30-Day Readmit Risk</span>
          <span className={`font-mono tabular-nums font-semibold ${tierClass}`}>
            {point.readmissionProbPct.toFixed(1)}%
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span>ICU Share of Stay</span>
          <span className="font-mono tabular-nums text-slate-900">{point.icuSharePct}%</span>
        </div>
        <div className="flex justify-between gap-4 pt-1 mt-1 border-t border-slate-100 text-slate-500">
          <span>Stratum Encounters</span>
          <span className="font-mono tabular-nums font-medium text-slate-900">
            {point.encounterCount.toLocaleString('en-IN')}
          </span>
        </div>
      </div>
    </div>
  );
}

interface LosRiskScatterPlotProps {
  tierFilter?: CohortTierFilter;
  hospitalFilter?: HospitalFilter;
  onHospitalFilterChange?: (branch: HospitalFilter) => void;
  alertPreference?: AlertPreference;
}

export function LosRiskScatterPlot({
  tierFilter = 'All',
  hospitalFilter: controlledHospital,
  onHospitalFilterChange,
  alertPreference,
}: LosRiskScatterPlotProps) {
  const [localHospital, setLocalHospital] = useState<HospitalFilter>('All Hospitals');
  const [losBracket, setLosBracket] = useState<LosBracket>('All');

  const hospitalFilter = controlledHospital ?? localHospital;
  const setHospitalFilter = (next: HospitalFilter) => {
    if (onHospitalFilterChange) onHospitalFilterChange(next);
    else setLocalHospital(next);
  };

  const hospitalScopedPoints = useMemo(() => {
    return LOS_READMISSION_SCATTER.filter((p) => {
      const matchesHospital =
        hospitalFilter === 'All Hospitals' || p.hospitalBranch === hospitalFilter;
      const matchesTier = tierFilter === 'All' || p.riskTier === tierFilter;
      return matchesHospital && matchesTier;
    });
  }, [hospitalFilter, tierFilter]);

  const filteredPoints = useMemo(() => {
    if (losBracket === 'All') return hospitalScopedPoints;
    return hospitalScopedPoints.filter((p) => getBracket(p.losDays) === losBracket);
  }, [hospitalScopedPoints, losBracket]);

  const correlationR = useMemo(
    () => computeWeightedCorrelation(filteredPoints),
    [filteredPoints],
  );

  const crossTabRows = useMemo(() => {
    return (['Short', 'Standard', 'Extended'] as const).map((bracket) => {
      const subset = hospitalScopedPoints.filter((p) => getBracket(p.losDays) === bracket);
      let total = 0;
      let weightedRisk = 0;
      let lowCount = 0;
      let modCount = 0;
      let highCount = 0;
      for (const p of subset) {
        total += p.encounterCount;
        weightedRisk += p.encounterCount * p.readmissionProbPct;
        if (p.riskTier === 'Low') lowCount += p.encounterCount;
        else if (p.riskTier === 'Moderate') modCount += p.encounterCount;
        else highCount += p.encounterCount;
      }
      return {
        bracket,
        label: bracket === 'Short' ? '< 3d' : bracket === 'Standard' ? '3–5.9d' : '6.0+d',
        total,
        avgRiskPct: total > 0 ? weightedRisk / total : 0,
        lowSharePct: total > 0 ? (lowCount / total) * 100 : 0,
        modSharePct: total > 0 ? (modCount / total) * 100 : 0,
        highSharePct: total > 0 ? (highCount / total) * 100 : 0,
      };
    });
  }, [hospitalScopedPoints]);

  const alertGatePct = alertPreference?.alertsEnabled
    ? Math.round(alertPreference.highRiskThreshold * 100)
    : 55;

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Length of Stay vs. 30-Day Readmission Risk Cross-Tabulation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Correlating inpatient stay duration against calibrated T-24h risk across Mumbai branches · Weighted Pearson r ={' '}
            <span className="font-mono tabular-nums font-semibold text-slate-800">
              {correlationR >= 0 ? '+' : ''}
              {correlationR.toFixed(2)}
            </span>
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
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5 items-start">
        {/* Scatter Chart */}
        <div className="lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
              {BRACKETS.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setLosBracket(b.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    losBracket === b.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {b.label} <span className="font-mono text-slate-400">({b.rangeLabel})</span>
                </button>
              ))}
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-500">
              {filteredPoints.length} clinical strata plotted
            </span>
          </div>

          <div className="w-full h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 18, right: 20, bottom: 20, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  dataKey="losDays"
                  name="Length of Stay"
                  domain={[0, 15]}
                  ticks={[0, 3, 6, 9, 12, 15]}
                  tickFormatter={(v: number) => `${v}d`}
                  tick={{ fill: '#475569', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                  tickLine={false}
                  label={{
                    value: 'Inpatient Length of Stay (Days)',
                    position: 'insideBottom',
                    offset: -10,
                    fill: '#64748B',
                    fontSize: 11,
                  }}
                />
                <YAxis
                  type="number"
                  dataKey="readmissionProbPct"
                  name="30-Day Readmission Risk"
                  domain={[0, 90]}
                  ticks={[0, 20, 40, 60, 80]}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fill: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' }}
                  axisLine={false}
                  tickLine={false}
                  width={44}
                />
                <ZAxis type="number" dataKey="encounterCount" range={[55, 220]} name="Encounters" />
                <Tooltip
                  cursor={{ strokeDasharray: '3 3', stroke: '#94A3B8' }}
                  content={<ScatterTooltip />}
                />
                <ReferenceLine
                  x={4.2}
                  stroke="#94A3B8"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Median LOS 4.2d',
                    position: 'top',
                    fill: '#64748B',
                    fontSize: 10,
                  }}
                />
                <ReferenceLine
                  y={34}
                  stroke="#D97706"
                  strokeDasharray="4 4"
                  label={{
                    value: 'Follow-Up 34%',
                    position: 'insideTopRight',
                    fill: '#B45309',
                    fontSize: 10,
                  }}
                />
                <ReferenceLine
                  y={alertGatePct}
                  stroke="#DC2626"
                  strokeDasharray="4 4"
                  label={{
                    value: `Alert Gate ${alertGatePct}%`,
                    position: 'insideTopRight',
                    fill: '#B91C1C',
                    fontSize: 10,
                  }}
                />

                {HOSPITAL_SERIES.filter(
                  (series) =>
                    hospitalFilter === 'All Hospitals' || hospitalFilter === series.label,
                ).map((series) => (
                  <Scatter
                    key={series.label}
                    name={series.label}
                    data={filteredPoints.filter((p) => p.hospitalBranch === series.label)}
                    fill={series.color}
                    fillOpacity={0.82}
                    stroke="#FFFFFF"
                    strokeWidth={1}
                  />
                ))}
              </ScatterChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 mt-1 border-t border-slate-100 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-4">
              {HOSPITAL_SERIES.map((s) => (
                <span key={s.label} className="inline-flex items-center gap-1.5">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full"
                    style={{ backgroundColor: s.color }}
                  />
                  {s.label}
                </span>
              ))}
            </div>
            <span className="text-[11px] text-slate-500">
              Point size scales with stratum encounter count · Hover any cluster for clinical profile
            </span>
          </div>
        </div>

        {/* Cross-Tabulation Matrix */}
        <div className="lg:col-span-4 lg:border-l lg:border-slate-200 lg:pl-6 space-y-4">
          <div>
            <h3 className="text-xs font-semibold text-slate-900">
              Stay Duration &times; Risk Tier Cross-Tabulation
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Click a stay bracket row to isolate clusters on the scatter plot.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] text-slate-500">
                  <th className="py-2 pr-2 font-medium">LOS</th>
                  <th className="py-2 pr-2 font-medium text-right">Avg Risk</th>
                  <th className="py-2 pr-2 font-medium text-right">Low</th>
                  <th className="py-2 pr-2 font-medium text-right">Mod</th>
                  <th className="py-2 font-medium text-right">High</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {crossTabRows.map((row) => {
                  const isSelected = losBracket === row.bracket;
                  return (
                    <tr
                      key={row.bracket}
                      onClick={() => setLosBracket(isSelected ? 'All' : row.bracket)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/60' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-2.5 pr-2 font-medium text-slate-900 whitespace-nowrap">
                        <div>{row.bracket}</div>
                        <div className="text-[10px] font-mono text-slate-500">{row.label}</div>
                      </td>
                      <td className="py-2.5 pr-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.total > 0 ? `${row.avgRiskPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-teal-800">
                        {row.total > 0 ? `${row.lowSharePct.toFixed(0)}%` : '—'}
                      </td>
                      <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-amber-700">
                        {row.total > 0 ? `${row.modSharePct.toFixed(0)}%` : '—'}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-red-700">
                        {row.total > 0 ? `${row.highSharePct.toFixed(0)}%` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600 leading-relaxed">
            <div className="font-medium text-slate-900">Bimodal Discharge Risk Pattern</div>
            <p>
              Extended stays (&ge; 6d) show the highest readmission concentration due to ICU step-down and cardiorenal complexity, while premature short stays (&lt; 3d) in COPD, AFib, and rapid DKA stabilization produce secondary moderate-risk spikes.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
