import React, { useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  Lock,
  Rocket,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { UserProfile } from "../contexts/AuthContext";
import {
  PartnerAvailabilitySlotRecord,
  PartnerPrivateDetailsRecord,
  PartnerProfileRecord,
  getPartnerRateRange,
  setPartnerExperienceVisibility,
} from "../lib/partners";
import { audio } from "../utils/audio";

export type OnboardingMilestoneKey = "kyc" | "availability" | "publish";

interface MilestoneVisual {
  key: OnboardingMilestoneKey;
  indexLabel: string;
  title: string;
  state: "complete" | "in_progress" | "action_needed" | "pending";
  statusText: string;
  summary: string;
  subChecks: { label: string; done: boolean }[];
  actionLabel: string;
  secondaryLabel?: string;
}

interface PartnerOnboardingChecklistProps {
  partnerProfile: PartnerProfileRecord | null;
  privateDetails: PartnerPrivateDetailsRecord | null;
  userProfile: UserProfile | null;
  availabilitySlots: PartnerAvailabilitySlotRecord[];
  onNavigateWizardStep: (step: 1 | 2 | 3 | 4) => void;
  onOpenAvailabilityTab: () => void;
  onOpenMarketplacePreview?: () => void;
}

function getTodayIsoDate(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function LaserCheckIcon({ className = "w-4 h-4" }: { className?: string }) {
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
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

export default function PartnerOnboardingChecklist({
  partnerProfile,
  privateDetails,
  userProfile,
  availabilitySlots,
  onNavigateWizardStep,
  onOpenAvailabilityTab,
}: PartnerOnboardingChecklistProps) {
  const [publishing, setPublishing] = useState(false);
  const [publishNotice, setPublishNotice] = useState<string | null>(null);
  const [publishError, setPublishError] = useState<string | null>(null);
  const [collapsedWhenDone, setCollapsedWhenDone] = useState(false);

  const todayIso = useMemo(() => getTodayIsoDate(), []);

  const derived = useMemo(() => {
    // 1. Identity Verification (KYC)
    const hasGovtId = Boolean(
      (privateDetails?.govtIdLast4 && privateDetails.govtIdLast4.length === 4) ||
        (userProfile?.govtIdLast4 && userProfile.govtIdLast4.length === 4)
    );
    const hasKycDocs =
      (privateDetails?.verificationDocPaths?.length || 0) > 0 ||
      Boolean(userProfile?.kycDocPath);
    const hasUpiAndPhone = Boolean(
      (privateDetails?.upiId || userProfile?.upiId || "").includes("@") &&
        (privateDetails?.phone || userProfile?.phone || "").replace(/\D/g, "").length >= 10
    );

    const kycApproved =
      partnerProfile?.verificationStatus === "approved" ||
      Boolean(userProfile?.kycVerified);
    const kycRejected =
      partnerProfile?.verificationStatus === "rejected" ||
      partnerProfile?.verificationStatus === "suspended";
    const kycInReview =
      Boolean(partnerProfile) &&
      partnerProfile?.verificationStatus === "pending" &&
      hasGovtId;

    const kycState: MilestoneVisual["state"] = kycApproved
      ? "complete"
      : kycRejected
      ? "action_needed"
      : kycInReview
      ? "in_progress"
      : "pending";

    const kycStatusText = kycApproved
      ? "Verified"
      : kycRejected
      ? partnerProfile?.verificationStatus === "suspended"
        ? "Account Paused"
        : "Needs Update"
      : kycInReview
      ? "Under Admin Review"
      : "Required";

    const kycSummary = kycApproved
      ? `Synced Govt ID (••••${
          privateDetails?.govtIdLast4 || userProfile?.govtIdLast4 || "ID"
        }) and 90% UPI payout handle verified.`
      : kycRejected
      ? "Update your Govt ID details or contact support so Admins can re-verify your host account."
      : kycInReview
      ? hasKycDocs
        ? "Application and encrypted ID docs received. Admin approval activates your public listing automatically."
        : "ID metadata synced — upload a photo or PDF of your Govt ID for faster Admin approval."
      : "Submit Govt ID last 4 digits, private WhatsApp number, and UPI handle for 90% payouts.";

    // 2. Setting Up Availability
    const upcomingOpenSlots = availabilitySlots.filter(
      (s) => s.date >= todayIso && s.status === "AVAILABLE"
    );
    const upcomingReservedSlots = availabilitySlots.filter(
      (s) => s.date >= todayIso && (s.status === "HELD" || s.status === "BOOKED")
    );
    const hasAvailability = upcomingOpenSlots.length > 0 || upcomingReservedSlots.length > 0;
    const nextSlot = upcomingOpenSlots[0];

    const availabilityState: MilestoneVisual["state"] = hasAvailability
      ? "complete"
      : "pending";
    const availabilityStatusText = hasAvailability
      ? `${upcomingOpenSlots.length} Open Slot${upcomingOpenSlots.length === 1 ? "" : "s"}`
      : "No Open Slots";
    const availabilitySummary = nextSlot
      ? `Next open window: ${nextSlot.dayOfWeek || nextSlot.date} · ${nextSlot.startTime}–${nextSlot.endTime} IST.`
      : upcomingReservedSlots.length > 0
      ? `${upcomingReservedSlots.length} upcoming slot(s) currently booked. Add more open slots to attract Seekers.`
      : "Pick the days and hours you are free so Seekers can request exact meetup windows.";

    // 3. Publishing First Hangout Experience
    const hasHostIdentity = Boolean(
      partnerProfile &&
        partnerProfile.displayName.trim().length >= 2 &&
        (partnerProfile.bio?.trim().length || 0) >= 20
    );
    const hasExperienceDraft = Boolean(
      partnerProfile &&
        partnerProfile.activities.length >= 1 &&
        partnerProfile.categoryIds.length >= 1 &&
        partnerProfile.hubs.length >= 1
    );
    const rateStats = partnerProfile ? getPartnerRateRange(partnerProfile) : null;
    const min30Rate = rateStats?.min30m || partnerProfile?.pricing30mInr || 199;
    const isLivePublished = Boolean(
      partnerProfile && kycApproved && partnerProfile.isActive
    );

    const publishState: MilestoneVisual["state"] = isLivePublished
      ? "complete"
      : hasExperienceDraft
      ? kycApproved
        ? "action_needed"
        : "in_progress"
      : "pending";

    const publishStatusText = isLivePublished
      ? "Live in Marketplace"
      : kycApproved && hasExperienceDraft
      ? "Ready to Publish"
      : hasExperienceDraft
      ? "Draft Saved · Queued"
      : "Not Created";

    const publishSummary = isLivePublished
      ? `"${partnerProfile?.activities[0]}" in ${partnerProfile?.hubs[0]} (Starts from ₹${min30Rate} / 30 min) is live to NCR Seekers.`
      : kycApproved && hasExperienceDraft
      ? `"${partnerProfile?.activities[0]}" is verified and ready. Publish it live with one tap so Seekers can book.`
      : hasExperienceDraft
      ? `"${partnerProfile?.activities[0]}" (Starts from ₹${min30Rate} / 30 min) is saved and goes live once KYC is approved.`
      : "Choose your city hubs, craft your first hangout experience title, and set your 30-min starting fee.";

    const milestones: MilestoneVisual[] = [
      {
        key: "kyc",
        indexLabel: "01",
        title: "Identity Verification (KYC)",
        state: kycState,
        statusText: kycStatusText,
        summary: kycSummary,
        subChecks: [
          { label: "Govt ID & encrypted doc", done: hasGovtId && (hasKycDocs || kycApproved) },
          { label: "WhatsApp & 90% UPI handle", done: hasUpiAndPhone },
          { label: "Admin Safe check-in verification", done: kycApproved },
        ],
        actionLabel: kycApproved
          ? "Review KYC Details"
          : kycRejected
          ? "Fix & Resubmit KYC"
          : kycInReview && hasKycDocs
          ? "Update KYC Docs"
          : "Complete Identity KYC",
      },
      {
        key: "availability",
        indexLabel: "02",
        title: "Set Your Availability",
        state: availabilityState,
        statusText: availabilityStatusText,
        summary: availabilitySummary,
        subChecks: [
          {
            label: partnerProfile ? "Partner profile linked" : "Save draft profile first",
            done: Boolean(partnerProfile),
          },
          {
            label: `At least 1 upcoming open slot`,
            done: upcomingOpenSlots.length > 0,
          },
        ],
        actionLabel: hasAvailability ? "Manage Schedule" : "Set Open Time Slots",
      },
      {
        key: "publish",
        indexLabel: "03",
        title: "Publish First Experience",
        state: publishState,
        statusText: publishStatusText,
        summary: publishSummary,
        subChecks: [
          { label: "Host name, photo & bio", done: hasHostIdentity },
          {
            label: "Experience title, hub & 30m fee",
            done: hasExperienceDraft,
          },
          { label: "Live visibility turned on", done: isLivePublished },
        ],
        actionLabel: isLivePublished
          ? "Edit Experience & Rates"
          : kycApproved && hasExperienceDraft
          ? "Publish Live Now"
          : hasExperienceDraft
          ? "Edit Experience Draft"
          : "Create First Experience",
        secondaryLabel: isLivePublished
          ? "Pause Listing"
          : kycApproved && hasExperienceDraft
          ? "Edit Experience"
          : undefined,
      },
    ];

    const completedCount = milestones.filter((m) => m.state === "complete").length;
    const progressRatio = completedCount / 3;
    const activeMilestoneKey: OnboardingMilestoneKey | null =
      !kycApproved && kycState !== "in_progress"
        ? "kyc"
        : !hasExperienceDraft
        ? "publish"
        : !hasAvailability
        ? "availability"
        : kycApproved && !isLivePublished
        ? "publish"
        : !kycApproved
        ? "kyc"
        : null;

    return {
      milestones,
      completedCount,
      progressRatio,
      allComplete: completedCount === 3,
      activeMilestoneKey,
      kycApproved,
      hasExperienceDraft,
      isLivePublished,
      upcomingOpenSlotsCount: upcomingOpenSlots.length,
    };
  }, [partnerProfile, privateDetails, userProfile, availabilitySlots, todayIso]);

  const handleTogglePublish = async (nextActive: boolean) => {
    if (!partnerProfile) return;
    setPublishError(null);
    setPublishNotice(null);
    setPublishing(true);
    audio.playClick();
    try {
      await setPartnerExperienceVisibility({
        partnerId: partnerProfile.partnerId,
        isActive: nextActive,
      });
      audio.playSuccess();
      setPublishNotice(
        nextActive
          ? `"${partnerProfile.activities[0] || "Your experience"}" is now live in Search & Marketplace!`
          : "Listing paused. Seekers will not see your profile until you re-publish."
      );
    } catch (err: any) {
      setPublishError(
        err?.message || "Could not update marketplace visibility. Confirm your KYC is approved."
      );
    } finally {
      setPublishing(false);
    }
  };

  const handleMilestonePrimaryAction = (milestone: MilestoneVisual) => {
    audio.playClick();
    if (milestone.key === "kyc") {
      onNavigateWizardStep(4);
      return;
    }
    if (milestone.key === "availability") {
      if (!partnerProfile) {
        onNavigateWizardStep(1);
      } else {
        onOpenAvailabilityTab();
      }
      return;
    }
    if (milestone.key === "publish") {
      if (derived.kycApproved && derived.hasExperienceDraft && !derived.isLivePublished) {
        void handleTogglePublish(true);
        return;
      }
      if (!partnerProfile) {
        onNavigateWizardStep(1);
      } else {
        onNavigateWizardStep(2);
      }
    }
  };

  const handleMilestoneSecondaryAction = (milestone: MilestoneVisual) => {
    audio.playClick();
    if (milestone.key === "publish") {
      if (derived.isLivePublished) {
        void handleTogglePublish(false);
      } else {
        onNavigateWizardStep(2);
      }
    }
  };

  // Compact banner mode when all 3 milestones are complete and user collapses the full tracker
  if (derived.allComplete && collapsedWhenDone) {
    return (
      <motion.section
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-white border border-emerald-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-8 h-8 rounded-full bg-[#19C37D]/15 text-[#108A54] flex items-center justify-center shrink-0">
            <LaserCheckIcon className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold text-[#0B1230] truncate">
              Launch Checklist Complete · 3 of 3 Live in Marketplace
            </p>
            <p className="text-xs text-[#475569] truncate">
              KYC verified · {derived.upcomingOpenSlotsCount} open slot(s) · &ldquo;{partnerProfile?.activities[0]}&rdquo; active
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            audio.playClick();
            setCollapsedWhenDone(false);
          }}
          className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#F3F7FF] hover:bg-blue-100/70 text-[#0A2EB8] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <span>View Checklist</span>
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </motion.section>
    );
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Partner Onboarding Checklist"
      className="bg-white border border-[#0A2EB8]/18 rounded-3xl p-4 sm:p-6 space-y-5 shadow-[0_14px_38px_-22px_rgba(1,28,146,0.22)]"
    >
      {/* Checklist Header + Segmented Kinetic Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#0A2EB8]">
              Partner Launch Checklist
            </span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              ·
            </span>
            <span className="text-[11px] font-bold text-[#475569] tabular-nums">
              {derived.completedCount} of 3 Milestones Complete
            </span>
          </div>
          <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230] tracking-tight">
            {derived.allComplete
              ? "You Are Live in the NCR Marketplace"
              : derived.kycApproved && derived.hasExperienceDraft && !derived.isLivePublished
              ? "Verified & Ready — Publish Your Experience Live"
              : "Complete These 3 Steps to Start Hosting"}
          </h3>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <span
            className={`px-3.5 py-1.5 rounded-full text-xs font-extrabold tabular-nums inline-flex items-center gap-1.5 whitespace-nowrap ${
              derived.allComplete
                ? "bg-[#19C37D]/15 text-[#108A54]"
                : "bg-[#F3F7FF] text-[#011C92]"
            }`}
          >
            {derived.allComplete ? (
              <>
                <Rocket className="w-3.5 h-3.5" />
                <span>100% Live</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5 text-[#0A2EB8]" />
                <span>{Math.round(derived.progressRatio * 100)}% Ready</span>
              </>
            )}
          </span>

          {derived.allComplete && (
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                setCollapsedWhenDone(true);
              }}
              aria-label="Minimize launch checklist"
              className="w-9 h-9 rounded-full bg-[#F3F7FF] hover:bg-blue-100/70 text-[#475569] flex items-center justify-center cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 3-Segment Kinetic Progress Bar */}
      <div className="grid grid-cols-3 gap-2" aria-hidden="true">
        {derived.milestones.map((m, idx) => {
          const isDone = m.state === "complete";
          const isReview = m.state === "in_progress" || m.state === "action_needed";
          return (
            <div
              key={m.key}
              className="h-2 rounded-full bg-[#F1F5FF] overflow-hidden"
            >
              <motion.div
                initial={{ scaleX: 0 }}
                animate={{
                  scaleX: isDone ? 1 : isReview ? 0.58 : 0.14,
                }}
                transition={{
                  type: "spring",
                  stiffness: 300,
                  damping: 26,
                  delay: idx * 0.05,
                }}
                style={{ transformOrigin: "left" }}
                className={`h-full w-full rounded-full ${
                  isDone
                    ? "bg-[#19C37D]"
                    : m.state === "action_needed"
                    ? "bg-[#3BACFD]"
                    : isReview
                    ? "bg-gradient-to-r from-[#0A2EB8] to-[#3DAAFC]"
                    : "bg-[#CBD5E1]"
                }`}
              />
            </div>
          );
        })}
      </div>

      <AnimatePresence>
        {publishError && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs font-semibold text-amber-950 flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>{publishError}</span>
          </motion.div>
        )}
        {publishNotice && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="p-3 rounded-xl bg-[#19C37D]/15 border border-[#19C37D]/45 text-xs font-semibold text-[#0B1230] flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4 text-[#108A54] shrink-0" />
            <span>{publishNotice}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* 3-Milestone Guided Workflow Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3.5">
        {derived.milestones.map((m, idx) => {
          const isComplete = m.state === "complete";
          const isInProgress = m.state === "in_progress";
          const isActionNeeded = m.state === "action_needed";
          const isFocused = derived.activeMilestoneKey === m.key;

          const StepIcon =
            m.key === "kyc"
              ? ShieldCheck
              : m.key === "availability"
              ? Calendar
              : isComplete
              ? Eye
              : Rocket;

          return (
            <motion.div
              key={m.key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, delay: idx * 0.05 }}
              className={`rounded-2xl p-4 sm:p-4.5 flex flex-col justify-between gap-4 transition-colors ${
                isFocused
                  ? "hh-holo-beam bg-[#F9FBFF] shadow-[0_14px_34px_-18px_rgba(10,46,184,0.35)]"
                  : isComplete
                  ? "bg-[#F9FBFF]/60 border border-[#19C37D]/30"
                  : isActionNeeded
                  ? "bg-amber-50/40 border border-amber-300/80"
                  : "bg-[#F9FBFF]/70 border border-[#0B1230]/10"
              }`}
            >
              <div className="space-y-3">
                {/* Step Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 text-xs font-extrabold tabular-nums ${
                        isComplete
                          ? "bg-[#19C37D] text-white"
                          : isFocused
                          ? "bg-[#011C92] text-[#FFC83D]"
                          : isActionNeeded
                          ? "bg-[#3BACFD] text-[#0021A5]"
                          : "bg-white border border-[#0A2EB8]/20 text-[#0A2EB8]"
                      }`}
                    >
                      {isComplete ? (
                        <LaserCheckIcon className="w-4 h-4" />
                      ) : isInProgress ? (
                        <Clock className="w-4 h-4" />
                      ) : (
                        <StepIcon className="w-4 h-4" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-[#64748B] block">
                        Step {m.indexLabel} · {m.statusText}
                      </span>
                      <h4 className="font-display text-sm sm:text-base font-extrabold text-[#0B1230] truncate">
                        {m.title}
                      </h4>
                    </div>
                  </div>
                </div>

                <p className="text-xs text-[#475569] leading-relaxed">
                  {m.summary}
                </p>

                {/* Crisp Hairline Sub-checks (No Nested Cards) */}
                <ul className="pt-2.5 border-t border-[#0B1230]/8 space-y-1.5">
                  {m.subChecks.map((sub) => (
                    <li
                      key={sub.label}
                      className="flex items-center gap-2 text-[11px] font-semibold text-[#0B1230]/85"
                    >
                      <span
                        className={`w-4 h-4 rounded-full flex items-center justify-center shrink-0 ${
                          sub.done
                            ? "bg-[#19C37D]/15 text-[#108A54]"
                            : "bg-slate-200/70 text-[#64748B]"
                        }`}
                      >
                        {sub.done ? (
                          <Check className="w-2.5 h-2.5 stroke-[3]" />
                        ) : (
                          <Lock className="w-2.5 h-2.5" />
                        )}
                      </span>
                      <span className={sub.done ? "text-[#0B1230]" : "text-[#64748B]"}>
                        {sub.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action Row */}
              <div className="flex items-center gap-2 pt-1">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.015 }}
                  whileTap={{ scale: 0.96 }}
                  disabled={publishing && m.key === "publish"}
                  onClick={() => handleMilestonePrimaryAction(m)}
                  className={`flex-1 min-h-[42px] px-3.5 py-2 rounded-full text-xs font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60 ${
                    m.key === "publish" &&
                    derived.kycApproved &&
                    derived.hasExperienceDraft &&
                    !derived.isLivePublished
                      ? "bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] shadow-xs"
                      : isFocused
                      ? "bg-[#0A2EB8] hover:bg-[#011C92] text-white shadow-xs"
                      : "bg-white hover:bg-[#F3F7FF] text-[#0A2EB8] border border-[#0A2EB8]/20"
                  }`}
                >
                  <span>
                    {publishing && m.key === "publish"
                      ? "Publishing..."
                      : m.actionLabel}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                </motion.button>

                {m.secondaryLabel && (
                  <button
                    type="button"
                    disabled={publishing}
                    onClick={() => handleMilestoneSecondaryAction(m)}
                    className="min-h-[42px] px-3 py-2 rounded-full border border-[#0B1230]/15 hover:bg-white text-[11px] font-bold text-[#475569] hover:text-[#0B1230] whitespace-nowrap cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {m.secondaryLabel}
                  </button>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>
    </motion.section>
  );
}
