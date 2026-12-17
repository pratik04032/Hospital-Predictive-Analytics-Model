import { useEffect, useMemo, useState } from 'react';
import { CheckSquare, Download, FileCheck2, FileSpreadsheet, Square } from 'lucide-react';
import { MODEL_BENCHMARKS, PATIENT_COHORT_ROSTER } from '../data/analyticsData';
import type { HospitalBranch } from '../lib/firebase';
import {
  generateExecutivePdfReport,
  type ExecutivePdfOptions,
  type ExecutivePdfResult,
} from '../lib/executivePdfReport';
import {
  computeOperationsPlan,
  computeSevenDayBedProjection,
  predictReadmissionRisk,
  type SurgeScenario,
} from '../lib/modelInference';

interface ExecutivePdfReportBuilderProps {
  defaultBranch?: 'All Hospitals' | HospitalBranch;
  defaultPreparedBy?: string | null;
}

const SCENARIOS: SurgeScenario[] = [
  'Baseline Week',
  'Monsoon Fever Surge (+18%)',
  'Post-Holiday Elective Backlog (+14%)',
];

const THRESHOLD_PRESETS = [
  { label: '34% · Optimal F1', value: 0.34 },
  { label: '45% · Balanced', value: 0.45 },
  { label: '55% · Bed Reserve', value: 0.55 },
];

type SectionKey = keyof ExecutivePdfOptions['sections'];

const SECTION_LABELS: { key: SectionKey; label: string; detail: string }[] = [
  {
    key: 'executiveAndData',
    label: 'Executive Scorecard & Data Hygiene',
    detail: '461,580 canonical encounters, UHID dedup, GST fix',
  },
  {
    key: 'modelAndFairness',
    label: 'Model Benchmarks & Regional Fairness',
    detail: 'LightGBM vs baselines, per-hospital ECE & AUC',
  },
  {
    key: 'bedForecast',
    label: '7-Day Bed Turnover & Surge Forecast',
    detail: 'Staffed capacity, freed beds & bottleneck alerts',
  },
  {
    key: 'shapAnalysis',
    label: 'Global & Patient SHAP Explainability',
    detail: 'Top global drivers + patient T-24h SHAP waterfall',
  },
  {
    key: 'financialImpact',
    label: 'Financial Impact & GST Audit ROI',
    detail: 'Net annual savings, FTE cost & recovery breakdown',
  },
];

