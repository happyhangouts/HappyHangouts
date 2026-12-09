import { BRAND_BRIEF, CONTENT_PILLARS, VISUAL_RULES, type CategoryBrief } from "./brand";
import type { LLM, PlanItem, PostCopy, ReviewResult, SocialBrief } from "./types";

// ---------- JSON schemas ----------

const str = { type: "string" };
const strArr = { type: "array", items: { type: "string" } };

const planSchema = {
  type: "object",
  properties: {
    weekTheme: str,
    items: {
      type: "array",
      items: {
        type: "object",
        properties: {
          platform: { type: "string", enum: ["instagram", "youtube_shorts"] },
          format: { type: "string", enum: ["reel", "carousel", "single_image", "short"] },
          pillar: { type: "string", enum: CONTENT_PILLARS.map((p) => p.id) },
          categoryId: str,
          topic: str,
          angle: str,
          goal: str,
          scheduledFor: { type: "string", description: "ISO 8601 with +05:30 offset" },
          briefId: { type: "string", description: "Id of the brief this item answers, or empty" },
        },
        required: ["platform", "format", "pillar", "categoryId", "topic", "angle", "goal", "scheduledFor", "briefId"],
      },
    },
  },
  required: ["weekTheme", "items"],
};

const copyProperties = {
  hook: str,
  caption: str,
  hashtags: strArr,
  coverText: str,
  slides: {
    type: "array",
    items: { type: "object", properties: { heading: str, body: str }, required: ["heading", "body"] },
  },
  script: {
    type: "array",
    items: {
      type: "object",
      properties: { time: str, visual: str, voiceover: str, onScreenText: str },
      required: ["time", "visual", "voiceover", "onScreenText"],
    },
  },
  title: str,
  description: str,
  tags: strArr,
  imagePrompt: str,
};
const copySchema = { type: "object", properties: copyProperties, required: Object.keys(copyProperties) };

const reviewSchema = {
  type: "object",
  properties: {
    score: { type: "integer", minimum: 1, maximum: 10 },
    verdict: { type: "string", enum: ["pass", "revise", "block"] },
    issues: strArr,
    revised: copySchema,
  },
  required: ["score", "verdict", "issues", "revised"],
};

// ---------- Agent 1: Strategist ----------

export interface StrategistInput {
  weekStart: Date;
  instagramCount: number;
  shortsCount: number;
  categories: CategoryBrief[];
  recentTopics: string[];
  performanceNotes: string;
  briefs: SocialBrief[];
}

export async function runStrategist(llm: LLM, input: StrategistInput) {
  const system = `You are the head of social media strategy for Happy Hangouts. You plan a week of content that grows both audiences (seekers and partners) in Delhi NCR.\n\n${BRAND_BRIEF}`;
  const weekEnd = new Date(input.weekStart.getTime() + 6 * 86400000);
  const prompt = `
Plan content for the week ${input.weekStart.toDateString()} to ${weekEnd.toDateString()}.

Make exactly ${input.instagramCount} Instagram items and ${input.shortsCount} YouTube Shorts items.
- Instagram format: mostly "reel" and "carousel", at most one "single_image" per week.
- YouTube Shorts format: always "short".
- Spread across the content pillars. Every week needs at least one "earn_hobby" (partner recruitment) and one "trust_safety" or "how_it_works" item.
- Use only these categoryId values (or "general" when no single activity fits):
${input.categories.map((c) => `  - ${c.categoryId}: ${c.name} (from ₹${c.baseMinPriceInr}) - ${c.description}`).join("\n")}
- Pillars:
${CONTENT_PILLARS.map((p) => `  - ${p.id}: ${p.name}. ${p.goal}`).join("\n")}
- Consider what is happening in Delhi NCR that week: weather, season, festivals, wedding season, long weekends, exams, cricket. Only use events you are confident about.
- Schedule at times Delhi audiences scroll (weekday 7–9pm IST, weekend 10am–12pm IST). One item per slot, spread across the week.
- Each "angle" must be concrete: a specific hook idea, setting and emotion, not a vague theme.

Do NOT repeat these recent topics:
${input.recentTopics.length ? input.recentTopics.map((t) => `  - ${t}`).join("\n") : "  (none yet)"}

What has worked so far:
${input.performanceNotes || "  No performance data yet. Test a variety of hooks and formats."}

Requests from the founder (each one MUST become at least one item, put its id in briefId):
${input.briefs.length ? input.briefs.map((b) => `  - [${b.id}] ${b.text}`).join("\n") : "  (none)"}
For items that answer no request, set briefId to "".
`.trim();

  const plan = await llm.json<{ weekTheme: string; items: PlanItem[] }>({ system, prompt, schema: planSchema, temperature: 0.9 });
  const validCats = new Set([...input.categories.map((c) => c.categoryId), "general"]);
  plan.items = plan.items.map((it) => ({
    ...it,
    format: it.platform === "youtube_shorts" ? "short" : it.format === "short" ? "reel" : it.format,
    categoryId: validCats.has(it.categoryId) ? it.categoryId : "general",
    briefId: it.briefId || undefined,
  }));
  return plan;
}

