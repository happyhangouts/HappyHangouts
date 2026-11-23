import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Key,
  MapPin,
  MessageCircle,
  ShieldCheck,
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
import NotificationsCenter from "./NotificationsCenter";
import {
  BookingRequestRecord,
  subscribePartnerBookingRequests,
} from "../lib/marketplace";
import { NotificationRecord, subscribeMyNotifications } from "../lib/notifications";
import { audio } from "../utils/audio";

interface PartnerPortalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  embedded?: boolean;
}

type PartnerPortalTab =
  | "requests"
  | "schedule"
  | "availability"
  | "earnings"
  | "profile";

export default function PartnerPortal({
  isOpen,
  onClose,
  onOpenAuth,
  embedded = false,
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
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [profileLoaded, setProfileLoaded] = useState(false);

  // Check-in PIN verifier
  const [pinInput, setPinInput] = useState("");
  const [pinNotice, setPinNotice] = useState<string | null>(null);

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

    const unsubNotifs = subscribeMyNotifications(firebaseUser.uid, (rows) => {
      setNotifications(rows);
    });

    return () => {
      unsubProfile();
      unsubSlots();
      unsubLegacy();
      unsubBookings();
      unsubRequests();
      unsubNotifs();
    };
  }, [embedded, isOpen, firebaseUser]);

  // Subscribe to strictly isolated private KYC subcollection once partnerProfile exists
  useEffect(() => {
    if ((!embedded && !isOpen) || !firebaseUser || !partnerProfile?.partnerId) {
      setPrivateDetails(null);
      return;
    }
    const unsubPrivate = subscribePartnerPrivateDetails(
      partnerProfile.partnerId,
      (details) => {
        setPrivateDetails(details);
      }
    );
    return () => unsubPrivate();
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

  if (!embedded && !isOpen) return null;

  const handleVerifyHappyKey = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinNotice(null);
    const clean = pinInput.trim().toUpperCase();
    if (!clean) return;
    const match = bookings.find(
      (b) =>
        b.happyKeyPin.toUpperCase() === clean &&
        ["accepted", "checked_in", "CONFIRMED"].includes(b.status)
    );
    if (!match) {
      setPinNotice("No confirmed/accepted booking matched that Happy Key PIN.");
      return;
    }
    audio.playConnect();
    const nextStatus =
      match.status === "accepted" || match.status === "CONFIRMED"
        ? "checked_in"
        : "completed";
    await updateBookingStatus(match.bookingId, nextStatus);
    setPinInput("");
    setPinNotice(
      nextStatus === "checked_in"
        ? `Seeker ${match.seekerName} checked in! Verify once finished to mark completed.`
        : `Session completed! Partner payout ₹${match.partnerPayoutInr} queued to ${
            privateDetails?.upiId || legacyPartnerDoc?.upiHandleMasked || "your UPI"
          }.`
    );
  };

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
          ? "min-h-screen bg-[#F3F7FF] text-[#0B1230] flex flex-col"
          : "fixed inset-0 z-50 bg-[#0B1230]/75 backdrop-blur-xs flex flex-col overflow-hidden"
      }
    >
      <div className="flex-1 bg-[#F3F7FF] text-[#0B1230] flex flex-col overflow-hidden">
        {/* Top Partner Bar */}
        <header className="bg-white border-b border-[#0A2EB8]/15 px-4 sm:px-8 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#0A2EB8] text-[#FFC83D] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-2xl font-bold text-[#0B1230] truncate">
                Hangout Partner Portal
              </h2>
              <p className="text-xs text-[#475569] truncate">
                {partnerProfile
                  ? `${partnerProfile.displayName} · ${partnerProfile.city} (${
                      partnerProfile.hubs[0] || "NCR"
                    }) · Status: ${verificationLabel}`
                  : "Apply as a Hangout Partner, upload verification docs & manage your availability"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onClose();
            }}
            className="px-4 py-2 rounded-lg bg-[#011C92] text-white hover:bg-[#0A2EB8] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <X className="w-4 h-4" />
            <span>{embedded ? "Back to Marketplace" : "Close Portal"}</span>
          </button>
        </header>

        {!firebaseUser ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-white border border-[#0A2EB8]/20 rounded-3xl p-7 shadow-lg text-center space-y-4">
              <h3 className="font-display text-2xl font-bold text-[#0B1230]">
                Sign In or Apply as a Hangout Partner
              </h3>
              <p className="text-sm text-[#475569] leading-relaxed">
                Sign in with your verified account to apply as a Hangout Partner, upload verification documents, set your locations &amp; pricing, and manage weekly availability.
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAuth();
                  }}
                  className="flex-1 py-3 px-5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm cursor-pointer"
                >
                  Sign Up / Sign In
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 px-5 rounded-full border border-[#0A2EB8]/25 text-[#0B1230] font-bold text-sm cursor-pointer"
                >
                  Back to Site
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6 max-w-6xl w-full mx-auto">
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
                  <span className="px-3 py-1.5 rounded-full bg-white border border-amber-300 text-amber-900 text-xs font-bold whitespace-nowrap self-start sm:self-auto">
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
                  <span className="px-3 py-1.5 rounded-full bg-white border border-rose-300 text-rose-900 text-xs font-bold uppercase whitespace-nowrap">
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
                <span className="px-3 py-1 rounded-full bg-white border border-emerald-300 text-emerald-800 text-xs font-bold whitespace-nowrap">
                  Approved &amp; Verified
                </span>
              </div>
            )}

            {/* 4-KPI Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#475569] block">
                  Incoming Requests
                </span>
                <p className="font-display text-3xl font-bold text-[#0A2EB8] mt-1 tabular-nums">
                  {metrics.incomingTotal}
                </p>
                <p className="text-xs text-[#475569] mt-1">
                  Awaiting response
                </p>
              </div>

              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#475569] block">
                  Open Availability Slots
                </span>
                <p className="font-display text-3xl font-bold text-[#0B1230] mt-1 tabular-nums">
                  {metrics.openSlotsCount}
                </p>
                <p className="text-xs text-[#475569] mt-1">
                  Upcoming bookable windows
                </p>
              </div>

              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#475569] block">
                  Settled Earnings
                </span>
                <p className="font-display text-3xl font-bold text-[#19C37D] mt-1 tabular-nums">
                  ₹{metrics.earnedInr.toLocaleString("en-IN")}
                </p>
                <p className="text-xs text-[#475569] mt-1 tabular-nums">
                  Pipeline: ₹{metrics.projectedInr.toLocaleString("en-IN")}
                </p>
              </div>

              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#475569] block">
                  Verification &amp; Rating
                </span>
                <p className="font-display text-2xl font-bold text-[#0B1230] mt-1">
                  ★ {partnerProfile?.ratingAvg?.toFixed(1) || "5.0"} ·{" "}
                  <span className="text-sm uppercase">
                    {verificationLabel}
                  </span>
                </p>
                <p className="text-xs text-[#475569] mt-1">
                  {(partnerProfile?.gender || userProfile?.gender) === "female"
                    ? "Eligible for Women-Only & Open"
                    : "Open Cohort Hangout Partner"}
                </p>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[#0A2EB8]/15">
              {[
                {
                  id: "requests",
                  label: `Incoming Requests (${metrics.incomingTotal})`,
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
                { id: "profile", label: "Application, Profile & KYC" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setTab(t.id as PartnerPortalTab);
                  }}
                  className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                    tab === t.id
                      ? "border-[#0A2EB8] text-[#0A2EB8] bg-white"
                      : "border-transparent text-[#475569] hover:text-[#0B1230]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: INCOMING REQUESTS & AUTOMATED PIPELINE */}
            {tab === "requests" && (
              <div className="space-y-5">
                <NotificationsCenter
                  notifications={notifications}
                  title="Partner Notifications"
                />

                {bookingRequests.length > 0 && (
                  <PartnerBookingRequestsPanel requests={bookingRequests} />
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
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-[#0A2EB8]">
                              {req.slotLabel} · 2-Hr Advance Confirmed
                            </span>
                            <span className="font-extrabold text-[#19C37D] tabular-nums">
                              Payout: ₹{req.partnerPayoutInr} ({req.durationLabel})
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
                            }}
                            className="py-2.5 px-4 rounded-xl bg-[#19C37D] hover:bg-[#16ad6e] text-[#0B1230] font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>Accept Spot</span>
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

            {/* TAB 2: SCHEDULE & HAPPY KEY CHECK-IN */}
            {tab === "schedule" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-4">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0A2EB8]">
                    <Key className="w-4 h-4" />
                    <span>Verify Seeker Happy Key PIN</span>
                  </div>
                  <p className="text-xs text-[#475569] leading-relaxed">
                    When you meet at the public venue, enter the seeker&apos;s 6-character Happy Key (e.g. HH-4821) to check in and mark completed.
                  </p>
                  <form onSubmit={handleVerifyHappyKey} className="space-y-3">
                    <input
                      type="text"
                      value={pinInput}
                      onChange={(e) => setPinInput(e.target.value)}
                      placeholder="Enter Happy Key (e.g. HH-4821)"
                      className="w-full font-mono uppercase"
                    />
                    <button
                      type="submit"
                      className="w-full py-3 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs cursor-pointer"
                    >
                      Verify Check-In / Complete Hangout
                    </button>
                  </form>
                  {pinNotice && (
                    <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/20 text-xs font-semibold text-[#0B1230]">
                      {pinNotice}
                    </div>
                  )}
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-[11px] text-[#0B1230] font-semibold">
                    Policy Reminder: No cancellations are allowed in the last 1 hour before hangout start.
                  </div>
                </div>

                <div className="lg:col-span-7 bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-4">
                  <h4 className="font-display text-lg font-bold text-[#0B1230]">
                    Confirmed Hangout Roster
                  </h4>
                  {metrics.activeRoster.length === 0 ? (
                    <p className="text-xs text-[#475569]">
                      No upcoming accepted hangouts right now. Accept an incoming request to unlock seeker WhatsApp &amp; Happy Key check-in.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {metrics.activeRoster.map((b) => (
                        <div
                          key={b.bookingId}
                          className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-[#0B1230]">
                                {b.seekerName}
                              </span>
                              <span className="font-mono text-xs font-bold text-[#0A2EB8]">
                                {b.happyKeyPin}
                              </span>
                            </div>
                            <p className="text-xs text-[#475569]">
                              {b.experienceTitle} · {b.dayLabel} {b.startHour} ({b.durationLabel})
                            </p>
                            <p className="text-xs text-[#475569]">{b.venue}</p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <a
                              href={`https://wa.me/91${b.seekerPhone}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg bg-white border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                updateBookingStatus(
                                  b.bookingId,
                                  b.status === "accepted" ? "checked_in" : "completed"
                                )
                              }
                              className="px-3 py-2 rounded-lg bg-[#19C37D] text-[#0B1230] text-xs font-extrabold cursor-pointer"
                            >
                              {b.status === "accepted" ? "Check In" : "Mark Completed"}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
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

            {/* TAB 4: EARNINGS & UPI PAYOUTS */}
            {tab === "earnings" && (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-display text-xl font-bold text-[#0B1230]">
                      Partner Earnings Ledger
                    </h4>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Completed session payouts settled directly to your linked UPI handle.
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

                {metrics.completed.length === 0 ? (
                  <div className="p-6 rounded-xl bg-[#F3F7FF] text-xs text-[#475569] text-center">
                    No completed sessions logged yet. Completed hangouts appear here with verified payout records.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs tabular-nums">
                      <thead>
                        <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold">
                          <th className="py-3 px-4">Session</th>
                          <th className="py-3 px-4">Seeker</th>
                          <th className="py-3 px-4">Duration</th>
                          <th className="py-3 px-4">Your Payout</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {metrics.completed.map((b) => (
                          <tr key={b.bookingId}>
                            <td className="py-3 px-4 font-bold">{b.experienceTitle}</td>
                            <td className="py-3 px-4">{b.seekerName}</td>
                            <td className="py-3 px-4">{b.durationLabel}</td>
                            <td className="py-3 px-4 font-bold text-[#19C37D]">
                              ₹{b.partnerPayoutInr}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: APPLICATION, PROFILE, ACTIVITIES, PRICING & PRIVATE KYC */}
            {tab === "profile" && (
              <PartnerOnboardingTab
                partnerProfile={partnerProfile}
                privateDetails={privateDetails}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
