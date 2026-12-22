import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  FileText,
  IndianRupee,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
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
  getDefaultRatesForCategory,
  getPartnerRatesForCategory,
  savePartnerApplication,
  updatePartnerPricing,
} from "../lib/partners";
import { BookingRecord } from "../lib/bookings";
import { BookingRequestRecord } from "../lib/marketplace";
import { uploadKycDocument, uploadProfileAvatar } from "../lib/storage";
import { audio } from "../utils/audio";
import RateOptimizerCard from "./RateOptimizerCard";
import WeeklyAvailabilityGrid from "./WeeklyAvailabilityGrid";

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
  "Portrait & Street Framing",
  "Event & Gala Plus-One Etiquette",
  "Founder Pitch & Product Strategy",
  "First-Aid & Warmups",
  "Bilingual (English / Hindi)",
];

const BIO_VIBE_STARTERS = [
  "Early-morning badminton & 5K pacing buddy around CyberHub & Sector 29. Zero judgement, great rallies, and punctual meetups!",
  "Slow-coffee & strategy chess host around Khan Market / 32nd Avenue. Always up for good playlists, clean boards, and easy conversations.",
  "Weekend nature walks, golden-hour street frames, and mindful trails. Happy to pace beginners and explore public NCR spots safely.",
];

type WizardStep = 1 | 2 | 3 | 4;
type SimDurationMode = "mix" | "30m" | "60m" | "120m" | "180m";

interface RatePreset {
  id: string;
  label: string;
  tag: string;
  p30: number;
  p60: number;
  p120: number;
  p180: number;
}

const RATE_PRESETS: RatePreset[] = [
  { id: "starter", label: "Starter", tag: "₹199/30m", p30: 199, p60: 349, p120: 649, p180: 899 },
  { id: "popular", label: "Popular NCR", tag: "₹249/30m", p30: 249, p60: 449, p120: 829, p180: 1149 },
  { id: "pro", label: "Active Pro", tag: "₹349/30m", p30: 349, p60: 599, p120: 1099, p180: 1499 },
  { id: "coach", label: "Coach / VIP", tag: "₹499/30m", p30: 499, p60: 899, p120: 1649, p180: 2299 },
];

const WEEKS_PER_MONTH = 52 / 12; // ~4.333 weeks per calendar month

function scaleTiersFromHourly(hourlyInr: number): {
  p30: number;
  p60: number;
  p120: number;
  p180: number;
} {
  const safe1h = Math.max(249, Math.round(hourlyInr || 349));
  const roundFriendly = (val: number, minVal: number) =>
    Math.max(minVal, Math.round(val / 10) * 10 - 1);
  return {
    p30: safe1h <= 360 ? 199 : Math.min(safe1h, roundFriendly(safe1h * 0.56, 199)),
    p60: safe1h,
    p120: roundFriendly(safe1h * 1.85, safe1h + 100),
    p180: roundFriendly(safe1h * 2.58, safe1h * 2),
  };
}

const STEP_META: { id: WizardStep; shortTitle: string; subtitle: string }[] = [
  { id: 1, shortTitle: "Identity & Vibe", subtitle: "Name, photo & host intro" },
  { id: 2, shortTitle: "Hubs & Skills", subtitle: "Spots, categories & talents" },
  { id: 3, shortTitle: "Rates & Earnings", subtitle: "Time fees & payout simulator" },
  { id: 4, shortTitle: "Synced KYC & Go Live", subtitle: "ID verification & UPI payout" },
];

interface PartnerOnboardingTabProps {
  partnerProfile: PartnerProfileRecord | null;
  privateDetails: PartnerPrivateDetailsRecord | null;
  availabilitySlots?: PartnerAvailabilitySlotRecord[];
  myRequests?: BookingRequestRecord[];
  myBookings?: BookingRecord[];
  requestedWizardStep?: { step: WizardStep; nonce: number } | null;
  onOpenAvailabilityTab?: () => void;
  onSaved?: (res: { partnerId: string; verificationStatus: string }) => void;
}

