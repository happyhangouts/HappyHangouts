import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  IndianRupee,
  Lock,
  MapPin,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { GovtIdType, UserGender, UserProfile, useAuth } from "../contexts/AuthContext";
import { ActivityCategoryRecord, subscribeActivityCategories } from "../lib/categories";
import {
  PartnerPrivateDetailsRecord,
  PartnerProfileRecord,
  savePartnerApplication,
} from "../lib/partners";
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
  "Portrait & Street Framing",
  "First-Aid & Warmups",
  "Bilingual (English / Hindi)",
];

interface PartnerOnboardingTabProps {
  partnerProfile: PartnerProfileRecord | null;
  privateDetails: PartnerPrivateDetailsRecord | null;
  onSaved?: (res: { partnerId: string; verificationStatus: string }) => void;
}

export default function PartnerOnboardingTab({
  partnerProfile,
  privateDetails,
  onSaved,
}: PartnerOnboardingTabProps) {
  const { firebaseUser, userProfile } = useAuth();
  const [categories, setCategories] = useState<ActivityCategoryRecord[]>([]);

  // Public Profile Fields
  const [displayName, setDisplayName] = useState("");
  const [gender, setGender] = useState<UserGender>("female");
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

  // Session Pricing
  const [pricing30mInr, setPricing30mInr] = useState(99);
  const [pricing1hInr, setPricing1hInr] = useState(199);
  const [pricing2hInr, setPricing2hInr] = useState(449);
  const [pricing3hInr, setPricing3hInr] = useState(649);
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
      setCategoryIds(
        partnerProfile.categoryIds.length > 0 ? partnerProfile.categoryIds : ["rackets"]
      );
      setActivities(
        partnerProfile.activities.length > 0
          ? partnerProfile.activities
          : ["Curated NCR Hangout"]
      );
      setSkills(partnerProfile.skills || []);
      setPricing30mInr(partnerProfile.pricing30mInr);
      setPricing1hInr(partnerProfile.pricing1hInr);
      setPricing2hInr(partnerProfile.pricing2hInr);
      setPricing3hInr(
        partnerProfile.pricing3hInr ??
          ((partnerProfile.pricing2hInr || 449) + (partnerProfile.pricing1hInr || 199))
      );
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

  const toggleCategory = (catId: string) => {
    audio.playClick();
    setCategoryIds((prev) =>
      prev.includes(catId)
        ? prev.length > 1
          ? prev.filter((id) => id !== catId)
          : prev
        : [...prev, catId].slice(0, 8)
    );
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
        setNotice("Profile photo uploaded. Save settings below to publish it to your profile.");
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
        `${nextPaths.length} verification document(s) encrypted in private storage. Click Save Partner Application to submit for review.`
      );
      audio.playSuccess();
    } catch (err: any) {
      setErrorMsg(
        err?.message ||
          "Could not upload KYC document. Ensure Firebase Storage is active and files are JPG, PNG, WebP, or PDF (≤ 5 MB)."
      );
    } finally {
      setUploadingKyc(false);
      e.target.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!firebaseUser) return;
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

      audio.playSuccess();
      setNotice(
        result.verificationStatus === "approved"
          ? "Partner profile, pricing, hubs & private KYC details updated."
          : "Partner application & verification documents saved! Status remains Pending until verified by an Admin."
      );
      onSaved?.(result);
    } catch (err: any) {
      setErrorMsg(err?.message || "Could not save partner profile. Check required fields.");
    } finally {
      setSaving(false);
    }
  };

  const isApproved = partnerProfile?.verificationStatus === "approved";

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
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

      {/* SECTION 1: PUBLIC HOST IDENTITY & PHOTO */}
      <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#0B1230]/8 pb-4">
          <div>
            <h3 className="font-display text-lg sm:text-xl font-bold text-[#0B1230]">
              {partnerProfile ? "Partner Public Profile" : "1. Apply as a Hangout Partner"}
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Seekers see only your display name, hubs, activities, skills & pricing. Private IDs & phone numbers stay encrypted.
            </p>
          </div>

          <label
            className={`inline-flex items-center gap-2 text-xs font-bold px-3.5 py-2 rounded-xl border ${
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
            <span>{isApproved ? "Visible in Marketplace" : "Live toggle unlocks after Admin approval"}</span>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="w-20 h-20 rounded-2xl bg-[#F3F7FF] border border-[#0A2EB8]/15 overflow-hidden flex items-center justify-center shrink-0">
            {avatarUrl ? (
              <img src={avatarUrl} alt={displayName || "Partner avatar"} className="w-full h-full object-cover" />
            ) : (
              <Camera className="w-7 h-7 text-[#0A2EB8]/50" />
            )}
          </div>
          <div className="space-y-1.5">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#0A2EB8]/25 bg-white hover:bg-[#F3F7FF] text-xs font-bold text-[#0A2EB8] cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>{uploadingAvatar ? "Uploading photo..." : "Upload Profile Photo"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploadingAvatar}
                onChange={handleAvatarUpload}
              />
            </label>
            <p className="text-[11px] text-[#475569]">
              Clear outdoor or sports portrait (JPG, PNG, or WebP · Max 3 MB).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
              Gender {partnerProfile ? "(Locked)" : "*"}
            </label>
            <select
              value={gender}
              disabled={Boolean(partnerProfile)}
              onChange={(e) => setGender(e.target.value as UserGender)}
              className="w-full"
            >
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other / Non-binary</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              Primary NCR City *
            </label>
            <select
              value={city}
              onChange={(e) => {
                const nextCity = e.target.value as "Gurugram" | "Delhi";
                setCity(nextCity);
              }}
              className="w-full"
            >
              <option value="Gurugram">Gurugram</option>
              <option value="Delhi">Delhi</option>
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-[#0B1230] mb-1">
            Bio, Vibe &amp; Public Safety Rules (Max 500 chars)
          </label>
          <textarea
            rows={3}
            maxLength={500}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your pacing, court skill level, favorite meetup café, and safety notes..."
            className="w-full rounded-xl border border-[#0B1230]/15 p-3 text-sm bg-white focus:outline-none focus:border-[#0A2EB8]"
          />
          <p className="text-[11px] text-[#475569] text-right mt-1">{bio.length}/500</p>
        </div>
      </div>

      {/* SECTION 2: LOCATIONS, CATEGORIES, ACTIVITIES & SKILLS */}
      <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2 border-b border-[#0B1230]/8 pb-3">
          <Sparkles className="w-4 h-4 text-[#0A2EB8]" />
          <h3 className="font-display text-lg font-bold text-[#0B1230]">
            2. Public Hubs, Interests, Activities &amp; Skills
          </h3>
        </div>

        {/* Hubs */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0B1230]">
            Public Meetup Locations in {city} (1 to 8)
          </label>
          <div className="flex flex-wrap gap-2">
            {CITY_HUB_SUGGESTIONS[city].map((h) => {
              const selected = hubs.includes(h);
              return (
                <button
                  key={h}
                  type="button"
                  onClick={() => toggleHub(h)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer flex items-center gap-1.5 ${
                    selected
                      ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                      : "bg-[#F3F7FF] text-[#0B1230] border-[#0A2EB8]/15"
                  }`}
                >
                  <MapPin className="w-3 h-3" />
                  <span>{h}</span>
                </button>
              );
            })}
            {hubs
              .filter((h) => !CITY_HUB_SUGGESTIONS[city].includes(h))
              .map((custom) => (
                <button
                  key={custom}
                  type="button"
                  onClick={() => toggleHub(custom)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-[#011C92] text-white border-[#011C92] cursor-pointer flex items-center gap-1.5"
                >
                  <span>{custom}</span>
                  <span className="opacity-80">×</span>
                </button>
              ))}
          </div>
          <div className="flex gap-2 max-w-md pt-1">
            <input
              type="text"
              value={customHub}
              onChange={(e) => setCustomHub(e.target.value)}
              placeholder="Add another public venue (e.g. DLF Phase 4 Club)"
              className="flex-1 text-xs"
            />
            <button
              type="button"
              onClick={handleAddCustomHub}
              className="px-3.5 py-2 rounded-lg border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold hover:bg-[#F3F7FF] cursor-pointer"
            >
              Add Hub
            </button>
          </div>
        </div>

        {/* Categories */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0B1230]">
            Experience Categories (Select 1 or more)
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {categories.map((cat) => {
              const selected = categoryIds.includes(cat.categoryId);
              return (
                <button
                  key={cat.categoryId}
                  type="button"
                  onClick={() => toggleCategory(cat.categoryId)}
                  className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                    selected
                      ? "bg-[#0A2EB8] text-white border-[#0A2EB8]"
                      : "bg-white text-[#0B1230] border-[#0A2EB8]/15 hover:bg-[#F3F7FF]"
                  }`}
                >
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <span>{cat.icon}</span>
                    <span>{cat.name}</span>
                  </div>
                  <p
                    className={`text-[11px] mt-0.5 line-clamp-1 ${
                      selected ? "text-white/80" : "text-[#475569]"
                    }`}
                  >
                    {cat.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Hosted Activity Titles */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0B1230]">
            Hosted Activities ({activities.length}/10)
          </label>
          <div className="flex flex-wrap gap-2">
            {activities.map((act) => (
              <span
                key={act}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F3F7FF] border border-[#0A2EB8]/20 text-xs font-semibold text-[#0B1230]"
              >
                <span>{act}</span>
                {activities.length > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setActivities((prev) => prev.filter((item) => item !== act))
                    }
                    className="text-rose-600 hover:text-rose-800 cursor-pointer"
                    aria-label={`Remove ${act}`}
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
          <div className="flex gap-2 max-w-lg">
            <input
              type="text"
              value={newActivity}
              onChange={(e) => setNewActivity(e.target.value)}
              placeholder="e.g. Morning 5K Track Pacing at Lodhi Garden"
              className="flex-1 text-xs"
            />
            <button
              type="button"
              onClick={handleAddActivity}
              className="px-3.5 py-2 rounded-lg bg-[#0A2EB8] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Activity</span>
            </button>
          </div>
        </div>

        {/* Skills & Languages */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-[#0B1230]">
            Skills &amp; Strengths ({skills.length}/10)
          </label>
          <div className="flex flex-wrap gap-2">
            {skills.map((skill) => (
              <span
                key={skill}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-950"
              >
                <span>{skill}</span>
                <button
                  type="button"
                  onClick={() =>
                    setSkills((prev) => prev.filter((s) => s !== skill))
                  }
                  className="text-rose-600 hover:text-rose-800 cursor-pointer"
                  aria-label={`Remove ${skill}`}
                >
                  ×
                </button>
              </span>
            ))}
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {SKILL_SUGGESTIONS.filter((s) => !skills.includes(s)).map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => handleAddSkill(sug)}
                className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-[#F3F7FF] text-[11px] font-medium text-[#475569] hover:text-[#0A2EB8] cursor-pointer"
              >
                + {sug}
              </button>
            ))}
          </div>
          <div className="flex gap-2 max-w-md pt-1">
            <input
              type="text"
              value={newSkill}
              onChange={(e) => setNewSkill(e.target.value)}
              placeholder="Add custom skill (e.g. Marathon Pacing)"
              className="flex-1 text-xs"
            />
            <button
              type="button"
              onClick={() => handleAddSkill()}
              className="px-3.5 py-2 rounded-lg border border-[#0A2EB8]/25 text-[#0A2EB8] text-xs font-bold hover:bg-[#F3F7FF] cursor-pointer"
            >
              Add Skill
            </button>
          </div>
        </div>
      </div>

      {/* SECTION 3: SESSION PRICING */}
      <div className="bg-white border border-[#0A2EB8]/15 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0B1230]/8 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <IndianRupee className="w-4 h-4 text-[#0A2EB8]" />
              <h3 className="font-display text-lg font-bold text-[#0B1230]">
                3. Companion Time Rates (INR)
              </h3>
            </div>
            <p className="text-[11px] text-[#475569] mt-0.5">
              Sets your companion hangout time fee only — court bookings, venue entry tickets &amp; café bills are paid separately at the spot.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPricing30mInr(99);
              setPricing1hInr(199);
              setPricing2hInr(449);
              setPricing3hInr(649);
            }}
            className="text-xs font-semibold text-[#0A2EB8] hover:underline self-start sm:self-auto cursor-pointer shrink-0"
          >
            Reset to Happy Hangouts Standard (₹99 / ₹199 / ₹449 / ₹649)
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
          <div className="p-3.5 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15">
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              30 Min Session (₹)
            </label>
            <input
              type="number"
              min={99}
              max={50000}
              value={pricing30mInr}
              onChange={(e) => setPricing30mInr(Number(e.target.value))}
              className="w-full"
            />
            <p className="text-[11px] text-[#475569] mt-1">Platform baseline: ₹99</p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15">
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              1 Hour Session (₹)
            </label>
            <input
              type="number"
              min={99}
              max={50000}
              value={pricing1hInr}
              onChange={(e) => setPricing1hInr(Number(e.target.value))}
              className="w-full"
            />
            <p className="text-[11px] text-[#475569] mt-1">Platform baseline: ₹199</p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15">
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              2 Hour Session (₹)
            </label>
            <input
              type="number"
              min={99}
              max={100000}
              value={pricing2hInr}
              onChange={(e) => setPricing2hInr(Number(e.target.value))}
              className="w-full"
            />
            <p className="text-[11px] text-[#475569] mt-1">Platform baseline: ₹449</p>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F3F7FF] border border-[#0A2EB8]/15">
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              3 Hour Session (₹)
            </label>
            <input
              type="number"
              min={99}
              max={150000}
              value={pricing3hInr}
              onChange={(e) => setPricing3hInr(Number(e.target.value))}
              className="w-full"
            />
            <p className="text-[11px] text-[#475569] mt-1">Platform baseline: ₹649</p>
          </div>
        </div>
      </div>

      {/* SECTION 4: PRIVATE KYC & VERIFICATION DOCUMENTS */}
      <div className="bg-white border border-[#0A2EB8]/20 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#0B1230]/8 pb-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-[#0A2EB8]" />
            <h3 className="font-display text-lg font-bold text-[#0B1230]">
              4. Private KYC &amp; Verification Documents
            </h3>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#011C92] bg-[#F3F7FF] px-3 py-1 rounded-full">
            <ShieldCheck className="w-3.5 h-3.5 text-[#19C37D]" />
            Private · Visible Only to You &amp; Admin
          </span>
        </div>

        {(userProfile?.kycVerified || Boolean(userProfile?.govtIdLast4)) && (
          <div
            className={`rounded-xl p-3.5 border flex items-start gap-2.5 text-xs ${
              userProfile?.kycVerified
                ? "bg-emerald-50 border-emerald-200 text-emerald-950"
                : "bg-[#F3F7FF] border-[#0A2EB8]/20 text-[#0B1230]"
            }`}
          >
            <CheckCircle2
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                userProfile?.kycVerified ? "text-[#19C37D]" : "text-[#0A2EB8]"
              }`}
            />
            <div>
              <p className="font-bold">
                {userProfile?.kycVerified
                  ? "KYC Synced Internally ✓"
                  : "ID Details Synced from Your Account"}
              </p>
              <p className="text-[11px] opacity-85 mt-0.5">
                {userProfile?.kycVerified
                  ? "Your verified Govt-ID status is already synced across both Hangout Seeker and Hangout Partner roles — no duplicate verification needed."
                  : "Your saved ID details pre-fill automatically across Seeker & Partner roles."}
              </p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              WhatsApp Mobile (+91) *
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              Verified Email *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@gmail.com"
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              UPI ID for Host Payouts
            </label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="yourname@okicici"
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              Government ID Type *
            </label>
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
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1230] mb-1">
              Last 4 Digits of ID *
            </label>
            <input
              type="text"
              required
              maxLength={4}
              pattern="[0-9]{4}"
              value={govtIdLast4}
              onChange={(e) => setGovtIdLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="4829"
              className="w-full font-mono"
            />
          </div>
        </div>

        {/* File Upload Box */}
        <div className="p-4 rounded-xl bg-[#F3F7FF] border border-dashed border-[#0A2EB8]/35 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="text-xs font-bold text-[#0B1230]">
                Upload Verification Documents ({verificationDocPaths.length}/5)
              </p>
              <p className="text-[11px] text-[#475569] mt-0.5">
                Attach masked Govt ID photo/PDF or sports/activity certificate (JPG, PNG, WebP, or PDF · Max 5 MB each).
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#011C92] hover:bg-[#0A2EB8] text-white text-xs font-bold cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5 text-[#FFC83D]" />
              <span>{uploadingKyc ? "Uploading..." : "Upload Document"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                multiple
                className="hidden"
                disabled={uploadingKyc || verificationDocPaths.length >= 5}
                onChange={handleKycDocUpload}
              />
            </label>
          </div>

          {verificationDocPaths.length > 0 && (
            <div className="space-y-1.5">
              {verificationDocPaths.map((path, idx) => (
                <div
                  key={path}
                  className="bg-white border border-[#0A2EB8]/15 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#0A2EB8] shrink-0" />
                    <span className="font-mono text-[11px] truncate text-[#0B1230]">
                      Doc #{idx + 1}: {path.split("/").pop()}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setVerificationDocPaths((prev) => prev.filter((p) => p !== path))
                    }
                    className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                    aria-label="Remove document reference"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs text-[#475569]">
          Verification status:{" "}
          <strong className="uppercase text-[#0B1230]">
            {partnerProfile?.verificationStatus || "Not Submitted"}
          </strong>
          {!isApproved && " · Only Admin approval enables public listing."}
        </p>

        <button
          type="submit"
          disabled={saving || uploadingAvatar || uploadingKyc}
          className="py-3.5 px-7 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm cursor-pointer shadow-sm disabled:opacity-60"
        >
          {saving
            ? "Saving Application..."
            : partnerProfile
            ? "Save Partner Profile & KYC"
            : "Submit Partner Application for Approval"}
        </button>
      </div>
    </form>
  );
}
