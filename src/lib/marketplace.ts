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
  auth,
  clampDurationMinutes,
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
  durationMinutes: number;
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
  vibeTags?: string[];
  comment: string;
  status: "published" | "flagged" | "hidden";
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface HangoutFeedbackRecord {
  feedbackId: string;
  bookingId: string;
  authorUid: string;
  authorName: string;
  authorRole: "seeker" | "partner";
  recipientUid: string;
  recipientName: string;
  partnerId: string;
  blueLights: number;
  vibeTags?: string[];
  comment: string;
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
  durationMinutes: number;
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
    durationMinutes: clampDurationMinutes(input.durationMinutes),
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
  partnerName?: string;
  seekerName?: string;
  proposedAltDate?: string;
  proposedAltTime?: string;
  proposedAltLocation?: string;
  proposedAltPriceInr?: number;
}): Promise<void> {
  const { request, action } = input;
  const reqRef = doc(db, "booking_requests", request.requestId);
  const cleanThreadId = normalizeDocId(request.requestId);
  const chatRef = doc(db, "hangout_chats", cleanThreadId);

  const nextStatus: BookingRequestStatus =
    action === "accept"
      ? "PARTNER_ACCEPTED"
      : action === "propose"
      ? "AWAITING_SEEKER_APPROVAL"
      : "PARTNER_DECLINED";

  const notifTitle =
    action === "accept"
      ? "Partner accepted! Live chat is now open"
      : action === "propose"
      ? "Partner suggested updated hangout terms"
      : "Partner declined your request";

  const notifBody =
    action === "accept"
      ? `${request.activityTitle} on ${request.requestedDate} at ${request.requestedStartTime} (₹${request.proposedPriceInr}) is accepted! Partner photo unlocked & 1-on-1 chat is now open to plan your meetup.`
      : action === "propose"
      ? `Updated proposal for ${request.activityTitle}: ${
          input.proposedAltDate || request.requestedDate
        } at ${input.proposedAltTime || request.requestedStartTime} · ₹${
          input.proposedAltPriceInr ?? request.proposedPriceInr
        }. Open chat or approve in your Seeker Workspace.`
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

      const slotRef =
        action === "decline" && current.slotId
          ? doc(db, "partner_availability", current.slotId)
          : null;
      const slotSnap = slotRef ? await tx.get(slotRef) : null;

      const callerUid = auth.currentUser?.uid;
      const cleanSeekerUid = normalizeDocId(current.seekerUid);
      const cleanPartnerUid = normalizeDocId(current.partnerUid);
      const shouldEnsureChat =
        (action === "accept" || action === "propose") &&
        Boolean(callerUid) &&
        (callerUid === cleanPartnerUid || callerUid === cleanSeekerUid) &&
        cleanSeekerUid !== cleanPartnerUid;
      const chatSnap = shouldEnsureChat ? await tx.get(chatRef) : null;

      if (slotRef && slotSnap?.exists() && slotSnap.data()?.status === "HELD") {
        tx.update(slotRef, {
          status: "AVAILABLE",
          heldByRequestId: "",
          updatedAt: serverTimestamp(),
        });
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

      if (shouldEnsureChat && chatSnap && !chatSnap.exists()) {
        const safeSeekerName = clampString(
          input.seekerName || "Hangout Seeker",
          FIELD_LIMITS.NAME_MAX
        );
        const safePartnerName = clampString(
          input.partnerName || "Verified Partner",
          FIELD_LIMITS.NAME_MAX
        );
        const safeActivity = clampString(
          (current.activityTitle || "Happy Hangout").length >= 2
            ? current.activityTitle
            : "Happy Hangout",
          FIELD_LIMITS.EXPERIENCE_MAX
        );
        tx.set(chatRef, {
          threadId: cleanThreadId,
          seekerUid: cleanSeekerUid,
          partnerUid: cleanPartnerUid,
          seekerName: safeSeekerName.length >= 2 ? safeSeekerName : "Hangout Seeker",
          partnerName: safePartnerName.length >= 2 ? safePartnerName : "Verified Partner",
          activityTitle: safeActivity,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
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
        current.status !== "AWAITING_SEEKER_APPROVAL" &&
        current.status !== "PAYMENT_PENDING"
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

/**
 * Step 11: Partner marks an active CONFIRMED / checked_in / accepted hangout as COMPLETED
 * and atomically increments their partner_profiles.completedCount.
 */
export async function completeBookingByPartner(input: {
  bookingId: string;
  partnerId: string;
  nextStatus: "checked_in" | "COMPLETED";
}): Promise<void> {
  const bkRef = doc(db, "bookings", input.bookingId);
  const partnerRef = doc(db, "partner_profiles", input.partnerId);

  try {
    await runTransaction(db, async (tx) => {
      const bkSnap = await tx.get(bkRef);
      if (!bkSnap.exists()) throw new Error("Booking not found.");
      const partnerSnap =
        input.nextStatus === "COMPLETED" ? await tx.get(partnerRef) : null;

      tx.update(bkRef, {
        status: input.nextStatus,
        updatedAt: serverTimestamp(),
      });

      if (input.nextStatus === "COMPLETED" && partnerSnap?.exists()) {
        const prevCount = Number(partnerSnap.data()?.completedCount || 0);
        tx.update(partnerRef, {
          completedCount: prevCount + 1,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${input.bookingId}`);
  }
}

/**
 * Step 12: Verified Seeker submits a 1-to-1 post-completion review and atomically updates Partner ratingAvg & reviewCount.
 */
function sanitizeVibeTags(tags?: string[]): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const raw of tags) {
    const trimmed = clampString(String(raw || ""), 48);
    if (trimmed.length >= 2 && !seen.has(trimmed)) {
      seen.add(trimmed);
      clean.push(trimmed);
      if (clean.length >= 5) break;
    }
  }
  return clean;
}

export async function submitBookingReview(input: {
  bookingId: string;
  seekerUid: string;
  seekerName: string;
  partnerUid: string;
  partnerId: string;
  rating: number;
  vibeTags?: string[];
  comment: string;
}): Promise<string> {
  const reviewId = normalizeDocId(`rev_${input.bookingId}`);
  const cleanComment = clampString(input.comment, FIELD_LIMITS.REVIEW_COMMENT_MAX);
  if (cleanComment.length < 3) {
    throw new Error("Please write at least 3 characters in your Blue Light feedback.");
  }
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating)));
  const safeVibeTags = sanitizeVibeTags(input.vibeTags);
  const safeSeekerName = clampString(
    input.seekerName && input.seekerName.trim().length >= 2
      ? input.seekerName
      : "Verified Seeker",
    FIELD_LIMITS.NAME_MAX
  );

  const reviewRef = doc(db, "reviews", reviewId);
  const partnerRef = doc(db, "partner_profiles", input.partnerId);

  const reviewPayload: Record<string, unknown> = {
    reviewId,
    bookingId: normalizeDocId(input.bookingId),
    seekerUid: normalizeDocId(input.seekerUid),
    seekerName: safeSeekerName,
    partnerUid: normalizeDocId(input.partnerUid),
    partnerId: normalizeDocId(input.partnerId),
    rating: safeRating,
    comment: cleanComment,
    status: "published",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safeVibeTags.length > 0) {
    reviewPayload.vibeTags = safeVibeTags;
  }

  try {
    await runTransaction(db, async (tx) => {
      const existingRev = await tx.get(reviewRef);
      if (existingRev.exists()) {
        throw new Error("You have already sent Blue Light feedback for this hangout.");
      }

      const isPlatformDemoPartner = input.partnerUid.startsWith("platform_partner_");
      const partnerSnap = isPlatformDemoPartner ? null : await tx.get(partnerRef);
      if (partnerSnap && partnerSnap.exists()) {
        const pData = partnerSnap.data() as PartnerProfileRecord;
        const prevCount = Number(pData.reviewCount || 0);
        const prevAvg = Number(pData.ratingAvg || 5);
        const newCount = prevCount + 1;
        const newAvg =
          prevCount === 0
            ? safeRating
            : Number(((prevAvg * prevCount + safeRating) / newCount).toFixed(2));
        tx.update(partnerRef, {
          ratingAvg: Math.max(1, Math.min(5, newAvg)),
          reviewCount: newCount,
          lastReviewId: reviewId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(reviewRef, reviewPayload);
    });
    return reviewId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${reviewId}`);
  }
}

/**
 * Step 12b: Hangout Partner submits 1–5 Blue Lights post-hangout feedback on a completed hangout.
 */
export async function submitPartnerHangoutFeedback(input: {
  bookingId: string;
  partnerUid: string;
  partnerName: string;
  partnerId: string;
  seekerUid: string;
  seekerName: string;
  blueLights: number;
  vibeTags?: string[];
  comment: string;
}): Promise<string> {
  const feedbackId = normalizeDocId(`fb_partner_${input.bookingId}`);
  const cleanComment = clampString(input.comment, FIELD_LIMITS.REVIEW_COMMENT_MAX);
  if (cleanComment.length < 3) {
    throw new Error("Please write at least 3 characters in your Blue Light feedback.");
  }
  const safeLights = Math.max(1, Math.min(5, Math.round(input.blueLights)));
  const safeVibeTags = sanitizeVibeTags(input.vibeTags);
  const safeAuthorName = clampString(
    input.partnerName && input.partnerName.trim().length >= 2
      ? input.partnerName
      : "Hangout Partner",
    FIELD_LIMITS.NAME_MAX
  );
  const safeRecipientName = clampString(
    input.seekerName && input.seekerName.trim().length >= 2
      ? input.seekerName
      : "Hangout Seeker",
    FIELD_LIMITS.NAME_MAX
  );

  const feedbackRef = doc(db, "hangout_feedback", feedbackId);
  const fbPayload: Record<string, unknown> = {
    feedbackId,
    bookingId: normalizeDocId(input.bookingId),
    authorUid: normalizeDocId(input.partnerUid),
    authorName: safeAuthorName,
    authorRole: "partner",
    recipientUid: normalizeDocId(input.seekerUid),
    recipientName: safeRecipientName,
    partnerId: normalizeDocId(input.partnerId),
    blueLights: safeLights,
    comment: cleanComment,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (safeVibeTags.length > 0) {
    fbPayload.vibeTags = safeVibeTags;
  }

  try {
    await runTransaction(db, async (tx) => {
      const existing = await tx.get(feedbackRef);
      if (existing.exists()) {
        throw new Error("You have already sent Blue Light feedback for this hangout.");
      }
      tx.set(feedbackRef, fbPayload);
    });
    return feedbackId;
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `hangout_feedback/${feedbackId}`
    );
  }
}

export function subscribePartnerSubmittedFeedback(
  partnerUid: string,
  onData: (rows: HangoutFeedbackRecord[]) => void
) {
  const q = query(
    collection(db, "hangout_feedback"),
    where("authorUid", "==", partnerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as HangoutFeedbackRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "hangout_feedback")
  );
}

export function subscribeSeekerReceivedFeedback(
  seekerUid: string,
  onData: (rows: HangoutFeedbackRecord[]) => void
) {
  const q = query(
    collection(db, "hangout_feedback"),
    where("recipientUid", "==", seekerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as HangoutFeedbackRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "hangout_feedback")
  );
}

export function subscribeSeekerReviews(
  seekerUid: string,
  onData: (reviews: ReviewRecord[]) => void
) {
  const q = query(collection(db, "reviews"), where("seekerUid", "==", seekerUid));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as ReviewRecord));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "reviews")
  );
}

export function subscribeAllReviewsForAdmin(
  onData: (reviews: ReviewRecord[]) => void
) {
  const q = query(collection(db, "reviews"));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as ReviewRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "reviews")
  );
}

export async function moderateReviewByAdmin(
  reviewId: string,
  status: "published" | "flagged" | "hidden"
): Promise<void> {
  const { updateDoc } = await import("firebase/firestore");
  try {
    await updateDoc(doc(db, "reviews", reviewId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `reviews/${reviewId}`);
  }
}

export function subscribeAllBookingRequestsForAdmin(
  onData: (rows: BookingRequestRecord[]) => void
) {
  return onSnapshot(
    collection(db, "booking_requests"),
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as BookingRequestRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "booking_requests")
  );
}

export async function sendAdminBroadcastNotification(input: {
  recipientUids: { uid: string; role: "seeker" | "partner" | "admin" }[];
  title: string;
  body: string;
}): Promise<number> {
  const { setDoc } = await import("firebase/firestore");
  let sent = 0;
  for (const target of input.recipientUids) {
    const { notificationId, payload } = buildNotificationDoc({
      recipientUid: target.uid,
      recipientRole: target.role,
      type: "ADMIN_BROADCAST",
      title: input.title,
      body: input.body,
    });
    await setDoc(doc(db, "notifications", notificationId), payload);
    sent += 1;
  }
  return sent;
}

