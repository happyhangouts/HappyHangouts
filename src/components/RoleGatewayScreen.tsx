import React, { useState } from "react";
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  CheckCircle2,
  Compass,
  LayoutDashboard,
  Minus,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User as UserIcon,
  X,
} from "lucide-react";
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

type FeatureKey = "bluelight" | "stepper" | "optimizer" | "calendar";

const FEATURE_TABS: Array<{
  id: FeatureKey;
  label: string;
  badge: string;
  title: string;
  desc: string;
}> = [
  {
    id: "stepper",
    label: "30m+ Flex",
    badge: "Starting ₹199",
    title: "30-Min Start + Tap-to-Upgrade Time",
    desc: "Book from 30 minutes minimum and tap +30m to scale duration and transparent pricing live.",
  },
  {
    id: "bluelight",
    label: "Blue Light",
    badge: "Two-Way Key",
    title: "Mutual 6-Char Check-In & Guardian SOS",
    desc: "Both phones verify unique Happy Keys before the live Blue Light timer starts at public NCR venues.",
  },
  {
    id: "optimizer",
    label: "Rate AI",
    badge: "Partner Edge",
    title: "Smart Rate Optimizer for Companions",
    desc: "Benchmarks NCR hub demand, local supply, and partner rating to suggest higher-converting rates.",
  },
  {
    id: "calendar",
    label: "Weekly Grid",
    badge: "Live Slots",
    title: "Tap-to-Toggle Weekly Availability",
    desc: "Partners paint open morning, afternoon, and evening windows once—seekers only see real open slots.",
  },
];

