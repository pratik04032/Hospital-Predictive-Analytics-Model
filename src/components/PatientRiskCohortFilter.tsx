import { useMemo, useState } from 'react';
import { ArrowUpRight, Download, Filter } from 'lucide-react';
import { PATIENT_COHORT_ROSTER, type PatientCohortRecord } from '../data/analyticsData';
import type { AlertPreference, HospitalBranch } from '../lib/firebase';
import { downloadTextFile } from '../lib/deliverables';
import type { CohortTierFilter } from './RiskDistributionHistogram';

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
    protocol: 'Showing combined T-24h discharge triage queue across High, Moderate, and Low cohorts.',
    sla: 'Daily 08:00 IST Ward Huddle',
  },
  High: {
    title: 'High Risk Cohort (p >= 55%)',
    protocol: 'Reserve step-down buffer bed, assign transitional care nurse, 48h tele-call, and Day-3 home lab draw.',
    sla: '48h Post-Discharge SLA',
  },
  Moderate: {
    title: 'Moderate Risk Cohort (34% – 54.9%)',
    protocol: 'Mandatory discharge pharmacist medication reconciliation and Day-5 priority OPD follow-up slot.',
    sla: 'Day-5 OPD Follow-Up SLA',
  },
  Low: {
    title: 'Low Risk Cohort (p < 34%)',
    protocol: 'Standard clinical discharge summary and automated Day-7 WhatsApp symptom verification.',
    sla: 'Day-7 Automated Check',
  },
};

export function PatientRiskCohortFilter({
  selectedTier,
  onSelectTier,
  selectedBranch,
  onSelectBranch,
  onInspectPatient,
  alertPreference,
}: PatientRiskCohortFilterProps) {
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

  const filteredPatients = useMemo(() => {
    return PATIENT_COHORT_ROSTER.filter((p) => {
      const matchesTier = selectedTier === 'All' || p.riskTier === selectedTier;
      const matchesBranch =
        selectedBranch === 'All Hospitals' || p.hospitalBranch === selectedBranch;
      return matchesTier && matchesBranch;
    });
  }, [selectedTier, selectedBranch]);

  const activeProtocol = TIER_PROTOCOLS[selectedTier];

  const tierTextColor = (tier: 'High' | 'Moderate' | 'Low') =>
    tier === 'High'
      ? 'text-red-700'
      : tier === 'Moderate'
        ? 'text-amber-700'
        : 'text-teal-800';

  function escapeCsvCell(raw: string | number): string {
    const str = String(raw);
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  function handleExportCsv() {
    if (filteredPatients.length === 0) return;

    const headers = [
      'Encounter ID',
      'Patient',
      'Age',
      'Hospital Branch',
      'Risk Score (%)',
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

    const rows = filteredPatients.map((p) => {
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
        p.encounterId,
        p.patientAlias,
        p.age,
        p.hospitalBranch,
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
    const filename = `sahyadri-nursing-handover-${branchSlug}-${tierSlug}-${dateStamp}.csv`;

    downloadTextFile(filename, csvContent, 'text/csv;charset=utf-8');
    setExportStatus(
      `Downloaded ${filteredPatients.length} ${
        selectedTier === 'All' ? '' : `${selectedTier} Risk `
      }patient ${filteredPatients.length === 1 ? 'record' : 'records'} (${filename}).`,
    );
  }

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Filter className="w-3.5 h-3.5" />
            <span>Patient Risk Tier Segmentation</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Targeted Clinical Intervention Queue by Risk Cohort
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Segment T-24h pre-discharge patients into High, Moderate, and Low risk cohorts; selection syncs with the risk histogram and saved cases.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Risk Tier Filter Segmented Control */}
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg" role="group" aria-label="Filter patients by risk tier">
            {(
              [
                ['All', `All (${countsByTier.All})`],
                ['High', `Emergency · High (${countsByTier.High})`],
                ['Moderate', `Urgent · Moderate (${countsByTier.Moderate})`],
                ['Low', `Routine · Low (${countsByTier.Low})`],
              ] as const
            ).map(([tier, label]) => (
              <button
                key={tier}
                type="button"
                onClick={() => {
                  onSelectTier(tier);
                  setExportStatus(null);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  selectedTier === tier
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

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
            disabled={filteredPatients.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Active Cohort Intervention Banner (clean hairline separation, no thick left border) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3.5 border-b border-slate-200 text-xs">
        <div>
          <span className="font-semibold text-slate-900">{activeProtocol.title}: </span>
          <span className="text-slate-600">{activeProtocol.protocol}</span>
        </div>
        <span className="font-mono text-slate-600 shrink-0">{activeProtocol.sla}</span>
      </div>

      {exportStatus && (
        <div className="py-2.5 border-b border-slate-100 text-xs text-teal-800 font-medium">
          {exportStatus}
        </div>
      )}

      {/* Filtered Cohort Table */}
      <div className="overflow-x-auto pt-2">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2.5 pr-4 font-medium">Encounter · Patient</th>
              <th className="py-2.5 pr-4 font-medium">Hospital</th>
              <th className="py-2.5 pr-4 font-medium">Clinical Note</th>
              <th className="py-2.5 pr-4 font-medium text-right">Risk Score</th>
              <th className="py-2.5 pr-4 font-medium">Targeted Intervention &amp; Owner</th>
              <th className="py-2.5 text-right font-medium">Inspect</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredPatients.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-6 text-center text-xs text-slate-500">
                  No pre-discharge patients match this risk tier and hospital combination.
                </td>
              </tr>
            ) : (
              filteredPatients.map((p) => (
                <tr key={p.encounterId} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4">
                    <div className="font-medium text-slate-900">{p.patientAlias}</div>
                    <div className="text-[11px] font-mono text-slate-500">{p.encounterId}</div>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-700 whitespace-nowrap">
                    {p.hospitalBranch}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-600 max-w-xs">
                    <div className="truncate">{p.diagnosisText}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">{p.topDriver}</div>
                  </td>
                  <td className="py-3 pr-4 text-right whitespace-nowrap">
                    <div className={`font-mono tabular-nums font-semibold ${tierTextColor(p.riskTier)}`}>
                      {(p.predictedProb * 100).toFixed(1)}%
                    </div>
                    <div className={`text-[11px] font-medium ${tierTextColor(p.riskTier)}`}>
                      {p.riskTier} Risk
                    </div>
                    {alertPreference?.alertsEnabled &&
                      (alertPreference.hospitalScope === 'All Hospitals' ||
                        alertPreference.hospitalScope === p.hospitalBranch) &&
                      p.predictedProb >= alertPreference.highRiskThreshold && (
                        <div className="text-[11px] font-medium text-red-700 mt-0.5">
                          {alertPreference.dispatchChannel} Alert (&ge;{' '}
                          {Math.round(alertPreference.highRiskThreshold * 100)}%)
                        </div>
                      )}
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-700 max-w-sm">
                    <div>{p.recommendedIntervention}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">Owner: {p.assignedOwner}</div>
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
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