export default function PartnerOnboardingTab({
  partnerProfile,
  privateDetails,
  availabilitySlots = [],
  myRequests,
  myBookings,
  requestedWizardStep = null,
  onOpenAvailabilityTab,
  onSaved,
}: PartnerOnboardingTabProps) {
  const { firebaseUser, userProfile } = useAuth();
  const [categories, setCategories] = useState<ActivityCategoryRecord[]>([]);
  const [step, setStep] = useState<WizardStep>(requestedWizardStep?.step || 1);
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const [showMobilePreview, setShowMobilePreview] = useState(false);
  const wizardHeaderRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!requestedWizardStep) return;
    setErrorMsg(null);
    setStepDirection(requestedWizardStep.step >= step ? 1 : -1);
    setStep(requestedWizardStep.step);
    wizardHeaderRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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
    "After-Work Doubles Badminton Smash",
  ]);
  const [newActivity, setNewActivity] = useState("");
  const [skills, setSkills] = useState<string[]>([
    "Badminton & Pickleball Rallies",
    "Bilingual (English / Hindi)",
  ]);
  const [newSkill, setNewSkill] = useState("");

  // Session Pricing & Simulator (starts at 30 min minimum from ₹199)
  const [pricing30mInr, setPricing30mInr] = useState(199);
  const [pricing1hInr, setPricing1hInr] = useState(349);
  const [pricing2hInr, setPricing2hInr] = useState(649);
  const [pricing3hInr, setPricing3hInr] = useState(899);
  const [categoryPricing, setCategoryPricing] = useState<Record<string, CategoryRateTier>>({
    rackets: getDefaultRatesForCategory("rackets"),
  });
  const [sessionsPerWeekSim, setSessionsPerWeekSim] = useState(12);
  const [simDurationMode, setSimDurationMode] = useState<SimDurationMode>("mix");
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

  // Hydrate form from existing PartnerProfile, PrivateDetails, or UserProfile fallback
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
          : ["Curated NCR Hangout"]
      );
      setSkills(partnerProfile.skills || []);
      const base30 = partnerProfile.pricing30mInr;
      const base60 = partnerProfile.pricing1hInr;
      const base120 = partnerProfile.pricing2hInr;
      const base180 =
        partnerProfile.pricing3hInr ??
        ((partnerProfile.pricing2hInr || 449) + (partnerProfile.pricing1hInr || 199));
      setPricing30mInr(base30);
      setPricing1hInr(base60);
      setPricing2hInr(base120);
      setPricing3hInr(base180);
      const nextCatPricing: Record<string, CategoryRateTier> = {};
      for (const catId of cats) {
        if (partnerProfile.categoryPricing?.[catId]) {
          nextCatPricing[catId] = getPartnerRatesForCategory(partnerProfile, catId);
        } else if (base60 && base60 !== 199) {
          nextCatPricing[catId] = {
            pricing30mInr: base30,
            pricing1hInr: base60,
            pricing2hInr: base120,
            pricing3hInr: base180,
          };
        } else {
          nextCatPricing[catId] = getDefaultRatesForCategory(catId);
        }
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
          : ["After-Work Badminton Rallies"]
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

  const pricingIssues = useMemo(() => {
    const tooLow1h = pricing1hInr < 199;
    const inverted2h = pricing2hInr < pricing1hInr;
    const inverted3h = pricing3hInr < pricing2hInr;
    const tooLow30m = pricing30mInr < 99;
    return {
      tooLow30m,
      tooLow1h,
      inverted2h,
      inverted3h,
      hasBlockingIssue: tooLow30m || tooLow1h || inverted2h || inverted3h,
    };
  }, [pricing30mInr, pricing1hInr, pricing2hInr, pricing3hInr]);

  const completionChecks = useMemo(() => {
    const step1Done = displayName.trim().length >= 2 && bio.trim().length >= 20;
    const step2Done = hubs.length >= 1 && categoryIds.length >= 1 && activities.length >= 1;
    const step3Done = !pricingIssues.hasBlockingIssue;
    const step4Done =
      phone.replace(/\D/g, "").length >= 10 &&
      govtIdLast4.replace(/\D/g, "").length === 4 &&
      upiId.includes("@");
    const doneCount = [step1Done, step2Done, step3Done, step4Done].filter(Boolean).length;
    return {
      step1Done,
      step2Done,
      step3Done,
      step4Done,
      percent: Math.round((doneCount / 4) * 100),
    };
  }, [displayName, bio, hubs, categoryIds, activities, pricingIssues.hasBlockingIssue, phone, govtIdLast4, upiId]);

  const earningsSummary = useMemo(() => {
    const p30 = Math.max(0, Number(pricing30mInr) || 0);
    const p60 = Math.max(0, Number(pricing1hInr) || 0);
    const p120 = Math.max(0, Number(pricing2hInr) || 0);
    const p180 = Math.max(0, Number(pricing3hInr) || 0);

    // Weighted booking mix reflects real NCR hangout durations (mostly 1h & 2h sessions)
    const grossPerHangout =
      simDurationMode === "30m"
        ? p30
        : simDurationMode === "60m"
        ? p60
        : simDurationMode === "120m"
        ? p120
        : simDurationMode === "180m"
        ? p180
        : p30 * 0.15 + p60 * 0.4 + p120 * 0.3 + p180 * 0.15;

    const netPerHangout = Math.round(grossPerHangout * 0.9);
    const weeklyNet = Math.round(netPerHangout * sessionsPerWeekSim);
    const monthlyNet = Math.round(weeklyNet * WEEKS_PER_MONTH);
    const monthlyHangouts = Math.round(sessionsPerWeekSim * WEEKS_PER_MONTH);

    return {
      netPerHangout,
      weeklyNet,
      monthlyNet,
      monthlyHangouts,
    };
  }, [pricing30mInr, pricing1hInr, pricing2hInr, pricing3hInr, simDurationMode, sessionsPerWeekSim]);

  const toggleCategory = (catId: string) => {
    audio.playClick();
    setCategoryIds((prev) => {
      const next = prev.includes(catId)
        ? prev.length > 1
          ? prev.filter((id) => id !== catId)
          : prev
        : [...prev, catId].slice(0, 8);
      return next;
    });
    setCategoryPricing((prev) =>
      prev[catId] ? prev : { ...prev, [catId]: getDefaultRatesForCategory(catId) }
    );
  };

  const activeCategoryPricing = useMemo(() => {
    const out: Record<string, CategoryRateTier> = {};
    for (const catId of categoryIds) {
      out[catId] = categoryPricing[catId] || getDefaultRatesForCategory(catId);
    }
    return out;
  }, [categoryIds, categoryPricing]);

  const previewRateStats = useMemo(() => {
    const entries = categoryIds.map((catId) => ({
      catId,
      label: CATEGORY_SHORT_LABELS[catId] || catId.replace(/_/g, " "),
      rates: activeCategoryPricing[catId] || {
        pricing30mInr,
        pricing1hInr,
        pricing2hInr,
        pricing3hInr,
      },
    }));
    const h1Values = entries.map((e) => e.rates.pricing1hInr || pricing1hInr || 199);
    const p30Values = entries.map((e) => e.rates.pricing30mInr || pricing30mInr || 99);
    const p2hValues = entries.map((e) => e.rates.pricing2hInr || pricing2hInr || 379);
    const min1h = h1Values.length > 0 ? Math.min(...h1Values) : pricing1hInr || 199;
    const max1h = h1Values.length > 0 ? Math.max(...h1Values) : pricing1hInr || 199;
    return {
      entries,
      min1h,
      max1h,
      min30m: p30Values.length > 0 ? Math.min(...p30Values) : pricing30mInr || 99,
      min2h: p2hValues.length > 0 ? Math.min(...p2hValues) : pricing2hInr || 379,
      varies: max1h > min1h,
    };
  }, [categoryIds, activeCategoryPricing, pricing30mInr, pricing1hInr, pricing2hInr, pricing3hInr]);

  const updateCategoryRateField = (
    catId: string,
    field: keyof CategoryRateTier,
    value: number
  ) => {
    setCategoryPricing((prev) => {
      const current = prev[catId] || getDefaultRatesForCategory(catId);
      return {
        ...prev,
        [catId]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  const toggleHub = (hubName: string) => {
    audio.playClick();
    setHubs((prev) =>
      prev.includes(hubName)
        ? prev.length > 1
          ? prev.filter((h) => h !== hubName)
          : prev
        : [...prev, hubName].slice(0, 8)
    );
  };

  const handleAddCustomHub = () => {
    const clean = customHub.trim();
    if (!clean || clean.length < 2) return;
    if (!hubs.includes(clean)) {
      setHubs((prev) => [...prev, clean].slice(0, 8));
    }
    setCustomHub("");
  };

  const handleAddActivity = () => {
    const clean = newActivity.trim();
    if (!clean || clean.length < 3) return;
    if (!activities.includes(clean)) {
      setActivities((prev) => [...prev, clean].slice(0, 10));
    }
    setNewActivity("");
  };

  const handleAddSkill = (skillLabel?: string) => {
    const clean = (skillLabel ?? newSkill).trim();
    if (!clean || clean.length < 2) return;
    if (!skills.includes(clean)) {
      setSkills((prev) => [...prev, clean].slice(0, 10));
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
        setNotice("Profile photo uploaded! Finish & save below to publish it.");
      }
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          "Could not upload profile photo. Verify Firebase Storage is enabled and rules are deployed."
      );
    } finally {
      setUploadingAvatar(false);
      e.target.value = "";
    }
  };

  const handleKycDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files: File[] = e.target.files ? Array.from<File>(e.target.files) : [];
    if (files.length === 0) return;
    setErrorMsg(null);
    setNotice(null);
    setUploadingKyc(true);
    try {
      const remainingSlots = Math.max(0, 5 - verificationDocPaths.length);
      if (remainingSlots === 0) {
        throw new Error("Maximum 5 verification documents can be attached.");
      }
      const nextPaths: string[] = [];
      for (const file of files.slice(0, remainingSlots)) {
        const uploaded = await uploadKycDocument(file, "partner_kyc");
        nextPaths.push(uploaded.storagePath);
      }
      setVerificationDocPaths((prev) => [...prev, ...nextPaths].slice(0, 5));
      setNotice(
        `${nextPaths.length} verification document(s) encrypted in private storage. Click Save Partner Application to submit.`
      );
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          "Could not upload KYC document. Ensure files are JPG, PNG, WebP, or PDF (≤ 5 MB)."
      );
    } finally {
      setUploadingKyc(false);
      e.target.value = "";
    }
  };

  const validateAndAdvance = (nextStep: WizardStep) => {
    setErrorMsg(null);
    if (nextStep > step) {
      if (step === 1) {
        if (displayName.trim().length < 2) {
          setErrorMsg("Enter a public display name (min 2 characters) to continue.");
          return;
        }
        if (!gender) {
          setErrorMsg("Please select your gender before continuing.");
          return;
        }
        if (bio.trim().length < 20) {
          setErrorMsg("Write a short intro bio (at least 20 characters) — or tap one of the starter prompts!");
          return;
        }
      }
      if (step === 2) {
        if (hubs.length === 0 || activities.length === 0) {
          setErrorMsg("Select at least one meetup hub and one hangout activity.");
          return;
        }
      }
      if (step === 3) {
        if (pricing30mInr < 99) {
          setErrorMsg("30 min minimum rate must be at least ₹99 (recommended ₹199+).");
          return;
        }
        if (pricing1hInr < 199) {
          setErrorMsg(
            "1 hour Hangout Partner rate must be at least ₹199/hr (30-min minimum starts at ₹199+)."
          );
          return;
        }
        if (pricing2hInr < pricing1hInr || pricing3hInr < pricing2hInr) {
          setErrorMsg(
            "Longer hangouts (2 hrs & 3 hrs) cannot be priced lower than shorter tiers — click 'Auto-Scale Tiers' to align them."
          );
          return;
        }
      }
    }
    audio.playClick();
    setStepDirection(nextStep >= step ? 1 : -1);
    setStep(nextStep);
  };

  const submitPartnerApplication = async () => {
    if (!firebaseUser) return;
    if (!gender) {
      setStepDirection(1 >= step ? 1 : -1);
      setStep(1);
      setErrorMsg("Please select your gender before submitting.");
      return;
    }
    if (pricingIssues.hasBlockingIssue) {
      setStepDirection(3 >= step ? 1 : -1);
      setStep(3);
      setErrorMsg(
        pricingIssues.tooLow1h
          ? "Set your 1 hour rate to ₹199+ before saving."
          : "Ensure 2 hours ≥ 1 hour and 3 hours ≥ 2 hours before saving."
      );
      return;
    }
    setSaving(true);
    setNotice(null);
    setErrorMsg(null);
    audio.playClick();

    try {
      const result = await savePartnerApplication({
        uid: firebaseUser.uid,
        displayName,
        gender,
        city,
        hubs,
        bio,
        avatarUrl: avatarUrl || undefined,
        categoryIds,
        activities,
        skills,
        pricing30mInr,
        pricing1hInr,
        pricing2hInr,
        pricing3hInr,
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
      setNotice(
        result.verificationStatus === "approved"
          ? "Partner profile, per-interest pricing, hubs & private KYC details updated live."
          : "Partner application & KYC saved! Your synced status stays Pending until verified by an Admin."
      );
      onSaved?.(result);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not save partner profile. Check required fields.");
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 4 && !partnerProfile) {
      validateAndAdvance((step + 1) as WizardStep);
      return;
    }
    await submitPartnerApplication();
  };

  const handleSaveRatesLive = async () => {
    if (!partnerProfile) return;
    if (pricingIssues.hasBlockingIssue) {
      setErrorMsg(
        pricingIssues.tooLow1h
          ? "Set your 1 hour rate to ₹199+ before publishing."
          : "Ensure 2 hours ≥ 1 hour and 3 hours ≥ 2 hours before publishing."
      );
      return;
    }
    setSavingRates(true);
    setNotice(null);
    setErrorMsg(null);
    audio.playClick();
    try {
      await updatePartnerPricing({
        partnerId: partnerProfile.partnerId,
        pricing30mInr,
        pricing1hInr,
        pricing2hInr,
        pricing3hInr,
        categoryPricing: activeCategoryPricing,
      });
      audio.playSuccess();
      setNotice(
        partnerProfile.verificationStatus === "approved" && partnerProfile.isActive
          ? `Rates published live! Seekers now see your per-interest pricing (starting from ₹${previewRateStats.min1h}/hr).`
          : `Rates saved (starting from ₹${previewRateStats.min1h}/hr)! Seekers will see these exact charges once your profile is approved and visible in Marketplace.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not update partner rates.");
    } finally {
      setSavingRates(false);
    }
  };

  const isApproved = partnerProfile?.verificationStatus === "approved";

  const previewCard = (
    <div className="bg-white border border-[#0A2EB8]/18 rounded-3xl overflow-hidden shadow-[0_14px_34px_-18px_rgba(1,28,146,0.28)]">
      <div className="hh-dark-grid text-white px-5 py-4 flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FFC83D] inline-flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5" />
          <span>Live Seeker Card Preview</span>
        </span>
        <span className="text-[11px] font-bold text-white/75">
          {gender === "female" ? "Women-Only & Open" : "Open Cohort"}
        </span>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative w-12 h-12 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/20 overflow-hidden flex items-center justify-center shrink-0">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={displayName || "Partner"}
                  className="w-full h-full object-cover blur-[3px] scale-105"
                />
              ) : (
                <span className="font-display text-lg font-extrabold text-[#0A2EB8]">
                  {(displayName || "H")[0].toUpperCase()}
                </span>
              )}
              <span
                title="Photo stays blurred until you accept a hangout request"
                className="absolute inset-0 bg-[#011C92]/25 flex items-center justify-center"
              >
                <Lock className="w-3.5 h-3.5 text-white drop-shadow" />
              </span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h4 className="font-display text-base font-extrabold text-[#0B1230] truncate">
                  {displayName.trim() || "Your Host Name"}
                </h4>
                {isApproved && <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0" />}
              </div>
              <p className="text-xs text-[#475569] truncate">
                {city} · {hubs[0] || "NCR Public Spot"}
              </p>
            </div>
          </div>

          <div className="text-right shrink-0 tabular-nums">
            <span className="font-display text-lg font-extrabold text-[#0A2EB8] block leading-none">
              {previewRateStats.varies ? `From ₹${previewRateStats.min1h}` : `₹${previewRateStats.min1h}`}
            </span>
            <span className="text-[10px] font-semibold text-[#64748B] block">
              {previewRateStats.varies ? "per hr · varies by activity" : "1 hr time fee"}
            </span>
            <span className="text-[10px] font-medium text-[#64748B]">
              30m from ₹{previewRateStats.min30m} · 2h from ₹{previewRateStats.min2h}
            </span>
          </div>
        </div>

        <div className="space-y-1.5">
          <p className="font-display text-sm font-bold text-[#0B1230] line-clamp-1">
            {activities[0] || "Curated NCR Hangout"}
          </p>
          <p className="text-xs text-[#475569] line-clamp-3 leading-relaxed">
            {bio.trim() ||
              "Your vibe intro appears here so Seekers know what makes hanging out with you fun and comfortable."}
          </p>
        </div>

        {previewRateStats.entries.length > 0 && (
          <p className="text-[11px] font-bold text-[#011C92] truncate tabular-nums">
            {previewRateStats.entries
              .slice(0, 3)
              .map((e) => `${e.label} ₹${e.rates.pricing1hInr}/hr`)
              .join(" · ")}
          </p>
        )}

        {skills.length > 0 && (
          <p className="text-[11px] font-semibold text-[#0A2EB8] truncate">
            {skills.slice(0, 3).join(" · ")}
          </p>
        )}

        <div className="pt-3 border-t border-[#0B1230]/8 flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1 font-bold text-[#0B1230] tabular-nums">
            <Star className="w-3.5 h-3.5 fill-[#FFC83D] text-[#FFC83D]" />
            <span>
              {(partnerProfile?.ratingAvg || 5.0).toFixed(1)} ·{" "}
              {partnerProfile?.completedCount || 0} hangouts
            </span>
          </span>
          <span className="text-[11px] font-bold text-[#108A54]">
            We hide photos so people choose by interest, not looks. You&apos;ll see it once your request is accepted.
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <form onSubmit={handleSubmit} className="space-y-5 sm:space-y-6">
      {errorMsg && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {notice && (
        <div className="p-4 rounded-2xl bg-[#19C37D]/15 border border-[#19C37D] text-xs font-semibold text-[#0B1230] flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Smooth Step Progress Studio Bar */}
      <div
        ref={wizardHeaderRef}
        className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-4 sm:p-5 space-y-4 shadow-2xs"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0A2EB8] block">
              {partnerProfile ? "Host Studio · Step-by-Step Editor" : "Smooth Guided Partner Onboarding"}
            </span>
            <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230]">
              Step {step} of 4 · {STEP_META[step - 1].shortTitle}
            </h3>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setShowMobilePreview((v) => !v);
              }}
              className="lg:hidden min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showMobilePreview ? "Hide Preview" : "Preview Card"}</span>
            </button>
            <span className="text-xs font-extrabold text-[#0A2EB8] tabular-nums">
              {completionChecks.percent}% ready
            </span>
          </div>
        </div>

        {/* Continuous GPU Progress Track */}
        <div className="w-full h-2 rounded-full bg-[#F3F7FF] overflow-hidden">
          <motion.div
            animate={{ scaleX: Math.max(0.2, completionChecks.percent / 100) }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            style={{ transformOrigin: "left" }}
            className="h-full w-full rounded-full bg-gradient-to-r from-[#0A2EB8] via-[#3DAAFC] to-[#19C37D]"
          />
        </div>

        {/* Interactive 4-Step Tabs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {STEP_META.map((item) => {
            const active = step === item.id;
            const done =
              item.id === 1
                ? completionChecks.step1Done
                : item.id === 2
                ? completionChecks.step2Done
                : item.id === 3
                ? completionChecks.step3Done
                : completionChecks.step4Done;
            return (
              <motion.button
                key={item.id}
                type="button"
                whileTap={{ scale: 0.96 }}
                onClick={() => validateAndAdvance(item.id)}
                className={`relative min-h-[48px] p-2.5 rounded-2xl border text-left transition-colors cursor-pointer flex items-center gap-2 overflow-hidden ${
                  active
                    ? "text-white border-[#011C92] shadow-sm"
                    : "bg-[#F9FBFF] hover:bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="partnerWizardStepHalo"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                    className="absolute inset-0 bg-[#011C92] -z-0"
                  />
                )}
                <span
                  className={`relative z-10 w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center shrink-0 tabular-nums ${
                    active
                      ? "bg-[#3BACFD] text-[#0021A5]"
                      : done
                      ? "bg-[#19C37D] text-white"
                      : "bg-white border border-[#0A2EB8]/20 text-[#0A2EB8]"
                  }`}
                >
                  {done && !active ? "✓" : item.id}
                </span>
                <div className="relative z-10 min-w-0">
                  <span className="block text-xs font-extrabold truncate">
                    {item.shortTitle}
                  </span>
                  <span
                    className={`block text-[10px] truncate ${
                      active ? "text-white/75" : "text-[#64748B]"
                    }`}
                  >
                    {item.subtitle}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Collapsible Mobile Live Card Preview */}
      <AnimatePresence>
        {showMobilePreview && (
          <motion.div
            initial={{ opacity: 0, y: -10, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="lg:hidden"
          >
            {previewCard}
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Step Canvas */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-5">
          <AnimatePresence mode="wait" initial={false}>
          {/* STEP 1: VIBE, PHOTO & HOST BIO */}
          {step === 1 && (
            <motion.div
              key="wizard-step-1"
              initial={{ opacity: 0, x: stepDirection * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: stepDirection * -24 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#0B1230]/8 pb-4">
                <div>
                  <h4 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230]">
                    Your Public Host Identity
                  </h4>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Your photo stays safely hidden behind a lock until you accept a hangout request.
                  </p>
                </div>

                <label
                  className={`inline-flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-xl border shrink-0 ${
                    isApproved
                      ? "bg-[#F3F7FF] border-[#0A2EB8]/20 text-[#0B1230] cursor-pointer"
                      : "bg-slate-50 border-slate-200 text-slate-500 cursor-not-allowed"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isApproved ? isActive : false}
                    disabled={!isApproved}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="w-4 h-4 accent-[#0A2EB8]"
                  />
                  <span>{isApproved ? "Visible in Marketplace" : "Unlocks after approval"}</span>
                </label>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-[#F3F7FF] border-2 border-[#0A2EB8]/20 overflow-hidden flex items-center justify-center shrink-0">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={displayName || "Partner avatar"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Camera className="w-7 h-7 text-[#0A2EB8]/50" />
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#0A2EB8]/25 bg-white hover:bg-[#F3F7FF] text-xs font-bold text-[#0A2EB8] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingAvatar ? "Uploading photo..." : avatarUrl ? "Change Profile Photo" : "Upload Profile Photo"}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      disabled={uploadingAvatar}
                      onChange={handleAvatarUpload}
                    />
                  </label>
                  <p className="text-[11px] text-[#475569]">
                    Warm smiling outdoor or sports portrait works best (JPG, PNG, WebP · max 3 MB).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">
                    Public Display Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Ananya Sharma"
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">
                    Gender Cohort Eligibility *
                  </label>
                  <select
                    required
                    value={gender}
                    onChange={(e) => setGender(e.target.value as UserGender | "")}
                    className="w-full"
                  >
                    <option value="">Select gender</option>
                    <option value="female">Female (Open + Women-Only Cohorts)</option>
                    <option value="male">Male (Open Cohort)</option>
                    <option value="other">Other (Open Cohort)</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="block text-xs font-bold text-[#0B1230]">
                    Host Bio &amp; Vibe Intro * (min 20 chars)
                  </label>
                  <span className="text-[11px] font-semibold text-[#64748B] tabular-nums">
                    {bio.trim().length} / 500
                  </span>
                </div>
                <textarea
                  required
                  rows={3}
                  maxLength={500}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share your vibe, pacing style, favorite coffee or sports format, and why hanging out with you feels natural..."
                  className="w-full"
                />

                <div className="mt-2.5 space-y-1.5">
                  <span className="text-[11px] font-bold text-[#0A2EB8] block">
                    Need inspiration? Tap a starter vibe &amp; customize it:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {BIO_VIBE_STARTERS.map((starter, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setBio(starter);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#F3F7FF] hover:bg-blue-100/80 border border-[#0A2EB8]/15 text-[11px] font-semibold text-[#011C92] cursor-pointer text-left"
                      >
                        <Sparkles className="w-3 h-3 inline mr-1 text-[#0A2EB8]" />
                        {idx === 0 ? "Badminton & Run Buddy" : idx === 1 ? "Coffee & Chess Host" : "Trails & Photowalks"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 2: CITY, HUBS, CATEGORIES & SKILLS */}
          {step === 2 && (
            <motion.div
              key="wizard-step-2"
              initial={{ opacity: 0, x: stepDirection * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: stepDirection * -24 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-5 sm:p-6 space-y-6"
            >
              <div className="border-b border-[#0B1230]/8 pb-3">
                <h4 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230]">
                  Where &amp; What You Love Hosting
                </h4>
                <p className="text-xs text-[#475569] mt-0.5">
                  Select your NCR hubs, categories, and signature skills so matching Seekers discover you fast.
                </p>
              </div>

              {/* City + Popular Hubs */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <label className="text-xs font-bold text-[#0B1230] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#0A2EB8]" />
                    <span>Primary NCR City &amp; Meetup Hubs</span>
                  </label>
                  <div className="inline-flex rounded-full bg-[#F3F7FF] p-1 border border-[#0A2EB8]/15">
                    {(["Gurugram", "Delhi"] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setCity(c);
                          setHubs([CITY_HUB_SUGGESTIONS[c][0]]);
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                          city === c ? "bg-[#0A2EB8] text-white" : "text-[#475569]"
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {Array.from(new Set([...CITY_HUB_SUGGESTIONS[city], ...hubs])).map((hub) => {
                    const selected = hubs.includes(hub);
                    return (
                      <button
                        key={hub}
                        type="button"
                        onClick={() => toggleHub(hub)}
                        className={`min-h-[44px] px-3.5 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          selected
                            ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                            : "bg-[#F9FBFF] text-[#0B1230] border-[#0A2EB8]/15 hover:bg-[#F3F7FF]"
                        }`}
                      >
                        <span className="truncate">{hub}</span>
                        <span className="text-[11px]">{selected ? "✓" : "+"}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={customHub}
                    onChange={(e) => setCustomHub(e.target.value)}
                    placeholder={`Add custom ${city} public spot...`}
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomHub}
                    className="min-h-[44px] px-4 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Categories */}
              <div>
                <label className="block text-xs font-bold text-[#0B1230] mb-2">
                  Activity Categories ({categoryIds.length} selected) *
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(categories.length > 0
                    ? categories
                    : [
                        { categoryId: "running", name: "Morning Runs", emoji: "🏃" },
                        { categoryId: "rackets", name: "Racket Sports", emoji: "🏸" },
                        { categoryId: "hike", name: "Trails & Hikes", emoji: "🥾" },
                        { categoryId: "games_cafe", name: "Board Games & Coffee", emoji: "♟️" },
                        { categoryId: "photowalk", name: "Photowalks & Art", emoji: "📸" },
                        { categoryId: "founder_jam", name: "Venture Jam & Ideas", emoji: "💡" },
                      ]
                  ).map((cat) => {
                    const active = categoryIds.includes(cat.categoryId);
                    return (
                      <button
                        key={cat.categoryId}
                        type="button"
                        onClick={() => toggleCategory(cat.categoryId)}
                        className={`min-h-[44px] p-2.5 rounded-xl border text-left text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors ${
                          active
                            ? "bg-[#011C92] text-white border-[#011C92]"
                            : "bg-[#F9FBFF] text-[#0B1230] border-[#0A2EB8]/15"
                        }`}
                      >
                        <span>{cat.emoji || "✨"}</span>
                        <span className="truncate">{cat.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hangout Activities */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#0B1230]">
                  Signature Hangout Experiences ({activities.length}) *
                </label>
                <div className="flex flex-wrap gap-2">
                  {activities.map((act) => (
                    <span
                      key={act}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/20 text-xs font-bold text-[#0B1230]"
                    >
                      <span>{act}</span>
                      {activities.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setActivities((prev) => prev.filter((a) => a !== act))
                          }
                          aria-label={`Remove ${act}`}
                          className="text-rose-600 cursor-pointer"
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
                    placeholder="e.g. Sunday Lodhi 5K + Filter Coffee"
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={handleAddActivity}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0A2EB8] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              {/* Skills */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#0B1230]">
                  Skills &amp; Superpowers ({skills.length})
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
                        className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold border cursor-pointer ${
                          active
                            ? "bg-[#19C37D] text-[#0B1230] border-[#19C37D]"
                            : "bg-white text-[#475569] border-[#0A2EB8]/20"
                        }`}
                      >
                        {active ? "✓ " : "+ "}
                        {s}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newSkill}
                    onChange={(e) => setNewSkill(e.target.value)}
                    placeholder="Add custom skill..."
                    className="flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => handleAddSkill()}
                    className="min-h-[44px] px-4 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold cursor-pointer shrink-0"
                  >
                    Add Skill
                  </button>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 3: COMPANION RATES, SMART RATE OPTIMIZER & EARNINGS SIMULATOR */}
          {step === 3 && (
            <motion.div
              key="wizard-step-3"
              initial={{ opacity: 0, x: stepDirection * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: stepDirection * -24 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-5"
            >
              <RateOptimizerCard
                partnerProfile={partnerProfile}
                city={city}
                hubs={hubs}
                categoryIds={categoryIds}
                currentRates={{
                  p30: pricing30mInr,
                  p60: pricing1hInr,
                  p120: pricing2hInr,
                  p180: pricing3hInr,
                }}
                myRequests={myRequests}
                myBookings={myBookings}
                onApplyRates={(next) => {
                  setErrorMsg(null);
                  setPricing30mInr(next.p30);
                  setPricing1hInr(next.p60);
                  setPricing2hInr(next.p120);
                  setPricing3hInr(next.p180);
                }}
              />

              <div className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-5 sm:p-6 space-y-6">
              <div className="border-b border-[#0B1230]/8 pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h4 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230] flex items-center gap-2">
                    <IndianRupee className="w-5 h-5 text-[#0A2EB8]" />
                    <span>Set Your Rate</span>
                  </h4>
                  <p className="text-xs text-[#475569] mt-0.5">
                    You earn <strong>90% net payout directly via UPI</strong>. Partner&apos;s time only. Tickets, food and court fees are paid separately.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      const scaled = scaleTiersFromHourly(pricing1hInr);
                      setPricing30mInr(scaled.p30);
                      setPricing1hInr(scaled.p60);
                      setPricing2hInr(scaled.p120);
                      setPricing3hInr(scaled.p180);
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F3F7FF] hover:bg-blue-100/80 border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold whitespace-nowrap cursor-pointer"
                  >
                    Auto-Scale Tiers from 1 hr
                  </button>
                  {partnerProfile && (
                    <button
                      type="button"
                      disabled={savingRates || pricingIssues.hasBlockingIssue}
                      onClick={() => void handleSaveRatesLive()}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#19C37D] hover:bg-[#14ad6d] text-[#0B1230] text-xs font-extrabold whitespace-nowrap cursor-pointer disabled:opacity-60 shadow-2xs"
                    >
                      {savingRates ? "Publishing..." : "Save Rates Live ✓"}
                    </button>
                  )}
                </div>
              </div>

              {partnerProfile && (!isApproved || !partnerProfile.isActive) && (
                <div className="p-3 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/20 text-[11px] font-semibold text-[#011C92]">
                  {!isApproved
                    ? "These rates sync immediately to your partner profile and will be shown to all Seekers as soon as Admin approves your KYC."
                    : "Your profile is currently hidden from Seekers. Enable 'Visible in Marketplace' in Step 1 so Seekers can book these updated rates."}
                </div>
              )}

              {/* Recommended Rate Presets */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-[#0B1230]">
                    Quick Rate Presets (1-click fill for 30m minimum &amp; +30m upgrades)
                  </span>
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    30 min min starts from ₹199 · Seekers tap +30 min to extend &amp; pay more
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {RATE_PRESETS.map((preset) => {
                    const selected =
                      pricing30mInr === preset.p30 &&
                      pricing1hInr === preset.p60 &&
                      pricing2hInr === preset.p120 &&
                      pricing3hInr === preset.p180;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setErrorMsg(null);
                          setPricing30mInr(preset.p30);
                          setPricing1hInr(preset.p60);
                          setPricing2hInr(preset.p120);
                          setPricing3hInr(preset.p180);
                        }}
                        className={`min-h-[48px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                          selected
                            ? "bg-[#011C92] text-white border-[#011C92]"
                            : "bg-[#F9FBFF] hover:bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15"
                        }`}
                      >
                        <span className="block text-xs font-extrabold whitespace-nowrap">
                          {preset.label}
                        </span>
                        <span
                          className={`block text-[11px] font-semibold tabular-nums whitespace-nowrap ${
                            selected ? "text-[#FFC83D]" : "text-[#0A2EB8]"
                          }`}
                        >
                          {preset.tag} · 2h ₹{preset.p120}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">
                    30 min min (₹) · ₹199+
                  </label>
                  <input
                    type="number"
                    required
                    min={99}
                    max={25000}
                    value={pricing30mInr}
                    onChange={(e) => setPricing30mInr(Number(e.target.value))}
                    className="w-full tabular-nums"
                  />
                  <span className="text-[11px] font-semibold text-[#108A54] block mt-1 tabular-nums">
                    You keep ₹{Math.round((pricing30mInr || 0) * 0.9)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">
                    1 hour (₹) · min ₹199
                  </label>
                  <input
                    type="number"
                    required
                    min={199}
                    max={25000}
                    value={pricing1hInr}
                    onChange={(e) => setPricing1hInr(Number(e.target.value))}
                    className={`w-full tabular-nums ${
                      pricingIssues.tooLow1h ? "border-amber-500 bg-amber-50/40" : ""
                    }`}
                  />
                  <span
                    className={`text-[11px] font-semibold block mt-1 tabular-nums ${
                      pricingIssues.tooLow1h ? "text-amber-800" : "text-[#108A54]"
                    }`}
                  >
                    You keep ₹{Math.round((pricing1hInr || 0) * 0.9)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">2 hours (₹)</label>
                  <input
                    type="number"
                    required
                    min={Math.max(199, pricing1hInr || 199)}
                    max={50000}
                    value={pricing2hInr}
                    onChange={(e) => setPricing2hInr(Number(e.target.value))}
                    className={`w-full tabular-nums ${
                      pricingIssues.inverted2h ? "border-amber-500 bg-amber-50/40" : ""
                    }`}
                  />
                  <span
                    className={`text-[11px] font-semibold block mt-1 tabular-nums ${
                      pricingIssues.inverted2h ? "text-amber-800" : "text-[#108A54]"
                    }`}
                  >
                    You keep ₹{Math.round((pricing2hInr || 0) * 0.9)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">3 hours (₹)</label>
                  <input
                    type="number"
                    required
                    min={Math.max(299, pricing2hInr || 299)}
                    max={75000}
                    value={pricing3hInr}
                    onChange={(e) => setPricing3hInr(Number(e.target.value))}
                    className={`w-full tabular-nums ${
                      pricingIssues.inverted3h ? "border-amber-500 bg-amber-50/40" : ""
                    }`}
                  />
                  <span
                    className={`text-[11px] font-semibold block mt-1 tabular-nums ${
                      pricingIssues.inverted3h ? "text-amber-800" : "text-[#108A54]"
                    }`}
                  >
                    You keep ₹{Math.round((pricing3hInr || 0) * 0.9)}
                  </span>
                </div>
              </div>

              {/* Actionable Pricing Guardrails */}
              {(pricingIssues.tooLow1h || pricingIssues.inverted2h || pricingIssues.inverted3h) && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    {pricingIssues.tooLow1h ? (
                      <p className="font-bold">
                        ₹{pricing1hInr || 0}/hr pays only ₹{Math.round((pricing1hInr || 0) * 0.9 * 12 * WEEKS_PER_MONTH).toLocaleString("en-IN")}/mo even at 12 hangouts/week.
                      </p>
                    ) : (
                      <p className="font-bold">
                        Your 2-hour or 3-hour rate is lower than a shorter hangout tier.
                      </p>
                    )}
                    <p className="text-[11px] text-amber-900">
                      {pricingIssues.tooLow1h
                        ? "Keep 30 min minimum at ₹199+ and 1-hour upgrades at ₹349+ — most NCR hosts earn ₹18,000–₹35,000+/mo."
                        : "Longer hangouts should always scale upward from your 1-hour rate so +30 min upgrades reward your time."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      audio.playClick();
                      setErrorMsg(null);
                      const baseHourly = Math.max(399, pricing1hInr >= 199 ? pricing1hInr : 399);
                      const scaled = scaleTiersFromHourly(baseHourly);
                      setPricing30mInr(scaled.p30);
                      setPricing1hInr(scaled.p60);
                      setPricing2hInr(scaled.p120);
                      setPricing3hInr(scaled.p180);
                    }}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white font-bold text-xs whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {pricingIssues.tooLow1h
                      ? "Apply Popular ₹399/hr Tiers"
                      : `Sync Tiers to ₹${pricing1hInr}/hr`}
                  </button>
                </div>
              )}

              {/* Different Prices Per Interest / Activity */}
              <div className="pt-4 border-t border-[#0B1230]/8 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h5 className="font-display text-sm sm:text-base font-extrabold text-[#0B1230]">
                      Rates by Interest / Activity
                    </h5>
                    <p className="text-[11px] text-[#475569]">
                      Each activity starts with a 30-min minimum (₹199+) and upgrades live in +30 min steps when Seekers add time.
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5">
                  {categoryIds.map((catId) => {
                    const catMeta = categories.find((c) => c.categoryId === catId);
                    const catLabel =
                      catMeta?.name || CATEGORY_SHORT_LABELS[catId] || catId.replace(/_/g, " ");
                    const catRates =
                      activeCategoryPricing[catId] || getDefaultRatesForCategory(catId);
                    return (
                      <div
                        key={catId}
                        className="rounded-2xl bg-[#F9FBFF] border border-[#0A2EB8]/15 p-3.5 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-extrabold text-[#0B1230] inline-flex items-center gap-1.5">
                            <span>{catMeta?.emoji || "✨"}</span>
                            <span>{catLabel}</span>
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-bold text-[#108A54] tabular-nums">
                              You keep ₹{Math.round((catRates.pricing1hInr || 199) * 0.9)}/hr
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                audio.playClick();
                                const scaled = scaleTiersFromHourly(catRates.pricing1hInr);
                                setCategoryPricing((prev) => ({
                                  ...prev,
                                  [catId]: {
                                    pricing30mInr: scaled.p30,
                                    pricing1hInr: scaled.p60,
                                    pricing2hInr: scaled.p120,
                                    pricing3hInr: scaled.p180,
                                  },
                                }));
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white border border-[#0A2EB8]/20 text-[10px] font-bold text-[#0A2EB8] hover:bg-[#F3F7FF] cursor-pointer"
                            >
                              Auto-scale
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          <label className="block">
                            <span className="text-[10px] font-semibold text-[#64748B] block mb-0.5">
                              30 min (₹)
                            </span>
                            <input
                              type="number"
                              min={99}
                              max={25000}
                              value={catRates.pricing30mInr}
                              onChange={(e) =>
                                updateCategoryRateField(catId, "pricing30mInr", Number(e.target.value))
                              }
                              className="w-full text-xs tabular-nums bg-white"
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] font-semibold text-[#64748B] block mb-0.5">
                              1 hr (₹)
                            </span>
                            <input
                              type="number"
                              min={199}
                              max={25000}
                              value={catRates.pricing1hInr}
                              onChange={(e) =>
                                updateCategoryRateField(catId, "pricing1hInr", Number(e.target.value))
                              }
                              className="w-full text-xs tabular-nums bg-white"
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] font-semibold text-[#64748B] block mb-0.5">
                              2 hrs (₹)
                            </span>
                            <input
                              type="number"
                              min={Math.max(199, catRates.pricing1hInr || 199)}
                              max={50000}
                              value={catRates.pricing2hInr}
                              onChange={(e) =>
                                updateCategoryRateField(catId, "pricing2hInr", Number(e.target.value))
                              }
                              className="w-full text-xs tabular-nums bg-white"
                            />
                          </label>
                          <label className="block">
                            <span className="text-[10px] font-semibold text-[#64748B] block mb-0.5">
                              3 hrs (₹)
                            </span>
                            <input
                              type="number"
                              min={Math.max(299, catRates.pricing2hInr || 299)}
                              max={75000}
                              value={catRates.pricing3hInr}
                              onChange={(e) =>
                                updateCategoryRateField(catId, "pricing3hInr", Number(e.target.value))
                              }
                              className="w-full text-xs tabular-nums bg-white"
                            />
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Earnings Simulator */}
              <div className="rounded-2xl hh-dark-grid text-white p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span className="text-[11px] font-bold text-[#FFC83D] block">
                      Interactive Earnings Pulse · 90% Take-Home
                    </span>
                    <h5 className="font-display text-base sm:text-lg font-extrabold text-white">
                      Simulate Your Monthly Host Income
                    </h5>
                    <p className="text-[11px] text-white/75">
                      Based on 4.33 weeks/month ({earningsSummary.monthlyHangouts} hangouts/month at {sessionsPerWeekSim}/week)
                    </p>
                  </div>
                  <div className="text-left sm:text-right tabular-nums shrink-0">
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.span
                        key={earningsSummary.monthlyNet}
                        initial={{ opacity: 0, y: -6, scale: 0.94 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 6, scale: 0.94 }}
                        transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                        className="font-display text-2xl sm:text-3xl font-extrabold text-[#19C37D] block leading-none"
                      >
                        ₹{earningsSummary.monthlyNet.toLocaleString("en-IN")}/mo
                      </motion.span>
                    </AnimatePresence>
                    <span className="text-xs font-semibold text-white/85 block mt-1">
                      ~₹{earningsSummary.weeklyNet.toLocaleString("en-IN")}/week · ₹{earningsSummary.netPerHangout.toLocaleString("en-IN")} avg/hangout
                    </span>
                  </div>
                </div>

                {/* Duration Mix Segmented Control */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-white/80 block">
                    Hangout length booked
                  </span>
                  <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-white/10">
                    {(
                      [
                        { id: "mix", label: "Typical Mix (1h + 2h)" },
                        { id: "30m", label: `30 min · ₹${pricing30mInr}` },
                        { id: "60m", label: `1 hr · ₹${pricing1hInr}` },
                        { id: "120m", label: `2 hrs · ₹${pricing2hInr}` },
                        { id: "180m", label: `3 hrs · ₹${pricing3hInr}` },
                      ] as const
                    ).map((opt) => {
                      const active = simDurationMode === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setSimDurationMode(opt.id);
                          }}
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer tabular-nums ${
                            active
                              ? "bg-[#3BACFD] text-[#0021A5]"
                              : "text-white/80 hover:text-white hover:bg-white/10"
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold flex-wrap">
                    <span>Hangouts hosted per week</span>
                    <div className="flex items-center gap-1.5">
                      {[4, 8, 12, 16].map((freq) => (
                        <button
                          key={freq}
                          type="button"
                          onClick={() => {
                            audio.playClick();
                            setSessionsPerWeekSim(freq);
                          }}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold tabular-nums cursor-pointer transition-colors ${
                            sessionsPerWeekSim === freq
                              ? "bg-[#3BACFD] text-[#0021A5]"
                              : "bg-white/10 text-white/80 hover:bg-white/20"
                          }`}
                        >
                          {freq}/wk
                        </button>
                      ))}
                      <span className="text-[#FFC83D] tabular-nums ml-1">
                        {sessionsPerWeekSim} / week
                      </span>
                    </div>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={sessionsPerWeekSim}
                    onChange={(e) => setSessionsPerWeekSim(Number(e.target.value))}
                    className="w-full"
                  />
                </div>
              </div>
            </div>
            </motion.div>
          )}

          {/* STEP 4: INTERNALLY SYNCED KYC & SUBMIT */}
          {step === 4 && (
            <motion.div
              key="wizard-step-4"
              initial={{ opacity: 0, x: stepDirection * 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: stepDirection * -24 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="bg-white border border-[#0A2EB8]/15 rounded-3xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0B1230]/8 pb-3">
                <div>
                  <h4 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230] flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#0A2EB8]" />
                    <span>Synced KYC &amp; Payout Details</span>
                  </h4>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Stored in an encrypted private subcollection — only visible to you and verified Admins.
                  </p>
                </div>
              </div>

              {syncedKycFromSeeker && (
                <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950 flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
                  <span>
                    <strong>Internally Synced KYC ✓</strong> — We pulled your{" "}
                    {userProfile?.kycVerified ? "verified" : "submitted"} Seeker ID details ({userProfile?.govtIdType || govtIdType} · ••••{userProfile?.govtIdLast4 || govtIdLast4}) automatically so you don&apos;t verify twice!
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">
                    Private WhatsApp Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/[^\d]/g, "").slice(0, 10))}
                    placeholder="98XXXXXXXX"
                    className="w-full tabular-nums"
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
                    placeholder="partner@email.com"
                    className="w-full"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1230] mb-1">
                    UPI ID for 90% Payouts *
                  </label>
                  <input
                    type="text"
                    required
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="yourname@okicici"
                    className="w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">Govt ID *</label>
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
                    <label className="block text-xs font-bold text-[#0B1230] mb-1">Last 4 *</label>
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
                </div>
              </div>

              {/* Private Verification Docs */}
              <div className="p-4 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#0B1230]">
                      Government ID Document (Encrypted Private Storage)
                    </p>
                    <p className="text-[11px] text-[#475569]">
                      JPG, PNG, WebP, or PDF (Max 5 MB each). Synced securely across roles.
                    </p>
                  </div>
                  <label className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-bold cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingKyc ? "Encrypting..." : "Upload ID Doc"}</span>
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

                {verificationDocPaths.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {verificationDocPaths.map((p, idx) => (
                      <div
                        key={p}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-[#19C37D]/40 text-xs font-semibold text-[#0B1230]"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#19C37D]" />
                        <span>KYC Doc #{idx + 1} Uploaded</span>
                        <button
                          type="button"
                          onClick={() =>
                            setVerificationDocPaths((prev) => prev.filter((item) => item !== p))
                          }
                          aria-label="Remove KYC doc reference"
                          className="text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] font-semibold text-amber-800">
                    {syncedKycFromSeeker
                      ? "Your ID metadata is synced; optionally upload a PDF/image for faster Admin verification."
                      : "Tip: Upload a photo or PDF of your ID for fastest approval."}
                  </p>
                )}
              </div>
            </motion.div>
          )}
          </AnimatePresence>

          {/* Smooth Wizard Step Footer Navigation */}
          <div className="flex items-center justify-between gap-3 pt-1">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => validateAndAdvance((step - 1) as WizardStep)}
                className="min-h-[46px] px-5 py-2.5 rounded-full bg-white border border-[#0B1230]/15 hover:bg-[#F3F7FF] text-[#0B1230] font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Previous</span>
              </button>
            ) : (
              <div />
            )}

            <div className="flex items-center gap-2.5 ml-auto">
              {partnerProfile && step < 4 && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void submitPartnerApplication()}
                  className="min-h-[46px] px-4 py-2.5 rounded-full bg-white border border-[#0A2EB8]/25 hover:bg-[#F3F7FF] text-[#0A2EB8] font-bold text-xs cursor-pointer disabled:opacity-60"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              )}

              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => validateAndAdvance((step + 1) as WizardStep)}
                  className="min-h-[46px] px-6 py-2.5 rounded-full bg-[#0A2EB8] hover:bg-[#011C92] text-white font-extrabold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                >
                  <span>Next: {STEP_META[step].shortTitle}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={saving || uploadingKyc || uploadingAvatar}
                  className="min-h-[48px] px-7 py-3 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] font-extrabold text-xs sm:text-sm cursor-pointer shadow-md disabled:opacity-60"
                >
                  {saving
                    ? "Saving Partner Application..."
                    : partnerProfile
                    ? "Save Partner Settings & KYC"
                    : "Submit Partner Application ✓"}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Sticky Live Marketplace Card Preview Column (Desktop) */}
        <div className="hidden lg:block lg:col-span-5 xl:col-span-4 space-y-4 sticky top-20">
          {previewCard}

          <div className="rounded-2xl bg-white border border-[#0A2EB8]/15 p-4 space-y-2.5 text-xs">
            <p className="font-display text-sm font-extrabold text-[#0B1230]">
              Why Hosts Love Happy Hangouts
            </p>
            <ul className="space-y-1.5 text-[#475569]">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0 mt-0.5" />
                <span>Photo &amp; personal details stay masked until you accept.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0 mt-0.5" />
                <span>Two-way Safe check-in code check-in at public venues only.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0 mt-0.5" />
                <span>Keep 90% of your hangout fees via UPI payouts.</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* Interactive Weekly Availability Calendar right on Partner Profile */}
      {firebaseUser && (
        <WeeklyAvailabilityGrid
          partnerId={partnerProfile?.partnerId}
          partnerUid={firebaseUser.uid}
          slots={availabilitySlots}
          onManageAdvanced={onOpenAvailabilityTab}
        />
      )}
    </form>
  );
}
