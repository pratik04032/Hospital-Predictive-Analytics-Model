import { useMemo, useState } from 'react';
import { ArrowRightLeft, Flame } from 'lucide-react';
import type { DoctorWorkloadRecord } from '../data/analyticsData';
import type { HospitalBranch } from '../lib/firebase';

interface DoctorWorkloadHeatmapProps {
  roster: DoctorWorkloadRecord[];
  selectedBranch: 'All Hospitals' | HospitalBranch;
  onSelectBranch: (branch: 'All Hospitals' | HospitalBranch) => void;
  onRebalanceDoctor: (doctorId: string, shiftCount?: number) => void;
}

type MatrixMode = 'units' | 'shifts';

const BRANCH_ORDER: HospitalBranch[] = [
  'Bandra West',
  'Andheri East',
  'Dadar Central',
  'Thane Hub',
];

interface HeatmapCellData {
  id: string;
  branch: HospitalBranch;
  rowLabel: string;
  ratioValue: number;
  safeCap: number;
  utilizationPct: number;
  subtitle: string;
  highRiskT24h: number;
  pendingSignoffs: number;
  doctorId?: string;
  doctorName?: string;
  isSummary?: boolean;
}

function getHeatmapCellStyle(ratio: number, utilizationPct: number, isHighlighted: boolean): string {
  const ring = isHighlighted ? 'ring-2 ring-teal-700 ring-offset-1' : '';
  if (utilizationPct >= 110 || ratio >= 23) {
    return `bg-red-100/90 border-red-300 text-red-950 ${ring}`;
  }
  if (utilizationPct >= 95 || ratio >= 20) {
    return `bg-amber-100/80 border-amber-300 text-amber-950 ${ring}`;
  }
  if (utilizationPct >= 78 || ratio >= 16) {
    return `bg-sky-50 border-sky-200 text-sky-950 ${ring}`;
  }
  return `bg-teal-50/90 border-teal-200 text-teal-950 ${ring}`;
}

function getHeatTierLabel(ratio: number, utilizationPct: number): string {
  if (utilizationPct >= 110 || ratio >= 23) return 'Critical Strain';
  if (utilizationPct >= 95 || ratio >= 20) return 'Elevated Load';
  if (utilizationPct >= 78 || ratio >= 16) return 'Moderate Load';
  return 'Optimal Margin';
}

const UNIT_ROWS = [
  { key: 'acute', label: 'Primary Acute / ICU Lead', indexInBranch: 0 },
  { key: 'stepdown', label: 'Sub-Specialty & Step-Down', indexInBranch: 1 },
  { key: 'ward', label: 'General Medical / Surge Ward', indexInBranch: 2 },
] as const;

const SHIFT_MULTIPLIERS = [
  { key: 'morning', label: 'Morning Rounds (07:30–13:00)', ratioMult: 0.92, highRiskShare: 0.45 },
  { key: 'afternoon', label: 'Afternoon Discharge Peak (13:00–17:30)', ratioMult: 1.06, highRiskShare: 0.55 },
  { key: 'evening', label: 'Evening Cross-Cover (17:30–22:00)', ratioMult: 1.18, highRiskShare: 0.3 },
  { key: 'night', label: 'Night Resident Coverage (22:00–07:30)', ratioMult: 1.24, highRiskShare: 0.2 },
] as const;

