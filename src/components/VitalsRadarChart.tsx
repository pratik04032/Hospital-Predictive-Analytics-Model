import { useMemo, useState } from 'react';
import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { Activity } from 'lucide-react';
import type { HospitalBranch } from '../lib/firebase';
import type { BiomarkerStatus, VitalsLabsInput } from '../lib/modelInference';

interface VitalsRadarChartProps {
  inputs: VitalsLabsInput;
  biomarkers: BiomarkerStatus[];
  riskTier: 'High' | 'Elevated' | 'Low';
  hospitalBranch: HospitalBranch;
  alertThreshold: number;
}

type RadarResolution = 'domains' | 'biomarkers';

interface RadarAxisDatum {
  axisKey: string;
  subject: string;
  patientStress: number;
  hospitalThreshold: number;
  safeBaseline: number;
  measuredDisplay: string;
  thresholdDisplay: string;
  status: 'Normal' | 'Elevated' | 'Critical';
  deltaFromThreshold: number;
}

function clampScore(value: number): number {
  return Math.round(Math.min(100, Math.max(8, value)));
}

const BRANCH_THRESHOLD_SHIFT: Record<HospitalBranch, number> = {
  'Bandra West': -3, // Stricter cardiac/renal monitoring bar
  'Andheri East': 2,
  'Dadar Central': -2, // Geriatric respiratory sensitivity
  'Thane Hub': -1,
};

