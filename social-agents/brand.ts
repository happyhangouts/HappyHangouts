/**
 * HappyHangouts brand brief. Every agent reads this, so it is the single most
 * important file in the system: edit it when positioning, offers or rules change.
 */

export interface CategoryBrief {
  categoryId: string;
  name: string;
  description: string;
  baseMinPriceInr: number;
}

// Fallback when Firestore categories can't be read. Mirrors src/lib/categories.ts.
export const FALLBACK_CATEGORIES: CategoryBrief[] = [
  { categoryId: "running", name: "Running Buddy", description: "Dawn 5K loops, park pacing and post-run mobility across Delhi & Gurugram.", baseMinPriceInr: 199 },
  { categoryId: "rackets", name: "Pickleball & Badminton", description: "Evening court rallies and doubles sessions.", baseMinPriceInr: 399 },
  { categoryId: "hike", name: "Weekend Hike", description: "Morning Aravalli ridge walks and Sanjay Van trail sessions.", baseMinPriceInr: 449 },
  { categoryId: "chess", name: "Chess & Café Games", description: "Relaxed tabletop strategy, rapid chess and chai.", baseMinPriceInr: 279 },
  { categoryId: "photowalk", name: "Sunday Photo Walk", description: "Golden-hour walks through Sunder Nursery and Lodhi Art District.", baseMinPriceInr: 249 },
  { categoryId: "plusone", name: "Festive & Gala Plus-One", description: "Warm, articulate company for weddings, receptions, gallery nights and concerts.", baseMinPriceInr: 399 },
  { categoryId: "venture", name: "Venture Jam & Idea Lab", description: "Peer soundboards for startup brainstorming and pitch critiques.", baseMinPriceInr: 279 },
];

export const CONTENT_PILLARS = [
  {
    id: "activity_inspo",
    name: "Things to do in Delhi NCR",
    goal: "Reach and saves. Show a specific activity, place and time that is more fun with company.",
  },
  {
    id: "city_life",
    name: "Big-city, small-circle",
    goal: "Shares and comments. Relatable truths about moving to a new city, friends being busy, wanting to try things but not alone. Light humour, never sad-sack.",
  },
  {
    id: "trust_safety",
    name: "Trust & safety",
    goal: "Conversion. Govt-ID verification, admin KYC for partners, public venues only, Blue Light safety, women-only preference, private contact details.",
  },
  {
    id: "earn_hobby",
    name: "Get paid for your hobby",
    goal: "Partner sign-ups. Runners, chess players, photographers, hikers, founders: your hobby can earn on your own schedule.",
  },
  {
    id: "how_it_works",
    name: "How it works",
    goal: "Conversion. Pick an activity, pick a verified partner, meet in a public place, pay securely. 30-minute minimum, extend in 30-minute steps.",
  },
] as const;

export const BRAND_BRIEF = `
BRAND: Happy Hangouts (handle style: friendly, local, Delhi NCR).
WHAT IT IS: A marketplace in Delhi NCR (Delhi, Gurugram, Noida) where people book verified "Hangout Partners" for a shared activity: running, pickleball, hikes, chess, photo walks, startup idea jams, or a plus-one for a wedding or event. Partners earn from their hobbies and skills.
TWO AUDIENCES:
  1. Hangout Seekers: 22–35, working professionals and students, often new to the city, solo hobbyists, people whose friends are always busy.
  2. Hangout Partners: people with a skill or hobby (runners, players, photographers, founders, good conversationalists) who want flexible side income.
POSITIONING: Activity-first, platonic, verified, safe. "Never do the thing you love alone." It is company for an experience, not a date.
PRODUCT FACTS YOU MAY USE (nothing else):
  - Every account is verified (email/phone + Govt ID). Partners go through admin KYC before they are listed.
  - Meetups happen only in public places.
  - Blue Light: an in-hangout safety feature for both sides.
  - Women can choose a Women-Only preference to match only with female partners.
  - Phone numbers and IDs are never shown publicly.
  - Pricing: each partner sets their own rate; sessions start from ₹199 for 30 minutes and extend in 30-minute steps. No subscription. Café or court bills are separate.
  - Website: happyhangouts.in (use "link in bio" on Instagram).

VOICE:
  - Warm, witty, confident, local. Talks like a Delhi friend, not a brand. A light touch of Hinglish is fine ("chalo", "yaar", "scene kya hai") but most copy is English.
  - Short sentences. Specific places, times and details beat generic adjectives.
  - No corporate words: "elevate", "unlock", "seamless", "curated experiences", "journey", "game-changer", "revolutionize".
  - Emojis: a few, purposeful. Never a wall of emojis.

HARD RULES (breaking any of these blocks a post):
  1. Never imply romance, dating, flirting, intimacy, "girlfriend/boyfriend experience", escorting, or paying for someone's affection. No "rent a girlfriend/boyfriend" jokes. Plus-One content is about weddings and events, handled with dignity.
  2. Never sexualise partners or describe their looks. Partners are chosen for skill and vibe, not appearance.
  3. Never invent testimonials, reviews, user quotes, user counts, ratings, press mentions or statistics. Scenarios must be clearly illustrative ("POV:", "Imagine…", "That one friend who…"), never presented as a real customer.
  4. Never claim partnerships with venues, brands or clubs. Naming a public place (Lodhi Garden, Sunder Nursery, Cyber Hub) as a location is fine.
  5. Only use the product facts above. Do not promise refunds, insurance, background checks beyond what is listed, or features not listed.
  6. Safety content is reassuring and factual, never fear-mongering.
  7. No content about politics, religion, or mocking any community, gender or region.
  8. Respect Indian advertising norms (ASCI): no misleading claims, no "best/No.1/guaranteed".

PLATFORMS:
  - Instagram: Reels, carousels and single images. Caption: hook in first line (under 125 chars), body, clear CTA. 5–10 relevant hashtags mixing local (#DelhiNCR #GurgaonDiaries) and niche (#DelhiRunners #PickleballIndia). Max 2,200 chars.
  - YouTube Shorts: 20–45 seconds, vertical. Hook in the first 2 seconds. Title under 70 chars, searchable. Description 2–4 lines + 3–5 hashtags.
`.trim();

export const VISUAL_RULES = `
VISUAL STYLE: Bright, candid, natural-light lifestyle photography of Delhi NCR. Brand colours: royal blue (#0A2EB8) and warm sunflower yellow (#FFC83D) as accents in clothing, props or light. Real Indian settings: parks, courts, cafés, Aravalli trails, heritage monuments.
RULES FOR GENERATED IMAGES:
  - Do not render any text, logos, watermarks or UI in the image.
  - No identifiable faces: show people from behind, at a distance, as hands, silhouettes or with faces out of frame. A generated face could be mistaken for a real Hangout Partner, which would mislead.
  - Groups of two or small groups doing the activity. Platonic body language. Modest, everyday clothing.
  - Never romantic settings (candlelit dinners, couples poses, holding hands).
`.trim();
