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

const VIBE_PHRASE_MAP: Record<string, string> = {
  // Tier 1
  "Late arrival": "they arrived later than planned",
  "Felt rushed": "the session felt a bit rushed",
  "Awkward energy": "the energy felt awkward at times",
  "Spot mismatch": "the meetup spot didn't match what we expected",
  "Poor communication": "updates could have been clearer beforehand",
  "Last-min changes": "there were last-minute changes to the plan",
  "Awkward vibe": "the vibe didn't really click",
  "Tough coordination": "coordinating before meeting was tricky",
  // Tier 2
  "Slightly late": "started a little later than scheduled",
  "Quiet energy": "the conversation stayed pretty quiet",
  "Short session": "it felt a bit shorter than expected",
  "Spot was crowded": "the spot was a bit too crowded",
  "Shorter than planned": "we wrapped up sooner than planned",
  "Spot hiccup": "there was a small hiccup finding the spot",
  // Tier 3
  "Friendly company": "super friendly company",
  "Right on time": "right on time",
  "Chill conversation": "easy, chill conversation",
  "Smooth meetup": "a really smooth meetup",
  "Respectful & polite": "respectful and polite throughout",
  "Easygoing vibe": "an easygoing vibe from the start",
  // Tier 4
  "Great energy": "great energy throughout",
  "Warm & respectful": "warm and respectful company",
  "Zero awkwardness": "zero awkwardness from minute one",
  "Time flew by": "time literally flew by",
  "Would hang out again": "would happily hang out again",
  "Fun company": "genuinely fun company",
  "Great conversation": "great conversation the whole time",
  "Super respectful": "super respectful and easy to host",
  "Effortless energy": "effortless energy the entire time",
  "Happy to host again": "would happily host again",
  // Tier 5
  "Impressive vibe": "an unforgettable, impressive vibe",
  "Instant comfort": "instant comfort right from hello",
  "Never checked the clock": "neither of us checked the clock once",
  "10/10 company": "easily 10/10 company",
  "Pure good energy": "pure good energy start to finish",
  "Impressive energy": "impressive energy from start to finish",
  "Top-tier Seeker": "an awesome, thoughtful guest to hang out with",
  "Zero clock-watching": "zero clock-watching — just genuine vibes",
  "Warm & thoughtful": "warm, thoughtful, and super engaging",
  "10/10 hangout": "easily a 10/10 hangout",
};

