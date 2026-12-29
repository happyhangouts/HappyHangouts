import {
  Timestamp,
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  DurationKey,
  FIELD_LIMITS,
  OperationType,
  auth,
  clampDurationMinutes,
  clampString,
  db,
  formatDurationLabel,
  handleFirestoreError,
  minutesToDurationKey,
  normalizeDocId,
} from "./firebase";
import { BookingRequestRecord } from "./marketplace";
import { buildNotificationDoc } from "./notifications";
import { UserProfile } from "../contexts/AuthContext";
import { BookingRecord } from "./bookings";
import { safeFetchJson } from "./http";
import { logAdminAction } from "./adminLogs";

export type PaymentStatus =
  | "INITIATED"
  | "AUTHORIZED"
  | "CAPTURED"
  | "FAILED"
  | "REFUND_PENDING"
  | "REFUNDED";

export type PayoutStatus = "PENDING" | "SETTLED";

export interface PaymentRecord {
  paymentId: string;
  bookingId: string;
  requestId?: string;
  seekerUid: string;
  partnerUid: string;
  gateway: "razorpay" | "stripe";
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  amountInr: number;
  platformFeeInr: number;
  partnerPayoutInr: number;
  currency: "INR";
  status: PaymentStatus;
  payoutStatus: PayoutStatus;
  refundAmountInr?: number;
  refundReason?: string;
  verifiedAt?: Timestamp;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PaymentGatewayConfig {
  gatewayMode: "razorpay" | "stripe" | "server_verified";
  razorpayKeyId?: string;
  currency: "INR";
  instantCheckoutEnabled: boolean;
}

export interface ServerOrderResponse {
  gateway: "razorpay" | "stripe";
  mode: "razorpay_live" | "stripe_live" | "server_verified";
  gatewayOrderId: string;
  orderNonce: string;
  razorpayKeyId?: string;
  stripeClientSecret?: string;
  baseAmountInr?: number;
  platformFeeBaseInr?: number;
  gstOnPlatformFeeInr?: number;
  platformFeeInr?: number;
  partnerPayoutInr?: number;
  amountInr: number;
  currency: "INR";
}

export interface VerifiedPaymentResponse {
  verified: boolean;
  gateway: "razorpay" | "stripe";
  gatewayOrderId: string;
  gatewayPaymentId: string;
  baseAmountInr?: number;
  platformFeeBaseInr?: number;
  gstOnPlatformFeeInr?: number;
  amountInr: number;
  platformFeeInr: number;
  partnerPayoutInr: number;
  verificationDigest: string;
  verifiedAt: string;
}

async function getBearerHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error("Please sign in to complete payment verification.");
  }
  const token = await user.getIdToken();
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchPaymentGatewayConfig(): Promise<PaymentGatewayConfig> {
  const res = await safeFetchJson<PaymentGatewayConfig>("/api/payments/config");
  if (!res.ok || !res.data) {
    return {
      gatewayMode: "server_verified",
      currency: "INR",
      instantCheckoutEnabled: true,
    };
  }
  return res.data;
}

export async function createServerPaymentOrder(input: {
  requestId: string;
  bookingId: string;
  partnerUid: string;
  partnerId: string;
  amountInr: number;
  durationMinutes: number;
  preferredGateway?: "razorpay" | "stripe";
}): Promise<ServerOrderResponse> {
  const headers = await getBearerHeaders();
  const res = await safeFetchJson<ServerOrderResponse>("/api/payments/create-order", {
    method: "POST",
    headers,
    body: JSON.stringify(input),
  });
  if (!res.ok || !res.data) {
    throw new Error(res.errorMessage || "Failed to initialize payment order.");
  }
  return res.data;
}

function durationMinutesToMeta(mins: number): {
  durationKey: DurationKey;
  durationLabel: string;
} {
  const safeMins = clampDurationMinutes(mins);
  return {
    durationKey: minutesToDurationKey(safeMins),
    durationLabel: formatDurationLabel(safeMins),
  };
}

