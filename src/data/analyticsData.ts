import type { HospitalBranch } from '../lib/firebase';

export interface HospitalCohort {
  branch: HospitalBranch;
  zone: string;
  rawRecords: number;
  duplicatesMerged: number;
  canonicalEncounters: number;
  readmissionRate30d: number;
  doubleGstInvoices: number;
  medianLosDays: number;
  dailyDischargesAvg: number;
  labMissingRate: number;
}

export const HOSPITAL_COHORTS: HospitalCohort[] = [
  {
    branch: 'Bandra West',
    zone: 'Western Suburbs (Tertiary Cardiac & Renal)',
    rawRecords: 142800,
    duplicatesMerged: 9640,
    canonicalEncounters: 133160,
    readmissionRate30d: 0.158,
    doubleGstInvoices: 31420,
    medianLosDays: 4.8,
    dailyDischargesAvg: 182,
    labMissingRate: 0.042,
  },
  {
    branch: 'Andheri East',
    zone: 'MIDC / Airport Corridor (Acute Trauma & Ortho)',
    rawRecords: 136400,
    duplicatesMerged: 10880,
    canonicalEncounters: 125520,
    readmissionRate30d: 0.139,
    doubleGstInvoices: 29850,
    medianLosDays: 3.9,
    dailyDischargesAvg: 172,
    labMissingRate: 0.056,
  },
  {
    branch: 'Dadar Central',
    zone: 'South-Central Mumbai (Geriatric & Pulmonology)',
    rawRecords: 112200,
    duplicatesMerged: 7920,
    canonicalEncounters: 104280,
    readmissionRate30d: 0.151,
    doubleGstInvoices: 25910,
    medianLosDays: 4.4,
    dailyDischargesAvg: 143,
    labMissingRate: 0.048,
  },
  {
    branch: 'Thane Hub',
    zone: 'Eastern Express Catchment (Metabolic & Infectious)',
    rawRecords: 108600,
    duplicatesMerged: 9980,
    canonicalEncounters: 98620,
    readmissionRate30d: 0.134,
    doubleGstInvoices: 27640,
    medianLosDays: 3.6,
    dailyDischargesAvg: 135,
    labMissingRate: 0.089,
  },
];

export const DATASET_SUMMARY = {
  totalRawRows: 500000,
  duplicatesResolved: 38420,
  canonicalEncounters: 461580,
  uniquePatients: 284110,
  doubleGstInvoicesFixed: 114820,
  gstOverchargeRecoveredInrCr: 18.4,
  uniqueDiagnosisStrings: 1840,
  structuredClinicalClusters: 28,
  overallReadmissionRate: 0.146,
  studyWindow: 'Jan 2024 – Dec 2025 (24 Months)',
  predictionCutoff: 'T-24h Pre-Discharge Clinical Snapshot',
};

export interface NlpSample {
  rawNote: string;
  hospital: HospitalBranch;
  extractedCluster: string;
  icdProxy: string;
  nlpSeverity: number;
  readmitRiskSignal: string;
}

export const NLP_DIAGNOSIS_SAMPLES: NlpSample[] = [
  {
    rawNote: 'ADHF c/o orthopnoea + bilat pedal edema, BNP 1420',
    hospital: 'Bandra West',
    extractedCluster: 'Acute Decompensated Heart Failure',
    icdProxy: 'I50.21',
    nlpSeverity: 0.91,
    readmitRiskSignal: 'High (28.4% cohort baseline)',
  },
  {
    rawNote: 'T2DM uncontrolled HbA1c 10.4 + CKD stg 3b eGFR 34',
    hospital: 'Thane Hub',
    extractedCluster: 'Diabetic Nephropathy / Metabolic',
    icdProxy: 'E11.22',
    nlpSeverity: 0.84,
    readmitRiskSignal: 'High (23.7% cohort baseline)',
  },
  {
    rawNote: 'CAP RLL w/ hypoxia SpO2 89% on RA, CRP 118',
    hospital: 'Dadar Central',
    extractedCluster: 'Community-Acquired Pneumonia + Hypoxia',
    icdProxy: 'J18.9',
    nlpSeverity: 0.78,
    readmitRiskSignal: 'Moderate (19.8% cohort baseline)',
  },
  {
    rawNote: 'Post-CABG Day 5 serous sternal ooze + low-grade fever',
    hospital: 'Bandra West',
    extractedCluster: 'Post-Surgical Cardiac / SSI Risk',
    icdProxy: 'T81.4',
    nlpSeverity: 0.88,
    readmitRiskSignal: 'High (26.1% cohort baseline)',
  },
  {
    rawNote: 'Dengue NS1+ w/ thrombocytopenia plt 34k, stable',
    hospital: 'Andheri East',
    extractedCluster: 'Acute Vector-Borne Viral Fever',
    icdProxy: 'A90',
    nlpSeverity: 0.42,
    readmitRiskSignal: 'Low (6.2% cohort baseline)',
  },
];

export interface TemporalSplit {
  split: 'Train' | 'Validation' | 'Test (Holdout)';
  period: string;
  months: string;
  encounters: number;
  sharePct: number;
  uniquePatients: number;
  readmissionRate: number;
  patientOverlapWithPrior: number;
}

export const TEMPORAL_SPLITS: TemporalSplit[] = [
  {
    split: 'Train',
    period: 'Jan 2024 – Apr 2025',
    months: 'Months 1–16',
    encounters: 300027,
    sharePct: 65.0,
    uniquePatients: 194820,
    readmissionRate: 0.145,
    patientOverlapWithPrior: 0,
  },
  {
    split: 'Validation',
    period: 'May 2025 – Aug 2025',
    months: 'Months 17–20',
    encounters: 80776,
    sharePct: 17.5,
    uniquePatients: 44645,
    readmissionRate: 0.148,
    patientOverlapWithPrior: 0,
  },
  {
    split: 'Test (Holdout)',
    period: 'Sep 2025 – Dec 2025',
    months: 'Months 21–24',
    encounters: 80777,
    sharePct: 17.5,
    uniquePatients: 44645,
    readmissionRate: 0.147,
    patientOverlapWithPrior: 0,
  },
];

export interface LeakageAuditItem {
  field: string;
  issueType: string;
  leakedAuc: number;
  cleanAucDelta: string;
  resolution: string;
}

export const LEAKAGE_AUDIT: LeakageAuditItem[] = [
  {
    field: 'post_discharge_er_triage_flag',
    issueType: 'Temporal Target Leakage (recorded Days 1–30 post-discharge)',
    leakedAuc: 0.961,
    cleanAucDelta: '-0.119 ROC-AUC when removed',
    resolution: 'Quarantined; strict T-24h pre-discharge timestamp fence enforced',
  },
  {
    field: 'follow_up_rebooking_code',
    issueType: 'Outcome Proxy (auto-generated when bed re-allotted)',
    leakedAuc: 0.928,
    cleanAucDelta: '-0.086 ROC-AUC when removed',
    resolution: 'Dropped from feature matrix prior to cross-validation',
  },
  {
    field: 'discharge_disposition_override',
    issueType: 'Post-Discharge Billing Closure Status',
    leakedAuc: 0.894,
    cleanAucDelta: '-0.052 ROC-AUC when removed',
    resolution: 'Replaced with T-24h provisional physician discharge note',
  },
  {
    field: 'unmerged_duplicate_patient_ids',
    issueType: 'Entity Leakage (same patient in Train and Test under two UHIDs)',
    leakedAuc: 0.879,
    cleanAucDelta: '-0.037 ROC-AUC after linkage',
    resolution: 'Resolved 38,420 duplicate UHIDs; Group-by canonical_patient_id enforced',
  },
];

export interface EngineeredFeature {
  name: string;
  category: 'Lag' | 'Rolling' | 'Ratio' | 'NLP & Missingness' | 'High-Cardinality';
  formula: string;
  missingHandling: string;
  meanAbsShap: number;
  direction: string;
  businessRationale: string;
}

export const ENGINEERED_FEATURES: EngineeredFeature[] = [
  {
    name: 'days_since_last_admission_lag1',
    category: 'Lag',
    formula: 'index_admit_date - prior_discharge_date (capped at 365 for index)',
    missingHandling: '365 sentinel + first_admission_flag binary indicator',
    meanAbsShap: 0.412,
    direction: 'Lower days -> Higher risk',
    businessRationale: 'Recent hospitalization (<30–45d) signals unresolved clinical instability.',
  },
  {
    name: 'abnormal_lab_panels_rolling_180d',
    category: 'Rolling',
    formula: 'COUNT(abnormal_tests) in [t-180d, t-24h] across all 4 Mumbai labs',
    missingHandling: 'Zero-fill if no prior lab + lab_history_present_flag',
    meanAbsShap: 0.368,
    direction: 'Higher count -> Higher risk',
    businessRationale: 'Cumulative multi-organ lab derangements precede acute decompensation.',
  },
  {
    name: 'free_text_nlp_severity_score',
    category: 'NLP & Missingness',
    formula: 'TF-IDF + Bio-Clinical regex acuity weighted score (0.0–1.0)',
    missingHandling: '0.25 neutral prior + text_missing_flag (0.4% rows)',
    meanAbsShap: 0.329,
    direction: 'Higher severity -> Higher risk',
    businessRationale: 'Captures clinical acuity buried in unstructured Mumbai doctor shorthand.',
  },
  {
    name: 'icu_hours_to_los_ratio',
    category: 'Ratio',
    formula: 'icu_hours / GREATEST(los_hours, 24)',
    missingHandling: '0.0 for non-ICU ward admissions',
    meanAbsShap: 0.274,
    direction: 'Higher ratio -> Higher risk',
    businessRationale: 'Patients spending >40% of stay in ICU face fragile step-down transitions.',
  },
  {
    name: 'opd_visits_rolling_90d',
    category: 'Rolling',
    formula: 'COUNT(opd_encounters) in [t-90d, t-24h] per canonical_patient_id',
    missingHandling: 'Zero-fill after patient deduplication',
    meanAbsShap: 0.246,
    direction: 'U-shaped (0 or >=4 visits -> Higher risk)',
    businessRationale: 'Frequent unscheduled OPD visits indicate failing outpatient control.',
  },
  {
    name: 'abnormal_to_total_tests_ratio',
    category: 'Ratio',
    formula: 'abnormal_panel_count_current / GREATEST(total_panel_count_current, 1)',
    missingHandling: 'Hospital-branch median + lab_panel_missing_flag',
    meanAbsShap: 0.218,
    direction: 'Higher ratio -> Higher risk',
    businessRationale: 'Measures unresolved pathology burden right before discharge.',
  },
  {
    name: 'prior_lab_creatinine_lag1',
    category: 'Lag',
    formula: 'Latest serum creatinine (mg/dL) >=24h before discharge',
    missingHandling: 'Branch-age median + creatinine_missing_flag (MNAR signal)',
    meanAbsShap: 0.191,
    direction: 'Higher creatinine -> Higher risk',
    businessRationale: 'Renal impairment strongly amplifies diuretic, cardiac, and sepsis readmissions.',
  },
  {
    name: 'lab_cost_to_total_bill_ratio',
    category: 'Ratio',
    formula: 'corrected_diagnostic_bill_inr / GREATEST(corrected_net_bill_inr, 500)',
    missingHandling: 'Post-GST double-count audit remediation applied to 114,820 bills',
    meanAbsShap: 0.164,
    direction: 'Higher diagnostic share -> Higher risk',
    businessRationale: 'Diagnostic-heavy stays correlate with unresolved differential workups.',
  },
  {
    name: 'hba1c_slope_rolling_6m',
    category: 'Rolling',
    formula: '(latest_hba1c - earliest_hba1c_180d) / months_elapsed',
    missingHandling: '0.0 slope + hba1c_tested_flag',
    meanAbsShap: 0.142,
    direction: 'Rising slope -> Higher risk',
    businessRationale: 'Worsening glycemic control drives infection & microvascular bounce-backs.',
  },
  {
    name: 'prev_discharge_los_lag1',
    category: 'Lag',
    formula: 'Length of stay (days) of prior inpatient admission',
    missingHandling: '0.0 + first_admission_flag',
    meanAbsShap: 0.128,
    direction: 'Longer prior LOS -> Higher risk',
    businessRationale: 'Prior prolonged stay reflects frailty and hospital-acquired deconditioning.',
  },
  {
    name: 'attending_physician_oof_te',
    category: 'High-Cardinality',
    formula: 'Out-of-Fold m-smoothed target encoding across 412 Mumbai physicians (m=50)',
    missingHandling: 'Global train prior (0.145) for new/rare physicians (<15 cases)',
    meanAbsShap: 0.115,
    direction: 'Case-mix residual risk',
    businessRationale: 'Captures specialist sub-cohort complexity without memorizing 412 IDs.',
  },
  {
    name: 'ward_pincode_oof_te',
    category: 'High-Cardinality',
    formula: 'Out-of-Fold m-smoothed encoding across 94 Mumbai pincodes + distance to hub',
    missingHandling: 'Hospital catchment mean for unmapped pincodes',
    meanAbsShap: 0.098,
    direction: 'Higher transit friction -> Higher risk',
    businessRationale: 'Reflects post-discharge transit barriers and socio-environmental risk.',
  },
];

