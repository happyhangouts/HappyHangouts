import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  User,
  browserPopupRedirectResolver,
  createUserWithEmailAndPassword,
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  ADMIN_EMAILS,
  FIELD_LIMITS,
  OperationType,
  auth,
  clampString,
  db,
  googleProvider,
  handleFirestoreError,
  isEmbeddedInIframe,
  normalizeDocId,
} from "../lib/firebase";
import { safeFetchJson } from "../lib/http";

export type UserRole = "seeker" | "partner";
export type EffectiveRole = "guest" | "seeker" | "partner" | "admin";
export type PartnerApprovalStatus = "none" | "pending" | "verified" | "suspended";
export type UserGender = "female" | "male" | "other";
export type GovtIdType = "Aadhaar" | "PAN" | "Passport" | "Driving License";
export type ActivityCategoryId =
  | "running"
  | "rackets"
  | "hike"
  | "games_cafe"
  | "photowalk"
  | "events_plusone"
  | "founder_jam";

export type KycWorkflowStatus = "not_started" | "pending" | "verified" | "rejected";

export interface UserProfile {
  uid: string;
  role: UserRole;
  name: string;
  email: string;
  phone: string;
  gender: UserGender;
  city: "Gurugram" | "Delhi";
  preferredHub: string;
  govtIdType?: GovtIdType;
  govtIdLast4?: string;
  emergencyContact?: string;
  kycStatus?: KycWorkflowStatus;
  kycDocPath?: string;
  interests: string[];
  kycVerified: boolean;
  freeHangoutUsed: boolean;
  upiId?: string;
  bio?: string;
  suspended?: boolean;
  bluePoints?: number;
  lastBluePointsSessionId?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PartnerSignupExtra {
  activityCategory: ActivityCategoryId;
  experienceTitle: string;
  bio: string;
  upiHandleMasked: string;
  availableSlots: string[];
}

export interface ProfileFormSubmission {
  role: UserRole;
  name: string;
  email: string;
  phone: string;
  gender: UserGender;
  city: "Gurugram" | "Delhi";
  preferredHub: string;
  govtIdType?: GovtIdType;
  govtIdLast4?: string;
  emergencyContact?: string;
  interests: string[];
  partnerExtra?: PartnerSignupExtra;
}

export interface PostProfileKycSubmission {
  govtIdType: GovtIdType;
  govtIdLast4: string;
  emergencyContact: string;
  kycDocPath?: string;
}

export interface ServerSessionInfo {
  uid: string;
  email: string | null;
  emailVerified: boolean;
  isBootstrappedAdmin: boolean;
  provider: string;
  verifiedAt: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  authReady: boolean;
  isEmailVerified: boolean;
  isAdmin: boolean;
  effectiveRole: EffectiveRole;
  partnerStatus: PartnerApprovalStatus;
  serverSession: ServerSessionInfo | null;
  redirectError: unknown | null;
  clearRedirectError: () => void;
  getAuthHeaders: () => Promise<Record<string, string>>;
  signInWithGoogle: () => Promise<{
    user: User | null;
    profile: UserProfile | null;
    hasProfile: boolean;
    emailVerified: boolean;
    redirected?: boolean;
  }>;
  registerWithEmail: (input: {
    email: string;
    password: string;
    displayName: string;
  }) => Promise<{ user: User; emailVerified: boolean }>;
  signInWithEmail: (input: {
    email: string;
    password: string;
  }) => Promise<{ user: User; hasProfile: boolean; emailVerified: boolean }>;
  resendVerificationEmail: () => Promise<void>;
  refreshAuthUser: () => Promise<{ emailVerified: boolean; isAdmin: boolean }>;
  sendPasswordReset: (email: string) => Promise<void>;
  verifyAdminInviteCode: (inviteCode: string) => Promise<{ authorized: boolean; method?: string }>;
  saveProfileAfterAuth: (
    user: User,
    data: ProfileFormSubmission
  ) => Promise<UserProfile>;
  submitPostProfileKyc: (
    user: User,
    data: PostProfileKycSubmission
  ) => Promise<UserProfile>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [partnerStatus, setPartnerStatus] = useState<PartnerApprovalStatus>("none");
  const [adminDocActive, setAdminDocActive] = useState(false);
  const [inviteVerifiedAdmin, setInviteVerifiedAdmin] = useState(false);
  const [serverSession, setServerSession] = useState<ServerSessionInfo | null>(null);
  const [redirectError, setRedirectError] = useState<unknown | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const clearRedirectError = useCallback(() => setRedirectError(null), []);

