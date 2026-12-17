import { useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Trash2, Save, CheckCircle2 } from 'lucide-react';
import { DATASET_SUMMARY, type PatientCohortRecord } from '../data/analyticsData';
import {
  predictReadmissionRisk,
  type PatientSimulationInput,
} from '../lib/modelInference';
import {
  saveRiskAssessment,
  removeRiskAssessment,
  type AlertPreference,
  type HospitalBranch,
  type SavedRiskAssessment,
} from '../lib/firebase';
import { ShapWaterfallChart } from './ChartsSvg';
import {
  RiskDistributionHistogram,
  type CohortTierFilter,
} from './RiskDistributionHistogram';
import { BedsideVitalsCalculator } from './BedsideVitalsCalculator';
import { PatientRiskCohortFilter } from './PatientRiskCohortFilter';
import { AlertPreferencesPanel } from './AlertPreferencesPanel';

const PATIENT_PRESETS: { label: string; input: PatientSimulationInput }[] = [
  {
    label: 'Bandra CHF Elderly',
    input: {
      patientAlias: 'Patient B-742 (Cardiac)',
      hospitalBranch: 'Bandra West',
      age: 72,
      diagnosisText: 'ADHF c/o orthopnoea + bilat pedal edema, BNP 1420',
      daysSinceLastAdmission: 19,
      opdVisits90d: 5,
      abnormalLabPanels180d: 7,
      abnormalToTotalRatio: 0.54,
      icuHoursToLosRatio: 0.42,
      priorCreatinineMgDl: 1.78,
      netBillInr: 128000,
      creatinineMissing: false,
    },
  },
  {
    label: 'Thane T2DM + CKD',
    input: {
      patientAlias: 'Patient T-319 (Metabolic)',
      hospitalBranch: 'Thane Hub',
      age: 61,
      diagnosisText: 'T2DM uncontrolled HbA1c 10.4 + CKD stg 3b eGFR 34',
      daysSinceLastAdmission: 28,
      opdVisits90d: 4,
      abnormalLabPanels180d: 6,
      abnormalToTotalRatio: 0.45,
      icuHoursToLosRatio: 0.15,
      priorCreatinineMgDl: 2.15,
      netBillInr: 68500,
      creatinineMissing: false,
    },
  },
  {
    label: 'Dadar COPD Flare',
    input: {
      patientAlias: 'Patient D-508 (Pulmonary)',
      hospitalBranch: 'Dadar Central',
      age: 68,
      diagnosisText: 'COPD acute exacerbation w/ hypercapnia + hypoxia SpO2 89%',
      daysSinceLastAdmission: 42,
      opdVisits90d: 3,
      abnormalLabPanels180d: 5,
      abnormalToTotalRatio: 0.38,
      icuHoursToLosRatio: 0.28,
      priorCreatinineMgDl: 1.15,
      netBillInr: 82000,
      creatinineMissing: false,
    },
  },
  {
    label: 'Andheri Dengue Recovery',
    input: {
      patientAlias: 'Patient A-114 (Infectious)',
      hospitalBranch: 'Andheri East',
      age: 34,
      diagnosisText: 'Dengue NS1+ w/ thrombocytopenia plt 34k, stable at discharge',
      daysSinceLastAdmission: 365,
      opdVisits90d: 1,
      abnormalLabPanels180d: 1,
      abnormalToTotalRatio: 0.18,
      icuHoursToLosRatio: 0.0,
      priorCreatinineMgDl: 0.85,
      netBillInr: 31200,
      creatinineMissing: false,
    },
  },
];

const BRANCHES: HospitalBranch[] = ['Bandra West', 'Andheri East', 'Dadar Central', 'Thane Hub'];

interface OverviewSectionProps {
  user: User | null;
  savedAssessments: SavedRiskAssessment[];
  alertPreference: AlertPreference;
  onAlertPreferenceChange: (next: AlertPreference) => void;
  onAlertPreferenceSaved: () => Promise<void>;
  onAssessmentsChanged: () => Promise<void>;
  onRequireSignIn: () => void;
}

