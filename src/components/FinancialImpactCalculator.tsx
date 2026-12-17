import { useEffect, useMemo, useState } from 'react';
import { Calculator, RotateCcw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  HOSPITAL_COHORTS,
  HOSPITAL_COST_BREAKDOWNS,
} from '../data/analyticsData';
import type { HospitalBranch } from '../lib/firebase';

interface FinancialImpactCalculatorProps {
  selectedBranch: 'All Hospitals' | HospitalBranch;
  onSelectBranch: (branch: 'All Hospitals' | HospitalBranch) => void;
}

interface ScenarioPreset {
  label: string;
  avoidanceRatePct: number;
  tpaPenaltyPct: number;
  gstAuditCapturePct: number;
  gstRateDeltaPct: number;
  interventionUnitInr: number;
}

const SCENARIO_PRESETS: ScenarioPreset[] = [
  {
    label: 'Conservative Pilot',
    avoidanceRatePct: 30,
    tpaPenaltyPct: 10,
    gstAuditCapturePct: 65,
    gstRateDeltaPct: 4.0,
    interventionUnitInr: 1250,
  },
  {
    label: 'Optimal T-24h Rollout',
    avoidanceRatePct: 42,
    tpaPenaltyPct: 14,
    gstAuditCapturePct: 85,
    gstRateDeltaPct: 5.2,
    interventionUnitInr: 1142,
  },
  {
    label: 'Full GST + Penalty Sweep',
    avoidanceRatePct: 50,
    tpaPenaltyPct: 18,
    gstAuditCapturePct: 96,
    gstRateDeltaPct: 6.4,
    interventionUnitInr: 1080,
  },
];

function getDefaultReadmitCost(branch: 'All Hospitals' | HospitalBranch): number {
  if (branch === 'All Hospitals') return 48500;
  return (
    HOSPITAL_COST_BREAKDOWNS.find((b) => b.branch === branch)?.avgReadmitCostInr ?? 48500
  );
}

