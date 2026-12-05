import React from "react";
import { motion } from "motion/react";

export type BlueLightVisualState = "active" | "pending" | "completed" | "stopped";

interface BlueLightBeaconProps {
  state: BlueLightVisualState;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

export default function BlueLightBeacon({
  state,
  size = "md",
  className = "",
}: BlueLightBeaconProps) {
  const dims = {
    sm: { wrap: "w-7 h-7", core: "w-3.5 h-3.5", ring: "w-6 h-6", check: "w-3.5 h-3.5" },
    md: { wrap: "w-11 h-11", core: "w-5 h-5", ring: "w-10 h-10", check: "w-5 h-5" },
    lg: { wrap: "w-16 h-16", core: "w-8 h-8", ring: "w-14 h-14", check: "w-7 h-7" },
    xl: { wrap: "w-28 h-28", core: "w-14 h-14", ring: "w-24 h-24", check: "w-11 h-11" },
  }[size];

  if (state === "active") {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 ${dims.wrap} ${className}`}
        aria-label="Happy Hangouts Blue Light Active"
      >
        {/* Rotating Radar Sweep Conic Beam */}
        <span
          aria-hidden="true"
          className={`absolute rounded-full hh-radar-sweep opacity-90 pointer-events-none ${dims.wrap}`}
        />

        {/* Staggered Sonar Waves */}
        <motion.span
          animate={{ scale: [0.88, 1.95], opacity: [0.65, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeOut" }}
          className={`absolute rounded-full border border-[#3DAAFC]/65 bg-[#3DAAFC]/20 ${dims.ring}`}
        />
        <motion.span
          animate={{ scale: [0.88, 1.95], opacity: [0.5, 0] }}
          transition={{ duration: 2.2, delay: 0.73, repeat: Infinity, ease: "easeOut" }}
          className={`absolute rounded-full border border-[#3DAAFC]/50 bg-[#3DAAFC]/15 ${dims.ring}`}
        />
        <motion.span
          animate={{ scale: [0.88, 1.95], opacity: [0.4, 0] }}
          transition={{ duration: 2.2, delay: 1.46, repeat: Infinity, ease: "easeOut" }}
          className={`absolute rounded-full border border-[#FFC83D]/40 ${dims.ring}`}
        />

        {/* Orbital Wireframe HUD Ring */}
        <svg
          aria-hidden="true"
          viewBox="0 0 48 48"
          className={`absolute inset-0 w-full h-full hh-orbital-spin pointer-events-none`}
        >
          <circle
            cx="24"
            cy="24"
            r="22"
            fill="none"
            stroke="rgba(61, 170, 252, 0.55)"
            strokeWidth="1.2"
            strokeDasharray="6 5"
          />
        </svg>

        {/* Core Glow */}
        <span
          className={`absolute rounded-full bg-[#0A2EB8]/30 blur-[3px] ${dims.ring}`}
        />
        <motion.span
          animate={{ scale: [0.95, 1.07, 0.95] }}
          transition={{ duration: 2.1, repeat: Infinity, ease: "easeInOut" }}
          className={`relative rounded-full bg-gradient-to-br from-[#3DAAFC] via-[#0A2EB8] to-[#011C92] border-2 border-white/95 shadow-[0_0_24px_rgba(61,170,252,0.85)] ${dims.core}`}
        />
      </span>
    );
  }

  if (state === "completed") {
    return (
      <motion.span
        initial={{ scale: 0.68, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 390, damping: 24 }}
        className={`relative inline-flex items-center justify-center shrink-0 rounded-full bg-[#19C37D]/15 border border-[#19C37D]/45 text-[#19C37D] shadow-[0_0_18px_rgba(25,195,125,0.3)] ${dims.wrap} ${className}`}
        aria-label="Hangout Completed"
      >
        <motion.span
          initial={{ scale: 0.7, opacity: 0.85 }}
          animate={{ scale: 1.65, opacity: 0 }}
          transition={{ duration: 0.7, ease: "easeOut" }}
          className="absolute inset-0 rounded-full border-2 border-[#19C37D]/60 pointer-events-none"
        />
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={dims.check}
          aria-hidden="true"
        >
          <motion.path
            d="M5 13l4 4L19 7"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: 0.42, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          />
        </svg>
      </motion.span>
    );
  }

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${dims.wrap} ${className}`}
      aria-label={state === "pending" ? "Awaiting Verification" : "Blue Light Stopped"}
    >
      {state === "pending" && (
        <>
          <svg
            aria-hidden="true"
            viewBox="0 0 48 48"
            className="absolute inset-0 w-full h-full hh-orbital-spin pointer-events-none"
          >
            <circle
              cx="24"
              cy="24"
              r="21"
              fill="none"
              stroke="rgba(61, 170, 252, 0.55)"
              strokeWidth="1.25"
              strokeDasharray="4 6"
            />
          </svg>
          <motion.span
            animate={{ scale: [0.94, 1.1, 0.94], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
            className={`absolute rounded-full bg-[#3DAAFC]/15 border border-[#3DAAFC]/40 ${dims.ring}`}
          />
        </>
      )}
      <span
        className={`relative rounded-full ${
          state === "pending"
            ? "bg-gradient-to-br from-[#3DAAFC]/80 to-[#0A2EB8]/85 border-2 border-white/85 shadow-[0_0_20px_rgba(61,170,252,0.5)]"
            : "bg-slate-200 border border-slate-300"
        } ${dims.core}`}
      />
    </span>
  );
}
