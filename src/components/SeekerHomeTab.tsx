import React, { useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  Bell,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flag,
  MapPin,
  MessageCircle,
  Radio,
  Search,
  SlidersHorizontal,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { UserProfile } from "../contexts/AuthContext";
import { BookingRecord, isPartnerPhotoUnlocked } from "../lib/bookings";
import { BookingRequestRecord } from "../lib/marketplace";
import { HangoutSessionRecord } from "../lib/hangoutSessions";
import { NotificationRecord } from "../lib/notifications";
import {
  POPULAR_HANGOUT_CATEGORIES,
  SEEKER_TIME_SLOTS,
  SeekerTimeSlotFilter,
  UnifiedPartnerCardItem,
  doesPartnerMatchDiscoveryCategory,
  doesPartnerMatchHub,
  doesPartnerMatchTimeSlot,
  getHubsForCity,
} from "../lib/seekerDiscovery";
import {
  durationKeyToMinutes,
  formatDurationCompact,
  formatDurationLabel,
  minutesToDurationKey,
} from "../lib/firebase";
import { getTierPriceForMinutes } from "../lib/partners";
import type { CompanionProfile } from "../App";
import { HangoutDurationKey } from "../App";
import BlueLightBeacon from "./BlueLightBeacon";
import DurationUpgradeStepper from "./DurationUpgradeStepper";
import NotificationsCenter from "./NotificationsCenter";
import PartnerPhotoBadge from "./PartnerPhotoBadge";
import VenueLocationMap from "./VenueLocationMap";
import { WaitlistModal } from "./WaitlistModal";
import { audio } from "../utils/audio";

interface SeekerHomeTabProps {
  userProfile: UserProfile | null;
  isSignedIn: boolean;
  avatarPhotoUrl?: string | null;
  searchQuery: string;
  onSearchQueryChange: (val: string) => void;
  discoveryCategory: string;
  onDiscoveryCategoryChange: (catId: string) => void;
  selectedCity: "all" | "Gurugram" | "Delhi";
  onCityChange: (city: "all" | "Gurugram" | "Delhi") => void;
  selectedHub: string;
  onHubChange: (hub: string) => void;
  selectedTimeSlot: SeekerTimeSlotFilter;
  onTimeSlotChange: (slot: SeekerTimeSlotFilter) => void;
  selectedDuration: HangoutDurationKey;
  onDurationChange: (dur: HangoutDurationKey) => void;
  womenOnlyFilter: boolean;
  onWomenOnlyToggle: () => void;
  partners: UnifiedPartnerCardItem[];
  upcomingBooking: BookingRecord | null;
  upcomingSession: HangoutSessionRecord | null;
  pendingRequest: BookingRequestRecord | null;
  notifications: NotificationRecord[];
  reportedIds: string[];
  partnerNameById?: Record<string, string>;
  partnerPhotoByKey?: Record<string, string>;
  onSelectPartner: (item: UnifiedPartnerCardItem) => void;
  onReportCuratedPartner: (comp: CompanionProfile) => void;
  onOpenRequestChat?: (req: BookingRequestRecord) => void;
  onOpenBookingChat?: (booking: BookingRecord) => void;
  onGoToBookings: () => void;
  onGoToBlueLight: (bookingId?: string) => void;
  onGoToProfile: () => void;
  onOpenSignIn: () => void;
}



export default function SeekerHomeTab({
  userProfile,
  isSignedIn,
  avatarPhotoUrl,
  searchQuery,
  onSearchQueryChange,
  discoveryCategory,
  onDiscoveryCategoryChange,
  selectedCity,
  onCityChange,
  selectedHub,
  onHubChange,
  selectedTimeSlot,
  onTimeSlotChange,
  selectedDuration,
  onDurationChange,
  womenOnlyFilter,
  onWomenOnlyToggle,
  partners,
  upcomingBooking,
  upcomingSession,
  pendingRequest,
  notifications,
  reportedIds,
  partnerNameById = {},
  partnerPhotoByKey = {},
  onSelectPartner,
  onReportCuratedPartner,
  onOpenRequestChat,
  onOpenBookingChat,
  onGoToBookings,
  onGoToBlueLight,
  onGoToProfile,
  onOpenSignIn,
}: SeekerHomeTabProps) {
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});
  const experiencesRailRef = useRef<HTMLDivElement | null>(null);

  const scrollExperiences = (dir: "left" | "right") => {
    const el = experiencesRailRef.current;
    if (!el) return;
    audio.playClick();
    el.scrollBy({
      left: dir === "right" ? 300 : -300,
      behavior: "smooth",
    });
  };

  const firstName = userProfile?.name?.split(" ")[0] || "Explorer";
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const hubOptions = useMemo(() => getHubsForCity(selectedCity), [selectedCity]);
  const activeFilterCount =
    (selectedCity !== "all" ? 1 : 0) +
    (selectedHub !== "all" ? 1 : 0) +
    (selectedTimeSlot !== "all" ? 1 : 0) +
    (womenOnlyFilter ? 1 : 0);

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return partners.filter((p) => {
      if (!doesPartnerMatchDiscoveryCategory(p, discoveryCategory)) return false;
      if (!doesPartnerMatchHub(p, selectedHub)) return false;
      if (!doesPartnerMatchTimeSlot(p, selectedTimeSlot)) return false;
      if (q) {
        const hay = `${p.experienceTitle} ${p.subtitle} ${p.hub} ${p.city} ${p.slotLabel} ${p.goals} ${p.bio} ${p.skills.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [partners, discoveryCategory, selectedHub, selectedTimeSlot, searchQuery]);

  const recommendedPartners = filteredPartners;
  const uniquePartnerCount = useMemo(
    () => new Set(filteredPartners.map((p) => p.partnerRecord?.partnerId || p.name)).size,
    [filteredPartners]
  );
  const nearbyExperiences = filteredPartners.slice(0, 3);

  const selectedDurationMinutes = durationKeyToMinutes(selectedDuration);

  const discoveryRateSummary = useMemo(() => {
    const sourceList = filteredPartners.length > 0 ? filteredPartners : partners;
    const sourceRates = sourceList
      .map((item) => getTierPriceForMinutes(item.rates, selectedDurationMinutes))
      .filter((v) => Number.isFinite(v) && v > 0);
    const fallbackRate = 199 * Math.max(1, Math.round(selectedDurationMinutes / 30));
    const minRate = sourceRates.length > 0 ? Math.min(...sourceRates) : fallbackRate;
    const maxRate = sourceRates.length > 0 ? Math.max(...sourceRates) : fallbackRate;
    return {
      minRate,
      varies: maxRate > minRate,
    };
  }, [filteredPartners, partners, selectedDurationMinutes]);

  const activeDurationCompactLabel = formatDurationCompact(selectedDurationMinutes);
  const activeDurationShortLabel = formatDurationLabel(selectedDurationMinutes);

  const activeCategoryObj =
    POPULAR_HANGOUT_CATEGORIES.find((c) => c.id === discoveryCategory) ||
    POPULAR_HANGOUT_CATEGORIES[0];

  const isUpcomingActiveBlueLight = Boolean(
    upcomingSession?.blueLightActive ||
      upcomingSession?.status === "ACTIVE_BLUE_LIGHT" ||
      upcomingSession?.status === "END_REQUESTED"
  );

  return (
    <div className="space-y-9 sm:space-y-14 pb-12">
      {/* 1. AIRY MINIMALIST HERO */}
      <section className="hh-hero-curve text-white px-4 sm:px-8 pt-4 pb-6 sm:pt-8 sm:pb-11 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 right-6 w-48 h-48 rounded-full bg-[#3DAAFC]/22 blur-3xl hh-ambient-float"
        />
        <div className="max-w-4xl mx-auto space-y-4 sm:space-y-6 relative z-10">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => {
                  audio.playClick();
                  if (isSignedIn) onGoToProfile();
                  else onOpenSignIn();
                }}
                aria-label="Open profile"
                className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-white/15 border border-white/25 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[#FFC83D] transition-colors"
              >
                {avatarPhotoUrl ? (
                  <img
                    src={avatarPhotoUrl}
                    alt={userProfile?.name || "Profile"}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-sm font-extrabold text-[#3BACFD]">
                    {isSignedIn ? firstName[0] : "HH"}
                  </span>
                )}
              </motion.button>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white/75 truncate">
                  Experience · Location · Time Slot · Review &amp; Hire
                </p>
                <h1 className="font-display text-[20px] sm:text-3xl font-extrabold text-white leading-tight truncate">
                  {isSignedIn ? `Hey ${firstName}, you're in command` : "Plan your hangout"}
                </h1>
              </div>
            </div>

            <motion.button
              type="button"
              whileTap={{ scale: 0.9 }}
              onClick={() => {
                audio.playClick();
                setShowNotifs((v) => !v);
              }}
              aria-label="Toggle notifications"
              className="relative min-w-[44px] min-h-[44px] rounded-full bg-white/12 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#3BACFD]" />
              )}
            </motion.button>
          </motion.div>

          {/* Sleek Mobile-First Floating Search Bar */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.38, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3"
          >
            <div className="group flex items-center gap-1.5 sm:gap-2 w-full min-h-[52px] sm:min-h-[56px] p-1.5 pl-2 rounded-full bg-white/95 backdrop-blur-md border border-white shadow-[0_16px_38px_-14px_rgba(1,14,72,0.55)] focus-within:ring-4 focus-within:ring-[#3DAAFC]/45 transition-all">
              <span className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#F3F7FF] text-[#0A2EB8] group-focus-within:bg-[#0A2EB8] group-focus-within:text-white flex items-center justify-center shrink-0 transition-colors">
                <Search className="w-4 h-4" />
              </span>
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Badminton, chess, run, CyberHub..."
                aria-label="Search interests, goals, or hobbies"
                className="clean-input flex-1 min-w-0 py-2 font-medium text-[#0B1230] placeholder:text-[#64748B]"
              />
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onSearchQueryChange("");
                  }}
                  aria-label="Clear search"
                  className="w-9 h-9 rounded-full bg-[#F3F7FF] hover:bg-blue-100 text-[#0A2EB8] flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setFiltersOpen((v) => !v);
                }}
                aria-expanded={filtersOpen}
                className={`min-h-[40px] px-3 sm:px-3.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors ${
                  filtersOpen || activeFilterCount > 0
                    ? "bg-[#0A2EB8] text-white"
                    : "bg-[#F3F7FF] hover:bg-blue-100 text-[#0A2EB8]"
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>{activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}</span>
              </button>
            </div>

            {/* Smooth Horizontally Scrollable Phone Quick Strip */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {(["all", "Gurugram", "Delhi"] as const).map((cityVal) => {
                const active = selectedCity === cityVal;
                return (
                  <button
                    key={cityVal}
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      onCityChange(cityVal);
                    }}
                    className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? "bg-[#3BACFD] text-[#0021A5]"
                        : "bg-white/12 hover:bg-white/22 text-white border border-white/15"
                    }`}
                  >
                    {cityVal === "all" ? "Gurugram and Delhi" : cityVal}
                  </button>
                );
              })}

              <DurationUpgradeStepper
                variant="heroBar"
                durationMinutes={selectedDurationMinutes}
                priceInr={discoveryRateSummary.minRate}
                minPriceVaries={discoveryRateSummary.varies}
                onChange={(nextMins) => onDurationChange(minutesToDurationKey(nextMins))}
              />

              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onWomenOnlyToggle();
                }}
                aria-pressed={womenOnlyFilter}
                className={`min-h-[40px] px-3.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  womenOnlyFilter
                    ? "bg-[#19C37D] text-[#0B1230]"
                    : "bg-white/12 hover:bg-white/22 text-white border border-white/15"
                }`}
              >
                {womenOnlyFilter ? "✓ Women-Only" : "Women-Only"}
              </button>
            </div>

            {/* Collapsible Mobile-Friendly Filter Drawer */}
            <AnimatePresence>
              {filtersOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -10, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -8, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="bg-white/97 text-[#0B1230] rounded-2xl p-4 sm:p-5 shadow-2xl border border-white space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0A2EB8]">
                      Refine Location &amp; Time Slot
                    </span>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          onCityChange("all");
                          onHubChange("all");
                          onTimeSlotChange("all");
                        }}
                        className="text-xs font-bold text-[#0A2EB8] hover:underline cursor-pointer"
                      >
                        Reset all
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="text-[11px] font-bold text-[#475569] flex items-center gap-1 mb-1">
                        <MapPin className="w-3 h-3 text-[#0A2EB8]" />
                        <span>Meetup Hub / Public Spot</span>
                      </span>
                      <select
                        aria-label="Choose meetup spot"
                        value={selectedHub}
                        onChange={(e) => {
                          audio.playClick();
                          onHubChange(e.target.value);
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 text-xs font-semibold text-[#0B1230]"
                      >
                        <option value="all">Any public spot</option>
                        {hubOptions.map((h) => (
                          <option key={h} value={h}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="text-[11px] font-bold text-[#475569] flex items-center gap-1 mb-1">
                        <Calendar className="w-3 h-3 text-[#0A2EB8]" />
                        <span>Preferred Time Slot</span>
                      </span>
                      <select
                        aria-label="Choose time slot"
                        value={selectedTimeSlot}
                        onChange={(e) => {
                          audio.playClick();
                          onTimeSlotChange(e.target.value as SeekerTimeSlotFilter);
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 text-xs font-semibold text-[#0B1230]"
                      >
                        {SEEKER_TIME_SLOTS.map((slot) => (
                          <option key={slot.id} value={slot.id}>
                            {slot.id === "all" ? "Any time slot" : slot.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="flex items-center justify-between gap-3 pt-1">
                    <p className="text-[11px] text-[#475569]">
                      <strong>Partner&apos;s time only.</strong> Tickets, food and court fees are paid separately.
                    </p>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.94 }}
                      onClick={() => setFiltersOpen(false)}
                      className="min-h-[40px] px-5 rounded-full bg-[#0A2EB8] text-white text-xs font-extrabold cursor-pointer shrink-0"
                    >
                      Apply
                    </motion.button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-8 space-y-9 sm:space-y-14">
        <AnimatePresence>
          {showNotifs && (
            <motion.section
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              aria-label="Notifications"
            >
              <NotificationsCenter
                notifications={notifications}
                title="Notifications"
              />
            </motion.section>
          )}
        </AnimatePresence>

        {/* 2. UPCOMING BOOKING (SHOWN ONLY WHEN ONE EXISTS) */}
        {(upcomingBooking || pendingRequest) && (
          <section>
            {upcomingBooking ? (
              <div
                className={`rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
                  isUpcomingActiveBlueLight
                    ? "bg-gradient-to-r from-[#011C92] to-[#0A2EB8] text-white border-[#3DAAFC]/30"
                    : "bg-white text-[#0B1230] border-[#0B1230]/10"
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <BlueLightBeacon
                    state={isUpcomingActiveBlueLight ? "active" : "pending"}
                    size="md"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p
                      className={`text-xs font-bold ${
                        isUpcomingActiveBlueLight ? "text-[#3DAAFC]" : "text-[#0A2EB8]"
                      }`}
                    >
                      {isUpcomingActiveBlueLight
                        ? "Safe check-in Active"
                        : `${upcomingBooking.dayLabel} · ${upcomingBooking.startHour}`}
                    </p>
                    <h2 className="font-display text-lg font-extrabold truncate">
                      {upcomingBooking.experienceTitle}
                    </h2>
                    <p
                      className={`text-xs truncate ${
                        isUpcomingActiveBlueLight ? "text-white/80" : "text-[#475569]"
                      }`}
                    >
                      {upcomingBooking.venue} · {upcomingBooking.partnerName}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  {isPartnerPhotoUnlocked(upcomingSession?.status || upcomingBooking.status) &&
                    onOpenBookingChat && (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          onOpenBookingChat(upcomingBooking);
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-full bg-[#19C37D] hover:bg-[#15b070] text-[#0B1230] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat &amp; Plan</span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={onGoToBookings}
                    className={`text-xs font-semibold cursor-pointer ${
                      isUpcomingActiveBlueLight
                        ? "text-white/80 hover:text-white"
                        : "text-[#475569] hover:text-[#0B1230]"
                    }`}
                  >
                    Bookings
                  </button>
                  <button
                    type="button"
                    onClick={() => onGoToBlueLight(upcomingBooking.bookingId)}
                    className={`min-h-[42px] px-5 py-2 rounded-full font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer ${
                      isUpcomingActiveBlueLight
                        ? "bg-[#3BACFD] text-[#0021A5]"
                        : "bg-[#0A2EB8] hover:bg-[#011C92] text-white"
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>{isUpcomingActiveBlueLight ? "Open Live" : "Verify"}</span>
                  </button>
                </div>
              </div>
            ) : pendingRequest ? (() => {
              const reqUnlocked = isPartnerPhotoUnlocked(pendingRequest.status);
              const pName =
                partnerNameById[pendingRequest.partnerId] || "Hangout Partner";
              const pPhoto =
                partnerPhotoByKey[pendingRequest.partnerId] ||
                partnerPhotoByKey[pName];
              return (
                <div
                  className={`rounded-3xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
                    reqUnlocked
                      ? "bg-gradient-to-r from-[#F3F7FF] to-emerald-50/70 border-[#19C37D]/45 shadow-sm"
                      : "bg-white border-[#0B1230]/10"
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    {reqUnlocked && (
                      <PartnerPhotoBadge
                        unlocked={true}
                        photoUrl={pPhoto}
                        name={pName}
                        sizeClass="w-12 h-12"
                      />
                    )}
                    <div className="min-w-0 space-y-0.5">
                      <span
                        className={`text-xs font-extrabold uppercase ${
                          reqUnlocked ? "text-[#108A54]" : "text-[#0A2EB8]"
                        }`}
                      >
                        {reqUnlocked
                          ? `Partner Accepted (${pName}) · Chat Open!`
                          : pendingRequest.status.replace(/_/g, " ")}
                      </span>
                      <h2 className="font-display text-base font-extrabold text-[#0B1230] truncate">
                        {pendingRequest.activityTitle}
                      </h2>
                      <p className="text-xs text-[#475569] truncate">
                        {pendingRequest.proposedAltDate || pendingRequest.requestedDate} ·{" "}
                        {pendingRequest.proposedAltTime || pendingRequest.requestedStartTime} ·{" "}
                        {pendingRequest.proposedAltLocation || pendingRequest.location}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {reqUnlocked && onOpenRequestChat && (
                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          onOpenRequestChat(pendingRequest);
                        }}
                        className="min-h-[42px] px-4 py-2 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Chat &amp; Plan</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={onGoToBookings}
                      className="min-h-[42px] px-5 py-2 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-xs font-bold cursor-pointer shrink-0"
                    >
                      {reqUnlocked ? "Approve & Pay →" : "View Bookings →"}
                    </button>
                  </div>
                </div>
              );
            })() : null}
          </section>
        )}

        {/* 3. CLEAN INTEREST CHIPS + EXPERIENCE CARDS */}
        <section className="space-y-7">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {POPULAR_HANGOUT_CATEGORIES.map((cat) => {
              const active = discoveryCategory === cat.id;
              return (
                <motion.button
                  key={cat.id}
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={() => {
                    audio.playClick();
                    onDiscoveryCategoryChange(cat.id);
                    if (cat.id === "all") {
                      onSearchQueryChange("");
                      onCityChange("all");
                      onHubChange("all");
                      onTimeSlotChange("all");
                      if (womenOnlyFilter) onWomenOnlyToggle();
                    }
                  }}
                  aria-pressed={active}
                  className={`relative min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors overflow-hidden ${
                    active
                      ? "text-white"
                      : "bg-white text-[#475569] border border-[#0B1230]/10 hover:text-[#0B1230]"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="seekerCatActivePill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 bg-[#0B1230] rounded-full"
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    <span aria-hidden="true">{cat.emoji}</span>
                    <span>{cat.shortLabel}</span>
                  </span>
                </motion.button>
              );
            })}
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1230]">
                Matching Experiences
              </h2>
              <p className="text-xs text-[#475569] mt-0.5">
                {uniquePartnerCount > 0 ? `${uniquePartnerCount} Hangout Partner${uniquePartnerCount === 1 ? "" : "s"} · ` : ""}
                {recommendedPartners.length > 0 ? `${recommendedPartners.length} experience${recommendedPartners.length === 1 ? "" : "s"} · ` : ""}One rate per 30 min · +10% platform fee &amp; 18% GST on fee
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {recommendedPartners.length > 1 && (
                <div className="hidden sm:inline-flex items-center gap-1.5">
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => scrollExperiences("left")}
                    aria-label="Scroll matching experiences left"
                    className="w-8 h-8 rounded-full bg-white border border-[#0A2EB8]/15 hover:border-[#0A2EB8] text-[#0A2EB8] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </motion.button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => scrollExperiences("right")}
                    aria-label="Scroll matching experiences right"
                    className="w-8 h-8 rounded-full bg-white border border-[#0A2EB8]/15 hover:border-[#0A2EB8] text-[#0A2EB8] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </motion.button>
                </div>
              )}
            </div>
          </div>

          {recommendedPartners.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white border border-[#0021A5]/15 rounded-3xl p-8 sm:p-12 text-center space-y-4 shadow-xs"
            >
              <div className="mx-auto w-12 h-12 rounded-2xl bg-[#3BACFD]/15 text-[#0021A5] flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-2 max-w-lg mx-auto">
                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0021A5]">
                  Our first Hangout Partners are joining now
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  We&apos;re verifying partners in Gurugram and Delhi this month. Tell us what
                  you&apos;d like to do and we&apos;ll WhatsApp you when someone who matches is
                  live.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setWaitlistOpen(true);
                  }}
                  className="min-h-[44px] px-6 rounded-full bg-[#0021A5] hover:bg-[#001980] text-white text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <span>Join the waitlist</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                {(searchQuery || discoveryCategory !== "all" || selectedCity !== "all" || selectedHub !== "all" || selectedTimeSlot !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      onSearchQueryChange("");
                      onDiscoveryCategoryChange("all");
                      onCityChange("all");
                      onHubChange("all");
                      onTimeSlotChange("all");
                    }}
                    className="min-h-[44px] px-4 rounded-full border border-slate-300 bg-white text-slate-700 hover:text-[#0021A5] text-xs font-bold cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            </motion.div>
          ) : (
            <div
              ref={experiencesRailRef}
              className="flex flex-nowrap gap-3.5 sm:gap-5 overflow-x-auto snap-x snap-mandatory pb-2 -mx-4 px-4 sm:mx-0 sm:px-0 scrollbar-none touch-pan-x"
            >
              {recommendedPartners.map((p, idx) => {
                const imgBroken = failedImgs[p.key];
                return (
                  <motion.div
                    key={p.key}
                    initial={{ opacity: 0, x: 16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.3,
                      delay: Math.min(idx * 0.04, 0.24),
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    whileHover={{ y: -6, scale: 1.015 }}
                    whileTap={{ scale: 0.985 }}
                    className="hh-card-sheen group w-[268px] sm:w-[304px] shrink-0 snap-start bg-white border border-[#0B1230]/8 rounded-3xl overflow-hidden hover:border-[#3DAAFC]/60 hover:shadow-[0_22px_44px_-16px_rgba(10,46,184,0.28)] transition-colors flex flex-col"
                  >
                    {/* Pure Experience Photo (Zero overlays / pills) */}
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        onSelectPartner(p);
                      }}
                      className="h-44 sm:h-48 w-full overflow-hidden bg-[#F3F7FF] cursor-pointer block"
                    >
                      {p.experiencePhotoUrl && !imgBroken ? (
                        <img
                          src={p.experiencePhotoUrl}
                          alt={p.experienceTitle}
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedImgs((prev) => ({ ...prev, [p.key]: true }))
                          }
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#0A2EB8] to-[#011C92] flex items-center justify-center">
                          <span className="font-display text-lg font-bold text-white/75 px-4 text-center">
                            {p.subtitle}
                          </span>
                        </div>
                      )}
                    </button>

                    {/* Breathable Card Content */}
                    <div className="p-4 sm:p-6 flex-1 flex flex-col justify-between gap-4 sm:gap-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#475569]">
                          <span className="font-semibold text-[#0A2EB8] truncate">
                            {p.subtitle} · {p.city}
                          </span>
                          <AnimatePresence mode="popLayout" initial={false}>
                            <motion.span
                              key={p.priceInr}
                              initial={{ opacity: 0, y: -4, scale: 0.95 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.95 }}
                              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                              className="font-display text-xs sm:text-sm font-extrabold text-[#0B1230] tabular-nums shrink-0 whitespace-nowrap"
                            >
                              Starts from ₹{p.priceInr}{" "}
                              <span className="text-[11px] font-semibold text-[#64748B]">
                                / {selectedDurationMinutes === 30 ? "30 min" : activeDurationCompactLabel}
                              </span>
                            </motion.span>
                          </AnimatePresence>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            onSelectPartner(p);
                          }}
                          className="text-left cursor-pointer block w-full"
                        >
                          <h3 className="font-display text-lg font-bold text-[#0B1230] leading-snug line-clamp-1 group-hover:text-[#0A2EB8] transition-colors">
                            {p.experienceTitle}
                          </h3>
                        </button>

                        <p className="text-xs text-[#475569] line-clamp-1 leading-relaxed">
                          {p.hub} · {p.slotLabel}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3.5 border-t border-[#0B1230]/6">
                        <button
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            onSelectPartner(p);
                          }}
                          className="text-xs font-extrabold text-[#0A2EB8] hover:text-[#011C92] inline-flex items-center gap-1 cursor-pointer min-h-[36px]"
                        >
                          <span>Profiles &amp; reviews</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </button>

                        <div className="flex items-center gap-2 text-xs text-[#475569] tabular-nums">
                          {p.reviewCount > 0 ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-[#0B1230]">
                              <Star className="w-3 h-3 fill-[#3BACFD] text-[#0021A5]" />
                              {p.rating.toFixed(1)} ({p.reviewCount})
                            </span>
                          ) : (
                            <span className="text-[11px] font-semibold text-[#64748B]">
                              No reviews yet
                            </span>
                          )}
                          {p.kind === "curated" && (
                            <button
                              type="button"
                              onClick={() => onReportCuratedPartner(p.companion)}
                              aria-label={`Report ${p.experienceTitle}`}
                              className="p-1.5 rounded-lg text-[#94A3B8] hover:text-rose-600 cursor-pointer"
                              title={
                                reportedIds.includes(p.companion.id)
                                  ? "Reported"
                                  : "Report listing"
                              }
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. FUTURISTIC BLUE LIGHT SPOTLIGHT */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="hh-holo-beam rounded-3xl bg-gradient-to-br from-[#011C92] via-[#0421A3] to-[#01146B] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-[0_20px_48px_-18px_rgba(1,28,146,0.55)] relative overflow-hidden"
        >
          <div className="flex items-center gap-4 relative z-10">
            <BlueLightBeacon state="active" size="md" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                Meet in person. Check in together.
              </h2>
              <p className="text-xs sm:text-sm text-white/75">
                Both participants swap private codes at the public venue to start Safe check-in.
              </p>
            </div>
          </div>

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => {
              audio.playClick();
              onGoToBlueLight();
            }}
            className="relative z-10 min-h-[44px] px-5 py-2.5 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Radio className="w-4 h-4" />
            <span>Safe check-in</span>
          </motion.button>
        </motion.section>

        {/* 5. NEARBY SPOTS & MAP */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-5 bg-white border border-[#0B1230]/8 rounded-3xl p-6 flex flex-col justify-between gap-5">
            <div className="space-y-1">
              <h2 className="font-display text-lg font-extrabold text-[#0B1230] flex items-center gap-2">
                <Compass className="w-4 h-4 text-[#0A2EB8]" />
                <span>Nearby</span>
              </h2>
              <p className="text-xs text-[#475569]">
                {selectedCity === "all" ? "Gurugram & Delhi" : selectedCity}
              </p>
            </div>

            <div className="divide-y divide-[#0B1230]/6">
              {nearbyExperiences.map((exp) => (
                <motion.button
                  key={exp.key}
                  type="button"
                  whileHover={{ x: 3 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => {
                    audio.playClick();
                    onSelectPartner(exp);
                  }}
                  className="w-full py-3.5 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left hover:text-[#0A2EB8] transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B1230] truncate">
                      {exp.experienceTitle}
                    </p>
                    <p className="text-xs text-[#475569] truncate">
                      {exp.hub}
                    </p>
                  </div>
                  <span className="text-xs font-bold text-[#0A2EB8] tabular-nums shrink-0">
                    Starts from ₹{exp.priceInr}/{selectedDurationMinutes === 30 ? "30 min" : activeDurationCompactLabel} →
                  </span>
                </motion.button>
              ))}
            </div>

            <div className="pt-3 border-t border-[#0B1230]/6 text-[11px] text-[#64748B] flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#0A2EB8]" />
                Partner&apos;s time only. Tickets, food and court fees are paid separately.
              </span>
              <span className="font-semibold text-[#0A2EB8]">
                +10% platform fee &amp; 18% GST on fee
              </span>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#0B1230]/8 rounded-3xl p-4 sm:p-5">
            <VenueLocationMap
              mode="discover"
              cityFilter={selectedCity}
              onSelectHub={(hub) => {
                onCityChange(hub.city);
                onHubChange(hub.name);
              }}
              heightClass="h-[240px] sm:h-[280px]"
            />
          </div>
        </section>
      </div>

      <WaitlistModal
        isOpen={waitlistOpen}
        onClose={() => setWaitlistOpen(false)}
        defaultCity={selectedCity === "Delhi" ? "Delhi" : "Gurugram"}
      />
    </div>
  );
}
