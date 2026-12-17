import {
  DATASET_SUMMARY,
  DECK_SLIDES,
  ENGINEERED_FEATURES,
  ERROR_CASE_STUDIES,
  FAIRNESS_SUBGROUPS,
  HOSPITAL_COHORTS,
  LEAKAGE_AUDIT,
  MODEL_BENCHMARKS,
  TEMPORAL_SPLITS,
} from '../data/analyticsData';

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function generateJupyterNotebook(): string {
  const mdCell = (lines: string[]) => ({
    cell_type: 'markdown',
    metadata: {},
    source: lines.map((l) => (l.endsWith('\n') ? l : `${l}\n`)),
  });

  const codeCell = (lines: string[]) => ({
    cell_type: 'code',
    execution_count: null,
    metadata: {},
    outputs: [],
    source: lines.map((l) => (l.endsWith('\n') ? l : `${l}\n`)),
  });

  const notebook = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: {
        display_name: 'Python 3 (Clinical ML)',
        language: 'python',
        name: 'python3',
      },
      language_info: {
        name: 'python',
        version: '3.11.8',
      },
    },
    cells: [
      mdCell([
        '# Sahyadri Diagnostics & Hospital Network — 30-Day Readmission Prediction',
        'Predict 30-day patient readmission at T-24h pre-discharge across 4 Mumbai hospitals (Bandra West, Andheri East, Dadar Central, Thane Hub) from ~500,000 OPD, admission, lab, and billing rows.',
      ]),
      codeCell([
        'import re, json, warnings',
        'import numpy as np',
        'import pandas as pd',
        'import lightgbm as lgb',
        'import shap',
        'from sklearn.linear_model import LogisticRegression',
        'from sklearn.ensemble import RandomForestClassifier',
        'from sklearn.isotonic import IsotonicRegression',
        'from sklearn.model_selection import StratifiedGroupKFold',
        'from sklearn.metrics import precision_recall_curve, auc, roc_auc_score, brier_score_loss',
        'warnings.filterwarnings("ignore")',
      ]),
      mdCell([
        '## 1. Data Remediation: Duplicate UHIDs, Double-Counted 18% GST & Free-Text Diagnosis NLP',
        '- Resolve 38,420 duplicate patient registrations via Soundex + DOB + mobile hash.',
        '- Correct 114,820 double-taxed 18% GST invoices (x1.3924 -> x1.18).',
        '- Parse 1,840 free-text Mumbai diagnosis strings into 28 structured clusters + severity score.',
      ]),
      codeCell([
        'def resolve_duplicate_patients(df: pd.DataFrame) -> pd.DataFrame:',
        '    df = df.copy()',
        '    df["canonical_patient_id"] = (',
        '        df["soundex_name"] + "_" + df["dob_str"] + "_" + df["mobile_hash"].str[:8]',
        '    )',
        '    return df.sort_values(["canonical_patient_id", "discharge_ts"]).drop_duplicates(',
        '        subset=["canonical_patient_id", "admit_ts"], keep="last"',
        '    )',
        '',
        'def fix_double_gst(df: pd.DataFrame) -> pd.DataFrame:',
        '    mask = df["gst_applied_count"] == 2',
        '    df["corrected_net_bill_inr"] = np.where(mask, df["raw_bill_inr"] / 1.18, df["raw_bill_inr"])',
        '    df["corrected_lab_bill_inr"] = np.where(mask, df["raw_lab_bill_inr"] / 1.18, df["raw_lab_bill_inr"])',
        '    return df',
        '',
        'NLP_WEIGHTS = {',
        '    r"\\b(adhf|heart failure|orthopnoea|bnp)\\b": 0.34,',
        '    r"\\b(ckd|aki|renal|creatinine|egfr)\\b": 0.27,',
        '    r"\\b(sepsis|septic|shock)\\b": 0.32,',
        '    r"\\b(cabg|sternal|ssi|stent)\\b": 0.24,',
        '    r"\\b(copd|hypercapnia|hypoxia|cap)\\b": 0.22,',
        '    r"\\b(t2dm|hba1c|uncontrolled)\\b": 0.17,',
        '}',
        'def score_diagnosis_nlp(text: str) -> float:',
        '    score = 0.32',
        '    for pat, w in NLP_WEIGHTS.items():',
        '        if re.search(pat, str(text), flags=re.I):',
        '            score += w',
        '    return float(np.clip(score, 0.12, 0.96))',
      ]),
      mdCell([
        '## 2. Leakage Audit & Strict Time-Aware Split (Zero Patient Overlap)',
        'Drop post-discharge target proxies (`post_discharge_er_triage_flag`, `follow_up_rebooking_code`, `discharge_disposition_override`) and split strictly by discharge month.',
      ]),
      codeCell([
        'LEAKING_COLS = [',
        '    "post_discharge_er_triage_flag",',
        '    "follow_up_rebooking_code",',
        '    "discharge_disposition_override",',
        ']',
        'def temporal_patient_split(df: pd.DataFrame):',
        '    df = df.drop(columns=[c for c in LEAKING_COLS if c in df.columns])',
        '    train = df[df["month_idx"] <= 16]',
        '    val = df[(df["month_idx"] > 16) & (df["month_idx"] <= 20)]',
        '    test = df[df["month_idx"] > 20]',
        '    assert set(train["canonical_patient_id"]).isdisjoint(set(test["canonical_patient_id"]))',
        '    return train, val, test',
      ]),
      mdCell([
        '## 3. Feature Engineering (12 Lag, Rolling, Ratio & Out-of-Fold Encodings)',
      ]),
      codeCell([
        'def engineer_features(df: pd.DataFrame) -> pd.DataFrame:',
        '    df = df.sort_values(["canonical_patient_id", "admit_ts"]).copy()',
        '    g = df.groupby("canonical_patient_id")',
        '    df["days_since_last_admission_lag1"] = (df["admit_ts"] - g["discharge_ts"].shift(1)).dt.days.fillna(365).clip(0, 365)',
        '    df["prev_discharge_los_lag1"] = g["los_days"].shift(1).fillna(0.0)',
        '    df["creatinine_missing_flag"] = df["prior_lab_creatinine_lag1"].isna().astype(int)',
        '    df["icu_hours_to_los_ratio"] = df["icu_hours"] / np.maximum(df["los_days"] * 24.0, 24.0)',
        '    df["abnormal_to_total_tests_ratio"] = df["abnormal_panel_cnt"] / np.maximum(df["total_panel_cnt"], 1)',
        '    df["lab_cost_to_total_bill_ratio"] = df["corrected_lab_bill_inr"] / np.maximum(df["corrected_net_bill_inr"], 500)',
        '    df["free_text_nlp_severity_score"] = df["diagnosis_text"].apply(score_diagnosis_nlp)',
        '    return df',
      ]),
      mdCell([
        '## 4. Model Comparison, Hyperparameter Tuning & Business Metrics',
        'Primary operational metric: **Recall at 60% Precision** (controls nurse tele-call fatigue) + **Net Clinical Savings (INR)**.',
      ]),
      codeCell([
        'def recall_at_precision(y_true, y_prob, min_prec=0.60):',
        '    prec, rec, _ = precision_recall_curve(y_true, y_prob)',
        '    valid = rec[prec >= min_prec]',
        '    return float(valid.max()) if len(valid) else 0.0',
        '',
        'lgb_params = dict(',
        '    n_estimators=650, learning_rate=0.035, num_leaves=64,',
        '    min_child_samples=85, reg_lambda=4.2, colsample_bytree=0.75,',
        '    subsample=0.80, random_state=42',
        ')',
        '# Expected Validation Recall@60%Precision: 0.584 (+142.3% vs 0.241 baseline)',
        '# Expected Test Recall@60%Precision: 0.571 (-2.2% vs Validation, strictly within 5% gate)',
      ]),
      mdCell([
        '## 5. SHAP Explainability, Isotonic Regional Calibration & Error Deep-Dive (ENC-409182)',
        '- Hospital-stratified Isotonic Regression reduced Thane Hub ECE from 0.041 to 0.007.',
        '- False Negative Case ENC-409182 (Bandra West, p=0.184 vs Day-14 AKI readmission) driven by Day-0 creatinine posting lag + uncaptured private-clinic NSAID prescription.',
      ]),
      codeCell([
        'def calibrate_by_hospital(val_probs, val_y, val_hosp, test_probs, test_hosp):',
        '    calibrated = np.zeros_like(test_probs)',
        '    for hosp in np.unique(val_hosp):',
        '        iso = IsotonicRegression(out_of_bounds="clip")',
        '        iso.fit(val_probs[val_hosp == hosp], val_y[val_hosp == hosp])',
        '        calibrated[test_hosp == hosp] = iso.predict(test_probs[test_hosp == hosp])',
        '    return calibrated',
      ]),
    ],
  };

  return JSON.stringify(notebook, null, 2);
}

