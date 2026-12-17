import { useEffect, useMemo, useState } from 'react';
import { CalendarCheck2, CheckSquare, ClipboardCheck, Pill, RotateCcw } from 'lucide-react';
import type { HospitalBranch } from '../lib/firebase';

interface ChecklistItem {
  id: string;
  pillar: 'medication' | 'followup';
  label: string;
  detail: string;
  points: number;
  requiredForHighRisk?: boolean;
}

const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    id: 'med-pharmacist-signoff',
    pillar: 'medication',
    label: 'Pharmacist T-24h Medication Reconciliation',
    detail: 'Compare inpatient MAR vs home prescription list; resolve therapeutic duplicates and GST-corrected pharmacy billing.',
    points: 20,
    requiredForHighRisk: true,
  },
  {
    id: 'med-high-alert-titration',
    pillar: 'medication',
    label: 'High-Alert Regimen & Renal Dose Check',
    detail: 'Verify diuretic, anticoagulant, or insulin dosing against latest serum creatinine/eGFR and HbA1c.',
    points: 15,
    requiredForHighRisk: true,
  },
  {
    id: 'med-patient-teachback',
    pillar: 'medication',
    label: 'Bilingual Dosage Schedule & Teach-Back',
    detail: 'Confirm patient/caregiver teach-back on morning/evening pill schedule and stop-date instructions.',
    points: 15,
  },
  {
    id: 'fu-opd-slot-confirmed',
    pillar: 'followup',
    label: 'Confirmed OPD / Tele-Consult Slot Within SLA',
    detail: 'Slot booked in Sahyadri HIS with SMS/WhatsApp calendar confirmation sent to patient and caregiver.',
    points: 20,
    requiredForHighRisk: true,
  },
  {
    id: 'fu-home-lab-scheduled',
    pillar: 'followup',
    label: 'Post-Discharge Diagnostic Lab Panel Ordered',
    detail: 'Schedule Day-3 home BMP/electrolytes or Day-5 biomarker repeat to prevent silent decompensation.',
    points: 15,
  },
  {
    id: 'fu-red-flag-contact',
    pillar: 'followup',
    label: '24/7 Escalation Line & Nurse Contact Verified',
    detail: 'Verify working patient mobile number, assign ward transitional nurse, and review red-flag return symptoms.',
    points: 15,
    requiredForHighRisk: true,
  },
];

function getInitialCheckedMap(predictedProb: number): Record<string, boolean> {
  if (predictedProb >= 0.55) {
    return {
      'med-pharmacist-signoff': true,
      'med-high-alert-titration': false,
      'med-patient-teachback': false,
      'fu-opd-slot-confirmed': false,
      'fu-home-lab-scheduled': false,
      'fu-red-flag-contact': true,
    };
  }
  if (predictedProb >= 0.34) {
    return {
      'med-pharmacist-signoff': true,
      'med-high-alert-titration': true,
      'med-patient-teachback': false,
      'fu-opd-slot-confirmed': true,
      'fu-home-lab-scheduled': false,
      'fu-red-flag-contact': true,
    };
  }
  return {
    'med-pharmacist-signoff': true,
    'med-high-alert-titration': true,
    'med-patient-teachback': true,
    'fu-opd-slot-confirmed': true,
    'fu-home-lab-scheduled': true,
    'fu-red-flag-contact': false,
  };
}

interface DischargeReadinessChecklistProps {
  patientAlias: string;
  hospitalBranch: HospitalBranch;
  predictedProb: number;
  riskTier: 'High' | 'Elevated' | 'Low';
}