export interface ModelBenchmark {
  id: 'baseline' | 'logreg' | 'rf' | 'lgbm';
  name: string;
  shortName: string;
  cvRecallAt60Prec: number;
  valRecallAt60Prec: number;
  testRecallAt60Prec: number;
  valPrAuc: number;
  testPrAuc: number;
  valRocAuc: number;
  testRocAuc: number;
  brierScore: number;
  netAnnualSavingsCr: number;
  tuningNotes: string;
}

export const MODEL_BENCHMARKS: ModelBenchmark[] = [
  {
    id: 'baseline',
    name: 'Baseline Rule (Hospital + Age >= 65 + Prior Admit)',
    shortName: 'Baseline Rule',
    cvRecallAt60Prec: 0.238,
    valRecallAt60Prec: 0.241,
    testRecallAt60Prec: 0.236,
    valPrAuc: 0.189,
    testPrAuc: 0.184,
    valRocAuc: 0.562,
    testRocAuc: 0.558,
    brierScore: 0.158,
    netAnnualSavingsCr: 4.1,
    tuningNotes: 'Heuristic clinical discharge rule used prior to analytics rollout.',
  },
  {
    id: 'logreg',
    name: 'Logistic Regression (L2 + Restricted Cubic Splines)',
    shortName: 'Logistic Regression',
    cvRecallAt60Prec: 0.442,
    valRecallAt60Prec: 0.448,
    testRecallAt60Prec: 0.439,
    valPrAuc: 0.392,
    testPrAuc: 0.386,
    valRocAuc: 0.741,
    testRocAuc: 0.736,
    brierScore: 0.121,
    netAnnualSavingsCr: 9.6,
    tuningNotes: 'C=0.45, 4-knot splines on lag days and lab ratio, StandardScaler + OOF TE.',
  },
  {
    id: 'rf',
    name: 'Random Forest (500 Trees, Balanced Subsample)',
    shortName: 'Random Forest',
    cvRecallAt60Prec: 0.506,
    valRecallAt60Prec: 0.512,
    testRecallAt60Prec: 0.499,
    valPrAuc: 0.456,
    testPrAuc: 0.448,
    valRocAuc: 0.794,
    testRocAuc: 0.788,
    brierScore: 0.109,
    netAnnualSavingsCr: 12.1,
    tuningNotes: 'n_estimators=500, max_depth=14, min_samples_leaf=40, max_features=0.55.',
  },
  {
    id: 'lgbm',
    name: 'LightGBM Champion (Tuned + Isotonic Calibrated)',
    shortName: 'Tuned LightGBM',
    cvRecallAt60Prec: 0.579,
    valRecallAt60Prec: 0.584,
    testRecallAt60Prec: 0.571,
    valPrAuc: 0.538,
    testPrAuc: 0.526,
    valRocAuc: 0.842,
    testRocAuc: 0.835,
    brierScore: 0.094,
    netAnnualSavingsCr: 14.8,
    tuningNotes: 'num_leaves=64, lr=0.035, min_child_samples=85, reg_lambda=4.2, colsample=0.75.',
  },
];

export interface PdpSeries {
  feature: string;
  label: string;
  unit: string;
  clinicalTakeaway: string;
  points: { x: number; xLabel: string; meanProb: number; lowBand: number; highBand: number }[];
}

export const PDP_SERIES: PdpSeries[] = [
  {
    feature: 'days_since_last_admission_lag1',
    label: 'Days Since Last Admission (Lag-1)',
    unit: 'days',
    clinicalTakeaway:
      'Steep risk cliff below 30 days: patients readmitted within 14 days carry 31.8% average predicted risk vs 10.4% when prior admission was >180 days ago.',
    points: [
      { x: 5, xLabel: '5d', meanProb: 0.342, lowBand: 0.285, highBand: 0.398 },
      { x: 15, xLabel: '15d', meanProb: 0.296, lowBand: 0.244, highBand: 0.349 },
      { x: 30, xLabel: '30d', meanProb: 0.241, lowBand: 0.195, highBand: 0.288 },
      { x: 60, xLabel: '60d', meanProb: 0.178, lowBand: 0.141, highBand: 0.218 },
      { x: 90, xLabel: '90d', meanProb: 0.148, lowBand: 0.116, highBand: 0.181 },
      { x: 180, xLabel: '180d', meanProb: 0.116, lowBand: 0.091, highBand: 0.143 },
      { x: 365, xLabel: '365d+', meanProb: 0.102, lowBand: 0.079, highBand: 0.126 },
    ],
  },
  {
    feature: 'abnormal_lab_panels_rolling_180d',
    label: 'Abnormal Lab Panels (180-Day Rolling)',
    unit: 'panels',
    clinicalTakeaway:
      'Near-linear risk climb from 1 to 8 abnormal panels; saturates above 10 panels where patients already receive intensive chronic care management.',
    points: [
      { x: 0, xLabel: '0', meanProb: 0.094, lowBand: 0.074, highBand: 0.116 },
      { x: 2, xLabel: '2', meanProb: 0.129, lowBand: 0.104, highBand: 0.156 },
      { x: 4, xLabel: '4', meanProb: 0.174, lowBand: 0.142, highBand: 0.209 },
      { x: 6, xLabel: '6', meanProb: 0.228, lowBand: 0.187, highBand: 0.271 },
      { x: 8, xLabel: '8', meanProb: 0.279, lowBand: 0.231, highBand: 0.328 },
      { x: 10, xLabel: '10', meanProb: 0.308, lowBand: 0.256, highBand: 0.362 },
      { x: 14, xLabel: '14+', meanProb: 0.321, lowBand: 0.266, highBand: 0.378 },
    ],
  },
  {
    feature: 'icu_hours_to_los_ratio',
    label: 'ICU Hours to Total Stay Ratio',
    unit: 'ratio',
    clinicalTakeaway:
      'Risk accelerates sharply once ICU share exceeds 35% of total stay, reflecting premature step-down or discharge without ward stabilization.',
    points: [
      { x: 0, xLabel: '0.00', meanProb: 0.118, lowBand: 0.094, highBand: 0.144 },
      { x: 0.15, xLabel: '0.15', meanProb: 0.141, lowBand: 0.114, highBand: 0.170 },
      { x: 0.30, xLabel: '0.30', meanProb: 0.179, lowBand: 0.145, highBand: 0.214 },
      { x: 0.45, xLabel: '0.45', meanProb: 0.236, lowBand: 0.193, highBand: 0.281 },
      { x: 0.60, xLabel: '0.60', meanProb: 0.278, lowBand: 0.229, highBand: 0.328 },
      { x: 0.80, xLabel: '0.80', meanProb: 0.305, lowBand: 0.251, highBand: 0.359 },
      { x: 1.0, xLabel: '1.00', meanProb: 0.319, lowBand: 0.263, highBand: 0.376 },
    ],
  },
  {
    feature: 'opd_visits_rolling_90d',
    label: 'OPD Visits (90-Day Rolling)',
    unit: 'visits',
    clinicalTakeaway:
      'Classic U-shaped clinical signal: 1–2 structured OPD follow-ups lower risk (11.2%), whereas >=5 frequent unscheduled visits spike readmission risk to 27.6%.',
    points: [
      { x: 0, xLabel: '0', meanProb: 0.152, lowBand: 0.123, highBand: 0.184 },
      { x: 1, xLabel: '1', meanProb: 0.118, lowBand: 0.095, highBand: 0.143 },
      { x: 2, xLabel: '2', meanProb: 0.112, lowBand: 0.089, highBand: 0.137 },
      { x: 3, xLabel: '3', meanProb: 0.146, lowBand: 0.118, highBand: 0.176 },
      { x: 5, xLabel: '5', meanProb: 0.219, lowBand: 0.179, highBand: 0.261 },
      { x: 7, xLabel: '7', meanProb: 0.264, lowBand: 0.217, highBand: 0.312 },
      { x: 9, xLabel: '9+', meanProb: 0.289, lowBand: 0.238, highBand: 0.341 },
    ],
  },
];

export interface FairnessSubgroup {
  dimension: 'Hospital Region' | 'Age Cohort' | 'Payer Tier';
  group: string;
  testEncounters: number;
  observedRate: number;
  tprAtOptimal: number;
  fprAtOptimal: number;
  ecePreCal: number;
  ecePostCal: number;
  psi: number;
  status: 'Nominal' | 'Recalibrated';
}

export const FAIRNESS_SUBGROUPS: FairnessSubgroup[] = [
  {
    dimension: 'Hospital Region',
    group: 'Bandra West',
    testEncounters: 23310,
    observedRate: 0.157,
    tprAtOptimal: 0.579,
    fprAtOptimal: 0.071,
    ecePreCal: 0.016,
    ecePostCal: 0.006,
    psi: 0.031,
    status: 'Nominal',
  },
  {
    dimension: 'Hospital Region',
    group: 'Andheri East',
    testEncounters: 21965,
    observedRate: 0.140,
    tprAtOptimal: 0.568,
    fprAtOptimal: 0.068,
    ecePreCal: 0.019,
    ecePostCal: 0.007,
    psi: 0.038,
    status: 'Nominal',
  },
  {
    dimension: 'Hospital Region',
    group: 'Dadar Central',
    testEncounters: 18252,
    observedRate: 0.152,
    tprAtOptimal: 0.574,
    fprAtOptimal: 0.072,
    ecePreCal: 0.014,
    ecePostCal: 0.005,
    psi: 0.029,
    status: 'Nominal',
  },
  {
    dimension: 'Hospital Region',
    group: 'Thane Hub',
    testEncounters: 17250,
    observedRate: 0.136,
    tprAtOptimal: 0.561,
    fprAtOptimal: 0.064,
    ecePreCal: 0.041,
    ecePostCal: 0.007,
    psi: 0.064,
    status: 'Recalibrated',
  },
  {
    dimension: 'Age Cohort',
    group: '18–44 Years',
    testEncounters: 21810,
    observedRate: 0.092,
    tprAtOptimal: 0.542,
    fprAtOptimal: 0.049,
    ecePreCal: 0.018,
    ecePostCal: 0.006,
    psi: 0.034,
    status: 'Nominal',
  },
  {
    dimension: 'Age Cohort',
    group: '45–64 Years',
    testEncounters: 33926,
    observedRate: 0.144,
    tprAtOptimal: 0.573,
    fprAtOptimal: 0.067,
    ecePreCal: 0.015,
    ecePostCal: 0.005,
    psi: 0.028,
    status: 'Nominal',
  },
  {
    dimension: 'Age Cohort',
    group: '65+ Years',
    testEncounters: 25041,
    observedRate: 0.199,
    tprAtOptimal: 0.591,
    fprAtOptimal: 0.088,
    ecePreCal: 0.022,
    ecePostCal: 0.008,
    psi: 0.041,
    status: 'Nominal',
  },
  {
    dimension: 'Payer Tier',
    group: 'Insured / CGHS / Corporate',
    testEncounters: 49274,
    observedRate: 0.141,
    tprAtOptimal: 0.572,
    fprAtOptimal: 0.068,
    ecePreCal: 0.014,
    ecePostCal: 0.005,
    psi: 0.030,
    status: 'Nominal',
  },
  {
    dimension: 'Payer Tier',
    group: 'Self-Pay (Out-of-Pocket)',
    testEncounters: 31503,
    observedRate: 0.156,
    tprAtOptimal: 0.569,
    fprAtOptimal: 0.071,
    ecePreCal: 0.033,
    ecePostCal: 0.008,
    psi: 0.049,
    status: 'Recalibrated',
  },
];

export const CALIBRATION_CURVE = [
  { bin: 0.05, uncalibrated: 0.048, calibrated: 0.051 },
  { bin: 0.15, uncalibrated: 0.132, calibrated: 0.149 },
  { bin: 0.25, uncalibrated: 0.214, calibrated: 0.246 },
  { bin: 0.35, uncalibrated: 0.308, calibrated: 0.348 },
  { bin: 0.45, uncalibrated: 0.402, calibrated: 0.447 },
  { bin: 0.55, uncalibrated: 0.494, calibrated: 0.546 },
  { bin: 0.65, uncalibrated: 0.598, calibrated: 0.648 },
  { bin: 0.75, uncalibrated: 0.706, calibrated: 0.744 },
  { bin: 0.85, uncalibrated: 0.819, calibrated: 0.846 },
];

