import { CategoryRateTier, PartnerProfileRecord } from "./partners";
import type { CompanionProfile, FoundingActivityId } from "../App";

export interface PopularCategoryItem {
  id: string;
  label: string;
  shortLabel: string;
  emoji: string;
  matchingActs: FoundingActivityId[];
  keywords: string[];
  description: string;
}

export const POPULAR_HANGOUT_CATEGORIES: PopularCategoryItem[] = [
  {
    id: "all",
    label: "All Experiences",
    shortLabel: "All",
    emoji: "✨",
    matchingActs: ["running", "rackets", "hike", "games_cafe", "photowalk", "events_plusone", "founder_jam"],
    keywords: [],
    description: "Every verified experience & partner across NCR",
  },
  {
    id: "events",
    label: "Weddings, Galas & Event Plus-One",
    shortLabel: "Galas & Plus-One",
    emoji: "🎊",
    matchingActs: ["events_plusone"],
    keywords: ["wedding", "shaadi", "sangeet", "reception", "gala", "event", "plus-one", "soirée", "concert"],
    description: "Polished plus-one hosts for shaadis, receptions, art galas & concerts",
  },
  {
    id: "business",
    label: "Venture Jam & Idea Brainstorming",
    shortLabel: "Venture & Ideas",
    emoji: "💡",
    matchingActs: ["founder_jam"],
    keywords: ["startup", "venture", "idea", "pitch", "founder", "brainstorm", "product", "soundboard", "cyberhub"],
    description: "Coffee whiteboarding, pitch critiques & founder strategy soundboards",
  },
  {
    id: "coffee",
    label: "Coffee & conversations",
    shortLabel: "Coffee & Chats",
    emoji: "☕",
    matchingActs: ["games_cafe", "founder_jam"],
    keywords: ["coffee", "cafe", "café", "chai", "latte", "conversation", "banter"],
    description: "Unplug over pour-overs, chai & thoughtful conversations",
  },
  {
    id: "sports",
    label: "Sports & fitness",
    shortLabel: "Sports & Fitness",
    emoji: "🏸",
    matchingActs: ["running", "rackets"],
    keywords: ["badminton", "pickleball", "running", "run", "5k", "court", "track", "jog"],
    description: "5K runs, floodlit pickleball & badminton doubles",
  },
  {
    id: "travel",
    label: "Travel & exploration",
    shortLabel: "Exploration",
    emoji: "🧭",
    matchingActs: ["hike", "photowalk"],
    keywords: ["trail", "heritage", "hike", "ridge", "nursery", "lodhi", "forest"],
    description: "City heritage trails, forest paths & sunrise viewpoints",
  },
  {
    id: "music",
    label: "Music & entertainment",
    shortLabel: "Music & Culture",
    emoji: "🎵",
    matchingActs: ["events_plusone", "photowalk", "games_cafe"],
    keywords: ["music", "jam", "acoustic", "art", "district", "mural", "concert", "comedy"],
    description: "Acoustic concerts, comedy nights, art openings & cultural evenings",
  },
  {
    id: "food",
    label: "Food experiences",
    shortLabel: "Food Spots",
    emoji: "🍽️",
    matchingActs: ["games_cafe"],
    keywords: ["cafe", "café", "chai", "khan", "32nd", "courtyard", "food", "brunch"],
    description: "Courtyard brunch spots, Khan Market walks & chai stops",
  },
  {
    id: "gaming",
    label: "Gaming",
    shortLabel: "Gaming",
    emoji: "♟️",
    matchingActs: ["games_cafe"],
    keywords: ["chess", "board", "catan", "splendor", "strategy", "game"],
    description: "Over-the-board chess, Catan & tabletop strategy",
  },
  {
    id: "art",
    label: "Art & photography",
    shortLabel: "Art & Photos",
    emoji: "📸",
    matchingActs: ["photowalk"],
    keywords: ["photo", "camera", "35mm", "mural", "art", "architecture", "framing"],
    description: "Golden-hour street framing & Lodhi Art District walks",
  },
  {
    id: "walks",
    label: "Walks & outdoor activities",
    shortLabel: "Walks & Outdoors",
    emoji: "🥾",
    matchingActs: ["hike", "running", "photowalk"],
    keywords: ["walk", "hike", "outdoor", "park", "garden", "aravalli", "sanjay"],
    description: "Morning park loops, Aravalli climbs & botanical walks",
  },
];

