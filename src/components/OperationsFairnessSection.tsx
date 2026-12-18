import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Save, Trash2 } from 'lucide-react';
import { FAIRNESS_SUBGROUPS, HOSPITAL_COHORTS } from '../data/analyticsData';
import { computeOperationsPlan } from '../lib/modelInference';
import {
  saveCapacityPlan,
  removeCapacityPlan,
  type HospitalBranch,
  type SavedCapacityPlan,
} from '../lib/firebase';
import { CalibrationReliabilityChart } from './ChartsSvg';
import { BedTurnoverProjectionChart } from './BedTurnoverProjectionChart';
import { MumbaiPincodeHeatmap } from './MumbaiPincodeHeatmap';

interface OperationsFairnessProps {
  user: User | null;
  capacityPlans: SavedCapacityPlan[];
  selectedBranch?: 'All Hospitals' | HospitalBranch;
  onSelectBranch?: (branch: 'All Hospitals' | HospitalBranch) => void;
  onCapacityPlansChanged: () => Promise<void>;
  onRequireSignIn: () => void;
}

export function OperationsFairnessSection({
  user,
  capacityPlans,
  selectedBranch: controlledBranch,
  onSelectBranch,
  onCapacityPlansChanged,
  onRequireSignIn,
}: OperationsFairnessProps) {
  const [localBranch, setLocalBranch] = useState<'All Hospitals' | HospitalBranch>('All Hospitals');
  const branch = controlledBranch ?? localBranch;
  const setBranch = (next: 'All Hospitals' | HospitalBranch) => {
    if (onSelectBranch) onSelectBranch(next);
    else setLocalBranch(next);
  };
  const [threshold, setThreshold] = useState<number>(0.34);
  const [planName, setPlanName] = useState<string>('Q1 Discharge Buffer & Tele-Care Plan');
  const [fairnessFilter, setFairnessFilter] = useState<
    'All' | 'Hospital Region' | 'Age Cohort' | 'Payer Tier'
  >('All');
  const [saving, setSaving] = useState(false);

  const ops = useMemo(() => computeOperationsPlan(branch, threshold), [branch, threshold]);

  const filteredFairness = useMemo(
    () =>
      fairnessFilter === 'All'
        ? FAIRNESS_SUBGROUPS
        : FAIRNESS_SUBGROUPS.filter((f) => f.dimension === fairnessFilter),
    [fairnessFilter],
  );

  async function handleSavePlan() {
    if (!user) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    try {
      await saveCapacityPlan(user.uid, {
        planName,
        hospitalBranch: branch,
        decisionThreshold: threshold,
        bufferBedsReserved: ops.bufferBedsReserved,
        nurseFtesAllocated: ops.nurseFtesAllocated,
        dailyFollowupCalls: ops.dailyFollowupCalls,
        projectedNetSavingsInr: ops.annualNetSavingsInr,
      });
      await onCapacityPlansChanged();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <section className="pb-5 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-2">
          <span>Operational Action Plan</span>
          <span aria-hidden="true">·</span>
          <span>Beds, Nursing FTEs &amp; Follow-Up Calls</span>
          <span aria-hidden="true">·</span>
          <span>Regional Fairness &amp; Isotonic Calibration</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Hospital Resource Allocation &amp; Regional Fairness
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 max-w-3xl">
          Translate calibrated risk scores into daily ward buffer beds, transitional care nurse shifts, and 48-hour follow-up call queues while auditing fairness across all 4 Mumbai catchments.
        </p>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Interactive Bed, Staff &amp; Follow-Up Planner
            </h2>
            <p className="text-xs text-slate-500">
              Adjust decision threshold and hospital scope to size daily clinical interventions and net financial impact
            </p>
          </div>
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
            {(['All Hospitals', ...HOSPITAL_COHORTS.map((h) => h.branch)] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBranch(b)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  branch === b ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
          <div className="lg:col-span-4 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700">Decision Threshold</span>
                <span className="font-mono tabular-nums font-semibold text-teal-800">
                  p &ge; {threshold.toFixed(2)} {Math.abs(threshold - 0.34) < 0.01 ? '(Optimal)' : ''}
                </span>
              </div>
              <input
                type="range"
                min={0.2}
                max={0.6}
                step={0.02}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-full accent-teal-700"
              />
              <div className="flex justify-between text-[11px] text-slate-500 mt-1">
                <span>0.20 (High Recall)</span>
                <span>0.34 (60% Prec)</span>
                <span>0.60 (Bed Priority)</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-200 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Operating Precision</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {(ops.precision * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Operating Recall</span>
                <span className="font-mono tabular-nums font-medium text-slate-900">
                  {(ops.recall * 100).toFixed(1)}%
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Daily Discharges Evaluated</span>
                <span className="font-mono tabular-nums text-slate-900">{ops.dailyDischarges}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Readmissions Prevented / Mo</span>
                <span className="font-mono tabular-nums font-semibold text-teal-800">
                  ~{ops.monthlyPreventedReadmissions}
                </span>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-2">
              <input
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                aria-label="Capacity plan name"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
              />
              <button
                type="button"
                onClick={handleSavePlan}
                disabled={saving}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : user ? 'Save Capacity Plan' : 'Sign In to Save Plan'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 content-start">
            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60">
              <div className="text-xs text-slate-500">Buffer Beds Reserved / Day</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {ops.bufferBedsReserved} beds
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Step-down observation hold for p &ge; 0.55 tier
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60">
              <div className="text-xs text-slate-500">Transitional Nurse FTEs</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {ops.nurseFtesAllocated} FTEs
              </div>
              <div className="mt-1 text-xs text-slate-600">
                1 RN per ~7 flagged discharges / shift
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-slate-50/60">
              <div className="text-xs text-slate-500">48h Tele-Follow-Up Calls</div>
              <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {ops.dailyFollowupCalls} / day
              </div>
              <div className="mt-1 text-xs text-slate-600">
                ₹350/call + {ops.homeLabDrawsPerDay} home lab draws/day
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Annual Intervention Cost</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                ₹{(ops.annualInterventionCostInr / 1e7).toFixed(2)} Cr
              </div>
              <div className="mt-1 text-xs text-slate-500">Tele-calls + mobile phlebotomy</div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4">
              <div className="text-xs text-slate-500">Gross Prevented Readmit Value</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">
                ₹{(ops.annualGrossSavingsInr / 1e7).toFixed(2)} Cr
              </div>
              <div className="mt-1 text-xs text-slate-500">₹48,500 avg readmission cost</div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4 bg-teal-50/40">
              <div className="text-xs text-teal-800 font-medium">Projected Net Annual ROI</div>
              <div className="mt-1 text-xl font-semibold font-mono tabular-nums text-teal-800">
                ₹{(ops.annualNetSavingsInr / 1e7).toFixed(2)} Cr
              </div>
              <div className="mt-1 text-xs text-slate-600">After all staffing &amp; lab costs</div>
            </div>
          </div>
        </div>

        {user && capacityPlans.length > 0 && (
          <div className="mt-6 pt-5 border-t border-slate-200">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">Saved Capacity Plans</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3 font-medium">Plan Name</th>
                    <th className="py-2 pr-3 font-medium">Scope</th>
                    <th className="py-2 pr-3 font-medium text-right">Threshold</th>
                    <th className="py-2 pr-3 font-medium text-right">Beds</th>
                    <th className="py-2 pr-3 font-medium text-right">Nurse FTEs</th>
                    <th className="py-2 pr-3 font-medium text-right">Calls/Day</th>
                    <th className="py-2 pr-3 font-medium text-right">Net ROI</th>
                    <th className="py-2 text-right font-medium">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {capacityPlans.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-medium text-slate-900">{p.planName}</td>
                      <td className="py-2 pr-3 text-slate-600">{p.hospitalBranch}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{p.decisionThreshold.toFixed(2)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{p.bufferBedsReserved}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{p.nurseFtesAllocated}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums">{p.dailyFollowupCalls}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                        ₹{(p.projectedNetSavingsInr / 1e7).toFixed(2)} Cr
                      </td>
                      <td className="py-2 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await removeCapacityPlan(user.uid, p.id);
                            await onCapacityPlansChanged();
                          }}
                          className="p-1 text-slate-400 hover:text-red-700"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      <BedTurnoverProjectionChart branch={branch} threshold={threshold} />

      <MumbaiPincodeHeatmap selectedBranch={branch} onSelectBranch={setBranch} />

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
          <div className="pb-4 border-b border-slate-200 mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Isotonic Recalibration Curve
            </h2>
            <p className="text-xs text-slate-500">
              Hospital-stratified isotonic regression corrected Thane Hub under-prediction drift (ECE 0.041 &rarr; 0.007)
            </p>
          </div>
          <CalibrationReliabilityChart />
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Subgroup Fairness &amp; Population Stability Audit
              </h2>
              <p className="text-xs text-slate-500">
                TPR parity, FPR parity, Pre/Post ECE, and PSI across Mumbai regions, age bands, and payer tiers
              </p>
            </div>
            <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
              {(['All', 'Hospital Region', 'Age Cohort', 'Payer Tier'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setFairnessFilter(d)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    fairnessFilter === d ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-3 font-medium">Subgroup</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Test N</th>
                  <th className="py-2.5 pr-3 font-medium text-right">TPR</th>
                  <th className="py-2.5 pr-3 font-medium text-right">FPR</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Pre ECE</th>
                  <th className="py-2.5 pr-3 font-medium text-right">Post ECE</th>
                  <th className="py-2.5 pr-3 font-medium text-right">PSI</th>
                  <th className="py-2.5 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredFairness.map((f) => (
                  <tr key={f.group} className="hover:bg-slate-50/70">
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-slate-900">{f.group}</div>
                      <div className="text-[11px] text-slate-500">{f.dimension}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">
                      {f.testEncounters.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-800">
                      {(f.tprAtOptimal * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-600">
                      {(f.fprAtOptimal * 100).toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-amber-700">
                      {f.ecePreCal.toFixed(3)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-teal-800">
                      {f.ecePostCal.toFixed(3)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-700">
                      {f.psi.toFixed(3)}
                    </td>
                    <td className="py-2.5 text-right font-medium text-teal-800">{f.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}
