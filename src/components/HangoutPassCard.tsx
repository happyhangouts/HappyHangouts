import React from "react";
import {
  Calendar,
  Check,
  CreditCard,
  MapPin,
  MessageCircle,
  Star,
  X,
} from "lucide-react";
import { BookingRecord, isPartnerPhotoUnlocked } from "../lib/bookings";
import { BookingRequestRecord } from "../lib/marketplace";
import {
  HangoutSessionRecord,
  isBookingEligibleForMeeting,
} from "../lib/hangoutSessions";
import BlueLightBeacon from "./BlueLightBeacon";
import MeetingVerificationCard from "./MeetingVerificationCard";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { HangoutChatPartnerInfo } from "./HangoutChatDrawer";
import { audio } from "../utils/audio";

export interface HangoutPassCardProps {
  key?: React.Key;
  role: "seeker" | "partner";
  currentUid: string;
  actorName: string;
  booking?: BookingRecord;
  request?: BookingRequestRecord;
  linkedSession?: HangoutSessionRecord;
  partnerDisplayName?: string;
  partnerPhotoUrl?: string;
  partnerInfo?: HangoutChatPartnerInfo;
  seekerDisplayName?: string;
  alreadyReviewed?: boolean;
  busy?: boolean;
  onApproveRequest?: (req: BookingRequestRecord) => void;
  onCancelRequest?: (req: BookingRequestRecord) => void;
  onPayRequest?: (req: BookingRequestRecord) => void;
  onCancelBooking?: (booking: BookingRecord) => void;
  onReviewBooking?: (booking: BookingRecord) => void;
  onOpenChat?: () => void;
  onOpenActiveHangout?: (
    booking: BookingRecord,
    session: HangoutSessionRecord,
    replayIntro?: boolean
  ) => void;
}

const PROGRESS_LABELS = [
  "Requested",
  "Accepted",
  "Confirmed",
  "Blue Light",
  "Completed",
];

function getProgressStepIndex(
  booking?: BookingRecord,
  request?: BookingRequestRecord,
  session?: HangoutSessionRecord
): number {
  if (session) {
    if (session.status === "COMPLETED") return 4;
    if (
      session.blueLightActive ||
      session.status === "ACTIVE_BLUE_LIGHT" ||
      session.status === "END_REQUESTED"
    ) {
      return 3;
    }
    if (session.status === "CANCELLED" || session.status === "EXPIRED") {
      return -1;
    }
    return 2;
  }

  if (booking) {
    const s = booking.status;
    if (s === "COMPLETED" || s === "completed") return 4;
    if (s === "checked_in") return 3;
    if (s === "CONFIRMED" || s === "accepted") return 2;
    if (s === "PARTNER_ACCEPTED") return 1;
    if (s === "pending" || s === "REQUESTED") return 0;
    return -1;
  }

  if (request) {
    switch (request.status) {
      case "REQUESTED":
        return 0;
      case "PARTNER_ACCEPTED":
      case "AWAITING_SEEKER_APPROVAL":
      case "PAYMENT_PENDING":
        return 1;
      case "CONFIRMED":
        return 2;
      default:
        return -1;
    }
  }

  return 0;
}

