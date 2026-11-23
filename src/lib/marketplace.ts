import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from "firebase/firestore";
import {
  FIELD_LIMITS,
  OperationType,
  clampString,
  db,
  handleFirestoreError,
  normalizeDocId,
} from "./firebase";
import { PartnerAvailabilitySlotRecord, PartnerProfileRecord } from "./partners";
import { buildNotificationDoc } from "./notifications";

export type BookingRequestStatus =
  | "REQUESTED"
  | "PARTNER_ACCEPTED"
  | "PARTNER_DECLINED"
  | "AWAITING_SEEKER_APPROVAL"
  | "PAYMENT_PENDING"
  | "CONFIRMED"
  | "CANCELLED"
  | "EXPIRED";

export interface BookingRequestRecord {
  requestId: string;
  bookingId?: string;
  slotId?: string;
  seekerUid: string;
  partnerUid: string;
  partnerId: string;
  categoryId: string;
  activityTitle: string;
  location: string;
  requestedDate: string; // YYYY-MM-DD
  requestedStartTime: string; // HH:MM
  durationMinutes: 30 | 60 | 120;
  proposedPriceInr: number;
  partnerNote?: string;
  seekerNote?: string;
  proposedAltDate?: string;
  proposedAltTime?: string;
  proposedAltLocation?: string;
  proposedAltPriceInr?: number;
  womenOnlyRequested: boolean;
  status: BookingRequestStatus;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ReviewRecord {
  reviewId: string;
  bookingId: string;
  seekerUid: string;
  seekerName: string;
  partnerUid: string;
  partnerId: string;
  rating: number;
  comment: string;
  status: "published" | "flagged" | "hidden";
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function subscribeApprovedPartners(
  onData: (partners: PartnerProfileRecord[]) => void
) {
  const q = query(
    collection(db, "partner_profiles"),
    where("verificationStatus", "==", "approved"),
    where("isActive", "==", true)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PartnerProfileRecord)
        .sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0));
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "partner_profiles")
  );
}

