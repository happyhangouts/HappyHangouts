import { PartnerProfileRecord } from "./partners";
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
    matchingActs: ["running", "rackets", "hike", "games_cafe", "photowalk"],
    keywords: [],
    description: "Every verified experience & partner across NCR",
  },
  {
    id: "coffee",
    label: "Coffee & conversations",
    shortLabel: "Coffee & Chats",
    emoji: "☕",
    matchingActs: ["games_cafe"],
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
    keywords: ["music", "jam", "acoustic", "art", "district", "mural"],
    description: "Acoustic garden sessions, art districts & cultural evenings",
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
    id: "business",
    label: "Business & startup discussions",
    shortLabel: "Startups",
    emoji: "💼",
    matchingActs: ["games_cafe", "running"],
    keywords: ["cyberhub", "startup", "founder", "business", "coffee", "5k"],
    description: "Founder coffee walks & CyberHub coffee roundtables",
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

export type UnifiedPartnerCardItem =
  | {
      kind: "live";
      key: string;
      name: string;
      experienceTitle: string;
      subtitle: string;
      city: "Gurugram" | "Delhi";
      hub: string;
      slotLabel: string;
      rating: number;
      completedCount: number;
      bio: string;
      goals: string;
      skills: string[];
      openSlots: number;
      priceInr: number;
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
      slotLabel: string;
      rating: number;
      completedCount: number;
      bio: string;
      goals: string;
      skills: string[];
      openSlots: number;
      priceInr: number;
      experiencePhotoUrl: string;
      womenOnlyEligible: boolean;
      act: FoundingActivityId;
      companion: CompanionProfile;
    };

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
