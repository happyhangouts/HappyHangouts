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
    matchingActs: ["running", "rackets", "hike", "games_cafe", "photowalk", "founder_jam"],
    keywords: [],
    description: "Shared activities in public places across Gurugram and Delhi",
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
    matchingActs: ["photowalk", "games_cafe"],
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

const CURATED_REVIEWS_BY_COMPANION: Record<string, CompanionReviewItem[]> = {};

export function getCuratedPartnerReviews(_companionId: string): CompanionReviewItem[] {
  return CURATED_REVIEWS_BY_COMPANION[_companionId] || [];
}