  const isEmailVerified = Boolean(firebaseUser?.emailVerified);

  const isAdmin = Boolean(
    isEmailVerified &&
      (adminDocActive ||
        inviteVerifiedAdmin ||
        Boolean(serverSession?.isBootstrappedAdmin) ||
        (firebaseUser?.email && ADMIN_EMAILS.includes(firebaseUser.email.toLowerCase())))
  );

  const effectiveRole: EffectiveRole = !firebaseUser
    ? "guest"
    : isAdmin
    ? "admin"
    : userProfile?.role === "partner" || partnerStatus !== "none"
    ? "partner"
    : "seeker";

  const syncServerSession = useCallback(async (user: User, forceRefresh = false) => {
    try {
      const token = await user.getIdToken(forceRefresh);
      const res = await safeFetchJson<ServerSessionInfo>("/api/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok && res.data) {
        setServerSession(res.data);
        return res.data;
      }
      setServerSession(null);
      return null;
    } catch {
      setServerSession(null);
      return null;
    }
  }, []);

  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubPartner: (() => void) | null = null;
    let unsubAdmin: (() => void) | null = null;

    // Resolve any pending Google Sign-In redirect result (when top-level fallback was used)
    if (!isEmbeddedInIframe()) {
      getRedirectResult(auth, browserPopupRedirectResolver)
        .then(async (cred) => {
          if (!cred?.user) return;
          void syncServerSession(cred.user, false);
          try {
            const snap = await getDoc(doc(db, "users", cred.user.uid));
            if (snap.exists()) {
              setUserProfile(snap.data() as UserProfile);
            }
          } catch (err) {
            console.warn("Redirect profile lookup deferred to listener:", err);
          }
        })
        .catch((err) => {
          setRedirectError(err);
        });
    }

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setInviteVerifiedAdmin(false);

      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubPartner) {
        unsubPartner();
        unsubPartner = null;
      }
      if (unsubAdmin) {
        unsubAdmin();
        unsubAdmin = null;
      }

      if (!user) {
        setUserProfile(null);
        setPartnerStatus("none");
        setAdminDocActive(false);
        setServerSession(null);
        setAuthReady(true);
        return;
      }

      syncServerSession(user, false);

      const userPath = `users/${user.uid}`;
      unsubProfile = onSnapshot(
        doc(db, "users", user.uid),
        (snap) => {
          if (snap.exists()) {
            setUserProfile(snap.data() as UserProfile);
          } else {
            setUserProfile(null);
          }
          setAuthReady(true);
        },
        (error) => {
          setAuthReady(true);
          handleFirestoreError(error, OperationType.GET, userPath);
        }
      );

      let legacyPartnerStatus: PartnerApprovalStatus | null = null;
      let canonicalPartnerStatus: PartnerApprovalStatus | null = null;

      const recomputePartnerStatus = () => {
        if (canonicalPartnerStatus) {
          setPartnerStatus(canonicalPartnerStatus);
        } else if (legacyPartnerStatus) {
          setPartnerStatus(legacyPartnerStatus);
        } else {
          setPartnerStatus("none");
        }
      };

