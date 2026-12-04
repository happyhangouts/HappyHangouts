import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  FileText,
  LogOut,
  MapPin,
  Radio,
  Receipt,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  User as UserIcon,
  X,
} from "lucide-react";
import { GovtIdType, useAuth } from "../contexts/AuthContext";
import { uploadKycDocument } from "../lib/storage";
import {
  BookingRecord,
  subscribeSeekerBookings,
  updateBookingStatus,
} from "../lib/bookings";
import {
  BookingRequestRecord,
  ReviewRecord,
  respondToProposalBySeeker,
  subscribeAllOpenAvailabilitySlots,
  subscribeApprovedPartners,
  subscribeSeekerBookingRequests,
  subscribeSeekerReviews,
} from "../lib/marketplace";
import {
  PaymentRecord,
  requestBookingRefundBySeeker,
  subscribeSeekerPayments,
} from "../lib/payments";
import {
  ActivityCategoryRecord,
  subscribeActivityCategories,
} from "../lib/categories";
import { NotificationRecord, subscribeMyNotifications } from "../lib/notifications";
import {
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
  getPartnerRateRange,
} from "../lib/partners";
import {
  HangoutSessionRecord,
  claimBluePointsForCompletedSession,
  subscribeMyHangoutSessions,
} from "../lib/hangoutSessions";
import HappyHangoutsLogo from "../components/HappyHangoutsLogo";
import NotificationsCenter from "../components/NotificationsCenter";
import PartnerDetailModal from "../components/PartnerDetailModal";
import PaymentCheckoutModal from "../components/PaymentCheckoutModal";
import ReviewModal from "../components/ReviewModal";
import BlueLightBeacon from "../components/BlueLightBeacon";
import BlueLightTrustStrip from "../components/BlueLightTrustStrip";
import HangoutPassCard from "../components/HangoutPassCard";
import MergingHandsAnimationModal from "../components/MergingHandsAnimationModal";
import ActiveHangoutModal from "../components/ActiveHangoutModal";
import HangoutChatDrawer, {
  HangoutChatContext,
  HangoutChatPartnerInfo,
} from "../components/HangoutChatDrawer";
import { getCanonicalChatThreadId } from "../lib/chat";
import { audio } from "../utils/audio";

const HUBS_BY_CITY: Record<"Gurugram" | "Delhi", string[]> = {
  Gurugram: [
    "Sector 29 Courts",
    "Tau Devi Lal Park",
    "Aravalli Ridge Trail",
    "32nd Avenue Cafés",
    "DLF CyberHub",
  ],
  Delhi: [
    "Lodhi Garden Track",
    "Siri Fort Complex",
    "Sanjay Van Trail",
    "Khan Market Cafés",
    "Sunder Nursery Park",
  ],
};

