import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

export type HospitalBranch = 'Bandra West' | 'Andheri East' | 'Dadar Central' | 'Thane Hub';

export interface SavedRiskAssessment {
  id: string;
  ownerId: string;
  patientAlias: string;
  hospitalBranch: HospitalBranch;
  diagnosisText: string;
  predictedProb: number;
  riskTier: 'High' | 'Elevated' | 'Low';
  recommendedAction: string;
  topDriver: string;
  daysSinceLastAdmission: number;
  opdVisits90d: number;
  abnormalLabRatio: number;
  netBillInr: number;
  createdAt?: Timestamp | null;
}

export interface SavedCapacityPlan {
  id: string;
  ownerId: string;
  planName: string;
  hospitalBranch: 'All Hospitals' | HospitalBranch;
  decisionThreshold: number;
  bufferBedsReserved: number;
  nurseFtesAllocated: number;
  dailyFollowupCalls: number;
  projectedNetSavingsInr: number;
  createdAt?: Timestamp | null;
}

export interface SavedAuditNote {
  id: string;
  ownerId: string;
  caseId: string;
  category: 'False Negative' | 'False Positive' | 'Fairness Drift' | 'Leakage Check';
  findingSummary: string;
  mitigationAction: string;
  status: 'Open' | 'Mitigated';
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export type AlertDispatchChannel = 'SMS' | 'Email' | 'SMS + Email';

export interface AlertPreference {
  alertsEnabled: boolean;
  highRiskThreshold: number;
  dispatchChannel: AlertDispatchChannel;
  recipientPhone: string;
  recipientEmail: string;
  hospitalScope: 'All Hospitals' | HospitalBranch;
  updatedAt?: Timestamp | null;
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email || 'Clinical Analyst').slice(0, 120);
  const email = (user.email || 'analyst@sahyadri.local').slice(0, 160);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        role: 'analyst',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listRiskAssessments(uid: string): Promise<SavedRiskAssessment[]> {
  const path = `users/${uid}/riskAssessments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'riskAssessments'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedRiskAssessment, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveRiskAssessment(
  uid: string,
  payload: Omit<SavedRiskAssessment, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const path = `users/${uid}/riskAssessments`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'riskAssessments'), {
      ownerId: uid,
      patientAlias: payload.patientAlias.trim().slice(0, 80) || 'Anonymous Encounter',
      hospitalBranch: payload.hospitalBranch,
      diagnosisText: payload.diagnosisText.trim().slice(0, 300) || 'General medical evaluation',
      predictedProb: Math.min(1, Math.max(0, Number(payload.predictedProb.toFixed(4)))),
      riskTier: payload.riskTier,
      recommendedAction: payload.recommendedAction.slice(0, 200),
      topDriver: payload.topDriver.slice(0, 120),
      daysSinceLastAdmission: Math.min(3650, Math.max(0, payload.daysSinceLastAdmission)),
      opdVisits90d: Math.min(200, Math.max(0, payload.opdVisits90d)),
      abnormalLabRatio: Math.min(1, Math.max(0, payload.abnormalLabRatio)),
      netBillInr: Math.min(10000000, Math.max(0, payload.netBillInr)),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeRiskAssessment(uid: string, assessmentId: string): Promise<void> {
  const path = `users/${uid}/riskAssessments/${assessmentId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'riskAssessments', assessmentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCapacityPlans(uid: string): Promise<SavedCapacityPlan[]> {
  const path = `users/${uid}/capacityPlans`;
  try {
    const q = query(
      collection(db, 'users', uid, 'capacityPlans'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedCapacityPlan, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCapacityPlan(
  uid: string,
  payload: Omit<SavedCapacityPlan, 'id' | 'ownerId' | 'createdAt'>,
): Promise<string> {
  const path = `users/${uid}/capacityPlans`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'capacityPlans'), {
      ownerId: uid,
      planName: payload.planName.trim().slice(0, 120) || 'Mumbai Network Plan',
      hospitalBranch: payload.hospitalBranch,
      decisionThreshold: Math.min(0.9, Math.max(0.1, Number(payload.decisionThreshold.toFixed(2)))),
      bufferBedsReserved: Math.min(1000, Math.max(0, Math.round(payload.bufferBedsReserved))),
      nurseFtesAllocated: Math.min(500, Math.max(0, Number(payload.nurseFtesAllocated.toFixed(1)))),
      dailyFollowupCalls: Math.min(10000, Math.max(0, Math.round(payload.dailyFollowupCalls))),
      projectedNetSavingsInr: Math.round(payload.projectedNetSavingsInr),
      createdAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeCapacityPlan(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/capacityPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'capacityPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listAuditNotes(uid: string): Promise<SavedAuditNote[]> {
  const path = `users/${uid}/auditNotes`;
  try {
    const q = query(
      collection(db, 'users', uid, 'auditNotes'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavedAuditNote, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAuditNote(
  uid: string,
  payload: Omit<SavedAuditNote, 'id' | 'ownerId' | 'status' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const path = `users/${uid}/auditNotes`;
  try {
    const ref = await addDoc(collection(db, 'users', uid, 'auditNotes'), {
      ownerId: uid,
      caseId: payload.caseId.trim().slice(0, 60),
      category: payload.category,
      findingSummary: payload.findingSummary.trim().slice(0, 600),
      mitigationAction: payload.mitigationAction.trim().slice(0, 400),
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markAuditNoteMitigated(
  uid: string,
  note: SavedAuditNote,
): Promise<void> {
  const path = `users/${uid}/auditNotes/${note.id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'auditNotes', note.id), {
      findingSummary: note.findingSummary.slice(0, 600),
      mitigationAction: note.mitigationAction.slice(0, 400),
      status: 'Mitigated',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeAuditNote(uid: string, noteId: string): Promise<void> {
  const path = `users/${uid}/auditNotes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'auditNotes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function getAlertPreference(uid: string): Promise<AlertPreference | null> {
  const path = `users/${uid}/alertPreferences/default`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'alertPreferences', 'default'));
    if (!snap.exists()) return null;
    const data = snap.data() as AlertPreference;
    return {
      alertsEnabled: Boolean(data.alertsEnabled),
      highRiskThreshold: Number(data.highRiskThreshold ?? 0.55),
      dispatchChannel: data.dispatchChannel ?? 'SMS + Email',
      recipientPhone: data.recipientPhone ?? '',
      recipientEmail: data.recipientEmail ?? '',
      hospitalScope: data.hospitalScope ?? 'All Hospitals',
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveAlertPreference(
  uid: string,
  payload: Omit<AlertPreference, 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}/alertPreferences/default`;
  const ref = doc(db, 'users', uid, 'alertPreferences', 'default');
  const sanitized = {
    alertsEnabled: Boolean(payload.alertsEnabled),
    highRiskThreshold: Math.min(0.9, Math.max(0.3, Number(payload.highRiskThreshold.toFixed(2)))),
    dispatchChannel: payload.dispatchChannel,
    recipientPhone: payload.recipientPhone.trim().slice(0, 24),
    recipientEmail: payload.recipientEmail.trim().slice(0, 160),
    hospitalScope: payload.hospitalScope,
  };
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        ...sanitized,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