export function DoctorWorkloadHeatmap({
  roster,
  selectedBranch,
  onSelectBranch,
  onRebalanceDoctor,
}: DoctorWorkloadHeatmapProps) {
  const [matrixMode, setMatrixMode] = useState<MatrixMode>('units');
  const [selectedCellId, setSelectedCellId] = useState<string | null>(null);

  const doctorsByBranch = useMemo(() => {
    const map = new Map<HospitalBranch, DoctorWorkloadRecord[]>();
    for (const branch of BRANCH_ORDER) {
      map.set(
        branch,
        roster.filter((d) => d.hospitalBranch === branch),
      );
    }
    return map;
  }, [roster]);

  const matrixRows = useMemo(() => {
    if (matrixMode === 'units') {
      const rows: { rowKey: string; rowTitle: string; cells: HeatmapCellData[] }[] = UNIT_ROWS.map(
        (unit) => ({
          rowKey: unit.key,
          rowTitle: unit.label,
          cells: BRANCH_ORDER.map((branch) => {
            const docs = doctorsByBranch.get(branch) ?? [];
            const doc = docs[unit.indexInBranch];
            const ratioValue = doc ? doc.activeInpatients : 0;
            const safeCap = doc ? doc.maxSafeCaseload : 20;
            const utilizationPct = safeCap > 0 ? Math.round((ratioValue / safeCap) * 100) : 0;
            return {
              id: `${unit.key}-${branch}`,
              branch,
              rowLabel: unit.label,
              ratioValue,
              safeCap,
              utilizationPct,
              subtitle: doc ? `${doc.doctorName} · ${doc.specialty}` : 'Unassigned',
              highRiskT24h: doc ? doc.highRiskDischargesT24h : 0,
              pendingSignoffs: doc ? doc.pendingDischargeSummaries : 0,
              doctorId: doc?.id,
              doctorName: doc?.doctorName,
            };
          }),
        }),
      );

      rows.push({
        rowKey: 'facility-avg',
        rowTitle: 'Hospital Mean Ratio (All Units)',
        cells: BRANCH_ORDER.map((branch) => {
          const docs = doctorsByBranch.get(branch) ?? [];
          const count = Math.max(1, docs.length);
          const avgRatio = Number(
            (docs.reduce((s, d) => s + d.activeInpatients, 0) / count).toFixed(1),
          );
          const avgCap = Number(
            (docs.reduce((s, d) => s + d.maxSafeCaseload, 0) / count).toFixed(1),
          );
          const utilizationPct = avgCap > 0 ? Math.round((avgRatio / avgCap) * 100) : 0;
          return {
            id: `avg-${branch}`,
            branch,
            rowLabel: 'Hospital Mean Ratio',
            ratioValue: avgRatio,
            safeCap: Math.round(avgCap),
            utilizationPct,
            subtitle: `${docs.length} active units · Mean caseload`,
            highRiskT24h: docs.reduce((s, d) => s + d.highRiskDischargesT24h, 0),
            pendingSignoffs: docs.reduce((s, d) => s + d.pendingDischargeSummaries, 0),
            isSummary: true,
          };
        }),
      });

      return rows;
    }

    // Shift Window mode
    return SHIFT_MULTIPLIERS.map((shift) => ({
      rowKey: shift.key,
      rowTitle: shift.label,
      cells: BRANCH_ORDER.map((branch) => {
        const docs = doctorsByBranch.get(branch) ?? [];
        const count = Math.max(1, docs.length);
        const baseMean = docs.reduce((s, d) => s + d.activeInpatients, 0) / count;
        const baseCap = docs.reduce((s, d) => s + d.maxSafeCaseload, 0) / count;
        const ratioValue = Number((baseMean * shift.ratioMult).toFixed(1));
        const safeCap = Math.round(baseCap);
        const utilizationPct = safeCap > 0 ? Math.round((ratioValue / safeCap) * 100) : 0;
        const leadDoc = [...docs].sort(
          (a, b) => b.activeInpatients / b.maxSafeCaseload - a.activeInpatients / a.maxSafeCaseload,
        )[0];

        return {
          id: `${shift.key}-${branch}`,
          branch,
          rowLabel: shift.label,
          ratioValue,
          safeCap,
          utilizationPct,
          subtitle:
            shift.ratioMult > 1.1
              ? 'Pooled cross-cover · Higher ratio risk'
              : `Peak unit: ${leadDoc?.doctorName ?? 'Unit Lead'}`,
          highRiskT24h: Math.max(
            1,
            Math.round(docs.reduce((s, d) => s + d.highRiskDischargesT24h, 0) * shift.highRiskShare),
          ),
          pendingSignoffs: docs.reduce((s, d) => s + d.pendingDischargeSummaries, 0),
          doctorId: leadDoc?.id,
          doctorName: leadDoc?.doctorName,
        };
      }),
    }));
  }, [matrixMode, doctorsByBranch]);

  const allCells = useMemo(() => matrixRows.flatMap((r) => r.cells), [matrixRows]);

  const inspectedCell = useMemo(() => {
    if (selectedCellId) {
      const match = allCells.find((c) => c.id === selectedCellId);
      if (match) return match;
    }
    const scopedPool =
      selectedBranch === 'All Hospitals'
        ? allCells
        : allCells.filter((c) => c.branch === selectedBranch);
    return (
      [...scopedPool].sort((a, b) => b.utilizationPct - a.utilizationPct)[0] ?? null
    );
  }, [allCells, selectedCellId, selectedBranch]);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Flame className="w-3.5 h-3.5" />
            <span>Patient-to-Clinician Workload Heatmap Matrix</span>
          </div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Cross-Hospital Patient-to-Doctor Ratio Heatmap
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Compare live inpatient-to-clinician ratios across Bandra West, Andheri East, Dadar Central, and Thane Hub. Updates immediately as cases are signed off or shifted.
          </p>
        </div>

        <div
          className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg shrink-0"
          role="group"
          aria-label="Toggle heatmap matrix dimension"
        >
          <button
            type="button"
            onClick={() => {
              setMatrixMode('units');
              setSelectedCellId(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              matrixMode === 'units'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            By Clinical Unit
          </button>
          <button
            type="button"
            onClick={() => {
              setMatrixMode('shifts');
              setSelectedCellId(null);
            }}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              matrixMode === 'shifts'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            By 24h Shift Window
          </button>
        </div>
      </div>

      {/* Color Scale Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-b border-slate-100 text-[11px] text-slate-600">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-slate-700">Ratio Intensity:</span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-teal-50 border border-teal-200" aria-hidden="true" />
            <span>&le; 15:1 Optimal (&lt; 78%)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-sky-50 border border-sky-200" aria-hidden="true" />
            <span>16:1–19:1 Moderate (78–94%)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-amber-100 border border-amber-300" aria-hidden="true" />
            <span>20:1–22:1 Elevated (95–109%)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-xs bg-red-100 border border-red-300" aria-hidden="true" />
            <span>&ge; 23:1 Critical (&ge; 110%)</span>
          </span>
        </div>

        <span className="text-slate-500">
          Click any cell to inspect or rebalance · Safe benchmark: &le; 20:1
        </span>
      </div>

      {/* Heatmap Matrix Grid */}
      <div className="overflow-x-auto pt-4">
        <table className="w-full min-w-[720px] border-separate border-spacing-2 text-left text-xs">
          <thead>
            <tr>
              <th className="py-1.5 px-2 font-medium text-slate-500 w-52">
                {matrixMode === 'units' ? 'Care Unit / Tier' : 'Shift Window (IST)'}
              </th>
              {BRANCH_ORDER.map((branch) => {
                const isActiveBranch = selectedBranch === branch;
                return (
                  <th key={branch} className="py-1.5 px-1 text-center font-semibold">
                    <button
                      type="button"
                      onClick={() =>
                        onSelectBranch(selectedBranch === branch ? 'All Hospitals' : branch)
                      }
                      className={`w-full py-1 px-2 rounded-md transition-colors ${
                        isActiveBranch
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      {branch}
                    </button>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {matrixRows.map((row) => (
              <tr key={row.rowKey}>
                <td className="py-2 px-2 font-medium text-slate-800 align-middle">
                  {row.rowTitle}
                </td>
                {row.cells.map((cell) => {
                  const isBranchFocused =
                    selectedBranch === 'All Hospitals' || selectedBranch === cell.branch;
                  const isCellActive = inspectedCell?.id === cell.id;
                  const cellClasses = getHeatmapCellStyle(
                    cell.ratioValue,
                    cell.utilizationPct,
                    isCellActive,
                  );

                  return (
                    <td key={cell.id} className="p-0 align-top">
                      <button
                        type="button"
                        onClick={() => setSelectedCellId(cell.id)}
                        className={`w-full text-left border rounded-lg p-3 transition-all ${cellClasses} ${
                          isBranchFocused ? 'opacity-100' : 'opacity-45 hover:opacity-85'
                        }`}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-base font-bold font-mono tabular-nums">
                            {Number.isInteger(cell.ratioValue)
                              ? `${cell.ratioValue}:1`
                              : `${cell.ratioValue.toFixed(1)}:1`}
                          </span>
                          <span className="text-[11px] font-mono tabular-nums font-semibold">
                            {cell.utilizationPct}% cap
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] truncate opacity-90">
                          {cell.subtitle}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] font-mono tabular-nums opacity-75">
                          <span>{cell.highRiskT24h} high-risk T-24h</span>
                          <span>{getHeatTierLabel(cell.ratioValue, cell.utilizationPct)}</span>
                        </div>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Selected Cell Operational Inspector */}
      {inspectedCell && (
        <div className="mt-4 pt-3.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs bg-slate-50/70 rounded-lg px-4 py-3">
          <div className="space-y-0.5">
            <div className="font-semibold text-slate-900">
              {inspectedCell.branch} · {inspectedCell.rowLabel}
            </div>
            <div className="text-slate-600">
              Patient-to-clinician ratio{' '}
              <strong className="font-mono tabular-nums text-slate-900">
                {Number.isInteger(inspectedCell.ratioValue)
                  ? `${inspectedCell.ratioValue}:1`
                  : `${inspectedCell.ratioValue.toFixed(1)}:1`}
              </strong>{' '}
              (safe cap {inspectedCell.safeCap}:1 ·{' '}
              <span className="font-mono tabular-nums">{inspectedCell.utilizationPct}%</span> load) ·{' '}
              {inspectedCell.pendingSignoffs} pending T-24h sign-offs
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectBranch(inspectedCell.branch)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 whitespace-nowrap"
            >
              Scope {inspectedCell.branch}
            </button>
            {inspectedCell.doctorId && inspectedCell.utilizationPct >= 95 && (
              <button
                type="button"
                onClick={() => onRebalanceDoctor(inspectedCell.doctorId!, 2)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 whitespace-nowrap"
              >
                <ArrowRightLeft className="w-3.5 h-3.5" />
                Shift 2 Cases from {inspectedCell.doctorName}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