export function OverviewSection({
  user,
  savedAssessments,
  alertPreference,
  onAlertPreferenceChange,
  onAlertPreferenceSaved,
  onAssessmentsChanged,
  onRequireSignIn,
}: OverviewSectionProps) {
  const [simInput, setSimInput] = useState<PatientSimulationInput>(PATIENT_PRESETS[0].input);
  const [cohortTierFilter, setCohortTierFilter] = useState<CohortTierFilter>('All');
  const [cohortBranchFilter, setCohortBranchFilter] = useState<'All Hospitals' | HospitalBranch>(
    'All Hospitals',
  );
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const simulatorRef = useRef<HTMLElement | null>(null);

  const prediction = useMemo(() => predictReadmissionRisk(simInput), [simInput]);

  const filteredSavedAssessments = useMemo(() => {
    return savedAssessments.filter((item) => {
      const expectedSavedTier = cohortTierFilter === 'Moderate' ? 'Elevated' : cohortTierFilter;
      const matchesTier = cohortTierFilter === 'All' || item.riskTier === expectedSavedTier;
      const matchesBranch =
        cohortBranchFilter === 'All Hospitals' || item.hospitalBranch === cohortBranchFilter;
      return matchesTier && matchesBranch;
    });
  }, [savedAssessments, cohortTierFilter, cohortBranchFilter]);

  function handleInspectPatient(patient: PatientCohortRecord) {
    setSimInput({
      patientAlias: `${patient.patientAlias} · ${patient.encounterId}`,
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
    setSaveFeedback(null);
    simulatorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleSaveAssessment() {
    if (!user) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    setSaveFeedback(null);
    try {
      await saveRiskAssessment(user.uid, {
        patientAlias: simInput.patientAlias,
        hospitalBranch: simInput.hospitalBranch,
        diagnosisText: simInput.diagnosisText,
        predictedProb: prediction.calibratedProb,
        riskTier: prediction.riskTier,
        recommendedAction: prediction.recommendedAction,
        topDriver: prediction.topDriver,
        daysSinceLastAdmission: simInput.daysSinceLastAdmission,
        opdVisits90d: simInput.opdVisits90d,
        abnormalLabRatio: simInput.abnormalToTotalRatio,
        netBillInr: simInput.netBillInr,
      });
      await onAssessmentsChanged();
      setSaveFeedback('Saved assessment to your clinical workspace.');
    } catch (err) {
      setSaveFeedback(err instanceof Error ? err.message : 'Unable to save assessment.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAssessment(id: string) {
    if (!user) return;
    await removeRiskAssessment(user.uid, id);
    await onAssessmentsChanged();
  }

  const tierStyles =
    prediction.riskTier === 'High'
      ? 'text-red-700'
      : prediction.riskTier === 'Elevated'
        ? 'text-amber-700'
        : 'text-teal-800';

  const displayTierName =
    prediction.riskTier === 'Elevated' ? 'Moderate' : prediction.riskTier;

  return (
    <div className="space-y-8">
      {/* Editorial Intro */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
            <span>Sahyadri Diagnostics &amp; Hospital Network</span>
            <span aria-hidden="true">·</span>
            <span>Mumbai 4-Hospital Cohort</span>
            <span aria-hidden="true">·</span>
            <span>{DATASET_SUMMARY.studyWindow}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
            30-Day Patient Readmission Prediction at Pre-Discharge T-24h
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
            Built across {DATASET_SUMMARY.totalRawRows.toLocaleString('en-IN')} OPD, inpatient, laboratory, and GST-corrected billing records so ward teams intervene before discharge instead of reacting to emergency returns.
          </p>
        </div>
        <div className="text-left lg:text-right shrink-0">
          <div className="text-xs text-slate-500">Projected Network Savings</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-teal-800">
            ₹14.8 Cr / yr
          </div>
          <div className="text-xs text-slate-500">At optimal threshold p &ge; 0.34</div>
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Canonical Encounters</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            461,580
          </div>
          <div className="mt-1 text-xs text-slate-500">
            500,000 raw · 38,420 duplicate UHIDs merged
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Recall at 60% Precision</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            58.4% <span className="text-sm font-normal text-slate-500">val</span> / 57.1% <span className="text-sm font-normal text-slate-500">test</span>
          </div>
          <div className="mt-1 text-xs text-teal-800 font-medium">
            +142.3% relative lift vs 24.1% baseline
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Temporal Generalization</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            -2.2% <span className="text-sm font-normal text-slate-500">gap</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Test ROC-AUC 0.835 (val 0.842, -0.8% drift)
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Regional Calibration</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            &le; 0.008 <span className="text-sm font-normal text-slate-500">ECE</span>
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Thane Hub drift corrected 0.041 &rarr; 0.007
          </div>
        </div>
      </section>

      {/* Success Criteria Gate Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Clinical &amp; Business Success Gates
            </h2>
            <p className="text-xs text-slate-500">
              Verified on out-of-time Months 21–24 holdout (n = 80,777 encounters, zero patient overlap)
            </p>
          </div>
          <span className="text-xs font-medium text-teal-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            All 3 Deployment Gates Passed
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Success Gate</th>
                <th className="py-2.5 pr-4 font-medium">Requirement</th>
                <th className="py-2.5 pr-4 font-medium">Measured Result</th>
                <th className="py-2.5 text-right font-medium">Verification</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-700">
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Baseline Lift</td>
                <td className="py-3 pr-4">Beat baseline by &ge; 15% on Recall@60%Precision</td>
                <td className="py-3 pr-4 font-mono tabular-nums">58.4% vs 24.1% (+142.3% relative lift)</td>
                <td className="py-3 text-right font-medium text-teal-800">Passed</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Temporal Stability</td>
                <td className="py-3 pr-4">Test performance within 5% of Validation</td>
                <td className="py-3 pr-4 font-mono tabular-nums">57.1% Test vs 58.4% Val (-2.2% delta)</td>
                <td className="py-3 text-right font-medium text-teal-800">Passed</td>
              </tr>
              <tr>
                <td className="py-3 pr-4 font-medium text-slate-900">Top 5 Business Drivers</td>
                <td className="py-3 pr-4">Top SHAP drivers clinically &amp; operationally actionable</td>
                <td className="py-3 pr-4">Prior admit lag, 180d abnormal labs, NLP acuity, ICU/LOS, 90d OPD</td>
                <td className="py-3 text-right font-medium text-teal-800">Passed</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Interactive Notification Preference Toggle & Custom Threshold Alert Dispatch */}
      <AlertPreferencesPanel
        user={user}
        preference={alertPreference}
        onPreferenceChange={onAlertPreferenceChange}
        onSaved={onAlertPreferenceSaved}
        onRequireSignIn={onRequireSignIn}
      />

      {/* Interactive Patient Risk Tier Filtering Control & Intervention Queue */}
      <PatientRiskCohortFilter
        selectedTier={cohortTierFilter}
        onSelectTier={setCohortTierFilter}
        selectedBranch={cohortBranchFilter}
        onSelectBranch={setCohortBranchFilter}
        onInspectPatient={handleInspectPatient}
        alertPreference={alertPreference}
      />

      {/* Interactive Recharts Risk Score Distribution Histogram */}
      <RiskDistributionHistogram
        tierFilter={cohortTierFilter}
        onTierFilterChange={setCohortTierFilter}
      />

      {/* Interactive Bedside Vital Signs & Lab Panel Risk Calculator */}
      <BedsideVitalsCalculator
        user={user}
        alertPreference={alertPreference}
        onSaved={onAssessmentsChanged}
        onRequireSignIn={onRequireSignIn}
      />

      {/* Live Patient Risk Simulator + Local SHAP Waterfall */}
      <section ref={simulatorRef} className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Pre-Discharge Patient Risk Simulator (T-24h Live Inference)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Test real-time LightGBM + Isotonic scoring with unstructured free-text clinical notes and inspect local SHAP drivers.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-lg">
            {PATIENT_PRESETS.map((preset) => {
              const active = simInput.patientAlias === preset.input.patientAlias;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setSimInput(preset.input);
                    setSaveFeedback(null);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6">
          <div className="lg:col-span-5 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Patient Label
                </label>
                <input
                  type="text"
                  value={simInput.patientAlias}
                  onChange={(e) => setSimInput({ ...simInput, patientAlias: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Mumbai Hospital Branch
                </label>
                <select
                  value={simInput.hospitalBranch}
                  onChange={(e) =>
                    setSimInput({ ...simInput, hospitalBranch: e.target.value as HospitalBranch })
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                >
                  {BRANCHES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Free-Text Diagnosis / Physician Shorthand (NLP Parsed Live)
              </label>
              <textarea
                rows={2}
                value={simInput.diagnosisText}
                onChange={(e) => setSimInput({ ...simInput, diagnosisText: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>Extracted Clusters: {prediction.matchedKeywords.join(', ')}</span>
                <span className="font-mono tabular-nums">NLP Severity: {prediction.nlpSeverity.toFixed(2)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Days Since Last Admit</span>
                  <span className="font-mono tabular-nums text-slate-900">{simInput.daysSinceLastAdmission}d</span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={365}
                  value={simInput.daysSinceLastAdmission}
                  onChange={(e) =>
                    setSimInput({ ...simInput, daysSinceLastAdmission: Number(e.target.value) })
                  }
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">OPD Visits (90d)</span>
                  <span className="font-mono tabular-nums text-slate-900">{simInput.opdVisits90d}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={simInput.opdVisits90d}
                  onChange={(e) =>
                    setSimInput({ ...simInput, opdVisits90d: Number(e.target.value) })
                  }
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Abnormal Labs (180d)</span>
                  <span className="font-mono tabular-nums text-slate-900">{simInput.abnormalLabPanels180d}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={14}
                  value={simInput.abnormalLabPanels180d}
                  onChange={(e) =>
                    setSimInput({ ...simInput, abnormalLabPanels180d: Number(e.target.value) })
                  }
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">ICU / Total Stay Ratio</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {(simInput.icuHoursToLosRatio * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.05}
                  value={simInput.icuHoursToLosRatio}
                  onChange={(e) =>
                    setSimInput({ ...simInput, icuHoursToLosRatio: Number(e.target.value) })
                  }
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Patient Age</span>
                  <span className="font-mono tabular-nums text-slate-900">{simInput.age} yrs</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={92}
                  value={simInput.age}
                  onChange={(e) => setSimInput({ ...simInput, age: Number(e.target.value) })}
                  className="w-full accent-teal-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-700 font-medium">Creatinine (Lag-1)</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {simInput.creatinineMissing ? 'Missing' : `${simInput.priorCreatinineMgDl.toFixed(1)} mg/dL`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={4.5}
                  step={0.1}
                  disabled={simInput.creatinineMissing}
                  value={simInput.priorCreatinineMgDl}
                  onChange={(e) =>
                    setSimInput({ ...simInput, priorCreatinineMgDl: Number(e.target.value) })
                  }
                  className="w-full accent-teal-700"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={simInput.creatinineMissing}
                  onChange={(e) =>
                    setSimInput({ ...simInput, creatinineMissing: e.target.checked })
                  }
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>Simulate missing Day-0 Creatinine lab (MNAR flag)</span>
              </label>
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-col justify-between lg:border-l lg:border-slate-200 lg:pl-8">
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4 border-b border-slate-200">
                <div>
                  <div className="text-xs text-slate-500">
                    Calibrated 30-Day Readmission Risk · {simInput.hospitalBranch}
                  </div>
                  <div className="flex items-baseline gap-3 mt-1">
                    <span className={`text-3xl font-semibold font-mono tabular-nums ${tierStyles}`}>
                      {(prediction.calibratedProb * 100).toFixed(1)}%
                    </span>
                    <span className={`text-sm font-semibold ${tierStyles}`}>
                      {displayTierName} Risk Tier
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSaveAssessment}
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? 'Saving...' : user ? 'Save Scenario' : 'Sign In to Save'}
                </button>
              </div>

              <div className="py-3 border-b border-slate-200 text-sm">
                <span className="text-xs text-slate-500 block mb-0.5">Recommended Ward Action</span>
                <span className="font-medium text-slate-900">{prediction.recommendedAction}</span>
                {alertPreference.alertsEnabled &&
                  (alertPreference.hospitalScope === 'All Hospitals' ||
                    alertPreference.hospitalScope === simInput.hospitalBranch) &&
                  prediction.calibratedProb >= alertPreference.highRiskThreshold && (
                    <p className="mt-1.5 text-xs font-medium text-red-700">
                      Triggers immediate {alertPreference.dispatchChannel} alert (&ge;{' '}
                      {Math.round(alertPreference.highRiskThreshold * 100)}% custom threshold).
                    </p>
                  )}
              </div>

              {saveFeedback && (
                <p className="mt-3 text-xs text-teal-800 font-medium">{saveFeedback}</p>
              )}

              <div className="mt-5">
                <h3 className="text-xs font-semibold text-slate-700 mb-3">
                  Local SHAP Feature Attribution
                </h3>
                <ShapWaterfallChart
                  finalProbPct={prediction.calibratedProb * 100}
                  items={prediction.contributions.map((c) => ({
                    label: c.label,
                    valueDisplay: c.valueDisplay,
                    deltaPct: c.probDeltaPct,
                  }))}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Saved Cloud Assessments Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Saved Clinical Risk Assessments
            </h2>
            <p className="text-xs text-slate-500">
              Persisted to your private Firestore clinical workspace · Filtered by {cohortTierFilter === 'All' ? 'All Tiers' : `${cohortTierFilter} Risk Tier`}
            </p>
          </div>
          {!user && (
            <button
              type="button"
              onClick={onRequireSignIn}
              className="px-3 py-1.5 text-xs font-medium text-teal-800 border border-teal-700/30 rounded-lg hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0"
            >
              Sign in with Google to Sync
            </button>
          )}
        </div>

        {!user ? (
          <p className="py-6 text-sm text-slate-500">
            Sign in with Google in the top bar to save and review patient simulation records across sessions.
          </p>
        ) : filteredSavedAssessments.length === 0 ? (
          <p className="py-6 text-sm text-slate-500">
            {savedAssessments.length === 0
              ? 'No saved assessments yet. Adjust the simulator or bedside calculator above and click Save to record a case.'
              : `No saved assessments in the ${cohortTierFilter} Risk tier. Switch the risk tier filter above to All to view all ${savedAssessments.length} records.`}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Patient</th>
                  <th className="py-2.5 pr-4 font-medium">Hospital</th>
                  <th className="py-2.5 pr-4 font-medium">Diagnosis Note</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Risk</th>
                  <th className="py-2.5 pr-4 font-medium">Top SHAP Driver</th>
                  <th className="py-2.5 text-right font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSavedAssessments.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{item.patientAlias}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{item.hospitalBranch}</td>
                    <td className="py-2.5 pr-4 text-slate-600 max-w-xs truncate">{item.diagnosisText}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {(item.predictedProb * 100).toFixed(1)}% · {item.riskTier === 'Elevated' ? 'Moderate' : item.riskTier}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">{item.topDriver}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteAssessment(item.id)}
                        aria-label={`Delete ${item.patientAlias}`}
                        className="p-1.5 text-slate-400 hover:text-red-700 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