// ---------- Agent 2: Copywriter + art director ----------

const FORMAT_INSTRUCTIONS: Record<string, string> = {
  reel: `Instagram Reel (15–30s, vertical). Fill "script" with 4–7 timed beats (visual, voiceover, onScreenText). The first beat (0–2s) is the hook. "caption" is the post caption. "coverText" is 3–6 words for the reel cover. "slides", "title", "description", "tags" are empty.`,
  carousel: `Instagram carousel. Fill "slides" with 5–8 slides: slide 1 is the hook, the last slide is the CTA. Each heading under 8 words, each body under 25 words. "coverText" repeats slide 1's heading. "script", "title", "description", "tags" are empty.`,
  single_image: `Instagram single image post. "coverText" is an optional short overlay line (under 6 words) or empty. "slides", "script", "title", "description", "tags" are empty.`,
  short: `YouTube Short (20–45s, vertical). Fill "script" with 5–8 timed beats; first beat (0–2s) is the hook. "title" under 70 chars and searchable (e.g. "Things to do alone in Delhi on a Sunday"). "description" 2–4 lines ending with happyhangouts.in. "tags" 8–12 search tags. "caption" is a one-line community post version. "hashtags" 3–5. "slides" empty.`,
};

export async function runCopywriter(llm: LLM, item: PlanItem, category: CategoryBrief | undefined, briefText?: string) {
  const system = `You are the lead copywriter and art director for Happy Hangouts. You write scroll-stopping, specific, human copy that follows the brand rules exactly.\n\n${BRAND_BRIEF}\n\n${VISUAL_RULES}`;
  const prompt = `
Write this post.

Platform: ${item.platform}
Format: ${item.format}
Pillar: ${item.pillar}
Activity: ${category ? `${category.name} (from ₹${category.baseMinPriceInr}) - ${category.description}` : "General / platform-wide"}
Topic: ${item.topic}
Angle: ${item.angle}
Goal: ${item.goal}
${briefText ? `Founder's request this answers: ${briefText}` : ""}

Format rules: ${FORMAT_INSTRUCTIONS[item.format]}

Always:
- "hook": the single opening line (under 125 chars). It must create curiosity or recognition in under 2 seconds.
- "caption": hook first, then 2–5 short lines, then one clear CTA ("Book your first hangout, link in bio" / "Apply as a Hangout Partner, link in bio" / "Save this for Sunday"). Line breaks between thoughts.
- "hashtags": without the # symbol.
- "imagePrompt": a detailed photo prompt for the cover or key visual, following the visual rules (no text, no identifiable faces, platonic, Delhi NCR setting, blue and yellow accents). Vertical framing.
`.trim();
  return llm.json<PostCopy>({ system, prompt, schema: copySchema, temperature: 0.9 });
}

// ---------- Agent 3: Brand & safety reviewer ----------

export async function runReviewer(llm: LLM, item: PlanItem, copy: PostCopy) {
  const system = `You are the brand, legal and safety reviewer for Happy Hangouts. You are strict. A companionship marketplace lives or dies on trust: one post that reads as dating or escort content, or that invents a testimonial, can sink the brand.\n\n${BRAND_BRIEF}\n\n${VISUAL_RULES}`;
  const prompt = `
Review this ${item.platform} ${item.format} draft.

PLAN: ${JSON.stringify({ pillar: item.pillar, topic: item.topic, angle: item.angle, goal: item.goal })}
DRAFT: ${JSON.stringify(copy)}

Check, in order:
1. Hard rules: romance/dating/escort connotation (including double meanings and Hinglish slang), sexualising partners, invented testimonials/stats/quotes, invented partnerships, features or promises not in the product facts, wrong pricing.
2. The image prompt follows the visual rules (no text, no identifiable faces, nothing romantic).
3. Platform fit: hook under 125 chars, caption under 2,200 chars, 5–10 hashtags on Instagram, Shorts title under 70 chars, script fits the length.
4. Quality: is the hook specific and scroll-stopping? Is there one clear CTA? Does it sound like a Delhi friend rather than a brand? Any banned corporate words?

Then:
- "revised": the full draft with every fixable issue fixed (keep what is good, same structure; empty fields stay empty).
- "verdict": "pass" if the revised draft is ready to post; "revise" if it is fixed but a human should look closely; "block" if the idea itself breaks a hard rule.
- "score": 1–10 for the revised draft.
- "issues": short list of what you found and changed (empty if nothing).
`.trim();
  return llm.json<ReviewResult>({ system, prompt, schema: reviewSchema, temperature: 0.2 });
}

// ---------- Visual ----------

export function buildImagePrompt(copy: PostCopy) {
  return `${copy.imagePrompt}\n\n${VISUAL_RULES}\nPhotorealistic, natural light, shot on a 35mm lens, shallow depth of field.`;
}

export function aspectRatioFor(item: PlanItem) {
  if (item.format === "single_image" || item.format === "carousel") return "4:5";
  return "9:16";
}
