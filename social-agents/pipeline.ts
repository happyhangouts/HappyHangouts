import { randomUUID } from "crypto";
import { aspectRatioFor, buildImagePrompt, runCopywriter, runReviewer, runStrategist } from "./agents";
import type { CategoryBrief } from "./brand";
import type { LLM, PostStatus, SocialBrief, SocialPost } from "./types";

/** What the pipeline needs from storage. The real one is Firestore; dry runs use memory. */
export interface PipelineStore {
  loadCategories(): Promise<CategoryBrief[]>;
  listPosts(limit?: number): Promise<SocialPost[]>;
  listOpenBriefs(): Promise<SocialBrief[]>;
  savePost(post: SocialPost): Promise<void>;
  updatePost(id: string, patch: Partial<SocialPost>): Promise<void>;
  markBriefsUsed(ids: string[], runId: string): Promise<void>;
  saveRun(runId: string, data: Record<string, unknown>): Promise<void>;
  uploadImage(path: string, data: Buffer, contentType: string): Promise<string>;
  fetchMetrics?(mediaId: string): Promise<SocialPost["metrics"]>;
}

export interface RunOptions {
  instagramCount: number;
  shortsCount: number;
  extraBrief?: string;
  generateImages: boolean;
  weekStart?: Date;
  log?: (msg: string) => void;
}

/** Next Monday (IST) at 00:00, or today if it is Monday. */
export function nextWeekStart(now = new Date()) {
  const ist = new Date(now.getTime() + 5.5 * 3600000);
  const day = ist.getUTCDay(); // 0 Sun .. 6 Sat
  const add = day === 1 ? 0 : (8 - day) % 7;
  const start = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate() + add));
  return start;
}

function engagement(p: SocialPost) {
  const m = p.metrics || {};
  return (m.likes || 0) + 3 * (m.comments || 0) + 4 * (m.saved || 0) + 5 * (m.shares || 0);
}

/** Analyst: turns past performance into notes the strategist can act on. Pure code, no model call. */
export function summarisePerformance(posts: SocialPost[]) {
  const measured = posts.filter((p) => p.status === "published" && p.metrics);
  if (measured.length < 3) return "";
  const sorted = [...measured].sort((a, b) => engagement(b) - engagement(a));
  const fmt = (p: SocialPost) =>
    `"${p.hook}" (${p.format}, ${p.pillar}, ${p.categoryId}) - likes ${p.metrics?.likes ?? 0}, comments ${p.metrics?.comments ?? 0}, saves ${p.metrics?.saved ?? "n/a"}, reach ${p.metrics?.reach ?? "n/a"}`;
  const byPillar = new Map<string, number[]>();
  for (const p of measured) byPillar.set(p.pillar, [...(byPillar.get(p.pillar) || []), engagement(p)]);
  const pillarAvg = [...byPillar.entries()]
    .map(([k, v]) => `${k}: avg score ${Math.round(v.reduce((a, b) => a + b, 0) / v.length)} over ${v.length} posts`)
    .join("; ");
  return [
    `Top performers:\n${sorted.slice(0, 3).map((p) => `  + ${fmt(p)}`).join("\n")}`,
    measured.length >= 6 ? `Weakest:\n${sorted.slice(-2).map((p) => `  - ${fmt(p)}`).join("\n")}` : "",
    `By pillar: ${pillarAvg}`,
    "Do more of what the top performers have in common; change the hook style of the weakest.",
  ].filter(Boolean).join("\n");
}

