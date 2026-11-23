import {
  Timestamp,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  FIELD_LIMITS,
  OperationType,
  clampString,
  db,
  handleFirestoreError,
  normalizeDocId,
} from "./firebase";

export type ReportReason =
  | "inappropriate_content"
  | "misleading_details"
  | "unsafe_venue"
  | "harassment_spam"
  | "other";

export type ReportStatus = "open" | "reviewing" | "resolved" | "dismissed";

export const REPORT_REASON_OPTIONS: {
  id: ReportReason;
  label: string;
  description: string;
}[] = [
  {
    id: "inappropriate_content",
    label: "Inappropriate or offensive content",
    description: "Text, title, or photo violates Happy Hangouts community standards.",
  },
  {
    id: "misleading_details",
    label: "Misleading or inaccurate details",
    description: "Activity description, slot, or location appears false or spam.",
  },
  {
    id: "unsafe_venue",
    label: "Unsafe or non-public venue",
    description: "Venue listed is private, closed, or unsuitable for public meetups.",
  },
  {
    id: "harassment_spam",
    label: "Harassment, solicitation, or scam",
    description: "Suspicious behavior, solicitation, or breach of member safety.",
  },
  {
    id: "other",
    label: "Other safety concern",
    description: "Something else our safety moderation team should inspect.",
  },
];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  inappropriate_content: "Inappropriate Content",
  misleading_details: "Misleading Details",
  unsafe_venue: "Unsafe / Non-Public Venue",
  harassment_spam: "Harassment / Spam",
  other: "Other Safety Concern",
};

export interface ContentReportRecord {
  reportId: string;
  experienceId: string;
  experienceTitle: string;
  partnerName: string;
  categoryLabel: string;
  city: "Gurugram" | "Delhi";
  reason: ReportReason;
  details?: string;
  reporterUid: string;
  reporterName: string;
  reporterEmail: string;
  status: ReportStatus;
  adminNotes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export async function createContentReportRecord(input: {
  experienceId: string;
  experienceTitle: string;
  partnerName: string;
  categoryLabel: string;
  city: "Gurugram" | "Delhi";
  reason: ReportReason;
  details?: string;
  reporterUid: string;
  reporterName: string;
  reporterEmail: string;
}): Promise<ContentReportRecord> {
  const reportId = normalizeDocId(
    `rep_${Date.now()}_${Math.floor(100 + Math.random() * 899)}`
  );
  const trimmedDetails = input.details
    ? clampString(input.details, FIELD_LIMITS.REPORT_DETAILS_MAX)
    : "";

  const basePayload = {
    reportId,
    experienceId: normalizeDocId(input.experienceId),
    experienceTitle: clampString(input.experienceTitle, FIELD_LIMITS.EXPERIENCE_MAX) || "Experience",
    partnerName: clampString(input.partnerName, FIELD_LIMITS.NAME_MAX) || "Host",
    categoryLabel: clampString(input.categoryLabel, FIELD_LIMITS.CATEGORY_MAX) || "Activity",
    city: input.city,
    reason: input.reason,
    ...(trimmedDetails ? { details: trimmedDetails } : {}),
    reporterUid: normalizeDocId(input.reporterUid),
    reporterName: clampString(input.reporterName, FIELD_LIMITS.NAME_MAX) || "Member",
    reporterEmail: clampString(input.reporterEmail, FIELD_LIMITS.EMAIL_MAX) || "member@happyhangouts.life",
    status: "open" as ReportStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `reports/${reportId}`;
  try {
    await setDoc(doc(db, "reports", reportId), basePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...basePayload,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
}

export async function updateContentReportStatus(
  reportId: string,
  status: ReportStatus,
  adminNotes?: string
) {
  const path = `reports/${reportId}`;
  const updateData: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (adminNotes !== undefined) {
    const cleaned = clampString(adminNotes, FIELD_LIMITS.ADMIN_NOTES_MAX);
    if (cleaned) {
      updateData.adminNotes = cleaned;
    }
  }
  try {
    await updateDoc(doc(db, "reports", reportId), updateData);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
