import type { HospitalBranch } from './firebase';
import { HOSPITAL_COHORTS } from '../data/analyticsData';

export interface PatientSimulationInput {
  patientAlias: string;
  hospitalBranch: HospitalBranch;
  age: number;
  diagnosisText: string;
  daysSinceLastAdmission: number;
  opdVisits90d: number;
  abnormalLabPanels180d: number;
  abnormalToTotalRatio: number;
  icuHoursToLosRatio: number;
  priorCreatinineMgDl: number;
  netBillInr: number;
  creatinineMissing: boolean;
}

export interface ShapContribution {
  feature: string;
  label: string;
  valueDisplay: string;
  shapLogOdds: number;
  probDeltaPct: number;
}

export interface PatientPredictionResult {
  rawLogOdds: number;
  uncalibratedProb: number;
  calibratedProb: number;
  riskTier: 'High' | 'Elevated' | 'Low';
  nlpSeverity: number;
  matchedKeywords: string[];
  recommendedAction: string;
  topDriver: string;
  contributions: ShapContribution[];
}

const NLP_LEXICON: { pattern: RegExp; label: string; weight: number }[] = [
  { pattern: /\b(adhf|heart failure|chf|orthopnoea|ef\s*<?\s*35|bnp)\b/i, label: 'Heart Failure / ADHF', weight: 0.34 },
  { pattern: /\b(ckd|aki|renal|creatinine|egfr|dialysis)\b/i, label: 'Renal Impairment (CKD/AKI)', weight: 0.27 },
  { pattern: /\b(sepsis|septic|bacteremia|shock)\b/i, label: 'Sepsis / Systemic Infection', weight: 0.32 },
  { pattern: /\b(cabg|post-op|sternal|ssi|revascularization|stent)\b/i, label: 'Post-Surgical / Cardiac Procedure', weight: 0.24 },
  { pattern: /\b(copd|hypercapnia|hypoxia|spo2|pneumonia|cap|sob)\b/i, label: 'Pulmonary / Hypoxia', weight: 0.22 },
  { pattern: /\b(t2dm|diabetic|hba1c|dka|uncontrolled)\b/i, label: 'Uncontrolled Diabetes', weight: 0.17 },
  { pattern: /\b(stroke|cva|hemiparesis|tia)\b/i, label: 'Cerebrovascular Event', weight: 0.23 },
  { pattern: /\b(dengue|malaria|typhoid|viral|stable|elective)\b/i, label: 'Acute Self-Limiting / Elective', weight: -0.14 },
];

export function extractClinicalNlp(diagnosisText: string): {
  severity: number;
  matchedKeywords: string[];
} {
  let score = 0.32;
  const matchedKeywords: string[] = [];
  for (const rule of NLP_LEXICON) {
    if (rule.pattern.test(diagnosisText)) {
      score += rule.weight;
      matchedKeywords.push(rule.label);
    }
  }
  const clamped = Math.min(0.96, Math.max(0.12, Number(score.toFixed(2))));
  return {
    severity: clamped,
    matchedKeywords: matchedKeywords.length ? matchedKeywords : ['General Inpatient Note'],
  };
}

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}

function applyIsotonicCalibration(rawProb: number, branch: HospitalBranch): number {
  const branchShift = branch === 'Thane Hub' ? 0.018 : branch === 'Bandra West' ? 0.004 : 0.0;
  const adjusted = Math.min(0.96, Math.max(0.02, rawProb * 1.04 + branchShift));
  return Number(adjusted.toFixed(4));
}