      const unsubCanonicalPartner = onSnapshot(
        query(collection(db, "partner_profiles"), where("uid", "==", user.uid)),
        (snap) => {
          if (snap.empty) {
            canonicalPartnerStatus = null;
          } else {
            const st = snap.docs[0].data()?.verificationStatus;
            if (st === "approved") canonicalPartnerStatus = "verified";
            else if (st === "suspended" || st === "rejected") canonicalPartnerStatus = "suspended";
            else canonicalPartnerStatus = "pending";
          }
          recomputePartnerStatus();
        },
        () => {
          canonicalPartnerStatus = null;
          recomputePartnerStatus();
        }
      );

      unsubPartner = () => {
        unsubLegacyPartner();
        unsubCanonicalPartner();
      };

      const unsubLegacyPartner = onSnapshot(
        query(collection(db, "partners"), where("ownerUid", "==", user.uid)),
        (snap) => {
          if (snap.empty) {
            legacyPartnerStatus = null;
          } else {
            const rawStatus = snap.docs[0].data()?.kycStatus;
            if (rawStatus === "verified" || rawStatus === "suspended" || rawStatus === "pending") {
              legacyPartnerStatus = rawStatus;
            } else {
              legacyPartnerStatus = "pending";
            }
          }
          recomputePartnerStatus();
        },
        () => {
          legacyPartnerStatus = null;
          recomputePartnerStatus();
        }
      );

