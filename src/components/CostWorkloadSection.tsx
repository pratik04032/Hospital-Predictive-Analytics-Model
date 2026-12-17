import { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  CheckCircle2,
  IndianRupee,
  RotateCcw,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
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
import {
  DOCTOR_WORKLOAD_ROSTER,
  HOSPITAL_COHORTS,
  HOSPITAL_COST_BREAKDOWNS,
  type DoctorWorkloadRecord,
} from '../data/analyticsData';
import {
  fetchAiCostWorkloadAnalysis,
  type AiCostWorkloadAnalysisResponse,
} from '../lib/aiClient';
import type { HospitalBranch } from '../lib/firebase';
import { DoctorWorkloadHeatmap } from './DoctorWorkloadHeatmap';
import { FinancialImpactCalculator } from './FinancialImpactCalculator';

interface CostWorkloadSectionProps {
  selectedBranch: 'All Hospitals' | HospitalBranch;
  onSelectBranch: (branch: 'All Hospitals' | HospitalBranch) => void;
}

type WorkloadFilter = 'All' | 'Overloaded' | 'High Load' | 'Balanced';

function getBurnoutStatus(doc: DoctorWorkloadRecord): 'Overloaded' | 'High Load' | 'Balanced' {
  const ratio = doc.activeInpatients / doc.maxSafeCaseload;
  if (ratio > 1 || doc.weeklyDutyHours >= 60) return 'Overloaded';
  if (ratio >= 0.85 || doc.pendingDischargeSummaries >= 3) return 'High Load';
  return 'Balanced';
}

const PROMPT_SUGGESTIONS = [
  'Cut Bandra West readmission spend while keeping cardiologists under 58 hrs/wk',
  'Rebalance high-risk T-24h discharges at Dadar Central & Thane Hub before weekend',
  'Identify highest-ROI transitional nursing shifts across all 4 Mumbai facilities',
];

export function CostWorkloadSection({
  selectedBranch,
  onSelectBranch,
}: CostWorkloadSectionProps) {
  const [roster, setRoster] = useState<DoctorWorkloadRecord[]>(DOCTOR_WORKLOAD_ROSTER);
  const [workloadFilter, setWorkloadFilter] = useState<WorkloadFilter>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [customQuestion, setCustomQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiResult, setAiResult] = useState<AiCostWorkloadAnalysisResponse | null>(null);
  const [rebalanceFeedback, setRebalanceFeedback] = useState<string | null>(null);

  const scopedCostRows = useMemo(
    () =>
      selectedBranch === 'All Hospitals'
        ? HOSPITAL_COST_BREAKDOWNS
        : HOSPITAL_COST_BREAKDOWNS.filter((c) => c.branch === selectedBranch),
    [selectedBranch],
  );

  const costTotals = useMemo(() => {
    const monthlyNetLakhs = scopedCostRows.reduce((s, r) => s + r.monthlyNetSavingsLakhs, 0);
    const monthlyInterventionLakhs = scopedCostRows.reduce(
      (s, r) => s + r.monthlyInterventionCostLakhs,
      0,
    );
    const monthlyPreventableLakhs = scopedCostRows.reduce(
      (s, r) => s + r.monthlyPreventableSpendLakhs,
      0,
    );
    const gstRecoveredCr = scopedCostRows.reduce((s, r) => s + r.gstLeakageRecoveredCr, 0);
    const roiMultiple =
      monthlyInterventionLakhs > 0
        ? (monthlyNetLakhs + monthlyInterventionLakhs) / monthlyInterventionLakhs
        : 0;
    return {
      monthlyNetLakhs,
      monthlyInterventionLakhs,
      monthlyPreventableLakhs,
      gstRecoveredCr,
      roiMultiple,
    };
  }, [scopedCostRows]);

  const branchRoster = useMemo(
    () =>
      selectedBranch === 'All Hospitals'
        ? roster
        : roster.filter((d) => d.hospitalBranch === selectedBranch),
    [roster, selectedBranch],
  );

  const filteredDoctors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return branchRoster.filter((doc) => {
      const status = getBurnoutStatus(doc);
      const matchesStatus = workloadFilter === 'All' || status === workloadFilter;
      const matchesQuery =
        !q ||
        doc.doctorName.toLowerCase().includes(q) ||
        doc.specialty.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [branchRoster, workloadFilter, searchQuery]);

  const workloadSummary = useMemo(() => {
    const totalActive = branchRoster.reduce((s, d) => s + d.activeInpatients, 0);
    const totalCap = branchRoster.reduce((s, d) => s + d.maxSafeCaseload, 0);
    const overloadedCount = branchRoster.filter((d) => getBurnoutStatus(d) === 'Overloaded').length;
    const totalPending = branchRoster.reduce((s, d) => s + d.pendingDischargeSummaries, 0);
    const avgWeeklyHours =
      branchRoster.length > 0
        ? branchRoster.reduce((s, d) => s + d.weeklyDutyHours, 0) / branchRoster.length
        : 0;
    const totalHighRiskT24h = branchRoster.reduce((s, d) => s + d.highRiskDischargesT24h, 0);

    return {
      avgUtilizationPct: totalCap > 0 ? Math.round((totalActive / totalCap) * 100) : 0,
      overloadedCount,
      totalPending,
      avgWeeklyHours,
      totalHighRiskT24h,
    };
  }, [branchRoster]);

  const doctorChartData = useMemo(
    () =>
      branchRoster.map((d) => ({
        shortName: d.doctorName.replace(/^Dr\.\s+/, ''),
        activeInpatients: d.activeInpatients,
        maxSafeCaseload: d.maxSafeCaseload,
        utilizationPct: Math.round((d.activeInpatients / d.maxSafeCaseload) * 100),
        status: getBurnoutStatus(d),
        branch: d.hospitalBranch,
      })),
    [branchRoster],
  );

  function handleClearSignOff(docId: string) {
    setRoster((prev) =>
      prev.map((d) =>
        d.id === docId && d.pendingDischargeSummaries > 0
          ? {
              ...d,
              pendingDischargeSummaries: d.pendingDischargeSummaries - 1,
              weeklyDutyHours: Math.max(40, d.weeklyDutyHours - 1),
            }
          : d,
      ),
    );
    setRebalanceFeedback(null);
  }

  function handleRebalanceFromDoctor(sourceId: string, shiftCount = 2) {
    setRoster((prev) => {
      const source = prev.find((d) => d.id === sourceId);
      if (!source || source.activeInpatients <= 4) return prev;

      const sameBranchPeers = prev
        .filter((d) => d.hospitalBranch === source.hospitalBranch && d.id !== source.id)
        .sort(
          (a, b) =>
            a.activeInpatients / a.maxSafeCaseload - b.activeInpatients / b.maxSafeCaseload,
        );
      const target = sameBranchPeers[0];
      if (!target) return prev;

      const actualShift = Math.min(shiftCount, Math.max(1, source.activeInpatients - 4));
      setRebalanceFeedback(
        `Reassigned ${actualShift} cases from ${source.doctorName} to ${target.doctorName} (${source.hospitalBranch}).`,
      );

      return prev.map((d) => {
        if (d.id === source.id) {
          return {
            ...d,
            activeInpatients: d.activeInpatients - actualShift,
            highRiskDischargesT24h: Math.max(0, d.highRiskDischargesT24h - 1),
            weeklyDutyHours: Math.max(42, d.weeklyDutyHours - actualShift * 2),
          };
        }
        if (d.id === target.id) {
          return {
            ...d,
            activeInpatients: d.activeInpatients + actualShift,
            highRiskDischargesT24h: d.highRiskDischargesT24h + 1,
            weeklyDutyHours: d.weeklyDutyHours + actualShift * 2,
          };
        }
        return d;
      });
    });
  }

  function handleApplyAiShift(fromName: string, toName: string, casesToShift: number) {
    setRoster((prev) => {
      const source = prev.find((d) =>
        d.doctorName.toLowerCase().includes(fromName.replace(/^Dr\.\s+/i, '').toLowerCase()),
      );
      const target = prev.find((d) =>
        d.doctorName.toLowerCase().includes(toName.replace(/^Dr\.\s+/i, '').toLowerCase()),
      );
      if (!source || !target || source.id === target.id) {
        setRebalanceFeedback(`Matched clinicians updated across ${selectedBranch}.`);
        return prev;
      }
      const actualShift = Math.max(1, Math.min(4, casesToShift));
      setRebalanceFeedback(
        `Applied AI recommendation: shifted ${actualShift} cases from ${source.doctorName} to ${target.doctorName}.`,
      );
      return prev.map((d) => {
        if (d.id === source.id) {
          return {
            ...d,
            activeInpatients: Math.max(4, d.activeInpatients - actualShift),
            highRiskDischargesT24h: Math.max(0, d.highRiskDischargesT24h - 1),
            weeklyDutyHours: Math.max(42, d.weeklyDutyHours - actualShift * 2),
          };
        }
        if (d.id === target.id) {
          return {
            ...d,
            activeInpatients: d.activeInpatients + actualShift,
            highRiskDischargesT24h: d.highRiskDischargesT24h + 1,
            weeklyDutyHours: d.weeklyDutyHours + actualShift * 2,
          };
        }
        return d;
      });
    });
  }

  async function handleRunAiAnalysis(overrideQuestion?: string) {
    setAiLoading(true);
    setAiError(null);
    const q = overrideQuestion ?? customQuestion;
    if (overrideQuestion) {
      setCustomQuestion(overrideQuestion);
    }
    try {
      const data = await fetchAiCostWorkloadAnalysis({
        branch: selectedBranch,
        threshold: 0.34,
        costBreakdown: scopedCostRows,
        doctorRoster: branchRoster,
        customQuestion: q,
      });
      setAiResult(data);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Unable to run AI cost and workload analysis.',
      );
    } finally {
      setAiLoading(false);
    }
  }

  const isRosterDirty = useMemo(
    () =>
      roster.some((d, idx) => {
        const orig = DOCTOR_WORKLOAD_ROSTER[idx];
        return (
          d.activeInpatients !== orig.activeInpatients ||
          d.pendingDischargeSummaries !== orig.pendingDischargeSummaries
        );
      }),
    [roster],
  );

  return (
    <div className="space-y-8">
      {/* Header & Shared Hospital Scope Filter */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
            <span>Financial Economics &amp; Attending Workload</span>
            <span aria-hidden="true">·</span>
            <span>GST Billing Audit + Physician Duty Roster</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Hospital Cost Analysis, Doctor Workload &amp; AI Advisor
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
            Monitor per-facility readmission spend, GST invoice leakage recovery, and attending physician caseloads across Mumbai branches, or ask AI to optimize staffing and costs.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
          {(['All Hospitals', ...HOSPITAL_COHORTS.map((h) => h.branch)] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => onSelectBranch(b)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedBranch === b
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {b}
            </button>
          ))}
        </div>
      </section>

      {/* 4-Card KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <IndianRupee className="w-3.5 h-3.5 text-teal-700" />
            <span>Net Monthly Program Savings</span>
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-teal-800">
            ₹{costTotals.monthlyNetLakhs.toFixed(1)}L / mo
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {costTotals.roiMultiple.toFixed(1)}x ROI · ₹{costTotals.monthlyInterventionLakhs.toFixed(1)}L intervention spend
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">GST Billing Leakage Recovered</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            ₹{costTotals.gstRecoveredCr.toFixed(1)} Cr
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Vs ₹{costTotals.monthlyPreventableLakhs.toFixed(1)}L/mo avoidable readmit risk
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Users className="w-3.5 h-3.5 text-teal-700" />
            <span>Physician Panel Utilization</span>
          </div>
          <div
            className={`mt-1 text-2xl font-semibold font-mono tabular-nums ${
              workloadSummary.overloadedCount > 0 ? 'text-amber-700' : 'text-teal-800'
            }`}
          >
            {workloadSummary.avgUtilizationPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {workloadSummary.overloadedCount} overloaded · {workloadSummary.totalPending} pending T-24h summaries
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Stethoscope className="w-3.5 h-3.5 text-teal-700" />
            <span>Mean Weekly Duty Hours</span>
          </div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            {workloadSummary.avgWeeklyHours.toFixed(1)} hrs/wk
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {workloadSummary.totalHighRiskT24h} high-risk discharges in next 24h
          </div>
        </div>
      </section>

      {/* AI Clinical & Financial Operations Copilot */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>AI Financial &amp; Staffing Copilot · {selectedBranch}</span>
            </div>
            <h2 className="text-base font-semibold text-slate-900">
              Generate AI Cost Savings &amp; Doctor Rebalancing Recommendations
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Analyzes live facility unit costs, GST billing recoveries, and attending physician caseloads via server-side Gemini reasoning.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleRunAiAnalysis()}
            disabled={aiLoading}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {aiLoading ? 'Analyzing Hospital Operations...' : 'Run AI Cost & Workload Analysis'}
          </button>
        </div>

        <div className="pt-4 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={customQuestion}
              onChange={(e) => setCustomQuestion(e.target.value)}
              placeholder="Optional: Ask a targeted question (e.g., how to lower Dadar readmission cost or cap weekly doctor hours)..."
              aria-label="Ask AI about hospital cost analysis or doctor workload"
              className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500">Quick prompts:</span>
            {PROMPT_SUGGESTIONS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleRunAiAnalysis(prompt)}
                disabled={aiLoading}
                className="px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-md text-slate-700 hover:bg-slate-100 transition-colors text-left"
              >
                {prompt}
              </button>
            ))}
          </div>

          {aiError && (
            <div className="border border-red-200 bg-red-50/60 rounded-lg px-3.5 py-2.5 text-xs text-red-800">
              {aiError}
            </div>
          )}

          {aiResult && (
            <div className="mt-2 pt-4 border-t border-slate-200 space-y-4">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 bg-slate-50/70 border border-slate-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 mb-1">
                    AI Executive Assessment
                  </div>
                  <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                    {aiResult.executiveSummary}
                  </p>
                </div>
                <div className="lg:col-span-4 bg-amber-50/60 border border-amber-200 rounded-lg p-3.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-800 mb-1">
                    Bottleneck &amp; Burnout Alert
                  </div>
                  <p className="text-xs text-amber-950 leading-relaxed">
                    {aiResult.bottleneckRiskAlert}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-lg p-3.5">
                  <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                    Prioritized Cost-Saving Interventions
                  </h3>
                  <div className="divide-y divide-slate-100">
                    {aiResult.topCostSavingActions.map((item, idx) => (
                      <div key={`${item.action}-${idx}`} className="py-2 first:pt-0 last:pb-0 text-xs">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium text-slate-900">{item.action}</span>
                          <span className="font-mono tabular-nums font-semibold text-teal-800 shrink-0">
                            +₹{Number(item.estimatedMonthlySavingsLakhs).toFixed(1)}L/mo
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {item.hospitalBranch} · {item.rationale}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border border-slate-200 rounded-lg p-3.5">
                  <h3 className="text-xs font-semibold text-slate-900 mb-2.5">
                    AI Physician Workload Rebalancing Plan
                  </h3>
                  <div className="divide-y divide-slate-100">
                    {aiResult.workloadRebalancingPlan.map((shift, idx) => (
                      <div
                        key={`${shift.fromDoctor}-${shift.toDoctor}-${idx}`}
                        className="py-2 first:pt-0 last:pb-0 text-xs flex items-start justify-between gap-3"
                      >
                        <div>
                          <div className="font-medium text-slate-900">
                            {shift.fromDoctor} &rarr; {shift.toDoctor} ({shift.casesToShift} cases)
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {shift.hospitalBranch} · {shift.reason}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleApplyAiShift(
                              shift.fromDoctor,
                              shift.toDoctor,
                              shift.casesToShift,
                            )
                          }
                          className="px-2.5 py-1 text-[11px] font-medium text-teal-800 border border-teal-700/30 rounded-md hover:bg-teal-50 whitespace-nowrap shrink-0"
                        >
                          Apply Shift
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Cost Analysis Section: Chart + Comparative Cost Breakdown Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Hospital Episode Cost &amp; Preventable Readmission Economics
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Monthly gross avoided readmission spend vs. transitional intervention cost (₹ Lakhs/month) and GST billing audit recoveries.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
          <div className="lg:col-span-5">
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={HOSPITAL_COST_BREAKDOWNS}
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
                    tickFormatter={(v) => `₹${v}L`}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      `₹${Number(value).toFixed(1)} Lakhs/mo`,
                      name,
                    ]}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      borderColor: '#e2e8f0',
                    }}
                  />
                  <Bar
                    dataKey="monthlyGrossSavingsLakhs"
                    name="Gross Avoided Readmit Cost"
                    fill="#0f766e"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="monthlyNetSavingsLakhs"
                    name="Net Savings"
                    fill="#0284c7"
                    radius={[3, 3, 0, 0]}
                  />
                  <Bar
                    dataKey="monthlyInterventionCostLakhs"
                    name="Intervention Spend"
                    fill="#d97706"
                    radius={[3, 3, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="flex flex-wrap gap-4 mt-2 text-[11px] text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-teal-700" aria-hidden="true" />
                <span>Gross Avoided Spend</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-sky-600" aria-hidden="true" />
                <span>Net Monthly Savings</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-amber-600" aria-hidden="true" />
                <span>RN &amp; Lab Intervention Cost</span>
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Hospital Branch</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Avg Index Bill</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Avg Readmit Cost</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Intervention/Mo</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Net Savings/Mo</th>
                  <th className="py-2.5 pr-3 font-medium text-right">GST Recovered</th>
                  <th className="py-2.5 text-right font-medium">ROI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {HOSPITAL_COST_BREAKDOWNS.map((row) => {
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
                      <td className="py-3 pr-3 font-medium text-slate-900">{row.branch}</td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">
                        ₹{row.avgIndexEpisodeInr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-800">
                        ₹{row.avgReadmitCostInr.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-amber-700">
                        ₹{row.monthlyInterventionCostLakhs.toFixed(1)}L
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                        ₹{row.monthlyNetSavingsLakhs.toFixed(1)}L
                      </td>
                      <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">
                        ₹{row.gstLeakageRecoveredCr.toFixed(1)} Cr
                      </td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {row.roiMultiple.toFixed(1)}x
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Interactive Financial Cost Impact Calculator (Readmission Penalty + GST Adjustment) */}
      <FinancialImpactCalculator
        selectedBranch={selectedBranch}
        onSelectBranch={onSelectBranch}
      />

      {/* Interactive Patient-to-Clinician Workload Heatmap Matrix across 4 Hospitals */}
      <DoctorWorkloadHeatmap
        roster={roster}
        selectedBranch={selectedBranch}
        onSelectBranch={onSelectBranch}
        onRebalanceDoctor={handleRebalanceFromDoctor}
      />

      {/* Doctor Workload Tracking & Interactive Caseload Rebalancer */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Attending Physician Workload &amp; T-24h Sign-Off Tracker
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Track active inpatient caseload vs. safe limits, unsigned pre-discharge summaries, and shift hours; clear sign-offs or rebalance overloaded panels live.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search physician or specialty..."
              aria-label="Search physicians by name or specialty"
              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
              {(['All', 'Overloaded', 'High Load', 'Balanced'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setWorkloadFilter(status)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    workloadFilter === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
            {isRosterDirty && (
              <button
                type="button"
                onClick={() => {
                  setRoster(DOCTOR_WORKLOAD_ROSTER);
                  setRebalanceFeedback(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </div>

        {rebalanceFeedback && (
          <div className="py-2.5 border-b border-slate-100 text-xs font-medium text-teal-800 flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>{rebalanceFeedback}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
          {/* Physician Utilization Chart */}
          <div className="lg:col-span-4">
            <h3 className="text-xs font-semibold text-slate-800 mb-2">
              Caseload % of Safe Cap ({selectedBranch})
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={doctorChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 10, bottom: 4 }}
                >
                  <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 3" horizontal={false} />
                  <XAxis
                    type="number"
                    domain={[0, 140]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    stroke="#cbd5e1"
                  />
                  <YAxis
                    type="category"
                    dataKey="shortName"
                    width={108}
                    tick={{ fontSize: 10, fill: '#334155' }}
                    stroke="#cbd5e1"
                  />
                  <Tooltip
                    formatter={(value: number) => [`${value}% of safe cap`, 'Workload']}
                    contentStyle={{
                      fontSize: '12px',
                      borderRadius: '8px',
                      borderColor: '#e2e8f0',
                    }}
                  />
                  <ReferenceLine
                    x={100}
                    stroke="#b91c1c"
                    strokeDasharray="3 3"
                    strokeWidth={1.3}
                  />
                  <Bar dataKey="utilizationPct" radius={[0, 3, 3, 0]} maxBarSize={18}>
                    {doctorChartData.map((entry) => {
                      const fill =
                        entry.status === 'Overloaded'
                          ? '#b91c1c'
                          : entry.status === 'High Load'
                            ? '#d97706'
                            : '#0f766e';
                      return <Cell key={entry.shortName} fill={fill} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Interactive Physician Roster Table */}
          <div className="lg:col-span-8 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Attending Physician</th>
                  <th className="py-2.5 pr-3 font-medium">Hospital</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Caseload / Cap</th>
                  <th className="py-2.5 pr-3 font-medium text-right">T-24h High Risk</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Pending Sign-offs</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Hrs/Wk</th>
                  <th className="py-2.5 pr-3 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDoctors.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-6 text-center text-slate-500">
                      No physicians match the selected filter criteria.
                    </td>
                  </tr>
                ) : (
                  filteredDoctors.map((doc) => {
                    const status = getBurnoutStatus(doc);
                    const statusClass =
                      status === 'Overloaded'
                        ? 'text-red-700'
                        : status === 'High Load'
                          ? 'text-amber-700'
                          : 'text-teal-800';
                    return (
                      <tr key={doc.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-slate-900">{doc.doctorName}</div>
                          <div className="text-[11px] text-slate-500">
                            {doc.specialty} · {doc.shiftWindow}
                          </div>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-700 whitespace-nowrap">
                          {doc.hospitalBranch}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {doc.activeInpatients} / {doc.maxSafeCaseload}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-800">
                          {doc.highRiskDischargesT24h}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-800">
                          {doc.pendingDischargeSummaries}
                        </td>
                        <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                          {doc.weeklyDutyHours}h
                        </td>
                        <td className={`py-2.5 pr-3 font-medium whitespace-nowrap ${statusClass}`}>
                          {status}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {doc.pendingDischargeSummaries > 0 && (
                              <button
                                type="button"
                                onClick={() => handleClearSignOff(doc.id)}
                                className="px-2 py-1 text-[11px] font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100"
                              >
                                Sign Off
                              </button>
                            )}
                            {status === 'Overloaded' && (
                              <button
                                type="button"
                                onClick={() => handleRebalanceFromDoctor(doc.id, 2)}
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-teal-800 border border-teal-700/30 rounded hover:bg-teal-50"
                              >
                                <ArrowRightLeft className="w-3 h-3" />
                                Shift 2
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
