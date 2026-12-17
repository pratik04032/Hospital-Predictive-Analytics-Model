import { jsPDF } from 'jspdf';
import {
  DATASET_SUMMARY,
  ENGINEERED_FEATURES,
  HOSPITAL_COHORTS,
  HOSPITAL_COST_BREAKDOWNS,
  MODEL_BENCHMARKS,
  PATIENT_COHORT_ROSTER,
  REGIONAL_HOSPITAL_PERFORMANCE,
  type PatientCohortRecord,
} from '../data/analyticsData';
import type { HospitalBranch } from './firebase';
import {
  computeOperationsPlan,
  computeSevenDayBedProjection,
  predictReadmissionRisk,
  type SurgeScenario,
} from './modelInference';

export interface ExecutivePdfOptions {
  branch: 'All Hospitals' | HospitalBranch;
  threshold: number;
  scenario: SurgeScenario;
  spotlightPatientId: string;
  preparedBy?: string;
  sections: {
    executiveAndData: boolean;
    modelAndFairness: boolean;
    bedForecast: boolean;
    shapAnalysis: boolean;
    financialImpact: boolean;
  };
}

export interface ExecutivePdfResult {
  filename: string;
  pageCount: number;
  generatedAt: string;
}

function pdfSafe(text: string): string {
  return text
    .replace(/₹/g, 'INR ')
    .replace(/→/g, '->')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/₂/g, '2')
    .replace(/[^\x20-\x7E]/g, ' ');
}

function formatInrCrore(amountInr: number): string {
  const crores = amountInr / 10000000;
  return `INR ${crores.toFixed(2)} Cr`;
}

function formatInrLakhs(amountInr: number): string {
  const lakhs = amountInr / 100000;
  return `INR ${lakhs.toFixed(1)} L`;
}

