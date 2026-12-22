import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Radio,
  Sparkles,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { BookingRecord } from "../lib/bookings";
import {
  HangoutSessionRecord,
  ParticipantMeetingCodeRecord,
  claimMyMeetingCode,
  ensureHangoutSessionForBooking,
  isBookingCancelledOrClosed,
  isBookingEligibleForMeeting,
  selfTestRevealPeerCodeAndConfirmPeerLeg,
  subscribeHangoutSession,
  subscribeMyParticipantCode,
  syncExpiredOrCancelledSession,
  verifyPeerMeetingCode,
} from "../lib/hangoutSessions";
import BlueLightBeacon from "./BlueLightBeacon";
import HappyKeyPuzzleVisual from "./HappyKeyPuzzleVisual";
import { audio } from "../utils/audio";

interface MeetingVerificationCardProps {
  booking: BookingRecord;
  currentUid: string;
  actorName: string;
  role: "seeker" | "partner";
  onOpenActiveHangout: (session: HangoutSessionRecord, replayIntro?: boolean) => void;
}

export default function MeetingVerificationCard({
  booking,
  currentUid,
  actorName,
  role,
  onOpenActiveHangout,
}: MeetingVerificationCardProps) {
  const { isAdmin } = useAuth();
  const [session, setSession] = useState<HangoutSessionRecord | null>(null);
  const [myCodeDoc, setMyCodeDoc] =
    useState<ParticipantMeetingCodeRecord | null>(null);
  const [showMyCode, setShowMyCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [enteredCode, setEnteredCode] = useState("");
  const [loadingCode, setLoadingCode] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attemptsLeft, setAttemptsLeft] = useState<number | null>(null);
  const [lockedUntilMs, setLockedUntilMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [selfTestPeerCode, setSelfTestPeerCode] = useState<string | null>(null);
  const [selfTestBusy, setSelfTestBusy] = useState(false);
  const [selfTestCopied, setSelfTestCopied] = useState(false);

  const canSelfTest = Boolean(
    isAdmin || booking.partnerUid.startsWith("platform_partner_")
  );

  const eligible = isBookingEligibleForMeeting(booking.status);
  const closed = isBookingCancelledOrClosed(booking.status);

  useEffect(() => {
    const unsubSession = subscribeHangoutSession(booking.bookingId, setSession);
    return () => {
      unsubSession();
    };
  }, [booking.bookingId]);

  useEffect(() => {
    if (
      !session ||
      (currentUid !== booking.seekerUid && currentUid !== booking.partnerUid)
    ) {
      setMyCodeDoc(null);
      return;
    }
    const unsubCode = subscribeMyParticipantCode(
      booking.bookingId,
      currentUid,
      setMyCodeDoc
    );
    return () => {
      unsubCode();
    };
  }, [session?.bookingId, booking.bookingId, booking.seekerUid, booking.partnerUid, currentUid]);

  // Initialize hangout_sessions/{bookingId} if missing for confirmed booking
  useEffect(() => {
    if (!eligible || session !== null) return;
    ensureHangoutSessionForBooking(booking, actorName).catch(() => {});
  }, [eligible, session, booking, actorName]);

  // Keep expiry / lockout timer fresh
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Automatically sync cancelled / expired booking into session doc
  useEffect(() => {
    if (!session) return;
    if (
      closed &&
      session.status !== "CANCELLED" &&
      session.status !== "COMPLETED"
    ) {
      syncExpiredOrCancelledSession({
        session,
        reasonStatus: "CANCELLED",
        actorName,
      }).catch(() => {});
    } else if (
      nowMs > session.expiresAtMs &&
      !session.blueLightActive &&
      session.status !== "COMPLETED" &&
      session.status !== "EXPIRED" &&
      session.status !== "CANCELLED"
    ) {
      syncExpiredOrCancelledSession({
        session,
        reasonStatus: "EXPIRED",
        actorName,
      }).catch(() => {});
    }
  }, [session, closed, nowMs, actorName]);

  // Fetch / verify personal code from backend when session is active/awaiting
  useEffect(() => {
    if (!session || !eligible) return;
    if (
      session.status === "CANCELLED" ||
      session.status === "EXPIRED" ||
      session.status === "COMPLETED"
    ) {
      return;
    }
    if (
      myCodeDoc &&
      myCodeDoc.codeEpoch === session.codeEpoch &&
      myCodeDoc.code.length === 6
    ) {
      return;
    }
    let cancelled = false;
    setLoadingCode(true);
    claimMyMeetingCode({
      session,
      currentUid,
      bookingStatus: booking.status,
      existingCodeDoc: myCodeDoc,
    })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err?.message || "Could not load your meeting code.");
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCode(false);
      });
    return () => {
      cancelled = true;
    };
  }, [session, eligible, booking.status, currentUid, myCodeDoc]);

  const expiryLabel = useMemo(() => {
    if (!session) return "Active during scheduled window";
    const diffMs = session.expiresAtMs - nowMs;
    if (diffMs <= 0) return "Expired";
    const hrs = Math.floor(diffMs / 3600000);
    const mins = Math.floor((diffMs % 3600000) / 60000);
    if (hrs >= 1) return `Expires in ${hrs}h ${mins}m`;
    return `Expires in ${Math.max(1, mins)}m`;
  }, [session, nowMs]);

  if (!eligible && !session) {
    return null;
  }

  // What leg has the CURRENT caller verified?
  // Seeker verifies Partner's code (`partnerVerified`); Partner verifies Seeker's code (`seekerVerified`).
  const iVerifiedPeer =
    role === "seeker" ? Boolean(session?.partnerVerified) : Boolean(session?.seekerVerified);
  const peerVerifiedMe =
    role === "seeker" ? Boolean(session?.seekerVerified) : Boolean(session?.partnerVerified);
  const peerLabel = role === "seeker" ? booking.partnerName : booking.seekerName;
  const peerRoleTitle = role === "seeker" ? "Hangout Partner" : "Hangout Seeker";
  const isLocked = lockedUntilMs > nowMs;
  const lockoutMinutes = isLocked
    ? Math.max(1, Math.ceil((lockedUntilMs - nowMs) / 60000))
    : 0;

  const isCompleted =
    session?.status === "COMPLETED" ||
    booking.status === "COMPLETED" ||
    booking.status === "completed";
  const isCancelledOrExpired =
    session?.status === "CANCELLED" ||
    session?.status === "EXPIRED" ||
    closed;

  const handleCopyCode = async () => {
    if (!myCodeDoc?.code) return;
    try {
      await navigator.clipboard.writeText(myCodeDoc.code);
      audio.playClick();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback handled silently
    }
  };

  const handleSelfTestGetPeerCode = async () => {
    if (!session) return;
    setErrorMsg(null);
    setSelfTestBusy(true);
    audio.playClick();
    try {
      const res = await selfTestRevealPeerCodeAndConfirmPeerLeg({
        session,
        booking,
        actorName,
      });
      setSelfTestPeerCode(res.peerCode);
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not prepare self-test Happy Key.");
    } finally {
      setSelfTestBusy(false);
    }
  };

  const handleVerifyPeerCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!session) return;
    setErrorMsg(null);
    const cleaned = enteredCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (cleaned.length !== 6) {
      setErrorMsg("Enter the full 6-character meeting code shown on your peer's screen.");
      return;
    }

    setVerifying(true);
    audio.playClick();
    try {
      const res = await verifyPeerMeetingCode({
        session,
        booking,
        enteredCode: cleaned,
        actorName,
      });
      setEnteredCode("");
      setAttemptsLeft(null);
      setLockedUntilMs(0);
      if (res.bothVerified) {
        audio.playBlueLightChime();
        onOpenActiveHangout(
          {
            ...session,
            seekerVerified: true,
            partnerVerified: true,
            blueLightActive: true,
            status: "ACTIVE_BLUE_LIGHT",
            startedAtMs: res.startedAtMs || Date.now(),
            bluePointsAwarded: res.bluePointsAwarded,
          },
          true
        );
      } else {
        audio.playSuccess();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Verification failed.");
      if (typeof err?.attemptsRemaining === "number") {
        setAttemptsLeft(err.attemptsRemaining);
      }
      if (typeof err?.lockedUntilMs === "number" && err.lockedUntilMs > Date.now()) {
        setLockedUntilMs(err.lockedUntilMs);
      }
    } finally {
      setVerifying(false);
    }
  };

  if (isCompleted && session) {
    return (
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <BlueLightBeacon state="completed" size="sm" />
            <div>
              <p className="text-xs font-extrabold text-[#0B1230]">
                Safe check-in Completed · +{session.bluePointsAwarded || 100} Blue Points
              </p>
              <p className="text-[11px] text-[#475569]">
                Verified in person · Safe check-in stopped cleanly
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenActiveHangout(session, false)}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-[#0B1230] cursor-pointer"
          >
            View Summary
          </button>
        </div>
      </div>
    );
  }

  if (isCancelledOrExpired) {
    return (
      <div className="rounded-2xl bg-slate-100 border border-slate-200 p-3.5 flex items-center gap-2.5">
        <BlueLightBeacon state="stopped" size="sm" />
        <div>
          <p className="text-xs font-bold text-slate-700">
            Meeting Codes Expired / Disabled
          </p>
          <p className="text-[11px] text-slate-500">
            This booking window closed or was cancelled. Blue Light is inactive.
          </p>
        </div>
      </div>
    );
  }

  // Active Blue Light / End Requested / Disputed state
  if (
    session &&
    (session.blueLightActive ||
      session.status === "ACTIVE_BLUE_LIGHT" ||
      session.status === "END_REQUESTED" ||
      session.status === "DISPUTED")
  ) {
    return (
      <div className="rounded-2xl bg-[#011C92] text-white p-4 space-y-3 shadow-md">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BlueLightBeacon state="active" size="md" />
            <div className="min-w-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#3DAAFC] block">
                {session.status === "DISPUTED"
                  ? "Disputed · Admin Support Notified"
                  : session.status === "END_REQUESTED"
                  ? "Completion Requested · Confirm End"
                  : "Safe check-in Active · Hangout Started"}
              </span>
              <p className="text-sm font-display font-bold truncate">
                Your Hangout Has Officially Started!
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => onOpenActiveHangout(session, false)}
            className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Radio className="w-4 h-4" />
            <span>Open Active Hangout</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenActiveHangout(session, true)}
            className="min-h-[44px] px-3 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
            title="Replay Signature Hands Animation"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#FFC83D]" />
            <span>Replay Intro</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white border border-[#0A2EB8]/20 p-4 sm:p-5 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <BlueLightBeacon state="pending" size="sm" />
          <div>
            <p className="text-sm sm:text-base font-display font-extrabold text-[#0B1230] leading-snug">
              Have you met your {peerRoleTitle}?
            </p>
            <p className="text-xs text-[#475569] mt-0.5">
              Exchange your Happy Key codes to start your Happy Hangout.
            </p>
          </div>
        </div>
        <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-[#F3F7FF] text-[#0A2EB8] border border-[#0A2EB8]/15 whitespace-nowrap shrink-0">
          {expiryLabel}
        </span>
      </div>

      {/* Physical Two-Piece Happy Key Puzzle Visual */}
      <div className="rounded-2xl bg-gradient-to-b from-[#F5F8FF] to-[#EBF2FF] border border-[#0A2EB8]/12 py-3 px-2">
        <HappyKeyPuzzleVisual
          mode="verification"
          seekerName={booking.seekerName}
          partnerName={booking.partnerName}
          seekerLegVerified={Boolean(session?.seekerVerified)}
          partnerLegVerified={Boolean(session?.partnerVerified)}
        />
        <p className="text-center text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#0A2EB8]/80 mt-1">
          Two Pieces · One Connection
        </p>
      </div>

      {/* My Private Code Box */}
      <div className="rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1">
            <Lock className="w-3 h-3" />
            <span>Your Happy Key Code ({role === "seeker" ? "Seeker" : "Partner"})</span>
          </span>
          <div className="mt-1 flex items-center gap-2">
            {loadingCode && !myCodeDoc ? (
              <span className="text-xs font-semibold text-[#475569] inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating secure code...
              </span>
            ) : (
              <span className="font-mono text-xl font-black tracking-[0.22em] text-[#011C92] tabular-nums">
                {showMyCode && myCodeDoc?.code ? myCodeDoc.code : "••••••"}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              setShowMyCode((prev) => !prev);
            }}
            className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-[#0A2EB8]/20 text-xs font-bold text-[#0B1230] inline-flex items-center gap-1.5 cursor-pointer"
          >
            {showMyCode ? (
              <>
                <EyeOff className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span>Hide</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span>Show Code</span>
              </>
            )}
          </button>

          {myCodeDoc?.code && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[40px] px-3 py-1.5 rounded-lg bg-white border border-[#0A2EB8]/20 text-xs font-bold text-[#0A2EB8] inline-flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{copied ? "Copied" : "Copy"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Two-way Verification Status Badges */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
        <div
          className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
            iVerifiedPeer
              ? "bg-emerald-50 border-emerald-200 text-emerald-900 font-bold"
              : "bg-slate-50 border-slate-200 text-slate-600"
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              iVerifiedPeer ? "text-[#19C37D]" : "text-slate-300"
            }`}
          />
          <span>
            {iVerifiedPeer
              ? `You verified ${peerLabel.split(" ")[0]}'s code`
              : `Enter ${peerLabel.split(" ")[0]}'s code below`}
          </span>
        </div>

        <div
          className={`px-3 py-2 rounded-xl border flex items-center gap-2 ${
            peerVerifiedMe
              ? "bg-emerald-50 border-emerald-200 text-emerald-900 font-bold"
              : "bg-amber-50/70 border-amber-200 text-amber-900"
          }`}
        >
          <CheckCircle2
            className={`w-4 h-4 shrink-0 ${
              peerVerifiedMe ? "text-[#19C37D]" : "text-amber-500"
            }`}
          />
          <span>
            {peerVerifiedMe
              ? `${peerLabel.split(" ")[0]} entered your code ✓`
              : `Waiting for ${peerLabel.split(" ")[0]} to enter your code`}
          </span>
        </div>
      </div>

      {/* Peer Code Entry Form */}
      {!iVerifiedPeer ? (
        <div className="space-y-3">
          <form onSubmit={handleVerifyPeerCode} className="space-y-2">
            <label className="block">
              <span className="text-[11px] font-bold text-[#0B1230] block mb-1">
                Enter {peerRoleTitle}&apos;s Happy Key Code
              </span>
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-4 h-4 text-[#0A2EB8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    maxLength={6}
                    autoCapitalize="characters"
                    autoComplete="off"
                    value={enteredCode}
                    disabled={verifying || isLocked}
                    onChange={(e) =>
                      setEnteredCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "")
                      )
                    }
                    placeholder="e.g. K7M9P2"
                    className="w-full min-h-[44px] pl-9 pr-3 font-mono tracking-[0.22em] font-bold uppercase text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={verifying || isLocked || enteredCode.trim().length !== 6}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] disabled:opacity-50 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {verifying ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying Happy Key...</span>
                    </>
                  ) : (
                    <span>Verify Happy Key</span>
                  )}
                </button>
              </div>
            </label>

            {attemptsLeft !== null && attemptsLeft > 0 && !isLocked && (
              <p className="text-[11px] font-semibold text-amber-800">
                {attemptsLeft} verification attempt(s) remaining before temporary safety lock.
              </p>
            )}
            {isLocked && (
              <p className="text-[11px] font-bold text-rose-700">
                Verification temporarily locked for ~{lockoutMinutes} min after repeated incorrect tries.
              </p>
            )}
          </form>

          {/* Self-Test Mode Helper (Admins & Curated Platform Partner Demos) */}
          {canSelfTest && session && (
            <div className="rounded-xl bg-amber-50/90 border border-amber-300/80 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold text-amber-950 inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Self-Test Preview Mode</span>
                  </p>
                  <p className="text-[11px] text-amber-900">
                    Test the full two-piece Happy Key merge &amp; Safe check-in flow on your own device.
                  </p>
                </div>

                {!selfTestPeerCode && (
                  <button
                    type="button"
                    disabled={selfTestBusy}
                    onClick={handleSelfTestGetPeerCode}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  >
                    {selfTestBusy ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Preparing Code...</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-3.5 h-3.5" />
                        <span>Get {peerRoleTitle}&apos;s Code</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {selfTestPeerCode && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-amber-200/80">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-900 block">
                      {peerRoleTitle}&apos;s Happy Key Code (Peer check-in ready ✓)
                    </span>
                    <span className="font-mono text-lg font-black tracking-[0.22em] text-[#011C92] tabular-nums">
                      {selfTestPeerCode}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setEnteredCode(selfTestPeerCode);
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-xs cursor-pointer"
                    >
                      Fill Code
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(selfTestPeerCode);
                          audio.playClick();
                          setSelfTestCopied(true);
                          window.setTimeout(() => setSelfTestCopied(false), 1600);
                        } catch {
                          // ignore clipboard fallback
                        }
                      }}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-950 font-bold text-xs inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{selfTestCopied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#3DAAFC]/40 text-xs font-semibold text-[#011C92]">
          1 of 2 verified — Share your Happy Key code with <strong>{peerLabel}</strong> so they can enter it on their screen. Blue Light starts as soon as both codes match!
        </div>
      )}

      {errorMsg && (
        <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}
    </div>
  );
}
