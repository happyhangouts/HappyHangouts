import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Calendar,
  Clock,
  MapPin,
  MessageCircle,
  Radio,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { BookingRecord, isPartnerPhotoUnlocked } from "../lib/bookings";
import {
  HangoutSessionRecord,
  isBookingCancelledOrClosed,
  isBookingEligibleForMeeting,
} from "../lib/hangoutSessions";
import BlueLightBeacon from "./BlueLightBeacon";
import MeetingVerificationCard from "./MeetingVerificationCard";
import ActiveHangoutPanel from "./ActiveHangoutPanel";
import VenueLocationMap from "./VenueLocationMap";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { audio } from "../utils/audio";

interface SeekerBlueLightTabProps {
  isSignedIn: boolean;
  currentUid: string;
  actorName: string;
  bookings: BookingRecord[];
  hangoutSessions: HangoutSessionRecord[];
  selectedBookingId: string | null;
  partnerPhotoByKey: Record<string, string>;
  reviewedBookingIds?: Set<string>;
  onSelectBookingId: (bookingId: string) => void;
  onReplayMergingHands: (booking: BookingRecord, session: HangoutSessionRecord) => void;
  onOpenReview: (booking: BookingRecord) => void;
  onOpenChat?: (booking: BookingRecord) => void;
  onExploreHome: () => void;
  onGoToBookings: () => void;
  onOpenSignIn: () => void;
}

function parseScheduledTargetMs(booking: BookingRecord): number | null {
  const dateMatch = booking.dayLabel.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (!dateMatch) return null;
  const [, y, m, d] = dateMatch;
  const timeMatch = booking.startHour.match(/(\d{1,2}):(\d{2})/);
  let hh = timeMatch ? parseInt(timeMatch[1], 10) : 18;
  const mm = timeMatch ? parseInt(timeMatch[2], 10) : 0;
  if (/pm/i.test(booking.startHour) && hh < 12) hh += 12;
  if (/am/i.test(booking.startHour) && hh === 12) hh = 0;
  const ts = new Date(
    `${y}-${m}-${d}T${String(hh).padStart(2, "0")}:${String(mm).padStart(
      2,
      "0"
    )}:00+05:30`
  ).getTime();
  return Number.isNaN(ts) ? null : ts;
}

function formatCountdown(targetMs: number | null, nowMs: number): string {
  if (!targetMs) return "Scheduled window ready";
  const diff = targetMs - nowMs;
  if (diff <= 0) return "Meetup window open now";
  const hrs = Math.floor(diff / 3600000);
  const mins = Math.floor((diff % 3600000) / 60000);
  const secs = Math.floor((diff % 60000) / 1000);
  if (hrs >= 24) {
    const days = Math.floor(hrs / 24);
    const remH = hrs % 24;
    return `Starts in ${days}d ${remH}h ${mins}m`;
  }
  return `Starts in ${String(hrs).padStart(2, "0")}h ${String(mins).padStart(
    2,
    "0"
  )}m ${String(secs).padStart(2, "0")}s`;
}

