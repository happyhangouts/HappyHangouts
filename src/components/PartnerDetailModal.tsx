import React, { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  MapPin,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  X,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import {
  MAX_DURATION_MINUTES,
  clampDurationMinutes,
} from "../lib/firebase";
import {
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
  getPartnerRateRange,
  getPartnerRatesForCategory,
  getTierPriceForMinutes,
  resolveCategoryFromText,
} from "../lib/partners";
import {
  ReviewRecord,
  submitAutomatedBookingRequest,
  subscribePartnerOpenSlots,
  subscribePartnerPublishedReviews,
} from "../lib/marketplace";
import DurationUpgradeStepper from "./DurationUpgradeStepper";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { BlueLightOrbs } from "./BlueLightRatingScale";
import { audio } from "../utils/audio";

export interface PartnerBookingDraft {
  selectedSlotId?: string;
  customDate?: string;
  customTime?: string;
  categoryId?: string;
  selectedActivity?: string;
  selectedHub?: string;
  durationMinutes?: number;
  womenOnlyRequested?: boolean;
  seekerNote?: string;
}

interface PartnerDetailModalProps {
  partner: PartnerProfileRecord | null;
  initialDraft?: PartnerBookingDraft | null;
  onClose: () => void;
  onRequireAuth: (draft?: PartnerBookingDraft) => void;
  onRequestSubmitted?: (requestId: string) => void;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function PartnerDetailModal({
  partner,
  initialDraft,
  onClose,
  onRequireAuth,
  onRequestSubmitted,
}: PartnerDetailModalProps) {
  const { firebaseUser, userProfile } = useAuth();

  const [openSlots, setOpenSlots] = useState<PartnerAvailabilitySlotRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [selectedSlotId, setSelectedSlotId] = useState<string>("");
  const [customDate, setCustomDate] = useState<string>(getTodayIso());
  const [customTime, setCustomTime] = useState<string>("18:00");

  const [selectedActivity, setSelectedActivity] = useState<string>("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("");
  const [selectedHub, setSelectedHub] = useState<string>("");
  const [durationMinutes, setDurationMinutes] = useState<number>(30);
  const [womenOnlyRequested, setWomenOnlyRequested] = useState(false);
  const [seekerNote, setSeekerNote] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedRequestId, setSubmittedRequestId] = useState<string | null>(null);
  const [showReviews, setShowReviews] = useState(false);

  useEffect(() => {
    if (!partner) return;
    const initialAct =
      initialDraft?.selectedActivity || partner.activities[0] || "Curated Experience";
    setSelectedActivity(initialAct);
    setSelectedCategoryId(
      initialDraft?.categoryId ||
        resolveCategoryFromText(initialAct, partner.categoryIds) ||
        partner.categoryIds[0] ||
        "rackets"
    );
    const draftHubLower = (initialDraft?.selectedHub || "").toLowerCase();
    const matchedPartnerHub =
      draftHubLower && draftHubLower !== "all"
        ? partner.hubs.find(
            (h) =>
              h.toLowerCase() === draftHubLower ||
              h.toLowerCase().includes(draftHubLower.split(" ")[0])
          )
        : undefined;
    setSelectedHub(matchedPartnerHub || partner.hubs[0] || partner.city);
    setDurationMinutes(clampDurationMinutes(initialDraft?.durationMinutes ?? 30));
    setWomenOnlyRequested(Boolean(initialDraft?.womenOnlyRequested));
    setCustomDate(initialDraft?.customDate || getTodayIso());
    setCustomTime(initialDraft?.customTime || "18:00");
    setSeekerNote(initialDraft?.seekerNote || "");
    setErrorMsg(null);
    setSubmittedRequestId(null);
    setShowReviews(false);
    setSelectedSlotId(initialDraft?.selectedSlotId || "");

    const unsubSlots = subscribePartnerOpenSlots(partner.partnerId, (slots) => {
      setOpenSlots(slots);
      if (slots.length > 0) {
        setSelectedSlotId((prev) =>
          prev && slots.some((s) => s.slotId === prev) ? prev : slots[0].slotId
        );
      }
    });
    const unsubReviews = subscribePartnerPublishedReviews(
      partner.partnerId,
      (rows) => setReviews(rows)
    );
    return () => {
      unsubSlots();
      unsubReviews();
    };
  }, [partner, initialDraft]);

  const activeSlot = useMemo(
    () => openSlots.find((s) => s.slotId === selectedSlotId) || null,
    [openSlots, selectedSlotId]
  );

  if (!partner) return null;

  const rateRange = getPartnerRateRange(partner);
  const resolvedCategoryId =
    selectedCategoryId ||
    resolveCategoryFromText(selectedActivity, partner.categoryIds) ||
    partner.categoryIds[0] ||
    "rackets";
  const activeTier = getPartnerRatesForCategory(partner, resolvedCategoryId);

  const selectedPrice = getTierPriceForMinutes(activeTier, durationMinutes);
  const nextIncrementInr =
    durationMinutes < MAX_DURATION_MINUTES
      ? Math.max(0, getTierPriceForMinutes(activeTier, durationMinutes + 30) - selectedPrice)
      : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!firebaseUser || !userProfile) {
      onRequireAuth({
        selectedSlotId,
        customDate,
        customTime,
        categoryId: resolvedCategoryId,
        selectedActivity,
        selectedHub,
        durationMinutes,
        womenOnlyRequested,
        seekerNote,
      });
      return;
    }
    if (womenOnlyRequested && userProfile.gender !== "female") {
      setErrorMsg("Women-Only sessions are exclusively for female Seekers.");
      return;
    }
    if (womenOnlyRequested && !partner.womenOnlyEligible) {
      setErrorMsg("Selected partner is an Open Cohort partner, not Women-Only.");
      return;
    }

    const reqDate = activeSlot ? activeSlot.date : customDate;
    const reqTime = activeSlot ? activeSlot.startTime : customTime;

    setSubmitting(true);
    audio.playClick();
    try {
      const created = await submitAutomatedBookingRequest({
        seekerUid: firebaseUser.uid,
        seekerName: userProfile.name,
        partner,
        slot: activeSlot,
        requestedDate: reqDate,
        requestedStartTime: reqTime,
        categoryId: resolvedCategoryId,
        activityTitle: selectedActivity || partner.activities[0] || "Hangout Session",
        location: `${selectedHub}, ${partner.city}`,
        durationMinutes,
        proposedPriceInr: selectedPrice,
        womenOnlyRequested,
        seekerNote,
      });

      audio.playSuccess();
      setSubmittedRequestId(created.requestId);
      onRequestSubmitted?.(created.requestId);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not submit booking request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1230]/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-[#0B1230]/10 rounded-t-3xl sm:rounded-3xl max-w-3xl w-full shadow-[0_32px_80px_-24px_rgba(1,28,146,0.5)] overflow-hidden max-h-[92dvh] flex flex-col sm:my-auto text-[#0B1230]">
        {/* Header */}
        <div className="hh-dark-grid text-white px-5 sm:px-8 py-4 sm:py-6 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-4 min-w-0">
            <PartnerPhotoBadge
              unlocked={false}
              name={partner.displayName}
              sizeClass="w-14 h-14"
              tone="dark"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h3 className="font-display text-lg sm:text-xl font-extrabold truncate">
                  {partner.displayName}
                </h3>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#19C37D] shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Verified
                </span>
              </div>
              <p className="text-xs text-white/75 truncate tabular-nums mt-0.5">
                {partner.city} · ★ {partner.ratingAvg.toFixed(1)} · {partner.completedCount} hangouts · Photo unlocks on accept
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            aria-label="Close partner details"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 sm:p-8 overflow-y-auto space-y-6">
          {submittedRequestId ? (
            <div className="py-8 px-4 text-center space-y-5 max-w-sm mx-auto">
              <div className="w-12 h-12 rounded-full bg-[#19C37D]/15 text-[#108A54] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h4 className="font-display text-2xl font-extrabold text-[#0B1230]">
                  Request Sent
                </h4>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Sent to <strong className="text-[#0B1230]">{partner.displayName}</strong>
                  {activeSlot ? ` for ${activeSlot.date} · ${activeSlot.startTime}` : ""}. Photo unlocks once accepted.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-8 py-2.5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-sm cursor-pointer transition-colors"
              >
                Done
              </button>
            </div>
          ) : (
            <>
              {/* Bio & Skills */}
              <div className="space-y-2.5">
                {partner.bio && (
                  <p className="text-sm text-[#475569] leading-relaxed">
                    {partner.bio}
                  </p>
                )}

                {partner.skills.length > 0 && (
                  <p className="text-xs font-semibold text-[#011C92]">
                    {partner.skills.join(" · ")}
                  </p>
                )}
              </div>

              {/* Click-to-Reveal Ratings & Seeker Reviews (Hidden by Default) */}
              <div className="rounded-2xl border border-[#0B1230]/10 bg-[#F9FBFF]">
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setShowReviews((prev) => !prev);
                  }}
                  aria-expanded={showReviews}
                  className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#F3F7FF] rounded-2xl transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Star className="w-4 h-4 fill-[#FFC83D] text-[#FFC83D] shrink-0" />
                    <span className="font-display text-sm font-bold text-[#0B1230] tabular-nums">
                      {partner.ratingAvg.toFixed(1)} rating
                    </span>
                    <span className="text-xs text-[#475569]">
                      · {reviews.length} verified review{reviews.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A2EB8] shrink-0">
                    <span>{showReviews ? "Hide reviews" : "View reviews"}</span>
                    {showReviews ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </span>
                </button>

                {showReviews && (
                  <div className="px-5 pb-5 pt-2 border-t border-[#0B1230]/8">
                    {reviews.length === 0 ? (
                      <p className="text-xs text-[#64748B] py-2">
                        No written reviews yet ({partner.completedCount} completed hangouts). Reviews unlock after a completed session.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#0B1230]/8 max-h-56 overflow-y-auto pr-1">
                        {reviews.slice(0, 5).map((rev) => (
                          <div
                            key={rev.reviewId}
                            className="py-3.5 first:pt-2 last:pb-0 text-xs space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <span className="font-bold text-[#0B1230]">{rev.seekerName}</span>
                              <BlueLightOrbs rating={rev.rating} size="xs" showLabel />
                            </div>
                            {Array.isArray(rev.vibeTags) && rev.vibeTags.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {rev.vibeTags.map((tag) => (
                                  <span
                                    key={tag}
                                    className="px-2 py-0.5 rounded-lg bg-[#EBF4FF] border border-[#3DAAFC]/35 text-[10px] font-bold text-[#011C92]"
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                            <p className="text-[#475569] leading-relaxed">{rev.comment}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Request Form — Seeker Sets Terms & Hires */}
              <form onSubmit={handleSubmit} className="space-y-4 border-t border-[#0B1230]/8 pt-5">
                <div>
                  <div className="flex items-center gap-2 text-xs font-bold text-[#0A2EB8]">
                    <Sparkles className="w-4 h-4" />
                    <span>Your Hangout Plan</span>
                  </div>
                  <p className="text-[11px] text-[#475569] mt-0.5">
                    Pick your activity, public meetup hub, time slot, and duration at {partner.displayName}&apos;s live profile rates.
                  </p>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-bold block mb-1">Activity</span>
                    <select
                      value={selectedActivity}
                      onChange={(e) => {
                        const nextAct = e.target.value;
                        setSelectedActivity(nextAct);
                        const inferredCat = resolveCategoryFromText(nextAct, partner.categoryIds);
                        if (inferredCat) setSelectedCategoryId(inferredCat);
                      }}
                      className="w-full"
                    >
                      {partner.activities.map((a) => (
                        <option key={a} value={a}>
                          {a}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-bold block mb-1">Public Meetup Hub</span>
                    <select
                      value={selectedHub}
                      onChange={(e) => setSelectedHub(e.target.value)}
                      className="w-full"
                    >
                      {partner.hubs.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {rateRange.entries.length > 1 && (
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-bold text-[#0B1230] block">
                      Interest Rate Tier (updates duration fees below)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {rateRange.entries.map((entry) => {
                        const active = resolvedCategoryId === entry.categoryId;
                        return (
                          <button
                            key={entry.categoryId}
                            type="button"
                            onClick={() => {
                              audio.playClick();
                              setSelectedCategoryId(entry.categoryId);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border cursor-pointer tabular-nums transition-colors ${
                              active
                                ? "bg-[#011C92] text-white border-[#011C92]"
                                : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15 hover:border-[#0A2EB8]"
                            }`}
                          >
                            {entry.label} · ₹{entry.rates.pricing1hInr}/hr
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Duration & Live Partner Pricing (30 min min + 30 min upgrades) */}
                <div>
                  <span className="text-xs font-bold block mb-0.5">
                    Duration &amp; Live Partner Charges
                  </span>
                  <p className="text-[11px] text-[#475569] mb-2">
                    Starts at 30 min minimum (₹{activeTier.pricing30mInr}) set by {partner.displayName} — court fees, entry tickets &amp; café bills are separate.
                  </p>
                  <DurationUpgradeStepper
                    variant="card"
                    durationMinutes={durationMinutes}
                    priceInr={selectedPrice}
                    nextIncrementInr={nextIncrementInr}
                    onChange={setDurationMinutes}
                    subtitle={`30 min min (₹${activeTier.pricing30mInr}) · Tap +30 min to extend time & update fee`}
                  />
                </div>

                {/* Live Availability Slot Selector */}
                <div className="space-y-2">
                  <span className="text-xs font-bold block">
                    {openSlots.length > 0
                      ? `Open Availability Slots (${openSlots.length})`
                      : "Preferred Date & Time (Partner reviews in-app)"}
                  </span>

                  {openSlots.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
                      {openSlots.map((slot) => {
                        const active = selectedSlotId === slot.slotId;
                        return (
                          <button
                            key={slot.slotId}
                            type="button"
                            onClick={() => {
                              audio.playClick();
                              setSelectedSlotId(slot.slotId);
                            }}
                            className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer flex items-center justify-between ${
                              active
                                ? "bg-[#011C92] text-white border-[#011C92]"
                                : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15"
                            }`}
                          >
                            <div>
                              <p className="font-bold tabular-nums">
                                {slot.date} · {slot.dayOfWeek || ""}
                              </p>
                              <p className="text-[11px] opacity-85 tabular-nums">
                                {slot.startTime} – {slot.endTime} IST
                              </p>
                            </div>
                            <Calendar className="w-3.5 h-3.5 shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-3">
                      <input
                        type="date"
                        min={getTodayIso()}
                        value={customDate}
                        onChange={(e) => setCustomDate(e.target.value)}
                        className="w-full"
                      />
                      <input
                        type="time"
                        value={customTime}
                        onChange={(e) => setCustomTime(e.target.value)}
                        className="w-full"
                      />
                    </div>
                  )}
                </div>

                {partner.womenOnlyEligible && (
                  <label className="flex items-center gap-2 p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={womenOnlyRequested}
                      onChange={(e) => setWomenOnlyRequested(e.target.checked)}
                      className="w-4 h-4 accent-[#0A2EB8]"
                    />
                    <span>Request Women-Only Hangout Cohort (Female Seekers only)</span>
                  </label>
                )}

                <label className="block">
                  <span className="text-xs font-bold block mb-1">
                    Note for {partner.displayName} (Optional)
                  </span>
                  <input
                    type="text"
                    maxLength={300}
                    value={seekerNote}
                    onChange={(e) => setSeekerNote(e.target.value)}
                    placeholder="Share skill level, pacing goal, or preferred café landmark..."
                    className="w-full"
                  />
                </label>

                <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 text-[11px] text-[#0B1230] flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#0A2EB8] shrink-0" />
                  <span>
                    Protected by <strong>Happy Hangouts Blue Light</strong>: both Seeker &amp; Partner swap secret meeting codes in person before starting.
                  </span>
                </div>

                <div className="space-y-1.5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 px-6 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm cursor-pointer shadow-sm disabled:opacity-60"
                  >
                    {submitting
                      ? "Sending Hire Request..."
                      : firebaseUser && userProfile
                      ? `Hire ${partner.displayName} · ₹${selectedPrice}`
                      : `Continue to Hire ${partner.displayName} · ₹${selectedPrice} →`}
                  </button>
                  {(!firebaseUser || !userProfile) && (
                    <p className="text-[11px] text-center text-[#475569]">
                      Next: quick sign-in to send your hire request to {partner.displayName}.
                    </p>
                  )}
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
