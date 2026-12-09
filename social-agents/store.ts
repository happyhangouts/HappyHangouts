import { randomUUID } from "crypto";
import { cert, getApp, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";
import firebaseConfig from "../firebase-applet-config.json";
import { FALLBACK_CATEGORIES, type CategoryBrief } from "./brand";
import type { SocialBrief, SocialPost } from "./types";

export const POSTS = "social_posts";
export const RUNS = "social_runs";
export const BRIEFS = "social_briefs";

let app: App | null = null;
let db: Firestore | null = null;

function parseServiceAccount(raw: string) {
  const text = raw.trim().startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  return JSON.parse(text);
}

/** Firebase Admin with full Firestore + Storage access. Needs FIREBASE_SERVICE_ACCOUNT (JSON or base64 JSON). */
export function getAdmin() {
  if (app && db) return { app, db };
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set. The social agents need it to read and write drafts.");
  app = getApps().find((a) => a.name === "social-agents") ||
    initializeApp(
      {
        credential: cert(parseServiceAccount(raw)),
        projectId: firebaseConfig.projectId,
        storageBucket: firebaseConfig.storageBucket,
      },
      "social-agents",
    );
  db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
  return { app, db };
}

/** Auth-only Firebase app (token verification needs just the project id). */
export function getAuthApp() {
  return getApps().find((a) => a.name === "[DEFAULT]") ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
}

export async function loadCategories(): Promise<CategoryBrief[]> {
  try {
    const { db } = getAdmin();
    const snap = await db.collection("activity_categories").where("isActive", "==", true).get();
    const cats = snap.docs.map((d) => d.data() as CategoryBrief).filter((c) => c.categoryId && c.name);
    return cats.length ? cats : FALLBACK_CATEGORIES;
  } catch (err) {
    console.warn(`[store] using fallback categories: ${(err as Error).message}`);
    return FALLBACK_CATEGORIES;
  }
}

export async function listPosts(limit = 120): Promise<SocialPost[]> {
  const { db } = getAdmin();
  const snap = await db.collection(POSTS).orderBy("createdAt", "desc").limit(limit).get();
  return snap.docs.map((d) => d.data() as SocialPost);
}

export async function getPost(id: string): Promise<SocialPost | null> {
  const { db } = getAdmin();
  const snap = await db.collection(POSTS).doc(id).get();
  return snap.exists ? (snap.data() as SocialPost) : null;
}

export async function savePost(post: SocialPost) {
  const { db } = getAdmin();
  await db.collection(POSTS).doc(post.id).set(post);
}

export async function updatePost(id: string, patch: Partial<SocialPost>) {
  const { db } = getAdmin();
  await db.collection(POSTS).doc(id).set({ ...patch, updatedAt: new Date().toISOString() }, { merge: true });
}

export async function listOpenBriefs(): Promise<SocialBrief[]> {
  const { db } = getAdmin();
  const snap = await db.collection(BRIEFS).where("status", "==", "open").get();
  return snap.docs.map((d) => d.data() as SocialBrief);
}

export async function listBriefs(limit = 30): Promise<SocialBrief[]> {
  const { db } = getAdmin();
  const snap = await db.collection(BRIEFS).orderBy("createdAt", "desc").limit(limit).get();
  return snap.docs.map((d) => d.data() as SocialBrief);
}

export async function addBrief(text: string, createdBy?: string) {
  const { db } = getAdmin();
  const brief: SocialBrief = { id: randomUUID(), text: text.slice(0, 600), status: "open", createdBy, createdAt: new Date().toISOString() };
  await db.collection(BRIEFS).doc(brief.id).set(brief);
  return brief;
}

export async function markBriefsUsed(ids: string[], runId: string) {
  const { db } = getAdmin();
  await Promise.all(ids.map((id) => db.collection(BRIEFS).doc(id).set({ status: "used", usedInRun: runId }, { merge: true })));
}

export async function saveRun(runId: string, data: Record<string, unknown>) {
  const { db } = getAdmin();
  await db.collection(RUNS).doc(runId).set({ runId, ...data }, { merge: true });
}

export async function latestRun() {
  const { db } = getAdmin();
  const snap = await db.collection(RUNS).orderBy("startedAt", "desc").limit(1).get();
  return snap.empty ? null : snap.docs[0].data();
}

export async function isAdminUid(uid: string) {
  const { db } = getAdmin();
  const snap = await db.collection("admins").doc(uid).get();
  return snap.exists;
}

/** Uploads to Firebase Storage and returns a public download URL (token-based, works with Instagram's fetcher). */
export async function uploadImage(path: string, data: Buffer, contentType: string) {
  const { app } = getAdmin();
  const bucket = getStorage(app).bucket();
  const token = randomUUID();
  await bucket.file(path).save(data, {
    contentType,
    resumable: false,
    metadata: { metadata: { firebaseStorageDownloadTokens: token } },
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}
