import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  FileText,
  Key,
  LogOut,
  MapPin,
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
  BookingRequestStatus,
  respondToProposalBySeeker,
  subscribeAllOpenAvailabilitySlots,
  subscribeApprovedPartners,
  subscribeSeekerBookingRequests,
} from "../lib/marketplace";
import { NotificationRecord, subscribeMyNotifications } from "../lib/notifications";
import {
  PartnerAvailabilitySlotRecord,
  PartnerProfileRecord,
} from "../lib/partners";
import HappyHangoutsLogo from "../components/HappyHangoutsLogo";
import NotificationsCenter from "../components/NotificationsCenter";
import PartnerDetailModal from "../components/PartnerDetailModal";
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

function getRequestStatusLabel(status: BookingRequestStatus): string {
  switch (status) {
    case "REQUESTED":
      return "Waiting for Partner Response";
    case "PARTNER_ACCEPTED":
      return "Partner Accepted · Approve Terms";
    case "AWAITING_SEEKER_APPROVAL":
      return "New Time/Terms Proposed · Review";
    case "PAYMENT_PENDING":
      return "Terms Approved · Payment Pending";
    case "CONFIRMED":
      return "Confirmed";
    case "PARTNER_DECLINED":
      return "Partner Declined · Slot Released";
    case "CANCELLED":
      return "Cancelled · Slot Released";
    case "EXPIRED":
      return "Expired";
    default:
      return status;
  }
}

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
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [approvedPartners, setApprovedPartners] = useState<PartnerProfileRecord[]>(
    []
  );
  const [openSlots, setOpenSlots] = useState<PartnerAvailabilitySlotRecord[]>(
    []
  );
  const [selectedPartner, setSelectedPartner] =
    useState<PartnerProfileRecord | null>(null);
  const [partnerSearch, setPartnerSearch] = useState("");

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
    if (!firebaseUser) {
      return () => {
        unsubPartners();
        unsubSlots();
      };
    }
    const unsubBookings = subscribeSeekerBookings(firebaseUser.uid, setBookings);
    const unsubRequests = subscribeSeekerBookingRequests(
      firebaseUser.uid,
      setBookingRequests
    );
    const unsubNotifs = subscribeMyNotifications(
      firebaseUser.uid,
      setNotifications
    );
    return () => {
      unsubPartners();
      unsubSlots();
      unsubBookings();
      unsubRequests();
      unsubNotifs();
    };
  }, [firebaseUser]);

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

  const filteredPartners = useMemo(() => {
    const q = partnerSearch.trim().toLowerCase();
    return approvedPartners.filter((p) => {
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
  }, [approvedPartners, partnerSearch]);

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
      setBookingMsg(
        decision === "approve"
          ? `Terms approved for ${req.activityTitle}. Request moved to PAYMENT_PENDING.`
          : `Request ${req.requestId} cancelled and held availability slot released.`
      );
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
    await updateBookingStatus(
      b.bookingId,
      "cancelled",
      "Cancelled by seeker >= 1hr prior"
    );
    setBookingMsg(`Booking ${b.bookingId} cancelled with ₹0 fee.`);
  };

  return (
    <div className="min-h-screen bg-[#F3F7FF] text-[#0B1230] flex flex-col">
      <header className="bg-white border-b border-[#0A2EB8]/15">
        <div className="wrap h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <Link to="/" className="shrink-0">
              <HappyHangoutsLogo variant="header" />
            </Link>
            <span className="hidden sm:inline-block text-xs font-bold px-3 py-1 rounded-full bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[#0A2EB8]">
              Seeker Workspace
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/"
              className="px-3.5 py-2 rounded-full border border-[#0A2EB8]/20 text-xs font-semibold text-[#0A2EB8] hover:bg-[#F3F7FF] inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Marketplace</span>
            </Link>
            <Link
              to="/partner"
              className="hidden sm:inline-flex px-3.5 py-2 rounded-full bg-[#0A2EB8] text-white text-xs font-semibold"
            >
              Partner Portal
            </Link>
            {isAdmin && (
              <Link
                to="/admin"
                className="hidden sm:inline-flex px-3.5 py-2 rounded-full bg-[#011C92] text-white text-xs font-semibold"
              >
                Admin
              </Link>
            )}
            <button
              type="button"
              onClick={() => logout()}
              className="p-2 rounded-full border border-rose-200 text-rose-700 hover:bg-rose-50 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="wrap py-8 flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left column: Profile & Safety Card */}
        <section className="space-y-5 h-fit">
          <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 shadow-xs space-y-5">
            <div className="flex items-center gap-3">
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
                        ? "Identity Verified ✓"
                        : userProfile.govtIdLast4
                        ? "Submitted · Pending Review"
                        : "Profile complete · Start KYC check"}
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

        {/* Right 2 columns: Booking Requests Pipeline + Bookings + Live Partners */}
        <section className="lg:col-span-2 space-y-6">
          {bookingMsg && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{bookingMsg}</span>
            </div>
          )}

          {/* Automated Booking Requests Pipeline */}
          <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold">
                  Booking Requests &amp; Proposals ({bookingRequests.length})
                </h2>
                <p className="text-xs text-[#475569]">
                  Real-time slot locks, Partner proposals, and booking term approvals.
                </p>
              </div>
              <Link to="/#match" className="btn text-xs">
                Browse Partners
              </Link>
            </div>

            {bookingRequests.length === 0 ? (
              <div className="bg-[#F3F7FF] border border-[#0A2EB8]/10 rounded-2xl p-6 text-center space-y-2">
                <p className="text-xs sm:text-sm text-[#475569]">
                  No active booking requests yet. Pick any verified Hangout Partner below to lock a live time slot.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {bookingRequests.map((req) => {
                  const canApprove =
                    req.status === "PARTNER_ACCEPTED" ||
                    req.status === "AWAITING_SEEKER_APPROVAL";
                  const canCancel =
                    req.status === "REQUESTED" ||
                    req.status === "PARTNER_ACCEPTED" ||
                    req.status === "AWAITING_SEEKER_APPROVAL";
                  const busy = busyReqId === req.requestId;
                  const finalDate = req.proposedAltDate || req.requestedDate;
                  const finalTime = req.proposedAltTime || req.requestedStartTime;
                  const finalLocation = req.proposedAltLocation || req.location;
                  const finalPrice =
                    req.proposedAltPriceInr ?? req.proposedPriceInr;

                  return (
                    <div
                      key={req.requestId}
                      className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="px-2.5 py-1 rounded-md bg-white border border-[#0A2EB8]/20 font-bold text-[#0A2EB8]">
                          {getRequestStatusLabel(req.status)}
                        </span>
                        <span className="font-mono text-[11px] text-[#475569]">
                          {req.requestId}
                        </span>
                      </div>

                      <div>
                        <h3 className="font-display text-lg font-bold text-[#0B1230]">
                          {req.activityTitle}
                        </h3>
                        <p className="text-xs text-[#475569]">
                          Partner:{" "}
                          <strong className="text-[#0B1230]">
                            {partnerNameById[req.partnerId] || req.partnerId}
                          </strong>{" "}
                          · {req.durationMinutes} min ·{" "}
                          <strong className="text-[#0B1230]">₹{finalPrice}</strong>
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#475569]">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-[#0A2EB8]" />
                          <span>
                            {finalDate} at {finalTime} IST
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                          <span>{finalLocation}</span>
                        </div>
                      </div>

                      {req.partnerNote && (
                        <div className="p-2.5 rounded-xl bg-white border border-[#0A2EB8]/10 text-xs text-[#0B1230]">
                          <strong>Partner note:</strong> {req.partnerNote}
                        </div>
                      )}

                      {req.status === "PAYMENT_PENDING" && (
                        <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 font-medium">
                          Terms approved. Slot remains reserved while awaiting payment verification.
                        </div>
                      )}

                      {(canApprove || canCancel) && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-[#0A2EB8]/10">
                          {canApprove && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleProposalDecision(req, "approve")
                              }
                              className="px-4 py-2 rounded-xl bg-[#19C37D] hover:bg-[#16ad6e] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                Approve Terms (₹{finalPrice}) &amp; Proceed
                              </span>
                            </button>
                          )}
                          {canCancel && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                handleProposalDecision(req, "cancel")
                              }
                              className="px-3.5 py-2 rounded-xl bg-white border border-rose-300 hover:bg-rose-50 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Cancel &amp; Release Slot</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Confirmed & Past Bookings */}
          <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 shadow-xs space-y-4">
            <div>
              <h2 className="font-display text-xl font-bold">
                Confirmed &amp; Past Hangouts ({bookings.length})
              </h2>
              <p className="text-xs text-[#475569]">
                Happy Key check-in PINs and completed session history.
              </p>
            </div>

            {bookings.length === 0 ? (
              <p className="text-xs text-[#475569]">
                Confirmed hangouts and check-in PINs will appear here once booked.
              </p>
            ) : (
              <div className="space-y-3">
                {bookings.map((b) => (
                  <div
                    key={b.bookingId}
                    className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-bold uppercase text-[#0A2EB8]">
                        {b.status === "pending"
                          ? "Awaiting Partner Confirmation"
                          : b.status === "accepted" || b.status === "CONFIRMED"
                          ? "Confirmed · Ready to Meet"
                          : `Status: ${b.status}`}
                      </span>
                      <span className="font-mono font-bold text-[#0B1230] flex items-center gap-1">
                        <Key className="w-3.5 h-3.5 text-[#0A2EB8]" />
                        PIN: {b.happyKeyPin}
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-bold">
                      {b.experienceTitle}
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs text-[#475569]">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#0A2EB8]" />
                        <span>
                          {b.dayLabel} at {b.startHour} ({b.durationLabel})
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                        <span>{b.venue}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D]" />
                        <span>
                          Partner:{" "}
                          <strong className="text-[#0B1230]">
                            {b.partnerName}
                          </strong>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#0A2EB8]" />
                        <span>
                          Price:{" "}
                          <strong className="text-[#0B1230]">
                            ₹{b.chargedPriceInr}
                          </strong>
                        </span>
                      </div>
                    </div>

                    {(b.status === "pending" || b.status === "accepted") && (
                      <div className="pt-2 border-t border-[#0A2EB8]/10 flex items-center justify-between gap-2">
                        <span className="text-[11px] text-[#475569]">
                          You can&apos;t cancel within 1 hour of start time.
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b)}
                          className="px-3 py-1.5 rounded-lg border border-rose-300 bg-white hover:bg-rose-50 text-rose-700 text-xs font-bold cursor-pointer"
                        >
                          Cancel Booking
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Live Verified Partners Directory */}
          <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#0A2EB8]" />
                  <span>Verified Hangout Partners ({filteredPartners.length})</span>
                </h2>
                <p className="text-xs text-[#475569]">
                  Select any approved Partner to view live availability slots and send an instant request.
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <input
                  type="text"
                  value={partnerSearch}
                  onChange={(e) => setPartnerSearch(e.target.value)}
                  placeholder="Search partner, activity, hub..."
                  className="w-full pl-9 pr-3 py-2 text-xs"
                />
                <Search className="w-3.5 h-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            {filteredPartners.length === 0 ? (
              <div className="p-6 rounded-2xl bg-[#F3F7FF] text-xs text-[#475569] text-center">
                No approved live Hangout Partners match right now. Check back soon or explore the main Experiences directory.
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
                            {partner.displayName}
                          </h3>
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0A2EB8] shrink-0">
                            <Star className="w-3 h-3 fill-[#FFC83D] text-[#FFC83D]" />
                            {partner.ratingAvg.toFixed(1)}
                          </span>
                        </div>
                        <p className="text-xs text-[#475569]">
                          {partner.city} · {partner.hubs.slice(0, 2).join(", ")}
                        </p>
                        <p className="text-xs font-semibold text-[#0B1230] line-clamp-1">
                          {partner.activities.join(" · ")}
                        </p>
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="font-bold text-[#0B1230]">
                            From ₹{partner.pricing30mInr}
                          </span>
                          <span
                            className={`font-bold ${
                              openCount > 0 ? "text-[#19C37D]" : "text-[#475569]"
                            }`}
                          >
                            {openCount > 0
                              ? `${openCount} open slot(s)`
                              : "Flexible request"}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setSelectedPartner(partner);
                        }}
                        className="w-full py-2.5 px-4 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs cursor-pointer"
                      >
                        View Profile &amp; Request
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
    </div>
  );
}