export function VitalsRadarChart({
  inputs,
  biomarkers,
  riskTier,
  hospitalBranch,
  alertThreshold,
}: VitalsRadarChartProps) {
  const [resolution, setResolution] = useState<RadarResolution>('domains');
  const [focusedAxisKey, setFocusedAxisKey] = useState<string | null>(null);

  const biomarkerMap = useMemo(() => {
    const map = new Map<string, BiomarkerStatus>();
    for (const item of biomarkers) {
      map.set(item.key, item);
    }
    return map;
  }, [biomarkers]);

  // Adjust hospital readmission tolerance polygon slightly by branch & custom alert preference
  const thresholdAnchor = useMemo(() => {
    const prefShift = (alertThreshold - 0.55) * 35;
    return clampScore(52 + BRANCH_THRESHOLD_SHIFT[hospitalBranch] + prefShift);
  }, [hospitalBranch, alertThreshold]);

  const radarData = useMemo<RadarAxisDatum[]>(() => {
    // Individual normalized biomarker risk scores (0..100, where >= ~52 signals readmission risk)
    const spo2Risk = clampScore(
      inputs.spo2 >= 97
        ? 14
        : inputs.spo2 >= 94
          ? 14 + (97 - inputs.spo2) * 9
          : inputs.spo2 >= 90
            ? 45 + (94 - inputs.spo2) * 9
            : 82 + (90 - inputs.spo2) * 2.5,
    );

    const rrRisk = clampScore(
      inputs.respiratoryRate <= 18
        ? 16
        : inputs.respiratoryRate <= 21
          ? 24 + (inputs.respiratoryRate - 18) * 9
          : inputs.respiratoryRate <= 25
            ? 52 + (inputs.respiratoryRate - 21) * 8.5
            : 86 + (inputs.respiratoryRate - 25) * 2,
    );

    const sbpDeviation =
      inputs.systolicBp < 105
        ? (105 - inputs.systolicBp) * 2.2
        : inputs.systolicBp > 138
          ? (inputs.systolicBp - 138) * 1.4
          : 0;
    const sbpRisk = clampScore(16 + sbpDeviation);

    const hrDeviation =
      inputs.heartRate > 86
        ? (inputs.heartRate - 86) * 2.1
        : inputs.heartRate < 56
          ? (56 - inputs.heartRate) * 2.4
          : 0;
    const hrRisk = clampScore(15 + hrDeviation);

    const tempRisk = clampScore(
      inputs.temperatureC >= 37.5
        ? 22 + (inputs.temperatureC - 37.5) * 42
        : inputs.temperatureC < 36.0
          ? 28 + (36.0 - inputs.temperatureC) * 45
          : 14,
    );

    const creatRisk = clampScore(
      inputs.creatinineMgDl <= 1.2
        ? 16
        : inputs.creatinineMgDl <= 1.8
          ? 34 + (inputs.creatinineMgDl - 1.2) * 45
          : 62 + (inputs.creatinineMgDl - 1.8) * 32,
    );

    const bnpRisk = clampScore(
      inputs.bnpPgMl <= 150
        ? 14
        : inputs.bnpPgMl <= 450
          ? 28 + ((inputs.bnpPgMl - 150) / 300) * 32
          : 60 + Math.min(38, ((inputs.bnpPgMl - 450) / 1100) * 38),
    );

    const hba1cRisk = clampScore(
      inputs.hba1cPct <= 6.8
        ? 18
        : inputs.hba1cPct <= 8.5
          ? 28 + (inputs.hba1cPct - 6.8) * 19
          : 61 + (inputs.hba1cPct - 8.5) * 14,
    );

    const naDeviation =
      inputs.sodiumMEqL < 136
        ? (136 - inputs.sodiumMEqL) * 7.8
        : inputs.sodiumMEqL > 144
          ? (inputs.sodiumMEqL - 144) * 7.8
          : 0;
    const naRisk = clampScore(15 + naDeviation);

    const hbRisk = clampScore(
      inputs.hemoglobinGDl >= 12.2
        ? 14
        : inputs.hemoglobinGDl >= 10.0
          ? 24 + (12.2 - inputs.hemoglobinGDl) * 18
          : 64 + (10.0 - inputs.hemoglobinGDl) * 14,
    );

    const deriveStatus = (score: number, thresh: number): 'Normal' | 'Elevated' | 'Critical' =>
      score >= thresh + 20 ? 'Critical' : score >= thresh ? 'Elevated' : 'Normal';

    if (resolution === 'biomarkers') {
      const entries: {
        axisKey: string;
        subject: string;
        patientStress: number;
        threshOffset: number;
        safeBaseline: number;
        measuredDisplay: string;
        thresholdDisplay: string;
      }[] = [
        {
          axisKey: 'spo2',
          subject: 'SpO₂',
          patientStress: spo2Risk,
          threshOffset: -4,
          safeBaseline: 15,
          measuredDisplay: `${inputs.spo2}%`,
          thresholdDisplay: '< 94%',
        },
        {
          axisKey: 'bnp',
          subject: 'NT-proBNP',
          patientStress: bnpRisk,
          threshOffset: 0,
          safeBaseline: 16,
          measuredDisplay: `${inputs.bnpPgMl} pg/mL`,
          thresholdDisplay: '>= 300 pg/mL',
        },
        {
          axisKey: 'creatinine',
          subject: 'Creatinine',
          patientStress: creatRisk,
          threshOffset: -2,
          safeBaseline: 18,
          measuredDisplay: `${inputs.creatinineMgDl.toFixed(1)} mg/dL`,
          thresholdDisplay: '>= 1.4 mg/dL',
        },
        {
          axisKey: 'sbp',
          subject: 'Systolic BP',
          patientStress: sbpRisk,
          threshOffset: 2,
          safeBaseline: 18,
          measuredDisplay: `${inputs.systolicBp} mmHg`,
          thresholdDisplay: '<100 or >=150',
        },
        {
          axisKey: 'hr',
          subject: 'Heart Rate',
          patientStress: hrRisk,
          threshOffset: 3,
          safeBaseline: 17,
          measuredDisplay: `${inputs.heartRate} bpm`,
          thresholdDisplay: '>= 100 bpm',
        },
        {
          axisKey: 'rr',
          subject: 'Resp Rate',
          patientStress: rrRisk,
          threshOffset: 0,
          safeBaseline: 16,
          measuredDisplay: `${inputs.respiratoryRate} /min`,
          thresholdDisplay: '>= 21 /min',
        },
        {
          axisKey: 'sodium',
          subject: 'Sodium',
          patientStress: naRisk,
          threshOffset: -1,
          safeBaseline: 15,
          measuredDisplay: `${inputs.sodiumMEqL} mEq/L`,
          thresholdDisplay: '< 135 mEq/L',
        },
        {
          axisKey: 'hb',
          subject: 'Hemoglobin',
          patientStress: hbRisk,
          threshOffset: 2,
          safeBaseline: 16,
          measuredDisplay: `${inputs.hemoglobinGDl.toFixed(1)} g/dL`,
          thresholdDisplay: '< 11.0 g/dL',
        },
      ];

      return entries.map((e) => {
        const hospitalThreshold = clampScore(thresholdAnchor + e.threshOffset);
        const bmStatus = biomarkerMap.get(e.axisKey)?.status;
        return {
          axisKey: e.axisKey,
          subject: e.subject,
          patientStress: e.patientStress,
          hospitalThreshold,
          safeBaseline: e.safeBaseline,
          measuredDisplay: e.measuredDisplay,
          thresholdDisplay: e.thresholdDisplay,
          status: bmStatus ?? deriveStatus(e.patientStress, hospitalThreshold),
          deltaFromThreshold: e.patientStress - hospitalThreshold,
        };
      });
    }

    // 6-Domain Clinical Systems View
    const domainRows = [
      {
        axisKey: 'cardio',
        subject: 'Hemodynamics',
        patientStress: clampScore(Math.max(sbpRisk, hrRisk) * 0.72 + ((sbpRisk + hrRisk) / 2) * 0.28),
        hospitalThreshold: clampScore(thresholdAnchor + 1),
        safeBaseline: 18,
        measuredDisplay: `${inputs.systolicBp} mmHg · ${inputs.heartRate} bpm`,
        thresholdDisplay: 'SBP <100/150+ · HR >=100',
      },
      {
        axisKey: 'respiratory',
        subject: 'Oxygenation',
        patientStress: clampScore(Math.max(spo2Risk, rrRisk) * 0.74 + ((spo2Risk + rrRisk) / 2) * 0.26),
        hospitalThreshold: clampScore(thresholdAnchor - 3),
        safeBaseline: 15,
        measuredDisplay: `SpO₂ ${inputs.spo2}% · RR ${inputs.respiratoryRate}/m`,
        thresholdDisplay: 'SpO₂ <94% · RR >=21/m',
      },
      {
        axisKey: 'cardiac_strain',
        subject: 'Cardiac BNP',
        patientStress: bnpRisk,
        hospitalThreshold: clampScore(thresholdAnchor - 1),
        safeBaseline: 16,
        measuredDisplay: `${inputs.bnpPgMl} pg/mL`,
        thresholdDisplay: '>= 300 pg/mL',
      },
      {
        axisKey: 'renal',
        subject: 'Renal Clearance',
        patientStress: creatRisk,
        hospitalThreshold: clampScore(thresholdAnchor - 2),
        safeBaseline: 18,
        measuredDisplay: `Cr ${inputs.creatinineMgDl.toFixed(1)} mg/dL`,
        thresholdDisplay: '>= 1.4 mg/dL',
      },
      {
        axisKey: 'metabolic',
        subject: 'Glycemic / Fever',
        patientStress: clampScore(Math.max(hba1cRisk, tempRisk) * 0.7 + ((hba1cRisk + tempRisk) / 2) * 0.3),
        hospitalThreshold: clampScore(thresholdAnchor + 2),
        safeBaseline: 17,
        measuredDisplay: `HbA1c ${inputs.hba1cPct.toFixed(1)}% · ${inputs.temperatureC.toFixed(1)}°C`,
        thresholdDisplay: 'HbA1c >=7.2% · >=37.8°C',
      },
      {
        axisKey: 'electrolytes',
        subject: 'Heme & Sodium',
        patientStress: clampScore(Math.max(naRisk, hbRisk) * 0.72 + ((naRisk + hbRisk) / 2) * 0.28),
        hospitalThreshold: clampScore(thresholdAnchor),
        safeBaseline: 16,
        measuredDisplay: `Na ${inputs.sodiumMEqL} · Hb ${inputs.hemoglobinGDl.toFixed(1)}`,
        thresholdDisplay: 'Na <135 · Hb <11.0 g/dL',
      },
    ];

    return domainRows.map((d) => ({
      ...d,
      status: deriveStatus(d.patientStress, d.hospitalThreshold),
      deltaFromThreshold: d.patientStress - d.hospitalThreshold,
    }));
  }, [inputs, resolution, thresholdAnchor, biomarkerMap]);

  const breachingAxes = useMemo(
    () => radarData.filter((d) => d.deltaFromThreshold >= 0).sort((a, b) => b.deltaFromThreshold - a.deltaFromThreshold),
    [radarData],
  );

  const activeInspectAxis = useMemo(() => {
    if (focusedAxisKey) {
      const found = radarData.find((d) => d.axisKey === focusedAxisKey);
      if (found) return found;
    }
    return [...radarData].sort((a, b) => b.deltaFromThreshold - a.deltaFromThreshold)[0];
  }, [focusedAxisKey, radarData]);

  const strokePalette =
    riskTier === 'High'
      ? { stroke: '#b91c1c', fill: '#dc2626', text: 'text-red-700' }
      : riskTier === 'Elevated'
        ? { stroke: '#d97706', fill: '#f59e0b', text: 'text-amber-700' }
        : { stroke: '#0f766e', fill: '#0d9488', text: 'text-teal-800' };

  return (
    <div className="flex flex-col h-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-medium text-teal-800 mb-0.5">
            <Activity className="w-3.5 h-3.5" />
            <span>Biomarker Threshold Radar</span>
          </div>
          <h3 className="text-sm font-semibold text-slate-900">
            Active Vital Signs vs. {hospitalBranch} Alert Threshold
          </h3>
        </div>

        <div
          className="flex gap-1 bg-slate-100 p-0.5 rounded-lg shrink-0 self-start sm:self-auto"
          role="group"
          aria-label="Radar chart biomarker granularity"
        >
          <button
            type="button"
            onClick={() => {
              setResolution('domains');
              setFocusedAxisKey(null);
            }}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              resolution === 'domains'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            6 Domains
          </button>
          <button
            type="button"
            onClick={() => {
              setResolution('biomarkers');
              setFocusedAxisKey(null);
            }}
            className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              resolution === 'biomarkers'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            8 Biomarkers
          </button>
        </div>
      </div>

      {/* Legend & Threshold Count */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="8" viewBox="0 0 14 8" aria-hidden="true">
              <line x1="0" y1="4" x2="14" y2="4" stroke={strokePalette.stroke} strokeWidth="2.5" />
            </svg>
            <span className="font-medium text-slate-800">Active Patient Stress</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <svg width="14" height="8" viewBox="0 0 14 8" aria-hidden="true">
              <line
                x1="0"
                y1="4"
                x2="14"
                y2="4"
                stroke="#475569"
                strokeWidth="1.75"
                strokeDasharray="3 2"
              />
            </svg>
            <span>Hospital Threshold ({thresholdAnchor}/100)</span>
          </span>
        </div>

        <span className={`font-mono tabular-nums font-medium ${breachingAxes.length > 0 ? 'text-red-700' : 'text-teal-800'}`}>
          {breachingAxes.length} of {radarData.length} axes above threshold
        </span>
      </div>

      {/* Recharts Polar Radar */}
      <div className="w-full h-[270px] mt-2">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart cx="50%" cy="50%" outerRadius="72%" data={radarData}>
            <PolarGrid stroke="#e2e8f0" />
            <PolarAngleAxis
              dataKey="subject"
              tick={{ fill: '#334155', fontSize: 11, fontWeight: 500 }}
            />
            <PolarRadiusAxis
              angle={90}
              domain={[0, 100]}
              tickCount={5}
              tick={{ fill: '#94a3b8', fontSize: 9 }}
              axisLine={false}
            />
            <Radar
              name="Safe Discharge Baseline"
              dataKey="safeBaseline"
              stroke="#94a3b8"
              strokeWidth={1}
              strokeDasharray="2 3"
              fill="#cbd5e1"
              fillOpacity={0.12}
              isAnimationActive={false}
            />
            <Radar
              name={`${hospitalBranch} Readmit Threshold`}
              dataKey="hospitalThreshold"
              stroke="#475569"
              strokeWidth={1.75}
              strokeDasharray="4 3"
              fill="#94a3b8"
              fillOpacity={0.08}
              isAnimationActive={false}
            />
            <Radar
              name="Active Patient Stress Index"
              dataKey="patientStress"
              stroke={strokePalette.stroke}
              strokeWidth={2.2}
              fill={strokePalette.fill}
              fillOpacity={0.22}
              dot={{ r: 3, fill: '#ffffff', stroke: strokePalette.stroke, strokeWidth: 1.8 }}
              activeDot={{ r: 5, fill: strokePalette.stroke }}
              animationDuration={280}
            />
            <Tooltip
              content={({ active, payload }) => {
                if (!active || !payload || payload.length === 0) return null;
                const d = payload[0].payload as RadarAxisDatum;
                return (
                  <div className="bg-white border border-slate-200 rounded-lg p-2.5 shadow-sm text-xs max-w-[230px]">
                    <div className="font-semibold text-slate-900">{d.subject}</div>
                    <div className="font-mono tabular-nums text-[11px] text-slate-600 mt-0.5">
                      Measured: <strong className="text-slate-900">{d.measuredDisplay}</strong>
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t border-slate-100 space-y-0.5 font-mono tabular-nums text-[11px]">
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Patient Stress:</span>
                        <span className={`font-semibold ${strokePalette.text}`}>
                          {d.patientStress} / 100
                        </span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Hospital Cap:</span>
                        <span className="text-slate-800">{d.hospitalThreshold} / 100</span>
                      </div>
                      <div className="flex justify-between gap-3">
                        <span className="text-slate-500">Threshold Delta:</span>
                        <span
                          className={`font-semibold ${
                            d.deltaFromThreshold >= 0 ? 'text-red-700' : 'text-teal-800'
                          }`}
                        >
                          {d.deltaFromThreshold >= 0 ? '+' : ''}
                          {d.deltaFromThreshold} pts
                        </span>
                      </div>
                    </div>
                  </div>
                );
              }}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>

      {/* Interactive Axis Comparison Chips + Active Detail */}
      <div className="mt-2 pt-3 border-t border-slate-100 space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {radarData.map((axis) => {
            const isActive = activeInspectAxis?.axisKey === axis.axisKey;
            const isBreach = axis.deltaFromThreshold >= 0;
            return (
              <button
                key={axis.axisKey}
                type="button"
                onClick={() => setFocusedAxisKey(axis.axisKey)}
                className={`px-2 py-1 text-[11px] font-medium border rounded-md transition-colors whitespace-nowrap shrink-0 font-mono tabular-nums ${
                  isActive
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : isBreach
                      ? 'border-red-200 bg-red-50/60 text-red-800 hover:bg-red-100/70'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {axis.subject} {axis.patientStress}
              </button>
            );
          })}
        </div>

        {activeInspectAxis && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/80 border border-slate-200 rounded-lg px-3 py-2 text-xs">
            <div className="min-w-0">
              <span className="font-semibold text-slate-900">{activeInspectAxis.subject}: </span>
              <span className="font-mono tabular-nums text-slate-700">
                {activeInspectAxis.measuredDisplay}
              </span>
              <span className="text-slate-500 ml-2">
                (Escalation trigger: {activeInspectAxis.thresholdDisplay})
              </span>
            </div>
            <div
              className={`font-mono tabular-nums font-semibold whitespace-nowrap shrink-0 ${
                activeInspectAxis.deltaFromThreshold >= 0 ? 'text-red-700' : 'text-teal-800'
              }`}
            >
              {activeInspectAxis.deltaFromThreshold >= 0
                ? `+${activeInspectAxis.deltaFromThreshold} pts over cap · ${activeInspectAxis.status}`
                : `${activeInspectAxis.deltaFromThreshold} pts below cap · Safe`}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
