import React, { useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CalendarCheck,
  Check,
  CreditCard,
  Info,
  Loader2,
  MapPin,
  MessageCircle,
  Radio,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { formatDurationLabel } from "../lib/firebase";
import { BookingRecord, isPartnerPhotoUnlocked } from "../lib/bookings";
import { BookingRequestRecord } from "../lib/marketplace";
import {
  HangoutSessionRecord,
  isBookingEligibleForMeeting,
} from "../lib/hangoutSessions";
import BlueLightBeacon from "./BlueLightBeacon";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { HangoutChatPartnerInfo } from "./HangoutChatDrawer";
import { audio } from "../utils/audio";

export type BookingBucketKey = "upcoming" | "active" | "completed" | "cancelled";

interface SeekerBookingsTabProps {
  isSignedIn: boolean;
  bookings: BookingRecord[];
  requests: BookingRequestRecord[];
  hangoutSessions: HangoutSessionRecord[];
  partnerNameById: Record<string, string>;
  partnerPhotoByKey: Record<string, string>;
  partnerInfoByKey?: Record<string, HangoutChatPartnerInfo>;
  reviewedBookingIds: Set<string>;
  busyId: string | null;
  noticeMsg?: string | null;
  onApproveRequest: (req: BookingRequestRecord) => void;
  onCancelRequest: (req: BookingRequestRecord) => void;
  onPayRequest: (req: BookingRequestRecord) => void;
  onOpenBookingDetails: (booking: BookingRecord) => void;
  onOpenBlueLight: (bookingId: string) => void;
  onReviewBooking: (booking: BookingRecord) => void;
  onOpenRequestChat?: (req: BookingRequestRecord) => void;
  onOpenBookingChat?: (booking: BookingRecord) => void;
  onExploreHome: () => void;
  onOpenSignIn: () => void;
  canSelfTestAdmin?: boolean;
  onAutoAcceptBooking?: (booking: BookingRecord) => void;
  onAutoAcceptRequest?: (req: BookingRequestRecord) => void;
}

function classifyBookingBucket(
  b: BookingRecord,
  sess?: HangoutSessionRecord
): BookingBucketKey {
  if (
    sess?.status === "COMPLETED" ||
    b.status === "COMPLETED" ||
    b.status === "completed"
  ) {
    return "completed";
  }
  if (
    sess?.blueLightActive ||
    sess?.status === "ACTIVE_BLUE_LIGHT" ||
    sess?.status === "END_REQUESTED" ||
    sess?.status === "DISPUTED" ||
    b.status === "checked_in"
  ) {
    return "active";
  }
  if (
    [
      "cancelled",
      "CANCELLED",
      "declined",
      "PARTNER_DECLINED",
      "expired",
      "EXPIRED",
      "REFUND_PENDING",
    ].includes(b.status) ||
    sess?.status === "CANCELLED" ||
    sess?.status === "EXPIRED"
  ) {
    return "cancelled";
  }
  return "upcoming";
}

function classifyRequestBucket(r: BookingRequestRecord): BookingBucketKey {
  if (
    r.status === "CANCELLED" ||
    r.status === "PARTNER_DECLINED" ||
    r.status === "EXPIRED"
  ) {
    return "cancelled";
  }
  return "upcoming";
}

export default function SeekerBookingsTab({
  isSignedIn,
  bookings,
  requests,
  hangoutSessions,
  partnerNameById,
  partnerPhotoByKey,
  partnerInfoByKey = {},
  reviewedBookingIds,
  busyId,
  noticeMsg,
  onApproveRequest,
  onCancelRequest,
  onPayRequest,
  onOpenBookingDetails,
  onOpenBlueLight,
  onReviewBooking,
  onOpenRequestChat,
  onOpenBookingChat,
  onExploreHome,
  onOpenSignIn,
  canSelfTestAdmin = false,
  onAutoAcceptBooking,
  onAutoAcceptRequest,
}: SeekerBookingsTabProps) {
  const [bucket, setBucket] = useState<BookingBucketKey>("upcoming");

  const sessionByBookingId = useMemo(() => {
    const map: Record<string, HangoutSessionRecord> = {};
    for (const s of hangoutSessions) map[s.bookingId] = s;
    return map;
  }, [hangoutSessions]);

  // Filter out CONFIRMED requests that already became bookings so there is no duplicate card
  const standaloneRequests = useMemo(
    () => requests.filter((r) => r.status !== "CONFIRMED"),
    [requests]
  );

  const counts = useMemo(() => {
    const tally: Record<BookingBucketKey, number> = {
      upcoming: 0,
      active: 0,
      completed: 0,
      cancelled: 0,
    };
    for (const b of bookings) {
      tally[classifyBookingBucket(b, sessionByBookingId[b.bookingId])] += 1;
    }
    for (const r of standaloneRequests) {
      tally[classifyRequestBucket(r)] += 1;
    }
    return tally;
  }, [bookings, standaloneRequests, sessionByBookingId]);

  const visibleBookings = useMemo(
    () =>
      bookings.filter(
        (b) => classifyBookingBucket(b, sessionByBookingId[b.bookingId]) === bucket
      ),
    [bookings, sessionByBookingId, bucket]
  );

  const visibleRequests = useMemo(
    () => standaloneRequests.filter((r) => classifyRequestBucket(r) === bucket),
    [standaloneRequests, bucket]
  );

  if (!isSignedIn) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-8 text-center space-y-4 shadow-xs">
          <div className="w-14 h-14 rounded-2xl bg-[#F3F7FF] text-[#0A2EB8] flex items-center justify-center mx-auto">
            <CalendarCheck className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1230]">
              Your Bookings &amp; Hangout Passes
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] max-w-md mx-auto">
              Sign in to track upcoming hangouts, active Safe check-in sessions, completed experiences, and receipts.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={onOpenSignIn}
              className="btn text-xs sm:text-sm"
            >
              Sign In / Create Account
            </button>
            <button
              type="button"
              onClick={onExploreHome}
              className="btn outline text-xs sm:text-sm"
            >
              Browse Partners First
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1230]">
          Bookings
        </h1>
        <button
          type="button"
          onClick={onExploreHome}
          className="min-h-[42px] px-4 py-2 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-bold cursor-pointer"
        >
          + New Hangout
        </button>
      </div>

      {noticeMsg && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-[#0B1230] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
          <span>{noticeMsg}</span>
        </div>
      )}

      {/* Segmented Status Tabs: Upcoming · Active · Completed · Cancelled */}
      <div
        role="tablist"
        aria-label="Booking categories"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white border border-[#0A2EB8]/12 p-1.5 rounded-2xl shadow-2xs"
      >
        {(
          [
            { key: "upcoming", label: "Upcoming" },
            { key: "active", label: "Active" },
            { key: "completed", label: "Completed" },
            { key: "cancelled", label: "Cancelled" },
          ] as { key: BookingBucketKey; label: string }[]
        ).map((t) => {
          const active = bucket === t.key;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                audio.playClick();
                setBucket(t.key);
              }}
              className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-extrabold transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                active
                  ? t.key === "active"
                    ? "bg-[#011C92] text-white"
                    : "bg-[#0A2EB8] text-white"
                  : "text-[#475569] hover:text-[#0B1230] hover:bg-[#F5F8FF]"
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`text-[10px] tabular-nums px-1.5 py-0.5 rounded-md ${
                  active ? "bg-white/20 text-white" : "bg-[#F3F7FF] text-[#0A2EB8]"
                }`}
              >
                {counts[t.key]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Empty State */}
      {visibleBookings.length === 0 && visibleRequests.length === 0 ? (
        <div className="bg-white border border-[#0B1230]/8 rounded-3xl p-10 text-center space-y-4">
          <CalendarCheck className="w-7 h-7 text-[#0A2EB8]/45 mx-auto" />
          <div className="space-y-1">
            <h3 className="font-display text-lg font-bold text-[#0B1230]">
              No {bucket} bookings
            </h3>
            <p className="text-xs text-[#475569] max-w-xs mx-auto">
              {bucket === "upcoming"
                ? "Pick an experience to send your first request."
                : `Your ${bucket} hangouts appear here.`}
            </p>
          </div>
          {bucket === "upcoming" && (
            <button
              type="button"
              onClick={onExploreHome}
              className="btn text-xs"
            >
              Explore Experiences
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Request Cards (Upcoming / Cancelled buckets) */}
          {visibleRequests.map((req) => {
            const partnerName = partnerNameById[req.partnerId] || "Verified Partner";
            const partnerPhoto =
              partnerPhotoByKey[req.partnerId] || partnerPhotoByKey[partnerName];
            const finalDate = req.proposedAltDate || req.requestedDate;
            const finalTime = req.proposedAltTime || req.requestedStartTime;
            const finalVenue = req.proposedAltLocation || req.location;
            const finalPrice = req.proposedAltPriceInr ?? req.proposedPriceInr;

            const canApprove =
              req.status === "PARTNER_ACCEPTED" ||
              req.status === "AWAITING_SEEKER_APPROVAL";
            const isPayPending = req.status === "PAYMENT_PENDING";
            const canCancel = [
              "REQUESTED",
              "PARTNER_ACCEPTED",
              "AWAITING_SEEKER_APPROVAL",
              "PAYMENT_PENDING",
            ].includes(req.status);

            const photoUnlocked = isPartnerPhotoUnlocked(req.status);
            return (
              <article
                key={req.requestId}
                className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-5 shadow-xs flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PartnerPhotoBadge
                        unlocked={photoUnlocked}
                        photoUrl={partnerPhoto}
                        name={partnerName}
                        sizeClass="w-12 h-12"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#0A2EB8] uppercase">
                          {req.status.replace(/_/g, " ")}
                        </p>
                        <h3 className="font-display text-base font-extrabold text-[#0B1230] truncate">
                          {req.activityTitle}
                        </h3>
                        <p className="text-xs text-[#475569] truncate">
                          with {partnerName}
                          {!photoUnlocked && req.status === "REQUESTED"
                            ? " · We hide photos so people choose by interest, not looks. You'll see it once your request is accepted."
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-display text-base font-extrabold text-[#0B1230] tabular-nums block">
                        ₹{finalPrice}
                      </span>
                      <span className="text-[10px] text-[#64748B] block">
                        Hangout Partner time
                      </span>
                    </div>
                  </div>

                  {photoUnlocked && (
                    <div className="rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 p-3 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-[#0B1230]">
                          {partnerName} · Photo &amp; Profile Unlocked
                        </span>
                        {typeof (partnerInfoByKey[req.partnerId] || partnerInfoByKey[partnerName])?.rating === "number" && (
                          <span className="inline-flex items-center gap-0.5 font-bold text-[#0A2EB8]">
                            <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                            {(partnerInfoByKey[req.partnerId] || partnerInfoByKey[partnerName]).rating!.toFixed(1)}
                          </span>
                        )}
                      </div>
                      {(partnerInfoByKey[req.partnerId] || partnerInfoByKey[partnerName])?.bio && (
                        <p className="text-[11px] text-[#475569] line-clamp-2">
                          {(partnerInfoByKey[req.partnerId] || partnerInfoByKey[partnerName]).bio}
                        </p>
                      )}
                      {(partnerInfoByKey[req.partnerId] || partnerInfoByKey[partnerName])?.skills?.length ? (
                        <p className="text-[11px] font-semibold text-[#0A2EB8] truncate">
                          {(partnerInfoByKey[req.partnerId] || partnerInfoByKey[partnerName]).skills!.slice(0, 3).join(" · ")}
                        </p>
                      ) : null}
                    </div>
                  )}

                  <div className="space-y-1 text-xs text-[#475569]">
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                      <span>
                        {finalDate} · {finalTime} IST · {formatDurationLabel(req.durationMinutes)}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                      <span className="truncate">{finalVenue}</span>
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#F5F8FF] px-3 py-2 flex items-center gap-2 text-[11px] font-semibold text-[#0A2EB8]">
                    <BlueLightBeacon
                      state={bucket === "cancelled" ? "stopped" : "pending"}
                      size="sm"
                    />
                    <span>
                      {bucket === "cancelled"
                        ? "Safe check-in inactive · Request closed"
                        : "Safe check-in activates in person once confirmed"}
                    </span>
                  </div>
                </div>

                {(canApprove || isPayPending || canCancel || (photoUnlocked && onOpenRequestChat) || (canSelfTestAdmin && onAutoAcceptRequest)) && (
                  <div className="flex flex-wrap gap-2 pt-2 border-t border-[#0B1230]/8">
                    {photoUnlocked && onOpenRequestChat && bucket !== "cancelled" && (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          onOpenRequestChat(req);
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Open Chat with {partnerName.split(" ")[0]}</span>
                      </button>
                    )}
                    {canSelfTestAdmin &&
                      onAutoAcceptRequest &&
                      [
                        "REQUESTED",
                        "PARTNER_ACCEPTED",
                        "AWAITING_SEEKER_APPROVAL",
                        "PAYMENT_PENDING",
                      ].includes(req.status) && (
                        <button
                          type="button"
                          disabled={busyId === req.requestId}
                          onClick={() => {
                            audio.playClick();
                            onAutoAcceptRequest(req);
                          }}
                          className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          {busyId === req.requestId ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-[#FFC83D]" />
                          )}
                          <span>Auto-Accept &amp; Get Happy Key</span>
                        </button>
                      )}
                    {canApprove && (
                      <button
                        type="button"
                        disabled={busyId === req.requestId}
                        onClick={() => onApproveRequest(req)}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#19C37D] hover:bg-[#15b070] text-[#0B1230] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve &amp; Pay ₹{finalPrice}</span>
                      </button>
                    )}
                    {isPayPending && (
                      <button
                        type="button"
                        onClick={() => onPayRequest(req)}
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <CreditCard className="w-3.5 h-3.5" />
                        <span>Pay ₹{finalPrice} &amp; Confirm</span>
                      </button>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        disabled={busyId === req.requestId}
                        onClick={() => onCancelRequest(req)}
                        className="min-h-[42px] px-3 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Cancel</span>
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}

          {/* Confirmed / Active / Completed / Cancelled Booking Cards */}
          {visibleBookings.map((b) => {
            const sess = sessionByBookingId[b.bookingId];
            const partnerPhoto =
              partnerPhotoByKey[b.partnerId] || partnerPhotoByKey[b.partnerName];
            const isActive = bucket === "active";
            const isCompleted = bucket === "completed";
            const isCancelled = bucket === "cancelled";
            const eligibleForBlueLight =
              isBookingEligibleForMeeting(b.status) && !isCompleted && !isCancelled;
            const reviewed = reviewedBookingIds.has(b.bookingId);

            const blueLightLabel = isActive
              ? "● Safe check-in Active"
              : isCompleted
              ? "Safe check-in Completed ✓"
              : isCancelled
              ? "Safe check-in Stopped"
              : eligibleForBlueLight
              ? "Safe check-in Ready · Swap Codes"
              : "Awaiting Confirmation";

            const photoUnlocked = isPartnerPhotoUnlocked(sess?.status || b.status);
            return (
              <article
                key={b.bookingId}
                className={`rounded-3xl p-5 flex flex-col justify-between gap-4 border transition-all ${
                  isActive
                    ? "bg-gradient-to-br from-[#011C92] to-[#0A2EB8] text-white border-[#3DAAFC]/40 shadow-md"
                    : "bg-white text-[#0B1230] border-[#0A2EB8]/15 shadow-xs"
                }`}
              >
                <div className="space-y-3">
                  {/* Top Row: Partner Photo (unlocked after acceptance) + Title + Price */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PartnerPhotoBadge
                        unlocked={photoUnlocked}
                        photoUrl={partnerPhoto}
                        name={b.partnerName}
                        sizeClass="w-12 h-12"
                        tone={isActive ? "dark" : "light"}
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-[11px] font-bold uppercase ${
                            isActive ? "text-[#3DAAFC]" : "text-[#0A2EB8]"
                          }`}
                        >
                          {b.status.replace(/_/g, " ")} · #{b.bookingId.slice(-6).toUpperCase()}
                        </p>
                        <h3 className="font-display text-base sm:text-lg font-extrabold truncate">
                          {b.experienceTitle}
                        </h3>
                        <p
                          className={`text-xs truncate ${
                            isActive ? "text-white/85" : "text-[#475569]"
                          }`}
                        >
                          Partner: <strong>{b.partnerName}</strong>
                          {!photoUnlocked && (b.status === "pending" || b.status === "REQUESTED")
                            ? " · We hide photos so people choose by interest, not looks. You'll see it once your request is accepted."
                            : ""}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="font-display text-base font-extrabold tabular-nums block">
                        ₹{b.chargedPriceInr}
                      </span>
                      <span
                        className={`text-[10px] block ${
                          isActive ? "text-white/70" : "text-[#64748B]"
                        }`}
                      >
                        Hangout Partner time
                      </span>
                    </div>
                  </div>

                  {/* Revealed Partner Bio / Rating Summary when accepted */}
                  {photoUnlocked &&
                    !isCancelled &&
                    (partnerInfoByKey[b.partnerId] || partnerInfoByKey[b.partnerName]) && (
                      <div
                        className={`rounded-2xl px-3.5 py-2.5 text-xs space-y-1 ${
                          isActive
                            ? "bg-white/12 text-white"
                            : "bg-[#F3F7FF] text-[#0B1230]"
                        }`}
                      >
                        {(partnerInfoByKey[b.partnerId] || partnerInfoByKey[b.partnerName])
                          .bio && (
                          <p
                            className={`text-[11px] line-clamp-2 ${
                              isActive ? "text-white/85" : "text-[#475569]"
                            }`}
                          >
                            {
                              (
                                partnerInfoByKey[b.partnerId] ||
                                partnerInfoByKey[b.partnerName]
                              ).bio
                            }
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {typeof (
                            partnerInfoByKey[b.partnerId] ||
                            partnerInfoByKey[b.partnerName]
                          ).rating === "number" && (
                            <span className="inline-flex items-center gap-0.5 font-bold">
                              <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                              {(
                                partnerInfoByKey[b.partnerId] ||
                                partnerInfoByKey[b.partnerName]
                              ).rating!.toFixed(1)}
                            </span>
                          )}
                          {(
                            partnerInfoByKey[b.partnerId] ||
                            partnerInfoByKey[b.partnerName]
                          ).skills
                            ?.slice(0, 2)
                            .map((sk) => (
                              <span key={sk} className="opacity-85">
                                · {sk}
                              </span>
                            ))}
                        </div>
                      </div>
                    )}

                  {/* Date/Time & Meeting Location */}
                  <div
                    className={`space-y-1 text-xs ${
                      isActive ? "text-white/85" : "text-[#475569]"
                    }`}
                  >
                    <p className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span>
                        {b.dayLabel} · {b.startHour} · {b.durationLabel}
                      </span>
                    </p>
                    <p className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span className="truncate">{b.venue}</span>
                    </p>
                  </div>

                  {/* Blue Light Activation Status */}
                  <div
                    className={`rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs font-bold ${
                      isActive
                        ? "bg-white/15 text-white"
                        : "bg-[#F5F8FF] text-[#0B1230]"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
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
                        size="sm"
                      />
                      <span className="truncate">{blueLightLabel}</span>
                    </div>
                  </div>
                </div>

                {/* Actions Row: Booking Details + Live Chat + Blue Light / Review CTA */}
                <div
                  className={`flex flex-wrap items-center gap-2 pt-3 border-t ${
                    isActive ? "border-white/15" : "border-[#0B1230]/8"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      onOpenBookingDetails(b);
                    }}
                    className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      isActive
                        ? "bg-white/15 hover:bg-white/25 text-white"
                        : "bg-[#F3F7FF] hover:bg-blue-100/70 text-[#0A2EB8]"
                    }`}
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>Details</span>
                  </button>

                  {photoUnlocked && !isCancelled && onOpenBookingChat && (
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        onOpenBookingChat(b);
                      }}
                      className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                        isActive
                          ? "bg-white text-[#011C92] hover:bg-blue-50"
                          : "bg-[#19C37D] hover:bg-[#15b070] text-[#0B1230]"
                      }`}
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Chat</span>
                    </button>
                  )}

                  {(b.status === "pending" || b.status === "REQUESTED") &&
                    onAutoAcceptBooking &&
                    (canSelfTestAdmin || b.partnerUid.startsWith("platform_partner_")) && (
                      <button
                        type="button"
                        disabled={busyId === b.bookingId}
                        onClick={() => {
                          audio.playClick();
                          onAutoAcceptBooking(b);
                        }}
                        className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        {busyId === b.bookingId ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5 text-[#011C92]" />
                        )}
                        <span>Auto-Accept &amp; Get Code</span>
                      </button>
                    )}

                  {(eligibleForBlueLight || isActive) && (
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        onOpenBlueLight(b.bookingId);
                      }}
                      className={`flex-1 min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        isActive
                          ? "bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5]"
                          : "bg-[#0A2EB8] hover:bg-[#011C92] text-white"
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>{isActive ? "Open Active Hangout" : "Open Safe check-in"}</span>
                    </button>
                  )}

                  {isCompleted && !reviewed && (
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        onReviewBooking(b);
                      }}
                      className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-gradient-to-r from-[#0A2EB8] to-[#3DAAFC] hover:from-[#011C92] hover:to-[#0A2EB8] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <span className="w-2.5 h-2.5 rounded-full bg-white shadow-[0_0_6px_#fff]" />
                      <span>1–5 Rating</span>
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
