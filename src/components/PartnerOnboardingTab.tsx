import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  FileText,
  Lock,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { GovtIdType, UserGender, UserProfile, useAuth } from "../contexts/AuthContext";
import { ActivityCategoryRecord, subscribeActivityCategories } from "../lib/categories";
import {
  CATEGORY_SHORT_LABELS,
  CategoryRateTier,
  PartnerAvailabilitySlotRecord,
  PartnerPrivateDetailsRecord,
  PartnerProfileRecord,
  getPartnerRatesForCategory,
  savePartnerApplication,
  updatePartnerPricing,
} from "../lib/partners";
import { computePlatformFeeBreakdown } from "../lib/firebase";
import { BookingRecord } from "../lib/bookings";
import { BookingRequestRecord } from "../lib/marketplace";
import { uploadKycDocument, uploadProfileAvatar } from "../lib/storage";
import { audio } from "../utils/audio";

const CITY_HUB_SUGGESTIONS: Record<"Gurugram" | "Delhi", string[]> = {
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

const SKILL_SUGGESTIONS = [
  "5K / 10K Pacing",
  "Badminton & Pickleball Rallies",
  "Weekend Trail Navigation",
  "Over-the-Board Chess",
  "Board Game Teaching",
  "Portrait & Street Framing",
  "Founder Pitch & Product Strategy",
  "First-Aid & Warmups",
  "Bilingual (English / Hindi)",
];

interface VibePreset {
  id: string;
  title: string;
  tagline: string;
  emoji: string;
  categoryId: string;
  activity: string;
  skills: string[];
  bio: string;
  suggested30mRate: number;
}

const VIBE_PRESETS: VibePreset[] = [
  {
    id: "morning_run",
    title: "Morning Run",
    tagline: "5K / 10K & chai",
    emoji: "🏃",
    categoryId: "running",
    activity: "Sunrise 5K Run & Post-Run Coffee",
    skills: ["5K / 10K Pacing", "First-Aid & Warmups"],
    bio: "Easy-paced sunrise runs and friendly warmups around local parks. Punctual meetups and relaxed energy.",
    suggested30mRate: 199,
  },
  {
    id: "rackets",
    title: "Badminton & Pickleball",
    tagline: "Rallies & doubles",
    emoji: "🏸",
    categoryId: "rackets",
    activity: "After-Work Badminton & Pickleball Rallies",
    skills: ["Badminton & Pickleball Rallies", "Bilingual (English / Hindi)"],
    bio: "Relaxed evening rallies and doubles games with zero ego. I show up on time and match your pace.",
    suggested30mRate: 249,
  },
  {
    id: "park_walk",
    title: "Park Walk & Trail",
    tagline: "Green loops & talks",
    emoji: "🥾",
    categoryId: "hike",
    activity: "Park Walk & Weekend Nature Trail",
    skills: ["Weekend Trail Navigation", "Bilingual (English / Hindi)"],
    bio: "Unplugged morning walks through green parks and city trails. Easy pace and real conversation.",
    suggested30mRate: 199,
  },
  {
    id: "cafe_chess",
    title: "Café Chess & Games",
    tagline: "Chess & board games",
    emoji: "♟️",
    categoryId: "games_cafe",
    activity: "Café Chess & Board Game Session",
    skills: ["Over-the-Board Chess", "Board Game Teaching"],
    bio: "Slow coffee and crisp over-the-board chess or modern board games. Happy to teach or play a close match.",
    suggested30mRate: 249,
  },
  {
    id: "startup_coffee",
    title: "Coffee & Startup Talk",
    tagline: "Ideas & product jam",
    emoji: "☕",
    categoryId: "founder_jam",
    activity: "Coffee, Walk & Startup Discussion",
    skills: ["Founder Pitch & Product Strategy", "Bilingual (English / Hindi)"],
    bio: "Honest sounding board for startup ideas, career moves, or side projects over good coffee or a walk.",
    suggested30mRate: 349,
  },
  {
    id: "photowalk",
    title: "Photo Walk & Cafés",
    tagline: "Golden-hour frames",
    emoji: "📸",
    categoryId: "photowalk",
    activity: "Golden-Hour Street Photo Walk",
    skills: ["Portrait & Street Framing", "Bilingual (English / Hindi)"],
    bio: "Fun outdoor photo walks exploring public heritage spots and café lanes. Bring a phone or camera.",
    suggested30mRate: 299,
  },
];

type WizardStep = 1 | 2 | 3;

const RATE_PRESETS = [
  { label: "Starter", rate30m: 199 },
  { label: "Popular", rate30m: 249 },
  { label: "Active", rate30m: 349 },
  { label: "Pro", rate30m: 499 },
];

const WEEKS_PER_MONTH = 52 / 12;

function buildLinearTiers(rate30m: number): CategoryRateTier {
  const safe30 = Math.max(199, Math.round(Number(rate30m) || 199));
  return {
    pricing30mInr: safe30,
    pricing1hInr: safe30 * 2,
    pricing2hInr: safe30 * 4,
    pricing3hInr: safe30 * 6,
  };
}

const STEP_META: { id: WizardStep; label: string }[] = [
  { id: 1, label: "Vibe" },
  { id: 2, label: "Rate" },
  { id: 3, label: "Go Live" },
];

interface PartnerOnboardingTabProps {
  partnerProfile: PartnerProfileRecord | null;
  privateDetails: PartnerPrivateDetailsRecord | null;
  availabilitySlots?: PartnerAvailabilitySlotRecord[];
  myRequests?: BookingRequestRecord[];
  myBookings?: BookingRecord[];
  requestedWizardStep?: { step: 1 | 2 | 3 | 4; nonce: number } | null;
  onOpenAvailabilityTab?: () => void;
  onSaved?: (res: { partnerId: string; verificationStatus: string }) => void;
}

function AnimatedCheckmark({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <motion.path
        d="M5 13l4 4L19 7"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

function normalizeStep(raw?: number): WizardStep {
  if (!raw || raw <= 1) return 1;
  if (raw === 2) return 2;
  return 3;
}

export default function PartnerOnboardingTab({
  partnerProfile,
  privateDetails,
  requestedWizardStep = null,
  onOpenAvailabilityTab,
  onSaved,
}: PartnerOnboardingTabProps) {
  const { firebaseUser, userProfile } = useAuth();
  const [categories, setCategories] = useState<ActivityCategoryRecord[]>([]);
  const [step, setStep] = useState<WizardStep>(normalizeStep(requestedWizardStep?.step));
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [showCustomizeDetails, setShowCustomizeDetails] = useState(false);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const [showPerCategoryRates, setShowPerCategoryRates] = useState(false);
  const [selectedPresetId, setSelectedPresetId] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState<{
    partnerId: string;
    verificationStatus: string;
  } | null>(null);
  const [isDraggingKyc, setIsDraggingKyc] = useState(false);
  const wizardTopRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!requestedWizardStep) return;
    const mapped = normalizeStep(requestedWizardStep.step);
    setJustSubmitted(null);
    setErrorMsg(null);
    setStepDirection(mapped >= step ? 1 : -1);
    setStep(mapped);
    wizardTopRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [requestedWizardStep]);

  // Public Profile Fields
  const [displayName, setDisplayName] = useState("");
  const [gender, setGender] = useState<UserGender | "">("");
  const [city, setCity] = useState<"Gurugram" | "Delhi">("Gurugram");
  const [hubs, setHubs] = useState<string[]>(["Sector 29 Courts"]);
  const [customHub, setCustomHub] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");

  // Categories, Activities, Skills
  const [categoryIds, setCategoryIds] = useState<string[]>(["rackets"]);
  const [activities, setActivities] = useState<string[]>([
    "After-Work Badminton & Pickleball Rallies",
  ]);
  const [newActivity, setNewActivity] = useState("");
  const [skills, setSkills] = useState<string[]>([
    "Badminton & Pickleball Rallies",
    "Bilingual (English / Hindi)",
  ]);
  const [newSkill, setNewSkill] = useState("");

  // Single 30-min linear rate (1h = 2x, 2h = 4x, 3h = 6x)
  const [pricing30mInr, setPricing30mInr] = useState(249);
  const [categoryPricing, setCategoryPricing] = useState<Record<string, CategoryRateTier>>({
    rackets: buildLinearTiers(249),
  });
  const [sessionsPerWeekSim, setSessionsPerWeekSim] = useState(6);
  const [isActive, setIsActive] = useState(false);

  // Private PII & KYC Fields
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [govtIdType, setGovtIdType] = useState<GovtIdType>("Aadhaar");
  const [govtIdLast4, setGovtIdLast4] = useState("");
  const [upiId, setUpiId] = useState("");
  const [verificationDocPaths, setVerificationDocPaths] = useState<string[]>([]);

  // Upload & Save UI State
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [uploadingKyc, setUploadingKyc] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingRates, setSavingRates] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeActivityCategories((items) => setCategories(items));
    return () => unsub();
  }, []);

  // Hydrate from existing PartnerProfile or UserProfile fallback
  useEffect(() => {
    if (partnerProfile) {
      setDisplayName(partnerProfile.displayName);
      setGender(partnerProfile.gender);
      setCity(partnerProfile.city);
      setHubs(partnerProfile.hubs.length > 0 ? partnerProfile.hubs : ["Sector 29 Courts"]);
      setBio(partnerProfile.bio || "");
      setAvatarUrl(partnerProfile.avatarUrl || "");
      const cats =
        partnerProfile.categoryIds.length > 0 ? partnerProfile.categoryIds : ["rackets"];
      setCategoryIds(cats);
      setActivities(
        partnerProfile.activities.length > 0
          ? partnerProfile.activities
          : ["Park Walk & Coffee"]
      );
      setSkills(partnerProfile.skills || []);
      const base30 = Math.max(199, Math.round(partnerProfile.pricing30mInr || 199));
      setPricing30mInr(base30);
      const nextCatPricing: Record<string, CategoryRateTier> = {};
      for (const catId of cats) {
        nextCatPricing[catId] = partnerProfile.categoryPricing?.[catId]
          ? getPartnerRatesForCategory(partnerProfile, catId)
          : buildLinearTiers(base30);
      }
      setCategoryPricing(nextCatPricing);
      setIsActive(partnerProfile.isActive);
    } else if (userProfile) {
      setDisplayName(userProfile.name);
      setGender(userProfile.gender);
      setCity(userProfile.city);
      setHubs(
        userProfile.preferredHub
          ? [userProfile.preferredHub]
          : [CITY_HUB_SUGGESTIONS[userProfile.city][0]]
      );
      setBio(userProfile.bio || "");
      setActivities(
        userProfile.interests?.length > 0
          ? userProfile.interests.slice(0, 3)
          : ["After-Work Badminton & Pickleball Rallies"]
      );
    } else if (firebaseUser) {
      setDisplayName(firebaseUser.displayName || "");
    }
  }, [partnerProfile, userProfile, firebaseUser]);

  useEffect(() => {
    if (privateDetails) {
      setPhone(privateDetails.phone);
      setEmail(privateDetails.email);
      setGovtIdType(privateDetails.govtIdType || "Aadhaar");
      setGovtIdLast4(privateDetails.govtIdLast4 || "");
      setUpiId(privateDetails.upiId || "");
      setVerificationDocPaths(privateDetails.verificationDocPaths || []);
    } else if (userProfile) {
      setPhone(userProfile.phone);
      setEmail(userProfile.email);
      setGovtIdType(userProfile.govtIdType || "Aadhaar");
      setGovtIdLast4(userProfile.govtIdLast4 || "");
      if (userProfile.upiId) setUpiId(userProfile.upiId);
    } else if (firebaseUser?.email) {
      setEmail(firebaseUser.email);
    }
  }, [privateDetails, userProfile, firebaseUser]);

  const syncedKycFromSeeker = Boolean(
    userProfile?.kycVerified || (userProfile?.govtIdLast4 && userProfile.govtIdLast4.length === 4)
  );

  const applyBase30mRate = (rawRate: number) => {
    const safe30 = Math.max(99, Math.min(10000, Math.round(rawRate || 0)));
    const next = buildLinearTiers(Math.max(199, safe30));
    setPricing30mInr(safe30);
    setCategoryPricing((prev) => {
      const updated: Record<string, CategoryRateTier> = { ...prev };
      for (const catId of categoryIds) {
        updated[catId] = next;
      }
      return updated;
    });
  };

  const applyVibePreset = (preset: VibePreset) => {
    audio.playClick();
    setSelectedPresetId(preset.id);
    setErrorMsg(null);
    setCategoryIds([preset.categoryId]);
    setActivities([preset.activity]);
    setSkills(Array.from(new Set([...preset.skills, "Bilingual (English / Hindi)"])).slice(0, 5));
    setBio(preset.bio);
    if (!partnerProfile) {
      const next = buildLinearTiers(preset.suggested30mRate);
      setPricing30mInr(preset.suggested30mRate);
      setCategoryPricing({ [preset.categoryId]: next });
    }
    setNotice(null);
  };

  const fee30m = useMemo(
    () => computePlatformFeeBreakdown(Math.max(199, pricing30mInr || 199)),
    [pricing30mInr]
  );
  const fee1h = useMemo(
    () => computePlatformFeeBreakdown(Math.max(199, pricing30mInr || 199) * 2),
    [pricing30mInr]
  );
  const fee2h = useMemo(
    () => computePlatformFeeBreakdown(Math.max(199, pricing30mInr || 199) * 4),
    [pricing30mInr]
  );

  const monthlyEstimate = useMemo(() => {
    const perHour = fee1h.partnerPayoutInr;
    return Math.round(perHour * sessionsPerWeekSim * WEEKS_PER_MONTH);
  }, [fee1h.partnerPayoutInr, sessionsPerWeekSim]);

  const activeCategoryPricing = useMemo(() => {
    const out: Record<string, CategoryRateTier> = {};
    const fallback = buildLinearTiers(Math.max(199, pricing30mInr || 199));
    for (const catId of categoryIds) {
      out[catId] = showPerCategoryRates ? categoryPricing[catId] || fallback : fallback;
    }
    return out;
  }, [categoryIds, categoryPricing, showPerCategoryRates, pricing30mInr]);

  const toggleHub = (hubName: string) => {
    audio.playClick();
    setHubs((prev) =>
      prev.includes(hubName)
        ? prev.length > 1
          ? prev.filter((h) => h !== hubName)
          : prev
        : [...prev, hubName].slice(0, 6)
    );
  };

  const toggleCategory = (catId: string) => {
    audio.playClick();
    setCategoryIds((prev) =>
      prev.includes(catId)
        ? prev.length > 1
          ? prev.filter((id) => id !== catId)
          : prev
        : [...prev, catId].slice(0, 6)
    );
    setCategoryPricing((prev) =>
      prev[catId] ? prev : { ...prev, [catId]: buildLinearTiers(Math.max(199, pricing30mInr)) }
    );
  };

  const handleAddCustomHub = () => {
    const clean = customHub.trim();
    if (clean.length < 2) return;
    if (!hubs.includes(clean)) {
      setHubs((prev) => [...prev, clean].slice(0, 6));
      audio.playClick();
    }
    setCustomHub("");
  };

  const handleAddActivity = () => {
    const clean = newActivity.trim();
    if (clean.length < 3) return;
    if (!activities.includes(clean)) {
      setActivities((prev) => [...prev, clean].slice(0, 8));
      audio.playClick();
    }
    setNewActivity("");
  };

  const handleAddSkill = (skillLabel?: string) => {
    const clean = (skillLabel ?? newSkill).trim();
    if (clean.length < 2) return;
    if (!skills.includes(clean)) {
      setSkills((prev) => [...prev, clean].slice(0, 8));
      audio.playClick();
    }
    if (!skillLabel) setNewSkill("");
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setNotice(null);
    setUploadingAvatar(true);
    try {
      const res = await uploadProfileAvatar(file);
      if (res.downloadUrl) {
        setAvatarUrl(res.downloadUrl);
        setNotice("Photo saved. It stays blurred until you accept a request.");
      }
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not upload photo (JPG, PNG, or WebP under 3 MB).");
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const processKycFiles = async (files: File[]) => {
    if (files.length === 0) return;
    setErrorMsg(null);
    setNotice(null);
    setUploadingKyc(true);
    try {
      const remainingSlots = Math.max(0, 5 - verificationDocPaths.length);
      if (remainingSlots === 0) {
        throw new Error("Maximum 5 files can be attached.");
      }
      const nextPaths: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const uploaded = await uploadKycDocument(file, "partner_kyc");
        nextPaths.push(uploaded.storagePath);
      }
      setVerificationDocPaths((prev) => [...prev, ...nextPaths].slice(0, 5));
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || "Use JPG, PNG, WebP, or PDF (max 5 MB).");
    } finally {
      setUploadingKyc(false);
    }
  };

  const handleKycDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from<File>(e.target.files) : [];
    await processKycFiles(files);
    e.target.value = "";
  };

  const goToStep = (nextStep: WizardStep) => {
    setErrorMsg(null);
    setNotice(null);
    if (nextStep > step) {
      if (step === 1) {
        if (displayName.trim().length < 2) {
          setErrorMsg("Enter your name (at least 2 letters) to continue.");
          return;
        }
        if (!gender) {
          setErrorMsg("Pick your gender to continue.");
          return;
        }
        if (bio.trim().length < 20) {
          setBio(
            "Friendly, punctual hangout partner in Gurugram & Delhi. Always up for good vibes and safe public meetups."
          );
        }
      }
      if (step === 2 && pricing30mInr < 199) {
        setErrorMsg("Set your 30-min rate to ₹199 or more.");
        return;
      }
    }
    audio.playClick();
    setStepDirection(nextStep >= step ? 1 : -1);
    setStep(nextStep);
    wizardTopRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const submitPartnerApplication = async () => {
    if (!firebaseUser) return;
    if (!gender) {
      setStepDirection(-1);
      setStep(1);
      setErrorMsg("Pick your gender before submitting.");
      return;
    }
    if (pricing30mInr < 199) {
      setStepDirection(2 >= step ? 1 : -1);
      setStep(2);
      setErrorMsg("Set your 30-min rate to ₹199 or more.");
      return;
    }
    setSaving(true);
    setNotice(null);
    setErrorMsg(null);
    audio.playClick();

    try {
      const linear = buildLinearTiers(Math.max(199, pricing30mInr || 199));
      const finalBio =
        bio.trim().length >= 20
          ? bio.trim()
          : "Friendly, punctual hangout partner in Gurugram & Delhi. Always up for good vibes and safe public meetups.";

      const result = await savePartnerApplication({
        uid: firebaseUser.uid,
        displayName,
        gender,
        city,
        hubs: hubs.length > 0 ? hubs : [CITY_HUB_SUGGESTIONS[city][0]],
        bio: finalBio,
        avatarUrl: avatarUrl || undefined,
        categoryIds: categoryIds.length > 0 ? categoryIds : ["rackets"],
        activities: activities.length > 0 ? activities : ["Park Walk & Coffee"],
        skills,
        pricing30mInr: linear.pricing30mInr,
        pricing1hInr: linear.pricing1hInr,
        pricing2hInr: linear.pricing2hInr,
        pricing3hInr: linear.pricing3hInr,
        categoryPricing: activeCategoryPricing,
        isActive,
        phone,
        email,
        govtIdType,
        govtIdLast4,
        verificationDocPaths,
        upiId,
        emergencyContact: (userProfile as UserProfile | null)?.emergencyContact,
        existingPartnerProfile: partnerProfile,
        existingPrivateDetails: privateDetails,
        existingUserProfile: userProfile,
      });

      window.gtag?.("event", "partner_application_completed", {
        event_category: "partner",
        event_label: city,
        city,
      });
      audio.playSuccess();
      if (!partnerProfile) {
        setJustSubmitted(result);
      } else {
        setNotice(
          result.verificationStatus === "approved"
            ? "Saved live! Your profile is updated."
            : "Saved! Pending quick ID approval."
        );
      }
      onSaved?.(result);
    } catch (err: any) {
      setErrorMsg(err?.message || "Please double-check phone, email, UPI ID, and ID digits.");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      goToStep((step + 1) as WizardStep);
      return;
    }
    await submitPartnerApplication();
  };

  const handleSaveRatesLive = async () => {
    if (!partnerProfile || pricing30mInr < 199) return;
    setSavingRates(true);
    setNotice(null);
    setErrorMsg(null);
    audio.playClick();
    try {
      const linear = buildLinearTiers(Math.max(199, pricing30mInr || 199));
      await updatePartnerPricing({
        partnerId: partnerProfile.partnerId,
        pricing30mInr: linear.pricing30mInr,
        pricing1hInr: linear.pricing1hInr,
        pricing2hInr: linear.pricing2hInr,
        pricing3hInr: linear.pricing3hInr,
        categoryPricing: activeCategoryPricing,
      });
      audio.playSuccess();
      setNotice(`Rate saved: ₹${linear.pricing30mInr} / 30 min.`);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not update your rate.");
    } finally {
      setSavingRates(false);
    }
  };

  const isApproved = partnerProfile?.verificationStatus === "approved";
  const hasRealReviews = Boolean(
    partnerProfile && (partnerProfile.completedCount || 0) > 0 && partnerProfile.ratingAvg
  );

  // Instant celebratory completion state
  if (justSubmitted) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="bg-white border border-[#0021A5]/12 rounded-3xl p-7 sm:p-10 text-center max-w-lg mx-auto shadow-[0_20px_48px_-24px_rgba(0,33,165,0.24)] space-y-5 my-2"
      >
        <div className="w-14 h-14 rounded-full bg-[#19C37D]/15 text-[#108A54] mx-auto flex items-center justify-center">
          <AnimatedCheckmark className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1230] tracking-tight">
            You&apos;re in, {displayName.trim().split(" ")[0] || "friend"}!
          </h3>
          <p className="text-sm text-[#475569] leading-relaxed">
            {city} · <strong className="text-[#0021A5] tabular-nums">₹{fee30m.partnerPayoutInr} / 30 min</strong> · You keep 100% via UPI.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
          {onOpenAvailabilityTab && (
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onOpenAvailabilityTab();
              }}
              className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Calendar className="w-4 h-4" />
              <span>Pick Open Slots</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              setJustSubmitted(null);
            }}
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-full bg-white hover:bg-[#F3F7FF] border border-[#0021A5]/20 text-[#0021A5] font-bold text-sm cursor-pointer transition-colors"
          >
            Edit Profile
          </button>
        </div>
      </motion.div>
    );
  }

  const previewCard = (
    <div className="bg-white border border-[#0021A5]/12 rounded-3xl overflow-hidden shadow-[0_12px_30px_-18px_rgba(0,33,165,0.2)]">
      <div className="bg-[#0021A5] text-white px-4 py-3 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-[#3BACFD] inline-flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5" />
          <span>Preview</span>
        </span>
        <span className="text-[11px] font-semibold text-white/80">
          {city}
        </span>
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-11 h-11 rounded-2xl bg-[#F3F7FF] border border-[#0021A5]/12 overflow-hidden flex items-center justify-center shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName || "Host"}
                  className="w-full h-full object-cover blur-[3px] scale-105"
                />
              ) : (
                <span className="font-display text-base font-extrabold text-[#0021A5]">
                  {(displayName || "H")[0].toUpperCase()}
                </span>
              )}
              <span className="absolute inset-0 bg-[#0021A5]/22 flex items-center justify-center">
                <Lock className="w-3.5 h-3.5 text-white drop-shadow" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h4 className="font-display text-sm font-extrabold text-[#0B1230] truncate">
                  {displayName.trim() || "Your Name"}
                </h4>
                {isApproved && <ShieldCheck className="w-3.5 h-3.5 text-[#108A54] shrink-0" />}
              </div>
              <p className="text-[11px] text-[#64748B] truncate">
                {hubs[0] || "Public meetup spot"}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <span className="font-display text-base font-extrabold text-[#0021A5] block leading-none">
              ₹{fee30m.partnerPayoutInr}
            </span>
            <span className="text-[10px] font-semibold text-[#64748B]">/ 30m</span>
          </div>
        </div>

        <p className="font-display text-xs font-bold text-[#0B1230] truncate">
          {activities[0] || "Pick a vibe"}
        </p>

        <div className="pt-2.5 border-t border-[#0B1230]/8 flex items-center justify-between text-[11px] tabular-nums">
          <span className="font-bold text-[#108A54]">You keep 100%</span>
          <span className="text-[#64748B]">
            {hasRealReviews
              ? `${partnerProfile!.ratingAvg.toFixed(1)} · ${partnerProfile!.completedCount} done`
              : "Photo locked until accepted"}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-4 max-w-5xl mx-auto">
      {/* Ultra-Compact Single-Line Stepper */}
      <div
        ref={wizardTopRef}
        className="flex items-center justify-between gap-3 px-1 pt-0.5"
      >
        <div className="flex items-center gap-1.5 sm:gap-2">
          {STEP_META.map((item, idx) => {
            const active = step === item.id;
            const passed = step > item.id;
            return (
              <React.Fragment key={item.id}>
                <button
                  type="button"
                  onClick={() => goToStep(item.id)}
                  className={`relative min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? "bg-[#0021A5] text-white"
                      : passed
                      ? "bg-[#19C37D]/15 text-[#108A54]"
                      : "bg-white border border-[#0021A5]/14 text-[#475569] hover:text-[#0021A5]"
                  }`}
                >
                  <span className="tabular-nums">
                    {passed ? <Check className="w-3.5 h-3.5 stroke-[3]" /> : item.id}
                  </span>
                  <span>{item.label}</span>
                </button>
                {idx < STEP_META.length - 1 && (
                  <span
                    className={`w-4 sm:w-6 h-0.5 rounded-full transition-colors ${
                      step > item.id ? "bg-[#19C37D]" : "bg-[#0021A5]/12"
                    }`}
                  />
                )}
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              setShowMobilePreview((v) => !v);
            }}
            className="lg:hidden min-h-[38px] px-3 py-1.5 rounded-full bg-white border border-[#0021A5]/18 text-[#0021A5] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Preview</span>
          </button>
          <span className="hidden sm:inline text-xs font-bold text-[#64748B]">
            Takes ~60 sec
          </span>
        </div>
      </div>

      {/* Inline Progress Hairline */}
      <div className="w-full h-1 rounded-full bg-[#E8EEF9] overflow-hidden">
        <motion.div
          animate={{ scaleX: step / 3 }}
          transition={{ type: "spring", stiffness: 360, damping: 32 }}
          style={{ transformOrigin: "left" }}
          className="h-full w-full rounded-full bg-gradient-to-r from-[#0021A5] to-[#3BACFD]"
        />
      </div>

      {/* Alerts */}
      <AnimatePresence mode="wait">
        {errorMsg && (
          <motion.div
            key="err"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="px-4 py-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{errorMsg}</span>
          </motion.div>
        )}
        {notice && !errorMsg && (
          <motion.div
            key="ok"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="px-4 py-3 rounded-2xl bg-[#19C37D]/12 border border-[#19C37D]/40 text-xs font-semibold text-[#0B1230] flex items-center gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[#108A54] shrink-0" />
            <span>{notice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Collapsible Mobile Preview */}
      <AnimatePresence>
        {showMobilePreview && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
            className="lg:hidden"
          >
            {previewCard}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 space-y-4">
          <AnimatePresence mode="wait" initial={false}>
            {/* STEP 1: VIBE + ESSENTIALS (fits comfortably in one view!) */}
            {step === 1 && (
              <motion.div
                key="s1"
                initial={{ opacity: 0, x: stepDirection * 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: stepDirection * -18 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white border border-[#0021A5]/12 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230]">
                      Pick your vibe
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      One tap sets up your hangout. Change anything later.
                    </p>
                  </div>
                  {isApproved && (
                    <label className="min-h-[38px] inline-flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-full bg-[#F3F7FF] text-[#0021A5] cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        className="w-4 h-4 accent-[#0021A5]"
                      />
                      <span>Live</span>
                    </label>
                  )}
                </div>

                {/* 6 Crisp Vibe Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {VIBE_PRESETS.map((preset) => {
                    const active = selectedPresetId === preset.id;
                    return (
                      <motion.button
                        key={preset.id}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => applyVibePreset(preset)}
                        className={`min-h-[62px] p-3 rounded-2xl border text-left transition-colors cursor-pointer flex items-center gap-2.5 ${
                          active
                            ? "bg-[#0021A5] text-white border-[#0021A5] shadow-xs"
                            : "bg-[#F8FAFF] hover:bg-[#EEF4FF] text-[#0B1230] border-[#0021A5]/12"
                        }`}
                      >
                        <span className="text-xl shrink-0 leading-none" aria-hidden="true">
                          {preset.emoji}
                        </span>
                        <div className="min-w-0">
                          <span className="block text-xs font-extrabold truncate leading-tight">
                            {preset.title}
                          </span>
                          <span
                            className={`block text-[10px] truncate mt-0.5 ${
                              active ? "text-[#3BACFD]" : "text-[#64748B]"
                            }`}
                          >
                            {preset.tagline}
                          </span>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>

                {/* Essential 3 Inputs in One Clean Row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Rohan Mehta"
                      className="w-full min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">
                      Gender *
                    </label>
                    <select
                      required
                      value={gender}
                      onChange={(e) => setGender(e.target.value as UserGender | "")}
                      className="w-full min-h-[44px]"
                    >
                      <option value="">Select</option>
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">
                      City *
                    </label>
                    <div className="grid grid-cols-2 rounded-xl bg-[#F1F5FF] p-1 border border-[#0021A5]/12 h-[44px]">
                      {(["Gurugram", "Delhi"] as const).map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setCity(c);
                            setHubs([CITY_HUB_SUGGESTIONS[c][0]]);
                          }}
                          className={`rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                            city === c ? "bg-[#0021A5] text-white" : "text-[#475569]"
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Optional Customize Drawer (keeps Step 1 ultra-short!) */}
                <div className="border-t border-[#0B1230]/8 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setShowCustomizeDetails((v) => !v);
                    }}
                    className="w-full min-h-[38px] flex items-center justify-between text-xs font-bold text-[#0021A5] cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Customize photo, bio, spots &amp; skills (optional)</span>
                    </span>
                    {showCustomizeDetails ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  <AnimatePresence>
                    {showCustomizeDetails && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-4 space-y-5">
                          {/* Photo */}
                          <div className="flex items-center gap-3.5">
                            <div className="w-14 h-14 rounded-2xl bg-[#F3F7FF] border border-[#0021A5]/15 overflow-hidden flex items-center justify-center shrink-0">
                              {avatarUrl ? (
                                <img
                                  src={avatarUrl}
                                  alt={displayName || "Avatar"}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <Camera className="w-5 h-5 text-[#0021A5]/45" />
                              )}
                            </div>
                            <div>
                              <label className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[#0021A5]/22 bg-white hover:bg-[#F3F7FF] text-xs font-bold text-[#0021A5] cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                <span>{uploadingAvatar ? "Uploading..." : avatarUrl ? "Change Photo" : "Add Photo"}</span>
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png,image/webp"
                                  className="hidden"
                                  disabled={uploadingAvatar}
                                  onChange={handleAvatarUpload}
                                />
                              </label>
                              <p className="text-[11px] text-[#64748B] mt-1">
                                Stays hidden until you accept a request.
                              </p>
                            </div>
                          </div>

                          {/* Bio */}
                          <div>
                            <label className="block text-xs font-bold text-[#0B1230] mb-1">
                              Short Bio
                            </label>
                            <textarea
                              rows={2}
                              maxLength={400}
                              value={bio}
                              onChange={(e) => setBio(e.target.value)}
                              placeholder="What makes hanging out with you easy and fun?"
                              className="w-full"
                            />
                          </div>

                          {/* Meetup Spots */}
                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-[#0B1230]">
                              Meetup Spots in {city}
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {Array.from(new Set([...CITY_HUB_SUGGESTIONS[city], ...hubs])).map(
                                (hub) => {
                                  const selected = hubs.includes(hub);
                                  return (
                                    <button
                                      key={hub}
                                      type="button"
                                      onClick={() => toggleHub(hub)}
                                      className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold border cursor-pointer transition-colors ${
                                        selected
                                          ? "bg-[#0021A5] text-white border-[#0021A5]"
                                          : "bg-[#F8FAFF] text-[#475569] border-[#0021A5]/15"
                                      }`}
                                    >
                                      {hub}
                                    </button>
                                  );
                                }
                              )}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={customHub}
                                onChange={(e) => setCustomHub(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddCustomHub();
                                  }
                                }}
                                placeholder={`Add a ${city} spot...`}
                                className="flex-1 min-h-[40px] text-xs"
                              />
                              <button
                                type="button"
                                onClick={handleAddCustomHub}
                                className="min-h-[40px] px-3.5 rounded-xl bg-[#F3F7FF] text-[#0021A5] text-xs font-bold cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          </div>

                          {/* Categories & Experience Title */}
                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-[#0B1230]">
                              Categories &amp; Activity Title
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {(categories.length > 0
                                ? categories
                                : [
                                    { categoryId: "running", name: "Morning Runs", emoji: "🏃" },
                                    { categoryId: "rackets", name: "Rackets", emoji: "🏸" },
                                    { categoryId: "hike", name: "Walk & Trail", emoji: "🥾" },
                                    { categoryId: "games_cafe", name: "Chess & Games", emoji: "♟️" },
                                    { categoryId: "photowalk", name: "Photo Walk", emoji: "📸" },
                                    { categoryId: "founder_jam", name: "Startup Talk", emoji: "☕" },
                                  ]
                              ).map((cat) => {
                                const active = categoryIds.includes(cat.categoryId);
                                return (
                                  <button
                                    key={cat.categoryId}
                                    type="button"
                                    onClick={() => toggleCategory(cat.categoryId)}
                                    className={`min-h-[34px] px-3 py-1 rounded-full text-xs font-bold border cursor-pointer ${
                                      active
                                        ? "bg-[#0021A5] text-white border-[#0021A5]"
                                        : "bg-[#F8FAFF] text-[#475569] border-[#0021A5]/15"
                                    }`}
                                  >
                                    {cat.emoji || "✨"} {cat.name}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {activities.map((act) => (
                                <span
                                  key={act}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3F7FF] text-xs font-semibold text-[#0B1230]"
                                >
                                  <span>{act}</span>
                                  {activities.length > 1 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setActivities((prev) => prev.filter((a) => a !== act))
                                      }
                                      className="text-rose-600 cursor-pointer"
                                      aria-label={`Remove ${act}`}
                                    >
                                      <Trash2 className="w-3 h-3" />
                                    </button>
                                  )}
                                </span>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newActivity}
                                onChange={(e) => setNewActivity(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddActivity();
                                  }
                                }}
                                placeholder="Add custom hangout title..."
                                className="flex-1 min-h-[40px] text-xs"
                              />
                              <button
                                type="button"
                                onClick={handleAddActivity}
                                className="min-h-[40px] px-3.5 rounded-xl bg-[#0021A5] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add</span>
                              </button>
                            </div>
                          </div>

                          {/* Skills */}
                          <div className="space-y-2">
                            <label className="block text-xs font-bold text-[#0B1230]">
                              Skills
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                              {SKILL_SUGGESTIONS.map((s) => {
                                const active = skills.includes(s);
                                return (
                                  <button
                                    key={s}
                                    type="button"
                                    onClick={() =>
                                      active
                                        ? setSkills((prev) => prev.filter((x) => x !== s))
                                        : handleAddSkill(s)
                                    }
                                    className={`min-h-[32px] px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                                      active
                                        ? "bg-[#3BACFD] text-[#0021A5] border-[#3BACFD]"
                                        : "bg-white text-[#475569] border-[#0021A5]/15"
                                    }`}
                                  >
                                    {active ? "✓ " : "+ "}
                                    {s}
                                  </button>
                                );
                              })}
                            </div>
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={newSkill}
                                onChange={(e) => setNewSkill(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.preventDefault();
                                    handleAddSkill();
                                  }
                                }}
                                placeholder="Add custom skill..."
                                className="flex-1 min-h-[40px] text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => handleAddSkill()}
                                className="min-h-[40px] px-3.5 rounded-xl bg-[#F3F7FF] text-[#0021A5] text-xs font-bold cursor-pointer"
                              >
                                Add
                              </button>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            )}

            {/* STEP 2: ONE SIMPLE 30-MIN RATE */}
            {step === 2 && (
              <motion.div
                key="s2"
                initial={{ opacity: 0, x: stepDirection * 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: stepDirection * -18 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white border border-[#0021A5]/12 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230]">
                      Your 30-minute rate
                    </h3>
                    <p className="text-xs text-[#64748B] mt-0.5">
                      0% commission — you keep 100% via UPI. Food &amp; tickets are separate.
                    </p>
                  </div>
                  {partnerProfile && (
                    <button
                      type="button"
                      disabled={savingRates || pricing30mInr < 199}
                      onClick={() => void handleSaveRatesLive()}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#3BACFD] text-[#0021A5] text-xs font-extrabold cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      {savingRates ? "Saving..." : "Save Live"}
                    </button>
                  )}
                </div>

                {/* Big Rate Readout + Slider */}
                <div className="space-y-3">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-3xl sm:text-4xl font-extrabold text-[#0021A5] tabular-nums">
                        ₹
                      </span>
                      <input
                        type="number"
                        required
                        min={199}
                        max={10000}
                        value={pricing30mInr}
                        onChange={(e) => applyBase30mRate(Number(e.target.value))}
                        className="w-28 font-display text-3xl sm:text-4xl font-extrabold text-[#0021A5] tabular-nums bg-transparent border-b-2 border-[#0021A5]/25 focus:border-[#0021A5] outline-none px-1 py-0.5"
                      />
                      <span className="text-sm font-bold text-[#64748B]">/ 30 min</span>
                    </div>

                    <div className="text-xs tabular-nums space-y-0.5 sm:text-right">
                      <p className="font-extrabold text-[#108A54]">
                        You earn ₹{fee30m.partnerPayoutInr} (100%)
                      </p>
                      <p className="text-[#64748B]">
                        Seeker pays ₹{fee30m.totalPayableInr} (+10% fee &amp; 18% GST)
                      </p>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={199}
                    max={999}
                    step={10}
                    value={Math.min(999, Math.max(199, pricing30mInr || 199))}
                    onChange={(e) => applyBase30mRate(Number(e.target.value))}
                    aria-label="30-minute rate slider"
                    className="w-full accent-[#0021A5]"
                  />

                  <div className="grid grid-cols-4 gap-2">
                    {RATE_PRESETS.map((p) => {
                      const active = pricing30mInr === p.rate30m;
                      return (
                        <button
                          key={p.rate30m}
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            applyBase30mRate(p.rate30m);
                          }}
                          className={`min-h-[44px] rounded-xl border text-center cursor-pointer transition-colors ${
                            active
                              ? "bg-[#0021A5] text-white border-[#0021A5]"
                              : "bg-[#F8FAFF] hover:bg-[#EEF4FF] text-[#0B1230] border-[#0021A5]/12"
                          }`}
                        >
                          <span className="block text-xs font-extrabold tabular-nums">
                            ₹{p.rate30m}
                          </span>
                          <span
                            className={`block text-[10px] ${
                              active ? "text-[#3BACFD]" : "text-[#64748B]"
                            }`}
                          >
                            {p.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Auto Linear Totals + Compact Estimator */}
                <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#0B1230]/8 tabular-nums">
                  {[
                    { label: "30 min", value: fee30m.partnerPayoutInr },
                    { label: "1 hour", value: fee1h.partnerPayoutInr },
                    { label: "2 hours", value: fee2h.partnerPayoutInr },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-xl bg-[#F8FAFF] py-2.5 px-2 text-center"
                    >
                      <span className="block text-[11px] font-semibold text-[#64748B]">
                        {item.label}
                      </span>
                      <span className="font-display text-base font-extrabold text-[#0021A5]">
                        ₹{item.value.toLocaleString("en-IN")}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#F3F7FF] px-4 py-3 tabular-nums">
                  <div className="flex items-center gap-3 flex-1 min-w-[180px]">
                    <span className="text-xs font-bold text-[#0B1230] whitespace-nowrap">
                      {sessionsPerWeekSim} hrs/wk
                    </span>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      value={sessionsPerWeekSim}
                      onChange={(e) => setSessionsPerWeekSim(Number(e.target.value))}
                      aria-label="Hours hosted per week"
                      className="w-full accent-[#0021A5]"
                    />
                  </div>
                  <p className="text-sm font-extrabold text-[#0021A5] whitespace-nowrap">
                    ~₹{monthlyEstimate.toLocaleString("en-IN")}/mo
                  </p>
                </div>

                {categoryIds.length > 1 && (
                  <div className="pt-1 border-t border-[#0B1230]/8">
                    <button
                      type="button"
                      onClick={() => {
                        audio.playClick();
                        setShowPerCategoryRates((v) => !v);
                      }}
                      className="w-full min-h-[36px] flex items-center justify-between text-xs font-bold text-[#0021A5] cursor-pointer"
                    >
                      <span>Different rate per category? (optional)</span>
                      {showPerCategoryRates ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>

                    <AnimatePresence>
                      {showPerCategoryRates && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: "auto" }}
                          exit={{ opacity: 0, height: 0 }}
                          className="overflow-hidden"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2.5">
                            {categoryIds.map((catId) => {
                              const catMeta = categories.find((c) => c.categoryId === catId);
                              const label =
                                catMeta?.name ||
                                CATEGORY_SHORT_LABELS[catId] ||
                                catId.replace(/_/g, " ");
                              return (
                                <label
                                  key={catId}
                                  className="flex items-center justify-between gap-2 rounded-xl bg-[#F8FAFF] px-3 py-2 text-xs font-bold"
                                >
                                  <span className="truncate">
                                    {catMeta?.emoji || "✨"} {label}
                                  </span>
                                  <input
                                    type="number"
                                    min={199}
                                    max={10000}
                                    value={
                                      categoryPricing[catId]?.pricing30mInr ||
                                      Math.max(199, pricing30mInr)
                                    }
                                    onChange={(e) => {
                                      const val = Math.max(199, Number(e.target.value) || 199);
                                      setCategoryPricing((prev) => ({
                                        ...prev,
                                        [catId]: buildLinearTiers(val),
                                      }));
                                    }}
                                    className="w-20 text-xs tabular-nums bg-white"
                                  />
                                </label>
                              );
                            })}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </motion.div>
            )}

            {/* STEP 3: QUICK ID & GO LIVE */}
            {step === 3 && (
              <motion.div
                key="s3"
                initial={{ opacity: 0, x: stepDirection * 18 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: stepDirection * -18 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="bg-white border border-[#0021A5]/12 rounded-3xl p-5 sm:p-6 space-y-4 shadow-2xs"
              >
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230] flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#0021A5]" />
                    <span>Almost done</span>
                  </h3>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Kept private for safety checks and 100% UPI payouts. Never shown publicly.
                  </p>
                </div>

                {syncedKycFromSeeker && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#108A54] shrink-0" />
                    <span>
                      ID synced ({userProfile?.govtIdType || govtIdType} ••••
                      {userProfile?.govtIdLast4 || govtIdLast4})
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">
                      WhatsApp Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
                      placeholder="98XXXXXXXX"
                      className="w-full min-h-[44px] tabular-nums"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">
                      Email *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@email.com"
                      className="w-full min-h-[44px]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">
                      UPI ID *
                    </label>
                    <input
                      type="text"
                      required
                      value={upiId}
                      onChange={(e) => setUpiId(e.target.value)}
                      placeholder="name@okicici"
                      className="w-full min-h-[44px]"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-[#0B1230] mb-1">
                        Govt ID *
                      </label>
                      <select
                        value={govtIdType}
                        onChange={(e) => setGovtIdType(e.target.value as GovtIdType)}
                        className="w-full min-h-[44px]"
                      >
                        <option value="Aadhaar">Aadhaar</option>
                        <option value="PAN">PAN</option>
                        <option value="Passport">Passport</option>
                        <option value="Driving License">DL</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#0B1230] mb-1">
                        Last 4 *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={4}
                        value={govtIdLast4}
                        onChange={(e) =>
                          setGovtIdLast4(e.target.value.replace(/\D/g, "").slice(0, 4))
                        }
                        placeholder="4829"
                        className="w-full min-h-[44px] tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                {/* Slim Drag & Drop ID Row */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingKyc(true);
                  }}
                  onDragLeave={() => setIsDraggingKyc(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingKyc(false);
                    const dropped = Array.from<File>(e.dataTransfer.files || []);
                    void processKycFiles(dropped);
                  }}
                  className={`px-4 py-3 rounded-2xl border border-dashed flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors ${
                    isDraggingKyc
                      ? "bg-[#E7F2FF] border-[#3BACFD]"
                      : "bg-[#F8FAFF] border-[#0021A5]/20"
                  }`}
                >
                  <span className="text-xs font-semibold text-[#475569]">
                    {verificationDocPaths.length > 0
                      ? `${verificationDocPaths.length} ID file(s) attached`
                      : "Attach ID photo/PDF (optional, speeds up approval)"}
                  </span>
                  <div className="flex items-center gap-2">
                    <label className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white border border-[#0021A5]/22 text-[#0021A5] text-xs font-bold cursor-pointer shrink-0 hover:bg-[#F3F7FF]">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingKyc ? "Uploading..." : "Upload"}</span>
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        className="hidden"
                        disabled={uploadingKyc}
                        onChange={handleKycDocUpload}
                      />
                    </label>
                  </div>
                </div>

                {verificationDocPaths.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {verificationDocPaths.map((p, idx) => (
                      <span
                        key={p}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#19C37D]/10 text-[#0B1230] text-[11px] font-semibold"
                      >
                        <FileText className="w-3 h-3 text-[#108A54]" />
                        <span>Doc {idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setVerificationDocPaths((prev) => prev.filter((item) => item !== p))
                          }
                          className="text-rose-600 cursor-pointer"
                          aria-label="Remove file"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Clean Action Bar */}
          <div className="flex items-center justify-between gap-3 pt-1">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => goToStep((step - 1) as WizardStep)}
                className="min-h-[46px] px-5 py-2.5 rounded-full bg-white border border-[#0B1230]/14 hover:bg-[#F3F7FF] text-[#0B1230] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2 ml-auto">
              {partnerProfile && step < 3 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void submitPartnerApplication()}
                  className="min-h-[46px] px-4 py-2.5 rounded-full bg-white border border-[#0021A5]/22 text-[#0021A5] font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save"}
                </button>
              )}

              {step < 3 ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={() => goToStep((step + 1) as WizardStep)}
                  className="min-h-[46px] px-6 py-2.5 rounded-full bg-[#0021A5] hover:bg-[#001a85] text-white font-extrabold text-sm inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
              ) : (
                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.97 }}
                  disabled={saving || uploadingKyc || uploadingAvatar}
                  className="min-h-[46px] px-6 py-2.5 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-sm inline-flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-60"
                >
                  <span>
                    {saving ? "Saving..." : partnerProfile ? "Save Changes" : "Submit & Go Live"}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </motion.button>
              )}
            </div>
          </div>
        </div>

        {/* Sleek Sticky Preview Column (Desktop Only) */}
        <div className="hidden lg:block lg:col-span-4 sticky top-20 space-y-3">
          {previewCard}
          <div className="px-2 space-y-1.5 text-[11px] text-[#64748B]">
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#108A54] shrink-0" />
              <span>Photo stays hidden until accepted</span>
            </p>
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#108A54] shrink-0" />
              <span>Public spots across Gurugram &amp; Delhi</span>
            </p>
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#108A54] shrink-0" />
              <span>0% commission · 100% UPI payout</span>
            </p>
          </div>
        </div>
      </div>
    </form>
  );
}
