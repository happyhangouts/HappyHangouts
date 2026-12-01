import React from "react";
import { Check } from "lucide-react";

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
    sm: { wrap: "w-7 h-7", core: "w-3.5 h-3.5", ring: "w-6 h-6" },
    md: { wrap: "w-11 h-11", core: "w-5 h-5", ring: "w-10 h-10" },
    lg: { wrap: "w-16 h-16", core: "w-8 h-8", ring: "w-14 h-14" },
    xl: { wrap: "w-28 h-28", core: "w-14 h-14", ring: "w-24 h-24" },
  }[size];

  if (state === "active") {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 ${dims.wrap} ${className}`}
        aria-label="Happy Hangouts Blue Light Active"
      >
        <span
          className={`absolute rounded-full bg-[#3DAAFC]/35 hh-blue-halo ${dims.ring}`}
        />
        <span
          className={`absolute rounded-full bg-[#0A2EB8]/25 blur-[2px] ${dims.ring}`}
        />
        <span
          className={`relative rounded-full bg-gradient-to-br from-[#3DAAFC] via-[#0A2EB8] to-[#011C92] border-2 border-white/90 hh-blue-beacon ${dims.core}`}
        />
      </span>
    );
  }

  if (state === "completed") {
    return (
      <span
        className={`relative inline-flex items-center justify-center shrink-0 rounded-full bg-[#19C37D]/15 border border-[#19C37D]/40 text-[#19C37D] ${dims.wrap} ${className}`}
        aria-label="Hangout Completed"
      >
        <Check className={size === "sm" ? "w-3.5 h-3.5" : "w-5 h-5"} />
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 ${dims.wrap} ${className}`}
      aria-label={state === "pending" ? "Awaiting Verification" : "Blue Light Stopped"}
    >
      {state === "pending" && (
        <span
          className={`absolute rounded-full bg-[#3DAAFC]/15 border border-[#3DAAFC]/35 ${dims.ring}`}
        />
      )}
      <span
        className={`relative rounded-full ${
          state === "pending"
            ? "bg-gradient-to-br from-[#3DAAFC]/75 to-[#0A2EB8]/80 border-2 border-white/80 shadow-[0_0_20px_rgba(61,170,252,0.45)]"
            : "bg-slate-200 border border-slate-300"
        } ${dims.core}`}
      />
    </span>
  );
}
