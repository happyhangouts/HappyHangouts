import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  FIELD_LIMITS,
  OperationType,
  clampString,
  db,
  handleFirestoreError,
  normalizeDocId,
} from "./firebase";
import {
  ActivityCategoryId,
  GovtIdType,
  UserGender,
  UserProfile,
} from "../contexts/AuthContext";

export type PartnerVerificationStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "suspended";

export type AvailabilitySlotStatus = "AVAILABLE" | "HELD" | "BOOKED" | "BLOCKED";

export interface PartnerProfileRecord {
  partnerId: string;
  uid: string;
  displayName: string;
  gender: UserGender;
  city: "Gurugram" | "Delhi";
  hubs: string[];
  bio?: string;
  avatarUrl?: string;
  categoryIds: string[];
  activities: string[];
  skills: string[];
  pricing30mInr: number;
  pricing1hInr: number;
  pricing2hInr: number;
  pricing3hInr?: number;
  womenOnlyEligible: boolean;
  verificationStatus: PartnerVerificationStatus;
  ratingAvg: number;
  reviewCount: number;
  completedCount: number;
  lastReviewId?: string;
  isActive: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PartnerPrivateDetailsRecord {
  uid: string;
  phone: string;
  email: string;
  govtIdType?: GovtIdType;
  govtIdLast4?: string;
  emergencyContact?: string;
  verificationDocPaths: string[];
  upiId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PartnerAvailabilitySlotRecord {
  slotId: string;
  partnerId: string;
  partnerUid: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  endTime: string; // HH:MM
  timezone: string;
  isRecurring: boolean;
  dayOfWeek?: string;
  status: AvailabilitySlotStatus;
  heldByRequestId?: string;
  bookingId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const TIME_REGEX = /^[0-9]{2}:[0-9]{2}$/;

const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

function mapLegacyActivityCategory(categoryIds: string[]): ActivityCategoryId {
  const allowed: ActivityCategoryId[] = [
    "running",
    "rackets",
    "hike",
    "games_cafe",
    "photowalk",
  ];
  const matched = categoryIds.find((c) => allowed.includes(c as ActivityCategoryId));
  return (matched as ActivityCategoryId) || "rackets";
}

export function subscribeMyPartnerProfile(
  uid: string,
  onData: (profile: PartnerProfileRecord | null) => void
) {
  const q = query(collection(db, "partner_profiles"), where("uid", "==", uid));
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty) {
        onData(null);
      } else {
        onData(snap.docs[0].data() as PartnerProfileRecord);
      }
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "partner_profiles")
  );
}

export function subscribePartnerPrivateDetails(
  partnerId: string,
  onData: (details: PartnerPrivateDetailsRecord | null) => void
) {
  const path = `partner_profiles/${partnerId}/private/kyc`;
  return onSnapshot(
    doc(db, "partner_profiles", partnerId, "private", "kyc"),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
      } else {
        onData(snap.data() as PartnerPrivateDetailsRecord);
      }
    },
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribePartnerAvailability(
  partnerUid: string,
  onData: (slots: PartnerAvailabilitySlotRecord[]) => void
) {
  const q = query(
    collection(db, "partner_availability"),
    where("partnerUid", "==", partnerUid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as PartnerAvailabilitySlotRecord)
        .sort((a, b) => {
          const dateCmp = a.date.localeCompare(b.date);
          return dateCmp !== 0 ? dateCmp : a.startTime.localeCompare(b.startTime);
        });
      onData(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, "partner_availability")
  );
}

export interface SavePartnerApplicationInput {
  uid: string;
  displayName: string;
  gender: UserGender;
  city: "Gurugram" | "Delhi";
  hubs: string[];
  bio: string;
  avatarUrl?: string;
  categoryIds: string[];
  activities: string[];
  skills: string[];
  pricing30mInr: number;
  pricing1hInr: number;
  pricing2hInr: number;
  pricing3hInr?: number;
  isActive: boolean;
  // Private KYC details
  phone: string;
  email: string;
  govtIdType: GovtIdType;
  govtIdLast4: string;
  verificationDocPaths: string[];
  upiId: string;
  emergencyContact?: string;
  existingPartnerProfile?: PartnerProfileRecord | null;
  existingPrivateDetails?: PartnerPrivateDetailsRecord | null;
  existingUserProfile?: UserProfile | null;
}

