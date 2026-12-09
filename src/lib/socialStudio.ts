import { auth } from "./firebase";
import { safeParseJsonResponse } from "./http";
import type { SocialBrief, SocialPost } from "../../social-agents/types";

export type { SocialBrief, SocialPost };

export interface SocialStudioState {
  posts: SocialPost[];
  briefs: SocialBrief[];
  lastRun: { runId: string; startedAt: string; finishedAt?: string; status: string; weekTheme?: string; errors?: string[] } | null;
  instagramConnected: boolean;
  canTriggerRun: boolean;
}

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in as an admin first.");
  const token = await user.getIdToken();
  const res = await fetch("/api/social-studio", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ action, ...payload }),
  });
  const parsed = await safeParseJsonResponse<T & { error?: string }>(res);
  if (!parsed.ok || !parsed.data) {
    throw new Error(parsed.data?.error || parsed.errorMessage || `Social Studio request failed (HTTP ${parsed.status}).`);
  }
  return parsed.data;
}

export const socialStudio = {
  list: () => call<SocialStudioState>("list"),
  update: (id: string, patch: Partial<SocialPost>) => call<{ post: SocialPost }>("update", { id, patch }),
  publishInstagram: (id: string) => call<{ post: SocialPost }>("publish_instagram", { id }),
  markPublished: (id: string, permalink: string, igMediaId?: string) =>
    call<{ post: SocialPost }>("mark_published", { id, permalink, igMediaId }),
  addBrief: (text: string) => call<{ brief: SocialBrief }>("add_brief", { text }),
  runNow: (brief?: string) => call<{ ok: boolean }>("run_now", { brief }),
};
