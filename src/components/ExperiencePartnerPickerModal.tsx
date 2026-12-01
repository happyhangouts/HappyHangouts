import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Lock,
  MapPin,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import { CompanionProfile, HangoutDurationKey } from "../App";
import {
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
} from "../lib/partners";
import { ReviewRecord } from "../lib/marketplace";
import {
  SEEKER_TIME_SLOTS,
  SeekerTimeSlotFilter,
  getCuratedPartnerReviews,
  getHubsForCity,
  inferSlotKeysFromTime,
} from "../lib/seekerDiscovery";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import { audio } from "../utils/audio";

export interface SeekerPickerPreferences {
  hub?: string;
  slotFilter?: SeekerTimeSlotFilter;
  durationKey?: HangoutDurationKey;
}

interface ExperiencePartnerPickerModalProps {
  experience: CompanionProfile | null;
  allExperiences: CompanionProfile[];
  approvedPartners: PartnerProfileRecord[];
  openSlots: PartnerAvailabilitySlotRecord[];
  publishedReviews: ReviewRecord[];
  selectedDuration: HangoutDurationKey;
  womenOnlyDefault: boolean;
  selectedCityDefault?: "all" | "Gurugram" | "Delhi";
  selectedHubDefault?: string;
  selectedTimeSlotDefault?: SeekerTimeSlotFilter;
  onClose: () => void;
  onSelectLivePartner: (
    partner: PartnerProfileRecord,
    prefs?: SeekerPickerPreferences
  ) => void;
  onSelectCuratedPartnerBook: (
    companion: CompanionProfile,
    womenOnlyPreferred: boolean,
    prefs?: SeekerPickerPreferences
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
  selectedCityDefault = "all",
  selectedHubDefault = "all",
  selectedTimeSlotDefault = "all",
  onClose,
  onSelectLivePartner,
  onSelectCuratedPartnerBook,
}: ExperiencePartnerPickerModalProps) {
  const [locationScope, setLocationScope] = useState<LocationScope>("matching_city");
  const [hubFilter, setHubFilter] = useState<string>(selectedHubDefault);
  const [timeSlotFilter, setTimeSlotFilter] = useState<SeekerTimeSlotFilter>(
    selectedTimeSlotDefault
  );
  const [onlyWithOpenSlots, setOnlyWithOpenSlots] = useState(false);
  const [minRatingFilter, setMinRatingFilter] = useState<number>(0);
  const [chosenDuration, setChosenDuration] = useState<HangoutDurationKey>(selectedDuration);
  const [womenOnlyFilter, setWomenOnlyFilter] = useState<boolean>(womenOnlyDefault);
  const [sortBy, setSortBy] = useState<SortKey>("reviews");
  const [previewCurated, setPreviewCurated] = useState<CompanionProfile | null>(null);
  const [showPreviewReviews, setShowPreviewReviews] = useState(false);
  const [expandedCardReviews, setExpandedCardReviews] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!experience) return;
    setLocationScope(
      selectedCityDefault === "Gurugram" || selectedCityDefault === "Delhi"
        ? selectedCityDefault
        : selectedCityDefault === "all" && selectedHubDefault === "all"
        ? "matching_city"
        : "all"
    );
    setHubFilter(selectedHubDefault || "all");
    setTimeSlotFilter(selectedTimeSlotDefault || "all");
    setChosenDuration(selectedDuration);
    setOnlyWithOpenSlots(false);
    setMinRatingFilter(0);
    setWomenOnlyFilter(womenOnlyDefault);
    setSortBy("reviews");
    setPreviewCurated(null);
    setShowPreviewReviews(false);
    setExpandedCardReviews({});
  }, [
    experience,
    selectedDuration,
    womenOnlyDefault,
    selectedCityDefault,
    selectedHubDefault,
    selectedTimeSlotDefault,
  ]);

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
    chosenDuration === "30m"
      ? p.pricing30mInr
      : chosenDuration === "2h"
      ? p.pricing2hInr
      : chosenDuration === "3h"
      ? p.pricing3hInr ??
        Math.round((p.pricing2hInr || p.pricing1hInr * 2) + p.pricing1hInr)
      : p.pricing1hInr;

  const curatedDurationPrice =
    chosenDuration === "30m"
      ? 99
      : chosenDuration === "2h"
      ? 449
      : chosenDuration === "3h"
      ? 649
      : 199;

  const chosenDurationLabel =
    chosenDuration === "30m"
      ? "30 min"
      : chosenDuration === "2h"
      ? "2 hrs"
      : chosenDuration === "3h"
      ? "3 hrs"
      : "1 hr";

  const activeCityTarget =
    locationScope === "matching_city" ? experience?.city || "all" : locationScope;

  const hubOptions = useMemo(
    () => getHubsForCity(activeCityTarget === "all" ? "all" : activeCityTarget),
    [activeCityTarget]
  );

  const selectedSlotMeta = useMemo(
    () => SEEKER_TIME_SLOTS.find((s) => s.id === timeSlotFilter) || SEEKER_TIME_SLOTS[0],
    [timeSlotFilter]
  );

  // 1. Live Firestore Approved Partners matched & ranked by Experience, Location, Time Slot & Reviews
  const rankedLivePartners = useMemo(() => {
    if (!experience) return [];
    const expLocLower = experience.location.toLowerCase();
    const hubNeedle =
      hubFilter && hubFilter !== "all" ? hubFilter.toLowerCase().split(" ")[0] : "";

    return approvedPartners
      .filter((p) => {
        const matchesCity =
          activeCityTarget === "all" || p.city === activeCityTarget;
        const matchesHub =
          !hubNeedle ||
          p.hubs.some((h) => h.toLowerCase().includes(hubNeedle)) ||
          p.city.toLowerCase().includes(hubNeedle);
        const matchesRating = (p.ratingAvg || 5) >= minRatingFilter;
        const matchesWomen = !womenOnlyFilter || p.womenOnlyEligible;
        const partnerSlots = slotsByPartner[p.partnerId] || [];
        const matchesAvail = !onlyWithOpenSlots || partnerSlots.length > 0;
        const matchesSlot =
          timeSlotFilter === "all" ||
          partnerSlots.length === 0 ||
          partnerSlots.some((s) =>
            inferSlotKeysFromTime(s.startTime, s.dayOfWeek).includes(timeSlotFilter)
          );

        const sourceLivePartnerId = experience.id.startsWith("live_exp_")
          ? experience.id.replace("live_exp_", "")
          : null;
        const matchesCategory =
          (sourceLivePartnerId !== null && p.partnerId === sourceLivePartnerId) ||
          p.categoryIds.includes(experience.act) ||
          p.activities.some((a) =>
            a.toLowerCase().includes(experience.categoryLabel.toLowerCase().split(" ")[0])
          );

        return (
          matchesCategory &&
          matchesCity &&
          matchesHub &&
          matchesRating &&
          matchesWomen &&
          matchesAvail &&
          matchesSlot
        );
      })
      .map((p) => {
        const partnerSlots = slotsByPartner[p.partnerId] || [];
        const partnerRevs = reviewsByPartner[p.partnerId] || [];
        const hubMatch = hubNeedle
          ? p.hubs.some((h) => h.toLowerCase().includes(hubNeedle))
          : p.hubs.some((h) => expLocLower.includes(h.toLowerCase().split(" ")[0]));
        const cityMatch = p.city === experience.city;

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
    hubFilter,
    timeSlotFilter,
    minRatingFilter,
    womenOnlyFilter,
    onlyWithOpenSlots,
    slotsByPartner,
    reviewsByPartner,
    sortBy,
    chosenDuration,
  ]);

  // 2. Matched Curated Category Partners (sorted by Seeker's Location, Time Slot & Ratings/Reviews)
  const rankedCuratedPartners = useMemo(() => {
    if (!experience) return [];
    const liveNames = new Set(
      rankedLivePartners.map((x) => x.partner.displayName.trim().toLowerCase())
    );
    const hubNeedle =
      hubFilter && hubFilter !== "all" ? hubFilter.toLowerCase().split(" ")[0] : "";

    return allExperiences
      .filter((c) => {
        const displayName = (womenOnlyFilter ? c.womenCaptainName : c.name)
          .trim()
          .toLowerCase();
        if (liveNames.has(displayName)) return false;
        const matchesCategory = c.act === experience.act;
        const matchesCity =
          activeCityTarget === "all" || c.city === activeCityTarget;
        const matchesHub =
          !hubNeedle || c.location.toLowerCase().includes(hubNeedle);
        const matchesSlot =
          timeSlotFilter === "all" || c.slotKey === timeSlotFilter;
        const matchesRating = c.rating >= minRatingFilter;
        return matchesCategory && matchesCity && matchesHub && matchesSlot && matchesRating;
      })
      .map((c) => {
        const exactSameExp = c.id === experience.id;
        const sameCity = c.city === experience.city;
        const sameSlot =
          timeSlotFilter !== "all"
            ? c.slotKey === timeSlotFilter
            : c.slotKey === experience.slotKey;
        const reviews = getCuratedPartnerReviews(c.id);
        const score =
          (exactSameExp ? 30 : 0) +
          (sameCity ? 20 : 0) +
          (sameSlot ? 15 : 0) +
          c.rating * 6;
        return { companion: c, sameCity, sameSlot, reviews, exactSameExp, score };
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
    hubFilter,
    timeSlotFilter,
    minRatingFilter,
    womenOnlyFilter,
    sortBy,
  ]);

  if (!experience) return null;

  return (
    <div className="fixed inset-0 z-50 bg-[#0B1230]/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
      <div className="bg-white border border-[#0B1230]/10 rounded-3xl max-w-3xl w-full shadow-[0_32px_80px_-24px_rgba(1,28,146,0.45)] overflow-hidden max-h-[92vh] flex flex-col my-auto text-[#0B1230]">
        {/* Header */}
        <div className="hh-dark-grid text-white px-6 sm:px-8 py-5 sm:py-6 flex items-center justify-between gap-4 shrink-0 border-b border-white/10">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={experience.interestPhoto}
              alt={experience.interestPhotoAlt}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-2xl object-cover border border-white/20 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#FFC83D] truncate">
                {previewCurated
                  ? `${experience.categoryLabel} · ${previewCurated.city}`
                  : `1. ${experience.categoryLabel} · 2. ${
                      hubFilter !== "all"
                        ? hubFilter
                        : activeCityTarget === "all"
                        ? "NCR"
                        : activeCityTarget
                    } · 3. ${selectedSlotMeta.shortLabel}`}
              </p>
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-white truncate mt-0.5">
                {experience.experienceTitle}
              </h3>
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
          /* Spacious Unboxed Partner Profile + Click-to-Reveal Reviews */
          <div className="p-6 sm:p-9 overflow-y-auto space-y-7">
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setPreviewCurated(null);
                setShowPreviewReviews(false);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A2EB8] hover:text-[#011C92] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>All matching profiles</span>
            </button>

            {/* Partner Identity Header (Unboxed) */}
            <div className="flex items-start gap-4 sm:gap-5">
              <PartnerPhotoBadge
                unlocked={false}
                name={
                  womenOnlyFilter
                    ? previewCurated.womenCaptainName
                    : previewCurated.name
                }
                sizeClass="w-16 h-16 sm:w-[72px] sm:h-[72px]"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h4 className="font-display text-2xl font-extrabold text-[#0B1230] tracking-tight">
                    {womenOnlyFilter
                      ? previewCurated.womenCaptainName
                      : previewCurated.name}
                  </h4>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#108A54]">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Govt-ID Verified
                  </span>
                </div>

                <p className="text-xs text-[#64748B] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                  <span>Photo unlocks once partner accepts your hire request</span>
                </p>
              </div>
            </div>

            {/* Clean Hairline Location & Time Slot Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-5 border-y border-[#0B1230]/8">
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[#64748B] inline-flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                  Public Location
                </span>
                <p className="text-sm font-semibold text-[#0B1230]">
                  {hubFilter !== "all"
                    ? `${hubFilter}, ${previewCurated.city}`
                    : previewCurated.location}
                </p>
              </div>
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[#64748B] inline-flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#19C37D]" />
                  Time Slot
                </span>
                <p className="text-sm font-semibold text-[#0B1230]">
                  {timeSlotFilter !== "all"
                    ? selectedSlotMeta.label
                    : `${previewCurated.slotLabel} · ${previewCurated.experienceDuration}`}
                </p>
              </div>
            </div>

            {/* About & Focus */}
            <div className="space-y-3">
              <p className="text-sm sm:text-[15px] text-[#475569] leading-relaxed max-w-[58ch]">
                {previewCurated.goals} {previewCurated.vibeText}
              </p>

              {previewCurated.hobbies.length > 0 && (
                <p className="text-xs font-semibold text-[#0A2EB8]">
                  {previewCurated.hobbies.join(" · ")}
                </p>
              )}
            </div>

            {/* Click-to-Reveal Reviews (Hidden by Default) */}
            <div className="rounded-2xl border border-[#0B1230]/10 bg-[#F9FBFF] transition-colors">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setShowPreviewReviews((prev) => !prev);
                }}
                aria-expanded={showPreviewReviews}
                className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-[#F3F7FF] rounded-2xl transition-colors"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Star className="w-4 h-4 fill-[#FFC83D] text-[#FFC83D] shrink-0" />
                  <span className="font-display text-sm font-bold text-[#0B1230] tabular-nums">
                    {previewCurated.rating.toFixed(1)} rating
                  </span>
                  <span className="text-xs text-[#475569]">
                    · {getCuratedPartnerReviews(previewCurated.id).length} verified reviews
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A2EB8] shrink-0">
                  <span>{showPreviewReviews ? "Hide reviews" : "View reviews"}</span>
                  {showPreviewReviews ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </span>
              </button>

              {showPreviewReviews && (
                <div className="px-5 pb-5 pt-2 border-t border-[#0B1230]/8 divide-y divide-[#0B1230]/8">
                  {getCuratedPartnerReviews(previewCurated.id).map((rev) => (
                    <div key={rev.reviewId} className="py-3.5 first:pt-2 last:pb-0 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#0B1230]">
                          {rev.seekerName}{" "}
                          <span className="font-normal text-[#64748B]">· {rev.dateLabel}</span>
                        </span>
                        <span className="inline-flex items-center gap-0.5 font-bold text-[#0A2EB8] shrink-0 tabular-nums">
                          <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                          {rev.rating.toFixed(1)}
                        </span>
                      </div>
                      <p className="text-[#475569] leading-relaxed text-[13px]">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Spacious Hire Footer with Flexible Duration Picker */}
            <div className="pt-5 border-t border-[#0B1230]/8 space-y-4">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <span className="text-xs font-semibold text-[#64748B]">
                  Session duration (adjust to your plan)
                </span>
                <div className="inline-flex items-center gap-1.5 flex-wrap tabular-nums">
                  {(
                    [
                      { key: "30m", label: "30m · ₹99" },
                      { key: "1h", label: "1h · ₹199" },
                      { key: "2h", label: "2h · ₹449" },
                      { key: "3h", label: "3h · ₹649" },
                    ] as const
                  ).map((d) => (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setChosenDuration(d.key);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                        chosenDuration === d.key
                          ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                          : "bg-white text-[#0B1230] border-[#0B1230]/15 hover:border-[#0A2EB8]"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <p className="text-[11px] font-semibold text-[#64748B]">Your chosen budget</p>
                  <p className="font-display text-2xl font-extrabold text-[#0B1230] tabular-nums mt-0.5">
                    ₹{curatedDurationPrice}{" "}
                    <span className="text-xs font-semibold text-[#64748B]">
                      / {chosenDurationLabel}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onSelectCuratedPartnerBook(previewCurated, womenOnlyFilter, {
                      hub: hubFilter,
                      slotFilter: timeSlotFilter,
                      durationKey: chosenDuration,
                    });
                  }}
                  className="flex-1 sm:flex-none min-h-[48px] py-3.5 px-8 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm cursor-pointer shadow-xs transition-colors"
                >
                  Hire{" "}
                  {womenOnlyFilter
                    ? previewCurated.womenCaptainName
                    : previewCurated.name}{" "}
                  · ₹{curatedDurationPrice} →
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Partner Discovery Filter + Ranked List */
          <div className="p-6 sm:p-7 overflow-y-auto space-y-6">
            {/* Compact Seeker Filter Row — Location, Hub, Time Slot, Rating & Sort */}
            <div className="space-y-3 pb-4 border-b border-[#0B1230]/8">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <select
                  aria-label="City filter"
                  value={locationScope}
                  onChange={(e) => {
                    audio.playClick();
                    const nextScope = e.target.value as LocationScope;
                    setLocationScope(nextScope);
                    setHubFilter("all");
                  }}
                  className="text-xs bg-white"
                >
                  <option value="matching_city">{experience.city}</option>
                  <option value="all">All NCR</option>
                  <option value="Gurugram">Gurugram</option>
                  <option value="Delhi">Delhi</option>
                </select>

                <select
                  aria-label="Meetup spot filter"
                  value={hubFilter}
                  onChange={(e) => {
                    audio.playClick();
                    setHubFilter(e.target.value);
                  }}
                  className="text-xs bg-white"
                >
                  <option value="all">Any public spot</option>
                  {hubOptions.map((h) => (
                    <option key={h} value={h}>
                      {h}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Time slot filter"
                  value={timeSlotFilter}
                  onChange={(e) => {
                    audio.playClick();
                    setTimeSlotFilter(e.target.value as SeekerTimeSlotFilter);
                  }}
                  className="text-xs bg-white"
                >
                  {SEEKER_TIME_SLOTS.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Sort partners"
                  value={sortBy}
                  onChange={(e) => {
                    audio.playClick();
                    setSortBy(e.target.value as SortKey);
                  }}
                  className="text-xs bg-white"
                >
                  <option value="reviews">Top rated &amp; reviewed</option>
                  <option value="recommended">Best match</option>
                  <option value="availability">Open slots</option>
                  <option value="price_asc">Lowest price</option>
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <select
                    aria-label="Minimum rating"
                    value={minRatingFilter}
                    onChange={(e) => {
                      audio.playClick();
                      setMinRatingFilter(Number(e.target.value));
                    }}
                    className="text-xs bg-white"
                  >
                    <option value={0}>Any rating</option>
                    <option value={4.5}>4.5+ ★</option>
                    <option value={4.8}>4.8+ ★</option>
                  </select>

                  <select
                    aria-label="Session duration"
                    value={chosenDuration}
                    onChange={(e) => {
                      audio.playClick();
                      setChosenDuration(e.target.value as HangoutDurationKey);
                    }}
                    className="text-xs font-bold text-[#0A2EB8] bg-white tabular-nums"
                  >
                    <option value="30m">30 min · ₹99</option>
                    <option value="1h">1 hr · ₹199</option>
                    <option value="2h">2 hrs · ₹449</option>
                    <option value="3h">3 hrs · ₹649</option>
                  </select>
                </div>

                <div className="flex items-center gap-3 text-xs font-semibold text-[#475569]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={womenOnlyFilter}
                      onChange={(e) => {
                        audio.playClick();
                        setWomenOnlyFilter(e.target.checked);
                      }}
                      className="w-4 h-4 accent-[#0A2EB8]"
                    />
                    <span>Women-Only</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyWithOpenSlots}
                      onChange={(e) => {
                        audio.playClick();
                        setOnlyWithOpenSlots(e.target.checked);
                      }}
                      className="w-4 h-4 accent-[#19C37D]"
                    />
                    <span>Live slots only</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Live Verified Partners Section */}
            {rankedLivePartners.length > 0 && (
              <div className="space-y-4">
                <h4 className="text-xs font-bold text-[#0A2EB8]">
                  Live Verified Hosts ({rankedLivePartners.length})
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {rankedLivePartners.map(
                    ({ partner, slots, reviews, hubMatch, rateInr }) => {
                      const nextSlot = slots[0];
                      const latestReview = reviews[0];
                      const cardKey = `live:${partner.partnerId}`;
                      const showCardRev = Boolean(expandedCardReviews[cardKey]);
                      return (
                        <div
                          key={partner.partnerId}
                          className="bg-white border border-[#0B1230]/10 hover:border-[#0A2EB8]/45 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all hover:shadow-sm"
                        >
                          <div className="space-y-3">
                            <div className="flex items-center gap-3.5">
                              <PartnerPhotoBadge
                                unlocked={false}
                                name={partner.displayName}
                                sizeClass="w-12 h-12"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <h5 className="font-display text-base font-bold text-[#0B1230] truncate">
                                    {partner.displayName}
                                  </h5>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-xs text-[#475569]">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      audio.playClick();
                                      setExpandedCardReviews((prev) => ({
                                        ...prev,
                                        [cardKey]: !prev[cardKey],
                                      }));
                                    }}
                                    className="inline-flex items-center gap-1 font-bold text-[#0A2EB8] hover:underline cursor-pointer"
                                  >
                                    <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                                    <span>{partner.ratingAvg.toFixed(1)}</span>
                                    <span className="font-semibold">
                                      ({partner.reviewCount || reviews.length} reviews)
                                    </span>
                                  </button>
                                  <span>·</span>
                                  <span>{partner.completedCount} hangouts</span>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1 text-xs text-[#475569]">
                              <p className="text-[#0B1230] flex items-center gap-1.5 truncate">
                                <MapPin className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                                <span className="truncate font-medium">
                                  {partner.city} · {partner.hubs.slice(0, 2).join(", ")}
                                </span>
                                {hubMatch && (
                                  <span className="text-[10px] font-bold text-[#108A54] shrink-0">
                                    Match
                                  </span>
                                )}
                              </p>
                              <p
                                className={`flex items-center gap-1.5 font-semibold ${
                                  slots.length > 0 ? "text-[#108A54]" : "text-[#0A2EB8]"
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {nextSlot
                                    ? `${nextSlot.date} · ${nextSlot.startTime} IST (${slots.length} open)`
                                    : "Flexible timing · Custom slot"}
                                </span>
                              </p>
                            </div>

                            {showCardRev ? (
                              latestReview ? (
                                <p className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#0B1230]/8 rounded-xl p-3 leading-relaxed">
                                  &ldquo;{latestReview.comment}&rdquo; —{" "}
                                  <span className="font-semibold text-[#0B1230]">
                                    {latestReview.seekerName}
                                  </span>
                                </p>
                              ) : (
                                <p className="text-xs text-[#64748B] bg-[#F8FAFC] rounded-xl p-3">
                                  No written reviews yet ({partner.completedCount} completed hangouts).
                                </p>
                              )
                            ) : null}
                          </div>

                          <div className="pt-3 border-t border-[#0B1230]/8 flex items-center justify-between gap-2">
                            <span className="font-display font-extrabold text-sm text-[#0B1230] tabular-nums">
                              ₹{rateInr}{" "}
                              <span className="text-[11px] font-medium text-[#64748B]">
                                / {chosenDuration}
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                audio.playClick();
                                onSelectLivePartner(partner, {
                                  hub: hubFilter,
                                  slotFilter: timeSlotFilter,
                                  durationKey: chosenDuration,
                                });
                              }}
                              className="py-2 px-4 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-bold cursor-pointer transition-colors"
                            >
                              View Profile &amp; Hire →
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
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-[#475569]">
                    Matching Verified Hosts ({rankedCuratedPartners.length})
                  </h4>
                  <span className="text-[11px] text-[#64748B]">
                    Click rating to peek reviews
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {rankedCuratedPartners.map(({ companion, sameCity, sameSlot, reviews }) => {
                    const displayPartnerName = womenOnlyFilter
                      ? companion.womenCaptainName
                      : companion.name;
                    const topReview = reviews[0];
                    const cardKey = `curated:${companion.id}`;
                    const showCardRev = Boolean(expandedCardReviews[cardKey]);
                    return (
                      <div
                        key={companion.id}
                        className="bg-white border border-[#0B1230]/10 hover:border-[#0A2EB8]/45 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all hover:shadow-sm"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center gap-3.5">
                            <PartnerPhotoBadge
                              unlocked={false}
                              name={displayPartnerName}
                              sizeClass="w-12 h-12"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5">
                                <h5 className="font-display text-base font-bold text-[#0B1230] truncate">
                                  {displayPartnerName}
                                </h5>
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5 text-xs text-[#475569]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    audio.playClick();
                                    setExpandedCardReviews((prev) => ({
                                      ...prev,
                                      [cardKey]: !prev[cardKey],
                                    }));
                                  }}
                                  className="inline-flex items-center gap-1 font-bold text-[#0A2EB8] hover:underline cursor-pointer"
                                >
                                  <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                                  <span>{companion.rating.toFixed(1)}</span>
                                  <span className="font-semibold">
                                    ({reviews.length} reviews)
                                  </span>
                                </button>
                                <span>·</span>
                                <span className="truncate">{companion.city}</span>
                              </div>
                            </div>
                          </div>

                          <div className="space-y-1 text-xs">
                            <p className="text-[#0B1230] flex items-center gap-1.5 truncate">
                              <MapPin className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                              <span className="truncate">{companion.location}</span>
                              {sameCity && (
                                <span className="text-[10px] font-bold text-[#108A54] shrink-0">
                                  Match
                                </span>
                              )}
                            </p>
                            <p className="text-[#0A2EB8] flex items-center gap-1.5 font-semibold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {companion.slotLabel}
                                {sameSlot ? " · Slot Match" : ""}
                              </span>
                            </p>
                          </div>

                          {showCardRev && topReview ? (
                            <p className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#0B1230]/8 rounded-xl p-3 leading-relaxed">
                              &ldquo;{topReview.comment}&rdquo; —{" "}
                              <span className="font-semibold text-[#0B1230]">
                                {topReview.seekerName}
                              </span>
                            </p>
                          ) : null}
                        </div>

                        <div className="pt-3 border-t border-[#0B1230]/8 flex items-center justify-between gap-2">
                          <span className="font-display font-extrabold text-sm text-[#0B1230] tabular-nums">
                            ₹{curatedDurationPrice}{" "}
                            <span className="text-[11px] font-medium text-[#64748B]">
                              / {chosenDuration}
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              audio.playClick();
                              setShowPreviewReviews(false);
                              setPreviewCurated(companion);
                            }}
                            className="py-2 px-4 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-bold cursor-pointer transition-colors"
                          >
                            View Profile →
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
                    No matching Hangout Partners for that location or time slot.
                  </p>
                  <p className="text-xs text-[#475569]">
                    Broaden to All NCR or Any Time Slot to compare every verified partner &amp; review.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setLocationScope("all");
                      setHubFilter("all");
                      setTimeSlotFilter("all");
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
