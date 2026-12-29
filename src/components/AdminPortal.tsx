import React, { useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertCircle,
  Ban,
  Bell,
  Calendar,
  CheckCircle2,
  Download,
  Flag,
  FolderPlus,
  IndianRupee,
  KeyRound,
  Lock,
  MailCheck,
  MessageCircle,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Star,
  X,
} from "lucide-react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import {
  ADMIN_EMAIL,
  OperationType,
  db,
  formatGoogleAuthError,
  handleFirestoreError,
} from "../lib/firebase";
import { UserProfile, useAuth } from "../contexts/AuthContext";
import {
  BookingRecord,
  BookingStatus,
  PartnerRecord,
  updateBookingStatus,
} from "../lib/bookings";
import { PartnerAvailabilitySlotRecord, PartnerProfileRecord } from "../lib/partners";
import { FEATURED_PROFILES, GAURAV_SEHRAWAT_PROFILE } from "../data/featuredProfiles";
import {
  ContentReportRecord,
  REPORT_REASON_LABELS,
  ReportStatus,
  updateContentReportStatus,
} from "../lib/reports";
import {
  BookingRequestRecord,
  HangoutFeedbackRecord,
  ReviewRecord,
  moderateReviewByAdmin,
  sendAdminBroadcastNotification,
  subscribeAllBookingRequestsForAdmin,
  subscribeAllReviewsForAdmin,
} from "../lib/marketplace";
import {
  PaymentRecord,
  resolveRefundByAdmin,
  settlePartnerPayoutByAdmin,
  subscribeAllPayments,
} from "../lib/payments";
import {
  ActivityCategoryRecord,
  seedDefaultActivityCategories,
  subscribeActivityCategories,
  upsertActivityCategoryByAdmin,
} from "../lib/categories";
import { AdminLogRecord, logAdminAction, subscribeAdminLogs } from "../lib/adminLogs";
import { NotificationRecord, buildNotificationDoc } from "../lib/notifications";
import {
  GuardianDispatchRecord,
  HangoutAuditEventRecord,
  HangoutSessionRecord,
  SafetyAlertRecord,
  resolveHangoutDisputeOrAlertByAdmin,
  subscribeAllHangoutSessionsForAdmin,
  subscribeAllSafetyAlertsForAdmin,
  subscribeHangoutAuditEvents,
} from "../lib/hangoutSessions";
import { HangoutChatThreadRecord } from "../lib/chat";
import {
  subscribeAllAvailabilitySlotsForAdmin,
  subscribeAllFeedbackForAdmin,
  subscribeAllGuardianDispatchesForAdmin,
  subscribeAllHangoutChatsForAdmin,
  subscribeAllNotificationsForAdmin,
} from "../lib/adminTrace";
import AdminTraceExplorer from "./AdminTraceExplorer";
import BlueLightBeacon from "./BlueLightBeacon";
import { audio } from "../utils/audio";

interface AdminPortalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  embedded?: boolean;
}

type AdminTab =
  | "trace"
  | "bookings"
  | "blue_light"
  | "payments"
  | "partners"
  | "users"
  | "moderation"
  | "categories"
  | "notifications"
  | "logs";

