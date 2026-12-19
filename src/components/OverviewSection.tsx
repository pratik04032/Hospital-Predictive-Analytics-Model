import { useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { ArrowRight, Building2, Sparkles, Trash2, Save, CheckCircle2 } from 'lucide-react';
import {
  DATASET_SUMMARY,
  HOSPITAL_COHORTS,
  MONTHLY_READMISSION_TRENDS,
  type PatientCohortRecord,
} from '../data/analyticsData';
import {
  computeOperationsPlan,
  predictReadmissionRisk,
  type PatientSimulationInput,
} from '../lib/modelInference';
import {
  fetchAiPatientBrief,
  type AiPatientBriefResponse,
} from '../lib/aiClient';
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
import { CountUpNumber } from './CountUpNumber';
import { LosRiskScatterPlot } from './LosRiskScatterPlot';
import { DischargeReadinessChecklist } from './DischargeReadinessChecklist';
import { RegionalFairnessComparison } from './RegionalFairnessComparison';
import { KpiReadmissionSparkline } from './KpiReadmissionSparkline';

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

interface TriageMetricSnapshot {
  tier: CohortTierFilter;
  chipLabel: 'All' | 'Emergency' | 'Urgent' | 'Routine';
  chipDetail: string;
  encounters: number;
  encountersSub: string;
  primaryMetricLabel: string;
  valPct: number;
  testPct: number;
  liftText: string;
  thirdLabel: string;
  thirdValue: number;
  thirdUnit: string;
  thirdSub: string;
  fourthLabel: string;
  fourthPrefix: string;
  fourthValue: number;
  fourthDecimals: number;
  fourthUnit: string;
  fourthSub: string;
  savingsCr: number;
  savingsSub: string;
}

const TRIAGE_METRICS: Record<CohortTierFilter, TriageMetricSnapshot> = {
  All: {
    tier: 'All',
    chipLabel: 'All',
    chipDetail: '461,580',
    encounters: 461580,
    encountersSub: '500,000 raw · 38,420 duplicate UHIDs merged',
    primaryMetricLabel: 'Recall at 60% Precision',
    valPct: 58.4,
    testPct: 57.1,
    liftText: '+142.3% relative lift vs 24.1% baseline',
    thirdLabel: 'Temporal Generalization',
    thirdValue: -2.2,
    thirdUnit: 'gap',
    thirdSub: 'Test ROC-AUC 0.835 (val 0.842, -0.8% drift)',
    fourthLabel: 'Regional Calibration',
    fourthPrefix: '≤ ',
    fourthValue: 0.008,
    fourthDecimals: 3,
    fourthUnit: 'ECE',
    fourthSub: 'Thane Hub drift corrected 0.041 → 0.007',
    savingsCr: 14.8,
    savingsSub: 'At optimal threshold p >= 0.34',
  },
  High: {
    tier: 'High',
    chipLabel: 'Emergency',
    chipDetail: '7.8%',
    encounters: 36190,
    encountersSub: 'High Risk p >= 55% · 48h bed & nurse escalation',
    primaryMetricLabel: 'Emergency Capture Recall',
    valPct: 72.4,
    testPct: 71.1,
    liftText: '64.2% positive predictive accuracy in holdout',
    thirdLabel: 'Step-Down Bed SLA',
    thirdValue: 48.0,
    thirdUnit: 'hrs',
    thirdSub: 'Immediate transitional nurse + Day-3 home BMP',
    fourthLabel: 'Preventable Return Rate',
    fourthPrefix: '',
    fourthValue: 29.4,
    fourthDecimals: 1,
    fourthUnit: '%',
    fourthSub: 'Observed 30-day readmission baseline without triage',
    savingsCr: 8.9,
    savingsSub: '60% of total preventable network savings',
  },
  Moderate: {
    tier: 'Moderate',
    chipLabel: 'Urgent',
    chipDetail: '13.9%',
    encounters: 64290,
    encountersSub: 'Moderate Risk 34–54.9% · Pharmacist & OPD queue',
    primaryMetricLabel: 'Urgent Cohort Recall',
    valPct: 53.6,
    testPct: 52.4,
    liftText: 'Priority Day-5 OPD & medication reconciliation',
    thirdLabel: 'OPD Follow-Up SLA',
    thirdValue: 5.0,
    thirdUnit: 'days',
    thirdSub: 'Targeted tele-call + lab panel repeat window',
    fourthLabel: 'Observed Return Rate',
    fourthPrefix: '',
    fourthValue: 17.8,
    fourthDecimals: 1,
    fourthUnit: '%',
    fourthSub: 'Reduced 31% via Day-5 pharmacist med-rec',
    savingsCr: 4.6,
    savingsSub: 'From avoiding acute ED bounce-backs',
  },
  Low: {
    tier: 'Low',
    chipLabel: 'Routine',
    chipDetail: '78.2%',
    encounters: 361100,
    encountersSub: 'Low Risk p < 34% · Automated WhatsApp follow-up',
    primaryMetricLabel: 'Negative Predictive Value',
    valPct: 94.1,
    testPct: 93.8,
    liftText: 'Safe early discharge clearance across 4 hubs',
    thirdLabel: 'Automated Check SLA',
    thirdValue: 7.0,
    thirdUnit: 'days',
    thirdSub: 'Zero nurse FTE load; digital symptom check',
    fourthLabel: 'Observed Return Rate',
    fourthPrefix: '',
    fourthValue: 6.1,
    fourthDecimals: 1,
    fourthUnit: '%',
    fourthSub: 'Routine care pathway baseline across branches',
    savingsCr: 1.3,
    savingsSub: 'Saved nursing triage hours reallocated',
  },
};

interface OverviewSectionProps {
  user: User | null;
  savedAssessments: SavedRiskAssessment[];
  alertPreference: AlertPreference;
  onAlertPreferenceChange: (next: AlertPreference) => void;
  onAlertPreferenceSaved: () => Promise<void>;
  onAssessmentsChanged: () => Promise<void>;
  onRequireSignIn: () => void;
  selectedBranch?: 'All Hospitals' | HospitalBranch;
  onSelectBranch?: (branch: 'All Hospitals' | HospitalBranch) => void;
  onOpenOperations?: () => void;
}

export function OverviewSection({
  user,
  savedAssessments,
  alertPreference,
  onAlertPreferenceChange,
  onAlertPreferenceSaved,
  onAssessmentsChanged,
  onRequireSignIn,
  selectedBranch,
  onSelectBranch,
  onOpenOperations,
}: OverviewSectionProps) {
  const [simInput, setSimInput] = useState<PatientSimulationInput>(PATIENT_PRESETS[0].input);
  const [cohortTierFilter, setCohortTierFilter] = useState<CohortTierFilter>('All');
  const [internalBranchFilter, setInternalBranchFilter] = useState<
    'All Hospitals' | HospitalBranch
  >('All Hospitals');
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [aiBrief, setAiBrief] = useState<AiPatientBriefResponse | null>(null);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState<string | null>(null);
  const simulatorRef = useRef<HTMLElement | null>(null);

  const cohortBranchFilter = selectedBranch ?? internalBranchFilter;

  function handleBranchChange(nextBranch: 'All Hospitals' | HospitalBranch) {
    if (onSelectBranch) {
      onSelectBranch(nextBranch);
    } else {
      setInternalBranchFilter(nextBranch);
    }
    if (nextBranch !== 'All Hospitals') {
      setSimInput((prev) =>
        prev.hospitalBranch === nextBranch ? prev : { ...prev, hospitalBranch: nextBranch },
      );
    }
  }

  const activeHospitalCohort = useMemo(
    () =>
      cohortBranchFilter === 'All Hospitals'
        ? null
        : HOSPITAL_COHORTS.find((h) => h.branch === cohortBranchFilter) ?? null,
    [cohortBranchFilter],
  );

  const opsPlan = useMemo(
    () => computeOperationsPlan(cohortBranchFilter, 0.34),
    [cohortBranchFilter],
  );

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
    setAiBrief(null);
    setAiBriefError(null);
    simulatorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function handleGenerateAiBrief() {
    setAiBriefLoading(true);
    setAiBriefError(null);
    try {
      const brief = await fetchAiPatientBrief({
        patient: simInput,
        prediction,
      });
      setAiBrief(brief);
    } catch (err) {
      setAiBriefError(
        err instanceof Error ? err.message : 'Unable to generate AI handover brief.',
      );
    } finally {
      setAiBriefLoading(false);
    }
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

  const activeMetrics = TRIAGE_METRICS[cohortTierFilter];
  const branchShare = activeHospitalCohort
    ? activeHospitalCohort.canonicalEncounters / DATASET_SUMMARY.canonicalEncounters
    : 1;
  const scopedEncounters = activeHospitalCohort
    ? Math.round(activeMetrics.encounters * branchShare)
    : activeMetrics.encounters;
  const scopedSavingsCr = activeHospitalCohort
    ? Number((activeMetrics.savingsCr * branchShare).toFixed(1))
    : activeMetrics.savingsCr;
  const scopedEncountersSub = activeHospitalCohort
    ? `${activeHospitalCohort.branch} · ${(activeHospitalCohort.readmissionRate30d * 100).toFixed(1)}% baseline 30d readmission`
    : activeMetrics.encountersSub;

  const sparklineSeries = useMemo(() => {
    const readmitPoints = MONTHLY_READMISSION_TRENDS.map((pt) => {
      if (cohortTierFilter === 'High') {
        const branchOffset =
          cohortBranchFilter === 'Bandra West'
            ? 1.4
            : cohortBranchFilter === 'Thane Hub'
              ? -1.2
              : 0;
        return { label: pt.month, value: Number((pt.highRiskRatePct + branchOffset).toFixed(1)) };
      }
      if (cohortTierFilter === 'Moderate') {
        return { label: pt.month, value: pt.moderateRiskRatePct };
      }
      if (cohortTierFilter === 'Low') {
        return { label: pt.month, value: pt.lowRiskRatePct };
      }
      if (cohortBranchFilter === 'Bandra West') return { label: pt.month, value: pt.bandraWestPct };
      if (cohortBranchFilter === 'Andheri East') return { label: pt.month, value: pt.andheriEastPct };
      if (cohortBranchFilter === 'Dadar Central') return { label: pt.month, value: pt.dadarCentralPct };
      if (cohortBranchFilter === 'Thane Hub') return { label: pt.month, value: pt.thaneHubPct };
      return { label: pt.month, value: pt.networkRatePct };
    });

    const branchOverlays =
      cohortBranchFilter === 'All Hospitals' && cohortTierFilter === 'All'
        ? [
            {
              name: 'BW',
              stroke: '#0284c7',
              values: MONTHLY_READMISSION_TRENDS.map((pt) => pt.bandraWestPct),
            },
            {
              name: 'DC',
              stroke: '#d97706',
              values: MONTHLY_READMISSION_TRENDS.map((pt) => pt.dadarCentralPct),
            },
            {
              name: 'AE',
              stroke: '#64748b',
              values: MONTHLY_READMISSION_TRENDS.map((pt) => pt.andheriEastPct),
            },
            {
              name: 'TH',
              stroke: '#059669',
              values: MONTHLY_READMISSION_TRENDS.map((pt) => pt.thaneHubPct),
            },
          ]
        : undefined;

    const tierRecallScale =
      cohortTierFilter === 'High'
        ? 1.24
        : cohortTierFilter === 'Moderate'
          ? 0.92
          : cohortTierFilter === 'Low'
            ? 1.61
            : 1.0;

    const recallPoints = MONTHLY_READMISSION_TRENDS.map((pt) => ({
      label: pt.month,
      value: Number(Math.min(96.5, pt.recallAt60PrecPct * tierRecallScale).toFixed(1)),
    }));

    const aucShift =
      cohortBranchFilter === 'Bandra West'
        ? 0.005
        : cohortBranchFilter === 'Thane Hub'
          ? -0.008
          : 0;
    const rocAucPoints = MONTHLY_READMISSION_TRENDS.map((pt) => ({
      label: pt.month,
      value: Number((pt.rocAuc + aucShift).toFixed(3)),
    }));

    const calibrationOrReturnPoints = MONTHLY_READMISSION_TRENDS.map((pt) => {
      if (cohortTierFilter === 'All') {
        const eceScale = cohortBranchFilter === 'Thane Hub' ? 1.15 : 1.0;
        return { label: pt.month, value: Number((pt.calibrationEce * eceScale).toFixed(3)) };
      }
      if (cohortTierFilter === 'High') return { label: pt.month, value: pt.highRiskRatePct };
      if (cohortTierFilter === 'Moderate') return { label: pt.month, value: pt.moderateRiskRatePct };
      return { label: pt.month, value: pt.lowRiskRatePct };
    });

    return {
      readmitPoints,
      branchOverlays,
      recallPoints,
      rocAucPoints,
      calibrationOrReturnPoints,
    };
  }, [cohortBranchFilter, cohortTierFilter]);

  return (
    <div className="space-y-8">
      {/* Editorial Intro + Interactive Hospital Scope Filter */}
      <section className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="max-w-3xl">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
            <span>Sahyadri Diagnostics &amp; Hospital Network</span>
            <span aria-hidden="true">·</span>
            <span className={activeHospitalCohort ? 'font-medium text-teal-800' : ''}>
              {activeHospitalCohort
                ? `${activeHospitalCohort.branch} (${activeHospitalCohort.zone})`
                : 'Mumbai 4-Hospital Cohort'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{DATASET_SUMMARY.studyWindow}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
            30-Day Patient Readmission Prediction at Pre-Discharge T-24h
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 leading-relaxed">
            Built across{' '}
            {(activeHospitalCohort
              ? activeHospitalCohort.rawRecords
              : DATASET_SUMMARY.totalRawRows
            ).toLocaleString('en-IN')}{' '}
            OPD, inpatient, laboratory, and GST-corrected billing records so{' '}
            {activeHospitalCohort ? `${activeHospitalCohort.branch} ward teams` : 'ward teams'}{' '}
            intervene before discharge instead of reacting to emergency returns.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end gap-4 shrink-0">
          <div className="w-full sm:w-auto">
            <label
              htmlFor="overview-hospital-filter"
              className="flex items-center lg:justify-end gap-1.5 text-[11px] font-medium text-slate-500 mb-1"
            >
              <Building2 className="w-3.5 h-3.5 text-teal-700" />
              <span>Scope Facility Across Overview</span>
            </label>
            <div className="flex items-center gap-2">
              <select
                id="overview-hospital-filter"
                aria-label="Filter Overview by Mumbai hospital facility"
                value={cohortBranchFilter}
                onChange={(e) =>
                  handleBranchChange(e.target.value as 'All Hospitals' | HospitalBranch)
                }
                className="w-full sm:w-56 px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-900 shadow-xs focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                <option value="All Hospitals">All Hospitals (4 Facilities)</option>
                <option value="Bandra West">Bandra West</option>
                <option value="Andheri East">Andheri East</option>
                <option value="Dadar Central">Dadar Central</option>
                <option value="Thane Hub">Thane Hub</option>
              </select>
              {cohortBranchFilter !== 'All Hospitals' && (
                <button
                  type="button"
                  onClick={() => handleBranchChange('All Hospitals')}
                  className="px-2.5 py-2 text-xs font-medium text-teal-800 bg-teal-50/80 border border-teal-200 rounded-lg hover:bg-teal-100/70 transition-colors whitespace-nowrap shrink-0"
                >
                  All 4
                </button>
              )}
            </div>
          </div>

          <div className="text-left lg:text-right">
            <div className="text-xs text-slate-500">
              {activeHospitalCohort
                ? `${activeHospitalCohort.branch} · ${
                    cohortTierFilter === 'All'
                      ? 'Projected Annual Savings'
                      : `${activeMetrics.chipLabel} Savings`
                  }`
                : cohortTierFilter === 'All'
                  ? 'Projected Network Savings'
                  : `${activeMetrics.chipLabel} Triage Savings`}
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums text-teal-800">
              <CountUpNumber
                key={`savings-${cohortTierFilter}-${cohortBranchFilter}`}
                value={scopedSavingsCr}
                decimals={1}
                prefix="₹"
                suffix=" Cr / yr"
                durationMs={750}
              />
            </div>
            <div className="text-xs text-slate-500">{activeMetrics.savingsSub}</div>
          </div>
        </div>
      </section>

      {/* Patient Metrics Toolbar with Quick-Filter Triage Urgency Chips */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-slate-700 whitespace-nowrap shrink-0">
              Patient Triage Urgency:
            </span>
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Quick-filter patient metrics by triage urgency"
            >
              {(
                [
                  {
                    tier: 'All',
                    label: 'All Patients',
                    meta: '461,580',
                    activeClass: 'bg-slate-900 text-white border-slate-900',
                    idleClass: 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100',
                  },
                  {
                    tier: 'High',
                    label: 'Emergency',
                    meta: 'p >= 55%',
                    activeClass: 'bg-red-700 text-white border-red-700',
                    idleClass:
                      'bg-red-50/70 text-red-800 border-red-200 hover:bg-red-100/70',
                  },
                  {
                    tier: 'Moderate',
                    label: 'Urgent',
                    meta: '34–54.9%',
                    activeClass: 'bg-amber-600 text-white border-amber-600',
                    idleClass:
                      'bg-amber-50/70 text-amber-800 border-amber-200 hover:bg-amber-100/70',
                  },
                  {
                    tier: 'Low',
                    label: 'Routine',
                    meta: 'p < 34%',
                    activeClass: 'bg-teal-700 text-white border-teal-700',
                    idleClass:
                      'bg-teal-50/70 text-teal-800 border-teal-200 hover:bg-teal-100/70',
                  },
                ] as const
              ).map((chip) => {
                const isActive = cohortTierFilter === chip.tier;
                return (
                  <button
                    key={chip.tier}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() =>
                      setCohortTierFilter(
                        isActive && chip.tier !== 'All' ? 'All' : chip.tier,
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      isActive ? chip.activeClass : chip.idleClass
                    }`}
                  >
                    <span>{chip.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive ? 'text-white/85' : 'opacity-75'
                      }`}
                    >
                      {chip.meta}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-slate-500">
            <span>
              Viewing:{' '}
              <strong className="text-slate-900 font-medium">
                {cohortBranchFilter === 'All Hospitals' ? 'All 4 Facilities' : cohortBranchFilter} ·{' '}
                {activeMetrics.chipLabel === 'All'
                  ? 'All Triage Cohorts'
                  : `${activeMetrics.chipLabel} Urgency`}
              </strong>
            </span>
            {(cohortTierFilter !== 'All' || cohortBranchFilter !== 'All Hospitals') && (
              <button
                type="button"
                onClick={() => {
                  setCohortTierFilter('All');
                  handleBranchChange('All Hospitals');
                }}
                className="text-xs font-medium text-teal-800 hover:underline whitespace-nowrap shrink-0"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* 4-Column KPI Strip with Historical Monthly Trend Sparklines */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs text-slate-500">Canonical Encounters</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                <CountUpNumber
                  key={`enc-${cohortTierFilter}-${cohortBranchFilter}`}
                  value={scopedEncounters}
                  useLocale
                  locale="en-US"
                  durationMs={850}
                />
              </div>
              <div className="mt-1 text-xs text-slate-500">{scopedEncountersSub}</div>
            </div>

            <KpiReadmissionSparkline
              title={
                cohortBranchFilter === 'All Hospitals'
                  ? '30d Readmit Trajectory (4 Hubs)'
                  : `${cohortBranchFilter} 30d Readmit Trend`
              }
              points={sparklineSeries.readmitPoints}
              overlays={sparklineSeries.branchOverlays}
              decimals={1}
              suffix="%"
              accentTone={
                cohortTierFilter === 'High'
                  ? 'red'
                  : cohortTierFilter === 'Moderate'
                    ? 'amber'
                    : 'teal'
              }
              lowerIsBetter
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs text-slate-500">{activeMetrics.primaryMetricLabel}</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                <CountUpNumber
                  key={`val-${cohortTierFilter}-${cohortBranchFilter}`}
                  value={activeMetrics.valPct}
                  decimals={1}
                  suffix="%"
                  durationMs={850}
                  delayMs={40}
                />{' '}
                <span className="text-sm font-normal text-slate-500">val</span> /{' '}
                <CountUpNumber
                  key={`test-${cohortTierFilter}-${cohortBranchFilter}`}
                  value={activeMetrics.testPct}
                  decimals={1}
                  suffix="%"
                  durationMs={850}
                  delayMs={80}
                />{' '}
                <span className="text-sm font-normal text-slate-500">test</span>
              </div>
              <div className="mt-1 text-xs text-teal-800 font-medium">{activeMetrics.liftText}</div>
            </div>

            <KpiReadmissionSparkline
              title={
                cohortTierFilter === 'Low'
                  ? 'Monthly NPV Trajectory'
                  : 'Monthly Capture Recall Trajectory'
              }
              points={sparklineSeries.recallPoints}
              decimals={1}
              suffix="%"
              accentTone="teal"
              lowerIsBetter={false}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs text-slate-500">{activeMetrics.thirdLabel}</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                <CountUpNumber
                  key={`third-${cohortTierFilter}-${cohortBranchFilter}`}
                  value={activeMetrics.thirdValue}
                  decimals={cohortTierFilter === 'All' ? 1 : 0}
                  suffix={cohortTierFilter === 'All' ? '%' : ''}
                  durationMs={800}
                  delayMs={90}
                />{' '}
                <span className="text-sm font-normal text-slate-500">{activeMetrics.thirdUnit}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">{activeMetrics.thirdSub}</div>
            </div>

            <KpiReadmissionSparkline
              title="Monthly ROC-AUC Stability"
              points={sparklineSeries.rocAucPoints}
              decimals={3}
              suffix=""
              accentTone="slate"
              lowerIsBetter={false}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between">
            <div>
              <div className="text-xs text-slate-500">{activeMetrics.fourthLabel}</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {activeMetrics.fourthPrefix}
                <CountUpNumber
                  key={`fourth-${cohortTierFilter}-${cohortBranchFilter}`}
                  value={activeMetrics.fourthValue}
                  decimals={activeMetrics.fourthDecimals}
                  durationMs={800}
                  delayMs={120}
                />{' '}
                <span className="text-sm font-normal text-slate-500">{activeMetrics.fourthUnit}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">{activeMetrics.fourthSub}</div>
            </div>

            <KpiReadmissionSparkline
              title={
                cohortTierFilter === 'All'
                  ? 'Monthly Calibration Drift (ECE)'
                  : `${activeMetrics.chipLabel} Cohort Return Rate`
              }
              points={sparklineSeries.calibrationOrReturnPoints}
              decimals={cohortTierFilter === 'All' ? 3 : 1}
              suffix={cohortTierFilter === 'All' ? '' : '%'}
              accentTone={
                cohortTierFilter === 'High'
                  ? 'red'
                  : cohortTierFilter === 'Moderate'
                    ? 'amber'
                    : 'teal'
              }
              lowerIsBetter
            />
          </div>
        </div>

        {/* Facility-Scoped Bed Planning & Staffing Allocation Strip */}
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Daily Bed &amp; Discharge Capacity Plan ·{' '}
                {cohortBranchFilter === 'All Hospitals' ? 'All 4 Mumbai Facilities' : cohortBranchFilter}
              </h2>
              <p className="text-xs text-slate-500">
                Operational staffing and step-down bed allocation at operating threshold p &ge; 0.34 (synced with Operations)
              </p>
            </div>
            {onOpenOperations && (
              <button
                type="button"
                onClick={onOpenOperations}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:text-teal-900 whitespace-nowrap shrink-0"
              >
                <span>Open Full Bed Planner</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 pt-3">
            <div>
              <div className="text-[11px] text-slate-500">Daily Discharges</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                <CountUpNumber
                  key={`bed-disc-${cohortBranchFilter}`}
                  value={opsPlan.dailyDischarges}
                  durationMs={650}
                />{' '}
                <span className="text-xs font-normal text-slate-500">/ day</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Flagged Cases (p &ge; 34%)</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                <CountUpNumber
                  key={`bed-flag-${cohortBranchFilter}`}
                  value={opsPlan.dailyFlaggedPatients}
                  durationMs={650}
                />{' '}
                <span className="text-xs font-normal text-slate-500">/ day</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Step-Down Buffer Beds</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-teal-800">
                <CountUpNumber
                  key={`bed-res-${cohortBranchFilter}`}
                  value={opsPlan.bufferBedsReserved}
                  durationMs={650}
                />{' '}
                <span className="text-xs font-normal text-slate-500">beds</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Transitional Nurse FTEs</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900">
                <CountUpNumber
                  key={`bed-fte-${cohortBranchFilter}`}
                  value={opsPlan.nurseFtesAllocated}
                  decimals={1}
                  durationMs={650}
                />{' '}
                <span className="text-xs font-normal text-slate-500">FTE</span>
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">Prevented Readmissions</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-teal-800">
                <CountUpNumber
                  key={`bed-prev-${cohortBranchFilter}`}
                  value={opsPlan.monthlyPreventedReadmissions}
                  durationMs={650}
                />{' '}
                <span className="text-xs font-normal text-slate-500">/ mo</span>
              </div>
            </div>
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
        onSelectBranch={handleBranchChange}
        onInspectPatient={handleInspectPatient}
        alertPreference={alertPreference}
      />

      {/* Interactive Recharts Risk Score Distribution Histogram */}
      <RiskDistributionHistogram
        tierFilter={cohortTierFilter}
        onTierFilterChange={setCohortTierFilter}
        hospitalFilter={cohortBranchFilter}
        onHospitalFilterChange={handleBranchChange}
      />

      {/* Interactive Recharts Length of Stay vs. Readmission Probability Cross-Tabulation Scatter Plot */}
      <LosRiskScatterPlot
        tierFilter={cohortTierFilter}
        alertPreference={alertPreference}
        hospitalFilter={cohortBranchFilter}
        onHospitalFilterChange={handleBranchChange}
      />

      {/* Regional Fairness & Comparative Performance Breakdown (4-Hospital Table + Calibration Curves) */}
      <RegionalFairnessComparison
        selectedBranch={cohortBranchFilter}
        onSelectBranch={handleBranchChange}
      />

      {/* Interactive Bedside Vital Signs & Lab Panel Risk Calculator */}
      <BedsideVitalsCalculator
        user={user}
        alertPreference={alertPreference}
        selectedBranch={cohortBranchFilter}
        onSaved={onAssessmentsChanged}
        onRequireSignIn={onRequireSignIn}
      />

      {/* Interactive Pre-Discharge Readiness Checklist */}
      <DischargeReadinessChecklist
        patientAlias={simInput.patientAlias}
        hospitalBranch={simInput.hospitalBranch}
        predictedProb={prediction.calibratedProb}
        riskTier={prediction.riskTier}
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
                    setAiBrief(null);
                    setAiBriefError(null);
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
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateAiBrief}
                    disabled={aiBriefLoading}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-teal-800 border border-teal-700/30 bg-teal-50/70 rounded-lg hover:bg-teal-100/70 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiBriefLoading ? 'Generating Brief...' : 'AI Cost & Workload Brief'}
                  </button>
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

              {aiBriefError && (
                <div className="mt-3 border border-red-200 bg-red-50/70 rounded-lg px-3 py-2 text-xs text-red-800">
                  {aiBriefError}
                </div>
              )}

              {aiBrief && (
                <div className="mt-4 bg-slate-50/80 border border-slate-200 rounded-lg p-3.5 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-teal-800">
                      <Sparkles className="w-3.5 h-3.5" />
                      AI Pre-Discharge Clinical &amp; Cost Brief
                    </span>
                    <span className="font-mono tabular-nums text-slate-700">
                      Exposure ₹{aiBrief.costExposureInr.toLocaleString('en-IN')} · Net Save{' '}
                      <strong className="text-teal-800">
                        ₹{aiBrief.estimatedNetSaveInr.toLocaleString('en-IN')}
                      </strong>
                    </span>
                  </div>
                  <p className="text-slate-800 leading-relaxed">{aiBrief.clinicalBrief}</p>
                  <div className="text-slate-700">
                    <strong className="text-slate-900">Physician Workload Delegation:</strong>{' '}
                    {aiBrief.physicianWorkloadNote}
                  </div>
                  <ul className="space-y-1 text-slate-700 pt-1">
                    {aiBrief.priorityActions.map((act, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="font-mono text-teal-800 font-semibold">{i + 1}.</span>
                        <span>{act}</span>
                      </li>
                    ))}
                  </ul>
                </div>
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
              Persisted to your private Firestore clinical workspace · Filtered by{' '}
              {cohortBranchFilter === 'All Hospitals' ? 'All Hospitals' : cohortBranchFilter} ·{' '}
              {cohortTierFilter === 'All' ? 'All Tiers' : `${cohortTierFilter} Risk Tier`}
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
              : `No saved assessments match ${
                  cohortBranchFilter === 'All Hospitals' ? 'all hospitals' : cohortBranchFilter
                } and ${
                  cohortTierFilter === 'All' ? 'all risk tiers' : `${cohortTierFilter} Risk`
                }. Reset filters above to view all ${savedAssessments.length} records.`}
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
