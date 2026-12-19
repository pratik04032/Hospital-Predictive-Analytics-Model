import { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Calculator, RotateCcw, Save } from 'lucide-react';
import {
  computeVitalsLabsReadmissionRisk,
  type VitalsLabsInput,
} from '../lib/modelInference';
import {
  saveRiskAssessment,
  type AlertPreference,
  type HospitalBranch,
} from '../lib/firebase';
import { ShapWaterfallChart } from './ChartsSvg';
import { RiskScoreCircularGauge } from './RiskScoreCircularGauge';
import { VitalsRadarChart } from './VitalsRadarChart';

const DEFAULT_VITALS: VitalsLabsInput = {
  hospitalBranch: 'Bandra West',
  age: 62,
  priorAdmission30d: false,
  systolicBp: 124,
  heartRate: 82,
  spo2: 97,
  respiratoryRate: 17,
  temperatureC: 36.8,
  creatinineMgDl: 1.1,
  hba1cPct: 6.4,
  hemoglobinGDl: 13.1,
  sodiumMEqL: 139,
  bnpPgMl: 110,
};

const CLINICAL_PRESETS: { label: string; values: VitalsLabsInput }[] = [
  {
    label: 'Stable Baseline',
    values: DEFAULT_VITALS,
  },
  {
    label: 'Cardiac Congestion',
    values: {
      hospitalBranch: 'Bandra West',
      age: 74,
      priorAdmission30d: true,
      systolicBp: 102,
      heartRate: 106,
      spo2: 91,
      respiratoryRate: 23,
      temperatureC: 36.9,
      creatinineMgDl: 1.9,
      hba1cPct: 7.4,
      hemoglobinGDl: 10.8,
      sodiumMEqL: 131,
      bnpPgMl: 1380,
    },
  },
  {
    label: 'Diabetic Renal Risk',
    values: {
      hospitalBranch: 'Thane Hub',
      age: 65,
      priorAdmission30d: true,
      systolicBp: 156,
      heartRate: 92,
      spo2: 95,
      respiratoryRate: 19,
      temperatureC: 37.1,
      creatinineMgDl: 2.4,
      hba1cPct: 10.1,
      hemoglobinGDl: 9.8,
      sodiumMEqL: 134,
      bnpPgMl: 340,
    },
  },
  {
    label: 'Post-Infection COPD',
    values: {
      hospitalBranch: 'Dadar Central',
      age: 69,
      priorAdmission30d: false,
      systolicBp: 118,
      heartRate: 102,
      spo2: 89,
      respiratoryRate: 25,
      temperatureC: 38.2,
      creatinineMgDl: 1.2,
      hba1cPct: 6.1,
      hemoglobinGDl: 12.2,
      sodiumMEqL: 133,
      bnpPgMl: 280,
    },
  },
];

const BRANCHES: HospitalBranch[] = ['Bandra West', 'Andheri East', 'Dadar Central', 'Thane Hub'];

interface BedsideVitalsCalculatorProps {
  user: User | null;
  alertPreference?: AlertPreference;
  selectedBranch?: 'All Hospitals' | HospitalBranch;
  onSaved: () => Promise<void>;
  onRequireSignIn: () => void;
}

