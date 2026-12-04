import { PartnerAvailabilitySlotRecord, PartnerProfileRecord } from "./partners";
import { BookingRequestRecord, ReviewRecord } from "./marketplace";
import { BookingRecord } from "./bookings";

export type OptimizerStrategy = "affordable" | "balanced" | "maximize";
export type DemandLevel = "Steady" | "Active" | "High Demand";
export type AffordabilityTier = "Super Affordable" | "Sweet Spot" | "Premium";

export interface RateOptimizerInput {
  partnerUid?: string;
  partnerId?: string;
  city: "Gurugram" | "Delhi";
  hubs: string[];
  categoryIds: string[];
  ratingAvg: number;
  reviewCount: number;
  completedCount: number;
  currentRates: {
    p30: number;
    p60: number;
    p120: number;
    p180: number;
  };
  competitors: PartnerProfileRecord[];
  openSlots: PartnerAvailabilitySlotRecord[];
  publishedReviews: ReviewRecord[];
  myRequests?: BookingRequestRecord[];
  myBookings?: BookingRecord[];
  strategy: OptimizerStrategy;
}

export interface RateOptimizerResult {
  recommended: {
    p30: number;
    p60: number;
    p120: number;
    p180: number;
  };
  market: {
    peerCount: number;
    directMatchCount: number;
    min1h: number;
    p25_1h: number;
    median1h: number;
    p75_1h: number;
    max1h: number;
    positionLabel: string;
    positionDeltaPct: number;
  };
  demand: {
    level: DemandLevel;
    score: number;
    multiplier: number;
    openSlotsCount: number;
    openSlotsPerPeer: number;
    recentCityReviewsCount: number;
    personalQueueCount: number;
    weekendBoostActive: boolean;
    summaryText: string;
  };
  ratingFactor: {
    ratingAvg: number;
    reviewCount: number;
    completedCount: number;
    multiplier: number;
    tierLabel: string;
    summaryText: string;
  };
  affordability: {
    tier: AffordabilityTier;
    score: number; // 0-100 where >= 65 keeps hangouts broadly affordable
    sweetSpotCap1h: number;
    cappedForAffordability: boolean;
    twoHourDiscountPct: number;
    threeHourDiscountPct: number;
  };
  projection: {
    currentWeeklyBookingsEst: number;
    optimizedWeeklyBookingsEst: number;
    currentMonthlyNetInr: number;
    optimizedMonthlyNetInr: number;
    monthlyLiftInr: number;
    monthlyLiftPct: number;
  };
  reasons: string[];
}

const WEEKS_PER_MONTH = 52 / 12;

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  const weight = idx - lo;
  return Math.round(sorted[lo] * (1 - weight) + sorted[hi] * weight);
}

/**
 * Rounds an hourly rate to seeker-friendly Indian price endings (e.g., 249, 299, 349, 399, 449).
 */
function toFriendlyRate(raw: number, minVal = 199, maxVal = 2500): number {
  const clamped = Math.max(minVal, Math.min(maxVal, Math.round(raw)));
  if (clamped <= 215) return 199;
  const step50 = Math.round(clamped / 50) * 50 - 1;
  return Math.max(minVal, Math.min(maxVal, step50));
}