export interface ErrorCaseStudy {
  caseId: string;
  errorType: 'False Negative' | 'False Positive';
  hospital: HospitalBranch;
  patientSummary: string;
  diagnosisText: string;
  predictedProb: number;
  actualOutcome: string;
  shapBase: number;
  shapSteps: { feature: string; value: string; contribution: number }[];
  rootCause: string;
  clinicalNarrative: string;
  engineeringFix: string;
}

export const ERROR_CASE_STUDIES: ErrorCaseStudy[] = [
  {
    caseId: 'ENC-409182',
    errorType: 'False Negative',
    hospital: 'Bandra West',
    patientSummary: '64M · Index Orthopedic Elective Stay (3.0 days) · Self-Pay',
    diagnosisText: 'Right knee osteoarthritis post-TKR, vitals stable at discharge',
    predictedProb: 0.184,
    actualOutcome: 'Readmitted on Day 14 via Emergency with Acute Kidney Injury (Creatinine 4.1 mg/dL)',
    shapBase: 0.146,
    shapSteps: [
      { feature: 'days_since_last_admission_lag1', value: '365d (first stay)', contribution: -0.048 },
      { feature: 'free_text_nlp_severity_score', value: '0.31 (elective TKR)', contribution: -0.032 },
      { feature: 'icu_hours_to_los_ratio', value: '0.00 (ward only)', contribution: -0.024 },
      { feature: 'prior_lab_creatinine_lag1', value: '1.12 mg/dL (Day -1)', contribution: +0.018 },
      { feature: 'abnormal_lab_panels_rolling_180d', value: '1 panel', contribution: -0.012 },
      { feature: 'creatinine_missing_flag (Day 0)', value: 'Missing at T-24h', contribution: +0.064 },
      { feature: 'age_charlson_ratio', value: '64 yrs / CCI 2', contribution: +0.072 },
    ],
    rootCause:
      'Unobserved external private-clinic prescription (high-dose oral NSAIDs + oral steroid taper) combined with an 18-hour diagnostic lab posting delay on Day-0 morning creatinine (which rose from 1.12 to 1.68 mg/dL after the T-24h cutoff).',
    clinicalNarrative:
      'Because this was the patient’s first Sahyadri inpatient admission (`lag1 = 365d`) with a routine elective orthopedic note, the model heavily discounted readmission risk (`-0.104` combined negative SHAP). The missing Day-0 morning renal panel meant the sudden sub-clinical creatinine trajectory was invisible at T-24h.',
    engineeringFix:
      '1) Add mandatory pre-discharge renal delta check (`creatinine_24h_delta`) blocking auto-clearance if Day-0 BMP is pending; 2) Capture discharge medication class (`NSAID_nephrotoxic_rx_flag`) directly from pharmacy dispensing logs.',
  },
  {
    caseId: 'ENC-382914',
    errorType: 'False Positive',
    hospital: 'Dadar Central',
    patientSummary: '71F · Pulmonary / COPD Acute Exacerbation (6.2 days) · CGHS Insured',
    diagnosisText: 'COPD acute exacerbation w/ hypercapnia + mild anemia',
    predictedProb: 0.682,
    actualOutcome: 'No 30-day hospital readmission (stabilized at home)',
    shapBase: 0.146,
    shapSteps: [
      { feature: 'days_since_last_admission_lag1', value: '22 days', contribution: +0.168 },
      { feature: 'abnormal_lab_panels_rolling_180d', value: '9 panels', contribution: +0.134 },
      { feature: 'free_text_nlp_severity_score', value: '0.82 (COPD hypercapnia)', contribution: +0.112 },
      { feature: 'opd_visits_rolling_90d', value: '6 visits', contribution: +0.084 },
      { feature: 'icu_hours_to_los_ratio', value: '0.38', contribution: +0.038 },
    ],
    rootCause:
      'Historical high-risk profile genuinely indicated 68% baseline hazard, but the family enrolled in Sahyadri’s private Home Respiratory Therapist + Oxygen Concentrator program on discharge day—an intervention not yet fed back into the EHR feature table.',
    clinicalNarrative:
      'This is a "beneficial false positive": the alert accurately identified high physiological fragility, and the nurse-led follow-up prevented the bounce-back. Logging home-care enrollment closes the causal feedback loop.',
    engineeringFix:
      'Add `home_care_enrolled_flag` as an intervention-tracking metadata field for post-deployment uplift modeling so treated patients do not bias recalibration.',
  },
];

export interface SlideContent {
  slideNumber: number;
  kicker: string;
  title: string;
  headlineMetric: string;
  bullets: string[];
  visualCallout: { label: string; value: string }[];
  speakerNotes: string;
}

export const DECK_SLIDES: SlideContent[] = [
  {
    slideNumber: 1,
    kicker: 'Executive Mandate · Sahyadri Diagnostics & Hospital Network',
    title: 'Shifting Mumbai Hospital Care from Reactive Readmissions to T-24h Prevention',
    headlineMetric: '₹14.8 Cr Projected Annual Net Savings Across 4 Hospitals',
    bullets: [
      'Across 461,580 deduplicated encounters in Bandra West, Andheri East, Dadar Central, and Thane Hub, 14.6% of discharged patients return within 30 days.',
      'Each preventable 30-day readmission costs ₹48,500 in unbudgeted bed strain and emergency care versus ₹350 for an early tele-nurse follow-up.',
      'Our T-24h pre-discharge Gradient Boosted model flags high-risk patients early enough for ward teams to intervene before discharge.',
    ],
    visualCallout: [
      { label: 'Records Audited', value: '500,000 -> 461,580' },
      { label: '30-Day Readmit Rate', value: '14.6%' },
      { label: 'Annual Net ROI', value: '₹14.8 Cr' },
    ],
    speakerNotes:
      'Open with the business reality: reacting after an emergency return hurts patient outcomes and jams inpatient capacity. T-24h scoring gives discharge planners a full day to act.',
  },
  {
    slideNumber: 2,
    kicker: 'Data Hygiene & Entity Resolution · 500,000 Raw Records',
    title: 'Three Silent Data Defects Fixed Before Any Modeling Began',
    headlineMetric: '38,420 Duplicate IDs Merged · 114,820 Double-GST Bills Corrected',
    bullets: [
      'Patient Deduplication: Probabilistic linkage (Soundex + DOB + mobile hash) unified 38,420 duplicate UHIDs, eliminating cross-split patient leakage.',
      'Double-Counted 18% GST Remediation: Isolated 114,820 invoices where CGST+SGST was compounded twice (×1.3924), restoring true diagnostic-to-bill ratios.',
      'Clinical NLP Extraction: Parsed 1,840 unstructured free-text doctor strings into 28 structured clinical clusters and a 0.0–1.0 severity score.',
    ],
    visualCallout: [
      { label: 'Duplicate Profiles', value: '38,420 Merged' },
      { label: 'GST Overcharges Fixed', value: '114,820 Bills' },
      { label: 'Free-Text Clusters', value: '1,840 -> 28' },
    ],
    speakerNotes:
      'Emphasize that without deduplicating patient IDs first, a standard random split would falsely inflate validation AUC by ~3.7 points.',
  },
  {
    slideNumber: 3,
    kicker: 'Leakage Audit & Temporal Validation',
    title: 'Zero-Leakage Time-Aware Splits Guarantee Real-World Generalization',
    headlineMetric: '0% Patient Overlap · 4 Target-Leaking Fields Quarantined',
    bullets: [
      'Removed 4 post-discharge leaking columns (including ER triage re-entry flags that artificially inflated AUC to 0.961).',
      'Enforced strict temporal grouping: Train (Months 1–16, n=300,027), Validation (Months 17–20, n=80,776), Test Holdout (Months 21–24, n=80,777).',
      'Every feature is frozen at T-24h pre-discharge so production inference matches training distributions.',
    ],
    visualCallout: [
      { label: 'Train / Val / Test', value: '65% / 17.5% / 17.5%' },
      { label: 'Cross-Split Overlap', value: '0 Patients' },
      { label: 'Leaked Fields Dropped', value: '4 Columns' },
    ],
    speakerNotes:
      'Walk leadership through why 0.96 AUC was a mirage caused by post-discharge flags, and why 0.842 clean AUC is trustworthy.',
  },
  {
    slideNumber: 4,
    kicker: 'Feature Engineering · 12 Domain-Grounded Signals',
    title: 'Lag, Rolling, Ratio, and Out-of-Fold Encodings Capture Patient Trajectory',
    headlineMetric: '12 Engineered Features Spanning Clinical, Lab & Billing Signals',
    bullets: [
      'Lag Signals: Days since last admission (lag-1), prior length of stay, and prior serum creatinine trajectory.',
      'Rolling Windows: 90-day OPD visit frequency, 180-day abnormal lab panel accumulation, and 6-month HbA1c slope.',
      'Ratios & High-Cardinality: ICU-to-LOS share, post-GST diagnostic bill ratio, and smoothed OOF encoding across 412 doctors and 94 pincodes.',
    ],
    visualCallout: [
      { label: 'Lag / Rolling / Ratio', value: '3 / 3 / 3 Features' },
      { label: 'Physicians Encoded', value: '412 OOF-TE' },
      { label: 'MNAR Lab Indicators', value: 'Preserved' },
    ],
    speakerNotes:
      'Point out that missing lab values are themselves informative (MNAR) when paired with branch-median imputation.',
  },
  {
    slideNumber: 5,
    kicker: 'Model Benchmark & Success Criteria Verification',
    title: 'Tuned LightGBM Beats Baseline by +142.3% with <2.5% Test Drift',
    headlineMetric: '58.4% Val / 57.1% Test Recall @ 60% Precision (vs 24.1% Baseline)',
    bullets: [
      'Gate 1 Passed (>=15% lift required): Tuned LightGBM delivers +142.3% relative lift over the hospital-age baseline on Recall@60%Precision.',
      'Gate 2 Passed (<=5% val-to-test gap): Out-of-time test Recall@60%Precision is 57.1% (-2.2% delta) and ROC-AUC is 0.835 (-0.8% delta).',
      'Aligned on Recall@60%Precision so discharge nurses never suffer alert fatigue (6 of 10 flagged patients truly need intervention).',
    ],
    visualCallout: [
      { label: 'Lift vs Baseline', value: '+142.3%' },
      { label: 'Val -> Test Drift', value: '-2.2%' },
      { label: 'Test PR-AUC', value: '0.526' },
    ],
    speakerNotes:
      'Contrast PR-AUC and Recall@60%Precision against ROC-AUC: with a 14.6% base rate, precision-constrained recall directly controls nursing workload.',
  },
  {
    slideNumber: 6,
    kicker: 'Explainability (SHAP & Partial Dependence)',
    title: 'Top 5 Clinical & Operational Drivers Align with Physician Intuition',
    headlineMetric: '100% Clinical Validation of Top 5 SHAP Features',
    bullets: [
      '1. Days Since Last Admission (|SHAP| 0.412): Steep readmission cliff inside 30 days.',
      '2. Abnormal Lab Panels 180d (0.368) & 3. NLP Diagnosis Severity (0.329): Quantify multi-organ instability.',
      '4. ICU-to-LOS Ratio (0.274) & 5. 90d OPD Visits (0.246): Reveal fragile step-downs and failing outpatient control.',
    ],
    visualCallout: [
      { label: '#1 Driver', value: 'Prior Admit Lag' },
      { label: '#2 Driver', value: '180d Abnormal Labs' },
      { label: '#3 Driver', value: 'NLP Acuity Score' },
    ],
    speakerNotes:
      'Highlight the U-shaped PDP of 90-day OPD visits: 1–2 planned visits protect the patient, whereas 5+ unscheduled visits signal crisis.',
  },
  {
    slideNumber: 7,
    kicker: 'Fairness, Calibration & Error Forensics',
    title: 'Isotonic Recalibration Eliminated Thane Hub Drift; Error Audit Hardened Labs',
    headlineMetric: 'Thane Hub ECE Reduced 0.041 -> 0.007 · PSI Stable at 0.042',
    bullets: [
      'Thane Hub (8.9% lab missingness) and Self-Pay cohorts initially showed under-prediction drift; hospital-stratified isotonic recalibration brought all ECEs <= 0.008.',
      'Error Forensics (False Negative ENC-409182): Missed Day-14 AKI readmission due to uncaptured external NSAID Rx and delayed Day-0 creatinine.',
      'Fix Deployed: Added Day-0 renal delta clearance gate and pharmacy nephrotoxic medication flags.',
    ],
    visualCallout: [
      { label: 'Max Regional ECE', value: '0.008 Post-Cal' },
      { label: 'Network PSI', value: '0.042 (Stable)' },
      { label: 'Error Audit', value: 'ENC-409182 Fixed' },
    ],
    speakerNotes:
      'Show stakeholders that we inspect individual failures transparently and build concrete clinical workflow safeguards.',
  },
  {
    slideNumber: 8,
    kicker: 'Operational Deployment · Beds, Staff & Follow-Ups',
    title: 'Translating Probabilities into Daily Ward & Tele-Care Workflows',
    headlineMetric: '22 Buffer Beds · 14.5 Nurse FTEs · 98 Daily Follow-Up Calls',
    bullets: [
      'High Risk (p >= 0.55): Reserve step-down buffer bed, mandatory 48h nurse tele-call, and Day-3 home phlebotomy draw.',
      'Moderate Risk (0.34 <= p < 0.55): Discharge pharmacist reconciliation + Day-5 structured OPD slot booking.',
      'Rollout Plan: Shadow mode at Bandra West & Thane Hub (Weeks 1–4), full 4-hospital EHR integration by Week 8.',
    ],
    visualCallout: [
      { label: 'Optimal Threshold', value: 'p >= 0.34' },
      { label: 'Daily Flagged Cases', value: '98 / 632' },
      { label: 'Prevented Readmits', value: '~305 / Month' },
    ],
    speakerNotes:
      'Close with clear ownership: nursing supervisors receive the T-24h shortlist every morning at 08:00 IST.',
  },
];

