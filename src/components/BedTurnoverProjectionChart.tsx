import { useMemo, useState } from 'react';
import { Activity, AlertTriangle } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeSevenDayBedProjection,
  type BedTurnoverDayForecast,
  type SurgeScenario,
} from '../lib/modelInference';
import type { HospitalBranch } from '../lib/firebase';

interface BedTurnoverProjectionChartProps {
  branch: 'All Hospitals' | HospitalBranch;
  threshold: number;
}

const SCENARIOS: { id: SurgeScenario; shortLabel: string }[] = [
  { id: 'Baseline Week', shortLabel: 'Baseline Week' },
  { id: 'Monsoon Fever Surge (+18%)', shortLabel: 'Monsoon Surge (+18%)' },
  { id: 'Post-Holiday Elective Backlog (+14%)', shortLabel: 'Elective Backlog (+14%)' },
];

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: BedTurnoverDayForecast }>;
}

function BedProjectionTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }

  const day = payload[0].payload;
  const statusClass =
    day.status === 'Critical Bottleneck'
      ? 'text-red-700'
      : day.status === 'Tight Margin'
        ? 'text-amber-700'
        : 'text-teal-800';

  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2.5 shadow-sm text-xs max-w-xs">
      <div className="flex items-center justify-between gap-4 pb-1.5 mb-1.5 border-b border-slate-100">
        <span className="font-semibold text-slate-900">{day.dayLabel}</span>
        <span className={`font-semibold ${statusClass}`}>{day.status}</span>
      </div>
      <div className="space-y-1">
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Projected Demand (With T-24h)</span>
          <span className="font-mono tabular-nums font-semibold text-slate-900">
            {day.managedOccupiedBeds} beds ({day.utilizationPct.toFixed(1)}%)
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Unmitigated (No Triage)</span>
          <span className="font-mono tabular-nums text-slate-700">
            {day.unmitigatedOccupiedBeds} beds ({day.unmitigatedUtilPct.toFixed(1)}%)
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Admissions vs Discharges</span>
          <span className="font-mono tabular-nums text-slate-700">
            {day.projectedAdmissions} in / {day.scheduledDischarges} out
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-500">Beds Freed by ReadmitIQ</span>
          <span className="font-mono tabular-nums font-medium text-teal-800">
            +{day.bedsFreedByTriage} beds
          </span>
        </div>
        {day.bottleneckDeficitBeds > 0 && (
          <div className="flex justify-between gap-4 pt-1 border-t border-slate-100">
            <span className="text-red-700 font-medium">Over 92% Safe Ceiling</span>
            <span className="font-mono tabular-nums font-semibold text-red-700">
              +{day.bottleneckDeficitBeds} beds short
            </span>
          </div>
        )}
      </div>
      <div className="mt-1.5 pt-1.5 border-t border-slate-100 text-[11px] text-slate-600">
        Driver: {day.primaryDriver}
      </div>
    </div>
  );
}

