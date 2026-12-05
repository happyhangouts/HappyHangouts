import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertTriangle,
  Award,
  Bell,
  Calendar,
  CalendarCheck,
  Check,
  CheckCircle2,
  IndianRupee,
  LayoutDashboard,
  MapPin,
  MessageCircle,
  Radio,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { OperationType, db, handleFirestoreError } from "../lib/firebase";
import { useAuth } from "../contexts/AuthContext";
import {
  BookingRecord,
  PartnerRecord,
  subscribePartnerBookings,
  updateBookingStatus,
} from "../lib/bookings";
import {
  PartnerAvailabilitySlotRecord,
  PartnerPrivateDetailsRecord,
  PartnerProfileRecord,
  subscribeMyPartnerProfile,
  subscribePartnerAvailability,
  subscribePartnerPrivateDetails,
} from "../lib/partners";
import PartnerOnboardingTab from "./PartnerOnboardingTab";
import PartnerAvailabilityTab from "./PartnerAvailabilityTab";
import PartnerBookingRequestsPanel from "./PartnerBookingRequestsPanel";
import RateOptimizerCard from "./RateOptimizerCard";
import NotificationsCenter from "./NotificationsCenter";
import BlueLightBeacon from "./BlueLightBeacon";
import BlueLightTrustStrip from "./BlueLightTrustStrip";
import HangoutPassCard from "./HangoutPassCard";
import MergingHandsAnimationModal from "./MergingHandsAnimationModal";
import ActiveHangoutModal from "./ActiveHangoutModal";
import HangoutChatDrawer, { HangoutChatContext } from "./HangoutChatDrawer";
import { HangoutMessageThreadItem } from "./HangoutMessagesDrawer";
import BlueLightGuardiansPanel from "./BlueLightGuardiansPanel";
import ReviewModal from "./ReviewModal";
import { BlueLightOrbs } from "./BlueLightRatingScale";
import {
  HangoutChatThreadRecord,
  getCanonicalChatThreadId,
  subscribeMyHangoutChats,
} from "../lib/chat";
import {
  BookingRequestRecord,
  HangoutFeedbackRecord,
  ReviewRecord,
  subscribePartnerBookingRequests,
  subscribePartnerPublishedReviews,
  subscribePartnerSubmittedFeedback,
} from "../lib/marketplace";
import { PaymentRecord, subscribePartnerPayments } from "../lib/payments";
import { NotificationRecord, subscribeMyNotifications } from "../lib/notifications";
import {
  GuardianDispatchRecord,
  HangoutSessionRecord,
  claimBluePointsForCompletedSession,
  subscribeGuardianSosDispatches,
  subscribeMyHangoutSessions,
} from "../lib/hangoutSessions";
import { audio } from "../utils/audio";

interface PartnerPortalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  onOpenAdmin?: () => void;
  embedded?: boolean;
  backLabel?: string;
}

type PartnerPortalTab =
  | "requests"
  | "messages"
  | "guardians"
  | "schedule"
  | "availability"
  | "earnings"
  | "profile";

