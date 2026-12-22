import React from "react";
import { motion, AnimatePresence } from "motion/react";
import { Clock, Minus, Plus } from "lucide-react";
import {
  DURATION_STEP_MINUTES,
  MAX_DURATION_MINUTES,
  MIN_DURATION_MINUTES,
  clampDurationMinutes,
  formatDurationCompact,
  formatDurationLabel,
} from "../lib/firebase";
import { audio } from "../utils/audio";

interface DurationUpgradeStepperProps {
  durationMinutes: number;
  priceInr: number;
  nextIncrementInr?: number;
  minPriceVaries?: boolean;
  minMinutes?: number;
  maxMinutes?: number;
  onChange: (nextMinutes: number) => void;
  variant?: "card" | "heroBar" | "lightBar";
  subtitle?: string;
}

const EASE_SNAPPY = [0.22, 1, 0.36, 1] as const;

export default function DurationUpgradeStepper({
  durationMinutes,
  priceInr,
  nextIncrementInr,
  minPriceVaries = false,
  minMinutes = MIN_DURATION_MINUTES,
  maxMinutes = MAX_DURATION_MINUTES,
  onChange,
  variant = "card",
  subtitle,
}: DurationUpgradeStepperProps) {
  const safeMinutes = clampDurationMinutes(durationMinutes);
  const canDecrease = safeMinutes > minMinutes;
  const canIncrease = safeMinutes < maxMinutes;

  const handleStep = (delta: number) => {
    const next = clampDurationMinutes(safeMinutes + delta);
    if (next === safeMinutes) return;
    audio.playClick();
    onChange(next);
  };

  if (variant === "heroBar" || variant === "lightBar") {
    const isHero = variant === "heroBar";
    return (
      <div
        className={`inline-flex items-center rounded-full p-1 gap-1 shrink-0 whitespace-nowrap tabular-nums ${
          isHero
            ? "bg-white text-[#0B1230] shadow-xs"
            : "bg-[#F3F7FF] text-[#0B1230] border border-[#0A2EB8]/20"
        }`}
        role="group"
        aria-label="Upgrade hangout time in 30 minute steps"
      >
        <motion.button
          type="button"
          whileTap={canDecrease ? { scale: 0.88 } : undefined}
          disabled={!canDecrease}
          onClick={() => handleStep(-DURATION_STEP_MINUTES)}
          aria-label="Decrease hangout duration by 30 minutes"
          className="w-8 h-8 rounded-full bg-[#F3F7FF] hover:bg-blue-100 text-[#0A2EB8] flex items-center justify-center cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
        >
          <Minus className="w-3.5 h-3.5" />
        </motion.button>

        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div
            key={`${safeMinutes}-${priceInr}`}
            initial={{ opacity: 0, y: -5, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 5, scale: 0.94 }}
            transition={{ duration: 0.16, ease: EASE_SNAPPY }}
            className="px-2 text-xs font-extrabold leading-tight flex items-center gap-1.5"
          >
            <span>{formatDurationCompact(safeMinutes)}</span>
            <span className="text-[#0B1230]/30">·</span>
            <span className="text-[#0A2EB8]">
              {minPriceVaries ? `from ₹${priceInr}` : `₹${priceInr}`}
            </span>
          </motion.div>
        </AnimatePresence>

        <motion.button
          type="button"
          whileHover={canIncrease ? { scale: 1.03 } : undefined}
          whileTap={canIncrease ? { scale: 0.9 } : undefined}
          disabled={!canIncrease}
          onClick={() => handleStep(DURATION_STEP_MINUTES)}
          aria-label="Upgrade hangout duration by 30 minutes"
          className="h-8 px-2.5 rounded-full bg-[#3BACFD] hover:bg-[#2998ea] text-[#0021A5] text-[11px] font-extrabold inline-flex items-center gap-0.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Plus className="w-3 h-3 stroke-[2.75]" />
          <span>30m</span>
        </motion.button>
      </div>
    );
  }

  const blockCount = Math.max(1, Math.round(safeMinutes / DURATION_STEP_MINUTES));

  return (
    <div className="rounded-2xl border border-[#0A2EB8]/18 bg-[#F9FBFF] p-3.5 sm:p-4 space-y-3 tabular-nums">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#011C92]">
            <Clock className="w-3.5 h-3.5 text-[#0A2EB8] shrink-0" />
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={safeMinutes}
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.16, ease: EASE_SNAPPY }}
              >
                {formatDurationLabel(safeMinutes)}
              </motion.span>
            </AnimatePresence>
            {safeMinutes === minMinutes && (
              <span className="text-[10px] font-bold text-[#108A54] bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                30 min min
              </span>
            )}
          </div>
          <p className="text-[11px] text-[#475569] mt-0.5">
            {subtitle || "One rate per 30 min · Total shown before booking · GST: [TO CONFIRM]"}
          </p>
        </div>

        <div className="text-right shrink-0">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={priceInr}
              initial={{ opacity: 0, y: -6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.92 }}
              transition={{ duration: 0.18, ease: EASE_SNAPPY }}
              className="font-display text-lg sm:text-xl font-extrabold text-[#0B1230] leading-none block"
            >
              Total: ₹{priceInr.toLocaleString("en-IN")}
            </motion.span>
          </AnimatePresence>
          <span className="text-[10px] font-semibold text-[#64748B]">
            {blockCount} × 30 min · GST [TO CONFIRM]
          </span>
        </div>
      </div>

      {/* Segmented Kinetic Energy Meter (each block = 30m step) */}
      <div className="grid grid-cols-8 gap-1.5 h-2 items-center">
        {Array.from({ length: 8 }).map((_, idx) => {
          const active = idx < blockCount;
          return (
            <motion.span
              key={idx}
              initial={false}
              animate={{
                scaleY: active ? 1 : 0.65,
                opacity: active ? 1 : 0.25,
              }}
              transition={{
                type: "spring",
                stiffness: 420,
                damping: 26,
                delay: active ? idx * 0.02 : 0,
              }}
              className={`h-full rounded-full ${
                active
                  ? "bg-gradient-to-r from-[#0A2EB8] via-[#3DAAFC] to-[#19C37D] shadow-[0_0_8px_rgba(61,170,252,0.55)]"
                  : "bg-[#0A2EB8]/35"
              }`}
            />
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2">
        <motion.button
          type="button"
          whileTap={canDecrease ? { scale: 0.93 } : undefined}
          disabled={!canDecrease}
          onClick={() => handleStep(-DURATION_STEP_MINUTES)}
          className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-[#0B1230]/15 text-xs font-bold text-[#0B1230] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Minus className="w-3.5 h-3.5 text-[#0A2EB8]" />
          <span>30 min</span>
        </motion.button>

        <div className="flex-1 text-center px-2">
          <span className="text-xs font-extrabold text-[#0B1230] block">
            {formatDurationLabel(safeMinutes)}
          </span>
          <span className="text-[10px] text-[#64748B] block">
            {canIncrease
              ? nextIncrementInr && nextIncrementInr > 0
                ? `Next +30 min adds ₹${nextIncrementInr}`
                : "Tap + to extend +30 min"
              : "Max 8 hrs reached"}
          </span>
        </div>

        <motion.button
          type="button"
          whileHover={canIncrease ? { y: -1 } : undefined}
          whileTap={canIncrease ? { scale: 0.93 } : undefined}
          disabled={!canIncrease}
          onClick={() => handleStep(DURATION_STEP_MINUTES)}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-xs transition-colors"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.75] text-[#3BACFD]" />
          <span>30 min</span>
          {canIncrease && nextIncrementInr && nextIncrementInr > 0 ? (
            <span className="text-[#3BACFD] font-bold ml-0.5">+₹{nextIncrementInr}</span>
          ) : null}
        </motion.button>
      </div>
    </div>
  );
}
