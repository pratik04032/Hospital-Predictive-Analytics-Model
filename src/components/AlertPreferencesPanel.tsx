import { useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Bell, Mail, MessageSquare, Save, Send } from 'lucide-react';
import { PATIENT_COHORT_ROSTER } from '../data/analyticsData';
import {
  saveAlertPreference,
  type AlertDispatchChannel,
  type AlertPreference,
  type HospitalBranch,
} from '../lib/firebase';

const CHANNELS: AlertDispatchChannel[] = ['SMS', 'Email', 'SMS + Email'];
const SCOPE_OPTIONS: ('All Hospitals' | HospitalBranch)[] = [
  'All Hospitals',
  'Bandra West',
  'Andheri East',
  'Dadar Central',
  'Thane Hub',
];

const THRESHOLD_PRESETS: { label: string; value: number }[] = [
  { label: '34% Cost-Optimal', value: 0.34 },
  { label: '55% High-Risk', value: 0.55 },
  { label: '70% Critical', value: 0.7 },
];

interface AlertPreferencesPanelProps {
  user: User | null;
  preference: AlertPreference;
  onPreferenceChange: (next: AlertPreference) => void;
  onSaved: () => Promise<void>;
  onRequireSignIn: () => void;
}

export function AlertPreferencesPanel({
  user,
  preference,
  onPreferenceChange,
  onSaved,
  onRequireSignIn,
}: AlertPreferencesPanelProps) {
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [dispatchPreview, setDispatchPreview] = useState<string | null>(null);

  const matchingAlerts = useMemo(() => {
    return PATIENT_COHORT_ROSTER.filter((p) => {
      const inBranch =
        preference.hospitalScope === 'All Hospitals' ||
        p.hospitalBranch === preference.hospitalScope;
      return inBranch && p.predictedProb >= preference.highRiskThreshold;
    });
  }, [preference.hospitalScope, preference.highRiskThreshold]);

  const scopedCount = useMemo(() => {
    if (preference.hospitalScope === 'All Hospitals') return PATIENT_COHORT_ROSTER.length;
    return PATIENT_COHORT_ROSTER.filter((p) => p.hospitalBranch === preference.hospitalScope).length;
  }, [preference.hospitalScope]);

  const needsSms = preference.dispatchChannel === 'SMS' || preference.dispatchChannel === 'SMS + Email';
  const needsEmail =
    preference.dispatchChannel === 'Email' || preference.dispatchChannel === 'SMS + Email';

  function validateTargets(): string | null {
    if (!preference.alertsEnabled) return null;
    if (needsSms && preference.recipientPhone.trim().length < 8) {
      return 'Enter a valid clinician mobile number for SMS dispatch.';
    }
    if (needsEmail && !preference.recipientEmail.includes('@')) {
      return 'Enter a valid clinician email address for email dispatch.';
    }
    return null;
  }

  async function handleSave() {
    setSaveMessage(null);
    setValidationError(null);

    const targetError = validateTargets();
    if (targetError) {
      setValidationError(targetError);
      return;
    }

    if (!user) {
      onRequireSignIn();
      return;
    }

    setSaving(true);
    try {
      await saveAlertPreference(user.uid, {
        alertsEnabled: preference.alertsEnabled,
        highRiskThreshold: preference.highRiskThreshold,
        dispatchChannel: preference.dispatchChannel,
        recipientPhone: preference.recipientPhone,
        recipientEmail: preference.recipientEmail,
        hospitalScope: preference.hospitalScope,
      });
      await onSaved();
      setSaveMessage('Alert threshold and dispatch preferences saved.');
    } catch (err) {
      setValidationError(err instanceof Error ? err.message : 'Unable to save preferences.');
    } finally {
      setSaving(false);
    }
  }

  function handlePreviewDispatch() {
    setValidationError(null);
    setSaveMessage(null);

    if (!preference.alertsEnabled) {
      setValidationError('Enable high-risk alert dispatch first to preview a trigger.');
      return;
    }

    const targetError = validateTargets();
    if (targetError) {
      setValidationError(targetError);
      return;
    }

    const topPatient = matchingAlerts[0];
    if (!topPatient) {
      setDispatchPreview(
        `No active T-24h patients in ${preference.hospitalScope} exceed ${(
          preference.highRiskThreshold * 100
        ).toFixed(0)}%. Lower the threshold to preview an immediate alert.`,
      );
      return;
    }

    const destination =
      preference.dispatchChannel === 'SMS'
        ? `SMS to ${preference.recipientPhone}`
        : preference.dispatchChannel === 'Email'
          ? `Email to ${preference.recipientEmail}`
          : `SMS (${preference.recipientPhone}) & Email (${preference.recipientEmail})`;

    setDispatchPreview(
      `Ready for ${destination}: [${topPatient.hospitalBranch}] ${topPatient.patientAlias} (${topPatient.encounterId}) scored ${(
        topPatient.predictedProb * 100
      ).toFixed(1)}% >= ${(preference.highRiskThreshold * 100).toFixed(0)}% threshold · Driver: ${
        topPatient.topDriver
      } · Action: ${topPatient.recommendedIntervention}`,
    );
  }

  const thresholdPct = Math.round(preference.highRiskThreshold * 100);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-5">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-teal-800 mb-1">
            <Bell className="w-3.5 h-3.5" />
            <span>Clinical Escalation &amp; Notification Preferences</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-900">
            Custom High-Risk Threshold Alerts (Immediate SMS &amp; Email Dispatch)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure when ward teams receive immediate pre-discharge alerts as patient readmission scores cross your threshold.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <span
            className={`text-xs font-medium ${
              preference.alertsEnabled ? 'text-teal-800' : 'text-slate-500'
            }`}
          >
            {preference.alertsEnabled ? 'Immediate Alerts Active' : 'Alerts Paused'}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={preference.alertsEnabled}
            aria-label="Toggle immediate high-risk threshold alerts"
            onClick={() => {
              onPreferenceChange({
                ...preference,
                alertsEnabled: !preference.alertsEnabled,
              });
              setSaveMessage(null);
              setValidationError(null);
              setDispatchPreview(null);
            }}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700/30 ${
              preference.alertsEnabled ? 'bg-teal-700' : 'bg-slate-300'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                preference.alertsEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
        {/* Left: Threshold & Channel Controls */}
        <div className="lg:col-span-7 space-y-5">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <label
                htmlFor="alert-threshold-slider"
                className="text-xs font-medium text-slate-700"
              >
                Immediate Alert Trigger Threshold
              </label>
              <span className="font-mono tabular-nums text-sm font-semibold text-slate-900">
                p &ge; {thresholdPct}%
              </span>
            </div>
            <input
              id="alert-threshold-slider"
              type="range"
              min={30}
              max={90}
              step={1}
              disabled={!preference.alertsEnabled}
              value={thresholdPct}
              onChange={(e) => {
                onPreferenceChange({
                  ...preference,
                  highRiskThreshold: Number(e.target.value) / 100,
                });
                setSaveMessage(null);
                setDispatchPreview(null);
              }}
              className="w-full accent-teal-700 disabled:opacity-50"
            />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-lg">
                {THRESHOLD_PRESETS.map((preset) => {
                  const isActive = Math.round(preset.value * 100) === thresholdPct;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={!preference.alertsEnabled}
                      onClick={() => {
                        onPreferenceChange({
                          ...preference,
                          highRiskThreshold: preset.value,
                        });
                        setSaveMessage(null);
                        setDispatchPreview(null);
                      }}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        isActive
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-600">
                {matchingAlerts.length} of {scopedCount} active T-24h cases triggered
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-slate-700 mb-1.5">
                Dispatch Channel
              </span>
              <div
                className="flex gap-1 bg-slate-100 p-1 rounded-lg"
                role="group"
                aria-label="Select alert dispatch channel"
              >
                {CHANNELS.map((channel) => {
                  const active = preference.dispatchChannel === channel;
                  return (
                    <button
                      key={channel}
                      type="button"
                      disabled={!preference.alertsEnabled}
                      onClick={() => {
                        onPreferenceChange({ ...preference, dispatchChannel: channel });
                        setValidationError(null);
                        setSaveMessage(null);
                        setDispatchPreview(null);
                      }}
                      className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {channel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="alert-hospital-scope"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Hospital Routing Scope
              </label>
              <select
                id="alert-hospital-scope"
                disabled={!preference.alertsEnabled}
                value={preference.hospitalScope}
                onChange={(e) => {
                  onPreferenceChange({
                    ...preference,
                    hospitalScope: e.target.value as 'All Hospitals' | HospitalBranch,
                  });
                  setSaveMessage(null);
                  setDispatchPreview(null);
                }}
                className="w-full px-3 py-2 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 disabled:opacity-50"
              >
                {SCOPE_OPTIONS.map((scope) => (
                  <option key={scope} value={scope}>
                    {scope}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Right: Recipient Endpoints & Save / Test Dispatch */}
        <div className="lg:col-span-5 lg:border-l lg:border-slate-200 lg:pl-6 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div>
              <label
                htmlFor="alert-sms-number"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1"
              >
                <MessageSquare className="w-3.5 h-3.5 text-slate-500" />
                <span>Clinician SMS Mobile</span>
              </label>
              <input
                id="alert-sms-number"
                type="tel"
                disabled={!preference.alertsEnabled || !needsSms}
                value={preference.recipientPhone}
                onChange={(e) => {
                  onPreferenceChange({ ...preference, recipientPhone: e.target.value });
                  setValidationError(null);
                  setSaveMessage(null);
                }}
                placeholder="+91 98204 51190"
                className="w-full px-3 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-400"
              />
            </div>

            <div>
              <label
                htmlFor="alert-email-address"
                className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1"
              >
                <Mail className="w-3.5 h-3.5 text-slate-500" />
                <span>Clinician Alert Email</span>
              </label>
              <input
                id="alert-email-address"
                type="email"
                disabled={!preference.alertsEnabled || !needsEmail}
                value={preference.recipientEmail}
                onChange={(e) => {
                  onPreferenceChange({ ...preference, recipientEmail: e.target.value });
                  setValidationError(null);
                  setSaveMessage(null);
                }}
                placeholder="ward.triage@sahyadri.org"
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700 disabled:bg-slate-50 disabled:text-slate-400"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handlePreviewDispatch}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                Preview Alert Payload
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-teal-700 text-white rounded-lg hover:bg-teal-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : user ? 'Save Preferences' : 'Sign In to Save'}
              </button>
            </div>

            {validationError && <p className="text-xs text-red-700 font-medium">{validationError}</p>}
            {saveMessage && <p className="text-xs text-teal-800 font-medium">{saveMessage}</p>}
            {dispatchPreview && (
              <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                {dispatchPreview}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
