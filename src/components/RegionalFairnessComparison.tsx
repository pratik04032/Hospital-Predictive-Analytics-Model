import { useMemo, useState } from 'react';
import { ArrowUpDown, Scale } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  REGIONAL_CALIBRATION_CURVES,
  REGIONAL_HOSPITAL_PERFORMANCE,
  type RegionalCalibrationBin,
  type RegionalHospitalPerformance,
} from '../data/analyticsData';
import type { HospitalBranch } from '../lib/firebase';

type SortKey = 'default' | 'fnr' | 'fpr' | 'auc' | 'ece';
type CalibrationMode = 'post' | 'pre';

interface RegionalFairnessComparisonProps {
  selectedBranch: 'All Hospitals' | HospitalBranch;
  onSelectBranch: (branch: 'All Hospitals' | HospitalBranch) => void;
}

const HOSPITAL_SERIES_META: {
  branch: HospitalBranch;
  color: string;
  swatchClass: string;
  postKey: keyof RegionalCalibrationBin;
  preKey: keyof RegionalCalibrationBin;
}[] = [
  {
    branch: 'Bandra West',
    color: '#0f766e',
    swatchClass: 'bg-teal-700',
    postKey: 'bandraPostPct',
    preKey: 'bandraPrePct',
  },
  {
    branch: 'Andheri East',
    color: '#0284c7',
    swatchClass: 'bg-sky-600',
    postKey: 'andheriPostPct',
    preKey: 'andheriPrePct',
  },
  {
    branch: 'Dadar Central',
    color: '#7c3aed',
    swatchClass: 'bg-violet-600',
    postKey: 'dadarPostPct',
    preKey: 'dadarPrePct',
  },
  {
    branch: 'Thane Hub',
    color: '#d97706',
    swatchClass: 'bg-amber-600',
    postKey: 'thanePostPct',
    preKey: 'thanePrePct',
  },
];

interface CalibrationTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    dataKey?: string;
  }>;
  label?: number;
  mode: CalibrationMode;
}

