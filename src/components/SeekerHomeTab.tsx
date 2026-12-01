import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bell,
  Compass,
  Flag,
  MapPin,
  Radio,
  Search,
  Sparkles,
  Star,
} from "lucide-react";
import { UserProfile } from "../contexts/AuthContext";
import { BookingRecord } from "../lib/bookings";
import { BookingRequestRecord } from "../lib/marketplace";
import { HangoutSessionRecord } from "../lib/hangoutSessions";
import { NotificationRecord } from "../lib/notifications";
import {
  POPULAR_HANGOUT_CATEGORIES,
  UnifiedPartnerCardItem,
  doesPartnerMatchDiscoveryCategory,
} from "../lib/seekerDiscovery";
import type { CompanionProfile } from "../App";
import { HangoutDurationKey } from "../App";
import BlueLightBeacon from "./BlueLightBeacon";
import NotificationsCenter from "./NotificationsCenter";
import VenueLocationMap from "./VenueLocationMap";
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
  onSelectPartner: (item: UnifiedPartnerCardItem) => void;
  onReportCuratedPartner: (comp: CompanionProfile) => void;
  onGoToBookings: () => void;
  onGoToBlueLight: (bookingId?: string) => void;
  onGoToProfile: () => void;
  onOpenSignIn: () => void;
}

