import { useState } from 'react';
import type { User } from 'firebase/auth';
import { Check, Plus, Trash2 } from 'lucide-react';
import {
  ENGINEERED_FEATURES,
  ERROR_CASE_STUDIES,
  MODEL_BENCHMARKS,
  PDP_SERIES,
} from '../data/analyticsData';
import {
  saveAuditNote,
  markAuditNoteMitigated,
  removeAuditNote,
  type SavedAuditNote,
} from '../lib/firebase';
import {
  PdpCurveChart,
  PrecisionRecallChart,
  ShapWaterfallChart,
} from './ChartsSvg';

type SubTab = 'benchmark' | 'explainability' | 'forensics';
type FeatureCategory = 'All' | 'Lag' | 'Rolling' | 'Ratio' | 'NLP & Missingness' | 'High-Cardinality';

interface ModelsExplainabilityProps {
  user: User | null;
  auditNotes: SavedAuditNote[];
  onAuditNotesChanged: () => Promise<void>;
  onRequireSignIn: () => void;
}

export function ModelsExplainabilitySection({
  user,
  auditNotes,
  onAuditNotesChanged,
  onRequireSignIn,
}: ModelsExplainabilityProps) {
  const [subTab, setSubTab] = useState<SubTab>('benchmark');
  const [featureCat, setFeatureCat] = useState<FeatureCategory>('All');
  const [selectedPdpFeature, setSelectedPdpFeature] = useState<string>(PDP_SERIES[0].feature);
  const [selectedCaseId, setSelectedCaseId] = useState<string>(ERROR_CASE_STUDIES[0].caseId);

  // Audit Note form state
  const [noteCategory, setNoteCategory] = useState<SavedAuditNote['category']>('False Negative');
  const [findingSummary, setFindingSummary] = useState('');
  const [mitigationAction, setMitigationAction] = useState('');
  const [savingNote, setSavingNote] = useState(false);

  const filteredFeatures =
    featureCat === 'All'
      ? ENGINEERED_FEATURES
      : ENGINEERED_FEATURES.filter((f) => f.category === featureCat);

  const activePdp =
    PDP_SERIES.find((p) => p.feature === selectedPdpFeature) ?? PDP_SERIES[0];

  const activeCase =
    ERROR_CASE_STUDIES.find((c) => c.caseId === selectedCaseId) ?? ERROR_CASE_STUDIES[0];

  const maxShap = Math.max(...ENGINEERED_FEATURES.map((f) => f.meanAbsShap));

  async function handleAddAuditNote(e: React.FormEvent) {
    e.preventDefault();
    if (!user) {
      onRequireSignIn();
      return;
    }
    if (!findingSummary.trim() || !mitigationAction.trim()) return;
    setSavingNote(true);
    try {
      await saveAuditNote(user.uid, {
        caseId: activeCase.caseId,
        category: noteCategory,
        findingSummary,
        mitigationAction,
      });
      setFindingSummary('');
      setMitigationAction('');
      await onAuditNotesChanged();
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
            <span>Feature Engineering &amp; Model Selection</span>
            <span aria-hidden="true">·</span>
            <span>5-Fold Temporal Cross-Validation</span>
            <span aria-hidden="true">·</span>
            <span>SHAP, PDP &amp; Error Forensics</span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Models, Feature Engineering &amp; Clinical Explainability
          </h1>
        </div>

        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg self-start md:self-auto">
          {(
            [
              ['benchmark', 'Benchmark & 12 Features'],
              ['explainability', 'SHAP & Partial Dependence'],
              ['forensics', 'Wrong Prediction Deep-Dive'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                subTab === id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </section>

      {subTab === 'benchmark' && (
        <div className="space-y-8">
          {/* 4-Model Benchmark + PR Curve */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
              <div className="pb-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-slate-900">
                  4-Model Cross-Validation &amp; Out-of-Time Test Benchmark
                </h2>
                <p className="text-xs text-slate-500">
                  Primary metric: Recall at 60% Precision (caps nursing tele-call false-alarm rate at 40%)
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2.5 pr-3 font-medium">Model</th>
                      <th className="py-2.5 pr-3 font-medium text-right">CV R@60P</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Val R@60P</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Test R@60P</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Test PR-AUC</th>
                      <th className="py-2.5 pr-3 font-medium text-right">Test ROC</th>
                      <th className="py-2.5 text-right font-medium">Net Savings</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {MODEL_BENCHMARKS.map((m) => (
                      <tr
                        key={m.id}
                        className={m.id === 'lgbm' ? 'bg-teal-50/40 font-medium' : 'hover:bg-slate-50/70'}
                      >
                        <td className="py-3 pr-3">
                          <div className="text-slate-900 font-medium">{m.shortName}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{m.tuningNotes}</div>
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">
                          {(m.cvRecallAt60Prec * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-900">
                          {(m.valRecallAt60Prec * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                          {(m.testRecallAt60Prec * 100).toFixed(1)}%
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">
                          {m.testPrAuc.toFixed(3)}
                        </td>
                        <td className="py-3 pr-3 text-right font-mono tabular-nums text-slate-700">
                          {m.testRocAuc.toFixed(3)}
                        </td>
                        <td className="py-3 text-right font-mono tabular-nums text-slate-900">
                          ₹{m.netAnnualSavingsCr.toFixed(1)} Cr
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
              <div className="pb-4 border-b border-slate-200 mb-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Precision-Recall Operating Curve
                </h2>
                <p className="text-xs text-slate-500">
                  Champion hits 58.4% recall at the 60% precision clinical gate
                </p>
              </div>
              <PrecisionRecallChart />
            </div>
          </div>

          {/* 12 Engineered Features Table */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  12 Engineered Features (Lag, Rolling, Ratio &amp; High-Cardinality Encodings)
                </h2>
                <p className="text-xs text-slate-500">
                  Out-of-fold target encoding prevents high-cardinality leakage across 412 doctors and 94 Mumbai pincodes
                </p>
              </div>
              <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
                {(
                  ['All', 'Lag', 'Rolling', 'Ratio', 'NLP & Missingness', 'High-Cardinality'] as const
                ).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFeatureCat(cat)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      featureCat === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2.5 pr-4 font-medium">Feature</th>
                    <th className="py-2.5 pr-4 font-medium">Group</th>
                    <th className="py-2.5 pr-4 font-medium">Formula / Definition</th>
                    <th className="py-2.5 pr-4 font-medium">Missing / Cardinality Handling</th>
                    <th className="py-2.5 text-right font-medium">Mean |SHAP|</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredFeatures.map((f) => (
                    <tr key={f.name} className="hover:bg-slate-50/70">
                      <td className="py-3 pr-4">
                        <code className="font-mono font-semibold text-slate-900">{f.name}</code>
                        <div className="text-[11px] text-slate-500 mt-0.5">{f.businessRationale}</div>
                      </td>
                      <td className="py-3 pr-4 text-slate-600 whitespace-nowrap">{f.category}</td>
                      <td className="py-3 pr-4 font-mono text-[11px] text-slate-600 max-w-xs">
                        {f.formula}
                      </td>
                      <td className="py-3 pr-4 text-slate-600 max-w-xs">{f.missingHandling}</td>
                      <td className="py-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                        {f.meanAbsShap.toFixed(3)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {subTab === 'explainability' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Global SHAP Ranking */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
            <div className="pb-4 border-b border-slate-200 mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Global SHAP Driver Importance
              </h2>
              <p className="text-xs text-slate-500">
                Mean absolute log-odds contribution on Validation holdout (n = 80,776)
              </p>
            </div>
            <div className="space-y-3">
              {ENGINEERED_FEATURES.slice(0, 10).map((f, idx) => (
                <div key={f.name}>
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="font-medium text-slate-900 truncate pr-2">
                      {idx + 1}. {f.name}
                    </span>
                    <span className="font-mono tabular-nums text-teal-800 font-semibold shrink-0">
                      {f.meanAbsShap.toFixed(3)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded overflow-hidden">
                    <div
                      className="h-full bg-teal-700 rounded"
                      style={{ width: `${(f.meanAbsShap / maxShap) * 100}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{f.direction}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive PDP Explorer */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
            <div className="pb-4 border-b border-slate-200 mb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Partial Dependence Plots (PDP + 10th–90th ICE Band)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Inspect marginal readmission probability response curves for the top clinical &amp; utilization drivers
              </p>
              <div className="flex flex-wrap gap-1.5 mt-3 bg-slate-100 p-1 rounded-lg">
                {PDP_SERIES.map((p) => (
                  <button
                    key={p.feature}
                    type="button"
                    onClick={() => setSelectedPdpFeature(p.feature)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      selectedPdpFeature === p.feature
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {p.label.split(' (')[0]}
                  </button>
                ))}
              </div>
            </div>

            <PdpCurveChart series={activePdp} />

            <div className="mt-5 pt-4 border-t border-slate-200">
              <div className="text-xs font-semibold text-slate-900 mb-1">
                Clinical &amp; Business Interpretation
              </div>
              <p className="text-sm text-slate-600 leading-relaxed">{activePdp.clinicalTakeaway}</p>
            </div>
          </div>
        </div>
      )}

      {subTab === 'forensics' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Error Forensics: Detailed Wrong Prediction Breakdown
                </h2>
                <p className="text-xs text-slate-500">
                  Post-mortem of individual misclassifications with local SHAP waterfalls and engineering fixes
                </p>
              </div>
              <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
                {ERROR_CASE_STUDIES.map((c) => (
                  <button
                    key={c.caseId}
                    type="button"
                    onClick={() => setSelectedCaseId(c.caseId)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      selectedCaseId === c.caseId ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {c.caseId} · {c.errorType}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-5">
              <div className="lg:col-span-6 space-y-4">
                <div>
                  <div className="text-xs text-slate-500">
                    {activeCase.hospital} · {activeCase.errorType}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mt-0.5">
                    {activeCase.caseId} — {activeCase.patientSummary}
                  </h3>
                  <p className="text-sm text-slate-600 mt-1">
                    Discharge Note: <span className="font-mono text-xs text-slate-800">{activeCase.diagnosisText}</span>
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-4 py-3 border-y border-slate-200 text-sm">
                  <div>
                    <div className="text-xs text-slate-500">Model Predicted Risk</div>
                    <div className="text-xl font-semibold font-mono tabular-nums text-slate-900">
                      {(activeCase.predictedProb * 100).toFixed(1)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Observed Outcome</div>
                    <div className="text-xs font-medium text-red-700 mt-1">
                      {activeCase.actualOutcome}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-900 mb-1">Root Cause Analysis</div>
                  <p className="text-sm text-slate-600 leading-relaxed">{activeCase.rootCause}</p>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-900 mb-1">Why SHAP Missed It</div>
                  <p className="text-sm text-slate-600 leading-relaxed">{activeCase.clinicalNarrative}</p>
                </div>

                <div className="pt-2 border-t border-slate-200">
                  <div className="text-xs font-semibold text-teal-800 mb-1">Pipeline &amp; Clinical Fix</div>
                  <p className="text-sm text-slate-700 leading-relaxed">{activeCase.engineeringFix}</p>
                </div>
              </div>

              <div className="lg:col-span-6 lg:border-l lg:border-slate-200 lg:pl-8">
                <h4 className="text-xs font-semibold text-slate-700 mb-3">
                  Local SHAP Attribution for {activeCase.caseId}
                </h4>
                <ShapWaterfallChart
                  baseRatePct={activeCase.shapBase * 100}
                  finalProbPct={activeCase.predictedProb * 100}
                  items={activeCase.shapSteps.map((s) => ({
                    label: s.feature,
                    valueDisplay: s.value,
                    deltaPct: s.contribution * 100,
                  }))}
                />
              </div>
            </div>
          </div>

          {/* Firestore Audit Notes Log */}
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Clinical Error &amp; Audit Review Log
                </h2>
                <p className="text-xs text-slate-500">
                  Document error patterns and lock mitigated fixes in Firestore
                </p>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={onRequireSignIn}
                  className="px-3 py-1.5 text-xs font-medium text-teal-800 border border-teal-700/30 rounded-lg hover:bg-teal-50"
                >
                  Sign in to Log Audit Notes
                </button>
              )}
            </div>

            <form onSubmit={handleAddAuditNote} className="grid grid-cols-1 md:grid-cols-12 gap-3 py-4 border-b border-slate-200">
              <div className="md:col-span-2">
                <select
                  value={noteCategory}
                  onChange={(e) => setNoteCategory(e.target.value as SavedAuditNote['category'])}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="False Negative">False Negative</option>
                  <option value="False Positive">False Positive</option>
                  <option value="Fairness Drift">Fairness Drift</option>
                  <option value="Leakage Check">Leakage Check</option>
                </select>
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  placeholder="Finding summary (e.g., Day-0 renal panel pending)"
                  value={findingSummary}
                  onChange={(e) => setFindingSummary(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-4">
                <input
                  type="text"
                  placeholder="Mitigation action (e.g., Add creatinine delta alert)"
                  value={mitigationAction}
                  onChange={(e) => setMitigationAction(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={savingNote}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {user ? 'Log Note' : 'Sign In'}
                </button>
              </div>
            </form>

            {auditNotes.length === 0 ? (
              <p className="py-5 text-xs text-slate-500">
                {user
                  ? 'No audit notes logged yet. Add a finding above to track model remediation.'
                  : 'Sign in with Google to persist clinical error audit notes.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {auditNotes.map((n) => (
                  <div key={n.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-900">{n.caseId}</span>
                        <span>·</span>
                        <span>{n.category}</span>
                        <span>·</span>
                        <span className={n.status === 'Mitigated' ? 'text-teal-800 font-medium' : 'text-amber-700 font-medium'}>
                          {n.status}
                        </span>
                      </div>
                      <p className="text-sm text-slate-800 mt-0.5">{n.findingSummary}</p>
                      <p className="text-xs text-slate-500 mt-0.5">Fix: {n.mitigationAction}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {n.status === 'Open' && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!user) return;
                            await markAuditNoteMitigated(user.uid, n);
                            await onAuditNotesChanged();
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 border border-teal-700/30 rounded-md hover:bg-teal-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          Mark Mitigated
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          if (!user) return;
                          await removeAuditNote(user.uid, n.id);
                          await onAuditNotesChanged();
                        }}
                        aria-label="Delete audit note"
                        className="p-1.5 text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
