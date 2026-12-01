import React from "react";
import { Lock, Radio, ShieldCheck } from "lucide-react";
import BlueLightBeacon from "./BlueLightBeacon";

interface BlueLightTrustStripProps {
  audience?: "both" | "seeker" | "partner";
  compact?: boolean;
  className?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export default function BlueLightTrustStrip({
  audience = "both",
  compact = false,
  className = "",
  actionLabel,
  onAction,
}: BlueLightTrustStripProps) {
  const headline =
    audience === "partner"
      ? "Blue Light Trust — Built for Hangout Partners Too"
      : audience === "seeker"
      ? "Blue Light Trust — Your In-Person Safety Shield"
      : "Happy Hangouts Blue Light — Mutual Trust for Seekers & Partners";

  const subline =
    audience === "partner"
      ? "Every booking uses two-way in-person verification. Neither person can start or fake a meetup alone, protecting your safety, attendance log, and instant UPI payout."
      : audience === "seeker"
      ? "When you meet your verified Partner in person, both of you swap 6-character codes to turn on the Blue Light—activating live session time, SOS, and mutual completion."
      : "When Seeker and Partner meet in person, both swap private 6-character codes to switch on the Blue Light—confirming real arrival, SOS safety, and mutual completion for both sides.";

  return (
    <div
      className={`rounded-2xl bg-white border border-[#0A2EB8]/15 shadow-[0_10px_28px_-18px_rgba(10,46,184,0.2)] ${
        compact ? "p-4 sm:p-5" : "p-5 sm:p-6"
      } ${className}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <BlueLightBeacon state="active" size={compact ? "sm" : "md"} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0B1230]">
                {headline}
              </h3>
              <span className="text-[11px] font-bold text-[#0A2EB8]">
                · Shown to Seeker &amp; Partner
              </span>
            </div>
            <p className="text-xs text-[#475569] leading-relaxed mt-0.5">
              {subline}
            </p>
          </div>
        </div>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0A2EB8] hover:bg-[#011C92] text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
          >
            {actionLabel}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-3.5 pt-3.5 border-t border-[#0B1230]/8 text-xs">
        <div className="flex items-start gap-2">
          <Lock className="w-4 h-4 text-[#0A2EB8] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#0B1230]">1. Swap Private Codes</p>
            <p className="text-[11px] text-[#475569]">
              Both Seeker &amp; Partner enter each other&apos;s code at the venue.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <Radio className="w-4 h-4 text-[#3DAAFC] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#0B1230]">2. Blue Light Turns On</p>
            <p className="text-[11px] text-[#475569]">
              Both screens light up live with elapsed time &amp; 1-tap SOS.
            </p>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <ShieldCheck className="w-4 h-4 text-[#19C37D] shrink-0 mt-0.5" />
          <div>
            <p className="font-bold text-[#0B1230]">
              {audience === "partner"
                ? "3. Mutual End & Payout"
                : "3. Mutual End & Blue Points"}
            </p>
            <p className="text-[11px] text-[#475569]">
              {audience === "partner"
                ? "Both confirm end to stop the light and release Partner payout."
                : "Both confirm completion to stop the light and earn +100 Blue Points."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