export function predictReadmissionRisk(input: PatientSimulationInput): PatientPredictionResult {
  const baseLogOdds = -1.766;
  const nlp = extractClinicalNlp(input.diagnosisText);

  const lagShap =
    input.daysSinceLastAdmission <= 14
      ? 0.92
      : input.daysSinceLastAdmission <= 30
        ? 0.61
        : input.daysSinceLastAdmission <= 60
          ? 0.24
          : input.daysSinceLastAdmission <= 120
            ? -0.08
            : -0.34;

  const abnormalPanelsShap = Math.min(0.85, Math.max(-0.28, (input.abnormalLabPanels180d - 2.4) * 0.11));
  const nlpShap = (nlp.severity - 0.45) * 1.45;
  const icuShap = (input.icuHoursToLosRatio - 0.14) * 1.35;
  const opdShap =
    input.opdVisits90d === 0
      ? 0.06
      : input.opdVisits90d <= 2
        ? -0.22
        : Math.min(0.72, (input.opdVisits90d - 2.5) * 0.16);
  const labRatioShap = (input.abnormalToTotalRatio - 0.24) * 0.92;
  const creatShap = input.creatinineMissing
    ? 0.22
    : Math.min(0.68, Math.max(-0.18, (input.priorCreatinineMgDl - 1.1) * 0.44));
  const ageShap = Math.min(0.45, Math.max(-0.28, (input.age - 54) * 0.015));
  const billShap = Math.min(0.24, Math.max(-0.12, ((input.netBillInr - 45000) / 100000) * 0.18));

  const rawContributions: ShapContribution[] = [
    {
      feature: 'days_since_last_admission_lag1',
      label: 'Days Since Last Admit (Lag-1)',
      valueDisplay: `${input.daysSinceLastAdmission} days`,
      shapLogOdds: lagShap,
      probDeltaPct: 0,
    },
    {
      feature: 'abnormal_lab_panels_rolling_180d',
      label: 'Abnormal Labs (180d Rolling)',
      valueDisplay: `${input.abnormalLabPanels180d} panels`,
      shapLogOdds: abnormalPanelsShap,
      probDeltaPct: 0,
    },
    {
      feature: 'free_text_nlp_severity_score',
      label: 'Diagnosis NLP Acuity',
      valueDisplay: `${nlp.severity.toFixed(2)} (${nlp.matchedKeywords[0]})`,
      shapLogOdds: nlpShap,
      probDeltaPct: 0,
    },
    {
      feature: 'icu_hours_to_los_ratio',
      label: 'ICU / Total Stay Ratio',
      valueDisplay: `${(input.icuHoursToLosRatio * 100).toFixed(0)}%`,
      shapLogOdds: icuShap,
      probDeltaPct: 0,
    },
    {
      feature: 'opd_visits_rolling_90d',
      label: 'OPD Visits (90d Rolling)',
      valueDisplay: `${input.opdVisits90d} visits`,
      shapLogOdds: opdShap,
      probDeltaPct: 0,
    },
    {
      feature: 'abnormal_to_total_tests_ratio',
      label: 'Abnormal Lab Test Ratio',
      valueDisplay: `${(input.abnormalToTotalRatio * 100).toFixed(0)}%`,
      shapLogOdds: labRatioShap,
      probDeltaPct: 0,
    },
    {
      feature: 'prior_lab_creatinine_lag1',
      label: 'Prior Creatinine / Missingness',
      valueDisplay: input.creatinineMissing ? 'Missing (MNAR Flag)' : `${input.priorCreatinineMgDl.toFixed(2)} mg/dL`,
      shapLogOdds: creatShap,
      probDeltaPct: 0,
    },
    {
      feature: 'age_charlson_proxy',
      label: 'Patient Age Factor',
      valueDisplay: `${input.age} yrs`,
      shapLogOdds: ageShap,
      probDeltaPct: 0,
    },
    {
      feature: 'corrected_net_bill_inr',
      label: 'Post-GST Corrected Bill',
      valueDisplay: `₹${input.netBillInr.toLocaleString('en-IN')}`,
      shapLogOdds: billShap,
      probDeltaPct: 0,
    },
  ];

  const totalLogOdds = baseLogOdds + rawContributions.reduce((acc, c) => acc + c.shapLogOdds, 0);
  const uncalibratedProb = sigmoid(totalLogOdds);
  const calibratedProb = applyIsotonicCalibration(uncalibratedProb, input.hospitalBranch);

  const totalDeltaProb = calibratedProb - 0.146;
  const totalAbsLogOdds = rawContributions.reduce((acc, c) => acc + Math.abs(c.shapLogOdds), 0) || 1;
  const sumLogOddsDelta = totalLogOdds - baseLogOdds;

  const contributions = rawContributions
    .map((c) => {
      const approxPct =
        Math.abs(sumLogOddsDelta) > 0.02
          ? (c.shapLogOdds / sumLogOddsDelta) * totalDeltaProb * 100
          : (c.shapLogOdds / totalAbsLogOdds) * 8;
      return {
        ...c,
        probDeltaPct: Number(approxPct.toFixed(1)),
      };
    })
    .sort((a, b) => Math.abs(b.shapLogOdds) - Math.abs(a.shapLogOdds));

  const riskTier: 'High' | 'Elevated' | 'Low' =
    calibratedProb >= 0.55 ? 'High' : calibratedProb >= 0.34 ? 'Elevated' : 'Low';

  const recommendedAction =
    riskTier === 'High'
      ? 'Reserve step-down buffer bed + 48h RN tele-call + Day-3 home phlebotomy draw'
      : riskTier === 'Elevated'
        ? 'Pharmacist med-reconciliation at discharge + Day-5 priority OPD follow-up'
        : 'Standard discharge summary + automated WhatsApp symptom check at Day-7';

  return {
    rawLogOdds: totalLogOdds,
    uncalibratedProb,
    calibratedProb,
    riskTier,
    nlpSeverity: nlp.severity,
    matchedKeywords: nlp.matchedKeywords,
    recommendedAction,
    topDriver: contributions[0]?.label ?? 'Days Since Last Admit',
    contributions,
  };
}

