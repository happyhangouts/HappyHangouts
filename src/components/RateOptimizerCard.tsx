import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  SlidersHorizontal,
  Star,
  TrendingUp,
  Users,
} from "lucide-react";
import { useAuth } from "../contexts/AuthContext";
import { BookingRecord } from "../lib/bookings";
import {
  BookingRequestRecord,
  ReviewRecord,
  subscribeAllOpenAvailabilitySlots,
  subscribeApprovedPartners,
  subscribePublishedReviews,
} from "../lib/marketplace";
import {
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
  updatePartnerPricing,
} from "../lib/partners";
import {
  OptimizerStrategy,
  analyzeAndOptimizeRates,
} from "../lib/rateOptimizer";
import { audio } from "../utils/audio";

export interface OptimizedRatesValues {
  p30: number;
  p60: number;
  p120: number;
  p180: number;
}

interface RateOptimizerCardProps {
  partnerProfile: PartnerProfileRecord | null;
  city: "Gurugram" | "Delhi";
  hubs: string[];
  categoryIds: string[];
  currentRates: OptimizedRatesValues;
  myRequests?: BookingRequestRecord[];
  myBookings?: BookingRecord[];
  onApplyRates?: (rates: OptimizedRatesValues) => void;
  allowDirectSave?: boolean;
  onOpenStudio?: () => void;
}

const STRATEGY_OPTIONS: {
  id: OptimizerStrategy;
  label: string;
  hint: string;
}[] = [
  { id: "affordable", label: "Fill Calendar", hint: "High seeker affordability" },
  { id: "balanced", label: "Sweet Spot", hint: "Best earnings + affordability" },
  { id: "maximize", label: "Maximize Rate", hint: "Peak earning power" },
];

