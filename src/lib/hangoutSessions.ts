import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { UserProfile } from "../contexts/AuthContext";
import { logAdminAction } from "./adminLogs";
import { BookingRecord } from "./bookings";
import { BookingRequestRecord } from "./marketplace";
import { PartnerProfileRecord } from "./partners";
import {
  createServerPaymentOrder,
  verifyAndConfirmBookingPayment,
} from "./payments";
import {
  DurationKey,
  OperationType,
  auth,
  clampString,
  db,
  handleFirestoreError,
  normalizeDocId,
} from "./firebase";
import { safeFetchJson } from "./http";
import { buildNotificationDoc } from "./notifications";

export type HangoutSessionStatus =
  | "AWAITING_CODES"
  | "PARTIAL_VERIFICATION"
  | "ACTIVE_BLUE_LIGHT"
  | "END_REQUESTED"
  | "DISPUTED"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED";

export type HangoutAuditEventType =
  | "SESSION_INITIALIZED"
  | "CODE_CLAIMED"
  | "LEG_VERIFIED"
  | "BLUE_LIGHT_ACTIVATED"
  | "LOCATION_TOGGLED"
  | "END_REQUESTED"
  | "END_CONFIRMED"
  | "HANGOUT_COMPLETED"
  | "SOS_TRIGGERED"
  | "DISPUTE_OPENED"
  | "ADMIN_RESOLVED"
  | "SESSION_CANCELLED"
  | "SESSION_EXPIRED";

