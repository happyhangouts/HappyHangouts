/**
 * Instagram Graph API (professional account). Only used after a human approves a post.
 * Env: IG_USER_ID, IG_ACCESS_TOKEN, optional IG_GRAPH_HOST (graph.facebook.com | graph.instagram.com)
 * and IG_GRAPH_VERSION.
 */
import type { PostMetrics } from "./types";

const HOST = process.env.IG_GRAPH_HOST || "graph.facebook.com";
const VERSION = process.env.IG_GRAPH_VERSION || "v23.0";

export function instagramConfigured() {
  return Boolean(process.env.IG_USER_ID && process.env.IG_ACCESS_TOKEN);
}

async function graph(path: string, params: Record<string, string>, method: "GET" | "POST" = "GET") {
  const body = new URLSearchParams({ ...params, access_token: process.env.IG_ACCESS_TOKEN || "" });
  const url = `https://${HOST}/${VERSION}/${path}`;
  const res = method === "GET" ? await fetch(`${url}?${body}`) : await fetch(url, { method, body });
  const json = (await res.json()) as Record<string, any>;
  if (!res.ok || json.error) throw new Error(json.error?.message || `Instagram API error ${res.status}`);
  return json;
}

/** Publishes a single image post. Returns the media id and permalink. */
export async function publishImagePost(imageUrl: string, caption: string) {
  if (!instagramConfigured()) throw new Error("Instagram is not connected (IG_USER_ID / IG_ACCESS_TOKEN missing).");
  const igUser = process.env.IG_USER_ID!;
  const container = await graph(`${igUser}/media`, { image_url: imageUrl, caption }, "POST");

  // Containers can take a few seconds to process before they can be published.
  for (let i = 0; i < 8; i++) {
    const status = await graph(String(container.id), { fields: "status_code" });
    if (status.status_code === "FINISHED") break;
    if (status.status_code === "ERROR") throw new Error("Instagram could not process the image.");
    await new Promise((r) => setTimeout(r, 1000));
  }

  const published = await graph(`${igUser}/media_publish`, { creation_id: String(container.id) }, "POST");
  const info = await graph(String(published.id), { fields: "permalink" }).catch(() => ({ permalink: undefined }));
  return { mediaId: String(published.id), permalink: info.permalink as string | undefined };
}

export async function fetchMetrics(mediaId: string): Promise<PostMetrics> {
  const base = await graph(mediaId, { fields: "like_count,comments_count,media_product_type" });
  const metrics: PostMetrics = { likes: base.like_count, comments: base.comments_count, fetchedAt: new Date().toISOString() };
  try {
    const ins = await graph(`${mediaId}/insights`, { metric: "reach,saved,shares,views" });
    for (const m of ins.data || []) {
      const v = m.values?.[0]?.value ?? m.total_value?.value;
      if (typeof v === "number") (metrics as Record<string, unknown>)[m.name] = v;
    }
  } catch (err) {
    // Insight metric names change between API versions; likes and comments are enough to learn from.
    console.warn(`[instagram] insights unavailable for ${mediaId}: ${(err as Error).message}`);
  }
  return metrics;
}
