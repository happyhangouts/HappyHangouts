import React from "react";
import { motion } from "motion/react";
import { Check, KeyRound } from "lucide-react";

export type HappyKeyPuzzleStage =
  | "split"
  | "verified"
  | "merging"
  | "clap"
  | "logo";

interface HappyKeyPuzzleVisualProps {
  mode?: "verification" | "animation";
  stage?: HappyKeyPuzzleStage;
  seekerName?: string;
  partnerName?: string;
  seekerLegVerified?: boolean;
  partnerLegVerified?: boolean;
  darkSurface?: boolean;
  className?: string;
}

/**
 * Side-by-side / interlocking two-piece Happy Key puzzle concept:
 * - Left piece: Happy Hangouts Blue (Hangout Seeker) with protruding tab & raised hand.
 * - Right piece: Crisp White (Hangout Partner) with exact inverse slot & raised hand.
 * At gap=0 (stage === "merging" | "clap" | "logo"), both puzzle seams lock flush
 * and the two illustrated figures' hands meet in a center clap / high-five.
 */
export default function HappyKeyPuzzleVisual({
  mode = "verification",
  stage = "split",
  seekerName = "Seeker",
  partnerName = "Partner",
  seekerLegVerified = false,
  partnerLegVerified = false,
  darkSurface = false,
  className = "",
}: HappyKeyPuzzleVisualProps) {
  const isMerged =
    mode === "animation" &&
    (stage === "merging" || stage === "clap" || stage === "logo");
  const isClap =
    mode === "animation" && (stage === "clap" || stage === "logo");
  const isLogoReveal = mode === "animation" && stage === "logo";

  // Pixel offset in SVG viewBox coordinates (340 x 170, center seam at x = 170)
  const leftOffset =
    mode === "verification"
      ? -14
      : stage === "split"
      ? -24
      : stage === "verified"
      ? -12
      : 0;

  const rightOffset =
    mode === "verification"
      ? 14
      : stage === "split"
      ? 24
      : stage === "verified"
      ? 12
      : 0;

  const firstWord = (name: string) => (name || "").trim().split(/\s+/)[0] || name;

  return (
    <div className={`relative w-full select-none ${className}`}>
      <div className="relative mx-auto w-full max-w-[360px]">
        <svg
          viewBox="0 0 340 172"
          className="w-full h-auto overflow-visible"
          role="img"
          aria-label="Happy Key two-piece puzzle concept connecting Hangout Seeker and Hangout Partner"
        >
          <defs>
            <linearGradient id="hhBluePuzzleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#011C92" />
              <stop offset="55%" stopColor="#0A2EB8" />
              <stop offset="100%" stopColor="#1B56E0" />
            </linearGradient>
            <linearGradient id="hhWhitePuzzleGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#F0F5FF" />
            </linearGradient>
            <filter id="hhSoftShadow" x="-15%" y="-15%" width="130%" height="140%">
              <feDropShadow dx="0" dy="6" stdDeviation="6" floodColor="#011C92" floodOpacity="0.22" />
            </filter>
            <radialGradient id="hhClapBurstGrad" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
              <stop offset="35%" stopColor="#3DAAFC" stopOpacity="0.75" />
              <stop offset="100%" stopColor="#0A2EB8" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Subtle background aura when pieces merge */}
          {isClap && (
            <motion.circle
              cx="170"
              cy="76"
              r="58"
              fill="url(#hhClapBurstGrad)"
              initial={{ scale: 0.2, opacity: 0 }}
              animate={{
                scale: isLogoReveal ? 0.9 : [0.4, 1.35, 1.05],
                opacity: isLogoReveal ? 0.35 : [0, 0.95, 0.65],
              }}
              transition={{ duration: 0.65, ease: "easeOut" }}
              style={{ transformOrigin: "170px 76px" }}
            />
          )}

          {/* LEFT PUZZLE PIECE — HANGOUT SEEKER (BLUE) */}
          <motion.g
            initial={false}
            animate={{
              x: leftOffset,
              y: mode === "verification" ? [0, -2.5, 0] : 0,
              scale: isLogoReveal ? 0.92 : 1,
              opacity: isLogoReveal ? 0.22 : 1,
            }}
            transition={
              mode === "verification"
                ? {
                    x: { duration: 0.4, ease: "easeOut" },
                    y: { duration: 3.2, repeat: Infinity, ease: "easeInOut" },
                  }
                : { duration: 0.65, ease: [0.16, 1, 0.3, 1] }
            }
            style={{ transformOrigin: "120px 86px" }}
            filter="url(#hhSoftShadow)"
          >
            {/* Interlocking Left Puzzle Body: seam x=170 with protruding male tab out to x=196 */}
            <path
              d="M 42 18 L 170 18 L 170 72 C 178 72, 178 60, 190 62 C 201 64, 201 104, 190 106 C 178 108, 178 96, 170 96 L 170 150 L 42 150 Q 20 150 20 128 L 20 40 Q 20 18 42 18 Z"
              fill="url(#hhBluePuzzleGrad)"
              stroke={
                partnerLegVerified
                  ? "#19C37D"
                  : darkSurface
                  ? "rgba(255,255,255,0.45)"
                  : "#011C92"
              }
              strokeWidth={partnerLegVerified ? "2.5" : "1.5"}
            />

            {/* Inner crisp border accent */}
            <path
              d="M 44 24 L 164 24 L 164 144 L 44 144 Q 26 144 26 126 L 26 42 Q 26 24 44 24 Z"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1"
            />

            {/* Small Happy Key icon mark on left */}
            <circle cx="44" cy="40" r="9" fill="rgba(255,255,255,0.15)" />
            <circle cx="42" cy="40" r="3" fill="none" stroke="#FFC83D" strokeWidth="1.6" />
            <path d="M 45 40 L 50 40 M 48.5 40 L 48.5 42.5" stroke="#FFC83D" strokeWidth="1.6" strokeLinecap="round" />

            {/* Stylized Seeker Human Figure raising right hand toward center seam */}
            <g>
              {/* Head */}
              <circle cx="96" cy="54" r="11" fill="#FFFFFF" />
              {/* Torso */}
              <path
                d="M 76 112 C 76 84, 83 71, 96 71 C 109 71, 116 84, 116 112 Z"
                fill="#FFFFFF"
              />
              {/* Left relaxed arm */}
              <path
                d="M 80 80 C 70 90, 68 104, 72 112"
                fill="none"
                stroke="#3DAAFC"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              {/* Raised High-Five Arm reaching toward seam x~166 */}
              <path
                d="M 111 79 C 127 72, 144 58, 159 46"
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              {/* Seeker Open Palm near seam */}
              <ellipse
                cx="162"
                cy="43"
                rx="6"
                ry="8.5"
                transform="rotate(-14 162 43)"
                fill="#FFC83D"
                stroke="#011C92"
                strokeWidth="1.4"
              />
            </g>

            {/* Bottom Label on Piece */}
            <text
              x="96"
              y="134"
              textAnchor="middle"
              fill="#FFFFFF"
              fontSize="10"
              fontWeight="800"
              letterSpacing="0.8"
            >
              SEEKER · {firstWord(seekerName).toUpperCase().slice(0, 9)}
            </text>
          </motion.g>

          {/* RIGHT PUZZLE PIECE — HANGOUT PARTNER (WHITE) */}
          <motion.g
            initial={false}
            animate={{
              x: rightOffset,
              y: mode === "verification" ? [0, 2.5, 0] : 0,
              scale: isLogoReveal ? 0.92 : 1,
              opacity: isLogoReveal ? 0.22 : 1,
            }}
            transition={
              mode === "verification"
                ? {
                    x: { duration: 0.4, ease: "easeOut" },
                    y: { duration: 3.2, repeat: Infinity, ease: "easeInOut" },
                  }
                : { duration: 0.65, ease: [0.16, 1, 0.3, 1] }
            }
            style={{ transformOrigin: "220px 86px" }}
            filter="url(#hhSoftShadow)"
          >
            {/* Exact inverse left socket at x=170..196 matching male tab flush */}
            <path
              d="M 170 18 L 298 18 Q 320 18 320 40 L 320 128 Q 320 150 298 150 L 170 150 L 170 96 C 178 96, 178 108, 190 106 C 201 104, 201 64, 190 62 C 178 60, 178 72, 170 72 Z"
              fill="url(#hhWhitePuzzleGrad)"
              stroke={
                seekerLegVerified
                  ? "#19C37D"
                  : isMerged
                  ? "#3DAAFC"
                  : "#0A2EB8"
              }
              strokeWidth={seekerLegVerified ? "2.5" : "1.8"}
            />

            {/* Subtle inner outline */}
            <path
              d="M 198 24 L 296 24 Q 314 24 314 42 L 314 126 Q 314 144 296 144 L 198 144"
              fill="none"
              stroke="rgba(10,46,184,0.12)"
              strokeWidth="1"
            />

            {/* Small key emblem on right */}
            <circle cx="296" cy="40" r="9" fill="rgba(10,46,184,0.1)" />
            <circle cx="294" cy="40" r="3" fill="none" stroke="#0A2EB8" strokeWidth="1.6" />
            <path d="M 297 40 L 302 40 M 300.5 40 L 300.5 42.5" stroke="#0A2EB8" strokeWidth="1.6" strokeLinecap="round" />

            {/* Stylized Partner Human Figure raising left hand toward center seam */}
            <g>
              {/* Head */}
              <circle cx="246" cy="54" r="11" fill="#011C92" />
              {/* Torso */}
              <path
                d="M 226 112 C 226 84, 233 71, 246 71 C 259 71, 266 84, 266 112 Z"
                fill="#0A2EB8"
              />
              {/* Right relaxed arm */}
              <path
                d="M 262 80 C 272 90, 274 104, 270 112"
                fill="none"
                stroke="#3DAAFC"
                strokeWidth="6.5"
                strokeLinecap="round"
              />
              {/* Raised High-Five Arm reaching toward seam x~174 */}
              <path
                d="M 231 79 C 215 72, 198 58, 181 46"
                fill="none"
                stroke="#011C92"
                strokeWidth="7.5"
                strokeLinecap="round"
              />
              {/* Partner Open Palm meeting Seeker palm at seam */}
              <ellipse
                cx="178"
                cy="43"
                rx="6"
                ry="8.5"
                transform="rotate(14 178 43)"
                fill="#3DAAFC"
                stroke="#011C92"
                strokeWidth="1.4"
              />
            </g>

            {/* Bottom Label on Piece */}
            <text
              x="246"
              y="134"
              textAnchor="middle"
              fill="#011C92"
              fontSize="10"
              fontWeight="800"
              letterSpacing="0.8"
            >
              PARTNER · {firstWord(partnerName).toUpperCase().slice(0, 9)}
            </text>
          </motion.g>

          {/* Center High-Five Clap Rays + Blue Spark when Merged */}
          {isClap && (
            <motion.g
              initial={{ scale: 0.3, opacity: 0 }}
              animate={{ scale: [0.5, 1.18, 1], opacity: isLogoReveal ? 0.25 : [0, 1, 0.85] }}
              transition={{ duration: 0.5, ease: "easeOut" }}
              style={{ transformOrigin: "170px 42px" }}
            >
              <line x1="170" y1="14" x2="170" y2="26" stroke="#FFC83D" strokeWidth="3" strokeLinecap="round" />
              <line x1="150" y1="20" x2="157" y2="30" stroke="#3DAAFC" strokeWidth="2.8" strokeLinecap="round" />
              <line x1="190" y1="20" x2="183" y2="30" stroke="#3DAAFC" strokeWidth="2.8" strokeLinecap="round" />
              <line x1="142" y1="38" x2="152" y2="41" stroke="#FFC83D" strokeWidth="2.6" strokeLinecap="round" />
              <line x1="198" y1="38" x2="188" y2="41" stroke="#FFC83D" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="170" cy="43" r="6" fill="#FFFFFF" stroke="#3DAAFC" strokeWidth="2.5" />
            </motion.g>
          )}
        </svg>

        {/* Bottom Verification Legend Pills for Split Screen */}
        {mode === "verification" && (
          <div className="mt-1 flex items-center justify-between gap-2 px-2 text-[11px]">
            <span
              className={`inline-flex items-center gap-1 font-bold ${
                partnerLegVerified
                  ? "text-[#19C37D]"
                  : darkSurface
                  ? "text-white/85"
                  : "text-[#011C92]"
              }`}
            >
              {partnerLegVerified ? (
                <Check className="w-3.5 h-3.5 text-[#19C37D]" />
              ) : (
                <KeyRound className="w-3.5 h-3.5 text-[#0A2EB8]" />
              )}
              <span>
                {partnerLegVerified ? "Seeker Verified Partner" : "Blue Piece · Seeker"}
              </span>
            </span>

            <span
              className={`inline-flex items-center gap-1 font-bold ${
                seekerLegVerified
                  ? "text-[#19C37D]"
                  : darkSurface
                  ? "text-white/85"
                  : "text-[#475569]"
              }`}
            >
              {seekerLegVerified ? (
                <Check className="w-3.5 h-3.5 text-[#19C37D]" />
              ) : (
                <KeyRound className="w-3.5 h-3.5 text-[#0A2EB8]" />
              )}
              <span>
                {seekerLegVerified ? "Partner Verified Seeker" : "White Piece · Partner"}
              </span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