export interface OperationsMetrics {
  branchLabel: string;
  dailyDischarges: number;
  precision: number;
  recall: number;
  dailyFlaggedPatients: number;
  bufferBedsReserved: number;
  nurseFtesAllocated: number;
  dailyFollowupCalls: number;
  homeLabDrawsPerDay: number;
  monthlyPreventedReadmissions: number;
  annualInterventionCostInr: number;
  annualGrossSavingsInr: number;
  annualNetSavingsInr: number;
}

export function computeOperationsPlan(
  branch: 'All Hospitals' | HospitalBranch,
  threshold: number,
): OperationsMetrics {
  const matching =
    branch === 'All Hospitals'
      ? HOSPITAL_COHORTS
      : HOSPITAL_COHORTS.filter((h) => h.branch === branch);

  const dailyDischarges = matching.reduce((sum, h) => sum + h.dailyDischargesAvg, 0);
  const avgBaseRate =
    matching.reduce((sum, h) => sum + h.readmissionRate30d * h.dailyDischargesAvg, 0) /
    Math.max(1, dailyDischarges);

  const deltaT = threshold - 0.34;
  const precision = Math.min(0.84, Math.max(0.32, 0.60 + deltaT * 0.68));
  const recall = Math.min(0.82, Math.max(0.24, 0.584 - deltaT * 0.85));

  const truePositivesPerDay = dailyDischarges * avgBaseRate * recall;
  const dailyFlaggedPatients = Math.round(truePositivesPerDay / Math.max(0.1, precision));
  const preventedPerDay = truePositivesPerDay * 0.42;
  const monthlyPreventedReadmissions = Math.round(preventedPerDay * 30);

  const bufferBedsReserved = Math.max(2, Math.round(dailyFlaggedPatients * 0.22));
  const nurseFtesAllocated = Number(Math.max(1.5, dailyFlaggedPatients / 6.8).toFixed(1));
  const dailyFollowupCalls = dailyFlaggedPatients;
  const homeLabDrawsPerDay = Math.round(dailyFlaggedPatients * 0.48);

  const dailyInterventionCost = dailyFlaggedPatients * (350 + 0.48 * 1650);
  const annualInterventionCostInr = Math.round(dailyInterventionCost * 365);
  const annualGrossSavingsInr = Math.round(preventedPerDay * 48500 * 365);
  const annualNetSavingsInr = annualGrossSavingsInr - annualInterventionCostInr;

  return {
    branchLabel: branch,
    dailyDischarges,
    precision: Number(precision.toFixed(3)),
    recall: Number(recall.toFixed(3)),
    dailyFlaggedPatients,
    bufferBedsReserved,
    nurseFtesAllocated,
    dailyFollowupCalls,
    homeLabDrawsPerDay,
    monthlyPreventedReadmissions,
    annualInterventionCostInr,
    annualGrossSavingsInr,
    annualNetSavingsInr,
  };
}