export async function savePartnerApplication(
  input: SavePartnerApplicationInput
): Promise<{ partnerId: string; verificationStatus: PartnerVerificationStatus }> {
  const partnerId =
    input.existingPartnerProfile?.partnerId ||
    normalizeDocId(`partner_${input.uid}`);

  const cleanDisplayName = clampString(input.displayName, FIELD_LIMITS.NAME_MAX);
  if (cleanDisplayName.length < 2) {
    throw new Error("Display name must be at least 2 characters.");
  }

  const cleanHubs = input.hubs
    .map((h) => clampString(h, FIELD_LIMITS.HUB_MAX))
    .filter((h) => h.length >= 2)
    .slice(0, 8);
  if (cleanHubs.length === 0) {
    throw new Error("Please select or add at least one public meetup hub.");
  }

  const cleanCategories = input.categoryIds
    .map((c) => normalizeDocId(c).slice(0, 64))
    .filter(Boolean)
    .slice(0, 8);
  if (cleanCategories.length === 0) {
    throw new Error("Please select at least one experience category.");
  }

  const cleanActivities = input.activities
    .map((a) => clampString(a, FIELD_LIMITS.EXPERIENCE_MAX))
    .filter((a) => a.length >= 3)
    .slice(0, 10);
  if (cleanActivities.length === 0) {
    throw new Error("Please add at least one hosted activity title.");
  }

  const cleanSkills = input.skills
    .map((s) => clampString(s, 80))
    .filter((s) => s.length >= 2)
    .slice(0, 10);

  const p30 = Math.max(0, Math.min(50000, Math.round(Number(input.pricing30mInr) || 0)));
  const p60 = Math.max(0, Math.min(50000, Math.round(Number(input.pricing1hInr) || 0)));
  const p120 = Math.max(0, Math.min(100000, Math.round(Number(input.pricing2hInr) || 0)));
  const p180Default = p120 > 0 ? p120 + p60 : Math.round(p60 * 3);
  const p180 = Math.max(
    0,
    Math.min(150000, Math.round(Number(input.pricing3hInr ?? p180Default) || 0))
  );

  const cleanPhone = input.phone.replace(/[^\d+]/g, "").slice(0, FIELD_LIMITS.PHONE_MAX);
  if (cleanPhone.length < 10) {
    throw new Error("Please enter a valid 10-digit WhatsApp/mobile number.");
  }

  const cleanEmail = clampString(input.email, FIELD_LIMITS.EMAIL_MAX);
  if (cleanEmail.length < 5 || !cleanEmail.includes("@")) {
    throw new Error("Please enter a valid email address.");
  }

  const cleanLast4 = input.govtIdLast4.replace(/\D/g, "").slice(0, 4);
  if (!FIELD_LIMITS.LAST4_REGEX.test(cleanLast4)) {
    throw new Error("Please enter the last 4 digits of your Government ID.");
  }

  const cleanDocPaths = input.verificationDocPaths
    .map((p) => clampString(p, FIELD_LIMITS.STORAGE_PATH_MAX))
    .filter(Boolean)
    .slice(0, 5);

  const cleanUpi = clampString(input.upiId, FIELD_LIMITS.UPI_MAX);
  const cleanBio = clampString(input.bio, FIELD_LIMITS.PARTNER_BIO_MAX);
  const cleanAvatar = input.avatarUrl
    ? clampString(input.avatarUrl, FIELD_LIMITS.AVATAR_URL_MAX)
    : undefined;

  const inheritedUserVerified = Boolean(input.existingUserProfile?.kycVerified);
  const currentStatus: PartnerVerificationStatus =
    input.existingPartnerProfile?.verificationStatus === "approved" ||
    inheritedUserVerified
      ? "approved"
      : input.existingPartnerProfile?.verificationStatus || "pending";
  const safeIsActive =
    currentStatus === "approved"
      ? input.existingPartnerProfile
        ? Boolean(input.isActive)
        : true
      : false;

  const publicRef = doc(db, "partner_profiles", partnerId);
  const publicPath = `partner_profiles/${partnerId}`;

  try {
    if (input.existingPartnerProfile) {
      const updatePayload: Record<string, unknown> = {
        displayName: cleanDisplayName,
        city: input.city,
        hubs: cleanHubs,
        bio: cleanBio,
        categoryIds: cleanCategories,
        activities: cleanActivities,
        skills: cleanSkills,
        pricing30mInr: p30,
        pricing1hInr: p60,
        pricing2hInr: p120,
        pricing3hInr: p180,
        verificationStatus: currentStatus,
        isActive: safeIsActive,
        updatedAt: serverTimestamp(),
      };
      if (cleanAvatar !== undefined) {
        updatePayload.avatarUrl = cleanAvatar;
      }
      await updateDoc(publicRef, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        partnerId,
        uid: input.uid,
        displayName: cleanDisplayName,
        gender: input.gender,
        city: input.city,
        hubs: cleanHubs,
        bio: cleanBio,
        categoryIds: cleanCategories,
        activities: cleanActivities,
        skills: cleanSkills,
        pricing30mInr: p30,
        pricing1hInr: p60,
        pricing2hInr: p120,
        pricing3hInr: p180,
        womenOnlyEligible: input.gender === "female",
        verificationStatus: currentStatus,
        ratingAvg: 5.0,
        reviewCount: 0,
        completedCount: 0,
        isActive: safeIsActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanAvatar !== undefined) {
        createPayload.avatarUrl = cleanAvatar;
      }
      await setDoc(publicRef, createPayload);
    }
  } catch (err) {
    handleFirestoreError(
      err,
      input.existingPartnerProfile ? OperationType.UPDATE : OperationType.CREATE,
      publicPath
    );
  }

  const cleanEmergency =
    (input.emergencyContact || input.existingUserProfile?.emergencyContact || cleanPhone)
      .replace(/[^\d+]/g, "")
      .slice(0, FIELD_LIMITS.PHONE_MAX);

  const syncedDocPaths = Array.from(
    new Set([
      ...cleanDocPaths,
      ...(input.existingUserProfile?.kycDocPath
        ? [input.existingUserProfile.kycDocPath]
        : []),
    ])
  ).slice(0, 5);

  // Write strictly isolated private PII & KYC document paths after public profile exists
  const privateRef = doc(db, "partner_profiles", partnerId, "private", "kyc");
  const privatePath = `partner_profiles/${partnerId}/private/kyc`;
  try {
    const existingPrivSnap = input.existingPrivateDetails
      ? { exists: () => true }
      : await getDoc(privateRef);
    if (existingPrivSnap.exists()) {
      const privUpdate: Record<string, unknown> = {
        phone: cleanPhone,
        email: cleanEmail,
        govtIdType: input.govtIdType,
        govtIdLast4: cleanLast4,
        ...(cleanEmergency.length >= 10 ? { emergencyContact: cleanEmergency } : {}),
        verificationDocPaths: syncedDocPaths,
        updatedAt: serverTimestamp(),
      };
      if (cleanUpi) privUpdate.upiId = cleanUpi;
      await updateDoc(privateRef, privUpdate);
    } else {
      const privCreate: Record<string, unknown> = {
        uid: input.uid,
        phone: cleanPhone,
        email: cleanEmail,
        govtIdType: input.govtIdType,
        govtIdLast4: cleanLast4,
        ...(cleanEmergency.length >= 10 ? { emergencyContact: cleanEmergency } : {}),
        verificationDocPaths: syncedDocPaths,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanUpi) privCreate.upiId = cleanUpi;
      await setDoc(privateRef, privCreate);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }

  // Sync user record cleanly so KYC details and role stay unified across Seeker & Partner modes
  const userRef = doc(db, "users", input.uid);
  const userPath = `users/${input.uid}`;
  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const existingU = userSnap.data();
      const uUpdate: Record<string, unknown> = {
        role: "partner",
        name: cleanDisplayName,
        phone: cleanPhone,
        city: input.city,
        preferredHub: cleanHubs[0],
        govtIdType: input.govtIdType,
        govtIdLast4: cleanLast4,
        ...(cleanEmergency.length >= 10 ? { emergencyContact: cleanEmergency } : {}),
        ...(syncedDocPaths[0] ? { kycDocPath: syncedDocPaths[0] } : {}),
        ...(existingU?.kycVerified
          ? { kycStatus: "verified" }
          : !existingU?.kycStatus || existingU?.kycStatus === "not_started"
          ? { kycStatus: "pending" }
          : {}),
        interests: cleanActivities.slice(0, 5).map((a) => clampString(a, 60)),
        bio: clampString(cleanBio, FIELD_LIMITS.BIO_MAX),
        updatedAt: serverTimestamp(),
      };
      if (cleanUpi) uUpdate.upiId = cleanUpi;
      await updateDoc(userRef, uUpdate);
    } else {
      const uCreate: Record<string, unknown> = {
        uid: input.uid,
        role: "partner",
        name: cleanDisplayName,
        email: cleanEmail,
        phone: cleanPhone,
        gender: input.gender,
        city: input.city,
        preferredHub: cleanHubs[0],
        govtIdType: input.govtIdType,
        govtIdLast4: cleanLast4,
        emergencyContact: cleanEmergency.length >= 10 ? cleanEmergency : cleanPhone,
        ...(syncedDocPaths[0] ? { kycDocPath: syncedDocPaths[0] } : {}),
        interests: cleanActivities.slice(0, 5).map((a) => clampString(a, 60)),
        kycVerified: false,
        kycStatus: "pending",
        freeHangoutUsed: false,
        bio: clampString(cleanBio, FIELD_LIMITS.BIO_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanUpi) uCreate.upiId = cleanUpi;
      await setDoc(userRef, uCreate);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  // Also sync Seeker profile KYC record internally so Seeker <-> Partner share 1 KYC
  try {
    const seekerRef = doc(db, "seeker_profiles", input.uid);
    const seekerSnap = await getDoc(seekerRef);
    const syncedSeekerStatus = currentStatus === "approved" ? "verified" : "pending";
    if (seekerSnap.exists()) {
      await updateDoc(seekerRef, {
        govtIdType: input.govtIdType,
        govtIdLast4: cleanLast4,
        ...(cleanEmergency.length >= 10 ? { emergencyContact: cleanEmergency } : {}),
        ...(syncedDocPaths[0] ? { kycDocumentPath: syncedDocPaths[0] } : {}),
        ...(seekerSnap.data()?.kycStatus === "verified" || currentStatus === "approved"
          ? { kycStatus: "verified" }
          : seekerSnap.data()?.kycStatus === "not_started"
          ? { kycStatus: "pending" }
          : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(seekerRef, {
        uid: input.uid,
        fullName: cleanDisplayName,
        gender: input.gender,
        city: input.city,
        preferredHubs: cleanHubs,
        interests: cleanActivities.slice(0, 5).map((a) => clampString(a, 60)),
        govtIdType: input.govtIdType,
        govtIdLast4: cleanLast4,
        emergencyContact: cleanEmergency.length >= 10 ? cleanEmergency : cleanPhone,
        ...(syncedDocPaths[0] ? { kycDocumentPath: syncedDocPaths[0] } : {}),
        kycStatus: syncedSeekerStatus,
        womenOnlyPreferenceDefault: input.gender === "female",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking sync to seeker_profiles
  }

  // Sync legacy operational /partners roster for backwards compatibility with existing booking queries
  const legacyRef = doc(db, "partners", partnerId);
  const legacyPath = `partners/${partnerId}`;
  try {
    const legacySnap = await getDoc(legacyRef);
    const legacySlots = cleanActivities.slice(0, 5).map((a) => clampString(a, 60));
    const legacyKycStatus = currentStatus === "approved" ? "verified" : "pending";
    if (legacySnap.exists()) {
      await updateDoc(legacyRef, {
        hub: cleanHubs[0],
        experienceTitle: cleanActivities[0],
        bio: clampString(cleanBio, FIELD_LIMITS.BIO_MAX),
        availableSlots: legacySlots,
        active: safeIsActive,
        upiHandleMasked: cleanUpi,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(legacyRef, {
        partnerId,
        ownerUid: input.uid,
        displayName: cleanDisplayName,
        gender: input.gender,
        city: input.city,
        hub: cleanHubs[0],
        activityCategory: mapLegacyActivityCategory(cleanCategories),
        experienceTitle: cleanActivities[0],
        bio: clampString(cleanBio, FIELD_LIMITS.BIO_MAX),
        rating: 5.0,
        totalSessions: 0,
        womenOnlyEligible: input.gender === "female",
        kycStatus: legacyKycStatus,
        active: safeIsActive,
        availableSlots: legacySlots,
        upiHandleMasked: cleanUpi,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, legacyPath);
  }

  return { partnerId, verificationStatus: currentStatus };
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function doSlotsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  const s1 = parseMinutes(aStart);
  const e1 = parseMinutes(aEnd);
  const s2 = parseMinutes(bStart);
  const e2 = parseMinutes(bEnd);
  return s1 < e2 && s2 < e1;
}

export function getDayOfWeekLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return DAY_NAMES[dt.getDay()] || "Day";
}

export async function createAvailabilitySlot(input: {
  partnerId: string;
  partnerUid: string;
  date: string;
  startTime: string;
  endTime: string;
  isRecurring: boolean;
  status: "AVAILABLE" | "BLOCKED";
  existingSlots: PartnerAvailabilitySlotRecord[];
}): Promise<PartnerAvailabilitySlotRecord> {
  if (!DATE_REGEX.test(input.date)) {
    throw new Error("Date must be in YYYY-MM-DD format.");
  }
  if (!TIME_REGEX.test(input.startTime) || !TIME_REGEX.test(input.endTime)) {
    throw new Error("Start and end times must be in HH:MM format.");
  }
  if (parseMinutes(input.startTime) >= parseMinutes(input.endTime)) {
    throw new Error("End time must be after start time.");
  }

  const sameDayConflict = input.existingSlots.find(
    (s) =>
      s.date === input.date &&
      doSlotsOverlap(s.startTime, s.endTime, input.startTime, input.endTime)
  );
  if (sameDayConflict) {
    throw new Error(
      `Overlaps with existing slot on ${input.date} (${sameDayConflict.startTime}–${sameDayConflict.endTime}).`
    );
  }

  const slotId = normalizeDocId(
    `slot_${input.partnerId}_${input.date}_${input.startTime.replace(":", "")}`
  );
  const dayOfWeek = getDayOfWeekLabel(input.date);

  const payload = {
    slotId,
    partnerId: normalizeDocId(input.partnerId),
    partnerUid: normalizeDocId(input.partnerUid),
    date: input.date,
    startTime: input.startTime,
    endTime: input.endTime,
    timezone: "Asia/Kolkata",
    isRecurring: Boolean(input.isRecurring),
    dayOfWeek,
    status: input.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, "partner_availability", slotId), payload);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `partner_availability/${slotId}`
    );
  }

  return {
    ...payload,
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
}

export async function generateRecurringAvailabilitySlots(input: {
  partnerId: string;
  partnerUid: string;
  selectedDays: number[]; // 0=Sun..6=Sat
  startTime: string;
  endTime: string;
  weeksAhead: number;
  existingSlots: PartnerAvailabilitySlotRecord[];
}): Promise<{ createdCount: number; skippedCount: number }> {
  if (input.selectedDays.length === 0) {
    throw new Error("Select at least one weekday to generate recurring slots.");
  }
  if (!TIME_REGEX.test(input.startTime) || !TIME_REGEX.test(input.endTime)) {
    throw new Error("Start and end times must be in HH:MM format.");
  }
  if (parseMinutes(input.startTime) >= parseMinutes(input.endTime)) {
    throw new Error("End time must be after start time.");
  }

  const totalDays = Math.min(28, Math.max(7, input.weeksAhead * 7));
  const today = new Date();
  let createdCount = 0;
  let skippedCount = 0;

  for (let offset = 0; offset < totalDays; offset += 1) {
    const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
    if (!input.selectedDays.includes(dt.getDay())) continue;

    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, "0");
    const dd = String(dt.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}-${mm}-${dd}`;

    const hasConflict = input.existingSlots.some(
      (s) =>
        s.date === dateStr &&
        doSlotsOverlap(s.startTime, s.endTime, input.startTime, input.endTime)
    );
    if (hasConflict) {
      skippedCount += 1;
      continue;
    }

    const slotId = normalizeDocId(
      `slot_${input.partnerId}_${dateStr}_${input.startTime.replace(":", "")}`
    );
    try {
      await setDoc(doc(db, "partner_availability", slotId), {
        slotId,
        partnerId: normalizeDocId(input.partnerId),
        partnerUid: normalizeDocId(input.partnerUid),
        date: dateStr,
        startTime: input.startTime,
        endTime: input.endTime,
        timezone: "Asia/Kolkata",
        isRecurring: true,
        dayOfWeek: DAY_NAMES[dt.getDay()],
        status: "AVAILABLE",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      createdCount += 1;
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.CREATE,
        `partner_availability/${slotId}`
      );
    }
  }

  return { createdCount, skippedCount };
}

export async function toggleAvailabilitySlotStatus(
  slot: PartnerAvailabilitySlotRecord
): Promise<void> {
  if (slot.status !== "AVAILABLE" && slot.status !== "BLOCKED") {
    throw new Error("Held or booked slots cannot be modified directly.");
  }
  const nextStatus: "AVAILABLE" | "BLOCKED" =
    slot.status === "AVAILABLE" ? "BLOCKED" : "AVAILABLE";
  try {
    await updateDoc(doc(db, "partner_availability", slot.slotId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `partner_availability/${slot.slotId}`
    );
  }
}

export async function deleteAvailabilitySlot(
  slot: PartnerAvailabilitySlotRecord
): Promise<void> {
  if (slot.status !== "AVAILABLE" && slot.status !== "BLOCKED") {
    throw new Error("Held or booked slots cannot be deleted.");
  }
  try {
    await deleteDoc(doc(db, "partner_availability", slot.slotId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `partner_availability/${slot.slotId}`
    );
  }
}