export interface HangoutSessionRecord {
  bookingId: string;
  seekerUid: string;
  partnerUid: string;
  partnerId: string;
  seekerName: string;
  partnerName: string;
  activityTitle: string;
  venue: string;
  scheduledWindowLabel: string;
  durationKey: DurationKey;
  codeEpoch: string;
  expiresAtMs: number;
  seekerVerified: boolean;
  partnerVerified: boolean;
  seekerVerifiedAtMs?: number;
  partnerVerifiedAtMs?: number;
  seekerVerifiedProof?: string;
  partnerVerifiedProof?: string;
  blueLightActive: boolean;
  activationProof?: string;
  startedAtMs?: number;
  endedAtMs?: number;
  status: HangoutSessionStatus;
  seekerConfirmedEnd: boolean;
  partnerConfirmedEnd: boolean;
  endRequestedBy?: "seeker" | "partner";
  seekerEndProof?: string;
  partnerEndProof?: string;
  seekerLocationShared: boolean;
  partnerLocationShared: boolean;
  seekerLat?: number;
  seekerLng?: number;
  seekerLocUpdatedAtMs?: number;
  partnerLat?: number;
  partnerLng?: number;
  partnerLocUpdatedAtMs?: number;
  sosStatus: "NONE" | "ACTIVE" | "RESOLVED";
  sosAlertsCount: number;
  disputeReason?: string;
  disputeRaisedBy?: "seeker" | "partner";
  adminResolutionNote?: string;
  bluePointsAwarded: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ParticipantMeetingCodeRecord {
  bookingId: string;
  participantUid: string;
  role: "seeker" | "partner";
  code: string;
  codeEpoch: string;
  expiresAtMs: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HangoutAuditEventRecord {
  eventId: string;
  bookingId: string;
  actorUid: string;
  actorRole: "seeker" | "partner" | "admin" | "system";
  actorName: string;
  eventType: HangoutAuditEventType;
  summary: string;
  createdAt?: Timestamp;
}

export interface SafetyAlertRecord {
  alertId: string;
  bookingId: string;
  seekerUid: string;
  partnerUid: string;
  reporterUid: string;
  reporterName: string;
  reporterRole: "seeker" | "partner";
  alertType: "SOS" | "DISPUTE";
  status: "OPEN" | "ACKNOWLEDGED" | "RESOLVED";
  venue: string;
  details: string;
  lat?: number;
  lng?: number;
  reporterPhone?: string;
  reporterEmail?: string;
  emergencyContact?: string;
  city?: "Gurugram" | "Delhi";
  guardianCount?: number;
  adminNotes?: string;
  resolvedByEmail?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type GuardianDispatchZone = "SAME_HUB" | "SAME_CITY" | "NCR_BACKUP";
export type GuardianDispatchStatus = "ACTIVE" | "RESPONDING" | "RESOLVED";

export interface GuardianDispatchRecord {
  dispatchId: string;
  alertId: string;
  bookingId: string;
  reporterUid: string;
  reporterName: string;
  reporterRole: "seeker" | "partner";
  reporterPhone?: string;
  reporterEmail?: string;
  emergencyContact?: string;
  guardianUid: string;
  guardianName: string;
  city: "Gurugram" | "Delhi";
  venue: string;
  distanceZone: GuardianDispatchZone;
  details: string;
  lat?: number;
  lng?: number;
  status: GuardianDispatchStatus;
  guardianNote?: string;
  respondedAtMs?: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function isBookingEligibleForMeeting(status?: string): boolean {
  return (
    status === "CONFIRMED" ||
    status === "accepted" ||
    status === "checked_in"
  );
}

export function isBookingCancelledOrClosed(status?: string): boolean {
  return (
    status === "CANCELLED" ||
    status === "cancelled" ||
    status === "REFUND_PENDING" ||
    status === "EXPIRED" ||
    status === "expired" ||
    status === "declined" ||
    status === "PARTNER_DECLINED"
  );
}

export function getBluePointsForDuration(durationKey: DurationKey): number {
  if (durationKey === "30m") return 50;
  if (durationKey === "2h") return 200;
  if (durationKey === "3h") return 300;
  return 100;
}

export function computeMeetingExpiryMs(booking: BookingRecord): number {
  const durationBufferMs =
    booking.durationKey === "3h"
      ? 15 * 60 * 60 * 1000
      : booking.durationKey === "2h"
      ? 14 * 60 * 60 * 1000
      : 12 * 60 * 60 * 1000;

  const dateMatch = booking.dayLabel.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (dateMatch) {
    const [, y, m, d] = dateMatch;
    const hourMatch = booking.startHour.match(/(\d{1,2}):(\d{2})/);
    const hh = hourMatch ? hourMatch[1].padStart(2, "0") : "18";
    const mm = hourMatch ? hourMatch[2] : "00";
    const parsed = new Date(`${y}-${m}-${d}T${hh}:${mm}:00+05:30`).getTime();
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed + durationBufferMs;
    }
  }

  return Date.now() + 24 * 60 * 60 * 1000;
}

function generateRandomCodeEpoch(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

const CURATED_DEMO_SALT = "hh_curated_demo_key_v1";
const CURATED_CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

async function sha256HexClient(message: string): Promise<string> {
  const encoded = new TextEncoder().encode(message);
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = await crypto.subtle.digest("SHA-256", encoded);
    return Array.from(new Uint8Array(digest), (b) =>
      b.toString(16).padStart(2, "0")
    ).join("");
  }
  let acc = 2166136261;
  for (let i = 0; i < encoded.length; i += 1) {
    acc ^= encoded[i];
    acc = Math.imul(acc, 16777619);
  }
  return (acc >>> 0).toString(16).padStart(16, "0");
}

async function deriveCuratedDemoCode(
  bookingId: string,
  participantUid: string,
  role: "seeker" | "partner",
  codeEpoch: string
): Promise<string> {
  const encoded = new TextEncoder().encode(
    `${CURATED_DEMO_SALT}|${bookingId}|${participantUid}|${role}|${codeEpoch}`
  );
  if (typeof crypto !== "undefined" && crypto.subtle) {
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoded));
    let code = "";
    for (let i = 0; i < 6; i += 1) {
      code += CURATED_CODE_ALPHABET[digest[i] % CURATED_CODE_ALPHABET.length];
    }
    return code;
  }
  let seed = 0x811c9dc5;
  for (let i = 0; i < encoded.length; i += 1) {
    seed ^= encoded[i];
    seed = Math.imul(seed, 0x01000193);
  }
  let code = "";
  for (let i = 0; i < 6; i += 1) {
    seed ^= i + 17;
    seed = Math.imul(seed, 0x01000193);
    code += CURATED_CODE_ALPHABET[(seed >>> 0) % CURATED_CODE_ALPHABET.length];
  }
  return code;
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in with your verified account.");
  }
  const token = await user.getIdToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

function makeAuditEventPayload(input: {
  bookingId: string;
  actorUid: string;
  actorRole: "seeker" | "partner" | "admin" | "system";
  actorName: string;
  eventType: HangoutAuditEventType;
  summary: string;
}) {
  const eventId = normalizeDocId(
    `evt_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  return {
    eventId,
    payload: {
      eventId,
      bookingId: normalizeDocId(input.bookingId),
      actorUid: normalizeDocId(input.actorUid),
      actorRole: input.actorRole,
      actorName: clampString(input.actorName || "Member", 100),
      eventType: input.eventType,
      summary: clampString(input.summary, 240),
      createdAt: serverTimestamp(),
    },
  };
}

export function subscribeHangoutSession(
  bookingId: string,
  onData: (session: HangoutSessionRecord | null) => void
) {
  const ref = doc(db, "hangout_sessions", normalizeDocId(bookingId));
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as HangoutSessionRecord) : null);
    },
    (err) =>
      handleFirestoreError(
        err,
        OperationType.GET,
        `hangout_sessions/${bookingId}`
      )
  );
}

export function subscribeMyHangoutSessions(
  uid: string,
  role: "seeker" | "partner",
  onData: (sessions: HangoutSessionRecord[]) => void
) {
  const field = role === "seeker" ? "seekerUid" : "partnerUid";
  const q = query(collection(db, "hangout_sessions"), where(field, "==", uid));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as HangoutSessionRecord)
        .sort(
          (a, b) =>
            (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) -
            (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "hangout_sessions")
  );
}

export function subscribeAllHangoutSessionsForAdmin(
  onData: (sessions: HangoutSessionRecord[]) => void
) {
  return onSnapshot(
    collection(db, "hangout_sessions"),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as HangoutSessionRecord)
        .sort(
          (a, b) =>
            (b.updatedAt?.toMillis?.() || b.createdAt?.toMillis?.() || 0) -
            (a.updatedAt?.toMillis?.() || a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "hangout_sessions")
  );
}

export function subscribeMyParticipantCode(
  bookingId: string,
  participantUid: string,
  onData: (codeDoc: ParticipantMeetingCodeRecord | null) => void
) {
  const ref = doc(
    db,
    "hangout_sessions",
    normalizeDocId(bookingId),
    "participant_codes",
    normalizeDocId(participantUid)
  );
  return onSnapshot(
    ref,
    (snap) => {
      onData(snap.exists() ? (snap.data() as ParticipantMeetingCodeRecord) : null);
    },
    (err) =>
      handleFirestoreError(
        err,
        OperationType.GET,
        `hangout_sessions/${bookingId}/participant_codes/${participantUid}`
      )
  );
}

export function subscribeHangoutAuditEvents(
  bookingId: string,
  onData: (events: HangoutAuditEventRecord[]) => void
) {
  const q = collection(
    db,
    "hangout_sessions",
    normalizeDocId(bookingId),
    "audit_events"
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as HangoutAuditEventRecord)
        .sort(
          (a, b) =>
            (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0)
        );
      onData(rows);
    },
    (err) =>
      handleFirestoreError(
        err,
        OperationType.LIST,
        `hangout_sessions/${bookingId}/audit_events`
      )
  );
}

export function subscribeMySafetyAlerts(
  uid: string,
  onData: (alerts: SafetyAlertRecord[]) => void
) {
  const q = query(
    collection(db, "safety_alerts"),
    where("reporterUid", "==", uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as SafetyAlertRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "safety_alerts")
  );
}

export function subscribeAllSafetyAlertsForAdmin(
  onData: (alerts: SafetyAlertRecord[]) => void
) {
  return onSnapshot(
    collection(db, "safety_alerts"),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as SafetyAlertRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "safety_alerts")
  );
}

/**
 * Live SOS alerts dispatched to an approved nearby Blue Light Guardian.
 */
export function subscribeGuardianSosDispatches(
  guardianUid: string,
  onData: (dispatches: GuardianDispatchRecord[]) => void
) {
  const cleanUid = normalizeDocId(guardianUid);
  const q = query(
    collection(db, "guardian_dispatches"),
    where("guardianUid", "==", cleanUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const priority: Record<GuardianDispatchStatus, number> = {
        ACTIVE: 0,
        RESPONDING: 1,
        RESOLVED: 2,
      };
      const items = snap.docs
        .map((d) => d.data() as GuardianDispatchRecord)
        .sort((a, b) => {
          const pDiff = (priority[a.status] ?? 9) - (priority[b.status] ?? 9);
          if (pDiff !== 0) return pDiff;
          return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "guardian_dispatches")
  );
}

/**
 * Live status of Blue Light Guardians alerted for a reporter's active hangout booking.
 */
export function subscribeMyReporterGuardianDispatches(
  bookingId: string,
  reporterUid: string,
  onData: (dispatches: GuardianDispatchRecord[]) => void
) {
  const cleanBookingId = normalizeDocId(bookingId);
  const cleanUid = normalizeDocId(reporterUid);
  const q = query(
    collection(db, "guardian_dispatches"),
    where("bookingId", "==", cleanBookingId),
    where("reporterUid", "==", cleanUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const priority: Record<GuardianDispatchStatus, number> = {
        RESPONDING: 0,
        ACTIVE: 1,
        RESOLVED: 2,
      };
      const items = snap.docs
        .map((d) => d.data() as GuardianDispatchRecord)
        .sort((a, b) => {
          const pDiff = (priority[a.status] ?? 9) - (priority[b.status] ?? 9);
          if (pDiff !== 0) return pDiff;
          return (b.respondedAtMs || 0) - (a.respondedAtMs || 0);
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "guardian_dispatches")
  );
}

/**
 * Allows a nearby Blue Light Guardian to confirm they are responding ("On My Way") or resolve.
 */
export async function respondToGuardianSosDispatch(input: {
  dispatch: GuardianDispatchRecord;
  status: "RESPONDING" | "RESOLVED";
  note?: string;
}): Promise<void> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");
  const dispatchId = normalizeDocId(input.dispatch.dispatchId);
  const cleanNote = input.note ? clampString(input.note.trim(), 240) : "";

  const updatePayload: Record<string, unknown> = {
    status: input.status,
    respondedAtMs: input.dispatch.respondedAtMs || Date.now(),
    updatedAt: serverTimestamp(),
  };
  if (cleanNote) {
    updatePayload.guardianNote = cleanNote;
  }

  try {
    await updateDoc(doc(db, "guardian_dispatches", dispatchId), updatePayload);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `guardian_dispatches/${dispatchId}`
    );
  }
}

/**
 * Allows the SOS reporter to mark their nearby Guardian alerts safe / resolved.
 */
export async function markGuardianSosResolvedByReporter(
  dispatches: GuardianDispatchRecord[]
): Promise<void> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");
  const active = dispatches.filter(
    (d) =>
      d.reporterUid === callerUid &&
      (d.status === "ACTIVE" || d.status === "RESPONDING")
  );
  await Promise.all(
    active.map(async (d) => {
      try {
        await updateDoc(doc(db, "guardian_dispatches", d.dispatchId), {
          status: "RESOLVED",
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(
          err,
          OperationType.UPDATE,
          `guardian_dispatches/${d.dispatchId}`
        );
      }
    })
  );
}

/**
 * Ensures a canonical `hangout_sessions/{bookingId}` document exists for an eligible confirmed booking.
 */
export async function ensureHangoutSessionForBooking(
  booking: BookingRecord,
  actorName: string
): Promise<HangoutSessionRecord | null> {
  if (!isBookingEligibleForMeeting(booking.status)) return null;
  if (booking.seekerUid === booking.partnerUid) return null;

  const bookingId = normalizeDocId(booking.bookingId);
  const sessionRef = doc(db, "hangout_sessions", bookingId);
  const existing = await getDoc(sessionRef);
  if (existing.exists()) {
    return existing.data() as HangoutSessionRecord;
  }

  const codeEpoch = generateRandomCodeEpoch();
  const expiresAtMs = computeMeetingExpiryMs(booking);
  const safeSeekerName =
    clampString(booking.seekerName || "Verified Seeker", 100);
  const safePartnerName =
    clampString(booking.partnerName || "Verified Partner", 100);
  const safeTitle = clampString(
    booking.experienceTitle.length >= 3
      ? booking.experienceTitle
      : `${booking.experienceTitle} Hangout`,
    140
  );
  const safeVenue = clampString(
    booking.venue.length >= 3 ? booking.venue : "Delhi NCR Hub",
    160
  );
  const safeWindow = clampString(
    booking.slotLabel || `${booking.dayLabel} ${booking.startHour}`,
    80
  );

  const sessionPayload: Record<string, unknown> = {
    bookingId,
    seekerUid: normalizeDocId(booking.seekerUid),
    partnerUid: normalizeDocId(booking.partnerUid),
    partnerId: normalizeDocId(booking.partnerId),
    seekerName: safeSeekerName.length >= 2 ? safeSeekerName : "Verified Seeker",
    partnerName:
      safePartnerName.length >= 2 ? safePartnerName : "Verified Partner",
    activityTitle: safeTitle,
    venue: safeVenue,
    scheduledWindowLabel: safeWindow.length >= 3 ? safeWindow : "Scheduled Slot",
    durationKey: booking.durationKey,
    codeEpoch,
    expiresAtMs,
    seekerVerified: false,
    partnerVerified: false,
    blueLightActive: false,
    status: "AWAITING_CODES" as HangoutSessionStatus,
    seekerConfirmedEnd: false,
    partnerConfirmedEnd: false,
    seekerLocationShared: false,
    partnerLocationShared: false,
    sosStatus: "NONE",
    sosAlertsCount: 0,
    bluePointsAwarded: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const callerUid = auth.currentUser?.uid || booking.seekerUid;
  const callerRole: "seeker" | "partner" =
    callerUid === booking.partnerUid ? "partner" : "seeker";

  const { eventId, payload: evtPayload } = makeAuditEventPayload({
    bookingId,
    actorUid: callerUid,
    actorRole: callerRole,
    actorName,
    eventType: "SESSION_INITIALIZED",
    summary: `Unique meeting session initialized for ${safeTitle} at ${safeVenue}.`,
  });

  try {
    await runTransaction(db, async (tx) => {
      const checkSnap = await tx.get(sessionRef);
      if (checkSnap.exists()) return;
      tx.set(sessionRef, sessionPayload);
      tx.set(
        doc(db, "hangout_sessions", bookingId, "audit_events", eventId),
        evtPayload
      );
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `hangout_sessions/${bookingId}`
    );
  }

  const finalSnap = await getDoc(sessionRef);
  return finalSnap.exists()
    ? (finalSnap.data() as HangoutSessionRecord)
    : null;
}

/**
 * Fetches caller's own secure 6-char backend meeting code and caches it in their owner-only subcollection.
 */
export async function claimMyMeetingCode(input: {
  session: HangoutSessionRecord;
  currentUid: string;
  bookingStatus: string;
  existingCodeDoc: ParticipantMeetingCodeRecord | null;
}): Promise<ParticipantMeetingCodeRecord> {
  const { session, currentUid, bookingStatus, existingCodeDoc } = input;
  const headers = await getBearerHeaders();
  const res = await safeFetchJson<{
    role?: "seeker" | "partner";
    code?: string;
    codeEpoch?: string;
    expiresAtMs?: number;
    error?: string;
  }>("/api/hangout-sessions/claim-code", {
    method: "POST",
    headers,
    body: JSON.stringify({
      bookingId: session.bookingId,
      seekerUid: session.seekerUid,
      partnerUid: session.partnerUid,
      codeEpoch: session.codeEpoch,
      expiresAtMs: session.expiresAtMs,
      bookingStatus,
    }),
  });

  let role: "seeker" | "partner" =
    currentUid === session.partnerUid ? "partner" : "seeker";
  let code = res.data?.code || "";
  let codeEpoch = res.data?.codeEpoch || session.codeEpoch;
  let expiresAtMs = res.data?.expiresAtMs || session.expiresAtMs;

  if (!res.ok || !res.data?.code) {
    const canFallback =
      !res.isJson && session.partnerUid.startsWith("platform_partner_");
    if (!canFallback) {
      throw new Error(res.errorMessage || "Could not load your meeting code.");
    }
    code = await deriveCuratedDemoCode(
      session.bookingId,
      currentUid,
      role,
      session.codeEpoch
    );
  } else if (res.data.role) {
    role = res.data.role;
  }

  const codeRef = doc(
    db,
    "hangout_sessions",
    session.bookingId,
    "participant_codes",
    normalizeDocId(currentUid)
  );

  const needsSave =
    !existingCodeDoc ||
    existingCodeDoc.code !== code ||
    existingCodeDoc.codeEpoch !== codeEpoch;

  if (needsSave) {
    try {
      if (existingCodeDoc) {
        await updateDoc(codeRef, {
          code,
          codeEpoch,
          expiresAtMs,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(codeRef, {
          bookingId: session.bookingId,
          participantUid: normalizeDocId(currentUid),
          role,
          code,
          codeEpoch,
          expiresAtMs,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `hangout_sessions/${session.bookingId}/participant_codes/${currentUid}`
      );
    }
  }

  return {
    bookingId: session.bookingId,
    participantUid: currentUid,
    role,
    code,
    codeEpoch,
    expiresAtMs,
  };
}

/**
 * Verifies peer's 6-char meeting code via server endpoint, persists caller's verified leg in Firestore,
 * and activates Blue Light ONLY when both Seeker & Partner have verified each other.
 */
export async function verifyPeerMeetingCode(input: {
  session: HangoutSessionRecord;
  booking: BookingRecord;
  enteredCode: string;
  actorName: string;
}): Promise<{
  bothVerified: boolean;
  blueLightActive: boolean;
  startedAtMs?: number;
  bluePointsAwarded: number;
}> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");

  const sessionRef = doc(db, "hangout_sessions", input.session.bookingId);
  const freshPreSnap = await getDoc(sessionRef);
  const latest = freshPreSnap.exists()
    ? (freshPreSnap.data() as HangoutSessionRecord)
    : input.session;

  if (
    latest.status === "CANCELLED" ||
    latest.status === "EXPIRED" ||
    latest.status === "COMPLETED"
  ) {
    throw new Error(`This session is already ${latest.status.toLowerCase()}.`);
  }

  const headers = await getBearerHeaders();
  const res = await safeFetchJson<{
    verified?: boolean;
    seekerVerified?: boolean;
    partnerVerified?: boolean;
    seekerVerifiedProof?: string;
    partnerVerifiedProof?: string;
    bothVerified?: boolean;
    blueLightActive?: boolean;
    startedAtMs?: number;
    activationProof?: string;
    bluePointsAwarded?: number;
    attemptsRemaining?: number;
    lockedUntilMs?: number;
    error?: string;
  }>("/api/hangout-sessions/verify-peer-code", {
    method: "POST",
    headers,
    body: JSON.stringify({
      bookingId: latest.bookingId,
      seekerUid: latest.seekerUid,
      partnerUid: latest.partnerUid,
      codeEpoch: latest.codeEpoch,
      expiresAtMs: latest.expiresAtMs,
      bookingStatus: input.booking.status,
      enteredCode: input.enteredCode,
      durationKey: latest.durationKey,
      currentSeekerVerifiedProof: latest.seekerVerifiedProof,
      currentPartnerVerifiedProof: latest.partnerVerifiedProof,
      currentStartedAtMs: latest.startedAtMs,
    }),
  });

  let result = res.data;
  if (!res.ok || !result) {
    const canFallback =
      !res.isJson && latest.partnerUid.startsWith("platform_partner_");
    if (!canFallback) {
      const err = new Error(res.errorMessage || "Code verification failed.") as Error & {
        attemptsRemaining?: number;
        lockedUntilMs?: number;
      };
      err.attemptsRemaining = res.data?.attemptsRemaining;
      err.lockedUntilMs = res.data?.lockedUntilMs;
      throw err;
    }

    const callerRoleFallback: "seeker" | "partner" =
      callerUid === latest.seekerUid ? "seeker" : "partner";
    const peerRoleFallback: "seeker" | "partner" =
      callerRoleFallback === "seeker" ? "partner" : "seeker";
    const peerUidFallback =
      callerRoleFallback === "seeker" ? latest.partnerUid : latest.seekerUid;
    const cleanedInput = input.enteredCode
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, "");
    const expectedPeerCode = await deriveCuratedDemoCode(
      latest.bookingId,
      peerUidFallback,
      peerRoleFallback,
      latest.codeEpoch
    );
    if (cleanedInput !== expectedPeerCode) {
      throw new Error(
        `Incorrect meeting code. Ask your ${
          peerRoleFallback === "partner" ? "Hangout Partner" : "Hangout Seeker"
        } to read their 6-character code again.`
      );
    }

    const finalSeekerVerified =
      callerRoleFallback === "partner" ? true : latest.seekerVerified;
    const finalPartnerVerified =
      callerRoleFallback === "seeker" ? true : latest.partnerVerified;
    const bothVerified = finalSeekerVerified && finalPartnerVerified;
    const startedAtMs = bothVerified
      ? latest.startedAtMs || Date.now()
      : undefined;

    result = {
      verified: true,
      seekerVerified: finalSeekerVerified,
      partnerVerified: finalPartnerVerified,
      seekerVerifiedProof: finalSeekerVerified
        ? await sha256HexClient(`${latest.bookingId}|seekerLeg|${latest.codeEpoch}`)
        : undefined,
      partnerVerifiedProof: finalPartnerVerified
        ? await sha256HexClient(`${latest.bookingId}|partnerLeg|${latest.codeEpoch}`)
        : undefined,
      bothVerified,
      blueLightActive: bothVerified,
      startedAtMs,
      activationProof:
        bothVerified && startedAtMs
          ? await sha256HexClient(
              `${latest.bookingId}|ACTIVE_BLUE_LIGHT|${startedAtMs}|${latest.codeEpoch}`
            )
          : undefined,
      bluePointsAwarded: bothVerified
        ? getBluePointsForDuration(latest.durationKey)
        : 0,
    };
  }

  const callerRole: "seeker" | "partner" =
    callerUid === latest.seekerUid ? "seeker" : "partner";
  const nowMs = Date.now();

  try {
    await runTransaction(db, async (tx) => {
      const sSnap = await tx.get(sessionRef);
      if (!sSnap.exists()) throw new Error("Hangout session not found.");
      const sData = sSnap.data() as HangoutSessionRecord;

      const bkRef = doc(db, "bookings", latest.bookingId);
      const bkSnap = await tx.get(bkRef);

      const updateFields: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (callerRole === "seeker") {
        // Seeker entered Partner's code -> Partner's identity/code leg verified
        updateFields.partnerVerified = true;
        updateFields.partnerVerifiedAtMs = sData.partnerVerifiedAtMs || nowMs;
        updateFields.partnerVerifiedProof = result.partnerVerifiedProof;
      } else {
        // Partner entered Seeker's code -> Seeker's identity/code leg verified
        updateFields.seekerVerified = true;
        updateFields.seekerVerifiedAtMs = sData.seekerVerifiedAtMs || nowMs;
        updateFields.seekerVerifiedProof = result.seekerVerifiedProof;
      }

      const finalSeekerVerified =
        callerRole === "partner" ? true : sData.seekerVerified;
      const finalPartnerVerified =
        callerRole === "seeker" ? true : sData.partnerVerified;
      const finalBothVerified = finalSeekerVerified && finalPartnerVerified;

      if (finalBothVerified) {
        updateFields.blueLightActive = true;
        updateFields.status = "ACTIVE_BLUE_LIGHT";
        updateFields.startedAtMs =
          sData.startedAtMs || result.startedAtMs || nowMs;
        if (result.activationProof) {
          updateFields.activationProof = result.activationProof;
        }
        updateFields.bluePointsAwarded =
          result.bluePointsAwarded ||
          getBluePointsForDuration(latest.durationKey);
      } else {
        updateFields.blueLightActive = false;
        updateFields.status = "PARTIAL_VERIFICATION";
      }

      tx.update(sessionRef, updateFields);

      if (finalBothVerified && bkSnap.exists()) {
        const bkStatus = bkSnap.data()?.status;
        if (bkStatus === "CONFIRMED" || bkStatus === "accepted") {
          tx.update(bkRef, {
            status: "checked_in",
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (finalBothVerified) {
        const { eventId, payload: evtPayload } = makeAuditEventPayload({
          bookingId: latest.bookingId,
          actorUid: callerUid,
          actorRole: callerRole,
          actorName: input.actorName,
          eventType: "BLUE_LIGHT_ACTIVATED",
          summary: `Both codes verified in person. Happy Hangouts Blue Light is now active!`,
        });
        tx.set(
          doc(
            db,
            "hangout_sessions",
            latest.bookingId,
            "audit_events",
            eventId
          ),
          evtPayload
        );

        const seekerNotif = buildNotificationDoc({
          recipientUid: latest.seekerUid,
          recipientRole: "seeker",
          type: "BLUE_LIGHT_STARTED",
          title: "Blue Light Active · Your Hangout Started!",
          body: `Both meeting codes verified for ${latest.activityTitle} with ${latest.partnerName}. Enjoy your Happy Hangout!`,
          relatedBookingId: latest.bookingId,
        });
        const partnerNotif = buildNotificationDoc({
          recipientUid: latest.partnerUid,
          recipientRole: "partner",
          type: "BLUE_LIGHT_STARTED",
          title: "Blue Light Active · Your Hangout Started!",
          body: `Both meeting codes verified for ${latest.activityTitle} with ${latest.seekerName}. Have a great session!`,
          relatedBookingId: latest.bookingId,
        });
        tx.set(
          doc(db, "notifications", seekerNotif.notificationId),
          seekerNotif.payload
        );
        tx.set(
          doc(db, "notifications", partnerNotif.notificationId),
          partnerNotif.payload
        );
      } else {
        const { eventId, payload: evtPayload } = makeAuditEventPayload({
          bookingId: latest.bookingId,
          actorUid: callerUid,
          actorRole: callerRole,
          actorName: input.actorName,
          eventType: "LEG_VERIFIED",
          summary: `${input.actorName} verified peer meeting code (1/2 confirmed). Waiting for partner/seeker confirmation.`,
        });
        tx.set(
          doc(
            db,
            "hangout_sessions",
            latest.bookingId,
            "audit_events",
            eventId
          ),
          evtPayload
        );

        const peerUid =
          callerRole === "seeker" ? latest.partnerUid : latest.seekerUid;
        const peerRole: "seeker" | "partner" =
          callerRole === "seeker" ? "partner" : "seeker";
        const peerNotif = buildNotificationDoc({
          recipientUid: peerUid,
          recipientRole: peerRole,
          type: "MEETING_VERIFIED",
          title: `${input.actorName} Entered Your Meeting Code`,
          body: `Enter ${input.actorName}'s 6-character code on your screen to light up the Blue Light and start the hangout.`,
          relatedBookingId: latest.bookingId,
        });
        tx.set(
          doc(db, "notifications", peerNotif.notificationId),
          peerNotif.payload
        );
      }
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `hangout_sessions/${latest.bookingId}`
    );
  }

  return {
    bothVerified: Boolean(result.bothVerified),
    blueLightActive: Boolean(result.blueLightActive),
    startedAtMs: result.startedAtMs,
    bluePointsAwarded: result.bluePointsAwarded || 0,
  };
}

