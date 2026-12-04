import React, { useEffect, useState } from "react";
import {
  Award,
  Briefcase,
  CheckCircle2,
  FileText,
  LayoutDashboard,
  LogOut,
  Receipt,
  ShieldCheck,
  Sparkles,
  Upload,
  User as UserIcon,
} from "lucide-react";
import { GovtIdType, UserGender, useAuth } from "../contexts/AuthContext";
import { uploadKycDocument } from "../lib/storage";
import { PaymentRecord } from "../lib/payments";
import { NotificationRecord } from "../lib/notifications";
import NotificationsCenter from "./NotificationsCenter";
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

interface SeekerProfileTabProps {
  payments: PaymentRecord[];
  notifications: NotificationRecord[];
  onOpenAuth: (mode: "signin" | "signup", defaultRole?: "seeker" | "partner") => void;
  onOpenPartnerPortal: () => void;
  onSwitchRole?: () => void;
  isolatedSeekerMode?: boolean;
  onOpenAdminPortal?: () => void;
}

export default function SeekerProfileTab({
  payments,
  notifications,
  onOpenAuth,
  onOpenPartnerPortal,
  onSwitchRole,
  isolatedSeekerMode = false,
  onOpenAdminPortal,
}: SeekerProfileTabProps) {
  const {
    firebaseUser,
    userProfile,
    isAdmin,
    saveProfileAfterAuth,
    submitPostProfileKyc,
    logout,
  } = useAuth();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<UserGender>("female");
  const [city, setCity] = useState<"Gurugram" | "Delhi">("Gurugram");
  const [preferredHub, setPreferredHub] = useState("Sector 29 Courts");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const [govtIdType, setGovtIdType] = useState<GovtIdType>("Aadhaar");
  const [govtIdLast4, setGovtIdLast4] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [kycDocPath, setKycDocPath] = useState("");
  const [uploadingKyc, setUploadingKyc] = useState(false);
  const [savingKyc, setSavingKyc] = useState(false);
  const [kycMsg, setKycMsg] = useState<string | null>(null);
  const [sectionTab, setSectionTab] = useState<"account" | "activity">("account");

  useEffect(() => {
    if (!userProfile) return;
    setName(userProfile.name || "");
    setPhone(userProfile.phone || "");
    setGender(userProfile.gender || "female");
    setCity(userProfile.city || "Gurugram");
    setPreferredHub(userProfile.preferredHub || "Sector 29 Courts");
    setGovtIdType(userProfile.govtIdType || "Aadhaar");
    setGovtIdLast4(userProfile.govtIdLast4 || "");
    setEmergencyContact(userProfile.emergencyContact || "");
    setKycDocPath(userProfile.kycDocPath || "");
  }, [userProfile]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setProfileMsg(null);
    setSavingProfile(true);
    audio.playClick();
    try {
      await saveProfileAfterAuth(firebaseUser, {
        role: userProfile?.role || "seeker",
        name: name.trim(),
        email: firebaseUser.email || userProfile?.email || "",
        phone: phone.replace(/\D/g, "").slice(-10),
        gender,
        city,
        preferredHub,
        interests: userProfile?.interests || ["Running buddy"],
      });
      audio.playSuccess();
      setProfileMsg("Profile saved cleanly!");
    } catch (err: any) {
      setProfileMsg(err?.message || "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleUploadKyc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !firebaseUser) return;
    setUploadingKyc(true);
    setKycMsg(null);
    try {
      const res = await uploadKycDocument(file, "seeker_kyc");
      setKycDocPath(res.storagePath);
      audio.playSuccess();
      setKycMsg("Document uploaded privately. Tap Submit KYC below to save.");
    } catch (err: any) {
      setKycMsg(err?.message || "Upload failed.");
    } finally {
      setUploadingKyc(false);
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setKycMsg(null);
    if (!/^\d{4}$/.test(govtIdLast4)) {
      setKycMsg("Enter exactly the last 4 digits of your Govt ID.");
      return;
    }
    const cleanEmg = emergencyContact.replace(/\D/g, "").slice(-10);
    if (cleanEmg.length < 10) {
      setKycMsg("Enter a valid 10-digit emergency contact number.");
      return;
    }
    setSavingKyc(true);
    audio.playClick();
    try {
      await submitPostProfileKyc(firebaseUser, {
        govtIdType,
        govtIdLast4,
        emergencyContact: cleanEmg,
        kycDocPath: kycDocPath || undefined,
      });
      audio.playSuccess();
      setKycMsg("KYC details submitted cleanly for verification.");
    } catch (err: any) {
      setKycMsg(err?.message || "Could not submit KYC.");
    } finally {
      setSavingKyc(false);
    }
  };

  if (!firebaseUser) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-8 text-center space-y-4 shadow-xs">
          <div className="w-16 h-16 rounded-3xl bg-[#F3F7FF] text-[#0A2EB8] flex items-center justify-center mx-auto">
            <UserIcon className="w-8 h-8" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-extrabold text-[#0B1230]">
              Your Happy Hangouts Profile
            </h1>
            <p className="text-xs sm:text-sm text-[#475569] max-w-md mx-auto">
              Sign in or create your profile to manage KYC verification, Blue Points rewards, receipts, or apply as a Hangout Partner.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onOpenAuth("signin", "seeker")}
              className="btn text-xs sm:text-sm"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth("signup", "seeker")}
              className="btn outline text-xs sm:text-sm"
            >
              Create Account
            </button>
          </div>
        </div>

        {/* Partner Switch Card (hidden in isolated Seeker mode to keep roles clean) */}
        {isolatedSeekerMode && onSwitchRole ? (
          <div className="rounded-3xl bg-white border border-[#0A2EB8]/15 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#475569]">
              Want to host activities instead? Switch role anytime — one KYC covers both modes.
            </p>
            <button
              type="button"
              onClick={onSwitchRole}
              className="min-h-[42px] px-4 py-2 rounded-full border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold text-xs cursor-pointer shrink-0 hover:bg-[#F3F7FF]"
            >
              Switch Role →
            </button>
          </div>
        ) : (
          <div className="rounded-3xl bg-gradient-to-br from-[#011C92] to-[#0A2EB8] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFC83D]">
                Earn Hosting Experiences
              </p>
              <h2 className="font-display text-xl font-extrabold">
                Become a Verified Hangout Partner
              </h2>
              <p className="text-xs text-white/80">
                Take home 90% per hangout — starting from ₹179 (30m min) to ₹584+ (2h upgrades) with Blue Light safety protection.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPartnerPortal}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-xs cursor-pointer shrink-0"
            >
              Open Partner Portal →
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-5 sm:px-8 py-8 space-y-8">
      {/* Clean Minimalist Profile Header */}
      <section className="rounded-3xl bg-white border border-[#0B1230]/8 p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 overflow-hidden flex items-center justify-center shrink-0">
            {firebaseUser.photoURL ? (
              <img
                src={firebaseUser.photoURL}
                alt={userProfile?.name || "Member"}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-xl font-extrabold text-[#0A2EB8]">
                {(userProfile?.name || firebaseUser.email || "H")[0].toUpperCase()}
              </span>
            )}
          </div>
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1230] truncate">
              {userProfile?.name || firebaseUser.displayName || "Happy Hangouts Member"}
            </h1>
            <p className="text-xs text-[#475569] truncate">
              {userProfile?.city || "NCR"} · {userProfile?.bluePoints || 0} Blue Points ·{" "}
              {userProfile?.kycVerified
                ? "KYC Verified"
                : userProfile?.govtIdLast4
                ? "KYC Pending"
                : "KYC Not Started"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {isolatedSeekerMode && onSwitchRole ? (
            <button
              type="button"
              onClick={onSwitchRole}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#F3F7FF] hover:bg-blue-100/70 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Switch Role</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPartnerPortal}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#F3F7FF] hover:bg-blue-100/70 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Partner Portal</span>
            </button>
          )}

          {isAdmin && onOpenAdminPortal && (
            <button
              type="button"
              onClick={onOpenAdminPortal}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#FFC83D] text-[#0B1230] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span>Admin</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => logout()}
            className="min-h-[40px] px-3.5 py-2 rounded-full border border-[#0B1230]/12 hover:bg-rose-50 hover:text-rose-700 text-[#475569] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </section>

      {/* Clean Segmented Switch */}
      <div className="inline-flex gap-1 bg-white border border-[#0B1230]/8 p-1 rounded-full">
        <button
          type="button"
          onClick={() => setSectionTab("account")}
          className={`min-h-[38px] px-5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
            sectionTab === "account"
              ? "bg-[#0B1230] text-white"
              : "text-[#475569] hover:text-[#0B1230]"
          }`}
        >
          Account &amp; KYC
        </button>
        <button
          type="button"
          onClick={() => setSectionTab("activity")}
          className={`min-h-[38px] px-5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
            sectionTab === "activity"
              ? "bg-[#0B1230] text-white"
              : "text-[#475569] hover:text-[#0B1230]"
          }`}
        >
          Alerts &amp; Receipts
        </button>
      </div>

      {sectionTab === "account" && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 items-start">
        {/* Editable Profile Details */}
        <section className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F3F7FF] text-[#0A2EB8] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#0B1230]">
                Member Profile
              </h2>
              <p className="text-xs text-[#475569]">
                Your public meetup name, city, and preferred public hub
              </p>
            </div>
          </div>

          {profileMsg && (
            <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/20 text-xs font-semibold text-[#0B1230]">
              {profileMsg}
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold block mb-1">Full Name *</span>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full"
              />
            </label>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs font-semibold block mb-1">WhatsApp (+91) *</span>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) =>
                    setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))
                  }
                  className="w-full tabular-nums"
                />
              </label>

              <label className="block">
                <span className="text-xs font-semibold block mb-1">Gender *</span>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as UserGender)}
                  className="w-full"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs font-semibold block mb-1">NCR City</span>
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
                <span className="text-xs font-semibold block mb-1">Preferred Hub</span>
                <select
                  value={preferredHub}
                  onChange={(e) => setPreferredHub(e.target.value)}
                  className="w-full"
                >
                  {HUBS_BY_CITY[city].map((hub) => (
                    <option key={hub} value={hub}>
                      {hub}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="btn w-full text-xs"
            >
              {savingProfile ? "Saving..." : "Save Profile Changes"}
            </button>
          </form>
        </section>

        {/* Post-Profile KYC Verification */}
        <section className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#F3F7FF] flex items-center justify-center">
              <ShieldCheck
                className={`w-4 h-4 ${
                  userProfile?.kycVerified ? "text-[#19C37D]" : "text-[#0A2EB8]"
                }`}
              />
            </div>
            <div>
              <h2 className="font-display text-lg font-extrabold text-[#0B1230]">
                KYC Verification
              </h2>
              <p className="text-xs text-[#475569]">
                {userProfile?.kycVerified
                  ? "KYC Synced Internally ✓ (Covers Seeker & Partner)"
                  : userProfile?.govtIdLast4
                  ? "Submitted · Syncs across Seeker & Partner once approved"
                  : "Verify ID once — works for both Seeker & Partner"}
              </p>
            </div>
          </div>

          {userProfile?.kycVerified && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0" />
              <span>
                KYC Synced Internally ✓ — Your verification is valid across both Hangout Seeker and Hangout Partner roles.
              </span>
            </div>
          )}

          {kycMsg && (
            <div className="p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/20 text-xs font-semibold text-[#0B1230]">
              {kycMsg}
            </div>
          )}

          <form onSubmit={handleSubmitKyc} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-xs font-semibold block mb-1">Govt ID Type *</span>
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
                <span className="text-xs font-semibold block mb-1">Last 4 Digits *</span>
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
              <span className="text-xs font-semibold block mb-1">
                Emergency Contact (+91) *
              </span>
              <input
                type="tel"
                required
                value={emergencyContact}
                onChange={(e) =>
                  setEmergencyContact(
                    e.target.value.replace(/[^\d]/g, "").slice(0, 10)
                  )
                }
                placeholder="10-digit emergency number"
                className="w-full tabular-nums"
              />
            </label>

            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15">
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#0B1230]">ID Photo / PDF</p>
                <p className="text-[11px] text-[#475569] truncate">
                  {kycDocPath ? (
                    <span className="inline-flex items-center gap-1 text-[#19C37D] font-semibold">
                      <FileText className="w-3 h-3" />
                      {kycDocPath.split("/").pop()}
                    </span>
                  ) : (
                    "Private encrypted upload"
                  )}
                </p>
              </div>
              <label className="min-h-[38px] px-3 py-1.5 rounded-full bg-white border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingKyc ? "Uploading..." : kycDocPath ? "Replace" : "Upload"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleUploadKyc}
                  disabled={uploadingKyc}
                  className="sr-only"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={savingKyc || uploadingKyc}
              className="w-full min-h-[44px] px-4 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] disabled:opacity-60 text-white font-bold text-xs cursor-pointer"
            >
              {savingKyc
                ? "Submitting KYC..."
                : userProfile?.govtIdLast4
                ? "Update KYC Details"
                : "Submit KYC Verification"}
            </button>
          </form>
        </section>
      </div>
      )}

      {/* Notifications + Payment Receipts */}
      {sectionTab === "activity" && (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-7 items-start">
        <NotificationsCenter
          notifications={notifications}
          title="Recent Notifications"
        />

        <section className="bg-white border border-[#0B1230]/8 rounded-3xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#0B1230] flex items-center gap-2">
              <Receipt className="w-4 h-4 text-[#0A2EB8]" />
              <span>Payment History ({payments.length})</span>
            </h2>
            <p className="text-xs text-[#475569]">
              Verified checkout receipts and refund statuses
            </p>
          </div>

          {payments.length === 0 ? (
            <p className="text-xs text-[#475569]">
              Your verified payment receipts will appear here after your first hangout checkout.
            </p>
          ) : (
            <>
              <div className="md:hidden space-y-2.5">
                {payments.map((p) => (
                  <div
                    key={p.paymentId}
                    className="p-3.5 rounded-2xl bg-[#F9FBFF] border border-[#0A2EB8]/12 space-y-1.5 text-xs tabular-nums"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-bold text-[#0B1230] truncate">
                        {p.bookingId}
                      </span>
                      <span className="font-display text-sm font-extrabold text-[#0B1230] shrink-0">
                        ₹{p.amountInr}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-mono text-[#475569] truncate">
                        {p.gatewayPaymentId || p.gatewayOrderId}
                      </span>
                      <span className="font-extrabold uppercase text-[#0A2EB8] shrink-0">
                        {p.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs tabular-nums">
                  <thead>
                    <tr className="bg-[#F3F7FF] border-b border-[#0A2EB8]/15 font-bold text-[#0B1230]/75">
                      <th className="py-2.5 px-3">Booking</th>
                      <th className="py-2.5 px-3">Gateway Ref</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.map((p) => (
                      <tr key={p.paymentId}>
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
            </>
          )}
        </section>
      </div>
      )}
    </div>
  );
}