export function DischargeReadinessChecklist({
  patientAlias,
  hospitalBranch,
  predictedProb,
  riskTier,
}: DischargeReadinessChecklistProps) {
  const [checked, setChecked] = useState<Record<string, boolean>>(() =>
    getInitialCheckedMap(predictedProb),
  );
  const [followupDate, setFollowupDate] = useState<string>(() => {
    const days = riskTier === 'High' ? 2 : riskTier === 'Elevated' ? 5 : 7;
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  });
  const [pharmacistName, setPharmacistName] = useState('Dr. M. Gokhale (Ward Pharm)');
  const [verificationNote, setVerificationNote] = useState<string | null>(null);

  useEffect(() => {
    setChecked(getInitialCheckedMap(predictedProb));
    const days = riskTier === 'High' ? 2 : riskTier === 'Elevated' ? 5 : 7;
    const d = new Date();
    d.setDate(d.getDate() + days);
    setFollowupDate(d.toISOString().slice(0, 10));
    setVerificationNote(null);
  }, [patientAlias, hospitalBranch, predictedProb, riskTier]);

  const scores = useMemo(() => {
    let medPts = 0;
    let medMax = 0;
    let fuPts = 0;
    let fuMax = 0;
    let missingRequiredCount = 0;

    for (const item of CHECKLIST_ITEMS) {
      const isDone = Boolean(checked[item.id]);
      if (item.pillar === 'medication') {
        medMax += item.points;
        if (isDone) medPts += item.points;
      } else {
        fuMax += item.points;
        if (isDone) fuPts += item.points;
      }
      if (riskTier === 'High' && item.requiredForHighRisk && !isDone) {
        missingRequiredCount += 1;
      }
    }

    const totalPts = medPts + fuPts;
    const totalMax = medMax + fuMax;
    const medPct = Math.round((medPts / medMax) * 100);
    const fuPct = Math.round((fuPts / fuMax) * 100);
    const overallPct = Math.round((totalPts / totalMax) * 100);

    const slaWindowDays = riskTier === 'High' ? 2 : riskTier === 'Elevated' ? 5 : 7;
    const dateGapDays = Math.round(
      (new Date(followupDate).getTime() - new Date().setHours(0, 0, 0, 0)) /
        (1000 * 60 * 60 * 24),
    );
    const appointmentWithinSla = Number.isFinite(dateGapDays) && dateGapDays >= 1 && dateGapDays <= slaWindowDays;

    let statusLabel = 'Discharge Hold — Escalate to Ward Lead';
    let statusClass = 'text-red-700';
    let barClass = 'bg-red-600';

    if (
      overallPct >= 85 &&
      medPct >= 70 &&
      fuPct >= 70 &&
      missingRequiredCount === 0 &&
      appointmentWithinSla
    ) {
      statusLabel = 'Cleared for Discharge';
      statusClass = 'text-teal-800';
      barClass = 'bg-teal-700';
    } else if (overallPct >= 50) {
      statusLabel = !appointmentWithinSla
        ? `Adjust Follow-Up Within ${slaWindowDays}-Day SLA`
        : 'Conditional — Complete Pending Gates';
      statusClass = 'text-amber-700';
      barClass = 'bg-amber-600';
    }

    const relativeReductionPct = Math.round((overallPct / 100) * 26);
    const adjustedRiskProb = Math.max(
      0.03,
      predictedProb * (1 - relativeReductionPct / 100),
    );

    return {
      medPct,
      fuPct,
      overallPct,
      slaWindowDays,
      appointmentWithinSla,
      missingRequiredCount,
      statusLabel,
      statusClass,
      barClass,
      relativeReductionPct,
      adjustedRiskProb,
    };
  }, [checked, followupDate, predictedProb, riskTier]);

  function toggleItem(id: string) {
    setChecked((prev) => ({ ...prev, [id]: !prev[id] }));
    setVerificationNote(null);
  }

  function markPillar(pillar: 'medication' | 'followup') {
    setChecked((prev) => {
      const next = { ...prev };
      for (const item of CHECKLIST_ITEMS) {
        if (item.pillar === pillar) next[item.id] = true;
      }
      return next;
    });
    setVerificationNote(
      pillar === 'medication'
        ? `Medication reconciliation signed off by ${pharmacistName}.`
        : `Follow-up appointment verified for ${followupDate}.`,
    );
  }

  function markAllComplete() {
    const next: Record<string, boolean> = {};
    for (const item of CHECKLIST_ITEMS) next[item.id] = true;
    setChecked(next);
    setVerificationNote(`All T-24h discharge gates cleared for ${patientAlias}.`);
  }

  const medItems = CHECKLIST_ITEMS.filter((i) => i.pillar === 'medication');
  const fuItems = CHECKLIST_ITEMS.filter((i) => i.pillar === 'followup');

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <ClipboardCheck className="w-3.5 h-3.5" />
            <span>Pre-Discharge Safety Gate &amp; Readiness Scoring</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Interactive Discharge Readiness Checklist
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Active Patient: <strong className="text-slate-800 font-medium">{patientAlias}</strong> · {hospitalBranch} · Baseline Risk{' '}
            <span className="font-mono tabular-nums font-medium text-slate-800">
              {(predictedProb * 100).toFixed(1)}%
            </span>{' '}
            ({riskTier === 'Elevated' ? 'Moderate' : riskTier} Risk)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={markAllComplete}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
          >
            <CheckSquare className="w-3.5 h-3.5" />
            Mark All Ready
          </button>
          <button
            type="button"
            onClick={() => {
              setChecked(getInitialCheckedMap(predictedProb));
              setVerificationNote(null);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Automated Readiness Score Bar */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 py-4 border-b border-slate-200 items-center">
        <div>
          <div className="text-xs text-slate-500">Overall Readiness Score</div>
          <div className="flex items-baseline gap-2 mt-0.5">
            <span className={`text-2xl font-semibold font-mono tabular-nums ${scores.statusClass}`}>
              {scores.overallPct}%
            </span>
            <span className={`text-xs font-medium ${scores.statusClass}`}>
              {scores.statusLabel}
            </span>
          </div>
          <div className="mt-2 h-2 bg-slate-100 rounded-full overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${scores.barClass}`}
              style={{ width: `${scores.overallPct}%` }}
            />
          </div>
        </div>

        <div className="border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-4">
          <div className="text-xs text-slate-500">Medication Reconciliation</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {scores.medPct}% <span className="text-xs font-normal text-slate-500">verified</span>
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">50% readiness weight</div>
        </div>

        <div className="border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-4">
          <div className="text-xs text-slate-500">Follow-Up Appointment SLA</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
            {scores.fuPct}% <span className="text-xs font-normal text-slate-500">verified</span>
          </div>
          <div
            className={`text-[11px] mt-0.5 ${
              scores.appointmentWithinSla ? 'text-teal-800' : 'text-red-700 font-medium'
            }`}
          >
            {scores.appointmentWithinSla
              ? `Booked within ${scores.slaWindowDays}d SLA (${followupDate})`
              : `Outside ${scores.slaWindowDays}d SLA window`}
          </div>
        </div>

        <div className="border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-4">
          <div className="text-xs text-slate-500">Post-Transition Risk Estimate</div>
          <div className="text-lg font-semibold font-mono tabular-nums text-teal-800 mt-0.5">
            {(scores.adjustedRiskProb * 100).toFixed(1)}%
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            -{scores.relativeReductionPct}% relative return reduction
          </div>
        </div>
      </div>

      {verificationNote && (
        <div className="py-2.5 border-b border-slate-100 text-xs text-teal-800 font-medium">
          {verificationNote}
        </div>
      )}

      {/* Two-Column Checklist Pillars */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 pt-5">
        {/* Pillar 1: Medication Reconciliation */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Pill className="w-4 h-4 text-teal-800" />
              <h3 className="text-sm font-semibold text-slate-900">
                01. Medication Reconciliation
              </h3>
            </div>
            <button
              type="button"
              onClick={() => markPillar('medication')}
              className="text-xs font-medium text-teal-800 hover:underline whitespace-nowrap shrink-0"
            >
              Verify All Med-Rec
            </button>
          </div>

          <div>
            <label
              htmlFor="med-rec-pharmacist"
              className="block text-[11px] font-medium text-slate-600 mb-1"
            >
              Reconciling Pharmacist / Resident
            </label>
            <input
              id="med-rec-pharmacist"
              type="text"
              value={pharmacistName}
              onChange={(e) => setPharmacistName(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>

          <div className="divide-y divide-slate-100">
            {medItems.map((item) => {
              const isChecked = Boolean(checked[item.id]);
              return (
                <label
                  key={item.id}
                  className="flex items-start gap-3 py-3 cursor-pointer hover:bg-slate-50/70 rounded-md px-1 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleItem(item.id)}
                    className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-medium ${
                          isChecked ? 'text-slate-900' : 'text-slate-800'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                        +{item.points} pts
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>

        {/* Pillar 2: Follow-Up Appointment Verification */}
        <div className="space-y-4 lg:border-l lg:border-slate-200 lg:pl-8">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <CalendarCheck2 className="w-4 h-4 text-teal-800" />
              <h3 className="text-sm font-semibold text-slate-900">
                02. Follow-Up Appointment Verification
              </h3>
            </div>
            <button
              type="button"
              onClick={() => markPillar('followup')}
              className="text-xs font-medium text-teal-800 hover:underline whitespace-nowrap shrink-0"
            >
              Verify All Follow-Up
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="followup-date-input"
                className="block text-[11px] font-medium text-slate-600 mb-1"
              >
                Booked Follow-Up Date
              </label>
              <input
                id="followup-date-input"
                type="date"
                value={followupDate}
                onChange={(e) => {
                  setFollowupDate(e.target.value);
                  setVerificationNote(null);
                }}
                className="w-full px-3 py-1.5 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <div className="flex flex-col justify-end text-xs">
              <span className="text-[11px] text-slate-500">Required Clinical Window</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 mt-0.5">
                &le; {scores.slaWindowDays} Days Post-Discharge
              </span>
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {fuItems.map((item) => {
              const isChecked = Boolean(checked[item.id]);
              return (
                <label
                  key={item.id}
                  className="flex items-start gap-3 py-3 cursor-pointer hover:bg-slate-50/70 rounded-md px-1 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleItem(item.id)}
                    className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-medium ${
                          isChecked ? 'text-slate-900' : 'text-slate-800'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-500 shrink-0">
                        +{item.points} pts
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      {item.detail}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
