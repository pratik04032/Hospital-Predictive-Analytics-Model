import type {
  DoctorWorkloadRecord,
  HospitalCostBreakdown,
} from '../data/analyticsData';
import type { HospitalBranch } from './firebase';
import type {
  PatientPredictionResult,
  PatientSimulationInput,
} from './modelInference';

export interface AiCostSavingAction {
  action: string;
  hospitalBranch: string;
  estimatedMonthlySavingsLakhs: number;
  rationale: string;
}

export interface AiWorkloadShiftRecommendation {
  fromDoctor: string;
  toDoctor: string;
  hospitalBranch: string;
  casesToShift: number;
  reason: string;
}

export interface AiCostWorkloadAnalysisResponse {
  executiveSummary: string;
  topCostSavingActions: AiCostSavingAction[];
  workloadRebalancingPlan: AiWorkloadShiftRecommendation[];
  bottleneckRiskAlert: string;
}

export interface AiPatientBriefResponse {
  clinicalBrief: string;
  costExposureInr: number;
  interventionCostInr: number;
  estimatedNetSaveInr: number;
  physicianWorkloadNote: string;
  priorityActions: string[];
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message =
      typeof payload?.error === 'string' && payload.error.trim().length > 0
        ? payload.error
        : `Request failed with status ${response.status}.`;
    throw new Error(message);
  }
  return payload as T;
}

export function fetchAiCostWorkloadAnalysis(params: {
  branch: 'All Hospitals' | HospitalBranch;
  threshold: number;
  costBreakdown: HospitalCostBreakdown[];
  doctorRoster: DoctorWorkloadRecord[];
  customQuestion?: string;
}): Promise<AiCostWorkloadAnalysisResponse> {
  return postJson<AiCostWorkloadAnalysisResponse>(
    '/api/ai/cost-workload-analysis',
    params,
  );
}

export function fetchAiPatientBrief(params: {
  patient: PatientSimulationInput;
  prediction: PatientPredictionResult;
}): Promise<AiPatientBriefResponse> {
  return postJson<AiPatientBriefResponse>('/api/ai/patient-brief', params);
}