function joinNatural(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

export function buildStoryExamples(input: {
  level: 1 | 2 | 3 | 4 | 5;
  selectedVibes: string[];
  peerName: string;
  experienceTitle?: string;
  role: "seeker" | "partner";
  variant?: number;
}): string[] {
  const firstName = (input.peerName || "").trim().split(/\s+/)[0] || (input.role === "partner" ? "them" : "my partner");
  const activity = (input.experienceTitle || "").trim() || "this hangout";
  const actLower = activity.length <= 36 ? activity : "our hangout";
  const vibes = input.selectedVibes.slice(0, 3);
  const vibePhrases = vibes.map((v) => VIBE_PHRASE_MAP[v] || v.toLowerCase());
  const vibeSummary = joinNatural(vibePhrases);
  const shortTags = joinNatural(vibes.map((v) => v.toLowerCase()));
  const v = Math.abs(input.variant || 0) % 2;

  if (vibes.length > 0) {
    if (input.level === 1) {
      return [
        v === 0
          ? `Honestly expected more from ${actLower} with ${firstName} — ${vibeSummary}.`
          : `Sharing honestly about ${actLower}: ${vibeSummary}. Hope it's smoother next time.`,
        `Not the best experience today (${shortTags}). Clearer coordination would have helped.`,
        input.role === "partner"
          ? `Hosting ${firstName} for ${actLower} was tough today because ${vibeSummary}.`
          : `My ${actLower} with ${firstName} didn't click — ${vibeSummary}.`,
      ];
    }
    if (input.level === 2) {
      return [
        v === 0
          ? `Okayish ${actLower} with ${firstName}, though ${vibeSummary}.`
          : `Had a few bumps during ${actLower} — ${vibeSummary}.`,
        `A mixed experience overall (${shortTags}). A slightly better plan next time would make a big difference.`,
        input.role === "partner"
          ? `${firstName} was fine to host for ${actLower}, just felt ${vibeSummary}.`
          : `Met ${firstName} for ${actLower} — polite enough, just that ${vibeSummary}.`,
      ];
    }
    if (input.level === 3) {
      return [
        v === 0
          ? `Nice, relaxed ${actLower} with ${firstName} — ${vibeSummary}.`
          : `Good meetup with ${firstName} for ${actLower}! Loved the ${shortTags}.`,
        `Smooth and comfortable hangout overall. Definitely appreciated the ${shortTags}.`,
        input.role === "partner"
          ? `Enjoyed hosting ${firstName} for ${actLower} — ${vibeSummary}.`
          : `Had a pleasant ${actLower} with ${firstName}. ${vibeSummary[0].toUpperCase() + vibeSummary.slice(1)}!`,
      ];
    }
    if (input.level === 4) {
      return [
        v === 0
          ? `Really loved ${actLower} with ${firstName}! ${vibeSummary[0].toUpperCase() + vibeSummary.slice(1)}.`
          : `Such a bright hangout with ${firstName} — ${vibeSummary}.`,
        input.role === "partner"
          ? `Hosting ${firstName} for ${actLower} was a breeze! ${shortTags[0].toUpperCase() + shortTags.slice(1)} made it super fun.`
          : `Great time at ${actLower} with ${firstName}. ${shortTags[0].toUpperCase() + shortTags.slice(1)} made it really easy to enjoy.`,
        `Definitely recommend ${firstName} — ${vibeSummary}.`,
      ];
    }
    return [
      v === 0
        ? `10/10 ${actLower} with ${firstName}! ${vibeSummary[0].toUpperCase() + vibeSummary.slice(1)} — hands down one of my best hangouts.`
        : `Full 5/5 Blue Light hangout with ${firstName}! Loved the ${shortTags}.`,
      input.role === "partner"
        ? `Absolutely loved hosting ${firstName} for ${actLower} — ${vibeSummary}. Come back anytime!`
        : `Best ${actLower} I've had in ages! ${firstName} brought ${vibeSummary}.`,
      `${firstName} nailed it — ${vibeSummary}. Would book again in a heartbeat!`,
    ];
  }

  // Fallback customized by level + activity + peer name when no Quick Vibe tag is picked yet
  const byLevel: Record<1 | 2 | 3 | 4 | 5, string[]> = {
    1: [
      `Honestly, ${actLower} with ${firstName} didn't go as planned. Better timing and clarity would help.`,
      `Not the experience I hoped for during ${actLower} today.`,
      `Sharing quick feedback so future ${actLower} sessions run much smoother.`,
    ],
    2: [
      `${actLower} with ${firstName} was okay, though it felt a bit flat in parts.`,
      `A decent start, with room to make the meetup flow better next time.`,
      `Met ${firstName} for ${actLower} — polite hangout, just could have been smoother.`,
    ],
    3: [
      `Good, easygoing ${actLower} with ${firstName}. Smooth meetup and friendly company!`,
      `Had a chill time at ${actLower} with ${firstName}. Everything went right on plan.`,
      input.role === "partner"
        ? `Pleasant experience hosting ${firstName} for ${actLower} — smooth and respectful.`
        : `Simple, relaxed hangout with ${firstName}. Would recommend for a casual ${actLower}.`,
    ],
    4: [
      `Really enjoyed ${actLower} with ${firstName}! Great energy and super easy to talk to.`,
      `Zero awkwardness and great conversation — ${actLower} with ${firstName} flew by.`,
      input.role === "partner"
        ? `Loved hosting ${firstName} for ${actLower}. Fun company and really respectful vibe!`
        : `Bright, fun ${actLower} with ${firstName}. Would happily hang out again!`,
    ],
    5: [
      `10/10 ${actLower} with ${firstName}! Instant comfort, zero awkwardness, and great energy throughout.`,
      `Easily one of the best hangouts — ${firstName} made ${actLower} feel effortless from minute one.`,
      input.role === "partner"
        ? `Hosting ${firstName} for ${actLower} was an absolute joy! 5/5 Blue Light vibes all the way.`
        : `Pure good vibes with ${firstName}! Already looking forward to the next ${actLower}.`,
    ],
  };

  const base = byLevel[input.level];
  if (v === 1) return [base[1], base[2], base[0]];
  return base;
}

