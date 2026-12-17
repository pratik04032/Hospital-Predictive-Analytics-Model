import { useMemo, useState } from 'react';
import {
  DATASET_SUMMARY,
  HOSPITAL_COHORTS,
  LEAKAGE_AUDIT,
  NLP_DIAGNOSIS_SAMPLES,
  TEMPORAL_SPLITS,
} from '../data/analyticsData';
import { extractClinicalNlp } from '../lib/modelInference';

export function DataAuditSection() {
  const [customNote, setCustomNote] = useState(
    'ADHF c/o orthopnoea + T2DM uncontrolled HbA1c 10.2, creatinine 1.9',
  );
  const [selectedSplit, setSelectedSplit] = useState<'all' | 'Train' | 'Validation' | 'Test (Holdout)'>('all');

  const customNlp = useMemo(() => extractClinicalNlp(customNote), [customNote]);

  const visibleSplits = useMemo(
    () =>
      selectedSplit === 'all'
        ? TEMPORAL_SPLITS
        : TEMPORAL_SPLITS.filter((s) => s.split === selectedSplit),
    [selectedSplit],
  );

  return (
    <div className="space-y-8">
      <section className="pb-5 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
          <span>Exploratory Data Analysis</span>
          <span aria-hidden="true">·</span>
          <span>500,000 Raw Records</span>
          <span aria-hidden="true">·</span>
          <span>Leakage &amp; Time-Aware Split Audit</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Data Hygiene, Leakage Quarantine &amp; Temporal Splits
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Every raw Mumbai hospital extract contained three structural defects—duplicate patient UHIDs, double-counted 18% GST billing, and unstructured free-text clinical notes—resolved before feature engineering.
        </p>
      </section>

      {/* 3 Data Remediation Pillars */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">01. Duplicate Patient IDs</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            38,420 <span className="text-sm font-normal text-slate-500">merged</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Probabilistic linkage (Soundex Name + DOB + Masked Mobile Hash) consolidated 500,000 raw records into 461,580 canonical encounters across 284,110 unique patients, eliminating cross-split entity leakage.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">02. Double-Counted 18% GST</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            114,820 <span className="text-sm font-normal text-slate-500">bills fixed</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            23.0% of inpatient &amp; lab invoices carried compounded 18% GST (&times;1.3924). Dividing affected bills by 1.18 recovered ₹{DATASET_SUMMARY.gstOverchargeRecoveredInrCr} Cr in accounting distortion and stabilized bill ratios.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500">03. Free-Text Diagnosis NLP</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
            1,840 &rarr; 28 <span className="text-sm font-normal text-slate-500">clusters</span>
          </div>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Clinical regex + TF-IDF entity normalization mapped unstructured Mumbai physician shorthand into 28 structured comorbidity clusters and a continuous acuity score (0.12–0.96).
          </p>
        </div>
      </section>

      {/* 4-Hospital Cohort EDA Table */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Four-Hospital Mumbai Network Breakdown
          </h2>
          <p className="text-xs text-slate-500">
            Cohort volumes, duplicate UHID merges, GST billing corrections, and 30-day readmission baseline rates
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Hospital Branch</th>
                <th className="py-2.5 pr-4 font-medium text-right">Raw Rows</th>
                <th className="py-2.5 pr-4 font-medium text-right">Duplicates Merged</th>
                <th className="py-2.5 pr-4 font-medium text-right">Canonical Rows</th>
                <th className="py-2.5 pr-4 font-medium text-right">Double-GST Bills</th>
                <th className="py-2.5 pr-4 font-medium text-right">Median LOS</th>
                <th className="py-2.5 pr-4 font-medium text-right">Lab Missingness</th>
                <th className="py-2.5 text-right font-medium">30d Readmit Rate</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {HOSPITAL_COHORTS.map((h) => (
                <tr key={h.branch} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900">{h.branch}</div>
                    <div className="text-xs text-slate-500">{h.zone}</div>
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-600">
                    {h.rawRecords.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-600">
                    {h.duplicatesMerged.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums font-medium text-slate-900">
                    {h.canonicalEncounters.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-600">
                    {h.doubleGstInvoices.toLocaleString('en-IN')}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-600">
                    {h.medianLosDays.toFixed(1)} d
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums text-slate-600">
                    {(h.labMissingRate * 100).toFixed(1)}%
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                    {(h.readmissionRate30d * 100).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Free-Text Diagnosis NLP Parser Workbench */}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="pb-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Free-Text Diagnosis Standardization &amp; Live Shorthand Tester
          </h2>
          <p className="text-xs text-slate-500">
            Converts unstructured Mumbai discharge text into ICD-10 proxy clusters and acuity scores without manual coding lag
          </p>
        </div>

        <div className="py-4 border-b border-slate-200 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-7">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Test Clinical Shorthand Parser
            </label>
            <input
              type="text"
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="lg:col-span-5 flex items-center justify-between bg-slate-50 border border-slate-200 rounded-lg px-4 py-2.5">
            <div>
              <div className="text-xs text-slate-500">Extracted Clusters</div>
              <div className="text-xs font-medium text-slate-900 mt-0.5">
                {customNlp.matchedKeywords.join(' · ')}
              </div>
            </div>
            <div className="text-right shrink-0 pl-4">
              <div className="text-xs text-slate-500">Acuity Score</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-teal-800">
                {customNlp.severity.toFixed(2)}
              </div>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto pt-2">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Raw Free-Text Note</th>
                <th className="py-2.5 pr-4 font-medium">Hospital</th>
                <th className="py-2.5 pr-4 font-medium">Mapped Cluster</th>
                <th className="py-2.5 pr-4 font-medium">ICD Proxy</th>
                <th className="py-2.5 pr-4 font-medium text-right">NLP Score</th>
                <th className="py-2.5 text-right font-medium">Cohort Baseline</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {NLP_DIAGNOSIS_SAMPLES.map((s) => (
                <tr key={s.rawNote} className="hover:bg-slate-50/70">
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-800">{s.rawNote}</td>
                  <td className="py-2.5 pr-4 text-slate-600 whitespace-nowrap">{s.hospital}</td>
                  <td className="py-2.5 pr-4 font-medium text-slate-900">{s.extractedCluster}</td>
                  <td className="py-2.5 pr-4 font-mono text-xs text-slate-600">{s.icdProxy}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-teal-800">
                    {s.nlpSeverity.toFixed(2)}
                  </td>
                  <td className="py-2.5 text-right text-xs text-slate-600">{s.readmitRiskSignal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Time-Aware Split & Leakage Audit */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Time-Aware Train / Validation / Test Split
              </h2>
              <p className="text-xs text-slate-500">
                Chronological 24-month partition with 0% canonical patient overlap
              </p>
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['all', 'Train', 'Validation', 'Test (Holdout)'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setSelectedSplit(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    selectedSplit === tab ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab.split(' ')[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Visual Temporal Bar */}
          <div className="my-4">
            <div className="flex h-6 rounded-md overflow-hidden border border-slate-200 text-[11px] font-medium">
              <div className="w-[65%] bg-teal-700 text-white flex items-center justify-center">
                Train M1–16 (65.0%)
              </div>
              <div className="w-[17.5%] bg-slate-700 text-white flex items-center justify-center">
                Val (17.5%)
              </div>
              <div className="w-[17.5%] bg-slate-900 text-white flex items-center justify-center">
                Test (17.5%)
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Split</th>
                  <th className="py-2 pr-3 font-medium">Window</th>
                  <th className="py-2 pr-3 font-medium text-right">Encounters</th>
                  <th className="py-2 pr-3 font-medium text-right">Readmit Rate</th>
                  <th className="py-2 text-right font-medium">Overlap</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleSplits.map((s) => (
                  <tr key={s.split}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{s.split}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{s.period}</td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-900">
                      {s.encounters.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                      {(s.readmissionRate * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-teal-800 font-medium">
                      {s.patientOverlapWithPrior}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Target Leakage Audit &amp; Feature Quarantine
            </h2>
            <p className="text-xs text-slate-500">
              Four post-discharge artifacts caught before modeling (dropped inflated AUC from 0.961 &rarr; clean 0.842)
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {LEAKAGE_AUDIT.map((item) => (
              <div key={item.field} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <code className="text-xs font-mono font-semibold text-red-700">{item.field}</code>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    Leaked AUC {item.leakedAuc.toFixed(3)} ({item.cleanAucDelta})
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-700">{item.issueType}</p>
                <p className="mt-0.5 text-xs text-teal-800 font-medium">{item.resolution}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
