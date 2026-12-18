import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  Download,
  Filter,
  Search,
  X,
} from 'lucide-react';
import { PATIENT_COHORT_ROSTER, type PatientCohortRecord } from '../data/analyticsData';
import type { AlertPreference, HospitalBranch } from '../lib/firebase';
import { downloadTextFile } from '../lib/deliverables';
import type { CohortTierFilter } from './RiskDistributionHistogram';

export type CohortSortColumn =
  | 'patientId'
  | 'admissionDate'
  | 'hospitalBranch'
  | 'predictedProb';

export type SortDirection = 'asc' | 'desc';

interface PatientRiskCohortFilterProps {
  selectedTier: CohortTierFilter;
  onSelectTier: (tier: CohortTierFilter) => void;
  selectedBranch: 'All Hospitals' | HospitalBranch;
  onSelectBranch: (branch: 'All Hospitals' | HospitalBranch) => void;
  onInspectPatient: (patient: PatientCohortRecord) => void;
  alertPreference?: AlertPreference;
}

const TIER_PROTOCOLS: Record<
  CohortTierFilter,
  { title: string; protocol: string; sla: string }
> = {
  All: {
    title: 'All Active Pre-Discharge Cohorts',
    protocol:
      'Showing combined T-24h discharge triage queue across High, Moderate, and Low cohorts.',
    sla: 'Daily 08:00 IST Ward Huddle',
  },
  High: {
    title: 'High Risk Cohort (p >= 55%)',
    protocol:
      'Reserve step-down buffer bed, assign transitional care nurse, 48h tele-call, and Day-3 home lab draw.',
    sla: '48h Post-Discharge SLA',
  },
  Moderate: {
    title: 'Moderate Risk Cohort (34% – 54.9%)',
    protocol:
      'Mandatory discharge pharmacist medication reconciliation and Day-5 priority OPD follow-up slot.',
    sla: 'Day-5 OPD Follow-Up SLA',
  },
  Low: {
    title: 'Low Risk Cohort (p < 34%)',
    protocol:
      'Standard clinical discharge summary and automated Day-7 WhatsApp symptom verification.',
    sla: 'Day-7 Automated Check',
  },
};

const SORT_LABELS: Record<CohortSortColumn, string> = {
  patientId: 'Patient ID',
  admissionDate: 'Admission Date',
  hospitalBranch: 'Hospital Branch',
  predictedProb: '30d Readmission Probability',
};

function formatDisplayDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return isoDate;
  const dateObj = new Date(Date.UTC(year, month - 1, day));
  return dateObj.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function PatientRiskCohortFilter({
  selectedTier,
  onSelectTier,
  selectedBranch,
  onSelectBranch,
  onInspectPatient,
  alertPreference,
}: PatientRiskCohortFilterProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortColumn, setSortColumn] = useState<CohortSortColumn>('predictedProb');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const countsByTier = useMemo(() => {
    const scoped =
      selectedBranch === 'All Hospitals'
        ? PATIENT_COHORT_ROSTER
        : PATIENT_COHORT_ROSTER.filter((p) => p.hospitalBranch === selectedBranch);
    return {
      All: scoped.length,
      High: scoped.filter((p) => p.riskTier === 'High').length,
      Moderate: scoped.filter((p) => p.riskTier === 'Moderate').length,
      Low: scoped.filter((p) => p.riskTier === 'Low').length,
    };
  }, [selectedBranch]);

  function handleSort(column: CohortSortColumn) {
    if (sortColumn === column) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortColumn(column);
      setSortDirection(
        column === 'predictedProb' || column === 'admissionDate' ? 'desc' : 'asc',
      );
    }
  }

  const filteredAndSortedPatients = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    const filtered = PATIENT_COHORT_ROSTER.filter((p) => {
      const matchesTier = selectedTier === 'All' || p.riskTier === selectedTier;
      const matchesBranch =
        selectedBranch === 'All Hospitals' || p.hospitalBranch === selectedBranch;

      if (!matchesTier || !matchesBranch) return false;
      if (!normalizedQuery) return true;

      return (
        p.patientId.toLowerCase().includes(normalizedQuery) ||
        p.encounterId.toLowerCase().includes(normalizedQuery) ||
        p.patientAlias.toLowerCase().includes(normalizedQuery) ||
        p.hospitalBranch.toLowerCase().includes(normalizedQuery) ||
        p.wardUnit.toLowerCase().includes(normalizedQuery) ||
        p.diagnosisText.toLowerCase().includes(normalizedQuery)
      );
    });

    const directionMultiplier = sortDirection === 'asc' ? 1 : -1;

    return [...filtered].sort((a, b) => {
      let comparison = 0;

      if (sortColumn === 'patientId') {
        comparison = a.patientId.localeCompare(b.patientId);
      } else if (sortColumn === 'admissionDate') {
        comparison = a.admissionDate.localeCompare(b.admissionDate);
      } else if (sortColumn === 'hospitalBranch') {
        comparison = a.hospitalBranch.localeCompare(b.hospitalBranch);
      } else {
        comparison = a.predictedProb - b.predictedProb;
      }

      if (comparison !== 0) {
        return comparison * directionMultiplier;
      }

      return b.predictedProb - a.predictedProb;
    });
  }, [selectedTier, selectedBranch, searchQuery, sortColumn, sortDirection]);

  const activeProtocol = TIER_PROTOCOLS[selectedTier];

  const tierTextColor = (tier: 'High' | 'Moderate' | 'Low') =>
    tier === 'High'
      ? 'text-red-700'
      : tier === 'Moderate'
        ? 'text-amber-700'
        : 'text-teal-800';

  function renderSortIcon(column: CohortSortColumn) {
    if (sortColumn !== column) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-teal-800" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-teal-800" />
    );
  }

  function ariaSortFor(column: CohortSortColumn): 'ascending' | 'descending' | 'none' {
    if (sortColumn !== column) return 'none';
    return sortDirection === 'asc' ? 'ascending' : 'descending';
  }

  function escapeCsvCell(raw: string | number): string {
    const str = String(raw);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function handleExportCsv() {
    if (filteredAndSortedPatients.length === 0) return;

    const headers = [
      'Patient ID',
      'Encounter ID',
      'Admission Date',
      'Patient',
      'Age',
      'Hospital Branch',
      'Ward Unit',
      'LOS (Days)',
      'Predicted 30d Readmission Prob (%)',
      'Risk Tier',
      'Alert Status',
      'Clinical Note',
      'Top SHAP Driver',
      'Days Since Last Admit',
      'OPD Visits (90d)',
      'Abnormal Labs (180d)',
      'Prior Creatinine (mg/dL)',
      'Recommended Nursing Intervention',
      'Assigned Owner',
    ];

    const rows = filteredAndSortedPatients.map((p) => {
      const isAlertTriggered =
        Boolean(alertPreference?.alertsEnabled) &&
        (alertPreference?.hospitalScope === 'All Hospitals' ||
          alertPreference?.hospitalScope === p.hospitalBranch) &&
        p.predictedProb >= (alertPreference?.highRiskThreshold ?? 1);

      const alertLabel = isAlertTriggered
        ? `${alertPreference?.dispatchChannel} Alert (>= ${Math.round(
            (alertPreference?.highRiskThreshold ?? 0.55) * 100,
          )}%)`
        : 'Standard Queue';

      return [
        p.patientId,
        p.encounterId,
        p.admissionDate,
        p.patientAlias,
        p.age,
        p.hospitalBranch,
        p.wardUnit,
        p.losDays.toFixed(1),
        (p.predictedProb * 100).toFixed(1),
        `${p.riskTier} Risk`,
        alertLabel,
        p.diagnosisText,
        p.topDriver,
        p.daysSinceLastAdmission,
        p.opdVisits90d,
        p.abnormalLabPanels180d,
        p.priorCreatinineMgDl.toFixed(2),
        p.recommendedIntervention,
        p.assignedOwner,
      ]
        .map(escapeCsvCell)
        .join(',');
    });

    const csvContent = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
    const branchSlug = selectedBranch.toLowerCase().replace(/\s+/g, '-');
    const tierSlug = selectedTier.toLowerCase();
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `sahyadri-patient-cohort-${branchSlug}-${tierSlug}-${dateStamp}.csv`;

    downloadTextFile(filename, csvContent, 'text/csv;charset=utf-8');
    setExportStatus(
      `Downloaded ${filteredAndSortedPatients.length} ${
        selectedTier === 'All' ? '' : `${selectedTier} Risk `
      }patient ${filteredAndSortedPatients.length === 1 ? 'record' : 'records'} (${filename}).`,
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Filter className="w-3.5 h-3.5" />
            <span>Patient Cohort Registry &amp; Discharge Triage</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Patient Cohort Data Table &amp; Targeted Intervention Queue
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Sort active T-24h admissions by Patient ID, admission date, Mumbai hospital branch, or predicted 30-day readmission probability.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={selectedBranch}
            onChange={(e) => {
              onSelectBranch(e.target.value as 'All Hospitals' | HospitalBranch);
              setExportStatus(null);
            }}
            aria-label="Filter cohort by hospital branch"
            className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            <option value="All Hospitals">All 4 Hospitals</option>
            <option value="Bandra West">Bandra West</option>
            <option value="Andheri East">Andheri East</option>
            <option value="Dadar Central">Dadar Central</option>
            <option value="Thane Hub">Thane Hub</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredAndSortedPatients.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Active Cohort SLA Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-2.5 border-b border-slate-200 text-xs">
        <div className="min-w-0">
          <span className="font-semibold text-slate-900">{activeProtocol.title}: </span>
          <span className="text-slate-600">{activeProtocol.protocol}</span>
        </div>
        <span className="font-mono text-slate-500 shrink-0">{activeProtocol.sla}</span>
      </div>

      {/* Dedicated Quick-Filter Toggle Bar directly above Cohort Table */}
      <div
        role="toolbar"
        aria-label="Quick-filter patients by risk category"
        className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 py-3 border-b border-slate-200 bg-slate-50/60 px-3 -mx-1 rounded-b-lg"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-600 mr-1 whitespace-nowrap">
            Quick Filter:
          </span>

          {(
            [
              {
                tier: 'All' as const,
                label: 'All Tiers',
                count: countsByTier.All,
                activeCls: 'bg-slate-900 text-white border-slate-900',
                idleCls: 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100',
              },
              {
                tier: 'High' as const,
                label: 'High Risk (>=55%)',
                count: countsByTier.High,
                activeCls: 'bg-red-700 text-white border-red-700',
                idleCls:
                  'bg-white text-red-800 border-slate-200 hover:border-red-300 hover:bg-red-50/60',
              },
              {
                tier: 'Moderate' as const,
                label: 'Moderate Risk (34–54%)',
                count: countsByTier.Moderate,
                activeCls: 'bg-amber-600 text-white border-amber-600',
                idleCls:
                  'bg-white text-amber-800 border-slate-200 hover:border-amber-300 hover:bg-amber-50/60',
              },
              {
                tier: 'Low' as const,
                label: 'Low Risk (<34%)',
                count: countsByTier.Low,
                activeCls: 'bg-teal-700 text-white border-teal-700',
                idleCls:
                  'bg-white text-teal-800 border-slate-200 hover:border-teal-300 hover:bg-teal-50/60',
              },
            ] as const
          ).map((item) => {
            const isSelected = selectedTier === item.tier;
            return (
              <button
                key={item.tier}
                type="button"
                aria-pressed={isSelected}
                onClick={() => {
                  const nextTier =
                    isSelected && item.tier !== 'All' ? 'All' : item.tier;
                  onSelectTier(nextTier);
                  setExportStatus(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                  isSelected ? item.activeCls : item.idleCls
                }`}
              >
                <span>{item.label}</span>
                <span
                  className={`font-mono tabular-nums text-[11px] ${
                    isSelected ? 'opacity-90' : 'text-slate-500'
                  }`}
                >
                  ({item.count})
                </span>
              </button>
            );
          })}

          {(selectedTier !== 'All' || searchQuery.trim().length > 0) && (
            <button
              type="button"
              onClick={() => {
                onSelectTier('All');
                setSearchQuery('');
                setExportStatus(null);
              }}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 whitespace-nowrap shrink-0"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search ID, name, ward, or dx..."
              aria-label="Search patient cohort table"
              className="w-full pl-8 pr-7 py-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
            {filteredAndSortedPatients.length} of {PATIENT_COHORT_ROSTER.length} rows ·{' '}
            {SORT_LABELS[sortColumn]} ({sortDirection.toUpperCase()})
          </div>
        </div>
      </div>

      {exportStatus && (
        <div className="py-2.5 border-b border-slate-100 text-xs text-teal-800 font-medium">
          {exportStatus}
        </div>
      )}

      {/* Detailed Sortable Patient Cohort Table */}
      <div className="overflow-x-auto pt-2">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2.5 pr-4 font-medium" aria-sort={ariaSortFor('patientId')}>
                <button
                  type="button"
                  onClick={() => handleSort('patientId')}
                  className={`inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ${
                    sortColumn === 'patientId' ? 'text-teal-800 font-semibold' : 'text-slate-600'
                  }`}
                >
                  <span>Patient ID &amp; Name</span>
                  {renderSortIcon('patientId')}
                </button>
              </th>
              <th className="py-2.5 pr-4 font-medium" aria-sort={ariaSortFor('admissionDate')}>
                <button
                  type="button"
                  onClick={() => handleSort('admissionDate')}
                  className={`inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ${
                    sortColumn === 'admissionDate'
                      ? 'text-teal-800 font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  <span>Admission Date</span>
                  {renderSortIcon('admissionDate')}
                </button>
              </th>
              <th className="py-2.5 pr-4 font-medium" aria-sort={ariaSortFor('hospitalBranch')}>
                <button
                  type="button"
                  onClick={() => handleSort('hospitalBranch')}
                  className={`inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ${
                    sortColumn === 'hospitalBranch'
                      ? 'text-teal-800 font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  <span>Hospital Branch</span>
                  {renderSortIcon('hospitalBranch')}
                </button>
              </th>
              <th className="py-2.5 pr-4 font-medium">Clinical Profile &amp; Top SHAP Driver</th>
              <th
                className="py-2.5 pr-4 font-medium text-right"
                aria-sort={ariaSortFor('predictedProb')}
              >
                <button
                  type="button"
                  onClick={() => handleSort('predictedProb')}
                  className={`inline-flex items-center justify-end gap-1.5 hover:text-slate-900 transition-colors whitespace-nowrap ${
                    sortColumn === 'predictedProb'
                      ? 'text-teal-800 font-semibold'
                      : 'text-slate-600'
                  }`}
                >
                  <span>30d Readmit Prob.</span>
                  {renderSortIcon('predictedProb')}
                </button>
              </th>
              <th className="py-2.5 pr-4 font-medium">Intervention &amp; Owner</th>
              <th className="py-2.5 text-right font-medium">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAndSortedPatients.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-xs text-slate-500">
                  No pre-discharge patients match the active tier, hospital, or search filter.
                </td>
              </tr>
            ) : (
              filteredAndSortedPatients.map((p) => {
                const probPct = (p.predictedProb * 100).toFixed(1);
                const isAlertTriggered =
                  Boolean(alertPreference?.alertsEnabled) &&
                  (alertPreference?.hospitalScope === 'All Hospitals' ||
                    alertPreference?.hospitalScope === p.hospitalBranch) &&
                  p.predictedProb >= (alertPreference?.highRiskThreshold ?? 1);

                return (
                  <tr key={p.patientId} className="hover:bg-slate-50/70 align-top">
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div className="font-mono tabular-nums text-xs font-semibold text-slate-900">
                        {p.patientId}
                      </div>
                      <div className="text-xs font-medium text-slate-800 mt-0.5">
                        {p.patientAlias}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        Enc {p.encounterId}
                      </div>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div className="font-mono tabular-nums text-xs font-medium text-slate-900">
                        {formatDisplayDate(p.admissionDate)}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                        LOS {p.losDays.toFixed(1)}d · Prior {p.daysSinceLastAdmission}d
                      </div>
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      <div className="text-xs font-medium text-slate-900">
                        {p.hospitalBranch}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">{p.wardUnit}</div>
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700 min-w-[230px] max-w-xs">
                      <div className="line-clamp-2">{p.diagnosisText}</div>
                      <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap gap-x-2">
                        <span>{p.topDriver}</span>
                        <span className="font-mono tabular-nums">
                          Cr {p.priorCreatinineMgDl.toFixed(2)} · Abn {p.abnormalLabPanels180d}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-right whitespace-nowrap">
                      <div
                        className={`font-mono tabular-nums text-sm font-semibold ${tierTextColor(
                          p.riskTier,
                        )}`}
                      >
                        {probPct}%
                      </div>
                      <div className="mt-1 flex items-center justify-end gap-1.5">
                        <svg
                          width="64"
                          height="6"
                          viewBox="0 0 64 6"
                          aria-hidden="true"
                          className="shrink-0"
                        >
                          <rect x="0" y="0" width="64" height="6" rx="2" fill="#f1f5f9" />
                          <rect
                            x="0"
                            y="0"
                            width={Math.max(4, Math.min(64, Math.round(p.predictedProb * 64)))}
                            height="6"
                            rx="2"
                            fill={
                              p.riskTier === 'High'
                                ? '#dc2626'
                                : p.riskTier === 'Moderate'
                                  ? '#d97706'
                                  : '#0f766e'
                            }
                          />
                        </svg>
                      </div>
                      <div className={`text-[11px] font-medium mt-0.5 ${tierTextColor(p.riskTier)}`}>
                        {p.riskTier} Risk
                      </div>
                      {isAlertTriggered && (
                        <div className="text-[11px] font-medium text-red-700 mt-0.5">
                          {alertPreference?.dispatchChannel} Alert (&ge;{' '}
                          {Math.round((alertPreference?.highRiskThreshold ?? 0.55) * 100)}%)
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-700 min-w-[220px] max-w-sm">
                      <div>{p.recommendedIntervention}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        Owner: {p.assignedOwner}
                      </div>
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onInspectPatient(p)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 border border-teal-700/30 rounded-md hover:bg-teal-50 transition-colors"
                      >
                        Load SHAP
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
