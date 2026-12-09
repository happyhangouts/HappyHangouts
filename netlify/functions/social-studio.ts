/**
 * Admin API for the Social Studio (social media agents' approval queue).
 * POST /api/social-studio  { action, ... }   Authorization: Bearer <Firebase ID token>
 */
import { Handler } from "@netlify/functions";
import { getAuth } from "firebase-admin/auth";
import { instagramConfigured, publishImagePost } from "../../social-agents/instagram";
import * as store from "../../social-agents/store";
import type { PostStatus, SocialPost } from "../../social-agents/types";

const BOOTSTRAPPED_ADMIN_EMAILS = new Set(["happyhangouts.life@gmail.com", "mubaarqaan@gmail.com"]);
const EDITABLE_FIELDS = ["hook", "caption", "hashtags", "coverText", "slides", "script", "title", "description", "tags", "scheduledFor", "adminNote"] as const;
const STATUSES: PostStatus[] = ["draft", "needs_attention", "approved", "published", "rejected"];

const headers = { "Content-Type": "application/json", "Cache-Control": "no-store" };
const reply = (statusCode: number, body: unknown) => ({ statusCode, headers, body: JSON.stringify(body) });

async function authenticate(authHeader?: string) {
  if (!authHeader?.startsWith("Bearer ")) return null;
  try {
    const decoded = await getAuth(store.getAuthApp()).verifyIdToken(authHeader.slice(7).trim());
    if (!decoded.email_verified) return null;
    if (decoded.email && BOOTSTRAPPED_ADMIN_EMAILS.has(decoded.email.toLowerCase())) return decoded;
    return (await store.isAdminUid(decoded.uid)) ? decoded : null;
  } catch {
    return null;
  }
}

async function triggerGithubRun(brief?: string) {
  const token = process.env.GITHUB_DISPATCH_TOKEN;
  if (!token) throw new Error("Set GITHUB_DISPATCH_TOKEN in Netlify to run the agents from here, or run the workflow in GitHub Actions.");
  const repo = process.env.GITHUB_REPO || "happyhangouts/HappyHangouts";
  const ref = process.env.GITHUB_REF_NAME || "main";
  const res = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/social-agents.yml/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "User-Agent": "happyhangouts-social-studio" },
    body: JSON.stringify({ ref, inputs: { brief: brief || "" } }),
  });
  if (!res.ok) throw new Error(`GitHub refused the run (${res.status}): ${await res.text()}`);
}

export const handler: Handler = async (event) => {
  if (event.httpMethod !== "POST") return reply(405, { error: "Use POST." });
  const user = await authenticate(event.headers.authorization || event.headers.Authorization);
  if (!user) return reply(401, { error: "Admin sign-in required." });

  let body: Record<string, any>;
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return reply(400, { error: "Invalid JSON." });
  }

  try {
    switch (body.action) {
      case "list": {
        const [posts, briefs, run] = await Promise.all([store.listPosts(150), store.listBriefs(), store.latestRun()]);
        return reply(200, {
          posts,
          briefs,
          lastRun: run,
          instagramConnected: instagramConfigured(),
          canTriggerRun: Boolean(process.env.GITHUB_DISPATCH_TOKEN),
        });
      }

      case "update": {
        const post = await store.getPost(String(body.id));
        if (!post) return reply(404, { error: "Post not found." });
        if (post.status === "published") return reply(409, { error: "Published posts can't be edited here." });
        const patch: Partial<SocialPost> = {};
        for (const f of EDITABLE_FIELDS) if (body.patch?.[f] !== undefined) (patch as Record<string, unknown>)[f] = body.patch[f];
        if (body.patch?.status) {
          if (!STATUSES.includes(body.patch.status) || body.patch.status === "published") return reply(400, { error: "Invalid status." });
          patch.status = body.patch.status;
          if (patch.status === "approved") patch.approvedBy = user.email;
        }
        await store.updatePost(post.id, patch);
        return reply(200, { ok: true, post: { ...post, ...patch } });
      }

      case "publish_instagram": {
        const post = await store.getPost(String(body.id));
        if (!post) return reply(404, { error: "Post not found." });
        if (post.status !== "approved") return reply(409, { error: "Approve the post before publishing." });
        if (post.platform !== "instagram" || post.format !== "single_image" || !post.imageUrl)
          return reply(400, { error: "Only single-image Instagram posts with an image can be auto-published. Post reels and carousels from the app, then mark them as posted." });
        const caption = `${post.caption}\n\n${post.hashtags.map((h) => `#${h}`).join(" ")}`.slice(0, 2200);
        const { mediaId, permalink } = await publishImagePost(post.imageUrl, caption);
        const patch = { status: "published" as const, igMediaId: mediaId, permalink, publishedAt: new Date().toISOString() };
        await store.updatePost(post.id, patch);
        return reply(200, { ok: true, post: { ...post, ...patch } });
      }

      case "mark_published": {
        const post = await store.getPost(String(body.id));
        if (!post) return reply(404, { error: "Post not found." });
        const permalink = typeof body.permalink === "string" ? body.permalink.trim().slice(0, 300) : "";
        // An Instagram media id lets the analyst pull metrics later; take it if the admin pasted one.
        const igMediaId = typeof body.igMediaId === "string" && /^\d{5,30}$/.test(body.igMediaId.trim()) ? body.igMediaId.trim() : undefined;
        const patch: Partial<SocialPost> = { status: "published", publishedAt: new Date().toISOString(), ...(permalink && { permalink }), ...(igMediaId && { igMediaId }) };
        await store.updatePost(post.id, patch);
        return reply(200, { ok: true, post: { ...post, ...patch } });
      }

      case "add_brief": {
        const text = String(body.text || "").trim();
        if (text.length < 5) return reply(400, { error: "Write at least a few words." });
        return reply(200, { ok: true, brief: await store.addBrief(text, user.email) });
      }

      case "run_now": {
        await triggerGithubRun(typeof body.brief === "string" ? body.brief.slice(0, 600) : undefined);
        return reply(200, { ok: true });
      }

      default:
        return reply(400, { error: "Unknown action." });
    }
  } catch (err) {
    console.error("[social-studio]", err);
    return reply(500, { error: (err as Error).message || "Something went wrong." });
  }
};
