/**
 * Phase 0/5 Dirty Dozen Security Assertion Spec Runner
 * Documents negative-path security tests corresponding to security_spec.md.
 */
export interface DirtyDozenCase {
  id: string;
  collection: string;
  operation: "create" | "update" | "delete" | "get" | "list";
  expectedResult: "PERMISSION_DENIED";
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: "01_unverified_admin_email_spoof",
    collection: "users",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { uid: "spoofUid", email: "mubaarqaan@gmail.com", email_verified: false, role: "admin" },
  },
  {
    id: "02_self_privilege_escalation",
    collection: "users",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { uid: "attackerUid", role: "admin", partnerStatus: "approved", kycVerified: true },
  },
  {
    id: "03_partner_self_approval",
    collection: "partner_profiles",
    operation: "update",
    expectedResult: "PERMISSION_DENIED",
    payload: { verificationStatus: "approved", isActive: true },
  },
  {
    id: "04_client_payment_forgery",
    collection: "payments",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { paymentId: "pay_fake", bookingId: "bk_1", status: "CAPTURED", amountInr: 199 },
  },
  {
    id: "05_kyc_document_theft",
    collection: "partner_profiles/partner_1/private",
    operation: "get",
    expectedResult: "PERMISSION_DENIED",
    payload: { readerUid: "other_user_uid" },
  },
  {
    id: "06_shadow_ghost_field_injection",
    collection: "booking_requests",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { requestId: "req_1", seekerUid: "u1", isSuperAdmin: true },
  },
  {
    id: "07_id_poisoning",
    collection: "bookings",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { bookingId: "bad/id with spaces".repeat(12) },
  },
  {
    id: "08_unfiltered_list_scraping",
    collection: "bookings",
    operation: "list",
    expectedResult: "PERMISSION_DENIED",
    payload: { query: "collection(db, 'bookings') without participant where clause" },
  },
  {
    id: "09_fake_review_uncompleted_booking",
    collection: "reviews",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { reviewId: "rev_1", bookingId: "pending_booking_id", rating: 5, status: "published" },
  },
  {
    id: "10_admin_log_tampering",
    collection: "admin_logs",
    operation: "delete",
    expectedResult: "PERMISSION_DENIED",
    payload: { logId: "log_1", callerRole: "admin" },
  },
  {
    id: "11_non_admin_category_mutation",
    collection: "activity_categories",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { categoryId: "fake_cat", name: "Unauthorized", callerRole: "seeker" },
  },
  {
    id: "12_women_only_pricing_bypass",
    collection: "bookings",
    operation: "create",
    expectedResult: "PERMISSION_DENIED",
    payload: { durationKey: "1h", seekerGender: "male", womenOnly: true, partnerPayoutInr: 999 },
  },
  {
    id: "13_participant_code_cross_read",
    collection: "hangout_sessions/bk_1/participant_codes",
    operation: "get",
    expectedResult: "PERMISSION_DENIED",
    payload: { readerUid: "admin_or_peer_uid", targetParticipantUid: "seeker_uid" },
  },
  {
    id: "14_single_party_blue_light_activation",
    collection: "hangout_sessions",
    operation: "update",
    expectedResult: "PERMISSION_DENIED",
    payload: { seekerVerified: true, partnerVerified: false, blueLightActive: true, status: "ACTIVE_BLUE_LIGHT" },
  },
  {
    id: "15_single_party_hangout_completion",
    collection: "hangout_sessions",
    operation: "update",
    expectedResult: "PERMISSION_DENIED",
    payload: { seekerConfirmedEnd: true, partnerConfirmedEnd: false, status: "COMPLETED" },
  },
  {
    id: "16_forged_blue_points_claim",
    collection: "users",
    operation: "update",
    expectedResult: "PERMISSION_DENIED",
    payload: { bluePoints: 9999, lastBluePointsSessionId: "bk_not_completed" },
  },
];