function getReadablePassStatus(
  booking?: BookingRecord,
  request?: BookingRequestRecord,
  session?: HangoutSessionRecord
): { label: string; isLive: boolean; isDone: boolean; isClosed: boolean } {
  if (session) {
    if (session.status === "COMPLETED") {
      return { label: "Completed", isLive: false, isDone: true, isClosed: false };
    }
    if (session.status === "DISPUTED") {
      return { label: "Support Review", isLive: true, isDone: false, isClosed: false };
    }
    if (session.status === "END_REQUESTED") {
      return { label: "Blue Light · Confirm End", isLive: true, isDone: false, isClosed: false };
    }
    if (session.blueLightActive || session.status === "ACTIVE_BLUE_LIGHT") {
      return { label: "Blue Light Active", isLive: true, isDone: false, isClosed: false };
    }
    if (session.status === "CANCELLED" || session.status === "EXPIRED") {
      return { label: session.status, isLive: false, isDone: false, isClosed: true };
    }
  }

  if (booking) {
    const s = booking.status;
    if (s === "COMPLETED" || s === "completed") {
      return { label: "Completed", isLive: false, isDone: true, isClosed: false };
    }
    if (s === "checked_in") {
      return { label: "Blue Light Active", isLive: true, isDone: false, isClosed: false };
    }
    if (s === "CONFIRMED" || s === "accepted") {
      return { label: "Confirmed · Swap Codes", isLive: false, isDone: false, isClosed: false };
    }
    if (s === "pending" || s === "REQUESTED") {
      return { label: "Requested", isLive: false, isDone: false, isClosed: false };
    }
    if (s === "REFUND_PENDING") {
      return { label: "Refund Pending", isLive: false, isDone: false, isClosed: true };
    }
    if (s === "cancelled" || s === "CANCELLED" || s === "declined") {
      return { label: "Closed", isLive: false, isDone: false, isClosed: true };
    }
    return { label: s, isLive: false, isDone: false, isClosed: false };
  }

  if (request) {
    switch (request.status) {
      case "REQUESTED":
        return { label: "Waiting on Partner", isLive: false, isDone: false, isClosed: false };
      case "PARTNER_ACCEPTED":
        return { label: "Accepted · Approve", isLive: false, isDone: false, isClosed: false };
      case "AWAITING_SEEKER_APPROVAL":
        return { label: "New Time Proposed", isLive: false, isDone: false, isClosed: false };
      case "PAYMENT_PENDING":
        return { label: "Ready to Pay", isLive: false, isDone: false, isClosed: false };
      case "CONFIRMED":
        return { label: "Confirmed", isLive: false, isDone: false, isClosed: false };
      default:
        return {
          label: request.status.replace(/_/g, " "),
          isLive: false,
          isDone: false,
          isClosed: true,
        };
    }
  }

  return { label: "Pending", isLive: false, isDone: false, isClosed: false };
}

