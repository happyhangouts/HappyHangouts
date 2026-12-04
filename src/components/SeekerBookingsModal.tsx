import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  CreditCard,
  MapPin,
  MessageCircle,
  Receipt,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { formatDurationLabel } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import {
  BookingRecord,
  isPartnerPhotoUnlocked,
  subscribeSeekerBookings,
  updateBookingStatus,
} from "../lib/bookings";
import {
  BookingRequestRecord,
  ReviewRecord,
  respondToProposalBySeeker,
  subscribeApprovedPartners,
  subscribeSeekerBookingRequests,
  subscribeSeekerReviews,
} from "../lib/marketplace";
import {
  PaymentRecord,
  requestBookingRefundBySeeker,
  subscribeSeekerPayments,
} from "../lib/payments";
import { PartnerProfileRecord } from "../lib/partners";
import { NotificationRecord, subscribeMyNotifications } from "../lib/notifications";
import {
  HangoutSessionRecord,
  isBookingEligibleForMeeting,
  subscribeMyHangoutSessions,
} from "../lib/hangoutSessions";
import NotificationsCenter from "./NotificationsCenter";
import PaymentCheckoutModal from "./PaymentCheckoutModal";
import ReviewModal from "./ReviewModal";
import BlueLightTrustStrip from "./BlueLightTrustStrip";
import MeetingVerificationCard from "./MeetingVerificationCard";
import MergingHandsAnimationModal from "./MergingHandsAnimationModal";
import ActiveHangoutModal from "./ActiveHangoutModal";
import HangoutChatDrawer, {
  HangoutChatContext,
  HangoutChatPartnerInfo,
} from "./HangoutChatDrawer";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { getCanonicalChatThreadId } from "../lib/chat";
import { audio } from "../utils/audio";

