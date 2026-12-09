export type Platform = "instagram" | "youtube_shorts";
export type PostFormat = "reel" | "carousel" | "single_image" | "short";
export type PostStatus = "draft" | "needs_attention" | "approved" | "published" | "rejected";

export interface PlanItem {
  platform: Platform;
  format: PostFormat;
  pillar: string;
  categoryId: string;
  topic: string;
  angle: string;
  goal: string;
  scheduledFor: string; // ISO date-time, IST intent
  briefId?: string;
}

export interface Slide {
  heading: string;
  body: string;
}

export interface ScriptBeat {
  time: string; // e.g. "0-2s"
  visual: string;
  voiceover: string;
  onScreenText: string;
}

export interface PostCopy {
  hook: string;
  caption: string;
  hashtags: string[];
  coverText: string;
  slides: Slide[]; // carousel only
  script: ScriptBeat[]; // reel / short
  title: string; // shorts only
  description: string; // shorts only
  tags: string[]; // shorts only
  imagePrompt: string;
}

export interface ReviewResult {
  score: number; // 1-10
  verdict: "pass" | "revise" | "block";
  issues: string[];
  revised: PostCopy;
}

export interface PostMetrics {
  likes?: number;
  comments?: number;
  reach?: number;
  saved?: number;
  shares?: number;
  views?: number;
  fetchedAt?: string;
}

export interface SocialPost extends PlanItem, PostCopy {
  id: string;
  runId: string;
  status: PostStatus;
  review: { score: number; verdict: string; issues: string[] };
  imageUrl?: string;
  imagePath?: string;
  igMediaId?: string;
  permalink?: string;
  metrics?: PostMetrics;
  adminNote?: string;
  approvedBy?: string;
  publishedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SocialBrief {
  id: string;
  text: string;
  status: "open" | "used";
  createdBy?: string;
  createdAt: string;
  usedInRun?: string;
}

/** The model interface the agents use. Injected so the pipeline can be tested without API calls. */
export interface LLM {
  json<T>(args: { system: string; prompt: string; schema: object; temperature?: number }): Promise<T>;
  image(prompt: string, aspectRatio: string): Promise<{ data: Buffer; mimeType: string } | null>;
}
