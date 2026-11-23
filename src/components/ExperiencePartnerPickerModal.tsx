import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Star,
  UserCheck,
  X,
} from "lucide-react";
import { CompanionProfile, HangoutDurationKey } from "../App";
import {
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
} from "../lib/partners";
import { ReviewRecord } from "../lib/marketplace";
import { audio } from "../utils/audio";

interface ExperiencePartnerPickerModalProps {
  experience: CompanionProfile | null;
  allExperiences: CompanionProfile[];
  approvedPartners: PartnerProfileRecord[];
  openSlots: PartnerAvailabilitySlotRecord[];
  publishedReviews: ReviewRecord[];
  selectedDuration: HangoutDurationKey;
  womenOnlyDefault: boolean;
  onClose: () => void;
  onSelectLivePartner: (partner: PartnerProfileRecord) => void;
  onSelectCuratedPartnerBook: (
    companion: CompanionProfile,
    womenOnlyPreferred: boolean
  ) => void;
}

type SortKey = "recommended" | "availability" | "reviews" | "price_asc";
type LocationScope = "matching_city" | "Gurugram" | "Delhi" | "all";

export default function ExperiencePartnerPickerModal({
  experience,
  allExperiences,
  approvedPartners,
  openSlots,
  publishedReviews,
  selectedDuration,
  womenOnlyDefault,
  onClose,
  onSelectLivePartner,
  onSelectCuratedPartnerBook,
}: ExperiencePartnerPickerModalProps) {
  const [locationScope, setLocationScope] = useState<LocationScope>("matching_city");
  const [onlyWithOpenSlots, setOnlyWithOpenSlots] = useState(false);
  const [minRatingFilter, setMinRatingFilter] = useState<number>(0);
  const [womenOnlyFilter, setWomenOnlyFilter] = useState<boolean>(womenOnlyDefault);
  const [sortBy, setSortBy] = useState<SortKey>("recommended");
  const [previewCurated, setPreviewCurated] = useState<CompanionProfile | null>(null);

  useEffect(() => {
    if (!experience) return;
    setLocationScope("matching_city");
    setOnlyWithOpenSlots(false);
    setMinRatingFilter(0);
    setWomenOnlyFilter(womenOnlyDefault);
    setSortBy("recommended");
    setPreviewCurated(null);
  }, [experience, womenOnlyDefault]);

  const slotsByPartner = useMemo(() => {
    const map: Record<string, PartnerAvailabilitySlotRecord[]> = {};
    for (const s of openSlots) {
      if (!map[s.partnerId]) map[s.partnerId] = [];
      map[s.partnerId].push(s);
    }
    for (const key of Object.keys(map)) {
      map[key].sort((a, b) => {
        const cmp = a.date.localeCompare(b.date);
        return cmp !== 0 ? cmp : a.startTime.localeCompare(b.startTime);
      });
    }
    return map;
  }, [openSlots]);

  const reviewsByPartner = useMemo(() => {
    const map: Record<string, ReviewRecord[]> = {};
    for (const r of publishedReviews) {
      if (!map[r.partnerId]) map[r.partnerId] = [];
      map[r.partnerId].push(r);
    }
    return map;
  }, [publishedReviews]);

  const durationPriceForLive = (p: PartnerProfileRecord) =>
    selectedDuration === "30m"
      ? p.pricing30mInr
      : selectedDuration === "2h"
      ? p.pricing2hInr
      : p.pricing1hInr;

  const curatedDurationPrice =
    selectedDuration === "30m" ? 99 : selectedDuration === "2h" ? 449 : 199;

  const activeCityTarget =
    locationScope === "matching_city" ? experience?.city || "all" : locationScope;

  // 1. Live Firestore Approved Partners matched & ranked by Availability, Location & Reviews
  const rankedLivePartners = useMemo(() => {
    if (!experience) return [];
    const expLocLower = experience.location.toLowerCase();

    return approvedPartners
      .filter((p) => {
        const matchesCity =
          activeCityTarget === "all" || p.city === activeCityTarget;
        const matchesRating = (p.ratingAvg || 5) >= minRatingFilter;
        const matchesWomen = !womenOnlyFilter || p.womenOnlyEligible;
        const partnerSlots = slotsByPartner[p.partnerId] || [];
        const matchesAvail = !onlyWithOpenSlots || partnerSlots.length > 0;

        // Category match OR broad NCR match when same city
        const matchesCategory =
          p.categoryIds.includes(experience.act) ||
          p.activities.some((a) =>
            a.toLowerCase().includes(experience.categoryLabel.toLowerCase().split(" ")[0])
          );

        return (
          matchesCategory &&
          matchesCity &&
          matchesRating &&
          matchesWomen &&
          matchesAvail
        );
      })
      .map((p) => {
        const partnerSlots = slotsByPartner[p.partnerId] || [];
        const partnerRevs = reviewsByPartner[p.partnerId] || [];
        const hubMatch = p.hubs.some((h) =>
          expLocLower.includes(h.toLowerCase().split(" ")[0])
        );
        const cityMatch = p.city === experience.city;

        // Composite score prioritizing live availability, matching location, and strong reviews
        const score =
          (partnerSlots.length > 0 ? 40 + Math.min(partnerSlots.length, 5) * 4 : 0) +
          (hubMatch ? 25 : cityMatch ? 15 : 0) +
          (p.ratingAvg || 4.8) * 6 +
          Math.min(p.reviewCount || partnerRevs.length, 15);

        return {
          partner: p,
          slots: partnerSlots,
          reviews: partnerRevs,
          hubMatch,
          cityMatch,
          score,
          rateInr: durationPriceForLive(p),
        };
      })
      .sort((a, b) => {
        if (sortBy === "availability") {
          return b.slots.length - a.slots.length || b.score - a.score;
        }
        if (sortBy === "reviews") {
          return (
            (b.partner.ratingAvg || 0) - (a.partner.ratingAvg || 0) ||
            (b.partner.reviewCount || 0) - (a.partner.reviewCount || 0)
          );
        }
        if (sortBy === "price_asc") {
          return a.rateInr - b.rateInr || b.score - a.score;
        }
        return b.score - a.score;
      });
  }, [
    experience,
    approvedPartners,
    activeCityTarget,
    minRatingFilter,
    womenOnlyFilter,
    onlyWithOpenSlots,
    slotsByPartner,
    reviewsByPartner,
    sortBy,
    selectedDuration,
  ]);

  // 2. Matched Curated Category Partners (sorted by location, availability alignment & rating)
  const rankedCuratedPartners = useMemo(() => {
    if (!experience) return [];
    const liveNames = new Set(
      rankedLivePartners.map((x) => x.partner.displayName.trim().toLowerCase())
    );

    return allExperiences
      .filter((c) => {
        const displayName = (womenOnlyFilter ? c.womenCaptainName : c.name)
          .trim()
          .toLowerCase();
        if (liveNames.has(displayName)) return false;
        const matchesCategory = c.act === experience.act;
        const matchesCity =
          activeCityTarget === "all" || c.city === activeCityTarget;
        const matchesRating = c.rating >= minRatingFilter;
        return matchesCategory && matchesCity && matchesRating;
      })
      .map((c) => {
        const exactSameExp = c.id === experience.id;
        const sameCity = c.city === experience.city;
        const sameSlot = c.slotKey === experience.slotKey;
        const score =
          (exactSameExp ? 30 : 0) +
          (sameCity ? 20 : 0) +
          (sameSlot ? 15 : 0) +
          c.rating * 6;
        return { companion: c, sameCity, sameSlot, exactSameExp, score };
      })
      .sort((a, b) => {
        if (sortBy === "reviews") {
          return b.companion.rating - a.companion.rating || b.score - a.score;
        }
        if (sortBy === "availability") {
          return Number(b.sameSlot) - Number(a.sameSlot) || b.score - a.score;
        }
        return b.score - a.score;
      });
  }, [
    experience,
    allExperiences,
    rankedLivePartners,
    activeCityTarget,
    minRatingFilter,
    womenOnlyFilter,
    sortBy,
  ]);

  if (!experience) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#011C92]/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white border border-[#0A2EB8]/20 rounded-3xl max-w-3xl w-full shadow-2xl overflow-hidden max-h-[93vh] flex flex-col my-auto text-[#0B1230]">
        {/* Header */}
        <div className="bg-[#011C92] text-white px-5 sm:px-6 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={experience.interestPhoto}
              alt={experience.interestPhotoAlt}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl object-cover border border-white/20 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#FFC83D] truncate">
                {previewCurated
                  ? "Partner Profile · Review Before Booking"
                  : `Choose Your Hangout Partner · ${experience.categoryLabel}`}
              </p>
              <h3 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                {experience.experienceTitle}
              </h3>
              <p className="text-xs text-white/80 truncate">
                Matched by availability, {experience.city} hubs &amp; verified seeker reviews
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            aria-label="Close partner selection"
            className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {previewCurated ? (
          /* Selected Curated Partner Profile View — Member Onboarding triggers ONLY on Book click */
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setPreviewCurated(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A2EB8] hover:text-[#011C92] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to All Matching Partners</span>
            </button>

            <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-5 space-y-4">
              <div className="flex items-start gap-4">
                <img
                  src={previewCurated.partnerPhoto}
                  alt={previewCurated.partnerPhotoAlt}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-2xl object-cover border-2 border-white shadow-sm shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h4 className="font-display text-xl font-bold text-[#0B1230]">
                      {womenOnlyFilter
                        ? previewCurated.womenCaptainName
                        : previewCurated.name}
                    </h4>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#19C37D] text-[#0B1230] text-[10px] font-bold">
                      <ShieldCheck className="w-3 h-3" />
                      Govt-ID Verified
                    </span>
                  </div>
                  <p className="text-xs text-[#475569] mt-1 flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 font-bold text-[#0A2EB8]">
                      <Star className="w-3.5 h-3.5 fill-[#FFC83D] text-[#FFC83D]" />
                      {previewCurated.rating.toFixed(1)} Verified Rating
                    </span>
                    <span>·</span>
                    <span>{previewCurated.city}</span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="bg-white rounded-xl p-3 border border-[#0B1230]/8 space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" />
                    Location &amp; Public Hub
                  </span>
                  <p className="font-semibold text-[#0B1230]">
                    {previewCurated.location}
                  </p>
                </div>
                <div className="bg-white rounded-xl p-3 border border-[#0B1230]/8 space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#19C37D] flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" />
                    Availability Window
                  </span>
                  <p className="font-semibold text-[#0B1230]">
                    {previewCurated.slotLabel} ({previewCurated.experienceDuration})
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#0B1230]">About This Hangout</p>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  {previewCurated.goals} {previewCurated.vibeText}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {previewCurated.hobbies.map((hobby) => (
                  <span
                    key={hobby}
                    className="px-2.5 py-1 rounded-md bg-white border border-[#0A2EB8]/15 text-[11px] font-semibold text-[#011C92]"
                  >
                    {hobby}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-white border border-[#0B1230]/10 rounded-2xl p-4 flex items-center justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs text-[#475569]">Selected Duration Rate</p>
                <p className="font-display text-xl font-extrabold text-[#0B1230] tabular-nums">
                  ₹{curatedDurationPrice}{" "}
                  <span className="text-xs font-semibold text-[#475569]">
                    / {selectedDuration === "30m" ? "30 min" : selectedDuration === "2h" ? "2 hrs" : "1 hr"}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onSelectCuratedPartnerBook(previewCurated, womenOnlyFilter);
                }}
                className="flex-1 sm:flex-none py-3.5 px-7 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm cursor-pointer shadow-sm transition-colors"
              >
                Book{" "}
                {womenOnlyFilter
                  ? previewCurated.womenCaptainName
                  : previewCurated.name}{" "}
                · ₹{curatedDurationPrice} →
              </button>
            </div>
            <p className="text-[11px] text-center text-[#475569]">
              Member onboarding &amp; KYC verification starts only when you click Book above.
            </p>
          </div>
        ) : (
          /* Partner Discovery Filter + Ranked List */
          <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
            {/* Filters Bar: Location, Availability, Reviews */}
            <div className="bg-[#F3F7FF] border border-[#0A2EB8]/12 rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#011C92]">
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#0A2EB8]" />
                  <span>Filter Hangout Partners by Availability, Location &amp; Reviews</span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1230] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={womenOnlyFilter}
                    onChange={(e) => {
                      audio.playClick();
                      setWomenOnlyFilter(e.target.checked);
                    }}
                    className="w-4 h-4 accent-[#0A2EB8]"
                  />
                  <span>Women-Only Partners</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Location Filter */}
                <label className="block">
                  <span className="text-[11px] font-bold text-[#475569] block mb-1">
                    Location
                  </span>
                  <select
                    value={locationScope}
                    onChange={(e) => {
                      audio.playClick();
                      setLocationScope(e.target.value as LocationScope);
                    }}
                    className="w-full text-xs bg-white"
                  >
                    <option value="matching_city">
                      Matching City ({experience.city})
                    </option>
                    <option value="all">Both Cities (Delhi &amp; Gurugram)</option>
                    <option value="Gurugram">Gurugram Only</option>
                    <option value="Delhi">Delhi Only</option>
                  </select>
                </label>

                {/* Reviews Filter */}
                <label className="block">
                  <span className="text-[11px] font-bold text-[#475569] block mb-1">
                    Minimum Reviews Rating
                  </span>
                  <select
                    value={minRatingFilter}
                    onChange={(e) => {
                      audio.playClick();
                      setMinRatingFilter(Number(e.target.value));
                    }}
                    className="w-full text-xs bg-white"
                  >
                    <option value={0}>All Verified Ratings</option>
                    <option value={4.5}>4.5+ Stars &amp; Reviews</option>
                    <option value={4.8}>4.8+ Top Reviewed</option>
                  </select>
                </label>

                {/* Sort Order */}
                <label className="block">
                  <span className="text-[11px] font-bold text-[#475569] block mb-1">
                    Sort Partners By
                  </span>
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      audio.playClick();
                      setSortBy(e.target.value as SortKey);
                    }}
                    className="w-full text-xs bg-white"
                  >
                    <option value="recommended">
                      Best Match (Availability + Location + Reviews)
                    </option>
                    <option value="availability">Most Available Slots</option>
                    <option value="reviews">Highest Rated &amp; Most Reviewed</option>
                    <option value="price_asc">Lowest Price</option>
                  </select>
                </label>
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0B1230] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyWithOpenSlots}
                    onChange={(e) => {
                      audio.playClick();
                      setOnlyWithOpenSlots(e.target.checked);
                    }}
                    className="w-4 h-4 accent-[#19C37D]"
                  />
                  <span>Only show partners with live open calendar slots</span>
                </label>
                <span className="text-[11px] text-[#475569]">
                  Select a partner to inspect slots &amp; reviews before signing up
                </span>
              </div>
            </div>

            {/* Live Verified Partners Section */}
            {rankedLivePartners.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#0A2EB8] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      Live Verified Hangout Partners ({rankedLivePartners.length})
                    </span>
                  </h4>
                  <span className="text-[11px] font-semibold text-[#19C37D]">
                    Real-time open calendar slots
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {rankedLivePartners.map(
                    ({ partner, slots, reviews, hubMatch, rateInr }) => {
                      const nextSlot = slots[0];
                      const latestReview = reviews[0];
                      return (
                        <div
                          key={partner.partnerId}
                          className="bg-white border border-[#0A2EB8]/20 hover:border-[#0A2EB8] rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition-all hover:shadow-md"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center gap-3">
                              <div className="w-12 h-12 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 overflow-hidden flex items-center justify-center shrink-0">
                                {partner.avatarUrl ? (
                                  <img
                                    src={partner.avatarUrl}
                                    alt={partner.displayName}
                                    className="w-full h-full object-cover"
                                  />
                                ) : (
                                  <UserCheck className="w-5 h-5 text-[#0A2EB8]" />
                                )}
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <h5 className="font-display text-base font-bold text-[#0B1230] truncate">
                                    {partner.displayName}
                                  </h5>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
                                </div>
                                <p className="text-xs text-[#475569] flex items-center gap-1.5 flex-wrap">
                                  <span className="inline-flex items-center gap-0.5 font-bold text-[#0A2EB8]">
                                    <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                                    {partner.ratingAvg.toFixed(1)}
                                  </span>
                                  <span>({partner.reviewCount} reviews)</span>
                                  <span>·</span>
                                  <span>{partner.completedCount} hangouts</span>
                                </p>
                              </div>
                            </div>

                            {/* Location & Availability Match Info */}
                            <div className="space-y-1 text-xs">
                              <p className="text-[#0B1230] flex items-center gap-1.5 truncate">
                                <MapPin className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                                <span className="truncate font-medium">
                                  {partner.city} · {partner.hubs.slice(0, 2).join(", ")}
                                </span>
                                {hubMatch && (
                                  <span className="text-[10px] font-bold text-[#19C37D] shrink-0">
                                    Hub Match
                                  </span>
                                )}
                              </p>
                              <p
                                className={`flex items-center gap-1.5 font-semibold ${
                                  slots.length > 0 ? "text-[#19C37D]" : "text-[#0A2EB8]"
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {nextSlot
                                    ? `Next open: ${nextSlot.date} · ${nextSlot.startTime} IST (${slots.length} open)`
                                    : "Flexible timing · Custom slot request"}
                                </span>
                              </p>
                            </div>

                            {latestReview ? (
                              <p className="text-[11px] text-[#475569] bg-[#F3F7FF] rounded-xl p-2.5 line-clamp-2 italic">
                                &ldquo;{latestReview.comment}&rdquo; — {latestReview.seekerName}
                              </p>
                            ) : partner.bio ? (
                              <p className="text-xs text-[#475569] line-clamp-2">
                                {partner.bio}
                              </p>
                            ) : null}
                          </div>

                          <div className="pt-2.5 border-t border-[#0B1230]/8 flex items-center justify-between gap-2">
                            <span className="font-bold text-sm text-[#0B1230] tabular-nums">
                              ₹{rateInr}{" "}
                              <span className="text-[11px] font-medium text-[#475569]">
                                / {selectedDuration}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                audio.playClick();
                                onSelectLivePartner(partner);
                              }}
                              className="py-2 px-4 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-bold cursor-pointer transition-colors"
                            >
                              Select Partner Profile →
                            </button>
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>
              </div>
            )}

            {/* Curated Category Partners */}
            {rankedCuratedPartners.length > 0 && !onlyWithOpenSlots && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                    Verified Category Hosts ({rankedCuratedPartners.length})
                  </h4>
                  <span className="text-[11px] text-[#475569]">
                    Instant host availability &amp; verified feedback
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {rankedCuratedPartners.map(({ companion, sameCity, sameSlot }) => {
                    const displayPartnerName = womenOnlyFilter
                      ? companion.womenCaptainName
                      : companion.name;
                    return (
                      <div
                        key={companion.id}
                        className="bg-white border border-[#0B1230]/12 hover:border-[#0A2EB8]/50 rounded-2xl p-4 flex flex-col justify-between gap-3.5 transition-all hover:shadow-md"
                      >
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-3">
                            <img
                              src={companion.partnerPhoto}
                              alt={companion.partnerPhotoAlt}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-2xl object-cover border border-[#0B1230]/12 shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <h5 className="font-display text-base font-bold text-[#0B1230] truncate">
                                  {displayPartnerName}
                                </h5>
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
                              </div>
                              <p className="text-xs text-[#475569] flex items-center gap-1.5">
                                <span className="inline-flex items-center gap-0.5 font-bold text-[#0A2EB8]">
                                  <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                                  {companion.rating.toFixed(1)}
                                </span>
                                <span>·</span>
                                <span className="truncate">{companion.experienceTitle}</span>
                              </p>
                            </div>
                          </div>

                          <div className="space-y-1 text-xs">
                            <p className="text-[#0B1230] flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                              <span className="truncate">{companion.location}</span>
                              {sameCity && (
                                <span className="text-[10px] font-bold text-[#19C37D] shrink-0">
                                  City Match
                                </span>
                              )}
                            </p>
                            <p className="text-[#0A2EB8] flex items-center gap-1.5 font-semibold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Available: {companion.slotLabel}
                                {sameSlot ? " · Best Slot Match" : ""}
                              </span>
                            </p>
                          </div>

                          <p className="text-xs text-[#475569] line-clamp-2">
                            {companion.goals}
                          </p>
                        </div>

                        <div className="pt-2.5 border-t border-[#0B1230]/8 flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-[#0B1230] tabular-nums">
                            ₹{curatedDurationPrice}{" "}
                            <span className="text-[11px] font-medium text-[#475569]">
                              / {selectedDuration}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              audio.playClick();
                              setPreviewCurated(companion);
                            }}
                            className="py-2 px-4 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-bold cursor-pointer transition-colors"
                          >
                            View Profile &amp; Select →
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {rankedLivePartners.length === 0 &&
              (rankedCuratedPartners.length === 0 || onlyWithOpenSlots) && (
                <div className="text-center p-8 border border-dashed border-[#0B1230]/15 rounded-2xl bg-[#F8FAFC] space-y-3">
                  <p className="font-display text-lg font-bold text-[#0B1230]">
                    No matching Hangout Partners with those strict filters.
                  </p>
                  <p className="text-xs text-[#475569]">
                    Expand to Both Cities or uncheck live-slot-only filtering to view all verified hosts.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setLocationScope("all");
                      setOnlyWithOpenSlots(false);
                      setMinRatingFilter(0);
                      setWomenOnlyFilter(false);
                    }}
                    className="px-5 py-2 rounded-full bg-[#0A2EB8] text-white text-xs font-bold cursor-pointer"
                  >
                    Show All Matching NCR Partners
                  </button>
                </div>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