interface SeekerBookingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SeekerBookingsModal({
  isOpen,
  onClose,
}: SeekerBookingsModalProps) {
  const { firebaseUser, userProfile } = useAuth();
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [requests, setRequests] = useState<BookingRequestRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [myReviews, setMyReviews] = useState<ReviewRecord[]>([]);
  const [partners, setPartners] = useState<PartnerProfileRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [cancelMessage, setCancelMessage] = useState<string | null>(null);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [checkoutRequest, setCheckoutRequest] =
    useState<BookingRequestRecord | null>(null);
  const [reviewBooking, setReviewBooking] = useState<BookingRecord | null>(null);
  const [hangoutSessions, setHangoutSessions] = useState<HangoutSessionRecord[]>(
    []
  );
  const [activeHangoutPair, setActiveHangoutPair] = useState<{
    booking: BookingRecord;
    session: HangoutSessionRecord;
  } | null>(null);
  const [handsIntroPair, setHandsIntroPair] = useState<{
    booking: BookingRecord;
    session: HangoutSessionRecord;
  } | null>(null);
  const [activeChat, setActiveChat] = useState<HangoutChatContext | null>(null);
  const seenActivationIdsRef = useRef<Set<string>>(new Set());
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (!isOpen || !firebaseUser) return;
    const unsubBookings = subscribeSeekerBookings(firebaseUser.uid, setBookings);
    const unsubReqs = subscribeSeekerBookingRequests(firebaseUser.uid, setRequests);
    const unsubPay = subscribeSeekerPayments(firebaseUser.uid, setPayments);
    const unsubRevs = subscribeSeekerReviews(firebaseUser.uid, setMyReviews);
    const unsubPartners = subscribeApprovedPartners(setPartners);
    const unsubNotifs = subscribeMyNotifications(firebaseUser.uid, setNotifications);
    const unsubSessions = subscribeMyHangoutSessions(
      firebaseUser.uid,
      "seeker",
      setHangoutSessions
    );
    return () => {
      unsubBookings();
      unsubReqs();
      unsubPay();
      unsubRevs();
      unsubPartners();
      unsubNotifs();
      unsubSessions();
    };
  }, [isOpen, firebaseUser]);

  useEffect(() => {
    if (!isOpen || hangoutSessions.length === 0) return;
    if (!hydratedRef.current) {
      hangoutSessions.forEach((s) => {
        if (s.blueLightActive) seenActivationIdsRef.current.add(s.bookingId);
      });
      hydratedRef.current = true;
      return;
    }
    const newlyActive = hangoutSessions.find(
      (s) =>
        s.blueLightActive &&
        s.status === "ACTIVE_BLUE_LIGHT" &&
        !seenActivationIdsRef.current.has(s.bookingId)
    );
    if (newlyActive) {
      seenActivationIdsRef.current.add(newlyActive.bookingId);
      const bk = bookings.find((b) => b.bookingId === newlyActive.bookingId);
      if (bk) setHandsIntroPair({ booking: bk, session: newlyActive });
    }
  }, [isOpen, hangoutSessions, bookings]);

  const partnerNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of partners) map[p.partnerId] = p.displayName;
    return map;
  }, [partners]);

  const partnerById = useMemo(() => {
    const map: Record<string, PartnerProfileRecord> = {};
    for (const p of partners) map[p.partnerId] = p;
    return map;
  }, [partners]);

  const buildPartnerInfo = (partnerId: string, fallbackName: string): HangoutChatPartnerInfo => {
    const p = partnerById[partnerId];
    return {
      name: p?.displayName || fallbackName,
      photoUrl: p?.avatarUrl,
      city: p?.city,
      hubs: p?.hubs,
      bio: p?.bio,
      skills: p?.skills,
      rating: p?.ratingAvg,
      reviewCount: p?.reviewCount,
      completedCount: p?.completedCount,
    };
  };

  const reviewedBookingIds = useMemo(
    () => new Set(myReviews.map((r) => r.bookingId)),
    [myReviews]
  );

  if (!isOpen) return null;

  const handleProposalDecision = async (
    req: BookingRequestRecord,
    decision: "approve" | "cancel"
  ) => {
    setCancelMessage(null);
    setBusyReqId(req.requestId);
    audio.playClick();
    try {
      await respondToProposalBySeeker({ request: req, decision });
      audio.playSuccess();
      if (decision === "approve") {
        setCancelMessage(
          `Terms approved for ${req.activityTitle}. Complete checkout below to confirm.`
        );
        setCheckoutRequest({ ...req, status: "PAYMENT_PENDING" });
      } else {
        setCancelMessage(
          `Request ${req.requestId} cancelled and held slot released.`
        );
      }
    } catch (err: any) {
      setCancelMessage(err?.message || "Could not update request.");
    } finally {
      setBusyReqId(null);
    }
  };

  const handleCancelBooking = async (b: BookingRecord) => {
    setCancelMessage(null);
    audio.playClick();
    if (b.status === "checked_in") {
      setCancelMessage("You can't cancel last hour — this hangout is already active.");
      return;
    }
    try {
      if (b.status === "CONFIRMED" && b.paymentId) {
        await requestBookingRefundBySeeker({
          booking: b,
          reason: "Cancelled by seeker >= 1hr prior",
        });
        setCancelMessage(
          `Booking ${b.bookingId} cancelled. Slot reopened & refund queued.`
        );
      } else {
        await updateBookingStatus(
          b.bookingId,
          "cancelled",
          "Cancelled by seeker >= 1hr prior"
        );
        setCancelMessage(`Booking ${b.bookingId} cancelled with ₹0 fee.`);
      }
    } catch (err: any) {
      setCancelMessage(err?.message || "Could not cancel booking.");
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-50 bg-[#011C92]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
        <div className="bg-white border border-[#0A2EB8]/20 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden max-h-[90vh] flex flex-col my-auto text-[#0B1230]">
          <div className="bg-[#011C92] text-white px-5 py-4 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#FFC83D] block">
                {userProfile?.name} · {userProfile?.city}
              </span>
              <h3 className="font-display text-xl font-bold">
                My Requests, Payments &amp; Bookings
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-4">
            {cancelMessage && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-[#0B1230]">
                {cancelMessage}
              </div>
            )}

            <BlueLightTrustStrip audience="seeker" compact />

            <NotificationsCenter
              notifications={notifications}
              title="Recent Notifications"
            />

            {requests.length > 0 && (
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2EB8]">
                  Active &amp; Recent Booking Requests ({requests.length})
                </h4>
                {requests.map((req) => {
                  const canApprove =
                    req.status === "PARTNER_ACCEPTED" ||
                    req.status === "AWAITING_SEEKER_APPROVAL";
                  const isPaymentPending = req.status === "PAYMENT_PENDING";
                  const canCancel =
                    req.status === "REQUESTED" ||
                    req.status === "PARTNER_ACCEPTED" ||
                    req.status === "AWAITING_SEEKER_APPROVAL" ||
                    req.status === "PAYMENT_PENDING";
                  const finalDate = req.proposedAltDate || req.requestedDate;
                  const finalTime = req.proposedAltTime || req.requestedStartTime;
                  const finalPrice = req.proposedAltPriceInr ?? req.proposedPriceInr;
                  const pInfo = buildPartnerInfo(
                    req.partnerId,
                    partnerNameById[req.partnerId] || "Verified Partner"
                  );
                  const unlocked = isPartnerPhotoUnlocked(req.status);

                  return (
                    <div
                      key={req.requestId}
                      className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PartnerPhotoBadge
                            unlocked={unlocked}
                            photoUrl={pInfo.photoUrl}
                            name={pInfo.name}
                            sizeClass="w-10 h-10"
                          />
                          <div className="min-w-0">
                            <span className="font-bold uppercase text-[#0A2EB8] block">
                              {req.status.replace(/_/g, " ")}
                            </span>
                            <span className="text-[11px] text-[#475569] truncate block">
                              {pInfo.name}
                              {!unlocked ? " · Photo unlocks on accept" : ""}
                            </span>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="font-bold tabular-nums block">
                            ₹{finalPrice} · {formatDurationLabel(req.durationMinutes)}
                          </span>
                          <span className="text-[10px] text-[#64748B]">
                            Companion time only
                          </span>
                        </div>
                      </div>
                      <p className="font-display text-base font-bold text-[#0B1230]">
                        {req.activityTitle}
                      </p>
                      <p className="text-[#475569]">
                        {finalDate} at {finalTime} IST ·{" "}
                        {req.proposedAltLocation || req.location}
                      </p>
                      {unlocked && pInfo.bio && (
                        <p className="text-[11px] text-[#475569] bg-white/80 rounded-xl p-2.5">
                          {pInfo.bio}
                        </p>
                      )}
                      {req.partnerNote && (
                        <p className="italic text-[#0B1230]">
                          Partner note: &ldquo;{req.partnerNote}&rdquo;
                        </p>
                      )}

                      {(canApprove || isPaymentPending || canCancel || unlocked) && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#0A2EB8]/10">
                          {unlocked && firebaseUser && (
                            <button
                              type="button"
                              onClick={() => {
                                audio.playClick();
                                setActiveChat({
                                  threadId: getCanonicalChatThreadId({
                                    requestId: req.requestId,
                                  }),
                                  seekerUid: req.seekerUid,
                                  partnerUid: req.partnerUid,
                                  seekerName: userProfile?.name || "Hangout Seeker",
                                  partnerName: pInfo.name,
                                  activityTitle: req.activityTitle,
                                  venue: req.proposedAltLocation || req.location,
                                  scheduleLabel: `${finalDate} · ${finalTime} IST`,
                                  viewerRole: "seeker",
                                  actorName: userProfile?.name || "Seeker",
                                  partnerInfo: pInfo,
                                });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#0A2EB8] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>Open Chat</span>
                            </button>
                          )}
                          {canApprove && (
                            <button
                              type="button"
                              disabled={busyReqId === req.requestId}
                              onClick={() => handleProposalDecision(req, "approve")}
                              className="px-3 py-1.5 rounded-lg bg-[#19C37D] text-[#0B1230] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Approve &amp; Pay ₹{finalPrice}</span>
                            </button>
                          )}
                          {isPaymentPending && (
                            <button
                              type="button"
                              onClick={() => {
                                audio.playClick();
                                setCheckoutRequest(req);
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#FFC83D] text-[#0B1230] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Pay ₹{finalPrice} &amp; Confirm</span>
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              disabled={busyReqId === req.requestId}
                              onClick={() => handleProposalDecision(req, "cancel")}
                              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-rose-50 font-bold cursor-pointer"
                            >
                              Cancel &amp; Release Slot
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {bookings.length === 0 && requests.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#0B1230]/70">
                You haven&apos;t booked any experience yet. Pick any verified Hangout Partner — starting from ₹199 for 30 min minimum and tap +30 min to extend time, with rates tailored to each interest and partner!
              </div>
            ) : bookings.length > 0 ? (
              <div className="space-y-3">
                {bookings.map((b) => {
                  const isCompleted =
                    b.status === "COMPLETED" || b.status === "completed";
                  const canCancelOrRefund =
                    b.status === "pending" ||
                    b.status === "accepted" ||
                    b.status === "CONFIRMED";
                  const alreadyReviewed = reviewedBookingIds.has(b.bookingId);

                  return (
                    <div
                      key={b.bookingId}
                      className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold uppercase text-[#0A2EB8]">
                          {b.status === "pending"
                            ? "Awaiting Partner Confirmation"
                            : b.status === "accepted" || b.status === "CONFIRMED"
                            ? "Confirmed · Exchange Meeting Codes"
                            : b.status === "checked_in"
                            ? "Blue Light Active"
                            : isCompleted
                            ? "Completed"
                            : b.status === "REFUND_PENDING"
                            ? "Cancelled · Refund Pending"
                            : `Status: ${b.status}`}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-[#475569] tabular-nums">
                          #{b.bookingId.slice(-8)}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <PartnerPhotoBadge
                            unlocked={isPartnerPhotoUnlocked(b.status)}
                            photoUrl={buildPartnerInfo(b.partnerId, b.partnerName).photoUrl}
                            name={b.partnerName}
                            sizeClass="w-10 h-10"
                          />
                          <div className="min-w-0">
                            <h4 className="font-display text-lg font-bold text-[#0B1230] truncate">
                              {b.experienceTitle}
                            </h4>
                            <p className="text-xs text-[#0B1230]/75 mt-0.5 truncate">
                              {b.womenOnly
                                ? `Female Partner: ${b.partnerName}`
                                : `Partner: ${b.partnerName}`}{" "}
                              · ₹{b.chargedPriceInr} ({b.durationLabel} companion fee)
                            </p>
                          </div>
                        </div>
                        {firebaseUser && isPartnerPhotoUnlocked(b.status) && (
                          <button
                            type="button"
                            onClick={() => {
                              audio.playClick();
                              const pInfo = buildPartnerInfo(b.partnerId, b.partnerName);
                              setActiveChat({
                                threadId: getCanonicalChatThreadId({
                                  requestId: b.requestId,
                                  bookingId: b.bookingId,
                                }),
                                seekerUid: b.seekerUid,
                                partnerUid: b.partnerUid,
                                seekerName: userProfile?.name || b.seekerName,
                                partnerName: b.partnerName,
                                activityTitle: b.experienceTitle,
                                venue: b.venue,
                                scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
                                viewerRole: "seeker",
                                actorName: userProfile?.name || b.seekerName,
                                partnerInfo: pInfo,
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0A2EB8] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>Chat</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-3 text-xs text-[#0B1230]/75">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5 text-[#0A2EB8]" />
                          {b.dayLabel} at {b.startHour}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                          {b.venue}
                        </span>
                      </div>

                      {firebaseUser &&
                        (isBookingEligibleForMeeting(b.status) ||
                          hangoutSessions.some((s) => s.bookingId === b.bookingId)) && (
                          <MeetingVerificationCard
                            booking={b}
                            currentUid={firebaseUser.uid}
                            actorName={userProfile?.name || b.seekerName}
                            role="seeker"
                            onOpenActiveHangout={(sess, replayIntro) => {
                              if (replayIntro) {
                                seenActivationIdsRef.current.add(b.bookingId);
                                setHandsIntroPair({ booking: b, session: sess });
                              } else {
                                setActiveHangoutPair({ booking: b, session: sess });
                              }
                            }}
                          />
                        )}

                      {canCancelOrRefund && (
                        <div className="pt-2 border-t border-[#0A2EB8]/10 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#0B1230]/65 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            No last-hour cancellations allowed
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(b)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-rose-50 text-xs font-bold cursor-pointer"
                          >
                            {b.status === "CONFIRMED" && b.paymentId
                              ? "Cancel & Refund"
                              : "Cancel Spot"}
                          </button>
                        </div>
                      )}

                      {isCompleted && (
                        <div className="pt-2 border-t border-[#0A2EB8]/10 flex items-center justify-between gap-2">
                          <span className="text-[11px] text-[#475569]">
                            {alreadyReviewed
                              ? "Review submitted ✓"
                              : "Rate this verified hangout"}
                          </span>
                          {!alreadyReviewed && (
                            <button
                              type="button"
                              onClick={() => setReviewBooking(b)}
                              className="px-3 py-1.5 rounded-lg bg-[#FFC83D] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Star className="w-3.5 h-3.5" />
                              <span>Leave Review</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : null}

            {payments.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#0A2EB8]/10">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Payment Receipts ({payments.length})</span>
                </h4>
                <div className="space-y-2">
                  {payments.map((p) => (
                    <div
                      key={p.paymentId}
                      className="bg-white border border-[#0A2EB8]/15 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs tabular-nums"
                    >
                      <div>
                        <p className="font-bold text-[#0B1230]">₹{p.amountInr}</p>
                        <p className="font-mono text-[10px] text-[#475569]">
                          {p.gatewayPaymentId || p.gatewayOrderId}
                        </p>
                      </div>
                      <span className="font-bold uppercase text-[11px] text-[#0A2EB8]">
                        {p.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="p-3 rounded-xl bg-white border border-[#0A2EB8]/15 text-[11px] text-[#0B1230]/70 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0" />
              <span>
                Share your Happy Key PIN only when you meet your verified Hangout Partner at the public venue.
              </span>
            </div>
          </div>
        </div>
      </div>

      <PaymentCheckoutModal
        request={checkoutRequest}
        partnerName={
          (checkoutRequest && partnerNameById[checkoutRequest.partnerId]) ||
          "Verified Partner"
        }
        seekerProfile={userProfile}
        onClose={() => setCheckoutRequest(null)}
        onConfirmed={({ happyKeyPin }) =>
          setCancelMessage(
            `Payment verified! Booking confirmed with Happy Key PIN ${happyKeyPin}.`
          )
        }
      />

      <ReviewModal
        booking={reviewBooking}
        onClose={() => setReviewBooking(null)}
        onSubmitted={() => setCancelMessage("Thank you! Your review has been published.")}
      />

      <MergingHandsAnimationModal
        isOpen={Boolean(handsIntroPair)}
        seekerName={handsIntroPair?.session.seekerName || userProfile?.name || "Seeker"}
        partnerName={handsIntroPair?.session.partnerName || "Partner"}
        activityTitle={handsIntroPair?.session.activityTitle || "Happy Hangout"}
        startedAtMs={handsIntroPair?.session.startedAtMs}
        onComplete={() => {
          if (handsIntroPair) setActiveHangoutPair(handsIntroPair);
          setHandsIntroPair(null);
        }}
      />

      <ActiveHangoutModal
        isOpen={Boolean(activeHangoutPair)}
        booking={activeHangoutPair?.booking || null}
        initialSession={activeHangoutPair?.session || null}
        role="seeker"
        actorName={userProfile?.name || "Seeker"}
        alreadyReviewed={
          activeHangoutPair
            ? reviewedBookingIds.has(activeHangoutPair.booking.bookingId)
            : false
        }
        onClose={() => setActiveHangoutPair(null)}
        onOpenReview={(bk) => setReviewBooking(bk)}
      />

      <HangoutChatDrawer
        chat={activeChat}
        currentUid={firebaseUser?.uid || ""}
        onClose={() => setActiveChat(null)}
      />
    </>
  );
}