export interface VitalsLabsInput {
  hospitalBranch: HospitalBranch;
  age: number;
  priorAdmission30d: boolean;
  systolicBp: number;
  heartRate: number;
  spo2: number;
  respiratoryRate: number;
  temperatureC: number;
  creatinineMgDl: number;
  hba1cPct: number;
  hemoglobinGDl: number;
  sodiumMEqL: number;
  bnpPgMl: number;
}

export interface BiomarkerStatus {
  key: string;
  label: string;
  valueText: string;
  status: 'Normal' | 'Elevated' | 'Critical';
  logOddsImpact: number;
}

export interface VitalsLabsRiskResult {
  probability: number;
  baseRatePct: number;
  riskTier: 'High' | 'Elevated' | 'Low';
  abnormalCount: number;
  news2ProxyScore: number;
  biomarkers: BiomarkerStatus[];
  topDrivers: BiomarkerStatus[];
  shapContributions: ShapContribution[];
  recommendedAction: string;
  summaryNote: string;
}

export function computeVitalsLabsReadmissionRisk(input: VitalsLabsInput): VitalsLabsRiskResult {
  const baseLogit = -2.05;

  const sbpImpact =
    input.systolicBp < 90 || input.systolicBp >= 180
      ? 0.62
      : input.systolicBp < 100 || input.systolicBp >= 150
        ? 0.28
        : -0.08;
  const sbpStatus: BiomarkerStatus['status'] =
    input.systolicBp < 90 || input.systolicBp >= 180
      ? 'Critical'
      : input.systolicBp < 100 || input.systolicBp >= 150
        ? 'Elevated'
        : 'Normal';

  const hrImpact =
    input.heartRate >= 115 || input.heartRate < 45
      ? 0.56
      : input.heartRate >= 100 || input.heartRate < 55
        ? 0.26
        : -0.06;
  const hrStatus: BiomarkerStatus['status'] =
    input.heartRate >= 115 || input.heartRate < 45
      ? 'Critical'
      : input.heartRate >= 100 || input.heartRate < 55
        ? 'Elevated'
        : 'Normal';

  const spo2Impact =
    input.spo2 < 90 ? 0.78 : input.spo2 < 94 ? 0.42 : -0.10;
  const spo2Status: BiomarkerStatus['status'] =
    input.spo2 < 90 ? 'Critical' : input.spo2 < 94 ? 'Elevated' : 'Normal';

  const rrImpact =
    input.respiratoryRate >= 25 || input.respiratoryRate < 9
      ? 0.54
      : input.respiratoryRate >= 21
        ? 0.24
        : -0.05;
  const rrStatus: BiomarkerStatus['status'] =
    input.respiratoryRate >= 25 || input.respiratoryRate < 9
      ? 'Critical'
      : input.respiratoryRate >= 21
        ? 'Elevated'
        : 'Normal';

  const tempImpact =
    input.temperatureC >= 38.5 || input.temperatureC < 35.5
      ? 0.46
      : input.temperatureC >= 37.8
        ? 0.21
        : -0.04;
  const tempStatus: BiomarkerStatus['status'] =
    input.temperatureC >= 38.5 || input.temperatureC < 35.5
      ? 'Critical'
      : input.temperatureC >= 37.8
        ? 'Elevated'
        : 'Normal';

  const creatImpact =
    input.creatinineMgDl >= 2.2
      ? 0.72
      : input.creatinineMgDl >= 1.4
        ? 0.36
        : -0.09;
  const creatStatus: BiomarkerStatus['status'] =
    input.creatinineMgDl >= 2.2
      ? 'Critical'
      : input.creatinineMgDl >= 1.4
        ? 'Elevated'
        : 'Normal';

  const hba1cImpact =
    input.hba1cPct >= 9.0 ? 0.42 : input.hba1cPct >= 7.2 ? 0.19 : -0.05;
  const hba1cStatus: BiomarkerStatus['status'] =
    input.hba1cPct >= 9.0 ? 'Critical' : input.hba1cPct >= 7.2 ? 'Elevated' : 'Normal';

  const hbImpact =
    input.hemoglobinGDl < 8.5 ? 0.58 : input.hemoglobinGDl < 11.0 ? 0.27 : -0.06;
  const hbStatus: BiomarkerStatus['status'] =
    input.hemoglobinGDl < 8.5 ? 'Critical' : input.hemoglobinGDl < 11.0 ? 'Elevated' : 'Normal';

  const naImpact =
    input.sodiumMEqL < 130 || input.sodiumMEqL > 148
      ? 0.61
      : input.sodiumMEqL < 135 || input.sodiumMEqL > 145
        ? 0.29
        : -0.05;
  const naStatus: BiomarkerStatus['status'] =
    input.sodiumMEqL < 130 || input.sodiumMEqL > 148
      ? 'Critical'
      : input.sodiumMEqL < 135 || input.sodiumMEqL > 145
        ? 'Elevated'
        : 'Normal';

  const bnpImpact =
    input.bnpPgMl >= 900 ? 0.76 : input.bnpPgMl >= 300 ? 0.39 : -0.10;
  const bnpStatus: BiomarkerStatus['status'] =
    input.bnpPgMl >= 900 ? 'Critical' : input.bnpPgMl >= 300 ? 'Elevated' : 'Normal';

  const ageImpact = Math.min(0.42, Math.max(-0.22, (input.age - 55) * 0.014));
  const priorAdmitImpact = input.priorAdmission30d ? 0.68 : -0.14;

  const biomarkers: BiomarkerStatus[] = [
    { key: 'spo2', label: 'SpO₂ (Room Air)', valueText: `${input.spo2}%`, status: spo2Status, logOddsImpact: spo2Impact },
    { key: 'bnp', label: 'NT-proBNP / BNP', valueText: `${input.bnpPgMl} pg/mL`, status: bnpStatus, logOddsImpact: bnpImpact },
    { key: 'creatinine', label: 'Serum Creatinine', valueText: `${input.creatinineMgDl.toFixed(1)} mg/dL`, status: creatStatus, logOddsImpact: creatImpact },
    { key: 'sbp', label: 'Systolic BP', valueText: `${input.systolicBp} mmHg`, status: sbpStatus, logOddsImpact: sbpImpact },
    { key: 'sodium', label: 'Serum Sodium', valueText: `${input.sodiumMEqL} mEq/L`, status: naStatus, logOddsImpact: naImpact },
    { key: 'hb', label: 'Hemoglobin', valueText: `${input.hemoglobinGDl.toFixed(1)} g/dL`, status: hbStatus, logOddsImpact: hbImpact },
    { key: 'hr', label: 'Heart Rate', valueText: `${input.heartRate} bpm`, status: hrStatus, logOddsImpact: hrImpact },
    { key: 'rr', label: 'Respiratory Rate', valueText: `${input.respiratoryRate} /min`, status: rrStatus, logOddsImpact: rrImpact },
    { key: 'temp', label: 'Body Temperature', valueText: `${input.temperatureC.toFixed(1)} °C`, status: tempStatus, logOddsImpact: tempImpact },
    { key: 'hba1c', label: 'HbA1c', valueText: `${input.hba1cPct.toFixed(1)}%`, status: hba1cStatus, logOddsImpact: hba1cImpact },
  ];

  const totalLogit =
    baseLogit +
    ageImpact +
    priorAdmitImpact +
    biomarkers.reduce((sum, item) => sum + item.logOddsImpact, 0);

  const rawProb = sigmoid(totalLogit);
  const probability = applyIsotonicCalibration(rawProb, input.hospitalBranch);

  const abnormalCount = biomarkers.filter((b) => b.status !== 'Normal').length;
  const news2ProxyScore = biomarkers.reduce(
    (sum, b) => sum + (b.status === 'Critical' ? 2 : b.status === 'Elevated' ? 1 : 0),
    0,
  );

  const riskTier: 'High' | 'Elevated' | 'Low' =
    probability >= 0.55 ? 'High' : probability >= 0.34 ? 'Elevated' : 'Low';

  const topDrivers = [...biomarkers]
    .sort((a, b) => b.logOddsImpact - a.logOddsImpact)
    .slice(0, 3);

  const recommendedAction =
    riskTier === 'High'
      ? 'Hold discharge for stabilization review; reserve step-down bed + schedule 48h RN call & Day-3 home lab draw.'
      : riskTier === 'Elevated'
        ? 'Clear for discharge with pharmacist med-reconciliation + Day-5 OPD lab repeat.'
        : 'Routine discharge; automated Day-7 symptom check.';

  const abnormalLabels = biomarkers
    .filter((b) => b.status !== 'Normal')
    .slice(0, 3)
    .map((b) => `${b.label} ${b.valueText}`);

  const summaryNote =
    abnormalLabels.length > 0
      ? `Vitals/Labs: ${abnormalLabels.join(', ')}${input.priorAdmission30d ? ' + prior 30d admit' : ''}`
      : `Stable discharge vitals & labs (Age ${input.age})`;

  const rawShapFeatures: ShapContribution[] = [
    {
      feature: 'prior_admission_30d',
      label: 'Prior Admit ≤ 30d',
      valueDisplay: input.priorAdmission30d ? 'Yes (Recent Readmit)' : 'No (> 30d)',
      shapLogOdds: priorAdmitImpact,
      probDeltaPct: 0,
    },
    {
      feature: 'patient_age',
      label: 'Patient Age Factor',
      valueDisplay: `${input.age} yrs`,
      shapLogOdds: ageImpact,
      probDeltaPct: 0,
    },
    ...biomarkers.map((b) => ({
      feature: `vital_lab_${b.key}`,
      label: b.label,
      valueDisplay: `${b.valueText} · ${b.status}`,
      shapLogOdds: b.logOddsImpact,
      probDeltaPct: 0,
    })),
  ];

  const baseProb = applyIsotonicCalibration(sigmoid(baseLogit), input.hospitalBranch);
  const deltaFromBasePct = (probability - baseProb) * 100;
  const sumLogOddsDelta = totalLogit - baseLogit;
  const totalAbsLogOdds =
    rawShapFeatures.reduce((acc, item) => acc + Math.abs(item.shapLogOdds), 0) || 1;

  const shapContributions: ShapContribution[] = rawShapFeatures
    .map((item) => {
      const approxPct =
        Math.abs(sumLogOddsDelta) > 0.05
          ? (item.shapLogOdds / sumLogOddsDelta) * deltaFromBasePct
          : (item.shapLogOdds / totalAbsLogOdds) * 6;
      return {
        ...item,
        probDeltaPct: Number(approxPct.toFixed(1)),
      };
    })
    .sort((a, b) => Math.abs(b.shapLogOdds) - Math.abs(a.shapLogOdds));

  return {
    probability,
    baseRatePct: Number((baseProb * 100).toFixed(1)),
    riskTier,
    abnormalCount,
    news2ProxyScore,
    biomarkers,
    topDrivers,
    shapContributions,
    recommendedAction,
    summaryNote,
  };
}