export interface RiskHistogramBin {
  bin: string;
  midpointPct: number;
  riskTier: 'Low' | 'Elevated' | 'High';
  bandraWest: number;
  andheriEast: number;
  dadarCentral: number;
  thaneHub: number;
  total: number;
}

export const RISK_SCORE_DISTRIBUTION: RiskHistogramBin[] = [
  { bin: '0–10%', midpointPct: 5, riskTier: 'Low', bandraWest: 42600, andheriEast: 45800, dadarCentral: 34600, thaneHub: 37400, total: 160400 },
  { bin: '10–20%', midpointPct: 15, riskTier: 'Low', bandraWest: 36400, andheriEast: 34900, dadarCentral: 28900, thaneHub: 27800, total: 128000 },
  { bin: '20–30%', midpointPct: 25, riskTier: 'Low', bandraWest: 21800, andheriEast: 19200, dadarCentral: 16900, thaneHub: 14800, total: 72700 },
  { bin: '30–40%', midpointPct: 35, riskTier: 'Elevated', bandraWest: 12100, andheriEast: 10200, dadarCentral: 9320, thaneHub: 7640, total: 39260 },
  { bin: '40–50%', midpointPct: 45, riskTier: 'Elevated', bandraWest: 7950, andheriEast: 6420, dadarCentral: 5980, thaneHub: 4680, total: 25030 },
  { bin: '50–60%', midpointPct: 55, riskTier: 'High', bandraWest: 5120, andheriEast: 4080, dadarCentral: 3760, thaneHub: 2920, total: 15880 },
  { bin: '60–70%', midpointPct: 65, riskTier: 'High', bandraWest: 3380, andheriEast: 2480, dadarCentral: 2380, thaneHub: 1740, total: 9980 },
  { bin: '70–80%', midpointPct: 75, riskTier: 'High', bandraWest: 2140, andheriEast: 1460, dadarCentral: 1410, thaneHub: 980, total: 5990 },
  { bin: '80–90%', midpointPct: 85, riskTier: 'High', bandraWest: 1180, andheriEast: 710, dadarCentral: 740, thaneHub: 480, total: 3110 },
  { bin: '90–100%', midpointPct: 95, riskTier: 'High', bandraWest: 490, andheriEast: 270, dadarCentral: 290, thaneHub: 180, total: 1230 },
];

export interface PatientCohortRecord {
  patientId: string;
  encounterId: string;
  admissionDate: string;
  losDays: number;
  wardUnit: string;
  patientAlias: string;
  hospitalBranch: HospitalBranch;
  age: number;
  diagnosisText: string;
  predictedProb: number;
  riskTier: 'High' | 'Moderate' | 'Low';
  topDriver: string;
  recommendedIntervention: string;
  assignedOwner: string;
  daysSinceLastAdmission: number;
  opdVisits90d: number;
  abnormalLabPanels180d: number;
  abnormalToTotalRatio: number;
  icuHoursToLosRatio: number;
  priorCreatinineMgDl: number;
  netBillInr: number;
}

export const PATIENT_COHORT_ROSTER: PatientCohortRecord[] = [
  {
    patientId: 'UHID-25-10412',
    encounterId: 'MUM-88412',
    admissionDate: '2025-12-08',
    losDays: 7.4,
    wardUnit: 'Cardiac ICU / Step-Down',
    patientAlias: 'R. Deshmukh (68M)',
    hospitalBranch: 'Bandra West',
    age: 68,
    diagnosisText: 'ADHF c/o orthopnoea + bilat pedal edema, BNP 1420',
    predictedProb: 0.742,
    riskTier: 'High',
    topDriver: 'Days Since Last Admit (14d)',
    recommendedIntervention: 'Reserve step-down buffer bed + 48h RN tele-call + Day-3 home BMP',
    assignedOwner: 'Transitional Care RN',
    daysSinceLastAdmission: 14,
    opdVisits90d: 6,
    abnormalLabPanels180d: 8,
    abnormalToTotalRatio: 0.58,
    icuHoursToLosRatio: 0.45,
    priorCreatinineMgDl: 1.92,
    netBillInr: 134000,
  },
  {
    patientId: 'UHID-25-10187',
    encounterId: 'MUM-88419',
    admissionDate: '2025-12-10',
    losDays: 5.8,
    wardUnit: 'Pulmonology HDU',
    patientAlias: 'S. Kulkarni (74F)',
    hospitalBranch: 'Dadar Central',
    age: 74,
    diagnosisText: 'COPD acute exacerbation w/ hypercapnia + SpO2 88%',
    predictedProb: 0.684,
    riskTier: 'High',
    topDriver: 'Abnormal Labs 180d (9 panels)',
    recommendedIntervention: 'Home respiratory therapist dispatch + 48h tele-oximetry check',
    assignedOwner: 'Pulmonary Care Team',
    daysSinceLastAdmission: 21,
    opdVisits90d: 5,
    abnormalLabPanels180d: 9,
    abnormalToTotalRatio: 0.52,
    icuHoursToLosRatio: 0.38,
    priorCreatinineMgDl: 1.38,
    netBillInr: 98500,
  },
  {
    patientId: 'UHID-25-10894',
    encounterId: 'MUM-88427',
    admissionDate: '2025-12-09',
    losDays: 6.2,
    wardUnit: 'Nephrology & Medicine',
    patientAlias: 'M. Shaikh (63M)',
    hospitalBranch: 'Thane Hub',
    age: 63,
    diagnosisText: 'T2DM uncontrolled HbA1c 10.6 + CKD stg 4 eGFR 24',
    predictedProb: 0.631,
    riskTier: 'High',
    topDriver: 'Prior Creatinine (2.6 mg/dL)',
    recommendedIntervention: 'Nephrology Day-3 home lab draw + diuretic titration call',
    assignedOwner: 'Thane Renal Nurse',
    daysSinceLastAdmission: 24,
    opdVisits90d: 4,
    abnormalLabPanels180d: 7,
    abnormalToTotalRatio: 0.49,
    icuHoursToLosRatio: 0.22,
    priorCreatinineMgDl: 2.6,
    netBillInr: 86200,
  },
  {
    patientId: 'UHID-25-10305',
    encounterId: 'MUM-88435',
    admissionDate: '2025-12-06',
    losDays: 8.5,
    wardUnit: 'CTVS Post-Op Ward',
    patientAlias: 'A. Nair (66M)',
    hospitalBranch: 'Andheri East',
    age: 66,
    diagnosisText: 'Post-CABG Day 6 sternal serous ooze + low-grade fever',
    predictedProb: 0.592,
    riskTier: 'High',
    topDriver: 'Diagnosis NLP Acuity (0.88)',
    recommendedIntervention: 'Hold 24h for wound culture clearance + surgical tele-follow-up',
    assignedOwner: 'Cardiac Surgery Ward',
    daysSinceLastAdmission: 19,
    opdVisits90d: 3,
    abnormalLabPanels180d: 5,
    abnormalToTotalRatio: 0.44,
    icuHoursToLosRatio: 0.52,
    priorCreatinineMgDl: 1.45,
    netBillInr: 215000,
  },
  {
    patientId: 'UHID-25-10621',
    encounterId: 'MUM-88441',
    admissionDate: '2025-12-11',
    losDays: 4.6,
    wardUnit: 'Internal Medicine B',
    patientAlias: 'P. Joshi (59F)',
    hospitalBranch: 'Dadar Central',
    age: 59,
    diagnosisText: 'CAP RLL w/ resolving hypoxia + mild hyponatremia Na 132',
    predictedProb: 0.476,
    riskTier: 'Moderate',
    topDriver: 'Abnormal Lab Ratio (42%)',
    recommendedIntervention: 'Pharmacist med-reconciliation + Day-5 priority OPD BMP repeat',
    assignedOwner: 'Discharge Pharmacist',
    daysSinceLastAdmission: 48,
    opdVisits90d: 3,
    abnormalLabPanels180d: 4,
    abnormalToTotalRatio: 0.42,
    icuHoursToLosRatio: 0.18,
    priorCreatinineMgDl: 1.24,
    netBillInr: 64000,
  },
  {
    patientId: 'UHID-25-10073',
    encounterId: 'MUM-88448',
    admissionDate: '2025-12-12',
    losDays: 4.2,
    wardUnit: 'Coronary Care Ward',
    patientAlias: 'V. Patwardhan (61M)',
    hospitalBranch: 'Bandra West',
    age: 61,
    diagnosisText: 'NSTEMI s/p single-vessel PCI, EF 42%, stable angina',
    predictedProb: 0.438,
    riskTier: 'Moderate',
    topDriver: 'ICU / Total Stay Ratio (35%)',
    recommendedIntervention: 'Dual-antiplatelet counseling + Day-5 cardiology clinic slot',
    assignedOwner: 'Cardiac Rehab Coordinator',
    daysSinceLastAdmission: 64,
    opdVisits90d: 2,
    abnormalLabPanels180d: 3,
    abnormalToTotalRatio: 0.34,
    icuHoursToLosRatio: 0.35,
    priorCreatinineMgDl: 1.18,
    netBillInr: 148000,
  },
  {
    patientId: 'UHID-25-10758',
    encounterId: 'MUM-88453',
    admissionDate: '2025-12-11',
    losDays: 4.0,
    wardUnit: 'Endocrinology & Wound',
    patientAlias: 'K. Sawant (55M)',
    hospitalBranch: 'Thane Hub',
    age: 55,
    diagnosisText: 'T2DM w/ foot cellulitis resolving on oral linezolid',
    predictedProb: 0.394,
    riskTier: 'Moderate',
    topDriver: 'OPD Visits 90d (4 visits)',
    recommendedIntervention: 'Day-5 wound dressing check + glycemic tele-coaching call',
    assignedOwner: 'Thane OPD Triage',
    daysSinceLastAdmission: 72,
    opdVisits90d: 4,
    abnormalLabPanels180d: 3,
    abnormalToTotalRatio: 0.31,
    icuHoursToLosRatio: 0.0,
    priorCreatinineMgDl: 1.31,
    netBillInr: 51400,
  },
  {
    patientId: 'UHID-25-10249',
    encounterId: 'MUM-88460',
    admissionDate: '2025-12-13',
    losDays: 3.3,
    wardUnit: 'Neurology Telemetry',
    patientAlias: 'N. Mehta (67F)',
    hospitalBranch: 'Andheri East',
    age: 67,
    diagnosisText: 'TIA resolved + hypertension 154/90, carotid Doppler mild',
    predictedProb: 0.362,
    riskTier: 'Moderate',
    topDriver: 'Patient Age Factor (67 yrs)',
    recommendedIntervention: 'BP home-log setup + Day-5 neurology OPD appointment',
    assignedOwner: 'Stroke Navigator',
    daysSinceLastAdmission: 95,
    opdVisits90d: 3,
    abnormalLabPanels180d: 2,
    abnormalToTotalRatio: 0.28,
    icuHoursToLosRatio: 0.14,
    priorCreatinineMgDl: 1.05,
    netBillInr: 58900,
  },
  {
    patientId: 'UHID-25-10960',
    encounterId: 'MUM-88469',
    admissionDate: '2025-12-14',
    losDays: 2.8,
    wardUnit: 'Acute Medicine Ward',
    patientAlias: 'A. Sharma (34M)',
    hospitalBranch: 'Andheri East',
    age: 34,
    diagnosisText: 'Dengue NS1+ w/ thrombocytopenia plt 58k rising, afebrile',
    predictedProb: 0.118,
    riskTier: 'Low',
    topDriver: 'Days Since Last Admit (365d)',
    recommendedIntervention: 'Standard discharge summary + automated Day-7 WhatsApp check',
    assignedOwner: 'Automated Tele-Care',
    daysSinceLastAdmission: 365,
    opdVisits90d: 1,
    abnormalLabPanels180d: 1,
    abnormalToTotalRatio: 0.18,
    icuHoursToLosRatio: 0.0,
    priorCreatinineMgDl: 0.86,
    netBillInr: 28400,
  },
  {
    patientId: 'UHID-25-10514',
    encounterId: 'MUM-88474',
    admissionDate: '2025-12-15',
    losDays: 1.9,
    wardUnit: 'GI Surgery Short-Stay',
    patientAlias: 'S. Iyer (41F)',
    hospitalBranch: 'Bandra West',
    age: 41,
    diagnosisText: 'Laparoscopic cholecystectomy uncomplicated, tolerating diet',
    predictedProb: 0.089,
    riskTier: 'Low',
    topDriver: 'Diagnosis NLP Acuity (0.18)',
    recommendedIntervention: 'Standard surgical discharge + Day-7 suture check message',
    assignedOwner: 'Automated Tele-Care',
    daysSinceLastAdmission: 365,
    opdVisits90d: 1,
    abnormalLabPanels180d: 0,
    abnormalToTotalRatio: 0.08,
    icuHoursToLosRatio: 0.0,
    priorCreatinineMgDl: 0.78,
    netBillInr: 44200,
  },
  {
    patientId: 'UHID-25-11032',
    encounterId: 'MUM-88481',
    admissionDate: '2025-12-15',
    losDays: 1.6,
    wardUnit: 'General Medicine A',
    patientAlias: 'R. Verma (29M)',
    hospitalBranch: 'Thane Hub',
    age: 29,
    diagnosisText: 'Acute viral gastroenteritis rehydrated, electrolytes normal',
    predictedProb: 0.074,
    riskTier: 'Low',
    topDriver: 'Abnormal Labs 180d (0 panels)',
    recommendedIntervention: 'Routine discharge instructions + hydration sheet',
    assignedOwner: 'Ward Resident',
    daysSinceLastAdmission: 365,
    opdVisits90d: 1,
    abnormalLabPanels180d: 0,
    abnormalToTotalRatio: 0.05,
    icuHoursToLosRatio: 0.0,
    priorCreatinineMgDl: 0.82,
    netBillInr: 19600,
  },
  {
    patientId: 'UHID-25-10488',
    encounterId: 'MUM-88489',
    admissionDate: '2025-12-14',
    losDays: 2.1,
    wardUnit: 'ENT & Head-Neck',
    patientAlias: 'D. Gokhale (48F)',
    hospitalBranch: 'Dadar Central',
    age: 48,
    diagnosisText: 'Elective septoplasty + FESS, vitals stable, afebrile',
    predictedProb: 0.142,
    riskTier: 'Low',
    topDriver: 'ICU / Total Stay Ratio (0%)',
    recommendedIntervention: 'Routine ENT discharge + Day-7 automated symptom check',
    assignedOwner: 'Automated Tele-Care',
    daysSinceLastAdmission: 280,
    opdVisits90d: 2,
    abnormalLabPanels180d: 1,
    abnormalToTotalRatio: 0.12,
    icuHoursToLosRatio: 0.0,
    priorCreatinineMgDl: 0.88,
    netBillInr: 36800,
  },
];