export function ExecutivePdfReportBuilder({
  defaultBranch = 'All Hospitals',
  defaultPreparedBy,
}: ExecutivePdfReportBuilderProps) {
  const [branch, setBranch] = useState<'All Hospitals' | HospitalBranch>(defaultBranch);
  const [threshold, setThreshold] = useState<number>(0.34);
  const [scenario, setScenario] = useState<SurgeScenario>('Monsoon Fever Surge (+18%)');
  const [spotlightPatientId, setSpotlightPatientId] = useState<string>(
    PATIENT_COHORT_ROSTER[0].patientId,
  );
  const [preparedBy, setPreparedBy] = useState<string>(
    defaultPreparedBy || 'Clinical Analytics & Command Center',
  );
  const [sections, setSections] = useState<ExecutivePdfOptions['sections']>({
    executiveAndData: true,
    modelAndFairness: true,
    bedForecast: true,
    shapAnalysis: true,
    financialImpact: true,
  });
  const [isCompiling, setIsCompiling] = useState(false);
  const [lastResult, setLastResult] = useState<ExecutivePdfResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setBranch(defaultBranch);
  }, [defaultBranch]);

  useEffect(() => {
    if (defaultPreparedBy) {
      setPreparedBy(defaultPreparedBy);
    }
  }, [defaultPreparedBy]);

  const branchPatients = useMemo(() => {
    if (branch === 'All Hospitals') return PATIENT_COHORT_ROSTER;
    const filtered = PATIENT_COHORT_ROSTER.filter((p) => p.hospitalBranch === branch);
    return filtered.length > 0 ? filtered : PATIENT_COHORT_ROSTER;
  }, [branch]);

  useEffect(() => {
    if (!branchPatients.some((p) => p.patientId === spotlightPatientId)) {
      setSpotlightPatientId(branchPatients[0].patientId);
    }
  }, [branchPatients, spotlightPatientId]);

  const activeSectionCount = Object.values(sections).filter(Boolean).length;

  const previewSummary = useMemo(() => {
    const ops = computeOperationsPlan(branch, threshold);
    const bed = computeSevenDayBedProjection(branch, threshold, scenario);
    const patient =
      PATIENT_COHORT_ROSTER.find((p) => p.patientId === spotlightPatientId) ??
      PATIENT_COHORT_ROSTER[0];
    const pred = predictReadmissionRisk({
      patientAlias: patient.patientAlias,
      hospitalBranch: patient.hospitalBranch,
      age: patient.age,
      diagnosisText: patient.diagnosisText,
      daysSinceLastAdmission: patient.daysSinceLastAdmission,
      opdVisits90d: patient.opdVisits90d,
      abnormalLabPanels180d: patient.abnormalLabPanels180d,
      abnormalToTotalRatio: patient.abnormalToTotalRatio,
      icuHoursToLosRatio: patient.icuHoursToLosRatio,
      priorCreatinineMgDl: patient.priorCreatinineMgDl,
      netBillInr: patient.netBillInr,
      creatinineMissing: false,
    });
    const champion = MODEL_BENCHMARKS[3];
    return {
      ops,
      bed,
      patient,
      pred,
      champion,
    };
  }, [branch, threshold, scenario, spotlightPatientId]);

  function toggleSection(key: SectionKey) {
    setSections((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      if (!Object.values(next).some(Boolean)) {
        return prev;
      }
      return next;
    });
    setLastResult(null);
  }

  function handleGeneratePdf() {
    setErrorMsg(null);
    setIsCompiling(true);
    try {
      const result = generateExecutivePdfReport({
        branch,
        threshold,
        scenario,
        spotlightPatientId,
        preparedBy: preparedBy.trim() || 'Clinical Analytics & Command Center',
        sections,
      });
      setLastResult(result);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to compile PDF executive summary.',
      );
    } finally {
      setIsCompiling(false);
    }
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <FileSpreadsheet className="w-4 h-4" />
            <span>Executive PDF Report Compiler</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Generate Boardroom Clinical &amp; Operational PDF Summary
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">
            Instantly compile LightGBM validation metrics, regional calibration audits, 7-day surge bed projections, global &amp; patient SHAP waterfall charts, and ROI economics into a formatted A4 PDF brief.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGeneratePdf}
          disabled={isCompiling || activeSectionCount === 0}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-4 h-4" />
          {isCompiling ? 'Compiling PDF...' : 'Compile & Download Executive PDF'}
        </button>
      </div>

      {/* Configurator Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 py-5 border-b border-slate-200">
        <div>
          <label
            htmlFor="pdf-branch-select"
            className="block text-[11px] font-medium text-slate-500 mb-1.5"
          >
            Hospital Scope
          </label>
          <select
            id="pdf-branch-select"
            value={branch}
            onChange={(e) => {
              setBranch(e.target.value as 'All Hospitals' | HospitalBranch);
              setLastResult(null);
            }}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            <option value="All Hospitals">All 4 Mumbai Hospitals</option>
            <option value="Bandra West">Bandra West</option>
            <option value="Andheri East">Andheri East</option>
            <option value="Dadar Central">Dadar Central</option>
            <option value="Thane Hub">Thane Hub</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="pdf-scenario-select"
            className="block text-[11px] font-medium text-slate-500 mb-1.5"
          >
            7-Day Bed Surge Scenario
          </label>
          <select
            id="pdf-scenario-select"
            value={scenario}
            onChange={(e) => {
              setScenario(e.target.value as SurgeScenario);
              setLastResult(null);
            }}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            {SCENARIOS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pdf-threshold-select"
            className="block text-[11px] font-medium text-slate-500 mb-1.5"
          >
            Alert Threshold Cutoff
          </label>
          <select
            id="pdf-threshold-select"
            value={threshold}
            onChange={(e) => {
              setThreshold(Number(e.target.value));
              setLastResult(null);
            }}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            {THRESHOLD_PRESETS.map((preset) => (
              <option key={preset.value} value={preset.value}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pdf-patient-select"
            className="block text-[11px] font-medium text-slate-500 mb-1.5"
          >
            SHAP Patient Spotlight
          </label>
          <select
            id="pdf-patient-select"
            value={spotlightPatientId}
            onChange={(e) => {
              setSpotlightPatientId(e.target.value);
              setLastResult(null);
            }}
            className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            {branchPatients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.patientId} · {p.patientAlias}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="pdf-prepared-by"
            className="block text-[11px] font-medium text-slate-500 mb-1.5"
          >
            Prepared By (Cover Attribution)
          </label>
          <input
            id="pdf-prepared-by"
            type="text"
            value={preparedBy}
            onChange={(e) => {
              setPreparedBy(e.target.value);
              setLastResult(null);
            }}
            placeholder="Medical Director / Command Center"
            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>
      </div>

      {/* Live Compiled Snapshot Preview + Section Selection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
        <div className="lg:col-span-5">
          <div className="text-xs font-semibold text-slate-900 mb-2.5">
            Included Report Modules ({activeSectionCount} of 5 selected)
          </div>
          <div className="space-y-2">
            {SECTION_LABELS.map((item) => {
              const checked = sections[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleSection(item.key)}
                  className={`w-full text-left flex items-start gap-2.5 p-2.5 rounded-lg border transition-colors ${
                    checked
                      ? 'border-teal-700/30 bg-teal-50/40 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50'
                  }`}
                >
                  {checked ? (
                    <CheckSquare className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
                  ) : (
                    <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="text-xs font-medium">{item.label}</div>
                    <div className="text-[11px] text-slate-500">{item.detail}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 flex flex-col justify-between bg-slate-50/70 border border-slate-200 rounded-xl p-5">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <span className="text-xs font-semibold text-slate-900">
                Compiled Summary Payload Preview
              </span>
              <span className="text-[11px] font-mono text-slate-500">
                Format: A4 Portrait · {activeSectionCount >= 4 ? '4–5' : '2–3'} Pages
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-4">
              <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-500">Champion Test Validation</div>
                <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                  {(previewSummary.champion.testRecallAt60Prec * 100).toFixed(1)}% Recall @ 60%P
                </div>
                <div className="mt-0.5 text-[11px] font-mono text-slate-500">
                  ROC-AUC {previewSummary.champion.testRocAuc.toFixed(3)} · PR-AUC{' '}
                  {previewSummary.champion.testPrAuc.toFixed(3)}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-500">7-Day Bed Turnover Forecast</div>
                <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                  {previewSummary.bed.peakUtilizationPct.toFixed(1)}% Peak Util (
                  {previewSummary.bed.peakDayLabel})
                </div>
                <div className="mt-0.5 text-[11px] font-mono text-teal-800">
                  +{previewSummary.bed.weeklyBedsFreed} bed-days reclaimed · Pool{' '}
                  {previewSummary.bed.totalStaffedPoolBeds} beds
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-500">SHAP Patient Spotlight</div>
                <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                  {(previewSummary.pred.calibratedProb * 100).toFixed(1)}% ({previewSummary.pred.riskTier}{' '}
                  Tier)
                </div>
                <div className="mt-0.5 text-[11px] text-slate-600 truncate">
                  {previewSummary.patient.patientId} · Top: {previewSummary.pred.topDriver}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                <div className="text-[11px] text-slate-500">Net Readmission ROI ({branch})</div>
                <div className="mt-1 text-base font-semibold font-mono tabular-nums text-teal-800">
                  ₹{(previewSummary.ops.annualNetSavingsInr / 10000000).toFixed(2)} Cr / yr
                </div>
                <div className="mt-0.5 text-[11px] font-mono text-slate-500">
                  {previewSummary.ops.monthlyPreventedReadmissions} prevented / mo ·{' '}
                  {previewSummary.ops.bufferBedsReserved} buffer beds/d
                </div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {errorMsg ? (
              <div className="text-xs text-red-700 font-medium">{errorMsg}</div>
            ) : lastResult ? (
              <div className="flex items-center gap-2 text-xs text-teal-800 font-medium">
                <FileCheck2 className="w-4 h-4 shrink-0" />
                <span>
                  Downloaded <span className="font-mono">{lastResult.filename}</span> (
                  {lastResult.pageCount} pages, {lastResult.generatedAt})
                </span>
              </div>
            ) : (
              <div className="text-xs text-slate-500">
                Includes vector KPI cards, calibration audit table, 7-day bed utilization bars, and SHAP waterfall breakdown.
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