export type SurgeScenario =
  | 'Baseline Week'
  | 'Monsoon Fever Surge (+18%)'
  | 'Post-Holiday Elective Backlog (+14%)';

export interface BedTurnoverDayForecast {
  dayIndex: number;
  dayLabel: string;
  weekday: string;
  staffedCapacityBeds: number;
  safeCeilingBeds: number;
  scheduledDischarges: number;
  projectedAdmissions: number;
  unmitigatedOccupiedBeds: number;
  managedOccupiedBeds: number;
  utilizationPct: number;
  unmitigatedUtilPct: number;
  bedsFreedByTriage: number;
  bottleneckDeficitBeds: number;
  status: 'Critical Bottleneck' | 'Tight Margin' | 'Balanced';
  primaryDriver: string;
}

export interface BedTurnoverProjectionResult {
  branchLabel: 'All Hospitals' | HospitalBranch;
  scenario: SurgeScenario;
  totalStaffedPoolBeds: number;
  peakDayLabel: string;
  peakUtilizationPct: number;
  peakDeficitBeds: number;
  bottleneckDaysCount: number;
  weeklyBedsFreed: number;
  days: BedTurnoverDayForecast[];
}

const BRANCH_BED_POOL: Record<HospitalBranch, number> = {
  'Bandra West': 260,
  'Andheri East': 235,
  'Dadar Central': 210,
  'Thane Hub': 185,
};