export interface LosReadmissionPoint {
  id: string;
  hospitalBranch: HospitalBranch;
  losDays: number;
  readmissionProbPct: number;
  riskTier: 'Low' | 'Moderate' | 'High';
  encounterCount: number;
  clinicalProfile: string;
  icuSharePct: number;
}

export const LOS_READMISSION_SCATTER: LosReadmissionPoint[] = [
  // Bandra West (Tertiary Cardiac & Renal — longer LOS tail, higher complex risk)
  { id: 'BW-01', hospitalBranch: 'Bandra West', losDays: 1.4, readmissionProbPct: 11.2, riskTier: 'Low', encounterCount: 4120, clinicalProfile: 'Day-care elective CAG / angioplasty check', icuSharePct: 0 },
  { id: 'BW-02', hospitalBranch: 'Bandra West', losDays: 2.1, readmissionProbPct: 43.8, riskTier: 'Moderate', encounterCount: 1680, clinicalProfile: 'Early discharge paroxysmal AFib w/ tachycardia', icuSharePct: 12 },
  { id: 'BW-03', hospitalBranch: 'Bandra West', losDays: 2.6, readmissionProbPct: 14.6, riskTier: 'Low', encounterCount: 3840, clinicalProfile: 'Uncomplicated laparoscopic cholecystectomy', icuSharePct: 0 },
  { id: 'BW-04', hospitalBranch: 'Bandra West', losDays: 3.4, readmissionProbPct: 24.5, riskTier: 'Low', encounterCount: 3290, clinicalProfile: 'Stable hypertension + mild CKD stage 2', icuSharePct: 8 },
  { id: 'BW-05', hospitalBranch: 'Bandra West', losDays: 4.3, readmissionProbPct: 39.2, riskTier: 'Moderate', encounterCount: 2450, clinicalProfile: 'NSTEMI s/p single-vessel PCI, EF 42%', icuSharePct: 35 },
  { id: 'BW-06', hospitalBranch: 'Bandra West', losDays: 5.1, readmissionProbPct: 48.6, riskTier: 'Moderate', encounterCount: 2180, clinicalProfile: 'Cardiorenal syndrome w/ diuretic titration', icuSharePct: 28 },
  { id: 'BW-07', hospitalBranch: 'Bandra West', losDays: 6.4, readmissionProbPct: 58.4, riskTier: 'High', encounterCount: 1740, clinicalProfile: 'ADHF w/ orthopnoea + elevated NT-proBNP', icuSharePct: 42 },
  { id: 'BW-08', hospitalBranch: 'Bandra West', losDays: 7.8, readmissionProbPct: 64.9, riskTier: 'High', encounterCount: 1420, clinicalProfile: 'Post-CABG Day 7 sternal ooze + CKD 3b', icuSharePct: 48 },
  { id: 'BW-09', hospitalBranch: 'Bandra West', losDays: 9.2, readmissionProbPct: 71.5, riskTier: 'High', encounterCount: 1120, clinicalProfile: 'Recurrent decompensated CHF + hyponatremia', icuSharePct: 55 },
  { id: 'BW-10', hospitalBranch: 'Bandra West', losDays: 11.4, readmissionProbPct: 76.8, riskTier: 'High', encounterCount: 840, clinicalProfile: 'Multivessel CABG + acute kidney injury', icuSharePct: 62 },
  { id: 'BW-11', hospitalBranch: 'Bandra West', losDays: 13.6, readmissionProbPct: 82.4, riskTier: 'High', encounterCount: 590, clinicalProfile: 'Sepsis-complicated endocarditis + dialysis', icuSharePct: 68 },

  // Andheri East (Acute Trauma & Ortho — shorter median LOS, low infectious tail)
  { id: 'AE-01', hospitalBranch: 'Andheri East', losDays: 1.3, readmissionProbPct: 7.8, riskTier: 'Low', encounterCount: 4680, clinicalProfile: 'Minor trauma / arthroscopic knee repair', icuSharePct: 0 },
  { id: 'AE-02', hospitalBranch: 'Andheri East', losDays: 1.9, readmissionProbPct: 12.1, riskTier: 'Low', encounterCount: 4210, clinicalProfile: 'Dengue NS1+ resolving thrombocytopenia', icuSharePct: 0 },
  { id: 'AE-03', hospitalBranch: 'Andheri East', losDays: 2.3, readmissionProbPct: 36.4, riskTier: 'Moderate', encounterCount: 1590, clinicalProfile: 'LAMA / early ortho discharge w/ uncontrolled pain', icuSharePct: 6 },
  { id: 'AE-04', hospitalBranch: 'Andheri East', losDays: 3.1, readmissionProbPct: 18.9, riskTier: 'Low', encounterCount: 3420, clinicalProfile: 'ORIF distal radius + mild anemia', icuSharePct: 4 },
  { id: 'AE-05', hospitalBranch: 'Andheri East', losDays: 3.8, readmissionProbPct: 28.4, riskTier: 'Low', encounterCount: 2740, clinicalProfile: 'TIA observation + carotid Doppler workup', icuSharePct: 14 },
  { id: 'AE-06', hospitalBranch: 'Andheri East', losDays: 4.7, readmissionProbPct: 41.2, riskTier: 'Moderate', encounterCount: 1960, clinicalProfile: 'Total hip replacement + anticoagulation bridge', icuSharePct: 18 },
  { id: 'AE-07', hospitalBranch: 'Andheri East', losDays: 5.9, readmissionProbPct: 52.8, riskTier: 'Moderate', encounterCount: 1490, clinicalProfile: 'Polytrauma femur fixation + fever workup', icuSharePct: 34 },
  { id: 'AE-08', hospitalBranch: 'Andheri East', losDays: 7.2, readmissionProbPct: 59.6, riskTier: 'High', encounterCount: 1180, clinicalProfile: 'Post-surgical wound SSI + T2DM hyperglycemia', icuSharePct: 41 },
  { id: 'AE-09', hospitalBranch: 'Andheri East', losDays: 8.9, readmissionProbPct: 66.2, riskTier: 'High', encounterCount: 890, clinicalProfile: 'Cervical spine decompression + ICU step-down', icuSharePct: 54 },
  { id: 'AE-10', hospitalBranch: 'Andheri East', losDays: 10.8, readmissionProbPct: 72.1, riskTier: 'High', encounterCount: 620, clinicalProfile: 'Traumatic subdural bleed + aspiration risk', icuSharePct: 61 },

  // Dadar Central (Geriatric & Pulmonology — COPD/CAP bimodal short & extended risk)
  { id: 'DC-01', hospitalBranch: 'Dadar Central', losDays: 1.6, readmissionProbPct: 14.4, riskTier: 'Low', encounterCount: 3180, clinicalProfile: 'Elective septoplasty + FESS uncomplicated', icuSharePct: 0 },
  { id: 'DC-02', hospitalBranch: 'Dadar Central', losDays: 1.8, readmissionProbPct: 46.2, riskTier: 'Moderate', encounterCount: 1720, clinicalProfile: 'Early discharge asthma/COPD overlap flare', icuSharePct: 15 },
  { id: 'DC-03', hospitalBranch: 'Dadar Central', losDays: 2.9, readmissionProbPct: 22.6, riskTier: 'Low', encounterCount: 2890, clinicalProfile: 'Community-acquired pneumonia, SpO2 95%', icuSharePct: 5 },
  { id: 'DC-04', hospitalBranch: 'Dadar Central', losDays: 3.7, readmissionProbPct: 35.8, riskTier: 'Moderate', encounterCount: 2340, clinicalProfile: 'Geriatric UTI + mild hyponatremia Na 133', icuSharePct: 10 },
  { id: 'DC-05', hospitalBranch: 'Dadar Central', losDays: 4.5, readmissionProbPct: 47.4, riskTier: 'Moderate', encounterCount: 2050, clinicalProfile: 'CAP RLL w/ resolving hypoxia + CRP 94', icuSharePct: 22 },
  { id: 'DC-06', hospitalBranch: 'Dadar Central', losDays: 5.6, readmissionProbPct: 56.8, riskTier: 'High', encounterCount: 1690, clinicalProfile: 'COPD exacerbation w/ NIV step-down', icuSharePct: 38 },
  { id: 'DC-07', hospitalBranch: 'Dadar Central', losDays: 6.9, readmissionProbPct: 63.5, riskTier: 'High', encounterCount: 1410, clinicalProfile: 'Hypercapnic respiratory failure + cor pulmonale', icuSharePct: 46 },
  { id: 'DC-08', hospitalBranch: 'Dadar Central', losDays: 8.4, readmissionProbPct: 68.8, riskTier: 'High', encounterCount: 1080, clinicalProfile: 'Geriatric sepsis + delirium + hypoalbuminemia', icuSharePct: 51 },
  { id: 'DC-09', hospitalBranch: 'Dadar Central', losDays: 10.3, readmissionProbPct: 74.6, riskTier: 'High', encounterCount: 790, clinicalProfile: 'Interstitial lung disease acute flare + O2 dep', icuSharePct: 58 },
  { id: 'DC-10', hospitalBranch: 'Dadar Central', losDays: 12.7, readmissionProbPct: 79.4, riskTier: 'High', encounterCount: 540, clinicalProfile: 'Prolonged ventilator wean + multi-comorbid CHF', icuSharePct: 66 },

  // Thane Hub (Metabolic & Infectious — rapid turnaround, renal/glycemic readmission spike)
  { id: 'TH-01', hospitalBranch: 'Thane Hub', losDays: 1.2, readmissionProbPct: 7.4, riskTier: 'Low', encounterCount: 4410, clinicalProfile: 'Acute viral gastroenteritis rehydrated', icuSharePct: 0 },
  { id: 'TH-02', hospitalBranch: 'Thane Hub', losDays: 2.0, readmissionProbPct: 16.5, riskTier: 'Low', encounterCount: 3560, clinicalProfile: 'Enteric fever / malaria stable afebrile', icuSharePct: 0 },
  { id: 'TH-03', hospitalBranch: 'Thane Hub', losDays: 2.4, readmissionProbPct: 41.9, riskTier: 'Moderate', encounterCount: 1640, clinicalProfile: 'Rapid DKA stabilization w/ missed Day-0 Cr', icuSharePct: 24 },
  { id: 'TH-04', hospitalBranch: 'Thane Hub', losDays: 3.3, readmissionProbPct: 27.8, riskTier: 'Low', encounterCount: 2810, clinicalProfile: 'T2DM cellulitis on oral linezolid', icuSharePct: 4 },
  { id: 'TH-05', hospitalBranch: 'Thane Hub', losDays: 4.1, readmissionProbPct: 39.6, riskTier: 'Moderate', encounterCount: 2140, clinicalProfile: 'Uncontrolled HbA1c 10.2 + diabetic neuropathy', icuSharePct: 12 },
  { id: 'TH-06', hospitalBranch: 'Thane Hub', losDays: 5.2, readmissionProbPct: 51.4, riskTier: 'Moderate', encounterCount: 1680, clinicalProfile: 'CKD stage 3b fluid overload + hyperkalemia', icuSharePct: 26 },
  { id: 'TH-07', hospitalBranch: 'Thane Hub', losDays: 6.6, readmissionProbPct: 61.8, riskTier: 'High', encounterCount: 1320, clinicalProfile: 'T2DM + CKD stage 4 eGFR 24 + Cr 2.6 mg/dL', icuSharePct: 32 },
  { id: 'TH-08', hospitalBranch: 'Thane Hub', losDays: 8.1, readmissionProbPct: 67.4, riskTier: 'High', encounterCount: 980, clinicalProfile: 'Diabetic foot osteomyelitis + renal impairment', icuSharePct: 39 },
  { id: 'TH-09', hospitalBranch: 'Thane Hub', losDays: 9.8, readmissionProbPct: 73.2, riskTier: 'High', encounterCount: 710, clinicalProfile: 'Urosepsis + AKI on CKD requiring ICU monitoring', icuSharePct: 52 },
  { id: 'TH-10', hospitalBranch: 'Thane Hub', losDays: 12.1, readmissionProbPct: 77.9, riskTier: 'High', encounterCount: 480, clinicalProfile: 'Decompensated cirrhosis + hepatorenal overlap', icuSharePct: 59 },
];

