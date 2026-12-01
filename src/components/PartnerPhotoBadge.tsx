import React, { useState } from "react";
import { Lock } from "lucide-react";

interface PartnerPhotoBadgeProps {
  unlocked: boolean;
  photoUrl?: string;
  name: string;
  sizeClass?: string;
  roundedClass?: string;
  tone?: "light" | "dark";
}

export default function PartnerPhotoBadge({
  unlocked,
  photoUrl,
  name,
  sizeClass = "w-12 h-12",
  roundedClass = "rounded-2xl",
  tone = "light",
}: PartnerPhotoBadgeProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const initial = (name?.trim()?.[0] || "P").toUpperCase();

  if (unlocked && photoUrl && !imgFailed) {
    return (
      <img
        src={photoUrl}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} ${roundedClass} object-cover shrink-0 ${
          tone === "dark"
            ? "border-2 border-white/40"
            : "border border-[#0A2EB8]/20"
        }`}
      />
    );
  }

  return (
    <div
      title={
        unlocked
          ? name
          : "Profile photo unlocks automatically once partner accepts your request"
      }
      aria-label={
        unlocked
          ? name
          : `${name} — profile photo hidden until request is accepted`
      }
      className={`relative ${sizeClass} ${roundedClass} flex items-center justify-center font-display text-lg font-extrabold shrink-0 select-none ${
        tone === "dark"
          ? "bg-white/15 border border-white/30 text-[#FFC83D]"
          : "bg-[#F3F7FF] border border-[#0A2EB8]/15 text-[#0A2EB8]"
      }`}
    >
      <span>{initial}</span>
      {!unlocked && (
        <span
          className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center shadow-xs border ${
            tone === "dark"
              ? "bg-[#011C92] border-white/40 text-white"
              : "bg-white border-[#0A2EB8]/25 text-[#0A2EB8]"
          }`}
        >
          <Lock className="w-2.5 h-2.5" />
        </span>
      )}
    </div>
  );
}
