# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. A `UserProfile` at `/users/{userId}` can only be read, created, or updated by the authenticated, email-verified user whose `request.auth.uid == userId`. Users cannot elevate their `role` beyond `'analyst'`.
2. A `RiskAssessment` at `/users/{userId}/riskAssessments/{assessmentId}` requires the parent `/users/{userId}` document to exist, `ownerId == userId == request.auth.uid`, valid enum values for `hospitalBranch` and `riskTier`, bounded probabilities (`0 <= predictedProb <= 1`), and `createdAt == request.time`.
3. A `CapacityPlan` at `/users/{userId}/capacityPlans/{planId}` requires parent existence, `ownerId == userId == request.auth.uid`, bounded `decisionThreshold` (`0.1 <= decisionThreshold <= 0.9`), non-negative integer/numeric capacities, and `createdAt == request.time`.
4. An `AuditNote` at `/users/{userId}/auditNotes/{noteId}` enforces terminal state locking once `status == 'Mitigated'` (no subsequent client mutations), immutable `ownerId` and `createdAt`, and `updatedAt == request.time` on updates.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. Unauthenticated read of `/users/u1`
2. Cross-user read of `/users/u2` while authenticated as `u1`
3. Unverified email write (`email_verified == false`) to `/users/u1`
4. Privilege escalation on create (`/users/u1` with `role: "admin"`)
5. Shadow field injection on `/users/u1` (`isAdmin: true`)
6. Oversized document ID (`> 128` chars or invalid characters) on `riskAssessments`
7. Spoofed `ownerId` (`ownerId: "u2"`) under `/users/u1/riskAssessments/r1`
8. Client-forged `createdAt` timestamp not equal to `request.time`
9. Invalid enum value for `hospitalBranch` (`"Pune Branch"`) on `riskAssessments`
10. Out-of-bounds `predictedProb: 1.45` on `riskAssessments`
11. Mutating an `AuditNote` whose existing `status` is `'Mitigated'`
12. Querying `list` on `/users/u2/riskAssessments` while signed in as `u1`