export type SeekerTimeSlotFilter =
  | "all"
  | "weekday_mornings"
  | "weekday_evenings"
  | "saturday_morning"
  | "saturday_evening"
  | "sunday_morning";

export interface SeekerTimeSlotOption {
  id: SeekerTimeSlotFilter;
  label: string;
  shortLabel: string;
  defaultStartHour: string;
  defaultStartTime24: string;
  defaultDayLabel: string;
}

export const SEEKER_TIME_SLOTS: SeekerTimeSlotOption[] = [
  {
    id: "all",
    label: "Any time slot",
    shortLabel: "Any slot",
    defaultStartHour: "5:00 PM",
    defaultStartTime24: "17:00",
    defaultDayLabel: "Tomorrow (Weekday)",
  },
  {
    id: "weekday_mornings",
    label: "Weekday mornings (6:30–9:00 AM)",
    shortLabel: "Weekday AM",
    defaultStartHour: "7:30 AM",
    defaultStartTime24: "07:30",
    defaultDayLabel: "Tomorrow (Weekday)",
  },
  {
    id: "weekday_evenings",
    label: "Weekday evenings (5:00–8:30 PM)",
    shortLabel: "Weekday PM",
    defaultStartHour: "6:30 PM",
    defaultStartTime24: "18:30",
    defaultDayLabel: "Tomorrow (Weekday)",
  },
  {
    id: "saturday_morning",
    label: "Saturday morning (6:30–10:30 AM)",
    shortLabel: "Sat Morning",
    defaultStartHour: "6:30 AM",
    defaultStartTime24: "06:30",
    defaultDayLabel: "This Saturday",
  },
  {
    id: "saturday_evening",
    label: "Saturday evening (5:00–8:30 PM)",
    shortLabel: "Sat Evening",
    defaultStartHour: "5:00 PM",
    defaultStartTime24: "17:00",
    defaultDayLabel: "This Saturday",
  },
  {
    id: "sunday_morning",
    label: "Sunday morning (6:30–10:30 AM)",
    shortLabel: "Sun Morning",
    defaultStartHour: "7:30 AM",
    defaultStartTime24: "07:30",
    defaultDayLabel: "This Sunday",
  },
];

export const NCR_HUBS_BY_CITY: Record<"Gurugram" | "Delhi", string[]> = {
  Gurugram: [
    "Sector 29 Courts",
    "Tau Devi Lal Park",
    "Aravalli Ridge Trail",
    "32nd Avenue Cafés",
    "DLF CyberHub",
  ],
  Delhi: [
    "Lodhi Garden Track",
    "Siri Fort Complex",
    "Sanjay Van Trail",
    "Khan Market Cafés",
    "Sunder Nursery Park",
  ],
};

export function getHubsForCity(city: "all" | "Gurugram" | "Delhi"): string[] {
  if (city === "Gurugram") return NCR_HUBS_BY_CITY.Gurugram;
  if (city === "Delhi") return NCR_HUBS_BY_CITY.Delhi;
  return [...NCR_HUBS_BY_CITY.Gurugram, ...NCR_HUBS_BY_CITY.Delhi];
}

export function inferSlotKeysFromTime(timeStr: string, dayOfWeek?: string): SeekerTimeSlotFilter[] {
  const hour = Number((timeStr || "18:00").split(":")[0]);
  const day = (dayOfWeek || "").toLowerCase();
  const isMorning = !Number.isNaN(hour) && hour < 13;
  if (day.includes("sat")) {
    return [isMorning ? "saturday_morning" : "saturday_evening"];
  }
  if (day.includes("sun")) {
    return [isMorning ? "sunday_morning" : "saturday_evening"];
  }
  return [isMorning ? "weekday_mornings" : "weekday_evenings"];
}