const WEEKDAY_SEQUENCE = ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'] as const;

const SCENARIO_PROFILES: Record<
  SurgeScenario,
  { arrivalMultipliers: number[]; dischargeMultipliers: number[]; drivers: string[] }
> = {
  'Baseline Week': {
    arrivalMultipliers: [0.96, 1.01, 0.94, 0.98, 1.07, 1.04, 0.97],
    dischargeMultipliers: [1.02, 1.05, 0.86, 0.78, 1.04, 1.03, 1.01],
    drivers: [
      'Nominal weekday discharge clearance',
      'Pre-weekend step-down stabilization',
      'Saturday afternoon lab & pharmacy slowdown',
      'Sunday reduced specialist discharge clearance',
      'Monday morning OP-to-IP admission queue',
      'Mid-week elective cardiac & surgical turnover',
      'Balanced routine turnover pace',
    ],
  },
  'Monsoon Fever Surge (+18%)': {
    arrivalMultipliers: [1.06, 1.14, 1.18, 1.22, 1.21, 1.15, 1.09],
    dischargeMultipliers: [1.00, 0.98, 0.82, 0.74, 0.96, 1.01, 1.02],
    drivers: [
      'Rising dengue / leptospirosis observation intake',
      'Acute febrile platelet monitoring holds',
      'Weekend emergency overflow + slowed discharges',
      'Peak monsoon ED surge & ICU step-down backlog',
      'Delayed lab turnaround + acute chest intakes',
      'Gradual infectious fever stabilization',
      'Step-down ward recovery backlog clearing',
    ],
  },
  'Post-Holiday Elective Backlog (+14%)': {
    arrivalMultipliers: [1.05, 1.09, 0.92, 0.96, 1.19, 1.21, 1.13],
    dischargeMultipliers: [1.03, 1.02, 0.84, 0.76, 0.95, 0.99, 1.02],
    drivers: [
      'Deferred angioplasty & ortho schedule ramp-up',
      'High-volume pre-weekend surgical holds',
      'Reduced weekend physiotherapy clearance',
      'Sunday pre-op admissions stacking onto ward',
      'Peak Monday post-holiday surgical & OPD backlog',
      'Peak Tue ICU-to-ward step-down bottleneck',
      'Deferred discharge pharmacy queue stabilizing',
    ],
  },
};