/**
 * Updates live consented location sharing for ONLY the caller's leg.
 */
export async function toggleHangoutLocationSharing(input: {
  session: HangoutSessionRecord;
  actorName: string;
  enabled: boolean;
  coords?: { lat: number; lng: number } | null;
}): Promise<void> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");
  const role: "seeker" | "partner" =
    callerUid === input.session.seekerUid ? "seeker" : "partner";

  const updateFields: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (role === "seeker") {
    updateFields.seekerLocationShared = input.enabled;
    if (input.enabled && input.coords) {
      updateFields.seekerLat = Number(input.coords.lat.toFixed(6));
      updateFields.seekerLng = Number(input.coords.lng.toFixed(6));
      updateFields.seekerLocUpdatedAtMs = Date.now();
    }
  } else {
    updateFields.partnerLocationShared = input.enabled;
    if (input.enabled && input.coords) {
      updateFields.partnerLat = Number(input.coords.lat.toFixed(6));
      updateFields.partnerLng = Number(input.coords.lng.toFixed(6));
      updateFields.partnerLocUpdatedAtMs = Date.now();
    }
  }

  const { eventId, payload: evtPayload } = makeAuditEventPayload({
    bookingId: input.session.bookingId,
    actorUid: callerUid,
    actorRole: role,
    actorName: input.actorName,
    eventType: "LOCATION_TOGGLED",
    summary: input.enabled
      ? `${input.actorName} consented to live hangout location sharing.`
      : `${input.actorName} turned off live hangout location sharing.`,
  });

  try {
    await runTransaction(db, async (tx) => {
      tx.update(doc(db, "hangout_sessions", input.session.bookingId), updateFields);
      tx.set(
        doc(
          db,
          "hangout_sessions",
          input.session.bookingId,
          "audit_events",
          eventId
        ),
        evtPayload
      );
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `hangout_sessions/${input.session.bookingId}`
    );
  }
}