export type UnifiedPartnerCardItem =
  | {
      kind: "live";
      key: string;
      name: string;
      experienceTitle: string;
      subtitle: string;
      city: "Gurugram" | "Delhi";
      hub: string;
      hubs: string[];
      slotKey?: SeekerTimeSlotFilter;
      matchingSlotKeys?: SeekerTimeSlotFilter[];
      slotLabel: string;
      rating: number;
      reviewCount: number;
      completedCount: number;
      bio: string;
      goals: string;
      skills: string[];
      openSlots: number;
      priceInr: number;
      rates: CategoryRateTier;
      hasVaryingRates?: boolean;
      interestRateTags?: { categoryId: string; label: string; hourlyInr: number }[];
      experiencePhotoUrl?: string;
      womenOnlyEligible: boolean;
      act?: FoundingActivityId;
      partnerRecord: PartnerProfileRecord;
    }
  | {
      kind: "curated";
      key: string;
      name: string;
      experienceTitle: string;
      subtitle: string;
      city: "Gurugram" | "Delhi";
      hub: string;
      hubs: string[];
      slotKey: SeekerTimeSlotFilter;
      matchingSlotKeys?: SeekerTimeSlotFilter[];
      slotLabel: string;
      rating: number;
      reviewCount: number;
      completedCount: number;
      bio: string;
      goals: string;
      skills: string[];
      openSlots: number;
      priceInr: number;
      rates: CategoryRateTier;
      hasVaryingRates?: boolean;
      interestRateTags?: { categoryId: string; label: string; hourlyInr: number }[];
      experiencePhotoUrl: string;
      womenOnlyEligible: boolean;
      act: FoundingActivityId;
      companion: CompanionProfile;
    };

export function getDiscoveryCoreCategories(discoveryCategoryId: string): FoundingActivityId[] {
  if (!discoveryCategoryId || discoveryCategoryId === "all") return [];
  const cat = POPULAR_HANGOUT_CATEGORIES.find((c) => c.id === discoveryCategoryId);
  return cat ? cat.matchingActs : [];
}

export function doesPartnerMatchDiscoveryCategory(
  item: UnifiedPartnerCardItem,
  categoryId: string
): boolean {
  if (!categoryId || categoryId === "all") return true;
  const cat = POPULAR_HANGOUT_CATEGORIES.find((c) => c.id === categoryId);
  if (!cat) return true;

  const haystack = `${item.experienceTitle} ${item.subtitle} ${item.hub} ${item.goals} ${item.bio} ${item.skills.join(" ")}`.toLowerCase();
  if (cat.keywords.some((kw) => haystack.includes(kw))) return true;
  if (item.act && cat.matchingActs.includes(item.act)) return true;
  return false;
}

export function doesPartnerMatchHub(
  item: Pick<UnifiedPartnerCardItem, "hub" | "hubs" | "city">,
  hubFilter: string
): boolean {
  if (!hubFilter || hubFilter === "all") return true;
  const needle = hubFilter.toLowerCase().split(" ")[0];
  const pool = [item.hub, ...(item.hubs || []), item.city].join(" ").toLowerCase();
  return pool.includes(hubFilter.toLowerCase()) || pool.includes(needle);
}

export function doesPartnerMatchTimeSlot(
  item: Pick<UnifiedPartnerCardItem, "slotKey" | "matchingSlotKeys" | "kind" | "openSlots">,
  slotFilter: SeekerTimeSlotFilter
): boolean {
  if (!slotFilter || slotFilter === "all") return true;
  if (item.matchingSlotKeys && item.matchingSlotKeys.length > 0) {
    return item.matchingSlotKeys.includes(slotFilter);
  }
  if (item.slotKey) return item.slotKey === slotFilter;
  // Live partner without explicit open slots supports flexible Seeker time selection
  return item.kind === "live" && item.openSlots === 0;
}

export interface CompanionReviewItem {
  reviewId: string;
  seekerName: string;
  rating: number;
  dateLabel: string;
  comment: string;
}

