import React from "react";
import { motion, useMotionValue, useSpring, useMotionTemplate } from "motion/react";
import {
  ArrowRight,
  Briefcase,
  Compass,
  User as UserIcon,
} from "lucide-react";
import { UserProfile } from "../contexts/AuthContext";
import { audio } from "../utils/audio";
import { Link } from "react-router-dom";
import { SiteFooter } from "./SiteFooter";
import FaqSection from "./FaqSection";
import { PUBLIC_ACTIVITIES } from "../pages/PublicSharePages";

interface RoleGatewayScreenProps {
  isSignedIn: boolean;
  isAdmin?: boolean;
  userProfile: UserProfile | null;
  onSelectSeeker: () => void;
  onSelectPartner: () => void;
  onOpenSignIn: () => void;
  onOpenAdmin?: () => void;
}

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

const HOW_IT_WORKS_STEPS = [
  "Pick an activity, area and time.",
  "A partner accepts your request.",
  "Meet at a public spot and check in together.",
];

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
    rotateYRaw.set(((px - 50) / 50) * 5.5);
    rotateXRaw.set(((50 - py) / 50) * 5.5);
  };

  const handlePointerLeave = () => {
    rotateXRaw.set(0);
    rotateYRaw.set(0);
    mouseX.set(50);
    mouseY.set(50);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.42, delay, ease: EASE_OUT_EXPO }}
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
        whileHover={{ y: -4, scale: 1.01 }}
        whileTap={{ scale: 0.98 }}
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
  userProfile,
  onSelectSeeker,
  onSelectPartner,
  onOpenSignIn,
}: RoleGatewayScreenProps) {
  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0B1230] font-body selection:bg-[#3BACFD]/25 selection:text-[#0021A5] relative overflow-x-hidden">
      {/* Subtle Ambient Blue Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-28 -right-24 w-96 h-96 rounded-full bg-[#3BACFD]/12 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-32 -left-24 w-80 h-80 rounded-full bg-[#0021A5]/8 blur-3xl"
      />

      {/* Clean Single-Row Top Header (No Admin Button) */}
      <header className="sticky top-0 z-30 bg-[#0021A5] text-white border-b border-white/10">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <img
              src="/assets/aistudio/Happy_Hangouts_Logo_1d102f6e.jpg"
              alt="Happy Hangouts — Akele Kyu? Happy Hangouts Hai Na!"
              className="w-8 h-8 rounded-lg object-cover border border-white/25 bg-white"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap">
              Happy Hangouts
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              audio.playClick();
              onOpenSignIn();
            }}
            className="min-h-[38px] px-3.5 rounded-full bg-white text-[#0021A5] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-xs hover:bg-blue-50 transition-colors"
          >
            <UserIcon className="w-3.5 h-3.5 text-[#0021A5]" />
            <span>
              {isSignedIn
                ? userProfile?.name?.split(" ")[0] || "Account"
                : "Sign In"}
            </span>
          </button>
        </div>
      </header>

      {/* Main Hero */}
      <main className="relative z-10 flex-1 flex flex-col justify-center max-w-4xl mx-auto w-full px-4 sm:px-6 py-10 sm:py-16 space-y-8 sm:space-y-10">
        {/* Immediate Headline — No word-by-word fade or blur */}
        <div className="text-center space-y-3 sm:space-y-4">
          <p className="text-[11px] sm:text-xs font-extrabold uppercase tracking-[0.18em] text-[#0021A5]">
            Gurugram and Delhi
          </p>
          <h1 className="font-display text-[30px] sm:text-[48px] font-black text-[#0021A5] leading-[1.08] tracking-tight">
            Akele Kyu? Happy Hangouts Hai Na!
          </h1>
          <p className="text-sm sm:text-lg text-slate-700 leading-relaxed max-w-2xl mx-auto font-medium">
            Find a Hangout Partner for badminton, a café chess game, a morning run or a
            photo walk. Public places only. Book by the half hour.
          </p>
        </div>

        {/* Two Side-by-Side Horizontal Action Cards */}
        <div className="grid grid-cols-2 gap-3 sm:gap-6 items-stretch">
          <SpatialRoleCard
            delay={0.05}
            spotlightColor="rgba(59, 172, 253, 0.16)"
            onClick={() => {
              audio.playClick();
              onSelectSeeker();
            }}
            className="hh-card-sheen group w-full h-full text-left bg-white border-2 border-[#0021A5]/20 hover:border-[#0021A5] rounded-2xl sm:rounded-3xl p-4 sm:p-7 flex flex-col justify-between shadow-[0_12px_30px_-14px_rgba(0,33,165,0.22)] transition-colors cursor-pointer"
          >
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#0021A5] text-white flex items-center justify-center shrink-0">
                  <Compass className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-extrabold text-[#0021A5] tabular-nums">
                  From ₹199
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-[15px] sm:text-2xl font-extrabold text-[#0021A5] leading-snug">
                  Find a Hangout Partner
                </h2>
                <p className="text-[12px] sm:text-sm text-slate-600 leading-snug">
                  Book by the half hour in public spots
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#0021A5]/10">
              <span className="w-full min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-full bg-[#0021A5] group-hover:bg-[#001980] text-white text-[11px] sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors">
                <span>Explore</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </SpatialRoleCard>

          <SpatialRoleCard
            delay={0.1}
            spotlightColor="rgba(59, 172, 253, 0.22)"
            onClick={() => {
              audio.playClick();
              onSelectPartner();
            }}
            className="hh-card-sheen group w-full h-full text-left bg-[#0021A5] text-white rounded-2xl sm:rounded-3xl p-4 sm:p-7 flex flex-col justify-between shadow-[0_16px_38px_-14px_rgba(0,33,165,0.48)] transition-colors cursor-pointer"
          >
            <div className="space-y-3 sm:space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#3BACFD] text-[#0021A5] flex items-center justify-center shrink-0">
                  <Briefcase className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <span className="text-[11px] sm:text-xs font-extrabold text-[#3BACFD] tabular-nums">
                  Keep 100%
                </span>
              </div>

              <div className="space-y-1">
                <h2 className="font-display text-[15px] sm:text-2xl font-extrabold text-white leading-snug">
                  Become a Hangout Partner
                </h2>
                <p className="text-[12px] sm:text-sm text-blue-100 leading-snug">
                  Host activities &amp; set your rate
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-white/15">
              <span className="w-full min-h-[40px] sm:min-h-[44px] px-3 sm:px-4 rounded-full bg-[#3BACFD] group-hover:bg-[#2998ea] text-[#0021A5] text-[11px] sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors">
                <span>Learn More</span>
                <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:translate-x-1 transition-transform" />
              </span>
            </div>
          </SpatialRoleCard>
        </div>

        {/* One-line disclaimer directly under the cards */}
        <p className="text-center text-xs sm:text-sm text-slate-600 font-medium leading-relaxed max-w-2xl mx-auto">
          Happy Hangouts is for shared activities in public places. It is not a dating or
          escort service, and anyone who asks for that is removed.
        </p>

        {/* How it works — 3 Steps */}
        <section
          aria-label="How it works"
          className="rounded-2xl sm:rounded-3xl border border-[#0021A5]/15 bg-[#0021A5]/[0.03] p-5 sm:p-7"
        >
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0021A5] text-center mb-4">
            How it works
          </p>
          <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
            {HOW_IT_WORKS_STEPS.map((step, index) => (
              <li
                key={step}
                className="rounded-2xl bg-white border border-slate-200 px-4 py-3.5 flex items-start gap-3"
              >
                <span className="w-7 h-7 rounded-lg bg-[#0021A5] text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                  {index + 1}
                </span>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 leading-snug pt-0.5">
                  {step}
                </span>
              </li>
            ))}
          </ol>
        </section>

        {/* Shareable activity links */}
        <section aria-label="Popular activities" className="space-y-3 text-center">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-[#0021A5]">
            Explore activities in Gurugram and Delhi
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {PUBLIC_ACTIVITIES.map((act) => (
              <Link
                key={act.slug}
                to={`/activities/${act.slug}`}
                className="px-3.5 py-2 rounded-full border border-[#0021A5]/20 bg-white hover:border-[#0021A5] hover:bg-[#0021A5]/[0.04] text-xs font-bold text-[#0021A5] transition-colors"
              >
                {act.label}
              </Link>
            ))}
          </div>
        </section>
      </main>

      <FaqSection />

      <SiteFooter variant="dark" />
    </div>
  );
}