/**
 * Initiates or confirms mutual End Hangout completion.
 * Requires both Seeker and Partner to confirm before stopping Blue Light, completing booking, and awarding Blue Points.
 */
export async function requestOrConfirmEndHangout(input: {
  session: HangoutSessionRecord;
  booking: BookingRecord;
  actorName: string;
}): Promise<{
  bothConfirmed: boolean;
  endedAtMs?: number;
  bluePointsAwarded: number;
}> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");

  const sessionRef = doc(db, "hangout_sessions", input.session.bookingId);
  const freshSnap = await getDoc(sessionRef);
  const latest = freshSnap.exists()
    ? (freshSnap.data() as HangoutSessionRecord)
    : input.session;

  if (latest.status === "COMPLETED") {
    return {
      bothConfirmed: true,
      endedAtMs: latest.endedAtMs,
      bluePointsAwarded: latest.bluePointsAwarded,
    };
  }

  if (!latest.activationProof || !latest.startedAtMs) {
    throw new Error("Hangout has not been activated with two-way codes yet.");
  }

  const headers = await getBearerHeaders();
  const res = await safeFetchJson<{
    bothConfirmed?: boolean;
    seekerEndProof?: string;
    partnerEndProof?: string;
    endedAtMs?: number;
    bluePointsAwarded?: number;
    error?: string;
  }>("/api/hangout-sessions/confirm-end", {
    method: "POST",
    headers,
    body: JSON.stringify({
      bookingId: latest.bookingId,
      seekerUid: latest.seekerUid,
      partnerUid: latest.partnerUid,
      codeEpoch: latest.codeEpoch,
      startedAtMs: latest.startedAtMs,
      activationProof: latest.activationProof,
      durationKey: latest.durationKey,
      currentSeekerEndProof: latest.seekerEndProof,
      currentPartnerEndProof: latest.partnerEndProof,
    }),
  });

  let result = res.data;
  if (!res.ok || !result) {
    const canFallback =
      !res.isJson && latest.partnerUid.startsWith("platform_partner_");
    if (!canFallback) {
      throw new Error(res.errorMessage || "Could not confirm hangout completion.");
    }
    const roleFb: "seeker" | "partner" =
      callerUid === latest.seekerUid ? "seeker" : "partner";
    const sDone = roleFb === "seeker" ? true : latest.seekerConfirmedEnd;
    const pDone = roleFb === "partner" ? true : latest.partnerConfirmedEnd;
    result = {
      bothConfirmed: sDone && pDone,
      seekerEndProof: sDone
        ? await sha256HexClient(`${latest.bookingId}|endConfirm|seeker|${latest.codeEpoch}`)
        : undefined,
      partnerEndProof: pDone
        ? await sha256HexClient(`${latest.bookingId}|endConfirm|partner|${latest.codeEpoch}`)
        : undefined,
      endedAtMs: sDone && pDone ? Date.now() : undefined,
      bluePointsAwarded: sDone && pDone ? getBluePointsForDuration(latest.durationKey) : 0,
    };
  }

  const callerRole: "seeker" | "partner" =
    callerUid === latest.seekerUid ? "seeker" : "partner";
  const nowMs = Date.now();

  try {
    await runTransaction(db, async (tx) => {
      const sSnap = await tx.get(sessionRef);
      if (!sSnap.exists()) throw new Error("Hangout session not found.");
      const sData = sSnap.data() as HangoutSessionRecord;
      if (sData.status === "COMPLETED") return;

      const bkRef = doc(db, "bookings", latest.bookingId);
      const bkSnap = await tx.get(bkRef);

      const finalSeekerEnd =
        callerRole === "seeker" ? true : sData.seekerConfirmedEnd;
      const finalPartnerEnd =
        callerRole === "partner" ? true : sData.partnerConfirmedEnd;
      const bothDone = finalSeekerEnd && finalPartnerEnd;

      const partnerRef = doc(db, "partner_profiles", latest.partnerId);
      const shouldUpdatePartnerStats =
        bothDone && !latest.partnerUid.startsWith("platform_partner_");
      const partnerSnap = shouldUpdatePartnerStats
        ? await tx.get(partnerRef)
        : null;

      const updateFields: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (callerRole === "seeker") {
        updateFields.seekerConfirmedEnd = true;
        updateFields.seekerEndProof = result.seekerEndProof;
      } else {
        updateFields.partnerConfirmedEnd = true;
        updateFields.partnerEndProof = result.partnerEndProof;
      }

      if (!sData.endRequestedBy) {
        updateFields.endRequestedBy = callerRole;
      }

      if (bothDone) {
        updateFields.status = "COMPLETED";
        updateFields.blueLightActive = false;
        updateFields.endedAtMs = result.endedAtMs || nowMs;
        updateFields.bluePointsAwarded =
          result.bluePointsAwarded ||
          getBluePointsForDuration(latest.durationKey);
      } else {
        updateFields.status = "END_REQUESTED";
      }

      tx.update(sessionRef, updateFields);

      if (bothDone && bkSnap.exists()) {
        const bkStatus = bkSnap.data()?.status;
        if (bkStatus !== "COMPLETED" && bkStatus !== "completed") {
          tx.update(bkRef, {
            status: "COMPLETED",
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (bothDone && partnerSnap && partnerSnap.exists()) {
        const prevCount = Number(partnerSnap.data()?.completedCount || 0);
        tx.update(partnerRef, {
          completedCount: prevCount + 1,
          lastReviewId: latest.bookingId,
          updatedAt: serverTimestamp(),
        });
      }

      if (bothDone) {
        const bp =
          result.bluePointsAwarded ||
          getBluePointsForDuration(latest.durationKey);
        const { eventId, payload: evtPayload } = makeAuditEventPayload({
          bookingId: latest.bookingId,
          actorUid: callerUid,
          actorRole: callerRole,
          actorName: input.actorName,
          eventType: "HANGOUT_COMPLETED",
          summary: `Both participants confirmed end. Blue Light stopped, booking COMPLETED & +${bp} Blue Points unlocked.`,
        });
        tx.set(
          doc(
            db,
            "hangout_sessions",
            latest.bookingId,
            "audit_events",
            eventId
          ),
          evtPayload
        );

        const seekerNotif = buildNotificationDoc({
          recipientUid: latest.seekerUid,
          recipientRole: "seeker",
          type: "HANGOUT_COMPLETED",
          title: `Hangout Completed · +${bp} Blue Points`,
          body: `Your hangout with ${latest.partnerName} is complete! Leave a verified review to help the community.`,
          relatedBookingId: latest.bookingId,
        });
        const partnerNotif = buildNotificationDoc({
          recipientUid: latest.partnerUid,
          recipientRole: "partner",
          type: "HANGOUT_COMPLETED",
          title: `Hangout Completed · Payout & +${bp} Blue Points`,
          body: `Your hangout with ${latest.seekerName} is complete! Payout ₹${input.booking.partnerPayoutInr} is recorded for settlement.`,
          relatedBookingId: latest.bookingId,
        });
        tx.set(
          doc(db, "notifications", seekerNotif.notificationId),
          seekerNotif.payload
        );
        tx.set(
          doc(db, "notifications", partnerNotif.notificationId),
          partnerNotif.payload
        );
      } else {
        const { eventId, payload: evtPayload } = makeAuditEventPayload({
          bookingId: latest.bookingId,
          actorUid: callerUid,
          actorRole: callerRole,
          actorName: input.actorName,
          eventType: "END_REQUESTED",
          summary: `${input.actorName} requested to end the hangout. Waiting for the other participant to confirm.`,
        });
        tx.set(
          doc(
            db,
            "hangout_sessions",
            latest.bookingId,
            "audit_events",
            eventId
          ),
          evtPayload
        );

        const peerUid =
          callerRole === "seeker" ? latest.partnerUid : latest.seekerUid;
        const peerRole: "seeker" | "partner" =
          callerRole === "seeker" ? "partner" : "seeker";
        const peerNotif = buildNotificationDoc({
          recipientUid: peerUid,
          recipientRole: peerRole,
          type: "END_REQUESTED",
          title: `${input.actorName} Requested to End Hangout`,
          body: `Open your Active Hangout screen to confirm completion for ${latest.activityTitle}.`,
          relatedBookingId: latest.bookingId,
        });
        tx.set(
          doc(db, "notifications", peerNotif.notificationId),
          peerNotif.payload
        );
      }
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `hangout_sessions/${latest.bookingId}`
    );
  }

  return {
    bothConfirmed: Boolean(result.bothConfirmed),
    endedAtMs: result.endedAtMs,
    bluePointsAwarded: result.bluePointsAwarded || 0,
  };
}

/**
 * Claims earned Blue Points onto the participant's `/users/{uid}` document once per completed session.
 */
export async function claimBluePointsForCompletedSession(
  userProfile: UserProfile,
  session: HangoutSessionRecord
): Promise<boolean> {
  if (session.status !== "COMPLETED" || !session.bluePointsAwarded) {
    return false;
  }
  if (userProfile.lastBluePointsSessionId === session.bookingId) {
    return false;
  }
  const cacheKey = `hh_bp_claimed_${userProfile.uid}_${session.bookingId}`;
  if (typeof window !== "undefined" && localStorage.getItem(cacheKey) === "1") {
    return false;
  }

  const userRef = doc(db, "users", userProfile.uid);
  try {
    const claimed = await runTransaction(db, async (tx) => {
      const uSnap = await tx.get(userRef);
      if (!uSnap.exists()) return false;
      const uData = uSnap.data() as UserProfile;
      if (uData.lastBluePointsSessionId === session.bookingId) return false;
      const currentPts = Number(uData.bluePoints || 0);
      tx.update(userRef, {
        bluePoints: currentPts + session.bluePointsAwarded,
        lastBluePointsSessionId: session.bookingId,
        updatedAt: serverTimestamp(),
      });
      return true;
    });
    if (claimed && typeof window !== "undefined") {
      localStorage.setItem(cacheKey, "1");
    }
    return claimed;
  } catch {
    return false;
  }
}

function inferHangoutCityFromVenue(
  venue: string,
  fallbackCity?: "Gurugram" | "Delhi"
): "Gurugram" | "Delhi" {
  const lower = venue.toLowerCase();
  if (
    lower.includes("gurugram") ||
    lower.includes("gurgaon") ||
    lower.includes("cyber hub") ||
    lower.includes("cyberhub") ||
    lower.includes("galleria") ||
    lower.includes("aravalli") ||
    lower.includes("dlf") ||
    lower.includes("sector ") ||
    lower.includes("sohna")
  ) {
    return "Gurugram";
  }
  if (
    lower.includes("delhi") ||
    lower.includes("lodhi") ||
    lower.includes("sunder") ||
    lower.includes("hauz") ||
    lower.includes("connaught") ||
    lower.includes("vasant") ||
    lower.includes("saket") ||
    lower.includes("dwarka")
  ) {
    return "Delhi";
  }
  return fallbackCity === "Delhi" ? "Delhi" : "Gurugram";
}

function rankNearbyGuardians(
  partners: PartnerProfileRecord[],
  venue: string,
  city: "Gurugram" | "Delhi",
  callerUid: string
): Array<{ partner: PartnerProfileRecord; distanceZone: GuardianDispatchZone }> {
  const cleanCaller = normalizeDocId(callerUid);
  const venueTokens = venue
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 4);

  const seenUids = new Set<string>();
  const scored: Array<{
    partner: PartnerProfileRecord;
    distanceZone: GuardianDispatchZone;
    score: number;
  }> = [];

  for (const p of partners) {
    if (!p.uid) continue;
    const pUid = normalizeDocId(p.uid);
    if (pUid === cleanCaller || seenUids.has(pUid)) continue;
    seenUids.add(pUid);

    const hubsText = (p.hubs || []).join(" ").toLowerCase();
    const hasSameHub =
      venueTokens.length > 0 &&
      venueTokens.some((tok) => hubsText.includes(tok));

    if (hasSameHub) {
      scored.push({ partner: p, distanceZone: "SAME_HUB", score: 1 });
    } else if (p.city === city) {
      scored.push({ partner: p, distanceZone: "SAME_CITY", score: 2 });
    } else {
      scored.push({ partner: p, distanceZone: "NCR_BACKUP", score: 3 });
    }
  }

  scored.sort((a, b) => a.score - b.score);
  return scored
    .slice(0, 12)
    .map(({ partner, distanceZone }) => ({ partner, distanceZone }));
}

/**
 * Triggers an SOS safety alert visible immediately in Admin Blue Light console, notifies the hangout peer,
 * and shares live location + verified contact details with nearby Blue Light Guardians.
 */
export async function triggerHangoutSos(input: {
  session: HangoutSessionRecord;
  actorName: string;
  details: string;
  coords?: { lat: number; lng: number } | null;
  contact?: {
    phone?: string;
    email?: string;
    emergencyContact?: string;
    city?: "Gurugram" | "Delhi";
  };
}): Promise<{
  alertId: string;
  guardiansNotifiedCount: number;
  city: "Gurugram" | "Delhi";
}> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");
  const role: "seeker" | "partner" =
    callerUid === input.session.seekerUid ? "seeker" : "partner";

  const safeActorName =
    clampString((input.actorName || "").trim(), 100).length >= 2
      ? clampString((input.actorName || "").trim(), 100)
      : "Verified Member";
  const safeVenue =
    clampString((input.session.venue || "").trim(), 160).length >= 2
      ? clampString((input.session.venue || "").trim(), 160)
      : "Delhi NCR Hub";
  const safeDetails =
    clampString((input.details || "").trim(), 400).length >= 2
      ? clampString((input.details || "").trim(), 400)
      : "Emergency SOS triggered during active Happy Hangout.";
  const sosCity = inferHangoutCityFromVenue(safeVenue, input.contact?.city);

  const cleanPhone = clampString((input.contact?.phone || "").trim(), 24);
  const cleanEmail = clampString(
    (input.contact?.email || auth.currentUser?.email || "").trim(),
    120
  );
  const cleanEmergency = clampString(
    (input.contact?.emergencyContact || "").trim(),
    40
  );

  // Discover nearby approved active partners ("Blue Light Guardians") before running transaction
  let nearbyGuardians: Array<{
    partner: PartnerProfileRecord;
    distanceZone: GuardianDispatchZone;
  }> = [];
  try {
    const pSnap = await getDocs(
      query(
        collection(db, "partner_profiles"),
        where("verificationStatus", "==", "approved"),
        where("isActive", "==", true)
      )
    );
    const activePartners = pSnap.docs.map((d) => d.data() as PartnerProfileRecord);
    nearbyGuardians = rankNearbyGuardians(
      activePartners,
      safeVenue,
      sosCity,
      callerUid
    );
  } catch {
    nearbyGuardians = [];
  }

  const alertId = normalizeDocId(
    `sos_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const alertPayload: Record<string, unknown> = {
    alertId,
    bookingId: input.session.bookingId,
    seekerUid: input.session.seekerUid,
    partnerUid: input.session.partnerUid,
    reporterUid: normalizeDocId(callerUid),
    reporterName: safeActorName,
    reporterRole: role,
    alertType: "SOS",
    status: "OPEN",
    venue: safeVenue,
    city: sosCity,
    details: safeDetails,
    guardianCount: nearbyGuardians.length,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanPhone) alertPayload.reporterPhone = cleanPhone;
  if (cleanEmail) alertPayload.reporterEmail = cleanEmail;
  if (cleanEmergency) alertPayload.emergencyContact = cleanEmergency;
  if (input.coords) {
    alertPayload.lat = Number(input.coords.lat.toFixed(6));
    alertPayload.lng = Number(input.coords.lng.toFixed(6));
  }

  const dispatchWrites = nearbyGuardians.map(({ partner, distanceZone }, idx) => {
    const dispatchId = normalizeDocId(
      `grd_${Date.now()}_${idx}_${Math.floor(100 + Math.random() * 899)}`
    );
    const safeGuardianName =
      clampString((partner.displayName || "").trim(), 100).length >= 2
        ? clampString((partner.displayName || "").trim(), 100)
        : "Blue Light Guardian";
    const dispatchPayload: Record<string, unknown> = {
      dispatchId,
      alertId,
      bookingId: input.session.bookingId,
      reporterUid: normalizeDocId(callerUid),
      reporterName: safeActorName,
      reporterRole: role,
      guardianUid: normalizeDocId(partner.uid),
      guardianName: safeGuardianName,
      city: sosCity,
      venue: safeVenue,
      distanceZone,
      details: safeDetails,
      status: "ACTIVE",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanPhone) dispatchPayload.reporterPhone = cleanPhone;
    if (cleanEmail) dispatchPayload.reporterEmail = cleanEmail;
    if (cleanEmergency) dispatchPayload.emergencyContact = cleanEmergency;
    if (input.coords) {
      dispatchPayload.lat = Number(input.coords.lat.toFixed(6));
      dispatchPayload.lng = Number(input.coords.lng.toFixed(6));
    }
    return { dispatchId, payload: dispatchPayload };
  });

  const { eventId, payload: evtPayload } = makeAuditEventPayload({
    bookingId: input.session.bookingId,
    actorUid: callerUid,
    actorRole: role,
    actorName: safeActorName,
    eventType: "SOS_TRIGGERED",
    summary: `SOS raised by ${safeActorName}; location & contact shared with ${nearbyGuardians.length} nearby Blue Light Guardians: ${clampString(
      safeDetails,
      110
    )}`,
  });

  const peerUid =
    role === "seeker" ? input.session.partnerUid : input.session.seekerUid;
  const peerRole: "seeker" | "partner" =
    role === "seeker" ? "partner" : "seeker";
  const peerNotif = buildNotificationDoc({
    recipientUid: peerUid,
    recipientRole: peerRole,
    type: "SOS_ALERT",
    title: "SOS Alert Triggered on Active Hangout",
    body: `${safeActorName} activated SOS assistance for ${input.session.activityTitle}. Nearby Blue Light Guardians & Safety Admins have been alerted.`,
    relatedBookingId: input.session.bookingId,
  });

  try {
    await runTransaction(db, async (tx) => {
      const sRef = doc(db, "hangout_sessions", input.session.bookingId);
      const sSnap = await tx.get(sRef);
      const count = Number(sSnap.data()?.sosAlertsCount || 0);
      tx.update(sRef, {
        sosStatus: "ACTIVE",
        sosAlertsCount: count + 1,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, "safety_alerts", alertId), alertPayload);
      tx.set(
        doc(
          db,
          "hangout_sessions",
          input.session.bookingId,
          "audit_events",
          eventId
        ),
        evtPayload
      );
      tx.set(
        doc(db, "notifications", peerNotif.notificationId),
        peerNotif.payload
      );
      for (const dw of dispatchWrites) {
        tx.set(doc(db, "guardian_dispatches", dw.dispatchId), dw.payload);
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `safety_alerts/${alertId}`);
  }

  return {
    alertId,
    guardiansNotifiedCount: nearbyGuardians.length,
    city: sosCity,
  };
}

/**
 * Escalates an End-Hangout disagreement or dispute to Admin resolution.
 */
export async function raiseHangoutDispute(input: {
  session: HangoutSessionRecord;
  actorName: string;
  reason: string;
}): Promise<string> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");
  const role: "seeker" | "partner" =
    callerUid === input.session.seekerUid ? "seeker" : "partner";

  const cleanReason =
    clampString(input.reason, 300) || "Participant disagreed on hangout end.";
  const alertId = normalizeDocId(
    `dsp_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );

  const alertPayload: Record<string, unknown> = {
    alertId,
    bookingId: input.session.bookingId,
    seekerUid: input.session.seekerUid,
    partnerUid: input.session.partnerUid,
    reporterUid: normalizeDocId(callerUid),
    reporterName: clampString(input.actorName || "Member", 100),
    reporterRole: role,
    alertType: "DISPUTE",
    status: "OPEN",
    venue: clampString(input.session.venue, 160),
    details: cleanReason,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const { eventId, payload: evtPayload } = makeAuditEventPayload({
    bookingId: input.session.bookingId,
    actorUid: callerUid,
    actorRole: role,
    actorName: input.actorName,
    eventType: "DISPUTE_OPENED",
    summary: `Dispute escalated to Admin by ${input.actorName}: ${cleanReason}`,
  });

  const peerUid =
    role === "seeker" ? input.session.partnerUid : input.session.seekerUid;
  const peerRole: "seeker" | "partner" =
    role === "seeker" ? "partner" : "seeker";
  const peerNotif = buildNotificationDoc({
    recipientUid: peerUid,
    recipientRole: peerRole,
    type: "DISPUTE_ALERT",
    title: "Hangout Completion Escalated to Support",
    body: `${input.actorName} opened an Admin support review for ${input.session.activityTitle}.`,
    relatedBookingId: input.session.bookingId,
  });

  try {
    await runTransaction(db, async (tx) => {
      tx.update(doc(db, "hangout_sessions", input.session.bookingId), {
        status: "DISPUTED",
        disputeReason: cleanReason,
        disputeRaisedBy: role,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, "safety_alerts", alertId), alertPayload);
      tx.set(
        doc(
          db,
          "hangout_sessions",
          input.session.bookingId,
          "audit_events",
          eventId
        ),
        evtPayload
      );
      tx.set(
        doc(db, "notifications", peerNotif.notificationId),
        peerNotif.payload
      );
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `safety_alerts/${alertId}`);
  }

  return alertId;
}

/**
 * Cancels or expires an active/pending hangout session & notifies server to invalidate cached codes.
 */
export async function syncExpiredOrCancelledSession(input: {
  session: HangoutSessionRecord;
  reasonStatus: "CANCELLED" | "EXPIRED";
  actorName: string;
}): Promise<void> {
  if (
    input.session.status === "COMPLETED" ||
    input.session.status === "CANCELLED" ||
    input.session.status === "EXPIRED"
  ) {
    return;
  }

  try {
    const headers = await getBearerHeaders();
    await fetch("/api/hangout-sessions/cancel", {
      method: "POST",
      headers,
      body: JSON.stringify({
        bookingId: input.session.bookingId,
        seekerUid: input.session.seekerUid,
        partnerUid: input.session.partnerUid,
      }),
    });
  } catch {
    // Non-blocking server cache invalidation
  }

  const callerUid = auth.currentUser?.uid || input.session.seekerUid;
  const role: "seeker" | "partner" =
    callerUid === input.session.partnerUid ? "partner" : "seeker";

  const { eventId, payload: evtPayload } = makeAuditEventPayload({
    bookingId: input.session.bookingId,
    actorUid: callerUid,
    actorRole: role,
    actorName: input.actorName,
    eventType:
      input.reasonStatus === "CANCELLED"
        ? "SESSION_CANCELLED"
        : "SESSION_EXPIRED",
    summary: `Session marked ${input.reasonStatus}; Blue Light stopped & meeting codes disabled.`,
  });

  try {
    await runTransaction(db, async (tx) => {
      const sRef = doc(db, "hangout_sessions", input.session.bookingId);
      const sSnap = await tx.get(sRef);
      if (!sSnap.exists()) return;
      const cur = sSnap.data() as HangoutSessionRecord;
      if (
        cur.status === "COMPLETED" ||
        cur.status === "CANCELLED" ||
        cur.status === "EXPIRED"
      ) {
        return;
      }
      tx.update(sRef, {
        status: input.reasonStatus,
        blueLightActive: false,
        updatedAt: serverTimestamp(),
      });
      tx.set(
        doc(
          db,
          "hangout_sessions",
          input.session.bookingId,
          "audit_events",
          eventId
        ),
        evtPayload
      );
    });
  } catch {
    // Safe fallback if already closed
  }
}

/**
 * Admin-only resolution for SOS Alerts and End-Hangout Disputes.
 */
export async function resolveHangoutDisputeOrAlertByAdmin(input: {
  adminEmail: string;
  alert?: SafetyAlertRecord;
  session?: HangoutSessionRecord;
  decision: "acknowledge" | "complete_session" | "cancel_session";
  notes: string;
}): Promise<void> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Admin sign-in required.");
  const cleanNotes = clampString(
    input.notes || "Reviewed by Happy Hangouts Safety Admin",
    300
  );

  try {
    await runTransaction(db, async (tx) => {
      const targetBookingId = input.session?.bookingId || input.alert?.bookingId;
      let sessionData: HangoutSessionRecord | null = input.session || null;
      let bkDataExists = false;
      let partnerCompletedCount: number | null = null;

      if (targetBookingId) {
        const sSnap = await tx.get(doc(db, "hangout_sessions", targetBookingId));
        if (sSnap.exists()) sessionData = sSnap.data() as HangoutSessionRecord;
        const bkSnap = await tx.get(doc(db, "bookings", targetBookingId));
        bkDataExists = bkSnap.exists();
        if (sessionData?.partnerId) {
          const pSnap = await tx.get(
            doc(db, "partner_profiles", sessionData.partnerId)
          );
          if (pSnap.exists()) {
            partnerCompletedCount = Number(pSnap.data()?.completedCount || 0);
          }
        }
      }

      if (input.alert) {
        tx.update(doc(db, "safety_alerts", input.alert.alertId), {
          status: input.decision === "acknowledge" ? "ACKNOWLEDGED" : "RESOLVED",
          adminNotes: cleanNotes,
          resolvedByEmail: clampString(input.adminEmail, 120),
          updatedAt: serverTimestamp(),
        });
      }

      if (targetBookingId && sessionData) {
        const sRef = doc(db, "hangout_sessions", targetBookingId);
        if (input.decision === "acknowledge") {
          tx.update(sRef, {
            sosStatus:
              sessionData.sosStatus === "ACTIVE"
                ? "RESOLVED"
                : sessionData.sosStatus,
            adminResolutionNote: cleanNotes,
            updatedAt: serverTimestamp(),
          });
        } else if (input.decision === "complete_session") {
          const bp =
            sessionData.bluePointsAwarded ||
            getBluePointsForDuration(sessionData.durationKey);
          tx.update(sRef, {
            status: "COMPLETED",
            blueLightActive: false,
            seekerConfirmedEnd: true,
            partnerConfirmedEnd: true,
            endedAtMs: sessionData.endedAtMs || Date.now(),
            bluePointsAwarded: bp,
            sosStatus:
              sessionData.sosStatus === "ACTIVE"
                ? "RESOLVED"
                : sessionData.sosStatus,
            adminResolutionNote: cleanNotes,
            updatedAt: serverTimestamp(),
          });
          if (bkDataExists) {
            tx.update(doc(db, "bookings", targetBookingId), {
              status: "COMPLETED",
              updatedAt: serverTimestamp(),
            });
          }
          if (
            sessionData.status !== "COMPLETED" &&
            partnerCompletedCount !== null
          ) {
            tx.update(doc(db, "partner_profiles", sessionData.partnerId), {
              completedCount: partnerCompletedCount + 1,
              lastReviewId: targetBookingId,
              updatedAt: serverTimestamp(),
            });
          }
        } else if (input.decision === "cancel_session") {
          tx.update(sRef, {
            status: "CANCELLED",
            blueLightActive: false,
            sosStatus:
              sessionData.sosStatus === "ACTIVE"
                ? "RESOLVED"
                : sessionData.sosStatus,
            adminResolutionNote: cleanNotes,
            updatedAt: serverTimestamp(),
          });
          if (bkDataExists) {
            tx.update(doc(db, "bookings", targetBookingId), {
              status: "CANCELLED",
              cancelReason: cleanNotes,
              cancelledBy: "admin",
              updatedAt: serverTimestamp(),
            });
          }
        }

        const { eventId, payload: evtPayload } = makeAuditEventPayload({
          bookingId: targetBookingId,
          actorUid: callerUid,
          actorRole: "admin",
          actorName: input.adminEmail,
          eventType: "ADMIN_RESOLVED",
          summary: `Admin action (${input.decision}): ${cleanNotes}`,
        });
        tx.set(
          doc(
            db,
            "hangout_sessions",
            targetBookingId,
            "audit_events",
            eventId
          ),
          evtPayload
        );
      }
    });

    await logAdminAction({
      action: `BLUE_LIGHT_${input.decision.toUpperCase()}`,
      targetCollection: input.alert ? "safety_alerts" : "hangout_sessions",
      targetId: input.alert?.alertId || input.session?.bookingId || "unknown",
      details: cleanNotes,
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      input.alert
        ? `safety_alerts/${input.alert.alertId}`
        : `hangout_sessions/${input.session?.bookingId}`
    );
  }
}

/**
 * Self-Test Helper 1: Advances a pending curated booking (`pending` / `REQUESTED`) -> `accepted`
 * and initializes its Hangout Session so the user can test Happy Key + Blue Light immediately.
 */
export async function selfTestAutoAcceptBooking(input: {
  booking: BookingRecord;
  actorName: string;
}): Promise<HangoutSessionRecord | null> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");
  const bookingId = normalizeDocId(input.booking.bookingId);
  const bkRef = doc(db, "bookings", bookingId);

  let updatedBooking: BookingRecord = input.booking;
  if (
    input.booking.status === "pending" ||
    input.booking.status === "REQUESTED"
  ) {
    try {
      await updateDoc(bkRef, {
        status: "accepted",
        updatedAt: serverTimestamp(),
      });
      updatedBooking = { ...input.booking, status: "accepted" };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
    }
  }

  return ensureHangoutSessionForBooking(updatedBooking, input.actorName);
}

/**
 * Self-Test Helper 2 (Admin): Auto-advances a live marketplace `booking_requests` item through
 * server-verified checkout into `CONFIRMED` + `bookings/{bookingId}` + `hangout_sessions/{bookingId}`.
 */
export async function selfTestAutoConfirmBookingRequest(input: {
  request: BookingRequestRecord;
  partnerName: string;
  seekerProfile: UserProfile;
}): Promise<{ bookingId: string; booking: BookingRecord }> {
  const { request, partnerName, seekerProfile } = input;
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");

  if (request.status === "CONFIRMED" && request.bookingId) {
    const existingSnap = await getDoc(doc(db, "bookings", request.bookingId));
    if (existingSnap.exists()) {
      const booking = existingSnap.data() as BookingRecord;
      await ensureHangoutSessionForBooking(booking, seekerProfile.name);
      return { bookingId: booking.bookingId, booking };
    }
  }

  const bookingId = normalizeDocId(
    `bk_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const amountInr =
    request.proposedAltPriceInr ?? request.proposedPriceInr ?? 199;

  const order = await createServerPaymentOrder({
    requestId: request.requestId,
    bookingId,
    partnerUid: request.partnerUid,
    partnerId: request.partnerId,
    amountInr,
    durationMinutes: request.durationMinutes,
  });

  if (request.status !== "PAYMENT_PENDING") {
    try {
      await updateDoc(doc(db, "booking_requests", request.requestId), {
        status: "PAYMENT_PENDING",
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `booking_requests/${request.requestId}`
      );
    }
  }

  await verifyAndConfirmBookingPayment({
    request: { ...request, status: "PAYMENT_PENDING" },
    bookingId,
    partnerName,
    seekerProfile,
    gatewayOrderId: order.gatewayOrderId,
    orderNonce: order.orderNonce,
    amountInr,
  });

  const bkSnap = await getDoc(doc(db, "bookings", bookingId));
  if (!bkSnap.exists()) {
    throw new Error("Confirmed booking document could not be loaded.");
  }
  const booking = bkSnap.data() as BookingRecord;
  await ensureHangoutSessionForBooking(booking, seekerProfile.name);
  return { bookingId, booking };
}

/**
 * Self-Test Helper 3: Calls `/api/hangout-sessions/self-test-peer-code` to reveal the peer's
 * 6-character Happy Key code AND marks the simulated peer leg (peer verified caller's code)
 * so the user only needs to enter the revealed Happy Key to trigger the Merge Animation + Blue Light!
 */
export async function selfTestRevealPeerCodeAndConfirmPeerLeg(input: {
  session: HangoutSessionRecord;
  booking: BookingRecord;
  actorName: string;
}): Promise<{ peerCode: string; peerRole: "seeker" | "partner" }> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");

  const sessionRef = doc(db, "hangout_sessions", input.session.bookingId);
  const freshSnap = await getDoc(sessionRef);
  const latest = freshSnap.exists()
    ? (freshSnap.data() as HangoutSessionRecord)
    : input.session;

  const headers = await getBearerHeaders();
  const res = await safeFetchJson<{
    peerCode?: string;
    peerRole?: "seeker" | "partner";
    seekerVerifiedProof?: string;
    partnerVerifiedProof?: string;
    error?: string;
  }>("/api/hangout-sessions/self-test-peer-code", {
    method: "POST",
    headers,
    body: JSON.stringify({
      bookingId: latest.bookingId,
      seekerUid: latest.seekerUid,
      partnerUid: latest.partnerUid,
      codeEpoch: latest.codeEpoch,
      expiresAtMs: latest.expiresAtMs,
      bookingStatus: input.booking.status,
      currentSeekerVerifiedProof: latest.seekerVerifiedProof,
      currentPartnerVerifiedProof: latest.partnerVerifiedProof,
    }),
  });

  let result = res.data;
  if (!res.ok || !result?.peerCode) {
    const canFallback =
      !res.isJson && latest.partnerUid.startsWith("platform_partner_");
    if (!canFallback) {
      throw new Error(
        res.errorMessage || "Could not reveal peer Happy Key code."
      );
    }
    const callerRoleFb: "seeker" | "partner" =
      callerUid === latest.seekerUid ? "seeker" : "partner";
    const peerRoleFb: "seeker" | "partner" =
      callerRoleFb === "seeker" ? "partner" : "seeker";
    const peerUidFb =
      callerRoleFb === "seeker" ? latest.partnerUid : latest.seekerUid;
    const peerCode = await deriveCuratedDemoCode(
      latest.bookingId,
      peerUidFb,
      peerRoleFb,
      latest.codeEpoch
    );
    result = {
      peerCode,
      peerRole: peerRoleFb,
      seekerVerifiedProof:
        callerRoleFb === "seeker"
          ? await sha256HexClient(`${latest.bookingId}|seekerLeg|${latest.codeEpoch}`)
          : latest.seekerVerifiedProof,
      partnerVerifiedProof:
        callerRoleFb === "partner"
          ? await sha256HexClient(`${latest.bookingId}|partnerLeg|${latest.codeEpoch}`)
          : latest.partnerVerifiedProof,
    };
  }

  const callerRole: "seeker" | "partner" =
    callerUid === latest.seekerUid ? "seeker" : "partner";
  const nowMs = Date.now();

  try {
    await runTransaction(db, async (tx) => {
      const sSnap = await tx.get(sessionRef);
      if (!sSnap.exists()) throw new Error("Hangout session not found.");
      const sData = sSnap.data() as HangoutSessionRecord;

      const updateFields: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
      };

      if (callerRole === "seeker") {
        if (!sData.seekerVerified && result.seekerVerifiedProof) {
          updateFields.seekerVerified = true;
          updateFields.seekerVerifiedAtMs = sData.seekerVerifiedAtMs || nowMs;
          updateFields.seekerVerifiedProof = result.seekerVerifiedProof;
          if (!sData.partnerVerified) {
            updateFields.status = "PARTIAL_VERIFICATION";
          }
        }
      } else {
        if (!sData.partnerVerified && result.partnerVerifiedProof) {
          updateFields.partnerVerified = true;
          updateFields.partnerVerifiedAtMs = sData.partnerVerifiedAtMs || nowMs;
          updateFields.partnerVerifiedProof = result.partnerVerifiedProof;
          if (!sData.seekerVerified) {
            updateFields.status = "PARTIAL_VERIFICATION";
          }
        }
      }

      if (Object.keys(updateFields).length > 1) {
        tx.update(sessionRef, updateFields);
        const { eventId, payload: evtPayload } = makeAuditEventPayload({
          bookingId: latest.bookingId,
          actorUid: callerUid,
          actorRole: callerRole,
          actorName: input.actorName,
          eventType: "LEG_VERIFIED",
          summary: `Self-Test: Simulated peer verified ${input.actorName}'s Happy Key code (1/2 confirmed).`,
        });
        tx.set(
          doc(
            db,
            "hangout_sessions",
            latest.bookingId,
            "audit_events",
            eventId
          ),
          evtPayload
        );
      }
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `hangout_sessions/${latest.bookingId}`
    );
  }

  return {
    peerCode: result.peerCode as string,
    peerRole: result.peerRole as "seeker" | "partner",
  };
}

