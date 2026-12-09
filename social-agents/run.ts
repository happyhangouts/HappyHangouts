/**
 * Weekly social content run.
 *
 *   npm run social:run                      # plan + write + review + images, saved as drafts in Firestore
 *   npm run social:run -- --dry-run         # no Firestore, no images; prints the drafts
 *   npm run social:run -- --ig 5 --shorts 2 --brief "Push pickleball, new courts in Sector 29"
 *
 * Env: GEMINI_API_KEY, FIREBASE_SERVICE_ACCOUNT (not needed for --dry-run),
 * optional IG_USER_ID + IG_ACCESS_TOKEN (to learn from published post metrics).
 */
import "dotenv/config";
import { createGeminiLLM } from "./gemini";
import { fetchMetrics, instagramConfigured } from "./instagram";
import { runWeeklyPipeline, type PipelineStore } from "./pipeline";
import * as fs from "./store";
import { FALLBACK_CATEGORIES } from "./brand";
import type { SocialPost } from "./types";

function arg(name: string) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}
const dryRun = process.argv.includes("--dry-run");
const intArg = (name: string, env: string | undefined, fallback: number) => {
  const raw = arg(name) || env;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 14 && raw !== undefined && raw !== "" ? Math.round(n) : fallback;
};

function memoryStore(): PipelineStore {
  const posts: SocialPost[] = [];
  return {
    loadCategories: async () => FALLBACK_CATEGORIES,
    listPosts: async () => [],
    listOpenBriefs: async () => [],
    savePost: async (p) => void posts.push(p),
    updatePost: async () => {},
    markBriefsUsed: async () => {},
    saveRun: async (_id, data) => {
      if (data.finishedAt) console.log(JSON.stringify(posts, null, 2));
    },
    uploadImage: async () => "",
  };
}

function firestoreStore(): PipelineStore {
  return {
    loadCategories: fs.loadCategories,
    listPosts: fs.listPosts,
    listOpenBriefs: fs.listOpenBriefs,
    savePost: fs.savePost,
    updatePost: fs.updatePost,
    markBriefsUsed: fs.markBriefsUsed,
    saveRun: fs.saveRun,
    uploadImage: fs.uploadImage,
    fetchMetrics: instagramConfigured() ? fetchMetrics : undefined,
  };
}

async function main() {
  const result = await runWeeklyPipeline(createGeminiLLM(), dryRun ? memoryStore() : firestoreStore(), {
    instagramCount: intArg("ig", process.env.SOCIAL_IG_PER_WEEK, 4),
    shortsCount: intArg("shorts", process.env.SOCIAL_SHORTS_PER_WEEK, 3),
    extraBrief: arg("brief") || process.env.SOCIAL_BRIEF || undefined,
    generateImages: !dryRun && process.env.SOCIAL_IMAGES !== "off",
  });
  console.log(`\nDone. Run ${result.runId}: ${result.postIds.length} drafts, ${result.errors.length} errors.`);
  if (result.errors.length) console.log(result.errors.join("\n"));
  if (!result.postIds.length) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