export default function RoleGatewayScreen({
  isSignedIn,
  isAdmin,
  userProfile,
  onSelectSeeker,
  onSelectPartner,
  onOpenSignIn,
  onOpenAdmin,
}: RoleGatewayScreenProps) {
  const [activeFeature, setActiveFeature] = useState<FeatureKey | null>(null);
  const [demoMins, setDemoMins] = useState<number>(30);

  const demoPrice = 199 + Math.round((demoMins - 30) / 30) * 150;
  const demoHoursLabel =
    demoMins < 60
      ? `${demoMins} min`
      : demoMins % 60 === 0
      ? `${demoMins / 60} ${demoMins === 60 ? "hr" : "hrs"}`
      : `${Math.floor(demoMins / 60)}h ${demoMins % 60}m`;

  const selectedFeatureData = activeFeature
    ? FEATURE_TABS.find((f) => f.id === activeFeature) || null
    : null;

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FBFF] text-[#0B1230] font-body selection:bg-[#3DAAFC]/25 selection:text-[#011C92]">
      {/* Compact Single-Row Top Header */}
      <header className="sticky top-0 z-30 bg-[#011C92] text-white border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
              alt="Happy Hangouts"
              className="w-8 h-8 rounded-lg object-cover border border-white/25"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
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
                    ? "min-h-[38px] px-3.5 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                    : "min-h-[38px] px-3.5 rounded-full bg-white/12 hover:bg-white/22 text-white border border-white/20 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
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
              className="min-h-[38px] px-3.5 rounded-full bg-white text-[#0B1230] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs"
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

      {/* Spacious Horizontal-First Role Gateway */}
      <main className="flex-1 flex flex-col justify-center max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-14 space-y-7 sm:space-y-10">
        {/* Minimalist Intro with Breathing Room */}
        <div className="text-center space-y-2.5">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-[#0A2EB8]">
            Delhi NCR · Verified Companions
          </p>
          <h1 className="font-display text-[26px] sm:text-[42px] font-black text-[#011C92] leading-[1.08] tracking-tight">
            How do you want to step in today?
          </h1>

          {userProfile?.kycVerified && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
              <span>KYC synced — both modes unlocked</span>
            </div>
          )}
        </div>

        {/* Both Options Side-by-Side Horizontally on Mobile & Desktop */}
        <div className="grid grid-cols-2 gap-3 sm:gap-6 items-stretch">
          {/* Option 1: Hire Someone & Be a Hangout Seeker */}
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onSelectSeeker();
            }}
            className="group w-full text-left bg-white border-2 border-[#0A2EB8]/18 hover:border-[#0A2EB8] active:scale-[0.99] rounded-2xl sm:rounded-3xl p-4 sm:p-7 flex flex-col justify-between gap-4 sm:gap-6 shadow-[0_10px_28px_-14px_rgba(10,46,184,0.28)] hover:shadow-[0_18px_36px_-14px_rgba(10,46,184,0.35)] transition-all cursor-pointer"
          >
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#0A2EB8] text-white flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-extrabold text-[#0A2EB8] tabular-nums">
                  From ₹199
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-[16px] sm:text-2xl font-extrabold text-[#0B1230] leading-snug">
                  Hire Someone
                </h2>
                <p className="text-[12px] sm:text-sm text-[#475569] leading-snug">
                  Be a Hangout Seeker · 30m+ upgrades
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#0A2EB8]/10 flex items-center justify-between gap-2">
              <span className="w-full min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-full bg-[#0A2EB8] group-hover:bg-[#011C92] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors">
                <span>Explore</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </button>

          {/* Option 2: Apply for Hangout Partner & Earn Money */}
          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onSelectPartner();
            }}
            className="group w-full text-left bg-gradient-to-br from-[#011C92] via-[#0626AA] to-[#011675] text-white border-2 border-[#3DAAFC]/35 hover:border-[#FFC83D] active:scale-[0.99] rounded-2xl sm:rounded-3xl p-4 sm:p-7 flex flex-col justify-between gap-4 sm:gap-6 shadow-[0_14px_34px_-14px_rgba(1,28,146,0.55)] transition-all cursor-pointer"
          >
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#FFC83D] text-[#0B1230] flex items-center justify-center shrink-0">
                  <Briefcase className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-extrabold text-[#FFC83D] tabular-nums">
                  Keep 90%
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-[16px] sm:text-2xl font-extrabold text-white leading-snug">
                  Apply as Partner
                </h2>
                <p className="text-[12px] sm:text-sm text-white/80 leading-snug">
                  Host hangouts &amp; earn via UPI
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-white/12 flex items-center justify-between gap-2">
              <span className="w-full min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-full bg-[#FFC83D] group-hover:bg-[#f5bc2c] text-[#0B1230] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors">
                <span>Apply Now</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-0.5 transition-transform" />
              </span>
            </div>
          </button>
        </div>

        {/* Sleek Signature Features Dock (Compact by Default, Interactive on Tap) */}
        <section aria-label="Platform highlights" className="pt-1 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#475569] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#0A2EB8]" />
              <span>Tap a signature feature</span>
            </span>
            <span className="text-[11px] font-semibold text-[#64748B]">
              Same KYC unlocks both
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2">
            {FEATURE_TABS.map((feat) => {
              const selected = activeFeature === feat.id;
              return (
                <button
                  key={feat.id}
                  type="button"
                  onClick={() => {
                    audio.playClick();
                    setActiveFeature(selected ? null : feat.id);
                  }}
                  className={`min-h-[56px] px-2 py-2.5 rounded-2xl border text-center flex flex-col items-center justify-center gap-1 cursor-pointer transition-all ${
                    selected
                      ? "bg-[#011C92] text-white border-[#011C92] shadow-md"
                      : "bg-white text-[#0B1230] border-[#0A2EB8]/12 hover:border-[#0A2EB8]/45"
                  }`}
                >
                  {feat.id === "stepper" && (
                    <Plus className={`w-4 h-4 ${selected ? "text-[#FFC83D]" : "text-[#0A2EB8]"}`} />
                  )}
                  {feat.id === "bluelight" && (
                    <Radio className={`w-4 h-4 ${selected ? "text-[#3DAAFC]" : "text-[#0A2EB8]"}`} />
                  )}
                  {feat.id === "optimizer" && (
                    <TrendingUp className={`w-4 h-4 ${selected ? "text-[#19C37D]" : "text-[#0A2EB8]"}`} />
                  )}
                  {feat.id === "calendar" && (
                    <CalendarDays className={`w-4 h-4 ${selected ? "text-[#FFC83D]" : "text-[#0A2EB8]"}`} />
                  )}
                  <span className="text-[11px] font-extrabold leading-none whitespace-nowrap">
                    {feat.label}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Expandable Live Interactive Feature Preview */}
          {selectedFeatureData && (
            <div className="bg-white border border-[#0A2EB8]/18 rounded-2xl p-4 sm:p-5 shadow-md space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0A2EB8]">
                    {selectedFeatureData.badge}
                  </span>
                  <h3 className="font-display text-base font-extrabold text-[#0B1230] mt-0.5">
                    {selectedFeatureData.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveFeature(null)}
                  aria-label="Close feature preview"
                  className="w-8 h-8 rounded-full bg-[#F3F7FF] text-[#475569] hover:text-[#0B1230] flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                {selectedFeatureData.desc}
              </p>

              {selectedFeatureData.id === "stepper" && (
                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#0A2EB8]/10">
                  <div>
                    <p className="text-[11px] font-bold text-[#475569]">Try live duration</p>
                    <p className="font-display text-lg font-extrabold text-[#011C92] tabular-nums">
                      ₹{demoPrice} <span className="text-xs font-semibold text-[#475569]">/ {demoHoursLabel}</span>
                    </p>
                  </div>
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={demoMins <= 30}
                      onClick={() => {
                        audio.playClick();
                        setDemoMins((m) => Math.max(30, m - 30));
                      }}
                      aria-label="Decrease 30 minutes"
                      className="w-9 h-9 rounded-full bg-[#F3F7FF] text-[#0A2EB8] disabled:opacity-40 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={demoMins >= 240}
                      onClick={() => {
                        audio.playClick();
                        setDemoMins((m) => Math.min(240, m + 30));
                      }}
                      className="h-9 px-3 rounded-full bg-[#0A2EB8] text-white text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>30 min</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Quiet Single-Line Trust Footer */}
        <p className="text-center text-xs text-[#64748B] font-medium flex items-center justify-center gap-1.5">
          <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0" />
          <span>Govt-ID Verified · Public NCR Venues · Two-Way Blue Light Check-In</span>
        </p>
      </main>
    </div>
  );
}
