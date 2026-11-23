import React, { useEffect, useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  Lock,
  Search,
  ShieldCheck,
  Users,
  X,
  IndianRupee,
  Calendar,
  AlertCircle,
  Ban,
  Bell,
  MessageCircle,
  Flag,
} from "lucide-react";
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import {
  ADMIN_EMAIL,
  OperationType,
  db,
  handleFirestoreError,
} from "../lib/firebase";
import { UserProfile, useAuth } from "../contexts/AuthContext";
import {
  BookingRecord,
  BookingStatus,
  PartnerRecord,
  updateBookingStatus,
} from "../lib/bookings";
import { PartnerProfileRecord } from "../lib/partners";
import {
  ContentReportRecord,
  REPORT_REASON_LABELS,
  ReportStatus,
  updateContentReportStatus,
} from "../lib/reports";
import { audio } from "../utils/audio";

interface AdminPortalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAuth: () => void;
  embedded?: boolean;
}

export default function AdminPortal({
  isOpen,
  onClose,
  onOpenAuth,
  embedded = false,
}: AdminPortalProps) {
  const { firebaseUser, isAdmin, logout } = useAuth();

  const [tab, setTab] = useState<"bookings" | "partners" | "users" | "reports" | "rules">("bookings");
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [partners, setPartners] = useState<PartnerRecord[]>([]);
  const [canonicalPartners, setCanonicalPartners] = useState<PartnerProfileRecord[]>([]);
  const [kycDocCounts, setKycDocCounts] = useState<Record<string, number>>({});
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<ContentReportRecord[]>([]);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);

  // Filters
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus>("all");
  const [durationFilter, setDurationFilter] = useState<"all" | "30m" | "1h" | "2h">("all");
  const [womenOnlyOnly, setWomenOnlyOnly] = useState(false);
  const [cityFilter, setCityFilter] = useState<"all" | "Gurugram" | "Delhi">("all");

  useEffect(() => {
    if ((!embedded && !isOpen) || !firebaseUser || !isAdmin) return;

    const unsubBookings = onSnapshot(
      query(collection(db, "bookings"), orderBy("createdAt", "desc")),
      (snap) => {
        setBookings(snap.docs.map((d) => d.data() as BookingRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "bookings")
    );

    const unsubPartners = onSnapshot(
      query(collection(db, "partners"), orderBy("createdAt", "desc")),
      (snap) => {
        setPartners(snap.docs.map((d) => d.data() as PartnerRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "partners")
    );

    const unsubCanonicalPartners = onSnapshot(
      query(collection(db, "partner_profiles"), orderBy("createdAt", "desc")),
      async (snap) => {
        const list = snap.docs.map((d) => d.data() as PartnerProfileRecord);
        setCanonicalPartners(list);
        const counts: Record<string, number> = {};
        await Promise.all(
          list.map(async (p) => {
            try {
              const privSnap = await getDoc(
                doc(db, "partner_profiles", p.partnerId, "private", "kyc")
              );
              if (privSnap.exists()) {
                const paths = privSnap.data()?.verificationDocPaths;
                counts[p.partnerId] = Array.isArray(paths) ? paths.length : 0;
              } else {
                counts[p.partnerId] = 0;
              }
            } catch {
              counts[p.partnerId] = 0;
            }
          })
        );
        setKycDocCounts(counts);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "partner_profiles")
    );

    const unsubUsers = onSnapshot(
      query(collection(db, "users"), orderBy("createdAt", "desc")),
      (snap) => {
        setUsers(snap.docs.map((d) => d.data() as UserProfile));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "users")
    );

    const unsubReports = onSnapshot(
      query(collection(db, "reports"), orderBy("createdAt", "desc")),
      (snap) => {
        setReports(snap.docs.map((d) => d.data() as ContentReportRecord));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, "reports")
    );

    return () => {
      unsubBookings();
      unsubPartners();
      unsubCanonicalPartners();
      unsubUsers();
      unsubReports();
    };
  }, [embedded, isOpen, firebaseUser, isAdmin]);

  const metrics = useMemo(() => {
    const grossRevenue = bookings
      .filter((b) => !["cancelled", "declined", "expired"].includes(b.status))
      .reduce((acc, b) => acc + (b.chargedPriceInr || 0), 0);
    const platformFee = bookings
      .filter((b) => !["cancelled", "declined", "expired"].includes(b.status))
      .reduce((acc, b) => acc + (b.platformFeeInr || 0), 0);
    const partnerPayout = bookings
      .filter((b) => !["cancelled", "declined", "expired"].includes(b.status))
      .reduce((acc, b) => acc + (b.partnerPayoutInr || 0), 0);

    const pendingBookings = bookings.filter((b) => b.status === "pending").length;
    const confirmedBookings = bookings.filter((b) =>
      ["accepted", "checked_in", "completed"].includes(b.status)
    ).length;
    const womenOnlyCount = bookings.filter((b) => b.womenOnly).length;
    const firstFreeCount = bookings.filter((b) => b.isFirstFree).length;
    const pendingKycPartners =
      canonicalPartners.length > 0
        ? canonicalPartners.filter((p) => p.verificationStatus === "pending").length
        : partners.filter((p) => p.kycStatus === "pending").length;
    const openReports = reports.filter((r) => ["open", "reviewing"].includes(r.status)).length;

    return {
      grossRevenue,
      platformFee,
      partnerPayout,
      pendingBookings,
      confirmedBookings,
      womenOnlyCount,
      firstFreeCount,
      pendingKycPartners,
      openReports,
    };
  }, [bookings, partners, canonicalPartners, reports]);

  const filteredBookings = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== "all" && b.status !== statusFilter) return false;
      if (durationFilter !== "all" && b.durationKey !== durationFilter) return false;
      if (womenOnlyOnly && !b.womenOnly) return false;
      if (cityFilter !== "all" && !b.venue.toLowerCase().includes(cityFilter.toLowerCase())) {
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

  if (!embedded && !isOpen) return null;

  const handleUpdatePartnerKyc = async (
    partnerId: string,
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
      audio.playSuccess();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `partner_profiles/${partnerId}`);
    }
  };

  const handleToggleUserKyc = async (uid: string, currentVal: boolean) => {
    audio.playClick();
    try {
      await updateDoc(doc(db, "users", uid), {
        kycVerified: !currentVal,
        updatedAt: serverTimestamp(),
      });
      audio.playSuccess();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const handleToggleUserSuspended = async (uid: string, currentVal?: boolean) => {
    audio.playClick();
    try {
      await updateDoc(doc(db, "users", uid), {
        suspended: !currentVal,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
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
          ? "min-h-screen bg-[#F3F7FF] text-[#0B1230] flex flex-col"
          : "fixed inset-0 z-50 bg-[#0B1230]/75 backdrop-blur-xs flex flex-col overflow-hidden"
      }
    >
      <div className="flex-1 bg-[#F3F7FF] text-[#0B1230] flex flex-col overflow-hidden">
        {/* Top Command Header */}
        <header className="bg-white border-b border-[#0A2EB8]/15 px-4 sm:px-8 py-4 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#011C92] text-[#FFC83D] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-lg sm:text-2xl font-bold text-[#0B1230] truncate">
                Happy Hangouts Admin Console
              </h2>
              <p className="text-xs text-[#0B1230]/65 truncate">
                Alerts routed to happyhangouts.life@gmail.com &amp; +91 72178 13236 · Bookings, KYC approvals &amp; payouts
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0A2EB8]/20 bg-white hover:bg-[#F3F7FF] text-xs font-bold text-[#0A2EB8] cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              className="px-4 py-2 rounded-lg bg-[#011C92] text-white hover:bg-[#0A2EB8] text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <X className="w-4 h-4" />
              <span>{embedded ? "Back to Marketplace" : "Close Console"}</span>
            </button>
          </div>
        </header>

        {/* Access Guard */}
        {!firebaseUser || !isAdmin ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="max-w-md w-full bg-white border border-[#0A2EB8]/20 rounded-3xl p-7 shadow-lg text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#011C92] text-[#FFC83D] flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="font-serif text-2xl font-bold text-[#0B1230]">
                Administrator Sign-In Required
              </h3>
              <p className="text-sm text-[#0B1230]/75 leading-relaxed">
                {!firebaseUser
                  ? `Sign in with the platform administrator Google account (${ADMIN_EMAIL}) to inspect bookings, approve Hangout Partner KYC, and manage payouts.`
                  : `Signed in as ${firebaseUser.email}. Only the verified administrator (${ADMIN_EMAIL}) can view full platform PII and payout ledgers.`}
              </p>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                {!firebaseUser ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAuth();
                    }}
                    className="flex-1 py-3 px-5 rounded-full bg-[#FFC83D] hover:bg-[#ffbe26] text-[#0B1230] font-extrabold text-sm cursor-pointer"
                  >
                    Sign In as Admin
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      onClose();
                      onOpenAuth();
                    }}
                    className="flex-1 py-3 px-5 rounded-full bg-[#FFC83D] hover:bg-[#ffbe26] text-[#0B1230] font-extrabold text-sm cursor-pointer"
                  >
                    Switch Account
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="flex-1 py-3 px-5 rounded-full border border-[#0A2EB8]/25 text-[#0B1230] font-bold text-sm cursor-pointer"
                >
                  Return to Site
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-4 sm:p-8 space-y-6 max-w-7xl w-full mx-auto">
            {/* 4-KPI Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#0B1230]/60 block">
                  Total Bookings Tracked
                </span>
                <p className="font-serif text-3xl font-bold text-[#0B1230] mt-1 tabular-nums">
                  {bookings.length}
                </p>
                <p className="text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  {metrics.pendingBookings} pending · {metrics.confirmedBookings} confirmed ·{" "}
                  {metrics.womenOnlyCount} Women-Only
                </p>
              </div>

              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#0B1230]/60 block">
                  Gross Volume / 10% Commission
                </span>
                <p className="font-serif text-3xl font-bold text-[#0A2EB8] mt-1 tabular-nums">
                  ₹{metrics.grossRevenue.toLocaleString("en-IN")}
                </p>
                <p className="text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  Fee: ₹{metrics.platformFee.toLocaleString("en-IN")} · Partner: ₹
                  {metrics.partnerPayout.toLocaleString("en-IN")}
                </p>
              </div>

              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#0B1230]/60 block">
                  Registered Members
                </span>
                <p className="font-serif text-3xl font-bold text-[#0B1230] mt-1 tabular-nums">
                  {users.length}
                </p>
                <p className="text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  {users.filter((u) => u.role === "seeker").length} seekers ·{" "}
                  {users.filter((u) => u.role === "partner").length} partner signups
                </p>
              </div>

              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5">
                <span className="text-xs font-bold text-[#0B1230]/60 block">
                  Hangout Partners Roster
                </span>
                <p className="font-serif text-3xl font-bold text-[#19C37D] mt-1 tabular-nums">
                  {partners.length}
                </p>
                <p className="text-xs text-[#0B1230]/65 mt-1 tabular-nums">
                  {partners.filter((p) => p.kycStatus === "verified").length} verified ·{" "}
                  {metrics.pendingKycPartners} pending KYC
                </p>
              </div>
            </div>

            {/* Navigation Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 border-b border-[#0A2EB8]/15">
              {[
                { id: "bookings", label: `All Bookings (${bookings.length})` },
                { id: "partners", label: `Hangout Partners (${partners.length})` },
                { id: "users", label: `Members Directory (${users.length})` },
                {
                  id: "reports",
                  label: `Safety Reports (${metrics.openReports > 0 ? `${metrics.openReports} open` : reports.length})`,
                },
                { id: "rules", label: "Pricing & Policy Audit" },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setTab(t.id as any);
                  }}
                  className={`px-4 py-2.5 text-xs sm:text-sm font-bold rounded-t-xl border-b-2 whitespace-nowrap cursor-pointer transition-colors ${
                    tab === t.id
                      ? "border-[#0A2EB8] text-[#0A2EB8] bg-white"
                      : "border-transparent text-[#0B1230]/65 hover:text-[#0B1230]"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* TAB 1: ALL BOOKINGS */}
            {tab === "bookings" && (
              <div className="space-y-4">
                {/* Filter Bar */}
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
                      <option value="pending">Pending</option>
                      <option value="accepted">Accepted</option>
                      <option value="checked_in">Checked In</option>
                      <option value="completed">Completed</option>
                      <option value="cancelled">Cancelled</option>
                      <option value="declined">Declined</option>
                      <option value="expired">Expired</option>
                    </select>
                    <select
                      value={durationFilter}
                      onChange={(e) => setDurationFilter(e.target.value as any)}
                      className="text-xs font-semibold"
                    >
                      <option value="all">All Durations</option>
                      <option value="30m">30 min · ₹99</option>
                      <option value="1h">1 hr · ₹199</option>
                      <option value="2h">2 hrs · ₹449</option>
                    </select>
                    <select
                      value={cityFilter}
                      onChange={(e) => setCityFilter(e.target.value as any)}
                      className="text-xs font-semibold"
                    >
                      <option value="all">All NCR Cities</option>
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

                {/* Pending Booking Requests Inbox */}
                {metrics.pendingBookings > 0 && (
                  <div className="bg-amber-50/90 border border-amber-300 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-[#0A2EB8]" />
                        <h4 className="font-serif text-base sm:text-lg font-bold text-[#0B1230]">
                          Pending Booking Queue ({metrics.pendingBookings})
                        </h4>
                      </div>
                      <span className="text-[11px] font-bold text-[#0A2EB8]">
                        Automated in-app Partner workflow · Admin override available
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {bookings
                        .filter((b) => b.status === "pending")
                        .map((b) => {
                          const waBody = `Hi ${b.seekerName}, confirming your Happy Hangouts request: ${b.partnerName} for ${b.experienceTitle} (${b.durationLabel} · ₹${b.chargedPriceInr}) on ${b.dayLabel} at ${b.startHour}, Venue: ${b.venue}. Happy Key PIN: ${b.happyKeyPin}.`;
                          return (
                            <div
                              key={b.bookingId}
                              className="bg-white border border-amber-300/80 rounded-xl p-4 space-y-2.5 text-xs"
                            >
                              <p className="font-bold text-[#0B1230] leading-snug">
                                <span className="text-[#0A2EB8]">{b.seekerName}</span> (+91{" "}
                                {b.seekerPhone}) wants to hire{" "}
                                <span className="text-[#0A2EB8]">{b.partnerName}</span>
                              </p>
                              <div className="text-[11px] text-[#0B1230]/80 space-y-0.5">
                                <p>
                                  <strong>Activity:</strong> {b.experienceTitle}
                                  {b.womenOnly ? " · Women-Only" : ""}
                                </p>
                                <p>
                                  <strong>Time Period:</strong> {b.dayLabel} · {b.startHour} (
                                  {b.durationLabel} · ₹{b.chargedPriceInr})
                                </p>
                                <p>
                                  <strong>Location:</strong> {b.venue}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => updateBookingStatus(b.bookingId, "accepted")}
                                  className="px-3 py-1.5 rounded-lg bg-[#19C37D] text-[#0B1230] font-bold cursor-pointer"
                                >
                                  Confirm Spot
                                </button>
                                <a
                                  href={`https://wa.me/91${b.seekerPhone}?text=${encodeURIComponent(waBody)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-[#FFC83D] text-[#0B1230] font-bold inline-flex items-center gap-1"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  WhatsApp Seeker
                                </a>
                                <button
                                  type="button"
                                  onClick={() => updateBookingStatus(b.bookingId, "declined")}
                                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-100 text-[#0B1230] font-semibold cursor-pointer"
                                >
                                  Decline
                                </button>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                )}

                {/* Bookings Table */}
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                  {filteredBookings.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#0B1230]/65">
                      No booking records match the current filters yet. Whenever a visitor signs up and sends a booking request, it appears here in real time.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 text-[#0B1230]/70 font-bold">
                            <th className="py-3 px-4">Seeker</th>
                            <th className="py-3 px-4">Experience &amp; Venue</th>
                            <th className="py-3 px-4">Hangout Partner</th>
                            <th className="py-3 px-4">Slot &amp; Cutoff</th>
                            <th className="py-3 px-4">Pricing / 90-10</th>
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
                                {b.womenOnly && (
                                  <span className="text-[10px] font-extrabold text-[#011C92] block mt-0.5">
                                    Women-Only Cohort
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-semibold text-[#0B1230]">{b.partnerName}</p>
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-semibold text-[#0B1230]">{b.dayLabel}</p>
                                <p className="text-[11px] text-[#0B1230]/65">
                                  {b.startHour} · 2h Prior Ack
                                </p>
                              </td>
                              <td className="py-3 px-4 tabular-nums">
                                <p className="font-bold text-[#0A2EB8]">
                                  ₹{b.chargedPriceInr} · {b.durationLabel}
                                </p>
                                <p className="text-[11px] text-[#0B1230]/65">
                                  Host ₹{b.partnerPayoutInr} / Fee ₹{b.platformFeeInr}
                                </p>
                              </td>
                              <td className="py-3 px-4 font-mono font-bold text-[#0B1230] tabular-nums">
                                {b.happyKeyPin}
                              </td>
                              <td className="py-3 px-4 font-bold uppercase text-[11px]">
                                {b.status}
                              </td>
                              <td className="py-3 px-4 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <select
                                    value={b.status}
                                    onChange={(e) =>
                                      updateBookingStatus(
                                        b.bookingId,
                                        e.target.value as BookingStatus
                                      )
                                    }
                                    className="text-[11px] py-1 px-2 border border-[#0A2EB8]/25 rounded-lg bg-white"
                                  >
                                    <option value="pending">pending</option>
                                    <option value="accepted">accepted</option>
                                    <option value="checked_in">checked_in</option>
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

                {/* Selected Booking Inspector */}
                {selectedBooking && (
                  <div className="bg-white border border-[#0A2EB8]/25 rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-serif text-lg font-bold text-[#0B1230]">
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
                        <p>Gender: {selectedBooking.seekerGender}</p>
                      </div>
                      <div className="bg-[#F3F7FF] p-3.5 rounded-xl space-y-1">
                        <span className="font-bold text-[#0A2EB8] block">Experience &amp; Partner</span>
                        <p className="font-bold">{selectedBooking.experienceTitle}</p>
                        <p>Partner: {selectedBooking.partnerName}</p>
                        <p>Venue: {selectedBooking.venue}</p>
                        <p>
                          {selectedBooking.dayLabel} · {selectedBooking.startHour}
                        </p>
                      </div>
                      <div className="bg-[#F3F7FF] p-3.5 rounded-xl space-y-1 tabular-nums">
                        <span className="font-bold text-[#0A2EB8] block">Ledger &amp; Pin</span>
                        <p>
                          Charged: ₹{selectedBooking.chargedPriceInr} (Standard ₹
                          {selectedBooking.standardPriceInr})
                        </p>
                        <p>
                          Partner Payout: ₹{selectedBooking.partnerPayoutInr} · Platform Fee: ₹
                          {selectedBooking.platformFeeInr}
                        </p>
                        <p className="font-mono font-bold">
                          Happy Key PIN: {selectedBooking.happyKeyPin}
                        </p>
                        {selectedBooking.cancelReason && (
                          <p className="text-rose-700">
                            Cancel Reason: {selectedBooking.cancelReason}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: HANGOUT PARTNERS & KYC APPROVAL */}
            {tab === "partners" && (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                {partners.length === 0 && canonicalPartners.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#0B1230]/65">
                    No Hangout Partner applications in Firestore yet. Users who apply in the Partner Portal appear here for KYC verification &amp; payout tracking.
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
                          <th className="py-3 px-4">Verification Status</th>
                          <th className="py-3 px-4 text-right">Admin Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(canonicalPartners.length > 0
                          ? canonicalPartners.map((cp) => ({
                              partnerId: cp.partnerId,
                              displayName: cp.displayName,
                              gender: cp.gender,
                              rating: cp.ratingAvg,
                              sessions: cp.completedCount,
                              city: cp.city,
                              hubsText: cp.hubs.join(", "),
                              activitiesText: cp.activities.join(" · "),
                              ratesText: `₹${cp.pricing30mInr} / ₹${cp.pricing1hInr} / ₹${cp.pricing2hInr}`,
                              docCount: kycDocCounts[cp.partnerId] ?? 0,
                              status: cp.verificationStatus,
                              isLive: cp.isActive,
                            }))
                          : partners.map((p) => ({
                              partnerId: p.partnerId,
                              displayName: p.displayName,
                              gender: p.gender,
                              rating: p.rating,
                              sessions: p.totalSessions,
                              city: p.city,
                              hubsText: p.hub,
                              activitiesText: p.experienceTitle,
                              ratesText: "₹99 / ₹199 / ₹449",
                              docCount: 0,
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
                              {row.docCount > 0
                                ? `${row.docCount} private file(s)`
                                : "No files uploaded"}
                            </td>
                            <td className="py-3 px-4 font-bold uppercase text-[11px]">
                              {row.status} · {row.isLive ? "Active" : "Offline"}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdatePartnerKyc(row.partnerId, "verified", true)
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
                                    handleUpdatePartnerKyc(row.partnerId, "suspended", false)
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
            )}

            {/* TAB 3: REGISTERED USERS & SEEKERS */}
            {tab === "users" && (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                {users.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#0B1230]/65">
                    No member profiles recorded yet.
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
                        {users.map((u) => (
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
                                {u.emergencyContact ? `SOS: +91 ${u.emergencyContact}` : "SOS: Not submitted yet"}
                              </p>
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold">{u.city}</p>
                              <p className="text-[11px] text-[#0B1230]/65">{u.preferredHub}</p>
                            </td>
                            <td className="py-3 px-4 tabular-nums">
                              {u.govtIdLast4 && u.govtIdType
                                ? `${u.govtIdType} · ****${u.govtIdLast4}`
                                : "KYC not started"}
                            </td>
                            <td className="py-3 px-4 font-bold text-[11px]">
                              {u.kycVerified
                                ? "Verified & Live ✓"
                                : u.govtIdLast4
                                ? "Pending KYC Review"
                                : "Profile Created · KYC Pending"} ·{" "}
                              {u.suspended ? "Suspended" : "Active"}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleToggleUserKyc(u.uid, u.kycVerified)}
                                  className="px-2.5 py-1 rounded-lg bg-[#F3F7FF] border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold cursor-pointer"
                                >
                                  {u.kycVerified ? "Unverify" : "Approve & Go Live"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleUserSuspended(u.uid, u.suspended)
                                  }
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
            )}

            {/* TAB 4: COMMUNITY SAFETY REPORTS */}
            {tab === "reports" && (
              <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl overflow-hidden">
                {reports.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Flag className="w-7 h-7 text-[#0A2EB8]/40 mx-auto" />
                    <p className="text-sm font-semibold text-[#0B1230]">
                      No Safety Reports Logged Yet
                    </p>
                    <p className="text-xs text-[#0B1230]/65 max-w-md mx-auto">
                      When signed-in members click &quot;Report&quot; on an experience card to flag inappropriate or unsafe content, it appears here in real time for review.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 text-[#0B1230]/70 font-bold">
                          <th className="py-3 px-4">Experience Flagged</th>
                          <th className="py-3 px-4">Reason &amp; Details</th>
                          <th className="py-3 px-4">Reporter</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Moderation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {reports.map((rep) => (
                          <tr key={rep.reportId} className="hover:bg-[#F3F7FF]/50">
                            <td className="py-3 px-4 max-w-[220px]">
                              <p className="font-bold text-[#0B1230] truncate">
                                {rep.experienceTitle}
                              </p>
                              <p className="text-[11px] text-[#0B1230]/65">
                                Host: {rep.partnerName} · {rep.city}
                              </p>
                            </td>
                            <td className="py-3 px-4 max-w-[260px]">
                              <p className="font-semibold text-rose-700">
                                {REPORT_REASON_LABELS[rep.reason]}
                              </p>
                              {rep.details && (
                                <p className="text-[11px] text-[#0B1230]/75 mt-0.5 line-clamp-2">
                                  {rep.details}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <p className="font-semibold text-[#0B1230]">{rep.reporterName}</p>
                              <p className="text-[11px] text-[#0B1230]/65">{rep.reporterEmail}</p>
                            </td>
                            <td className="py-3 px-4 font-bold uppercase text-[11px]">
                              {rep.status}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <select
                                value={rep.status}
                                onChange={(e) =>
                                  updateContentReportStatus(
                                    rep.reportId,
                                    e.target.value as ReportStatus
                                  )
                                }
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
            )}

            {/* TAB 5: PRICING & SAFETY RULES AUDIT */}
            {tab === "rules" && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-6 space-y-3">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0A2EB8]">
                    <IndianRupee className="w-4 h-4" />
                    <span>Fixed Pricing &amp; Internal 10% Commission</span>
                  </div>
                  <div className="space-y-2 text-xs tabular-nums">
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span>30 Min Hangout (Affordable Starter)</span>
                      <span className="font-bold">₹99 total · ₹89 partner · ₹10 commission (10%)</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span>1 Hour Hangout (Popular)</span>
                      <span className="font-bold">₹199 total · ₹179 partner · ₹20 commission (10%)</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-100">
                      <span>2 Hours Hangout (Extended)</span>
                      <span className="font-bold">₹449 total · ₹404 partner · ₹45 commission (10%)</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span>Process Mode</span>
                      <span className="font-bold text-[#0A2EB8]">Automated slot locking &amp; in-app booking workflow</span>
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
                      <span>
                        <strong>Minimum 2-Hour Advance Notice:</strong> Seekers must request at least 2 hours prior (e.g. by 3:00 PM for 5:00 PM start).
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>Cancellation Policy:</strong> You can&apos;t cancel last hour (1-hour lock prior to hangout start).
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Ban className="w-4 h-4 text-[#0A2EB8] shrink-0 mt-0.5" />
                      <span>
                        <strong>Optional Women-Only Preference:</strong> Female seekers can book any partner (Standard Open) or optionally pick Women-Only (`seekerGender == &apos;female&apos;`).
                      </span>
                    </li>
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