export interface RegionalHospitalPerformance {
  branch: HospitalBranch;
  zone: string;
  testEncounters: number;
  observedRate: number;
  recallTpr: number;
  fnrMissedRate: number;
  fprFalseAlarmRate: number;
  rocAuc: number;
  brierScore: number;
  ecePreCal: number;
  ecePostCal: number;
  psi: number;
  status: 'Nominal' | 'Recalibrated';
}

export const REGIONAL_HOSPITAL_PERFORMANCE: RegionalHospitalPerformance[] = [
  {
    branch: 'Bandra West',
    zone: 'Western Suburbs (Tertiary Cardiac & Renal)',
    testEncounters: 23310,
    observedRate: 0.157,
    recallTpr: 0.579,
    fnrMissedRate: 0.421,
    fprFalseAlarmRate: 0.071,
    rocAuc: 0.841,
    brierScore: 0.092,
    ecePreCal: 0.016,
    ecePostCal: 0.006,
    psi: 0.031,
    status: 'Nominal',
  },
  {
    branch: 'Andheri East',
    zone: 'MIDC / Airport Corridor (Acute Trauma & Ortho)',
    testEncounters: 21965,
    observedRate: 0.140,
    recallTpr: 0.568,
    fnrMissedRate: 0.432,
    fprFalseAlarmRate: 0.068,
    rocAuc: 0.834,
    brierScore: 0.094,
    ecePreCal: 0.019,
    ecePostCal: 0.007,
    psi: 0.038,
    status: 'Nominal',
  },
  {
    branch: 'Dadar Central',
    zone: 'South-Central Mumbai (Geriatric & Pulmonology)',
    testEncounters: 18252,
    observedRate: 0.152,
    recallTpr: 0.574,
    fnrMissedRate: 0.426,
    fprFalseAlarmRate: 0.072,
    rocAuc: 0.838,
    brierScore: 0.091,
    ecePreCal: 0.014,
    ecePostCal: 0.005,
    psi: 0.029,
    status: 'Nominal',
  },
  {
    branch: 'Thane Hub',
    zone: 'Eastern Express Catchment (Metabolic & Infectious)',
    testEncounters: 17250,
    observedRate: 0.136,
    recallTpr: 0.561,
    fnrMissedRate: 0.439,
    fprFalseAlarmRate: 0.064,
    rocAuc: 0.826,
    brierScore: 0.098,
    ecePreCal: 0.041,
    ecePostCal: 0.007,
    psi: 0.064,
    status: 'Recalibrated',
  },
];

export interface RegionalCalibrationBin {
  predictedPct: number;
  idealPct: number;
  bandraPostPct: number;
  andheriPostPct: number;
  dadarPostPct: number;
  thanePostPct: number;
  bandraPrePct: number;
  andheriPrePct: number;
  dadarPrePct: number;
  thanePrePct: number;
}

export const REGIONAL_CALIBRATION_CURVES: RegionalCalibrationBin[] = [
  {
    predictedPct: 10,
    idealPct: 10,
    bandraPostPct: 10.4,
    andheriPostPct: 9.7,
    dadarPostPct: 10.2,
    thanePostPct: 9.5,
    bandraPrePct: 11.4,
    andheriPrePct: 8.7,
    dadarPrePct: 11.1,
    thanePrePct: 13.6,
  },
  {
    predictedPct: 20,
    idealPct: 20,
    bandraPostPct: 20.5,
    andheriPostPct: 19.4,
    dadarPostPct: 20.1,
    thanePostPct: 19.3,
    bandraPrePct: 21.6,
    andheriPrePct: 18.2,
    dadarPrePct: 21.2,
    thanePrePct: 24.4,
  },
  {
    predictedPct: 30,
    idealPct: 30,
    bandraPostPct: 30.6,
    andheriPostPct: 29.5,
    dadarPostPct: 30.2,
    thanePostPct: 29.4,
    bandraPrePct: 31.8,
    andheriPrePct: 28.0,
    dadarPrePct: 31.4,
    thanePrePct: 34.9,
  },
  {
    predictedPct: 40,
    idealPct: 40,
    bandraPostPct: 40.4,
    andheriPostPct: 39.3,
    dadarPostPct: 39.9,
    thanePostPct: 39.6,
    bandraPrePct: 41.7,
    andheriPrePct: 38.1,
    dadarPrePct: 41.3,
    thanePrePct: 45.1,
  },
  {
    predictedPct: 50,
    idealPct: 50,
    bandraPostPct: 50.5,
    andheriPostPct: 49.4,
    dadarPostPct: 50.1,
    thanePostPct: 49.2,
    bandraPrePct: 51.9,
    andheriPrePct: 47.8,
    dadarPrePct: 51.5,
    thanePrePct: 55.4,
  },
  {
    predictedPct: 60,
    idealPct: 60,
    bandraPostPct: 60.4,
    andheriPostPct: 59.5,
    dadarPostPct: 60.2,
    thanePostPct: 59.4,
    bandraPrePct: 61.6,
    andheriPrePct: 57.9,
    dadarPrePct: 61.2,
    thanePrePct: 64.9,
  },
  {
    predictedPct: 70,
    idealPct: 70,
    bandraPostPct: 70.6,
    andheriPostPct: 69.3,
    dadarPostPct: 69.8,
    thanePostPct: 69.4,
    bandraPrePct: 71.7,
    andheriPrePct: 68.1,
    dadarPrePct: 71.1,
    thanePrePct: 74.3,
  },
  {
    predictedPct: 80,
    idealPct: 80,
    bandraPostPct: 80.3,
    andheriPostPct: 79.4,
    dadarPostPct: 79.9,
    thanePostPct: 79.1,
    bandraPrePct: 81.2,
    andheriPrePct: 78.3,
    dadarPrePct: 80.9,
    thanePrePct: 83.6,
  },
];

export interface HospitalCostBreakdown {
  branch: HospitalBranch;
  avgIndexEpisodeInr: number;
  avgReadmitCostInr: number;
  monthlyPreventableSpendLakhs: number;
  monthlyInterventionCostLakhs: number;
  monthlyGrossSavingsLakhs: number;
  monthlyNetSavingsLakhs: number;
  gstLeakageRecoveredCr: number;
  roiMultiple: number;
}

export const HOSPITAL_COST_BREAKDOWNS: HospitalCostBreakdown[] = [
  {
    branch: 'Bandra West',
    avgIndexEpisodeInr: 128400,
    avgReadmitCostInr: 56400,
    monthlyPreventableSpendLakhs: 142.8,
    monthlyInterventionCostLakhs: 12.6,
    monthlyGrossSavingsLakhs: 54.4,
    monthlyNetSavingsLakhs: 41.8,
    gstLeakageRecoveredCr: 5.4,
    roiMultiple: 4.3,
  },
  {
    branch: 'Andheri East',
    avgIndexEpisodeInr: 78900,
    avgReadmitCostInr: 45800,
    monthlyPreventableSpendLakhs: 118.2,
    monthlyInterventionCostLakhs: 10.2,
    monthlyGrossSavingsLakhs: 43.9,
    monthlyNetSavingsLakhs: 33.7,
    gstLeakageRecoveredCr: 4.7,
    roiMultiple: 4.3,
  },
  {
    branch: 'Dadar Central',
    avgIndexEpisodeInr: 86200,
    avgReadmitCostInr: 49200,
    monthlyPreventableSpendLakhs: 109.6,
    monthlyInterventionCostLakhs: 8.9,
    monthlyGrossSavingsLakhs: 36.8,
    monthlyNetSavingsLakhs: 27.9,
    gstLeakageRecoveredCr: 4.1,
    roiMultiple: 4.1,
  },
  {
    branch: 'Thane Hub',
    avgIndexEpisodeInr: 64500,
    avgReadmitCostInr: 41200,
    monthlyPreventableSpendLakhs: 82.4,
    monthlyInterventionCostLakhs: 7.4,
    monthlyGrossSavingsLakhs: 27.3,
    monthlyNetSavingsLakhs: 19.9,
    gstLeakageRecoveredCr: 4.2,
    roiMultiple: 3.7,
  },
];

export interface DoctorWorkloadRecord {
  id: string;
  doctorName: string;
  specialty: string;
  hospitalBranch: HospitalBranch;
  activeInpatients: number;
  maxSafeCaseload: number;
  highRiskDischargesT24h: number;
  pendingDischargeSummaries: number;
  weeklyDutyHours: number;
  avgPanelReadmitProb: number;
  shiftWindow: string;
}