const CURATED_REVIEWS_BY_COMPANION: Record<string, CompanionReviewItem[]> = {
  "p-7": [
    {
      reviewId: "cr-p7-1",
      seekerName: "Siddharth K.",
      rating: 4.9,
      dateLabel: "Last week · Tau Devi Lal Park",
      comment: "Right on dot at 6:30 AM. Kept an effortless 6:10/km pace so we actually talked through the whole 5K.",
    },
    {
      reviewId: "cr-p7-2",
      seekerName: "Nikhil B.",
      rating: 4.8,
      dateLabel: "2 weeks ago · Sector 52 Track",
      comment: "Great warm-up drills and zero awkwardness. Happy Key verification worked cleanly at the main gate.",
    },
  ],
  "p-falguni": [
    {
      reviewId: "cr-pfal-1",
      seekerName: "Ankita R.",
      rating: 5.0,
      dateLabel: "4 days ago · Lodhi Garden",
      comment: "Warm, punctual, and deeply respectful of pace. Loved the post-jog chai by the heritage tomb!",
    },
    {
      reviewId: "cr-pfal-2",
      seekerName: "Tanvi S.",
      rating: 4.8,
      dateLabel: "2 weeks ago · Lodhi Track",
      comment: "Booked a women-only morning jog and felt completely safe and energized before my workday.",
    },
  ],
  "p-ujjwal": [
    {
      reviewId: "cr-puj-1",
      seekerName: "Pranav G.",
      rating: 4.9,
      dateLabel: "5 days ago · Sector 29 Courts",
      comment: "Top-notch rally rhythm! Adjusted court intensity to match my intermediate level immediately.",
    },
    {
      reviewId: "cr-puj-2",
      seekerName: "Shreya M.",
      rating: 4.9,
      dateLabel: "3 weeks ago · DLF Phase 4",
      comment: "Arrived 10 mins early with extra shuttles ready. Easily one of the cleanest sports sessions I've booked.",
    },
  ],
  "p-1": [
    {
      reviewId: "cr-p1-1",
      seekerName: "Vikramaditya P.",
      rating: 5.0,
      dateLabel: "3 days ago · Siri Fort",
      comment: "Super patient teaching pickleball scoring & dink rallies after work. Worth every rupee.",
    },
    {
      reviewId: "cr-p1-2",
      seekerName: "Rhea D.",
      rating: 4.8,
      dateLabel: "2 weeks ago · South Delhi Courts",
      comment: "Clear communication on venue gate and fast confirmation once I set the evening slot.",
    },
  ],
  "p-3": [
    {
      reviewId: "cr-p3-1",
      seekerName: "Harshvardhan T.",
      rating: 4.9,
      dateLabel: "Last Saturday · Aravalli Ridge",
      comment: "Knows every quiet sunrise viewpoint on the ridge trail. Hot masala chai stop at the top was a highlight.",
    },
    {
      reviewId: "cr-p3-2",
      seekerName: "Megha V.",
      rating: 4.9,
      dateLabel: "Last month · Gurugram Ridge",
      comment: "Safe trail pacing and thoughtful check-ins throughout the 90-minute walk.",
    },
  ],
  "p-sonika": [
    {
      reviewId: "cr-pson-1",
      seekerName: "Kavya N.",
      rating: 5.0,
      dateLabel: "Last Saturday · Sanjay Van",
      comment: "Refreshingly screen-free forest walk. Sonika made the Saturday morning feel effortless.",
    },
    {
      reviewId: "cr-pson-2",
      seekerName: "Divya A.",
      rating: 4.8,
      dateLabel: "3 weeks ago · Mangar Bani",
      comment: "Respectful, upbeat, and completely reliable on timing and public meetup spot.",
    },
  ],
  "p-5": [
    {
      reviewId: "cr-p5-1",
      seekerName: "Karan J.",
      rating: 4.8,
      dateLabel: "Last weekend · 32nd Avenue",
      comment: "Brought Catan and Splendor in top condition and taught the rules clearly over courtyard coffee.",
    },
    {
      reviewId: "cr-p5-2",
      seekerName: "Pallavi C.",
      rating: 4.8,
      dateLabel: "2 weeks ago · 32nd Avenue",
      comment: "Easy conversation, fun competitive games, zero awkward silence.",
    },
  ],
  "p-2": [
    {
      reviewId: "cr-p2-1",
      seekerName: "Arjun S.",
      rating: 4.9,
      dateLabel: "Last Saturday · Khan Market",
      comment: "Played three rapid games and reviewed key blunders calmly over iced lattes. Great chess partner!",
    },
    {
      reviewId: "cr-p2-2",
      seekerName: "Ishita L.",
      rating: 4.9,
      dateLabel: "3 weeks ago · CyberHub Café",
      comment: "Very welcoming for casual players and punctual right at the café table I picked.",
    },
  ],
  "p-jyoti": [
    {
      reviewId: "cr-pjy-1",
      seekerName: "Raghav M.",
      rating: 5.0,
      dateLabel: "Last Sunday · Sunder Nursery",
      comment: "Picked up framing tips for my phone camera in 20 minutes flat. Golden hour arches looked unreal.",
    },
    {
      reviewId: "cr-pjy-2",
      seekerName: "Sana H.",
      rating: 5.0,
      dateLabel: "2 weeks ago · Humayun Trail",
      comment: "Calm, creative eye and super considerate of meetup timing & public routes.",
    },
  ],
  "p-11": [
    {
      reviewId: "cr-p11-1",
      seekerName: "Devansh P.",
      rating: 4.8,
      dateLabel: "Last Sunday · Lodhi Art District",
      comment: "Guided us through hidden mural alleys at 7:30 AM before the crowds arrived. Awesome Sunday reset.",
    },
    {
      reviewId: "cr-p11-2",
      seekerName: "Nandini K.",
      rating: 4.8,
      dateLabel: "3 weeks ago · Mehrauli",
      comment: "Super encouraging even if you only shoot on a smartphone. Loved the coffee wrap-up.",
    },
  ],
  "p-gala-1": [
    {
      reviewId: "cr-pg1-1",
      seekerName: "Ishaan T.",
      rating: 5.0,
      dateLabel: "Last Saturday · Chattarpur Farmhouse",
      comment: "Arrived sharp on time in crisp ethnic wear, mingled effortlessly at the family dinner table, and made the sangeet evening genuinely fun.",
    },
    {
      reviewId: "cr-pg1-2",
      seekerName: "Mehek K.",
      rating: 4.9,
      dateLabel: "2 weeks ago · South Delhi",
      comment: "Booked as a wedding reception plus-one after moving to Delhi — respectful, great banter, zero awkwardness.",
    },
  ],
  "p-gala-2": [
    {
      reviewId: "cr-pg2-1",
      seekerName: "Yash R.",
      rating: 4.9,
      dateLabel: "Last weekend · CyberHub Arena",
      comment: "Finally didn't have to skip a live indie concert just because friends backed out last minute. Amazing concert energy!",
    },
  ],
  "p-founder-1": [
    {
      reviewId: "cr-pf1-1",
      seekerName: "Kunal M.",
      rating: 5.0,
      dateLabel: "4 days ago · DLF CyberHub",
      comment: "Whiteboarded my SaaS pricing & first-10-customer wedge over cold brew. Walked out with crisp next steps I hadn't spotted solo.",
    },
    {
      reviewId: "cr-pf1-2",
      seekerName: "Rhea B.",
      rating: 4.9,
      dateLabel: "2 weeks ago · 32nd Avenue",
      comment: "Best non-investor pitch practice session. Honest product critique and zero jargon.",
    },
  ],
  "p-founder-2": [
    {
      reviewId: "cr-pf2-1",
      seekerName: "Aman G.",
      rating: 4.9,
      dateLabel: "Last week · Khan Market",
      comment: "Helped me cut my creator-tech MVP scope in half and ship within 7 days. Super grounded strategist.",
    },
  ],
};

export function getCuratedPartnerReviews(companionId: string): CompanionReviewItem[] {
  return (
    CURATED_REVIEWS_BY_COMPANION[companionId] || [
      {
        reviewId: `cr-${companionId}-default`,
        seekerName: "Verified NCR Seeker",
        rating: 4.9,
        dateLabel: "Recent hangout",
        comment: "Punctual at the chosen public spot, smooth Blue Light code exchange, and great hangout energy.",
      },
    ]
  );
}


