import React from "react";
import {
  Calendar,
  CheckCircle2,
  MapPin,
  Navigation,
  Radio,
  ShieldCheck,
  Sparkles,
  Loader2,
  Star,
  X,
} from "lucide-react";
import { BookingRecord, isPartnerPhotoUnlocked } from "../lib/bookings";
import {
  HangoutSessionRecord,
  isBookingEligibleForMeeting,
} from "../lib/hangoutSessions";
import BlueLightBeacon from "./BlueLightBeacon";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { audio } from "../utils/audio";

interface BookingDetailsModalProps {
  booking: BookingRecord | null;
  linkedSession?: HangoutSessionRecord;
  partnerPhotoUrl?: string;
  alreadyReviewed?: boolean;
  busy?: boolean;
  canAutoAccept?: boolean;
  onAutoAcceptBooking?: (booking: BookingRecord) => void;
  onClose: () => void;
  onOpenBlueLight: (booking: BookingRecord) => void;
  onCancelBooking: (booking: BookingRecord) => void;
  onReviewBooking: (booking: BookingRecord) => void;
}

export default function BookingDetailsModal({
  booking,
  linkedSession,
  partnerPhotoUrl,
  alreadyReviewed = false,
  busy = false,
  canAutoAccept = false,
  onAutoAcceptBooking,
  onClose,
  onOpenBlueLight,
  onCancelBooking,
  onReviewBooking,
}: BookingDetailsModalProps) {
  if (!booking) return null;

  const isCompleted =
    linkedSession?.status === "COMPLETED" ||
    booking.status === "COMPLETED" ||
    booking.status === "completed";
  const isActive =
    Boolean(linkedSession?.blueLightActive) ||
    linkedSession?.status === "ACTIVE_BLUE_LIGHT" ||
    linkedSession?.status === "END_REQUESTED" ||
    booking.status === "checked_in";
  const isCancelled =
    ["cancelled", "CANCELLED", "declined", "PARTNER_DECLINED", "expired", "EXPIRED", "REFUND_PENDING"].includes(
      booking.status
    ) ||
    linkedSession?.status === "CANCELLED" ||
    linkedSession?.status === "EXPIRED";

  const canCancel =
    booking.status === "pending" ||
    booking.status === "accepted" ||
    booking.status === "CONFIRMED";
  const eligibleBlueLight =
    isBookingEligibleForMeeting(booking.status) && !isCompleted && !isCancelled;

  const blueLightStatusText = isActive
    ? "Blue Light Active (● Hangout Live)"
    : isCompleted
    ? "Completed · Verified in person"
    : isCancelled
    ? "Inactive · Booking closed"
    : eligibleBlueLight
    ? "Ready · Swap 6-char codes at meetup"
    : "Activates once confirmed";

  return (
    <div className="fixed inset-0 z-[60] bg-[#0B1230]/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto">
      <div className="bg-white border border-[#0A2EB8]/15 rounded-t-3xl sm:rounded-3xl max-w-md w-full shadow-2xl overflow-hidden text-[#0B1230] max-h-[92vh] flex flex-col">
        {/* Top Grab Handle on Mobile + Header */}
        <div className="bg-gradient-to-br from-[#011C92] to-[#0A2EB8] text-white px-5 pt-3 pb-5 space-y-3 shrink-0">
          <div className="w-10 h-1 bg-white/30 rounded-full mx-auto sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <PartnerPhotoBadge
                unlocked={isPartnerPhotoUnlocked(linkedSession?.status || booking.status)}
                photoUrl={partnerPhotoUrl}
                name={booking.partnerName}
                sizeClass="w-12 h-12"
                tone="dark"
              />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#3DAAFC]">
                  Booking #{booking.bookingId.slice(-6).toUpperCase()} · {booking.durationLabel}
                </p>
                <h3 className="font-display text-lg font-extrabold text-white truncate">
                  {booking.experienceTitle}
                </h3>
                <p className="text-xs text-white/80 truncate">
                  with {booking.partnerName}
                  {!isPartnerPhotoUnlocked(linkedSession?.status || booking.status)
                    ? " · Photo unlocks on accept"
                    : ""}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close booking details"
              className="min-w-[40px] min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Blue Light Status Summary */}
          <div className="rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BlueLightBeacon
                state={
                  isActive
                    ? "active"
                    : isCompleted
                    ? "completed"
                    : isCancelled
                    ? "stopped"
                    : "pending"
                }
                size="md"
              />
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#0A2EB8] block">
                  Blue Light Status
                </span>
                <p className="font-bold text-[#0B1230] truncate">
                  {blueLightStatusText}
                </p>
              </div>
            </div>
          </div>

          {/* Schedule & Location */}
          <div className="space-y-2.5 rounded-2xl border border-[#0B1230]/10 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#475569] inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span>Date &amp; Time</span>
              </span>
              <span className="font-bold text-[#0B1230] text-right">
                {booking.dayLabel} · {booking.startHour}
              </span>
            </div>

            <div className="flex items-start justify-between gap-2">
              <span className="text-[#475569] inline-flex items-center gap-1.5 shrink-0">
                <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span>Meeting Spot</span>
              </span>
              <div className="text-right">
                <p className="font-bold text-[#0B1230]">{booking.venue}</p>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                    `${booking.venue}, India`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-bold text-[#0A2EB8] inline-flex items-center gap-1 hover:underline mt-0.5"
                >
                  <Navigation className="w-3 h-3" />
                  <span>Open Directions</span>
                </a>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#0B1230]/8">
              <span className="text-[#475569]">Total Fee</span>
              <span className="font-display text-base font-extrabold text-[#0B1230] tabular-nums">
                ₹{booking.chargedPriceInr}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#475569]">Booking Status</span>
              <span className="font-bold text-[#0A2EB8] uppercase">
                {booking.status.replace(/_/g, " ")}
              </span>
            </div>

            {booking.happyKeyPin && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#475569] inline-flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D]" />
                  <span>Pass Reference</span>
                </span>
                <span className="font-mono font-bold text-[#011C92] tabular-nums">
                  {booking.happyKeyPin}
                </span>
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="space-y-2.5 pt-1">
            {(booking.status === "pending" || booking.status === "REQUESTED") &&
              canAutoAccept &&
              onAutoAcceptBooking && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    audio.playClick();
                    onAutoAcceptBooking(booking);
                  }}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-[#011C92]" />
                  )}
                  <span>Auto-Accept &amp; Open Happy Key →</span>
                </button>
              )}

            {(eligibleBlueLight || isActive) && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onClose();
                  onOpenBlueLight(booking);
                }}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Radio className="w-4 h-4 text-[#3DAAFC]" />
                <span>
                  {isActive
                    ? "Open Active Blue Light Hangout"
                    : "Go to Blue Light & Verify Codes"}
                </span>
              </button>
            )}

            {isCompleted && !alreadyReviewed && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onClose();
                  onReviewBooking(booking);
                }}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Star className="w-4 h-4" />
                <span>Rate &amp; Review {booking.partnerName}</span>
              </button>
            )}

            {isCompleted && alreadyReviewed && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 font-bold text-center inline-flex items-center justify-center gap-1.5 w-full">
                <CheckCircle2 className="w-4 h-4 text-[#19C37D]" />
                <span>You rated this hangout!</span>
              </div>
            )}

            {canCancel && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onCancelBooking(booking)}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 font-bold text-xs cursor-pointer"
              >
                {busy
                  ? "Updating..."
                  : booking.status === "CONFIRMED" && booking.paymentId
                  ? "Cancel Booking & Queue Refund"
                  : "Cancel Booking"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
