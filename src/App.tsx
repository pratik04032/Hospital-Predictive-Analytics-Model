import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  ensureUserProfile,
  getAlertPreference,
  listAuditNotes,
  listCapacityPlans,
  listRiskAssessments,
  logOut,
  signInWithGoogle,
  type AlertPreference,
  type HospitalBranch,
  type SavedAuditNote,
  type SavedCapacityPlan,
  type SavedRiskAssessment,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewSection } from './components/OverviewSection';
import { DataAuditSection } from './components/DataAuditSection';
import { ModelsExplainabilitySection } from './components/ModelsExplainabilitySection';
import { OperationsFairnessSection } from './components/OperationsFairnessSection';
import { CostWorkloadSection } from './components/CostWorkloadSection';
import { DeliverablesSection } from './components/DeliverablesSection';

type ActiveView = 'overview' | 'audit' | 'models' | 'operations' | 'workload' | 'deliverables';

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'audit', label: 'Data Audit' },
  { id: 'models', label: 'Models & XAI' },
  { id: 'operations', label: 'Operations' },
  { id: 'workload', label: 'Cost & Workload' },
  { id: 'deliverables', label: 'Deliverables' },
];

const DEFAULT_ALERT_PREFERENCE: AlertPreference = {
  alertsEnabled: true,
  highRiskThreshold: 0.55,
  dispatchChannel: 'SMS + Email',
  recipientPhone: '+91 98204 51190',
  recipientEmail: 'ward.triage@sahyadri.org',
  hospitalScope: 'All Hospitals',
};

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('overview');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [savedAssessments, setSavedAssessments] = useState<SavedRiskAssessment[]>([]);
  const [capacityPlans, setCapacityPlans] = useState<SavedCapacityPlan[]>([]);
  const [auditNotes, setAuditNotes] = useState<SavedAuditNote[]>([]);
  const [alertPreference, setAlertPreference] = useState<AlertPreference>(DEFAULT_ALERT_PREFERENCE);
  const [selectedBranch, setSelectedBranch] = useState<'All Hospitals' | HospitalBranch>(
    'All Hospitals',
  );

  const loadAssessments = useCallback(async (uid: string) => {
    const rows = await listRiskAssessments(uid);
    setSavedAssessments(rows);
  }, []);

  const loadCapacityPlans = useCallback(async (uid: string) => {
    const rows = await listCapacityPlans(uid);
    setCapacityPlans(rows);
  }, []);

  const loadAuditNotes = useCallback(async (uid: string) => {
    const rows = await listAuditNotes(uid);
    setAuditNotes(rows);
  }, []);

  const loadAlertPreference = useCallback(async (uid: string, email?: string | null) => {
    const saved = await getAlertPreference(uid);
    if (saved) {
      setAlertPreference(saved);
    } else {
      setAlertPreference({
        ...DEFAULT_ALERT_PREFERENCE,
        recipientEmail: email || DEFAULT_ALERT_PREFERENCE.recipientEmail,
      });
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          setAuthError(null);
          await ensureUserProfile(firebaseUser);
          await Promise.all([
            loadAssessments(firebaseUser.uid),
            loadCapacityPlans(firebaseUser.uid),
            loadAuditNotes(firebaseUser.uid),
            loadAlertPreference(firebaseUser.uid, firebaseUser.email),
          ]);
        } catch (err) {
          setAuthError(
            err instanceof Error ? err.message : 'Unable to load saved clinical records.',
          );
        }
      } else {
        setSavedAssessments([]);
        setCapacityPlans([]);
        setAuditNotes([]);
        setAlertPreference(DEFAULT_ALERT_PREFERENCE);
      }
    });
    return unsubscribe;
  }, [loadAssessments, loadCapacityPlans, loadAuditNotes, loadAlertPreference]);

  async function handleAuthAction() {
    setAuthError(null);
    try {
      if (user) {
        await logOut();
      } else {
        await signInWithGoogle();
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    }
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
            <a
              href="#overview"
              onClick={(e) => {
                e.preventDefault();
                setActiveView('overview');
              }}
              className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 font-display"
            >
              Sahyadri ReadmitIQ
            </a>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              {NAV_ITEMS.map((item) => {
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveView(item.id)}
                    className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                      isActive
                        ? 'text-slate-900 border-teal-700'
                        : 'border-transparent hover:text-slate-900'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center shrink-0">
              <button
                type="button"
                onClick={handleAuthAction}
                disabled={!authReady}
                className="px-4 py-2 text-xs font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
              >
                {user ? 'Sign Out' : 'Sign In'}
              </button>
            </div>
          </div>

          <div className="md:hidden border-t border-slate-100 px-4 py-2 flex items-center gap-4 overflow-x-auto">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`text-xs font-medium whitespace-nowrap shrink-0 pb-0.5 border-b-2 ${
                  activeView === item.id
                    ? 'text-teal-800 border-teal-700'
                    : 'text-slate-600 border-transparent'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>

        <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-8">
          {authError && (
            <div className="mb-6 bg-white border border-red-200 rounded-xl px-4 py-3 text-xs text-red-700 flex items-center justify-between">
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="text-slate-500 hover:text-slate-900 ml-4"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeView === 'overview' && (
            <OverviewSection
              user={user}
              savedAssessments={savedAssessments}
              alertPreference={alertPreference}
              onAlertPreferenceChange={setAlertPreference}
              onAlertPreferenceSaved={async () => {
                if (user) await loadAlertPreference(user.uid, user.email);
              }}
              onAssessmentsChanged={async () => {
                if (user) await loadAssessments(user.uid);
              }}
              onRequireSignIn={handleAuthAction}
              selectedBranch={selectedBranch}
              onSelectBranch={setSelectedBranch}
              onOpenOperations={() => setActiveView('operations')}
            />
          )}

          {activeView === 'audit' && <DataAuditSection />}

          {activeView === 'models' && (
            <ModelsExplainabilitySection
              user={user}
              auditNotes={auditNotes}
              onAuditNotesChanged={async () => {
                if (user) await loadAuditNotes(user.uid);
              }}
              onRequireSignIn={handleAuthAction}
            />
          )}

          {activeView === 'operations' && (
            <OperationsFairnessSection
              user={user}
              capacityPlans={capacityPlans}
              onCapacityPlansChanged={async () => {
                if (user) await loadCapacityPlans(user.uid);
              }}
              onRequireSignIn={handleAuthAction}
              selectedBranch={selectedBranch}
              onSelectBranch={setSelectedBranch}
            />
          )}

          {activeView === 'workload' && (
            <CostWorkloadSection
              selectedBranch={selectedBranch}
              onSelectBranch={setSelectedBranch}
            />
          )}

          {activeView === 'deliverables' && (
            <DeliverablesSection
              selectedBranch={selectedBranch}
              userEmail={user?.email ?? null}
            />
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
            <span>Sahyadri Diagnostics &amp; Hospital Network · Bandra West · Andheri East · Dadar Central · Thane Hub</span>
            <span>{user ? `Signed in as ${user.email}` : 'Guest Session · Sign in to sync workspace records'}</span>
          </div>
        </footer>
      </div>
    </ErrorBoundary>
  );
}
