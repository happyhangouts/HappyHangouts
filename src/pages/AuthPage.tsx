import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  FileText,
  KeyRound,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserCheck,
} from "lucide-react";
import {
  ActivityCategoryId,
  GovtIdType,
  ProfileFormSubmission,
  UserGender,
  UserRole,
  useAuth,
} from "../contexts/AuthContext";
import { uploadKycDocument } from "../lib/storage";
import HappyHangoutsLogo from "../components/HappyHangoutsLogo";
import { audio } from "../utils/audio";

const ACTIVITIES_LIST: { id: ActivityCategoryId; label: string; slot: string }[] = [
  { id: "running", label: "Running buddy", slot: "Weekday mornings" },
  { id: "rackets", label: "Pickleball or badminton", slot: "Weekday evenings" },
  { id: "hike", label: "Weekend hike", slot: "Saturday morning" },
  { id: "games_cafe", label: "Chess or board games at a café", slot: "Saturday evening" },
  { id: "photowalk", label: "Photo walk", slot: "Sunday morning" },
];

const HUB_CHOICES: Record<"Gurugram" | "Delhi", string[]> = {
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

type AuthTab = "signin" | "signup" | "reset" | "admin_invite";

export default function AuthPage() {
  const {
    firebaseUser,
    userProfile,
    isEmailVerified,
    isAdmin,
    effectiveRole,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    sendPasswordReset,
    verifyAdminInviteCode,
    saveProfileAfterAuth,
    submitPostProfileKyc,
    logout,
  } = useAuth();

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const redirectTo = searchParams.get("redirect");
  const initialTabParam = searchParams.get("tab");
  const initialRoleParam = searchParams.get("role");

  const [tab, setTab] = useState<AuthTab>(
    initialTabParam === "signup"
      ? "signup"
      : initialTabParam === "reset"
      ? "reset"
      : initialTabParam === "admin_invite"
      ? "admin_invite"
      : "signin"
  );

  // Auth credentials
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [resetEmail, setResetEmail] = useState("");
  const [inviteCode, setInviteCode] = useState("");

  // Profile creation fields (Step 1)
  const [role, setRole] = useState<UserRole>(
    initialRoleParam === "partner" ? "partner" : "seeker"
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<UserGender>("female");
  const [city, setCity] = useState<"Gurugram" | "Delhi">("Gurugram");
  const [preferredHub, setPreferredHub] = useState("Sector 29 Courts");
  const [interests, setInterests] = useState<string[]>([
    "Running buddy",
    "Pickleball or badminton",
  ]);
  const [partnerCategory, setPartnerCategory] = useState<ActivityCategoryId>("rackets");
  const [partnerExpTitle, setPartnerExpTitle] = useState("After-Work Doubles Badminton Smash");
  const [partnerBio, setPartnerBio] = useState("");
  const [partnerUpi, setPartnerUpi] = useState("");
  const [partnerSlots, setPartnerSlots] = useState<string[]>([
    "Weekday evenings",
    "Saturday morning",
  ]);

  // Post-profile KYC fields (only started after profile creation)
  const [showPostProfileKyc, setShowPostProfileKyc] = useState(false);
  const [govtIdType, setGovtIdType] = useState<GovtIdType>("Aadhaar");
  const [govtIdLast4, setGovtIdLast4] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [kycDocPath, setKycDocPath] = useState<string | undefined>(undefined);
  const [uploadingKyc, setUploadingKyc] = useState(false);

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (firebaseUser) {
      if (firebaseUser.displayName && !fullName) setFullName(firebaseUser.displayName);
      if (firebaseUser.email && !authEmail) setAuthEmail(firebaseUser.email);
    }
  }, [firebaseUser, fullName, authEmail]);

  const navigatePostAuth = (targetOverride?: string) => {
    if (targetOverride && targetOverride.startsWith("/")) {
      navigate(targetOverride);
      return;
    }
    if (isAdmin) {
      navigate("/admin");
    } else if (role === "partner" || effectiveRole === "partner") {
      navigate("/partner");
    } else {
      navigate("/seeker");
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    audio.playClick();
    try {
      const res = await signInWithGoogle();
      if (res.hasProfile) {
        audio.playSuccess();
        navigatePostAuth(redirectTo || undefined);
      } else {
        setNotice("Google account connected! Complete your verified member profile below.");
      }
    } catch (err: any) {
      setError(err?.message || "Google sign-in could not complete.");
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    audio.playClick();
    try {
      const res = await signInWithEmail({ email: authEmail, password: authPassword });
      if (!res.emailVerified) {
        setNotice("Please verify your email address from the inbox link we sent to unlock your account.");
      } else if (res.hasProfile) {
        audio.playSuccess();
        navigatePostAuth(redirectTo || undefined);
      } else {
        setNotice("Signed in! Complete your safety & profile details below to continue.");
      }
    } catch (err: any) {
      const code = String(err?.code || err?.message || "");
      if (code.includes("invalid-credential") || code.includes("wrong-password")) {
        setError("Incorrect email or password. Use 'Forgot Password' if you need a reset.");
      } else if (code.includes("operation-not-allowed")) {
        setError("Email/Password sign-in must be enabled in Firebase Console (Authentication → Sign-in method), or use Google Sign-In.");
      } else {
        setError(err?.message || "Sign-in failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (authPassword.length < 8) {
      setError("Please choose a password with at least 8 characters.");
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    audio.playClick();
    try {
      await registerWithEmail({
        email: authEmail,
        password: authPassword,
        displayName: authName,
      });
      setFullName(authName);
      audio.playSuccess();
      setNotice(
        `Account created! A verification link has been sent to ${authEmail}. Please verify your email, then complete your profile.`
      );
    } catch (err: any) {
      const code = String(err?.code || err?.message || "");
      if (code.includes("email-already-in-use")) {
        setError("An account with this email already exists. Switch to Sign In.");
      } else if (code.includes("operation-not-allowed")) {
        setError("Email/Password provider is not enabled yet in Firebase Console (Authentication → Sign-in method). You can use Google Sign-In in the meantime.");
      } else {
        setError(err?.message || "Registration could not complete.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    audio.playClick();
    try {
      await sendPasswordReset(resetEmail);
      audio.playSuccess();
      setNotice(`Password reset link sent to ${resetEmail}. Check your inbox and spam folder.`);
    } catch (err: any) {
      setError(err?.message || "Could not send password reset email.");
    } finally {
      setBusy(false);
    }
  };

  const handleAdminInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await verifyAdminInviteCode(inviteCode);
      audio.playSuccess();
      navigate("/admin");
    } catch (err: any) {
      setError(err?.message || "Invalid invitation code.");
    } finally {
      setBusy(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setNotice(null);

    const cleanPhone = phone.replace(/\D/g, "");
    if (fullName.trim().length < 2) return setError("Please enter your full name.");
    if (cleanPhone.length < 10) return setError("Please enter a valid 10-digit WhatsApp number.");
    if (role === "partner" && (!partnerUpi.includes("@") || partnerExpTitle.trim().length < 4)) {
      return setError("Partners must provide an experience title and valid UPI ID.");
    }

    setBusy(true);
    try {
      const submission: ProfileFormSubmission = {
        role,
        name: fullName.trim(),
        email: firebaseUser.email || authEmail,
        phone: cleanPhone.slice(-10),
        gender,
        city,
        preferredHub,
        interests: interests.length > 0 ? interests : ["Running buddy"],
        ...(role === "partner"
          ? {
              partnerExtra: {
                activityCategory: partnerCategory,
                experienceTitle: partnerExpTitle.trim(),
                bio: partnerBio.trim() || "Verified Delhi NCR Hangout Partner hosting structured public experiences.",
                upiHandleMasked: partnerUpi.trim(),
                availableSlots: partnerSlots.length > 0 ? partnerSlots : ["Weekday evenings"],
              },
            }
          : {}),
      };
      await saveProfileAfterAuth(firebaseUser, submission);
      audio.playSuccess();
      setShowPostProfileKyc(true);
      setNotice("Profile created! Now start your KYC check below to unlock full booking access.");
    } catch (err: any) {
      setError(err?.message || "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  };

  const handleAuthKycUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setUploadingKyc(true);
    try {
      const uploaded = await uploadKycDocument(file, role === "partner" ? "partner_kyc" : "seeker_kyc");
      setKycDocPath(uploaded.storagePath);
      audio.playSuccess();
    } catch (err: any) {
      setError(err?.message || "Could not upload document. Use JPG, PNG, WebP, or PDF (max 5 MB).");
    } finally {
      setUploadingKyc(false);
      e.target.value = "";
    }
  };

  const handleCompleteKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setNotice(null);

    const cleanLast4 = govtIdLast4.replace(/\D/g, "");
    const cleanEmergency = emergencyContact.replace(/\D/g, "");
    if (cleanLast4.length !== 4) return setError("Enter the last 4 digits of your Government ID.");
    if (cleanEmergency.length < 10) return setError("Please enter a valid 10-digit emergency contact.");

    setBusy(true);
    try {
      await submitPostProfileKyc(firebaseUser, {
        govtIdType,
        govtIdLast4: cleanLast4,
        emergencyContact: cleanEmergency.slice(-10),
        kycDocPath,
      });
      audio.playSuccess();
      setShowPostProfileKyc(false);
      navigatePostAuth(redirectTo || (role === "partner" ? "/partner" : "/seeker"));
    } catch (err: any) {
      setError(err?.message || "Could not submit KYC verification.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen hh-grid-surface text-[#0B1230] flex flex-col">
      <header className="bg-white/92 backdrop-blur-md border-b border-[#0B1230]/8 sticky top-0 z-30">
        <div className="wrap h-16 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0">
            <HappyHangoutsLogo variant="header" />
          </Link>
          <Link
            to="/"
            className="text-xs sm:text-sm font-semibold text-[#0A2EB8] hover:underline underline-offset-4 decoration-2 decoration-[#FFC83D] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Marketplace</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-4 sm:p-8">
        <div className="max-w-xl w-full bg-white border border-[#0B1230]/12 rounded-3xl shadow-[0_24px_60px_-28px_rgba(1,28,146,0.3)] overflow-hidden">
          <div className="hh-dark-grid text-white px-6 py-6 border-b border-white/10">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#FFC83D] block">
              Happy Hangouts Account Portal
            </span>
            <h1 className="font-display text-2xl sm:text-[26px] font-extrabold tracking-tight mt-1">
              {firebaseUser && userProfile
                ? `Welcome back, ${userProfile.name}`
                : firebaseUser && !isEmailVerified
                ? "Verify Your Email Address"
                : firebaseUser
                ? "Complete Your Verified Profile"
                : "Sign In or Join Happy Hangouts"}
            </h1>
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            {notice && (
              <div className="p-3.5 rounded-xl bg-[#19C37D]/15 border border-[#19C37D] text-xs font-semibold text-[#0B1230] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}
            {error && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* Case A: Signed in but email not verified yet */}
            {firebaseUser && !isEmailVerified ? (
              <div className="space-y-4">
                <div className="bg-[#F3F7FF] border border-[#0A2EB8]/20 rounded-2xl p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0A2EB8]">
                    <MailCheck className="w-5 h-5" />
                    <span>Verification Required</span>
                  </div>
                  <p className="text-sm text-[#475569]">
                    Check <strong className="text-[#0B1230]">{firebaseUser.email}</strong> for your verification email. Once verified, click below to unlock your account.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setError(null);
                      const res = await refreshAuthUser();
                      setBusy(false);
                      if (!res.emailVerified) {
                        setError("Still awaiting verification click in your inbox.");
                      }
                    }}
                    className="py-3 px-4 rounded-full bg-[#FFC83D] text-[#0B1230] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className={`w-4 h-4 ${busy ? "animate-spin" : ""}`} />
                    <span>I Verified My Email</span>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      await resendVerificationEmail();
                      setBusy(false);
                      setNotice(`Sent another verification link to ${firebaseUser.email}.`);
                    }}
                    className="py-3 px-4 rounded-full border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold text-sm cursor-pointer"
                  >
                    Resend Link
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => logout()}
                  className="w-full text-xs font-semibold text-[#475569] hover:text-rose-700 cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : firebaseUser && !userProfile ? (
              /* Case B: Email verified, profile not created yet (No KYC fields yet) */
              <form onSubmit={handleCompleteProfile} className="space-y-4">
                <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-3.5 text-xs flex items-center justify-between gap-2">
                  <span>
                    <span className="font-bold text-[#0A2EB8]">Verified Email:</span>{" "}
                    <span className="font-semibold">{firebaseUser.email}</span>
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0" />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole("seeker")}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer ${
                      role === "seeker"
                        ? "border-[#0A2EB8] bg-[#0A2EB8] text-white"
                        : "border-[#0A2EB8]/15 bg-white text-[#0B1230]"
                    }`}
                  >
                    <span className="text-xs font-extrabold block">Hangout Seeker</span>
                    <span className={`text-[11px] block mt-0.5 ${role === "seeker" ? "text-white/85" : "text-[#475569]"}`}>
                      Book verified sessions
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("partner")}
                    className={`p-3 rounded-2xl border-2 text-left cursor-pointer ${
                      role === "partner"
                        ? "border-[#0A2EB8] bg-[#0A2EB8] text-white"
                        : "border-[#0A2EB8]/15 bg-white text-[#0B1230]"
                    }`}
                  >
                    <span className="text-xs font-extrabold block">Apply as Partner</span>
                    <span className={`text-[11px] block mt-0.5 ${role === "partner" ? "text-white/85" : "text-[#475569]"}`}>
                      Pending Admin approval
                    </span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">Full Name *</span>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">WhatsApp (+91) *</span>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
                      placeholder="10-digit number"
                      className="w-full"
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
                      <option value="other">Other / Non-binary</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">NCR City *</span>
                    <select
                      value={city}
                      onChange={(e) => {
                        const nextCity = e.target.value as "Gurugram" | "Delhi";
                        setCity(nextCity);
                        setPreferredHub(HUB_CHOICES[nextCity][0]);
                      }}
                      className="w-full"
                    >
                      <option value="Gurugram">Gurugram</option>
                      <option value="Delhi">Delhi</option>
                    </select>
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-semibold block mb-1">Preferred Public Hub *</span>
                    <select
                      value={preferredHub}
                      onChange={(e) => setPreferredHub(e.target.value)}
                      className="w-full"
                    >
                      {HUB_CHOICES[city].map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div>
                  <span className="text-xs font-semibold block mb-1.5">Activities &amp; Interests</span>
                  <div className="flex flex-wrap gap-1.5">
                    {ACTIVITIES_LIST.map((act) => {
                      const active = interests.includes(act.label);
                      return (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() =>
                            setInterests((prev) =>
                              prev.includes(act.label)
                                ? prev.filter((x) => x !== act.label)
                                : [...prev, act.label].slice(0, 5)
                            )
                          }
                          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer ${
                            active
                              ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                              : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15"
                          }`}
                        >
                          {active && <Check className="w-3 h-3 inline mr-1" />}
                          {act.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {role === "partner" && (
                  <div className="bg-[#F3F7FF] border border-[#0A2EB8]/20 rounded-2xl p-4 space-y-3">
                    <p className="text-xs font-bold text-[#0A2EB8]">
                      Partner Application Details (Remains Pending Until Admin Approval)
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block">
                        <span className="text-xs font-semibold block mb-1">Primary Category *</span>
                        <select
                          value={partnerCategory}
                          onChange={(e) => setPartnerCategory(e.target.value as ActivityCategoryId)}
                          className="w-full"
                        >
                          {ACTIVITIES_LIST.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-xs font-semibold block mb-1">Payout UPI ID *</span>
                        <input
                          type="text"
                          required
                          value={partnerUpi}
                          onChange={(e) => setPartnerUpi(e.target.value)}
                          placeholder="name@okicici"
                          className="w-full"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="text-xs font-semibold block mb-1">Experience Title *</span>
                        <input
                          type="text"
                          required
                          value={partnerExpTitle}
                          onChange={(e) => setPartnerExpTitle(e.target.value)}
                          className="w-full"
                        />
                      </label>
                      <label className="block sm:col-span-2">
                        <span className="text-xs font-semibold block mb-1">Short Host Bio</span>
                        <input
                          type="text"
                          value={partnerBio}
                          onChange={(e) => setPartnerBio(e.target.value)}
                          placeholder="Tell seekers about your experience hosting this activity"
                          className="w-full"
                        />
                      </label>
                    </div>
                  </div>
                )}

                <p className="text-xs text-[#475569] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0" />
                  <span>KYC verification starts cleanly right after your profile is saved.</span>
                </p>

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn flex-1"
                  >
                    {busy ? "Creating Profile..." : "Create Profile & Start KYC →"}
                  </button>
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="text-xs font-semibold text-[#475569] hover:text-rose-700 cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </form>
            ) : firebaseUser && userProfile && showPostProfileKyc ? (
              /* Case B2: Profile created — Start KYC step immediately after */
              <form onSubmit={handleCompleteKyc} className="space-y-4">
                <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-1">
                  <p className="text-xs font-bold text-[#19C37D] uppercase tracking-wider">
                    Profile Created · KYC Step
                  </p>
                  <p className="text-base font-bold text-[#0B1230]">
                    Start KYC Verification for {userProfile.name}
                  </p>
                  <p className="text-xs text-[#475569]">
                    Submit your Government ID and Emergency Contact to verify your account.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">Govt ID Type *</span>
                    <select
                      value={govtIdType}
                      onChange={(e) => setGovtIdType(e.target.value as GovtIdType)}
                      className="w-full"
                    >
                      <option value="Aadhaar">Aadhaar</option>
                      <option value="PAN">PAN</option>
                      <option value="Passport">Passport</option>
                      <option value="Driving License">Driving License</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">ID Last 4 Digits *</span>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={govtIdLast4}
                      onChange={(e) => setGovtIdLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      placeholder="4829"
                      className="w-full tabular-nums"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="text-xs font-semibold block mb-1">Emergency Contact (+91) *</span>
                    <input
                      type="tel"
                      required
                      value={emergencyContact}
                      onChange={(e) => setEmergencyContact(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
                      placeholder="10-digit emergency number"
                      className="w-full tabular-nums"
                    />
                  </label>
                </div>

                <div className="border border-dashed border-[#0A2EB8]/25 rounded-2xl p-4 bg-[#F3F7FF]/50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#0B1230]">Upload ID Document (Optional now)</p>
                    <p className="text-[11px] text-[#475569]">JPG, PNG, WebP or PDF (max 5 MB)</p>
                    {kycDocPath && (
                      <p className="text-[11px] font-semibold text-[#19C37D] flex items-center gap-1 mt-1 truncate">
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{kycDocPath.split("/").pop()}</span>
                      </p>
                    )}
                  </div>
                  <label className="px-3.5 py-2 rounded-full bg-white border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingKyc ? "Uploading..." : kycDocPath ? "Uploaded ✓" : "Upload ID"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={handleAuthKycUpload}
                      disabled={uploadingKyc}
                      className="sr-only"
                    />
                  </label>
                </div>

                <div className="space-y-2">
                  <button
                    type="submit"
                    disabled={busy || uploadingKyc}
                    className="btn w-full"
                  >
                    {busy ? "Submitting KYC..." : "Submit KYC & Enter Workspace →"}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigatePostAuth(redirectTo || (role === "partner" ? "/partner" : "/seeker"))}
                    className="w-full text-xs font-semibold text-[#475569] hover:text-[#0A2EB8] cursor-pointer py-1.5"
                  >
                    Skip for now — complete KYC in Workspace
                  </button>
                </div>
              </form>
            ) : firebaseUser && userProfile ? (
              /* Case C: Fully signed in + verified + profile ready */
              <div className="space-y-4">
                <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-1">
                  <p className="text-xs font-bold text-[#0A2EB8] uppercase tracking-wider">
                    Verified Account · {isAdmin ? "Admin" : userProfile.role === "partner" ? "Hangout Partner" : "Hangout Seeker"}
                  </p>
                  <p className="text-base font-bold text-[#0B1230]">{userProfile.name}</p>
                  <p className="text-xs text-[#475569]">
                    {userProfile.email} · {userProfile.city} ·{" "}
                    {userProfile.kycVerified
                      ? "KYC Verified ✓"
                      : userProfile.govtIdLast4
                      ? "KYC Pending Review"
                      : "KYC Not Started"}
                  </p>
                </div>

                {!userProfile.kycVerified && !userProfile.govtIdLast4 && (
                  <button
                    type="button"
                    onClick={() => setShowPostProfileKyc(true)}
                    className="w-full py-2.5 px-4 rounded-full bg-[#19C37D]/15 border border-[#19C37D] text-[#0B1230] font-bold text-xs cursor-pointer"
                  >
                    Start KYC Verification Now →
                  </button>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Link
                    to="/seeker"
                    className="py-3 px-4 rounded-full bg-[#FFC83D] text-[#0B1230] font-bold text-sm text-center"
                  >
                    Seeker Workspace
                  </Link>
                  <Link
                    to="/partner"
                    className="py-3 px-4 rounded-full border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold text-sm text-center"
                  >
                    Partner Workspace
                  </Link>
                  {isAdmin && (
                    <Link
                      to="/admin"
                      className="sm:col-span-2 py-3 px-4 rounded-full bg-[#011C92] text-white font-bold text-sm text-center"
                    >
                      Open Admin Command Center
                    </Link>
                  )}
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#0B1230]/10 text-xs">
                  <button
                    type="button"
                    onClick={() => setTab("admin_invite")}
                    className="font-semibold text-[#0A2EB8] hover:underline cursor-pointer"
                  >
                    Redeem Admin Invite
                  </button>
                  <button
                    type="button"
                    onClick={() => logout()}
                    className="font-semibold text-rose-700 hover:underline cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>

                {tab === "admin_invite" && !isAdmin && (
                  <form onSubmit={handleAdminInvite} className="pt-2 space-y-2.5 border-t border-[#0B1230]/10">
                    <label className="block">
                      <span className="text-xs font-semibold block mb-1">Admin Invitation Code</span>
                      <input
                        type="password"
                        required
                        value={inviteCode}
                        onChange={(e) => setInviteCode(e.target.value)}
                        placeholder="Enter server-issued invite code"
                        className="w-full"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 rounded-full bg-[#011C92] text-white text-xs font-bold cursor-pointer"
                    >
                      Activate Admin Access
                    </button>
                  </form>
                )}
              </div>
            ) : (
              /* Case D: Signed out */
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-1.5 bg-[#F3F7FF] p-1 rounded-2xl">
                  {(
                    [
                      { id: "signin", label: "Sign In" },
                      { id: "signup", label: "Register" },
                      { id: "reset", label: "Reset Password" },
                    ] as { id: AuthTab; label: string }[]
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setTab(item.id);
                        setError(null);
                        setNotice(null);
                      }}
                      className={`py-2 px-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        tab === item.id
                          ? "bg-[#0A2EB8] text-white shadow-xs"
                          : "text-[#475569] hover:text-[#0B1230]"
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                {tab !== "reset" && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGoogleSignIn}
                      className="w-full py-3 px-5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-bold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <UserCheck className="w-4 h-4" />
                      <span>{busy ? "Authenticating..." : "Continue with Google"}</span>
                    </button>

                    <div className="flex items-center gap-3 text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
                      <div className="h-px flex-1 bg-[#0B1230]/10" />
                      <span>or with email</span>
                      <div className="h-px flex-1 bg-[#0B1230]/10" />
                    </div>
                  </>
                )}

                {tab === "signin" && (
                  <form onSubmit={handleEmailSignIn} className="space-y-3.5">
                    <label className="block">
                      <span className="text-xs font-semibold block mb-1">Email Address</span>
                      <input
                        type="email"
                        required
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold">Password</span>
                        <button
                          type="button"
                          onClick={() => setTab("reset")}
                          className="text-xs font-semibold text-[#0A2EB8] hover:underline cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <input
                        type="password"
                        required
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 px-5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-sm cursor-pointer"
                    >
                      {busy ? "Signing In..." : "Sign In with Email"}
                    </button>
                  </form>
                )}

                {tab === "signup" && (
                  <form onSubmit={handleEmailRegister} className="space-y-3.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => setRole("seeker")}
                        className={`p-3 rounded-2xl border text-left cursor-pointer ${
                          role === "seeker"
                            ? "border-[#0A2EB8] bg-[#F3F7FF]"
                            : "border-[#0B1230]/12 bg-white"
                        }`}
                      >
                        <span className="text-xs font-bold block text-[#0B1230]">Hangout Seeker</span>
                        <span className="text-[11px] text-[#475569]">Book &amp; track sessions</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setRole("partner")}
                        className={`p-3 rounded-2xl border text-left cursor-pointer ${
                          role === "partner"
                            ? "border-[#0A2EB8] bg-[#F3F7FF]"
                            : "border-[#0B1230]/12 bg-white"
                        }`}
                      >
                        <span className="text-xs font-bold block text-[#0B1230]">Apply as Partner</span>
                        <span className="text-[11px] text-[#475569]">Admin approval required</span>
                      </button>
                    </div>

                    <label className="block">
                      <span className="text-xs font-semibold block mb-1">Full Name</span>
                      <input
                        type="text"
                        required
                        value={authName}
                        onChange={(e) => setAuthName(e.target.value)}
                        placeholder="Your full name"
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold block mb-1">Email Address</span>
                      <input
                        type="email"
                        required
                        value={authEmail}
                        onChange={(e) => setAuthEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full"
                      />
                    </label>
                    <label className="block">
                      <span className="text-xs font-semibold block mb-1">Password (min 8 chars)</span>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={authPassword}
                        onChange={(e) => setAuthPassword(e.target.value)}
                        placeholder="Create a strong password"
                        className="w-full"
                      />
                    </label>

                    <p className="text-[11px] text-[#475569] flex items-start gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D] shrink-0 mt-0.5" />
                      <span>
                        A verification link will be sent to your email. Admin accounts are strictly invitation-only and cannot be registered publicly.
                      </span>
                    </p>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 px-5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-sm cursor-pointer"
                    >
                      {busy ? "Creating Account..." : "Create Verified Account"}
                    </button>
                  </form>
                )}

                {tab === "reset" && (
                  <form onSubmit={handleForgotPassword} className="space-y-3.5">
                    <p className="text-xs text-[#475569] leading-relaxed">
                      Enter your registered email address and we will send you a password reset link.
                    </p>
                    <label className="block">
                      <span className="text-xs font-semibold block mb-1">Email Address</span>
                      <input
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@example.com"
                        className="w-full"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-3 px-5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-sm cursor-pointer flex items-center justify-center gap-2"
                    >
                      <KeyRound className="w-4 h-4" />
                      <span>{busy ? "Sending Reset Link..." : "Send Password Reset Email"}</span>
                    </button>
                  </form>
                )}

                <div className="pt-2 border-t border-[#0B1230]/8 flex items-center justify-between text-[11px] text-[#475569]">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[#0A2EB8]" />
                    Firebase Auth Session Security
                  </span>
                  <Link to="/admin" className="text-[#0A2EB8] font-semibold hover:underline">
                    Admin Sign In (Invite-Only)
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