function clampNum(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function analyzeAndOptimizeRates(input: RateOptimizerInput): RateOptimizerResult {
  const otherPeers = input.competitors.filter(
    (c) =>
      (!input.partnerUid || c.uid !== input.partnerUid) &&
      (!input.partnerId || c.partnerId !== input.partnerId) &&
      Number(c.pricing1hInr || 0) >= 99
  );

  const cityPeers = otherPeers.filter((c) => c.city === input.city);
  const hubSet = new Set(input.hubs.map((h) => h.trim().toLowerCase()).filter(Boolean));
  const catSet = new Set(input.categoryIds.map((c) => c.trim().toLowerCase()).filter(Boolean));

  const directPeers = cityPeers.filter((p) => {
    const sharesHub = (p.hubs || []).some((h) => hubSet.has(h.trim().toLowerCase()));
    const sharesCat = (p.categoryIds || []).some((c) => catSet.has(c.trim().toLowerCase()));
    return sharesHub || sharesCat;
  });

  // Weight direct peers higher, supplemented by city peers and calibrated NCR baseline if live sample is small
  const ncrCityBaseline =
    input.city === "Gurugram"
      ? [299, 349, 449, 549, 649]
      : [279, 349, 399, 499, 599];

  const liveSampleRates: number[] = [];
  directPeers.forEach((p) => {
    liveSampleRates.push(p.pricing1hInr, p.pricing1hInr);
  });
  cityPeers.forEach((p) => {
    if (!directPeers.includes(p)) {
      liveSampleRates.push(p.pricing1hInr);
    }
  });
  if (cityPeers.length === 0) {
    otherPeers.forEach((p) => liveSampleRates.push(p.pricing1hInr));
  }

  // Blend in baseline anchors when live peer pool has fewer than 5 hosts so statistics stay stable
  const blendedPool =
    liveSampleRates.length >= 8
      ? liveSampleRates
      : [...liveSampleRates, ...ncrCityBaseline];

  const sortedBlended = [...blendedPool].sort((a, b) => a - b);
  const rawLiveRates = (cityPeers.length > 0 ? cityPeers : otherPeers).map((p) => p.pricing1hInr);
  const sortedDisplay = (rawLiveRates.length >= 2 ? rawLiveRates : sortedBlended).sort((a, b) => a - b);

  const min1h = sortedDisplay[0] || 199;
  const p25_1h = percentile(sortedBlended, 0.25);
  const median1h = percentile(sortedBlended, 0.5);
  const p75_1h = percentile(sortedBlended, 0.75);
  const max1h = sortedDisplay[sortedDisplay.length - 1] || 599;

  const current1h = Math.max(99, Number(input.currentRates.p60) || 199);
  const positionDeltaPct =
    median1h > 0 ? Math.round(((current1h - median1h) / median1h) * 100) : 0;
  const positionLabel =
    current1h < 199
      ? "Below ₹199 floor"
      : positionDeltaPct <= -15
      ? `${Math.abs(positionDeltaPct)}% below market`
      : positionDeltaPct >= 18
      ? `${positionDeltaPct}% above market`
      : "Near market median";

  // --- Demand Signal Computation ---
  const peerUidsInCity = new Set(cityPeers.map((p) => p.uid));
  const peerIdsInCity = new Set(cityPeers.map((p) => p.partnerId));
  const cityOpenSlots = input.openSlots.filter(
    (s) => peerUidsInCity.size === 0 || peerUidsInCity.has(s.partnerUid)
  );
  const effectivePeersCount = Math.max(1, cityPeers.length || otherPeers.length || 3);
  const openSlotsPerPeer = Number((cityOpenSlots.length / effectivePeersCount).toFixed(1));

  const nowMs = Date.now();
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  const recentCityReviewsCount = input.publishedReviews.filter((r) => {
    const matchesCity = peerIdsInCity.size === 0 || peerIdsInCity.has(r.partnerId);
    const createdMs = r.createdAt?.toMillis?.() || 0;
    return matchesCity && (createdMs === 0 || nowMs - createdMs <= fourteenDaysMs);
  }).length;

  const personalActiveReqs = (input.myRequests || []).filter((r) =>
    ["REQUESTED", "PARTNER_ACCEPTED", "AWAITING_SEEKER_APPROVAL", "PAYMENT_PENDING"].includes(
      r.status
    )
  ).length;
  const personalConfirmedBookings = (input.myBookings || []).filter((b) =>
    ["accepted", "checked_in", "CONFIRMED", "PARTNER_ACCEPTED"].includes(b.status)
  ).length;
  const personalQueueCount = personalActiveReqs + personalConfirmedBookings;

  const dayOfWeek = new Date().getDay(); // 0=Sun, 5=Fri, 6=Sat
  const weekendBoostActive = dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0;

  const peerCompletedAvg =
    cityPeers.length > 0
      ? cityPeers.reduce((acc, p) => acc + (p.completedCount || 0), 0) / cityPeers.length
      : 3;

  // Score components (0 - 100)
  let demandScore = 44;
  // Supply tightness: fewer open slots per peer means tighter supply -> higher demand score
  if (cityOpenSlots.length === 0 || openSlotsPerPeer <= 1.5) demandScore += 16;
  else if (openSlotsPerPeer <= 3.5) demandScore += 9;
  else if (openSlotsPerPeer >= 7) demandScore -= 8;

  // Recent marketplace review & completed session velocity
  demandScore += Math.min(18, Math.round(recentCityReviewsCount * 2.5 + peerCompletedAvg * 1.1));
  // Personal request/booking queue
  demandScore += Math.min(16, personalQueueCount * 5);
  // Weekend hangout surge
  if (weekendBoostActive) demandScore += 8;

  demandScore = clampNum(Math.round(demandScore), 20, 95);

  const demandLevel: DemandLevel =
    demandScore >= 68 ? "High Demand" : demandScore >= 46 ? "Active" : "Steady";
  const demandMultiplier =
    demandLevel === "High Demand" ? 1.12 : demandLevel === "Active" ? 1.03 : 0.94;

  const demandSummaryText =
    demandLevel === "High Demand"
      ? `Tight slot supply (${openSlotsPerPeer}/host) + strong ${input.city} activity gives room to raise rates safely.`
      : demandLevel === "Active"
      ? `Healthy ${input.city} demand${weekendBoostActive ? " with weekend surge" : ""} supports competitive mid-upper pricing.`
      : `Calmer ${input.city} demand window — competitive pricing helps capture steady weekly volume.`;

  // --- Rating & Trust Quality Factor ---
  const safeRating = clampNum(Number(input.ratingAvg || 5), 1, 5);
  const reviewCount = Math.max(0, Number(input.reviewCount || 0));
  const completedCount = Math.max(0, Number(input.completedCount || 0));

  let ratingMultiplier = 1.0;
  let tierLabel = "Trusted Host";
  let ratingSummaryText = "";

  if (reviewCount === 0 && completedCount === 0) {
    ratingMultiplier = 0.92;
    tierLabel = "New Host Launch";
    ratingSummaryText =
      "Starter positioning (-8% vs median) helps earn your first 3 verified Blue Light reviews quickly.";
  } else if (safeRating >= 4.75) {
    const volumeBonus = completedCount >= 10 || reviewCount >= 8 ? 0.05 : 0;
    ratingMultiplier = 1.1 + volumeBonus;
    tierLabel = volumeBonus > 0 ? "Top Blue Light Pro" : "Top Rated Host";
    ratingSummaryText = `${safeRating.toFixed(1)} Blue Lights across ${Math.max(reviewCount, completedCount)} hangout(s) justifies a +${Math.round((ratingMultiplier - 1) * 100)}% quality premium.`;
  } else if (safeRating >= 4.3) {
    ratingMultiplier = 1.03;
    tierLabel = "Strong Rating";
    ratingSummaryText = `${safeRating.toFixed(1)} rating keeps you squarely in the trusted NCR host band.`;
  } else if (safeRating >= 3.8) {
    ratingMultiplier = 0.95;
    tierLabel = "Growth Band";
    ratingSummaryText =
      "Keeping rates slightly below median boosts repeat bookings and builds 5-light reviews faster.";
  } else {
    ratingMultiplier = 0.86;
    tierLabel = "Rebuild Mode";
    ratingSummaryText =
      "Value-led pricing maximizes booking volume to raise your Blue Light average rapidly.";
  }

  // --- Strategy + Seeker Affordability Sweet Spot ---
  const strategyMult =
    input.strategy === "affordable" ? 0.88 : input.strategy === "maximize" ? 1.12 : 1.0;

  const rawSuggested1h = median1h * demandMultiplier * ratingMultiplier * strategyMult;
  const sweetSpotCap1h = Math.max(
    399,
    toFriendlyRate(Math.max(p75_1h * 1.15, median1h * 1.28), 399, 999)
  );

  let cappedForAffordability = false;
  let bounded1h = rawSuggested1h;
  if (input.strategy !== "maximize" && rawSuggested1h > sweetSpotCap1h) {
    bounded1h = sweetSpotCap1h;
    cappedForAffordability = true;
  }

  const p60 = toFriendlyRate(bounded1h, 249, input.strategy === "maximize" ? 1499 : 999);
  const p30 =
    p60 <= 360
      ? Math.min(p60, 199)
      : Math.max(199, Math.min(p60 - 90, toFriendlyRate(p60 * 0.56, 199, 699)));
  const p120 = Math.max(p60 + 140, toFriendlyRate(p60 * 1.78, p60 + 140, 2999));
  const p180 = Math.max(p120 + 150, toFriendlyRate(p60 * 2.52, p120 + 150, 4499));

  const twoHourDiscountPct = Math.max(
    5,
    Math.round((1 - p120 / (p60 * 2)) * 100)
  );
  const threeHourDiscountPct = Math.max(
    8,
    Math.round((1 - p180 / (p60 * 3)) * 100)
  );

  const affordabilityRatio = median1h > 0 ? p60 / median1h : 1;
  const affordabilityScore = clampNum(
    Math.round(108 - affordabilityRatio * 34),
    28,
    98
  );
  const affordabilityTier: AffordabilityTier =
    p60 <= Math.max(299, median1h * 0.95)
      ? "Super Affordable"
      : p60 <= sweetSpotCap1h
      ? "Sweet Spot"
      : "Premium";

  // --- Booking Elasticity & Projected Monthly Earnings ---
  const baseWeeklyDemand =
    demandLevel === "High Demand" ? 11 : demandLevel === "Active" ? 8.5 : 6;
  const ratingDemandLift =
    reviewCount === 0 && completedCount === 0
      ? 0.9
      : safeRating >= 4.75
      ? 1.15
      : safeRating >= 4.3
      ? 1.04
      : 0.88;

  const estimateWeeklyBookings = (hourlyRate: number) => {
    const ratio = median1h > 0 ? hourlyRate / median1h : 1;
    // Below-median wins more bookings up to capacity; far above median reduces conversion
    const elasticity =
      ratio <= 1
        ? 1 + Math.min(0.45, (1 - ratio) * 0.85)
        : Math.max(0.35, Math.pow(ratio, -1.28));
    // Sub-floor ₹99 attracts low-value churn & burnout cap; realistic floor optimizes sustainable bookings
    const effectiveFloorFactor = hourlyRate < 150 ? 0.95 : 1;
    return clampNum(
      Math.round(baseWeeklyDemand * ratingDemandLift * elasticity * effectiveFloorFactor),
      2,
      18
    );
  };

  const currentWeeklyBookingsEst = estimateWeeklyBookings(current1h);
  const optimizedWeeklyBookingsEst = estimateWeeklyBookings(p60);

  // Typical NCR hangout mix weight across durations (assuming progressive tiers)
  const calcBlendedNet = (rates: { p30: number; p60: number; p120: number; p180: number }) => {
    const blendedGross =
      rates.p30 * 0.15 + rates.p60 * 0.4 + rates.p120 * 0.3 + rates.p180 * 0.15;
    return blendedGross * 0.9;
  };

  const currentMonthlyNetInr = Math.round(
    calcBlendedNet(input.currentRates) * currentWeeklyBookingsEst * WEEKS_PER_MONTH
  );
  const optimizedMonthlyNetInr = Math.round(
    calcBlendedNet({ p30, p60, p120, p180 }) *
      optimizedWeeklyBookingsEst *
      WEEKS_PER_MONTH
  );

  const monthlyLiftInr = optimizedMonthlyNetInr - currentMonthlyNetInr;
  const monthlyLiftPct =
    currentMonthlyNetInr > 0
      ? Math.round((monthlyLiftInr / currentMonthlyNetInr) * 100)
      : 0;

  // --- Human-Readable Strategy Rationale ---
  const reasons: string[] = [
    `${input.city} peers charge ₹${p25_1h}–₹${p75_1h}/hr (median ₹${median1h}/hr across ${Math.max(cityPeers.length, 1)} local host${cityPeers.length === 1 ? "" : "s"}).`,
    demandSummaryText,
    ratingSummaryText,
    cappedForAffordability
      ? `Capped at ₹${p60}/hr to stay inside Seekers' affordability sweet spot, pairing a ${twoHourDiscountPct}% 2-hr bundle discount to drive longer sessions.`
      : `2-hour (₹${p120}, ${twoHourDiscountPct}% off) and 3-hour (₹${p180}, ${threeHourDiscountPct}% off) bundles reward Seekers who book longer hangouts.`,
  ];

  return {
    recommended: { p30, p60, p120, p180 },
    market: {
      peerCount: cityPeers.length || otherPeers.length,
      directMatchCount: directPeers.length,
      min1h,
      p25_1h,
      median1h,
      p75_1h,
      max1h,
      positionLabel,
      positionDeltaPct,
    },
    demand: {
      level: demandLevel,
      score: demandScore,
      multiplier: demandMultiplier,
      openSlotsCount: cityOpenSlots.length,
      openSlotsPerPeer,
      recentCityReviewsCount,
      personalQueueCount,
      weekendBoostActive,
      summaryText: demandSummaryText,
    },
    ratingFactor: {
      ratingAvg: safeRating,
      reviewCount,
      completedCount,
      multiplier: ratingMultiplier,
      tierLabel,
      summaryText: ratingSummaryText,
    },
    affordability: {
      tier: affordabilityTier,
      score: affordabilityScore,
      sweetSpotCap1h,
      cappedForAffordability,
      twoHourDiscountPct,
      threeHourDiscountPct,
    },
    projection: {
      currentWeeklyBookingsEst,
      optimizedWeeklyBookingsEst,
      currentMonthlyNetInr,
      optimizedMonthlyNetInr,
      monthlyLiftInr,
      monthlyLiftPct,
    },
    reasons,
  };
}
