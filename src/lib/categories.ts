import {
  Timestamp,
  collection,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "firebase/firestore";
import { OperationType, clampString, db, handleFirestoreError, normalizeDocId } from "./firebase";

export interface ActivityCategoryRecord {
  categoryId: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  imageUrl?: string;
  baseMinPriceInr: number;
  isActive: boolean;
  sortOrder: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const DEFAULT_ACTIVITY_CATEGORIES: Omit<ActivityCategoryRecord, "createdAt" | "updatedAt">[] = [
  {
    categoryId: "running",
    name: "Running Buddy",
    slug: "running",
    description: "Structured dawn 5K loops, park pacing, and post-run mobility across Delhi & Gurugram.",
    icon: "🏃",
    baseMinPriceInr: 199,
    isActive: true,
    sortOrder: 1,
  },
  {
    categoryId: "rackets",
    name: "Pickleball & Badminton",
    slug: "rackets",
    description: "Evening court rallies and doubles sessions at Siri Fort and Sector 29 courts.",
    icon: "🏸",
    baseMinPriceInr: 399,
    isActive: true,
    sortOrder: 2,
  },
  {
    categoryId: "hike",
    name: "Weekend Hike",
    slug: "hike",
    description: "Morning Aravalli ridge walks and Sanjay Van botanical trail sessions.",
    icon: "🥾",
    baseMinPriceInr: 449,
    isActive: true,
    sortOrder: 3,
  },
  {
    categoryId: "games_cafe",
    name: "Chess & Café Games",
    slug: "games_cafe",
    description: "Relaxed tabletop strategy, rapid chess, and specialty chai at 32nd Avenue or Khan Market.",
    icon: "♟️",
    baseMinPriceInr: 279,
    isActive: true,
    sortOrder: 4,
  },
  {
    categoryId: "photowalk",
    name: "Sunday Photo Walk",
    slug: "photowalk",
    description: "Golden-hour architectural walks through Sunder Nursery and Lodhi Art District.",
    icon: "📷",
    baseMinPriceInr: 249,
    isActive: true,
    sortOrder: 5,
  },
  {
    categoryId: "events_plusone",
    name: "Festive & Gala Plus-One",
    slug: "events_plusone",
    description: "Warm, articulate companions for weddings, receptions, sangeets, gallery nights, and concerts.",
    icon: "🎊",
    baseMinPriceInr: 399,
    isActive: true,
    sortOrder: 6,
  },
  {
    categoryId: "founder_jam",
    name: "Venture Jam & Idea Lab",
    slug: "founder_jam",
    description: "Sharp peer soundboards for startup brainstorming, pitch critiques, and café strategy sessions.",
    icon: "💡",
    baseMinPriceInr: 279,
    isActive: true,
    sortOrder: 7,
  },
];

export function subscribeActivityCategories(
  onData: (items: ActivityCategoryRecord[]) => void,
  includeInactive = false
) {
  const colRef = collection(db, "activity_categories");
  const q = includeInactive
    ? query(colRef, orderBy("sortOrder", "asc"))
    : query(colRef, where("isActive", "==", true), orderBy("sortOrder", "asc"));

  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(DEFAULT_ACTIVITY_CATEGORIES);
      } else {
        onData(snap.docs.map((d) => d.data() as ActivityCategoryRecord));
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, "activity_categories");
    }
  );
}

/**
 * Seeds default activity categories into Firestore (Admin-only per firestore.rules).
 */
export async function seedDefaultActivityCategories(): Promise<number> {
  const path = "activity_categories";
  try {
    const existingSnap = await getDocs(collection(db, path));
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    let written = 0;

    for (const cat of DEFAULT_ACTIVITY_CATEGORIES) {
      if (!existingIds.has(cat.categoryId)) {
        const cleanId = normalizeDocId(cat.categoryId);
        await setDoc(doc(db, path, cleanId), {
          categoryId: cleanId,
          name: clampString(cat.name, 80),
          slug: cat.slug,
          description: clampString(cat.description, 240),
          icon: clampString(cat.icon, 24),
          baseMinPriceInr: cat.baseMinPriceInr,
          isActive: cat.isActive,
          sortOrder: cat.sortOrder,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        written += 1;
      }
    }
    return written;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertActivityCategoryByAdmin(input: {
  categoryId?: string;
  name: string;
  slug: string;
  description: string;
  icon: string;
  baseMinPriceInr: number;
  sortOrder: number;
  isActive: boolean;
}): Promise<string> {
  const cleanSlug = input.slug
    .toLowerCase()
    .replace(/[^a-z0-9_\-]/g, "_")
    .slice(0, 64);
  const categoryId = normalizeDocId(input.categoryId || cleanSlug);
  const path = `activity_categories/${categoryId}`;
  try {
    const existingSnap = await getDocs(
      query(collection(db, "activity_categories"), where("categoryId", "==", categoryId))
    );
    const createdAt = existingSnap.empty
      ? serverTimestamp()
      : existingSnap.docs[0].data()?.createdAt || serverTimestamp();

    await setDoc(doc(db, "activity_categories", categoryId), {
      categoryId,
      name: clampString(input.name, 80),
      slug: cleanSlug.length >= 2 ? cleanSlug : categoryId.toLowerCase(),
      description: clampString(input.description, 240),
      icon: clampString(input.icon || "✨", 24),
      baseMinPriceInr: Math.max(0, Math.round(Number(input.baseMinPriceInr) || 99)),
      isActive: Boolean(input.isActive),
      sortOrder: Math.max(0, Math.min(1000, Math.round(Number(input.sortOrder) || 10))),
      createdAt,
      updatedAt: serverTimestamp(),
    });
    return categoryId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