export const DOCTOR_WORKLOAD_ROSTER: DoctorWorkloadRecord[] = [
  {
    id: 'DOC-BW-01',
    doctorName: 'Dr. Arvind Deshmukh',
    specialty: 'Cardiology (HF Unit)',
    hospitalBranch: 'Bandra West',
    activeInpatients: 25,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 7,
    pendingDischargeSummaries: 5,
    weeklyDutyHours: 64,
    avgPanelReadmitProb: 0.39,
    shiftWindow: '07:30–17:30 IST · ICCU + Ward',
  },
  {
    id: 'DOC-BW-02',
    doctorName: 'Dr. Kavita Rao',
    specialty: 'Nephrology',
    hospitalBranch: 'Bandra West',
    activeInpatients: 15,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 3,
    pendingDischargeSummaries: 1,
    weeklyDutyHours: 48,
    avgPanelReadmitProb: 0.28,
    shiftWindow: '09:00–17:00 IST · Renal Wing',
  },
  {
    id: 'DOC-BW-03',
    doctorName: 'Dr. Sameer Merchant',
    specialty: 'Internal Medicine',
    hospitalBranch: 'Bandra West',
    activeInpatients: 19,
    maxSafeCaseload: 21,
    highRiskDischargesT24h: 4,
    pendingDischargeSummaries: 2,
    weeklyDutyHours: 53,
    avgPanelReadmitProb: 0.24,
    shiftWindow: '08:00–16:30 IST · General Ward',
  },
  {
    id: 'DOC-AE-01',
    doctorName: 'Dr. Rohan Kulkarni',
    specialty: 'Orthopedics & Trauma',
    hospitalBranch: 'Andheri East',
    activeInpatients: 24,
    maxSafeCaseload: 21,
    highRiskDischargesT24h: 6,
    pendingDischargeSummaries: 4,
    weeklyDutyHours: 61,
    avgPanelReadmitProb: 0.31,
    shiftWindow: '08:00–18:00 IST · Ortho Trauma',
  },
  {
    id: 'DOC-AE-02',
    doctorName: 'Dr. Sneha Joshi',
    specialty: 'Internal Medicine',
    hospitalBranch: 'Andheri East',
    activeInpatients: 14,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 2,
    pendingDischargeSummaries: 1,
    weeklyDutyHours: 46,
    avgPanelReadmitProb: 0.19,
    shiftWindow: '09:00–17:00 IST · Observation',
  },
  {
    id: 'DOC-AE-03',
    doctorName: 'Dr. Vikramaditya Sen',
    specialty: 'Acute Care & Surgery',
    hospitalBranch: 'Andheri East',
    activeInpatients: 18,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 4,
    pendingDischargeSummaries: 2,
    weeklyDutyHours: 52,
    avgPanelReadmitProb: 0.23,
    shiftWindow: '08:30–17:00 IST · Surgical Recovery',
  },
  {
    id: 'DOC-DC-01',
    doctorName: 'Dr. Meera Nair',
    specialty: 'Pulmonology & COPD',
    hospitalBranch: 'Dadar Central',
    activeInpatients: 23,
    maxSafeCaseload: 19,
    highRiskDischargesT24h: 6,
    pendingDischargeSummaries: 5,
    weeklyDutyHours: 63,
    avgPanelReadmitProb: 0.41,
    shiftWindow: '07:30–17:30 IST · Resp ICU',
  },
  {
    id: 'DOC-DC-02',
    doctorName: 'Dr. Harshad Patwardhan',
    specialty: 'Geriatric Medicine',
    hospitalBranch: 'Dadar Central',
    activeInpatients: 14,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 2,
    pendingDischargeSummaries: 1,
    weeklyDutyHours: 47,
    avgPanelReadmitProb: 0.26,
    shiftWindow: '09:00–17:00 IST · Geriatric Wing',
  },
  {
    id: 'DOC-DC-03',
    doctorName: 'Dr. Anjali Gokhale',
    specialty: 'Internal Medicine',
    hospitalBranch: 'Dadar Central',
    activeInpatients: 17,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 3,
    pendingDischargeSummaries: 2,
    weeklyDutyHours: 51,
    avgPanelReadmitProb: 0.25,
    shiftWindow: '08:30–16:30 IST · Medical Ward',
  },
  {
    id: 'DOC-TH-01',
    doctorName: 'Dr. Priya Sawant',
    specialty: 'Endocrinology & Metabolic',
    hospitalBranch: 'Thane Hub',
    activeInpatients: 22,
    maxSafeCaseload: 19,
    highRiskDischargesT24h: 5,
    pendingDischargeSummaries: 4,
    weeklyDutyHours: 59,
    avgPanelReadmitProb: 0.36,
    shiftWindow: '08:00–17:30 IST · Metabolic Unit',
  },
  {
    id: 'DOC-TH-02',
    doctorName: 'Dr. Nikhil Bapat',
    specialty: 'Infectious Disease',
    hospitalBranch: 'Thane Hub',
    activeInpatients: 13,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 2,
    pendingDischargeSummaries: 1,
    weeklyDutyHours: 45,
    avgPanelReadmitProb: 0.17,
    shiftWindow: '09:00–17:00 IST · Fever & ID Ward',
  },
  {
    id: 'DOC-TH-03',
    doctorName: 'Dr. Farhan Qureshi',
    specialty: 'Critical Care Step-Down',
    hospitalBranch: 'Thane Hub',
    activeInpatients: 18,
    maxSafeCaseload: 20,
    highRiskDischargesT24h: 4,
    pendingDischargeSummaries: 2,
    weeklyDutyHours: 54,
    avgPanelReadmitProb: 0.29,
    shiftWindow: '08:00–17:00 IST · Step-Down HDU',
  },
];

export interface PincodeClusterRecord {
  pincode: string;
  locality: string;
  hospitalBranch: HospitalBranch;
  zoneBand:
    | 'Eastern Express & Thane'
    | 'MIDC & Powai Corridor'
    | 'Western Suburbs (Bandra–Khar)'
    | 'Island City & Dadar';
  gridRow: number; // 0 (North/Thane) -> 4 (South-Central/Parel)
  gridCol: number; // 0 (West Coast) -> 4 (East Expressway)
  encounters24m: number;
  readmissionRatePct: number;
  highRiskSharePct: number;
  avgTransitMinutes: number;
  oofPincodeDeltaPct: number;
  clusterTier: 'Hotspot Cluster' | 'Elevated Cluster' | 'Moderate' | 'Low Baseline';
  dominantCondition: string;
  recommendedAction: string;
}

export const MUMBAI_PINCODE_CLUSTERS: PincodeClusterRecord[] = [
  // Row 0: Thane & Eastern Express North
  {
    pincode: '400607',
    locality: 'Ghodbunder Road',
    hospitalBranch: 'Thane Hub',
    zoneBand: 'Eastern Express & Thane',
    gridRow: 0,
    gridCol: 1,
    encounters24m: 19420,
    readmissionRatePct: 14.9,
    highRiskSharePct: 16.2,
    avgTransitMinutes: 38,
    oofPincodeDeltaPct: 1.4,
    clusterTier: 'Moderate',
    dominantCondition: 'T2DM Hyperglycemia + Post-Op Follow-Up Lag',
    recommendedAction: 'Route mobile phlebotomy van Tue/Fri morning along Ghodbunder belt',
  },
  {
    pincode: '400601',
    locality: 'Thane West · Naupada',
    hospitalBranch: 'Thane Hub',
    zoneBand: 'Eastern Express & Thane',
    gridRow: 0,
    gridCol: 2,
    encounters24m: 26840,
    readmissionRatePct: 13.8,
    highRiskSharePct: 14.5,
    avgTransitMinutes: 19,
    oofPincodeDeltaPct: 0.4,
    clusterTier: 'Moderate',
    dominantCondition: 'Elective Cardiac Stent + Hypertensive Urgency',
    recommendedAction: 'Standard Day-5 OPD cardiology slot + pharmacist adherence call',
  },
  {
    pincode: '400602',
    locality: 'Thane East · Kopri',
    hospitalBranch: 'Thane Hub',
    zoneBand: 'Eastern Express & Thane',
    gridRow: 0,
    gridCol: 3,
    encounters24m: 18110,
    readmissionRatePct: 16.9,
    highRiskSharePct: 19.8,
    avgTransitMinutes: 27,
    oofPincodeDeltaPct: 2.6,
    clusterTier: 'Elevated Cluster',
    dominantCondition: 'CKD Stage 3b/4 + Diuretic Electrolyte Drift',
    recommendedAction: 'Schedule Day-3 home BMP draw + nephrology RN titration call',
  },
  {
    pincode: '400612',
    locality: 'Kalwa · Mumbra',
    hospitalBranch: 'Thane Hub',
    zoneBand: 'Eastern Express & Thane',
    gridRow: 0,
    gridCol: 4,
    encounters24m: 16490,
    readmissionRatePct: 20.6,
    highRiskSharePct: 25.4,
    avgTransitMinutes: 52,
    oofPincodeDeltaPct: 5.1,
    clusterTier: 'Hotspot Cluster',
    dominantCondition: 'Uncontrolled T2DM + Monsoon Infectious Fever',
    recommendedAction: 'Deploy Thane community health worker + Day-2 antibiotic compliance visit',
  },
  {
    pincode: '400080',
    locality: 'Mulund West',
    hospitalBranch: 'Thane Hub',
    zoneBand: 'Eastern Express & Thane',
    gridRow: 1,
    gridCol: 4,
    encounters24m: 17760,
    readmissionRatePct: 12.1,
    highRiskSharePct: 12.4,
    avgTransitMinutes: 24,
    oofPincodeDeltaPct: -1.6,
    clusterTier: 'Low Baseline',
    dominantCondition: 'Elective Ortho & Mild Respiratory',
    recommendedAction: 'Automated Day-7 WhatsApp triage check; low ambulance backlog',
  },

  // Row 1: Andheri West -> MIDC -> Powai Corridor
  {
    pincode: '400058',
    locality: 'Andheri West · DN Nagar',
    hospitalBranch: 'Andheri East',
    zoneBand: 'MIDC & Powai Corridor',
    gridRow: 1,
    gridCol: 0,
    encounters24m: 23180,
    readmissionRatePct: 13.1,
    highRiskSharePct: 13.6,
    avgTransitMinutes: 26,
    oofPincodeDeltaPct: -0.9,
    clusterTier: 'Low Baseline',
    dominantCondition: 'Post-Arthroplasty + Elective GI Recovery',
    recommendedAction: 'Standard home physiotherapy guide + Day-7 symptom verification',
  },
  {
    pincode: '400069',
    locality: 'Andheri East · Chakala',
    hospitalBranch: 'Andheri East',
    zoneBand: 'MIDC & Powai Corridor',
    gridRow: 1,
    gridCol: 1,
    encounters24m: 28410,
    readmissionRatePct: 14.6,
    highRiskSharePct: 15.8,
    avgTransitMinutes: 16,
    oofPincodeDeltaPct: 0.7,
    clusterTier: 'Moderate',
    dominantCondition: 'Acute Trauma Step-Down + NSAID Gastritis',
    recommendedAction: 'Discharge pharmacist PPI reconciliation + Day-5 OPD stitch check',
  },
  {
    pincode: '400093',
    locality: 'Andheri East · MIDC',
    hospitalBranch: 'Andheri East',
    zoneBand: 'MIDC & Powai Corridor',
    gridRow: 1,
    gridCol: 2,
    encounters24m: 27940,
    readmissionRatePct: 16.4,
    highRiskSharePct: 18.9,
    avgTransitMinutes: 18,
    oofPincodeDeltaPct: 2.1,
    clusterTier: 'Elevated Cluster',
    dominantCondition: 'Occupational Trauma + Dengue Thrombocytopenia',
    recommendedAction: 'Reserve 24h platelet/wound observation hold before discharge sign-off',
  },
  {
    pincode: '400059',
    locality: 'Marol · SEEPZ',
    hospitalBranch: 'Andheri East',
    zoneBand: 'MIDC & Powai Corridor',
    gridRow: 2,
    gridCol: 2,
    encounters24m: 22480,
    readmissionRatePct: 18.7,
    highRiskSharePct: 22.1,
    avgTransitMinutes: 31,
    oofPincodeDeltaPct: 3.8,
    clusterTier: 'Hotspot Cluster',
    dominantCondition: 'CAP Pneumonia + Undiagnosed CKD Creatinine Spike',
    recommendedAction: 'Mandatory Day-0 renal delta check + 48h tele-oximetry follow-up',
  },
  {
    pincode: '400072',
    locality: 'Powai · Saki Naka',
    hospitalBranch: 'Andheri East',
    zoneBand: 'MIDC & Powai Corridor',
    gridRow: 2,
    gridCol: 3,
    encounters24m: 23510,
    readmissionRatePct: 11.4,
    highRiskSharePct: 11.9,
    avgTransitMinutes: 25,
    oofPincodeDeltaPct: -2.2,
    clusterTier: 'Low Baseline',
    dominantCondition: 'Elective Laparoscopic + Acute Viral Fever',
    recommendedAction: 'Automated digital discharge summary + Day-7 symptom check',
  },

  // Row 2: Western Suburbs (Santacruz, Khar, Bandra, BKC)
  {
    pincode: '400054',
    locality: 'Santacruz West',
    hospitalBranch: 'Bandra West',
    zoneBand: 'Western Suburbs (Bandra–Khar)',
    gridRow: 2,
    gridCol: 0,
    encounters24m: 22890,
    readmissionRatePct: 14.2,
    highRiskSharePct: 15.1,
    avgTransitMinutes: 21,
    oofPincodeDeltaPct: 0.3,
    clusterTier: 'Moderate',
    dominantCondition: 'Atrial Fibrillation + Anticoagulation Titration',
    recommendedAction: 'Day-4 PT/INR home draw + Bandra anticoagulation clinic call',
  },
  {
    pincode: '400052',
    locality: 'Khar West',
    hospitalBranch: 'Bandra West',
    zoneBand: 'Western Suburbs (Bandra–Khar)',
    gridRow: 2,
    gridCol: 1,
    encounters24m: 24960,
    readmissionRatePct: 15.4,
    highRiskSharePct: 17.6,
    avgTransitMinutes: 14,
    oofPincodeDeltaPct: 1.1,
    clusterTier: 'Moderate',
    dominantCondition: 'Post-PCI NSTEMI + Geriatric Polypharmacy',
    recommendedAction: 'Dual-antiplatelet counseling + Day-5 cardiology clinic slot',
  },
  {
    pincode: '400050',
    locality: 'Bandra West · Pali',
    hospitalBranch: 'Bandra West',
    zoneBand: 'Western Suburbs (Bandra–Khar)',
    gridRow: 3,
    gridCol: 0,
    encounters24m: 34280,
    readmissionRatePct: 16.8,
    highRiskSharePct: 20.4,
    avgTransitMinutes: 12,
    oofPincodeDeltaPct: 2.3,
    clusterTier: 'Elevated Cluster',
    dominantCondition: 'ADHF Decompensation + Cardiorenal Syndrome',
    recommendedAction: 'Prioritize transitional cardiac nurse 48h call + Day-3 BNP/BMP',
  },
  {
    pincode: '400051',
    locality: 'Bandra East · BKC',
    hospitalBranch: 'Bandra West',
    zoneBand: 'Western Suburbs (Bandra–Khar)',
    gridRow: 3,
    gridCol: 2,
    encounters24m: 27420,
    readmissionRatePct: 17.6,
    highRiskSharePct: 21.5,
    avgTransitMinutes: 23,
    oofPincodeDeltaPct: 2.9,
    clusterTier: 'Elevated Cluster',
    dominantCondition: 'Post-CABG Sternal Surveillance + CKD 3a',
    recommendedAction: 'Wound culture clearance gate + Day-3 surgical dressing tele-check',
  },
  {
    pincode: '400016',
    locality: 'Mahim West',
    hospitalBranch: 'Bandra West',
    zoneBand: 'Western Suburbs (Bandra–Khar)',
    gridRow: 3,
    gridCol: 1,
    encounters24m: 23610,
    readmissionRatePct: 15.1,
    highRiskSharePct: 16.9,
    avgTransitMinutes: 17,
    oofPincodeDeltaPct: 0.9,
    clusterTier: 'Moderate',
    dominantCondition: 'Hypertensive Nephropathy + Diabetes',
    recommendedAction: 'Day-5 OPD lab repeat + BP log review via nursing desk',
  },

  // Row 3–4: Island City & Dadar Catchment
  {
    pincode: '400017',
    locality: 'Dharavi · Sion Link',
    hospitalBranch: 'Dadar Central',
    zoneBand: 'Island City & Dadar',
    gridRow: 3,
    gridCol: 3,
    encounters24m: 24860,
    readmissionRatePct: 21.4,
    highRiskSharePct: 27.2,
    avgTransitMinutes: 34,
    oofPincodeDeltaPct: 5.8,
    clusterTier: 'Hotspot Cluster',
    dominantCondition: 'Severe COPD Hypercapnia + Acute Respiratory Relapse',
    recommendedAction: 'Dispatch home respiratory therapist within 24h + reserve HDU buffer bed',
  },
  {
    pincode: '400028',
    locality: 'Dadar West · Shivaji Park',
    hospitalBranch: 'Dadar Central',
    zoneBand: 'Island City & Dadar',
    gridRow: 4,
    gridCol: 1,
    encounters24m: 21140,
    readmissionRatePct: 13.7,
    highRiskSharePct: 14.8,
    avgTransitMinutes: 15,
    oofPincodeDeltaPct: -0.4,
    clusterTier: 'Moderate',
    dominantCondition: 'Geriatric COPD + Mild Hyponatremia',
    recommendedAction: 'Inhaler technique check at discharge + Day-5 pulmonology review',
  },
  {
    pincode: '400014',
    locality: 'Dadar East · Naigaon',
    hospitalBranch: 'Dadar Central',
    zoneBand: 'Island City & Dadar',
    gridRow: 4,
    gridCol: 2,
    encounters24m: 22950,
    readmissionRatePct: 15.9,
    highRiskSharePct: 18.2,
    avgTransitMinutes: 14,
    oofPincodeDeltaPct: 1.5,
    clusterTier: 'Elevated Cluster',
    dominantCondition: 'Geriatric Pneumonia + Frailty Deconditioning',
    recommendedAction: 'Assign Dadar pulmonary rehab team + 48h tele-oximetry check',
  },
  {
    pincode: '400012',
    locality: 'Parel · Lalbaug',
    hospitalBranch: 'Dadar Central',
    zoneBand: 'Island City & Dadar',
    gridRow: 4,
    gridCol: 3,
    encounters24m: 19220,
    readmissionRatePct: 19.2,
    highRiskSharePct: 23.6,
    avgTransitMinutes: 24,
    oofPincodeDeltaPct: 4.2,
    clusterTier: 'Hotspot Cluster',
    dominantCondition: 'Decompensated CHF + High Lab Derangement Burden',
    recommendedAction: 'Hold discharge if BNP > 900; schedule Day-3 home phlebotomy',
  },
  {
    pincode: '400025',
    locality: 'Prabhadevi',
    hospitalBranch: 'Dadar Central',
    zoneBand: 'Island City & Dadar',
    gridRow: 4,
    gridCol: 0,
    encounters24m: 16110,
    readmissionRatePct: 11.8,
    highRiskSharePct: 12.1,
    avgTransitMinutes: 19,
    oofPincodeDeltaPct: -1.9,
    clusterTier: 'Low Baseline',
    dominantCondition: 'Elective ENT & Uncomplicated Day-Care',
    recommendedAction: 'Standard surgical discharge summary + Day-7 WhatsApp confirmation',
  },
];

