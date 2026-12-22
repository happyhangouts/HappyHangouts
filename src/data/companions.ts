export type TimeOfDay = "morning" | "afternoon" | "evening" | "night";
export type DayOption = "today" | "tomorrow" | "weekend" | "weekdays" | "any";

export interface CompanionPartner {
  id: string;
  name: string;
  age: number;
  city: "South Delhi" | "Gurgaon" | "Central Delhi" | "Noida" | "North Delhi" | "West Delhi";
  hub: string;
  vibe: string;
  category: "coffee" | "sports" | "tech" | "photo" | "chess" | "music" | "fitness" | "culture";
  bio: string;
  hourlyRate: number;
  rating: number;
  hangoutsCompleted: number;
  skills: string[];
  interests: string[];
  goals: string[];
  emoji: string;
  color: string;
  languages: string[];
  coordinates: {
    lat: number;
    lng: number;
    areaCode: string;
  };
  availability: {
    days: ("today" | "tomorrow" | "weekend" | "weekdays")[];
    timeSlots: TimeOfDay[];
    slotsText: string;
    preferredWindow: string;
  };
}

export interface SeekerRequest {
  id?: string;
  seekerName?: string;
  interestTags: string[];
  category?: string;
  city: string;
  day: DayOption;
  timeSlot: TimeOfDay | "any";
  maxBudget: number;
  customNote?: string;
}

export interface MatchResult {
  companion: CompanionPartner;
  score: number;
  matchReasons: string[];
  slotMatch: boolean;
  locationMatch: boolean;
  interestMatchCount: number;
  budgetMatch: boolean;
}

// No sample Hangout Partners are listed until real partners complete onboarding.
export const COMPANION_PARTNERS: CompanionPartner[] = [];

export const PRESET_SEEKER_REQUESTS: {
  id: string;
  title: string;
  seekerName: string;
  interestTags: string[];
  city: string;
  day: DayOption;
  timeSlot: TimeOfDay | "any";
  maxBudget: number;
  highlight: string;
}[] = [];

/**
 * Matches a Seeker request against live onboarded Hangout Partners.
 */
export function calculateMatches(
  request: SeekerRequest,
  partners: CompanionPartner[] = COMPANION_PARTNERS,
  limit: number = 8
): MatchResult[] {
  if (!partners.length) return [];

  const results: MatchResult[] = partners.map((partner) => {
    let score = 40;
    const matchReasons: string[] = [];

    let slotMatch = false;
    if (request.timeSlot === "any") {
      score += 20;
      slotMatch = true;
      matchReasons.push("Available for flexible time slots");
    } else if (partner.availability.timeSlots.includes(request.timeSlot)) {
      score += 25;
      slotMatch = true;
      matchReasons.push("Available in your preferred time slot");
    } else {
      score -= 15;
    }

    if (request.day === "any") {
      score += 8;
    } else if (partner.availability.days.includes(request.day as "today" | "tomorrow" | "weekend" | "weekdays")) {
      score += 10;
      matchReasons.push(`Free on ${request.day}`);
    }

    let locationMatch = false;
    if (request.city === "all" || !request.city) {
      score += 15;
      locationMatch = true;
      matchReasons.push(`Public area: ${partner.hub}`);
    } else if (partner.city.toLowerCase() === request.city.toLowerCase()) {
      score += 25;
      locationMatch = true;
      matchReasons.push(`Near ${partner.hub} (${partner.city})`);
    } else {
      score -= 10;
    }

    const partnerTags = [
      ...partner.interests.map((t) => t.toLowerCase()),
      ...partner.skills.map((s) => s.toLowerCase()),
      ...partner.goals.map((g) => g.toLowerCase()),
      partner.category.toLowerCase(),
    ];

    let interestMatchCount = 0;
    const matchedInterestNames: string[] = [];

    request.interestTags.forEach((reqTag) => {
      const lowerReq = reqTag.toLowerCase();
      const hasMatch = partnerTags.some(
        (tag) =>
          tag.includes(lowerReq) ||
          lowerReq.includes(tag) ||
          (lowerReq.includes("badminton") && tag.includes("sports")) ||
          (lowerReq.includes("coffee") && tag.includes("cafe")) ||
          (lowerReq.includes("tech") && tag.includes("startup"))
      );
      if (hasMatch) {
        interestMatchCount++;
        matchedInterestNames.push(reqTag);
      }
    });

    if (interestMatchCount > 0) {
      score += Math.min(30, interestMatchCount * 15);
      matchReasons.push(`Shared interest: ${matchedInterestNames.join(", ")}`);
    } else {
      score -= 5;
    }

    let budgetMatch = false;
    if (request.maxBudget >= partner.hourlyRate) {
      score += 10;
      budgetMatch = true;
      matchReasons.push(`₹${partner.hourlyRate}/hr (within budget)`);
    } else if (partner.hourlyRate - request.maxBudget <= 100) {
      score -= 5;
      matchReasons.push(`₹${partner.hourlyRate}/hr`);
    } else {
      score -= 20;
    }

    return {
      companion: partner,
      score: Math.min(99, Math.max(38, Math.round(score))),
      matchReasons: matchReasons.slice(0, 4),
      slotMatch,
      locationMatch,
      interestMatchCount,
      budgetMatch,
    };
  });

  results.sort((a, b) => b.score - a.score);
  return results.slice(0, Math.max(1, Math.min(10, limit)));
}