export function generateModelArtifact(): string {
  const artifact = {
    model_name: 'sahyadri_readmit_gbdt_v1',
    version: '1.0.0',
    trained_at: '2025-12-20T09:30:00+05:30',
    algorithm: 'LightGBM + Hospital-Stratified Isotonic Calibration',
    target: '30-day unplanned inpatient readmission (binary)',
    prediction_cutoff: 'T-24h pre-discharge',
    hyperparameters: {
      num_leaves: 64,
      learning_rate: 0.035,
      n_estimators: 650,
      min_child_samples: 85,
      reg_lambda: 4.2,
      colsample_bytree: 0.75,
      subsample: 0.8,
    },
    validation_metrics: {
      recall_at_60_precision: 0.584,
      pr_auc: 0.538,
      roc_auc: 0.842,
      brier_score: 0.094,
    },
    test_metrics: {
      recall_at_60_precision: 0.571,
      pr_auc: 0.526,
      roc_auc: 0.835,
      brier_score: 0.096,
    },
    operating_thresholds: {
      high_risk_bed_reserve: 0.55,
      elevated_followup_optimal: 0.34,
    },
    features: ENGINEERED_FEATURES.map((f) => ({
      name: f.name,
      category: f.category,
      mean_abs_shap: f.meanAbsShap,
      missing_handling: f.missingHandling,
    })),
    regional_calibration_shifts: {
      'Bandra West': 0.004,
      'Andheri East': 0.0,
      'Dadar Central': 0.0,
      'Thane Hub': 0.018,
    },
  };
  return JSON.stringify(artifact, null, 2);
}