const BRANCH_DAY_MODIFIER: Record<HospitalBranch, number[]> = {
  'Bandra West': [1.01, 1.03, 0.99, 1.02, 1.05, 1.04, 1.00],
  'Andheri East': [0.98, 1.00, 1.04, 1.03, 1.02, 0.99, 0.97],
  'Dadar Central': [1.00, 1.01, 0.98, 1.04, 1.03, 1.02, 0.99],
  'Thane Hub': [0.99, 1.04, 1.03, 1.05, 1.00, 0.98, 0.97],
};

export function computeSevenDayBedProjection(
  branch: 'All Hospitals' | HospitalBranch,
  threshold: number,
  scenario: SurgeScenario,
): BedTurnoverProjectionResult {
  const ops = computeOperationsPlan(branch, threshold);
  const matchingCohorts =
    branch === 'All Hospitals'
      ? HOSPITAL_COHORTS
      : HOSPITAL_COHORTS.filter((h) => h.branch === branch);

  const totalStaffedPoolBeds = matchingCohorts.reduce(
    (sum, h) => sum + BRANCH_BED_POOL[h.branch],
    0,
  );
  const safeCeilingRatio = 0.92;
  const profile = SCENARIO_PROFILES[scenario];

  const avgBaseLoadRatio =
    branch === 'All Hospitals'
      ? 0.845
      : branch === 'Bandra West'
        ? 0.865
        : branch === 'Dadar Central'
          ? 0.85
          : branch === 'Thane Hub'
            ? 0.835
            : 0.825;

  const branchMods =
    branch === 'All Hospitals'
      ? [1, 1.02, 1.01, 1.035, 1.025, 1.01, 0.985]
      : BRANCH_DAY_MODIFIER[branch];

  const recallFactor = ops.recall / 0.584;
  const baseBounceBackBedsPerDay = Math.max(
    4,
    Math.round(totalStaffedPoolBeds * 0.088 * recallFactor),
  );

  const days: BedTurnoverDayForecast[] = WEEKDAY_SEQUENCE.map((weekday, idx) => {
    const arrivalMult = profile.arrivalMultipliers[idx] * branchMods[idx];
    const dischargeMult = profile.dischargeMultipliers[idx];

    const scheduledDischarges = Math.round(ops.dailyDischarges * dischargeMult);
    const projectedAdmissions = Math.round(ops.dailyDischarges * arrivalMult);

    const netTurnoverPressure =
      (arrivalMult - dischargeMult * 0.97) * totalStaffedPoolBeds * 0.42;

    const unmitigatedOccupiedBeds = Math.min(
      Math.round(totalStaffedPoolBeds * 1.14),
      Math.max(
        Math.round(totalStaffedPoolBeds * 0.68),
        Math.round(
          totalStaffedPoolBeds * avgBaseLoadRatio * (0.94 + arrivalMult * 0.08) +
            netTurnoverPressure,
        ),
      ),
    );

    // T-24h triage buffer beds & prevented bounce-backs reclaim bed-days proportionally
    const bedsFreedByTriage = Math.max(
      2,
      Math.round(
        baseBounceBackBedsPerDay * (0.72 + (idx / 6) * 0.45) +
          ops.bufferBedsReserved * 0.18,
      ),
    );

    const managedOccupiedBeds = Math.max(
      Math.round(totalStaffedPoolBeds * 0.62),
      unmitigatedOccupiedBeds - bedsFreedByTriage,
    );

    const safeCeilingBeds = Math.round(totalStaffedPoolBeds * safeCeilingRatio);
    const utilizationPct = Number(
      ((managedOccupiedBeds / totalStaffedPoolBeds) * 100).toFixed(1),
    );
    const unmitigatedUtilPct = Number(
      ((unmitigatedOccupiedBeds / totalStaffedPoolBeds) * 100).toFixed(1),
    );

    const bottleneckDeficitBeds = Math.max(0, managedOccupiedBeds - safeCeilingBeds);
    const status: BedTurnoverDayForecast['status'] =
      utilizationPct >= 96
        ? 'Critical Bottleneck'
        : utilizationPct >= 90
          ? 'Tight Margin'
          : 'Balanced';

    return {
      dayIndex: idx + 1,
      dayLabel: `D+${idx + 1} (${weekday})`,
      weekday,
      staffedCapacityBeds: totalStaffedPoolBeds,
      safeCeilingBeds,
      scheduledDischarges,
      projectedAdmissions,
      unmitigatedOccupiedBeds,
      managedOccupiedBeds,
      utilizationPct,
      unmitigatedUtilPct,
      bedsFreedByTriage,
      bottleneckDeficitBeds,
      status,
      primaryDriver: profile.drivers[idx],
    };
  });

  const peakDay = days.reduce(
    (best, cur) => (cur.utilizationPct > best.utilizationPct ? cur : best),
    days[0],
  );

  return {
    branchLabel: branch,
    scenario,
    totalStaffedPoolBeds,
    peakDayLabel: peakDay.dayLabel,
    peakUtilizationPct: peakDay.utilizationPct,
    peakDeficitBeds: peakDay.bottleneckDeficitBeds,
    bottleneckDaysCount: days.filter((d) => d.status !== 'Balanced').length,
    weeklyBedsFreed: days.reduce((sum, d) => sum + d.bedsFreedByTriage, 0),
    days,
  };
}

