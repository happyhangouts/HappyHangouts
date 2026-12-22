import React, { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  KeyRound,
  Lock,
  MailCheck,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import {
  ActivityCategoryId,
  ProfileFormSubmission,
  UserGender,
  UserProfile,
  UserRole,
  useAuth,
} from "../contexts/AuthContext";
import { formatGoogleAuthError } from "../lib/firebase";
import HappyHangoutsLogo from "../components/HappyHangoutsLogo";
import { SiteFooter } from "../components/SiteFooter";
import { audio } from "../utils/audio";
import { analytics } from "../utils/analytics";

const ACTIVITIES_LIST: { id: ActivityCategoryId; label: string; slot: string }[] = [
  { id: "running", label: "Running buddy", slot: "Weekday mornings" },
  { id: "rackets", label: "Pickleball or badminton", slot: "Weekday evenings" },
  { id: "hike", label: "Weekend hike", slot: "Saturday morning" },
  { id: "games_cafe", label: "Chess or board games at a café", slot: "Saturday evening" },
  { id: "photowalk", label: "Photo walk", slot: "Sunday morning" },
  { id: "founder_jam", label: "Venture jam & idea lab", slot: "Weekday evenings" },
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
    redirectError,
    clearRedirectError,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    sendPasswordReset,
    verifyAdminInviteCode,
    saveProfileAfterAuth,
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
  const [gender, setGender] = useState<UserGender | "">("");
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

  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNewTabFallback, setShowNewTabFallback] = useState(false);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [firebaseSettingsUrl, setFirebaseSettingsUrl] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);

  useEffect(() => {
    if (firebaseUser) {
      if (firebaseUser.displayName && !fullName) setFullName(firebaseUser.displayName);
      if (firebaseUser.email && !authEmail) setAuthEmail(firebaseUser.email);
    }
  }, [firebaseUser, fullName, authEmail]);

  useEffect(() => {
    if (redirectError) {
      const formatted = formatGoogleAuthError(redirectError);
      setError(formatted.message);
      setShowNewTabFallback(formatted.showNewTabOption);
      setUnauthorizedHost(formatted.unauthorizedHost || null);
      setFirebaseSettingsUrl(formatted.firebaseSettingsUrl || null);
      clearRedirectError();
    }
  }, [redirectError, clearRedirectError]);

  const navigatePostAuth = (
    targetOverride?: string,
    profileOverride?: UserProfile | null,
    emailOverride?: string | null
  ) => {
    if (targetOverride && targetOverride.startsWith("/")) {
      navigate(targetOverride);
      return;
    }
    if (isAdmin) {
      navigate("/hh-ops-console");
    } else if (profileOverride?.role === "partner" || role === "partner" || effectiveRole === "partner") {
      navigate("/partner");
    } else {
      navigate("/seeker");
    }
  };

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    setShowNewTabFallback(false);
    setUnauthorizedHost(null);
    setFirebaseSettingsUrl(null);
    setCopiedHost(false);
    setNotice(null);
    audio.playClick();
    try {
      const res = await signInWithGoogle();
      if (res.redirected) {
        setNotice("Redirecting to Google Sign-In...");
        return;
      }
      if (res.hasProfile) {
        audio.playSuccess();
        navigatePostAuth(redirectTo || undefined, res.profile, res.user?.email);
      } else {
        setNotice("Google account connected! Complete your verified member profile below.");
      }
    } catch (err: unknown) {
      const formatted = formatGoogleAuthError(err);
      setError(formatted.message);
      setShowNewTabFallback(formatted.showNewTabOption);
      setUnauthorizedHost(formatted.unauthorizedHost || null);
      setFirebaseSettingsUrl(formatted.firebaseSettingsUrl || null);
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
    analytics.trackSignUpStarted("email");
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
      navigate("/hh-ops-console");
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
    if (!gender) return setError("Please select your gender.");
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
                bio: partnerBio.trim() || "Verified Gurugram and Delhi Hangout Partner hosting structured public experiences.",
                upiHandleMasked: partnerUpi.trim(),
                availableSlots: partnerSlots.length > 0 ? partnerSlots : ["Weekday evenings"],
              },
            }
          : {}),
      };
      await saveProfileAfterAuth(firebaseUser, submission);
      analytics.trackSignUpCompleted(role, firebaseUser.providerData[0]?.providerId || "email");
      if (role === "partner") {
        analytics.trackPartnerApplicationCompleted(city);
      }
      audio.playSuccess();
      navigatePostAuth(redirectTo || (role === "partner" ? "/partner" : "/seeker"));
    } catch (err: any) {
      setError(err?.message || "Could not save your profile.");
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
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 space-y-2.5">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
                {unauthorizedHost && (
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(unauthorizedHost).catch(() => {});
                        setCopiedHost(true);
                        setTimeout(() => setCopiedHost(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-amber-400 text-amber-950 text-[11px] font-bold hover:bg-amber-100 cursor-pointer"
                    >
                      {copiedHost ? <Check className="w-3.5 h-3.5 text-[#19C37D]" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedHost ? `Copied ${unauthorizedHost}` : `Copy "${unauthorizedHost}"`}</span>
                    </button>
                    {firebaseSettingsUrl && (
                      <a
                        href={firebaseSettingsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0A2EB8] text-white text-[11px] font-bold hover:bg-[#011C92] transition-colors"
                      >
                        <span>Add in Firebase Console</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                )}
                {showNewTabFallback && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#0A2EB8] text-white text-[11px] font-bold hover:bg-[#011C92] transition-colors"
                  >
                    <span>Open Sign-In in New Tab</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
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
                    className="py-3 px-4 rounded-full bg-[#3BACFD] text-[#0021A5] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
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
                      required
                      value={gender}
                      onChange={(e) => setGender(e.target.value as UserGender | "")}
                      className="w-full"
                    >
                      <option value="">Select gender</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other / Non-binary</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold block mb-1">City (Gurugram / Delhi) *</span>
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
                  <span>KYC verification can be completed anytime from your Profile once your profile is ready.</span>
                </p>

                <div className="flex items-center gap-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="btn flex-1"
                  >
                    {busy ? "Creating Profile..." : "Create Profile & Continue →"}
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
                  <Link
                    to={userProfile.role === "partner" ? "/partner" : "/seeker"}
                    className="block w-full py-2.5 px-4 rounded-full bg-[#19C37D]/15 border border-[#19C37D] text-[#0B1230] font-bold text-xs text-center"
                  >
                    Complete KYC in Profile →
                  </Link>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <Link
                    to="/seeker"
                    className="py-3 px-4 rounded-full bg-[#3BACFD] text-[#0021A5] font-bold text-sm text-center"
                  >
                    Seeker Workspace
                  </Link>
                  <Link
                    to="/partner"
                    className="py-3 px-4 rounded-full border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold text-sm text-center"
                  >
                    Partner Workspace
                  </Link>
                </div>

                <div className="flex items-center justify-end pt-2 border-t border-[#0B1230]/10 text-xs">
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
                      className="w-full py-3 px-5 rounded-full bg-[#F3F7FF] hover:bg-[#e5eeff] border border-[#0A2EB8]/20 text-[#0B1230] font-bold text-sm shadow-xs flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3a7.17 7.17 0 0 1-10.68-3.76H1.38v3.09A12 12 0 0 0 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.38 14.33a7.21 7.21 0 0 1 0-4.66V6.58H1.38a12 12 0 0 0 0 10.84l4-3.09Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.38 6.58l4 3.09A7.17 7.17 0 0 1 12 4.77Z"
                        />
                      </svg>
                      <span>{busy ? "Connecting Google..." : "Continue with Google"}</span>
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

                    <p className="text-[11px] text-slate-600 leading-relaxed text-center pt-1">
                      By creating an account you agree to our{" "}
                      <Link to="/terms" className="text-[#0021A5] font-semibold underline">
                        Terms
                      </Link>{" "}
                      and{" "}
                      <Link
                        to="/community-guidelines"
                        className="text-[#0021A5] font-semibold underline"
                      >
                        Community Guidelines
                      </Link>{" "}
                      and confirm you are 18 or older. We use your details to verify you and run
                      bookings, as explained in our{" "}
                      <Link to="/privacy" className="text-[#0021A5] font-semibold underline">
                        Privacy Policy
                      </Link>
                      .
                    </p>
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

                <div className="pt-2 border-t border-[#0B1230]/8 flex items-center justify-center text-[11px] text-[#475569]">
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3 h-3 text-[#0A2EB8]" />
                    Secure account sign-in
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
      <SiteFooter variant="dark" />
    </div>
  );
}