export interface MonthlyReadmissionPoint {
  month: string;
  networkRatePct: number;
  bandraWestPct: number;
  andheriEastPct: number;
  dadarCentralPct: number;
  thaneHubPct: number;
  highRiskRatePct: number;
  moderateRiskRatePct: number;
  lowRiskRatePct: number;
  recallAt60PrecPct: number;
  rocAuc: number;
  calibrationEce: number;
}

export const MONTHLY_READMISSION_TRENDS: MonthlyReadmissionPoint[] = [
  {
    month: 'Jan 25',
    networkRatePct: 15.2,
    bandraWestPct: 16.4,
    andheriEastPct: 14.3,
    dadarCentralPct: 15.8,
    thaneHubPct: 14.1,
    highRiskRatePct: 31.8,
    moderateRiskRatePct: 19.6,
    lowRiskRatePct: 6.8,
    recallAt60PrecPct: 34.2,
    rocAuc: 0.782,
    calibrationEce: 0.036,
  },
  {
    month: 'Feb 25',
    networkRatePct: 14.9,
    bandraWestPct: 16.1,
    andheriEastPct: 14.0,
    dadarCentralPct: 15.5,
    thaneHubPct: 13.8,
    highRiskRatePct: 31.1,
    moderateRiskRatePct: 19.1,
    lowRiskRatePct: 6.6,
    recallAt60PrecPct: 38.6,
    rocAuc: 0.794,
    calibrationEce: 0.031,
  },
  {
    month: 'Mar 25',
    networkRatePct: 14.7,
    bandraWestPct: 15.9,
    andheriEastPct: 13.8,
    dadarCentralPct: 15.3,
    thaneHubPct: 13.6,
    highRiskRatePct: 30.6,
    moderateRiskRatePct: 18.8,
    lowRiskRatePct: 6.5,
    recallAt60PrecPct: 43.1,
    rocAuc: 0.806,
    calibrationEce: 0.025,
  },
  {
    month: 'Apr 25',
    networkRatePct: 14.6,
    bandraWestPct: 15.8,
    andheriEastPct: 13.7,
    dadarCentralPct: 15.1,
    thaneHubPct: 13.5,
    highRiskRatePct: 30.2,
    moderateRiskRatePct: 18.5,
    lowRiskRatePct: 6.4,
    recallAt60PrecPct: 47.4,
    rocAuc: 0.818,
    calibrationEce: 0.021,
  },
  {
    month: 'May 25',
    networkRatePct: 14.8,
    bandraWestPct: 16.0,
    andheriEastPct: 14.1,
    dadarCentralPct: 15.2,
    thaneHubPct: 13.7,
    highRiskRatePct: 30.4,
    moderateRiskRatePct: 18.7,
    lowRiskRatePct: 6.5,
    recallAt60PrecPct: 52.8,
    rocAuc: 0.829,
    calibrationEce: 0.017,
  },
  {
    month: 'Jun 25',
    networkRatePct: 15.5,
    bandraWestPct: 16.5,
    andheriEastPct: 14.9,
    dadarCentralPct: 15.8,
    thaneHubPct: 14.6,
    highRiskRatePct: 31.4,
    moderateRiskRatePct: 19.3,
    lowRiskRatePct: 6.7,
    recallAt60PrecPct: 55.2,
    rocAuc: 0.836,
    calibrationEce: 0.014,
  },
  {
    month: 'Jul 25',
    networkRatePct: 16.1,
    bandraWestPct: 16.9,
    andheriEastPct: 15.6,
    dadarCentralPct: 16.3,
    thaneHubPct: 15.3,
    highRiskRatePct: 32.1,
    moderateRiskRatePct: 19.8,
    lowRiskRatePct: 6.9,
    recallAt60PrecPct: 56.8,
    rocAuc: 0.840,
    calibrationEce: 0.012,
  },
  {
    month: 'Aug 25',
    networkRatePct: 15.8,
    bandraWestPct: 16.6,
    andheriEastPct: 15.2,
    dadarCentralPct: 16.0,
    thaneHubPct: 14.9,
    highRiskRatePct: 31.0,
    moderateRiskRatePct: 19.2,
    lowRiskRatePct: 6.6,
    recallAt60PrecPct: 58.4,
    rocAuc: 0.842,
    calibrationEce: 0.009,
  },
  {
    month: 'Sep 25',
    networkRatePct: 14.5,
    bandraWestPct: 15.6,
    andheriEastPct: 13.7,
    dadarCentralPct: 15.0,
    thaneHubPct: 13.4,
    highRiskRatePct: 29.4,
    moderateRiskRatePct: 18.0,
    lowRiskRatePct: 6.2,
    recallAt60PrecPct: 57.9,
    rocAuc: 0.839,
    calibrationEce: 0.008,
  },
  {
    month: 'Oct 25',
    networkRatePct: 13.9,
    bandraWestPct: 15.1,
    andheriEastPct: 13.1,
    dadarCentralPct: 14.4,
    thaneHubPct: 12.8,
    highRiskRatePct: 28.1,
    moderateRiskRatePct: 17.4,
    lowRiskRatePct: 6.0,
    recallAt60PrecPct: 57.5,
    rocAuc: 0.837,
    calibrationEce: 0.008,
  },
  {
    month: 'Nov 25',
    networkRatePct: 13.6,
    bandraWestPct: 14.8,
    andheriEastPct: 12.8,
    dadarCentralPct: 14.1,
    thaneHubPct: 12.5,
    highRiskRatePct: 27.2,
    moderateRiskRatePct: 16.9,
    lowRiskRatePct: 5.8,
    recallAt60PrecPct: 57.3,
    rocAuc: 0.836,
    calibrationEce: 0.007,
  },
  {
    month: 'Dec 25',
    networkRatePct: 13.3,
    bandraWestPct: 14.5,
    andheriEastPct: 12.5,
    dadarCentralPct: 13.8,
    thaneHubPct: 12.1,
    highRiskRatePct: 26.4,
    moderateRiskRatePct: 16.4,
    lowRiskRatePct: 5.6,
    recallAt60PrecPct: 57.1,
    rocAuc: 0.835,
    calibrationEce: 0.007,
  },
];