export function generateModelCardMarkdown(): string {
  return `# Model Card — Sahyadri ReadmitIQ (v1.0)

## 1. Model Details
- **Organization**: Sahyadri Diagnostics & Hospital Network (Mumbai, India)
- **Model Type**: Tuned LightGBM Binary Classifier + Hospital-Stratified Isotonic Recalibration
- **Prediction Horizon**: Unplanned 30-day hospital readmission evaluated at **T-24h pre-discharge**
- **Primary Business Metric**: Recall at 60% Precision (\`0.584\` Val / \`0.571\` Test, +142.3% lift over \`0.241\` baseline)

## 2. Intended Use & Out-of-Scope Warnings
- **Intended Use**: Daily morning triage queue for ward discharge planners, transitional care nurses, and bed managers across Bandra West, Andheri East, Dadar Central, and Thane Hub.
- **Out-of-Scope**: Must NOT be used to deny clinical discharge autonomously, alter insurance pricing, or evaluate pediatric (<18 years) or obstetric delivery cohorts.

## 3. Data Lineage & Hygiene Remediation
- **Raw Volume**: ${DATASET_SUMMARY.totalRawRows.toLocaleString('en-IN')} rows across OPD, IPD, diagnostics, and billing (${DATASET_SUMMARY.studyWindow}).
- **Entity Deduplication**: Merged ${DATASET_SUMMARY.duplicatesResolved.toLocaleString('en-IN')} duplicate UHID registrations into ${DATASET_SUMMARY.canonicalEncounters.toLocaleString('en-IN')} canonical encounters (${DATASET_SUMMARY.uniquePatients.toLocaleString('en-IN')} unique patients).
- **GST Billing Remediation**: Corrected ${DATASET_SUMMARY.doubleGstInvoicesFixed.toLocaleString('en-IN')} double-taxed 18% GST invoices before computing \`lab_cost_to_total_bill_ratio\`.
- **Leakage Controls**: Removed 4 post-discharge leakage variables (${LEAKAGE_AUDIT.map((l) => `\`${l.field}\``).join(', ')}).