export default function SeekerBlueLightTab({
  isSignedIn,
  currentUid,
  actorName,
  bookings,
  hangoutSessions,
  selectedBookingId,
  partnerPhotoByKey,
  reviewedBookingIds,
  onSelectBookingId,
  onReplayMergingHands,
  onOpenReview,
  onOpenChat,
  onExploreHome,
  onGoToBookings,
  onOpenSignIn,
}: SeekerBlueLightTabProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [pinnedCompletedIds, setPinnedCompletedIds] = useState<string[]>([]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const sessionByBookingId = useMemo(() => {
    const map: Record<string, HangoutSessionRecord> = {};
    for (const s of hangoutSessions) map[s.bookingId] = s;
    return map;
  }, [hangoutSessions]);

  // Pin any hangout that just transitioned to COMPLETED while viewing or within the last 60 minutes unreviewed
  useEffect(() => {
    const recentUnreviewedCompleted = hangoutSessions
      .filter((s) => {
        if (s.status !== "COMPLETED") return false;
        if (reviewedBookingIds?.has(s.bookingId)) return false;
        const endedRecently =
          !s.endedAtMs || Date.now() - s.endedAtMs < 60 * 60 * 1000;
        return endedRecently || s.bookingId === selectedBookingId;
      })
      .map((s) => s.bookingId);

    if (recentUnreviewedCompleted.length > 0) {
      setPinnedCompletedIds((prev) => {
        const merged = new Set([...prev, ...recentUnreviewedCompleted]);
        return merged.size === prev.length ? prev : Array.from(merged);
      });
    }
  }, [hangoutSessions, reviewedBookingIds, selectedBookingId]);

  const relevantBookings = useMemo(() => {
    const pinnedSet = new Set(pinnedCompletedIds);
    return bookings
      .filter((b) => {
        const s = sessionByBookingId[b.bookingId];
        if (isBookingCancelledOrClosed(b.status)) return false;
        const isCompleted =
          b.status === "COMPLETED" ||
          b.status === "completed" ||
          s?.status === "COMPLETED";
        if (isCompleted) {
          const isUnreviewed = !reviewedBookingIds?.has(b.bookingId);
          return (
            Boolean(s) &&
            (pinnedSet.has(b.bookingId) ||
              (b.bookingId === selectedBookingId && isUnreviewed))
          );
        }
        if (s?.status === "CANCELLED" || s?.status === "EXPIRED") {
          return false;
        }
        return isBookingEligibleForMeeting(b.status) || Boolean(s);
      })
      .sort((a, b) => {
        const sa = sessionByBookingId[a.bookingId];
        const sb = sessionByBookingId[b.bookingId];
        const liveA = sa?.blueLightActive ? 2 : sa?.status === "COMPLETED" ? 1 : 0;
        const liveB = sb?.blueLightActive ? 2 : sb?.status === "COMPLETED" ? 1 : 0;
        return liveB - liveA;
      });
  }, [bookings, sessionByBookingId, pinnedCompletedIds, reviewedBookingIds, selectedBookingId]);

  const activeBooking = useMemo(() => {
    if (relevantBookings.length === 0) return null;
    if (selectedBookingId) {
      const found = relevantBookings.find((b) => b.bookingId === selectedBookingId);
      if (found) return found;
    }
    return relevantBookings[0];
  }, [relevantBookings, selectedBookingId]);

  const activeSession = activeBooking
    ? sessionByBookingId[activeBooking.bookingId] || null
    : null;

  const isBlueLightLive = Boolean(
    activeSession &&
      (activeSession.blueLightActive ||
        activeSession.status === "ACTIVE_BLUE_LIGHT" ||
        activeSession.status === "END_REQUESTED" ||
        activeSession.status === "DISPUTED" ||
        activeSession.status === "COMPLETED")
  );

  // Showcase / Empty View when signed out or no confirmed/active booking yet
  if (!isSignedIn || !activeBooking) {
    return (
      <div className="max-w-3xl mx-auto px-5 sm:px-8 py-10">
        <section className="rounded-3xl bg-gradient-to-br from-[#011C92] to-[#0A2EB8] text-white p-8 sm:p-12 text-center space-y-8 shadow-lg">
          <div className="flex justify-center">
            <BlueLightBeacon state="active" size="xl" />
          </div>

          <div className="space-y-2.5 max-w-md mx-auto">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              Safe check-in
            </h1>
            <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
              Swap private 6-character codes in person with your Hangout Partner at a public venue to verify the meetup and start Safe check-in.
            </p>
          </div>

          <div className="max-w-lg mx-auto text-left rounded-2xl bg-white/10 border border-white/15 p-4 space-y-2 text-xs text-white/90">
            <p><strong>What triggers an alert:</strong> [TO CONFIRM]</p>
            <p><strong>Who receives it:</strong> [TO CONFIRM]</p>
            <p><strong>What they do:</strong> [TO CONFIRM]</p>
          </div>

          <p className="text-xs font-semibold text-[#3BACFD] tracking-wide">
            1. Share codes &nbsp;·&nbsp; 2. Check in together &nbsp;·&nbsp; 3. Safe check-in active
          </p>

          <div className="flex flex-wrap justify-center gap-3">
            {!isSignedIn ? (
              <button
                type="button"
                onClick={onOpenSignIn}
                className="btn text-xs sm:text-sm"
              >
                Sign In
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onExploreHome}
                  className="btn text-xs sm:text-sm inline-flex items-center gap-1.5"
                >
                  <span>Explore Experiences</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onGoToBookings}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold cursor-pointer"
                >
                  Bookings
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    );
  }

  const partnerPhoto =
    partnerPhotoByKey[activeBooking.partnerId] ||
    partnerPhotoByKey[activeBooking.partnerName];
  const scheduledMs = parseScheduledTargetMs(activeBooking);
  const countdownText = formatCountdown(scheduledMs, nowMs);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-8 py-5 sm:py-8 space-y-5 sm:space-y-7">
      {/* Multi-Booking Switcher when user has >1 active/confirmed hangouts */}
      {relevantBookings.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {relevantBookings.map((b) => {
            const selected = b.bookingId === activeBooking.bookingId;
            const sess = sessionByBookingId[b.bookingId];
            return (
              <button
                key={b.bookingId}
                type="button"
                onClick={() => {
                  audio.playClick();
                  onSelectBookingId(b.bookingId);
                }}
                className={`min-h-[40px] px-3.5 py-2 rounded-2xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                  selected
                    ? "bg-[#011C92] text-white border-[#011C92]"
                    : "bg-white text-[#0B1230] border-[#0A2EB8]/15"
                }`}
              >
                {sess?.blueLightActive ? "● " : ""}
                {b.partnerName} · {b.experienceTitle}
              </button>
            );
          })}
        </div>
      )}

      {/* ACTIVE OR JUST-COMPLETED HANGOUT MODE */}
      {isBlueLightLive && activeSession ? (
        <ActiveHangoutPanel
          booking={activeBooking}
          initialSession={activeSession}
          role="seeker"
          actorName={actorName}
          alreadyReviewed={reviewedBookingIds?.has(activeBooking.bookingId)}
          embedded={true}
          onReplayIntro={() => onReplayMergingHands(activeBooking, activeSession)}
          onOpenReview={onOpenReview}
          onOpenChat={onOpenChat}
        />
      ) : (
        /* UPCOMING CONFIRMED BOOKING — CODE SWAP RITUAL SCREEN */
        <div className="space-y-5">
          {/* Glowing Blue Light Centerpiece Hero */}
          <section className="rounded-3xl bg-gradient-to-br from-[#011C92] via-[#0A2EB8] to-[#011C92] text-white p-6 sm:p-8 text-center space-y-5 shadow-lg">
            <div className="flex justify-center">
              <BlueLightBeacon state="pending" size="xl" />
            </div>

            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#3DAAFC]">
                <Clock className="w-3.5 h-3.5" />
                <span className="tabular-nums">{countdownText}</span>
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
                {activeBooking.experienceTitle}
              </h1>
              <p className="text-xs sm:text-sm text-white/80">
                Swap codes in person with <strong>{activeBooking.partnerName}</strong> to start Safe check-in
              </p>
            </div>

            {/* Other Participant + Venue Card */}
            <div className="max-w-lg mx-auto rounded-2xl bg-white/12 border border-white/15 p-4 flex items-center justify-between gap-3 text-left">
              <div className="flex items-center gap-3 min-w-0">
                <PartnerPhotoBadge
                  unlocked={isPartnerPhotoUnlocked(activeSession?.status || activeBooking.status)}
                  photoUrl={partnerPhoto}
                  name={activeBooking.partnerName}
                  sizeClass="w-12 h-12"
                  tone="dark"
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#3BACFD]">
                    Hangout Partner
                  </p>
                  <p className="font-display text-base font-extrabold text-white truncate">
                    {activeBooking.partnerName}
                  </p>
                  <p className="text-xs text-white/80 truncate flex items-center gap-1">
                    <Calendar className="w-3 h-3 shrink-0" />
                    <span>
                      {activeBooking.dayLabel} · {activeBooking.startHour}
                    </span>
                  </p>
                </div>
              </div>

              <span className="text-xs font-bold text-white/90 text-right shrink-0">
                <MapPin className="w-3.5 h-3.5 inline mr-1 text-[#3DAAFC]" />
                {activeBooking.venue.split(",")[0]}
              </span>
            </div>

            {onOpenChat &&
              isPartnerPhotoUnlocked(activeSession?.status || activeBooking.status) && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      onOpenChat(activeBooking);
                    }}
                    className="min-h-[42px] px-5 py-2 rounded-full bg-[#19C37D] hover:bg-[#15b070] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Message {activeBooking.partnerName.split(" ")[0]} &amp; Plan</span>
                  </button>
                </div>
              )}
          </section>

          {/* Code Exchange + Map */}
          <div className="space-y-6">
            <MeetingVerificationCard
              booking={activeBooking}
              currentUid={currentUid}
              actorName={actorName}
              role="seeker"
              onOpenActiveHangout={(sess, replayIntro) => {
                if (replayIntro) {
                  onReplayMergingHands(activeBooking, sess);
                }
              }}
            />

            <VenueLocationMap
              mode="active-hangout"
              venueLabel={activeBooking.venue}
              heightClass="h-[220px]"
            />
          </div>
        </div>
      )}
    </div>
  );
}
