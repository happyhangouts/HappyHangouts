import React, { useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, RefreshCw, Sparkles } from "lucide-react";
import { BookingRecord } from "../lib/bookings";
import {
  submitBookingReview,
  submitPartnerHangoutFeedback,
} from "../lib/marketplace";
import { audio } from "../utils/audio";
import {
  BLUE_LIGHT_TIERS,
  BlueLightOrbs,
  buildStoryExamples,
  getBlueLightTier,
} from "./BlueLightRatingScale";

interface BlueLightFeedbackFormProps {
  booking: BookingRecord;
  role?: "seeker" | "partner";
  actorName?: string;
  alreadySubmitted?: boolean;
  compact?: boolean;
  onSubmitted?: () => void;
  onDoneAction?: () => void;
  doneActionLabel?: string;
}

export default function BlueLightFeedbackForm({
  booking,
  role = "seeker",
  actorName,
  alreadySubmitted = false,
  compact = false,
  onSubmitted,
  onDoneAction,
  doneActionLabel = "Done",
}: BlueLightFeedbackFormProps) {
  const [blueLights, setBlueLights] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [hoveredLight, setHoveredLight] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [selectedVibes, setSelectedVibes] = useState<string[]>([]);
  const [comment, setComment] = useState("");
  const [exampleVariant, setExampleVariant] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(alreadySubmitted);

  const activeTier = useMemo(
    () => getBlueLightTier(hoveredLight ?? blueLights),
    [hoveredLight, blueLights]
  );
  const committedTier = useMemo(() => getBlueLightTier(blueLights), [blueLights]);

  const isPartner = role === "partner";
  const peerDisplayName = isPartner ? booking.seekerName : booking.partnerName;
  const vibeOptions = isPartner
    ? committedTier.partnerVibes
    : committedTier.seekerVibes;

  const storyExamples = useMemo(
    () =>
      buildStoryExamples({
        level: blueLights,
        selectedVibes,
        peerName: peerDisplayName,
        experienceTitle: booking.experienceTitle,
        role: isPartner ? "partner" : "seeker",
        variant: exampleVariant,
      }),
    [blueLights, selectedVibes, peerDisplayName, booking.experienceTitle, isPartner, exampleVariant]
  );

  const handleSelectLight = (level: 1 | 2 | 3 | 4 | 5) => {
    audio.playClick();
    setBlueLights(level);
    const nextTier = BLUE_LIGHT_TIERS[level];
    const allowed = new Set(isPartner ? nextTier.partnerVibes : nextTier.seekerVibes);
    setSelectedVibes((prev) => prev.filter((v) => allowed.has(v)));
  };

  const toggleVibe = (tag: string) => {
    audio.playClick();
    setSelectedVibes((prev) => {
      if (prev.includes(tag)) return prev.filter((t) => t !== tag);
      if (prev.length >= 5) return prev;
      return [...prev, tag];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmed = comment.trim();
    const composedComment =
      trimmed.length >= 3
        ? trimmed
        : selectedVibes.length > 0
        ? `${committedTier.title} (${blueLights}/5 Blue Lights) — ${selectedVibes.join(", ")}`
        : "";

    if (composedComment.length < 3) {
      setErrorMsg("Drop a short comment (at least 3 characters) or pick a vibe tag.");
      return;
    }

    setSubmitting(true);
    audio.playClick();
    try {
      if (isPartner) {
        await submitPartnerHangoutFeedback({
          bookingId: booking.bookingId,
          partnerUid: booking.partnerUid,
          partnerName: actorName || booking.partnerName,
          partnerId: booking.partnerId,
          seekerUid: booking.seekerUid,
          seekerName: booking.seekerName,
          blueLights,
          vibeTags: selectedVibes,
          comment: composedComment,
        });
      } else {
        await submitBookingReview({
          bookingId: booking.bookingId,
          seekerUid: booking.seekerUid,
          seekerName: actorName || booking.seekerName,
          partnerUid: booking.partnerUid,
          partnerId: booking.partnerId,
          rating: blueLights,
          vibeTags: selectedVibes,
          comment: composedComment,
        });
      }
      audio.playSuccess();
      setDone(true);
      onSubmitted?.();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not send your Blue Light feedback.");
    } finally {
      setSubmitting(false);
    }
  };

  const glowPercent = ((hoveredLight ?? blueLights) - 1) * 25;

  if (done || alreadySubmitted) {
    return (
      <div className="text-center space-y-3.5 py-3">
        <div className="relative w-14 h-14 mx-auto flex items-center justify-center">
          <span className="absolute inset-0 rounded-full bg-[#3DAAFC]/20 animate-ping" />
          <span className="relative w-12 h-12 rounded-full bg-gradient-to-br from-[#7DD3FC] via-[#3DAAFC] to-[#011C92] flex items-center justify-center text-white shadow-[0_0_24px_rgba(61,170,252,0.75)]">
            <CheckCircle2 className="w-6 h-6" />
          </span>
        </div>
        <div className="space-y-1">
          {!alreadySubmitted && (
            <div className="flex justify-center">
              <BlueLightOrbs rating={blueLights} size="sm" showLabel />
            </div>
          )}
          <h4 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230]">
            {alreadySubmitted && !done
              ? "Blue Light Feedback Already Sent!"
              : `${blueLights}/5 Blue Lights Sent!`}
          </h4>
          <p className="text-xs text-[#475569] leading-relaxed max-w-xs mx-auto">
            {isPartner
              ? `Your Blue Light feedback for your hangout with ${peerDisplayName} is saved.`
              : `Your ${committedTier.title} Blue Light review is now published on ${peerDisplayName}'s profile.`}
          </p>
        </div>
        {onDoneAction && (
          <button
            type="button"
            onClick={onDoneAction}
            className="w-full min-h-[44px] rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-extrabold text-xs cursor-pointer transition-colors"
          >
            {doneActionLabel}
          </button>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={compact ? "space-y-4" : "space-y-5"}>
      {/* Interactive 1-5 Blue Lights Orb Selector */}
      <div className="rounded-2xl bg-gradient-to-b from-[#04124A] to-[#0A2EB8] p-4 sm:p-5 text-white space-y-4 shadow-inner">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#93C5FD]">
            Tap 1–5 Blue Lights · {peerDisplayName}
          </span>
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
              activeTier.level === 5
                ? "bg-[#3DAAFC]/25 text-white border-[#7DD3FC]"
                : "bg-white/10 text-white border-white/20"
            }`}
          >
            {activeTier.emoji} {activeTier.level}/5 · {activeTier.title}
          </span>
        </div>

        {/* Orbs + Progressive Light Bar */}
        <div className="relative px-1 pt-1">
          <div className="absolute left-6 right-6 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-white/15 overflow-hidden pointer-events-none">
            <div
              className="h-full bg-gradient-to-r from-[#3DAAFC] via-[#7DD3FC] to-white transition-all duration-300"
              style={{ width: `${glowPercent}%` }}
            />
          </div>
          <div className="relative flex items-center justify-between gap-1.5">
            {([1, 2, 3, 4, 5] as const).map((level) => {
              const active = level <= (hoveredLight ?? blueLights);
              const isPeak = level === 5 && (hoveredLight ?? blueLights) === 5;
              const tier = BLUE_LIGHT_TIERS[level];
              return (
                <button
                  key={level}
                  type="button"
                  onMouseEnter={() => setHoveredLight(level)}
                  onMouseLeave={() => setHoveredLight(null)}
                  onClick={() => handleSelectLight(level)}
                  aria-label={`${level} Blue Light${level === 1 ? "" : "s"} — ${tier.title}`}
                  aria-pressed={blueLights === level}
                  className="group flex flex-col items-center gap-1.5 min-w-[48px] min-h-[48px] justify-center cursor-pointer focus:outline-none"
                >
                  <span
                    className={`relative w-11 h-11 rounded-full flex items-center justify-center font-display text-sm font-extrabold transition-all duration-200 ${
                      active
                        ? `bg-gradient-to-br ${tier.glowClass} text-white border-2 border-white scale-105`
                        : "bg-white/10 text-white/55 border border-white/25 hover:bg-white/20"
                    }`}
                  >
                    {isPeak && (
                      <span className="absolute -inset-1.5 rounded-full bg-[#3DAAFC]/40 animate-ping pointer-events-none" />
                    )}
                    <span className="relative">{level}</span>
                  </span>
                </button>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] font-bold text-[#93C5FD] mt-1.5 px-1">
            <span>1 · Bad</span>
            <span>3 · Good</span>
            <span>5 · Impressive!</span>
          </div>
        </div>

        {/* Live Mood Prompt */}
        <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 text-xs">
          <p className="font-extrabold text-white">{activeTier.subtitle}</p>
          <p className="text-[#DBEAFE] text-[11px] leading-relaxed mt-0.5">
            {activeTier.prompt}
          </p>
        </div>
      </div>

      {/* Quick Vibe Chips */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-[#0B1230] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#0A2EB8]" />
            Quick Vibe Highlights (Optional)
          </span>
          <span className="text-[11px] text-[#64748B] tabular-nums">
            {selectedVibes.length}/5 picked
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          {vibeOptions.map((tag) => {
            const picked = selectedVibes.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleVibe(tag)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  picked
                    ? "bg-[#0A2EB8] text-white border-[#0A2EB8] shadow-sm"
                    : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15 hover:border-[#3DAAFC]"
                }`}
              >
                {picked ? `✓ ${tag}` : `+ ${tag}`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Expressive Comment Box + Smart Tap-to-Use Examples */}
      <div className="space-y-2.5">
        <label className="block space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#0B1230]">
              Your Story / Comment *
            </span>
            <span className="text-[11px] text-[#64748B] tabular-nums">
              {comment.length}/500
            </span>
          </div>
          <textarea
            required={selectedVibes.length === 0}
            minLength={selectedVibes.length > 0 ? 0 : 3}
            maxLength={500}
            rows={compact ? 2 : 3}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder={storyExamples[0] || committedTier.placeholder}
            className="w-full text-xs rounded-2xl border border-[#0A2EB8]/20 bg-[#F9FBFF] px-3.5 py-2.5 focus:outline-none focus:border-[#0A2EB8]"
          />
        </label>

        <div className="rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/12 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#0021A5] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#3BACFD]" />
              <span>
                {selectedVibes.length > 0
                  ? "Examples matching your vibe (tap to use):"
                  : "Not sure what to write? Tap an example:"}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setExampleVariant((v) => v + 1);
              }}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0A2EB8] hover:text-[#0021A5] cursor-pointer shrink-0"
              aria-label="Show another wording"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Shuffle</span>
            </button>
          </div>
          <div className="space-y-1.5">
            {storyExamples.map((sample, idx) => {
              const isSelected = comment.trim() === sample.trim();
              return (
                <button
                  key={`${blueLights}-${selectedVibes.join("|")}-${idx}-${exampleVariant}`}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setComment(sample.slice(0, 500));
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-[11px] leading-relaxed border transition-all cursor-pointer ${
                    isSelected
                      ? "bg-[#0021A5] text-white border-[#0021A5] font-semibold"
                      : "bg-white text-slate-700 border-[#0A2EB8]/12 hover:border-[#3BACFD] hover:text-[#0021A5]"
                  }`}
                >
                  &ldquo;{sample}&rdquo;
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full min-h-[48px] py-3 px-5 rounded-full bg-gradient-to-r from-[#0A2EB8] to-[#3DAAFC] hover:from-[#011C92] hover:to-[#0A2EB8] text-white font-extrabold text-xs shadow-lg cursor-pointer transition-all disabled:opacity-60"
      >
        {submitting
          ? "Sending Blue Lights..."
          : `Send ${blueLights}/5 Blue Lights (${committedTier.title})`}
      </button>
    </form>
  );
}
