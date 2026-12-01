import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flag,
  Loader2,
  MapPin,
  Navigation,
  PhoneCall,
  ShieldAlert,
  Sparkles,
  Star,
  UserCheck,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { BookingRecord } from "../lib/bookings";
import {
  HangoutSessionRecord,
  getBluePointsForDuration,
  raiseHangoutDispute,
  requestOrConfirmEndHangout,
  selfTestConfirmPeerEndHangout,
  subscribeHangoutSession,
  toggleHangoutLocationSharing,
  triggerHangoutSos,
} from "../lib/hangoutSessions";
import BlueLightBeacon from "./BlueLightBeacon";
import { LOGO_IMAGE_PATH } from "./HappyHangoutsLogo";
import VenueLocationMap from "./VenueLocationMap";
import { audio } from "../utils/audio";

export interface ActiveHangoutPanelProps {
  booking: BookingRecord;
  initialSession: HangoutSessionRecord;
  role: "seeker" | "partner";
  actorName: string;
  embedded?: boolean;
  onReplayIntro?: () => void;
  onClose?: () => void;
  onOpenReview?: (booking: BookingRecord) => void;
}

function formatElapsed(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, "0")).join(":");
}

export default function ActiveHangoutPanel({
  booking,
  initialSession,
  role,
  actorName,
  embedded = false,
  onReplayIntro,
  onClose,
  onOpenReview,
}: ActiveHangoutPanelProps) {
  const { isAdmin } = useAuth();
  const [session, setSession] = useState<HangoutSessionRecord>(initialSession);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [locationBusy, setLocationBusy] = useState(false);
  const [consentChecked, setConsentChecked] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [endingBusy, setEndingBusy] = useState(false);
  const [selfTestEndBusy, setSelfTestEndBusy] = useState(false);

  const canSelfTest = Boolean(
    isAdmin || booking.partnerUid.startsWith("platform_partner_")
  );

  const [showSosPanel, setShowSosPanel] = useState(false);
  const [sosDetails, setSosDetails] = useState("");
  const [sosBusy, setSosBusy] = useState(false);

  const [showDisputePanel, setShowDisputePanel] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const [disputeBusy, setDisputeBusy] = useState(false);

  useEffect(() => {
    setSession(initialSession);
  }, [initialSession]);

  useEffect(() => {
    if (!booking?.bookingId) return;
    return subscribeHangoutSession(booking.bookingId, (s) => {
      if (s) setSession(s);
    });
  }, [booking?.bookingId]);

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const isCompleted = session.status === "COMPLETED";
  const isCancelled =
    session.status === "CANCELLED" || session.status === "EXPIRED";
  const isDisputed = session.status === "DISPUTED";
  const isEndRequested = session.status === "END_REQUESTED";

  const iConfirmedEnd =
    role === "seeker" ? session.seekerConfirmedEnd : session.partnerConfirmedEnd;
  const peerConfirmedEnd =
    role === "seeker" ? session.partnerConfirmedEnd : session.seekerConfirmedEnd;

  const iShareLocation =
    role === "seeker"
      ? session.seekerLocationShared
      : session.partnerLocationShared;
  const peerSharesLocation =
    role === "seeker"
      ? session.partnerLocationShared
      : session.seekerLocationShared;
  const peerLat = role === "seeker" ? session.partnerLat : session.seekerLat;
  const peerLng = role === "seeker" ? session.partnerLng : session.seekerLng;
  const peerName = role === "seeker" ? session.partnerName : session.seekerName;

  const startMs = session.startedAtMs || nowMs;
  const elapsedMs =
    (isCompleted && session.endedAtMs ? session.endedAtMs : nowMs) - startMs;

  const startTimeFormatted = new Date(startMs).toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
  });
  const endTimeFormatted = session.endedAtMs
    ? new Date(session.endedAtMs).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  const beaconState = isCompleted
    ? "completed"
    : isCancelled
    ? "stopped"
    : session.blueLightActive
    ? "active"
    : "pending";

  const handleToggleLocation = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const nextEnabled = !iShareLocation;
    if (nextEnabled && !consentChecked) {
      setErrorMsg(
        "Tick the explicit consent checkbox before sharing your GPS location."
      );
      return;
    }

    setLocationBusy(true);
    audio.playClick();

    const applyToggle = async (coords?: { lat: number; lng: number } | null) => {
      try {
        await toggleHangoutLocationSharing({
          session,
          actorName,
          enabled: nextEnabled,
          coords,
        });
        setStatusMsg(
          nextEnabled
            ? "Live hangout location sharing enabled with your verified peer."
            : "Location sharing stopped."
        );
      } catch (err: any) {
        setErrorMsg(err?.message || "Could not update location sharing.");
      } finally {
        setLocationBusy(false);
      }
    };

    if (nextEnabled && typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyToggle({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          });
        },
        () => {
          applyToggle(null);
        },
        { enableHighAccuracy: true, timeout: 7000 }
      );
    } else {
      await applyToggle(null);
    }
  };

  const handleEndHangout = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setEndingBusy(true);
    audio.playClick();
    try {
      const res = await requestOrConfirmEndHangout({
        session,
        booking,
        actorName,
      });
      if (res.bothConfirmed) {
        audio.playSuccess();
        setStatusMsg(
          `Hangout Completed! Blue Light stopped and +${res.bluePointsAwarded} Blue Points awarded.`
        );
      } else {
        setStatusMsg(
          "Completion recorded — waiting for the other participant to confirm."
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not confirm end of hangout.");
    } finally {
      setEndingBusy(false);
    }
  };

  const handleSelfTestPeerEnd = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setSelfTestEndBusy(true);
    audio.playClick();
    try {
      const res = await selfTestConfirmPeerEndHangout({
        session,
        booking,
        actorName,
      });
      audio.playSuccess();
      setStatusMsg(
        `Hangout Completed! Blue Light stopped and +${res.bluePointsAwarded} Blue Points awarded.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not complete peer end confirmation.");
    } finally {
      setSelfTestEndBusy(false);
    }
  };

  const handleSendSos = async (e: React.FormEvent) => {
    e.preventDefault();
    setSosBusy(true);
    setErrorMsg(null);
    audio.playBeacon();

    const sendNow = async (coords?: { lat: number; lng: number } | null) => {
      try {
        await triggerHangoutSos({
          session,
          actorName,
          details:
            sosDetails.trim() ||
            "Emergency SOS triggered from Active Hangout screen.",
          coords,
        });
        setShowSosPanel(false);
        setSosDetails("");
        setStatusMsg(
          "SOS Alert sent to Happy Hangouts Safety Admins and your peer. Call 112 immediately if in immediate danger."
        );
      } catch (err: any) {
        setErrorMsg(err?.message || "Failed to dispatch SOS alert.");
      } finally {
        setSosBusy(false);
      }
    };

    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          sendNow({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        () => sendNow(null),
        { timeout: 4000 }
      );
    } else {
      await sendNow(null);
    }
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disputeReason.trim().length < 5) {
      setErrorMsg("Please describe why the hangout completion is disputed.");
      return;
    }
    setDisputeBusy(true);
    setErrorMsg(null);
    try {
      await raiseHangoutDispute({
        session,
        actorName,
        reason: disputeReason.trim(),
      });
      setShowDisputePanel(false);
      setDisputeReason("");
      setStatusMsg(
        "Dispute logged & sent to Happy Hangouts Admin Support for resolution."
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not raise dispute.");
    } finally {
      setDisputeBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Embedded Signature Blue Light Status Banner (Shown on Blue Light Tab) */}
      {embedded && (
        <div className="rounded-3xl bg-gradient-to-br from-[#011C92] via-[#0A2EB8] to-[#011C92] text-white p-6 text-center space-y-3 shadow-lg">
          <div className="flex items-center justify-center gap-4">
            <img
              src={LOGO_IMAGE_PATH}
              alt="Happy Hangouts official logo"
              className="w-16 h-16 rounded-2xl object-cover shadow-lg border-2 border-white/60 bg-white"
            />
            <BlueLightBeacon state={beaconState} size="xl" />
          </div>
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#3DAAFC]">
            <span
              className={`w-2 h-2 rounded-full ${
                isCompleted
                  ? "bg-[#19C37D]"
                  : "bg-[#3DAAFC] animate-pulse"
              }`}
              aria-hidden="true"
            />
            <span>
              {isCompleted
                ? "HANGOUT COMPLETED"
                : isDisputed
                ? "UNDER SUPPORT REVIEW"
                : isEndRequested
                ? "HANGOUT ACTIVE · CONFIRM END"
                : "HANGOUT ACTIVE"}
            </span>
          </div>
          <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
            {isCompleted
              ? "Verified Hangout Complete!"
              : "Your Happy Hangout Has Started!"}
          </h3>
          <p className="text-xs sm:text-sm text-white/80">
            {session.activityTitle} · {session.seekerName} &amp; {session.partnerName}
          </p>
          {onReplayIntro && (
            <div>
              <button
                type="button"
                onClick={onReplayIntro}
                className="min-h-[40px] px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FFC83D]" />
                <span>Replay Happy Key Merge Animation</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Elapsed Timer + Start Time */}
      <div className="rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 p-4 flex items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" />
            <span>{isCompleted ? "Total Duration" : "Live Elapsed Timer"}</span>
          </span>
          <p className="font-mono text-3xl font-black text-[#011C92] tabular-nums mt-0.5">
            {formatElapsed(elapsedMs)}
          </p>
          <p className="text-xs text-[#475569] mt-0.5">
            Booked: {booking.durationLabel} · Verified start at{" "}
            <strong className="text-[#0B1230]">{startTimeFormatted}</strong>
            {endTimeFormatted ? ` · Ended ${endTimeFormatted}` : ""}
          </p>
        </div>

        <div className="text-right shrink-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#011C92]">
            {!isCompleted && !isCancelled && (
              <span className="w-2 h-2 rounded-full bg-[#3DAAFC] animate-pulse" />
            )}
            <span>{isCompleted ? "Completed" : "● HANGOUT ACTIVE"}</span>
          </span>
          <p className="text-xs font-bold text-[#0A2EB8] mt-1 tabular-nums">
            {session.bluePointsAwarded > 0
              ? `+${session.bluePointsAwarded} Blue Points`
              : `${getBluePointsForDuration(session.durationKey)} Blue Points on End`}
          </p>
        </div>
      </div>

      {/* Participants & Venue */}
      <div className="rounded-2xl bg-white border border-[#0A2EB8]/12 p-4 space-y-3 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 text-[#0B1230] font-bold">
            <MapPin className="w-4 h-4 text-[#0A2EB8] shrink-0" />
            <span>{session.venue}</span>
          </div>
          <span className="text-[11px] text-[#475569] font-mono tabular-nums whitespace-nowrap">
            #{booking.bookingId.slice(-6)}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-[#F3F7FF] p-3">
            <span className="text-[10px] font-bold uppercase text-[#0A2EB8] block">
              Hangout Seeker
            </span>
            <p className="font-bold text-[#0B1230] truncate mt-0.5">
              {session.seekerName}
            </p>
          </div>
          <div className="rounded-xl bg-[#F3F7FF] p-3">
            <span className="text-[10px] font-bold uppercase text-[#0A2EB8] block">
              Hangout Partner
            </span>
            <p className="font-bold text-[#0B1230] truncate mt-0.5">
              {session.partnerName}
            </p>
          </div>
        </div>
      </div>

      {/* Live Meeting Location Map */}
      <VenueLocationMap
        mode="active-hangout"
        venueLabel={session.venue}
        peerSharedCoords={
          peerSharesLocation && peerLat !== undefined && peerLng !== undefined
            ? { lat: peerLat, lng: peerLng, peerName }
            : null
        }
        heightClass="h-[220px] sm:h-[260px]"
      />

      {/* Feedback Banners */}
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Location Sharing Control with Explicit Consent */}
      {!isCompleted && !isCancelled && (
        <div className="rounded-2xl border border-[#0A2EB8]/15 p-4 space-y-2.5 bg-white">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-[#0A2EB8]" />
              <p className="text-xs font-extrabold text-[#0B1230]">
                Live Location Sharing
              </p>
            </div>
            <span
              className={`text-[11px] font-bold ${
                iShareLocation ? "text-[#19C37D]" : "text-[#475569]"
              }`}
            >
              {iShareLocation ? "Sharing On" : "Off"}
            </span>
          </div>

          {!iShareLocation && (
            <label className="flex items-start gap-2 text-xs text-[#475569] cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#0A2EB8]"
              />
              <span>
                I explicitly consent to share my current GPS coordinates with my verified hangout peer while this Blue Light hangout is active.
              </span>
            </label>
          )}

          <button
            type="button"
            disabled={locationBusy}
            onClick={handleToggleLocation}
            className={`w-full min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer ${
              iShareLocation
                ? "bg-slate-100 hover:bg-slate-200 text-[#0B1230]"
                : "bg-[#F3F7FF] hover:bg-blue-100/70 text-[#0A2EB8] border border-[#0A2EB8]/20"
            }`}
          >
            {locationBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Navigation className="w-4 h-4" />
            )}
            <span>
              {iShareLocation
                ? "Stop Sharing My Location"
                : "Share Live Location (With Consent)"}
            </span>
          </button>

          {peerSharesLocation && (
            <div className="p-2.5 rounded-xl bg-[#F3F7FF] text-xs flex items-center justify-between gap-2">
              <span className="font-semibold text-[#011C92]">
                {peerName} is sharing live location on the map above
              </span>
              {peerLat !== undefined && peerLng !== undefined && (
                <a
                  href={`https://www.google.com/maps?q=${peerLat},${peerLng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="font-bold text-[#0A2EB8] inline-flex items-center gap-1 underline shrink-0"
                >
                  <span>Open Maps</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </div>
      )}

      {/* Completion Summary or Mutual End Hangout Control */}
      {isCompleted ? (
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#19C37D]" />
            <div>
              <p className="text-sm font-extrabold text-[#0B1230]">
                Hangout Successfully Completed!
              </p>
              <p className="text-xs text-[#475569]">
                +{session.bluePointsAwarded} Blue Points credited ·{" "}
                {role === "partner"
                  ? `Payout ₹${booking.partnerPayoutInr} queued`
                  : "Verified hangout recorded"}
              </p>
            </div>
          </div>

          {role === "seeker" && onOpenReview && (
            <button
              type="button"
              onClick={() => {
                onClose?.();
                onOpenReview(booking);
              }}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Star className="w-4 h-4" />
              <span>Rate &amp; Review Your Hangout</span>
            </button>
          )}
        </div>
      ) : isDisputed ? (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2 text-xs">
          <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
            <Flag className="w-4 h-4 text-amber-700" />
            <span>End Hangout Disputed · Admin Support Assigned</span>
          </p>
          <p className="text-amber-900">
            Reason: {session.disputeReason || "Pending Admin review"}. Blue Light will close automatically once Admin resolves the dispute.
          </p>
        </div>
      ) : !isCancelled ? (
        <div className="rounded-2xl border border-[#0A2EB8]/15 bg-white p-4 space-y-3">
          {iConfirmedEnd && !peerConfirmedEnd && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950 space-y-2.5">
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-amber-700 shrink-0" />
                <span>Waiting for the other participant to confirm completion.</span>
              </div>
              {canSelfTest && (
                <button
                  type="button"
                  disabled={selfTestEndBusy}
                  onClick={handleSelfTestPeerEnd}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {selfTestEndBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Sparkles className="w-4 h-4" />
                  )}
                  <span>Self-Test: Confirm Peer End Hangout</span>
                </button>
              )}
            </div>
          )}

          {!iConfirmedEnd && peerConfirmedEnd && (
            <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#3DAAFC]/50 text-xs font-bold text-[#011C92] flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-[#0A2EB8] shrink-0" />
              <span>
                {peerName} requested to end the hangout. Tap below to confirm completion.
              </span>
            </div>
          )}

          {!iConfirmedEnd && (
            <button
              type="button"
              disabled={endingBusy}
              onClick={handleEndHangout}
              className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {endingBusy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[#19C37D]" />
              )}
              <span>
                {peerConfirmedEnd ? "Confirm Hangout Completed" : "End Hangout"}
              </span>
            </button>
          )}

          {(isEndRequested || iConfirmedEnd || peerConfirmedEnd) && (
            <button
              type="button"
              onClick={() => setShowDisputePanel((p) => !p)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 hover:bg-amber-50 text-xs font-bold text-[#475569] inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Flag className="w-3.5 h-3.5 text-amber-600" />
              <span>Report End Disagreement / Contact Admin</span>
            </button>
          )}

          {showDisputePanel && (
            <form
              onSubmit={handleSubmitDispute}
              className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-2"
            >
              <textarea
                rows={2}
                required
                minLength={5}
                maxLength={300}
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="Explain why you disagree on ending or need Admin review..."
                className="w-full text-xs rounded-xl border border-amber-300 bg-white p-2.5"
              />
              <button
                type="submit"
                disabled={disputeBusy}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                {disputeBusy ? "Escalating..." : "Escalate to Admin Support"}
              </button>
            </form>
          )}
        </div>
      ) : null}

      {/* SOS Emergency Safety Bar */}
      {!isCompleted && !isCancelled && (
        <div>
          {!showSosPanel ? (
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setShowSosPanel(true);
              }}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>SOS Safety Assistance</span>
            </button>
          ) : (
            <form
              onSubmit={handleSendSos}
              className="rounded-2xl bg-rose-50 border-2 border-rose-300 p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-rose-900 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Confirm Emergency SOS Alert</span>
                </span>
                <button
                  type="button"
                  onClick={() => setShowSosPanel(false)}
                  className="text-xs font-bold text-rose-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="flex flex-wrap gap-2 text-xs">
                <a
                  href="tel:112"
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-rose-700 text-white font-bold inline-flex items-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Call 112 (Emergency)</span>
                </a>
                <a
                  href="tel:+917217813236"
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-rose-300 text-rose-900 font-bold inline-flex items-center gap-1.5"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>Helpline +91 72178 13236</span>
                </a>
              </div>

              <input
                type="text"
                maxLength={350}
                value={sosDetails}
                onChange={(e) => setSosDetails(e.target.value)}
                placeholder="Optional note for Safety Team (e.g. Gate 2, need help)"
                className="w-full text-xs"
              />

              <button
                type="submit"
                disabled={sosBusy}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-extrabold text-xs cursor-pointer"
              >
                {sosBusy ? "Dispatching SOS..." : "Send Live SOS Alert Now"}
              </button>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