export default function HangoutPassCard({
  role,
  currentUid,
  actorName,
  booking,
  request,
  linkedSession,
  partnerDisplayName,
  partnerPhotoUrl,
  partnerInfo,
  seekerDisplayName,
  alreadyReviewed = false,
  busy = false,
  onApproveRequest,
  onCancelRequest,
  onPayRequest,
  onCancelBooking,
  onReviewBooking,
  onOpenChat,
  onOpenActiveHangout,
}: HangoutPassCardProps) {
  const stepIdx = getProgressStepIndex(booking, request, linkedSession);
  const statusInfo = getReadablePassStatus(booking, request, linkedSession);
  const partnerPhotoUnlocked = isPartnerPhotoUnlocked(
    linkedSession?.status || booking?.status || request?.status
  );

  const idLabel = booking
    ? `#${booking.bookingId.slice(-6).toUpperCase()}`
    : request
    ? `#${request.requestId.slice(-6).toUpperCase()}`
    : "#PASS";

  const title = booking
    ? booking.experienceTitle
    : request?.activityTitle || "Happy Hangout";

  const peerName = booking
    ? role === "seeker"
      ? booking.partnerName
      : booking.seekerName
    : partnerDisplayName ||
      (role === "seeker" ? "Verified Partner" : seekerDisplayName || "Verified Seeker");

  const durationText = booking
    ? booking.durationLabel
    : request
    ? `${request.durationMinutes} min`
    : "1 hr";

  const dateLine = booking
    ? `${booking.dayLabel} · ${booking.startHour}`
    : request
    ? `${request.proposedAltDate || request.requestedDate} · ${
        request.proposedAltTime || request.requestedStartTime
      } IST`
    : "";

  const venueLine = booking
    ? booking.venue
    : request?.proposedAltLocation || request?.location || "";

  const priceInr = booking
    ? booking.chargedPriceInr
    : request
    ? request.proposedAltPriceInr ?? request.proposedPriceInr
    : 199;

  // Request actions
  const canApproveReq =
    request &&
    role === "seeker" &&
    (request.status === "PARTNER_ACCEPTED" ||
      request.status === "AWAITING_SEEKER_APPROVAL");
  const isPayPendingReq =
    request && role === "seeker" && request.status === "PAYMENT_PENDING";
  const canCancelReq =
    request &&
    role === "seeker" &&
    ["REQUESTED", "PARTNER_ACCEPTED", "AWAITING_SEEKER_APPROVAL", "PAYMENT_PENDING"].includes(
      request.status
    );

  // Booking flags
  const isCompletedBooking =
    booking && (booking.status === "COMPLETED" || booking.status === "completed");
  const canCancelBooking =
    booking &&
    role === "seeker" &&
    (booking.status === "pending" ||
      booking.status === "accepted" ||
      booking.status === "CONFIRMED");
  const showVerificationCard =
    booking &&
    (isBookingEligibleForMeeting(booking.status) || Boolean(linkedSession));

  return (
    <article className="hh-ticket text-[#0B1230]">
      {/* Blue Header Band */}
      <div className="hh-ticket-top flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {role === "seeker" && (
            <PartnerPhotoBadge
              unlocked={partnerPhotoUnlocked}
              photoUrl={partnerPhotoUrl}
              name={peerName}
              sizeClass="w-12 h-12"
              tone="dark"
            />
          )}
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-white/80 tabular-nums">
              {durationText} hangout · {idLabel}
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white leading-tight mt-0.5 truncate">
              {title} · {peerName}
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-[11px] font-extrabold ${
                  statusInfo.isLive
                    ? "bg-[#3DAAFC] text-[#011C92]"
                    : statusInfo.isDone
                    ? "bg-[#19C37D] text-[#0B1230]"
                    : statusInfo.isClosed
                    ? "bg-white/20 text-white"
                    : "bg-white text-[#0B1230]"
                }`}
              >
                {statusInfo.isLive && (
                  <span className="w-2 h-2 rounded-full bg-[#011C92] animate-pulse" />
                )}
                <span>{statusInfo.label}</span>
              </span>
              {role === "seeker" && !partnerPhotoUnlocked && (
                <span className="text-[11px] font-semibold text-[#FFC83D]">
                  Photo unlocks on accept
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Always-visible Blue Light Trust Beacon */}
        <div className="flex flex-col items-end gap-1 shrink-0">
          <BlueLightBeacon
            state={
              statusInfo.isLive
                ? "active"
                : statusInfo.isDone
                ? "completed"
                : statusInfo.isClosed
                ? "stopped"
                : "pending"
            }
            size="sm"
          />
          <span className="text-[10px] font-bold text-white/80 whitespace-nowrap">
            {statusInfo.isLive
              ? "Blue Light On"
              : statusInfo.isDone
              ? "Verified Done"
              : "Blue Light Pass"}
          </span>
        </div>
      </div>

      {/* Perforated Divider */}
      <div className="hh-ticket-perf" />

      {/* Pass Body */}
      <div className="hh-ticket-body space-y-3.5">
        {/* 5-Step Progress Track */}
        {stepIdx >= 0 && (
          <div>
            <div className="hh-progress" aria-label="Hangout progress">
              {PROGRESS_LABELS.map((stepLabel, idx) => (
                <i
                  key={stepLabel}
                  title={stepLabel}
                  className={
                    idx <= stepIdx
                      ? idx === 3 && statusInfo.isLive
                        ? "live"
                        : "filled"
                      : ""
                  }
                />
              ))}
            </div>
            <div className="flex justify-between text-[10px] font-semibold text-[#475569] mt-1">
              {PROGRESS_LABELS.map((stepLabel, idx) => (
                <span
                  key={stepLabel}
                  className={
                    idx === stepIdx ? "text-[#0A2EB8] font-extrabold" : ""
                  }
                >
                  {stepLabel}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Core Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#475569]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5 font-medium text-[#0B1230]">
              <MapPin className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
              <span>{venueLine}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
              <span>{dateLine}</span>
            </span>
          </div>

          <div className="text-right">
            <span className="font-display text-sm font-extrabold text-[#0B1230] tabular-nums block">
              ₹{priceInr}
              {booking && role === "partner" && booking.partnerPayoutInr > 0
                ? ` (Earn ₹${booking.partnerPayoutInr})`
                : ""}
            </span>
            <span className="text-[10px] text-[#64748B] block">
              Companion time · venue/court bills separate
            </span>
          </div>
        </div>

        {/* Unlocked Partner Identity & Live Chat Trigger (shown after acceptance) */}
        {partnerPhotoUnlocked && !statusInfo.isClosed && (role === "seeker" || onOpenChat) && (
          <div className="rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              {role === "seeker" && partnerInfo ? (
                <>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-extrabold text-[#0B1230]">
                      {partnerInfo.name}
                    </span>
                    {typeof partnerInfo.rating === "number" && (
                      <span className="inline-flex items-center gap-0.5 font-bold text-[#0A2EB8]">
                        <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                        {partnerInfo.rating.toFixed(1)}
                      </span>
                    )}
                    {typeof partnerInfo.completedCount === "number" &&
                      partnerInfo.completedCount > 0 && (
                        <span className="text-[#475569]">
                          · {partnerInfo.completedCount} hangouts
                        </span>
                      )}
                  </div>
                  {partnerInfo.bio && (
                    <p className="text-[11px] text-[#475569] line-clamp-2">
                      {partnerInfo.bio}
                    </p>
                  )}
                  {partnerInfo.skills && partnerInfo.skills.length > 0 && (
                    <p className="text-[11px] font-semibold text-[#0A2EB8] truncate">
                      {partnerInfo.skills.slice(0, 3).join(" · ")}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-xs font-semibold text-[#0B1230]">
                  Hangout accepted · Coordinate your exact meetup gate in live chat
                </p>
              )}
            </div>

            {onOpenChat && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onOpenChat();
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Open Chat</span>
              </button>
            )}
          </div>
        )}

        {request?.partnerNote && (
          <p className="text-xs text-[#0B1230] bg-[#F3F7FF] border border-[#0A2EB8]/10 rounded-xl px-3 py-2">
            <strong>Partner note:</strong> {request.partnerNote}
          </p>
        )}

        {/* Barcode Visual for Confirmed / Active Passes */}
        {(stepIdx === 2 || stepIdx === 3) && (
          <div className="space-y-1">
            <div className="hh-barcode" aria-hidden="true" />
            <p className="text-[10px] text-center font-semibold text-[#475569]">
              Show at meetup · Both participants swap codes to light up the Blue Light
            </p>
          </div>
        )}

        {/* Interactive Two-Way Meeting Code & Blue Light Card */}
        {booking && showVerificationCard && onOpenActiveHangout && (
          <MeetingVerificationCard
            booking={booking}
            currentUid={currentUid}
            actorName={actorName}
            role={role}
            onOpenActiveHangout={(sess, replayIntro) =>
              onOpenActiveHangout(booking, sess, replayIntro)
            }
          />
        )}

        {/* Partner WhatsApp quick contact when booking confirmed */}
        {booking &&
          role === "partner" &&
          booking.seekerPhone &&
          !isCompletedBooking &&
          !statusInfo.isClosed && (
            <div className="flex justify-end">
              <a
                href={`https://wa.me/91${booking.seekerPhone}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp Seeker</span>
              </a>
            </div>
          )}

        {/* Request Action Row */}
        {(canApproveReq || isPayPendingReq || canCancelReq) && request && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#0B1230]/8">
            {canApproveReq && onApproveRequest && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  audio.playClick();
                  onApproveRequest(request);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#19C37D] hover:bg-[#15b070] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Approve &amp; Pay ₹{priceInr}</span>
              </button>
            )}
            {isPayPendingReq && onPayRequest && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onPayRequest(request);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Pay ₹{priceInr} &amp; Confirm</span>
              </button>
            )}
            {canCancelReq && onCancelRequest && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  audio.playClick();
                  onCancelRequest(request);
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        )}

        {/* Booking Cancel / Review Footer Actions */}
        {canCancelBooking && booking && onCancelBooking && (
          <div className="pt-2 border-t border-[#0B1230]/8 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-[#475569]">
              Free cancel &gt;1 hr before · Locked in final hour
            </span>
            <button
              type="button"
              disabled={busy}
              onClick={() => onCancelBooking(booking)}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
            >
              {busy
                ? "Updating..."
                : booking.status === "CONFIRMED" && booking.paymentId
                ? "Cancel & Refund"
                : "Cancel"}
            </button>
          </div>
        )}

        {isCompletedBooking && booking && onReviewBooking && (
          <div className="pt-2 border-t border-[#0B1230]/8 flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#475569]">
              {alreadyReviewed
                ? "Blue Light feedback submitted!"
                : "Rate this hangout (1–5 Blue Lights)."}
            </span>
            {alreadyReviewed ? (
              <span className="px-3 py-1.5 rounded-xl bg-[#EBF4FF] border border-[#3DAAFC]/40 text-[#011C92] text-xs font-bold">
                Blue Lights Sent ✓
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onReviewBooking(booking);
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-gradient-to-r from-[#0A2EB8] to-[#3DAAFC] hover:from-[#011C92] hover:to-[#0A2EB8] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span className="w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_6px_#fff]" />
                <span>1–5 Blue Lights</span>
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