export default function RateOptimizerCard({
  partnerProfile,
  city,
  hubs,
  categoryIds,
  currentRates,
  myRequests,
  myBookings,
  onApplyRates,
  allowDirectSave = false,
  onOpenStudio,
}: RateOptimizerCardProps) {
  const { firebaseUser } = useAuth();

  const [competitors, setCompetitors] = useState<PartnerProfileRecord[]>([]);
  const [openSlots, setOpenSlots] = useState<PartnerAvailabilitySlotRecord[]>([]);
  const [publishedReviews, setPublishedReviews] = useState<ReviewRecord[]>([]);
  const [dataReady, setDataReady] = useState(false);

  const [strategy, setStrategy] = useState<OptimizerStrategy>("balanced");
  const [savingLive, setSavingLive] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!firebaseUser) return;

    let partnersLoaded = false;
    let slotsLoaded = false;
    let reviewsLoaded = false;
    const markReady = () => {
      if (partnersLoaded || slotsLoaded || reviewsLoaded) {
        setDataReady(true);
      }
    };

    const unsubPartners = subscribeApprovedPartners((rows) => {
      setCompetitors(rows);
      partnersLoaded = true;
      markReady();
    });
    const unsubSlots = subscribeAllOpenAvailabilitySlots((rows) => {
      setOpenSlots(rows);
      slotsLoaded = true;
      markReady();
    });
    const unsubReviews = subscribePublishedReviews((rows) => {
      setPublishedReviews(rows);
      reviewsLoaded = true;
      markReady();
    });

    return () => {
      unsubPartners();
      unsubSlots();
      unsubReviews();
    };
  }, [firebaseUser]);

  const analysis = useMemo(
    () =>
      analyzeAndOptimizeRates({
        partnerUid: partnerProfile?.uid || firebaseUser?.uid,
        partnerId: partnerProfile?.partnerId,
        city,
        hubs,
        categoryIds,
        ratingAvg: partnerProfile?.ratingAvg ?? 5.0,
        reviewCount: partnerProfile?.reviewCount ?? 0,
        completedCount: partnerProfile?.completedCount ?? 0,
        currentRates,
        competitors,
        openSlots,
        publishedReviews,
        myRequests,
        myBookings,
        strategy,
      }),
    [
      partnerProfile?.uid,
      partnerProfile?.partnerId,
      partnerProfile?.ratingAvg,
      partnerProfile?.reviewCount,
      partnerProfile?.completedCount,
      firebaseUser?.uid,
      city,
      hubs,
      categoryIds,
      currentRates,
      competitors,
      openSlots,
      publishedReviews,
      myRequests,
      myBookings,
      strategy,
    ]
  );

  const isAlreadyApplied =
    currentRates.p30 === analysis.recommended.p30 &&
    currentRates.p60 === analysis.recommended.p60 &&
    currentRates.p120 === analysis.recommended.p120 &&
    currentRates.p180 === analysis.recommended.p180;

  const handleApply = async () => {
    audio.playClick();
    setStatusMessage(null);
    setErrorMsg(null);

    if (onApplyRates) {
      onApplyRates(analysis.recommended);
      audio.playSuccess();
      setStatusMessage(
        `Applied ${STRATEGY_OPTIONS.find((s) => s.id === strategy)?.label} rates (₹${analysis.recommended.p60}/hr).`
      );
      return;
    }

    if (allowDirectSave && partnerProfile?.partnerId) {
      setSavingLive(true);
      try {
        await updatePartnerPricing({
          partnerId: partnerProfile.partnerId,
          pricing30mInr: analysis.recommended.p30,
          pricing1hInr: analysis.recommended.p60,
          pricing2hInr: analysis.recommended.p120,
          pricing3hInr: analysis.recommended.p180,
        });
        audio.playSuccess();
        setStatusMessage(
          `Saved live marketplace rates (₹${analysis.recommended.p60}/hr · ₹${analysis.recommended.p120}/2 hrs).`
        );
      } catch (err: any) {
        setErrorMsg(err?.message || "Could not update live partner rates.");
      } finally {
        setSavingLive(false);
      }
    }
  };

  return (
    <div className="bg-white border border-[#0A2EB8]/18 rounded-3xl overflow-hidden shadow-[0_12px_30px_-20px_rgba(1,28,146,0.22)]">
      {/* Header */}
      <div className="bg-[#F3F7FF] border-b border-[#0A2EB8]/12 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#0A2EB8] shrink-0" />
            <h4 className="font-display text-base sm:text-lg font-extrabold text-[#0B1230]">
              Rate suggestions
            </h4>
          </div>
          <p className="text-xs text-[#475569]">
            Analyzes {city} host pricing, open slot supply &amp; your Blue Light rating to balance earnings and seeker affordability.
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <span className="text-[11px] font-bold text-[#0A2EB8] block">
            {dataReady ? `${analysis.market.peerCount} local hosts analyzed` : "Syncing local market..."}
          </span>
          <span className="text-[11px] font-semibold text-[#475569] tabular-nums">
            Current: ₹{currentRates.p60}/hr · {analysis.market.positionLabel}
          </span>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-900">
            {errorMsg}
          </div>
        )}
        {statusMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* 3 Live Market & Quality Signal Cells */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-[#0A2EB8]/12 border border-[#0A2EB8]/12 rounded-2xl overflow-hidden">
          <div className="bg-white p-3.5 sm:p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#475569] inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span>Local Competition</span>
              </span>
              <span className="text-[11px] font-bold text-[#0A2EB8] tabular-nums">
                {analysis.market.directMatchCount} direct match
              </span>
            </div>
            <p className="font-display text-lg font-extrabold text-[#0B1230] tabular-nums">
              ₹{analysis.market.median1h}/hr median
            </p>
            <p className="text-[11px] text-[#475569] tabular-nums">
              Core band ₹{analysis.market.p25_1h}–₹{analysis.market.p75_1h}/hr
            </p>
          </div>

          <div className="bg-white p-3.5 sm:p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#475569] inline-flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span>Demand Level</span>
              </span>
              <span className="text-[11px] font-bold text-[#108A54] tabular-nums">
                Score {analysis.demand.score}/100
              </span>
            </div>
            <p className="font-display text-lg font-extrabold text-[#0B1230]">
              {analysis.demand.level}
            </p>
            <p className="text-[11px] text-[#475569] tabular-nums">
              {analysis.demand.openSlotsPerPeer} open slots/host · {analysis.demand.recentCityReviewsCount} recent reviews
            </p>
          </div>

          <div className="bg-white p-3.5 sm:p-4 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#475569] inline-flex items-center gap-1.5">
                <Star className="w-3.5 h-3.5 text-[#FFC83D] fill-[#FFC83D]" />
                <span>Rating Power</span>
              </span>
              <span className="text-[11px] font-bold text-[#0A2EB8] tabular-nums">
                {analysis.ratingFactor.multiplier >= 1 ? "+" : ""}
                {Math.round((analysis.ratingFactor.multiplier - 1) * 100)}% factor
              </span>
            </div>
            <p className="font-display text-lg font-extrabold text-[#0B1230] tabular-nums">
              ★ {analysis.ratingFactor.ratingAvg.toFixed(1)} · {analysis.ratingFactor.tierLabel}
            </p>
            <p className="text-[11px] text-[#475569] tabular-nums">
              {analysis.ratingFactor.completedCount} completed · {analysis.ratingFactor.reviewCount} reviews
            </p>
          </div>
        </div>

        {/* Optimization Strategy Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-[#0B1230]">Optimization Goal</span>
            <span className="text-[11px] font-semibold text-[#475569] tabular-nums">
              Seeker Affordability: {analysis.affordability.tier} ({analysis.affordability.score}/100)
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 p-1 bg-[#F3F7FF] rounded-2xl border border-[#0A2EB8]/12">
            {STRATEGY_OPTIONS.map((opt) => {
              const active = strategy === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setStatusMessage(null);
                    setStrategy(opt.id);
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                    active
                      ? "bg-[#011C92] text-white shadow-xs"
                      : "text-[#0B1230] hover:bg-white/80"
                  }`}
                >
                  <span className="block text-xs font-extrabold whitespace-nowrap">
                    {opt.label}
                  </span>
                  <span
                    className={`block text-[11px] truncate ${
                      active ? "text-white/80" : "text-[#475569]"
                    }`}
                  >
                    {opt.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Suggested Tier Breakdown + Monthly Earnings Projection */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <div className="lg:col-span-7 bg-[#F9FBFF] border border-[#0A2EB8]/12 rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-[#0B1230]">
                Suggested Hangout Partner Rates (Coming soon)
              </span>
              <span className="text-[11px] font-semibold text-[#108A54] tabular-nums">
                100% net payout via UPI (0% commission)
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
              {[
                { label: "30 min", price: analysis.recommended.p30, current: currentRates.p30 },
                { label: "1 hour", price: analysis.recommended.p60, current: currentRates.p60, primary: true },
                { label: "2 hours", price: analysis.recommended.p120, current: currentRates.p120 },
                { label: "3 hours", price: analysis.recommended.p180, current: currentRates.p180 },
              ].map((tier) => {
                const delta = tier.price - (tier.current || 0);
                return (
                  <div
                    key={tier.label}
                    className={`rounded-xl p-2.5 border ${
                      tier.primary
                        ? "bg-white border-[#0A2EB8]/35"
                        : "bg-white border-[#0B1230]/10"
                    }`}
                  >
                    <span className="text-[11px] font-bold text-[#475569] block">
                      {tier.label}
                    </span>
                    <span className="font-display text-lg font-extrabold text-[#011C92] block leading-tight mt-0.5">
                      ₹{tier.price}
                    </span>
                    <span className="text-[10px] font-semibold text-[#108A54] block">
                      Net ₹{Math.round(tier.price)}
                    </span>
                    {delta !== 0 && (
                      <span
                        className={`text-[10px] font-bold block mt-0.5 ${
                          delta > 0 ? "text-[#0A2EB8]" : "text-amber-700"
                        }`}
                      >
                        {delta > 0 ? `+₹${delta}` : `-₹${Math.abs(delta)}`} vs now
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            <ul className="space-y-1 text-[11px] text-[#475569] pt-1">
              {analysis.reasons.slice(0, 3).map((reason, idx) => (
                <li key={idx} className="leading-snug">
                  · {reason}
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-5 hh-dark-grid text-white rounded-2xl p-4 flex flex-col justify-between gap-3">
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-[#FFC83D] inline-flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" />
                <span>Projected Monthly Net</span>
              </span>
              <div className="flex items-baseline gap-2 flex-wrap tabular-nums">
                <span className="font-display text-2xl sm:text-3xl font-extrabold text-[#19C37D]">
                  ₹{analysis.projection.optimizedMonthlyNetInr.toLocaleString("en-IN")}/mo
                </span>
                {analysis.projection.monthlyLiftInr > 0 && (
                  <span className="text-xs font-extrabold text-[#FFC83D]">
                    +₹{analysis.projection.monthlyLiftInr.toLocaleString("en-IN")} (
                    +{analysis.projection.monthlyLiftPct}%)
                  </span>
                )}
              </div>
              <p className="text-[11px] text-white/80 tabular-nums">
                Est. {analysis.projection.optimizedWeeklyBookingsEst} hangouts/week vs{" "}
                {analysis.projection.currentWeeklyBookingsEst}/week at current rates (₹
                {analysis.projection.currentMonthlyNetInr.toLocaleString("en-IN")}/mo)
              </p>
            </div>

            <div className="pt-2 space-y-2">
              {!partnerProfile && allowDirectSave && !onApplyRates ? (
                <button
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    onOpenStudio?.();
                  }}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-xs cursor-pointer"
                >
                  Open Host Studio to Set Rates
                </button>
              ) : (
                <button
                  type="button"
                  disabled={savingLive || isAlreadyApplied}
                  onClick={() => void handleApply()}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl font-extrabold text-xs cursor-pointer transition-colors disabled:opacity-60 disabled:cursor-default ${
                    isAlreadyApplied
                      ? "bg-[#19C37D] text-[#0B1230]"
                      : "bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5]"
                  }`}
                >
                  {savingLive
                    ? "Saving Live Rates..."
                    : isAlreadyApplied
                    ? "Optimized Rates Active ✓"
                    : allowDirectSave && !onApplyRates
                    ? `Apply & Save Live Rates (₹${analysis.recommended.p60}/hr)`
                    : `Apply Suggested Rates (₹${analysis.recommended.p60}/hr)`}
                </button>
              )}
              <p className="text-[10px] text-white/70">
                2-hr sessions save Seekers {analysis.affordability.twoHourDiscountPct}% · 3-hr save{" "}
                {analysis.affordability.threeHourDiscountPct}%.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