export async function runWeeklyPipeline(llm: LLM, store: PipelineStore, opts: RunOptions) {
  const log = opts.log || ((m: string) => console.log(m));
  const runId = `run_${new Date().toISOString().slice(0, 10)}_${randomUUID().slice(0, 6)}`;
  const startedAt = new Date().toISOString();
  const errors: string[] = [];
  await store.saveRun(runId, { startedAt, status: "running" });

  // 0. Analyst: refresh metrics on recent published posts.
  const history = await store.listPosts(80);
  if (store.fetchMetrics) {
    const toRefresh = history.filter((p) => p.status === "published" && p.igMediaId).slice(0, 20);
    for (const p of toRefresh) {
      try {
        const metrics = await store.fetchMetrics(p.igMediaId!);
        p.metrics = metrics;
        await store.updatePost(p.id, { metrics });
      } catch (err) {
        errors.push(`metrics ${p.id}: ${(err as Error).message}`);
      }
    }
    if (toRefresh.length) log(`Analyst: refreshed metrics on ${toRefresh.length} published posts`);
  }

  const categories = await store.loadCategories();
  const briefs = await store.listOpenBriefs();
  if (opts.extraBrief) briefs.push({ id: "cli", text: opts.extraBrief, status: "open", createdAt: startedAt });

  // 1. Strategist
  const weekStart = opts.weekStart || nextWeekStart();
  const plan = await runStrategist(llm, {
    weekStart,
    instagramCount: opts.instagramCount,
    shortsCount: opts.shortsCount,
    categories,
    recentTopics: history.slice(0, 30).map((p) => `${p.topic} (${p.angle})`),
    performanceNotes: summarisePerformance(history),
    briefs,
  });
  log(`Strategist: "${plan.weekTheme}" - ${plan.items.length} items planned`);

  // 2-4. Copywriter -> reviewer -> visual, per item (sequential to stay under rate limits).
  const postIds: string[] = [];
  const answeredBriefIds = new Set<string>();
  for (const [i, item] of plan.items.entries()) {
    const label = `[${i + 1}/${plan.items.length}] ${item.platform}/${item.format}: ${item.topic}`;
    try {
      const category = categories.find((c) => c.categoryId === item.categoryId);
      const brief = briefs.find((b) => b.id === item.briefId);
      const draft = await runCopywriter(llm, item, category, brief?.text);
      const review = await runReviewer(llm, item, draft);
      const copy = review.verdict === "block" ? draft : review.revised;

      let status: PostStatus = "draft";
      if (review.verdict !== "pass" || review.score < 7) status = "needs_attention";

      const now = new Date().toISOString();
      const post: SocialPost = {
        ...item,
        ...copy,
        hashtags: copy.hashtags.map((h) => h.replace(/^#/, "").trim()).filter(Boolean),
        id: randomUUID(),
        runId,
        status,
        review: { score: review.score, verdict: review.verdict, issues: review.issues },
        createdAt: now,
        updatedAt: now,
      };

      if (opts.generateImages && review.verdict !== "block") {
        const img = await llm.image(buildImagePrompt(copy), aspectRatioFor(item));
        if (img) {
          const ext = img.mimeType.includes("jpeg") ? "jpg" : "png";
          post.imagePath = `social/${runId}/${post.id}.${ext}`;
          post.imageUrl = await store.uploadImage(post.imagePath, img.data, img.mimeType);
        }
      }

      await store.savePost(post);
      postIds.push(post.id);
      if (item.briefId && item.briefId !== "cli") answeredBriefIds.add(item.briefId);
      log(`${label} -> ${status} (score ${review.score}, ${review.verdict})${post.imageUrl ? " +image" : ""}`);
    } catch (err) {
      errors.push(`${label}: ${(err as Error).message}`);
      log(`${label} -> FAILED: ${(err as Error).message}`);
    }
  }

  // Only briefs that produced a saved draft are closed; the rest carry over to next week.
  if (answeredBriefIds.size) await store.markBriefsUsed([...answeredBriefIds], runId);

  await store.saveRun(runId, {
    finishedAt: new Date().toISOString(),
    status: errors.length && !postIds.length ? "failed" : "done",
    weekTheme: plan.weekTheme,
    weekStart: weekStart.toISOString(),
    postIds,
    errors,
  });
  return { runId, weekTheme: plan.weekTheme, postIds, errors };
}