export default function AdminPortal({
  isOpen,
  onClose,
  onOpenAuth,
  embedded = false,
}: AdminPortalProps) {
  const {
    firebaseUser,
    isAdmin,
    isEmailVerified,
    signInWithGoogle,
    refreshAuthUser,
    resendVerificationEmail,
    verifyAdminInviteCode,
    logout,
  } = useAuth();

  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<string | null>(null);
  const [inviteCodeInput, setInviteCodeInput] = useState("");
  const [tab, setTab] = useState<AdminTab>("trace");
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookingRequests, setBookingRequests] = useState<BookingRequestRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [partners, setPartners] = useState<PartnerRecord[]>([]);
  const [canonicalPartners, setCanonicalPartners] = useState<PartnerProfileRecord[]>([]);
  const [kycDocCounts, setKycDocCounts] = useState<Record<string, number>>({});
  const [kycDocPathsByPartner, setKycDocPathsByPartner] = useState<Record<string, string[]>>({});
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<ContentReportRecord[]>([]);
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [categories, setCategories] = useState<ActivityCategoryRecord[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminLogRecord[]>([]);
  const [hangoutSessions, setHangoutSessions] = useState<HangoutSessionRecord[]>([]);
  const [safetyAlerts, setSafetyAlerts] = useState<SafetyAlertRecord[]>([]);
  const [guardianDispatches, setGuardianDispatches] = useState<GuardianDispatchRecord[]>([]);
  const [chatThreads, setChatThreads] = useState<HangoutChatThreadRecord[]>([]);
  const [feedbacks, setFeedbacks] = useState<HangoutFeedbackRecord[]>([]);
  const [availabilitySlots, setAvailabilitySlots] = useState<PartnerAvailabilitySlotRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [inspectedSessionId, setInspectedSessionId] = useState<string | null>(null);
  const [inspectedAuditEvents, setInspectedAuditEvents] = useState<
    HangoutAuditEventRecord[]
  >([]);
  const [alertAdminNotes, setAlertAdminNotes] = useState<Record<string, string>>({});
  const [resolvingSessionId, setResolvingSessionId] = useState<string | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [adminNotice, setAdminNotice] = useState<string | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus>("all");
  const [durationFilter, setDurationFilter] = useState<"all" | "30m" | "1h" | "2h" | "3h">("all");
  const [womenOnlyOnly, setWomenOnlyOnly] = useState(false);
  const [cityFilter, setCityFilter] = useState<"all" | "Gurugram" | "Delhi">("all");
  const [userRoleFilter, setUserRoleFilter] = useState<"all" | "seeker" | "partner">("all");
  const [userSearch, setUserSearch] = useState("");

  // Category Form State
  const [catName, setCatName] = useState("");
  const [catSlug, setCatSlug] = useState("");
  const [catIcon, setCatIcon] = useState("✨");
  const [catDesc, setCatDesc] = useState("");
  const [catPrice, setCatPrice] = useState("99");
  const [catOrder, setCatOrder] = useState("10");
  const [savingCat, setSavingCat] = useState(false);

  // Broadcast Form State
  const [broadcastAudience, setBroadcastAudience] = useState<
    "all_seekers" | "all_partners" | "single_uid"
  >("all_seekers");
  const [broadcastTargetUid, setBroadcastTargetUid] = useState("");
  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastBody, setBroadcastBody] = useState("");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);

  // Quick Create / Publish Partner Profile State
  const [publishingPartner, setPublishingPartner] = useState(false);
  const [newPartnerName, setNewPartnerName] = useState(GAURAV_SEHRAWAT_PROFILE.displayName);
  const [newPartnerSlug, setNewPartnerSlug] = useState(GAURAV_SEHRAWAT_PROFILE.partnerId);
  const [newPartnerGender, setNewPartnerGender] = useState<"male" | "female" | "other">(
    GAURAV_SEHRAWAT_PROFILE.gender === "female"
      ? "female"
      : GAURAV_SEHRAWAT_PROFILE.gender === "other"
      ? "other"
      : "male"
  );
  const [newPartnerCity, setNewPartnerCity] = useState<"Gurugram" | "Delhi">(
    GAURAV_SEHRAWAT_PROFILE.city
  );
  const [newPartnerHubs, setNewPartnerHubs] = useState(GAURAV_SEHRAWAT_PROFILE.hubs.join(", "));
  const [newPartnerInterests, setNewPartnerInterests] = useState(
    GAURAV_SEHRAWAT_PROFILE.activities.join(", ")
  );
  const [newPartnerBio, setNewPartnerBio] = useState(GAURAV_SEHRAWAT_PROFILE.bio || "");
  const [newPartnerRate30m, setNewPartnerRate30m] = useState(
    String(GAURAV_SEHRAWAT_PROFILE.pricing30mInr)
  );

  useEffect(() => {
    if ((!embedded && !isOpen) || !firebaseUser || !isAdmin) return;

    const unsubBookings = onSnapshot(
      query(collection(db, "bookings"), orderBy("createdAt", "desc")),
      (snap) => setBookings(snap.docs.map((d) => d.data() as BookingRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, "bookings")
    );

    const unsubRequests = subscribeAllBookingRequestsForAdmin(setBookingRequests);
    const unsubPayments = subscribeAllPayments(setPayments);
    const unsubReviews = subscribeAllReviewsForAdmin(setReviews);
    const unsubCategories = subscribeActivityCategories(setCategories, true);
    const unsubLogs = subscribeAdminLogs(setAdminLogs);

    const unsubPartners = onSnapshot(
      query(collection(db, "partners"), orderBy("createdAt", "desc")),
      (snap) => setPartners(snap.docs.map((d) => d.data() as PartnerRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, "partners")
    );

    const unsubCanonicalPartners = onSnapshot(
      query(collection(db, "partner_profiles"), orderBy("createdAt", "desc")),
      async (snap) => {
        const list = snap.docs.map((d) => d.data() as PartnerProfileRecord);
        setCanonicalPartners(list);
        const counts: Record<string, number> = {};
        const pathsMap: Record<string, string[]> = {};
        await Promise.all(
          list.map(async (p) => {
            try {
              const privSnap = await getDoc(
                doc(db, "partner_profiles", p.partnerId, "private", "kyc")
              );
              if (privSnap.exists()) {
                const paths = privSnap.data()?.verificationDocPaths;
                const cleanPaths = Array.isArray(paths) ? (paths as string[]) : [];
                counts[p.partnerId] = cleanPaths.length;
                pathsMap[p.partnerId] = cleanPaths;
              } else {
                counts[p.partnerId] = 0;
                pathsMap[p.partnerId] = [];
              }
            } catch {
              counts[p.partnerId] = 0;
              pathsMap[p.partnerId] = [];
            }
          })
        );
        setKycDocCounts(counts);
        setKycDocPathsByPartner(pathsMap);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "partner_profiles")
    );

    const unsubUsers = onSnapshot(
      query(collection(db, "users"), orderBy("createdAt", "desc")),
      (snap) => setUsers(snap.docs.map((d) => d.data() as UserProfile)),
      (err) => handleFirestoreError(err, OperationType.LIST, "users")
    );

    const unsubReports = onSnapshot(
      query(collection(db, "reports"), orderBy("createdAt", "desc")),
      (snap) => setReports(snap.docs.map((d) => d.data() as ContentReportRecord)),
      (err) => handleFirestoreError(err, OperationType.LIST, "reports")
    );

    const unsubBlueLightSessions =
      subscribeAllHangoutSessionsForAdmin(setHangoutSessions);
    const unsubSafetyAlerts = subscribeAllSafetyAlertsForAdmin(setSafetyAlerts);
    const unsubGuardianDispatches =
      subscribeAllGuardianDispatchesForAdmin(setGuardianDispatches);
    const unsubChatThreads = subscribeAllHangoutChatsForAdmin(setChatThreads);
    const unsubFeedbacks = subscribeAllFeedbackForAdmin(setFeedbacks);
    const unsubAvailabilitySlots =
      subscribeAllAvailabilitySlotsForAdmin(setAvailabilitySlots);
    const unsubNotifications =
      subscribeAllNotificationsForAdmin(setNotifications);

    return () => {
      unsubBookings();
      unsubRequests();
      unsubPayments();
      unsubReviews();
      unsubCategories();
      unsubLogs();
      unsubPartners();
      unsubCanonicalPartners();
      unsubUsers();
      unsubReports();
      unsubBlueLightSessions();
      unsubSafetyAlerts();
      unsubGuardianDispatches();
      unsubChatThreads();
      unsubFeedbacks();
      unsubAvailabilitySlots();
      unsubNotifications();
    };
  }, [embedded, isOpen, firebaseUser, isAdmin]);

  useEffect(() => {
    if (!inspectedSessionId || !isAdmin) {
      setInspectedAuditEvents([]);
      return;
    }
    return subscribeHangoutAuditEvents(
      inspectedSessionId,
      setInspectedAuditEvents
    );
  }, [inspectedSessionId, isAdmin]);

  const metrics = useMemo(() => {
    const activePayments = payments.filter((p) => p.status === "CAPTURED");
    const bookingsVolume = bookings
      .filter(
        (b) =>
          !["cancelled", "CANCELLED", "declined", "PARTNER_DECLINED", "expired", "EXPIRED", "REFUND_PENDING"].includes(
            b.status
          )
      )
      .reduce((acc, b) => acc + (b.chargedPriceInr || 0), 0);

    const grossRevenue =
      activePayments.length > 0
        ? activePayments.reduce((acc, p) => acc + (p.amountInr || 0), 0)
        : bookingsVolume;

    const platformFee =
      activePayments.length > 0
        ? activePayments.reduce((acc, p) => acc + (p.platformFeeInr || 0), 0)
        : bookings
            .filter(
              (b) =>
                !["cancelled", "CANCELLED", "declined", "PARTNER_DECLINED", "expired", "EXPIRED", "REFUND_PENDING"].includes(
                  b.status
                )
            )
            .reduce((acc, b) => acc + (b.platformFeeInr || 0), 0);

    const partnerPayout =
      activePayments.length > 0
        ? activePayments.reduce((acc, p) => acc + (p.partnerPayoutInr || 0), 0)
        : bookings
            .filter(
              (b) =>
                !["cancelled", "CANCELLED", "declined", "PARTNER_DECLINED", "expired", "EXPIRED", "REFUND_PENDING"].includes(
                  b.status
                )
            )
            .reduce((acc, b) => acc + (b.partnerPayoutInr || 0), 0);

    const pendingRefunds = payments.filter((p) => p.status === "REFUND_PENDING").length;
    const pendingPayouts = payments.filter(
      (p) => p.status === "CAPTURED" && p.payoutStatus === "PENDING"
    ).length;

    const pendingBookings = bookings.filter((b) =>
      ["pending", "REQUESTED"].includes(b.status)
    ).length;
    const confirmedBookings = bookings.filter((b) =>
      ["accepted", "checked_in", "completed", "CONFIRMED", "COMPLETED"].includes(
        b.status
      )
    ).length;
    const womenOnlyCount = bookings.filter((b) => b.womenOnly).length;
    const pendingKycPartners =
      canonicalPartners.length > 0
        ? canonicalPartners.filter((p) => p.verificationStatus === "pending").length
        : partners.filter((p) => p.kycStatus === "pending").length;
    const openReports = reports.filter((r) =>
      ["open", "reviewing"].includes(r.status)
    ).length;

    return {
      grossRevenue,
      platformFee,
      partnerPayout,
      pendingRefunds,
      pendingPayouts,
      pendingBookings,
      confirmedBookings,
      womenOnlyCount,
      pendingKycPartners,
      openReports,
    };
  }, [bookings, payments, partners, canonicalPartners, reports]);

  const filteredBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (durationFilter !== "all" && b.durationKey !== durationFilter) return false;
      if (womenOnlyOnly && !b.womenOnly) return false;
      if (
        cityFilter !== "all" &&
        !b.venue.toLowerCase().includes(cityFilter.toLowerCase())
      ) {
        return false;
      }
      if (!q) return true;
      return (
        b.bookingId.toLowerCase().includes(q) ||
        b.seekerName.toLowerCase().includes(q) ||
        b.seekerEmail.toLowerCase().includes(q) ||
        b.seekerPhone.toLowerCase().includes(q) ||
        b.partnerName.toLowerCase().includes(q) ||
        b.experienceTitle.toLowerCase().includes(q) ||
        b.venue.toLowerCase().includes(q) ||
        b.happyKeyPin.toLowerCase().includes(q)
      );
    });
  }, [bookings, searchTerm, statusFilter, durationFilter, womenOnlyOnly, cityFilter]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== "all" && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.city.toLowerCase().includes(q)
      );
    });
  }, [users, userRoleFilter, userSearch]);

  if (!embedded && !isOpen) return null;

  const handleUpdatePartnerKyc = async (
    partnerId: string,
    partnerUid: string | undefined,
    displayName: string,
    kycStatus: "pending" | "verified" | "suspended",
    active: boolean
  ) => {
    audio.playClick();
    try {
      const legacyRef = doc(db, "partners", partnerId);
      const legacySnap = await getDoc(legacyRef);
      if (legacySnap.exists()) {
        await updateDoc(legacyRef, {
          kycStatus,
          active,
          updatedAt: serverTimestamp(),
        });
      }
      const canonicalRef = doc(db, "partner_profiles", partnerId);
      const canonicalSnap = await getDoc(canonicalRef);
      if (canonicalSnap.exists()) {
        await updateDoc(canonicalRef, {
          verificationStatus:
            kycStatus === "verified"
              ? "approved"
              : kycStatus === "suspended"
              ? "suspended"
              : "pending",
          isActive: active,
          updatedAt: serverTimestamp(),
        });
      }

      // Bidirectional internal KYC sync across User & Seeker records
      if (partnerUid && !partnerUid.startsWith("platform_partner_")) {
        const userRef = doc(db, "users", partnerUid);
        const userSnap = await getDoc(userRef);
        const syncedKycState =
          kycStatus === "verified"
            ? "verified"
            : kycStatus === "suspended"
            ? "rejected"
            : "pending";
        if (userSnap.exists()) {
          await updateDoc(userRef, {
            kycVerified: kycStatus === "verified",
            kycStatus: syncedKycState,
            updatedAt: serverTimestamp(),
          });
        }
        const seekerRef = doc(db, "seeker_profiles", partnerUid);
        const seekerSnap = await getDoc(seekerRef);
        if (seekerSnap.exists()) {
          await updateDoc(seekerRef, {
            kycStatus: syncedKycState,
            updatedAt: serverTimestamp(),
          });
        }
      }

      if (partnerUid && kycStatus === "verified") {
        const { notificationId, payload } = buildNotificationDoc({
          recipientUid: partnerUid,
          recipientRole: "partner",
          type: "PARTNER_APPROVED",
          title: "Your Partner Profile is Approved & Live!",
          body: `Admin verified your KYC for ${displayName}. Seekers can now book your available slots — and your Seeker KYC is synced automatically too!`,
        });
        await setDoc(doc(db, "notifications", notificationId), payload);
      }

      await logAdminAction({
        action:
          kycStatus === "verified"
            ? "APPROVE_PARTNER_KYC"
            : kycStatus === "suspended"
            ? "SUSPEND_PARTNER"
            : "SET_PARTNER_PENDING",
        targetCollection: "partner_profiles",
        targetId: partnerId,
        details: `${displayName}: status=${kycStatus}, active=${active}`,
      });
      audio.playSuccess();
      setAdminNotice(`Updated partner ${displayName} (${kycStatus}) & synced internal KYC.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `partner_profiles/${partnerId}`);
    }
  };

  const handlePublishPartnerProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    const cleanId = newPartnerSlug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 64);
    const cleanName = newPartnerName.trim().slice(0, 100);
    const hubsList = newPartnerHubs
      .split(",")
      .map((s) => s.trim().slice(0, 120))
      .filter((s) => s.length >= 2)
      .slice(0, 8);
    const interestsList = newPartnerInterests
      .split(",")
      .map((s) => s.trim().slice(0, 140))
      .filter((s) => s.length >= 2)
      .slice(0, 10);
    const rate30 = Math.max(99, Math.min(50000, Math.round(Number(newPartnerRate30m) || 199)));

    if (!cleanId || cleanName.length < 2 || hubsList.length === 0 || interestsList.length === 0) {
      setAdminNotice("Enter a valid ID, name, at least one hub, and at least one interest.");
      return;
    }

    setPublishingPartner(true);
    try {
      const targetRef = doc(db, "partner_profiles", cleanId);
      const existingSnap = await getDoc(targetRef);
      const lowerInterests = interestsList.join(" ").toLowerCase();
      const catSet = new Set<string>();
      if (lowerInterests.includes("startup") || lowerInterests.includes("founder") || lowerInterests.includes("idea")) {
        catSet.add("founder_jam");
      }
      if (lowerInterests.includes("coffee") || lowerInterests.includes("café") || lowerInterests.includes("cafe") || lowerInterests.includes("chess")) {
        catSet.add("games_cafe");
      }
      if (lowerInterests.includes("walk") || lowerInterests.includes("drive") || lowerInterests.includes("hike") || lowerInterests.includes("trail")) {
        catSet.add("hike");
      }
      if (lowerInterests.includes("run")) catSet.add("running");
      if (lowerInterests.includes("badminton") || lowerInterests.includes("pickleball")) catSet.add("rackets");
      if (lowerInterests.includes("photo")) catSet.add("photowalk");
      if (catSet.size === 0) catSet.add("games_cafe");

      const baseFields = {
        displayName: cleanName,
        city: newPartnerCity,
        hubs: hubsList,
        bio: newPartnerBio.trim().slice(0, 500),
        categoryIds: Array.from(catSet).slice(0, 8),
        activities: interestsList,
        skills: interestsList.map((s) => s.slice(0, 80)),
        pricing30mInr: rate30,
        pricing1hInr: rate30 * 2,
        pricing2hInr: rate30 * 4,
        pricing3hInr: rate30 * 6,
        womenOnlyEligible: newPartnerGender === "female",
        verificationStatus: "approved" as const,
        isActive: true,
        updatedAt: serverTimestamp(),
      };

      if (existingSnap.exists()) {
        await updateDoc(targetRef, baseFields);
      } else {
        await setDoc(targetRef, {
          partnerId: cleanId,
          uid: firebaseUser.uid,
          gender: newPartnerGender,
          ratingAvg: 0,
          reviewCount: 0,
          completedCount: 0,
          createdAt: serverTimestamp(),
          ...baseFields,
        });
      }

      await logAdminAction({
        action: existingSnap.exists() ? "UPDATE_PARTNER_PROFILE" : "CREATE_PARTNER_PROFILE",
        targetCollection: "partner_profiles",
        targetId: cleanId,
        details: `Published ${cleanName} (${interestsList.join(", ")}) at ₹${rate30}/30 min`,
      });
      audio.playSuccess();
      setAdminNotice(
        `Saved ${cleanName} to Firestore (partner_profiles/${cleanId}). Shareable URL: /partners/${cleanId}`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `partner_profiles/${cleanId}`);
    } finally {
      setPublishingPartner(false);
    }
  };

  const handlePublishAllFeaturedProfiles = async () => {
    if (!firebaseUser) return;
    setPublishingPartner(true);
    let savedCount = 0;
    try {
      for (const fp of FEATURED_PROFILES) {
        const targetRef = doc(db, "partner_profiles", fp.partnerId);
        const existingSnap = await getDoc(targetRef);
        const baseFields = {
          displayName: fp.displayName.slice(0, 100),
          city: fp.city,
          hubs: fp.hubs.slice(0, 8),
          bio: (fp.bio || "").slice(0, 500),
          categoryIds: fp.categoryIds.slice(0, 8),
          activities: fp.activities.slice(0, 10),
          skills: fp.skills.slice(0, 10),
          pricing30mInr: fp.pricing30mInr,
          pricing1hInr: fp.pricing1hInr,
          pricing2hInr: fp.pricing2hInr,
          pricing3hInr: fp.pricing3hInr ?? fp.pricing30mInr * 6,
          womenOnlyEligible: fp.womenOnlyEligible,
          verificationStatus: "approved" as const,
          isActive: true,
          updatedAt: serverTimestamp(),
        };
        if (existingSnap.exists()) {
          await updateDoc(targetRef, baseFields);
        } else {
          await setDoc(targetRef, {
            partnerId: fp.partnerId,
            uid: firebaseUser.uid,
            gender: fp.gender,
            ratingAvg: 0,
            reviewCount: 0,
            completedCount: 0,
            createdAt: serverTimestamp(),
            ...baseFields,
          });
        }
        savedCount += 1;
      }

      await logAdminAction({
        action: "BULK_PUBLISH_FEATURED_PARTNERS",
        targetCollection: "partner_profiles",
        targetId: "featured_batch",
        details: `Published ${savedCount} Hangout Partner profiles to Firestore with zero fake ratings.`,
      });
      audio.playSuccess();
      setAdminNotice(
        `Saved ${savedCount} Hangout Partner profiles to Firestore (partner_profiles).`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, "partner_profiles");
    } finally {
      setPublishingPartner(false);
    }
  };

  const handleToggleUserKyc = async (u: UserProfile) => {
    audio.playClick();
    const nextVal = !u.kycVerified;
    const nextStatus = nextVal ? "verified" : "pending";
    try {
      await updateDoc(doc(db, "users", u.uid), {
        kycVerified: nextVal,
        kycStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });

      const seekerRef = doc(db, "seeker_profiles", u.uid);
      const seekerSnap = await getDoc(seekerRef);
      if (seekerSnap.exists()) {
        await updateDoc(seekerRef, {
          kycStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }

      const partnerId = `partner_${u.uid}`.replace(/[^a-zA-Z0-9_-]/g, "_");
      const partnerRef = doc(db, "partner_profiles", partnerId);
      const partnerSnap = await getDoc(partnerRef);
      if (partnerSnap.exists()) {
        await updateDoc(partnerRef, {
          verificationStatus: nextVal ? "approved" : "pending",
          isActive: nextVal,
          updatedAt: serverTimestamp(),
        });
      }
      const legacyPartnerRef = doc(db, "partners", partnerId);
      const legacyPartnerSnap = await getDoc(legacyPartnerRef);
      if (legacyPartnerSnap.exists()) {
        await updateDoc(legacyPartnerRef, {
          kycStatus: nextStatus,
          active: nextVal,
          updatedAt: serverTimestamp(),
        });
      }

      await logAdminAction({
        action: nextVal ? "VERIFY_USER_KYC" : "UNVERIFY_USER_KYC",
        targetCollection: "users",
        targetId: u.uid,
        details: `Set kycVerified=${nextVal} for ${u.email} (synced Seeker + Partner)`,
      });
      audio.playSuccess();
      setAdminNotice(`Updated & synced KYC status for ${u.name} across Seeker & Partner roles.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  const handleToggleUserSuspended = async (u: UserProfile) => {
    audio.playClick();
    const nextVal = !u.suspended;
    try {
      await updateDoc(doc(db, "users", u.uid), {
        suspended: nextVal,
        accountStatus: nextVal ? "suspended" : "active",
        updatedAt: serverTimestamp(),
      });
      await logAdminAction({
        action: nextVal ? "SUSPEND_USER" : "RESTORE_USER",
        targetCollection: "users",
        targetId: u.uid,
        details: `Set suspended=${nextVal} for ${u.email}`,
      });
      setAdminNotice(`${nextVal ? "Suspended" : "Restored"} account ${u.email}.`);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${u.uid}`);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCat(true);
    audio.playClick();
    try {
      const catId = await upsertActivityCategoryByAdmin({
        name: catName,
        slug: catSlug || catName,
        description: catDesc,
        icon: catIcon,
        baseMinPriceInr: Number(catPrice) || 99,
        sortOrder: Number(catOrder) || 10,
        isActive: true,
      });
      await logAdminAction({
        action: "UPSERT_CATEGORY",
        targetCollection: "activity_categories",
        targetId: catId,
        details: `Saved category "${catName}"`,
      });
      setCatName("");
      setCatSlug("");
      setCatDesc("");
      audio.playSuccess();
      setAdminNotice(`Category "${catId}" saved to marketplace catalog.`);
    } finally {
      setSavingCat(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingBroadcast(true);
    audio.playClick();
    try {
      const recipients =
        broadcastAudience === "single_uid"
          ? [
              {
                uid: broadcastTargetUid.trim(),
                role: (users.find((u) => u.uid === broadcastTargetUid.trim())
                  ?.role || "seeker") as "seeker" | "partner",
              },
            ]
          : users
              .filter((u) =>
                broadcastAudience === "all_partners"
                  ? u.role === "partner"
                  : u.role === "seeker"
              )
              .map((u) => ({
                uid: u.uid,
                role: u.role as "seeker" | "partner",
              }));

      const sent = await sendAdminBroadcastNotification({
        recipientUids: recipients,
        title: broadcastTitle,
        body: broadcastBody,
      });
      await logAdminAction({
        action: "SEND_ADMIN_BROADCAST",
        targetCollection: "notifications",
        targetId: broadcastAudience,
        details: `Sent "${broadcastTitle}" to ${sent} member(s)`,
      });
      setBroadcastTitle("");
      setBroadcastBody("");
      audio.playSuccess();
      setAdminNotice(`Sent broadcast notification to ${sent} recipient(s).`);
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleExportCsv = () => {
    audio.playClick();
    const headers = [
      "BookingID",
      "SeekerName",
      "SeekerPhone",
      "SeekerEmail",
      "PartnerName",
      "Experience",
      "Venue",
      "Day",
      "StartHour",
      "Duration",
      "ChargedINR",
      "PartnerPayoutINR",
      "PlatformFeeINR",
      "WomenOnly",
      "HappyKeyPIN",
      "Status",
    ];
    const rows = filteredBookings.map((b) =>
      [
        b.bookingId,
        b.seekerName,
        b.seekerPhone,
        b.seekerEmail,
        b.partnerName,
        b.experienceTitle,
        b.venue,
        b.dayLabel,
        b.startHour,
        b.durationLabel,
        b.chargedPriceInr,
        b.partnerPayoutInr,
        b.platformFeeInr,
        b.womenOnly ? "Yes" : "No",
        b.happyKeyPin,
        b.status,
      ]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `happy-hangouts-bookings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className={
        embedded
          ? "min-h-screen hh-grid-surface text-[#0B1230] flex flex-col"
          : "fixed inset-0 z-50 bg-[#0B1230]/75 backdrop-blur-sm flex flex-col overflow-hidden"
      }
    >
      <div className="flex-1 hh-grid-surface text-[#0B1230] flex flex-col overflow-hidden">
        {/* Top Command Header */}
        <header className="hh-dark-grid text-white border-b border-white/10 px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#3BACFD] text-[#0021A5] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-extrabold text-white truncate">
                Admin Command Center
              </h2>
              <p className="hidden sm:block text-xs text-white/75 truncate">
                Invite-Only Track &amp; Trace · Bookings, KYC, Payments, Live Chats, Guardians &amp; Audit Trail
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full border border-white/25 bg-white/10 hover:bg-white/20 text-[11px] sm:text-xs font-bold text-white cursor-pointer whitespace-nowrap transition-colors min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Export CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="px-3.5 sm:px-4 py-2 rounded-full bg-[#3BACFD] text-[#0021A5] hover:bg-[#2998ea] text-[11px] sm:text-xs font-extrabold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors min-h-[40px]"
            >
              <X className="w-4 h-4" />
              <span className="sm:hidden">{embedded ? "Back" : "Close"}</span>
              <span className="hidden sm:inline">
                {embedded ? "Back to Marketplace" : "Close Console"}
              </span>
            </button>
          </div>
        </header>

        {/* Access Guard */}
        {!firebaseUser || !isAdmin ? (
          <div className="flex-1 flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
            <div className="max-w-md w-full bg-white border border-[#0A2EB8]/20 rounded-3xl p-6 sm:p-7 shadow-lg text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#011C92] text-[#FFC83D] flex items-center justify-center mx-auto">
                {firebaseUser && !isEmailVerified ? (
                  <MailCheck className="w-6 h-6" />
                ) : (
                  <Lock className="w-6 h-6" />
                )}
              </div>

              <h3 className="font-display text-2xl font-bold text-[#0B1230]">
                Sign In
              </h3>

              <p className="text-xs sm:text-sm text-[#0B1230]/75 leading-relaxed">
                Authorised team members only.
              </p>

              {authStatus && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 text-left">
                  {authStatus}
                </div>
              )}

              {authError && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 text-left">
                  {authError}
                </div>
              )}

              {!firebaseUser ? (
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      setAuthError(null);
                      setAuthStatus(null);
                      audio.playClick();
                      try {
                        const res = await signInWithGoogle();
                        if (res.redirected) {
                          setAuthStatus("Redirecting to Google Sign-In...");
                        }
                      } catch (err) {
                        setAuthError(formatGoogleAuthError(err).message);
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="w-full min-h-[48px] py-3 px-5 rounded-full bg-[#3BACFD] hover:bg-[#ffbe26] disabled:opacity-60 text-[#0B1230] font-extrabold text-sm cursor-pointer"
                  >
                    {authBusy ? "Connecting Google..." : "Continue with Google (Admin)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="w-full min-h-[44px] py-2.5 px-5 rounded-full bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[#0A2EB8] font-bold text-xs cursor-pointer"
                  >
                    Sign In with Email &amp; Password
                  </button>
                </div>
              ) : !isEmailVerified ? (
                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    disabled={authBusy}
                    onClick={async () => {
                      setAuthBusy(true);
                      setAuthError(null);
                      setAuthStatus(null);
                      try {
                        const res = await refreshAuthUser();
                        if (!res.emailVerified) {
                          setAuthError("Email still unverified. Click the link in your inbox first, then tap Refresh.");
                        }
                      } catch (err: any) {
                        setAuthError(err?.message || "Could not refresh status.");
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="w-full min-h-[48px] py-3 px-5 rounded-full bg-[#3BACFD] hover:bg-[#ffbe26] text-[#0B1230] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${authBusy ? "animate-spin" : ""}`} />
                    <span>I Verified My Email — Refresh</span>
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={authBusy}
                      onClick={async () => {
                        setAuthBusy(true);
                        setAuthError(null);
                        try {
                          await resendVerificationEmail();
                          setAuthStatus(`Verification link sent to ${firebaseUser.email}.`);
                        } catch (err: any) {
                          setAuthError(err?.message || "Could not resend link.");
                        } finally {
                          setAuthBusy(false);
                        }
                      }}
                      className="min-h-[42px] py-2 px-3 rounded-full border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold text-xs cursor-pointer"
                    >
                      Resend Link
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await logout();
                        setAuthError(null);
                        setAuthStatus(null);
                      }}
                      className="min-h-[42px] py-2 px-3 rounded-full border border-slate-200 text-[#0B1230] font-bold text-xs cursor-pointer"
                    >
                      Switch Account
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1 text-left">
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setAuthBusy(true);
                      setAuthError(null);
                      setAuthStatus(null);
                      try {
                        await verifyAdminInviteCode(inviteCodeInput);
                        audio.playSuccess();
                      } catch (err: any) {
                        setAuthError(err?.message || "Invalid invitation code.");
                      } finally {
                        setAuthBusy(false);
                      }
                    }}
                    className="space-y-2 bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-3.5"
                  >
                    <label className="block">
                      <span className="text-[11px] font-bold text-[#011C92] block mb-1">
                        Have an Admin Invitation Code?
                      </span>
                      <input
                        type="password"
                        required
                        value={inviteCodeInput}
                        onChange={(e) => setInviteCodeInput(e.target.value)}
                        placeholder="Enter server invite code"
                        className="w-full"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full min-h-[42px] py-2 px-4 rounded-full bg-[#011C92] hover:bg-[#0A2EB8] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[#FFC83D]" />
                      <span>{authBusy ? "Verifying..." : "Unlock Admin via Invite"}</span>
                    </button>
                  </form>

                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      setAuthError(null);
                      setAuthStatus(null);
                    }}
                    className="w-full min-h-[46px] py-3 px-5 rounded-full bg-[#3BACFD] hover:bg-[#ffbe26] text-[#0B1230] font-extrabold text-sm cursor-pointer"
                  >
                    Switch to Admin Google Account
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[42px] py-2.5 px-5 rounded-full border border-[#0A2EB8]/20 text-[#0B1230] font-bold text-xs cursor-pointer"
              >
                Return to Step-In Page
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3.5 sm:p-8 space-y-5 sm:space-y-6 max-w-7xl w-full mx-auto">
            {adminNotice && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-950 flex items-center justify-between gap-2">
                <span>{adminNotice}</span>
                <button
                  type="button"
                  onClick={() => setAdminNotice(null)}
                  className="text-xs font-bold underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* 4-KPI Architectural Summary Strip */}
            <div className="bg-[#0B1230]/10 border border-[#0B1230]/12 rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px shadow-[0_12px_32px_-24px_rgba(11,18,48,0.18)]">
              <div className="p-3.5 sm:p-5 bg-white">
                <span className="text-[11px] sm:text-xs font-bold text-[#0B1230]/60 block">
                  Bookings &amp; Requests
                </span>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1230] mt-1 tabular-nums">
                  {bookings.length}
                </p>
                <p className="text-[11px] sm:text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  {bookingRequests.length} reqs · {metrics.confirmedBookings} live ·{" "}
                  {metrics.womenOnlyCount} Women
                </p>
              </div>

              <div className="p-3.5 sm:p-5 bg-white">
                <span className="text-[11px] sm:text-xs font-bold text-[#0B1230]/60 block">
                  Volume / 10% Fee + 18% GST
                </span>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0A2EB8] mt-1 tabular-nums">
                  ₹{metrics.grossRevenue.toLocaleString("en-IN")}
                </p>
                <p className="text-[11px] sm:text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  Fee ₹{metrics.platformFee.toLocaleString("en-IN")} · Host ₹
                  {metrics.partnerPayout.toLocaleString("en-IN")}
                </p>
              </div>

              <div className="p-3.5 sm:p-5 bg-white">
                <span className="text-[11px] sm:text-xs font-bold text-[#0B1230]/60 block">
                  Members &amp; Safety
                </span>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1230] mt-1 tabular-nums">
                  {users.length}
                </p>
                <p className="text-[11px] sm:text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  {metrics.pendingRefunds} refunds · {metrics.openReports} reports ·{" "}
                  {guardianDispatches.length} SOS
                </p>
              </div>

              <div className="p-3.5 sm:p-5 bg-white">
                <span className="text-[11px] sm:text-xs font-bold text-[#0B1230]/60 block">
                  Partners &amp; Chats
                </span>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#19C37D] mt-1 tabular-nums">
                  {canonicalPartners.length || partners.length}
                </p>
                <p className="text-[11px] sm:text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  {metrics.pendingKycPartners} pending KYC · {chatThreads.length} chats
                </p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 border-b border-[#0A2EB8]/15 no-scrollbar">
              {[
                {
                  id: "trace",
                  label: "Trace Everything",
                },
                { id: "bookings", label: `Bookings (${bookings.length})` },
                {
                  id: "blue_light",
                  label: `Blue Light (${
                    hangoutSessions.filter((s) => s.blueLightActive).length
                  } live${
                    safetyAlerts.filter((a) => a.status === "OPEN").length > 0
                      ? ` · ${safetyAlerts.filter((a) => a.status === "OPEN").length} alert`
                      : ""
                  })`,
                },
                {
                  id: "payments",
                  label: `Payments (${metrics.pendingRefunds > 0 ? `${metrics.pendingRefunds} refund` : payments.length})`,
                },
                {
                  id: "partners",
                  label: `Partners & KYC (${metrics.pendingKycPartners > 0 ? `${metrics.pendingKycPartners} pending` : canonicalPartners.length || partners.length})`,
                },
                { id: "users", label: `Members (${users.length})` },
                {
                  id: "moderation",
                  label: `Reviews & Reports (${metrics.openReports + reviews.length})`,
                },
                { id: "categories", label: `Categories (${categories.length})` },
                { id: "notifications", label: "Broadcasts" },
                { id: "logs", label: `Logs (${adminLogs.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setTab(t.id as AdminTab);
                  }}
                  className={`px-3.5 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 whitespace-nowrap cursor-pointer transition-colors min-h-[44px] ${
                    tab === t.id
                      ? t.id === "trace"
                        ? "border-[#0A2EB8] text-[#011C92] bg-[#3BACFD]/25"
                        : "border-[#0A2EB8] text-[#0A2EB8] bg-white"
                      : "border-transparent text-[#0B1230]/65 hover:text-[#0B1230]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 0: TRACK & TRACE EVERYTHING */}
            {tab === "trace" && (
              <AdminTraceExplorer
                bookings={bookings}
                bookingRequests={bookingRequests}
                payments={payments}
                users={users}
                canonicalPartners={canonicalPartners}
                legacyPartners={partners}
                hangoutSessions={hangoutSessions}
                safetyAlerts={safetyAlerts}
                guardianDispatches={guardianDispatches}
                chatThreads={chatThreads}
                feedbacks={feedbacks}
                reviews={reviews}
                availabilitySlots={availabilitySlots}
                reports={reports}
                notifications={notifications}
                adminLogs={adminLogs}
                kycDocCounts={kycDocCounts}
              />
            )}

            {/* TAB 1B: BLUE LIGHT & LIVE MONITORING */}
            {tab === "blue_light" && (
              <div className="space-y-6">
                {/* Privacy Guarantee Notice */}
                <div className="bg-[#F3F7FF] border border-[#0A2EB8]/20 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <BlueLightBeacon
                      state={
                        hangoutSessions.some((s) => s.blueLightActive)
                          ? "active"
                          : "pending"
                      }
                      size="sm"
                    />
                    <div>
                      <p className="text-xs font-extrabold text-[#011C92]">
                        Blue Light Live Verification Monitor
                      </p>
                      <p className="text-[11px] text-[#475569]">
                        Tracks verification timestamps, start/end times, live Blue Light status, SOS alerts, and disputes. Personal 6-character meeting codes stay private to participants and are never readable by Admin.
                      </p>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-[#0A2EB8]/20 text-[11px] font-bold text-[#0A2EB8] whitespace-nowrap shrink-0">
                    <Lock className="w-3.5 h-3.5" />
                    <span>Codes Hidden · Participant Only</span>
                  </span>
                </div>

                {/* Live Summary Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-4">
                    <span className="text-[11px] font-bold text-[#475569]">
                      Live Safe check-in Active
                    </span>
                    <p className="font-display text-2xl font-extrabold text-[#0A2EB8] tabular-nums mt-1">
                      {hangoutSessions.filter((s) => s.blueLightActive).length}
                    </p>
                  </div>
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-4">
                    <span className="text-[11px] font-bold text-[#475569]">
                      Two-Way Verified Sessions
                    </span>
                    <p className="font-display text-2xl font-extrabold text-[#19C37D] tabular-nums mt-1">
                      {
                        hangoutSessions.filter(
                          (s) => s.seekerVerified && s.partnerVerified
                        ).length
                      }
                    </p>
                  </div>
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-4">
                    <span className="text-[11px] font-bold text-[#475569]">
                      Open SOS / Disputes
                    </span>
                    <p className="font-display text-2xl font-extrabold text-rose-600 tabular-nums mt-1">
                      {safetyAlerts.filter((a) => a.status === "OPEN").length}
                    </p>
                  </div>
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-4">
                    <span className="text-[11px] font-bold text-[#475569]">
                      Blue Points Distributed
                    </span>
                    <p className="font-display text-2xl font-extrabold text-[#011C92] tabular-nums mt-1">
                      {hangoutSessions.reduce(
                        (sum, s) => sum + (s.bluePointsAwarded || 0),
                        0
                      )}
                    </p>
                  </div>
                </div>

                {/* SOS Alerts & End-Hangout Disputes Queue */}
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-[#0A2EB8]/10 flex items-center justify-between">
                    <h3 className="font-display text-lg font-bold text-[#0B1230]">
                      SOS Alerts &amp; End-Hangout Disputes ({safetyAlerts.length})
                    </h3>
                  </div>

                  {safetyAlerts.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#475569]">
                      No SOS alerts or completion disputes reported. Live incidents appear here immediately.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {safetyAlerts.map((al) => {
                        const linkedSession = hangoutSessions.find(
                          (s) => s.bookingId === al.bookingId
                        );
                        const busy = resolvingSessionId === al.alertId;
                        return (
                          <div
                            key={al.alertId}
                            className={`p-5 space-y-3 text-xs ${
                              al.status === "OPEN" && al.alertType === "SOS"
                                ? "bg-rose-50/70"
                                : al.status === "OPEN"
                                ? "bg-amber-50/50"
                                : ""
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-extrabold uppercase text-[10px] ${
                                    al.alertType === "SOS"
                                      ? "bg-rose-600 text-white"
                                      : "bg-amber-500 text-[#0B1230]"
                                  }`}
                                >
                                  {al.alertType}
                                </span>
                                <span className="font-bold text-[#0B1230]">
                                  {al.reporterName} ({al.reporterRole})
                                </span>
                                <span className="font-mono text-[11px] text-[#475569]">
                                  Booking #{al.bookingId}
                                </span>
                              </div>
                              <span className="font-bold uppercase text-[#0A2EB8]">
                                {al.status}
                              </span>
                            </div>

                            <p className="text-[#0B1230] font-semibold">
                              Venue: {al.venue}
                              {al.city ? ` (${al.city})` : ""} · {al.details}
                            </p>

                            {(al.reporterPhone ||
                              al.reporterEmail ||
                              al.emergencyContact ||
                              typeof al.guardianCount === "number") && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px] bg-white/80 border border-rose-200 rounded-xl p-2.5">
                                {al.reporterPhone && (
                                  <a
                                    href={`tel:${al.reporterPhone}`}
                                    className="font-bold text-rose-800 underline"
                                  >
                                    Phone: {al.reporterPhone}
                                  </a>
                                )}
                                {al.emergencyContact && (
                                  <a
                                    href={`tel:${al.emergencyContact}`}
                                    className="font-bold text-rose-700 underline"
                                  >
                                    Emergency: {al.emergencyContact}
                                  </a>
                                )}
                                {al.reporterEmail && (
                                  <span className="text-[#475569]">
                                    Email: {al.reporterEmail}
                                  </span>
                                )}
                                {typeof al.guardianCount === "number" && (
                                  <span className="px-2 py-0.5 rounded-full bg-[#011C92] text-white font-bold">
                                    Shared with {al.guardianCount} nearby Safety responders [TO CONFIRM]
                                  </span>
                                )}
                              </div>
                            )}

                            {al.lat !== undefined && al.lng !== undefined && (
                              <a
                                href={`https://www.google.com/maps?q=${al.lat},${al.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-block font-bold text-[#0A2EB8] underline"
                              >
                                Open Reporter Coordinates ({al.lat}, {al.lng}) on Google Maps →
                              </a>
                            )}

                            {al.status !== "RESOLVED" && (
                              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                <input
                                  type="text"
                                  value={alertAdminNotes[al.alertId] || ""}
                                  onChange={(e) =>
                                    setAlertAdminNotes((prev) => ({
                                      ...prev,
                                      [al.alertId]: e.target.value,
                                    }))
                                  }
                                  placeholder="Resolution note for audit log..."
                                  className="flex-1 text-xs"
                                />
                                <div className="flex flex-wrap gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                      setResolvingSessionId(al.alertId);
                                      try {
                                        await resolveHangoutDisputeOrAlertByAdmin({
                                          adminEmail:
                                            firebaseUser?.email || ADMIN_EMAIL,
                                          alert: al,
                                          session: linkedSession,
                                          decision: "acknowledge",
                                          notes:
                                            alertAdminNotes[al.alertId] ||
                                            "Safety alert acknowledged by Admin",
                                        });
                                        setAdminNotice(
                                          `Acknowledged ${al.alertType} alert ${al.alertId}.`
                                        );
                                      } finally {
                                        setResolvingSessionId(null);
                                      }
                                    }}
                                    className="px-3 py-2 rounded-lg bg-white border border-slate-300 font-bold cursor-pointer"
                                  >
                                    Acknowledge
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                      setResolvingSessionId(al.alertId);
                                      try {
                                        await resolveHangoutDisputeOrAlertByAdmin({
                                          adminEmail:
                                            firebaseUser?.email || ADMIN_EMAIL,
                                          alert: al,
                                          session: linkedSession,
                                          decision: "complete_session",
                                          notes:
                                            alertAdminNotes[al.alertId] ||
                                            "Dispute resolved: session completed by Admin",
                                        });
                                        setAdminNotice(
                                          `Resolved ${al.alertId} & marked booking COMPLETED.`
                                        );
                                      } finally {
                                        setResolvingSessionId(null);
                                      }
                                    }}
                                    className="px-3 py-2 rounded-lg bg-[#19C37D] text-[#0B1230] font-extrabold cursor-pointer"
                                  >
                                    Complete Hangout
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={async () => {
                                      setResolvingSessionId(al.alertId);
                                      try {
                                        await resolveHangoutDisputeOrAlertByAdmin({
                                          adminEmail:
                                            firebaseUser?.email || ADMIN_EMAIL,
                                          alert: al,
                                          session: linkedSession,
                                          decision: "cancel_session",
                                          notes:
                                            alertAdminNotes[al.alertId] ||
                                            "Dispute resolved: session cancelled by Admin",
                                        });
                                        setAdminNotice(
                                          `Resolved ${al.alertId} & cancelled hangout.`
                                        );
                                      } finally {
                                        setResolvingSessionId(null);
                                      }
                                    }}
                                    className="px-3 py-2 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                                  >
                                    Cancel Session
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Live & Verified Hangout Sessions Table */}
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-[#0A2EB8]/10">
                    <h3 className="font-display text-lg font-bold text-[#0B1230]">
                      All Verified &amp; Live Hangout Sessions ({hangoutSessions.length})
                    </h3>
                  </div>

                  {hangoutSessions.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#475569]">
                      Confirmed hangouts appear here as soon as participants open their Two-Way Meeting Verification cards.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold text-[#0B1230]/75">
                            <th className="py-3 px-4">Booking ID</th>
                            <th className="py-3 px-4">Participants</th>
                            <th className="py-3 px-4">Activity &amp; Venue</th>
                            <th className="py-3 px-4">Verification Timestamps</th>
                            <th className="py-3 px-4">Blue Light Status</th>
                            <th className="py-3 px-4">Start / End</th>
                            <th className="py-3 px-4">Meeting Codes</th>
                            <th className="py-3 px-4">Timeline</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {hangoutSessions.map((s) => {
                            const fmtTs = (ms?: number) =>
                              ms
                                ? new Date(ms).toLocaleTimeString("en-IN", {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })
                                : "—";
                            return (
                              <tr key={s.bookingId} className="hover:bg-[#F3F7FF]/60">
                                <td className="py-3 px-4 font-mono text-[11px]">
                                  {s.bookingId}
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-bold text-[#0B1230]">
                                    S: {s.seekerName}
                                  </p>
                                  <p className="text-[#475569]">
                                    P: {s.partnerName}
                                  </p>
                                </td>
                                <td className="py-3 px-4">
                                  <p className="font-bold text-[#0B1230]">
                                    {s.activityTitle}
                                  </p>
                                  <p className="text-[#475569]">{s.venue}</p>
                                </td>
                                <td className="py-3 px-4 text-[11px] tabular-nums">
                                  <p>
                                    Seeker leg:{" "}
                                    <strong>
                                      {s.seekerVerified
                                        ? fmtTs(s.seekerVerifiedAtMs)
                                        : "Pending"}
                                    </strong>
                                  </p>
                                  <p>
                                    Partner leg:{" "}
                                    <strong>
                                      {s.partnerVerified
                                        ? fmtTs(s.partnerVerifiedAtMs)
                                        : "Pending"}
                                    </strong>
                                  </p>
                                </td>
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-2">
                                    <BlueLightBeacon
                                      state={
                                        s.status === "COMPLETED"
                                          ? "completed"
                                          : s.blueLightActive
                                          ? "active"
                                          : s.status === "CANCELLED" ||
                                            s.status === "EXPIRED"
                                          ? "stopped"
                                          : "pending"
                                      }
                                      size="sm"
                                    />
                                    <span className="font-bold uppercase text-[11px]">
                                      {s.status.replace(/_/g, " ")}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3 px-4 text-[11px] tabular-nums">
                                  <p>Start: {fmtTs(s.startedAtMs)}</p>
                                  <p>End: {fmtTs(s.endedAtMs)}</p>
                                  {s.bluePointsAwarded > 0 && (
                                    <p className="font-bold text-[#0A2EB8]">
                                      +{s.bluePointsAwarded} pts
                                    </p>
                                  )}
                                </td>
                                <td className="py-3 px-4">
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-100 text-[10px] font-bold text-slate-600">
                                    <Lock className="w-3 h-3" />
                                    <span>Private</span>
                                  </span>
                                </td>
                                <td className="py-3 px-4">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectedSessionId((prev) =>
                                        prev === s.bookingId ? null : s.bookingId
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-lg bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[11px] font-bold text-[#0A2EB8] cursor-pointer"
                                  >
                                    {inspectedSessionId === s.bookingId
                                      ? "Hide"
                                      : "Events"}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}

                  {inspectedSessionId && (
                    <div className="p-5 border-t border-[#0A2EB8]/15 bg-[#F3F7FF]/60 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h4 className="font-display text-sm font-bold text-[#011C92]">
                          Session Audit Timeline · {inspectedSessionId}
                        </h4>
                        <button
                          type="button"
                          onClick={() => setInspectedSessionId(null)}
                          className="text-xs font-bold text-[#0A2EB8] cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                      {inspectedAuditEvents.length === 0 ? (
                        <p className="text-xs text-[#475569]">
                          No audit events recorded yet for this session.
                        </p>
                      ) : (
                        <div className="space-y-1.5 text-xs">
                          {inspectedAuditEvents.map((ev) => (
                            <div
                              key={ev.eventId}
                              className="bg-white border border-[#0A2EB8]/10 rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                            >
                              <div>
                                <span className="font-mono font-bold text-[#0A2EB8] mr-2">
                                  {ev.eventType}
                                </span>
                                <span className="text-[#0B1230]">{ev.summary}</span>
                              </div>
                              <span className="text-[11px] text-[#475569]">
                                {ev.actorName} ({ev.actorRole})
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Nearby Alert Dispatches (Coming soon) */}
                <div className="bg-white border border-rose-200 rounded-2xl overflow-hidden">
                  <div className="p-4 sm:p-5 border-b border-rose-100 flex items-center justify-between gap-2 bg-rose-50/40">
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-[#0B1230]">
                        Nearby Alert Dispatches — Coming soon ({guardianDispatches.length})
                      </h3>
                      <p className="text-[11px] text-[#475569]">
                        Not live yet. Internal placeholder view.
                      </p>
                    </div>
                  </div>
                  {guardianDispatches.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[#475569]">
                      No dispatches recorded.
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {guardianDispatches.slice(0, 20).map((g) => (
                        <div
                          key={g.dispatchId}
                          className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <p className="font-bold text-[#0B1230]">
                              Guardian {g.guardianName} alerted for {g.reporterName} ({g.reporterRole})
                            </p>
                            <p className="text-[11px] text-[#475569]">
                              Venue: {g.venue}
                              {g.city ? ` (${g.city})` : ""} · Booking #{g.bookingId}
                              {typeof g.distanceKm === "number" ? ` · ~${g.distanceKm.toFixed(1)} km away` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {g.lat !== undefined && g.lng !== undefined && (
                              <a
                                href={`https://www.google.com/maps?q=${g.lat},${g.lng}`}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 rounded-lg bg-[#F3F7FF] text-[#0A2EB8] font-bold text-[11px] underline"
                              >
                                GPS Pin
                              </a>
                            )}
                            <span className="px-2.5 py-1 rounded-full bg-rose-100 text-rose-800 font-extrabold uppercase text-[10px]">
                              {g.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 1: ALL BOOKINGS & REQUEST PIPELINE */}
            {tab === "bookings" && (
              <div className="space-y-4">
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-4 h-4 text-[#0B1230]/40 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search seeker, partner, venue, email, phone, or Happy Key PIN..."
                      className="w-full pl-10"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={statusFilter}
                      onChange={(e) => setStatusFilter(e.target.value as any)}
                      className="text-xs font-semibold"
                    >
                      <option value="all">All Statuses</option>
                      <option value="CONFIRMED">CONFIRMED</option>
                      <option value="COMPLETED">COMPLETED</option>
                      <option value="REFUND_PENDING">REFUND_PENDING</option>
                      <option value="CANCELLED">CANCELLED</option>
                      <option value="pending">pending (legacy)</option>
                      <option value="accepted">accepted (legacy)</option>
                      <option value="checked_in">checked_in</option>
                      <option value="completed">completed (legacy)</option>
                    </select>
                    <select
                      value={durationFilter}
                      onChange={(e) => setDurationFilter(e.target.value as any)}
                      className="text-xs font-semibold"
                    >
                      <option value="all">All Durations</option>
                      <option value="30m">30 min (min)</option>
                      <option value="1h">1 hr (+30m)</option>
                      <option value="90m">1 hr 30 min</option>
                      <option value="2h">2 hrs</option>
                      <option value="3h">3 hrs+</option>
                    </select>
                    <select
                      value={cityFilter}
                      onChange={(e) => setCityFilter(e.target.value as any)}
                      className="text-xs font-semibold"
                    >
                      <option value="all">Gurugram and Delhi</option>
                      <option value="Gurugram">Gurugram</option>
                      <option value="Delhi">Delhi</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setWomenOnlyOnly((v) => !v)}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap ${
                        womenOnlyOnly
                          ? "bg-[#011C92] text-white border-[#011C92]"
                          : "bg-white text-[#0B1230] border-[#0A2EB8]/20"
                      }`}
                    >
                      Women-Only Filter
                    </button>
                  </div>
                </div>

                {/* Live Booking Requests Pipeline */}
                {bookingRequests.length > 0 && (
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 space-y-3">
                    <h4 className="font-display text-base font-bold text-[#0B1230]">
                      Pre-Confirmation Requests Pipeline ({bookingRequests.length})
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs tabular-nums">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                            <th className="py-2.5 px-3">Request ID</th>
                            <th className="py-2.5 px-3">Activity &amp; Location</th>
                            <th className="py-2.5 px-3">Schedule</th>
                            <th className="py-2.5 px-3">Price</th>
                            <th className="py-2.5 px-3">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {bookingRequests.slice(0, 15).map((r) => (
                            <tr key={r.requestId}>
                              <td className="py-2.5 px-3 font-mono text-[11px]">{r.requestId}</td>
                              <td className="py-2.5 px-3">
                                <span className="font-bold">{r.activityTitle}</span>
                                <span className="block text-[11px] text-[#475569]">
                                  {r.proposedAltLocation || r.location}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                {r.proposedAltDate || r.requestedDate} ·{" "}
                                {r.proposedAltTime || r.requestedStartTime} ({r.durationMinutes}m)
                              </td>
                              <td className="py-2.5 px-3 font-bold">
                                ₹{r.proposedAltPriceInr ?? r.proposedPriceInr}
                              </td>
                              <td className="py-2.5 px-3 font-bold uppercase text-[11px] text-[#0A2EB8]">
                                {r.status}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Bookings Table */}
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  {filteredBookings.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#0B1230]/65">
                      No booking records match the current filters yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 text-[#0B1230]/70 font-bold">
                            <th className="py-3 px-4">Seeker</th>
                            <th className="py-3 px-4">Experience &amp; Venue</th>
                            <th className="py-3 px-4">Partner</th>
                            <th className="py-3 px-4">Slot</th>
                            <th className="py-3 px-4">90/10 Split</th>
                            <th className="py-3 px-4">Happy Key</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredBookings.map((b) => (
                            <tr
                              key={b.bookingId}
                              className="hover:bg-[#F3F7FF]/60 transition-colors"
                            >
                              <td className="py-3 px-4">
                                <p className="font-bold text-[#0B1230]">{b.seekerName}</p>
                                <p className="text-[11px] text-[#0B1230]/65 tabular-nums">
                                  +91 {b.seekerPhone} · {b.seekerGender}
                                </p>
                              </td>
                              <td className="py-3 px-4 max-w-[220px]">
                                <p className="font-bold text-[#0B1230] truncate">
                                  {b.experienceTitle}
                                </p>
                                <p className="text-[11px] text-[#0B1230]/65 truncate">
                                  {b.venue}
                                </p>
                              </td>
                              <td className="py-3 px-4 font-semibold">{b.partnerName}</td>
                              <td className="py-3 px-4">
                                <p className="font-semibold">{b.dayLabel}</p>
                                <p className="text-[11px] text-[#0B1230]/65">{b.startHour}</p>
                              </td>
                              <td className="py-3 px-4 tabular-nums">
                                <p className="font-bold text-[#0A2EB8]">
                                  ₹{b.chargedPriceInr} · {b.durationLabel}
                                </p>
                                <p className="text-[11px] text-[#0B1230]/65">
                                  Host ₹{b.partnerPayoutInr} / Fee ₹{b.platformFeeInr}
                                </p>
                              </td>
                              <td className="py-3 px-4 font-mono font-bold tabular-nums">
                                {b.happyKeyPin}
                              </td>
                              <td className="py-3 px-4 font-bold uppercase text-[11px]">
                                {b.status}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <select
                                    value={b.status}
                                    onChange={async (e) => {
                                      const next = e.target.value as BookingStatus;
                                      await updateBookingStatus(b.bookingId, next);
                                      await logAdminAction({
                                        action: "UPDATE_BOOKING_STATUS",
                                        targetCollection: "bookings",
                                        targetId: b.bookingId,
                                        details: `Changed status ${b.status} -> ${next}`,
                                      });
                                    }}
                                    className="text-[11px] py-1 px-2 border border-[#0A2EB8]/25 rounded-lg bg-white"
                                  >
                                    <option value="CONFIRMED">CONFIRMED</option>
                                    <option value="checked_in">checked_in</option>
                                    <option value="COMPLETED">COMPLETED</option>
                                    <option value="REFUND_PENDING">REFUND_PENDING</option>
                                    <option value="CANCELLED">CANCELLED</option>
                                    <option value="pending">pending</option>
                                    <option value="accepted">accepted</option>
                                    <option value="completed">completed</option>
                                    <option value="declined">declined</option>
                                    <option value="cancelled">cancelled</option>
                                    <option value="expired">expired</option>
                                  </select>
                                  <button
                                    type="button"
                                    onClick={() => setSelectedBooking(b)}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#F3F7FF] hover:bg-[#0A2EB8] text-[#0A2EB8] hover:text-white font-bold text-[11px] cursor-pointer"
                                  >
                                    Inspect
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {selectedBooking && (
                  <div className="bg-white border border-[#0A2EB8]/25 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-lg font-bold text-[#0B1230]">
                        Booking Audit Detail · {selectedBooking.bookingId}
                      </h4>
                      <button
                        type="button"
                        onClick={() => setSelectedBooking(null)}
                        className="text-xs font-bold text-[#0A2EB8] cursor-pointer"
                      >
                        Close Inspector
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                      <div className="bg-[#F3F7FF] p-3.5 rounded-xl space-y-1">
                        <span className="font-bold text-[#0A2EB8] block">Seeker Details</span>
                        <p className="font-bold">{selectedBooking.seekerName}</p>
                        <p>{selectedBooking.seekerEmail}</p>
                        <p className="tabular-nums">+91 {selectedBooking.seekerPhone}</p>
                      </div>
                      <div className="bg-[#F3F7FF] p-3.5 rounded-xl space-y-1">
                        <span className="font-bold text-[#0A2EB8] block">Experience &amp; Partner</span>
                        <p className="font-bold">{selectedBooking.experienceTitle}</p>
                        <p>Partner: {selectedBooking.partnerName}</p>
                        <p>Venue: {selectedBooking.venue}</p>
                      </div>
                      <div className="bg-[#F3F7FF] p-3.5 rounded-xl space-y-1 tabular-nums">
                        <span className="font-bold text-[#0A2EB8] block">Ledger &amp; Pin</span>
                        <p>Charged: ₹{selectedBooking.chargedPriceInr}</p>
                        <p>
                          Partner ₹{selectedBooking.partnerPayoutInr} · Fee ₹
                          {selectedBooking.platformFeeInr}
                        </p>
                        <p className="font-mono font-bold">
                          Happy Key PIN: {selectedBooking.happyKeyPin}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: PAYMENTS, PLATFORM FEE (10% + 18% GST) & REFUND QUEUE */}
            {tab === "payments" && (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-[#0A2EB8]/10 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-lg font-bold flex items-center gap-2">
                      <Receipt className="w-4 h-4 text-[#0A2EB8]" />
                      <span>Payments, Payout Settlements &amp; Refunds ({payments.length})</span>
                    </h3>
                    <p className="text-xs text-[#475569]">
                      100% partner payout (0% commission), 10% platform fee + 18% GST on fee, UPI settlement toggles, and refund approvals.
                    </p>
                  </div>
                </div>
                {payments.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#0B1230]/65">
                    No verified payment records yet. Server-verified Seeker checkouts appear here automatically.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs tabular-nums">
                      <thead>
                        <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                          <th className="py-3 px-4">Payment &amp; Booking</th>
                          <th className="py-3 px-4">Gateway</th>
                          <th className="py-3 px-4">Total / Partner (100%) / Fee+GST</th>
                          <th className="py-3 px-4">Payment Status</th>
                          <th className="py-3 px-4">Payout</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {payments.map((p) => (
                          <tr key={p.paymentId} className="hover:bg-[#F3F7FF]/50">
                            <td className="py-3 px-4">
                              <p className="font-mono font-bold text-[#0B1230]">{p.paymentId}</p>
                              <p className="font-mono text-[11px] text-[#475569]">{p.bookingId}</p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="uppercase font-bold">{p.gateway}</p>
                              <p className="font-mono text-[10px] text-[#475569]">
                                {p.gatewayPaymentId || p.gatewayOrderId}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-bold text-[#0A2EB8]">₹{p.amountInr}</p>
                              <p className="text-[11px] text-[#475569]">
                                Partner ₹{p.partnerPayoutInr} · Fee ₹{p.platformFeeInr}
                              </p>
                            </td>
                            <td className="py-3 px-4 font-bold uppercase text-[11px]">
                              {p.status}
                              {p.refundReason && (
                                <span className="block font-normal normal-case text-rose-700">
                                  {p.refundReason}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 font-bold uppercase text-[11px]">
                              {p.payoutStatus}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {p.status === "CAPTURED" && p.payoutStatus === "PENDING" && (
                                  <button
                                    type="button"
                                    onClick={() => settlePartnerPayoutByAdmin(p)}
                                    className="px-2.5 py-1.5 rounded-lg bg-[#19C37D] text-[#0B1230] font-bold text-[11px] cursor-pointer"
                                  >
                                    Settle Payout
                                  </button>
                                )}
                                {p.status === "REFUND_PENDING" && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => resolveRefundByAdmin(p, "refund")}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#3BACFD] text-[#0021A5] font-extrabold text-[11px] cursor-pointer"
                                    >
                                      Approve Refund
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => resolveRefundByAdmin(p, "reject")}
                                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-[#0B1230] font-bold text-[11px] cursor-pointer"
                                    >
                                      Keep Active
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: HANGOUT PARTNERS & KYC APPROVAL */}
            {tab === "partners" && (
              <div className="space-y-4">
                <form
                  onSubmit={handlePublishPartnerProfile}
                  className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-extrabold text-[#0021A5]">
                        Publish Hangout Partner Profile to Firestore
                      </h3>
                      <p className="text-[11px] text-[#0B1230]/65">
                        Creates or updates <code>partner_profiles/{newPartnerSlug || "..."}</code> with zero fake ratings or reviews.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        aria-label="Pre-fill featured Hangout Partner profile"
                        defaultValue=""
                        onChange={(e) => {
                          const chosen = FEATURED_PROFILES.find((p) => p.partnerId === e.target.value);
                          if (!chosen) return;
                          setNewPartnerName(chosen.displayName);
                          setNewPartnerSlug(chosen.partnerId);
                          setNewPartnerGender(chosen.gender);
                          setNewPartnerCity(chosen.city);
                          setNewPartnerHubs(chosen.hubs.join(", "));
                          setNewPartnerInterests(chosen.activities.join(", "));
                          setNewPartnerBio(chosen.bio || "");
                          setNewPartnerRate30m(String(chosen.pricing30mInr));
                        }}
                        className="px-3 py-1.5 rounded-full bg-[#F3F7FF] border border-[#0021A5]/20 text-[#0021A5] text-[11px] font-bold cursor-pointer"
                      >
                        <option value="">Pre-fill profile ({FEATURED_PROFILES.length})</option>
                        {FEATURED_PROFILES.map((fp) => (
                          <option key={fp.partnerId} value={fp.partnerId}>
                            {fp.displayName} ({fp.city})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={publishingPartner}
                        onClick={handlePublishAllFeaturedProfiles}
                        className="px-3 py-1.5 rounded-full bg-[#0021A5] hover:bg-[#001980] disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer"
                      >
                        Publish all {FEATURED_PROFILES.length}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">Full Name</span>
                      <input
                        type="text"
                        required
                        value={newPartnerName}
                        onChange={(e) => setNewPartnerName(e.target.value)}
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">Profile ID / URL slug</span>
                      <input
                        type="text"
                        required
                        value={newPartnerSlug}
                        onChange={(e) => setNewPartnerSlug(e.target.value)}
                        className="w-full font-mono"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">City</span>
                      <select
                        value={newPartnerCity}
                        onChange={(e) => setNewPartnerCity(e.target.value as "Gurugram" | "Delhi")}
                        className="w-full"
                      >
                        <option value="Gurugram">Gurugram</option>
                        <option value="Delhi">Delhi</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">Rate / 30 min (₹)</span>
                      <input
                        type="number"
                        min={99}
                        max={50000}
                        required
                        value={newPartnerRate30m}
                        onChange={(e) => setNewPartnerRate30m(e.target.value)}
                        className="w-full tabular-nums"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">Interests (comma-separated)</span>
                      <input
                        type="text"
                        required
                        value={newPartnerInterests}
                        onChange={(e) => setNewPartnerInterests(e.target.value)}
                        placeholder="Long Drive, Walk & Talk, Coffee, Startup Discussion"
                        className="w-full"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">Public Meetup Areas (comma-separated)</span>
                      <input
                        type="text"
                        required
                        value={newPartnerHubs}
                        onChange={(e) => setNewPartnerHubs(e.target.value)}
                        placeholder="CyberHub, Sector 29, Connaught Place"
                        className="w-full"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-[140px_1fr] gap-3 text-xs">
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">Gender</span>
                      <select
                        value={newPartnerGender}
                        onChange={(e) => setNewPartnerGender(e.target.value as "male" | "female" | "other")}
                        className="w-full"
                      >
                        <option value="male">Male</option>
                        <option value="female">Female</option>
                        <option value="other">Other</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="font-bold text-[#0B1230]">Short Bio</span>
                      <input
                        type="text"
                        maxLength={500}
                        value={newPartnerBio}
                        onChange={(e) => setNewPartnerBio(e.target.value)}
                        className="w-full"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <span className="text-[11px] text-[#0B1230]/60">
                      Live profile URL: <code>/partners/{newPartnerSlug.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "_") || "partner"}</code>
                    </span>
                    <button
                      type="submit"
                      disabled={publishingPartner}
                      className="min-h-[38px] px-5 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-xs font-extrabold cursor-pointer disabled:opacity-60"
                    >
                      {publishingPartner ? "Publishing..." : "Publish to Firestore"}
                    </button>
                  </div>
                </form>

                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                {partners.length === 0 && canonicalPartners.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#0B1230]/65">
                    No Hangout Partner applications in Firestore yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 text-[#0B1230]/70 font-bold">
                          <th className="py-3 px-4">Partner Name</th>
                          <th className="py-3 px-4">City &amp; Hubs</th>
                          <th className="py-3 px-4">Activities &amp; Rates</th>
                          <th className="py-3 px-4">KYC Docs</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Admin Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(canonicalPartners.length > 0
                          ? canonicalPartners.map((cp) => ({
                              partnerId: cp.partnerId,
                              partnerUid: cp.uid,
                              displayName: cp.displayName,
                              gender: cp.gender,
                              rating: cp.ratingAvg,
                              sessions: cp.completedCount,
                              city: cp.city,
                              hubsText: cp.hubs.join(", "),
                              activitiesText: cp.activities.join(" · "),
                              ratesText: `₹${cp.pricing30mInr} / ₹${cp.pricing1hInr} / ₹${cp.pricing2hInr} / ₹${cp.pricing3hInr ?? (cp.pricing2hInr + cp.pricing1hInr)}`,
                              docCount: kycDocCounts[cp.partnerId] ?? 0,
                              docPaths: kycDocPathsByPartner[cp.partnerId] || [],
                              status: cp.verificationStatus,
                              isLive: cp.isActive,
                            }))
                          : partners.map((p) => ({
                              partnerId: p.partnerId,
                              partnerUid: p.ownerUid,
                              displayName: p.displayName,
                              gender: p.gender,
                              rating: p.rating,
                              sessions: p.totalSessions,
                              city: p.city,
                              hubsText: p.hub,
                              activitiesText: p.experienceTitle,
                              ratesText: "₹99 / ₹199 / ₹449 / ₹649",
                              docCount: 0,
                              docPaths: [] as string[],
                              status: p.kycStatus,
                              isLive: p.active,
                            }))
                        ).map((row) => (
                          <tr key={row.partnerId} className="hover:bg-[#F3F7FF]/50">
                            <td className="py-3 px-4">
                              <p className="font-bold text-[#0B1230]">{row.displayName}</p>
                              <p className="text-[11px] text-[#0B1230]/60">
                                {row.gender} · ★ {row.rating} · {row.sessions} sessions
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold">{row.city}</p>
                              <p className="text-[11px] text-[#0B1230]/65 max-w-[180px] truncate">
                                {row.hubsText}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold max-w-[220px] truncate">
                                {row.activitiesText}
                              </p>
                              <p className="text-[11px] text-[#0A2EB8] font-bold tabular-nums">
                                {row.ratesText}
                              </p>
                            </td>
                            <td className="py-3 px-4 font-semibold">
                              <p>
                                {row.docCount > 0
                                  ? `${row.docCount} private file(s)`
                                  : "No files uploaded"}
                              </p>
                              {row.docPaths.length > 0 && (
                                <p className="text-[10px] font-mono text-[#475569] max-w-[160px] truncate">
                                  {row.docPaths[0].split("/").pop()}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4 font-bold uppercase text-[11px]">
                              {row.status} · {row.isLive ? "Active" : "Offline"}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdatePartnerKyc(
                                      row.partnerId,
                                      row.partnerUid,
                                      row.displayName,
                                      "verified",
                                      true
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-[#19C37D] text-[#0B1230] font-bold text-[11px] cursor-pointer"
                                >
                                  {(row.status === "approved" || row.status === "verified") &&
                                  row.isLive
                                    ? "Live ✓"
                                    : "Verify & Go Live"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdatePartnerKyc(
                                      row.partnerId,
                                      row.partnerUid,
                                      row.displayName,
                                      "suspended",
                                      false
                                    )
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-200 hover:bg-rose-100 text-[#0B1230] font-bold text-[11px] cursor-pointer"
                                >
                                  Suspend
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                </div>
              </div>
            )}

            {/* TAB 4: SEEKERS & MEMBERS DIRECTORY */}
            {tab === "users" && (
              <div className="space-y-4">
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-[#0B1230]/40 absolute left-3.5 top-3" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search member name, email, phone, or city..."
                      className="w-full pl-10 text-xs"
                    />
                  </div>
                  <select
                    value={userRoleFilter}
                    onChange={(e) => setUserRoleFilter(e.target.value as any)}
                    className="text-xs font-semibold"
                  >
                    <option value="all">All Roles ({users.length})</option>
                    <option value="seeker">
                      Seekers ({users.filter((u) => u.role === "seeker").length})
                    </option>
                    <option value="partner">
                      Partner Signups ({users.filter((u) => u.role === "partner").length})
                    </option>
                  </select>
                </div>

                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  {filteredUsers.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#0B1230]/65">
                      No member profiles match that filter.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 text-[#0B1230]/70 font-bold">
                            <th className="py-3 px-4">Member</th>
                            <th className="py-3 px-4">Phone &amp; Emergency</th>
                            <th className="py-3 px-4">City / Hub</th>
                            <th className="py-3 px-4">Govt ID Check</th>
                            <th className="py-3 px-4">KYC / Status</th>
                            <th className="py-3 px-4 text-right">Controls</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredUsers.map((u) => (
                            <tr key={u.uid} className="hover:bg-[#F3F7FF]/50">
                              <td className="py-3 px-4">
                                <p className="font-bold text-[#0B1230]">{u.name}</p>
                                <p className="text-[11px] text-[#0B1230]/65">
                                  {u.email} · {u.role} · {u.gender}
                                </p>
                              </td>
                              <td className="py-3 px-4 tabular-nums">
                                <p>+91 {u.phone}</p>
                                <p className="text-[11px] text-[#0B1230]/65">
                                  {u.emergencyContact
                                    ? `SOS: +91 ${u.emergencyContact}`
                                    : "SOS: Not submitted yet"}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-semibold">{u.city}</p>
                                <p className="text-[11px] text-[#0B1230]/65">
                                  {u.preferredHub}
                                </p>
                              </td>
                              <td className="py-3 px-4 tabular-nums">
                                {u.govtIdLast4 && u.govtIdType
                                  ? `${u.govtIdType} · ****${u.govtIdLast4}`
                                  : "KYC not started"}
                              </td>
                              <td className="py-3 px-4 font-bold text-[11px]">
                                {u.kycVerified ? "Verified ✓" : "KYC Pending"} ·{" "}
                                {u.suspended ? "Suspended" : "Active"}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserKyc(u)}
                                    className="px-2.5 py-1 rounded-lg bg-[#F3F7FF] border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold cursor-pointer"
                                  >
                                    {u.kycVerified ? "Unverify" : "Approve KYC"}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserSuspended(u)}
                                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-[#0B1230] font-bold cursor-pointer"
                                  >
                                    {u.suspended ? "Restore" : "Suspend"}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: REVIEWS MODERATION & SAFETY REPORTS */}
            {tab === "moderation" && (
              <div className="space-y-6">
                {/* Safety Reports */}
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-[#0A2EB8]/10 flex items-center gap-2">
                    <Flag className="w-4 h-4 text-[#0A2EB8]" />
                    <h3 className="font-display text-lg font-bold">
                      Community Safety Reports ({reports.length})
                    </h3>
                  </div>
                  {reports.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#475569]">
                      No safety reports logged yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                            <th className="py-3 px-4">Experience Flagged</th>
                            <th className="py-3 px-4">Reason &amp; Details</th>
                            <th className="py-3 px-4">Reporter</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Moderation</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {reports.map((rep) => (
                            <tr key={rep.reportId}>
                              <td className="py-3 px-4 max-w-[220px]">
                                <p className="font-bold truncate">{rep.experienceTitle}</p>
                                <p className="text-[11px] text-[#475569]">
                                  Host: {rep.partnerName} · {rep.city}
                                </p>
                              </td>
                              <td className="py-3 px-4 max-w-[260px]">
                                <p className="font-semibold text-rose-700">
                                  {REPORT_REASON_LABELS[rep.reason]}
                                </p>
                                {rep.details && (
                                  <p className="text-[11px] text-[#475569] mt-0.5 line-clamp-2">
                                    {rep.details}
                                  </p>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-semibold">{rep.reporterName}</p>
                                <p className="text-[11px] text-[#475569]">{rep.reporterEmail}</p>
                              </td>
                              <td className="py-3 px-4 font-bold uppercase text-[11px]">
                                {rep.status}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <select
                                  value={rep.status}
                                  onChange={async (e) => {
                                    const nextStatus = e.target.value as ReportStatus;
                                    await updateContentReportStatus(rep.reportId, nextStatus);
                                    await logAdminAction({
                                      action: "MODERATE_SAFETY_REPORT",
                                      targetCollection: "reports",
                                      targetId: rep.reportId,
                                      details: `Changed report status -> ${nextStatus}`,
                                    });
                                  }}
                                  className="text-[11px] py-1 px-2 border border-[#0A2EB8]/25 rounded-lg bg-white"
                                >
                                  <option value="open">open</option>
                                  <option value="reviewing">reviewing</option>
                                  <option value="resolved">resolved</option>
                                  <option value="dismissed">dismissed</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Reviews Moderation */}
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-[#0A2EB8]/10 flex items-center gap-2">
                    <Star className="w-4 h-4 text-[#FFC83D]" />
                    <h3 className="font-display text-lg font-bold">
                      Verified Reviews Moderation ({reviews.length})
                    </h3>
                  </div>
                  {reviews.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#475569]">
                      No post-session reviews submitted yet.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                            <th className="py-3 px-4">Reviewer</th>
                            <th className="py-3 px-4">Rating &amp; Comment</th>
                            <th className="py-3 px-4">Booking / Partner</th>
                            <th className="py-3 px-4">Visibility</th>
                            <th className="py-3 px-4 text-right">Moderate</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {reviews.map((rev) => (
                            <tr key={rev.reviewId}>
                              <td className="py-3 px-4 font-bold">{rev.seekerName}</td>
                              <td className="py-3 px-4 max-w-[280px]">
                                <span className="font-bold text-[#0A2EB8]">
                                  ★ {rev.rating}/5
                                </span>
                                <p className="text-[#475569] mt-0.5">{rev.comment}</p>
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px]">
                                {rev.bookingId}
                              </td>
                              <td className="py-3 px-4 font-bold uppercase text-[11px]">
                                {rev.status}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <select
                                  value={rev.status}
                                  onChange={async (e) => {
                                    const next = e.target.value as
                                      | "published"
                                      | "flagged"
                                      | "hidden";
                                    await moderateReviewByAdmin(rev.reviewId, next);
                                    await logAdminAction({
                                      action: "MODERATE_REVIEW",
                                      targetCollection: "reviews",
                                      targetId: rev.reviewId,
                                      details: `Changed review visibility -> ${next}`,
                                    });
                                  }}
                                  className="text-[11px] py-1 px-2 border border-[#0A2EB8]/25 rounded-lg bg-white"
                                >
                                  <option value="published">published</option>
                                  <option value="flagged">flagged</option>
                                  <option value="hidden">hidden</option>
                                </select>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 6: ACTIVITY CATEGORIES MANAGEMENT */}
            {tab === "categories" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-lg font-bold flex items-center gap-2">
                      <FolderPlus className="w-4 h-4 text-[#0A2EB8]" />
                      <span>Add / Update Category</span>
                    </h3>
                    <button
                      type="button"
                      onClick={async () => {
                        const count = await seedDefaultActivityCategories();
                        await logAdminAction({
                          action: "SEED_CATEGORIES",
                          targetCollection: "activity_categories",
                          targetId: "defaults",
                          details: `Seeded ${count} default categories`,
                        });
                        setAdminNotice(`Seeded ${count} default activity categories.`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[11px] font-bold text-[#0A2EB8] cursor-pointer"
                    >
                      Seed Defaults
                    </button>
                  </div>

                  <form onSubmit={handleSaveCategory} className="space-y-3 text-xs">
                    <div className="grid grid-cols-3 gap-2">
                      <label className="block col-span-2">
                        <span className="font-semibold block mb-1">Category Name *</span>
                        <input
                          type="text"
                          required
                          value={catName}
                          onChange={(e) => setCatName(e.target.value)}
                          placeholder="e.g. Weekend Pickleball"
                          className="w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold block mb-1">Icon *</span>
                        <input
                          type="text"
                          required
                          value={catIcon}
                          onChange={(e) => setCatIcon(e.target.value)}
                          className="w-full"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <label className="block">
                        <span className="font-semibold block mb-1">Slug *</span>
                        <input
                          type="text"
                          value={catSlug}
                          onChange={(e) => setCatSlug(e.target.value)}
                          placeholder="pickleball"
                          className="w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold block mb-1">Min ₹</span>
                        <input
                          type="number"
                          value={catPrice}
                          onChange={(e) => setCatPrice(e.target.value)}
                          className="w-full"
                        />
                      </label>
                      <label className="block">
                        <span className="font-semibold block mb-1">Sort Order</span>
                        <input
                          type="number"
                          value={catOrder}
                          onChange={(e) => setCatOrder(e.target.value)}
                          className="w-full"
                        />
                      </label>
                    </div>

                    <label className="block">
                      <span className="font-semibold block mb-1">Description *</span>
                      <textarea
                        required
                        minLength={4}
                        maxLength={240}
                        rows={3}
                        value={catDesc}
                        onChange={(e) => setCatDesc(e.target.value)}
                        placeholder="Short summary for filters & partner onboarding..."
                        className="w-full"
                      />
                    </label>

                    <button
                      type="submit"
                      disabled={savingCat}
                      className="btn w-full text-xs"
                    >
                      {savingCat ? "Saving..." : "Save Activity Category"}
                    </button>
                  </form>
                </div>

                <div className="lg:col-span-7 bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-3">
                  <h3 className="font-display text-lg font-bold">
                    Live Marketplace Categories ({categories.length})
                  </h3>
                  <div className="space-y-2.5">
                    {categories.map((cat) => (
                      <div
                        key={cat.categoryId}
                        className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#0B1230]">
                            {cat.icon} {cat.name}{" "}
                            <span className="font-mono text-[11px] text-[#475569]">
                              ({cat.categoryId})
                            </span>
                          </p>
                          <p className="text-[11px] text-[#475569] truncate">
                            {cat.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await upsertActivityCategoryByAdmin({
                              categoryId: cat.categoryId,
                              name: cat.name,
                              slug: cat.slug,
                              description: cat.description,
                              icon: cat.icon,
                              baseMinPriceInr: cat.baseMinPriceInr,
                              sortOrder: cat.sortOrder,
                              isActive: !cat.isActive,
                            });
                            await logAdminAction({
                              action: "TOGGLE_CATEGORY_ACTIVE",
                              targetCollection: "activity_categories",
                              targetId: cat.categoryId,
                              details: `Set isActive=${!cat.isActive}`,
                            });
                          }}
                          className={`px-3 py-1.5 rounded-lg font-bold text-[11px] cursor-pointer shrink-0 ${
                            cat.isActive
                              ? "bg-[#19C37D] text-[#0B1230]"
                              : "bg-slate-200 text-[#475569]"
                          }`}
                        >
                          {cat.isActive ? "Active" : "Paused"}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 7: NOTIFICATION BROADCASTS */}
            {tab === "notifications" && (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 max-w-2xl space-y-4">
                <h3 className="font-display text-lg font-bold flex items-center gap-2">
                  <Bell className="w-4 h-4 text-[#0A2EB8]" />
                  <span>Send Operational Notification Broadcast</span>
                </h3>
                <form onSubmit={handleSendBroadcast} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block">
                      <span className="font-semibold block mb-1">Target Audience</span>
                      <select
                        value={broadcastAudience}
                        onChange={(e) => setBroadcastAudience(e.target.value as any)}
                        className="w-full"
                      >
                        <option value="all_seekers">
                          All Seekers ({users.filter((u) => u.role === "seeker").length})
                        </option>
                        <option value="all_partners">
                          All Partners ({users.filter((u) => u.role === "partner").length})
                        </option>
                        <option value="single_uid">Specific Member UID</option>
                      </select>
                    </label>
                    {broadcastAudience === "single_uid" && (
                      <label className="block">
                        <span className="font-semibold block mb-1">Member UID *</span>
                        <input
                          type="text"
                          required
                          value={broadcastTargetUid}
                          onChange={(e) => setBroadcastTargetUid(e.target.value)}
                          placeholder="Firebase UID"
                          className="w-full font-mono"
                        />
                      </label>
                    )}
                  </div>

                  <label className="block">
                    <span className="font-semibold block mb-1">Title *</span>
                    <input
                      type="text"
                      required
                      maxLength={120}
                      value={broadcastTitle}
                      onChange={(e) => setBroadcastTitle(e.target.value)}
                      placeholder="e.g. Weekend Sunrise Cohort Spots Open!"
                      className="w-full"
                    />
                  </label>

                  <label className="block">
                    <span className="font-semibold block mb-1">Message Body *</span>
                    <textarea
                      required
                      maxLength={400}
                      rows={3}
                      value={broadcastBody}
                      onChange={(e) => setBroadcastBody(e.target.value)}
                      placeholder="Enter verified notice or platform announcement..."
                      className="w-full"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={sendingBroadcast}
                    className="btn text-xs inline-flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{sendingBroadcast ? "Sending..." : "Send Notification"}</span>
                  </button>
                </form>
              </div>
            )}

            {/* TAB 8: IMMUTABLE ADMIN LOGS & POLICY RULES */}
            {tab === "logs" && (
              <div className="space-y-6">
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-[#0A2EB8]/10 flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#0A2EB8]" />
                    <h3 className="font-display text-lg font-bold">
                      Immutable Admin Audit Logs ({adminLogs.length})
                    </h3>
                  </div>
                  {adminLogs.length === 0 ? (
                    <div className="p-8 text-center text-xs text-[#475569]">
                      No admin actions recorded yet. Approvals, suspensions, payout settlements, refunds, and moderation actions log here immutably.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                            <th className="py-3 px-4">Action</th>
                            <th className="py-3 px-4">Target</th>
                            <th className="py-3 px-4">Admin</th>
                            <th className="py-3 px-4">Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {adminLogs.map((log) => (
                            <tr key={log.logId}>
                              <td className="py-3 px-4 font-mono font-bold text-[#0A2EB8]">
                                {log.action}
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px]">
                                {log.targetCollection}/{log.targetId}
                              </td>
                              <td className="py-3 px-4 text-[#475569]">{log.adminEmail}</td>
                              <td className="py-3 px-4 text-[#0B1230]">{log.details || "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0A2EB8]">
                      <IndianRupee className="w-4 h-4" />
                      <span>Pricing: 0% Commission · 10% Platform Fee + 18% GST on Fee</span>
                    </div>
                    <div className="space-y-2 text-xs tabular-nums">
                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <span>30 Min Minimum (Starter)</span>
                        <span className="font-bold">Partner ₹199 · Fee ₹20 · GST ₹4 · Total ₹223</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <span>1 Hour (+30m Upgrade)</span>
                        <span className="font-bold">Partner ₹398 · Fee ₹40 · GST ₹7 · Total ₹445</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-slate-100">
                        <span>2 Hours Hangout</span>
                        <span className="font-bold">Partner ₹796 · Fee ₹80 · GST ₹14 · Total ₹890</span>
                      </div>
                      <div className="flex justify-between py-2">
                        <span>3 Hours+ Extended</span>
                        <span className="font-bold">Partner ₹1,194 · Fee ₹119 · GST ₹21 · Total ₹1,334</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-3">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#0A2EB8]">
                      <Calendar className="w-4 h-4" />
                      <span>Safety &amp; Scheduling Enforcements</span>
                    </div>
                    <ul className="space-y-2 text-xs text-[#0B1230]/80 leading-relaxed">
                      <li className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
                        <span>Server-verified checkout required before any booking enters CONFIRMED.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <span>Atomic slot HELD/BOOKED locks prevent double booking.</span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Ban className="w-4 h-4 text-[#0A2EB8] shrink-0 mt-0.5" />
                        <span>Invite-only Admin access enforced on both Express server &amp; Firestore rules.</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