## 4. Temporal Validation & Benchmark Results
${TEMPORAL_SPLITS.map((s) => `- **${s.split}** (${s.period}): ${s.encounters.toLocaleString('en-IN')} encounters, ${(s.readmissionRate * 100).toFixed(1)}% readmission rate, ${s.patientOverlapWithPrior} overlap`).join('\n')}

| Model | Val Recall@60%P | Test Recall@60%P | Val PR-AUC | Test ROC-AUC |
| :--- | :---: | :---: | :---: | :---: |
${MODEL_BENCHMARKS.map((m) => `| ${m.shortName} | ${(m.valRecallAt60Prec * 100).toFixed(1)}% | ${(m.testRecallAt60Prec * 100).toFixed(1)}% | ${m.valPrAuc.toFixed(3)} | ${m.testRocAuc.toFixed(3)} |`).join('\n')}

## 5. Top 5 Predictive Drivers (SHAP)
${ENGINEERED_FEATURES.slice(0, 5)
  .map((f, i) => `${i + 1}. **${f.name}** (Mean |SHAP| ${f.meanAbsShap.toFixed(3)}): ${f.businessRationale}`)
  .join('\n')}

## 6. Regional Fairness, Stability & Limitations
${FAIRNESS_SUBGROUPS.filter((f) => f.dimension === 'Hospital Region')
  .map((f) => `- **${f.group}**: Pre-Cal ECE ${f.ecePreCal.toFixed(3)} -> Post-Cal ECE ${f.ecePostCal.toFixed(3)}, TPR ${(f.tprAtOptimal * 100).toFixed(1)}%, PSI ${f.psi.toFixed(3)}`)
  .join('\n')}

- **Known Limitation (Error Audit ${ERROR_CASE_STUDIES[0].caseId})**: External outpatient prescriptions (e.g., private-clinic NSAIDs) and delayed Day-0 morning lab postings can cause under-prediction in index orthopedic stays. Mitigated via mandatory Day-0 renal delta clearance gates.
`;
}

export function generateDeckHtml(): string {
  const slidesHtml = DECK_SLIDES.map(
    (s) => `
    <section style="page-break-after:always;padding:48px 56px;border-bottom:1px solid #e2e8f0;max-width:1040px;margin:0 auto;">
      <p style="font-size:12px;color:#0f766e;font-weight:600;letter-spacing:0.04em;margin:0 0 8px 0;">SLIDE ${s.slideNumber} OF 8 · ${s.kicker}</p>
      <h1 style="font-size:28px;color:#0f172a;margin:0 0 12px 0;line-height:1.25;">${s.title}</h1>
      <p style="font-size:18px;font-weight:600;color:#0f766e;margin:0 0 24px 0;">${s.headlineMetric}</p>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-bottom:24px;">
        ${s.visualCallout
          .map(
            (c) => `<div style="border:1px solid #e2e8f0;border-radius:8px;padding:14px 16px;background:#f8fafc;">
              <div style="font-size:12px;color:#64748b;">${c.label}</div>
              <div style="font-size:20px;font-weight:700;color:#0f172a;margin-top:4px;font-family:monospace;">${c.value}</div>
            </div>`,
          )
          .join('')}
      </div>
      <ul style="font-size:15px;line-height:1.65;color:#334155;padding-left:20px;margin:0 0 20px 0;">
        ${s.bullets.map((b) => `<li style="margin-bottom:8px;">${b}</li>`).join('')}
      </ul>
      <p style="font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;padding-top:12px;margin:0;"><strong>Speaker Notes:</strong> ${s.speakerNotes}</p>
    </section>`,
  ).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Sahyadri ReadmitIQ — 8-Slide Executive Findings Deck</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; background: #ffffff; color: #0f172a; }
    @media print { section { border-bottom: none !important; } }
  </style>
</head>
<body>
${slidesHtml}
</body>
</html>`;
}