export function BedsideVitalsCalculator({
  user,
  alertPreference,
  selectedBranch,
  onSaved,
  onRequireSignIn,
}: BedsideVitalsCalculatorProps) {
  const [inputs, setInputs] = useState<VitalsLabsInput>(CLINICAL_PRESETS[1].values);
  const [patientLabel, setPatientLabel] = useState('Bedside Triage Case');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const [recalcTick, setRecalcTick] = useState(0);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (selectedBranch && selectedBranch !== 'All Hospitals') {
      setInputs((prev) =>
        prev.hospitalBranch === selectedBranch
          ? prev
          : { ...prev, hospitalBranch: selectedBranch },
      );
    }
  }, [selectedBranch]);

  const result = useMemo(() => computeVitalsLabsReadmissionRisk(inputs), [inputs]);
  const [animatedProb, setAnimatedProb] = useState<number>(result.probability);
  const animatedProbRef = useRef<number>(result.probability);

  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      animatedProbRef.current = result.probability;
      setAnimatedProb(result.probability);
      return;
    }

    const from = animatedProbRef.current;
    const to = result.probability;
    if (Math.abs(to - from) < 0.0005) {
      animatedProbRef.current = to;
      setAnimatedProb(to);
      return;
    }

    setRecalcTick((t) => t + 1);
    let rafId = 0;
    const start = performance.now();
    const duration = 340;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = from + (to - from) * eased;
      animatedProbRef.current = current;
      setAnimatedProb(current);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        animatedProbRef.current = to;
        setAnimatedProb(to);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [result.probability]);

  const statusMap = useMemo(() => {
    const map: Record<string, 'Normal' | 'Elevated' | 'Critical'> = {};
    for (const b of result.biomarkers) {
      map[b.key] = b.status;
    }
    return map;
  }, [result.biomarkers]);

  const statusTextClass = (status: 'Normal' | 'Elevated' | 'Critical') =>
    status === 'Critical'
      ? 'text-red-700 font-medium'
      : status === 'Elevated'
        ? 'text-amber-700 font-medium'
        : 'text-teal-800';

  const tierGlowSurfaceClass =
    result.riskTier === 'High'
      ? 'bg-red-50/45 animate-glow-high'
      : result.riskTier === 'Elevated'
        ? 'bg-amber-50/45 animate-glow-moderate'
        : 'bg-teal-50/40 animate-glow-low';

  const updateNumber = (field: keyof VitalsLabsInput, rawValue: string, fallback: number) => {
    const parsed = Number(rawValue);
    setInputs((prev) => ({
      ...prev,
      [field]: Number.isFinite(parsed) ? parsed : fallback,
    }));
    setFeedback(null);
  };

  async function handleSaveCalculation() {
    if (!user) {
      onRequireSignIn();
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await saveRiskAssessment(user.uid, {
        patientAlias: patientLabel.trim() || 'Bedside Vitals Assessment',
        hospitalBranch: inputs.hospitalBranch,
        diagnosisText: result.summaryNote,
        predictedProb: result.probability,
        riskTier: result.riskTier,
        recommendedAction: result.recommendedAction,
        topDriver: result.topDrivers[0]?.label ?? 'Vitals & Lab Panel',
        daysSinceLastAdmission: inputs.priorAdmission30d ? 20 : 180,
        opdVisits90d: inputs.priorAdmission30d ? 3 : 1,
        abnormalLabRatio: Number((result.abnormalCount / 10).toFixed(2)),
        netBillInr: 72000,
      });
      await onSaved();
      setFeedback('Saved bedside risk calculation to your workspace.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save calculation.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      ref={sectionRef}
      className={`bg-white border border-slate-200 rounded-xl p-5 transition-opacity duration-300 ${
        isVisible ? 'animate-calculator-enter' : 'opacity-0'
      }`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Calculator className="w-3.5 h-3.5" />
            <span>Bedside Vitals &amp; Lab Risk Calculator</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Instant 30-Day Readmission Probability from Vital Signs &amp; Lab Panel
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Enter pre-discharge vitals and key diagnostic markers to calculate calibrated readmission probability and identify abnormal physiological drivers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
          {CLINICAL_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => {
                setInputs(preset.values);
                setFeedback(null);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setInputs(DEFAULT_VITALS);
              setFeedback(null);
            }}
            aria-label="Reset to normal baseline"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-600 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 pt-6">
        <div className="lg:col-span-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pb-5 border-b border-slate-100">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Hospital Branch
              </label>
              <select
                value={inputs.hospitalBranch}
                onChange={(e) =>
                  setInputs({ ...inputs, hospitalBranch: e.target.value as HospitalBranch })
                }
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              >
                {BRANCHES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Age (Years)
              </label>
              <input
                type="number"
                min={18}
                max={105}
                value={inputs.age}
                onChange={(e) => updateNumber('age', e.target.value, 62)}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            <div className="flex flex-col justify-end">
              <label className="flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg text-xs text-slate-700 cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={inputs.priorAdmission30d}
                  onChange={(e) =>
                    setInputs({ ...inputs, priorAdmission30d: e.target.checked })
                  }
                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                />
                <span>Prior Admit &le; 30d</span>
              </label>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-3">
              01. Pre-Discharge Vital Signs
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">Systolic BP</label>
                  <span className={statusTextClass(statusMap.sbp)}>{statusMap.sbp}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={60}
                    max={240}
                    value={inputs.systolicBp}
                    onChange={(e) => updateNumber('systolicBp', e.target.value, 120)}
                    className="w-full px-2.5 py-2 pr-12 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">mmHg</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">Heart Rate</label>
                  <span className={statusTextClass(statusMap.hr)}>{statusMap.hr}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={35}
                    max={190}
                    value={inputs.heartRate}
                    onChange={(e) => updateNumber('heartRate', e.target.value, 80)}
                    className="w-full px-2.5 py-2 pr-9 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">bpm</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">SpO₂</label>
                  <span className={statusTextClass(statusMap.spo2)}>{statusMap.spo2}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={70}
                    max={100}
                    value={inputs.spo2}
                    onChange={(e) => updateNumber('spo2', e.target.value, 97)}
                    className="w-full px-2.5 py-2 pr-6 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">%</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">Resp Rate</label>
                  <span className={statusTextClass(statusMap.rr)}>{statusMap.rr}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={8}
                    max={45}
                    value={inputs.respiratoryRate}
                    onChange={(e) => updateNumber('respiratoryRate', e.target.value, 17)}
                    className="w-full px-2.5 py-2 pr-9 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">/min</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">Temp</label>
                  <span className={statusTextClass(statusMap.temp)}>{statusMap.temp}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={34}
                    max={41.5}
                    step={0.1}
                    value={inputs.temperatureC}
                    onChange={(e) => updateNumber('temperatureC', e.target.value, 36.8)}
                    className="w-full px-2.5 py-2 pr-7 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">&deg;C</span>
                </div>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-900 mb-3">
              02. Laboratory Diagnostic Panel
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">Creatinine</label>
                  <span className={statusTextClass(statusMap.creatinine)}>{statusMap.creatinine}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={0.3}
                    max={12}
                    step={0.1}
                    value={inputs.creatinineMgDl}
                    onChange={(e) => updateNumber('creatinineMgDl', e.target.value, 1.1)}
                    className="w-full px-2.5 py-2 pr-11 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2 top-2 text-[10px] text-slate-400">mg/dL</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">HbA1c</label>
                  <span className={statusTextClass(statusMap.hba1c)}>{statusMap.hba1c}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={4.0}
                    max={16.0}
                    step={0.1}
                    value={inputs.hba1cPct}
                    onChange={(e) => updateNumber('hba1cPct', e.target.value, 6.4)}
                    className="w-full px-2.5 py-2 pr-6 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2.5 top-2 text-[10px] text-slate-400">%</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">Hemoglobin</label>
                  <span className={statusTextClass(statusMap.hb)}>{statusMap.hb}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={5.0}
                    max={19.0}
                    step={0.1}
                    value={inputs.hemoglobinGDl}
                    onChange={(e) => updateNumber('hemoglobinGDl', e.target.value, 13.1)}
                    className="w-full px-2.5 py-2 pr-9 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2 top-2 text-[10px] text-slate-400">g/dL</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">Sodium</label>
                  <span className={statusTextClass(statusMap.sodium)}>{statusMap.sodium}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={115}
                    max={160}
                    value={inputs.sodiumMEqL}
                    onChange={(e) => updateNumber('sodiumMEqL', e.target.value, 139)}
                    className="w-full px-2.5 py-2 pr-10 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2 top-2 text-[10px] text-slate-400">mEq/L</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-1">
                  <label className="font-medium text-slate-700">NT-proBNP</label>
                  <span className={statusTextClass(statusMap.bnp)}>{statusMap.bnp}</span>
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={10}
                    max={10000}
                    step={20}
                    value={inputs.bnpPgMl}
                    onChange={(e) => updateNumber('bnpPgMl', e.target.value, 110)}
                    className="w-full px-2.5 py-2 pr-11 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                  <span className="absolute right-2 top-2 text-[10px] text-slate-400">pg/mL</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-8 flex flex-col justify-between space-y-5">
          <div>
            <div
              className={`rounded-lg p-4 transition-colors duration-300 ${tierGlowSurfaceClass}`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center justify-center">
                  <RiskScoreCircularGauge
                    animatedProb={animatedProb}
                    targetProb={result.probability}
                    riskTier={result.riskTier}
                    alertThreshold={alertPreference?.highRiskThreshold ?? 0.55}
                    recalcTick={recalcTick}
                  />
                </div>

                <div className="flex-1 space-y-3">
                  <div>
                    <div className="text-xs text-slate-500">
                      Computed 30-Day Readmission Risk
                    </div>
                    <div className="text-sm font-semibold text-slate-900 mt-0.5">
                      {inputs.hospitalBranch}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 text-xs">
                    <div>
                      <div className="text-slate-500">Abnormal Markers</div>
                      <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                        {result.abnormalCount} / 10
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">NEWS2 Proxy</div>
                      <div className="font-mono tabular-nums font-semibold text-slate-900 mt-0.5">
                        {result.news2ProxyScore} pts
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-200/70 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600">
                    <span className="text-amber-700 font-medium">34% Follow-Up</span>
                    <span aria-hidden="true">·</span>
                    <span className="text-red-700 font-medium">
                      {Math.round((alertPreference?.highRiskThreshold ?? 0.55) * 100)}% Alert / Bed Cap
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="py-4 border-b border-slate-200">
              <div className="text-xs font-semibold text-slate-700 mb-2">
                Primary Biomarker Drivers
              </div>
              <div className="space-y-2">
                {result.topDrivers.map((d, idx) => (
                  <div
                    key={`${d.key}-${recalcTick}`}
                    style={{ animationDelay: `${idx * 45}ms` }}
                    className="flex items-center justify-between text-xs animate-driver-enter"
                  >
                    <span className="text-slate-700">
                      {d.label} <span className="font-mono text-slate-500">({d.valueText})</span>
                    </span>
                    <span className={statusTextClass(d.status)}>{d.status}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-3 text-xs">
              <span className="text-slate-500 block mb-0.5">Recommended T-24h Protocol</span>
              <span className="text-sm font-medium text-slate-900 leading-snug">
                {result.recommendedAction}
              </span>
              {alertPreference?.alertsEnabled &&
                (alertPreference.hospitalScope === 'All Hospitals' ||
                  alertPreference.hospitalScope === inputs.hospitalBranch) &&
                result.probability >= alertPreference.highRiskThreshold && (
                  <p className="mt-2 text-xs font-medium text-red-700">
                    Exceeds {Math.round(alertPreference.highRiskThreshold * 100)}% alert threshold: queued for immediate{' '}
                    {alertPreference.dispatchChannel} dispatch.
                  </p>
                )}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="flex gap-2">
              <input
                type="text"
                value={patientLabel}
                onChange={(e) => setPatientLabel(e.target.value)}
                aria-label="Patient reference label"
                className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
              <button
                type="button"
                onClick={handleSaveCalculation}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : user ? 'Save Calculation' : 'Sign In to Save'}
              </button>
            </div>
            {feedback && <p className="text-xs text-teal-800 font-medium">{feedback}</p>}
          </div>
        </div>
      </div>

      {/* Interactive Biomarker Radar vs. Threshold + Live SHAP Waterfall Breakdown */}
      <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 xl:grid-cols-12 gap-8">
        <div className="xl:col-span-5">
          <VitalsRadarChart
            inputs={inputs}
            biomarkers={result.biomarkers}
            riskTier={result.riskTier}
            hospitalBranch={inputs.hospitalBranch}
            alertThreshold={alertPreference?.highRiskThreshold ?? 0.55}
          />
        </div>

        <div className="xl:col-span-7 xl:border-l xl:border-slate-200 xl:pl-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                SHAP Waterfall Feature Attribution (Active Patient Breakdown)
              </h3>
              <p className="text-xs text-slate-500">
                Top contributing vital signs, lab biomarkers, age, and prior admission drivers shifting risk from the {result.baseRatePct.toFixed(1)}% baseline.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
              NEWS2 Proxy Score: {result.news2ProxyScore}
            </span>
          </div>

          <ShapWaterfallChart
            baseRatePct={result.baseRatePct}
            finalProbPct={result.probability * 100}
            items={result.shapContributions.map((c) => ({
              label: c.label,
              valueDisplay: c.valueDisplay,
              deltaPct: c.probDeltaPct,
            }))}
          />
        </div>
      </div>
    </section>
  );
}