export function BedTurnoverProjectionChart({
  branch,
  threshold,
}: BedTurnoverProjectionChartProps) {
  const [scenario, setScenario] = useState<SurgeScenario>('Baseline Week');
  const [showUnmitigated, setShowUnmitigated] = useState(true);

  const projection = useMemo(
    () => computeSevenDayBedProjection(branch, threshold, scenario),
    [branch, threshold, scenario],
  );

  const safeCeilingBeds = Math.round(projection.totalStaffedPoolBeds * 0.92);
  const yAxisMax = Math.ceil(
    Math.max(
      projection.totalStaffedPoolBeds * 1.12,
      ...projection.days.map((d) =>
        showUnmitigated ? d.unmitigatedOccupiedBeds : d.managedOccupiedBeds,
      ),
    ) / 25,
  ) * 25;

  const peakBottleneckDays = projection.days.filter((d) => d.status !== 'Balanced');

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Activity className="w-3.5 h-3.5" />
            <span>
              7-Day Bed Turnover &amp; Surge Forecast · {branch}
            </span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Operational Bed Turnover &amp; Surge Capacity Bottlenecks
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Forecasts 7-day ward bed occupancy against safe turnover ceiling (92%) and licensed capacity at operating threshold p &ge; {threshold.toFixed(2)}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg"
            role="group"
            aria-label="Select 7-day demand surge scenario"
          >
            {SCENARIOS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setScenario(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  scenario === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.shortLabel}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 4-Card Forecast Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-b border-slate-200">
        <div>
          <div className="text-[11px] text-slate-500">Staffed Turnover Pool</div>
          <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
            {projection.totalStaffedPoolBeds} beds
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            92% safe ceiling: {safeCeilingBeds} beds
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Peak 7-Day Utilization</div>
          <div
            className={`mt-0.5 text-lg font-semibold font-mono tabular-nums ${
              projection.peakUtilizationPct >= 96
                ? 'text-red-700'
                : projection.peakUtilizationPct >= 90
                  ? 'text-amber-700'
                  : 'text-teal-800'
            }`}
          >
            {projection.peakUtilizationPct.toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500">
            Peaks on {projection.peakDayLabel}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Bottleneck Days (&ge; 90%)</div>
          <div
            className={`mt-0.5 text-lg font-semibold font-mono tabular-nums ${
              projection.bottleneckDaysCount >= 3
                ? 'text-red-700'
                : projection.bottleneckDaysCount >= 1
                  ? 'text-amber-700'
                  : 'text-teal-800'
            }`}
          >
            {projection.bottleneckDaysCount} / 7 days
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            {projection.peakDeficitBeds > 0
              ? `Peak ceiling overrun: +${projection.peakDeficitBeds} beds`
              : 'Within 92% turnover ceiling'}
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">7-Day Bed-Days Freed (T-24h)</div>
          <div className="mt-0.5 text-lg font-semibold font-mono tabular-nums text-teal-800">
            +{projection.weeklyBedsFreed} bed-days
          </div>
          <div className="text-[11px] text-slate-500">
            Via early triage &amp; home lab clears
          </div>
        </div>
      </div>

      {/* Controls & Chart */}
      <div className="pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-teal-700" aria-hidden="true" />
              <span>Balanced (&lt; 90%)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
              <span>Tight Margin (90–95.9%)</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-xs bg-red-700" aria-hidden="true" />
              <span>Critical Bottleneck (&ge; 96%)</span>
            </span>
            {showUnmitigated && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t-2 border-dashed border-slate-500" aria-hidden="true" />
                <span>Unmitigated Demand (No T-24h Triage)</span>
              </span>
            )}
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={showUnmitigated}
              onChange={(e) => setShowUnmitigated(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>Compare vs. Unmitigated Surge</span>
          </label>
        </div>

        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={projection.days}
              margin={{ top: 12, right: 16, left: -8, bottom: 4 }}
            >
              <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="dayLabel"
                tick={{ fontSize: 11, fill: '#475569' }}
                stroke="#cbd5e1"
              />
              <YAxis
                domain={[0, yAxisMax]}
                tick={{ fontSize: 11, fill: '#64748b' }}
                stroke="#cbd5e1"
                tickFormatter={(v) => `${v}`}
              />
              <Tooltip content={<BedProjectionTooltip />} />

              <ReferenceLine
                y={safeCeilingBeds}
                stroke="#d97706"
                strokeDasharray="4 4"
                strokeWidth={1.5}
                label={{
                  value: `92% Safe Cap (${safeCeilingBeds})`,
                  position: 'insideTopRight',
                  fill: '#b45309',
                  fontSize: 10,
                }}
              />
              <ReferenceLine
                y={projection.totalStaffedPoolBeds}
                stroke="#b91c1c"
                strokeDasharray="3 3"
                strokeWidth={1.5}
                label={{
                  value: `100% Pool (${projection.totalStaffedPoolBeds})`,
                  position: 'insideBottomRight',
                  fill: '#b91c1c',
                  fontSize: 10,
                }}
              />

              <Bar
                dataKey="managedOccupiedBeds"
                name="Managed Occupied Beds"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
              >
                {projection.days.map((day) => {
                  const fill =
                    day.status === 'Critical Bottleneck'
                      ? '#b91c1c'
                      : day.status === 'Tight Margin'
                        ? '#d97706'
                        : '#0f766e';
                  return <Cell key={day.dayLabel} fill={fill} />;
                })}
              </Bar>

              {showUnmitigated && (
                <Line
                  type="monotone"
                  dataKey="unmitigatedOccupiedBeds"
                  name="Unmitigated Demand"
                  stroke="#64748b"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={{ r: 3.5, fill: '#64748b', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {/* Peak Bottleneck Operational Advisory */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
          <div className="flex items-start sm:items-center gap-2 text-slate-700">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 mt-0.5 sm:mt-0 ${
                peakBottleneckDays.length > 0 ? 'text-amber-600' : 'text-teal-700'
              }`}
            />
            <span>
              {peakBottleneckDays.length > 0 ? (
                <>
                  <strong className="text-slate-900">
                    Surge Alert ({peakBottleneckDays.map((d) => d.weekday).join(', ')}):
                  </strong>{' '}
                  {projection.peakDeficitBeds > 0
                    ? `Peak overrun of +${projection.peakDeficitBeds} beds above 92% safe turnover ceiling on ${projection.peakDayLabel}. Lower threshold toward 0.28–0.32 or expand weekend Day-3 home phlebotomy clears.`
                    : `Utilization tightens into 90–95.9% band on ${peakBottleneckDays.map((d) => d.dayLabel).join(', ')}. Pre-stage Sunday afternoon pharmacist med-rec to clear Monday morning queue.`}
                </>
              ) : (
                <>
                  <strong className="text-slate-900">Balanced 7-Day Turnover:</strong> Early T-24h discharge triage keeps all 7 forecast days below the 90% bottleneck band across {branch}.
                </>
              )}
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500 shrink-0">
            Threshold p &ge; {threshold.toFixed(2)}
          </span>
        </div>

        {/* 7-Day Operational Turnover Ledger */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3 font-medium">Forecast Day</th>
                <th className="py-2 pr-3 font-medium text-right">Discharges</th>
                <th className="py-2 pr-3 font-medium text-right">Admissions</th>
                <th className="py-2 pr-3 font-medium text-right">Occupied / Pool</th>
                <th className="py-2 pr-3 font-medium text-right">Utilization</th>
                <th className="py-2 pr-3 font-medium text-right">Freed Beds</th>
                <th className="py-2 pr-3 font-medium">Primary Bottleneck Driver</th>
                <th className="py-2 text-right font-medium">Capacity Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projection.days.map((day) => {
                const statusColor =
                  day.status === 'Critical Bottleneck'
                    ? 'text-red-700'
                    : day.status === 'Tight Margin'
                      ? 'text-amber-700'
                      : 'text-teal-800';
                return (
                  <tr key={day.dayLabel} className="hover:bg-slate-50/70">
                    <td className="py-2 pr-3 font-medium text-slate-900 whitespace-nowrap">
                      {day.dayLabel}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700">
                      {day.scheduledDischarges}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-700">
                      {day.projectedAdmissions}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-900">
                      {day.managedOccupiedBeds} / {day.staffedCapacityBeds}
                    </td>
                    <td className={`py-2 pr-3 text-right font-mono tabular-nums font-semibold ${statusColor}`}>
                      {day.utilizationPct.toFixed(1)}%
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-teal-800">
                      +{day.bedsFreedByTriage}
                    </td>
                    <td className="py-2 pr-3 text-slate-600">{day.primaryDriver}</td>
                    <td className={`py-2 text-right font-medium whitespace-nowrap ${statusColor}`}>
                      {day.status}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
