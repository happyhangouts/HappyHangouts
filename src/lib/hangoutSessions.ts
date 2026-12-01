import {
  Timestamp,
  collection,
  doc,
  getDoc,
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
  adminNotes?: string;
  resolvedByEmail?: string;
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
  const res = await fetch("/api/hangout-sessions/claim-code", {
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

  const data = await res.json();
  if (!res.ok) {
    throw new Error(data?.error || "Could not load your meeting code.");
  }

  const role: "seeker" | "partner" = data.role;
  const codeRef = doc(
    db,
    "hangout_sessions",
    session.bookingId,
    "participant_codes",
    normalizeDocId(currentUid)
  );

  const needsSave =
    !existingCodeDoc ||
    existingCodeDoc.code !== data.code ||
    existingCodeDoc.codeEpoch !== data.codeEpoch;

  if (needsSave) {
    try {
      if (existingCodeDoc) {
        await updateDoc(codeRef, {
          code: data.code,
          codeEpoch: data.codeEpoch,
          expiresAtMs: data.expiresAtMs,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(codeRef, {
          bookingId: session.bookingId,
          participantUid: normalizeDocId(currentUid),
          role,
          code: data.code,
          codeEpoch: data.codeEpoch,
          expiresAtMs: data.expiresAtMs,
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
    code: data.code,
    codeEpoch: data.codeEpoch,
    expiresAtMs: data.expiresAtMs,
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
  const res = await fetch("/api/hangout-sessions/verify-peer-code", {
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

  const result = await res.json();
  if (!res.ok) {
    const err = new Error(result?.error || "Code verification failed.") as Error & {
      attemptsRemaining?: number;
      lockedUntilMs?: number;
    };
    err.attemptsRemaining = result?.attemptsRemaining;
    err.lockedUntilMs = result?.lockedUntilMs;
    throw err;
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
  const res = await fetch("/api/hangout-sessions/confirm-end", {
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

  const result = await res.json();
  if (!res.ok) {
    throw new Error(result?.error || "Could not confirm hangout completion.");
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

/**
 * Triggers an SOS safety alert visible immediately in Admin Blue Light & Live console and notifies peer.
 */
export async function triggerHangoutSos(input: {
  session: HangoutSessionRecord;
  actorName: string;
  details: string;
  coords?: { lat: number; lng: number } | null;
}): Promise<string> {
  const callerUid = auth.currentUser?.uid;
  if (!callerUid) throw new Error("Sign in required.");
  const role: "seeker" | "partner" =
    callerUid === input.session.seekerUid ? "seeker" : "partner";

  const alertId = normalizeDocId(
    `sos_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const alertPayload: Record<string, unknown> = {
    alertId,
    bookingId: input.session.bookingId,
    seekerUid: input.session.seekerUid,
    partnerUid: input.session.partnerUid,
    reporterUid: normalizeDocId(callerUid),
    reporterName: clampString(input.actorName || "Member", 100),
    reporterRole: role,
    alertType: "SOS",
    status: "OPEN",
    venue: clampString(input.session.venue, 160),
    details:
      clampString(input.details, 400) ||
      "Emergency SOS triggered during active Happy Hangout.",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.coords) {
    alertPayload.lat = Number(input.coords.lat.toFixed(6));
    alertPayload.lng = Number(input.coords.lng.toFixed(6));
  }

  const { eventId, payload: evtPayload } = makeAuditEventPayload({
    bookingId: input.session.bookingId,
    actorUid: callerUid,
    actorRole: role,
    actorName: input.actorName,
    eventType: "SOS_TRIGGERED",
    summary: `SOS alert raised by ${input.actorName}: ${clampString(
      input.details,
      140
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
    body: `${input.actorName} activated emergency SOS assistance for ${input.session.activityTitle}. Stay in a public area or call 112.`,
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
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `safety_alerts/${alertId}`);
  }

  return alertId;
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
  const res = await fetch("/api/hangout-sessions/self-test-peer-code", {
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

  const result = await res.json();
  if (!res.ok) {
    throw new Error(
      result?.error || "Could not reveal peer Happy Key code."
    );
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
  const res = await fetch("/api/hangout-sessions/self-test-confirm-end", {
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

  const result = await res.json();
  if (!res.ok) {
    throw new Error(result?.error || "Could not confirm peer end hangout.");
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