export default function PartnerPortal({
  isOpen,
  onClose,
  onOpenAuth,
  onOpenAdmin,
  embedded = false,
  backLabel,
}: PartnerPortalProps) {
  const { firebaseUser, userProfile, isAdmin } = useAuth();

  const [tab, setTab] = useState<PartnerPortalTab>("requests");
  const [partnerProfile, setPartnerProfile] =
    useState<PartnerProfileRecord | null>(null);
  const [privateDetails, setPrivateDetails] =
    useState<PartnerPrivateDetailsRecord | null>(null);
  const [availabilitySlots, setAvailabilitySlots] = useState<
    PartnerAvailabilitySlotRecord[]
  >([]);
  const [legacyPartnerDoc, setLegacyPartnerDoc] =
    useState<PartnerRecord | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookingRequests, setBookingRequests] = useState<BookingRequestRecord[]>([]);
  const [partnerPayments, setPartnerPayments] = useState<PaymentRecord[]>([]);
  const [partnerReviews, setPartnerReviews] = useState<ReviewRecord[]>([]);
  const [submittedFeedbacks, setSubmittedFeedbacks] = useState<
    HangoutFeedbackRecord[]
  >([]);
  const [reviewBooking, setReviewBooking] = useState<BookingRecord | null>(null);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Blue Light & Two-Way Meeting Verification state
  const [hangoutSessions, setHangoutSessions] = useState<HangoutSessionRecord[]>(
    []
  );
  const [activeHangoutPair, setActiveHangoutPair] = useState<{
    booking: BookingRecord;
    session: HangoutSessionRecord;
  } | null>(null);
  const [handsIntroPair, setHandsIntroPair] = useState<{
    booking: BookingRecord;
    session: HangoutSessionRecord;
  } | null>(null);
  const [activeChat, setActiveChat] = useState<HangoutChatContext | null>(null);
  const [partnerChats, setPartnerChats] = useState<HangoutChatThreadRecord[]>([]);
  const [guardianDispatches, setGuardianDispatches] = useState<
    GuardianDispatchRecord[]
  >([]);
  const seenActivationIdsRef = useRef<Set<string>>(new Set());
  const hydratedRef = useRef(false);

  useEffect(() => {
    if ((!embedded && !isOpen) || !firebaseUser) return;

    const unsubProfile = subscribeMyPartnerProfile(firebaseUser.uid, (prof) => {
      setPartnerProfile(prof);
      setProfileLoaded(true);
      if (!prof) {
        setTab("profile");
      }
    });

    const unsubSlots = subscribePartnerAvailability(firebaseUser.uid, (slots) => {
      setAvailabilitySlots(slots);
    });

    const unsubLegacy = onSnapshot(
      query(collection(db, "partners"), where("ownerUid", "==", firebaseUser.uid)),
      (snap) => {
        setLegacyPartnerDoc(
          snap.empty ? null : (snap.docs[0].data() as PartnerRecord)
        );
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "partners")
    );

    const unsubBookings = subscribePartnerBookings(firebaseUser.uid, (rows) => {
      setBookings(rows);
    });

    const unsubRequests = subscribePartnerBookingRequests(firebaseUser.uid, (rows) => {
      setBookingRequests(rows);
    });

    const unsubPayments = subscribePartnerPayments(firebaseUser.uid, (rows) => {
      setPartnerPayments(rows);
    });

    const unsubNotifs = subscribeMyNotifications(firebaseUser.uid, (rows) => {
      setNotifications(rows);
    });

    const unsubSessions = subscribeMyHangoutSessions(
      firebaseUser.uid,
      "partner",
      (rows) => {
        setHangoutSessions(rows);
      }
    );

    const unsubFeedback = subscribePartnerSubmittedFeedback(
      firebaseUser.uid,
      (rows) => {
        setSubmittedFeedbacks(rows);
      }
    );

    const unsubChats = subscribeMyHangoutChats(
      firebaseUser.uid,
      "partner",
      (rows) => {
        setPartnerChats(rows);
      }
    );

    const unsubGuardians = subscribeGuardianSosDispatches(
      firebaseUser.uid,
      (rows) => {
        setGuardianDispatches(rows);
      }
    );

    return () => {
      unsubProfile();
      unsubSlots();
      unsubLegacy();
      unsubBookings();
      unsubRequests();
      unsubPayments();
      unsubNotifs();
      unsubSessions();
      unsubFeedback();
      unsubChats();
      unsubGuardians();
    };
  }, [embedded, isOpen, firebaseUser]);

  // Auto-claim Blue Points & play Merging Hands intro when both participants verify in person
  useEffect(() => {
    if (!userProfile || hangoutSessions.length === 0) return;

    const nextToClaim = hangoutSessions.find(
      (s) =>
        s.status === "COMPLETED" &&
        s.bluePointsAwarded > 0 &&
        userProfile.lastBluePointsSessionId !== s.bookingId &&
        localStorage.getItem(`hh_bp_claimed_${userProfile.uid}_${s.bookingId}`) !== "1"
    );
    if (nextToClaim) {
      claimBluePointsForCompletedSession(userProfile, nextToClaim).catch(() => {});
    }

    if (!hydratedRef.current) {
      hangoutSessions.forEach((s) => {
        if (s.blueLightActive) seenActivationIdsRef.current.add(s.bookingId);
      });
      hydratedRef.current = true;
      return;
    }

    const newlyActive = hangoutSessions.find(
      (s) =>
        s.blueLightActive &&
        s.status === "ACTIVE_BLUE_LIGHT" &&
        !seenActivationIdsRef.current.has(s.bookingId)
    );
    if (newlyActive) {
      seenActivationIdsRef.current.add(newlyActive.bookingId);
      const bk = bookings.find((b) => b.bookingId === newlyActive.bookingId);
      if (bk) {
        setHandsIntroPair({ booking: bk, session: newlyActive });
      }
    }
  }, [hangoutSessions, bookings, userProfile]);

  // Subscribe to strictly isolated private KYC subcollection + published reviews once partnerProfile exists
  useEffect(() => {
    if ((!embedded && !isOpen) || !firebaseUser || !partnerProfile?.partnerId) {
      setPrivateDetails(null);
      setPartnerReviews([]);
      return;
    }
    const unsubPrivate = subscribePartnerPrivateDetails(
      partnerProfile.partnerId,
      (details) => {
        setPrivateDetails(details);
      }
    );
    const unsubRevs = subscribePartnerPublishedReviews(
      partnerProfile.partnerId,
      (revs) => {
        setPartnerReviews(revs);
      }
    );
    return () => {
      unsubPrivate();
      unsubRevs();
    };
  }, [embedded, isOpen, firebaseUser, partnerProfile?.partnerId]);

  const metrics = useMemo(() => {
    const pendingRequestsCount = bookingRequests.filter(
      (r) => r.status === "REQUESTED"
    ).length;
    const pending = bookings.filter((b) =>
      ["pending", "REQUESTED"].includes(b.status)
    );
    const activeRoster = bookings.filter((b) =>
      ["accepted", "checked_in", "CONFIRMED", "PARTNER_ACCEPTED"].includes(b.status)
    );
    const completed = bookings.filter((b) =>
      ["completed", "COMPLETED"].includes(b.status)
    );
    const earnedInr = completed.reduce(
      (acc, b) => acc + (b.partnerPayoutInr || 0),
      0
    );
    const projectedInr = [...activeRoster, ...completed].reduce(
      (acc, b) => acc + (b.partnerPayoutInr || 0),
      0
    );
    const openSlotsCount = availabilitySlots.filter(
      (s) => s.status === "AVAILABLE"
    ).length;

    return {
      pendingRequestsCount,
      incomingTotal: pendingRequestsCount + pending.length,
      pending,
      activeRoster,
      completed,
      earnedInr,
      projectedInr,
      openSlotsCount,
    };
  }, [bookings, bookingRequests, availabilitySlots]);

  const partnerActorName =
    partnerProfile?.displayName || userProfile?.name || "Verified Partner";

  const chatByThreadId = useMemo(() => {
    const map: Record<string, HangoutChatThreadRecord> = {};
    for (const c of partnerChats) map[c.threadId] = c;
    return map;
  }, [partnerChats]);

  const openPartnerChatForRequest = (req: BookingRequestRecord, statusLabel?: string) => {
    const threadId = getCanonicalChatThreadId({ requestId: req.requestId });
    const existingThread = chatByThreadId[threadId];
    setActiveChat({
      threadId,
      seekerUid: req.seekerUid,
      partnerUid: req.partnerUid,
      seekerName: existingThread?.seekerName || "Hangout Seeker",
      partnerName: partnerActorName,
      activityTitle: req.activityTitle,
      venue: req.proposedAltLocation || req.location,
      scheduleLabel: `${req.proposedAltDate || req.requestedDate} · ${
        req.proposedAltTime || req.requestedStartTime
      } IST`,
      statusLabel: statusLabel || "Accepted · Chat & Plan with Seeker",
      viewerRole: "partner",
      actorName: partnerActorName,
    });
  };

  const openPartnerChatForBooking = (b: BookingRecord) => {
    const threadId = getCanonicalChatThreadId({
      requestId: b.requestId,
      bookingId: b.bookingId,
    });
    setActiveChat({
      threadId,
      seekerUid: b.seekerUid,
      partnerUid: b.partnerUid,
      seekerName: b.seekerName,
      partnerName: partnerActorName || b.partnerName,
      activityTitle: b.experienceTitle,
      venue: b.venue,
      scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
      statusLabel: `Confirmed · ${b.status.replace(/_/g, " ")}`,
      viewerRole: "partner",
      actorName: partnerActorName || b.partnerName,
    });
  };

  const partnerMessageThreads = useMemo<HangoutMessageThreadItem[]>(() => {
    const map = new Map<string, HangoutMessageThreadItem>();

    for (const r of bookingRequests) {
      if (
        !["PARTNER_ACCEPTED", "AWAITING_SEEKER_APPROVAL", "PAYMENT_PENDING"].includes(
          r.status
        )
      ) {
        continue;
      }
      const tid = getCanonicalChatThreadId({ requestId: r.requestId });
      const thread = chatByThreadId[tid];
      const ts =
        thread?.lastMessageAtMs ||
        thread?.updatedAt?.toMillis?.() ||
        r.updatedAt?.toMillis?.() ||
        r.createdAt?.toMillis?.() ||
        0;
      map.set(tid, {
        key: tid,
        peerName: thread?.seekerName || "Hangout Seeker",
        activityTitle: r.activityTitle,
        scheduleLabel: `${r.proposedAltDate || r.requestedDate} · ${
          r.proposedAltTime || r.requestedStartTime
        } IST`,
        venue: r.proposedAltLocation || r.location,
        statusLabel:
          r.status === "PARTNER_ACCEPTED"
            ? "Accepted · Plan Meetup"
            : r.status.replace(/_/g, " "),
        lastMessage: thread?.lastMessage,
        lastSenderName: thread?.lastSenderName,
        lastTimestampMs: ts,
        chatContext: {
          threadId: tid,
          seekerUid: r.seekerUid,
          partnerUid: r.partnerUid,
          seekerName: thread?.seekerName || "Hangout Seeker",
          partnerName: partnerActorName,
          activityTitle: r.activityTitle,
          venue: r.proposedAltLocation || r.location,
          scheduleLabel: `${r.proposedAltDate || r.requestedDate} · ${
            r.proposedAltTime || r.requestedStartTime
          } IST`,
          statusLabel: "Accepted · Chat & Plan with Seeker",
          viewerRole: "partner",
          actorName: partnerActorName,
        },
      });
    }

    for (const b of metrics.activeRoster) {
      const tid = getCanonicalChatThreadId({
        requestId: b.requestId,
        bookingId: b.bookingId,
      });
      const thread = chatByThreadId[tid];
      const ts =
        thread?.lastMessageAtMs ||
        thread?.updatedAt?.toMillis?.() ||
        b.updatedAt?.toMillis?.() ||
        b.createdAt?.toMillis?.() ||
        0;
      map.set(tid, {
        key: tid,
        peerName: b.seekerName,
        activityTitle: b.experienceTitle,
        scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
        venue: b.venue,
        statusLabel: b.status === "checked_in" ? "Blue Light Active" : "Confirmed Hangout",
        lastMessage: thread?.lastMessage,
        lastSenderName: thread?.lastSenderName,
        lastTimestampMs: ts,
        chatContext: {
          threadId: tid,
          seekerUid: b.seekerUid,
          partnerUid: b.partnerUid,
          seekerName: b.seekerName,
          partnerName: partnerActorName || b.partnerName,
          activityTitle: b.experienceTitle,
          venue: b.venue,
          scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
          statusLabel: b.status === "checked_in" ? "Blue Light Active" : "Confirmed Hangout",
          viewerRole: "partner",
          actorName: partnerActorName || b.partnerName,
        },
      });
    }

    for (const c of partnerChats) {
      if (map.has(c.threadId)) continue;
      const ts =
        c.lastMessageAtMs ||
        c.updatedAt?.toMillis?.() ||
        c.createdAt?.toMillis?.() ||
        0;
      map.set(c.threadId, {
        key: c.threadId,
        peerName: c.seekerName,
        activityTitle: c.activityTitle,
        statusLabel: "Hangout Chat",
        lastMessage: c.lastMessage,
        lastSenderName: c.lastSenderName,
        lastTimestampMs: ts,
        chatContext: {
          threadId: c.threadId,
          seekerUid: c.seekerUid,
          partnerUid: c.partnerUid,
          seekerName: c.seekerName,
          partnerName: c.partnerName || partnerActorName,
          activityTitle: c.activityTitle,
          viewerRole: "partner",
          actorName: partnerActorName,
        },
      });
    }

    return Array.from(map.values()).sort(
      (a, b) => b.lastTimestampMs - a.lastTimestampMs
    );
  }, [bookingRequests, metrics.activeRoster, partnerChats, chatByThreadId, partnerActorName]);

  if (!embedded && !isOpen) return null;

  const verificationLabel = partnerProfile
    ? partnerProfile.verificationStatus.toUpperCase()
    : legacyPartnerDoc?.kycStatus?.toUpperCase() || "NOT APPLIED";

  const hasUploadedDocs = (privateDetails?.verificationDocPaths?.length || 0) > 0;
  const effectiveUpi =
    privateDetails?.upiId || legacyPartnerDoc?.upiHandleMasked || "";

  return (
    <div
      className={
        embedded
          ? "min-h-screen hh-grid-surface text-[#0B1230] flex flex-col"
          : "fixed inset-0 z-50 bg-[#0B1230]/75 backdrop-blur-sm flex flex-col overflow-hidden"
      }
    >
      <div className="flex-1 hh-grid-surface text-[#0B1230] flex flex-col overflow-hidden">
        {/* Top Partner Bar */}
        <header className="hh-dark-grid text-white border-b border-white/10 px-4 sm:px-8 h-14 sm:h-16 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[#FFC83D] text-[#0B1230] flex items-center justify-center shrink-0 overflow-hidden">
              {partnerProfile?.avatarUrl ? (
                <img
                  src={partnerProfile.avatarUrl}
                  alt={partnerProfile.displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-xl font-extrabold text-white truncate">
                {partnerProfile?.displayName
                  ? `${partnerProfile.displayName} · Partner Hub`
                  : "Hangout Partner Portal"}
              </h2>
              <p className="text-[11px] sm:text-xs text-white/75 truncate">
                {partnerProfile
                  ? `${partnerProfile.city} · ${
                      partnerProfile.hubs[0] || "NCR"
                    } · ${verificationLabel}`
                  : "Apply, sync KYC & host verified NCR hangouts"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onOpenAdmin();
                }}
                className="min-h-[38px] sm:min-h-[40px] px-3.5 py-1.5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="min-h-[38px] sm:min-h-[40px] px-3.5 sm:px-4 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/20 text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors"
            >
              <X className="w-4 h-4" />
              <span>{backLabel || (embedded ? "Switch Role" : "Close")}</span>
            </button>
          </div>
        </header>

        {!firebaseUser ? (
          <div className="flex-1 flex items-center justify-center p-4 sm:p-6">
            <div className="max-w-md w-full bg-white border border-[#0B1230]/15 rounded-3xl p-6 sm:p-7 shadow-xl text-center space-y-4">
              <h3 className="font-display text-2xl font-bold text-[#0B1230]">
                Sign In or Apply as a Hangout Partner
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Sign in with your verified account to launch your host card, sync KYC across roles, set companion rates, and earn 90% UPI payouts.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!embedded) onClose();
                    onOpenAuth();
                  }}
                  className="flex-1 py-3 px-5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm cursor-pointer"
                >
                  Sign Up / Sign In
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 px-5 rounded-full border border-[#0B1230]/20 text-[#0B1230] font-bold text-sm cursor-pointer"
                >
                  {backLabel || "Back"}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 pb-[84px] md:pb-8 space-y-5 sm:space-y-6 max-w-6xl w-full mx-auto">
            {/* Onboarding Banner when user hasn't created Partner Profile yet */}
            {profileLoaded && !partnerProfile && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-sm font-extrabold text-[#0B1230]">
                    Complete Your Hangout Partner Application
                  </p>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    Submit your public hubs, activities, skills, pricing, and private KYC verification documents below. Your profile activates in the marketplace immediately after Admin KYC approval.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setTab("profile")}
                  className="px-4 py-2 rounded-full bg-[#0A2EB8] text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                >
                  Complete Application →
                </button>
              </div>
            )}

            {/* Pending Admin Review Checklist */}
            {partnerProfile && partnerProfile.verificationStatus === "pending" && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 sm:p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-[#0B1230]">
                      Application Pending Admin Verification
                    </p>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Every Hangout Partner application undergoes Admin KYC verification before going live automatically in Search &amp; Marketplace. Questions? WhatsApp +91 72178 13236 or happyhangouts.life@gmail.com.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-amber-900 whitespace-nowrap self-start sm:self-auto">
                    KYC: Pending Approval
                  </span>
                </div>

                <div className="flex flex-wrap gap-3 text-xs pt-1">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1230]">
                    <CheckCircle2 className="w-4 h-4 text-[#19C37D]" />
                    Partner profile &amp; rates saved
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1230]">
                    {hasUploadedDocs ? (
                      <CheckCircle2 className="w-4 h-4 text-[#19C37D]" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                    )}
                    {hasUploadedDocs
                      ? `${privateDetails?.verificationDocPaths.length} KYC doc(s) uploaded`
                      : "Upload KYC verification document in Profile tab"}
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1230]">
                    {metrics.openSlotsCount > 0 ? (
                      <CheckCircle2 className="w-4 h-4 text-[#19C37D]" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                    )}
                    {metrics.openSlotsCount > 0
                      ? `${metrics.openSlotsCount} availability slot(s) added`
                      : "Add open time slots in Availability tab"}
                  </span>
                </div>
              </div>
            )}

            {/* Rejected or Suspended Notice */}
            {partnerProfile &&
              (partnerProfile.verificationStatus === "rejected" ||
                partnerProfile.verificationStatus === "suspended") && (
                <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-rose-950 capitalize">
                      Partner Account {partnerProfile.verificationStatus}
                    </p>
                    <p className="text-xs text-rose-900 mt-0.5">
                      Your public listing is paused. Please update your KYC details or contact happyhangouts.life@gmail.com / +91 72178 13236 for review.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-rose-900 uppercase whitespace-nowrap">
                    {partnerProfile.verificationStatus}
                  </span>
                </div>
              )}

            {/* Verified Banner */}
            {partnerProfile && partnerProfile.verificationStatus === "approved" && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-5 h-5 text-[#19C37D] shrink-0" />
                  <p className="text-xs sm:text-sm font-semibold text-[#0B1230]">
                    Verified Hangout Partner ·{" "}
                    {partnerProfile.isActive
                      ? "Your profile is live in the marketplace."
                      : "Profile visibility is paused (toggle Visible in Profile tab)."}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-emerald-200 text-xs font-extrabold text-[#011C92] tabular-nums">
                    <Award className="w-3.5 h-3.5 text-[#FFC83D]" />
                    <span>{userProfile?.bluePoints || 0} Blue Points</span>
                  </span>
                  <span className="text-xs font-bold text-emerald-800 whitespace-nowrap">
                    Approved &amp; Verified
                  </span>
                </div>
              </div>
            )}

            {/* Live Blue Light Active Banner */}
            {hangoutSessions
              .filter(
                (s) =>
                  s.blueLightActive ||
                  s.status === "ACTIVE_BLUE_LIGHT" ||
                  s.status === "END_REQUESTED"
              )
              .map((liveSession) => {
                const matchedBooking = bookings.find(
                  (b) => b.bookingId === liveSession.bookingId
                );
                if (!matchedBooking) return null;
                return (
                  <div
                    key={liveSession.bookingId}
                    className="bg-gradient-to-r from-[#011C92] via-[#0A2EB8] to-[#011C92] text-white rounded-2xl p-4 sm:p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <BlueLightBeacon state="active" size="md" />
                      <div className="min-w-0">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#3DAAFC] block">
                          Blue Light Active · Your Hangout Has Officially Started!
                        </span>
                        <p className="font-display text-base sm:text-lg font-extrabold truncate">
                          {liveSession.activityTitle} with {liveSession.seekerName}
                        </p>
                        <p className="text-xs text-white/80 truncate">
                          {liveSession.venue} · Started{" "}
                          {liveSession.startedAtMs
                            ? new Date(liveSession.startedAtMs).toLocaleTimeString(
                                "en-IN",
                                { hour: "2-digit", minute: "2-digit" }
                              )
                            : "Live"}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveHangoutPair({
                          booking: matchedBooking,
                          session: liveSession,
                        })
                      }
                      className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <Radio className="w-4 h-4" />
                      <span>Open Active Hangout</span>
                    </button>
                  </div>
                );
              })}

            {/* Live Blue Light Guardian SOS Radar Alert Banner (when someone nearby clicks SOS) */}
            {guardianDispatches.some(
              (d) => d.status === "ACTIVE" || d.status === "RESPONDING"
            ) && (
              <BlueLightGuardiansPanel dispatches={guardianDispatches} compact />
            )}

            {/* 4-KPI Architectural Summary Strip (2x2 on Phone, 4-col on Desktop) */}
            <div className="bg-[#0B1230]/10 border border-[#0B1230]/12 rounded-2xl overflow-hidden grid grid-cols-2 lg:grid-cols-4 gap-px shadow-[0_12px_32px_-24px_rgba(11,18,48,0.18)]">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setTab("requests");
                }}
                className="p-3.5 sm:p-5 bg-white hover:bg-[#F9FBFF] text-left cursor-pointer transition-colors"
              >
                <span className="text-[11px] sm:text-xs font-bold text-[#475569] block">
                  Incoming Requests
                </span>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0A2EB8] mt-0.5 sm:mt-1 tabular-nums">
                  {metrics.incomingTotal}
                </p>
                <p className="text-[11px] sm:text-xs text-[#475569] mt-0.5 truncate">
                  {metrics.activeRoster.length} confirmed upcoming
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setTab("availability");
                }}
                className="p-3.5 sm:p-5 bg-white hover:bg-[#F9FBFF] text-left cursor-pointer transition-colors"
              >
                <span className="text-[11px] sm:text-xs font-bold text-[#475569] block">
                  Open Time Slots
                </span>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1230] mt-0.5 sm:mt-1 tabular-nums">
                  {metrics.openSlotsCount}
                </p>
                <p className="text-[11px] sm:text-xs text-[#475569] mt-0.5 truncate">
                  Tap to manage schedule
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setTab("earnings");
                }}
                className="p-3.5 sm:p-5 bg-white hover:bg-[#F9FBFF] text-left cursor-pointer transition-colors"
              >
                <span className="text-[11px] sm:text-xs font-bold text-[#475569] block">
                  Settled Earnings
                </span>
                <p className="font-display text-2xl sm:text-3xl font-extrabold text-[#19C37D] mt-0.5 sm:mt-1 tabular-nums">
                  ₹{metrics.earnedInr.toLocaleString("en-IN")}
                </p>
                <p className="text-[11px] sm:text-xs text-[#475569] mt-0.5 tabular-nums truncate">
                  Pipeline: ₹{metrics.projectedInr.toLocaleString("en-IN")}
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setTab("profile");
                }}
                className="p-3.5 sm:p-5 bg-white hover:bg-[#F9FBFF] text-left cursor-pointer transition-colors"
              >
                <span className="text-[11px] sm:text-xs font-bold text-[#475569] block">
                  Rating &amp; KYC
                </span>
                <p className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1230] mt-0.5 sm:mt-1 tabular-nums truncate">
                  ★ {partnerProfile?.ratingAvg?.toFixed(1) || "5.0"} ·{" "}
                  <span className="text-xs sm:text-sm uppercase">
                    {verificationLabel}
                  </span>
                </p>
                <p className="text-[11px] sm:text-xs text-[#475569] mt-0.5 truncate">
                  {(partnerProfile?.gender || userProfile?.gender) === "female"
                    ? "Women-Only & Open Host"
                    : "Open Cohort Host"}
                </p>
              </button>
            </div>

            {/* Secondary Quick Jump Bar on Mobile (Schedule / Earnings / Host Studio) */}
            <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              {[
                { id: "schedule", label: `Check-In Passes (${metrics.activeRoster.length})` },
                { id: "earnings", label: `Earnings & Reviews` },
                { id: "profile", label: "Onboarding Studio & KYC" },
              ].map((pill) => {
                const isActive = tab === pill.id;
                return (
                  <motion.button
                    key={pill.id}
                    type="button"
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      audio.playClick();
                      setTab(pill.id as PartnerPortalTab);
                    }}
                    className={`relative min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                      isActive
                        ? "text-white border-[#011C92]"
                        : "bg-white text-[#0B1230] border-[#0A2EB8]/15"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="partnerMobileSecondaryPill"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-full bg-[#011C92] -z-0"
                      />
                    )}
                    <span className="relative z-10">{pill.label}</span>
                  </motion.button>
                );
              })}
            </div>

            {/* Desktop Horizontal Tabs */}
            <div className="hidden md:flex items-center gap-2 overflow-x-auto pb-1 border-b border-[#0A2EB8]/15">
              {(() => {
                const urgentGuardiansCount = guardianDispatches.filter(
                  (d) => d.status === "ACTIVE" || d.status === "RESPONDING"
                ).length;
                return [
                  {
                    id: "requests",
                    label: `Incoming Requests (${metrics.incomingTotal})`,
                  },
                  {
                    id: "messages",
                    label: `Messages (${partnerMessageThreads.length})`,
                  },
                  {
                    id: "guardians",
                    label:
                      urgentGuardiansCount > 0
                        ? `Guardians SOS (${urgentGuardiansCount})`
                        : `Blue Light Guardians (${guardianDispatches.length})`,
                    urgent: urgentGuardiansCount > 0,
                  },
                  {
                    id: "schedule",
                    label: `Bookings & Check-In (${metrics.activeRoster.length})`,
                  },
                  {
                    id: "availability",
                    label: `Availability Calendar (${metrics.openSlotsCount})`,
                  },
                  { id: "earnings", label: "Earnings & Payouts" },
                  { id: "profile", label: "Host Studio & Synced KYC" },
                ];
              })().map((t) => {
                const isActive = tab === t.id;
                return (
                  <motion.button
                    key={t.id}
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={() => {
                      audio.playClick();
                      setTab(t.id as PartnerPortalTab);
                    }}
                    className={`relative px-4 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl whitespace-nowrap cursor-pointer transition-colors inline-flex items-center gap-1.5 ${
                      isActive
                        ? t.urgent
                          ? "text-rose-700 bg-rose-50"
                          : "text-[#0A2EB8] bg-white"
                        : t.urgent
                        ? "text-rose-600 hover:text-rose-700 bg-rose-50/60"
                        : "text-[#475569] hover:text-[#0B1230]"
                    }`}
                  >
                    {t.urgent && <ShieldAlert className="w-3.5 h-3.5 animate-pulse" />}
                    <span>{t.label}</span>
                    {isActive && (
                      <motion.span
                        layoutId="partnerDesktopTabBar"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className={`absolute left-2 right-2 bottom-0 h-[2.5px] rounded-full ${
                          t.urgent ? "bg-rose-600" : "bg-[#0A2EB8]"
                        }`}
                      />
                    )}
                  </motion.button>
                );
              })}
            </div>

            <AnimatePresence mode="wait">
              <motion.div
                key={tab}
                initial={{ opacity: 0, y: 10, filter: "blur(3px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -8, filter: "blur(3px)" }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              >
            {/* TAB 1: INCOMING REQUESTS & AUTOMATED PIPELINE */}
            {tab === "requests" && (
              <div className="space-y-5">
                <BlueLightTrustStrip audience="partner" compact />

                <NotificationsCenter
                  notifications={notifications}
                  title="Partner Notifications"
                />

                {bookingRequests.length > 0 && (
                  <PartnerBookingRequestsPanel
                    requests={bookingRequests}
                    partnerName={partnerActorName}
                    onOpenChat={(req) => openPartnerChatForRequest(req)}
                  />
                )}

                {bookingRequests.filter((r) =>
                  [
                    "REQUESTED",
                    "PARTNER_ACCEPTED",
                    "AWAITING_SEEKER_APPROVAL",
                    "PAYMENT_PENDING",
                  ].includes(r.status)
                ).length === 0 &&
                metrics.pending.length === 0 ? (
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-8 text-center space-y-2">
                    <Bell className="w-8 h-8 text-[#0A2EB8]/40 mx-auto" />
                    <h4 className="font-display text-xl font-bold text-[#0B1230]">
                      No Pending Requests Right Now
                    </h4>
                    <p className="text-xs text-[#475569] max-w-md mx-auto">
                      Once your Partner application is approved and your availability slots are open, Seeker requests matched to you ({isAdmin ? "Admin / Partner UID" : firebaseUser.uid}) appear here automatically in real time.
                    </p>
                  </div>
                ) : metrics.pending.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {metrics.pending.map((req) => (
                      <div
                        key={req.bookingId}
                        className="bg-white border border-[#0A2EB8]/20 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-xs"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <span className="font-bold text-[#0A2EB8]">
                              {req.slotLabel} · 2-Hr Advance Confirmed
                            </span>
                            <span className="font-extrabold text-[#19C37D] tabular-nums text-right">
                              Time Payout: ₹{req.partnerPayoutInr} ({req.durationLabel})
                            </span>
                          </div>

                          <div>
                            <h4 className="font-display text-lg font-bold text-[#0B1230]">
                              {req.experienceTitle}
                            </h4>
                            <p className="text-xs text-[#475569] mt-0.5">
                              Seeker: <strong>{req.seekerName}</strong> ({req.seekerGender} · Govt-ID Verified)
                            </p>
                            {req.womenOnly && (
                              <p className="text-xs font-extrabold text-[#011C92] mt-1">
                                Women-Only Preference Selected (Female Partner Requested)
                              </p>
                            )}
                          </div>

                          <div className="bg-[#F3F7FF] rounded-xl p-3 space-y-1 text-xs">
                            <div className="flex items-center gap-2">
                              <Calendar className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                              <span className="font-bold">
                                {req.dayLabel} at {req.startHour} ({req.durationLabel})
                              </span>
                            </div>
                            <div className="flex items-center gap-2 text-[#475569]">
                              <MapPin className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
                              <span>{req.venue}</span>
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={async () => {
                              audio.playConnect();
                              await updateBookingStatus(req.bookingId, "accepted");
                              openPartnerChatForBooking({ ...req, status: "accepted" });
                            }}
                            className="py-2.5 px-4 rounded-xl bg-[#19C37D] hover:bg-[#16ad6e] text-[#0B1230] font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>Accept &amp; Chat</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              audio.playClick();
                              await updateBookingStatus(req.bookingId, "declined");
                            }}
                            className="py-2.5 px-4 rounded-xl bg-white border border-slate-300 hover:bg-rose-50 text-[#0B1230] font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                            <span>Decline</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            )}

            {/* TAB 2: MESSAGES & HANGOUT PLANNING CHATS */}
            {tab === "messages" && (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <h4 className="font-display text-lg font-bold text-[#0B1230]">
                      Accepted Hangout Chats ({partnerMessageThreads.length})
                    </h4>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Whenever you accept a request, chat opens here immediately for both you and the Seeker to plan the meetup.
                    </p>
                  </div>
                </div>

                {partnerMessageThreads.length === 0 ? (
                  <div className="p-8 rounded-2xl bg-[#F3F7FF] text-center space-y-2">
                    <MessageCircle className="w-7 h-7 text-[#0A2EB8] mx-auto" />
                    <p className="text-sm font-bold text-[#0B1230]">
                      No Active Planning Chats Yet
                    </p>
                    <p className="text-xs text-[#475569] max-w-md mx-auto">
                      Accept any incoming hangout request to unlock direct 1-on-1 chat with your Seeker right here.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {partnerMessageThreads.map((item) => (
                      <div
                        key={item.key}
                        className="rounded-2xl border border-[#0A2EB8]/15 bg-[#F9FBFF] p-4 flex flex-col justify-between gap-3"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-sm font-extrabold text-[#0B1230] truncate">
                              {item.peerName}
                            </span>
                            <span className="px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-extrabold uppercase shrink-0">
                              {item.statusLabel}
                            </span>
                          </div>
                          <p className="text-xs font-bold text-[#0A2EB8] truncate">
                            {item.activityTitle}
                          </p>
                          {(item.scheduleLabel || item.venue) && (
                            <p className="text-[11px] text-[#475569] truncate">
                              {[item.scheduleLabel, item.venue].filter(Boolean).join(" · ")}
                            </p>
                          )}
                          <p className="text-xs text-[#0B1230]/80 bg-white border border-[#0A2EB8]/10 rounded-xl px-3 py-2 line-clamp-2">
                            {item.lastMessage
                              ? `${item.lastSenderName ? `${item.lastSenderName}: ` : ""}${item.lastMessage}`
                              : "Accepted! Say hello to coordinate the exact meeting gate & plans."}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setActiveChat(item.chatContext);
                          }}
                          className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>Open Chat &amp; Plan</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: SCHEDULE & TWO-WAY BLUE LIGHT MEETING VERIFICATION */}
            {tab === "schedule" && (
              <div className="space-y-5">
                <BlueLightTrustStrip audience="partner" compact />

                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h4 className="font-display text-lg font-bold text-[#0B1230]">
                      My Hangout Passes ({metrics.activeRoster.length})
                    </h4>
                    <span className="text-xs font-semibold text-[#475569]">
                      Swap 6-character codes at the venue to start the Blue Light
                    </span>
                  </div>
                  {metrics.activeRoster.length === 0 ? (
                    <p className="text-xs text-[#475569]">
                      No upcoming accepted hangouts right now. Accept an incoming request to unlock seeker WhatsApp &amp; two-way Blue Light verification.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {metrics.activeRoster.map((b) => {
                        const linkedSession = hangoutSessions.find(
                          (s) => s.bookingId === b.bookingId
                        );
                        return (
                          <HangoutPassCard
                            key={b.bookingId}
                            role="partner"
                            currentUid={firebaseUser.uid}
                            actorName={
                              partnerProfile?.displayName ||
                              userProfile?.name ||
                              b.partnerName
                            }
                            booking={b}
                            linkedSession={linkedSession}
                            onOpenChat={() =>
                              setActiveChat({
                                threadId: getCanonicalChatThreadId({
                                  requestId: b.requestId,
                                  bookingId: b.bookingId,
                                }),
                                seekerUid: b.seekerUid,
                                partnerUid: b.partnerUid,
                                seekerName: b.seekerName,
                                partnerName:
                                  partnerProfile?.displayName ||
                                  userProfile?.name ||
                                  b.partnerName,
                                activityTitle: b.experienceTitle,
                                venue: b.venue,
                                scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
                                viewerRole: "partner",
                                actorName:
                                  partnerProfile?.displayName ||
                                  userProfile?.name ||
                                  b.partnerName,
                              })
                            }
                            onOpenActiveHangout={(bk, sess, replayIntro) => {
                              if (replayIntro) {
                                seenActivationIdsRef.current.add(bk.bookingId);
                                setHandsIntroPair({ booking: bk, session: sess });
                              } else {
                                setActiveHangoutPair({ booking: bk, session: sess });
                              }
                            }}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>

                {metrics.completed.length > 0 && (
                  <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h4 className="font-display text-lg font-bold text-[#0B1230]">
                        Completed Hangouts · 1–5 Blue Lights ({metrics.completed.length})
                      </h4>
                      <span className="text-xs font-semibold text-[#475569]">
                        Share quick Blue Light feedback on completed sessions
                      </span>
                    </div>
                    <div className="space-y-4">
                      {metrics.completed.map((b) => {
                        const linkedSession = hangoutSessions.find(
                          (s) => s.bookingId === b.bookingId
                        );
                        const givenFeedback = submittedFeedbacks.find(
                          (f) => f.bookingId === b.bookingId
                        );
                        return (
                          <HangoutPassCard
                            key={b.bookingId}
                            role="partner"
                            currentUid={firebaseUser.uid}
                            actorName={
                              partnerProfile?.displayName ||
                              userProfile?.name ||
                              b.partnerName
                            }
                            booking={b}
                            linkedSession={linkedSession}
                            alreadyReviewed={Boolean(givenFeedback)}
                            onReviewBooking={(bk) => setReviewBooking(bk)}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 3: AVAILABILITY CALENDAR */}
            {tab === "availability" && (
              <PartnerAvailabilityTab
                partnerProfile={partnerProfile}
                partnerUid={firebaseUser.uid}
                slots={availabilitySlots}
                onGoToProfile={() => setTab("profile")}
              />
            )}

            {/* TAB 4: RATE OPTIMIZER, EARNINGS, VERIFIED PAYOUTS & SEEKER REVIEWS */}
            {tab === "earnings" && (
              <div className="space-y-6">
                <RateOptimizerCard
                  partnerProfile={partnerProfile}
                  city={partnerProfile?.city || userProfile?.city || "Gurugram"}
                  hubs={
                    partnerProfile?.hubs?.length
                      ? partnerProfile.hubs
                      : [userProfile?.preferredHub || "Sector 29 Courts"]
                  }
                  categoryIds={
                    partnerProfile?.categoryIds?.length
                      ? partnerProfile.categoryIds
                      : ["rackets"]
                  }
                  currentRates={{
                    p30: partnerProfile?.pricing30mInr ?? 199,
                    p60: partnerProfile?.pricing1hInr ?? 349,
                    p120: partnerProfile?.pricing2hInr ?? 649,
                    p180:
                      partnerProfile?.pricing3hInr ??
                      (partnerProfile ? partnerProfile.pricing2hInr + Math.round((partnerProfile.pricing1hInr || 349) * 0.75) : 899),
                  }}
                  myRequests={bookingRequests}
                  myBookings={bookings}
                  allowDirectSave
                  onOpenStudio={() => setTab("profile")}
                />

                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h4 className="font-display text-xl font-bold text-[#0B1230]">
                        Partner Earnings &amp; Payout Ledger
                      </h4>
                      <p className="text-xs text-[#475569] mt-0.5">
                        Verified payments and UPI payout settlements ({partnerPayments.length} payment record(s)).
                      </p>
                    </div>
                    <div className="text-right tabular-nums">
                      <span className="text-[11px] font-bold text-[#475569] block">
                        Linked UPI Handle
                      </span>
                      <span className="font-mono text-sm font-bold text-[#0A2EB8]">
                        {effectiveUpi || "Add UPI in Profile & KYC Tab"}
                      </span>
                    </div>
                  </div>

                  {partnerPayments.length > 0 ? (
                    <>
                      <div className="md:hidden space-y-2.5">
                        {partnerPayments.map((p) => (
                          <div
                            key={p.paymentId}
                            className="p-3.5 rounded-2xl bg-[#F9FBFF] border border-[#0A2EB8]/12 space-y-1.5 text-xs tabular-nums"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-bold text-[#0B1230] truncate">
                                {p.bookingId}
                              </span>
                              <span className="font-display text-sm font-extrabold text-[#19C37D] shrink-0">
                                +₹{p.partnerPayoutInr}
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px]">
                              <span className="font-mono text-[#475569] truncate">
                                {p.gatewayPaymentId || p.gatewayOrderId}
                              </span>
                              <span className="font-extrabold uppercase text-[#0A2EB8] shrink-0">
                                {p.status} · {p.payoutStatus}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>

                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs tabular-nums">
                          <thead>
                            <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                              <th className="py-3 px-4">Booking ID</th>
                              <th className="py-3 px-4">Gateway Ref</th>
                              <th className="py-3 px-4">Payment Status</th>
                              <th className="py-3 px-4">Your Net Payout</th>
                              <th className="py-3 px-4">UPI Settlement</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {partnerPayments.map((p) => (
                              <tr key={p.paymentId}>
                                <td className="py-3 px-4 font-mono text-[11px]">{p.bookingId}</td>
                                <td className="py-3 px-4 font-mono text-[11px] text-[#475569]">
                                  {p.gatewayPaymentId || p.gatewayOrderId}
                                </td>
                                <td className="py-3 px-4 font-bold uppercase text-[11px]">
                                  {p.status}
                                </td>
                                <td className="py-3 px-4 font-bold text-[#19C37D]">
                                  ₹{p.partnerPayoutInr}
                                </td>
                                <td className="py-3 px-4 font-bold uppercase text-[11px] text-[#0A2EB8]">
                                  {p.payoutStatus}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ) : metrics.completed.length === 0 ? (
                    <div className="p-6 rounded-xl bg-[#F3F7FF] text-xs text-[#475569] text-center">
                      No completed sessions or payment records logged yet. Completed hangouts appear here with verified payout records.
                    </div>
                  ) : (
                    <>
                      <div className="md:hidden space-y-2.5">
                        {metrics.completed.map((b) => {
                          const fb = submittedFeedbacks.find(
                            (f) => f.bookingId === b.bookingId
                          );
                          return (
                            <div
                              key={b.bookingId}
                              className="p-3.5 rounded-2xl bg-[#F9FBFF] border border-[#0A2EB8]/12 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-bold text-[#0B1230] truncate">
                                    {b.experienceTitle}
                                  </p>
                                  <p className="text-[11px] text-[#475569]">
                                    {b.seekerName} · {b.durationLabel}
                                  </p>
                                </div>
                                <span className="font-display text-sm font-extrabold text-[#19C37D] tabular-nums shrink-0">
                                  +₹{b.partnerPayoutInr}
                                </span>
                              </div>
                              <div>
                                {fb ? (
                                  <BlueLightOrbs rating={fb.blueLights} size="xs" showLabel />
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      audio.playClick();
                                      setReviewBooking(b);
                                    }}
                                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-xs cursor-pointer"
                                  >
                                    Give 1–5 Blue Lights Feedback
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs tabular-nums">
                          <thead>
                            <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                              <th className="py-3 px-4">Session</th>
                              <th className="py-3 px-4">Seeker</th>
                              <th className="py-3 px-4">Duration</th>
                              <th className="py-3 px-4">Your Payout</th>
                              <th className="py-3 px-4">Blue Light Feedback</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {metrics.completed.map((b) => {
                              const fb = submittedFeedbacks.find(
                                (f) => f.bookingId === b.bookingId
                              );
                              return (
                                <tr key={b.bookingId}>
                                  <td className="py-3 px-4 font-bold">{b.experienceTitle}</td>
                                  <td className="py-3 px-4">{b.seekerName}</td>
                                  <td className="py-3 px-4">{b.durationLabel}</td>
                                  <td className="py-3 px-4 font-bold text-[#19C37D]">
                                    ₹{b.partnerPayoutInr}
                                  </td>
                                  <td className="py-3 px-4">
                                    {fb ? (
                                      <BlueLightOrbs
                                        rating={fb.blueLights}
                                        size="xs"
                                        showLabel
                                      />
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          audio.playClick();
                                          setReviewBooking(b);
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-[11px] cursor-pointer"
                                      >
                                        Give 1–5 Blue Lights
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>

                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h4 className="font-display text-lg font-bold text-[#0B1230]">
                      Verified Seeker Reviews ({partnerReviews.length})
                    </h4>
                    <span className="text-xs font-bold text-[#0A2EB8]">
                      Avg {partnerProfile?.ratingAvg?.toFixed(1) || "5.0"} Blue Lights
                    </span>
                  </div>
                  {partnerReviews.length === 0 ? (
                    <p className="text-xs text-[#475569]">
                      Verified Seeker Blue Light reviews appear here after Seekers rate completed hangouts.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {partnerReviews.map((rev) => (
                        <div
                          key={rev.reviewId}
                          className="bg-[#F3F7FF] border border-[#0A2EB8]/10 rounded-xl p-3.5 space-y-2 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <strong className="text-[#0B1230]">{rev.seekerName}</strong>
                            <BlueLightOrbs rating={rev.rating} size="xs" showLabel />
                          </div>
                          {Array.isArray(rev.vibeTags) && rev.vibeTags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {rev.vibeTags.map((tag) => (
                                <span
                                  key={tag}
                                  className="px-2 py-0.5 rounded-lg bg-white border border-[#3DAAFC]/35 text-[10px] font-bold text-[#011C92]"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                          )}
                          <p className="text-[#475569] leading-relaxed">{rev.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB: BLUE LIGHT GUARDIANS RADAR */}
            {tab === "guardians" && (
              <BlueLightGuardiansPanel dispatches={guardianDispatches} />
            )}

            {/* TAB 5: APPLICATION, PROFILE, ACTIVITIES, PRICING & PRIVATE KYC */}
            {tab === "profile" && (
              <PartnerOnboardingTab
                partnerProfile={partnerProfile}
                privateDetails={privateDetails}
                availabilitySlots={availabilitySlots}
                myRequests={bookingRequests}
                myBookings={bookings}
                onOpenAvailabilityTab={() => setTab("availability")}
              />
            )}
              </motion.div>
            </AnimatePresence>
          </div>
        )}

        {/* Mobile Bottom Navigation Bar (Native Thumb Ergonomics) */}
        {firebaseUser && (
          <nav
            aria-label="Partner Mobile Navigation"
            className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B1230]/95 backdrop-blur-md text-white border-t border-white/10 h-[58px]"
          >
            <div className="grid grid-cols-5 h-full">
              {[
                {
                  id: "requests" as PartnerPortalTab,
                  label: "Requests",
                  icon: Bell,
                  badge: metrics.incomingTotal,
                },
                {
                  id: "messages" as PartnerPortalTab,
                  label: "Chat",
                  icon: MessageCircle,
                  badge: partnerMessageThreads.length,
                },
                {
                  id: "guardians" as PartnerPortalTab,
                  label: "Guardians",
                  icon: ShieldAlert,
                  badge: guardianDispatches.filter(
                    (d) => d.status === "ACTIVE" || d.status === "RESPONDING"
                  ).length,
                  urgent: true,
                },
                {
                  id: "availability" as PartnerPortalTab,
                  label: "Slots",
                  icon: Calendar,
                  badge: 0,
                },
                {
                  id: "profile" as PartnerPortalTab,
                  label: "Host Hub",
                  icon: Sparkles,
                  badge: 0,
                },
              ].map((item) => {
                const IconComp = item.icon;
                const active =
                  tab === item.id ||
                  (item.id === "profile" &&
                    (tab === "earnings" || tab === "schedule"));
                return (
                  <motion.button
                    key={item.id}
                    type="button"
                    whileTap={{ scale: 0.92 }}
                    onClick={() => {
                      audio.playClick();
                      setTab(item.id);
                    }}
                    className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
                      active
                        ? item.urgent && item.badge > 0
                          ? "text-rose-400"
                          : "text-white"
                        : "text-white/65"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="partnerMobileNavBar"
                        transition={{ type: "spring", stiffness: 420, damping: 32 }}
                        className={`absolute left-2 right-2 bottom-0 h-[3px] rounded-full ${
                          item.urgent && item.badge > 0
                            ? "bg-rose-400"
                            : "bg-[#FFC83D]"
                        }`}
                      />
                    )}
                    <IconComp
                      className={`w-4 h-4 ${
                        item.urgent && item.badge > 0 ? "text-rose-400" : ""
                      }`}
                    />
                    <span className="truncate max-w-full px-0.5">{item.label}</span>
                    {item.badge > 0 && (
                      <span
                        className={`absolute top-1 right-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                          item.urgent
                            ? "bg-rose-500 text-white"
                            : "bg-[#FFC83D] text-[#0B1230]"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      <MergingHandsAnimationModal
        isOpen={Boolean(handsIntroPair)}
        seekerName={handsIntroPair?.session.seekerName || "Seeker"}
        partnerName={
          handsIntroPair?.session.partnerName ||
          partnerProfile?.displayName ||
          "Partner"
        }
        activityTitle={handsIntroPair?.session.activityTitle || "Happy Hangout"}
        startedAtMs={handsIntroPair?.session.startedAtMs}
        onComplete={() => {
          if (handsIntroPair) setActiveHangoutPair(handsIntroPair);
          setHandsIntroPair(null);
        }}
      />

      <ActiveHangoutModal
        isOpen={Boolean(activeHangoutPair)}
        booking={activeHangoutPair?.booking || null}
        initialSession={activeHangoutPair?.session || null}
        role="partner"
        actorName={
          partnerProfile?.displayName || userProfile?.name || "Partner"
        }
        alreadyReviewed={Boolean(
          activeHangoutPair &&
            submittedFeedbacks.some(
              (f) => f.bookingId === activeHangoutPair.booking.bookingId
            )
        )}
        onClose={() => setActiveHangoutPair(null)}
        onOpenReview={(bk) => setReviewBooking(bk)}
        onOpenChat={(bk) => openPartnerChatForBooking(bk)}
      />

      <HangoutChatDrawer
        chat={activeChat}
        currentUid={firebaseUser?.uid || ""}
        onClose={() => setActiveChat(null)}
      />

      <ReviewModal
        booking={reviewBooking}
        role="partner"
        actorName={
          partnerProfile?.displayName || userProfile?.name || "Hangout Partner"
        }
        onClose={() => setReviewBooking(null)}
      />
    </div>
  );
}
