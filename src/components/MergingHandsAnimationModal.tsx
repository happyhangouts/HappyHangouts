import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCircle2, Sparkles, X } from "lucide-react";
import { LOGO_IMAGE_PATH } from "./HappyHangoutsLogo";
import HappyKeyPuzzleVisual, { HappyKeyPuzzleStage } from "./HappyKeyPuzzleVisual";
import BlueLightBeacon from "./BlueLightBeacon";
import { audio } from "../utils/audio";

interface MergingHandsAnimationModalProps {
  isOpen: boolean;
  seekerName: string;
  partnerName: string;
  activityTitle: string;
  startedAtMs?: number;
  onComplete: () => void;
}

export default function MergingHandsAnimationModal({
  isOpen,
  seekerName,
  partnerName,
  activityTitle,
  startedAtMs,
  onComplete,
}: MergingHandsAnimationModalProps) {
  const [stage, setStage] = useState<HappyKeyPuzzleStage>("split");

  useEffect(() => {
    if (!isOpen) return;
    setStage("split");

    const verifiedTimer = window.setTimeout(() => {
      setStage("verified");
      audio.playSuccess();
    }, 620);

    const mergeTimer = window.setTimeout(() => {
      setStage("merging");
    }, 1220);

    const clapTimer = window.setTimeout(() => {
      setStage("clap");
      audio.playBlueLightChime();
    }, 1580);

    const logoTimer = window.setTimeout(() => {
      setStage("logo");
    }, 2250);

    const autoDoneTimer = window.setTimeout(() => {
      onComplete();
    }, 4500);

    return () => {
      window.clearTimeout(verifiedTimer);
      window.clearTimeout(mergeTimer);
      window.clearTimeout(clapTimer);
      window.clearTimeout(logoTimer);
      window.clearTimeout(autoDoneTimer);
    };
  }, [isOpen, onComplete]);

  const formattedStart = startedAtMs
    ? new Date(startedAtMs).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : new Date().toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      });

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] bg-[#011C92]/94 backdrop-blur-md flex items-center justify-center p-4 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Two Pieces One Connection Happy Hangout Started"
        >
          {/* Ambient radial Happy Hangouts Blue Light aura */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <motion.div
              animate={{
                scale:
                  stage === "split"
                    ? 0.65
                    : stage === "verified"
                    ? 0.85
                    : stage === "clap"
                    ? 1.45
                    : 1.15,
                opacity:
                  stage === "split"
                    ? 0.3
                    : stage === "verified"
                    ? 0.55
                    : stage === "clap"
                    ? 0.95
                    : 0.78,
              }}
              transition={{ duration: 0.55, ease: "easeOut" }}
              className="w-80 h-80 sm:w-[460px] sm:h-[460px] rounded-full blur-2xl"
              style={{
                background:
                  "radial-gradient(circle, rgba(61,170,252,0.58) 0%, rgba(10,46,184,0.38) 48%, rgba(1,28,146,0) 76%)",
              }}
            />
          </div>

          <button
            type="button"
            onClick={onComplete}
            className="absolute top-4 right-4 z-20 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            aria-label="Continue to Active Hangout"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="relative z-10 max-w-md w-full text-center text-white space-y-5 py-4">
            {/* Stage Status Pill */}
            <div className="flex justify-center">
              <motion.div
                key={stage}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/15 border border-[#3DAAFC]/45 text-xs font-extrabold tracking-wide text-white"
              >
                {stage === "split" && (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#3DAAFC]" />
                    <span>MATCHING HAPPY KEY PIECES...</span>
                  </>
                )}
                {stage === "verified" && (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#19C37D]" />
                    <span className="text-[#19C37D]">Both Happy Keys Verified!</span>
                  </>
                )}
                {(stage === "merging" || stage === "clap") && (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-[#FFC83D]" />
                    <span className="text-[#3DAAFC]">CONNECTING PUZZLE &amp; HANDS...</span>
                  </>
                )}
                {stage === "logo" && (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-[#3DAAFC] animate-pulse" />
                    <span className="text-[#3DAAFC]">BLUE LIGHT SWITCHED ON</span>
                  </>
                )}
              </motion.div>
            </div>

            {/* Centerpiece Stage: Puzzle Merge -> Hands Clap -> Official Happy Hangouts Logo + Blue Light */}
            <div className="relative min-h-[210px] flex items-center justify-center">
              {/* Blue Light Shockwave Ring on Clap & Logo Reveal */}
              {(stage === "clap" || stage === "logo") && (
                <>
                  <motion.div
                    initial={{ scale: 0.25, opacity: 0.95 }}
                    animate={{ scale: 2.25, opacity: 0 }}
                    transition={{ duration: 0.9, ease: "easeOut" }}
                    className="absolute w-36 h-36 rounded-full border-4 border-[#3DAAFC] pointer-events-none"
                  />
                  <motion.div
                    initial={{ scale: 0.2, opacity: 0.85 }}
                    animate={{ scale: 1.8, opacity: 0 }}
                    transition={{ duration: 0.75, delay: 0.08, ease: "easeOut" }}
                    className="absolute w-28 h-28 rounded-full bg-[#3DAAFC]/35 blur-md pointer-events-none"
                  />
                </>
              )}

              {/* Animated Two-Piece Puzzle Visual (fades smoothly behind official logo in Stage 4) */}
              <div className="w-full">
                <HappyKeyPuzzleVisual
                  mode="animation"
                  stage={stage}
                  seekerName={seekerName}
                  partnerName={partnerName}
                  seekerLegVerified={stage !== "split"}
                  partnerLegVerified={stage !== "split"}
                  darkSurface
                />
              </div>

              {/* Stage 4: Complete Official Happy Hangouts Logo + Blinking Blue Light Beacon */}
              <motion.div
                initial={{ scale: 0.35, opacity: 0 }}
                animate={
                  stage === "logo"
                    ? { scale: 1, opacity: 1 }
                    : { scale: 0.35, opacity: 0 }
                }
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="absolute inset-0 flex items-center justify-center pointer-events-none"
              >
                <div className="relative p-1.5 rounded-3xl bg-gradient-to-br from-[#3DAAFC] via-[#0A2EB8] to-[#FFC83D] shadow-[0_0_44px_rgba(61,170,252,0.85)]">
                  <div className="w-32 h-32 sm:w-36 sm:h-36 rounded-2xl overflow-hidden bg-[#0A2EB8]">
                    <img
                      src={LOGO_IMAGE_PATH}
                      alt="Happy Hangouts Official Logo"
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                  <div className="absolute -top-3.5 -right-3.5">
                    <BlueLightBeacon state="active" size="md" />
                  </div>
                </div>
              </motion.div>
            </div>

            {/* Celebration Messaging */}
            <motion.div
              initial={{ y: 12, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.45 }}
              className="space-y-2 px-2"
            >
              <p className="font-display text-sm sm:text-base font-black tracking-[0.14em] text-[#FFC83D] uppercase">
                TWO PIECES. ONE CONNECTION.
              </p>

              <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight">
                {stage === "logo"
                  ? "Your Happy Hangout Has Started!"
                  : stage === "clap" || stage === "merging"
                  ? "Connecting Your Happy Keys..."
                  : stage === "verified"
                  ? "Both Happy Keys Verified!"
                  : "Locking Your Happy Hangout"}
              </h3>

              <p className="text-xs sm:text-sm text-white/80">
                {activityTitle} · Verified start{" "}
                <strong className="text-[#FFC83D] tabular-nums">{formattedStart}</strong>
              </p>
            </motion.div>

            <div className="pt-1">
              <button
                type="button"
                onClick={onComplete}
                className="min-h-[46px] px-7 py-3 rounded-full bg-[#FFC83D] hover:bg-[#f5bc2c] text-[#0B1230] font-extrabold text-sm shadow-lg cursor-pointer"
              >
                Enter Active Hangout →
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