export default function SeekerWorkspacePage() {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    saveProfileAfterAuth,
    submitPostProfileKyc,
    logout,
  } = useAuth();

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [bookingRequests, setBookingRequests] = useState<BookingRequestRecord[]>(
    []
  );
  const [activeChat, setActiveChat] = useState<HangoutChatContext | null>(null);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [myReviews, setMyReviews] = useState<ReviewRecord[]>([]);
  const [categories, setCategories] = useState<ActivityCategoryRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [approvedPartners, setApprovedPartners] = useState<PartnerProfileRecord[]>(
    []
  );
  const [openSlots, setOpenSlots] = useState<PartnerAvailabilitySlotRecord[]>(
    []
  );

  // Browse filters
  const [selectedPartner, setSelectedPartner] =
    useState<PartnerProfileRecord | null>(null);
  const [partnerSearch, setPartnerSearch] = useState("");
  const [cityFilter, setCityFilter] = useState<"all" | "Gurugram" | "Delhi">("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [maxPriceFilter, setMaxPriceFilter] = useState<
    "all" | "299" | "499" | "799" | "1200" | "2000"
  >("all");
  const [openSlotsOnly, setOpenSlotsOnly] = useState(false);

  // Checkout & Review modals
  const [checkoutRequest, setCheckoutRequest] =
    useState<BookingRequestRecord | null>(null);
  const [reviewBooking, setReviewBooking] = useState<BookingRecord | null>(null);

  // Blue Light & Two-Way Verification state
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
  const seenActivationIdsRef = useRef<Set<string>>(new Set());
  const initialSessionHydratedRef = useRef(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState<"Gurugram" | "Delhi">("Gurugram");
  const [preferredHub, setPreferredHub] = useState("Sector 29 Courts");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // Post-Profile KYC Form State
  const [govtIdType, setGovtIdType] = useState<GovtIdType>("Aadhaar");
  const [govtIdLast4, setGovtIdLast4] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [kycDocPath, setKycDocPath] = useState<string | undefined>(undefined);
  const [uploadingKyc, setUploadingKyc] = useState(false);
  const [savingKyc, setSavingKyc] = useState(false);
  const [kycMsg, setKycMsg] = useState<string | null>(null);

  const [bookingMsg, setBookingMsg] = useState<string | null>(null);
  const [busyReqId, setBusyReqId] = useState<string | null>(null);
  const [busyBookingId, setBusyBookingId] = useState<string | null>(null);

  useEffect(() => {
    if (userProfile) {
      setName(userProfile.name);
      setPhone(userProfile.phone);
      setCity(userProfile.city);
      setPreferredHub(userProfile.preferredHub);
      if (userProfile.govtIdType) setGovtIdType(userProfile.govtIdType);
      if (userProfile.govtIdLast4) setGovtIdLast4(userProfile.govtIdLast4);
      if (userProfile.emergencyContact) setEmergencyContact(userProfile.emergencyContact);
      if (userProfile.kycDocPath) setKycDocPath(userProfile.kycDocPath);
    }
  }, [userProfile]);

  useEffect(() => {
    const unsubPartners = subscribeApprovedPartners(setApprovedPartners);
    const unsubSlots = subscribeAllOpenAvailabilitySlots(setOpenSlots);
    const unsubCats = subscribeActivityCategories(setCategories);
    if (!firebaseUser) {
      return () => {
        unsubPartners();
        unsubSlots();
        unsubCats();
      };
    }
    const unsubBookings = subscribeSeekerBookings(firebaseUser.uid, setBookings);
    const unsubRequests = subscribeSeekerBookingRequests(
      firebaseUser.uid,
      setBookingRequests
    );
    const unsubPayments = subscribeSeekerPayments(firebaseUser.uid, setPayments);
    const unsubReviews = subscribeSeekerReviews(firebaseUser.uid, setMyReviews);
    const unsubNotifs = subscribeMyNotifications(
      firebaseUser.uid,
      setNotifications
    );
    const unsubSessions = subscribeMyHangoutSessions(
      firebaseUser.uid,
      "seeker",
      setHangoutSessions
    );
    return () => {
      unsubPartners();
      unsubSlots();
      unsubCats();
      unsubBookings();
      unsubRequests();
      unsubPayments();
      unsubReviews();
      unsubNotifs();
      unsubSessions();
    };
  }, [firebaseUser]);

  // Auto-claim earned Blue Points & trigger Merging Hands reveal when a session goes live
  useEffect(() => {
    if (!userProfile || hangoutSessions.length === 0) return;

    // Claim Blue Points for any newly completed session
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

    if (!initialSessionHydratedRef.current) {
      hangoutSessions.forEach((s) => {
        if (s.blueLightActive) seenActivationIdsRef.current.add(s.bookingId);
      });
      initialSessionHydratedRef.current = true;
      return;
    }

    const newlyActivated = hangoutSessions.find(
      (s) =>
        s.blueLightActive &&
        s.status === "ACTIVE_BLUE_LIGHT" &&
        !seenActivationIdsRef.current.has(s.bookingId)
    );
    if (newlyActivated) {
      seenActivationIdsRef.current.add(newlyActivated.bookingId);
      const matchedBooking = bookings.find(
        (b) => b.bookingId === newlyActivated.bookingId
      );
      if (matchedBooking) {
        setHandsIntroPair({ booking: matchedBooking, session: newlyActivated });
      }
    }
  }, [hangoutSessions, bookings, userProfile]);

  const slotCountByPartnerId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of openSlots) {
      counts[s.partnerId] = (counts[s.partnerId] || 0) + 1;
    }
    return counts;
  }, [openSlots]);

  const partnerNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of approvedPartners) {
      map[p.partnerId] = p.displayName;
    }
    return map;
  }, [approvedPartners]);

  const partnerPhotoByKey = useMemo(() => {
    const map: Record<string, string> = {};
    for (const p of approvedPartners) {
      if (p.avatarUrl) {
        map[p.partnerId] = p.avatarUrl;
        map[p.displayName] = p.avatarUrl;
      }
    }
    return map;
  }, [approvedPartners]);

  const reviewedBookingIds = useMemo(
    () => new Set(myReviews.map((r) => r.bookingId)),
    [myReviews]
  );

  const filteredPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    return approvedPartners.filter((p) => {
      if (cityFilter !== "all" && p.city !== cityFilter) return false;
      if (categoryFilter !== "all" && !p.categoryIds.includes(categoryFilter)) {
        return false;
      }
      if (
        maxPriceFilter !== "all" &&
        getPartnerRateRange(p).min1h > Number(maxPriceFilter)
      ) {
        return false;
      }
      if (openSlotsOnly && (slotCountByPartnerId[p.partnerId] || 0) === 0) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        p.displayName,
        p.city,
        p.bio || "",
        ...p.hubs,
        ...p.activities,
        ...p.skills,
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    approvedPartners,
    partnerSearch,
    cityFilter,
    categoryFilter,
    maxPriceFilter,
    openSlotsOnly,
    slotCountByPartnerId,
  ]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userProfile) return;
    setSaving(true);
    setNotice(null);
    audio.playClick();
    try {
      await saveProfileAfterAuth(firebaseUser, {
        role: userProfile.role,
        name: name.trim(),
        email: userProfile.email,
        phone: phone.trim(),
        gender: userProfile.gender,
        city,
        preferredHub,
        ...(userProfile.govtIdType ? { govtIdType: userProfile.govtIdType } : {}),
        ...(userProfile.govtIdLast4 ? { govtIdLast4: userProfile.govtIdLast4 } : {}),
        ...(userProfile.emergencyContact
          ? { emergencyContact: userProfile.emergencyContact }
          : {}),
        interests: userProfile.interests,
      });
      audio.playSuccess();
      setNotice("Seeker profile updated successfully.");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadSeekerKycDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setKycMsg(null);
    setUploadingKyc(true);
    try {
      const res = await uploadKycDocument(file, "seeker_kyc");
      setKycDocPath(res.storagePath);
      setKycMsg("Document uploaded! Click Submit KYC Verification below to save.");
      audio.playSuccess();
    } catch (err: any) {
      setKycMsg(err?.message || "Upload failed. Use JPG, PNG, WebP, or PDF (max 5 MB).");
    } finally {
      setUploadingKyc(false);
      e.target.value = "";
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !userProfile) return;
    setKycMsg(null);
    setSavingKyc(true);
    audio.playClick();
    try {
      await submitPostProfileKyc(firebaseUser, {
        govtIdType,
        govtIdLast4,
        emergencyContact,
        kycDocPath,
      });
      audio.playSuccess();
      setKycMsg("KYC submitted and queued for verification!");
    } catch (err: any) {
      setKycMsg(err?.message || "Could not submit KYC verification.");
    } finally {
      setSavingKyc(false);
    }
  };

  const handleProposalDecision = async (
    req: BookingRequestRecord,
    decision: "approve" | "cancel"
  ) => {
    setBookingMsg(null);
    setBusyReqId(req.requestId);
    audio.playClick();
    try {
      await respondToProposalBySeeker({ request: req, decision });
      audio.playSuccess();
      if (decision === "approve") {
        setBookingMsg(
          `Terms approved for ${req.activityTitle}. Complete payment below to lock your booking.`
        );
        setCheckoutRequest({ ...req, status: "PAYMENT_PENDING" });
      } else {
        setBookingMsg(
          `Request ${req.requestId} cancelled and held availability slot released.`
        );
      }
    } catch (err: any) {
      setBookingMsg(err?.message || "Could not update booking request.");
    } finally {
      setBusyReqId(null);
    }
  };

  const handleCancelBooking = async (b: BookingRecord) => {
    setBookingMsg(null);
    audio.playClick();
    if (b.status === "checked_in") {
      setBookingMsg("You can't cancel last hour — this hangout is already active.");
      return;
    }

    setBusyBookingId(b.bookingId);
    try {
      if (b.status === "CONFIRMED" && b.paymentId) {
        await requestBookingRefundBySeeker({
          booking: b,
          reason: "Cancelled by Seeker (>= 1hr prior)",
        });
        audio.playSuccess();
        setBookingMsg(
          `Confirmed booking ${b.bookingId} cancelled. Slot reopened & refund queued for Admin processing.`
        );
      } else {
        await updateBookingStatus(
          b.bookingId,
          "cancelled",
          "Cancelled by seeker >= 1hr prior"
        );
        audio.playSuccess();
        setBookingMsg(`Booking ${b.bookingId} cancelled cleanly.`);
      }
    } catch (err: any) {
      setBookingMsg(err?.message || "Could not cancel booking.");
    } finally {
      setBusyBookingId(null);
    }
  };

  return (
    <div className="min-h-screen hh-grid-surface text-[#0B1230] flex flex-col">
      <header className="bg-white/92 backdrop-blur-md border-b border-[#0B1230]/8 sticky top-0 z-30">
        <div className="wrap h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link to="/" className="shrink-0">
              <HappyHangoutsLogo variant="header" />
            </Link>
            <span className="hidden sm:inline-block text-xs font-semibold text-[#475569] border-l border-[#0B1230]/15 pl-3 whitespace-nowrap">
              Seeker Workspace
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/?mode=seeker"
              className="px-3.5 py-2 rounded-full border border-[#0B1230]/15 text-xs font-semibold text-[#0B1230] hover:border-[#0A2EB8] hover:text-[#0A2EB8] bg-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Browse</span>
            </Link>
            <Link
              to="/?mode=gateway"
              className="hidden sm:inline-flex px-3.5 py-2 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-semibold whitespace-nowrap transition-colors"
            >
              Switch Role
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                className="hidden sm:inline-flex px-3.5 py-2 rounded-full bg-[#011C92] hover:bg-[#0A2EB8] text-white text-xs font-semibold whitespace-nowrap transition-colors"
              >
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => logout()}
              className="p-2 rounded-full border border-rose-200 bg-white text-rose-700 hover:bg-rose-50 cursor-pointer transition-colors"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="wrap py-8 flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Profile, KYC & Notifications */}
        <section className="space-y-5 h-fit">
          <div className="bg-white border border-[#0B1230]/12 rounded-2xl p-6 shadow-[0_12px_32px_-24px_rgba(11,18,48,0.2)] space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#0A2EB8] text-[#FFC83D] flex items-center justify-center shrink-0">
                  <UserIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h1 className="font-display text-lg font-bold truncate">
                    {userProfile?.name || firebaseUser?.email}
                  </h1>
                  <p className="text-xs text-[#475569] truncate">
                    {userProfile?.kycVerified
                      ? "Verified Seeker Account"
                      : "Verification Pending Admin Review"}
                  </p>
                </div>
              </div>
              {userProfile && (
                <div className="px-3 py-1.5 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 text-right shrink-0">
                  <span className="text-[10px] font-bold uppercase text-[#0A2EB8] flex items-center gap-1 justify-end">
                    <Award className="w-3 h-3 text-[#FFC83D]" />
                    <span>Blue Points</span>
                  </span>
                  <p className="font-display text-base font-extrabold text-[#011C92] tabular-nums">
                    {userProfile.bluePoints || 0}
                  </p>
                </div>
              )}
            </div>

            {!userProfile ? (
              <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-3">
                <p className="text-xs text-[#475569] leading-relaxed">
                  Complete your verified Seeker profile to submit automated booking requests and receive live partner responses.
                </p>
                <Link to="/auth" className="btn w-full text-xs">
                  Complete Profile
                </Link>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-3.5">
                {notice && (
                  <div className="p-3 rounded-xl bg-[#19C37D]/15 border border-[#19C37D] text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0" />
                    <span>{notice}</span>
                  </div>
                )}

                <label className="block">
                  <span className="text-xs font-semibold block mb-1">Full Name</span>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold block mb-1">WhatsApp (+91)</span>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">City</span>
                    <select
                      value={city}
                      onChange={(e) => {
                        const next = e.target.value as "Gurugram" | "Delhi";
                        setCity(next);
                        setPreferredHub(HUBS_BY_CITY[next][0]);
                      }}
                      className="w-full"
                    >
                      <option value="Gurugram">Gurugram</option>
                      <option value="Delhi">Delhi</option>
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">Public Hub</span>
                    <select
                      value={preferredHub}
                      onChange={(e) => setPreferredHub(e.target.value)}
                      className="w-full"
                    >
                      {HUBS_BY_CITY[city].map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="btn w-full text-xs"
                >
                  {saving ? "Saving..." : "Update Seeker Profile"}
                </button>
              </form>
            )}
          </div>

          {/* Post-Profile KYC Verification Card */}
          {userProfile && (
            <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15 flex items-center justify-center shrink-0">
                    <ShieldCheck
                      className={`w-4 h-4 ${
                        userProfile.kycVerified ? "text-[#19C37D]" : "text-[#0A2EB8]"
                      }`}
                    />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-[#0B1230]">
                      KYC Verification
                    </h2>
                    <p className="text-[11px] text-[#475569]">
                      {userProfile.kycVerified
                        ? "KYC Synced Internally ✓ (Covers Seeker & Partner)"
                        : userProfile.govtIdLast4
                        ? "Submitted · Pending Review (Syncs both roles)"
                        : "One KYC check unlocks both Seeker & Partner modes"}
                    </p>
                  </div>
                </div>
              </div>

              {kycMsg && (
                <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/20 text-xs font-semibold text-[#0B1230]">
                  {kycMsg}
                </div>
              )}

              <form onSubmit={handleSubmitKyc} className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[11px] font-semibold block mb-1">ID Type *</span>
                    <select
                      value={govtIdType}
                      onChange={(e) => setGovtIdType(e.target.value as GovtIdType)}
                      className="w-full text-xs"
                    >
                      <option value="Aadhaar">Aadhaar</option>
                      <option value="PAN">PAN Card</option>
                      <option value="Passport">Passport</option>
                      <option value="Driving License">Driving License</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-semibold block mb-1">Last 4 Digits *</span>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={govtIdLast4}
                      onChange={(e) =>
                        setGovtIdLast4(e.target.value.replace(/\D/g, "").slice(0, 4))
                      }
                      placeholder="4829"
                      className="w-full tabular-nums"
                    />
                  </label>
                </div>

                <label className="block">
                  <span className="text-[11px] font-semibold block mb-1">
                    Emergency Contact (+91) *
                  </span>
                  <input
                    type="tel"
                    required
                    value={emergencyContact}
                    onChange={(e) =>
                      setEmergencyContact(e.target.value.replace(/[^\d]/g, "").slice(0, 10))
                    }
                    placeholder="10-digit emergency number"
                    className="w-full tabular-nums"
                  />
                </label>

                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15">
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-[#0B1230]">ID Photo / PDF</p>
                    <p className="text-[10px] text-[#475569] truncate">
                      {kycDocPath ? (
                        <span className="inline-flex items-center gap-1 text-[#19C37D] font-semibold">
                          <FileText className="w-3 h-3" />
                          {kycDocPath.split("/").pop()}
                        </span>
                      ) : (
                        "Optional private upload"
                      )}
                    </p>
                  </div>
                  <label className="px-3 py-1.5 rounded-full bg-white border border-[#0A2EB8]/25 text-[#0A2EB8] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                    <Upload className="w-3 h-3" />
                    <span>{uploadingKyc ? "Uploading..." : kycDocPath ? "Replace" : "Upload"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handleUploadSeekerKycDoc}
                      disabled={uploadingKyc}
                      className="sr-only"
                    />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingKyc || uploadingKyc}
                  className="w-full min-h-[42px] px-4 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
                >
                  {savingKyc
                    ? "Submitting KYC..."
                    : userProfile.govtIdLast4
                    ? "Update KYC Details"
                    : "Start & Submit KYC Verification"}
                </button>
              </form>
            </div>
          )}

          <NotificationsCenter
            notifications={notifications}
            title="Seeker Notifications"
          />
        </section>

        {/* Right 2 columns: Requests, Bookings, Payment History & Live Partner Search */}
        <section className="lg:col-span-2 space-y-6">
          {bookingMsg && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{bookingMsg}</span>
            </div>
          )}

          {/* Live Blue Light Trust Card for Seekers */}
          <BlueLightTrustStrip audience="seeker" compact />

          {/* Automated Booking Requests Pipeline */}
          {bookingRequests.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-xl font-bold">
                  Pending Hangout Requests ({bookingRequests.length})
                </h2>
                <a href="#seeker-directory" className="btn text-xs">
                  Browse Partners
                </a>
              </div>
              <div className="space-y-4">
                {bookingRequests.map((req) => {
                  const matchedPartner = approvedPartners.find(
                    (p) => p.partnerId === req.partnerId
                  );
                  const partnerInfo: HangoutChatPartnerInfo | undefined = matchedPartner
                    ? {
                        name: matchedPartner.displayName,
                        photoUrl: matchedPartner.avatarUrl,
                        city: matchedPartner.city,
                        hubs: matchedPartner.hubs,
                        bio: matchedPartner.bio,
                        skills: matchedPartner.skills,
                        rating: matchedPartner.ratingAvg,
                        reviewCount: matchedPartner.reviewCount,
                        completedCount: matchedPartner.completedCount,
                      }
                    : undefined;
                  return (
                    <HangoutPassCard
                      key={req.requestId}
                      role="seeker"
                      currentUid={firebaseUser?.uid || ""}
                      actorName={userProfile?.name || "Seeker"}
                      request={req}
                      partnerDisplayName={partnerNameById[req.partnerId] || req.partnerId}
                      partnerPhotoUrl={
                        partnerPhotoByKey[req.partnerId] ||
                        partnerPhotoByKey[partnerNameById[req.partnerId] || ""]
                      }
                      partnerInfo={partnerInfo}
                      busy={busyReqId === req.requestId}
                      onApproveRequest={(r) => handleProposalDecision(r, "approve")}
                      onCancelRequest={(r) => handleProposalDecision(r, "cancel")}
                      onPayRequest={(r) => setCheckoutRequest(r)}
                      onOpenChat={() =>
                        setActiveChat({
                          threadId: getCanonicalChatThreadId({ requestId: req.requestId }),
                          seekerUid: req.seekerUid,
                          partnerUid: req.partnerUid,
                          seekerName: userProfile?.name || "Seeker",
                          partnerName: partnerNameById[req.partnerId] || req.partnerId,
                          activityTitle: req.activityTitle,
                          venue: req.location,
                          scheduleLabel: `${req.requestedDate} · ${req.requestedStartTime}`,
                          viewerRole: "seeker",
                          actorName: userProfile?.name || "Seeker",
                          partnerInfo,
                        })
                      }
                    />
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Blue Light Active Banner when a hangout is currently in progress */}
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
                  className="bg-gradient-to-r from-[#011C92] via-[#0A2EB8] to-[#011C92] text-white rounded-3xl p-5 shadow-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <BlueLightBeacon state="active" size="md" />
                    <div className="min-w-0">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#3DAAFC] block">
                        Blue Light Active · Your Hangout Has Officially Started!
                      </span>
                      <p className="font-display text-lg font-extrabold truncate">
                        {liveSession.activityTitle} with {liveSession.partnerName}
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

          {/* My Hangout Passes */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold">
                  My Hangout Passes ({bookings.length})
                </h2>
                <p className="text-xs text-[#475569]">
                  Swap 6-character meeting codes in person to turn on the Blue Light.
                </p>
              </div>
              {bookingRequests.length === 0 && (
                <a href="#seeker-directory" className="btn text-xs">
                  Browse Partners
                </a>
              )}
            </div>

            {bookings.length === 0 ? (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 text-xs text-[#475569]">
                No passes yet. Pick any verified Hangout Partner below to request your first hangout.
              </div>
            ) : (
              <div className="space-y-4">
                {bookings.map((b) => {
                  const linkedSession = hangoutSessions.find(
                    (s) => s.bookingId === b.bookingId
                  );
                  const matchedPartner = approvedPartners.find(
                    (p) => p.partnerId === b.partnerId || p.displayName === b.partnerName
                  );
                  const partnerInfo: HangoutChatPartnerInfo | undefined = matchedPartner
                    ? {
                        name: matchedPartner.displayName,
                        photoUrl: matchedPartner.avatarUrl,
                        city: matchedPartner.city,
                        hubs: matchedPartner.hubs,
                        bio: matchedPartner.bio,
                        skills: matchedPartner.skills,
                        rating: matchedPartner.ratingAvg,
                        reviewCount: matchedPartner.reviewCount,
                        completedCount: matchedPartner.completedCount,
                      }
                    : undefined;
                  return (
                    <HangoutPassCard
                      key={b.bookingId}
                      role="seeker"
                      currentUid={firebaseUser?.uid || ""}
                      actorName={userProfile?.name || b.seekerName}
                      booking={b}
                      linkedSession={linkedSession}
                      partnerPhotoUrl={
                        partnerPhotoByKey[b.partnerId] ||
                        partnerPhotoByKey[b.partnerName]
                      }
                      partnerInfo={partnerInfo}
                      alreadyReviewed={reviewedBookingIds.has(b.bookingId)}
                      busy={busyBookingId === b.bookingId}
                      onCancelBooking={(bk) => handleCancelBooking(bk)}
                      onReviewBooking={(bk) => setReviewBooking(bk)}
                      onOpenChat={() =>
                        setActiveChat({
                          threadId: getCanonicalChatThreadId({
                            requestId: b.requestId,
                            bookingId: b.bookingId,
                          }),
                          seekerUid: b.seekerUid,
                          partnerUid: b.partnerUid,
                          seekerName: userProfile?.name || b.seekerName || "Seeker",
                          partnerName: b.partnerName,
                          activityTitle: b.experienceTitle,
                          venue: b.venue,
                          scheduleLabel: `${b.dayLabel} · ${b.startHour}`,
                          viewerRole: "seeker",
                          actorName: userProfile?.name || b.seekerName || "Seeker",
                          partnerInfo: partnerInfo || {
                            name: b.partnerName,
                            photoUrl:
                              partnerPhotoByKey[b.partnerId] ||
                              partnerPhotoByKey[b.partnerName],
                            city: undefined,
                            hubs: [b.venue],
                          },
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

          {/* Seeker Payment History & Receipts (zero commission details exposed) */}
          <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Receipt className="w-4 h-4 text-[#0A2EB8]" />
                  <span>Payment History ({payments.length})</span>
                </h2>
                <p className="text-xs text-[#475569]">
                  Server-verified transaction receipts and refund statuses.
                </p>
              </div>
            </div>

            {payments.length === 0 ? (
              <p className="text-xs text-[#475569]">
                Your verified payment receipts will appear here after your first hangout checkout.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold text-[#0B1230]/75">
                      <th className="py-2.5 px-3">Payment ID</th>
                      <th className="py-2.5 px-3">Booking</th>
                      <th className="py-2.5 px-3">Gateway Ref</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.paymentId}>
                        <td className="py-2.5 px-3 font-mono text-[11px]">{p.paymentId}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">{p.bookingId}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-[#475569]">
                          {p.gatewayPaymentId || p.gatewayOrderId}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-[#0B1230]">
                          ₹{p.amountInr}
                        </td>
                        <td className="py-2.5 px-3 font-bold uppercase text-[11px] text-[#0A2EB8]">
                          {p.status}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Experience-First Directory with Full Filters (Profile Photos Hidden Until Accept) */}
          <div
            id="seeker-directory"
            className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 shadow-xs space-y-4"
          >
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#0A2EB8]" />
                    <span>Explore Experiences &amp; Interests ({filteredPartners.length})</span>
                  </h2>
                  <p className="text-xs text-[#475569]">
                    Browse by interest, goals &amp; hobbies first · Host profile photo unlocks once your request is accepted
                  </p>
                </div>
                <div className="group flex items-center gap-2 w-full sm:w-72 min-h-[42px] px-2.5 rounded-full bg-[#F3F7FF]/80 border border-[#0A2EB8]/15 focus-within:bg-white focus-within:border-[#0A2EB8] focus-within:ring-2 focus-within:ring-[#0A2EB8]/15 transition-all">
                  <span className="w-7 h-7 rounded-full bg-white text-[#0A2EB8] flex items-center justify-center shrink-0 shadow-2xs">
                    <Search className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="text"
                    value={partnerSearch}
                    onChange={(e) => setPartnerSearch(e.target.value)}
                    placeholder="Search activity, hobby, hub..."
                    aria-label="Search experiences, hobbies, or hubs"
                    className="clean-input flex-1 min-w-0 py-1.5 text-xs font-medium text-[#0B1230] placeholder:text-[#64748B]"
                  />
                  {partnerSearch.trim() && (
                    <button
                      type="button"
                      onClick={() => setPartnerSearch("")}
                      className="px-2.5 py-1 rounded-full bg-white text-[11px] font-bold text-[#0A2EB8] hover:bg-blue-50 cursor-pointer shrink-0"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 pt-1">
                <select
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value as any)}
                  className="min-h-[42px] px-3 rounded-xl text-xs font-semibold shrink-0 bg-white"
                >
                  <option value="all">All NCR Cities</option>
                  <option value="Gurugram">Gurugram</option>
                  <option value="Delhi">Delhi</option>
                </select>
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="min-h-[42px] px-3 rounded-xl text-xs font-semibold shrink-0 bg-white"
                >
                  <option value="all">All Activities</option>
                  {categories.map((cat) => (
                    <option key={cat.categoryId} value={cat.categoryId}>
                      {cat.icon} {cat.name}
                    </option>
                  ))}
                </select>
                <select
                  value={maxPriceFilter}
                  onChange={(e) => setMaxPriceFilter(e.target.value as any)}
                  className="min-h-[42px] px-3 rounded-xl text-xs font-semibold shrink-0 bg-white"
                >
                  <option value="all">Starting from ₹199/hr (All)</option>
                  <option value="299">Up to ₹299/hr</option>
                  <option value="499">Up to ₹499/hr</option>
                  <option value="799">Up to ₹799/hr</option>
                  <option value="1200">Up to ₹1,200/hr</option>
                  <option value="2000">Up to ₹2,000/hr</option>
                </select>
                <button
                  type="button"
                  onClick={() => setOpenSlotsOnly((v) => !v)}
                  className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer whitespace-nowrap shrink-0 ${
                    openSlotsOnly
                      ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                      : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/20"
                  }`}
                >
                  Open Slots Only
                </button>
              </div>
            </div>

            {filteredPartners.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#F3F7FF] text-xs text-[#475569] text-center">
                No verified experiences match those filters right now. Try broadening your filters.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {filteredPartners.map((partner) => {
                  const openCount = slotCountByPartnerId[partner.partnerId] || 0;
                  return (
                    <div
                      key={partner.partnerId}
                      className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-base font-bold text-[#0B1230] truncate">
                            {partner.activities.join(" · ") || "Verified Experience"}
                          </h3>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A2EB8] shrink-0">
                            <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                            {partner.ratingAvg.toFixed(1)}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569]">
                          {partner.city} · {partner.hubs.slice(0, 2).join(", ")}
                        </p>
                        {partner.bio && (
                          <p className="text-xs text-[#0B1230] line-clamp-2">
                            <span className="font-bold text-[#0A2EB8]">Goal: </span>
                            {partner.bio}
                          </p>
                        )}
                        {partner.skills.length > 0 && (
                          <p className="text-xs font-semibold text-[#475569] line-clamp-1">
                            Hobbies: {partner.skills.slice(0, 3).join(" · ")}
                          </p>
                        )}
                        {(() => {
                          const range = getPartnerRateRange(partner);
                          return (
                            <div className="flex items-center justify-between text-[11px] pt-1 gap-2">
                              <div className="min-w-0">
                                <span className="font-extrabold text-[#0B1230] block tabular-nums">
                                  {range.hasVaryingInterestRates
                                    ? `Starting from ₹${range.min30m}/30m`
                                    : `₹${range.min30m}/30m min`}{" "}
                                  · +30m upgrades
                                </span>
                                <span className="text-[10px] font-semibold text-[#0A2EB8] block tabular-nums truncate">
                                  {range.entries.length > 1
                                    ? range.entries
                                        .slice(0, 3)
                                        .map((e) => `${e.label} ₹${e.rates.pricing30mInr}/30m`)
                                        .join(" · ")
                                    : `30m min ₹${range.min30m} · 1h ₹${range.min1h} · 2h ₹${range.min2h}`}
                                </span>
                                <span className="text-[10px] text-[#475569] block">
                                  Court/entry bills separate
                                </span>
                              </div>
                              <span
                                className={`font-bold shrink-0 ${
                                  openCount > 0 ? "text-[#19C37D]" : "text-[#475569]"
                                }`}
                              >
                                {openCount > 0
                                  ? `${openCount} open slot(s)`
                                  : "Flexible request"}
                              </span>
                            </div>
                          );
                        })()}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setSelectedPartner(partner);
                        }}
                        className="w-full py-2.5 px-4 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs cursor-pointer"
                      >
                        Choose Host &amp; Request
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </main>

      <PartnerDetailModal
        partner={selectedPartner}
        onClose={() => setSelectedPartner(null)}
        onRequireAuth={() => setSelectedPartner(null)}
      />

      <PaymentCheckoutModal
        request={checkoutRequest}
        partnerName={
          (checkoutRequest && partnerNameById[checkoutRequest.partnerId]) ||
          "Verified Partner"
        }
        seekerProfile={userProfile}
        onClose={() => setCheckoutRequest(null)}
        onConfirmed={({ happyKeyPin }) => {
          setBookingMsg(
            `Payment verified! Your booking is CONFIRMED with Happy Key PIN ${happyKeyPin}.`
          );
        }}
      />

      <ReviewModal
        booking={reviewBooking}
        onClose={() => setReviewBooking(null)}
        onSubmitted={() => {
          setBookingMsg("Thank you! Your verified review has been published.");
        }}
      />

      <MergingHandsAnimationModal
        isOpen={Boolean(handsIntroPair)}
        seekerName={handsIntroPair?.session.seekerName || userProfile?.name || "Seeker"}
        partnerName={handsIntroPair?.session.partnerName || "Partner"}
        activityTitle={handsIntroPair?.session.activityTitle || "Happy Hangout"}
        startedAtMs={handsIntroPair?.session.startedAtMs}
        onComplete={() => {
          if (handsIntroPair) {
            setActiveHangoutPair(handsIntroPair);
          }
          setHandsIntroPair(null);
        }}
      />

      <ActiveHangoutModal
        isOpen={Boolean(activeHangoutPair)}
        booking={activeHangoutPair?.booking || null}
        initialSession={activeHangoutPair?.session || null}
        role="seeker"
        actorName={userProfile?.name || "Seeker"}
        alreadyReviewed={
          activeHangoutPair
            ? reviewedBookingIds.has(activeHangoutPair.booking.bookingId)
            : false
        }
        onClose={() => setActiveHangoutPair(null)}
        onOpenReview={(bk) => setReviewBooking(bk)}
      />

      <HangoutChatDrawer
        chat={activeChat}
        currentUid={firebaseUser?.uid || ""}
        onClose={() => setActiveChat(null)}
      />
    </div>
  );
}
