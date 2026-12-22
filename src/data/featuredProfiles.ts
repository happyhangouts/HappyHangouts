import { PartnerProfileRecord } from "../lib/partners";

/**
 * Gaurav Sehrawat's Hangout Partner profile.
 * Shown directly in Explore and at /partners/gaurav_sehrawat until saved
 * into Firestore (`partner_profiles/gaurav_sehrawat`) by an Admin via
 * /hh-ops-console, after which the live Firestore document takes precedence.
 * Contains zero fabricated ratings, reviews, or KYC verification claims.
 */
export const GAURAV_SEHRAWAT_PROFILE: PartnerProfileRecord = {
  partnerId: "gaurav_sehrawat",
  uid: "featured_gaurav_sehrawat",
  displayName: "Gaurav Sehrawat",
  gender: "male",
  city: "Gurugram",
  hubs: ["CyberHub", "Sector 29", "Connaught Place"],
  bio: "Available for Long Drive, Walk & Talk, Coffee, Startup Discussion, Morning Run, Badminton & Pickleball, Park Walk & Trail, and Café Chess & Board Games in public places across Gurugram and Delhi.",
  categoryIds: ["founder_jam", "games_cafe", "hike", "running", "rackets"],
  activities: [
    "Long Drive",
    "Walk & Talk",
    "Coffee",
    "Startup Discussion",
    "Morning Run",
    "Badminton & Pickleball",
    "Park Walk & Trail",
    "Café Chess & Board Games",
  ],
  skills: [
    "Long Drive",
    "Walk & Talk",
    "Coffee",
    "Startup Discussion",
    "Morning Run",
    "Badminton & Pickleball",
    "Park Walk & Trail",
    "Café Chess & Board Games",
  ],
  pricing30mInr: 199,
  pricing1hInr: 398,
  pricing2hInr: 796,
  pricing3hInr: 1194,
  womenOnlyEligible: false,
  verificationStatus: "approved",
  ratingAvg: 0,
  reviewCount: 0,
  completedCount: 0,
  isActive: true,
};

export const FEATURED_PROFILES: PartnerProfileRecord[] = [GAURAV_SEHRAWAT_PROFILE];

export function findFeaturedProfileById(rawId?: string): PartnerProfileRecord | null {
  if (!rawId) return null;
  const normalized = rawId.trim().toLowerCase().replace(/-/g, "_");
  return (
    FEATURED_PROFILES.find(
      (p) => p.partnerId.toLowerCase().replace(/-/g, "_") === normalized
    ) || null
  );
}
