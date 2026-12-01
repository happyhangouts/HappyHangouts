# Happy Hangouts — Firestore Security Specification & Red Team Audit (Phase 2)

## 1. Data Invariants
1. **Identity & Role Integrity (`users`)**: `/users/{userId}` is accessible only by the owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`). Clients cannot register `'admin'`, set `kycVerified: true`, or approve their own `partnerStatus`.
2. **PII Isolation (`seeker_profiles`, `partner_profiles/{partnerId}/private/{docId}`)**: Government ID details, phone numbers, email addresses, emergency contacts, UPI IDs, and Firebase Storage KYC document paths live strictly in owner+admin collections (`users`, `seeker_profiles`, `partner_profiles/{id}/private/*`), never in public-browsable `partner_profiles` or `partners`.
3. **Partner Approval Gate (`partner_profiles`, `partners`)**: Partner applications must start with `verificationStatus == 'pending'` / `isActive == false` (or `kycStatus == 'pending'` / `active == false`). Only `isAdmin()` may transition a partner to `'approved'` / `'verified'` or `'suspended'`.
4. **Double-Booking & Slot Integrity (`partner_availability`)**: Partners can only create/manage their own slots; slots in `'BOOKED'` state cannot be altered directly by non-admin clients except through server/transactional workflows.
5. **Booking Workflow & Women-Only Integrity (`booking_requests`, `bookings`)**:
   - `booking_requests` starts strictly as `status == 'REQUESTED'` by verified `seekerUid == request.auth.uid`.
   - Non-admin clients cannot jump bookings/requests directly to `'CONFIRMED'` or `'REFUND_PENDING'`.
   - When `womenOnly == true`, `seekerGender == 'female'` and `womenOnlyConfirmed == true` are enforced.
   - Standard fixed pricing remains server/rule-validated (`30m: 99 -> 89/10`, `1h: 199 -> 179/20`, `2h: 449 -> 404/45`).
6. **Payment Integrity (`payments`)**: Payments are readable only by transaction participants (`seekerUid`, `partnerUid`) and `isAdmin()`. Client SDKs are completely forbidden from creating, modifying, or deleting `/payments/*` records (`isAdmin()` only).
7. **Review Verification (`reviews`)**: Only the verified Seeker on an existing `'COMPLETED'` (or `'completed'`) booking may create one review (`1..5` rating, `status == 'published'`).
8. **Immutable Audit Trail (`admin_logs`)**: Only `isAdmin()` may read or append `admin_logs` (`adminUid == request.auth.uid`). Updates and deletes are unconditionally denied (`if false`).
9. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` timestamps must match `request.time`. All document IDs are hardened via `isValidId()`. Every entity enforces strict key allowlists (`hasAll` + `hasOnly`) and bounded array/string sizes.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unverified Admin Email Spoof**: Signed-in user with admin email but `email_verified == false` attempts read/write -> Denied by `email_verified == true`.
2. **Self-Privilege Escalation on Signup**: Client creates `/users/{uid}` with `role: "admin"` or `partnerStatus: "approved"` -> Denied.
3. **Self-Approval of Partner Profile**: Partner attempts `updateDoc` on `/partner_profiles/{id}` changing `verificationStatus: "approved"` -> Denied (`verificationStatus` is Admin-only).
4. **Payment Confirmation Forgery**: Seeker tries creating `/payments/{id}` with `status: "CAPTURED"` or setting `bookings/{id}.status = "CONFIRMED"` -> Denied.
5. **KYC Document Theft**: Authenticated third party queries `/partner_profiles/{partnerId}/private/{docId}` or `/seeker_profiles/{victimUid}` -> Denied.
6. **Shadow Ghost Field Injection**: Client passes `isSuperAdmin: true` in `/booking_requests/{id}` or `/reviews/{id}` -> Denied by `keys().hasOnly(...)`.
7. **ID Poisoning**: Document path contains `/`, spaces, or >128 chars -> Denied by `isValidId()`.
8. **Unfiltered Scraping (`allow list`)**: Non-admin executes `getDocs(collection(db, "bookings"))` or `getDocs(collection(db, "notifications"))` without owner `where()` constraint -> Denied by `resource.data` checks.
9. **Fake Review Without Completed Booking**: User submits `/reviews/{id}` referencing a `pending` booking or another user's booking -> Denied by `get(/bookings/...)` relational gate.
10. **Audit Log Tampering**: Even an Admin attempts `updateDoc` or `deleteDoc` on `/admin_logs/{logId}` -> Denied (`allow update, delete: if false;`).
11. **Non-Admin Category / Broadcast Abuse**: Regular user tries creating `/activity_categories/{id}` or `/notifications/{id}` -> Denied (`isAdmin()` only).
12. **Women-Only & Pricing Bypass**: Male seeker submits `womenOnly: true` or client passes `partnerPayoutInr: 999` -> Denied.
13. **Personal Meeting Code Isolation (`participant_codes`)**: Even Admins and booking peers are strictly denied `get`/`list` access to another participant's `/hangout_sessions/{id}/participant_codes/{uid}` document.
14. **Two-Way Blue Light & Mutual End Integrity (`hangout_sessions`, `safety_alerts`)**: Neither participant can activate `blueLightActive: true` without both legs verified + server HMAC `activationProof`, nor mark `COMPLETED` without both `seekerConfirmedEnd` and `partnerConfirmedEnd`, nor forge `bluePoints`. Emergency `safety_alerts` are participant-created and Admin-managed.