      unsubAdmin = onSnapshot(
        doc(db, "admins", user.uid),
        (snap) => {
          setAdminDocActive(snap.exists());
        },
        () => {
          setAdminDocActive(false);
        }
      );
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
      if (unsubPartner) unsubPartner();
      if (unsubAdmin) unsubAdmin();
    };
  }, [syncServerSession]);

  const getAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    if (!auth.currentUser) {
      throw new Error("You must be signed in to perform this action.");
    }
    const token = await auth.currentUser.getIdToken();
    return {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };
  }, []);

  const signInWithGoogle = async () => {
    setRedirectError(null);
    let cred;
    try {
      cred = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    } catch (err: any) {
      const code = String(err?.code || "");
      const shouldFallbackToRedirect =
        !isEmbeddedInIframe() &&
        (code === "auth/popup-blocked" ||
          code === "auth/operation-not-supported-in-this-environment");
      if (shouldFallbackToRedirect) {
        await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
        return {
          user: null,
          profile: null,
          hasProfile: false,
          emailVerified: false,
          redirected: true,
        };
      }
      throw err;
    }

    const uid = cred.user.uid;
    void syncServerSession(cred.user, false);

    try {
      const existingSnap = await getDoc(doc(db, "users", uid));
      if (existingSnap.exists()) {
        const profile = existingSnap.data() as UserProfile;
        setUserProfile(profile);
        return {
          user: cred.user,
          profile,
          hasProfile: true,
          emailVerified: cred.user.emailVerified,
        };
      }
      return {
        user: cred.user,
        profile: null,
        hasProfile: false,
        emailVerified: cred.user.emailVerified,
      };
    } catch (error) {
      console.warn("Google Sign-In profile lookup deferred to live listener:", error);
      return {
        user: cred.user,
        profile: null,
        hasProfile: false,
        emailVerified: cred.user.emailVerified,
      };
    }
  };

  const registerWithEmail = async (input: {
    email: string;
    password: string;
    displayName: string;
  }) => {
    const cred = await createUserWithEmailAndPassword(
      auth,
      input.email.trim(),
      input.password
    );
    if (input.displayName.trim()) {
      await updateProfile(cred.user, {
        displayName: clampString(input.displayName, FIELD_LIMITS.NAME_MAX),
      });
    }
    await sendEmailVerification(cred.user);
    await syncServerSession(cred.user, true);
    return {
      user: cred.user,
      emailVerified: cred.user.emailVerified,
    };
  };

  const signInWithEmail = async (input: { email: string; password: string }) => {
    const cred = await signInWithEmailAndPassword(
      auth,
      input.email.trim(),
      input.password
    );
    await syncServerSession(cred.user, false);
    const uid = cred.user.uid;
    const path = `users/${uid}`;
    try {
      const existingSnap = await getDoc(doc(db, "users", uid));
      if (existingSnap.exists()) {
        const profile = existingSnap.data() as UserProfile;
        setUserProfile(profile);
        return {
          user: cred.user,
          hasProfile: true,
          emailVerified: cred.user.emailVerified,
        };
      }
      return {
        user: cred.user,
        hasProfile: false,
        emailVerified: cred.user.emailVerified,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  };

  const resendVerificationEmail = async () => {
    if (!auth.currentUser) {
      throw new Error("Please sign in first to resend verification email.");
    }
    await sendEmailVerification(auth.currentUser);
  };

  const refreshAuthUser = async () => {
    if (!auth.currentUser) {
      return { emailVerified: false, isAdmin: false };
    }
    await auth.currentUser.reload();
    const freshUser = auth.currentUser;
    setFirebaseUser(freshUser);
    const session = await syncServerSession(freshUser, true);
    const adminCheck = Boolean(
      freshUser.emailVerified &&
        (adminDocActive ||
          inviteVerifiedAdmin ||
          session?.isBootstrappedAdmin ||
          (freshUser.email && ADMIN_EMAILS.includes(freshUser.email.toLowerCase())))
    );
    return {
      emailVerified: freshUser.emailVerified,
      isAdmin: adminCheck,
    };
  };

  const sendPasswordReset = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const verifyAdminInviteCode = async (inviteCode: string) => {
    if (!auth.currentUser) {
      throw new Error("Sign in and verify your email before redeeming an Admin invite.");
    }
    const token = await auth.currentUser.getIdToken(true);
    const res = await safeFetchJson<{
      authorized?: boolean;
      method?: string;
      error?: string;
    }>("/api/auth/verify-admin-invite", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ inviteCode: inviteCode.trim() }),
    });
    if (!res.ok) {
      throw new Error(res.errorMessage || "Admin invitation code rejected.");
    }
    if (res.data?.authorized) {
      setInviteVerifiedAdmin(true);
    }
    return { authorized: Boolean(res.data?.authorized), method: res.data?.method };
  };

  const saveProfileAfterAuth = async (
    user: User,
    form: ProfileFormSubmission
  ): Promise<UserProfile> => {
    if (!user.emailVerified) {
      throw new Error("Please verify your email address before saving your member profile.");
    }

    const uid = user.uid;
    const userPath = `users/${uid}`;
    const safeRole: UserRole = form.role === "partner" ? "partner" : "seeker";
    const cleanPhone = form.phone.replace(/[^\d+]/g, "").slice(0, FIELD_LIMITS.PHONE_MAX);
    if (cleanPhone.length < 10) {
      throw new Error("Please enter a valid 10-digit WhatsApp number.");
    }
    const cleanEmergency = (form.emergencyContact || "")
      .replace(/[^\d+]/g, "")
      .slice(0, FIELD_LIMITS.PHONE_MAX);
    const rawLast4 = (form.govtIdLast4 || "").replace(/\D/g, "").slice(0, 4);
    const hasKycFields =
      Boolean(form.govtIdType) &&
      FIELD_LIMITS.LAST4_REGEX.test(rawLast4) &&
      cleanEmergency.length >= 10;

    const safeInterests = (form.interests.length > 0 ? form.interests : ["Running buddy"])
      .slice(0, 5)
      .map((item) => clampString(item, 60));

    let existingData: UserProfile | null = null;
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (snap.exists()) existingData = snap.data() as UserProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    const resolvedGovtIdType = form.govtIdType || existingData?.govtIdType;
    const resolvedLast4 = FIELD_LIMITS.LAST4_REGEX.test(rawLast4)
      ? rawLast4
      : existingData?.govtIdLast4 || "";
    const resolvedEmergency =
      cleanEmergency.length >= 10
        ? cleanEmergency
        : existingData?.emergencyContact || "";

    const kycFields: Record<string, unknown> = {};
    if (resolvedGovtIdType && FIELD_LIMITS.LAST4_REGEX.test(resolvedLast4)) {
      kycFields.govtIdType = resolvedGovtIdType;
      kycFields.govtIdLast4 = resolvedLast4;
    }
    if (resolvedEmergency.length >= 10) {
      kycFields.emergencyContact = resolvedEmergency;
    }
    if (existingData?.kycDocPath) {
      kycFields.kycDocPath = existingData.kycDocPath;
    }

    const alreadyKycVerified = Boolean(existingData?.kycVerified);
    const hasResolvedKycFields =
      Boolean(resolvedGovtIdType) &&
      FIELD_LIMITS.LAST4_REGEX.test(resolvedLast4) &&
      resolvedEmergency.length >= 10;

    const resolvedKycStatus: KycWorkflowStatus = alreadyKycVerified
      ? "verified"
      : existingData?.kycStatus && existingData.kycStatus !== "not_started"
      ? existingData.kycStatus
      : hasKycFields || hasResolvedKycFields
      ? "pending"
      : "not_started";

    const basePayload: Record<string, unknown> = {
      uid,
      role: safeRole,
      name: clampString(form.name, FIELD_LIMITS.NAME_MAX),
      email: clampString(user.email || form.email, FIELD_LIMITS.EMAIL_MAX),
      phone: cleanPhone,
      gender: form.gender,
      city: form.city,
      preferredHub: clampString(form.preferredHub, FIELD_LIMITS.HUB_MAX),
      interests: safeInterests,
      kycVerified: alreadyKycVerified,
      kycStatus: resolvedKycStatus,
      freeHangoutUsed: existingData ? existingData.freeHangoutUsed : false,
      ...kycFields,
      ...(form.partnerExtra?.upiHandleMasked
        ? { upiId: clampString(form.partnerExtra.upiHandleMasked, FIELD_LIMITS.UPI_MAX) }
        : existingData?.upiId
        ? { upiId: existingData.upiId }
        : {}),
      ...(form.partnerExtra?.bio
        ? { bio: clampString(form.partnerExtra.bio, FIELD_LIMITS.BIO_MAX) }
        : existingData?.bio
        ? { bio: existingData.bio }
        : {}),
      updatedAt: serverTimestamp(),
    };

    try {
      if (existingData) {
        const updatePayload: Record<string, unknown> = {
          role: basePayload.role,
          name: basePayload.name,
          phone: basePayload.phone,
          gender: basePayload.gender,
          city: basePayload.city,
          preferredHub: basePayload.preferredHub,
          interests: basePayload.interests,
          ...kycFields,
          ...(alreadyKycVerified
            ? { kycStatus: "verified" }
            : (hasKycFields || hasResolvedKycFields) &&
              (!existingData.kycStatus || existingData.kycStatus === "not_started")
            ? { kycStatus: "pending" }
            : {}),
          ...(basePayload.upiId ? { upiId: basePayload.upiId } : {}),
          ...(basePayload.bio ? { bio: basePayload.bio } : {}),
          updatedAt: serverTimestamp(),
        };
        await updateDoc(doc(db, "users", uid), updatePayload);
      } else {
        await setDoc(doc(db, "users", uid), {
          ...basePayload,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(
        error,
        existingData ? OperationType.UPDATE : OperationType.CREATE,
        userPath
      );
    }

    // Sync Seeker profile record so Seeker Workspace & KYC state stay internally synced across roles
    const seekerPath = `seeker_profiles/${uid}`;
    try {
      const seekerRef = doc(db, "seeker_profiles", uid);
      const existingSeeker = await getDoc(seekerRef);
      const seekerKycSyncFields: Record<string, unknown> = {};
      if (kycFields.govtIdType && kycFields.govtIdLast4) {
        seekerKycSyncFields.govtIdType = kycFields.govtIdType;
        seekerKycSyncFields.govtIdLast4 = kycFields.govtIdLast4;
      }
      if (kycFields.emergencyContact) {
        seekerKycSyncFields.emergencyContact = kycFields.emergencyContact;
      }
      if (existingData?.kycDocPath) {
        seekerKycSyncFields.kycDocumentPath = existingData.kycDocPath;
      }

      if (existingSeeker.exists()) {
        const curSeekerStatus = existingSeeker.data()?.kycStatus;
        await updateDoc(seekerRef, {
          fullName: basePayload.name,
          gender: form.gender,
          city: form.city,
          preferredHubs: [clampString(form.preferredHub, FIELD_LIMITS.HUB_MAX)],
          interests: safeInterests,
          ...seekerKycSyncFields,
          ...(alreadyKycVerified
            ? { kycStatus: "verified" }
            : resolvedKycStatus === "pending" && curSeekerStatus === "not_started"
            ? { kycStatus: "pending" }
            : {}),
          updatedAt: serverTimestamp(),
        });
      } else if (safeRole === "seeker" || alreadyKycVerified || hasResolvedKycFields) {
        await setDoc(seekerRef, {
          uid,
          fullName: basePayload.name,
          gender: form.gender,
          city: form.city,
          preferredHubs: [clampString(form.preferredHub, FIELD_LIMITS.HUB_MAX)],
          interests: safeInterests,
          ...seekerKycSyncFields,
          kycStatus: resolvedKycStatus,
          womenOnlyPreferenceDefault: form.gender === "female",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      if (safeRole === "seeker") {
        handleFirestoreError(error, OperationType.WRITE, seekerPath);
      }
    }

    // Partner applications sync KYC internally: if already verified via Seeker KYC, unlock verified status immediately
    if (safeRole === "partner") {
      const partnerId = normalizeDocId(`partner_${uid}`);
      const partnerPath = `partners/${partnerId}`;
      const extra = form.partnerExtra || {
        activityCategory: "rackets",
        experienceTitle: `${form.city} ${safeInterests[0] || "Curated Hangout"} Session`,
        bio: "Verified NCR Hangout Partner hosting small structured offline experiences.",
        upiHandleMasked: "",
        availableSlots: ["Weekday evenings", "Saturday morning"],
      };

      try {
        const existingPartner = await getDoc(doc(db, "partners", partnerId));
        if (existingPartner.exists()) {
          await updateDoc(doc(db, "partners", partnerId), {
            hub: clampString(form.preferredHub, FIELD_LIMITS.HUB_MAX),
            experienceTitle: clampString(extra.experienceTitle, FIELD_LIMITS.EXPERIENCE_MAX),
            bio: clampString(extra.bio, FIELD_LIMITS.BIO_MAX),
            availableSlots: extra.availableSlots.slice(0, 5),
            upiHandleMasked: clampString(extra.upiHandleMasked, FIELD_LIMITS.UPI_MAX),
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, "partners", partnerId), {
            partnerId,
            ownerUid: uid,
            displayName: clampString(form.name, FIELD_LIMITS.NAME_MAX),
            gender: form.gender,
            city: form.city,
            hub: clampString(form.preferredHub, FIELD_LIMITS.HUB_MAX),
            activityCategory: extra.activityCategory,
            experienceTitle: clampString(extra.experienceTitle, FIELD_LIMITS.EXPERIENCE_MAX),
            bio: clampString(extra.bio, FIELD_LIMITS.BIO_MAX),
            rating: 5.0,
            totalSessions: 0,
            womenOnlyEligible: form.gender === "female",
            kycStatus: alreadyKycVerified ? "verified" : "pending",
            active: alreadyKycVerified,
            availableSlots: extra.availableSlots.slice(0, 5),
            upiHandleMasked: clampString(extra.upiHandleMasked, FIELD_LIMITS.UPI_MAX),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, partnerPath);
      }

      // Seed/sync canonical partner_profiles + isolated private/kyc subcollection
      const canonicalPath = `partner_profiles/${partnerId}`;
      try {
        const existingCanonical = await getDoc(doc(db, "partner_profiles", partnerId));
        if (!existingCanonical.exists()) {
          await setDoc(doc(db, "partner_profiles", partnerId), {
            partnerId,
            uid,
            displayName: clampString(form.name, FIELD_LIMITS.NAME_MAX),
            gender: form.gender,
            city: form.city,
            hubs: [clampString(form.preferredHub, FIELD_LIMITS.HUB_MAX)],
            bio: clampString(extra.bio, FIELD_LIMITS.PARTNER_BIO_MAX),
            categoryIds: [extra.activityCategory],
            activities: [clampString(extra.experienceTitle, FIELD_LIMITS.EXPERIENCE_MAX)],
            skills: safeInterests,
            pricing30mInr: 199,
            pricing1hInr: 349,
            pricing2hInr: 649,
            pricing3hInr: 899,
            womenOnlyEligible: form.gender === "female",
            verificationStatus: alreadyKycVerified ? "approved" : "pending",
            ratingAvg: 5.0,
            reviewCount: 0,
            completedCount: 0,
            isActive: alreadyKycVerified,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const privateRef = doc(db, "partner_profiles", partnerId, "private", "kyc");
        const existingPriv = await getDoc(privateRef);
        const privKycSubset: Record<string, unknown> = {};
        if (kycFields.govtIdType && kycFields.govtIdLast4) {
          privKycSubset.govtIdType = kycFields.govtIdType;
          privKycSubset.govtIdLast4 = kycFields.govtIdLast4;
        }
        if (kycFields.emergencyContact) {
          privKycSubset.emergencyContact = kycFields.emergencyContact;
        }
        if (!existingPriv.exists()) {
          const privPayload: Record<string, unknown> = {
            uid,
            phone: basePayload.phone,
            email: basePayload.email,
            ...privKycSubset,
            verificationDocPaths: existingData?.kycDocPath
              ? [existingData.kycDocPath]
              : [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (extra.upiHandleMasked) {
            privPayload.upiId = clampString(extra.upiHandleMasked, FIELD_LIMITS.UPI_MAX);
          }
          await setDoc(privateRef, privPayload);
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, canonicalPath);
      }
    }

    try {
      const refreshed = await getDoc(doc(db, "users", uid));
      const profile = refreshed.data() as UserProfile;
      setUserProfile(profile);
      return profile;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  };

  const submitPostProfileKyc = async (
    user: User,
    kyc: PostProfileKycSubmission
  ): Promise<UserProfile> => {
    if (!user.emailVerified) {
      throw new Error("Please verify your email address before submitting KYC details.");
    }

    const uid = user.uid;
    const userPath = `users/${uid}`;
    const cleanLast4 = kyc.govtIdLast4.replace(/\D/g, "").slice(0, 4);
    if (!FIELD_LIMITS.LAST4_REGEX.test(cleanLast4)) {
      throw new Error("Please enter the exact last 4 digits of your Government ID.");
    }
    const cleanEmergency = kyc.emergencyContact.replace(/[^\d+]/g, "").slice(0, FIELD_LIMITS.PHONE_MAX);
    if (cleanEmergency.length < 10) {
      throw new Error("Please enter a valid 10-digit Emergency Contact number.");
    }
    const cleanDocPath = kyc.kycDocPath
      ? clampString(kyc.kycDocPath, FIELD_LIMITS.STORAGE_PATH_MAX)
      : undefined;

    let currentProfile: UserProfile | null = null;
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (!snap.exists()) {
        throw new Error("Please create your member profile first before starting KYC.");
      }
      currentProfile = snap.data() as UserProfile;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    const syncedVerified = Boolean(currentProfile?.kycVerified);
    const syncedSeekerStatus: KycWorkflowStatus = syncedVerified ? "verified" : "pending";

    try {
      await updateDoc(doc(db, "users", uid), {
        govtIdType: kyc.govtIdType,
        govtIdLast4: cleanLast4,
        emergencyContact: cleanEmergency,
        ...(syncedVerified ? { kycStatus: "verified" } : { kycStatus: "pending" }),
        ...(cleanDocPath ? { kycDocPath: cleanDocPath } : {}),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, userPath);
    }

    // Always sync Seeker profile KYC record regardless of which role is currently active
    const seekerPath = `seeker_profiles/${uid}`;
    try {
      const seekerRef = doc(db, "seeker_profiles", uid);
      const seekerSnap = await getDoc(seekerRef);
      if (seekerSnap.exists()) {
        await updateDoc(seekerRef, {
          govtIdType: kyc.govtIdType,
          govtIdLast4: cleanLast4,
          emergencyContact: cleanEmergency,
          ...(seekerSnap.data()?.kycStatus === "verified" || syncedVerified
            ? { kycStatus: "verified" }
            : { kycStatus: "pending" }),
          ...(cleanDocPath ? { kycDocumentPath: cleanDocPath } : {}),
          updatedAt: serverTimestamp(),
        });
      } else if (currentProfile) {
        await setDoc(seekerRef, {
          uid,
          fullName: currentProfile.name,
          gender: currentProfile.gender,
          city: currentProfile.city,
          preferredHubs: [currentProfile.preferredHub],
          interests: currentProfile.interests,
          govtIdType: kyc.govtIdType,
          govtIdLast4: cleanLast4,
          emergencyContact: cleanEmergency,
          ...(cleanDocPath ? { kycDocumentPath: cleanDocPath } : {}),
          kycStatus: syncedSeekerStatus,
          womenOnlyPreferenceDefault: currentProfile.gender === "female",
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, seekerPath);
    }

    // Always sync Partner private KYC record if a Partner profile exists for this UID
    const partnerId = normalizeDocId(`partner_${uid}`);
    const privPath = `partner_profiles/${partnerId}/private/kyc`;
    try {
      const partnerRef = doc(db, "partner_profiles", partnerId);
      const partnerSnap = await getDoc(partnerRef);
      if (partnerSnap.exists()) {
        const privRef = doc(db, "partner_profiles", partnerId, "private", "kyc");
        const privSnap = await getDoc(privRef);
        if (privSnap.exists()) {
          const existingDocs: string[] = Array.isArray(privSnap.data()?.verificationDocPaths)
            ? privSnap.data().verificationDocPaths
            : [];
          const nextDocs = cleanDocPath
            ? Array.from(new Set([...existingDocs, cleanDocPath])).slice(0, 5)
            : existingDocs;
          await updateDoc(privRef, {
            govtIdType: kyc.govtIdType,
            govtIdLast4: cleanLast4,
            emergencyContact: cleanEmergency,
            verificationDocPaths: nextDocs,
            updatedAt: serverTimestamp(),
          });
        } else if (currentProfile) {
          await setDoc(privRef, {
            uid,
            phone: currentProfile.phone,
            email: currentProfile.email,
            govtIdType: kyc.govtIdType,
            govtIdLast4: cleanLast4,
            emergencyContact: cleanEmergency,
            verificationDocPaths: cleanDocPath ? [cleanDocPath] : [],
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, privPath);
    }

    try {
      const refreshed = await getDoc(doc(db, "users", uid));
      const profile = refreshed.data() as UserProfile;
      setUserProfile(profile);
      return profile;
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUserProfile(null);
    setPartnerStatus("none");
    setAdminDocActive(false);
    setInviteVerifiedAdmin(false);
    setServerSession(null);
  };

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        userProfile,
        authReady,
        isEmailVerified,
        isAdmin,
        effectiveRole,
        partnerStatus,
        serverSession,
        redirectError,
        clearRedirectError,
        getAuthHeaders,
        signInWithGoogle,
        registerWithEmail,
        signInWithEmail,
        resendVerificationEmail,
        refreshAuthUser,
        sendPasswordReset,
        verifyAdminInviteCode,
        saveProfileAfterAuth,
        submitPostProfileKyc,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