export function subscribePartnerOpenSlots(
  partnerId: string,
  onData: (slots: PartnerAvailabilitySlotRecord[]) => void
) {
  const q = query(
    collection(db, "partner_availability"),
    where("partnerId", "==", partnerId),
    where("status", "==", "AVAILABLE")
  );
  return onSnapshot(
    q,
    (snap) => {
      const d = new Date();
      const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const items = snap.docs
        .map((docSnap) => docSnap.data() as PartnerAvailabilitySlotRecord)
        .filter((s) => s.date >= todayIso)
        .sort((a, b) => {
          const cmp = a.date.localeCompare(b.date);
          return cmp !== 0 ? cmp : a.startTime.localeCompare(b.startTime);
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "partner_availability")
  );
}

export function subscribeAllOpenAvailabilitySlots(
  onData: (slots: PartnerAvailabilitySlotRecord[]) => void
) {
  const q = query(
    collection(db, "partner_availability"),
    where("status", "==", "AVAILABLE")
  );
  return onSnapshot(
    q,
    (snap) => {
      const d = new Date();
      const todayIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0"
      )}-${String(d.getDate()).padStart(2, "0")}`;
      const items = snap.docs
        .map((docSnap) => docSnap.data() as PartnerAvailabilitySlotRecord)
        .filter((s) => s.date >= todayIso);
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "partner_availability")
  );
}

export function subscribePartnerPublishedReviews(
  partnerId: string,
  onData: (reviews: ReviewRecord[]) => void
) {
  const q = query(
    collection(db, "reviews"),
    where("partnerId", "==", partnerId),
    where("status", "==", "published")
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as ReviewRecord)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() || 0;
          const tb = b.createdAt?.toMillis?.() || 0;
          return tb - ta;
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "reviews")
  );
}

export function subscribePublishedReviews(
  onData: (reviews: ReviewRecord[]) => void
) {
  const q = query(
    collection(db, "reviews"),
    where("status", "==", "published")
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as ReviewRecord)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() || 0;
          const tb = b.createdAt?.toMillis?.() || 0;
          return tb - ta;
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "reviews")
  );
}

export function subscribeSeekerBookingRequests(
  seekerUid: string,
  onData: (rows: BookingRequestRecord[]) => void
) {
  const q = query(
    collection(db, "booking_requests"),
    where("seekerUid", "==", seekerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as BookingRequestRecord)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() || 0;
          const tb = b.createdAt?.toMillis?.() || 0;
          return tb - ta;
        });
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "booking_requests")
  );
}

export function subscribePartnerBookingRequests(
  partnerUid: string,
  onData: (rows: BookingRequestRecord[]) => void
) {
  const q = query(
    collection(db, "booking_requests"),
    where("partnerUid", "==", partnerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as BookingRequestRecord)
        .sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() || 0;
          const tb = b.createdAt?.toMillis?.() || 0;
          return tb - ta;
        });
      onData(rows);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "booking_requests")
  );
}

/**
 * Step 1–3 of automated marketplace booking workflow:
 * Atomically verifies slot availability inside Firestore runTransaction,
 * locks slot as HELD (preventing double-booking), creates REQUESTED booking_request,
 * and dispatches an automated BOOKING_REQUEST notification to the Partner.
 */
export async function submitAutomatedBookingRequest(input: {
  seekerUid: string;
  seekerName: string;
  partner: PartnerProfileRecord;
  slot?: PartnerAvailabilitySlotRecord | null;
  requestedDate: string; // YYYY-MM-DD
  requestedStartTime: string; // HH:MM
  categoryId: string;
  activityTitle: string;
  location: string;
  durationMinutes: 30 | 60 | 120;
  proposedPriceInr: number;
  womenOnlyRequested: boolean;
  seekerNote?: string;
}): Promise<BookingRequestRecord> {
  if (input.seekerUid === input.partner.uid) {
    throw new Error("You cannot submit a booking request to your own Partner profile.");
  }

  const requestId = normalizeDocId(
    `req_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const reqRef = doc(db, "booking_requests", requestId);
  const { notificationId, payload: notifPayload } = buildNotificationDoc({
    recipientUid: input.partner.uid,
    recipientRole: "partner",
    type: "BOOKING_REQUEST",
    title: `New request from ${clampString(input.seekerName, 40)}`,
    body: `${clampString(input.activityTitle, 80)} on ${input.requestedDate} at ${
      input.requestedStartTime
    } (${input.durationMinutes} min · ₹${input.proposedPriceInr}) at ${clampString(
      input.location,
      80
    )}.`,
    relatedBookingId: requestId,
  });
  const notifRef = doc(db, "notifications", notificationId);

  const requestPayload: Record<string, unknown> = {
    requestId,
    seekerUid: normalizeDocId(input.seekerUid),
    partnerUid: normalizeDocId(input.partner.uid),
    partnerId: normalizeDocId(input.partner.partnerId),
    categoryId: normalizeDocId(input.categoryId).slice(0, 64),
    activityTitle: clampString(input.activityTitle, FIELD_LIMITS.EXPERIENCE_MAX),
    location: clampString(input.location, FIELD_LIMITS.VENUE_MAX),
    requestedDate: input.requestedDate,
    requestedStartTime: input.requestedStartTime,
    durationMinutes: input.durationMinutes,
    proposedPriceInr: Math.max(0, Math.round(input.proposedPriceInr)),
    womenOnlyRequested: Boolean(input.womenOnlyRequested),
    status: "REQUESTED",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.slot?.slotId) {
    requestPayload.slotId = normalizeDocId(input.slot.slotId);
  }
  if (input.seekerNote?.trim()) {
    requestPayload.seekerNote = clampString(input.seekerNote, 300);
  }

  try {
    await runTransaction(db, async (tx) => {
      if (input.slot?.slotId) {
        const slotRef = doc(db, "partner_availability", input.slot.slotId);
        const slotSnap = await tx.get(slotRef);
        if (!slotSnap.exists()) {
          throw new Error("The selected time slot no longer exists.");
        }
        const slotData = slotSnap.data() as PartnerAvailabilitySlotRecord;
        if (slotData.status !== "AVAILABLE") {
          throw new Error(
            "This slot was just reserved by another Seeker. Pick another open time slot."
          );
        }
        tx.update(slotRef, {
          status: "HELD",
          heldByRequestId: requestId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(reqRef, requestPayload);
      tx.set(notifRef, notifPayload);
    });
  } catch (err: any) {
    if (
      err instanceof Error &&
      (err.message.includes("just reserved") || err.message.includes("no longer exists"))
    ) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `booking_requests/${requestId}`);
  }

  return {
    ...(requestPayload as unknown as BookingRequestRecord),
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
}

/**
 * Step 4: Automated Partner response (Accept / Propose Alternative / Decline).
 * Releases HELD slot atomically on decline and notifies Seeker in-app.
 */
export async function respondToBookingRequestByPartner(input: {
  request: BookingRequestRecord;
  action: "accept" | "propose" | "decline";
  partnerNote?: string;
  proposedAltDate?: string;
  proposedAltTime?: string;
  proposedAltLocation?: string;
  proposedAltPriceInr?: number;
}): Promise<void> {
  const { request, action } = input;
  const reqRef = doc(db, "booking_requests", request.requestId);

  const nextStatus: BookingRequestStatus =
    action === "accept"
      ? "PARTNER_ACCEPTED"
      : action === "propose"
      ? "AWAITING_SEEKER_APPROVAL"
      : "PARTNER_DECLINED";

  const notifTitle =
    action === "accept"
      ? "Partner accepted your hangout request"
      : action === "propose"
      ? "Partner suggested updated hangout terms"
      : "Partner declined your request";

  const notifBody =
    action === "accept"
      ? `${request.activityTitle} on ${request.requestedDate} at ${request.requestedStartTime} (₹${request.proposedPriceInr}) is ready for your approval.`
      : action === "propose"
      ? `Updated proposal for ${request.activityTitle}: ${
          input.proposedAltDate || request.requestedDate
        } at ${input.proposedAltTime || request.requestedStartTime} · ₹${
          input.proposedAltPriceInr ?? request.proposedPriceInr
        }. Review & approve in your Seeker Workspace.`
      : `Your request for ${request.activityTitle} was declined and any held slot was released.`;

  const { notificationId, payload: notifPayload } = buildNotificationDoc({
    recipientUid: request.seekerUid,
    recipientRole: "seeker",
    type: action === "accept" ? "PAYMENT_REQUIRED" : "PARTNER_PROPOSAL",
    title: notifTitle,
    body: notifBody,
    relatedBookingId: request.requestId,
  });
  const notifRef = doc(db, "notifications", notificationId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error("Booking request not found.");
      }
      const current = reqSnap.data() as BookingRequestRecord;
      if (current.status !== "REQUESTED") {
        throw new Error(`Request is already ${current.status}.`);
      }

      if (action === "decline" && current.slotId) {
        const slotRef = doc(db, "partner_availability", current.slotId);
        const slotSnap = await tx.get(slotRef);
        if (slotSnap.exists() && slotSnap.data()?.status === "HELD") {
          tx.update(slotRef, {
            status: "AVAILABLE",
            heldByRequestId: "",
            updatedAt: serverTimestamp(),
          });
        }
      }

      const updateData: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };
      if (input.partnerNote?.trim()) {
        updateData.partnerNote = clampString(input.partnerNote, 300);
      }
      if (action === "propose") {
        if (input.proposedAltDate) {
          updateData.proposedAltDate = input.proposedAltDate.slice(0, 10);
        }
        if (input.proposedAltTime) {
          updateData.proposedAltTime = input.proposedAltTime.slice(0, 5);
        }
        if (input.proposedAltLocation?.trim()) {
          updateData.proposedAltLocation = clampString(input.proposedAltLocation, 160);
        }
        if (
          input.proposedAltPriceInr !== undefined &&
          !Number.isNaN(Number(input.proposedAltPriceInr))
        ) {
          updateData.proposedAltPriceInr = Math.max(
            0,
            Math.round(Number(input.proposedAltPriceInr))
          );
        }
      }

      tx.update(reqRef, updateData);
      tx.set(notifRef, notifPayload);
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `booking_requests/${request.requestId}`
    );
  }
}

/**
 * Steps 5–7: Seeker reviews final terms and either approves (moves to PAYMENT_PENDING)
 * or cancels (moves to CANCELLED and atomically frees HELD slot).
 */
export async function respondToProposalBySeeker(input: {
  request: BookingRequestRecord;
  decision: "approve" | "cancel";
  seekerNote?: string;
}): Promise<void> {
  const { request, decision } = input;
  const reqRef = doc(db, "booking_requests", request.requestId);
  const nextStatus: BookingRequestStatus =
    decision === "approve" ? "PAYMENT_PENDING" : "CANCELLED";

  const { notificationId, payload: notifPayload } = buildNotificationDoc({
    recipientUid: request.partnerUid,
    recipientRole: "partner",
    type: decision === "approve" ? "PAYMENT_REQUIRED" : "PARTNER_PROPOSAL",
    title:
      decision === "approve"
        ? "Seeker approved booking terms"
        : "Seeker cancelled booking request",
    body:
      decision === "approve"
        ? `Terms approved for ${request.activityTitle}. Booking is awaiting payment verification.`
        : `Seeker cancelled ${request.activityTitle}. Any held availability slot is now open again.`,
    relatedBookingId: request.requestId,
  });
  const notifRef = doc(db, "notifications", notificationId);

  try {
    await runTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error("Booking request not found.");
      }
      const current = reqSnap.data() as BookingRequestRecord;

      if (decision === "approve") {
        if (
          current.status !== "PARTNER_ACCEPTED" &&
          current.status !== "AWAITING_SEEKER_APPROVAL"
        ) {
          throw new Error("Wait for the Partner to accept or propose terms first.");
        }
      } else if (
        current.status !== "REQUESTED" &&
        current.status !== "PARTNER_ACCEPTED" &&
        current.status !== "AWAITING_SEEKER_APPROVAL"
      ) {
        throw new Error(`Cannot cancel a request in ${current.status} state.`);
      }

      if (decision === "cancel" && current.slotId) {
        const slotRef = doc(db, "partner_availability", current.slotId);
        const slotSnap = await tx.get(slotRef);
        if (slotSnap.exists() && slotSnap.data()?.status === "HELD") {
          tx.update(slotRef, {
            status: "AVAILABLE",
            heldByRequestId: "",
            updatedAt: serverTimestamp(),
          });
        }
      }

      const updateData: Record<string, unknown> = {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      };
      if (input.seekerNote?.trim()) {
        updateData.seekerNote = clampString(input.seekerNote, 300);
      }

      tx.update(reqRef, updateData);
      tx.set(notifRef, notifPayload);
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `booking_requests/${request.requestId}`
    );
  }
}