/**
 * Steps 7–10 of Marketplace Booking Lifecycle:
 * 1. Verifies payment server-side via /api/payments/verify (returns gateway verification + 100% partner / 10% platform fee + 18% GST on fee).
 * 2. Atomically inside Firestore runTransaction:
 *    - Upgrades booking_requests/{requestId} from PAYMENT_PENDING -> CONFIRMED
 *    - Transitions held partner_availability/{slotId} from HELD -> BOOKED (prevents double booking)
 *    - Creates bookings/{bookingId} as CONFIRMED with Happy Key PIN
 *    - Creates payments/{paymentId} as CAPTURED (payoutStatus: PENDING)
 *    - Dispatches BOOKING_CONFIRMED notifications to both Seeker and Partner
 */
export async function verifyAndConfirmBookingPayment(input: {
  request: BookingRequestRecord;
  bookingId: string;
  partnerName: string;
  seekerProfile: UserProfile;
  gatewayOrderId: string;
  orderNonce: string;
  amountInr: number;
  paymentMethod?: "upi" | "card";
  gatewayPaymentId?: string;
  razorpaySignature?: string;
}): Promise<{ bookingId: string; paymentId: string; happyKeyPin: string }> {
  const headers = await getBearerHeaders();
  const verifyRes = await safeFetchJson<VerifiedPaymentResponse & { error?: string }>(
    "/api/payments/verify",
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        razorpaySignature: input.razorpaySignature,
        orderNonce: input.orderNonce,
        requestId: input.request.requestId,
        bookingId: input.bookingId,
        amountInr: input.amountInr,
        paymentMethod: input.paymentMethod || "upi",
      }),
    }
  );

  const verified = verifyRes.data;
  if (!verifyRes.ok || !verified?.verified) {
    throw new Error(verifyRes.errorMessage || "Server rejected payment verification.");
  }

  const bookingId = normalizeDocId(input.bookingId);
  const paymentId = normalizeDocId(
    `pay_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const happyKeyPin = `HH-${Math.floor(1000 + Math.random() * 9000)}`;
  const { durationKey, durationLabel } = durationMinutesToMeta(
    input.request.durationMinutes
  );

  const finalDate =
    input.request.proposedAltDate || input.request.requestedDate;
  const finalTime =
    input.request.proposedAltTime || input.request.requestedStartTime;
  const finalVenue = clampString(
    input.request.proposedAltLocation ||
      input.request.location ||
      "Delhi NCR Hub",
    FIELD_LIMITS.VENUE_MAX
  );

  const cleanPhone =
    input.seekerProfile.phone.replace(/[^\d+]/g, "").slice(0, 20) ||
    "9876543210";

  const bookingPayload: Record<string, unknown> = {
    bookingId,
    requestId: input.request.requestId,
    paymentId,
    seekerUid: normalizeDocId(input.seekerProfile.uid),
    seekerName: clampString(
      input.seekerProfile.name || "Verified Seeker",
      FIELD_LIMITS.NAME_MAX
    ),
    seekerPhone: cleanPhone.length >= 10 ? cleanPhone : "9876543210",
    seekerEmail: clampString(
      input.seekerProfile.email || auth.currentUser?.email || "member@happyhangouts.life",
      FIELD_LIMITS.EMAIL_MAX
    ),
    seekerGender: input.seekerProfile.gender || "other",
    partnerId: normalizeDocId(input.request.partnerId),
    partnerUid: normalizeDocId(input.request.partnerUid),
    partnerName: clampString(
      input.partnerName || "Verified Partner",
      FIELD_LIMITS.NAME_MAX
    ),
    activityId: normalizeDocId(input.request.categoryId || "rackets").slice(0, 64),
    experienceTitle: clampString(
      input.request.activityTitle.length >= 4
        ? input.request.activityTitle
        : `${input.request.activityTitle} Hangout`,
      FIELD_LIMITS.EXPERIENCE_MAX
    ),
    venue: finalVenue.length >= 3 ? finalVenue : "Gurugram Public Hub",
    dayLabel: clampString(finalDate, 60),
    startHour: clampString(finalTime, 30),
    slotLabel: clampString(`${finalDate} ${finalTime} IST`, 60),
    durationKey,
    durationLabel,
    standardPriceInr: verified.baseAmountInr ?? verified.partnerPayoutInr,
    chargedPriceInr: verified.amountInr,
    isFirstFree: false,
    partnerPayoutInr: verified.partnerPayoutInr,
    platformFeeInr: verified.platformFeeInr,
    womenOnly: Boolean(
      input.request.womenOnlyRequested && input.seekerProfile.gender === "female"
    ),
    womenOnlyConfirmed: Boolean(
      input.request.womenOnlyRequested && input.seekerProfile.gender === "female"
    ),
    advanceRuleAck: true,
    happyKeyPin,
    status: "CONFIRMED",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (input.request.slotId) {
    bookingPayload.slotId = normalizeDocId(input.request.slotId);
  }

  const paymentPayload: Record<string, unknown> = {
    paymentId,
    bookingId,
    requestId: input.request.requestId,
    seekerUid: normalizeDocId(input.seekerProfile.uid),
    partnerUid: normalizeDocId(input.request.partnerUid),
    gateway: verified.gateway,
    gatewayOrderId: clampString(verified.gatewayOrderId, 140),
    gatewayPaymentId: clampString(verified.gatewayPaymentId, 140),
    amountInr: verified.amountInr,
    platformFeeInr: verified.platformFeeInr,
    partnerPayoutInr: verified.partnerPayoutInr,
    currency: "INR",
    status: "CAPTURED",
    payoutStatus: "PENDING",
    verifiedAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const { notificationId: seekerNotifId, payload: seekerNotif } =
    buildNotificationDoc({
      recipientUid: input.seekerProfile.uid,
      recipientRole: "seeker",
      type: "BOOKING_CONFIRMED",
      title: `Booking Confirmed · PIN ${happyKeyPin}`,
      body: `Payment of ₹${verified.amountInr} verified for ${input.request.activityTitle} on ${finalDate} at ${finalTime} IST. Share Happy Key ${happyKeyPin} at meetup.`,
      relatedBookingId: bookingId,
    });

  const { notificationId: partnerNotifId, payload: partnerNotif } =
    buildNotificationDoc({
      recipientUid: input.request.partnerUid,
      recipientRole: "partner",
      type: "BOOKING_CONFIRMED",
      title: "Confirmed Booking & Slot Locked",
      body: `${input.seekerProfile.name} completed verified payment for ${input.request.activityTitle} on ${finalDate} at ${finalTime} IST.`,
      relatedBookingId: bookingId,
    });

  try {
    await runTransaction(db, async (tx) => {
      const reqRef = doc(db, "booking_requests", input.request.requestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) {
        throw new Error("Booking request no longer exists.");
      }
      const reqData = reqSnap.data() as BookingRequestRecord;
      if (reqData.status !== "PAYMENT_PENDING") {
        throw new Error(`Request status is ${reqData.status}, cannot confirm payment.`);
      }

      if (reqData.slotId) {
        const slotRef = doc(db, "partner_availability", reqData.slotId);
        const slotSnap = await tx.get(slotRef);
        if (!slotSnap.exists()) {
          throw new Error("Reserved time slot no longer exists.");
        }
        const slotData = slotSnap.data();
        if (
          slotData?.status !== "HELD" ||
          slotData?.heldByRequestId !== input.request.requestId
        ) {
          throw new Error(
            "This availability slot is no longer held for your request."
          );
        }
        tx.update(slotRef, {
          status: "BOOKED",
          bookingId,
          updatedAt: serverTimestamp(),
        });
      }

      tx.update(reqRef, {
        status: "CONFIRMED",
        bookingId,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, "bookings", bookingId), bookingPayload);
      tx.set(doc(db, "payments", paymentId), paymentPayload);
      tx.set(doc(db, "notifications", seekerNotifId), seekerNotif);
      tx.set(doc(db, "notifications", partnerNotifId), partnerNotif);
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `payments/${paymentId}`);
  }

  return { bookingId, paymentId, happyKeyPin };
}

/**
 * Seeker cancels a CONFIRMED booking -> moves booking & payment to REFUND_PENDING,
 * releases BOOKED slot back to AVAILABLE, and notifies Partner.
 */
export async function requestBookingRefundBySeeker(input: {
  booking: BookingRecord;
  reason: string;
}): Promise<void> {
  const { booking } = input;
  const cleanReason =
    clampString(input.reason, FIELD_LIMITS.CANCEL_REASON_MAX) ||
    "Cancelled by Seeker (>=1h prior)";

  if (!booking.paymentId) {
    throw new Error("No payment record linked to this booking.");
  }

  const { notificationId, payload: partnerNotif } = buildNotificationDoc({
    recipientUid: booking.partnerUid,
    recipientRole: "partner",
    type: "REFUND_UPDATE",
    title: "Confirmed Hangout Cancelled by Seeker",
    body: `${booking.seekerName} cancelled ${booking.experienceTitle} (${booking.dayLabel} ${booking.startHour}). Slot reopened if linked.`,
    relatedBookingId: booking.bookingId,
  });

  try {
    await runTransaction(db, async (tx) => {
      const bkRef = doc(db, "bookings", booking.bookingId);
      const bkSnap = await tx.get(bkRef);
      if (!bkSnap.exists()) throw new Error("Booking not found.");
      const bkData = bkSnap.data() as BookingRecord;
      if (bkData.status !== "CONFIRMED") {
        throw new Error(`Booking is ${bkData.status}, refund request requires CONFIRMED.`);
      }

      const payRef = doc(db, "payments", booking.paymentId!);
      const paySnap = await tx.get(payRef);
      if (!paySnap.exists()) throw new Error("Linked payment record not found.");
      const payData = paySnap.data() as PaymentRecord;
      if (payData.status !== "CAPTURED") {
        throw new Error(`Payment is ${payData.status}, cannot move to REFUND_PENDING.`);
      }

      if (bkData.slotId) {
        const slotRef = doc(db, "partner_availability", bkData.slotId);
        const slotSnap = await tx.get(slotRef);
        if (slotSnap.exists() && slotSnap.data()?.status === "BOOKED") {
          tx.update(slotRef, {
            status: "AVAILABLE",
            bookingId: "",
            heldByRequestId: "",
            updatedAt: serverTimestamp(),
          });
        }
      }

      const sessionRef = doc(db, "hangout_sessions", booking.bookingId);
      const sessionSnap = await tx.get(sessionRef);
      if (sessionSnap.exists()) {
        const sStatus = sessionSnap.data()?.status;
        if (sStatus !== "COMPLETED" && sStatus !== "CANCELLED") {
          tx.update(sessionRef, {
            status: "CANCELLED",
            blueLightActive: false,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(bkRef, {
        status: "REFUND_PENDING",
        cancelReason: cleanReason,
        cancelledBy: "seeker",
        updatedAt: serverTimestamp(),
      });

      tx.update(payRef, {
        status: "REFUND_PENDING",
        refundAmountInr: payData.amountInr,
        refundReason: cleanReason,
        updatedAt: serverTimestamp(),
      });

      tx.set(doc(db, "notifications", notificationId), partnerNotif);
    });

    try {
      const headers = await getBearerHeaders();
      await fetch("/api/hangout-sessions/cancel", {
        method: "POST",
        headers,
        body: JSON.stringify({
          bookingId: booking.bookingId,
          seekerUid: booking.seekerUid,
          partnerUid: booking.partnerUid,
        }),
      });
    } catch {
      // Non-blocking server cache invalidation
    }
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `bookings/${booking.bookingId}`
    );
  }
}

export async function settlePartnerPayoutByAdmin(
  payment: PaymentRecord
): Promise<void> {
  try {
    await updateDoc(doc(db, "payments", payment.paymentId), {
      payoutStatus: "SETTLED",
      updatedAt: serverTimestamp(),
    });

    const { notificationId, payload } = buildNotificationDoc({
      recipientUid: payment.partnerUid,
      recipientRole: "partner",
      type: "ADMIN_BROADCAST",
      title: `Payout Settled: ₹${payment.partnerPayoutInr}`,
      body: `Your partner payout of ₹${payment.partnerPayoutInr} for booking ${payment.bookingId} has been marked SETTLED.`,
      relatedBookingId: payment.bookingId,
    });
    await runTransaction(db, async (tx) => {
      tx.set(doc(db, "notifications", notificationId), payload);
    });

    await logAdminAction({
      action: "SETTLE_PARTNER_PAYOUT",
      targetCollection: "payments",
      targetId: payment.paymentId,
      details: `Settled ₹${payment.partnerPayoutInr} to partner ${payment.partnerUid} (booking ${payment.bookingId})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.paymentId}`);
  }
}

export async function resolveRefundByAdmin(
  payment: PaymentRecord,
  decision: "refund" | "reject"
): Promise<void> {
  try {
    if (decision === "refund" && payment.gatewayPaymentId) {
      const headers = await getBearerHeaders();
      await fetch("/api/payments/refund", {
        method: "POST",
        headers,
        body: JSON.stringify({
          gateway: payment.gateway,
          gatewayPaymentId: payment.gatewayPaymentId,
          amountInr: payment.refundAmountInr ?? payment.amountInr,
          reason: payment.refundReason || "Admin approved refund",
        }),
      });
    }

    const nextPaymentStatus: PaymentStatus =
      decision === "refund" ? "REFUNDED" : "CAPTURED";
    const nextBookingStatus = decision === "refund" ? "CANCELLED" : "CONFIRMED";

    const { notificationId, payload: seekerNotif } = buildNotificationDoc({
      recipientUid: payment.seekerUid,
      recipientRole: "seeker",
      type: "REFUND_UPDATE",
      title:
        decision === "refund"
          ? `Refund Processed: ₹${payment.refundAmountInr ?? payment.amountInr}`
          : "Refund Request Reviewed",
      body:
        decision === "refund"
          ? `Your refund of ₹${
              payment.refundAmountInr ?? payment.amountInr
            } for booking ${payment.bookingId} has been processed.`
          : `Your refund request for booking ${payment.bookingId} was closed; booking remains active.`,
      relatedBookingId: payment.bookingId,
    });

    await runTransaction(db, async (tx) => {
      tx.update(doc(db, "payments", payment.paymentId), {
        status: nextPaymentStatus,
        updatedAt: serverTimestamp(),
      });
      tx.update(doc(db, "bookings", payment.bookingId), {
        status: nextBookingStatus,
        updatedAt: serverTimestamp(),
      });
      tx.set(doc(db, "notifications", notificationId), seekerNotif);
    });

    await logAdminAction({
      action: decision === "refund" ? "PROCESS_REFUND" : "DENY_REFUND",
      targetCollection: "payments",
      targetId: payment.paymentId,
      details: `${decision.toUpperCase()} ₹${payment.amountInr} for booking ${payment.bookingId}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `payments/${payment.paymentId}`);
  }
}

export function subscribeSeekerPayments(
  seekerUid: string,
  onData: (rows: PaymentRecord[]) => void
) {
  const q = query(
    collection(db, "payments"),
    where("seekerUid", "==", seekerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PaymentRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "payments")
  );
}

export function subscribePartnerPayments(
  partnerUid: string,
  onData: (rows: PaymentRecord[]) => void
) {
  const q = query(
    collection(db, "payments"),
    where("partnerUid", "==", partnerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PaymentRecord)
        .sort(
          (a, b) =>
            (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)
        );
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "payments")
  );
}

export function subscribeAllPayments(onData: (rows: PaymentRecord[]) => void) {
  const q = query(collection(db, "payments"), orderBy("createdAt", "desc"));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as PaymentRecord));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "payments")
  );
}
