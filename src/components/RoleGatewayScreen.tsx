import React, { useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  CheckCircle2,
  Compass,
  IndianRupee,
  LayoutDashboard,
  ShieldCheck,
  Sparkles,
  User as UserIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { UserProfile } from "../contexts/AuthContext";
import { audio } from "../utils/audio";

interface RoleGatewayScreenProps {
  isSignedIn: boolean;
  isAdmin: boolean;
  userProfile: UserProfile | null;
  onSelectSeeker: () => void;
  onSelectPartner: () => void;
  onOpenSignIn: () => void;
  onOpenAdmin?: () => void;
}

const SEEKER_SPARK_ACTIVITIES = [
  { id: "running", label: "Sunrise Trail", spot: "Lodhi Garden Track", rate: "From ₹199 / 30m (+30m upgrades)" },
  { id: "games_cafe", label: "Coffee & Chess", spot: "Khan Market Cafés", rate: "From ₹229 / 30m (+30m upgrades)" },
  { id: "rackets", label: "Badminton Rally", spot: "Sector 29 Courts", rate: "From ₹299 / 30m (+30m upgrades)" },
] as const;

const PARTNER_EARN_TIERS = [
  { id: "30m", label: "30m min (₹199+)", earn: "₹179 – ₹314", hangoutsPerWeek: "30 min minimum · 12 hangouts/wk ≈ ₹11,500+/mo" },
  { id: "1h", label: "+30m (1 hr)", earn: "₹314 – ₹539", hangoutsPerWeek: "1 hr upgrade · 10 hangouts/wk ≈ ₹17,500+/mo" },
  { id: "2h", label: "+1h 30m (2 hrs)", earn: "₹584 – ₹989", hangoutsPerWeek: "2 hr upgrade · 8 hangouts/wk ≈ ₹24,000+/mo" },
] as const;

export default function RoleGatewayScreen({
  isSignedIn,
  isAdmin,
  userProfile,
  onSelectSeeker,
  onSelectPartner,
  onOpenSignIn,
  onOpenAdmin,
}: RoleGatewayScreenProps) {
  const [activeSeekerSpark, setActiveSeekerSpark] = useState<string>("rackets");
  const [activeEarnTier, setActiveEarnTier] = useState<string>("2h");

  const currentSpark =
    SEEKER_SPARK_ACTIVITIES.find((a) => a.id === activeSeekerSpark) ||
    SEEKER_SPARK_ACTIVITIES[0];
  const currentEarn =
    PARTNER_EARN_TIERS.find((t) => t.id === activeEarnTier) || PARTNER_EARN_TIERS[1];

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FBFF] text-[#0B1230] font-body selection:bg-[#3DAAFC]/25 selection:text-[#011C92]">
      {/* Quiet Single-Brand Top Header */}
      <header className="sticky top-0 z-30 bg-[#011C92] text-white border-b border-white/10">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
              alt="Happy Hangouts"
              className="w-8 h-8 rounded-lg object-cover border border-white/25"
            />
            <span className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white">
              Happy Hangouts
            </span>
          </div>

          <div className="flex items-center gap-2">
            {onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  audio.playClick();
                  onOpenAdmin();
                }}
                className={
                  isAdmin
                    ? "min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                    : "min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/12 hover:bg-white/22 text-white border border-white/25 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                }
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Admin</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onOpenSignIn();
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white text-[#0B1230] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <UserIcon className="w-3.5 h-3.5 text-[#0A2EB8]" />
              <span>
                {isSignedIn
                  ? userProfile?.name?.split(" ")[0] || "Account"
                  : "Sign In"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Focused Two-Option Gateway */}
      <main className="flex-1 flex flex-col justify-center max-w-5xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        {/* Compact Atmospheric Intro */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-[#0A2EB8]">
            Gurugram &amp; Delhi NCR · Verified Real-World Hangouts
          </p>
          <h1 className="font-display text-3xl sm:text-5xl font-black text-[#011C92] leading-[1.08] tracking-tight">
            How do you want to step in today?
          </h1>
          <p className="text-sm sm:text-base text-[#475569] leading-relaxed">
            Pick your lane below. You can do both anytime — and one Govt-ID KYC unlocks both Hangout Seeker &amp; Hangout Partner access automatically.
          </p>

          {userProfile?.kycVerified && (
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-[#19C37D] shrink-0" />
              <span>
                Your KYC is verified &amp; synced internally — Seeker &amp; Partner modes both unlocked!
              </span>
            </div>
          )}
        </div>

        {/* Two Interactive Role Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 sm:gap-7">
          {/* Card 1: Hire Someone & Be a Hangout Seeker */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28 }}
            className="group bg-white border-2 border-[#0A2EB8]/18 hover:border-[#0A2EB8] rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-sm hover:shadow-xl transition-all"
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#0A2EB8] text-white flex items-center justify-center shrink-0">
                  <Compass className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0A2EB8]">
                  You&apos;re in command
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0B1230] leading-tight">
                  Would like to hire someone &amp; be a Hangout Seeker
                </h2>
                <p className="text-sm text-[#475569] leading-relaxed">
                  Never skip badminton, a sunrise run, or coffee table chess just because plans fell through. Pick the activity, spot, &amp; duration — browse ratings, hire a vetted companion, and unlock live chat on accept.
                </p>
              </div>

              {/* Interactive Vibe Preview */}
              <div className="bg-[#F3F7FF] border border-[#0A2EB8]/12 rounded-2xl p-4 space-y-3">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0A2EB8] block">
                  Tap to preview a vibe
                </span>
                <div className="flex flex-wrap gap-2">
                  {SEEKER_SPARK_ACTIVITIES.map((act) => {
                    const selected = act.id === activeSeekerSpark;
                    return (
                      <button
                        key={act.id}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setActiveSeekerSpark(act.id);
                        }}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                          selected
                            ? "bg-[#0A2EB8] text-white shadow-xs"
                            : "bg-white text-[#0B1230] border border-[#0A2EB8]/15 hover:border-[#0A2EB8]"
                        }`}
                      >
                        {act.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#0A2EB8]/10 text-xs">
                  <span className="font-semibold text-[#0B1230] truncate">
                    {currentSpark.spot}
                  </span>
                  <span className="font-extrabold text-[#0A2EB8] shrink-0 tabular-nums">
                    Companion fee: {currentSpark.rate}
                  </span>
                </div>
                <p className="text-[11px] text-[#475569]">
                  Fee covers companion&apos;s hangout time only (court charges, entry tickets &amp; food bills paid at the venue).
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onSelectSeeker();
              }}
              className="w-full min-h-[52px] px-6 py-3.5 rounded-2xl bg-[#0A2EB8] hover:bg-[#011C92] text-white font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md"
            >
              <span>Explore &amp; Hire as Hangout Seeker</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </motion.div>

          {/* Card 2: Apply for Hangout Partner & Earn Money */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.06 }}
            className="group bg-[#011C92] text-white border-2 border-[#3DAAFC]/35 hover:border-[#FFC83D] rounded-3xl p-6 sm:p-8 flex flex-col justify-between gap-6 shadow-lg transition-all"
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#FFC83D] text-[#0B1230] flex items-center justify-center shrink-0">
                  <Briefcase className="w-6 h-6" />
                </div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FFC83D] inline-flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Keep 90% via UPI</span>
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                  Apply for Hangout Partner &amp; Earn Money
                </h2>
                <p className="text-sm text-white/80 leading-relaxed">
                  Already playing evening rackets, leading sunrise trails, or hanging out at CyberHub cafés? Publish your time slots, accept requests on your terms, chat safely, and get paid per hangout.
                </p>
              </div>

              {/* Interactive Earnings Preview */}
              <div className="bg-white/8 border border-white/15 rounded-2xl p-4 space-y-3">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#FFC83D] block">
                  Tap session length to preview payout
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {PARTNER_EARN_TIERS.map((tier) => {
                    const selected = tier.id === activeEarnTier;
                    return (
                      <button
                        key={tier.id}
                        type="button"
                        onClick={() => {
                          audio.playClick();
                          setActiveEarnTier(tier.id);
                        }}
                        className={`min-h-[42px] px-2 py-2 rounded-xl text-xs font-extrabold transition-all cursor-pointer tabular-nums ${
                          selected
                            ? "bg-[#FFC83D] text-[#0B1230] shadow-xs"
                            : "bg-white/10 text-white hover:bg-white/18"
                        }`}
                      >
                        {tier.label}
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                  <span className="text-white/85 flex items-center gap-1">
                    <IndianRupee className="w-3.5 h-3.5 text-[#19C37D]" />
                    <span>Net partner payout:</span>
                  </span>
                  <span className="font-display text-lg font-extrabold text-[#FFC83D] tabular-nums">
                    {currentEarn.earn}
                  </span>
                </div>
                <p className="text-[11px] text-white/75 flex items-center gap-1.5">
                  <BadgeCheck className="w-3.5 h-3.5 text-[#3DAAFC] shrink-0" />
                  <span>{currentEarn.hangoutsPerWeek} · One KYC unlocks both roles</span>
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                audio.playClick();
                onSelectPartner();
              }}
              className="w-full min-h-[52px] px-6 py-3.5 rounded-2xl bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm sm:text-base inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md"
            >
              <span>Open Partner Portal &amp; Apply</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </motion.div>
        </div>

        {/* Quiet Safety Footer Line */}
        <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-[#475569] pt-2">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldCheck className="w-4 h-4 text-[#19C37D]" />
            <span>Govt-ID Verified &amp; Blue Light Two-Way Key</span>
          </span>
          <span className="text-[#0B1230]/25 hidden sm:inline">•</span>
          <span>Photos &amp; Live Chat unlock strictly after Partner acceptance</span>
        </div>
      </main>
    </div>
  );
}
