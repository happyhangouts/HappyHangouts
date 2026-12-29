import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
} from "firebase/auth";
import { getFirestore, doc, getDocFromServer } from "firebase/firestore";
import { getStorage } from "firebase/storage";
import firebaseConfig from "../../firebase-applet-config.json";

export const OFFICIAL_PHONE = "7217813236";
export const OFFICIAL_WHATSAPP_PHONE = "917217813236";
export const OFFICIAL_EMAIL = "happyhangouts.life@gmail.com";
export const ADMIN_EMAIL = "happyhangouts.life@gmail.com";
export const ADMIN_EMAILS = ["happyhangouts.life@gmail.com", "mubaarqaan@gmail.com"];

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Memory fallback is handled automatically by Firebase Auth in restricted contexts
});
export const storage = getStorage(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.addScope("email");
googleProvider.addScope("profile");
googleProvider.setCustomParameters({ prompt: "select_account" });

export function isEmbeddedInIframe(): boolean {
  try {
    return typeof window !== "undefined" && window.self !== window.top;
  } catch {
    return true;
  }
}

export function formatGoogleAuthError(err: unknown): {
  code: string;
  message: string;
  showNewTabOption: boolean;
  unauthorizedHost?: string;
  firebaseSettingsUrl?: string;
} {
  const anyErr = err as { code?: string; message?: string } | null;
  const code = String(anyErr?.code || "");
  const rawMessage = String(anyErr?.message || "");
  const combined = `${code} ${rawMessage}`.toLowerCase();
  const inIframe = isEmbeddedInIframe();
  const host = typeof window !== "undefined" ? window.location.hostname : "this domain";

  if (combined.includes("popup-blocked")) {
    return {
      code: code || "auth/popup-blocked",
      message: inIframe
        ? "Your browser blocked the Google Sign-In popup inside the preview frame. Allow popups for this site or open in a new tab to sign in."
        : "Your browser blocked the Google Sign-In popup. Allow popups for this site and try again.",
      showNewTabOption: inIframe,
    };
  }
  if (combined.includes("popup-closed-by-user") || combined.includes("cancelled-popup-request")) {
    return {
      code: code || "auth/popup-closed-by-user",
      message: inIframe
        ? "Google sign-in popup closed before completing. Try again, allow popups, or open in a new tab to sign in."
        : "Google sign-in window closed before completing. Please try again.",
      showNewTabOption: inIframe,
    };
  }
  if (combined.includes("unauthorized-domain")) {
    return {
      code: "auth/unauthorized-domain",
      message: `Domain "${host}" is not listed in Firebase Authentication → Settings → Authorized domains. Add "${host}" there (one-time setup for custom/Netlify domains) or sign in with Email/Password below.`,
      showNewTabOption: false,
      unauthorizedHost: host,
      firebaseSettingsUrl: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`,
    };
  }
  if (combined.includes("operation-not-allowed")) {
    return {
      code: "auth/operation-not-allowed",
      message:
        "Google Sign-In is currently disabled in Firebase Console (Authentication → Sign-in method → Google). Enable it or sign in with Email/Password.",
      showNewTabOption: false,
    };
  }
  if (combined.includes("account-exists-with-different-credential")) {
    return {
      code: "auth/account-exists-with-different-credential",
      message:
        "An account with this email already exists with a password. Sign in using your email and password below.",
      showNewTabOption: false,
    };
  }
  if (combined.includes("network-request-failed")) {
    return {
      code: "auth/network-request-failed",
      message: "Network connection interrupted during Google Sign-In. Please check your connection and try again.",
      showNewTabOption: false,
    };
  }
  if (combined.includes("internal-error")) {
    return {
      code: "auth/internal-error",
      message: inIframe
        ? "Browser privacy settings blocked the Google Sign-In popup in this frame. Open in a new tab to sign in with Google."
        : "Google Sign-In hit a browser storage or cookie block. Please allow cookies for accounts.google.com and try again.",
      showNewTabOption: inIframe,
    };
  }

  return {
    code: code || "auth/unknown",
    message: rawMessage || "Google sign-in could not complete. Please try again.",
    showNewTabOption: inIframe,
  };
}

// Startup connectivity verification per firebase-integration-rpc reference
async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Strict volumetric bounds synced with firebase-blueprint.json & firestore.rules
export const FIELD_LIMITS = {
  NAME_MAX: 100,
  EMAIL_MAX: 120,
  PHONE_MAX: 20,
  HUB_MAX: 120,
  BIO_MAX: 300,
  SEEKER_BIO_MAX: 400,
  PARTNER_BIO_MAX: 500,
  UPI_MAX: 80,
  EXPERIENCE_MAX: 140,
  VENUE_MAX: 160,
  CANCEL_REASON_MAX: 200,
  CATEGORY_MAX: 80,
  CATEGORY_DESC_MAX: 240,
  REPORT_DETAILS_MAX: 500,
  ADMIN_NOTES_MAX: 300,
  AVATAR_URL_MAX: 500,
  STORAGE_PATH_MAX: 300,
  REVIEW_COMMENT_MAX: 500,
  NOTIF_TITLE_MAX: 120,
  NOTIF_BODY_MAX: 400,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
  SLUG_REGEX: /^[a-z0-9_\-]+$/,
  LAST4_REGEX: /^[0-9]{4}$/,
};

export function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function normalizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, "_").slice(0, 120);
  return cleaned.length >= 2 ? cleaned : `id_${Date.now()}`;
}

export type DurationKey = string;

export const MIN_DURATION_MINUTES = 30;
export const MAX_DURATION_MINUTES = 480;
export const DURATION_STEP_MINUTES = 30;

export function clampDurationMinutes(minutes: number): number {
  const numeric = Number(minutes);
  if (!Number.isFinite(numeric)) return MIN_DURATION_MINUTES;
  const snapped = Math.round(numeric / DURATION_STEP_MINUTES) * DURATION_STEP_MINUTES;
  return Math.max(MIN_DURATION_MINUTES, Math.min(MAX_DURATION_MINUTES, snapped));
}

export function minutesToDurationKey(minutes: number): DurationKey {
  const safe = clampDurationMinutes(minutes);
  if (safe === 30) return "30m";
  if (safe % 60 === 0) return `${safe / 60}h`;
  return `${safe}m`;
}

export function durationKeyToMinutes(durationKeyOrMinutes: DurationKey | number): number {
  if (typeof durationKeyOrMinutes === "number") {
    return clampDurationMinutes(durationKeyOrMinutes);
  }
  const clean = String(durationKeyOrMinutes || "").trim().toLowerCase();
  const hourMatch = clean.match(/^(\d+)h$/);
  if (hourMatch) {
    return clampDurationMinutes(Number(hourMatch[1]) * 60);
  }
  const minMatch = clean.match(/^(\d+)m$/);
  if (minMatch) {
    return clampDurationMinutes(Number(minMatch[1]));
  }
  return MIN_DURATION_MINUTES;
}

export function formatDurationLabel(durationKeyOrMinutes: DurationKey | number): string {
  const mins = durationKeyToMinutes(durationKeyOrMinutes);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  const hrPart = hrs === 1 ? "1 hr" : `${hrs} hrs`;
  return rem === 0 ? hrPart : `${hrPart} ${rem} min`;
}

export function formatDurationCompact(durationKeyOrMinutes: DurationKey | number): string {
  const mins = durationKeyToMinutes(durationKeyOrMinutes);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

export const PLATFORM_FEE_RATE = 0.1;
export const GST_ON_PLATFORM_FEE_RATE = 0.18;

export const GST_PRICING_NOTE =
  "10% platform fee + 18% GST on platform fee added at checkout";

export function computePlatformFeeBreakdown(baseRateInr: number) {
  const safeBase = Math.max(0, Math.round(Number.isFinite(baseRateInr) ? baseRateInr : 0));
  const platformFeeBaseInr = Math.round(safeBase * PLATFORM_FEE_RATE);
  const gstOnPlatformFeeInr = Math.round(platformFeeBaseInr * GST_ON_PLATFORM_FEE_RATE);
  const platformFeeInr = platformFeeBaseInr + gstOnPlatformFeeInr;
  const partnerPayoutInr = safeBase;
  const totalPayableInr = partnerPayoutInr + platformFeeInr;
  return {
    baseRateInr: safeBase,
    partnerPayoutInr,
    platformFeeBaseInr,
    gstOnPlatformFeeInr,
    platformFeeInr,
    totalPayableInr,
  };
}

export function getPricingBreakdown(
  durationKeyOrMinutes: DurationKey | number,
  _isTrialEligible: boolean = false,
  customPriceInr?: number
) {
  const mins = durationKeyToMinutes(durationKeyOrMinutes);
  const durationKey = minutesToDurationKey(mins);
  const durationLabel = formatDurationLabel(mins);
  const halfHourBlocks = Math.max(1, Math.round(mins / 30));
  const defaultPrice = 199 * halfHourBlocks;
  const resolvedBaseRate =
    typeof customPriceInr === "number" && Number.isFinite(customPriceInr) && customPriceInr >= 0
      ? Math.round(customPriceInr)
      : defaultPrice;
  const ratePer30m = Math.round(resolvedBaseRate / halfHourBlocks);
  const feeSplit = computePlatformFeeBreakdown(resolvedBaseRate);
  return {
    durationMinutes: mins,
    durationKey,
    durationLabel,
    ratePer30mInr: ratePer30m,
    halfHourBlocks,
    gstNote: GST_PRICING_NOTE,
    standardPriceInr: feeSplit.baseRateInr,
    isFirstFreeApplied: false,
    chargedPriceInr: feeSplit.totalPayableInr,
    partnerPayoutInr: feeSplit.partnerPayoutInr,
    platformFeeBaseInr: feeSplit.platformFeeBaseInr,
    gstOnPlatformFeeInr: feeSplit.gstOnPlatformFeeInr,
    platformFeeInr: feeSplit.platformFeeInr,
  };
}