export function FinancialImpactCalculator({
  selectedBranch,
  onSelectBranch,
}: FinancialImpactCalculatorProps) {
  const [avoidanceRatePct, setAvoidanceRatePct] = useState(42);
  const [avgReadmitPenaltyInr, setAvgReadmitPenaltyInr] = useState(() =>
    getDefaultReadmitCost(selectedBranch),
  );
  const [tpaPenaltyPct, setTpaPenaltyPct] = useState(14);
  const [gstAuditCapturePct, setGstAuditCapturePct] = useState(85);
  const [gstRateDeltaPct, setGstRateDeltaPct] = useState(5.2);
  const [interventionUnitInr, setInterventionUnitInr] = useState(1142);
  const [includeTpaClawback, setIncludeTpaClawback] = useState(true);
  const [includeGstCreditNote, setIncludeGstCreditNote] = useState(true);

  useEffect(() => {
    setAvgReadmitPenaltyInr(getDefaultReadmitCost(selectedBranch));
  }, [selectedBranch]);

  const activePresetLabel =
    SCENARIO_PRESETS.find(
      (p) =>
        p.avoidanceRatePct === avoidanceRatePct &&
        p.tpaPenaltyPct === tpaPenaltyPct &&
        p.gstAuditCapturePct === gstAuditCapturePct &&
        Math.abs(p.gstRateDeltaPct - gstRateDeltaPct) < 0.05 &&
        p.interventionUnitInr === interventionUnitInr,
    )?.label ?? null;

  const hospitalBreakdown = useMemo(() => {
    return HOSPITAL_COHORTS.map((cohort) => {
      const costRef = HOSPITAL_COST_BREAKDOWNS.find((c) => c.branch === cohort.branch)!;
      const annualDischarges = cohort.dailyDischargesAvg * 365;
      const expectedReadmissions = annualDischarges * cohort.readmissionRate30d;
      // 58.4% recall at p >= 0.34 operating point, 60% precision
      const flaggedCasesPerYear = Math.round((expectedReadmissions * 0.584) / 0.6);
      const avoidedReadmissions = Math.round(
        expectedReadmissions * 0.584 * (avoidanceRatePct / 100),
      );

      // Facility-adjusted episode penalty based on ratio to network baseline
      const branchCostRatio = costRef.avgReadmitCostInr / 48500;
      const effectiveEpisodeCost =
        selectedBranch === 'All Hospitals'
          ? avgReadmitPenaltyInr * branchCostRatio
          : avgReadmitPenaltyInr;

      const tpaClawbackFactor = includeTpaClawback ? 1 + tpaPenaltyPct / 100 : 1;
      const readmitPenaltySavedInr =
        avoidedReadmissions * effectiveEpisodeCost * tpaClawbackFactor;

      // Double-GST invoices occurred over 24 months -> annualize (/ 2)
      const annualGstInvoices = cohort.doubleGstInvoices / 2;
      const avgTaxableErrorBaseInr = costRef.avgIndexEpisodeInr * 0.42;
      const gstRecoveredInr = includeGstCreditNote
        ? annualGstInvoices *
          (gstAuditCapturePct / 100) *
          avgTaxableErrorBaseInr *
          (gstRateDeltaPct / 100)
        : 0;

      const programCostInr = flaggedCasesPerYear * interventionUnitInr;
      const totalGrossGainInr = readmitPenaltySavedInr + gstRecoveredInr;
      const netImpactInr = totalGrossGainInr - programCostInr;

      return {
        branch: cohort.branch,
        shortName: cohort.branch.replace(/\s+(West|East|Central|Hub)$/, ''),
        annualDischarges,
        avoidedReadmissions,
        annualGstInvoicesAdjusted: includeGstCreditNote
          ? Math.round(annualGstInvoices * (gstAuditCapturePct / 100))
          : 0,
        readmitPenaltySavedCr: Number((readmitPenaltySavedInr / 1e7).toFixed(2)),
        gstRecoveredCr: Number((gstRecoveredInr / 1e7).toFixed(2)),
        programCostCr: Number((programCostInr / 1e7).toFixed(2)),
        netImpactCr: Number((netImpactInr / 1e7).toFixed(2)),
      };
    });
  }, [
    avoidanceRatePct,
    avgReadmitPenaltyInr,
    tpaPenaltyPct,
    gstAuditCapturePct,
    gstRateDeltaPct,
    interventionUnitInr,
    includeTpaClawback,
    includeGstCreditNote,
    selectedBranch,
  ]);

  const scopedRows = useMemo(
    () =>
      selectedBranch === 'All Hospitals'
        ? hospitalBreakdown
        : hospitalBreakdown.filter((r) => r.branch === selectedBranch),
    [hospitalBreakdown, selectedBranch],
  );

  const totals = useMemo(() => {
    const readmitSavedCr = scopedRows.reduce((s, r) => s + r.readmitPenaltySavedCr, 0);
    const gstRecoveredCr = scopedRows.reduce((s, r) => s + r.gstRecoveredCr, 0);
    const programCostCr = scopedRows.reduce((s, r) => s + r.programCostCr, 0);
    const netImpactCr = readmitSavedCr + gstRecoveredCr - programCostCr;
    const avoidedCases = scopedRows.reduce((s, r) => s + r.avoidedReadmissions, 0);
    const gstInvoicesFixed = scopedRows.reduce(
      (s, r) => s + r.annualGstInvoicesAdjusted,
      0,
    );
    const roiMultiple =
      programCostCr > 0 ? (readmitSavedCr + gstRecoveredCr) / programCostCr : 0;
    const paybackDays =
      readmitSavedCr + gstRecoveredCr > 0
        ? Math.max(
            8,
            Math.round((programCostCr / (readmitSavedCr + gstRecoveredCr)) * 365),
          )
        : 0;

    return {
      readmitSavedCr,
      gstRecoveredCr,
      programCostCr,
      netImpactCr,
      avoidedCases,
      gstInvoicesFixed,
      roiMultiple,
      paybackDays,
    };
  }, [scopedRows]);

  function applyPreset(preset: ScenarioPreset) {
    setAvoidanceRatePct(preset.avoidanceRatePct);
    setTpaPenaltyPct(preset.tpaPenaltyPct);
    setGstAuditCapturePct(preset.gstAuditCapturePct);
    setGstRateDeltaPct(preset.gstRateDeltaPct);
    setInterventionUnitInr(preset.interventionUnitInr);
    setIncludeTpaClawback(true);
    setIncludeGstCreditNote(true);
  }

  function handleReset() {
    applyPreset(SCENARIO_PRESETS[1]);
    setAvgReadmitPenaltyInr(getDefaultReadmitCost(selectedBranch));
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Calculator className="w-3.5 h-3.5" />
            <span>Interactive Financial Impact Simulator · {selectedBranch}</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Readmission Penalty Savings &amp; GST Billing Adjustment Calculator
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Model annual readmission penalty avoidance, CGHS/TPA clawback savings, and duplicate GST slab correction adjustments across Mumbai facilities.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg"
            role="group"
            aria-label="Financial scenario presets"
          >
            {SCENARIO_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activePresetLabel === preset.label
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* 4-Card Output Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 py-4 border-b border-slate-200">
        <div>
          <div className="text-[11px] text-slate-500">Readmission Penalty Savings</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-teal-800">
            ₹{totals.readmitSavedCr.toFixed(2)} Cr / yr
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            {totals.avoidedCases.toLocaleString('en-IN')} avoided 30d returns
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">GST Billing Correction Adjusted</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-sky-700">
            ₹{totals.gstRecoveredCr.toFixed(2)} Cr / yr
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            {totals.gstInvoicesFixed.toLocaleString('en-IN')} duplicate GST invoices/yr
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Transitional Care Spend</div>
          <div className="mt-0.5 text-xl font-semibold font-mono tabular-nums text-amber-700">
            ₹{totals.programCostCr.toFixed(2)} Cr / yr
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            ₹{interventionUnitInr.toLocaleString('en-IN')} / flagged discharge
          </div>
        </div>

        <div>
          <div className="text-[11px] text-slate-500">Net Annual Financial Gain</div>
          <div
            className={`mt-0.5 text-xl font-semibold font-mono tabular-nums ${
              totals.netImpactCr >= 0 ? 'text-slate-900' : 'text-red-700'
            }`}
          >
            ₹{totals.netImpactCr.toFixed(2)} Cr / yr
          </div>
          <div className="text-[11px] text-teal-800 font-medium font-mono tabular-nums">
            {totals.roiMultiple.toFixed(1)}x ROI · ~{totals.paybackDays}d payback
          </div>
        </div>
      </div>

      {/* Controls + Chart + Per-Hospital Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
        {/* Interactive Sliders */}
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">
                  Preventable 30d Readmission Avoidance
                </span>
                <span className="font-mono tabular-nums font-semibold text-teal-800">
                  {avoidanceRatePct}%
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={60}
                step={1}
                value={avoidanceRatePct}
                onChange={(e) => setAvoidanceRatePct(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">
                  Avg Readmission Episode Penalty
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  ₹{avgReadmitPenaltyInr.toLocaleString('en-IN')}
                </span>
              </div>
              <input
                type="range"
                min={25000}
                max={75000}
                step={500}
                value={avgReadmitPenaltyInr}
                onChange={(e) => setAvgReadmitPenaltyInr(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">
                  CGHS / TPA &lt;30d Penalty Surcharge
                </span>
                <span className="font-mono tabular-nums font-semibold text-slate-900">
                  {tpaPenaltyPct}%
                </span>
              </div>
              <input
                type="range"
                min={5}
                max={25}
                step={1}
                disabled={!includeTpaClawback}
                value={tpaPenaltyPct}
                onChange={(e) => setTpaPenaltyPct(Number(e.target.value))}
                className="w-full accent-teal-700 disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">
                  Duplicate GST Invoice Audit Capture
                </span>
                <span className="font-mono tabular-nums font-semibold text-sky-700">
                  {gstAuditCapturePct}%
                </span>
              </div>
              <input
                type="range"
                min={35}
                max={100}
                step={1}
                disabled={!includeGstCreditNote}
                value={gstAuditCapturePct}
                onChange={(e) => setGstAuditCapturePct(Number(e.target.value))}
                className="w-full accent-teal-700 disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">
                  Avg GST Overcharge Correction Spread
                </span>
                <span className="font-mono tabular-nums font-semibold text-sky-700">
                  {gstRateDeltaPct.toFixed(1)}%
                </span>
              </div>
              <input
                type="range"
                min={2.0}
                max={9.0}
                step={0.2}
                disabled={!includeGstCreditNote}
                value={gstRateDeltaPct}
                onChange={(e) => setGstRateDeltaPct(Number(e.target.value))}
                className="w-full accent-teal-700 disabled:opacity-40"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">
                  Unit Intervention Cost / Flagged Case
                </span>
                <span className="font-mono tabular-nums font-semibold text-amber-700">
                  ₹{interventionUnitInr.toLocaleString('en-IN')}
                </span>
              </div>
              <input
                type="range"
                min={650}
                max={2200}
                step={25}
                value={interventionUnitInr}
                onChange={(e) => setInterventionUnitInr(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2 text-xs text-slate-700">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeTpaClawback}
                onChange={(e) => setIncludeTpaClawback(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Include CGHS / TPA &lt;30d readmission disallowance clawback</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeGstCreditNote}
                onChange={(e) => setIncludeGstCreditNote(e.target.checked)}
                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
              />
              <span>Include duplicate GST billing credit-note adjustments</span>
            </label>
          </div>
        </div>

        {/* Stacked Financial Breakdown Chart + Facility Table */}
        <div className="lg:col-span-7 lg:border-l lg:border-slate-200 lg:pl-6 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-baseline justify-between gap-2 mb-2">
              <h3 className="text-xs font-semibold text-slate-800">
                Annual Financial Impact by Mumbai Hospital (₹ Cr / yr)
              </h3>
              <span className="text-[11px] font-mono text-slate-500">
                Click table row to focus facility
              </span>
            </div>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={hospitalBreakdown}
                  margin={{ top: 8, right: 8, left: -12, bottom: 4 }}
                >
                  <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="branch"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    stroke="#cbd5e1"
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    stroke="#cbd5e1"
                    tickFormatter={(v) => `₹${v}Cr`}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      `₹${Number(value).toFixed(2)} Cr / yr`,
                      name,
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      borderColor: '#e2e8f0',
                    }}
                  />
                  <Bar
                    dataKey="readmitPenaltySavedCr"
                    name="Readmission Penalty Saved"
                    stackId="gain"
                    fill="#0f766e"
                  />
                  <Bar
                    dataKey="gstRecoveredCr"
                    name="GST Adjustment Recovered"
                    stackId="gain"
                    fill="#0284c7"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="programCostCr"
                    name="Transitional Care Spend"
                    fill="#d97706"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-4 mt-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-700" aria-hidden="true" />
                <span>Readmission Penalty Saved</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-600" aria-hidden="true" />
                <span>GST Billing Adjustment</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
                <span>Program Spend</span>
              </span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Hospital</th>
                  <th className="py-2 pr-3 font-medium text-right">Penalty Saved</th>
                  <th className="py-2 pr-3 font-medium text-right">GST Adjusted</th>
                  <th className="py-2 pr-3 font-medium text-right">Care Spend</th>
                  <th className="py-2 text-right font-medium">Net Impact / Yr</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {hospitalBreakdown.map((row) => {
                  const isFocused = selectedBranch === row.branch;
                  return (
                    <tr
                      key={row.branch}
                      onClick={() =>
                        onSelectBranch(selectedBranch === row.branch ? 'All Hospitals' : row.branch)
                      }
                      className={`cursor-pointer transition-colors ${
                        isFocused ? 'bg-teal-50/70' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-2.5 pr-3 font-medium text-slate-900">{row.branch}</td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-teal-800">
                        ₹{row.readmitPenaltySavedCr.toFixed(2)} Cr
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-sky-700">
                        ₹{row.gstRecoveredCr.toFixed(2)} Cr
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-700">
                        ₹{row.programCostCr.toFixed(2)} Cr
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                        ₹{row.netImpactCr.toFixed(2)} Cr
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
