import React, { useState } from "react";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useSpring,
  useMotionTemplate,
} from "motion/react";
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

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

interface SpatialRoleCardProps {
  children: React.ReactNode;
  onClick: () => void;
  delay: number;
  className: string;
  spotlightColor: string;
}

function SpatialRoleCard({
  children,
  onClick,
  delay,
  className,
  spotlightColor,
}: SpatialRoleCardProps) {
  const mouseX = useMotionValue(50);
  const mouseY = useMotionValue(50);
  const rotateXRaw = useMotionValue(0);
  const rotateYRaw = useMotionValue(0);

  const rotateX = useSpring(rotateXRaw, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(rotateYRaw, { stiffness: 260, damping: 24 });
  const glowX = useSpring(mouseX, { stiffness: 260, damping: 28 });
  const glowY = useSpring(mouseY, { stiffness: 260, damping: 28 });

  const spotlightBg = useMotionTemplate`radial-gradient(240px circle at ${glowX}% ${glowY}%, ${spotlightColor}, transparent 72%)`;

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const px = ((e.clientX - rect.left) / rect.width) * 100;
    const py = ((e.clientY - rect.top) / rect.height) * 100;
    mouseX.set(px);
    mouseY.set(py);
    rotateYRaw.set(((px - 50) / 50) * 6.5);
    rotateXRaw.set(((50 - py) / 50) * 6.5);
  };

  const handlePointerLeave = () => {
    rotateXRaw.set(0);
    rotateYRaw.set(0);
    mouseX.set(50);
    mouseY.set(50);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 22, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.48, delay, ease: EASE_OUT_EXPO }}
      style={{ perspective: 950 }}
      className="h-full"
    >
      <motion.button
        type="button"
        onClick={onClick}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          rotateX,
          rotateY,
          transformStyle: "preserve-3d",
        }}
        whileHover={{ y: -5, scale: 1.01 }}
        whileTap={{ scale: 0.97 }}
        className={`relative overflow-hidden ${className}`}
      >
        <motion.span
          aria-hidden="true"
          style={{ background: spotlightBg }}
          className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
        />
        <span className="relative z-10 flex flex-col justify-between gap-4 sm:gap-6 h-full w-full">
          {children}
        </span>
      </motion.button>
    </motion.div>
  );
}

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

  const headlineWords = ["How", "do", "you", "want", "to", "step", "in", "today?"];

  return (
    <div className="min-h-screen flex flex-col bg-[#F9FBFF] text-[#0B1230] font-body selection:bg-[#3DAAFC]/25 selection:text-[#011C92] relative overflow-hidden">
      {/* Futuristic Orbital Hologram Rings + Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full bg-[#3DAAFC]/14 blur-3xl hh-ambient-float"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-24 w-80 h-80 rounded-full bg-[#FFC83D]/14 blur-3xl hh-ambient-float"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-12 flex justify-center overflow-hidden opacity-45"
      >
        <svg className="w-[460px] h-[460px] sm:w-[580px] sm:h-[580px]" viewBox="0 0 400 400" fill="none">
          <circle
            cx="200"
            cy="200"
            r="170"
            stroke="rgba(10, 46, 184, 0.08)"
            strokeWidth="1"
            strokeDasharray="6 10"
            className="origin-center hh-orbital-spin"
          />
          <circle
            cx="200"
            cy="200"
            r="132"
            stroke="rgba(61, 170, 252, 0.14)"
            strokeWidth="1.25"
            strokeDasharray="18 14"
            className="origin-center hh-orbital-spin-reverse"
          />
        </svg>
      </div>

      {/* Compact Single-Row Top Header */}
      <header className="sticky top-0 z-30 bg-[#011C92]/95 backdrop-blur-md text-white border-b border-white/10">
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
              <motion.button
                type="button"
                whileTap={{ scale: 0.94 }}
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
              </motion.button>
            )}
            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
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
            </motion.button>
          </div>
        </div>
      </header>

      {/* Spacious Horizontal-First Role Gateway */}
      <main className="relative z-10 flex-1 flex flex-col justify-center max-w-3xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-14 space-y-7 sm:space-y-10">
        {/* Kinetic Word-by-Word Intro Reveal */}
        <div className="text-center space-y-2.5">
          <motion.p
            initial={{ opacity: 0, y: 10, letterSpacing: "0.24em" }}
            animate={{ opacity: 1, y: 0, letterSpacing: "0.18em" }}
            transition={{ duration: 0.45, ease: EASE_OUT_EXPO }}
            className="text-[11px] font-extrabold uppercase text-[#0A2EB8]"
          >
            Delhi NCR · Verified Companions
          </motion.p>
          <h1 className="font-display text-[26px] sm:text-[42px] font-black text-[#011C92] leading-[1.08] tracking-tight flex flex-wrap items-center justify-center gap-x-2 sm:gap-x-3">
            {headlineWords.map((word, idx) => (
              <motion.span
                key={`${word}-${idx}`}
                initial={{ opacity: 0, y: 16, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                transition={{
                  duration: 0.42,
                  delay: 0.04 + idx * 0.04,
                  ease: EASE_OUT_EXPO,
                }}
                className="inline-block"
              >
                {word}
              </motion.span>
            ))}
          </h1>

          {userProfile?.kycVerified && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.28, duration: 0.3 }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-[#19C37D] shrink-0" />
              <span>KYC synced — both modes unlocked</span>
            </motion.div>
          )}
        </div>

        {/* Both Options Side-by-Side Horizontally with 3D Pointer Tilt & Spotlight */}
        <div className="grid grid-cols-2 gap-3 sm:gap-6 items-stretch">
          {/* Option 1: Hire Someone & Be a Hangout Seeker */}
          <SpatialRoleCard
            delay={0.14}
            spotlightColor="rgba(61, 170, 252, 0.16)"
            onClick={() => {
              audio.playClick();
              onSelectSeeker();
            }}
            className="hh-card-sheen group w-full h-full text-left bg-white/95 backdrop-blur-sm border-2 border-[#0A2EB8]/18 hover:border-[#0A2EB8] rounded-2xl sm:rounded-3xl p-4 sm:p-7 flex flex-col justify-between shadow-[0_12px_30px_-14px_rgba(10,46,184,0.28)] hover:shadow-[0_24px_48px_-14px_rgba(10,46,184,0.38)] transition-colors cursor-pointer"
          >
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#0A2EB8] text-white flex items-center justify-center shrink-0 group-hover:scale-108 transition-transform shadow-[0_6px_16px_-4px_rgba(10,46,184,0.45)]">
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
              <span className="w-full min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-full bg-[#0A2EB8] group-hover:bg-[#011C92] text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shadow-[0_6px_18px_-6px_rgba(10,46,184,0.5)]">
                <span>Explore</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </SpatialRoleCard>

          {/* Option 2: Apply for Hangout Partner & Earn Money */}
          <SpatialRoleCard
            delay={0.21}
            spotlightColor="rgba(255, 200, 61, 0.2)"
            onClick={() => {
              audio.playClick();
              onSelectPartner();
            }}
            className="hh-card-sheen hh-holo-beam group w-full h-full text-left bg-gradient-to-br from-[#011C92] via-[#0626AA] to-[#011675] text-white rounded-2xl sm:rounded-3xl p-4 sm:p-7 flex flex-col justify-between shadow-[0_16px_38px_-14px_rgba(1,28,146,0.62)] hover:shadow-[0_26px_52px_-14px_rgba(10,46,184,0.72)] transition-colors cursor-pointer"
          >
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#FFC83D] text-[#0B1230] flex items-center justify-center shrink-0 group-hover:scale-108 transition-transform shadow-[0_6px_16px_-4px_rgba(255,200,61,0.55)]">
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
              <span className="w-full min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-full bg-[#FFC83D] group-hover:bg-[#f5bc2c] text-[#0B1230] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors shadow-[0_6px_18px_-6px_rgba(255,200,61,0.5)]">
                <span>Apply Now</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </SpatialRoleCard>
        </div>

        {/* Sleek Signature Features Dock (Compact by Default, Interactive on Tap) */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.28, ease: EASE_OUT_EXPO }}
          aria-label="Platform highlights"
          className="pt-1 space-y-3"
        >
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
                <motion.button
                  key={feat.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={() => {
                    audio.playClick();
                    setActiveFeature(selected ? null : feat.id);
                  }}
                  className={`relative min-h-[56px] px-2 py-2.5 rounded-2xl border text-center flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors overflow-hidden ${
                    selected
                      ? "text-white border-[#011C92] shadow-md"
                      : "bg-white text-[#0B1230] border-[#0A2EB8]/12 hover:border-[#0A2EB8]/45"
                  }`}
                >
                  {selected && (
                    <motion.span
                      layoutId="gatewayFeatureActivePill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 bg-gradient-to-br from-[#011C92] to-[#0A2EB8] -z-0"
                    />
                  )}
                  <span className="relative z-10 flex flex-col items-center justify-center gap-1">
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
                  </span>
                </motion.button>
              );
            })}
          </div>

          {/* Expandable Live Interactive Feature Preview */}
          <AnimatePresence mode="wait">
            {selectedFeatureData && (
              <motion.div
                key={selectedFeatureData.id}
                initial={{ opacity: 0, y: 12, scale: 0.97, filter: "blur(4px)" }}
                animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -8, scale: 0.97, filter: "blur(4px)" }}
                transition={{ duration: 0.24, ease: EASE_OUT_EXPO }}
                className="bg-white/95 backdrop-blur-md border border-[#0A2EB8]/20 rounded-2xl p-4 sm:p-5 shadow-[0_18px_40px_-14px_rgba(10,46,184,0.22)] space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0A2EB8]">
                      {selectedFeatureData.badge}
                    </span>
                    <h3 className="font-display text-base font-extrabold text-[#0B1230] mt-0.5">
                      {selectedFeatureData.title}
                    </h3>
                  </div>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setActiveFeature(null)}
                    aria-label="Close feature preview"
                    className="w-8 h-8 rounded-full bg-[#F3F7FF] text-[#475569] hover:text-[#0B1230] flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </motion.button>
                </div>
                <p className="text-xs sm:text-sm text-[#475569] leading-relaxed">
                  {selectedFeatureData.desc}
                </p>

                {selectedFeatureData.id === "stepper" && (
                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#0A2EB8]/10">
                    <div>
                      <p className="text-[11px] font-bold text-[#475569]">Try live duration</p>
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.p
                          key={demoMins}
                          initial={{ opacity: 0, y: -6, scale: 0.94 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 6, scale: 0.94 }}
                          transition={{ duration: 0.18, ease: EASE_OUT_EXPO }}
                          className="font-display text-lg font-extrabold text-[#011C92] tabular-nums"
                        >
                          ₹{demoPrice}{" "}
                          <span className="text-xs font-semibold text-[#475569]">
                            / {demoHoursLabel}
                          </span>
                        </motion.p>
                      </AnimatePresence>
                    </div>
                    <div className="inline-flex items-center gap-1.5">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.9 }}
                        disabled={demoMins <= 30}
                        onClick={() => {
                          audio.playClick();
                          setDemoMins((m) => Math.max(30, m - 30));
                        }}
                        aria-label="Decrease 30 minutes"
                        className="w-9 h-9 rounded-full bg-[#F3F7FF] text-[#0A2EB8] disabled:opacity-40 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-4 h-4" />
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        disabled={demoMins >= 240}
                        onClick={() => {
                          audio.playClick();
                          setDemoMins((m) => Math.min(240, m + 30));
                        }}
                        className="h-9 px-3 rounded-full bg-[#0A2EB8] text-white text-xs font-extrabold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>30 min</span>
                      </motion.button>
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>

        {/* Quiet Single-Line Trust Footer */}
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.36, duration: 0.4 }}
          className="text-center text-xs text-[#64748B] font-medium flex items-center justify-center gap-1.5"
        >
          <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0" />
          <span>Govt-ID Verified · Public NCR Venues · Two-Way Blue Light Check-In</span>
        </motion.p>
      </main>
    </div>
  );
}