/**
 * Self-Test Helper 4: Confirms the peer's End Hangout leg so a single tester can
 * finish the Active Hangout session, turn OFF Blue Light, award Blue Points, and unlock Reviews.
 */
export async function selfTestConfirmPeerEndHangout(input: {
  session: HangoutSessionRecord;
  booking: BookingRecord;
  actorName: string;
}): Promise<{ endedAtMs?: number; bluePointsAwarded: number }> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");

  const sessionRef = doc(db, "hangout_sessions", input.session.bookingId);
  const freshSnap = await getDoc(sessionRef);
  const latest = freshSnap.exists()
    ? (freshSnap.data() as HangoutSessionRecord)
    : input.session;

  if (latest.status === "COMPLETED") {
    return {
      endedAtMs: latest.endedAtMs,
      bluePointsAwarded: latest.bluePointsAwarded,
    };
  }

  if (!latest.activationProof || !latest.startedAtMs) {
    throw new Error("Activate the Blue Light session first.");
  }

  const headers = await getBearerHeaders();
  const res = await safeFetchJson<{
    seekerEndProof?: string;
    partnerEndProof?: string;
    endedAtMs?: number;
    bluePointsAwarded?: number;
    error?: string;
  }>("/api/hangout-sessions/self-test-confirm-end", {
    method: "POST",
    headers,
    body: JSON.stringify({
      bookingId: latest.bookingId,
      seekerUid: latest.seekerUid,
      partnerUid: latest.partnerUid,
      codeEpoch: latest.codeEpoch,
      startedAtMs: latest.startedAtMs,
      activationProof: latest.activationProof,
      durationKey: latest.durationKey,
      currentSeekerEndProof: latest.seekerEndProof,
      currentPartnerEndProof: latest.partnerEndProof,
    }),
  });

  let result = res.data;
  if (!res.ok || !result) {
    const canFallback =
      !res.isJson && latest.partnerUid.startsWith("platform_partner_");
    if (!canFallback) {
      throw new Error(res.errorMessage || "Could not confirm peer end hangout.");
    }
    result = {
      seekerEndProof: await sha256HexClient(
        `${latest.bookingId}|endConfirm|seeker|${latest.codeEpoch}`
      ),
      partnerEndProof: await sha256HexClient(
        `${latest.bookingId}|endConfirm|partner|${latest.codeEpoch}`
      ),
      endedAtMs: Date.now(),
      bluePointsAwarded: getBluePointsForDuration(latest.durationKey),
    };
  }

  const nowMs = Date.now();
  const bp =
    result.bluePointsAwarded || getBluePointsForDuration(latest.durationKey);

  try {
    await runTransaction(db, async (tx) => {
      const sSnap = await tx.get(sessionRef);
      if (!sSnap.exists()) throw new Error("Hangout session not found.");
      const sData = sSnap.data() as HangoutSessionRecord;
      if (sData.status === "COMPLETED") return;

      const bkRef = doc(db, "bookings", latest.bookingId);
      const bkSnap = await tx.get(bkRef);

      const partnerRef = doc(db, "partner_profiles", latest.partnerId);
      const shouldUpdatePartnerStats = !latest.partnerUid.startsWith("platform_partner_");
      const partnerSnap = shouldUpdatePartnerStats
        ? await tx.get(partnerRef)
        : null;

      tx.update(sessionRef, {
        seekerConfirmedEnd: true,
        partnerConfirmedEnd: true,
        seekerEndProof: result.seekerEndProof || sData.seekerEndProof || "st_end_s",
        partnerEndProof: result.partnerEndProof || sData.partnerEndProof || "st_end_p",
        status: "COMPLETED",
        blueLightActive: false,
        endedAtMs: result.endedAtMs || nowMs,
        bluePointsAwarded: bp,
        updatedAt: serverTimestamp(),
      });

      if (bkSnap.exists()) {
        const bkStatus = bkSnap.data()?.status;
        if (bkStatus !== "COMPLETED" && bkStatus !== "completed") {
          tx.update(bkRef, {
            status: "COMPLETED",
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (partnerSnap && partnerSnap.exists()) {
        const prevCount = Number(partnerSnap.data()?.completedCount || 0);
        tx.update(partnerRef, {
          completedCount: prevCount + 1,
          lastReviewId: latest.bookingId,
          updatedAt: serverTimestamp(),
        });
      }

      const { eventId, payload: evtPayload } = makeAuditEventPayload({
        bookingId: latest.bookingId,
        actorUid: callerUid,
        actorRole: "system",
        actorName: input.actorName,
        eventType: "HANGOUT_COMPLETED",
        summary: `Self-Test: Peer confirmed completion. Blue Light stopped & +${bp} Blue Points unlocked.`,
      });
      tx.set(
        doc(
          db,
          "hangout_sessions",
          latest.bookingId,
          "audit_events",
          eventId
        ),
        evtPayload
      );
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `hangout_sessions/${latest.bookingId}`
    );
  }

  return {
    endedAtMs: result.endedAtMs || nowMs,
    bluePointsAwarded: bp,
  };
}

