import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  FileText,
  Lock,
  MailCheck,
  Phone,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { User } from "firebase/auth";
import {
  ActivityCategoryId,
  GovtIdType,
  ProfileFormSubmission,
  UserGender,
  UserRole,
  useAuth,
} from "../contexts/AuthContext";
import { uploadKycDocument } from "../lib/storage";
import { audio } from "../utils/audio";
import type { CompanionProfile } from "../App";
import type { PartnerProfileRecord } from "../lib/partners";

interface AuthBookingGateModalProps {
  isOpen: boolean;
  pendingExperience: CompanionProfile | null;
  pendingPartner?: PartnerProfileRecord | null;
  initialMode?: "signup" | "signin";
  defaultRole?: UserRole;
  onClose: () => void;
  onAuthenticatedReady: () => void;
}

type ModalTab = "signup" | "signin" | "reset";
type SignupStep = "basics" | "vibe" | "kyc";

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

function GoogleMark() {
  return (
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
  );
}

export default function AuthBookingGateModal({
  isOpen,
  pendingExperience,
  pendingPartner = null,
  initialMode = "signup",
  defaultRole = "seeker",
  onClose,
  onAuthenticatedReady,
}: AuthBookingGateModalProps) {
  const {
    firebaseUser,
    userProfile,
    isEmailVerified,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    refreshAuthUser,
    sendPasswordReset,
    saveProfileAfterAuth,
    submitPostProfileKyc,
    logout,
  } = useAuth();

  const [tab, setTab] = useState<ModalTab>(initialMode);
  const [step, setStep] = useState<SignupStep>("basics");
  const [role, setRole] = useState<UserRole>(defaultRole);

  // Profile Basics (created first, before KYC)
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [gender, setGender] = useState<UserGender>("female");
  const [city, setCity] = useState<"Gurugram" | "Delhi">("Gurugram");
  const [preferredHub, setPreferredHub] = useState("Sector 29 Courts");
  const [interests, setInterests] = useState<string[]>([
    "Running buddy",
    "Pickleball or badminton",
  ]);

  // Partner-specific setup (in Step 2 if role === "partner")
  const [partnerCategory, setPartnerCategory] = useState<ActivityCategoryId>("rackets");
  const [partnerExpTitle, setPartnerExpTitle] = useState("After-Work Doubles Badminton Smash");
  const [partnerBio, setPartnerBio] = useState("");
  const [partnerUpi, setPartnerUpi] = useState("");
  const [partnerSlots, setPartnerSlots] = useState<string[]>([
    "Weekday evenings",
    "Saturday morning",
  ]);

  // Post-Profile KYC (Step 3 — only unlocked after profile is made)
  const [govtIdType, setGovtIdType] = useState<GovtIdType>("Aadhaar");
  const [govtIdLast4, setGovtIdLast4] = useState("");
  const [emergencyContact, setEmergencyContact] = useState("");
  const [kycDocPath, setKycDocPath] = useState<string | undefined>(undefined);
  const [uploadingKyc, setUploadingKyc] = useState(false);

  // Sign-in / Reset state
  const [signinEmail, setSigninEmail] = useState("");
  const [signinPassword, setSigninPassword] = useState("");
  const [resetEmail, setResetEmail] = useState("");

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialMode);
      setRole(defaultRole);
      setStep(userProfile ? "kyc" : "basics");
      setErrorMsg(null);
      setStatusMsg(null);
    }
  }, [isOpen, initialMode, defaultRole, userProfile]);

  useEffect(() => {
    if (firebaseUser) {
      if (!name && firebaseUser.displayName) setName(firebaseUser.displayName);
      if (firebaseUser.email) setEmail(firebaseUser.email);
    }
    if (userProfile) {
      setRole(userProfile.role);
      setName(userProfile.name);
      setEmail(userProfile.email);
      setPhone(userProfile.phone);
      setGender(userProfile.gender);
      setCity(userProfile.city);
      setPreferredHub(userProfile.preferredHub);
      setInterests(userProfile.interests);
      if (userProfile.govtIdType) setGovtIdType(userProfile.govtIdType);
      if (userProfile.govtIdLast4) setGovtIdLast4(userProfile.govtIdLast4);
      if (userProfile.emergencyContact) setEmergencyContact(userProfile.emergencyContact);
      if (userProfile.kycDocPath) setKycDocPath(userProfile.kycDocPath);
      if (userProfile.upiId) setPartnerUpi(userProfile.upiId);
      if (userProfile.bio) setPartnerBio(userProfile.bio);
    }
  }, [firebaseUser, userProfile]);

  if (!isOpen) return null;

  const toggleInterest = (label: string) => {
    audio.playClick();
    setInterests((prev) =>
      prev.includes(label) ? prev.filter((i) => i !== label) : [...prev, label].slice(0, 5)
    );
  };

  const togglePartnerSlot = (slot: string) => {
    audio.playClick();
    setPartnerSlots((prev) =>
      prev.includes(slot) ? prev.filter((s) => s !== slot) : [...prev, slot].slice(0, 5)
    );
  };

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    audio.playClick();
    try {
      const { user, hasProfile } = await signInWithGoogle();
      if (hasProfile) {
        audio.playSuccess();
        onAuthenticatedReady();
        return;
      }
      if (user.displayName) setName(user.displayName);
      if (user.email) setEmail(user.email);
      setTab("signup");
      setStep("basics");
      setStatusMsg("Google connected! Add your phone & hub to finish setting up your profile.");
    } catch (err: any) {
      const msg = String(err?.code || err?.message || "");
      if (msg.includes("popup-closed-by-user")) {
        setErrorMsg("Sign-in window closed before completing. Please try again.");
      } else if (msg.includes("popup-blocked")) {
        setErrorMsg("Browser blocked the popup. Allow popups for this site and try again.");
      } else {
        setErrorMsg(msg || "Google sign-in could not complete.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    audio.playClick();
    try {
      const res = await signInWithEmail({
        email: signinEmail,
        password: signinPassword,
      });
      if (!res.emailVerified) {
        setTab("signup");
        setStatusMsg(
          `Signed in to ${res.user.email}. Click the verification link sent to your inbox, then tap Refresh.`
        );
      } else if (res.hasProfile) {
        audio.playSuccess();
        onAuthenticatedReady();
      } else {
        setTab("signup");
        setStep("basics");
        setStatusMsg("Email verified! Complete your profile below to continue.");
      }
    } catch (err: any) {
      const msg = String(err?.code || err?.message || "");
      if (msg.includes("invalid-credential") || msg.includes("wrong-password")) {
        setErrorMsg("Incorrect email or password. Use Forgot Password if needed.");
      } else if (msg.includes("operation-not-allowed")) {
        setErrorMsg("Email/Password is not enabled yet in Firebase Console. Use Continue with Google.");
      } else {
        setErrorMsg(err?.message || "Sign-in failed.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      await sendPasswordReset(resetEmail);
      audio.playSuccess();
      setStatusMsg(`Password reset email sent to ${resetEmail}.`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not send password reset email.");
    } finally {
      setBusy(false);
    }
  };

  const handleNextToVibe = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (name.trim().length < 2) {
      setErrorMsg("Please enter your full name (at least 2 characters).");
      return;
    }
    const cleanPhone = phone.replace(/\D/g, "");
    if (cleanPhone.length < 10) {
      setErrorMsg("Please enter a valid 10-digit WhatsApp number.");
      return;
    }
    if (!firebaseUser) {
      if (!email.trim() || !email.includes("@")) {
        setErrorMsg("Please enter a valid email address or sign in with Google above.");
        return;
      }
      if (password.length < 8) {
        setErrorMsg("Create a password with at least 8 characters (or use Continue with Google above).");
        return;
      }
    }

    audio.playClick();
    setStep("vibe");
  };

  const handleCreateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (interests.length === 0) {
      setErrorMsg("Pick at least 1 weekly hangout interest.");
      return;
    }
    if (role === "partner") {
      if (partnerExpTitle.trim().length < 4) {
        setErrorMsg("Enter the experience title you want to host.");
        return;
      }
      if (!partnerUpi.trim() || !partnerUpi.includes("@")) {
        setErrorMsg("Enter a valid UPI ID (e.g. name@okicici) for payouts.");
        return;
      }
    }

    const cleanPhone = phone.replace(/\D/g, "").slice(-10);
    setBusy(true);
    audio.playClick();
    try {
      let activeUser: User | null = firebaseUser;
      if (!activeUser) {
        const reg = await registerWithEmail({
          email: email.trim(),
          password,
          displayName: name.trim(),
        });
        activeUser = reg.user;
        setStatusMsg(
          `Verification link sent to ${email.trim()}. Confirm your email in your inbox, then tap 'I Verified My Email' to create your profile.`
        );
        setBusy(false);
        return;
      }

      if (!activeUser.emailVerified) {
        setErrorMsg("Please verify your email link first, then tap 'I Verified My Email'.");
        setBusy(false);
        return;
      }

      const submission: ProfileFormSubmission = {
        role,
        name: name.trim(),
        email: activeUser.email || email.trim(),
        phone: cleanPhone,
        gender,
        city,
        preferredHub: preferredHub.trim(),
        interests,
        ...(role === "partner"
          ? {
              partnerExtra: {
                activityCategory: partnerCategory,
                experienceTitle: partnerExpTitle.trim(),
                bio:
                  partnerBio.trim() ||
                  "Verified Delhi NCR Hangout Partner hosting structured public experiences.",
                upiHandleMasked: partnerUpi.trim(),
                availableSlots:
                  partnerSlots.length > 0 ? partnerSlots : ["Weekday evenings"],
              },
            }
          : {}),
      };

      await saveProfileAfterAuth(activeUser, submission);

      fetch("/api/submit-lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: submission.name,
          email: submission.email,
          phone: submission.phone,
          city: submission.city,
          location_area: submission.preferredHub,
          join_as: submission.role,
          interests: submission.interests.join(", "),
          form_type: `Profile Created (${submission.role})`,
        }),
      }).catch(() => {});

      audio.playSuccess();
      setStatusMsg(
        "Your profile is live! Now let's complete your quick KYC check so your account gets verified."
      );
      setStep("kyc");
    } catch (err: any) {
      const msg = String(err?.code || err?.message || "Could not create your profile.");
      if (msg.includes("email-already-in-use")) {
        setErrorMsg("An account with this email already exists. Switch to Sign In above.");
      } else if (msg.includes("operation-not-allowed")) {
        setErrorMsg("Email/Password sign-up is disabled in Firebase Console. Use Continue with Google.");
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleKycDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setUploadingKyc(true);
    try {
      const res = await uploadKycDocument(file, role === "partner" ? "partner_kyc" : "seeker_kyc");
      setKycDocPath(res.storagePath);
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not upload document. Use JPG, PNG, WebP, or PDF (max 5 MB).");
    } finally {
      setUploadingKyc(false);
      e.target.value = "";
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
    setErrorMsg(null);

    const cleanLast4 = govtIdLast4.replace(/\D/g, "");
    if (cleanLast4.length !== 4) {
      setErrorMsg("Please enter the last 4 digits of your Government ID.");
      return;
    }
    const cleanEmergency = emergencyContact.replace(/\D/g, "");
    if (cleanEmergency.length < 10) {
      setErrorMsg("Please enter a valid 10-digit Emergency Contact number.");
      return;
    }

    setBusy(true);
    audio.playClick();
    try {
      await submitPostProfileKyc(firebaseUser, {
        govtIdType,
        govtIdLast4: cleanLast4,
        emergencyContact: cleanEmergency.slice(-10),
        kycDocPath,
      });
      audio.playSuccess();
      onAuthenticatedReady();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not submit KYC details.");
    } finally {
      setBusy(false);
    }
  };

  const stepIndex = step === "basics" ? 1 : step === "vibe" ? 2 : 3;
  const awaitingEmailInbox = Boolean(firebaseUser && !isEmailVerified);

  return (
    <div className="fixed inset-0 z-50 bg-[#011C92]/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 16 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white border border-[#0A2EB8]/15 rounded-3xl max-w-xl w-full shadow-2xl overflow-hidden max-h-[94vh] flex flex-col my-auto text-[#0B1230]"
      >
        {/* Brand Header */}
        <div className="bg-gradient-to-r from-[#011C92] via-[#0624A3] to-[#0A2EB8] text-white px-5 sm:px-6 pt-5 pb-4 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#FFC83D]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {step === "kyc" && tab === "signup"
                    ? "Step 3 of 3 · Start KYC"
                    : pendingPartner || pendingExperience
                    ? "Member Onboarding · Booking Selection Locked"
                    : "Happy Hangouts"}
                </span>
              </span>
              <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white mt-0.5 tracking-tight">
                {tab === "signin"
                  ? "Welcome Back"
                  : tab === "reset"
                  ? "Reset Your Password"
                  : step === "kyc"
                  ? "Start Your KYC Verification"
                  : step === "vibe"
                  ? "Pick Your Hangout Vibe"
                  : "Create Your Profile"}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onClose();
              }}
              aria-label="Close member modal"
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Step Visual Progress Bar during Signup */}
          {tab === "signup" && !awaitingEmailInbox && (
            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { idx: 1, label: "1. Profile" },
                { idx: 2, label: "2. Interests" },
                { idx: 3, label: "3. Start KYC" },
              ].map((item) => {
                const active = stepIndex === item.idx;
                const done = stepIndex > item.idx;
                return (
                  <div key={item.idx} className="space-y-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        done
                          ? "bg-[#19C37D]"
                          : active
                          ? "bg-[#FFC83D]"
                          : "bg-white/20"
                      }`}
                    />
                    <span
                      className={`block text-[11px] font-semibold tracking-tight ${
                        active || done ? "text-white" : "text-white/60"
                      }`}
                    >
                      {done ? `${item.label} ✓` : item.label}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Partner / Experience Strip */}
        {(pendingPartner || pendingExperience) && (
          <div className="bg-[#F3F7FF] border-b border-[#0A2EB8]/12 px-5 sm:px-6 py-3 flex items-center gap-3 shrink-0">
            {pendingPartner ? (
              <>
                <div className="w-11 h-11 rounded-xl bg-white border border-[#0A2EB8]/15 overflow-hidden flex items-center justify-center shrink-0">
                  {pendingPartner.avatarUrl ? (
                    <img
                      src={pendingPartner.avatarUrl}
                      alt={pendingPartner.displayName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-[#0A2EB8]" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-[#0A2EB8] uppercase tracking-wider truncate">
                    Selected Partner · ★ {pendingPartner.ratingAvg.toFixed(1)} ({pendingPartner.reviewCount} reviews)
                  </p>
                  <p className="text-sm font-bold text-[#0B1230] truncate">
                    {pendingPartner.displayName}
                    {pendingExperience ? ` · ${pendingExperience.experienceTitle}` : ""}
                  </p>
                  <p className="text-xs text-[#475569] truncate">
                    {pendingPartner.city} · {pendingPartner.hubs.slice(0, 2).join(", ")} · From ₹{pendingPartner.pricing30mInr}
                  </p>
                </div>
              </>
            ) : pendingExperience ? (
              <>
                <img
                  src={pendingExperience.partnerPhoto || pendingExperience.interestPhoto}
                  alt={pendingExperience.partnerPhotoAlt || pendingExperience.interestPhotoAlt}
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-[#0A2EB8]/15 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-[#0A2EB8] uppercase tracking-wider truncate">
                    Selected Partner: {pendingExperience.name} · ★ {pendingExperience.rating}
                  </p>
                  <p className="text-sm font-bold text-[#0B1230] truncate">
                    {pendingExperience.experienceTitle}
                  </p>
                  <p className="text-xs text-[#475569] truncate">
                    {pendingExperience.location} · {pendingExperience.slotLabel}
                  </p>
                </div>
              </>
            ) : null}
          </div>
        )}

        {/* Mode Tabs (hidden once profile is created and user enters KYC step) */}
        {step !== "kyc" && !awaitingEmailInbox && tab !== "reset" && (
          <div className="px-5 sm:px-6 pt-4 pb-1 shrink-0">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/10">
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setTab("signup");
                  setErrorMsg(null);
                }}
                className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  tab === "signup"
                    ? "bg-[#0A2EB8] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#0B1230]"
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  setTab("signin");
                  setErrorMsg(null);
                }}
                className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                  tab === "signin"
                    ? "bg-[#0A2EB8] text-white shadow-xs"
                    : "text-[#475569] hover:text-[#0B1230]"
                }`}
              >
                Sign In
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {statusMsg && (
            <div className="p-3.5 rounded-2xl bg-[#19C37D]/12 border border-[#19C37D]/50 text-[#0B1230] text-xs font-semibold flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
              <span>{statusMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-semibold flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <AnimatePresence mode="wait">
            {awaitingEmailInbox ? (
              <motion.div
                key="verify-inbox"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-4 py-1"
              >
                <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-5 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#0A2EB8]">
                    <MailCheck className="w-5 h-5" />
                    <span>Verify Your Email</span>
                  </div>
                  <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                    We sent a confirmation link to{" "}
                    <strong className="text-[#0B1230]">{firebaseUser?.email}</strong>. Click it, then tap below to finish creating your profile.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      setErrorMsg(null);
                      const res = await refreshAuthUser();
                      setBusy(false);
                      if (!res.emailVerified) {
                        setErrorMsg("Still awaiting confirmation click in your email inbox.");
                      } else {
                        setStatusMsg("Email verified! Tap Create Profile to continue.");
                      }
                    }}
                    className="min-h-[46px] px-4 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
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
                      setStatusMsg(`Verification link re-sent to ${firebaseUser?.email}.`);
                    }}
                    className="min-h-[46px] px-4 rounded-full border border-[#0A2EB8]/25 text-[#0A2EB8] font-bold text-xs sm:text-sm cursor-pointer"
                  >
                    Resend Email
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => logout()}
                  className="w-full text-xs font-semibold text-[#475569] hover:text-rose-700 cursor-pointer pt-1"
                >
                  Use a different email address
                </button>
              </motion.div>
            ) : tab === "reset" ? (
              <motion.form
                key="reset-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                onSubmit={handlePasswordResetSubmit}
                className="space-y-4"
              >
                <p className="text-xs sm:text-sm text-[#475569]">
                  Enter your account email address to receive a password reset link.
                </p>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-sm cursor-pointer"
                >
                  {busy ? "Sending..." : "Send Reset Link"}
                </button>
                <button
                  type="button"
                  onClick={() => setTab("signin")}
                  className="w-full text-xs font-bold text-[#0A2EB8] hover:underline cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </motion.form>
            ) : tab === "signin" ? (
              <motion.div
                key="signin-form"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                className="space-y-4"
              >
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleGoogleAuth}
                  className="w-full min-h-[48px] px-5 rounded-full bg-[#F3F7FF] hover:bg-[#e5eeff] border border-[#0A2EB8]/20 text-[#0B1230] font-bold text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <GoogleMark />
                  <span>{busy ? "Connecting Google..." : "Continue with Google"}</span>
                </button>

                <div className="flex items-center gap-3 text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
                  <div className="h-px flex-1 bg-[#0B1230]/10" />
                  <span>or sign in with email</span>
                  <div className="h-px flex-1 bg-[#0B1230]/10" />
                </div>

                <form onSubmit={handleEmailSignInSubmit} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      required
                      value={signinEmail}
                      onChange={(e) => setSigninEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-xs font-semibold text-[#0B1230]">
                        Password
                      </label>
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
                      value={signinPassword}
                      onChange={(e) => setSigninPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full min-h-[48px] px-5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-sm cursor-pointer transition-colors"
                  >
                    {busy ? "Signing In..." : "Sign In"}
                  </button>
                </form>
              </motion.div>
            ) : step === "basics" ? (
              <motion.form
                key="signup-step-1"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                onSubmit={handleNextToVibe}
                className="space-y-4"
              >
                {!firebaseUser ? (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGoogleAuth}
                      className="w-full min-h-[46px] px-5 rounded-full bg-[#F3F7FF] hover:bg-[#e5eeff] border border-[#0A2EB8]/20 text-[#0B1230] font-bold text-sm flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <GoogleMark />
                      <span>{busy ? "Connecting Google..." : "Continue with Google"}</span>
                    </button>

                    <div className="flex items-center gap-3 text-[11px] font-semibold text-[#475569] uppercase tracking-wider">
                      <div className="h-px flex-1 bg-[#0B1230]/10" />
                      <span>or register with details</span>
                      <div className="h-px flex-1 bg-[#0B1230]/10" />
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 text-xs">
                    <span className="font-semibold text-[#0B1230] truncate">
                      Signed in as <strong className="text-[#0A2EB8]">{firebaseUser.email}</strong>
                    </span>
                    <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0" />
                  </div>
                )}

                {/* Role Selector */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setRole("seeker");
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      role === "seeker"
                        ? "bg-[#0A2EB8] text-white border-[#0A2EB8] shadow-sm"
                        : "bg-white text-[#0B1230] border-[#0B1230]/12 hover:border-[#0A2EB8]/45"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-extrabold">Hangout Seeker</span>
                      {role === "seeker" && <Check className="w-4 h-4 text-[#FFC83D]" />}
                    </div>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        role === "seeker" ? "text-white/80" : "text-[#475569]"
                      }`}
                    >
                      Join curated hangouts from ₹99
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setRole("partner");
                    }}
                    className={`p-3.5 rounded-2xl border-2 text-left cursor-pointer transition-all ${
                      role === "partner"
                        ? "bg-[#0A2EB8] text-white border-[#0A2EB8] shadow-sm"
                        : "bg-white text-[#0B1230] border-[#0B1230]/12 hover:border-[#0A2EB8]/45"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-sm font-extrabold">Hangout Partner</span>
                      {role === "partner" && <Check className="w-4 h-4 text-[#FFC83D]" />}
                    </div>
                    <span
                      className={`block text-[11px] mt-0.5 ${
                        role === "partner" ? "text-white/80" : "text-[#475569]"
                      }`}
                    >
                      Host activities &amp; earn money
                    </span>
                  </button>
                </div>

                {/* Clean Core Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Ananya Sharma"
                      className="w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      WhatsApp Number (+91) *
                    </label>
                    <div className="flex items-center rounded-xl overflow-hidden border border-[#0B1230]/16 bg-white focus-within:border-[#0A2EB8] focus-within:ring-2 focus-within:ring-[#0A2EB8]/15">
                      <span className="px-3 py-2.5 bg-[#F3F7FF] text-xs font-bold text-[#0B1230] border-r border-[#0B1230]/10 flex items-center gap-1 shrink-0">
                        <Phone className="w-3 h-3 text-[#19C37D]" />
                        +91
                      </span>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
                        placeholder="9876543210"
                        className="clean-input w-full px-3 py-2.5 text-sm font-medium"
                      />
                    </div>
                  </div>

                  {!firebaseUser && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                          Email Address *
                        </label>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="w-full"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                          Create Password *
                        </label>
                        <div className="flex items-center rounded-xl overflow-hidden border border-[#0B1230]/16 bg-white focus-within:border-[#0A2EB8] focus-within:ring-2 focus-within:ring-[#0A2EB8]/15">
                          <span className="pl-3 text-[#475569]">
                            <Lock className="w-3.5 h-3.5" />
                          </span>
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Min 8 characters"
                            className="clean-input w-full px-2.5 py-2.5 text-sm font-medium"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      Gender *
                    </label>
                    <select
                      value={gender}
                      onChange={(e) => setGender(e.target.value as UserGender)}
                      className="w-full"
                    >
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other / Non-Binary</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      NCR City *
                    </label>
                    <select
                      value={city}
                      onChange={(e) => {
                        const c = e.target.value as "Gurugram" | "Delhi";
                        setCity(c);
                        setPreferredHub(HUB_CHOICES[c][0]);
                      }}
                      className="w-full"
                    >
                      <option value="Gurugram">Gurugram</option>
                      <option value="Delhi">Delhi</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      Preferred Public Hub *
                    </label>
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
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[48px] px-6 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-transform hover:-translate-y-0.5"
                >
                  <span>Next: Choose Interests</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.form>
            ) : step === "vibe" ? (
              <motion.form
                key="signup-step-2"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                onSubmit={handleCreateProfile}
                className="space-y-4"
              >
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setStep("basics");
                      setErrorMsg(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0A2EB8] hover:underline cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Edit Details</span>
                  </button>
                  <span className="text-xs font-semibold text-[#475569]">
                    {interests.length}/5 selected
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-2">
                    Pick your favourite weekly hangout experiences *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ACTIVITIES_LIST.map((act) => {
                      const selected = interests.includes(act.label);
                      return (
                        <button
                          key={act.id}
                          type="button"
                          onClick={() => toggleInterest(act.label)}
                          className={`p-3 rounded-2xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                            selected
                              ? "bg-[#0A2EB8] text-white border-[#0A2EB8] shadow-xs"
                              : "bg-[#F3F7FF]/70 text-[#0B1230] border-[#0A2EB8]/15 hover:border-[#0A2EB8]"
                          }`}
                        >
                          <div className="min-w-0">
                            <span className="block text-xs font-bold truncate">{act.label}</span>
                            <span
                              className={`block text-[11px] truncate ${
                                selected ? "text-white/75" : "text-[#475569]"
                              }`}
                            >
                              {act.slot}
                            </span>
                          </div>
                          {selected && <Check className="w-4 h-4 text-[#FFC83D] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {role === "partner" && (
                  <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 space-y-3">
                    <span className="text-xs font-extrabold text-[#0A2EB8] uppercase tracking-wider block">
                      Partner Activity Setup
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-bold text-[#0B1230] mb-1">
                          Primary Category *
                        </label>
                        <select
                          value={partnerCategory}
                          onChange={(e) =>
                            setPartnerCategory(e.target.value as ActivityCategoryId)
                          }
                          className="w-full text-xs"
                        >
                          {ACTIVITIES_LIST.map((act) => (
                            <option key={act.id} value={act.id}>
                              {act.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#0B1230] mb-1">
                          UPI ID for Payouts *
                        </label>
                        <input
                          type="text"
                          required
                          value={partnerUpi}
                          onChange={(e) => setPartnerUpi(e.target.value)}
                          placeholder="ananya@okhdfcbank"
                          className="w-full"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1230] mb-1">
                        Experience Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={partnerExpTitle}
                        onChange={(e) => setPartnerExpTitle(e.target.value)}
                        placeholder="e.g. Morning 5K Track Pacing at Lodhi Garden"
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1230] mb-1">
                        Short Bio
                      </label>
                      <input
                        type="text"
                        value={partnerBio}
                        onChange={(e) => setPartnerBio(e.target.value)}
                        placeholder="Your hosting vibe & public meetup style"
                        className="w-full"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1230] mb-1.5">
                        Weekly Slots
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {ACTIVITIES_LIST.map((act) => {
                          const active = partnerSlots.includes(act.slot);
                          return (
                            <button
                              key={act.slot}
                              type="button"
                              onClick={() => togglePartnerSlot(act.slot)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer ${
                                active
                                  ? "bg-[#0B1230] text-white border-[#0B1230]"
                                  : "bg-white text-[#0B1230] border-[#0B1230]/15"
                              }`}
                            >
                              {act.slot}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                <p className="text-xs text-[#475569] flex items-center gap-2 px-1">
                  <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0" />
                  <span>Your profile is created first — KYC verification starts right after.</span>
                </p>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[48px] px-6 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] disabled:opacity-60 text-[#0B1230] font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer transition-transform hover:-translate-y-0.5"
                >
                  <span>
                    {busy
                      ? "Creating Profile..."
                      : role === "partner"
                      ? "Create Partner Profile & Start KYC"
                      : "Create Profile & Start KYC"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </motion.form>
            ) : (
              <motion.form
                key="signup-step-3-kyc"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                onSubmit={handleSubmitKyc}
                className="space-y-4"
              >
                <div className="bg-[#F3F7FF] border border-[#0A2EB8]/15 rounded-2xl p-4 flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#19C37D]/20 text-[#0B1230] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-[#19C37D]" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#0B1230]">
                      Profile Created for {userProfile?.name || name}
                    </p>
                    <p className="text-xs text-[#475569] mt-0.5 leading-relaxed">
                      Now complete your KYC check to verify your identity for bookings and{" "}
                      {role === "partner" ? "hosting hangouts." : "in-person meetups."}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      Government ID Type *
                    </label>
                    <select
                      value={govtIdType}
                      onChange={(e) => setGovtIdType(e.target.value as GovtIdType)}
                      className="w-full"
                    >
                      <option value="Aadhaar">Aadhaar</option>
                      <option value="PAN">PAN Card</option>
                      <option value="Passport">Passport</option>
                      <option value="Driving License">Driving License</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      Last 4 Digits *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={4}
                      value={govtIdLast4}
                      onChange={(e) => setGovtIdLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                      placeholder="4829"
                      className="w-full tabular-nums"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-[#0B1230] mb-1">
                      Trusted Emergency Contact (+91) *
                    </label>
                    <input
                      type="tel"
                      required
                      value={emergencyContact}
                      onChange={(e) =>
                        setEmergencyContact(e.target.value.replace(/[^\d]/g, "").slice(0, 10))
                      }
                      placeholder="10-digit family or friend number"
                      className="w-full tabular-nums"
                    />
                  </div>
                </div>

                <div className="border border-dashed border-[#0A2EB8]/25 rounded-2xl p-4 bg-[#F3F7FF]/50 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0B1230]">
                        Upload ID Document (Optional now)
                      </p>
                      <p className="text-[11px] text-[#475569]">
                        Private encrypted storage · JPG, PNG, WebP or PDF
                      </p>
                    </div>
                    <label className="px-3.5 py-2 rounded-full bg-white border border-[#0A2EB8]/25 hover:border-[#0A2EB8] text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingKyc ? "Uploading..." : kycDocPath ? "Uploaded ✓" : "Upload ID"}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        onChange={handleKycDocUpload}
                        disabled={uploadingKyc}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  {kycDocPath && (
                    <p className="text-[11px] font-semibold text-[#19C37D] flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">Attached: {kycDocPath.split("/").pop()}</span>
                    </p>
                  )}
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="submit"
                    disabled={busy || uploadingKyc}
                    className="w-full min-h-[48px] px-6 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] disabled:opacity-60 text-[#0B1230] font-extrabold text-sm shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>
                      {busy
                        ? "Submitting KYC..."
                        : pendingExperience
                        ? "Submit KYC & Continue Booking →"
                        : "Submit KYC & Finish →"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      onAuthenticatedReady();
                    }}
                    className="w-full min-h-[40px] text-xs font-semibold text-[#475569] hover:text-[#0A2EB8] cursor-pointer"
                  >
                    Skip for now — verify KYC later in my Workspace →
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}
