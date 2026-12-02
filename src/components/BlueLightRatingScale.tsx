import React from "react";

export interface BlueLightTier {
  level: 1 | 2 | 3 | 4 | 5;
  title: string;
  subtitle: string;
  emoji: string;
  meterText: string;
  prompt: string;
  placeholder: string;
  badgeClass: string;
  glowClass: string;
  seekerVibes: string[];
  partnerVibes: string[];
}

export const BLUE_LIGHT_TIERS: Record<1 | 2 | 3 | 4 | 5, BlueLightTier> = {
  1: {
    level: 1,
    title: "Bad",
    subtitle: "Dim Spark",
    emoji: "🌑",
    meterText: "1 / 5 Blue Lights · Bad",
    prompt: "Ouch — that spark never lit up. Tell us honestly what fell short.",
    placeholder:
      "What made this hangout rough? Late arrival, awkward vibe, or plan mismatch...",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
    glowClass: "from-slate-400 to-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.35)]",
    seekerVibes: [
      "Late arrival",
      "Felt rushed",
      "Awkward energy",
      "Spot mismatch",
      "Poor communication",
    ],
    partnerVibes: [
      "Late arrival",
      "Last-min changes",
      "Awkward vibe",
      "Spot mismatch",
      "Tough coordination",
    ],
  },
  2: {
    level: 2,
    title: "Low Glow",
    subtitle: "Flickering Beam",
    emoji: "🌘",
    meterText: "2 / 5 Blue Lights · Below Par",
    prompt: "A faint glow — had a few bumps along the way. What would help?",
    placeholder:
      "Share a quick note on what felt flat or needed smoother timing...",
    badgeClass: "bg-amber-50 text-amber-900 border-amber-200",
    glowClass: "from-[#60A5FA] to-amber-500 shadow-[0_0_16px_rgba(245,158,11,0.3)]",
    seekerVibes: [
      "Slightly late",
      "Quiet energy",
      "Short session",
      "Spot was crowded",
    ],
    partnerVibes: [
      "Slightly late",
      "Quiet energy",
      "Shorter than planned",
      "Spot hiccup",
    ],
  },
  3: {
    level: 3,
    title: "Good",
    subtitle: "Steady Blue",
    emoji: "🔵",
    meterText: "3 / 5 Blue Lights · Good Vibe",
    prompt: "Steady blue beam! Easygoing company and a smooth meetup.",
    placeholder:
      "Chill meetup? Drop a quick highlight or fun moment from the hangout...",
    badgeClass: "bg-sky-50 text-[#0A2EB8] border-sky-200",
    glowClass: "from-[#7DD3FC] to-[#0A2EB8] shadow-[0_0_18px_rgba(61,170,252,0.45)]",
    seekerVibes: [
      "Friendly company",
      "Right on time",
      "Chill conversation",
      "Smooth meetup",
    ],
    partnerVibes: [
      "Respectful & polite",
      "Right on time",
      "Easygoing vibe",
      "Smooth meetup",
    ],
  },
  4: {
    level: 4,
    title: "Great",
    subtitle: "Bright Beacon",
    emoji: "💠",
    meterText: "4 / 5 Blue Lights · Bright Energy",
    prompt: "Glowing bright! What made this hangout click so well?",
    placeholder:
      "Tell everyone about the laughs, energy, or effortless conversation...",
    badgeClass: "bg-[#EBF4FF] text-[#011C92] border-[#3DAAFC]/50",
    glowClass: "from-[#3DAAFC] via-[#0A2EB8] to-[#011C92] shadow-[0_0_22px_rgba(10,46,184,0.55)]",
    seekerVibes: [
      "Great energy",
      "Warm & respectful",
      "Zero awkwardness",
      "Time flew by",
      "Would hang out again",
    ],
    partnerVibes: [
      "Fun company",
      "Great conversation",
      "Super respectful",
      "Effortless energy",
      "Happy to host again",
    ],
  },
  5: {
    level: 5,
    title: "Impressive!",
    subtitle: "Full Blue Light",
    emoji: "⚡",
    meterText: "5 / 5 Blue Lights · Impressive!",
    prompt: "Full 5/5 Blue Light! Drop the highlight that made it unforgettable.",
    placeholder:
      "Pure Blue Light magic! What made this hangout 10/10 impressive?",
    badgeClass: "bg-[#011C92] text-[#7DD3FC] border-[#3DAAFC]",
    glowClass: "from-[#93C5FD] via-[#3DAAFC] to-[#0A2EB8] shadow-[0_0_28px_rgba(61,170,252,0.8)]",
    seekerVibes: [
      "Impressive vibe",
      "Instant comfort",
      "Never checked the clock",
      "10/10 company",
      "Pure good energy",
    ],
    partnerVibes: [
      "Impressive energy",
      "Top-tier Seeker",
      "Zero clock-watching",
      "Warm & thoughtful",
      "10/10 hangout",
    ],
  },
};

export function getBlueLightTier(value: number): BlueLightTier {
  const clamped = Math.max(1, Math.min(5, Math.round(value || 5))) as 1 | 2 | 3 | 4 | 5;
  return BLUE_LIGHT_TIERS[clamped];
}

export function BlueLightOrbs({
  rating,
  size = "sm",
  showLabel = false,
}: {
  rating: number;
  size?: "xs" | "sm";
  showLabel?: boolean;
}) {
  const rounded = Math.max(1, Math.min(5, Math.round(rating || 5)));
  const tier = getBlueLightTier(rounded);
  const orbDims = size === "xs" ? "w-2.5 h-2.5" : "w-3.5 h-3.5";

  return (
    <span className="inline-flex items-center gap-1.5 tabular-nums">
      <span className="inline-flex items-center gap-1" aria-label={`${rounded} of 5 Blue Lights`}>
        {[1, 2, 3, 4, 5].map((n) => {
          const lit = n <= rounded;
          return (
            <span
              key={n}
              className={`inline-block rounded-full transition-all ${orbDims} ${
                lit
                  ? "bg-gradient-to-br from-[#7DD3FC] via-[#3DAAFC] to-[#0A2EB8] shadow-[0_0_8px_rgba(61,170,252,0.75)] ring-1 ring-white/80"
                  : "bg-slate-200 border border-slate-300"
              }`}
            />
          );
        })}
      </span>
      {showLabel && (
        <span className="text-[11px] font-bold text-[#0A2EB8]">
          {rounded}/5 · {tier.title}
        </span>
      )}
    </span>
  );
}