function CalibrationTooltip({ active, payload, label, mode }: CalibrationTooltipProps) {
  if (!active || !payload || payload.length === 0 || label === undefined) {
    return null;
  }

  const hospitalEntries = payload.filter((item) => item.dataKey !== 'idealPct');

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2.5 shadow-sm text-xs">
      <div className="font-semibold text-slate-900 pb-1 mb-1.5 border-b border-slate-100">
        Predicted Risk Bin: <span className="font-mono tabular-nums">{label}%</span>
      </div>
      <div className="text-[11px] text-slate-500 mb-1.5">
        {mode === 'post'
          ? 'Observed 30d rate after isotonic calibration'
          : 'Observed 30d rate before isotonic calibration'}
      </div>
      <div className="space-y-1">
        {hospitalEntries.map((entry) => {
          const observed = Number(entry.value ?? 0);
          const delta = observed - label;
          return (
            <div key={entry.dataKey} className="flex items-center justify-between gap-4">
              <span className="text-slate-700 font-medium">{entry.name}</span>
              <span className="font-mono tabular-nums text-slate-900">
                {observed.toFixed(1)}%{' '}
                <span
                  className={
                    Math.abs(delta) <= 1.0 ? 'text-teal-800' : 'text-amber-700'
                  }
                >
                  ({delta >= 0 ? '+' : ''}
                  {delta.toFixed(1)}pp)
                </span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RegionalFairnessComparison({
  selectedBranch,
  onSelectBranch,
}: RegionalFairnessComparisonProps) {
  const [calibrationMode, setCalibrationMode] = useState<CalibrationMode>('post');
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [hoveredBranch, setHoveredBranch] = useState<HospitalBranch | null>(null);

  const sortedRows = useMemo(() => {
    const list: RegionalHospitalPerformance[] = [...REGIONAL_HOSPITAL_PERFORMANCE];
    if (sortKey === 'fnr') {
      return list.sort((a, b) => a.fnrMissedRate - b.fnrMissedRate);
    }
    if (sortKey === 'fpr') {
      return list.sort((a, b) => a.fprFalseAlarmRate - b.fprFalseAlarmRate);
    }
    if (sortKey === 'auc') {
      return list.sort((a, b) => b.rocAuc - a.rocAuc);
    }
    if (sortKey === 'ece') {
      return list.sort((a, b) => a.ecePostCal - b.ecePostCal);
    }
    return list;
  }, [sortKey]);

  const highlightedBranch: HospitalBranch | null =
    hoveredBranch ?? (selectedBranch !== 'All Hospitals' ? selectedBranch : null);

  function toggleHospitalScope(branch: HospitalBranch) {
    onSelectBranch(selectedBranch === branch ? 'All Hospitals' : branch);
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Scale className="w-3.5 h-3.5" />
            <span>Regional Fairness &amp; Calibration Audit</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Hospital Error Rate &amp; Calibration Curve Breakdown
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Out-of-time holdout comparison (n = 80,777) across Bandra West, Andheri East, Dadar Central, and Thane Hub. Click any hospital row to scope the Overview.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="flex gap-1 bg-slate-100 p-1 rounded-lg"
            role="group"
            aria-label="Calibration curve mode"
          >
            <button
              type="button"
              onClick={() => setCalibrationMode('post')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                calibrationMode === 'post'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Post-Isotonic (ECE &le; 0.007)
            </button>
            <button
              type="button"
              onClick={() => setCalibrationMode('pre')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                calibrationMode === 'pre'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pre-Calibration Drift
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
        {/* Comparative Hospital Error Rate & Calibration Table */}
        <div className="lg:col-span-7 flex flex-col justify-between">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Hospital Facility</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Holdout N</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Obs. Rate</th>
                  <th className="py-2.5 pr-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => setSortKey(sortKey === 'fnr' ? 'default' : 'fnr')}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 ${
                        sortKey === 'fnr' ? 'text-teal-800 font-semibold' : ''
                      }`}
                      title="False Negative Rate (Missed readmissions at p >= 0.34)"
                    >
                      <span>FNR</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => setSortKey(sortKey === 'fpr' ? 'default' : 'fpr')}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 ${
                        sortKey === 'fpr' ? 'text-teal-800 font-semibold' : ''
                      }`}
                      title="False Positive Rate (False alarm rate among non-readmitted stays)"
                    >
                      <span>FPR</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => setSortKey(sortKey === 'auc' ? 'default' : 'auc')}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 ${
                        sortKey === 'auc' ? 'text-teal-800 font-semibold' : ''
                      }`}
                    >
                      <span>ROC-AUC</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 pr-3 font-medium text-right">
                    <button
                      type="button"
                      onClick={() => setSortKey(sortKey === 'ece' ? 'default' : 'ece')}
                      className={`inline-flex items-center gap-1 hover:text-slate-900 ${
                        sortKey === 'ece' ? 'text-teal-800 font-semibold' : ''
                      }`}
                    >
                      <span>ECE (Pre &rarr; Post)</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2.5 text-right font-medium">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedRows.map((row) => {
                  const isSelected = selectedBranch === row.branch;
                  const meta = HOSPITAL_SERIES_META.find((m) => m.branch === row.branch);
                  return (
                    <tr
                      key={row.branch}
                      onClick={() => toggleHospitalScope(row.branch)}
                      onMouseEnter={() => setHoveredBranch(row.branch)}
                      onMouseLeave={() => setHoveredBranch(null)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-teal-50/70' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pr-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-block w-2.5 h-2.5 rounded-xs shrink-0 ${
                              meta?.swatchClass ?? 'bg-teal-700'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="font-medium text-slate-900">{row.branch}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 pl-4.5">{row.zone}</div>
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {row.testEncounters.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-800">
                        {(row.observedRate * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-900">
                        {(row.fnrMissedRate * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">
                        {(row.fprFalseAlarmRate * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-900">
                        {row.rocAuc.toFixed(3)}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            row.ecePreCal >= 0.03 ? 'text-amber-700 font-medium' : 'text-slate-500'
                          }
                        >
                          {row.ecePreCal.toFixed(3)}
                        </span>{' '}
                        <span className="text-slate-400">&rarr;</span>{' '}
                        <span className="font-semibold text-teal-800">
                          {row.ecePostCal.toFixed(3)}
                        </span>
                      </td>
                      <td className="py-3 text-right whitespace-nowrap font-medium">
                        <span
                          className={
                            row.status === 'Recalibrated' ? 'text-amber-700' : 'text-teal-800'
                          }
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50/60 text-slate-700 font-medium">
                  <td className="py-2.5 pr-3">Mumbai Network Holdout</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">80,777</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">14.6%</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">42.9%</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">6.9%</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums">0.835</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-teal-800">
                    &le; 0.007 post
                  </td>
                  <td className="py-2.5 text-right text-teal-800">Parity Met</td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
            <span>
              FNR = False Negative Rate (1 &minus; Recall) · FPR = False Positive Rate at operating gate p &ge; 0.34
            </span>
            <span>Max regional FNR spread: 1.8pp · Max FPR spread: 0.8pp</span>
          </div>
        </div>

        {/* Regional Calibration Reliability Curves (Recharts) */}
        <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-6 flex flex-col justify-between">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Regional Calibration Curves
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                {calibrationMode === 'post' ? 'Hospital-Stratified Isotonic' : 'Pre-Calibration GBDT'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mb-3">
              {calibrationMode === 'post'
                ? 'All four Mumbai hubs align tightly along the 45° ideal calibration diagonal (ECE 0.005–0.007).'
                : 'Raw GBDT under-predicted Thane Hub risk by ~5pp (ECE 0.041) prior to hospital-stratified isotonic regression.'}
            </p>

            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={REGIONAL_CALIBRATION_CURVES}
                  margin={{ top: 8, right: 12, left: -12, bottom: 4 }}
                >
                  <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 3" />
                  <XAxis
                    dataKey="predictedPct"
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    stroke="#cbd5e1"
                  />
                  <YAxis
                    domain={[0, 90]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    stroke="#cbd5e1"
                  />
                  <Tooltip
                    content={<CalibrationTooltip mode={calibrationMode} />}
                  />
                  <Line
                    type="monotone"
                    dataKey="idealPct"
                    name="Perfect Calibration"
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    strokeWidth={1.5}
                    dot={false}
                    isAnimationActive={false}
                  />
                  {HOSPITAL_SERIES_META.map((series) => {
                    const dataKey =
                      calibrationMode === 'post' ? series.postKey : series.preKey;
                    const isEmphasized =
                      highlightedBranch === null || highlightedBranch === series.branch;
                    return (
                      <Line
                        key={series.branch}
                        type="monotone"
                        dataKey={dataKey}
                        name={series.branch}
                        stroke={series.color}
                        strokeWidth={
                          highlightedBranch === series.branch ? 3 : isEmphasized ? 2 : 1.25
                        }
                        strokeOpacity={isEmphasized ? 1 : 0.28}
                        dot={{
                          r: highlightedBranch === series.branch ? 4 : 2.5,
                          fill: series.color,
                          strokeWidth: 0,
                        }}
                        activeDot={{ r: 5 }}
                      />
                    );
                  })}
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-3 border-t border-slate-100 text-xs">
            <span className="inline-flex items-center gap-1.5 text-slate-500">
              <span className="inline-block w-3.5 border-t border-dashed border-slate-400" />
              <span>Ideal (y = x)</span>
            </span>
            {HOSPITAL_SERIES_META.map((series) => {
              const isSelected = selectedBranch === series.branch;
              return (
                <button
                  key={series.branch}
                  type="button"
                  onClick={() => toggleHospitalScope(series.branch)}
                  onMouseEnter={() => setHoveredBranch(series.branch)}
                  onMouseLeave={() => setHoveredBranch(null)}
                  className={`inline-flex items-center gap-1.5 transition-opacity ${
                    selectedBranch !== 'All Hospitals' && !isSelected
                      ? 'opacity-45 hover:opacity-80'
                      : 'text-slate-700 hover:text-slate-900'
                  } ${isSelected ? 'font-semibold text-slate-900' : ''}`}
                >
                  <span
                    className={`inline-block w-3 h-0.5 ${series.swatchClass}`}
                    aria-hidden="true"
                  />
                  <span>{series.branch}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