export function generateExecutivePdfReport(
  options: ExecutivePdfOptions,
): ExecutivePdfResult {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 16;

  let y = 16;

  const ops = computeOperationsPlan(options.branch, options.threshold);
  const bedProjection = computeSevenDayBedProjection(
    options.branch,
    options.threshold,
    options.scenario,
  );
  const spotlightPatient: PatientCohortRecord =
    PATIENT_COHORT_ROSTER.find((p) => p.patientId === options.spotlightPatientId) ??
    PATIENT_COHORT_ROSTER[0];
  const patientPrediction = predictReadmissionRisk({
    patientAlias: spotlightPatient.patientAlias,
    hospitalBranch: spotlightPatient.hospitalBranch,
    age: spotlightPatient.age,
    diagnosisText: spotlightPatient.diagnosisText,
    daysSinceLastAdmission: spotlightPatient.daysSinceLastAdmission,
    opdVisits90d: spotlightPatient.opdVisits90d,
    abnormalLabPanels180d: spotlightPatient.abnormalLabPanels180d,
    abnormalToTotalRatio: spotlightPatient.abnormalToTotalRatio,
    icuHoursToLosRatio: spotlightPatient.icuHoursToLosRatio,
    priorCreatinineMgDl: spotlightPatient.priorCreatinineMgDl,
    netBillInr: spotlightPatient.netBillInr,
    creatinineMissing: false,
  });

  const generatedAt = new Date().toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  function ensureSpace(requiredHeight: number) {
    if (y + requiredHeight > bottomLimit) {
      doc.addPage();
      y = 20;
    }
  }

  function drawSectionHeading(kicker: string, title: string) {
    ensureSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 118, 110);
    doc.text(pdfSafe(kicker.toUpperCase()), marginX, y);
    y += 4.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(title), marginX, y);
    y += 2.5;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5;
  }

  // Cover Header Banner on Page 1
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 38, 'F');

  doc.setFillColor(15, 118, 110);
  doc.rect(0, 38, pageWidth, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(153, 246, 228);
  doc.text('SAHYADRI DIAGNOSTICS & HOSPITAL NETWORK | MUMBAI CLINICAL ANALYTICS', marginX, 11);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16.5);
  doc.setTextColor(255, 255, 255);
  doc.text('Executive 30-Day Readmission & Operations Summary', marginX, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const scopeLine = `Scope: ${options.branch} | Threshold: p >= ${Math.round(
    options.threshold * 100,
  )}% | Surge Scenario: ${options.scenario}`;
  doc.text(pdfSafe(scopeLine), marginX, 27);
  doc.text(
    pdfSafe(
      `Compiled: ${generatedAt} IST | Prepared by: ${options.preparedBy || 'Clinical Command Center'}`,
    ),
    marginX,
    32.5,
  );

  y = 47;

  // SECTION 1: Executive KPIs & Data Remediation
  if (options.sections.executiveAndData) {
    drawSectionHeading(
      'Section 01 | Portfolio Performance & Data Hygiene',
      'Executive Scorecard & Multi-Hospital Intake Summary',
    );

    const kpiCards = [
      {
        label: 'CANONICAL ENCOUNTERS',
        value: DATASET_SUMMARY.canonicalEncounters.toLocaleString('en-IN'),
        sub: `${DATASET_SUMMARY.duplicatesResolved.toLocaleString('en-IN')} UHID duplicates merged`,
      },
      {
        label: 'CHAMPION RECALL @ 60%P',
        value: `${(MODEL_BENCHMARKS[3].testRecallAt60Prec * 100).toFixed(1)}%`,
        sub: `ROC-AUC ${MODEL_BENCHMARKS[3].testRocAuc.toFixed(3)} | +142% vs baseline`,
      },
      {
        label: 'PROJECTED NET SAVINGS',
        value: formatInrCrore(ops.annualNetSavingsInr),
        sub: `${ops.monthlyPreventedReadmissions} prevented readmits / mo`,
      },
      {
        label: 'PEAK 7-DAY BED UTIL',
        value: `${bedProjection.peakUtilizationPct.toFixed(1)}%`,
        sub: `${bedProjection.weeklyBedsFreed} bed-days freed (${bedProjection.peakDayLabel})`,
      },
    ];

    const cardWidth = (contentWidth - 9) / 4;
    kpiCards.forEach((card, idx) => {
      const x = marginX + idx * (cardWidth + 3);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(x, y, cardWidth, 21, 1.5, 1.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.setTextColor(100, 116, 139);
      doc.text(pdfSafe(card.label), x + 2.5, y + 5.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(12);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(card.value), x + 2.5, y + 12.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafe(card.sub), x + 2.5, y + 17.5, { maxWidth: cardWidth - 5 });
    });

    y += 26;

    // Hygiene narrative strip
    doc.setFillColor(240, 253, 250);
    doc.setDrawColor(153, 246, 228);
    doc.roundedRect(marginX, y, contentWidth, 12.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 118, 110);
    doc.text('Data Hygiene Audit:', marginX + 3, y + 5);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const hygieneCopy = `Corrected ${DATASET_SUMMARY.doubleGstInvoicesFixed.toLocaleString(
      'en-IN',
    )} double-taxed 18% GST invoices (INR ${DATASET_SUMMARY.gstOverchargeRecoveredInrCr} Cr recovered), parsed ${DATASET_SUMMARY.uniqueDiagnosisStrings.toLocaleString(
      'en-IN',
    )} free-text notes into ${DATASET_SUMMARY.structuredClinicalClusters} clusters, and stripped 4 post-discharge leakage fields.`;
    doc.text(pdfSafe(hygieneCopy), marginX + 32, y + 5, {
      maxWidth: contentWidth - 35,
    });
    y += 17.5;

    // Hospital Intake Table
    const cohorts =
      options.branch === 'All Hospitals'
        ? HOSPITAL_COHORTS
        : HOSPITAL_COHORTS.filter((h) => h.branch === options.branch);

    ensureSpace(12 + cohorts.length * 6.5);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    const cols1 = [marginX + 2, marginX + 34, marginX + 94, marginX + 120, marginX + 144, marginX + 165];
    doc.text('Branch', cols1[0], y + 4.4);
    doc.text('Clinical Zone', cols1[1], y + 4.4);
    doc.text('Canonical', cols1[2], y + 4.4);
    doc.text('30d Rate', cols1[3], y + 4.4);
    doc.text('Med LOS', cols1[4], y + 4.4);
    doc.text('Disch/Day', cols1[5], y + 4.4);
    y += 6.5;

    cohorts.forEach((h, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentWidth, 6.2, 'F');
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(h.branch), cols1[0], y + 4.2);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafe(h.zone), cols1[1], y + 4.2, { maxWidth: 57 });
      doc.text(h.canonicalEncounters.toLocaleString('en-IN'), cols1[2], y + 4.2);
      doc.text(`${(h.readmissionRate30d * 100).toFixed(1)}%`, cols1[3], y + 4.2);
      doc.text(`${h.medianLosDays.toFixed(1)} d`, cols1[4], y + 4.2);
      doc.text(`${h.dailyDischargesAvg}`, cols1[5], y + 4.2);
      y += 6.2;
    });

    y += 7;
  }

  // SECTION 2: Model Benchmarks & Regional Calibration
  if (options.sections.modelAndFairness) {
    drawSectionHeading(
      'Section 02 | Validation & Multi-Hospital Calibration',
      'Model Benchmarks & Regional Fairness Audit',
    );

    ensureSpace(36);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    const mCols = [marginX + 2, marginX + 64, marginX + 90, marginX + 116, marginX + 140, marginX + 162];
    doc.text('Model Architecture', mCols[0], y + 4.4);
    doc.text('Val R@60%P', mCols[1], y + 4.4);
    doc.text('Test R@60%P', mCols[2], y + 4.4);
    doc.text('Test PR-AUC', mCols[3], y + 4.4);
    doc.text('Test ROC-AUC', mCols[4], y + 4.4);
    doc.text('Brier', mCols[5], y + 4.4);
    y += 6.5;

    MODEL_BENCHMARKS.forEach((m, idx) => {
      const isChampion = m.id === 'lgbm';
      if (isChampion) {
        doc.setFillColor(240, 253, 250);
        doc.rect(marginX, y, contentWidth, 6.5, 'F');
      } else if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentWidth, 6.5, 'F');
      }
      doc.setFont('helvetica', isChampion ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(isChampion ? 15 : 30, isChampion ? 118 : 41, isChampion ? 110 : 59);
      doc.text(pdfSafe(m.shortName + (isChampion ? ' (Deployed)' : '')), mCols[0], y + 4.4);
      doc.text(`${(m.valRecallAt60Prec * 100).toFixed(1)}%`, mCols[1], y + 4.4);
      doc.text(`${(m.testRecallAt60Prec * 100).toFixed(1)}%`, mCols[2], y + 4.4);
      doc.text(m.testPrAuc.toFixed(3), mCols[3], y + 4.4);
      doc.text(m.testRocAuc.toFixed(3), mCols[4], y + 4.4);
      doc.text(m.brierScore.toFixed(3), mCols[5], y + 4.4);
      y += 6.5;
    });

    y += 6;

    // Regional Fairness & Calibration Error Table
    const regionalRows =
      options.branch === 'All Hospitals'
        ? REGIONAL_HOSPITAL_PERFORMANCE
        : REGIONAL_HOSPITAL_PERFORMANCE.filter((r) => r.branch === options.branch);

    ensureSpace(14 + regionalRows.length * 6.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Regional Fairness & Isotonic Recalibration Performance (Holdout Test)', marginX, y);
    y += 4;

    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    const rCols = [marginX + 2, marginX + 34, marginX + 56, marginX + 76, marginX + 96, marginX + 118, marginX + 144, marginX + 164];
    doc.text('Hospital', rCols[0], y + 4.4);
    doc.text('Test N', rCols[1], y + 4.4);
    doc.text('TPR', rCols[2], y + 4.4);
    doc.text('FNR (Miss)', rCols[3], y + 4.4);
    doc.text('ROC-AUC', rCols[4], y + 4.4);
    doc.text('ECE Pre->Post', rCols[5], y + 4.4);
    doc.text('PSI', rCols[6], y + 4.4);
    doc.text('Status', rCols[7], y + 4.4);
    y += 6.5;

    regionalRows.forEach((r, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentWidth, 6.3, 'F');
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(r.branch), rCols[0], y + 4.3);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(r.testEncounters.toLocaleString('en-IN'), rCols[1], y + 4.3);
      doc.text(`${(r.recallTpr * 100).toFixed(1)}%`, rCols[2], y + 4.3);
      doc.text(`${(r.fnrMissedRate * 100).toFixed(1)}%`, rCols[3], y + 4.3);
      doc.text(r.rocAuc.toFixed(3), rCols[4], y + 4.3);
      doc.text(`${r.ecePreCal.toFixed(3)} -> ${r.ecePostCal.toFixed(3)}`, rCols[5], y + 4.3);
      doc.text(r.psi.toFixed(3), rCols[6], y + 4.3);
      doc.setTextColor(r.status === 'Recalibrated' ? 180 : 15, r.status === 'Recalibrated' ? 83 : 118, r.status === 'Recalibrated' ? 9 : 110);
      doc.text(pdfSafe(r.status), rCols[7], y + 4.3);
      y += 6.3;
    });

    y += 7;
  }

  // SECTION 3: 7-Day Operational Bed Turnover & Surge Capacity Forecast
  if (options.sections.bedForecast) {
    drawSectionHeading(
      'Section 03 | Operational Surge Capacity Forecast',
      `7-Day Bed Turnover Projection (${options.scenario})`,
    );

    ensureSpace(16);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, contentWidth, 13.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      pdfSafe(
        `Staffed Bed Pool: ${bedProjection.totalStaffedPoolBeds} beds | Safe 92% Ceiling: ${Math.round(
          bedProjection.totalStaffedPoolBeds * 0.92,
        )} beds | Buffer Reserved: ${ops.bufferBedsReserved} beds/day | Transition Nurse FTEs: ${ops.nurseFtesAllocated}`,
      ),
      marginX + 3,
      y + 5.2,
    );
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(
      pdfSafe(
        `Daily Flagged Patients: ${ops.dailyFlaggedPatients} (${(
          ops.precision * 100
        ).toFixed(1)}% precision / ${(ops.recall * 100).toFixed(
          1,
        )}% recall) | Peak Bottleneck: ${bedProjection.peakDayLabel} at ${bedProjection.peakUtilizationPct.toFixed(
          1,
        )}% (${bedProjection.bottleneckDaysCount} tight/critical days)`,
      ),
      marginX + 3,
      y + 10.2,
    );
    y += 17;

    ensureSpace(58);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    const bCols = [marginX + 2, marginX + 24, marginX + 42, marginX + 60, marginX + 80, marginX + 102, marginX + 136, marginX + 162];
    doc.text('Day', bCols[0], y + 4.4);
    doc.text('Admit / Disch', bCols[1], y + 4.4);
    doc.text('Unmitigated', bCols[2], y + 4.4);
    doc.text('Managed', bCols[3], y + 4.4);
    doc.text('Freed', bCols[4], y + 4.4);
    doc.text('Managed Util %', bCols[5], y + 4.4);
    doc.text('Status', bCols[6], y + 4.4);
    doc.text('Deficit', bCols[7], y + 4.4);
    y += 6.5;

    bedProjection.days.forEach((d, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentWidth, 6.8, 'F');
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(d.dayLabel), bCols[0], y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(`${d.projectedAdmissions} / ${d.scheduledDischarges}`, bCols[1], y + 4.5);
      doc.text(`${d.unmitigatedOccupiedBeds}`, bCols[2], y + 4.5);
      doc.text(`${d.managedOccupiedBeds}`, bCols[3], y + 4.5);
      doc.setTextColor(15, 118, 110);
      doc.text(`+${d.bedsFreedByTriage}`, bCols[4], y + 4.5);

      // Mini utilization bar
      const barX = bCols[5];
      const barW = 16;
      doc.setFillColor(226, 232, 240);
      doc.rect(barX, y + 2.2, barW, 2.3, 'F');
      const fillRatio = Math.min(1, d.utilizationPct / 110);
      if (d.status === 'Critical Bottleneck') {
        doc.setFillColor(220, 38, 38);
      } else if (d.status === 'Tight Margin') {
        doc.setFillColor(217, 119, 6);
      } else {
        doc.setFillColor(15, 118, 110);
      }
      doc.rect(barX, y + 2.2, barW * fillRatio, 2.3, 'F');
      doc.setTextColor(15, 23, 42);
      doc.text(`${d.utilizationPct.toFixed(1)}%`, barX + barW + 2, y + 4.5);

      if (d.status === 'Critical Bottleneck') {
        doc.setTextColor(185, 28, 28);
      } else if (d.status === 'Tight Margin') {
        doc.setTextColor(180, 83, 9);
      } else {
        doc.setTextColor(15, 118, 110);
      }
      doc.text(pdfSafe(d.status), bCols[6], y + 4.5);

      doc.setTextColor(51, 65, 85);
      doc.text(
        d.bottleneckDeficitBeds > 0 ? `+${d.bottleneckDeficitBeds} beds` : '0',
        bCols[7],
        y + 4.5,
      );
      y += 6.8;
    });

    y += 7;
  }

  // SECTION 4: Global & Patient-Level SHAP Explainability Analysis
  if (options.sections.shapAnalysis) {
    drawSectionHeading(
      'Section 04 | Clinical Explainability (SHAP)',
      'Global Risk Drivers & Patient-Level T-24h Waterfall',
    );

    const topFeatures = ENGINEERED_FEATURES.slice(0, 7);
    const maxMeanShap = Math.max(...topFeatures.map((f) => f.meanAbsShap), 0.1);

    ensureSpace(12 + topFeatures.length * 6.5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Global Feature Importance (Mean |SHAP| across 461,580 encounters)', marginX, y);
    y += 4.5;

    topFeatures.forEach((f, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentWidth, 6.2, 'F');
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(f.name), marginX + 2, y + 4.2);

      // Bar
      const barStart = marginX + 66;
      const barMaxW = 36;
      const barW = (f.meanAbsShap / maxMeanShap) * barMaxW;
      doc.setFillColor(226, 232, 240);
      doc.rect(barStart, y + 2, barMaxW, 2.3, 'F');
      doc.setFillColor(15, 118, 110);
      doc.rect(barStart, y + 2, barW, 2.3, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 118, 110);
      doc.text(f.meanAbsShap.toFixed(3), barStart + barMaxW + 2.5, y + 4.2);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      const shortRationale =
        f.businessRationale.length > 52
          ? `${f.businessRationale.slice(0, 49)}...`
          : f.businessRationale;
      doc.text(pdfSafe(shortRationale), barStart + barMaxW + 14, y + 4.2);
      y += 6.4;
    });

    y += 6;

    // Patient Spotlight Waterfall
    const topPatientShap = patientPrediction.contributions.slice(0, 6);
    ensureSpace(24 + topPatientShap.length * 6.2);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y, contentWidth, 16, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(15, 23, 42);
    doc.text(
      pdfSafe(
        `Patient Spotlight: ${spotlightPatient.patientId} | ${spotlightPatient.patientAlias} | ${spotlightPatient.hospitalBranch} (${spotlightPatient.wardUnit})`,
      ),
      marginX + 3,
      y + 5,
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    if (patientPrediction.riskTier === 'High') {
      doc.setTextColor(185, 28, 28);
    } else if (patientPrediction.riskTier === 'Elevated') {
      doc.setTextColor(180, 83, 9);
    } else {
      doc.setTextColor(15, 118, 110);
    }
    doc.text(
      pdfSafe(
        `Calibrated 30d Risk: ${(patientPrediction.calibratedProb * 100).toFixed(
          1,
        )}% (${patientPrediction.riskTier} Tier) | Baseline Prior: 14.6%`,
      ),
      marginX + 3,
      y + 9.8,
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(71, 85, 105);
    doc.text(
      pdfSafe(`Action Plan: ${patientPrediction.recommendedAction}`),
      marginX + 3,
      y + 14,
      { maxWidth: contentWidth - 6 },
    );

    y += 19;

    const maxAbsDelta = Math.max(
      ...topPatientShap.map((c) => Math.abs(c.probDeltaPct)),
      1,
    );

    topPatientShap.forEach((c, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentWidth, 6, 'F');
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(30, 41, 59);
      doc.text(pdfSafe(c.label), marginX + 2, y + 4);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafe(c.valueDisplay), marginX + 56, y + 4, { maxWidth: 44 });

      const midX = marginX + 128;
      const halfSpan = 22;
      const barLen = (Math.abs(c.probDeltaPct) / maxAbsDelta) * halfSpan;

      doc.setDrawColor(203, 213, 225);
      doc.line(midX, y + 0.8, midX, y + 5.2);

      if (c.probDeltaPct >= 0) {
        doc.setFillColor(220, 38, 38);
        doc.rect(midX, y + 1.8, Math.max(1.5, barLen), 2.4, 'F');
        doc.setTextColor(185, 28, 28);
      } else {
        doc.setFillColor(15, 118, 110);
        doc.rect(midX - Math.max(1.5, barLen), y + 1.8, Math.max(1.5, barLen), 2.4, 'F');
        doc.setTextColor(15, 118, 110);
      }

      const deltaStr = `${c.probDeltaPct >= 0 ? '+' : ''}${c.probDeltaPct.toFixed(1)}% (${
        c.shapLogOdds >= 0 ? '+' : ''
      }${c.shapLogOdds.toFixed(2)} LO)`;
      doc.setFont('helvetica', 'bold');
      doc.text(pdfSafe(deltaStr), marginX + 154, y + 4);
      y += 6;
    });

    y += 7;
  }

  // SECTION 5: Financial Impact & GST Billing Correction Summary
  if (options.sections.financialImpact) {
    drawSectionHeading(
      'Section 05 | Financial Economics & GST Remediation',
      'Readmission Savings, Intervention Budget & Hospital ROI',
    );

    const costRows =
      options.branch === 'All Hospitals'
        ? HOSPITAL_COST_BREAKDOWNS
        : HOSPITAL_COST_BREAKDOWNS.filter((c) => c.branch === options.branch);

    ensureSpace(22 + costRows.length * 6.5);

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, contentWidth, 11.5, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(15, 23, 42);
    doc.text(
      pdfSafe(
        `Scoped Annual Financial Impact (${options.branch}): Gross Savings ${formatInrCrore(
          ops.annualGrossSavingsInr,
        )} | Intervention Cost ${formatInrLakhs(
          ops.annualInterventionCostInr,
        )} | Net Savings ${formatInrCrore(ops.annualNetSavingsInr)}`,
      ),
      marginX + 3,
      y + 7,
    );
    y += 14.5;

    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentWidth, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(51, 65, 85);
    const fCols = [marginX + 2, marginX + 35, marginX + 63, marginX + 91, marginX + 119, marginX + 146, marginX + 168];
    doc.text('Hospital Branch', fCols[0], y + 4.4);
    doc.text('Avg Readmit', fCols[1], y + 4.4);
    doc.text('Mo Spend (L)', fCols[2], y + 4.4);
    doc.text('Mo Net Sav (L)', fCols[3], y + 4.4);
    doc.text('GST Audit (Cr)', fCols[4], y + 4.4);
    doc.text('ROI Multiple', fCols[5], y + 4.4);
    doc.text('Home Labs/d', fCols[6], y + 4.4);
    y += 6.5;

    costRows.forEach((c, idx) => {
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(marginX, y, contentWidth, 6.3, 'F');
      }
      const cohortMatch = HOSPITAL_COHORTS.find((h) => h.branch === c.branch);
      const branchLabsPerDay = cohortMatch
        ? Math.round(cohortMatch.dailyDischargesAvg * cohortMatch.readmissionRate30d * 0.8)
        : ops.homeLabDrawsPerDay;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(15, 23, 42);
      doc.text(pdfSafe(c.branch), fCols[0], y + 4.3);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(`INR ${c.avgReadmitCostInr.toLocaleString('en-IN')}`, fCols[1], y + 4.3);
      doc.text(`INR ${c.monthlyInterventionCostLakhs.toFixed(1)} L`, fCols[2], y + 4.3);
      doc.setTextColor(15, 118, 110);
      doc.text(`INR ${c.monthlyNetSavingsLakhs.toFixed(1)} L`, fCols[3], y + 4.3);
      doc.setTextColor(51, 65, 85);
      doc.text(`INR ${c.gstLeakageRecoveredCr.toFixed(1)} Cr`, fCols[4], y + 4.3);
      doc.text(`${c.roiMultiple.toFixed(1)}x`, fCols[5], y + 4.3);
      doc.text(`${branchLabsPerDay}`, fCols[6], y + 4.3);
      y += 6.3;
    });

    y += 6;
  }

  // Add running footers across all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 12, pageWidth - marginX, pageHeight - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafe(
        `Sahyadri ReadmitIQ v1.0 | T-24h Pre-Discharge Clinical Decision Support | ${options.branch}`,
      ),
      marginX,
      pageHeight - 7.5,
    );
    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - marginX - 16,
      pageHeight - 7.5,
    );
  }

  const branchSlug = options.branch.toLowerCase().replace(/\s+/g, '-');
  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `sahyadri-executive-summary-${branchSlug}-${dateStamp}.pdf`;

  doc.save(filename);

  return {
    filename,
    pageCount: totalPages,
    generatedAt,
  };
}