const DURATION_CHIPS: { key: HangoutDurationKey; label: string; price: number }[] = [
  { key: "30m", label: "30m", price: 99 },
  { key: "1h", label: "1h", price: 199 },
  { key: "2h", label: "2h", price: 449 },
];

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
  onSelectPartner,
  onReportCuratedPartner,
  onGoToBookings,
  onGoToBlueLight,
  onGoToProfile,
  onOpenSignIn,
}: SeekerHomeTabProps) {
  const [showNotifs, setShowNotifs] = useState(false);
  const [failedImgs, setFailedImgs] = useState<Record<string, boolean>>({});

  const firstName = userProfile?.name?.split(" ")[0] || "Explorer";
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const filteredPartners = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return partners.filter((p) => {
      if (!doesPartnerMatchDiscoveryCategory(p, discoveryCategory)) return false;
      if (q) {
        const hay = `${p.experienceTitle} ${p.subtitle} ${p.hub} ${p.city} ${p.goals} ${p.bio} ${p.skills.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [partners, discoveryCategory, searchQuery]);

  const recommendedPartners = filteredPartners.slice(0, 6);
  const nearbyExperiences = filteredPartners.slice(0, 3);

  const activeCategoryObj =
    POPULAR_HANGOUT_CATEGORIES.find((c) => c.id === discoveryCategory) ||
    POPULAR_HANGOUT_CATEGORIES[0];

  const isUpcomingActiveBlueLight = Boolean(
    upcomingSession?.blueLightActive ||
      upcomingSession?.status === "ACTIVE_BLUE_LIGHT" ||
      upcomingSession?.status === "END_REQUESTED"
  );

  return (
    <div className="space-y-12 sm:space-y-16 pb-12">
      {/* 1. AIRY MINIMALIST HERO */}
      <section className="hh-hero-curve text-white px-5 sm:px-8 pt-6 pb-9 sm:pt-9 sm:pb-12">
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3.5 min-w-0">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  if (isSignedIn) onGoToProfile();
                  else onOpenSignIn();
                }}
                aria-label="Open profile"
                className="w-10 h-10 rounded-full bg-white/15 border border-white/25 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer hover:border-[#FFC83D] transition-colors"
              >
                {avatarPhotoUrl ? (
                  <img
                    src={avatarPhotoUrl}
                    alt={userProfile?.name || "Profile"}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="font-display text-sm font-extrabold text-[#FFC83D]">
                    {isSignedIn ? firstName[0] : "HH"}
                  </span>
                )}
              </button>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white/75 truncate">
                  Akele Kyun? Happy Hangouts Hai Na!
                </p>
                <h1 className="font-display text-xl sm:text-3xl font-extrabold text-white truncate">
                  {isSignedIn ? `Hey ${firstName}` : "Find an experience"}
                </h1>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setShowNotifs((v) => !v);
              }}
              aria-label="Toggle notifications"
              className="relative min-w-[42px] min-h-[42px] rounded-full bg-white/12 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer transition-colors shrink-0"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#FFC83D]" />
              )}
            </button>
          </div>

          {/* Clean Search Bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#0A2EB8] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search interests, goals, or hobbies..."
              aria-label="Search interests, goals, or hobbies"
              className="w-full min-h-[48px] pl-11 pr-20 py-3 rounded-2xl bg-white text-[#0B1230] text-sm font-medium border-0 shadow-sm"
            />
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onSearchQueryChange("")}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-[#0A2EB8] cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {/* Quiet Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(["all", "Gurugram", "Delhi"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onCityChange(c);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                    selectedCity === c
                      ? "bg-[#FFC83D] text-[#0B1230]"
                      : "bg-white/12 hover:bg-white/20 text-white/90"
                  }`}
                >
                  {c === "all" ? "All NCR" : c}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onWomenOnlyToggle();
                }}
                aria-pressed={womenOnlyFilter}
                className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  womenOnlyFilter
                    ? "bg-[#19C37D] text-[#0B1230]"
                    : "bg-white/12 hover:bg-white/20 text-white/90"
                }`}
              >
                {womenOnlyFilter ? "✓ Women-Only" : "Women-Only"}
              </button>
            </div>

            <div className="flex items-center gap-1 bg-white/12 p-1 rounded-full">
              {DURATION_CHIPS.map((d) => (
                <button
                  key={d.key}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onDurationChange(d.key);
                  }}
                  className={`min-h-[30px] px-3 py-1 rounded-full text-[11px] font-bold tabular-nums cursor-pointer transition-colors ${
                    selectedDuration === d.key
                      ? "bg-white text-[#011C92]"
                      : "text-white/85 hover:text-white"
                  }`}
                >
                  {d.label} · ₹{d.price}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-5 sm:px-8 space-y-14 sm:space-y-16">
        {showNotifs && (
          <section aria-label="Notifications">
            <NotificationsCenter
              notifications={notifications}
              title="Notifications"
            />
          </section>
        )}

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
                        ? "Blue Light Active"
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

                <div className="flex items-center gap-3 shrink-0">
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
                        ? "bg-[#FFC83D] text-[#0B1230]"
                        : "bg-[#0A2EB8] hover:bg-[#011C92] text-white"
                    }`}
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>{isUpcomingActiveBlueLight ? "Open Live" : "Verify"}</span>
                  </button>
                </div>
              </div>
            ) : pendingRequest ? (
              <div className="rounded-3xl bg-white border border-[#0B1230]/10 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0 space-y-0.5">
                  <span className="text-xs font-semibold text-[#0A2EB8]">
                    {pendingRequest.status.replace(/_/g, " ")}
                  </span>
                  <h2 className="font-display text-base font-extrabold text-[#0B1230] truncate">
                    {pendingRequest.activityTitle}
                  </h2>
                  <p className="text-xs text-[#475569] truncate">
                    {pendingRequest.requestedDate} · {pendingRequest.requestedStartTime} ·{" "}
                    {pendingRequest.location}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoToBookings}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-bold cursor-pointer shrink-0"
                >
                  View Bookings →
                </button>
              </div>
            ) : null}
          </section>
        )}

        {/* 3. CLEAN INTEREST CHIPS + EXPERIENCE CARDS */}
        <section className="space-y-7">
          <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
            {POPULAR_HANGOUT_CATEGORIES.map((cat) => {
              const active = discoveryCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onDiscoveryCategoryChange(cat.id);
                  }}
                  aria-pressed={active}
                  className={`min-h-[40px] px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? "bg-[#0B1230] text-white"
                      : "bg-white text-[#475569] border border-[#0B1230]/10 hover:text-[#0B1230]"
                  }`}
                >
                  <span aria-hidden="true">{cat.emoji}</span>
                  <span>{cat.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-baseline justify-between gap-2">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1230]">
              Experiences
            </h2>
            <span className="text-xs font-semibold text-[#475569] tabular-nums">
              {filteredPartners.length} available
            </span>
          </div>

          {recommendedPartners.length === 0 ? (
            <div className="bg-white border border-[#0B1230]/10 rounded-3xl p-10 text-center space-y-3">
              <Sparkles className="w-6 h-6 text-[#0A2EB8] mx-auto" />
              <p className="font-display text-base font-bold text-[#0B1230]">
                No experiences match &ldquo;{searchQuery || activeCategoryObj.label}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange("");
                  onDiscoveryCategoryChange("all");
                  onCityChange("all");
                }}
                className="btn text-xs"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-7">
              {recommendedPartners.map((p) => {
                const imgBroken = failedImgs[p.key];
                return (
                  <div
                    key={p.key}
                    className="group bg-white border border-[#0B1230]/8 rounded-3xl overflow-hidden hover:border-[#0A2EB8]/35 hover:shadow-md transition-all flex flex-col"
                  >
                    {/* Pure Experience Photo (Zero overlays / pills) */}
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        onSelectPartner(p);
                      }}
                      className="h-48 w-full overflow-hidden bg-[#F3F7FF] cursor-pointer block"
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
                    <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-[#475569]">
                          <span className="font-semibold text-[#0A2EB8] truncate">
                            {p.subtitle} · {p.city}
                          </span>
                          <span className="font-display text-sm font-extrabold text-[#0B1230] tabular-nums shrink-0">
                            ₹{p.priceInr}
                          </span>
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
                          {p.goals}
                        </p>

                        {p.skills.length > 0 && (
                          <p className="text-[11px] text-[#64748B] truncate">
                            {p.skills.slice(0, 3).join(" · ")}
                          </p>
                        )}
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
                          <span>Choose partner</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>

                        <div className="flex items-center gap-2.5 text-xs text-[#475569] tabular-nums">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#0B1230]">
                            <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                            {p.rating.toFixed(1)}
                          </span>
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
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 4. QUIET BLUE LIGHT SPOTLIGHT */}
        <section className="rounded-3xl bg-[#011C92] text-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <BlueLightBeacon state="active" size="md" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                Meet in person. Light up the Blue Light.
              </h2>
              <p className="text-xs sm:text-sm text-white/75">
                Both participants swap private codes at the venue to start.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onGoToBlueLight();
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Radio className="w-4 h-4" />
            <span>Blue Light</span>
          </button>
        </section>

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
                <button
                  key={exp.key}
                  type="button"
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
                    ₹{exp.priceInr} →
                  </span>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-[#0B1230]/6 text-[11px] text-[#64748B] flex items-center justify-between">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-[#0A2EB8]" />
                Public venues only
              </span>
              <span>₹99 · ₹199 · ₹449</span>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#0B1230]/8 rounded-3xl p-4 sm:p-5">
            <VenueLocationMap
              mode="discover"
              cityFilter={selectedCity}
              onSelectHub={(hub) => {
                onSearchQueryChange(hub.name.split(" ")[0]);
              }}
              heightClass="h-[240px] sm:h-[280px]"
            />
          </div>
        </section>
      </div>
    </div>
  );
}
